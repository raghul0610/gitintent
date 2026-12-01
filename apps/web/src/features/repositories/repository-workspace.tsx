import { useEffect, useState } from "react";
import type {
  GitBranch,
  GitCommit,
  GitDiff,
  GitRemote,
  GitStash,
  GitTag,
  RepositoryChange,
  RepositoryStatus
} from "@gitintent/shared-contracts";
import { Badge, Button, Icon, Surface } from "../../components/ui";
import { OperationsView } from "./operations-view";
import {
  fetchRepositoryBranches,
  fetchRepositoryCommits,
  fetchRepositoryDiff,
  fetchRepositoryRemotes,
  fetchRepositoryStashes,
  fetchRepositoryTags
} from "./local-agent-client";

type WorkspaceSection = "overview" | "changes" | "branches" | "history" | "stashes" | "remotes" | "tags" | "operations";

interface RepositoryWorkspaceProps {
  repository: RepositoryStatus;
  agentToken: string;
  section: WorkspaceSection;
  refreshing: boolean;
  refreshError: string | null;
  onRefresh: () => void;
}

function ChangeRow({
  change,
  selected,
  onSelect
}: {
  change: RepositoryChange;
  selected: boolean;
  onSelect: () => void;
}) {
  const tone = change.kind === "conflicted" || change.kind === "deleted"
    ? "danger"
    : change.kind === "untracked"
      ? "info"
      : change.kind === "staged"
        ? "success"
        : "neutral";

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={"flex w-full min-w-0 items-center gap-3 border-b border-line/70 py-3 text-left last:border-0 hover:bg-surface-hover/60 " + (selected ? "bg-accent/5" : "")}
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-hover text-ink-muted">
        <Icon name="fileDiff" size="sm" />
      </span>
      <span className="min-w-0 flex-1 truncate font-mono text-xs text-ink-secondary" title={change.path}>
        {change.path}
      </span>
      <Badge tone={tone}>{change.kind}</Badge>
      <span className="w-7 text-right font-mono text-[10px] text-ink-muted">{change.status}</span>
    </button>
  );
}

function DiffViewer({
  diff,
  loading,
  error,
  emptyMessage
}: {
  diff: GitDiff | null;
  loading: boolean;
  error: string | null;
  emptyMessage: string;
}) {
  if (loading) return <p className="py-8 text-center text-xs text-ink-muted">Loading diff…</p>;
  if (error) return <p role="alert" className="py-4 text-xs text-danger">{error}</p>;
  if (!diff?.patch) return <p className="py-8 text-center text-xs text-ink-muted">{emptyMessage}</p>;

  return (
    <div className="max-h-[34rem] overflow-auto rounded-lg border border-line bg-[#111116] p-3">
      <pre className="whitespace-pre text-[11px] leading-5 text-[#dedbe7]">
        {diff.patch.split("\n").map((line, index) => (
          <span
            key={index}
            className={"block " + (line.startsWith("+") && !line.startsWith("+++") ? "bg-emerald-500/10 text-emerald-300" : line.startsWith("-") && !line.startsWith("---") ? "bg-rose-500/10 text-rose-300" : line.startsWith("@@") ? "text-sky-300" : "")}
          >
            {line || " "}
          </span>
        ))}
      </pre>
    </div>
  );
}

