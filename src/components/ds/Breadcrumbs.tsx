import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Крошки Dark Studio + разметка BreadcrumbList.
 *
 * Разметка отдаётся тем же компонентом, что и видимые ссылки: если их держать
 * порознь, они рано или поздно разъезжаются, и Вебмастер ловит ошибку структуры.
 */
export interface Crumb {
  label: string;
  href?: string;
}

interface BreadcrumbsProps {
  items: Crumb[];
  className?: string;
}

const HOME: Crumb = { label: "Главная", href: "/" };

export default function Breadcrumbs({ items, className }: BreadcrumbsProps) {
  const chain = [HOME, ...items];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: chain.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.label,
      ...(c.href ? { item: `https://dpkzn.ru${c.href}` } : {}),
    })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <nav aria-label="Хлебные крошки" className={cn("text-caption text-ink-secondary", className)}>
        {/* Крошки не обрезаются: на узком экране длинная цепочка переносится.
            Разделитель «/» стоит в конце пункта, поэтому новая строка
            начинается со слова, а не с косой черты. */}
        <ol className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          {chain.map((c, i) => (
            <li key={c.label} className="flex min-w-0 items-center gap-2">
              {c.href && i < chain.length - 1 ? (
                <Link
                  href={c.href}
                  prefetch={false}
                  // -my съедает добавленную высоту: тап-зона 44px без раздутых крошек
                  className="ds-focus -my-2.5 flex min-h-11 min-w-11 items-center rounded-sm py-2.5 transition-colors duration-150 hover:text-ink"
                >
                  {c.label}
                </Link>
              ) : (
                <span
                  aria-current={i === chain.length - 1 ? "page" : undefined}
                  className="min-w-0 break-words"
                >
                  {c.label}
                </span>
              )}
              {i < chain.length - 1 && <span aria-hidden="true">/</span>}
            </li>
          ))}
        </ol>
      </nav>
    </>
  );
}
