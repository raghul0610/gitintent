import { execFile } from "node:child_process";
import { realpath, stat } from "node:fs/promises";
import { basename, isAbsolute } from "node:path";
import type {
  RepositoryChange,
  RepositoryChangeKind,
  RepositoryStatus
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
          if ((error as NodeJS.ErrnoException).killed) {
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
