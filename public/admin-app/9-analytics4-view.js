/* LABS admin — Analytics · the pieces every tab is drawn with v1.0 — 2026-12-23 ("make all the analytics Claude grade").
   One panel leads each tab: its numbers side by side, and one chart under them; tap a number and the chart is that
   number. Related tables share one card and a switch. A long table shows its first rows, then Show all. A card with
   nothing to say is one quiet line. What the numbers mean folds away. Styles: analytics.css. */
const APICK = {}, AMORE = {};   // which number or table each card shows; which tables are open in full
let ADEFS = false;              // What the numbers mean, open or folded
const anOn = (id, first) => APICK[id] || first;
const anPrev = () => (RANGE === 1 ? "previous day" : `previous ${RANGE} days`);
const anPeriod = () => (RFROM ? (RFROM === RTO ? rShow(RFROM) : `${rShow(RFROM)} – ${rShow(RTO)}`) : `Last ${RANGE} days`);
const anEmpty = (text) => `<p class="an-none">${text}</p>`;
/* the numbers and their chart. kpis: kpiHTML strings, the ones with a chart made with pick: [id, key]; charts: { key: { name, now, prev, fmt } } */
function anHero(id, kpis, charts, { labels = [], csv = "" } = {}) {
  const keys = Object.keys(charts), k = keys.includes(anOn(id)) ? anOn(id) : keys[0], c = charts[k], strip = `<div class="an-k n${kpis.length}">${kpis.join("")}</div>`;
  if (!c) return `<section class="rc an-hero">${strip}</section>`;
  const some = sum(c.now) || sum(c.prev);
  return `<section class="rc an-hero">${strip}<div class="body"><div class="an-ch"><h3>${esc(c.name)} by day</h3><div class="leg"><span><i></i>${anPeriod()}</span>${c.prev ? `<span><i class="pv"></i>${anPrev().replace(/^p/, "P")}</span>` : ""}</div>${csv}</div>
    ${!some ? anEmpty("No activity in this period.") : c.now.length < 2 ? anEmpty("Choose two or more days to see a chart.") : lineHTML(c.now, c.prev, { labels, fmt: c.fmt || num, h: 210 })}</div></section>`;
}
/* tables that answer the same kind of question: one card, a switch. items: [key, label, body, download, note] */
function anTabs(id, title, items) {
  const on = items.find(([k]) => k === anOn(id)) || items[0];
  return `<section class="rc an-tabs"><header><h3>${title}</h3>${on[3] || ""}</header><div class="an-sw" role="tablist" aria-label="${esc(title)}">${items.map(([k, l]) => `<button role="tab" aria-selected="${k === on[0]}" class="${k === on[0] ? "on" : ""}" data-anpick="${id}" data-ank="${k}">${l}</button>`).join("")}</div>
    <div class="body">${on[4] ? `<p class="dim an-note">${on[4]}</p>` : ""}${on[2]}</div></section>`;
}
/* a table: the first column's bar is its share of the biggest (bar: a number per row); hide: columns a phone leaves out */
function anTable(id, head, rows, { empty = "Nothing in this period.", bar = null, hide = [], first = 8 } = {}) {
  if (!rows.length) return anEmpty(empty);
  const mx = bar ? Math.max(1, ...bar) : 0, open = AMORE[id], cls = (i) => `${i ? "num" : ""}${hide.includes(i) ? " xs" : ""}`;
  return `<table class="tbl an-t"><thead><tr>${head.map((h, i) => `<th class="${cls(i)}">${h}</th>`).join("")}</tr></thead><tbody>${rows.slice(0, open ? rows.length : first).map((r, y) => `<tr>${r.map((c, i) =>
    `<td class="${cls(i)}">${!i && bar ? `<span class="an-b"><i style="width:${Math.max(bar[y] ? 1 : 0, Math.round((bar[y] / mx) * 100))}%"></i><span>${c}</span></span>` : c}</td>`).join("")}</tr>`).join("")}</tbody></table>${
    rows.length > first ? `<button class="btn ghost sm an-more" data-anmore="${id}" aria-expanded="${!!open}">${open ? "Show less" : `Show all ${rows.length}`}</button>` : ""}`;
}
/* a share as a shaded cell: the darker, the more */
const anHeat = (p) => (p == null ? `<span class="dim">–</span>` : `<span class="an-heat" style="--p:${Math.round(p * .6)}%">${p}%</span>`);
/* the first page of Analytics: the period in two sentences, then the member's path, spinning */
function anSummary() {
  const st = nwStages(); if (!st.length) return "";
  const word = (s) => `${nwFmt(s, s.value)} ${s.label}`, moved = st.filter((s) => s.before >= 5 && s.value !== s.before).map((s) => ({ s, p: Math.round(((s.value - s.before) / s.before) * 100) })).filter((x) => Math.abs(x.p) >= 5).sort((a, b) => b.p - a.p);
  const up = moved[0] && moved[0].p > 0 ? moved[0] : null, dn = moved.length && moved.at(-1).p < 0 ? moved.at(-1) : null, need = st.filter((s) => s.needs.length);
  const by = ["arrive", "join", "make"].map((k) => st.find((s) => s.id === k)).filter(Boolean);
  const change = up && dn ? `<b>${esc(up.s.name)}</b> grew the most, up ${up.p}%. <b>${esc(dn.s.name)}</b> fell the most, down ${-dn.p}%.` : up ? `<b>${esc(up.s.name)}</b> grew the most, up ${up.p}%.` : dn ? `<b>${esc(dn.s.name)}</b> fell the most, down ${-dn.p}%.` : `There isn't a clear change from the ${anPrev()}.`;
  return `<div class="an-say"><p>${anPeriod()}: ${by.map((s) => esc(word(s))).join(", ").replace(/, ([^,]*)$/, ", and $1")}. ${change}</p>${need.length ? `<p class="dim">Needs attention: ${need.map((s) => esc(s.name)).join(", ")}.</p>` : ""}</div>`;
}
function anWire() {
  $$("[data-anpick]").forEach((b) => b.onclick = () => { APICK[b.dataset.anpick] = b.dataset.ank; anKeep(b); });
  $$("[data-anmore]").forEach((b) => b.onclick = () => { AMORE[b.dataset.anmore] = !AMORE[b.dataset.anmore]; anKeep(); });
  const d = $("#andefs"); if (d) d.ontoggle = () => { ADEFS = d.open; };
  const on = $(".utabs [data-atab].on"), nav = on && on.parentElement; if (nav) nav.scrollLeft = on.offsetLeft - nav.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2;
}
/* redraw in place: the page stays where it was, and so does the keyboard */
function anKeep(b) { const y = scrollY, sel = b && document.activeElement === b ? `[data-anpick="${b.dataset.anpick}"][data-ank="${b.dataset.ank}"]` : "", sw = b && b.closest(".an-sw"), x = sw ? sw.scrollLeft : 0;
  paint(); scrollTo(0, y); if (sel) { const f = $(sel); if (f) { f.focus({ preventScroll: true }); if (sw && f.parentElement) f.parentElement.scrollLeft = x; } } }
