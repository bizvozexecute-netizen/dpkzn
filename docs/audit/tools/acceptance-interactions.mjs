import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";

const origin = "http://127.0.0.1:3100";
const browser = await chromium.launch();
const results = [];
try {
  for (const path of process.argv.slice(2)) {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    const failures = [];
    const errors = [];
    await page.route("**/*", route => new URL(route.request().url()).origin === origin
      ? route.continue() : route.abort("blockedbyclient"));
    page.on("requestfailed", req => failures.push([req.url(), req.failure()?.errorText]));
    page.on("console", msg => {
      if (msg.type() === "error") errors.push([msg.location().url, msg.text()]);
    });
    page.on("pageerror", error => errors.push([page.url(), error.message]));
    await page.goto(origin + path);
    // Метрика загружает библиотеку через 4 секунды после load и idle callback.
    await page.waitForTimeout(6500);
    const smallTargets = await page.locator("a[href],button,input,select,textarea,summary").evaluateAll(nodes =>
      nodes.flatMap(node => {
        const { width, height } = node.getBoundingClientRect();
        return width && height && Math.min(width, height) < 44
          ? [{ tag: node.tagName, type: node.getAttribute("type"), label: (node.getAttribute("aria-label") || node.textContent).trim().slice(0, 60), width, height }] : [];
      }));
    const menu = page.getByRole("button", { name: "Открыть меню", exact: true });
    await menu.focus();
    await page.keyboard.press("Enter");
    const opened = await page.getByRole("button", { name: "Закрыть меню", exact: true }).count() > 0;
    await page.keyboard.press("Escape");
    const closed = await menu.count() > 0;
    results.push({ path, failures, errors, smallTargets, keyboardMenu: { opened, closed } });
    console.log(path, JSON.stringify(errors), "small targets", smallTargets.length);
    await page.close();
  }
  await writeFile(".studio-out/interactions.json", JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
