// 画面の見出し、何もないときの表示、お知らせの帯。

import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="break-words text-xl font-bold">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-line bg-surface px-6 py-10 text-center">
      <p className="font-bold">{title}</p>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

export function Notice({
  tone = "info",
  children,
}: {
  tone?: "info" | "error" | "warning";
  children: ReactNode;
}) {
  const style = {
    info: "border-accent/40 bg-accent-soft",
    warning: "border-warning/40 bg-warning-soft text-warning",
    error: "border-danger/40 bg-danger-soft text-danger",
  }[tone];

  return (
    <div role={tone === "error" ? "alert" : "status"} className={`mb-4 rounded-md border px-3 py-2 text-sm ${style}`}>
      {children}
    </div>
  );
}

// 選手が幹事専用の画面を開いたとき
export function Forbidden() {
  return <EmptyState title="この操作は幹事のみ可能です" description="必要な場合は、チームの幹事に依頼してください。" />;
}
