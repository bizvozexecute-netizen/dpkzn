"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import dynamic from "next/dynamic";
import type { CarClass } from "@/lib/types";
import type Quiz from "@/components/ds/Quiz";
import LeadForm from "@/components/ds/LeadForm";
import Button from "@/components/ds/Button";
import ContactLink from "@/components/ds/ContactLink";
import { QUIZ_PRESET_EVENT, type QuizPresetDetail } from "@/lib/redesign/events";

/** Место под квиз до загрузки: высоты сняты с собранной главной 22.11.2026
 *  (320 → 628 px, 375 → 516, ≥ 640 → 533–539). Внешний вид — та же карточка. */
const QUIZ_SLOT = "overflow-hidden rounded-xl border border-line bg-elevated min-h-[628px] min-[360px]:min-h-[516px] sm:min-h-[540px]";

// На остальных страницах квиз рендерится на сервере как раньше, но отдельным чанком.
const SsrQuiz = dynamic(() => import("@/components/ds/Quiz"));

// Квиз главной стоит в шестой секции. Его JS (~13 КБ gzip) и гидратация не
// нужны для первого экрана, а на телефоне соревновались с постером hero (LCP).
const LazyQuiz = dynamic(() => import("@/components/ds/Quiz"), {
  ssr: false,
  loading: () => <div className={QUIZ_SLOT} aria-busy="true" aria-label="Загружаем расчёт" />,
});

/**
 * Монтирует квиз после загрузки страницы (в простое), раньше — если секция
 * близко к экрану или «Анатомия»/hero прислали пресет. Пресет, пришедший до
 * монтирования, запоминаем и отдаём квизу повторно, когда тот подписался.
 */
function DeferredQuiz(props: ComponentProps<typeof Quiz>) {
  const [mounted, setMounted] = useState(false);
  const pending = useRef<QuizPresetDetail | null>(null);
  const slot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mounted) return;
    const mount = () => setMounted(true);
    const onPreset = (e: Event) => {
      pending.current = (e as CustomEvent<QuizPresetDetail>).detail;
      mount();
    };
    window.addEventListener(QUIZ_PRESET_EVENT, onPreset);
    let idle = 0;
    const onLoad = () => {
      idle = typeof window.requestIdleCallback === "function"
        ? window.requestIdleCallback(mount, { timeout: 2500 })
        : Number(globalThis.setTimeout(mount, 1200));
    };
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad, { once: true });
    const io = new IntersectionObserver((es) => es.some((x) => x.isIntersecting) && mount(), { rootMargin: "800px 0px" });
    if (slot.current) io.observe(slot.current);
    return () => {
      window.removeEventListener(QUIZ_PRESET_EVENT, onPreset);
      window.removeEventListener("load", onLoad);
      if (idle && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
      else if (idle) globalThis.clearTimeout(idle);
      io.disconnect();
    };
  }, [mounted]);

  // Квиз подписывается на пресет в своём эффекте; отдаём сохранённый после этого.
  useEffect(() => {
    if (!mounted || !pending.current) return;
    const detail = pending.current;
    let tries = 0;
    const t = window.setInterval(() => {
      if (document.querySelector("#quiz .home-form > :nth-child(2):not([aria-busy]):not([aria-hidden])") || ++tries > 40) {
        window.clearInterval(t);
        pending.current = null;
        window.dispatchEvent(new CustomEvent<QuizPresetDetail>(QUIZ_PRESET_EVENT, { detail }));
      }
    }, 50);
    return () => window.clearInterval(t);
  }, [mounted]);

  if (!mounted) return <div ref={slot} className={QUIZ_SLOT} aria-hidden="true" />;
  return <LazyQuiz {...props} />;
}

/**
 * Квиз главной и списков (портфолио, кейсы). Шаг «что делаем» — восемь ключевых
 * услуг плюс «Другое»; сюда же приходят зоны, выбранные в «Анатомии» (общее
 * событие ds:quiz-preset). Заголовок и подпись — тексты текущей страницы.
 *
 * Над квизом — короткий путь: одно поле телефона (владелец 23.09.2026). За
 * месяц на телефоне квиз начали 19 раз и не закончили ни разу: четыре шага до
 * поля телефона слишком длинно. Теперь человек видит поле раньше первого шага,
 * а квиз остаётся для тех, кто хочет посчитать сам.
 */
