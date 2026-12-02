// Сверка страниц и текстов на двух локальных сборках.
// BASE_URL, BEFORE_URL, DB_PATH и OUT_DIR задаются окружением проверки.
import { readFileSync, writeFileSync } from "node:fs";
import Database from "better-sqlite3";
import { chromium } from "playwright";

const final = new URL(process.env.BASE_URL);
const before = new URL(process.env.BEFORE_URL);
if ([final, before].some((url) => url.hostname !== "127.0.0.1")) {
  throw new Error("Проверка допускает только изолированные локальные сборки.");
}
const paths = Object.keys(JSON.parse(readFileSync("docs/redesign/snapshots/seo-invariants-before.json")).pages);
const db = new Database(process.env.DB_PATH, { readonly: true });
const copy = Object.fromEntries(db.prepare("SELECT scope, data FROM page_copy").all().map(({ scope, data }) => [scope, JSON.parse(data)]));
db.close();
const browser = await chromium.launch();
const rows = [];
const intercepted = new Set();
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if ([final.origin, before.origin].includes(url.origin)) return route.continue();
    intercepted.add(url.origin + url.pathname);
    return route.fulfill({ status: 200, body: "" });
  });
  const page = await ctx.newPage();
  async function inspect(url, path) {
    const response = await page.goto(new URL(path, url).href, { waitUntil: "domcontentloaded" });
    if (response?.status() !== 200) throw new Error(`${path}: HTTP ${response?.status()}`);
    return page.locator("main").evaluate((main) => {
      const text = (node) => (node.innerText || "").trim().replace(/\s+/g, " ");
      const sections = [...main.querySelectorAll("section")];
      const hero = sections[0];
      const ctas = [...main.querySelectorAll("[data-inline-cta]")];
      return {
        hero: text(hero),
        heroButtons: [...hero.querySelectorAll("button,a[href]")].map(text).filter(Boolean),
        title: main.querySelector("h1")?.innerText,
        heroVideo: Boolean(hero.querySelector("video")),
        hasQuiz: Boolean(main.querySelector("#quiz")),
        hasRange: Boolean(main.querySelector('input[type="range"]')),
        sections: [...main.querySelectorAll("h2")].map((heading) => ({
          title: text(heading),
          subheading: heading.nextElementSibling?.matches("p") ? text(heading.nextElementSibling) : null,
        })),
        ctas: ctas.map((cta) => ({
          section: cta.closest("section")?.querySelector("h2")?.innerText ?? null,
          title: cta.getAttribute("aria-label"),
          text: text(cta),
          button: text(cta.querySelector("button")),
          afterContent: Boolean(cta.previousElementSibling),
        })),
        portfolioLinks: main.querySelectorAll('a[href^="/portfolio"]').length,
        inlinePrice: Boolean(hero.querySelector("[data-hero-price]")),
        text: text(main),
      };
    });
  }
  for (const path of paths) {
    const old = await inspect(before, path);
    const current = await inspect(final, path);
    const slug = path.slice(1);
    const variant = slug.includes("/");
    const template = variant ? "AlarmLandingTemplate" : slug === "antikor" ? "AntikorPage" : "ServiceTemplate";
    const expected = template === "AntikorPage" ? {} : { ...copy._default, ...copy[variant ? "alarm" : slug] };
    const present = (value, text) => Boolean(value && text.includes(value.replace(/\s+/g, " ").trim()));
    const checks = Object.fromEntries(Object.entries(expected).map(([key, value]) => [
      key, { value, inHero: present(value, current.hero), inPage: present(value, current.text) },
    ]));
    const isAlarm = slug.startsWith("ustanovka-signalizacii");
    const f5 = isAlarm ? {
      worksHeading: current.sections.filter(({ title }) => title === "Работы студии").length,
      portfolioLinks: current.portfolioLinks,
      casesCta: current.ctas.filter(({ title }) => title === expected.casesCtaTitle).length,
    } : null;
    rows.push({ path, template, before: old, after: current, checks, f5 });
  }
  writeFileSync(`${process.env.OUT_DIR}/rendered.json`, JSON.stringify({ intercepted: [...intercepted], rows }, null, 2));
  console.log(JSON.stringify(rows.map(({ path, template, after, checks, f5 }) => ({
    path, template, headings: after.sections.length, ctas: after.ctas.map(({ section, button }) => [section, button]), offerMatches: checks.heroOffer?.inHero ?? null, f5,
  })), null, 2));
} finally {
  await browser.close();
}
