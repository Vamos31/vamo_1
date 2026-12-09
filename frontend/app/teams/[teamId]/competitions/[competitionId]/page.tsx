"use client";

// 大会の詳細。その大会の戦績、選手ごとの成績、試合の一覧。

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

import { EventCard } from "@/components/events/EventCard";
import { LoadError, Loading } from "@/components/LoadState";
import { PlayerTable, TeamRecord } from "@/components/stats/StatsParts";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { EmptyState, PageHeader } from "@/components/ui/parts";
import { button, TEXT_LINK } from "@/components/ui/styles";
import { deleteCompetition, getCompetition } from "@/lib/api/competitions";
import { listEvents } from "@/lib/api/events";
import { getPlayerStats } from "@/lib/api/stats";
import { useSession, useTeam } from "@/lib/contexts";
import { formatDayRange } from "@/lib/date";
import { useCompetitionId } from "@/lib/use-competition-id";
import { useLoad } from "@/lib/use-load";

export default function CompetitionDetailPage() {
  const router = useRouter();
  const team = useTeam();
  const { user } = useSession();
  const competitionId = useCompetitionId();
  const isAdmin = team.role === "admin";
  const base = `/teams/${team.id}/competitions`;
  const [deleting, setDeleting] = useState(false);

  const { data, error, reload } = useLoad(
    useCallback(async () => {
      const [competition, events, players] = await Promise.all([
        getCompetition(team.id, competitionId),
        // この大会の試合を、日付の古い順に全部 (開始位置を指定して、「今後」の既定を外す)
        listEvents(team.id, { competition_id: competitionId, from: "2000-01-01", order: "asc", limit: 200 }),
        getPlayerStats(team.id, undefined, competitionId),
      ]);
      return { competition, events: events.items, players };
    }, [team.id, competitionId]),
  );

  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <Loading />;

  const { competition, events, players } = data;
  const period = formatDayRange(competition.starts_on, competition.ends_on);
  const addHref = `/teams/${team.id}/events/new?competition=${competition.id}`;

  return (
    <>
      <p className="mb-2">
        <Link href={base} className={TEXT_LINK}>
          大会一覧へ戻る
        </Link>
      </p>
      <PageHeader
        title={competition.name}
        description={period ?? undefined}
        actions={
          isAdmin && (
            <>
              <Link href={addHref} className={button()}>
                試合を追加
              </Link>
              <Link href={`${base}/${competition.id}/edit`} className={button("secondary")}>
                編集
              </Link>
              <button type="button" onClick={() => setDeleting(true)} className={button("dangerOutline")}>
                削除
              </button>
            </>
          )
        }
      />
      {competition.note && <p className="mb-4 whitespace-pre-wrap break-words text-sm">{competition.note}</p>}

      <section aria-labelledby="competition-record" className="mb-6">
        <h2 id="competition-record" className="mb-2 font-bold">
          この大会の戦績
        </h2>
        {competition.played === 0 ? (
          <p className="text-sm text-muted">結果が登録された試合がまだないため、集計はありません。</p>
        ) : (
          <>
            <TeamRecord summary={competition} />
            {players.length > 0 && (
              <div className="mt-4">
                <h3 className="mb-2 text-sm font-bold">選手ごとの成績</h3>
                <PlayerTable players={players} myId={user.id} />
              </div>
            )}
          </>
        )}
      </section>

      <section aria-labelledby="competition-events">
        <h2 id="competition-events" className="mb-2 font-bold">
          試合 ({events.length}件)
        </h2>
        {events.length === 0 ? (
          <EmptyState
            title="この大会に入っている試合はありません"
            description={
              isAdmin
                ? "「試合を追加」から作るか、既存の試合の編集画面で、大会を選んでください。"
                : "幹事が試合を追加すると、ここに表示されます。"
            }
          />
        ) : (
          <ul className="space-y-3">
            {events.map((event) => (
              <EventCard key={event.id} event={event} onAnswered={reload} />
            ))}
          </ul>
        )}
      </section>

      {deleting && (
        <ConfirmDialog
          title="この大会を削除しますか?"
          message={
            <>
              「{competition.name}」を削除します。
              {competition.event_count > 0
                ? `入っている試合 ${competition.event_count} 件は削除されず、「大会なし」に戻ります。`
                : "入っている試合はありません。"}
              大会の名前や期間は元に戻せません。
            </>
          }
          confirmLabel="削除する"
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            await deleteCompetition(team.id, competition.id);
            router.replace(base);
          }}
        />
      )}
    </>
  );
}
