#!/usr/bin/env node
/**
 * Новый токен доступа в админку (DPK-39).
 *
 *   node scripts/admin-token.mjs --out /root/dpk-admin-token.txt
 *   node scripts/admin-token.mjs --out /root/dpk-admin-token.txt --env /var/www/dpkzn/.env.local
 *
 * Что делает:
 *  - создаёт случайный токен: 32 байта, base64url (43 знака);
 *  - пишет токен ТОЛЬКО в файл --out с правами 600 (читает один владелец файла);
 *  - в файл окружения (--env, по умолчанию .env.local) пишет только SHA-256
 *    токена: ADMIN_TOKEN_SHA256=<64 hex>. Остальные строки файла не меняются;
 *  - токен в консоль НЕ печатает.
 *
 * После запуска перезапустите сайт: новый хеш читается при старте, а все прежние
 * сессии админки гаснут. Порядок выкладки и смены токена — docs/ADMIN_TOKEN.md.
 */
import { createHash, randomBytes } from "node:crypto";
import { chmodSync, existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : null;
};
const fail = (message) => { console.error(`Ошибка: ${message}`); process.exit(1); };

const out = arg("--out");
if (!out) fail("укажите файл для токена: node scripts/admin-token.mjs --out /root/dpk-admin-token.txt [--env .env.local]");
const outPath = path.resolve(out);
const envPath = path.resolve(arg("--env") ?? ".env.local");

if (outPath === envPath) fail("файл токена и файл окружения должны быть разными");
// Папку public сайт раздаёт всем: токен туда класть нельзя
const publicDir = path.resolve("public") + path.sep;
if ((outPath + path.sep).startsWith(publicDir)) fail("файл токена нельзя класть в public/ — эту папку сайт раздаёт всем");
if (existsSync(outPath) && statSync(outPath).isDirectory()) fail(`${outPath} — папка, нужен путь к файлу`);
if (!existsSync(path.dirname(outPath))) fail(`нет папки ${path.dirname(outPath)}`);
if (!existsSync(path.dirname(envPath))) fail(`нет папки ${path.dirname(envPath)}`);

const token = randomBytes(32).toString("base64url");
const hash = createHash("sha256").update(token, "utf8").digest("hex");

/** Запись через временный файл рядом: права 600 с момента создания, замена разом. */
function writePrivate(file, content, mode) {
  const tmp = `${file}.tmp-${process.pid}`;
  writeFileSync(tmp, content, { mode: 0o600, flag: "wx" });
  chmodSync(tmp, mode);
  renameSync(tmp, file);
}

// 1. Токен — только в указанный файл, права 600
writePrivate(outPath, token + "\n", 0o600);

// 2. В окружение — только хеш. Прежняя строка ADMIN_TOKEN_SHA256 заменяется, остальное как было.
const line = `ADMIN_TOKEN_SHA256=${hash}`;
let envText = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
const envMode = existsSync(envPath) ? statSync(envPath).mode & 0o777 : 0o600;
const replaced = /^ADMIN_TOKEN_SHA256=.*$/m.test(envText);
if (replaced) {
  envText = envText.replace(/^ADMIN_TOKEN_SHA256=.*$/gm, "").replace(/\n{3,}/g, "\n\n");
}
envText = envText.replace(/\s*$/, "");
envText = (envText ? envText + "\n" : "") + line + "\n";
writePrivate(envPath, envText, envMode);

console.log(`Токен доступа записан в ${outPath} (права 600). В консоль он не выводится.`);
console.log(`Хеш токена ${replaced ? "заменён" : "добавлен"} в ${envPath}: строка ADMIN_TOKEN_SHA256.`);
if (/^ADMIN_PASSWORD=/m.test(envText)) {
  console.log("В файле окружения осталась строка ADMIN_PASSWORD — она больше не используется, её можно удалить.");
}
console.log("Дальше: перезапустите сайт — новый токен начнёт действовать, прежние сессии админки погаснут.");
console.log("Перенесите токен из файла в менеджер паролей и удалите файл.");
