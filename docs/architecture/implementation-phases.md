# GitIntent implementation phases

## Cloud-only product architecture

GitIntent is a browser-based GitHub workspace. It does not use a local agent, local Git process, local repository path, or local pairing workflow. The browser communicates with Supabase-authenticated Edge Functions; the trusted server uses the GitHub App installation to access repositories and perform supported operations.

## Delivery sequence

1. **Foundation and design system** — monorepo, frontend bootstrap, design tokens, reusable UI primitives, and CI.
2. **Application shell** — responsive workspace, navigation, repository selection, and persistent assistant layout.
3. **Supabase identity and persistence** — GitHub sign-in, user-scoped records, and Row Level Security.
4. **GitHub App authorization** — installation flow, single-use state validation, installation ownership, and repository discovery.
5. **Cloud repository workspace** — repository tree, file previews, branches, commit history, and branch comparisons.
6. **Repository-aware assistant** — user-configured model provider, repository context, navigation, information requests, and clarification.
7. **Approved cloud changes** — scoped file edits, diff review, explicit approval, safe write execution, and verification.
8. **Pull requests and reviews** — PR discovery, review submission, mergeability checks, and approved merge operations.
9. **Issues and releases** — issue creation/update and draft release creation/publication through approved plans.
10. **GitHub Actions visibility** — workflow run inspection and confirmed reruns of failed jobs.
11. **Persistent assistant and cloud UX** — restore selected repositories, preserve per-repository chat history, and refine workspace layout.
12. **Production hardening** — security review, migrations, observability, error recovery, accessibility, performance, and deployment validation.

## Architecture constraints

- GitHub is authoritative for repository content, branches, commits, pull requests, issues, releases, and Actions.
- Supabase provides authentication, persistence, Row Level Security, Realtime activity, and trusted Edge Function execution.
- GitHub App private keys, installation tokens, Supabase service-role credentials, and provider API keys remain server-side.
- LLM output is advisory structured data. It must never be treated as executable commands or authorization.
- Every supported state-changing operation requires a server-validated plan and explicit user approval.
- Plans are short-lived, single-use, and bound to the target repository and relevant object state.
- The server revalidates state before execution and verifies the resulting GitHub state afterward.
- The product does not access a user's local filesystem or execute local Git commands.

## Acceptance criteria

- A user can sign in through Supabase Auth and separately authorize selected repositories through the GitHub App.
- Repository data is scoped to the authenticated user and protected by RLS.
- Repository browsing and assistant context use authenticated cloud APIs.
- BYOK provider credentials are encrypted at rest and are not exposed to browser code after submission.
- The assistant can navigate and explain repository context without independently mutating GitHub.
- Every supported mutation displays its target, impact, and warnings before approval.
- Rejecting a plan prevents execution; stale or expired plans are rejected.
- CI runs Deno validation, TypeScript type checking, tests, and a production build.
- Production deployment is verified through a successful Vercel production deployment and a working assigned domain.
