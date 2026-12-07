import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { getSession, SESSION_COOKIE } from "./core/auth.server";
import { validateEnvOnStartup } from "./core/env.server";

// Помилки конфігурації (ADMIN_*, PROJECTS, PROJECT_*) видно в логах одразу при старті.
// Значення змінних не логуються.
validateEnvOnStartup();

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

const HOP_BY_HOP = ["host", "connection", "content-length", "transfer-encoding", "keep-alive"];

// Усі запити /api/* з браузера йдуть на цей сервер і проксуються на бекенд,
// тож адреса бекенду не потрапляє в клієнтський бандл і немає проблем з CORS.
async function proxyToBackend(request: Request, url: URL): Promise<Response> {
  const base = process.env["BACKEND_API_URL"];
  if (!base) return new Response("BACKEND_API_URL is not set", { status: 500 });

  const headers = new Headers(request.headers);
  for (const h of HOP_BY_HOP) headers.delete(h);
  // Cookie сесії адмінки бекенду не передаємо.
  const cookie = headers.get("cookie");
  if (cookie) {
    const rest = cookie
      .split(";")
      .filter((part) => part.split("=")[0]?.trim() !== SESSION_COOKIE)
      .join(";")
      .trim();
    if (rest) headers.set("cookie", rest);
    else headers.delete("cookie");
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  try {
    const upstream = await fetch(new URL(url.pathname + url.search, base), {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : null,
      redirect: "manual",
    });
    const resHeaders = new Headers(upstream.headers);
    resHeaders.delete("content-encoding");
    resHeaders.delete("content-length");
    return new Response(upstream.body, { status: upstream.status, headers: resHeaders });
  } catch (error) {
    console.error("[api-proxy]", error);
    return new Response("Backend is unavailable", { status: 502 });
  }
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return new Response("ok", { status: 200 });
    }
    if (url.pathname.startsWith("/api/")) {
      // Без входу доступні лише /login і /health — проксі теж лише з сесією.
      if (!getSession(request)) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { "content-type": "application/json" },
        });
      }
      return proxyToBackend(request, url);
    }

    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
