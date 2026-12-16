import {stand,routes} from "./stand.mjs";
import fs from "node:fs";
import {promisify} from "node:util";
import {execFile} from "node:child_process";
const run=promisify(execFile);
const dir=".studio-out/lighthouse";
fs.mkdirSync(dir,{recursive:true});
const ids=process.argv.slice(2).map(Number);
await stand(async origin=>{
 for(const {path,id} of routes.filter(r=>ids.length?ids.includes(r.id):r.id<=95)){
  const file=dir+"/"+id+".json";
  try{
   await run("lighthouse",[origin+path,"--quiet","--only-categories=performance,accessibility","--output=json","--output-path="+file,"--blocked-url-patterns=https://*","--chrome-flags=--headless"],{timeout:120000});
   const {audits:a,categories:c,runtimeError}=JSON.parse(fs.readFileSync(file));
   if(runtimeError)throw Error(runtimeError.message);
   const metrics=[c.performance.score*100,a["largest-contentful-paint"].numericValue,a["cumulative-layout-shift"].numericValue,c.accessibility.score*100];
   console.log(id,path,metrics,c.accessibility.auditRefs.filter(r=>a[r.id]?.score===0).map(r=>r.id));
   if(metrics.some(x=>!Number.isFinite(x))||metrics[0]<90||metrics[1]>2500||metrics[2]>.05||metrics[3]<100)process.exitCode=1;
  }catch(e){console.error(id,e.message.slice(0,800));process.exitCode=1}
 }
},39759);
