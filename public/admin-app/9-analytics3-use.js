/* LABS admin — Analytics · Use, Make, Stay, Trade v1.0 — 2026-11-15 (the member's path, 9-analytics.js).
   Use shows what only Echo could read before: every screen (views, people, time on it, where people leave,
   taps that did nothing), where people go next, and what they start and don't finish — server/ui-signals.
   Make, Stay and Trade are the numbers the old Work, Members and Market tabs held, each under its question. */
const AFLOW = { post: "A post", "pick:post": "Choosing photos for a post", "pick:song": "Choosing a song", sell: "A listing", checkout: "A checkout", enter: "A tournament entry", offer: "An offer", collab: "A collab invite", group: "A group chat" };
const ATAPPED = { img: "a picture", name: "a name", text: "words", card: "a card" };
ATABV.use = () => {
  const p = D.pulse, S = D.series, A = D.audience; if (!p || !S || !A) return aOwner;
  const n = p.now, b = p.before, V = D.visits, SC = D.uiScreens, PA = D.uiPaths, FL = D.uiFlows, TP = D.uiTaps;
  const hour = (h) => (h % 12 || 12) + (h < 12 ? "am" : "pm");
  const scrHead = ["Screen", "Views", "People", "Time on it", "Left the app here", "Went back", "Taps that did nothing"];
  const scr = SC ? SC.screens.map((s) => [s.name, s.views, s.people, s.medianSeconds + "s", `${s.exits} (${s.exitRate}%)`, s.backOuts, s.deadTaps]) : [];
  const flowHead = ["They started", "Started", "Finished", "Abandoned", "Finish rate"];
  const flows = FL ? FL.flows.filter((f) => f.started).map((f) => [AFLOW[f.flow] || f.flow, f.started, f.done, f.abandoned, f.finishRate + "%"]) : [];
  const cells = (rows) => rows.map((r) => [esc(r[0]), ...r.slice(1).map((x) => (typeof x === "number" ? num(x) : x))]), labels = dayLabels(S.start, S.days);
  return `${anHero("use", [
    kpiHTML("Took part", num(n.active), { now: n.active, before: b.active, share: `${pct(n.active, A.members)} of ${num(A.members)} members`, pick: ["use", "active", "active"] }),
    kpiHTML("Opened the app", num(n.opened), { now: n.opened, before: b.opened, share: `${pct(n.opened, A.members)} of members` }),
    kpiHTML("Screens a visit", V ? String(V.now.screens) : "–", { share: V ? `${num(V.now.visits)} visits` : "Owner only" }),
    kpiHTML("Median visit", V ? aSecs(V.now.secs) : "–", { share: V ? "Time in the app" : "Owner only" })],
    { active: { name: "Members who took part", now: S.series.active, prev: S.prev.active } }, { labels, csv: csvBtn("Took part by day", ["Day", "Took part"], labels.map((l, i) => [l, S.series.active[i]])) })}
    ${card("Screens", `<div class="body">${SC ? anTable("screens", scrHead, cells(scr), { empty: "No screens opened in this period.", bar: SC.screens.map((x) => x.views), hide: [2, 4, 5, 6] }) : aOwner}</div>`, csvBtn("Screens", scrHead, scr))}
    ${anTabs("moves", "How people move", [
      ["next", "Where they go next", PA ? anTable("next", ["From", "To", "Times"], PA.next.map((x) => [aScreen(x.from), aScreen(x.to), num(x.n)]), { empty: "Not enough activity yet.", bar: PA.next.map((x) => x.n) }) : aOwner],
      ["ends", "Where visits end", PA ? anTable("ends", ["Screen", "Views", "Left the app here"], PA.deadEnds.map((x) => [aScreen(x.screen), num(x.views), `${num(x.exits)} (${x.exitRate}%)`]), { empty: "No screen loses 40% of its visits.", bar: PA.deadEnds.map((x) => x.exits) }) : aOwner, "", "Screens where 40% or more of visits end."],
      ["flows", "Started but not finished", FL ? anTable("flows", flowHead, cells(flows), { empty: "Nothing started in this period.", bar: flows.map((r) => r[1]), hide: [3] }) : aOwner, csvBtn("Started but not finished", flowHead, flows)],
      ["taps", "Taps that did nothing", (TP ? anTable("taps", ["Screen", "They tapped", "Times", "People"], TP.deadTaps.map((x) => [aScreen(x.screen), ATAPPED[x.role] || esc(x.role), num(x.n), num(x.people)]), { empty: "None in this period.", bar: TP.deadTaps.map((x) => x.n), hide: [3] }) : aOwner)
        + (TP && TP.rageTaps.length ? `<p class="dim an-note" style="margin-top:12px">Tapped repeatedly: ${TP.rageTaps.slice(0, 4).map((x) => `${aScreen(x.screen)}, ${esc(x.what)} (${x.n})`).join(" · ")}</p>` : ""), "", "Something looked tappable but wasn't."]])}
    ${card("When they're on the app", `<div class="body">${sum(A.hours) ? barsHTML(A.hours, { labels: A.hours.map((_, h) => hour(h)), h: 130, mark: new Date().getHours() }) : anEmpty("No activity in this period.")}</div>`, "By hour, in your time zone")}`;
};

