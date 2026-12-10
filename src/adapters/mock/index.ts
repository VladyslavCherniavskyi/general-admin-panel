// Мок-адаптери: генеровані дані в памʼяті, без мережі. Потрібні, щоб розробляти
// й тестувати адмінку без доступу до реальних проєктів, і як приклад адаптера.
// Один код — кілька адаптерів у реєстрі, що відрізняються набором продуктів.
import { z } from "zod";

import { defineAdapter, type AdapterContext, type AnyProjectAdapter } from "@/core/adapter";
import { AdapterError } from "@/core/errors";
import type { CustomerBalance, Customer, Metrics, OrderDetail, OrderSummary } from "@/core/types";

import {
  generateData,
  MOCK_PRODUCTS,
  MOCK_STATUSES,
  PAID_GROUPS,
  statusGroup,
  type MockCustomer,
  type MockProduct,
} from "./data";

/** Змінні PROJECT_<ID>_* для мок-адаптера (ключі без префікса). */
const envSchema = z.object({
  CURRENCY: z
    .string()
    .regex(/^[A-Z]{3}$/, "очікується код валюти з 3 великих літер, напр. UAH")
    .default("UAH"),
  URL: z.string().url().optional(),
  /** Якщо задано — має дорівнювати "mock-token"; інакше ping повертає помилку авторизації. */
  TOKEN: z.string().min(1).optional(),
});

type MockEnv = z.infer<typeof envSchema>;
type Ctx = AdapterContext<MockEnv>;

const VALID_TOKEN = "mock-token";

// Дані живуть у памʼяті процесу окремо для кожного проєкту.
const stores = new Map<string, { orders: OrderDetail[]; customers: MockCustomer[] }>();

function generated(ctx: Ctx, products: readonly MockProduct[]) {
  let entry = stores.get(ctx.projectId);
  if (!entry) {
    entry = generateData(ctx.projectId, ctx.env.CURRENCY, products);
    stores.set(ctx.projectId, entry);
  }
  return entry;
}

// Баланс клієнтів у генераціях: projectId → (id клієнта → баланс та історія), у памʼяті процесу.
const BALANCE_PER_PAID_ORDER = 1;
const balances = new Map<string, Map<string, CustomerBalance>>();

/** Стартовий баланс: по BALANCE_PER_PAID_ORDER генерацій за кожне оплачене замовлення. */
function balancesOf(ctx: Ctx, orders: OrderDetail[], customers: MockCustomer[]) {
  let map = balances.get(ctx.projectId);
  if (!map) {
    map = new Map();
    for (const c of customers) {
      const paid = orders.filter((o) => o.customer.id === c.id && isPaid(o));
      const amount = paid.length * BALANCE_PER_PAID_ORDER;
      map.set(c.id, {
        balance: amount,
        history: amount
          ? [
              {
                id: `${c.id}-start`,
                at: paid.at(-1)?.paidAt ?? paid.at(-1)?.createdAt ?? c.registeredAt,
                amount,
                balanceAfter: amount,
                comment: `Нарахування за оплачені замовлення (${paid.length})`,
                author: "Система",
              },
            ]
          : [],
      });
    }
    balances.set(ctx.projectId, map);
  }
  return map;
}

// Вартість генерації в кредитах: projectId → значення, у памʼяті процесу.
const DEFAULT_GENERATION_COST = 10;
const generationCosts = new Map<string, number>();

function authorize(ctx: Ctx) {
  if (ctx.env.TOKEN !== undefined && ctx.env.TOKEN !== VALID_TOKEN) {
    throw new AdapterError("Невірний токен доступу (API відповіло 401)", { status: 401 });
  }
}

function toSummary(order: OrderDetail): OrderSummary {
  const { raw: _raw, files: _files, history: _history, ...summary } = order;
  return summary;
}

function inRange(iso: string, range: { from: string; to: string }) {
  return iso >= range.from && iso < range.to;
}

function parseCursor(cursor: string | null): number {
  if (cursor === null) return 0;
  const offset = Number(cursor);
  if (!Number.isInteger(offset) || offset < 0) throw new AdapterError("Некоректний курсор");
  return offset;
}

