"use client"; // 入力やボタン操作がある画面は、ブラウザ側で動かす

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type SubmitEvent } from "react";

import { TextField } from "@/components/auth/TextField";
import { afterLoginPath } from "@/lib/after-login";
import { ApiError, apiFetch } from "@/lib/api/client";

function SignupForm() {
  const router = useRouter();
  const next = useSearchParams().get("next");

  // 画面の状態。値が変わると、画面が自動で描き直される
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // 画面を開いたときに 1 回確認し、ログイン済みなら /teams へ移動する
  useEffect(() => {
    apiFetch("/me")
      .then(() => router.replace("/teams"))
      .catch(() => {}); // 未ログイン (401) なら、そのまま登録画面を表示する
  }, [router]);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault(); // ブラウザ標準の送信 (ページの再読み込み) を止める
    setFormError("");
    setSubmitting(true);

    try {
      await apiFetch("/auth/login", { method: "POST", body: { email, password } });
      router.push(await afterLoginPath(next));
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : "エラーが発生しました");
      setSubmitting(false); // 成功時は画面が移動するので、失敗時だけボタンを戻す
    }
  }

  const SignupHref = next ? `/signup?next=${encodeURIComponent(next)}` : "/signup";

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 text-center text-2xl font-bold">ログイン</h1>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {formError && (
            <p role="alert" className="rounded-md border border-red-600 px-3 py-2 text-sm text-red-600">
              {formError}
            </p>
          )}

          <TextField
            label="メールアドレス"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            maxLength={254}
            required
          />
          <TextField
            label="パスワード"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            maxLength={128}
            required
          />

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {submitting ? "ログイン中..." : "ログインする"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm">
          <Link href={SignupHref} className="text-emerald-600 underline">
            新規登録はこちら
          </Link>
        </p>
      </div>
    </main>
  );
}

export default function SignupPage() {
  // useSearchParams を使う部品は Suspense で囲む (Next.js の決まり)
  return (
    <Suspense>
      <SignupForm />
    </Suspense>
  );
}
