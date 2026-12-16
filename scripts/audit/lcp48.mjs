import {chromium} from 'playwright';
import fs from 'node:fs';
import {stand,routes,isolate} from './stand.mjs';
const file='.studio-out/dpk48/lcp-'+process.argv[2]+'.json';
const results={};
await stand(async origin=>{
 const browser=await chromium.launch();
 try {
  const page=await browser.newPage({viewport:{width:375,height:667},deviceScaleFactor:2,isMobile:true,serviceWorkers:'block'});
  await isolate(page,origin);
  await page.addInitScript(()=>{
   window.lcp=0;
   new PerformanceObserver(list=>{for(const entry of list.getEntries())window.lcp=entry.startTime}).observe({type:'largest-contentful-paint',buffered:true});
  });
  const targets=routes.filter(r=>r.id<=95||r.id>=109).sort((a,b)=>Number([14,17,22,25].includes(b.id))-Number([14,17,22,25].includes(a.id)));
  const ids=process.argv.slice(3).map(Number);
  for(const {path,id} of targets){
   if(ids.length&&!ids.includes(id))continue;
   const times=[];
   for(let i=0;i<5;i++){
    await page.goto(origin+path,{waitUntil:'load'});
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForTimeout(380);
    times.push(await page.evaluate(()=>window.lcp));
   }
   results[path]={times,median:times.includes(0)?null:[...times].sort((a,b)=>a-b)[2]};
   fs.writeFileSync(file,JSON.stringify(results,null,1));
  }
 } finally {await browser.close()}
},39749);
if(process.argv[2]==='after'){
 const before=JSON.parse(fs.readFileSync('.studio-out/dpk48/lcp-before.json'));
 const comparison=Object.entries(before).map(([path,row])=>({path,before:row.median,after:results[path]?.median??null}));
 fs.writeFileSync('.studio-out/dpk48/medians.json',JSON.stringify(comparison,null,1));
 console.log(comparison.filter(r=>r.after));
}
