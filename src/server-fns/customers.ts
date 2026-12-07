import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireAuth } from "@/core/auth-middleware";
import type { CustomersResult } from "@/core/types";

/** Клієнти всіх (або вибраних) проєктів. Лише перегляд. */
export const getCustomers = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator(z.object({ projects: z.array(z.string().min(1).max(100)).max(50).optional() }))
  .handler(async ({ data }): Promise<CustomersResult> => {
    const { getCustomers: load } = await import("@/core/customers.server");
    return load(data.projects);
  });
