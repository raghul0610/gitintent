import { supabase } from "../auth/supabase";

export type CloudAssistantDestination = "overview" | "files" | "branches" | "history" | "changes" | "pull-requests" | "general";
export interface CloudAssistantIntent {
  kind: "navigation" | "information" | "operation-request" | "clarification" | "unsupported";
  destination: CloudAssistantDestination;
  confidence: number;
  explanation: string;
  clarificationQuestion: string | null;
  relevantPaths: string[];
  proposal: { summary: string; steps: string[]; executable: false } | null;
  provider: string;
}
export interface CloudAssistantContext {
  repository: string;
  branch: string;
  defaultBranch: string;
  fileCount: number;
  recentCommits: Array<{ message: string; author: string; authoredAt: string | null; sha: string }>;
}
export interface CloudAssistantResponse { answer?: string; intent: CloudAssistantIntent; context: CloudAssistantContext }

export async function askCloudAssistant(repositoryId: number, ref: string, request: string, provider: string, apiKey: string, model: string): Promise<CloudAssistantResponse> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session?.access_token) throw new Error("Your GitIntent session has expired. Sign in again.");
  const baseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!baseUrl || !key) throw new Error("Supabase environment configuration is missing.");
  const url = new URL(baseUrl + "/functions/v1/github-app-install");
  url.searchParams.set("action", "assistant-intent");
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + session.access_token, apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ repository_id: repositoryId, ref, request, provider, provider_api_key: apiKey.trim(), model: model.trim() })
  });
  const payload = await response.json().catch(() => ({})) as { error?: string } & CloudAssistantResponse;
  if (!response.ok) throw new Error(payload.error ?? `Assistant request failed (${response.status}).`);
  return payload;
}
