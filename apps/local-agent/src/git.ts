import { execFile } from "node:child_process";
import { realpath, stat } from "node:fs/promises";
import { basename, isAbsolute } from "node:path";
import type {
  RepositoryChange,
  RepositoryChangeKind,
  RepositoryStatus,
  GitBranch,
  GitCommit,
  GitDiff,
  GitRemote,
  GitStash,
  GitTag
} from "@gitintent/shared-contracts";

interface GitCommandResult {
  stdout: string;
  stderr: string;
}

export class GitIntegrationError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = "GitIntegrationError";
  }
}

function runGit(args: string[], cwd?: string): Promise<GitCommandResult> {
  const gitEnvironment: NodeJS.ProcessEnv = { ...process.env };
  for (const key of Object.keys(gitEnvironment)) {
    if (key.toUpperCase().startsWith("GIT_")) delete gitEnvironment[key];
  }
  gitEnvironment.GIT_OPTIONAL_LOCKS = "0";
  gitEnvironment.GIT_TERMINAL_PROMPT = "0";
  gitEnvironment.GIT_CONFIG_NOSYSTEM = "1";

  return new Promise((resolve, reject) => {
    execFile(
      "git",
      ["-c", "core.fsmonitor=false", ...args],
      {
        cwd,
        windowsHide: true,
        timeout: 8_000,
        maxBuffer: 1024 * 1024,
        env: gitEnvironment
      },
      (error, stdout, stderr) => {
        if (error) {
          const code = (error as NodeJS.ErrnoException).code;
          if (code === "ENOENT") {
            reject(new GitIntegrationError("GIT_NOT_INSTALLED", "Git was not found on this computer. Install Git and restart the local agent.", 503));
            return;
          }
          if ("killed" in error && error.killed) {
            reject(new GitIntegrationError("GIT_COMMAND_TIMEOUT", "Git did not respond within the allowed time.", 504));
            return;
          }
          reject(new GitIntegrationError("GIT_COMMAND_FAILED", stderr.trim() || "Git could not complete the requested read-only inspection.", 400));
          return;
        }
        resolve({ stdout, stderr });
      }
    );
  });
}

export async function getGitVersion(): Promise<string> {
  const result = await runGit(["--version"]);
  return result.stdout.trim();
}

export function parsePorcelainStatus(output: string): {
  branchLine: string;
  changes: RepositoryChange[];
  ahead: number;
  behind: number;
} {
  const lines = output.replace(/\r/g, "").split("\n").filter(Boolean);
  const branchLine = lines[0]?.startsWith("##") ? lines.shift() ?? "" : "";
  const changes = lines.map((line): RepositoryChange => {
    const indexStatus = line[0] ?? " ";
    const worktreeStatus = line[1] ?? " ";
    const status = `${indexStatus}${worktreeStatus}`;
    let kind: RepositoryChangeKind = "modified";

    if (status === "??") kind = "untracked";
    else if (indexStatus === "U" || worktreeStatus === "U" || status === "AA" || status === "DD") kind = "conflicted";
    else if (indexStatus === "D" || worktreeStatus === "D") kind = "deleted";
    else if (indexStatus === "R" || worktreeStatus === "R" || indexStatus === "C" || worktreeStatus === "C") kind = "renamed";
    else if (indexStatus !== " " && worktreeStatus === " ") kind = "staged";

    return {
      path: line.length > 3 ? line.slice(3) : "",
      status,
      indexStatus,
      worktreeStatus,
      kind
    };
  });

  const ahead = Number(branchLine.match(/\bahead (\d+)/)?.[1] ?? 0);
  const behind = Number(branchLine.match(/\bbehind (\d+)/)?.[1] ?? 0);
  return { branchLine, changes, ahead, behind };
}

function buildCounts(changes: RepositoryChange[]) {
  return {
    total: changes.length,
    staged: changes.filter((change) => change.indexStatus !== " " && change.indexStatus !== "?").length,
    unstaged: changes.filter((change) => change.worktreeStatus !== " " && change.worktreeStatus !== "?").length,
    untracked: changes.filter((change) => change.kind === "untracked").length,
    conflicted: changes.filter((change) => change.kind === "conflicted").length
  };
}

