import fs from "node:fs";
import {routes} from "./stand.mjs";
const dir=".studio-out/matrix/";
const jobs=JSON.parse(fs.readFileSync(dir+"plan.json"));
const matrix=[["id","path","engine","width","mode","observation","status","expected","fontH1","top","full","scroll","breaks","clip","overlap","spill","tap","media","errors","detail"]];
const findings=[["priority","candidate","url","width","mode","file","evidence"]];
const stats={},byType={},unknown=new Set(),fonts={};
for(const job of jobs){
 const {key,id,path,engine,width,mode,status}=job;
 const file=key+".json";
 const row=fs.existsSync(dir+file)?JSON.parse(fs.readFileSync(dir+file)):{};
 const top=key+"-top.jpg",full=key+"-full.jpg";
 const font=row.rendered?.map(f=>f.familyName).join("+")||"";
 const system=row.styles?.[0]?.startsWith("system-ui")&&width<768;
 const state=!row.key?"missing":row.error?"error":row.actual!==status?"status":
 !fs.existsSync(dir+top)||!fs.existsSync(dir+full)?"no-image":
 !row.styles?"resource":system?"system-ui":font&&(mode==="brand"?!/Unbounded|Inter/.test(font):!/Arial|Liberation Sans/.test(font))?"verify-font":"captured";
 stats[state]=(stats[state]||0)+1;
 if(row.key)fonts[font]=(fonts[font]||0)+1;
 matrix.push([id,path,engine,width,mode,state,row.actual,status,font,fs.existsSync(dir+top)?top:"",fs.existsSync(dir+full)?full:"",row.hscroll,
 ...["breaks","clipped","overlaps","spill","targets","media","errors"].map(k=>row[k]?.length),row.error]);
 function flag(type,data,priority="P2"){
   findings.push([priority,type,path,width,system?"system-ui":mode,file,JSON.stringify(data)]);
   byType[type]=(byType[type]||0)+1;
 }
 if(row.hscroll>1)flag("scroll",row.hscroll,"P1");
 for(const [text,y,tag] of row.breaks||[])flag(text.includes("₽")?"price":"word",{text,y,tag},tag==="H1"?"P1":"P2");
 for(const k of ["overlaps","clipped","spill","targets","media","errors"]){
  for(const item of row[k]||[]){
   if(item.inline||item.clamp)continue;
   flag(k,item,k==="targets"?"P3":"P2");
  }
 }
 for(const hit of row.panel?.covered||[])flag("covered",hit);
 for(const [url,hash,missing] of row.links||[]){
   if(missing)flag("anchor",hash);
   if(!routes.some(r=>r.path===url))unknown.add(url);
 }
}
for(const [name,table] of Object.entries({matrix,findings})){
 fs.writeFileSync(".studio-out/"+name+".csv","\ufeff"+table.map(row=>row.map(v=>'"'+String(v??"").replaceAll('"','""')+'"').join(",")).join("\n")+"\n");
}
console.log({jobs:jobs.length,stats,fonts,byType,unknown:[...unknown].slice(0,20)});
console.log(findings.filter(r=>r[0]==="P1").slice(0,10));
if(Object.keys(stats).some(k=>!["resource","captured"].includes(k)))process.exitCode=1;
