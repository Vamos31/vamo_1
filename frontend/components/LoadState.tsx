// 読み込み中と、読み込みに失敗したときの表示。

import { button } from "@/components/ui/styles";

export function Loading() {
  return (
    <div role="status" className="w-full animate-pulse space-y-3">
      <span className="sr-only">読み込み中</span>
      <div className="h-7 w-40 rounded-md bg-line" />
      <div className="h-16 rounded-lg bg-line/60" />
      <div className="h-16 rounded-lg bg-line/60" />
    </div>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="w-full py-8 text-center">
      <p role="alert" className="mb-4 text-sm text-danger">
        {message}
      </p>
      <button type="button" onClick={onRetry} className={button("secondary")}>
        もう一度読み込む
      </button>
    </div>
  );
}
