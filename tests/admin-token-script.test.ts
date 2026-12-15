// scripts/admin-token.mjs: токен только в файл с правами 600, в окружение — только хеш,
// в консоль токен не попадает. Работает во временной папке.
import "./helpers/test-log";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/admin-token.mjs", import.meta.url));
const dir = mkdtempSync(path.join(tmpdir(), "dpk-admin-token-"));
after(() => rmSync(dir, { recursive: true, force: true }));
const ok = (condition: unknown, message: string) => { if (!condition) throw new Error(message); };
const mode = (file: string) => (statSync(file).mode & 0o777).toString(8);
const run = (args: string[]) => spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: "utf8" });

test("новый токен: файл 600, в .env.local только хеш, в выводе токена нет", () => {
  const out = path.join(dir, "token.txt");
  const env = path.join(dir, ".env.local");
  writeFileSync(env, "TG_CHAT_ID=test-chat\nADMIN_JWT_SECRET=test-secret\nADMIN_PASSWORD=old\n", { mode: 0o640 });
  const first = run(["--out", out]);
  assert.equal(first.status, 0, first.stderr);
  const token = readFileSync(out, "utf8").trim();
  ok(/^[A-Za-z0-9_-]{43}$/.test(token), "токен не похож на 32 байта в base64url");
  ok(Buffer.from(token, "base64url").length === 32, "токен не 32 байта");
  assert.equal(mode(out), "600");
  const envText = readFileSync(env, "utf8");
  const hashes = envText.match(/^ADMIN_TOKEN_SHA256=([0-9a-f]{64})$/gm) ?? [];
  assert.equal(hashes.length, 1);
  ok(hashes[0] === `ADMIN_TOKEN_SHA256=${createHash("sha256").update(token).digest("hex")}`, "хеш не от этого токена");
  ok(!envText.includes(token), "токен попал в .env.local");
  ok(envText.includes("TG_CHAT_ID=test-chat") && envText.includes("ADMIN_JWT_SECRET=test-secret"), "остальные строки .env.local изменены");
  assert.equal(mode(env), "640", "права существующего .env.local сохранены");
  const output = first.stdout + first.stderr;
  ok(!output.includes(token) && !output.includes(hashes[0].split("=")[1]), "токен или хеш попал в консоль");
  ok(/ADMIN_PASSWORD/.test(output), "нет подсказки про лишнюю строку ADMIN_PASSWORD");
  console.log(first.stdout.trim());
  console.log(`права файла токена: ${mode(out)}; строк ADMIN_TOKEN_SHA256 в .env.local: ${hashes.length}; токена в выводе и в .env.local нет`);

  // смена токена: новый токен, одна строка хеша, старый файл перезаписан с правами 600
  const second = run(["--out", out, "--env", env]);
  assert.equal(second.status, 0, second.stderr);
  const token2 = readFileSync(out, "utf8").trim();
  ok(token2 !== token, "токен не сменился");
  const envText2 = readFileSync(env, "utf8");
  assert.equal((envText2.match(/^ADMIN_TOKEN_SHA256=/gm) ?? []).length, 1);
  ok(envText2.includes(createHash("sha256").update(token2).digest("hex")) && !envText2.includes(hashes[0]), "хеш не заменён");
  ok(!(second.stdout + second.stderr).includes(token2), "токен попал в консоль");
  assert.equal(mode(out), "600");
  ok(!readdirSync(dir).some((f) => f.includes(".tmp-")), "остались временные файлы");
});

test("нового .env.local нет — создаётся с правами 600; без --out и в public/ — отказ", () => {
  const sub = path.join(dir, "fresh");
  mkdirSync(path.join(sub, "public"), { recursive: true });
  const out = path.join(sub, "t.txt");
  execFileSync(process.execPath, [script, "--out", out], { cwd: sub, encoding: "utf8" });
  assert.equal(mode(path.join(sub, ".env.local")), "600");
  ok(/^ADMIN_TOKEN_SHA256=[0-9a-f]{64}\n$/.test(readFileSync(path.join(sub, ".env.local"), "utf8")), "в новом .env.local должна быть одна строка с хешем");
  const noOut = spawnSync(process.execPath, [script], { cwd: sub, encoding: "utf8" });
  assert.equal(noOut.status, 1);
  const inPublic = spawnSync(process.execPath, [script, "--out", "public/token.txt"], { cwd: sub, encoding: "utf8" });
  assert.equal(inPublic.status, 1);
  ok(!existsSync(path.join(sub, "public/token.txt")), "токен записан в public/");
  console.log("без --out → код 1; --out public/token.txt → код 1, файл не создан");
});
