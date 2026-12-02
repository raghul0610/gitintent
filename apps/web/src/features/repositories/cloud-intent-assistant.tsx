import { useEffect, useRef, useState } from "react";
import { Badge, Button } from "../../components/ui";
import { askCloudAssistant, deleteProviderCredential, getProviderCredentialStatus, saveProviderCredential, type CloudAssistantContext, type CloudAssistantIntent, type ProviderCredentialStatus } from "./cloud-assistant";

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
  const [savedCredential, setSavedCredential] = useState<ProviderCredentialStatus | null>(null);
  const [credentialBusy, setCredentialBusy] = useState(false);
  const [credentialMessage, setCredentialMessage] = useState<string | null>(null);
  const historyKey = `gitintent:assistant-history:${repositoryId}`;
  const [messages, setMessages] = useState<Message[]>(() => {
    try { const saved = window.localStorage.getItem(historyKey); if (saved) { const parsed = JSON.parse(saved) as Message[]; if (Array.isArray(parsed)) return parsed.slice(-100); } } catch { /* Ignore invalid or unavailable local history. */ }
    return [{ id: "welcome", role: "assistant", text: `Connected to ${repositoryName}. Ask about files, branches, commits, changes or pull requests. I can prepare reviewed changes when the required operation is available.` }];
  });
  useEffect(() => { try { window.localStorage.setItem(historyKey, JSON.stringify(messages.slice(-100))); } catch { /* History remains available for this mounted session. */ } }, [historyKey, messages]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    void getProviderCredentialStatus().then(({ credential }) => {
      if (!active || !credential) return;
      setSavedCredential(credential);
      setProvider(credential.provider);
      setModel(credential.model);
    }).catch(reason => {
      if (active) setCredentialMessage(reason instanceof Error ? reason.message : "Could not load saved provider settings.");
    });
    return () => { active = false; };
  }, []);

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, busy]);

  async function saveKey() {
    if (!providerApiKey.trim() || credentialBusy) return;
    setCredentialBusy(true);
    setCredentialMessage(null);
    try {
      const saved = await saveProviderCredential(provider, providerApiKey.trim(), model.trim());
      setSavedCredential({ provider: saved.provider, model: saved.model, updatedAt: new Date().toISOString() });
      setProviderApiKey("");
      setCredentialMessage("API key encrypted and saved to your account.");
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

  async function send() {
    const request = input.trim();
    if (!request || busy) return;
    setInput("");
    setError(null);
    setMessages(current => [...current, { id: crypto.randomUUID(), role: "user", text: request }]);
    setBusy(true);
    try {
      const history = messages.filter(message => message.id !== "welcome").slice(-12).map(message => ({ role: message.role, content: message.text }));
      const result = await askCloudAssistant(repositoryId, branch, request, provider, providerApiKey, model, history);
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

  return <aside aria-label="Intent assistant" className="gitintent-assistant flex h-[min(86dvh,64rem)] min-h-[44rem] min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface/70 2xl:sticky 2xl:top-0 2xl:h-full 2xl:min-h-0">
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
      <div className="flex items-center gap-2"><h2 className="text-base font-semibold">Intent assistant</h2></div>
      <Badge tone="neutral">Repository-aware</Badge>
    </header>
    <details aria-label="AI model settings" className="shrink-0 border-b border-line p-3">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2"><span className="text-sm font-semibold">AI provider settings</span><Badge tone={providerApiKey.trim() ? "warning" : savedCredential?.provider === provider ? "success" : "warning"}>{providerApiKey.trim() ? "Key entered · unsaved" : savedCredential?.provider === provider ? "Saved to account" : "Rules-only mode"}</Badge></summary>
      <div className="mt-3">
      <label htmlFor="cloud-model-provider" className="mb-1 block text-xs text-ink-secondary">Model provider</label>
      <select id="cloud-model-provider" aria-label="Model provider" value={provider} onChange={event => setProvider(event.target.value)} className="w-full rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm text-ink">
        <option value="openai">OpenAI</option><option value="anthropic">Anthropic</option><option value="google">Google Gemini</option><option value="openrouter">OpenRouter</option><option value="groq">Groq</option><option value="together">Together AI</option><option value="mistral">Mistral</option><option value="deepseek">DeepSeek</option>
      </select>
      <label htmlFor="cloud-provider-key" className="mb-1 mt-2 block text-[11px] text-ink-secondary">Your {provider === "google" ? "Google AI" : provider[0].toUpperCase() + provider.slice(1)} API key</label>
      <input id="cloud-provider-key" aria-label="Provider API key" type="password" autoComplete="off" value={providerApiKey} onChange={event => setProviderApiKey(event.target.value)} placeholder="Paste your provider API key" maxLength={512} className="w-full rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"/>
      <label htmlFor="cloud-openrouter-model" className="mb-1 mt-2 block text-[11px] text-ink-secondary">Model ID</label>
      <input id="cloud-openrouter-model" aria-label="Model ID" value={model} onChange={event => setModel(event.target.value)} placeholder={provider === "openai" ? "gpt-4o-mini" : provider === "google" ? "gemini-2.5-flash" : provider === "anthropic" ? "claude-sonnet-4-5" : "provider-specific model ID"} maxLength={160} className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"/>
      <p className="mt-2 text-xs leading-5 text-ink-muted">Your API key is encrypted before it is stored. The browser never receives the saved key again; the server decrypts it only when making an assistant request.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void saveKey()} disabled={!providerApiKey.trim() || credentialBusy || !model.trim()} className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">{credentialBusy ? "Saving…" : "Save API key"}</button>
        <button type="button" onClick={() => setProviderApiKey("")} disabled={!providerApiKey} className="rounded-lg border border-line px-3 py-2 text-sm text-ink-secondary disabled:opacity-40">Clear input</button>
        {savedCredential?.provider === provider ? <button type="button" onClick={() => void removeSavedKey()} disabled={credentialBusy} className="px-2 py-2 text-sm font-medium text-danger disabled:opacity-40">Delete saved key</button> : null}
      </div>
      {credentialMessage ? <p role="status" className="mt-2 text-xs text-ink-secondary">{credentialMessage}</p> : null}
      </div>
    </details>
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3" aria-live="polite">
      {messages.map(message => <div key={message.id} className={message.role === "user" ? "ml-auto w-fit max-w-[94%] self-end rounded-xl rounded-br-sm bg-accent px-4 py-3 text-base text-white" : "mr-auto w-fit max-w-[98%] self-start rounded-xl rounded-bl-sm border border-line bg-canvas px-4 py-3 text-base text-ink"}>
        <p className="whitespace-pre-wrap break-words text-[1rem] leading-7">{message.text}</p>
        {message.context ? <div className="mt-3 rounded-lg border border-line bg-surface p-2.5 text-[10px] text-ink-muted">
          <p className="font-semibold uppercase tracking-wide">Repository context used</p>
          <p className="mt-1 truncate">{message.context.repository} · {message.context.branch}</p>
          <p className="mt-1">{message.context.fileCount} file paths · {message.context.recentCommits.length} recent commits</p>
        </div> : null}
        {message.intent ? <>
          {message.intent.relevantPaths.length ? <div className="mt-3 border-t border-line pt-2"><p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">Relevant files</p><div className="flex flex-wrap gap-1.5">{message.intent.relevantPaths.map(path => <button key={path} onClick={() => onOpenFile(path)} className="max-w-full truncate rounded-md border border-line px-2 py-1 font-mono text-[10px] text-accent hover:bg-accent/5">{path}</button>)}</div></div> : null}
          {message.intent.proposal ? <div className="mt-3 rounded-lg border border-line bg-surface p-3 text-sm"><div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold">Proposed plan</span><Badge tone="warning">Not executable</Badge></div><p className="mt-2 text-xs">{message.intent.proposal.summary}</p><ol className="mt-2 list-decimal space-y-1 pl-4 text-[11px] leading-4 text-ink-secondary">{message.intent.proposal.steps.map((step,index)=><li key={index}>{step}</li>)}</ol><p className="mt-2 text-[10px] text-ink-muted">No repository changes have been made. Approving this plan only moves you to the review workspace; the actual operation still requires a separate explicit approval.</p><Button className="mt-3 w-full" size="sm" onClick={() => onNavigate("operations")}>Review operation</Button></div> : null}
          <p className="mt-2 text-[10px] text-ink-muted">Confidence {Math.round(message.intent.confidence * 100)}% · {message.intent.provider}</p>
        </> : null}
      </div>)}
      {busy ? <p role="status" className="px-2 text-xs text-ink-muted">Inspecting repository context…</p> : null}
      <div ref={messagesEndRef} />
    </div>
    <form className="shrink-0 border-t border-line p-4" onSubmit={event => { event.preventDefault(); void send(); }}>
      {error ? <p role="alert" className="mb-2 text-xs text-danger">{error}</p> : null}
      <label htmlFor="cloud-intent-input" className="sr-only">Ask about this repository</label>
      <textarea id="cloud-intent-input" rows={5} maxLength={4000} value={input} onChange={event => setInput(event.target.value)} disabled={busy} placeholder="Ask about this repository…" className="gitintent-assistant-input min-h-44 w-full resize-y rounded-lg border border-line bg-canvas px-4 py-4 text-base leading-7 text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"/>
      <Button className="mt-2 w-full" type="submit" disabled={!input.trim() || busy} loading={busy}>Send message</Button>
      <p className="mt-2 text-center text-xs text-ink-muted">Repository-aware · Changes require review and explicit approval</p>
    </form>
  </aside>;
}
