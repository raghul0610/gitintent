import { useState } from "react";
import type { GitBranch, GitCommit, GitOperation, GitOperationPlan, InterpretedIntent, RepositoryStatus } from "@gitintent/shared-contracts";
import { createRepositoryOperationPlan, executeRepositoryOperation, interpretRepositoryIntent, rejectRepositoryOperationPlan } from "../../features/repositories/local-agent-client";
import { Badge, Button } from "../ui";
import { fetchRepositoryBranches, fetchRepositoryCommits } from "../../features/repositories/local-agent-client";

interface IntentChatAssistantProps {
  repository: RepositoryStatus | null;
  token: string | null;
  onRefresh: () => void;
  onIntent: (intent: InterpretedIntent) => void;
  onFocusCommit: (hash: string) => void;
}

type ChatMessage =
  | { id: string; role: "user" | "assistant"; text: string }
  | { id: string; role: "assistant"; text: string; plan: GitOperationPlan }
  | { id: string; role: "assistant"; text: string; branches: GitBranch[] }
  | { id: string; role: "assistant"; text: string; commits: GitCommit[] };

function resolveOperation(text: string): GitOperation | null {
  const value = text.trim();
  const normalized = value.toLowerCase();

  if (/\b(stash|shelve|put (?:my )?(?:changes|work|them) aside|set (?:them|my changes) aside|temporarily set aside)\b/.test(normalized)
      && !/\b(apply|pop|drop|list|show)\b/.test(normalized)) {
    return { type: "stash-save", message: "GitIntent stash" };
  }
  if (/\b(stage|add)\b.*\b(all|everything|all changes|all files)\b/.test(normalized)) return { type: "stage-all" };
  if (/\b(unstage)\b.*\b(all|everything|all changes|all files)\b/.test(normalized)) return { type: "unstage-all" };

  const branchName = value.match(/(?:branch\s+(?:named|called)\s+|(?:create|make|switch to|checkout|delete|remove)\s+(?:a\s+)?branch\s+(?:(?:named|called)\s+)?)([a-zA-Z0-9._/-]+)/i)?.[1];
  if (/\b(create|make)\b/.test(normalized) && /\bbranch\b/.test(normalized) && branchName) {
    return { type: "branch-create", name: branchName };
  }
  if (/\b(switch to|checkout)\b/.test(normalized) && /\bbranch\b/.test(normalized) && branchName) {
    return { type: "branch-switch", name: branchName };
  }
  if (/\b(delete|remove)\b/.test(normalized) && /\bbranch\b/.test(normalized) && branchName) {
    return { type: "branch-delete", name: branchName };
  }

  if (/\b(apply|pop|drop)\s+(?:the\s+)?(?:latest\s+)?stash\b/.test(normalized)) {
    const selector = value.match(/stash@\{\d+\}/i)?.[0] ?? "stash@{0}";
    const action = normalized.match(/\b(apply|pop|drop)\b/)?.[1];
    if (action === "apply") return { type: "stash-apply", selector };
    if (action === "pop") return { type: "stash-pop", selector };
    if (action === "drop") return { type: "stash-drop", selector };
  }

  const commitMessage = value.match(/\bcommit\b[\s\S]*?\bmessage\s*[:=]?\s*["']([^"']{1,5000})["']/i)?.[1];
  if (commitMessage) return { type: "commit", message: commitMessage };
  return null;
}

