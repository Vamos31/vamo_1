"use client";

// チーム選択画面。所属チームの一覧、チーム作成と招待リンクでの参加の入口。
// ログインの確認とヘッダは layout.tsx が行う。

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";

import { RoleBadge } from "@/components/RoleBadge";
import { TextField } from "@/components/ui/fields";
import { EmptyState, PageHeader } from "@/components/ui/parts";
import { button, CARD } from "@/components/ui/styles";
import { extractToken } from "@/lib/api/invitations";
import { useSession } from "@/lib/contexts";

function JoinByLink() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [error, setError] = useState("");

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = extractToken(input);
    if (token) {
      router.push(`/invite/${token}`);
    } else {
      setError("招待リンクの URL をそのまま貼り付けてください");
    }
  }

  return (
    <form onSubmit={handleSubmit} className={`${CARD} mt-8 p-4`}>
      <TextField
        label="招待リンクで参加する"
        value={input}
        onChange={(e) => {
          setInput(e.target.value);
          setError("");
        }}
        error={error}
        hint="幹事から受け取った URL を貼り付けてください。"
        placeholder="http://.../invite/..."
        autoComplete="off"
      />
      <button type="submit" disabled={!input.trim()} className={`mt-3 ${button("secondary")}`}>
        参加画面へ
      </button>
    </form>
  );
}

export default function TeamsPage() {
  const { teams } = useSession();

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6">
      <PageHeader
        title="チーム一覧"
        actions={
          teams.length > 0 && (
            <Link href="/teams/new" className={button()}>
              チームを作る
            </Link>
          )
        }
      />

      {teams.length === 0 ? (
        <EmptyState
          title="まだチームに所属していません"
          description="チームを作るか、下の欄に招待リンクを貼り付けて参加してください。"
        >
          <Link href="/teams/new" className={button()}>
            チームを作る
          </Link>
        </EmptyState>
      ) : (
        <ul className={`${CARD} divide-y divide-line overflow-hidden`}>
          {teams.map((team) => (
            <li key={team.id}>
              <Link
                href={`/teams/${team.id}`}
                className="flex items-center gap-3 px-4 py-4 hover:bg-accent-soft"
              >
                <span className="min-w-0 flex-1 break-words font-medium">{team.name}</span>
                <RoleBadge role={team.role} />
                <span aria-hidden="true" className="text-muted">
                  ›
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <JoinByLink />
    </main>
  );
}
