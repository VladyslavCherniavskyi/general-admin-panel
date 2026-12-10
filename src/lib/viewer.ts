import { useLoaderData } from "@tanstack/react-router";

import type { Viewer } from "@/server-fns/viewer";

/** Хто увійшов; null — на сторінці входу. Дані з loader кореневого маршруту. */
export function useViewer(): Viewer | null {
  return useLoaderData({ from: "__root__" }).viewer;
}
