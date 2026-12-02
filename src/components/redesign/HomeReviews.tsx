import type { Review } from "@/lib/types";

/**
 * Отзывы текстом на главной (макет v10, D12): имя · дата · площадка, затем
 * текст. Рейтинг и ссылку на Яндекс Карты показывает секция «Почему доверяют».
 * Общий ReviewsRail (страницы услуг) не трогаем — там своя лента со стрелками.
 */
export default function HomeReviews({ reviews, limit = 2 }: { reviews: Review[]; limit?: number }) {
  const list = limit > 0 ? reviews.slice(0, limit) : reviews;
  if (list.length === 0) return null;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {list.map((r, i) => (
        <figure key={r.author + i} className="m-0 min-w-0 border border-line bg-elevated p-5">
          <figcaption className="home-mono">
            {[r.author, r.date, r.source || "Яндекс"].filter(Boolean).join(" · ")}
          </figcaption>
          <blockquote className="m-0 mt-2 text-body-sm text-ink">{r.text}</blockquote>
        </figure>
      ))}
    </div>
  );
}
