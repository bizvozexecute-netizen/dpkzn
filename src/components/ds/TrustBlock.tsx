import { ADDRESS, HOURS } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * Блок доверия рядом с решением о покупке: гарантии, адрес, отзывы.
 * Только реальные данные: гарантии приходят из контента услуги (БД),
 * рейтинг и число отзывов — из настроек сайта (данные Яндекс Карт).
 * Чего не передали — того нет на экране; значений по умолчанию нет, чтобы
 * заглушка не могла уйти в выкладку.
 */
export interface TrustBlockProps {
  /** Гарантии, например «Гарантия на работу 2 года» */
  guarantees?: string[];
  /** Рейтинг на Яндекс Картах и число отзывов */
  reviews?: { rating: number; count: number; url?: string } | null;
  /** Показать адрес и часы студии */
  showAddress?: boolean;
  className?: string;
}

export default function TrustBlock({ guarantees = [], reviews, showAddress = true, className }: TrustBlockProps) {
  const items: { k: string; label: string; value: string; href?: string }[] = [];
  guarantees.forEach((g, i) => items.push({ k: `g${i}`, label: "Гарантия", value: g }));
  if (reviews && reviews.count > 0) {
    items.push({
      k: "r",
      label: "Яндекс Карты",
      value: `${reviews.rating.toFixed(1).replace(".", ",")} ★ · ${reviews.count} отзывов`,
      href: reviews.url,
    });
  }
  if (showAddress) items.push({ k: "a", label: "Студия", value: `${ADDRESS} · ${HOURS}` });
  if (!items.length) return null;

  return (
    <ul className={cn("grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(0,1fr))] lg:grid-flow-col", className)}>
      {items.map((it) => (
        <li key={it.k} className="min-w-0 bg-elevated px-5 py-4">
          <p className="ds-mono text-brass">{it.label}</p>
          {it.href ? (
            <a href={it.href} target="_blank" rel="noopener noreferrer" className="ds-focus mt-1 block text-body-sm text-ink underline-offset-4 hover:underline">
              {it.value}
            </a>
          ) : (
            <p className="mt-1 text-body-sm text-ink">{it.value}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
