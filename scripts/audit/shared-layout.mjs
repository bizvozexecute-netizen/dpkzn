import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
import { stand, isolate, routes } from "./stand.mjs";

async function ensureFonts(mode) {
  if (mode === "fallback") {
    const face = new FontFace("Arial", 'local("Liberation Sans")');
    await face.load();
    document.fonts.add(face);
  }
  await document.fonts.ready;
}

const out = ".studio-out/shared";
fs.mkdirSync(out, { recursive: true });
const rows = [];
const problems = [];
const targets = [1, 2, 17, 18, 21, 22, 23, 24, 25, 26, 64, 88, 94, 95];

function measure() {
  const issues = [];
  const all = selector => [...document.querySelectorAll(selector)].filter(el => el.checkVisibility());
  if (document.documentElement.scrollWidth > innerWidth) {
    issues.push("page " + document.documentElement.scrollWidth);
    for (const el of all("body *").filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+2 && getComputedStyle(el).overflowX==="visible").slice(-6))
      issues.push(el.outerHTML.slice(0,100)+" "+el.scrollWidth);
    for (const el of all("main *, footer *").filter(el=>el.getBoundingClientRect().right>innerWidth+1 && !el.closest('[class*="overflow-x-auto"]')).slice(0,4))
      issues.push(el.outerHTML.slice(0,110));
  }
  for (const el of all("header,footer,h1,.ds-package,.ds-package p,.ds-package button,#mobile-menu,#service-menu,[role=dialog],[data-inline-cta]")) {
    if (el.scrollWidth > el.clientWidth + 1)
      issues.push("overflow " + el.tagName + " " + el.innerText.slice(0, 30) + " " + el.scrollWidth + "/" + el.clientWidth);
  }
  for (const el of all("header a,header button,footer a,footer button,#mobile-menu :is(a,button),[data-price-root] button,[data-inline-cta] :is(button,a),[role=dialog] button,nav[aria-label='Хлебные крошки'] a,[data-floating] :is(a,button)")) {
    const r = el.getBoundingClientRect();
    if (Math.min(r.width, r.height) < 44)
      issues.push("target " + el.outerHTML.slice(0, 70) + " " + r.width + "x" + r.height);
  }
  for (const el of all(".ds-package .text-price")) {
    if (el.clientHeight > parseFloat(getComputedStyle(el).lineHeight) * 1.5) issues.push("price " + el.innerText);
  }
  if (getComputedStyle(document.documentElement).scrollBehavior !== "auto") issues.push("motion");
  // Only solid, opaque surfaces. Photos and gradients require visual review.
  const luminance = color => color.match(/\d+/g).slice(0,3).reduce((sum,value,i)=>{
    const v = Number(value)/255;
    return sum + [0.2126,0.7152,0.0722][i]*(v<=.04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
  },0);
  let samples = 0;
  for(const el of all("footer *, header *, .ds-package *, #mobile-menu *, [role=dialog] *, [data-inline-cta] *")) {
    if(![...el.childNodes].some(n=>n.nodeType===3 && n.textContent.trim())) continue;
    const style = getComputedStyle(el);
    if(!style.color.startsWith("rgb(")) continue;
    for(let node=el;node;node=node.parentElement){
      const {backgroundColor:bg, backgroundImage, opacity} = getComputedStyle(node);
      if(backgroundImage!=="none" || opacity!=="1") break;
      if(bg==="rgba(0, 0, 0, 0)") continue;
      if(!bg.startsWith("rgb(")) break;
      const [dark,light] = [bg,style.color].map(luminance).sort((a,b)=>a-b);
      const contrast = (light+.05)/(dark+.05);
      const large = parseFloat(style.fontSize)>=(Number(style.fontWeight)>=700?18.67:24);
      if(contrast<(large?3:4.5)) issues.push("contrast "+contrast.toFixed(2)+" "+el.innerText.slice(0,30));
      samples++;
      break;
    }
  }
  return {issues,samples};
}

