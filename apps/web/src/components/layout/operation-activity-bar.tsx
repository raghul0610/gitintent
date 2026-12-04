import { useEffect, useState } from "react";
import { supabase } from "../../features/auth/supabase";
import type { CloudOperationEvent } from "@gitintent/shared-contracts";
import { useAuth } from "../../features/auth/auth-provider";

type OperationStatus = CloudOperationEvent["status"];

const activeStatuses = new Set<OperationStatus>(["queued", "preparing", "awaiting_approval", "running", "verifying"]);

function statusLabel(status: OperationStatus) {
  return status.replaceAll("_", " ");
}

export function OperationActivityBar() {
  const { user } = useAuth();
  const [events, setEvents] = useState<CloudOperationEvent[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase || !user) {
      setEvents([]);
      return;
    }

    let mounted = true;
    setLoadError(null);
    const client = supabase;
    void client
      .from("cloud_operation_events")
      .select("id, run_id, sequence, status, step, message, created_at")
      .order("created_at", { ascending: false })
      .limit(8)
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) setLoadError(error.message);
        else setEvents((data ?? []) as CloudOperationEvent[]);
      });

    const channel = client
      .channel(`cloud-operation-events:${user.id}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "cloud_operation_events",
        filter: `user_id=eq.${user.id}`
      }, (payload) => {
        const next = payload.new as CloudOperationEvent;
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
    <section aria-label="Cloud operation activity" className="mb-0 rounded-lg border border-line bg-surface px-2.5 py-2">
      {latest ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${activeStatuses.has(latest.status) ? "animate-pulse bg-accent" : latest.status === "failed" ? "bg-danger" : "bg-success"}`} />
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">{statusLabel(latest.status)}</span>
              <span className="text-xs text-ink-muted">·</span>
              <span className="text-xs font-medium text-ink-secondary">{latest.step}</span>
            </div>
            <p className="mt-1 break-words text-xs leading-4 text-ink">{latest.message}</p>
          </div>
          <span className="shrink-0 text-[10px] text-ink-muted">{new Date(latest.created_at).toLocaleTimeString()}</span>
        </div>
      ) : (
        <p role="status" className="text-xs text-ink-muted">Cloud activity is temporarily unavailable: {loadError}</p>
      )}
      {events.length > 1 ? (
        <div className="mt-2 grid gap-1 border-t border-line pt-2">
          {events.slice(1, 4).map((event) => (
            <span key={event.id} className="break-words text-[10px] leading-4 text-ink-muted">{event.step}: {event.message}</span>
          ))}
        </div>
      ) : null}
    </section>
  );
}
