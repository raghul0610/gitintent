import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../features/auth/auth-provider";
import type { ConnectedRepository } from "../../features/auth";
import { AppShell } from "./app-shell";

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

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe("AppShell", () => {
  it("shows GitHub repository selection when no workspace is connected", async () => {
    render(<AuthProvider><AppShell /></AuthProvider>);
    expect(await screen.findByRole("heading", { name: "Repositories" })).toBeInTheDocument();
    expect(screen.getByText("Connect GitHub and select a repository to open its cloud workspace. No local agent or local repository access is required.")).toBeInTheDocument();
  });

  it("opens the cloud workspace after repository selection", async () => {
    render(<AuthProvider><AppShell /></AuthProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Select test repository" }));
    expect(await screen.findByRole("heading", { name: "owner/project" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Repository workspace sections" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Switch repository" })).toBeInTheDocument();
  });

});
