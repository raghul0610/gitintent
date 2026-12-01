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
