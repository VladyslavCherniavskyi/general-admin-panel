// Розсилки клієнтам проєктів. Лише сервер — адаптери викликаються з ключами з env.
// Історія розсилок поки зберігається в памʼяті процесу й зникає після перезапуску.
import { randomUUID } from "node:crypto";

import { getCustomers } from "./customers.server";
import { toSafeMessage } from "./errors";
import { createAdapterContext, withTimeout } from "./http.server";
import { matchesAudience } from "./audience";
import type { Broadcast, BroadcastAudience, BroadcastMessage } from "./types";
import { getVisibleProjectsConfig } from "./scope.server";

/** Час на відправку в одному проєкті. */
const SEND_TIMEOUT_MS = 120_000;
const HISTORY_LIMIT = 200;

// globalThis — щоб історія не губилась при гарячому перезавантаженні модулів у dev.
const store = globalThis as unknown as { __broadcasts?: Broadcast[] };
const history = (store.__broadcasts ??= []);

export function listBroadcasts(): Broadcast[] {
  return history.map((b) => structuredClone(b));
}

export async function sendBroadcast(
  message: BroadcastMessage,
  audience: BroadcastAudience,
): Promise<Broadcast> {
  const customers = await getCustomers(audience.projects);
  const recipients = new Map<string, string[]>();
  for (const c of customers.items) {
    if (!matchesAudience(c, audience)) continue;
    recipients.set(c.projectId, [...(recipients.get(c.projectId) ?? []), c.id]);
  }

  const configs = getVisibleProjectsConfig().flatMap((p) => (p.ok ? [p.config] : []));
  const broadcast: Broadcast = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    message,
    audience,
    recipients: 0,
    sent: 0,
    failed: 0,
    projects: [],
  };

  // Проєкти, що не відповіли при зборі клієнтів, теж показуємо в результаті.
  for (const u of customers.unavailable) {
    broadcast.projects.push({
      projectId: u.projectId,
      name: u.name,
      recipients: 0,
      sent: 0,
      failed: 0,
      error: u.error,
    });
  }

  await Promise.all(
    configs
      .filter((config) => recipients.has(config.id))
      .map(async (config) => {
        const ids = recipients.get(config.id) ?? [];
        const entry = {
          projectId: config.id,
          name: config.name,
          recipients: ids.length,
          sent: 0,
          failed: 0,
          error: null as string | null,
        };
        broadcast.projects.push(entry);
        if (!config.adapter.sendBroadcast) {
          entry.failed = ids.length;
          entry.error = "Проєкт не підтримує розсилку";
          return;
        }
        try {
          const result = await withTimeout(
            config.adapter.sendBroadcast(createAdapterContext(config), message, ids),
            SEND_TIMEOUT_MS,
          );
          entry.sent = result.sent;
          entry.failed = result.failed;
        } catch (error) {
          entry.failed = ids.length;
          entry.error = toSafeMessage(error, config.secrets);
          console.warn(`[broadcast] "${config.id}": ${entry.error}`);
        }
      }),
  );

  for (const p of broadcast.projects) {
    broadcast.recipients += p.recipients;
    broadcast.sent += p.sent;
    broadcast.failed += p.failed;
  }
  history.unshift(broadcast);
  history.length = Math.min(history.length, HISTORY_LIMIT);
  return structuredClone(broadcast);
}
