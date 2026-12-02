import { useEffect, useState } from "react";
import { useAuth, GitHubAppInstallation } from "../../features/auth";
import { clearAIProviderSettings, getAIProviderSettings, saveAIProviderSettings } from "../../features/repositories/local-agent-client";
import type { InterpretedIntent, RepositoryStatus } from "@gitintent/shared-contracts";
import { RepositoryConnectDialog, RepositoryWorkspace, discoverLocalRepository, refreshLocalRepository } from "../../features/repositories";
import { IntentChatAssistant } from "./intent-chat-assistant";
import { OperationActivityBar } from "./operation-activity-bar";
import { Badge, Button, Icon, IconButton, Surface, type IconName } from "../ui";

type WorkspaceSection = "overview" | "changes" | "branches" | "history" | "stashes" | "remotes" | "tags" | "operations" | "github" | "repositories";

const WORKSPACE_STORAGE_KEY = "gitintent.workspace.v1";
const AGENT_TOKEN_SESSION_KEY = "gitintent.agent-token.v1";
type PersistedWorkspace = { repositoryPath: string | null; activeSection: WorkspaceSection; sidebarCollapsed: boolean; assistantOpen: boolean; focusedCommitHash: string | null };
const workspaceSections: WorkspaceSection[] = ["overview", "changes", "branches", "history", "stashes", "remotes", "tags", "operations", "github", "repositories"];
function readPersistedWorkspace(): PersistedWorkspace {
  const fallback: PersistedWorkspace = { repositoryPath: null, activeSection: "overview", sidebarCollapsed: false, assistantOpen: true, focusedCommitHash: null };
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return fallback;
    const value = JSON.parse(raw) as Partial<PersistedWorkspace>;
    return { repositoryPath: typeof value.repositoryPath === "string" ? value.repositoryPath : null, activeSection: workspaceSections.includes(value.activeSection as WorkspaceSection) ? value.activeSection as WorkspaceSection : fallback.activeSection, sidebarCollapsed: typeof value.sidebarCollapsed === "boolean" ? value.sidebarCollapsed : fallback.sidebarCollapsed, assistantOpen: typeof value.assistantOpen === "boolean" ? value.assistantOpen : fallback.assistantOpen, focusedCommitHash: typeof value.focusedCommitHash === "string" ? value.focusedCommitHash : null };
  } catch { return fallback; }
}
function readAgentToken(): string | null { try { return window.sessionStorage.getItem(AGENT_TOKEN_SESSION_KEY); } catch { return null; } }
const navigation: Array<{ id: WorkspaceSection; label: string; icon: IconName; description: string }> = [
  { id: "overview", label: "Overview", icon: "folder", description: "Your repository workspace at a glance." },
  { id: "changes", label: "Changes", icon: "fileDiff", description: "Review modified, staged, and untracked files." },
  { id: "branches", label: "Branches", icon: "branch", description: "Inspect local and remote branch context." },
  { id: "history", label: "History", icon: "history", description: "Explore the commit graph and inspect commit diffs." },
  { id: "stashes", label: "Stashes", icon: "archive", description: "Review saved working-tree snapshots." },
  { id: "remotes", label: "Remotes", icon: "push", description: "Inspect configured remote repositories." },
  { id: "tags", label: "Tags", icon: "tag", description: "Browse release and version references." },
  { id: "operations", label: "Operations", icon: "check", description: "Prepare, review, and approve core Git operations." },
  { id: "github", label: "GitHub", icon: "pull", description: "Explore pull requests, issues, releases and Actions." },
  { id: "repositories", label: "Repositories", icon: "folder", description: "Install GitIntent Cloud and select repositories." }
];port { useEffect, useState } from "react";
import { useAuth, GitHubAppInstallation } from "../../features/auth";
import { clearAIProviderSettings, getAIProviderSettings, saveAIProviderSettings } from "../../features/repositories/local-agent-client";
import type { InterpretedIntent, RepositoryStatus } from "@gitintent/shared-contracts";
import { RepositoryConnectDialog, RepositoryWorkspace, discoverLocalRepository, refreshLocalRepository } from "../../features/repositories";
import { IntentChatAssistant } from "./intent-chat-assistant";
import { OperationActivityBar } from "./operation-activity-bar";
import { Badge, Button, Icon, IconButton, Surface, type IconName } from "../ui";

