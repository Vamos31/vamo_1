"use client";

import { notFound, useParams } from "next/navigation";

// URL の日程 ID。数字でなければ「ページが見つかりません」にする
export function useEventId(): number {
  const { eventId } = useParams<{ eventId: string }>();
  if (!/^[1-9]\d{0,14}$/.test(eventId)) notFound();
  return Number(eventId);
}
