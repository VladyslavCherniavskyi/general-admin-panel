import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  CreditCard,
  FolderKanban,
  RefreshCw,
  ShoppingBag,
  UserPlus,
  Wallet,
  XCircle,
} from "lucide-react";

import { AdminLayout } from "@/components/AdminLayout";
import { fillDays, Sparkline } from "@/components/dashboard/charts";
import { MetricTile } from "@/components/dashboard/MetricTile";
import { PeriodPicker } from "@/components/dashboard/PeriodPicker";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Metrics, ProjectMetricsResult } from "@/core/types";
import { formatMoney, formatNumber, formatTime } from "@/lib/format";
import {
  periodDays,
  periodSearchSchema,
  periodTitle,
  periodToSearch,
  resolvePeriod,
  toDateRange,
  type ResolvedPeriod,
} from "@/lib/period";
import { dashboardQuery, fromSnapshot, loadSnapshot } from "@/lib/queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Головна — shessemu hub" }] }),
  validateSearch: (search) => periodSearchSchema.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    loadSnapshot(context.queryClient, dashboardQuery(toDateRange(resolvePeriod(deps)))),
  component: Dashboard,
});

type NumericMetric = "orders" | "paidOrders" | "newCustomers";

/** Сума метрики по проєктах, які її віддали; `null`, якщо не віддав жоден. */
function sumMetric(results: ProjectMetricsResult[], key: NumericMetric): number | null {
  const values = results
    .map((r) => r.metrics?.[key])
    .filter((v): v is number => typeof v === "number");
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}

/** Виручку різних валют не складаємо — показуємо окремо по кожній. */
function revenueByCurrency(results: ProjectMetricsResult[]) {
  const map = new Map<string, number>();
  for (const { metrics } of results) {
    if (metrics?.revenue === null || metrics?.revenue === undefined) continue;
    const currency = metrics.currency ?? "";
    map.set(currency, (map.get(currency) ?? 0) + metrics.revenue);
  }
  return [...map.entries()];
}

