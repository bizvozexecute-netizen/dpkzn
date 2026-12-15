// Тексты для кнопок WhatsApp / Telegram / MAX: по всем услугам и общим страницам.
// Запуск: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  buildDraft, cleanAnswer, contactHref, draftFromHref, serviceKeyForPath,
  GENERAL_DRAFT, GENERAL_SERVICE, SERVICE_PHRASES,
} from "../src/lib/contact-draft";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const seed = read("../src/lib/db/seed.ts");
// Услуги — из сида (до блока статей блога), посадочные сигнализаций — из миграции
const serviceSlugs = [...seed.slice(0, seed.indexOf("kak-vybrat-ppf-plenku")).matchAll(/^ {4}slug: "([a-z0-9-]+)"/gm)].map((m) => m[1]);
const alarmSlugs = [...read("../drizzle/0005_alarm_landings.sql").matchAll(/^\('([a-z-]+)',1/gm)].map((m) => m[1]);
const servicePaths = [...serviceSlugs.map((s) => `/${s}`), ...alarmSlugs.map((s) => `/ustanovka-signalizacii/${s}`)];
const generalPaths = ["/", "/contacts", "/blog", "/blog/kak-vybrat-ppf-plenku", "/portfolio", "/portfolio/bmw-x5-ppf", "/about", "/privacy"];

const WA = "https://wa.me/79196449393";
const TG = "https://t.me/+79196449393";
const MAX = "https://max.ru/u/f9LHodD0cOJb1nvCzhGOn7VrR1YECugldH9tgKkPSFiRv5Jon9WWQ07xkF4";

/** В тексте нет цены, ₽, телефона, e-mail */
function assertClean(text: string, where: string) {
  assert.doesNotMatch(text, /₽|руб|\d[\d\s]*тыс/i, `${where}: цена в тексте`);
  assert.doesNotMatch(text, /\d{5,}|\+7|8\s?\(?\d{3}/, `${where}: телефон в тексте`);
  assert.doesNotMatch(text, /@/, `${where}: e-mail в тексте`);
  assert.doesNotMatch(text, /гаранти|бесплатн|скидк|акци/i, `${where}: обещание в тексте`);
  assert.ok(text.length <= 220, `${where}: текст длиннее 220 знаков (${text.length})`);
}

test("список услуг прочитан: 19 услуг и 4 посадочные сигнализаций", () => {
  assert.equal(serviceSlugs.length, 19);
  assert.equal(alarmSlugs.length, 4);
});

test("у каждой страницы услуги свой текст: WhatsApp и Telegram несут название услуги", () => {
  const seen = new Map<string, string>();
  for (const path of servicePaths) {
    const key = serviceKeyForPath(path);
    assert.notEqual(key, GENERAL_SERVICE, `${path}: услуга не распознана`);
    const phrase = SERVICE_PHRASES[key];
    assert.ok(!seen.has(phrase), `${path}: фраза «${phrase}» уже у ${seen.get(phrase)}`);
    seen.set(phrase, path);
    const text = buildDraft(key);
    for (const [name, base] of [["WhatsApp", WA], ["Telegram", TG]] as const) {
      const href = contactHref(name === "WhatsApp" ? "whatsapp" : "telegram", base, text);
      assert.ok(href.startsWith(`${base}?text=`), `${path} ${name}: ${href}`);
      assert.doesNotMatch(href.slice(base.length), /\+/, `${path} ${name}: пробел закодирован плюсом`);
      const decoded = draftFromHref(href);
      assert.equal(decoded, text);
      assert.ok(decoded.includes(phrase), `${path} ${name}: нет «${phrase}»`);
    }
    assert.equal(contactHref("max", MAX, text), MAX, "ссылка MAX не меняется — текст копируется");
    assertClean(text, path);
    console.log(`${path.padEnd(44)} ${text}`);
  }
});

test("общие страницы: общий текст без названия услуги", () => {
  for (const path of generalPaths) {
    const key = serviceKeyForPath(path);
    assert.equal(key, GENERAL_SERVICE, path);
    const text = draftFromHref(contactHref("whatsapp", WA, buildDraft(key)));
    assert.equal(text, GENERAL_DRAFT);
    for (const phrase of Object.values(SERVICE_PHRASES)) assert.ok(!text.includes(phrase), `${path}: в общем тексте «${phrase}»`);
    assertClean(text, path);
    console.log(`${path.padEnd(44)} ${text}`);
  }
});

test("ответы квиза попадают в текст, личные данные и цены — нет", () => {
  const text = buildDraft("ustanovka-signalizacii/avtozapusk", { car: "Kia Rio" });
  assert.equal(text, "Здравствуйте! Интересует установка автосигнализации с автозапуском, Kia Rio. Сколько стоит и когда можно записаться?");
  const quiz = buildDraft("ppf", { car: "BMW X5", options: ["Капот", "Фары — от 15 000 ₽", "+7 919 644-93-93", "ivan@mail.ru"], urgency: "На этой неделе" });
  assert.ok(quiz.includes("Капот") && quiz.includes("Фары") && quiz.includes("BMW X5") && quiz.includes("на этой неделе"), quiz);
  assertClean(quiz, "квиз");
  console.log("квиз /ppf:".padEnd(44), quiz);
  const home = buildDraft(GENERAL_SERVICE, { car: "Toyota Camry", options: ["Полировка кузова"] });
  assert.ok(home.includes("Полировка кузова") && home.includes("Toyota Camry"), home);
  console.log("квиз на главной:".padEnd(44), home);
});

test("cleanAnswer вырезает цену, телефон и почту", () => {
  assert.equal(cleanAnswer("Полная оклейка — от 150 000 ₽"), "Полная оклейка");
  assert.equal(cleanAnswer("звоните 8 (919) 644-93-93"), "звоните");
  assert.equal(cleanAnswer("a@b.ru Капот"), "Капот");
});
