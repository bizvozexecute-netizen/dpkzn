"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { QUIZ_PRESET_EVENT, type QuizPresetDetail } from "@/lib/redesign/events";
import LeadForm from "@/components/ds/LeadForm";
import type { CarClass } from "@/lib/types";
import type { QuizPreset } from "@/lib/redesign/quiz-presets";
import Quiz from "@/components/ds/Quiz";

/**
 * Секция единственной формы страницы.
 *
 * «Анатомия» подключается динамически и без SSR: её данные, карты попаданий и
 * видео-пролёты не должны лежать в бюджете страницы услуги ради кнопки,
 * которую нажмёт меньшинство. Заголовок и подпись секции — текущие тексты
 * страницы, поэтому у самого контейнера квиза заголовок отключён.
 */
const AnatomyOverlay = dynamic(() => import("@/components/ds/AnatomyOverlay"), { ssr: false });

interface ServiceQuizSectionProps {
  slug: string;
  serviceName: string;
  carClasses: CarClass[];
  preset: QuizPreset;
  whatsappUrl: string;
  telegramUrl: string;
}

export default function ServiceQuizSection({
  slug,
  serviceName,
  carClasses,
  preset,
  whatsappUrl,
  telegramUrl,
}: ServiceQuizSectionProps) {
  const [selection, setSelection] = useState<QuizPresetDetail>({});
  useEffect(() => {
    function select(event: Event) {
      setSelection((event as CustomEvent<QuizPresetDetail>).detail);
    }
    window.addEventListener(QUIZ_PRESET_EVENT, select);
    return () => window.removeEventListener(QUIZ_PRESET_EVENT, select);
  }, []);
  return (
    <section id="quiz" className="ds-section ds-scene">
      <div className="ds-container">
        <div className="ds-prose-width text-center">
          <h2 className="font-display text-h2 text-ink">Рассчитайте стоимость для своего авто</h2>
          <p className="mt-3 text-body text-ink-secondary">
            {slug === "ppf" ? "Укажите автомобиль и зоны оклейки. Можно приложить фото." : "Ответьте на вопросы — рассчитаем стоимость для вашего автомобиля."}
          </p>
        </div>

        <div className="mx-auto mt-10 max-w-2xl">
          {slug !== "ustanovka-signalizacii" && (
            <details className="mb-6 border-y border-line py-2" data-callback="">
              <summary className="ds-focus text-accent">Перезвоните мне</summary>
              {selection.packageName && (
                <p className="text-body-sm text-ink">
                  {[selection.carClass, selection.packageName].filter(Boolean).join(" · ")}
                  <button type="button" className="ml-3 min-h-11 underline" onClick={() => setSelection({})}>Снять выбор</button>
                </p>
              )}
              <LeadForm
                source="hero:service"
                gateNote="Обратный звонок рядом с квизом"
                variant="inline"
                service={serviceName}
                extra={selection.packageName ? { services: [selection.packageName], carClass: selection.carClass } : undefined}
                submitLabel="Перезвоните мне"
                submitLabelShort="Перезвоните"
                messengers={{ whatsappUrl, telegramUrl }}
                onPhoto
                className="my-4"
              />
            </details>
          )}
          <Quiz
            hideHeading
            serviceSlug={slug}
            serviceName={serviceName}
            carClasses={carClasses}
            optionsTitle={preset.title}
            multiple={preset.multiple}
            options={preset.options}
            optionsExtra={
              preset.anatomy
                ? ({ selected, toggle }) => <AnatomyOverlay selected={selected} onToggle={toggle} />
                : undefined
            }
            whatsappUrl={whatsappUrl}
            telegramUrl={telegramUrl}
          />
        </div>
      </div>
    </section>
  );
}
