// Вартість генерації в кредитах для кожного проєкту. Лише сервер.
// Після входу за токеном видно й змінюється лише свій проєкт (межі сесії).
import type { ProjectConfig } from "./env.server";
import { AdapterError, toSafeMessage } from "./errors";
import { createAdapterContext, withTimeout } from "./http.server";
import { getVisibleProjectsConfig } from "./scope.server";

export type GenerationCost = {
  projectId: string;
  name: string;
  /** null — проєкт цього не підтримує або не відповів (див. error). */
  credits: number | null;
  error: string | null;
};

export async function listGenerationCosts(): Promise<GenerationCost[]> {
  return Promise.all(
    getVisibleProjectsConfig().map(async (p): Promise<GenerationCost> => {
      if (!p.ok) return { projectId: p.id, name: p.name, credits: null, error: p.error };
      const { config } = p;
      const base = { projectId: config.id, name: config.name };
      if (!config.adapter.getGenerationCost) {
        return { ...base, credits: null, error: "Проєкт не підтримує це налаштування" };
      }
      try {
        const credits = await withTimeout(
          config.adapter.getGenerationCost(createAdapterContext(config)),
        );
        return { ...base, credits, error: null };
      } catch (error) {
        return { ...base, credits: null, error: toSafeMessage(error, config.secrets) };
      }
    }),
  );
}

function projectConfig(projectId: string): ProjectConfig {
  const entry = getVisibleProjectsConfig().find((p) => (p.ok ? p.config.id : p.id) === projectId);
  if (!entry) throw new AdapterError(`Проєкт «${projectId}» не знайдено`, { status: 404 });
  if (!entry.ok) throw new AdapterError(`Проєкт «${entry.name}» налаштовано з помилкою`);
  return entry.config;
}

export async function setGenerationCost(projectId: string, credits: number): Promise<number> {
  const config = projectConfig(projectId);
  try {
    if (!config.adapter.setGenerationCost) {
      throw new AdapterError("Проєкт не підтримує це налаштування");
    }
    const saved = await withTimeout(
      config.adapter.setGenerationCost(createAdapterContext(config), credits),
    );
    console.info(`[settings] ${config.id}: вартість генерації = ${saved} кредитів`);
    return saved;
  } catch (error) {
    throw new Error(toSafeMessage(error, config.secrets));
  }
}
