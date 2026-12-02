// Отчёт «было → стало» по текстам блоков страниц услуг и сигнализаций.
// «Было» — тексты, которые до задачи были зашиты в ServiceTemplate/HeroService
// (базовый коммит 94d885d) или брались из services.subtitle / services.h1.
// «Стало» — page_copy в БД (миграция 0006). URL, title, description, H1,
// SEO-текст и FAQ не входят — их неизменность проверяет check-seo-invariants.mjs.
// Запуск: node scripts/report-service-copy.mjs > docs/redesign/reports/service-copy-changes.md
import Database from "better-sqlite3";

const db = new Database(process.env.DB_PATH || "data/detailing.db", { readonly: true });
const copyRows = new Map(db.prepare("select scope, data from page_copy").all().map((r) => [r.scope, JSON.parse(r.data)]));
const def = copyRows.get("_default") || {};
const services = db.prepare("select slug, h1, subtitle from services where is_active = 1 order by slug").all();

// Тексты базового коммита (зашиты в компонентах)
const BEFORE = {
  heroPhotoAction: "Расчёт по фото",
  heroWorksAction: "Смотреть работы",
  heroWorksActionShort: "Работы",
  priceCtaTitle: "Посчитаем точно под ваш автомобиль",
  priceCtaLead: "Укажите класс авто и что нужно сделать — мастер пришлёт расчёт.",
  priceCtaAction: "Рассчитать стоимость",
};
const NONE = "— (не было)";
const esc = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");

const out = [];
out.push("# Тексты блоков страниц услуг: было → стало");
out.push("");
out.push("Источник «стало»: таблица `page_copy` (миграция `drizzle/0006_service_copy.sql`), строка `_default` + замены по slug. В компонентах этих строк нет.");
out.push("URL, title, description, H1, SEO-тексты и FAQ не менялись — проверка `node scripts/check-seo-invariants.mjs compare`.");
out.push("Факты в офферах (гарантии, сроки, цены, бренды) взяты из контента этих же страниц в БД (`services`, `service_usp`), новых обещаний нет.");
out.push("");
out.push("## Общие для страниц общего шаблона");
out.push("");
out.push("Исключение — `/antikor`: это отдельная страница-мост, она не использует ServiceTemplate и общие блоки ниже. На хабе сигнализаций кнопки первого экрана задаёт специальный блок сигнализаций, общая кнопка расчёта по фото там не выводится.");
out.push("");
out.push("| Блок | Было | Стало |");
out.push("|---|---|---|");
const common = [
  ["Hero: строка цены под H1 (аудит F7)", NONE, `${def.heroPriceLabel} **от N ₽** · ${def.heroPriceNote}`],
  ["Hero: кнопка расчёта", BEFORE.heroPhotoAction, def.heroPhotoAction],
  ["Hero: кнопка работ (desktop / 375)", `${BEFORE.heroWorksAction} / ${BEFORE.heroWorksActionShort}`, `${def.heroWorksAction} / ${def.heroWorksActionShort}`],
  ["«Стоимость услуг»: подзаголовок", "повтор H1 страницы", def.priceLead],
  ["CTA после прайса: заголовок", BEFORE.priceCtaTitle, def.priceCtaTitle],
  ["CTA после прайса: текст", BEFORE.priceCtaLead, def.priceCtaLead],
  ["CTA после прайса: кнопка", BEFORE.priceCtaAction, def.priceCtaAction],
  ["«До и после»: подзаголовок", NONE, def.beforeAfterLead],
  ["CTA после «До и после» (новый, кроме /ppf)", NONE, `${def.casesCtaTitle} — ${def.casesCtaLead} [${def.casesCtaAction}]`],
  ["«Как мы работаем»: подзаголовок", NONE, def.processLead],
  ["«Отзывы клиентов»: подзаголовок", NONE, def.reviewsLead],
];
for (const [b, x, y] of common) out.push(`| ${esc(b)} | ${esc(x)} | ${esc(y)} |`);
out.push("");
out.push("## По страницам: оффер первого экрана");
out.push("");
out.push("| Страница | H1 (не менялся) | Было (лид hero) | Стало (оффер hero) | Прочие замены |");
out.push("|---|---|---|---|---|");
for (const s of services) {
  if (s.slug === "antikor") {
    const bridgeLead = "Антикоррозийную обработку днища мы не выполняем. Для защиты кузова от реагентов предлагаем антигравийную плёнку и защитные покрытия.";
    out.push(`| /antikor | ${esc(s.h1)} | ${bridgeLead} | ${bridgeLead} (без изменений) | Отдельная страница-мост; subtitle из БД здесь не выводится. |`);
    continue;
  }
  const own = copyRows.get(s.slug) || {};
  const before = s.slug === "ppf" ? "Защитим от сколов весь кузов или только зоны риска." : s.subtitle;
  const after = own.heroOffer ?? `${before} (без изменений)`;
  const extra = [];
  if (s.slug === "ppf") extra.push(`CTA после кейса: «Рассчитать оклейку моего автомобиля» [Получить расчёт] → «${own.casesCtaTitle}» — ${def.casesCtaLead} [${def.casesCtaAction}]`);
  for (const k of Object.keys(own)) if (k !== "heroOffer" && !(s.slug === "ppf" && k === "casesCtaTitle")) extra.push(`${k}: ${own[k]}`);
  out.push(`| /${s.slug} | ${esc(s.h1)} | ${esc(before)} | ${esc(after)} | ${esc(extra.join("; ") || "—")} |`);
}
const alarm = copyRows.get("alarm") || {};
out.push("");
out.push("## Посадочные сигнализаций (/ustanovka-signalizacii/avtozapusk, /starline, /pandora, /vybor-signalizacii)");
out.push("");
out.push("Оффер, подзаголовки и кнопки первого экрана сохранены. После цен добавлен inline-CTA к единственной форме страницы. Блок работ скрыт, пока у студии нет подтверждённых кейсов.");
out.push("");
out.push("| Блок | Было | Стало |");
out.push("|---|---|---|");
out.push(`| CTA после цен | ${NONE} | ${esc(alarm.priceCtaTitle)} — ${esc(alarm.priceCtaLead)} [${esc(alarm.priceCtaAction)}] |`);
out.push(`| CTA после кейсов | ${NONE} | Не выводится: блок работ скрыт. |`);
console.log(out.join("\n"));
