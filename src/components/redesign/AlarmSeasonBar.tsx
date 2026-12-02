import { ALARM_HUB_URL, getAlarmLanding } from "@/lib/db/queries/alarm";
import SeasonAlarmLink from "./SeasonAlarmLink";

/**
 * Сезонный акцент «сигнализации» на главной — ведёт на хаб и отправляет цель
 * Метрики season_alarm_click. Тексты — из посадочной автозапуска (overline +
 * teaser в alarm_landings); выключили её в админке — блок пропадает.
 * Цены и гарантии подтверждены владельцем 17.11.2026.
 */
export function getAlarmSeason(): { label: string; text: string; href: string } | null {
  const l = getAlarmLanding("avtozapusk");
  if (!l) return null;
  return { label: l.overline || l.navLabel, text: l.teaser || l.h1, href: ALARM_HUB_URL };
}

export default function AlarmSeasonBar() {
  const s = getAlarmSeason();
  if (!s) return null;
  return (
    <section className="ds-container home-sec" aria-labelledby="season-alarm" data-gate-new="сезон сигнализаций: блок на главной ведёт на хаб">
      <div className="home-season home-frame">
        <div className="min-w-0">
          <p className="home-mono">
            <span className="home-brass">Сезон /</span> {s.label}
          </p>
          <h2 id="season-alarm" className="home-season__title">
            Автозапуск и сигнализация к холодам
          </h2>
          <p className="mb-3 text-body-sm text-ink-secondary">{s.text}</p>
          <ul className="home-season__prices">
            <li>
              Установка <b>от 15 000 ₽</b>
            </li>
            <li>
              Гарантия на работу <b>2 года</b>
            </li>
            <li>Сохраняем дилерскую гарантию StarLine и Pandora</li>
          </ul>
        </div>
        <SeasonAlarmLink href={s.href} />
      </div>
    </section>
  );
}
