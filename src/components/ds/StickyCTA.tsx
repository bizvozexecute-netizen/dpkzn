"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, Phone, Plus, Send } from "./icons";
import { PHONE, PHONE_RAW } from "@/lib/constants";
import dynamic from "next/dynamic";
import type { CarClass } from "@/lib/types";
import { reachGoal, goals } from "@/lib/analytics";
import { ANATOMY_SHEET_EVENT, LEAD_FOCUS_EVENT, QUIZ_CONTACT_EVENT } from "@/lib/redesign/events";
import { cn } from "@/lib/utils";

const PAGE_CONTROLS = "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button]";
const PhotoEstimateSheet = dynamic(() => import("./PhotoEstimateSheet"));

/**
 * Единственный плавающий элемент сайта (ДС §4.10). Один инстанс на страницу.
 *
 * Прячется в трёх случаях: открыт шаг контакта в квизе (иначе два одинаковых CTA
 * в одном экране), поднята клавиатура на мобильном (панель перекрывает поле ввода)
 * и когда в кадре футер — там уже есть телефон и мессенджеры.
 *
 * Квиз сообщает о шаге контакта событием ds:quiz-contact — так связь остаётся
 * односторонней и не тянет за собой общий контекст ради одного булева флага.
 *
 * Кнопка «Расчёт по фото» открывает одноимённый шит (PhotoEstimateSheet), а
 * не скроллит к квизу: квиз фото не просит, и обещание кнопки в нём не
 * выполнялось (владелец 04.09).
 */

interface StickyCTAProps {
  /** Номер для tel: — третий быстрый канал на мобильной панели */
  phoneRaw?: string;
  whatsappUrl: string;
  telegramUrl: string;
  maxUrl: string;
  /** Классы авто для подбора модели в шите «Расчёт по фото» */
  carClasses?: CarClass[];
  /** Селектор футера, при появлении которого панель прячется */
  footerSelector?: string;
}

