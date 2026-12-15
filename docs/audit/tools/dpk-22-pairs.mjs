import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { loadavg } from "node:os";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const [baseline, ...paths] = process.argv.slice(2);
const commits = {base20: "60999e8", base21: "0063293", css21: "0063293", noShared: "0063293"};
if (!Object.hasOwn(commits, baseline) || !paths.length) throw Error("Specify baseline and paths");
const root = resolve(".");
const out = resolve("docs/audit", "dpk-22-" + baseline + ".json");
const raw = resolve(".studio-tmp/lighthouse", baseline);
mkdirSync(raw, { recursive: true });
const rows = [];
const servers = [];
const origin = port => "http://127.0.0.1:" + port;
function quantile(values, q) {
  const sorted = [...values].sort((a,b) => a-b);
  const index = (sorted.length - 1) * q;
  const lo = Math.floor(index);
  return sorted[lo] + (index-lo) * (sorted[Math.ceil(index)] - sorted[lo]);
}
try {
  const experiment = ["css21","noShared"].includes(baseline);
  const baseDir = resolve(".studio-tmp", experiment ? "base21" : baseline);
  const candidateDir = experiment ? resolve(".studio-tmp",baseline) : root;
  for (const [dir, port] of [[baseDir, 3211], [candidateDir, 3212]]) {
    servers.push(spawn(process.execPath, [resolve("node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(port)], {cwd:dir,stdio:"inherit"}));
    for (let i=0;i<60;i++) {
      if (await fetch(origin(port)+"/robots.txt").then(r=>r.ok).catch(()=>false)) break;
      await delay(500);
    }
  }
  for (const path of paths) {
    for (let pair=1;pair<=7;pair++) {
      for (const [build,port] of [["A",3211],["B",3212]]) {
        const url = origin(port)+path;
        const file = raw+"/"+encodeURIComponent(path)+"-"+pair+build+".json";
        const load = loadavg();
        execFileSync("lighthouse",[url,"--quiet","--only-categories=performance","--output=json","--output-path="+file,
          "--chrome-flags=--headless=new --disable-gpu --host-resolver-rules=MAP\\ *\\ ~NOTFOUND",
          "--blocked-url-patterns=https://*"],{stdio:"inherit",timeout:120000});
        const report = JSON.parse(readFileSync(file));
        if (report.runtimeError || report.finalDisplayedUrl !== url) throw Error("Invalid navigation "+url);
        const a = report.audits;
        const phases = a["largest-contentful-paint-element"]?.details?.items?.flatMap(x=>x.items??[]) ?? [];
        rows.push({path,build,commit:build==="A"?commits[baseline]:experiment?"0063293 + "+baseline:"0063293 + working diff",pair,order:rows.length+1,url,load,
          lcp:a["largest-contentful-paint"].numericValue, performance:report.categories.performance.score*100,
          cls:a["cumulative-layout-shift"].numericValue,phases,breakdown:a["lcp-breakdown-insight"]?.details?.items});
        writeFileSync(out,JSON.stringify({rows},null,2));
      }
    }
  }
  const summary = paths.flatMap(path=>["A","B"].map(build=>{
    const subset=rows.filter(r=>r.path===path && r.build===build);
    const values=subset.map(r=>r.lcp);
    return {path,build,median:quantile(values,.5),iqr:quantile(values,.75)-quantile(values,.25),
      performance:quantile(subset.map(r=>r.performance),.5),cls:quantile(subset.map(r=>r.cls),.5)};
  }));
  writeFileSync(out,JSON.stringify({rows,summary},null,2));
} finally {
  for (const server of servers) server.kill();
}
