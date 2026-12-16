import {chromium} from "playwright";
import {stand,isolate} from "./stand.mjs";
import fs from "node:fs";
const rows=[];
for(let i=0;i<5;i++)for(const phase of ["before","after"]){
 await stand(async origin=>{
  const path="/ustanovka-signalizacii";
  await (await fetch(origin+path)).text();
  const browser=await chromium.launch();
  try{
   const page=await browser.newPage({viewport:{width:375,height:667},deviceScaleFactor:2,isMobile:true});
   await isolate(page,origin,false,false);
   await page.addInitScript(()=>{
    new PerformanceObserver(list=>{
     for(const e of list.getEntries())window.last={lcp:e.startTime,tag:e.element?.tagName,url:e.url};
    }).observe({type:"largest-contentful-paint",buffered:true});
   });
   await page.goto(origin+path);
   await page.waitForTimeout(600);
   const row=await page.evaluate(()=>{
    const res=performance.getEntriesByName(window.last.url)[0];
    const ttfb=performance.getEntriesByType("navigation")[0].responseStart;
    return {...window.last,ttfb,start:res?.startTime,end:res?.responseEnd,bytes:res?.transferSize,
     image:document.querySelector("main picture img")?.outerHTML};
   });
   rows.push({phase,...row});
   console.log(phase,row.lcp,row.ttfb,row.start,row.end,row.bytes,i===0?row.image:"");
  }finally{await browser.close()}
 },39759,phase==="before"?".studio-tmp/old48":process.cwd());
}
fs.writeFileSync(".studio-out/49/hub/native.json",JSON.stringify(rows,null,2));
