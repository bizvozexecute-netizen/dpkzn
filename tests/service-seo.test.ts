import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  TITLE_LIMIT,
  buildServiceTitle,
  isInSitemap,
  isNoindexHref,
  isNoindexService,
  serviceCanonical,
} from "../src/lib/seo/service-seo";
import { MEGAMENU_GROUPS } from "../src/lib/redesign/nav-groups";

const seed = readFileSync(new URL("../src/lib/db/seed.ts", import.meta.url), "utf8");
/** Заготовленные SEO-заголовки услуг из сида: slug → title */
const seedTitles = [...seed.matchAll(/slug: "([a-z-]+)",\n(?:\s+isActive: (?:true|false),\n)?\s+title: "([^"]+ \| Detailing Place)"/g)].map(
  (m) => [m[1], m[2]] as const,
);

test("в сиде найдены заготовленные заголовки всех услуг", () => {
  assert.equal(seedTitles.length, 19);
});

test("title каждой услуги не длиннее 60 знаков и не обрезан многоточием", () => {
  for (const [slug, seoTitle] of seedTitles) {
    const title = buildServiceTitle(seoTitle);
    assert.ok(title.length > 0 && title.length <= TITLE_LIMIT, `${slug}: ${title.length} — ${title}`);
    assert.ok(!title.includes("…"), `${slug}: многоточие`);
    assert.ok(seoTitle.startsWith(title.replace(/ \| Detailing Place$/, "")), `${slug}: title не из заготовки`);
  }
});

test("в title услуг нет цен «от», сроков гарантии и часов работы", () => {
  for (const [slug, seoTitle] of seedTitles) {
    const title = buildServiceTitle(seoTitle);
    assert.doesNotMatch(title, /\bот\s+\d|₽|руб|гарант|\d+\s*(лет|года?)|\d{1,2}:\d{2}/i, `${slug}: ${title}`);
  }
});

test("короткая заготовка остаётся как есть, длинная теряет бренд", () => {
  assert.equal(buildServiceTitle("Антихром в Казани | Detailing Place"), "Антихром в Казани | Detailing Place");
  assert.equal(
    buildServiceTitle("Полировка кузова и керамика в Казани — цены | Detailing Place"),
    "Полировка кузова и керамика в Казани — цены",
  );
  const long = buildServiceTitle("Очень длинный заготовленный заголовок услуги студии детейлинга в Казани — уточнение | Detailing Place");
  assert.ok(long.length <= TITLE_LIMIT);
  assert.ok(!/[\s,—-]$/.test(long));
});

test("/ppf канонически ведёт на /broneplenka, остальные — сами на себя", () => {
  assert.equal(serviceCanonical("ppf"), "https://dpkzn.ru/broneplenka");
  assert.equal(serviceCanonical("broneplenka"), "https://dpkzn.ru/broneplenka");
  assert.equal(serviceCanonical("polirovka"), "https://dpkzn.ru/polirovka");
});

test("антикор и химчистка закрыты от индексации и не идут в sitemap", () => {
  for (const slug of ["antikor", "himchistka"]) {
    assert.ok(isNoindexService(slug));
    assert.ok(!isInSitemap(slug));
    assert.ok(isNoindexHref(`/${slug}`));
  }
  assert.ok(!isInSitemap("ppf"));
  assert.ok(isInSitemap("broneplenka"));
  assert.ok(!isNoindexHref("/polirovka"));
});

test("в группах мегаменю нет закрытых от индексации услуг", () => {
  const slugs = MEGAMENU_GROUPS.flatMap((g) => g.slugs);
  assert.ok(!slugs.includes("antikor"));
  assert.ok(!slugs.includes("himchistka"));
});

test("в sitemap.ts нет отдельной строки /antikor", () => {
  const src = readFileSync(new URL("../src/app/sitemap.ts", import.meta.url), "utf8");
  assert.ok(!src.includes("/antikor"));
});

/* ───────── SEO-план декабря 2026: данные правок и статьи ───────── */

const readJson = (name: string) => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), "utf8"));
const plan = readJson("seo-plan-2026-12.json") as {
  services: Record<string, { title?: string; h1?: string; append?: { html: string }; replace?: { to: string }; descriptionPrefix?: { to: string } }>;
};
const articles = readJson("seo-articles-2026-12.json") as {
  slug: string; title: string; excerpt: string; content: string; image: string; category: string; date: string;
}[];
const FORBIDDEN_IN_HEAD = /\bот\s+\d|₽|руб|гарант|\d+\s*(лет|года?)\b|\d{1,2}:\d{2}|угон/i;
const PLACEHOLDER = /\[цена\]|\[N лет\]|TODO|нужен ответ владельца|lorem/i;

