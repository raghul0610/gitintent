import { useEffect, useState } from "react";
import type { GitBranch, GitOperation, GitOperationPlan, GitRemote, GitStash } from "@gitintent/shared-contracts";
import { Badge, Button, Icon, Surface } from "../../components/ui";
import {
  createRepositoryOperationPlan,
  executeRepositoryOperation,
  fetchRepositoryBranches,
  fetchRepositoryStashes,
  fetchRepositoryRemotes,
  rejectRepositoryOperationPlan
} from "./local-agent-client";
import { createGitOperationRouter } from "./operation-router";

interface OperationsViewProps {
  path: string;
  token: string;
  onRefresh: () => void;
}

export function OperationsView({ path, token, onRefresh }: OperationsViewProps) {
  const [branches, setBranches] = useState<GitBranch[]>([]);
  const [stashes, setStashes] = useState<GitStash[]>([]);
  const [remotes, setRemotes] = useState<GitRemote[]>([]);
  const [remoteName, setRemoteName] = useState("origin");
  const [syncBranch, setSyncBranch] = useState("");
  const [newRemoteName, setNewRemoteName] = useState("origin");
  const [remoteUrl, setRemoteUrl] = useState("");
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
  const operationRouter = createGitOperationRouter({
    "local-agent": {
      createPlan: operation => createRepositoryOperationPlan(path, token, operation),
      executePlan: (planId, approved) => executeRepositoryOperation(path, token, planId, approved),
      rejectPlan: planId => rejectRepositoryOperationPlan(path, token, planId)
    }
  });

  async function refreshLists() {
    const [nextBranches, nextStashes, nextRemotes] = await Promise.all([
      fetchRepositoryBranches(path, token),
      fetchRepositoryStashes(path, token),
      fetchRepositoryRemotes(path, token)
    ]);
    setBranches(nextBranches.filter((branch) => branch.kind === "local"));
    setStashes(nextStashes);
    setRemotes(nextRemotes);
    setRemoteName(current => current && nextRemotes.some(remote => remote.name === current) ? current : nextRemotes[0]?.name ?? "");
    setSyncBranch(current => current && nextBranches.some(branch => branch.kind === "local" && branch.name === current) ? current : nextBranches.find(branch => branch.kind === "local" && branch.current)?.name ?? "");
    setSelectedBranch((current) => current && nextBranches.some((branch) => branch.kind === "local" && branch.name === current)
      ? current
      : nextBranches.find((branch) => branch.kind === "local" && !branch.current)?.name ?? "");
    setSelectedStash((current) => current && nextStashes.some((stash) => stash.selector === current)
      ? current
      : nextStashes[0]?.selector ?? "");
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetchRepositoryBranches(path, token), fetchRepositoryStashes(path, token), fetchRepositoryRemotes(path, token)])
      .then(([nextBranches, nextStashes, nextRemotes]) => {
        if (!active) return;
        const localBranches = nextBranches.filter((branch) => branch.kind === "local");
        setBranches(localBranches);
        setStashes(nextStashes);
        setRemotes(nextRemotes);
        setRemoteName(nextRemotes[0]?.name ?? "");
        setSyncBranch(localBranches.find(branch => branch.current)?.name ?? "");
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
      setPlan(await operationRouter.createPlan({ target: "local-agent", operation }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not prepare the Git operation.");
    } finally {
      setBusy(false);
    }
  }

  async function rejectPlan() {
    if (!plan) return;
    setBusy(true);
    setError(null);
    try {
      await operationRouter.rejectPlan({ target: "local-agent", operation: plan.operation }, plan.id);
      setPlan(null);
      setNotice("Operation plan rejected. No repository changes were made.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not reject the operation plan.");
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
      const result = await operationRouter.executePlan({ target: "local-agent", operation: plan.operation }, plan.id, true);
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

  const operationGroups = [
    {
      title: "Working tree and commits",
      items: [
        ["Stage changes", "Add selected or all file changes to the index.", "Available"],
        ["Unstage changes", "Remove changes from the index without discarding file edits.", "Available"],
        ["Commit", "Create a commit from staged changes.", "Available"],
        ["Amend commit", "Replace the latest commit with updated content or message.", "Planned"],
        ["Cherry-pick", "Apply a commit from another branch onto the current branch.", "Planned"],
        ["Revert commit", "Create a new commit that reverses an earlier commit.", "Planned"],
        ["Reset", "Move HEAD and optionally update the index or working tree.", "Planned"],
        ["Restore files", "Discard or restore selected file changes.", "Planned"]
      ]
    },
    {
      title: "Branches and integration",
      items: [
        ["Create branch", "Create a local branch from HEAD or a selected base.", "Available"],
        ["Switch branch", "Check out an existing local branch.", "Available"],
        ["Delete branch", "Safely delete a merged local branch.", "Available"],
        ["Merge", "Integrate another branch into the current branch.", "Planned"],
        ["Rebase", "Replay commits onto another base branch.", "Planned"],
        ["Resolve conflicts", "Inspect and resolve merge or rebase conflicts.", "Planned"],
        ["Create worktree", "Create another working directory linked to this repository.", "Planned"]
      ]
    },
    {
      title: "Stashes and tags",
      items: [
        ["Save stash", "Save tracked and untracked working-tree changes.", "Available"],
        ["Apply stash", "Apply a stash while retaining the stash entry.", "Available"],
        ["Pop stash", "Apply a stash and remove it when successful.", "Available"],
        ["Drop stash", "Permanently remove a selected stash entry.", "Available"],
        ["Create tag", "Create a lightweight or annotated Git tag.", "Planned"],
        ["Delete tag", "Delete a local tag reference.", "Planned"],
        ["Push tag", "Publish a tag to a configured remote.", "Planned"]
      ]
    },
    {
      title: "Remote and synchronization",
      items: [
        ["Add / edit / remove remote", "Manage remote repository references.", "Planned"],
        ["Fetch", "Download remote refs and objects without integrating changes.", "Available"],
        ["Pull", "Fast-forward the current branch; divergent histories are rejected.", "Available"],
        ["Push", "Publish the current branch; non-fast-forward updates are rejected.", "Available"],
        ["Set upstream", "Configure the upstream branch for tracking.", "Planned"]
      ]
    },
    {
      title: "GitHub and collaboration",
      items: [
        ["Fork repository", "Create your own GitHub copy of another repository.", "Phase 8"],
        ["Create pull request", "Propose merging a branch into a target branch.", "Phase 8"],
        ["Review pull request", "Comment, approve, or request changes.", "Phase 8"],
        ["Merge pull request", "Merge an approved pull request on GitHub.", "Phase 8"],
        ["Create / manage issues", "Create, assign, label, close, or reopen issues.", "Phase 8"],
        ["Publish release", "Create a GitHub release and attach release notes.", "Phase 8"],
        ["Run / rerun Actions", "Inspect workflow runs and rerun failed jobs.", "Phase 8"]
      ]
    }
  ] as const;

  return (
    <div className="grid min-w-0 gap-4">
      <Surface className="p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Git operation catalogue</h2>
            <p className="mt-1 text-xs leading-5 text-ink-muted">The complete operation map. Available actions can be prepared and approved below; planned actions are visible but are not executable yet.</p>
          </div>
          <div className="flex flex-wrap gap-2 text-[10px]">
            <Badge tone="success">Available</Badge>
            <Badge tone="warning">Planned</Badge>
            <Badge tone="info">Phase 8</Badge>
          </div>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          {operationGroups.map((group) => (
            <section key={group.title} className="rounded-xl border border-line p-3">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-secondary">{group.title}</h3>
              <ul className="divide-y divide-line/70">
                {group.items.map(([name, description, status]) => (
                  <li key={name} className="flex items-start gap-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-medium text-ink">{name}</span>
                      <span className="mt-0.5 block text-[11px] leading-4 text-ink-muted">{description}</span>
                    </span>
                    <Badge tone={status === "Available" ? "success" : status === "Planned" ? "warning" : "info"}>{status}</Badge>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Surface>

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
                <Icon name="undo" size="sm" /> Unstage all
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
              <Button size="sm" variant="danger" disabled={busy || !selectedBranch} onClick={() => void requestPlan({ type: "branch-delete", name: selectedBranch })}>Delete</Button>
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
              <Button size="sm" variant="danger" disabled={busy || !selectedStash} onClick={() => void requestPlan({ type: "stash-drop", selector: selectedStash })}>Drop</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void refreshLists().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not refresh Git data."))}>Refresh lists</Button>
            </div>
          </section>
        </div>
      </Surface>

      <Surface className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="text-sm font-semibold">Remote synchronization</h2><p className="mt-1 text-xs leading-5 text-ink-muted">Fetch, pull and push run through the paired Local Agent. Each action requires a reviewed plan and explicit approval.</p></div>
          <Badge tone="success">Approval required</Badge>
        </div>
        <div className="mt-4 rounded-lg border border-line p-3">
          <h3 className="text-xs font-semibold text-ink-secondary">Manage remotes</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="gitintent-new-remote-name" className="mb-1 block text-xs font-medium text-ink-secondary">Remote name</label>
              <input id="gitintent-new-remote-name" value={newRemoteName} onChange={event=>setNewRemoteName(event.target.value)} maxLength={100} placeholder="origin" className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm"/>
            </div>
            <div>
              <label htmlFor="gitintent-remote-url" className="mb-1 block text-xs font-medium text-ink-secondary">HTTPS or SSH URL</label>
              <input id="gitintent-remote-url" value={remoteUrl} onChange={event=>setRemoteUrl(event.target.value)} maxLength={2048} placeholder="https://github.com/owner/repository.git" className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm"/>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy||!newRemoteName.trim()||!remoteUrl.trim()} onClick={()=>void requestPlan({type:"remote-add",remote:newRemoteName.trim(),url:remoteUrl.trim()})}>Prepare add remote</Button>
            <Button size="sm" variant="outline" disabled={busy||!remoteName||!remoteUrl.trim()} onClick={()=>void requestPlan({type:"remote-set-url",remote:remoteName,url:remoteUrl.trim()})}>Prepare URL update</Button>
            <Button size="sm" variant="danger" disabled={busy||!remoteName} onClick={()=>void requestPlan({type:"remote-remove",remote:remoteName})}>Prepare remove selected</Button>
          </div>
          <p className="mt-2 text-[11px] leading-5 text-ink-muted">Remote changes also require plan review and approval. HTTPS and SSH URLs are accepted; do not embed access tokens or passwords in a remote URL.</p>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div><label htmlFor="gitintent-sync-remote" className="mb-1 block text-xs font-medium text-ink-secondary">Remote</label><select id="gitintent-sync-remote" value={remoteName} onChange={event=>setRemoteName(event.target.value)} className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm"><option value="">Select remote</option>{remotes.map(remote=><option key={remote.name} value={remote.name}>{remote.name} · {remote.url}</option>)}</select></div>
          <div><label htmlFor="gitintent-sync-branch" className="mb-1 block text-xs font-medium text-ink-secondary">Current local branch</label><select id="gitintent-sync-branch" value={syncBranch} onChange={event=>setSyncBranch(event.target.value)} className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm">{branches.map(branch=><option key={branch.name} value={branch.name} disabled={!branch.current}>{branch.name}{branch.current?" (current)":" · switch to this branch first"}</option>)}</select></div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy||!remoteName} onClick={()=>void requestPlan({type:"remote-fetch",remote:remoteName})}><Icon name="pull" size="sm"/> Prepare fetch</Button>
          <Button size="sm" variant="outline" disabled={busy||!remoteName||!syncBranch} onClick={()=>void requestPlan({type:"remote-pull",remote:remoteName,branch:syncBranch})}><Icon name="refresh" size="sm"/> Prepare pull</Button>
          <Button size="sm" variant="outline" disabled={busy||!remoteName||!syncBranch} onClick={()=>void requestPlan({type:"remote-push",remote:remoteName,branch:syncBranch})}><Icon name="pull" size="sm"/> Prepare push</Button>
        </div>
        {!remotes.length?<p className="mt-3 text-xs text-warning">No Git remote is configured. Add a remote before synchronizing.</p>:null}
        <p className="mt-3 text-[11px] leading-5 text-ink-muted">Pull is fast-forward-only and requires a clean working tree. Push never force-updates a remote branch. Git uses the computer's configured credential helper; GitIntent does not collect remote credentials.</p>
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
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void rejectPlan()}>Reject plan</Button>
          </div>
        </Surface>
      ) : null}
    </div>
  );
}
