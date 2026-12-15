import "./test-log";
// Окружение тестов приёма заявок: временная папка вместо data/, пустышки вместо
// токена Telegram. Импортируется ПЕРВЫМ — до модулей, которые открывают базу.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export const leadsDir = mkdtempSync(path.join(tmpdir(), "dpk-leads-test-"));
process.env.LEADS_DATA_DIR = leadsDir;
// Без значений обработчик не дошёл бы до отправки, и тест «ноль вызовов» ничего
// бы не доказывал. Настоящего токена в тестах нет, отправка подменена.
process.env.TG_BOT_TOKEN = "test-token";
process.env.TG_CHAT_ID = "test-chat";
delete process.env.CRM_WEBHOOK_URL;
delete process.env.BOT_API_PROXY;
