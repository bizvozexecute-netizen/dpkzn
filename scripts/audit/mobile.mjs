import {routes,stand} from "./stand.mjs";
import {spawnSync} from "node:child_process";
import fs from "node:fs";
const folder=".studio-out/lighthouse";
fs.mkdirSync(folder,{recursive:true});
await stand(async origin=>{
 for(const {id,path} of routes){
  if(process.argv.length>2&&!process.argv.slice(2).includes(path))continue;
  if(id>=96&&id<=101||id>=104&&id<=107)continue;
  const file=folder+"/"+id;
  if(fs.existsSync(file+".report.json"))continue;
  const run=spawnSync("lighthouse",[origin+path,"--quiet","--only-categories=performance,accessibility",
   "--output=json","--output=html","--output-path="+file,"--chrome-flags=--headless",
   "--blocked-url-patterns=https://*"],{stdio:"inherit",timeout:120000});
  if(run.status!==0){console.error(path,run.error?.message,run.status);process.exitCode=1;continue}
  const {categories:c,audits:a}=JSON.parse(fs.readFileSync(file+".report.json"));
  console.log(path,c.performance.score,c.accessibility.score,a["largest-contentful-paint"].numericValue,a["cumulative-layout-shift"].numericValue);
 }
},39747);
