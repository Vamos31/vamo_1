"use client";

// 日程詳細の「結果」欄 (試合のみ)。登録済みならスコア・出場者・得点を、未登録ならその旨を表示する。

import Link from "next/link";
import { useCallback, useState } from "react";

import { ResultBadge } from "@/components/events/badges";
import { LoadError } from "@/components/LoadState";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { button, CARD } from "@/components/ui/styles";
import type { EventDetail } from "@/lib/api/events";
import { deleteMatch, getMatch, type MatchDetail } from "@/lib/api/matches";
import { useTeam } from "@/lib/contexts";
import { useLoad } from "@/lib/use-load";

function Names({ people }: { people: { name: string; is_former_member?: boolean }[] }) {
  return (
    <>
      {people.map((p, i) => (
        <span key={i}>
          {i > 0 && "、"}
          {p.name}
          {p.is_former_member && <span className="text-xs text-muted">(退会済み)</span>}
        </span>
      ))}
    </>
  );
}

function Result({ match, teamName }: { match: MatchDetail; teamName: string }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <ResultBadge result={match.result} />
        <p className="min-w-0 break-all">
          <span className="text-sm">{teamName}</span>{" "}
          <strong className="text-xl">
            {match.our_score} - {match.opponent_score}
          </strong>{" "}
          <span className="text-sm">{match.opponent}</span>
        </p>
      </div>

      <dl className="mt-3 divide-y divide-line text-sm">
        <div className="grid gap-1 py-2 sm:grid-cols-[6rem_1fr] sm:gap-4">
          <dt className="text-muted">得点</dt>
          <dd>
            {match.goals.length === 0 ? (
              <span className="text-muted">記録なし</span>
            ) : (
              <ul className="space-y-0.5">
                {match.goals.map((g, i) => (
                  <li key={i} className="break-words">
                    {g.minute !== null && <span className="mr-2 text-muted">{g.minute}分</span>}
                    {g.scorer.name}
                    {g.assist && <span className="text-muted">(アシスト {g.assist.name})</span>}
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
        <div className="grid gap-1 py-2 sm:grid-cols-[6rem_1fr] sm:gap-4">
          <dt className="text-muted">出場者 ({match.participants.length}人)</dt>
          <dd className="break-words">
            {match.participants.length === 0 ? <span className="text-muted">記録なし</span> : <Names people={match.participants} />}
          </dd>
        </div>
        {match.note && (
          <div className="grid gap-1 py-2 sm:grid-cols-[6rem_1fr] sm:gap-4">
            <dt className="text-muted">メモ</dt>
            <dd className="whitespace-pre-wrap break-words">{match.note}</dd>
          </div>
        )}
      </dl>
    </>
  );
}

export function MatchResultSection({ event, reload }: { event: EventDetail; reload: () => void }) {
  const team = useTeam();
  const isAdmin = team.role === "admin";
  const editHref = `/teams/${team.id}/events/${event.id}/result/edit`;
  const [deleting, setDeleting] = useState(false);

  // 結果が登録されているときだけ、詳細を取得する
  const registered = event.match !== null;
  const { data: match, error, reload: reloadMatch } = useLoad(
    useCallback(
      () => (registered ? getMatch(team.id, event.id) : Promise.resolve(null)),
      [registered, team.id, event.id],
    ),
  );

  return (
    <section className={`${CARD} mb-6 p-4`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">試合の結果</h2>
        {isAdmin && (
          <div className="flex gap-2">
            <Link href={editHref} className={button(registered ? "secondary" : "primary", "sm")}>
              {registered ? "結果を編集" : "結果を入力する"}
            </Link>
            {registered && (
              <button type="button" onClick={() => setDeleting(true)} className={button("dangerOutline", "sm")}>
                結果を削除
              </button>
            )}
          </div>
        )}
      </div>

      {!registered ? (
        <p className="text-sm text-muted">
          結果は未登録です。{isAdmin && "試合が終わったら、スコアや出場者、得点を入力してください。"}
        </p>
      ) : error ? (
        <LoadError message={error} onRetry={reloadMatch} />
      ) : !match ? (
        <p role="status" className="text-sm text-muted">
          読み込み中...
        </p>
      ) : (
        <Result match={match} teamName={team.name} />
      )}

      {deleting && (
        <ConfirmDialog
          title="試合結果を削除しますか?"
          message="スコア、出場者、得点の記録がすべて消え、成績からも除かれます。元に戻せません。"
          confirmLabel="削除する"
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            await deleteMatch(team.id, event.id);
            setDeleting(false);
            reload();
          }}
        />
      )}
    </section>
  );
}
