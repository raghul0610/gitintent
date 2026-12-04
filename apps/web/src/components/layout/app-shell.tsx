import { useEffect, useState } from "react";
import { listConnectedRepositories, type ConnectedRepository } from "../../features/auth";
import { useAuth, GitHubAppInstallation } from "../../features/auth";
import { CloudRepositoryWorkspace } from "../../features/repositories/cloud-repository-workspace";
import { Badge, Button, Icon } from "../ui";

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
  const [selecting, setSelecting] = useState(true);
  const [restoring, setRestoring] = useState(true);

  useEffect(() => {
    let active = true;
    void listConnectedRepositories().then(items => {
      const savedId = window.localStorage.getItem("gitintent:selected-repository");
      const saved = items.find(item => item.id === savedId) ?? items[0] ?? null;
      if (!active) return;
      setRepository(saved);
      setSelecting(!saved);
      if (saved) window.localStorage.setItem("gitintent:selected-repository", saved.id);
      else window.localStorage.removeItem("gitintent:selected-repository");
    }).catch(() => {
      if (active) {
        setRepository(null);
        setSelecting(true);
      }
    }).finally(() => {
      if (active) setRestoring(false);
    });
    return () => { active = false; };
  }, [user?.id]);

  function selectRepository(value: ConnectedRepository) {
    setRepository(value);
    window.localStorage.setItem("gitintent:selected-repository", value.id);
    setSelecting(false);
  }

  function switchRepository() {
    setRepository(null);
    window.localStorage.removeItem("gitintent:selected-repository");
    setSelecting(true);
  }

  return (
    <div className="flex h-[100dvh] min-h-0 min-w-[320px] flex-col overflow-hidden bg-canvas text-ink">
      <header className="z-20 flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 py-2 backdrop-blur sm:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <Brand />
          <span className="hidden h-6 w-px bg-line md:block" />
          <Badge tone="success">GitHub Cloud</Badge>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {repository ? <Badge tone="success">{repository.repository_name}</Badge> : null}
          <span className="hidden max-w-44 truncate text-xs text-ink-muted lg:inline" title={user?.email ?? undefined}>{user?.email}</span>
          <Button variant="ghost" size="sm" onClick={() => window.dispatchEvent(new Event("gitintent:open-assistant-settings"))}><Icon name="settings" size="sm" /> Assistant settings</Button>
          <Button variant="ghost" size="sm" onClick={() => void signOut().catch(() => undefined)}>Sign out</Button>
        </div>
      </header>

      {restoring ? (
        <main className="flex min-w-0 flex-1 items-center justify-center">
          <p className="text-sm text-ink-muted">Restoring your cloud workspace…</p>
        </main>
      ) : selecting ? (
        <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-[1400px]">
            <div className="mb-6">
              <p className="mb-2 font-mono text-[10px] uppercase tracking-[.18em] text-ink-muted">GitHub repository access</p>
              <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">Repositories</h1>
              <p className="mt-2 text-sm text-ink-secondary">Connect GitHub and select a repository to open its cloud workspace. No local agent or local repository access is required.</p>
            </div>
            <GitHubAppInstallation onRepositorySelected={selectRepository} />
          </div>
        </main>
      ) : repository ? (
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-3 sm:p-4 lg:p-5">
          <CloudRepositoryWorkspace repository={repository} userId={user?.id ?? "anonymous"} onSwitchRepository={switchRepository} />
        </main>
      ) : null}

      <footer className="flex h-8 shrink-0 items-center justify-between border-t border-line bg-surface/80 px-4 text-[10px] text-ink-muted sm:px-6">
        <span>{repository ? `GitHub repository · ${repository.full_name}` : "No repository selected"}</span>
        <span className="font-mono">GITINTENT · 0.1.0 · CLOUD</span>
      </footer>
    </div>
  );
}
