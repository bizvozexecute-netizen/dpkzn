// Вход в админку по токену (DPK-39): токен, лимиты, сессии, закрытые маршруты.
// Обработчики и middleware вызываются напрямую, без сети. Значения токенов не печатаются.
import { goodToken, newToken, sha256, ok } from "./helpers/admin-env";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { NextRequest } from "next/server";
import { createAuthHandlers, LOGIN_LIMITS, verifyAdminToken } from "../src/lib/auth";
import { COOKIE_NAME, verifySessionJwt } from "../src/lib/admin-session";
import { middleware, config } from "../src/middleware";

const goodHash = process.env.ADMIN_TOKEN_SHA256!;
const root = fileURLToPath(new URL("..", import.meta.url));
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

function setup(limits = LOGIN_LIMITS) {
  let clock = Date.parse("2026-12-15T10:00:00Z");
  const { POST, DELETE } = createAuthHandlers({ now: () => clock, limits });
  let n = 0;
  const login = async (body: unknown, headers: Record<string, string> = {}) => {
    const res = await POST(new NextRequest("http://localhost/api/admin/auth", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": `203.0.113.${n++ % 250}`, ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }));
    const setCookie = res.headers.get("set-cookie") ?? "";
    return { status: res.status, json: await res.json() as { success?: boolean; error?: string }, setCookie, jwt: setCookie.match(new RegExp(`${COOKIE_NAME}=([^;]+)`))?.[1] ?? "" };
  };
  return { login, DELETE, tick: (ms: number) => { clock += ms; } };
}

const withCookie = (url: string, jwt: string, method = "GET", headers: Record<string, string> = {}) =>
  new NextRequest(`http://localhost${url}`, { method, headers: jwt ? { cookie: `${COOKIE_NAME}=${jwt}`, ...headers } : headers });

test("верный токен: 200 и кука HttpOnly, Secure, SameSite=Strict, 24 часа", async () => {
  const { login } = setup();
  const res = await login({ token: goodToken });
  ok(res.status === 200 && res.json.success === true, `ожидался 200, пришёл ${res.status}`);
  ok(res.jwt, "куки сессии нет");
  const c = res.setCookie.toLowerCase();
  for (const part of ["httponly", "secure", "samesite=strict", "max-age=86400", "path=/"]) ok(c.includes(part), `в Set-Cookie нет ${part}`);
  ok(await verifySessionJwt(res.jwt), "кука не проходит проверку сессии");
  ok(!res.setCookie.includes(goodToken) && !JSON.stringify(res.json).includes(goodToken), "токен попал в ответ");
  // пробелы по краям (вставка из менеджера паролей) не мешают
  ok((await login({ token: `  ${goodToken}\n` })).status === 200, "токен с пробелами по краям не принят");
  console.log("верный токен → 200; Set-Cookie: HttpOnly; Secure; SameSite=Strict; Max-Age=86400; Path=/");
});

test("неверный и пустой токен: 401 с понятной ошибкой, куки нет", async () => {
  const { login } = setup();
  const cases: [string, unknown][] = [
    ["другой токен", { token: newToken() }],
    ["хеш вместо токена", { token: goodHash }],
    ["пустая строка", { token: "" }],
    ["пробелы", { token: "   " }],
    ["поля нет", {}],
    ["число", { token: 12345 }],
    ["старые логин и пароль", { username: "admin", password: newToken() }],
    ["пароль в поле токена", { token: "admin" }],
  ];
  for (const [name, body] of cases) {
    const res = await login(body);
    ok(res.status === 401, `${name}: ожидался 401, пришёл ${res.status}`);
    ok(/токен доступа/i.test(res.json.error ?? ""), `${name}: непонятная ошибка`);
    ok(!res.setCookie, `${name}: выдана кука`);
    console.log(`${name.padEnd(22)} → 401 «${res.json.error}»`);
  }
});

test("неверный JSON: 400, а не 500", async () => {
  const { login } = setup();
  for (const body of ["{not json", "", "token=abc"]) {
    const res = await login(body);
    ok(res.status === 400, `ожидался 400, пришёл ${res.status}`);
    ok(!res.setCookie, "выдана кука");
  }
  console.log("тело не JSON → 400, исключения нет");
});

test("ADMIN_TOKEN_SHA256 нет или это не 64 hex: вход закрыт для любого токена, отката на пароль нет", async () => {
  const variants: [string, string | undefined][] = [
    ["переменной нет", undefined],
    ["пустая", ""],
    ["63 знака", goodHash.slice(1)],
    ["65 знаков", goodHash + "a"],
    ["не hex", "z".repeat(64)],
    ["сам токен вместо хеша", goodToken],
  ];
  try {
    const { login } = setup({ ...LOGIN_LIMITS, perIp: 1000, global: 1000 });
    const session = (await login({ token: goodToken })).jwt;
    for (const [name, value] of variants) {
      if (value === undefined) delete process.env.ADMIN_TOKEN_SHA256; else process.env.ADMIN_TOKEN_SHA256 = value;
      for (const body of [{ token: goodToken }, { token: "" }, { token: newToken() }, { username: "admin", password: "admin" }]) {
        const res = await login(body);
        ok(res.status === 503 && !res.setCookie, `${name}: вход не закрыт (статус ${res.status})`);
        ok(/Вход закрыт/.test(res.json.error ?? ""), `${name}: нет понятной ошибки`);
      }
      ok(!verifyAdminToken(goodToken), `${name}: токен принят`);
      ok(!(await verifySessionJwt(session)), `${name}: прежняя сессия действует`);
      console.log(`${name.padEnd(24)} → вход закрыт (503), сессии не действуют`);
    }
  } finally {
    process.env.ADMIN_TOKEN_SHA256 = goodHash;
  }
});

test("подделка x-forwarded-for не обходит лимит: счёт идёт по x-real-ip", async () => {
  const { login, tick } = setup();
  const ip = "198.51.100.7";
  const statuses: number[] = [];
  for (let i = 0; i < LOGIN_LIMITS.perIp + 10; i++) {
    statuses.push((await login({ token: newToken() }, { "x-real-ip": ip, "x-forwarded-for": `10.${i}.${i * 7 % 255}.1, 172.16.0.${i}` })).status);
  }
  ok(statuses.slice(0, LOGIN_LIMITS.perIp).every((s) => s === 401), "первые попытки должны быть 401");
  ok(statuses.slice(LOGIN_LIMITS.perIp).every((s) => s === 429), `после ${LOGIN_LIMITS.perIp} неудач должен быть 429: ${statuses}`);
  // другой настоящий адрес не задет
  ok((await login({ token: newToken() }, { "x-real-ip": "198.51.100.8" })).status === 401, "чужой адрес попал под лимит");
  // через 15 минут счётчик сбрасывается
  tick(LOGIN_LIMITS.windowMs + 1000);
  ok((await login({ token: newToken() }, { "x-real-ip": ip })).status === 401, "лимит не снялся после окна");
  console.log(`один x-real-ip, ${statuses.length} разных x-forwarded-for → ${statuses.join(" ")}`);
  const auth = read("src/lib/auth.ts").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  ok(!/x-forwarded-for/i.test(auth), "код входа читает x-forwarded-for");
});

test("общий лимит исчерпан чужим подбором: неверный токен — 429, верный — 200 и кука", async () => {
  const { login } = setup();
  // подбор с множества адресов: каждый адрес ниже своего лимита, общий — исчерпан
  let rejected = 0;
  for (let i = 0; i < LOGIN_LIMITS.global + 20; i++) {
    const res = await login({ token: newToken() }, { "x-real-ip": `192.0.2.${i}` });
    if (res.status === 429) rejected++;
  }
  ok(rejected === 20, `сверх общего лимита должно быть 20 отказов 429, есть ${rejected}`);
  const wrong = await login({ token: newToken() }, { "x-real-ip": "203.0.113.200" });
  ok(wrong.status === 429 && !wrong.setCookie, `неверный токен с нового адреса: ${wrong.status}`);
  const right = await login({ token: goodToken }, { "x-real-ip": "203.0.113.201" });
  ok(right.status === 200 && right.jwt, `верный токен при исчерпанном общем лимите: ${right.status}`);
  // и с адреса, который сам исчерпал свой лимит (владелец несколько раз ошибся)
  const ip = "203.0.113.202";
  for (let i = 0; i < LOGIN_LIMITS.perIp + 2; i++) await login({ token: newToken() }, { "x-real-ip": ip });
  ok((await login({ token: goodToken }, { "x-real-ip": ip })).status === 200, "верный токен с адреса под лимитом не принят");
  console.log(`общий лимит ${LOGIN_LIMITS.global} неудач исчерпан: неверный → 429, верный → 200 и кука`);
});

test("старая сессия после смены токена: 401 на /api/admin/*, редирект на /admin/login", async () => {
  const { login } = setup();
  const old = (await login({ token: goodToken })).jwt;
  ok(old, "нет куки");
  ok((await middleware(withCookie("/api/admin/leads", old))).status === 200, "действующая сессия не пропущена к API");
  ok((await middleware(withCookie("/admin/leads", old))).headers.get("location") === null, "действующая сессия не пропущена к странице");
  ok(await verifySessionJwt(old), "getSession: действующая сессия не принята");
  try {
    const nextToken = newToken();
    process.env.ADMIN_TOKEN_SHA256 = sha256(nextToken);
    const api = await middleware(withCookie("/api/admin/leads", old));
    ok(api.status === 401, `API со старой кукой: ${api.status}`);
    const page = await middleware(withCookie("/admin/leads", old));
    const location = page.headers.get("location") ?? "";
    ok(page.status === 307 && new URL(location).pathname === "/admin/login", `страница со старой кукой: ${page.status} ${location}`);
    ok(!(await verifySessionJwt(old)), "проверка сессии (getSession) приняла старую куку");
    ok((await login({ token: goodToken })).status === 401, "старый токен ещё принимается");
    const fresh = await login({ token: nextToken });
    ok(fresh.status === 200 && (await middleware(withCookie("/api/admin/leads", fresh.jwt))).status === 200, "новый токен не работает");
    console.log("после смены ADMIN_TOKEN_SHA256: старая кука → API 401, страница 307 → /admin/login; старый токен 401; новый 200");
  } finally {
    process.env.ADMIN_TOKEN_SHA256 = goodHash;
  }
  // сверка отпечатка стоит и в middleware, и в getSession
  ok(/verifySessionJwt\(/.test(read("src/middleware.ts")), "middleware не сверяет отпечаток");
  ok(/export async function getSession[\s\S]*verifySessionJwt\(/.test(read("src/lib/auth.ts")), "getSession не сверяет отпечаток");
  ok(/payload\.tfp === \(await tokenFingerprint\(hash\)\)/.test(read("src/lib/admin-session.ts")), "нет сверки отпечатка");
});

test("подделанная, чужая и просроченная кука не проходят", async () => {
  const { login } = setup();
  const jwt = (await login({ token: goodToken })).jwt;
  const [h, p, s] = jwt.split(".");
  const forgedPayload = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, "base64url").toString()), exp: 4102444800 })).toString("base64url");
  const none = Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url");
  for (const [name, value] of [["мусор", "abc"], ["изменённые данные", `${h}.${forgedPayload}.${s}`], ["alg none", `${none}.${p}.`], ["пусто", ""]] as const) {
    ok((await middleware(withCookie("/api/admin/leads", value))).status === 401, `${name}: пропущено`);
  }
  console.log("мусор, изменённые данные, alg none, пустая кука → 401");
});

