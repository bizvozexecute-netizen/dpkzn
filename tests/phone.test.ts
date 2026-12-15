// Проверка номера телефона формы заявки (сервер и браузер — одна функция).
import assert from "node:assert/strict";
import test from "node:test";
import { parseRuPhone, PHONE_HINT_CODE, PHONE_HINT_LENGTH } from "../src/lib/phone";

const valid: [string, string][] = [
  ["+7 (919) 644-93-93", "+79196449393"], // 9xx — мобильный
  ["8 919 644 93 93", "+79196449393"],
  ["9196449393", "+79196449393"],
  ["+7 (843) 200-00-00", "+78432000000"], // 8xx — Казань
  ["+7 495 123-45-67", "+74951234567"], // 4xx — Москва
  ["+7 (343) 123-45-67", "+73431234567"], // 3xx — Екатеринбург
  ["+7 800 555 35 35", "+78005553535"],
];
const invalid: [string, string][] = [
  ["+7 (686) 123-45-67", PHONE_HINT_CODE], // вид номеров 10.12
  ["+7 (700) 123-45-67", PHONE_HINT_CODE], // Казахстан
  ["+7 (123) 456-78-90", PHONE_HINT_CODE],
  ["+7 (512) 345-67-89", PHONE_HINT_CODE],
  ["+7 (000) 000-00-00", PHONE_HINT_CODE],
  ["+7 919 644-93-9", PHONE_HINT_LENGTH], // 9 цифр
  ["+7 919 644-93-933", PHONE_HINT_LENGTH], // 11 цифр
  ["+1 202 555 0100 22", PHONE_HINT_LENGTH],
  ["+7 919 abc-93-93", PHONE_HINT_LENGTH], // буквы
  ["позвоните мне", PHONE_HINT_LENGTH],
  ["", PHONE_HINT_LENGTH],
];

test("допустимые номера РФ: коды 3xx, 4xx, 8xx, 9xx", () => {
  for (const [raw, expected] of valid) {
    const r = parseRuPhone(raw);
    assert.deepEqual(r, { ok: true, phone: expected }, raw);
    console.log(`принят   ${raw.padEnd(22)} → ${expected}`);
  }
});

test("недопустимые номера получают подсказку «Проверьте номер»", () => {
  for (const [raw, hint] of invalid) {
    const r = parseRuPhone(raw);
    assert.deepEqual(r, { ok: false, hint }, raw);
    assert.match(hint, /^Проверьте номер/);
    console.log(`отклонён ${JSON.stringify(raw).padEnd(22)} → ${hint}`);
  }
  assert.equal(parseRuPhone(undefined).ok, false);
  assert.equal(parseRuPhone(79196449393).ok, false);
});
