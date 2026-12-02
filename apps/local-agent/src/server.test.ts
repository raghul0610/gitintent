import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import { createLocalAgentServer } from "./server.js";

const allowedOrigin = "http://localhost:5173";
const pairingToken = "test-pairing-token-that-is-long-enough";

describe("local agent HTTP boundary and Git navigation", () => {
  let server: Server;
  let baseUrl: string;
  let repositoryPath: string;

  async function post(endpoint: string, body: Record<string, unknown>, token = pairingToken) {
    return fetch(baseUrl + endpoint, {
      method: "POST",
      headers: {
        Origin: allowedOrigin,
        "Content-Type": "application/json",
        "X-GitIntent-Token": token
      },
      body: JSON.stringify(body)
    });
  }

  beforeEach(async () => {
    repositoryPath = await mkdtemp(join(tmpdir(), "gitintent-phase4-"));
    execFileSync("git", ["init", "-b", "main", repositoryPath], { stdio: "ignore" });
    execFileSync("git", ["config", "user.name", "GitIntent Test"], { cwd: repositoryPath });
    execFileSync("git", ["config", "user.email", "gitintent-test@example.invalid"], { cwd: repositoryPath });
    await writeFile(join(repositoryPath, "tracked.txt"), "first line\n");
    execFileSync("git", ["add", "tracked.txt"], { cwd: repositoryPath });
    execFileSync("git", ["commit", "-m", "initial commit"], { cwd: repositoryPath, stdio: "ignore" });
    const mainCommit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repositoryPath, encoding: "utf8" }).trim();

    execFileSync("git", ["switch", "-c", "feature/phase-4"], { cwd: repositoryPath });
    await writeFile(join(repositoryPath, "tracked.txt"), "first line\nsecond line\n");
    execFileSync("git", ["commit", "-am", "add second line"], { cwd: repositoryPath, stdio: "ignore" });
    execFileSync("git", ["update-ref", "refs/remotes/origin/main", mainCommit], { cwd: repositoryPath });
    execFileSync("git", ["remote", "add", "origin", "https://username:secret@github.com/acme/gitintent.git?token=private"], { cwd: repositoryPath });
    execFileSync("git", ["branch", "--set-upstream-to=origin/main", "feature/phase-4"], { cwd: repositoryPath });
    execFileSync("git", ["tag", "v1.0.0", "-m", "first release"], { cwd: repositoryPath });
    await writeFile(join(repositoryPath, "tracked.txt"), "first line\nstashed change\n");
    execFileSync("git", ["stash", "push", "-m", "phase 4 stash"], { cwd: repositoryPath, stdio: "ignore" });

    server = createLocalAgentServer({
      token: pairingToken,
      allowedOrigins: [allowedOrigin]
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Expected a TCP server address.");
    baseUrl = "http://127.0.0.1:" + address.port;
  });

  afterEach(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    await rm(repositoryPath, { recursive: true, force: true });
  });

  it("rejects requests from an unapproved browser origin", async () => {
    const response = await fetch(baseUrl + "/v1/health", {
      headers: { Origin: "https://untrusted.example" }
    });
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "ORIGIN_NOT_ALLOWED" }
    });
  });

  it("requires a pairing token for repository discovery", async () => {
    const response = await post("/v1/repositories/discover", { path: repositoryPath }, "wrong-token");
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "PAIRING_TOKEN_INVALID" }
    });
  });

  it("interprets broad GitHub intents without requiring a repository path", async () => {
    const response = await post("/v1/intent/interpret", {
      request: "Show me all open pull requests that need review"
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      intent: {
        kind: "navigation",
        domain: "github",
        destination: "pull-requests",
        provider: "rules"
      }
    });
  });

  it("answers a preflight only for an allowlisted origin", async () => {
    const response = await fetch(baseUrl + "/v1/repositories/branches", {
      method: "OPTIONS",
      headers: {
        Origin: allowedOrigin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type,x-gitintent-token"
      }
    });
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe(allowedOrigin);
  });

  it("returns local and remote branches, including slash-containing local branch names", async () => {
    const response = await post("/v1/repositories/branches", { path: repositoryPath });
    expect(response.status).toBe(200);
    const payload = await response.json() as { branches: Array<{ name: string; kind: string; current: boolean }> };
    expect(payload.branches).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "main", kind: "local" }),
      expect.objectContaining({ name: "feature/phase-4", kind: "local", current: true, upstream: "origin/main", ahead: 1, behind: 0 }),
      expect.objectContaining({ name: "origin/main", kind: "remote" })
    ]));
  });

  it("returns commit history with parent relationships for graph rendering", async () => {
    const response = await post("/v1/repositories/commits", { path: repositoryPath, limit: 10 });
    const payload = await response.json() as { commits: Array<{ subject: string; parents: string[]; hash: string }> };
    expect(payload.commits).toHaveLength(2);
    expect(payload.commits[0].subject).toBe("add second line");
    expect(payload.commits[0].parents).toContain(payload.commits[1].hash);
  });

  it("returns scoped diffs for a selected repository-relative path", async () => {
    await writeFile(join(repositoryPath, "tracked.txt"), "first line\nworking tree edit\n");
    const response = await post("/v1/repositories/diff", {
      path: repositoryPath,
      filePath: "tracked.txt",
      scope: "working"
    });
    const payload = await response.json() as { diff: { patch: string; additions: number; path: string } };
    expect(response.status).toBe(200);
    expect(payload.diff.path).toBe("tracked.txt");
    expect(payload.diff.patch).toContain("+working tree edit");
    expect(payload.diff.additions).toBeGreaterThan(0);
  });

  it("returns selected commit diffs and staged file diffs", async () => {
    const commitHash = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: repositoryPath,
      encoding: "utf8"
    }).trim();
    const commitResponse = await post("/v1/repositories/diff", {
      path: repositoryPath,
      filePath: "tracked.txt",
      scope: "commit",
      commitHash
    });
    const commitPayload = await commitResponse.json() as { diff: { patch: string; scope: string } };
    expect(commitResponse.status).toBe(200);
    expect(commitPayload.diff.scope).toBe("commit");
    expect(commitPayload.diff.patch).toContain("+second line");

    await writeFile(join(repositoryPath, "tracked.txt"), "first line\nsecond line\nstaged addition\n");
    execFileSync("git", ["add", "tracked.txt"], { cwd: repositoryPath });
    const stagedResponse = await post("/v1/repositories/diff", {
      path: repositoryPath,
      filePath: "tracked.txt",
      scope: "staged"
    });
    const stagedPayload = await stagedResponse.json() as { diff: { patch: string; scope: string } };
    expect(stagedResponse.status).toBe(200);
    expect(stagedPayload.diff.scope).toBe("staged");
    expect(stagedPayload.diff.patch).toContain("+staged addition");
  });

  it("rejects traversal and absolute paths for diff requests", async () => {
    const response = await post("/v1/repositories/diff", {
      path: repositoryPath,
      filePath: "../outside.txt",
      scope: "working"
    });
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "INVALID_DIFF_PATH" }
    });
  });

  it("lists stashes and tags without exposing remote URL credentials", async () => {
    const [stashesResponse, tagsResponse, remotesResponse] = await Promise.all([
      post("/v1/repositories/stashes", { path: repositoryPath }),
      post("/v1/repositories/tags", { path: repositoryPath }),
      post("/v1/repositories/remotes", { path: repositoryPath })
    ]);
    const stashes = await stashesResponse.json() as { stashes: Array<{ selector: string; message: string }> };
    const tags = await tagsResponse.json() as { tags: Array<{ name: string; subject: string }> };
    const remotes = await remotesResponse.json() as { remotes: Array<{ name: string; url: string }> };

    expect(stashes.stashes[0]).toMatchObject({ selector: "stash@{0}" });
    expect(stashes.stashes[0].message).toContain("phase 4 stash");
    expect(tags.tags).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "v1.0.0", subject: "first release" })
    ]));
    expect(remotes.remotes).toEqual([{ name: "origin", url: "github.com/acme/gitintent.git" }]);
    expect(JSON.stringify(remotes)).not.toContain("secret");
    expect(JSON.stringify(remotes)).not.toContain("private");
  });

  it("requires approval and executes a fresh operation plan through the authenticated API", async () => {
    await writeFile(join(repositoryPath, "approval.txt"), "approval-gated\n");
    const planResponse = await post("/v1/repositories/operations/plan", {
      path: repositoryPath,
      operation: { type: "stage-all" }
    });
    expect(planResponse.status).toBe(200);
    const planPayload = await planResponse.json() as { plan: { id: string; summary: string; risk: string } };
    expect(planPayload.plan.summary).toContain("Stage all");

    const rejected = await post("/v1/repositories/operations/execute", {
      path: repositoryPath,
      planId: planPayload.plan.id,
      approved: false
    });
    expect(rejected.status).toBe(403);
    await expect(rejected.json()).resolves.toMatchObject({ error: { code: "APPROVAL_REQUIRED" } });

    const approved = await post("/v1/repositories/operations/execute", {
      path: repositoryPath,
      planId: planPayload.plan.id,
      approved: true
    });
    expect(approved.status).toBe(200);
    const result = await approved.json() as { result: { repository: { counts: { staged: number } } } };
    expect(result.result.repository.counts.staged).toBeGreaterThan(0);
  });

  it("invalidates a rejected operation plan so it cannot later execute", async () => {
    await writeFile(join(repositoryPath, "reject-plan.txt"), "must remain unstaged\\n");
    const planned = await post("/v1/repositories/operations/plan", {
      path: repositoryPath,
      operation: { type: "stage-all" }
    });
    expect(planned.status).toBe(200);
    const payload = await planned.json() as { plan: { id: string } };

    const rejected = await post("/v1/repositories/operations/reject", {
      path: repositoryPath,
      planId: payload.plan.id
    });
    expect(rejected.status).toBe(200);
    await expect(rejected.json()).resolves.toMatchObject({ rejected: true });

    const replay = await post("/v1/repositories/operations/execute", {
      path: repositoryPath,
      planId: payload.plan.id,
      approved: true
    });
    expect(replay.status).toBe(404);
    await expect(replay.json()).resolves.toMatchObject({
      error: { code: "PLAN_NOT_FOUND" }
    });
  });

  it("stores OpenRouter credentials in local-agent memory without returning the secret", async () => {
    const saved = await post("/v1/ai/config", {
      action: "set", provider: "openrouter", model: "openrouter/free", apiKey: "test-openrouter-secret"
    });
    expect(saved.status).toBe(200);
    const savedPayload = await saved.json() as Record<string, unknown>;
    expect(savedPayload).toMatchObject({ configured: true, provider: "openrouter", model: "openrouter/free" });
    expect(JSON.stringify(savedPayload)).not.toContain("test-openrouter-secret");

    const status = await post("/v1/ai/config", { action: "get" });
    const statusPayload = await status.json() as Record<string, unknown>;
    expect(statusPayload).toMatchObject({ configured: true, hasApiKey: true, provider: "openrouter" });
    expect(JSON.stringify(statusPayload)).not.toContain("test-openrouter-secret");
  });

  it("allows Ollama configuration without an API key", async () => {
    const response = await post("/v1/ai/config", {
      action: "set", provider: "ollama", model: "qwen2.5:3b"
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      configured: true, provider: "ollama", model: "qwen2.5:3b"
    });
  });

  it("rejects OpenRouter configuration without an API key", async () => {
    const response = await post("/v1/ai/config", {
      action: "set", provider: "openrouter", model: "openrouter/free"
    });
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "AI_API_KEY_REQUIRED" }
    });
  });


});