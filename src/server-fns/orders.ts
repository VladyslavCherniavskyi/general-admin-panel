import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireAuth } from "@/core/auth-middleware";
import { STATUS_GROUPS, type MergedOrdersPage, type OrdersProjectMeta } from "@/core/types";

const ids = z.array(z.string().min(1).max(100)).max(50).optional();

const ordersInput = z.object({
  projects: ids,
  statusGroups: z.array(z.enum(STATUS_GROUPS)).max(STATUS_GROUPS.length).optional(),
  statuses: ids,
  products: ids,
  range: z.object({ from: z.string().datetime(), to: z.string().datetime() }).optional(),
  search: z.string().max(200).optional(),
  cursor: z.string().max(8000).nullable(),
  limit: z.number().int().min(1).max(100),
});

/** Порція спільної таблиці замовлень з усіх (або вибраних) проєктів. */
export const listOrders = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator(ordersInput)
  .handler(async ({ data }): Promise<MergedOrdersPage> => {
    const { listMergedOrders } = await import("@/core/orders.server");
    const { projects, statusGroups, statuses, products, range, search, ...rest } = data;
    return listMergedOrders({
      ...rest,
      ...(projects ? { projects } : {}),
      ...(statusGroups ? { statusGroups } : {}),
      ...(statuses ? { statuses } : {}),
      ...(products ? { products } : {}),
      ...(range ? { range } : {}),
      ...(search ? { search } : {}),
    });
  });

/** Продукти й статуси проєктів для фільтрів. */
export const getOrdersMeta = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async (): Promise<OrdersProjectMeta[]> => {
    const { getOrdersMeta: load } = await import("@/core/orders.server");
    return load();
  });
