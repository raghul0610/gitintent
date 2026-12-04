import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GitBranch, GitCommit, GitDiff, RepositoryStatus } from "@gitintent/shared-contracts";
import {
  fetchRepositoryBranches,
  fetchRepositoryCommits,
  fetchRepositoryDiff,
  fetchRepositoryRemotes,
  fetchRepositoryStashes,
  fetchRepositoryTags
} from "./local-agent-client";
import { RepositoryWorkspace } from "./repository-workspace";

vi.mock("./local-agent-client", () => ({
  fetchRepositoryBranches: vi.fn(),
  fetchRepositoryCommits: vi.fn(),
  fetchRepositoryDiff: vi.fn(),
  fetchRepositoryRemotes: vi.fn(),
  fetchRepositoryStashes: vi.fn(),
  fetchRepositoryTags: vi.fn()
}));

afterEach(cleanup);

const repository: RepositoryStatus = {
  path: "C:\\work\\gitintent",
  name: "gitintent",
  branch: "feature/repository",
  head: "a1b2c3d",
  isClean: false,
  ahead: 2,
  behind: 1,
  changes: [
    {
      path: "src/App.tsx",
      status: " M",
      indexStatus: " ",
      worktreeStatus: "M",
      kind: "modified"
    },
    {
      path: "README.md",
      status: "??",
      indexStatus: "?",
      worktreeStatus: "?",
      kind: "untracked"
    }
  ],
  counts: { total: 2, staged: 0, unstaged: 1, untracked: 1, conflicted: 0 }
};

const branchData: GitBranch[] = [
  { name: "main", kind: "local", current: false, commit: "1234567", upstream: "origin/main", ahead: 0, behind: 1 },
  { name: "feature/repository", kind: "local", current: true, commit: "a1b2c3d", upstream: null, ahead: 0, behind: 0 },
  { name: "origin/main", kind: "remote", current: false, commit: "1234567", upstream: null, ahead: 0, behind: 0 }
];

const commitData: GitCommit[] = [
  {
    hash: "a1b2c3d12345678",
    shortHash: "a1b2c3d",
    parents: ["111111122222222"],
    author: "Test Author",
    authoredAt: "2026-12-01T10:00:00+05:30",
    subject: "Implement repository view",
    refs: ["HEAD -> feature/repository"]
  },
  {
    hash: "111111122222222",
    shortHash: "1111111",
    parents: [],
    author: "Test Author",
    authoredAt: "2026-11-30T10:00:00+05:30",
    subject: "Initial commit",
    refs: ["main"]
  }
];

const sampleDiff: GitDiff = {
  path: "src/App.tsx",
  scope: "working",
  commitHash: null,
  patch: "diff --git a/src/App.tsx b/src/App.tsx\n+const value = 1",
  additions: 1,
  deletions: 0
};

beforeEach(() => {
  vi.mocked(fetchRepositoryBranches).mockResolvedValue(branchData);
  vi.mocked(fetchRepositoryCommits).mockResolvedValue(commitData);
  vi.mocked(fetchRepositoryDiff).mockResolvedValue(sampleDiff);
  vi.mocked(fetchRepositoryStashes).mockResolvedValue([]);
  vi.mocked(fetchRepositoryRemotes).mockResolvedValue([]);
  vi.mocked(fetchRepositoryTags).mockResolvedValue([]);
});

describe("RepositoryWorkspace", () => {
  const commonProps = {
    repository,
    agentToken: "test-token",
    refreshing: false,
    refreshError: null,
    onRefresh: vi.fn(),
    onActionComplete: vi.fn().mockResolvedValue(undefined)
  };

  it("renders repository metadata and a working tree summary", () => {
    render(<RepositoryWorkspace {...commonProps} section="overview" />);
    expect(screen.getByText("feature/repository")).toBeInTheDocument();
    expect(screen.getByText("a1b2c3d")).toBeInTheDocument();
    expect(screen.getByText("2 file(s)")).toBeInTheDocument();
    expect(screen.getByText("src/App.tsx")).toBeInTheDocument();
  });

  it("renders changed files and loads a selected file diff", async () => {
    render(<RepositoryWorkspace {...commonProps} section="changes" />);
    fireEvent.click(screen.getByRole("button", { name: /src\/App\.tsx/ }));
    expect(await screen.findByText("+const value = 1")).toBeInTheDocument();
    expect(fetchRepositoryDiff).toHaveBeenCalledWith(repository.path, "test-token", "working", "src/App.tsx");
  });

  it("loads local and remote branches", async () => {
    render(<RepositoryWorkspace {...commonProps} section="branches" />);
    expect(await screen.findByText("feature/repository")).toBeInTheDocument();
    expect(screen.getByText("origin/main")).toBeInTheDocument();
    expect(screen.getByText("Current")).toBeInTheDocument();
  });

  it("renders commit graph and loads the selected commit diff", async () => {
    render(<RepositoryWorkspace {...commonProps} section="history" />);
    expect(await screen.findByRole("heading", { name: "Implement repository view" })).toBeInTheDocument();
    await waitFor(() => {
      expect(fetchRepositoryDiff).toHaveBeenCalledWith(
        repository.path,
        "test-token",
        "commit",
        null,
        "a1b2c3d12345678"
      );
    });
  });

  it("loads stash, remote and tag navigation sections", async () => {
    render(<RepositoryWorkspace {...commonProps} section="stashes" />);
    expect(await screen.findByText("Stashes")).toBeInTheDocument();
    cleanup();

    render(<RepositoryWorkspace {...commonProps} section="remotes" />);
    expect(await screen.findByText("Remotes")).toBeInTheDocument();
    cleanup();

    render(<RepositoryWorkspace {...commonProps} section="tags" />);
    expect(await screen.findByText("Tags")).toBeInTheDocument();
  });
});
