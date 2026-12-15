/**
 * Сверка фактов в JSON-LD с данными сайта (DPK-33).
 *   BASE_URL=http://127.0.0.1:3100 node scripts/check-jsonld-facts.mjs
 * Телефон и адрес AutoRepair сравниваются с настройками в базе, Service.offers.lowPrice —
 * с первой ценой первого пакета услуги, Service.url — с адресом страницы.
 */
import Database from "better-sqlite3";
import path from "node:path";

const BASE = (process.env.BASE_URL || "http://127.0.0.1:3100").replace(/\/$/, "");
const db = new Database(process.env.CONTENT_DB_PATH || path.join(process.cwd(), "data", "detailing.db"), { readonly: true });
const settings = Object.fromEntries(db.prepare("SELECT key, value FROM settings").all().map((r) => [r.key, r.value]));
const digits = (s) => String(s ?? "").replace(/\D/g, "");
const slugs = db.prepare("SELECT slug FROM services WHERE is_active = 1 AND slug != 'antikor' ORDER BY sort_order").all().map((r) => r.slug);
const firstPrice = db.prepare(`SELECT pcp.price_text AS price FROM service_packages p JOIN services s ON s.id = p.service_id
  JOIN package_class_prices pcp ON pcp.package_id = p.id LEFT JOIN car_classes c ON c.id = pcp.car_class_id
  WHERE s.slug = ? AND pcp.price_text IS NOT NULL ORDER BY p.sort_order, c.sort_order LIMIT 1`);
let errors = 0;
const fail = (m) => { errors++; console.log("ОШИБКА:", m); };

for (const slug of slugs) {
  const html = await (await fetch(`${BASE}/${slug}`)).text();
  const nodes = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap((m) => { const d = JSON.parse(m[1]); return Array.isArray(d) ? d : d["@graph"] ?? [d]; });
  const biz = nodes.find((n) => [].concat(n["@type"]).some((t) => t === "AutoRepair" || t === "LocalBusiness"));
  const svc = nodes.find((n) => n["@type"] === "Service");
  if (!biz) fail(`/${slug}: нет AutoRepair`);
  else {
    if (digits(biz.telephone) !== digits(settings.phone)) fail(`/${slug}: телефон ${biz.telephone} ≠ ${settings.phone}`);
    const addr = `${biz.address?.streetAddress ?? ""} ${biz.address?.addressLocality ?? ""}`;
    if (!/Ямашева/.test(addr) || !/7к1/.test(addr) || !/Казань/.test(addr) || !/Ямашева, 7к1, Казань/.test(settings.address)) fail(`/${slug}: адрес «${addr}» ≠ «${settings.address}»`);
  }
  if (!svc) { fail(`/${slug}: нет Service`); continue; }
  const price = firstPrice.get(slug)?.price;
  if (svc.url !== `https://dpkzn.ru/${slug}`) fail(`/${slug}: Service.url ${svc.url}`);
  if (svc.offers && digits(svc.offers.lowPrice) !== digits(price)) fail(`/${slug}: lowPrice ${svc.offers.lowPrice} ≠ «${price}» в прайсе`);
  console.log(`/${slug}: телефон ${biz?.telephone}, адрес ${biz?.address?.streetAddress}, lowPrice ${svc.offers?.lowPrice ?? "—"} (прайс: ${price ?? "—"}), город ${svc.areaServed?.name}`);
}
console.log(errors ? `Ошибок: ${errors}` : "Расхождений нет.");
process.exit(errors ? 1 : 0);
