// Спільні для всіх проєктів групи статусів: назви й кольори бейджів та графіків.
import type { StatusGroup } from "@/core/types";

export const STATUS_GROUP_STYLE: Record<
  StatusGroup,
  { label: string; color: string; badge: string }
> = {
  new: { label: "Нові", color: "#38bdf8", badge: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  pending_payment: {
    label: "Очікують оплати",
    color: "#f59e0b",
    badge: "bg-amber-50 text-amber-800 ring-amber-600/20",
  },
  paid: { label: "Оплачені", color: "#14b8a6", badge: "bg-teal-50 text-teal-700 ring-teal-600/20" },
  in_progress: {
    label: "В роботі",
    color: "#8b5cf6",
    badge: "bg-violet-50 text-violet-700 ring-violet-600/20",
  },
  completed: {
    label: "Виконані",
    color: "#22c55e",
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  },
  cancelled: {
    label: "Скасовані",
    color: "#a8a29e",
    badge: "bg-stone-100 text-stone-600 ring-stone-500/20",
  },
  failed: {
    label: "Помилки",
    color: "#f43f5e",
    badge: "bg-rose-50 text-rose-700 ring-rose-600/20",
  },
};

/** Колір для статусу без відомої групи. */
export const UNKNOWN_STATUS_STYLE = {
  label: "Інше",
  color: "#d6d3d1",
  badge: "bg-muted text-muted-foreground ring-border",
};
