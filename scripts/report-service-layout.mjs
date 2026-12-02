// Формирует таблицу по финальным замерам и доступным замерам исходной сборки.
import { readFileSync } from "node:fs";

const root = process.env.AUDIT_DIR || ".studio-out/full-audit";
const load = (label) => JSON.parse(readFileSync(`${root}/${label}/results.json`));
const baseline = new Map();
const key = ({ path, width }) => `${path}@${width}`;
for (const label of (process.env.BEFORE_LABELS || "before").split(",")) {
  for (const row of load(label)) baseline.set(key(row), { ...row, label });
}
const final = process.env.FINAL_LABEL || "final";
const summarize = (row) => {
  if (!row) return "Замера нет";
  const cover = row.scrollSamples.reduce((sum, sample) => sum + sample.covered.length, 0);
  const inline = row.targets.filter((target) => target.inline).length;
  const clipped = row.clipped.filter(({ text }) => text !== "Detailing Place").length;
  return `HTTP ${row.status}, скролл X ${row.hscroll} px, наложения ${row.overlaps.length}, обрезка ${clipped}, выход из сетки ${row.spill.length}, под панелью ${cover}, малых целей ${row.targets.length - inline} (ссылок внутри текста ${inline}), минимум ${row.tapStats.minW}×${row.tapStats.minH} px, шагов ${row.scrollSamples.length}, ошибок JS ${row.errors.length}`;
};
const shot = (row, label) => {
  if (!row) return "—";
  const slug = row.path.slice(1).replaceAll("/", "_");
  return `[кадр](../full-audit/${label}/shots/${slug}-${row.width}.jpg)`;
};
console.log("# Вёрстка по маршрутам и ширинам\n");
console.log("Прокрутка с шагом 40 CSS px. Замеры панели касаются фактической цели в точке пересечения. Проверка краёв кнопки полировки приведена отдельно. Ссылки внутри прозы исключены из порога 44×44.");
console.log("\n| Маршрут | Ширина | Было | Кадр до | Стало | Кадр после |");
console.log("|---|---:|---|---|---|---|");
for (const row of load(final)) {
  const old = baseline.get(key(row));
  console.log(`| ${row.path} | ${row.width} | ${summarize(old)} | ${shot(old, old?.label)} | ${summarize(row)} | ${shot(row, final)} |`);
}
