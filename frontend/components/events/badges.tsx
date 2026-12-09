import { EVENT_TYPE_LABELS, STATUSES, type Counts, type EventType } from "@/lib/api/events";

export function TypeBadge({ type }: { type: EventType }) {
  // 試合は目に留まるように塗り、それ以外は枠だけにする
  const style = type === "match" ? "border-accent bg-accent text-on-accent" : "border-line text-muted";
  return (
    <span className={`shrink-0 rounded border px-1.5 py-0.5 text-xs font-medium ${style}`}>
      {EVENT_TYPE_LABELS[type]}
    </span>
  );
}

export function WarningBadge({ children }: { children: string }) {
  return (
    <span className="shrink-0 rounded border border-warning/40 bg-warning-soft px-1.5 py-0.5 text-xs font-medium text-warning">
      {children}
    </span>
  );
}

// ○ 8  △ 2  × 1  未回答 7
export function CountsLine({ counts }: { counts: Counts }) {
  return (
    <span className="inline-flex flex-wrap gap-x-3">
      {STATUSES.map((status) => (
        <span key={status.value}>
          <span aria-hidden="true">{status.mark}</span>
          <span className="sr-only">{status.label}</span> {counts[status.value]}
        </span>
      ))}
      <span>未回答 {counts.unanswered}</span>
    </span>
  );
}
