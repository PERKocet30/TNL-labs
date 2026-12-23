/* LABS admin — Analytics · Now, Arrive, Join v1.0 — 2026-11-15 (the member's path, 9-analytics.js).
   Now: who's here (GET /api/admin/now, refreshed every 20s while it's in front).
   Arrive: visits and where each came from (GET /api/admin/visits) — the numbers Google Analytics would show,
   from LABS's own count: no outside tracker. Filters: a source, phone or computer, new or returning.
   Join: the path from joining to a sale, where new members stop, and which ways in bring people who stay. */
ATABV.now = () => {
  const n = D.now; if (!n) return aOwner;
  const t = n.today, mins = n.minutes.map((_, i) => (i === 29 ? "now" : i % 10 === 0 ? `${30 - i}m ago` : ""));
  const list = (rows) => (rows.length ? breakHTML(rows.map((s) => ({ label: s.name, n: s.people }))) : anEmpty("No activity in the last 30 minutes."));
  return `<section class="rc an-hero"><div class="an-k">
    ${kpiHTML("Here now", num(n.here), { share: `${num(n.members)} logged in · Last 5 minutes` })}
    ${kpiHTML("Visits today", num(t.visits), { share: `${num(t.visitors)} visitor${t.visitors === 1 ? "" : "s"}` })}
    ${kpiHTML("Joined today", num(t.joined), { share: `${num(t.tookPart)} took part` })}
    ${kpiHTML("Work posted today", num(t.work), { share: `${money(t.sales)} in sales` })}</div>
    <div class="body"><div class="an-ch"><h3>People in the app, by minute</h3><span class="mono">Last 30 minutes</span></div>${sum(n.minutes) ? barsHTML(n.minutes, { labels: mins, h: 130 }) : anEmpty("No activity in the last 30 minutes.")}</div></section>
    <div class="two">${card("Where they are", `<div class="body">${list(n.screens)}</div>`, "Last 30 minutes")}${card("Where they came from", `<div class="body">${list(n.sources)}</div>`, "Last 30 minutes")}</div>`;
};

ATABV.arrive = () => {
  const v = D.visits; if (!v) return aOwner;
  const n = v.now, b = v.before, on = AF.source || AF.device || AF.who, labels = dayLabels(v.start, v.days);
  const opt = (val, label, cur) => `<option value="${esc(val)}"${cur === val ? " selected" : ""}>${esc(label)}</option>`;
  const filters = `<div class="afil"><select class="in" data-af="source" aria-label="Where from">${opt("", "All sources", AF.source)}${v.sources.map((s) => opt(s, s, AF.source)).join("")}</select>
    <select class="in" data-af="device" aria-label="Phone or computer">${opt("", "All devices", AF.device)}${opt("phone", "Phone", AF.device)}${opt("computer", "Computer", AF.device)}</select>
    <select class="in" data-af="who" aria-label="New or returning">${opt("", "All visitors", AF.who)}${opt("new", "New visitors", AF.who)}${opt("back", "Returning visitors", AF.who)}</select>
    ${on ? `<button class="btn ghost sm" id="afclear">Clear</button>` : ""}</div>`;
  const since = v.since && v.since > v.start ? `<p class="mono" style="margin:8px 2px 0">Visits are counted from ${new Date(v.since).toLocaleDateString([], { month: "short", day: "numeric" })}. Earlier visits weren't recorded.</p>` : "";
  const table = (key, name, col, rows, { join = true, note = "" } = {}) => { const head = [col, "Visits", "Visitors", "New", "Left right away", "Screens a visit", ...(join ? ["Joined"] : [])];
    const data = rows.map((r) => [r.name, r.visits, r.visitors, r.fresh, r.bounce + "%", r.screens, ...(join ? [r.joined] : [])]);
    return [key, name, anTable("arrive-" + key, head, data.map((r) => [esc(r[0]), ...r.slice(1).map((x) => (typeof x === "number" ? num(x) : x))]), { empty: "No visits in this period.", bar: rows.map((r) => r.visits), hide: [2, 3, 5] }), csvBtn(name, head, data), note]; };
  return `${filters}${anHero("arrive", [
    kpiHTML("Visits", num(n.visits), { now: n.visits, before: b.visits, share: `${n.screens} screens a visit`, pick: ["arrive", "visits", "visits"] }),
    kpiHTML("Visitors", num(n.visitors), { now: n.visitors, before: b.visitors, share: `${num(n.fresh)} new · ${num(Math.max(0, n.visitors - n.fresh))} returning`, pick: ["arrive", "visitors", "visits"] }),
    kpiHTML("Left right away", n.visits ? n.bounce + "%" : "–", { share: `Viewed one screen${b.visits ? ` · ${b.bounce}% before` : ""}` }),
    kpiHTML("Median visit", n.visits ? aSecs(n.secs) : "–", { share: `${num(n.joined)} signed up` })],
    { visits: { name: "Visits", now: v.series.visits, prev: v.prev.visits }, visitors: { name: "Visitors", now: v.series.visitors, prev: v.prev.visitors } },
    { labels, csv: csvBtn("Visits by day", ["Day", "Visits", "Visitors"], labels.map((l, i) => [l, v.series.visits[i], v.series.visitors[i]])) })}${since}
    ${anTabs("traffic", "Where visits come from", [table("source", "Where from", "Source", v.bySource),
      table("campaign", "Campaigns", "Tag on the link", v.byCampaign, { note: "Campaigns appear when a link includes a tag, for example tnllabs.com/?utm_source=ig&amp;utm_campaign=music-open" }),
      table("entry", "Entry link", "Link", v.byLanding), table("device", "Phone or computer", "Device", v.byDevice, { join: false }), table("country", "Countries", "Country", v.byCountry, { join: false })])}`;
};

