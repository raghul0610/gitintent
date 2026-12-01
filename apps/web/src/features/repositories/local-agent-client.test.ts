import { afterEach, describe, expect, it, vi } from "vitest";
import { discoverLocalRepository, getLocalAgentHealth, LocalAgentClientError } from "./local-agent-client";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("local agent client", () => {
  it("reads local agent health", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      status: "ok",
      service: "gitintent-local-agent",
      version: "0.1.0",
      gitAvailable: true,
      gitVersion: "git version 2.45.0",
      authenticationRequired: true
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const health = await getLocalAgentHealth();
    expect(health.gitAvailable).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:4317/v1/health",
      expect.objectContaining({ method: "GET" })
    );
  });

  it("sends the pairing token and selected path for repository discovery", async () => {
    const repository = {
      path: "C:\\work\\demo",
      name: "demo",
      branch: "main",
      head: "abc1234",
      isClean: true,
      ahead: 0,
      behind: 0,
      changes: [],
      counts: { total: 0, staged: 0, unstaged: 0, untracked: 0, conflicted: 0 }
    };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ repository }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(discoverLocalRepository(repository.path, "pairing-token")).resolves.toEqual(repository);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:4317/v1/repositories/discover",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json", "X-GitIntent-Token": "pairing-token" },
        body: JSON.stringify({ path: repository.path })
      })
    );
  });

  it("returns structured local agent errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: { code: "PAIRING_TOKEN_INVALID", message: "Pairing token is invalid." }
    }), { status: 401 })));

    await expect(discoverLocalRepository("C:\\work\\demo", "wrong-token")).rejects.toMatchObject({
      code: "PAIRING_TOKEN_INVALID",
      message: "Pairing token is invalid."
    } satisfies Partial<LocalAgentClientError>);
  });

  it("explains when the local agent cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(getLocalAgentHealth()).rejects.toMatchObject({ code: "LOCAL_AGENT_UNAVAILABLE" });
  });
});
