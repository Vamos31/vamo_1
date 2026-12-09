"use client";

// チーム内の画面の共通レイアウト。左にメニュー、右に画面の中身。

import { notFound, useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { TeamNav } from "@/components/layout/TeamNav";
import { LoadError, Loading } from "@/components/LoadState";
import { ApiError, errorMessage } from "@/lib/api/client";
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
  const [version, setVersion] = useState(0);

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
          setResult({ teamId, error: errorMessage(e) });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [router, pathname, teamId, validId, version]);

  // 別のチームに切り替えた直後は、前のチームの結果を使わない
  const current = result?.teamId === teamId ? result : null;

  // 存在しない、または所属していないチーム。どちらも同じ「見つかりません」にする
  if (!validId || current?.missing) notFound();

  const reload = () => setVersion((v) => v + 1);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col md:flex-row">
      {current?.team && <TeamNav team={current.team} />}
      <main className="min-w-0 flex-1 px-4 py-5 md:px-8 md:py-6">
        {current?.team ? (
          <TeamContext value={{ team: current.team, reload }}>{children}</TeamContext>
        ) : current?.error ? (
          <LoadError message={current.error} onRetry={reload} />
        ) : (
          <Loading />
        )}
      </main>
    </div>
  );
}
