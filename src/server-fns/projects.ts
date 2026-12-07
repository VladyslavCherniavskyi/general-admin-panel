import { createServerFn } from "@tanstack/react-start";

import { requireAuth } from "@/core/auth-middleware";
import type { ProjectStatus } from "@/core/types";

/** Статус зʼєднання всіх проєктів з env. Віддає лише безпечні поля, без ключів. */
export const getProjectStatuses = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async (): Promise<ProjectStatus[]> => {
    const { getProjectStatuses: load } = await import("@/core/projects.server");
    return load();
  });
