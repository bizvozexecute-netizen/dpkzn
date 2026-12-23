import fs from "node:fs";
import {routes} from "./stand.mjs";
const dir=".studio-out/";
const jobs=JSON.parse(fs.readFileSync(dir+"matrix/plan.json"));
const escape=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const headers=["320","375","390","768","1024","1280","1440","WebKit 390"];
let shots=0,complete=0,missing=0,bad=0;
function cell(j){
 const file="matrix/"+j.key;
 const label=j.mode==="brand"?"Ф":"З";
 if(!fs.existsSync(dir+file+".json")){missing++;return '<span class="bad">'+label+' —</span>'}
 const r=JSON.parse(fs.readFileSync(dir+file+".json"));
 const top=fs.existsSync(dir+file+"-top.jpg"),full=fs.existsSync(dir+file+"-full.jpg");
 shots+=Number(top)+Number(full);
 const font=r.rendered?.map(f=>f.familyName).join(", ");
 const warn=r.error||r.actual!==r.status||!top||!full||r.styles?.[0]?.startsWith("system-ui")||
   font&&(j.mode==="brand"?!/Unbounded|Inter/.test(font):!/Arial|Liberation Sans/.test(font));
 if(warn)bad++;else complete++;
 return '<span class="'+(warn?'bad':'')+'"><a href="'+file+'.json" title="'+escape(font||"HTTP "+r.actual)+'">'+label+'</a> '+
 (top?'<a href="'+file+'-top.jpg">↑</a>':'—')+" "+(full?'<a href="'+file+'-full.jpg">↕</a>':'—')+'</span>';
}
const metrics=["url,performance,accessibility,LCP_ms,CLS,file,status,accessibilityFailures"];
const counts={measured:0,slow:0,lcpOver:0,clsOver:0,accessibilityIssues:0};
const rows=routes.map(({id,path})=>{
 const f="lighthouse/"+id+".report";
 let details="—",status=id>=96&&id<=101||id>=104&&id<=107?"resource":"missing";
 if(fs.existsSync(dir+f+".json")){
  const {categories:c,audits:a,requestedUrl,runtimeError}=JSON.parse(fs.readFileSync(dir+f+".json"));
  const p=c?.performance?.score,acc=c?.accessibility?.score,lcp=a?.["largest-contentful-paint"]?.numericValue,cls=a?.["cumulative-layout-shift"]?.numericValue;
  status="invalid";
  if(!runtimeError&&requestedUrl===new URL(path,requestedUrl).href&&[p,acc,lcp,cls].every(Number.isFinite)){
    const issues=c.accessibility.auditRefs.filter(r=>a[r.id]?.score===0).map(r=>r.id);
    counts.measured++;
    counts.slow+=Number(p<0.9);
    counts.lcpOver+=Number(lcp>2500);
    counts.clsOver+=Number(cls>0.05);
    counts.accessibilityIssues+=Number(issues.length>0);
    status="measured";
    details='<a href="'+f+'.html">'+Math.round(100*p)+' / '+Math.round(100*acc)+'</a>';
    metrics.push([path,Math.round(100*p),Math.round(100*acc),lcp,cls,f+".json",status,issues.join("|")].join(","));
  }
 }
 if(status!=="measured")metrics.push([path,"","","","","",status,""].join(","));
 return '<tr><th>'+id+" "+escape(path)+'</th><td>'+details+'</td>'+headers.map(h=>'<td>'+jobs.filter(j=>j.id===id&&(j.engine==="webkit"?"WebKit ":"")+j.width===h).map(cell).join("<br>")+"</td>").join("")+"</tr>";
});
const summary={jobs:jobs.length,shots,complete,missing,bad,lighthouse:counts};
console.log(summary);
fs.writeFileSync(dir+"metrics.csv",metrics.join("\n")+"\n");
fs.writeFileSync(dir+"index.html",'<!doctype html><meta charset="utf-8"><title>DPK-45</title><style>body{font:15px system-ui;color:#222}table{border-collapse:collapse}th,td{border:1px solid #bbb;padding:6px;min-width:72px}th{text-align:left;overflow-wrap:anywhere;max-width:320px}thead{position:sticky;top:0;background:#eee}.bad,.bad a{color:#ae1400}a{color:#085593}</style><h1>DPK-45 · 013dce4 · Предварительные результаты</h1><p>Ф — фирменный, З — запасной. Буква открывает данные, ↑ первый экран, ↕ всю страницу. Красным отмечены пропуски и сомнительные режимы. Наличие снимка не означает отсутствие дефектов. LH — скорость и доступность.</p><p><a href="matrix.csv">Покрытие</a> · <a href="findings.csv">Автоматические сигналы</a> · <a href="browser_check.csv">Проверки Studio</a> · <a href="metrics.csv">Lighthouse</a></p><table><thead><tr><th>Адрес</th><th>LH</th>'+headers.map(h=>"<th>"+h+"</th>").join("")+"</tr></thead><tbody>"+rows.join("")+"</tbody></table>");
