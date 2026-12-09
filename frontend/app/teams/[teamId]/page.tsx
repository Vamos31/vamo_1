"use client";

// チームホーム。直近の日程と、自分の出欠を確認・回答する。

import Link from "next/link";
import { useCallback } from "react";

import { EventCard } from "@/components/events/EventCard";
import { LoadError, Loading } from "@/components/LoadState";
import { RoleBadge } from "@/components/RoleBadge";
import { EmptyState, PageHeader } from "@/components/ui/parts";
import { button, TEXT_LINK } from "@/components/ui/styles";
import { listEvents } from "@/lib/api/events";
import { useTeam } from "@/lib/contexts";
import { useLoad } from "@/lib/use-load";

export default function TeamHomePage() {
  const team = useTeam();
  const isAdmin = team.role === "admin";
  const base = `/teams/${team.id}`;
  const { data, error, reload } = useLoad(useCallback(() => listEvents(team.id, { limit: 5 }), [team.id]));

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
    </>
  );
}
