// KNOWLEDGE · files v1.0 (2026-12-22): the real files kept with an entry. The real
// server against a throwaway database, with a stand-in for Claude: only the owner
// adds or reads them (not signed out, a member, a Mod or a connector); the type is
// what the bytes say; the bytes come back the same, never as a page and never from
// /uploads; members' Echo and the export never carry them; taking one off keeps it;
// Echo opens one, is sent the real bytes (the same again when the thread replays),
// and the file sits under its answer.
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdirSync, rmSync, readdirSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), DATA = join(ROOT, "test/.tmp/knowledge-files");
rmSync(DATA, { recursive: true, force: true }); mkdirSync(DATA, { recursive: true });
process.env.TNL_DATA = DATA; process.env.TNL_NO_WATCH = "1";
let pass = 0, fail = 0; const t = (n, ok) => { ok ? pass++ : fail++; console.log("  " + (ok ? "✓" : "✗") + "  " + n); };
const { db } = await import("../src/db.js"); const now = Date.now();
const U = (n, a) => { const id = Number(db.prepare(`INSERT INTO users (username, display_name, email, password_hash, created_at, email_verified, is_admin) VALUES (?,?,?,?,?,1,?)`).run(n, n, n + "@x.test", "h", now, a).lastInsertRowid); db.prepare(`INSERT INTO sessions (token, user_id, created_at) VALUES (?,?,?)`).run("tok-" + n, id, now); return id; };
U("boss", 1); U("ana", 0); const mo = U("mo", 0);
db.close();
const seen = []; let script = [];
const claude = createServer((q, s) => { let b = ""; q.on("data", (d) => b += d); q.on("end", () => {
  seen.push(JSON.parse(b)); const next = script.shift(); s.writeHead(200, { "content-type": "text/event-stream" });
  const ev = (type, d) => s.write(`data: ${JSON.stringify({ type, ...d })}\n\n`); ev("message_start", { message: {} });
  next.content.forEach((c, index) => { ev("content_block_start", { index, content_block: c.type === "tool_use" ? { ...c, input: {} } : { type: "text", text: "" } }); ev("content_block_delta", { index, delta: c.type === "tool_use" ? { type: "input_json_delta", partial_json: JSON.stringify(c.input) } : { type: "text_delta", text: c.text } }); ev("content_block_stop", { index }); });
  ev("message_delta", { delta: { stop_reason: next.stop } }); s.end(); }); });