function Dashboard() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const period = resolvePeriod(search);
  const query = dashboardQuery(toDateRange(period));

  const { data, error, refetch, isFetching, isPlaceholderData, dataUpdatedAt } = useQuery({
    ...query,
    ...fromSnapshot(Route.useLoaderData(), query.queryKey),
    placeholderData: keepPreviousData,
  });
  const results = data ?? [];
  const unavailable = results.filter((r) => r.state !== "ok");
  const revenue = revenueByCurrency(results);
  const orders = sumMetric(results, "orders");
  const paid = sumMetric(results, "paidOrders");

  return (
    <AdminLayout title="Головна">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Огляд проєктів</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {periodTitle(period)}
              {dataUpdatedAt ? ` · оновлено о ${formatTime(dataUpdatedAt)}` : ""}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <PeriodPicker
              value={period}
              onChange={(next) => void navigate({ search: next, replace: true })}
            />
            <Button
              variant="outline"
              onClick={() => void refetch()}
              disabled={isFetching}
              className="bg-card"
            >
              <RefreshCw className={cn(isFetching && "animate-spin")} />
              Оновити
            </Button>
          </div>
        </div>

        {error ? (
          <Alert variant="destructive">
            <AlertDescription>Не вдалося отримати метрики: {error.message}</AlertDescription>
          </Alert>
        ) : null}

        {data && results.length === 0 ? (
          <EmptyState />
        ) : (
          <div className={cn("space-y-6 transition-opacity", isPlaceholderData && "opacity-60")}>
            <section className="space-y-3">
              <h3 className="font-semibold">Проєкти</h3>
              <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {data
                  ? results.map((r) => (
                      <ProjectCard key={r.project.id} result={r} period={period} />
                    ))
                  : Array.from({ length: 3 }, (_, i) => (
                      <Skeleton key={i} className="h-36 rounded-xl" />
                    ))}
              </div>
            </section>
            <section className="space-y-3">
              <h3 className="font-semibold">Разом по всіх проєктах</h3>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <MetricTile label="Замовлення" icon={ShoppingBag} value={formatNumber(orders)} />
                <MetricTile
                  label="Оплачені"
                  icon={CreditCard}
                  value={formatNumber(paid)}
                  hint={
                    orders && paid !== null
                      ? `${Math.round((paid / orders) * 100)}% від усіх`
                      : undefined
                  }
                />
                <MetricTile
                  label="Нові клієнти"
                  icon={UserPlus}
                  value={formatNumber(sumMetric(results, "newCustomers"))}
                />
                <MetricTile
                  label="Виручка"
                  icon={Wallet}
                  hint={revenue.length > 1 ? "по валютах окремо" : undefined}
                  value={
                    revenue.length === 0 ? (
                      "—"
                    ) : (
                      <span className="flex flex-col">
                        {revenue.map(([currency, sum]) => (
                          <span key={currency} className={cn(revenue.length > 1 && "text-lg")}>
                            {formatMoney(sum, currency || null)}
                          </span>
                        ))}
                      </span>
                    )
                  }
                />
              </div>
            </section>

            {unavailable.length > 0 ? (
              <p className="flex items-center gap-2 text-sm text-amber-800">
                <AlertTriangle className="size-4 shrink-0" />
                Без урахування: {unavailable.map((r) => r.project.name).join(", ")} — дані
                недоступні.
              </p>
            ) : null}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

function ProjectCard({ result, period }: { result: ProjectMetricsResult; period: ResolvedPeriod }) {
  const { project, metrics, state, error } = result;
  const initial = project.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <Link
      to="/projects/$projectId"
      params={{ projectId: project.id }}
      search={periodToSearch(period)}
      className="group flex flex-col rounded-xl border bg-card p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-orange-50 to-orange-100 text-base font-semibold text-orange-800 ring-1 ring-orange-200">
            {initial}
          </div>
          <div className="min-w-0">
            <h4 className="truncate font-semibold">{project.name}</h4>
            {/* Опис з PROJECT_<ID>_DESCRIPTION; якщо його немає — id адаптера. */}
            <p
              className={cn(
                "truncate text-xs text-muted-foreground",
                !project.description && "font-mono",
              )}
            >
              {project.description ?? project.adapter ?? "—"}
            </p>
          </div>
        </div>
        <StateLabel state={state} />
      </div>

      {metrics ? (
        <>
          <p className="mt-3 flex items-center gap-1 text-xs text-muted-foreground transition-opacity group-hover:hidden group-focus-visible:hidden [@media(hover:none)]:hidden">
            <ChevronDown className="size-3.5" />
            Наведіть, щоб побачити показники
          </p>
          {/* Трюк з grid-rows 0fr → 1fr дає плавне розгортання без фіксованої висоти. */}
          <div className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-300 ease-out group-hover:grid-rows-[1fr] group-focus-visible:grid-rows-[1fr] [@media(hover:none)]:grid-rows-[1fr]">
            <div className="min-h-0 overflow-hidden">
              <ProjectMetrics metrics={metrics} period={period} id={project.id} />
            </div>
          </div>
        </>
      ) : (
        <div
          className={cn(
            "mt-4 flex gap-2 rounded-lg border px-3 py-2.5 text-sm leading-snug",
            state === "config_error"
              ? "border-amber-200 bg-amber-50/60 text-amber-900"
              : "border-rose-200 bg-rose-50/60 text-rose-800",
          )}
        >
          {state === "config_error" ? (
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          ) : (
            <XCircle className="mt-0.5 size-4 shrink-0" />
          )}
          <p className="break-words">{error ?? "Дані недоступні"}</p>
        </div>
      )}

      <div className="mt-auto flex items-center gap-1 pt-3 text-sm font-medium text-muted-foreground transition-colors group-hover:text-foreground">
        Відкрити проєкт
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
      </div>
    </Link>
  );
}

function ProjectMetrics({
  metrics,
  period,
  id,
}: {
  metrics: Metrics;
  period: ResolvedPeriod;
  id: string;
}) {
  const items = [
    { label: "Замовлення", value: metrics.orders },
    { label: "Оплачені", value: metrics.paidOrders },
    { label: "Нові клієнти", value: metrics.newCustomers },
  ];
  return (
    <>
      <dl className="grid grid-cols-3 gap-2 pt-4">
        {items.map((item) => (
          <div key={item.label} className="min-w-0 rounded-lg bg-muted/60 px-2.5 py-2">
            <dt className="truncate text-[11px] text-muted-foreground">{item.label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{formatNumber(item.value)}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex items-baseline justify-between gap-2 text-sm">
        <span className="text-muted-foreground">Виручка</span>
        <span className="font-semibold tabular-nums">
          {formatMoney(metrics.revenue, metrics.currency)}
        </span>
      </div>
      {metrics.byDay ? (
        <div className="-mx-1 mt-3">
          <Sparkline id={id} data={fillDays(metrics.byDay, periodDays(period))} />
        </div>
      ) : null}
    </>
  );
}

function StateLabel({ state }: { state: ProjectMetricsResult["state"] }) {
  const style = {
    ok: { label: "Онлайн", dot: "bg-emerald-500", text: "text-emerald-700" },
    error: { label: "Помилка", dot: "bg-rose-500", text: "text-rose-700" },
    config_error: { label: "Конфіг", dot: "bg-amber-500", text: "text-amber-800" },
  }[state];
  return (
    <span className={cn("flex shrink-0 items-center gap-1.5 text-xs font-medium", style.text)}>
      <span className={cn("size-2 rounded-full", style.dot)} />
      {style.label}
    </span>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-14 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-muted">
        <FolderKanban className="size-6 text-muted-foreground" />
      </div>
      <h3 className="mt-4 font-semibold">Жодного проєкту не підключено</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        Додайте проєкти в <code className="font-mono">.env</code> — інструкція на сторінці проєктів.
      </p>
      <Button asChild variant="outline" className="mt-4">
        <Link to="/projects">До проєктів</Link>
      </Button>
    </div>
  );
}
