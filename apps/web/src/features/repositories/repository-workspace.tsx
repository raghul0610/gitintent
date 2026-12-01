import type { RepositoryChange, RepositoryStatus } from "@gitintent/shared-contracts";
import { Badge, Button, Icon, Surface } from "../../components/ui";

type WorkspaceSection = "overview" | "changes" | "branches" | "history";

interface RepositoryWorkspaceProps {
  repository: RepositoryStatus;
  section: WorkspaceSection;
  refreshing: boolean;
  refreshError: string | null;
  onRefresh: () => void;
}

function ChangeRow({ change }: { change: RepositoryChange }) {
  const tone = change.kind === "conflicted" || change.kind === "deleted"
    ? "danger"
    : change.kind === "untracked"
      ? "info"
      : change.kind === "staged"
        ? "success"
        : "neutral";

  return (
    <div className="flex min-w-0 items-center gap-3 border-b border-line/70 py-3 last:border-0">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-hover text-ink-muted">
        <Icon name="fileDiff" size="sm" />
      </span>
      <span className="min-w-0 flex-1 truncate font-mono text-xs text-ink-secondary" title={change.path}>
        {change.path}
      </span>
      <Badge tone={tone}>{change.kind}</Badge>
      <span className="w-7 text-right font-mono text-[10px] text-ink-muted">{change.status}</span>
    </div>
  );
}

export function RepositoryWorkspace({
  repository,
  section,
  refreshing,
  refreshError,
  onRefresh
}: RepositoryWorkspaceProps) {
  if (section === "branches" || section === "history") {
    return (
      <Surface className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
        <span className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-surface-hover text-ink-muted">
          <Icon name={section === "branches" ? "branch" : "history"} size="lg" />
        </span>
        <h2 className="font-display text-lg font-semibold">
          {section === "branches" ? "Branch explorer is next" : "Commit history is next"}
        </h2>
        <p className="mt-2 max-w-md text-sm leading-6 text-ink-secondary">
          Repository connection is working. Detailed branch and commit navigation is part of Phase 4.
        </p>
      </Surface>
    );
  }

  if (section === "changes") {
    return (
      <Surface className="p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Working tree changes</h2>
            <p className="mt-1 text-xs text-ink-muted">{repository.counts.total} changed file(s)</p>
          </div>
          <Button variant="outline" size="sm" onClick={onRefresh} loading={refreshing}>
            <Icon name="refresh" size="sm" />
            Refresh
          </Button>
        </div>
        {refreshError ? <p role="alert" className="mb-3 text-xs text-danger">{refreshError}</p> : null}
        {repository.changes.length ? (
          <div>{repository.changes.map((change) => <ChangeRow key={`${change.status}:${change.path}`} change={change} />)}</div>
        ) : (
          <p className="py-10 text-center text-sm text-ink-muted">Working tree is clean. No changed files detected.</p>
        )}
      </Surface>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Surface className="p-4">
          <p className="text-xs text-ink-muted">Current branch</p>
          <div className="mt-2 flex items-center gap-2">
            <Icon name="branch" className="text-accent" />
            <span className="truncate text-sm font-medium">{repository.branch ?? "Detached HEAD"}</span>
          </div>
        </Surface>
        <Surface className="p-4">
          <p className="text-xs text-ink-muted">Latest commit</p>
          <div className="mt-2 flex items-center gap-2">
            <Icon name="commit" className="text-ink-muted" />
            <span className="font-mono text-sm">{repository.head ?? "No commits yet"}</span>
          </div>
        </Surface>
        <Surface className="p-4">
          <p className="text-xs text-ink-muted">Working tree</p>
          <div className="mt-2 flex items-center gap-2">
            <Badge tone={repository.isClean ? "success" : "warning"}>{repository.isClean ? "Clean" : "Changes detected"}</Badge>
            <span className="text-xs text-ink-muted">{repository.counts.total} file(s)</span>
          </div>
        </Surface>
        <Surface className="p-4">
          <p className="text-xs text-ink-muted">Upstream</p>
          <div className="mt-2 flex items-center gap-3 text-sm">
            <span className="inline-flex items-center gap-1"><Icon name="push" size="sm" />{repository.ahead}</span>
            <span className="inline-flex items-center gap-1"><Icon name="pull" size="sm" />{repository.behind}</span>
          </div>
        </Surface>
      </div>

      <Surface className="p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Repository status</h2>
            <p className="mt-1 break-all font-mono text-[11px] text-ink-muted">{repository.path}</p>
          </div>
          <Button variant="outline" size="sm" onClick={onRefresh} loading={refreshing}>
            <Icon name="refresh" size="sm" />
            Refresh
          </Button>
        </div>
        {refreshError ? <p role="alert" className="mb-3 text-xs text-danger">{refreshError}</p> : null}
        {repository.changes.length ? (
          <div>
            {repository.changes.slice(0, 8).map((change) => <ChangeRow key={`${change.status}:${change.path}`} change={change} />)}
            {repository.changes.length > 8 ? (
              <p className="pt-3 text-center text-xs text-ink-muted">
                {repository.changes.length - 8} more file(s). Open Changes to inspect the full list.
              </p>
            ) : null}
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-ink-muted">Working tree is clean. No changed files detected.</p>
        )}
      </Surface>
    </div>
  );
}
