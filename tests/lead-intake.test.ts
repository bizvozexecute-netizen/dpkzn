// Приём заявок (/api/submit): проверка номера, длины полей, ловушка, частота, поток мусора.
// Работает только на тестовой базе во временной папке; отправка в Telegram подменена.
import { leadsDir as dir } from "./helpers/leads-env";
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import test, { after } from "node:test";
import { NextRequest } from "next/server";
import { createSubmitHandler, DEFAULT_LIMITS, DIGEST_WINDOW_MS } from "../src/lib/lead-intake";
import { leadsDb } from "../src/lib/db/leads";

const db = leadsDb.$client;
after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });

interface Row { phone: string | null; status: string; suspicious: string | null; tg_ok: number | null; source: string | null }
const rows = () => db.prepare("SELECT phone,status,suspicious,tg_ok,source FROM leads ORDER BY id").all() as Row[];
const clear = () => db.exec("DELETE FROM leads");

const isDigest = (text: string) => /на проверке, откройте админку/.test(text);

function setup(limits = DEFAULT_LIMITS) {
  /** Сообщения о заявках (и «photos») — как раньше */
  const sent: string[] = [];
  /** Сводные сообщения об отложенных заявках */
  const digests: string[] = [];
  /** Всё, что ушло бы в Telegram, с временем отправки */
  const calls: { at: number; text: string }[] = [];
  let clock = Date.parse("2026-12-15T10:00:00Z");
  let telegramUp = true;
  let timers: { at: number; run: () => void }[] = [];
  const POST = createSubmitHandler({
    limits,
    now: () => clock,
    schedule: (run, delayMs) => { timers.push({ at: clock + delayMs, run }); },
    sendTelegramMessage: async (_token, options) => {
      if (!telegramUp) return { ok: false, status: 502, error: "test: telegram down" };
      calls.push({ at: clock, text: options.text });
      (isDigest(options.text) ? digests : sent).push(options.text);
      return { ok: true, status: 200 };
    },
    sendTelegramPhotos: async () => { sent.push("photos"); return { ok: true, status: 200 }; },
  });
  const send = async (body: Record<string, unknown>, headers: Record<string, string>) => {
    const res = await POST(new NextRequest("http://localhost/api/submit", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }));
    return { status: res.status, json: await res.json() as { success?: boolean; error?: string; details?: { fieldErrors?: Record<string, string[]> } } };
  };
  const post = (body: Record<string, unknown>, ip = "203.0.113.10", headers: Record<string, string> = {}) =>
    send(body, { "x-real-ip": ip, host: "localhost", origin: "http://localhost", ...headers });
  /** Сдвинуть часы и выполнить отложенные вызовы, срок которых настал */
  const tick = async (ms: number) => {
    clock += ms;
    const due = timers.filter((t) => t.at <= clock);
    timers = timers.filter((t) => t.at > clock);
    for (const t of due) t.run();
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { post, send, sent, digests, calls, tick, timers: () => timers.length, telegram: (up: boolean) => { telegramUp = up; } };
}

/** Заявка такая, какой её шлёт форма сайта (src/lib/form-submit.ts) */
const lead = (over: Record<string, unknown> = {}) => ({
  phone: "+79196449393", source: "quiz:ppf", service: "Антигравийная плёнка (PPF) в Казани", carBrand: "Kia Rio",
  channel: "WhatsApp", page: "/ppf", timestamp: "2026-12-15T10:00:00.000Z", utm: {}, attribution: { touch_source: "none" }, ...over,
});

test("нормальная заявка проходит: запись в базе, одно сообщение в Telegram", async () => {
  clear();
  const { post, sent } = setup();
  const res = await post(lead());
  assert.equal(res.status, 200);
  assert.equal(res.json.success, true);
  assert.equal(sent.length, 1);
  assert.match(sent[0], /\+79196449393/);
  assert.deepEqual(rows(), [{ phone: "+79196449393", status: "new", suspicious: null, tg_ok: 1, source: "quiz:ppf" }]);
  console.log("нормальная заявка: 200, Telegram 1, статус new");
});

