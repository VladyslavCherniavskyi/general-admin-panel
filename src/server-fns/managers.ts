import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireAuth } from "@/core/auth-middleware";
import type { Manager } from "@/core/managers";

const addInput = z.object({
  name: z.string().trim().min(1, "Введіть імʼя").max(100),
  login: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9._-]{3,32}$/, "Логін: 3–32 символи, латиниця, цифри, . _ -"),
  projectId: z.string().min(1, "Виберіть проєкт").max(100),
});

export const getManagers = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async (): Promise<Manager[]> => {
    const { listManagers } = await import("@/core/managers.server");
    return listManagers();
  });

export const addManager = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator(addInput)
  .handler(async ({ data }) => {
    const { addManager: add } = await import("@/core/managers.server");
    return add(data);
  });

export const removeManager = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator(z.object({ id: z.string().min(1).max(100) }))
  .handler(async ({ data }): Promise<void> => {
    const { removeManager: remove } = await import("@/core/managers.server");
    remove(data.id);
  });
