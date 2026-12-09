"use client";

// 成績。チームの戦績と、選手ごとの得点・アシスト・出場回数。年と大会で絞り込める。

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback } from "react";

import { LoadError, Loading } from "@/components/LoadState";
import { PlayerTable, TeamRecord } from "@/components/stats/StatsParts";
import { SelectField } from "@/components/ui/fields";
import { EmptyState, PageHeader } from "@/components/ui/parts";
import { button } from "@/components/ui/styles";
import { listCompetitions } from "@/lib/api/competitions";
import { getPlayerStats, getTeamStats } from "@/lib/api/stats";
import { useSession, useTeam } from "@/lib/contexts";
import { toInputValue } from "@/lib/date";
import { useLoad } from "@/lib/use-load";

const YEARS_SHOWN = 10; // 今年を含めて、何年分を選べるようにするか

function Stats() {
  const router = useRouter();
  const team = useTeam();
  const { user } = useSession();
  const params = useSearchParams();
  const base = `/teams/${team.id}/stats`;

  // 大会 (?competition=)。指定がなければ、すべての試合
  const requestedCompetition = params.get("competition") ?? "";
  const competitionId = /^[1-9]\d{0,14}$/.test(requestedCompetition) ? Number(requestedCompetition) : undefined;

  // 年。既定は今年 (日本時間)。ただし大会を選んでいるときは、大会の全期間。「すべて」は ?year=all
  const thisYear = Number(toInputValue(new Date().toISOString()).slice(0, 4));
  const requestedYear = params.get("year");
  const year =
    requestedYear === "all"
      ? undefined
      : /^20\d\d$/.test(requestedYear ?? "")
        ? Number(requestedYear)
        : competitionId !== undefined
          ? undefined
          : thisYear;
  const years = Array.from({ length: YEARS_SHOWN }, (_, i) => thisYear - i);
  if (year !== undefined && !years.includes(year)) years.push(year);

  const { data: competitions } = useLoad(
    useCallback(() => listCompetitions(team.id).catch(() => []), [team.id]),
  );

  const { data, error, reload } = useLoad(
    useCallback(async () => {
      const [summary, players] = await Promise.all([
        getTeamStats(team.id, year, competitionId),
        getPlayerStats(team.id, year, competitionId),
      ]);
      return { summary, players };
    }, [team.id, year, competitionId]),
  );

  const href = (next: { year?: string; competition?: string }) => {
    const query = new URLSearchParams();
    const nextYear = next.year ?? (year === undefined ? "all" : String(year));
    const nextCompetition = next.competition ?? (competitionId === undefined ? "" : String(competitionId));
    query.set("year", nextYear);
    if (nextCompetition) query.set("competition", nextCompetition);
    return `${base}?${query}`;
  };

  const competitionName = competitions?.find((c) => c.id === competitionId)?.name;

  return (
    <>
      <PageHeader title="成績" description="登録された試合結果をもとに集計します。" />

      <div className="mb-4 flex flex-wrap gap-3">
        <div className="w-full max-w-48">
          <SelectField
            label="集計する年"
            value={year === undefined ? "all" : String(year)}
            onChange={(e) => router.push(href({ year: e.target.value }))}
          >
            {years
              .sort((a, b) => b - a)
              .map((y) => (
                <option key={y} value={y}>
                  {y}年
                </option>
              ))}
            <option value="all">すべて</option>
          </SelectField>
        </div>
        {((competitions && competitions.length > 0) || competitionId !== undefined) && (
          <div className="w-full max-w-64">
            <SelectField
              label="大会"
              value={competitionId === undefined ? "" : String(competitionId)}
              // 大会を選んだら、その大会の全期間を見せる (年の指定は付け直せる)
              onChange={(e) => router.push(href({ competition: e.target.value, year: e.target.value ? "all" : String(thisYear) }))}
            >
              <option value="">すべての試合</option>
              {competitions?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectField>
          </div>
        )}
      </div>

      {error ? (
        <LoadError message={error} onRetry={reload} />
      ) : !data ? (
        <Loading />
      ) : data.summary.played === 0 ? (
        <EmptyState
          title={
            competitionId !== undefined
              ? `${competitionName ? `「${competitionName}」` : "この大会"}${year === undefined ? "" : `の${year}年`}に、結果が登録された試合はありません`
              : year === undefined
                ? "試合結果がまだ登録されていません"
                : `${year}年に結果が登録された試合はありません`
          }
          description={
            team.role === "admin"
              ? "試合の日程を開き、「結果を入力する」から登録すると、ここに集計されます。"
              : "幹事が試合結果を登録すると、ここに集計されます。"
          }
        >
          <Link href={`/teams/${team.id}/events`} className={button("secondary")}>
            日程を見る
          </Link>
        </EmptyState>
      ) : (
        <>
          <section aria-labelledby="team-record" className="mb-6">
            <h2 id="team-record" className="mb-2 font-bold">
              チームの戦績
            </h2>
            <TeamRecord summary={data.summary} />
          </section>

          <section aria-labelledby="player-record">
            <h2 id="player-record" className="mb-2 font-bold">
              選手ごとの成績
            </h2>
            {data.players.length === 0 ? (
              <p className="text-sm text-muted">出場者の記録がありません。</p>
            ) : (
              <PlayerTable players={data.players} myId={user.id} />
            )}
          </section>
        </>
      )}
    </>
  );
}

export default function StatsPage() {
  // useSearchParams を使う部品は Suspense で囲む (Next.js の決まり)
  return (
    <Suspense fallback={<Loading />}>
      <Stats />
    </Suspense>
  );
}
