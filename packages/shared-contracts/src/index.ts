export type Result<T, E = Error> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export type Identifier = string & { readonly __brand: "Identifier" };

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}


export type RepositoryChangeKind =
  | "untracked"
  | "conflicted"
  | "deleted"
  | "renamed"
  | "staged"
  | "modified";

export interface RepositoryChange {
  path: string;
  status: string;
  indexStatus: string;
  worktreeStatus: string;
  kind: RepositoryChangeKind;
}

export interface RepositoryChangeCounts {
  total: number;
  staged: number;
  unstaged: number;
  untracked: number;
  conflicted: number;
}

export interface RepositoryStatus {
  path: string;
  name: string;
  branch: string | null;
  head: string | null;
  isClean: boolean;
  ahead: number;
  behind: number;
  changes: RepositoryChange[];
  counts: RepositoryChangeCounts;
}

export interface LocalAgentHealth {
  status: "ok";
  service: "gitintent-local-agent";
  version: string;
  gitAvailable: boolean;
  gitVersion: string | null;
  authenticationRequired: true;
}


export interface GitBranch {
  name: string;
  kind: "local" | "remote";
  current: boolean;
  commit: string;
  upstream: string | null;
  ahead: number;
  behind: number;
}

export interface GitCommit {
  hash: string;
  shortHash: string;
  parents: string[];
  author: string;
  authoredAt: string;
  subject: string;
  refs: string[];
}

export interface GitStash {
  selector: string;
  hash: string;
  message: string;
}

export interface GitRemote {
  name: string;
  url: string;
}

export interface GitTag {
  name: string;
  hash: string;
  createdAt: string | null;
  subject: string;
}

export type GitOperation =
  | { type: "stage-all" }
  | { type: "unstage-all" }
  | { type: "commit"; message: string }
  | { type: "branch-create"; name: string; base?: string }
  | { type: "branch-switch"; name: string }
  | { type: "branch-delete"; name: string }
  | { type: "stash-save"; message: string }
  | { type: "stash-apply"; selector: string }
  | { type: "stash-pop"; selector: string }
  | { type: "stash-drop"; selector: string };

export interface GitOperationPlan {
  id: string;
  operation: GitOperation;
  summary: string;
  risk: "low" | "medium" | "high";
  warnings: string[];
  createdAt: string;
  expiresAt: string;
}

export interface GitOperationResult {
  planId: string;
  summary: string;
  repository: RepositoryStatus;
}

export interface GitDiff {
  path: string | null;
  scope: "working" | "staged" | "commit";
  commitHash: string | null;
  patch: string;
  additions: number;
  deletions: number;
}
