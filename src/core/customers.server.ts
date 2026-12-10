// Клієнти проєктів (лише перегляд). Лише сервер — адаптери викликаються з ключами з env.
import type { ProjectConfig } from "./env.server";
import { toSafeMessage } from "./errors";
import { createAdapterContext, withTimeout } from "./http.server";
import { PAID_STATUS_GROUPS, type Customer, type CustomersResult, type OrdersPage } from "./types";
import { getVisibleProjectsConfig } from "./scope.server";

const PAGE_SIZE = 100;
/** Скільки замовлень максимум переглядаємо в проєкті без listCustomers. */
const MAX_SCANNED_ORDERS = 5000;
/** Загальний час на збір клієнтів одного проєкту. */
const PROJECT_TIMEOUT_MS = 30_000;

/** Збирає клієнтів із замовлень, якщо адаптер не вміє віддавати їх напряму. */
async function customersFromOrders(config: ProjectConfig) {
  const ctx = createAdapterContext(config);
  const groups = new Map(config.adapter.statuses.map((s) => [s.id, s.group]));
  const map = new Map<string, Customer>();
  let cursor: string | null = null;
  let scanned = 0;

  do {
    const page: OrdersPage = await withTimeout(
      config.adapter.listOrders(ctx, { cursor, limit: PAGE_SIZE }),
    );
    for (const o of page.items) {
      const group = groups.get(o.status);
      const paid = group !== undefined && PAID_STATUS_GROUPS.has(group);
      const c: Customer = map.get(o.customer.id) ?? {
        id: o.customer.id,
        products: [],
        orders: 0,
        paidOrders: 0,
        spent: null,
        currency: o.currency,
        firstOrderAt: o.createdAt,
        lastOrderAt: o.createdAt,
      };
      c.orders++;
      const product = c.products.find((p) => p.product === o.product);
      if (product) product.count++;
      else c.products.push({ product: o.product, count: 1 });
      if (paid) {
        c.paidOrders++;
        if (o.amount !== null) c.spent = (c.spent ?? 0) + o.amount;
      }
      if (c.firstOrderAt === null || o.createdAt < c.firstOrderAt) c.firstOrderAt = o.createdAt;
      if (c.lastOrderAt === null || o.createdAt >= c.lastOrderAt) {
        // Імʼя й контакт — з найсвіжішого замовлення.
        c.lastOrderAt = o.createdAt;
        if (o.customer.name) c.name = o.customer.name;
        if (o.customer.contact) c.contact = o.customer.contact;
        if (o.currency) c.currency = o.currency;
      }
      if (!c.name && o.customer.name) c.name = o.customer.name;
      if (!c.contact && o.customer.contact) c.contact = o.customer.contact;
      map.set(c.id, c);
    }
    scanned += page.items.length;
    cursor = page.nextCursor;
  } while (cursor !== null && scanned < MAX_SCANNED_ORDERS);

  return { customers: [...map.values()], scanned, complete: cursor === null };
}

export async function getCustomers(projects?: string[]): Promise<CustomersResult> {
  const all = getVisibleProjectsConfig();
  const selected = projects?.length
    ? all.filter((p) => projects.includes(p.ok ? p.config.id : p.id))
    : all;

  const result: CustomersResult = { items: [], unavailable: [], partial: [] };
  for (const p of selected) {
    if (!p.ok) result.unavailable.push({ projectId: p.id, name: p.name, error: p.error });
  }
  const configs = selected.flatMap((p) => (p.ok ? [p.config] : []));

  const settled = await Promise.allSettled(
    configs.map((config) =>
      withTimeout(
        config.adapter.listCustomers
          ? config.adapter
              .listCustomers(createAdapterContext(config))
              .then((customers) => ({ customers, scanned: 0, complete: true }))
          : customersFromOrders(config),
        PROJECT_TIMEOUT_MS,
      ),
    ),
  );

  settled.forEach((r, i) => {
    const config = configs[i] as ProjectConfig;
    if (r.status === "rejected") {
      const error = toSafeMessage(r.reason, config.secrets);
      console.warn(`[customers] "${config.id}" не відповів: ${error}`);
      result.unavailable.push({ projectId: config.id, name: config.name, error });
      return;
    }
    result.items.push(...r.value.customers.map((c) => ({ ...c, projectId: config.id })));
    if (!r.value.complete) {
      result.partial.push({
        projectId: config.id,
        name: config.name,
        scannedOrders: r.value.scanned,
      });
    }
  });

  result.items.sort((a, b) => (b.lastOrderAt ?? "").localeCompare(a.lastOrderAt ?? ""));
  return result;
}
