import { useEffect, useState } from "react";
import { useAuth } from "./auth-provider";

export function GitHubAppCallback() {
  const { session } = useAuth();
  const [message, setMessage] = useState("Verifying GitHub App installation…");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const installationId = Number(params.get("installation_id"));
    const state = params.get("state") ?? "";
    if (!session?.access_token) { setMessage("Your GitIntent session is missing. Return to the app and sign in again."); return; }
    if (!Number.isSafeInteger(installationId) || installationId <= 0 || !state) { setMessage("The GitHub installation response is incomplete. Start installation again from GitIntent."); return; }
    // Never accept installation_id alone; the backend must verify the user/app relationship.
    setMessage("Installation callback received. Backend-side installation verification and OAuth user-token binding must be enabled before this installation can be trusted.");
  }, [session?.access_token]);
  return <main className="grid min-h-screen place-items-center bg-canvas p-6 text-ink"><section className="w-full max-w-lg rounded-2xl border border-line bg-surface p-7"><p className="font-mono text-xs uppercase tracking-[0.18em] text-ink-muted">GitIntent Cloud</p><h1 className="mt-3 font-display text-2xl font-semibold">GitHub App installation</h1><p role="status" className="mt-3 text-sm leading-6 text-ink-secondary">{message}</p><a href="/" className="mt-6 inline-flex rounded-lg border border-line px-4 py-2 text-sm">Return to GitIntent</a></section></main>;
}