type WorkspaceSection = "overview" | "changes" | "branches" | "history" | "stashes" | "remotes" | "tags" | "operations" | "github" | "repositories";

const WORKSPACE_STORAGE_KEY = "gitintent.workspace.v1";
const AGENT_TOKEN_SESSION_KEY = "gitintent.agent-token.v1";
type PersistedWorkspace = { repositoryPath: string | null; activeSection: WorkspaceSection; sidebarCollapsed: boolean; assistantOpen: boolean; focusedCommitHash: string | null };
const workspaceSections: WorkspaceSection[] = ["overview", "changes", "branches", "history", "stashes", "remotes", "tags", "operations", "github", "repositories"];
function readPersistedWorkspace(): PersistedWorkspace {
  const fallback: PersistedWorkspace = { repositoryPath: null, activeSection: "overview", sidebarCollapsed: false, assistantOpen: true, focusedCommitHash: null };
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return fallback;
    const value = JSON.parse(raw) as Partial<PersistedWorkspace>;
    return { repositoryPath: typeof value.repositoryPath === "string" ? value.repositoryPath : null, activeSection: workspaceSections.includes(value.activeSection as WorkspaceSection) ? value.activeSection as WorkspaceSection : fallback.activeSection, sidebarCollapsed: typeof value.sidebarCollapsed === "boolean" ? value.sidebarCollapsed : fallback.sidebarCollapsed, assistantOpen: typeof value.assistantOpen === "boolean" ? value.assistantOpen : fallback.assistantOpen, focusedCommitHash: typeof value.focusedCommitHash === "string" ? value.focusedCommitHash : null };
  } catch { return fallback; }
}
function readAgentToken(): string | null { try { return window.sessionStorage.getItem(AGENT_TOKEN_SESSION_KEY); } catch { return null; } }
const navigation: Array<{ id: WorkspaceSection; label: string; icon: IconName; description: string }> = [
  { id: "overview", label: "Overview", icon: "folder", description: "Your repository workspace at a glance." },
  { id: "changes", label: "Changes", icon: "fileDiff", description: "Review modified, staged, and untracked files." },
  { id: "branches", label: "Branches", icon: "branch", description: "Inspect local and remote branch context." },
  { id: "history", label: "History", icon: "history", description: "Explore the commit graph and inspect commit diffs." },
  { id: "stashes", label: "Stashes", icon: "archive", description: "Review saved working-tree snapshots." },
  { id: "remotes", label: "Remotes", icon: "push", description: "Inspect configured remote repositories." },
  { id: "tags", label: "Tags", icon: "tag", description: "Browse release and version references." },
  { id: "operations", label: "Operations", icon: "check", description: "Prepare, review, and approve core Git operations." },
  { id: "github", label: "GitHub", icon: "pull", description: "Explore pull requests, issues, releases and Actions." },\n  { id: "repositories", label: "Repositories", icon: "folder", description: "Install GitIntent Cloud and select repositories." },\n  { id: "repositories", label: "Repositories", icon: "folder", description: "Install GitIntent Cloud and select repositories." }
];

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

interface AppShellProps {
  initialSection?: WorkspaceSection;
}

