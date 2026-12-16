import {stand} from "./stand.mjs";
import fs from "node:fs";
import {promisify} from "node:util";
import {execFile} from "node:child_process";
const run=promisify(execFile);
const target=process.argv[2];
const path={home:"/",hub:"/ustanovka-signalizacii",work:"/portfolio/audi-detailing"}[target];
if(!path)throw Error("home | hub | work");
const dir=".studio-out/49/"+target;
fs.mkdirSync(dir,{recursive:true});
const rows=[];
for(let n=1;n<=(target==="work"?1:5);n++){
 for(const phase of target==="work"?["after"]:["before","after"]){
  const cwd=phase==="after"?process.cwd():".studio-tmp/"+(target==="home"?"before49":"old48");
  await stand(async origin=>{
   await (await fetch(origin+path)).text();
   const file=dir+"/"+phase+n+".json";
   await run("lighthouse",[origin+path,"--quiet","--only-categories=performance,accessibility","--output=json","--output-path="+file,"--blocked-url-patterns=https://*","--chrome-flags=--headless"],{timeout:120000});
   const {audits:a,categories:c,runtimeError}=JSON.parse(fs.readFileSync(file));
   if(runtimeError)throw Error(runtimeError.message);
   const parts=a["lcp-breakdown-insight"].details.items;
   const row={phase,n,score:Math.round(c.performance.score*100),lcp:a["largest-contentful-paint"].numericValue,
    tbt:a["total-blocking-time"].numericValue,cls:a["cumulative-layout-shift"].numericValue,
    aa:100*c.accessibility.score,requests:a["network-requests"].details.items.filter(x=>x.url.includes("anatomy.json")).length,
    ...Object.fromEntries(parts[0].items.map(x=>[x.subpart,x.duration])),element:parts[1]?.selector};
   console.log(row);
   rows.push(row);
   fs.writeFileSync(dir+"/results.json",JSON.stringify(rows,null,2));
  },39759,cwd);
 }
}
for(const phase of new Set(rows.map(r=>r.phase))){
 const group=rows.filter(r=>r.phase===phase);
 for(const k of Object.keys(group[0]).filter(k=>typeof group[0][k]==="number")){
  const v=group.map(r=>r[k]).sort((a,b)=>a-b);
  console.log(phase,k,v[0],v[Math.floor(v.length/2)],v.at(-1));
 }
}
