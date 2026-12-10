import type { z } from "zod";

import type {
  BroadcastDelivery,
  BroadcastMessage,
  Customer,
  CustomerBalance,
  DateRange,
  Metrics,
  OrderAction,
  OrderDetail,
  OrdersFilterKey,
  OrdersPage,
  OrdersQuery,
  StatusGroup,
} from "./types";

/** fetch з таймаутом (10 с за замовчуванням), який адаптер отримує від ядра. */
export type AdapterFetch = (input: string | URL, init?: RequestInit) => Promise<Response>;

export type AdapterContext<TEnv = unknown> = {
  /** id проєкту з PROJECTS, напр. "shop". */
  projectId: string;
  /** Назва проєкту з PROJECT_<ID>_NAME. */
  name: string;
  /** Змінні PROJECT_<ID>_*, провалідовані envSchema адаптера (лише на сервері). */
  env: TEnv;
  fetch: AdapterFetch;
};

export interface ProjectAdapter<TEnv = unknown> {
  /** Ключ адаптера в реєстрі, напр. "shop". */
  id: string;
  /**
   * Які змінні PROJECT_<ID>_* потрібні адаптеру. Ключі — без префікса:
   * { URL, TOKEN } для PROJECT_SHOP_URL і PROJECT_SHOP_TOKEN.
   */
  envSchema: z.ZodType<TEnv, z.ZodTypeDef, unknown>;

  products: { id: string; label: string }[];
  statuses: { id: string; label: string; group: StatusGroup }[];

  /** Перевірка зʼєднання / авторизації (для сторінки проєктів). */
  ping(ctx: AdapterContext<TEnv>): Promise<void>;

  /** Метрики за період; відсутні в API метрики — `null`. */
  getMetrics(ctx: AdapterContext<TEnv>, range: DateRange): Promise<Metrics>;

  /**
   * Замовлення від нових до старих (за createdAt) — на цьому тримається злиття
   * кількох проєктів в одну таблицю.
   */
  listOrders(ctx: AdapterContext<TEnv>, q: OrdersQuery): Promise<OrdersPage>;

  /**
   * Фільтри, яких API проєкту не вміє і які адаптер не фільтрує сам.
   * Ядро їх не передає, а UI показує, що для цього проєкту фільтр не застосовано.
   */
  unsupportedFilters?: OrdersFilterKey[];
  getOrder(ctx: AdapterContext<TEnv>, id: string): Promise<OrderDetail>;

  /**
   * Опційно: усі клієнти проєкту. Якщо методу немає, ядро збирає клієнтів
   * із замовлень (listOrders) — для великих проєктів краще реалізувати його.
   */
  listCustomers?(ctx: AdapterContext<TEnv>): Promise<Customer[]>;

  /**
   * Опційно: розсилка повідомлення клієнтам (для Telegram Mini App — через бота).
   * `recipients` — id клієнтів (Telegram ID). Без методу розсилка для проєкту недоступна.
   */
  sendBroadcast?(
    ctx: AdapterContext<TEnv>,
    message: BroadcastMessage,
    recipients: string[],
  ): Promise<BroadcastDelivery>;

  /**
   * Опційно: баланс клієнта в генераціях з історією операцій.
   * Без цих методів баланс для проєкту недоступний (у списку клієнтів — «—»).
   */
  getBalance?(ctx: AdapterContext<TEnv>, customerId: string): Promise<CustomerBalance>;
  /**
   * Нарахувати (amount > 0) або списати (amount < 0) з балансу. Баланс не може стати
   * відʼємним — адаптер повертає зрозумілу помилку (AdapterError).
   */
  adjustBalance?(
    ctx: AdapterContext<TEnv>,
    customerId: string,
    change: { amount: number; comment: string; author: string },
  ): Promise<CustomerBalance>;

  /**
   * Опційно: вартість однієї генерації в кредитах (налаштування проєкту).
   * Без цих методів рядок у «Налаштуваннях» для проєкту недоступний.
   */
  getGenerationCost?(ctx: AdapterContext<TEnv>): Promise<number>;
  setGenerationCost?(ctx: AdapterContext<TEnv>, credits: number): Promise<number>;

  /** Опційно: дії над замовленням. */
  actions?: (order: OrderDetail) => OrderAction[];
  runAction?(
    ctx: AdapterContext<TEnv>,
    orderId: string,
    actionId: string,
    input: unknown,
  ): Promise<OrderDetail>;
}

/**
 * Адаптер зі стертим типом env — у такому вигляді він лежить у реєстрі.
 * Ядро завжди передає йому ctx.env, отриманий з його ж envSchema.
 */
export type AnyProjectAdapter = ProjectAdapter<unknown>;

export function defineAdapter<TEnv>(adapter: ProjectAdapter<TEnv>): AnyProjectAdapter {
  return adapter as unknown as AnyProjectAdapter;
}
