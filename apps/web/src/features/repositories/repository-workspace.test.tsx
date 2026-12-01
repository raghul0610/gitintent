import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RepositoryStatus } from "@gitintent/shared-contracts";
import { RepositoryWorkspace } from "./repository-workspace";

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

describe("RepositoryWorkspace", () => {
  it("renders repository metadata and a working tree summary", () => {
    render(
      <RepositoryWorkspace
        repository={repository}
        section="overview"
        refreshing={false}
        refreshError={null}
        onRefresh={vi.fn()}
      />
    );
    expect(screen.getByText("feature/repository")).toBeInTheDocument();
    expect(screen.getByText("a1b2c3d")).toBeInTheDocument();
    expect(screen.getByText("2 file(s)")).toBeInTheDocument();
    expect(screen.getByText("src/App.tsx")).toBeInTheDocument();
  });

  it("renders all changed files in the Changes section", () => {
    render(
      <RepositoryWorkspace
        repository={repository}
        section="changes"
        refreshing={false}
        refreshError={null}
        onRefresh={vi.fn()}
      />
    );
    expect(screen.getByText("src/App.tsx")).toBeInTheDocument();
    expect(screen.getByText("README.md")).toBeInTheDocument();
    expect(screen.getByText("2 changed file(s)")).toBeInTheDocument();
  });

  it("does not claim branch and history explorers are implemented", () => {
    render(
      <RepositoryWorkspace
        repository={repository}
        section="branches"
        refreshing={false}
        refreshError={null}
        onRefresh={vi.fn()}
      />
    );
    expect(screen.getByText("Branch explorer is next")).toBeInTheDocument();
    expect(screen.getByText(/part of Phase 4/)).toBeInTheDocument();
  });
});
