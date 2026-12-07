// Генерує значення для ADMIN_PASSWORD_HASH.
// Використання: node scripts/hash-password.mjs <пароль>
import { randomBytes, scryptSync } from "node:crypto";

const password = process.argv[2];
if (!password) {
  console.error("Використання: node scripts/hash-password.mjs <пароль>");
  process.exit(1);
}

const salt = randomBytes(16);
const hash = scryptSync(password, salt, 64);
console.log(`scrypt:${salt.toString("hex")}:${hash.toString("hex")}`);
