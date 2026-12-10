import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CreditCard,
  Receipt,
  ShoppingBag,
  UserPlus,
  Wallet,
  XCircle,
} from "lucide-react";
import type { ReactNode } from "react";

import { AdminLayout } from "@/components/AdminLayout";
import {
  CHART_COLORS,
  Donut,
  fillDays,
  OrdersByDayChart,
  RevenueByDayChart,
  type DonutSlice,
} from "@/components/dashboard/charts";
import { MetricTile } from "@/components/dashboard/MetricTile";
import { PeriodPicker } from "@/components/dashboard/PeriodPicker";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { STATUS_GROUPS, type Metrics, type ProjectDashboard } from "@/core/types";
import { orderKey } from "@/lib/order-key";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/format";
import {
  periodDays,
  periodSearchSchema,
  periodToSearch,
  periodTitle,
  resolvePeriod,
  toDateRange,
  type ResolvedPeriod,
} from "@/lib/period";
import { fromSnapshot, loadSnapshot, projectDashboardQuery } from "@/lib/queries";
import { STATUS_GROUP_STYLE, UNKNOWN_STATUS_STYLE } from "@/lib/status-groups";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/projects/$projectId")({
  validateSearch: (search) => periodSearchSchema.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ context, params, deps }) =>
    loadSnapshot(
      context.queryClient,
      projectDashboardQuery(params.projectId, toDateRange(resolvePeriod(deps))),
    ),
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData?.data?.project.name ?? "Проєкт" }],
  }),
  component: ProjectDashboardPage,
});

