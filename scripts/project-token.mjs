// Створює токен входу в адмінку для одного проєкту.
// Використання: npm run project-token -- <id проєкту>   (напр. npm run project-token -- shop)
// Токен показується один раз — передайте його людині, яку підключаєте до проєкту.
// У .env записується лише хеш: PROJECT_<ID>_ACCESS_TOKEN_HASH=sha256:<hex>.
// Повторний запуск видає новий токен; старий і всі сесії з ним перестають діяти.
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const ENV_PATH = new URL("../.env", import.meta.url);

function fail(message) {
  console.error(message);
  process.exit(1);
}

function setVar(content, key, value) {
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  if (re.test(content)) return content.replace(re, line);
  const sep = content === "" || content.endsWith("\n") ? "" : "\n";
  return `${content}${sep}${line}\n`;
}

if (!existsSync(ENV_PATH)) fail("Файл .env не знайдено. Створіть його з .env.example.");
let env = readFileSync(ENV_PATH, "utf8");

const projects = (env.match(/^PROJECTS=(.*)$/m)?.[1] ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const id = (process.argv[2] ?? "").trim();
if (!id)
  fail(`Вкажіть id проєкту: npm run project-token -- <id>\nДоступні: ${projects.join(", ")}`);
if (!projects.includes(id))
  fail(`Проєкту "${id}" немає в PROJECTS. Доступні: ${projects.join(", ")}`);

// Той самий префікс, що й у src/core/env.server.ts (projectEnvPrefix).
const prefix = `PROJECT_${id.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_`;
const token = `pt_${id}_${randomBytes(32).toString("base64url")}`;
const hash = `sha256:${createHash("sha256").update(token).digest("hex")}`;

env = setVar(env, `${prefix}ACCESS_TOKEN_HASH`, hash);
writeFileSync(ENV_PATH, env);

console.log(`Токен для проєкту "${id}" (показується лише зараз — збережіть його):\n`);
console.log(`  ${token}\n`);
console.log(`У .env записано ${prefix}ACCESS_TOKEN_HASH. Перезапустіть сервер.`);
