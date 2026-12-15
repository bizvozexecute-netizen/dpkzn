/**
 * Нормализация телефона к виду +7XXXXXXXXXX.
 * Используется приёмом заявок (/api/submit) и админ-API CRM — один формат
 * в базе, чтобы поиск по номеру и дедупликация не спотыкались о скобки.
 */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 11 && (digits.startsWith("7") || digits.startsWith("8"))) {
    return `+7${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith("9")) {
    return `+7${digits}`;
  }
  // Иностранные и нестандартные — как есть, с плюсом
  return raw.startsWith("+") ? `+${digits}` : digits ? `+${digits}` : "";
}

export const PHONE_HINT_LENGTH = "Проверьте номер: после +7 должно быть 10 цифр";
export const PHONE_HINT_CODE = "Проверьте номер: код после +7 начинается с 3, 4, 8 или 9";

export type RuPhoneResult = { ok: true; phone: string } | { ok: false; hint: string };

/**
 * Проверка номера формы заявки — одна для сервера и для браузера.
 *
 * Принимаем только номера РФ: после +7 ровно 10 цифр, первая — 3, 4, 8 или 9
 * (коды городов и операторов). +7 6… и +7 7… — Казахстан, остальных кодов в
 * плане нумерации РФ нет — так выглядят тестовые и мусорные номера вроде +7 686….
 * В номере допустимы только цифры, пробелы, скобки, дефисы и плюс в начале.
 */
export function parseRuPhone(raw: unknown): RuPhoneResult {
  if (typeof raw !== "string") return { ok: false, hint: PHONE_HINT_LENGTH };
  const value = raw.trim();
  if (!value || value.length > 32 || !/^\+?[\d\s()\-–.]+$/.test(value)) return { ok: false, hint: PHONE_HINT_LENGTH };
  let digits = value.replace(/\D/g, "");
  if (value.startsWith("+")) {
    // Явный код страны: только +7, и после него должно остаться ровно 10 цифр
    if (digits[0] !== "7") return { ok: false, hint: PHONE_HINT_LENGTH };
    digits = digits.slice(1);
  } else if (digits.length === 11 && (digits[0] === "7" || digits[0] === "8")) digits = digits.slice(1);
  if (digits.length !== 10) return { ok: false, hint: PHONE_HINT_LENGTH };
  if (!"3489".includes(digits[0])) return { ok: false, hint: PHONE_HINT_CODE };
  return { ok: true, phone: `+7${digits}` };
}
