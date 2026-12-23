/* ================================================================
   OFFICE · the old and the open ones v1.1 — 2026-12-23 (a module, run in office/worker.js). v1.0 — 2026-12-23 ("AI
   connected should be able to read everything"): .xls, .doc and .ppt from
   before 2007 (a small filesystem of sectors, with records inside), the
   OpenDocument three (.ods, .odt, .odp), and RTF. Words and cells only;
   nothing is run. A file locked with a password gives null, and so does one
   that isn't what it says. Every loop has an end whatever the bytes claim.
   test/knowledge-everything.test.mjs
================================================================ */
import { zipReader, xmlSay, xmlAttr, sheetDay, sheetCell, OFFICE_WORDS, OFFICE_COLS } from "./read.js";
/* The sectors → a function that hands back one named stream. */
function oleStreams(buf) {
  if (buf.length < 512 || buf.readUInt32BE(0) !== 0xd0cf11e0) return null;
  const size = 1 << buf.readUInt16LE(30), mini = 1 << buf.readUInt16LE(32), cutoff = buf.readUInt32LE(56); if (size < 128 || size > 4096 || mini > size) return null;
  const sector = (n) => buf.subarray((n + 1) * size, (n + 2) * size), most = Math.ceil(buf.length / size) + 1, each = size / 4;
  const heads = []; for (let i = 0; i < 109; i++) heads.push(buf.readUInt32LE(76 + i * 4));
  for (let n = buf.readUInt32LE(68), k = 0; n < 0xfffffffa && k < most; k++) { const s = sector(n); if (s.length < size) break; for (let i = 0; i < each - 1; i++) heads.push(s.readUInt32LE(i * 4)); n = s.readUInt32LE(size - 4); }
  const fat = []; for (const n of heads) { if (n >= 0xfffffffa) continue; const s = sector(n); if (s.length < size) continue; for (let i = 0; i < each; i++) fat.push(s.readUInt32LE(i * 4)); }
  const chain = (n) => { const out = []; for (let k = 0; n < 0xfffffffa && k < most; k++) { out.push(sector(n)); n = fat[n] ?? 0xfffffffe; } return Buffer.concat(out); };
  const dir = chain(buf.readUInt32LE(48)), found = new Map(); let root = null;
  for (let at = 0; at + 128 <= dir.length; at += 128) { const len = dir.readUInt16LE(at + 64); if (len < 2 || len > 64) continue;
    const e = { from: dir.readUInt32LE(at + 116), bytes: dir.readUInt32LE(at + 120) }; if (dir[at + 66] === 5) root = e; else if (dir[at + 66] === 2) found.set(dir.subarray(at, at + len - 2).toString("utf16le"), e); }
  const small = root ? chain(root.from) : Buffer.alloc(0), smallFat = chain(buf.readUInt32LE(60));
  return (name) => { const e = found.get(name); if (!e) return null; if (e.bytes >= cutoff) return chain(e.from).subarray(0, e.bytes);
    const out = []; for (let n = e.from, k = 0; n < 0xfffffffa && k < small.length / mini + 1; k++) { out.push(small.subarray(n * mini, (n + 1) * mini)); n = n * 4 + 4 <= smallFat.length ? smallFat.readUInt32LE(n * 4) : 0xfffffffe; } return Buffer.concat(out).subarray(0, e.bytes); };
}
const oldLetters = (b) => new TextDecoder("windows-1252").decode(b);
/* .xls: records one after another. The shared words can be cut in two by a "continue" record, which starts again with its own one-byte-or-two mark. */
function xlsText(open) {
  const b = open("Workbook") || open("Book"); if (!b) return null;
  const recs = []; for (let at = 0; at + 4 <= b.length && recs.length < 3000000;) { const type = b.readUInt16LE(at), len = b.readUInt16LE(at + 2); recs.push({ type, at, d: b.subarray(at + 4, at + 4 + len) }); at += 4 + len; }
  if (recs.some((r) => r.type === 0x2f)) return null;   // locked
  const words = [], formats = new Map(), dates = [], sheets = []; let base1904 = false;
  for (let i = 0; i < recs.length; i++) { const { type, d } = recs[i];
    if (type === 0x22) base1904 = d[0] === 1;
    else if (type === 0x41e && d.length > 5) { const n = d.readUInt16LE(2); formats.set(d.readUInt16LE(0), d[4] & 1 ? d.subarray(5, 5 + n * 2).toString("utf16le") : oldLetters(d.subarray(5, 5 + n))); }
    else if (type === 0xe0) { const id = d.readUInt16LE(2), code = formats.get(id); dates.push(code !== undefined ? /[dmyhs]/i.test(code.replace(/"[^"]*"|\\.|\[(?!h|m|s)[^\]]*\]/gi, "")) && !/general/i.test(code) : (id >= 14 && id <= 22) || (id >= 45 && id <= 47)); }
    else if (type === 0x85) sheets.push({ at: d.readUInt32LE(0), hidden: d[4] !== 0, kind: d[5], name: d[7] & 1 ? d.subarray(8, 8 + d[6] * 2).toString("utf16le") : oldLetters(d.subarray(8, 8 + d[6])) });
    else if (type === 0xfc) {
      const segs = [d]; while (recs[i + 1] && recs[i + 1].type === 0x3c) segs.push(recs[++i].d);
      let s = 0, p = 8; const total = d.readUInt32LE(4), more = () => { if (p >= segs[s].length && s + 1 < segs.length) { s++; p = 0; return true; } return false; }, skip = (n) => { while (n > 0 && s < segs.length) { const has = segs[s].length - p; if (n <= has) { p += n; return; } n -= Math.max(0, has); s++; p = 0; } };
      while (words.length < total && s < segs.length) { more(); if (p + 3 > segs[s].length) break;
        let left = segs[s].readUInt16LE(p), mark = segs[s][p + 2]; p += 3; const runs = mark & 8 ? segs[s].readUInt16LE(p) : 0; if (mark & 8) p += 2; const ext = mark & 4 ? segs[s].readUInt32LE(p) : 0; if (mark & 4) p += 4;
        let out = ""; while (left > 0) { if (more()) mark = segs[s][p++]; const wide = mark & 1 ? 2 : 1, n = Math.min(left, Math.floor((segs[s].length - p) / wide)); if (n <= 0) { if (s + 1 >= segs.length) { left = 0; break; } p = segs[s].length; continue; }
          out += wide === 2 ? segs[s].subarray(p, p + n * 2).toString("utf16le") : segs[s].subarray(p, p + n).toString("latin1"); p += n * wide; left -= n; }
        words.push(out); skip(runs * 4 + ext); }
    }
  }
  const rk = (v) => { const n = v & 2 ? v >> 2 : (() => { const x = Buffer.alloc(8); x.writeInt32LE(v & ~3, 4); return x.readDoubleLE(0); })(); return v & 1 ? n / 100 : n; };
  const out = [], where = new Map(recs.map((r, i) => [r.at, i])); let size = 0, cut = false;
  for (const sh of sheets.filter((x) => x.kind === 0)) {
    const rows = new Map(); let waiting = null;
    const put = (r, c, v) => { if (c >= OFFICE_COLS) return; let row = rows.get(r); if (!row) rows.set(r, row = []); v = String(v); row[c] = sheetCell(v); size += v.length + 1; if (size > OFFICE_WORDS) cut = true; };
    const num = (r, c, x, v) => put(r, c, dates[x] ? sheetDay(v, base1904) : Number(v.toPrecision(15)));
    for (let i = where.get(sh.at) ?? recs.length, deep = 0; i < recs.length && !cut; i++) { const { type, d } = recs[i];
      if (type === 0x809) deep++; else if (type === 0x0a) { if (--deep <= 0) break; }
      else if (deep !== 1 || d.length < 6) { if (type === 0x207 && waiting && d.length > 2) { put(...waiting, d[2] & 1 ? d.subarray(3).toString("utf16le") : oldLetters(d.subarray(3))); waiting = null; } }
      else { const r = d.readUInt16LE(0), c = d.readUInt16LE(2), x = d.readUInt16LE(4);
        if (type === 0xfd) put(r, c, words[d.readUInt32LE(6)] ?? ""); else if (type === 0x203) num(r, c, x, d.readDoubleLE(6)); else if (type === 0x27e) num(r, c, x, rk(d.readInt32LE(6)));
        else if (type === 0xbd) for (let k = 0; 4 + k * 6 + 6 <= d.length - 2; k++) num(r, c + k, d.readUInt16LE(4 + k * 6), rk(d.readInt32LE(6 + k * 6)));
        else if (type === 0x204) put(r, c, d[8] & 1 ? d.subarray(9).toString("utf16le") : oldLetters(d.subarray(9))); else if (type === 0x205) put(r, c, d[7] ? "#ERROR" : d[6] ? "TRUE" : "FALSE");
        else if (type === 0x06) { if (d.readUInt16LE(12) !== 0xffff) num(r, c, x, d.readDoubleLE(6)); else if (d[6] === 0) waiting = [r, c]; else if (d[6] === 1) put(r, c, d[8] ? "TRUE" : "FALSE"); else if (d[6] === 2) put(r, c, "#ERROR"); }
        else if (type === 0x207 && waiting) { put(...waiting, d[2] & 1 ? d.subarray(3).toString("utf16le") : oldLetters(d.subarray(3))); waiting = null; } } }
    const lines = [...rows.entries()].sort((a, b2) => a[0] - b2[0]).map(([, r]) => Array.from(r, (v) => v ?? "").join(","));
    out.push(`## Sheet: ${sh.name}${sh.hidden ? " (hidden)" : ""}, ${lines.length} ${lines.length === 1 ? "row" : "rows"}`, ...lines, ""); if (cut) break;
  }
  return out.length ? { text: out.join("\n").trimEnd() + (cut ? "\n(It goes on: too big to read whole.)" : ""), about: "an old Excel file, as rows with commas; formulas show their last result" } : null;
}
/* .doc: the words lie in pieces, and a table says where each one is. */
function docOldText(open) {
  const w = open("WordDocument"); if (!w || w.length < 0x1aa || w.readUInt16LE(0) !== 0xa5ec) return null;
  const flags = w.readUInt16LE(10); if (flags & 0x100) return null;   // locked
  const table = open(flags & 0x200 ? "1Table" : "0Table"); if (!table) return null;
  const from = w.readUInt32LE(0x1a2), clx = table.subarray(from, from + w.readUInt32LE(0x1a6)); let at = 0; while (clx[at] === 1 && at + 3 < clx.length) at += 3 + clx.readUInt16LE(at + 1); if (clx[at] !== 2) return null;
  const plc = clx.subarray(at + 5, at + 5 + clx.readUInt32LE(at + 1)), n = Math.floor((plc.length - 4) / 12), body = w.readUInt32LE(0x4c); let out = "";
  for (let i = 0; i < n && out.length < OFFICE_WORDS; i++) { const a = plc.readUInt32LE(i * 4), z = Math.min(plc.readUInt32LE(i * 4 + 4), body); if (z <= a) continue; const fc = plc.readUInt32LE((n + 1) * 4 + i * 8 + 2), p = (fc & 0x3fffffff) >>> 0;
    out += fc & 0x40000000 ? oldLetters(w.subarray(p / 2, p / 2 + z - a)) : w.subarray(p, p + (z - a) * 2).toString("utf16le"); }
  return { text: out.replace(/\x13[^\x13\x14\x15]*\x14?/g, "").replace(/\x15/g, "").replace(/\x07\x07/g, "\n").replace(/\x07/g, " | ").replace(/[\r\x0b\x0c]/g, "\n").replace(/[\x00-\x08\x0e-\x1f]/g, "").replace(/\n{3,}/g, "\n\n").trim(), about: "the words of an old Word document" };
}
function pptOldText(open) {
  const b = open("PowerPoint Document"); if (!b) return null; const out = [];
  for (let at = 0, k = 0; at + 8 <= b.length && k < 500000; k++) { const type = b.readUInt16LE(at + 2), len = b.readUInt32LE(at + 4); if (type === 0x3f8 || type === 0xfc9) { at += 8 + len; continue; }   // the templates: "Click to edit…"
    if ((b[at] & 15) === 15) { at += 8; continue; }
    const d = b.subarray(at + 8, at + 8 + len), t = type === 0xfa0 ? d.toString("utf16le") : type === 0xfa8 ? oldLetters(d) : ""; if (t.trim() && t !== out[out.length - 1]) out.push(t.replace(/[\r\x0b]/g, "\n")); at += 8 + len; }
  return out.length ? { text: out.join("\n\n").slice(0, OFFICE_WORDS), about: "the words of an old PowerPoint deck" } : null;
}
function oldOfficeText(buf) { const open = oleStreams(buf); return open && (xlsText(open) || docOldText(open) || pptOldText(open)); }

/* OpenDocument: one content.xml carries all of it. */
const odfWords = (xml) => xmlSay(xml.replace(/<annotation[\s\S]*?<\/annotation>/g, "").replace(/<(tab|line-break)[^>]*\/>/g, (_, t) => (t === "tab" ? "\t" : "\n")).replace(/<s(?:\s[^>]*)?\/>/g, " ").replace(/<\/(p|h|table-row)>/g, "\n").replace(/<\/table-cell>/g, " | ").replace(/<[^>]+>/g, "")).replace(/\n \| /g, " | ").replace(/ \| \n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
function openDocText(buf) {
  const xml = zipReader(buf).read("content.xml"); if (!xml || !/<body[\s>]/.test(xml)) return null;
  if (!/<spreadsheet[\s>]/.test(xml)) { let n = 0; return { text: (/<presentation[\s>]/.test(xml) ? [...xml.matchAll(/<page\s[^>]*>([\s\S]*?)<\/page>/g)].map((m) => `## Slide ${++n}\n${odfWords(m[1])}`).join("\n\n") : odfWords(/<body[^>]*>([\s\S]*)<\/body>/.exec(xml)?.[1] || "")).slice(0, OFFICE_WORDS), about: n ? `${n} slides` : "the words of the document" }; }
  const out = [];
  for (const t of xml.matchAll(/<table\s([^>]*)>([\s\S]*?)<\/table>/g)) { const rows = [];
    for (const r of t[2].matchAll(/<table-row(?:\s[^>]*?)?>([\s\S]*?)<\/table-row>/g)) { const cells = [];
      for (const c of r[1].matchAll(/<(?:covered-)?table-cell(?:\s([^>]*?))?(?:\/>|>([\s\S]*?)<\/(?:covered-)?table-cell>)/g)) { const day = xmlAttr(c[1] || "", "date-value"), v = day ? day.replace("T", " ") : c[2] ? xmlAttr(c[1] || "", "value-type") === "float" ? xmlAttr(c[1], "value") : odfWords(c[2]) : ""; for (let k = Math.min(OFFICE_COLS - cells.length, Number(xmlAttr(c[1] || "", "number-columns-repeated")) || 1); k > 0; k--) cells.push(sheetCell(v)); }
      const line = cells.join(",").replace(/,+$/, ""); if (line) rows.push(line); }
    out.push(`## Sheet: ${xmlAttr(t[1], "name")}, ${rows.length} ${rows.length === 1 ? "row" : "rows"}`, ...rows, ""); }
  return { text: out.join("\n").trimEnd().slice(0, OFFICE_WORDS), about: "a spreadsheet, as rows with commas" };
}
/* RTF: drop the groups that aren't words, then the marks. */
function rtfText(s) {
  let out = "", skip = 0, uc = 1; const stack = [];
  for (const m of s.slice(0, 8000000).matchAll(/\\u(-?\d+) ?|\\'([0-9a-f]{2})|\\([a-z]+)(-?\d+)? ?|\\([^a-z])|([{}])|([^\\{}\r\n]+)/gi)) {
    if (m[6] === "{") stack.push(skip); else if (m[6] === "}") skip = stack.pop() || 0;
    else if (m[5] === "*") skip = 1; else if (m[3]) { if (/^(fonttbl|colortbl|stylesheet|info|pict|header|footer|themedata|listtable|generator)$/.test(m[3])) skip = 1; else if (!skip) out += /^(par|line|row|sect|page)$/.test(m[3]) ? "\n" : m[3] === "tab" ? "\t" : m[3] === "cell" ? " | " : ""; }
    else if (skip) continue; else if (m[1]) { out += String.fromCharCode(Number(m[1]) & 0xffff); uc = -1; } else if (m[2]) out += uc === -1 ? "" : oldLetters(Buffer.from(m[2], "hex")); else if (m[5]) out += /[\\{}]/.test(m[5]) ? m[5] : m[5] === "~" ? " " : ""; else if (m[7]) out += uc === -1 && m[7][0] === "?" ? m[7].slice(1) : m[7];
    if (!m[1]) uc = 1; if (out.length > OFFICE_WORDS) break;
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
}
export { oldOfficeText, openDocText, rtfText };
