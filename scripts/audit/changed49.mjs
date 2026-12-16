import {chromium} from "playwright";
import {stand,routes,isolate} from "./stand.mjs";
import {inspect} from "./geometry.mjs";
import fs from "node:fs";
const root=".studio-out/49/screens/";
fs.mkdirSync(root,{recursive:true});
const rows=[];
await stand(async origin=>{
 const browser=await chromium.launch();
 try{
  for(const {path,status} of routes.filter(r=>["/","/portfolio/bmw-x5-ppf","/portfolio/bmw-420d-detailing","/ustanovka-signalizacii/starline"].includes(r.path))){
   for(const width of [375,1440]){
    const home=path==="/";
    const name=(home?"home":path.split("/").pop())+"-"+width;
    const page=await browser.newPage({viewport:{width,height:width===375?667:900},reducedMotion:"reduce",serviceWorkers:"block"});
    try{
     await isolate(page,origin,false,false);
     const response=await page.goto(origin+path);
     await page.evaluate(()=>document.fonts.ready);
     await page.waitForTimeout(500);
     const initial=await page.evaluate(()=>performance.getEntriesByType("resource").some(r=>r.name.includes("anatomy.json")));
     await page.screenshot({path:root+name+"-top.jpg",quality:86});
     const alarm=path.endsWith("/starline");
     const block=page.locator(home?"#anatomy":alarm?"#alarm-form":"[data-work-nav]");
     await block.evaluate(e=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY-105));
     if(home)await page.locator("#anatomy button").first().waitFor({timeout:8000});
     await page.waitForTimeout(550);
     await page.screenshot({path:root+name+".jpg",quality:90});
     if(alarm)await block.locator("button[type=submit]").evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));
     await page.waitForTimeout(300);
     const info=await block.evaluate(e=>{
      const link=e.querySelector(".home-sh a");
      const r=document.createRange();
      if(link)r.selectNodeContents(link);
      const last=Math.max(...[...e.querySelectorAll("a")].map(a=>a.getBoundingClientRect().bottom));
      return {lines:link?r.getClientRects().length:null,gap:e.hasAttribute("data-work-nav")?document.querySelector("#quiz").getBoundingClientRect().top-last:null,
       motion:document.getAnimations().filter(a=>a.playState==="running"&&a.effect.getTiming().duration>100).length,
       videos:[...document.querySelectorAll("video")].filter(v=>!v.paused).length};
     });
     const {tapStats,hscroll,targets}=await page.evaluate(inspect);
     await page.addScriptTag({path:"node_modules/axe-core/axe.min.js"});
     const issues=await page.evaluate(async()=>{
      const {violations,incomplete}=await window.axe.run({runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}});
      return {violations:violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),incomplete:incomplete.map(v=>v.id)};
     });
     const row={path,width,name,status:response.status(),initial,...info,hscroll,tapStats,small:targets.filter(t=>!t.inline),...issues};
     rows.push(row);
     console.log(name,info.gap,info.lines,tapStats.minW,tapStats.minH,issues.violations.map(v=>v[0]),info.motion,info.videos);
     if(status!==row.status||hscroll||info.motion||info.videos||row.small.length||issues.violations.length||
        (home?width===1440&&info.lines!==1:!alarm&&info.gap<(width===375?32:48)))process.exitCode=1;
    }finally{await page.close()}
   }
  }
 }finally{
  fs.writeFileSync(root+"results.json",JSON.stringify(rows,null,2));
  await browser.close();
 }
},39757);
