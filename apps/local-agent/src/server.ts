import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { LocalAgentHealth } from "@gitintent/shared-contracts";
import { discoverRepository, getGitVersion, GitIntegrationError, inspectRepositoryStatus, listRepositoryBranches, listRepositoryCommits, getRepositoryDiff, listRepositoryStashes, listRepositoryRemotes, listRepositoryTags } from "./git.js";
import { isAllowedOrigin, isLoopbackHost, isValidPairingToken } from "./security.js";
import { executeRepositoryOperation, planRepositoryOperation, rejectRepositoryOperationPlan } from "./operations.js";
import { interpretIntent, type IntentProviderConfig } from "./intent.js";
import { executeLocalFileEdit, planLocalFileEdit, planLocalFileEditFromProposal, readLocalFileForEdit, rejectLocalFileEditPlan } from "./file-edits.js";

const AGENT_VERSION = "0.1.0";
const MAX_BODY_BYTES = 600 * 1024;
const REPOSITORY_ENDPOINTS = ["/v1/repositories/discover", "/v1/repositories/status", "/v1/repositories/branches", "/v1/repositories/commits", "/v1/repositories/diff", "/v1/repositories/stashes", "/v1/repositories/remotes", "/v1/repositories/tags", "/v1/repositories/operations/plan", "/v1/repositories/operations/execute", "/v1/repositories/operations/reject", "/v1/repositories/file-edits/plan", "/v1/repositories/file-edits/execute", "/v1/repositories/file-edits/reject", "/v1/intent/interpret", "/v1/ai/config"];

interface LocalAgentOptions {
  token: string;
  allowedOrigins: string[];
  intentProvider?: IntentProviderConfig;
}

function sendJson(response: ServerResponse, statusCode: number, payload: unknown): void {
  response.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

async function readJsonBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.length;
    if (totalBytes > MAX_BODY_BYTES) {
      throw new GitIntegrationError("REQUEST_TOO_LARGE", "Request body exceeds the allowed size.", 413);
    }
    chunks.push(buffer);
  }

  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Expected a JSON object.");
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw new GitIntegrationError("INVALID_JSON", "Request body must be a valid JSON object.", 400);
  }
}

function requirePairingToken(request: IncomingMessage, expectedToken: string): boolean {
  const provided = request.headers["x-gitintent-token"];
  return isValidPairingToken(typeof provided === "string" ? provided : undefined, expectedToken);
}

