/**
 * Сверка фактов до и после правок SEO-плана (DPK-33).
 *   BASE_DB=<база до правок> node scripts/check-seo-facts.mjs [отчёт.md]
 * Сравнивает базу до правок с текущей (data/detailing.db):
 *  1) все строки всех таблиц, кроме новых статей блога: что изменилось;
 *  2) «факты» — цены, гарантии, сроки в годах, часы работы, «угон» — не должны исчезать или меняться;
 *  3) в изменённых title, h1 и description не должно появиться фактов, которых там не было;
 *  4) каждый факт, добавленный в тексты страниц, должен уже быть на сайте (в базе до правок).
 * Код выхода 1 — если нарушено 2, 3 или 4.
 */
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const basePath = process.env.BASE_DB;
if (!basePath) { console.error("Нужна переменная BASE_DB — путь к базе до правок"); process.exit(2); }
const before = new Database(basePath, { readonly: true });
const after = new Database(process.env.CONTENT_DB_PATH || path.join(process.cwd(), "data", "detailing.db"), { readonly: true });

const SKIP = new Set(["admin_users", "blog_posts"]);
const HEAD_FIELDS = new Set(["services.title", "services.h1", "services.seo_description", "alarm_landings.meta_title", "alarm_landings.meta_description", "alarm_landings.h1"]);
const strip = (s) => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;| | /g, " ").replace(/\s+/g, " ");
const norm = (s) => s.toLowerCase().replace(/\s+/g, "").replace(/ё/g, "е").replace(/[—–]/g, "-");
const FACTS = [
  ["цена", /(?:от\s*)?\d[\d ]*\d\s*(?:₽|руб)/gi],
  ["гарантия", /гаранти[а-яё]*(?:\s+[а-яёa-z-]+){0,3}\s*(?:от\s*)?\d+(?:\s*(?:[-–—]|до)\s*\d+)?\s*(?:лет|года|год|месяц[а-я]*)?/gi],
  ["срок в годах", /(?:от\s*|до\s*|на\s*)?\d+(?:\s*(?:[-–—]|до)\s*\d+)?\s*(?:лет|года|год)(?![а-яё])/gi],
  ["часы работы", /\d{1,2}:\d{2}\s*[-–—]\s*\d{1,2}:\d{2}/g],
  ["угон", /гаранти[а-яё]*\s+от\s+угона/gi],
];
const factsOf = (text) => { const t = strip(text); const out = []; for (const [kind, re] of FACTS) for (const m of t.matchAll(re)) out.push(`${kind}: ${m[0].trim()}`); return out; };

const tables = after.prepare("select name from sqlite_master where type='table' and name not like 'sqlite_%' and name not like '\\_\\_%' escape '\\'").all().map((r) => r.name).filter((t) => !SKIP.has(t));
const lines = [];
const log = (s = "") => { lines.push(s); console.log(s); };
let errors = 0;
const fail = (s) => { errors++; log(`ОШИБКА: ${s}`); };

// Все факты сайта до правок (для проверки 4) — включая старые статьи блога.
const allBefore = [];
for (const t of [...tables, "blog_posts"]) for (const row of before.prepare(`select * from ${t}`).all()) for (const v of Object.values(row)) if (typeof v === "string") allBefore.push(norm(strip(v)));
const knownBefore = (fact) => { const n = norm(fact.replace(/^[^:]+:\s*/, "")); return allBefore.some((s) => s.includes(n)); };

log("# Сверка фактов до и после правок (DPK-33)");
log(`База до правок: ${basePath}. Таблиц сравнено: ${tables.length} (без admin_users и blog_posts).`);
log("");
log("## Изменённые поля");
let changed = 0;
const removedAll = [];
const addedAll = [];
for (const t of tables) {
  const key = after.prepare(`pragma table_info(${t})`).all().find((c) => c.pk)?.name ?? "key";
  const a = new Map(after.prepare(`select * from ${t}`).all().map((r) => [r[key], r]));
  const b = new Map(before.prepare(`select * from ${t}`).all().map((r) => [r[key], r]));
  if (a.size !== b.size) fail(`${t}: строк было ${b.size}, стало ${a.size}`);
  for (const [id, row] of a) {
    const old = b.get(id);
    if (!old) { fail(`${t}#${id}: новой строки не было в базе до правок`); continue; }
    for (const col of Object.keys(row)) {
      if (row[col] === old[col]) continue;
      changed++;
      const name = `${t}.${col}`;
      const label = `${name} [${row.slug ?? id}]`;
      const fb = factsOf(old[col]); const fa = factsOf(row[col]);
      const cb = new Map(); for (const f of fb) cb.set(norm(f), (cb.get(norm(f)) ?? 0) + 1);
      const ca = new Map(); for (const f of fa) ca.set(norm(f), (ca.get(norm(f)) ?? 0) + 1);
      const removed = fb.filter((f) => (ca.get(norm(f)) ?? 0) < cb.get(norm(f)));
      const added = fa.filter((f) => (cb.get(norm(f)) ?? 0) < ca.get(norm(f)));
      const short = HEAD_FIELDS.has(name) || String(row[col]).length < 200;
      log(`- ${label}${short ? `: «${old[col]}» → «${row[col]}»` : `: текст, было ${String(old[col]).length} знаков, стало ${String(row[col]).length}`}`);
      if (removed.length) { log(`  - исчезло: ${[...new Set(removed)].join("; ")}`); removedAll.push(...removed.map((f) => `${label}: ${f}`)); }
      if (added.length) { log(`  - добавлено: ${[...new Set(added)].join("; ")}`); addedAll.push(...added.map((f) => ({ label, f, head: HEAD_FIELDS.has(name) }))); }
    }
  }
}
log(`Изменённых полей: ${changed}.`);
log("");
log("## Итог");
for (const r of removedAll) fail(`факт исчез или изменён — ${r}`);
for (const x of addedAll.filter((x) => x.head)) fail(`новый факт в заголовке или описании — ${x.label}: ${x.f}`);
const unknown = addedAll.filter((x) => !x.head && !knownBefore(x.f));
for (const x of unknown) fail(`добавлен факт, которого не было на сайте, — ${x.label}: ${x.f}`);
log(`- Фактов исчезло или изменено: ${removedAll.length}.`);
log(`- Новых фактов в title, h1, description: ${addedAll.filter((x) => x.head).length}.`);
log(`- Фактов, добавленных в тексты страниц: ${addedAll.filter((x) => !x.head).length}; из них отсутствовали на сайте до правок: ${unknown.length}.`);
for (const k of ["work_hours", "working_hours", "hours", "schedule", "phone", "address"]) {
  const a = after.prepare("select value from settings where key = ?").get(k)?.value; const b = before.prepare("select value from settings where key = ?").get(k)?.value;
  if (a !== undefined || b !== undefined) log(`- Настройка ${k}: ${a === b ? "без изменений" : "ИЗМЕНЕНА"} («${a}»).`);
}
log(errors ? `Ошибок: ${errors}` : "Расхождений нет.");
if (process.argv[2]) fs.writeFileSync(process.argv[2], lines.join("\n") + "\n");
process.exit(errors ? 1 : 0);
