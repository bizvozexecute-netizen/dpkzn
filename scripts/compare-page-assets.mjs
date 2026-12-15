/**
 * Сравнение того, что получает браузер, на двух сборках (DPK-33): база и правки.
 *   A=http://127.0.0.1:3101 B=http://127.0.0.1:3100 PATHS="/,/ppf" node scripts/compare-page-assets.mjs [отчёт.md]
 * Для каждой страницы: число и размер скриптов из HTML, sha256 встроенных стилей, размер HTML,
 * число тегов, изображений и встроенных данных. Скрипты побайтно не сравниваются: сборки из разных
 * папок по-разному нумеруют модули webpack, поэтому сравниваются число файлов и размер (допуск 0,1 %).
 * Код выхода 1 — если число скриптов или стили различаются либо размер скриптов разошёлся больше допуска.
 */
import crypto from "node:crypto";
import fs from "node:fs";

const A = (process.env.A || "http://127.0.0.1:3101").replace(/\/$/, "");
const B = (process.env.B || "http://127.0.0.1:3100").replace(/\/$/, "");
const PATHS = (process.env.PATHS || "/").split(",").map((s) => s.trim());
const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex").slice(0, 16);

async function inspect(base, p) {
  const res = await fetch(base + p);
  const html = await res.text();
  const urls = new Set();
  for (const m of html.matchAll(/<script[^>]+src="([^"]+)"/g)) urls.add(m[1]);
  for (const m of html.matchAll(/<link[^>]+rel="stylesheet"[^>]*href="([^"]+)"/g)) urls.add(m[1]);
  for (const m of html.matchAll(/<link[^>]+href="([^"]+\.css[^"]*)"[^>]*rel="stylesheet"/g)) urls.add(m[1]);
  const assets = [];
  for (const u of urls) {
    if (/^https?:\/\//.test(u) && !u.startsWith(base)) continue; // внешних в HTML нет, счётчик грузится позже
    const buf = Buffer.from(await (await fetch(u.startsWith("http") ? u : base + u)).arrayBuffer());
    assets.push({ kind: /\.css/.test(u) ? "css" : "js", bytes: buf.length, hash: sha(buf) });
  }
  const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("");
  const inline = [...html.matchAll(/<script(?![^>]+src=)[^>]*>([\s\S]*?)<\/script>/g)].reduce((s, m) => s + Buffer.byteLength(m[1]), 0);
  return {
    status: res.status,
    htmlBytes: Buffer.byteLength(html),
    tags: (html.match(/<[a-zA-Z][^>]*>/g) || []).length,
    images: (html.match(/<img\b/g) || []).length,
    inlineBytes: inline,
    styleBytes: Buffer.byteLength(styles),
    styleHash: sha(Buffer.from(styles)),
    js: assets.filter((a) => a.kind === "js"),
    css: assets.filter((a) => a.kind === "css"),
  };
}
const sum = (list) => list.reduce((s, a) => s + a.bytes, 0);
const pct = (a, b) => (a ? `${b >= a ? "+" : ""}${(((b - a) / a) * 100).toFixed(1)}%` : "—");

const lines = ["# Сравнение ресурсов страниц: база и правки DPK-33", "", `A (база) — ${A}, B (правки) — ${B}. Стили встроены в HTML и сравниваются по sha256; у скриптов сравниваются число файлов и размер (сборки из разных папок по-разному нумеруют модули, поэтому файлы отличаются на несколько байт).`, "",
  "| Страница | JS: файлов A / B | JS, байт A / B | Разница JS | Встроенные стили, байт A / B | Стили побайтно | Файлов CSS A / B | HTML, байт A / B | Тегов A / B | Картинок A / B | Встроенные данные, байт A / B |", "|---|---|---|---|---|---|---|---|---|---|---|"];
let diff = 0;
for (const p of PATHS) {
  const [a, b] = [await inspect(A, p), await inspect(B, p)];
  const jsDelta = sum(b.js) - sum(a.js);
  const jsOk = a.js.length === b.js.length && Math.abs(jsDelta) <= sum(a.js) * 0.001;
  const cssOk = a.styleHash === b.styleHash && a.css.length === b.css.length && sum(a.css) === sum(b.css);
  if (!jsOk || !cssOk || a.status !== 200 || b.status !== 200) diff++;
  lines.push(`| \`${p}\` | ${a.js.length} / ${b.js.length} | ${sum(a.js)} / ${sum(b.js)} | ${jsDelta >= 0 ? "+" : ""}${jsDelta} байт${jsOk ? "" : " — БОЛЬШЕ ДОПУСКА"} | ${a.styleBytes} / ${b.styleBytes} | ${a.styleHash === b.styleHash ? "совпадают" : "РАЗЛИЧАЮТСЯ"} | ${a.css.length} / ${b.css.length} | ${a.htmlBytes} / ${b.htmlBytes} (${pct(a.htmlBytes, b.htmlBytes)}) | ${a.tags} / ${b.tags} (${pct(a.tags, b.tags)}) | ${a.images} / ${b.images} | ${a.inlineBytes} / ${b.inlineBytes} |`);
}
lines.push("", diff ? `Страниц с различиями в скриптах или стилях: ${diff}` : "На всех страницах число скриптов одинаково, размер скриптов совпадает в пределах 0,1 %, встроенные стили побайтно одинаковы.");
console.log(lines.join("\n"));
if (process.argv[2]) fs.writeFileSync(process.argv[2], lines.join("\n") + "\n");
process.exit(diff ? 1 : 0);
