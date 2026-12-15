"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { captureAttribution } from "@/lib/attribution";
import { buildDraft, draftFromHref, serviceKeyForPath } from "@/lib/contact-draft";
import { CONTACT_NOTICE_EVENT, handleContactClick, kindOfHref, type ContactNotice } from "@/lib/contact-track";
import { recordVisit } from "@/lib/funnel-visit";
import { vkPageView } from "@/lib/analytics";

/**
 * Клиентская обвязка аналитики: запоминает рекламные метки и досылает просмотры
 * страниц при переходах внутри сайта.
 *
 * Зачем нужен отдельный компонент: App Router не создаёт новый хит при клиентской
 * навигации, поэтому аудитории ретаргетинга VK («был на /ppf») ловили бы только
 * прямые входы. Метрике это менее критично — там выручает accurateTrackBounce.
 *
 * Специально НЕ используется useSearchParams(): он переводит весь layout в
 * динамический рендер и снял бы статику со всех страниц сайта. Query-строку читаем
 * из window внутри эффекта — это безопасно.
 */
export default function ClientAnalytics() {
  const pathname = usePathname();
  const [notice, setNotice] = useState<ContactNotice | null>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    captureAttribution();
    recordVisit();

    // Первый pageView уже отправлен инлайн-скриптом — дублировать не нужно.
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    vkPageView(window.location.href);
  }, [pathname]);

  useEffect(() => {
    let touchedAt = 0;
    const touch = () => {
      const now = Date.now();
      if (now - touchedAt < 10000) return;
      touchedAt = now;
      recordVisit();
    };
    document.addEventListener("click", touch, { passive: true });
    document.addEventListener("keydown", touch);
    window.addEventListener("scroll", touch, { passive: true });
    return () => {
      document.removeEventListener("click", touch);
      document.removeEventListener("keydown", touch);
      window.removeEventListener("scroll", touch);
    };
  }, []);
  useEffect(() => {
    // Кнопки сайта учитывают нажатие сами (useContactLink, пометка data-contact).
    // Здесь — только ссылки из текстов: статьи и описания из админки.
    const contact = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.hasAttribute("data-contact")) return;
      const kind = kindOfHref(link.href);
      if (!kind) return;
      const service = serviceKeyForPath(location.pathname);
      handleContactClick(link, { kind, place: "content", page: location.pathname, service },
        kind === "phone" ? "" : draftFromHref(link.href) || buildDraft(service));
    };
    const notice = (event: Event) => setNotice((event as CustomEvent<ContactNotice>).detail);
    document.addEventListener("click", contact, true);
    window.addEventListener(CONTACT_NOTICE_EVENT, notice);
    return () => {
      document.removeEventListener("click", contact, true);
      window.removeEventListener(CONTACT_NOTICE_EVENT, notice);
    };
  }, []);
  if (!notice) return null;
  // MAX не принимает текст в ссылке, поэтому он копируется; у Telegram копия —
  // запас на случай, если чат откроется пустым. Не скопировалось — показываем
  // сам текст, чтобы его можно было выделить вручную.
  const needsPaste = notice.kind === "max" || notice.kind === "telegram";
  return (
    <aside role="status" data-contact-notice={notice.kind} className="fixed top-20 right-3 z-[80] max-w-72 rounded-lg border border-line bg-surface p-4 text-sm text-ink shadow-lg">
      {needsPaste && notice.copied && (
        <p className="mb-2 font-semibold">
          {notice.kind === "max" ? "Текст скопирован, вставьте в чат" : "Текст скопирован — если чат открылся пустым, вставьте его"}
        </p>
      )}
      {needsPaste && !notice.copied && notice.text && (
        <p className="mb-2">
          Скопируйте текст и вставьте в чат: <span className="select-all font-semibold">{notice.text}</span>
        </p>
      )}
      Код обращения <strong>{notice.code}</strong>. Сообщите его мастеру, чтобы он видел, с какой страницы вы обратились.
      <button type="button" className="mt-2 block min-h-11 underline" onClick={() => setNotice(null)}>Закрыть подсказку</button>
    </aside>
  );
}
