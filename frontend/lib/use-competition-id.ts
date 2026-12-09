"use client";

import { notFound, useParams } from "next/navigation";

// URL の大会 ID。数字でなければ「ページが見つかりません」にする
export function useCompetitionId(): number {
  const { competitionId } = useParams<{ competitionId: string }>();
  if (!/^[1-9]\d{0,14}$/.test(competitionId)) notFound();
  return Number(competitionId);
}
