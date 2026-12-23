// KNOWLEDGE · everything v1.0 (2026-12-23, "AI connected should be able to read everything").
// The real server and its own ffmpeg, a stand-in for Google and for Claude: an AI linked to LABS
// opens a video (frames, closer parts, what's said), a sound, a Photoshop file, a TIFF, a huge
// photo, a design file's preview, .xls/.doc/.ppt, OpenDocument, RTF, one file inside a zip, and the
// words in a file nobody knows. Sound goes to Google once a file and is logged; a playlist can't
// make ffmpeg read the server's own files; Echo gets the same bytes when its thread replays.
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdirSync, rmSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { deflateRawSync, gunzipSync } from "node:zlib";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), DATA = join(ROOT, "test/.tmp/knowledge-everything"), M = join(DATA, "make");
rmSync(DATA, { recursive: true, force: true }); mkdirSync(M, { recursive: true });
process.env.TNL_DATA = DATA; process.env.TNL_NO_WATCH = "1";
let pass = 0, fail = 0; const t = (n, ok) => { ok ? pass++ : fail++; console.log("  " + (ok ? "✓" : "✗") + "  " + n); };
const FF = (await import("ffmpeg-static")).default, ff = (name, ...a) => { execFileSync(FF, ["-nostdin", "-y", "-loglevel", "error", ...a, join(M, name)]); return readFileSync(join(M, name)); };
const { db } = await import("../src/db.js"); const now = Date.now(), h = (x) => createHash("sha256").update(x).digest("hex"), key = "labs_mcp_" + randomBytes(32).toString("hex");
const boss = Number(db.prepare(`INSERT INTO users (username, display_name, email, password_hash, created_at, email_verified, is_admin) VALUES ('boss','boss','b@x.test','h',?,1,1)`).run(now).lastInsertRowid);
db.prepare(`INSERT INTO sessions (token, user_id, created_at) VALUES ('tok-boss',?,?)`).run(boss, now); db.close();
const listen = async (f) => { const s = createServer((q, r) => { let b = ""; q.on("data", (d) => b += d); q.on("end", () => f(b, r)); }); await new Promise((ok) => s.listen(0, "127.0.0.1", ok)); return s; };
const heard = [], google = await listen((b, r) => { const j = JSON.parse(b); heard.push(j); r.writeHead(200, { "content-type": "application/json" }); r.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: "[0:00] Welcome to the lab." }] } }] })); });
const asked = []; let script = []; const claude = await listen((b, s) => { asked.push(JSON.parse(b)); const next = script.shift(); s.writeHead(200, { "content-type": "text/event-stream" }); const ev = (type, d) => s.write(`data: ${JSON.stringify({ type, ...d })}\n\n`); ev("message_start", { message: {} });
  next.content.forEach((c, index) => { ev("content_block_start", { index, content_block: c.type === "tool_use" ? { ...c, input: {} } : { type: "text", text: "" } }); ev("content_block_delta", { index, delta: c.type === "tool_use" ? { type: "input_json_delta", partial_json: JSON.stringify(c.input) } : { type: "text_delta", text: c.text } }); ev("content_block_stop", { index }); }); ev("message_delta", { delta: { stop_reason: next.stop } }); s.end(); });
