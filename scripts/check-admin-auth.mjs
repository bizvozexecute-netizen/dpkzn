/**
 * Проверка входа в админку на собранном сайте (DPK-39).
 *
 *   npm run test:e2e        (перед этим npm run build)
 *
 * Скрипт поднимает сайт командой `npm start` на свободном порту с тестовой базой
 * заявок и случайным токеном доступа. Токен создаётся на один запуск, живёт только
 * в памяти и нигде не печатается. В сеть скрипт не ходит, Telegram не настроен.
 *
 * Что проверяется:
 *  A. `npm start` слушает только 127.0.0.1: с внешнего адреса машины порт закрыт.
 *  B. Все /api/admin/* всеми методами без куки — 401; страницы /admin/* — на вход.
 *  C. Вход: неверный JSON 400, пустой и неверный токен 401, верный 200 и кука
 *     HttpOnly, Secure, SameSite=Strict, 24 часа.
 *  D. Подделка x-forwarded-for не обходит лимит; верный токен проходит и после этого.
 *  E. Страница входа на 375 и 1440: одно поле «Токен доступа» и кнопка, ошибка
 *     при неверном токене, вход при верном. Снимки — .studio-out/screens/.
 *  F. Сайт перезапущен с другим токеном: прежняя кука — 401 и редирект на вход.
 *
 * Отчёт: .studio-out/dpk-39/admin-auth-report.txt
 */
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { connect, createServer } from "node:net";
import { networkInterfaces } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const leadsDir = path.join(root, ".studio-tmp", "e2e-admin-leads");
const outDir = path.join(root, ".studio-out", "dpk-39");
const shotDir = path.join(root, ".studio-out", "screens");
rmSync(leadsDir, { recursive: true, force: true });
for (const d of [leadsDir, outDir, shotDir]) mkdirSync(d, { recursive: true });

const lines = [];
const log = (...a) => { const s = a.join(" "); lines.push(s); console.log(s); };
let failures = 0;
const check = (ok, message) => { if (!ok) { failures++; log("  ОШИБКА:", message); } return ok; };

const newToken = () => randomBytes(32).toString("base64url");
const sha256 = (v) => createHash("sha256").update(v, "utf8").digest("hex");
const tokens = [newToken(), newToken()];
const COOKIE = "dp_admin_session";

const freePort = () => new Promise((resolve) => {
  const s = createServer();
  s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => resolve(port)); });
});
const canConnect = (host, port) => new Promise((resolve) => {
  const s = connect({ host, port, timeout: 1500 });
  s.on("connect", () => { s.destroy(); resolve(true); });
  s.on("error", () => resolve(false));
  s.on("timeout", () => { s.destroy(); resolve(false); });
});

let serverLog = "";
async function startSite(tokenHash) {
  const port = await freePort();
  const env = { ...process.env, PORT: String(port), LEADS_DATA_DIR: leadsDir, ADMIN_JWT_SECRET: randomBytes(32).toString("hex"), ADMIN_TOKEN_SHA256: tokenHash };
  for (const k of ["TG_BOT_TOKEN", "TG_CHAT_ID", "CRM_WEBHOOK_URL", "BOT_API_PROXY", "METRIKA_TOKEN", "ADMIN_PASSWORD", "HOSTNAME"]) delete env[k];
  // Именно `npm start`: проверяется скрипт из package.json, а не свой набор флагов
  const child = spawn("npm", ["start"], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"], detached: true });
  child.stdout.on("data", (d) => { serverLog += d; });
  child.stderr.on("data", (d) => { serverLog += d; });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(base + "/admin/login")).ok) return { base, port, stop: () => stopSite(child) }; } catch { /* ещё не поднялся */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  stopSite(child);
  throw new Error("сайт не поднялся:\n" + serverLog.slice(-2000));
}
function stopSite(child) {
  try { process.kill(-child.pid, "SIGTERM"); } catch { /* уже остановлен */ }
}

const login = (base, body, headers = {}) => fetch(base + "/api/admin/auth", {
  method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body),
});
const sessionOf = (res) => (res.headers.get("set-cookie") ?? "").match(new RegExp(`${COOKIE}=([^;]+)`))?.[1] ?? "";

