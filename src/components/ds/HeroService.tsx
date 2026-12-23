import Breadcrumbs, { type Crumb } from "./Breadcrumbs";
import StudioActions from "./StudioActions";

interface HeroServiceProps {
  slug: string;
  closeUp?: boolean;
  h1: string;
  lead: string;
  price?: string | null;
  conditions?: string;
  crumbs?: Crumb[];
  target?: string;
  action?: string;
}

export default function HeroService({ slug, closeUp, h1, lead, price, conditions, crumbs, target, action }: HeroServiceProps) {
  const alarm = slug === "ustanovka-signalizacii";
  const image = `/images/studio48/${slug}`;
  return (
    <section className="studio-hero" data-service={slug} data-alarm-hero={alarm ? "" : undefined}>
      <div className="studio-scene" data-close-up={closeUp}>
        <link rel="preload" as="image" type="image/avif" media="(width < 900px)" href={image + "-mobile.avif"} fetchPriority="high" />
        <link rel="preload" as="image" type="image/avif" media="(width >= 900px)" href={image + "-wide.avif"} fetchPriority="high" />
        <picture>
          <source media="(width < 900px)" type="image/avif" srcSet={image + "-mobile.avif"} />
          <source media="(width < 900px)" type="image/webp" srcSet={image + "-mobile.webp"} />
          <source type="image/avif" srcSet={image + "-wide.avif"} />
          {/* eslint-disable-next-line @next/next/no-img-element -- pre-encoded art direction */}
          <img alt="" src={image + "-wide.webp"} decoding="sync" fetchPriority="high" className="absolute inset-0 h-full w-full" />
        </picture>
      </div>
      <div className="ds-container">
        <div className="studio-copy">
          {slug !== "ppf" && <Breadcrumbs items={crumbs ?? [{label:h1}]} />}
          <h1 className="font-display text-ink">{h1}</h1>
          <p className="studio-lead">{lead}</p>
          {price && <strong data-hero-price="" className="font-display text-accent">{price.replace(/\s*₽/, "\u00a0₽")}</strong>}
          {conditions && <p className="studio-note">{conditions}</p>}
          <StudioActions />
          <div className="flex flex-wrap gap-x-6 text-body-sm">
            <a className="studio-more" href={slug === "ppf" ? "#ppf-work" : "/portfolio"}>Смотреть работы</a>
            {target && <a className="studio-more" href={target}>{action}</a>}
          </div>
        </div>
      </div>
    </section>
  );
}
