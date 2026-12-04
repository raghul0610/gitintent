import { useState } from "react";
import { Badge, Button, Surface } from "../../components/ui";
import { createLocalFileEditPlan, executeLocalFileEditPlan, rejectLocalFileEditPlan } from "./local-agent-client";
import type { LocalFileEditPlan } from "@gitintent/shared-contracts";

export function LocalFileEditComposer({ repositoryPath, token, onCompleted }: {
  repositoryPath: string;
  token: string;
  onCompleted: () => void;
}) {
  const [filePath, setFilePath] = useState("");
  const [request, setRequest] = useState("");
  const [plan, setPlan] = useState<LocalFileEditPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function generate() {
    if (!filePath.trim() || !request.trim() || busy) return;
    setBusy(true); setError(null); setNotice(null); setPlan(null);
    try {
      setPlan(await createLocalFileEditPlan(repositoryPath, token, filePath.trim(), request.trim()));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not generate the proposed edit.");
    } finally { setBusy(false); }
  }

  async function reject() {
    if (!plan || busy) return;
    setBusy(true); setError(null);
    try {
      await rejectLocalFileEditPlan(repositoryPath, token, plan.id);
      setPlan(null);
      setNotice("Proposal rejected. No file was changed.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not reject this proposal.");
    } finally { setBusy(false); }
  }

  async function approve() {
    if (!plan || busy) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const result = await executeLocalFileEditPlan(repositoryPath, token, plan.id);
      setNotice("Updated " + result.path + " and verified the written content.");
      setPlan(null); setFilePath(""); setRequest("");
      onCompleted();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The approved edit could not be applied.");
      setPlan(null);
    } finally { setBusy(false); }
  }

  return (
    <Surface className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="text-sm font-semibold">AI code edits</h2><p className="mt-1 text-[11px] text-ink-muted">Generate a proposal for one existing text file in this repository.</p><p className="mt-2 text-[10px] leading-4 text-ink-muted">The selected file content is sent to your configured AI provider. Credential files such as .env, private keys, and certificates are blocked.</p></div>
        <Badge tone="warning">Review before applying</Badge>
      </div>
      <div className="mt-3 grid gap-2">
        <label className="grid gap-1 text-[11px] font-medium text-ink-secondary">
          Repository-relative file path
          <input value={filePath} onChange={event => setFilePath(event.target.value)} maxLength={1024} placeholder="src/components/example.tsx" disabled={busy || Boolean(plan)} className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-xs"/>
        </label>
        <label className="grid gap-1 text-[11px] font-medium text-ink-secondary">
          Describe the change
          <textarea value={request} onChange={event => setRequest(event.target.value)} maxLength={3000} rows={3} placeholder="Explain what should change and what behavior must remain..." disabled={busy || Boolean(plan)} className="w-full resize-y rounded-lg border border-line bg-canvas px-3 py-2 text-xs"/>
        </label>
        <Button size="sm" className="w-full" disabled={busy || Boolean(plan) || !filePath.trim() || !request.trim()} loading={busy} onClick={() => void generate()}>Generate proposal</Button>
      </div>
      {error ? <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger/5 p-2 text-xs text-danger">{error}</p> : null}
      {notice ? <p role="status" className="mt-3 rounded-lg border border-success/30 bg-success/5 p-2 text-xs text-success">{notice}</p> : null}
      {plan ? <div className="mt-4 border-t border-line pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-xs font-semibold">{plan.summary}</h3><Badge tone="warning">Awaiting approval</Badge></div>
        <p className="mt-1 break-all font-mono text-[10px] text-ink-muted">{plan.path} · expires {new Date(plan.expiresAt).toLocaleTimeString()}</p>
        <div className="mt-3 grid gap-2">
          <div><p className="mb-1 text-[10px] font-semibold text-danger">CURRENT FILE</p><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-danger/5 p-2 text-[10px] leading-4">{plan.currentContent}</pre></div>
          <div><p className="mb-1 text-[10px] font-semibold text-success">PROPOSED FILE</p><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-success/5 p-2 text-[10px] leading-4">{plan.proposedContent}</pre></div>
        </div>
        <p className="mt-2 text-[10px] text-ink-muted">The Local Agent rechecks the original file before writing. If it changed after proposal generation, approval is rejected. Only this file is modified.</p>
        <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" disabled={busy} loading={busy} onClick={() => void approve()}>Approve and apply</Button><Button size="sm" variant="secondary" disabled={busy} onClick={() => void reject()}>Reject</Button></div>
      </div> : null}
    </Surface>
  );
}
