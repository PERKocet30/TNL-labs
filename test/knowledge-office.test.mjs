// KNOWLEDGE · office v1.0 (2026-12-23, "can spreadsheets be added? Optimize for all file types").
// The real server: any kind of file but a program is kept and comes back byte for byte; Claude (by
// its connector key) reads a spreadsheet's rows, a Word file's words, a deck's slides, code and old
// Windows text; a long sheet comes in parts to its very end; a locked, damaged or booby-trapped
// file is kept and says it couldn't be read, and the server stays up.
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdirSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { deflateRawSync } from "node:zlib";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), DATA = join(ROOT, "test/.tmp/knowledge-office");
rmSync(DATA, { recursive: true, force: true }); mkdirSync(DATA, { recursive: true });
process.env.TNL_DATA = DATA; process.env.TNL_NO_WATCH = "1";
let pass = 0, fail = 0; const t = (n, ok) => { ok ? pass++ : fail++; console.log("  " + (ok ? "✓" : "✗") + "  " + n); };
const { db } = await import("../src/db.js"); const now = Date.now(), h = (x) => createHash("sha256").update(x).digest("hex"), key = "labs_mcp_" + randomBytes(32).toString("hex");
const boss = Number(db.prepare(`INSERT INTO users (username, display_name, email, password_hash, created_at, email_verified, is_admin) VALUES ('boss','boss','b@x.test','h',?,1,1)`).run(now).lastInsertRowid);
db.prepare(`INSERT INTO sessions (token, user_id, created_at) VALUES ('tok-boss',?,?)`).run(boss, now); db.close();
const PORT = 19550 + (process.pid % 200), B = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, ["--experimental-sqlite", "src/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), PUBLIC_URL: B }, stdio: ["ignore", "pipe", "pipe"] });
let log = ""; srv.stdout.on("data", (d) => log += d); srv.stderr.on("data", (d) => log += d);
for (let i = 0; i < 150 && !/listening/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
const { DatabaseSync } = await import("node:sqlite"); const d = new DatabaseSync(join(DATA, "tnl.db")); d.exec("PRAGMA busy_timeout=5000");
d.prepare(`INSERT INTO mcp_tokens (hash, refresh_hash, user_id, client_id, name, created_at, expires_at) VALUES (?,?,?,'c1','Claude',?,?)`).run(h(key), h(key + "r"), boss, now, now + 1e9); d.close();
const zip = (parts) => { const out = [], dir = []; let at = 0;
  for (const [name, body] of Object.entries(parts)) { const n = Buffer.from(name), raw = Buffer.isBuffer(body) ? body : deflateRawSync(Buffer.from(body)), l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50); l.writeUInt16LE(8, 8); l.writeUInt32LE(raw.length, 18); l.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50); c.writeUInt16LE(8, 10); c.writeUInt32LE(raw.length, 20); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    out.push(l, n, raw); dir.push(c, n); at += 30 + n.length + raw.length; }
  const e = Buffer.alloc(22), D = Buffer.concat(dir); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(Object.keys(parts).length, 10); e.writeUInt32LE(D.length, 12); e.writeUInt32LE(at, 16); return Buffer.concat([...out, D, e]); };
const book = (rows, extra = {}) => zip({ "xl/workbook.xml": `<workbook><sheets><sheet name="Budget &amp; plan" sheetId="1" r:id="rId1"/><sheet name="Old" state="hidden" sheetId="2" r:id="rId2"/></sheets></workbook>`,
  "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Target="/xl/worksheets/sheet2.xml" Id="rId2"/></Relationships>`,
  "xl/styles.xml": `<styleSheet><numFmts><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd hh:mm"/><numFmt numFmtId="165" formatCode="&quot;days&quot; 0"/></numFmts><cellXfs count="4"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="165"/></cellXfs></styleSheet>`,
  "xl/sharedStrings.xml": `<sst><si><t>Domain, yearly</t></si><si><r><t>Two </t></r><r><t>runs</t></r></si></sst>`, "xl/worksheets/sheet1.xml": `<worksheet><sheetData>${rows}</sheetData></worksheet>`, "xl/worksheets/sheet2.xml": `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>&lt;b&gt;</t></is></c></row></sheetData></worksheet>`, ...extra });
