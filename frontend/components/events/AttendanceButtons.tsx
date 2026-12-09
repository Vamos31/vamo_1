// ○ △ × を選ぶボタン。選んでいるものは色と枠、読み上げ (aria-pressed) で示す。

import { STATUSES, type AttendanceStatus } from "@/lib/api/events";

export function AttendanceButtons({
  value,
  onSelect,
  disabled,
}: {
  value: AttendanceStatus | null;
  onSelect: (status: AttendanceStatus) => void;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label="出欠" className="grid grid-cols-3 gap-2 sm:flex">
      {STATUSES.map((status) => {
        const selected = value === status.value;
        return (
          <button
            key={status.value}
            type="button"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => onSelect(status.value)}
            className={`min-h-10 rounded-md border px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 sm:min-w-24 ${
              selected
                ? "border-accent bg-accent text-on-accent"
                : "border-line bg-surface enabled:hover:bg-accent-soft"
            }`}
          >
            <span aria-hidden="true">{status.mark} </span>
            {status.label}
          </button>
        );
      })}
    </div>
  );
}
