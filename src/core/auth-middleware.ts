import { createMiddleware } from "@tanstack/react-start";

/**
 * Другий рівень захисту для server functions з даними: навіть якщо глобальний
 * request-middleware у src/start.ts колись змінять, без сесії функція не виконається.
 * Серверні модулі імпортуються динамічно, щоб не потрапити в клієнтський бандл.
 */
export const requireAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const [{ getRequest }, { getSession }] = await Promise.all([
    import("@tanstack/react-start/server"),
    import("./auth.server"),
  ]);
  const session = getSession(getRequest());
  if (!session) throw new Error("Unauthorized");
  return next({ context: { admin: session.sub } });
});
