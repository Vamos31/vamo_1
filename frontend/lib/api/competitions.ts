// 大会・リーグ戦の API。型は backend/app/schemas/competition.py と対応させる。

import { apiFetch } from "@/lib/api/client";

export type Competition = {
  id: number;
  team_id: number;
  name: string;
  starts_on: string | null; // 2026-04-01 の形
  ends_on: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
  event_count: number; // 大会に入っている試合の日程数
  // 結果が登録された試合の戦績
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goals_for: number;
  goals_against: number;
};

// 作成・更新で送る項目
export type CompetitionInput = {
  name: string;
  starts_on: string | null;
  ends_on: string | null;
  note: string;
};

export async function listCompetitions(teamId: number): Promise<Competition[]> {
  const data = await apiFetch<{ items: Competition[] }>(`/teams/${teamId}/competitions`);
  return data.items;
}

export function getCompetition(teamId: number, competitionId: number) {
  return apiFetch<Competition>(`/teams/${teamId}/competitions/${competitionId}`);
}

export function createCompetition(teamId: number, input: CompetitionInput) {
  return apiFetch<Competition>(`/teams/${teamId}/competitions`, { method: "POST", body: input });
}

export function updateCompetition(teamId: number, competitionId: number, input: CompetitionInput) {
  return apiFetch<Competition>(`/teams/${teamId}/competitions/${competitionId}`, {
    method: "PATCH",
    body: input,
  });
}

export function deleteCompetition(teamId: number, competitionId: number) {
  return apiFetch(`/teams/${teamId}/competitions/${competitionId}`, { method: "DELETE" });
}
