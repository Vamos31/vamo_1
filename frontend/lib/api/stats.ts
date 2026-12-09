// 成績の API。型は backend/app/schemas/match.py と対応させる。

import { apiFetch } from "@/lib/api/client";
import type { UserRef } from "@/lib/api/members";

export type TeamStats = {
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goals_for: number;
  goals_against: number;
};

export type PlayerStat = UserRef & {
  is_former_member: boolean;
  appearances: number;
  goals: number;
  assists: number;
  goal_rank: number;
};

// year は日本時間の暦年。省略すると全期間。competitionId を渡すと、その大会の試合だけ
function query(year?: number, competitionId?: number) {
  const params = new URLSearchParams();
  if (year !== undefined) params.set("year", String(year));
  if (competitionId !== undefined) params.set("competition_id", String(competitionId));
  const text = params.toString();
  return text ? `?${text}` : "";
}

export function getTeamStats(teamId: number, year?: number, competitionId?: number) {
  return apiFetch<TeamStats>(`/teams/${teamId}/stats/team${query(year, competitionId)}`);
}

export async function getPlayerStats(teamId: number, year?: number, competitionId?: number): Promise<PlayerStat[]> {
  const data = await apiFetch<{ items: PlayerStat[] }>(
    `/teams/${teamId}/stats/players${query(year, competitionId)}`,
  );
  return data.items;
}