await new Promise((r) => claude.listen(0, "127.0.0.1", r));
const PORT = 19050 + (process.pid % 200), B = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, ["--experimental-sqlite", "src/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), PUBLIC_URL: B, ECHO_AI_KEY: "k", GEMINI_API_KEY: "", ANTHROPIC_API_BASE: `http://127.0.0.1:${claude.address().port}` }, stdio: ["ignore", "pipe", "pipe"] });
let log = ""; srv.stdout.on("data", (d) => log += d); srv.stderr.on("data", (d) => log += d);
for (let i = 0; i < 150 && !/listening/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
const H = (tok) => (tok ? { authorization: "Bearer " + tok } : {});
const call = async (tok, method, path, body) => { const r = await fetch(B + path, { method, headers: { "content-type": "application/json", ...H(tok) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const A = (m, p, b) => call("tok-boss", m, p, b);
const up = async (tok, id, name, bytes) => { const r = await fetch(`${B}/api/admin/knowledge/${id}/files?name=${encodeURIComponent(name)}`, { method: "POST", headers: { "content-type": "application/octet-stream", ...H(tok) }, body: bytes }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const down = async (tok, id) => { const r = await fetch(`${B}/api/admin/knowledge/files/${id}`, { headers: H(tok) }); return { s: r.status, h: r.headers, b: Buffer.from(await r.arrayBuffer()) }; };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const SVG = Buffer.from(`<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><path d="M0 0H2V2Z"/></svg>`);
const PDF = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(3000, 32)]);
const ZIP = (() => { const n = Buffer.from("logos/mark.svg"), l = Buffer.alloc(30), c = Buffer.alloc(46), e = Buffer.alloc(22); l.writeUInt32LE(0x04034b50); l.writeUInt16LE(n.length, 26); c.writeUInt32LE(0x02014b50); c.writeUInt16LE(n.length, 28); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(1, 8); e.writeUInt16LE(1, 10); e.writeUInt32LE(46 + n.length, 12); e.writeUInt32LE(30 + n.length, 16); return Buffer.concat([l, n, c, n, e]); })();
try {
  const id = (await A("POST", "/api/admin/knowledge", { kind: "note", title: "Zebra logo", body: "The zebra logo files." })).j.id;
  const entry = async (q = "") => (await A("GET", `/api/admin/knowledge?id=${id}${q}`)).j.entries[0];
  console.log("\nATTACH — what the bytes say, for the owner only");
  const png = await up("tok-boss", id, "mark.png", PNG), svg = await up("tok-boss", id, "../../evil/mark.svg", SVG), pdf = await up("tok-boss", id, "Guide – v2.pdf", PDF), zip = await up("tok-boss", id, "pack.zip", ZIP);
  t("a photo, an SVG, a PDF and a ZIP go on", [png, svg, pdf, zip].every((r) => r.s === 200) && [png, svg, pdf, zip].map((r) => r.j.file.kind).join() === "image,svg,pdf,zip");
  t("a path in the name is dropped", svg.j.file.name === "mark.svg");
  t("the ending follows the bytes: a PNG called .html is saved as .png", (await up("tok-boss", id, "x.html", PNG)).j.file.name === "x.html.png");
  t("a page dressed as an SVG, a script as a photo, a zip as a photo and a program are refused", (await up("tok-boss", id, "a.svg", Buffer.from("<html><svg></svg></html>"))).s === 400 && (await up("tok-boss", id, "a.png", Buffer.from("alert(1)"))).s === 400 && (await up("tok-boss", id, "a.png", ZIP)).s === 400 && (await up("tok-boss", id, "a.exe", Buffer.from("MZ....."))).s === 400 && (await up("tok-boss", id, "notes.txt", Buffer.from("MZ\0\0"))).s === 400);
  t("an empty file, and an entry that isn't there, are refused", (await up("tok-boss", id, "a.png", Buffer.alloc(0))).s === 400 && (await up("tok-boss", 999999, "a.png", PNG)).s === 404);
  t("over 50MB is refused, and nothing half-sent is left behind", (await up("tok-boss", id, "big.png", Buffer.concat([PNG, Buffer.alloc(50 * 1024 * 1024)])).catch(() => ({ s: 413 }))).s === 413 && !readdirSync(join(DATA, "knowledge-files")).some((f) => f.startsWith(".part")));
  t("signed out, a member and the wrong key can't add or read", (await up(null, id, "a.png", PNG)).s === 401 && (await up("tok-ana", id, "a.png", PNG)).s === 403 && (await down(null, png.j.file.id)).s === 401 && (await down("tok-ana", png.j.file.id)).s === 403 && (await down("labs_mcp_" + "0".repeat(64), png.j.file.id)).s === 401);
  { const { DatabaseSync } = await import("node:sqlite"); const d = new DatabaseSync(join(DATA, "tnl.db")); d.exec("PRAGMA busy_timeout=3000"); d.prepare("UPDATE users SET is_mod = 1 WHERE id = ?").run(mo); d.close(); }
  t("neither can a Mod", (await up("tok-mo", id, "a.png", PNG)).s === 403 && (await down("tok-mo", png.j.file.id)).s === 403 && (await call("tok-mo", "DELETE", `/api/admin/knowledge/files/${png.j.file.id}`)).s === 403);
  t("Echo takes a PNG attached in chat too (it refused every one)", (await A("POST", "/api/echo/attach", { name: "a.png", data: "data:image/png;base64," + PNG.toString("base64") })).s === 200);
  console.log("\nBACK OUT — the same bytes, never a page, never public");
  const got = await down("tok-boss", svg.j.file.id), gp = await down("tok-boss", pdf.j.file.id);
  t("byte for byte", got.b.equals(SVG) && gp.b.equals(PDF) && (await down("tok-boss", zip.j.file.id)).b.equals(ZIP));
  t("as a download, sandboxed, not cached", /^attachment/.test(got.h.get("content-disposition")) && /sandbox/.test(got.h.get("content-security-policy")) && got.h.get("x-content-type-options") === "nosniff" && /no-store/.test(got.h.get("cache-control")));
  t("a name with an accent or a dash survives", /filename\*=UTF-8''Guide%20%E2%80%93%20v2\.pdf/.test(gp.h.get("content-disposition")));
  const disk = readdirSync(join(DATA, "knowledge-files"));
  t("not in uploads, and /uploads doesn't serve it", !readdirSync(join(DATA, "uploads")).some((f) => disk.includes(f)) && (await Promise.all(disk.map((f) => fetch(`${B}/uploads/${f}`)))).every((r) => r.status === 404) && (await fetch(`${B}/uploads/..%2fknowledge-files%2f${disk[0]}`)).status !== 200);
  t("the entry lists its files, without where they sit", (await entry()).files.length === 5 && Object.keys((await entry()).files[0]).join() === "id,name,kind,bytes,at");
  const ex = await (await fetch(B + "/api/admin/knowledge/export", { headers: H("tok-boss") })).text();
  t("the export stays words only", !/Guide – v2\.pdf/.test(ex));
  await A("PATCH", "/api/admin/settings", { echoOpen: "1" });
  t("members' Echo never names a file", !/mark\.svg|pack\.zip/.test(JSON.stringify((await call("tok-ana", "POST", "/api/echo/ask", { q: "zebra logo" })).j)));
  console.log("\nTAKE OFF — kept, and it can come back");
  const x = (await entry()).files.find((f) => f.name === "x.html.png");
  await A("DELETE", `/api/admin/knowledge/files/${x.id}`);
  t("it leaves the entry and waits beside it", (await entry()).files.length === 4 && (await entry()).filesOff[0].id === x.id);
  t("…and comes back", (await A("POST", `/api/admin/knowledge/files/${x.id}/back`)).s === 200 && (await entry()).files.length === 5);
  for (let i = 0; i < 7; i++) await up("tok-boss", id, `n${i}.png`, PNG);
  t("12 an entry, no more", (await entry()).files.length === 12 && (await up("tok-boss", id, "13.png", PNG)).s === 400);
  t("it's in the admin log", (await A("GET", "/api/admin/log")).j.log.some((l) => /knowledge.*files/.test(l.action) && l.by === "boss"));
  console.log("\nECHO OPENS ONE — the real bytes, and the file under its answer");
  const use = (i, n) => ({ type: "tool_use", id: "tu_" + n, name: "knowledge_file", input: { id: i } });
  script = [{ stop: "tool_use", content: [use(png.j.file.id, 1), use(svg.j.file.id, 2), use(zip.j.file.id, 3), use(pdf.j.file.id, 4), use(999999, 5)] }, { stop: "end_turn", content: [{ type: "text", text: "Here they are." }] }, { stop: "end_turn", content: [{ type: "text", text: "Yes." }] }];
  const turn = (await A("POST", "/api/echo/ask", { q: "send me the zebra logo" })).j.turn;
  t("Echo carries the list of files by number", seen[0].system[1].text.includes(`- file ${png.j.file.id}: mark.png (image), with #${id} Zebra logo`) && seen[0].tools.some((x) => x.name === "knowledge_file"));
  const back = seen[1].messages.at(-1).content, by = (n) => back.find((b) => b.tool_use_id === "tu_" + n);
  t("it sees the photo and the PDF themselves", by(1).content[1].type === "image" && by(1).content[1].source.data === PNG.toString("base64") && by(4).content[1].type === "document" && by(4).content[1].source.data === PDF.toString("base64"));
  t("an SVG as its source, a ZIP as what's inside, a wrong number as an error", by(2).content.includes("M0 0H2V2Z") && by(3).content.includes("logos/mark.svg") && by(5).is_error === true);
  t("the files sit under the answer, once each", turn.kept.map((f) => f.name).join() === "mark.png,mark.svg,pack.zip,Guide – v2.pdf" && (await A("GET", "/api/echo")).j.turns[0].kept.length === 4);
  await A("DELETE", `/api/admin/knowledge/files/${png.j.file.id}`); await A("POST", "/api/echo/ask", { q: "is that the one?" });
  t("the next question replays the very same bytes, even once it's taken off", JSON.stringify(seen[2].messages.slice(0, 3)) === JSON.stringify(seen[1].messages.slice(0, 3)));
  t("…but it's no longer handed over", !(await A("GET", "/api/echo")).j.turns[0].kept.some((f) => f.name === "mark.png"));
} catch (e) { fail++; console.log("  ✗  threw: " + e.stack + "\n" + log.slice(-1500)); }
finally { srv.kill(); claude.close(); }
console.log(`\n  ${pass} passed, ${fail} failed\n`); process.exit(fail ? 1 : 0);
