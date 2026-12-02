import { describe, expect, it } from "vitest";
import { interpretIntent } from "./intent.js";

describe("GitIntent intent routing", () => {
  it("routes a natural-language pull request request to GitHub pull requests", async () => {
    const intent = await interpretIntent("Show me all open pull requests that need my review");
    expect(intent).toMatchObject({
      kind: "navigation",
      domain: "github",
      destination: "pull-requests",
      provider: "rules"
    });
  });

  it("routes local branch requests to branch navigation", async () => {
    const intent = await interpretIntent("List the branches and tell me which one is checked out");
    expect(intent.destination).toBe("branches");
    expect(intent.domain).toBe("local-git");
  });

  it("classifies branch-count questions as repository information requests", async () => {
    const intent = await interpretIntent("How many branches do I have now?");
    expect(intent).toMatchObject({
      kind: "information",
      domain: "local-git",
      destination: "branches",
      capability: "list-branches",
      provider: "rules"
    });
  });

  it("classifies repository-state inspection without asking a generic clarification", async () => {
    const intent = await interpretIntent("Inspect repository state");
    expect(intent).toMatchObject({
      kind: "information",
      domain: "local-git",
      destination: "overview",
      capability: "repository-overview"
    });
  });

  it("routes recent commit inspection to commit history", async () => {
    const intent = await interpretIntent("Show me the latest commits");
    expect(intent).toMatchObject({
      kind: "information",
      domain: "local-git",
      destination: "history",
      capability: "recent-commits"
    });
  });

  it("identifies state-changing requests without executing them", async () => {
    const intent = await interpretIntent("Create a feature branch called feature/search");
    expect(intent.kind).toBe("operation-request");
    expect(intent.destination).toBe("branches");
    expect(intent.explanation).toContain("validated planning");
  });

  it("routes advanced local Git mutations into the grouped operations workspace", async () => {
    const mergeIntent = await interpretIntent("Merge feature branch into main");
    expect(mergeIntent.kind).toBe("operation-request");
    expect(mergeIntent.destination).toBe("operations");

    const stashIntent = await interpretIntent("Save my changes in a stash");
    expect(stashIntent.kind).toBe("operation-request");
    expect(stashIntent.destination).toBe("operations");
  });

  it("asks for clarification when a request does not map to a known capability", async () => {
    const intent = await interpretIntent("Can you sort this out for me?");
    expect(intent.kind).toBe("clarification");
    expect(intent.requiresClarification).toBe(true);
    expect(intent.destination).toBeNull();
  });

  it("rejects empty and oversized requests", async () => {
    expect((await interpretIntent("   ")).kind).toBe("clarification");
    expect((await interpretIntent("x".repeat(4001))).kind).toBe("clarification");
  });

  it("falls back to deterministic routing when the provider is unavailable", async () => {
    const intent = await interpretIntent("Show commit history", {
      baseUrl: "http://127.0.0.1:1/v1",
      apiKey: "test-key",
      model: "test-model"
    });
    expect(intent.destination).toBe("history");
    expect(intent.provider).toBe("rules");
  });
});
