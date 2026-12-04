# GitIntent

GitIntent is a cloud-based, intent-driven GitHub workspace. Connect a GitHub account through the GitIntent GitHub App, select a repository, and work with repository files, branches, commits, pull requests, issues, releases, and GitHub Actions from the browser.

The Intent Assistant uses the AI provider and model configured by each user. Provider credentials are encrypted and stored server-side in Supabase; raw provider keys are never exposed to the browser after submission. GitHub mutations are prepared as server-side plans and require explicit user approval before execution.

## Architecture

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS v3.
- **Identity and persistence:** Supabase Auth, PostgreSQL, Row Level Security, and Realtime.
- **Repository authorization:** GitHub App installations with least-privilege repository permissions.
- **AI:** User-configured provider credentials and model selection; inference runs through the Supabase Edge Function.
- **GitHub operations:** GitHub REST API calls from the trusted Edge Function. The browser never receives GitHub App private keys, installation access tokens, or Supabase service-role credentials.
- **Execution model:** Repository reads are performed through authenticated cloud APIs. Mutations use short-lived, state-bound plans, explicit approval, and post-operation verification.

GitIntent is cloud-only. It does not require a local companion process, local pairing token, local Git executable, or access to a user's filesystem.

## Development

Requirements: Node.js 20+ and pnpm 9.15.4.

```bash
pnpm install
pnpm dev
```

## Environment

Create `apps/web/.env.local` from `apps/web/.env.example`:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
```

Only browser-safe Supabase project URL and publishable key belong in Vite variables. Never place service-role keys, GitHub App private keys, installation tokens, encryption keys, or provider API keys in `VITE_*` variables.

The Supabase Edge Function `github-app-install` requires server-side configuration for the GitHub App, Supabase service access, allowed web origin, and provider credential encryption. Configure these values as Supabase Function secrets, not repository files.

## Quality checks

```bash
pnpm typecheck
pnpm test
pnpm build
```

CI validates the Supabase Edge Function with Deno, then runs frontend type checking, tests, and the production build.

## Security and operation model

- GitHub sign-in and GitHub App installation are separate authorization steps.
- Users grant repository access through the GitHub App installation screen.
- The Edge Function verifies the authenticated Supabase user and installation ownership before accessing repositories.
- Provider credentials are encrypted at rest and decrypted only inside the Edge Function.
- Mutating GitHub actions require a valid, unexpired operation plan and explicit approval.
- The server revalidates the target repository and relevant object state before applying a mutation.
- Source browsing is read-only; supported writes are limited to the explicit GitHub operation catalog.

## Deployment

The production frontend is deployed from the repository's `main` branch to Vercel. Configure the two browser-safe Supabase environment variables in Vercel and configure all privileged credentials as Supabase Function secrets. Keep Vercel deployment protection enabled unless public access is explicitly intended.
