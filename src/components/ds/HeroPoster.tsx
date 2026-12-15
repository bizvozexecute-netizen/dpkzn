import Image from "next/image";

const portraits = new Map([
  ["/video/hero/loop-1.webp", "/video/hero/loop-1-portrait-v1.webp"],
  ["/video/hero/loop-3.webp", "/video/hero/loop-3-portrait-v1.webp"],
]);

// Эти исходники WebP уже весят 15–22 КБ. Отдаём их без холодного
// перекодирования Next и оставляем высший приоритет критическим стилям.
const lightweightPosters = new Set(["/video/hero/loop-5.webp", "/video/hero/loop-6.webp"]);

export default function HeroPoster({ src }: { src: string }) {
  if (lightweightPosters.has(src)) {
    return <Image src={src} alt="" fill unoptimized preload fetchPriority="high" className="object-cover" />;
  }

  const portrait = portraits.get(src);
  if (!portrait) return <Image src={src} alt="" fill priority fetchPriority="high" quality={80} sizes="100vw" className="object-cover" />;
  return (
    <>
      <link rel="preload" as="image" href={portrait} media="(max-width: 767px)" fetchPriority="high" />
      <picture>
        <source media="(max-width: 767px)" srcSet={portrait} />
        <img src={src} alt="" decoding="sync" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
      </picture>
    </>
  );
}
