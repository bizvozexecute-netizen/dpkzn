import {chromium} from 'playwright'
import {stand,routes} from './stand.mjs'
import fs from 'node:fs'
const diagnostic=process.argv.includes('--diagnostic')
const result={}
const file='.studio-out/dpk48/'+(diagnostic?'diagnostic':'pairs')+'.json'
const median=a=>a.map(v=>v.lcp).sort((a,b)=>a-b)[2]
async function run(B,A){
 const browser=await chromium.launch()
 try{
  for(const {path} of routes.filter(r=>[14,17,22,25].includes(r.id))){
   const sample=async origin=>{
    const p=await browser.newPage({viewport:{width:375,height:667},deviceScaleFactor:2,isMobile:true,serviceWorkers:'block'})
    await p.route('**/*',r=>new URL(r.request().url()).origin===origin&&r.request().method()==='GET'?r.continue():r.abort())
    await p.addInitScript(()=>{
     window.entries=[]
     new PerformanceObserver(l=>l.getEntries().forEach(e=>entries.push({tag:e.element?.tagName,url:e.url,time:e.startTime,size:e.size}))).observe({type:'largest-contentful-paint',buffered:true})
    })
    const res=await p.goto(origin+path,{waitUntil:'load'})
    if(!res.ok())throw Error(path)
    await p.evaluate(()=>document.fonts.ready)
    await p.waitForTimeout(650)
    const row=await p.evaluate(()=>({
     lcp:entries.at(-1)?.time,entries,ttfb:performance.getEntriesByType('navigation')[0].responseStart,
     image:document.querySelector('.studio-scene img')?.currentSrc,
     resources:performance.getEntriesByType('resource').filter(e=>/hero|woff|%2Fhero|studio48/.test(e.name)).map(e=>[e.name,Math.round(e.startTime),Math.round(e.responseEnd),e.encodedBodySize]),
     preloads:[...document.querySelectorAll('link[as=image]')].filter(e=>matchMedia(e.media||'all').matches).map(e=>e.href)
    }))
    await p.close()
    if(!row.lcp)throw Error('Missing LCP')
    return row
   }
   const data=result[path]={A:[],B:[]}
   if(!diagnostic){await sample(A);await sample(B)}
   for(let i=0;i<(diagnostic?2:5);i++){
    if(A)data.A.push(await sample(A))
    data.B.push(await sample(B))
    fs.writeFileSync(file,JSON.stringify(result,null,1))
   }
   if(diagnostic)console.log(path,data.B.map(r=>[r.lcp,r.entries.at(-1).tag,r.resources.find(v=>v[0]===r.image)]))
   else{
    data.change=median(data.B)/median(data.A)-1
    console.log(path,median(data.A),median(data.B),data.change,data.A.map(r=>r.lcp),data.B.map(r=>r.lcp))
    if(data.change>.1)process.exitCode=1
   }
   fs.writeFileSync(file,JSON.stringify(result,null,1))
  }
 }finally{await browser.close()}
}
await stand(b=>diagnostic?run(b):stand(a=>run(b,a),39759,'.studio-tmp/old48'),39758)
