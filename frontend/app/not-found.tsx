import Link from "next/link";

// 存在しない画面と、所属していないチームの画面で、同じ表示にする
export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-16 text-center">
      <h1 className="mb-2 text-2xl font-bold">ページが見つかりません</h1>
      <p className="mb-6 text-sm text-gray-500">URL が間違っているか、ページがなくなっています。</p>
      <Link
        href="/teams"
        className="inline-block rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
      >
        チーム選択へ戻る
      </Link>
    </main>
  );
}
