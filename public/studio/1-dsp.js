/* STUDIO · DSP v1.0 — 2026-12-23
   The signal work, as plain maths: no DOM and no Web Audio, so the same file
   runs in the page, in the worker (6-worker.js), inside the audio thread
   (2-worklets.js) and in Node, where test/studio-dsp.test.mjs measures it.
   What's here:
   - Dyn       gate · de-esser · compressor for one track
   - Limiter   look-ahead, true-peak limiter for the master
   - loudness  LUFS (ITU-R BS.1770-4, gated) and true peak
   - tune      pitch correction: YIN finds the note, PSOLA moves it (the voice keeps its character)
   - stretch   WSOLA time-stretch; shift = stretch + resample
   - tempo     finds the BPM of a loop
   - flac/wav/zip  writers. Takes are kept as 24-bit FLAC: lossless, about half a WAV. */
(function (root) {
  "use strict";
  const db2g = (d) => Math.pow(10, d / 20), g2db = (g) => 20 * Math.log10(Math.max(1e-9, g));
  const SCALES = {
    "Minor": [0, 2, 3, 5, 7, 8, 10], "Major": [0, 2, 4, 5, 7, 9, 11], "Dorian": [0, 2, 3, 5, 7, 9, 10],
    "Phrygian": [0, 1, 3, 5, 7, 8, 10], "Harmonic Minor": [0, 2, 3, 5, 7, 8, 11],
    "Minor Pent": [0, 3, 5, 7, 10], "Major Pent": [0, 2, 4, 7, 9], "Chromatic": [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  };

  /* ── one track's dynamics ─────────────────────────────────────── */
  class Dyn {
    constructor(sr, p) { this.sr = sr; this.gr = 0; this.genv = 0; this.gg = 0; this.hold = 0; this.cenv = 0; this.denv = 0;
      this.lp = [[0, 0], [0, 0]]; this.set(p || {}); }
    set(p) {
      this.p = p; const sr = this.sr, c = (t) => Math.exp(-1 / (sr * Math.max(0.0001, t)));
      const g = p.gate, k = p.comp, d = p.dees;
      if (g) { this.gOpen = db2g(g.th); this.gClose = db2g(g.th - 6); this.gA = c(0.002); this.gR = c(0.09); this.gHold = Math.floor(sr * 0.06); this.gE = c(0.008); }
      if (k) { this.kA = c(k.at); this.kR = c(k.re); this.mk = db2g(k.mk || 0); }
      if (d) { this.dA = c(0.001); this.dR = c(0.05); this.dTh = -22 - d.amt * 22; this.dF = 1 - Math.exp(-2 * Math.PI * 5200 / sr); }
    }
    /* chans: arrays of samples, changed in place. Both sides move together, so the picture never leans. */
    run(chans, n) {
      const { gate, comp, dees } = this.p, L = chans[0], R = chans[1] || null; let maxGr = 0;
      for (let i = 0; i < n; i++) {
        let l = L[i], r = R ? R[i] : l;
        if (gate) {
          const a = Math.max(Math.abs(l), Math.abs(r));
          this.genv = a > this.genv ? a : a + (this.genv - a) * this.gE;
          if (this.genv > this.gOpen) this.hold = this.gHold; else if (this.genv < this.gClose && this.hold > 0) this.hold--;
          const want = this.hold > 0 ? 1 : 0.012;
          this.gg = want + (this.gg - want) * (want > this.gg ? this.gA : this.gR);
          l *= this.gg; r *= this.gg;
        }
        if (dees) {   // split at 5.2k; only the top comes down, and only while it's too loud
          const s = this.lp, f = this.dF;
          s[0][0] += (l - s[0][0]) * f; s[0][1] += (s[0][0] - s[0][1]) * f; s[1][0] += (r - s[1][0]) * f; s[1][1] += (s[1][0] - s[1][1]) * f;
          const hl = l - s[0][1], hr = r - s[1][1], a = Math.max(Math.abs(hl), Math.abs(hr));
          this.denv = a + (this.denv - a) * (a > this.denv ? this.dA : this.dR);
          const over = g2db(this.denv) - this.dTh, g = over > 0 ? db2g(-Math.min(18, over * 0.75)) : 1;
          l = s[0][1] + hl * g; r = s[1][1] + hr * g;
        }
        if (comp) {
          const x = g2db(Math.max(Math.abs(l), Math.abs(r))), o = x - comp.th, s = 1 - 1 / comp.ra;
          const w = o <= -3 ? 0 : o >= 3 ? o * s : (o + 3) * (o + 3) / 12 * s;   // 6 dB soft knee
          this.cenv = w + (this.cenv - w) * (w > this.cenv ? this.kA : this.kR);
          const g = db2g(-this.cenv) * this.mk; l *= g; r *= g;
          if (this.cenv > maxGr) maxGr = this.cenv;
        }
        L[i] = l; if (R) R[i] = r;
      }
      this.gr = maxGr; return maxGr;
    }
  }

  /* ── true peak: 4× oversampling, a 12-tap Kaiser sinc for each of the 3 in-between points ── */
  const TP = (() => {
    const N = 12, I0 = (x) => { let s = 1, t = 1; for (let k = 1; k < 20; k++) { t *= (x / 2 / k) ** 2; s += t; } return s; }, out = [];
    for (let ph = 1; ph < 4; ph++) { const f = ph / 4, c = new Float64Array(N); let sum = 0;
      for (let k = 0; k < N; k++) { const t = k - (N / 2 - 1) - f, w = Math.abs(t) < N / 2 ? I0(5 * Math.sqrt(1 - (t / (N / 2)) ** 2)) / I0(5) : 0;
        c[k] = (t === 0 ? 1 : Math.sin(Math.PI * t) / (Math.PI * t)) * w; sum += c[k]; }
      for (let k = 0; k < N; k++) c[k] /= sum; out.push(c); }
    return out; })();
  class Peak4 { constructor() { this.b = new Float64Array(24); this.i = 0; }
    push(x) { const b = this.b, i = this.i; b[i] = b[i + 12] = x; this.i = (i + 1) % 12; const s = this.i; let m = Math.abs(x);
      for (let p = 0; p < 3; p++) { const c = TP[p]; let v = 0; for (let k = 0; k < 12; k++) v += c[k] * b[s + k]; v = Math.abs(v); if (v > m) m = v; } return m; } }

  /* ── the master limiter ─────────────────────────────────────────
     Looks 5 ms ahead: the gain is already down when the peak arrives, so nothing passes the ceiling and
     nothing is clipped to get there. The window minimum is smoothed by a box of the same length. */
  class Limiter {
    constructor(sr, o) { o = o || {}; this.sr = sr; this.n = Math.max(16, Math.round(sr * 0.005)); this.pre = 6; const n = this.n, D = n + this.pre + 1;
      this.D = D; this.dl = [new Float32Array(D), new Float32Array(D)]; this.di = 0; this.pk = [new Peak4(), new Peak4()];
      this.box = new Float64Array(n).fill(1); this.bi = 0; this.bs = n; this.env = 1; this.qv = new Float64Array(n + 2); this.qt = new Float64Array(n + 2); this.qh = 0; this.ql = 0; this.t = 0;
      this.gain = db2g(o.gain || 0); this.ceil = db2g(o.ceil == null ? -1 : o.ceil) * 0.995; this.rel = 1 - Math.exp(-1 / (sr * 0.08)); this.gr = 0; }
    get latency() { return this.n + this.pre; }
    run(inp, out, len) {
      const L = inp[0], R = inp[1] || L, oL = out[0], oR = out[1], n = this.n, cap = n + 2; let mg = 1;
      for (let i = 0; i < len; i++) {
        const l = L[i] * this.gain, r = R[i] * this.gain, p = Math.max(this.pk[0].push(l), this.pk[1].push(r)), want = p > this.ceil ? this.ceil / p : 1;
        // sliding minimum over n samples (a monotonic queue)
        while (this.ql && this.qv[(this.qh + this.ql - 1) % cap] >= want) this.ql--;
        const at = (this.qh + this.ql) % cap; this.qv[at] = want; this.qt[at] = this.t; this.ql++;
        while (this.qt[this.qh] <= this.t - n - 1) { this.qh = (this.qh + 1) % cap; this.ql--; }
        const m = this.qv[this.qh]; this.t++;
        this.env = m < this.env ? m : this.env + (m - this.env) * this.rel;
        this.bs += this.env - this.box[this.bi]; this.box[this.bi] = this.env; this.bi = (this.bi + 1) % n;
        const g = Math.min(1, this.bs / n);
        const d = this.di; this.dl[0][d] = l; this.dl[1][d] = r; const e = this.di = (d + 1) % this.D;
        oL[i] = this.dl[0][e] * g; if (oR) oR[i] = this.dl[1][e] * g;
        if (g < mg) mg = g;
      }
      this.gr = -g2db(mg); return this.gr;
    }
  }
  function limit(chans, sr, gainDb, ceil) {
    const lim = new Limiter(sr, { gain: gainDb, ceil }), n = chans[0].length, lat = lim.latency, oL = new Float32Array(n), oR = new Float32Array(n), B = 8192;
    const tl = new Float32Array(B), tr = new Float32Array(B), zl = new Float32Array(B), S = [chans[0], chans[1] || chans[0]];
    for (let p = 0; p < n + lat; p += B) { const m = Math.min(B, n + lat - p), a = [0, 1].map((c) => { if (p + m <= n) return S[c].subarray(p, p + m); const z = c ? new Float32Array(B) : (zl.fill(0), zl); if (p < n) z.set(S[c].subarray(p, n)); return z; });
      lim.run(a, [tl, tr], m);
      for (let i = 0; i < m; i++) { const o = p + i - lat; if (o >= 0) { oL[o] = tl[i]; oR[o] = tr[i]; } } }
    return [oL, oR];
  }

  /* ── loudness (ITU-R BS.1770-4) ───────────────────────────────── */
  function kWeight(sr) {
    const mk = (b0, b1, b2, a0, a1, a2) => [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
    let f = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196, K = Math.tan(Math.PI * f / sr), Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
    const s = mk(Vh + Vb * K / Q + K * K, 2 * (K * K - Vh), Vh - Vb * K / Q + K * K, 1 + K / Q + K * K, 2 * (K * K - 1), 1 - K / Q + K * K);
    f = 38.13547087602444; Q = 0.5003270373238773; K = Math.tan(Math.PI * f / sr); const a0 = 1 + K / Q + K * K;
    return [s, [1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]];
  }
  class Biq { constructor(c) { this.c = c; this.a = 0; this.b = 0; } run(x) { const c = this.c, y = c[0] * x + this.a; this.a = c[1] * x - c[3] * y + this.b; this.b = c[2] * x - c[4] * y; return y; } }
  function lufs(chans, sr) {
    const hop = Math.round(sr * 0.1), n = chans[0].length, pw = new Float64Array(Math.floor(n / hop));
    for (let c = 0; c < 2; c++) { const x = chans[c] || chans[0], [A, B] = kWeight(sr).map((k) => new Biq(k)); let s = 0, j = 0;
      for (let i = 0; i < n; i++) { const y = B.run(A.run(x[i])); s += y * y; if ((i + 1) % hop === 0) { pw[j++] += s / hop; s = 0; } } }
    const bl = []; for (let i = 0; i + 4 <= pw.length; i++) bl.push((pw[i] + pw[i + 1] + pw[i + 2] + pw[i + 3]) / 4);
    const L = (p) => -0.691 + 10 * Math.log10(Math.max(1e-12, p)), avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
    let g = bl.filter((p) => L(p) > -70); if (!g.length) return -Infinity;
    const rel = L(avg(g)) - 10; g = g.filter((p) => L(p) > rel); return g.length ? L(avg(g)) : -Infinity;
  }
  function truePeak(chans) { let m = 0; for (const c of chans) { const p = new Peak4(); for (let i = 0; i < c.length; i++) { const v = p.push(c[i]); if (v > m) m = v; } } return g2db(m); }
  /* Brings a finished mix to a loudness: the gain into the limiter, found by trying. */
  function master(chans, sr, target, ceil) {
    const l0 = lufs(chans, sr); if (!isFinite(l0)) return { chans: limit(chans, sr, 0, ceil), gain: 0, lufs: l0 };
    let gain = Math.max(-12, Math.min(24, target - l0)), best = null, was = null, slope = 1;
    for (let i = 0; i < 7; i++) { const out = limit(chans, sr, gain, ceil), got = lufs(out, sr); if (was && gain > was[0] + 0.5 && got - was[1] < 0.25 * (gain - was[0])) break;   // squashing for nothing: as loud as it honestly goes
      if (!best || Math.abs(got - target) < Math.abs(best.lufs - target)) best = { chans: out, gain, lufs: got };
      const d = target - got; if (Math.abs(d) < 0.15) break; if (was && Math.abs(gain - was[0]) > 0.05) slope = Math.max(0.2, Math.min(1, (got - was[1]) / (gain - was[0])));   // the harder it's pushed, the less each dB adds
      was = [gain, got]; const ng = Math.max(-12, Math.min(24, gain + d / slope)); if (Math.abs(ng - gain) < 0.02) break; gain = ng; }
    return best;
  }

  /* ── finding the note (YIN) ───────────────────────────────────── */
  function pitchTrack(x, sr, lo, hi) {
    lo = lo || 65; hi = hi || 1000; const dec = Math.max(1, Math.round(sr / 11025)), fs = sr / dec, n = Math.floor(x.length / dec), d = new Float32Array(n);
    // a gentle low-pass, then keep every dec-th sample
    { let a = 0, b = 0, c = 0; const k = 1 - Math.exp(-2 * Math.PI * 1500 / sr); for (let i = 0, j = 0; j < n; i++) { a += (x[i] - a) * k; b += (a - b) * k; c += (b - c) * k; if (i % dec === 0) d[j++] = c; } }
    const tMin = Math.max(2, Math.floor(fs / hi)), tMax = Math.ceil(fs / lo), W = Math.max(tMax, Math.round(fs * 0.025)), hop = Math.round(fs * 0.008), F = Math.max(0, Math.floor((n - W - tMax) / hop)), f0 = new Float32Array(F), df = new Float64Array(tMax + 2);
    for (let f = 0; f < F; f++) { const s = f * hop; let e = 0; for (let i = 0; i < W; i++) e += d[s + i] * d[s + i];
      if (e / W < 1e-7) continue;   // silence
      let run = 0, tau = 0; df[0] = 1;
      for (let t = 1; t <= tMax; t++) { let v = 0; for (let i = 0; i < W; i++) { const q = d[s + i] - d[s + i + t]; v += q * q; } run += v; df[t] = run > 0 ? v * t / run : 1; }
      for (let t = tMin; t < tMax; t++) if (df[t] < 0.15) { while (t + 1 < tMax && df[t + 1] < df[t]) t++; tau = t; break; }
      if (!tau) { let b = tMin; for (let t = tMin; t < tMax; t++) if (df[t] < df[b]) b = t; if (df[b] < 0.3) tau = b; }
      if (!tau) continue;
      const a = df[tau - 1], b = df[tau], c = df[tau + 1], den = a - 2 * b + c; f0[f] = fs / (tau + (den > 1e-12 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * den))) : 0)); }
    // one stray frame is a mistake, not a note
    const g = f0.slice(); for (let i = 1; i < F - 1; i++) { const a = f0[i - 1], b = f0[i], c = f0[i + 1]; if (a && c && Math.abs(Math.log2(a / c)) < 0.1 && (!b || Math.abs(Math.log2(b / a)) > 0.4)) g[i] = (a + c) / 2; else if (b && !a && !c) g[i] = 0; }
    return { f0: g, hop: hop * dec, off: Math.floor((W + 0) * dec / 2) };
  }
  function nearestNote(m, key, scale) { const iv = SCALES[scale] || SCALES.Chromatic, o = Math.floor(m / 12); let best = 0, bd = 99;
    for (let k = o - 1; k <= o + 1; k++) for (const s of iv) { const c = k * 12 + key + s, d = Math.abs(c - m); if (d < bd) { bd = d; best = c; } } return best; }

  /* ── moving the note (TD-PSOLA) ─────────────────────────────────
     o: amt 0–1 how far to the note, speed 0–1 how fast it gets there, key, scale, semis */
  function tune(x, sr, o) {
    const n = x.length, pt = pitchTrack(x, sr), F = pt.f0.length; if (F < 4) return x.slice();
    const amt = o.amt == null ? 1 : o.amt, tc = 0.13 * Math.pow(1 - (o.speed == null ? 0.7 : o.speed), 1.6) + 0.0015, a = Math.exp(-(pt.hop / sr) / tc), ratio = new Float32Array(F); let cor = 0, held = null, voiced = false;
    for (let i = 0; i < F; i++) { const f = pt.f0[i]; if (!f) { voiced = false; held = null; ratio[i] = 1; continue; }
      const m = 69 + 12 * Math.log2(f / 440); let nt = nearestNote(m, o.key || 0, o.scale || "Chromatic");
      if (held != null && nt !== held && Math.abs(m - held) < Math.abs(m - nt) + 0.35) nt = held;   // don't flutter between two notes
      held = nt; const want = (nt - m) * amt; if (!voiced) { cor = want * (o.speed > 0.85 ? 1 : 0.4); voiced = true; } else cor = want + (cor - want) * a; ratio[i] = Math.pow(2, (cor + (o.semis || 0)) / 12); }
    const fr = (t) => Math.max(0, Math.min(F - 1, Math.round((t - pt.off) / pt.hop)));
    // where each cycle of the voice starts
    const mk = [], per = []; const U = Math.round(sr * 0.008); let t = 0, sign = 1;
    { let p = 0, q = 0; for (let i = 0; i < n; i += 3) { if (x[i] > p) p = x[i]; if (-x[i] > q) q = -x[i]; } sign = q > p ? -1 : 1; }
    while (t < n) { const f = pt.f0[fr(t)]; if (!f) { t = Math.round(t); if (t >= n) break; mk.push(t); per.push(0); t += U; continue; }
      const T = sr / f, was = per.length && per[per.length - 1] > 0, c = was ? mk[mk.length - 1] + T : t, w = was ? T * 0.22 : T * 0.6; let b = Math.round(c), bv = -1e9;
      for (let i = Math.max(mk.length ? mk[mk.length - 1] + 1 : 0, Math.floor(c - w)); i <= Math.min(n - 1, c + w); i++) { const v = x[i] * sign - Math.abs(i - c) / w * 0.02; if (v > bv) { bv = v; b = i; } }
      if (mk.length && b <= mk[mk.length - 1]) b = mk[mk.length - 1] + Math.round(T); if (b >= n) break; mk.push(b); per.push(T); t = b + T; }
    const y = new Float32Array(n), ws = new Float32Array(n); let ts = mk[0] || 0, k = 0;
    while (ts < n && mk.length) { while (k + 1 < mk.length && Math.abs(mk[k + 1] - ts) <= Math.abs(mk[k] - ts)) k++;
      const T = per[k], P = T || U, H = Math.round(P), c = mk[k], d = Math.round(ts);
      for (let i = -H; i <= H; i++) { const s = c + i, q = d + i; if (s < 0 || s >= n || q < 0 || q >= n) continue; const w = 0.5 + 0.5 * Math.cos(Math.PI * i / (H + 1)); y[q] += x[s] * w; ws[q] += w; }
      ts += T ? T / ratio[fr(ts)] : U; }
    for (let i = 0; i < n; i++) y[i] = ws[i] > 0.02 ? y[i] / Math.max(0.55, ws[i]) : 0;
    return y;
  }

  /* ── time without pitch (WSOLA) · pitch without time ──────────── */
  function stretch(chans, sr, rate) {   // rate 2 = twice as fast, half as long
    if (Math.abs(rate - 1) < 1e-4) return chans.map((c) => c.slice());
    const n = chans[0].length, W = Math.round(sr * 0.046) & ~1, H = W / 2, S = Math.round(sr * 0.012), m = Math.max(1, Math.round(n / rate)), out = chans.map(() => new Float32Array(m + W)), nm = new Float32Array(m + W);
    const mono = chans.length > 1 ? chans[0].map((v, i) => v + chans[1][i]) : chans[0], win = new Float32Array(W); for (let i = 0; i < W; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / W);
    let prev = -1;
    for (let o = 0; o < m; o += H) { let p = Math.round(o * rate);
      if (prev >= 0) { const nat = prev + H; let best = p, bs = -1e18;   // the spot that carries on best from what was just written
        const score = (q, st) => { let a = 0, b = 1e-9; for (let i = 0; i < H; i += st) { const u = mono[nat + i] || 0, v = mono[q + i] || 0; a += u * v; b += v * v; } return a / Math.sqrt(b); };
        for (let q = Math.max(0, p - S); q <= p + S; q += 6) { const s = score(q, 6); if (s > bs) { bs = s; best = q; } }
        const c = best; bs = -1e18; for (let q = Math.max(0, c - 6); q <= c + 6; q++) { const s = score(q, 3); if (s > bs) { bs = s; best = q; } } p = best; }
      for (let i = 0; i < W; i++) { const w = win[i]; nm[o + i] += w; for (let c = 0; c < chans.length; c++) out[c][o + i] += (chans[c][p + i] || 0) * w; } prev = p; }
    return out.map((c) => { for (let i = 0; i < m; i++) c[i] /= Math.max(0.05, nm[i]); return c.slice(0, m); });
  }
  function resample(x, step) {   // reads x every `step` samples (cubic)
    const m = Math.floor(x.length / step), y = new Float32Array(m), at = (i) => x[i < 0 ? 0 : i >= x.length ? x.length - 1 : i];
    if (step > 1) { const k = 1 - Math.exp(-2 * Math.PI * 0.42 / step); let a = 0, b = 0; const z = new Float32Array(x.length); for (let i = 0; i < x.length; i++) { a += (x[i] - a) * k; b += (a - b) * k; z[i] = b; } if (step > 1.3) x = z; }
    for (let i = 0; i < m; i++) { const p = i * step, j = Math.floor(p), f = p - j, a = at(j - 1), b = at(j), c = at(j + 1), d = at(j + 2); y[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); }
    return y;
  }
  function warp(chans, sr, rate, semis) { const k = Math.pow(2, (semis || 0) / 12); let c = Math.abs(rate / k - 1) > 1e-4 ? stretch(chans, sr, rate / k) : chans; if (Math.abs(k - 1) > 1e-4) c = c.map((x) => resample(x, k)); return c === chans ? chans.map((x) => x.slice()) : c; }

  /* ── what tempo is this loop? ─────────────────────────────────── */
  function tempo(x, sr) {
    const hop = Math.round(sr / 200), n = Math.min(Math.floor(x.length / hop), 200 * 60), e = new Float32Array(n), fs = sr / hop; let lo = 0;
    const k = 1 - Math.exp(-2 * Math.PI * 200 / sr);
    for (let i = 0; i < n; i++) { let a = 0, b = 0; for (let j = 0; j < hop; j++) { const v = x[i * hop + j]; lo += (v - lo) * k; a += lo * lo; b += (v - lo) * (v - lo); } e[i] = Math.log10(1e-6 + a / hop) + Math.log10(1e-6 + b / hop); }
    const o = new Float32Array(n); let mean = 0; for (let i = 2; i < n; i++) { o[i] = Math.max(0, e[i] - e[i - 2]); mean += o[i]; } mean /= n || 1; for (let i = 0; i < n; i++) o[i] -= mean;
    const ac = (l) => { const a = Math.floor(l), f = l - a; let s = 0, c = 0; for (let i = 0; i + a + 1 < n; i++) { s += o[i] * (o[i + a] * (1 - f) + o[i + a + 1] * f); c++; } return c > 20 ? s / c : 0; };
    let best = 0, bs = 0; for (let b = 60; b <= 200; b += 0.5) { const l = 60 / b * fs, s = (ac(l) + 0.6 * ac(l * 2) + 0.5 * ac(l * 4) + 0.3 * ac(l / 2)) * Math.exp(-0.5 * (Math.log2(b / 118) / 0.75) ** 2); if (s > bs) { bs = s; best = b; } }
    if (!best) return 0;
    // a loop is almost always a whole number of bars: if its length says so, trust the length
    const dur = x.length / sr; for (const bars of [1, 2, 4, 8, 16, 32]) { const b = bars * 240 / dur; if (Math.abs(b / best - 1) < 0.025) return Math.round(b * 100) / 100; } return best;
  }

  function peaks(chans, per) { const n = Math.ceil(chans[0].length / per), o = new Float32Array(n * 2); for (let i = 0; i < n; i++) { let lo = 0, hi = 0; for (const c of chans) for (let j = i * per, e = Math.min(c.length, j + per); j < e; j++) { const v = c[j]; if (v < lo) lo = v; else if (v > hi) hi = v; } o[i * 2] = lo; o[i * 2 + 1] = hi; } return o; }

  /* ── files ────────────────────────────────────────────────────── */
  function toInt(x, bits, seed) { const q = Math.pow(2, bits - 1), mx = q - 1, o = new Int32Array(x.length); let s = seed || 1; const r = () => { s = Math.imul(s, 1664525) + 1013904223 | 0; return (s >>> 0) / 4294967296; };
    for (let i = 0; i < x.length; i++) { const v = Math.round(x[i] * mx + (bits < 24 ? r() - r() : 0)); o[i] = v > mx ? mx : v < -q ? -q : v; } return o; }   // TPDF dither below 24-bit
  function wav(chans, sr, bits) { bits = bits || 24; const C = chans.length, n = chans[0].length, B = bits / 8, len = n * C * B, u = new Uint8Array(44 + len), v = new DataView(u.buffer), s = (p, t) => { for (let i = 0; i < 4; i++) u[p + i] = t.charCodeAt(i); };
    s(0, "RIFF"); v.setUint32(4, 36 + len, true); s(8, "WAVE"); s(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, C, true); v.setUint32(24, sr, true); v.setUint32(28, sr * C * B, true); v.setUint16(32, C * B, true); v.setUint16(34, bits, true); s(36, "data"); v.setUint32(40, len, true);
    chans.forEach((x, c) => { const q = toInt(x, bits, c + 1); let p = 44 + c * B; for (let i = 0; i < n; i++, p += C * B) { const y = q[i]; u[p] = y; u[p + 1] = y >> 8; if (B === 3) u[p + 2] = y >> 16; } }); return u; }
  const T8 = new Uint8Array(256), T16 = new Uint16Array(256), T32 = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let a = i, b = i << 8, c = i; for (let k = 0; k < 8; k++) { a = a & 128 ? a << 1 ^ 7 : a << 1; b = b & 32768 ? b << 1 ^ 0x8005 : b << 1; c = c & 1 ? c >>> 1 ^ 0xEDB88320 : c >>> 1; } T8[i] = a; T16[i] = b; T32[i] = c >>> 0; }
  class Bits { constructor(n) { this.u = new Uint8Array(n); this.p = 0; this.a = 0; this.n = 0; }
    put(v, k) { while (k > 0) { const t = Math.min(k, 8 - this.n), s = k - t; this.a = this.a << t | (Math.floor(v / Math.pow(2, s)) & ((1 << t) - 1)); this.n += t; k -= t; if (this.n === 8) { if (this.p >= this.u.length) { const g = new Uint8Array(this.u.length * 2); g.set(this.u); this.u = g; } this.u[this.p++] = this.a; this.a = 0; this.n = 0; } } }
    zeros(k) { while (k > 24) { this.put(0, 24); k -= 24; } this.put(0, k); }
    align() { if (this.n) this.put(0, 8 - this.n); } }
  function flac(chans, sr, bits) {
    bits = bits || 24; const C = chans.length, n = chans[0].length, BS = 4096, S = chans.map((c, i) => toInt(c, bits, i + 1)), w = new Bits(Math.max(1024, Math.ceil(n * C * bits / 8 * 0.8)));
    w.put(0x664C6143, 32); w.put(1, 1); w.put(0, 7); w.put(34, 24); w.put(BS, 16); w.put(BS, 16); w.put(0, 24); w.put(0, 24); w.put(sr, 20); w.put(C - 1, 3); w.put(bits - 1, 5); w.put(Math.floor(n / 4294967296), 4); w.put(n % 4294967296, 32); for (let i = 0; i < 4; i++) w.put(0, 32);
    const res = new Int32Array(BS), bst = new Int32Array(BS);
    for (let f = 0, s = 0; s < n; f++, s += BS) { const N = Math.min(BS, n - s), st = w.p;
      w.put(0x3FFE, 14); w.put(0, 2); w.put(7, 4); w.put(0, 4); w.put(C - 1, 4); w.put(bits === 24 ? 6 : 4, 3); w.put(0, 1);
      if (f < 128) w.put(f, 8); else if (f < 2048) { w.put(192 | f >> 6, 8); w.put(128 | f & 63, 8); } else { w.put(224 | f >> 12, 8); w.put(128 | f >> 6 & 63, 8); w.put(128 | f & 63, 8); }
      w.put(N - 1, 16); let c8 = 0; for (let i = st; i < w.p; i++) c8 = T8[c8 ^ w.u[i]]; w.put(c8, 8);
      for (let c = 0; c < C; c++) { const x = S[c].subarray(s, s + N); let same = true; for (let i = 1; i < N && same; i++) same = x[i] === x[0];
        if (same) { w.put(0, 8); w.put(x[0] < 0 ? x[0] + Math.pow(2, bits) : x[0], bits); continue; }
        let bo = 0, bc = Infinity; const top = Math.min(4, N - 1);
        for (let o = 0; o <= top; o++) { let sum = 0; for (let i = o; i < N; i++) { const r = o === 0 ? x[i] : o === 1 ? x[i] - x[i - 1] : o === 2 ? x[i] - 2 * x[i - 1] + x[i - 2] : o === 3 ? x[i] - 3 * x[i - 1] + 3 * x[i - 2] - x[i - 3] : x[i] - 4 * x[i - 1] + 6 * x[i - 2] - 4 * x[i - 3] + x[i - 4]; res[i] = r; sum += r < 0 ? -r : r; } if (sum < bc) { bc = sum; bo = o; bst.set(res); } }
        // rice partitions: the split that costs the fewest bits
        let po = 0, pk = null, cost = Infinity;
        for (let P = 0; P <= 5; P++) { const pn = N >> P; if ((pn << P) !== N || pn <= bo) break; const ks = []; let tot = 0;
          for (let q = 0; q < 1 << P; q++) { let sum = 0; const a = q ? q * pn : bo, b = (q + 1) * pn; for (let i = a; i < b; i++) { const r = bst[i]; sum += r < 0 ? -2 * r - 1 : 2 * r; } const m = sum / (b - a); let k = m > 1 ? Math.floor(Math.log2(m * 0.69314718)) : 0; k = Math.max(0, Math.min(30, k)); ks.push(k); tot += 5 + (b - a) * (k + 1) + sum / Math.pow(2, k); } if (tot < cost) { cost = tot; po = P; pk = ks; } }
        if (cost + bo * bits >= N * bits) { w.put(2, 8); for (let i = 0; i < N; i++) w.put(x[i] < 0 ? x[i] + Math.pow(2, bits) : x[i], bits); continue; }   // noise: store it as it is
        w.put(0, 1); w.put(8 + bo, 6); w.put(0, 1); for (let i = 0; i < bo; i++) w.put(x[i] < 0 ? x[i] + Math.pow(2, bits) : x[i], bits);
        w.put(1, 2); w.put(po, 4); const pn = N >> po;
        for (let q = 0; q < 1 << po; q++) { const k = pk[q], K = Math.pow(2, k); w.put(k, 5); for (let i = q ? q * pn : bo; i < (q + 1) * pn; i++) { const r = bst[i], z = r < 0 ? -2 * r - 1 : 2 * r, hi = Math.floor(z / K); w.zeros(hi); w.put(1, 1); if (k) w.put(z - hi * K, k); } } }
      w.align(); let c16 = 0; for (let i = st; i < w.p; i++) c16 = (c16 << 8 ^ T16[c16 >> 8 ^ w.u[i]]) & 65535; w.put(c16, 16); }
    return w.u.slice(0, w.p);
  }
  function zip(files) {   // [{ name, data }] stored, not squeezed: audio doesn't get smaller
    const te = new TextEncoder(), parts = [], cd = []; let off = 0;
    for (const f of files) { const nm = te.encode(f.name), d = f.data; let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = T32[(c ^ d[i]) & 255] ^ c >>> 8; c = (c ^ 0xFFFFFFFF) >>> 0;
      const h = new DataView(new ArrayBuffer(30)), e = new DataView(new ArrayBuffer(46)); h.setUint32(0, 0x04034b50, true); e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true);
      for (const [v, p] of [[h, 4], [e, 6]]) { v.setUint16(p, 20, true); v.setUint16(p + 2, 0x800, true); v.setUint16(p + 8, 0x21, true); v.setUint32(p + 10, c, true); v.setUint32(p + 14, d.length, true); v.setUint32(p + 18, d.length, true); v.setUint16(p + 22, nm.length, true); }
      e.setUint32(42, off, true); parts.push(new Uint8Array(h.buffer), nm, d); cd.push(new Uint8Array(e.buffer), nm); off += 30 + nm.length + d.length; }
    const cl = cd.reduce((s, x) => s + x.length, 0), z = new DataView(new ArrayBuffer(22)); z.setUint32(0, 0x06054b50, true); z.setUint16(8, files.length, true); z.setUint16(10, files.length, true); z.setUint32(12, cl, true); z.setUint32(16, off, true);
    return [...parts, ...cd, new Uint8Array(z.buffer)];
  }

  root.LabsDSP = { db2g, g2db, SCALES, Dyn, Limiter, limit, lufs, truePeak, master, pitchTrack, nearestNote, tune, stretch, resample, warp, tempo, peaks, wav, flac, zip };
})(typeof globalThis !== "undefined" ? globalThis : self);
