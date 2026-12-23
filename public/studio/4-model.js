/* STUDIO · THE PROJECT v1.0 — 2026-12-23
   What a song is, and every edit to it. Plain data in, plain data out (test/studio-model.test.mjs).
   Places on the timeline are in beats, so tempo moves the notes; audio keeps its own length in seconds.
   A region never changes its recording: trimming, splitting and taking turns between takes are all undoable views.

   project { v:3, name, bpm, sig, key, scale, swing, loop:{on,s,e}, verb, echo, master, lyrics, tracks[], audio:{id:{url,name,dur}} }
   track   { id, type: audio|drum|inst, name, color, vol, pan, mute, solo, fx, auto:[[beat,gain]], kit|inst, pads, regions[] }
   region  { id, s, … }  audio: src, off, len (seconds), gain, fi, fo, rate, semis, rev, takes[], take
                         notes: len, clen (beats; longer than clen = it repeats), notes:[{p,s,l,v}] */
(function (root) {
  "use strict";
  let seq = 0; const uid = () => Date.now().toString(36) + (seq++).toString(36) + Math.floor(Math.random() * 1296).toString(36);
  const clone = (x) => JSON.parse(JSON.stringify(x)), EPS = 1e-6, MAX_TRACKS = 24;
  const FX = () => ({
    tune: { on: false, amt: 0.85, speed: 0.6 }, gate: { on: false, th: -46 }, dees: { on: false, amt: 0.5 },
    eq: { on: false, hp: 20, lo: 0, mid: 0, mf: 1200, hi: 0 }, comp: { on: false, th: -20, ra: 3, at: 0.008, re: 0.14, mk: 3 },
    drive: { on: false, amt: 0.3 }, chorus: { on: false, amt: 0.4 }, echo: { on: false, amt: 0.2 }, verb: { on: false, amt: 0.2 }, duck: { on: false, amt: 0.5 },
  });
  const fx = (o) => { const f = FX(); for (const k in o || {}) f[k] = { ...f[k], on: true, ...o[k] }; return f; };
  const VOICE = {
    "Dry": {}, "Clean": { gate: { th: -50 }, eq: { hp: 85, lo: -1.5, mid: 1, mf: 3000, hi: 2 }, dees: { amt: 0.4 }, comp: { th: -22, ra: 3, mk: 5 }, verb: { amt: 0.1 } },
    "Rap": { gate: { th: -46 }, eq: { hp: 100, lo: -2.5, mid: 2.5, mf: 3600, hi: 3 }, dees: { amt: 0.55 }, comp: { th: -26, ra: 5, at: 0.003, re: 0.09, mk: 8 }, drive: { amt: 0.12 }, verb: { amt: 0.05 }, echo: { amt: 0.06 } },
    "Sung": { tune: { amt: 0.7, speed: 0.35 }, eq: { hp: 90, lo: -1, mid: 1.5, mf: 2600, hi: 3.5 }, dees: { amt: 0.5 }, comp: { th: -23, ra: 3, at: 0.012, re: 0.18, mk: 5 }, verb: { amt: 0.24 }, echo: { amt: 0.1 } },
    "Tuned": { tune: { amt: 1, speed: 1 }, gate: { th: -48 }, eq: { hp: 110, lo: -2, mid: 1.5, mf: 3200, hi: 4 }, dees: { amt: 0.6 }, comp: { th: -26, ra: 4, at: 0.004, re: 0.1, mk: 7 }, chorus: { amt: 0.15 }, verb: { amt: 0.18 }, echo: { amt: 0.16 } },
    "Wide backing": { eq: { hp: 180, lo: -4, mid: -1, mf: 900, hi: 3 }, dees: { amt: 0.6 }, comp: { th: -28, ra: 4, mk: 6 }, chorus: { amt: 0.7 }, verb: { amt: 0.35 } },
    "Phone": { eq: { hp: 420, lo: -12, mid: 9, mf: 1700, hi: -12 }, comp: { th: -30, ra: 8, mk: 8 }, drive: { amt: 0.45 } },
    "Dream": { eq: { hp: 140, lo: -2, mid: 0, mf: 1500, hi: 2 }, comp: { th: -24, ra: 3, mk: 5 }, chorus: { amt: 0.35 }, verb: { amt: 0.6 }, echo: { amt: 0.35 } },
  };
  const NAMES = { audio: "Voice", drum: "Drums", inst: "Keys" };
  function track(type, o) { return { id: uid(), type, name: NAMES[type], color: 0, vol: 0.8, pan: 0, mute: false, solo: false, fx: fx(), auto: [], ...(type === "drum" ? { kit: "trap", pads: {} } : type === "inst" ? { inst: "piano" } : {}), regions: [], ...o }; }
  function project(o) { return { v: 3, name: "", bpm: 120, sig: 4, key: 0, scale: "Minor", swing: 0, loop: { on: false, s: 0, e: 16 }, verb: "plate", echo: 0.75, master: { vol: 1, lo: 0, hi: 0, glue: 0.35, target: -14, push: 4 }, lyrics: "", tracks: [], audio: {}, ...o }; }

  /* ── reading what's saved ───────────────────────────────────────
     v3 is this. v2 and v1 are July's beat maker: its grid becomes drum and instrument regions. */
  function migrate(raw) {
    if (!raw || typeof raw !== "object") return project();
    if (raw.v === 3) { const d = project(), p = { ...d, ...raw, loop: { ...d.loop, ...raw.loop }, master: { ...d.master, ...raw.master }, audio: raw.audio || {} };
      p.tracks = (raw.tracks || []).filter((t) => t && /^(audio|drum|inst)$/.test(t.type)).map((t) => { const b = track(t.type), f = FX(); for (const k in f) f[k] = { ...f[k], ...((t.fx || {})[k]) }; return { ...b, ...t, fx: f, regions: (t.regions || []).filter((r) => r && r.len > 0 && isFinite(r.s)) }; }); return p; }
    const p = project({ name: String(raw.name || ""), bpm: raw.bpm || 140, key: raw.key || 0, scale: SCALE(raw.scale), swing: (raw.swing || 0) / 100 }), PAD = { kick: 0, snare: 1, clap: 2, hat: 4, perc: 10 };
    let tr = Array.isArray(raw.tracks) ? raw.tracks : null, bars = Math.max(1, raw.bars && !Array.isArray(raw.bars) ? raw.bars : raw.chain || 1);
    if (!tr) { const m = {}; (raw.bars || []).forEach((bar, b) => { for (const [k, a] of Object.entries(bar || {})) { const id = k === "eight" ? "bass" : k, t = m[id] = m[id] || { id, name: id, kind: id === "bass" ? "melodic" : "drum", voice: id, steps: [] }; (a || []).forEach((c, i) => { if (c) t.steps[b * 16 + i] = id === "bass" ? { v: c.v, n: [36 + (c.n || 0)] } : { v: c.v }; }); } }); tr = Object.values(m); }
    const reps = 4, vel = (c) => [0, 0.5, 0.75, 1][c.v || 2], steps = (t) => (t.steps || []).slice(0, bars * 16).map((c, i) => c && [c, i / 4]).filter(Boolean), dr = track("drum", { name: "Drums" }), dn = [];
    for (const t of tr) { const st = steps(t); if (!st.length) continue;
      if (t.kind !== "melodic") { const pad = PAD[t.voice] ?? PAD[t.id] ?? 10; if (t.sampleUrl) dr.pads[pad] = { url: t.sampleUrl, name: t.sampleName || t.name }; if (!t.mute) st.forEach(([c, s]) => dn.push({ p: pad, s, l: 0.25, v: vel(c) * (0.5 + (t.vol == null ? 0.8 : t.vol) * 0.5) })); }
      else if (t.voice === "sampler" && t.sampleUrl) { const id = uid(); p.audio[id] = { url: t.sampleUrl, name: t.name, dur: 0 }; p.tracks.push(track("audio", { name: t.name || "Take", vol: t.vol || 0.8, mute: !!t.mute, regions: st.map(([, s]) => ({ id: uid(), s, src: id, off: 0, len: 600, gain: 1, fi: 0, fo: 0, rate: 1, semis: 0 })) })); }
      else p.tracks.push(track("inst", { name: t.name || "Keys", inst: t.voice === "bass" ? "b808" : t.wave === "triangle" ? "soft" : "lead", vol: t.vol || 0.8, pan: t.pan || 0, mute: !!t.mute, fx: fx({ ...(t.reverb ? { verb: { amt: t.reverb } } : {}), ...(t.delay ? { echo: { amt: t.delay } } : {}), ...(t.duck ? { duck: { amt: t.duck } } : {}) }),
        regions: [{ id: uid(), s: 0, len: bars * 4 * reps, clen: bars * 4, notes: st.flatMap(([c, s]) => (c.n && c.n.length ? c.n : [60]).map((n) => ({ p: n + 12 * ((t.octave || 0) + (t.voice === "bass" ? 1 : 0)), s, l: (c.len || 1) / 4, v: vel(c) }))) }] })); }
    if (dn.length) { dr.regions.push({ id: uid(), s: 0, len: bars * 4 * reps, clen: bars * 4, notes: dn }); p.tracks.unshift(dr); }
    p.tracks.forEach((t, i) => { t.color = i; }); return p;
  }
  const SCALE = (s) => s || "Minor";

  /* ── asking ───────────────────────────────────────────────────── */
  const beat = (p, sec) => sec * p.bpm / 60, secs = (p, b) => b * 60 / p.bpm;
  const lenB = (p, t, r) => t.type === "audio" ? beat(p, r.len) : r.len, endB = (p, t, r) => r.s + lenB(p, t, r);
  const find = (p, id) => { for (const t of p.tracks) { const r = t.regions.find((x) => x.id === id); if (r) return { t, r }; } return null; };
  const T = (p, id) => p.tracks.find((t) => t.id === id);
  const end = (p) => p.tracks.reduce((m, t) => t.regions.reduce((a, r) => Math.max(a, endB(p, t, r)), m), 0);
  /* The notes a region really plays, repeats and all, in the song's beats. */
  function events(r, from, to) { const o = [], c = r.clen || r.len, a = Math.max(0, Math.floor(((from ?? r.s) - r.s) / c - 1)), z = Math.ceil(Math.min(r.len, (to ?? Infinity) - r.s) / c);
    for (let k = a; k < z; k++) for (const n of r.notes) { const s = k * c + n.s; if (n.s >= c - EPS || s >= r.len - EPS || s < -EPS) continue; const b = r.s + s; if (from != null && b < from - EPS || to != null && b >= to - EPS) continue; o.push({ p: n.p, v: n.v, s: b, l: Math.min(n.l, r.len - s) }); } return o; }
  const gainAt = (a, b) => { if (!a || !a.length) return 1; if (b <= a[0][0]) return a[0][1]; for (let i = 1; i < a.length; i++) if (b < a[i][0]) { const [x, y] = a[i - 1], [u, v] = a[i]; return y + (v - y) * (b - x) / Math.max(EPS, u - x); } return a[a.length - 1][1]; };
  const audioKey = (p, t, r) => { const rate = r.rate || 1, semis = r.semis || 0, tn = t.fx.tune.on ? { amt: t.fx.tune.amt, speed: t.fx.tune.speed, key: p.key, scale: p.scale } : null; return !tn && rate === 1 && !semis && !r.rev ? { key: r.src } : { key: r.src + "|" + [rate, semis, r.rev ? 1 : 0, tn ? JSON.stringify(tn) : ""].join("|"), o: { rate, semis, rev: !!r.rev, tune: tn } }; };

  /* ── changing (each works on the project it's given) ──────────── */
  const snap = (b, g) => g ? Math.round(b / g) * g : b;
  function move(p, id, s, tid) { const f = find(p, id); if (!f) return; f.r.s = Math.max(0, s); const to = tid && T(p, tid); if (to && to !== f.t && to.type === f.t.type) { f.t.regions = f.t.regions.filter((x) => x !== f.r); to.regions.push(f.r); } }
  function trimL(p, id, b) { const f = find(p, id); if (!f) return; const { t, r } = f, e = endB(p, t, r); let d = Math.max(0, b) - r.s;
    if (t.type === "audio") { d = Math.min(Math.max(d, -beat(p, r.off)), beat(p, r.len) - beat(p, 0.05)); r.s += d; r.off = Math.max(0, r.off + secs(p, d)); r.len = Math.max(0.05, r.len - secs(p, d)); if (r.takes) shiftTakes(r); }
    else { d = Math.min(d, r.len - 0.25); r.s += d; r.len = e - r.s; const c = r.clen || 0; r.notes = r.notes.map((n) => ({ ...n, s: n.s - d })); if (c && r.len + d > c + EPS) { r.notes.forEach((n) => { n.s = ((n.s % c) + c) % c; }); } else { r.clen = r.len; if (d > 0) r.notes = r.notes.filter((n) => n.s > -EPS); } } }
  const shiftTakes = (r) => { const k = r.takes[r.take || 0]; if (k) { const d = r.off - k.off; r.takes.forEach((x) => { x.off += d; }); } };
  function trimR(p, id, b, dur) { const f = find(p, id); if (!f) return; const { t, r } = f; if (t.type === "audio") { const mx = dur ? dur - r.off : Infinity; r.len = Math.max(0.05, Math.min(mx, secs(p, b - r.s))); r.fo = Math.min(r.fo || 0, r.len); } else { r.clen = r.clen || r.len; r.len = Math.max(0.25, b - r.s); } }
  function split(p, id, b) { const f = find(p, id); if (!f) return null; const { t, r } = f, L = lenB(p, t, r), d = b - r.s; if (d < 0.02 || d > L - 0.02) return null; const n = clone(r); n.id = uid(); n.s = b;
    if (t.type === "audio") { const s = secs(p, d); n.off = r.off + s; n.len = r.len - s; r.len = s; n.fi = 0; r.fo = 0; if (n.takes) shiftTakes(n); }
    else { const c = r.clen || r.len; if (d > c - EPS || r.len > c + EPS) { const flat = events({ ...r, s: 0 }); r.notes = flat.filter((x) => x.s < d - EPS).map((x) => ({ ...x, l: Math.min(x.l, d - x.s) })); n.notes = flat.filter((x) => x.s >= d - EPS).map((x) => ({ ...x, s: x.s - d })); }
      else { n.notes = r.notes.filter((x) => x.s >= d - EPS).map((x) => ({ ...x, s: x.s - d })); r.notes = r.notes.filter((x) => x.s < d - EPS).map((x) => ({ ...x, l: Math.min(x.l, d - x.s) })); } r.len = r.clen = d; n.len = n.clen = L - d; }
    t.regions.push(n); return n.id; }
  function dup(p, id) { const f = find(p, id); if (!f) return null; const n = clone(f.r); n.id = uid(); n.s = endB(p, f.t, f.r); f.t.regions.push(n); return n.id; }
  function del(p, id) { for (const t of p.tracks) t.regions = t.regions.filter((r) => r.id !== id); }
  /* Something new lands on a track: what's under it is trimmed back, never deleted while any of it still shows. */
  function carve(p, t, s, e, keep) { for (const r of [...t.regions]) { if (r.id === keep) continue; const a = r.s, z = endB(p, t, r); if (z <= s + 0.01 || a >= e - 0.01) continue;
    if (a >= s - 0.01 && z <= e + 0.01) { del(p, r.id); continue; }
    if (z > e + 0.01 && a >= s - 0.01) { trimL(p, r.id, e); continue; }
    if (z > e + 0.01) split(p, r.id, e);            // it sticks out on both sides: keep the far side too
    const cut = split(p, r.id, s); if (cut) del(p, cut); } }
  function setBpm(p, bpm) { p.bpm = Math.max(40, Math.min(240, Math.round(bpm * 100) / 100)); }
  function setRate(p, id, rate) { const f = find(p, id); if (!f) return; const r = f.r, k = (r.rate || 1) / rate; r.rate = rate; r.off *= k; r.len *= k; r.fi = (r.fi || 0) * k; r.fo = (r.fo || 0) * k; if (r.takes) r.takes.forEach((x) => { x.off *= k; }); }
  function addTrack(p, type, o) { if (p.tracks.length >= MAX_TRACKS) return null; const used = p.tracks.filter((t) => t.type === type).length, t = track(type, { color: p.tracks.length, ...o }); if (used && !(o && o.name)) t.name += " " + (used + 1); p.tracks.push(t); return t; }
  function dupTrack(p, id) { const t = T(p, id); if (!t || p.tracks.length >= MAX_TRACKS) return null; const n = clone(t); n.id = uid(); n.name = t.name + " copy"; n.solo = false; n.regions.forEach((r) => { r.id = uid(); }); p.tracks.splice(p.tracks.indexOf(t) + 1, 0, n); return n; }
  function quantize(r, g, amt) { r.notes.forEach((n) => { n.s = Math.max(0, n.s + (snap(n.s, g) - n.s) * (amt == null ? 1 : amt)); }); }
  /* Audio nobody uses any more isn't carried along. */
  function tidy(p) { const used = new Set(); for (const t of p.tracks) for (const r of t.regions) { if (r.src) used.add(r.src); (r.takes || []).forEach((k) => used.add(k.src)); } const a = {}; for (const k in p.audio) if (used.has(k)) a[k] = p.audio[k]; return { ...p, audio: a }; }

  /* ── undo ─────────────────────────────────────────────────────── */
  class History { constructor() { this.u = []; this.r = []; } mark(p) { const s = JSON.stringify(p); if (this.u[this.u.length - 1] === s) return; this.u.push(s); if (this.u.length > 80) this.u.shift(); this.r = []; }
    step(p, from, to) { const now = JSON.stringify(p); let s; while ((s = from.pop()) === now) { /* nothing had changed */ } if (!s) return null; to.push(now); const q = JSON.parse(s); q.audio = { ...q.audio, ...p.audio }; return q; }
    undo(p) { return this.step(p, this.u, this.r); } redo(p) { return this.step(p, this.r, this.u); } }

  /* Ready-made grooves, so the first tap makes music. Rows: pad → steps ("x" hit, "o" soft). */
  const G = (bpm, kit, swing, rows) => ({ bpm, kit, swing, rows });
  const GROOVES = {
    "Trap": G(142, "trap", 0, { 0: "x..x......x.....", 1: "........x.......", 2: "........x.......", 4: "x.x.x.xxx.x.xooo", 11: "x.........x....." }), "Boom bap": G(90, "boombap", 0.35, { 0: "x......x..x.....", 1: "....x.......x..o", 4: "x.x.x.x.x.x.x.x." }),
    "House": G(124, "house", 0, { 0: "x...x...x...x...", 2: "....x.......x...", 5: "..x...x...x...x.", 9: "o.oxo.oxo.oxo.ox" }), "Drill": G(142, "drill", 0, { 0: "x.....x...x.....", 1: "......x.......x.", 4: "x..x..x.x..x..x.", 3: "...........x....", 11: "x.....x...x....." }),
    "R&B": G(76, "c808", 0.25, { 0: "x..x......x.....", 2: "....x.......x...", 4: "x.xxx.x.x.x.xxx.", 9: "..o...o...o...o." }), "Afro": G(108, "house", 0.15, { 0: "x...x...x...x...", 3: "...x..x....x..x.", 9: "x.oxx.oxx.oxx.ox", 10: "......x.......x." }),
    "Reggaeton": G(94, "c808", 0, { 0: "x...x...x...x...", 1: "...x..x....x..x.", 4: "x.x.x.x.x.x.x.x." }), "Rock": G(118, "live", 0, { 0: "x......xx.......", 1: "....x.......x...", 4: "x.x.x.x.x.x.x.x." }), "Lo-fi": G(80, "lofi", 0.4, { 0: "x.....x...x.....", 1: "....x.......x...", 4: "x.x.x.x.x.xox.x.", 9: "..o...o...o...o." }),
  };
  function groove(name, bars) { const g = GROOVES[name], notes = []; for (let b = 0; b < (bars || 1); b++) for (const [p, row] of Object.entries(g.rows)) [...row].forEach((c, i) => { if (c !== ".") notes.push({ p: +p, s: b * 4 + i / 4, l: 0.25, v: c === "x" ? 0.95 : 0.5 }); }); return notes; }

  /* Something to press play on: four bars, four tracks, all made here. */
  function demo() { const p = project({ name: "Demo", bpm: 142, key: 9, scale: "Minor", loop: { on: true, s: 0, e: 32 } }), n = (a) => a.map(([q, s, l, v]) => ({ p: q, s, l, v: v || 0.8 })), part = (len, clen, notes) => [{ id: uid(), s: 0, len, clen, notes }];
    addTrack(p, "drum", { name: "Drums", kit: "trap", regions: part(32, 4, groove("Trap", 1).filter((x) => x.p !== 11)) });
    addTrack(p, "inst", { name: "808", inst: "b808", vol: 0.75, regions: part(32, 16, n([[45, 0, 2.4, 0.95], [45, 2.5, 1], [41, 4, 2.4, 0.95], [48, 6.5, 1.2], [48, 8, 2.4, 0.95], [48, 10.5, 1], [43, 12, 2.4, 0.95], [43, 14.5, 1.2]])) });
    addTrack(p, "inst", { name: "Electric piano", inst: "ep", vol: 0.42, fx: fx({ verb: { amt: 0.3 }, duck: { amt: 0.45 } }), regions: part(32, 16, n([[57, 0, 3.8], [60, 0, 3.8], [64, 0, 3.8], [67, 0, 3.8], [53, 4, 3.8], [57, 4, 3.8], [60, 4, 3.8], [64, 4, 3.8], [55, 8, 3.8], [60, 8, 3.8], [64, 8, 3.8], [55, 12, 3.8], [59, 12, 3.8], [62, 12, 3.8]])) });
    addTrack(p, "inst", { name: "Bells", inst: "bells", vol: 0.3, pan: 0.2, fx: fx({ echo: { amt: 0.35 }, verb: { amt: 0.35 } }), regions: part(32, 16, n([[76, 0, 0.5], [72, 0.75, 0.5], [69, 1.5, 1], [71, 3, 0.5], [72, 4, 1], [69, 5.5, 1], [76, 8, 0.5], [79, 8.75, 0.5], [76, 9.5, 1], [74, 11, 0.5], [74, 12, 1], [71, 13.5, 1.5]])) }); return p; }

  root.LabsModel = { demo,  uid, clone, fx, FX, VOICE, track, project, migrate, beat, secs, lenB, endB, find, T, end, events, gainAt, audioKey, snap, move, trimL, trimR, split, dup, del, carve, setBpm, setRate, addTrack, dupTrack, quantize, tidy, History, GROOVES, groove, MAX_TRACKS };
})(typeof globalThis !== "undefined" ? globalThis : self);
