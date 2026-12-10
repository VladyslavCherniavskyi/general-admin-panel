import { createMiddleware } from "@tanstack/react-start";

/**
 * Другий рівень захисту для server functions з даними: навіть якщо глобальний
 * request-middleware у src/start.ts колись змінять, без сесії функція не виконається.
 *
 * Функція виконується в межах доступу сесії (src/core/scope.server.ts): після входу за
 * токеном проєкту весь код нижче бачить лише цей проєкт.
 * Серверні модулі імпортуються динамічно, щоб не потрапити в клієнтський бандл.
 */
export const requireAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const [{ getRequest }, { getSession }, { runInScope }] = await Promise.all([
    import("@tanstack/react-start/server"),
    import("./auth.server"),
    import("./scope.server"),
  ]);
  const session = getSession(getRequest());
  if (!session) throw new Error("Unauthorized");
  const projectId = session.project ?? null;
  return runInScope({ projectId }, () => next({ context: { admin: session.sub, projectId } }));
});

/** Лише для адміністратора: після входу за токеном проєкту — заборонено. */
export const requireAdmin = createMiddleware({ type: "function" })
  .middleware([requireAuth])
  .server(async ({ next, context }) => {
    if (context.projectId !== null) throw new Error("Forbidden");
    return next();
  });
