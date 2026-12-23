/* STUDIO · THE WORKER v1.0 — 2026-12-23. The heavy sums (tuning, stretching, FLAC, loudness), off the screen's thread. */
importScripts("1-dsp.js" + self.location.search);
self.onmessage = (e) => { const { id, op, chans, sr, o } = e.data, D = self.LabsDSP;
  try { let r, t = [];
    if (op === "process") { let c = chans; if (o.rev) c = c.map((x) => x.slice().reverse()); if (o.rate !== 1 || o.semis) c = D.warp(c, sr, o.rate || 1, o.semis || 0); if (o.tune) c = c.map((x) => D.tune(x, sr, o.tune)); r = c; t = [...new Set(c.map((x) => x.buffer))]; }
    else if (op === "flac") { r = D.flac(chans, sr, o.bits); t = [r.buffer]; }
    else if (op === "wav") { r = D.wav(chans, sr, o.bits); t = [r.buffer]; }
    else if (op === "tempo") r = D.tempo(chans[0], sr);
    else if (op === "master") { const m = D.master(chans, sr, o.target, o.ceil); r = { chans: m.chans, gain: m.gain, lufs: m.lufs, peak: D.truePeak(m.chans) }; t = m.chans.map((x) => x.buffer); }
    self.postMessage({ id, r }, t);
  } catch (err) { self.postMessage({ id, err: String(err && err.message || err) }); } };
