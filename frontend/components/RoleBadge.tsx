import type { Role } from "@/lib/api/teams";

// 役割の表示。色だけに頼らず、文字でも区別できるようにする
export function RoleBadge({ role }: { role: Role }) {
  const style = role === "admin" ? "border-accent/40 bg-accent-soft text-accent" : "border-line text-muted";

  return (
    <span className={`shrink-0 rounded border px-1.5 py-0.5 text-xs font-medium ${style}`}>
      {role === "admin" ? "幹事" : "選手"}
    </span>
  );
}
