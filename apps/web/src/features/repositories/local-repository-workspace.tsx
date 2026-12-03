import { useCallback, useEffect, useState } from "react";
import type { IntentDestination, RepositoryStatus } from "@gitintent/shared-contracts";
import { Badge, Button, Icon, Surface } from "../../components/ui";
import { RepositoryWorkspace } from "./repository-workspace";
import { refreshLocalRepository } from "./local-agent-client";

type LocalSection = "overview" | "changes" | "branches" | "history" | "stashes" | "remotes" | "tags" | "operations" | "github";

const sections: Array<{ id: LocalSection; label: string; icon: "folder" | "fileDiff" | "branch" | "history" | "archive" | "gitPullRequest" | "tag" | "settings" | "github" }> = [
  { id: "overview", label: "Overview", icon: "folder" },
  { id: "changes", label: "Changes", icon: "fileDiff" },
  { id: "branches", label: "Branches", icon: "branch" },
  { id: "history", label: "History", icon: "history" },
  { id: "stashes", label: "Stashes", icon: "archive" },
  { id: "remotes", label: "Remotes", icon: "gitPullRequest" },
  { id: "tags", label: "Tags", icon: "tag" },
  { id: "operations", label: "Operations", icon: "settings" },
  { id: "github", label: "GitHub", icon: "github" }
];

interface LocalRepositoryWorkspaceProps {
  repository: RepositoryStatus;
  agentToken: string;
  onDisconnect: () => void;
}

export function LocalRepositoryWorkspace({ repository: initialRepository, agentToken, onDisconnect }: LocalRepositoryWorkspaceProps) {
  const [repository, setRepository] = useState(initialRepository);
  const [section, setSection] = useState<LocalSection>("overview");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  useEffect(() => {
    setRepository(initialRepository);
  }, [initialRepository]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setRefreshError(null);
    try {
      setRepository(await refreshLocalRepository(repository.path, agentToken));
    } catch (error) {
      setRefreshError(error instanceof Error ? error.message : "Could not refresh the local repository.");
    } finally {
      setRefreshing(false);
    }
  }, [repository.path, agentToken]);

  const githubDestination: IntentDestination | null = section === "github" ? "pull-requests" : null;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-hidden">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate font-display text-2xl font-semibold">{repository.name}</h1>
            <Badge tone="success">Local</Badge>
            <Badge tone={repository.isClean ? "success" : "warning"}>{repository.isClean ? "Clean" : `${repository.counts.total} changes`}</Badge>
          </div>
          <p className="mt-1 break-all font-mono text-[11px] text-ink-muted">{repository.path}</p>
          <p className="mt-1 text-xs text-ink-secondary">
            {repository.branch ?? "Detached HEAD"} · {repository.head ?? "No commits"} · ↑{repository.ahead} ↓{repository.behind}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" variant="outline" loading={refreshing} onClick={() => void refresh()}>
            <Icon name="refresh" size="sm" /> Refresh
          </Button>
          <Button size="sm" variant="secondary" onClick={onDisconnect}>Disconnect</Button>
        </div>
      </header>

      {refreshError ? <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 p-3 text-xs text-danger">{refreshError}</p> : null}

      <div className="grid min-h-0 flex-1 gap-3 overflow-hidden xl:grid-cols-[190px_minmax(0,1fr)]">
        <Surface className="min-h-0 overflow-y-auto p-2">
          <p className="px-3 pb-2 pt-2 text-[10px] font-semibold uppercase tracking-[.15em] text-ink-muted">Local repository</p>
          <nav aria-label="Local repository sections" className="grid gap-1">
            {sections.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={section === item.id ? "page" : undefined}
                onClick={() => setSection(item.id)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs transition-colors ${section === item.id ? "bg-accent/10 font-medium text-accent" : "text-ink-secondary hover:bg-surface-hover"}`}
              >
                <Icon name={item.icon} size="sm" />
                {item.label}
              </button>
            ))}
          </nav>
        </Surface>
        <div className="min-h-0 min-w-0 overflow-y-auto overscroll-contain pr-1">
          <RepositoryWorkspace
            repository={repository}
            agentToken={agentToken}
            section={section}
            githubDestination={githubDestination}
            refreshing={refreshing}
            refreshError={refreshError}
            onRefresh={() => void refresh()}
          />
        </div>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-[10px] text-ink-muted">
        <span>Local workspace · Git operations require an approved plan</span>
        <span className="font-mono">{repository.branch ?? "detached"}</span>
      </footer>
    </div>
  );
}
