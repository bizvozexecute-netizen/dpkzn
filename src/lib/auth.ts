import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME, SESSION_MAX_AGE, createSessionJwt, tokenHashFromEnv, verifySessionJwt } from "./admin-session";

/**
 * Вход в админку по токену доступа (DPK-39). Логина и пароля нет.
 *
 *  - На сервере хранится только SHA-256 токена: ADMIN_TOKEN_SHA256 (64 hex).
 *    Переменной нет или она другого вида — вход закрыт для любого токена.
 *  - Сравнение хешей — timingSafeEqual.
 *  - Подбор: счётчик неудач по адресу из x-real-ip (его ставит nginx; заголовок
 *    x-forwarded-for клиент подделывает, поэтому он не читается вовсе) и общий
 *    счётчик неудач по сайту. Ограничения отсекают только НЕВЕРНЫЕ попытки:
 *    верный токен (256 бит, подобрать нельзя) принимается всегда, поэтому
 *    посторонний не может чужим подбором запереть владельца.
 *  - Значение токена нигде не пишется: ни в журнал, ни в ответ.
 */

export interface LoginLimits {
  /** Окно подсчёта неудач, мс */
  windowMs: number;
  /** Неудачных попыток с одного адреса за окно */
  perIp: number;
  /** Неудачных попыток по всему сайту за окно */
  global: number;
}

export const LOGIN_LIMITS: LoginLimits = { windowMs: 15 * 60 * 1000, perIp: 5, global: 30 };

const MAX_TOKEN_LENGTH = 512;

/** Верен ли токен: SHA-256 от него сравнивается с ADMIN_TOKEN_SHA256 за постоянное время. */
export function verifyAdminToken(token: unknown): boolean {
  const expected = tokenHashFromEnv();
  if (!expected || typeof token !== "string" || !token || token.length > MAX_TOKEN_LENGTH) return false;
  const actual = createHash("sha256").update(token, "utf8").digest();
  return timingSafeEqual(actual, Buffer.from(expected, "hex"));
}

const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  // Только в `next dev` (http://localhost) кука без Secure; сборка и тесты — всегда Secure
  secure: process.env.NODE_ENV !== "development",
  sameSite: "strict" as const,
  maxAge,
  path: "/",
});

/** Обработчики /api/admin/auth. Часы и пороги передаются снаружи — так их гоняют тесты. */
export function createAuthHandlers(overrides: { now?: () => number; limits?: LoginLimits } = {}) {
  const now = overrides.now ?? Date.now;
  const limits = overrides.limits ?? LOGIN_LIMITS;
  // Счётчики неудач живут в памяти процесса (pm2, один процесс)
  const failuresByIp = new Map<string, number[]>();
  let failures: number[] = [];

  const fresh = (list: number[], t: number) => list.filter((at) => t - at < limits.windowMs);

  /** Неверная попытка: 429, если лимит уже исчерпан, иначе учитываем её и отдаём свой ответ. */
  function reject(ip: string, status: number, error: string) {
    const t = now();
    failures = fresh(failures, t);
    const mine = fresh(failuresByIp.get(ip) ?? [], t);
    if (mine.length >= limits.perIp || failures.length >= limits.global) {
      failuresByIp.set(ip, mine);
      return NextResponse.json({ error: "Слишком много неверных попыток. Попробуйте через 15 минут." }, { status: 429 });
    }
    mine.push(t);
    failures.push(t);
    failuresByIp.set(ip, mine);
    if (failuresByIp.size > 10000) for (const [key, list] of failuresByIp) if (!fresh(list, t).length) failuresByIp.delete(key);
    return NextResponse.json({ error }, { status });
  }

  async function POST(request: NextRequest) {
    // Только x-real-ip: nginx ставит в него настоящий адрес. Без nginx адрес неизвестен —
    // такие запросы делят один счётчик.
    const ip = request.headers.get("x-real-ip")?.trim() || "unknown";

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return reject(ip, 400, "Неверный запрос: ожидается JSON с полем token");
    }
    const token = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>).token : undefined;

    if (!tokenHashFromEnv()) {
      // Токен на сервере не настроен: вход закрыт, отката на пароль нет
      return reject(ip, 503, "Вход закрыт: токен доступа не настроен на сервере");
    }
    if (typeof token !== "string" || !token.trim()) {
      return reject(ip, 401, "Введите токен доступа");
    }
    if (!verifyAdminToken(token.trim())) {
      return reject(ip, 401, "Неверный токен доступа");
    }

    const jwt = await createSessionJwt();
    if (!jwt) return reject(ip, 503, "Вход закрыт: токен доступа не настроен на сервере");
    const response = NextResponse.json({ success: true });
    response.cookies.set(COOKIE_NAME, jwt, cookieOptions(SESSION_MAX_AGE));
    return response;
  }

  async function DELETE() {
    const response = NextResponse.json({ success: true });
    response.cookies.set(COOKIE_NAME, "", cookieOptions(0));
    return response;
  }

  return { POST, DELETE };
}

/** Сессия из куки запроса: подпись, срок и отпечаток текущего токена. */
export async function getSession(): Promise<{ role: "admin" } | null> {
  const cookieStore = await cookies();
  return (await verifySessionJwt(cookieStore.get(COOKIE_NAME)?.value)) ? { role: "admin" } : null;
}
