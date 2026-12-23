// Run before next build. Only replace the six known paths, never reseed owner content.
import Database from "better-sqlite3";
import { readFileSync } from "node:fs";
import path from "node:path";

const paths = JSON.parse(readFileSync(new URL("./plate-paths.json", import.meta.url), "utf8"));
for (const [from, to] of Object.entries(paths)) {
  if (!readFileSync("public" + from).equals(readFileSync("public" + to))) {
    throw new Error("Legacy photo does not match the masked version: " + from);
  }
}

const db = new Database(process.env.CONTENT_DB_PATH || path.resolve("data/detailing.db"), {
  fileMustExist: true,
});
try {
  const update = db.transaction(() => {
    const counts = {};
    for (const table of ["works", "work_images", "blog_posts"]) {
      const statement = db.prepare(
        `UPDATE ${table} SET image = replace(image, @from, @to) WHERE instr(image, @from) > 0`,
      );
      counts[table] = 0;
      for (const [from, to] of Object.entries(paths)) {
        counts[table] += statement.run({ from, to }).changes;
      }
    }
    return counts;
  });
  console.log("Updated image paths", update());
} finally {
  db.close();
}
