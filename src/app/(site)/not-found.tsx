import Link from "next/link";
import Button from "@/components/ds/Button";
import TrackedLink from "@/components/ui/TrackedLink";
import { MessageCircle, Phone } from "@/components/ds/icons";
import { PHONE, PHONE_RAW, WHATSAPP_URL } from "@/lib/constants";
import { getAllServices } from "@/lib/db/queries/services";
import { getSettings } from "@/lib/db/queries/settings";
import { KEY_SERVICE_SLUGS } from "@/lib/redesign/quiz-presets";

/**
 * 404: не тупик, а развилка — популярные услуги, разделы и быстрые каналы.
 * Заголовок и подпись прежние; ниже — индекс-список услуг в стиле DS.
 */
export default function NotFound() {
  const cfg = getSettings();
  const phone = cfg.phone || PHONE;
  const phoneRaw = cfg.phone_raw || PHONE_RAW;
  const whatsappUrl = cfg.whatsapp_url || WHATSAPP_URL;
  const all = getAllServices();
  const bySlug = new Map(all.map((s) => [s.slug, s]));
  const services = KEY_SERVICE_SLUGS.map((slug) => bySlug.get(slug))
    .filter((s) => s !== undefined)
    .slice(0, 5)
    .map((s) => ({ href: s.url, label: s.h1.replace(/ в Казани.*/, "").replace(/ — .*/, "") }));

  const sections = [
    { href: "/portfolio", label: "Портфолио" },
    { href: "/blog", label: "Блог" },
    { href: "/about", label: "О студии" },
    { href: "/contacts", label: "Контакты" },
  ];

  return (
    <section className="pb-16 pt-28 md:pb-24 md:pt-40">
      <div className="ds-container">
        <div className="grid gap-12 lg:grid-cols-[1fr_1fr] lg:gap-16">
          <div>
            <p className="ds-nums font-display text-display-2 text-accent">404</p>
            <h1 className="mt-4 font-display text-h2 text-ink">Страница не найдена</h1>
            <p className="mt-3 max-w-[44ch] text-body text-ink-secondary">
              Возможно, страница была перемещена или удалена. Перейдите на главную или выберите услугу из меню.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button variant="primary" href="/">
                На главную
              </Button>
              <Button variant="secondary" href="/portfolio">
                Портфолио
              </Button>
            </div>

            <p className="mt-10 text-overline uppercase text-ink-tertiary">Быстрая связь</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <TrackedLink
                goal="PHONE_CLICK"
                href={`tel:+${phoneRaw}`}
                className="ds-focus ds-nums inline-flex h-11 items-center gap-2 rounded-pill border border-line bg-surface px-5 text-body-sm font-semibold text-ink transition-colors duration-150 hover:border-line-strong"
              >
                <Phone size={18} className="text-phone" />
                {phone}
              </TrackedLink>
              <TrackedLink
                goal="WHATSAPP_CLICK"
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ds-focus inline-flex h-11 items-center gap-2 rounded-pill border border-line bg-surface px-5 text-body-sm font-semibold text-ink transition-colors duration-150 hover:border-line-strong"
              >
                <MessageCircle size={18} />
                WhatsApp
              </TrackedLink>
            </div>
          </div>

          <nav aria-label="Популярные разделы" className="min-w-0">
            <p className="text-overline uppercase text-ink-tertiary">
              <span className="text-accent">01 /</span> Популярные услуги
            </p>
            <ul className="mt-4 border-t border-line">
              {services.map((s, i) => (
                <li key={s.href} className="border-b border-line">
                  <Link
                    href={s.href}
                    className="ds-focus group flex min-h-14 items-center gap-4 py-3 text-ink transition-colors duration-150 hover:text-accent"
                  >
                    <span className="ds-nums text-caption text-ink-tertiary">{String(i + 1).padStart(2, "0")}</span>
                    <span className="flex-1 font-display text-h4">{s.label}</span>
                    <span aria-hidden="true" className="transition-transform duration-150 group-hover:translate-x-1">→</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-8 text-overline uppercase text-ink-tertiary">
              <span className="text-accent">02 /</span> Разделы
            </p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {sections.map((s) => (
                <li key={s.href}>
                  <Link
                    href={s.href}
                    className="ds-focus inline-flex min-h-11 items-center rounded-pill border border-line px-4 text-body-sm text-ink transition-colors duration-150 hover:border-accent"
                  >
                    {s.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </section>
  );
}
