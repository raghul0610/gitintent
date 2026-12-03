import { createHash, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import type { GitOperation, GitOperationPlan, GitOperationResult, RepositoryStatus } from "@gitintent/shared-contracts";
import { GitIntegrationError, inspectRepositoryStatus } from "./git.js";

interface Snapshot { path: string; head: string | null; branch: string | null; fingerprint: string; status: RepositoryStatus }
interface StoredPlan { plan: GitOperationPlan; operation: GitOperation; snapshot: Snapshot; stashHash?: string; baseSha?: string; branchHash?: string }

const PLAN_TTL_MS = 2 * 60 * 1000;
const pendingPlans = new Map<string, StoredPlan>();
const executingRepositories = new Set<string>();

function runGit(args: string[], cwd: string): Promise<{ stdout: string; stderr: string }> {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of Object.keys(env)) if (key.toUpperCase().startsWith("GIT_")) delete env[key];
  env.GIT_OPTIONAL_LOCKS = "0";
  env.GIT_TERMINAL_PROMPT = "0";
  env.GIT_CONFIG_NOSYSTEM = "1";
  return new Promise((resolve, reject) => {
    execFile("git", ["-c", "core.fsmonitor=false", ...args], {
      cwd, env, windowsHide: true, timeout: 30_000, maxBuffer: 2 * 1024 * 1024
    }, (error, stdout, stderr) => {
      if (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === "ENOENT") return reject(new GitIntegrationError("GIT_NOT_INSTALLED", "Git was not found on this computer.", 503));
        if ("killed" in error && error.killed) return reject(new GitIntegrationError("GIT_COMMAND_TIMEOUT", "Git did not respond within 30 seconds.", 504));
        return reject(new GitIntegrationError("GIT_OPERATION_FAILED", stderr.trim() || "Git could not complete the operation.", 409));
      }
      resolve({ stdout, stderr });
    });
  });
}

async function captureSnapshot(requestedPath: string): Promise<Snapshot> {
  const status = await inspectRepositoryStatus(requestedPath);
  const [headResult, branchResult, porcelain, stagedDiff, workingDiff, untracked, remoteConfig] = await Promise.all([
    runGit(["rev-parse", "--verify", "HEAD"], status.path).catch(() => ({ stdout: "", stderr: "" })),
    runGit(["branch", "--show-current"], status.path),
    runGit(["status", "--porcelain=v1", "--branch", "--untracked-files=all"], status.path),
    runGit(["diff", "--binary", "--no-ext-diff", "--no-textconv", "--cached"], status.path),
    runGit(["diff", "--binary", "--no-ext-diff", "--no-textconv"], status.path),
    runGit(["ls-files", "--others", "--exclude-standard", "-z"], status.path),
    runGit(["remote", "-v"], status.path)
  ]);
  const untrackedPaths = untracked.stdout.split("\0").filter(Boolean);
  // Hash untracked file contents locally; only the resulting hashes enter the fingerprint.
  const untrackedHashes = untrackedPaths.length
    ? (await runGit(["hash-object", "--no-filters", "--", ...untrackedPaths], status.path)).stdout
    : "";
  const head = headResult.stdout.trim() || null;
  const branch = branchResult.stdout.trim() || null;
  const fingerprint = createHash("sha256").update(status.path).update("\0").update(head ?? "")
    .update("\0").update(branch ?? "").update("\0").update(porcelain.stdout)
    .update("\0").update(stagedDiff.stdout).update("\0").update(workingDiff.stdout)
    .update("\0").update(untrackedHashes).update("\0").update(remoteConfig.stdout).digest("hex");
  return { path: status.path, head, branch, fingerprint, status };
}

function cleanExpiredPlans(): void {
  const now = Date.now();
  for (const [id, stored] of pendingPlans) if (Date.parse(stored.plan.expiresAt) <= now) pendingPlans.delete(id);
  while (pendingPlans.size >= 100) {
    const oldest = pendingPlans.keys().next().value as string | undefined;
    if (!oldest) break;
    pendingPlans.delete(oldest);
  }
}

