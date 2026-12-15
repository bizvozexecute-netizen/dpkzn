import { readSubmission, savePhotos, removePhotos, photoJpegs, type LeadPhoto } from "@/lib/lead-photos";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { appendFileSync, mkdirSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { sendTelegramMessage, sendTelegramPhotos } from "@/lib/telegram";
import { leads } from "@/lib/db/leads-schema";
import { eq } from "drizzle-orm";
import { normalizePhone, parseRuPhone } from "@/lib/phone";
import { PHONE } from "@/lib/constants";

import { visitSchema } from "@/lib/visit-schema";
import { LEAD_FIELD_LIMITS as L } from "@/lib/lead-limits";

/**
 * Приём заявок с сайта (/api/submit). Обработчик собирается функцией
 * createSubmitHandler: отправка в Telegram и часы передаются снаружи, поэтому
 * тесты (tests/lead-intake.test.ts) гоняют этот же код на тестовой базе и без
 * единого настоящего сообщения.
 *
 * Защита от мусора (DPK-36, после потока заявок 10.12.2026):
 *  1. Номер — только РФ: +7 и 10 цифр, первая 3, 4, 8 или 9 (parseRuPhone).
 *     Иначе отказ 400 с подсказкой «Проверьте номер…».
 *  2. Длины полей и вид источника (source) ограничены; отказ 400 с подсказкой.
 *  3. Скрытое поле website: заполнил — бот. Отвечаем «успех», чтобы не подбирал обход.
 *  4. Запрос не от формы сайта (нет page и timestamp, которые форма шлёт всегда,
 *     или браузер пометил его как отправленный с чужого сайта) — подозрительный.
 *  5. Частота: с одного адреса, на один номер и всего по сайту за 10 минут.
 *
 * Подозрительная заявка НЕ пропадает: сохраняется в leads со статусом
 * suspicious и причиной (колонка suspicious), но в Telegram и CRM не уходит.
 *
 * Сводное сообщение (DPK-39): заявка с ВЕРНЫМ номером, отложенная по причинам
 * not_from_form, rate_ip, rate_phone или flood, может оказаться живым клиентом.
 * Чтобы она не пропала незаметно, в Telegram уходит одно сообщение «N заявок на
 * проверке, откройте админку» — без имени, номера и прочих данных, не чаще раза
 * в 10 минут (DIGEST_WINDOW_MS), даже при потоке.
 * Живой человек при отказе всегда получает подсказку, что делать.
 */

const short = (max: number) => z.string().max(max);
/** Источник — место формы на сайте: "quiz:ppf", "hero:home", "alarm:starline", "page-bottom" */
const SOURCE = /^[a-z][a-z0-9:_-]{1,59}$/;
const CHANNELS = ["WhatsApp", "Telegram", "Max", "MAX", "Звонок"];

const submitSchema = z.object({
  phone: z.string().min(1).max(L.phone),
  visit: visitSchema.optional().catch(undefined),
  name: short(L.name).optional(),
  carClass: short(L.carClass).optional(),
  carBrand: short(L.carBrand).optional(),
  service: short(L.service).optional(),
  services: z.array(short(160)).max(40).optional(),
  urgency: short(60).optional(),
  // Канал ответа из квиза (WhatsApp/Telegram/Max/Звонок). Без явного поля Zod
  // вырезал бы его молча, и мастер не знал бы, куда писать клиенту.
  channel: z.string().refine((v) => CHANNELS.includes(v)).optional(),
  source: z.string().regex(SOURCE).optional(),
  /** Поле-ловушка LeadForm: невидимо человеку, бот его заполняет */
  website: short(200).optional(),
  /** Время от появления формы до отправки — шлётся, только если меньше порога */
  elapsedMs: z.number().min(0).max(86400000).optional(),
  page: short(400).regex(/^\/[^\s]*$/).optional().or(z.literal("")),
  timestamp: short(40).optional(),
  utm: z
    .object({
      utm_source: short(300).optional(),
      utm_medium: short(300).optional(),
      utm_campaign: short(300).optional(),
      utm_content: short(300).optional(),
      utm_term: short(300).optional(),
      // Идентификаторы клика: yclid — Директ, vk_aid/rb_clickid — VK Ads.
      yclid: short(300).optional(),
      vk_aid: short(300).optional(),
      rb_clickid: short(300).optional(),
    })
    .optional(),
  // Первое касание — считается на клиенте в src/lib/attribution.ts.
  // Zod вырезает незнакомые поля, поэтому без этого блока данные не дойдут и до CRM.
  attribution: z
    .object({
      first_utm_source: short(300).optional(),
      first_utm_medium: short(300).optional(),
      first_utm_campaign: short(300).optional(),
      first_utm_content: short(300).optional(),
      first_referrer: short(1000).optional(),
      first_landing: short(1000).optional(),
      first_ts: short(40).optional(),
      touch_source: short(20).optional(),
    })
    .optional(),
});

type SubmitBody = z.infer<typeof submitSchema>;

const FIELD_HINTS: Record<string, string> = {
  phone: "Проверьте номер: после +7 должно быть 10 цифр",
  source: "Форма устарела: обновите страницу и отправьте заявку ещё раз",
  channel: "Выберите способ связи из списка и отправьте ещё раз",
};
const callUs = `позвоните ${PHONE} или напишите в мессенджер`;

/**
 * Строка о первом касании — показываем, только если оно отличается от текущего.
 * Нужна для Авито: переход из профиля часто идёт без меток, но реферер выдаёт площадку.
 */
function firstTouchLine(body: SubmitBody): string {
  const a = body.attribution;
  if (!a) return "";
  const source = a.first_utm_source || (a.first_referrer ? hostOf(a.first_referrer) : "");
  if (!source) return "";
  if (a.touch_source === "url" && source === body.utm?.utm_source) return "";
  return `🌐 Первый визит: ${source}${a.first_landing ? ` → ${a.first_landing}` : ""}`;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function appendJournal(line: string): boolean {
  try {
    const dir = process.env.LEADS_DATA_DIR || path.join(process.cwd(), "data");
    mkdirSync(dir, { recursive: true });
    appendFileSync(path.join(dir, "leads.jsonl"), line + "\n");
    return true;
  } catch (e) {
    console.error("Lead journal error:", e);
    return false;
  }
}

export type SuspiciousReason = "honeypot" | "not_from_form" | "invalid_phone" | "invalid_fields" | "rate_ip" | "rate_phone" | "flood";

export interface IntakeLimits {
  /** Окно подсчёта, мс */
  windowMs: number;
  /** Заявок с одного адреса за окно */
  perIp: number;
  /** Заявок на один номер за окно */
  perPhone: number;
  /** Принятых заявок по всему сайту за окно: больше — это поток, а не клиенты */
  global: number;
  /** Подозрительных записей в час: больше не сохраняем, чтобы поток не раздул базу */
  suspiciousPerHour: number;
}

export const DEFAULT_LIMITS: IntakeLimits = { windowMs: 10 * 60 * 1000, perIp: 5, perPhone: 3, global: 20, suspiciousPerHour: 500 };

/** Причины, по которым могла быть отложена заявка живого человека с верным номером */
const DIGEST_REASONS: readonly SuspiciousReason[] = ["not_from_form", "rate_ip", "rate_phone", "flood"];
/** Сводное сообщение об отложенных заявках — не чаще раза за это время */
export const DIGEST_WINDOW_MS = 10 * 60 * 1000;

const plural = (n: number, one: string, few: string, many: string) => {
  const d = n % 10, h = n % 100;
  return d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
};

/** Текст сводного сообщения: только число. Личных данных в нём нет и быть не должно. */
export function digestText(n: number): string {
  return [
    `⚠️ ${n} ${plural(n, "заявка", "заявки", "заявок")} на проверке, откройте админку: https://dpkzn.ru/admin/leads`,
    "Номера верные, но защита от мусора отложила эти заявки — в Telegram они не отправлены. Вкладка «Подозрительная».",
  ].join("\n");
}

export interface IntakeDeps {
  sendTelegramMessage: typeof sendTelegramMessage;
  sendTelegramPhotos: typeof sendTelegramPhotos;
  now: () => number;
  limits: IntakeLimits;
  /** Отложенный вызов для сводного сообщения; в тестах подменяется вместе с часами */
  schedule: (run: () => void, delayMs: number) => void;
}

const text = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;

export function createSubmitHandler(overrides: Partial<IntakeDeps> = {}) {
  const deps: IntakeDeps = {
    sendTelegramMessage, sendTelegramPhotos, now: Date.now, limits: DEFAULT_LIMITS,
    schedule: (run, delayMs) => { setTimeout(run, delayMs).unref(); },
    ...overrides,
  };
  const { limits } = deps;
  const photoRequests = new Map<string, {count:number;until:number}>();
  // Счётчики частоты живут в памяти процесса (pm2, один процесс): отметки времени по ключу
  const byIp = new Map<string, number[]>();
  const byPhone = new Map<string, number[]>();
  let accepted: number[] = [];
  let suspiciousSaved: number[] = [];

  const recent = (map: Map<string, number[]>, key: string, now: number) => {
    const list = (map.get(key) ?? []).filter((t) => now - t < limits.windowMs);
    list.push(now);
    map.set(key, list);
    if (map.size > 20000) for (const [k, v] of map) if (!v.some((t) => now - t < limits.windowMs)) map.delete(k);
    return list.length;
  };

  // Сводное сообщение об отложенных заявках с верным номером
  let digestPending = 0;
  let digestLastAt: number | null = null;
  let digestTimer = false;

  /** Отправить сводное сообщение, если окно прошло; иначе поставить отправку на конец окна. */
  async function flushDigest(): Promise<void> {
    if (!digestPending) return;
    const tgToken = process.env.TG_BOT_TOKEN;
    const tgChat = process.env.TG_CHAT_ID;
    if (!tgToken || !tgChat) return;
    const nowMs = deps.now();
    const wait = digestLastAt === null ? 0 : digestLastAt + DIGEST_WINDOW_MS - nowMs;
    if (wait > 0) {
      if (!digestTimer) {
        digestTimer = true;
        deps.schedule(() => { digestTimer = false; void flushDigest(); }, wait);
      }
      return;
    }
    const count = digestPending;
    // Окно отсчитывается от попытки: и при сбое Telegram повтор будет не раньше чем через 10 минут
    digestPending = 0;
    digestLastAt = nowMs;
    let ok = false;
    try {
      const result = await deps.sendTelegramMessage(tgToken, { chatId: tgChat, text: digestText(count) });
      ok = result.ok;
      if (!ok) console.error("Telegram digest error:", result.status, result.error);
    } catch (e) {
      console.error("Telegram digest error:", e);
    }
    if (!ok) {
      digestPending += count;
      void flushDigest(); // окно только что началось — поставит повтор на его конец
    }
  }

  /** Подозрительная заявка: в базу и журнал с пометкой, без Telegram и CRM. */
  async function saveSuspicious(raw: Record<string, unknown>, reason: SuspiciousReason, ip: string) {
    const nowMs = deps.now();
    suspiciousSaved = suspiciousSaved.filter((t) => nowMs - t < 3600000);
    if (suspiciousSaved.length >= limits.suspiciousPerHour) {
      console.warn(`[submit] подозрительная заявка не сохранена: лимит ${limits.suspiciousPerHour} в час, причина=${reason}`);
      return;
    }
    suspiciousSaved.push(nowMs);
    const now = new Date(nowMs).toISOString();
    const parsed = parseRuPhone(raw.phone);
    const lead = {
      phone: parsed.ok ? parsed.phone : text(raw.phone, 32),
      name: text(raw.name, 80),
      carClass: text(raw.carClass, 80),
      carBrand: text(raw.carBrand, 80),
      service: text(raw.service, 160),
      urgency: text(raw.urgency, 60),
      channel: text(raw.channel, 20),
      source: text(raw.source, 60),
      page: text(raw.page, 400),
    };
    // IP в базу не пишем: только короткий отпечаток в журнал сервера, чтобы связать записи одного потока
    console.warn(`[submit] подозрительная заявка: причина=${reason} source=${lead.source} ip#=${createHash("sha256").update(ip).digest("hex").slice(0, 8)}`);
    appendJournal(JSON.stringify({ receivedAt: now, suspicious: reason, tgOk: false, crmOk: false, lead }));
    try {
      const { leadsDb } = await import("@/lib/db/leads");
      leadsDb.insert(leads).values({
        ...lead,
        createdAt: now,
        updatedAt: now,
        status: "suspicious",
        origin: "site",
        suspicious: reason,
        clientTimestamp: text(raw.timestamp, 40),
        tgOk: false,
        crmOk: false,
        dedupeKey: `suspicious:${randomUUID()}`,
      }).run();
    } catch (e) {
      console.error("Suspicious lead insert error:", e);
    }
    // Номер верный, а заявка отложена — возможно, это клиент: сводное сообщение без личных данных
    if (parsed.ok && DIGEST_REASONS.includes(reason)) {
      digestPending++;
      await flushDigest();
    }
  }

  return async function POST(request: NextRequest) {
  const ip = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  if(request.headers.get("content-type")?.includes("multipart/form-data")){
    const now=deps.now();
    for(const [key,value] of photoRequests) if(value.until<now)photoRequests.delete(key);
    const entry=photoRequests.get(ip)||{count:0,until:now+60000};
    if(entry.count>=6||photoRequests.size>10000)return NextResponse.json({error:"Слишком много отправок. Подождите минуту."},{status:429});
    entry.count++;photoRequests.set(ip,entry);
  }
  let photos: LeadPhoto[] = [];
  let persisted = false;
  try {
    const {raw,files} = await readSubmission(request);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return NextResponse.json({ error: `Не удалось прочитать заявку. Обновите страницу или ${callUs}.` }, { status: 400 });
    }
    const nowMs = deps.now();
    // Адрес неизвестен (прокси не передал x-real-ip) — по адресу не ограничиваем:
    // иначе все посетители делили бы один счётчик. Остаются лимиты на номер и общий.
    const fromIp = ip === "unknown" ? 0 : recent(byIp, ip, nowMs);
    // Совсем частые запросы с одного адреса даже не разбираем
    if (fromIp > limits.perIp * 6) {
      return NextResponse.json({ error: `Слишком много отправок. Подождите 10 минут или ${callUs}.` }, { status: 429 });
    }

    // 1. Ловушка: скрытое поле заполнил бот. Отвечаем успехом, чтобы он не подбирал обход.
    if (typeof raw.website === "string" && raw.website.trim()) {
      await saveSuspicious(raw, "honeypot", ip);
      return NextResponse.json({ success: true });
    }

    // 2. Номер: только РФ. Живой человек видит подсказку и исправляет номер.
    const phone = parseRuPhone(raw.phone);
    if (!phone.ok) {
      await saveSuspicious(raw, "invalid_phone", ip);
      return NextResponse.json(
        { error: phone.hint, details: { formErrors: [], fieldErrors: { phone: [phone.hint] } } },
        { status: 400 }
      );
    }

    // 3. Длины полей и вид источника
    const result = submitSchema.safeParse(raw);
    if (!result.success) {
      const flat = result.error.flatten();
      const field = Object.keys(flat.fieldErrors)[0] ?? "";
      const error = FIELD_HINTS[field] ?? `Не удалось принять заявку: слишком длинный или неверный текст в форме. Сократите его или ${callUs}.`;
      await saveSuspicious(raw, "invalid_fields", ip);
      return NextResponse.json({ error, details: flat }, { status: 400 });
    }

    const body: SubmitBody & {photos?: LeadPhoto[]} = { ...result.data, phone: phone.phone };
    delete body.website;

    // 4. Запрос не от формы сайта. Форма всегда шлёт страницу и время (src/lib/form-submit.ts);
    //    «cross-site» браузер ставит сам, когда форму отправляет чужой сайт. Origin с Host
    //    не сравниваем: за nginx Host может прийти внутренним, и под пометку попали бы все.
    //    Отвечаем успехом, как и боту с ловушкой.
    if (!body.page || !body.timestamp || request.headers.get("sec-fetch-site") === "cross-site") {
      await saveSuspicious(raw, "not_from_form", ip);
      return NextResponse.json({ success: true });
    }

    // 5. Частота. Подсказка обязательна: под ограничение может попасть и живой человек.
    const onPhone = recent(byPhone, phone.phone, nowMs);
    accepted = accepted.filter((t) => nowMs - t < limits.windowMs);
    const reason: SuspiciousReason | null =
      fromIp > limits.perIp ? "rate_ip" : onPhone > limits.perPhone ? "rate_phone" : accepted.length >= limits.global ? "flood" : null;
    if (reason) {
      await saveSuspicious(raw, reason, ip);
      return NextResponse.json(
        { error: reason === "flood"
            ? `Сейчас не получается принять заявку с сайта. Пожалуйста, ${callUs}.`
            : `Мы уже получили вашу заявку. Если нужно что-то добавить — ${callUs}.` },
        { status: 429 }
      );
    }
    accepted.push(nowMs);

    // Быструю отправку (автозаполнение iOS/Chrome + тап) не отбрасываем —
    // аудит F12: так терялись живые заявки. Принимаем и помечаем для менеджера.
    const fastSubmit = body.elapsedMs !== undefined;
    if (fastSubmit) {
      console.warn(`[submit] быстрая отправка, принята с пометкой: source=${body.source} elapsed=${body.elapsedMs}`);
    }

    photos = await savePhotos(files);
    body.photos = photos;
    // Save before contacting external services; either store can recover the lead.
    const now = new Date().toISOString();
    const journalLine = JSON.stringify({ receivedAt: now, tgOk: null, crmOk: null, lead: body });
    const dedupeKey = createHash("sha256").update(journalLine).digest("hex");
    const journalSaved = appendJournal(journalLine);
    let dbSaved = false;
    try {
      const { leadsDb } = await import("@/lib/db/leads");
      if (body.visit) {
        const { saveVisit } = await import("@/lib/db/funnel");
        saveVisit(body.visit);
      }
      leadsDb
        .insert(leads)
        .values({
          visitId: body.visit?.id,
          createdAt: now,
          updatedAt: now,
          status: "new",
          origin: "site",
          phone: normalizePhone(body.phone),
          name: body.name ?? null,
          carClass: body.carClass ?? null,
          carBrand: body.carBrand ?? null,
          service: body.service ?? null,
          servicesJson: body.services?.length ? JSON.stringify(body.services) : null,
          photosJson: photos.length ? JSON.stringify(photos) : null,
          urgency: body.urgency ?? null,
          channel: body.channel ?? null,
          source: body.source ?? null,
          page: body.page ?? null,
          clientTimestamp: body.timestamp ?? null,
          utmSource: body.utm?.utm_source ?? null,
          utmMedium: body.utm?.utm_medium ?? null,
          utmCampaign: body.utm?.utm_campaign ?? null,
          utmContent: body.utm?.utm_content ?? null,
          utmTerm: body.utm?.utm_term ?? null,
          yclid: body.utm?.yclid ?? null,
          vkAid: body.utm?.vk_aid ?? null,
          rbClickid: body.utm?.rb_clickid ?? null,
          attributionJson: body.attribution ? JSON.stringify(body.attribution) : null,
          tgOk: null,
          crmOk: null,
          dedupeKey,
        })
        .onConflictDoNothing()
        .run();
      dbSaved = true;
    } catch (e) {
      console.error("Lead CRM insert error:", e);
    }
    persisted = journalSaved || dbSaved;
    if (!persisted) {
      await removePhotos(photos);
      return NextResponse.json({ error: "Не удалось сохранить заявку. Попробуйте ещё раз или позвоните нам." }, { status: 503 });
    }

    let tgOk = false;
    let crmOk = false;

    // Send to CRM webhook
    const crmUrl = process.env.CRM_WEBHOOK_URL;
    if (crmUrl) {
      try {
        const response = await fetch(crmUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(10000),
        });
        crmOk = response.ok;
        if (!response.ok) console.error("CRM webhook HTTP error:", response.status);
      } catch (e) {
        console.error("CRM webhook error:", e);
      }
    }

    // Send to Telegram (optional)
    const tgToken = process.env.TG_BOT_TOKEN;
    const tgChat = process.env.TG_CHAT_ID;
    if (tgToken && tgChat) {
      const text = [
        "📋 Новая заявка с сайта",
        `📱 Телефон: ${body.phone}`,
        body.name ? `👤 Имя: ${body.name}` : "",
        body.carClass ? `🚗 Класс: ${body.carClass}` : "",
        body.carBrand ? `🚗 Марка: ${body.carBrand}` : "",
        body.service ? `🔧 Услуга: ${body.service}` : "",
        body.services?.length ? `🔧 Услуги: ${body.services.join(", ")}` : "",
        body.urgency ? `⏰ Срочность: ${body.urgency}` : "",
        body.channel ? `💬 Канал: ${body.channel}` : "",
        body.source ? `📍 Источник: ${body.source}` : "",
        body.page ? `📄 Страница: ${body.page}` : "",
        photos.length ? `📷 Фото: ${photos.length} шт. — альбомом ниже` : "",
        body.utm?.utm_source || body.utm?.utm_medium || body.utm?.utm_campaign
          ? `📊 UTM: ${body.utm.utm_source || "—"} / ${body.utm.utm_medium || "—"} / ${body.utm.utm_campaign || "—"}`
          : "",
        // Креатив VK и объявление Авито приходят именно здесь — без этих строк
        // невозможно понять, какое объявление принесло заявку.
        body.utm?.utm_content ? `🎯 Креатив: ${body.utm.utm_content}` : "",
        body.utm?.utm_term ? `🔑 Запрос: ${body.utm.utm_term}` : "",
        body.utm?.yclid ? `🆔 yclid: ${body.utm.yclid}` : "",
        firstTouchLine(body),
        fastSubmit ? `⚠️ Отправлена очень быстро (${body.elapsedMs} мс) — возможен бот, проверьте номер` : "",
      ]
        .filter(Boolean)
        .join("\n");

      // parse_mode намеренно не передаётся: HTML-тегов в тексте нет, а экранирования
      // в sendTelegramMessage тоже нет — любая угловая скобка или & из utm_content
      // ломала бы отправку с 400, и уведомление о заявке терялось бы молча.
      try {
        const tgResult = await deps.sendTelegramMessage(tgToken, { chatId: tgChat, text });
        tgOk = tgResult.ok;
        if (!tgResult.ok) console.error("Telegram error:", tgResult.status, tgResult.error);
      } catch (e) {
        console.error("Telegram error:", e);
      }
      // Фото — альбомом прямо в чат. Не дошло — ссылки на админку, чтобы фото не потерялись.
      if (photos.length) {
        let photosOk = false;
        try {
          const album = await deps.sendTelegramPhotos(tgToken, {
            chatId: tgChat,
            photos: await photoJpegs(photos),
            caption: `📷 Фото к заявке ${body.phone}`,
          });
          photosOk = album.ok;
          if (!album.ok) console.error("Telegram photos error:", album.status, album.error);
        } catch (e) {
          console.error("Telegram photos error:", e);
        }
        if (!photosOk) {
          await deps.sendTelegramMessage(tgToken, {
            chatId: tgChat,
            text: [`📷 Фото к заявке ${body.phone} не отправились альбомом. Открыть после входа в админку:`,
              ...photos.map((p, i) => `Фото ${i + 1}: https://dpkzn.ru${p.url}`)].join("\n"),
          }).catch((e) => console.error("Telegram photo links error:", e));
        }
      }
    } else {
      console.warn("Telegram not configured: TG_BOT_TOKEN or TG_CHAT_ID missing");
    }

    if (dbSaved) {
      try {
        const { leadsDb } = await import("@/lib/db/leads");
        leadsDb.update(leads).set({ tgOk, crmOk, updatedAt: new Date().toISOString() })
          .where(eq(leads.dedupeKey, dedupeKey)).run();
      } catch (e) {
        console.error("Lead delivery status update error:", e);
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (!persisted) await removePhotos(photos);
    return NextResponse.json(
      { error: error instanceof Error && /фото|Фото|JPG|запрос/.test(error.message) ? error.message : "Не удалось обработать заявку. Проверьте данные и фото." },
      { status: 400 }
    );
  }
  };
}
