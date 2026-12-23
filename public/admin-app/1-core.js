/* LABS admin v5.0 — 2026-12-23 (laid out like Claude: the sidebar, top bar, search and menus are 1-shell.js). v4.9 — 2026-11-22 (the side menu scrolls on a short screen, and keeps its place). v4.8 — 2026-11-15 (the date range takes any dates, and a card can be downloaded: 1-range.js). v4.7 — 2026-11-15 (the bar at the top finds anything in the dashboard: 1-find.js). v4.6 — 2026-11-04 (Systems up front: its own section, second in the sidebar and in the phone's bar, opening on the spinning map; Health is Health again). v4.5 — 2026-11-04 (five groups, eleven sections: Market = Orders · Listings · Sellers, Health = Health · Systems; the phone's sheet grouped; old links land on the tab — SUBTAB). v4.4 — 2026-11-04 (Echo Home: the admin opens on Echo — admin-app/2-echo-home.js; the help desk section is "Help desk"). v4.3 — 2026-11-04 (Knowledge: what LABS knows about itself, admin-app/4-knowledge.js). v4.2 — 2026-11-04 (Echo, the help desk, is a section: admin-app/4-echo.js). v4.1 — 2026-10-28 (charts: readable dates and numbers, round scale); v4.0 — 2026-10-20. "Make it more like Shopify's admin, with
   graphs; one tailored for mobile and one for computer; compare against
   Instagram analytics." Ten sections named by what you manage — Home ·
   Orders · Listings · Sellers · Members · Content · Events · Analytics ·
   Settings · Health — a sidebar on a computer, a bottom bar on a phone,
   and one frame on every page: title, date range, numbers with their
   share, line charts with last period behind (lineHTML), the table.
   v3.2 — 2026-10-15. Core: state, API, helpers, charts, shell.
   v3.0: the whole admin dashboard to one standard — a side menu
   on a computer, search any member from the top bar, and shared page pieces
   (pageHead, card, subTabs) every section is built from. v3.1: no top-bar
   search on People, which has its own.
   v2.3 — 2026-10-11 (signed out: Log in comes straight back here).
   Today (what needs you, the tournament, how people take part), People,
   Labs (every post by lab and #tag), Tournament, Market, System. Every number here comes from an admin-only endpoint; the
   server checks, not this page. */
const API = location.origin;
let TOKEN = null; try { TOKEN = localStorage.getItem("tnl-token"); } catch (e) {}
let ME = null, TAB = "echohome", RANGE = 30, D = {}, TOASTT = null;
/* the sections, in groups (the sidebar shows the groups; the phone's bar shows the first four and More) */
const TABS = [["echohome", "Echo"], ["home", "Home"], ["market", "Market"], ["orders", "Orders"], ["listings", "Listings"], ["sellers", "Sellers"],
  ["people", "Members"], ["content", "Content"], ["events", "Events"], ["instagram", "Instagram"], ["echo", "Help desk"], ["analytics", "Analytics"], ["health", "Health"], ["systems", "Systems"], ["knowledge", "Knowledge"], ["settings", "Settings"]];
const GROUPS = [["Echo", ["echohome", "systems"]], ["Commerce", ["market"]], ["People", ["people", "content", "events", "instagram"]], ["LABS itself", ["knowledge", "echo", "settings"]], ["System", ["analytics", "health"]]];
/* Systems stays up front, second after Echo (2026-11-04: "I said I wanted this at the front of the admin dashboard") */
/* old links and old data-go targets still land somewhere sensible; a folded section opens on its tab (SUBTAB is read by 5-market and 7-systems5-health) */
const OLD_TABS = { today: "home", system: "settings", orders: "market", listings: "market", sellers: "market" };
let SUBTAB = "";
try { const raw = location.hash.slice(1), h = OLD_TABS[raw] || raw; if (TABS.some(([k]) => k === h)) { TAB = h; SUBTAB = raw; } RANGE = +localStorage.getItem("tnl-admin-range") || 30; } catch (e) {}
let MORE = false;   // the sidebar is open over the page (a phone)

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (c) => "$" + ((c || 0) / 100).toLocaleString(undefined, { minimumFractionDigits: (c || 0) % 100 ? 2 : 0, maximumFractionDigits: 2 });
const num = (n) => (n || 0).toLocaleString();
const ago = (t) => { if (!t) return "never"; const s = (Date.now() - t) / 1000;
  if (s < 60) return "now"; if (s < 3600) return Math.floor(s / 60) + "m"; if (s < 86400) return Math.floor(s / 3600) + "h";
  if (s < 86400 * 30) return Math.floor(s / 86400) + "d"; return new Date(t).toLocaleDateString([], { month: "short", day: "numeric" }); };
