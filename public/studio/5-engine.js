/* STUDIO · THE ENGINE v1.0 — 2026-12-23
   One graph, one scheduler: the same code plays the song live and renders the file.
   track:  sound → gate · de-esser · comp (labs-dyn) → EQ → drive → chorus → duck → volume curve → fader → pan → mix
                                                                     sends after the fader → echo, reverb
   mix:    low cut → tone → glue → labs-lim (true peak, −1 dB) → out
   Live, a timer looks a quarter second ahead and books everything on the audio clock, so a busy phone never drags. */
(function (root) {
  "use strict";
  const M = root.LabsModel, D = root.LabsDSP, S = root.LabsSounds, VER = root.LABS_STUDIO_V || "";
  const FADE = 0.004;

  /* ── the worker ───────────────────────────────────────────────── */
  let W = null, wid = 0; const wait = new Map();
  function work(op, chans, sr, o) { if (!W) { W = new Worker("/studio/6-worker.js" + VER); W.onmessage = (e) => { const w = wait.get(e.data.id); wait.delete(e.data.id); if (w) e.data.err ? w[1](new Error(e.data.err)) : w[0](e.data.r); }; W.onerror = () => { for (const w of wait.values()) w[1](new Error("The studio's worker stopped")); wait.clear(); W = null; }; }
    return new Promise((ok, no) => { const id = ++wid; wait.set(id, [ok, no]); W.postMessage({ id, op, chans, sr, o: o || {} }); }); }
  const chansOf = (b) => Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i));
  const toBuf = (chans, sr) => { const b = new AudioBuffer({ length: Math.max(1, chans[0].length), numberOfChannels: chans.length, sampleRate: sr }); chans.forEach((c, i) => b.copyToChannel(c, i)); return b; };

  /* ── rooms and rows of echo ───────────────────────────────────── */
  const ROOMS = { room: [0.7, 0.004, 5200, 0.6], plate: [1.9, 0.012, 7800, 0.3], hall: [3.4, 0.028, 4800, 0.45] }, irs = {};
  function room(ctx, type) { const k = type + ctx.sampleRate; if (irs[k]) return irs[k]; const [dur, pre, hz, er] = ROOMS[type] || ROOMS.plate, sr = ctx.sampleRate, n = Math.ceil(sr * (dur * 1.15 + pre)), b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: sr }); let en = 0;
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c), r = S.rng(c * 77 + 5), p0 = Math.floor(pre * sr); let a = 0, z = 0; for (let i = p0; i < n; i++) { const t = (i - p0) / sr, k2 = 1 - Math.exp(-2 * Math.PI * (hz * Math.exp(-t / dur * 1.6) + 500) / sr); a += (r() - a) * k2; z += (a - z) * 0.012; d[i] = (a - z) * Math.exp(-6.9 * t / dur) * Math.min(1, t / 0.006 + 0.15); }
      for (let e = 0; e < 9; e++) { const i = p0 + Math.floor(sr * (0.003 + e * 0.0061 + (r() + 1) * 0.0025)); if (i < n) d[i] += er * r() * Math.exp(-e * 0.2); } for (let i = 0; i < n; i++) en += d[i] * d[i]; }
    const g = 1 / Math.sqrt(en / 2) * 0.9; for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] *= g; } return irs[k] = b; }
  const curve = (amt) => { const k = 1 + amt * 11, o = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1; o[i] = Math.tanh(x * k + 0.12 * amt) - Math.tanh(0.12 * amt); } const m = Math.max(Math.abs(o[0]), o[2048]); return o.map((v) => v / m); };
  const biq = (ctx, type, f, g, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (g != null) b.gain.value = g; if (q) b.Q.value = q; return b; };

  /* ── the graph ────────────────────────────────────────────────── */
  class Graph {
    constructor(ctx, p, o) { this.ctx = ctx; this.o = o || {}; this.tr = new Map(); const g = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
      this.mix = g(p.master.vol); this.cut = biq(ctx, "highpass", 24, null, 0.7); this.lo = biq(ctx, "lowshelf", 110, p.master.lo); this.hi = biq(ctx, "highshelf", 7000, p.master.hi);
      this.glue = new AudioWorkletNode(ctx, "labs-dyn", { outputChannelCount: [2], channelCount: 2, channelCountMode: "explicit", processorOptions: { p: this.glueP(p) } });
      this.mix.connect(this.cut); this.cut.connect(this.lo); this.lo.connect(this.hi); this.hi.connect(this.glue);
      if (this.o.raw) this.glue.connect(ctx.destination);
      else { this.lim = new AudioWorkletNode(ctx, "labs-lim", { outputChannelCount: [2], channelCount: 2, channelCountMode: "explicit", processorOptions: { p: { gain: p.master.push, ceil: -1 } } }); this.gr = 0; this.lim.port.onmessage = (e) => { this.gr = e.data; }; this.glue.connect(this.lim); this.out = g(1); this.lim.connect(this.out); this.out.connect(ctx.destination); this.an = [0, 1].map(() => { const a = ctx.createAnalyser(); a.fftSize = 1024; return a; }); const sp = ctx.createChannelSplitter(2); this.lim.connect(sp); sp.connect(this.an[0], 0); sp.connect(this.an[1], 1); }
      this.verb = ctx.createConvolver(); this.verb.normalize = false; this.verb.buffer = room(ctx, p.verb); this.verbK = p.verb; this.verb.connect(this.mix);
      this.dl = ctx.createDelay(3); this.fb = g(0.36); this.dlp = biq(ctx, "lowpass", 3600); const hp = biq(ctx, "highpass", 240); this.dl.connect(this.dlp); this.dlp.connect(hp); hp.connect(this.fb); this.fb.connect(this.dl); hp.connect(this.mix); this.sync(p); }
    glueP(p) { const a = p.master.glue; return a > 0.01 ? { comp: { th: -12 - a * 14, ra: 1.4 + a * 1.4, at: 0.02, re: 0.2, mk: a * 4 } } : {}; }
    set(param, v) { if (this.o.off) param.value = v; else param.setTargetAtTime(v, this.ctx.currentTime, 0.015); }
    /* Bring the graph in line with the project: knobs glide, a track whose effects changed is rewired. */
    sync(p) { const any = p.tracks.some((t) => t.solo), keep = new Set(); this.set(this.mix.gain, p.master.vol); this.set(this.lo.gain, p.master.lo); this.set(this.hi.gain, p.master.hi); const gp = JSON.stringify(this.glueP(p)); if (gp !== this.gp) { this.gp = gp; this.glue.port.postMessage(JSON.parse(gp)); } if (this.lim) this.lim.port.postMessage({ gain: p.master.push }); this.set(this.dl.delayTime, Math.min(2.9, M.secs(p, p.echo)));
      if (p.verb !== this.verbK) { this.verbK = p.verb; this.verb.buffer = room(this.ctx, p.verb); }
      for (const t of p.tracks) { keep.add(t.id); let n = this.tr.get(t.id); if (!n) { n = this.make(); this.tr.set(t.id, n); } const f = t.fx, sig = ["gate", "dees", "comp", "eq", "drive", "chorus"].map((k) => f[k].on ? 1 : 0).join(""); if (sig !== n.sig) this.wire(n, f, sig); this.knobs(n, f);
        const on = this.o.solo ? this.o.solo === t.id : any ? t.solo : !t.mute; this.set(n.fader.gain, on ? t.vol : 0); this.set(n.pan.pan, t.pan); this.set(n.sv.gain, f.verb.on ? f.verb.amt : 0); this.set(n.se.gain, f.echo.on ? f.echo.amt : 0); if (!f.duck.on) this.set(n.duck.gain, 1); }
      for (const [id, n] of this.tr) if (!keep.has(id)) { this.clear(n); [n.in, n.duck, n.auto, n.fader, n.pan, n.sv, n.se].forEach((x) => x.disconnect()); this.tr.delete(id); } }
    make() { const c = this.ctx, g = () => c.createGain(), n = { in: g(), duck: g(), auto: g(), fader: g(), pan: c.createStereoPanner(), sv: g(), se: g(), fx: [], sig: null, gr: 0 }; n.fader.gain.value = 0; n.duck.connect(n.auto); n.auto.connect(n.fader); n.fader.connect(n.pan); n.pan.connect(this.mix); n.pan.connect(n.sv); n.sv.connect(this.verb); n.pan.connect(n.se); n.se.connect(this.dl); if (!this.o.off) { n.an = c.createAnalyser(); n.an.fftSize = 512; n.pan.connect(n.an); } return n; }
    clear(n) { if (n.dyn) n.dyn.port.postMessage("end"); n.in.disconnect(); n.fx.forEach((x) => { try { if (x.stop) x.stop(); x.disconnect(); } catch (e) {} }); n.fx = []; n.dyn = n.eq = n.drv = n.cho = null; n.dp = null; }
    wire(n, f, sig) { const c = this.ctx; this.clear(n); n.sig = sig; let h = n.in; const add = (x) => { h.connect(x); n.fx.push(x); h = x; };
      if (f.gate.on || f.dees.on || f.comp.on) { n.dp = JSON.stringify(dynP(f)); n.dyn = new AudioWorkletNode(c, "labs-dyn", { outputChannelCount: [2], channelCount: 2, channelCountMode: "explicit", processorOptions: { p: dynP(f) } }); n.dyn.port.onmessage = (e) => { n.gr = e.data; }; add(n.dyn); }
      if (f.eq.on) { n.eq = [biq(c, "highpass", f.eq.hp, null, 0.7), biq(c, "lowshelf", 180, f.eq.lo), biq(c, "peaking", f.eq.mf, f.eq.mid, 0.9), biq(c, "highshelf", 6500, f.eq.hi)]; n.eq.forEach(add); }
      if (f.drive.on) { const w = c.createWaveShaper(); w.oversample = "4x"; w.curve = curve(f.drive.amt); w._a = f.drive.amt; const mk = c.createGain(); mk.gain.value = 1 / (1 + f.drive.amt * 1.6); add(w); add(mk); n.drv = [w, mk]; }
      if (f.chorus.on) { const dry = c.createGain(), wet = c.createGain(), out = c.createGain(), mg = c.createChannelMerger(2); h.connect(dry); dry.connect(out); [[0.0113, 0.0021, 0.62], [0.0171, 0.0027, 0.47]].forEach(([d, m, r], i) => { const mono = c.createGain(), dl = c.createDelay(0.06), l = c.createOscillator(), lg = c.createGain(); mono.channelCount = 1; mono.channelCountMode = "explicit"; dl.delayTime.value = d; l.frequency.value = r; lg.gain.value = m; l.connect(lg); lg.connect(dl.delayTime); l.start(); h.connect(mono); mono.connect(dl); dl.connect(mg, 0, i); n.fx.push(l, lg, mono, dl); }); mg.connect(wet); wet.connect(out); n.fx.push(dry, wet, mg, out); n.cho = wet; h = out; }
      h.connect(n.duck); }
    knobs(n, f) { if (n.dyn) { const s = JSON.stringify(dynP(f)); if (s !== n.dp) { n.dp = s; n.dyn.port.postMessage(JSON.parse(s)); } } if (n.eq) { const [a, b, c, d] = n.eq; this.set(a.frequency, f.eq.hp); this.set(b.gain, f.eq.lo); this.set(c.gain, f.eq.mid); this.set(c.frequency, f.eq.mf); this.set(d.gain, f.eq.hi); } if (n.drv && n.drv[0]._a !== f.drive.amt) { n.drv[0].curve = curve(f.drive.amt); n.drv[0]._a = f.drive.amt; this.set(n.drv[1].gain, 1 / (1 + f.drive.amt * 1.6)); } if (n.cho) this.set(n.cho.gain, f.chorus.amt); }
  }
  const dynP = (f) => ({ ...(f.gate.on ? { gate: { th: f.gate.th } } : {}), ...(f.dees.on ? { dees: { amt: f.dees.amt } } : {}), ...(f.comp.on ? { comp: { th: f.comp.th, ra: f.comp.ra, at: f.comp.at, re: f.comp.re, mk: f.comp.mk } } : {}) });

  /* ── booking sounds on the clock ──────────────────────────────────
     A stretch of the song from beat `from`, starting at ctx time `t0`. Live keeps adding to it; a render books it all. */
  class Player {
    constructor(ctx, graph, bank) { this.ctx = ctx; this.g = graph; this.bank = bank; this.live = new Set(); this.last = {}; this.open = {}; }
    start(p, from, t0, end) { this.p = p; this.from = from; this.t0 = t0; this.stopAt = end; this.last = {};
      for (const t of p.tracks) { const n = this.g.tr.get(t.id); if (!n) continue; const a = n.auto.gain; a.cancelScheduledValues(t0); a.setValueAtTime(M.gainAt(t.auto, from), t0); for (const [b, v] of t.auto || []) if (b > from) a.linearRampToValueAtTime(v, this.at(b)); if (t.fx.duck.on) { n.duck.gain.cancelScheduledValues(t0); n.duck.gain.setValueAtTime(1, t0); }
        if (t.type === "audio") for (const r of t.regions) if (r.s < from - 1e-6 && M.endB(p, t, r) > from + 0.01) this.audio(t, r, from); } }
    at(b) { return this.t0 + M.secs(this.p, b - this.from); }
    book(a, z) { const p = this.p; for (const t of p.tracks) { const n = this.g.tr.get(t.id); if (!n) continue;
      if (t.type === "audio") { for (const r of t.regions) if (r.s >= a - 1e-6 && r.s < z - 1e-6) this.audio(t, r, r.s); }
      else for (const r of t.regions) { if (r.mute || r.s >= z || r.s + r.len <= a) continue; const ev = M.events(r, a, z); ev.sort((x, y) => x.s - y.s); for (const e of ev) this.note(t, n, e); } }
      const kicks = this.kicks(a, z); if (kicks.length) for (const t of p.tracks) if (t.fx.duck.on) { const d = this.g.tr.get(t.id); if (!d) continue; for (const k of kicks) { const w = this.at(k), g = d.duck.gain, f = Math.max(0.04, 1 - t.fx.duck.amt * 0.95); g.setTargetAtTime(f, w, 0.004); g.setTargetAtTime(1, w + 0.035, 0.05 + t.fx.duck.amt * 0.05); } } }
    kicks(a, z) { const o = []; const any = this.p.tracks.some((t) => t.solo); for (const t of this.p.tracks) if (t.type === "drum" && !t.mute && (!any || t.solo)) for (const r of t.regions) if (!r.mute) for (const e of M.events(r, a, z)) if (e.p === 0) o.push(e.s); return [...new Set(o)].sort((x, y) => x - y); }
    swing(b) { const s = this.p.swing || 0; if (!s) return b; const q = b * 4, i = Math.round(q); return Math.abs(q - i) < 0.02 && i % 2 ? b + s * 0.125 : b; }
    note(t, n, e) { const at = Math.max(this.ctx.currentTime, this.at(this.swing(e.s))); if (this.stopAt != null && e.s >= this.stopAt - 1e-6) return; if (t.type === "drum") return this.pad(t, n, e.p, e.v, at);
      const len = Math.max(0.03, M.secs(this.p, this.stopAt != null ? Math.min(e.l, this.stopAt - e.s) : e.l) - 0.004), h = S.note(this.ctx, n.in, t.inst, e.p, e.v, at, len, this.last[t.id]); this.last[t.id] = h; this.live.add(h); }
    pad(t, n, i, v, at) { const b = this.bank.pad(t, i, this.ctx.sampleRate); if (!b) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; g.gain.value = 0.12 + 0.88 * v * v; s.connect(g); g.connect(n.in); s.start(at);
      const k = t.id; if (i === 4 || i === 5) { const o = this.open[k]; if (o && o.end > at) { o.g.gain.setTargetAtTime(0, at, 0.006); try { o.srcs[0].stop(at + 0.05); } catch (e) {} } }   // a closed hat shuts the open one
      const h = { srcs: [s], g, end: at + b.duration }; if (i === 5) this.open[k] = h; this.live.add(h); return h; }
    audio(t, r, from) { if (r.mute) return; const p = this.p, n = this.g.tr.get(t.id), b = this.bank.region(p, t, r); if (!b || !n) return; let into = M.secs(p, from - r.s), len = r.len - into; const at = Math.max(this.ctx.currentTime, this.at(from)); into += Math.max(0, this.ctx.currentTime - this.at(from)); len = r.len - into; const off = r.off + into; len = Math.min(len, b.duration - off); if (this.stopAt != null) len = Math.min(len, M.secs(p, this.stopAt - from)); if (len <= 0.002) return;
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), G = r.gain == null ? 1 : r.gain, fi = Math.min(Math.max(FADE, r.fi || 0), r.len / 2), fo = Math.min(Math.max(FADE, r.fo || 0), r.len / 2), env = (x) => G * Math.min(1, x / fi, Math.max(0, (r.len - x) / fo)); s.buffer = b;
      const a = g.gain; a.setValueAtTime(into > 0 ? 0 : env(0), at); if (into > 0) a.linearRampToValueAtTime(env(into + FADE), at + FADE); else a.linearRampToValueAtTime(G, at + fi); if (into > 0 && into < fi) a.linearRampToValueAtTime(G, at + fi - into);
      const fs = r.len - fo - into; if (fs > FADE) a.setValueAtTime(G, at + fs); if (fs < len) a.linearRampToValueAtTime(env(into + len), at + len); else a.linearRampToValueAtTime(0, at + len + FADE);
      s.connect(g); g.connect(n.in); s.start(at, off, len + FADE); this.live.add({ srcs: [s], g, end: at + len + FADE }); }
    sweep() { const now = this.ctx.currentTime; for (const h of this.live) if (h.end < now - 0.1) { h.g.disconnect(); this.live.delete(h); } }
    stop(at) { at = Math.max(this.ctx.currentTime, at || 0); for (const h of this.live) { h.g.gain.cancelScheduledValues(at); h.g.gain.setTargetAtTime(0, at, 0.006); h.srcs.forEach((s) => { try { s.stop(at + 0.04); } catch (e) {} }); setTimeout(() => { try { h.g.disconnect(); } catch (e) {} }, 200); } this.live.clear(); this.last = {}; this.open = {}; }
  }

  /* ── the bank: every sound that's loaded ──────────────────────── */
  class Bank {
    constructor(ctx) { this.ctx = ctx; this.raw = new Map(); this.done = new Map(); this.busy = new Map(); this.pads = new Map(); this.pk = new WeakMap(); this.miss = new Set(); this.on = () => {}; this.local = async () => null; }
    decode(ab) { return new Promise((ok, no) => { const r = this.ctx.decodeAudioData(ab, ok, (e) => no(e || new Error("couldn't read that sound"))); if (r && r.catch) r.catch(() => {}); }); }
    put(id, b) { this.raw.set(id, b); }
    async load(id, a) { if (this.raw.has(id)) return this.raw.get(id); const k = "l" + id; if (this.busy.has(k)) return this.busy.get(k);
      const j = (async () => { let ab = await this.local(id); if (!ab) { if (!a || !a.url) throw new Error("missing"); const r = await fetch(a.url); if (!r.ok) throw new Error("missing"); ab = await r.arrayBuffer(); } const b = await this.decode(ab); this.raw.set(id, b); if (a && !a.dur) a.dur = b.duration; this.miss.delete(id); return b; })().catch((e) => { this.miss.add(id); throw e; }).finally(() => this.busy.delete(k)); this.busy.set(k, j); return j; }
    /* What this region plays: its recording, or the tuned / stretched / turned-round copy once that's ready. */
    region(p, t, r) { const k = M.audioKey(p, t, r); if (!k.o) return this.raw.get(r.src); const d = this.done.get(k.key); if (d) return d; const w = this.raw.get(r.src); return w && k.o.rate === 1 && !k.o.semis && !k.o.rev ? w : null; }
    ready(p, t, r) { const k = M.audioKey(p, t, r); return k.o ? this.done.has(k.key) : this.raw.has(r.src); }
    async need(p) { const jobs = []; for (const t of p.tracks) { if (t.type === "audio") for (const r of t.regions) jobs.push(this.prep(p, t, r)); if (t.type === "drum") for (const i in t.pads || {}) jobs.push(this.load("pad:" + t.pads[i].url, { url: t.pads[i].url })); } const o = await Promise.allSettled(jobs); this.trim(p); return o.filter((x) => x.status === "rejected").length; }
    async prep(p, t, r) { const k = M.audioKey(p, t, r), b = await this.load(r.src, p.audio[r.src]); if (r.len > b.duration / (r.rate || 1) - r.off + 0.01) r.len = Math.max(0.05, b.duration / (r.rate || 1) - r.off); if (!k.o || this.done.has(k.key)) return; if (!this.busy.has(k.key)) { this.busy.set(k.key, work("process", chansOf(b), b.sampleRate, k.o).then((c) => { this.done.set(k.key, toBuf(c, b.sampleRate)); }).finally(() => { this.busy.delete(k.key); this.on(); })); this.on(); } return this.busy.get(k.key); }
    /* A phone has only so much memory: copies nobody plays any more go. */
    trim(p) { const a = new Set(), d = new Set(); for (const t of p.tracks) { for (const r of t.regions) if (r.src) { a.add(r.src); (r.takes || []).forEach((x) => a.add(x.src)); d.add(M.audioKey(p, t, r).key); } for (const i in t.pads || {}) a.add("pad:" + t.pads[i].url); } let n = 0; for (const b of this.raw.values()) n += b.length * b.numberOfChannels; for (const k of [...this.done.keys()]) if (!d.has(k) && this.done.size > d.size + 3) this.done.delete(k); if (n * 4 > 3e8) for (const k of [...this.raw.keys()]) if (!a.has(k)) this.raw.delete(k); }
    pad(t, i, sr) { const o = (t.pads || {})[i]; if (o) return this.raw.get("pad:" + o.url) || null; const k = t.kit + i + "@" + sr; if (!this.pads.has(k)) { const y = S.drum(sr, t.kit, i); this.pads.set(k, y ? toBuf([y], sr) : null); } return this.pads.get(k); }
    peaks(b) { let q = this.pk.get(b); if (!q) this.pk.set(b, q = D.peaks(chansOf(b), 256)); return q; }
    warm(p) { for (const t of p.tracks) { if (t.type === "drum") for (let i = 0; i < 12; i++) this.pad(t, i, this.ctx.sampleRate); } }
  }

  /* ── the engine ───────────────────────────────────────────────── */
  class Engine {
    constructor() { this.playing = false; this.pos = 0; this.metro = false; this.segs = []; this.onstop = () => {}; this.ontick = () => {}; }
    async boot() { if (this.ctx) { if (this.ctx.state !== "running") await this.ctx.resume(); return; } if (this.booting) return this.booting;
      return this.booting = (async () => { const C = root.AudioContext || root.webkitAudioContext; if (!C || !root.AudioWorkletNode) throw new Error("This browser can't run the Studio — open LABS in Safari or Chrome"); const c = new C({ latencyHint: "interactive" }); c.resume().catch(() => {}); await modules(c); this.bank = this.bank || new Bank(c); this.bank.ctx = c; this.ctx = c; c.onstatechange = () => { if (c.state !== "running" && this.playing) this.stop(); }; this.booting = null; })().catch((e) => { this.booting = null; throw e; }); }
    use(p) { this.p = p; if (!this.ctx) return; if (!this.g) this.g = new Graph(this.ctx, p); else this.g.sync(p); if (!this.pl) this.pl = new Player(this.ctx, this.g, this.bank); }
    ahead() { return this.ctx ? (Math.round(this.ctx.sampleRate * 0.005) + 6) / this.ctx.sampleRate : 0; }   // the limiter's look-ahead: everything you hear is this much behind the clock
    lag() { return this.ctx ? (this.ctx.outputLatency || this.ctx.baseLatency || 0) + this.ahead() : 0; }
    beatAt(t) { let s = this.segs[0]; for (const x of this.segs) if (x.t0 <= t + 1e-9) s = x; return s ? Math.max(s.from, s.from + M.beat(this.p, t - s.t0)) : this.pos; }
    now() { return this.playing ? this.beatAt(this.ctx.currentTime - this.lag()) : this.pos; }
    play(o) { o = o || {}; if (this.playing) this.stop(); const c = this.ctx, p = this.p; this.bank.warm(p); let from = this.pos; const L = this.loop(); if (L && !o.rec && (from >= L.e - 1e-6)) from = L.s; if (!L && !o.rec && from >= M.end(p) - 1e-6) from = 0;
      const cnt = o.count ? o.count * p.sig : 0, t = c.currentTime + 0.12; for (let i = 0; i < cnt; i++) this.click(t + M.secs(p, i), i % p.sig === 0); this.playing = true; this.rec = !!o.rec; const t0 = t + M.secs(p, cnt); this.segs = [{ from, t0 }]; this.pl.start(p, from, t0, L ? L.e : null); this.head = from; this.tick(); this.tm = setInterval(() => this.tick(), 40); return { from, t0 }; }
    loop() { const l = this.p.loop; return l.on && l.e - l.s >= 0.25 && (this.playing || this.pos < l.e) ? l : null; }
    tick() { if (!this.playing) return; const c = this.ctx, p = this.p, hz = c.currentTime + (document.hidden ? 1.6 : 0.28);
      for (let k = 0; k < 64; k++) { const s = this.segs[this.segs.length - 1], L = this.pl.stopAt != null ? p.loop : null, want = s.from + M.beat(p, hz - s.t0), z = L ? Math.min(want, this.pl.stopAt) : want; if (z > this.head) { this.pl.book(this.head, z); if (this.metro) for (let b = Math.ceil(this.head - 1e-6); b < z - 1e-6; b++) this.click(s.t0 + M.secs(p, b - s.from), b % p.sig === 0); this.head = z; }
        if (L && want >= this.pl.stopAt) { const t0 = s.t0 + M.secs(p, this.pl.stopAt - s.from), keep = this.pl.live; this.segs.push({ from: L.s, t0 }); if (this.segs.length > 40) this.segs.splice(0, 20); this.pl.start(p, L.s, t0, L.e); this.pl.live = keep; this.head = L.s; } else break; }
      this.pl.sweep(); const n = this.now(); if (!this.rec && this.pl.stopAt == null && n > M.end(p) + 0.5 && n > this.segs[0].from + 1) { this.stop(); this.pos = 0; this.onstop(); } }
    stop() { if (!this.playing) return; this.pos = Math.max(0, this.now()); this.playing = false; this.rec = false; clearInterval(this.tm); this.pl.stop(); this.segs = []; this.g.tr.forEach((n) => { const a = n.auto.gain, d = n.duck.gain, t = this.ctx.currentTime; d.cancelScheduledValues(t); d.setTargetAtTime(1, t, 0.02); a.cancelScheduledValues(t); }); this.ontick(); }
    seek(b) { b = Math.max(0, b); if (this.playing && !this.rec) { this.stop(); this.pos = b; this.play(); } else if (!this.playing) this.pos = b; }
    /* The song changed while it's playing: pick it up from here, on the beat it's on. */
    refresh() { if (!this.playing || this.rec) return; const c = this.ctx, t = c.currentTime + 0.05, b = this.beatAt(t); this.pl.stop(t); const L = this.p.loop.on && b < this.p.loop.e ? this.p.loop : null; this.segs = [{ from: b, t0: t }]; this.pl.start(this.p, b, t, L ? L.e : null); this.head = b; this.tick(); }
    click(at, hi) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.value = hi ? 1760 : 1175; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(hi ? 0.34 : 0.2, at + 0.001); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.045); o.connect(g); g.connect(this.g.lim); o.start(at); o.stop(at + 0.06); this.pl.live.add({ srcs: [o], g, end: at + 0.06 }); }
    /* Playing a key or a pad by hand. */
    down(t, p, v) { const n = this.g && this.g.tr.get(t.id); if (!n) return null; const at = this.ctx.currentTime; if (t.type === "drum") { this.pl.pad(t, n, p, v, at); return { stop() {} }; } const h = S.note(this.ctx, n.in, t.inst, p, v, at, null, null); return { stop: () => { h.stop(this.ctx.currentTime); this.pl.live.add(h); } }; }
    level(an) { if (!an) return 0; const b = this._b && this._b.length === an.fftSize ? this._b : (this._b = new Float32Array(an.fftSize)); an.getFloatTimeDomainData(b); let m = 0; for (let i = 0; i < b.length; i++) { const v = Math.abs(b[i]); if (v > m) m = v; } return m; }

    /* ── making the file ── o: solo (a stem) · from/to (beats) */
    async render(p, o) { o = o || {}; const sr = 44100, from = o.from || 0, to = o.to == null ? M.end(p) : o.to; if (to <= from) throw new Error("There's nothing to export yet"); const sec = M.secs(p, to - from) + (o.tail == null ? 3 : o.tail), O = root.OfflineAudioContext || root.webkitOfflineAudioContext, c = new O(2, Math.ceil(sr * sec), sr); await modules(c); const q = { ...p, loop: { on: false, s: 0, e: 1 } }, g = new Graph(c, q, { off: true, raw: true, solo: o.solo }), bk = Object.create(this.bank), pl = new Player(c, g, bk); pl.start(q, from, 0, to); pl.book(from, to); const b = await c.startRendering(); let n = b.length; const L = b.getChannelData(0), R = b.getChannelData(1), floor = Math.ceil(sr * M.secs(p, to - from)); while (n > floor && Math.abs(L[n - 1]) < 1e-4 && Math.abs(R[n - 1]) < 1e-4) n--; return { sr, chans: [L.slice(0, n), R.slice(0, n)] }; }
    /* The finished master: rendered, brought to the loudness you picked, held under −1 dB true peak. */
    async master(p) { const r = await this.render(p), m = await work("master", r.chans, r.sr, { target: p.master.target, ceil: -1 }); return { sr: r.sr, ...m }; }
  }
  async function modules(c) { for (const f of ["1-dsp.js", "2-worklets.js"]) await c.audioWorklet.addModule("/studio/" + f + VER); }
  root.LabsEngine = { Engine, Bank, Graph, Player, work, chansOf, toBuf, ROOMS };
})(typeof globalThis !== "undefined" ? globalThis : self);