test("неверный номер: отказ 400 с подсказкой «Проверьте номер», в Telegram ничего", async () => {
  clear();
  const { post, sent } = setup();
  for (const phone of ["+7 (686) 123-45-67", "+7 919 644-93-9", "+7 919 644-93-933", "+7 919 abc-93-93"]) {
    const res = await post(lead({ phone }));
    assert.equal(res.status, 400, phone);
    assert.match(res.json.error ?? "", /^Проверьте номер/, phone);
    assert.match(res.json.details?.fieldErrors?.phone?.[0] ?? "", /^Проверьте номер/, phone);
    console.log(`${phone.padEnd(20)} → 400 «${res.json.error}»`);
  }
  assert.equal(sent.length, 0);
  assert.ok(rows().every((r) => r.status === "suspicious" && r.suspicious === "invalid_phone" && r.tg_ok === 0));
  assert.equal(rows().length, 4, "попытки не пропали");
});

test("слишком длинные поля и недопустимый источник: отказ 400 с понятной подсказкой", async () => {
  clear();
  const { post, sent } = setup();
  const cases: [string, Record<string, unknown>][] = [
    ["имя 500 знаков", { name: "я".repeat(500) }],
    ["марка 2000 знаков", { carBrand: "x".repeat(2000) }],
    ["100 услуг", { services: Array.from({ length: 100 }, (_, i) => `услуга ${i}`) }],
    ["источник со ссылкой", { source: "http://spam.example/?q=1" }],
    ["источник с пробелами", { source: "Купить дёшево" }],
    ["неизвестный канал", { channel: "Viber <script>" }],
  ];
  for (const [name, over] of cases) {
    const res = await post(lead(over));
    assert.equal(res.status, 400, name);
    assert.ok((res.json.error ?? "").length > 20 && !/validation/i.test(res.json.error ?? ""), `${name}: подсказка «${res.json.error}»`);
    console.log(`${name.padEnd(24)} → 400 «${res.json.error}»`);
  }
  assert.equal(sent.length, 0);
  assert.ok(rows().every((r) => r.suspicious === "invalid_fields" && (r.source ?? "").length <= 60));
});

test("скрытое поле: боту — «успех», в Telegram ничего, запись с пометкой", async () => {
  clear();
  const { post, sent } = setup();
  const res = await post(lead({ website: "https://spam.example" }));
  assert.equal(res.status, 200);
  assert.equal(res.json.success, true);
  assert.equal(sent.length, 0);
  assert.deepEqual(rows().map((r) => [r.status, r.suspicious]), [["suspicious", "honeypot"]]);
  console.log("ловушка: 200 success, Telegram 0, статус suspicious/honeypot");
});

test("ограничение частоты: лишние заявки с адреса и на номер — 429 с подсказкой, запись сохранена", async () => {
  clear();
  const { post, sent, tick } = setup();
  for (let i = 0; i < DEFAULT_LIMITS.perIp; i++) assert.equal((await post(lead({ phone: `+7919000000${i}` }))).status, 200);
  const over = await post(lead({ phone: "+79190000099" }));
  assert.equal(over.status, 429);
  assert.match(over.json.error ?? "", /позвоните/);
  assert.equal(sent.length, DEFAULT_LIMITS.perIp);
  assert.equal(rows().at(-1)?.suspicious, "rate_ip");
  // один номер с разных адресов
  for (let i = 0; i < DEFAULT_LIMITS.perPhone; i++) assert.equal((await post(lead({ phone: "+78432000000" }), `198.51.100.${i}`)).status, 200);
  const samePhone = await post(lead({ phone: "+78432000000" }), "198.51.100.200");
  assert.equal(samePhone.status, 429);
  assert.equal(rows().at(-1)?.suspicious, "rate_phone");
  // через 10 минут тот же человек снова может отправить
  await tick(DEFAULT_LIMITS.windowMs + 1000);
  assert.equal((await post(lead({ phone: "+79190000099" }))).status, 200);
  console.log(`частота: ${DEFAULT_LIMITS.perIp} с адреса и ${DEFAULT_LIMITS.perPhone} на номер за 10 минут, дальше 429 «${over.json.error}»`);
});

