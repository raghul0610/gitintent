create table if not exists public.connected_repositories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  github_repository_id bigint not null,
  full_name text not null check (char_length(full_name) between 3 and 255),
  owner_login text not null check (char_length(owner_login) between 1 and 100),
  repository_name text not null check (char_length(repository_name) between 1 and 100),
  default_branch text,
  visibility text not null default 'private' check (visibility in ('public', 'private', 'internal')),
  html_url text not null check (html_url like 'https://github.com/%'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, github_repository_id)
);

create index if not exists connected_repositories_user_updated_idx
  on public.connected_repositories (user_id, updated_at desc);

alter table public.connected_repositories enable row level security;

create policy "Users can read their connected repositories"
  on public.connected_repositories for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can connect their own repositories"
  on public.connected_repositories for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their connected repositories"
  on public.connected_repositories for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can disconnect their own repositories"
  on public.connected_repositories for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.connected_repositories to authenticated;
