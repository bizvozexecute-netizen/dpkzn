import fs from "node:fs";
import assert from "node:assert/strict";
import sharp from "sharp";
import {routes} from "./stand.mjs";
const dir=".studio-out/matrix/";
const crops=".studio-out/viewport/";
fs.mkdirSync(crops,{recursive:true});
const wide=["key,url,viewport,fullWidth,documentOverflow"];
const plan=JSON.parse(fs.readFileSync(dir+"plan.json"));
const engine=process.argv[2]||"chromium";
const widths=engine==="chromium"?[320,375,390,768,1024,1280,1440]:[390];
assert.equal(new Set(routes.map(r=>r.path)).size,115);
const summary={engine,widths,html:0,resource:0,top:0,full:0,fonts:{},minHeight:Infinity,failed:[]};
for(const route of routes)for(const width of widths)for(const mode of ["brand","fallback"]){
 const key=[route.id,engine,width,mode].join("-");
 try{
  assert.equal(plan.filter(j=>j.key===key).length,1);
  const row=JSON.parse(fs.readFileSync(dir+key+".json"));
  assert.equal(row.path,route.path);
  assert.equal(row.actual,route.status);
  assert.equal(row.error,undefined);
  if(row.styles){
    assert.ok(Array.isArray(row.overlaps)&&Array.isArray(row.clipped)&&Array.isArray(row.links));
    assert.ok(!row.styles[0].startsWith("system-ui"));
    if(engine==="chromium"){
      const font=row.rendered?.[0]?.familyName;
      assert.match(font,mode==="brand"?/Unbounded|Inter/:/Liberation Sans|Arial/);
      summary.fonts[font]=(summary.fonts[font]||0)+1;
    }
    summary.html++;
  }else{
    assert.ok([96,97,98,99,100,101,104,105,106,107].includes(route.id));
    summary.resource++;
  }
  for(const type of ["top","full"]){
    const img=sharp(dir+key+"-"+type+".jpg");
    let info=await img.metadata();
    if(type==="full"&&info.width>width){
      wide.push([key,route.path,width,info.width,row.hscroll].join(","));
      const clip=crops+key+"-full.jpg";
      await img.extract({left:0,top:0,width,height:info.height}).jpeg({quality:95}).toFile(clip);
      info=await sharp(clip).metadata();
    }
    assert.equal(info.width,width);
    if(type==="full"&&row.docH)assert.ok(info.height>=row.docH-2,"short "+info.height+" vs "+row.docH);
    summary.minHeight=Math.min(summary.minHeight,info.height);
    summary[type]++;
  }
 }catch(e){summary.failed.push([key,e.message.slice(0,100)])}
}
fs.writeFileSync(".studio-out/expanded-"+engine+".csv",wide.join("\n")+"\n");
summary.expanded=wide.length-1;
fs.writeFileSync(".studio-out/verify-"+engine+".json",JSON.stringify(summary,null,2));
console.log({...summary,failed:summary.failed.length,sample:summary.failed.slice(0,5)});
if(summary.failed.length)process.exitCode=1;
