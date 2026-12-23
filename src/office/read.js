/* ================================================================
   OFFICE · read v1.1 — 2026-12-23 (a module now: it only ever runs in office/worker.js, never in the server itself). v1.0 — 2026-12-23 ("can spreadsheets be added? Optimize
   for all file types"): the words inside a spreadsheet, a Word document or a
   deck, so an AI can read one instead of only holding it. All three are zips
   of XML; this reads the few parts that carry the words. No dependency, and
   nothing is ever run: no macros, no links followed, no outside parts.
     officeText(kind, buf)  → { text, about } or null when it can't be read
   Bounds, because a small zip can unpack into a huge one: 16MB a part, 40MB a
   file, 600,000 characters of words. test/knowledge-office.test.mjs
================================================================ */
import zlib from "node:zlib";
const OFFICE_PART = 16 * 1024 * 1024, OFFICE_ALL = 40 * 1024 * 1024, OFFICE_WORDS = 600000, OFFICE_COLS = 200;
/* A zip's table of contents: name → where its bytes are. */
function zipParts(buf) {
  let end = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  const parts = new Map(); if (end < 0) return parts;
  let at = buf.readUInt32LE(end + 16);
  while (at + 46 <= buf.length && buf.readUInt32LE(at) === 0x02014b50 && parts.size < 5000) {
    const len = buf.readUInt16LE(at + 28);
    parts.set(buf.subarray(at + 46, at + 46 + len).toString("utf8"), { how: buf.readUInt16LE(at + 10), packed: buf.readUInt32LE(at + 20), at: buf.readUInt32LE(at + 42) });
    at += 46 + len + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return parts;
}
/* Reads parts as XML with the prefixes off the tags (<x:row> is <row>), and keeps count of what's been unpacked. */
function zipReader(buf) {
  const parts = zipParts(buf); let left = OFFICE_ALL;
  const read = (name) => {
    const p = parts.get(name); if (!p || p.at + 30 > buf.length || left <= 0) return "";
    const from = p.at + 30 + buf.readUInt16LE(p.at + 26) + buf.readUInt16LE(p.at + 28), raw = buf.subarray(from, from + p.packed);
    const out = p.how === 0 ? raw : p.how === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: Math.min(OFFICE_PART, left) }) : Buffer.alloc(0);
    left -= out.length;
    return out.toString("utf8").replace(/<(\/?)[A-Za-z0-9]+:/g, "<$1");
  };
  return { names: [...parts.keys()], read };
}
const xmlSay = (s) => String(s).replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(lt|gt|amp|quot|apos));/gi, (_, h, d, n) => { if (n) return { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" }[n.toLowerCase()]; const c = h ? parseInt(h, 16) : Number(d); return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : ""; });
const xmlAttr = (tag, name) => { const m = new RegExp(`(?:^|\\s)(?:[A-Za-z0-9]+:)?${name}="([^"]*)"`).exec(tag); return m ? xmlSay(m[1]) : ""; };
const xmlRuns = (s) => { let out = ""; for (const m of s.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)) out += xmlSay(m[1]); return out; };

/* A day in a sheet is a number wearing a date format; without the format it reads as 46379. */
function sheetDates(styles) {
  const custom = new Map(); for (const m of styles.matchAll(/<numFmt\s([^>]*)>/g)) custom.set(Number(xmlAttr(m[1], "numFmtId")), xmlAttr(m[1], "formatCode"));
  const cells = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles);
  return cells ? [...cells[1].matchAll(/<xf\s([^>]*)>/g)].map((m) => { const id = Number(xmlAttr(m[1], "numFmtId")), code = custom.get(id);
    if (code !== undefined) return /[dmyhs]/i.test(code.replace(/"[^"]*"|\\.|\[(?!h|m|s)[^\]]*\]/gi, "")); return (id >= 14 && id <= 22) || (id >= 45 && id <= 47); }) : [];
}
function sheetDay(n, base1904) {
  const v = Number(n); if (!Number.isFinite(v) || v < 0 || v > 2958466) return n;
  const iso = new Date(Math.round((v + (base1904 ? 1462 : 0) - 25569) * 86400) * 1000).toISOString();
  return v < 1 ? iso.slice(11, 19) : v % 1 ? iso.slice(0, 16).replace("T", " ") : iso.slice(0, 10);
}
const sheetCell = (s) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
function sheetText(buf) {
  const z = zipReader(buf), book = z.read("xl/workbook.xml"); if (!book) return null;
  const rels = new Map(); for (const m of z.read("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\s([^>]*)>/g)) rels.set(xmlAttr(m[1], "Id"), xmlAttr(m[1], "Target"));
  const base1904 = /<workbookPr[^>]*date1904="(1|true)"/.test(book), dates = sheetDates(z.read("xl/styles.xml"));
  const shared = []; for (const m of z.read("xl/sharedStrings.xml").matchAll(/<si(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/si>)/g)) shared.push(xmlRuns((m[1] || "").replace(/<rPh[\s\S]*?<\/rPh>/g, "")));
  const out = []; let size = 0, sheets = 0, cut = false;
  for (const m of book.matchAll(/<sheet\s([^>]*)>/g)) {
    const target = rels.get(/(?:^|\s)[A-Za-z0-9]+:id="([^"]*)"/.exec(m[1])?.[1] || "") || "", path = target.startsWith("/") ? target.slice(1) : "xl/" + target.replace(/^\.\//, "");
    const xml = /worksheets\//.test(path) ? z.read(path) : ""; if (!xml) continue;
    sheets++;
    const rows = [];
    for (const r of xml.matchAll(/<row(?:\s([^>]*?))?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const cells = []; let next = 0;
      for (const c of (r[2] || "").matchAll(/<c(?:\s([^>]*?))?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const at = c[1] || "", ref = /^([A-Z]{1,3})\d+$/.exec(xmlAttr(at, "r")), col = ref ? [...ref[1]].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1 : next; next = col + 1;
        if (col >= OFFICE_COLS) { cut = true; continue; }
        const type = xmlAttr(at, "t"), body = c[2] || "", raw = xmlSay(/<v(?:\s[^>]*)?>([^<]*)<\/v>/.exec(body)?.[1] ?? "");
        const say = type === "s" ? shared[Number(raw)] ?? "" : type === "inlineStr" ? xmlRuns(body) : type === "b" ? (raw === "1" ? "TRUE" : "FALSE") : (!type || type === "n") && raw && dates[Number(xmlAttr(at, "s") || 0)] ? sheetDay(raw, base1904) : raw || (/<f(?:\s[^>]*)?>([^<]+)<\/f>/.exec(body) ? "=" + xmlSay(RegExp.$1) : "");   // a formula nobody has worked out yet
        cells[col] = sheetCell(say);
      }
      const line = Array.from(cells, (x) => x ?? "").join(",").replace(/,+$/, ""); if (!line) continue;
      size += line.length + 1; if (size > OFFICE_WORDS) { cut = true; break; }
      rows.push(line);
    }
    out.push(`## Sheet: ${xmlAttr(m[1], "name")}${/state="(very)?hidden"/i.test(m[1]) ? " (hidden)" : ""}, ${rows.length} ${rows.length === 1 ? "row" : "rows"}`, ...rows, "");
    if (size > OFFICE_WORDS) break;
  }
  return sheets ? { text: out.join("\n").trimEnd() + (cut ? "\n(It goes on: too big to read whole.)" : ""), about: `${sheets} ${sheets === 1 ? "sheet" : "sheets"}, as rows with commas; formulas show their last result, or themselves` } : null;
}
/* Paragraphs, tabs and breaks as they read; a table row on one line, its cells apart. */
const docWords = (xml) => {
  let out = "", cell = 0;
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>|<(tab|br|cr)(?:\s[^>]*)?\/>|<tc[\s>]|<\/(p|tc|tr)>/g)) {
    if (m[1] !== undefined) out += xmlSay(m[1]); else if (m[2]) out += m[2] === "tab" ? "\t" : "\n";
    else if (m[3] === "p") out += cell ? " " : "\n"; else if (m[3] === "tc") { cell = Math.max(0, cell - 1); out = out.trimEnd() + " | "; } else if (m[3] === "tr") out = out.replace(/ \| $/, "") + "\n"; else cell++;
    if (out.length > OFFICE_WORDS) return out + "\n(It goes on: too long to read whole.)";
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
};
function docText(buf) { const xml = zipReader(buf).read("word/document.xml"); return xml ? { text: docWords(xml), about: "the words of the document" } : null; }
function slidesText(buf) {
  const z = zipReader(buf), num = (n) => Number(/(\d+)\.xml$/.exec(n)?.[1] || 0), names = z.names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => num(a) - num(b)); if (!names.length) return null;
  const out = []; let size = 0;
  for (const n of names) {
    const t = docWords(z.read(n)), rel = z.read(`ppt/slides/_rels/slide${num(n)}.xml.rels`), note = /Target="\.\.\/(notesSlides\/[^"]+)"/.exec(rel), said = note ? docWords(z.read("ppt/" + note[1])).replace(/\n?\d+$/, "").trim() : "";
    out.push(`## Slide ${num(n)}`, t || "(no words)", ...(said ? ["Notes: " + said] : []), ""); size += t.length + said.length; if (size > OFFICE_WORDS) { out.push("(It goes on: too long to read whole.)"); break; }
  }
  return { text: out.join("\n").trimEnd(), about: `${names.length} ${names.length === 1 ? "slide" : "slides"}` };
}
function officeText(kind, buf) {
  try { return kind === "sheet" ? sheetText(buf) : kind === "doc" ? docText(buf) : kind === "slides" ? slidesText(buf) : null; }
  catch (e) { return null; }   // locked with a password, damaged, or unpacking past the bounds
}
export { zipParts, zipReader, xmlSay, xmlAttr, sheetDay, sheetCell, officeText, OFFICE_WORDS, OFFICE_COLS };
