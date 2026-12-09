// 読み込み中と、読み込みに失敗したときの表示。

export function Loading() {
  return (
    <div role="status" className="mx-auto w-full max-w-2xl animate-pulse space-y-3 px-4 py-8">
      <span className="sr-only">読み込み中</span>
      <div className="h-8 w-40 rounded-md bg-gray-500/20" />
      <div className="h-16 rounded-lg bg-gray-500/10" />
      <div className="h-16 rounded-lg bg-gray-500/10" />
    </div>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 text-center">
      <p role="alert" className="mb-4 text-red-600">
        {message}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-md border border-gray-400 px-4 py-2 text-sm hover:bg-gray-500/10"
      >
        もう一度読み込む
      </button>
    </div>
  );
}
