import type { AdapterContext, AdapterFetch } from "./adapter";
import type { ProjectConfig } from "./env.server";

export const PROJECT_REQUEST_TIMEOUT_MS = 10_000;

function fetchWithTimeout(timeoutMs: number): AdapterFetch {
  return (input, init) => {
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    return fetch(input, { ...init, signal });
  };
}

export function createAdapterContext(config: ProjectConfig): AdapterContext {
  return {
    projectId: config.id,
    name: config.name,
    env: config.env,
    fetch: fetchWithTimeout(PROJECT_REQUEST_TIMEOUT_MS),
  };
}

/** Обмежує будь-який виклик адаптера таймаутом (на випадок, якщо адаптер не використовує ctx.fetch). */
export function withTimeout<T>(promise: Promise<T>, ms = PROJECT_REQUEST_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error("timeout");
      error.name = "TimeoutError";
      reject(error);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
