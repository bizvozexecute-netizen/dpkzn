/**
 * Проверка SEO-состояния запущенного сайта (DPK-33).
 *
 *   BASE_URL=http://127.0.0.1:3100 node scripts/check-seo-site.mjs [отчёт.md]
 *
 * 1. sitemap.xml: нет повторов; каждый адрес отвечает 200, не закрыт noindex,
 *    canonical совпадает с адресом.
 * 2. Страницы вне sitemap (EXTRA): /ppf — canonical на /broneplenka; /antikor и
 *    /himchistka — 200 и noindex; ни одной из них нет в sitemap и в меню.
 * 3. JSON-LD на всех проверенных страницах: JSON.parse и обязательные поля типов.
 * 4. Внутренние ссылки со всех проверенных страниц: нет ответов 4xx/5xx.
 * 5. <title> страниц услуг: длина не больше 60 знаков.
 * Код выхода 1 при любой ошибке.
 */
import { writeFileSync } from "node:fs";

const BASE = (process.env.BASE_URL || "http://127.0.0.1:3100").replace(/\/$/, "");
const DOMAIN = "https://dpkzn.ru";
const OUT = process.argv[2];
const EXTRA = {
  "/ppf": { canonical: `${DOMAIN}/broneplenka`, noindex: false },
  "/antikor": { canonical: `${DOMAIN}/antikor`, noindex: true },
  "/himchistka": { canonical: `${DOMAIN}/himchistka`, noindex: true },
};
const NOT_IN_MENU = ["/antikor", "/himchistka"];
const SERVICE_PATH = /^\/[a-z0-9-]+$/;
const NOT_SERVICE = new Set(["/blog", "/portfolio", "/about", "/contacts", "/privacy"]);

const errors = [];
const lines = [];
const err = (m) => { errors.push(m); };

const decode = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const get = async (path) => {
  const res = await fetch(BASE + path, { redirect: "manual" });
  const body = res.headers.get("content-type")?.includes("html") || path.endsWith(".xml") || path.endsWith(".txt") ? await res.text() : "";
  return { status: res.status, body };
};

const REQUIRED = {
  LocalBusiness: ["name", "address", "telephone"],
  AutoRepair: ["name", "address", "telephone"],
  Organization: ["name"],
  Service: ["name", "provider"],
  FAQPage: ["mainEntity"],
  BreadcrumbList: ["itemListElement"],
  Article: ["headline"],
  BlogPosting: ["headline"],
  WebSite: ["name", "url"],
};

function checkJsonLd(path, html) {
  const types = [];
  const blocks = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  for (const raw of blocks) {
    let data;
    try { data = JSON.parse(raw); } catch (e) { err(`${path}: JSON-LD не разбирается — ${e.message}`); continue; }
    const nodes = Array.isArray(data) ? data : data["@graph"] ?? [data];
    for (const node of nodes) {
      const list = [].concat(node["@type"] ?? []);
      if (list.length === 0) err(`${path}: JSON-LD без @type`);
      for (const t of list) {
        types.push(t);
        for (const field of REQUIRED[t] ?? []) {
          const v = node[field];
          if (v == null || v === "" || (Array.isArray(v) && v.length === 0)) err(`${path}: ${t} без поля ${field}`);
        }
        if (t === "FAQPage") for (const q of [].concat(node.mainEntity ?? [])) {
          if (!q.name || !q.acceptedAnswer?.text) err(`${path}: FAQPage — вопрос без текста или ответа`);
        }
        if (t === "BreadcrumbList") for (const it of node.itemListElement ?? []) {
          if (!it.position || !(it.name || it.item?.name)) err(`${path}: BreadcrumbList — элемент без position или name`);
        }
        if (t === "Service" && node.offers) {
          const o = node.offers;
          if (o.priceCurrency !== "RUB") err(`${path}: Service.offers без валюты RUB`);
          if (o["@type"] === "AggregateOffer" && !/^\d+$/.test(String(o.lowPrice ?? ""))) err(`${path}: Service.offers.lowPrice не число — «${o.lowPrice}»`);
        }
      }
    }
  }
  return [...new Set(types)];
}

const meta = (html) => ({
  title: decode((html.match(/<title>([\s\S]*?)<\/title>/) || [, ""])[1]),
  canonical: (html.match(/<link rel="canonical" href="([^"]+)"/) || [, null])[1],
  robots: (html.match(/<meta name="robots" content="([^"]+)"/) || [, ""])[1],
});
const internalLinks = (html) =>
  [...html.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)]
    .map((m) => decode(m[1]))
    .filter((h) => h.startsWith("/") && !h.startsWith("//"))
    .map((h) => h.split("#")[0])
    .filter((h) => h && !h.startsWith("/api/") && !h.startsWith("/admin"));

