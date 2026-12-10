import { createServerFn } from "@tanstack/react-start";

import { requireAuth } from "@/core/auth-middleware";

/** Хто увійшов: адміністратор або проєкт (за токеном). Без секретів. */
export type Viewer =
  { role: "admin" } | { role: "project"; projectId: string; projectName: string };

export const getViewer = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }): Promise<Viewer> => {
    if (context.projectId === null) return { role: "admin" };
    const { getProjectsConfig } = await import("@/core/env.server");
    const project = getProjectsConfig().find((p) => p.ok && p.config.id === context.projectId);
    return {
      role: "project",
      projectId: context.projectId,
      projectName: project?.ok ? project.config.name : context.projectId,
    };
  });
