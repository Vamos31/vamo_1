"use client";

// 大会の作成 (幹事のみ)。

import { useRouter } from "next/navigation";

import { CompetitionForm, EMPTY_COMPETITION } from "@/components/competitions/CompetitionForm";
import { Forbidden, PageHeader } from "@/components/ui/parts";
import { createCompetition } from "@/lib/api/competitions";
import { useTeam } from "@/lib/contexts";

export default function NewCompetitionPage() {
  const router = useRouter();
  const team = useTeam();

  if (team.role !== "admin") return <Forbidden />;

  return (
    <>
      <PageHeader title="大会を作る" />
      <CompetitionForm
        initial={EMPTY_COMPETITION}
        submitLabel="作成する"
        cancelHref={`/teams/${team.id}/competitions`}
        onSubmit={async (input) => {
          const created = await createCompetition(team.id, input);
          router.replace(`/teams/${team.id}/competitions/${created.id}`);
        }}
      />
    </>
  );
}
