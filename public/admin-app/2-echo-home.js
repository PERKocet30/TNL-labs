/* LABS admin — Echo Home v2.1, 2026-12-23 (the conversation runs under a glass composer: ehFit). v2.0, 2026-12-23 ("look and function more like Claude"): a conversation is an open column down the
   middle — your words in a bubble, Echo's answer as plain text with what it looked at above it — over a floating composer; a new one opens on a
   greeting with the composer under it; Needs you is a panel on the right you open and close (remembered; over the page on a phone);
   the conversation's name in the top bar holds Brief me, Read aloud and New conversation; Recents and New conversation
   are in the sidebar (1-shell.js) — ehNew / ehOpenConv, 2-echo-home2.js. v1.8, 2026-12-22 (a file Echo opened from Knowledge sits under its answer). v1.6, 2026-11-04 ("this interactive dashboard is way better and should be front… like Echo's to-do": Needs you opens on a spinning model of the whole dashboard — every section round LABS, red where something's waiting, the services round those — with the queue under it; 2-network.js todoCardHTML, the 3D ring 2-ring.js). v1.5, 2026-11-04 (Echo first, then Needs you, then a flat model). v1.4, 2026-11-04 ("make Echo interactive, like speaking with a virtual AI": the Talk button opens 2-echo-voice.js; the live stream feeds it so Echo speaks while it writes). v1.3, 2026-11-04 ("I don't like having to scroll all the way down — it should be a module I can scroll in, with a button to the bottom, like Claude"): on a phone the conversation is its own scroll box sized to the screen, the composer pinned under it, a ↓ to the latest when you've scrolled up; Needs you sits right below. v1.2 — 2026-11-04 ("my message keeps getting deleted": a send that fails no longer throws the question away — the page asks the server whether it arrived and shows the answer when it does, or says it didn't with the words back in the box; coming back to the page re-reads the conversation — 2-echo-home2.js). v1.1 — 2026-11-04 (everything Messages has: photos and PDFs, the mic, the speaker, the model picker, copy — 2-echo-home2.js). v1.0, 2026-11-04. "A simplified admin dashboard integrated
   with Echo so it can help me manage everything." The admin opens here: Echo on the
   left — the same brain, memory and hands as Messages → Echo (server/echo), answers
   streamed over the app's live stream — and, on a computer, what needs you and
   today's four numbers on the right. On opening, once a day, Echo gives the brief
   (what moved, what needs you, what it would do first); "Brief me" asks any time.
   The twelve sections stay one tap away. Without ECHO_AI_KEY the page says so and
   still shows the queue. */
