"use client";

// 試合結果の入力フォーム。対戦相手とスコア、出場者、得点を入力する。

import Link from "next/link";
import { useState, type SubmitEvent } from "react";

import { SelectField, TextAreaField, TextField } from "@/components/ui/fields";
import { Notice } from "@/components/ui/parts";
import { button, CARD } from "@/components/ui/styles";
import { ApiError, errorMessage } from "@/lib/api/client";
import { STATUSES, type AttendanceEntry } from "@/lib/api/events";
import type { MatchDetail, MatchInput } from "@/lib/api/matches";
import type { Member } from "@/lib/api/members";

// 出場者の候補 1 人分
type Candidate = { user_id: number; name: string; former: boolean; attendance: string };

// 得点 1 行分。key は行の識別用 (並びが変わっても入力が混ざらないように)
type GoalRow = { key: number; scorer: string; assist: string; minute: string };

// 項目の形式エラー (API の文は英語なので、画面側で用意する)
const FIELD_MESSAGES: Record<string, string> = {
  opponent: "対戦相手は 1〜100 文字で入力してください",
  our_score: "自チームの得点は 0〜99 の整数で入力してください",
  opponent_score: "相手の得点は 0〜99 の整数で入力してください",
  note: "メモは 1000 文字以内で入力してください",
  minute: "時間は 1〜150 の整数で入力してください",
};

// 在籍メンバーと、すでに出場者に入っている退会済みの人を、候補として並べる
function candidates(members: Member[], attendances: AttendanceEntry[], existing: MatchDetail | null): Candidate[] {
  const attendance = new Map(attendances.map((a) => [a.user_id, a.status]));
  const mark = (userId: number) => {
    const status = STATUSES.find((s) => s.value === attendance.get(userId));
    return status ? status.mark : "未回答";
  };

  const list: Candidate[] = members
    .filter((m) => m.left_at === null)
    .map((m) => ({ user_id: m.user_id, name: m.name, former: false, attendance: mark(m.user_id) }));
  for (const p of existing?.participants ?? []) {
    if (!list.some((c) => c.user_id === p.user_id)) {
      list.push({ user_id: p.user_id, name: p.name, former: true, attendance: mark(p.user_id) });
    }
  }
  return list;
}

// "goals.0.scorer_user_id" → 0 行目の scorer
function goalError(errors: Record<string, string>, index: number, name: string) {
  return errors[`goals.${index}.${name}`];
}

