// 試合結果の API。型は backend/app/schemas/match.py と対応させる。

import { apiFetch } from "@/lib/api/client";
import type { UserRef } from "@/lib/api/members";

export type MatchResult = "win" | "draw" | "lose";

export const RESULT_LABELS: Record<MatchResult, string> = {
  win: "勝",
  draw: "分",
  lose: "負",
};

// 日程の一覧・詳細に付く、結果の要約
export type MatchSummary = {
  opponent: string;
  our_score: number;
  opponent_score: number;
  result: MatchResult;
};

export type Participant = UserRef & { is_former_member: boolean };

export type Goal = {
  scorer: UserRef;
  assist: UserRef | null;
  minute: number | null;
};

export type MatchDetail = MatchSummary & {
  note: string | null;
  participants: Participant[];
  goals: Goal[];
  updated_at: string;
};

// 登録・更新で送る内容 (出場者と得点は、送った内容で全件入れ替わる)
export type MatchInput = {
  opponent: string;
  our_score: number | null;
  opponent_score: number | null;
  note: string;
  participant_user_ids: number[];
  goals: { scorer_user_id: number | null; assist_user_id: number | null; minute: number | null }[];
};

export function getMatch(teamId: number, eventId: number) {
  return apiFetch<MatchDetail>(`/teams/${teamId}/events/${eventId}/match`);
}

export function saveMatch(teamId: number, eventId: number, input: MatchInput) {
  return apiFetch<MatchDetail>(`/teams/${teamId}/events/${eventId}/match`, { method: "PUT", body: input });
}

export function deleteMatch(teamId: number, eventId: number) {
  return apiFetch(`/teams/${teamId}/events/${eventId}/match`, { method: "DELETE" });
}
