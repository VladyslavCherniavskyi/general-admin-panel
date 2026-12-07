import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, Filter, Loader2, PackageOpen, RefreshCw, Search, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { AdminLayout } from "@/components/AdminLayout";
import { DateRangeFilter } from "@/components/orders/DateRangeFilter";
import { MultiSelect, type Option } from "@/components/orders/MultiSelect";
import { OrderPanel } from "@/components/orders/OrderPanel";
import { StatusBadge } from "@/components/StatusBadge";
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
import {
  STATUS_GROUPS,
  type MergedOrdersPage,
  type OrdersFilterKey,
  type OrdersProjectMeta,
  type StatusGroup,
} from "@/core/types";
import { formatDateTime, formatMoney, formatNumber, formatTime } from "@/lib/format";
import { PRODUCT_TYPES } from "@/lib/nav";
import { orderKey } from "@/lib/order-key";
import {
  cleanSearch,
  hasFilters,
  ordersSearchSchema,
  type OrdersSearch,
} from "@/lib/orders-search";
import { ordersMetaQuery, ordersQuery } from "@/lib/queries";
import { STATUS_GROUP_STYLE } from "@/lib/status-groups";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/orders")({
  validateSearch: (search) => cleanSearch(ordersSearchSchema.parse(search)),
  head: () => ({ meta: [{ title: "Замовлення — shessemu hub" }] }),
  component: OrdersPage,
});

const FILTER_LABELS: Record<OrdersFilterKey, string> = {
  statusGroups: "група статусу",
  statuses: "статус",
  products: "продукт",
  range: "дати",
  search: "пошук",
};

function OrdersPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const setSearch = useCallback(
    (patch: Partial<OrdersSearch>) =>
      void navigate({ search: (prev) => cleanSearch({ ...prev, ...patch }), replace: true }),
    [navigate],
  );

  const meta = useQuery(ordersMetaQuery);
  // Відкрита панель (?order=) не впливає на список — інакше він перезавантажувався б.
  const { order: openOrder, ...filters } = search;
  const orders = useInfiniteQuery({ ...ordersQuery(filters), placeholderData: keepPreviousData });

  const projects = useMemo(() => meta.data ?? [], [meta.data]);
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const pages = orders.data?.pages ?? [];
  const items = pages.flatMap((p) => p.items);

  const productType = search.products?.length === 1 ? search.products[0] : undefined;
  const productTypeLabel = PRODUCT_TYPES.find((t) => t.id === productType)?.label;
  const title = productTypeLabel ? `Замовлення · ${productTypeLabel}` : "Замовлення";

  return (
    <AdminLayout title={title}>
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {productTypeLabel ? `${productTypeLabel} з усіх проєктів` : "З усіх проєктів"}, нові
              зверху
              {orders.dataUpdatedAt ? ` · оновлено о ${formatTime(orders.dataUpdatedAt)}` : ""}
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => void orders.refetch()}
            disabled={orders.isFetching}
            className="bg-card"
          >
            <RefreshCw className={cn(orders.isFetching && "animate-spin")} />
            Оновити
          </Button>
        </div>

        <Filters search={search} setSearch={setSearch} projects={projects} />

        <Notices pages={pages} />

        {orders.error ? (
          <Notice tone="error">Не вдалося отримати замовлення: {orders.error.message}</Notice>
        ) : null}

        <section
          className={cn(
            "overflow-hidden rounded-xl border bg-card shadow-sm transition-opacity",
            orders.isPlaceholderData && "opacity-60",
          )}
        >
          {!orders.data ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <Empty filtered={hasFilters(search)} onReset={() => setSearch(EMPTY_FILTERS)} />
          ) : (
            <OrdersTable
              items={items}
              projectById={projectById}
              selected={openOrder}
              // У вкладках «Пісня» / «Відео» продукт один і належить одному проєкту —
              // колонки «Проєкт» і «Продукт» зайві.
              productTab={Boolean(productTypeLabel)}
            />
          )}
        </section>

        {orders.data && items.length > 0 ? (
          <div className="flex flex-col items-center gap-2 pb-4">
            <p className="text-xs text-muted-foreground">Показано {formatNumber(items.length)}</p>
            {orders.hasNextPage ? (
              <Button
                variant="outline"
                className="bg-card"
                onClick={() => void orders.fetchNextPage()}
                disabled={orders.isFetchingNextPage}
              >
                {orders.isFetchingNextPage ? <Loader2 className="animate-spin" /> : null}
                Показати ще
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground">Це всі замовлення</p>
            )}
          </div>
        ) : null}
      </div>

      <OrderPanel value={openOrder} onClose={() => setSearch({ order: undefined })} />
    </AdminLayout>
  );
}