export function createLocalAgentServer(options: LocalAgentOptions): Server {
  let activeIntentProvider: IntentProviderConfig = { ...options.intentProvider };
  return createServer(async (request, response) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Cache-Control", "no-store");

    const host = request.headers.host ?? "";
    const origin = request.headers.origin;
    if (!isLoopbackHost(host)) {
      sendJson(response, 403, { error: { code: "HOST_NOT_ALLOWED", message: "The local agent only accepts loopback requests." } });
      return;
    }
    if (typeof origin !== "string" || !isAllowedOrigin(origin, options.allowedOrigins)) {
      sendJson(response, 403, { error: { code: "ORIGIN_NOT_ALLOWED", message: "This web origin is not allowed to access the local agent." } });
      return;
    }

    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type, X-GitIntent-Token");
    response.setHeader("Vary", "Origin");

    if (request.method === "OPTIONS") {
      response.writeHead(204);
      response.end();
      return;
    }

    const pathname = new URL(request.url ?? "/", `http://${host}`).pathname;
    try {
      if (request.method === "GET" && pathname === "/v1/health") {
        let gitVersion: string | null = null;
        try {
          gitVersion = await getGitVersion();
        } catch {
          gitVersion = null;
        }
        const payload: LocalAgentHealth = {
          status: "ok",
          service: "gitintent-local-agent",
          version: AGENT_VERSION,
          gitAvailable: gitVersion !== null,
          gitVersion,
          authenticationRequired: true
        };
        sendJson(response, 200, payload);
        return;
      }

      if (request.method !== "POST" || !REPOSITORY_ENDPOINTS.includes(pathname)) {
        sendJson(response, 404, { error: { code: "NOT_FOUND", message: "Endpoint not found." } });
        return;
      }

      if (!requirePairingToken(request, options.token)) {
        sendJson(response, 401, { error: { code: "PAIRING_TOKEN_INVALID", message: "The local agent pairing token is missing or invalid." } });
        return;
      }

      if (!request.headers["content-type"]?.toLowerCase().includes("application/json")) {
        sendJson(response, 415, { error: { code: "UNSUPPORTED_MEDIA_TYPE", message: "Send a JSON request body." } });
        return;
      }

      const body = await readJsonBody(request);
      if (pathname === "/v1/ai/config") {
        if (body.action === "get") {
          sendJson(response, 200, {
            provider: activeIntentProvider.provider ?? (activeIntentProvider.baseUrl?.includes("openrouter.ai") ? "openrouter" : activeIntentProvider.baseUrl?.includes("11434") ? "ollama" : null),
            model: activeIntentProvider.model ?? "",
            configured: Boolean(activeIntentProvider.baseUrl && activeIntentProvider.model && (activeIntentProvider.provider === "ollama" || activeIntentProvider.apiKey)),
            hasApiKey: Boolean(activeIntentProvider.apiKey)
          });
          return;
        }
        if (body.action === "clear") {
          activeIntentProvider = {};
          sendJson(response, 200, { configured: false });
          return;
        }
        if (body.action !== "set" || (body.provider !== "openrouter" && body.provider !== "ollama")) {
          throw new GitIntegrationError("INVALID_AI_PROVIDER_CONFIG", "Choose OpenRouter or Ollama and provide a valid configuration.", 400);
        }
        if (typeof body.model !== "string" || !body.model.trim() || body.model.length > 160) {
          throw new GitIntegrationError("INVALID_AI_MODEL", "A model identifier of 1 to 160 characters is required.", 400);
        }
        const submittedApiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
        const retainedApiKey = activeIntentProvider.provider === body.provider ? activeIntentProvider.apiKey : undefined;
        if (body.provider === "openrouter" && !submittedApiKey && !retainedApiKey) {
          throw new GitIntegrationError("AI_API_KEY_REQUIRED", "An OpenRouter API key is required.", 400);
        }
        if (submittedApiKey.length > 4096) {
          throw new GitIntegrationError("AI_API_KEY_INVALID", "The API key exceeds the maximum allowed length.", 400);
        }
        activeIntentProvider = {
          provider: body.provider,
          baseUrl: body.provider === "openrouter" ? "https://openrouter.ai/api/v1" : "http://127.0.0.1:11434/v1",
          apiKey: submittedApiKey || retainedApiKey,
          model: body.model.trim()
        };
        sendJson(response, 200, { configured: true, provider: body.provider, model: body.model.trim() });
        return;
      }

      if (pathname === "/v1/intent/interpret") {
        if (typeof body.request !== "string") {
          throw new GitIntegrationError("INTENT_REQUEST_REQUIRED", "A natural-language request is required.", 400);
        }
        sendJson(response, 200, {
          intent: await interpretIntent(body.request, activeIntentProvider)
        });
        return;
      }

      if (typeof body.path !== "string") {
        sendJson(response, 400, { error: { code: "REPOSITORY_PATH_REQUIRED", message: "A repository folder path is required." } });
        return;
      }

      if (pathname === "/v1/repositories/discover") {
        sendJson(response, 200, { repository: await discoverRepository(body.path) });
        return;
      }
      if (pathname === "/v1/repositories/status") {
        sendJson(response, 200, { repository: await inspectRepositoryStatus(body.path) });
        return;
      }
      if (pathname === "/v1/repositories/branches") {
        sendJson(response, 200, { branches: await listRepositoryBranches(body.path) });
        return;
      }
      if (pathname === "/v1/repositories/commits") {
        const limit = body.limit === undefined ? 50 : body.limit;
        if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > 100) {
          throw new GitIntegrationError("INVALID_COMMIT_LIMIT", "Commit history limit must be an integer between 1 and 100.", 400);
        }
        sendJson(response, 200, { commits: await listRepositoryCommits(body.path, limit) });
        return;
      }
      if (pathname === "/v1/repositories/diff") {
        sendJson(response, 200, {
          diff: await getRepositoryDiff(body.path, body.filePath, body.scope, body.commitHash)
        });
        return;
      }
      if (pathname === "/v1/repositories/stashes") {
        sendJson(response, 200, { stashes: await listRepositoryStashes(body.path) });
        return;
      }
      if (pathname === "/v1/repositories/remotes") {
        sendJson(response, 200, { remotes: await listRepositoryRemotes(body.path) });
        return;
      }
      if (pathname === "/v1/repositories/tags") {
        sendJson(response, 200, { tags: await listRepositoryTags(body.path) });
        return;
      }

      if (pathname === "/v1/repositories/operations/plan") {
        sendJson(response, 200, { plan: await planRepositoryOperation(body.path, body.operation) });
        return;
      }
      if (pathname === "/v1/repositories/operations/execute") {
        sendJson(response, 200, {
          result: await executeRepositoryOperation(body.path, body.planId, body.approved)
        });
        return;
      }
      if (pathname === "/v1/repositories/operations/reject") {
        rejectRepositoryOperationPlan(body.planId);
        sendJson(response, 200, { rejected: true });
        return;
      }

      if (pathname === "/v1/repositories/file-edits/source") {
        sendJson(response, 200, { file: await readLocalFileForEdit(body.path, body.filePath) });
        return;
      }
      if (pathname === "/v1/repositories/file-edits/plan-proposal") {
        sendJson(response, 200, {
          plan: await planLocalFileEditFromProposal(body.path, body.filePath, body.summary, body.proposedContent, body.expectedContentHash)
        });
        return;
      }

      if (pathname === "/v1/repositories/file-edits/plan") {
        sendJson(response, 200, {
          plan: await planLocalFileEdit(body.path, body.filePath, body.request, activeIntentProvider)
        });
        return;
      }
      if (pathname === "/v1/repositories/file-edits/execute") {
        sendJson(response, 200, {
          result: await executeLocalFileEdit(body.path, body.planId, body.approved)
        });
        return;
      }
      if (pathname === "/v1/repositories/file-edits/reject") {
        rejectLocalFileEditPlan(body.planId);
        sendJson(response, 200, { rejected: true });
        return;
      }
    } catch (error) {
      if (error instanceof GitIntegrationError) {
        sendJson(response, error.statusCode, { error: { code: error.code, message: error.message } });
        return;
      }
      sendJson(response, 500, { error: { code: "INTERNAL_ERROR", message: "The local agent could not complete the request." } });
    }
  });
}

export function startLocalAgent(options: LocalAgentOptions, port = 4317): Promise<Server> {
  const server = createLocalAgentServer(options);
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.removeListener("error", reject);
      resolve(server);
    });
  });
}
