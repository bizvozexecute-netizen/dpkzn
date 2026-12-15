/**
 * Предельная длина полей заявки. Один источник и для формы сайта
 * (src/lib/lead-intake.ts), и для правки заявки в админке
 * (PATCH /api/admin/leads/[id]) — ограничения не могут разойтись.
 */
export const LEAD_FIELD_LIMITS = {
  phone: 64,
  name: 80,
  carClass: 80,
  carBrand: 80,
  service: 160,
  /** Заметка менеджера — поля в форме сайта нет, только в админке */
  managerNote: 2000,
} as const;
