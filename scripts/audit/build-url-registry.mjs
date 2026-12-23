#!/usr/bin/env node
// DPK-44: реестр публичных адресов из обхода живого сайта и стенда.
// node scripts/audit/build-url-registry.mjs <crawl-live.json> <crawl-stand.json> <outDir>
// Пишет registry.csv (адрес → группа, ожидаемый и фактический статус, мета)
// и seo-baseline.json (title, description, canonical, robots, H1, H2, FAQ,
// видимый текст <main>) — исходное состояние до правок.
import fs from "node:fs";
import path from "node:path";

const [liveFile, standFile, outDir] = process.argv.slice(2);
const live = JSON.parse(fs.readFileSync(liveFile, "utf8"));
const stand = JSON.parse(fs.readFileSync(standFile, "utf8"));
const rel = (u) => {
  const x = new URL(u);
  return x.pathname + x.search;
};
const standBy = new Map(stand.map((r) => [rel(r.url), r]));

function group(p) {
  const pathOnly = p.split("?")[0];
  if (/dpk44/.test(pathOnly) || /^\/(Polirovka|index\.html|keramika)$/.test(pathOnly)) return "Проверка 404";
  if (pathOnly === "/") return "Главная";
  if (/^\/ustanovka-signalizacii(\/|$)/.test(pathOnly)) return "Сигнализации";
  if (/^\/blog\/.+/.test(pathOnly)) return "Статьи блога";
  if (/^\/portfolio\/.+/.test(pathOnly)) return "Работы портфолио";
  if (/^\/(blog|portfolio)\/?$/.test(pathOnly)) return "Списки";
  if (/^\/(about|contacts)$/.test(pathOnly)) return "Информационные";
  if (pathOnly === "/privacy") return "Юридические";
  if (/^\/(api|admin|dev)(\/|$)/.test(pathOnly)) return "Служебные (не для индекса)";
  if (/^\/(robots\.txt|sitemap\.xml|yml|opengraph-image|favicon\.ico|icon\.svg)$/.test(pathOnly)) return "Служебные файлы";
  return "Услуги";
}

/** Ожидаемый статус — по коду версии 013dce4 (next.config.ts, [service], sitemap.ts, middleware) */
function expected(p, r) {
  const pathOnly = p.split("?")[0];
  if (/^\/portfolio\/polirovka-work-\d$/.test(pathOnly)) return "301";
  if (pathOnly.length > 1 && pathOnly.endsWith("/")) return "308";
  if (pathOnly === "/admin") return "307";
  if (/^\/api\/(submit|visits|contact-click)$/.test(pathOnly)) return "405 на GET (только POST)";
  if (/dpk44/.test(pathOnly) || /^\/(Polirovka|index\.html|keramika|api\/submit\/test)$/.test(pathOnly)) return "404";
  if (["/antikor", "/himchistka"].includes(pathOnly)) return "200 noindex";
  if (pathOnly === "/dev/ui") return "200 noindex, nofollow";
  if (pathOnly === "/ppf") return "200, canonical → /broneplenka";
  if (p.includes("?")) return "200, canonical без query";
  return "200";
}

const csvCell = (v) => {
  const s = v == null ? "" : Array.isArray(v) ? v.join(" | ") : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const order = ["Главная", "Услуги", "Сигнализации", "Списки", "Статьи блога", "Работы портфолио", "Информационные", "Юридические", "Служебные файлы", "Служебные (не для индекса)", "Проверка 404"];
const rows = live
  .map((r) => {
    const p = rel(r.url);
    const s = standBy.get(p);
    const exp = expected(p, r);
    const liveShort = `${r.status}${r.robots?.includes("noindex") && r.status === 200 ? " noindex" : ""}`;
    const ok = exp.startsWith(String(r.status)) && (!exp.includes("noindex") || (r.robots ?? "").includes("noindex"));
    return {
      path: p,
      group: group(p),
      inSitemap: r.inSitemap ? "да" : "нет",
      expected: exp,
      live: liveShort,
      stand: s ? String(s.status) : "—",
      match: ok && s && s.status === r.status ? "да" : "НЕТ",
      location: r.location ? r.location.replace("https://dpkzn.ru", "") : "",
      canonical: r.canonical ? r.canonical.replace("https://dpkzn.ru", "") || "/" : "",
      robots: r.robots ?? "",
      title: r.title ?? "",
      description: r.description ?? "",
      h1: r.h1 ?? [],
      faqCount: r.faq ? r.faq.length : "",
      inboundLinks: r.linkedFrom ? r.linkedFrom.length : 0,
      source: r.source,
    };
  })
  .sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.path.localeCompare(b.path));

const cols = ["path", "group", "inSitemap", "expected", "live", "stand", "match", "location", "canonical", "robots", "title", "description", "h1", "faqCount", "inboundLinks", "source"];
fs.writeFileSync(path.join(outDir, "registry.csv"), [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n") + "\n");

const baseline = live
  .filter((r) => r.status === 200 && r.contentType?.includes("text/html") && !/^\/(admin|dev)/.test(rel(r.url)))
  .map((r) => ({
    path: rel(r.url),
    inSitemap: r.inSitemap,
    title: r.title,
    description: r.description,
    canonical: r.canonical,
    robots: r.robots,
    h1: r.h1,
    h2: r.h2,
    faq: r.faq,
    jsonLdTypes: r.jsonLdTypes,
    textLength: r.textLength,
    text: r.text,
  }))
  .sort((a, b) => a.path.localeCompare(b.path));
fs.writeFileSync(path.join(outDir, "seo-baseline.json"), JSON.stringify(baseline, null, 1) + "\n");

const byGroup = {};
for (const r of rows) {
  byGroup[r.group] ??= { total: 0, sitemap: 0, mismatch: 0 };
  byGroup[r.group].total++;
  if (r.inSitemap === "да") byGroup[r.group].sitemap++;
  if (r.match !== "да") byGroup[r.group].mismatch++;
}
console.log(JSON.stringify({ rows: rows.length, baselinePages: baseline.length, byGroup }, null, 1));
// Таблица для README
const md = rows
  .map((r) => `| \`${r.path}\` | ${r.group} | ${r.inSitemap} | ${r.expected} | ${r.live}${r.location ? ` → \`${r.location}\`` : ""} | ${r.stand} | ${r.match} | ${(r.h1[0] ?? "").replace(/\|/g, "/")} | ${r.faqCount} |`)
  .join("\n");
// Таблица для README печатается в stdout после сводки
console.log(md);
