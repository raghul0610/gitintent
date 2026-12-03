import { useEffect, useState, type FormEvent } from "react";
import type { LocalAgentHealth, RepositoryStatus } from "@gitintent/shared-contracts";
import { Badge, Button, Icon, Input, Modal } from "../../components/ui";
import { discoverLocalRepository, getLocalAgentHealth, LocalAgentClientError } from "./local-agent-client";

interface RepositoryConnectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConnected: (repository: RepositoryStatus, token: string) => void;
}

export function RepositoryConnectDialog({
  open,
  onOpenChange,
  onConnected
}: RepositoryConnectDialogProps) {
  const [health, setHealth] = useState<LocalAgentHealth | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [path, setPath] = useState("");
  const [token, setToken] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setCheckingHealth(true);
    setHealth(null);
    setHealthError(null);
    setConnectionError(null);

    getLocalAgentHealth()
      .then((result) => {
        if (active) setHealth(result);
      })
      .catch((error: unknown) => {
        if (active) {
          setHealthError(error instanceof Error ? error.message : "The local agent is unavailable.");
        }
      })
      .finally(() => {
        if (active) setCheckingHealth(false);
      });

    return () => {
      active = false;
    };
  }, [open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setConnectionError(null);
    setConnecting(true);
    try {
      const repository = await discoverLocalRepository(path.trim(), token.trim());
      onConnected(repository, token.trim());
      onOpenChange(false);
      setToken("");
    } catch (error) {
      setConnectionError(
        error instanceof LocalAgentClientError || error instanceof Error
          ? error.message
          : "Repository discovery failed."
      );
    } finally {
      setConnecting(false);
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Connect a local repository"
      description="GitIntent reads repository metadata through a small local agent running on your computer."
    >
      <form className="grid gap-4" onSubmit={handleSubmit}>
        <div className="flex flex-wrap items-center gap-2">
          {checkingHealth ? (
            <Badge tone="neutral">Checking local agent…</Badge>
          ) : healthError ? (
            <Badge tone="danger">Agent unavailable</Badge>
          ) : health?.gitAvailable ? (
            <Badge tone="success">Agent and Git detected</Badge>
          ) : (
            <Badge tone="warning">Git not detected</Badge>
          )}
          {health?.gitVersion ? <span className="text-xs text-ink-muted">{health.gitVersion}</span> : null}
        </div>

        <div className="rounded-lg border border-line bg-canvas p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><p className="text-xs font-semibold text-ink">GitIntent Local Agent</p><p className="mt-1 text-[11px] text-ink-muted">One-time setup for the computer that contains your Git repository.</p></div>
            <a href="https://github.com/raghul0610/gitintent/archive/refs/heads/phase-21-unified-cloud-local-workspace.zip" className="text-xs font-medium text-accent underline" target="_blank" rel="noreferrer">Download source ZIP</a>
          </div>
          <ol className="mt-3 list-decimal space-y-1 pl-4 text-[11px] leading-5 text-ink-secondary">
            <li>Install <a className="text-accent underline" href="https://nodejs.org/" target="_blank" rel="noreferrer">Node.js 20+</a> and <a className="text-accent underline" href="https://git-scm.com/downloads" target="_blank" rel="noreferrer">Git for Windows</a> if they are not already installed.</li>
            <li>Download and extract the ZIP, then open PowerShell in the extracted GitIntent folder.</li>
            <li>Run this single setup command. It installs dependencies, builds the agent, and starts it automatically:</li>
            <li><code className="block break-all rounded bg-surface px-2 py-2 font-mono text-ink">powershell -NoProfile -ExecutionPolicy Bypass -File .\\scripts\\install-local-agent.ps1</code></li>
            <li>Leave that window open and paste the pairing token printed there into the field below.</li>
          </ol>
          <p className="mt-2 text-[10px] text-ink-muted">This is a source distribution, not a signed standalone installer. The agent binds to 127.0.0.1 and does not expose your repository over the network.</p>
        </div>

        {healthError ? (
          <div className="rounded-lg border border-warning/30 bg-warning/5 p-3 text-sm text-ink-secondary">
            <p>{healthError}</p>
            <p className="mt-2 text-xs leading-5">
              Extract the GitIntent ZIP, open PowerShell in that folder, and run the setup command shown above. It will start the agent when setup finishes.
            </p>
          </div>
        ) : null}

        {!healthError && health && !health.gitAvailable ? (
          <p className="rounded-lg border border-warning/30 bg-warning/5 p-3 text-sm text-ink-secondary">
            Git was not found on PATH. Install Git for your operating system, reopen the terminal, and restart the local agent.
          </p>
        ) : null}

        <Input
          label="Repository folder path"
          value={path}
          onChange={(event) => setPath(event.target.value)}
          placeholder="C:\\Users\\you\\Documents\\project"
          autoComplete="off"
          spellCheck={false}
          required
          hint="Enter the absolute path to a folder inside the Git working tree. GitIntent will resolve and display the repository root."
        />

        <Input
          label="Local agent pairing token"
          inputMode="text"
          type="password"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          placeholder="Paste the token printed by pnpm dev:agent"
          autoComplete="off"
          spellCheck={false}
          required
          hint="The token is kept in this browser tab's session storage so a page refresh can restore the connection. It is not written to persistent local storage."
        />

        {connectionError ? (
          <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm text-danger">
            {connectionError}
          </p>
        ) : null}

        <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
          <p className="max-w-[17rem] text-[11px] leading-5 text-ink-muted">
            The agent runs only on this computer. Keep its PowerShell window open while using the Local workspace.
          </p>
          <div className="flex shrink-0 gap-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!health?.gitAvailable || !path.trim() || !token.trim()} loading={connecting}>
              <Icon name="folder" size="sm" />
              Discover
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
