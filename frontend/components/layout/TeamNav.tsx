"use client";

// チーム内のメニュー。広い画面では左側に縦並び、スマホでは上に横並び。

import Link from "next/link";
import { usePathname } from "next/navigation";

import type { TeamDetail } from "@/lib/api/teams";

type Item = {
  label: string;
  path: string; // /teams/{id} より後ろの部分
  adminOnly?: boolean;
};

const ITEMS: Item[] = [
  { label: "ホーム", path: "" },
  { label: "日程", path: "/events" },
  { label: "大会", path: "/competitions" },
  { label: "成績", path: "/stats" },
  { label: "メンバー", path: "/members" },
  { label: "招待リンク", path: "/invitations", adminOnly: true },
];

export function TeamNav({ team }: { team: TeamDetail }) {
  const pathname = usePathname();
  const base = `/teams/${team.id}`;
  // 幹事専用の項目は選手に出さない (実際の保護は API 側の権限チェックで行う)
  const items = ITEMS.filter((item) => !item.adminOnly || team.role === "admin");

  return (
    <nav
      aria-label="チームのメニュー"
      className="border-b border-line bg-surface md:w-48 md:shrink-0 md:border-r md:border-b-0 md:bg-transparent"
    >
      <ul className="flex overflow-x-auto px-2 md:flex-col md:gap-1 md:px-3 md:py-6">
        {items.map((item) => {
          const href = `${base}${item.path}`;
          const active = item.path === "" ? pathname === base : pathname.startsWith(href);

          return (
            <li key={item.label} className="shrink-0">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`block border-b-2 px-3 py-3 text-sm md:rounded-md md:border-b-0 md:py-2 ${
                  active
                    ? "border-accent font-bold text-accent md:bg-accent-soft"
                    : "border-transparent hover:bg-accent-soft"
                }`}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
