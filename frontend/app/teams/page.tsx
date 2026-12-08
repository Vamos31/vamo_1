"use client";

// チーム選択画面 (仮)。ユーザー名の表示とログアウトだけ。

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ApiError, apiFetch } from "@/lib/api/client";

// GET /me が返すデータの形
type User = {
  id: number;
  name: string;
  email: string;
};

export default function TeamsPage() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null); // null は「まだ取得できていない」
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  // 画面を開いたときに、ログイン中のユーザーを取得する
  useEffect(() => {
    apiFetch<User>("/me")
      .then((data) => setUser(data))
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) {
          // 未ログイン。ログイン後にこの画面へ戻れるよう next を付ける
          router.replace("/login?next=/teams");
        } else {
          setError(e instanceof ApiError ? e.message : "エラーが発生しました");
        }
      });
  }, [router]);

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

  // ユーザーを取得できるまでは、画面の中身を出さない
  if (!user) {
    return <main className="p-6">{error || "読み込み中..."}</main>;
  }

  return (
    <>
      <header className="flex items-center justify-between gap-4 border-b border-gray-300 px-4 py-3">
        <span className="font-bold">チーム運営管理</span>
        <div className="flex items-center gap-3 text-sm">
          <span>{user.name} さん</span>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="rounded-md border border-gray-400 px-3 py-1 hover:bg-gray-500/10 disabled:opacity-50"
          >
            ログアウト
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl px-4 py-8">
        <h1 className="mb-4 text-2xl font-bold">チーム選択</h1>
        {error && (
          <p role="alert" className="mb-4 text-sm text-red-600">
            {error}
          </p>
        )}
        <p className="text-sm">チームの一覧と作成は、これから実装します。</p>
      </main>
    </>
  );
}
