/**
 * SEO-правила страниц услуг (решения 14.12.2026, DPK-33).
 *
 * Файл без зависимостей от БД: его читают страница услуги, sitemap, меню и тесты.
 */

const DOMAIN = "https://dpkzn.ru";
export const TITLE_LIMIT = 60;
const BRAND_SUFFIX = " | Detailing Place";

/**
 * Страницы услуг, которых студия не оказывает: адрес открывается, но страница
 * закрыта от индексации и не показывается в sitemap и меню.
 */
export const NOINDEX_SERVICE_SLUGS: ReadonlySet<string> = new Set(["antikor", "himchistka"]);

/**
 * Страницы-дубли по спросу: canonical ведёт на главную страницу кластера.
 * «Бронеплёнка» ищут чаще, чем «антигравийная плёнка», поэтому главная — /broneplenka.
 */
export const CANONICAL_TARGET: Readonly<Record<string, string>> = { ppf: "broneplenka" };

export function isNoindexService(slug: string): boolean {
  return NOINDEX_SERVICE_SLUGS.has(slug);
}

export function isNoindexHref(href: string): boolean {
  const slug = href.replace(/^\//, "").replace(/[/?#].*$/, "");
  return NOINDEX_SERVICE_SLUGS.has(slug);
}

/** Адрес страницы услуги на сайте. */
export function serviceUrl(slug: string): string {
  return `${DOMAIN}/${slug}`;
}

/** Канонический адрес услуги: свой или главной страницы кластера. */
export function serviceCanonical(slug: string): string {
  return serviceUrl(CANONICAL_TARGET[slug] ?? slug);
}

/** Услуга попадает в sitemap: индексируется и canonical указывает на неё саму. */
export function isInSitemap(slug: string): boolean {
  return !isNoindexService(slug) && !(slug in CANONICAL_TARGET);
}

/**
 * <title> услуги из заготовленного SEO-заголовка (поле services.title), до 60 знаков.
 *
 * Заголовок не строится из H1. Если заготовка длиннее лимита, сначала убирается
 * бренд, затем уточнение после тире; текст не обрезается на полуслове и без «…».
 */
export function buildServiceTitle(seoTitle: string): string {
  const full = seoTitle.replace(/\s+/g, " ").trim();
  if (full.length <= TITLE_LIMIT) return full;

  const core = full.endsWith(BRAND_SUFFIX) ? full.slice(0, -BRAND_SUFFIX.length).trim() : full;
  if (core.length <= TITLE_LIMIT) return core;

  const head = core.split(" — ")[0].trim();
  if (head.length <= TITLE_LIMIT) return head;

  const words = head.split(" ");
  let result = "";
  for (const word of words) {
    const next = result ? `${result} ${word}` : word;
    if (next.length > TITLE_LIMIT) break;
    result = next;
  }
  return result.replace(/[\s,:;(–—-]+$/, "");
}
