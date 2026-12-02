import { useState } from "react";
import { Badge, Button, Icon } from "../../components/ui";
import { askCloudAssistant, type CloudAssistantContext, type CloudAssistantIntent } from "./cloud-assistant";

type Message = { id: string; role: "user" | "assistant"; text: string; intent?: CloudAssistantIntent; context?: CloudAssistantContext };

export function CloudIntentAssistant({
  repositoryId, repositoryName, branch, onNavigate, onOpenFile
}: {
  repositoryId: number;
  repositoryName: string;
  branch: string;
  onNavigate: (section: "overview" | "files" | "branches" | "history" | "changes" | "pull-requests") => void;
  onOpenFile: (path: string) => void;
}) {
  const [input, setInput] = useState("");
  const [openRouterApiKey, setOpenRouterApiKey] = useState("");
  const [model, setModel] = useState("openai/gpt-4o-mini");
  const [messages, setMessages] = useState<Message[]>([{
    id: "welcome", role: "assistant",
    text: `I’m connected to ${repositoryName}. Ask about its structure, branches, commits, changes or pull requests. I can identify relevant files and prepare a proposal, but I won’t modify the repository.`
  }]);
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
      const result = await askCloudAssistant(repositoryId, branch, request, openRouterApiKey, model);
      const intent = result.intent;
      setMessages(current => [...current, {
        id: crypto.randomUUID(), role: "assistant",
        text: intent.kind === "clarification"
          ? intent.clarificationQuestion ?? "Could you clarify what you want to do?"
          : intent.explanation,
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

  return <aside aria-label="Intent assistant" className="flex min-h-[28rem] min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface/70 2xl:sticky 2xl:top-4 2xl:h-[calc(100vh-12rem)]">
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
      <div className="flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-lg bg-accent/10 text-accent"><Icon name="assistant" size="sm"/></span><h2 className="text-sm font-semibold">Intent assistant</h2></div>
      <Badge tone="neutral">Repository-aware</Badge>
    </header>
    <section aria-label="AI model settings" className="shrink-0 border-b border-line p-3">
      <div className="mb-2 flex items-center justify-between gap-2"><p className="text-xs font-semibold">Your AI provider</p><Badge tone={openRouterApiKey.trim() ? "success" : "warning"}>{openRouterApiKey.trim() ? "BYOK configured" : "Rules-only mode"}</Badge></div>
      <label htmlFor="cloud-openrouter-key" className="mb-1 block text-[11px] text-ink-secondary">OpenRouter API key</label>
      <input id="cloud-openrouter-key" aria-label="OpenRouter API key" type="password" autoComplete="off" value={openRouterApiKey} onChange={event => setOpenRouterApiKey(event.target.value)} placeholder="sk-or-v1-…" maxLength={512} className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"/>
      <label htmlFor="cloud-openrouter-model" className="mb-1 mt-2 block text-[11px] text-ink-secondary">Model ID</label>
      <input id="cloud-openrouter-model" aria-label="Model ID" value={model} onChange={event => setModel(event.target.value)} placeholder="provider/model-name" maxLength={160} className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"/>
      <p className="mt-2 text-[10px] leading-4 text-ink-muted">Bring your own OpenRouter key and model. The key stays in this page's memory, is sent only to GitIntent over HTTPS for each request, and is never saved to your account or browser storage.</p>
      <button type="button" onClick={() => setOpenRouterApiKey("")} disabled={!openRouterApiKey} className="mt-2 text-[10px] font-medium text-accent hover:underline disabled:opacity-40">Clear API key</button>
    </section>
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3" aria-live="polite">
      {messages.map(message => <div key={message.id} className={message.role === "user" ? "ml-5 self-end rounded-xl rounded-br-sm bg-accent px-3 py-2.5 text-sm text-white" : "mr-1 self-start rounded-xl rounded-bl-sm border border-line bg-canvas px-3 py-2.5 text-sm text-ink"}>
        <p className="whitespace-pre-wrap leading-5">{message.text}</p>
        {message.context ? <div className="mt-3 rounded-lg border border-line bg-surface p-2.5 text-[10px] text-ink-muted">
          <p className="font-semibold uppercase tracking-wide">Repository context used</p>
          <p className="mt-1 truncate">{message.context.repository} · {message.context.branch}</p>
          <p className="mt-1">{message.context.fileCount} file paths · {message.context.recentCommits.length} recent commits</p>
        </div> : null}
        {message.intent ? <>
          {message.intent.relevantPaths.length ? <div className="mt-3 border-t border-line pt-2"><p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">Relevant files</p><div className="flex flex-wrap gap-1.5">{message.intent.relevantPaths.map(path => <button key={path} onClick={() => onOpenFile(path)} className="max-w-full truncate rounded-md border border-line px-2 py-1 font-mono text-[10px] text-accent hover:bg-accent/5">{path}</button>)}</div></div> : null}
          {message.intent.proposal ? <div className="mt-3 rounded-lg border border-line bg-surface p-3"><div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold">Proposed plan</span><Badge tone="warning">Not executable</Badge></div><p className="mt-2 text-xs">{message.intent.proposal.summary}</p><ol className="mt-2 list-decimal space-y-1 pl-4 text-[11px] leading-4 text-ink-secondary">{message.intent.proposal.steps.map((step,index)=><li key={index}>{step}</li>)}</ol><p className="mt-2 text-[10px] text-ink-muted">This phase does not execute changes. No files or Git references were modified.</p></div> : null}
          <p className="mt-2 text-[10px] text-ink-muted">Confidence {Math.round(message.intent.confidence * 100)}% · {message.intent.provider}</p>
        </> : null}
      </div>)}
      {busy ? <p role="status" className="px-2 text-xs text-ink-muted">Inspecting repository context…</p> : null}
    </div>
    <form className="shrink-0 border-t border-line p-3" onSubmit={event => { event.preventDefault(); void send(); }}>
      {error ? <p role="alert" className="mb-2 text-xs text-danger">{error}</p> : null}
      <label htmlFor="cloud-intent-input" className="sr-only">Ask about this repository</label>
      <textarea id="cloud-intent-input" rows={3} maxLength={4000} value={input} onChange={event => setInput(event.target.value)} disabled={busy} placeholder="Ask about this repository…" className="w-full resize-y rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"/>
      <Button className="mt-2 w-full" type="submit" disabled={!input.trim() || busy} loading={busy}>Send message</Button>
      <p className="mt-2 text-center text-[10px] text-ink-muted">Read-only context · Approval-gated execution comes later</p>
    </form>
  </aside>;
}
