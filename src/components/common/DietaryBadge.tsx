import type { DietaryTag } from "@/lib/types";

export function DietaryBadge({ tag, size = "sm" }: { tag: DietaryTag; size?: "sm" | "md" }) {
  const isVeg = tag === "veg" || tag === "vegan";
  const boxSize = size === "md" ? "h-4 w-4" : "h-3.5 w-3.5";
  const dotSize = size === "md" ? "h-2 w-2" : "h-1.5 w-1.5";
  const borderColor = isVeg ? "border-emerald-600" : tag === "egg" ? "border-amber-600" : "border-rose-600";
  const fillColor = isVeg ? "bg-emerald-600" : tag === "egg" ? "bg-amber-600" : "bg-rose-600";
  const label = tag === "vegan" ? "Vegan" : tag === "veg" ? "Veg" : tag === "egg" ? "Egg" : "Non-Veg";

  return (
    <span className="inline-flex items-center gap-1.5" title={label}>
      <span
        className={`inline-flex ${boxSize} items-center justify-center rounded-[3px] border-[1.5px] ${borderColor} bg-white dark:bg-slate-900`}
      >
        <span className={`${dotSize} rounded-full ${fillColor}`} />
      </span>
      {tag === "vegan" ? (
        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
          Vegan
        </span>
      ) : null}
    </span>
  );
}
