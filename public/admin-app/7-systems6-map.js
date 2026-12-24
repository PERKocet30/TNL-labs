/* LABS admin — the systems map v2.0, 2026-12-23 (drawn by the shared engine, 2-ring.js: what LABS runs on close in, what reaches it through one of those outside it). v1.0, 2026-11-04. "Can we do the same type of interactive model for the system networks…
   all the networks that run the app." On top of Health → Systems: LABS in the middle, every service it runs on around it
   on a ring you can spin, with traffic moving along the lines. Each service wears its state — green working, red needs
   a look, an outline when something's in motion, grey not connected. Tap one (or its row) for what it does, a few facts
   and the page to open. Data: GET /api/admin/systems/map (server/admin/systems-map), with Railway and GitHub from the
   Systems page's own read (D.systems). Loaded after 7-systems5-health, it puts itself on top of VIEWS/WIRES/LOADERS.systems. */
const SM = { pick: "" };
/* what LABS itself runs on sits close; what reaches it through one of those sits outside it. at: where on the ring, 0–1 */
const SM_IN = { cloudflare: 0, railway: 0.2, data: 0.4, stripe: 0.6, resend: 0.8 };
const SM_OUT = { members: 0, github: 0.2, google: 0.44, meta: 0.58, connector: 0.74, claude: 0.88 };
const SM_LINK = { members: "cloudflare", github: "railway" };   // the rest link to LABS
const SM_AWAY = new Set(["stripe", "resend", "claude", "google", "meta"]);   // LABS calls these; the rest call LABS
const SM_WORD = { on: "Working", warn: "Needs attention", wait: "In progress", off: "Not connected" };
const SM_TAG = { on: "on", warn: "warn", wait: "wait", off: "" };

