import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ChevronRight,
  CircleCheck,
  CircleX,
  Clock,
  RefreshCw,
  Search,
  Wallet,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { z } from "zod";

import { AdminLayout } from "@/components/AdminLayout";
import { MetricTile } from "@/components/dashboard/MetricTile";
import { PeriodPicker } from "@/components/dashboard/PeriodPicker";
import { MultiSelect } from "@/components/orders/MultiSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { OrdersProjectMeta, Payment, PaymentState } from "@/core/types";
import { formatDateTime, formatMoney, formatNumber, formatTime } from "@/lib/format";
import { periodSearchSchema, periodTitle, resolvePeriod, toDateRange } from "@/lib/period";
import { orderKey } from "@/lib/order-key";
import { ordersMetaQuery, paymentsQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";

const STATE_STYLE: Record<PaymentState, { label: string; badge: string }> = {
  succeeded: {
    label: "Успішна",
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  },
  pending: {
    label: "Очікує оплати",
    badge: "bg-amber-50 text-amber-800 ring-amber-200",
  },
  failed: {
    label: "Помилка оплати",
    badge: "bg-rose-50 text-rose-700 ring-rose-200",
  },
};

const listParam = z
  .preprocess((v) => (typeof v === "string" ? [v] : v), z.array(z.string().max(100)).max(50))
  .optional()
  .catch(undefined);

const searchSchema = periodSearchSchema.extend({
  projects: listParam,
  products: listParam,
  states: z
    .preprocess(
      (v) => (typeof v === "string" ? [v] : v),
      z.array(z.enum(["succeeded", "pending", "failed"])).max(3),
    )
    .optional()
    .catch(undefined),
  q: z.string().max(200).optional().catch(undefined),
});
type PaymentsSearch = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/payments")({
  validateSearch: (search) => searchSchema.parse(search),
  head: () => ({ meta: [{ title: "Оплати — shessemu hub" }] }),
  component: PaymentsPage,
});

const PAGE = 50;

/** Суми за валютами: «12 000 ₴ · 300 $». */
function sumByCurrency(items: Payment[]) {
  const map = new Map<string, number>();
  for (const p of items) {
    if (p.amount === null) continue;
    const key = p.currency ?? "";
    map.set(key, (map.get(key) ?? 0) + p.amount);
  }
  return [...map];
}

function formatSums(sums: [string, number][]) {
  if (!sums.length) return formatMoney(0, null);
  return sums.map(([currency, sum]) => formatMoney(sum, currency || null)).join(" · ");
}

function PaymentsPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const setSearch = (patch: Partial<PaymentsSearch>) =>
    void navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });

  const { data, error, refetch, isFetching, dataUpdatedAt } = useQuery(paymentsQuery);
  const meta = useQuery(ordersMetaQuery);
  const projectById = useMemo(() => new Map((meta.data ?? []).map((p) => [p.id, p])), [meta.data]);

  const period = resolvePeriod(search);
  const range = toDateRange(period);

  // Пошук оновлює URL із затримкою.
  const [query, setQuery] = useState(search.q ?? "");
  useEffect(() => setQuery(search.q ?? ""), [search.q]);
  useEffect(() => {
    if (query === (search.q ?? "")) return;
    const timer = setTimeout(
      () =>
        void navigate({
          search: (prev) => ({ ...prev, q: query.trim() || undefined }),
          replace: true,
        }),
      300,
    );
    return () => clearTimeout(timer);
  }, [query, search.q, navigate]);

  // Усе, крім фільтра стану, — щоб плитки показували розклад за станами.
  const inScope = useMemo(() => {
    const q = search.q?.trim().toLowerCase();
    return (data?.items ?? []).filter((p) => {
      if (p.at < range.from || p.at >= range.to) return false;
      if (search.projects?.length && !search.projects.includes(p.projectId)) return false;
      if (search.products?.length && !search.products.includes(p.product)) return false;
      if (q) {
        const haystack = [p.orderNumber, p.customer.id, p.customer.name, p.customer.contact]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [data, range.from, range.to, search.projects, search.products, search.q]);

  const filtered = useMemo(
    () => inScope.filter((p) => !search.states?.length || search.states.includes(p.state)),
    [inScope, search.states],
  );

  const [shown, setShown] = useState(PAGE);
  useEffect(
    () => setShown(PAGE),
    [range.from, range.to, search.projects, search.products, search.states, search.q],
  );

  const productOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of meta.data ?? []) for (const pr of p.products) map.set(pr.id, pr.label);
    return [...map].map(([value, label]) => ({ value, label }));
  }, [meta.data]);

  const succeeded = inScope.filter((p) => p.state === "succeeded");
  const pending = inScope.filter((p) => p.state === "pending");
  const failed = inScope.filter((p) => p.state === "failed");
  const revenue = sumByCurrency(succeeded);
  const average = revenue.map(([currency, sum]): [string, number] => [
    currency,
    Math.round(sum / succeeded.filter((p) => (p.currency ?? "") === currency).length),
  ]);
  const finished = succeeded.length + failed.length;

  const hasFilters = Boolean(
    search.q || search.projects?.length || search.products?.length || search.states?.length,
  );

  return (
    <AdminLayout title="Оплати">
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Оплати</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {periodTitle(period)}
              {dataUpdatedAt ? ` · Оновлено о ${formatTime(dataUpdatedAt)}` : null}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PeriodPicker
              value={period}
              onChange={(next) =>
                void navigate({
                  search: (prev) => ({
                    ...prev,
                    period: next.period,
                    from: next.from,
                    to: next.to,
                  }),
                  replace: true,
                })
              }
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

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricTile
            label="Надійшло"
            icon={Wallet}
            value={data ? formatSums(revenue) : "—"}
            hint={data && succeeded.length ? `середній чек ${formatSums(average)}` : undefined}
          />
          <MetricTile
            label="Успішні оплати"
            icon={CircleCheck}
            value={data ? formatNumber(succeeded.length) : "—"}
            hint={
              data && finished
                ? `${Math.round((succeeded.length / finished) * 100)}% успішних`
                : undefined
            }
          />
          <MetricTile
            label="Очікують оплати"
            icon={Clock}
            value={data ? formatNumber(pending.length) : "—"}
            hint={data && pending.length ? formatSums(sumByCurrency(pending)) : undefined}
          />
          <MetricTile
            label="Помилки оплати"
            icon={CircleX}
            value={data ? formatNumber(failed.length) : "—"}
            hint={data && failed.length ? formatSums(sumByCurrency(failed)) : undefined}
          />
        </section>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Номер, ID, імʼя або нікнейм"
              className="h-9 bg-card pr-8 pl-9"
            />
            {query ? (
              <button
                type="button"
                aria-label="Очистити пошук"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <MultiSelect
              label="Проєкт"
              options={(meta.data ?? []).map((p) => ({ value: p.id, label: p.name }))}
              value={search.projects ?? []}
              onChange={(v) => setSearch({ projects: v.length ? v : undefined })}
            />
            <MultiSelect
              label="Продукт"
              options={productOptions}
              value={search.products ?? []}
              onChange={(v) => setSearch({ products: v.length ? v : undefined })}
            />
            <MultiSelect
              label="Стан"
              options={Object.entries(STATE_STYLE).map(([value, s]) => ({
                value,
                label: s.label,
              }))}
              value={search.states ?? []}
              onChange={(v) => setSearch({ states: v.length ? (v as PaymentState[]) : undefined })}
            />
            {hasFilters ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setQuery("");
                  setSearch({
                    q: undefined,
                    projects: undefined,
                    products: undefined,
                    states: undefined,
                  });
                }}
              >
                Скинути все
              </Button>
            ) : null}
          </div>
        </div>

        {error ? <Notice>Не вдалося отримати оплати: {error.message}</Notice> : null}
        {data?.unavailable.map((u) => (
          <Notice key={u.projectId}>
            Дані з «{u.name}» недоступні: {u.error}
          </Notice>
        ))}
        {data?.partial.map((p) => (
          <Notice key={p.projectId} tone="warning">
            «{p.name}»: оплати зібрано з останніх {formatNumber(p.scannedOrders)} замовлень —
            старіші не враховано.
          </Notice>
        ))}

        <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
          {!data ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <p className="px-6 py-14 text-center text-sm text-muted-foreground">
              {hasFilters ? "Нічого не знайдено" : "За цей період оплат немає"}
            </p>
          ) : (
            <>
              {/* Телефон: картки замість таблиці, щоб нічого не гортати вбік. */}
              <ul className="divide-y md:hidden">
                {filtered.slice(0, shown).map((p) => (
                  <PaymentCard
                    key={`${p.projectId}:${p.orderId}`}
                    payment={p}
                    project={projectById.get(p.projectId)}
                  />
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <Table className="min-w-[860px]">
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead className="w-12 pl-4 text-right">№</TableHead>
                      <TableHead>Дата</TableHead>
                      <TableHead>Замовлення</TableHead>
                      <TableHead>Клієнт</TableHead>
                      <TableHead>Проєкт</TableHead>
                      <TableHead className="text-right">Сума</TableHead>
                      <TableHead>Стан</TableHead>
                      <TableHead className="w-8 pr-4" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.slice(0, shown).map((p, i) => (
                      <PaymentRow
                        key={`${p.projectId}:${p.orderId}`}
                        index={i + 1}
                        payment={p}
                        project={projectById.get(p.projectId)}
                      />
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </section>

        {data && filtered.length > 0 ? (
          <div className="flex flex-col items-center gap-2 pb-4">
            <p className="text-xs text-muted-foreground">
              Показано {formatNumber(Math.min(shown, filtered.length))} з{" "}
              {formatNumber(filtered.length)}
            </p>
            {shown < filtered.length ? (
              <Button
                variant="outline"
                className="bg-card"
                onClick={() => setShown((n) => n + PAGE)}
              >
                Показати ще
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </AdminLayout>
  );
}

/** Рядок оплати; клік відкриває замовлення в панелі деталей на сторінці «Замовлення». */
function PaymentRow({
  payment: p,
  index,
  project,
}: {
  payment: Payment;
  index: number;
  project: OrdersProjectMeta | undefined;
}) {
  const product = project?.products.find((pr) => pr.id === p.product)?.label ?? p.product;
  const style = STATE_STYLE[p.state];

  return (
    <TableRow className="group relative">
      <TableCell className="pl-4 text-right text-xs text-muted-foreground tabular-nums">
        {index}
      </TableCell>
      <TableCell className="whitespace-nowrap text-muted-foreground">
        {formatDateTime(p.at)}
      </TableCell>
      <TableCell>
        {/* Розтягнуте посилання робить клікабельним увесь рядок. */}
        <Link
          to="/orders"
          search={{
            projects: [p.projectId],
            q: p.orderNumber,
            order: orderKey(p.projectId, p.orderId),
          }}
          className="font-medium after:absolute after:inset-0 focus-visible:outline-none"
        >
          #{p.orderNumber}
        </Link>
        <div className="text-xs text-muted-foreground">{product}</div>
      </TableCell>
      <TableCell>
        <div className="max-w-48 truncate">{p.customer.name ?? p.customer.id}</div>
        {p.customer.contact ? (
          <div className="max-w-48 truncate text-xs text-sky-700">{p.customer.contact}</div>
        ) : null}
      </TableCell>
      <TableCell className="whitespace-nowrap text-muted-foreground">
        {project?.name ?? p.projectId}
      </TableCell>
      <TableCell
        className={cn(
          "text-right font-medium whitespace-nowrap tabular-nums",
          p.state !== "succeeded" && "font-normal text-muted-foreground",
        )}
      >
        {formatMoney(p.amount, p.currency)}
      </TableCell>
      <TableCell>
        <span
          className={cn(
            "inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset",
            style.badge,
          )}
        >
          {style.label}
        </span>
      </TableCell>
      <TableCell className="pr-4 text-muted-foreground">
        <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
      </TableCell>
    </TableRow>
  );
}

/** Картка оплати для телефона; клік відкриває замовлення в панелі деталей. */
function PaymentCard({
  payment: p,
  project,
}: {
  payment: Payment;
  project: OrdersProjectMeta | undefined;
}) {
  const product = project?.products.find((pr) => pr.id === p.product)?.label ?? p.product;
  const style = STATE_STYLE[p.state];

  return (
    <li className="relative space-y-1.5 px-4 py-3 transition-colors hover:bg-muted/50">
      <div className="flex items-baseline justify-between gap-3">
        <Link
          to="/orders"
          search={{
            projects: [p.projectId],
            q: p.orderNumber,
            order: orderKey(p.projectId, p.orderId),
          }}
          className="min-w-0 truncate text-sm after:absolute after:inset-0 focus-visible:outline-none"
        >
          <span className="font-medium">#{p.orderNumber}</span>
          <span className="text-muted-foreground">
            {" · "}
            {project?.name ?? p.projectId} · {product}
          </span>
        </Link>
        <span
          className={cn(
            "shrink-0 text-sm font-medium tabular-nums",
            p.state !== "succeeded" && "font-normal text-muted-foreground",
          )}
        >
          {formatMoney(p.amount, p.currency)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate text-sm">
          {p.customer.name ?? p.customer.id}
          {p.customer.contact ? <span className="text-sky-700"> {p.customer.contact}</span> : null}
        </span>
        <span
          className={cn(
            "inline-flex shrink-0 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset",
            style.badge,
          )}
        >
          {style.label}
        </span>
      </div>
      <div className="text-xs text-muted-foreground">{formatDateTime(p.at)}</div>
    </li>
  );
}

function Notice({ tone = "error", children }: { tone?: "error" | "warning"; children: ReactNode }) {
  return (
    <div
      className={cn(
        "flex gap-2 rounded-lg border px-3 py-2.5 text-sm leading-snug",
        tone === "warning"
          ? "border-amber-200 bg-amber-50/60 text-amber-900"
          : "border-rose-200 bg-rose-50/60 text-rose-800",
      )}
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <p className="break-words">{children}</p>
    </div>
  );
}
