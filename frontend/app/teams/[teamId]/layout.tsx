"use client";

// チーム内の画面の共通レイアウト。チームの情報を取得し、ナビを表示する。

import { notFound, useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { TeamNav } from "@/components/layout/TeamNav";
import { LoadError, Loading } from "@/components/LoadState";
import { ApiError } from "@/lib/api/client";
import { getTeam, type TeamDetail } from "@/lib/api/teams";
import { TeamContext } from "@/lib/contexts";

// 取得した結果。teamId は「どのチームの結果か」を見分けるために持つ
type Result = { teamId: string; team?: TeamDetail; missing?: boolean; error?: string };

export default function TeamLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { teamId } = useParams<{ teamId: string }>();
  const validId = /^[1-9]\d{0,17}$/.test(teamId); // /teams/abc などは API を呼ばない

  const [result, setResult] = useState<Result | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!validId) return;
    let cancelled = false;

    getTeam(teamId)
      .then((team) => {
        if (!cancelled) setResult({ teamId, team });
      })
      .catch((e) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) {
          router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        } else if (e instanceof ApiError && e.status === 404) {
          setResult({ teamId, missing: true });
        } else {
          setResult({ teamId, error: e instanceof ApiError ? e.message : "エラーが発生しました" });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [router, pathname, teamId, validId, retryCount]);

  // 別のチームに切り替えた直後は、前のチームの結果を使わない
  const current = result?.teamId === teamId ? result : null;

  // 存在しない、または所属していないチーム。どちらも同じ「見つかりません」にする
  if (!validId || current?.missing) notFound();

  if (current?.error) {
    return <LoadError message={current.error} onRetry={() => setRetryCount((n) => n + 1)} />;
  }
  if (!current?.team) return <Loading />;

  return (
    <TeamContext value={current.team}>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-4 md:flex-row md:gap-8 md:py-8">
        <TeamNav team={current.team} />
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </TeamContext>
  );
}
