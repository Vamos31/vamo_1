"use client"; // 入力やボタン操作がある画面は、ブラウザ側で動かす

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type SubmitEvent } from "react";

import { TextField } from "@/components/ui/fields";
import { Notice } from "@/components/ui/parts";
import { button, CARD, TEXT_LINK } from "@/components/ui/styles";
import { afterLoginPath } from "@/lib/after-login";
import { ApiError, apiFetch } from "@/lib/api/client";

function LoginForm() {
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
      .catch(() => {}); // 未ログイン (401) なら、そのままログイン画面を表示する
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

  const signupHref = next ? `/signup?next=${encodeURIComponent(next)}` : "/signup";

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <div className={`${CARD} w-full max-w-sm p-6`}>
        <p className="mb-1 text-center text-sm text-muted">チーム運営管理</p>
        <h1 className="mb-6 text-center text-xl font-bold">ログイン</h1>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {formError && <Notice tone="error">{formError}</Notice>}

          <TextField
            label="メールアドレス"
            hideRequiredMark
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            maxLength={254}
            required
          />
          <TextField
            label="パスワード"
            hideRequiredMark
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
            className={`mt-2 ${button()}`}
          >
            {submitting ? "ログイン中..." : "ログインする"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm">
          <Link href={signupHref} className={TEXT_LINK}>
            新規登録はこちら
          </Link>
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  // useSearchParams を使う部品は Suspense で囲む (Next.js の決まり)
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
