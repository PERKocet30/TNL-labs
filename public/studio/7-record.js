/* STUDIO · RECORDING v1.0 — 2026-12-23
   The microphone, sample by sample on the audio clock — not the browser's voice-memo recorder, which
   can't say when it started and squeezes what it hears. Every take is lined up with the song by the
   phone's own delay (what it reports, or what the timing check measured).
   And the keeping: a take is on this phone the moment you stop, before anything is sent. If the
   connection drops or the page closes it's still there, and goes up the next time. */
(function (root) {
  "use strict";
  const D = root.LabsDSP;

  /* ── kept on this phone ───────────────────────────────────────── */
  let dbp = null; const mem = { takes: new Map(), songs: new Map() };   // private browsing: this visit only
  function open() { return dbp || (dbp = new Promise((ok) => { try { const r = indexedDB.open("labs-studio", 1); r.onupgradeneeded = () => { r.result.createObjectStore("takes"); r.result.createObjectStore("songs"); }; r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null); } catch (e) { ok(null); } })); }
  async function tx(store, mode, fn) { const d = await open(); if (!d) return fn(null, mem[store]); return new Promise((ok, no) => { let r; const t = d.transaction(store, mode); r = fn(t.objectStore(store)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error || new Error("This phone is out of space")); }); }
  const Store = {
    put: (s, k, v) => tx(s, "readwrite", (o, m) => o ? o.put(v, k) : void m.set(k, v)), get: (s, k) => tx(s, "readonly", (o, m) => o ? o.get(k) : m.get(k)), del: (s, k) => tx(s, "readwrite", (o, m) => o ? o.delete(k) : void m.delete(k)),
    all: (s) => tx(s, "readonly", (o, m) => o ? o.getAll() : [...m.values()]), keys: (s) => tx(s, "readonly", (o, m) => o ? o.getAllKeys() : [...m.keys()]),
  };

  const pref = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem("labs-studio-" + k)); localStorage.setItem("labs-studio-" + k, JSON.stringify(v)); } catch (e) {} return null; };
  const session = (t) => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch (e) {} };

  class Mic {
    constructor(ctx) { this.ctx = ctx; }
    async open(o) { o = o || {}; if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error("This browser can't use the mic. Open tnllabs.com in Safari or Chrome."), { nomic: true }); session("play-and-record");
      /* With headphones the phone's voice-call clean-up is off, so the mic is heard as it is. On the speaker it stays on, or the song would be recorded too. */
      const a = { echoCancellation: !o.phones, noiseSuppression: !o.phones, autoGainControl: false, channelCount: 1 }; if (o.device) a.deviceId = { exact: o.device }; let s;
      try { s = await navigator.mediaDevices.getUserMedia({ audio: a }); } catch (e) { if (o.device) return this.open({ ...o, device: "" }); session("playback"); throw Object.assign(new Error(e.name === "NotAllowedError" ? "The mic is blocked. Allow it for tnllabs.com in your browser's settings." : e.name === "NotFoundError" ? "No mic found." : "Couldn't open the mic."), { nomic: true }); }
      if (this.ctx.state !== "running") await this.ctx.resume(); this.stream = s; const tk = s.getAudioTracks()[0]; this.set = tk && tk.getSettings ? tk.getSettings() : {}; tk && (tk.onended = () => this.onlost && this.onlost()); this.src = this.ctx.createMediaStreamSource(s); this.an = this.ctx.createAnalyser(); this.an.fftSize = 1024; this.src.connect(this.an); return this; }
    /* Total delay between a sound leaving the song and the answer landing in the recording. */
    delay() { const saved = pref("delay"); if (saved != null) return saved / 1000; return (this.ctx.outputLatency || this.ctx.baseLatency || 0.01) + (this.set.latency || this.ctx.baseLatency || 0.01); }
    hear(dest) { if (this.mon) { this.mon.disconnect(); this.mon = null; } if (dest) { this.mon = this.ctx.createGain(); this.src.connect(this.mon); this.mon.connect(dest); } }
    start(onpeak) { const n = this.node = new AudioWorkletNode(this.ctx, "labs-rec", { numberOfOutputs: 1 }), z = this.zero = this.ctx.createGain(); z.gain.value = 0; this.chunks = []; this.f0 = null; this.len = 0; n.port.onmessage = (e) => { if (e.data.end) { this.done && this.done(); return; } if (this.f0 == null) this.f0 = e.data.f; this.chunks.push(e.data.a); this.len += e.data.a.length; onpeak && onpeak(e.data.a); }; this.src.connect(n); n.connect(z); z.connect(this.ctx.destination); }
    async stop() { const n = this.node; if (!n) return null; await new Promise((ok) => { this.done = ok; n.port.postMessage("stop"); setTimeout(ok, 400); }); try { this.src.disconnect(n); } catch (e) {} n.disconnect(); this.zero.disconnect(); this.node = null; const x = new Float32Array(this.len); let p = 0; for (const c of this.chunks) { x.set(c, p); p += c.length; } this.chunks = []; return { x, t0: (this.f0 || 0) / this.ctx.sampleRate }; }
    close() { this.hear(null); if (this.stream) this.stream.getTracks().forEach((t) => { t.onended = null; t.stop(); }); try { this.src && this.src.disconnect(); } catch (e) {} this.stream = this.src = null; session("playback"); }
  }

  /* Timing check: play ticks out loud, listen for them, and the middle gap is this phone's delay. */
  async function checkTiming(ctx, out) { const m = new Mic(ctx); await m.open({ phones: true }); try { m.start(); const n = 6, gap = 0.42, t = ctx.currentTime + 0.5, at = [];
      for (let i = 0; i < n; i++) { const o = ctx.createOscillator(), g = ctx.createGain(), w = t + i * gap; at.push(w); o.type = "square"; o.frequency.value = 1900; g.gain.setValueAtTime(0, w); g.gain.setValueAtTime(0.7, w + 0.0002); g.gain.exponentialRampToValueAtTime(0.0001, w + 0.03); o.connect(g); g.connect(out || ctx.destination); o.start(w); o.stop(w + 0.04); }
      await new Promise((ok) => setTimeout(ok, (0.5 + n * gap + 0.5) * 1000)); const r = await m.stop(); return findDelay(r.x, ctx.sampleRate, at.map((a) => a - r.t0), gap); } finally { m.close(); } }
  function findDelay(x, sr, at, gap) { const got = []; for (const a of at) { const s = Math.max(0, Math.floor(a * sr)), e = Math.min(x.length, s + Math.floor((gap - 0.05) * sr)), b = Math.max(0, s - Math.floor(0.03 * sr)); let nz = 1e-5, pk = 0; const hp = (i) => Math.abs(x[i] - x[i - 2 > 0 ? i - 2 : 0]); for (let i = b; i < s; i++) nz = Math.max(nz, hp(i)); for (let i = s; i < e; i++) pk = Math.max(pk, hp(i)); if (pk < nz * 4) continue; for (let i = s; i < e; i++) if (hp(i) > pk * 0.35) { got.push(i / sr - a); break; } }
    if (got.length < 3) return null; got.sort((a, b) => a - b); const m = got[got.length >> 1]; return got.filter((v) => Math.abs(v - m) < 0.012).length >= 3 ? m : null; }

  root.LabsRec = { Store, Mic, checkTiming, findDelay, pref, session };
})(typeof globalThis !== "undefined" ? globalThis : self);
