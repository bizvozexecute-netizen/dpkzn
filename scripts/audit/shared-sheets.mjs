import sharp from "sharp";
import fs from "node:fs";

const dir = ".studio-out/shared";
const screens = fs.readdirSync(dir).filter(name=>name.endsWith(".jpg")).sort((a,b)=>a.localeCompare(b,"en",{numeric:true}));
for (let start=0; start<screens.length; start+=16) {
  const tiles = [];
  for (const [i,file] of screens.slice(start,start+16).entries()) {
    const left = i%4*330, top = Math.floor(i/4)*340;
    const input = await sharp(dir+"/"+file).resize(326,310,{fit:"contain",background:"#222"}).png().toBuffer();
    tiles.push({input,top,left},{input:Buffer.from('<svg width="326" height="28"><text x="10" y="20" fill="white" font-size="16">'+file+'</text></svg>'),left,top:top+310});
  }
  await sharp({create:{width:1320,height:1360,channels:3,background:"#111"}})
    .composite(tiles).jpeg({quality:90}).toFile(".studio-out/shared-"+start+".jpg");
}
console.log(screens.length,"screens");
