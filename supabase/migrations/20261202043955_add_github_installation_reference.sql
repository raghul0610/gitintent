alter table public.connected_repositories
  add column if not exists github_installation_id bigint;
