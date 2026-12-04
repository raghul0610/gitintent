import { useEffect, useMemo, useState } from "react";
import type {
  GitBranch,
  GitCommit,
  GitDiff,
  GitRemote,
  GitStash,
  GitTag,
  IntentDestination,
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

type WorkspaceSection = "overview" | "changes" | "branches" | "history" | "stashes" | "remotes" | "tags" | "operations" | "github";

interface RepositoryWorkspaceProps {
  repository: RepositoryStatus;
  agentToken: string;
  section: WorkspaceSection;
  githubDestination?: IntentDestination | null;
  focusedCommitHash?: string | null;
  refreshing: boolean;
  refreshError: string | null;
  onRefresh: () => void;
  onActionComplete: (summary: string, status?: "success" | "error") => Promise<void>;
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
        Branch inspection remains read-only here. Use Operations to create, switch, or safely delete local branches.
      </p>
    </Surface>
  );
}

function HistoryView({ path, token, focusedCommitHash }: { path: string; token: string; focusedCommitHash?: string | null }) {
  const [commits, setCommits] = useState<GitCommit[]>([]);
  const [selectedHash, setSelectedHash] = useState<string | null>(focusedCommitHash ?? null);
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [commitFilePaths, setCommitFilePaths] = useState<string[]>([]);
  const [diff, setDiff] = useState<GitDiff | null>(null);
  const [loading, setLoading] = useState(true);
  const [diffLoading, setDiffLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectedCommit = commits.find((commit) => commit.hash === selectedHash) ?? null;

  const graph = useMemo(() => {
    const pendingLanes = new Map<string, number>();
    const commitIndexes = new Map<string, number>(commits.map((commit, index): [string, number] => [commit.hash, index]));
    const laneColors = ["#ff8a24", "#e5b34b", "#69b6a1", "#e07862", "#9b9b9b"];
    let nextLane = 0;

    const rows = commits.map((commit) => {
      const lane = pendingLanes.get(commit.hash) ?? nextLane++;
      pendingLanes.delete(commit.hash);

      const parentLanes = commit.parents.map((parent, parentIndex) => {
        const existingLane = pendingLanes.get(parent);
        if (existingLane !== undefined) return existingLane;
        const parentLane = parentIndex === 0 ? lane : nextLane++;
        pendingLanes.set(parent, parentLane);
        return parentLane;
      });

      return { lane, parentLanes };
    });

    const edges = commits.flatMap((commit, index) =>
      commit.parents.flatMap((parent, parentIndex) => {
        const targetIndex = commitIndexes.get(parent);
        if (targetIndex === undefined || targetIndex <= index) return [];
        return [{
          fromIndex: index,
          toIndex: targetIndex,
          fromLane: rows[index].lane,
          toLane: rows[index].parentLanes[parentIndex],
          color: laneColors[rows[index].parentLanes[parentIndex] % laneColors.length]
        }];
      })
    );

    const maxLane = Math.max(0, ...rows.map((row) => row.lane), ...rows.flatMap((row) => row.parentLanes));
    return { rows, edges, width: Math.max(42, (maxLane + 1) * 20 + 18), height: commits.length * 76, laneColors };
  }, [commits]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchRepositoryCommits(path, token, 75)
      .then((result) => {
        if (active) {
          setCommits(result);
          setSelectedHash(focusedCommitHash && result.some((commit) => commit.hash === focusedCommitHash) ? focusedCommitHash : result[0]?.hash ?? null);
          setSelectedFilePath(null);
          setCommitFilePaths([]);
        }
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load commit history."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [path, token, focusedCommitHash]);

  useEffect(() => {
    setSelectedFilePath(null);
    setCommitFilePaths([]);
  }, [selectedHash]);

  useEffect(() => {
    if (!selectedHash) {
      setDiff(null);
      return;
    }
    let active = true;
    setDiffLoading(true);
    setError(null);
    fetchRepositoryDiff(path, token, "commit", selectedFilePath, selectedHash)
      .then((result) => {
        if (!active) return;
        setDiff(result);
        if (!selectedFilePath) {
          const paths = [...new Set(result.patch.split("\n").filter((line) => line.startsWith("+++ b/")).map((line) => line.slice(6).replace(/^"|"$/g, "")))];
          setCommitFilePaths(paths);
          if (paths[0]) setSelectedFilePath(paths[0]);
        }
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load commit diff."); })
      .finally(() => { if (active) setDiffLoading(false); });
    return () => { active = false; };
  }, [path, token, selectedHash, selectedFilePath]);

  return (
    <div className="grid min-w-0 gap-4 2xl:grid-cols-[minmax(19rem,0.9fr)_minmax(0,1.1fr)]">
      <Surface className="min-w-0 overflow-hidden p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Commit graph</h2>
            <p className="mt-1 text-xs text-ink-muted">Branch topology · latest 75 commits</p>
          </div>
          <Badge>{commits.length}</Badge>
        </div>
        {loading ? <p className="py-8 text-center text-xs text-ink-muted">Loading history…</p> : null}
        {error ? <p role="alert" className="py-3 text-xs text-danger">{error}</p> : null}
        {!loading && commits.length === 0 ? <p className="py-8 text-center text-sm text-ink-muted">No commits found in this repository.</p> : null}
        {!loading && commits.length > 0 ? (
          <div className="relative overflow-x-auto">
            <div className="relative min-w-max" style={{ minHeight: graph.height }}>
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-0 z-0 overflow-visible"
                width={graph.width}
                height={graph.height}
                viewBox={`0 0 ${graph.width} ${graph.height}`}
              >
                {graph.edges.map((edge, index) => {
                  const x1 = edge.fromLane * 20 + 9;
                  const x2 = edge.toLane * 20 + 9;
                  const y1 = edge.fromIndex * 76 + 38;
                  const y2 = edge.toIndex * 76 + 38;
                  const middleY = (y1 + y2) / 2;
                  return (
                    <path
                      key={`${edge.fromIndex}-${edge.toIndex}-${index}`}
                      d={`M ${x1} ${y1} C ${x1} ${middleY}, ${x2} ${middleY}, ${x2} ${y2}`}
                      fill="none"
                      stroke={edge.color}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      opacity="0.9"
                    />
                  );
                })}
                {graph.rows.map((row, index) => (
                  <circle
                    key={commits[index].hash}
                    cx={row.lane * 20 + 9}
                    cy={index * 76 + 38}
                    r={selectedHash === commits[index].hash ? 5.5 : 4.5}
                    fill={graph.laneColors[row.lane % graph.laneColors.length]}
                    stroke="#111111"
                    strokeWidth="2"
                  />
                ))}
              </svg>

              {commits.map((commit, index) => {
                const lane = graph.rows[index].lane;
                const laneColor = graph.laneColors[lane % graph.laneColors.length];
                return (
                  <button
                    key={commit.hash}
                    type="button"
                    onClick={() => setSelectedHash(commit.hash)}
                    aria-pressed={selectedHash === commit.hash}
                    className={"relative z-10 flex h-[76px] w-full items-center border-b border-line/60 text-left transition-colors last:border-0 hover:bg-surface-hover/50 " + (selectedHash === commit.hash ? "bg-accent/5" : "")}
                    style={{ paddingLeft: graph.width + 12 }}
                  >
                    <span className="min-w-0 flex-1 pr-3">
                      <span className="block truncate text-xs font-medium text-ink">{commit.subject}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-ink-muted">
                        <span className="font-mono">{commit.shortHash}</span>
                        <span>{commit.author}</span>
                        <span>{new Date(commit.authoredAt).toLocaleDateString()}</span>
                      </span>
                      {commit.refs.length ? (
                        <span className="mt-1.5 flex flex-wrap gap-1">
                          {commit.refs.map((ref) => (
                            <span
                              key={ref}
                              className="rounded border px-1.5 py-0.5 font-mono text-[9px] leading-3"
                              style={{ color: laneColor, borderColor: laneColor + "66", backgroundColor: laneColor + "16" }}
                            >
                              {ref}
                            </span>
                          ))}
                        </span>
                      ) : null}
                    </span>
                    {selectedHash === commit.hash ? <span className="mr-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" /> : null}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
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
            {diff?.patch ? (
              <div className="mb-3 rounded-lg border border-line p-3">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">Files changed in this commit</p>
                <div className="space-y-1">
                  {commitFilePaths.map((filePath) => (
                    <button
                      key={filePath}
                      type="button"
                      aria-pressed={selectedFilePath === filePath}
                      onClick={() => setSelectedFilePath(filePath)}
                      className={"block w-full truncate rounded px-2 py-1.5 text-left font-mono text-[11px] " + (selectedFilePath === filePath ? "bg-accent/10 text-accent" : "text-ink-secondary hover:bg-surface-hover")}
                    >
                      {filePath}
                    </button>
                  ))}
                </div>
                {selectedFilePath ? (
                  <button type="button" className="mt-2 text-[10px] text-accent hover:underline" onClick={() => setSelectedFilePath(null)}>Show entire commit</button>
                ) : null}
              </div>
            ) : null}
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
      <p className="mt-4 text-[11px] text-ink-muted">Use Operations to save, apply, pop, or drop a stash after reviewing its execution plan.</p>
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
      <p className="mt-2 text-xs text-ink-secondary">Add, update or remove remotes from Operations. Every configuration change is previewed and requires approval.</p>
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
  githubDestination = null,
  focusedCommitHash = null,
  refreshing,
  refreshError,
  onRefresh,
  onActionComplete
}: RepositoryWorkspaceProps) {
  const githubAreas: Array<{ id: IntentDestination; label: string }> = [
    { id: "pull-requests", label: "Pull requests" },
    { id: "issues", label: "Issues" },
    { id: "releases", label: "Releases" },
    { id: "actions", label: "Actions" }
  ];
  const [activeGitHubArea, setActiveGitHubArea] = useState<IntentDestination>(
    githubDestination && githubAreas.some((area) => area.id === githubDestination) ? githubDestination : "pull-requests"
  );

  useEffect(() => {
    if (githubDestination && githubAreas.some((area) => area.id === githubDestination)) {
      setActiveGitHubArea(githubDestination);
    }
  }, [githubDestination]);

  if (section === "changes") {
    return <ChangesView repository={repository} token={agentToken} refreshing={refreshing} refreshError={refreshError} onRefresh={onRefresh} />;
  }
  if (section === "branches") return <BranchesView path={repository.path} token={agentToken} />;
  if (section === "history") return <HistoryView path={repository.path} token={agentToken} focusedCommitHash={focusedCommitHash} />;
  if (section === "stashes") return <StashesView path={repository.path} token={agentToken} />;
  if (section === "remotes") return <RemotesView path={repository.path} token={agentToken} />;
  if (section === "tags") return <TagsView path={repository.path} token={agentToken} />;
  if (section === "operations") return <OperationsView path={repository.path} token={agentToken} onRefresh={onRefresh} onActionComplete={onActionComplete} />;
  if (section === "github") {
    const activeArea = githubAreas.find((area) => area.id === activeGitHubArea) ?? githubAreas[0];
    return (
      <Surface className="p-5 sm:p-6">
        <div className="flex flex-wrap gap-2 border-b border-line pb-4">
          {githubAreas.map((area) => (
            <button
              key={area.id}
              type="button"
              aria-pressed={activeGitHubArea === area.id}
              onClick={() => setActiveGitHubArea(area.id)}
              className={"rounded-lg px-3 py-2 text-xs font-medium transition-colors " + (activeGitHubArea === area.id ? "bg-accent/10 text-accent" : "text-ink-secondary hover:bg-surface-hover")}
            >
              {area.label}
            </button>
          ))}
        </div>
        <h2 className="mt-5 text-sm font-semibold">{activeArea.label}</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-secondary">
          GitIntent has routed you to the GitHub {activeArea.label.toLowerCase()} workspace. GitHub authorization and resource integration are scheduled for Phase 8.
        </p>
        <p className="mt-3 text-xs text-ink-muted">This is a navigation destination only; no GitHub data was requested and no remote action was performed.</p>
      </Surface>
    );
  }
  return <OverviewView repository={repository} refreshing={refreshing} refreshError={refreshError} onRefresh={onRefresh} />;
}