function requireText(value: unknown, field: string, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)) {
    throw new GitIntegrationError("INVALID_OPERATION_INPUT", field + " must be non-empty text within " + max + " characters.", 400);
  }
  return value.trim();
}

function normalizeOperation(value: unknown): GitOperation {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new GitIntegrationError("INVALID_OPERATION", "Choose a supported Git operation.", 400);
  const input = value as Record<string, unknown>;
  switch (input.type) {
    case "stage-all":
    case "unstage-all": return { type: input.type };
    case "commit": return { type: "commit", message: requireText(input.message, "Commit message", 5000) };
    case "branch-create": return {
      type: "branch-create", name: requireText(input.name, "Branch name", 240),
      ...(input.base === undefined || input.base === "" ? {} : { base: requireText(input.base, "Base branch", 240) })
    };
    case "branch-switch":
    case "branch-delete": return { type: input.type, name: requireText(input.name, "Branch name", 240) };
    case "stash-save": return { type: "stash-save", message: input.message === undefined || input.message === "" ? "GitIntent stash" : requireText(input.message, "Stash message", 500) };
    case "stash-apply":
    case "stash-pop":
    case "stash-drop": return { type: input.type, selector: requireText(input.selector, "Stash selector", 32) };
    case "remote-add":
    case "remote-set-url": return {
      type: input.type,
      remote: requireText(input.remote, "Remote name", 100),
      url: requireText(input.url, "Remote URL", 2048)
    };
    case "remote-remove": return { type: "remote-remove", remote: requireText(input.remote, "Remote name", 100) };
    case "remote-fetch":
    case "remote-pull":
    case "remote-push": {
      const remote = requireText(input.remote, "Remote name", 100);
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(remote)) throw new GitIntegrationError("INVALID_REMOTE_NAME", "Choose a configured remote name.", 400);
      if (input.type === "remote-fetch") return { type: "remote-fetch", remote };
      return { type: input.type, remote, branch: requireText(input.branch, "Branch name", 240) };
    }
    default: throw new GitIntegrationError("UNSUPPORTED_OPERATION", "This Git operation is not supported in Phase 5.", 400);
  }
}

async function branchExists(name: string, cwd: string): Promise<boolean> {
  try { await runGit(["show-ref", "--verify", "--quiet", "refs/heads/" + name], cwd); return true; }
  catch { return false; }
}

async function getStashHash(selector: string, cwd: string): Promise<string> {
  if (!/^stash@\{(?:0|[1-9]\d*)\}$/.test(selector)) throw new GitIntegrationError("INVALID_STASH_SELECTOR", "Select a valid stash entry.", 400);
  const result = await runGit(["stash", "list", "--format=%gd%x00%H"], cwd);
  const match = result.stdout.split("\n").filter(Boolean).map((line) => line.split("\0")).find((fields) => fields[0] === selector);
  if (!match?.[1]) throw new GitIntegrationError("STASH_NOT_FOUND", "That stash entry no longer exists. Refresh the stash list and try again.", 409);
  return match[1];
}

function safeRemoteLabel(value: string): string {
  try {
    const parsed = new URL(value);
    return parsed.host + parsed.pathname.replace(/\/$/, "");
  } catch {
    const scp = value.match(/^(?:[^@]+@)?([^:]+):(.+)$/);
    return scp ? scp[1] + "/" + scp[2] : "configured remote";
  }
}

function requireClean(snapshot: Snapshot, action: string): void {
  if (snapshot.status.changes.length) throw new GitIntegrationError("WORKING_TREE_NOT_CLEAN", "Commit or stash your current changes before " + action + ".", 409);
}

