#!/usr/bin/env node
// DPK-44: обход публичных адресов сайта (только GET, без форм и заявок).
// node scripts/audit/crawl-public-urls.mjs <base> <sitemap-urls.txt> <extra-urls.txt> <out.json>
// Собирает статус, редирект, title, description, canonical, robots, H1, H2,
// вопросы FAQ (JSON-LD FAQPage) и внутренние ссылки; затем обходит
// внутренние ссылки, которых нет в sitemap.
import fs from "node:fs";

const [base, sitemapFile, extraFile, outFile] = process.argv.slice(2);
const origin = new URL(base).origin;
const sitemap = fs.readFileSync(sitemapFile, "utf8").split("\n").map((s) => s.trim()).filter(Boolean);
const extra = fs.existsSync(extraFile)
  ? fs.readFileSync(extraFile, "utf8").split("\n").map((s) => s.trim()).filter((s) => s && !s.startsWith("#"))
  : [];

const norm = (u) => {
  const x = new URL(u, origin);
  x.hash = "";
  // Хвостовой слэш различаем (у Next это 308), кроме корня
  return x.pathname === "/" && !x.search ? x.origin : x.href;
};
const sitemapSet = new Set(sitemap.map(norm));

const decode = (s) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const strip = (s) => decode(s.replace(/<[^>]+>/g, " "));
const meta = (html, attr, name) => {
  const re = new RegExp(`<meta[^>]*${attr}="${name}"[^>]*>`, "i");
  const tag = html.match(re)?.[0];
  return tag ? decode(tag.match(/content="([^"]*)"/i)?.[1] ?? "") : null;
};

function parse(html) {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const canonical = html.match(/<link[^>]*rel="canonical"[^>]*>/i)?.[0]?.match(/href="([^"]*)"/)?.[1] ?? null;
  const h1 = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => strip(m[1]));
  const h2 = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) => strip(m[1]));
  const faq = [];
  const jsonLdTypes = [];
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(m[1]);
      const items = Array.isArray(data) ? data : data["@graph"] ? data["@graph"] : [data];
      for (const it of items) {
        jsonLdTypes.push(it["@type"]);
        if (it["@type"] === "FAQPage") for (const q of it.mainEntity ?? []) faq.push({ q: q.name, a: q.acceptedAnswer?.text ?? null });
      }
    } catch {
      jsonLdTypes.push("invalid-json");
    }
  }
  const links = new Set();
  for (const m of html.matchAll(/<a[^>]*href="([^"]+)"/gi)) {
    const href = decode(m[1]);
    if (/^(tel:|mailto:|javascript:|#)/i.test(href)) continue;
    let u;
    try {
      u = new URL(href, origin);
    } catch {
      continue;
    }
    if (u.origin !== origin) continue;
    u.hash = "";
    links.add(u.pathname + u.search);
  }
  // Видимый текст <main> без скриптов и стилей — снимок SEO-текстов страницы
  const main = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? "";
  const text = strip(main.replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, " "));
  return {
    title: title ? decode(title) : null,
    description: meta(html, "name", "description"),
    robots: meta(html, "name", "robots"),
    canonical,
    h1,
    h2,
    faq,
    jsonLdTypes,
    links: [...links].sort(),
    textLength: text.length,
    text,
  };
}

async function get(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        redirect: "manual",
        headers: { "user-agent": "dpk-audit-crawler (DPK-44, read-only)" },
        signal: AbortSignal.timeout(30000),
      });
      const ct = res.headers.get("content-type") || "";
      const body = ct.includes("text/html") ? await res.text() : (await res.arrayBuffer(), "");
      return { status: res.status, location: res.headers.get("location"), contentType: ct, xRobots: res.headers.get("x-robots-tag"), body };
    } catch (e) {
      if (attempt === 2) return { status: 0, error: String(e) };
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

const results = new Map();
const queue = [];
const enqueue = (u, from) => {
  const key = new URL(u, origin).href;
  if (results.has(key)) {
    if (from) results.get(key).linkedFrom.add(from);
    return;
  }
  results.set(key, { url: key, inSitemap: sitemapSet.has(norm(key)), source: from ? "link" : "list", linkedFrom: new Set(from ? [from] : []) });
  queue.push(key);
};
sitemap.forEach((u) => enqueue(u));
extra.forEach((u) => {
  enqueue(new URL(u, origin).href);
  results.get(new URL(u, origin).href).source = "extra";
});

while (queue.length) {
  const batch = queue.splice(0, 4);
  await Promise.all(
    batch.map(async (u) => {
      const r = results.get(u);
      const res = await get(u);
      Object.assign(r, { status: res.status, location: res.location ?? null, contentType: res.contentType, xRobots: res.xRobots ?? null, error: res.error });
      if (res.body) {
        const p = parse(res.body);
        Object.assign(r, p);
        // Обходим только страницы сайта: без /api, /admin, файлов и query-вариантов
        for (const l of p.links) {
          const path = l.split("?")[0];
          if (/^\/(api|admin|_next)\b/.test(path) || /\.[a-z0-9]{2,5}$/i.test(path)) continue;
          enqueue(origin + l, new URL(u).pathname);
        }
      }
    }),
  );
}

const out = [...results.values()].map((r) => ({ ...r, linkedFrom: [...r.linkedFrom].sort() }));
fs.writeFileSync(outFile, JSON.stringify(out, null, 2));
const byStatus = {};
out.forEach((r) => (byStatus[r.status] = (byStatus[r.status] || 0) + 1));
console.log(`URLs: ${out.length}`, byStatus);
