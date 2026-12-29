// Локальная генерация хеша пароля администратора для Cloudflare D1.
// Формат: pbkdf2$<iterations>$<salt-hex>$<hash-hex>
// Запуск: node scripts/hash-admin-password.js  (Node 20+)
import { pbkdf2 as pbkdf2Callback, randomBytes } from "node:crypto";
import { promisify } from "node:util";
import { createInterface } from "node:readline";

const pbkdf2 = promisify(pbkdf2Callback);
const ITERATIONS = 100000;

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q) => new Promise((resolve) => rl.question(q + "\n", resolve));

  const password = await ask("Пароль администратора (мин. 16 символов):");
  if (password.length < 16) {
    console.error("Пароль должен быть не короче 16 символов.");
    rl.close();
    process.exit(1);
  }
  const email = (await ask("Email администратора для D1 (или пусто):")).trim().toLowerCase();

  const salt = randomBytes(16);
  const derived = await pbkdf2(password, salt, ITERATIONS, 32, "sha256");
  const line = "pbkdf2$" + ITERATIONS + "$" + salt.toString("hex") + "$" + derived.toString("hex");

  console.log("\nADMIN_PASSWORD_HASH:\n" + line + "\n");
  if (email) {
    console.log(
      "INSERT INTO admins (id, email, password_hash, created_at)\nVALUES (lower(hex(randomblob(16))), '" +
        email + "', '" + line + "', strftime('%Y-%m-%dT%H:%M:%fZ','now'));\n"
    );
  }
  rl.close();
}

main().catch((err) => { console.error(err); process.exit(1); });