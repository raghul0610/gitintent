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

AI inference uses a per-user provider configuration managed by that user's local agent. Open **AI settings** in the workspace to choose:

- **OpenRouter** — enter your own API key and an OpenRouter model ID (for example, `openrouter/free` or a model ID from the OpenRouter catalog). Your provider account controls free-tier quotas, billing and model availability.
- **Ollama** — enter a model already pulled locally (for example, `qwen2.5:3b`). Ollama must be running on the same computer at `http://127.0.0.1:11434`; no API key is required.

The selected model is called by the local agent through an OpenAI-compatible chat-completions interface. API keys are sent from the browser directly to the loopback local agent, retained in process memory only, and never returned by the configuration endpoint or stored in browser storage / GitIntent cloud. They are cleared when the local agent stops. A user must re-enter their key after restarting the agent. The existing environment variables (`GITINTENT_LLM_BASE_URL`, `GITINTENT_LLM_API_KEY`, and `GITINTENT_LLM_MODEL`) remain available as an optional startup default.

If no provider is configured or inference fails, GitIntent uses its deterministic rule-based fallback. The initial settings UI supports OpenRouter and Ollama; additional native provider adapters and dynamic model discovery can be added without changing the shared intent contract.

Phase 6 identifies and routes intents only. Mutations still require the Phase 7 validated plan and explicit approval flow. Pull requests, issues, releases, and Actions are navigable destinations, but their GitHub data and operations are reserved for Phase 8.


## Phase 7 — conversational planning and approval

The intent assistant now presents a chat-style conversation in the client. For a bounded set of already implemented local Git handlers, it can turn an interpreted request into a server-validated operation plan and display the summary, risk, warnings, and expiry inline. The user must explicitly approve the exact plan before execution.

The initial conversational operation adapter supports staging/unstaging all changes, commits with an explicit quoted message, named local branch create/switch/delete, and stash save/apply/pop/drop. If parameters are missing or the requested operation has no implemented typed handler, the assistant asks for clarification or directs the user to the Operations workspace instead of guessing. LLM output is never treated as executable Git arguments.

Rejecting a plan now invalidates its server-side plan ID. Approval still revalidates the repository fingerprint and operation-specific references before executing, then verifies the resulting state. This phase does not add remote synchronization or GitHub API execution; those remain separate roadmap work.


## Cloud foundation (Phase 8)

GitHub is used for sign-in through Supabase Auth. Repository access is intentionally a separate GitHub App permission grant; signing in does not automatically grant GitIntent access to private repositories or write permissions.

### Configure Supabase GitHub sign-in

1. In GitHub, create an OAuth App for GitIntent.
2. Set its Authorization callback URL to `https://uxrebaszudejyrpkcjfw.supabase.co/auth/v1/callback`.
3. In Supabase Dashboard → Authentication → Providers → GitHub, enable GitHub and enter the OAuth App client ID and client secret.
4. In Supabase Dashboard → Authentication → URL Configuration, allow `http://localhost:5173` for local development and add the exact production origin when deployed.
5. Copy the project's Project URL and publishable key into `apps/web/.env.local` using `apps/web/.env.example` as the template.
6. Run `pnpm install` to install the pinned Supabase JS client, then `pnpm dev`.

The Supabase publishable key is a browser-safe identifier. Never add a Supabase secret/service-role key or a GitHub App private key to a `VITE_*` variable.

### Cloud data model and activity

The connected repository table stores GitHub repository metadata under per-user RLS. Cloud operation runs/events are read-only to browser users and are intended to be written by the trusted worker. The main workspace activity bar subscribes to real Realtime events, so labels such as “Stashing changes”, “Creating tag”, and “Verifying result” must come from backend event records rather than simulated client progress.

The hosted Git executor is not yet enabled by this foundation. A GitHub App installation flow and isolated repository worker are required before remote or working-tree mutations can run in the cloud. Stash specifically requires a Git working tree; it cannot be implemented as a GitHub REST API call.

## GitHub App repository access (Phase 9)

GitHub OAuth sign-in and GitHub App repository authorization are separate. The GitHub App installation flow uses a backend-generated, single-use state token, verifies the returned installation against the GitHub App ID, and stores the installation against the authenticated Supabase user. Repository lists are fetched server-side using short-lived installation access tokens; the browser never receives the App private key or installation token.

### GitHub App configuration

For local development, configure the GitHub App at **Settings → Developer settings → GitHub Apps → GitIntent Cloud**:

