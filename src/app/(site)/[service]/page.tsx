import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getService, getAllServices } from "@/lib/db/queries/services";
import { getSeasonalOffer, getSettings } from "@/lib/db/queries/settings";
import { getServicePageData } from "@/lib/redesign/service-page";
import ServiceTemplate from "@/components/redesign/ServiceTemplate";
import { buildServiceTitle, isNoindexService, serviceCanonical } from "@/lib/seo/service-seo";
import Breadcrumbs from "@/components/ds/Breadcrumbs";
import Button from "@/components/ds/Button";
import CrossSell from "@/components/ds/CrossSell";
import AlarmHubLinks from "@/components/redesign/AlarmHubLinks";
import { ALARM_HUB_SLUG, ALARM_HUB_URL, getAlarmLandings } from "@/lib/db/queries/alarm";
import { getHeroMedia } from "@/lib/redesign/hero-loops";

/** Услуги, с которых в сезон ведём на установку сигнализации */
const ALARM_CROSS_FROM = new Set(["shumoizolyaciya", "tonirovka", "ustanovka-linz", "regulirovka-far"]);
export const dynamic = "force-dynamic";
/* ───────── Разметка Service ───────── */

function buildServiceJsonLd(service: ReturnType<typeof getService>) {
  if (!service) return null;
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: service.h1,
    url: `https://dpkzn.ru${service.url}`,
    description: service.seoDescription ?? service.subtitle,
    provider: {
      "@id": "https://dpkzn.ru/#organization",
    },
    areaServed: { "@type": "City", name: "Казань" },
    offers:
      service.packages.length > 0
        ? {
            "@type": "AggregateOffer",
            priceCurrency: "RUB",
            lowPrice: (service.packages[0].classPrices[0] || "").replace(/\D/g, ""),
            offerCount: service.packages.length,
          }
        : undefined,
  };
}

/* ───────── Page ───────── */

interface PageProps {
  params: Promise<{ service: string }>;
}

export async function generateStaticParams() {
  return getAllServices().map((s) => ({ service: s.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { service: slug } = await params;
  if (slug === "antikor") {
    return {
      title: "Антикор автомобиля в Казани | Detailing Place",
      description: "Антикор днища мы не выполняем. Поможем выбрать плёнку или покрытие для защиты кузова от реагентов.",
      alternates: { canonical: "https://dpkzn.ru/antikor" },
      // Услуги нет: адрес открывается, но в индекс и sitemap не идёт
      robots: { index: false, follow: true },
    };
  }
  const service = getService(slug);
  // Выключенная услуга (isActive=false в сиде) — 404, как и несуществующая
  if (!service || !service.isActive) return {};

  // <title> — из заготовленного SEO-заголовка услуги (services.title), а не из H1:
  // в заготовках есть «цены» и уточнения, которых нет в H1. Лимит — 60 знаков.
  const title = buildServiceTitle(service.title);
  const description = service.seoDescription ?? service.subtitle;
  const url = `https://dpkzn.ru${service.url}`;

  return {
    title,
    description,
    keywords: service.keywords.length > 0 ? service.keywords : undefined,
    openGraph: {
      title,
      description,
      url,
      type: "website",
      locale: "ru_RU",
      siteName: "Detailing Place",
    },
    alternates: {
      // /ppf и /broneplenka делят один спрос: canonical второй ведёт на главную
      canonical: serviceCanonical(slug),
    },
    ...(isNoindexService(slug) ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function ServicePage({ params }: PageProps) {
  const { service: slug } = await params;
  if (slug === "antikor") {
    return (
      <section className="studio-page pb-16 pt-24 md:pt-36">
        <div className="ds-container">
          <Breadcrumbs items={[{ label: "Антикор" }]} className="mb-6" />
          <h1 className="font-display text-h1 text-ink">Антикор автомобиля в Казани</h1>
          <p className="mt-6 text-body-lg text-ink">Антикоррозийную обработку днища мы не выполняем. Для защиты кузова от реагентов предлагаем антигравийную плёнку и защитные покрытия.</p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Button href="/broneplenka">Защита кузова плёнкой</Button>
            <Button variant="secondary" href="/zashchitnye-pokrytiya">Защитные покрытия</Button>
            <Button variant="ghost" href="/contacts">Связаться со студией</Button>
          </div>
        </div>
      </section>
    );
  }
  const service = getService(slug);
  // isActive=false — страница скрыта (владелец 10.09: антикор), отдаём 404;
  // из sitemap, меню и анатомии её убирают запросы с фильтром isActive
  if (!service || !service.isActive) notFound();

  const data = getServicePageData(slug);
  if (!data) notFound();

  const settings = getSettings();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(buildServiceJsonLd(service)) }}
      />
      <ServiceTemplate
        data={data}
        season={getSeasonalOffer()}
        whatsappUrl={settings.whatsapp_url || "https://wa.me/79196449393"}
        telegramUrl={settings.telegram_url || "https://t.me/+79196449393"}
      />
      {slug === ALARM_HUB_SLUG && <AlarmHubLinks landings={getAlarmLandings()} />}
      {ALARM_CROSS_FROM.has(slug) && service.crossSell?.href !== ALARM_HUB_URL && (() => {
        const hub = getService(ALARM_HUB_SLUG);
        return hub?.isActive ? (
          <section className="ds-section-sm pb-safe" data-gate-new="сезон сигнализаций: кросс-продажа на хаб">
            <div className="ds-container">
              <CrossSell title={hub.h1} text={hub.subtitle} href={hub.url} image={getHeroMedia(ALARM_HUB_SLUG).poster} />
            </div>
          </section>
        ) : null;
      })()}
    </>
  );
}
