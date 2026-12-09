// layout で取得したデータを、中の画面に渡す仕組み (React の Context)。

import { createContext, useContext } from "react";

import type { TeamDetail, TeamListItem } from "@/lib/api/teams";

export type User = {
  id: number;
  name: string;
  email: string;
};

// ログイン中の人と、その所属チーム (app/teams/layout.tsx が用意する)
export const SessionContext = createContext<{ user: User; teams: TeamListItem[] } | null>(null);

// 開いているチーム (app/teams/[teamId]/layout.tsx が用意する)
// reload は、自分の役割を変えたときなどにチームの情報を取り直す
export const TeamContext = createContext<{ team: TeamDetail; reload: () => void } | null>(null);

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession は /teams 配下の画面で使ってください");
  return value;
}

function useTeamContext() {
  const value = useContext(TeamContext);
  if (!value) throw new Error("useTeam は /teams/[teamId] 配下の画面で使ってください");
  return value;
}

export function useTeam() {
  return useTeamContext().team;
}

export function useReloadTeam() {
  return useTeamContext().reload;
}
