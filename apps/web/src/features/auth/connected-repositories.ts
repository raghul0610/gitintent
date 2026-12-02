import { supabase } from "./supabase";

export interface ConnectedRepository {
  id: string;
  github_repository_id: number;
  github_installation_id: number | null;
  full_name: string;
  owner_login: string;
  repository_name: string;
  default_branch: string | null;
  visibility: "public" | "private" | "internal";
  html_url: string;
  created_at: string;
  updated_at: string;
}

export type ConnectedRepositoryInput = Pick<
  ConnectedRepository,
  "github_repository_id" | "github_installation_id" | "full_name" | "owner_login" |
  "repository_name" | "default_branch" | "visibility" | "html_url"
>;

function requireSupabase() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

export async function listConnectedRepositories(): Promise<ConnectedRepository[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from("connected_repositories")
    .select("id, github_repository_id, github_installation_id, full_name, owner_login, repository_name, default_branch, visibility, html_url, created_at, updated_at")
    .order("updated_at", { ascending: false });

  if (error) throw new Error(`Could not load connected repositories: ${error.message}`);
  return (data ?? []) as ConnectedRepository[];
}

export async function saveConnectedRepository(repository: ConnectedRepositoryInput): Promise<ConnectedRepository> {
  const client = requireSupabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) throw new Error("Sign in before connecting a repository.");

  const { data, error } = await client
    .from("connected_repositories")
    .upsert({ ...repository, user_id: user.id, updated_at: new Date().toISOString() }, { onConflict: "user_id,github_repository_id" })
    .select("id, github_repository_id, github_installation_id, full_name, owner_login, repository_name, default_branch, visibility, html_url, created_at, updated_at")
    .single();

  if (error) throw new Error(`Could not save connected repository: ${error.message}`);
  return data as ConnectedRepository;
}

export async function disconnectRepository(repositoryId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from("connected_repositories").delete().eq("id", repositoryId);
  if (error) throw new Error(`Could not disconnect repository: ${error.message}`);
}
