# GitIntent implementation phases

## Delivery sequence

1. **Foundation and design system** — monorepo, frontend bootstrap, design tokens, shared UI primitives, CI.
2. **Application shell** — top navigation, repository sidebar, workspace canvas, intent sidebar, status bar, responsive layout.
3. **Repository integration** — repository discovery, selection, Git availability, context, working-tree status.
4. **Git workspace and navigation** — branches, graph, commits, diffs, stashes, remotes, tags, breadcrumbs.
5. **Core Git operations** — typed operation handlers with validation, approval, execution, verification, and recovery.
6. **Intent understanding** — structured LLM intent extraction, context/entity resolution, ambiguity handling.
7. **Planning and approval** — plan schema, risk analysis, rejection constraints, alternatives, expiry, state fingerprints.
8. **GitHub and pull requests** — GitHub authorization, PR lifecycle, reviews, checks, mergeability, merge operations.
9. **Security and verification** — permission enforcement, audit, safe execution, state synchronization, recovery.
10. **Customization and production readiness** — resizable panels, accessibility, performance, comprehensive tests and deployment.
11. **Cloud Git workspace** — repository tree, file previews, branch browsing, commit history, branch comparisons and pull-request discovery.
12. **Repository-aware intent assistant** — persistent conversational interface, repository metadata context, relevant file discovery, clarification and non-executable proposals.
13. **Approved cloud changes** — scoped file edits, diff review, explicit approval, safe write execution, verification and recovery.
14. **Persistent assistant and cloud UX** — restore the selected repository, preserve per-repository chat history, and improve the assistant workspace layout.
15. **Approved cloud Git operations** — server-only operation plans, explicit approval/rejection, stale-state validation, GitHub commit creation, and post-commit verification.

## Phase 7 acceptance

- Natural-language operation requests are converted only into existing typed, allowlisted Git operations; model output never supplies executable commands or arguments.
- Requests with missing or ambiguous parameters receive a clarification instead of a guessed operation.
- The assistant presents responses as a persistent-in-session chat transcript and renders operation plans inline.
- Plans show the server-generated summary, risk, warnings, and expiry before approval.
- Approval executes only the exact server-side plan ID; repository fingerprints and operation-specific refs are revalidated by the local agent.
- Rejected plans are explicitly invalidated server-side and cannot be replayed.
- Successful execution is followed by repository-state verification and a refreshed repository view.
- The initial conversational adapter supports only a deliberately bounded subset of existing handlers (stage/unstage all, commit with an explicit quoted message, local branch create/switch/delete with an explicit name, and stash save/apply/pop/drop). Other recognized operations remain clarification/navigation-only until their parameter schemas and handlers are implemented.
- Tests cover rejected-plan invalidation and the existing plan approval/staleness protections.

## Architecture constraints

- Git is authoritative for local repository state; GitHub is authoritative for remote GitHub resources.
- Supabase is the application backend and authentication provider, with GitHub as the only sign-in provider.
- Supabase Edge Functions do not have access to a user's local filesystem. Local Git operations require a separately designed local execution component.
- LLM output is advisory structured data. It must never be executed as a shell command.
- Every state-changing operation requires a validated, user-approved execution plan.
- A rejected plan must not execute; alternative plans must respect the user's rejection constraints.
- Never expose service-role credentials, GitHub tokens, or arbitrary command execution to the browser.

## Phase 1 acceptance

- Workspace manifests and application build configuration are committed.
- React + TypeScript + Vite + Tailwind CSS v3 are configured.
- Design tokens, typography, icon registry, and reusable UI primitives are centralized.
- Reduced-motion preferences and keyboard focus treatment are respected.
- CI runs type checking, tests, and production build.

## Phase 2 acceptance