ATABV.make = () => {
  const p = D.pulse, S = D.series, d = D.dir, A = D.audience; if (!p || !S || !d || !A) return aOwner;
  const n = p.now, b = p.before;
  const labels = dayLabels(S.start, S.days), brk = (rows, empty = "Nothing in this period.") => (rows.some((r) => r.n) ? breakHTML(rows) : anEmpty(empty));
  return `${anHero("make", [
    kpiHTML("Work posted", num(n.work), { now: n.work, before: b.work, pick: ["make", "work", "work"] }),
    kpiHTML("Everything posted", num(n.posts), { now: n.posts, before: b.posts, share: `${num(n.posts - n.work)} talk`, pick: ["make", "posts", "work"] }),
    kpiHTML("Tournament votes", num(d.votes.now), { now: d.votes.now, before: d.votes.before, pick: ["make", "votes", "work"] }),
    kpiHTML("Feedback", num(n.feedback), { now: n.feedback, before: b.feedback, share: "Likes, comments, and reactions" })],
    { work: { name: "Work posted", now: S.series.work, prev: S.prev.work }, posts: { name: "Everything posted", now: S.series.posts, prev: S.prev.posts }, votes: { name: "Tournament votes", now: S.series.votes, prev: S.prev.votes } },
    { labels, csv: csvBtn("Work and votes by day", ["Day", "Work posted", "Everything posted", "Votes"], labels.map((l, i) => [l, S.series.work[i], S.series.posts[i], S.series.votes[i]])) })}
    <div class="two">${anTabs("labs", "Labs", [["posts", "Posts by lab", brk(d.labs.map((l) => ({ label: l.name, n: l.work + l.talk })).sort((a, b) => b.n - a.n))], ["people", "Posted in which lab", brk(A.byLab.map((l) => ({ label: l.name, n: l.people }))), "", "Members who posted there in this period."]])}
      ${anTabs("people", "Members", [["part", "How members take part", partHTML(d.takingPart), "", "All time."], ["roles", "What they make", brk(A.byRole.map((r) => ({ label: r.role, n: r.n })), "No roles chosen yet."), "", "Roles members chose."]])}</div>
    ${card("#tags people are using", `<div class="body">${d.tags.length ? `<div class="tgs">${d.tags.map((t) => `<button class="chip tg" data-tagf="${esc(t.tag)}">#${esc(t.tag)} <span>${t.count}</span></button>`).join("")}</div>` : anEmpty("No #tags in this period.")}</div>`)}
    <p style="margin-top:12px"><button class="btn ghost sm" data-go="studio">Studio stats ${I.chev}</button></p>`;
};

ATABV.stay = () => {
  const IR = D.insRet, R = D.retention; if (!IR || !R) return aOwner;
  const wk = (w) => (w === 0 ? "This week" : w === 1 ? "Last week" : `${w} weeks ago`), pc = anHeat;
  const B = IR.cameBack, back = (x, when) => kpiHTML("Back after " + when, x.eligible ? x.pct + "%" : "–", { share: x.eligible ? `${num(x.cameBack)} of ${num(x.eligible)} members` : "Not enough data" });
  const weeks = IR.byJoinWeek.filter((c) => c.joined), head = ["Joined", "Members", "Back next day", "Back after a week"];
  const FD = IR.firstDay, DID = [["post", "Posted"], ["like", "Liked"], ["comment", "Gave feedback"], ["follow", "Followed someone"], ["vote", "Voted"], ["enter", "Entered the tournament"], ["shop", "Looked at the Market"], ["listen", "Played a song"]];
  return `<section class="rc an-hero"><div class="an-k">${back(B.after1Day, "a day")}${back(B.after7Days, "a week")}${back(B.after30Days, "a month")}
    ${kpiHTML("Never posted", num(R.neverPosted), { share: `${num(R.goneQuiet)} inactive for 14+ days` })}</div></section>
    ${card("New member retention", `<div class="body">${anTable("weeks", head, weeks.map((c) => [wk(c.joinedWeeksAgo), num(c.joined), pc(c.back1), pc(c.back7)]), { empty: "No one joined in this period.", first: 12 })}</div>`,
      "By week joined " + csvBtn("New member retention", head, weeks.map((c) => [wk(c.joinedWeeksAgo), c.joined, c.back1 == null ? "" : c.back1 + "%", c.back7 == null ? "" : c.back7 + "%"])))}
    ${card("First-day activity of members who stayed", `<div class="body">${FD && (FD.stayedAWeek.members || FD.didnt.members) ? anTable("firstday", ["On their first day", `Stayed (${num(FD.stayedAWeek.members)})`, `Left (${num(FD.didnt.members)})`],
      DID.map(([k, l]) => [l, pc(FD.stayedAWeek.did[k] || 0), pc(FD.didnt.did[k] || 0)])) : anEmpty("Not enough data yet.")}</div>`, "Joined a week or more ago")}`;
};

ATABV.trade = () => {
  const S = D.series, m = D.market; if (!S || !m) return aOwner;
  const labels = dayLabels(S.start, S.days), T = m.topSellers;
  return `${anHero("trade", [
    kpiHTML("Sales", money(sum(S.series.gmv)), { now: sum(S.series.gmv), before: sum(S.prev.gmv), fmt: money, pick: ["trade", "gmv", "gmv"] }),
    kpiHTML("Orders", num(sum(S.series.orders)), { now: sum(S.series.orders), before: sum(S.prev.orders), pick: ["trade", "orders", "gmv"] }),
    kpiHTML("Fees earned", money(S.fees.now), { now: S.fees.now, before: S.fees.before, fmt: money, share: `${money(m.revenue)} all time` }),
    kpiHTML("Average order", money(m.aov), { share: `${num(m.active)} active listings · ${m.connected} can sell` })],
    { gmv: { name: "Sales", now: S.series.gmv, prev: S.prev.gmv, fmt: money }, orders: { name: "Orders", now: S.series.orders, prev: S.prev.orders } },
    { labels, csv: csvBtn("Sales by day", ["Day", "Sales ($)", "Orders"], labels.map((l, i) => [l, (S.series.gmv[i] || 0) / 100, S.series.orders[i]])) })}
    ${card("By seller", `<div class="body">${anTable("sellers", ["Seller", "Sales"], T.map((s) => ["@" + esc(s.username), money(s.gross)]), { empty: "No sales yet.", bar: T.map((s) => s.gross) })}</div>`, "All time")}`;
};
