import fs from 'node:fs';
import {chromium} from 'playwright';
import {routes,stand,isolate} from './stand.mjs';
import sharp from 'sharp';

const phase=process.argv.includes('--before')?'before':'after';
const root='.studio-out/dpk48';
const baseline=JSON.parse(fs.readFileSync('docs/audit/url-registry/seo-baseline.json'));
fs.mkdirSync(root+'/'+phase,{recursive:true});
const rows=[];
const fallbackOnly=process.argv.includes('--fallback');
await stand(async origin=>{
 const browser=await chromium.launch();
 try {
  await Promise.all((fallbackOnly?['fallback']:['fallback','brand']).map(async mode=>{
   const page=await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block'});
   await isolate(page,origin,mode==='fallback');
   if(mode==='fallback')await page.addInitScript(async()=>{
    const face=new FontFace('Arial','local("Liberation Sans")');
    document.fonts.add(await face.load());
   });
   for(const {path,id,status} of routes.filter(r=>r.id<=95||r.id>=109)){
    await page.setViewportSize({width:320,height:667});
    const response=await page.goto(origin+path,{waitUntil:'load'});
    const ref=baseline.find(r=>r.path===path);
    const seo=await page.evaluate(()=>({
     title:document.title,description:document.querySelector('meta[name=description]')?.content,
     canonical:document.querySelector('link[rel=canonical]')?.href,
     h1:[...document.querySelectorAll('h1')].map(e=>e.textContent),
     schema:[...document.querySelectorAll('script[type="application/ld+json"]')].map(e=>JSON.parse(e.textContent)),
     prose:[...document.querySelectorAll('[data-seo-text]')].map(e=>e.textContent)
    }));
    const differences=ref?['title','description','h1','canonical'].filter(k=>JSON.stringify(ref[k]??null)!==JSON.stringify(seo[k]??null)):['no reference'];
    if(mode==='brand')fs.writeFileSync(root+'/'+phase+'/'+id+'.json',JSON.stringify({path,status,actual:response.status(),differences,seo}));
    for(const width of [320,375,768,1440]){
     await page.setViewportSize({width,height:width<768?667:900});
     await page.evaluate(async()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));await document.fonts.ready;await Promise.race([new Promise(r=>setTimeout(r,1200)),Promise.all([...document.images].filter(e=>e.loading!=='lazy').map(e=>e.decode().catch(()=>{})))])});
     const row=await page.evaluate(()=>{
      const h=document.querySelector('h1'),cta=document.querySelector('.studio-actions button'),price=document.querySelector('[data-hero-price]');
      return {overflow:document.documentElement.scrollWidth>innerWidth,heading:h&&h.scrollWidth>h.clientWidth+1,missingImage:[...document.images].filter(el=>el.loading!=="lazy"&&!el.naturalWidth).map(el=>el.alt),cta:cta?.getBoundingClientRect().bottom,price:price?.getBoundingClientRect().bottom,fonts:[...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family)};
     });
     const name='/'+id+'-'+width+'-'+mode+'.jpg';
     const photo=await page.screenshot({path:root+'/'+phase+name,quality:78,animations:'disabled'});
     if(phase==='after'&&fs.existsSync(root+'/before'+name)){
      await sharp({create:{width:width*2,height:width<768?667:900,channels:3,background:'black'}})
       .composite([{input:root+'/before'+name,left:0,top:0},{input:photo,left:width,top:0}]).jpeg().toFile(root+name);
     }
     rows.push({id,path,width,mode,...row});
    }
    console.log(id,mode,differences);
   }
  }));
 } finally {await browser.close();fs.writeFileSync(root+'/'+phase+(fallbackOnly?'-fallback':'')+'.json',JSON.stringify(rows,null,1))}
},fallbackOnly?39752:39748,process.env.QA_BASELINE||process.cwd());
console.log(rows.length,rows.filter(r=>r.heading||r.overflow||r.width===375&&r.cta>667).map(r=>[r.id,r.mode,r.width]));