// ── robots.txt и sitemap ──
const robots = await get("/robots.txt");
if (robots.status !== 200) err(`/robots.txt: ответ ${robots.status}`);
if (!robots.body.includes(`Sitemap: ${DOMAIN}/sitemap.xml`)) err("/robots.txt: нет строки Sitemap");
if (/Disallow: \/\s*$/m.test(robots.body)) err("/robots.txt: сайт закрыт целиком");

const sm = await get("/sitemap.xml");
if (sm.status !== 200) err(`/sitemap.xml: ответ ${sm.status}`);
const locs = [...sm.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const dup = locs.filter((u, i) => locs.indexOf(u) !== i);
for (const d of new Set(dup)) err(`sitemap: повтор ${d}`);
for (const u of locs) if (!u.startsWith(DOMAIN)) err(`sitemap: чужой домен ${u}`);
for (const p of Object.keys(EXTRA)) if (locs.includes(DOMAIN + p)) err(`sitemap: есть ${p}, а его там быть не должно`);
if (!locs.includes(`${DOMAIN}/broneplenka`)) err("sitemap: нет /broneplenka");

const paths = locs.map((u) => u.slice(DOMAIN.length) || "/");
const linkSources = new Map();
const titles = [];
lines.push(`# Проверка SEO: ${BASE}`, "", `Адресов в sitemap: ${locs.length}, повторов: ${new Set(dup).size}`, "", "| Адрес | Ответ | robots | canonical | JSON-LD |", "|---|---|---|---|---|");

async function checkPage(path, expect) {
  const { status, body } = await get(path);
  if (status !== 200) { err(`${path}: ответ ${status}`); lines.push(`| ${path} | ${status} | — | — | — |`); return; }
  const m = meta(body);
  const noindex = /noindex/i.test(m.robots);
  if (noindex !== expect.noindex) err(`${path}: robots «${m.robots || "нет"}», ожидалось ${expect.noindex ? "noindex" : "без noindex"}`);
  if (m.canonical !== expect.canonical) err(`${path}: canonical ${m.canonical}, ожидался ${expect.canonical}`);
  const types = checkJsonLd(path, body);
  for (const l of internalLinks(body)) if (!linkSources.has(l)) linkSources.set(l, path);
  const header = (body.match(/<header\b[\s\S]*?<\/header>/) || [""])[0];
  const footer = (body.match(/<footer\b[\s\S]*?<\/footer>/) || [""])[0];
  for (const h of NOT_IN_MENU) if (header.includes(`href="${h}"`) || footer.includes(`href="${h}"`)) err(`${path}: ссылка на ${h} в шапке или подвале`);
  if (SERVICE_PATH.test(path) && !NOT_SERVICE.has(path)) {
    titles.push([path, m.title]);
    if (m.title.length > 60) err(`${path}: title ${m.title.length} знаков — «${m.title}»`);
  }
  if (/\[цена\]|\[N лет\]|TODO|нужен ответ владельца/i.test(body.replace(/<script[\s\S]*?<\/script>/g, ""))) err(`${path}: служебная пометка в тексте страницы`);
  lines.push(`| ${path} | ${status} | ${m.robots || "—"} | ${m.canonical === DOMAIN + (path === "/" ? "" : path) ? "сам на себя" : m.canonical} | ${types.join(", ") || "—"} |`);
}

for (const p of paths) await checkPage(p, { canonical: DOMAIN + (p === "/" ? "" : p), noindex: false });
lines.push("", "## Страницы вне sitemap", "", "| Адрес | Ответ | robots | canonical | JSON-LD |", "|---|---|---|---|---|");
for (const [p, expect] of Object.entries(EXTRA)) await checkPage(p, expect);

// ── Внутренние ссылки ──
let broken = 0;
const checked = new Set([...paths, ...Object.keys(EXTRA)]);
for (const [link, from] of linkSources) {
  const bare = link.split("?")[0];
  if (checked.has(bare)) continue;
  checked.add(bare);
  const res = await fetch(BASE + link, { redirect: "manual" });
  await res.arrayBuffer();
  if (res.status >= 400) { broken++; err(`битая ссылка ${link} (${res.status}) со страницы ${from}`); }
}
lines.push("", `## Внутренние ссылки`, "", `Разных внутренних адресов: ${linkSources.size}, битых (4xx/5xx): ${broken}`);

lines.push("", "## Title страниц услуг и посадочных", "", "| Адрес | Title | Длина |", "|---|---|---|");
for (const [p, t] of titles) lines.push(`| ${p} | ${t} | ${t.length} |`);

lines.push("", `## Итог`, "", errors.length ? errors.map((e) => `- ОШИБКА: ${e}`).join("\n") : "Ошибок нет.");
const report = lines.join("\n") + "\n";
if (OUT) writeFileSync(OUT, report);
console.log(report);
process.exit(errors.length ? 1 : 0);
