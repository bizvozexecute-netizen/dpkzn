import Button from "./Button";
import HeroLoopWindow from "./HeroLoopWindow";
import { ANATOMY_ASSETS_VERSION } from "@/lib/redesign/anatomy-version";

// Мобильный постер — обычный файл (12 КБ AVIF), а не data:-URI: встроенный
// base64 попадал в HTML дважды (атрибут + RSC-данные) и утяжелял документ
// на ~32 КБ (замер lh10, 22.11.2026).
const mobilePoster = `/anatomy/home-s0-mobile-v2.avif?v=${ANATOMY_ASSETS_VERSION}`;

/**
 * Hero главной по принятому макету v10 (Main.dc.html, D2–D4, D9, D19).
 *
 * Слева — оффер: H1, одна строка выгоды, строка цен «от» со сроком и
 * гарантией, две кнопки-капсулы. Справа — рамка с уголками и рендер нашего
 * кроссовера still_S0 (элемент LCP: priority, без opacity-анимации) с метками
 * цен на настоящих деталях. На 375 — отдельный кадр 400 px и две метки.
 *
 * Видео-луп из бокса живёт в окне внутри рамки и подключается только после
 * load (десктоп) или по нажатию (телефон) — LCP всегда постер.
 */
export interface HeroHotspot {
  label: string;
  /** Координаты центра детали в долях кадра 1920×823 */
  x: number;
  y: number;
  /** Подпись слева от точки — для меток у правого края */
  left?: boolean;
  /** Показывать на 375 (не больше двух меток, D4) */
  mobile?: { x: number; y: number };
}

interface HeroHomeProps {
  h1: string;
  lead: string;
  offer: { label: string; value: string; note?: string }[];
  hotspots: HeroHotspot[];
  loop: { poster: string; videoBase: string } | null;
  facts: { value: string; label: string }[];
}

export default function HeroHome({ h1, lead, offer, hotspots, loop, facts }: HeroHomeProps) {
  const still = `/anatomy/still_S0.webp?v=${ANATOMY_ASSETS_VERSION}`;
  return (
    <>
      <section className="home-hero" aria-labelledby="home-h1">
        <div className="ds-container home-hero__grid">
          <div className="min-w-0">
            <p className="home-mono">
              <span className="home-brass">01 /</span> Детейлинг-студия · Казань
            </p>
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
              <Button href="#photo-estimate">Расчёт по фото</Button>
              <Button href="#quiz" variant="secondary">
                Подобрать за 4 шага
              </Button>
            </div>
          </div>

          <div className="home-frame home-hero__scene">
            <picture>
              <source media="(max-width: 767px)" srcSet={mobilePoster} />
              {/* Static studio renders are already encoded at delivery size. */}
              <img
              src={still}
              alt="Наш кроссовер в студии, вид три четверти спереди"
              width={1920}
              height={823}
              fetchPriority="high"
              className="home-hero__img"
              />
            </picture>
            {hotspots.map((h) => (
              <span
                key={h.label}
                className={`home-hs${h.left ? " home-hs--l" : ""}${h.mobile ? "" : " home-hs--dk"}`}
                style={
                  {
                    "--x": `${h.x * 100}%`,
                    "--y": `${h.y * 100}%`,
                    "--mx": `${(h.mobile?.x ?? h.x) * 100}%`,
                    "--my": `${(h.mobile?.y ?? h.y) * 100}%`,
                  } as React.CSSProperties
                }
              >
                <i aria-hidden="true" />
                <b>{h.label}</b>
              </span>
            ))}
            {loop && <HeroLoopWindow poster={loop.poster} videoBase={loop.videoBase} />}
            <span className="home-mono home-hero__cap">Анатомия · станция S0 «Обзор»</span>
          </div>
        </div>
      </section>

      <div className="ds-container">
        <ul className="home-facts" aria-label="Факты о студии">
          {facts.map((f, i) => (
            <li key={f.label}>
              <b className={i === 0 ? "text-accent" : undefined}>{f.value}</b>
              <span className="home-mono">{f.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