test("атака вида 10.12: поток автоматических отправок — в Telegram ни одной заявки, одно сводное сообщение, записи помечены", async () => {
  clear();
  const { post, sent, digests } = setup();
  // Модель атаки: скрипт шлёт заявки прямо в /api/submit, минуя форму сайта —
  // случайные номера (в том числе +7 686…), разные адреса, заполненное скрытое поле у части запросов.
  let n = 0;
  for (let i = 0; i < 60; i++) {
    const ip = `192.0.2.${i % 30}`;
    const kind = i % 3;
    const body = kind === 0
      ? { phone: `+7 (686) ${String(1000000 + i).slice(1, 4)}-${String(i).padStart(2, "0")}-00`, name: "test", source: "quiz" } // неверный код
      : kind === 1
        ? { phone: `+7919${String(1000000 + i)}`, name: "test", source: "quiz" } // номер верный, но запрос не от формы: нет page и timestamp
        : lead({ phone: `+7919${String(2000000 + i)}`, website: "http://x.example" }); // бот заполнил скрытое поле
    const res = await post(body, ip, kind === 1 ? {} : { origin: "http://localhost" });
    assert.notEqual(res.status, 500);
    n++;
  }
  // тот же поток, но с чужого сайта (браузер ставит sec-fetch-site: cross-site) и с полями формы
  for (let i = 0; i < 20; i++) {
    await post(lead({ phone: `+7919${String(3000000 + i)}` }), `192.0.2.${100 + i}`, { origin: "https://evil.example", "sec-fetch-site": "cross-site" });
    n++;
  }
  const saved = rows();
  assert.equal(sent.length, 0, "в Telegram не ушло ни одной заявки");
  // 40 запросов с верным номером отложены как not_from_form: владелец получает ОДНО сводное сообщение
  assert.equal(digests.length, 1, "сводное сообщение одно на весь поток");
  assert.doesNotMatch(digests[0], /\+?7\d{10}|test|Kia|quiz/, "в сводном сообщении нет данных заявок");
  assert.equal(saved.length, n, "ни одна запись не пропала");
  assert.ok(saved.every((r) => r.status === "suspicious" && r.suspicious && r.tg_ok === 0));
  const byReason = Object.fromEntries([...new Set(saved.map((r) => r.suspicious))].map((k) => [k, saved.filter((r) => r.suspicious === k).length]));
  console.log(`атака: запросов ${n}, заявок в Telegram ${sent.length}, сводных сообщений ${digests.length}, записей «подозрительная» ${saved.length}:`, JSON.stringify(byReason));
  const journal = readFileSync(path.join(dir, "leads.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.ok(journal.filter((j) => j.suspicious).length >= n, "журнал leads.jsonl тоже хранит подозрительные");
});

test("поток заявок, неотличимых от формы: в Telegram не больше общего порога, остальное помечено flood", async () => {
  clear();
  const limits = { ...DEFAULT_LIMITS, global: 8 };
  const { post, sent } = setup(limits);
  let rejected = 0;
  for (let i = 0; i < 40; i++) {
    const res = await post(lead({ phone: `+7919${String(4000000 + i)}` }), `203.0.113.${i}`);
    if (res.status === 429) { rejected++; assert.match(res.json.error ?? "", /позвоните/); }
  }
  assert.equal(sent.length, limits.global);
  assert.equal(rejected, 40 - limits.global);
  assert.equal(rows().filter((r) => r.suspicious === "flood").length, 40 - limits.global);
  console.log(`поток «как с формы»: 40 заявок, в Telegram ${sent.length} (порог ${limits.global}), помечено flood ${rejected}`);
});

test("route.ts отдаёт этот же обработчик", () => {
  const route = readFileSync(new URL("../src/app/api/submit/route.ts", import.meta.url), "utf8");
  assert.match(route, /export const POST = createSubmitHandler\(\)/);
});

test("досылка в Telegram (scripts/telegram-retry.mjs) пропускает подозрительные заявки", () => {
  const retry = readFileSync(new URL("../scripts/telegram-retry.mjs", import.meta.url), "utf8");
  assert.match(retry, /WHERE origin = 'site' AND status != 'suspicious'/);
});

// ── DPK-39: сводное сообщение об отложенных заявках с верным номером ──

/** Личные данные заявок из тестов ниже: ничего из этого не должно попасть в сводное сообщение */
const PRIVATE = /\+?[78]\d{10}|919|843|Марат|Kia|Rio|PPF|плёнк|quiz|комментари|photo|фото|utm/i;

test("сводное сообщение: заявки с верным номером, отложенные по not_from_form, rate_ip, rate_phone и flood", async () => {
  clear();
  const limits = { ...DEFAULT_LIMITS, perIp: 2, perPhone: 2, global: 6 };
  const { post, sent, digests, calls, tick } = setup(limits);
  const person = { name: "Марат", carBrand: "Kia Rio" };
  // 1. not_from_form: номер верный, но нет page и timestamp
  assert.equal((await post({ phone: "+79191110001", ...person, source: "quiz" }, "198.51.100.1")).status, 200);
  assert.equal(digests.length, 1, "первая отложенная заявка — сообщение сразу");
  assert.match(digests[0], /^⚠️ 1 заявка на проверке, откройте админку/);
  // 2. rate_ip: третья заявка с одного адреса
  for (let i = 0; i < 2; i++) assert.equal((await post(lead({ phone: `+7919222000${i}`, ...person }), "198.51.100.2")).status, 200);
  assert.equal((await post(lead({ phone: "+79192220009", ...person }), "198.51.100.2")).status, 429);
  // 3. rate_phone: третья заявка на один номер с разных адресов
  for (let i = 0; i < 2; i++) assert.equal((await post(lead({ phone: "+78432000000", ...person }), `198.51.100.1${i}`)).status, 200);
  assert.equal((await post(lead({ phone: "+78432000000", ...person }), "198.51.100.19")).status, 429);
  // 4. flood: общий порог (6 принятых) исчерпан
  for (let i = 0; i < 2; i++) assert.equal((await post(lead({ phone: `+7919333000${i}`, ...person }), `198.51.100.3${i}`)).status, 200);
  assert.equal((await post(lead({ phone: "+79193330009", ...person }), "198.51.100.39")).status, 429);
  // неверный номер и ловушка в сводку не входят
  await post(lead({ phone: "+7 (686) 123-45-67" }), "198.51.100.40");
  await post(lead({ phone: "+79194440000", website: "http://x.example" }), "198.51.100.41");

  const reasons = rows().filter((r) => r.status === "suspicious").map((r) => r.suspicious);
  assert.deepEqual(reasons, ["not_from_form", "rate_ip", "rate_phone", "flood", "invalid_phone", "honeypot"]);
  assert.equal(sent.length, 6, "обычные заявки ушли как раньше");
  assert.equal(digests.length, 1, "в том же окне второго сообщения нет");
  // окно прошло — одно сообщение об остальных трёх
  await tick(DIGEST_WINDOW_MS);
  assert.equal(digests.length, 2);
  assert.match(digests[1], /^⚠️ 3 заявки на проверке, откройте админку/);
  for (const text of digests) {
    assert.doesNotMatch(text, PRIVATE, "в сводном сообщении личные данные");
    assert.match(text, /https:\/\/dpkzn\.ru\/admin\/leads/);
  }
  assert.ok(rows().filter((r) => r.status === "suspicious").every((r) => r.tg_ok === 0), "отложенные заявки не отмечены доставленными");
  assert.equal(calls.filter((c) => isDigest(c.text)).length, 2);
  console.log(`отложено: ${reasons.join(", ")}`);
  for (const text of digests) console.log("сводное сообщение:", JSON.stringify(text));
});

test("сводное сообщение не чаще раза в 10 минут: поток за окно — одно сообщение, после окна — следующее", async () => {
  clear();
  const { post, digests, calls, tick, timers } = setup();
  const start = Date.parse("2026-12-15T10:00:00Z");
  // поток: 300 отложенных заявок с верными номерами за 9 минут
  for (let i = 0; i < 300; i++) {
    await post({ phone: `+7919${String(5000000 + i)}`, name: "Марат", source: "quiz" }, `192.0.2.${i % 200}`);
    if (i % 10 === 9) await tick(18000);
  }
  assert.equal(digests.length, 1, "за первое окно — ровно одно сообщение");
  assert.match(digests[0], /^⚠️ 1 заявка на проверке/);
  assert.equal(timers(), 1, "отложенная отправка одна, а не по одной на заявку");
  // окно закончилось — второе сообщение обо всех остальных
  await tick(60000);
  assert.equal(digests.length, 2);
  assert.match(digests[1], /^⚠️ 299 заявок на проверке/);
  // ещё одна заявка сразу после — ждёт своего окна
  await post({ phone: "+79195009999", source: "quiz" }, "192.0.2.201");
  assert.equal(digests.length, 2);
  await tick(DIGEST_WINDOW_MS - 1000);
  assert.equal(digests.length, 2);
  await tick(1000);
  assert.equal(digests.length, 3);
  assert.match(digests[2], /^⚠️ 1 заявка на проверке/);
  // тишина — сообщений больше нет
  await tick(DIGEST_WINDOW_MS * 3);
  assert.equal(digests.length, 3);
  // после паузы заявка сообщает о себе сразу
  await post({ phone: "+79195009998", source: "quiz" }, "192.0.2.202");
  assert.equal(digests.length, 4);
  const times = calls.filter((c) => isDigest(c.text)).map((c) => c.at);
  for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= DIGEST_WINDOW_MS, "между сообщениями меньше 10 минут");
  for (const text of digests) assert.doesNotMatch(text, PRIVATE);
  console.log(`302 отложенные заявки → сообщений ${digests.length}, минуты от начала: ${times.map((t) => Math.round((t - start) / 60000)).join(", ")}`);
});

test("сводное сообщение: Telegram недоступен — повтор не раньше чем через окно, счёт не теряется", async () => {
  clear();
  const { post, digests, tick, telegram } = setup();
  telegram(false);
  for (let i = 0; i < 5; i++) await post({ phone: `+7919600000${i}`, source: "quiz" }, `192.0.2.${i}`);
  assert.equal(digests.length, 0);
  telegram(true);
  await tick(DIGEST_WINDOW_MS);
  assert.equal(digests.length, 1);
  assert.match(digests[0], /^⚠️ 5 заявок на проверке/);
  console.log("Telegram недоступен: через окно ушло одно сообщение «5 заявок на проверке»");
});

test("Origin: с www, без www, без заголовка и null — живая заявка с сайта проходит обычным путём", async () => {
  clear();
  const { send, sent, digests } = setup();
  const variants: [string, Record<string, string>][] = [
    ["https://dpkzn.ru", { origin: "https://dpkzn.ru", host: "dpkzn.ru", "sec-fetch-site": "same-origin" }],
    ["https://www.dpkzn.ru", { origin: "https://www.dpkzn.ru", host: "www.dpkzn.ru", "sec-fetch-site": "same-origin" }],
    ["www → без www (same-site)", { origin: "https://www.dpkzn.ru", host: "dpkzn.ru", "sec-fetch-site": "same-site" }],
    ["Origin с www, Host внутренний (за nginx)", { origin: "https://www.dpkzn.ru", host: "127.0.0.1:3000" }],
    ["заголовка нет", { host: "dpkzn.ru" }],
    ["заголовка нет, старый браузер без sec-fetch-site", {}],
    ["null", { origin: "null", host: "dpkzn.ru", "sec-fetch-site": "same-origin" }],
    ["null без sec-fetch-site", { origin: "null" }],
  ];
  let i = 0;
  for (const [name, headers] of variants) {
    const phone = `+7919700000${i}`;
    const res = await send(lead({ phone }), { "x-real-ip": `203.0.113.${50 + i}`, ...headers });
    assert.equal(res.status, 200, name);
    assert.equal(res.json.success, true, name);
    const saved = rows().at(-1);
    assert.deepEqual([saved?.phone, saved?.status, saved?.suspicious, saved?.tg_ok], [phone, "new", null, 1], name);
    assert.match(sent.at(-1) ?? "", /Новая заявка с сайта/, name);
    console.log(`Origin: ${name.padEnd(46)} → 200, статус new, в Telegram отправлена`);
    i++;
  }
  assert.equal(sent.length, variants.length);
  assert.equal(digests.length, 0, "ни одна не ушла в отложенные");
  assert.equal(rows().filter((r) => r.suspicious).length, 0);
});
