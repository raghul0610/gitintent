import { useEffect, useMemo, useState } from "react";
import { listConnectedRepositories, type ConnectedRepository } from "./connected-repositories";
import { connectSelectedRepositories, getGitHubAppInstallUrl, listGitHubAppInstallations, listInstalledRepositories, type AppInstallation, type InstalledRepository } from "./github-app";
import { Badge, Button, Icon } from "../../components/ui";

interface GitHubAppInstallationProps {
  onRepositorySelected: (repository: ConnectedRepository) => void;
}

export function GitHubAppInstallation({ onRepositorySelected }: GitHubAppInstallationProps) {
  const [installations, setInstallations] = useState<AppInstallation[]>([]);
  const [installationId, setInstallationId] = useState<number | null>(null);
  const [repositories, setRepositories] = useState<InstalledRepository[]>([]);
  const [connectedRepositories, setConnectedRepositories] = useState<ConnectedRepository[]>([]);
  const [selectedRepositoryId, setSelectedRepositoryId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [loadingInstallations, setLoadingInstallations] = useState(true);
  const [loadingRepositories, setLoadingRepositories] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredRepositories = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return repositories;
    return repositories.filter((repository) =>
      repository.full_name.toLowerCase().includes(query)
      || repository.visibility.toLowerCase().includes(query)
    );
  }, [repositories, search]);

  async function loadInstallations() {
    setLoadingInstallations(true);
    setError(null);
    try {
      const [result, connected] = await Promise.all([
        listGitHubAppInstallations(),
        listConnectedRepositories()
      ]);
      const available = result.installations.filter((item) => !item.suspended_at);
      setInstallations(result.installations);
      setConnectedRepositories(connected);
      setInstallationId((current) =>
        current !== null && available.some((item) => item.installation_id === current)
          ? current
          : available[0]?.installation_id ?? null
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load GitHub App installations.");
    } finally {
      setLoadingInstallations(false);
    }
  }

  useEffect(() => {
    void loadInstallations();
  }, []);

  useEffect(() => {
    if (installationId === null) {
      setRepositories([]);
      setSelectedRepositoryId(null);
      return;
    }
    let active = true;
    setLoadingRepositories(true);
    setError(null);
    setSearch("");
    void listInstalledRepositories(installationId)
      .then((result) => {
        if (!active) return;
        setRepositories(result.repositories);
        setSelectedRepositoryId((current) =>
          current !== null && result.repositories.some((item) => item.id === current)
            ? current
            : null
        );
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setRepositories([]);
        setSelectedRepositoryId(null);
        setError(reason instanceof Error ? reason.message : "Could not load repositories for this installation.");
      })
      .finally(() => {
        if (active) setLoadingRepositories(false);
      });
    return () => { active = false; };
  }, [installationId]);

  async function installGitHubApp() {
    setError(null);
    setLoadingInstallations(true);
    try {
      const { url } = await getGitHubAppInstallUrl();
      window.location.assign(url);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not start GitHub App installation.");
      setLoadingInstallations(false);
    }
  }

  async function openSelectedRepository() {
    if (installationId === null || selectedRepositoryId === null || connecting) return;
    const selected = repositories.find((repository) => repository.id === selectedRepositoryId);
    if (!selected) {
      setError("The selected repository is no longer available. Refresh the repository list.");
      return;
    }

    setConnecting(true);
    setError(null);
    try {
      await connectSelectedRepositories(installationId, [selected.id]);
      const connected = await listConnectedRepositories();
      const saved = connected.find((repository) => repository.github_repository_id === selected.id);
      if (!saved) throw new Error("GitIntent could not verify that the selected repository was saved.");
      setConnectedRepositories(connected);
      onRepositorySelected(saved);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not open the selected repository.");
    } finally {
      setConnecting(false);
    }
  }

  const selectedInstallation = installations.find((item) => item.installation_id === installationId) ?? null;

  return (
    <section className="mx-auto w-full max-w-4xl rounded-2xl border border-line bg-surface p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted">Repository selection</p>
          <h2 className="mt-2 font-display text-2xl font-semibold">Choose your GitHub repository</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-secondary">
            Select one repository to open its GitIntent workspace. Repository access is provided by GitIntent Cloud; no local folder or agent token is required.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void loadInstallations()} loading={loadingInstallations}>
          <Icon name="refresh" size="sm" /> Refresh
        </Button>
      </div>

      {loadingInstallations ? (
        <div className="mt-6 rounded-xl border border-line p-5 text-sm text-ink-muted">Loading your GitHub App installations…</div>
      ) : installations.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-line p-6">
          <h3 className="text-sm font-semibold">GitIntent Cloud is not installed</h3>
          <p className="mt-2 text-sm leading-6 text-ink-secondary">Install the GitHub App on your personal account or an organization. GitIntent will only see repositories granted to that installation.</p>
          <Button className="mt-4" onClick={() => void installGitHubApp()}>
            <Icon name="plus" size="sm" /> Install GitIntent Cloud
          </Button>
        </div>
      ) : (
        <div className="mt-6 grid gap-5">
          <label className="grid gap-2 text-sm">
            <span className="font-medium">GitHub account</span>
            <select
              aria-label="GitHub account installation"
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm"
              value={installationId ?? ""}
              onChange={(event) => setInstallationId(Number(event.target.value))}
            >
              {installations.map((item) => (
                <option key={item.installation_id} value={item.installation_id} disabled={Boolean(item.suspended_at)}>
                  {item.account_login} ({item.account_type}){item.suspended_at ? " — suspended" : ""}
                </option>
              ))}
            </select>
          </label>

          {selectedInstallation ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
              <Badge tone="success">Installation connected</Badge>
              <span>{selectedInstallation.repository_selection === "all" ? "All repositories granted" : "Selected repositories granted"}</span>
              <span>·</span>
              <span>{repositories.length} accessible repositories</span>
            </div>
          ) : null}

          <div className="grid gap-2">
            <label htmlFor="repository-search" className="text-sm font-medium">Find a repository</label>
            <input
              id="repository-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by repository or owner…"
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm outline-none focus:border-accent"
              disabled={loadingRepositories}
            />
          </div>

          <div className="overflow-hidden rounded-xl border border-line">
            {loadingRepositories ? (
              <p className="p-5 text-sm text-ink-muted">Loading repositories from GitHub…</p>
            ) : filteredRepositories.length ? (
              <div className="max-h-[min(48vh,30rem)] overflow-y-auto divide-y divide-line">
                {filteredRepositories.map((repository) => {
                  const selected = selectedRepositoryId === repository.id;
                  const alreadyConnected = connectedRepositories.some((item) => item.github_repository_id === repository.id);
                  return (
                    <button
                      key={repository.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedRepositoryId(repository.id)}
                      className={`flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-surface-hover ${selected ? "bg-accent/10" : ""}`}
                    >
                      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border ${selected ? "border-accent bg-accent/10 text-accent" : "border-line text-ink-muted"}`}>
                        <Icon name={selected ? "check" : "folder"} size="sm" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{repository.full_name}</span>
                        <span className="mt-1 block text-xs text-ink-muted">{repository.visibility} · {repository.default_branch || "No default branch"}</span>
                      </span>
                      {alreadyConnected ? <Badge>Connected</Badge> : null}
                      <span className={`h-4 w-4 shrink-0 rounded-full border ${selected ? "border-[5px] border-accent" : "border-line"}`} />
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="p-5 text-sm text-ink-muted">{repositories.length ? "No repositories match your search." : "No repositories are available to this installation. Update the GitHub App's repository access and refresh."}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-xs text-ink-muted">Select one repository. You can switch repositories later from the workspace header.</p>
            <Button onClick={() => void openSelectedRepository()} disabled={loadingRepositories || selectedRepositoryId === null || connecting} loading={connecting}>
              Open repository workspace <Icon name="arrowRight" size="sm" />
            </Button>
          </div>
        </div>
      )}

      {error ? <p role="alert" className="mt-4 rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm text-danger">{error}</p> : null}
    </section>
  );
}
