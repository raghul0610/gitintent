import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);
import { AppShell } from "./app-shell";
import { AuthProvider } from "../../features/auth/auth-provider";

function renderAppShell() {
  return render(<AuthProvider><AppShell /></AuthProvider>);
}

describe("AppShell", () => {
  it("renders the workspace landmarks and disconnected state", () => {
    renderAppShell();
    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Intent chat assistant" })).toBeInTheDocument();
    expect(screen.getByText("Connect a repository to get started")).toBeInTheDocument();
  });

  it("switches the active workspace section", () => {
    renderAppShell();
    fireEvent.click(screen.getByRole("button", { name: "Branches" }));
    expect(screen.getByRole("heading", { name: "Branches", level: 1 })).toBeInTheDocument();
    expect(screen.getByText("Inspect local and remote branch context.")).toBeInTheDocument();
  });

  it("exposes the Phase 4 repository navigation sections", () => {
    renderAppShell();
    fireEvent.click(screen.getByRole("button", { name: "Stashes" }));
    expect(screen.getByRole("heading", { name: "Stashes", level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeInTheDocument();
  });

  it("supports mobile navigation and closes it after section selection", () => {
    renderAppShell();
    fireEvent.click(screen.getByRole("button", { name: "Open mobile workspace navigation" }));
    const mobileNavigation = screen.getByRole("navigation", { name: "Mobile workspace sections" });
    fireEvent.click(within(mobileNavigation).getByRole("button", { name: "History" }));
    expect(screen.getByRole("heading", { name: "History", level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Mobile workspace sections" })).not.toBeInTheDocument();
  });

  it("can hide and restore the intent assistant on wide layouts", () => {
    renderAppShell();
    expect(screen.getByRole("complementary", { name: "Intent chat assistant" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hide intent assistant" }));
    expect(screen.queryByRole("complementary", { name: "Intent chat assistant" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show intent assistant" }));
    expect(screen.getByRole("complementary", { name: "Intent chat assistant" })).toBeInTheDocument();
  });

  it("exposes the approval-gated operations workspace", () => {
    renderAppShell();
    fireEvent.click(screen.getByRole("button", { name: "Operations" }));
    expect(screen.getByRole("heading", { name: "Operations", level: 1 })).toBeInTheDocument();
    expect(screen.getByText("Prepare, review, and approve core Git operations.")).toBeInTheDocument();
  });

});