function ProjectDashboardPage() {
  const { projectId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const period = resolvePeriod(search);

  const query = projectDashboardQuery(projectId, toDateRange(period));

  const { data, error, isPlaceholderData } = useQuery({
    ...query,
    ...fromSnapshot(Route.useLoaderData(), query.queryKey),
    placeholderData: keepPreviousData,
  });

  if (data === null) return <NotFound projectId={projectId} />;

  const name = data?.project.name ?? projectId;

  return (
    <AdminLayout title={name}>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="space-y-3">
          <Link
            to="/"
            search={periodToSearch(period)}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Усі проєкти
          </Link>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <h2
                className="line-clamp-2 text-2xl font-semibold tracking-tight break-words"
                title={name}
              >
                {name}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {data?.project.description ? `${data.project.description} · ` : ""}
                {periodTitle(period)}
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
              <PeriodPicker
                value={period}
                onChange={(next) => void navigate({ search: next, replace: true })}
              />
            </div>
          </div>
        </div>

        {error ? (
          <ErrorPanel tone="error">Не вдалося отримати дані: {error.message}</ErrorPanel>
        ) : null}

        {!data ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} className="h-24 rounded-xl" />
              ))}
            </div>
            <Skeleton className="h-80 rounded-xl" />
          </div>
        ) : (
          <div className={cn("space-y-6 transition-opacity", isPlaceholderData && "opacity-60")}>
            {data.error ? (
              <ErrorPanel tone={data.state === "config_error" ? "config" : "error"}>
                {data.error}
              </ErrorPanel>
            ) : null}

            {data.metrics ? (
              <MetricsSection metrics={data.metrics} data={data} period={period} />
            ) : null}

            <RecentOrders data={data} projectId={projectId} />
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

function MetricsSection({
  metrics,
  data,
  period,
}: {
  metrics: Metrics;
  data: ProjectDashboard;
  period: ResolvedPeriod;
}) {
  const days = metrics.byDay ? fillDays(metrics.byDay, periodDays(period)) : null;
  const avgCheck =
    metrics.revenue !== null && metrics.paidOrders ? metrics.revenue / metrics.paidOrders : null;
  const hasRevenueByDay = days?.some((d) => d.revenue !== null) ?? false;

  return (
    <>
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricTile label="Замовлення" icon={ShoppingBag} value={formatNumber(metrics.orders)} />
        <MetricTile
          label="Оплачені"
          icon={CreditCard}
          value={formatNumber(metrics.paidOrders)}
          hint={
            metrics.orders && metrics.paidOrders !== null
              ? `${Math.round((metrics.paidOrders / metrics.orders) * 100)}% від усіх`
              : undefined
          }
        />
        <MetricTile
          label="Виручка"
          icon={Wallet}
          value={formatMoney(metrics.revenue, metrics.currency)}
        />
        <MetricTile
          label="Середній чек"
          icon={Receipt}
          value={formatMoney(avgCheck === null ? null : Math.round(avgCheck), metrics.currency)}
        />
        <MetricTile
          label="Нові клієнти"
          icon={UserPlus}
          value={formatNumber(metrics.newCustomers)}
          className="col-span-2 lg:col-span-1"
        />
      </section>

      {days ? (
        <section className="grid gap-4 lg:grid-cols-2">
          <Panel
            title="Замовлення по днях"
            legend={[
              { label: "Усі", color: CHART_COLORS.orders },
              ...(days.some((d) => d.paidOrders !== null)
                ? [{ label: "Оплачені", color: CHART_COLORS.paidOrders }]
                : []),
            ]}
          >
            <OrdersByDayChart data={days} />
          </Panel>
          {hasRevenueByDay ? (
            <Panel title="Виручка по днях">
              <RevenueByDayChart data={days} currency={metrics.currency} />
            </Panel>
          ) : null}
        </section>
      ) : null}

      {metrics.byStatus || metrics.byProduct ? (
        <section className="grid gap-4 lg:grid-cols-2">
          {metrics.byStatus ? <StatusBreakdown metrics={metrics} data={data} /> : null}
          {metrics.byProduct ? <ProductBreakdown metrics={metrics} data={data} /> : null}
        </section>
      ) : null}
    </>
  );
}

function StatusBreakdown({ metrics, data }: { metrics: Metrics; data: ProjectDashboard }) {
  const statusInfo = new Map(data.statuses.map((s) => [s.id, s]));
  const groupOrder = (id: string) => {
    const group = statusInfo.get(id)?.group;
    return group ? STATUS_GROUPS.indexOf(group) : STATUS_GROUPS.length;
  };
  const rows = [...(metrics.byStatus ?? [])]
    .filter((s) => s.count > 0)
    .sort((a, b) => groupOrder(a.status) - groupOrder(b.status) || b.count - a.count);
  const total = rows.reduce((s, r) => s + r.count, 0);

  const slices: DonutSlice[] = rows.map((r, i) => {
    const info = statusInfo.get(r.status);
    const style = info ? STATUS_GROUP_STYLE[info.group] : UNKNOWN_STATUS_STYLE;
    return { key: `s${i}`, label: info?.label ?? r.status, value: r.count, color: style.color };
  });

  return (
    <Panel title="За статусами">
      {total === 0 ? (
        <EmptyChart />
      ) : (
        <div className="grid items-center gap-6 sm:grid-cols-[12rem_1fr]">
          <Donut data={slices} />
          <ul className="space-y-2">
            {rows.map((r) => {
              const info = statusInfo.get(r.status);
              return (
                <li key={r.status} className="flex items-center justify-between gap-3 text-sm">
                  <StatusBadge label={info?.label ?? r.status} group={info?.group} />
                  <span className="tabular-nums">
                    <span className="font-medium">{formatNumber(r.count)}</span>
                    <span className="ml-1.5 inline-block w-10 text-right text-muted-foreground">
                      {Math.round((r.count / total) * 100)}%
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Panel>
  );
}

function ProductBreakdown({ metrics, data }: { metrics: Metrics; data: ProjectDashboard }) {
  const labels = new Map(data.products.map((p) => [p.id, p.label]));
  const rows = [...(metrics.byProduct ?? [])].sort((a, b) => b.count - a.count);
  const max = Math.max(1, ...rows.map((r) => r.count));
  const hasRevenue = rows.some((r) => r.revenue !== null);

  return (
    <Panel title="За продуктами">
      {rows.length === 0 ? (
        <EmptyChart />
      ) : (
        <ul className="space-y-4">
          {rows.map((r) => (
            <li key={r.product} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate font-medium">{labels.get(r.product) ?? r.product}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  <span className="font-medium text-foreground">{formatNumber(r.count)}</span> зам.
                  {hasRevenue ? ` · ${formatMoney(r.revenue, metrics.currency)}` : ""}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-orange-300 to-rose-400"
                  style={{ width: `${(r.count / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function RecentOrders({ data, projectId }: { data: ProjectDashboard; projectId: string }) {
  if (data.state === "config_error") return null;
  const statusInfo = new Map(data.statuses.map((s) => [s.id, s]));
  const products = new Map(data.products.map((p) => [p.id, p.label]));

  return (
    <section className="rounded-xl border bg-card shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
        <h3 className="font-semibold">Останні замовлення</h3>
        <Link
          to="/orders"
          search={{ projects: [projectId] }}
          className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Усі замовлення
          <ArrowRight className="size-4" />
        </Link>
      </div>

      {data.recentOrdersError ? (
        <div className="p-5">
          <ErrorPanel tone="error">{data.recentOrdersError}</ErrorPanel>
        </div>
      ) : !data.recentOrders?.length ? (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">Замовлень поки немає</p>
      ) : (
        <>
          {/* Телефон: картки замість таблиці, щоб нічого не гортати вбік. */}
          <ul className="divide-y md:hidden">
            {data.recentOrders.map((o, i) => {
              const status = statusInfo.get(o.status);
              return (
                <li
                  key={o.id}
                  className="relative space-y-1.5 px-5 py-3 transition-colors hover:bg-muted/50"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <Link
                      to="/orders"
                      search={{ projects: [projectId], order: orderKey(projectId, o.id) }}
                      className="min-w-0 truncate text-sm after:absolute after:inset-0 focus-visible:outline-none"
                    >
                      <span className="mr-1.5 text-xs text-muted-foreground tabular-nums">
                        {i + 1}.
                      </span>
                      <span className="font-mono text-xs font-medium">#{o.number}</span>
                      <span className="text-muted-foreground">
                        {" · "}
                        {products.get(o.product) ?? o.product}
                      </span>
                    </Link>
                    <span className="shrink-0 text-sm font-medium tabular-nums">
                      {formatMoney(o.amount, o.currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-sm">
                      {o.customer.name ?? o.customer.contact ?? o.customer.id}
                    </span>
                    <StatusBadge label={status?.label ?? o.status} group={status?.group} />
                  </div>
                  <div className="text-xs text-muted-foreground">{formatDateTime(o.createdAt)}</div>
                </li>
              );
            })}
          </ul>
          {/* Фіксована ширина колонок — як у таблиці замовлень. */}
          <Table className="hidden table-fixed md:table">
            <colgroup>
              <col className="w-12" />
              <col className="w-24" />
              <col className="w-24" />
              <col className="w-36" />
              <col />
              <col className="w-28" />
              <col className="w-36" />
            </colgroup>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5 text-right">№</TableHead>
                <TableHead>Номер</TableHead>
                <TableHead>Продукт</TableHead>
                <TableHead>Статус</TableHead>
                <TableHead>Клієнт</TableHead>
                <TableHead className="text-right">Сума</TableHead>
                <TableHead className="pr-5 text-right">Створено</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.recentOrders.map((o, i) => {
                const status = statusInfo.get(o.status);
                return (
                  <TableRow key={o.id} className="relative cursor-pointer">
                    <TableCell className="pl-5 text-right text-xs text-muted-foreground tabular-nums">
                      {i + 1}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-medium">
                      {/* Клік по рядку — замовлення відкривається в панелі на сторінці замовлень. */}
                      <Link
                        to="/orders"
                        search={{ projects: [projectId], order: orderKey(projectId, o.id) }}
                        className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                      >
                        #{o.number}
                      </Link>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {products.get(o.product) ?? o.product}
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={status?.label ?? o.status} group={status?.group} />
                    </TableCell>
                    <TableCell className="truncate">
                      {o.customer.name ?? o.customer.contact ?? o.customer.id}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      {formatMoney(o.amount, o.currency)}
                    </TableCell>
                    <TableCell className="pr-5 text-right whitespace-nowrap text-muted-foreground">
                      {formatDateTime(o.createdAt)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </>
      )}
    </section>
  );
}

function Panel({
  title,
  legend,
  children,
}: {
  title: string;
  legend?: { label: string; color: string }[];
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-xl border bg-card p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="font-semibold">{title}</h3>
        {legend ? (
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            {legend.map((l) => (
              <span key={l.label} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-[3px]" style={{ background: l.color }} />
                {l.label}
              </span>
            ))}
          </div>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function EmptyChart() {
  return (
    <p className="py-10 text-center text-sm text-muted-foreground">За цей період замовлень немає</p>
  );
}

function ErrorPanel({ tone, children }: { tone: "error" | "config"; children: ReactNode }) {
  const Icon = tone === "config" ? AlertTriangle : XCircle;
  return (
    <div
      className={cn(
        "flex gap-2 rounded-lg border px-3 py-2.5 text-sm leading-snug",
        tone === "config"
          ? "border-amber-200 bg-amber-50/60 text-amber-900"
          : "border-rose-200 bg-rose-50/60 text-rose-800",
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <p className="break-words">{children}</p>
    </div>
  );
}

function NotFound({ projectId }: { projectId: string }) {
  return (
    <AdminLayout title="Проєкт не знайдено">
      <div className="mx-auto flex max-w-md flex-col items-center rounded-xl border border-dashed px-6 py-14 text-center">
        <h2 className="font-semibold">Проєкту «{projectId}» немає</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Його немає в змінній <code className="font-mono">PROJECTS</code>.
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/">На головну</Link>
        </Button>
      </div>
    </AdminLayout>
  );
}
