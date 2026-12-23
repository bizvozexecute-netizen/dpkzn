import fs from 'node:fs';
import {routes} from './stand.mjs';
const root='.studio-out/dpk48/';
const read=p=>JSON.parse(fs.readFileSync(p));
const registry=read('docs/audit/url-registry/seo-baseline.json');
const rows=fs.existsSync(root+'after.json')?read(root+'after.json'):[];
if(fs.existsSync(root+'after-fallback.json')){
 const extra=read(root+'after-fallback.json');
 for(const sample of extra)if(!rows.some(r=>r.id===sample.id&&r.width===sample.width&&r.mode===sample.mode))rows.push(sample);
}
const stats=[];
for(const {path,id,status} of routes){
 if(!fs.existsSync(root+'after/'+id+'.json')){stats.push({id,path,status,scope:'outside visual matrix'});continue}
 const before=read(root+'before/'+id+'.json').seo;
 const {actual,seo}=read(root+'after/'+id+'.json');
 const ref=registry.find(r=>r.path===path);
 before.prose=before.prose.join('');
 seo.prose=seo.prose.join('');
 const changed=Object.keys(before).filter(k=>JSON.stringify(before[k])!==JSON.stringify(seo[k]));
 const canonical=v=>v?.replace(/\/$/,'');
 const mismatches=ref?['title','description','h1'].filter(k=>JSON.stringify(ref[k]??null)!==JSON.stringify(seo[k]??null)):null;
 if(ref){
  if(canonical(ref.canonical)!==canonical(seo.canonical))mismatches.push('canonical');
  if(JSON.stringify(ref.jsonLdTypes)!==JSON.stringify(seo.schema.flatMap(v=>v['@type'])))mismatches.push('schema types');
 }
 const samples=rows.filter(r=>r.id===id);
 const mobile=samples.filter(r=>r.width===375);
 const issues=samples.filter(r=>r.heading||r.overflow||r.width===375&&id>=3&&id<=26&&id!==5&&(!r.cta||r.cta>667)).map(r=>[r.width,r.mode]);
 if(samples.length!==8)issues.push(["incomplete",samples.length]);
 stats.push({id,path,status,actual,changed,mismatches,issues,cta:mobile.map(s=>s.cta),price:mobile.map(s=>s.price)});
}
fs.writeFileSync(root+'comparison.json',JSON.stringify(stats,null,1));
const failures=stats.filter(r=>r.changed?.length||r.mismatches?.length||r.issues?.length);
console.log('screens',rows.length,'with reference',stats.filter(s=>s.mismatches).length,'differences',failures.length,failures.slice(0,10));
if(failures.length)process.exitCode=1;
