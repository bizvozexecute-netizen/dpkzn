import fs from "node:fs";
import {routes} from "./stand.mjs";
const root=".studio-out/";
function read(path){
  if(fs.existsSync(root+path))return JSON.parse(fs.readFileSync(root+path));
}
const plan=read("matrix/plan.json");
const rows=plan.map(job=>({...job,result:read("matrix/"+job.key+".json")}));
const active=rows.filter(r=>r.result);
const html=active.filter(r=>r.result.styles);
const summary={planned:plan.length,observed:active.length,html:html.length,
 pairs:routes.filter(r=>["brand","fallback"].every(mode=>[375,1440].every(w=>fs.existsSync(root+"matrix/"+r.id+"-chromium-"+w+"-"+mode+"-top.jpg")))).length,
 fullPairs:routes.filter(r=>["brand","fallback"].every(mode=>[375,1440].every(w=>fs.existsSync(root+"matrix/"+r.id+"-chromium-"+w+"-"+mode+"-full.jpg")))).length,
 errors:active.filter(r=>r.result.error).length,
 unexpected:active.filter(r=>r.result.actual!==r.status).length,
 missing:rows.length-active.length};
for(const [label,predicate] of Object.entries({
 scroll:r=>r.hscroll,small:r=>r.tapStats?.minW<44||r.tapStats?.minH<44,
 overlaps:r=>r.overlaps?.length,clip:r=>r.clipped?.some(c=>!c.clamp),
 motion:r=>r.motion?.running.length||r.motion?.videos.length,
 blockedBrand:r=>r.mode==="brand"&&r.rendered?.some(f=>!f.isCustomFont),
 fallback:r=>r.mode==="fallback"&&r.rendered?.some(f=>f.familyName==="Liberation Sans")
})){
 const matches=html.filter(r=>predicate(r.result));
 summary[label]=[matches.length,new Set(matches.map(r=>r.id)).size,matches[0]?.key];
}
console.log(summary);
const review=html.map(({key,path,result:r})=>({key,path,
 taps:r.targets.filter(t=>!t.inline),motion:r.motion?.running.length||r.motion?.videos.length?r.motion:null,
 clipping:r.clipped.filter(c=>!c.clamp),overlaps:r.overlaps
})).filter(s=>s.taps.length||s.motion||s.clipping.length||s.overlaps.length);
fs.writeFileSync(root+"review49.json",JSON.stringify(review,null,1));
for(const key of ["taps","motion","clipping"]){
 const samples=review.filter(s=>key==="motion"?s.motion:s[key].length);
 console.log(key,[...new Set(samples.map(s=>s.path))].slice(0,12),samples[0]?.[key]?.[0]||samples[0]?.[key]);
}
for(const {id,path} of routes){
 const file=read("lighthouse/"+id+".json");
 if(!file?.audits)continue;
 const a=file.audits;
 console.log(path, "LCP",a["largest-contentful-paint"].numericValue,"TBT",a["total-blocking-time"].numericValue,
 a["label-content-name-mismatch"]?.details?.items?.[0]?.node?.snippet);
}
const link=(p,t)=>fs.existsSync(root+p)?'<a href="'+p+'">'+t+'</a>':"—";
const cols=["brand","fallback"].flatMap(m=>[375,1440].map(w=>w+"-"+m));
let doc='<meta charset=utf-8><title>DPK-49</title><style>body{font:15px system-ui}td,th{padding:7px;border-bottom:1px solid #ccc}th{position:sticky;top:0;background:white}</style><h1>DPK-49 · Локальная проверка</h1>';
doc+='<p>Записано '+summary.observed+' из '+plan.length+' наблюдений. Ошибок выполнения '+summary.errors+'. HTML с измерениями '+html.length+'. Прочерк означает отсутствие файла. Наличие снимка не означает прохождение проверки.</p>';
doc+='<table><tr>'+["№","URL","HTML",...cols,"Lighthouse · балл / LCP мс / CLS / доступность"].map(c=>'<th>'+c+'</th>').join("")+'</tr>';
for(const {path,id} of routes){
 const lh=read("lighthouse/"+id+".json");
 const metrics=lh?.categories?.performance?.score!=null?[Math.round(lh.categories.performance.score*100),Math.round(lh.audits["largest-contentful-paint"].numericValue),lh.audits["cumulative-layout-shift"].numericValue?.toFixed(3),Math.round(lh.categories.accessibility.score*100)].join(" / "):"ошибка";
 const cells=cols.map(c=>{
   const base="matrix/"+id+"-chromium-"+c;
   return [link(base+"-top.jpg","верх"),link(base+"-full.jpg","вся"),link(base+".json","данные")].join(" ");
 });
 doc+='<tr>'+[id,path,html.filter(r=>r.id===id).length,...cells,link("lighthouse/"+id+".json",metrics)].map(t=>'<td>'+t+'</td>').join("")+'</tr>';
}
fs.writeFileSync(root+"DPK-49.html",doc+"</table>");
fs.writeFileSync(root+"coverage49.json",JSON.stringify(summary,null,2));
for(const r of html.filter(r=>r.width===375&&r.mode==="brand"&&[1,14,22,31,91].includes(r.id))){
 const {tapStats,motion,rendered,overlaps,clipped}=r.result;
 console.log(r.path,tapStats,motion,rendered,overlaps?.[0],clipped?.[0]);
}