const av = (u, cls = "") => u && u.avatarUrl ? `<img class="av ${cls}" src="${esc(u.avatarUrl)}" alt="">`
  : `<span class="av ${cls}">${esc(((u && (u.displayName || u.username)) || "?").slice(0, 2).toUpperCase())}</span>`;

/* drawn icons — same geometry as the app */
const di = (d, s = 16, fill = "none") => `<svg class="di" viewBox="0 0 24 24" width="${s}" height="${s}" fill="${fill}" stroke="currentColor" stroke-width="${s<17?1.9:1.6}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  check: di('<path d="M5 12l5 5 9-10"/>'), x: di('<path d="M6 6l12 12M18 6L6 18"/>', 18), out: di('<path d="M8 16L16 8M9.5 8H16v6.5"/>', 14),
  msg: di('<path d="M6.8 4.5h10.4A2.8 2.8 0 0 1 20 7.3v6.4a2.8 2.8 0 0 1-2.8 2.8H9.6l-4 3.1A1 1 0 0 1 4 18.8V7.3a2.8 2.8 0 0 1 2.8-2.8z"/>', 14), pin: di('<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>', 14), trash: di('<path d="M4.5 7h15M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7M6.5 7l.8 11.1a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9L17.5 7M10.2 11v5M13.8 11v5"/>', 14),
  down: di('<path d="M12 4v12M6 11l6 6 6-6M5 20h14"/>', 14), sun: di('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', 16),
  moon: di('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>', 16), chev: di('<path d="M9 5l7 7-7 7"/>', 14),
};
/* the side menu's icons, one per section */
const NAVI = {
  home: di('<path d="M4.5 11a2 2 0 0 1 .7-1.5l5.5-4.7a2 2 0 0 1 2.6 0l5.5 4.7a2 2 0 0 1 .7 1.5v6.5a2.5 2.5 0 0 1-2.5 2.5h-2v-5.5H9V20H7a2.5 2.5 0 0 1-2.5-2.5z"/>', 18),
  market: di('<path d="M6.5 7h11a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5h-11a2.5 2.5 0 0 1-2.5-2.5v-8a2.5 2.5 0 0 1 2.5-2.5zM8.5 7V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1M4 12.5h16"/>', 18), orders: di('<path d="M6.5 7h11a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5h-11a2.5 2.5 0 0 1-2.5-2.5v-8a2.5 2.5 0 0 1 2.5-2.5zM8.5 7V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1M4 12.5h16"/>', 18), listings: di('<path d="M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-10a3 3 0 0 1-3-3v-10a3 3 0 0 1 3-3zM4 15l4.5-4.5 4.5 4.5 2.5-2.5L20 16M15 8.5h.01"/>', 18),
  sellers: di('<path d="M5 8h14l-.8 9.7a2.5 2.5 0 0 1-2.5 2.3H8.3a2.5 2.5 0 0 1-2.5-2.3zM9 8V6.5a3 3 0 0 1 6 0V8M12 11.5v5M9.5 14h5"/>', 18),
  analytics: di('<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>', 18), health: di('<path d="M3 12h4l2-6 4 12 2-6h6"/>', 18),
  systems: di('<path d="M6 4.5h12a2 2 0 0 1 2 2v2.5a2 2 0 0 1-2 2h-12a2 2 0 0 1-2-2v-2.5a2 2 0 0 1 2-2zM6 13h12a2 2 0 0 1 2 2v2.5a2 2 0 0 1-2 2h-12a2 2 0 0 1-2-2v-2.5a2 2 0 0 1 2-2zM8 7.8h.01M8 16.2h.01"/>', 18),
  settings: di('<circle cx="12" cy="12" r="3"/><path d="M10.3 5.3L10.7 3.1L13.3 3.1L13.7 5.3L15.5 6.1L17.4 4.8L19.2 6.6L17.9 8.5L18.7 10.3L20.9 10.7L20.9 13.3L18.7 13.7L17.9 15.5L19.2 17.4L17.4 19.2L15.5 17.9L13.7 18.7L13.3 20.9L10.7 20.9L10.3 18.7L8.5 17.9L6.6 19.2L4.8 17.4L6.1 15.5L5.3 13.7L3.1 13.3L3.1 10.7L5.3 10.3L6.1 8.5L4.8 6.6L6.6 4.8L8.5 6.1z"/>', 18),
  more: di('<path d="M4 7h16M4 12h16M4 17h16"/>', 18),
  instagram: di('<rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="12" cy="12" r="3.5"/><path d="M16.5 7.5h.01"/>', 18),
  echo: di('<path d="M4 12h2M8 7v10M12 4v16M16 7v10M20 10v4"/>', 18), echohome: di('<path d="M4 12h2M8 7v10M12 4v16M16 7v10M20 10v4"/>', 18),
  knowledge: di('<path d="M12 7a2.5 2.5 0 0 0-2.5-2.5H5a1 1 0 0 0-1 1V17a1 1 0 0 0 1 1h4.5A2.5 2.5 0 0 1 12 20.5zM12 7a2.5 2.5 0 0 1 2.5-2.5H19a1 1 0 0 1 1 1V17a1 1 0 0 1-1 1h-4.5a2.5 2.5 0 0 0-2.5 2.5"/>', 18),
  people: di('<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2 .7 3 2.8 3 6"/>', 18),
  content: di('<path d="M5.5 4h3.5a1.5 1.5 0 0 1 1.5 1.5v3.5a1.5 1.5 0 0 1-1.5 1.5h-3.5a1.5 1.5 0 0 1-1.5-1.5v-3.5a1.5 1.5 0 0 1 1.5-1.5zM5.5 13.5h3.5a1.5 1.5 0 0 1 1.5 1.5v3.5a1.5 1.5 0 0 1-1.5 1.5h-3.5a1.5 1.5 0 0 1-1.5-1.5v-3.5a1.5 1.5 0 0 1 1.5-1.5zM15 4h3.5a1.5 1.5 0 0 1 1.5 1.5v3.5a1.5 1.5 0 0 1-1.5 1.5h-3.5a1.5 1.5 0 0 1-1.5-1.5v-3.5a1.5 1.5 0 0 1 1.5-1.5zM15 13.5h3.5a1.5 1.5 0 0 1 1.5 1.5v3.5a1.5 1.5 0 0 1-1.5 1.5h-3.5a1.5 1.5 0 0 1-1.5-1.5v-3.5a1.5 1.5 0 0 1 1.5-1.5z"/>', 18), events: di('<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v3M8 20h8M10 17h4v3h-4z"/>', 18),
};

async function req(path, opts = {}) {
  const r = await fetch(API + path, { method: opts.method || "GET",
    headers: { "Content-Type": "application/json", ...(TOKEN ? { Authorization: "Bearer " + TOKEN } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "HTTP " + r.status);
  return d;
}
function toast(m) { TOASTT = m; paintToast(); clearTimeout(toast.t); toast.t = setTimeout(() => { TOASTT = null; paintToast(); }, 2400); }
function paintToast() { let el = $(".toast"); if (!TOASTT) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.className = "toast"; document.body.appendChild(el); } el.textContent = TOASTT; }

/* one modal for confirm and prompt — resolves true/false, or the text */
function modal({ title, body = "", ok = "OK", danger = false, field = null }) {
  return new Promise((done) => {
    const L = $("#layer"), el = document.createElement("div"); el.className = "modal";
    el.innerHTML = `<div class="box" role="dialog" aria-modal="true"><b>${esc(title)}</b>${body ? `<p>${esc(body)}</p>` : ""}
      ${field ? (field.multi ? `<textarea class="in" rows="3" placeholder="${esc(field.placeholder || "")}">${esc(field.value || "")}</textarea>`
        : `<input class="in" type="${field.type || "text"}" inputmode="${field.inputmode || "text"}" placeholder="${esc(field.placeholder || "")}" value="${esc(field.value || "")}">`) : ""}
      <div class="row"><button class="btn ghost sm" data-no>Cancel</button><button class="btn sm ${danger ? "danger" : ""}" data-ok>${esc(ok)}</button></div></div>`;
    L.appendChild(el);
    const f = $(".in", el); if (f) setTimeout(() => f.focus(), 30);
    const end = (v) => { el.remove(); done(v); };
    $("[data-no]", el).onclick = () => end(field ? null : false);
    $("[data-ok]", el).onclick = () => end(field ? f.value : true);
    el.onclick = (e) => { if (e.target === el) end(field ? null : false); };
    el.onkeydown = (e) => { if (e.key === "Escape") end(field ? null : false); if (e.key === "Enter" && field && !field.multi) end(f.value); };
  });
}
const confirmIt = (title, body, o = {}) => modal({ title, body, ok: o.ok || "Confirm", danger: !!o.danger });
const promptIt = (title, o = {}) => modal({ title, body: o.body || "", ok: o.ok || "Save", field: o });
const act = async (fn, okMsg) => { try { const r = await fn(); if (okMsg) toast(typeof okMsg === "function" ? okMsg(r) : okMsg); return r; } catch (e) { toast(e.message); return null; } };

/* ---- charts: one series each, ink bars, today in reagent, hover to read ---- */
function barsHTML(values, { labels = [], fmt = num, h = 150, mark = values.length - 1 } = {}) {
  const max = Math.max(1, ...values);
  return `<div class="plot" style="height:${h}px" data-plot>${values.map((v, i) =>
    `<span class="b ${i === mark ? "last" : ""}" data-tip="${esc((labels[i] || "") + " · " + fmt(v))}"><i style="height:${Math.max(v ? 3 : 0, Math.round((v / max) * 100))}%"></i></span>`).join("")}</div>
    <div class="axis"><span>${esc(labels[0] || "")}</span><span>${esc(labels[Math.floor(labels.length / 2)] || "")}</span><span>${esc(labels[labels.length - 1] || "")}</span></div>
    <div class="tip" hidden></div>`;
}
const sparkHTML = (values) => { const max = Math.max(1, ...values); return `<div class="spark" aria-hidden="true">${values.slice(-30).map((v) => `<i style="height:${Math.max(4, Math.round((v / max) * 100))}%"></i>`).join("")}</div>`; };
/* A line chart in the app's hand: this period in ink, the one before faint
   behind, the last point in reagent, three gridlines, dates underneath.
   Plain SVG — no library. values/prev: numbers per day.
   v2 2026-10-28: the dates and numbers are real text over the drawing, not
   inside it — inside, they shrank to ~6px on a phone and the last date hung
   off the edge ("Oct 2" for Oct 28). Five evenly spaced dates, first and
   last kept inside the frame; the scale is a round number (0 · 50 · 100). */
const niceMax = (v) => { const p = 10 ** Math.floor(Math.log10(Math.max(1, v))), m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : m <= 6 ? 6 : m <= 8 ? 8 : 10) * p; };
const dayText = (l) => /^\d\d-\d\d$/.test(l) ? new Date(2000, +l.slice(0, 2) - 1, +l.slice(3)).toLocaleDateString([], { month: "short", day: "numeric" }) : String(l ?? "");
function lineHTML(values, prev, { labels = [], fmt = num, h = 200 } = {}) {
  if (!values.length) values = [0];
  const W = 600, P = { l: 0, r: 0, t: 10, b: 4 }, n = Math.max(2, values.length);
  const mx = niceMax(Math.max(1, ...values, ...(prev || [])));
  const px = (i) => P.l + i * ((W - P.l - P.r) / (n - 1)), py = (v) => h - P.b - (v / mx) * (h - P.t - P.b);
  const pc = (x, of) => (x / of * 100).toFixed(2) + "%";
  const fr = fmt === num && !Number.isInteger(mx / 2) ? [0, 1] : [0, .5, 1];   // counts are whole: never "0.5 visits"
  /* a smooth line that never overshoots a day's number (monotone) */
  const path = (v) => { const X = v.map((_, i) => px(i)), Y = v.map(py), d = Y.slice(1).map((y, i) => (y - Y[i]) / (X[i + 1] - X[i])), m = Y.map((_, i) => (!i ? d[0] || 0 : i === Y.length - 1 ? d[i - 1] || 0 : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
    return `M${X[0].toFixed(1)},${Y[0].toFixed(1)}` + Y.slice(1).map((y, i) => { const k = (X[i + 1] - X[i]) / 3; return `C${(X[i] + k).toFixed(1)},${(Y[i] + m[i] * k).toFixed(1)} ${(X[i + 1] - k).toFixed(1)},${(y - m[i + 1] * k).toFixed(1)} ${X[i + 1].toFixed(1)},${y.toFixed(1)}`; }).join(""); };
  const grid = fr.map((f) => `<line x1="0" x2="${W}" y1="${py(mx * f).toFixed(1)}" y2="${py(mx * f).toFixed(1)}" class="gl"/>`).join("");
  const ys = fr.map((f) => `<span style="top:${pc(py(mx * f), h)}">${esc(fmt(mx * f))}</span>`).join("");
  const k = Math.min(n, [5, 4, 3].find((c) => (n - 1) % (c - 1) === 0) || 5), at = [...new Set(Array.from({ length: k }, (_, j) => Math.round(j * (n - 1) / (k - 1))))];   // evenly spaced, never two side by side
  const xs = labels.length ? at.map((i, j) => `<span class="${j === 0 ? "a0" : j === at.length - 1 ? "a1" : ""}" style="left:${pc(px(i), W)}">${esc(dayText(labels[i]))}</span>`).join("") : "";
  const dots = values.map((v, i) => `<circle cx="${px(i).toFixed(1)}" cy="${py(v).toFixed(1)}" r="9" class="hit" data-tip="${esc(dayText(labels[i] || "") + " · " + fmt(v) + (prev && prev[i] != null ? "\nPrevious: " + fmt(prev[i]) : ""))}"/>`).join("");
  return `<div class="line" data-plot><div class="lyx" style="height:${h}px">${ys}</div><div class="lpl"><div class="lsv"><svg viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" style="height:${h}px">${grid}
    ${prev && prev.length ? `<path d="${path(prev)}" class="pv"/>` : ""}<path d="${path(values)}L${px(values.length - 1).toFixed(1)},${py(0).toFixed(1)}L0,${py(0).toFixed(1)}Z" class="ar"/><path d="${path(values)}" class="nw"/>${dots}</svg>
    <i class="lcx" hidden></i><i class="ldot" style="left:${pc(px(n - 1), W)};top:${pc(py(values[n - 1] || 0), h)}"></i></div><div class="lxx">${xs}</div></div><div class="tip" hidden></div></div>`;
}
/* horizontal bars with a label and a number each — a breakdown (by lab, by role, by source) */
const breakHTML = (rows, fmt = num) => { const mx = Math.max(1, ...rows.map((r) => r.n));
  return `<div class="brk">${rows.map((r) => `<div class="br"><span class="bl">${esc(r.label)}</span><span class="bt"><i style="width:${Math.round((r.n / mx) * 100)}%"></i></span><span class="bn">${fmt(r.n)}</span></div>`).join("")}</div>`; };
/* a funnel: each step as a share of the first */
const funnelHTML = (steps) => `<div class="fun">${steps.map((s, i) => `<div class="fs"><span class="fl">${esc(s.label)}</span><span class="fb"><i style="width:${Math.max(2, Math.round((s.n / Math.max(1, steps[0].n)) * 100))}%"></i></span><span class="fn">${num(s.n)}<em>${i ? Math.round((s.n / Math.max(1, steps[0].n)) * 100) + "%" : ""}</em></span></div>`).join("")}</div>`;
/* a headline number: label, value, change vs the period before, a second line that says the share or source, a sparkline */
function kpiHTML(label, value, { now = null, before = null, fmt = num, share = "", series = null, line = null, pick = null } = {}) {
  let d = "";
  if (now != null && before != null) { const diff = now - before, up = diff > 0, flat = diff === 0;
    /* a percent once there's enough to divide by; under ten, the count itself */
    const by = before >= 10 ? Math.round((Math.abs(diff) / before) * 100) + "%" : fmt(Math.abs(diff));
    d = flat ? "No change" : `<i class="${up ? "up" : "dn"}">${up ? "↑" : "↓"} ${by}</i> from ${fmt(before)}`; }
  if (pick) { const on = (APICK[pick[0]] || pick[2]) === pick[1];   // [the tab, this number's chart, the chart it opens on]
    return `<button class="kpi ${on ? "on" : ""}" data-anpick="${pick[0]}" data-ank="${pick[1]}" aria-pressed="${on}"><span class="k">${esc(label)}</span><span class="v">${value}</span>${d ? `<span class="d">${d}</span>` : ""}${share ? `<span class="s">${share}</span>` : ""}</button>`; }
  return `<div class="kpi"><div class="k">${esc(label)}</div><div class="v">${value}</div>${d ? `<div class="d">${d}</div>` : ""}${share ? `<div class="s">${share}</div>` : ""}
    ${series ? sparkLine(series) : ""}${line || ""}</div>`;
}
const sparkLine = (a) => { const w = 120, h = 26, mx = Math.max(1, ...a), n = Math.max(2, a.length);
  return `<svg class="spk" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${a.map((v, i) => `${(i * (w / (n - 1))).toFixed(1)},${(h - 2 - (v / mx) * (h - 5)).toFixed(1)}`).join(" ")}"/></svg>`; };