const EMPTY_FILTERS: Required<{ [K in Exclude<keyof OrdersSearch, "order">]: undefined }> = {
  projects: undefined,
  groups: undefined,
  statuses: undefined,
  products: undefined,
  from: undefined,
  to: undefined,
  q: undefined,
};

function Filters({
  search,
  setSearch,
  projects,
}: {
  search: OrdersSearch;
  setSearch: (patch: Partial<OrdersSearch>) => void;
  projects: OrdersProjectMeta[];
}) {
  // Пошук оновлює URL із затримкою, щоб не робити запит на кожну літеру.
  const [query, setQuery] = useState(search.q ?? "");
  useEffect(() => setQuery(search.q ?? ""), [search.q]);
  useEffect(() => {
    if (query === (search.q ?? "")) return;
    const timer = setTimeout(() => setSearch({ q: query.trim() || undefined }), 350);
    return () => clearTimeout(timer);
  }, [query, search.q, setSearch]);

  const selectedProjects = search.projects?.length
    ? projects.filter((p) => search.projects?.includes(p.id))
    : projects;
  const single = search.projects?.length === 1 ? selectedProjects[0] : undefined;

  // Продукти — обʼєднання продуктів вибраних проєктів (однаковий id = той самий продукт).
  const productOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of selectedProjects) for (const pr of p.products) map.set(pr.id, pr.label);
    return [...map].map(([value, label]) => ({ value, label }));
  }, [selectedProjects]);

  const groupOptions: Option[] = STATUS_GROUPS.map((g) => ({
    value: g,
    label: STATUS_GROUP_STYLE[g].label,
    hint: (
      <span
        className="size-2 shrink-0 rounded-full"
        style={{ background: STATUS_GROUP_STYLE[g].color }}
      />
    ),
  }));

  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
      <div className="relative lg:w-72">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Номер, імʼя або контакт"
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
          options={projects.map((p) => ({ value: p.id, label: p.name }))}
          value={search.projects ?? []}
          // Статуси й продукти залежать від проєкту — при зміні проєкту скидаємо статуси.
          onChange={(v) => setSearch({ projects: v, statuses: undefined })}
        />
        <MultiSelect
          label="Група статусу"
          options={groupOptions}
          value={search.groups ?? []}
          onChange={(v) => setSearch({ groups: v as StatusGroup[] })}
        />
        {single ? (
          <MultiSelect
            label="Статус"
            options={single.statuses.map((s) => ({ value: s.id, label: s.label }))}
            value={search.statuses ?? []}
            onChange={(v) => setSearch({ statuses: v })}
          />
        ) : null}
        <MultiSelect
          label="Продукт"
          options={productOptions}
          value={search.products ?? []}
          onChange={(v) => setSearch({ products: v })}
          disabled={productOptions.length === 0}
        />
        <DateRangeFilter
          from={search.from}
          to={search.to}
          onChange={(r) => setSearch({ from: r.from, to: r.to })}
        />
        {hasFilters(search) ? (
          <Button
            variant="ghost"
            size="sm"
            className="h-9 text-muted-foreground"
            onClick={() => setSearch(EMPTY_FILTERS)}
          >
            <X />
            Скинути все
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function Notices({ pages }: { pages: MergedOrdersPage[] }) {
  const unavailable = new Map<string, { name: string; error: string }>();
  const ignored = new Map<string, { name: string; filters: Set<OrdersFilterKey> }>();
  for (const page of pages) {
    for (const u of page.unavailable) unavailable.set(u.projectId, u);
    for (const i of page.ignoredFilters) {
      const entry = ignored.get(i.projectId) ?? { name: i.name, filters: new Set() };
      for (const f of i.filters) entry.filters.add(f);
      ignored.set(i.projectId, entry);
    }
  }
  if (unavailable.size === 0 && ignored.size === 0) return null;

  return (
    <div className="space-y-2">
      {[...unavailable.values()].map((u) => (
        <Notice key={u.name} tone="error">
          Дані з «{u.name}» недоступні: {u.error}
        </Notice>
      ))}
      {[...ignored.values()].map((i) => (
        <Notice key={i.name} tone="warning">
          «{i.name}» не підтримує фільтр{i.filters.size > 1 ? "и" : ""}{" "}
          {[...i.filters].map((f) => FILTER_LABELS[f]).join(", ")} — його замовлення показано без
          {i.filters.size > 1 ? " них" : " нього"}.
        </Notice>
      ))}
    </div>
  );
}

function OrdersTable({
  items,
  projectById,
  productTab,
  selected,
}: {
  items: MergedOrdersPage["items"];
  projectById: Map<string, OrdersProjectMeta>;
  productTab: boolean;
  /** Замовлення, відкрите в панелі. */
  selected: string | undefined;
}) {
  const first = productTab ? "pl-4" : "";
  return (
    <>
      {/* Телефон: картки замість таблиці, щоб нічого не гортати вбік. */}
      <ul className="divide-y md:hidden">
        {items.map((o) => {
          const project = projectById.get(o.projectId);
          const status = project?.statuses.find((s) => s.id === o.status);
          const product = project?.products.find((p) => p.id === o.product);
          const key = orderKey(o.projectId, o.id);
          return (
            <li
              key={key}
              className={cn(
                "relative space-y-1.5 px-4 py-3 transition-colors hover:bg-muted/50",
                selected === key && "bg-muted",
              )}
            >
              <div className="flex items-baseline justify-between gap-3">
                <Link
                  to="/orders"
                  search={(prev) => ({ ...prev, order: key })}
                  className="min-w-0 truncate text-sm after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                >
                  <span className="font-mono text-xs">#{o.number}</span>
                  <span className="text-muted-foreground">
                    {" · "}
                    {[
                      productTab ? null : (project?.name ?? o.projectId),
                      product?.label ?? o.product,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </Link>
                <span className="shrink-0 text-sm font-medium tabular-nums">
                  {formatMoney(o.amount, o.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate text-sm">
                  {o.customer.name ?? o.customer.id}
                  {o.customer.contact ? (
                    <span className="text-muted-foreground"> {o.customer.contact}</span>
                  ) : null}
                </span>
                <StatusBadge label={status?.label ?? o.status} group={status?.group} />
              </div>
              <div className="text-xs text-muted-foreground">{formatDateTime(o.createdAt)}</div>
            </li>
          );
        })}
      </ul>
      <div className="hidden overflow-x-auto md:block">
        <Table className={productTab ? "min-w-[560px]" : "min-w-[760px]"}>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              {productTab ? null : <TableHead className="pl-4">Проєкт</TableHead>}
              <TableHead className={first}>Номер</TableHead>
              {productTab ? null : <TableHead>Продукт</TableHead>}
              <TableHead>Статус</TableHead>
              <TableHead>Клієнт</TableHead>
              <TableHead className="text-right">Сума</TableHead>
              <TableHead className="pr-4 text-right">Створено</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((o) => {
              const project = projectById.get(o.projectId);
              const status = project?.statuses.find((s) => s.id === o.status);
              const product = project?.products.find((p) => p.id === o.product);
              return (
                <TableRow
                  key={`${o.projectId}:${o.id}`}
                  data-state={selected === orderKey(o.projectId, o.id) ? "selected" : undefined}
                  className="relative cursor-pointer"
                >
                  {!productTab ? (
                    <TableCell className="max-w-40 truncate pl-4 font-medium">
                      {project?.name ?? o.projectId}
                    </TableCell>
                  ) : null}
                  <TableCell className={cn("font-mono text-xs", first)}>
                    {/* Розтягнуте посилання: клік по будь-якому місцю рядка відкриває панель. */}
                    <Link
                      to="/orders"
                      search={(prev) => ({ ...prev, order: orderKey(o.projectId, o.id) })}
                      className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                    >
                      #{o.number}
                    </Link>
                  </TableCell>
                  {!productTab ? (
                    <TableCell className="whitespace-nowrap">
                      {product?.label ?? o.product}
                    </TableCell>
                  ) : null}
                  <TableCell>
                    <StatusBadge label={status?.label ?? o.status} group={status?.group} />
                  </TableCell>
                  <TableCell className="max-w-52">
                    <div className="truncate">{o.customer.name ?? o.customer.id}</div>
                    {o.customer.contact ? (
                      <div className="truncate text-xs text-muted-foreground">
                        {o.customer.contact}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap tabular-nums">
                    {formatMoney(o.amount, o.currency)}
                  </TableCell>
                  <TableCell className="pr-4 text-right whitespace-nowrap text-muted-foreground">
                    {formatDateTime(o.createdAt)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

function Empty({ filtered, onReset }: { filtered: boolean; onReset: () => void }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-muted">
        {filtered ? (
          <Filter className="size-5 text-muted-foreground" />
        ) : (
          <PackageOpen className="size-5 text-muted-foreground" />
        )}
      </div>
      <h3 className="mt-4 font-semibold">
        {filtered ? "Нічого не знайдено" : "Замовлень поки немає"}
      </h3>
      {filtered ? (
        <>
          <p className="mt-1 text-sm text-muted-foreground">Спробуйте змінити фільтри.</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={onReset}>
            Скинути фільтри
          </Button>
        </>
      ) : null}
    </div>
  );
}

function Notice({ tone, children }: { tone: "error" | "warning"; children: ReactNode }) {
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