async function smLoad() { try { D.sysMap = await req("/api/admin/systems/map"); } catch (e) { D.sysMap = { error: e.message }; } }
/* Railway and GitHub from the Systems page's own read */
function smNodes() {
  const M = D.sysMap; if (!M || !M.nodes) return [];
  const S = D.systems, nodes = M.nodes.map((x) => ({ ...x, facts: [...(x.facts || [])] })), by = Object.fromEntries(nodes.map((x) => [x.id, x]));
  const R = S && S.railway, G = S && S.github, L = S && S.live;
  if (by.railway && R) {
    const rw = by.railway;
    if (!R.on) rw.line = "Hosting LABS · add RAILWAY_PROJECT_TOKEN to see deploys";
    else if (R.error) rw.line = "Hosting LABS · couldn't read its deploys";
    else if (R.failed) { rw.state = "warn"; rw.line = `The last deploy ${R.failed.status === "CRASHED" ? "crashed" : "failed"}. The previous version is still live.`; }
    else if (R.busy) { rw.state = "wait"; rw.line = "A new version is going live"; }
    else rw.line = `Live${L && L.commit ? " · version " + L.commit : ""}`;
    if (L) rw.facts.push(["Live version", L.commit || "—"]);
    if (R.on && R.deploys && R.deploys[0]) rw.facts.push(["Last deploy", `${String(R.deploys[0].status || "").toLowerCase()}${R.deploys[0].at ? " · " + ago(R.deploys[0].at) + " ago" : ""}`]);
  }
  if (by.github && G) {
    const gh = by.github;
    if (!G.on) { gh.state = "off"; gh.line = "Not set up. Add GITHUB_TOKEN in Railway."; }
    else if (G.error) { gh.state = "warn"; gh.line = G.error; }
    else {
      const red = (G.prs || []).filter((p) => p.checks === "red").length, c = G.deployCheck, bad = c && c.status === "completed" && c.conclusion && c.conclusion !== "success";
      const wait = (G.prs || []).length;
      gh.state = red || bad ? "warn" : "on";
      gh.line = bad ? "The live-site check failed after the last merge" : red ? `${red} change${red === 1 ? "" : "s"} with failing tests` : wait ? `${wait} change${wait === 1 ? "" : "s"} waiting for a Push` : "Nothing waiting";
      gh.facts.push(["Waiting for a Push", wait], ["Last merged", G.merges && G.merges[0] ? `#${G.merges[0].number} · ${ago(G.merges[0].mergedAt)} ago` : "—"]);
    }
  }
  return nodes;
}
const smFind = (id) => smNodes().find((x) => x.id === id);
function smPickHTML() {
  const x = smFind(SM.pick);
  if (!x) return `<span class="dim">Drag to rotate · Tap a service</span>`;
  return `<div class="sm-ph"><b>${esc(x.name)}</b><span class="tag ${SM_TAG[x.state]}">${SM_WORD[x.state]}</span></div><span class="dim">${esc(x.does)}</span><span>${esc(x.line)}</span>
    ${x.facts.length ? `<dl class="sm-facts">${x.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(typeof v === "number" ? num(v) : v)}</dd></div>`).join("")}</dl>` : ""}
    ${x.go && x.go !== "systems" ? `<button class="btn ghost sm" data-smgo="${esc(x.go)}">Open ${esc({ health: "Health", settings: "Settings", market: "Market", echohome: "Echo", instagram: "Instagram" }[x.go] || x.go)} →</button>` : ""}`;
}
function smHTML() {
  const M = D.sysMap;
  if (!M) return `<section class="rc gl sm"><div class="gl-b"><div class="gl-ph"></div></div></section>`;
  if (M.error) return "";
  const nodes = smNodes(), cnt = (s) => nodes.filter((x) => x.state === s).length;
  if (!SM.pick) { const w = nodes.find((x) => x.state === "warn"); if (w) SM.pick = w.id; }
  const order = [...nodes].sort((a, b) => ["warn", "wait", "on", "off"].indexOf(a.state) - ["warn", "wait", "on", "off"].indexOf(b.state));
  return `<section class="rc gl sm rg" id="sysmap"><header><h3>How LABS is connected</h3><span class="mono">${cnt("on")} working${cnt("warn") ? ` · ${cnt("warn")} need${cnt("warn") === 1 ? "s" : ""} attention` : ""}${cnt("wait") ? ` · ${cnt("wait")} in progress` : ""}${cnt("off") ? ` · ${cnt("off")} not connected` : ""}</span></header>
    <div class="gl-b">${ringHTML("smcv", "A map of the services LABS runs on. Use the arrow keys to choose one and Enter to open it.")}
    <div class="gl-side"><div class="gl-pick sm-pick" id="smpick">${smPickHTML()}</div>
    <ol class="gl-list sm-list">${order.map((x) => `<li><button data-smn="${esc(x.id)}" class="${x.id === SM.pick ? "on" : ""}"><span class="sm-dot ${x.state}"></span><span class="gl-n">${esc(x.name)}</span><span class="dim sm-l">${esc(x.line)}</span></button></li>`).join("")}</ol></div></div></section>`;
}
function smGo(id) {
  SM.pick = SM.pick === id ? "" : id;
  const p = $("#smpick"); if (p) { p.innerHTML = smPickHTML(); smWirePick(); }
  $$("[data-smn]").forEach((b) => b.classList.toggle("on", b.dataset.smn === SM.pick));
  if (SM.pick) ringAim("smcv", SM.pick);
}
function smWirePick() { $$("[data-smgo]").forEach((b) => b.onclick = () => go(b.dataset.smgo)); }
function smWire() {
  if (!$("#smcv")) return;
  $$("[data-smn]").forEach((b) => b.onclick = () => smGo(b.dataset.smn)); smWirePick();
  const ring = (R) => () => smNodes().filter((x) => R[x.id] != null).map((x) => ({ key: x.id, name: x.name, state: x.state, at: R[x.id], out: SM_AWAY.has(x.id) }));
  ringMount("smcv", { center: "LABS", pick: () => SM.pick, onPick: smGo, inner: ring(SM_IN), outer: ring(SM_OUT), links: () => Object.entries(SM_LINK) });
}

/* on top of Health → Systems */
const smLoad0 = LOADERS.systems, smView0 = VIEWS.systems, smWire0 = WIRES.systems;
LOADERS.systems = async () => { await Promise.all([smLoad0(), smLoad()]); };
VIEWS.systems = () => { const v = smView0(), m = smHTML(), i = v.indexOf('<div class="panel"'); return i < 0 ? m + v : v.slice(0, i) + m + v.slice(i); };   // under the page's name, over its cards
WIRES.systems = () => { smWire0 && smWire0(); smWire(); };
