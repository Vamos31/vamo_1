"use client";

// /teams 配下の共通レイアウト。ログインの確認とヘッダの表示を、ここでまとめて行う。

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { AppHeader } from "@/components/layout/AppHeader";
import { LoadError, Loading } from "@/components/LoadState";
import { ApiError, apiFetch, errorMessage } from "@/lib/api/client";
import { listTeams, type TeamListItem } from "@/lib/api/teams";
import { SessionContext, type User } from "@/lib/contexts";

export default function TeamsLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [session, setSession] = useState<{ user: User; teams: TeamListItem[] } | null>(null);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  // 画面を移動するたびに取り直す (チームの作成やログイン切れを反映するため)
  useEffect(() => {
    let cancelled = false; // 古いリクエストの結果は捨てる

    Promise.all([apiFetch<User>("/me"), listTeams()])
      .then(([user, teams]) => {
        if (cancelled) return;
        setSession({ user, teams });
        setError("");
      })
      .catch((e) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) {
          router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        } else {
          setError(errorMessage(e));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [router, pathname, retryCount]);

  let content: ReactNode;
  if (session) {
    // 一度読み込めたら、取り直しに失敗しても画面は残す (入力中の内容を消さない)
    content = <SessionContext value={session}>{children}</SessionContext>;
  } else if (error) {
    content = (
      <div className="mx-auto w-full max-w-2xl px-4 py-8">
        <LoadError message={error} onRetry={() => setRetryCount((n) => n + 1)} />
      </div>
    );
  } else {
    content = (
      <div className="mx-auto w-full max-w-2xl px-4 py-8">
        <Loading />
      </div>
    );
  }

  return (
    <>
      <AppHeader user={session?.user ?? null} teams={session?.teams ?? []} />
      {content}
    </>
  );
}