const isPaid = (o: OrderSummary) => {
  const group = statusGroup(o.status);
  return group !== undefined && PAID_GROUPS.has(group);
};

/** Мок-адаптер з потрібним набором продуктів. */
function createMockAdapter(id: string, products: readonly MockProduct[]): AnyProjectAdapter {
  const data = (ctx: Ctx) => generated(ctx, products);
  const store = (ctx: Ctx): OrderDetail[] => data(ctx).orders;

  return defineAdapter<MockEnv>({
    id,
    envSchema,
    products: [...products],
    statuses: MOCK_STATUSES,

    async ping(ctx) {
      authorize(ctx);
    },

    async getMetrics(ctx, range) {
      authorize(ctx);
      const all = store(ctx);
      const orders = all.filter((o) => inRange(o.createdAt, range));
      const paid = orders.filter(isPaid);

      // Новий клієнт — той, чиє перше замовлення потрапляє в період.
      const firstOrder = new Map<string, string>();
      for (const o of all) {
        const prev = firstOrder.get(o.customer.id);
        if (!prev || o.createdAt < prev) firstOrder.set(o.customer.id, o.createdAt);
      }
      const newCustomers = [...firstOrder.values()].filter((at) => inRange(at, range)).length;

      const byDay = new Map<string, { orders: number; paidOrders: number; revenue: number }>();
      for (const o of orders) {
        const day = o.createdAt.slice(0, 10);
        const entry = byDay.get(day) ?? { orders: 0, paidOrders: 0, revenue: 0 };
        entry.orders++;
        if (isPaid(o)) {
          entry.paidOrders++;
          entry.revenue += o.amount ?? 0;
        }
        byDay.set(day, entry);
      }

      const count = <K extends string>(items: OrderSummary[], key: (o: OrderSummary) => K) => {
        const map = new Map<K, number>();
        for (const o of items) map.set(key(o), (map.get(key(o)) ?? 0) + 1);
        return map;
      };

      const metrics: Metrics = {
        orders: orders.length,
        paidOrders: paid.length,
        revenue: paid.reduce((sum, o) => sum + (o.amount ?? 0), 0),
        currency: ctx.env.CURRENCY,
        newCustomers,
        byDay: [...byDay.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([date, v]) => ({ date, ...v })),
        byStatus: [...count(orders, (o) => o.status).entries()].map(([status, n]) => ({
          status,
          count: n,
        })),
        byProduct: [...count(orders, (o) => o.product).entries()].map(([product, n]) => ({
          product,
          count: n,
          revenue: paid
            .filter((o) => o.product === product)
            .reduce((s, o) => s + (o.amount ?? 0), 0),
        })),
      };
      return metrics;
    },

    async listOrders(ctx, q) {
      authorize(ctx);
      const search = q.search?.trim().toLowerCase();
      const filtered = store(ctx).filter((o) => {
        const group = statusGroup(o.status);
        if (q.statusGroups?.length && (!group || !q.statusGroups.includes(group))) return false;
        if (q.statuses?.length && !q.statuses.includes(o.status)) return false;
        if (q.products?.length && !q.products.includes(o.product)) return false;
        if (q.range && !inRange(o.createdAt, q.range)) return false;
        if (search) {
          const haystack = [o.number, o.customer.id, o.customer.name, o.customer.contact]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(search)) return false;
        }
        return true;
      });

      // Курсор мок-адаптера — зсув у відфільтрованому списку.
      const offset = parseCursor(q.cursor);
      const items = filtered.slice(offset, offset + q.limit).map(toSummary);
      const next = offset + q.limit;
      return { items, nextCursor: next < filtered.length ? String(next) : null };
    },

    async getOrder(ctx, id) {
      authorize(ctx);
      const order = store(ctx).find((o) => o.id === id);
      if (!order) throw new AdapterError(`Замовлення ${id} не знайдено`, { status: 404 });
      return structuredClone(order);
    },

    async listCustomers(ctx) {
      authorize(ctx);
      const { orders, customers } = data(ctx);
      const bonus = balancesOf(ctx, orders, customers);
      return customers.map((c): Customer => {
        const own = orders.filter((o) => o.customer.id === c.id);
        const paid = own.filter(isPaid);
        const products = new Map<string, number>();
        for (const o of own) products.set(o.product, (products.get(o.product) ?? 0) + 1);
        // orders відсортовані від нових до старих.
        return {
          id: c.id,
          name: c.name,
          username: c.username,
          registeredAt: c.registeredAt,
          products: [...products].map(([product, count]) => ({ product, count })),
          orders: own.length,
          paidOrders: paid.length,
          spent: paid.reduce((s, o) => s + (o.amount ?? 0), 0),
          currency: ctx.env.CURRENCY,
          firstOrderAt: own.at(-1)?.createdAt ?? null,
          lastOrderAt: own[0]?.createdAt ?? null,
          balance: bonus.get(c.id)?.balance ?? 0,
        };
      });
    },

    async getGenerationCost(ctx) {
      authorize(ctx);
      return generationCosts.get(ctx.projectId) ?? DEFAULT_GENERATION_COST;
    },

    async setGenerationCost(ctx, credits) {
      authorize(ctx);
      generationCosts.set(ctx.projectId, credits);
      return credits;
    },

    async getBalance(ctx, customerId) {
      authorize(ctx);
      const { orders, customers } = data(ctx);
      const entry = balancesOf(ctx, orders, customers).get(customerId);
      if (!entry) throw new AdapterError(`Клієнта ${customerId} не знайдено`, { status: 404 });
      return structuredClone(entry);
    },

    async adjustBalance(ctx, customerId, { amount, comment, author }) {
      authorize(ctx);
      const { orders, customers } = data(ctx);
      const entry = balancesOf(ctx, orders, customers).get(customerId);
      if (!entry) throw new AdapterError(`Клієнта ${customerId} не знайдено`, { status: 404 });
      if (entry.balance + amount < 0) {
        throw new AdapterError(`Недостатньо генерацій: на балансі ${entry.balance}`);
      }
      entry.balance += amount;
      entry.history.unshift({
        id: `${customerId}-${Date.now()}`,
        at: new Date().toISOString(),
        amount,
        balanceAfter: entry.balance,
        comment,
        author,
      });
      return structuredClone(entry);
    },

    async sendBroadcast(ctx, _message, recipients) {
      authorize(ctx);
      // Імітація: частина користувачів заблокувала бота (≈4 %), стабільно для того самого id.
      const failed = recipients.filter((id) => Number(id) % 25 === 0).length;
      await new Promise((resolve) => setTimeout(resolve, 400));
      return { sent: recipients.length - failed, failed };
    },

    actions: (order) =>
      statusGroup(order.status) === "in_progress"
        ? [
            {
              id: "mark_completed",
              label: "Позначити виконаним",
              confirm: "Позначити замовлення як виконане?",
              fields: [{ id: "comment", label: "Коментар", type: "textarea" }],
            },
          ]
        : [],

    async runAction(ctx, orderId, actionId, _input) {
      authorize(ctx);
      const order = store(ctx).find((o) => o.id === orderId);
      if (!order) throw new AdapterError(`Замовлення ${orderId} не знайдено`, { status: 404 });
      if (actionId !== "mark_completed") throw new AdapterError(`Невідома дія ${actionId}`);
      if (statusGroup(order.status) !== "in_progress") {
        throw new AdapterError("Дія доступна лише для замовлень у роботі");
      }
      order.status = "delivered";
      const at = new Date().toISOString();
      order.history = [...(order.history ?? []), { status: "delivered", at }];
      return structuredClone(order);
    },
  });
}

const byId = (...ids: MockProduct["id"][]) => MOCK_PRODUCTS.filter((p) => ids.includes(p.id));

/** Усі продукти (пісні, відео, листівки). */
export const mockAdapter = createMockAdapter("mock", MOCK_PRODUCTS);
/** Відео і трохи листівок — як «Проект 1». Листівки показуються через RawDetails. */
export const mockVideoAdapter = createMockAdapter("mock-video", byId("video", "postcard"));
/** Лише пісні — як «Проект 2». */
export const mockSongAdapter = createMockAdapter("mock-song", byId("song"));
