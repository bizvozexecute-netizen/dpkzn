import {chromium} from "playwright"
import {stand,routes} from "./stand.mjs"
import fs from "node:fs"
const refs=JSON.parse(fs.readFileSync("docs/audit/url-registry/seo-baseline.json"))
const platePaths=JSON.parse(fs.readFileSync("scripts/plate-paths.json"))
const results=[]
await stand(b=>stand(async a=>{
 const browser=await chromium.launch()
 try{
  const page=await browser.newPage({serviceWorkers:"block"})
  await page.route("**/*",r=>r.abort())
  async function inspect(origin,path){
   const res=await fetch(origin+path,{redirect:"manual"})
   const type=res.headers.get("content-type")?.split(";")[0]
   const row={status:res.status,type,redirect:res.headers.get("location")?.replace(origin,"")}
   if(type==="text/html"&&res.status!==307){
    return {...row,...await page.evaluate(html=>{
     const d=new DOMParser().parseFromString(html,"text/html")
     const all=s=>[...d.querySelectorAll(s)]
     const texts=s=>all(s).map(e=>e.textContent)
     const schema=texts('script[type="application/ld+json"]').map(s=>JSON.parse(s))
     const main=d.querySelector("main")
     main?.querySelectorAll('script,style').forEach(e=>e.remove())
     return {title:d.title,description:d.querySelector('meta[name=description]')?.content,
      canonical:d.querySelector('link[rel=canonical]')?.getAttribute("href")?.replace(/\/$/,""),
      robots:all('meta[name=robots]').map(e=>e.content),
      h1:texts("h1"),prose:texts("[data-seo-text]").join(""),schema,
      callback:!!d.querySelector("form")&&all("form").some(f=>f.textContent.includes("Перезвоните мне")),
      placeholders:main?.textContent.match(/\[(?:цена|проверить|N лет|уточнить|вставить)[^\]]*\]|lorem ipsum|заглушка|TODO/gi)||[]}
    },await res.text())}
   }
   if(["/robots.txt","/sitemap.xml","/yml"].includes(path)){
    const s=await res.text()
    row.content=path==="/robots.txt"?s:[...s.matchAll(/<(?:loc|url)>(.*?)<\//g)].map(m=>m[1])
   }else await res.arrayBuffer()
   return row
  }
  for(const {path,id,status} of routes){
   const [old,now]=await Promise.all([inspect(a,path),inspect(b,path)])
   // The two article covers changed URL. Require the exact new URL in JSON-LD.
   if(["/blog/atermalnaya-plenka-kazan","/blog/podgotovka-avto-k-prodazhe"].includes(path)){
    const article=old.schema.find(s=>s["@type"]==="BlogPosting")
    const image=new URL(article.image)
    image.pathname=platePaths[image.pathname]??image.pathname
    article.image=image.href
    if(!Object.values(platePaths).includes(image.pathname))throw Error("Unexpected cover: "+path)
   }
   // DPK-48: the only new schema is the requested visible breadcrumb trail.
   if(path==="/antikor") {
    old.schema.push({"@context":"https://schema.org","@type":"BreadcrumbList",itemListElement:[
     {"@type":"ListItem",position:1,name:"Главная",item:"https://dpkzn.ru/"},
     {"@type":"ListItem",position:2,name:"Антикор"}
    ]})
   }
   const changes=[...new Set([...Object.keys(old),...Object.keys(now)])].filter(k=>JSON.stringify(now[k])!==JSON.stringify(old[k]))
   const ref=refs.find(r=>r.path===path)
   const mismatches=ref?["title","description","canonical","h1","jsonLdTypes"].filter(k=>{
    const v=k==="jsonLdTypes"?now.schema?.flatMap(e=>e["@type"]):now[k]
    if(k==="jsonLdTypes"&&path==="/antikor")return JSON.stringify(v)!==JSON.stringify([...ref[k],"BreadcrumbList"])
    return JSON.stringify(v??null)!==JSON.stringify((k==="canonical"?ref[k]?.replace(/\/$/,""):ref[k])??null)
   }):[]
   const row={id,path,status,actual:now.status,redirect:now.redirect,robots:now.robots,callback:now.callback,placeholders:now.placeholders,reference:!!ref,changes,mismatches}
   // The production build deliberately returns notFound() on /dev/ui.
   const expected=path==="/dev/ui"?404:status
   if(changes.length||mismatches.length||now.status!==expected||now.placeholders?.length){console.log(row);process.exitCode=1}
   if(expected!==status)console.log("registry exception",path,status,old.status,now.status,now.robots)
   results.push(row)
  }
 }finally{
  fs.writeFileSync(".studio-out/dpk48/seo115.json",JSON.stringify(results,null,1))
  console.log("compared",results.length,"references",results.filter(r=>r.reference).length,"callbacks",results.filter(r=>r.callback).length)
  await browser.close()
 }
},39751,'.studio-tmp/old48'),39750)
