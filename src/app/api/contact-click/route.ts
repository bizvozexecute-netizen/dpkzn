import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { visitSchema } from "@/lib/visit-schema";
import { contactChannels, CONTACT_PLACES } from "@/lib/contact-channels";
import { saveVisit } from "@/lib/db/funnel";
import { leadsDb } from "@/lib/db/leads";

/**
 * Журнал нажатий на звонок и мессенджеры — свой, на сервере сайта: считает и
 * тех, у кого Метрика заблокирована.
 *
 * Что сохраняется: канал, страница, услуга, место кнопки, время, случайный код
 * обращения и случайный id визита (связь с источником рекламы). Телефона, имени
 * и IP в таблице нет; IP используется только в памяти для ограничения частоты.
 */
const schema = z.object({
  visit: visitSchema.optional().catch(undefined),
  code: z.string().regex(/^[A-F0-9]{10}$/),
  page: visitSchema.shape.landing,
  channel: z.enum(contactChannels),
  place: z.enum(CONTACT_PLACES).optional(),
  service: z.string().regex(/^[a-z0-9][a-z0-9/-]{0,79}$/).optional(),
});

const LIMIT = 60; // нажатий с одного адреса в минуту
const hits = new Map<string, { count: number; until: number }>();

export async function POST(req: NextRequest) {
  if (req.headers.get("sec-fetch-site") === "cross-site" || !req.headers.get("content-type")?.startsWith("application/json")) return new NextResponse(null,{status:403});
  const now = Date.now();
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  if (hits.size > 5000) for (const [key, value] of hits) if (value.until < now) hits.delete(key);
  const entry = hits.get(ip);
  if (!entry || entry.until < now) hits.set(ip, { count: 1, until: now + 60000 });
  else if (++entry.count > LIMIT) return new NextResponse(null,{status:429});
  const text = await req.text();
  if (text.length > 3000) return new NextResponse(null,{status:413});
  const result = schema.safeParse(await Promise.resolve().then(()=>JSON.parse(text)).catch(()=>null));
  if (!result.success) return new NextResponse(null,{status:400});
  const {visit,page,code,channel,place,service} = result.data;
  leadsDb.$client.transaction(() => {
    if (visit) saveVisit(visit);
    leadsDb.$client.prepare("INSERT INTO contact_touches(code,visit_id,page,channel,place,service,clicked_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(code) DO NOTHING")
      .run(code,visit?.id ?? null,page,channel,place ?? null,service ?? null,new Date().toISOString());
  }).immediate();
  return new NextResponse(null,{status:204});
}
