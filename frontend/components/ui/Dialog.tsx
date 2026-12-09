"use client";

// 画面の上に重ねて出す小窓。ブラウザ標準の <dialog> を使う (Esc で閉じる、操作が外に抜けない)。

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { button } from "@/components/ui/styles";
import { errorMessage } from "@/lib/api/client";

export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault(); // 閉じるかどうかは呼び出し側の状態で決める
        onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-line bg-surface p-5 text-foreground backdrop:bg-black/40"
    >
      <h2 id={titleId} className="mb-3 text-lg font-bold">
        {title}
      </h2>
      {children}
    </dialog>
  );
}

// 取り消しにくい操作の前の確認
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleConfirm() {
    setBusy(true);
    setError("");
    try {
      await onConfirm(); // 成功したら、呼び出し側がこの小窓を閉じる
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <Dialog title={title} onClose={busy ? () => {} : onClose}>
      <div className="mb-4 text-sm leading-relaxed">{message}</div>
      {error && (
        <p role="alert" className="mb-4 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} disabled={busy} className={button("secondary")}>
          キャンセル
        </button>
        <button type="button" onClick={handleConfirm} disabled={busy} className={button("danger")}>
          {busy ? "処理中..." : confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
