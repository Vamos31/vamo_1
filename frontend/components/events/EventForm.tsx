"use client";

// 日程の作成と編集で使うフォーム。

import Link from "next/link";
import { useState, type SubmitEvent } from "react";

import { SelectField, TextAreaField, TextField } from "@/components/ui/fields";
import { Notice } from "@/components/ui/parts";
import { button, CARD } from "@/components/ui/styles";
import { ApiError, errorMessage } from "@/lib/api/client";
import type { Competition } from "@/lib/api/competitions";
import { EVENT_TYPE_LABELS, type EventInput, type EventType } from "@/lib/api/events";
import { fromInputValue, toInputValue } from "@/lib/date";

// 画面の入力値。日時は日本時間の「2026-11-21T09:00」の形で持つ
export type EventFormValues = {
  type: EventType;
  title: string;
  startsAt: string;
  endsAt: string;
  location: string;
  note: string;
  deadline: string;
  competitionId: string; // 大会の ID。空なら大会なし (試合のときだけ使う)
};

export const EMPTY_EVENT: EventFormValues = {
  type: "practice",
  title: "",
  startsAt: "",
  endsAt: "",
  location: "",
  note: "",
  deadline: "",
  competitionId: "",
};

export function toFormValues(event: {
  type: EventType;
  title: string;
  starts_at: string;
  ends_at: string | null;
  location: string | null;
  note: string | null;
  attendance_deadline: string | null;
  competition: { id: number } | null;
}): EventFormValues {
  return {
    type: event.type,
    title: event.title,
    startsAt: toInputValue(event.starts_at),
    endsAt: toInputValue(event.ends_at),
    location: event.location ?? "",
    note: event.note ?? "",
    deadline: toInputValue(event.attendance_deadline),
    competitionId: event.competition ? String(event.competition.id) : "",
  };
}

// 項目の形式エラー (API の文は英語なので、画面側で用意する)
const FIELD_MESSAGES: Record<string, string> = {
  title: "タイトルは 1〜100 文字で入力してください",
  starts_at: "開始日時を正しく入力してください",
  ends_at: "終了日時を正しく入力してください",
  attendance_deadline: "締切を正しく入力してください",
  location: "場所は 200 文字以内で入力してください",
  note: "メモは 2000 文字以内で入力してください",
};

export function EventForm({
  initial,
  submitLabel,
  cancelHref,
  competitions,
  typeLocked = false,
  onSubmit,
}: {
  initial: EventFormValues;
  submitLabel: string;
  cancelHref: string;
  competitions: Competition[]; // 選べる大会
  typeLocked?: boolean; // 試合結果が登録されていて、種別を変えられないとき
  onSubmit: (input: EventInput) => Promise<void>;
}) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  function bind(name: keyof EventFormValues) {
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
        type: values.type,
        title: values.title,
        starts_at: fromInputValue(values.startsAt),
        ends_at: fromInputValue(values.endsAt),
        location: values.location,
        note: values.note,
        attendance_deadline: fromInputValue(values.deadline),
        // 大会に入れられるのは試合だけ。種別を変えたときに、前の選択が残らないようにする
        competition_id: values.type === "match" && values.competitionId ? Number(values.competitionId) : null,
      });
    } catch (e) {
      if (e instanceof ApiError && e.details) {
        // 日本語の文 (前後関係のエラー) はそのまま、英語の文は用意した文に置き換える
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

      <SelectField
        label="種別"
        {...bind("type")}
        error={errors.type}
        hint={typeLocked ? "試合結果が登録されているため、種別は変更できません。" : undefined}
        disabled={typeLocked}
        required
      >
        {Object.entries(EVENT_TYPE_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      {values.type === "match" && (
        <SelectField
          label="大会"
          {...bind("competitionId")}
          error={errors.competition_id}
          hint={
            competitions.length === 0
              ? "リーグ戦や大会に入れるときは、先に「大会」の画面で大会を作ってください。"
              : "リーグ戦や大会に入れると、大会ごとに日程や成績をまとめて見られます。"
          }
        >
          <option value="">大会なし</option>
          {competitions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
      )}
      <TextField
        label="タイトル"
        {...bind("title")}
        error={errors.title}
        placeholder="例: リーグ第5節、通常練習"
        maxLength={100}
        required
      />
      <TextField
        label="開始日時"
        type="datetime-local"
        {...bind("startsAt")}
        error={errors.starts_at}
        hint="日本時間で入力します。"
        required
      />
      <TextField label="終了日時" type="datetime-local" {...bind("endsAt")} error={errors.ends_at} />
      <TextField
        label="場所"
        {...bind("location")}
        error={errors.location}
        placeholder="例: 市民グラウンド A面"
        maxLength={200}
      />
      <TextField
        label="出欠の締切"
        type="datetime-local"
        {...bind("deadline")}
        error={errors.attendance_deadline}
        hint="空欄なら締切なし。締切を過ぎると、選手は回答を変えられません。"
      />
      <TextAreaField
        label="メモ"
        {...bind("note")}
        error={errors.note}
        placeholder="持ち物、集合時間など"
        maxLength={2000}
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
