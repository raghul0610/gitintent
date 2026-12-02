import { supabase } from "./supabase";

export interface InstalledRepository {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  visibility: "public" | "private" | "internal";
  default_branch: string;
  html_url: string;
  owner: { login: string };
}
export interface AppInstallation {
  installation_id: number;
  account_login: string;
  account_type: "User" | "Organization";
  repository_selection: "all" | "selected";
}

async function invokeInstallation<T>(action: string, method: "GET" | "POST" = "GET", body?: unknown): Promise<T> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Sign in before managing GitHub App installations.");
  const url = new URL(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/github-app-install`);
  if (method === "GET") url.searchParams.set("action", action);
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
    },
    ...(method === "POST" ? { body: JSON.stringify({ action, ...((body ?? {}) as object) }) } : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? `GitHub App request failed (${response.status}).`);
  return result as T;
}

export async function getGitHubAppInstallUrl() {
  return invokeInstallation<{ url: string }>("start");
}
export async function completeGitHubAppInstallation(installationId: number, state: string) {
  const url = new URL(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/github-app-install`);
  url.searchParams.set("action", "complete");
  return invokeInstallation<{ installation: AppInstallation }>(`complete&installation_id=${installationId}&state=${encodeURIComponent(state)}`);
}
export async function listInstalledRepositories() {
  return invokeInstallation<{ repositories: InstalledRepository[] }>("repositories", "POST");
}
