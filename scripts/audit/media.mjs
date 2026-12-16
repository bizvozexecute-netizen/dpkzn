import {chromium} from "playwright";
import {stand,isolate} from "./stand.mjs";
import fs from "node:fs";

const files=fs.readdirSync("public/video/hero").filter(f=>/\.(webm|mp4)$/.test(f));
await stand(async origin=>{
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({serviceWorkers:"block"});
  await isolate(page,origin);
  await page.goto(origin+"/robots.txt");
  const results=[];
  for(const name of files){
   const result=await page.evaluate(async name=>{
     const v=document.createElement("video");
     v.muted=true;
     v.src="/video/hero/"+name;
     document.body.append(v);
     try{
       await Promise.race([
         v.play().then(()=>new Promise(r=>v.requestVideoFrameCallback(r))),
         new Promise((_,reject)=>setTimeout(()=>reject(Error("timeout")),6000))
       ]);
       return {name,width:v.videoWidth,height:v.videoHeight,duration:v.duration};
     }catch(e){return {name,error:e.message}}
     finally{v.pause();v.remove()}
   },name);
   results.push(result);
  }
  fs.writeFileSync(".studio-out/video.json",JSON.stringify(results,null,2));
  const failed=results.filter(r=>r.error||!r.width||!r.height);
  console.log({tested:files.length,failed});
  if(!files.length||failed.length)process.exitCode=1;
 }finally{await browser.close()}
},39748);
