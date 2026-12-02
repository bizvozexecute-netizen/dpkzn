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


function inspect() {
  const vw = innerWidth;
  const vis = (el) => {
    // Содержимое свёрнутого <details> (content-visibility: hidden) не отрисовано
    if (el.checkVisibility && !el.checkVisibility()) return false;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity < 0.05) return false;
      if (e.hasAttribute("hidden") || e.getAttribute("aria-hidden") === "true" && e !== el) return false;
    }
    return true;
  };
  const isFixed = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const p = getComputedStyle(e).position;
      if (p === "fixed" || p === "sticky") return true;
    }
    return false;
  };
  const inDialog = (el) => !!el.closest("dialog, [role=dialog]");
  const srOnly = (r) => r.width <= 2 || r.height <= 2;
  const path = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.body && parts.length < 4; e = e.parentElement) {
      let s = e.tagName.toLowerCase();
      if (e.id) s += "#" + e.id;
      const c = typeof e.className === "string" ? e.className.trim().split(/\s+/).slice(0, 3).join(".") : "";
      if (c) s += "." + c;
      parts.unshift(s);
    }
    return parts.join(" > ");
  };
  const abs = (r) => ({ x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) });

  // 1. Горизонтальная прокрутка
  const hscroll = document.documentElement.scrollWidth - vw;

  // Текстовые боксы (по Range — реальные строки текста), обрезанные по
  // предкам с overflow != visible: свёрнутый FAQ, line-clamp, sr-only не в счёт
  const boxes = [];
  const clipped = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement;
    if (!el || el.closest('script,style,noscript,svg,template')) continue;
    if (isFixed(el) || inDialog(el) || !vis(el)) continue;
    const chain = [];
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible' || (cs.clip && cs.clip !== 'auto')) {
        const r = e.getBoundingClientRect();
        chain.push({ e, ox: cs.overflowX, oy: cs.overflowY, scroller: /auto|scroll/.test(cs.overflowX + cs.overflowY), sr: r.width <= 2 || r.height <= 2 || (cs.clip && cs.clip !== 'auto'), r });
      }
    }
    if (chain.some((c) => c.sr)) continue;
    const rg = document.createRange();
    rg.selectNodeContents(n);
    for (const r0 of rg.getClientRects()) {
      if (srOnly(r0)) continue;
      let l = r0.left, t = r0.top, rr = r0.right, b = r0.bottom, cutBy = null;
      for (const c of chain) {
        const nl = c.ox !== 'visible' ? Math.max(l, c.r.left) : l, nr = c.ox !== 'visible' ? Math.min(rr, c.r.right) : rr;
        const nt = c.oy !== 'visible' ? Math.max(t, c.r.top) : t, nb = c.oy !== 'visible' ? Math.min(b, c.r.bottom) : b;
        const lost = (rr - l) - (nr - nl) > 2 || (b - t) - (nb - nt) > 2;
        if (lost && !c.scroller && !cutBy) cutBy = c.e;
        l = nl; rr = nr; t = nt; b = nb;
      }
      if (rr - l < 2 || b - t < 2) continue; // полностью скрыт — не виден, не мешает
      const text = n.textContent.trim().slice(0, 40);
      boxes.push({ el, r: { l: l + scrollX, t: t + scrollY, rr: rr + scrollX, b: b + scrollY }, text });
      if (cutBy) {
        const cs = getComputedStyle(cutBy);
        const clamp = +cs.webkitLineClamp > 0;
        clipped.push({ text, clamp, cut: Math.round(Math.max((r0.right - r0.left) - (rr - l), (r0.bottom - r0.top) - (b - t))), by: path(cutBy), at: { x: Math.round(l + scrollX), y: Math.round(t + scrollY) }, p: path(el) });
      }
      if (rr > vw + 1 && !chain.length) clipped.push({ text, cut: Math.round(rr - vw), by: 'край экрана', at: { x: Math.round(l), y: Math.round(t + scrollY) }, p: path(el) });
    }
  }
  // 2. Наложения текст-на-текст из разных элементов (не предок/потомок)
  const overlaps = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.r.t > b.r.b || b.r.t > a.r.b) continue;
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.r.rr, b.r.rr) - Math.max(a.r.l, b.r.l);
      const h = Math.min(a.r.b, b.r.b) - Math.max(a.r.t, b.r.t);
      if (w > 3 && h > 3) {
        overlaps.push({ a: a.text, b: b.text, w: Math.round(w), h: Math.round(h), at: { x: Math.round(Math.max(a.r.l, b.r.l)), y: Math.round(Math.max(a.r.t, b.r.t)) }, pa: path(a.el), pb: path(b.el) });
      }
    }
  }
  // 4. Зоны касания
  const targets = [];
  const tapStats = { measured: 0, inline: 0, minH: Infinity, minW: Infinity, minText: "" };
  const sel = "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], label[for]";
  for (const el of document.querySelectorAll(sel)) {
    if (inDialog(el) || !vis(el)) continue;
    const r = el.getBoundingClientRect();
    if (srOnly(r)) continue;
    // Чекбокс/радио внутри label — меряем label
    let m = r;
    const lab = (el.matches("input[type=checkbox],input[type=radio]") && el.closest("label")) || null;
    if (lab) m = lab.getBoundingClientRect();
    // Ссылка внутри абзаца текста — исключение WCAG 2.5.8 (inline)
    const par = el.parentElement;
    const inline = el.tagName === "A" && getComputedStyle(el).display === "inline" && par && par.textContent.trim().length > el.textContent.trim().length + 5;
    if (inline) tapStats.inline++;
    else {
      tapStats.measured++;
      const s = Math.min(m.height, m.width);
      if (s < Math.min(tapStats.minH, tapStats.minW)) tapStats.minText = (el.textContent || el.getAttribute("aria-label") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 30);
      tapStats.minH = Math.min(tapStats.minH, Math.round(m.height));
      tapStats.minW = Math.min(tapStats.minW, Math.round(m.width));
    }
    if (m.height >= 44 && m.width >= 44) continue;
    targets.push({ tag: el.tagName.toLowerCase(), text: (el.textContent || el.getAttribute("aria-label") || el.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 40), w: Math.round(m.width), h: Math.round(m.height), inline, fixed: isFixed(el), ...abs(m), p: path(el) });
  }
  // 6. Карточки/дети, вылезающие за контейнер (не карусели)
  const spill = [];
  for (const el of document.querySelectorAll("main *")) {
    const cs = getComputedStyle(el);
    if (!(cs.display.includes("grid") || cs.display.includes("flex"))) continue;
    if (["auto", "scroll", "hidden", "clip"].includes(cs.overflowX)) continue;
    if (!vis(el) || isFixed(el)) continue;
    const r = el.getBoundingClientRect();
    if (srOnly(r)) continue;
    for (const ch of el.children) {
      const c = ch.getBoundingClientRect();
      if (srOnly(c) || !vis(ch)) continue;
      const cps = getComputedStyle(ch).position;
      if (cps === "absolute" || cps === "fixed") continue;
      const d = Math.max(c.right - r.right, r.left - c.left);
      if (d > 2) spill.push({ by: Math.round(d), p: path(ch), parent: path(el), ...abs(c) });
    }
  }
  return { hscroll, overlaps, clipped, targets, tapStats, spill, docH: document.documentElement.scrollHeight };
}

