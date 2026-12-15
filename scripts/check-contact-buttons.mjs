/**
 * Браузерная проверка кнопок связи и экранов после заявки (DPK-36).
 *
 *   npm run test:e2e        (перед этим npm run build)
 *
 * Скрипт сам поднимает `next start` на свободном порту с ТЕСТОВОЙ базой заявок
 * (LEADS_DATA_DIR во временной папке) и без токена Telegram — ни одно настоящее
 * сообщение и ни одна настоящая заявка не уходят. Внешние адреса (wa.me, t.me,
 * max.ru, Метрика) подменены заглушками: в сеть скрипт не ходит.
 *
 * Что проверяется:
 *  A. Все страницы услуг (sitemap + услуги вне sitemap): ссылки WhatsApp и
 *     Telegram в шапке, блоке услуги, плавающей панели и подвале несут текст
 *     именно этой услуги; общие страницы — общий текст.
 *  B. Каждая кнопка в каждом месте: за нажатие ровно один reachGoal с
 *     параметрами page, service, place и ровно одна запись в журнал сайта.
 *  C. MAX и Telegram: текст в буфере обмена, подсказка, открытие чата. 375 и 1440.
 *  D. Метрика выключена (window.ym = undefined): запись в журнал всё равно одна.
 *  E. Квиз и форма: экран после заявки с кнопкой мессенджера и ответами;
 *     подсказка «Проверьте номер» для +7 686…
 *
 * Снимки: .studio-out/screens/, отчёт: .studio-out/dpk-36/e2e-report.txt
 */
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { chromium } from "playwright";
// Модуль проекта собирается tsx как CommonJS — берём его целиком
import draft from "../src/lib/contact-draft.ts";

const { GENERAL_DRAFT, SERVICE_PHRASES, serviceKeyForPath } = draft;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const leadsDir = path.join(root, ".studio-tmp", "e2e-leads");
const outDir = path.join(root, ".studio-out", "dpk-36");
const shotDir = path.join(root, ".studio-out", "screens");
rmSync(leadsDir, { recursive: true, force: true });
for (const d of [leadsDir, outDir, shotDir]) mkdirSync(d, { recursive: true });

const lines = [];
const log = (...a) => { const s = a.join(" "); lines.push(s); console.log(s); };
let failures = 0;
const check = (ok, message) => { if (!ok) { failures++; log("  ОШИБКА:", message); } return ok; };

