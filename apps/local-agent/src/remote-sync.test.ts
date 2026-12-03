import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { executeRepositoryOperation, planRepositoryOperation } from "./operations.js";

describe("approval-gated remote synchronization", () => {
  let root: string;
  let repositoryPath: string;
  let remotePath: string;
  let peerPath: string;

  function git(args: string[], cwd = repositoryPath): string {
    return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  }

  async function approve(operation: unknown) {
    const plan = await planRepositoryOperation(repositoryPath, operation);
    return executeRepositoryOperation(repositoryPath, plan.id, true);
  }

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "gitintent-remote-sync-"));
    remotePath = join(root, "remote.git");
    const seedPath = join(root, "seed");
    repositoryPath = join(root, "local");
    peerPath = join(root, "peer");
    execFileSync("git", ["init", "--bare", "--initial-branch=main", remotePath], { stdio: "ignore" });
    execFileSync("git", ["init", "-b", "main", seedPath], { stdio: "ignore" });
    execFileSync("git", ["config", "user.name", "GitIntent Test"], { cwd: seedPath });
    execFileSync("git", ["config", "user.email", "gitintent-test@example.invalid"], { cwd: seedPath });
    await writeFile(join(seedPath, "tracked.txt"), "initial\n");
    execFileSync("git", ["add", "tracked.txt"], { cwd: seedPath });
    execFileSync("git", ["commit", "-m", "initial"], { cwd: seedPath, stdio: "ignore" });
    execFileSync("git", ["remote", "add", "origin", remotePath], { cwd: seedPath });
    execFileSync("git", ["push", "-u", "origin", "main"], { cwd: seedPath, stdio: "ignore" });
    execFileSync("git", ["clone", remotePath, repositoryPath], { stdio: "ignore" });
    execFileSync("git", ["config", "user.name", "GitIntent Test"], { cwd: repositoryPath });
    execFileSync("git", ["config", "user.email", "gitintent-test@example.invalid"], { cwd: repositoryPath });
    execFileSync("git", ["clone", remotePath, peerPath], { stdio: "ignore" });
    execFileSync("git", ["config", "user.name", "Peer Test"], { cwd: peerPath });
    execFileSync("git", ["config", "user.email", "peer@example.invalid"], { cwd: peerPath });
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("fetches remote refs without changing the checked-out commit", async () => {
    await writeFile(join(peerPath, "peer.txt"), "remote update\n");
    execFileSync("git", ["add", "peer.txt"], { cwd: peerPath });
    execFileSync("git", ["commit", "-m", "remote update"], { cwd: peerPath, stdio: "ignore" });
    execFileSync("git", ["push", "origin", "main"], { cwd: peerPath, stdio: "ignore" });
    const before = git(["rev-parse", "HEAD"]);
    await approve({ type: "remote-fetch", remote: "origin" });
    expect(git(["rev-parse", "HEAD"])).toBe(before);
    expect(git(["rev-parse", "refs/remotes/origin/main"])).not.toBe(before);
  });

  it("pulls only fast-forward changes into a clean working tree", async () => {
    await writeFile(join(peerPath, "peer.txt"), "remote update\n");
    execFileSync("git", ["add", "peer.txt"], { cwd: peerPath });
    execFileSync("git", ["commit", "-m", "remote update"], { cwd: peerPath, stdio: "ignore" });
    execFileSync("git", ["push", "origin", "main"], { cwd: peerPath, stdio: "ignore" });
    await approve({ type: "remote-pull", remote: "origin", branch: "main" });
    expect(git(["rev-parse", "HEAD"])).toBe(git(["rev-parse", "refs/remotes/origin/main"]));
    expect(git(["status", "--porcelain"])).toBe("");
  });

  it("rejects pull when the working tree is dirty", async () => {
    await writeFile(join(repositoryPath, "local.txt"), "uncommitted\n");
    await expect(planRepositoryOperation(repositoryPath, { type: "remote-pull", remote: "origin", branch: "main" }))
      .rejects.toMatchObject({ code: "WORKING_TREE_NOT_CLEAN" });
  });

  it("pushes the selected current branch without force", async () => {
    await writeFile(join(repositoryPath, "local.txt"), "local commit\n");
    git(["add", "local.txt"]);
    git(["commit", "-m", "local commit"]);
    await approve({ type: "remote-push", remote: "origin", branch: "main" });
    const remoteHead = execFileSync("git", ["--git-dir", remotePath, "rev-parse", "refs/heads/main"], { encoding: "utf8" }).trim();
    expect(remoteHead).toBe(git(["rev-parse", "HEAD"]));
  });

  it("rejects malformed remote names before invoking Git", async () => {
    await expect(planRepositoryOperation(repositoryPath, { type: "remote-fetch", remote: "--upload-pack=evil" }))
      .rejects.toMatchObject({ code: "INVALID_REMOTE_NAME" });
  });
  it("adds an approved HTTPS remote and verifies its configured URL", async () => {
    await approve({ type: "remote-add", remote: "backup", url: "https://github.com/example/repository.git" });
    expect(git(["remote", "get-url", "backup"])).toBe("https://github.com/example/repository.git");
  });

  it("rejects remote URLs with embedded credentials or unsafe protocols", async () => {
    await expect(planRepositoryOperation(repositoryPath, { type: "remote-add", remote: "backup", url: "https://user:token@example.com/repo.git" }))
      .rejects.toMatchObject({ code: "INVALID_REMOTE_URL" });
    await expect(planRepositoryOperation(repositoryPath, { type: "remote-add", remote: "backup", url: "ext::sh -c whoami" }))
      .rejects.toMatchObject({ code: "INVALID_REMOTE_URL" });
  });

  it("removes a remote only after approval", async () => {
    await approve({ type: "remote-remove", remote: "origin" });
    expect(git(["remote"])).toBe("");
    expect(git(["rev-parse", "HEAD"])).toBeTruthy();
  });

  it("invalidates a pending plan when remote configuration changes", async () => {
    const plan = await planRepositoryOperation(repositoryPath, { type: "remote-add", remote: "backup", url: "https://github.com/example/repository.git" });
    git(["remote", "add", "backup", "https://github.com/other/repository.git"]);
    await expect(executeRepositoryOperation(repositoryPath, plan.id, true))
      .rejects.toMatchObject({ code: "REPOSITORY_STATE_CHANGED" });
  });

  it("updates an existing remote URL only after approval", async () => {
    await approve({ type: "remote-set-url", remote: "origin", url: "https://github.com/example/renamed.git" });
    expect(git(["remote", "get-url", "origin"])).toBe("https://github.com/example/renamed.git");
  });

  it("accepts a successful fetch from an empty remote", async () => {
    const emptyRemote = join(root, "empty.git");
    execFileSync("git", ["init", "--bare", emptyRemote], { stdio: "ignore" });
    git(["remote", "add", "empty", emptyRemote]);
    await approve({ type: "remote-fetch", remote: "empty" });
    expect(git(["remote", "get-url", "empty"])).toBe(emptyRemote);
  });

  it("verifies pushes against a separately configured push URL", async () => {
    const pushRemote = join(root, "push-only.git");
    execFileSync("git", ["init", "--bare", "--initial-branch=main", pushRemote], { stdio: "ignore" });
    git(["remote", "set-url", "--push", "origin", pushRemote]);
    await writeFile(join(repositoryPath, "push-target.txt"), "push target\\n");
    git(["add", "push-target.txt"]);
    git(["commit", "-m", "push to separate endpoint"]);
    await approve({ type: "remote-push", remote: "origin", branch: "main" });
    const pushedHead = execFileSync("git", ["--git-dir", pushRemote, "rev-parse", "refs/heads/main"], { encoding: "utf8" }).trim();
    expect(pushedHead).toBe(git(["rev-parse", "HEAD"]));
  });

});
