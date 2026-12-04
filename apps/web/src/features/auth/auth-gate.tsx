import type { ReactNode } from "react";
import { useAuth } from "./auth-provider";
import { isSupabaseConfigured } from "./supabase";
import { LandingPage } from "./landing-page";

export function AuthGate({ children }: { children: ReactNode }) {
  const { user, loading, error, signInWithGitHub } = useAuth();

  if (!isSupabaseConfigured) {
    return <LandingPage />;
  }

  if (loading) {
    return <main className="grid min-h-screen place-items-center bg-canvas text-sm text-ink-secondary">Restoring your secure session…</main>;
  }

  if (!user) {
    return (
      <main className="grid min-h-screen place-items-center bg-canvas p-6 text-ink">
        <section className="w-full max-w-md rounded-2xl border border-line bg-surface p-8 shadow-xl">
          <div className="grid h-11 w-11 place-items-center rounded-xl border border-accent/30 bg-accent/10 text-accent">
            <span className="font-display text-xl font-bold">G</span>
          </div>
          <p className="mt-6 font-mono text-xs uppercase tracking-[0.18em] text-ink-muted">Intent-driven Git workspace</p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">Welcome to GitIntent</h1>
          <p className="mt-3 text-sm leading-6 text-ink-secondary">Sign in with GitHub to establish your identity. Repository access and Git operations will be granted separately through a GitHub App installation.</p>
          <Button className="mt-7 w-full" size="lg" onClick={() => void signInWithGitHub().catch(() => undefined)}>
            Continue with GitHub
          </Button>
          {error ? <p role="alert" className="mt-4 text-sm text-danger">{error}</p> : null}
          <p className="mt-5 text-xs leading-5 text-ink-muted">GitHub sign-in does not grant GitIntent repository write access. Mutations remain approval-gated.</p>
        </section>
      </main>
    );
  }

  return <>{children}</>;
}
