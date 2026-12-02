import { useEffect, useState } from "react";
import { listConnectedRepositories, saveConnectedRepository } from "./connected-repositories";
import { getGitHubAppInstallUrl, listInstalledRepositories, type InstalledRepository } from "./github-app";

export function GitHubAppInstallation() {
  const [repositories, setRepositories] = useState<InstalledRepository[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadRepositories() {
    setLoading(true); setError(null); setNotice(null);
    try {
      const result = await listInstalledRepositories();
      setRepositories(result.repositories);
      const connected = await listConnectedRepositories();
      setSelected(connected.map((item) => item.github_repository_id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load installed repositories.");
    } finally { setLoading(false); }
  }

  useEffect(() => { void loadRepositories(); }, []);

  async function beginInstallation() {
    setLoading(true); setError(null);
    try {
      const { url } = await getGitHubAppInstallUrl();
      window.location.assign(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start installation.");
      setLoading(false);
    }
  }

  async function connectSelected() {
    setLoading(true); setError(null); setNotice(null);
    try {
      for (const repository of repositories.filter((item) => selected.includes(item.id))) {
        // Installation ID is provided by a verified backend response in the completed implementation.
        await saveConnectedRepository({
          github_repository_id: repository.id,
          github_installation_id: 0,
          full_name: repository.full_name,
          owner_login: repository.owner.login,
          repository_name: repository.name,
          default_branch: repository.default_branch,
          visibility: repository.visibility,
          html_url: repository.html_url,
        });
      }
      setNotice("Repository selection saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save repository selection.");
    } finally { setLoading(false); }
  }

  return (
    <section className="w-full max-w-3xl rounded-2xl border border-line bg-surface p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted">GitHub App access</p>
          <h2 className="mt-2 font-display text-xl font-semibold">Connect repositories</h2>
          <p className="mt-2 text-sm text-ink-secondary">Install GitIntent Cloud on an account, then choose the repositories available in this workspace.</p>
        </div>
        <button className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={loading} onClick={() => void beginInstallation()}>Install GitIntent Cloud</button>
      </div>
      <div className="mt-6 flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium">Available repositories</h3>
        <button className="rounded-lg border border-line px-3 py-1.5 text-xs text-ink-secondary disabled:opacity-50" disabled={loading} onClick={() => void loadRepositories()}>Refresh</button>
      </div>
      {loading ? <p className="mt-4 text-sm text-ink-muted">Loading…</p> : repositories.length ? (
        <div className="mt-3 max-h-80 divide-y divide-line overflow-auto rounded-lg border border-line">
          {repositories.map((repository) => (
            <label key={repository.id} className="flex cursor-pointer items-center gap-3 p-3 hover:bg-surface-hover">
              <input type="checkbox" checked={selected.includes(repository.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, repository.id] : current.filter((id) => id !== repository.id))} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{repository.full_name}</span>
                <span className="text-xs text-ink-muted">{repository.visibility} · {repository.default_branch}</span>
              </span>
            </label>
          ))}
        </div>
      ) : <p className="mt-3 rounded-lg border border-dashed border-line p-4 text-sm text-ink-muted">No verified installation repositories found. Install GitIntent Cloud first.</p>}
      {repositories.length ? <button className="mt-4 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={loading || !selected.length} onClick={() => void connectSelected()}>Connect selected repositories</button> : null}
      {notice ? <p role="status" className="mt-3 text-sm text-success">{notice}</p> : null}
      {error ? <p role="alert" className="mt-3 text-sm text-danger">{error}</p> : null}
    </section>
  );
}
