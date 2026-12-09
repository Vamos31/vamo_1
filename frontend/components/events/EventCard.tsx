"use client";

// 日程 1 件分。ホームと日程一覧で使う。締切前なら、ここから直接出欠を回答できる。

import Link from "next/link";
import { useState } from "react";

import { AttendanceButtons } from "@/components/events/AttendanceButtons";
import { CountsLine, MatchLine, TypeBadge, WarningBadge } from "@/components/events/badges";
import { CARD } from "@/components/ui/styles";
import { errorMessage } from "@/lib/api/client";
import { answerAttendance, STATUSES, type AttendanceStatus, type EventListItem } from "@/lib/api/events";
import { useSession } from "@/lib/contexts";
import { formatDateTime, formatPeriod } from "@/lib/date";

export function EventCard({ event, onAnswered }: { event: EventListItem; onAnswered: () => void }) {
  const { user } = useSession();
  // 保存中の選択。一覧を取り直して event が新しくなるまで表示し続ける (ボタンが一瞬戻らないように)
  const [pending, setPending] = useState<{ status: AttendanceStatus; source: EventListItem } | null>(null);
  const saving = pending?.source === event ? pending.status : null;
  const [error, setError] = useState("");

  // 過去の日程では、押し間違いを防ぐためにボタンを出さない
  const past = event.is_past;
  const canQuickAnswer = !past && !event.is_deadline_passed;
  const needsAnswer = canQuickAnswer && event.my_status === null;
  const mine = STATUSES.find((s) => s.value === event.my_status);

  async function answer(status: AttendanceStatus) {
    setPending({ status, source: event });
    setError("");
    try {
      // コメントは詳細画面で入力したものを残す
      await answerAttendance(event.team_id, event.id, user.id, status, event.my_comment);
    } catch (e) {
      setError(errorMessage(e));
      setPending(null);
    }
    onAnswered(); // 失敗した場合 (締切を過ぎたなど) も、最新の状態にする
  }

  return (
    <li className={`${CARD} overflow-hidden ${needsAnswer ? "border-l-4 border-l-warning" : ""}`}>
      <Link href={`/teams/${event.team_id}/events/${event.id}`} className="block px-4 py-3 hover:bg-accent-soft">
        <div className="flex flex-wrap items-center gap-2">
          <TypeBadge type={event.type} />
          <span className="min-w-0 break-words font-bold">{event.title}</span>
          {needsAnswer && <WarningBadge>未回答</WarningBadge>}
          {!past && event.is_deadline_soon && <WarningBadge>締切間近</WarningBadge>}
        </div>
        <p className="mt-1 text-sm">{formatPeriod(event.starts_at, event.ends_at)}</p>
        {event.location && <p className="break-words text-sm text-muted">{event.location}</p>}
        {event.competition && <p className="break-words text-sm text-muted">大会: {event.competition.name}</p>}
        {event.match && (
          <p className="mt-1 text-sm">
            <MatchLine match={event.match} />
          </p>
        )}
        {!event.match && event.type === "match" && past && (
          <p className="mt-1 text-sm text-muted">結果は未登録です</p>
        )}
        <p className="mt-1 flex flex-wrap gap-x-4 text-xs text-muted">
          <CountsLine counts={event.counts} />
          {!past && event.attendance_deadline && (
            <span>
              {event.is_deadline_passed
                ? "回答は締め切りました"
                : `締切 ${formatDateTime(event.attendance_deadline)}`}
            </span>
          )}
        </p>
      </Link>

      <div className="flex flex-col gap-2 border-t border-line px-4 py-2 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-sm">
          あなたの出欠: <strong>{mine ? `${mine.mark} ${mine.label}` : "未回答"}</strong>
        </span>
        {canQuickAnswer && (
          <AttendanceButtons value={saving ?? event.my_status} onSelect={answer} disabled={saving !== null} />
        )}
      </div>
      {error && (
        <p role="alert" className="px-4 pb-2 text-sm text-danger">
          {error}
        </p>
      )}
    </li>
  );
}
