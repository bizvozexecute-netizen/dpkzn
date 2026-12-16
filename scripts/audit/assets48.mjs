import sharp from "sharp";
import fs from "node:fs";
import {routes} from "./stand.mjs";
const dir="public/images/studio48";
fs.mkdirSync(dir,{recursive:true});
for(const {path} of routes.filter(r=>r.id>=3&&r.id<=22&&![5,13].includes(r.id))){
 const slug=path.slice(1);
 const src=slug==="zashchitnye-pokrytiya"?"public/video/hero/loop-2.webp":"public/images/hero/"+slug+".webp";
 const {width,height}=await sharp(src).metadata();
 for(const [name,w,h] of [["mobile",750,465],["wide",1600,null]]){
  const base=dir+"/"+slug+"-"+name;
  const frame=sharp(src).resize({width:w,height:h,fit:"cover",withoutEnlargement:!h});
  await frame.clone().avif({quality:54,effort:4}).toFile(base+".avif");
  await frame.webp({quality:82}).toFile(base+".webp");
  console.log(slug,width,height,name,fs.statSync(base+".avif").size,fs.statSync(base+".webp").size)
 }
}
