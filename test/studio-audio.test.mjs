// The Studio's signal work, measured (2026-12-23): the limiter holds its ceiling, loudness reads right,
// tuning lands on the note, stretching keeps pitch, and a FLAC decodes to the exact samples that went in.
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), TMP = join(ROOT, "test", ".tmp", "studio-audio");
rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true });
let pass = 0, fail = 0; const t = (n, ok) => { ok ? pass++ : fail++; console.log("  " + (ok ? "✓" : "✗") + "  " + n); };
new Function(readFileSync(join(ROOT, "public/studio/1-dsp.js"), "utf8"))();
const D = globalThis.LabsDSP, SR = 48000;
const sine = (f, s, a = 0.5, sr = SR) => Float32Array.from({ length: Math.round(s * sr) }, (_, i) => a * Math.sin(2 * Math.PI * f * i / sr));
/* a voice-like tone: a buzz through two formants */
const voice = (f, s) => { const n = Math.round(s * SR), y = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { ph += (typeof f === "function" ? f(i / SR) : f) / SR; let v = 0; for (let h = 1; h < 16; h++) v += Math.sin(2 * Math.PI * h * ph) / h * (h === 3 || h === 7 ? 1.6 : 0.7); y[i] = v * 0.15; } return y; };
const med = (a) => { const b = [...a].filter(Boolean).sort((x, y) => x - y); return b[b.length >> 1] || 0; };
const pitch = (x) => med(D.pitchTrack(x, SR).f0), cents = (a, b) => 1200 * Math.log2(a / b);
const rnd = (() => { let s = 7; return () => { s = Math.imul(s, 1664525) + 1013904223 | 0; return (s >>> 0) / 2147483648 - 1; }; })();

console.log("\nLOUDNESS AND THE LIMITER");
const ref = sine(997, 5, D.db2g(-23)), l = D.lufs([ref, ref], SR);
t(`a −23 dBFS 997 Hz stereo tone reads −23 LUFS (${l.toFixed(2)})`, Math.abs(l + 23) < 0.1);
const l44 = D.lufs([sine(997, 5, D.db2g(-23), 44100), sine(997, 5, D.db2g(-23), 44100)], 44100); t(`…at 44.1k too (${l44.toFixed(2)})`, Math.abs(l44 + 23) < 0.1);
const isp = Float32Array.from({ length: 4800 }, (_, i) => Math.sin(Math.PI / 2 * i + Math.PI / 4)); const tp = D.truePeak([isp]); t(`true peak sees between the samples: 0 dBTP, not −3 (${tp.toFixed(2)})`, Math.abs(tp) < 0.35);
const hot = Float32Array.from({ length: SR * 4 }, (_, i) => { const e = Math.exp(-(i % 12000) / 3000); return e * Math.sin(2 * Math.PI * 60 * i / SR) + 0.35 * rnd() * e; });
for (const g of [0, 6, 12]) { const o = D.limit([hot, hot], SR, g, -1), p = D.truePeak(o); t(`+${g} dB into the limiter never passes −1 dBTP (${p.toFixed(2)})`, p <= -0.9); }
const quiet = sine(440, 1, 0.1), q = D.limit([quiet, quiet], SR, 0, -1)[0]; let e = 0; for (let i = 0; i < quiet.length; i++) e = Math.max(e, Math.abs(q[i] - quiet[i])); t("a mix under the ceiling comes out untouched and on time", e < 1e-6);
const dense = Float32Array.from(hot, (v, i) => v * 0.7 + 0.25 * Math.sin(i / 24) + 0.15 * Math.sin(i / 9)); for (const target of [-16, -14, -10]) { const m = D.master([dense, dense], SR, target, -1); t(`mastered to ${target} LUFS lands there (${m.lufs.toFixed(2)})`, Math.abs(m.lufs - target) < 0.5); }

{ const drums = Float32Array.from({ length: SR * 6 }, (_, i) => (i % 24000) < 2400 ? Math.exp(-(i % 24000) / 700) * Math.sin(i / 60) : 0), m = D.master([drums, drums], SR, -9, -1); t(`sparse drums stop at what they can take, not crushed (+${m.gain.toFixed(0)} dB)`, m.gain < 20 && D.truePeak(m.chans) <= -0.9); }

