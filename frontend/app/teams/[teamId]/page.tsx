"use client";

// チームホーム (仮)。直近の日程と出欠は Step 5・6 で追加する。

import { RoleBadge } from "@/components/RoleBadge";
import { useTeam } from "@/lib/contexts";

export default function TeamHomePage() {
  const team = useTeam();

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 break-words text-2xl font-bold">{team.name}</h1>
        <RoleBadge role={team.role} />
      </div>

      <dl className="mb-6 rounded-lg border border-gray-500/30 p-4">
        <dt className="text-sm text-gray-500">メンバー</dt>
        <dd className="text-2xl font-bold">{team.member_count} 人</dd>
      </dl>

      <section className="rounded-lg border border-dashed border-gray-500/40 p-6 text-center">
        <h2 className="mb-1 font-bold">直近の日程</h2>
        <p className="text-sm text-gray-500">日程の機能は準備中です。</p>
      </section>
    </>
  );
}
