/* LABS admin v3.0 — 2026-12-23 (the same look as Analytics: one panel, one switch, plain tables; 9-analytics4-view.js).
   v2.2 — 2026-10-15. Studio stats: what producers do with the beat maker. Reached from Analytics → Make → Studio stats. */
LOADERS.studio = async () => { D.studio = await req("/api/admin/studio"); };
VIEWS.studio = () => `${pageHead("Studio stats", "How producers use the beat maker.", `<button class="btn ghost sm" data-go="analytics">Back to Analytics</button>`)}
  <div class="an" style="margin-top:12px">${studioHTML()}</div>`;
WIRES.studio = () => anWire();
const ST_NAMES = { kick: "Kick", snare: "Snare", hat: "Hat", clap: "Clap", perc: "Perc", bass: "808", synth: "Synth" };
const stName = (v) => esc(ST_NAMES[v] || String(v).replace(/^./, (c) => c.toUpperCase()));
/* how an uploaded sound differs from the built-in one, in words */
function stDiffs(x, m) {
  if (!m) return [];
  const off = (a, b) => Math.round(((a - b) / b) * 100), out = [], fund = x.fund ? Math.round(x.fund) : 0;
  if (fund && m.fund && Math.abs(off(fund, m.fund)) > 15) out.push(`${fund > m.fund ? "Higher" : "Lower"} pitch: ${fund} Hz, built-in ${m.fund} Hz`);
  if (x.decay && m.decay && Math.abs(off(x.decay, m.decay)) > 25) out.push(`${x.decay > m.decay ? "Longer" : "Shorter"}: ${Math.round(x.decay)} ms, built-in ${m.decay} ms`);
  if (x.centroid && m.centroid && Math.abs(off(x.centroid, m.centroid)) > 40) out.push(`${x.centroid > m.centroid ? "Brighter" : "Darker"}: ${Math.round(x.centroid)} Hz, built-in ${m.centroid} Hz`);
  return out;
}
function studioHTML() {
  const d = D.studio; if (!d) return askel();
  const f = d.funnel, steps = [["Opened the Studio", f.opened], ["Pressed play", f.played], ["Saved a draft", f.saved], ["Published to #beats", f.published], ["Exported a WAV", f.exported]];
  const counts = (id, col, rows, empty) => anTable(id, [col, "Times"], rows.map((x) => [x.name, num(x.n)]), { empty, bar: rows.map((x) => x.n) });
  return `<section class="rc an-hero"><div class="an-k">
    ${kpiHTML("Beats published", num(d.published), { share: `${num(d.withSamples)} used custom sounds · ${num(d.withSlides)} used 808 slides` })}
    ${kpiHTML("Sounds uploaded", num(d.totalSamples), { share: `By ${num(d.uploaders)} producer${d.uploaders === 1 ? "" : "s"}` })}
    ${kpiHTML("Median BPM", d.bpm.median ? num(d.bpm.median) : "–", { share: d.bpm.min ? `${d.bpm.min}–${d.bpm.max} · Default is 140` : "No beats published yet" })}
    ${kpiHTML("Median loudness", d.medianLoudness != null ? Math.round(d.medianLoudness * 100) + "%" : "–", { share: "Default is 75%" })}</div></section>
  <div class="two">${card("From opening to a beat", `<div class="body">${f.opened ? funnelHTML(steps.map(([label, n]) => ({ label, n, pct: Math.round((n / f.opened) * 100) }))) : anEmpty("No Studio activity yet.")}</div>`)}
    ${anTabs("studio", "Sounds", [
      ["replaced", "Most replaced", counts("st-rep", "Built-in sound", d.replaced.map((x) => ({ name: stName(x.voice), n: x.n })), "No built-in sounds replaced yet."), "", "Built-in sounds that producers swap for their own. The most replaced may need work."],
      ["slots", "Most uploaded", counts("st-slots", "Type", d.slots.map((x) => ({ name: stName(x.slot), n: x.n })), "No sounds uploaded yet.")],
      ["tracks", "Tracks used", counts("st-tracks", "Track", d.voiceUse.map((x) => ({ name: stName(x.id), n: x.n })), "No beats published yet.")],
      ["formats", "File formats", anTable("st-fmt", ["Format", "Uploads", "Producers", "Average size"], d.formats.map((x) => [esc(x.fmt.toUpperCase()), num(x.n), num(x.people), (x.avg_bytes / 1024).toFixed(0) + " KB"]), { empty: "No sounds uploaded yet.", bar: d.formats.map((x) => x.n), hide: [2] })]])}</div>
  ${card("Uploaded sounds compared with built-in", `<div class="body">${anTable("st-shape", ["Sound", "Uploads", "Difference"], (d.shape || []).map((x) => { const m = d.mine[x.slot], w = stDiffs(x, m); return [stName(x.slot), num(x.n), w.length ? w.map(esc).join("<br>") : `<span class="dim">${m ? "Close match" : "No built-in sound to compare"}</span>`]; }), { empty: "No sounds measured yet." })}
    <p class="dim an-note" style="margin:12px 0 0">Pitch, length, brightness, and level are measured in the producer's browser. The audio itself is never analyzed on the server, and results are grouped by sound type, never by person. Producers see this in the upload panel.</p></div>`)}`;
}
