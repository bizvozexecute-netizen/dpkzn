/**
 * Проверка новых статей SEO-плана (DPK-33): data/seo-articles-2026-12.json.
 *   BASE_DB=<база до правок> node scripts/check-seo-articles.mjs [отчёт.md]
 * По каждой статье: структура (h2/h3), ссылки на услуги, призыв к заявке (ссылка на расчёт и телефон),
 * изображение есть в репозитории, внешних изображений и ссылок нет, служебных пометок нет.
 * Факты о студии (цены, гарантии, сроки в годах, часы работы, телефон, адрес) должны быть на сайте до правок.
 * Для статей про сигнализации выводятся все предложения со словами о ремонте, диагностике и настройке —
 * студия не должна обещать эти услуги.
 * Код выхода 1 — при любом нарушении.
 */
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const articles = JSON.parse(fs.readFileSync("data/seo-articles-2026-12.json", "utf8"));
const basePath = process.env.BASE_DB;
if (!basePath) { console.error("Нужна переменная BASE_DB — путь к базе до правок"); process.exit(2); }
const before = new Database(basePath, { readonly: true });
const now = new Database(process.env.CONTENT_DB_PATH || path.join(process.cwd(), "data", "detailing.db"), { readonly: true });

const strip = (s) => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;| | /g, " ").replace(/\s+/g, " ").trim();
const norm = (s) => s.toLowerCase().replace(/\s+/g, "").replace(/ё/g, "е").replace(/[—–]/g, "-");
const site = [];
for (const t of before.prepare("select name from sqlite_master where type='table' and name not like 'sqlite_%' and name not in ('admin_users','blog_posts')").all())
  for (const row of before.prepare(`select * from ${t.name}`).all()) for (const v of Object.values(row)) if (typeof v === "string") site.push(norm(strip(v)));
const onSite = (text) => site.some((s) => s.includes(norm(text)));
const settings = Object.fromEntries(before.prepare("select key, value from settings").all().map((r) => [r.key, r.value]));
const services = new Set(now.prepare("select slug from services where is_active = 1").all().map((r) => `/${r.slug}`));
const landings = new Set(now.prepare("select slug from alarm_landings where is_active = 1").all().map((r) => `/ustanovka-signalizacii/${r.slug}`));
const posts = new Set(now.prepare("select slug from blog_posts").all().map((r) => `/blog/${r.slug}`));

const FACTS = [
  ["цена", /(?:от\s*)?\d[\d ]*\d\s*(?:₽|руб)/gi],
  ["гарантия", /гаранти[йяюи](?![а-яё])[^.!?]*/gi],
  ["срок в годах", /\d+(?:\s*(?:[-–—]|до)\s*\d+)?\s*(?:лет|года|год)(?![а-яё])/gi],
  ["часы работы", /\d{1,2}:\d{2}/g],
  ["телефон", /\+7[\d\s()-]{10,}/g],
  ["адрес", /(?:пр-т|ул\.|проспект|улица)[^.!?]*/gi],
];
const STUDIO_PROMISE = /(ремонт|диагност|почин|чиним|перепрошив|настро(?:им|йк[ау] у нас)|привяж(?:ем|у))/i;
const MARKS = /\[[^\]]*(цена|лет|N)[^\]]*\]|TODO|нужен ответ владельца|lorem/i;

const lines = ["# Проверка новых статей (DPK-33)", "", `Статей: ${articles.length}. Порядок в файле и по датам: ${articles.map((a) => `${a.category} ${a.date}`).join("; ")}.`, ""];
let errors = 0;
const fail = (s) => { errors++; lines.push(`- ОШИБКА: ${s}`); };
const alarmFirst = articles.findIndex((a) => a.category !== "Охранные системы");
if (articles.length < 6 || articles.length > 10) fail(`статей ${articles.length}, нужно от 6 до 10`);
if (articles.slice(alarmFirst).some((a) => a.category === "Охранные системы") || articles.slice(0, alarmFirst).some((a) => a.date < articles[alarmFirst].date)) fail("статьи про сигнализации идут не первыми");

