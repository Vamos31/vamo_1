// ログインに成功したあとの移動先を決める (仕様書 4.1 節)。

import { listTeams } from "@/lib/api/teams";
import { safeNextPath } from "@/lib/next-path";

export async function afterLoginPath(next: string | null): Promise<string> {
  // 元の画面 (?next=) があれば、そこへ戻ることを優先する
  if (next) return safeNextPath(next);

  try {
    const teams = await listTeams();
    // 所属が 1 つだけなら、そのチームのホームへ直行する。0 件と 2 件以上はチーム選択へ
    return teams.length === 1 ? `/teams/${teams[0].id}` : "/teams";
  } catch {
    // ログイン自体は成功しているので、一覧の取得に失敗してもチーム選択へ進む
    return "/teams";
  }
}
