// Спільні типи адмінки. Усі адаптери перетворюють API своїх проєктів саме в ці типи.
// Файл не містить секретів і може імпортуватись і на сервері, і в браузері.

export const STATUS_GROUPS = [
  "new",
  "pending_payment",
  "paid",
  "in_progress",
  "completed",
  "cancelled",
  "failed",
] as const;

export type StatusGroup = (typeof STATUS_GROUPS)[number];

/** Групи статусів, у яких замовлення вважається оплаченим. */
export const PAID_STATUS_GROUPS: ReadonlySet<StatusGroup> = new Set([
  "paid",
  "in_progress",
  "completed",
]);

export type OrderFile = {
  url: string;
  name: string;
  type: "image" | "audio" | "video" | "file";
};

export type OrderSummary = {
  id: string;
  number: string;
  product: string;
  status: string;
  /** Сума в мінімальних одиницях (копійках, центах). */
  amount: number | null;
  currency: string | null;
  customer: { id: string; name?: string; contact?: string };
  /** ISO 8601 */
  createdAt: string;
  paidAt?: string;
};

export type OrderDetail = OrderSummary & {
  /** Оригінальна відповідь API проєкту. */
  raw: unknown;
  files: OrderFile[];
  history?: { status: string; at: string }[];
};

/** Діапазон дат у форматі ISO 8601; `to` — не включно. */
export type DateRange = { from: string; to: string };

/**
 * Метрики проєкту за період. Якщо API проєкту не дає якусь метрику,
 * адаптер повертає `null`, і UI показує «—».
 */
export type Metrics = {
  orders: number | null;
  paidOrders: number | null;
  /** Виручка в мінімальних одиницях валюти `currency`. */
  revenue: number | null;
  currency: string | null;
  newCustomers: number | null;
  byDay:
    { date: string; orders: number; paidOrders: number | null; revenue: number | null }[] | null;
  byStatus: { status: string; count: number }[] | null;
  byProduct: { product: string; count: number; revenue: number | null }[] | null;
};

export type OrdersQuery = {
  /** Непрозорий курсор, формат визначає адаптер. `null` — перша сторінка. */
  cursor: string | null;
  limit: number;
  statusGroups?: StatusGroup[];
  statuses?: string[];
  products?: string[];
  range?: DateRange;
  search?: string;
};

/** Фільтри OrdersQuery, які адаптер може не підтримувати. */
export type OrdersFilterKey = "statusGroups" | "statuses" | "products" | "range" | "search";

export type OrdersPage = { items: OrderSummary[]; nextCursor: string | null };

/** Замовлення в спільній таблиці: з якого проєкту воно. */
export type MergedOrder = OrderSummary & { projectId: string };

/** Сторінка спільної таблиці замовлень з усіх проєктів. */
export type MergedOrdersPage = {
  items: MergedOrder[];
  /** Складений курсор (окремий курсор для кожного проєкту) або `null`, якщо більше немає. */
  nextCursor: string | null;
  /** Проєкти, які не відповіли: їхніх замовлень у цій порції немає. */
  unavailable: { projectId: string; name: string; error: string }[];
  /** Проєкти, API яких не підтримує частину вибраних фільтрів. */
  ignoredFilters: { projectId: string; name: string; filters: OrdersFilterKey[] }[];
};

/** Довідники проєктів для фільтрів таблиці замовлень (без ключів). */
export type OrdersProjectMeta = {
  id: string;
  name: string;
  ok: boolean;
  products: { id: string; label: string }[];
  statuses: { id: string; label: string; group: StatusGroup }[];
};

export type OrderAction = {
  id: string;
  label: string;
  /** Текст підтвердження перед виконанням; якщо немає — дія виконується одразу. */
  confirm?: string;
  /** Поля форми для параметрів дії. */
  fields?: { id: string; label: string; type: "text" | "textarea" | "number" }[];
};

/** Безпечні дані про проєкт для браузера: без ключів, токенів і паролів. */
export type ProjectStatus = {
  id: string;
  name: string;
  adapter: string | null;
  url: string | null;
  state: "online" | "error" | "config_error";
  error: string | null;
  /** ISO 8601 */
  checkedAt: string;
};

/** Метрики одного проєкту для дашборду. Помилка одного проєкту не ламає решту. */
export type ProjectMetricsResult = {
  project: { id: string; name: string; description: string | null; adapter: string | null };
  state: "ok" | "error" | "config_error";
  error: string | null;
  metrics: Metrics | null;
};

/** Дані сторінки дашборду проєкту. */
export type ProjectDashboard = ProjectMetricsResult & {
  products: { id: string; label: string }[];
  statuses: { id: string; label: string; group: StatusGroup }[];
  recentOrders: OrderSummary[] | null;
  recentOrdersError: string | null;
};

