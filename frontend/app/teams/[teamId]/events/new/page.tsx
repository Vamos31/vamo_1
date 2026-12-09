"use client";

// 日程の作成 (幹事のみ)。大会の詳細画面から来たときは、その大会の試合として始める。

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback } from "react";

import { EMPTY_EVENT, EventForm } from "@/components/events/EventForm";
import { LoadError, Loading } from "@/components/LoadState";
import { Forbidden, PageHeader } from "@/components/ui/parts";
import { listCompetitions } from "@/lib/api/competitions";
import { createEvent } from "@/lib/api/events";
import { useTeam } from "@/lib/contexts";
import { useLoad } from "@/lib/use-load";

function NewEvent() {
  const router = useRouter();
  const team = useTeam();
  const params = useSearchParams();
  const { data: competitions, error, reload } = useLoad(useCallback(() => listCompetitions(team.id), [team.id]));

  if (team.role !== "admin") return <Forbidden />;
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!competitions) return <Loading />;

  // ?competition=ID があり、実在する大会なら、試合・その大会を最初から選んでおく
  const preset = competitions.find((c) => String(c.id) === params.get("competition"));
  const initial = preset
    ? { ...EMPTY_EVENT, type: "match" as const, competitionId: String(preset.id) }
    : EMPTY_EVENT;

  return (
    <>
      <PageHeader title="日程を作る" description={preset ? `大会: ${preset.name}` : undefined} />
      <EventForm
        initial={initial}
        submitLabel="作成する"
        cancelHref={preset ? `/teams/${team.id}/competitions/${preset.id}` : `/teams/${team.id}/events`}
        competitions={competitions}
        onSubmit={async (input) => {
          const event = await createEvent(team.id, input);
          router.replace(`/teams/${team.id}/events/${event.id}`);
        }}
      />
    </>
  );
}

export default function NewEventPage() {
  // useSearchParams を使う部品は Suspense で囲む (Next.js の決まり)
  return (
    <Suspense fallback={<Loading />}>
      <NewEvent />
    </Suspense>
  );
}
