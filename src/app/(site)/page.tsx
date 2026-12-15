import type { Metadata } from "next";
import { readFileSync } from "node:fs";
import path from "node:path";
import { getAllServices, getCarClassesForPricing } from "@/lib/db/queries/services";
import { getSeasonalOffer, getSettings, getStats, getTrustBadges } from "@/lib/db/queries/settings";
import { getPortfolioItems, getVisibleReviews } from "@/lib/db/queries/content";
import { getHeroMedia } from "@/lib/redesign/hero-loops";
import { KEY_SERVICE_SLUGS } from "@/lib/redesign/quiz-presets";
import HomeTemplate from "@/components/redesign/HomeTemplate";
import type { ServiceGridItem } from "@/components/redesign/ServicesGridSection";

// Seasonal offers and admin-managed content must be evaluated on each request.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Детейлинг в Казани — студия Detailing Place",
  description:
    "Детейлинг в Казани: бронеплёнка и PPF, полировка и керамика, тонировка, антихром, Bi-LED линзы, сигнализации StarLine и Pandora. Расчёт по фото — звоните.",
  keywords: [
    "детейлинг казань",
    "детейлинг авто казань",
    "детейлинг студия казань",
    "детейлинг автомобиля казань",
    "автодетейлинг казань",
  ],
  openGraph: {
    title: "Детейлинг в Казани — студия Detailing Place",
    description:
      "Детейлинг-студия в Казани: плёнка, оклейка, полировка и керамика, тонировка, антихром, химчистка, Bi-LED линзы. Расчёт по фото.",
    url: "https://dpkzn.ru",
  },
  alternates: {
    canonical: "https://dpkzn.ru",
  },
};


const HOMEPAGE_SEO = `
<h2>Детейлинг-студия в Казани — Detailing Place</h2>
<p>Detailing Place — студия премиального автодетейлинга в Казани. Делаем детейлинг кузова и салона автомобиля под ключ: защита, восстановление блеска, уход и стайлинг. Работаем с премиальными материалами, в охраняемом боксе с видеонаблюдением, с фотоотчётом каждого этапа и гарантией на все работы.</p>
<h2>Услуги детейлинга в Казани</h2>
<p>В студии вы можете заказать <a href="/ppf">антигравийную плёнку (PPF)</a> и <a href="/broneplenka">бронирование кузова</a>, <a href="/oklejka-avto">оклейку авто плёнкой и смену цвета</a>, <a href="/polirovka">полировку кузова и керамическое покрытие</a>, <a href="/tonirovka">тонировку стёкол</a>, <a href="/antihrom">антихром</a>, <a href="/himchistka">химчистку салона</a>, <a href="/shumoizolyaciya">шумоизоляцию</a>, <a href="/ustanovka-linz">установку Bi-LED линз</a> и <a href="/detayling-kuzova">комплексный детейлинг кузова</a>. Для тех, кому неудобно приезжать, доступен <a href="/vyezdnoj-detayling">выездной детейлинг</a>.</p>
<p>Кроме того, ставим <a href="/ustanovka-signalizacii">сигнализации StarLine и Pandora с автозапуском</a>, наносим <a href="/zashchitnye-pokrytiya">керамику и другие защитные покрытия</a>, делаем <a href="/polirovka-far">полировку фар</a> и <a href="/regulirovka-far">регулировку света на стенде</a>.</p>
<h2>Почему выбирают Detailing Place</h2>
<p>Рассчитываем стоимость по фото, фиксируем толщину ЛКП до и после, используем сертифицированные материалы и даём гарантию. Десятки выполненных проектов на авто премиум-класса — от BMW и Mercedes до Porsche, Rolls-Royce и Lamborghini. Позвоните или оставьте заявку — ответим.</p>
`;

/** Восемь ключевых услуг сетки (03-template-home.md §5). */
const KEY_SERVICES: readonly string[] = KEY_SERVICE_SLUGS;

/** Витрина портфолио: первая работа занимает две колонки (ТЗ главной §6). */
const SHOWCASE = [
  ["rolls-royce-cullinan-ppf", "rolls-royce-IMG_3858.webp"],
  ["lamborghini-urus-ppf", "lamborghini-urus-IMG_4973.webp"],
  ["porsche-cayenne-polish", "porsche-cayenne-IMG_4453.webp"],
] as const;

/** Метки цен на деталях кадра still_S0 (макет v10, D3/D4). Координаты — по
 *  макету, сверены с index_map.json; цены — из anatomy.json, как в «Анатомии». */
const HOTSPOTS = [
  { zone: "windshield", name: "Лобовое", svc: 2, x: 0.38, y: 0.16, left: true },
  { zone: "hood", name: "Капот", svc: 0, x: 0.27, y: 0.3, mobile: { x: 0.22, y: 0.28 } },
  { zone: "headlights", name: "Фара", svc: 0, x: 0.36, y: 0.49, mobile: { x: 0.47, y: 0.49 } },
  { zone: "front_bumper", name: "Бампер", svc: 0, x: 0.16, y: 0.64 },
];

