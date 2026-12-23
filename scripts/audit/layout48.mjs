import fs from 'node:fs'
import {chromium} from 'playwright'
import {stand,routes,isolate} from './stand.mjs'
import sharp from 'sharp'
const root='.studio-out/dpk48/'
const rows=[],issues=[]
const ids=process.argv.slice(2).map(Number)
const dir=root+'scroll/'
fs.mkdirSync(dir,{recursive:true})
async function settle(page){
 await page.evaluate(async()=>{
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
  await document.fonts.ready
  await Promise.race([new Promise(r=>setTimeout(r,3000)),Promise.all([...document.images].filter(el=>el.getBoundingClientRect().top<innerHeight&&el.getBoundingClientRect().bottom>0).map(e=>e.decode().catch(()=>{})))])
 })
}
async function scroll(page,id,width){
 let y=0
 for(let i=1;i<=70;i++){
  const pos=await page.evaluate(y=>{scrollTo({top:y,behavior:'instant'});return scrollY},y)
  await settle(page)
  await page.waitForTimeout(140)
  await page.screenshot({path:dir+id+'-'+width+'-'+String(i).padStart(2,'0')+'.jpg',quality:76,animations:'disabled'})
  const done=await page.evaluate(()=>scrollY+innerHeight>=document.documentElement.scrollHeight-1)
  if(done)return
  y=pos+(width===375?550:780)
 }
 throw Error('scroll limit '+id)
}
function inspect(){
 const box=el=>el?.getBoundingClientRect()
 const h=box(document.querySelector('h1'))
 const containers=[...document.querySelectorAll('main .ds-container,footer .ds-container')].filter(el=>el.getClientRects().length&&!el.parentElement.closest('.ds-container'))
 const edges=containers.map(el=>{
  const r=box(el),s=getComputedStyle(el)
  return [r.left+parseFloat(s.paddingLeft),innerWidth-r.right+parseFloat(s.paddingRight)]
 })
 const header=document.querySelector('header > .ds-container')
 const logo=box(header.querySelector('a'))
 const right=box(header.querySelector('div.lg\\:flex')?.lastElementChild)
 const cta=document.querySelector('.home-hero__ctas button,.studio-hero .studio-actions button,main a[href="/broneplenka"]')
 const price=box(document.querySelector('.home-hero__offer,[data-hero-price]'))
 const range=document.createRange()
 if(cta)range.selectNodeContents(cta)
 const scene=document.querySelector('.studio-scene img')
 const preload=[...document.querySelectorAll('link[as=image]')].filter(e=>matchMedia(e.media||'all').matches).map(e=>e.href)
 const pr=box(document.querySelector('[data-price-root]'))
 return {edges,header:[logo.left,right&&innerWidth-right.right],h1:h?.left,priceEdges:pr&&[pr.left,innerWidth-pr.right],
  cta:box(cta)?.bottom,price:price?.bottom,offer:box(document.querySelector('.studio-lead,.home-hero__offer,main p'))?.bottom,
  padding:cta&&(box(cta).width-range.getBoundingClientRect().width)/2,
  duplicate:[...header.querySelectorAll('button,a')].some(e=>e.innerText.trim()==='Расчёт'&&e.getClientRects().length),
  overflow:document.documentElement.scrollWidth>innerWidth,heading:document.querySelector('h1').scrollWidth>h.width+1,
  scene:scene?.currentSrc,loaded:scene?.naturalWidth,preload}
}
await stand(async origin=>{
 const browser=await chromium.launch()
 try{
  for(const mode of ['brand','fallback']){
   const page=await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block'})
   await isolate(page,origin,mode==='fallback',false)
   if(mode==='fallback')await page.addInitScript(async()=>document.fonts.add(await new FontFace('Arial','local("Liberation Sans")').load()))
   for(const {path,id} of routes.filter(r=>(r.id<=95||r.id>=109)&&(!ids.length||ids.includes(r.id))&&(mode==='brand'||r.id<=26))){
    const missing=id>=89
    await page.setViewportSize({width:375,height:667})
    await page.goto(origin+path,{waitUntil:'domcontentloaded'})
    await page.locator("header > .ds-container").first().waitFor()
    await page.locator("main h1").first().waitFor()
    for(const width of mode==='fallback'?[375,320]:[375,1440,1920,320,768]){
     const height=width<768?667:900
     await page.setViewportSize({width,height})
     await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}))
     await settle(page)
     const r=await page.evaluate(inspect)
     const errors=[]
     if(width>=1440){
      const margin=(width-1184)/2
      if(!r.edges.length||[...r.header,...r.edges.flat(),r.h1,...(r.priceEdges||[])].some(x=>x==null||Math.abs(x-margin)>1))errors.push('edges')
     }
     if(width===375&&id<=26&&(!r.cta||r.cta>667||!r.offer||r.offer>667||id>2&&id!==5&&(!r.price||r.price>667)))errors.push('fold')
     if(width<1024&&r.duplicate)errors.push('duplicate')
     if(width===320&&id<=2&&r.padding<8)errors.push('padding')
     if(r.overflow||r.heading)errors.push('overflow')
     if(id>2&&id<=26&&id!==5&&(!r.loaded||!r.scene.endsWith(width<900?'-mobile.avif':'-wide.avif')||r.preload.length!==1||r.preload[0]!==r.scene))errors.push('image')
     const row={id,path,width,mode,...r,errors}
     rows.push(row)
     if(errors.length){issues.push(row);console.log(id,width,mode,errors,r.header,r.h1,r.edges.slice(0,2),r.scene,r.preload,r.price,r.cta)}
     if(width!==1920){
      const name=id+'-'+width+'-'+mode+'.jpg'
      const photo=await page.screenshot({path:root+'after/'+name,quality:78,animations:'disabled'})
      await sharp({create:{width:width*2,height,channels:3,background:'black'}}).composite([{input:root+'before/'+name,left:0,top:0},{input:photo,left:width,top:0}]).jpeg().toFile(root+name)
     }
     if(missing&&[375,1440].includes(width))await scroll(page,id,width)
    }
    console.log(id,mode,rows.length,issues.length)
    fs.writeFileSync(root+(ids.length?'sample':'layout')+'.json',JSON.stringify(rows))
   }
   await page.close()
  }
 }finally{await browser.close()}
 console.log('checks',rows.length,'issues',issues.length)
 if(issues.length)process.exitCode=1
},39757)
