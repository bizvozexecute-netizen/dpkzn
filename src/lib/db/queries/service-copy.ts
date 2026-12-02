import { db } from "../index";
import { pageCopy } from "../schema";

/**
 * Тексты блоков страницы услуги из таблицы page_copy: строка "_default"
 * плюс замены по slug. В компонентах этих строк нет — только здесь, из БД.
 * URL, title, description, H1, SEO-текст и FAQ сюда не входят.
 */
export interface ServiceCopy {
  heroOffer?: string;
  heroPriceLabel?: string;
  heroPriceNote?: string;
  heroPhotoAction?: string;
  heroWorksAction?: string;
  /** Короткая подпись «работ» для телефона (до 640 px) */
  heroWorksActionShort?: string;
  priceLead?: string;
  priceCtaTitle?: string;
  priceCtaLead?: string;
  priceCtaAction?: string;
  beforeAfterLead?: string;
  casesCtaTitle?: string;
  casesCtaLead?: string;
  casesCtaAction?: string;
  processLead?: string;
  reviewsLead?: string;
  relatedLead?: string;
}

function parse(raw: string | undefined): ServiceCopy {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? (v as ServiceCopy) : {};
  } catch {
    return {};
  }
}

export function getServiceCopy(slug: string): ServiceCopy {
  let rows: { scope: string; data: string }[] = [];
  try {
    rows = db.select().from(pageCopy).all();
  } catch {
    // Таблицы ещё нет (миграция не применена) — страница работает без новых текстов
    return {};
  }
  const by = new Map(rows.map((r) => [r.scope, r.data]));
  return { ...parse(by.get("_default")), ...parse(by.get(slug)) };
}
