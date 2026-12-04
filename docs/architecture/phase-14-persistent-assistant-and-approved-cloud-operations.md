# Phase 14 — persistent assistant and cloud operation execution

## User problems addressed

- The assistant must distinguish information questions ("What was the first commit?") from mutation requests ("Create a commit").
- Repository selection must survive refresh and sign-in restoration when the saved repository remains connected.
- Assistant conversation history must survive navigation and browser refresh for the selected repository.
- Provider API keys must remain memory-only and must never be included in persisted conversation state.
- The assistant panel must be wide enough to read and use comfortably, with a larger type scale and no decorative AI icon beside its title.

## Delivered in this branch

- Restore the last selected connected repository from browser local storage after authentication and repository list loading.
- Persist up to 100 assistant messages per repository in browser local storage. Provider keys and model settings are not persisted.
- Widen the desktop assistant column from 22rem to 28rem and increase navigation, header, and assistant message typography.
- Remove the decorative assistant logo from the assistant heading.
- Preserve the explicit repository switch action; selecting a repository is no longer the default on every page reload.

## Required cloud mutation architecture

Cloud operations must use the selected GitHub App installation and repository-scoped installation token. Do not reuse local-agent Git handlers for cloud repositories.

1. Parse a user request into a typed operation intent. Treat repository metadata, commit messages, paths, and file content as untrusted data.
2. Resolve requested files and read their current contents and blob SHAs from GitHub.
3. Generate a bounded edit proposal. Never accept arbitrary shell commands, raw Git arguments, or model-supplied API URLs.
4. Store a short-lived server-side plan bound to the authenticated user, connected repository, target branch, base commit SHA, file paths, expected blob SHAs, proposed content hashes, and operation type.
5. Return a reviewable diff and risk summary. Plan creation must not mutate the repository.
6. Require explicit user approval that submits only the opaque plan ID.
7. Revalidate plan ownership, expiry, approval state, base branch HEAD, and every expected file SHA immediately before execution.
8. Apply only allowlisted file operations through GitHub's Git Data API or Contents API using the scoped installation token. Create a new commit on the explicitly selected branch; never force-push or rewrite history.
9. Verify the resulting commit, changed paths, parent SHA, and branch HEAD from GitHub.
10. Append server-authored operation events and terminal success/failure state. Expire and invalidate plans after approval, rejection, execution, or stale-state detection.

## Safety and scope

- No general-purpose command execution endpoint.
- No browser-held GitHub installation token or service-role credential.
- No automatic approval, silent commits, branch rewrites, force pushes, merges, or deletes.
- File edits must use validated repository-relative paths, bounded file sizes, and supported text encodings.
- Provider API keys remain request-scoped and are never written to the operation-plan table, chat history, logs, or analytics.
- Actual cloud file editing and commit execution are not complete until server-side plan, approval, execution, verification, audit, recovery paths and tests are implemented.
