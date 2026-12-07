import { createServerFn } from "@tanstack/react-start";

import { requireAuth } from "@/core/auth-middleware";
import type { PaymentsResult } from "@/core/types";

/** Оплати всіх проєктів (зібрані із замовлень). Лише перегляд. */
export const getPayments = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async (): Promise<PaymentsResult> => {
    const { getPayments: load } = await import("@/core/payments.server");
    return load();
  });