test("все маршруты /api/admin/* без сессии отвечают 401", async () => {
  const apiDir = path.join(root, "src/app/api/admin");
  const files = (readdirSync(apiDir, { recursive: true }) as string[]).filter((f) => f.endsWith("route.ts")).map((f) => f.split(path.sep).join("/")).sort();
  ok(config.matcher.includes("/api/admin/:path*") && config.matcher.includes("/admin/:path*"), "middleware не покрывает админку");
  let checked = 0;
  const lines: string[] = [];
  for (const file of files) {
    if (file === "auth/route.ts") continue;
    const source = readFileSync(path.join(apiDir, file), "utf8");
    const methods = [...source.matchAll(/export (?:async function|const) (GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)].map((m) => m[1]);
    ok(methods.length > 0, `${file}: не найдено ни одного метода`);
    const url = "/api/admin/" + file.replace(/\/?route\.ts$/, "").replace(/\[[^\]]+\]/g, "1");
    for (const method of methods) {
      for (const [kind, cookie] of [["без куки", ""], ["мусорная кука", "x.y.z"]] as const) {
        const res = await middleware(withCookie(url, cookie, method));
        ok(res.status === 401, `${method} ${url} ${kind}: ${res.status}`);
      }
      checked++;
    }
    lines.push(`${methods.join(",").padEnd(22)} ${url} → 401`);
  }
  console.log(lines.join("\n"));
  console.log(`маршрутов ${files.length - 1}, пар «метод + адрес» ${checked}: все 401 без сессии`);
  ok(files.length - 1 >= 30 && checked >= files.length - 1, "обойдены не все маршруты");
  // страницы админки без сессии — на вход; страница входа открыта
  for (const page of ["/admin", "/admin/leads", "/admin/settings", "/admin/leads/1"]) {
    const res = await middleware(withCookie(page, ""));
    ok(res.status === 307 && new URL(res.headers.get("location")!).pathname === "/admin/login", `${page}: ${res.status}`);
  }
  ok((await middleware(withCookie("/admin/login", ""))).status === 200, "страница входа закрыта");
});

