import { useEffect, useState } from "react";
import type { ConnectedRepository } from "../../features/auth";
import { useAuth, GitHubAppInstallation } from "../../features/auth";
import { Badge, Button, Icon, IconButton } from "../ui";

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
  const [activeRepository, setActiveRepository] = useState<ConnectedRepository | null>(null);
  const [selectingRepository, setSelectingRepository] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // A repository is deliberately session-scoped. Every fresh authenticated app
  // session starts at repository selection instead of restoring a stale local path.
  useEffect(() => {
    try {
      window.localStorage.removeItem("gitintent.workspace.v1");
      window.sessionStorage.removeItem("gitintent.agent-token.v1");
    } catch {
      // Storage is optional; the cloud repository flow does not depend on it.
    }
  }, []);

  function handleRepositorySelected(repository: ConnectedRepository) {
    setActiveRepository(repository);
    setSelectingRepository(false);
  }

  function changeRepository() {
    setActiveRepository(null);
    setSelectingRepository(true);
  }

  return (
    <div className="flex h-screen min-h-[560px] min-w-[320px] flex-col overflow-hidden bg-canvas text-ink">
      <header className="z-20 flex h-16 shrink-0 items-center justify-between border-b border-line bg-surface/90 px-4 backdrop-blur sm:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <IconButton icon="more" label={sidebarCollapsed ? "Expand navigation" : "Collapse navigation"} size="sm" onClick={() => setSidebarCollapsed((value) => !value)} />
          <Brand />
          <span className="hidden h-6 w-px bg-line md:block" />
          <nav aria-label="Breadcrumb" className="hidden min-w-0 md:block">
            <ol className="flex items-center gap-2 text-xs text-ink-muted">
              <li>Workspace</li>
              <li><Icon name="chevronRight" size="sm" /></li>
              <li className="truncate text-ink-secondary">{activeRepository?.full_name ?? "Repositories"}</li>
            </ol>
          </nav>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {activeRepository ? <Badge tone="success">{activeRepository.repository_name}</Badge> : <Badge tone="warning">No repository selected</Badge>}
          <span className="hidden max-w-44 truncate text-xs text-ink-muted lg:inline" title={user?.email ?? undefined}>{user?.email}</span>
          {activeRepository ? <Button variant="secondary" size="sm" onClick={changeRepository}>Switch repository</Button> : null}
          <Button variant="ghost" size="sm" onClick={() => void signOut().catch(() => undefined)}>Sign out</Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className={`hidden shrink-0 border-r border-line bg-surface/50 transition-[width] duration-200 sm:flex sm:flex-col ${sidebarCollapsed ? "w-[4.25rem]" : "w-60"}`}>
          <div className="flex items-center justify-between px-4 pb-3 pt-5">
            {!sidebarCollapsed ? <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted">Workspace</span> : <Icon name="folder" className="mx-auto text-ink-muted" />}
            {!sidebarCollapsed ? <Badge>Cloud</Badge> : null}
          </div>
          <div className="mx-2 rounded-lg bg-accent/10 px-3 py-2.5 text-sm font-medium text-accent">
            <span className="flex items-center gap-3"><Icon name="folder" />{!sidebarCollapsed ? "Repositories" : null}</span>
          </div>
          {!sidebarCollapsed ? (
            <div className="mt-auto border-t border-line p-3">
              <div className="rounded-lg bg-surface p-3">
                <div className="flex items-center gap-2 text-xs font-medium text-ink-secondary"><Icon name="shield" size="sm" />Approval-first</div>
                <p className="mt-2 text-xs leading-5 text-ink-muted">Repository changes will require an explicit review and approval.</p>
              </div>
            </div>
          ) : null}
        </aside>

        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <div className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col p-4 sm:p-6 lg:p-8">
            {selectingRepository ? (
              <>
                <div className="mb-6">
                  <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-muted">GitHub repository access</p>
                  <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">Repositories</h1>
                  <p className="mt-2 text-sm text-ink-secondary">Choose the repository you want to work with in this session.</p>
                </div>
                <GitHubAppInstallation onRepositorySelected={handleRepositorySelected} />
              </>
            ) : activeRepository ? (
              <>
                <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-muted">GitHub repository workspace</p>
                    <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{activeRepository.full_name}</h1>
                    <p className="mt-2 text-sm text-ink-secondary">Repository identity is connected. Cloud Git workspace capabilities will load here.</p>
                  </div>
                  <Badge tone="success">Repository selected</Badge>
                </div>

                <section className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,0.6fr)]">
                  <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
                    <div className="flex items-center gap-3">
                      <span className="grid h-11 w-11 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent"><Icon name="folder" size="lg" /></span>
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-semibold">{activeRepository.repository_name}</h2>
                        <p className="truncate text-xs text-ink-muted">{activeRepository.owner_login}</p>
                      </div>
                    </div>
                    <div className="mt-6 grid gap-4 sm:grid-cols-2">
                      <div><p className="text-xs text-ink-muted">Default branch</p><p className="mt-1 text-sm font-medium">{activeRepository.default_branch ?? "Not configured"}</p></div>
                      <div><p className="text-xs text-ink-muted">Visibility</p><p className="mt-1 text-sm font-medium capitalize">{activeRepository.visibility}</p></div>
                      <div><p className="text-xs text-ink-muted">GitHub repository ID</p><p className="mt-1 font-mono text-sm">{activeRepository.github_repository_id}</p></div>
                      <div><p className="text-xs text-ink-muted">Installation ID</p><p className="mt-1 font-mono text-sm">{activeRepository.github_installation_id ?? "Unavailable"}</p></div>
                    </div>
                    <div className="mt-6 flex flex-wrap gap-2">
                      <Button onClick={() => window.open(activeRepository.html_url, "_blank", "noopener,noreferrer")}>View on GitHub <Icon name="push" size="sm" /></Button>
                      <Button variant="secondary" onClick={changeRepository}>Switch repository</Button>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-line bg-surface p-5">
                    <div className="flex items-center gap-2 text-sm font-semibold"><Icon name="push" className="text-accent" />Cloud workspace</div>
                    <p className="mt-3 text-sm leading-6 text-ink-secondary">This session is now scoped to the selected GitHub repository. Local folder paths and local-agent pairing are not part of this workflow.</p>
                    <p className="mt-3 text-xs leading-5 text-ink-muted">Repository browsing and Git execution are separate capabilities. This phase establishes repository identity and session selection; it does not claim that cloud Git mutations are available yet.</p>
                  </div>
                </section>
              </>
            ) : null}
          </div>
        </main>
      </div>

      <footer className="flex h-8 shrink-0 items-center justify-between border-t border-line bg-surface/80 px-4 text-[10px] text-ink-muted sm:px-6">
        <span>{activeRepository ? `GitHub repository · ${activeRepository.full_name}` : "No repository selected"}</span>
        <span className="font-mono">GITINTENT · 0.1.0</span>
      </footer>
    </div>
  );
}
