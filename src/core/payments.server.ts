// Оплати всіх проєктів. Окремого API платежів в адаптерах немає, тому оплати
// збираються із замовлень: стан оплати визначає група статусу замовлення.
// Лише сервер — адаптери викликаються з ключами з env.
import type { ProjectConfig } from "./env.server";
import { toSafeMessage } from "./errors";
import { createAdapterContext, withTimeout } from "./http.server";
import {
  PAID_STATUS_GROUPS,
  type OrdersPage,
  type Payment,
  type PaymentState,
  type PaymentsResult,
  type StatusGroup,
} from "./types";
import { getVisibleProjectsConfig } from "./scope.server";

const PAGE_SIZE = 100;
/** Скільки замовлень максимум переглядаємо в одному проєкті. */
const MAX_SCANNED_ORDERS = 5000;
const PROJECT_TIMEOUT_MS = 30_000;

function paymentState(group: StatusGroup | undefined): PaymentState | null {
  if (group === undefined) return null;
  if (PAID_STATUS_GROUPS.has(group)) return "succeeded";
  if (group === "pending_payment") return "pending";
  if (group === "failed") return "failed";
  // new / cancelled — оплати не було й не очікується.
  return null;
}

async function paymentsOf(config: ProjectConfig) {
  const ctx = createAdapterContext(config);
  const groups = new Map(config.adapter.statuses.map((s) => [s.id, s.group]));
  const payments: Payment[] = [];
  let cursor: string | null = null;
  let scanned = 0;

  do {
    const page: OrdersPage = await withTimeout(
      config.adapter.listOrders(ctx, { cursor, limit: PAGE_SIZE }),
    );
    for (const o of page.items) {
      const state = paymentState(groups.get(o.status));
      if (!state) continue;
      payments.push({
        projectId: config.id,
        orderId: o.id,
        orderNumber: o.number,
        product: o.product,
        state,
        amount: o.amount,
        currency: o.currency,
        customer: o.customer,
        at: state === "succeeded" && o.paidAt ? o.paidAt : o.createdAt,
      });
    }
    scanned += page.items.length;
    cursor = page.nextCursor;
  } while (cursor !== null && scanned < MAX_SCANNED_ORDERS);

  return { payments, scanned, complete: cursor === null };
}

export async function getPayments(): Promise<PaymentsResult> {
  const all = getVisibleProjectsConfig();
  const result: PaymentsResult = { items: [], unavailable: [], partial: [] };
  for (const p of all) {
    if (!p.ok) result.unavailable.push({ projectId: p.id, name: p.name, error: p.error });
  }
  const configs = all.flatMap((p) => (p.ok ? [p.config] : []));

  const settled = await Promise.allSettled(
    configs.map((config) => withTimeout(paymentsOf(config), PROJECT_TIMEOUT_MS)),
  );

  settled.forEach((r, i) => {
    const config = configs[i] as ProjectConfig;
    if (r.status === "rejected") {
      const error = toSafeMessage(r.reason, config.secrets);
      console.warn(`[payments] "${config.id}" не відповів: ${error}`);
      result.unavailable.push({ projectId: config.id, name: config.name, error });
      return;
    }
    result.items.push(...r.value.payments);
    if (!r.value.complete) {
      result.partial.push({
        projectId: config.id,
        name: config.name,
        scannedOrders: r.value.scanned,
      });
    }
  });

  result.items.sort((a, b) => b.at.localeCompare(a.at));
  return result;
}
