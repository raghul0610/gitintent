import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import type { GitRemote, RepositoryStatus } from "@gitintent/shared-contracts";
import type { ConnectedRepository } from "../auth/connected-repositories";
import { Badge, Button, Icon, Surface } from "../../components/ui";
import { RepositoryWorkspace } from "./repository-workspace";
import { LocalIntentAssistant } from "./local-intent-assistant";
import { fetchRepositoryRemotes, refreshLocalRepository } from "./local-agent-client";

type LocalSection = "overview" | "changes" | "branches" | "history" | "stashes" | "remotes" | "tags" | "operations";

const sections: Array<{ id: LocalSection; label: string; icon: "folder" | "fileDiff" | "branch" | "history" | "archive" | "pull" | "tag" | "settings" }> = [
  { id: "overview", label: "Overview", icon: "folder" },
  { id: "changes", label: "Changes", icon: "fileDiff" },
  { id: "branches", label: "Branches", icon: "branch" },
  { id: "history", label: "History", icon: "history" },
  { id: "stashes", label: "Stashes", icon: "archive" },
  { id: "remotes", label: "Remotes", icon: "pull" },
  { id: "tags", label: "Tags", icon: "tag" },
  { id: "operations", label: "Operations", icon: "settings" }
];

interface LocalRepositoryWorkspaceProps {
  repository: RepositoryStatus;
  agentToken: string;
  onDisconnect: () => void;
  cloudRepository: ConnectedRepository | null;
  onOpenCloudRepository: () => void;
  userId: string;
}