interface HomeQuizSectionProps {
  title: string;
  lead: string;
  options: { value: string; label: string }[];
  carClasses: CarClass[];
  whatsappUrl: string;
  telegramUrl: string;
  /** Страница входа — мастер видит её в заявке */
  serviceSlug?: string;
  /** Спокойная строка под квизом — например, про такси (ТЗ портфолио) */
  note?: string;
  /** "home" — макет v10 (секция 06): одна форма — квиз, слева «Расчёт по фото» и каналы */
  variant?: "default" | "home";
  maxUrl?: string;
}

export default function HomeQuizSection({
  title,
  lead,
  options,
  carClasses,
  whatsappUrl,
  telegramUrl,
  serviceSlug = "home",
  note,
  variant = "default",
  maxUrl,
}: HomeQuizSectionProps) {
  if (variant === "home") {
    const ch = "ds-focus inline-flex min-h-11 items-center rounded-pill border border-line-strong px-5 text-body-sm font-semibold text-ink hover:border-accent";
    return (
      <section id="quiz" className="ds-container home-sec ds-defer-layout [--section-height:900px]" aria-labelledby="quiz-h">
        <div className="home-form">
          <div>
            <p className="home-mono">
              <span className="home-brass">06 /</span> Рассчитайте стоимость
            </p>
            <h2 id="quiz-h" className="mt-2 font-display text-h2 text-ink">Цена за 4 шага или по фото</h2>
            <p className="mt-3 text-body text-ink-secondary">
              {lead}. Пришлите 2–3 фото машины — мастер посчитает и ответит в рабочее время.
            </p>
            <div className="mt-5">
              <Button href="#photo-estimate" className="w-full sm:w-auto">Расчёт по фото</Button>
            </div>
            <p className="home-mono mt-5">Или напишите</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <ContactLink kind="whatsapp" place="service" className={ch} href={whatsappUrl}>WhatsApp</ContactLink>
              <ContactLink kind="telegram" place="service" className={ch} href={telegramUrl}>Telegram</ContactLink>
              {maxUrl && <ContactLink kind="max" place="service" className={ch} href={maxUrl}>Max</ContactLink>}
            </div>
          </div>
          <DeferredQuiz
            classFirst
            hideHeading
            serviceSlug={serviceSlug}
            carClasses={carClasses}
            optionsTitle="Что делаем?"
            multiple
            options={options}
            whatsappUrl={whatsappUrl}
            telegramUrl={telegramUrl}
          />
        </div>
        <span className="sr-only">{title}</span>
      </section>
    );
  }
  return (
    <section id="quiz" className="ds-section ds-scene">
      <div className="ds-container">
        <div className="ds-prose-width text-center">
          <h2 className="font-display text-h2 text-ink">{title}</h2>
          <p className="mt-3 text-body text-ink-secondary">{lead}</p>
        </div>

        <div className="mx-auto mt-10 max-w-2xl">
          <LeadForm
            source="before-quiz"
            gateNote="короткий путь над квизом: поле телефона раньше первого из четырёх шагов (владелец 23.09.2026)"
            title="Некогда отвечать на вопросы? Оставьте номер"
            submitLabel="Перезвоните мне"
            submitLabelShort="Перезвоните"
            hint="Перезвоним и назовём цену."
            messengers={{ whatsappUrl, telegramUrl }}
            className="rounded-xl border border-line bg-elevated p-5 md:p-6"
          />

          <div
            className="my-6 flex items-center gap-3 text-caption text-ink-tertiary"
            data-gate-new="разделитель между коротким путём и квизом"
          >
            <span className="h-px flex-1 bg-line" />
            или посчитайте сами — 4 вопроса
            <span className="h-px flex-1 bg-line" />
          </div>

          <SsrQuiz
            hideHeading
            serviceSlug={serviceSlug}
            carClasses={carClasses}
            optionsTitle="Что делаем?"
            multiple
            options={options}
            whatsappUrl={whatsappUrl}
            telegramUrl={telegramUrl}
          />
          {note && (
            <p
              className="mt-4 text-center text-caption text-ink-secondary"
              data-gate-new="спокойная строка про такси в CTA-блоке (ТЗ портфолио, без плашки)"
            >
              {note}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