async function resolveRepositoryRoot(requestedPath: string): Promise<string> {
  const normalizedPath = requestedPath.trim();
  if (!normalizedPath || !isAbsolute(normalizedPath) || normalizedPath.length > 4096 || normalizedPath.includes("\0")) {
    throw new GitIntegrationError("INVALID_REPOSITORY_PATH", "Enter a valid absolute folder path.", 400);
  }

  let canonicalPath: string;
  try {
    canonicalPath = await realpath(normalizedPath);
  } catch {
    throw new GitIntegrationError("PATH_NOT_FOUND", "The selected folder does not exist or cannot be accessed.", 400);
  }

  const details = await stat(canonicalPath);
  if (!details.isDirectory()) {
    throw new GitIntegrationError("NOT_A_DIRECTORY", "The selected path is not a folder.", 400);
  }

  let root: string;
  try {
    const result = await runGit(["rev-parse", "--show-toplevel"], canonicalPath);
    root = await realpath(result.stdout.trim());
  } catch (error) {
    if (error instanceof GitIntegrationError && error.code === "GIT_NOT_INSTALLED") throw error;
    throw new GitIntegrationError("NOT_A_GIT_REPOSITORY", "The selected folder is not inside a Git working tree.", 400);
  }
  return root;
}

export async function discoverRepository(requestedPath: string): Promise<RepositoryStatus> {
  const root = await resolveRepositoryRoot(requestedPath);
  return inspectRepositoryStatus(root);
}

export async function inspectRepositoryStatus(requestedPath: string): Promise<RepositoryStatus> {
  const root = await resolveRepositoryRoot(requestedPath);
  const [statusResult, branchResult, headResult] = await Promise.all([
    runGit(["status", "--porcelain=v1", "--branch", "--untracked-files=normal"], root),
    runGit(["branch", "--show-current"], root),
    runGit(["rev-parse", "--short", "HEAD"], root).catch(() => ({ stdout: "", stderr: "" }))
  ]);

  const parsed = parsePorcelainStatus(statusResult.stdout);
  return {
    path: root,
    name: basename(root),
    branch: branchResult.stdout.trim() || null,
    head: headResult.stdout.trim() || null,
    isClean: parsed.changes.length === 0,
    ahead: parsed.ahead,
    behind: parsed.behind,
    changes: parsed.changes,
    counts: buildCounts(parsed.changes)
  };
}


function parseNullDelimitedRecords(output: string, fieldCount: number): string[][] {
  return output
    .split("\n")
    .filter((line) => line.length > 0)
    .map((line) => {
      const fields = line.split("\0");
      if (fields.length !== fieldCount) {
        throw new GitIntegrationError("GIT_OUTPUT_INVALID", "Git returned navigation data in an unexpected format.", 500);
      }
      return fields;
    });
}

export async function listRepositoryBranches(requestedPath: string): Promise<GitBranch[]> {
  const root = await resolveRepositoryRoot(requestedPath);
  const result = await runGit([
    "for-each-ref",
    "--sort=-committerdate",
    "--format=%(refname:short)%00%(objectname:short)%00%(upstream:short)%00%(HEAD)%00%(upstream:track)%00%(refname)",
    "refs/heads",
    "refs/remotes"
  ], root);

  return parseNullDelimitedRecords(result.stdout, 6)
    .filter(([name]) => !name.endsWith("/HEAD"))
    .map(([name, commit, upstream, head, tracking, fullRef]) => ({
      name,
      kind: fullRef.startsWith("refs/remotes/") ? "remote" as const : "local" as const,
      current: head === "*",
      commit,
      upstream: upstream || null,
      ahead: Number(tracking.match(/ahead (\d+)/)?.[1] ?? 0),
      behind: Number(tracking.match(/behind (\d+)/)?.[1] ?? 0)
    }));
}

export async function listRepositoryCommits(requestedPath: string, requestedLimit = 50): Promise<GitCommit[]> {
  const root = await resolveRepositoryRoot(requestedPath);
  const limit = Number.isInteger(requestedLimit) ? Math.min(100, Math.max(1, requestedLimit)) : 50;
  const result = await runGit([
    "log",
    "--branches",
    "--remotes",
    "--topo-order",
    "--date=iso-strict",
    "--no-show-signature",
    "--format=%H%x1f%h%x1f%P%x1f%an%x1f%aI%x1f%s%x1f%D",
    "-n",
    String(limit)
  ], root);

  return result.stdout.split("\n").filter(Boolean).map((line) => {
    const [hash, shortHash, parents, author, authoredAt, subject, decorations] = line.split("\x1f");
    if (!hash || !shortHash || !author || !authoredAt) {
      throw new GitIntegrationError("GIT_OUTPUT_INVALID", "Git returned commit history in an unexpected format.", 500);
    }
    return {
      hash,
      shortHash,
      parents: parents ? parents.split(" ") : [],
      author,
      authoredAt,
      subject: subject ?? "(no subject)",
      refs: decorations ? decorations.split(", ").filter(Boolean) : []
    };
  });
}

