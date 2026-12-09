"use client";

// 試合結果の登録・編集 (幹事のみ)。

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

import { LoadError, Loading } from "@/components/LoadState";
import { MatchForm } from "@/components/matches/MatchForm";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { EmptyState, Forbidden, PageHeader } from "@/components/ui/parts";
import { button, TEXT_LINK } from "@/components/ui/styles";
import { getEvent } from "@/lib/api/events";
import { deleteMatch, getMatch, saveMatch } from "@/lib/api/matches";
import { listMembers } from "@/lib/api/members";
import { useTeam } from "@/lib/contexts";
import { formatDateTime } from "@/lib/date";
import { useEventId } from "@/lib/use-event-id";
import { useLoad } from "@/lib/use-load";

export default function MatchResultEditPage() {
  const router = useRouter();
  const team = useTeam();
  const eventId = useEventId();
  const [deleting, setDeleting] = useState(false);

  // 日程、メンバー、登録済みの結果 (あれば) をまとめて取得する
  const { data, error, reload } = useLoad(
    useCallback(async () => {
      const event = await getEvent(team.id, eventId);
      const [members, match] = await Promise.all([
        listMembers(team.id),
        event.match ? getMatch(team.id, eventId) : null,
      ]);
      return { event, members, match };
    }, [team.id, eventId]),
  );
  const detailHref = `/teams/${team.id}/events/${eventId}`;

  if (team.role !== "admin") return <Forbidden />;
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <Loading />;

  const { event, members, match } = data;

  if (event.type !== "match") {
    return (
      <EmptyState title="この日程は試合ではありません" description="結果を登録できるのは、種別が「試合」の日程だけです。">
        <Link href={detailHref} className={button("secondary")}>
          日程の詳細へ戻る
        </Link>
      </EmptyState>
    );
  }

  return (
    <>
      <p className="mb-2">
        <Link href={detailHref} className={TEXT_LINK}>
          日程の詳細へ戻る
        </Link>
      </p>
      <PageHeader
        title={match ? "試合結果を編集" : "試合結果を入力"}
        description={`${event.title} (${formatDateTime(event.starts_at)})`}
      />
      <MatchForm
        teamName={team.name}
        members={members}
        attendances={event.attendances}
        existing={match}
        cancelHref={detailHref}
        onSubmit={async (input) => {
          await saveMatch(team.id, eventId, input);
          router.replace(detailHref);
        }}
        onDelete={match ? () => setDeleting(true) : undefined}
      />

      {deleting && (
        <ConfirmDialog
          title="試合結果を削除しますか?"
          message="スコア、出場者、得点の記録がすべて消え、成績からも除かれます。元に戻せません。"
          confirmLabel="削除する"
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            await deleteMatch(team.id, eventId);
            router.replace(detailHref);
          }}
        />
      )}
    </>
  );
}
