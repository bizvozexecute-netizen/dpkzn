import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Карточка кейса в сетке портфолио (03-template-portfolio.md §3).
 *
 * Фото 4:3 с подписью под кадром, марка дисплейным шрифтом, услуга и теги — вторым
 * планом. Акцентные работы (Rolls, Lambo) растягиваются на две колонки.
 */
interface CaseCardProps {
  href: string;
  car: string;
  serviceName?: string | null;
  tags: string[];
  image: string;
  /** Акцентная карточка — две колонки сетки */
  wide?: boolean;
  /** Первая карточка списка — кандидат LCP, грузится сразу */
  priority?: boolean;
  /** false — не префетчить кейс при попадании карточки в экран (длинные списки) */
  prefetch?: boolean;
  className?: string;
}

export default function CaseCard({ href, car, serviceName, tags, image, wide, priority, prefetch, className }: CaseCardProps) {
  return (
    <Link
      href={href}
      prefetch={prefetch}
      className={cn(
        "ds-focus group block min-w-0",
        wide && "sm:col-span-2",
        className,
      )}
    >
      <div className={cn("relative overflow-hidden rounded-lg aspect-[4/3]", wide && "sm:aspect-[8/3.2]")}>
      <Image
        src={image}
        alt={`${car} — ${serviceName ?? tags.join(", ")}`}
        fill
        priority={priority}
        fetchPriority={priority ? "high" : undefined}
        sizes={wide ? "(max-width: 768px) 100vw, 1200px" : "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 600px"}
        className="object-cover transition-transform duration-400 ease-out md:group-hover:scale-[1.06]"
      />
      </div>
      <div className="py-4">
        <p className="font-display text-h4 group-hover:text-accent text-ink">{car}</p>
        {serviceName && <p className="mt-1 text-body-sm text-ink-secondary">{serviceName}</p>}
        {tags.length > 0 && (
          <p className="mt-1.5 text-caption text-ink-tertiary">{tags.join(" · ")}</p>
        )}
      </div>
    </Link>
  );
}
