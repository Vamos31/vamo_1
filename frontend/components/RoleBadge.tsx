import type { Role } from "@/lib/api/teams";

// 役割の表示。色だけに頼らず、文字でも区別できるようにする
export function RoleBadge({ role }: { role: Role }) {
  const style =
    role === "admin" ? "border-emerald-600 text-emerald-600" : "border-gray-400 text-gray-500";

  return (
    <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${style}`}>
      {role === "admin" ? "幹事" : "選手"}
    </span>
  );
}
