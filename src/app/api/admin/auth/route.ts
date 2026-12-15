import { createAuthHandlers } from "@/lib/auth";

/** Вход по токену и выход. Вся логика и защита от подбора — в src/lib/auth.ts. */
const handlers = createAuthHandlers();

export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
