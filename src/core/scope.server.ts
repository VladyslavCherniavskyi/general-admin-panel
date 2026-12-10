// Межі доступу поточного запиту. Лише сервер.
// Адміністратор бачить усі проєкти; вхід за токеном проєкту — лише свій проєкт.
// Контекст ставить requireAuth (src/core/auth-middleware.ts) на кожну server function,
// тож будь-який код нижче бачить лише дозволені проєкти без передачі параметрів.
import { AsyncLocalStorage } from "node:async_hooks";

import { getProjectsConfig, type ProjectConfigResult } from "./env.server";

export type AccessScope = { projectId: string | null };

const storage = new AsyncLocalStorage<AccessScope>();

export function runInScope<T>(scope: AccessScope, fn: () => T): T {
  return storage.run(scope, fn);
}

/** Межі поточного запиту; поза requireAuth — жодного проєкту (fail-closed). */
export function currentScope(): AccessScope | undefined {
  return storage.getStore();
}

const projectIdOf = (p: ProjectConfigResult) => (p.ok ? p.config.id : p.id);

/** Проєкти, доступні поточному запиту. Використовуйте замість getProjectsConfig() для даних. */
export function getVisibleProjectsConfig(): ProjectConfigResult[] {
  const scope = currentScope();
  if (!scope) return [];
  const all = getProjectsConfig();
  return scope.projectId === null ? all : all.filter((p) => projectIdOf(p) === scope.projectId);
}
