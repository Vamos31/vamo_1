"use client";

// 日程の詳細。自分の出欠回答、参加者の一覧と集計。幹事は代理入力・編集・削除ができる。

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, type ReactNode, type SubmitEvent } from "react";

import { AttendanceButtons } from "@/components/events/AttendanceButtons";
import { TypeBadge, WarningBadge } from "@/components/events/badges";
import { LoadError, Loading } from "@/components/LoadState";
import { MatchResultSection } from "@/components/matches/MatchResultSection";
import { TextField } from "@/components/ui/fields";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Notice, PageHeader } from "@/components/ui/parts";
import { button, CARD, TEXT_LINK } from "@/components/ui/styles";
import { errorMessage } from "@/lib/api/client";
import {
  answerAttendance,
  deleteEvent,
  getEvent,
  STATUSES,
  type AttendanceStatus,
  type EventDetail,
} from "@/lib/api/events";
import type { UserRef } from "@/lib/api/members";
import { useSession, useTeam } from "@/lib/contexts";
import { formatDateTime, formatPeriod } from "@/lib/date";
import { useEventId } from "@/lib/use-event-id";
import { useLoad } from "@/lib/use-load";

type Answer = { status: AttendanceStatus; comment: string | null } | null;

// 出欠の入力欄。本人の回答と、幹事の代理入力で使う
function AnswerForm({
  initial,
  submitLabel,
  disabled,
  onSubmit,
  onCancel,
}: {
  initial: Answer;
  submitLabel: string;
  disabled?: boolean;
  onSubmit: (status: AttendanceStatus, comment: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const [status, setStatus] = useState(initial?.status ?? null);
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!status) {
      setError("参加・未定・欠席のどれかを選んでください");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSubmit(status, comment);
    } catch (e) {
      setError(errorMessage(e));
    }
    setSaving(false);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <AttendanceButtons
        value={status}
        onSelect={(value) => {
          setStatus(value);
          setError("");
        }}
        disabled={disabled || saving}
      />
      <TextField
        label="コメント"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="例: 30分遅れます"
        maxLength={200}
        disabled={disabled}
      />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className={button("secondary")}>
            キャンセル
          </button>
        )}
        <button type="submit" disabled={disabled || saving} className={button()}>
          {saving ? "保存中..." : submitLabel}
        </button>
      </div>
    </form>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[6rem_1fr] sm:gap-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-sm">{children}</dd>
    </div>
  );
}

