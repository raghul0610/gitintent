import type { GitBranch, GitCommit, GitDiff, GitOperation, GitOperationPlan, GitOperationResult, GitRemote, GitStash, GitTag, InterpretedIntent, LocalAgentHealth, LocalFileEditPlan, LocalFileEditResult, RepositoryStatus } from "@gitintent/shared-contracts";

const LOCAL_AGENT_BASE_URL = "http://127.0.0.1:4317";

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

export class LocalAgentClientError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "LocalAgentClientError";
  }
}

async function request<T>(
  endpoint: string,
  options: { token?: string; body?: Record<string, unknown> } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body) headers["Content-Type"] = "application/json";
  if (options.token) headers["X-GitIntent-Token"] = options.token;

  let response: Response;
  try {
    response = await fetch(`${LOCAL_AGENT_BASE_URL}${endpoint}`, {
      method: options.body ? "POST" : "GET",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
  } catch {
    throw new LocalAgentClientError(
      "LOCAL_AGENT_UNAVAILABLE",
      "Cannot reach the local GitIntent agent. Start it on this computer and try again."
    );
  }

  const payload = await response.json().catch(() => ({})) as T & ApiErrorPayload;
  if (!response.ok) {
    throw new LocalAgentClientError(
      payload.error?.code ?? "LOCAL_AGENT_REQUEST_FAILED",
      payload.error?.message ?? "The local agent rejected the request."
    );
  }
  return payload;
}

export async function getLocalAgentHealth(): Promise<LocalAgentHealth> {
  return request<LocalAgentHealth>("/v1/health");
}

export async function discoverLocalRepository(path: string, token: string): Promise<RepositoryStatus> {
  const result = await request<{ repository: RepositoryStatus }>("/v1/repositories/discover", {
    token,
    body: { path }
  });
  return result.repository;
}

export async function refreshLocalRepository(path: string, token: string): Promise<RepositoryStatus> {
  const result = await request<{ repository: RepositoryStatus }>("/v1/repositories/status", {
    token,
    body: { path }
  });
  return result.repository;
}


export async function fetchRepositoryBranches(path: string, token: string): Promise<GitBranch[]> {
  const result = await request<{ branches: GitBranch[] }>("/v1/repositories/branches", {
    token,
    body: { path }
  });
  return result.branches;
}

export async function fetchRepositoryCommits(path: string, token: string, limit = 50): Promise<GitCommit[]> {
  const result = await request<{ commits: GitCommit[] }>("/v1/repositories/commits", {
    token,
    body: { path, limit }
  });
  return result.commits;
}

export async function fetchRepositoryDiff(
  path: string,
  token: string,
  scope: GitDiff["scope"],
  filePath: string | null = null,
  commitHash?: string
): Promise<GitDiff> {
  const result = await request<{ diff: GitDiff }>("/v1/repositories/diff", {
    token,
    body: { path, scope, filePath, commitHash }
  });
  return result.diff;
}

export async function fetchRepositoryStashes(path: string, token: string): Promise<GitStash[]> {
  const result = await request<{ stashes: GitStash[] }>("/v1/repositories/stashes", {
    token,
    body: { path }
  });
  return result.stashes;
}

export async function fetchRepositoryRemotes(path: string, token: string): Promise<GitRemote[]> {
  const result = await request<{ remotes: GitRemote[] }>("/v1/repositories/remotes", {
    token,
    body: { path }
  });
  return result.remotes;
}

export async function fetchRepositoryTags(path: string, token: string): Promise<GitTag[]> {
  const result = await request<{ tags: GitTag[] }>("/v1/repositories/tags", {
    token,
    body: { path }
  });
  return result.tags;
}


export async function createRepositoryOperationPlan(
  path: string,
  token: string,
  operation: GitOperation
): Promise<GitOperationPlan> {
  const result = await request<{ plan: GitOperationPlan }>("/v1/repositories/operations/plan", {
    token,
    body: { path, operation }
  });
  return result.plan;
}

export async function executeRepositoryOperation(
  path: string,
  token: string,
  planId: string,
  approved: boolean
): Promise<GitOperationResult> {
  const result = await request<{ result: GitOperationResult }>("/v1/repositories/operations/execute", {
    token,
    body: { path, planId, approved }
  });
  return result.result;
}

export async function rejectRepositoryOperationPlan(path: string, token: string, planId: string): Promise<void> {
  await request<{ rejected: boolean }>("/v1/repositories/operations/reject", {
    token,
    body: { path, planId }
  });
}

export async function fetchLocalFileForEdit(
  repositoryPath: string, token: string, filePath: string
): Promise<{ path: string; content: string; contentHash: string }> {
  const result = await request<{ file: { path: string; content: string; contentHash: string } }>("/v1/repositories/file-edits/source", {
    token, body: { path: repositoryPath, filePath }
  });
  return result.file;
}

export async function createLocalFileEditProposalPlan(
  repositoryPath: string, token: string, filePath: string, summary: string, proposedContent: string, expectedContentHash: string
): Promise<LocalFileEditPlan> {
  const result = await request<{ plan: LocalFileEditPlan }>("/v1/repositories/file-edits/plan-proposal", {
    token, body: { path: repositoryPath, filePath, summary, proposedContent, expectedContentHash }
  });
  return result.plan;
}

export async function createLocalFileEditPlan(
  path: string, token: string, filePath: string, requestText: string
): Promise<LocalFileEditPlan> {
  const result = await request<{ plan: LocalFileEditPlan }>("/v1/repositories/file-edits/plan", {
    token, body: { path, filePath, request: requestText }
  });
  return result.plan;
}

export async function executeLocalFileEditPlan(
  path: string, token: string, planId: string
): Promise<LocalFileEditResult> {
  const result = await request<{ result: LocalFileEditResult }>("/v1/repositories/file-edits/execute", {
    token, body: { path, planId, approved: true }
  });
  return result.result;
}

export async function rejectLocalFileEditPlan(path: string, token: string, planId: string): Promise<void> {
  await request<{ rejected: boolean }>("/v1/repositories/file-edits/reject", {
    token, body: { path, planId }
  });
}


export async function interpretRepositoryIntent(requestText: string, token: string): Promise<InterpretedIntent> {
  const result = await request<{ intent: InterpretedIntent }>("/v1/intent/interpret", {
    token,
    body: { request: requestText }
  });
  return result.intent;
}


export interface AIProviderSettings {
  provider: "openrouter" | "ollama" | null;
  model: string;
  configured: boolean;
  hasApiKey?: boolean;
}

export async function getAIProviderSettings(token: string): Promise<AIProviderSettings> {
  return request<AIProviderSettings>("/v1/ai/config", { token, body: { action: "get" } });
}

export async function saveAIProviderSettings(
  token: string,
  settings: { provider: "openrouter" | "ollama"; model: string; apiKey?: string }
): Promise<AIProviderSettings> {
  return request<AIProviderSettings>("/v1/ai/config", {
    token,
    body: { action: "set", ...settings }
  });
}

export async function clearAIProviderSettings(token: string): Promise<void> {
  await request<{ configured: boolean }>("/v1/ai/config", { token, body: { action: "clear" } });
}