- Responsive application shell with top navigation, repository navigation, central workspace, intent assistant, and status bar.
- Navigation selection changes the active workspace view without implying repository data exists.
- Sidebar and intent assistant visibility controls work at supported viewport sizes.
- Repository-dependent actions remain unavailable until Phase 3.
- Semantic landmarks, accessible control labels, keyboard focus, and reduced-motion behavior are preserved.
- Shell interaction and rendering are covered by component tests.



## Phase 3 acceptance

- A separate local companion process binds only to loopback and reports Git availability.
- Browser requests are restricted by exact Origin allowlist and a cryptographically random pairing token.
- Repository selection accepts an explicit absolute path; the agent resolves it to a canonical Git working-tree root.
- Git is invoked with fixed argument arrays through `execFile`; no shell invocation or arbitrary command endpoint exists.
- Repository inspection returns repository name/path, current branch, HEAD, clean/dirty state, changed-file statuses, and upstream ahead/behind counts.
- Repository discovery and status inspection are read-only. No file contents are read or uploaded, and no Git write operations are exposed.
- The web application can connect, display repository context, list working-tree changes, and refresh status.
- Unit tests cover Git porcelain parsing, origin/host/token validation, and the browser API client.
- GitHub Actions runs type checking, tests, and production builds for both the web app and local agent on every pull request, including stacked feature branches.

## Phase 4 acceptance

- Branch navigation lists local and remote refs, current branch, commit, upstream and ahead/behind metadata.
- Commit history returns bounded results with parent relationships, author, timestamp, subject and ref decorations for graph rendering.
- Changes view supports selected-file unstaged and staged diffs; history supports selected-commit diffs.
- Stash entries, remotes and tags are discoverable through dedicated workspace sections.
- Remote URL credentials and query strings are redacted before remote metadata reaches the browser.
- Diff requests validate repository-relative paths, use literal Git pathspecs and accept only validated commit hashes.
- All new endpoints require the existing local-agent pairing token and exact Origin allowlist.
- No Git state-changing operations are introduced in this phase.
- Tests cover temporary Git repositories, branch classification, commit parent relationships, diff path validation, stash/tag/remotes discovery, and remote credential redaction.
- GitHub Actions runs type checking, tests and production builds for both applications on every pull request.


## Phase 5 acceptance

- The local agent exposes only typed, allowlisted Git operations; no arbitrary command or shell endpoint exists.
- Every operation is first validated and represented by a short-lived server-side plan.
- Execution requires explicit approval of the plan ID; rejected or expired plans cannot execute.
- The repository path, HEAD, current branch and complete porcelain status are fingerprinted at plan time and rechecked before execution.
- Stage-all, unstage-all, commit, local branch create/switch/delete, and stash save/apply/pop/drop are supported.
- Branch deletion uses Git's safe non-force mode; branch switching and stash application require a clean working tree.
- Stash plans are bound to the selected stash object hash, not only its mutable list selector.
- Successful operations are followed by repository-state verification; failures do not trigger an unsafe automatic rollback.
- Operations are protected by the existing loopback binding, exact Origin allowlist, pairing token and bounded JSON body.
- Temporary-repository tests cover approval, stale plans, branch safety, commit, stage/unstage and stash behavior.
- Network synchronization (fetch/pull/push), merge conflict resolution and GitHub-side operations remain outside this local-only phase until remote authorization and recovery semantics are designed.


## Phase 6 acceptance

- Natural-language requests are classified into navigation, operation requests, information requests, clarification requests, or unsupported requests.
- Intent routing covers the repository lifecycle and common local Git domains, including working-tree changes, branches, history, remotes, tags, stashes, and core operations.
- GitHub resource intents have explicit destinations for pull requests, issues, releases, and Actions without claiming that GitHub data access is implemented before Phase 8.
- The intent output is a validated shared-contract object with a bounded confidence score, domain, destination, explanation, and optional clarification question.
- Users can configure their own selected provider cloud model or local Ollama model through AI Settings; the selected provider is called by their loopback local agent.
- selected provider API keys are submitted directly to the paired local agent, held in process memory only, never returned to the browser, and cleared when the agent stops. Ollama requires no API key.
- Existing environment variables remain available as optional local-agent startup defaults.
- A deterministic rule-based fallback remains available when no provider is configured or the provider fails.
- The LLM is instructed to return structured intent only. Model output is schema-checked and cannot supply shell commands, arbitrary endpoints, or executable arguments.
- State-changing requests are identified but not executed. Phase 7 planning and approval plus Phase 5 typed handlers remain mandatory.
- The intent endpoint is protected by the local agent's existing loopback, Origin allowlist, pairing-token, and request-size controls.
- Tests cover local and GitHub routing, clarification, malformed/empty input, provider fallback, and the authenticated HTTP endpoint.