/** Клієнт проєкту (лише перегляд). */
export type Customer = {
  /** id клієнта в проєкті (для Telegram Mini App — Telegram ID). */
  id: string;
  name?: string;
  /** Нікнейм у месенджері без «@» (напр. Telegram username). */
  username?: string;
  contact?: string;
  /** Коли клієнт зареєструвався в проєкті, ISO 8601. */
  registeredAt?: string;
  /** Що замовляв: id продукту й кількість замовлень. */
  products: { product: string; count: number }[];
  orders: number;
  paidOrders: number;
  /** Сума оплачених замовлень у мінімальних одиницях `currency`. */
  spent: number | null;
  currency: string | null;
  /** ISO 8601; `null` — ще нічого не замовляв. */
  firstOrderAt: string | null;
  /** ISO 8601; `null` — ще нічого не замовляв. */
  lastOrderAt: string | null;
  /** Баланс клієнта в генераціях; відсутній — адаптер проєкту баланс не підтримує. */
  balance?: number;
};

/** Операція з балансом клієнта (у генераціях): нарахування (amount > 0) або списання (amount < 0). */
export type BalanceOperation = {
  id: string;
  /** ISO 8601 */
  at: string;
  amount: number;
  /** Баланс після операції. */
  balanceAfter: number;
  comment: string;
  /** Хто змінив: логін адміністратора, «Токен проєкту» або «Система». */
  author: string;
};

export type CustomerBalance = {
  balance: number;
  /** Від нових до старих. */
  history: BalanceOperation[];
};

export type ProjectCustomer = Customer & { projectId: string };

export type CustomersResult = {
  items: ProjectCustomer[];
  /** Проєкти, які не відповіли. */
  unavailable: { projectId: string; name: string; error: string }[];
  /** Проєкти, де клієнтів зібрано не з усіх замовлень (досягнуто ліміт). */
  partial: { projectId: string; name: string; scannedOrders: number }[];
};

/**
 * Стан оплати замовлення: успішна (група paid / in_progress / completed),
 * очікує (pending_payment) або неуспішна (failed).
 */
export type PaymentState = "succeeded" | "pending" | "failed";

/** Оплата — похідна від замовлення: окремого API платежів адаптери не мають. */
export type Payment = {
  projectId: string;
  orderId: string;
  orderNumber: string;
  product: string;
  state: PaymentState;
  /** Сума в мінімальних одиницях `currency`. */
  amount: number | null;
  currency: string | null;
  customer: { id: string; name?: string; contact?: string };
  /** Коли оплачено (paidAt), а для неоплачених — коли створено замовлення. ISO 8601. */
  at: string;
};

export type PaymentsResult = {
  /** Від нових до старих. */
  items: Payment[];
  unavailable: { projectId: string; name: string; error: string }[];
  /** Проєкти, де переглянуто не всі замовлення (досягнуто ліміт). */
  partial: { projectId: string; name: string; scannedOrders: number }[];
};

/** Значення фільтра «Що замовляв» для клієнтів без жодного замовлення. */
export const NO_ORDERS = "none";

/** Кому розсилати: порожньо / не задано — без обмеження. */
export type BroadcastAudience = {
  projects?: string[];
  /**
   * Категорії клієнтів (id продуктів — «замовляли цей продукт», або спеціальні
   * категорії з src/core/audience.ts). Достатньо збігу з будь-якою; не задано — усі.
   */
  categories?: string[];
};

/** Повідомлення розсилки (Telegram: текст до 4096 символів і кнопка-посилання). */
export type BroadcastMessage = {
  text: string;
  button?: { text: string; url: string };
};

/** Результат відправки в одному проєкті. */
export type BroadcastDelivery = { sent: number; failed: number };

export type Broadcast = {
  id: string;
  /** ISO 8601 */
  createdAt: string;
  message: BroadcastMessage;
  audience: BroadcastAudience;
  recipients: number;
  sent: number;
  failed: number;
  projects: {
    projectId: string;
    name: string;
    recipients: number;
    sent: number;
    failed: number;
    /** Помилка, через яку проєкт не отримав розсилку зовсім. */
    error: string | null;
  }[];
};

/** Значення, яке гарантовано переживає передачу сервер → браузер. */
export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

/** OrderDetail для браузера: `raw` перетворено на JSON. */
export type OrderDetailView = Omit<OrderDetail, "raw"> & { raw: JsonValue };

/** Замовлення для панелі деталей: разом із довідниками його проєкту й доступними діями. */
export type OrderDetailResult = {
  project: { id: string; name: string; adapter: string };
  products: { id: string; label: string }[];
  statuses: { id: string; label: string; group: StatusGroup }[];
  order: OrderDetailView;
  actions: OrderAction[];
};
