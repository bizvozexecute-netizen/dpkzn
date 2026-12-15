import { SignJWT, jwtVerify } from "jose";

/**
 * Сессия админки. Файл без node-модулей: его читают и middleware (edge), и
 * серверный код (src/lib/auth.ts), поэтому проверка сессии в обоих местах одна.
 *
 * Вход — по токену доступа. На сервере лежит только его SHA-256
 * (ADMIN_TOKEN_SHA256, 64 hex). В JWT сессии записан отпечаток этого хеша (tfp):
 * сменили токен — отпечаток другой, и все прежние сессии гаснут сразу.
 */

export const COOKIE_NAME = "dp_admin_session";
export const SESSION_MAX_AGE = 60 * 60 * 24; // 24 часа

function getJwtSecret(): Uint8Array {
  const secret = process.env.ADMIN_JWT_SECRET || (process.env.NODE_ENV !== "production" ? "detailing-place-default-jwt-secret-change-me" : "");
  if (!secret) throw new Error("ADMIN_JWT_SECRET is required in production");
  return new TextEncoder().encode(secret);
}

/** Хеш токена из окружения. Нет переменной или это не 64 hex — null: вход закрыт. */
export function tokenHashFromEnv(): string | null {
  const value = (process.env.ADMIN_TOKEN_SHA256 ?? "").trim().toLowerCase();
  return /^[0-9a-f]{64}$/.test(value) ? value : null;
}

/** Отпечаток хеша токена для JWT: сам хеш в куку не кладём. */
export async function tokenFingerprint(tokenHash: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`dp-admin-session:${tokenHash}`));
  return Array.from(new Uint8Array(digest).slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** JWT сессии для действующего токена; null — вход закрыт (хеш не настроен). */
export async function createSessionJwt(): Promise<string | null> {
  const hash = tokenHashFromEnv();
  if (!hash) return null;
  return new SignJWT({ role: "admin", tfp: await tokenFingerprint(hash) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(getJwtSecret());
}

/** Сессия действует: подпись и срок верны И отпечаток совпадает с текущим токеном. */
export async function verifySessionJwt(jwt: string | undefined | null): Promise<boolean> {
  if (!jwt) return false;
  try {
    const hash = tokenHashFromEnv();
    if (!hash) return false;
    const { payload } = await jwtVerify(jwt, getJwtSecret(), { algorithms: ["HS256"] });
    return typeof payload.tfp === "string" && payload.tfp === (await tokenFingerprint(hash));
  } catch {
    return false;
  }
}
