import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { PROJECT_HOME, isProjectPage } from "./lib/access";
import { renderErrorPage } from "./lib/error-page";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Без сесії доступні лише /login (сторінка і POST форми) та /health
// (обробляється раніше, у src/server.ts). Решта сторінок — редірект на /login,
// server functions — 401.
const PUBLIC_PATHS = new Set(["/login"]);

const authMiddleware = createMiddleware().server(
  async ({ request, pathname, handlerType, next }) => {
    if (handlerType === "router" && PUBLIC_PATHS.has(pathname.replace(/\/+$/, "") || "/")) {
      return next();
    }

    const { getSession } = await import("./core/auth.server");
    const session = getSession(request);
    if (session) {
      // Після входу за токеном проєкту — лише сторінки проєкту; решта веде на замовлення.
      if (session.project && handlerType === "router" && request.method === "GET") {
        if (!isProjectPage(pathname)) {
          return new Response(null, { status: 302, headers: { location: PROJECT_HOME } });
        }
      }
      return next();
    }

    if (handlerType === "serverFn" || request.method !== "GET") {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      });
    }
    const url = new URL(request.url);
    const back = url.pathname + url.search;
    const target = back === "/" ? "/login" : `/login?redirect=${encodeURIComponent(back)}`;
    return new Response(null, { status: 302, headers: { location: target } });
  },
);

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests. Також перевіряємо POST-форми (/login, /logout).
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn" || ctx.request.method === "POST",
});

export const startInstance = createStart(() => ({
  requestMiddleware: [errorMiddleware, csrfMiddleware, authMiddleware],
}));
