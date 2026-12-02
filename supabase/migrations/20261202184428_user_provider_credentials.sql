create table if not exists public.user_provider_credentials (
  user_id uuid primary key references auth.users (id) on delete cascade,
  provider text not null check (provider in ('openai','openrouter','groq','together','mistral','deepseek','anthropic','google')),
  model text not null check (char_length(model) between 1 and 160),
  ciphertext text not null,
  iv text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_provider_credentials enable row level security;

-- Credentials are accessed only by the authenticated Edge Function through its
-- server-side service-role client. Browser roles receive no table privileges.
revoke all on table public.user_provider_credentials from public, anon, authenticated;
grant all on table public.user_provider_credentials to service_role;