function ChangesView({
  repository,
  token,
  refreshing,
  refreshError,
  onRefresh
}: {
  repository: RepositoryStatus;
  token: string;
  refreshing: boolean;
  refreshError: string | null;
  onRefresh: () => void;
}) {
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [scope, setScope] = useState<"working" | "staged">("working");
  const [diff, setDiff] = useState<GitDiff | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectedChange = repository.changes.find((change) => change.path === selectedPath) ?? null;

  useEffect(() => {
    if (!selectedChange || selectedChange.kind === "untracked") {
      setDiff(null);
      setLoading(false);
      setError(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    fetchRepositoryDiff(repository.path, token, scope, selectedChange.path)
      .then((result) => { if (active) setDiff(result); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load this diff."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [repository.path, token, scope, selectedChange?.path, selectedChange?.kind]);

  useEffect(() => {
    setSelectedPath(null);
    setDiff(null);
  }, [repository.path]);

  return (
    <div className="grid min-w-0 gap-4 2xl:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.2fr)]">
      <Surface className="min-w-0 p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Working tree changes</h2>
            <p className="mt-1 text-xs text-ink-muted">{repository.counts.total} changed file(s)</p>
          </div>
          <Button variant="outline" size="sm" onClick={onRefresh} loading={refreshing}>
            <Icon name="refresh" size="sm" />
            Refresh
          </Button>
        </div>
        {refreshError ? <p role="alert" className="mb-3 text-xs text-danger">{refreshError}</p> : null}
        {repository.changes.length ? (
          <div>{repository.changes.map((change) => (
            <ChangeRow
              key={change.status + ":" + change.path}
              change={change}
              selected={selectedPath === change.path}
              onSelect={() => setSelectedPath(change.path)}
            />
          ))}</div>
        ) : (
          <p className="py-10 text-center text-sm text-ink-muted">Working tree is clean. No changed files detected.</p>
        )}
      </Surface>

      <Surface className="min-w-0 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Diff inspector</h2>
            <p className="mt-1 max-w-sm truncate font-mono text-[11px] text-ink-muted">{selectedPath ?? "Select a changed file"}</p>
          </div>
          <div className="flex gap-1 rounded-lg border border-line p-1">
            <Button size="sm" variant={scope === "working" ? "secondary" : "ghost"} onClick={() => setScope("working")}>Unstaged</Button>
            <Button size="sm" variant={scope === "staged" ? "secondary" : "ghost"} onClick={() => setScope("staged")}>Staged</Button>
          </div>
        </div>
        <DiffViewer
          diff={diff}
          loading={loading}
          error={error}
          emptyMessage={
            !selectedChange
              ? "Choose a file to inspect its diff."
              : selectedChange.kind === "untracked"
                ? "Untracked files are not included in Git diffs until they are staged."
                : "No changes exist for this file in the selected diff scope."
          }
        />
        {diff ? (
          <p className="mt-3 text-[11px] text-ink-muted">
            <span className="text-emerald-400">+{diff.additions}</span>
            {" / "}
            <span className="text-rose-400">-{diff.deletions}</span>
            {" · "}
            {scope === "staged" ? "Staged changes" : "Unstaged changes"}
          </p>
        ) : null}
      </Surface>
    </div>
  );
}

function BranchesView({ path, token }: { path: string; token: string }) {
  const [branches, setBranches] = useState<GitBranch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchRepositoryBranches(path, token)
      .then((result) => { if (active) setBranches(result); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load branches."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [path, token]);

  return (
    <Surface className="p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold">Branches</h2>
          <p className="mt-1 text-xs text-ink-muted">Local and remote references</p>
        </div>
        <Badge>{branches.length} refs</Badge>
      </div>
      {loading ? <p className="py-8 text-center text-xs text-ink-muted">Loading branches…</p> : null}
      {error ? <p role="alert" className="py-4 text-xs text-danger">{error}</p> : null}
      {!loading && !error && branches.length === 0 ? <p className="py-8 text-center text-sm text-ink-muted">No branch references found.</p> : null}
      {branches.map((branch) => (
        <div key={branch.kind + ":" + branch.name} className="flex flex-wrap items-center gap-3 border-b border-line/70 py-3 last:border-0">
          <Icon name="branch" className={branch.current ? "text-accent" : "text-ink-muted"} />
          <span className="min-w-0 flex-1 truncate font-mono text-xs text-ink">{branch.name}</span>
          <Badge tone={branch.kind === "local" ? "info" : "neutral"}>{branch.kind}</Badge>
          {branch.current ? <Badge tone="success">Current</Badge> : null}
          {branch.upstream ? <span className="max-w-40 truncate text-[10px] text-ink-muted">tracks {branch.upstream}</span> : null}
          {branch.ahead || branch.behind ? <span className="text-[10px] text-ink-muted">↑{branch.ahead} ↓{branch.behind}</span> : null}
          <span className="font-mono text-[10px] text-ink-muted">{branch.commit}</span>
        </div>
      ))}
      <p className="mt-4 text-[11px] leading-5 text-ink-muted">
        Branch inspection is read-only in this phase. Creating, switching, renaming and deleting branches are Git operations reserved for Phase 5.
      </p>
    </Surface>
  );
}

function HistoryView({ path, token }: { path: string; token: string }) {
  const [commits, setCommits] = useState<GitCommit[]>([]);
  const [selectedHash, setSelectedHash] = useState<string | null>(null);
  const [diff, setDiff] = useState<GitDiff | null>(null);
  const [loading, setLoading] = useState(true);
  const [diffLoading, setDiffLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectedCommit = commits.find((commit) => commit.hash === selectedHash) ?? null;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchRepositoryCommits(path, token, 75)
      .then((result) => {
        if (active) {
          setCommits(result);
          setSelectedHash(result[0]?.hash ?? null);
        }
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load commit history."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [path, token]);

  useEffect(() => {
    if (!selectedHash) {
      setDiff(null);
      return;
    }
    let active = true;
    setDiffLoading(true);
    fetchRepositoryDiff(path, token, "commit", null, selectedHash)
      .then((result) => { if (active) setDiff(result); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load commit diff."); })
      .finally(() => { if (active) setDiffLoading(false); });
    return () => { active = false; };
  }, [path, token, selectedHash]);

  return (
    <div className="grid min-w-0 gap-4 2xl:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.2fr)]">
      <Surface className="min-w-0 p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Commit graph</h2>
            <p className="mt-1 text-xs text-ink-muted">All reachable local and remote refs · latest 75 commits</p>
          </div>
          <Badge>{commits.length}</Badge>
        </div>
        {loading ? <p className="py-8 text-center text-xs text-ink-muted">Loading history…</p> : null}
        {error ? <p role="alert" className="py-3 text-xs text-danger">{error}</p> : null}
        {!loading && commits.length === 0 ? <p className="py-8 text-center text-sm text-ink-muted">No commits found in this repository.</p> : null}
        <div className="relative">
          {commits.map((commit) => (
            <button
              key={commit.hash}
              type="button"
              onClick={() => setSelectedHash(commit.hash)}
              aria-pressed={selectedHash === commit.hash}
              className={"relative flex w-full gap-3 border-b border-line/70 py-3 text-left last:border-0 hover:bg-surface-hover/60 " + (selectedHash === commit.hash ? "bg-accent/5" : "")}
            >
              <span className="relative flex w-5 shrink-0 justify-center">
                <span className="absolute bottom-0 top-0 w-px bg-line" />
                <span className={"relative mt-1 h-2.5 w-2.5 rounded-full border-2 " + (selectedHash === commit.hash ? "border-accent bg-accent" : "border-ink-muted bg-surface")} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-ink">{commit.subject}</span>
                <span className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-ink-muted">
                  <span className="font-mono">{commit.shortHash}</span>
                  <span>{commit.author}</span>
                  <span>{new Date(commit.authoredAt).toLocaleDateString()}</span>
                </span>
                {commit.refs.length ? (
                  <span className="mt-2 flex flex-wrap gap-1">{commit.refs.map((ref) => <Badge key={ref} tone="accent">{ref}</Badge>)}</span>
                ) : null}
              </span>
            </button>
          ))}
        </div>
      </Surface>

      <Surface className="min-w-0 p-4 sm:p-5">
        {selectedCommit ? (
          <>
            <div className="mb-4">
              <h2 className="text-sm font-semibold">{selectedCommit.subject}</h2>
              <p className="mt-2 break-all font-mono text-[10px] text-ink-muted">{selectedCommit.hash}</p>
              <p className="mt-2 text-xs text-ink-secondary">{selectedCommit.author} · {new Date(selectedCommit.authoredAt).toLocaleString()}</p>
              {selectedCommit.parents.length ? <p className="mt-2 text-[10px] text-ink-muted">Parent(s): {selectedCommit.parents.map((parent) => parent.slice(0, 7)).join(", ")}</p> : null}
            </div>
            <DiffViewer
              diff={diff}
              loading={diffLoading}
              error={error}
              emptyMessage="This commit has no file diff to display."
            />
            {diff ? <p className="mt-3 text-[11px] text-ink-muted"><span className="text-emerald-400">+{diff.additions}</span> / <span className="text-rose-400">-{diff.deletions}</span></p> : null}
          </>
        ) : (
          <p className="py-12 text-center text-sm text-ink-muted">Select a commit to inspect its changes.</p>
        )}
      </Surface>
    </div>
  );
}

function StashesView({ path, token }: { path: string; token: string }) {
  const [stashes, setStashes] = useState<GitStash[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    fetchRepositoryStashes(path, token)
      .then((result) => { if (active) setStashes(result); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load stashes."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [path, token]);
  return (
    <Surface className="p-4 sm:p-5">
      <h2 className="text-sm font-semibold">Stashes</h2>
      <p className="mt-1 text-xs text-ink-muted">Saved working-tree snapshots</p>
      {loading ? <p className="py-8 text-center text-xs text-ink-muted">Loading stashes…</p> : null}
      {error ? <p role="alert" className="py-4 text-xs text-danger">{error}</p> : null}
      {!loading && !error && stashes.length === 0 ? <p className="py-8 text-center text-sm text-ink-muted">No stashes in this repository.</p> : null}
      {stashes.map((stash) => (
        <div key={stash.hash} className="flex flex-wrap items-center gap-3 border-b border-line/70 py-3 last:border-0">
          <Icon name="archive" className="text-ink-muted" />
          <span className="font-mono text-xs text-accent">{stash.selector}</span>
          <span className="min-w-0 flex-1 truncate text-xs text-ink-secondary">{stash.message}</span>
          <span className="font-mono text-[10px] text-ink-muted">{stash.hash.slice(0, 7)}</span>
        </div>
      ))}
      <p className="mt-4 text-[11px] text-ink-muted">Applying, popping and dropping stashes are state-changing operations reserved for Phase 5.</p>
    </Surface>
  );
}

function RemotesView({ path, token }: { path: string; token: string }) {
  const [remotes, setRemotes] = useState<GitRemote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    fetchRepositoryRemotes(path, token)
      .then((result) => { if (active) setRemotes(result); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load remotes."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [path, token]);
  return (
    <Surface className="p-4 sm:p-5">
      <h2 className="text-sm font-semibold">Remotes</h2>
      <p className="mt-1 text-xs text-ink-muted">Configured remote repositories · embedded credentials are redacted</p>
      {loading ? <p className="py-8 text-center text-xs text-ink-muted">Loading remotes…</p> : null}
      {error ? <p role="alert" className="py-4 text-xs text-danger">{error}</p> : null}
      {!loading && !error && remotes.length === 0 ? <p className="py-8 text-center text-sm text-ink-muted">No remotes configured.</p> : null}
      {remotes.map((remote) => (
        <div key={remote.name} className="flex flex-wrap items-center gap-3 border-b border-line/70 py-3 last:border-0">
          <Icon name="push" className="text-ink-muted" />
          <span className="w-24 text-xs font-semibold text-ink">{remote.name}</span>
          <span className="min-w-0 flex-1 break-all font-mono text-xs text-ink-secondary">{remote.url}</span>
        </div>
      ))}
    </Surface>
  );
}

function TagsView({ path, token }: { path: string; token: string }) {
  const [tags, setTags] = useState<GitTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    fetchRepositoryTags(path, token)
      .then((result) => { if (active) setTags(result); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load tags."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [path, token]);
  return (
    <Surface className="p-4 sm:p-5">
      <h2 className="text-sm font-semibold">Tags</h2>
      <p className="mt-1 text-xs text-ink-muted">Repository release and version references</p>
      {loading ? <p className="py-8 text-center text-xs text-ink-muted">Loading tags…</p> : null}
      {error ? <p role="alert" className="py-4 text-xs text-danger">{error}</p> : null}
      {!loading && !error && tags.length === 0 ? <p className="py-8 text-center text-sm text-ink-muted">No tags found.</p> : null}
      {tags.map((tag) => (
        <div key={tag.name} className="flex flex-wrap items-center gap-3 border-b border-line/70 py-3 last:border-0">
          <Icon name="tag" className="text-accent" />
          <span className="w-32 truncate font-mono text-xs font-medium text-ink">{tag.name}</span>
          <span className="min-w-0 flex-1 truncate text-xs text-ink-secondary">{tag.subject}</span>
          <span className="font-mono text-[10px] text-ink-muted">{tag.hash}</span>
          {tag.createdAt ? <span className="text-[10px] text-ink-muted">{new Date(tag.createdAt).toLocaleDateString()}</span> : null}
        </div>
      ))}
    </Surface>
  );
}

function OverviewView({
  repository,
  refreshing,
  refreshError,
  onRefresh
}: {
  repository: RepositoryStatus;
  refreshing: boolean;
  refreshError: string | null;
  onRefresh: () => void;
}) {
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Surface className="p-4">
          <p className="text-xs text-ink-muted">Current branch</p>
          <div className="mt-2 flex items-center gap-2">
            <Icon name="branch" className="text-accent" />
            <span className="truncate text-sm font-medium">{repository.branch ?? "Detached HEAD"}</span>
          </div>
        </Surface>
        <Surface className="p-4">
          <p className="text-xs text-ink-muted">Latest commit</p>
          <div className="mt-2 flex items-center gap-2">
            <Icon name="commit" className="text-ink-muted" />
            <span className="font-mono text-sm">{repository.head ?? "No commits yet"}</span>
          </div>
        </Surface>
        <Surface className="p-4">
          <p className="text-xs text-ink-muted">Working tree</p>
          <div className="mt-2 flex items-center gap-2">
            <Badge tone={repository.isClean ? "success" : "warning"}>{repository.isClean ? "Clean" : "Changes detected"}</Badge>
            <span className="text-xs text-ink-muted">{repository.counts.total} file(s)</span>
          </div>
        </Surface>
        <Surface className="p-4">
          <p className="text-xs text-ink-muted">Upstream</p>
          <div className="mt-2 flex items-center gap-3 text-sm">
            <span className="inline-flex items-center gap-1"><Icon name="push" size="sm" />{repository.ahead}</span>
            <span className="inline-flex items-center gap-1"><Icon name="pull" size="sm" />{repository.behind}</span>
          </div>
        </Surface>
      </div>
      <Surface className="p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Repository status</h2>
            <p className="mt-1 break-all font-mono text-[11px] text-ink-muted">{repository.path}</p>
          </div>
          <Button variant="outline" size="sm" onClick={onRefresh} loading={refreshing}>
            <Icon name="refresh" size="sm" />
            Refresh
          </Button>
        </div>
        {refreshError ? <p role="alert" className="mb-3 text-xs text-danger">{refreshError}</p> : null}
        {repository.changes.length ? (
          <div>{repository.changes.slice(0, 8).map((change) => (
            <div key={change.status + ":" + change.path} className="flex items-center gap-3 border-b border-line/70 py-3 last:border-0">
              <Icon name="fileDiff" size="sm" />
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-ink-secondary">{change.path}</span>
              <Badge>{change.kind}</Badge>
            </div>
          ))}</div>
        ) : (
          <p className="py-8 text-center text-sm text-ink-muted">Working tree is clean. No changed files detected.</p>
        )}
      </Surface>
    </div>
  );
}

export function RepositoryWorkspace({
  repository,
  agentToken,
  section,
  refreshing,
  refreshError,
  onRefresh
}: RepositoryWorkspaceProps) {
  if (section === "changes") {
    return <ChangesView repository={repository} token={agentToken} refreshing={refreshing} refreshError={refreshError} onRefresh={onRefresh} />;
  }
  if (section === "branches") return <BranchesView path={repository.path} token={agentToken} />;
  if (section === "history") return <HistoryView path={repository.path} token={agentToken} />;
  if (section === "stashes") return <StashesView path={repository.path} token={agentToken} />;
  if (section === "remotes") return <RemotesView path={repository.path} token={agentToken} />;
  if (section === "tags") return <TagsView path={repository.path} token={agentToken} />;
  if (section === "operations") return <OperationsView path={repository.path} token={agentToken} onRefresh={onRefresh} />;
  return <OverviewView repository={repository} refreshing={refreshing} refreshError={refreshError} onRefresh={onRefresh} />;
}
