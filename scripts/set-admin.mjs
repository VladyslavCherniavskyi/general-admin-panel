// Встановлює логін і пароль адміністратора в .env.
// Використання: npm run set-admin
// Питає логін і пароль (пароль не відображається), записує в .env:
//   ADMIN_LOGIN, ADMIN_PASSWORD_HASH (scrypt) і SESSION_SECRET (якщо його ще немає).
// Пароль у відкритому вигляді нікуди не зберігається.
import { randomBytes, scryptSync } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const ENV_PATH = new URL("../.env", import.meta.url);

// Одне спільне введення; рядки читаються по черзі (async-ітератор їх буферизує),
// тож нічого не губиться, навіть якщо введення приходить одразу кількома рядками.
const isTTY = Boolean(process.stdin.isTTY);
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: isTTY });
const lines = rl[Symbol.asyncIterator]();

let muted = false;
const writeToOutput = rl._writeToOutput.bind(rl);
// Поки вводиться пароль, символи на екран не виводимо.
rl._writeToOutput = (text) => {
  if (!muted) writeToOutput(text);
};

async function ask(question, { hidden = false } = {}) {
  rl.setPrompt(question);
  rl.prompt();
  muted = hidden;
  const { value, done } = await lines.next();
  muted = false;
  if (hidden || !isTTY) process.stdout.write("\n");
  if (done) fail("Введення перервано.");
  return value;
}

function fail(message) {
  console.error(message);
  rl.close();
  process.exit(1);
}

function setVar(content, key, value) {
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  if (re.test(content)) return content.replace(re, line);
  const sep = content === "" || content.endsWith("\n") ? "" : "\n";
  return `${content}${sep}${line}\n`;
}

const login = (await ask("Логін: ")).trim();
if (!login) fail("Логін не може бути порожнім.");

const password = await ask("Пароль: ", { hidden: true });
if (password.length < 8) fail("Пароль має містити щонайменше 8 символів.");
const repeat = await ask("Повторіть пароль: ", { hidden: true });
if (password !== repeat) fail("Паролі не збігаються.");
rl.close();

const salt = randomBytes(16);
const hash = `scrypt:${salt.toString("hex")}:${scryptSync(password, salt, 64).toString("hex")}`;

let env = existsSync(ENV_PATH) ? readFileSync(ENV_PATH, "utf8") : "";
env = setVar(env, "ADMIN_LOGIN", login);
env = setVar(env, "ADMIN_PASSWORD_HASH", hash);

const secretMatch = env.match(/^SESSION_SECRET=(.*)$/m);
if (!secretMatch || (secretMatch[1] ?? "").trim().length < 32) {
  env = setVar(env, "SESSION_SECRET", randomBytes(32).toString("hex"));
  console.log("Згенеровано новий SESSION_SECRET.");
}

writeFileSync(ENV_PATH, env);
console.log(`Готово: логін і пароль для "${login}" записано в .env. Перезапустіть сервер.`);
