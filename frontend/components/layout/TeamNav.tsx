"use client";

// チーム内のナビ。広い画面では左側に縦並び、スマホでは上に横並び。

import Link from "next/link";
import { usePathname } from "next/navigation";

import type { TeamDetail } from "@/lib/api/teams";

type Item = {
  label: string;
  path: string; // /teams/{id} より後ろの部分
  adminOnly?: boolean;
  ready: boolean; // 画面ができたら true にする
};

const ITEMS: Item[] = [
  { label: "ホーム", path: "", ready: true },
  { label: "日程", path: "/events", ready: false },
  { label: "メンバー", path: "/members", ready: false },
  { label: "招待リンク", path: "/invitations", adminOnly: true, ready: false },
];

export function TeamNav({ team }: { team: TeamDetail }) {
  const pathname = usePathname();
  const base = `/teams/${team.id}`;
  // 幹事専用の項目は選手に出さない (実際の保護は API 側の権限チェックで行う)
  const items = ITEMS.filter((item) => !item.adminOnly || team.role === "admin");

  return (
    <nav aria-label="チームのメニュー" className="md:w-44 md:shrink-0">
      <ul className="flex gap-1 overflow-x-auto md:flex-col">
        {items.map((item) => {
          const href = `${base}${item.path}`;
          const active = item.path === "" ? pathname === base : pathname.startsWith(href);

          return (
            <li key={item.label} className="shrink-0">
              {item.ready ? (
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`block rounded-md px-3 py-2 text-sm ${
                    active ? "bg-emerald-700 font-medium text-white" : "hover:bg-gray-500/10"
                  }`}
                >
                  {item.label}
                </Link>
              ) : (
                // まだ画面がない項目は、押せない形で見せる
                <span aria-disabled="true" className="block px-3 py-2 text-sm text-gray-500">
                  {item.label}
                  <span className="ml-1 text-xs">(準備中)</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
