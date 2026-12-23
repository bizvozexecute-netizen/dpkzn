// Полный проход страниц услуг и сигнализаций (решение владельца 24.11).
// Для каждой страницы × ширины: горизонтальная прокрутка, наложения текста,
// обрезанный текст, зоны касания < 44 px, кнопки под закреплённой панелью
// (шаг 40 px до конца страницы), выход карточек за контейнер.
// Запуск: BASE_URL=... LABEL=before|after node scripts/audit-service-layout.mjs [paths...]
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";

const BASE = process.env.BASE_URL;
const LABEL = process.env.LABEL || "run";
const OUT = `.studio-out/full-audit/${LABEL}/`;
mkdirSync(OUT + "shots", { recursive: true });
mkdirSync(OUT + "issues", { recursive: true });
const snap = JSON.parse(readFileSync("docs/redesign/snapshots/seo-invariants-before.json", "utf8"));
const ALL = Object.keys(snap.pages || snap);
const PATHS = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const WIDTHS = (process.env.WIDTHS || "320,375,414,768,1440").split(",").map(Number);
const HEIGHT = { 320: 640, 375: 812, 414: 896, 768: 1024, 1440: 900 };


import { inspect, panelCover } from "./audit/geometry.mjs";
const browser = await chromium.launch({ args: ["--disable-dev-shm-usage", "--disable-gpu"] });
const results = [];
for (const width of WIDTHS) {
  const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width, height: HEIGHT[width] || 900 }, deviceScaleFactor: 1, hasTouch: width < 1024, isMobile: width < 768 });
  // Метрика не нужна для проверки вёрстки
  await ctx.route(/mc\.yandex\.ru|yandex\.ru\/map|static-maps/, (r) => r.abort());
  for (const p of PATHS) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      let page;
      try {
      page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 200)));
      let res;
      try { res = await page.goto(BASE + p, { waitUntil: "networkidle", timeout: 45000 }); }
      catch { res = await page.goto(BASE + p, { waitUntil: "load", timeout: 60000 }); await page.waitForTimeout(1500); }
      await page.evaluate(() => document.fonts.ready);
      const scrollSamples = [];
      let y = 0;
      let max = 0;
      do {
        await page.evaluate((offset) => scrollTo({ top: offset, behavior: "instant" }), y);
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const sample = await page.evaluate(panelCover);
        const position = await page.evaluate(() => ({ y: scrollY, max: document.documentElement.scrollHeight - innerHeight }));
        scrollSamples.push({ y: position.y, ...sample });
        max = position.max;
        if (position.y >= max) break;
        y = Math.min(max, y + 40);
      } while (scrollSamples.length < 2000);
      if (scrollSamples.at(-1).y < max) throw new Error("Не достигнут конец страницы");
      const firstCover = scrollSamples[0];
      const endCover = scrollSamples.at(-1);
      const data = await page.evaluate(inspect);
      // Скрин всей страницы
      const slug = (p.replace(/\//g, "_").replace(/^_/, "") || "home");
      if (p === "/polirovka" && width === 375) {
        const top = await page.locator("[data-inline-cta]").first().evaluate((el) => el.getBoundingClientRect().top + scrollY);
        for (const [frame, y] of [["before", top - 850], ["during", top - 520], ["after", top + 240]]) {
          await page.evaluate((offset) => scrollTo({ top: offset, behavior: "instant" }), y);
          await page.waitForTimeout(250);
          await page.screenshot({ path: OUT + "shots/price-375-" + frame + ".png" });
        }
      }
      // Полностраничный снимок делается без прокрутки, и секции с
      // content-visibility: auto вне экрана в нём пустые. Для снимка (только
      // после замеров) они отрисовываются принудительно — так, как их видит
      // посетитель при подходе к ним.
      // В среде Studio (headless Chromium без GPU) принудительная отрисовка всех секций
      // роняет снимок высокой страницы — включается только FORCE_CV=1.
      if (process.env.FORCE_CV) await page.addStyleTag({ content: ".ds-defer-layout{content-visibility:visible!important}" });
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForTimeout(300);
      // В среде Studio (headless Chromium без GPU) полностраничный снимок высокой
      // страницы роняет вкладку, поэтому снимается верхний экран; полный — FULL_SHOTS=1.
      try {
        await page.screenshot({ path: `${OUT}shots/${slug}-${width}.jpg`, fullPage: Boolean(process.env.FULL_SHOTS), type: "jpeg", quality: 55 });
      } catch (e) {
        console.log(`  (снимок ${slug}-${width} не снят: ${String(e.message).split("\n")[0]})`);
      }
      // Кадры проблемных мест
      let k = 0;
      for (const o of data.overlaps.slice(0, 4)) {
        const y = Math.max(0, o.at.y - 120);
        console.log(`  наложение: «${o.a}» × «${o.b}» ${o.w}×${o.h}px, y=${o.at.y}, ${o.pa} × ${o.pb}`);
        if (data.docH - y < 8) continue;
        await page.screenshot({ path: `${OUT}issues/${slug}-${width}-overlap${k++}.jpg`, type: "jpeg", quality: 70, clip: { x: 0, y, width, height: Math.min(360, data.docH - y) } });
      }
      results.push({ path: p, width, status: res.status(), errors, firstCover, endCover, scrollSamples, ...data });
      const smallTargets = data.targets.filter((t) => !t.inline);
      console.log(`${p} @${width}: hs=${data.hscroll} ov=${data.overlaps.length} clip=${data.clipped.length} tap<44=${smallTargets.length} (inline ${data.targets.length - smallTargets.length}) spill=${data.spill.length} taps=${data.tapStats.measured} minTap=${data.tapStats.minH}x${data.tapStats.minW} coverTop=${firstCover.covered.length} coverEnd=${endCover.covered.length} coverAll=${scrollSamples.reduce((n, row) => n + row.covered.length, 0)} scrollSamples=${scrollSamples.length} err=${errors.length}`);
      writeFileSync(OUT + "results.json", JSON.stringify(results, null, 1));
      await page.close();
      break;
      } catch (e) {
        console.log(`  ! ${p} @${width}: попытка ${attempt} не удалась: ${String(e.message).split("\n")[0]}`);
        try { await page?.close(); } catch {}
        if (attempt === 3) { results.push({ path: p, width, crashed: true, error: String(e.message).split("\n")[0] }); }
      }
    }
  }
  await ctx.close();
}
await browser.close();
writeFileSync(OUT + "results.json", JSON.stringify(results, null, 1));
