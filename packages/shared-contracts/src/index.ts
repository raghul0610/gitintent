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
