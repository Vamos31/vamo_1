import type { InputHTMLAttributes } from "react";

// <input> が受け付ける属性 (type, value, onChange など) に、label と error を足した型
type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
};

// ラベル・入力欄・エラー文をまとめた部品。登録画面とログイン画面で使う
export function TextField({ label, error, ...inputProps }: Props) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium">{label}</span>
      <input
        {...inputProps}
        aria-invalid={error ? true : undefined}
        className="rounded-md border border-gray-400 bg-transparent px-3 py-2 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/30 aria-invalid:border-red-600"
      />
      {error && <span className="text-sm text-red-600">{error}</span>}
    </label>
  );
}