let EH = { data: null, draft: "", busy: false, es: null, briefAsked: false, stick: true };
const ehOn = () => !!(EH.data && EH.data.brain);
LOADERS.echohome = async () => {
  const [echo] = await Promise.all([req("/api/echo").catch((e) => ({ error: e.message })), LOADERS.home(), nwLoad()]);
  if (!(EH.busy && EH.data && EH.data.turns)) { EH.data = echo; EH.stick = true; }   // back on the page while Echo is still answering: keep the question on screen
  if (ehOn() && !echo.briefToday && !EH.briefAsked) { EH.briefAsked = true; setTimeout(() => ehBrief(), 300); }
  ehStream(); recLoad();
};
/* Needs you, the panel on the right: open on a computer until you close it (remembered); closed on a phone until you ask */
let NEEDS = null; const needsOpen = () => { if (NEEDS !== null) return NEEDS; if (!shWide()) return false; try { return localStorage.getItem("tnl-admin-needs") !== "shut"; } catch (e) { return true; } };
const needsAll = () => (D.pulse && D.dir ? [...D.pulse.inbox, ...D.dir.needs] : []);
function needsToggle() { NEEDS = !needsOpen(); if (shWide()) try { localStorage.setItem("tnl-admin-needs", NEEDS ? "open" : "shut"); } catch (e) {} paint(); }
const ehHasTalk = () => ehOn() && EH.data.turns.length > 0;   // New conversation has something to leave
const ehIsNew = () => ehOn() && !EH.data.turns.length;
VIEWS.echohome = () => {
  const side = !needsOpen() ? "" : `<aside class="eh-side" aria-label="Needs you"><div class="eh-side-h"><b>Needs you</b><button class="sib" id="needsx" aria-label="Close">${I.x}</button></div>
    ${!D.pulse || !D.series ? askel() : `${todoCardHTML(needsAll())}<button class="btn ghost sm" data-go="home">The full Home ${I.chev}</button>`}</aside>`;
  return `<div class="eh"><section class="eh-chat ${ehIsNew() ? "new" : ""}"><div class="eh-fw"><div class="eh-feed" id="ehfeed">${ehFeedHTML()}</div><button class="eh-down" id="ehdown" aria-label="To the latest">${di('<path d="M12 5v14M6 13l6 6 6-6"/>', 18)}</button></div>${ehOn() ? `<div class="eh-foot" id="ehfoot">${ehComposerHTML()}</div><div class="eh-chips" id="ehstart">${ehStartHTML()}</div>` : ""}</section>${side}</div>`;
};
/* the top bar: this conversation's name (a menu), and Needs you with its count */
function ehName() { const T = (EH.data && EH.data.turns) || [], f = T.find((t) => t.label !== "brief" && t.asked); return f ? f.asked : T.length ? "Brief · " + new Date(T[0].createdAt || Date.now()).toLocaleDateString([], { month: "short", day: "numeric" }) : ""; }
const ehTitleHTML = () => (ehOn() ? `<button class="eh-title" id="ehtitle" aria-haspopup="menu"><h1>${esc(ehName() || "New conversation")}</h1>${SI.caret}</button>` : `<h1>Echo</h1>`);
const ehTopHTML = () => { const n = needsAll().length; return `<button class="eh-needs ${needsOpen() ? "on" : ""}" id="needsb" aria-pressed="${needsOpen()}" aria-label="Needs you${n ? ", " + n : ""}">${SI.needs}<span>Needs you</span>${n ? `<b>${n}</b>` : ""}</button>`; };
function ehTopWire() {
  const t = $("#ehtitle"); if (t) t.onclick = () => shMenu(t, [
    { icon: SI.pen, label: "New conversation", run: () => ehNew() }, { icon: NAVI.echo, label: "Brief me", sub: "The day in five lines", run: () => ehBrief() },
    ...("speechSynthesis" in window ? [{ icon: SI.chat, label: "Read answers aloud", on: ehVoiceOn(), run: () => ehVoiceToggle() }] : [])]);
  const n = $("#needsb"); if (n) n.onclick = needsToggle;
  const x = $("#needsx"); if (x) x.onclick = needsToggle;
}
const ehHi = () => { const h = new Date().getHours(), who = ME ? (ME.displayName || ME.username).split(" ")[0] : ""; return (h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening") + (who ? ", " + who : ""); };
const ehStartHTML = () => (ehIsNew() ? `<button class="pill" data-ehbriefme>Brief me</button>${(EH.data.starters || []).map((s) => `<button class="pill" data-ehask="${esc(s.question)}">${esc(s.question)}</button>`).join("")}` : "");
function ehFeedHTML() {
  const E = EH.data;
  if (!E) return `<div class="eh-col">${askel("rows")}</div>`;
  if (E.error) return `<div class="empty">${esc(E.error)}</div>`;
  if (!E.brain) return `<div class="eh-col"><div class="eh-off"><b>Echo isn't awake here yet.</b><p>Add <code>ECHO_AI_KEY</code> in Railway → Variables (a Claude API key from console.anthropic.com) and Echo becomes LABS's own intelligence: it reads the numbers, remembers every decision, and sets up actions for you to confirm. Members' Echo (the help desk) is under <a data-go="echo">Help desk</a>.</p></div></div>`;
  if (!E.turns.length) return `<div class="eh-hello"><i>${NAVI.echo}</i><h2>${esc(ehHi())}</h2></div>`;
  return `<div class="eh-col">${E.turns.map(ehTurnHTML).join("")}${E.turns.some((t) => t.pending) ? "" : `<div class="eh-end">${NAVI.echo}</div>`}</div>`;
}
function ehTurnHTML(t) {
  const q = `<div class="eh-q"><div class="eh-qb">${t.label === "brief" ? "Brief me" : ehFilesHTML(t.files) + esc(t.asked)}</div></div>`;
  const saw = (t.tools || []).filter((x) => !/^knowledge_(add|edit)$|^web_search$/.test(x)), wrote = (t.tools || []).some((x) => /^knowledge_(add|edit)$/.test(x)), web = (t.tools || []).includes("web_search");
  const bits = [saw.length ? "Looked at " + saw.map((x) => esc(x.replace(/_/g, " "))).join(", ") : "", web ? "Searched the web" : "", wrote ? "Wrote to Knowledge" : ""].filter(Boolean);
  const foot = t.pending ? `<div class="eh-work"><i>${NAVI.echo}</i><span>${esc(t.status || "Thinking")}</span></div>` : `<div class="eh-ft">${t.text && !t.failed ? `<button class="eh-copy" data-ehcopy="${t.id}" aria-label="Copy">${di('<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/>', 16)}</button>` : ""}${ehAgainCan(t) ? `<button class="eh-copy" data-ehagain="${t.id}" aria-label="Try again" title="Try again">${di('<path d="M19 12a7 7 0 1 1-2-5l2 2M19 4v5h-5"/>', 16)}</button>` : ""}${t.model ? `<span>${esc(t.model)}</span>` : ""}</div>`;
  return `${q}<div class="eh-a ${t.failed ? "failed" : ""} ${t.pending ? "pending" : ""}" data-ehturn="${t.id}">${!t.pending && bits.length ? `<div class="eh-saw">${bits.join(" · ")}</div>` : ""}<div class="eh-text">${ehMd(t.text || "")}</div>${kfChips(t.kept)}<div class="eh-cards">${(t.proposals || []).map(ehCardHTML).join("")}</div>${foot}</div>`;
}
function ehCardHTML(p) {
  const st = p.status;
  const tail = st === "pending" ? `<div class="row" style="gap:8px;margin-top:6px"><button class="btn sm" data-ehok="${p.id}">Confirm</button><button class="btn ghost sm" data-ehno="${p.id}">Not now</button></div>`
    : `<div class="eh-cs">${st === "confirmed" ? "Done" : st === "declined" ? "Not now" : "Didn’t work"}${p.result ? ` · ${esc(p.result)}` : ""}</div>`;
  return `<div class="eh-card ${st}" data-ehcard="${p.id}"><b>${esc(p.title)}</b>${p.why ? `<span>${esc(p.why)}</span>` : ""}${tail}</div>`;
}
/* light markdown, escaped first — the same shape the app renders */
function ehMd(t) {
  const lines = String(t || "").replace(/\r/g, "").split("\n"); let h = "", list = null, para = [];
  const inline = (x) => esc(x).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>").replace(/@([a-z0-9._]{2,20})/gi, (m, u) => `<a data-person="${esc(u.toLowerCase())}">@${esc(u)}</a>`);
  const flushP = () => { if (para.length) { h += `<p>${inline(para.join(" "))}</p>`; para = []; } }, flushL = () => { if (list) { h += `</${list}>`; list = null; } };
  for (const raw of lines) { const l = raw.trimEnd(); const b = /^\s*[-*•]\s+(.*)$/.exec(l), n = /^\s*\d+[.)]\s+(.*)$/.exec(l), hd = /^#{1,4}\s+(.*)$/.exec(l);
    if (b || n) { flushP(); const want = b ? "ul" : "ol"; if (list !== want) { flushL(); list = want; h += `<${want}>`; } h += `<li>${inline((b || n)[1])}</li>`; continue; }
    flushL(); if (!l.trim()) { flushP(); continue; } if (hd) { flushP(); h += `<p><b>${inline(hd[1])}</b></p>`; continue; } para.push(l.trim()); }
  flushP(); flushL(); return h;
}
const ehShort = () => { const m = ((EH.data && EH.data.models) || []).find((x) => x.id === EH.data.model); return m ? m.short || m.name : "Model"; };
/* + on the left; the model, the mic, and Talk — which gives way to Send once there's something to send */
function ehComposerHTML() {
  const att = EH.att || [], has = !!(EH.draft.trim() || att.length), talk = !EH.busy && typeof evCan === "function" && evCan();
  const ready = (EH.draft.trim() || att.some((a) => a.url)) && !att.some((a) => !a.url) && !EH.busy;
  return `<div class="eh-box ${EH.busy ? "busy" : ""} ${has || !talk ? "has" : ""}">${ehAttHTML()}<textarea id="ehdraft" rows="1" aria-label="Message Echo" placeholder="${EH.listening ? "Listening…" : ehIsNew() ? "How can Echo help?" : "Reply to Echo"}">${esc(EH.draft)}</textarea>
    <div class="eh-boxr"><input type="file" id="ehfile" accept="image/*,application/pdf" multiple hidden><button class="eh-ib" id="ehphoto" aria-label="Add a photo or PDF" title="Add a photo or PDF">${SI.plus}</button><button class="eh-model" id="ehmodel" aria-haspopup="menu" aria-label="Which model answers"><span>${esc(ehShort())}</span>${SI.caret}</button><span class="eh-sp"></span>
      ${ehCanDictate() ? `<button class="eh-ib ${EH.listening ? "live" : ""}" id="ehmic" aria-label="${EH.listening ? "Stop listening" : "Speak"}" title="Speak">${di('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', 18)}</button>` : ""}${talk ? `<button class="eh-talk" id="ehtalk" aria-label="Talk with Echo" title="Talk with Echo">${NAVI.echo}</button>` : ""}${EH.busy ? `<button class="eh-send" id="ehstop" aria-label="Stop" title="Stop">${SI.stop}</button>` : `<button class="eh-send" id="ehsend" aria-label="Send" ${ready ? "" : "disabled"}>${SI.up}</button>`}</div></div>`;
}
function ehPaintFeed() { const f = $("#ehfeed"); if (!f) return; f.innerHTML = ehFeedHTML(); ehWireFeed(f); ehFrame(); ehFit(); f.scrollTop = f.scrollHeight; ehDownShow(); }
/* the composer floats over the conversation, so the conversation ends above it: its height, kept as it grows; at the latest you stay at the latest */
function ehFit() {
  const c = $(".eh-chat"), F = $("#ehfoot"), f = $("#ehfeed"); if (!c || !F || !f) return;
  const end = f.scrollHeight - f.scrollTop - f.clientHeight < 8, h = F.offsetHeight + "px";
  if (c.style.getPropertyValue("--foot") === h) return;
  c.style.setProperty("--foot", h); if (end) f.scrollTop = f.scrollHeight;
}
/* what hangs on whether the conversation is new: the greeting's layout, the suggestions, the name in the top bar */
function ehFrame() {
  const c = $(".eh-chat"); if (c) c.classList.toggle("new", ehIsNew());
  const st = $("#ehstart"); if (st) { st.innerHTML = ehStartHTML(); ehWireFeed(st); }
  const t = $(".top.echo .top-t"); if (t) { t.innerHTML = ehTitleHTML(); ehTopWire(); }
  const nw = $(".top.echo [data-ehnew]"); if (nw) nw.hidden = !ehHasTalk();
}
/* the ↓ to the latest, as in Claude: shown once you've scrolled up past a screen's worth of the conversation */
function ehDownShow() { const f = $("#ehfeed"), b = $("#ehdown"); if (!f || !b) return; b.classList.toggle("on", f.scrollHeight - f.scrollTop - f.clientHeight > 240); }
function ehWireScroll() { const f = $("#ehfeed"), b = $("#ehdown"); if (!f || !b) return; f.onscroll = ehDownShow; b.onclick = () => f.scrollTo({ top: f.scrollHeight, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); ehDownShow(); }
function ehPaintFoot() { const f = $("#ehfoot"); if (!f) return; const d = $("#ehdraft"), had = d && document.activeElement === d; f.innerHTML = ehComposerHTML(); ehWireFoot(f); ehFit(); if (had) { const d2 = $("#ehdraft"); if (d2) { d2.focus(); d2.setSelectionRange(d2.value.length, d2.value.length); } } }
async function ehAsk(q, brief = false) {
  q = (q || "").trim(); const att = (EH.att || []).filter((a) => a.url);
  if (EH.busy || !ehOn() || (!q && !brief && !att.length)) return;
  if ((EH.att || []).some((a) => !a.url)) return toast("Still uploading…");
  if (EH.rec) { try { EH.rec.stop(); } catch (e) {} }
  const known = new Set(EH.data.turns.map((t) => String(t.id))), keepAtt = (EH.att || []).slice(), seq = (EH.seq = (EH.seq || 0) + 1);
  EH.draft = ""; EH.att = []; EH.busy = true;
  EH.data.turns.push({ id: "p" + Date.now(), asked: q, files: att.map((a) => ({ url: a.url, kind: a.kind, name: a.name })), label: brief ? "brief" : "", kind: "brain", pending: true, status: "Thinking", text: "", tools: [], proposals: [] });
  ehPaintFeed(); ehPaintFoot();
  const drop = () => { const i = EH.data.turns.findIndex((x) => x.pending); if (i >= 0) EH.data.turns.splice(i, 1); };
  try { const r = brief ? await req("/api/echo/brief", { method: "POST", body: {} }) : await req("/api/echo/ask", { method: "POST", body: { q, files: att.map((a) => ({ url: a.url, name: a.name })) } });
    if (!r || !r.turn) throw new Error((r && r.error) || "No answer came back");
    if (seq !== EH.seq) return;   // a recovery already showed this one
    drop(); EH.data.turns.push(r.turn); if (brief) EH.data.briefToday = true; if (r.turn.text && !r.turn.failed) ehSay(r.turn.text); }
  catch (e) { if (seq !== EH.seq) return; ehReport(e, brief); await ehRecover({ q, brief, att: keepAtt, known, seq, err: e }); }
  if (seq !== EH.seq) return;
  EH.busy = false; ehPaintFeed(); ehPaintFoot(); recLoad();
}
const ehBrief = () => ehAsk("", true);
/* Try again, under the latest answer only (Claude's place for it): the same question, asked fresh. What you're typing stays in the box. */
const ehAgainCan = (t) => !t.pending && t === EH.data.turns[EH.data.turns.length - 1] && !(t.proposals || []).some((p) => p.status === "confirmed");
function ehAgain(id) {
  const t = EH.data.turns.find((x) => String(x.id) === String(id)); if (!t || EH.busy) return;
  const draft = EH.draft, att = EH.att; EH.att = (t.files || []).map((f) => ({ url: f.url, kind: f.kind, name: f.name }));
  ehAsk(t.label === "brief" ? "" : t.asked, t.label === "brief"); EH.draft = draft; EH.att = att; ehPaintFoot();
}
/* Stop: the server lets go of the model and the answer comes back at once, marked Stopped */
async function ehStop() { const b = $("#ehstop"); if (b) b.disabled = true; try { await req("/api/echo/stop", { method: "POST", body: {} }); } catch (e) { toast(e.message); if (b) b.disabled = false; } }
async function ehDecide(id, yes) {
  const card = $(`[data-ehcard="${id}"]`); if (card) card.style.opacity = ".5";
  try { const r = await req(`/api/echo/proposals/${id}/${yes ? "confirm" : "decline"}`, { method: "POST", body: {} }); ehCardUpdate(r.proposal); if (yes) toast(r.ok ? "Done" : "Didn’t work"); D.pulse = null; }
  catch (e) { if (card) card.style.opacity = ""; toast(e.message); }
}
function ehCardUpdate(p) {
  if (!p || !EH.data) return;
  for (const t of EH.data.turns) { const i = (t.proposals || []).findIndex((x) => x.id === p.id); if (i >= 0) { t.proposals[i] = p; break; } }
  const card = $(`[data-ehcard="${p.id}"]`); if (card) { card.outerHTML = ehCardHTML(p); const f = $("#ehfeed"); if (f) ehWireFeed(f); }
}
/* the live stream: Echo's answer as it's written, what it's looking at, a card decided elsewhere */
async function ehStream() {
  if (EH.es || !ehOn()) return;
  let ticket; try { ticket = (await req("/api/stream/ticket", { method: "POST", body: {} })).ticket; } catch (e) { return; }
  const es = new EventSource(API + "/api/stream?ticket=" + encodeURIComponent(ticket)); EH.es = es;
  es.addEventListener("echo", (e) => { let d; try { d = JSON.parse(e.data); } catch (x) { return; } ehLive(d); });
  es.onerror = () => { es.close(); EH.es = null; if (TAB === "echohome") setTimeout(ehStream, 5000); };
}
function ehLive(d) {
  if (!EH.data || !EH.data.turns) return;
  if (d.kind === "proposal") return ehCardUpdate(d.proposal);
  const t = EH.data.turns.find((x) => x.pending); if (!t) return;
  const w = $(`[data-ehturn="${t.id}"] .eh-work span`);
  if (d.kind === "text") { t.text = (t.text || "") + d.text; t.status = "Writing"; const n = $(`[data-ehturn="${t.id}"] .eh-text`); if (n) n.innerHTML = ehMd(t.text); if (w) w.textContent = "Writing"; if (typeof evText === "function") evText(t.text, false); }
  else if (d.kind === "status") { t.status = d.text; if (w) w.textContent = d.text; }
  const f = $("#ehfeed"); if (f && f.scrollHeight - f.scrollTop - f.clientHeight < 200) f.scrollTop = f.scrollHeight; ehDownShow();
}
function ehWireFeed(f) {
  $$("[data-ehbriefme]", f).forEach((b) => b.onclick = () => ehBrief());
  $$("[data-ehask]", f).forEach((b) => b.onclick = () => ehAsk(b.dataset.ehask));
  $$("[data-ehok]", f).forEach((b) => b.onclick = () => ehDecide(+b.dataset.ehok, true));
  $$("[data-ehno]", f).forEach((b) => b.onclick = () => ehDecide(+b.dataset.ehno, false));
  $$("[data-person]", f).forEach((el) => el.onclick = () => openPerson(el.dataset.person));
  $$("[data-go]", f).forEach((el) => el.onclick = () => go(el.dataset.go));
  kfWire(f);
  $$("[data-ehagain]", f).forEach((b) => b.onclick = () => ehAgain(b.dataset.ehagain));
  $$("[data-ehcopy]", f).forEach((b) => b.onclick = () => ehCopy(b.dataset.ehcopy));
}
function ehWireFoot(F) {
  const d = $("#ehdraft", F);
  if (d) { const fit = () => { d.style.height = "auto"; d.style.height = Math.min(240, d.scrollHeight) + "px"; ehFit(); }; fit();
    d.oninput = () => { EH.draft = d.value; fit(); const bx = $(".eh-box", F); if (bx) bx.classList.toggle("has", !!(d.value.trim() || (EH.att || []).length || !$("#ehtalk", F))); const s = $("#ehsend"); if (s) s.disabled = (!d.value.trim() && !(EH.att || []).some((a) => a.url)) || EH.busy; };
    d.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ehAsk(d.value); } }; }
  const s = $("#ehsend", F); if (s) s.onclick = () => ehAsk(EH.draft); const st = $("#ehstop", F); if (st) st.onclick = ehStop;
  const fi = $("#ehfile", F), ph = $("#ehphoto", F); if (ph && fi) { ph.onclick = () => fi.click(); fi.onchange = () => { const files = [...(fi.files || [])]; fi.value = ""; if (files.length) ehAttach(files); }; }   // copy the list first: clearing the input empties it
  const mic = $("#ehmic", F); if (mic) mic.onclick = () => ehDictate();
  const talk = $("#ehtalk", F); if (talk) talk.onclick = () => evOpen();
  const sel = $("#ehmodel", F); if (sel) sel.onclick = () => shMenu(sel, (EH.data.models || []).map((m) => ({ label: m.name, sub: m.line, on: m.id === EH.data.model, run: () => ehPickModel(m.id) })));
  $$("[data-ehattx]", F).forEach((b) => b.onclick = () => { EH.att.splice(+b.dataset.ehattx, 1); ehPaintFoot(); });
}
WIRES.echohome = () => {
  ehFit();
  const f = $("#ehfeed"); if (f) { ehWireFeed(f); if (EH.stick) { f.scrollTop = f.scrollHeight; EH.stick = false; } }
  ehWireScroll(); todoWire(); ehTopWire();
  const st = $("#ehstart"); if (st) ehWireFeed(st);
  const F = $("#ehfoot"); if (F) ehWireFoot(F);
};
