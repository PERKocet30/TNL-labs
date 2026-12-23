/* STUDIO · SOUNDS v1.0 — 2026-12-23
   Every built-in sound is made here, so the Studio opens at once with nothing to download.
   - Drum kits: each pad is worked out once, sample by sample, and then played like any sample —
     so a member's own file can take a pad's place (July's kick, snare, hat, clap and 808 are the start of these).
   - Instruments: "tone" ones are played by oscillators, "string" ones are worked out note by note and kept.
   Random numbers are seeded: a hit sounds the same live, in the export and in the stems. */
(function (root) {
  "use strict";
  const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2147483648 - 1; };
  const TAU = Math.PI * 2, midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const buf = (sr, s) => new Float32Array(Math.ceil(sr * s));
  const sat = (x, k) => Math.tanh(x * k) / Math.tanh(k);
  function norm(y, pk) { let m = 0; for (let i = 0; i < y.length; i++) m = Math.max(m, Math.abs(y[i])); if (m) for (let i = 0; i < y.length; i++) y[i] *= pk / m; const f = Math.min(200, y.length); for (let i = 0; i < f; i++) y[y.length - 1 - i] *= i / f; return y; }
  class SVF { constructor(sr, f, q) { this.g = Math.tan(Math.PI * Math.min(0.45, f / sr)); this.k = 1 / q; this.a = 0; this.b = 0; }
    run(x) { const { g, k } = this, h = (x - (g + k) * this.a - this.b) / (1 + g * (g + k)), bp = g * h + this.a, lp = g * bp + this.b; this.a = g * h + bp; this.b = g * bp + lp; this.lp = lp; this.bp = bp * k; this.hp = h; return this; } }

  /* ── the drums ─────────────────────────────────────────────────── */
  const V = {
    kick(sr, o) { const y = buf(sr, o.d + 0.05), r = rng(1), hp = new SVF(sr, 1500, 0.7); let p = 0; for (let i = 0; i < y.length; i++) { const t = i / sr, f = o.f + (o.f0 - o.f) * Math.exp(-t / o.p) + (o.f0 * 2.2) * Math.exp(-t / 0.004); p += f / sr; const e = Math.min(1, t / 0.0012) * Math.exp(-t / (o.d * 0.32)); y[i] = sat(Math.sin(TAU * p) * e, o.k || 1.6) + hp.run(r()).hp * o.c * Math.exp(-t / 0.0035); } return norm(y, 0.95); },
    snare(sr, o) { const y = buf(sr, o.d + 0.08), r = rng(2), b = new SVF(sr, o.n, 0.8), h = new SVF(sr, 4500, 0.7); let p = 0, q = 0; for (let i = 0; i < y.length; i++) { const t = i / sr, w = r(); p += o.f * (1 + 0.6 * Math.exp(-t / 0.012)) / sr; q += o.f * 1.74 * (1 + 0.4 * Math.exp(-t / 0.01)) / sr; b.run(w); h.run(w);
      y[i] = sat((Math.sin(TAU * p) * 0.8 + Math.sin(TAU * q) * 0.35) * Math.exp(-t / 0.055) * o.b + (b.bp * 1.3 + h.hp * 0.45) * Math.exp(-t / (o.d * 0.3)) * (1 - o.b * 0.35) + h.hp * 0.9 * Math.exp(-t / 0.0025), 1.5); } return norm(y, 0.85); },
    clap(sr, o) { const y = buf(sr, o.d + 0.05), r = rng(3), b = new SVF(sr, o.n, 1.4), h = new SVF(sr, 700, 0.7), hits = o.snap ? [0] : [0, 0.0105, 0.021, 0.031]; for (let i = 0; i < y.length; i++) { const t = i / sr; let e = 0; hits.forEach((s, k) => { if (t >= s) e = Math.max(e, k === hits.length - 1 ? Math.exp(-(t - s) / (o.d * 0.28)) : Math.exp(-(t - s) / 0.0035) * 0.8); }); y[i] = h.run(b.run(r()).bp).hp * e; } return norm(y, 0.8); },
    hat(sr, o) { const y = buf(sr, o.d + 0.02), r = rng(4), h = new SVF(sr, o.n, 0.9), h2 = new SVF(sr, o.n, 0.8), fs = [2.0, 3.0, 4.16, 5.43, 6.79, 8.21], ph = fs.map((_, i) => i * 0.13); for (let i = 0; i < y.length; i++) { const t = i / sr; let m = 0; for (let k = 0; k < 6; k++) { ph[k] += fs[k] * (o.f || 205) / sr; m += ph[k] % 1 < 0.5 ? 1 : -1; } y[i] = h2.run(h.run(m / 6 * (o.m == null ? 0.6 : o.m) + r() * 0.5).hp).hp * Math.min(1, t / 0.0006) * (0.75 * Math.exp(-t / (o.d * 0.22)) + 0.25 * Math.exp(-t / 0.006)); } return norm(y, o.g || 0.55); },
    cym(sr, o) { const y = buf(sr, o.d), r = rng(5), h = new SVF(sr, 3200, 0.7), fs = [2.0, 3.11, 4.23, 5.43, 6.79, 8.21, 9.7, 11.3], ph = fs.map(() => 0); for (let i = 0; i < y.length; i++) { const t = i / sr; let m = 0; for (let k = 0; k < 8; k++) { ph[k] += fs[k] * 231 / sr; m += ph[k] % 1 < 0.5 ? 1 : -1; } y[i] = h.run(m / 9 + r() * 0.8).hp * (0.7 * Math.exp(-t / (o.d * 0.24)) + 0.3 * Math.exp(-t / 0.03)); } return norm(y, 0.6); },
    tom(sr, o) { const y = buf(sr, o.d + 0.05), r = rng(6), l = new SVF(sr, 900, 0.7); let p = 0; for (let i = 0; i < y.length; i++) { const t = i / sr; p += o.f * (1 + 0.9 * Math.exp(-t / 0.035)) / sr; y[i] = sat(Math.sin(TAU * p) * Math.exp(-t / (o.d * 0.3)), 1.4) + l.run(r()).lp * 0.35 * Math.exp(-t / 0.02); } return norm(y, 0.85); },
    rim(sr, o) { const y = buf(sr, 0.12), r = rng(7), b = new SVF(sr, o.f, 6); for (let i = 0; i < y.length; i++) { const t = i / sr; y[i] = (Math.sin(TAU * o.f * t) * 0.7 + Math.sin(TAU * o.f * 0.47 * t) * 0.6) * Math.exp(-t / 0.013) + b.run(r()).bp * Math.exp(-t / 0.008); } return norm(y, 0.7); },
    shaker(sr, o) { const y = buf(sr, o.d + 0.02), r = rng(8), b = new SVF(sr, o.f, 1.3); for (let i = 0; i < y.length; i++) { const t = i / sr; y[i] = b.run(r()).bp * Math.min(1, t / (o.d * 0.35)) * Math.exp(-Math.max(0, t - o.d * 0.35) / (o.d * 0.16)); } return norm(y, 0.45); },
    bell(sr, o) { const y = buf(sr, o.d), b = new SVF(sr, 900, 1.2); let p = 0, q = 0; for (let i = 0; i < y.length; i++) { const t = i / sr; p += o.f / sr; q += o.f * 1.48 / sr; y[i] = b.run((p % 1 < 0.5 ? 1 : -1) + (q % 1 < 0.5 ? 1 : -1)).bp * (Math.exp(-t / 0.02) + 0.5 * Math.exp(-t / (o.d * 0.25))); } return norm(y, 0.5); },
    b808(sr, o) { const y = buf(sr, o.d); let p = 0; for (let i = 0; i < y.length; i++) { const t = i / sr; p += o.f * (1 + 2.4 * Math.exp(-t / 0.018)) / sr; y[i] = sat(Math.sin(TAU * p) * Math.exp(-t / (o.d * 0.4)), 2.4); } return norm(y, 0.9); },
  };
  const kit = (name, o) => ({ name, pads: [["Kick", "kick", { f0: 150, f: 48, p: 0.035, d: 0.5, c: 0.35, ...o.kick }], ["Snare", "snare", { f: 185, n: 1900, d: 0.24, b: 0.7, ...o.snare }], ["Clap", "clap", { n: 1150, d: 0.26, ...o.clap }], ["Rim", "rim", { f: 1700, ...o.rim }],
    ["Closed hat", "hat", { n: 7600, d: 0.07, ...o.hat }], ["Open hat", "hat", { n: 7000, d: 0.5, ...o.open }], ["Low tom", "tom", { f: 88, d: 0.5, ...o.lt }], ["High tom", "tom", { f: 150, d: 0.38, ...o.ht }],
    ["Crash", "cym", { d: 2, ...o.crash }], ["Shaker", "shaker", { f: 6500, d: 0.11, ...o.shk }], ["Perc", "bell", { f: 560, d: 0.3, ...o.perc }], ["808", "b808", { f: 55, d: 1.1, ...o.b808 }]] });
  const KITS = {
    trap: kit("Trap", { kick: { f0: 190, f: 46, d: 0.42, c: 0.55 }, snare: { f: 200, n: 2600, d: 0.2 }, hat: { n: 8800, d: 0.05 }, b808: { d: 1.5, f: 49 } }),
    boombap: kit("Boom bap", { kick: { f0: 170, f: 62, d: 0.3, c: 0.5, k: 2.6 }, snare: { f: 210, n: 1500, d: 0.3, b: 0.95 }, hat: { n: 6200, d: 0.08, m: 0.35 }, open: { n: 5800, d: 0.36, m: 0.35 }, clap: { n: 950 } }),
    house: kit("House", { kick: { f0: 210, f: 52, p: 0.045, d: 0.46, c: 0.4, k: 2 }, snare: { f: 170, n: 2300, d: 0.22, b: 0.5 }, clap: { n: 1300, d: 0.32 }, hat: { n: 8200, d: 0.06 }, open: { n: 7600, d: 0.42 } }),
    c808: kit("808", { kick: { f0: 110, f: 46, p: 0.02, d: 0.85, c: 0.15, k: 1.2 }, snare: { f: 175, n: 3200, d: 0.2, b: 0.8 }, hat: { d: 0.06 }, open: { d: 0.6 }, perc: { f: 540 } }),
    lofi: kit("Lo-fi", { kick: { f0: 120, f: 58, d: 0.28, c: 0.12, k: 3 }, snare: { f: 160, n: 1100, d: 0.18, b: 0.9 }, hat: { n: 4800, d: 0.05, m: 0.2, g: 0.4 }, open: { n: 4500, d: 0.28, m: 0.2, g: 0.4 }, clap: { n: 800, d: 0.18 }, shk: { f: 4200 } }),
    live: kit("Live room", { kick: { f0: 105, f: 58, p: 0.02, d: 0.34, c: 0.45, k: 1.8 }, snare: { f: 195, n: 1700, d: 0.36, b: 0.85 }, hat: { n: 6000, d: 0.09, m: 0.75, f: 290 }, open: { n: 5400, d: 0.7, m: 0.75, f: 290 }, lt: { f: 78, d: 0.8 }, ht: { f: 128, d: 0.6 }, crash: { d: 2.8 } }),
    drill: kit("Drill", { kick: { f0: 230, f: 50, d: 0.36, c: 0.7, k: 2.2 }, snare: { f: 240, n: 3000, d: 0.16, b: 0.6 }, rim: { f: 2100 }, hat: { n: 9200, d: 0.04 }, b808: { d: 1.7, f: 46 } }),
  };
  const drum = (sr, k, i) => { const p = (KITS[k] || KITS.trap).pads[i]; return p ? V[p[1]](sr, p[2]) : null; };

  /* ── strings and hammers, a note at a time ─────────────────────── */
  function pluck(sr, m, o) {   // Karplus–Strong, tuned to the fraction of a sample
    const f = midiHz(m), P = sr / f, N = Math.floor(P - 0.5), fr = P - 0.5 - N, a = (1 - fr) / (1 + fr), len = Math.ceil(sr * (o.d || 3)), y = new Float32Array(len), r = rng(m * 31), d = new Float32Array(N); let l = 0;
    for (let i = 0; i < N; i++) { l += (r() - l) * (o.b || 0.5); d[i] = l; } const pk = Math.floor(N * 0.18); for (let i = N - 1; i >= pk; i--) d[i] -= d[i - pk] * 0.7;
    const fb = Math.pow(0.001, P / sr / ((o.s || 3) * Math.pow(2, (52 - m) / 26))); let x1 = 0, y1 = 0, prev = 0, j = 0;
    for (let i = 0; i < len; i++) { const v = d[j], s = (v + prev) * 0.5 * fb; prev = v; const u = a * s + x1 - a * y1; x1 = s; y1 = u; d[j] = u; y[i] = v; if (++j >= N) j = 0; } return norm(y, 0.6);
  }
  function piano(sr, m, o) {   // stretched partials that die at their own speed, three strings slightly apart, and the hammer
    const f = midiHz(m), B = 0.00012 * Math.pow(2, (m - 48) / 14), len = Math.ceil(sr * Math.max(1.2, 5.5 - (m - 36) / 14)), y = new Float32Array(len), H = Math.min(26, Math.floor(sr * 0.42 / f)), r = rng(m * 17), bright = o.b || 1;
    for (let h = 1; h <= H; h++) { const fh = f * h * Math.sqrt(1 + B * h * h); if (fh > sr * 0.44) break; const amp = Math.pow(h, -1.05) * Math.exp(-h / (9 * bright) * Math.pow(2, (m - 60) / 24)) * Math.abs(Math.sin(Math.PI * h * 0.121)) * 2.2, tau = (2.4 / (1 + 0.16 * h * h * 0.35)) * Math.pow(2, (55 - m) / 18);
      for (const dt of (m < 40 ? [0] : [-0.0004, 0.00035])) { const w = TAU * fh * (1 + dt) / sr, c = 2 * Math.cos(w), ph = r() * 3; let a = Math.sin(ph - w), b = Math.sin(ph - 2 * w); const k = Math.exp(-1 / (tau * sr)), k2 = Math.exp(-1 / (tau * 0.22 * sr)); let e = amp * 0.55, e2 = amp * 0.45; for (let i = 0; i < len; i++) { const s = c * a - b; b = a; a = s; y[i] += s * (e + e2); e *= k; e2 *= k2; } } }
    const lp = new SVF(sr, 1800, 0.7); for (let i = 0; i < Math.min(len, sr * 0.03); i++) y[i] = y[i] * Math.min(1, i / (sr * 0.0015)) + lp.run(r()).lp * 0.35 * Math.exp(-i / (sr * 0.004)); return norm(y, 0.7);
  }

  /* ── instruments ─────────────────────────────────────────────────
     osc: [wave, cents, level, octave] · fm: [ratio, depth, decay] · f: filter [Hz, Q, envelope octaves, decay, key-follow]
     a: attack, decay, sustain, release · v: vibrato cents · mono+glide for basses */
  const INST = {
    piano: { n: "Piano", g: "Keys", make: (s, m) => piano(s, m, { b: 1 }), rel: 0.25 }, soft: { n: "Soft piano", g: "Keys", make: (s, m) => piano(s, m, { b: 0.38 }), rel: 0.4 },
    ep: { n: "Electric piano", g: "Keys", osc: [["sine", 0, 0.75, 0]], fm: [1, 1.1, 0.7, 14, 0.35], a: [0.002, 1.8, 0.12, 0.25] }, organ: { n: "Organ", g: "Keys", osc: [["sine", 0, 0.4, 0], ["sine", 2, 0.3, 1], ["sine", 1902, 0.2, 0], ["sine", 0, 0.12, 2]], a: [0.006, 0.1, 1, 0.06], v: 6 },
    bells: { n: "Bells", g: "Keys", osc: [["sine", 0, 0.6, 1]], fm: [3.51, 2.4, 0.9, 0, 0], a: [0.002, 2.2, 0, 0.9] },
    b808: { n: "808", g: "Bass", osc: [["sine", 0, 1, 0]], drop: 0.05, k: 2.2, a: [0.003, 2.4, 0.25, 0.09], mono: 1, glide: 0.07, oct: -1 }, sub: { n: "Sub", g: "Bass", osc: [["sine", 0, 0.95, 0]], a: [0.006, 0.2, 0.9, 0.08], mono: 1, glide: 0.04, oct: -1 },
    synbass: { n: "Synth bass", g: "Bass", osc: [["sawtooth", 0, 0.45, 0], ["square", -7, 0.3, 0], ["sine", 0, 0.4, 0]], f: [260, 5, 2.6, 0.2, 0.4], a: [0.003, 0.4, 0.55, 0.09], mono: 1, glide: 0.03, oct: -1 }, reese: { n: "Reese", g: "Bass", osc: [["sawtooth", -14, 0.4, 0], ["sawtooth", 14, 0.4, 0], ["sine", 0, 0.3, 0]], f: [700, 1.5, 0.3, 0.5, 0.3], a: [0.01, 0.4, 0.85, 0.12], mono: 1, glide: 0.06, oct: -1 },
    ebass: { n: "Finger bass", g: "Bass", make: (s, m) => pluck(s, m, { b: 0.2, s: 4, d: 3 }), rel: 0.08, oct: -1 },
    nylon: { n: "Nylon guitar", g: "Strings", make: (s, m) => pluck(s, m, { b: 0.32, s: 2.6 }), rel: 0.2 }, steel: { n: "Steel guitar", g: "Strings", make: (s, m) => pluck(s, m, { b: 0.75, s: 4 }), rel: 0.25 }, harp: { n: "Pluck", g: "Strings", make: (s, m) => pluck(s, m, { b: 0.5, s: 1.1, d: 1.6 }), rel: 0.3 },
    strings: { n: "Strings", g: "Strings", osc: [["sawtooth", -9, 0.22, 0], ["sawtooth", 8, 0.22, 0], ["sawtooth", 3, 0.14, 1]], f: [2300, 0.6, 0.3, 0.6, 0.4], a: [0.22, 0.4, 0.85, 0.45], v: 5 },
    warm: { n: "Warm pad", g: "Pads", osc: [["sawtooth", -7, 0.2, 0], ["sawtooth", 7, 0.2, 0], ["triangle", 0, 0.25, -1]], f: [750, 0.8, 0.8, 1.6, 0.4], a: [0.5, 1, 0.8, 1.1] }, glass: { n: "Glass pad", g: "Pads", osc: [["triangle", -5, 0.3, 0], ["sine", 6, 0.25, 1], ["sine", 1902, 0.08, 1]], a: [0.35, 1, 0.75, 1.4], v: 4 }, choir: { n: "Choir", g: "Pads", osc: [["sawtooth", -6, 0.3, 0], ["sawtooth", 6, 0.3, 0]], form: [620, 1080, 2600], a: [0.18, 0.4, 0.9, 0.5], v: 10 },
    lead: { n: "Lead", g: "Synths", osc: [["sawtooth", -6, 0.32, 0], ["sawtooth", 6, 0.32, 0]], f: [2600, 1.5, 1, 0.3, 0.5], a: [0.005, 0.3, 0.7, 0.15] }, square: { n: "Square lead", g: "Synths", osc: [["square", 0, 0.3, 0]], f: [3200, 0.8, 0.4, 0.2, 0.5], a: [0.004, 0.2, 0.75, 0.1], v: 7 }, stack: { n: "Super saw", g: "Synths", osc: [["sawtooth", -18, 0.17, 0], ["sawtooth", -9, 0.17, 0], ["sawtooth", 0, 0.2, 0], ["sawtooth", 10, 0.17, 0], ["sawtooth", 19, 0.17, 0]], f: [5200, 0.7, 0.8, 0.5, 0.5], a: [0.006, 0.5, 0.7, 0.3] },
    flute: { n: "Flute", g: "Synths", osc: [["sine", 0, 0.55, 0], ["triangle", 0, 0.14, 1]], breath: 0.035, a: [0.06, 0.2, 0.85, 0.12], v: 14 }, chip: { n: "8-bit", g: "Synths", osc: [["square", 0, 0.26, 0]], a: [0.001, 0.12, 0.5, 0.04] },
  };

  /* Plays one note. Returns { stop(at), end } so a held key can be let go; `len` null = until let go. */
  const curves = {}; const curve = (k) => curves[k] || (curves[k] = Float32Array.from({ length: 1025 }, (_, i) => sat(i / 512 - 1, k)));
  let nb = null; const noise = (ctx) => { if (!nb || nb.sampleRate !== ctx.sampleRate) { nb = new AudioBuffer({ length: ctx.sampleRate * 2, numberOfChannels: 1, sampleRate: ctx.sampleRate }); const d = nb.getChannelData(0), r = rng(9); for (let i = 0; i < d.length; i++) d[i] = r(); } return nb; };
  const zones = {};
  function note(ctx, dest, id, midi, vel, at, len, last) {
    const I = INST[id] || INST.piano; midi += 12 * (I.oct || 0); const g = ctx.createGain(), vol = 0.25 + 0.75 * vel * vel, srcs = []; g.connect(dest);
    if (I.make) { const z = Math.round(midi / 3) * 3, key = id + z + "@" + ctx.sampleRate; if (!zones[key]) { const y = I.make(ctx.sampleRate, z), b = new AudioBuffer({ length: y.length, numberOfChannels: 1, sampleRate: ctx.sampleRate }); b.copyToChannel(y, 0); zones[key] = b; }
      const s = ctx.createBufferSource(); s.buffer = zones[key]; s.playbackRate.value = Math.pow(2, (midi - z) / 12); g.gain.setValueAtTime(vol * vel, at); s.connect(g); s.start(at); let end = at + zones[key].duration / s.playbackRate.value;
      const h = { srcs: [s], g, stop(t) { t = Math.max(t, at + 0.01); g.gain.setValueAtTime(vol * vel, t); g.gain.setTargetAtTime(0, t, I.rel / 3); s.stop(t + I.rel * 1.6); h.end = t + I.rel * 1.6; }, end }; if (len != null) h.stop(at + len); return h; }
    const [A, Dc, Su, Re] = I.a, f0 = midiHz(midi);
    // a bass note that starts while the last one rings bends into it
    if (I.mono && last && last.osc && last.off > at + 0.001) { last.osc.forEach(([o, k]) => { o.frequency.cancelScheduledValues(at); o.frequency.setValueAtTime(last.f * k, at); o.frequency.exponentialRampToValueAtTime(f0 * k, at + I.glide); }); last.hold(at, len); last.f = f0; g.disconnect(); return last; }
    let head = g; if (I.k) { const w = ctx.createWaveShaper(); w.curve = curve(I.k); head = w; w.connect(g); }
    const amp = ctx.createGain(); amp.gain.value = 0;
    if (I.f) { const [hz, q, oc, dc, kf] = I.f, fl = ctx.createBiquadFilter(), c = Math.min(16000, hz * Math.pow(2, (midi - 60) / 12 * kf)); fl.type = "lowpass"; fl.Q.value = q; fl.frequency.setValueAtTime(Math.min(18000, c * Math.pow(2, oc * (0.4 + 0.6 * vel))), at); fl.frequency.setTargetAtTime(c, at, dc / 2.5); amp.connect(fl); fl.connect(head); }
    else if (I.form) I.form.forEach((hz, i) => { const b = ctx.createBiquadFilter(), bg = ctx.createGain(); b.type = "bandpass"; b.frequency.value = hz; b.Q.value = 6; bg.gain.value = [1.6, 1, 0.35][i]; amp.connect(b); b.connect(bg); bg.connect(head); });
    else amp.connect(head);
    const oscs = []; let vib = null; if (I.v) { vib = ctx.createGain(); vib.gain.setValueAtTime(0, at); vib.gain.linearRampToValueAtTime(I.v, at + 0.5); const l = ctx.createOscillator(); l.frequency.value = 5.2; l.connect(vib); l.start(at); srcs.push(l); }
    I.osc.forEach(([w, ct, lv, oc]) => { const o = ctx.createOscillator(), og = ctx.createGain(), k = Math.pow(2, oc); o.type = w; og.gain.value = lv; o.detune.value = ct; o.frequency.setValueAtTime(I.drop ? f0 * k * 2.8 : f0 * k, at); if (I.drop) o.frequency.exponentialRampToValueAtTime(f0 * k, at + I.drop); if (vib) vib.connect(o.detune);
      if (I.fm) { const [ra, dp, dc, r2, d2] = I.fm; [[ra, dp, dc], [r2, d2, 0.08]].forEach(([r, d, t]) => { if (!r) return; const m = ctx.createOscillator(), mg = ctx.createGain(); m.frequency.value = f0 * k * r; mg.gain.setValueAtTime(f0 * k * r * d * vel, at); mg.gain.setTargetAtTime(0, at, t); m.connect(mg); mg.connect(o.frequency); m.start(at); srcs.push(m); }); }
      o.connect(og); og.connect(amp); o.start(at); srcs.push(o); oscs.push([o, k]); });
    if (I.breath) { const n = ctx.createBufferSource(), b = ctx.createBiquadFilter(), ng = ctx.createGain(); n.buffer = noise(ctx); n.loop = true; b.type = "bandpass"; b.frequency.value = f0 * 2; ng.gain.value = I.breath * 4; n.connect(b); b.connect(ng); ng.connect(amp); n.start(at); srcs.push(n); }
    const level = (t) => { const x = t - at; return vol * (x < A ? x / A : Su + (1 - Su) * Math.exp(-(x - A) / (Dc / 3))); };
    amp.gain.setValueAtTime(0, at); amp.gain.linearRampToValueAtTime(vol, at + A); amp.gain.setTargetAtTime(vol * Su, at + A, Dc / 3);
    const h = { srcs, g, osc: oscs, f: f0, off: Infinity, end: Infinity,
      stop(t) { t = Math.max(t, at + 0.008); const v = level(t); amp.gain.cancelScheduledValues(t); if (t < at + A) { amp.gain.cancelScheduledValues(at); amp.gain.setValueAtTime(0, at); amp.gain.linearRampToValueAtTime(v, t); } else amp.gain.setValueAtTime(v, t); amp.gain.setTargetAtTime(0, t, Re / 3.5); h.off = t; h.end = t + Re * 1.7; srcs.forEach((s) => { try { s.stop(h.end); } catch (e) {} }); },
      hold(t, l) { amp.gain.cancelScheduledValues(t); amp.gain.setValueAtTime(level(t), t); amp.gain.setTargetAtTime(vol * Math.max(0.5, Su), t, 0.4); h.off = h.end = Infinity; if (l != null) h.stop(t + l); } };
    if (len != null) h.stop(at + len); return h;
  }
  root.LabsSounds = { KITS, INST, drum, note, midiHz, rng };
})(typeof globalThis !== "undefined" ? globalThis : self);
