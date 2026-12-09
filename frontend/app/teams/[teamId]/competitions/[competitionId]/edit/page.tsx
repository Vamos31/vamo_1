"use client";

// 大会の編集 (幹事のみ)。

import { useRouter } from "next/navigation";
import { useCallback } from "react";

import { CompetitionForm, toCompetitionValues } from "@/components/competitions/CompetitionForm";
import { LoadError, Loading } from "@/components/LoadState";
import { Forbidden, PageHeader } from "@/components/ui/parts";
import { getCompetition, updateCompetition } from "@/lib/api/competitions";
import { useTeam } from "@/lib/contexts";
import { useCompetitionId } from "@/lib/use-competition-id";
import { useLoad } from "@/lib/use-load";

export default function EditCompetitionPage() {
  const router = useRouter();
  const team = useTeam();
  const competitionId = useCompetitionId();
  const { data, error, reload } = useLoad(
    useCallback(() => getCompetition(team.id, competitionId), [team.id, competitionId]),
  );
  const detailHref = `/teams/${team.id}/competitions/${competitionId}`;

  if (team.role !== "admin") return <Forbidden />;
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <Loading />;

  return (
    <>
      <PageHeader title="大会を編集" />
      <CompetitionForm
        initial={toCompetitionValues(data)}
        submitLabel="保存する"
        cancelHref={detailHref}
        onSubmit={async (input) => {
          await updateCompetition(team.id, competitionId, input);
          router.replace(detailHref);
        }}
      />
    </>
  );
}
