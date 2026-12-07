import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowDownWideNarrow,
  ChevronRight,
  Repeat,
  RefreshCw,
  Search,
  ShoppingBag,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { z } from "zod";

import { AdminLayout } from "@/components/AdminLayout";
import { MetricTile } from "@/components/dashboard/MetricTile";
import { MultiSelect } from "@/components/orders/MultiSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { NO_ORDERS, type OrdersProjectMeta, type ProjectCustomer } from "@/core/types";
import { formatDateTime, formatMoney, formatNumber, formatTime } from "@/lib/format";
import { customersQuery, ordersMetaQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";

const SORTS = {
  registered: "Дата реєстрації",
  recent: "Останнє замовлення",
  orders: "Кількість замовлень",
  spent: "Сума покупок",
} as const;
type Sort = keyof typeof SORTS;

const listParam = z
  .preprocess((v) => (typeof v === "string" ? [v] : v), z.array(z.string().max(100)).max(50))
  .optional()
  .catch(undefined);

const searchSchema = z.object({
  /** Що замовляв: id продуктів і/або NO_ORDERS. */
  products: listParam,
  projects: z
    .preprocess((v) => (typeof v === "string" ? [v] : v), z.array(z.string().max(100)).max(50))
    .optional()
    .catch(undefined),
  q: z.string().max(200).optional().catch(undefined),
  sort: z.enum(["registered", "recent", "orders", "spent"]).optional().catch(undefined),
});
type UsersSearch = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/users")({
  validateSearch: (search) => searchSchema.parse(search),
  head: () => ({ meta: [{ title: "Користувачі — shessemu hub" }] }),
  component: UsersPage,
});

const PAGE = 50;

function matches(c: ProjectCustomer, q: string) {
  const haystack = [c.id, c.name, c.username, c.contact].filter(Boolean).join(" ").toLowerCase();
  return haystack.includes(q);
}

const comparators: Record<Sort, (a: ProjectCustomer, b: ProjectCustomer) => number> = {
  registered: (a, b) => (b.registeredAt ?? "").localeCompare(a.registeredAt ?? ""),
  recent: (a, b) => (b.lastOrderAt ?? "").localeCompare(a.lastOrderAt ?? ""),
  orders: (a, b) => b.orders - a.orders || (b.lastOrderAt ?? "").localeCompare(a.lastOrderAt ?? ""),
  spent: (a, b) => (b.spent ?? -1) - (a.spent ?? -1) || b.orders - a.orders,
};

function UsersPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const setSearch = (patch: Partial<UsersSearch>) =>
    void navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });

  const { data, error, refetch, isFetching, dataUpdatedAt } = useQuery(customersQuery);
  const meta = useQuery(ordersMetaQuery);
  const projectById = useMemo(() => new Map((meta.data ?? []).map((p) => [p.id, p])), [meta.data]);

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

  const sort: Sort = search.sort ?? "registered";
  const filtered = useMemo(() => {
    const q = search.q?.trim().toLowerCase();
    return (
      (data?.items ?? [])
        .filter((c) => !search.projects?.length || search.projects.includes(c.projectId))
        // Хоча б один із вибраних продуктів (або «нічого не замовляв»).
        .filter(
          (c) =>
            !search.products?.length ||
            search.products.some((p) =>
              p === NO_ORDERS ? c.orders === 0 : c.products.some((cp) => cp.product === p),
            ),
        )
        .filter((c) => !q || matches(c, q))
        .sort(comparators[sort])
    );
  }, [data, search.projects, search.products, search.q, sort]);

  const [shown, setShown] = useState(PAGE);
  useEffect(() => setShown(PAGE), [search.projects, search.products, search.q, sort]);

  // Продукти всіх проєктів (однаковий id — той самий продукт) + «нічого не замовляв».
  const productOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of meta.data ?? []) for (const pr of p.products) map.set(pr.id, pr.label);
    return [
      ...[...map].map(([value, label]) => ({ value, label })),
      { value: NO_ORDERS, label: "Нічого не замовляв" },
    ];
  }, [meta.data]);

  const repeat = filtered.filter((c) => c.orders > 1).length;
  const buyers = filtered.filter((c) => c.orders > 0).length;
  const pct = (n: number) => (filtered.length ? `${Math.round((n / filtered.length) * 100)}%` : "");

  return (
    <AdminLayout title="Користувачі">
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Користувачі</h2>
            {dataUpdatedAt ? (
              <p className="mt-1 text-sm text-muted-foreground">
                Оновлено о {formatTime(dataUpdatedAt)}
              </p>
            ) : null}
          </div>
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

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <MetricTile
            label="Клієнтів"
            icon={Users}
            value={data ? formatNumber(filtered.length) : "—"}
          />
          <MetricTile
            label="Зробили замовлення"
            icon={ShoppingBag}
            value={data ? formatNumber(buyers) : "—"}
            hint={data ? pct(buyers) : undefined}
          />
          <MetricTile
            label="Повторні клієнти"
            icon={Repeat}
            value={data ? formatNumber(repeat) : "—"}
            hint={data ? `${pct(repeat)} зробили 2+ замовлення` : undefined}
            className="col-span-2 lg:col-span-1"
          />
        </section>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ID, імʼя або нікнейм"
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
              label="Що замовляв"
              options={productOptions}
              value={search.products ?? []}
              onChange={(v) => setSearch({ products: v.length ? v : undefined })}
            />
            <Select
              value={sort}
              onValueChange={(v) =>
                setSearch({ sort: v === "registered" ? undefined : (v as Sort) })
              }
            >
              <SelectTrigger className="h-9 w-auto gap-2 bg-card text-sm">
                <ArrowDownWideNarrow className="size-3.5 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(SORTS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {error ? <Notice>Не вдалося отримати клієнтів: {error.message}</Notice> : null}
        {data?.unavailable.map((u) => (
          <Notice key={u.projectId}>
            Дані з «{u.name}» недоступні: {u.error}
          </Notice>
        ))}
        {data?.partial.map((p) => (
          <Notice key={p.projectId} tone="warning">
            «{p.name}»: клієнтів зібрано з останніх {formatNumber(p.scannedOrders)} замовлень —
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
              {search.q || search.projects?.length || search.products?.length
                ? "Нікого не знайдено"
                : "Клієнтів поки немає"}
            </p>
          ) : (
            <>
              {/* Телефон: картки замість таблиці, щоб нічого не гортати вбік. */}
              <ul className="divide-y md:hidden">
                {filtered.slice(0, shown).map((c) => (
                  <CustomerCard
                    key={`${c.projectId}:${c.id}`}
                    customer={c}
                    project={projectById.get(c.projectId)}
                  />
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <Table className="min-w-[860px]">
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead className="w-12 pl-4 text-right">№</TableHead>
                      <TableHead>Telegram ID</TableHead>
                      <TableHead>Імʼя</TableHead>
                      <TableHead>Зареєструвався</TableHead>
                      <TableHead>Що замовляв</TableHead>
                      <TableHead className="text-right">Замовлень</TableHead>
                      <TableHead className="text-right">Сума покупок</TableHead>
                      <TableHead>Останнє замовлення</TableHead>
                      <TableHead className="w-8 pr-4" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.slice(0, shown).map((c, i) => (
                      <CustomerRow
                        key={`${c.projectId}:${c.id}`}
                        index={i + 1}
                        customer={c}
                        project={projectById.get(c.projectId)}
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

/** Рядок клієнта; якщо він щось замовляв — клік відкриває його замовлення. */
function CustomerRow({
  customer: c,
  index,
  project,
}: {
  customer: ProjectCustomer;
  /** Порядковий номер у поточному списку (з урахуванням фільтрів і сортування). */
  index: number;
  project: OrdersProjectMeta | undefined;
}) {
  const name = c.name ?? (c.username ? `@${c.username}` : c.id);
  const initials =
    (c.name ?? c.username ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join("") || "?";
  const products = new Map((project?.products ?? []).map((p) => [p.id, p.label]));
  // Замовлення клієнта шукаємо за його id (Telegram ID) — він унікальний, на відміну від імені.
  const ordersSearch = { projects: [c.projectId], q: c.id };

  return (
    <TableRow className="group relative">
      <TableCell className="pl-4 text-right text-xs text-muted-foreground tabular-nums">
        {index}
      </TableCell>
      <TableCell className="font-mono text-xs text-muted-foreground">{c.id}</TableCell>
      <TableCell>
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
            {initials}
          </span>
          <div className="min-w-0">
            {c.orders > 0 ? (
              // Розтягнуте посилання робить клікабельним увесь рядок.
              <Link
                to="/orders"
                search={ordersSearch}
                className="block max-w-48 truncate font-medium after:absolute after:inset-0 focus-visible:outline-none"
              >
                {name}
              </Link>
            ) : (
              <div className="max-w-48 truncate font-medium">{name}</div>
            )}
            {c.username && c.name ? (
              <div className="max-w-48 truncate text-xs text-sky-700">@{c.username}</div>
            ) : null}
          </div>
        </div>
      </TableCell>
      <TableCell className="whitespace-nowrap text-muted-foreground">
        {c.registeredAt ? formatDateTime(c.registeredAt) : "—"}
      </TableCell>
      <TableCell>
        {c.products.length ? (
          <div className="flex flex-wrap gap-1">
            {c.products.map((p) => (
              <span
                key={p.product}
                className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-orange-800 ring-1 ring-orange-200 ring-inset"
              >
                {products.get(p.product) ?? p.product}
                {p.count > 1 ? <span className="text-orange-600/80">×{p.count}</span> : null}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">Ще нічого</span>
        )}
      </TableCell>
      <TableCell className="text-right tabular-nums">{formatNumber(c.orders)}</TableCell>
      <TableCell className="text-right whitespace-nowrap tabular-nums">
        {c.orders > 0 ? formatMoney(c.spent, c.currency) : "—"}
      </TableCell>
      <TableCell className="whitespace-nowrap text-muted-foreground">
        {c.lastOrderAt ? formatDateTime(c.lastOrderAt) : "—"}
      </TableCell>
      <TableCell className="pr-4 text-muted-foreground">
        {c.orders > 0 ? (
          <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        ) : null}
      </TableCell>
    </TableRow>
  );
}

/** Картка клієнта для телефона; якщо він щось замовляв — клік відкриває його замовлення. */
function CustomerCard({
  customer: c,
  project,
}: {
  customer: ProjectCustomer;
  project: OrdersProjectMeta | undefined;
}) {
  const name = c.name ?? (c.username ? `@${c.username}` : c.id);
  const initials =
    (c.name ?? c.username ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join("") || "?";
  const products = new Map((project?.products ?? []).map((p) => [p.id, p.label]));

  return (
    <li className="relative flex gap-3 px-4 py-3 transition-colors hover:bg-muted/50">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
        {initials}
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <div className="min-w-0">
            {c.orders > 0 ? (
              <Link
                to="/orders"
                search={{ projects: [c.projectId], q: c.id }}
                className="block truncate text-sm font-medium after:absolute after:inset-0 focus-visible:outline-none"
              >
                {name}
              </Link>
            ) : (
              <div className="truncate text-sm font-medium">{name}</div>
            )}
            {c.username && c.name ? (
              <div className="truncate text-xs text-sky-700">@{c.username}</div>
            ) : null}
          </div>
          <span className="shrink-0 text-sm font-medium tabular-nums">
            {c.orders > 0 ? formatMoney(c.spent, c.currency) : "—"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {c.products.length ? (
            c.products.map((p) => (
              <span
                key={p.product}
                className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-orange-800 ring-1 ring-orange-200 ring-inset"
              >
                {products.get(p.product) ?? p.product}
                {p.count > 1 ? <span className="text-orange-600/80">×{p.count}</span> : null}
              </span>
            ))
          ) : (
            <span className="text-xs text-muted-foreground">Ще нічого не замовляв</span>
          )}
        </div>
        <div className="text-xs text-muted-foreground">
          {project?.name ?? c.projectId}
          {c.lastOrderAt ? ` · останнє замовлення ${formatDateTime(c.lastOrderAt)}` : null}
        </div>
      </div>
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
