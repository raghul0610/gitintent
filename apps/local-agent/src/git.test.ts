import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { discoverRepository, parsePorcelainStatus } from "./git.js";

describe("parsePorcelainStatus", () => {
  it("parses staged, modified, untracked, deleted and conflicted files", () => {
    const parsed = parsePorcelainStatus([
      "## main...origin/main [ahead 2, behind 1]",
      "M  src/staged.ts",
      " M src/working.ts",
      "?? notes.txt",
      " D removed.ts",
      "UU conflict.ts"
    ].join("\n"));

    expect(parsed.branchLine).toContain("main");
    expect(parsed.ahead).toBe(2);
    expect(parsed.behind).toBe(1);
    expect(parsed.changes.map((change) => change.kind)).toEqual([
      "staged",
      "modified",
      "untracked",
      "deleted",
      "conflicted"
    ]);
    expect(parsed.changes[0].path).toBe("src/staged.ts");
  });

  it("discovers a real local Git repository and reports untracked files", async () => {
    const repositoryPath = await mkdtemp(join(tmpdir(), "gitintent-repository-"));
    try {
      execFileSync("git", ["init", repositoryPath], { stdio: "ignore" });
      await writeFile(join(repositoryPath, "untracked.txt"), "local-only");
      const repository = await discoverRepository(repositoryPath);
      expect(repository.name).toContain("gitintent-repository-");
      expect(repository.isClean).toBe(false);
      expect(repository.changes).toEqual([
        expect.objectContaining({ path: "untracked.txt", kind: "untracked", status: "??" })
      ]);
      expect(repository.head).toBeNull();
    } finally {
      await rm(repositoryPath, { recursive: true, force: true });
    }
  });

  it("rejects relative repository paths", async () => {
    await expect(discoverRepository("relative/path")).rejects.toMatchObject({
      code: "INVALID_REPOSITORY_PATH"
    });
  });

  it("handles a clean repository and missing upstream metadata", () => {
    const parsed = parsePorcelainStatus("## main");
    expect(parsed.changes).toEqual([]);
    expect(parsed.ahead).toBe(0);
    expect(parsed.behind).toBe(0);
  });
});
