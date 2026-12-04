import { supabase } from "../auth/supabase";

export type CloudAssistantDestination = "overview" | "files" | "branches" | "history" | "changes" | "pull-requests" | "issues" | "releases" | "actions" | "general";
export interface CloudAssistantIntent {
  kind: "navigation" | "information" | "operation-request" | "clarification" | "unsupported";
  destination: CloudAssistantDestination;
  confidence: number;
  explanation: string;
  clarificationQuestion: string | null;
  relevantPaths: string[];
  proposal: { summary: string; steps: string[]; executable: false; operationType?: "close-pull-request" | "commit-files" | "create-issue" | "update-issue" | "create-release-draft" | "publish-release"; planId?: string; pullRequestNumber?: number; pullRequestUrl?: string; issueNumber?: number; fileChanges?: Array<{ path: string; original: string; content: string }> } | null;
  provider: string;
}
export interface CloudAssistantContext {
  repository: string;
  branch: string;
  defaultBranch: string;
  fileCount: number;
  recentCommits: Array<{ message: string; author: string; authoredAt: string | null; sha: string }>;
}
export interface CloudAssistantMessage { role: "user" | "assistant"; content: string }
export interface CloudAssistantResponse { answer?: string; intent: CloudAssistantIntent; context: CloudAssistantContext }
export interface ProviderCredentialStatus { provider: string; model: string; updatedAt: string }

async function invokeAssistantFunction<T>(action: string, method: "GET" | "POST" = "GET", body?: unknown): Promise<T> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session?.access_token) throw new Error("Your GitIntent session has expired. Sign in again.");
  const baseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!baseUrl || !key) throw new Error("Supabase environment configuration is missing.");
  const url = new URL(baseUrl + "/functions/v1/github-app-install");
  url.searchParams.set("action", action);
  const response = await fetch(url, {
    method,
    headers: { Authorization: "Bearer " + session.access_token, apikey: key, "Content-Type": "application/json" },
    ...(method === "POST" ? { body: JSON.stringify(body ?? {}) } : {})
  });
  const payload = await response.json().catch(() => ({})) as { error?: string } & T;
  if (!response.ok) throw new Error(payload.error ?? `Request failed (${response.status}).`);
  return payload;
}

export function getProviderCredentialStatus(): Promise<{ credential: ProviderCredentialStatus | null; encryptionConfigured: boolean }> {
  return invokeAssistantFunction("provider-credential-status");
}

export function saveProviderCredential(provider: string, apiKey: string, model: string): Promise<{ saved: boolean; provider: string; model: string }> {
  return invokeAssistantFunction("provider-credential-save", "POST", { provider, provider_api_key: apiKey, model });
}

export function deleteProviderCredential(provider: string): Promise<{ deleted: boolean }> {
  return invokeAssistantFunction("provider-credential-delete", "POST", { provider });
}

export function askCloudAssistant(
  repositoryId: number,
  ref: string,
  request: string,
  provider: string,
  model: string,
  conversationHistory: CloudAssistantMessage[] = []
): Promise<CloudAssistantResponse> {
  // Provider credentials are account-scoped and decrypted only inside the Edge Function.
  // Never send a raw API key from the browser for repository-aware assistant requests.
  return invokeAssistantFunction("assistant-intent", "POST", {
    repository_id: repositoryId,
    ref,
    request,
    provider,
    model: model.trim(),
    conversation_history: conversationHistory.slice(-12)
  });
}

export interface SharedAssistantMessage { role: "user" | "assistant"; content: string }

export function askSharedAssistant(
  request: string,
  context: Record<string, unknown>,
  conversationHistory: SharedAssistantMessage[] = []
): Promise<{ answer: string; intent: { kind: "navigation" | "information" | "operation-request" | "clarification" | "unsupported"; destination: "overview" | "changes" | "branches" | "history" | "stashes" | "remotes" | "tags" | "operations" | "issues" | "releases" | "actions" | "general"; confidence: number; clarificationQuestion: string | null }; provider: string; model: string }> {
  return invokeAssistantFunction("assistant-chat", "POST", {
    request,
    context,
    conversation_history: conversationHistory.slice(-12)
  });
}

export function askSharedFileEdit(
  request: string,
  context: { path: string; currentFileContent: string },
  conversationHistory: SharedAssistantMessage[] = []
): Promise<{ proposal: { summary: string; content: string }; provider: string; model: string }> {
  return invokeAssistantFunction("assistant-chat", "POST", {
    task: "file-edit",
    request,
    context,
    conversation_history: conversationHistory.slice(-12)
  });
}