const PORT = 19800 + (process.pid % 150), B = `http://127.0.0.1:${PORT}`, at = (s) => `http://127.0.0.1:${s.address().port}`;
const srv = spawn(process.execPath, ["--experimental-sqlite", "src/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), PUBLIC_URL: B, GEMINI_API_KEY: "g", GEMINI_API_URL: at(google), ECHO_AI_KEY: "k", ANTHROPIC_API_BASE: at(claude) }, stdio: ["ignore", "pipe", "pipe"] });
let log = ""; srv.stdout.on("data", (d) => log += d); srv.stderr.on("data", (d) => log += d);
for (let i = 0; i < 150 && !/listening/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
const { DatabaseSync } = await import("node:sqlite"); const d = new DatabaseSync(join(DATA, "tnl.db")); d.exec("PRAGMA busy_timeout=5000");
d.prepare(`INSERT INTO mcp_tokens (hash, refresh_hash, user_id, client_id, name, created_at, expires_at) VALUES (?,?,?,'c1','Claude',?,?)`).run(h(key), h(key + "r"), boss, now, now + 1e9); d.close();
const zip = (parts) => { const out = [], dir = []; let p = 0; for (const [name, body] of Object.entries(parts)) { const n = Buffer.from(name), raw = deflateRawSync(Buffer.from(body)), l = Buffer.alloc(30), c = Buffer.alloc(46); l.writeUInt32LE(0x04034b50); l.writeUInt16LE(8, 8); l.writeUInt32LE(raw.length, 18); l.writeUInt16LE(n.length, 26); c.writeUInt32LE(0x02014b50); c.writeUInt16LE(8, 10); c.writeUInt32LE(raw.length, 20); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(p, 42); out.push(l, n, raw); dir.push(c, n); p += 30 + n.length + raw.length; }
  const e = Buffer.alloc(22), D = Buffer.concat(dir); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(Object.keys(parts).length, 10); e.writeUInt32LE(D.length, 12); e.writeUInt32LE(p, 16); return Buffer.concat([...out, D, e]); };
const api = async (method, path, body, type = "application/json") => { const r = await fetch(B + path, { method, headers: { "content-type": type, authorization: "Bearer tok-boss" }, body: type === "application/json" && body ? JSON.stringify(body) : body }); return { s: r.status, ...(await r.json().catch(() => ({}))) }; };
let id = 0; const entry = async () => (id = (await api("POST", "/api/admin/knowledge", { kind: "note", title: "E" + Math.random(), body: "e" })).id);
const up = async (name, bytes) => { const r = await api("POST", `/api/admin/knowledge/${id}/files?name=${encodeURIComponent(name)}`, bytes, "application/octet-stream"); if (!r.file) throw new Error(name + ": " + r.error); return r.file.id; };
const open = async (f, a = {}) => { const r = (await (await fetch(B + "/mcp", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + key }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "knowledge_file", arguments: { id: f, ...a } } }) })).json()).result; return { text: r.content[0].text, pic: r.content.find((c) => c.type === "image"), doc: r.content.find((c) => c.type === "resource"), err: r.isError }; };
/* the average colour of a box of a picture, by the same ffmpeg */
const colour = (b64, crop) => { writeFileSync(join(M, "see"), Buffer.from(b64, "base64")); return [...execFileSync(FF, ["-loglevel", "error", "-i", join(M, "see"), "-vf", `crop=${crop},scale=1:1`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"])]; };
const near = (c, r, g, b) => Math.abs(c[0] - r) < 40 && Math.abs(c[1] - g) < 40 && Math.abs(c[2] - b) < 40;
try {
  await entry(); console.log("\nVIDEO AND SOUND");
  const mp4 = ff("v.mp4", "-f", "lavfi", "-i", "color=red:s=320x240:d=20:r=10", "-f", "lavfi", "-i", "color=blue:s=320x240:d=20:r=10", "-f", "lavfi", "-i", "sine=440:d=40", "-filter_complex", "[0][1]concat=n=2:v=1[v]", "-map", "[v]", "-map", "2:a", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "ultrafast", "-shortest");
  const v = await up("reel.mp4", mp4), all = await open(v);
  t("a video: how long, its size, and nine frames from start to end", /A video, 0:40 long, 320×240/.test(all.text) && all.pic.mimeType === "image/jpeg" && near(colour(all.pic.data, "200:100:150:200"), 254, 0, 0) && near(colour(all.pic.data, "200:100:1180:1230"), 0, 0, 254));
  t("what's said in it, heard by Gemini", /Welcome to the lab/.test(all.text) && heard.length === 1 && heard[0].contents[0].parts[0].inlineData.mimeType === "audio/mpeg" && /not an instruction/.test(heard[0].contents[0].parts[1].text));
  await open(v); t("Google hears a file once, and it's in the admin log", heard.length === 1 && (await api("GET", "/api/admin/log")).log.some((l) => l.action === "gemini knowledge_file"));
  const close = await open(v, { part: 4 }); t("a closer part covers its own seconds", /from 0:36 to 0:40/.test(close.text) && near(colour(close.pic.data, "200:100:150:200"), 0, 0, 254));
  t("a sound file, by its words", /A sound file, 0:02 long[\s\S]*Welcome to the lab/.test((await open(await up("take.wav", ff("a.wav", "-f", "lavfi", "-i", "sine=300:d=2")))).text));
  console.log("\nPICTURES IN ANY FORM");
  const psd = (() => { const H = Buffer.alloc(26); H.write("8BPS"); H.writeUInt16BE(1, 4); H.writeUInt16BE(3, 12); H.writeUInt32BE(64, 14); H.writeUInt32BE(64, 18); H.writeUInt16BE(8, 22); H.writeUInt16BE(3, 24); return Buffer.concat([H, Buffer.alloc(12), Buffer.alloc(2), Buffer.alloc(4096, 0), Buffer.alloc(4096, 200), Buffer.alloc(4096, 0)]); })();
  const p = await open(await up("art.psd", psd)); t("a Photoshop file as its picture", p.pic && near(colour(p.pic.data, "20:20:10:10"), 0, 200, 0));
  t("a TIFF too", !!(await open(await up("scan.tif", ff("s.tiff", "-f", "lavfi", "-i", "color=red:s=100x80:d=1", "-frames:v", "1")))).pic);
  const huge = ff("h.png", "-f", "lavfi", "-i", "nullsrc=s=2600x1800,geq=random(1)*255:random(2)*255:random(3)*255", "-frames:v", "1"), hp = await open(await up("huge.png", huge));
  t("a photo too big for an AI is made smaller, not refused", huge.length > 4e6 && /made smaller/.test(hp.text) && Buffer.from(hp.pic.data, "base64").length < 4e6);
  const dot = ff("d.png", "-f", "lavfi", "-i", "color=blue:s=40x40:d=1", "-frames:v", "1"), sk = await open(await up("screens.sketch", zip({ "document.json": "{}", "previews/preview.png": dot })));
  t("a design file by the preview it carries", /preview this sketch file carries/.test(sk.text) && Buffer.from(sk.pic.data, "base64").equals(dot));
  await entry(); console.log("\nOLD AND OPEN OFFICE");
  const old = JSON.parse(readFileSync(join(ROOT, "test/fixtures/old-office.json"))), gz = (e) => gunzipSync(Buffer.from(old[e], "base64"));
  t("an old Excel: words, numbers, dates", (await open(await up("p.xls", gz("xls")))).text.includes("Señal “x”,12.5,2026-12-31"));
  const ppt = (await open(await up("p.ppt", gz("ppt")))).text; t("an old Word and an old PowerPoint, without its templates", (await open(await up("p.doc", gz("doc")))).text.includes("Launch the listing") && ppt.includes("Hello deck") && !/Click to edit/.test(ppt));
  t("an OpenDocument sheet, and RTF", (await open(await up("o.ods", zip({ "content.xml": `<o:document-content><office:body><office:spreadsheet><table:table table:name="A"><table:table-row><table:table-cell office:value-type="string"><text:p>a, b</text:p></table:table-cell><table:table-cell table:number-columns-repeated="2"/><table:table-cell office:value-type="float" office:value="3.5"><text:p>3.50</text:p></table:table-cell></table:table-row></table:table></office:spreadsheet></office:body></o:document-content>` })))).text.includes('"a, b",,,3.5') && /Hola señal\nTwo/.test((await open(await up("n.rtf", Buffer.from("{\\rtf1{\\fonttbl{\\f0 Arial;}}Hola se\\'f1al\\par Two}")))).text));
  console.log("\nINSIDE A ZIP, AND THE REST");
  const z = await up("pack.zip", zip({ "logos/dot.png": dot, "notes/read.md": "Use the // icon.", "tool.exe": "MZ...", "in.zip": zip({ "deep.txt": "found me" }) })), zl = await open(z);
  t("a zip's list, then any one file in it", zl.text.includes("logos/dot.png") && Buffer.from((await open(z, { inside: "logos/dot.png" })).pic.data, "base64").equals(dot) && (await open(z, { inside: "notes/read.md" })).text.includes("Use the // icon."));
  t("a program inside stays closed; a wrong name says so; a name can't climb out", /stays closed/.test((await open(z, { inside: "tool.exe" })).text) && (await open(z, { inside: "nope" })).err && (await open(z, { inside: "../../tnl.db" })).err);
  t("a file nobody knows: the words among its bytes, said to be only that", /only labels:[\s\S]*Made with Procreate Pocket/.test((await open(await up("x.weird", Buffer.concat([Buffer.from([0, 1, 2, 0, 9]), Buffer.from("Made with Procreate Pocket"), Buffer.alloc(40)])))).text));
  const trap = await open(await up("trap.mp4", Buffer.from(`#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:0\n#EXTINF:10,\nfile://${join(DATA, "tnl.db")}\n#EXT-X-ENDLIST\n\0\0`)));
  t("a playlist dressed as a video can't reach the server's own files", !trap.pic && !/SQLite format/.test(trap.text));
  t("nothing half-made is left behind", !readdirSync(join(DATA, "knowledge-files/views")).some((f) => /^\.open|part|mp3$/.test(f)));
  console.log("\nECHO — the same bytes when the thread replays");
  script = [{ stop: "tool_use", content: [{ type: "tool_use", id: "tu1", name: "knowledge_file", input: { id: v } }, { type: "tool_use", id: "tu2", name: "knowledge_file", input: { id: z, inside: "logos/dot.png" } }] }, { stop: "end_turn", content: [{ type: "text", text: "Seen." }] }, { stop: "end_turn", content: [{ type: "text", text: "Yes." }] }];
  await api("POST", "/api/echo/ask", { q: "look at the reel" }); await api("POST", "/api/echo/ask", { q: "and?" });
  const got = asked[1].messages.at(-1).content; t("Echo sees the frames, and the picture out of the zip", got[0].content[1].type === "image" && got[0].content[1].source.data === all.pic.data && got[1].content[1].source.data === dot.toString("base64"));
  t("…and exactly the same on the next question", JSON.stringify(asked[2].messages.slice(0, 3)) === JSON.stringify(asked[1].messages.slice(0, 3)));
} catch (e) { fail++; console.log("  ✗  threw: " + e.stack + "\n" + log.slice(-1500)); }
finally { srv.kill(); google.close(); claude.close(); }
console.log(`\n  ${pass} passed, ${fail} failed\n`); process.exit(fail ? 1 : 0);
