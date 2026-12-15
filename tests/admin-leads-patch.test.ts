// PATCH /api/admin/leads/[id]: длина полей ограничена так же, как в форме сайта.
import { leadsDir as dir } from "./helpers/leads-env";
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import test, { after } from "node:test";
import { NextRequest } from "next/server";
import { PATCH } from "../src/app/api/admin/leads/[id]/route";
import { leadsDb } from "../src/lib/db/leads";
import { LEAD_FIELD_LIMITS } from "../src/lib/lead-limits";

const db = leadsDb.$client;
after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });

const now = "2026-12-15T10:00:00.000Z";
const id = Number(db.prepare("INSERT INTO leads (created_at,updated_at,status,origin,phone,name,dedupe_key) VALUES (?,?,?,?,?,?,?)")
  .run(now, now, "new", "site", "+79196449393", "Тест", "patch-test").lastInsertRowid);
const row = () => db.prepare("SELECT phone,name,status,manager_note,service,car_class,car_brand,updated_at FROM leads WHERE id=?").get(id) as Record<string, unknown>;
const patch = async (body: unknown) => {
  const res = await PATCH(new NextRequest(`http://localhost/api/admin/leads/${id}`, {
    method: "PATCH", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body),
  }), { params: Promise.resolve({ id: String(id) }) });
  return { status: res.status, json: await res.json() as Record<string, unknown> };
};

test("слишком длинное поле: 400, запись не меняется", async () => {
  const before = row();
  for (const [field, max] of Object.entries(LEAD_FIELD_LIMITS)) {
    const res = await patch({ name: "Новое имя", status: "won", [field]: "я".repeat(max + 1) });
    assert.equal(res.status, 400, field);
    assert.match(String(res.json.error), /Слишком длинный текст/);
    assert.deepEqual(row(), before, `${field}: запись изменилась`);
    console.log(`${field.padEnd(12)} ${max + 1} знаков → 400 «${res.json.error}»`);
  }
  assert.equal((await patch("{not json")).status, 400);
  assert.equal((await patch([1, 2])).status, 400);
  assert.deepEqual(row(), before);
});

test("поля на пределе длины и обычная правка сохраняются", async () => {
  const body = Object.fromEntries(Object.entries(LEAD_FIELD_LIMITS).filter(([f]) => f !== "phone").map(([f, max]) => [f, "я".repeat(max)]));
  const res = await patch({ ...body, phone: "8 (919) 644-93-93", status: "in_progress" });
  assert.equal(res.status, 200);
  const saved = row();
  assert.equal(saved.name, "я".repeat(LEAD_FIELD_LIMITS.name));
  assert.equal(saved.manager_note, "я".repeat(LEAD_FIELD_LIMITS.managerNote));
  assert.equal(saved.status, "in_progress");
  assert.equal(saved.phone, "+79196449393");
  console.log("поля ровно по пределу и телефон → 200, сохранено");
});

test("пределы PATCH и формы сайта — одни и те же числа", () => {
  const intake = readFileSync(new URL("../src/lib/lead-intake.ts", import.meta.url), "utf8");
  for (const field of ["phone", "name", "carClass", "carBrand", "service"]) {
    assert.match(intake, new RegExp(`${field}: (z\\.string\\(\\)\\.min\\(1\\)\\.max|short)\\(L\\.${field}\\)`), field);
  }
  const route = readFileSync(new URL("../src/app/api/admin/leads/[id]/route.ts", import.meta.url), "utf8");
  assert.match(route, /Object\.entries\(LEAD_FIELD_LIMITS\)/);
  console.log("пределы:", JSON.stringify(LEAD_FIELD_LIMITS));
});
