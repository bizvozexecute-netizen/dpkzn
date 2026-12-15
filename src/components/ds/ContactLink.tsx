"use client";

import { createContext, useContext, type ComponentProps, type MouseEvent, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { buildDraft, contactHref, serviceKeyForPath, type ContactKind, type DraftAnswers } from "@/lib/contact-draft";
import { handleContactClick, type ContactPlace } from "@/lib/contact-track";

/**
 * Кнопка связи: звонок, WhatsApp, Telegram, MAX — одна на весь сайт.
 *
 * Сама собирает ссылку с готовым текстом по услуге страницы и ответам
 * человека (contact-draft.ts) и сама учитывает нажатие (contact-track.ts).
 * Ни в одном другом месте onClick с целью звонка или мессенджера быть не
 * должно — иначе нажатие посчитается дважды.
 *
 * Адреса каналов приходят из настроек сайта через ContactLinksProvider
 * (src/app/(site)/layout.tsx); явный href нужен только вне его.
 */
export interface ContactLinks {
  phoneRaw: string;
  whatsappUrl: string;
  telegramUrl: string;
  maxUrl: string;
}

const FALLBACK: ContactLinks = {
  phoneRaw: "79196449393",
  whatsappUrl: "https://wa.me/79196449393",
  telegramUrl: "https://t.me/+79196449393",
  maxUrl: "https://max.ru/u/f9LHodD0cOJb1nvCzhGOn7VrR1YECugldH9tgKkPSFiRv5Jon9WWQ07xkF4",
};

const ContactLinksContext = createContext<ContactLinks>(FALLBACK);

export function ContactLinksProvider({ links, children }: { links: ContactLinks; children: ReactNode }) {
  return <ContactLinksContext.Provider value={links}>{children}</ContactLinksContext.Provider>;
}

export interface ContactLinkOptions {
  kind: ContactKind;
  place: ContactPlace;
  /** Адрес канала; по умолчанию — из настроек сайта */
  href?: string;
  /** Ответы человека из квиза или формы — попадают в текст */
  answers?: DraftAnswers;
}

function baseHref(kind: ContactKind, links: ContactLinks, href?: string): string {
  if (href) return href;
  if (kind === "phone") return `tel:+${links.phoneRaw.replace(/\D/g, "")}`;
  return kind === "whatsapp" ? links.whatsappUrl : kind === "telegram" ? links.telegramUrl : links.maxUrl;
}

/** Атрибуты ссылки канала: href с текстом, учёт нажатия, пометки для тестов. */
export function useContactLink({ kind, place, href, answers }: ContactLinkOptions) {
  const links = useContext(ContactLinksContext);
  const pathname = usePathname() || "/";
  const service = serviceKeyForPath(pathname);
  const text = kind === "phone" ? "" : buildDraft(service, answers);
  return {
    href: contactHref(kind, baseHref(kind, links, href), text),
    "data-contact": kind,
    "data-contact-place": place,
    ...(kind === "phone" ? {} : { target: "_blank", rel: "noopener noreferrer", "data-contact-text": text }),
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      handleContactClick(event.currentTarget, { kind, place, page: pathname, service }, text);
    },
  };
}

type ContactLinkProps = ContactLinkOptions & Omit<ComponentProps<"a">, "href" | "onClick" | "target" | "rel">;

export default function ContactLink({ kind, place, href, answers, children, ...rest }: ContactLinkProps) {
  const contact = useContactLink({ kind, place, href, answers });
  return (
    <a {...rest} {...contact}>
      {children}
    </a>
  );
}

/** Атрибуты всех четырёх каналов для одного места — когда кнопки стоят рядом. */
export function useContacts(place: ContactPlace, answers?: DraftAnswers) {
  return {
    phone: useContactLink({ kind: "phone", place }),
    whatsapp: useContactLink({ kind: "whatsapp", place, answers }),
    telegram: useContactLink({ kind: "telegram", place, answers }),
    max: useContactLink({ kind: "max", place, answers }),
  };
}
