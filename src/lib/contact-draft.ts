/**
 * Готовый текст сообщения для кнопок WhatsApp / Telegram / MAX.
 *
 * Владелец 15.12.2026: «чтобы человеку оставалось по услуге только нажать на
 * кнопку отправки». Текст собирается из страницы (услуга) и ответов человека
 * в квизе или форме. Правила:
 *  - коротко; ни телефона, ни имени, ни e-mail — их в текст не кладём вовсе;
 *  - без цен и обещаний: только название услуги и то, что человек выбрал сам;
 *  - на общих страницах (главная, контакты, блог, портфолио) — общий текст.
 *
 * Модуль чистый (без DOM и без React): им пользуются и кнопки, и тесты.
 */

/** Как услуга называется в сообщении: «Интересует <фраза>». Ключ — путь страницы без ведущего «/». */
export const SERVICE_PHRASES: Record<string, string> = {
  ppf: "оклейка антигравийной плёнкой (PPF)",
  broneplenka: "бронирование кузова бронеплёнкой",
  polirovka: "полировка кузова",
  himchistka: "химчистка салона",
  shumoizolyaciya: "шумоизоляция автомобиля",
  antihrom: "антихром",
  tonirovka: "тонировка автомобиля",
  "ustanovka-linz": "установка Bi-LED линз",
  "regulirovka-far": "ремонт и регулировка фар",
  "polirovka-stekol": "полировка стёкол",
  "polirovka-far": "полировка фар",
  antidozhd: "антидождь",
  "remont-vmyatin": "ремонт вмятин без покраски",
  "zashchitnye-pokrytiya": "защитное покрытие кузова",
  "ustanovka-signalizacii": "установка автосигнализации",
  "oklejka-avto": "оклейка авто плёнкой",
  "detayling-kuzova": "детейлинг кузова",
  "vyezdnoj-detayling": "выездной детейлинг",
  antikor: "антикор автомобиля",
  "ustanovka-signalizacii/avtozapusk": "установка автосигнализации с автозапуском",
  "ustanovka-signalizacii/vybor-signalizacii": "подбор и установка автосигнализации",
  "ustanovka-signalizacii/starline": "установка сигнализации StarLine",
  "ustanovka-signalizacii/pandora": "установка сигнализации Pandora",
};

/** Услуга «не определена» — общие страницы. Уходит параметром service в событие. */
export const GENERAL_SERVICE = "general";

export const GENERAL_DRAFT = "Здравствуйте! Хочу узнать стоимость работ и записаться. Подскажите, пожалуйста.";

const QUESTION = "Сколько стоит и когда можно записаться?";

export interface DraftAnswers {
  /** Марка и модель (из справочника) или класс автомобиля */
  car?: string | null;
  /** Что выбрано в квизе или форме: зоны, пакеты, услуги */
  options?: (string | null | undefined)[];
  /** Срочность из квиза */
  urgency?: string | null;
}

/** Ключ услуги по адресу страницы; общие страницы — "general". */
export function serviceKeyForPath(pathname: string | null | undefined): string {
  const key = (pathname || "/").split(/[?#]/)[0].replace(/^\/+|\/+$/g, "");
  return key in SERVICE_PHRASES ? key : GENERAL_SERVICE;
}

/**
 * Чистка ответа перед вставкой в текст. Ответы приходят из справочников сайта,
 * но текст уходит в чужой мессенджер от имени человека — страхуемся: вырезаем
 * цены («от 15 000 ₽»), всё похожее на телефон и e-mail, переводы строк.
 */
export function cleanAnswer(value: string | null | undefined, max = 60): string {
  if (!value) return "";
  const text = String(value)
    .replace(/\S+@\S+/g, "")
    .replace(/(?:от\s*)?\d[\d\s.,]*\s*(?:₽|руб\.?|рублей|тыс\.?|т\.\s?р\.?|р\.)/gi, "")
    .replace(/\+?\d[\d\s()\-]{8,}\d/g, "")
    .replace(/₽/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/^[\s,.;:—–-]+|[\s,;:—–-]+$/g, "")
    .trim();
  if (!text) return "";
  // Подписи вариантов в базе бывают заглавными («ЗАДНЯЯ ЧАСТЬ») — в сообщении это крик
  if (text.length > 3 && text === text.toUpperCase() && /[А-ЯЁ]{4}/.test(text)) return cleanAnswer(text.toLowerCase(), max);
  return text.length > max ? text.slice(0, max - 1).trimEnd() + "…" : text;
}

/** Текст черновика: услуга страницы + ответы человека. Без услуги и ответов — общий текст. */
export function buildDraft(serviceKey: string, answers: DraftAnswers = {}): string {
  const phrase = SERVICE_PHRASES[serviceKey];
  const options = (answers.options ?? []).map((o) => cleanAnswer(o)).filter(Boolean).slice(0, 6);
  const car = cleanAnswer(answers.car, 50);
  const urgency = cleanAnswer(answers.urgency, 30);
  if (!phrase && !options.length && !car) return GENERAL_DRAFT;

  const optionsText = options.join(", ").toLowerCase() === phrase?.toLowerCase() ? "" : options.join(", ");
  let subject: string;
  // «…плёнкой (PPF) (капот)» — две скобки подряд; после скобки варианты идут через тире
  if (phrase) subject = `Интересует ${phrase}${optionsText ? (phrase.endsWith(")") ? ` — ${optionsText}` : ` (${optionsText})`) : ""}`;
  else if (optionsText) subject = `Интересует: ${optionsText}`;
  else subject = "Хочу узнать стоимость работ";
  const tail = [car, urgency ? `срок: ${urgency.toLowerCase()}` : ""].filter(Boolean).join(", ");
  return `Здравствуйте! ${subject}${tail ? `, ${tail}` : ""}. ${QUESTION}`;
}

export type ContactKind = "phone" | "whatsapp" | "telegram" | "max";

/**
 * Ссылка канала с текстом.
 *  - WhatsApp: https://wa.me/<номер>?text=<текст> — официальный click-to-chat.
 *  - Telegram: t.me/+<номер>?text=<текст> и t.me/<username>?text=<текст> —
 *    параметр text описан в core.telegram.org/api/links (Phone number links,
 *    Public username links). Запасной путь — копирование текста при нажатии.
 *  - MAX: в ссылке профиля max.ru/u/<…> параметра текста нет — ссылка не
 *    меняется, текст копируется в буфер обмена при нажатии (contact-track.ts).
 */
export function contactHref(kind: ContactKind, base: string, text: string): string {
  if (kind !== "whatsapp" && kind !== "telegram") return base;
  try {
    const url = new URL(base);
    url.searchParams.set("text", text);
    // URLSearchParams кодирует пробел как «+»: wa.me и t.me понимают оба вида,
    // но %20 однозначнее для старых клиентов Telegram
    return url.href.replace(/\+(?=[^?]*$)/g, "%20");
  } catch {
    return base;
  }
}

/** Текст из ссылки канала (для тестов и подсказки). */
export function draftFromHref(href: string): string {
  try {
    return new URL(href).searchParams.get("text") ?? "";
  } catch {
    return "";
  }
}