const freePort = () => new Promise((resolve) => {
  const s = createServer();
  s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

const port = await freePort();
const BASE = `http://127.0.0.1:${port}`;
const env = { ...process.env, PORT: String(port), LEADS_DATA_DIR: leadsDir, ADMIN_JWT_SECRET: "local-test-secret-local-test-secret-36" };
for (const k of ["TG_BOT_TOKEN", "TG_CHAT_ID", "CRM_WEBHOOK_URL", "BOT_API_PROXY", "METRIKA_TOKEN"]) delete env[k];
const server = spawn(path.join(root, "node_modules/.bin/next"), ["start", "-p", String(port), "-H", "127.0.0.1"], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
let serverLog = "";
server.stdout.on("data", (d) => { serverLog += d; });
server.stderr.on("data", (d) => { serverLog += d; });

async function waitReady() {
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(BASE + "/robots.txt")).ok) return; } catch { /* ещё не поднялся */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("сервер не поднялся:\n" + serverLog.slice(-2000));
}

const db = () => new Database(path.join(leadsDir, "leads.db"), { readonly: true });
const touches = () => { const d = db(); try { return d.prepare("SELECT channel,page,place,service,clicked_at FROM contact_touches ORDER BY rowid").all(); } finally { d.close(); } };
const leads = () => { const d = db(); try { return d.prepare("SELECT phone,status,suspicious,service,car_brand,car_class,services_json,urgency,channel,source,page,tg_ok FROM leads ORDER BY id").all(); } finally { d.close(); } };

let visitor = 0;
const GOAL = { phone: "phone_click", whatsapp: "whatsapp_click", telegram: "telegram_click", max: "max_click" };

/** Страница с подменённой Метрикой и заглушками вместо внешних адресов. */
async function newPage(browser, width, { ym = true } = {}) {
  const context = await browser.newContext({ viewport: { width, height: width < 700 ? 812 : 900 }, deviceScaleFactor: 1, permissions: ["clipboard-read", "clipboard-write"] });
  await context.route((url) => !url.href.startsWith(BASE), (route) => {
    const host = new URL(route.request().url()).hostname;
    if (["wa.me", "t.me", "max.ru"].includes(host)) return route.fulfill({ status: 200, contentType: "text/html", body: "<title>заглушка чата</title>" });
    return route.abort();
  });
  await context.addInitScript((withYm) => {
    window.__ym = [];
    const stub = withYm ? function () { window.__ym.push(Array.from(arguments)); } : undefined;
    // Инлайн-скрипт счётчика делает window.ym = window.ym || function…: сеттер молчит, подмена остаётся
    Object.defineProperty(window, "ym", { get: () => stub, set: () => {}, configurable: true });
  }, ym);
  // Каждое окно — «свой посетитель»: ограничения частоты сайта считают по адресу
  await context.setExtraHTTPHeaders({ "x-real-ip": `198.51.100.${++visitor}` });
  const page = await context.newPage();
  const clicks = [];
  page.on("request", (r) => { if (r.url().endsWith("/api/contact-click") && r.method() === "POST") clicks.push(JSON.parse(r.postData() || "{}")); });
  return { context, page, clicks };
}

const goalCalls = (page) => page.evaluate(() => window.__ym.filter((c) => c[1] === "reachGoal").map((c) => ({ target: c[2], params: c[3] })));
const resetCalls = (page) => page.evaluate(() => { window.__ym.length = 0; });
const CONTACT_GOALS = Object.values(GOAL);

async function open(page, url) {
  await page.goto(BASE + url, { waitUntil: "load" });
  await page.waitForTimeout(400);
}
async function openMenu(page) {
  const burger = page.locator('header button[aria-label*="еню"]').first();
  if (await burger.isVisible().catch(() => false)) { await burger.click(); await page.waitForTimeout(300); }
}
/** Все ссылки каналов в DOM: канал, место, итоговый адрес, декодированный текст */
const contactLinks = (page) => page.evaluate(() => Array.from(document.querySelectorAll("a[data-contact]")).map((a) => ({
  kind: a.dataset.contact, place: a.dataset.contactPlace, href: a.getAttribute("href"),
  text: (() => { try { return new URL(a.href).searchParams.get("text") || ""; } catch { return ""; } })(),
  copyText: a.dataset.contactText || "",
})));

try {
  await waitReady();
  const browser = await chromium.launch();

  // ───────── A. Ссылки по всем страницам услуг ─────────
  log("A. Тексты в ссылках WhatsApp и Telegram по страницам услуг (375 px, меню открыто)");
  const sitemap = await (await fetch(BASE + "/sitemap.xml")).text();
  const sitemapPaths = [...sitemap.matchAll(/<loc>https?:\/\/[^/]+([^<]*)<\/loc>/g)].map((m) => m[1] || "/");
  const GENERAL = /^\/($|blog|portfolio|about|contacts|privacy)/;
  const fromSitemap = sitemapPaths.filter((p) => !GENERAL.test(p));
  for (const p of fromSitemap) check(serviceKeyForPath(p) !== "general", `страница услуги ${p} из sitemap без своего текста`);
  const servicePaths = [...new Set([...fromSitemap, ...Object.keys(SERVICE_PHRASES).map((k) => `/${k}`)])].sort();
  log(`  страниц услуг: ${servicePaths.length} (в sitemap ${fromSitemap.length}, вне sitemap ${servicePaths.length - fromSitemap.length})`);
  {
    const { context, page } = await newPage(browser, 375);
    for (const p of servicePaths) {
      await open(page, p);
      await openMenu(page);
      const phrase = SERVICE_PHRASES[serviceKeyForPath(p)];
      const links = (await contactLinks(page)).filter((l) => l.kind === "whatsapp" || l.kind === "telegram");
      const places = {};
      for (const l of links) {
        (places[l.place] ??= new Set()).add(l.kind);
        check(l.kind === "whatsapp" ? /^https:\/\/wa\.me\/\d+\?text=/.test(l.href) : /^https:\/\/t\.me\/\+?\w+\?text=/.test(l.href), `${p}: ссылка ${l.kind} (${l.place}) без text: ${l.href}`);
        check(l.text.includes(phrase), `${p}: в тексте ${l.kind} (${l.place}) нет «${phrase}»: ${l.text}`);
      }
      // Блок услуги с мессенджерами обязателен на всех страницах из sitemap. Вне sitemap
      // есть страница-мост /antikor (noindex) без такого блока — там проверяем остальные места.
      for (const place of ["header", "service", "sticky", "footer"]) {
        const has = places[place]?.has("whatsapp") && places[place]?.has("telegram");
        if (place === "service" && !fromSitemap.includes(p) && !has) { log(`  ${p}: блока услуги с мессенджерами на странице нет (вне sitemap)`); continue; }
        check(has, `${p}: в месте «${place}» нет пары WhatsApp + Telegram`);
      }
      const sample = links.find((l) => l.kind === "whatsapp");
      log(`  ${p.padEnd(44)} ссылок ${String(links.length).padStart(2)} · места: ${Object.keys(places).sort().join(", ")} · «${sample?.text}»`);
    }
    log("  Общие страницы — общий текст:");
    for (const p of ["/", "/contacts", "/blog", "/portfolio", sitemapPaths.find((x) => x.startsWith("/blog/")), sitemapPaths.find((x) => x.startsWith("/portfolio/"))].filter(Boolean)) {
      await open(page, p);
      await openMenu(page);
      const links = (await contactLinks(page)).filter((l) => l.kind === "whatsapp" || l.kind === "telegram");
      check(links.length >= 4, `${p}: мало ссылок (${links.length})`);
      for (const l of links) check(l.text === GENERAL_DRAFT, `${p}: ${l.kind} (${l.place}) — не общий текст: ${l.text}`);
      log(`  ${p.padEnd(44)} ссылок ${String(links.length).padStart(2)} · «${links[0]?.text}»`);
    }
    await context.close();
  }

  // ───────── B. Одно событие за нажатие ─────────
  log("\nB. Одно событие Метрики и одна запись журнала за нажатие (кнопка × место)");
  const seenPairs = new Set();
  async function clickAll(page, clicks, url, width, label) {
    const pairs = await page.evaluate(() => [...new Set(Array.from(document.querySelectorAll("a[data-contact]")).map((a) => `${a.dataset.contact}|${a.dataset.contactPlace}`))]);
    for (const pair of pairs) {
      const [kind, place] = pair.split("|");
      await resetCalls(page);
      clicks.length = 0;
      const before = touches().length;
      const written = page.waitForResponse((r) => r.url().endsWith("/api/contact-click"), { timeout: 5000 }).catch(() => null);
      // Нажатие в самой странице: переход по ссылке гасим ПОСЛЕ обработчиков сайта (слушатель на window, всплытие)
      const href = await page.evaluate(([k, pl]) => new Promise((resolve) => {
        const el = document.querySelector(`a[data-contact="${k}"][data-contact-place="${pl}"]`);
        const stop = (e) => { e.preventDefault(); window.removeEventListener("click", stop); resolve(el.href); };
        window.addEventListener("click", stop);
        el.click();
      }), [kind, place]);
      const answered = await written;
      check(answered?.status() === 204, `${label} ${kind}/${place}: журнал ответил ${answered?.status()}`);
      await page.waitForTimeout(100);
      const calls = (await goalCalls(page)).filter((c) => CONTACT_GOALS.includes(c.target));
      const expectedService = serviceKeyForPath(url);
      const one = calls.length === 1 && calls[0].target === GOAL[kind] && calls[0].params?.page === url && calls[0].params?.service === expectedService && calls[0].params?.place === place;
      const rows = touches().slice(before);
      const logged = clicks.length === 1 && rows.length === 1 && rows[0].place === place && rows[0].service === expectedService && rows[0].page === url;
      check(one, `${label} ${kind}/${place}: событий ${calls.length}: ${JSON.stringify(calls)}`);
      check(logged, `${label} ${kind}/${place}: запросов в журнал ${clicks.length}, записей ${rows.length}: ${JSON.stringify(rows)}`);
      if (kind === "whatsapp" || kind === "telegram") check(/Код обращения [0-9A-F]{10}/.test(decodeURIComponent(href)), `${label} ${kind}/${place}: в ссылке при переходе нет кода обращения`);
      seenPairs.add(pair);
      log(`  ${String(width).padEnd(5)}${url.padEnd(34)} ${kind.padEnd(9)} ${place.padEnd(8)} событий: ${calls.length} ${JSON.stringify(calls[0]?.params)} · журнал: ${rows.length}`);
    }
  }
  for (const width of [375, 1440]) {
    for (const url of ["/polirovka", "/ustanovka-signalizacii/starline", "/", "/contacts"]) {
      const { context, page, clicks } = await newPage(browser, width);
      await open(page, url);
      await openMenu(page);
      // MAX в плавающей панели на десктопе открывается кнопкой «Другие мессенджеры»
      await page.evaluate(() => document.querySelector('button[aria-label="Другие мессенджеры"]')?.click());
      await page.waitForTimeout(200);
      await clickAll(page, clicks, url, width, `${width}px ${url}`);
      await context.close();
    }
  }
  for (const kind of ["phone", "whatsapp", "telegram", "max"]) for (const place of ["header", "service", "sticky", "footer"]) {
    check(seenPairs.has(`${kind}|${place}`), `пара ${kind} × ${place} не встретилась ни на одной проверенной странице`);
  }

  // ───────── C. MAX и Telegram: буфер обмена, подсказка, открытие чата ─────────
  log("\nC. MAX: текст копируется, подсказка видна, чат открывается; Telegram: запасной путь");
  for (const width of [375, 1440]) {
    const { context, page } = await newPage(browser, width);
    await open(page, "/ustanovka-signalizacii/starline");
    for (const kind of ["max", "telegram"]) {
      await page.evaluate(() => navigator.clipboard.writeText("пусто"));
      const link = page.locator(`footer a[data-contact="${kind}"]`).first();
      await link.scrollIntoViewIfNeeded();
      const [popup] = await Promise.all([context.waitForEvent("page"), link.click()]);
      await popup.waitForLoadState("domcontentloaded").catch(() => {});
      const opened = popup.url();
      await popup.close();
      await page.waitForTimeout(300);
      const clip = await page.evaluate(() => navigator.clipboard.readText());
      const notice = await page.locator("[data-contact-notice]").innerText();
      const phrase = SERVICE_PHRASES["ustanovka-signalizacii/starline"];
      check(clip.includes(phrase), `${width}px ${kind}: в буфере нет текста услуги: ${clip}`);
      if (kind === "max") {
        check(notice.includes("Текст скопирован, вставьте в чат"), `${width}px MAX: нет подсказки: ${notice}`);
        check(opened.startsWith("https://max.ru/u/") && !opened.includes("text="), `${width}px MAX: открылось ${opened}`);
      } else {
        check(notice.includes("Текст скопирован"), `${width}px Telegram: нет подсказки: ${notice}`);
        check(/^https:\/\/t\.me\/\+\d+\?text=/.test(opened) && decodeURIComponent(opened).includes(phrase), `${width}px Telegram: открылось ${opened}`);
      }
      await page.screenshot({ path: path.join(shotDir, `${kind}-copy-hint-${width}.png`) });
      log(`  ${width}px ${kind}: открыт ${opened.slice(0, 60)}${opened.length > 60 ? "…" : ""}`);
      log(`        буфер обмена: ${JSON.stringify(clip)}`);
      log(`        подсказка: ${JSON.stringify(notice.split("\n")[0])}`);
    }
    await context.close();
  }

  // ───────── D. Метрика выключена ─────────
  log("\nD. Метрика заблокирована (window.ym = undefined): запись в журнале сайта");
  {
    const { context, page, clicks } = await newPage(browser, 375, { ym: false });
    await open(page, "/tonirovka");
    check(await page.evaluate(() => window.ym === undefined), "window.ym должен быть undefined");
    for (const kind of ["phone", "whatsapp", "max"]) {
      const before = touches().length;
      clicks.length = 0;
      const written = page.waitForResponse((r) => r.url().endsWith("/api/contact-click"), { timeout: 5000 }).catch(() => null);
      await page.evaluate((k) => new Promise((resolve) => {
        const el = document.querySelector(`footer a[data-contact="${k}"]`);
        const stop = (e) => { e.preventDefault(); window.removeEventListener("click", stop); resolve(); };
        window.addEventListener("click", stop);
        el.click();
      }), kind);
      await written;
      await page.waitForTimeout(100);
      const rows = touches().slice(before);
      check(clicks.length === 1 && rows.length === 1, `без Метрики ${kind}: запросов ${clicks.length}, записей ${rows.length}`);
      log(`  ${kind.padEnd(9)} записей: ${rows.length} ${JSON.stringify(rows[0])}`);
    }
    await context.close();
  }

  // ───────── E. Квиз и форма: экран после заявки ─────────
  log("\nE. Квиз и форма на тестовой базе: экран после заявки");
  for (const width of [375, 1440]) {
    // Квиз на странице услуги: автомобиль из справочника, вариант, срок, канал Telegram
    {
      const { context, page } = await newPage(browser, width);
      await open(page, "/tonirovka");
      const quiz = page.locator("#quiz");
      await quiz.scrollIntoViewIfNeeded();
      await quiz.locator('input[aria-label="Марка и модель автомобиля"]').fill("Kia Rio");
      await page.waitForTimeout(600);
      await quiz.getByRole("option").first().or(quiz.locator("li button, [role=listbox] button").first()).first().click();
      await page.waitForTimeout(400);
      const picked = [];
      // шаг «что делаем» (если есть) и срок — первые варианты
      for (let i = 0; i < 3; i++) {
        if (await quiz.locator('input[aria-label="Телефон"]').isVisible().catch(() => false)) break;
        const option = quiz.locator('button[aria-pressed]').first();
        picked.push((await option.innerText()).split("\n")[0].trim());
        await option.click();
        await page.waitForTimeout(300);
        const next = quiz.getByRole("button", { name: "Далее", exact: true });
        if (await next.isVisible().catch(() => false)) { await next.click(); await page.waitForTimeout(300); }
      }
      await quiz.getByRole("button", { name: "Telegram" }).click();
      await quiz.locator('input[aria-label="Телефон"]').fill("+7 (919) 000-11-22");
      await resetCalls(page);
      await quiz.getByRole("button", { name: "Получить расчёт" }).click();
      const success = page.locator('[data-lead-success="quiz"]');
      await success.waitFor({ timeout: 15000 });
      const links = await success.locator("a[data-contact]").evaluateAll((els) => els.map((a) => ({ kind: a.dataset.contact, place: a.dataset.contactPlace, label: a.innerText.trim(), text: new URL(a.href).searchParams.get("text") || "" })));
      const tg = links.find((l) => l.kind === "telegram");
      check(Boolean(tg) && links.filter((l) => l.kind !== "phone").length === 1, `квиз ${width}: должна быть одна кнопка выбранного мессенджера (Telegram): ${JSON.stringify(links)}`);
      check(tg?.place === "success", `квиз ${width}: место кнопки ${tg?.place}`);
      check(tg?.text.includes("Kia Rio") && tg.text.includes(SERVICE_PHRASES.tonirovka), `квиз ${width}: в тексте нет услуги или автомобиля: ${tg?.text}`);
      for (const a of picked) check(tg?.text.toLowerCase().includes(a.toLowerCase().replace(/[.…]+$/, "")), `квиз ${width}: в тексте нет ответа «${a}»: ${tg?.text}`);
      check(!/919|000-11-22|0001122/.test(tg?.text ?? ""), `квиз ${width}: в тексте телефон`);
      const goalsAfter = (await goalCalls(page)).map((c) => c.target);
      check(goalsAfter.filter((g) => g === "quiz_success").length === 1 && !goalsAfter.some((g) => CONTACT_GOALS.includes(g)), `квиз ${width}: события после отправки ${goalsAfter}`);
      await success.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(shotDir, `quiz-success-${width}.png`) });
      log(`  квиз ${width}px: ответы ${JSON.stringify(["Kia Rio", ...picked])} · кнопка «${tg?.label}»`);
      log(`        текст: ${JSON.stringify(tg?.text)}`);
      log(`        события после отправки: ${goalsAfter.join(", ")}`);
      await context.close();
    }
    // Форма: сначала номер +7 686… (подсказка), затем верный номер
    {
      const { context, page } = await newPage(browser, width);
      await open(page, "/ustanovka-signalizacii/avtozapusk");
      const form = page.locator("form.ds-lead-form").first();
      await form.scrollIntoViewIfNeeded();
      const phone = form.locator('input[aria-label="Телефон"]');
      await phone.fill("+7 (686) 123-45-67");
      await page.waitForTimeout(1600);
      await form.locator('button[type="submit"]').click();
      const alert = form.locator('[role="alert"]');
      await page.waitForFunction((el) => el.textContent.trim().length > 0, await alert.elementHandle());
      const hint = (await alert.innerText()).trim();
      check(/^Проверьте номер/.test(hint), `форма ${width}: подсказка «${hint}»`);
      await page.screenshot({ path: path.join(shotDir, `phone-hint-${width}.png`) });
      log(`  форма ${width}px: номер +7 (686) 123-45-67 → «${hint}»`);
      await phone.fill("+7 (843) 000-11-22");
      await resetCalls(page);
      await form.locator('button[type="submit"]').click();
      const success = page.locator('[data-lead-success="form"]').first();
      await success.waitFor({ timeout: 15000 });
      const links = await success.locator("a[data-contact]").evaluateAll((els) => els.map((a) => ({ kind: a.dataset.contact, place: a.dataset.contactPlace, text: a.dataset.contactText || "" })));
      const phrase = SERVICE_PHRASES["ustanovka-signalizacii/avtozapusk"];
      check(links.some((l) => l.kind === "whatsapp") && links.some((l) => l.kind === "telegram"), `форма ${width}: нет кнопок мессенджеров: ${JSON.stringify(links)}`);
      for (const l of links) {
        check(l.place === "success" && l.text.includes(phrase), `форма ${width}: ${l.kind}: ${l.text}`);
        check(!/843|000-11-22/.test(l.text), `форма ${width}: в тексте телефон`);
      }
      const goalsAfter = (await goalCalls(page)).map((c) => c.target);
      check(goalsAfter.filter((g) => g === "form_success").length === 1 && !goalsAfter.some((g) => CONTACT_GOALS.includes(g)), `форма ${width}: события после отправки ${goalsAfter}`);
      // нажатие на экране после заявки — тоже ровно одно событие
      await resetCalls(page);
      await page.evaluate(() => new Promise((resolve) => {
        const el = document.querySelector('[data-lead-success="form"] a[data-contact="whatsapp"]');
        const stop = (e) => { e.preventDefault(); window.removeEventListener("click", stop); resolve(); };
        window.addEventListener("click", stop);
        el.click();
      }));
      const after = (await goalCalls(page)).filter((c) => CONTACT_GOALS.includes(c.target));
      check(after.length === 1 && after[0].params?.place === "success", `форма ${width}: нажатие на экране после заявки: ${JSON.stringify(after)}`);
      await success.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(shotDir, `form-success-${width}.png`) });
      log(`  форма ${width}px: кнопки ${links.map((l) => l.kind).join(", ")} · текст: ${JSON.stringify(links[0]?.text)}`);
      log(`        события после отправки: ${goalsAfter.join(", ")}; нажатие WhatsApp на экране после заявки: ${JSON.stringify(after[0])}`);
      await context.close();
    }
  }
  const saved = leads();
  log("\n  Заявки в тестовой базе (" + path.relative(root, leadsDir) + "/leads.db):");
  for (const l of saved) log("   ", JSON.stringify(l));
  check(saved.filter((l) => l.status === "new").length === 4, `ожидалось 4 принятые заявки (квиз и форма на двух ширинах), есть ${saved.filter((l) => l.status === "new").length}`);
  check(saved.every((l) => !l.tg_ok), "ни одна заявка не должна быть отмечена доставленной в Telegram");
  check(/Telegram not configured/.test(serverLog), "сервер должен был работать без токена Telegram");
  log(`  Telegram на стенде не настроен (в журнале сервера «Telegram not configured»): ${/Telegram not configured/.test(serverLog)}`);

  await browser.close();
} catch (e) {
  failures++;
  log("СБОЙ СЦЕНАРИЯ:", e?.stack || String(e));
} finally {
  server.kill("SIGTERM");
}
log(failures ? `\nИТОГ: ошибок ${failures}` : "\nИТОГ: все проверки пройдены, ошибок 0");
writeFileSync(path.join(outDir, "e2e-report.txt"), lines.join("\n") + "\n");
process.exit(failures ? 1 : 0);
