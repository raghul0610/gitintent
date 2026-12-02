import { useState } from "react";
import { clearAIProviderSettings, getAIProviderSettings, saveAIProviderSettings } from "../../features/repositories/local-agent-client";
import type { InterpretedIntent, RepositoryStatus } from "@gitintent/shared-contracts";
import { RepositoryConnectDialog, RepositoryWorkspace, refreshLocalRepository, interpretRepositoryIntent } from "../../features/repositories";
import { Badge, Button, Icon, IconButton, Surface, type IconName } from "../ui";

type WorkspaceSection = "overview" | "changes" | "branches" | "history" | "stashes" | "remotes" | "tags" | "operations" | "github";

const navigation: Array<{ id: WorkspaceSection; label: string; icon: IconName; description: string }> = [
  { id: "overview", label: "Overview", icon: "folder", description: "Your repository workspace at a glance." },
  { id: "changes", label: "Changes", icon: "fileDiff", description: "Review modified, staged, and untracked files." },
  { id: "branches", label: "Branches", icon: "branch", description: "Inspect local and remote branch context." },
  { id: "history", label: "History", icon: "history", description: "Explore the commit graph and inspect commit diffs." },
  { id: "stashes", label: "Stashes", icon: "archive", description: "Review saved working-tree snapshots." },
  { id: "remotes", label: "Remotes", icon: "push", description: "Inspect configured remote repositories." },
  { id: "tags", label: "Tags", icon: "tag", description: "Browse release and version references." },
  { id: "operations", label: "Operations", icon: "check", description: "Prepare, review, and approve core Git operations." },
  { id: "github", label: "GitHub", icon: "pull", description: "Explore pull requests, issues, releases and Actions." }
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
  const [activeSection, setActiveSection] = useState<WorkspaceSection>(initialSection);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(true);
  const [repository, setRepository] = useState<RepositoryStatus | null>(null);
  const [agentToken, setAgentToken] = useState<string | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [intentText, setIntentText] = useState("");
  const [intentLoading, setIntentLoading] = useState(false);
  const [intentResult, setIntentResult] = useState<InterpretedIntent | null>(null);
  const [intentError, setIntentError] = useState<string | null>(null);
  const [aiSettingsOpen, setAISettingsOpen] = useState(false);
  const [aiProvider, setAIProvider] = useState<"openrouter" | "ollama">("openrouter");
  const [aiModel, setAIModel] = useState("openrouter/free");
  const [aiApiKey, setAIApiKey] = useState("");
  const [aiConfigured, setAIConfigured] = useState(false);
  const [aiHasApiKey, setAIHasApiKey] = useState(false);
  const [aiSettingsLoading, setAISettingsLoading] = useState(false);
  const [aiSettingsMessage, setAISettingsMessage] = useState<string | null>(null);
  const activeItem = navigation.find((item) => item.id === activeSection) ?? navigation[0];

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

  async function handleInterpretIntent() {
    const requestText = intentText.trim();
    if (!requestText || intentLoading) return;
    setIntentLoading(true);
    setIntentError(null);
    setIntentResult(null);
    try {
      const interpreted = await interpretRepositoryIntent(requestText, agentToken ?? "");
      setIntentResult(interpreted);
      if (interpreted.domain === "github") setActiveSection("github");
      else if (interpreted.destination && interpreted.domain === "local-git") {
        setActiveSection(interpreted.destination as WorkspaceSection);
      }
    } catch (error) {
      setIntentError(error instanceof Error ? error.message : "Intent interpretation failed.");
    } finally {
      setIntentLoading(false);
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
          <IconButton icon="settings" label="AI settings" size="sm" onClick={() => void openAISettings()} />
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
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-muted">Git workspace</p>
                <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{activeItem.label}</h1>
                <p className="mt-2 text-sm text-ink-secondary">{activeItem.description}</p>
              </div>
              {repository ? <Badge tone={repository.isClean ? "success" : "warning"}>{repository.isClean ? "Working tree clean" : `${repository.counts.total} change(s)`}</Badge> : <Badge tone="warning">Waiting for repository</Badge>}
            </div>

            {repository ? (
              <RepositoryWorkspace
                repository={repository}
                agentToken={agentToken ?? ""}
                section={activeSection}
                githubDestination={intentResult?.destination ?? null}
                refreshing={refreshing}
                refreshError={refreshError}
                onRefresh={handleRefreshRepository}
              />
            ) : (
              <Surface className="flex flex-1 flex-col items-center justify-center px-5 py-12 text-center sm:px-10">
                <span className="mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-accent/20 bg-accent/10 text-accent">
                  <Icon name="folder" size="lg" />
                </span>
                <h2 className="font-display text-xl font-semibold">Connect a local repository to get started</h2>
                <p className="mt-3 max-w-md text-sm leading-6 text-ink-secondary">
                  GitIntent uses a local companion agent to discover a folder you select and read its Git status. Your repository files stay on this computer.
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
          <aside aria-label="Intent assistant" className="hidden w-[19rem] shrink-0 flex-col border-l border-line bg-surface/50 xl:flex">
            <div className="flex h-14 items-center justify-between border-b border-line px-4">
              <h2 className="text-sm font-semibold">Intent assistant</h2>
              <Badge tone="neutral">Preview</Badge>
            </div>
            <div className="flex flex-1 flex-col p-4">
              <div className="rounded-xl border border-line bg-surface p-3">
                <p className="text-sm font-medium">Start with an outcome</p>
                <p className="mt-2 text-xs leading-5 text-ink-secondary">
                  Describe what you want to accomplish with Git. GitIntent will inspect repository context before proposing any operation.
                </p>
              </div>
              <div className="mt-auto">
                <label htmlFor="intent-input" className="mb-2 block text-xs font-medium text-ink-secondary">Your intent</label>
                <textarea
                  id="intent-input"
                  rows={4}
                  value={intentText}
                  onChange={(event) => setIntentText(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) void handleInterpretIntent(); }}
                  maxLength={4000}
                  placeholder="e.g. Show my open pull requests, explain why this branch is behind, or create a feature branch..."
                  className="w-full resize-y rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
                />
                <Button className="mt-2 w-full" onClick={() => void handleInterpretIntent()} loading={intentLoading} disabled={!intentText.trim() || !agentToken}>
                  Understand intent
                </Button>
                {intentError ? <p role="alert" className="mt-2 text-xs text-danger">{intentError}</p> : null}
                {intentResult ? (
                  <div className="mt-3 rounded-lg border border-line bg-surface p-3" aria-live="polite">
                    <p className="text-xs font-semibold text-ink">{intentResult.capability.replace(/-/g, " ")}</p>
                    <p className="mt-1 text-xs leading-5 text-ink-secondary">{intentResult.explanation}</p>
                    {intentResult.clarificationQuestion ? <p className="mt-2 text-xs text-accent">{intentResult.clarificationQuestion}</p> : null}
                    {intentResult.domain === "github" ? <p className="mt-2 text-[11px] text-ink-muted">GitHub data and actions require Phase 8 authorization and integration.</p> : null}
                    {intentResult.kind === "operation-request" ? <p className="mt-2 text-[11px] text-ink-muted">Intent identified. Operation planning and approval are handled by the next phase; nothing was executed.</p> : null}
                    <p className="mt-2 text-[10px] text-ink-muted">Confidence: {Math.round(intentResult.confidence * 100)}% · {intentResult.provider}</p>
                  </div>
                ) : null}
                {!agentToken ? <p className="mt-2 text-center text-[11px] text-ink-muted">Connect the local agent to use intent routing.</p> : null}
                <p className="mt-2 text-center text-[11px] text-ink-muted">Press Ctrl+Enter to interpret. No Git command is executed by intent understanding.</p>
              </div>
            </div>
          </aside>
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
          setRefreshError(null);
        }}
      />
    </div>
  );
}
