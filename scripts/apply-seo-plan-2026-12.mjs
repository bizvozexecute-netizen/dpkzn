/**
 * SEO-план декабря 2026 (DPK-33): правки услуг и новые статьи в базе контента.
 *
 *   node scripts/apply-seo-plan-2026-12.mjs            — применить
 *   CONTENT_DB_PATH=/path/to.db node scripts/…         — к другой базе
 *
 * Повторный запуск ничего не меняет. Перед первой правкой делается копия базы.
 * Меняются только: services.title, services.h1 (три услуги), начало одного
 * description, точечная замена и дополнение seo_text; статьи добавляются, если
 * такого slug ещё нет. Цены, гарантии и часы работы не трогаются. Если текст в
 * базе уже отредактирован вручную и исходный фрагмент не найден, замена
 * пропускается с предупреждением.
 */
import Database from "better-sqlite3";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const dbPath = process.env.CONTENT_DB_PATH || path.join(process.cwd(), "data", "detailing.db");
if (!existsSync(dbPath)) throw new Error(`Content database not found: ${dbPath}`);
const read = (name) => JSON.parse(readFileSync(path.join(process.cwd(), "data", name), "utf8"));
const plan = read("seo-plan-2026-12.json");
const articles = read("seo-articles-2026-12.json");

const db = new Database(dbPath, { fileMustExist: true });
db.pragma("busy_timeout = 5000");

const changes = [];
const warnings = [];
const getService = db.prepare("SELECT slug, title, h1, seo_description AS description, seo_text AS text FROM services WHERE slug = ?");

for (const [slug, edit] of Object.entries(plan.services)) {
  const row = getService.get(slug);
  if (!row) { warnings.push(`${slug}: услуги нет в базе`); continue; }
  const next = { ...row, text: row.text ?? "" };
  if (edit.title) next.title = edit.title;
  if (edit.h1) next.h1 = edit.h1;
  if (edit.descriptionPrefix && row.description) {
    const { from, to } = edit.descriptionPrefix;
    if (row.description.startsWith(from)) next.description = to + row.description.slice(from.length);
    else if (!row.description.startsWith(to)) warnings.push(`${slug}: description изменён вручную, начало не заменено`);
  }
  if (edit.replace) {
    const { from, to } = edit.replace;
    if (next.text.includes(from)) next.text = next.text.replace(from, to);
    else if (!next.text.includes(to)) warnings.push(`${slug}: фрагмент SEO-текста для замены не найден`);
  }
  if (edit.append && !next.text.includes(edit.append.marker)) next.text += edit.append.html;
  const fields = ["title", "h1", "description", "text"].filter((f) => next[f] !== row[f]);
  if (fields.length) changes.push({ slug, fields, next });
}

const existing = db.prepare("SELECT 1 FROM blog_posts WHERE slug = ?");
const pending = articles.filter((a) => !existing.get(a.slug));

if (changes.length || pending.length) {
  const backup = `${dbPath}.seo-plan-${Date.now()}.db`;
  await db.backup(backup);
  const update = db.prepare("UPDATE services SET title = @title, h1 = @h1, seo_description = @description, seo_text = @text WHERE slug = @slug");
  const insert = db.prepare("INSERT INTO blog_posts (slug, title, excerpt, content, image, category, date, is_featured) VALUES (@slug, @title, @excerpt, @content, @image, @category, @date, 0) ON CONFLICT(slug) DO NOTHING");
  db.transaction(() => {
    for (const c of changes) update.run(c.next);
    for (const a of pending) insert.run(a);
  })();
  for (const c of changes) console.log(`Услуга ${c.slug}: обновлено ${c.fields.join(", ")}`);
  console.log(`Статей добавлено: ${pending.length}. Копия базы: ${backup}`);
} else console.log("Правки уже применены; изменений нет.");
for (const w of warnings) console.warn(`Предупреждение — ${w}`);
db.close();
