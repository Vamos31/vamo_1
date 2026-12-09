"use client";

// チーム作成画面。作った人は幹事になる。

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";

import { TextField } from "@/components/auth/TextField";
import { ApiError } from "@/lib/api/client";
import { createTeam } from "@/lib/api/teams";

const LOGIN_PATH = "/login?next=/teams/new";

export default function NewTeamPage() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault(); // ブラウザ標準の送信 (ページの再読み込み) を止める
    setNameError("");
    setFormError("");
    setSubmitting(true);

    try {
      const team = await createTeam(name);
      router.push(`/teams/${team.id}`); // 作ったチームのホームへ
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace(LOGIN_PATH); // 入力中にセッションが切れた場合
        return;
      }
      if (error instanceof ApiError && error.status === 422) {
        setNameError("チーム名は 1〜50 文字で入力してください");
      } else {
        setFormError(error instanceof ApiError ? error.message : "エラーが発生しました");
      }
      setSubmitting(false); // 成功時は画面が移動するので、失敗時だけボタンを戻す
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 text-center text-2xl font-bold">チームを作る</h1>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {formError && (
            <p role="alert" className="rounded-md border border-red-600 px-3 py-2 text-sm text-red-600">
              {formError}
            </p>
          )}

          <TextField
            label="チーム名"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={nameError}
            placeholder="例: FC さくら"
            autoComplete="off"
            autoFocus
            maxLength={50}
            required
          />

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {submitting ? "作成中..." : "作成する"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm">
          <Link href="/teams" className="text-emerald-600 underline">
            チーム選択に戻る
          </Link>
        </p>
      </div>
    </main>
  );
}
