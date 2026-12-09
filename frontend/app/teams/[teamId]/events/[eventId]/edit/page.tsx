"use client";

// 日程の編集 (幹事のみ)。

import { useRouter } from "next/navigation";
import { useCallback } from "react";

import { EventForm, toFormValues } from "@/components/events/EventForm";
import { LoadError, Loading } from "@/components/LoadState";
import { Forbidden, PageHeader } from "@/components/ui/parts";
import { getEvent, updateEvent } from "@/lib/api/events";
import { useTeam } from "@/lib/contexts";
import { useEventId } from "@/lib/use-event-id";
import { useLoad } from "@/lib/use-load";

export default function EditEventPage() {
  const router = useRouter();
  const team = useTeam();
  const eventId = useEventId();
  const { data: event, error, reload } = useLoad(
    useCallback(() => getEvent(team.id, eventId), [team.id, eventId]),
  );
  const detailHref = `/teams/${team.id}/events/${eventId}`;

  if (team.role !== "admin") return <Forbidden />;
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!event) return <Loading />;

  return (
    <>
      <PageHeader title="日程を編集" />
      <EventForm
        initial={toFormValues(event)}
        submitLabel="保存する"
        cancelHref={detailHref}
        onSubmit={async (input) => {
          await updateEvent(team.id, eventId, input);
          router.replace(detailHref);
        }}
      />
    </>
  );
}