export function AppShell({ initialSection = "overview" }: AppShellProps) {
  const [activeSection, setActiveSection] = useState<WorkspaceSection>(() => initialSection !== "overview" ? initialSection : readPersistedWorkspace().activeSection);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => readPersistedWorkspace().sidebarCollapsed);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(() => readPersistedWorkspace().assistantOpen);
  const [repository, setRepository] = useState<RepositoryStatus | null>(null);
  const [restoringWorkspace, setRestoringWorkspace] = useState(() => Boolean(readPersistedWorkspace().repositoryPath && readAgentToken()));
  const [agentToken, setAgentToken] = useState<string | null>(() => readAgentToken());
  const [connectOpen, setConnectOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [intentResult, setIntentResult] = useState<InterpretedIntent | null>(null);
  const [focusedCommitHash, setFocusedCommitHash] = useState<string | null>(() => readPersistedWorkspace().focusedCommitHash);
  const [aiSettingsOpen, setAISettingsOpen] = useState(false);
  const [aiProvider, setAIProvider] = useState<"openrouter" | "ollama">("openrouter");
  const [aiModel, setAIModel] = useState("openrouter/free");
  const [aiApiKey, setAIApiKey] = useState("");
  const [aiConfigured, setAIConfigured] = useState(false);
  const [aiHasApiKey, setAIHasApiKey] = useState(false);
  const [aiSettingsLoading, setAISettingsLoading] = useState(false);
  const [aiSettingsMessage, setAISettingsMessage] = useState<string | null>(null);
  const activeItem = navigation.find((item) => item.id === activeSection) ?? navigation[0];
  const { user, signOut } = useAuth();

  useEffect(() => {
    const previous = readPersistedWorkspace();
    try { window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify({ repositoryPath: repository?.path ?? previous.repositoryPath, activeSection, sidebarCollapsed, assistantOpen, focusedCommitHash })); } catch { /* Storage may be unavailable; keep the current session usable. */ }
  }, [repository?.path, activeSection, sidebarCollapsed, assistantOpen, focusedCommitHash]);

  useEffect(() => {
    const previous = readPersistedWorkspace();
    const token = readAgentToken();
    if (!previous.repositoryPath || !token) { setRestoringWorkspace(false); return; }
    let active = true;
    discoverLocalRepository(previous.repositoryPath, token).then((restored) => { if (active) { setRepository(restored); setAgentToken(token); } }).catch((error: unknown) => { if (active) { setRefreshError(error instanceof Error ? error.message : "Could not restore the previous repository connection. Reconnect the local agent."); setRepository(null); } }).finally(() => { if (active) setRestoringWorkspace(false); });
    return () => { active = false; };
  }, []);


  async function openAISettings() {
    if (!agentToken) {
      setAISettingsMessage("Connect the local agent before configuring an AI provider.");
      setAISettingsOpen(true);
      return;
    }
    setAISettingsOpen(true);
    setAISettingsLoading(true);
    setAISettingsMessage(null);
    try {
      const settings = await getAIProviderSettings(agentToken);
      if (settings.provider) setAIProvider(settings.provider);
      if (settings.model) setAIModel(settings.model);
      setAIConfigured(settings.configured);
      setAIHasApiKey(Boolean(settings.hasApiKey));
    } catch (error) {
      setAISettingsMessage(error instanceof Error ? error.message : "Could not load AI settings.");
    } finally {
      setAISettingsLoading(false);
    }
  }

  async function handleSaveAISettings() {
    if (!agentToken) return;
    setAISettingsLoading(true);
    setAISettingsMessage(null);
    try {
      const settings = await saveAIProviderSettings(agentToken, {
        provider: aiProvider,
        model: aiModel.trim(),
        ...(aiProvider === "openrouter" ? { apiKey: aiApiKey.trim() } : {})
      });
      setAIConfigured(settings.configured);
      setAIHasApiKey(aiProvider === "openrouter");
      setAIApiKey("");
      setAISettingsMessage("Provider configuration saved in the local agent's memory.");
    } catch (error) {
      setAISettingsMessage(error instanceof Error ? error.message : "Could not save AI settings.");
    } finally {
      setAISettingsLoading(false);
    }
  }

  async function handleClearAISettings() {
    if (!agentToken) return;
    setAISettingsLoading(true);
    try {
      await clearAIProviderSettings(agentToken);
      setAIConfigured(false);
      setAIHasApiKey(false);
      setAIApiKey("");
      setAISettingsMessage("Custom AI provider configuration cleared.");
    } catch (error) {
      setAISettingsMessage(error instanceof Error ? error.message : "Could not clear AI settings.");
    } finally {
      setAISettingsLoading(false);
    }
  }

  async function handleRefreshRepository() {
    if (!repository || !agentToken) return;
    setRefreshing(true);
    setRefreshError(null);
    try {
      setRepository(await refreshLocalRepository(repository.path, agentToken));
    } catch (error) {
      setRefreshError(error instanceof Error ? error.message : "Repository status refresh failed.");
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="flex h-screen min-h-[560px] min-w-[320px] flex-col overflow-hidden bg-canvas text-ink">
      <header className="z-20 flex h-16 shrink-0 items-center justify-between border-b border-line bg-surface/90 px-4 backdrop-blur sm:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <IconButton
            icon="more"
            label={mobileNavOpen ? "Close mobile workspace navigation" : "Open mobile workspace navigation"}
            size="sm"
            className="sm:hidden"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((open) => !open)}
          />
          <IconButton
            icon="more"
            label={sidebarCollapsed ? "Expand navigation" : "Collapse navigation"}
            size="sm"
            className="hidden sm:inline-flex"
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          />
          <Brand />
          <span className="hidden h-6 w-px bg-line md:block" />
          <nav aria-label="Breadcrumb" className="hidden min-w-0 md:block">
            <ol className="flex items-center gap-2 text-xs text-ink-muted">
              <li>Workspace</li>
              {repository ? (
                <>
                  <li><Icon name="chevronRight" size="sm" /></li>
                  <li className="max-w-32 truncate">{repository.name}</li>
                </>
              ) : null}
              <li><Icon name="chevronRight" size="sm" /></li>
              <li className="truncate text-ink-secondary">{activeItem.label}</li>
            </ol>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Badge tone={repository ? "success" : "neutral"} className="hidden sm:inline-flex">
            <span className={`mr-1.5 h-1.5 w-1.5 rounded-full ${repository ? "bg-success" : "bg-warning"}`} />
            {repository ? repository.name : "No repository"}
          </Badge>
          <span className="hidden max-w-40 truncate text-xs text-ink-muted lg:inline" title={user?.email ?? undefined}>{user?.email}</span>
          <IconButton icon="settings" label="AI settings" size="sm" onClick={() => void openAISettings()} />
          <Button variant="ghost" size="sm" onClick={() => void signOut().catch(() => undefined)}>Sign out</Button>\n          <Button size="sm" variant="secondary" onClick={() => setActiveSection("repositories")}>Repositories</Button>\n          <Button size="sm" variant="secondary" onClick={() => setActiveSection("repositories")}>Repositories</Button>
          <Button size="sm" onClick={() => setConnectOpen(true)} title="Connect or switch the local repository">
            <Icon name="plus" size="sm" />
            <span className="hidden sm:inline">{repository ? "Change repository" : "Connect repository"}</span>
            <span className="sm:hidden">{repository ? "Change" : "Connect"}</span>
          </Button>
          <IconButton
            icon="assistant"
            label={assistantOpen ? "Hide intent assistant" : "Show intent assistant"}
            size="sm"
            aria-pressed={assistantOpen}
            className="hidden xl:inline-flex"
            onClick={() => setAssistantOpen((open) => !open)}
          />
        </div>
      </header>

      {mobileNavOpen ? (
        <nav aria-label="Mobile workspace sections" className="grid grid-cols-2 gap-1 border-b border-line bg-surface/70 p-2 sm:hidden">
          {navigation.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={activeSection === item.id ? "page" : undefined}
              onClick={() => { setActiveSection(item.id); setMobileNavOpen(false); }}
              className={`flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 ${activeSection === item.id ? "bg-accent/10 font-medium text-accent" : "text-ink-secondary hover:bg-surface-hover"}`}
            >
              <Icon name={item.icon} size="sm" />
              {item.label}
            </button>
          ))}
        </nav>
      ) : null}

      <div className="flex min-h-0 flex-1">
        <aside
          aria-label="Workspace navigation"
          className={`hidden shrink-0 border-r border-line bg-surface/50 transition-[width] duration-200 sm:flex sm:flex-col ${sidebarCollapsed ? "w-[4.25rem]" : "w-60"}`}
        >
          <div className="flex items-center justify-between px-4 pb-3 pt-5">
            {!sidebarCollapsed ? (
              <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted">Workspace</span>
            ) : null}
            {!sidebarCollapsed ? <Badge>Local</Badge> : <Icon name="folder" className="mx-auto text-ink-muted" />}
          </div>

          <nav className="grid gap-1 px-2" aria-label="Workspace sections">
            {navigation.map((item) => {
              const selected = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={selected ? "page" : undefined}
                  title={sidebarCollapsed ? item.label : undefined}
                  onClick={() => setActiveSection(item.id)}
                  className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 ${selected ? "bg-accent/10 font-medium text-accent" : "text-ink-secondary hover:bg-surface-hover hover:text-ink"} ${sidebarCollapsed ? "justify-center px-0" : ""}`}
                >
                  <Icon name={item.icon} />
                  {!sidebarCollapsed ? <span>{item.label}</span> : null}
                </button>
              );
            })}
          </nav>

          {!sidebarCollapsed ? (
            <div className="mt-auto border-t border-line p-3">
              <div className="rounded-lg bg-surface p-3">
                <div className="flex items-center gap-2 text-xs font-medium text-ink-secondary">
                  <Icon name="shield" size="sm" />
                  Approval-first
                </div>
                <p className="mt-2 text-xs leading-5 text-ink-muted">
                  GitIntent will ask before executing repository changes.
                </p>
              </div>
            </div>
          ) : null}
        </aside>

        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <div className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col p-4 sm:p-6 lg:p-8">
            <OperationActivityBar />
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-muted">Git workspace</p>
                <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{activeItem.label}</h1>
                <p className="mt-2 text-sm text-ink-secondary">{activeItem.description}</p>
              </div>
              {repository ? <Badge tone={repository.isClean ? "success" : "warning"}>{repository.isClean ? "Working tree clean" : `${repository.counts.total} change(s)`}</Badge> : <Badge tone="warning">Waiting for repository</Badge>}
            </div>

            {activeSection === "repositories" ? (
              <GitHubAppInstallation />
            ) : restoringWorkspace ? (

              <Surface className="flex flex-1 items-center justify-center p-8 text-sm text-ink-secondary">
                Restoring your previous repository connection…
              </Surface>
            ) : repository ? (
              <RepositoryWorkspace
                repository={repository}
                agentToken={agentToken ?? ""}
                section={activeSection}
                githubDestination={intentResult?.destination ?? null}
                focusedCommitHash={focusedCommitHash}
                refreshing={refreshing}
                refreshError={refreshError}
                onRefresh={handleRefreshRepository}
              />
            ) : (
              <Surface className="flex flex-1 flex-col items-center justify-center px-5 py-12 text-center sm:px-10">
                <span className="mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-accent/20 bg-accent/10 text-accent">
                  <Icon name="folder" size="lg" />
                </span>
                <h2 className="font-display text-xl font-semibold">Connect a repository to get started</h2>
                <p className="mt-3 max-w-md text-sm leading-6 text-ink-secondary">
                  Your GitHub identity is connected. Repository access is being moved to a separately permissioned GitHub App; local repository mode remains available during this transition.
                </p>
                <Button className="mt-6" onClick={() => setConnectOpen(true)}>
                  <Icon name="plus" size="sm" />
                  Connect repository
                </Button>
                <p className="mt-3 text-xs text-ink-muted">Connect a repository to prepare Git operations and review each execution plan.</p>
              </Surface>
            )}
          </div>
        </main>

        {assistantOpen ? (
          <IntentChatAssistant
            repository={repository}
            token={agentToken}
            onRefresh={() => void handleRefreshRepository()}
            onIntent={(intent) => {
              setIntentResult(intent);
              if (intent.destination !== "history") setFocusedCommitHash(null);
              if (intent.domain === "github") setActiveSection("github");
              else if (intent.destination && intent.domain === "local-git") {
                setActiveSection(intent.destination as WorkspaceSection);
              }
            }}
            onFocusCommit={(hash) => { setFocusedCommitHash(hash); setActiveSection("history"); }}
          />
        ) : null}
      </div>

      <footer className="flex h-8 shrink-0 items-center justify-between border-t border-line bg-surface/80 px-4 text-[10px] text-ink-muted sm:px-6">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5"><span className={`h-1.5 w-1.5 rounded-full ${repository ? "bg-success" : "bg-warning"}`} /> {repository ? "Local agent connected" : "No local repository"}</span>
          <span className="hidden sm:inline">{repository ? `${repository.name} · ${repository.branch ?? "Detached HEAD"}` : "No repository selected"}</span>
        </div>
        <span className="font-mono">GITINTENT · 0.1.0</span>
      </footer>
      {aiSettingsOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAISettingsOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="ai-settings-title" className="w-full max-w-lg rounded-2xl border border-line bg-surface p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="ai-settings-title" className="text-lg font-semibold">AI settings</h2>
                <p className="mt-1 text-sm text-ink-secondary">Use your own provider account and model for intent understanding.</p>
              </div>
              <IconButton icon="close" label="Close AI settings" size="sm" onClick={() => setAISettingsOpen(false)} />
            </div>
            <div className="mt-5 grid gap-4">
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium">Provider</span>
                <select value={aiProvider} onChange={(event) => { const value = event.target.value as "openrouter" | "ollama"; setAIProvider(value); if (value === "ollama" && aiModel === "openrouter/free") setAIModel("qwen2.5:3b"); if (value === "openrouter" && aiModel === "qwen2.5:3b") setAIModel("openrouter/free"); }} className="rounded-lg border border-line bg-canvas px-3 py-2 text-sm">
                  <option value="openrouter">OpenRouter — cloud models</option>
                  <option value="ollama">Ollama — local models</option>
                </select>
              </label>
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium">Model identifier</span>
                <input value={aiModel} onChange={(event) => setAIModel(event.target.value)} maxLength={160} placeholder={aiProvider === "ollama" ? "e.g. qwen2.5:3b" : "e.g. openrouter/free"} className="rounded-lg border border-line bg-canvas px-3 py-2 text-sm" />
              </label>
              {aiProvider === "openrouter" ? (
                <label className="grid gap-1.5 text-sm">
                  <span className="font-medium">OpenRouter API key</span>
                  <input type="password" autoComplete="off" value={aiApiKey} onChange={(event) => setAIApiKey(event.target.value)} maxLength={4096} placeholder="Enter your API key" className="rounded-lg border border-line bg-canvas px-3 py-2 text-sm" />
                  <span className="text-xs text-ink-muted">Your key is sent directly to your local agent and kept in memory only. It is not stored in the browser or GitIntent cloud.</span>
                </label>
              ) : (
                <p className="rounded-lg bg-canvas p-3 text-xs leading-5 text-ink-secondary">Ollama must be running on this computer and expose its OpenAI-compatible API at http://127.0.0.1:11434. No API key is required.</p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Badge tone={aiConfigured ? "success" : "neutral"}>{aiConfigured ? "Provider configured" : "Not configured"}</Badge>
                <div className="flex gap-2">
                  {aiConfigured ? <Button variant="secondary" size="sm" onClick={() => void handleClearAISettings()} disabled={aiSettingsLoading}>Clear</Button> : null}
                  <Button size="sm" onClick={() => void handleSaveAISettings()} loading={aiSettingsLoading} disabled={!agentToken || !aiModel.trim() || (aiProvider === "openrouter" && !aiApiKey.trim() && !aiHasApiKey)}>Save provider</Button>
                </div>
              </div>
              {aiSettingsMessage ? <p role="status" className="text-xs text-ink-secondary">{aiSettingsMessage}</p> : null}
              <p className="text-xs leading-5 text-ink-muted">If no provider is configured, GitIntent uses its deterministic rule-based interpreter. Provider usage, quotas and charges belong to your provider account.</p>
            </div>
          </section>
        </div>
      ) : null}
      <RepositoryConnectDialog
        open={connectOpen}
        onOpenChange={setConnectOpen}
        onConnected={(connectedRepository, token) => {
          setRepository(connectedRepository);
          setAgentToken(token);
          try { window.sessionStorage.setItem(AGENT_TOKEN_SESSION_KEY, token); } catch { /* Session persistence is optional. */ }
          setRefreshError(null);
        }}
      />
    </div>
  );
}
