import { createSubmitHandler } from "@/lib/lead-intake";

/** Приём заявок. Вся логика и защита от мусора — в src/lib/lead-intake.ts. */
export const POST = createSubmitHandler();