for (const a of articles) {
  lines.push(`## /blog/${a.slug}`, `- Заголовок: ${a.title} (${a.category}, ${a.date}); текст ${strip(a.content).length} знаков.`);
  const h2 = [...a.content.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((m) => strip(m[1]));
  const h3 = [...a.content.matchAll(/<h3[^>]*>(.*?)<\/h3>/g)].length;
  lines.push(`- Структура: h2 — ${h2.length}, h3 — ${h3}: ${h2.join(" · ")}.`);
  if (h2.length < 3) fail(`${a.slug}: меньше трёх h2`);
  const hrefs = [...new Set([...a.content.matchAll(/href="([^"]+)"/g)].map((m) => m[1]))];
  const ext = hrefs.filter((h) => !h.startsWith("/") && !h.startsWith("tel:"));
  const pages = hrefs.filter((h) => h.startsWith("/")).map((h) => h.split("#")[0]);
  const toServices = [...new Set(pages.filter((h) => services.has(h) || landings.has(h)))];
  const toPosts = pages.filter((h) => posts.has(h));
  const unknown = pages.filter((h) => !services.has(h) && !landings.has(h) && !posts.has(h));
  lines.push(`- Ссылки на услуги: ${toServices.join(", ") || "нет"}; на статьи: ${toPosts.join(", ") || "нет"}.`);
  if (!toServices.length) fail(`${a.slug}: нет ссылок на услуги`);
  if (unknown.length) fail(`${a.slug}: ссылки на несуществующие страницы — ${unknown.join(", ")}`);
  if (ext.length) fail(`${a.slug}: внешние ссылки — ${ext.join(", ")}`);
  const cta = hrefs.find((h) => /#quiz$/.test(h));
  const phone = /\+7 \(919\) 644-93-93/.test(a.content);
  lines.push(`- Призыв к заявке: ${cta ? `ссылка на расчёт ${cta}` : "НЕТ ссылки на расчёт"}; телефон ${phone ? "есть" : "НЕТ"}.`);
  if (!cta || !phone) fail(`${a.slug}: нет призыва к заявке`);
  const imgs = [a.image, ...[...a.content.matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1])].filter(Boolean);
  for (const img of imgs) {
    const ok = img.startsWith("/") && fs.existsSync(path.join("public", img));
    lines.push(`- Изображение ${img}: ${ok ? "файл есть в репозитории (public)" : "НЕТ ФАЙЛА"}.`);
    if (!ok) fail(`${a.slug}: изображения ${img} нет в репозитории`);
  }
  const text = `${a.title}. ${a.excerpt}. ${strip(a.content)}`;
  if (MARKS.test(text)) fail(`${a.slug}: служебная пометка в тексте`);
  const facts = [];
  for (const [kind, re] of FACTS) for (const m of text.matchAll(re)) facts.push([kind, m[0].trim()]);
  const seen = new Set();
  for (const [kind, f] of facts) {
    if (seen.has(kind + f)) continue; seen.add(kind + f);
    let ok;
    if (kind === "телефон") ok = f.replace(/\D/g, "") === String(settings.phone).replace(/\D/g, "");
    else if (kind === "адрес") ok = norm(settings.address).includes(norm(f.replace(/^.*?(пр-т)/, "$1"))) || norm(f).includes(norm(settings.address));
    else if (kind === "гарантия" || kind === "часы работы") ok = false; // гарантий и часов в статьях быть не должно
    else ok = onSite(f);
    lines.push(`- Факт (${kind}): «${f}» — ${ok ? (kind === "телефон" || kind === "адрес" ? "совпадает с настройками сайта" : "есть на сайте до правок") : "НЕТ НА САЙТЕ"}.`);
    if (!ok) fail(`${a.slug}: факт «${f}» (${kind}) не подтверждён данными сайта`);
  }
  if (!facts.some(([k]) => k === "гарантия" || k === "часы работы" || k === "срок в годах")) lines.push("- Гарантий, сроков в годах и часов работы в статье нет.");
  if (a.category === "Охранные системы") {
    const sentences = strip(a.content).split(/(?<=[.!?])\s+/).filter((s) => STUDIO_PROMISE.test(s));
    lines.push(`- Предложения о ремонте, диагностике и настройке (${sentences.length}) — для вычитки:`);
    for (const s of sentences) lines.push(`  - «${s}»`);
    const promise = sentences.filter((s) => /(мы|наш[аеи]?|студи[яи]|у нас|detailing place)[^.]*?(ремонт|диагност|почин|чиним|перепрошив)/i.test(s) || /(отремонтируем|починим|продиагностируем|настроим ваш|привяжем)/i.test(s));
    if (promise.length) fail(`${a.slug}: похоже на обещание ремонта или настройки — ${promise.join(" | ")}`);
  }
  lines.push("");
}
lines.push(errors ? `Ошибок: ${errors}` : "Нарушений нет.");
console.log(lines.join("\n"));
if (process.argv[2]) fs.writeFileSync(process.argv[2], lines.join("\n") + "\n");
process.exit(errors ? 1 : 0);
