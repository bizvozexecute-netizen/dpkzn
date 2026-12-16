import sharp from "sharp";
import fs from "node:fs";
const out=".studio-out/sheets";
fs.mkdirSync(out,{recursive:true});
for(const width of [375,1440]){
 const compact=process.argv.includes("--compact");
 const w=width===375?(compact?82:146):(compact?164:310),h=width===375?(compact?178:316):(compact?103:194);
 const columns=width===375?8:4;
 for(let i=1;i<=115;i+=16){
  const images=[];
  for(let id=i;id<i+16;id++)for(const [m,mode] of ["brand","fallback"].entries()){
    const src=".studio-out/matrix/"+id+"-chromium-"+width+"-"+mode+"-top.jpg";
    if(!fs.existsSync(src))continue;
    const pos=(id-i)*2+m,left=(pos%columns)*w,top=Math.floor(pos/columns)*(h+18);
    images.push({input:await sharp(src).resize(w-2,h,{fit:"contain"}).toBuffer(),left,top:top+18});
    images.push({input:Buffer.from('<svg width="'+w+'" height="18"><text x="4" y="14" font-size="12">'+id+" "+mode+'</text></svg>'),left,top});
  }
  await sharp({create:{width:w*columns,height:(h+18)*32/columns,channels:3,background:"#ddd"}}).composite(images).jpeg({quality:89}).toFile(out+"/"+width+"-"+i+".jpg");
 }
}
