import { useEffect, useState } from "react";
import { listConnectedRepositories, type ConnectedRepository } from "../../features/auth";
import { useAuth, GitHubAppInstallation } from "../../features/auth";
import type { RepositoryStatus } from "@gitintent/shared-contracts";
import { RepositoryConnectDialog } from "../../features/repositories/repository-connect-dialog";
import { LocalRepositoryWorkspace } from "../../features/repositories/local-repository-workspace";
import { discoverLocalRepository } from "../../features/repositories/local-agent-client";
import { CloudRepositoryWorkspace } from "../../features/repositories/cloud-repository-workspace";
import { Badge, Button, Icon } from "../ui";

type WorkspaceMode = "local" | "cloud";

const LOCAL_PATH_KEY = "gitintent:local-repository-path";
const LOCAL_TOKEN_KEY = "gitintent:local-agent-token";
const WORKSPACE_MODE_KEY = "gitintent:workspace-mode";

function Brand() {
  return (
    <a href="/" className="flex min-w-0 items-center gap-3" aria-label="GitIntent workspace home">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-surface-hover text-accent">
        <Icon name="branch" size="lg" />
      </span>
      <span className="truncate font-display text-xl font-bold tracking-tight text-ink">GitIntent</span>
    </a>
  );
}

export function AppShell() {
  const { user, signOut } = useAuth();
  const [repository, setRepository] = useState<ConnectedRepository | null>(null);
  const [localRepository, setLocalRepository] = useState<RepositoryStatus | null>(null);
  const [localToken, setLocalToken] = useState("");
  const [mode, setMode] = useState<WorkspaceMode>("cloud");
  const [selecting, setSelecting] = useState(true);
  const [restoring, setRestoring] = useState(true);
  const [connectLocalOpen, setConnectLocalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const savedMode = window.sessionStorage.getItem(WORKSPACE_MODE_KEY);
    const savedPath = window.sessionStorage.getItem(LOCAL_PATH_KEY);
    const savedToken = window.sessionStorage.getItem(LOCAL_TOKEN_KEY);

    const restoreCloud = listConnectedRepositories()
      .then((items) => {
        const savedId = window.localStorage.getItem("gitintent:selected-repository");
        const saved = items.find((item) => item.id === savedId) ?? items[0] ?? null;
        if (active) setRepository(saved);
        if (!saved) window.localStorage.removeItem("gitintent:selected-repository");
        return saved;
      })
      .catch(() => {
        if (active) setRepository(null);
        return null;
      });

    const restoreLocal = savedPath && savedToken
      ? discoverLocalRepository(savedPath, savedToken)
          .then((result) => {
            if (active) {
              setLocalRepository(result);
              setLocalToken(savedToken);
            }
            return true;
          })
          .catch(() => {
            if (active) {
              window.sessionStorage.removeItem(LOCAL_PATH_KEY);
              window.sessionStorage.removeItem(LOCAL_TOKEN_KEY);
              setLocalRepository(null);
              setLocalToken("");
            }
            return false;
          })
      : Promise.resolve(false);

    void Promise.all([restoreCloud, restoreLocal]).then(([savedCloud, restoredLocal]) => {
      if (!active) return;
      const nextMode: WorkspaceMode = savedMode === "local" && restoredLocal ? "local" : "cloud";
      setMode(nextMode);
      setSelecting(nextMode === "cloud" && !savedCloud);
    }).finally(() => {
      if (active) setRestoring(false);
    });

    return () => { active = false; };
  }, [user?.id]);

  function selectRepository(value: ConnectedRepository) {
    setRepository(value);
    window.localStorage.setItem("gitintent:selected-repository", value.id);
    setMode("cloud");
    window.sessionStorage.setItem(WORKSPACE_MODE_KEY, "cloud");
    setSelecting(false);
  }

  function switchRepository() {
    setRepository(null);
    window.localStorage.removeItem("gitintent:selected-repository");
    setMode("cloud");
    window.sessionStorage.setItem(WORKSPACE_MODE_KEY, "cloud");
    setSelecting(true);
  }

  function connectLocal(value: RepositoryStatus, token: string) {
    setLocalRepository(value);
    setLocalToken(token);
    window.sessionStorage.setItem(LOCAL_PATH_KEY, value.path);
    window.sessionStorage.setItem(LOCAL_TOKEN_KEY, token);
    window.sessionStorage.setItem(WORKSPACE_MODE_KEY, "local");
    setMode("local");
    setSelecting(false);
  }

  function disconnectLocal() {
    window.sessionStorage.removeItem(LOCAL_PATH_KEY);
    window.sessionStorage.removeItem(LOCAL_TOKEN_KEY);
    window.sessionStorage.setItem(WORKSPACE_MODE_KEY, "cloud");
    setLocalRepository(null);
    setLocalToken("");
    setMode("cloud");
    setSelecting(!repository);
  }

  function switchMode(nextMode: WorkspaceMode) {
    setMode(nextMode);
    window.sessionStorage.setItem(WORKSPACE_MODE_KEY, nextMode);
    if (nextMode === "cloud" && !repository) setSelecting(true);
    else setSelecting(false);
    if (nextMode === "local" && !localRepository) setConnectLocalOpen(true);
  }

  return (
    <div className="flex h-[100dvh] min-h-0 min-w-[320px] flex-col overflow-hidden bg-canvas text-ink">
      <header className="z-20 flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 py-2 backdrop-blur sm:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <Brand />
          <span className="hidden h-6 w-px bg-line md:block" />
          <nav aria-label="Workspace mode" className="flex items-center gap-1 rounded-lg border border-line p-1">
            <Button size="sm" variant={mode === "local" ? "secondary" : "ghost"} onClick={() => switchMode("local")}>
              <Icon name="folder" size="sm" /> Local
            </Button>
            <Button size="sm" variant={mode === "cloud" ? "secondary" : "ghost"} onClick={() => switchMode("cloud")}>
              <Icon name="pull" size="sm" /> GitHub
            </Button>
          </nav>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {mode === "local" && localRepository ? <Badge tone="success">Local · {localRepository.name}</Badge> : null}
          {mode === "cloud" && repository ? <Badge tone="success">{repository.repository_name}</Badge> : null}
          <span className="hidden max-w-44 truncate text-xs text-ink-muted lg:inline" title={user?.email ?? undefined}>{user?.email}</span>
          <Button variant="ghost" size="sm" onClick={() => window.dispatchEvent(new Event("gitintent:open-assistant-settings"))}><Icon name="settings" size="sm" /> Assistant settings</Button>
          <Button variant="ghost" size="sm" onClick={() => void signOut().catch(() => undefined)}>Sign out</Button>
        </div>
      </header>

      {restoring ? (
        <main className="flex min-w-0 flex-1 items-center justify-center">
          <p className="text-sm text-ink-muted">Restoring your workspace…</p>
        </main>
      ) : mode === "local" && localRepository && localToken ? (
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-3 sm:p-4 lg:p-5">
          <LocalRepositoryWorkspace repository={localRepository} agentToken={localToken} userId={user?.id ?? "anonymous"} onDisconnect={disconnectLocal} cloudRepository={repository} onOpenCloudRepository={() => switchMode("cloud")} />
        </main>
      ) : mode === "cloud" && selecting ? (
        <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-[1400px]">
            <div className="mb-6">
              <p className="mb-2 font-mono text-[10px] uppercase tracking-[.18em] text-ink-muted">GitHub repository access</p>
              <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">Repositories</h1>
              <p className="mt-2 text-sm text-ink-secondary">Choose a connected GitHub repository or connect a local working tree.</p>
              <div className="mt-4">
                <Button variant="outline" onClick={() => setConnectLocalOpen(true)}>
                  <Icon name="folder" size="sm" /> Connect local repository
                </Button>
              </div>
            </div>
            <GitHubAppInstallation onRepositorySelected={selectRepository} />
          </div>
        </main>
      ) : mode === "cloud" && repository ? (
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-3 sm:p-4 lg:p-5">
          <CloudRepositoryWorkspace repository={repository} userId={user?.id ?? "anonymous"} onSwitchRepository={switchRepository} />
        </main>
      ) : (
        <main className="flex min-w-0 flex-1 items-center justify-center p-6">
          <div className="max-w-md text-center">
            <h1 className="text-lg font-semibold">Connect a local repository</h1>
            <p className="mt-2 text-sm text-ink-secondary">Start the GitIntent Local Agent, then pair it with a repository on this computer.</p>
            <Button className="mt-4" onClick={() => setConnectLocalOpen(true)}>Connect local repository</Button>
          </div>
        </main>
      )}

      <footer className="flex h-8 shrink-0 items-center justify-between border-t border-line bg-surface/80 px-4 text-[10px] text-ink-muted sm:px-6">
        <span>{mode === "local" && localRepository ? `Local repository · ${localRepository.name}` : repository ? `GitHub repository · ${repository.full_name}` : "No repository selected"}</span>
        <span className="font-mono">GITINTENT · 0.1.0</span>
      </footer>

      <RepositoryConnectDialog open={connectLocalOpen} onOpenChange={setConnectLocalOpen} onConnected={connectLocal} />
    </div>
  );
}
