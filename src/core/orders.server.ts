// Спільна таблиця замовлень: порції з кожного проєкту зливаються за createdAt.
// Лише сервер — адаптери викликаються з ключами з env.
import { z } from "zod";

import type { ProjectConfig } from "./env.server";
import { AdapterError, toSafeMessage } from "./errors";
import { createAdapterContext, withTimeout } from "./http.server";
import type {
  MergedOrder,
  MergedOrdersPage,
  OrdersFilterKey,
  OrdersProjectMeta,
  OrdersQuery,
} from "./types";
import { getVisibleProjectsConfig } from "./scope.server";

export type MergedOrdersQuery = Omit<OrdersQuery, "cursor"> & {
  /** Обмежити проєктами; порожньо — усі. */
  projects?: string[];
  cursor: string | null;
};

// ---------- Складений курсор ----------
// Для кожного проєкту: курсор його API і скільки замовлень з цієї сторінки вже показано.
// Проєкт, у якого замовлення закінчились, у курсор не потрапляє.

const cursorSchema = z.record(
  z.string(),
  z.object({ c: z.string().nullable(), skip: z.number().int().min(0) }),
);
type CompositeCursor = z.infer<typeof cursorSchema>;

function encodeCursor(cursor: CompositeCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

function decodeCursor(value: string): CompositeCursor {
  try {
    return cursorSchema.parse(JSON.parse(Buffer.from(value, "base64url").toString("utf8")));
  } catch {
    throw new AdapterError("Некоректний курсор пагінації — оновіть сторінку");
  }
}

// ---------- Фільтри ----------

const FILTER_KEYS: OrdersFilterKey[] = ["statusGroups", "statuses", "products", "range", "search"];

function isSet(q: MergedOrdersQuery, key: OrdersFilterKey): boolean {
  const value = q[key];
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "string") return value.trim() !== "";
  return value !== undefined;
}

/** Запит для конкретного проєкту: без фільтрів, яких його API не підтримує. */
function projectQuery(config: ProjectConfig, q: MergedOrdersQuery, cursor: string | null) {
  const unsupported = new Set(config.adapter.unsupportedFilters ?? []);
  const ignored = FILTER_KEYS.filter((key) => unsupported.has(key) && isSet(q, key));
  const query: OrdersQuery = { cursor, limit: q.limit };
  for (const key of FILTER_KEYS) {
    if (!isSet(q, key) || unsupported.has(key)) continue;
    // Значення копіюються як є: типи полів OrdersQuery і MergedOrdersQuery збігаються.
    Object.assign(query, { [key]: q[key] });
  }
  return { query, ignored };
}

// ---------- Злиття ----------

type ProjectPage = {
  config: ProjectConfig;
  cursor: string | null;
  /** Замовлення цієї сторінки, які ще не показано. */
  items: MergedOrder[];
  /** Кількість уже показаних замовлень цієї сторінки (до items). */
  skip: number;
  nextCursor: string | null;
};

const byNewest = (a: MergedOrder, b: MergedOrder) => b.createdAt.localeCompare(a.createdAt);

export async function listMergedOrders(q: MergedOrdersQuery): Promise<MergedOrdersPage> {
  const all = getVisibleProjectsConfig();
  const selected = q.projects?.length
    ? all.filter((p) => q.projects?.includes(p.ok ? p.config.id : p.id))
    : all;

  const unavailable: MergedOrdersPage["unavailable"] = [];
  for (const p of selected) {
    if (!p.ok) unavailable.push({ projectId: p.id, name: p.name, error: p.error });
  }
  const configs = selected.flatMap((p) => (p.ok ? [p.config] : []));

  // Перша сторінка — з початку для всіх; далі — лише проєкти, що є в курсорі.
  const state: CompositeCursor =
    q.cursor === null
      ? Object.fromEntries(configs.map((c) => [c.id, { c: null, skip: 0 }]))
      : decodeCursor(q.cursor);

  const ignoredFilters: MergedOrdersPage["ignoredFilters"] = [];
  const active = configs.filter((c) => state[c.id] !== undefined);

  const settled = await Promise.allSettled(
    active.map(async (config): Promise<ProjectPage> => {
      const { c, skip } = state[config.id] ?? { c: null, skip: 0 };
      const { query, ignored } = projectQuery(config, q, c);
      if (ignored.length) {
        ignoredFilters.push({ projectId: config.id, name: config.name, filters: ignored });
      }
      // Беремо на `skip` більше, щоб після вже показаних лишилась повна порція.
      query.limit = q.limit + skip;
      const page = await withTimeout(
        config.adapter.listOrders(createAdapterContext(config), query),
      );
      return {
        config,
        cursor: c,
        skip,
        items: page.items.slice(skip).map((o) => ({ ...o, projectId: config.id })),
        nextCursor: page.nextCursor,
      };
    }),
  );

  const pages: ProjectPage[] = [];
  settled.forEach((result, i) => {
    const config = active[i] as ProjectConfig;
    if (result.status === "fulfilled") {
      pages.push(result.value);
    } else {
      const error = toSafeMessage(result.reason, config.secrets);
      console.warn(`[orders] "${config.id}" не відповів: ${error}`);
      unavailable.push({ projectId: config.id, name: config.name, error });
    }
  });

  // Безпечна межа: у проєкту, що має ще сторінки, усі непоказані замовлення старіші
  // за останнє отримане. Тож показуємо лише те, що не старіше за найпізнішу з таких меж.
  let boundary = "";
  for (const page of pages) {
    const last = page.items.at(-1);
    if (page.nextCursor !== null && last && last.createdAt > boundary) boundary = last.createdAt;
  }

  const merged = pages
    .flatMap((p) => p.items)
    .filter((o) => o.createdAt >= boundary)
    .sort(byNewest)
    .slice(0, q.limit);

  // Курсор наступної порції для кожного проєкту.
  const next: CompositeCursor = {};
  for (const page of pages) {
    const shown = merged.filter((o) => o.projectId === page.config.id).length;
    if (shown < page.items.length) {
      next[page.config.id] = { c: page.cursor, skip: page.skip + shown };
    } else if (page.nextCursor !== null) {
      next[page.config.id] = { c: page.nextCursor, skip: 0 };
    }
  }

  return {
    items: merged,
    nextCursor: Object.keys(next).length ? encodeCursor(next) : null,
    unavailable,
    ignoredFilters,
  };
}

/** Продукти й статуси кожного проєкту — для фільтрів. Без запитів до API. */
export function getOrdersMeta(): OrdersProjectMeta[] {
  return getVisibleProjectsConfig().map((p) =>
    p.ok
      ? {
          id: p.config.id,
          name: p.config.name,
          ok: true,
          products: p.config.adapter.products,
          statuses: p.config.adapter.statuses,
        }
      : { id: p.id, name: p.name, ok: false, products: [], statuses: [] },
  );
}