await stand(async origin => {
  const browser = await chromium.launch();
  try {
    await Promise.all(["brand","fallback"].map(async mode => {
      const page = await browser.newPage({reducedMotion:"reduce", serviceWorkers:"block"});
      page.setDefaultTimeout(7500);
      await isolate(page, origin, mode === "fallback",false);
      const session = await page.context().newCDPSession(page);
      await session.send("DOM.enable");
      await session.send("CSS.enable");
      const shot = name => process.argv.includes("--no-shots") ? undefined : page.screenshot({path:out + "/" + name + "-" + mode + ".jpg", quality:76});
      const check = async (path,width,state) => {
        const {issues,samples} = await page.evaluate(measure);
        const row = {path,width,mode,state,issues,samples};
        rows.push(row);
        if (issues.length) problems.push(row);
      };
      for (const {id,path} of routes.filter(r => process.argv.includes("--quick") ? [17,21,88].includes(r.id) : targets.includes(r.id) || r.path.includes("polirovka-work-"))) {
        // Start each navigation at the narrowest size. Otherwise the first
        // measurement may still use the previous page's desktop media rules.
        await page.setViewportSize({width:320,height:812});
        const res = await page.goto(origin+path,{waitUntil:"load",timeout:30000});
        assert.equal(res.status(),200,path);
        await page.evaluate(ensureFonts,mode);
        const { root } = await session.send("DOM.getDocument");
        const { nodeId } = await session.send("DOM.querySelector",{nodeId:root.nodeId,selector:"h1"});
        const { fonts } = await session.send("CSS.getPlatformFontsForNode",{nodeId});
        const actual = fonts.map(f=>f.familyName);
        console.log(id,mode,actual);
        if (!actual.includes(mode==="fallback"?"Liberation Sans":"Unbounded"))
          problems.push({path,mode,issues:["font "+actual]});
        for (const width of [320,375,768,1024,1440]) {
          await page.setViewportSize({width,height:width < 768 ? 812 : 900});
          await page.waitForFunction(w=>matchMedia("(width: "+w+"px)").matches,width);
          await page.evaluate(() => window.scrollTo(0,0));
          await page.evaluate(async () => {
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            await document.fonts.ready;
          });
          await check(path,width,"page");
          if ([375,1440].includes(width)) await shot(id+"-"+width);
          const price = page.locator(".ds-package").first();
          if ([17,21,22,23,24,25,26].includes(id) && await price.count()) {
            await price.evaluate(el => el.scrollIntoView({block:"center"}));
            await check(path,width,"price");
            if ([320,768,1440].includes(width)) await shot(id+"-price-"+width);
          }
        }
      }
      for (const width of [375,1440]) {
        await page.setViewportSize({width,height:812});
        await page.goto(origin+"/");
        await page.evaluate(ensureFonts,mode);
        await session.send("Emulation.setPageScaleFactor",{pageScaleFactor:2});
        assert.equal(await page.evaluate(()=>visualViewport.scale),2);
        await check("/",width,"zoom");
        await session.send("Emulation.setPageScaleFactor",{pageScaleFactor:1});
        const trigger = page.locator(width===375 ? "[aria-controls=mobile-menu]" : "header nav button").first();
        await trigger.press("Enter");
        const menu = page.locator(width===375 ? "#mobile-menu" : "#service-menu");
        await menu.waitFor();
        if(width===375) assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).overflowY),"hidden");
        if(width===375) await menu.locator("button").first().press("Enter");
        await check("/",width,"menu");
        await shot("menu-"+width);
        await menu.locator("a").first().focus();
        await page.keyboard.press("Escape");
        await menu.waitFor({state:"detached"});
        assert.ok(await trigger.evaluate(el => el===document.activeElement));
        await page.locator("footer").evaluate(el => el.scrollIntoView());
        if(width===375) await page.locator("footer button").first().press("Enter");
        await check("/",width,"footer");
        await shot("footer-"+width);
        await page.goto(origin+"/tonirovka");
        await page.evaluate(ensureFonts,mode);
        const action = page.getByText("Расчёт по фото",{exact:true}).first();
        await action.press("Enter");
        const sheet = page.locator('[role=dialog]:visible').first();
        await sheet.waitFor();
        assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).overflowY),"hidden");
        await check("/tonirovka",width,"photo");
        await shot("sheet-"+width);
        await page.keyboard.press("Shift+Tab");
        assert.ok(await sheet.evaluate(el=>el.contains(document.activeElement)));
        await sheet.locator("input[type=tel]").first().focus();
        await page.evaluate(() => {
          Object.defineProperty(visualViewport,"height",{value:380,configurable:true});
          visualViewport.dispatchEvent(new Event("resize"));
        });
        if(width===375) {
          const box = await sheet.boundingBox();
          assert.ok(box.y + box.height <= 381);
          await shot("keyboard-"+width);
        }
        await page.keyboard.press("Escape");
        await page.locator('[aria-hidden=true][inert] [role=dialog]').waitFor({state:"attached"});
        assert.ok(await action.evaluate(el=>el===document.activeElement));
      }
    }));
  } finally {
    await browser.close();
    fs.writeFileSync(out+"/checks.json",JSON.stringify(rows,null,2));
    console.log(rows.length,"checks,",problems.length,"with issues", [...new Set(problems.flatMap(p=>p.issues))].slice(0,25));
  }
  assert.equal(problems.length,0);
});
