import { readFileSync } from "node:fs";
import path from "node:path";
import Image from "next/image";

const portraits = new Map<string, string>();
for (const loop of [1, 3]) {
  const base = `/video/hero/loop-${loop}`;
  const bytes = readFileSync(path.join(process.cwd(), "public", `${base}-portrait-v1.webp`));
  portraits.set(`${base}.webp`, `data:image/webp;base64,${bytes.toString("base64")}`);
}

// Эти исходники WebP уже весят 15–22 КБ. Отдаём их без холодного
// перекодирования Next и оставляем высший приоритет критическим стилям.
const lightweightPosters = new Set(["/video/hero/loop-5.webp", "/video/hero/loop-6.webp"]);

export default function HeroPoster({ src }: { src: string }) {
  if (lightweightPosters.has(src)) {
    return <Image src={src} alt="" fill unoptimized loading="eager" className="object-cover" />;
  }

  const portrait = portraits.get(src);
  if (!portrait) return <Image src={src} alt="" fill priority fetchPriority="high" quality={80} sizes="100vw" className="object-cover" />;
  return (
    <picture>
      <source media="(max-width: 767px)" srcSet={portrait} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" decoding="sync" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
    </picture>
  );
}
