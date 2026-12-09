"use client";

// 成績画面と大会の詳細画面で共通の、戦績の表示と選手別の表。

import { useState } from "react";

import { CARD } from "@/components/ui/styles";
import type { PlayerStat, TeamStats } from "@/lib/api/stats";

type SortKey = "goals" | "appearances";

// 試合数、勝・分・負、総得点、総失点
export function TeamRecord({ summary }: { summary: TeamStats }) {
  return (
    <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-line bg-line text-center sm:grid-cols-6">
      {[
        ["試合", summary.played],
        ["勝", summary.wins],
        ["分", summary.draws],
        ["負", summary.losses],
        ["総得点", summary.goals_for],
        ["総失点", summary.goals_against],
      ].map(([label, value]) => (
        <div key={label} className="bg-surface px-1 py-3">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="text-xl font-bold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PlayerTable({ players, myId }: { players: PlayerStat[]; myId: number }) {
  // 初めは得点の多い順 (API の並び)。出場回数の順にも並べ替えられる
  const [sort, setSort] = useState<SortKey>("goals");
  const rows =
    sort === "goals"
      ? players
      : [...players].sort((a, b) => b.appearances - a.appearances || b.goals - a.goals || a.user_id - b.user_id);

  const sortButton = (key: SortKey, label: string) => (
    <button
      type="button"
      onClick={() => setSort(key)}
      aria-pressed={sort === key}
      className={`rounded-md border px-3 py-1.5 text-sm ${
        sort === key ? "border-accent bg-accent-soft font-bold text-accent" : "border-line bg-surface hover:bg-accent-soft"
      }`}
    >
      {label}
    </button>
  );

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">並べ替え:</span>
        {sortButton("goals", "得点の多い順")}
        {sortButton("appearances", "出場回数の多い順")}
      </div>
      <div className={`${CARD} overflow-x-auto`}>
        <table className="w-full text-sm">
          <caption className="sr-only">選手ごとの得点、アシスト、出場回数</caption>
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th scope="col" className="whitespace-nowrap px-2 py-2 font-medium sm:px-3">
                順位
              </th>
              <th scope="col" className="px-2 py-2 font-medium sm:px-3">
                名前
              </th>
              <th scope="col" className="whitespace-nowrap px-2 py-2 text-right font-medium sm:px-3">
                得点
              </th>
              <th scope="col" className="whitespace-nowrap px-2 py-2 text-right font-medium sm:px-3">
                アシスト
              </th>
              <th scope="col" className="whitespace-nowrap px-2 py-2 text-right font-medium sm:px-3">
                出場
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((p) => (
              <tr key={p.user_id} className={p.user_id === myId ? "bg-accent-soft" : undefined}>
                <td className="px-2 py-2 sm:px-3">{p.goal_rank}</td>
                <th scope="row" className="px-2 py-2 text-left font-normal sm:px-3">
                  <span className="break-all">{p.name}</span>
                  {p.user_id === myId && <span className="ml-1 whitespace-nowrap text-xs text-muted">(あなた)</span>}
                  {p.is_former_member && <span className="ml-1 text-xs text-muted">退会済み</span>}
                </th>
                <td className="px-2 py-2 text-right font-bold sm:px-3">{p.goals}</td>
                <td className="px-2 py-2 text-right sm:px-3">{p.assists}</td>
                <td className="px-2 py-2 text-right sm:px-3">{p.appearances}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">順位は得点の多い順です。試合に出場した記録のある選手だけを表示しています。</p>
    </>
  );
}
