import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireAdmin } from "@/core/auth-middleware";
import type { Broadcast } from "@/core/types";

const ids = z.array(z.string().min(1).max(100)).max(50).optional();

const sendInput = z.object({
  message: z.object({
    // Ліміт Telegram на текст повідомлення.
    text: z.string().trim().min(1, "Введіть текст").max(4096),
    button: z
      .object({
        text: z.string().trim().min(1).max(64),
        url: z
          .string()
          .trim()
          .url()
          .refine((u) => /^https?:\/\//i.test(u), "Посилання має починатися з http(s)://"),
      })
      .optional(),
  }),
  audience: z.object({ projects: ids, categories: ids }),
});

/** Історія розсилок (від нових до старих). */
export const getBroadcasts = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async (): Promise<Broadcast[]> => {
    const { listBroadcasts } = await import("@/core/broadcasts.server");
    return listBroadcasts();
  });

/** Надіслати повідомлення вибраним клієнтам. */
export const sendBroadcast = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator(sendInput)
  .handler(async ({ data }): Promise<Broadcast> => {
    const { sendBroadcast: send } = await import("@/core/broadcasts.server");
    const { projects, categories } = data.audience;
    return send(
      data.message.button
        ? { text: data.message.text, button: data.message.button }
        : { text: data.message.text },
      { ...(projects?.length ? { projects } : {}), ...(categories?.length ? { categories } : {}) },
    );
  });
