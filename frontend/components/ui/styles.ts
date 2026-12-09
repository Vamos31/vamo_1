// ボタンや枠の見た目。全画面でここを使い、形をそろえる。

type Variant = "primary" | "secondary" | "danger" | "dangerOutline";
type Size = "md" | "sm";

const BASE =
  "inline-flex items-center justify-center gap-1 rounded-md border font-medium transition-colors " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
  "disabled:cursor-not-allowed disabled:opacity-50";

const VARIANTS: Record<Variant, string> = {
  primary: "border-accent bg-accent text-on-accent enabled:hover:bg-accent-hover [a&]:hover:bg-accent-hover",
  secondary: "border-line bg-surface text-foreground enabled:hover:bg-accent-soft [a&]:hover:bg-accent-soft",
  danger: "border-danger bg-danger text-surface enabled:hover:opacity-90",
  dangerOutline: "border-line bg-surface text-danger enabled:hover:bg-danger-soft",
};

const SIZES: Record<Size, string> = {
  md: "min-h-10 px-4 py-2 text-sm",
  sm: "min-h-8 px-3 py-1 text-xs",
};

export function button(variant: Variant = "primary", size: Size = "md"): string {
  return `${BASE} ${VARIANTS[variant]} ${SIZES[size]}`;
}

export const CARD = "rounded-lg border border-line bg-surface";

export const TEXT_LINK = "text-sm text-accent underline underline-offset-2";
