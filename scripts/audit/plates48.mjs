// Same region downsampling and blur as scripts/blur-plates.mjs.
// Coordinates measured on 360 x 250 previews. Keep private originals outside public.
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
const areas = {
  "portfolio/IMG_0941.webp":[249,128,47,19],
  "portfolio/gallery/bmw-420d-IMG_0942.webp":[239,124,50,21],
  "portfolio/gallery/bmw-420d-IMG_0943.webp":[255,78,52,22],
  "portfolio/gallery/bmw-420d-IMG_0950.webp":[100,107,62,27],
  "portfolio/IMG_6322.webp":[288,146,49,19],
  "works/IMG_0941.webp":[258,128,52,19],
};
for (const [file,[x,y,w,h]] of Object.entries(areas)) {
  const target=path.join("public/images",file);
  const original=path.join(".studio-out/plate-originals",file);
  const {width,height}=await sharp(original).metadata();
  const region={left:Math.floor(width*x/360),top:Math.floor(height*y/250),
    width:Math.ceil(width*w/360),height:Math.ceil(height*h/250)};
  const small=await sharp(original).extract(region).resize(8,3,{fit:"fill"}).png().toBuffer();
  const input=await sharp(small).resize(region.width,region.height,{fit:"fill"}).blur(6).png().toBuffer();
  await sharp(original).composite([{input,left:region.left,top:region.top}]).webp({quality:90}).toFile(target);
  fs.copyFileSync(target,target.replace(".webp","-masked.webp"));
  console.log(file,region);
}
