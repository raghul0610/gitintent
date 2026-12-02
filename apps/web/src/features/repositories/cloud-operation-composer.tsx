import { useState } from "react";
import type { ConnectedRepository } from "../auth/connected-repositories";
import { Badge, Button, Surface } from "../../components/ui";
import { getCloudFile } from "./github-cloud-workspace";
import { approveCloudOperation, createCloudOperationPlan, rejectCloudOperation, type CloudOperationPlan } from "./cloud-operations";

export function CloudOperationComposer({ repository, branch, onCompleted }: {
  repository: ConnectedRepository; branch: string; onCompleted: () => void;
}) {
  const [path, setPath] = useState("");
  const [summary, setSummary] = useState("");
  const [commitMessage, setCommitMessage] = useState("");
  const [content, setContent] = useState("");
  const [original, setOriginal] = useState("");
  const [expectedSha, setExpectedSha] = useState<string | null>(null);
  const [plan, setPlan] = useState<CloudOperationPlan | null>(null);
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
  async function prepare() {
    if (!path.trim() || !summary.trim() || !commitMessage.trim() || content === original || expectedSha === null) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const result = await createCloudOperationPlan({
        repositoryId: repository.github_repository_id, branch, summary: summary.trim(),
        commitMessage: commitMessage.trim(),
        files: [{ path: path.trim(), content, expectedSha }]
      });
      setPlan(result.plan);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not prepare the cloud operation.");
    } finally { setBusy(false); }
  }
  async function reject() {\n    if (!plan) return;\n    setBusy(true); setError(null);\n    try { await rejectCloudOperation(plan.id); setPlan(null); setNotice("Plan rejected. No repository changes were made."); }\n    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not reject the plan."); }\n    finally { setBusy(false); }\n  }\n  async function approve() {
    if (!plan) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const result = await approveCloudOperation(plan.id);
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
      <div><label htmlFor="cloud-edit-summary" className="mb-1 block text-xs font-medium text-ink-secondary">Change summary</label><input id="cloud-edit-summary" value={summary} onChange={event => setSummary(event.target.value)} maxLength={500} placeholder="Describe the intended change" className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm"/></div>
      <div><label htmlFor="cloud-edit-content" className="mb-1 block text-xs font-medium text-ink-secondary">Proposed complete file content</label><textarea id="cloud-edit-content" value={content} onChange={event => setContent(event.target.value)} disabled={!expectedSha} rows={12} spellCheck={false} className="w-full resize-y rounded-lg border border-line bg-canvas px-3 py-3 font-mono text-xs leading-5 disabled:opacity-50"/></div>
      <div><label htmlFor="cloud-commit-message" className="mb-1 block text-xs font-medium text-ink-secondary">Commit message</label><input id="cloud-commit-message" value={commitMessage} onChange={event => setCommitMessage(event.target.value)} maxLength={200} placeholder="feat: describe the change" className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm"/></div>
      <Button block disabled={busy || !expectedSha || content === original || !summary.trim() || !commitMessage.trim()} loading={busy && !plan} onClick={() => void prepare()}>Prepare reviewable commit</Button>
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