export function MatchForm({
  teamName,
  members,
  attendances,
  existing,
  cancelHref,
  onSubmit,
  onDelete,
}: {
  teamName: string;
  members: Member[];
  attendances: AttendanceEntry[];
  existing: MatchDetail | null; // 登録済みの結果 (編集のとき)
  cancelHref: string;
  onSubmit: (input: MatchInput) => Promise<void>;
  onDelete?: () => void;
}) {
  const people = candidates(members, attendances, existing);

  const [opponent, setOpponent] = useState(existing?.opponent ?? "");
  const [ourScore, setOurScore] = useState(existing ? String(existing.our_score) : "");
  const [opponentScore, setOpponentScore] = useState(existing ? String(existing.opponent_score) : "");
  const [note, setNote] = useState(existing?.note ?? "");
  // 新規のときは、出欠が ○ の人を最初からチェックしておく (急きょの参加・欠場は幹事が直す)
  const [selected, setSelected] = useState<number[]>(() =>
    existing
      ? existing.participants.map((p) => p.user_id)
      : people.filter((p) => p.attendance === "○").map((p) => p.user_id),
  );
  const [nextKey, setNextKey] = useState(existing?.goals.length ?? 0);
  const [goals, setGoals] = useState<GoalRow[]>(() =>
    (existing?.goals ?? []).map((g, i) => ({
      key: i,
      scorer: String(g.scorer.user_id),
      assist: g.assist ? String(g.assist.user_id) : "",
      minute: g.minute === null ? "" : String(g.minute),
    })),
  );

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const chosen = people.filter((p) => selected.includes(p.user_id));
  const scoreNumber = Number(ourScore);

  function toggle(userId: number, checked: boolean) {
    setSelected((list) => (checked ? [...list, userId] : list.filter((id) => id !== userId)));
    if (!checked) {
      // 出場者でなくなった人は、得点の入力からも外す
      const id = String(userId);
      setGoals((rows) =>
        rows.map((r) => ({
          ...r,
          scorer: r.scorer === id ? "" : r.scorer,
          assist: r.assist === id ? "" : r.assist,
        })),
      );
    }
  }

  function updateGoal(key: number, change: Partial<GoalRow>) {
    setGoals((rows) => rows.map((r) => (r.key === key ? { ...r, ...change } : r)));
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setFormError("");

    // 画面で分かる入力もれは、送る前に知らせる
    const found: Record<string, string> = {};
    goals.forEach((row, i) => {
      if (!row.scorer) found[`goals.${i}.scorer_user_id`] = "得点者を選んでください";
    });
    if (Object.keys(found).length > 0) {
      setErrors(found);
      setFormError("入力内容を確認してください");
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        opponent,
        our_score: ourScore === "" ? null : Number(ourScore),
        opponent_score: opponentScore === "" ? null : Number(opponentScore),
        note,
        participant_user_ids: selected,
        goals: goals.map((r) => ({
          scorer_user_id: r.scorer ? Number(r.scorer) : null,
          assist_user_id: r.assist ? Number(r.assist) : null,
          minute: r.minute === "" ? null : Number(r.minute),
        })),
      });
    } catch (e) {
      if (e instanceof ApiError && e.details) {
        setErrors(
          Object.fromEntries(
            e.details.map((d) => {
              const name = d.field.split(".").pop() ?? d.field;
              return [d.field, /^[A-Za-z]/.test(d.message) ? (FIELD_MESSAGES[name] ?? d.message) : d.message];
            }),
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
    <form onSubmit={handleSubmit} className="flex max-w-xl flex-col gap-5">
      {formError && <Notice tone="error">{formError}</Notice>}

      <section className={`${CARD} flex flex-col gap-4 p-4 sm:p-5`}>
        <h2 className="font-bold">試合の結果</h2>
        <TextField
          label="対戦相手"
          value={opponent}
          onChange={(e) => setOpponent(e.target.value)}
          error={errors.opponent}
          placeholder="例: FC ライバル"
          maxLength={100}
          required
        />
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label={`${teamName}の得点`}
            type="number"
            inputMode="numeric"
            min={0}
            max={99}
            value={ourScore}
            onChange={(e) => setOurScore(e.target.value)}
            error={errors.our_score}
            required
          />
          <TextField
            label="相手の得点"
            type="number"
            inputMode="numeric"
            min={0}
            max={99}
            value={opponentScore}
            onChange={(e) => setOpponentScore(e.target.value)}
            error={errors.opponent_score}
            required
          />
        </div>
        <TextAreaField
          label="メモ"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          error={errors.note}
          placeholder="試合の感想、反省点など"
          maxLength={1000}
          rows={3}
        />
      </section>

      <section className={`${CARD} p-4 sm:p-5`}>
        <h2 className="font-bold">出場した人</h2>
        <p className="mb-3 mt-1 text-sm text-muted">
          実際に出場した人にチェックしてください。出欠が ○ の人を、先にチェックしてあります。
        </p>
        {people.length === 0 ? (
          <p className="text-sm text-muted">メンバーがいません。</p>
        ) : (
          <ul className="divide-y divide-line rounded-md border border-line">
            {people.map((p) => (
              <li key={p.user_id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 hover:bg-accent-soft">
                  <input
                    type="checkbox"
                    checked={selected.includes(p.user_id)}
                    onChange={(e) => toggle(p.user_id, e.target.checked)}
                    className="size-4 shrink-0 accent-accent"
                  />
                  <span className="min-w-0 flex-1 break-all text-sm">
                    {p.name}
                    {p.former && <span className="ml-1 text-xs text-muted">退会済み</span>}
                  </span>
                  <span className="shrink-0 text-xs text-muted">出欠 {p.attendance}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-sm">出場者: {selected.length} 人</p>
        {errors.participant_user_ids && (
          <p role="alert" className="mt-1 text-sm text-danger">
            {errors.participant_user_ids}
          </p>
        )}
      </section>

      <section className={`${CARD} p-4 sm:p-5`}>
        <h2 className="font-bold">得点</h2>
        <p className="mb-3 mt-1 text-sm text-muted">
          得点者とアシストは、出場者から選びます。オウンゴールなど記録しない得点は、入力しなくて構いません。
        </p>

        {goals.length > 0 && (
          <ol className="mb-3 space-y-3">
            {goals.map((row, i) => (
              <li key={row.key} className="rounded-md border border-line p-3">
                <div className="grid gap-3 sm:grid-cols-[1fr_1fr_5rem]">
                  <SelectField
                    label="得点者"
                    value={row.scorer}
                    onChange={(e) => updateGoal(row.key, { scorer: e.target.value })}
                    error={goalError(errors, i, "scorer_user_id")}
                    required
                  >
                    <option value="">選んでください</option>
                    {chosen.map((p) => (
                      <option key={p.user_id} value={p.user_id}>
                        {p.name}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField
                    label="アシスト"
                    value={row.assist}
                    onChange={(e) => updateGoal(row.key, { assist: e.target.value })}
                    error={goalError(errors, i, "assist_user_id")}
                  >
                    <option value="">なし</option>
                    {chosen
                      .filter((p) => String(p.user_id) !== row.scorer)
                      .map((p) => (
                        <option key={p.user_id} value={p.user_id}>
                          {p.name}
                        </option>
                      ))}
                  </SelectField>
                  <TextField
                    label="時間(分)"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={150}
                    value={row.minute}
                    onChange={(e) => updateGoal(row.key, { minute: e.target.value })}
                    error={goalError(errors, i, "minute")}
                  />
                </div>
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setGoals((rows) => rows.filter((r) => r.key !== row.key))}
                    aria-label={`${i + 1} 点目の得点を削除`}
                    className={button("dangerOutline", "sm")}
                  >
                    この得点を削除
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setGoals((rows) => [...rows, { key: nextKey, scorer: "", assist: "", minute: "" }]);
              setNextKey((k) => k + 1);
            }}
            disabled={chosen.length === 0}
            className={button("secondary")}
          >
            得点を追加
          </button>
          {chosen.length === 0 && <span className="text-sm text-muted">先に出場者を選んでください</span>}
          {Number.isFinite(scoreNumber) && ourScore !== "" && (
            <span className="text-sm text-muted">
              記録した得点 {goals.length} / 自チームの得点 {scoreNumber}
            </span>
          )}
        </div>
        {errors.goals && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {errors.goals}
          </p>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          {onDelete && (
            <button type="button" onClick={onDelete} className={button("dangerOutline")}>
              結果を削除
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <Link href={cancelHref} className={button("secondary")}>
            キャンセル
          </Link>
          <button type="submit" disabled={saving} className={button()}>
            {saving ? "保存中..." : "保存する"}
          </button>
        </div>
      </div>
    </form>
  );
}
