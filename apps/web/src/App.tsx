import { ArrowUpRight, GitBranch, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "./components/ui/button";
import { Icon } from "./components/ui/icon";
import { Surface } from "./components/ui/surface";

const principles = [
  {
    icon: GitBranch,
    title: "Repository-aware",
    description: "Plans are grounded in inspected Git state, not assumptions."
  },
  {
    icon: ShieldCheck,
    title: "Approval-first",
    description: "No state-changing operation runs without explicit approval."
  },
  {
    icon: Sparkles,
    title: "Intent-driven",
    description: "Describe the outcome. GitIntent works out a validated path."
  }
];

export default function App() {
  return (
    <main className="min-h-screen overflow-hidden bg-canvas text-ink">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_-20%,rgba(185,160,255,0.12),transparent_55%)]" />
      <div className="relative mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6 py-8 sm:px-10">
        <header className="flex items-center justify-between">
          <a href="/" className="flex items-center gap-3" aria-label="GitIntent home">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-surface text-accent">
              <Icon name="git-branch" size="lg" />
            </span>
            <span className="font-display text-2xl font-bold tracking-tight">GitIntent</span>
          </a>
          <span className="rounded-full border border-line bg-surface/80 px-3 py-1.5 font-mono text-[11px] text-ink-secondary">
            FOUNDATION / PHASE 01
          </span>
        </header>

        <section className="flex flex-1 flex-col justify-center py-20">
          <div className="mb-5 inline-flex w-fit items-center gap-2 rounded-full border border-accent/20 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent">
            <Sparkles size={14} />
            A more deliberate way to work with Git
          </div>
          <h1 className="max-w-3xl font-display text-5xl font-bold leading-[1.05] tracking-tight sm:text-7xl">
            Say what you want.
            <span className="block text-accent">Understand what happens.</span>
          </h1>
          <p className="mt-7 max-w-2xl text-base leading-7 text-ink-secondary sm:text-lg">
            GitIntent turns repository intent into a clear, reviewable execution plan.
            Inspect first. Approve every change. Verify the result.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Button onClick={() => document.getElementById("principles")?.scrollIntoView({ behavior: "smooth" })}>
              Explore the principles <ArrowUpRight size={16} />
            </Button>
            <span className="font-mono text-xs text-ink-muted">No repository connected yet</span>
          </div>

          <div id="principles" className="mt-20 grid gap-3 md:grid-cols-3">
            {principles.map(({ icon: PrincipleIcon, title, description }) => (
              <Surface key={title} className="p-5">
                <span className="mb-5 grid h-10 w-10 place-items-center rounded-lg bg-surface-hover text-accent">
                  <PrincipleIcon size={19} strokeWidth={1.8} />
                </span>
                <h2 className="text-sm font-semibold">{title}</h2>
                <p className="mt-2 text-sm leading-6 text-ink-secondary">{description}</p>
              </Surface>
            ))}
          </div>
        </section>

        <footer className="flex flex-col gap-2 border-t border-line pt-5 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between">
          <span>Built around clarity, control, and verifiable operations.</span>
          <span className="font-mono">GITINTENT · 0.1.0</span>
        </footer>
      </div>
    </main>
  );
}