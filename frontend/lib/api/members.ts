// メンバーの API。型は backend/app/schemas/member.py と対応させる。

import { apiFetch } from "@/lib/api/client";
import type { Role } from "@/lib/api/teams";

export type UserRef = {
  user_id: number;
  name: string;
};

export type Member = UserRef & {
  email: string | null; // 幹事にだけ返る
  role: Role;
  joined_at: string;
  left_at: string | null;
};

export async function listMembers(teamId: number, includeLeft = false): Promise<Member[]> {
  const query = includeLeft ? "?include_left=true" : "";
  const data = await apiFetch<{ items: Member[] }>(`/teams/${teamId}/members${query}`);
  return data.items;
}

export function changeRole(teamId: number, userId: number, role: Role) {
  return apiFetch(`/teams/${teamId}/members/${userId}`, { method: "PATCH", body: { role } });
}

export function removeMember(teamId: number, userId: number) {
  return apiFetch(`/teams/${teamId}/members/${userId}`, { method: "DELETE" });
}