test("входа по логину и паролю в коде нет; поле токена одно", () => {
  const files = ["src/lib/auth.ts", "src/lib/admin-session.ts", "src/middleware.ts", "src/app/api/admin/auth/route.ts", "src/lib/db/seed.ts"];
  for (const file of files) {
    const code = read(file).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    ok(!/bcrypt|ADMIN_PASSWORD|passwordHash|username|adminUsers/i.test(code), `${file}: остался вход по паролю`);
  }
  ok(!/bcrypt/.test(read("package.json")), "bcryptjs остался в зависимостях");
  ok(/timingSafeEqual\(/.test(read("src/lib/auth.ts")), "нет timingSafeEqual");
  const page = read("src/app/(admin)/admin/login/page.tsx");
  ok((page.match(/<input\b/g) ?? []).length === 1, "на странице входа должно быть одно поле");
  ok(/type="password"/.test(page) && /autoComplete="current-password"/.test(page) && /Токен доступа/.test(page), "поле токена не того вида");
  ok(!/username|Логин|Пароль/.test(page), "на странице входа остались логин или пароль");
  // токен не печатается: в коде входа нет вывода в журнал вовсе
  for (const file of ["src/lib/auth.ts", "src/lib/admin-session.ts", "src/middleware.ts", "src/app/api/admin/auth/route.ts", "src/app/(admin)/admin/login/page.tsx"]) {
    ok(!/console\./.test(read(file)), `${file}: есть вывод в журнал`);
  }
  ok(/admin_users/.test(read("src/lib/db/schema.ts")), "таблица admin_users пропала из схемы");
  console.log("кода входа по паролю нет; одно поле type=password autocomplete=current-password; вывода в журнал в коде входа нет");
});

test("npm start слушает только 127.0.0.1", () => {
  const start = JSON.parse(read("package.json")).scripts.start as string;
  ok(/^next start\b.*(-H|--hostname) 127\.0\.0\.1\b/.test(start), `start: ${start}`);
  console.log(`start: ${start}`);
});