async function validateOperation(operation: GitOperation, snapshot: Snapshot): Promise<{ summary: string; risk: GitOperationPlan["risk"]; warnings: string[]; stashHash?: string; baseSha?: string; branchHash?: string }> {
  const status = snapshot.status;
  const cwd = snapshot.path;
  switch (operation.type) {
    case "stage-all":
      if (status.counts.conflicted) throw new GitIntegrationError("UNRESOLVED_CONFLICTS", "Resolve merge conflicts before staging all changes.", 409);
      if (!status.changes.some((change) => change.worktreeStatus !== " " || change.kind === "untracked")) throw new GitIntegrationError("NO_UNSTAGED_CHANGES", "There are no unstaged or untracked changes to stage.", 409);
      return { summary: "Stage all " + status.changes.length + " working-tree change(s)", risk: "low", warnings: ["Stages all modified, deleted and untracked files."] };
    case "unstage-all":
      if (status.counts.conflicted) throw new GitIntegrationError("UNRESOLVED_CONFLICTS", "Resolve merge conflicts before changing the index.", 409);
      if (!status.counts.staged) throw new GitIntegrationError("NO_STAGED_CHANGES", "There are no staged changes to unstage.", 409);
      return { summary: "Unstage all " + status.counts.staged + " staged change(s)", risk: "low", warnings: ["Only the Git index changes; working-tree file contents are preserved."] };
    case "commit":
      if (!status.counts.staged) throw new GitIntegrationError("NO_STAGED_CHANGES", "Stage at least one change before creating a commit.", 409);
      if (status.counts.conflicted) throw new GitIntegrationError("UNRESOLVED_CONFLICTS", "Resolve merge conflicts before committing.", 409);
      return { summary: "Create commit: " + operation.message.split("\n")[0], risk: "high", warnings: ["Repository-configured Git commit hooks may run."] };
    case "branch-create": {
      await runGit(["check-ref-format", "--branch", operation.name], cwd);
      if (await branchExists(operation.name, cwd)) throw new GitIntegrationError("BRANCH_ALREADY_EXISTS", "That local branch already exists.", 409);
      let baseSha = snapshot.head ?? undefined;
      if (operation.base) baseSha = (await runGit(["rev-parse", "--verify", "--end-of-options", operation.base + "^{commit}"], cwd)).stdout.trim();
      if (!baseSha) throw new GitIntegrationError("NO_BASE_COMMIT", "Create an initial commit or provide an existing base commit.", 409);
      return { summary: "Create local branch " + operation.name, risk: "medium", warnings: ["The new branch is created but not checked out."], baseSha };
    }
    case "branch-switch":
      await runGit(["check-ref-format", "--branch", operation.name], cwd);
      if (!(await branchExists(operation.name, cwd))) throw new GitIntegrationError("BRANCH_NOT_FOUND", "That local branch does not exist.", 404);
      if (snapshot.branch === operation.name) throw new GitIntegrationError("BRANCH_ALREADY_CURRENT", "That branch is already checked out.", 409);
      requireClean(snapshot, "switching branches");
      const switchBranchHash = (await runGit(["rev-parse", "--verify", "refs/heads/" + operation.name], cwd)).stdout.trim();
      return { summary: "Switch to local branch " + operation.name, risk: "medium", warnings: ["The working tree must remain clean until execution."], branchHash: switchBranchHash };
    case "branch-delete":
      await runGit(["check-ref-format", "--branch", operation.name], cwd);
      if (!(await branchExists(operation.name, cwd))) throw new GitIntegrationError("BRANCH_NOT_FOUND", "That local branch does not exist.", 404);
      if (snapshot.branch === operation.name) throw new GitIntegrationError("CANNOT_DELETE_CURRENT_BRANCH", "Switch to another branch before deleting the current branch.", 409);
      const deleteBranchHash = (await runGit(["rev-parse", "--verify", "refs/heads/" + operation.name], cwd)).stdout.trim();
      return { summary: "Delete local branch " + operation.name, risk: "high", warnings: ["Git refuses deletion when the branch contains unmerged commits. Force-delete is not available."], branchHash: deleteBranchHash };
    case "stash-save":
      if (status.counts.conflicted) throw new GitIntegrationError("UNRESOLVED_CONFLICTS", "Resolve merge conflicts before stashing changes.", 409);
      if (!status.changes.length) throw new GitIntegrationError("NO_CHANGES_TO_STASH", "There are no working-tree changes to stash.", 409);
      return { summary: "Stash " + status.changes.length + " working-tree change(s)", risk: "low", warnings: ["Includes untracked files and leaves the working tree clean."] };
    case "stash-apply":
    case "stash-pop": {
      requireClean(snapshot, "applying a stash");
      const stashHash = await getStashHash(operation.selector, cwd);
      return { summary: (operation.type === "stash-pop" ? "Apply and remove " : "Apply ") + operation.selector,
        risk: operation.type === "stash-pop" ? "high" : "medium",
        warnings: [operation.type === "stash-pop" ? "Conflicts leave the stash entry available." : "Applying a stash may produce conflicts."], stashHash };
    }
    case "stash-drop": {
      const stashHash = await getStashHash(operation.selector, cwd);
      return { summary: "Permanently drop " + operation.selector, risk: "high", warnings: ["The selected stash entry is removed."], stashHash };
    }
    case "remote-add":
    case "remote-set-url": {
      const remote = requireText(operation.remote, "Remote name", 100);
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(remote)) throw new GitIntegrationError("INVALID_REMOTE_NAME", "Choose a valid remote name.", 400);
      const url = requireText(operation.url, "Remote URL", 2048);
      let parsed: URL | null = null;
      try { parsed = new URL(url); } catch { /* SCP-style SSH URL is checked below. */ }
      const https = parsed?.protocol === "https:" && Boolean(parsed.hostname) && !parsed.username && !parsed.password;
      const ssh = parsed?.protocol === "ssh:" && Boolean(parsed.hostname) && !parsed.password;
      const scp = /^(?:[A-Za-z0-9._-]+@)?[A-Za-z0-9.-]+:[A-Za-z0-9._/-]+$/.test(url) && !url.startsWith("-");
      if (!https && !ssh && !scp) throw new GitIntegrationError("INVALID_REMOTE_URL", "Use an HTTPS or SSH Git URL without embedded passwords.", 400);
      const exists = await runGit(["remote", "get-url", remote], cwd).then(() => true).catch(() => false);
      if (operation.type === "remote-add" && exists) throw new GitIntegrationError("REMOTE_ALREADY_EXISTS", "That remote name is already configured.", 409);
      if (operation.type === "remote-set-url" && !exists) throw new GitIntegrationError("REMOTE_NOT_FOUND", "That remote is not configured.", 404);
      return { summary: (operation.type === "remote-add" ? "Add remote " : "Update remote URL for ") + remote + " → " + url, risk: "medium", warnings: ["The remote URL is stored in this repository's local Git configuration.", "Only HTTPS and SSH remotes without embedded passwords are accepted."] };
    }
    case "remote-remove": {
      const remote = requireText(operation.remote, "Remote name", 100);
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(remote)) throw new GitIntegrationError("INVALID_REMOTE_NAME", "Choose a valid remote name.", 400);
      const remoteUrl = await runGit(["remote", "get-url", remote], cwd).catch(() => {
        throw new GitIntegrationError("REMOTE_NOT_FOUND", "That remote is not configured.", 404);
      });
      return { summary: "Remove remote " + remote + " (" + safeRemoteLabel(remoteUrl.stdout.trim()) + ")", risk: "high", warnings: ["Removes the remote URL and its remote-tracking references. Local branches and commits are not deleted.", "Branches tracking this remote will no longer have an upstream."] };
    }
    case "remote-fetch":
    case "remote-pull":
    case "remote-push": {
      const fetchUrl = (await runGit(["remote", "get-url", operation.remote], cwd).catch(() => {
        throw new GitIntegrationError("REMOTE_NOT_FOUND", "That remote is not configured in this repository.", 404);
      })).stdout.trim();
      if (operation.type === "remote-fetch") {
        return { summary: "Fetch from " + operation.remote + " (" + safeRemoteLabel(fetchUrl) + ")", risk: "medium", warnings: ["Downloads remote objects and updates remote-tracking refs without changing checked-out files."] };
      }
      await runGit(["check-ref-format", "--branch", operation.branch], cwd);
      if (snapshot.branch !== operation.branch) throw new GitIntegrationError("BRANCH_NOT_CURRENT", "Switch to " + operation.branch + " before preparing this synchronization.", 409);
      if (operation.type === "remote-pull") {
        requireClean(snapshot, "pulling remote changes");
        return { summary: "Fast-forward " + operation.branch + " from " + operation.remote + " (" + safeRemoteLabel(fetchUrl) + ")", risk: "high", warnings: ["Pull uses --ff-only. Divergent histories are rejected; GitIntent will not create merge commits or resolve conflicts.", "A repository-configured post-merge hook may run."] };
      }
      if (!snapshot.head) throw new GitIntegrationError("NO_COMMITS_TO_PUSH", "Create a commit before pushing this branch.", 409);
      const pushUrl = (await runGit(["remote", "get-url", "--push", operation.remote], cwd)).stdout.trim();
      return { summary: "Push " + operation.branch + " to " + operation.remote + " (" + safeRemoteLabel(pushUrl) + ")", risk: "high", warnings: ["Only the selected current branch is pushed. Non-fast-forward updates are rejected; force-push is unavailable.", "A repository-configured pre-push hook may run."] };
    }
  }
}

