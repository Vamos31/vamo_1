"use client";

// 全画面共通のヘッダ: アプリ名、チーム名 (複数所属なら切り替え)、ユーザー名、ログアウト。

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";

import { ApiError, apiFetch } from "@/lib/api/client";
import type { TeamListItem } from "@/lib/api/teams";
import type { User } from "@/lib/contexts";

type Props = {
  user: User | null; // 読み込み中は null
  teams: TeamListItem[];
};

export function AppHeader({ user, teams }: Props) {
  const router = useRouter();
  const { teamId } = useParams<{ teamId?: string }>(); // チーム内の画面でだけ値が入る
  const current = teams.find((team) => String(team.id) === teamId);

  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");

  async function handleLogout() {
    setError("");
    setLoggingOut(true);

    try {
      await apiFetch("/auth/logout", { method: "POST" });
      router.replace("/login");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "エラーが発生しました");
      setLoggingOut(false);
    }
  }

  return (
    <header className="border-b border-gray-500/30">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <Link href="/teams" className="font-bold text-emerald-600">
          チーム運営管理
        </Link>

        {current && teams.length > 1 ? (
          <select
            aria-label="チームを切り替える"
            value={current.id}
            onChange={(e) => router.push(`/teams/${e.target.value}`)}
            className="max-w-48 truncate rounded-md border border-gray-400 bg-background px-2 py-1 text-sm"
          >
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        ) : (
          current && <span className="max-w-48 truncate text-sm font-medium">{current.name}</span>
        )}

        {/* チーム内の画面から、一覧 (チームの作成もここから) へ戻る入口 */}
        {teamId && (
          <Link href="/teams" className="text-sm text-emerald-600 underline">
            チーム一覧
          </Link>
        )}

        <div className="ml-auto flex items-center gap-3 text-sm">
          {user && (
            <>
              <span className="hidden max-w-40 truncate sm:inline">{user.name} さん</span>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="rounded-md border border-gray-400 px-3 py-1 hover:bg-gray-500/10 disabled:opacity-50"
              >
                {loggingOut ? "ログアウト中..." : "ログアウト"}
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="px-4 pb-2 text-right text-sm text-red-600">
          {error}
        </p>
      )}
    </header>
  );
}
