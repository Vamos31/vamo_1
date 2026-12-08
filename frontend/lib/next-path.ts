// ログインや登録のあとの移動先 (URL の ?next=) を扱う。

// next は利用者が自由に書き換えられるので、このアプリ内のパスだけを許可する。
// 外部サイトの URL や "javascript:..." が指定されたら、/teams にする。
export function safeNextPath(next: string | null): string {
  if (next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\")) {
    return next;
  }
  return "/teams";
}