export async function planRepositoryOperation(path: string, requestedOperation: unknown): Promise<GitOperationPlan> {
  const operation = normalizeOperation(requestedOperation);
  const snapshot = await captureSnapshot(path);
  const validation = await validateOperation(operation, snapshot);
  cleanExpiredPlans();
  const plan: GitOperationPlan = {
    id: randomUUID(), operation, summary: validation.summary, risk: validation.risk, warnings: validation.warnings,
    createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + PLAN_TTL_MS).toISOString()
  };
  pendingPlans.set(plan.id, { plan, operation, snapshot, stashHash: validation.stashHash, baseSha: validation.baseSha, branchHash: validation.branchHash });
  return plan;
}

async function executeOperation(stored: StoredPlan): Promise<string> {
  const operation = stored.operation;
  const cwd = stored.snapshot.path;
  switch (operation.type) {
    case "stage-all": await runGit(["add", "--all", "--", "."], cwd); return "Staged all working-tree changes.";
    case "unstage-all":
      if (stored.snapshot.head) await runGit(["reset", "--mixed", "HEAD", "--", "."], cwd);
      else await runGit(["rm", "--cached", "--recursive", "--ignore-unmatch", "--", "."], cwd);
      return "Unstaged all changes without modifying working-tree files.";
    case "commit": await runGit(["commit", "-m", operation.message], cwd); return "Commit created.";
    case "branch-create": {
      const base = stored.baseSha ?? "";
      await runGit(["branch", "--", operation.name, base], cwd);
      return "Created branch " + operation.name + ".";
    }
    case "branch-switch": await runGit(["switch", "--", operation.name], cwd); return "Switched to " + operation.name + ".";
    case "branch-delete": await runGit(["branch", "-d", "--", operation.name], cwd); return "Deleted branch " + operation.name + ".";
    case "stash-save": await runGit(["stash", "push", "--include-untracked", "-m", operation.message], cwd); return "Saved working-tree changes to a stash.";
    case "stash-apply": await runGit(["stash", "apply", operation.selector], cwd); return "Applied " + operation.selector + ".";
    case "stash-pop": await runGit(["stash", "pop", operation.selector], cwd); return "Applied and removed " + operation.selector + ".";
    case "stash-drop": await runGit(["stash", "drop", operation.selector], cwd); return "Dropped " + operation.selector + ".";
    case "remote-add": await runGit(["remote", "add", operation.remote, operation.url], cwd); return "Added remote " + operation.remote + ".";
    case "remote-set-url": await runGit(["remote", "set-url", operation.remote, operation.url], cwd); return "Updated remote " + operation.remote + ".";
    case "remote-remove": await runGit(["remote", "remove", operation.remote], cwd); return "Removed remote " + operation.remote + ".";
    case "remote-fetch": await runGit(["fetch", "--", operation.remote], cwd); return "Fetched updates from " + operation.remote + ".";
    case "remote-pull": await runGit(["pull", "--ff-only", "--", operation.remote, operation.branch], cwd); return "Fast-forwarded " + operation.branch + " from " + operation.remote + ".";
    case "remote-push": await runGit(["push", "--porcelain", "--", operation.remote, "HEAD:refs/heads/" + operation.branch], cwd); return "Pushed " + operation.branch + " to " + operation.remote + ".";
  }
}

