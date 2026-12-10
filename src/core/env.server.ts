// Читання й валідація env. Лише сервер: файл *.server.ts не потрапляє в клієнтський бандл.
// Значення змінних ніколи не логуються і не потрапляють у тексти помилок.
import { z } from "zod";

import { adapters } from "@/adapters";

import type { AnyProjectAdapter } from "./adapter";

// ---------- Адміністратор і сесія ----------

const adminEnvSchema = z.object({
  ADMIN_LOGIN: z.string().min(1, "не задано"),
  ADMIN_PASSWORD_HASH: z
    .string()
    .regex(
      /^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/,
      "очікується формат scrypt:<salt>:<hash> (згенеруйте: node scripts/hash-password.mjs <пароль>)",
    ),
  SESSION_SECRET: z.string().min(32, "має містити щонайменше 32 символи"),
});

export type AdminEnv = z.infer<typeof adminEnvSchema>;

export type AdminEnvResult = { ok: true; env: AdminEnv } | { ok: false; error: string };

function formatIssues(error: z.ZodError, prefix = ""): string {
  return error.issues
    .map((issue) => {
      const key = issue.path.length ? `${prefix}${issue.path.join(".")}` : prefix || "env";
      const message =
        issue.code === "invalid_type" && issue.received === "undefined"
          ? "не задано"
          : issue.message;
      return `${key}: ${message}`;
    })
    .join("; ");
}

export function getAdminEnv(): AdminEnvResult {
  const parsed = adminEnvSchema.safeParse({
    ADMIN_LOGIN: process.env["ADMIN_LOGIN"],
    ADMIN_PASSWORD_HASH: process.env["ADMIN_PASSWORD_HASH"],
    SESSION_SECRET: process.env["SESSION_SECRET"],
  });
  return parsed.success
    ? { ok: true, env: parsed.data }
    : { ok: false, error: formatIssues(parsed.error) };
}

// ---------- Проєкти ----------

const projectBaseSchema = z.object({
  NAME: z.string().min(1, "не задано"),
  ADAPTER: z.string().min(1, "не задано"),
  URL: z.string().url("некоректний URL").optional(),
  /** Короткий опис під назвою проєкту (напр. «video»). */
  DESCRIPTION: z.string().max(100, "не довше за 100 символів").optional(),
  /** Хеш токена входу в адмінку для цього проєкту (генерує npm run project-token). */
  ACCESS_TOKEN_HASH: z
    .string()
    .regex(/^sha256:[0-9a-f]{64}$/, "очікується sha256:<hex> (згенеруйте: npm run project-token)")
    .optional(),
});

export type ProjectConfig = {
  id: string;
  name: string;
  description: string | null;
  adapterId: string;
  adapter: AnyProjectAdapter;
  url: string | null;
  /** Змінні PROJECT_<ID>_*, провалідовані envSchema адаптера. */
  env: unknown;
  /** Значення секретних змінних — для маскування в текстах помилок. */
  secrets: string[];
  /** Хеш токена входу за проєктом; null — вхід за токеном вимкнено. Лише сервер. */
  accessTokenHash: string | null;
};

export type ProjectConfigResult =
  | { ok: true; config: ProjectConfig }
  | {
      ok: false;
      id: string;
      name: string;
      description: string | null;
      adapterId: string | null;
      url: string | null;
      error: string;
    };

const SECRET_KEY = /TOKEN|KEY|SECRET|PASSWORD|PASS|LOGIN|AUTH/i;

/** "shop" → "PROJECT_SHOP_", "my-shop" → "PROJECT_MY_SHOP_" */
export function projectEnvPrefix(id: string): string {
  return `PROJECT_${id.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_`;
}

function readProjectVars(id: string): Record<string, string> {
  const prefix = projectEnvPrefix(id);
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (key.startsWith(prefix) && value !== undefined && value !== "") {
      vars[key.slice(prefix.length)] = value;
    }
  }
  return vars;
}

function loadProject(id: string): ProjectConfigResult {
  const prefix = projectEnvPrefix(id);
  const vars = readProjectVars(id);
  const fallback = {
    ok: false as const,
    id,
    name: vars["NAME"] ?? id,
    description: vars["DESCRIPTION"] ?? null,
    adapterId: vars["ADAPTER"] ?? null,
    url: null,
  };

  const base = projectBaseSchema.safeParse(vars);
  if (!base.success) return { ...fallback, error: formatIssues(base.error, prefix) };

  const adapter = adapters[base.data.ADAPTER];
  if (!adapter) {
    const known = Object.keys(adapters).join(", ");
    return {
      ...fallback,
      error: `${prefix}ADAPTER: невідомий адаптер "${base.data.ADAPTER}" (доступні: ${known})`,
    };
  }

  const env = adapter.envSchema.safeParse(vars);
  if (!env.success) {
    return { ...fallback, url: base.data.URL ?? null, error: formatIssues(env.error, prefix) };
  }

  return {
    ok: true,
    config: {
      id,
      name: base.data.NAME,
      description: base.data.DESCRIPTION ?? null,
      adapterId: base.data.ADAPTER,
      adapter,
      url: base.data.URL ?? null,
      env: env.data,
      secrets: Object.entries(vars)
        .filter(([key]) => SECRET_KEY.test(key))
        .map(([, value]) => value),
      accessTokenHash: base.data.ACCESS_TOKEN_HASH ?? null,
    },
  };
}

let projectsCache: ProjectConfigResult[] | undefined;

/** Конфіг усіх проєктів з PROJECTS. Env читається один раз — зміни потребують перезапуску. */
export function getProjectsConfig(): ProjectConfigResult[] {
  if (!projectsCache) {
    const ids = (process.env["PROJECTS"] ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    projectsCache = [...new Set(ids)].map(loadProject);
  }
  return projectsCache;
}

let validated = false;

/** Пише в лог проблеми конфігурації (без значень змінних). Викликається при старті сервера. */
export function validateEnvOnStartup(): void {
  if (validated) return;
  validated = true;

  const admin = getAdminEnv();
  if (!admin.ok) console.warn(`[config] Вхід не налаштовано: ${admin.error}`);

  const projects = getProjectsConfig();
  if (projects.length === 0) {
    console.warn("[config] PROJECTS порожній — жодного проєкту не підключено");
  }
  for (const p of projects) {
    if (p.ok) console.info(`[config] Проєкт "${p.config.id}" (${p.config.adapterId}) — OK`);
    else console.warn(`[config] Проєкт "${p.id}": ${p.error}`);
  }
}
