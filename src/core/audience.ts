// Відбір клієнтів для розсилки. Спільний для сервера й браузера (підрахунок отримувачів).
import { NO_ORDERS, type BroadcastAudience, type ProjectCustomer } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;
/** «Нові» — зареєструвались не раніше стількох днів тому. */
const NEW_DAYS = 7;
/** «Давно не замовляли» — останнє замовлення раніше за стільки днів тому. */
const INACTIVE_DAYS = 30;

/** Категорії, що не залежать від продукту. Продуктові категорії — це id продуктів. */
export const SPECIAL_CATEGORIES = [
  { id: NO_ORDERS, label: "Нічого не замовляли", hint: "зареєструвались, але без замовлень" },
  { id: "repeat", label: "Повторні клієнти", hint: "2 і більше замовлень" },
  { id: "unpaid", label: "Не оплатили", hint: "є замовлення без оплати" },
  { id: "new", label: "Нові", hint: `зареєструвались за ${NEW_DAYS} днів` },
  {
    id: "inactive",
    label: "Давно не замовляли",
    hint: `останнє замовлення понад ${INACTIVE_DAYS} днів тому`,
  },
] as const;

export function matchesCategory(c: ProjectCustomer, category: string, now = Date.now()): boolean {
  switch (category) {
    case NO_ORDERS:
      return c.orders === 0;
    case "repeat":
      return c.orders > 1;
    case "unpaid":
      return c.orders > c.paidOrders;
    case "new":
      return c.registeredAt !== undefined && Date.parse(c.registeredAt) >= now - NEW_DAYS * DAY_MS;
    case "inactive":
      return c.lastOrderAt !== null && Date.parse(c.lastOrderAt) < now - INACTIVE_DAYS * DAY_MS;
    default:
      // id продукту — клієнт замовляв цей продукт.
      return c.products.some((p) => p.product === category);
  }
}

export function matchesAudience(
  c: ProjectCustomer,
  audience: BroadcastAudience,
  now = Date.now(),
): boolean {
  if (audience.projects?.length && !audience.projects.includes(c.projectId)) return false;
  if (!audience.categories?.length) return true;
  return audience.categories.some((category) => matchesCategory(c, category, now));
}
