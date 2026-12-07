// Вхід адміністратора і підписана сесія в httpOnly cookie. Лише сервер.
import { createHmac, scrypt, timingSafeEqual } from "node:crypto";

import { getAdminEnv } from "./env.server";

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

// ---------- Сесія: base64url(JSON{sub,exp}).base64url(HMAC-SHA256) ----------

type SessionPayload = { sub: string; exp: number };

function sign(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

export function createSessionToken(login: string): string | null {
  const admin = getAdminEnv();
  if (!admin.ok) return null;
  const payload: SessionPayload = {
    sub: login,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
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
