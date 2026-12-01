import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { executeRepositoryOperation, planRepositoryOperation } from "./operations.js";

describe("approval-gated Git operations", () => {
  let repositoryPath: string;

  function git(args: string[]): string {
    return execFileSync("git", args, { cwd: repositoryPath, encoding: "utf8" }).trim();
  }

  async function approve(operation: unknown) {
    const plan = await planRepositoryOperation(repositoryPath, operation);
    return executeRepositoryOperation(repositoryPath, plan.id, true);
  }

  beforeEach(async () => {
    repositoryPath = await mkdtemp(join(tmpdir(), "gitintent-operations-"));
    execFileSync("git", ["init", "-b", "main", repositoryPath], { stdio: "ignore" });
    git(["config", "user.name", "GitIntent Test"]);
    git(["config", "user.email", "gitintent-test@example.invalid"]);
    await writeFile(join(repositoryPath, "tracked.txt"), "original\n");
    git(["add", "tracked.txt"]);
    git(["commit", "-m", "initial"]);
  });

  afterEach(async () => {
    await rm(repositoryPath, { recursive: true, force: true });
  });

  it("does not mutate while planning and requires explicit approval", async () => {
    await writeFile(join(repositoryPath, "new.txt"), "new content\n");
    const plan = await planRepositoryOperation(repositoryPath, { type: "stage-all" });
    expect(plan.risk).toBe("low");
    expect(git(["diff", "--cached", "--name-only"])).toBe("");
    await expect(executeRepositoryOperation(repositoryPath, plan.id, false)).rejects.toMatchObject({ code: "APPROVAL_REQUIRED" });
    await executeRepositoryOperation(repositoryPath, plan.id, true);
    expect(git(["diff", "--cached", "--name-only"])).toBe("new.txt");
  });

  it("unstages the index without changing working-tree contents", async () => {
    await writeFile(join(repositoryPath, "new.txt"), "stage then unstage\n");
    await approve({ type: "stage-all" });
    expect(git(["diff", "--cached", "--name-only"])).toBe("new.txt");
    await approve({ type: "unstage-all" });
    expect(git(["diff", "--cached", "--name-only"])).toBe("");
    expect(await readFile(join(repositoryPath, "new.txt"), "utf8")).toBe("stage then unstage\n");
    expect(git(["status", "--porcelain"])).toContain("?? new.txt");
  });

  it("rejects a plan when repository state changes after preview", async () => {
    await writeFile(join(repositoryPath, "new.txt"), "first\n");
    const plan = await planRepositoryOperation(repositoryPath, { type: "stage-all" });
    await writeFile(join(repositoryPath, "new.txt"), "changed after preview\n");
    await expect(executeRepositoryOperation(repositoryPath, plan.id, true)).rejects.toMatchObject({ code: "REPOSITORY_STATE_CHANGED" });
    expect(git(["diff", "--cached", "--name-only"])).toBe("");
  });

  it("invalidates a plan when tracked file contents change but status does not", async () => {
    await writeFile(join(repositoryPath, "tracked.txt"), "first edit\n");
    const plan = await planRepositoryOperation(repositoryPath, { type: "stage-all" });
    await writeFile(join(repositoryPath, "tracked.txt"), "second edit with same modified status\n");
    await expect(executeRepositoryOperation(repositoryPath, plan.id, true))
      .rejects.toMatchObject({ code: "REPOSITORY_STATE_CHANGED" });
    expect(git(["diff", "--cached", "--name-only"])).toBe("");
  });

  it("invalidates an unstage plan when staged content changes with the same status", async () => {
    await writeFile(join(repositoryPath, "tracked.txt"), "first staged edit\n");
    git(["add", "tracked.txt"]);
    const plan = await planRepositoryOperation(repositoryPath, { type: "unstage-all" });
    const beforeStatus = git(["status", "--porcelain"]);
    await writeFile(join(repositoryPath, "tracked.txt"), "second staged edit\n");
    git(["add", "tracked.txt"]);
    expect(git(["status", "--porcelain"])).toBe(beforeStatus);
    await expect(executeRepositoryOperation(repositoryPath, plan.id, true))
      .rejects.toMatchObject({ code: "REPOSITORY_STATE_CHANGED" });
  });

  it("stages, commits, creates, switches and safely deletes branches", async () => {
    await writeFile(join(repositoryPath, "new.txt"), "commit this\n");
    await approve({ type: "stage-all" });
    const previousHead = git(["rev-parse", "HEAD"]);
    await approve({ type: "commit", message: "add new file" });
    expect(git(["rev-parse", "HEAD"])).not.toBe(previousHead);
    expect(git(["status", "--porcelain"])).toBe("");

    await approve({ type: "branch-create", name: "feature/operations" });
    expect(git(["show-ref", "--verify", "refs/heads/feature/operations"])).toContain("refs/heads/feature/operations");
    await approve({ type: "branch-switch", name: "feature/operations" });
    expect(git(["branch", "--show-current"])).toBe("feature/operations");
    await approve({ type: "branch-delete", name: "main" });
    expect(git(["branch", "--list", "main"])).toBe("");
  });

  it("saves, reapplies and drops a stash using the planned stash object", async () => {
    await writeFile(join(repositoryPath, "tracked.txt"), "changed\n");
    await approve({ type: "stash-save", message: "operations test" });
    expect(git(["status", "--porcelain"])).toBe("");
    expect(git(["stash", "list", "--format=%gs"])).toContain("operations test");

    await approve({ type: "stash-apply", selector: "stash@{0}" });
    expect(git(["status", "--porcelain"])).toContain("tracked.txt");
    await approve({ type: "stash-drop", selector: "stash@{0}" });
    expect(git(["stash", "list"])).toBe("");

    await writeFile(join(repositoryPath, "tracked.txt"), "pop this change\n");
    await approve({ type: "stash-save", message: "pop test" });
    await approve({ type: "stash-pop", selector: "stash@{0}" });
    expect(git(["status", "--porcelain"])).toContain("tracked.txt");
    expect(git(["stash", "list"])).toBe("");
  });

  it("rejects deleting the checked-out branch and switching with a dirty tree", async () => {
    await expect(planRepositoryOperation(repositoryPath, { type: "branch-delete", name: "main" }))
      .rejects.toMatchObject({ code: "CANNOT_DELETE_CURRENT_BRANCH" });
    await writeFile(join(repositoryPath, "tracked.txt"), "dirty\n");
    await expect(planRepositoryOperation(repositoryPath, { type: "branch-switch", name: "main" }))
      .rejects.toMatchObject({ code: "BRANCH_ALREADY_CURRENT" });
    await approve({ type: "branch-create", name: "feature/dirty-guard" });
    await expect(planRepositoryOperation(repositoryPath, { type: "branch-switch", name: "feature/dirty-guard" }))
      .rejects.toMatchObject({ code: "WORKING_TREE_NOT_CLEAN" });
  });
});
