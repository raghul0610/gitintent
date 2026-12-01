import type { LocalAgentHealth, RepositoryStatus } from "@gitintent/shared-contracts";

const LOCAL_AGENT_BASE_URL = "http://127.0.0.1:4317";

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

export class LocalAgentClientError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "LocalAgentClientError";
  }
}

async function request<T>(
  endpoint: string,
  options: { token?: string; body?: Record<string, unknown> } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body) headers["Content-Type"] = "application/json";
  if (options.token) headers["X-GitIntent-Token"] = options.token;

  let response: Response;
  try {
    response = await fetch(`${LOCAL_AGENT_BASE_URL}${endpoint}`, {
      method: options.body ? "POST" : "GET",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
  } catch {
    throw new LocalAgentClientError(
      "LOCAL_AGENT_UNAVAILABLE",
      "Cannot reach the local GitIntent agent. Start it on this computer and try again."
    );
  }

  const payload = await response.json().catch(() => ({})) as T & ApiErrorPayload;
  if (!response.ok) {
    throw new LocalAgentClientError(
      payload.error?.code ?? "LOCAL_AGENT_REQUEST_FAILED",
      payload.error?.message ?? "The local agent rejected the request."
    );
  }
  return payload;
}

export async function getLocalAgentHealth(): Promise<LocalAgentHealth> {
  return request<LocalAgentHealth>("/v1/health");
}

export async function discoverLocalRepository(path: string, token: string): Promise<RepositoryStatus> {
  const result = await request<{ repository: RepositoryStatus }>("/v1/repositories/discover", {
    token,
    body: { path }
  });
  return result.repository;
}

export async function refreshLocalRepository(path: string, token: string): Promise<RepositoryStatus> {
  const result = await request<{ repository: RepositoryStatus }>("/v1/repositories/status", {
    token,
    body: { path }
  });
  return result.repository;
}
