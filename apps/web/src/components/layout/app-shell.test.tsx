import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../features/auth/auth-provider";
import type { ConnectedRepository } from "../../features/auth";
import type { RepositoryStatus } from "@gitintent/shared-contracts";
import { AppShell } from "./app-shell";

const localRepository: RepositoryStatus = {
  path: "C:\\work\\demo",
  name: "demo",
  branch: "main",
  head: "abc1234",
  isClean: true,
  ahead: 0,
  behind: 0,
  changes: [],
  counts: { total: 0, staged: 0, unstaged: 0, untracked: 0, conflicted: 0 }
};

vi.mock("../../features/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../features/auth")>();
  return {
    ...actual,
    listConnectedRepositories: vi.fn().mockResolvedValue([]),
    GitHubAppInstallation: ({ onRepositorySelected }: { onRepositorySelected: (repository: ConnectedRepository) => void }) => (
      <button onClick={() => onRepositorySelected({
        id: "repo-row",
        github_repository_id: 123,
        github_installation_id: 456,
        full_name: "owner/project",
        owner_login: "owner",
        repository_name: "project",
        default_branch: "main",
        visibility: "private",
        html_url: "https://github.com/owner/project",
        created_at: "2026-12-02T00:00:00Z",
        updated_at: "2026-12-02T00:00:00Z"
      })}>Select test repository</button>
    )
  };
});

vi.mock("../../features/repositories/repository-connect-dialog", () => ({
  RepositoryConnectDialog: ({ open, onConnected }: { open: boolean; onConnected: (repository: RepositoryStatus, token: string) => void }) => (
    open ? <button onClick={() => onConnected(localRepository, "test-local-token")}>Complete local connection</button> : null
  )
}));

vi.mock("../../features/repositories/local-repository-workspace", () => ({
  LocalRepositoryWorkspace: ({ repository, onDisconnect }: { repository: RepositoryStatus; onDisconnect: () => void }) => (
    <section>
      <h1>{repository.name} local workspace</h1>
      <button onClick={onDisconnect}>Disconnect local repository</button>
    </section>
  )
}));

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe("AppShell", () => {
  it("shows GitHub repository selection when no workspace is connected", async () => {
    render(<AuthProvider><AppShell /></AuthProvider>);
    expect(await screen.findByRole("heading", { name: "Repositories" })).toBeInTheDocument();
    expect(screen.getByText("Choose a connected GitHub repository or connect a local working tree.")).toBeInTheDocument();
  });

  it("opens the cloud workspace after repository selection", async () => {
    render(<AuthProvider><AppShell /></AuthProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Select test repository" }));
    expect(await screen.findByRole("heading", { name: "owner/project" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Repository workspace sections" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Switch repository" })).toBeInTheDocument();
  });

  it("connects a local repository through the existing pairing dialog and opens the shared workspace", async () => {
    render(<AuthProvider><AppShell /></AuthProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Local" }));
    fireEvent.click(await screen.findByRole("button", { name: "Complete local connection" }));
    expect(await screen.findByRole("heading", { name: "demo local workspace" })).toBeInTheDocument();
    expect(window.sessionStorage.getItem("gitintent:local-agent-token")).toBe("test-local-token");
    expect(window.sessionStorage.getItem("gitintent:local-repository-path")).toBe(localRepository.path);
  });
});
