// Сравнение защищённых полей двух каталогов scripts/content-snapshot.mjs.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

const [baseline, candidate] = process.argv.slice(2);
if (!baseline || !candidate) throw new Error("Укажите каталоги эталонного и нового снимков");
const load = (dir, file) => JSON.parse(readFileSync(join(dir, file), "utf8"));
const previous = load(baseline, "_index.json").urls;
const current = load(candidate, "_index.json").urls;
const differences = [];
for (const url of new Set([...previous, ...current])) {
  if (!previous.includes(url) || !current.includes(url)) {
    differences.push({ url, field: current.includes(url) ? "added" : "removed" });
    continue;
  }
  const file = (url === "/" ? "_home" : url.slice(1).replaceAll("/", "__")) + ".json";
  const before = load(baseline, file);
  const after = load(candidate, file);
  for (const field of ["title", "description", "h1", "canonical", "robots", "jsonLd", "faqText"]) {
    if (!isDeepStrictEqual(before[field], after[field])) differences.push({ url, field });
  }
}
console.log(JSON.stringify({ previous: previous.length, current: current.length, differences }, null, 2));
process.exitCode = differences.length ? 1 : 0;