export function LocalRepositoryWorkspace({ repository: initialRepository, agentToken, onDisconnect, cloudRepository, onOpenCloudRepository, userId }: LocalRepositoryWorkspaceProps) {
  const [repository, setRepository] = useState(initialRepository);
  const [section, setSection] = useState<LocalSection>("overview");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [workspaceRevision, setWorkspaceRevision] = useState(0);
  const [lastActionResult, setLastActionResult] = useState<{ summary: string; verifiedAt: string; status: "success" | "error" } | null>(null);
  const [remotes, setRemotes] = useState<GitRemote[]>([]);
  const [assistantWidth, setAssistantWidth] = useState(380);
  const workspaceGridRef = useRef<HTMLDivElement | null>(null);

  function resizeAssistant(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.buttons !== 1 || !workspaceGridRef.current) return;
    const right = workspaceGridRef.current.getBoundingClientRect().right;
    setAssistantWidth(Math.max(320, Math.min(640, right - event.clientX)));
  }

  useEffect(() => {
    setRepository(initialRepository);
  }, [initialRepository]);

  const refresh = useCallback(async (): Promise<boolean> => {
    setRefreshing(true);
    setRefreshError(null);
    try {
      const [nextRepository, nextRemotes] = await Promise.all([refreshLocalRepository(repository.path, agentToken), fetchRepositoryRemotes(repository.path, agentToken)]);
      setRepository(nextRepository);
      setRemotes(nextRemotes);
      setWorkspaceRevision(revision => revision + 1);
      return true;
    } catch (error) {
      setRefreshError(error instanceof Error ? error.message : "Could not refresh the local repository.");
      return false;
    } finally {
      setRefreshing(false);
    }
  }, [repository.path, agentToken]);

  useEffect(() => {
    const refreshAfterAssistantAction = () => { void refresh(); };
    window.addEventListener("gitintent:refresh-local-repository", refreshAfterAssistantAction);
    return () => window.removeEventListener("gitintent:refresh-local-repository", refreshAfterAssistantAction);
  }, [refresh]);

  useEffect(() => {
    let active = true;
    void fetchRepositoryRemotes(repository.path, agentToken).then(value => { if (active) setRemotes(value); }).catch(() => undefined);
    return () => { active = false; };
  }, [repository.path, agentToken]);

  const handleActionComplete = useCallback(async (summary: string, status: "success" | "error" = "success") => {
    if (status === "success") {
      const refreshed = await refresh();
      if (!refreshed) {
        setLastActionResult({ summary: "Git operation executed and verified by the Local Agent, but the workspace refresh failed. Use Refresh before relying on the displayed repository state.", verifiedAt: new Date().toISOString(), status: "error" });
        throw new Error("The Git operation succeeded, but the workspace refresh failed. Use Refresh to load the latest repository state.");
      }
    }
    setLastActionResult({ summary, verifiedAt: new Date().toISOString(), status });
  }, [refresh]);

  const expectedRemotePath = cloudRepository ? `${cloudRepository.owner_login}/${cloudRepository.repository_name}`.toLowerCase() : null;
  const linkedRemote = expectedRemotePath ? remotes.find(remote => remote.url.replace(/\.git$/i, "").split("/").slice(-2).join("/").toLowerCase() === expectedRemotePath) : undefined;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-hidden">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate font-display text-2xl font-semibold">{repository.name}</h1>
            <Badge tone="success">Local</Badge>
            {linkedRemote ? <Badge tone="info">Linked to GitHub</Badge> : null}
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
          {linkedRemote && cloudRepository ? <Button size="sm" variant="outline" onClick={onOpenCloudRepository}>Open GitHub view</Button> : null}
          <Button size="sm" variant="secondary" onClick={onDisconnect}>Disconnect</Button>
        </div>
      </header>

      {refreshError ? <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 p-3 text-xs text-danger">{refreshError}</p> : null}

      {lastActionResult ? <Surface className={`border p-3 ${lastActionResult.status === "success" ? "border-success/30 bg-success/5" : "border-danger/30 bg-danger/5"}`}><div className="flex flex-wrap items-center justify-between gap-2"><div><p className={`text-xs font-semibold ${lastActionResult.status === "success" ? "text-success" : "text-danger"}`}>{lastActionResult.status === "success" ? "Operation completed and verified" : "Operation failed / needs attention"}</p><p className="mt-1 text-xs text-ink">{lastActionResult.summary}</p><p className="mt-1 text-[10px] text-ink-muted">{lastActionResult.status === "success" ? "Repository state refreshed" : "Refresh or verification needs attention"} · {new Date(lastActionResult.verifiedAt).toLocaleTimeString()}</p></div><Button size="sm" variant="ghost" onClick={() => setLastActionResult(null)}>Dismiss</Button></div></Surface> : null}

      <div ref={workspaceGridRef} style={{ "--local-assistant-width": `${assistantWidth}px` } as CSSProperties & { "--local-assistant-width": string }} className="grid min-h-0 flex-1 gap-3 overflow-y-auto xl:grid-cols-[190px_minmax(0,1fr)_6px_var(--local-assistant-width)] xl:overflow-hidden">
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
        <div className="min-h-[24rem] min-w-0 overflow-y-auto overscroll-contain pr-1">
          <RepositoryWorkspace
            key={workspaceRevision}
            repository={repository}
            agentToken={agentToken}
            section={section}
            refreshing={refreshing}
            refreshError={refreshError}
            onRefresh={() => void refresh()}
            onActionComplete={handleActionComplete}
          />
        </div>
        <div role="separator" aria-label="Resize intent assistant" aria-orientation="vertical" aria-valuemin={320} aria-valuemax={640} aria-valuenow={assistantWidth} tabIndex={0} onPointerDown={event => event.currentTarget.setPointerCapture(event.pointerId)} onPointerMove={resizeAssistant} onKeyDown={event => { if (event.key === "ArrowLeft") setAssistantWidth(width => Math.min(640, width + 12)); if (event.key === "ArrowRight") setAssistantWidth(width => Math.max(320, width - 12)); }} className="hidden h-full w-1 cursor-col-resize touch-none rounded-full bg-transparent hover:bg-accent/50 focus-visible:bg-accent/60 xl:block" />
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto"><LocalIntentAssistant repository={repository} token={agentToken} userId={userId} onNavigate={setSection} onActionComplete={handleActionComplete} /></div>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-[10px] text-ink-muted">
        <span>Local workspace · Git operations require an approved plan</span>
        <span className="font-mono">{repository.branch ?? "detached"}</span>
      </footer>
    </div>
  );
}
