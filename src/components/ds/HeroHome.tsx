import Button from "./Button";
import HeroContacts from "./HeroContacts";
import { ANATOMY_ASSETS_VERSION } from "@/lib/redesign/anatomy-version";

// Both sizes use the studio's still_S0 render with a transparent background.
const mobilePoster = `/anatomy/hero-s0-mobile.avif?v=${ANATOMY_ASSETS_VERSION}`;

export interface Studio {
  address?: string;
  cars?: string;
}

interface HeroHomeProps {
  h1: string;
  lead: string;
  offer: { label: string; value: string; note?: string }[];
  studio: Studio;
  facts: { value: string; label: string }[];
}

export default function HeroHome({ h1, lead, offer, studio, facts }: HeroHomeProps) {
  const still = `/anatomy/hero-s0.webp?v=${ANATOMY_ASSETS_VERSION}`;
  return (
    <>
      <link rel="preload" as="image" media="(max-width: 767px)" href={mobilePoster} fetchPriority="high" />
      <section className="home-hero" aria-labelledby="home-h1">
        <div className="ds-container home-hero__grid">
          <div className="min-w-0">
            <h1 id="home-h1" className="home-hero__h1 font-display text-ink">
              {h1}
            </h1>
            <p className="home-hero__lead">
              {lead}
            </p>
            <ul className="home-hero__offer" aria-label="Цены и гарантия">
              {offer.map((o) => (
                <li key={o.label}>
                  {o.label} <b>{o.value}</b>
                  {o.note ? <span> · {o.note}</span> : null}
                </li>
              ))}
            </ul>
            <div className="home-hero__ctas">
              <Button href="#photo-estimate">Рассчитать по фото</Button>
              <HeroContacts />
            </div>
            <a className="home-hero__quiz ds-focus" href="#quiz">Подобрать за 4 шага ↘</a>
            <div className="home-hero__trust">
              {studio.cars && <strong>{studio.cars} авто</strong>}
              <span>{studio.address}</span>
            </div>
          </div>

          <div className="home-hero__scene">
            <picture>
              <source media="(max-width: 767px)" srcSet={mobilePoster} />
              {/* Static studio renders are already encoded at delivery size. */}
              <img
                src={still}
                alt="Наш кроссовер в студии, вид три четверти спереди"
                width={1920}
                height={1024}
                fetchPriority="high"
                className="home-hero__img"
              />
            </picture>
          </div>
        </div>
      </section>

      <div className="ds-container">
        <ul className="home-facts" aria-label="Факты о студии">
          {facts.map((f) => (
            <li key={f.label}>
              <b>{f.value}</b>
              <span>{f.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