ATABV.join = () => {
  const p = D.pulse, S = D.series, A = D.audience, F = D.funnel, IC = D.insConv, IR = D.insRet; if (!p || !S || !A || !F || !IC || !IR) return aOwner;
  const n = p.now, b = p.before, DO = IC.dropOffs, back = IR.cameBack.after7Days, labels = dayLabels(S.start, S.days);
  const step = (name) => (IC.steps.find((x) => x.step.startsWith(name)) || { members: 0, pct: 0 });
  const stops = [["Never posted", DO.neverPosted.members], ["Joined and only looked", DO.joinedAndOnlyLooked.members], ["Voted, never posted", DO.votedButNeverPosted.members], ["Voted, never entered", DO.votedButNeverEntered.members], ["Posted once, then went quiet", DO.postedOnceThenQuiet.members]];
  const waysHead = ["Came from", "Joined", "Voted", "Posted", "Came back"], ways = IC.waysIn.map((w) => [w.wayIn, w.joined, w.votedPct + "%", w.postedPct + "%", w.cameBackPct + "%"]);
  return `${anHero("join", [
    kpiHTML("Joined", num(n.signups), { now: n.signups, before: b.signups, share: `${num(A.members)} total members`, pick: ["join", "signups", "signups"] }),
    kpiHTML("Email confirmed", num(A.verified), { share: `${pct(A.verified, A.members)} of all members` }),
    kpiHTML("Posted", num(step("Posted").members), { share: `${step("Posted").pct}% of the ${num(IC.joined)} who joined in ${IC.windowDays} days` }),
    kpiHTML("Came back", back.eligible ? back.pct + "%" : "–", { share: back.eligible ? `${num(back.cameBack)} of ${num(back.eligible)}, a week after joining` : "Not enough data" })],
    { signups: { name: "New members", now: S.series.signups, prev: S.prev.signups } }, { labels, csv: csvBtn("New members by day", ["Day", "Joined"], labels.map((l, i) => [l, S.series.signups[i]])) })}
    <div class="two">${card("From joining to a sale", `<div class="body">${funnelHTML(F.steps)}</div>`, "Members, all time " + csvBtn("From joining to a sale", ["Step", "Members", "Share"], F.steps.map((s) => [s.label, s.n, s.pct + "%"])))}
    ${card("Where new members stop", `<div class="body">${anTable("stops", ["Behavior", "Members", "Share"], stops.map(([l, v]) => [l, num(v), pct(v, IC.joined)]), { bar: stops.map((x) => x[1]) })}</div>`, `${num(IC.joined)} joined in ${IC.windowDays} days`)}</div>
    ${card("Ways in", `<div class="body">${anTable("ways", waysHead, ways.map((w) => [esc(w[0]), num(w[1]), ...w.slice(2)]), { empty: "No one joined in this period.", bar: ways.map((w) => w[1]) })}</div>`,
      "What new members do, by source " + csvBtn("Ways in", waysHead, ways))}`;
};
