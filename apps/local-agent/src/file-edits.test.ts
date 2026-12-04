import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { executeLocalFileEdit, planLocalFileEdit, rejectLocalFileEditPlan } from "./file-edits.js";

const provider = {
  provider: "openrouter" as const,
  baseUrl: "https://openrouter.ai/api/v1",
  apiKey: "test-key",
  model: "test/model"
};

describe("approved local file edits", () => {
  let repositoryPath: string;

  beforeEach(async () => {
    repositoryPath = await mkdtemp(join(tmpdir(), "gitintent-file-edit-"));
    execFileSync("git", ["init", "-b", "main", repositoryPath], { stdio: "ignore" });
    execFileSync("git", ["config", "user.name", "GitIntent Test"], { cwd: repositoryPath });
    execFileSync("git", ["config", "user.email", "gitintent-test@example.invalid"], { cwd: repositoryPath });
    await writeFile(join(repositoryPath, "example.ts"), "export const value = 1;\n");
    execFileSync("git", ["add", "example.ts"], { cwd: repositoryPath });
    execFileSync("git", ["commit", "-m", "initial"], { cwd: repositoryPath, stdio: "ignore" });
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await rm(repositoryPath, { recursive: true, force: true });
  });

  function mockProposal(content: string) {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: JSON.stringify({ summary: "Update value", content }) } }] })
    }));
  }

  it("creates a proposal without modifying the file, then writes only after approval", async () => {
    mockProposal("export const value = 2;\n");
    const plan = await planLocalFileEdit(repositoryPath, "example.ts", "Change value to 2", provider);
    expect(await readFile(join(repositoryPath, "example.ts"), "utf8")).toBe("export const value = 1;\n");

    await expect(executeLocalFileEdit(repositoryPath, plan.id, false)).rejects.toMatchObject({ code: "APPROVAL_REQUIRED" });
    await expect(executeLocalFileEdit(repositoryPath, plan.id, true)).resolves.toMatchObject({
      path: "example.ts", verified: true
    });
    expect(await readFile(join(repositoryPath, "example.ts"), "utf8")).toBe("export const value = 2;\n");
  });

  it("rejects a proposal if the file changes after generation", async () => {
    mockProposal("export const value = 2;\n");
    const plan = await planLocalFileEdit(repositoryPath, "example.ts", "Change value to 2", provider);
    await writeFile(join(repositoryPath, "example.ts"), "export const value = 3;\n");
    await expect(executeLocalFileEdit(repositoryPath, plan.id, true)).rejects.toMatchObject({ code: "EDIT_FILE_CHANGED" });
    expect(await readFile(join(repositoryPath, "example.ts"), "utf8")).toBe("export const value = 3;\n");
  });

  it("rejects traversal, Git metadata, and missing paths", async () => {
    await expect(planLocalFileEdit(repositoryPath, "../outside.ts", "edit", provider)).rejects.toMatchObject({ code: "INVALID_FILE_PATH" });
    await expect(planLocalFileEdit(repositoryPath, ".git/config", "edit", provider)).rejects.toMatchObject({ code: "INVALID_FILE_PATH" });
    await expect(planLocalFileEdit(repositoryPath, "missing.ts", "edit", provider)).rejects.toMatchObject({ code: "FILE_NOT_FOUND" });
  });

  it("blocks credential files and generated directories before contacting the model", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await writeFile(join(repositoryPath, ".env"), "API_KEY=secret");
    await expect(planLocalFileEdit(repositoryPath, ".env", "change it", provider)).rejects.toMatchObject({ code: "SENSITIVE_FILE_BLOCKED" });
    await expect(planLocalFileEdit(repositoryPath, "node_modules/package/index.js", "change it", provider)).rejects.toMatchObject({ code: "GENERATED_FILE_BLOCKED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a final-component symbolic link", async () => {
    const target = join(repositoryPath, "target.ts");
    const link = join(repositoryPath, "linked.ts");
    await writeFile(target, "export const value = 1;\\n");
    const { symlink } = await import("node:fs/promises");
    await symlink(target, link);
    await expect(planLocalFileEdit(repositoryPath, "linked.ts", "change it", provider)).rejects.toMatchObject({ code: "FILE_NOT_REGULAR" });
  });

  it("invalidates a rejected plan", async () => {
    mockProposal("export const value = 2;\n");
    const plan = await planLocalFileEdit(repositoryPath, "example.ts", "Change value to 2", provider);
    rejectLocalFileEditPlan(plan.id);
    await expect(executeLocalFileEdit(repositoryPath, plan.id, true)).rejects.toMatchObject({ code: "EDIT_PLAN_NOT_FOUND" });
  });
});
