// 入力欄の部品。ラベル、必須の印、補足、エラー文を同じ形で表示する。

import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

type CommonProps = {
  label: string;
  error?: string;
  hint?: string;
  hideRequiredMark?: boolean; // ログインのように全項目が必須の画面で使う
};

const CONTROL =
  "w-full rounded-md border border-line bg-surface px-3 py-2 text-base outline-none " +
  "focus:border-accent focus:ring-2 focus:ring-accent/30 aria-invalid:border-danger sm:text-sm";

function Frame({
  id,
  label,
  required,
  hideRequiredMark,
  error,
  hint,
  children,
}: CommonProps & { id: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {required && !hideRequiredMark && (
          <span aria-hidden="true" className="text-xs text-danger">
            必須
          </span>
        )}
      </div>
      {children}
      {hint && !error && (
        <p id={`${id}-note`} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-note`} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

// エラーや補足を、読み上げソフトが入力欄と結びつけられるようにする属性
function describe(id: string, error?: string, hint?: string) {
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error || hint ? `${id}-note` : undefined,
  };
}

export function TextField({
  label,
  error,
  hint,
  hideRequiredMark,
  ...props
}: CommonProps & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Frame {...{ id, label, error, hint, hideRequiredMark }} required={props.required}>
      <input {...props} {...describe(id, error, hint)} className={CONTROL} />
    </Frame>
  );
}

export function TextAreaField({
  label,
  error,
  hint,
  ...props
}: CommonProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Frame {...{ id, label, error, hint }} required={props.required}>
      <textarea rows={4} {...props} {...describe(id, error, hint)} className={CONTROL} />
    </Frame>
  );
}

export function SelectField({
  label,
  error,
  hint,
  children,
  ...props
}: CommonProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Frame {...{ id, label, error, hint }} required={props.required}>
      <select {...props} {...describe(id, error, hint)} className={CONTROL}>
        {children}
      </select>
    </Frame>
  );
}
