import { useEffect, useState } from "react";
import type { GitBranch, GitOperation, GitOperationPlan, GitStash } from "@gitintent/shared-contracts";
import { Badge, Button, Icon, Surface } from "../../components/ui";
import {
  createRepositoryOperationPlan,
  executeRepositoryOperation,
  fetchRepositoryBranches,
  fetchRepositoryStashes
} from "./local-agent-client";

interface OperationsViewProps {
  path: string;
  token: string;
  onRefresh: () => void;
}

export function OperationsView({ path, token, onRefresh }: OperationsViewProps) {
  const [branches, setBranches] = useState<GitBranch[]>([]);
  const [stashes, setStashes] = useState<GitStash[]>([]);
  const [branchName, setBranchName] = useState("");
  const [baseBranch, setBaseBranch] = useState("");
  const [selectedBranch, setSelectedBranch] = useState("");
  const [stashMessage, setStashMessage] = useState("");
  const [selectedStash, setSelectedStash] = useState("");
  const [commitMessage, setCommitMessage] = useState("");
  const [plan, setPlan] = useState<GitOperationPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function refreshLists() {
    const [nextBranches, nextStashes] = await Promise.all([
      fetchRepositoryBranches(path, token),
      fetchRepositoryStashes(path, token)
    ]);
    setBranches(nextBranches.filter((branch) => branch.kind === "local"));
    setStashes(nextStashes);
    setSelectedBranch((current) => current && nextBranches.some((branch) => branch.kind === "local" && branch.name === current)
      ? current
      : nextBranches.find((branch) => branch.kind === "local" && !branch.current)?.name ?? "");
    setSelectedStash((current) => current && nextStashes.some((stash) => stash.selector === current)
      ? current
      : nextStashes[0]?.selector ?? "");
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetchRepositoryBranches(path, token), fetchRepositoryStashes(path, token)])
      .then(([nextBranches, nextStashes]) => {
        if (!active) return;
        const localBranches = nextBranches.filter((branch) => branch.kind === "local");
        setBranches(localBranches);
        setStashes(nextStashes);
        setSelectedBranch(localBranches.find((branch) => !branch.current)?.name ?? "");
        setSelectedStash(nextStashes[0]?.selector ?? "");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load branch and stash data.");
      });
    return () => { active = false; };
  }, [path, token]);

  async function requestPlan(operation: GitOperation) {
    setBusy(true);
    setError(null);
    setNotice(null);
    setPlan(null);
    try {
      setPlan(await createRepositoryOperationPlan(path, token, operation));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not prepare the Git operation.");
    } finally {
      setBusy(false);
    }
  }

  async function approvePlan() {
    if (!plan) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await executeRepositoryOperation(path, token, plan.id, true);
      setNotice(result.summary);
      setPlan(null);
      onRefresh();
      await refreshLists();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The Git operation failed.");
      setPlan(null);
      onRefresh();
      await refreshLists().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  const riskTone = plan?.risk === "high" ? "danger" : plan?.risk === "medium" ? "warning" : "success";

  return (
    <div className="grid min-w-0 gap-4">
      <Surface className="p-4 sm:p-5">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Core Git operations</h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-ink-muted">
              Every operation starts with a server-validated preview. Nothing changes until you approve that exact plan.
            </p>
          </div>
          <Badge tone="success">Approval required</Badge>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-line p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">Changes and commits</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void requestPlan({ type: "stage-all" })}>
                <Icon name="plus" size="sm" /> Stage all
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void requestPlan({ type: "unstage-all" })}>
                <Icon name="minus" size="sm" /> Unstage all
              </Button>
            </div>
            <label htmlFor="gitintent-commit-message" className="mt-4 block text-xs font-medium text-ink-secondary">Commit message</label>
            <textarea
              id="gitintent-commit-message"
              rows={3}
              value={commitMessage}
              onChange={(event) => setCommitMessage(event.target.value)}
              maxLength={5000}
              placeholder="Describe the staged changes"
              className="mt-2 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent"
            />
            <Button className="mt-2" size="sm" disabled={busy || !commitMessage.trim()} onClick={() => void requestPlan({ type: "commit", message: commitMessage })}>
              <Icon name="commit" size="sm" /> Prepare commit
            </Button>
          </section>

          <section className="rounded-xl border border-line p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">Branches</h3>
            <label htmlFor="gitintent-branch-name" className="mt-3 block text-xs font-medium text-ink-secondary">New branch name</label>
            <input
              id="gitintent-branch-name"
              value={branchName}
              onChange={(event) => setBranchName(event.target.value)}
              maxLength={240}
              placeholder="feature/my-change"
              className="mt-2 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent"
            />
            <label htmlFor="gitintent-base-branch" className="mt-3 block text-xs font-medium text-ink-secondary">Base branch or commit (optional)</label>
            <input
              id="gitintent-base-branch"
              value={baseBranch}
              onChange={(event) => setBaseBranch(event.target.value)}
              maxLength={240}
              placeholder="Defaults to current HEAD"
              className="mt-2 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent"
            />
            <Button className="mt-2" size="sm" disabled={busy || !branchName.trim()} onClick={() => void requestPlan({ type: "branch-create", name: branchName, ...(baseBranch.trim() ? { base: baseBranch } : {}) })}>
              <Icon name="branch" size="sm" /> Prepare branch
            </Button>

            <label htmlFor="gitintent-existing-branch" className="mt-5 block text-xs font-medium text-ink-secondary">Existing local branch</label>
            <select
              id="gitintent-existing-branch"
              value={selectedBranch}
              onChange={(event) => setSelectedBranch(event.target.value)}
              className="mt-2 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="">Select a branch</option>
              {branches.map((branch) => <option key={branch.name} value={branch.name}>{branch.name}{branch.current ? " (current)" : ""}</option>)}
            </select>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={busy || !selectedBranch} onClick={() => void requestPlan({ type: "branch-switch", name: selectedBranch })}>Switch</Button>
              <Button size="sm" variant="outline" variant="danger" disabled={busy || !selectedBranch} onClick={() => void requestPlan({ type: "branch-delete", name: selectedBranch })}>Delete</Button>
            </div>
          </section>

          <section className="rounded-xl border border-line p-4 lg:col-span-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">Stashes</h3>
            <label htmlFor="gitintent-stash-message" className="mt-3 block text-xs font-medium text-ink-secondary">New stash message</label>
            <div className="mt-2 flex flex-wrap gap-2">
              <input
                id="gitintent-stash-message"
                value={stashMessage}
                onChange={(event) => setStashMessage(event.target.value)}
                maxLength={500}
                placeholder="GitIntent stash"
                className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent"
              />
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void requestPlan({ type: "stash-save", message: stashMessage })}>Prepare stash</Button>
            </div>
            <label htmlFor="gitintent-stash-entry" className="mt-4 block text-xs font-medium text-ink-secondary">Existing stash</label>
            <select
              id="gitintent-stash-entry"
              value={selectedStash}
              onChange={(event) => setSelectedStash(event.target.value)}
              className="mt-2 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="">Select a stash</option>
              {stashes.map((stash) => <option key={stash.hash} value={stash.selector}>{stash.selector} · {stash.message}</option>)}
            </select>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={busy || !selectedStash} onClick={() => void requestPlan({ type: "stash-apply", selector: selectedStash })}>Apply</Button>
              <Button size="sm" variant="outline" disabled={busy || !selectedStash} onClick={() => void requestPlan({ type: "stash-pop", selector: selectedStash })}>Pop</Button>
              <Button size="sm" variant="outline" variant="danger" disabled={busy || !selectedStash} onClick={() => void requestPlan({ type: "stash-drop", selector: selectedStash })}>Drop</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void refreshLists().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not refresh Git data."))}>Refresh lists</Button>
            </div>
          </section>
        </div>
      </Surface>

      {error ? <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm text-danger">{error}</p> : null}
      {notice ? <p role="status" className="rounded-lg border border-success/30 bg-success/5 p-3 text-sm text-success">{notice}</p> : null}

      {plan ? (
        <Surface className="border border-accent/30 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted">Execution plan preview</p>
              <h3 className="mt-1 text-sm font-semibold">{plan.summary}</h3>
            </div>
            <Badge tone={riskTone}>{plan.risk} risk</Badge>
          </div>
          {plan.warnings.length ? (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-xs leading-5 text-ink-secondary">
              {plan.warnings.map((warning) => <li key={warning}>{warning}</li>)}
            </ul>
          ) : null}
          <p className="mt-3 text-[11px] text-ink-muted">This plan expires at {new Date(plan.expiresAt).toLocaleTimeString()}. Any repository change invalidates it.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" disabled={busy} loading={busy} onClick={() => void approvePlan()}>
              <Icon name="check" size="sm" /> Approve and execute
            </Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => setPlan(null)}>Reject plan</Button>
          </div>
        </Surface>
      ) : null}
    </div>
  );
}
