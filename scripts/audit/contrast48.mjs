import {chromium} from 'playwright';
import fs from 'node:fs';
import {stand,routes,isolate} from './stand.mjs';
import sharp from 'sharp';

const results=[];
function luminance(rgb) {
 return rgb.reduce((sum,n,i)=>{
  const v=Number(n)/255;
  return sum+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 },0);
}
await stand(async origin=>{
 const browser=await chromium.launch();
 try {
  for(const mode of ['brand','fallback']){
   const page=await browser.newPage({reducedMotion:'reduce'});
   await isolate(page,origin,mode==='fallback');
   if(mode==='fallback')await page.addInitScript(async()=>document.fonts.add(await new FontFace('Arial','local("Liberation Sans")').load()));
   for(const {path,id} of routes.filter(r=>r.id>2&&r.id<=26&&![5,13].includes(r.id))){
    await page.goto(origin+path);
    for(const width of [320,375,768,1440]){
     await page.setViewportSize({width,height:960});
     await page.evaluate(async()=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(resolve));
     });
     const boxes=await page.evaluate(()=>{
      const boxes=[];
      for(const el of document.querySelectorAll('.studio-copy :is(h1,p,strong,button,a,span)')){
       const css=getComputedStyle(el);
       for(const child of el.childNodes){
        if(child.nodeType!==3||!child.textContent.trim())continue;
        const range=new Range();
        range.selectNodeContents(child);
        for(const rect of range.getClientRects())boxes.push({selector:el.tagName,rect:rect.toJSON(),rgb:css.color.match(/\d+/g).slice(0,3),threshold:parseFloat(css.fontSize)>=24||parseFloat(css.fontSize)>=18.67&&Number(css.fontWeight)>=700?3:4.5});
       }
      }
      return boxes;
     });
     const sheet=await page.addStyleTag({content:'.studio-copy *{-webkit-text-fill-color:transparent!important;text-shadow:none!important;text-decoration:none!important}'});
     const data=await sharp(await page.screenshot()).removeAlpha().raw().toBuffer();
     await sheet.evaluate(s=>s.remove());
     for(const {selector,rect,rgb,threshold} of boxes){
      let min=22;
      const fg=luminance(rgb);
      for(let y=Math.max(0,Math.ceil(rect.top));y<Math.min(960,rect.bottom);y++)
       for(let x=Math.max(0,Math.ceil(rect.left));x<Math.min(width,rect.right);x++){
        const i=(y*width+x)*3;
        const bg=luminance(data.subarray(i,i+3));
        min=Math.min(min,(Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05));
       }
      results.push({id,path,width,mode,selector,min,threshold});
     }
    }
   }
   await page.close();
  }
 }finally{await browser.close()}
},39751);
fs.writeFileSync('.studio-out/dpk48/contrast.json',JSON.stringify(results));
const bad=results.filter(r=>r.min<r.threshold||r.min===22);
console.log(results.length,bad.length,bad.slice(0,5));
if(bad.length||!results.length)process.exitCode=1;
