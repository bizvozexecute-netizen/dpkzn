import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'

const before=process.argv.includes('--before')
const preview=process.argv.includes('--preview-css')
const dir='.studio-out/'+(before?'old':preview?'preview':'new')
const origin='http://127.0.0.1:3168'
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start',process.argv[2]?.startsWith('.')?process.argv[2]:'.','-H','127.0.0.1','-p','3168'],{stdio:'inherit'})
let browser
try {
  browser=await chromium.launch()
  let sitemap
  for(let i=0;i<60&&!sitemap;i++){
    await new Promise(resolve=>setTimeout(resolve,300))
    sitemap=await fetch(origin+'/sitemap.xml').catch(()=>null)
  }
  const paths=[...new Set(['/','/dpk-missing-page',...Array.from((await sitemap.text()).matchAll(/<loc>(.*?)<\/loc>/g),m=>new URL(m[1]).pathname)])]
  assert(paths.length>1)
  const results=[]
  const uiStatus=(await fetch(origin+'/dev/ui')).status
  console.log('/dev/ui',uiStatus)
  if(!before)assert.equal(uiStatus,404)
  for(const mode of ['blocked','loaded']){
    const context=await browser.newContext({reducedMotion:'reduce'})
    await context.route('https://**',route=>route.abort())
    await context.route('**/api/**',route=>route.fulfill({status:200,json:{}}))
    if(mode==='blocked'){
      await context.route('**/*',async route=>{
        const type=route.request().resourceType()
        if(type==='font')return route.abort()
        if(type!=='document'&&type!=='stylesheet')return route.continue()
        const response=await route.fetch()
        // Keep the original @font-face metrics including size-adjust.
        const body=(await response.text()).replaceAll(/local\(["']?Arial["']?\)/gi,'local("Liberation Sans")')
          .replaceAll('</style>','@font-face{font-family:Arial;src:local("Liberation Sans")}</style>')
        await route.fulfill({response,body})
      })
    }
    const queue=process.argv.includes('--home')?['/']:[...paths]

      while(queue.length){
        const path=queue.shift()
        const page=await context.newPage()
        for(const width of path==='/'?[1440,375,1920,1280,2560,320,768]:[1440,375,1920]){
          await page.setViewportSize({width,height:width<=375?812:width===1440?930:1080})
          if(width===1440)assert.equal((await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:60000})).status(),path==='/dpk-missing-page'?404:200,path)
          if(path==='/')await page.locator('h1').first().waitFor({state:'attached'})
          if(preview&&path==='/'&&width===1440)await page.addStyleTag({path:'src/styles/home.css'})
          await page.evaluate(async()=>{
            // Measure below-fold headings too, even inside deferred sections.
            document.querySelectorAll('.ds-defer-layout').forEach(e=>e.style.contentVisibility='visible')
            void document.body.offsetWidth
            await document.fonts.ready
            // Wait for resize observers and the reduced-motion transition to finish.
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
            await document.fonts.ready
          })
          await page.waitForTimeout(path==='/'?600:100)
          const data=await page.evaluate(()=>{
            const issues=[]
            for(const h of document.querySelectorAll('h1,h2,h3,h4,h5,h6')){
              if(!h.offsetWidth)continue
              const range=document.createRange(),walker=document.createTreeWalker(h,NodeFilter.SHOW_TEXT)
              if(h.scrollWidth>h.clientWidth+1&&h.clientWidth)issues.push(['overflow',h.textContent.slice(0,55),h.scrollWidth-h.clientWidth,h.className])
              while(walker.nextNode()){
                const n=walker.currentNode
                for(const m of n.data.matchAll(/\p{L}+/gu)){
                  range.setStart(n,m.index);range.setEnd(n,m.index+m[0].length)
                  if(range.getBoundingClientRect().height>parseFloat(getComputedStyle(n.parentElement).fontSize)*1.8)issues.push(['split',m[0]])
                }
              }
            }
            const h=document.querySelector('h1')
            return {issues,scroll:document.documentElement.scrollWidth-innerWidth,h1:h?.innerText,lines:h&&Math.round(h.offsetHeight/parseFloat(getComputedStyle(h).lineHeight)),fonts:[...document.fonts].filter(f=>f.status==='loaded').map(f=>[f.family,f.sizeAdjust])}
          })
          const name=dir+'/'+mode+'-'+width+(path==='/'?'/home':'/'+encodeURIComponent(path.slice(1)))
          if(path==='/'||data.issues.length||data.scroll)await page.screenshot({path:name+'.jpg',quality:85})
          if(path==='/'){
            const cdp=await context.newCDPSession(page)
            await cdp.send('DOM.enable')
            await cdp.send('CSS.enable')
            const {root}=await cdp.send('DOM.getDocument')
            const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'h1'})
            data.actual=(await cdp.send('CSS.getPlatformFontsForNode',{nodeId})).fonts.map(f=>f.familyName)
            await cdp.detach()
            await page.screenshot({path:name+'-full.jpg',quality:80,fullPage:true})
            if(!before&&!preview)await page.screenshot({path:'.studio-out/after-'+mode+'-'+width+'.png'})
          }
          results.push({path,mode,width,...data})
          if(path==='/')console.log(path,mode,width,JSON.stringify(data))
          else if(data.issues.length||data.scroll)console.log(path,mode,width,data.issues,data.scroll)
        }
        if(path==='/'&&!before&&mode==='loaded'){
          const goals=await page.evaluate(()=>{
            const calls=[]
            window.ym=(_,action,goal)=>{if(action==='reachGoal')calls.push(goal)}
            document.addEventListener('click',event=>event.preventDefault(),true)
            for(const link of document.querySelectorAll('.home-hero__ctas a'))link.click()
            return calls
          })
          console.log('Hero',goals)
          assert.deepEqual(goals,['phone_click','telegram_click','whatsapp_click'])
        }
        await page.close()
      }
    await context.close()
  }
  fs.writeFileSync(dir+'/report.json',JSON.stringify(results,null,2))
  console.log(results.length,'screens')
  if(before){
    assert(results.some(r=>r.path==='/'&&r.mode==='blocked'&&r.fonts.some(([name,size])=>name==='Unbounded Fallback'&&size==='134.59%')&&r.issues.some(i=>i[1]==='Премиальный')))
  }else{
    for(const result of results){
      assert(!result.issues.length&&!result.scroll,JSON.stringify(result))
      if(result.path!=='/')continue
      assert(result.actual.includes(result.mode==='loaded'?'Unbounded':'Liberation Sans'))
      assert(result.width<=375?result.lines<=3:result.lines<=2)
    }
  }
}finally{await browser?.close();server.kill()}
