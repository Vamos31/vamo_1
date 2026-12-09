// 日程と出欠の API。型は backend/app/schemas/event.py・attendance.py と対応させる。

import { apiFetch } from "@/lib/api/client";
import type { MatchSummary } from "@/lib/api/matches";
import type { UserRef } from "@/lib/api/members";

export type EventType = "match" | "practice" | "other";
export type AttendanceStatus = "attending" | "undecided" | "not_attending";

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  match: "試合",
  practice: "練習",
  other: "その他",
};

// 画面の表示順もこの順
export const STATUSES: { value: AttendanceStatus; mark: string; label: string }[] = [
  { value: "attending", mark: "○", label: "参加" },
  { value: "undecided", mark: "△", label: "未定" },
  { value: "not_attending", mark: "×", label: "欠席" },
];

// 作成・更新で送る項目
export type EventInput = {
  type: EventType;
  title: string;
  starts_at: string | null;
  ends_at: string | null;
  location: string;
  note: string;
  attendance_deadline: string | null;
  competition_id: number | null; // 試合のときだけ。なければ「大会なし」
};

type EventBase = {
  id: number;
  team_id: number;
  type: EventType;
  title: string;
  starts_at: string;
  ends_at: string | null;
  location: string | null;
  note: string | null;
  attendance_deadline: string | null;
  competition: { id: number; name: string } | null; // 属する大会
  created_by: UserRef;
  created_at: string;
  updated_at: string;
};

export type Counts = Record<AttendanceStatus | "unanswered", number>;

export type EventListItem = EventBase & {
  my_status: AttendanceStatus | null;
  my_comment: string | null;
  is_past: boolean; // 昨日以前の日程
  is_deadline_passed: boolean;
  is_deadline_soon: boolean;
  counts: Counts;
  match: MatchSummary | null; // 試合結果が登録されていれば
};

export type AttendanceEntry = UserRef & {
  status: AttendanceStatus;
  comment: string | null;
  updated_by: UserRef;
  updated_at: string;
  is_former_member: boolean;
};

export type EventDetail = EventBase & {
  my_attendance: { status: AttendanceStatus; comment: string | null } | null;
  can_answer: boolean;
  is_deadline_passed: boolean;
  summary: Counts;
  match: MatchSummary | null; // 試合結果が登録されていれば
  attendances: AttendanceEntry[];
  unanswered: UserRef[];
};

export function listEvents(
  teamId: number,
  params: {
    period?: "past";
    from?: string;
    to?: string;
    order?: "asc" | "desc";
    has_result?: boolean; // 結果が登録された試合だけ
    competition_id?: number; // 大会で絞り込む
    limit?: number;
    offset?: number;
  } = {},
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) query.set(key, String(value));
  }
  return apiFetch<{ items: EventListItem[]; total: number }>(`/teams/${teamId}/events?${query}`);
}

export function getEvent(teamId: number, eventId: number) {
  return apiFetch<EventDetail>(`/teams/${teamId}/events/${eventId}`);
}

export function createEvent(teamId: number, input: EventInput) {
  return apiFetch<EventBase>(`/teams/${teamId}/events`, { method: "POST", body: input });
}

export function updateEvent(teamId: number, eventId: number, input: EventInput) {
  return apiFetch<EventBase>(`/teams/${teamId}/events/${eventId}`, { method: "PATCH", body: input });
}

export function deleteEvent(teamId: number, eventId: number) {
  return apiFetch(`/teams/${teamId}/events/${eventId}`, { method: "DELETE" });
}

export function answerAttendance(
  teamId: number,
  eventId: number,
  userId: number,
  status: AttendanceStatus,
  comment: string | null,
) {
  return apiFetch(`/teams/${teamId}/events/${eventId}/attendances/${userId}`, {
    method: "PUT",
    body: { status, comment },
  });
}
