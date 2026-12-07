// Генерація детермінованих тестових даних для мок-адаптера (без мережі).
import type { OrderDetail, StatusGroup } from "@/core/types";

// id продуктів "song" і "video" — спільні для всіх адаптерів: за ними працюють
// підпункти «Пісня» і «Відео» в меню замовлень.
// «Листівка» навмисно без власного компонента деталей — на ній видно фолбек RawDetails.
// weight — відносна частка замовлень продукту в проєкті.
export const MOCK_PRODUCTS = [
  { id: "song", label: "Пісня", weight: 1 },
  { id: "video", label: "Відео", weight: 1 },
  { id: "postcard", label: "Листівка", weight: 0.18 },
];

export const MOCK_STATUSES: { id: string; label: string; group: StatusGroup }[] = [
  { id: "created", label: "Створено", group: "new" },
  { id: "awaiting_payment", label: "Очікує оплати", group: "pending_payment" },
  { id: "paid", label: "Оплачено", group: "paid" },
  { id: "processing", label: "В роботі", group: "in_progress" },
  { id: "delivered", label: "Виконано", group: "completed" },
  { id: "cancelled", label: "Скасовано", group: "cancelled" },
  { id: "payment_failed", label: "Помилка оплати", group: "failed" },
];

const PRICES: Record<string, number[]> = {
  song: [149900, 249900],
  video: [199900, 349900, 499900],
  postcard: [4900, 9900],
};

// [імʼя, транслітерація для нікнейма]
const FIRST_NAMES: [string, string][] = [
  ["Олена", "olena"],
  ["Андрій", "andrii"],
  ["Марія", "maria"],
  ["Тарас", "taras"],
  ["Ірина", "iryna"],
  ["Богдан", "bohdan"],
  ["Софія", "sofia"],
  ["Максим", "maksym"],
];
const LAST_NAMES: [string, string][] = [
  ["Коваленко", "kovalenko"],
  ["Шевченко", "shevchenko"],
  ["Бондар", "bondar"],
  ["Мельник", "melnyk"],
  ["Ткаченко", "tkachenko"],
  ["Кравець", "kravets"],
];

const CUSTOMERS_COUNT = 90;
/** Клієнти реєструються раніше за перше замовлення — до стількох днів тому. */
const REGISTERED_DAYS_BACK = 120;

/** Клієнт мок-проєкту — як користувач Telegram Mini App. */
export type MockCustomer = {
  /** Telegram ID */
  id: string;
  name: string;
  /** Telegram username без «@» */
  username: string;
  /** ISO 8601 */
  registeredAt: string;
};

const ORDERS_COUNT = 200;
const DAYS_BACK = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Простий детермінований PRNG, щоб дані не «стрибали» між перезапусками. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  return h >>> 0;
}

function pick<T>(rand: () => number, items: readonly T[]): T {
  return items[Math.floor(rand() * items.length)] as T;
}

/** Шлях статусів, який замовлення «проходить» до кінцевого статусу. */
const STATUS_PATH: Record<string, string[]> = {
  created: ["created"],
  awaiting_payment: ["created", "awaiting_payment"],
  paid: ["created", "awaiting_payment", "paid"],
  processing: ["created", "awaiting_payment", "paid", "processing"],
  delivered: ["created", "awaiting_payment", "paid", "processing", "delivered"],
  cancelled: ["created", "awaiting_payment", "cancelled"],
  payment_failed: ["created", "awaiting_payment", "payment_failed"],
};

const FINAL_STATUS_WEIGHTS: [string, number][] = [
  ["created", 0.06],
  ["awaiting_payment", 0.1],
  ["paid", 0.12],
  ["processing", 0.14],
  ["delivered", 0.4],
  ["cancelled", 0.1],
  ["payment_failed", 0.08],
];

/** Продукт з урахуванням weight (один виклик rand, як і pick). */
function pickProduct(rand: () => number, products: readonly MockProduct[]): MockProduct {
  const total = products.reduce((sum, p) => sum + p.weight, 0);
  let r = rand() * total;
  for (const p of products) {
    if ((r -= p.weight) <= 0) return p;
  }
  return products[products.length - 1] as MockProduct;
}

function pickWeighted(rand: () => number): string {
  let r = rand();
  for (const [status, weight] of FINAL_STATUS_WEIGHTS) {
    if ((r -= weight) <= 0) return status;
  }
  return "delivered";
}

export { PAID_STATUS_GROUPS as PAID_GROUPS } from "@/core/types";

export function statusGroup(statusId: string): StatusGroup | undefined {
  return MOCK_STATUSES.find((s) => s.id === statusId)?.group;
}

