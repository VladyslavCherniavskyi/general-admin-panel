// Графіки дашбордів (Recharts через обгортку shadcn/ui chart).
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { Metrics } from "@/core/types";
import { formatDay, formatMoney, formatNumber } from "@/lib/format";

export const CHART_COLORS = {
  orders: "#fdba74",
  paidOrders: "#f97316",
  revenue: "#fb7185",
};

type DayPoint = { date: string; orders: number; paidOrders: number | null; revenue: number | null };

/** Доповнює byDay нулями для днів без замовлень. */
export function fillDays(byDay: NonNullable<Metrics["byDay"]>, days: string[]): DayPoint[] {
  const map = new Map(byDay.map((d) => [d.date, d]));
  const hasPaid = byDay.some((d) => d.paidOrders !== null);
  const hasRevenue = byDay.some((d) => d.revenue !== null);
  return days.map((date) => {
    const d = map.get(date);
    return {
      date,
      orders: d?.orders ?? 0,
      paidOrders: hasPaid ? (d?.paidOrders ?? 0) : null,
      revenue: hasRevenue ? (d?.revenue ?? 0) : null,
    };
  });
}

const sparkConfig = {
  orders: { label: "Замовлення", color: CHART_COLORS.paidOrders },
} satisfies ChartConfig;

/** Міні-графік замовлень по днях для картки проєкту. */
export function Sparkline({ data, id }: { data: DayPoint[]; id: string }) {
  const gradient = `spark-${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <ChartContainer config={sparkConfig} className="aspect-auto h-16 w-full">
      <AreaChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-orders)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--color-orders)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              hideIndicator
              labelFormatter={(_, payload) => formatDay(String(payload[0]?.payload?.date ?? ""))}
            />
          }
        />
        <Area
          dataKey="orders"
          type="monotone"
          stroke="var(--color-orders)"
          strokeWidth={2}
          fill={`url(#${gradient})`}
          isAnimationActive={false}
        />
      </AreaChart>
    </ChartContainer>
  );
}

const ordersConfig = {
  orders: { label: "Усі замовлення", color: CHART_COLORS.orders },
  paidOrders: { label: "Оплачені", color: CHART_COLORS.paidOrders },
} satisfies ChartConfig;

/** Замовлення по днях: усі й оплачені поруч. */
export function OrdersByDayChart({ data }: { data: DayPoint[] }) {
  const showPaid = data.some((d) => d.paidOrders !== null);
  return (
    <ChartContainer config={ordersConfig} className="aspect-auto h-64 w-full">
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={24}
          tickFormatter={formatDay}
        />
        <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={40} />
        <ChartTooltip
          cursor={{ fillOpacity: 0.4 }}
          content={<ChartTooltipContent labelFormatter={(v) => formatDay(String(v))} />}
        />
        <Bar dataKey="orders" fill="var(--color-orders)" radius={[4, 4, 0, 0]} />
        {showPaid ? (
          <Bar dataKey="paidOrders" fill="var(--color-paidOrders)" radius={[4, 4, 0, 0]} />
        ) : null}
      </BarChart>
    </ChartContainer>
  );
}

const revenueConfig = {
  revenue: { label: "Виручка", color: CHART_COLORS.revenue },
} satisfies ChartConfig;

/** Виручка по днях. */
export function RevenueByDayChart({
  data,
  currency,
}: {
  data: DayPoint[];
  currency: string | null;
}) {
  return (
    <ChartContainer config={revenueConfig} className="aspect-auto h-64 w-full">
      <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
        <defs>
          <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-revenue)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--color-revenue)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={24}
          tickFormatter={formatDay}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={72}
          tickFormatter={(v: number) => formatMoney(v, currency)}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(v) => formatDay(String(v))}
              formatter={(value) => (
                <span className="font-medium tabular-nums">
                  {formatMoney(Number(value), currency)}
                </span>
              )}
            />
          }
        />
        <Area
          dataKey="revenue"
          type="monotone"
          stroke="var(--color-revenue)"
          strokeWidth={2}
          fill="url(#revenue-fill)"
        />
      </AreaChart>
    </ChartContainer>
  );
}

export type DonutSlice = { key: string; label: string; value: number; color: string };

/** Кільцева діаграма з підписом загальної кількості в центрі. */
export function Donut({ data }: { data: DonutSlice[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  const config = Object.fromEntries(
    data.map((d) => [d.key, { label: d.label, color: d.color }]),
  ) satisfies ChartConfig;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-48">
      <ChartContainer config={config} className="aspect-square w-full">
        <PieChart>
          <ChartTooltip
            content={
              <ChartTooltipContent
                nameKey="key"
                hideLabel
                formatter={(value, _name, item) => (
                  <div className="flex w-full items-center justify-between gap-3">
                    <span className="flex items-center gap-1.5">
                      <span
                        className="size-2.5 rounded-[2px]"
                        style={{ background: String(item.payload?.color) }}
                      />
                      {String(item.payload?.label)}
                    </span>
                    <span className="font-medium tabular-nums">{formatNumber(Number(value))}</span>
                  </div>
                )}
              />
            }
          />
          <Pie data={data} dataKey="value" nameKey="key" innerRadius="62%" strokeWidth={2}>
            {data.map((d) => (
              <Cell key={d.key} fill={d.color} />
            ))}
          </Pie>
        </PieChart>
      </ChartContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold tabular-nums">{formatNumber(total)}</span>
        <span className="text-xs text-muted-foreground">замовлень</span>
      </div>
    </div>
  );
}