const pct = (a, b) => b ? Math.round((a / b) * 100) + "%" : "—";
const sum = (a) => (a || []).reduce((s, v) => s + (v || 0), 0);
/* the range picker (any dates) and a card's download: 1-range.js */
function dayLabels(start, days) {
  return Array.from({ length: days }, (_, i) => new Date(start + i * 86400000 + 3600000).toLocaleDateString([], { month: "short", day: "numeric" }));
}
/* "+12 vs 28 before" — a change, stated plainly; no colour judgment */
function deltaText(now, before, fmt = num) {
  if (!before && !now) return "No activity in either period";
  const diff = now - before;
  return `<b>${diff > 0 ? "+" : diff < 0 ? "−" : "±"}${fmt(Math.abs(diff))}</b> vs ${fmt(before)} before`;
}
const delta = (now, before, fmt = num) => `<span class="d">${deltaText(now, before, fmt)}</span>`;

/* ---- shell ---- */
function paint() {
  const app = $("#app");
  /* Signed out. An email's Open Admin lands in the phone's browser, which
     doesn't share the home-screen app's sign-in (iOS keeps them apart) —
     so Log in opens the app's log-in straight away and comes back here. */
  if (!ME) { const back = "/?login=1&next=" + encodeURIComponent("/admin" + location.hash);
    app.innerHTML = `<div class="gate"><div><div class="brand"><img class="bwm" src="/labs-wordmark-ink.png" alt="LABS"> Admin</div>
    <h1>Admin access required</h1><p>${TOKEN ? "This account doesn't have admin access. Log in with an admin account to continue."
      : "Log in to continue. LABS on your home screen uses a separate login from this browser."}</p><a class="btn" id="adminlogin" href="${esc(back)}">Log in</a></div></div>`; return; }
  const mvb = admMvBefore();   // the design language's motion (1-motion.js)
  const n = (k) => (D.pulse && (k === "home" || k === "echohome") && D.pulse.inbox.length) || (D.pulse && k === "content" && (D.pulse.inbox.find((i) => i.kind === "reports") || {}).n) || (k === "instagram" && D.instagram?.unread) || 0;
  const badge = (k) => n(k) ? `<b>${n(k)}</b>` : "";
  /* keep the field you're typing in (and where the cursor is) through a repaint */
  const fo = document.activeElement && document.activeElement.id && app.contains(document.activeElement) ? document.activeElement : null;
  const sideY = (document.querySelector(".side-nav") || {}).scrollTop || 0;   // the side menu keeps its place through a repaint (2026-11-22)
  const foId = fo && fo.id, foSel = fo && "selectionStart" in fo ? [fo.selectionStart, fo.selectionEnd] : null;
  app.innerHTML = `<div class="shell ${SHUT ? "shut" : ""}">${sideHTML(badge)}${MORE ? `<div class="side-x" data-more-x></div>` : ""}
    <div class="mainc">${topHTML()}<main class="wrap ${TAB === "echohome" ? "full" : ""}" id="main">${VIEWS[TAB]()}</main></div></div>`;
  wireRange(); shellWire();
  $$("[data-tab]").forEach((b) => b.onclick = () => go(b.dataset.tab));
  WIRES[TAB]?.(); wireTips(); wireCommon();
  if (sideY) { const sn = document.querySelector(".side-nav"); if (sn) sn.scrollTop = sideY; }
  if (foId) { const f = document.getElementById(foId); if (f) { f.focus(); if (foSel) try { f.setSelectionRange(...foSel); } catch (e) {} } }
  admMvAfter(mvb);
}

