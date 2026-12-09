"use client";

// 大会の作成と編集で使うフォーム。

import Link from "next/link";
import { useState, type SubmitEvent } from "react";

import { TextAreaField, TextField } from "@/components/ui/fields";
import { Notice } from "@/components/ui/parts";
import { button, CARD } from "@/components/ui/styles";
import { ApiError, errorMessage } from "@/lib/api/client";
import type { Competition, CompetitionInput } from "@/lib/api/competitions";

type Values = { name: string; startsOn: string; endsOn: string; note: string };

export const EMPTY_COMPETITION: Values = { name: "", startsOn: "", endsOn: "", note: "" };

export function toCompetitionValues(c: Competition): Values {
  return { name: c.name, startsOn: c.starts_on ?? "", endsOn: c.ends_on ?? "", note: c.note ?? "" };
}

// 項目の形式エラー (API の文は英語なので、画面側で用意する)
const FIELD_MESSAGES: Record<string, string> = {
  name: "名前は 1〜50 文字で入力してください",
  starts_on: "開始日を正しく入力してください",
  ends_on: "終了日を正しく入力してください",
  note: "メモは 500 文字以内で入力してください",
};

export function CompetitionForm({
  initial,
  submitLabel,
  cancelHref,
  onSubmit,
}: {
  initial: Values;
  submitLabel: string;
  cancelHref: string;
  onSubmit: (input: CompetitionInput) => Promise<void>;
}) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  function bind(name: keyof Values) {
    return {
      value: values[name],
      onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [name]: e.target.value })),
    };
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setFormError("");
    setSaving(true);

    try {
      await onSubmit({
        name: values.name,
        starts_on: values.startsOn || null,
        ends_on: values.endsOn || null,
        note: values.note,
      });
    } catch (e) {
      if (e instanceof ApiError && e.details) {
        // 日本語の文 (重複・前後関係のエラー) はそのまま、英語の文は用意した文に置き換える
        setErrors(
          Object.fromEntries(
            e.details.map((d) => [
              d.field,
              /^[A-Za-z]/.test(d.message) ? (FIELD_MESSAGES[d.field] ?? d.message) : d.message,
            ]),
          ),
        );
        setFormError("入力内容を確認してください");
      } else {
        setFormError(errorMessage(e));
      }
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={`${CARD} flex max-w-xl flex-col gap-4 p-4 sm:p-5`}>
      {formError && <Notice tone="error">{formError}</Notice>}

      <TextField
        label="名前"
        {...bind("name")}
        error={errors.name}
        placeholder="例: 2026 春季リーグ、市民大会"
        maxLength={50}
        required
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="開始日" type="date" {...bind("startsOn")} error={errors.starts_on} />
        <TextField label="終了日" type="date" {...bind("endsOn")} error={errors.ends_on} />
      </div>
      <p className="-mt-2 text-xs text-muted">期間は目安として表示します。入力しなくても構いません。</p>
      <TextAreaField
        label="メモ"
        {...bind("note")}
        error={errors.note}
        placeholder="全何節か、会場、参加チームなど"
        maxLength={500}
        rows={3}
      />

      <div className="flex justify-end gap-2">
        <Link href={cancelHref} className={button("secondary")}>
          キャンセル
        </Link>
        <button type="submit" disabled={saving} className={button()}>
          {saving ? "保存中..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
