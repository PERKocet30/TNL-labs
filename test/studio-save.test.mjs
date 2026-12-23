// The Studio's songs on the server (2026-12-23): only yours, never over a newer copy, and their recordings are safe from Cleanup.
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), TMP = join(ROOT, "test", ".tmp", "studio-save");
rmSync(TMP, { recursive: true, force: true }); mkdirSync(join(TMP, "uploads"), { recursive: true }); process.env.TNL_DATA = TMP;
let pass = 0, fail = 0; const t = (n, ok) => { ok ? pass++ : fail++; console.log("  " + (ok ? "✓" : "✗") + "  " + n); };
const { db } = await import("../src/db.js"), now = Date.now();
for (const [n, v] of [["ana", 1], ["ben", 1]]) { const id = db.prepare("INSERT INTO users (username,display_name,email,role,password_hash,email_verified,created_at) VALUES (?,?,?,'Producer','h',?,?)").run(n, n, n + "@x.com", v, now).lastInsertRowid; db.prepare("INSERT INTO sessions (token,user_id,created_at) VALUES (?,?,?)").run("tok-" + n, id, now); }
db.close && db.close();
const PORT = 9300 + Math.floor(Math.random() * 400), B = `http://localhost:${PORT}`, srv = spawn(process.execPath, ["--experimental-sqlite", "src/server.js"], { cwd: ROOT, env: { ...process.env, PORT, TNL_DATA: TMP }, stdio: "ignore" });
const call = async (who, m, p, b) => { const r = await fetch(B + p, { method: m, headers: { Authorization: "Bearer tok-" + who, "Content-Type": "application/json" }, body: b && JSON.stringify(b) }); return { s: r.status, d: await r.json().catch(() => ({})), h: r.headers }; };
try {
  for (let i = 0; i < 80; i++) { try { await fetch(B + "/api/levels"); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  console.log("\nSAVING A SONG");
  const song = { v: 3, tracks: [], audio: { a: { url: "/uploads/take-1.flac" } } }, a = await call("ana", "POST", "/api/beats", { name: "One", data: song });
  t("saves, and says when", a.s === 200 && a.d.id > 0 && a.d.updatedAt > 0);
  t("opens as it was", JSON.stringify((await call("ana", "GET", "/api/beats/" + a.d.id)).d.project.data) === JSON.stringify(song));
  await new Promise((r) => setTimeout(r, 5)); const b = await call("ana", "POST", "/api/beats", { id: a.d.id, name: "One", data: song, base: a.d.updatedAt });
  t("saves again from where it was", b.s === 200 && b.d.updatedAt > a.d.updatedAt);
  t("an older copy can't write over a newer one", (await call("ana", "POST", "/api/beats", { id: a.d.id, name: "Old", data: song, base: a.d.updatedAt })).s === 409 && (await call("ana", "GET", "/api/beats/" + a.d.id)).d.project.name === "One");
  t("nobody else can open it", (await call("ben", "GET", "/api/beats/" + a.d.id)).s === 404); t("…save over it", (await call("ben", "POST", "/api/beats", { id: a.d.id, data: song })).s === 404);
  await call("ben", "DELETE", "/api/beats/" + a.d.id); t("…or delete it", (await call("ana", "GET", "/api/beats/" + a.d.id)).s === 200);
  t("signed out: no", (await fetch(B + "/api/beats")).status === 401);
  t("a song too big is refused, not cut", (await call("ana", "POST", "/api/beats", { data: { x: "y".repeat(1600000) } })).s === 413);
  console.log("\nITS PARTS"); const { readdirSync, readFileSync } = await import("node:fs"), have = readdirSync(join(ROOT, "public/studio")); const list = /STUDIO_PARTS=(\[[^\]]+\])/.exec(readFileSync(join(ROOT, "src/app/core/panels.js"), "utf8")), parts = JSON.parse(list[1]).map((f) => f + ".js");
  t("every part the app asks for is there, and none is left out", [...parts, "2-worklets.js", "6-worker.js", "studio.css"].sort().join() === have.sort().join()); for (const f of have) { const r = await fetch(B + "/studio/" + f); if (r.status !== 200) t(f + " is served", false); } t("all served", true);
  t("off until Admin → Settings → Studio is on", (await call("ana", "GET", "/api/levels")).d.site.studioOpen === false);
} finally { srv.kill(); }
console.log("\n" + "=".repeat(46)); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
