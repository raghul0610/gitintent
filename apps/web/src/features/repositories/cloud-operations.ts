import { supabase } from "../auth/supabase";

export interface CloudOperationPlan {
  id: string;
  summary: string;
  branch: string;
  baseCommitSha: string;
  status: "awaiting_approval";
  expiresAt: string;
  files: Array<{ path: string; expectedSha: string | null; content: string }>;
}
async function operationRequest<T>(action: string, body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session?.access_token) throw new Error("Your GitIntent session has expired. Sign in again.");
  const baseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!baseUrl || !key) throw new Error("Supabase environment configuration is missing.");
  const response = await fetch(baseUrl + "/functions/v1/github-app-install?action=" + action, {
    method: "POST",
    headers: { Authorization: "Bearer " + session.access_token, apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const payload = await response.json().catch(() => ({})) as { error?: string } & T;
  if (!response.ok) throw new Error(payload.error ?? `Cloud operation failed (${response.status}).`);
  return payload;
}
export function createCloudOperationPlan(input: {
  repositoryId: number; branch: string; summary: string; commitMessage: string;
  files: Array<{ path: string; content: string; expectedSha: string | null }>;
}) {
  return operationRequest<{ plan: CloudOperationPlan; runId: string }>("cloud-operation-plan", {
    repository_id: input.repositoryId, branch: input.branch, summary: input.summary,
    commit_message: input.commitMessage,
    files: input.files.map(file => ({ path: file.path, content: file.content, expected_sha: file.expectedSha }))
  });
}
export function approveCloudOperation(planId: string) {
  return operationRequest<{ success: boolean; commit?: { sha: string; url: string; branch: string; message: string; files: string[] }; pullRequest?: { number: number; title: string; state: string; merged?: boolean; url: string; mergeCommitSha?: string; review?: { id: number; state: string } }; issue?: { number: number; title: string; state: string; url: string }; release?: { id: number; tagName: string; name: string; draft: boolean; url: string } }>("cloud-operation-approve", { plan_id: planId });
}

export function rejectCloudOperation(planId: string) {
  return operationRequest<{ success: boolean; status: "rejected" }>("cloud-operation-reject", { plan_id: planId });
}

export function generateCloudFileEdit(input: {
  repositoryId: number; branch: string; path: string; request: string;
  provider: string; apiKey: string; model: string;
}) {
  return operationRequest<{ proposal: { path: string; summary: string; content: string; expectedSha: string; original: string } }>(
    "cloud-operation-generate",
    { repository_id: input.repositoryId, branch: input.branch, path: input.path, request: input.request,
      provider: input.provider, provider_api_key: input.apiKey.trim(), model: input.model.trim() }
  );
}