## Phase 8 — cloud identity, repository ownership and live activity foundation

- Supabase GitHub OAuth establishes the application identity; GitHub repository authorization is a separate GitHub App installation and must not be conflated with sign-in.
- Connected repository metadata is persisted per authenticated user in `public.connected_repositories`; every row is protected by owner-scoped RLS.
- Cloud operation runs and append-only event records are persisted in `public.cloud_operation_runs` and `public.cloud_operation_events`. Browser clients can read only their own activity; only the trusted cloud worker may write execution events.
- The workspace activity bar subscribes to authenticated user's operation events through Supabase Realtime. It renders server-originated status/step/message values; it does not synthesize progress or use timers.
- Supabase publishable credentials may be present in the browser. Service-role/secret keys and GitHub App private keys must remain server-side.
- The current local Git workspace remains available as a development adapter. It is not represented as the hosted cloud executor.
- GitHub App installation, server-side installation-token issuance, isolated repository runtime, typed cloud plan/approval/execute handlers, worker deployment, and end-to-end event production are follow-on Phase 8 work. No cloud mutation is considered supported until those components exist and verification is implemented.


## Phase 11 — cloud Git workspace

- The selected repository workspace loads data through authenticated Supabase Edge Function endpoints using a GitHub App installation access token scoped to the selected repository.
- Repository trees are bounded and expose truncation; file previews validate paths and reject binary or oversized files.
- Branches, recent commits, branch comparisons and open pull requests are read-only.
- Users can browse a branch without switching or modifying the remote branch.
- The default branch is the source-of-truth branch; comparisons are labelled as remote branch comparisons, not a local working tree.
- No repository contents, branches, refs, commits or pull requests are mutated in this phase.
- The browser never receives GitHub App private keys, installation access tokens, or service-role credentials.
- Every cloud workspace request is authenticated, verifies that the repository is connected to the current user, and mints a repository-scoped installation token.
- Empty repositories, binary files, oversized files, truncated trees and API failures have explicit UI states.


## Phase 12 — repository-aware intent assistant

- A persistent assistant is available beside the cloud repository workspace and follows the selected repository and branch.
- Every request is authenticated and checked against the user's connected repository before repository context is loaded.
- Context includes the selected repository, branch, bounded file-path inventory and recent commit metadata. File contents are not sent to the language model automatically.
- The assistant classifies navigation, information, operation requests, clarification and unsupported requests into a bounded response contract.
- Relevant file suggestions must be exact paths returned by GitHub for the selected repository; users can open those files in the read-only file explorer.
- Ambiguous requests receive one focused clarification rather than an invented action.
- State-changing requests produce a non-executable proposal only. No file edits, Git operations, commits, branch changes or pull-request mutations are performed.
- Each user supplies their own provider API key and model ID through the assistant UI (BYOK). GitIntent does not centrally provision or subsidize model usage.
- The key is held only in page memory and sent in the authenticated HTTPS request to the Edge Function; it is not stored in Supabase, browser storage, account settings, or telemetry.
- The Edge Function uses the submitted key only for that request, never returns or persists it, and falls back to deterministic routing when no key is supplied or the provider fails.
- Only repository metadata, file paths and recent commit summaries are sent to the optional model. Repository file contents are not included in model prompts.
- Model output is schema-checked, confidence is bounded, and suggested file paths are intersected with the actual repository tree.
- Provider failures fall back to deterministic routing; browser clients never receive the GitHub installation token or service-role credential. User-provided provider API keys are request-scoped and never persisted.
- Tests cover navigation routing, clarification, relevant file opening, and non-executable operation proposals.