export async function listRepositoryStashes(requestedPath: string): Promise<GitStash[]> {
  const root = await resolveRepositoryRoot(requestedPath);
  const result = await runGit(["stash", "list", "--format=%gd%x00%H%x00%gs"], root);
  return parseNullDelimitedRecords(result.stdout, 3).map(([selector, hash, message]) => ({
    selector,
    hash,
    message
  }));
}

function sanitizeRemoteUrl(value: string): string {
  try {
    const parsed = new URL(value);
    return parsed.host + parsed.pathname.replace(/\/$/, "");
  } catch {
    const scpLike = value.match(/^(?:[^@]+@)?([^:]+):(.+)$/);
    if (scpLike) return scpLike[1] + "/" + scpLike[2];
    return value.replace(/\?.*$/, "").replace(/#.*$/, "");
  }
}

export async function listRepositoryRemotes(requestedPath: string): Promise<GitRemote[]> {
  const root = await resolveRepositoryRoot(requestedPath);
  const names = (await runGit(["remote"], root)).stdout.split("\n").filter(Boolean);
  return Promise.all(names.map(async (name) => {
    const result = await runGit(["remote", "get-url", name], root);
    return { name, url: sanitizeRemoteUrl(result.stdout.trim()) };
  }));
}

export async function listRepositoryTags(requestedPath: string): Promise<GitTag[]> {
  const root = await resolveRepositoryRoot(requestedPath);
  const result = await runGit([
    "for-each-ref",
    "--sort=-creatordate",
    "--format=%(refname:short)%00%(objectname:short)%00%(creatordate:iso-strict)%00%(subject)",
    "refs/tags"
  ], root);
  return parseNullDelimitedRecords(result.stdout, 4).map(([name, hash, createdAt, subject]) => ({
    name,
    hash,
    createdAt: createdAt || null,
    subject
  }));
}

function validateDiffPath(path: unknown): string | null {
  if (path === undefined || path === null || path === "") return null;
  if (
    typeof path !== "string" ||
    path.length > 1024 ||
    path.startsWith("/") ||
    path.includes("\\") ||
    path.includes("\0") ||
    path.split("/").some((segment) => segment === ".." || segment === "." || segment === "") ||
    /^[A-Za-z]:/.test(path) ||
    /[\x00-\x1f\x7f]/.test(path)
  ) {
    throw new GitIntegrationError("INVALID_DIFF_PATH", "Select a valid repository-relative file path.", 400);
  }
  return path;
}

export async function getRepositoryDiff(
  requestedPath: string,
  requestedFilePath: unknown,
  requestedScope: unknown,
  requestedCommitHash?: unknown
): Promise<GitDiff> {
  const root = await resolveRepositoryRoot(requestedPath);
  const path = validateDiffPath(requestedFilePath);
  const scope = requestedScope === "staged" || requestedScope === "commit"
    ? requestedScope
    : requestedScope === undefined || requestedScope === "working"
      ? "working"
      : null;
  if (!scope) {
    throw new GitIntegrationError("INVALID_DIFF_SCOPE", "Diff scope must be working, staged, or commit.", 400);
  }

  let patchArgs: string[];
  let statArgs: string[];
  let commitHash: string | null = null;
  if (scope === "commit") {
    if (typeof requestedCommitHash !== "string" || !/^[0-9a-f]{7,40}$/i.test(requestedCommitHash)) {
      throw new GitIntegrationError("INVALID_COMMIT_HASH", "Select a valid commit hash.", 400);
    }
    commitHash = requestedCommitHash;
    patchArgs = ["show", "--format=", "--no-ext-diff", "--no-textconv", "--no-color", "--no-renames", "--unified=3", commitHash];
    statArgs = ["show", "--format=", "--no-ext-diff", "--no-textconv", "--no-color", "--no-renames", "--numstat", commitHash];
  } else {
    patchArgs = ["diff", "--no-ext-diff", "--no-textconv", "--no-color", "--no-renames", "--unified=3"];
    statArgs = ["diff", "--no-ext-diff", "--no-textconv", "--no-color", "--no-renames", "--numstat"];
    if (scope === "staged") {
      patchArgs.push("--cached");
      statArgs.push("--cached");
    }
  }
  if (path) {
    const pathspec = ":(literal)" + path;
    patchArgs.push("--", pathspec);
    statArgs.push("--", pathspec);
  }

  const [patchResult, statResult] = await Promise.all([
    runGit(patchArgs, root),
    runGit(statArgs, root)
  ]);
  let additions = 0;
  let deletions = 0;
  for (const line of statResult.stdout.split("\n").filter(Boolean)) {
    const [added, removed] = line.split("\t");
    additions += Number(added) || 0;
    deletions += Number(removed) || 0;
  }

  return { path, scope, commitHash, patch: patchResult.stdout, additions, deletions };
}
