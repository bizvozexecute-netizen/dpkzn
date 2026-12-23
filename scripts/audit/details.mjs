import sharp from "sharp";
import fs from "node:fs";
const out=".studio-out/details";
fs.mkdirSync(out,{recursive:true});
for(const file of fs.readdirSync(".studio-out/matrix").filter(f=>f.endsWith(".json")&&f!=="plan.json")){
 const {key,width,overlaps}=JSON.parse(fs.readFileSync(".studio-out/matrix/"+file));
 const hit=overlaps?.find(h=>h.h>=6);
 if(!hit)continue;
 const src=".studio-out/matrix/"+key+"-full.jpg";
 if(!fs.existsSync(src))continue;
 const top=Math.max(0,hit.at.y-155);
 const info=await sharp(src).metadata();
 if(info.height<=top)continue;
 await sharp(src).extract({left:0,top,width,height:Math.min(390,info.height-top)}).jpeg({quality:90}).toFile(out+"/overlap-"+key+".jpg");
}
for(const [id,width,mode,top,height] of [
 [1,375,"fallback",980,275],[1,375,"brand",1000,275],
 [108,375,"brand",3830,650],[108,375,"fallback",3830,650],
 [1,1440,"fallback",90,660],[1,1440,"brand",90,660],
 [88,375,"brand",90,370],[95,375,"brand",100,310],
 [95,1440,"brand",90,380],
 [17,320,"brand",1240,520],[21,320,"brand",1270,560],
 [17,320,"fallback",1200,570]
]){
 const key=[id,"chromium",width,mode].join("-");
 await sharp(".studio-out/matrix/"+key+"-full.jpg").extract({left:0,top,width,height}).jpeg({quality:94}).toFile(out+"/"+key+".jpg");
}
