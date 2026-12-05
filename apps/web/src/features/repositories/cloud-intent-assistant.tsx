import { useEffect, useRef, useState } from "react";
import { Badge, Button, Icon } from "../../components/ui";
import { askCloudAssistant, deleteProviderCredential, getProviderCredentialStatus, saveProviderCredential, type CloudAssistantContext, type CloudAssistantIntent, type ProviderCredentialStatus } from "./cloud-assistant";
import { approveCloudOperation, rejectCloudOperation } from "./cloud-operations";
import type { CloudWorkflowRun } from "./github-cloud-workspace";

type Message = { id: string; role: "user" | "assistant"; text: string; intent?: CloudAssistantIntent; context?: CloudAssistantContext };

export function CloudIntentAssistant({
  repositoryId, repositoryName, branch, userId, workflowRuns, onNavigate, onOpenFile, onOpenChangedFile, onOpenWorkflowRun, onRefreshWorkflowRuns, onSelectCommit, onSwitchBranch, onActionComplete
}: {
  repositoryId: number;
  userId: string;
  workflowRuns: CloudWorkflowRun[];
  repositoryName: string;
  branch: string;
  onNavigate: (section: "overview" | "files" | "branches" | "history" | "changes" | "pull-requests" | "issues" | "releases" | "actions" | "operations") => void;
  onOpenFile: (path: string) => void;
  onOpenChangedFile: (path: string) => Promise<boolean>;
  onOpenWorkflowRun: (runId: number) => Promise<import("./github-cloud-workspace").CloudWorkflowRunDetails | null>;
  onRefreshWorkflowRuns: (all?: boolean) => Promise<CloudWorkflowRun[]>;
  onSelectCommit: (oneBasedIndex: number) => Promise<boolean>;
  onSwitchBranch: (branchName: string) => boolean;
  onActionComplete: () => Promise<void>;
}) {
  const [input, setInput] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [provider, setProvider] = useState("openai");
  const [providerApiKey, setProviderApiKey] = useState("");
  const [model, setModel] = useState("gpt-4o-mini");
  const defaultModels: Record<string, string> = { openai: "gpt-4o-mini", openrouter: "openai/gpt-4o-mini", anthropic: "claude-3-5-sonnet-latest", google: "gemini-2.5-flash", groq: "llama-3.3-70b-versatile", together: "meta-llama/Llama-3.3-70B-Instruct-Turbo", mistral: "mistral-small-latest", deepseek: "deepseek-chat" };
  const [savedCredential, setSavedCredential] = useState<ProviderCredentialStatus | null>(null);
  const [encryptionConfigured, setEncryptionConfigured] = useState(false);
  const [credentialBusy, setCredentialBusy] = useState(false);
  const [credentialMessage, setCredentialMessage] = useState<string | null>(null);
  const historyKey = `gitintent:assistant-history:${userId}`;
  const [messages, setMessages] = useState<Message[]>(() => {
    try { const saved = window.localStorage.getItem(historyKey); if (saved) { const parsed = JSON.parse(saved) as Message[]; if (Array.isArray(parsed)) return parsed.slice(-100); } } catch { /* Ignore invalid or unavailable local history. */ }
    return [{ id: "welcome", role: "assistant", text: `Connected to ${repositoryName} on ${branch}. I will use the selected repository and branch as the default context. Ask about files, branches, commits, pull requests, issues, releases or Actions. Source browsing is read-only; supported GitHub operations require explicit approval.` }];
  });
  useEffect(() => { try { window.localStorage.setItem(historyKey, JSON.stringify(messages.slice(-100))); } catch { /* History remains available for this mounted session. */ } }, [historyKey, messages]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    void getProviderCredentialStatus().then(({ credential, encryptionConfigured: ready }) => {
      if (!active) return;
      setEncryptionConfigured(ready);
      if (!credential) return;
      setSavedCredential(credential);
      setProvider(credential.provider);
      setModel(credential.model && credential.model !== credential.provider ? credential.model : (defaultModels[credential.provider] ?? ""));
    }).catch(reason => {
      if (active) setCredentialMessage(reason instanceof Error ? reason.message : "Could not load saved provider settings.");
    });
    return () => { active = false; };
  }, []);

  useEffect(() => { messagesEndRef.current?.scrollIntoView?.({ behavior: "smooth", block: "end" }); }, [messages, busy]);
  useEffect(() => {
    const open = () => {
      setSettingsOpen(true);
      setCredentialMessage(null);
      void getProviderCredentialStatus().then(({ credential, encryptionConfigured: ready }) => {
        setEncryptionConfigured(ready);
        setSavedCredential(credential);
        if (credential) { setProvider(credential.provider); setModel(credential.model); }
      }).catch(reason => setCredentialMessage(reason instanceof Error ? reason.message : "Could not load shared assistant settings."));
    };
    window.addEventListener("gitintent:open-assistant-settings", open);
    return () => window.removeEventListener("gitintent:open-assistant-settings", open);
  }, []);

  async function saveKey() {
    if (!providerApiKey.trim() || credentialBusy) return;
    setCredentialBusy(true);
    setCredentialMessage(null);
    try {
      const saved = await saveProviderCredential(provider, providerApiKey.trim(), model.trim());
      setSavedCredential({ provider: saved.provider, model: saved.model, updatedAt: new Date().toISOString() });
      setProviderApiKey("");
      setCredentialMessage("API key encrypted and saved to your account.");
      setSettingsOpen(false);
    } catch (reason) {
      setCredentialMessage(reason instanceof Error ? reason.message : "Could not save the API key.");
    } finally {
      setCredentialBusy(false);
    }
  }

  async function removeSavedKey() {
    if (!savedCredential || credentialBusy) return;
    setCredentialBusy(true);
    setCredentialMessage(null);
    try {
      await deleteProviderCredential(savedCredential.provider);
      setSavedCredential(null);
      setProviderApiKey("");
      setCredentialMessage("Saved API key deleted.");
    } catch (reason) {
      setCredentialMessage(reason instanceof Error ? reason.message : "Could not delete the saved API key.");
    } finally {
      setCredentialBusy(false);
    }
  }

  function resolvePlanInChat(planId: string) { setMessages(current => current.map(message => message.intent?.proposal?.planId === planId ? { ...message, intent: { ...message.intent!, proposal: { ...message.intent!.proposal!, planId: undefined } } } : message)); }

  async function approveAssistantOperation(planId: string) {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const result = await approveCloudOperation(planId);
      await onActionComplete();
      const text = result.release ? (result.release.draft ? `Draft release ${result.release.tagName} was created and verified. It has not been published.\\n${result.release.url}` : `Release ${result.release.tagName} was published and verified.\\n${result.release.url}`) : result.issue ? `Issue #${result.issue.number} was verified on GitHub: ${result.issue.title} (${result.issue.state}).\\n${result.issue.url}` : result.pullRequest ? (result.pullRequest.merged ? `Pull request #${result.pullRequest.number} was merged and verified. Merge commit: ${result.pullRequest.mergeCommitSha?.slice(0,7) ?? "verified"}.\\n${result.pullRequest.url}` : result.pullRequest.review ? `Review ${result.pullRequest.review.state} was submitted and verified for pull request #${result.pullRequest.number}.\\n${result.pullRequest.url}` : `Pull request #${result.pullRequest.number} was successfully closed: ${result.pullRequest.title}.\\n${result.pullRequest.url}`) : "The approved operation completed.";
      resolvePlanInChat(planId);
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text }]);
      if (result.pullRequest) onNavigate("pull-requests");
      if (result.issue) onNavigate("issues");
      if (result.release) onNavigate("releases");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The approved operation failed.");
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: reason instanceof Error ? reason.message : "The operation failed. No success was reported." }]);
    } finally { setBusy(false); }
  }

  async function rejectAssistantOperation(planId: string) {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      await rejectCloudOperation(planId);
      resolvePlanInChat(planId);
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "Operation declined. No GitHub changes were made." }]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not reject the operation.");
    } finally { setBusy(false); }
  }

  async function send() {
    const request = input.trim();
    if (!request || busy) return;
    setInput("");
    setError(null);
    setMessages(current => [...current, { id: crypto.randomUUID(), role: "user", text: request }]);
    const pending = [...messages].reverse().find(message => message.role === "assistant" && message.intent?.proposal?.planId);
    const pendingPlanId = pending?.intent?.proposal?.planId;
    if (pendingPlanId && /^(?:(?:yes|okay|ok)[, ]*)?(?:i\s+)?(?:confirm|approve|proceed|execute)(?:\s+(?:it|this|the plan|the operation))?[.!\s]*$/i.test(request)) {
      await approveAssistantOperation(pendingPlanId);
      return;
    }
    if (pendingPlanId && /^(?:(?:no|nope)[, ]*)?(?:i\s+)?(?:decline|reject|cancel)(?:\s+(?:it|this|the plan|the operation))?[.!\s]*$/i.test(request)) {
      await rejectAssistantOperation(pendingPlanId);
      return;
    }
    const workflowIdMatch = request.match(/\b(?:open|show|inspect|view|navigate to)\s+(?:the\s+)?(?:github\s+)?(?:(?:actions?|workflow)\s+)*(?:run|action)\s*#?(\d+)\b/i);
    const asksFirstWorkflow = /first|earliest|oldest|initial/i.test(request) && /actions?|workflows?|runs?|checks?/i.test(request);
    const asksLatestWorkflow = /\b(last|latest|most recent)\b/i.test(request) && /\b(actions?|workflows?|runs?)\b/i.test(request);
    const asksPassedWorkflow = /\b(passed|pass|successful|success)\b/i.test(request);
    const asksFailedWorkflow = /\b(failed|failure|failing)\b/i.test(request);
    if (workflowIdMatch || ((asksLatestWorkflow || asksFirstWorkflow) && (asksPassedWorkflow || asksFailedWorkflow))) {
      let availableRuns = workflowRuns;
      if (asksLatestWorkflow || asksFirstWorkflow) {
        setBusy(true);
        try { availableRuns = await onRefreshWorkflowRuns(asksFirstWorkflow); }
        catch (reason) {
          setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: reason instanceof Error ? "I could not refresh GitHub Actions: " + reason.message : "I could not refresh GitHub Actions. Try again." }]);
          setBusy(false);
          return;
        }
        setBusy(false);
      }
      const target = workflowIdMatch
        ? availableRuns.find(run => run.id === Number(workflowIdMatch[1]))
        : [...availableRuns].filter(run => asksFailedWorkflow
          ? run.conclusion === "failure" || run.conclusion === "timed_out"
          : run.conclusion === "success").sort((a, b) => (asksFirstWorkflow ? Date.parse(a.createdAt) - Date.parse(b.createdAt) : Date.parse(b.createdAt) - Date.parse(a.createdAt)))[0];
      if (workflowIdMatch && !target) {
        setBusy(true);
        try {
          const details = await onOpenWorkflowRun(Number(workflowIdMatch[1]));
          if (details) {
            const failedJobs = details.jobs.filter(job => job.conclusion === "failure");
            const failedSteps = details.jobs.flatMap(job => job.steps.filter(step => step.conclusion === "failure").map(step => job.name + " → " + step.name));
            setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "Opened " + details.run.displayTitle + " (run #" + details.run.id + "). Result: " + (details.run.conclusion ?? details.run.status) + ". Branch: " + details.run.branch + ". Started: " + details.run.createdAt + ". Jobs: " + details.jobs.length + ". Failed jobs: " + (failedJobs.map(job => job.name).join(", ") || "none") + ". Failed steps: " + (failedSteps.join("; ") || "none reported") + ". The run details are open in Actions." }]);
          } else {
            setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "GitHub could not find or open workflow run #" + workflowIdMatch[1] + ". Check the run ID and GitHub App Actions read permission." }]);
          }
        } finally { setBusy(false); }
        return;
      }
      if (!target) {
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: workflowIdMatch
          ? "I couldn't find workflow run #" + workflowIdMatch[1] + " in the repository's recent Actions data."
          : "I couldn't find a recent " + (asksFailedWorkflow ? "failed" : "passed") + " workflow run in the loaded Actions history. Refresh the workspace or check GitHub Actions permissions." }]);
        return;
      }
      setBusy(true);
      try {
        const opened = await onOpenWorkflowRun(target.id);
        const failedJobs = opened?.jobs.filter(job => job.conclusion === "failure") ?? [];
        const failedSteps = opened?.jobs.flatMap(job => job.steps.filter(step => step.conclusion === "failure").map(step => job.name + " → " + step.name)) ?? [];
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: opened
          ? "Opened " + target.displayTitle + " (run #" + target.id + "). Result: " + (target.conclusion ?? target.status) + ". Branch: " + target.branch + ". Started: " + target.createdAt + ". Jobs: " + opened.jobs.length + ". Failed jobs: " + (failedJobs.map(job => job.name).join(", ") || "none") + ". Failed steps: " + (failedSteps.join("; ") || "none reported") + ". The run details are open in Actions."
          : "I found " + target.displayTitle + " (run #" + target.id + "), but could not load its job details. Check the GitHub App Actions read permission and try again." }]);
      } finally { setBusy(false); }
      return;
    }
    const changedFileMatch = request.match(/\b(?:open|show|inspect|view|go to)\s+(?:the\s+)?(?:changed\s+)?file\s+["']?([^"'\s]+)["']?/i);
    if (changedFileMatch) {
      setBusy(true);
      try {
        const opened = await onOpenChangedFile(changedFileMatch[1]);
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: opened
          ? "Opened " + changedFileMatch[1] + " in Changes, comparing " + branch + " against the default branch."
          : "I couldn't find " + changedFileMatch[1] + " in the current branch's comparison against the default branch. No file was opened." }]);
      } finally { setBusy(false); }
      return;
    }
    const branchMatch = request.match(/\b(?:switch|change|checkout|browse|open|go to)\s+(?:(?:the\s+)?(?:current\s+)?branch(?:\s+to)?|to)(?:\s+branch)?\s+["'“]?([a-zA-Z0-9._/-]+)["'”]?(?:\s+branch)?\s*$/i);
    if (branchMatch) {
      const switched = onSwitchBranch(branchMatch[1]);
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: switched ? `Browsing branch changed to ${branchMatch[1]} and repository data is reloading.` : `I couldn't find an exact branch named "${branchMatch[1]}". No branch was changed.` }]);
      return;
    }
    const ordinalWords: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };
    const commitMatch = request.match(/(?:\b(?:show|open|view|select|inspect|go to|navigate to)\s+(?:the\s+)?(?:(\d+)(?:st|nd|rd|th)?|(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth))\s+commit\b|\b(?:(\d+)(?:st|nd|rd|th)?|(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth))\s+commit\b)/i);
    const commitIndex = commitMatch ? Number(commitMatch[1] ?? ordinalWords[(commitMatch[2] ?? "").toLowerCase()] ?? commitMatch[3] ?? ordinalWords[(commitMatch[4] ?? "").toLowerCase()] ?? 0) : 0;
    if (commitIndex > 0) {
      setBusy(true);
      try {
        const opened = await onSelectCommit(commitIndex);
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: opened ? `Opened the ${commitIndex}th commit chronologically from the beginning of the branch, including its changed files and diff.` : `I couldn't find commit ${commitIndex} in the branch history. No commit was selected.` }]);
      } finally { setBusy(false); }
      return;
    }
    setBusy(true);
    try {
      const history = messages.filter(message => message.id !== "welcome").slice(-12).map(message => ({ role: message.role, content: message.text }));
      const result = await askCloudAssistant(repositoryId, branch, request, provider, model, history);
      const intent: CloudAssistantIntent = result.intent ?? {
        kind: "information",
        destination: "general",
        confidence: 0,
        explanation: "The assistant returned an answer without structured intent metadata.",
        clarificationQuestion: null,
        relevantPaths: [],
        proposal: null,
        provider
      };
      setMessages(current => [...current, {
        id: crypto.randomUUID(), role: "assistant",
        text: result.answer ?? (intent.kind === "clarification" ? intent.clarificationQuestion ?? "Could you clarify what you want to do?" : intent.explanation),
        intent,
        context: result.context
      }]);
      if ((intent.kind === "navigation" || intent.kind === "information") && intent.destination !== "general") onNavigate(intent.destination);
      if (intent.destination === "files" && intent.relevantPaths.length === 1) onOpenFile(intent.relevantPaths[0]);
      if (intent.kind === "operation-request" && !intent.proposal?.planId) {
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "I understood this as a request to change repository state, but I could not prepare a verified executable plan. I won't show a confirmation action for an unprepared operation. Currently supported approved actions are editing one existing text file, closing an open pull request, and creating or updating an issue, preparing draft releases, and publishing a reviewed draft release. Tell me which supported outcome you want, or ask for a read-only inspection." }]);
      }
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "The assistant could not process this request.";
      setError(message);
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: message }]);
    } finally {
      setBusy(false);
    }
  }

  return <aside aria-label="Intent assistant" className="gitintent-assistant relative flex min-h-[28rem] min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface/70 xl:sticky xl:top-0 xl:h-full xl:col-start-4 xl:row-start-1">
    <header className="relative z-40 flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
      <div className="flex items-center gap-2"><h2 className="text-base font-semibold">Intent assistant</h2></div>
      <div className="flex items-center gap-2"><Badge tone="neutral">Repository-aware</Badge></div>
    </header>
    {settingsOpen ? <section aria-label="AI model settings" className="absolute inset-x-0 bottom-0 top-14 z-30 overflow-y-auto border-b border-line bg-surface p-4 shadow-2xl">
      <div className="mb-3 flex items-center justify-between"><button type="button" onClick={() => setSettingsOpen(false)} className="inline-flex items-center gap-2 text-sm font-semibold text-ink-secondary hover:text-ink"><Icon name="chevronLeft" size="sm"/>Back to chat</button><Badge tone={providerApiKey.trim() ? "warning" : savedCredential?.provider === provider ? "success" : "warning"}>{providerApiKey.trim() ? "Key entered · unsaved" : savedCredential?.provider === provider ? "Saved to account" : "Rules-only mode"}</Badge></div>
      <label htmlFor="cloud-model-provider" className="mb-1 block text-xs text-ink-secondary">Model provider</label>
      <select id="cloud-model-provider" aria-label="Model provider" value={provider} onChange={event => { const next = event.target.value; setProvider(next); setModel(current => !current || current === provider || current === "openrouter" ? (defaultModels[next] ?? "") : current); }} className="w-full rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm text-ink">
        <option value="openai">OpenAI</option><option value="anthropic">Anthropic</option><option value="google">Google Gemini</option><option value="openrouter">OpenRouter</option><option value="groq">Groq</option><option value="together">Together AI</option><option value="mistral">Mistral</option><option value="deepseek">DeepSeek</option>
      </select>
      <label htmlFor="cloud-provider-key" className="mb-1 mt-2 block text-[11px] text-ink-secondary">Your {provider === "google" ? "Google AI" : provider[0].toUpperCase() + provider.slice(1)} API key</label>
      <input id="cloud-provider-key" aria-label="Provider API key" type="password" autoComplete="off" value={providerApiKey} onChange={event => setProviderApiKey(event.target.value)} placeholder="Paste your raw provider API key" maxLength={512} className="w-full rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"/>
      <label htmlFor="cloud-openrouter-model" className="mb-1 mt-2 block text-[11px] text-ink-secondary">Model ID</label>
      <input id="cloud-openrouter-model" aria-label="Model ID" value={model} onChange={event => setModel(event.target.value)} placeholder={defaultModels[provider] ?? "provider-specific model ID"} maxLength={160} className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"/>
      <p className="mt-2 text-xs leading-5 text-ink-muted">Paste the raw API key only (without a Bearer prefix). It is encrypted before storage; the browser never receives the saved key again.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void saveKey()} disabled={!providerApiKey.trim() || credentialBusy || !model.trim() || !encryptionConfigured} className="rounded-lg bg-success px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">{credentialBusy ? "Saving…" : "Save API key"}</button>
        <button type="button" onClick={() => setProviderApiKey("")} disabled={!providerApiKey} className="rounded-lg border border-line px-3 py-2 text-sm text-ink-secondary disabled:opacity-40">Clear input</button>
        {savedCredential?.provider === provider ? <button type="button" onClick={() => void removeSavedKey()} disabled={credentialBusy} className="px-2 py-2 text-sm font-medium text-danger disabled:opacity-40">Delete saved key</button> : null}
      </div>
      {!encryptionConfigured ? <p role="status" className="mt-2 text-xs text-warning">Credential encryption is not configured on the server. Saving is disabled until the Supabase Edge Function secret is set and the function is deployed.</p> : null}{credentialMessage ? <p role="status" className="mt-2 text-xs text-ink-secondary">{credentialMessage}</p> : null}
    </section> : null}
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3" aria-live="polite">
      {messages.map(message => <div key={message.id} className={message.role === "user" ? "ml-auto w-fit max-w-[94%] self-end rounded-xl rounded-br-sm bg-accent px-4 py-3 text-base text-white" : "mr-auto w-fit max-w-[98%] self-start rounded-xl rounded-bl-sm border border-line bg-canvas px-4 py-3 text-base text-ink"}>
        <p className="whitespace-pre-wrap break-words text-xs leading-5">{message.text}</p>
        {message.context ? <div className="mt-3 rounded-lg border border-line bg-surface p-2.5 text-[10px] text-ink-muted">
          <p className="font-semibold uppercase tracking-wide">Repository context used</p>
          <p className="mt-1 truncate">{message.context.repository} · {message.context.branch}</p>
          <p className="mt-1">{message.context.fileCount} file paths · {message.context.recentCommits.length} recent commits</p>
        </div> : null}
        {message.intent ? <>
          {message.intent.relevantPaths.length ? <div className="mt-3 border-t border-line pt-2"><p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">Relevant files</p><div className="flex flex-wrap gap-1.5">{message.intent.relevantPaths.map(path => <button key={path} onClick={() => onOpenFile(path)} className="max-w-full truncate rounded-md border border-line px-2 py-1 font-mono text-[10px] text-accent hover:bg-accent/5">{path}</button>)}</div></div> : null}
          {message.intent.proposal ? <div className="mt-3 rounded-lg border border-line bg-surface p-3 text-sm"><div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold">Proposed plan</span><Badge tone="warning">{message.intent.proposal.operationType === "close-pull-request" || message.intent.proposal.operationType === "merge-pull-request" || message.intent.proposal.operationType === "submit-pull-request-review" || message.intent.proposal.operationType === "create-issue" || message.intent.proposal.operationType === "update-issue" || message.intent.proposal.operationType === "create-release-draft" || message.intent.proposal.operationType === "publish-release" ? "Awaiting approval" : "Review required"}</Badge></div><p className="mt-2 text-xs">{message.intent.proposal.summary}</p><div className="mt-3 grid gap-2 rounded-md bg-canvas p-3 text-[10px]"><p><span className="font-semibold text-ink-muted">Repository</span><br/>{repositoryName}</p><p><span className="font-semibold text-ink-muted">Target branch</span><br/><span className="font-mono">{branch}</span></p>{message.intent.proposal.pullRequestNumber?<p><span className="font-semibold text-ink-muted">Pull request</span><br/>#{message.intent.proposal.pullRequestNumber} · {message.intent.proposal.pullRequestUrl??"URL unavailable"}</p>:null}{message.intent.proposal.issueNumber?<p><span className="font-semibold text-ink-muted">Issue</span><br/>#{message.intent.proposal.issueNumber}</p>:null}<p><span className="font-semibold text-ink-muted">Operation</span><br/>{message.intent.proposal.operationType??"Not specified"}</p><p><span className="font-semibold text-ink-muted">Execution status</span><br/>{message.intent.proposal.planId?"Prepared; awaiting your decision":"Not executable"}</p></div><ol className="mt-2 list-decimal space-y-1 pl-4 text-[11px] leading-4 text-ink-secondary">{message.intent.proposal.steps.map((step,index)=><li key={index}>{step}</li>)}</ol><p className="mt-2 text-[10px] text-ink-muted">{message.intent.proposal.operationType === "close-pull-request" ? "This action will close only the pull request shown above. GitHub will be rechecked before execution." : "No repository changes have been made. Review the operation before approving it."}</p>{message.intent.proposal.planId && (message.intent.proposal.operationType === "close-pull-request" || message.intent.proposal.operationType === "merge-pull-request" || message.intent.proposal.operationType === "submit-pull-request-review" || message.intent.proposal.operationType === "create-issue" || message.intent.proposal.operationType === "update-issue" || message.intent.proposal.operationType === "create-release-draft" || message.intent.proposal.operationType === "publish-release") ? <div className="mt-3 grid grid-cols-2 gap-2"><Button size="sm" disabled={busy} onClick={() => void approveAssistantOperation(message.intent!.proposal!.planId!)}>{message.intent.proposal.operationType === "publish-release" ? "Publish release" : message.intent.proposal.operationType === "create-release-draft" ? "Create draft" : message.intent.proposal.operationType === "merge-pull-request" ? "Merge pull request" : message.intent.proposal.operationType === "submit-pull-request-review" ? "Submit review" : "Confirm operation"}</Button><Button size="sm" variant="secondary" disabled={busy} onClick={() => void rejectAssistantOperation(message.intent!.proposal!.planId!)}>Decline operation</Button></div> : null}</div> : null}
          <p className="mt-2 text-[10px] text-ink-muted">Confidence {Math.round(message.intent.confidence * 100)}% · {message.intent.provider}</p>
        </> : null}
      </div>)}
      {busy ? <p role="status" className="px-2 text-xs text-ink-muted">Inspecting repository context…</p> : null}
      <div ref={messagesEndRef} />
    </div>
    <form className="shrink-0 border-t border-line p-4" onSubmit={event => { event.preventDefault(); void send(); }}>
      {error ? <p role="alert" className="mb-2 text-xs text-danger">{error}</p> : null}
      <label htmlFor="cloud-intent-input" className="sr-only">Ask about this repository</label>
      <textarea id="cloud-intent-input" rows={2} maxLength={4000} value={input} onChange={event => setInput(event.target.value)} disabled={busy} placeholder="Ask about this repository…" className="gitintent-assistant-input min-h-16 w-full resize-y rounded-lg border border-line bg-canvas px-3 py-3 text-xs leading-5 text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"/>
      <Button className="mt-2 w-full" type="submit" disabled={!input.trim() || busy} loading={busy}>Send message</Button>
      <p className="mt-2 text-center text-xs text-ink-muted">Repository-aware · Changes require review and explicit approval</p>
    </form>
  </aside>;
}