/* ---- the pieces every page is built from ---- */
/* a page's title, one line on what it's for, and its main actions */
const pageHead = (title, desc, actions = "") => `<div class="pg-hd"><div><h1>${title}</h1>${desc ? `<p class="dim">${desc}</p>` : ""}</div>${actions ? `<div class="pg-act">${actions}</div>` : ""}</div>`;
/* a titled card */
const card = (title, body, sub = "") => `<section class="rc"><header><h3>${title}</h3>${sub ? `<span class="mono">${sub}</span>` : ""}</header>${body}</section>`;
/* tabs inside a page */
const subTabs = (list, on, attr) => `<nav class="utabs" role="tablist">${list.map(([k, l]) => `<button role="tab" aria-selected="${on === k}" class="${on === k ? "on" : ""}" ${attr}="${k}">${l}</button>`).join("")}</nav>`;
function go(tab) { SUBTAB = tab; TAB = OLD_TABS[tab] || tab; MORE = false; try { history.replaceState(null, "", "#" + tab); } catch (e) {} paint(); scrollTo(0, 0); load(); }
/* a typed or followed #hash (and back/forward) opens that section too */
addEventListener("hashchange", () => { const raw = location.hash.slice(1), h = OLD_TABS[raw] || raw; if ((h !== TAB || raw !== SUBTAB) && TABS.some(([k]) => k === h)) go(raw); });
/* things any view can carry: open a person, message someone in the app */
function wireCommon() {
  $$("[data-person]").forEach((el) => el.onclick = (e) => { e.stopPropagation(); openPerson(el.dataset.person); });
  $$("[data-dm]").forEach((el) => el.onclick = (e) => { e.stopPropagation(); window.open("/?dm=" + encodeURIComponent(el.dataset.dm), "_blank"); });
  $$("[data-go]").forEach((el) => el.onclick = () => go(el.dataset.go));
  wireWelcome();
}
const VIEWS = {}, WIRES = {}, LOADERS = {};
async function load() {
  try { await (LOADERS[TAB] || (() => {}))(); if (!D.pulse && TAB !== "home") D.pulse = await req(pulseURL()); paint(); if (!D.convs) recLoad(); }
  catch (e) { if (/admins only|token|401|403/i.test(e.message)) { ME = null; paint(); } else toast(e.message); }
}

async function boot() {
  if (!TOKEN) return paint();
  try { const d = await req("/api/me"); ME = d.user && d.user.isAdmin ? d.user : null; } catch (e) { ME = null; }
  paint(); if (!ME) return;
  load();
  setInterval(() => { if (TAB === "home" && document.visibilityState === "visible" && !$(".scrim,.modal")) load(); }, 60000);
}
