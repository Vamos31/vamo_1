// 招待の API。型は backend/app/schemas/invitation.py と対応させる。

import { apiFetch } from "@/lib/api/client";
import type { UserRef } from "@/lib/api/members";
import type { Role } from "@/lib/api/teams";

export type Invitation = {
  id: number;
  token: string;
  created_by: UserRef;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  status: "active" | "expired" | "revoked";
};

export type InvitationPreview = {
  team_id: number | null; // 参加済みの場合だけ入る
  team_name: string;
  already_member: boolean;
  expires_at: string;
};

export async function listInvitations(teamId: number): Promise<Invitation[]> {
  const data = await apiFetch<{ items: Invitation[] }>(`/teams/${teamId}/invitations`);
  return data.items;
}

export function createInvitation(teamId: number) {
  return apiFetch(`/teams/${teamId}/invitations`, { method: "POST" });
}

export function revokeInvitation(teamId: number, invitationId: number) {
  return apiFetch(`/teams/${teamId}/invitations/${invitationId}`, { method: "DELETE" });
}

export function previewInvitation(token: string) {
  return apiFetch<InvitationPreview>(`/invitations/${encodeURIComponent(token)}`);
}

export function acceptInvitation(token: string) {
  return apiFetch<{ team_id: number; role: Role; rejoined: boolean }>(
    `/invitations/${encodeURIComponent(token)}/accept`,
    { method: "POST" },
  );
}

const TOKEN = /^[A-Za-z0-9_-]{20,100}$/;

// 貼り付けられた文字列 (URL、パス、トークンのみ) から、招待トークンを取り出す
export function extractToken(input: string): string | null {
  const text = input.trim();
  const fromUrl = text.match(/\/invite\/([A-Za-z0-9_-]+)/)?.[1];
  const token = fromUrl ?? text;
  return TOKEN.test(token) ? token : null;
}
