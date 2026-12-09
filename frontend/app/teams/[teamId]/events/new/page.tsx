"use client";

// 日程の作成 (幹事のみ)。

import { useRouter } from "next/navigation";

import { EMPTY_EVENT, EventForm } from "@/components/events/EventForm";
import { Forbidden, PageHeader } from "@/components/ui/parts";
import { createEvent } from "@/lib/api/events";
import { useTeam } from "@/lib/contexts";

export default function NewEventPage() {
  const router = useRouter();
  const team = useTeam();

  if (team.role !== "admin") return <Forbidden />;

  return (
    <>
      <PageHeader title="日程を作る" />
      <EventForm
        initial={EMPTY_EVENT}
        submitLabel="作成する"
        cancelHref={`/teams/${team.id}/events`}
        onSubmit={async (input) => {
          const event = await createEvent(team.id, input);
          router.replace(`/teams/${team.id}/events/${event.id}`);
        }}
      />
    </>
  );
}
