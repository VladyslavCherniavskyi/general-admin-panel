import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireAuth } from "@/core/auth-middleware";
import type { CustomerBalance } from "@/core/types";

const id = z.string().min(1).max(200);

/** Баланс клієнта з історією операцій. */
export const getCustomerBalance = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator(z.object({ projectId: id, customerId: id }))
  .handler(async ({ data }): Promise<CustomerBalance> => {
    const { getCustomerBalance: load } = await import("@/core/balance.server");
    return load(data.projectId, data.customerId);
  });

/** Нарахувати (amount > 0) або списати (amount < 0) з балансу. */
export const adjustCustomerBalance = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator(
    z.object({
      projectId: id,
      customerId: id,
      amount: z
        .number()
        .int("Лише цілі числа")
        .refine((n) => n !== 0, "Кількість не може бути нульовою")
        .refine((n) => Math.abs(n) <= 1_000_000, "Завелике число"),
      comment: z.string().trim().max(200).default(""),
    }),
  )
  .handler(async ({ data, context }): Promise<CustomerBalance> => {
    const { adjustCustomerBalance: adjust } = await import("@/core/balance.server");
    // Автор операції визначається на сервері із сесії, а не з браузера.
    const author = context.projectId === null ? context.admin : "Токен проєкту";
    return adjust(data.projectId, data.customerId, {
      amount: data.amount,
      comment: data.comment,
      author,
    });
  });