## User-owned model credentials (Phase 12)

- Every user brings an selected provider API key and selects a model ID in the assistant panel.
- The key is held in React component memory only, cleared on page reload/unmount, and never written to localStorage, sessionStorage, cookies, Supabase tables, or telemetry.
- The authenticated Edge Function validates request size and key/model formats, uses the submitted key for one selected provider request, and does not echo or persist credentials.
- No key is shared between users or repositories. Users manage key revocation, provider access, and billing with selected provider.
- Without a key, the assistant is explicitly in deterministic rules-only mode; it does not imply an LLM is available.

## Phase 13 boundary

- Phase 12 does not perform code generation or repository writes.
- Actual cloud edits require separate implementation of scoped write permissions, diff generation, approval-bound plans, state fingerprints, execution, verification, audit events and recovery.


## Phase 15 acceptance

- Cloud write plans are stored server-side and cannot be read or modified by browser roles.
- Every plan is bound to the authenticated user, connected repository, GitHub installation, target branch HEAD, and expected file blob SHA.
- Plan creation never mutates GitHub.
- Approval and rejection are explicit, single-use state transitions.
- Before execution, repository ownership, installation ownership, branch HEAD, and every file SHA are revalidated.
- The initial cloud writer supports only bounded UTF-8 text file edits and commit creation through GitHub's Git Data API.
- Ref updates use `force: false`; no shell, arbitrary Git arguments, force push, delete, merge, or rebase endpoint is exposed.
- Successful commits are fetched and verified against the expected parent before the operation is marked completed.
- Activity events record plan readiness, rejection, successful completion, or failure.
- Tests cover expiry, duplicate approval, rejected-plan replay, stale branch/file state, and successful verification before enabling production execution.


## Phase 21 — unified cloud and local workspace

- The workspace has explicit execution targets: `local-agent` and `github-cloud`. The active repository adapter, not model output, selects the target.
- Shared contracts define Git operations, execution targets, repository identity and remote synchronization status without pretending local and GitHub APIs have identical capabilities.
- Local fetch, pull and push are typed operations handled by the paired Local Agent. They use the existing server-side short-lived plan, explicit approval, single-use execution, and post-operation verification lifecycle.
- Fetch downloads objects and updates remote-tracking refs without changing the checked-out working tree.
- Pull requires a clean working tree and uses fast-forward-only integration. Divergent histories are rejected; GitIntent does not create merge commits or resolve conflicts.
- Push publishes only the selected current branch and never force-updates a remote. Non-fast-forward updates are rejected by Git.
- Remote names and branch names are validated; all Git invocations use fixed argument arrays, never a shell or model-generated command.
- Remote credentials remain in the user's Git credential helper and are never collected by GitIntent.
- The local connection UI provides a source ZIP and installation/pairing steps for Node.js, Git and pnpm. It clearly distinguishes the source distribution from a signed standalone installer.
- Cloud GitHub browsing and cloud file-commit operations remain separate from local working-tree synchronization. Fetch/pull/push are not falsely exposed as GitHub REST operations; a hosted cloud working-tree worker remains a separate deployment capability.
- Tests cover remote sync planning, clean-tree requirements, fast-forward-only pull, non-force push and verification against a temporary bare remote.

- Remote configuration can be added, updated and removed through the same approval-gated plan lifecycle. Remote URLs are restricted to HTTPS/SSH forms without embedded passwords, sanitized destinations are displayed in previews, and remote configuration is included in the repository-state fingerprint so stale plans are rejected.
- Fetch verification confirms `FETCH_HEAD` resolves to a Git object; pull and push verify the resulting commit state.