function Detail({ event, reload }: { event: EventDetail; reload: () => void }) {
  const router = useRouter();
  const team = useTeam();
  const { user } = useSession();
  const isAdmin = team.role === "admin";
  const listHref = `/teams/${team.id}/events`;

  const [done, setDone] = useState("");
  const [proxy, setProxy] = useState<(UserRef & { answer: Answer }) | null>(null); // 代理入力の対象
  const [deleting, setDeleting] = useState(false);

  async function save(target: UserRef, status: AttendanceStatus, comment: string) {
    setDone("");
    try {
      await answerAttendance(team.id, event.id, target.user_id, status, comment);
    } finally {
      reload(); // 締切を過ぎた場合なども、最新の状態を表示する
    }
    setProxy(null);
    setDone(target.user_id === user.id ? "回答しました。" : `${target.name} さんの出欠を保存しました。`);
  }

  const proxyButton = (target: UserRef, answer: Answer) =>
    isAdmin &&
    target.user_id !== user.id && (
      <button
        type="button"
        onClick={() => setProxy({ ...target, answer })}
        aria-label={`${target.name} さんの出欠を代理入力`}
        className={button("secondary", "sm")}
      >
        代理入力
      </button>
    );

  return (
    <>
      <p className="mb-2">
        <Link href={listHref} className={TEXT_LINK}>
          日程一覧へ戻る
        </Link>
      </p>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            <TypeBadge type={event.type} />
            {event.title}
          </span>
        }
        actions={
          isAdmin && (
            <>
              <Link href={`${listHref}/${event.id}/edit`} className={button("secondary")}>
                編集
              </Link>
              <button type="button" onClick={() => setDeleting(true)} className={button("dangerOutline")}>
                削除
              </button>
            </>
          )
        }
      />

      <dl className={`${CARD} mb-4 divide-y divide-line`}>
        <Info label="日時">{formatPeriod(event.starts_at, event.ends_at)}</Info>
        {event.competition && (
          <Info label="大会">
            <Link href={`/teams/${team.id}/competitions/${event.competition.id}`} className={TEXT_LINK}>
              {event.competition.name}
            </Link>
          </Info>
        )}
        <Info label="場所">{event.location ?? <span className="text-muted">未定</span>}</Info>
        <Info label="回答の締切">
          {event.attendance_deadline ? (
            <span className="flex flex-wrap items-center gap-2">
              {formatDateTime(event.attendance_deadline)}
              {event.is_deadline_passed && <WarningBadge>締切済み</WarningBadge>}
            </span>
          ) : (
            "締切なし"
          )}
        </Info>
        {event.note && (
          <Info label="メモ">
            <span className="whitespace-pre-wrap">{event.note}</span>
          </Info>
        )}
      </dl>

      {event.type === "match" && <MatchResultSection event={event} reload={reload} />}

      {done && <Notice>{done}</Notice>}

      <section className={`${CARD} mb-6 p-4`}>
        <h2 className="mb-3 font-bold">あなたの出欠</h2>
        {!event.can_answer && (
          <Notice tone="warning">回答の締切を過ぎています。変更が必要な場合は幹事に連絡してください。</Notice>
        )}
        {event.can_answer && event.is_deadline_passed && (
          <Notice tone="warning">締切を過ぎていますが、幹事は変更できます。</Notice>
        )}
        <AnswerForm
          // 保存した内容が変わったら、入力欄を作り直す
          key={JSON.stringify(event.my_attendance)}
          initial={event.my_attendance}
          submitLabel={event.my_attendance ? "回答を変更する" : "回答する"}
          disabled={!event.can_answer}
          onSubmit={(status, comment) => save({ user_id: user.id, name: user.name }, status, comment)}
        />
      </section>

      <h2 className="mb-2 font-bold">みんなの出欠</h2>
      <dl className={`${CARD} mb-4 grid grid-cols-4 divide-x divide-line text-center`}>
        {[
          ...STATUSES.map((s) => ({ key: s.value, label: `${s.mark} ${s.label}` })),
          { key: "unanswered" as const, label: "未回答" },
        ].map(({ key, label }) => (
          <div key={key} className="px-1 py-3">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="text-lg font-bold">
              {event.summary[key]}
              <span className="text-xs font-normal"> 人</span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="space-y-4">
        {STATUSES.map((status) => {
          const entries = event.attendances.filter((a) => a.status === status.value);
          if (entries.length === 0) return null;

          return (
            <section key={status.value}>
              <h3 className="mb-1 text-sm font-bold">
                {status.mark} {status.label} ({entries.length})
              </h3>
              <ul className={`${CARD} divide-y divide-line`}>
                {entries.map((entry) => (
                  <li key={entry.user_id} className="flex items-center gap-3 px-4 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 text-sm">
                        <span className="break-all">{entry.name}</span>
                        {entry.is_former_member && <span className="text-xs text-muted">退会済み</span>}
                        {entry.updated_by.user_id !== entry.user_id && (
                          <span className="text-xs text-muted">幹事が入力</span>
                        )}
                      </p>
                      {entry.comment && <p className="break-words text-xs text-muted">{entry.comment}</p>}
                    </div>
                    {!entry.is_former_member && proxyButton(entry, entry)}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}

        {event.unanswered.length > 0 && (
          <section>
            <h3 className="mb-1 text-sm font-bold">未回答 ({event.unanswered.length})</h3>
            <ul className={`${CARD} divide-y divide-line`}>
              {event.unanswered.map((member) => (
                <li key={member.user_id} className="flex items-center gap-3 px-4 py-2">
                  <span className="min-w-0 flex-1 break-all text-sm">{member.name}</span>
                  {proxyButton(member, null)}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {proxy && (
        <Dialog title={`${proxy.name} さんの出欠を入力`} onClose={() => setProxy(null)}>
          <AnswerForm
            initial={proxy.answer}
            submitLabel="保存する"
            onCancel={() => setProxy(null)}
            onSubmit={(status, comment) => save(proxy, status, comment)}
          />
        </Dialog>
      )}

      {deleting &&
        (event.match ? (
          // 結果がある日程は削除できない。押したあとで断るより、先に手順を伝える
          <Dialog title="先に試合結果を削除してください" onClose={() => setDeleting(false)}>
            <p className="mb-4 text-sm leading-relaxed">
              試合結果が登録されている日程は、削除できません。「試合の結果」欄の「結果を削除」で結果を消してから、日程を削除してください。
            </p>
            <div className="flex justify-end">
              <button type="button" onClick={() => setDeleting(false)} className={button("secondary")}>
                閉じる
              </button>
            </div>
          </Dialog>
        ) : (
          <ConfirmDialog
            title="この日程を削除しますか?"
            message={`「${event.title}」を削除します。出欠の回答も一緒に消え、元に戻せません。`}
            confirmLabel="削除する"
            onClose={() => setDeleting(false)}
            onConfirm={async () => {
              await deleteEvent(team.id, event.id);
              router.replace(listHref);
            }}
          />
        ))}
    </>
  );
}

export default function EventDetailPage() {
  const team = useTeam();
  const eventId = useEventId();
  const { data: event, error, reload } = useLoad(
    useCallback(() => getEvent(team.id, eventId), [team.id, eventId]),
  );

  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!event) return <Loading />;
  return <Detail event={event} reload={reload} />;
}
