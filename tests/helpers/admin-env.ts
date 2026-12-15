import "./test-log";
// Окружение тестов входа в админку. Импортируется ПЕРВЫМ.
// Токены создаются случайно на каждый запуск и нигде не печатаются:
// в сообщениях проверок и в выводе есть только статусы ответов.
import { createHash, randomBytes } from "node:crypto";

export const newToken = () => randomBytes(32).toString("base64url");
export const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

export const goodToken = newToken();
process.env.ADMIN_JWT_SECRET = randomBytes(32).toString("hex");
process.env.ADMIN_TOKEN_SHA256 = sha256(goodToken);
delete process.env.ADMIN_PASSWORD;

/** Проверка без вывода значений: assert.equal напечатал бы токен при провале. */
export function ok(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