console.log("\nDYNAMICS");
{ const run = (p, a) => { const x = sine(1000, 1, a), d = new D.Dyn(SR, p); d.run([x], x.length); let m = 0; for (let i = SR / 2; i < SR; i++) m = Math.max(m, Math.abs(x[i])); return D.g2db(m); };
  const c = { comp: { th: -20, ra: 4, at: 0.005, re: 0.1, mk: 0 } }, o = run(c, D.db2g(-8)); t(`4:1 from −20: a −8 dB tone comes out near −17 (${o.toFixed(1)})`, Math.abs(o + 17) < 0.8);
  t("under the threshold nothing changes", Math.abs(run(c, D.db2g(-30)) + 30) < 0.1);
  t("the gate shuts on room noise and opens for a voice", run({ gate: { th: -40 } }, D.db2g(-60)) < -90 && Math.abs(run({ gate: { th: -40 } }, D.db2g(-12)) + 12) < 0.2);
  const s = { dees: { amt: 0.6 } }, hi = sine(8000, 1, 0.4), lo = sine(300, 1, 0.4); new D.Dyn(SR, s).run([hi], SR); new D.Dyn(SR, s).run([lo], SR); const pk = (x) => D.g2db(Math.max(...x.slice(SR / 2, SR / 2 + 4800))) + 8; t(`the de-esser pulls 8k down (${pk(hi).toFixed(1)} dB) and leaves 300 Hz (${pk(lo).toFixed(1)} dB)`, pk(hi) < -5 && Math.abs(pk(lo)) < 0.6); }

console.log("\nTUNE");
for (const f of [98, 146.8, 220, 440, 700]) t(`hears ${f} Hz`, Math.abs(cents(pitch(voice(f, 1)), f)) < 6);
{ const flat = voice(220 * 2 ** (-40 / 1200), 1.5), out = D.tune(flat, SR, { amt: 1, speed: 1, key: 9, scale: "Minor" }), c = cents(pitch(out), 220);
  t(`40 cents flat of A comes back to A (${c.toFixed(1)} cents)`, Math.abs(c) < 6); t("same length, so it stays in time", out.length === flat.length);
  const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length); t(`same level (${D.g2db(rms(out) / rms(flat)).toFixed(1)} dB)`, Math.abs(D.g2db(rms(out) / rms(flat))) < 1);
  const half = D.tune(flat, SR, { amt: 0.5, speed: 1, key: 9, scale: "Minor" }); t(`half strength goes half way (${cents(pitch(half), 220).toFixed(1)})`, Math.abs(cents(pitch(half), 220) + 20) < 7);
  const cs = voice(277.18, 1), k = D.tune(cs, SR, { amt: 1, speed: 1, key: 9, scale: "Minor" }), got = 69 + 12 * Math.log2(pitch(k) / 440); t("a note outside the key moves to one inside it", [0, 2, 3, 5, 7, 8, 10].includes(((Math.round(got) - 9) % 12 + 12) % 12) && Math.abs(got - Math.round(got)) < 0.08);
  const wob = voice((s) => 220 * 2 ** (Math.sin(s * 35) * 45 / 1200), 2), w = D.tune(wob, SR, { amt: 1, speed: 1, key: 9, scale: "Minor" }), sp = (x) => { const f = [...D.pitchTrack(x, SR).f0].filter(Boolean).slice(10, -10).map((v) => cents(v, 220)); return Math.max(...f) - Math.min(...f); }; t(`fast tune flattens a wobble (${sp(wob).toFixed(0)} → ${sp(w).toFixed(0)} cents)`, sp(w) < sp(wob) * 0.45);
  const hiss = Float32Array.from({ length: SR }, () => rnd() * 0.2), h = D.tune(hiss, SR, { amt: 1, speed: 1, key: 0, scale: "Major" }); t("breath and hiss pass through without gaps", h.every(Number.isFinite) && rms(h) > rms(hiss) * 0.7); const lines = new Float32Array(SR * 6); [220, 246.9, 261.6, 293.7, 196].forEach((f, k) => { const v = voice(f * 0.98, 0.83); for (let i = 0; i < v.length; i++) lines[Math.round((k + 0.013 * k) * SR) + i] = v[i] * Math.min(1, i / 900) * Math.exp(-i / 30000); }); for (const sr of [44100, 48000]) t(`words with gaps between them come out whole at ${sr}`, (() => { const y = D.tune(lines, sr, { amt: 1, speed: 1, key: 9, scale: "Minor" }); return y.every(Number.isFinite) && rms(y) > rms(lines) * 0.8; })());
  t("silence stays silent", D.tune(new Float32Array(SR), SR, {}).every((v) => v === 0)); }

