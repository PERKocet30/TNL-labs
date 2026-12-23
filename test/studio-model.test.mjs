// The Studio's project and every edit to it (2026-12-23): trims and splits never lose sound, a loop repeats
// the way it reads, undo goes all the way back, and July's beats open as songs.
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0; const t = (n, ok) => { ok ? pass++ : fail++; console.log("  " + (ok ? "✓" : "✗") + "  " + n); };
for (const f of ["1-dsp", "3-sounds", "4-model", "7-record"]) vm.runInThisContext(readFileSync(join(ROOT, `public/studio/${f}.js`), "utf8"), { filename: f });
const M = globalThis.LabsModel, near = (a, b) => Math.abs(a - b) < 1e-6;
const song = () => { const p = M.project({ bpm: 120 }), v = M.addTrack(p, "audio"), d = M.addTrack(p, "drum"); v.regions.push({ id: "a", s: 4, src: "x", off: 1, len: 4, gain: 1, fi: 0, fo: 0, rate: 1, semis: 0 }); p.audio.x = { url: "/uploads/x.flac", dur: 10 };
  d.regions.push({ id: "n", s: 0, len: 16, clen: 4, notes: [{ p: 0, s: 0, l: 0.25, v: 1 }, { p: 1, s: 2, l: 0.25, v: 1 }] }); return { p, v, d }; };
const hits = (p, d) => d.regions.flatMap((r) => M.events(r)).map((e) => e.p + "@" + +e.s.toFixed(3)).sort((a, b) => a.split("@")[1] - b.split("@")[1]);

console.log("\nAUDIO REGIONS");
{ const { p, v } = song(), r = v.regions[0]; t("4 seconds at 120 BPM is 8 beats", near(M.endB(p, v, r), 12)); M.trimL(p, "a", 6); t("trim the start: the sound stays where it was", near(r.s, 6) && near(r.off, 2) && near(r.len, 3)); M.trimL(p, "a", 0); t("pull it back out: no further than the recording", near(r.s, 2) && near(r.off, 0) && near(M.endB(p, v, r), 12)); M.trimR(p, "a", 100, 10); t("the end stops at the recording's end", near(r.off + r.len, 10));
  const id = M.split(p, "a", 5), b = M.find(p, id).r; t("split: two halves that meet", near(r.len + b.len, 10) && near(b.off, r.off + r.len) && near(M.endB(p, v, r), b.s)); t("can't split outside it", M.split(p, "a", 50) === null); }
{ const { p, v } = song(), r = v.regions[0]; r.takes = [{ src: "x", off: 1 }, { src: "x", off: 5 }]; r.take = 0; M.trimL(p, "a", 5); t("trimming moves every take together", near(r.takes[0].off, 1.5) && near(r.takes[1].off, 5.5)); }
{ const { p, v } = song(), r = v.regions[0]; M.setRate(p, "a", 2); t("twice as fast is half as long", near(r.len, 2) && near(r.off, 0.5)); M.setRate(p, "a", 1); t("and back again", near(r.len, 4) && near(r.off, 1)); M.setBpm(p, 60); t("a new tempo keeps a recording's length", near(M.endB(p, v, r), 8)); }
{ const { p, v } = song(); v.regions.push({ id: "new", s: 6, src: "x", off: 0, len: 1 }); M.carve(p, v, 6, 8, "new"); const a = v.regions.map((r) => [r.s, +M.endB(p, v, r).toFixed(3)]).sort((x, y) => x[0] - y[0]); t("a new take in the middle leaves both ends of the old one", JSON.stringify(a) === "[[4,6],[6,8],[8,12]]"); }
{ const { p, v } = song(); M.carve(p, v, 2, 6, "z"); t("a take over the start trims it", near(v.regions[0].s, 6) && near(v.regions[0].off, 2)); M.carve(p, v, 0, 40, "z"); t("a take over all of it replaces it", v.regions.length === 0); }

