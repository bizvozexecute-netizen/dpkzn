// Локальная собранная версия сайта. Аргумент — путь нового JSON-снимка.
import { writeFileSync } from "node:fs";
import { chromium } from "playwright";

const output = process.argv[2];
if (!output) throw new Error("Укажите файл снимка");
const base = "http://127.0.0.1:3100";
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(base + "/robots.txt");
  const snapshot = await page.evaluate(async () => {
    const robots = await (await fetch("/robots.txt")).text();
    const sitemap = await (await fetch("/sitemap.xml")).text();
    const parser = new DOMParser();
    const xml = parser.parseFromString(sitemap, "text/xml");
    const urls = Array.from(xml.querySelectorAll("loc"), loc => new URL(loc.textContent).pathname).sort();
    if (!urls.length) throw new Error("Пустой sitemap");
    const pages = {};
    for (const path of [...urls, "/qa-404"]) {
      const response = await fetch(path, { redirect: "manual" });
      if (response.status !== (path === "/qa-404" ? 404 : 200)) throw new Error(path + " HTTP " + response.status);
      const doc = parser.parseFromString(await response.text(), "text/html");
      const texts = selector => Array.from(doc.querySelectorAll(selector), el => el.textContent.trim());
      pages[path] = {
        status: response.status,
        title: doc.title,
        description: doc.querySelector("meta[name=description]")?.content,
        h1: texts("h1"),
        canonical: doc.querySelector("link[rel=canonical]")?.getAttribute("href"),
        // У SeoProse до добавления data-seo-text уже были эти правила типографики.
        seo: texts('.ds-prose-width[class*="first-child"]'),
        faq: Array.from(doc.querySelectorAll("details"))
          .filter(el => el.querySelector("summary")?.textContent.includes("?"))
          .map(el => el.textContent.trim()),
        jsonLd: texts('script[type="application/ld+json"]').map(s => JSON.parse(s)),
      };
    }
    return { urls, sitemap, robots, pages };
  });
  for (let i = 1; i <= 6; i++) {
    const response = await fetch(base + "/portfolio/polirovka-work-" + i, { redirect: "manual" });
    snapshot["redirect" + i] = [response.status, response.headers.get("location")];
  }
  writeFileSync(output, JSON.stringify(snapshot));
} finally {
  await browser.close();
}
