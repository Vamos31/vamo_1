"use client"; // 入力やボタン操作がある画面は、ブラウザ側で動かす

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type SubmitEvent } from "react";

import { TextField } from "@/components/auth/TextField";
import { ApiError, apiFetch } from "@/lib/api/client";
import { safeNextPath } from "@/lib/next-path";

// 項目ごとのエラー文。例: { email: "このメールアドレスは登録済みです" }
type Errors = Record<string, string>;

// 422 のときに表示する文 (バックエンドの文は英語なので、画面側で用意する)
const INVALID_MESSAGES: Errors = {
  name: "名前は 1〜50 文字で入力してください",
  email: "メールアドレスの形式で入力してください",
  password: "パスワードは 8〜128 文字で入力してください",
};

function SignupForm() {
  const router = useRouter();
  const next = useSearchParams().get("next");

  // 画面の状態。値が変わると、画面が自動で描き直される
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");

  // 画面を開いたときに 1 回確認し、ログイン済みなら /teams へ移動する
  useEffect(() => {
    apiFetch("/me")
      .then(() => router.replace("/teams"))
      .catch(() => {}); // 未ログイン (401) なら、そのまま登録画面を表示する
  }, [router]);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault(); // ブラウザ標準の送信 (ページの再読み込み) を止める
    setErrors({});
    setFormError("");
    if (password !== confirmPassword) {
      setErrors({ confirmPassword: "パスワードが一致しません" });
      return;
    }
    setSubmitting(true);

    try {
      await apiFetch("/auth/signup", { method: "POST", body: { name, email, password } });
      router.push(safeNextPath(next));
    } catch (error) {
      if (error instanceof ApiError && error.code === "EMAIL_ALREADY_REGISTERED") {
        setErrors({ email: "このメールアドレスは登録済みです" });
      } else if (error instanceof ApiError && error.details) {
        setErrors(
          Object.fromEntries(error.details.map((d) => [d.field, INVALID_MESSAGES[d.field] ?? d.message])),
        );
      } else {
        setFormError(error instanceof ApiError ? error.message : "エラーが発生しました");
      }
      setSubmitting(false); // 成功時は画面が移動するので、失敗時だけボタンを戻す
    }
  }

  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : "/login";

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 text-center text-2xl font-bold">新規登録</h1>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {formError && (
            <p role="alert" className="rounded-md border border-red-600 px-3 py-2 text-sm text-red-600">
              {formError}
            </p>
          )}

          <TextField
            label="名前"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={errors.name}
            autoComplete="name"
            maxLength={50}
            required
          />
          <TextField
            label="メールアドレス"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
            autoComplete="email"
            maxLength={254}
            required
          />
          <TextField
            label="パスワード (8 文字以上)"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
          />
            <TextField
            label="パスワード（確認用）"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={errors.confirmPassword}
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
          />

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {submitting ? "登録中..." : "登録する"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm">
          <Link href={loginHref} className="text-emerald-600 underline">
            ログインはこちら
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