export type MockProduct = (typeof MOCK_PRODUCTS)[number];

export function generateData(
  projectId: string,
  currency: string,
  products: readonly MockProduct[] = MOCK_PRODUCTS,
): { orders: OrderDetail[]; customers: MockCustomer[] } {
  const rand = mulberry32(hashString(projectId));
  const now = Date.now();
  // Telegram ID і username унікальні — як і в справжньому Telegram.
  const usedIds = new Set<string>();
  const usedNames = new Set<string>();
  const customers: MockCustomer[] = Array.from({ length: CUSTOMERS_COUNT }, () => {
    const [first, firstLatin] = pick(rand, FIRST_NAMES);
    const [last, lastLatin] = pick(rand, LAST_NAMES);
    const style = Math.floor(rand() * 3);
    const digits = String(Math.floor(rand() * 999));
    const base =
      style === 0
        ? `${firstLatin}_${lastLatin}`
        : style === 1
          ? `${firstLatin}${digits}`
          : `${firstLatin}.${lastLatin.charAt(0)}${digits}`;
    let username = base;
    for (let n = 2; usedNames.has(username); n++) username = `${base}${n}`;
    usedNames.add(username);
    let id = "";
    do id = String(100_000_000 + Math.floor(rand() * 6_900_000_000));
    while (usedIds.has(id));
    usedIds.add(id);
    return {
      // Telegram ID — 9–10 цифр.
      id,
      name: `${first} ${last}`,
      username,
      registeredAt: new Date(
        now - Math.floor(rand() * REGISTERED_DAYS_BACK * DAY_MS),
      ).toISOString(),
    };
  });

  const orders: OrderDetail[] = [];
  for (let i = 0; i < ORDERS_COUNT; i++) {
    const product = pickProduct(rand, products).id;
    const status = pickWeighted(rand);
    const client = pick(rand, customers);
    const registeredMs = Date.parse(client.registeredAt);
    let createdMs = now - Math.floor(rand() * DAYS_BACK * DAY_MS);
    // Замовити можна лише після реєстрації.
    if (createdMs < registeredMs)
      createdMs = registeredMs + Math.floor(rand() * (now - registeredMs));
    const customer = { id: client.id, name: client.name, contact: `@${client.username}` };
    const amount = pick(rand, PRICES[product] ?? [10000]);
    const path = STATUS_PATH[status] ?? [status];

    let at = createdMs;
    const history = path.map((s) => {
      const entry = { status: s, at: new Date(at).toISOString() };
      at += Math.floor(rand() * 6 * 60 * 60 * 1000) + 60_000;
      return entry;
    });
    const paidEntry = history.find((h) => h.status === "paid");

    const id = `${projectId}-${String(i + 1).padStart(4, "0")}`;
    const number = String(10000 + i + 1);
    const imageCount = product === "song" ? Math.floor(rand() * 2) : 1 + Math.floor(rand() * 3);
    const files: OrderDetail["files"] = Array.from({ length: imageCount }, (_, n) => ({
      url: `https://picsum.photos/seed/${id}-${n}/600/400`,
      name: `photo-${n + 1}.jpg`,
      type: "image" as const,
    }));

    const raw = {
      order_id: id,
      order_no: number,
      product_code: product,
      state: status,
      price: { value: amount, currency },
      client: {
        tg_id: Number(client.id),
        first_name: client.name.split(" ")[0],
        last_name: client.name.split(" ")[1],
        username: client.username,
        registered_at: client.registeredAt,
      },
      created_at: new Date(createdMs).toISOString(),
      ...(product === "song"
        ? { song: { genre: pick(rand, ["pop", "rock", "jazz"]), mood: "весела" } }
        : {}),
      ...(product === "video"
        ? {
            video: {
              occasion: pick(rand, ["день народження", "весілля", "ювілей"]),
              duration_sec: pick(rand, [30, 60, 90]),
            },
          }
        : {}),
      ...(product === "postcard"
        ? {
            postcard: {
              design: pick(rand, ["квіти", "мінімалізм", "акварель"]),
              text: "Вітаю зі святом!",
              delivery: pick(rand, ["telegram", "email"]),
            },
          }
        : {}),
    };

    orders.push({
      id,
      number,
      product,
      status,
      amount,
      currency,
      customer: { ...customer },
      createdAt: new Date(createdMs).toISOString(),
      ...(paidEntry ? { paidAt: paidEntry.at } : {}),
      raw,
      files,
      history,
    });
  }

  // Нові зверху — так, як і віддає більшість API.
  orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { orders, customers };
}
