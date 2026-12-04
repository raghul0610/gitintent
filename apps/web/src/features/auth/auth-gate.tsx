import type { ReactNode } from "react";
import { useAuth } from "./auth-provider";
import { isSupabaseConfigured } from "./supabase";
import { LandingPage } from "./landing-page";

export function AuthGate({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (!isSupabaseConfigured) {
    return (
      <main className="grid min-h-screen place-items-center bg-canvas p-6 text-ink">
        <section className="w-full max-w-lg rounded-2xl border border-line bg-surface p-7">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-ink-muted">GitIntent · Cloud setup</p>
          <h1 className="mt-3 font-display text-2xl font-semibold">Supabase configuration required</h1>
          <p className="mt-3 text-sm leading-6 text-ink-secondary">Add the Supabase project URL and publishable key to <code>apps/web/.env.local</code>. These are public client values; never put a service-role or secret key in a Vite environment variable.</p>
          <pre className="mt-5 overflow-x-auto rounded-lg bg-canvas p-3 text-xs text-ink-secondary">{'VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...'}</pre>
        </section>
      </main>
    );
  }

  if (loading) {
    return <main className="grid min-h-screen place-items-center bg-canvas text-sm text-ink-secondary">Restoring your secure session…</main>;
  }

  if (!user) return <LandingPage />;
  return <>{children}</>;
}
