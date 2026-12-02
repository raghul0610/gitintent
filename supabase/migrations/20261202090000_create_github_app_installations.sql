create table if not exists public.github_app_installations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  installation_id bigint not null unique,
  account_login text not null check (char_length(account_login) between 1 and 100),
  account_type text not null check (account_type in ('User', 'Organization')),
  repository_selection text not null check (repository_selection in ('all', 'selected')),
  suspended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists github_app_installations_user_idx
  on public.github_app_installations (user_id, updated_at desc);

alter table public.github_app_installations enable row level security;

create policy "Users can read their own GitHub App installations"
  on public.github_app_installations for select to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.github_app_installations to authenticated;
revoke insert, update, delete on public.github_app_installations from anon, authenticated;

create table if not exists public.github_installation_states (
  state_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.github_installation_states enable row level security;
revoke all on public.github_installation_states from anon, authenticated;
