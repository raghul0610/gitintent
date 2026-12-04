# Phase 15 — approved cloud Git operations

## Scope delivered

This phase adds a deliberately narrow cloud write path: prepare and approve a commit containing an edit to one existing UTF-8 text file on a selected branch.

The browser can load a file, edit its complete contents, submit a plan, inspect the current and proposed content, and explicitly approve or reject the plan. The browser never receives a GitHub installation token or Supabase service-role key.

## Server workflow

1. Authenticate the GitIntent user through Supabase Auth.
2. Resolve the connected repository by both user ID and GitHub repository ID; verify ownership of the associated GitHub App installation.
3. Mint an installation access token scoped to that repository.
4. Resolve the target branch HEAD and fetch the current file blob. Reject stale client blob SHAs.
5. Store a ten-minute, single-use plan in `cloud_operation_plans`. The table has RLS enabled and no grants or client policies; only the Edge Function service role can read or mutate plan payloads.
6. On explicit approval, atomically claim the plan by changing `awaiting_approval` to `executing`. Re-check repository identity, branch HEAD, and every file SHA.
7. Create Git blobs, a Git tree, and a commit whose sole parent is the captured base commit. Update the selected ref with `force: false`.
8. Fetch and verify the created commit and its parent, persist the terminal plan state, and append activity events.
9. Explicit rejection changes the plan to `rejected`; it cannot be replayed.

## Initial limitations

- One existing text file per commit in the current UI. The API enforces a maximum of 20 files and 500 KB total for future multi-file clients.
- No delete, rename, binary, symlink, executable-bit, shell, merge, rebase, force-push, or branch-protection changes.
- The composer currently accepts proposed complete file contents from the user. Automatic LLM code generation and wiring the assistant transcript to generate these edits remain follow-up work; the assistant must not claim it has changed a file until a verified commit is returned.
- Branch protection and insufficient GitHub App permissions will cause GitHub to reject the ref update. The app installation must have repository **Contents: Read and write** permission, and the user may need to approve the updated permission on GitHub.
- The Supabase migration must be applied and the Edge Function redeployed before cloud operations are available.

## Operational safety notes

- Plans expire after ten minutes and are bound to the authenticated user, connected repository, installation, branch, base commit, and expected file blob SHA.
- Approval submits only the opaque plan ID.
- The execution path uses the GitHub Git Data API and never invokes a shell.
- The GitHub ref update uses `force: false`; no history rewrite is intended.
- Provider keys are not part of the operation plan.
- A failed execution is surfaced as failed. Re-fetch GitHub state before preparing another plan; do not blindly replay a failed operation.

## Required validation before production

- Apply migration `20261202120000_create_cloud_operation_plans.sql`.
- Confirm GitHub App Contents read/write permission and reinstall/approve updated permissions if GitHub requests it.
- Deploy `github-app-install` Edge Function.
- Run `pnpm typecheck`, `pnpm test`, and `pnpm build`.
- Test plan expiry, duplicate approval, rejected plan replay, changed branch HEAD, changed file SHA, protected branch rejection, and successful commit verification on a disposable test repository.