async function verifyOperation(stored: StoredPlan, after: Snapshot): Promise<void> {
  const op = stored.operation;
  const fail = (reason: string): never => { throw new GitIntegrationError("OPERATION_VERIFICATION_FAILED", "Git ran the operation, but verification failed: " + reason, 500); };
  switch (op.type) {
    case "stage-all": if (!after.status.counts.staged) fail("no staged changes were detected."); break;
    case "unstage-all": if (after.status.counts.staged) fail("some staged changes remain."); break;
    case "commit": if (!after.head || after.head === stored.snapshot.head) fail("HEAD did not advance."); break;
    case "branch-create": if (!(await branchExists(op.name, after.path))) fail("the new branch was not found."); break;
    case "branch-switch": if (after.branch !== op.name) fail("the requested branch is not checked out."); break;
    case "branch-delete": if (await branchExists(op.name, after.path)) fail("the branch still exists."); break;
    case "stash-save": if (after.status.changes.length) fail("the working tree is not clean after stashing."); break;
    case "stash-pop":
    case "stash-drop": {
      const list = await runGit(["stash", "list", "--format=%H"], after.path);
      if (stored.stashHash && list.stdout.split("\n").includes(stored.stashHash)) fail("the selected stash entry is still present.");
      break;
    }
    case "stash-apply": break;
    case "remote-add": {
      const configured = (await runGit(["remote", "get-url", op.remote], after.path)).stdout.trim();
      if (configured !== op.url) fail("the remote was not configured with the approved URL.");
      break;
    }
    case "remote-set-url": {
      const configured = (await runGit(["remote", "get-url", op.remote], after.path)).stdout.trim();
      if (configured !== op.url) fail("the remote URL does not match the approved value.");
      break;
    }
    case "remote-remove": {
      const names = (await runGit(["remote"], after.path)).stdout.split("\n").filter(Boolean);
      if (names.includes(op.remote)) fail("the remote still exists.");
      break;
    }
    case "remote-fetch": {
      const fetchedHead = await runGit(["rev-parse", "--verify", "FETCH_HEAD"], after.path).catch(() => null);
      if (!fetchedHead) {
        const advertisedBranches = (await runGit(["ls-remote", "--heads", op.remote], after.path)).stdout.trim();
        if (advertisedBranches) fail("the remote advertises branches but FETCH_HEAD was not updated.");
      }
      break;
    }
    case "remote-pull": {
      const fetched = (await runGit(["rev-parse", "--verify", "FETCH_HEAD"], after.path)).stdout.trim();
      if (!after.head || after.head !== fetched) fail("HEAD does not match the fetched fast-forward commit.");
      break;
    }
    case "remote-push": {
      const pushUrl = (await runGit(["remote", "get-url", "--push", op.remote], after.path)).stdout.trim();
      const remoteHead = (await runGit(["ls-remote", "--heads", pushUrl, "refs/heads/" + op.branch], after.path)).stdout.trim().split("\t")[0];
      if (!after.head || remoteHead !== after.head) fail("the remote push destination branch does not point to the pushed commit.");
      break;
    }
  }
}

