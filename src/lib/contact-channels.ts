export const contactChannels = ["Звонок", "WhatsApp", "Telegram", "MAX"] as const;
export type ContactChannel = typeof contactChannels[number];

export function contactChannel(url: URL): ContactChannel | undefined {
  if (url.protocol === "tel:") return "Звонок";
  if (url.protocol !== "https:") return;
  const host = url.hostname.toLowerCase();
  if (["wa.me","api.whatsapp.com","web.whatsapp.com"].includes(host)) return "WhatsApp";
  if (host === "t.me" || host === "telegram.me") return "Telegram";
  if (host === "max.ru") return "MAX";
}

/** Место кнопки связи. Попадает в параметр place цели Метрики и в журнал нажатий. */
export const CONTACT_PLACES = [
  "header", // шапка и мобильное меню
  "service", // блоки страницы: первый экран, после прайса и кейсов, контакты
  "sticky", // плавающая панель и шит «Расчёт по фото» до отправки
  "footer", // подвал
  "success", // экран после заявки (квиз, форма, расчёт по фото)
  "content", // ссылка внутри текста страницы
] as const;
export type ContactPlace = (typeof CONTACT_PLACES)[number];
