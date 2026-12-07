import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireAuth } from "@/core/auth-middleware";
import type { OrderDetailResult } from "@/core/types";

const id = z.string().min(1).max(200);

/** Повне замовлення для панелі деталей. */
export const getOrderDetail = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator(z.object({ projectId: id, orderId: id }))
  .handler(async ({ data }): Promise<OrderDetailResult> => {
    const { getOrderDetail: load } = await import("@/core/order-detail.server");
    return load(data.projectId, data.orderId);
  });

/** Виконати дію, яку адаптер оголошує для замовлення. */
export const runOrderAction = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator(
    z.object({
      projectId: id,
      orderId: id,
      actionId: id,
      input: z.record(z.string().max(100), z.union([z.string().max(5000), z.number()])),
    }),
  )
  .handler(async ({ data }): Promise<OrderDetailResult> => {
    const { runOrderAction: run } = await import("@/core/order-detail.server");
    return run(data.projectId, data.orderId, data.actionId, data.input);
  });
