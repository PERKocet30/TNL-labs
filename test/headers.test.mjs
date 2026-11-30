// Browser safety headers v1.1 (2026-11-29, the roadmap's security week):
// no framing by other sites, the server doesn't say what it runs on, and
// only LABS's own addresses may call the API from a browser. The
// connector's doors and /uploads stay open on purpose.
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(ROOT, "test/.tmp/headers");
rmSync(DATA, { recursive: true, force: true }); mkdirSync(join(DATA, "uploads"), { recursive: true });
writeFileSync(join(DATA, "uploads", "h.jpg"), "x");
let pass = 0, fail = 0;
const t = (n, ok) => { ok ? pass++ : fail++; console.log("  " + (ok ? "✓" : "✗") + "  " + n); };

const PORT = 19400 + (process.pid % 200), B = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, ["--experimental-sqlite", "src/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), TNL_DATA: DATA, CANONICAL_HOST: "" }, stdio: ["ignore", "pipe", "pipe"] });
let log = ""; srv.stdout.on("data", (d) => log += d); srv.stderr.on("data", (d) => log += d);
for (let i = 0; i < 100 && !/listening/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
const get = (path, origin, method = "GET", extra = {}) => fetch(B + path, { method, headers: { ...(origin ? { Origin: origin } : {}), ...extra } });
const acao = (r) => r.headers.get("access-control-allow-origin");

try {
  console.log("\nEVERY ANSWER");
  for (const path of ["/", "/api/address"]) {
    const r = await get(path);
    t(`${path}: can't be framed by another site`, r.headers.get("x-frame-options") === "SAMEORIGIN" && /frame-ancestors 'self'/.test(r.headers.get("content-security-policy") || ""));
    t(`${path}: doesn't say what the server runs on`, !r.headers.get("x-powered-by"));
    t(`${path}: still nosniff and the referrer rule`, r.headers.get("x-content-type-options") === "nosniff" && r.headers.get("referrer-policy") === "strict-origin-when-cross-origin");
  }

  console.log("\nWHO MAY CALL THE API FROM A BROWSER");
  for (const o of ["https://tnllabs.com", "https://labs.tnllabs.com", "https://www.tnllabs.com", "http://localhost:8787"])
    t(`${o} may`, acao(await get("/api/address", o)) === o);
  for (const o of ["https://evil.example", "https://tnllabs.com.evil.example", "https://eviltnllabs.com", "http://tnllabs.com", "null"])
    t(`${o} may not`, !acao(await get("/api/address", o)));
  const pre = await get("/api/auth/login", "https://evil.example", "OPTIONS", { "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,content-type" });
  t("a stranger's preflight gets no permission", !acao(pre));
  const ok = await get("/api/auth/login", "https://tnllabs.com", "OPTIONS", { "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,content-type" });
  t("LABS's own preflight does", acao(ok) === "https://tnllabs.com" && /authorization/i.test(ok.headers.get("access-control-allow-headers") || ""));
  t("no Origin at all (the app itself, a server) still gets an answer", (await get("/api/address")).status === 200);

  console.log("\nLEFT OPEN ON PURPOSE");
  t("the connector's discovery answers any site", !!acao(await get("/.well-known/oauth-authorization-server", "https://claude.ai")));
  t("…and so does /mcp", !!acao(await get("/mcp", "https://claude.ai")));
  t("uploads stay fetchable for previews", acao(await get("/uploads/h.jpg", "https://evil.example")) === "*");
} finally { srv.kill(); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
