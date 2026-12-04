import { useEffect, useState } from "react";
import type { GitOperation, GitOperationPlan, LocalFileEditPlan, RepositoryStatus } from "@gitintent/shared-contracts";
import { Badge, Button, Icon, Surface } from "../../components/ui";
import { fetchRepositoryDiff, createRepositoryOperationPlan, executeRepositoryOperation, rejectRepositoryOperationPlan, fetchRepositoryBranches, fetchRepositoryCommits, fetchRepositoryStashes, fetchRepositoryRemotes, fetchLocalFileForEdit, createLocalFileEditProposalPlan, executeLocalFileEditPlan, rejectLocalFileEditPlan } from "./local-agent-client";
import { askSharedAssistant, askSharedFileEdit, deleteProviderCredential, getProviderCredentialStatus, saveProviderCredential } from "./cloud-assistant";

type LocalDestination = "overview" | "changes" | "branches" | "history" | "stashes" | "remotes" | "tags" | "operations";
type Message = { id: string; role: "user" | "assistant"; text: string; plan?: GitOperationPlan; editPlan?: LocalFileEditPlan };

export function LocalIntentAssistant({
  repository, token, userId, onNavigate, onActionComplete
}: {
  repository: RepositoryStatus;
  token: string;
  userId: string;
  onNavigate: (section: LocalDestination) => void;
  onActionComplete: (summary: string, status?: "success" | "error") => Promise<void>;
}) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const historyKey = `gitintent:assistant-history:${userId}`;
  const [messages, setMessages] = useState<Message[]>(() => {
    try {
      const saved = window.localStorage.getItem(historyKey);
      if (saved) {
        const parsed = JSON.parse(saved) as Message[];
        if (Array.isArray(parsed)) return parsed.slice(-100);
      }
    } catch { /* Ignore malformed history. */ }
    return [{ id: "welcome", role: "assistant", text: `I'm connected to ${repository.name}. I can inspect this local repository, explain its changes, and guide you to supported Git operations. Your files stay on this computer.` }];
  });
  useEffect(() => {
    try { window.localStorage.setItem(historyKey, JSON.stringify(messages.slice(-100))); }
    catch { /* Keep current-session history if storage is unavailable. */ }
  }, [historyKey, messages]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [provider, setProvider] = useState("openai");
  const [model, setModel] = useState("gpt-4o-mini");
  const [apiKey, setApiKey] = useState("");
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState<string | null>(null);
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const defaultModels: Record<string, string> = { openai: "gpt-4o-mini", openrouter: "openai/gpt-4o-mini", anthropic: "claude-3-5-sonnet-latest", google: "gemini-2.5-flash", groq: "llama-3.3-70b-versatile", together: "meta-llama/Llama-3.3-70B-Instruct-Turbo", mistral: "mistral-small-latest", deepseek: "deepseek-chat" };

  async function openSettings() {
    setSettingsOpen(true);
    setSettingsMessage(null);
    try {
      const { credential, encryptionConfigured } = await getProviderCredentialStatus();
      if (credential) {
        setProvider(credential.provider);
        setModel(credential.model);
        setHasSavedKey(true);
      } else {
        setHasSavedKey(false);
      }
      if (!encryptionConfigured) setSettingsMessage("Credential encryption is not configured on the server. Saving is currently unavailable.");
    } catch (reason) {
      setSettingsMessage(reason instanceof Error ? reason.message : "Could not load shared assistant settings.");
    }
  }

  useEffect(() => {
    const open = () => { void openSettings(); };
    window.addEventListener("gitintent:open-assistant-settings", open);
    return () => window.removeEventListener("gitintent:open-assistant-settings", open);
  }, []);

  async function saveSettings() {
    setSettingsBusy(true);
    setSettingsMessage(null);
    try {
      await saveProviderCredential(provider, apiKey.trim(), model.trim());
      setHasSavedKey(true);
      setApiKey("");
      setSettingsMessage("Assistant provider saved securely to your GitIntent account. It is shared across Local and GitHub modes.");
    } catch (reason) {
      setSettingsMessage(reason instanceof Error ? reason.message : "Could not save shared assistant settings.");
    } finally { setSettingsBusy(false); }
  }

  async function clearSettings() {
    setSettingsBusy(true);
    setSettingsMessage(null);
    try {
      await deleteProviderCredential(provider);
      setHasSavedKey(false);
      setApiKey("");
      setSettingsMessage("Saved provider credential deleted from your account.");
    } catch (reason) {
      setSettingsMessage(reason instanceof Error ? reason.message : "Could not delete the saved credential.");
    } finally { setSettingsBusy(false); }
  }

  async function approveEditPlan(plan: LocalFileEditPlan) {
    setBusy(true);
    try {
      const result = await executeLocalFileEditPlan(repository.path, token, plan.id);
      await onActionComplete(`Updated ${result.path}. The Local Agent verified the file write and the workspace repository state was refreshed.`);
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: `Updated ${result.path}. The file write was verified and the repository workspace has been refreshed. Review the resulting diff in Changes.` }]);
      onNavigate("changes");
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "The approved file edit failed or could not be verified.";
      await onActionComplete(message, "error");
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: message }]);
    } finally { setBusy(false); }
  }

  async function rejectEditPlan(plan: LocalFileEditPlan) {
    setBusy(true);
    try {
      await rejectLocalFileEditPlan(repository.path, token, plan.id);
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "File edit rejected. No files were changed." }]);
    } catch (reason) {
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: reason instanceof Error ? reason.message : "Could not reject the file edit." }]);
    } finally { setBusy(false); }
  }

  async function approvePlan(plan: GitOperationPlan) {
    setBusy(true);
    try {
      const result = await executeRepositoryOperation(repository.path, token, plan.id, true);
      await onActionComplete(result.summary);
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: result.summary + "\\n\\nThe Local Agent verified the resulting Git state, and the workspace has been refreshed." }]);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "The operation failed or could not be verified.";
      await onActionComplete(message, "error");
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: message }]);
    } finally { setBusy(false); }
  }

  async function rejectPlan(plan: GitOperationPlan) {
    setBusy(true);
    try {
      await rejectRepositoryOperationPlan(repository.path, token, plan.id);
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "Operation rejected. No repository changes were made." }]);
    } catch (reason) {
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: reason instanceof Error ? reason.message : "Could not reject the operation plan." }]);
    } finally { setBusy(false); }
  }

  async function send(text = input) {
    const request = text.trim();
    if (!request || busy) return;
    setInput("");
    setError(null);
    setMessages(current => [...current, { id: crypto.randomUUID(), role: "user", text: request }]);
    const requestedPath = request.match(/(?:^|[\s\x60])((?:[\w.-]+\/)*[\w.-]+\.(?:tsx?|jsx?|json|css|md|sql|html|yml|yaml|toml))(?=$|[\s\x60])/i)?.[1];
    const codeEditRequest = /\b(create|write|edit|modify|update|implement|fix|refactor)\b/i.test(request) && (Boolean(requestedPath) || /\b(file|code|component|function|class|page|endpoint|stylesheet|bug|feature)\b/i.test(request));
    if (codeEditRequest) {
      if (!requestedPath) {
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "I can prepare a code edit directly from chat. Include the exact repository-relative file path, for example: update apps/web/src/App.tsx to add form validation. I will inspect the file and show the proposed replacement before asking for approval." }]);
        return;
      }
      setBusy(true);
      try {
        const source = await fetchLocalFileForEdit(repository.path, token, requestedPath);
        const history = messages.filter(message => message.id !== "welcome").slice(-12).map(message => ({ role: message.role, content: message.text }));
        const generated = await askSharedFileEdit(request, { path: source.path, currentFileContent: source.content }, history);
        const plan = await createLocalFileEditProposalPlan(repository.path, token, source.path, generated.proposal.summary, generated.proposal.content, source.contentHash);
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "I inspected " + source.path + " and prepared a complete-file proposal using your shared assistant provider. Nothing has been written. Review the before-and-after content and approve or reject it below.", editPlan: plan }]);
      } catch (reason) {
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: reason instanceof Error ? reason.message : "Could not prepare the requested file edit." }]);
      } finally { setBusy(false); }
      return;
    }

    const operationRequest = request.toLowerCase();
    let requestedOperation: GitOperation | null = null;
    let operationDescription = "";
    const quoted = request.match(/["']([^"']{1,200})["']/)?.[1]?.trim();
    const stashSelector = request.match(/stash@\{\d+\}/i)?.[0] ?? "stash@{0}";
    const explicitBranch = request.match(/\b(?:branch\s+(?:named|called)|(?:create|new|switch|checkout|delete|remove)\s+(?:the\s+)?branch)\s+([A-Za-z0-9._/-]+)\b/i)?.[1];

    if (/\bunstage\b|\bremove from staging\b/i.test(request)) {
      requestedOperation = { type: "unstage-all" }; operationDescription = "unstage all staged changes";
    } else if (/\bcommit\b/i.test(request)) {
      if (!quoted) {
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "I need the exact commit message. Example: commit staged changes with message \"feat: add login validation\"." }]);
        return;
      }
      requestedOperation = { type: "commit", message: quoted }; operationDescription = "create a commit from staged changes";
    } else if (/\b(?:create|make|new)\b.*\bbranch\b/i.test(request)) {
      if (!explicitBranch) {
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "What should the new branch be called? Example: create branch feature/login-validation." }]);
        return;
      }
      const base = request.match(/\bfrom\s+([A-Za-z0-9._/-]+)\b/i)?.[1];
      requestedOperation = { type: "branch-create", name: explicitBranch, ...(base ? { base } : {}) };
      operationDescription = "create local branch " + explicitBranch;
    } else if (/\b(?:switch|checkout)\b/i.test(request)) {
      const target = explicitBranch ?? request.match(/\b(?:switch|checkout)(?:\s+to)?\s+(?:branch\s+)?([A-Za-z0-9._/-]+)\b/i)?.[1];
      if (!target) {
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "Which local branch should I switch to? Give me its exact name." }]);
        return;
      }
      requestedOperation = { type: "branch-switch", name: target }; operationDescription = "switch to local branch " + target;
    } else if (/\b(?:delete|remove)\b.*\bbranch\b/i.test(request)) {
      const target = explicitBranch ?? request.match(/\b(?:delete|remove)\s+(?:the\s+)?branch\s+([A-Za-z0-9._/-]+)\b/i)?.[1];
      if (!target) {
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "Which local branch should I delete? Give me its exact name." }]);
        return;
      }
      requestedOperation = { type: "branch-delete", name: target }; operationDescription = "delete local branch " + target;
    } else if (/\bstash\b.*\b(?:save|create|store)\b|\b(?:save|stash)\b.*\b(?:changes|work)\b/i.test(operationRequest)) {
      requestedOperation = { type: "stash-save", message: quoted ?? "Saved through GitIntent assistant" }; operationDescription = "save the current working tree to a stash";
    } else if (/\bstash\b.*\bpop\b/i.test(operationRequest)) {
      requestedOperation = { type: "stash-pop", selector: stashSelector }; operationDescription = "apply and remove " + stashSelector;
    } else if (/\bstash\b.*\bapply\b/i.test(operationRequest)) {
      requestedOperation = { type: "stash-apply", selector: stashSelector }; operationDescription = "apply " + stashSelector + " while retaining it";
    } else if (/\bstash\b.*\b(?:drop|delete|remove)\b/i.test(operationRequest)) {
      requestedOperation = { type: "stash-drop", selector: stashSelector }; operationDescription = "permanently drop " + stashSelector;
    } else if (/\bfetch\b/i.test(operationRequest)) {
      operationDescription = "fetch remote references";
    } else if (/\bpull\b/i.test(operationRequest)) {
      operationDescription = "pull the current branch from its remote";
    } else if (/\bpush\b/i.test(operationRequest)) {
      operationDescription = "push the current branch to its remote";
    } else if (/\b(?:add|create)\s+(?:a\s+)?remote\b/i.test(request)) {
      const match = request.match(/\bremote\s+([A-Za-z0-9._-]+)\s+(?:with\s+)?(?:url\s+)?["']?((?:https?:\/\/|(?:[A-Za-z0-9._-]+@)?[A-Za-z0-9.-]+:)\S+)["']?/i);
      if (!match) {
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "Provide a remote name and HTTPS/SSH URL. Example: add remote upstream https://github.com/owner/repo.git." }]);
        return;
      }
      requestedOperation = { type: "remote-add", remote: match[1], url: match[2] }; operationDescription = "add remote " + match[1];
    } else if (/\b(?:change|update|set)\b.*\bremote\b.*\burl\b/i.test(request)) {
      const match = request.match(/\b(?:change|update|set)\b.*\bremote\s+([A-Za-z0-9._-]+).*?\b(?:url\s+(?:to\s+)?)((?:https?:\/\/|(?:[A-Za-z0-9._-]+@)?[A-Za-z0-9.-]+:)\S+)/i);
      if (!match) {
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "Specify the remote name and new HTTPS/SSH URL. Example: update remote origin URL to https://github.com/owner/repo.git." }]);
        return;
      }
      requestedOperation = { type: "remote-set-url", remote: match[1], url: match[2] }; operationDescription = "update remote " + match[1];
    } else if (/\b(?:remove|delete)\b.*\bremote\b/i.test(request)) {
      const target = request.match(/\bremote\s+([A-Za-z0-9._-]+)\b/i)?.[1];
      if (!target) {
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "Which remote should I remove? Example: remove remote upstream." }]);
        return;
      }
      requestedOperation = { type: "remote-remove", remote: target }; operationDescription = "remove remote " + target;
    }

    if (requestedOperation || operationDescription.startsWith("fetch ") || operationDescription.startsWith("pull ") || operationDescription.startsWith("push ")) {
      setBusy(true);
      try {
        if (!requestedOperation) {
          const remotes = await fetchRepositoryRemotes(repository.path, token);
          const requestedRemote = request.match(/\b(?:from|to)\s+remote\s+([A-Za-z0-9._-]+)\b/i)?.[1];
          const remote = remotes.find(item => item.name === requestedRemote) ?? remotes.find(item => item.name === "origin") ?? remotes[0];
          if (!remote) throw new Error("No Git remote is configured. Add a remote before fetching, pulling, or pushing.");
          if (operationDescription.startsWith("fetch ")) requestedOperation = { type: "remote-fetch", remote: remote.name };
          else if (!repository.branch) throw new Error("The repository is in detached HEAD state. Switch to a branch before pulling or pushing.");
          else if (operationDescription.startsWith("pull ")) requestedOperation = { type: "remote-pull", remote: remote.name, branch: repository.branch };
          else requestedOperation = { type: "remote-push", remote: remote.name, branch: repository.branch };
        }
        const plan = await createRepositoryOperationPlan(repository.path, token, requestedOperation!);
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: "I prepared a plan to " + operationDescription + ". Review the target, risk, and warnings, then approve it here. Nothing has been executed yet.", plan }]);
      } catch (reason) {
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: reason instanceof Error ? reason.message : "Could not prepare the requested Git operation." }]);
      } finally { setBusy(false); }
      return;
    }

    if (/\b(stage|add)\b.*\b(all|everything|modified|changes|files)\b/i.test(request)) {
      setBusy(true);
      try {
        const files = repository.changes.filter(change => change.worktreeStatus !== " " && change.worktreeStatus !== "").slice(0, 20);
        const patches = await Promise.all(files.map(async change => {
          if (change.kind === "untracked") return { path: change.path, patch: "Untracked file: its contents will be staged as a new file." };
          try {
            const diff = await fetchRepositoryDiff(repository.path, token, "working", change.path);
            return { path: change.path, patch: diff.patch || "No working-tree patch returned." };
          } catch (reason) {
            return { path: change.path, patch: reason instanceof Error ? reason.message : "Could not load this file diff." };
          }
        }));
        const plan = await createRepositoryOperationPlan(repository.path, token, { type: "stage-all" });
        const review = patches.map(item => "FILE: " + item.path + "\n" + item.patch).join("\n\n");
        const text = "I inspected the unstaged working tree and prepared a stage-all plan for " + (repository.counts.unstaged + repository.counts.untracked) + " file(s).\n\nAffected files:\n" + (files.length ? files.map(file => "• " + file.path).join("\n") : "No unstaged or untracked files were found.") + (review ? "\n\nFile diffs:\n" + review : "") + (repository.changes.length > 20 ? "\n\nShowing the first 20 files." : "") + "\n\nNothing has been staged yet. Approve the plan below to continue.";
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text, plan }]);
      } catch (reason) {
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: reason instanceof Error ? reason.message : "Could not prepare the staging plan." }]);
      } finally { setBusy(false); }
      return;
    }
    if (/\b(unstaged|working tree|modified files|changes)\b/i.test(request) && /\b(show|list|inspect|open|what|which|any|have|there)\b/i.test(request)) {
      setBusy(true);
      try {
        const candidates = repository.changes.filter(change => change.worktreeStatus !== " " && change.worktreeStatus !== "");
        const files = candidates.slice(0, 20);
        const patches = await Promise.all(files.map(async change => {
          if (change.kind === "untracked") return { path: change.path, patch: "Untracked file: Git has no diff until the file is staged." };
          try { const diff = await fetchRepositoryDiff(repository.path, token, "working", change.path); return { path: change.path, patch: diff.patch || "No working-tree patch returned." }; }
          catch (reason) { return { path: change.path, patch: reason instanceof Error ? reason.message : "Could not load this file diff." }; }
        }));
        const summary = files.length ? patches.map(item => `FILE: ${item.path}\\n${item.patch}`).join("\\n\\n") : "No unstaged file changes were found.";
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: `Working tree: ${repository.counts.staged} staged, ${repository.counts.unstaged} unstaged, ${repository.counts.untracked} untracked.\\n\\n${summary}${candidates.length > 20 ? "\\n\\nShowing the first 20 changed files." : ""}` }]);
        onNavigate("changes");
      } catch (reason) {
        setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: reason instanceof Error ? reason.message : "Could not inspect the working tree." }]);
      } finally { setBusy(false); }
      return;
    }
    const countMatch = request.match(/\b(?:how many|count|number of)\b.*\b(unstaged|staged|untracked|changed|modified)\b|\b(unstaged|staged|untracked|changed|modified)\b.*\b(?:how many|count|number)\b/i);
    if (countMatch) {
      const category = (countMatch[1] ?? countMatch[2]).toLowerCase();
      const count = category === "unstaged" ? repository.counts.unstaged
        : category === "staged" ? repository.counts.staged
        : category === "untracked" ? repository.counts.untracked
        : repository.counts.total;
      const label = category === "changed" || category === "modified" ? "changed" : category;
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: `There are ${count} ${label} file(s) in the current local repository status. ${repository.counts.staged} staged, ${repository.counts.unstaged} unstaged, and ${repository.counts.untracked} untracked.` }]);
      setBusy(false);
      return;
    }
    setBusy(true);
    try {
      const history = messages.filter(message => message.id !== "welcome").slice(-12).map(message => ({ role: message.role, content: message.text }));
      const [branchesResult, commitsResult, stashesResult, remotesResult] = await Promise.allSettled([
        fetchRepositoryBranches(repository.path, token),
        fetchRepositoryCommits(repository.path, token, 12),
        fetchRepositoryStashes(repository.path, token),
        fetchRepositoryRemotes(repository.path, token)
      ]);
      const repositoryContext = {
        workspace: "local",
        repository: {
          name: repository.name,
          branch: repository.branch,
          head: repository.head,
          clean: repository.isClean,
          ahead: repository.ahead,
          behind: repository.behind
        },
        changes: {
          total: repository.counts.total,
          staged: repository.counts.staged,
          unstaged: repository.counts.unstaged,
          untracked: repository.counts.untracked,
          files: repository.changes.slice(0, 60).map(change => ({
            path: change.path,
            kind: change.kind,
            indexStatus: change.indexStatus,
            worktreeStatus: change.worktreeStatus
          }))
        },
        branches: branchesResult.status === "fulfilled"
          ? branchesResult.value.slice(0, 40).map(branch => ({
              name: branch.name,
              kind: branch.kind,
              current: branch.current,
              commit: branch.commit,
              upstream: branch.upstream,
              ahead: branch.ahead,
              behind: branch.behind
            }))
          : { unavailable: true },
        recentCommits: commitsResult.status === "fulfilled"
          ? commitsResult.value.slice(0, 12).map(commit => ({
              hash: commit.shortHash,
              subject: commit.subject,
              author: commit.author,
              authoredAt: commit.authoredAt,
              refs: commit.refs.slice(0, 5)
            }))
          : { unavailable: true },
        stashes: stashesResult.status === "fulfilled"
          ? stashesResult.value.slice(0, 20).map(stash => ({
              selector: stash.selector,
              message: stash.message,
              hash: stash.hash.slice(0, 12)
            }))
          : { unavailable: true },
        remotes: remotesResult.status === "fulfilled"
          ? remotesResult.value.slice(0, 10).map(remote => ({
              name: remote.name,
              url: remote.url
            }))
          : { unavailable: true }
      };
      const result = await askSharedAssistant(request, repositoryContext, history);
      const intent = result.intent ?? {
        kind: "information" as const,
        destination: "general" as const,
        confidence: 0,
        clarificationQuestion: null
      };
      const destinations: LocalDestination[] = ["overview", "changes", "branches", "history", "stashes", "remotes", "tags", "operations"];
      const canNavigate = (intent.kind === "navigation" || intent.kind === "information") && intent.confidence >= 0.55 && destinations.includes(intent.destination as LocalDestination);
      const followUp = intent.kind === "clarification" && intent.clarificationQuestion ? "\n\n" + intent.clarificationQuestion : "";
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: (result.answer ?? "I couldn't classify that request. Please rephrase it.") + followUp }]);
      if (canNavigate) onNavigate(intent.destination as LocalDestination);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "The Local Agent could not interpret that request.";
      setError(message);
      setMessages(current => [...current, { id: crypto.randomUUID(), role: "assistant", text: message }]);
    } finally { setBusy(false); }
  }

  const suggestions = [
    "How many unstaged changes do I have?",
    "Explain my working tree status",
    "Show my recent commits",
    "Review my local changes"
  ];

  return (
    <Surface className="flex min-h-[28rem] min-w-0 flex-col overflow-hidden xl:sticky xl:top-0 xl:h-full">
      <header className="flex items-center justify-between border-b border-line p-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent/10 text-accent"><Icon name="sparkles" size="sm" /></span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">Intent Assistant</h2>
            <p className="text-[10px] text-ink-muted">Local repository · {repository.name}</p>
          </div>
        </div>
        
      </header>

      {settingsOpen ? (
        <div className="grid gap-2 border-b border-line bg-canvas p-3">
          <p className="text-xs font-semibold">Assistant model</p>
          <select value={provider} onChange={event => { const next = event.target.value; setProvider(next); setModel(current => !current || current === provider ? (defaultModels[next] ?? "") : current); }} className="rounded-lg border border-line bg-surface px-2 py-2 text-xs">
            <option value="openai">OpenAI</option><option value="anthropic">Anthropic</option><option value="google">Google Gemini</option><option value="openrouter">OpenRouter</option><option value="groq">Groq</option><option value="together">Together AI</option><option value="mistral">Mistral</option><option value="deepseek">DeepSeek</option>
          </select>
          <input value={model} onChange={event => setModel(event.target.value)} placeholder={defaultModels[provider] ?? "Provider model ID"} maxLength={160} className="rounded-lg border border-line bg-surface px-3 py-2 text-xs" />
          <input type="password" autoComplete="off" value={apiKey} onChange={event => setApiKey(event.target.value)} placeholder={hasSavedKey ? "Saved key · enter a new key to replace" : "Provider API key"} maxLength={512} className="rounded-lg border border-line bg-surface px-3 py-2 text-xs" />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={settingsBusy || !model.trim() || !apiKey.trim()} loading={settingsBusy} onClick={() => void saveSettings()}>Save shared settings</Button>
            {hasSavedKey ? <Button size="sm" variant="outline" disabled={settingsBusy} onClick={() => void clearSettings()}>Delete saved key</Button> : null}
          </div>
          {settingsMessage ? <p role="status" className="text-[10px] text-ink-muted">{settingsMessage}</p> : null}
          <p className="text-[10px] leading-4 text-ink-muted">Provider credentials are encrypted server-side and shared by Local and GitHub assistants. The browser never receives the saved key.</p>
        </div>
      ) : null}

      <div className="flex-1 space-y-3 overflow-y-auto p-3" aria-live="polite">
        {messages.map(message => (
          <div key={message.id} className={message.role === "user" ? "ml-5 rounded-xl bg-accent/10 p-3" : "mr-2 rounded-xl border border-line bg-canvas p-3"}>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">{message.role === "user" ? "You" : "GitIntent"}</p>
            <p className="whitespace-pre-wrap text-xs leading-5 text-ink-secondary">{message.text}</p>
            {message.editPlan ? <div className="mt-3 rounded-lg border border-line bg-surface p-3"><p className="text-xs font-semibold">{message.editPlan.path}</p><p className="mt-1 text-xs text-ink-secondary">{message.editPlan.summary}</p><p className="mt-2 text-[10px] font-semibold uppercase text-ink-muted">Original file</p><pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md bg-canvas p-2 text-[10px] leading-4 text-ink-secondary">{message.editPlan.currentContent}</pre><p className="mt-2 text-[10px] font-semibold uppercase text-ink-muted">Proposed complete file</p><pre className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-md bg-canvas p-2 text-[10px] leading-4 text-ink-secondary">{message.editPlan.proposedContent}</pre><p className="mt-2 text-[10px] text-ink-muted">Original content is preserved until approval. Plan expires {new Date(message.editPlan.expiresAt).toLocaleTimeString()}.</p><div className="mt-3 flex gap-2"><Button size="sm" disabled={busy} onClick={() => void approveEditPlan(message.editPlan!)}>Approve edit</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => void rejectEditPlan(message.editPlan!)}>Reject</Button></div></div> : null}{message.plan ? <div className="mt-3 rounded-lg border border-line bg-surface p-3"><p className="text-xs font-semibold">{message.plan.summary}</p><p className="mt-1 text-[10px] text-ink-muted">Risk: {message.plan.risk} · Expires {new Date(message.plan.expiresAt).toLocaleTimeString()}</p>{message.plan.warnings.map(warning => <p key={warning} className="mt-1 text-[10px] text-warning">{warning}</p>)}<div className="mt-3 flex gap-2"><Button size="sm" disabled={busy} onClick={() => void approvePlan(message.plan!)}>Approve</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => void rejectPlan(message.plan!)}>Reject</Button></div></div> : null}
          </div>
        ))}
        {busy ? <p className="text-xs text-ink-muted">Understanding your request…</p> : null}
        {messages.length === 1 ? <div className="grid gap-2 pt-2">{suggestions.map(suggestion => <button key={suggestion} onClick={() => void send(suggestion)} className="rounded-lg border border-line px-3 py-2 text-left text-[11px] text-ink-secondary hover:bg-surface-hover">{suggestion}</button>)}</div> : null}
      </div>

      {error ? <p role="alert" className="px-3 pb-2 text-xs text-danger">{error}</p> : null}
      <form className="border-t border-line p-3" onSubmit={event => { event.preventDefault(); void send(); }}>
        <textarea value={input} onChange={event => setInput(event.target.value)} rows={3} maxLength={4000} placeholder="Tell GitIntent what you want to do…" className="w-full resize-y rounded-lg border border-line bg-canvas px-3 py-2 text-xs outline-none focus:border-accent" />
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-[10px] text-ink-muted"><Badge tone="success">Local context</Badge> Changes require approval</span>
          <Button size="sm" type="submit" disabled={busy || !input.trim()} loading={busy}><Icon name="send" size="sm" /> Send</Button>
        </div>
      </form>
    </Surface>
  );
}