export default function StickyCTA({
  whatsappUrl,
  telegramUrl,
  maxUrl,
  carClasses = [],
  footerSelector = "footer",
  phoneRaw,
}: StickyCTAProps) {
  const [visible, setVisible] = useState(false);
  const [alarmHeroVisible, setAlarmHeroVisible] = useState(true);
  const [nearFooter, setNearFooter] = useState(false);
  const [nearAnatomy, setNearAnatomy] = useState(false);
  /** На экране блок InlineCTA со своей кнопкой — мобильная панель его не перекрывает */
  const [inlineCtaVisible, setInlineCtaVisible] = useState(false);
  const [onContactStep, setOnContactStep] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  /** В одной из форм захвата фокус — второй призыв рядом не нужен */
  const [leadFocus, setLeadFocus] = useState(false);
  const [photoVisited, setPhotoVisited] = useState(false);
  const mobilePanel = useRef<HTMLDivElement>(null);
  const [coversControl, setCoversControl] = useState(false);
  const openPhoto = useCallback(() => { setPhotoVisited(true); setPhotoOpen(true); }, []);
  const onPhotoCta = useCallback(() => { reachGoal(goals.STICKY_PHOTO_CLICK); openPhoto(); }, [openPhoto]);
  const closePhoto = useCallback(() => setPhotoOpen(false), []);

  useEffect(() => {
    const open = openPhoto;
    window.addEventListener("ds:photo-estimate", open);
    return () => window.removeEventListener("ds:photo-estimate", open);
  }, [openPhoto]);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        // Десктоп — после 1.5 вьюпорта, мобайл — после первого экрана (ДС §4.10)
        const threshold = window.innerWidth >= 1024 ? window.innerHeight * 1.5 : window.innerHeight * 0.9;
        setVisible(window.scrollY > threshold);
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    const footer = document.querySelector(footerSelector);
    if (!footer) return;
    const io = new IntersectionObserver(([entry]) => setNearFooter(entry.isIntersecting), {
      rootMargin: "0px 0px 100px 0px",
    });
    io.observe(footer);
    return () => io.disconnect();
  }, [footerSelector]);

  // Широкий десктоп: смета «Анатомии» живёт в правой колонке, ровно там, где
  // висит капсула, — пока блок на экране, капсула уступает (в блоке своя
  // кнопка расчёта). До 1280 колонки нет, и прятать нечего.
  useEffect(() => {
    if (!window.matchMedia("(min-width: 1280px)").matches) return;
    const anatomy = document.querySelector("#anatomy");
    if (!anatomy) return;
    const io = new IntersectionObserver(([entry]) => setNearAnatomy(entry.isIntersecting), {
      rootMargin: "-80px 0px 0px 0px",
    });
    io.observe(anatomy);
    return () => io.disconnect();
  }, []);

  // Пока в кадре InlineCTA (после прайса и кейсов), нижняя панель и десктопная
  // капсула уходят — иначе ложатся поверх его кнопки (/polirovka, 375 и 1440 px)
  const pathnameForInline = usePathname();
  useEffect(() => {
    const panel = mobilePanel.current;
    if (!panel) return;
    let observer: IntersectionObserver | undefined;
    const controls = new Set<Element>();
    const overlapping = new Set<Element>();
    const syncControls = () => {
      if (!observer) return;
      for (const control of controls) {
        if (control.isConnected) continue;
        observer.unobserve(control);
        controls.delete(control);
        overlapping.delete(control);
      }
      for (const root of document.querySelectorAll("main, footer")) {
        for (const control of root.querySelectorAll(PAGE_CONTROLS)) {
          if (controls.has(control) || panel.contains(control)) continue;
          controls.add(control);
          observer.observe(control);
        }
      }
      setCoversControl(overlapping.size > 0);
    };
    const resize = () => {
      observer?.disconnect();
      observer = undefined;
      controls.clear();
      overlapping.clear();
      if (window.matchMedia("(min-width: 1024px)").matches) {
        setCoversControl(false);
        return;
      }
      // Наблюдаем полосу панели, даже когда сама панель скрыта.
      const height = Math.min(window.innerHeight, Math.max(64, panel.offsetHeight));
      observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) overlapping.add(entry.target);
          else overlapping.delete(entry.target);
        }
        setCoversControl(overlapping.size > 0);
      }, { rootMargin: `-${window.innerHeight - height}px 0px 0px 0px` });
      syncControls();
    };
    resize();
    const mutations = new MutationObserver(syncControls);
    for (const root of document.querySelectorAll("main, footer")) {
      mutations.observe(root, { childList: true, subtree: true });
    }
    window.addEventListener("resize", resize);
    return () => {
      observer?.disconnect();
      mutations.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [pathnameForInline]);

  useEffect(() => {
    const blocks = document.querySelectorAll("[data-inline-cta]");
    if (!blocks.length) return;
    const onScreen = new Set<Element>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) onScreen.add(e.target);
        else onScreen.delete(e.target);
      }
      setInlineCtaVisible(onScreen.size > 0);
    });
    blocks.forEach((b) => io.observe(b));
    return () => io.disconnect();
  }, [pathnameForInline]);

  useEffect(() => {
    const onQuizStep = (e: Event) => setOnContactStep(Boolean((e as CustomEvent<{ active: boolean }>).detail?.active));
    window.addEventListener(QUIZ_CONTACT_EVENT, onQuizStep);
    return () => window.removeEventListener(QUIZ_CONTACT_EVENT, onQuizStep);
  }, []);

  // Фокус в форме захвата. На телефоне капсулу и так прячет поднятая клавиатура,
  // а на десктопе она висит в том же правом нижнем углу, где полосы с формой
  useEffect(() => {
    const onFocus = (e: Event) => setLeadFocus(Boolean((e as CustomEvent<{ active: boolean }>).detail?.active));
    window.addEventListener(LEAD_FOCUS_EVENT, onFocus);
    return () => window.removeEventListener(LEAD_FOCUS_EVENT, onFocus);
  }, []);

  // Открыт шит зоны «Анатомии» — мобильная панель уступает ему низ экрана
  useEffect(() => {
    const onSheet = (e: Event) => setSheetOpen(Boolean((e as CustomEvent<{ open: boolean }>).detail?.open));
    window.addEventListener(ANATOMY_SHEET_EVENT, onSheet);
    return () => window.removeEventListener(ANATOMY_SHEET_EVENT, onSheet);
  }, []);

  // Поднятая клавиатура ужимает visualViewport, окно при этом не меняется.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => setKeyboardOpen(vv.height < window.innerHeight * 0.75);
    vv.addEventListener("resize", onResize);
    return () => vv.removeEventListener("resize", onResize);
  }, []);

  // Пока открыт шит «Расчёт по фото», панель уходит: под модальным окном
  // ей делать нечего, а на телефоне она бы легла поверх формы
  // Посадочные сигнализаций (сезонный трафик Директа): на телефоне WhatsApp,
  // Telegram и звонок держим на любом экране — с первого экрана, у футера и при
  // фокусе в форме. Уступаем только поднятой клавиатуре и открытому шиту.
  const pathname = usePathname();
  const pinnedMobile = pathname === "/ustanovka-signalizacii" || pathname.startsWith("/ustanovka-signalizacii/");
  useEffect(() => {
    if (!pinnedMobile) return;
    const hero = document.querySelector("[data-alarm-hero]");
    if (!hero) return;
    const observer = new IntersectionObserver(([entry]) => setAlarmHeroVisible(entry.isIntersecting));
    observer.observe(hero);
    return () => observer.disconnect();
  }, [pinnedMobile, pathname]);
  const shown =
    visible && !nearFooter && !nearAnatomy && !onContactStep && !keyboardOpen && !photoOpen && !leadFocus;
  // Номер — из настроек сайта (phoneRaw), без него — общий номер студии
  const telRaw = (phoneRaw ?? PHONE_RAW).replace(/\D/g, "");
  const callLabel = telRaw === PHONE_RAW ? `Позвонить ${PHONE}` : "Позвонить";
  const shownMobile =
    (pinnedMobile ? !alarmHeroVisible && !keyboardOpen && !photoOpen && !sheetOpen : shown && !sheetOpen) &&
    !inlineCtaVisible && !coversControl;



  return (
    <>
    {photoVisited && <PhotoEstimateSheet
      open={photoOpen}
      onClose={closePhoto}
      whatsappUrl={whatsappUrl}
      telegramUrl={telegramUrl}
      maxUrl={maxUrl}
      carClasses={carClasses}
    />}
    {/* Закреплённая панель не должна закрывать низ футера */}
    {pinnedMobile && <div aria-hidden="true" className="h-16 lg:hidden" />}
    <div
      data-sticky-cta={pinnedMobile ? "pinned" : undefined}
      className={cn(
        "pointer-events-none fixed z-70 transition-[opacity,transform] duration-250 ease-out",
        "inset-x-0 bottom-0 lg:inset-x-auto lg:bottom-6 lg:right-6",
        shown ? "translate-y-0 opacity-100" : pinnedMobile ? "lg:hidden" : "hidden",
      )}
      inert={!shown && !pinnedMobile}
    >
      {/* Мобайл: нижняя панель 64px; уступает низ экрана шиту «Анатомии» */}
      <div
        ref={mobilePanel}
        inert={!shownMobile}
        className={cn(
          "flex h-16 items-center gap-2 pb-[env(safe-area-inset-bottom)] box-content border-t border-line bg-[rgba(10,10,12,0.8)] px-4 shadow-sticky backdrop-blur-[16px] transition-[opacity,transform] duration-250 lg:hidden",
          shownMobile ? "pointer-events-auto" : "invisible translate-y-4 opacity-0",
        )}
      >
        {pinnedMobile ? (
          // Посадочные сигнализаций: одна форма на странице — ведём к ней,
          // а не открываем второй (шит «Расчёт по фото»)
          <a
            href={pathname === "/ustanovka-signalizacii" ? "#quiz" : "#alarm-form"}
            className="ds-btn-primary ds-focus flex h-12 min-w-0 flex-1 items-center justify-center whitespace-nowrap rounded-pill bg-accent px-3 text-body-sm sm:px-5 font-semibold text-bg transition-colors duration-250 active:bg-accent-pressed"
          >
            Узнать цену
          </a>
        ) : (
          <button
            type="button"
            onClick={onPhotoCta}
            className="ds-btn-primary ds-focus h-12 min-w-0 flex-1 whitespace-nowrap rounded-pill bg-accent px-3 text-body-sm sm:px-5 font-semibold text-bg transition-colors duration-250 active:bg-accent-pressed"
          >
            Расчёт по фото
          </button>
        )}
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="WhatsApp"
          className="ds-focus flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-pill border border-line bg-surface"
          onClick={() => reachGoal(goals.WHATSAPP_CLICK)}
        >
          <MessageCircle size={20} className="text-whatsapp" />
        </a>
        <a
          href={telegramUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Telegram"
          className="ds-focus flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-pill border border-line bg-surface"
          onClick={() => reachGoal(goals.TELEGRAM_CLICK)}
        >
          <Send size={20} className="text-telegram" />
        </a>
        <a
          href={`tel:+${telRaw}`}
          aria-label={callLabel}
          className="ds-focus flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-pill border border-line bg-surface"
          onClick={() => reachGoal(goals.PHONE_CLICK, { place: "sticky" })}
        >
          <Phone size={20} className="text-ink" />
        </a>
      </div>

      {/* Десктоп: капсула справа внизу; уходит, пока в кадре InlineCTA —
          иначе ложится поверх его кнопки (/polirovka, 1440 px) */}
      <div
        inert={inlineCtaVisible}
        className={cn(
          "hidden items-center gap-3 rounded-pill border border-line bg-elevated p-2 pl-6 shadow-card transition-[opacity,transform] duration-250 lg:flex",
          inlineCtaVisible ? "translate-y-4 opacity-0" : "pointer-events-auto",
        )}
      >
        <button
          type="button"
          onClick={onPhotoCta}
          className="ds-btn-primary ds-focus h-12 rounded-pill bg-accent px-6 text-body-sm font-semibold text-bg transition-colors duration-250 hover:bg-accent-hover hover:shadow-glow-accent active:bg-accent-pressed"
        >
          Расчёт по фото
        </button>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="WhatsApp"
          className="ds-focus flex h-12 w-12 items-center justify-center rounded-pill border border-line bg-surface transition-colors duration-150 hover:border-line-strong"
          onClick={() => reachGoal(goals.WHATSAPP_CLICK)}
        >
          <MessageCircle size={20} className="text-whatsapp" />
        </a>
        <a
          href={telegramUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Telegram"
          className="ds-focus flex h-12 w-12 items-center justify-center rounded-pill border border-line bg-surface transition-colors duration-150 hover:border-line-strong"
          onClick={() => reachGoal(goals.TELEGRAM_CLICK)}
        >
          <Send size={20} className="text-telegram" />
        </a>
        <a
          href={`tel:+${telRaw}`}
          aria-label={callLabel}
          className="ds-focus flex h-12 w-12 items-center justify-center rounded-pill border border-line bg-surface transition-colors duration-150 hover:border-line-strong"
          onClick={() => reachGoal(goals.PHONE_CLICK, { place: "sticky" })}
        >
          <Phone size={20} className="text-ink" />
        </a>
        {expanded ? (
          <a
            href={maxUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Max"
              className="ds-focus flex h-12 w-12 items-center justify-center rounded-pill border border-line bg-surface transition-colors duration-150 hover:border-line-strong"
            onClick={() => reachGoal(goals.MAX_CLICK)}
          >
            <MessageCircle size={20} className="text-max" />
          </a>
        ) : (
          <button
            type="button"
            aria-label="Другие мессенджеры"
              onClick={() => setExpanded(true)}
            className="ds-focus flex h-12 w-12 items-center justify-center rounded-pill border border-line bg-surface text-ink-secondary transition-colors duration-150 hover:border-line-strong hover:text-ink"
          >
            <Plus size={20} />
          </button>
        )}
      </div>
    </div>
    </>
  );
}
