import { useEffect, useState } from "react";
import { listConnectedRepositories, type ConnectedRepository } from "../../features/auth";
import { useAuth, GitHubAppInstallation } from "../../features/auth";
import { CloudRepositoryWorkspace } from "../../features/repositories/cloud-repository-workspace";
import { Badge, Button, Icon } from "../ui";

function Brand() {
  return (
    <a href="/" className="flex min-w-0 items-center gap-3" aria-label="GitIntent workspace home">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-accent/30 bg-[#f97316]/10 text-[#f97316]">
        <svg viewBox="0 0 40 40" className="h-7 w-7" fill="none" aria-hidden="true"><path d="M11 8v24M11 13h10a8 8 0 0 1 8 8v11" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"/><circle cx="11" cy="8" r="4" fill="currentColor"/><circle cx="11" cy="32" r="4" fill="currentColor"/><circle cx="29" cy="32" r="4" fill="currentColor"/><path d="m23 16 6 5 6-5" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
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
  const [soundEnabled, setSoundEnabled] = useState(() => window.localStorage.getItem("gitintent:click-sounds") !== "off");

  function toggleSounds() {
    const next = !soundEnabled;
    setSoundEnabled(next);
    window.localStorage.setItem("gitintent:click-sounds", next ? "on" : "off");
    if (next) window.dispatchEvent(new Event("gitintent:preview-sound"));
  }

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
          <Button variant="ghost" size="sm" onClick={toggleSounds} aria-label={soundEnabled ? "Turn click sounds off" : "Turn click sounds on"}>{soundEnabled ? "Sound on" : "Sound off"}</Button>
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
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-1.5 sm:p-2 lg:p-2.5">
          <CloudRepositoryWorkspace repository={repository} userId={user?.id ?? "anonymous"} onSwitchRepository={switchRepository} />
        </main>
      ) : null}

    </div>
  );
}
