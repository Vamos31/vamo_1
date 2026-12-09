"use client";

// チームホーム。直近の日程と、自分の出欠を確認・回答する。

import Link from "next/link";
import { useCallback } from "react";

import { EventCard } from "@/components/events/EventCard";
import { MatchLine } from "@/components/events/badges";
import { LoadError, Loading } from "@/components/LoadState";
import { RoleBadge } from "@/components/RoleBadge";
import { EmptyState, PageHeader } from "@/components/ui/parts";
import { button, TEXT_LINK } from "@/components/ui/styles";
import { listEvents } from "@/lib/api/events";
import { useTeam } from "@/lib/contexts";
import { formatDate } from "@/lib/date";
import { useLoad } from "@/lib/use-load";

export default function TeamHomePage() {
  const team = useTeam();
  const isAdmin = team.role === "admin";
  const base = `/teams/${team.id}`;
  const { data, error, reload } = useLoad(useCallback(() => listEvents(team.id, { limit: 5 }), [team.id]));

  // 直近の試合結果 (なければ欄ごと出さない)。失敗しても、日程の表示は邪魔しない
  const { data: recent } = useLoad(
    useCallback(
      () => listEvents(team.id, { has_result: true, order: "desc", limit: 1 }).catch(() => null),
      [team.id],
    ),
  );
  const lastMatch = recent?.items[0];

  const unanswered =
    data?.items.filter((e) => e.my_status === null && !e.is_deadline_passed).length ?? 0;

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {team.name}
            <RoleBadge role={team.role} />
          </span>
        }
        description={`メンバー ${team.member_count} 人`}
        actions={
          isAdmin && (
            <Link href={`${base}/events/new`} className={button()}>
              日程を作る
            </Link>
          )
        }
      />

      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-bold">
          直近の日程
          {unanswered > 0 && <span className="ml-2 text-sm text-warning">未回答 {unanswered} 件</span>}
        </h2>
        <Link href={`${base}/events`} className={TEXT_LINK}>
          日程一覧を見る
        </Link>
      </div>

      {error ? (
        <LoadError message={error} onRetry={reload} />
      ) : !data ? (
        <Loading />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="これからの日程はありません"
          description={
            isAdmin ? "練習や試合を登録すると、メンバーが出欠を回答できます。" : "幹事が日程を登録すると、ここに表示されます。"
          }
        >
          {isAdmin && (
            <>
              <Link href={`${base}/events/new`} className={button()}>
                日程を作る
              </Link>
              {team.member_count === 1 && (
                <Link href={`${base}/invitations`} className={button("secondary")}>
                  メンバーを招待する
                </Link>
              )}
            </>
          )}
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {data.items.map((event) => (
            <EventCard key={event.id} event={event} onAnswered={reload} />
          ))}
        </ul>
      )}

      {lastMatch?.match && (
        <section aria-labelledby="last-result" className="mt-8">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="last-result" className="font-bold">
              直近の試合結果
            </h2>
            <Link href={`${base}/stats`} className={TEXT_LINK}>
              成績を見る
            </Link>
          </div>
          <Link
            href={`${base}/events/${lastMatch.id}`}
            className="block rounded-lg border border-line bg-surface px-4 py-3 hover:bg-accent-soft"
          >
            <p className="break-words font-bold">{lastMatch.title}</p>
            <p className="text-sm text-muted">{formatDate(lastMatch.starts_at)}</p>
            <p className="mt-1 text-sm">
              <MatchLine match={lastMatch.match} />
            </p>
          </Link>
        </section>
      )}
    </>
  );
}
