import {spawn} from "node:child_process";
import {once} from "node:events";
import {setTimeout as delay} from "node:timers/promises";
import fs from "node:fs";

export const routes=fs.readFileSync("docs/audit/url-registry/registry.csv","utf8").trim().split(/\r?\n/).slice(1).map((s,i)=>{
  const [path,,,expected]=s.split(",");
  if(!/^\/(?!\/)/.test(path)) throw Error(path);
  return {id:i+1,path,status:parseInt(expected.replace('"',''))};
});
export async function stand(run,port=39745,cwd=process.cwd()){
  const origin="http://127.0.0.1:"+port;
  const server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p",String(port)],{stdio:"inherit",cwd});
  try {
    for(let i=0;i<80;i++){
      if(server.exitCode!==null) throw Error("Next stopped");
      if(await fetch(origin+"/robots.txt").catch(()=>false)) return await run(origin);
      await delay(250);
    }
    throw Error("Next timeout");
  } finally {
    if(server.exitCode===null){const done=once(server,"exit");server.kill();await done}
  }
}
export async function isolate(page,origin,fallback=false,legacyFonts=true){
  const posts=[];
  await page.route("**/*",async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin!==origin)return route.abort();
    if(req.method()!=="GET"&&req.method()!=="HEAD"){
      posts.push(u.pathname);
      return route.fulfill({json:{success:true,ok:true}});
    }
    if(fallback&&req.resourceType()==="font")return route.abort();
    if(legacyFonts&&!fallback&&["document","stylesheet"].includes(req.resourceType())){
      const response=await route.fetch({maxRedirects:0});
      if(/text\/(html|css)/.test(response.headers()["content-type"]||"")){
        const body=(await response.text()).replace(/font-display:\s*optional/g,m=>"font-display:swap".padEnd(m.length));
        return route.fulfill({response,body});
      }
      return route.fulfill({response});
    }
    return route.continue();
  });
  return posts;
}
export async function ensureFonts(mode){
  // Only for the two controlled test conditions on the pre-DPK-42 release.
  const root=document.documentElement;
  if(getComputedStyle(root).getPropertyValue("--font-unbounded").trim()==="system-ui"){
    const vars={inter:'Inter,"Inter Fallback"',unbounded:'Unbounded,"Unbounded Fallback"',
      jetbrains:'"JetBrains Mono","JetBrains Mono Fallback"',sans:'Ruble,var(--font-inter),sans-serif',
      text:'var(--font-sans)',display:'Ruble,var(--font-unbounded),sans-serif',mono:'var(--font-jetbrains),monospace'};
    for(const [k,v] of Object.entries(vars))root.style.setProperty("--font-"+k,v,"important");
  }
  const adjusted=[];
  for(const f of [...document.fonts]){
    if(/fallback/i.test(f.family)&&mode==="fallback"){
      const local=new FontFace(f.family,'local("Arial"), local("Liberation Sans")',{
        sizeAdjust:f.sizeAdjust,ascentOverride:f.ascentOverride,descentOverride:f.descentOverride,lineGapOverride:f.lineGapOverride});
      await local.load();document.fonts.delete(f);document.fonts.add(local);
      adjusted.push([local.family,local.sizeAdjust]);
    }else if(mode==="brand"&&!/fallback/i.test(f.family))f.display="swap";
  }
  if(mode==="brand"){
    for(const name of ["Inter","Unbounded","JetBrains Mono"])
      await document.fonts.load('500 16px "'+name+'"',"Казань DP 123");
  }
  await document.fonts.ready;
  return adjusted;
}