- **Setup URL:** `http://localhost:5173/`
- **Callback URL:** not used for the installation flow; the Setup URL receives GitHub's `installation_id`, `setup_action`, and `state` query parameters.
- **Webhook:** not required for installation and repository discovery. Add a webhook later when GitHub events need to update the cloud workspace.
- Grant only the repository permissions the product actually uses. Metadata read is required; Contents read/write, Pull requests read/write, and Issues read/write are needed for the corresponding repository operations. Actions and Checks can be read-only for CI visibility.

For production, replace the Setup URL and the `GITINTENT_WEB_ORIGIN` secret with the deployed HTTPS origin, and add that exact origin to Supabase Auth's redirect URL allow-list.

### Supabase Edge Function secrets

The `github-app-install` Edge Function requires these server-side secrets:

- `GITHUB_APP_ID`: numeric GitHub App ID (not the Client ID).
- `GITHUB_APP_SLUG`: `gitintent-cloud`.
- `GITHUB_APP_PRIVATE_KEY`: full PEM contents of the downloaded private key.
- `GITHUB_INSTALL_STATE_SECRET`: random secret with at least 32 characters.
- `GITINTENT_WEB_ORIGIN`: `http://localhost:5173` for local development.

The Supabase Edge Function runtime also needs its project-provided `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` environment variables. Do not add the GitHub private key, service-role key, or any other secret to a browser-exposed `VITE_*` variable or to Git.

### Local verification

1. Start the web app with `pnpm dev` and sign in through GitHub.
2. Open **Repositories** in the workspace and choose **Install GitIntent Cloud**.
3. On GitHub, select the account and repositories to grant, then complete installation.
4. GitHub redirects to the configured Setup URL. GitIntent validates the single-use state and verifies the installation using its App JWT.
5. Select repositories in GitIntent and connect them. The backend re-fetches the installation's accessible repositories before saving the selection.
6. Refresh the page and confirm the installation and connected repositories remain visible.

The current phase provides secure installation association, installation-token-backed repository discovery, and repository selection persistence. It does not yet provide a hosted Git working-tree executor. Operations such as stash, rebase, local merge, and commit still require the separate isolated repository worker; they are not implemented by the GitHub REST API.


## Unified cloud and local workspace (Phase 21)

GitIntent exposes separate local and GitHub repository adapters behind shared workspace contracts. The workspace selects the execution target explicitly; assistant/model output cannot choose a backend or create executable Git commands.

### Local remote synchronization

Manage remotes and synchronize them from **Operations → Remote synchronization**. Adding, changing and removing remotes also requires an approved plan. Remote URLs are limited to HTTPS/SSH forms without embedded passwords, and the approval preview displays a credential-redacted destination.

- **Add / update / remove remote** changes the repository's remote configuration only after approval. Changing remote configuration invalidates any outstanding operation plans.
- **Fetch** downloads remote objects and refreshes remote-tracking refs without changing checked-out files.
- **Pull** requires a clean working tree and uses `git pull --ff-only`. Divergent histories are rejected; resolve them manually and prepare a new plan.
- **Push** publishes only the selected current branch. Git rejects non-fast-forward updates; force-push is not available.

Every operation is previewed, expires after two minutes, is single-use, and is bound to the repository state captured during planning. Execution requires explicit approval and is verified afterward. Git uses the computer's configured credential helper; GitIntent does not collect remote credentials.

### Install and pair the Local Agent

The connection dialog links to a source ZIP for the current implementation branch and explains the setup requirements:

1. Install Node.js 20+, Git, and pnpm 9.
2. Extract the source ZIP and open a terminal at the repository root.
3. Run `pnpm install`.
4. Run `pnpm dev:agent` and keep the terminal open.
5. Paste the one-time pairing token into GitIntent and select the local working-tree path.

The ZIP is a source distribution, not a signed standalone installer. The agent listens only on `127.0.0.1` and requires the exact configured browser Origin plus the pairing token. Remote configuration is part of the plan fingerprint; changing a remote invalidates outstanding plans. Fetch verification handles empty remotes, and push verification checks the actual push URL when a separate push URL is configured.

### Cloud/local capability boundary

The GitHub cloud workspace continues to use authenticated Supabase Edge Function requests and GitHub App installation permissions. Cloud file commits use their own repository/branch/file-SHA-bound plan and approval flow. Local fetch/pull/push are intentionally not routed through GitHub REST: they require a local working tree and the user's configured Git transport credentials. A hosted cloud Git worker is not implied by this phase.
