import "@/styles/home.css";
import Image from "next/image";
import type { Review, CarClass, SeasonalOfferData } from "@/lib/types";
import HeroHome, { type HeroHotspot } from "@/components/ds/HeroHome";
import HomeReviews from "./HomeReviews";
import SeasonBar from "@/components/ds/SeasonBar";
import { seasonIsLive } from "@/lib/redesign/season";
import SeoProse from "@/components/ds/SeoProse";
import AnatomySection from "./AnatomySection";
import ServicesGridSection, { type ServiceGridItem } from "./ServicesGridSection";
import PortfolioShowcase, { type ShowcaseItem } from "./PortfolioShowcase";
import HomeQuizSection from "./HomeQuizSection";
import AlarmSeasonBar from "./AlarmSeasonBar";

/**
 * Главная по принятому макету v10 (Main.dc.html / HomeMobile.dc.html):
 * 01 hero с оффером и сценой → строка фактов → сезон сигнализаций →
 * 02 «Анатомия» → 03 услуги индекс-списком → 04 кейсы + CTA →
 * 05 доверие (бокс, гарантии, отзывы) → 06 одна форма: квиз из 4 шагов
 * и «Расчёт по фото» в мессенджер (D13, D14). SEO-текст внизу без изменений.
 */
interface HomeTemplateProps {
  h1: string;
  lead: string;
  offer: { label: string; value: string; note?: string }[];
  hotspots: HeroHotspot[];
  hero: { poster: string; videoBase: string | null };
  facts: { value: string; label: string }[];
  services: { title: string; lead: string; primary: ServiceGridItem[]; rest: ServiceGridItem[] };
  works: ShowcaseItem[];
  reviews: Review[];
  carClasses: CarClass[];
  quiz: { title: string; lead: string; options: { value: string; label: string }[] };
  seoHtml: string;
  allReviewsUrl: string;
  whatsappUrl: string;
  telegramUrl: string;
  maxUrl: string;
  season?: SeasonalOfferData | null;
  /** Блок «Почему доверяют» — из БД (trust_badges), как было на главной */
  trust: { title: string; description: string }[];
  /** Рейтинг и число отзывов карточки на Яндекс Картах (настройки сайта) */
  rating: string;
  reviewCount: number;
}

/** Строка из футера сайта («Оплатим такси до студии при заказе от 15 000 ₽») */
const TAXI = { title: "Оплатим такси до студии", description: "При заказе от 15 000 ₽" };

export default function HomeTemplate({
  h1,
  lead,
  offer,
  hotspots,
  hero,
  facts,
  services,
  works,
  reviews,
  carClasses,
  quiz,
  seoHtml,
  allReviewsUrl,
  whatsappUrl,
  telegramUrl,
  maxUrl,
  season,
  trust,
  rating,
  reviewCount,
}: HomeTemplateProps) {
  const trustList = [...trust, TAXI];
  return (
    <>
      <HeroHome
        h1={h1}
        lead={lead}
        offer={offer}
        hotspots={hotspots}
        loop={hero.videoBase ? { poster: hero.poster, videoBase: hero.videoBase } : null}
        facts={facts}
      />

      {/* Сезонная акция из БД (админка); null — строки нет */}
      {seasonIsLive(season) && <SeasonBar offer={season} href="#anatomy" />}
      <AlarmSeasonBar />

      <AnatomySection carClasses={carClasses} season={season} />

      <ServicesGridSection
        title={services.title}
        lead={services.lead}
        primary={services.primary}
        rest={services.rest}
      />

      <PortfolioShowcase items={works} />

      <section id="trust" className="ds-container home-sec ds-defer-layout [--section-height:1200px]" aria-labelledby="trust-h">
        <div className="home-sh">
          <div>
            <p className="home-mono">
              <span className="home-brass">05 /</span> Почему доверяют
            </p>
            <h2 id="trust-h">Студия, бокс и отчёт</h2>
          </div>
          <a
            href={allReviewsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="ds-focus inline-flex min-h-11 items-center rounded-pill border border-line-strong px-5 text-body-sm font-semibold text-ink hover:border-accent"
          >
            Яндекс Карты · {rating} · {reviewCount} отзывов ↗
          </a>
        </div>
        <div className="home-trust">
          <div className="home-trust__photo home-frame">
            <Image
              src="/images/studio-1.webp"
              alt="Бокс студии Detailing Place"
              fill
              sizes="(max-width: 1023px) 100vw, 500px"
              className="object-cover"
            />
          </div>
          <div className="grid min-w-0 gap-4">
            <ul className="home-tl">
              {trustList.map((x, i) => (
                <li key={x.title}>
                  <span className="home-mono home-brass">{String(i + 1).padStart(2, "0")}</span>
                  <strong>{x.title}</strong>
                  <p>{x.description}</p>
                </li>
              ))}
            </ul>
            <HomeReviews reviews={reviews} limit={2} />
          </div>
        </div>
      </section>

      <HomeQuizSection
        variant="home"
        title={quiz.title}
        lead={quiz.lead}
        options={quiz.options}
        carClasses={carClasses}
        whatsappUrl={whatsappUrl}
        telegramUrl={telegramUrl}
        maxUrl={maxUrl}
      />

      <section className="ds-section ds-defer-layout [--section-height:980px]">
        <div className="ds-container">
          <SeoProse html={seoHtml} />
        </div>
      </section>
    </>
  );
}
