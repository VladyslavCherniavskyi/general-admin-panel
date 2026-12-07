import type { StatusGroup } from "@/core/types";
import { STATUS_GROUP_STYLE, UNKNOWN_STATUS_STYLE } from "@/lib/status-groups";
import { cn } from "@/lib/utils";

/** Бейдж статусу: текст — назва статусу проєкту, колір — його спільна група. */
export function StatusBadge({ label, group }: { label: string; group: StatusGroup | undefined }) {
  const style = group ? STATUS_GROUP_STYLE[group] : UNKNOWN_STATUS_STYLE;
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        style.badge,
      )}
    >
      {label}
    </span>
  );
}