function heroHotspots() {
  type Zone = { id: string; services: { priceFrom: number }[] };
  let zones: Zone[] = [];
  try {
    zones = JSON.parse(readFileSync(path.join(process.cwd(), "public/anatomy/anatomy.json"), "utf8")).zones;
  } catch {
    return [];
  }
  const rub = (n: number) => n.toLocaleString("ru-RU").replace(/\u00a0/g, " ");
  return HOTSPOTS.flatMap(({ zone, name, svc, ...pos }) => {
    const price = zones.find((z) => z.id === zone)?.services[svc]?.priceFrom;
    return price ? [{ label: `${name.toUpperCase()} · ОТ ${rub(price)} ₽`, ...pos }] : [];
  });
}

/** Название услуги без «в Казани…» — как в текущей сетке главной. */
function shortTitle(h1: string): string {
  return h1.replace(/ в Казани.*/, "").replace(/ — .*/, "");
}

export default function Home() {
  const all = getAllServices();
  const settings = getSettings();
  const reviews = getVisibleReviews();
  const stats = getStats();
  const portfolio = getPortfolioItems();
  const badges = getTrustBadges();
  const reviewCount = reviews.length;
  const avgRating = reviewCount
    ? Math.round((reviews.reduce((acc, r) => acc + r.rating, 0) / reviewCount) * 10) / 10
    : 5;


  const toItem = (s: (typeof all)[number]): ServiceGridItem => {
    const raw = s.packages[0]?.classPrices[0];
    return {
      slug: s.slug,
      href: s.url,
      title: shortTitle(s.h1),
      tagline: s.subtitle.includes(". ") ? s.subtitle.split(". ")[0] : s.subtitle,
      priceFrom: raw ? `от ${raw.replace(/^от\s*/i, "")}` : null,
      image: `/images/hero/${s.slug}.webp`,
    };
  };

  const bySlug = new Map(all.map((s) => [s.slug, s]));
  const primary = KEY_SERVICES.map((slug) => bySlug.get(slug)).filter((s) => s !== undefined).map(toItem);
  const rest = all.filter((s) => !KEY_SERVICES.includes(s.slug)).map(toItem);

  const works = SHOWCASE.flatMap(([slug, photo]) => {
    const work = portfolio.find((item) => item.slug === slug);
    return work ? [{ slug, car: work.car, tags: work.tags, image: `/images/portfolio/gallery/${photo}` }] : [];
  });

  const priceOf = (slug: string) => bySlug.get(slug) && toItem(bySlug.get(slug)!).priceFrom;
  const offer = [
    { label: "PPF", value: priceOf("ppf") || "", note: undefined },
    { label: "Полировка", value: priceOf("polirovka") || "", note: "за 1 день" },
    { label: "Гарантия на PPF", value: "5–10 лет" },
  ].filter((o) => o.value);

  // Строка фактов (D10, D11): первая цифра — из настроек сайта
  const first = stats[0];
  const facts = [
    ...(first ? [{ value: first.value, label: first.label }] : []),
    { value: "Тёплый бокс", label: "под видеонаблюдением" },
    { value: "Рулон при вас", label: "только оригиналы" },
    { value: "Фотоотчёт", label: "каждого этапа" },
    { value: "Такси до студии", label: "при заказе от 15 000 ₽" },
  ];

  return (
    <HomeTemplate
      h1="Премиальный детейлинг в Казани"
      lead="Оригинальные материалы, гарантия и фотоотчёт. Работаем с Porsche, BMW, Mercedes, Lamborghini. Плёнка, полировка, керамика, тонировка, шумоизоляция, Bi-LED линзы."
      trust={badges.map((b) => ({ title: b.title, description: b.description }))}
      // Рейтинг карточки на Яндекс Картах, а не среднее по отзывам в базе сайта:
      // клиент сверяет с Картами, и расхождение «5.0 против 4,4» бьёт по доверию
      rating={settings.yandex_rating || avgRating.toFixed(1).replace(".", ",")}
      reviewCount={Number(settings.yandex_reviews) || reviewCount}
      offer={offer}
      hotspots={heroHotspots()}
      hero={getHeroMedia("home")}
      facts={facts}
      services={{
        title: "Наши услуги",
        lead: `${all.length} направлений для защиты и преображения вашего автомобиля`,
        primary,
        rest,
      }}
      works={works}
      reviews={reviews}
      carClasses={getCarClassesForPricing()}
      season={getSeasonalOffer()}
      quiz={{
        title: "Рассчитайте стоимость",
        lead: "Оплатим дорогу до дома при заказе комплекса",
        options: [...primary.map((s) => ({ value: s.title, label: s.title })), { value: "Другое", label: "Другое" }],
      }}
      seoHtml={HOMEPAGE_SEO}
      allReviewsUrl={settings.yandex_maps_url || "https://yandex.ru/maps/org/detailing_place/49387442667/"}
      whatsappUrl={settings.whatsapp_url || "https://wa.me/79196449393"}
      maxUrl={settings.max_url || "https://max.ru/u/f9LHodD0cOJb1nvCzhGOn7VrR1YECugldH9tgKkPSFiRv5Jon9WWQ07xkF4"}
      telegramUrl={settings.telegram_url || "https://t.me/+79196449393"}
    />
  );
}
