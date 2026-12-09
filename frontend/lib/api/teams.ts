// チームの API を呼び出す関数。型は backend/app/schemas/team.py と対応させる。

import { apiFetch } from "@/lib/api/client";

// 役割。この 2 つの文字列以外は入らない
export type Role = "admin" | "member";

// POST /teams の返り値
export type Team = {
  id: number;
  name: string;
  role: Role;
  created_at: string; // 日時は JSON では文字列で届く
};

// GET /teams の一覧の 1 件
export type TeamListItem = {
  id: number;
  name: string;
  role: Role;
  joined_at: string;
};

// GET /teams/{team_id} の返り値。Team の項目に member_count を足した形
export type TeamDetail = Team & {
  member_count: number;
};

// 自分が所属しているチームの一覧
export async function listTeams(): Promise<TeamListItem[]> {
  const data = await apiFetch<{ items: TeamListItem[] }>("/teams");
  return data.items;
}

// チームを作成する
export function createTeam(name: string): Promise<Team> {
  return apiFetch<Team>("/teams", { method: "POST", body: { name } });
}

// チームの詳細。teamId は URL から取り出すと文字列なので、両方受け付ける
export function getTeam(teamId: number | string): Promise<TeamDetail> {
  return apiFetch<TeamDetail>(`/teams/${teamId}`);
}
