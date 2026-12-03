import { useState } from "react";
import type { ConnectedRepository } from "../auth/connected-repositories";
import { Badge, Button, Surface } from "../../components/ui";
import { getCloudFile } from "./github-cloud-workspace";
import { generateCloudFileEdit, type CloudOperationPlan } from "./cloud-operations";
import { createGitOperationRouter } from "./operation-router";

export function CloudOperationComposer({ repository, branch, onCompleted }: {
  repository: ConnectedRepository; branch: string; onCompleted: () => void;
}) {
  const [path, setPath] = useState("");
  const [summary, setSummary] = useState("");
  const [commitMessage, setCommitMessage] = useState("");
  const [content, setContent] = useState("");
  const [editRequest, setEditRequest] = useState("");
  const [provider, setProvider] = useState("openai");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("gpt-4o-mini");
  const [original, setOriginal] = useState("");
  const [expectedSha, setExpectedSha] = useState<string | null>(null);
  const [plan, setPlan] = useState<CloudOperationPlan | null>(null);
  const operationRouter = createGitOperationRouter({});

  function cloudRequest() {
    return { target: "github-cloud" as const, operation: {
      type: "cloud-file-commit" as const, repositoryId: repository.github_repository_id, branch,
      summary: summary.trim(), commitMessage: commitMessage.trim(),
      files: [{ path: path.trim(), content, expectedSha }]
    } };
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadFile() {
    if (!path.trim()) return;
    setBusy(true); setError(null); setNotice(null); setPlan(null);
    try {
      const result = await getCloudFile(repository.github_repository_id, branch, path.trim());
      setOriginal(result.file.content);
      setContent(result.file.content);
      setExpectedSha(result.file.sha);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load the file.");
    } finally { setBusy(false); }
  }
  async function generate() {
    if (!path.trim() || !editRequest.trim() || !apiKey.trim() || !model.trim()) return;
    setBusy(true); setError(null); setNotice(null); setPlan(null);
    try {
      const result = await generateCloudFileEdit({ repositoryId: repository.github_repository_id, branch, path: path.trim(), request: editRequest.trim(), provider, apiKey, model });
      setOriginal(result.proposal.original); setContent(result.proposal.content); setExpectedSha(result.proposal.expectedSha); setSummary(result.proposal.summary);
      if (!commitMessage.trim()) setCommitMessage("feat: " + result.proposal.summary.slice(0, 160));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The model could not generate a file edit."); }
    finally { setBusy(false); }
  }
  async function prepare() {
    if (!path.trim() || !summary.trim() || !commitMessage.trim() || content === original || expectedSha === null) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const result = await operationRouter.createPlan(cloudRequest());
      if (!("plan" in result)) throw new Error("The cloud operation router returned an invalid plan.");
      setPlan(result.plan);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not prepare the cloud operation.");
    } finally { setBusy(false); }
  }
  async function reject() {
    if (!plan) return;
    setBusy(true); setError(null);
    try { await operationRouter.rejectPlan(cloudRequest(), plan.id); setPlan(null); setNotice("Plan rejected. No repository changes were made."); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not reject the plan."); }
    finally { setBusy(false); }
  }
  async function approve() {
    if (!plan) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const result = await operationRouter.executePlan(cloudRequest(), plan.id, true);
      if (!("commit" in result) || !result.commit?.sha || !result.commit.branch || !result.commit.url) {
        throw new Error("The operation completed without a verified commit response. Refresh the repository before retrying.");
      }
      setNotice(`Commit ${result.commit.sha.slice(0, 7)} created on ${result.commit.branch}. ${result.commit.url}`);
      setPlan(null); setOriginal(""); setContent(""); setExpectedSha(null); setPath(""); setSummary(""); setCommitMessage("");
      onCompleted();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The commit could not be completed.");
      setPlan(null);
    } finally { setBusy(false); }
  }
  return <Surface className="p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-base font-semibold">Prepare a cloud commit</h2><p className="mt-1 text-xs text-ink-muted">Edit one existing text file on <span className="font-mono">{branch}</span>, review the diff, then explicitly approve.</p></div>
      <Badge tone="warning">Approval required</Badge>
    </div>
    <div className="mt-4 grid gap-3">
      <div><label htmlFor="cloud-edit-path" className="mb-1 block text-xs font-medium text-ink-secondary">Repository file path</label><div className="flex gap-2"><input id="cloud-edit-path" value={path} onChange={event => { setPath(event.target.value); setExpectedSha(null); }} placeholder="src/example.ts" className="min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3 py-2 text-sm"/><Button size="sm" variant="secondary" disabled={busy || !path.trim()} onClick={() => void loadFile()}>Load file</Button></div></div>
      {expectedSha ? <p className="text-[11px] text-ink-muted">Loaded at blob <span className="font-mono">{expectedSha.slice(0, 7)}</span>. The server will reject the plan if this file or branch changes.</p> : null}
      <div className="rounded-lg border border-line bg-canvas p-3">
        <p className="text-xs font-semibold">Generate the proposed edit with your model</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <select aria-label="Edit model provider" value={provider} onChange={event => setProvider(event.target.value)} className="rounded-lg border border-line bg-surface px-2 py-2 text-xs"><option value="openai">OpenAI</option><option value="anthropic">Anthropic</option><option value="google">Google Gemini</option><option value="openrouter">OpenRouter</option><option value="groq">Groq</option><option value="together">Together AI</option><option value="mistral">Mistral</option><option value="deepseek">DeepSeek</option></select>
          <input aria-label="Edit model ID" value={model} onChange={event => setModel(event.target.value)} placeholder="Model ID" className="rounded-lg border border-line bg-surface px-2 py-2 text-xs"/>
          <input aria-label="Model API key" type="password" autoComplete="off" value={apiKey} onChange={event => setApiKey(event.target.value)} placeholder="Your API key (memory only)" className="rounded-lg border border-line bg-surface px-2 py-2 text-xs"/>
        </div>
        <textarea aria-label="Describe the code change" value={editRequest} onChange={event => setEditRequest(event.target.value)} rows={2} maxLength={3000} placeholder="Describe exactly what you want changed in this file…" className="mt-2 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm"/>
        <Button size="sm" variant="secondary" className="w-full" disabled={busy || !expectedSha || !editRequest.trim() || !apiKey.trim() || !model.trim()} loading={busy && !plan} onClick={() => void generate()}>Generate proposed edit</Button>
        <p className="mt-2 text-[10px] leading-4 text-ink-muted">The key is sent to GitIntent over HTTPS for this request only. It is not stored in chat history or the operation plan. Generated code is untrusted until you review it.</p>
      </div>
      <div><label htmlFor="cloud-edit-summary" className="mb-1 block text-xs font-medium text-ink-secondary">Change summary</label><input id="cloud-edit-summary" value={summary} onChange={event => setSummary(event.target.value)} maxLength={500} placeholder="Describe the intended change" className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm"/></div>
      <div><label htmlFor="cloud-edit-content" className="mb-1 block text-xs font-medium text-ink-secondary">Proposed complete file content</label><textarea id="cloud-edit-content" value={content} onChange={event => setContent(event.target.value)} disabled={!expectedSha} rows={12} spellCheck={false} className="w-full resize-y rounded-lg border border-line bg-canvas px-3 py-3 font-mono text-xs leading-5 disabled:opacity-50"/></div>
      <div><label htmlFor="cloud-commit-message" className="mb-1 block text-xs font-medium text-ink-secondary">Commit message</label><input id="cloud-commit-message" value={commitMessage} onChange={event => setCommitMessage(event.target.value)} maxLength={200} placeholder="feat: describe the change" className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm"/></div>
      <Button className="w-full" disabled={busy || !expectedSha || content === original || !summary.trim() || !commitMessage.trim()} loading={busy && !plan} onClick={() => void prepare()}>Prepare reviewable commit</Button>
    </div>
    {error ? <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm text-danger">{error}</p> : null}
    {notice ? <p role="status" className="mt-3 break-words rounded-lg border border-success/30 bg-success/5 p-3 text-sm text-success">{notice}</p> : null}
    {plan ? <div className="mt-4 rounded-xl border border-accent/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">{plan.summary}</h3><Badge tone="warning">Awaiting approval</Badge></div>
      <p className="mt-1 text-xs text-ink-muted">Branch {plan.branch} · base {plan.baseCommitSha.slice(0, 7)} · expires {new Date(plan.expiresAt).toLocaleTimeString()}</p>
      {plan.files.map(file => <div key={file.path} className="mt-3"><p className="mb-2 font-mono text-xs">{file.path}</p><div className="grid gap-2 lg:grid-cols-2"><div><p className="mb-1 text-[10px] font-semibold text-danger">CURRENT</p><pre className="max-h-64 overflow-auto rounded-lg bg-danger/5 p-3 text-[10px] leading-4">{original}</pre></div><div><p className="mb-1 text-[10px] font-semibold text-success">PROPOSED</p><pre className="max-h-64 overflow-auto rounded-lg bg-success/5 p-3 text-[10px] leading-4">{file.content}</pre></div></div></div>)}
      <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" disabled={busy} loading={busy} onClick={() => void approve()}>Approve and create commit</Button><Button size="sm" variant="secondary" disabled={busy} onClick={() => void reject()}>Reject</Button></div>
      <p className="mt-2 text-[10px] text-ink-muted">Approval creates a new commit on the selected branch. It does not merge or force-push.</p>
    </div> : null}
  </Surface>;
}
