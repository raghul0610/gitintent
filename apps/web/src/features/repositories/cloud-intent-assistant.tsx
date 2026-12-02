import { useEffect, useState } from "react";
import { Badge, Button } from "../../components/ui";
import { askCloudAssistant, type CloudAssistantContext, type CloudAssistantIntent } from "./cloud-assistant";

type Message = { id: string; role: "user" | "assistant"; text: string; intent?: CloudAssistantIntent; context?: CloudAssistantContext };

export function CloudIntentAssistant({
  repositoryId, repositoryName, branch, onNavigate, onOpenFile
}: {
  repositoryId: number;
  repositoryName: string;
  branch: string;
  onNavigate: (section: "overview" | "files" | "branches" | "history" | "changes" | "pull-requests" | "operations") => void;
  onOpenFile: (path: string) => void;
}) {
  const [input, setInput] = useState("");
  const [provider, setProvider] = useState("openai");
  const [providerApiKey, setProviderApiKey] = useState("");
  const [model, setModel] = useState("gpt-4o-mini");
  const historyKey = `gitintent:assistant-history:${repositoryId}`;
  const [messages, setMessages] = useState<Message[]>(() => {
    try { const saved = window.localStorage.getItem(historyKey); if (saved) { const parsed = JSON.parse(saved) as Message[]; if (Array.isArray(parsed)) return parsed.slice(-100); } } catch { /* Ignore invalid or unavailable local history. */ }
    return [{ id: "welcome", role: "assistant", text: `Connected to ${repositoryName}. Ask about files, branches, commits, changes or pull requests. I can prepare reviewed changes when the required operation is available.` }];
  });
  useEffect(() => { try { window.localStorage.setItem(historyKey, JSON.stringify(messages.slice(-100))); } catch { /* History remains available for this mounted session. */ } }, [historyKey, messages]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    const request = input.trim();
    if (!request || busy) return;
    setInput("");
    setError(null);
    setMessages(current => [...current, { id: crypto.randomUUID(), role: "user", text: request }]);
    setBusy(true);
    try {
      const result = await askCloudAssistant(repositoryId, branch, request, provider, providerApiKey, model);
      const intent = result.intent;
      setMessages(current => [...current, {
        id: crypto.randomUUID(), role: "assistant",
        text: result.answer ?? (intent.kind === "clarification" ? intent.clarificationQuestion ?? "Could you clarify what you want to do?" : intent.explanation),
        intent,
        context: result.context
      }]);
      if ((intent.kind === "navigation" || intent.kind === "information") && intent.destination !== "general") {
        onNavigate(intent.destination);
      }
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "The assistant could not process this request.";
      setError(message);
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "I couldn’t reach the repository-aware assistant. Check your connection and try again." }]);
    } finally {
      setBusy(false);
    }
  }

  return <aside aria-label="Intent assistant" className="flex h-[min(76dvh,54rem)] min-h-[32rem] min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface/70 xl:sticky xl:top-0 xl:h-full xl:min-h-0">
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
      <div className="flex items-center gap-2"><h2 className="text-base font-semibold">Intent assistant</h2></div>
      <Badge tone="neutral">Repository-aware</Badge>
    </header>
    <section aria-label="AI model settings" className="shrink-0 border-b border-line p-3">
      <div className="mb-2 flex items-center justify-between gap-2"><p className="text-sm font-semibold">Your AI provider</p><Badge tone={providerApiKey.trim() ? "success" : "warning"}>{providerApiKey.trim() ? "Key entered · unsaved" : "Rules-only mode"}</Badge></div>
      <label htmlFor="cloud-model-provider" className="mb-1 block text-xs text-ink-secondary">Model provider</label>
      <select id="cloud-model-provider" aria-label="Model provider" value={provider} onChange={event => setProvider(event.target.value)} className="w-full rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm text-ink">
        <option value="openai">OpenAI</option><option value="anthropic">Anthropic</option><option value="google">Google Gemini</option><option value="openrouter">OpenRouter</option><option value="groq">Groq</option><option value="together">Together AI</option><option value="mistral">Mistral</option><option value="deepseek">DeepSeek</option>
      </select>
      <label htmlFor="cloud-provider-key" className="mb-1 mt-2 block text-[11px] text-ink-secondary">Your {provider === "google" ? "Google AI" : provider[0].toUpperCase() + provider.slice(1)} API key</label>
      <input id="cloud-provider-key" aria-label="Provider API key" type="password" autoComplete="off" value={providerApiKey} onChange={event => setProviderApiKey(event.target.value)} placeholder="Paste your provider API key" maxLength={512} className="w-full rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"/>
      <label htmlFor="cloud-openrouter-model" className="mb-1 mt-2 block text-[11px] text-ink-secondary">Model ID</label>
      <input id="cloud-openrouter-model" aria-label="Model ID" value={model} onChange={event => setModel(event.target.value)} placeholder={provider === "openai" ? "gpt-4o-mini" : provider === "google" ? "gemini-2.5-flash" : provider === "anthropic" ? "claude-sonnet-4-5" : "provider-specific model ID"} maxLength={160} className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"/>
      <p className="mt-2 text-[10px] leading-4 text-ink-muted">Bring your own provider key and choose a supported model. This key is currently held in this page only and is not saved to your account. Do not close or refresh this page until account-level encrypted credential storage is enabled.</p>
      <button type="button" onClick={() => setProviderApiKey("")} disabled={!providerApiKey} className="mt-2 text-xs font-medium text-accent hover:underline disabled:opacity-40">Clear API key</button>
    </section>
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3" aria-live="polite">
      {messages.map(message => <div key={message.id} className={message.role === "user" ? "ml-5 self-end rounded-xl rounded-br-sm bg-accent px-4 py-3 text-base text-white" : "mr-1 self-start rounded-xl rounded-bl-sm border border-line bg-canvas px-4 py-3 text-base text-ink"}>
        <p className="whitespace-pre-wrap leading-5">{message.text}</p>
        {message.context ? <div className="mt-3 rounded-lg border border-line bg-surface p-2.5 text-[10px] text-ink-muted">
          <p className="font-semibold uppercase tracking-wide">Repository context used</p>
          <p className="mt-1 truncate">{message.context.repository} · {message.context.branch}</p>
          <p className="mt-1">{message.context.fileCount} file paths · {message.context.recentCommits.length} recent commits</p>
        </div> : null}
        {message.intent ? <>
          {message.intent.relevantPaths.length ? <div className="mt-3 border-t border-line pt-2"><p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">Relevant files</p><div className="flex flex-wrap gap-1.5">{message.intent.relevantPaths.map(path => <button key={path} onClick={() => onOpenFile(path)} className="max-w-full truncate rounded-md border border-line px-2 py-1 font-mono text-[10px] text-accent hover:bg-accent/5">{path}</button>)}</div></div> : null}
          {message.intent.proposal ? <div className="mt-3 rounded-lg border border-line bg-surface p-3 text-sm"><div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold">Proposed plan</span><Badge tone="warning">Not executable</Badge></div><p className="mt-2 text-xs">{message.intent.proposal.summary}</p><ol className="mt-2 list-decimal space-y-1 pl-4 text-[11px] leading-4 text-ink-secondary">{message.intent.proposal.steps.map((step,index)=><li key={index}>{step}</li>)}</ol><p className="mt-2 text-[10px] text-ink-muted">No repository changes have been made. Approving this plan only moves you to the review workspace; the actual operation still requires a separate explicit approval.</p><Button className="mt-3 w-full" size="sm" onClick={() => onNavigate("operations")}>Approve plan &amp; review operation</Button></div> : null}
          <p className="mt-2 text-[10px] text-ink-muted">Confidence {Math.round(message.intent.confidence * 100)}% · {message.intent.provider}</p>
        </> : null}
      </div>)}
      {busy ? <p role="status" className="px-2 text-xs text-ink-muted">Inspecting repository context…</p> : null}
    </div>
    <form className="shrink-0 border-t border-line p-3" onSubmit={event => { event.preventDefault(); void send(); }}>
      {error ? <p role="alert" className="mb-2 text-xs text-danger">{error}</p> : null}
      <label htmlFor="cloud-intent-input" className="sr-only">Ask about this repository</label>
      <textarea id="cloud-intent-input" rows={3} maxLength={4000} value={input} onChange={event => setInput(event.target.value)} disabled={busy} placeholder="Ask about this repository…" className="w-full resize-y rounded-lg border border-line bg-canvas px-3 py-3 text-base text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"/>
      <Button className="mt-2 w-full" type="submit" disabled={!input.trim() || busy} loading={busy}>Send message</Button>
      <p className="mt-2 text-center text-xs text-ink-muted">Repository-aware · Changes require review and explicit approval</p>
    </form>
  </aside>;
}
