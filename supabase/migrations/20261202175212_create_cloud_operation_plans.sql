-- Phase 15: server-only, approval-bound cloud Git operation plans.
create table if not exists public.cloud_operation_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  repository_id uuid not null references public.connected_repositories(id) on delete cascade,
  installation_id bigint not null,
  github_repository_id bigint not null,
  repository_full_name text not null check (repository_full_name ~ '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$'),
  target_branch text not null check (char_length(target_branch) between 1 and 255),
  base_commit_sha text not null check (base_commit_sha ~ '^[0-9a-f]{40}$'),
  operation_type text not null check (operation_type in ('commit-files')),
  summary text not null check (char_length(summary) between 1 and 500),
  commit_message text not null check (char_length(commit_message) between 1 and 200),
  files jsonb not null check (jsonb_typeof(files) = 'array' and jsonb_array_length(files) between 1 and 20),
  run_id uuid references public.cloud_operation_runs(id) on delete set null,
  status text not null default 'awaiting_approval' check (status in ('awaiting_approval','approved','executing','completed','failed','rejected','expired','stale')),
  result_commit_sha text,
  expires_at timestamptz not null default (now() + interval '10 minutes'),
  approved_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cloud_operation_plans_user_created_idx
  on public.cloud_operation_plans(user_id, created_at desc);
alter table public.cloud_operation_plans enable row level security;
-- No client policies or grants: only the Edge Function service role may access plan contents.
revoke all on public.cloud_operation_plans from anon, authenticated;