export async function executeRepositoryOperation(path: string, planId: unknown, approved: unknown): Promise<GitOperationResult> {
  if (approved !== true) throw new GitIntegrationError("APPROVAL_REQUIRED", "Explicit approval is required before a Git operation can execute.", 403);
  if (typeof planId !== "string" || !/^[0-9a-f-]{36}$/i.test(planId)) throw new GitIntegrationError("INVALID_PLAN_ID", "A valid operation plan is required.", 400);
  const stored = pendingPlans.get(planId);
  if (!stored) throw new GitIntegrationError("PLAN_NOT_FOUND", "This operation plan is missing or expired. Create a new plan.", 404);
  if (Date.parse(stored.plan.expiresAt) <= Date.now()) {
    pendingPlans.delete(planId);
    throw new GitIntegrationError("PLAN_EXPIRED", "This operation plan has expired. Review a new plan.", 409);
  }
  const current = await captureSnapshot(path);
  if (current.path !== stored.snapshot.path || current.fingerprint !== stored.snapshot.fingerprint) {
    pendingPlans.delete(planId);
    throw new GitIntegrationError("REPOSITORY_STATE_CHANGED", "The repository changed after this plan was created. Refresh and review a new plan.", 409);
  }
  if (stored.operation.type === "stash-apply" || stored.operation.type === "stash-pop" || stored.operation.type === "stash-drop") {
    const currentStashHash = await getStashHash(stored.operation.selector, current.path);
    if (currentStashHash !== stored.stashHash) {
      pendingPlans.delete(planId);
      throw new GitIntegrationError("STASH_CHANGED", "The selected stash entry changed position or content. Refresh and review a new plan.", 409);
    }
  }
  if (stored.operation.type === "branch-create" && stored.operation.base && stored.baseSha) {
    const latestBase = (await runGit(["rev-parse", "--verify", "--end-of-options", stored.operation.base + "^{commit}"], current.path)).stdout.trim();
    if (latestBase !== stored.baseSha) {
      pendingPlans.delete(planId);
      throw new GitIntegrationError("BASE_REF_CHANGED", "The selected base ref moved after planning. Review a new branch plan.", 409);
    }
  }
  if ((stored.operation.type === "branch-switch" || stored.operation.type === "branch-delete") && stored.branchHash) {
    const latestBranch = (await runGit(["rev-parse", "--verify", "refs/heads/" + stored.operation.name], current.path)).stdout.trim();
    if (latestBranch !== stored.branchHash) {
      pendingPlans.delete(planId);
      throw new GitIntegrationError("BRANCH_CHANGED", "The selected branch moved after planning. Review a new plan.", 409);
    }
  }
  if (executingRepositories.has(current.path)) throw new GitIntegrationError("OPERATION_IN_PROGRESS", "Another GitIntent operation is already running for this repository.", 409);
  pendingPlans.delete(planId);
  executingRepositories.add(current.path);
  try {
    const summary = await executeOperation(stored);
    const after = await captureSnapshot(current.path);
    await verifyOperation(stored, after);
    return { planId, summary, repository: after.status };
  } finally {
    executingRepositories.delete(current.path);
  }
}


export function rejectRepositoryOperationPlan(planId: unknown): void {
  if (typeof planId !== "string" || !/^[0-9a-f-]{36}$/i.test(planId)) {
    throw new GitIntegrationError("INVALID_PLAN_ID", "A valid operation plan is required.", 400);
  }
  // Deleting the server-side plan makes a rejected proposal permanently non-executable.
  pendingPlans.delete(planId);
}
