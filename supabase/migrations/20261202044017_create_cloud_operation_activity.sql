create table if not exists public.cloud_operation_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  repository_id uuid references public.connected_repositories(id) on delete set null,
  operation_type text not null check (operation_type ~ '^[a-z][a-z0-9-]{1,63}$'),
  summary text not null check (char_length(summary) between 1 and 500),
  status text not null default 'queued' check (status in ('queued','preparing','awaiting_approval','running','verifying','completed','failed','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cloud_operation_events (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.cloud_operation_runs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  sequence integer not null check (sequence > 0),
  status text not null check (status in ('queued','preparing','awaiting_approval','running','verifying','completed','failed','rejected')),
  step text not null check (char_length(step) between 1 and 80),
  message text not null check (char_length(message) between 1 and 500),
  created_at timestamptz not null default now(),
  unique (run_id, sequence)
);

create index if not exists cloud_operation_runs_user_created_idx
  on public.cloud_operation_runs (user_id, created_at desc);
create index if not exists cloud_operation_events_user_created_idx
  on public.cloud_operation_events (user_id, created_at desc);

alter table public.cloud_operation_runs enable row level security;
alter table public.cloud_operation_events enable row level security;

create policy "Users can read their cloud operation runs"
  on public.cloud_operation_runs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read their cloud operation events"
  on public.cloud_operation_events for select to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.cloud_operation_runs to authenticated;
grant select on public.cloud_operation_events to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.cloud_operation_events;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;
