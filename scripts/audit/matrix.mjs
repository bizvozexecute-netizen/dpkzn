import {chromium,webkit} from "playwright";
import fs from "node:fs";
import {routes,stand,isolate,ensureFonts} from "./stand.mjs";
import {inspect,panelCover} from "./geometry.mjs";

const out=".studio-out/matrix";
fs.mkdirSync(out,{recursive:true});
const jobs=[];
for(const [engine,widths] of [["chromium",[375,1440,320,390,768,1024,1280]],["webkit",[390]]])
  for(const width of widths)for(const route of routes)for(const mode of ["brand","fallback"]){
    const key=[route.id,engine,width,mode].join("-");
    jobs.push({...route,engine,width,mode,key});
  }
fs.writeFileSync(out+"/plan.json",JSON.stringify(jobs));
function extra(){
  const breaks=[],media=[],links=[],walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  for(let n=walker.nextNode();n;n=walker.nextNode()){
    if(n.parentElement.closest("script,style,noscript,svg,[hidden],[aria-hidden=true]"))continue;
    for(const m of n.data.matchAll(/\d[\d \u00a0\u202f]*₽|[\p{L}]{4,}/gu)){
      const range=new Range();
      range.setStart(n,m.index);range.setEnd(n,m.index+m[0].length);
      const rects=[...range.getClientRects()].filter(r=>r.width>1&&r.height>2);
      if(rects.some(r=>Math.abs(r.top-rects[0].top)>3))
        breaks.push([m[0],Math.round(rects[0].y),n.parentElement.tagName]);
    }
  }
  for(const el of document.querySelectorAll("img,video")){
    if(!el.getClientRects().length)continue;
    if(el.tagName==="IMG"?!el.naturalWidth:el.error||!el.readyState)media.push(el.currentSrc||el.src||el.poster);
  }
  for(const a of document.links)if(a.origin===location.origin)
    links.push([a.pathname+a.search,a.hash,a.pathname===location.pathname&&!!a.hash&&!document.getElementById(decodeURIComponent(a.hash.slice(1)))]);
  return {breaks,media,links:[...new Map(links.map(l=>[l.join(),l])).values()],h1:document.querySelector("h1")?.innerText,
    fonts:[...new Set([...document.fonts].filter(f=>f.status==="loaded").map(f=>f.family))]};
}
async function scan(browser,origin,job){
  const {key,mode,width,engine,path}=job, base=out+"/"+key;
  const page=await browser.newPage({viewport:{width,height:width===320?640:width===375?812:width===390?844:width===768?1024:900},
    deviceScaleFactor:1,isMobile:engine==="webkit",hasTouch:width<768,serviceWorkers:"block"});
  const errors=new Set(),result={...job};
  try{
    result.posts=await isolate(page,origin,mode==="fallback",false);
    if(path==="/favicon.ico"||path==="/icon.svg"){
      const icon=await page.request.get(origin+path,{maxRedirects:0});
      result.actual=icon.status();
      result.contentType=icon.headers()["content-type"];
      result.size=(await icon.body()).length;
      if(result.actual!==job.status)throw Error("HTTP "+result.actual);
      if(result.contentType.startsWith("image/")){
        await page.setContent('<img alt="icon" src="data:'+result.contentType.split(";")[0]+';base64,'+(await icon.body()).toString("base64")+'">');
        await page.locator("img").evaluate(i=>i.decode());
        result.iconPreview=true;
        for(const fullPage of [false,true])await page.screenshot({path:base+(fullPage?"-full.jpg":"-top.jpg"),fullPage});
      }
      return;
    }
    page.on("pageerror",e=>errors.add(e.message));
    page.on("console",m=>{if(m.type()==="error")errors.add(m.text().slice(0,200))});
    page.on("response",r=>{if(r.status()>=400)errors.add(r.status()+" "+r.url())});
    let response=await page.goto(origin+path,{waitUntil:"domcontentloaded",timeout:30000});
    let first=response.request();
    while(first.redirectedFrom())first=first.redirectedFrom();
    result.actual=(await first.response()).status();
    if(response.request()!==first&&new URL(page.url()).origin===origin)
      response=await page.goto(page.url(),{waitUntil:"domcontentloaded"});
    result.final=response.status();
    result.url=page.url();
    if(response.headers()["content-type"]?.includes("text/html")){
      result.adjust=await page.evaluate(ensureFonts,mode);
      await page.evaluate(async()=>{
        const pause=ms=>new Promise(r=>setTimeout(r,ms));
        for(let y=0;y<document.documentElement.scrollHeight&&y<120000;y+=innerHeight*.8){
          scrollTo({top:y,behavior:"instant"});await pause(45);
        }
        await Promise.race([pause(4500),Promise.allSettled([
          ...Array.from(document.images,i=>{i.loading="eager";return i.decode()}),
          ...Array.from(document.querySelectorAll("video"),v=>{
            if(v.readyState||v.error||!v.getClientRects().length)return;
            v.preload="metadata";
            return new Promise(r=>{v.onloadedmetadata=r;v.onerror=r});
          })
        ])]);
        await document.fonts.ready;
      });
      result.panel=await page.evaluate(panelCover);
      await page.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
      await page.waitForTimeout(500);
      if(width<768&&await page.evaluate(()=>getComputedStyle(document.body).fontFamily.startsWith("system-ui"))){
        result.adjust=await page.evaluate(ensureFonts,mode);
        await page.waitForTimeout(200);
      }
      Object.assign(result,await page.evaluate(inspect),await page.evaluate(extra));
      await page.emulateMedia({reducedMotion:"reduce"});
      await page.waitForTimeout(120);
      result.motion=await page.evaluate(()=>({
        reduced:matchMedia("(prefers-reduced-motion: reduce)").matches,
        running:document.getAnimations().filter(a=>a.playState==="running"&&a.effect?.getTiming().duration>100).map(a=>a.animationName||a.transitionProperty||"other"),
        videos:[...document.querySelectorAll("video")].filter(v=>!v.paused&&v.getClientRects().length).map(v=>v.currentSrc)
      }));
      result.styles=await page.evaluate(()=>[document.body,document.querySelector("h1"),document.querySelector("button")].filter(Boolean).map(e=>getComputedStyle(e).fontFamily));
      if(engine==="chromium"){
        const cdp=await page.context().newCDPSession(page);
        await cdp.send("DOM.enable");await cdp.send("CSS.enable");
        const {root}=await cdp.send("DOM.getDocument");
        const {nodeId}=await cdp.send("DOM.querySelector",{nodeId:root.nodeId,selector:"h1"});
        if(nodeId)result.rendered=(await cdp.send("CSS.getPlatformFontsForNode",{nodeId})).fonts;
      }
    }
    for(const fullPage of [false,true])await page.screenshot({path:base+(fullPage?"-full.jpg":"-top.jpg"),quality:73,fullPage,timeout:15000});
  }catch(e){result.error=e.message.slice(0,400)}
  finally{
    result.errors=[...errors];
    fs.writeFileSync(base+".json",JSON.stringify(result));
    await page.close().catch(()=>{});
  }
  if(result.error||result.status!==result.actual){console.log(key,result.error||result.actual);process.exitCode=1}
}
await stand(async origin=>{
  for(const [name,type] of Object.entries({chromium,webkit})){
    const queue=jobs.filter(j=>{
      if(j.engine!==name||process.argv[2]&&!new RegExp(process.argv[2]).test(j.key))return false;
      const file=out+"/"+j.key+".json";
      if(!fs.existsSync(file))return true;
      const prev=JSON.parse(fs.readFileSync(file));
      return prev.error||prev.styles?.[0]?.startsWith("system-ui")||
        prev.mode==="brand"&&prev.rendered?.some(f=>!f.isCustomFont);
    });
    if(!queue.length)continue;
    const wk=process.env.STUDIO_TOOLS+"/webkit/webkit-2248/pw_run.sh";
    let crashes=0;
    while(queue.length){
      const browser=await type.launch(name==="webkit"&&fs.existsSync(wk)?{executablePath:wk}:{});
      const chunk=queue.splice(0,30);
      try{
        await Promise.all(Array.from({length:Number(process.env.QA_WORKERS||2)},async()=>{
          while(chunk.length&&browser.isConnected())await scan(browser,origin,chunk.shift());
        }));
      }catch(e){
        if(browser.isConnected()||++crashes>3)throw e;
        console.error(e.message);
        process.exitCode=1;
      }finally{await browser.close()}
      queue.unshift(...chunk);
    }
  }
});
