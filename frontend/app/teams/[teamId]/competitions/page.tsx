"use client";

// 大会の一覧。リーグ戦や大会ごとに、試合の数と戦績を見られる。

import Link from "next/link";
import { useCallback } from "react";

import { LoadError, Loading } from "@/components/LoadState";
import { EmptyState, PageHeader } from "@/components/ui/parts";
import { button, CARD } from "@/components/ui/styles";
import { listCompetitions } from "@/lib/api/competitions";
import { useTeam } from "@/lib/contexts";
import { formatDayRange } from "@/lib/date";
import { useLoad } from "@/lib/use-load";

export default function CompetitionsPage() {
  const team = useTeam();
  const isAdmin = team.role === "admin";
  const base = `/teams/${team.id}/competitions`;
  const { data, error, reload } = useLoad(useCallback(() => listCompetitions(team.id), [team.id]));

  return (
    <>
      <PageHeader
        title="大会"
        description="リーグ戦や大会ごとに、試合と成績をまとめて見られます。"
        actions={
          isAdmin && (
            <Link href={`${base}/new`} className={button()}>
              大会を作る
            </Link>
          )
        }
      />

      {error ? (
        <LoadError message={error} onRetry={reload} />
      ) : !data ? (
        <Loading />
      ) : data.length === 0 ? (
        <EmptyState
          title="大会はまだありません"
          description={
            isAdmin
              ? "大会を作り、試合の日程をその大会に入れると、大会ごとに日程と成績を見られます。"
              : "幹事が大会を登録すると、ここに表示されます。"
          }
        >
          {isAdmin && (
            <Link href={`${base}/new`} className={button()}>
              大会を作る
            </Link>
          )}
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {data.map((c) => {
            const period = formatDayRange(c.starts_on, c.ends_on);
            return (
              <li key={c.id} className={`${CARD} overflow-hidden`}>
                <Link href={`${base}/${c.id}`} className="block px-4 py-3 hover:bg-accent-soft">
                  <p className="break-words font-bold">{c.name}</p>
                  {period && <p className="text-sm text-muted">{period}</p>}
                  <p className="mt-1 flex flex-wrap gap-x-4 text-sm">
                    <span>試合 {c.event_count} 件</span>
                    {c.played > 0 ? (
                      <span>
                        {c.wins}勝 {c.draws}分 {c.losses}敗 (得点 {c.goals_for} / 失点 {c.goals_against})
                      </span>
                    ) : (
                      <span className="text-muted">結果の登録された試合はまだありません</span>
                    )}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
