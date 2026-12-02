import Image from "next/image";
import { cn } from "@/lib/utils";

/** Сравнение процентов тонировки (бывший sections/PhotoComparison), на токенах DS. */
interface TintLevel {
  image: string;
  label: string;
}

const DEFAULT_TINT_LEVELS: TintLevel[] = [
  { image: "/images/tonirovka-5.webp", label: "5% — Максимальная" },
  { image: "/images/tonirovka-15.webp", label: "15% — Тёмная" },
  { image: "/images/tonirovka-35.webp", label: "35% — Средняя" },
  { image: "/images/tonirovka-80.webp", label: "80% — Атермальная" },
];

export default function TintLevels({ items = DEFAULT_TINT_LEVELS, className }: { items?: TintLevel[]; className?: string }) {
  return (
    <section className={cn("ds-section", className)}>
      <div className="ds-container">
        <h2 className="font-display text-h3 text-ink">Сравнение процентов тонировки</h2>
        <div className="mt-8 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
          {items.map((item) => (
            <figure key={item.label} className="ds-corners overflow-hidden rounded-md bg-surface">
              <div className="relative aspect-[4/3]">
                <Image src={item.image} alt={item.label} fill className="object-cover" sizes="(max-width: 768px) 50vw, 25vw" loading="lazy" />
              </div>
              <figcaption className="ds-mono px-3 py-3 text-center text-ink">{item.label}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
