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
