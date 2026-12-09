import Link from "next/link";

import { button } from "@/components/ui/styles";

// 存在しない画面と、所属していないチームの画面で、同じ表示にする
export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-16 text-center">
      <h1 className="mb-2 text-2xl font-bold">ページが見つかりません</h1>
      <p className="mb-6 text-sm text-muted">URL が間違っているか、ページがなくなっています。</p>
      <Link
        href="/teams"
        className={button()}
      >
        チーム一覧へ戻る
      </Link>
    </main>
  );
}
