import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireAuth } from "@/core/auth-middleware";
import type { GenerationCost } from "@/core/generation-cost.server";

export const getGenerationCosts = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async (): Promise<GenerationCost[]> => {
    const { listGenerationCosts } = await import("@/core/generation-cost.server");
    return listGenerationCosts();
  });

export const updateGenerationCost = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator(
    z.object({
      projectId: z.string().min(1).max(100),
      credits: z.number().int("Лише ціле число").min(0, "Не менше 0").max(100_000, "Завелике"),
    }),
  )
  .handler(async ({ data }): Promise<number> => {
    const { setGenerationCost } = await import("@/core/generation-cost.server");
    return setGenerationCost(data.projectId, data.credits);
  });