const ROWS = `<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>12.5</v></c><c r="C1" s="1"><v>46387</v></c><c r="E1" t="b"><v>1</v></c></row><row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3" s="2"><v>46387.5</v></c><c r="C3" s="3"><v>7</v></c><c r="D3"><f>SUM(B1:B2)</f><v>12.5</v></c><c r="E3"><f>A1&amp;"x"</f></c></row>`;
const up = async (name, bytes) => { const r = await fetch(`${B}/api/admin/knowledge/${id}/files?name=${encodeURIComponent(name)}`, { method: "POST", headers: { "content-type": "application/octet-stream", authorization: "Bearer tok-boss" }, body: bytes }); return { s: r.status, ...(await r.json().catch(() => ({}))) }; };
const read = async (f, part) => { const r = await (await fetch(B + "/mcp", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + key }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "knowledge_file", arguments: { id: f.file.id, ...(part ? { part } : {}) } } }) })).json(); return r.result.content[0].text; };
const entry = async (n) => (await (await fetch(B + "/api/admin/knowledge", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer tok-boss" }, body: JSON.stringify({ kind: "note", title: n, body: n }) })).json()).id;
let id = 0;
try {
  id = await entry("Office");
  console.log("\nREAD — what's inside, not just the name");
  const x = await up("Budget.xlsx", book(ROWS)), s = await read(x);
  t("a spreadsheet: words, numbers, true, a far cell, in rows with commas", x.file.kind === "sheet" && s.includes('"Domain, yearly",12.5,2026-12-31,,TRUE'));
  t("dates read as dates, a number that isn't one stays a number", s.includes("2026-12-31 12:00") && s.includes(",7,12.5,"));
  t("a formula shows its last result, or itself", s.includes('12.5,"=A1&""x"""'));
  t("every sheet by name, a hidden one said so", s.includes("## Sheet: Budget & plan, 2 rows") && s.includes("## Sheet: Old (hidden), 1 row\n<b>"));
  t("a Word file, its table on lines", (await read(await up("Plan.docx", zip({ "word/document.xml": `<w:document><w:body><w:p><w:r><w:t>Launch &amp; list</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Muse</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Reels</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>` })))).includes("Launch & list\nMuse | Reels"));
  const sl = (n) => `<p:sld><a:p><a:r><a:t>Slide ${n} words</a:t></a:r></a:p></p:sld>`, deck = await read(await up("Deck.pptx", zip({ "ppt/slides/slide10.xml": sl(10), "ppt/slides/slide2.xml": sl(2), "ppt/slides/_rels/slide2.xml.rels": `<Relationships><Relationship Target="../notesSlides/notesSlide1.xml"/></Relationships>`, "ppt/notesSlides/notesSlide1.xml": `<p:notes><a:p><a:r><a:t>Say hello</a:t></a:r></a:p></p:notes>` })));
  t("a deck in order, with its notes", deck.indexOf("Slide 2 words") > 0 && deck.indexOf("Slide 2 words") < deck.indexOf("Slide 10 words") && deck.includes("Notes: Say hello"));
  t("code and a page as they're written", (await read(await up("a.js", Buffer.from("const a = 1;")))).includes("const a = 1;") && (await read(await up("p.html", Buffer.from("<html>hi</html>")))).includes("<html>hi"));
  t("a table saved the old Windows way, and one in UTF-16", (await read(await up("old.csv", Buffer.from([0x4a, 0x6f, 0x73, 0xe9, 0x2c, 0x31])))).includes("José,1") && (await read(await up("u.csv", Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("señal,2", "utf16le")])))).includes("señal,2"));
  id = await entry("Long and odd");
  const long = await up("Long.xlsx", book(Array.from({ length: 6000 }, (_, i) => `<row><c><v>${i}</v></c><c t="str"><v>row number ${i}</v></c></row>`).join(""))), p1 = await read(long), of = Number(/Part 1 of (\d+) \(ask for part 2/.exec(p1)?.[1]);
  t("a long sheet comes in parts, to its very end", of > 2 && (await Promise.all(Array.from({ length: of }, (_, i) => read(long, i + 1)))).join("").includes("5999,row number 5999") && !/ask for part/.test(await read(long, of)));
  console.log("\nKEEP — anything but a program, byte for byte");
  const odd = { "clip.mp4": Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypmp42"), randomBytes(900)]), "logo.psd": Buffer.concat([Buffer.from("8BPS"), Buffer.alloc(40), randomBytes(500)]), "beat.wav": Buffer.concat([Buffer.from("RIFF\0\0\0\0WAVE"), randomBytes(300)]), "Old.xls": Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(600)]), "board.sketch": zip({ "a.json": "{}" }), "noending": Buffer.from([1, 0, 2]) };
  let ok = 0; for (const [n, b] of Object.entries(odd)) { const r = await up(n, b), back = await fetch(`${B}/api/admin/knowledge/files/${r.file?.id}`, { headers: { authorization: "Bearer tok-boss" } }); if (r.file?.name === (n === "noending" ? "noending.bin" : n) && r.file.kind === "file" && /octet-stream/.test(back.headers.get("content-type")) && /^attachment/.test(back.headers.get("content-disposition")) && Buffer.from(await back.arrayBuffer()).equals(b) && (await read(r)).length > 60) ok++; }
  t("video, a design file, audio, an old Excel, one LABS has never heard of: kept, handed back, and an answer for each (broken ones here; whole ones in knowledge-everything)", ok === 6);
  t("a program is refused, whatever it's called; so is a sheet that isn't one", (await up("a.exe", Buffer.from("x"))).s === 400 && (await up("a.txt", Buffer.from("MZ\x90"))).s === 400 && (await up("a", Buffer.from([0x7f, 0x45, 0x4c, 0x46, 1]))).s === 400 && (await up("a.xlsx", Buffer.from("a,b"))).s === 400);
  console.log("\nTRAPS — kept, not read, and LABS stays up");
  const bomb = deflateRawSync(Buffer.alloc(300 * 1024 * 1024, 65)), t0 = Date.now(), trap = await up("bomb.xlsx", book("", { "xl/worksheets/sheet1.xml": bomb }));
  t("a small file that unpacks to 300MB is stopped, quickly", trap.s === 200 && /couldn't be read/.test(await read(trap)) && Date.now() - t0 < 15000);
  t("a damaged one says so", /couldn't be read/.test(await read(await up("bad.docx", zip({ "word/document.xml": Buffer.from("not packed") })))));
  const stuck = { "a.xlsx": book("", { "xl/sharedStrings.xml": "<si>".repeat(1e6) }), "b.xlsx": book("<row>".repeat(1e6)), "c.odt": zip({ "content.xml": "<body>" + "<annotation>".repeat(6e5) + "</body>" }) }; id = await entry("Stuck");
  const ids = await Promise.all(Object.entries(stuck).map(([n, b]) => up(n, b))), t1 = Date.now(), opening = Promise.all(ids.map((f) => read(f))); let slowest = 0, asks = 0, open = true; opening.finally(() => { open = false; });
  while (open) { const a0 = Date.now(); await (await fetch(B + "/api/admin/me", { headers: { authorization: "Bearer tok-boss" } })).text(); slowest = Math.max(slowest, Date.now() - a0); asks++; await new Promise((r) => setTimeout(r, 200)); }
  t("a few KB of tags that never close: stopped by the clock, and LABS answers everyone meanwhile", (await opening).every((x) => /took too long|couldn't be read/.test(x)) && Date.now() - t1 < 60000 && asks > 20 && slowest < 1500);
  t("the server never blinked", (await fetch(B + "/api/admin/knowledge", { headers: { authorization: "Bearer tok-boss" } })).status === 200 && srv.exitCode === null);
} catch (e) { fail++; console.log("  ✗  threw: " + e.stack + "\n" + log.slice(-1200)); }
finally { srv.kill(); }
console.log(`\n  ${pass} passed, ${fail} failed\n`); process.exit(fail ? 1 : 0);