function panelCover() {
  const panel = document.querySelector("[data-sticky-cta]") || document.querySelector("div.fixed.z-70");
  if (!panel) return { panel: false, covered: [] };
  const inner = panel.firstElementChild || panel;
  const cs = getComputedStyle(panel), ci = getComputedStyle(inner);
  const on = cs.display !== "none" && +cs.opacity > 0.05 && +ci.opacity > 0.05 && cs.visibility !== "hidden" && ci.pointerEvents !== "none" && cs.pointerEvents !== "none";
  const pr = inner.getBoundingClientRect();
  if (!on || pr.top >= innerHeight || pr.height < 4) return { panel: false, covered: [] };
  const covered = [];
  for (const el of document.querySelectorAll("main a[href], main button, main input, main select, main textarea, footer a[href], footer button")) {
    if (panel.contains(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (getComputedStyle(el).visibility === "hidden") continue;
    if (r.bottom > pr.top + 2 && r.top < pr.bottom && r.top < innerHeight && r.bottom > 0) {
      // Под панелью, если точка в середине перекрытия отдаётся панели
      const y = (Math.max(r.top, pr.top) + Math.min(r.bottom, pr.bottom)) / 2;
      const hit = document.elementFromPoint(r.left + r.width / 2, y);
      if (hit && panel.contains(hit)) covered.push({ text: el.textContent.trim().replace(/\s+/g, " ").slice(0, 40), top: Math.round(r.top), bottom: Math.round(r.bottom), panelTop: Math.round(pr.top) });
    }
  }
  return { panel: true, panelTop: Math.round(pr.top), covered };
}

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