let site;
try {
  site = await startSite(sha256(tokens[0]));
  const { base, port } = site;

  log("A. npm start слушает только 127.0.0.1");
  const start = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).scripts.start;
  log(`  package.json start: ${start}`);
  const external = Object.values(networkInterfaces()).flat().filter((i) => i && !i.internal && i.family === "IPv4").map((i) => i.address);
  check(await canConnect("127.0.0.1", port), "порт не отвечает на 127.0.0.1");
  if (!external.length) log("  внешнего адреса у машины нет — проверка снаружи пропущена");
  for (const address of external) {
    const open = await canConnect(address, port);
    check(!open, `порт открыт на внешнем адресе машины`);
    log(`  127.0.0.1 — открыт; внешний адрес машины — ${open ? "ОТКРЫТ" : "закрыт"}`);
  }

  log("\nB. Без сессии: все /api/admin/* — 401, страницы /admin/* — на вход");
  const apiDir = path.join(root, "src/app/api/admin");
  const files = readdirSync(apiDir, { recursive: true }).filter((f) => f.endsWith("route.ts")).map((f) => f.split(path.sep).join("/")).sort();
  let pairs = 0;
  for (const file of files) {
    if (file === "auth/route.ts") continue;
    const source = readFileSync(path.join(apiDir, file), "utf8");
    const methods = [...source.matchAll(/export (?:async function|const) (GET|POST|PUT|PATCH|DELETE)\b/g)].map((m) => m[1]);
    const url = "/api/admin/" + file.replace(/\/?route\.ts$/, "").replace(/\[[^\]]+\]/g, "1");
    const statuses = [];
    for (const method of methods) {
      const res = await fetch(base + url, { method, redirect: "manual", headers: method === "GET" ? {} : { "content-type": "application/json" }, body: method === "GET" ? undefined : "{}" });
      statuses.push(res.status);
      check(res.status === 401, `${method} ${url}: ${res.status}`);
      pairs++;
    }
    log(`  ${methods.join(",").padEnd(22)} ${url} → ${statuses.join(",")}`);
  }
  log(`  маршрутов ${files.length - 1}, запросов ${pairs}`);
  for (const page of ["/admin", "/admin/leads", "/admin/settings", "/admin/report"]) {
    const res = await fetch(base + page, { redirect: "manual" });
    const location = res.headers.get("location") ?? "";
    check(res.status === 307 && location.includes("/admin/login"), `${page}: ${res.status} ${location}`);
    log(`  ${page.padEnd(18)} → ${res.status} ${location.replace(base, "")}`);
  }

  log("\nC. Вход по токену");
  const bad = await login(base, "{not json", { "x-real-ip": "198.51.100.1" });
  check(bad.status === 400, `неверный JSON: ${bad.status}`);
  log(`  неверный JSON        → ${bad.status}`);
  for (const [name, body] of [["пустой токен", { token: "" }], ["неверный токен", { token: newToken() }], ["логин и пароль", { username: "admin", password: "admin" }]]) {
    const res = await login(base, body, { "x-real-ip": "198.51.100.2" });
    const json = await res.json();
    check(res.status === 401 && !res.headers.get("set-cookie"), `${name}: ${res.status}`);
    log(`  ${name.padEnd(20)} → ${res.status} «${json.error}»`);
  }
  const good = await login(base, { token: tokens[0] }, { "x-real-ip": "198.51.100.3" });
  const session = sessionOf(good);
  const attrs = (good.headers.get("set-cookie") ?? "").replace(/^[^;]+/, `${COOKIE}=<скрыто>`);
  check(good.status === 200 && session, `верный токен: ${good.status}`);
  for (const part of ["httponly", "secure", "samesite=strict", "max-age=86400"]) check(attrs.toLowerCase().includes(part), `в Set-Cookie нет ${part}`);
  log(`  верный токен         → ${good.status}; Set-Cookie: ${attrs}`);
  const withSession = await fetch(base + "/api/admin/leads", { headers: { cookie: `${COOKIE}=${session}` } });
  check(withSession.status === 200, `/api/admin/leads с сессией: ${withSession.status}`);
  log(`  /api/admin/leads с кукой → ${withSession.status}`);

  log("\nD. Подбор: один x-real-ip, разные поддельные x-forwarded-for");
  const statuses = [];
  for (let i = 0; i < 12; i++) {
    statuses.push((await login(base, { token: newToken() }, { "x-real-ip": "198.51.100.50", "x-forwarded-for": `10.1.${i}.${i + 1}` })).status);
  }
  check(statuses.slice(0, 5).every((s) => s === 401) && statuses.slice(5).every((s) => s === 429), `ожидалось 5×401 и дальше 429: ${statuses}`);
  log(`  ответы: ${statuses.join(" ")}`);
  const afterLimit = await login(base, { token: tokens[0] }, { "x-real-ip": "198.51.100.50", "x-forwarded-for": "10.9.9.9" });
  check(afterLimit.status === 200, `верный токен после чужого подбора: ${afterLimit.status}`);
  log(`  верный токен с того же адреса после лимита → ${afterLimit.status}`);

  log("\nE. Страница входа в браузере");
  const browser = await chromium.launch();
  for (const width of [375, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: width === 375 ? 812 : 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(base + "/admin/login", { waitUntil: "networkidle" });
    const inputs = await page.$$eval("input", (els) => els.map((el) => ({ type: el.type, autocomplete: el.autocomplete, label: el.labels?.[0]?.textContent?.trim(), height: Math.round(el.getBoundingClientRect().height) })));
    check(inputs.length === 1 && inputs[0].type === "password" && inputs[0].autocomplete === "current-password" && inputs[0].label === "Токен доступа", `${width}: поля ${JSON.stringify(inputs)}`);
    const button = await page.$eval("button[type=submit]", (el) => ({ text: el.textContent.trim(), height: Math.round(el.getBoundingClientRect().height) }));
    check(button.text === "Войти" && button.height >= 44 && inputs[0].height >= 44, `${width}: кнопка ${JSON.stringify(button)}`);
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    check(!scroll, `${width}: горизонтальная прокрутка`);
    await page.screenshot({ path: path.join(shotDir, `admin-login-${width}.png`) });
    // неверный токен — понятная ошибка
    await page.fill("#token", newToken());
    await page.click("button[type=submit]");
    await page.waitForSelector("[role=alert]");
    const error = await page.textContent("[role=alert]");
    check(error === "Неверный токен доступа", `${width}: ошибка «${error}»`);
    await page.fill("#token", "");
    await page.fill("#token", "x".repeat(12));
    await page.click("button[type=submit]");
    await page.waitForSelector("[role=alert]");
    await page.screenshot({ path: path.join(shotDir, `admin-login-error-${width}.png`) });
    // верный токен — вход
    await page.fill("#token", tokens[0]);
    await Promise.all([page.waitForURL((u) => u.pathname === "/admin"), page.click("button[type=submit]")]);
    const cookie = (await context.cookies()).find((c) => c.name === COOKIE);
    check(cookie && cookie.httpOnly && cookie.secure && cookie.sameSite === "Strict", `${width}: кука ${JSON.stringify(cookie && { httpOnly: cookie.httpOnly, secure: cookie.secure, sameSite: cookie.sameSite })}`);
    check(new URL(page.url()).pathname === "/admin", `${width}: после входа ${page.url()}`);
    check(errors.length === 0, `${width}: ошибки страницы ${errors}`);
    log(`  ${width}px: полей ${inputs.length} (${inputs[0]?.label}, type=${inputs[0]?.type}, autocomplete=${inputs[0]?.autocomplete}, высота ${inputs[0]?.height}), кнопка «${button.text}» ${button.height}px; неверный токен → «${error}»; верный → ${new URL(page.url()).pathname}`);
    await context.close();
  }
  await browser.close();

  log("\nF. Смена токена: сайт перезапущен с другим ADMIN_TOKEN_SHA256");
  site.stop();
  await new Promise((r) => setTimeout(r, 1500));
  site = await startSite(sha256(tokens[1]));
  // Секрет JWT при перезапуске тоже новый; отдельная проверка одного лишь отпечатка — в tests/admin-auth.test.ts
  const oldApi = await fetch(site.base + "/api/admin/leads", { headers: { cookie: `${COOKIE}=${session}` } });
  const oldPage = await fetch(site.base + "/admin/leads", { redirect: "manual", headers: { cookie: `${COOKIE}=${session}` } });
  check(oldApi.status === 401, `старая кука, API: ${oldApi.status}`);
  check(oldPage.status === 307 && (oldPage.headers.get("location") ?? "").includes("/admin/login"), `старая кука, страница: ${oldPage.status}`);
  const oldToken = await login(site.base, { token: tokens[0] }, { "x-real-ip": "198.51.100.60" });
  const freshToken = await login(site.base, { token: tokens[1] }, { "x-real-ip": "198.51.100.60" });
  check(oldToken.status === 401 && freshToken.status === 200, `старый токен ${oldToken.status}, новый ${freshToken.status}`);
  log(`  старая кука: API ${oldApi.status}, страница ${oldPage.status} → /admin/login; старый токен ${oldToken.status}; новый токен ${freshToken.status}`);

  const leaked = tokens.some((t) => serverLog.includes(t) || lines.join("\n").includes(t));
  check(!leaked, "токен попал в журнал сервера или в отчёт");
  log(`\nТокены в журнале сервера и в этом отчёте: ${leaked ? "ЕСТЬ" : "нет"}`);
} catch (e) {
  failures++;
  log("СБОЙ СЦЕНАРИЯ:", e?.stack || String(e));
} finally {
  site?.stop();
}
log(failures ? `\nИТОГ: ошибок ${failures}` : "\nИТОГ: все проверки пройдены, ошибок 0");
writeFileSync(path.join(outDir, "admin-auth-report.txt"), lines.join("\n") + "\n");
process.exit(failures ? 1 : 0);
