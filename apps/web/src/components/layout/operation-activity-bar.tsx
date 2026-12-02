import { useEffect, useState } from "react";
import { supabase } from "../../features/auth/supabase";
import { useAuth } from "../../features/auth/auth-provider";

type OperationStatus = "queued" | "preparing" | "awaiting_approval" | "running" | "verifying" | "completed" | "failed" | "rejected";
interface OperationEvent {
  id: string;
  run_id: string;
  sequence: number;
  status: OperationStatus;
  step: string;
  message: string;
  created_at: string;
}

const activeStatuses = new Set<OperationStatus>(["queued", "preparing", "awaiting_approval", "running", "verifying"]);

function statusLabel(status: OperationStatus) {
  return status.replaceAll("_", " ");
}

export function OperationActivityBar() {
  const { user } = useAuth();
  const [events, setEvents] = useState<OperationEvent[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase || !user) {
      setEvents([]);
      return;
    }

    let mounted = true;
    const client = supabase;
    void client
      .from("cloud_operation_events")
      .select("id, run_id, sequence, status, step, message, created_at")
      .order("created_at", { ascending: false })
      .limit(8)
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) setLoadError(error.message);
        else setEvents((data ?? []) as OperationEvent[]);
      });

    const channel = client
      .channel(`cloud-operation-events:${user.id}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "cloud_operation_events",
        filter: `user_id=eq.${user.id}`
      }, (payload) => {
        const next = payload.new as OperationEvent;
        if (!mounted) return;
        setEvents((current) => [next, ...current.filter((event) => event.id !== next.id)].slice(0, 8));
      })
      .subscribe();

    return () => {
      mounted = false;
      void client.removeChannel(channel);
    };
  }, [user?.id]);

  const latest = events[0];
  if (!latest && !loadError) return null;

  return (
    <section aria-label="Cloud operation activity" className="mb-5 rounded-xl border border-line bg-surface px-4 py-3">
      {latest ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${activeStatuses.has(latest.status) ? "animate-pulse bg-accent" : latest.status === "failed" ? "bg-danger" : "bg-success"}`} />
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">{statusLabel(latest.status)}</span>
              <span className="text-xs text-ink-muted">·</span>
              <span className="text-xs font-medium text-ink-secondary">{latest.step}</span>
            </div>
            <p className="mt-1 truncate text-sm text-ink">{latest.message}</p>
          </div>
          <span className="shrink-0 text-[10px] text-ink-muted">{new Date(latest.created_at).toLocaleTimeString()}</span>
        </div>
      ) : (
        <p role="status" className="text-xs text-ink-muted">Cloud activity is temporarily unavailable: {loadError}</p>
      )}
      {events.length > 1 ? (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-2">
          {events.slice(1, 4).map((event) => (
            <span key={event.id} className="text-[10px] text-ink-muted">{event.step}: {event.message}</span>
          ))}
        </div>
      ) : null}
    </section>
  );
}
