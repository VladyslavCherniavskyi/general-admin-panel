import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireAdmin } from "@/core/auth-middleware";
import type { ProjectDashboard, ProjectMetricsResult } from "@/core/types";

const MAX_RANGE_MS = 400 * 24 * 60 * 60 * 1000;

const rangeSchema = z
  .object({ from: z.string().datetime(), to: z.string().datetime() })
  .refine(({ from, to }) => Date.parse(from) < Date.parse(to), "from має бути раніше за to")
  .refine(
    ({ from, to }) => Date.parse(to) - Date.parse(from) <= MAX_RANGE_MS,
    "Період не може бути довшим за 400 днів",
  );

/** Метрики всіх проєктів за період (для загального дашборду). */
export const getDashboard = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .inputValidator(rangeSchema)
  .handler(async ({ data }): Promise<ProjectMetricsResult[]> => {
    const { getDashboard: load } = await import("@/core/dashboard.server");
    return load(data);
  });

/** Дашборд одного проєкту; `null`, якщо такого проєкту немає в env. */
export const getProjectDashboard = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .inputValidator(z.object({ projectId: z.string().min(1).max(100), range: rangeSchema }))
  .handler(async ({ data }): Promise<ProjectDashboard | null> => {
    const { getProjectDashboard: load } = await import("@/core/dashboard.server");
    return load(data.projectId, data.range);
  });
