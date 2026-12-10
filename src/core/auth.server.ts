// Вхід адміністратора і підписана сесія в httpOnly cookie. Лише сервер.
import { createHash, createHmac, scrypt, timingSafeEqual } from "node:crypto";

import { getAdminEnv, getProjectsConfig } from "./env.server";

export const SESSION_COOKIE = "admin_session";
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

const SCRYPT_KEYLEN = 64;

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, SCRYPT_KEYLEN, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

function safeEqual(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Перевіряє пароль проти рядка scrypt:<salt hex>:<hash hex>. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, hashHex] = stored.split(":");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const actual = await scryptAsync(password, Buffer.from(saltHex, "hex"));
  return safeEqual(actual, Buffer.from(hashHex, "hex"));
}

export type LoginResult =
  { ok: true; login: string } | { ok: false; reason: "invalid" | "not_configured" };

export async function checkCredentials(login: string, password: string): Promise<LoginResult> {
  const admin = getAdminEnv();
  if (!admin.ok) return { ok: false, reason: "not_configured" };

  // Пароль перевіряємо завжди, щоб час відповіді не видавав, чи правильний логін.
  const passwordOk = await verifyPassword(password, admin.env.ADMIN_PASSWORD_HASH);
  const loginOk = safeEqual(
    createHmac("sha256", "login").update(login).digest(),
    createHmac("sha256", "login").update(admin.env.ADMIN_LOGIN).digest(),
  );
  return passwordOk && loginOk
    ? { ok: true, login: admin.env.ADMIN_LOGIN }
    : { ok: false, reason: "invalid" };
}

// ---------- Вхід за токеном проєкту ----------

/** "sha256:<hex>" — так токен зберігається в PROJECT_<ID>_ACCESS_TOKEN_HASH. */
export function hashProjectToken(token: string): string {
  return `sha256:${createHash("sha256").update(token).digest("hex")}`;
}

/** Відбиток хешу в сесії: якщо токен перевипустили, старі сесії стають недійсними. */
function tokenFingerprint(hash: string): string {
  return createHash("sha256").update(hash).digest("base64url").slice(0, 16);
}

/** Проєкт, якому належить токен, або null. Порівнюємо всі проєкти за сталий час. */
export function checkProjectToken(token: string): { projectId: string } | null {
  const actual = Buffer.from(hashProjectToken(token.trim()));
  let found: string | null = null;
  for (const p of getProjectsConfig()) {
    if (!p.ok || !p.config.accessTokenHash) continue;
    if (safeEqual(actual, Buffer.from(p.config.accessTokenHash))) found = p.config.id;
  }
  return found ? { projectId: found } : null;
}

// ---------- Сесія: base64url(JSON{sub,exp,project?,tf?}).base64url(HMAC-SHA256) ----------

/**
 * sub — логін адміністратора або "project:<id>".
 * project — id проєкту для входу за токеном (тоді доступ лише до нього).
 * tf — відбиток хешу токена проєкту.
 */
export type SessionPayload = { sub: string; exp: number; project?: string; tf?: string };

function sign(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

function projectTokenHash(projectId: string): string | null {
  const p = getProjectsConfig().find((c) => c.ok && c.config.id === projectId);
  return p?.ok ? p.config.accessTokenHash : null;
}

/** Сесія адміністратора (login) або проєкту ({ project }). */
export function createSessionToken(who: string | { project: string }): string | null {
  const admin = getAdminEnv();
  if (!admin.ok) return null;
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  let payload: SessionPayload;
  if (typeof who === "string") {
    payload = { sub: who, exp };
  } else {
    const hash = projectTokenHash(who.project);
    if (!hash) return null;
    payload = {
      sub: `project:${who.project}`,
      exp,
      project: who.project,
      tf: tokenFingerprint(hash),
    };
  }
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${data}.${sign(data, admin.env.SESSION_SECRET)}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const admin = getAdminEnv();
  if (!admin.ok) return null;

  const [data, signature] = token.split(".");
  if (!data || !signature) return null;
  const expected = Buffer.from(sign(data, admin.env.SESSION_SECRET));
  if (!safeEqual(Buffer.from(signature), expected)) return null;

  try {
    const json = Buffer.from(data, "base64url").toString();
    const payload = JSON.parse(json) as Partial<SessionPayload>;
    if (typeof payload.sub !== "string" || typeof payload.exp !== "number") return null;
    if (payload.exp * 1000 < Date.now()) return null;

    if (payload.project !== undefined) {
      // Сесія проєкту: проєкт і його токен мають бути ті самі, що під час входу.
      if (typeof payload.project !== "string" || typeof payload.tf !== "string") return null;
      const hash = projectTokenHash(payload.project);
      if (!hash || tokenFingerprint(hash) !== payload.tf) return null;
      return { sub: payload.sub, exp: payload.exp, project: payload.project, tf: payload.tf };
    }

    // Якщо ADMIN_LOGIN змінили — старі сесії недійсні.
    if (payload.sub !== admin.env.ADMIN_LOGIN) return null;
    return { sub: payload.sub, exp: payload.exp };
  } catch {
    return null;
  }
}

// ---------- Cookie ----------

export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return undefined;
}

export function getSession(request: Request): SessionPayload | null {
  return verifySessionToken(readCookie(request, SESSION_COOKIE));
}

function isHttps(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  return forwarded === "https" || new URL(request.url).protocol === "https:";
}

export function sessionCookieHeader(request: Request, token: string | null): string {
  const attrs = [
    `${SESSION_COOKIE}=${token ?? ""}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${token ? SESSION_TTL_SECONDS : 0}`,
  ];
  if (isHttps(request)) attrs.push("Secure");
  return attrs.join("; ");
}

/** Лише локальний шлях, щоб ?redirect= не можна було використати для переходу на чужий сайт. */
export function safeRedirectPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return "/";
  }
  return value;
}
