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

        {healthError ? (
          <div className="rounded-lg border border-warning/30 bg-warning/5 p-3 text-sm text-ink-secondary">
            <p>{healthError}</p>
            <p className="mt-2 text-xs leading-5">
              In the project directory, run <code className="font-mono text-ink">pnpm dev:agent</code>. Keep that terminal open while using GitIntent.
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
            Phase 3 is read-only. No Git commands that modify your repository are exposed.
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
