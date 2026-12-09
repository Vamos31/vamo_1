"use client";

// 画面を開いたときのデータ取得。未ログイン、見つからない、失敗の扱いをここにまとめる。

import { notFound, usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { ApiError, errorMessage } from "@/lib/api/client";

type Result<T> = {
  source: () => Promise<T>; // どの取得条件の結果か
  data?: T;
  missing?: boolean;
  error?: string;
};

// fetcher は useCallback で作って渡す (中身が変わると取り直す)
export function useLoad<T>(fetcher: () => Promise<T>) {
  const router = useRouter();
  const pathname = usePathname();
  const [result, setResult] = useState<Result<T> | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false; // 古いリクエストの結果は捨てる

    fetcher()
      .then((data) => {
        if (!cancelled) setResult({ source: fetcher, data });
      })
      .catch((e) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) {
          router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        } else if (e instanceof ApiError && e.status === 404) {
          setResult({ source: fetcher, missing: true });
        } else {
          setResult({ source: fetcher, error: errorMessage(e) });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fetcher, version, router, pathname]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  // 条件を変えた直後は、前の結果を使わない
  const current = result?.source === fetcher ? result : null;
  if (current?.missing) notFound();

  return { data: current?.data, error: current?.error, reload };
}
