import { reachGoal, goals } from "./analytics";
import { contactChannel, type ContactChannel, type ContactPlace } from "./contact-channels";
import { contactHref, draftFromHref, type ContactKind } from "./contact-draft";
import { currentVisit } from "./funnel-visit";

/**
 * Учёт нажатий на звонок и мессенджеры — ЕДИНСТВЕННОЕ место, откуда уходят
 * цели phone_click / whatsapp_click / telegram_click / max_click.
 *
 * Одно нажатие = одно событие Метрики (параметры page, service, place) и одна
 * запись в журнал на своём сервере (/api/contact-click → contact_touches).
 * Журнал нужен, потому что у части посетителей Метрика заблокирована.
 *
 * Кнопки сайта вызывают учёт через useContactLink (src/components/ds/ContactLink.tsx);
 * ссылки из текстов (статьи, описания из админки) ловит общий обработчик в
 * ClientAnalytics — он пропускает кнопки с data-contact, поэтому двойного
 * события нет.
 */

export { CONTACT_PLACES, type ContactPlace } from "./contact-channels";

const GOAL: Record<ContactKind, string> = {
  phone: goals.PHONE_CLICK,
  whatsapp: goals.WHATSAPP_CLICK,
  telegram: goals.TELEGRAM_CLICK,
  max: goals.MAX_CLICK,
};

const LABEL: Record<ContactKind, ContactChannel> = { phone: "Звонок", whatsapp: "WhatsApp", telegram: "Telegram", max: "MAX" };
const KIND: Record<ContactChannel, ContactKind> = { "Звонок": "phone", WhatsApp: "whatsapp", Telegram: "telegram", MAX: "max" };

export function kindOfHref(href: string): ContactKind | undefined {
  try {
    const channel = contactChannel(new URL(href));
    return channel ? KIND[channel] : undefined;
  } catch {
    return undefined;
  }
}

export interface ContactClick {
  kind: ContactKind;
  place: ContactPlace;
  /** Путь страницы без параметров */
  page: string;
  /** Ключ услуги (serviceKeyForPath) или "general" */
  service: string;
}

/** Подсказка после нажатия: код обращения и «текст скопирован». Слушает ClientAnalytics. */
export const CONTACT_NOTICE_EVENT = "ds:contact-notice";
export interface ContactNotice {
  kind: ContactKind;
  code: string;
  /** Текст попал в буфер обмена */
  copied: boolean;
  /** Текст сообщения — показываем, если скопировать не удалось */
  text: string;
}

function newCode(): string {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** Событие в Метрику и запись в журнал сайта. Возвращает код обращения. */
export function trackContact({ kind, place, page, service }: ContactClick): string {
  const code = newCode();
  reachGoal(GOAL[kind], { page, service, place });
  let visit;
  try { visit = currentVisit(); } catch { /* журнал не должен зависеть от sessionStorage */ }
  try {
    void fetch("/api/contact-click", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, visit, page, channel: LABEL[kind], place, service }),
      keepalive: true,
    }).catch(() => {});
  } catch { /* учёт не мешает переходу */ }
  return code;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* запрет буфера — пробуем старый способ */ }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/**
 * Полный сценарий нажатия на ссылку канала: учёт, код обращения в тексте,
 * копирование текста для MAX и Telegram, подсказка.
 *
 * @param link  ссылка, по которой нажали (её href на время перехода получает код)
 * @param text  текст черновика без кода; пусто — берём из ссылки
 */
export function handleContactClick(link: HTMLAnchorElement, click: ContactClick, text = ""): string {
  const code = trackContact(click);
  const { kind } = click;
  const draft = text || draftFromHref(link.href);
  const withCode = draft ? `${draft}\nКод обращения ${code}` : "";

  if ((kind === "whatsapp" || kind === "telegram") && withCode) {
    // Код дописывается только на время перехода: при следующем нажатии будет новый
    const original = link.getAttribute("href") ?? link.href;
    const next = contactHref(kind, link.href, withCode);
    link.href = next;
    window.setTimeout(() => { if (link.href === next) link.setAttribute("href", original); }, 0);
  }

  const notify = (copied: boolean) => window.dispatchEvent(
    new CustomEvent<ContactNotice>(CONTACT_NOTICE_EVENT, { detail: { kind, code, copied, text: withCode } }),
  );
  // MAX текст из ссылки не принимает; у Telegram копия — запасной путь, если
  // приложение откроет чат без текста. Вызов идёт прямо в обработчике нажатия:
  // иначе браузер не даст доступ к буферу обмена.
  if ((kind === "max" || kind === "telegram") && withCode) void copyText(withCode).then(notify);
  else notify(false);
  return code;
}
