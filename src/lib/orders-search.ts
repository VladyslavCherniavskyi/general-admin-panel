// Фільтри таблиці замовлень у URL (search params), з валідацією через zod.
import { z } from "zod";

import { STATUS_GROUPS, type DateRange } from "@/core/types";

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Один елемент у URL (?products=song) теж приймаємо як список. */
const list = <T extends z.ZodTypeAny>(item: T) =>
  z
    .preprocess((v) => (typeof v === "string" ? [v] : v), z.array(item).max(50))
    .optional()
    .catch(undefined);

export const ordersSearchSchema = z.object({
  projects: list(z.string().min(1).max(100)),
  groups: list(z.enum(STATUS_GROUPS)),
  statuses: list(z.string().min(1).max(100)),
  products: list(z.string().min(1).max(100)),
  from: isoDay.optional().catch(undefined),
  to: isoDay.optional().catch(undefined),
  q: z.string().max(200).optional().catch(undefined),
  /** Відкрите в панелі замовлення: `<projectId>:<orderId>`. */
  order: z.string().min(3).max(300).optional().catch(undefined),
});

export type OrdersSearch = z.infer<typeof ordersSearchSchema>;

/** Прибирає порожні значення, щоб URL лишався коротким. */
export function cleanSearch(search: OrdersSearch): OrdersSearch {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(search)) {
    if (Array.isArray(value) ? value.length > 0 : value !== undefined && value !== "") {
      out[key] = value;
    }
  }
  return out as OrdersSearch;
}

/** Чи задано хоч один фільтр (відкрита панель замовлення — не фільтр). */
export function hasFilters(search: OrdersSearch): boolean {
  const { order: _order, ...filters } = cleanSearch(search);
  return Object.keys(filters).length > 0;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Дні from…to (включно, UTC) → діапазон для адаптера; без дат — `undefined`. */
export function searchRange(search: OrdersSearch): DateRange | undefined {
  if (!search.from && !search.to) return undefined;
  const from = search.from ? Date.parse(`${search.from}T00:00:00.000Z`) : Date.UTC(2000, 0, 1);
  const to = search.to
    ? Date.parse(`${search.to}T00:00:00.000Z`) + DAY_MS
    : Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`) + DAY_MS;
  if (Number.isNaN(from) || Number.isNaN(to) || from >= to) return undefined;
  return { from: new Date(from).toISOString(), to: new Date(to).toISOString() };
}
