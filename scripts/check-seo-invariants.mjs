/**
 * Гейт «SEO не меняется» для страниц услуг и сигнализаций.
 *
 * Снимает с запущенного сайта по каждой странице: URL (ответ 200, canonical),
 * title, description, H1, текст SEO-блока ([data-seo-text]) и FAQ (<details>),
 * и сравнивает со снимком до работ.
 *
 *   node scripts/check-seo-invariants.mjs snapshot <file.json>   — снять эталон
 *   node scripts/check-seo-invariants.mjs compare  <file.json>   — сравнить, код 1 при расхождении
 *
 * BASE_URL — адрес сервера (по умолчанию http://localhost:3100).
 * Список страниц: все услуги и сигнализации из sitemap (без блога, портфолио и служебных).
 */
import { readFileSync, writeFileSync } from "node:fs";

const [mode, file] = process.argv.slice(2);
if (!["snapshot", "compare"].includes(mode) || !file) {
  console.error("Использование: node scripts/check-seo-invariants.mjs <snapshot|compare> <file.json>");
  process.exit(2);
}
const BASE = process.env.BASE_URL || "http://localhost:3100";
const SKIP = /^\/($|blog|portfolio|about|contacts|privacy)/;

const ENT = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", laquo: "«", raquo: "»", mdash: "—", ndash: "–", hellip: "…", shy: "" };
const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
const text = (html) =>
  decode(html.replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " "))
    .replace(/­/g, "")
    .replace(/\s+/g, " ")
    .trim();
const attr = (html, re) => {
  const m = html.match(re);
  return m ? decode(m[1]).trim() : null;
};

/** Внутренность элемента с атрибутом-маркером, с учётом вложенных тегов того же имени */
function blockByAttr(html, marker) {
  const at = html.indexOf(marker);
  if (at < 0) return null;
  const open = html.lastIndexOf("<", at);
  const tag = html.slice(open + 1).match(/^[a-zA-Z0-9-]+/)[0];
  const start = html.indexOf(">", at) + 1;
  let depth = 1;
  let cur = start;
  while (depth > 0) {
    const o = html.indexOf("<" + tag, cur);
    const c = html.indexOf("</" + tag, cur);
    if (c < 0) break;
    if (o >= 0 && o < c) { depth++; cur = o + tag.length + 1; } else { depth--; cur = c + tag.length + 3; }
  }
  return html.slice(start, cur - tag.length - 3);
}

function extract(html) {
  const main = (html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || [, html])[1];
  const blocks = (tag) => main.split(`<${tag}`).slice(1).map((c) => c.slice(c.indexOf(">") + 1).split(`</${tag}>`)[0]);
  const seo = blockByAttr(main, "data-seo-text");
  return {
    title: attr(html, /<title[^>]*>([\s\S]*?)<\/title>/i),
    description: attr(html, /<meta\s+name="description"\s+content="([^"]*)"/i),
    canonical: attr(html, /<link\s+rel="canonical"\s+href="([^"]*)"/i),
    h1: blocks("h1").map(text),
    seoText: seo === null ? null : text(seo),
    faq: blocks("details").map(text),
  };
}

const sitemap = await (await fetch(`${BASE}/sitemap.xml`)).text();
const urls = [...new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname))]
  .filter((u) => !SKIP.test(u))
  .sort();
// /antikor вне sitemap, но это одна из 19 услуг
if (!urls.includes("/antikor")) urls.push("/antikor");

const snap = {};
for (const url of urls) {
  const res = await fetch(BASE + url, { redirect: "manual" });
  snap[url] = { status: res.status, ...extract(await res.text()) };
}

if (mode === "snapshot") {
  writeFileSync(file, JSON.stringify({ base: BASE, takenAt: new Date().toISOString(), pages: snap }, null, 2) + "\n");
  console.log(`Снято страниц: ${urls.length} → ${file}`);
  process.exit(0);
}

const before = JSON.parse(readFileSync(file, "utf8")).pages;
const FIELDS = ["status", "title", "description", "canonical", "h1", "seoText", "faq"];
let bad = 0;
const all = [...new Set([...Object.keys(before), ...urls])].sort();
for (const url of all) {
  const a = before[url];
  const b = snap[url];
  if (!a || !b) { bad++; console.log(`✗ ${url}: ${a ? "пропал из sitemap" : "новый адрес"}`); continue; }
  const diff = FIELDS.filter((f) => JSON.stringify(a[f]) !== JSON.stringify(b[f]));
  if (diff.length) {
    bad++;
    console.log(`✗ ${url}: изменились ${diff.join(", ")}`);
    for (const f of diff) console.log(`    ${f}: ${JSON.stringify(a[f]).slice(0, 160)} → ${JSON.stringify(b[f]).slice(0, 160)}`);
  } else {
    console.log(`✓ ${url}  h1=${JSON.stringify(b.h1[0] ?? "")} faq=${b.faq.length} seo=${b.seoText ? b.seoText.length + " симв." : "нет"}`);
  }
}
console.log(`\nСтраниц: ${all.length}, расхождений: ${bad}`);
process.exit(bad ? 1 : 0);
