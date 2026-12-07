// Період для дашбордів. Зберігається в URL (?period=7d або ?period=custom&from=…&to=…).
// Дні рахуються в UTC — так само на сервері (SSR) і в браузері, і так само,
// як адаптери групують метрики по днях.
import { z } from "zod";

import type { DateRange } from "@/core/types";

import { formatDay } from "./format";

export const PERIODS = ["today", "7d", "30d", "custom"] as const;
export type Period = (typeof PERIODS)[number];

export const PERIOD_LABELS: Record<Period, string> = {
  today: "Сьогодні",
  "7d": "7 днів",
  "30d": "30 днів",
  custom: "Свій період",
};

const DEFAULT_PERIOD: Period = "7d";
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_CUSTOM_DAYS = 366;
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Search params періоду. Усі поля опційні, некоректні значення відкидаються. */
export const periodSearchSchema = z.object({
  period: z.enum(PERIODS).optional().catch(undefined),
  from: isoDay.optional().catch(undefined),
  to: isoDay.optional().catch(undefined),
});

export type PeriodSearch = z.infer<typeof periodSearchSchema>;

/** Обраний період: дні `from`…`to` включно (YYYY-MM-DD, UTC). */
export type ResolvedPeriod = { period: Period; from: string; to: string };

const toDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const parseDay = (day: string) => Date.parse(`${day}T00:00:00.000Z`);

export function todayUtc(): string {
  return toDay(Date.now());
}

export function resolvePeriod(search: PeriodSearch): ResolvedPeriod {
  const today = parseDay(todayUtc());
  const period = search.period ?? DEFAULT_PERIOD;

  if (period === "custom" && search.from && search.to) {
    const from = parseDay(search.from);
    const to = parseDay(search.to);
    if (!Number.isNaN(from) && !Number.isNaN(to) && from <= to) {
      const days = (to - from) / DAY_MS + 1;
      if (days <= MAX_CUSTOM_DAYS) return { period, from: search.from, to: search.to };
    }
  }

  const back = period === "today" ? 0 : period === "30d" ? 29 : 6;
  return {
    period: period === "custom" ? DEFAULT_PERIOD : period,
    from: toDay(today - back * DAY_MS),
    to: toDay(today),
  };
}

/** Період → діапазон для адаптера (`to` не включно). */
export function toDateRange(p: ResolvedPeriod): DateRange {
  return {
    from: new Date(parseDay(p.from)).toISOString(),
    to: new Date(parseDay(p.to) + DAY_MS).toISOString(),
  };
}

/** Усі дні періоду — щоб на графіку були й дні без замовлень. */
export function periodDays(p: ResolvedPeriod): string[] {
  const days: string[] = [];
  for (let ms = parseDay(p.from); ms <= parseDay(p.to); ms += DAY_MS) days.push(toDay(ms));
  return days;
}

/** Search params для посилань, що зберігають поточний період. */
export function periodToSearch(p: ResolvedPeriod): PeriodSearch {
  return p.period === "custom"
    ? { period: "custom", from: p.from, to: p.to }
    : p.period === DEFAULT_PERIOD
      ? {}
      : { period: p.period };
}

/** Підпис періоду: «Сьогодні, 3 груд.» або «27 лист. – 3 груд.». */
export function periodTitle(p: ResolvedPeriod): string {
  if (p.period === "today") return `Сьогодні, ${formatDay(p.to)}`;
  return p.from === p.to ? formatDay(p.from) : `${formatDay(p.from)} – ${formatDay(p.to)}`;
}
