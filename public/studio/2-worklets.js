/* STUDIO · THE AUDIO THREAD v1.0 — 2026-12-23
   Loaded into the audio thread after 1-dsp.js, for playing and for exporting alike:
   the export runs the same code, so it sounds like what you heard.
   - labs-dyn   a track's gate, de-esser and compressor
   - labs-lim   the master limiter
   - labs-rec   hands over the microphone's samples with the exact time of the first one */
const D = globalThis.LabsDSP;
registerProcessor("labs-dyn", class extends AudioWorkletProcessor {
  constructor(o) { super(); this.d = new D.Dyn(sampleRate, (o.processorOptions || {}).p || {}); this.k = 0; this.mx = 0; this.live = true;
    this.port.onmessage = (e) => { if (e.data === "end") this.live = false; else this.d.set(e.data); }; }
  process(inp, out) { const i = inp[0], o = out[0]; if (!i.length) { for (const c of o) c.fill(0); return this.live; }
    for (let c = 0; c < o.length; c++) o[c].set(i[c] || i[0]); this.mx = Math.max(this.mx, this.d.run(o, o[0].length));
    if (++this.k % 16 === 0) { this.port.postMessage(this.mx); this.mx = 0; } return this.live; }
});
registerProcessor("labs-lim", class extends AudioWorkletProcessor {
  constructor(o) { super(); this.l = new D.Limiter(sampleRate, (o.processorOptions || {}).p || {}); this.k = 0; this.mx = 0; this.z = new Float32Array(128); this.live = true;
    this.port.onmessage = (e) => { if (e.data === "end") this.live = false; else if (e.data.gain != null) this.l.gain = D.db2g(e.data.gain); }; }
  process(inp, out) { const i = inp[0], o = out[0]; this.mx = Math.max(this.mx, this.l.run(i.length ? i : [this.z, this.z], o, o[0].length));
    if (++this.k % 16 === 0) { this.port.postMessage(this.mx); this.mx = 0; } return this.live; }
});
registerProcessor("labs-rec", class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; this.f = 0; this.on = true; this.port.onmessage = () => { this.send(); this.port.postMessage({ end: true }); this.on = false; }; }
  send() { if (this.n) { const a = this.b.slice(0, this.n); this.port.postMessage({ f: this.f, a }, [a.buffer]); this.n = 0; } }
  process(inp) { if (!this.on) return false; const i = inp[0], m = i.length ? i[0].length : 128; if (!this.n) this.f = currentFrame;
    if (i.length > 1) for (let k = 0; k < m; k++) this.b[this.n + k] = (i[0][k] + i[1][k]) / 2; else if (i.length) this.b.set(i[0], this.n); else this.b.fill(0, this.n, this.n + m);
    this.n += m; if (this.n >= 2048) this.send(); return true; }
});
