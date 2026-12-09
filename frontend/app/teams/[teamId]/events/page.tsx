"use client";

// 日程一覧。「今後」「過去」「月ごと」を切り替える。選んだ表示は URL に残る (戻っても保たれる)。

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback } from "react";

import { EventCard } from "@/components/events/EventCard";
import { LoadError, Loading } from "@/components/LoadState";
import { SelectField } from "@/components/ui/fields";
import { EmptyState, PageHeader } from "@/components/ui/parts";
import { button } from "@/components/ui/styles";
import { listCompetitions } from "@/lib/api/competitions";
import { listEvents } from "@/lib/api/events";
import { useTeam } from "@/lib/contexts";
import { toInputValue } from "@/lib/date";
import { useLoad } from "@/lib/use-load";

const PAGE_SIZE = 50;
const VIEWS = [
  { value: "upcoming", label: "今後" },
  { value: "past", label: "過去" },
  { value: "month", label: "月ごと" },
] as const;

// "2026-11" に月を足し引きする
function addMonths(month: string, diff: number): string {
  const [year, m] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, m - 1 + diff, 1));
  return date.toISOString().slice(0, 7);
}

function EventList() {
  const router = useRouter();
  const team = useTeam();
  const params = useSearchParams();
  const base = `/teams/${team.id}/events`;

  const view = VIEWS.find((v) => v.value === params.get("view"))?.value ?? "upcoming";
  const requested = params.get("month") ?? "";
  const month = /^20\d\d-(0[1-9]|1[0-2])$/.test(requested)
    ? requested
    : toInputValue(new Date().toISOString()).slice(0, 7); // 今月 (日本時間)
  // 大会で絞り込む (?competition=)
  const requestedCompetition = params.get("competition") ?? "";
  const competition = /^[1-9]\d{0,14}$/.test(requestedCompetition) ? requestedCompetition : "";
  const { data: competitions } = useLoad(useCallback(() => listCompetitions(team.id).catch(() => []), [team.id]));
  const page = Math.max(1, Math.floor(Number(params.get("page"))) || 1);

  const { data, error, reload } = useLoad(
    useCallback(
      () =>
        listEvents(team.id, {
          ...(view === "past" && { period: "past" as const }),
          ...(view === "month" && { from: `${month}-01`, to: `${addMonths(month, 1)}-01` }),
          ...(competition && { competition_id: Number(competition) }),
          limit: PAGE_SIZE,
          offset: (page - 1) * PAGE_SIZE,
        }),
      [team.id, view, month, page, competition],
    ),
  );

  const href = (next: { view: string; month?: string; page?: number; competition?: string }) => {
    const query = new URLSearchParams({ view: next.view });
    const nextCompetition = next.competition ?? competition;
    if (nextCompetition) query.set("competition", nextCompetition);
    if (next.view === "month") query.set("month", next.month ?? month);
    if (next.page && next.page > 1) query.set("page", String(next.page));
    return `${base}?${query}`;
  };

  return (
    <>
      <PageHeader
        title="日程"
        actions={
          team.role === "admin" && (
            <Link href={`${base}/new`} className={button()}>
              日程を作る
            </Link>
          )
        }
      />

      <nav aria-label="表示する期間" className="mb-4 flex gap-1 border-b border-line">
        {VIEWS.map((v) => (
          <Link
            key={v.value}
            href={href({ view: v.value })}
            aria-current={view === v.value ? "page" : undefined}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${
              view === v.value ? "border-accent font-bold text-accent" : "border-transparent text-muted"
            }`}
          >
            {v.label}
          </Link>
        ))}
      </nav>

      {((competitions && competitions.length > 0) || competition) && (
        <div className="mb-4 max-w-64">
          <SelectField
            label="大会で絞り込む"
            value={competition}
            onChange={(e) => router.push(href({ view, competition: e.target.value }))}
          >
            <option value="">すべての日程</option>
            {competitions?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
        </div>
      )}

      {view === "month" && (
        <div className="mb-4 flex items-center justify-between gap-2 sm:justify-start">
          <Link href={href({ view, month: addMonths(month, -1) })} className={button("secondary", "sm")}>
            前の月
          </Link>
          <span className="min-w-28 text-center font-bold">
            {Number(month.slice(0, 4))}年{Number(month.slice(5))}月
          </span>
          <Link href={href({ view, month: addMonths(month, 1) })} className={button("secondary", "sm")}>
            次の月
          </Link>
        </div>
      )}

      {error ? (
        <LoadError message={error} onRetry={reload} />
      ) : !data ? (
        <Loading />
      ) : data.items.length === 0 ? (
        <EmptyState
          title={
            view === "past"
              ? "過去の日程はありません"
              : view === "month"
                ? "この月の日程はありません"
                : "これからの日程はありません"
          }
          description={
            view === "upcoming"
              ? team.role === "admin"
                ? "「日程を作る」から、練習や試合を登録してください。"
                : "幹事が日程を登録すると、ここに表示されます。"
              : undefined
          }
        />
      ) : (
        <>
          <ul className="space-y-3">
            {data.items.map((event) => (
              <EventCard key={event.id} event={event} onAnswered={reload} />
            ))}
          </ul>
          {data.total > PAGE_SIZE && (
            <div className="mt-4 flex items-center justify-between gap-2 text-sm">
              {page > 1 ? (
                <Link href={href({ view, page: page - 1 })} className={button("secondary", "sm")}>
                  前へ
                </Link>
              ) : (
                <span />
              )}
              <span className="text-muted">
                {data.total} 件中 {(page - 1) * PAGE_SIZE + 1}〜{(page - 1) * PAGE_SIZE + data.items.length} 件
              </span>
              {page * PAGE_SIZE < data.total ? (
                <Link href={href({ view, page: page + 1 })} className={button("secondary", "sm")}>
                  次へ
                </Link>
              ) : (
                <span />
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}

export default function EventsPage() {
  // useSearchParams を使う部品は Suspense で囲む (Next.js の決まり)
  return (
    <Suspense fallback={<Loading />}>
      <EventList />
    </Suspense>
  );
}
