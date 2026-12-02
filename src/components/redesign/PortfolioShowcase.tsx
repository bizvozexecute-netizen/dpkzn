import Link from "next/link";
import Image from "next/image";
import Button from "@/components/ds/Button";

/**
 * Кейсы на главной (макет v10, секция 04): три карточки 4:3 с реальными
 * фото работ, «Все работы» и CTA «Хочу так же» сразу после кейсов (Планка п. 4).
 */
export interface ShowcaseItem {
  slug: string;
  car: string;
  tags: string[];
  image: string;
}

export default function PortfolioShowcase({ items }: { items: ShowcaseItem[] }) {
  if (items.length === 0) return null;

  return (
    <section id="cases" className="ds-container home-sec ds-defer-layout [--section-height:1100px]" aria-labelledby="cases-h">
      <div className="home-sh">
        <div>
          <p className="home-mono">
            <span className="home-brass">04 /</span> Примеры наших работ
          </p>
          <h2 id="cases-h">Кейсы</h2>
        </div>
        <Button href="/portfolio" variant="secondary">
          Все работы
        </Button>
      </div>
      <div className="home-cards">
        {items.map((item) => (
          <Link key={item.slug} href={`/portfolio/${item.slug}`} className="home-card ds-focus">
            <div className="home-card__img">
              <Image
                src={item.image}
                alt={`${item.car} — ${item.tags.join(", ")}`}
                fill
                sizes="(max-width: 767px) 100vw, 400px"
                className="object-cover"
              />
            </div>
            <div className="home-card__body">
              <strong>{item.car}</strong>
              <span className="home-mono">{item.tags.join(" · ")}</span>
            </div>
          </Link>
        ))}
      </div>
      <div className="mt-5">
        <Button href="#photo-estimate" className="w-full max-[359px]:px-3 max-[359px]:text-[13px] sm:w-auto">
          Хочу так же — расчёт по фото
        </Button>
      </div>
    </section>
  );
}
