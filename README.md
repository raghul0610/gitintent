# GitIntent

GitIntent is an intent-driven Git workspace. Users express a Git objective in natural language; the system inspects repository context, proposes a validated plan, obtains approval, executes through controlled operation handlers, verifies the result, and updates the workspace.

## Stack

- React + TypeScript + Vite
- Tailwind CSS v3
- Lucide React
- pnpm workspaces
- Supabase is the planned application backend; no credentials or database schema are required in Phase 1.

## Requirements

- Node.js 20+
- pnpm 9+

## Development

```bash
pnpm install
pnpm dev
```

## Quality checks

```bash
pnpm typecheck
pnpm test
pnpm build
```

## Architecture status

Phase 1 establishes the monorepo, frontend foundation, design tokens, and reusable UI primitives. Repository integration, Supabase schema, authentication, Git execution, and GitHub authorization are intentionally not implemented in this phase.

See [docs/architecture/implementation-phases.md](docs/architecture/implementation-phases.md) for the phased delivery plan.


## Local repository integration (Phase 3)

GitIntent uses a small local companion process to inspect repositories on your computer. The web application cannot read arbitrary local folders directly, and Supabase Edge Functions do not have access to your filesystem.

### Requirements

- Node.js 20 or later
- pnpm 9.15.4
- Git installed and available on PATH

### Start the application

Install workspace dependencies once:

```bash
pnpm install
```

Run the web application in one terminal:

```bash
pnpm dev
```

Run the local agent in a second terminal:

```bash
pnpm dev:agent
```

The agent listens only on `127.0.0.1:4317` by default and prints a one-time pairing token. Open the web application, choose **Connect repository**, paste the token, and enter the absolute path to a Git working-tree folder.

### Local agent configuration

- `GITINTENT_LOCAL_PORT`: loopback port; defaults to `4317`.
- `GITINTENT_LOCAL_TOKEN`: optional pairing token override; must contain at least 32 characters. If omitted, a cryptographically random token is generated at startup.
- `GITINTENT_ALLOWED_ORIGINS`: comma-separated exact browser origins. Defaults to `http://localhost:5173,http://127.0.0.1:5173`.

If you use a deployed web origin, add its exact origin to `GITINTENT_ALLOWED_ORIGINS` before starting the local agent. Do not use wildcard origins.

### Security boundary in Phase 3

- The local agent binds exclusively to loopback; it does not listen on the LAN.
- Browser requests must include an exact allowlisted Origin and a pairing token for repository endpoints.
- Pairing tokens are held in application memory only and are not written to local storage.
- Git is invoked with fixed argument arrays through `execFile`; no shell or LLM-generated command execution is exposed.
- Phase 3 endpoints are read-only: repository discovery, current branch/HEAD metadata, upstream ahead/behind counts, and porcelain working-tree status.
- No file contents are read or uploaded. Repository paths and Git status metadata are returned to the browser after the user selects a folder.
- Git write operations are not available in this phase.


## Git workspace navigation (Phase 4)

After connecting a repository, the workspace exposes read-only navigation for:

- Local and remote branches, current branch, upstream tracking, and ahead/behind counts.
- Commit history across reachable refs, including parent hashes and ref decorations for graph rendering.
- Working-tree and staged file diffs, plus selected commit diffs.
- Stash entries, configured remotes, and tags.

The local agent exposes authenticated POST endpoints under `/v1/repositories` for these views. Diff paths are repository-relative literal pathspecs and are validated before Git is invoked. Remote URLs are sanitized before being returned to the browser so embedded credentials and query strings are not exposed.

Phase 4 remains read-only. Checkout, branch creation/deletion, stash apply/pop/drop, fetch/pull/push, tag mutation, and all other state-changing Git operations are reserved for the validated and approval-gated operation layer in later phases.


## Core Git operations (Phase 5)

The **Operations** workspace supports stage-all, unstage-all, commit, local branch creation/switching/safe deletion, and stash save/apply/pop/drop.

Every write follows a two-step flow:

1. The local agent validates the typed operation and creates a short-lived plan bound to the repository path, HEAD, current branch and working-tree status.
2. The user reviews the summary, risk and warnings, then explicitly approves execution. The agent rechecks the repository fingerprint before invoking a fixed Git argument list and verifies the resulting state.

Plans expire after two minutes, are held in local-agent memory, and are single-use. If repository state changes after preview, execution is rejected and a new plan is required. The agent does not accept shell commands or LLM-generated command strings.

Branch deletion uses Git's non-force safety check. Branch switching and stash application require a clean working tree. Commit hooks configured by the repository may run as part of an approved commit.

Remote fetch/pull/push, merge conflict resolution, tag mutation and GitHub-side actions are not included in this phase. They require separately designed remote authorization, conflict handling and recovery behavior.


## Intent understanding (Phase 6)

The Intent Assistant routes natural-language requests across grouped Git and GitHub capabilities. It does not translate user text into shell commands. The local agent validates the returned intent against a fixed destination catalog.

An optional OpenAI-compatible chat-completions provider can improve interpretation of less common or context-heavy requests. Configure these variables in the environment of the local-agent process before starting it:

- `GITINTENT_LLM_BASE_URL`: provider API base URL, for example the provider's OpenAI-compatible `/v1` base.
- `GITINTENT_LLM_API_KEY`: provider API key.
- `GITINTENT_LLM_MODEL`: model identifier.

When all three are present, the local agent sends the request to `{base URL}/chat/completions`. The key stays in the local agent and is never sent to the browser. If the provider is not configured or a request fails, GitIntent uses its deterministic local routing fallback.

Phase 6 identifies and routes intents only. Mutations still require the Phase 7 validated plan and explicit approval flow. Pull requests, issues, releases, and Actions are navigable destinations, but their GitHub data and operations are reserved for Phase 8.
