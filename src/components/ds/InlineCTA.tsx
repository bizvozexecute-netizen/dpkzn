"use client";

import { MessageCircle, Phone, Send } from "./icons";
import { reachGoal, goals } from "@/lib/analytics";
import { PHONE, PHONE_RAW } from "@/lib/constants";
import { scrollToForm } from "@/lib/redesign/scroll-to-form";
import { cn } from "@/lib/utils";

/**
 * Inline-CTA слоя конверсии v10: ставится после прайса и после кейсов.
 * Своей формы НЕ содержит — на странице одна форма (квиз #quiz). Кнопка
 * скроллит к квизу и, если передан пакет, подставляет его в квиз
 * (QUIZ_PRESET_EVENT). Если квиза на странице нет — ведёт на /#quiz.
 * Рядом — быстрые каналы: звонок, WhatsApp, Telegram.
 */
interface InlineCTAProps {
  title: string;
  lead?: string;
  /** Текст кнопки */
  action?: string;
  /** Где стоит призыв — уходит параметром цели inline_cta_click */
  place: "price" | "cases" | "custom";
  /** Подставить пакет из прайса в квиз */
  packageName?: string;
  /** id формы на странице; по умолчанию квиз */
  target?: string;
  whatsappUrl: string;
  telegramUrl: string;
  className?: string;
}

export default function InlineCTA({
  title,
  lead,
  action = "Рассчитать стоимость",
  place,
  packageName,
  target = "quiz",
  whatsappUrl,
  telegramUrl,
  className,
}: InlineCTAProps) {
  function go() {
    reachGoal(goals.INLINE_CTA_CLICK, { place });
    scrollToForm(target, packageName);
  }

  const channel =
    "ds-focus ds-tap inline-flex items-center justify-center gap-2 rounded-pill border border-line bg-surface px-4 text-body-sm font-medium text-ink transition-colors duration-150 hover:border-line-strong";

  return (
    <aside
      data-inline-cta
      aria-label={title}
      className={cn("ds-corners rounded-lg bg-elevated px-5 py-6 md:flex md:items-center md:justify-between md:gap-8 md:px-8", className)}
    >
      <div className="min-w-0">
        <p className="font-display text-h4 text-ink">{title}</p>
        {lead ? <p className="mt-2 text-body-sm text-ink-secondary">{lead}</p> : null}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2 md:mt-0 md:flex-nowrap">
        <button
          type="button"
          onClick={go}
          data-goal="inline_cta_click"
          className="ds-btn-shutter ds-btn-primary ds-focus min-h-12 w-full shrink-0 rounded-pill bg-accent px-4 py-2 text-center text-body-sm font-semibold sm:h-12 sm:w-auto sm:whitespace-nowrap sm:px-6 sm:py-0"
        >
          {action}
        </button>
        <a href={`tel:+${PHONE_RAW}`} aria-label={`Позвонить ${PHONE}`} className={channel} onClick={() => reachGoal(goals.PHONE_CLICK, { place: `inline_${place}` })}>
          <Phone size={18} /> <span className="md:sr-only">Звонок</span>
        </a>
        <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className={channel} onClick={() => reachGoal(goals.WHATSAPP_CLICK, { place: `inline_${place}` })}>
          <MessageCircle size={18} className="text-whatsapp" /> <span className="md:sr-only">WhatsApp</span>
        </a>
        <a href={telegramUrl} target="_blank" rel="noopener noreferrer" aria-label="Telegram" className={channel} onClick={() => reachGoal(goals.TELEGRAM_CLICK, { place: `inline_${place}` })}>
          <Send size={18} className="text-telegram" /> <span className="md:sr-only">Telegram</span>
        </a>
      </div>
    </aside>
  );
}
