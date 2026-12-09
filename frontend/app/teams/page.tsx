"use client";

// チーム選択画面。所属チームの一覧と、チーム作成への入口。
// ログインの確認とヘッダは layout.tsx が行う。

import Link from "next/link";

import { RoleBadge } from "@/components/RoleBadge";
import { useSession } from "@/lib/contexts";

const CREATE_BUTTON =
  "inline-block rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800";

export default function TeamsPage() {
  const { teams } = useSession();

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8">
      <h1 className="mb-4 text-2xl font-bold">チーム選択</h1>

      {teams.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-500/40 px-6 py-10 text-center">
          <p className="mb-1 font-bold">まだチームに所属していません</p>
          <p className="mb-6 text-sm text-gray-500">
            チームを作るか、招待リンクを受け取った場合はそのリンクを開いて参加してください。
          </p>
          <Link href="/teams/new" className={CREATE_BUTTON}>
            チームを作る
          </Link>
        </div>
      ) : (
        <>
          <ul className="mb-6 space-y-2">
            {teams.map((team) => (
              <li key={team.id}>
                <Link
                  href={`/teams/${team.id}`}
                  className="flex items-center gap-3 rounded-lg border border-gray-500/30 px-4 py-4 hover:border-emerald-600 hover:bg-emerald-600/5"
                >
                  <span className="min-w-0 flex-1 break-words font-bold">{team.name}</span>
                  <RoleBadge role={team.role} />
                  <span aria-hidden="true" className="text-gray-500">
                    ›
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/teams/new" className={CREATE_BUTTON}>
            チームを作る
          </Link>
        </>
      )}
    </main>
  );
}
