import ServicesRows from "./ServicesRows";

export interface ServiceGridItem {
  slug: string;
  href: string;
  title: string;
  tagline: string;
  priceFrom: string | null;
  image: string;
}

interface ServicesGridSectionProps {
  title: string;
  lead: string;
  primary: ServiceGridItem[];
  rest: ServiceGridItem[];
}

export default function ServicesGridSection({ title, lead, primary, rest }: ServicesGridSectionProps) {
  const items = [...primary, ...rest];
  const featuredSlugs = ["ppf", "polirovka", "ustanovka-signalizacii", "himchistka", "ustanovka-linz", "tonirovka"];
  const featured = featuredSlugs.flatMap((slug) => items.filter((item) => item.slug === slug));
  const others = items.filter((item) => !featuredSlugs.includes(item.slug));
  return (
    <section
      id="services"
      className="home-sec ds-defer-layout [--section-height:2400px]"
      data-gate-new="список услуг: в старой разметке было 6 карточек из 19, ТЗ главной §5 требует все — новые названия и подписи здесь ожидаемы, потери по-прежнему ловятся"
    >
      <div className="ds-container relative">
        <div className="home-sh">
          <div>
            <p className="home-mono">
              <span className="home-brass">03 /</span> С чем к нам приезжают
            </p>
            <h2>{title}</h2>
            <p className="mt-3 max-w-[56ch] text-body text-ink-secondary">{lead}</p>
          </div>
        </div>
        <div>
          <ServicesRows items={featured} />
          {others.length > 0 && (
            <details className="home-service-more">
              <summary className="ds-focus">Все услуги ({items.length})</summary>
              <ServicesRows items={others} offset={featured.length} />
            </details>
          )}
        </div>
      </div>
    </section>
  );
}
