"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import LeadForm, { type LeadFormProps } from "@/components/ds/LeadForm";
import { QUIZ_PRESET_EVENT, type QuizPresetDetail } from "@/lib/redesign/events";
import { MessageCircle, Phone, Send } from "@/components/ds/icons";
import { goals, reachGoal } from "@/lib/analytics";
import { useContacts } from "@/components/ds/ContactLink";
import { cn } from "@/lib/utils";

/**
 * Клиентские островки посадочных сигнализаций.
 *
 * QuickChannels — WhatsApp, Telegram и звонок одной строкой. На первом экране
 * их видно сразу; ниже экрана тот же набор держит нижняя панель StickyCTA.
 * Клик — цель Метрики с параметром источника (alarm:<variant>).
 *
 * FormViewGoal — цель «форма попала в экран» один раз за просмотр страницы.
 */

interface QuickChannelsProps {
  source: string;
  whatsappUrl: string;
  telegramUrl: string;
  phone: string;
  phoneRaw: string;
  className?: string;
}

const CHANNEL =
  "ds-focus inline-flex h-12 min-w-0 items-center justify-center gap-2 rounded-pill border border-line bg-surface px-2 text-body-sm font-semibold text-ink transition-colors duration-150 hover:bg-elevated sm:flex-none sm:px-5";

export function QuickChannels({ phone, className }: QuickChannelsProps) {
  const contact = useContacts("service");
  return (
    // На телефоне три подписи в одну строку не влезают (обрезались до «Wha…»):
    // мессенджеры — парой, звонок с номером — во всю ширину под ними
    // На 320 px и пара не влезает («WhatsApp» обрезался) — до 360 px в столбик
    <div className={cn("grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:flex sm:flex-wrap sm:gap-3", className)}>
      <a
        {...contact.whatsapp}
        className={CHANNEL}
      >
        <MessageCircle size={18} className="flex-shrink-0 text-whatsapp" />
        <span className="truncate">WhatsApp</span>
      </a>
      <a
        {...contact.telegram}
        className={CHANNEL}
      >
        <Send size={18} className="flex-shrink-0 text-telegram" />
        <span className="truncate">Telegram</span>
      </a>
      <a
        {...contact.phone}
        className={cn(CHANNEL, "min-[360px]:col-span-2")}
        aria-label={`Позвонить ${phone}`}
      >
        <Phone size={18} className="flex-shrink-0" />
        <span className="truncate">{phone}</span>
      </a>
    </div>
  );
}

export function FormViewGoal({ source, children }: { source: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        reachGoal(goals.FORM_VIEW, { form: source });
        io.disconnect();
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [source]);
  return <div ref={ref}>{children}</div>;
}

export function AlarmForm(props: LeadFormProps) {
  const [selected, setSelected] = useState("");
  useEffect(() => {
    function choose(event: Event) {
      const name = (event as CustomEvent<QuizPresetDetail>).detail?.packageName;
      if (!name) return;
      setSelected(name);
      document.getElementById("alarm-form")?.scrollIntoView();
    }
    window.addEventListener(QUIZ_PRESET_EVENT, choose);
    return () => window.removeEventListener(QUIZ_PRESET_EVENT, choose);
  }, []);
  return <>
    {selected && <p className="mb-4 text-body" aria-live="polite">
      {selected} <button type="button" className="min-h-11 text-accent underline" onClick={() => setSelected("")}>Снять выбор</button>
    </p>}
    <LeadForm {...props} extra={selected ? { services: [selected] } : undefined} />
  </>;
}
