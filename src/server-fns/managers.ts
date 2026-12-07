import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireAuth } from "@/core/auth-middleware";
import { MANAGER_SECTIONS, type Manager } from "@/core/managers";

const sectionIds = MANAGER_SECTIONS.map((s) => s.id) as [string, ...string[]];

const addInput = z.object({
  name: z.string().trim().min(1, "Введіть імʼя").max(100),
  login: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9._-]{3,32}$/, "Логін: 3–32 символи, латиниця, цифри, . _ -"),
  sections: z
    .array(z.enum(sectionIds))
    .min(1, "Виберіть хоча б один розділ")
    .max(MANAGER_SECTIONS.length),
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
    return add(data as Parameters<typeof add>[0]);
  });

export const removeManager = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator(z.object({ id: z.string().min(1).max(100) }))
  .handler(async ({ data }): Promise<void> => {
    const { removeManager: remove } = await import("@/core/managers.server");
    remove(data.id);
  });