export function IntentChatAssistant({ repository, token, onRefresh, onIntent, onFocusCommit }: IntentChatAssistantProps) {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: "welcome", role: "assistant", text: "Tell me what you want to accomplish. I’ll interpret your request, inspect the available repository context, and prepare a reviewable plan when the operation is supported. Nothing changes without your approval." }
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingPlanId, setPendingPlanId] = useState<string | null>(null);

  function append(message: ChatMessage) {
    setMessages((current) => [...current, message]);
  }

  async function sendMessage() {
    const request = input.trim();
    if (!request || busy) return;
    if (!token) {
      setError("Connect the local agent before using the assistant.");
      return;
    }
    setInput("");
    setError(null);
    setBusy(true);
    append({ id: crypto.randomUUID(), role: "user", text: request });
    try {
      const intent = await interpretRepositoryIntent(request, token);
      onIntent(intent);
      if (intent.requiresClarification || intent.kind === "clarification") {
        append({ id: crypto.randomUUID(), role: "assistant", text: intent.clarificationQuestion ?? "Could you clarify what you want to do?" });
        return;
      }
      if (intent.kind === "unsupported") {
        append({ id: crypto.randomUUID(), role: "assistant", text: "I can’t safely map that request to a supported GitIntent capability yet. Try describing the repository outcome or use the Operations workspace." });
        return;
      }
      if (intent.kind === "information" && repository && intent.capability === "list-branches") {
        const branches = await fetchRepositoryBranches(repository.path, token);
        const localCount = branches.filter((branch) => branch.kind === "local").length;
        const remoteCount = branches.filter((branch) => branch.kind === "remote").length;
        append({
          id: crypto.randomUUID(), role: "assistant",
          text: `This repository has ${branches.length} branch references: ${localCount} local and ${remoteCount} remote.`,
          branches
        });
        return;
      }
      if (intent.kind === "information" && repository && intent.capability === "recent-commits") {
        const commits = await fetchRepositoryCommits(repository.path, token, 10);
        if (commits[0]) onFocusCommit(commits[0].hash);
        append({
          id: crypto.randomUUID(), role: "assistant",
          text: commits.length ? `I found ${commits.length} recent commits. I’ve opened the commit history workspace.` : "This repository does not have any commits yet.",
          commits
        });
        return;
      }
      if (intent.kind === "information" && repository && intent.capability === "working-tree-changes") {
        append({
          id: crypto.randomUUID(), role: "assistant",
          text: repository.changes.length
            ? `There are ${repository.changes.length} changed files: ${repository.counts.staged} staged, ${repository.counts.unstaged} unstaged, and ${repository.counts.untracked} untracked. I’ve opened the Changes workspace.`
            : "The working tree is clean. I’ve opened the Changes workspace."
        });
        return;
      }
      if (intent.kind === "information") {
        append({ id: crypto.randomUUID(), role: "assistant", text: intent.explanation });
        return;
      }
      if (intent.kind === "operation-request") {
        if (!repository) {
          append({ id: crypto.randomUUID(), role: "assistant", text: "Connect a local repository first. I can identify the requested operation, but I need a repository before preparing a plan." });
          return;
        }
        const operation = resolveOperation(request);
        if (!operation) {
          append({ id: crypto.randomUUID(), role: "assistant", text: "I understand the requested Git operation, but I can’t safely extract all required parameters or map it to an implemented handler. Please provide the exact branch name, commit message, or stash action, or prepare it in the Operations workspace." });
          return;
        }
        const plan = await createRepositoryOperationPlan(repository.path, token, operation);
        setPendingPlanId(plan.id);
        append({ id: crypto.randomUUID(), role: "assistant", text: "I’ve prepared a plan from the current repository state. Review its impact and warnings below. No Git command has run yet.", plan });
        return;
      }
      append({ id: crypto.randomUUID(), role: "assistant", text: intent.explanation + (intent.destination ? " I’ve opened the relevant workspace." : "") });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "I couldn’t complete that request.");
      append({ id: crypto.randomUUID(), role: "assistant", text: "I couldn’t prepare a response because the local agent returned an error. Check the agent connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  async function approve(plan: GitOperationPlan) {
    if (!repository || !token || pendingPlanId !== plan.id || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await executeRepositoryOperation(repository.path, token, plan.id, true);
      setPendingPlanId(null);
      append({ id: crypto.randomUUID(), role: "assistant", text: result.summary + " I verified the resulting repository state." });
      onRefresh();
    } catch (reason) {
      setPendingPlanId(null);
      setError(reason instanceof Error ? reason.message : "The operation could not be completed.");
      append({ id: crypto.randomUUID(), role: "assistant", text: "The plan was not completed. The repository may have changed or the plan may have expired. Refresh repository state and prepare a new plan before retrying." });
      onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function reject(plan: GitOperationPlan) {
    if (!repository || !token || pendingPlanId !== plan.id || busy) return;
    setBusy(true);
    setError(null);
    try {
      await rejectRepositoryOperationPlan(repository.path, token, plan.id);
      setPendingPlanId(null);
      append({ id: crypto.randomUUID(), role: "assistant", text: "Plan rejected and invalidated. It can no longer be executed. No repository changes were made. Tell me what you’d like to change and I’ll prepare a new proposal." });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not reject the plan.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside aria-label="Intent chat assistant" className="hidden w-[21rem] shrink-0 flex-col border-l border-line bg-surface/50 xl:flex">
      <div className="flex h-14 items-center justify-between border-b border-line px-4">
        <h2 className="text-sm font-semibold">GitIntent assistant</h2>
        <Badge tone="neutral">Plan-first</Badge>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3" aria-live="polite">
        {messages.map((message) => (
          <div key={message.id} className={message.role === "user" ? "ml-5 self-end rounded-xl rounded-br-sm bg-accent px-3 py-2.5 text-sm text-white" : "mr-2 self-start rounded-xl rounded-bl-sm border border-line bg-surface px-3 py-2.5 text-sm text-ink"}>
            <p className="whitespace-pre-wrap leading-5">{message.text}</p>
            {"branches" in message ? (
              <div className="mt-3 space-y-2">
                {message.branches.map((branch) => (
                  <div key={branch.kind + ":" + branch.name} className="flex items-center justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate font-mono">{branch.name}</span>
                    <span className="shrink-0 text-[10px] text-ink-muted">{branch.kind}{branch.current ? " · current" : ""}</span>
                  </div>
                ))}
              </div>
            ) : null}
            {"commits" in message ? (
              <div className="mt-3 space-y-2">
                {message.commits.map((commit) => (
                  <div key={commit.hash} className="border-t border-line/70 pt-2">
                    <p className="text-xs font-medium">{commit.subject}</p>
                    <p className="mt-1 font-mono text-[10px] text-ink-muted">{commit.shortHash} · {new Date(commit.authoredAt).toLocaleDateString()}</p>
                  </div>
                ))}
              </div>
            ) : null}
            {"plan" in message ? (
              <div className="mt-3 rounded-lg border border-line bg-canvas p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">Execution plan</span>
                  <Badge tone={message.plan.risk === "high" ? "danger" : message.plan.risk === "medium" ? "warning" : "success"}>{message.plan.risk} risk</Badge>
                </div>
                <p className="mt-2 text-xs font-medium">{message.plan.summary}</p>
                {message.plan.warnings.map((warning) => <p key={warning} className="mt-2 text-xs leading-4 text-ink-secondary">• {warning}</p>)}
                <p className="mt-2 text-[10px] text-ink-muted">Expires {new Date(message.plan.expiresAt).toLocaleTimeString()}. Repository state is revalidated before execution.</p>
                {pendingPlanId === message.plan.id ? (
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" disabled={busy} loading={busy} onClick={() => void approve(message.plan)}>Approve</Button>
                    <Button size="sm" variant="secondary" disabled={busy} onClick={() => void reject(message.plan)}>Reject</Button>
                  </div>
                ) : <p className="mt-2 text-[11px] text-ink-muted">This plan is no longer pending.</p>}
              </div>
            ) : null}
          </div>
        ))}
        {busy ? <p className="self-start px-2 text-xs text-ink-muted">Thinking and checking repository state…</p> : null}
      </div>
      <div className="border-t border-line p-3">
        {error ? <p role="alert" className="mb-2 text-xs text-danger">{error}</p> : null}
        <label htmlFor="intent-chat-input" className="sr-only">Message GitIntent</label>
        <textarea
          id="intent-chat-input"
          rows={3}
          value={input}
          disabled={busy || Boolean(pendingPlanId)}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) void sendMessage(); }}
          maxLength={4000}
          placeholder="Describe what you want to do…"
          className="w-full resize-y rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
        />
        <Button className="mt-2 w-full" onClick={() => void sendMessage()} loading={busy} disabled={!input.trim() || !token}>
          Send message
        </Button>
        {!repository ? <p className="mt-2 text-center text-[11px] text-ink-muted">Connect a repository to prepare Git operation plans.</p> : null}
        <p className="mt-2 text-center text-[10px] text-ink-muted">Ctrl+Enter to send · Approval required for changes</p>
      </div>
    </aside>
  );
}