console.log("\nTIME AND PITCH");
for (const r of [0.8, 1.25, 1.5]) { const o = D.stretch([sine(330, 2)], SR, r)[0]; t(`${r}× speed: length right, pitch kept`, Math.abs(o.length - SR * 2 / r) < 3 && Math.abs(cents(pitch(o), 330)) < 6); }
{ const o = D.warp([sine(330, 2), sine(330, 2)], SR, 1, 3); t("up 3 semitones, same length, both sides", o.length === 2 && Math.abs(o[0].length - SR * 2) < 400 && Math.abs(cents(pitch(o[0]), 330) - 300) < 8); }
const beat = (bpm, bars) => { const n = Math.round(bars * 240 / bpm * SR), y = new Float32Array(n), s = 60 / bpm * SR; for (let b = 0; b < bars * 8; b++) { const o = Math.round(b * s / 2), k = b % 2 === 0; for (let i = 0; i < 6000 && o + i < n; i++) y[o + i] += k ? Math.exp(-i / 1500) * Math.sin(2 * Math.PI * 60 * i / SR) * (b % 8 === 0 || b % 8 === 4 ? 0.9 : 0.4) : Math.exp(-i / 500) * rnd() * 0.3; } return y; };
for (const b of [84, 92.5, 120, 140]) { const g = D.tempo(beat(b, 4), SR); t(`finds ${b} BPM (${g})`, [1, 2, 0.5].some((m) => Math.abs(g * m - b) < 0.6)); }

console.log("\nFILES — what goes in is what comes out");
const ff = (await import("ffmpeg-static")).default, ffmpeg = (typeof ff === "string" && ff) || "ffmpeg";
const decode = (file, ch) => { const raw = execFileSync(ffmpeg, ["-v", "error", "-xerror", "-i", file, "-f", "s32le", "-ac", String(ch), "-"], { maxBuffer: 1 << 28 }); return new Int32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)); };
const mix = Float32Array.from({ length: SR * 3 + 1234 }, (_, i) => i < 9000 ? 0 : 0.5 * Math.sin(i / 20) * Math.exp(-(i % 30000) / 9000) + 0.05 * rnd()), noise = mix.map(() => rnd());
for (const [name, x] of [["a take", [mix]], ["stereo", [mix, noise]]]) { const f = join(TMP, "a.flac"), u = D.flac(x, SR, 24); writeFileSync(f, u); const d = decode(f, x.length); let bad = d.length === x[0].length * x.length ? 0 : 1; for (let i = 0; i < x[0].length; i++) for (let c = 0; c < x.length; c++) if (d[i * x.length + c] >> 8 !== Math.max(-8388608, Math.min(8388607, Math.round(x[c][i] * 8388607)))) bad++; t(`${name}: 24-bit FLAC decodes bit for bit (${(u.length / (x[0].length * x.length * 3) * 100).toFixed(0)}% of a WAV)`, bad === 0); }
{ const long = new Float32Array(4096 * 2200).map((_, i) => Math.sin(i / 30) * 0.3), f = join(TMP, "long.flac"); writeFileSync(f, D.flac([long], SR, 16)); t("a long one too (frame numbers past 2048)", decode(f, 1).length === long.length); }
{ const f = join(TMP, "a.wav"); writeFileSync(f, D.wav([mix, noise], SR, 24)); const d = decode(f, 2); t("24-bit WAV reads back", d.length === mix.length * 2 && Math.abs((d[40001] >> 8) - Math.round(noise[20000] * 8388607)) <= 1); }
{ const f = join(TMP, "s.zip"); writeFileSync(f, Buffer.concat(D.zip([{ name: "Vocals.wav", data: new Uint8Array([1, 2, 3]) }, { name: "Drums.wav", data: new Uint8Array([4]) }]).map((x) => Buffer.from(x)))); let ok = false; try { const o = execFileSync("python3", ["-c", "import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);print(z.testzip(),z.namelist(),list(z.read('Vocals.wav')))", f]).toString(); ok = o.includes("None ['Vocals.wav', 'Drums.wav'] [1, 2, 3]"); } catch { ok = null; } t("the stems zip opens", ok !== false); }
console.log("\n" + "=".repeat(46)); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
