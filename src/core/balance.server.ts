// Баланс клієнтів. Лише сервер — адаптери викликаються з ключами з env.
// Доступ обмежено межами сесії: після входу за токеном — лише клієнти свого проєкту.
import type { ProjectConfig } from "./env.server";
import { AdapterError, toSafeMessage } from "./errors";
import { createAdapterContext, withTimeout } from "./http.server";
import { getVisibleProjectsConfig } from "./scope.server";
import type { CustomerBalance } from "./types";

function projectConfig(projectId: string): ProjectConfig {
  const entry = getVisibleProjectsConfig().find((p) => (p.ok ? p.config.id : p.id) === projectId);
  if (!entry) throw new AdapterError(`Проєкт «${projectId}» не знайдено`, { status: 404 });
  if (!entry.ok) {
    throw new AdapterError(`Проєкт «${entry.name}» налаштовано з помилкою: ${entry.error}`);
  }
  return entry.config;
}

/** Помилки адаптера → безпечний для браузера текст (без секретів). */
async function safely<T>(config: ProjectConfig, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const message = toSafeMessage(error, config.secrets);
    if (!(error instanceof AdapterError)) console.warn(`[balance] ${config.id}: ${message}`);
    throw new Error(message);
  }
}

export async function getCustomerBalance(
  projectId: string,
  customerId: string,
): Promise<CustomerBalance> {
  const config = projectConfig(projectId);
  return safely(config, async () => {
    if (!config.adapter.getBalance) throw new AdapterError("Проєкт не підтримує баланс");
    return withTimeout(config.adapter.getBalance(createAdapterContext(config), customerId));
  });
}

export async function adjustCustomerBalance(
  projectId: string,
  customerId: string,
  change: { amount: number; comment: string; author: string },
): Promise<CustomerBalance> {
  const config = projectConfig(projectId);
  return safely(config, async () => {
    if (!config.adapter.adjustBalance) throw new AdapterError("Проєкт не підтримує баланс");
    const result = await withTimeout(
      config.adapter.adjustBalance(createAdapterContext(config), customerId, change),
    );
    // Лог без персональних даних: хто, скільки, кому (id).
    console.info(
      `[balance] ${config.id}: ${change.amount > 0 ? "+" : ""}${change.amount} клієнту ${customerId} (${change.author})`,
    );
    return result;
  });
}