console.log("\nNOTES THAT REPEAT");
{ const { p, d } = song(); t("one bar, dragged to four, plays four times", hits(p, d).length === 8 && hits(p, d)[7] === "1@14"); t("asked for one bar, you get one bar", M.events(d.regions[0], 4, 8).length === 2); let n = 0; for (let b = 0; b < 16; b += 0.13) n += M.events(d.regions[0], b, Math.min(16, b + 0.13)).length; t("booked in slivers, nothing is missed or doubled", n === 8);
  const was = hits(p, d).join(); M.split(p, "n", 6); t("split mid-repeat sounds the same", hits(p, d).join() === was && d.regions.length === 2); }
{ const { p, d } = song(), was = hits(p, d).filter((h) => +h.split("@")[1] >= 3).join(); M.trimL(p, "n", 3); t("trim the start of a repeating part: the rest doesn't move", hits(p, d).join() === was); }
{ const { p, d } = song(); M.trimR(p, "n", 6); t("shorten it: 3 hits left", hits(p, d).join() === "0@0,1@2,0@4"); const id = M.dup(p, "n"); t("duplicate starts where it ends", near(M.find(p, id).r.s, 6)); }
{ const g = M.groove("Trap", 1); t("every groove has hits on real pads", Object.keys(M.GROOVES).every((k) => M.groove(k, 1).length > 6 && M.groove(k, 1).every((n) => n.p >= 0 && n.p < 12 && n.s < 4)) && g.length > 10); const r = { notes: [{ p: 0, s: 0.93, l: 1, v: 1 }] }; M.quantize(r, 0.25); t("quantize pulls a late hit onto the grid", near(r.notes[0].s, 1)); }

console.log("\nUNDO, SAVING, OLD BEATS");
{ const { p } = song(), h = new M.History(), was = JSON.stringify(p); h.mark(p); M.del(p, "a"); h.mark(p); M.setBpm(p, 90); let q = h.undo(p); q = h.undo(q); t("undo twice is where you started", JSON.stringify(q) === was); q = h.redo(h.redo(q)); t("redo twice is where you were", q.bpm === 90 && !M.find(q, "a")); }
{ const { p } = song(); t("saved and opened is the same song", JSON.stringify(M.migrate(JSON.parse(JSON.stringify(p)))) === JSON.stringify(p)); M.del(p, "a"); t("audio nobody uses isn't carried along", !M.tidy(p).audio.x && p.audio.x); }
{ const st = (o) => Array.from({ length: 64 }, (_, i) => o[i] || null), old = { v: 2, bpm: 150, swing: 20, bars: 2, key: 9, scale: "Minor", master: {}, tracks: [{ id: "kick", kind: "drum", voice: "kick", vol: 0.8, steps: st({ 0: { v: 3 }, 24: { v: 2 } }) }, { id: "hat", kind: "drum", voice: "sampler", sampleUrl: "/uploads/h.wav", sampleName: "My hat", steps: st({ 2: { v: 1 } }) }, { id: "bass", name: "808", kind: "melodic", voice: "bass", octave: -1, steps: st({ 0: { v: 3, n: [36], len: 4 } }) }] }, p = M.migrate(old);
  t("a July beat opens: tempo, key, swing", p.v === 3 && p.bpm === 150 && p.key === 9 && near(p.swing, 0.2)); t("its drums land on their pads", p.tracks[0].type === "drum" && p.tracks[0].regions[0].notes.length === 3 && p.tracks[0].regions[0].clen === 8); t("their own sound comes with it", p.tracks[0].pads[4] && p.tracks[0].pads[4].name === "My hat"); t("the 808 plays the note it did", (() => { const x = p.tracks[1]; return x.inst === "b808" && x.regions[0].notes[0].p - 12 === 24 && x.regions[0].notes[0].l === 1; })()); }
{ const p = M.migrate({ bpm: 90, chain: 1, bars: [{ kick: [{ v: 3 }], eight: [null, { v: 2, n: 3 }] }] }); t("so does a first-version beat", p.tracks.length === 2 && p.tracks[1].regions[0].notes.length === 1); t("nonsense opens as an empty song, not a crash", M.migrate(null).tracks.length === 0 && M.migrate({ v: 3, tracks: [null, { type: "x" }] }).tracks.length === 0); }
{ t("the volume curve reads between its points", near(M.gainAt([[0, 1], [4, 0]], 2), 0.5) && M.gainAt([], 3) === 1); }

console.log("\nTIMING CHECK");
{ const sr = 48000, x = new Float32Array(sr * 4), at = [0.5, 0.92, 1.34, 1.76, 2.18, 2.6]; for (let i = 0; i < x.length; i++) x[i] = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.002; for (const a of at) for (let i = 0; i < 1400; i++) x[Math.round((a + 0.0835) * sr) + i] += (Math.floor(i * 1900 * 2 / sr) % 2 ? -1 : 1) * 0.2 * Math.exp(-i / 400);
  const d = globalThis.LabsRec.findDelay(x, sr, at, 0.42); t(`an 83.5 ms phone measures as ${(d * 1000).toFixed(1)} ms`, Math.abs(d - 0.0835) < 0.001); t("a silent room says it couldn't hear, not a made-up number", globalThis.LabsRec.findDelay(new Float32Array(sr * 4), sr, at, 0.42) === null); }
console.log("\n" + "=".repeat(46)); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