test("новые title, H1 и начало description услуг: до 60 знаков, без цен, гарантий и часов", () => {
  for (const [slug, edit] of Object.entries(plan.services)) {
    if (edit.title) {
      assert.equal(buildServiceTitle(edit.title), edit.title, `${slug}: title не помещается целиком`);
      assert.doesNotMatch(edit.title, FORBIDDEN_IN_HEAD, `${slug}: ${edit.title}`);
    }
    if (edit.h1) assert.doesNotMatch(edit.h1, FORBIDDEN_IN_HEAD, `${slug}: ${edit.h1}`);
    if (edit.descriptionPrefix) assert.doesNotMatch(edit.descriptionPrefix.to, FORBIDDEN_IN_HEAD, slug);
  }
});

test("в правках услуг нет посадочных и услуг, отложенных до ответа владельца", () => {
  const text = JSON.stringify(plan);
  assert.doesNotMatch(text, /remont-i-nastrojka|immobilajzer-i-gps|zamena-signalizacii|bronirovanie-far|scher|шерхан/i);
  assert.doesNotMatch(text, PLACEHOLDER);
});

test("статей от 6 до 10, сначала сигнализации, затем детейлинг", () => {
  assert.ok(articles.length >= 6 && articles.length <= 10);
  const alarm = articles.filter((a) => a.category === "Охранные системы");
  const rest = articles.filter((a) => a.category !== "Охранные системы");
  assert.ok(alarm.length >= 4);
  // Блог сортируется по дате: статьи про сигнализации должны быть новее остальных
  const minAlarm = alarm.map((a) => a.date).sort()[0];
  for (const a of rest) assert.ok(a.date < minAlarm, `${a.slug}: дата не раньше статей про сигнализации`);
  assert.equal(new Set(articles.map((a) => a.slug)).size, articles.length);
});

test("каждая статья: структура, ссылки на услуги, CTA, изображение из репозитория, без заглушек", () => {
  const slugs = new Set(articles.map((a) => a.slug));
  for (const a of articles) {
    assert.ok((a.content.match(/<h2>/g) ?? []).length >= 4, `${a.slug}: мало H2`);
    const links = [...a.content.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(links.every((l) => l.startsWith("/")), `${a.slug}: внешняя ссылка`);
    assert.ok(links.some((l) => !l.startsWith("/blog/") && !l.includes("#")), `${a.slug}: нет ссылки на услугу`);
    assert.ok(links.some((l) => l.endsWith("#quiz")), `${a.slug}: нет CTA на заявку`);
    for (const l of links.filter((x) => x.startsWith("/blog/"))) {
      const s = l.slice("/blog/".length);
      assert.ok(slugs.has(s) || seed.includes(`slug: "${s}"`) || readFileSync(new URL("../data/seo-articles-2026-10.json", import.meta.url), "utf8").includes(`"${s}"`), `${a.slug}: нет статьи ${l}`);
    }
    assert.doesNotMatch(a.content, /<img|https?:\/\//, `${a.slug}: внешние ресурсы в тексте`);
    assert.ok(existsSync(new URL(`../public${a.image}`, import.meta.url)), `${a.slug}: нет файла ${a.image}`);
    assert.doesNotMatch(`${a.title} ${a.excerpt} ${a.content}`, PLACEHOLDER, `${a.slug}: заглушка`);
    assert.doesNotMatch(`${a.title} ${a.excerpt}`, FORBIDDEN_IN_HEAD, `${a.slug}: цена или гарантия в заголовке`);
  }
});

test("статьи про сигнализации не обещают ремонт и настройку как услугу студии", () => {
  for (const a of articles.filter((x) => x.category === "Охранные системы")) {
    assert.doesNotMatch(a.content, /(мы |у нас |студи[яи] )[^.]{0,60}(ремонтиру|чини[мт]|диагностиру|перепрошива)/i, a.slug);
    assert.doesNotMatch(a.content, /ремонт (сигнализаци|брелок|брелк)[^.]{0,40}в (нашей )?студии/i, a.slug);
    assert.doesNotMatch(a.content, /гарант/i, a.slug);
  }
});
