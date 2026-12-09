import { EVENT_TYPE_LABELS, STATUSES, type Counts, type EventType } from "@/lib/api/events";
import { RESULT_LABELS, type MatchResult, type MatchSummary } from "@/lib/api/matches";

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

// 勝・分・負。色だけに頼らず、文字でも区別できるようにする
export function ResultBadge({ result }: { result: MatchResult }) {
  const style = {
    win: "border-accent/40 bg-accent-soft text-accent",
    draw: "border-line text-muted",
    lose: "border-line bg-background text-foreground",
  }[result];

  return (
    <span className={`shrink-0 rounded border px-1.5 py-0.5 text-xs font-bold ${style}`}>
      {RESULT_LABELS[result]}
    </span>
  );
}

// 勝 3-1 FC ライバル
export function MatchLine({ match }: { match: MatchSummary }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <ResultBadge result={match.result} />
      <span className="font-bold">
        {match.our_score} - {match.opponent_score}
      </span>
      <span className="break-all">vs {match.opponent}</span>
    </span>
  );
}
