// Справка для маркетолога: что входит в стартовую цену, сроки и гарантии —
// только то, что уже лежит в БД сайта (пакеты, состав, FAQ, SEO-текст, УТП).
// Ничего не додумывает: если факта нет, пишет «нет в данных».
// Запуск: node scripts/report-price-facts.mjs [путь к БД] > отчёт.md
import Database from "better-sqlite3";

const db = new Database(process.argv[2] || "data/detailing.db", { readonly: true });
const services = db.prepare("select id, slug, h1, subtitle, badge, seo_text from services where is_active = 1 order by sort_order").all();
const strip = (h) => String(h || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const sentences = (t) => t.split(/(?<=[.!?])\s+/);
const WARRANTY = /гарант/i;
const TERM = /(\d[\d\s,.–-]*\s*(час|ч\b|дн|день|дня|недел|минут|мин\b))|за\s+(один|1)\s+(день|визит)/i;

const out = ["# Стартовые цены, сроки и гарантии по данным сайта", "", `Источник: ${process.argv[2] || "data/detailing.db"} (только чтение). Цитаты — дословно из БД.`, ""];
for (const s of services) {
  const pkgs = db.prepare("select id, name, description, duration from service_packages where service_id = ? order by sort_order").all(s.id);
  const prices = db.prepare("select pcp.price_text, cc.label from package_class_prices pcp join car_classes cc on cc.id = pcp.car_class_id where pcp.package_id = ? order by cc.sort_order");
  const feats = db.prepare("select text from package_features where package_id = ? order by sort_order");
  const els = db.prepare("select ep.element_name, group_concat(ecp.price_text, ' / ') p from element_prices ep left join element_class_prices ecp on ecp.element_price_id = ep.id where ep.service_id = ? group by ep.id order by ep.sort_order").all(s.id);
  const faq = db.prepare("select question, answer from service_faq where service_id = ? order by sort_order").all(s.id);
  const usp = db.prepare("select text from service_usp where service_id = ? order by sort_order").all(s.id).map((r) => r.text);

  out.push(`## /${s.slug} — ${s.h1}`, "");
  if (!pkgs.length && !els.length) out.push("- Пакетов и поэлементных цен в БД нет.");
  for (const p of pkgs) {
    const pr = prices.all(p.id).filter((r) => r.price_text).map((r) => `${r.label}: ${r.price_text}`).join("; ");
    const f = feats.all(p.id).map((r) => r.text).join(", ");
    out.push(`- Пакет «${p.name}»${p.description ? ` (${p.description})` : ""}: ${pr || "цены нет"}. Состав: ${f || "нет в данных"}. Срок: ${p.duration || "нет в данных"}.`);
  }
  for (const e of els) out.push(`- Позиция «${e.element_name}»: ${e.p || "цены нет"}.`);

  const texts = [s.subtitle, s.badge, ...usp, ...faq.map((q) => q.answer), ...sentences(strip(s.seo_text))].filter(Boolean);
  const w = [...new Set(texts.flatMap(sentences).filter((t) => WARRANTY.test(t)))];
  const t = [...new Set(texts.flatMap(sentences).filter((x) => TERM.test(x) && !WARRANTY.test(x)))];
  out.push(`- Гарантия (цитаты): ${w.length ? w.map((x) => `«${x.trim()}»`).join(" ") : "нет в данных"}`);
  out.push(`- Сроки (цитаты): ${t.length ? t.slice(0, 4).map((x) => `«${x.trim()}»`).join(" ") : "нет в данных"}`, "");
}
console.log(out.join("\n"));
