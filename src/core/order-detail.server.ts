// Деталі одного замовлення й дії над ним. Лише сервер — адаптери викликаються з ключами з env.
import type { ProjectConfig } from "./env.server";
import { AdapterError, toSafeMessage } from "./errors";
import { createAdapterContext, withTimeout } from "./http.server";
import type { JsonValue, OrderDetail, OrderDetailResult } from "./types";
import { getVisibleProjectsConfig } from "./scope.server";

function projectConfig(projectId: string): ProjectConfig {
  const entry = getVisibleProjectsConfig().find((p) => (p.ok ? p.config.id : p.id) === projectId);
  // Тексти цих помилок не містять секретів.
  if (!entry) throw new AdapterError(`Проєкт «${projectId}» не знайдено`, { status: 404 });
  if (!entry.ok)
    throw new AdapterError(`Проєкт «${entry.name}» налаштовано з помилкою: ${entry.error}`);
  return entry.config;
}

function toResult(config: ProjectConfig, order: OrderDetail): OrderDetailResult {
  return {
    project: { id: config.id, name: config.name, adapter: config.adapter.id },
    products: config.adapter.products,
    statuses: config.adapter.statuses,
    // raw — довільна відповідь API: через JSON прибираємо те, що не передається в браузер.
    order: { ...order, raw: JSON.parse(JSON.stringify(order.raw ?? null)) as JsonValue },
    actions: config.adapter.actions?.(order) ?? [],
  };
}

/** Помилки адаптера → безпечний для браузера текст (без секретів). */
async function safely<T>(config: ProjectConfig, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const message = toSafeMessage(error, config.secrets);
    if (!(error instanceof AdapterError)) console.warn(`[order] ${config.id}: ${message}`);
    throw new Error(message);
  }
}

export async function getOrderDetail(projectId: string, orderId: string) {
  const config = projectConfig(projectId);
  return safely(config, async () => {
    const order = await withTimeout(config.adapter.getOrder(createAdapterContext(config), orderId));
    return toResult(config, order);
  });
}

export async function runOrderAction(
  projectId: string,
  orderId: string,
  actionId: string,
  input: Record<string, string | number>,
) {
  const config = projectConfig(projectId);
  return safely(config, async () => {
    const ctx = createAdapterContext(config);
    if (!config.adapter.runAction)
      throw new AdapterError("Проєкт не підтримує дії над замовленнями");

    // Дію можна виконати лише якщо адаптер оголошує її для поточного стану замовлення.
    const current = await withTimeout(config.adapter.getOrder(ctx, orderId));
    const action = config.adapter.actions?.(current).find((a) => a.id === actionId);
    if (!action) throw new AdapterError("Ця дія зараз недоступна для замовлення — оновіть панель");

    // Передаємо лише оголошені поля потрібного типу.
    const clean: Record<string, string | number> = {};
    for (const field of action.fields ?? []) {
      const value = input[field.id];
      if (value === undefined || value === "") continue;
      if (field.type === "number") {
        const n = typeof value === "number" ? value : Number(value);
        if (!Number.isFinite(n)) throw new AdapterError(`Поле «${field.label}» має бути числом`);
        clean[field.id] = n;
      } else {
        clean[field.id] = String(value);
      }
    }

    const order = await withTimeout(config.adapter.runAction(ctx, orderId, actionId, clean));
    return toResult(config, order);
  });
}
