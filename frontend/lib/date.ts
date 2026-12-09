// 日時の表示と入力。端末の設定にかかわらず、日本時間 (JST) で扱う (仕様書 6.1 節)。

const FORMAT = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parts(iso: string) {
  return Object.fromEntries(FORMAT.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
}

// 2026/11/21(土)
export function formatDate(iso: string): string {
  const p = parts(iso);
  return `${p.year}/${p.month}/${p.day}(${p.weekday})`;
}

// 2026/11/21(土) 09:00
export function formatDateTime(iso: string): string {
  const p = parts(iso);
  return `${formatDate(iso)} ${p.hour}:${p.minute}`;
}

// 2026/11/21(土) 09:00〜11:00 (日をまたぐ場合は終了側にも日付を付ける)
export function formatPeriod(startsAt: string, endsAt: string | null): string {
  const start = formatDateTime(startsAt);
  if (!endsAt) return start;
  const end = formatDateTime(endsAt);
  return formatDate(startsAt) === formatDate(endsAt) ? `${start}〜${end.slice(-5)}` : `${start}〜${end}`;
}

// 入力欄 (datetime-local) に入れる形: 2026-11-21T09:00
export function toInputValue(iso: string | null): string {
  if (!iso) return "";
  const p = parts(iso);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// 入力欄の値 (JST) を、API に送る UTC の形にする
export function fromInputValue(value: string): string | null {
  return value ? new Date(`${value}:00+09:00`).toISOString() : null;
}

// 日付だけの値 (2026-04-01) を 2026/04/01 の形にする。時刻を持たないので、時差の影響を受けない
export function formatDay(day: string): string {
  return day.replaceAll("-", "/");
}

// 2026/04/01〜2026/06/30。片方だけのときは 2026/04/01〜 や 〜2026/06/30。どちらもなければ null
export function formatDayRange(start: string | null, end: string | null): string | null {
  if (!start && !end) return null;
  return `${start ? formatDay(start) : ""}〜${end ? formatDay(end) : ""}`;
}
