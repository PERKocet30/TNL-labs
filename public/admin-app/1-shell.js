/* LABS admin — the shell v5.1, 2026-12-23 (the walk-through: the button at the top right is Search on every page and New conversation
   only inside one; a page's name isn't said twice). v5.0, 2026-12-23 ("I want the admin dashboard to look and function more like Claude. Use the same
   user interface. Just maintain the branding."). The frame round every page, laid out the way Claude's app is:
     · one sidebar — New conversation, Search, the twelve sections, Recents (Echo's conversations, a tap opens one again)
       and your account at the foot. On a computer it folds to a strip of icons (⌘. does it too); on a phone it slides in
       from the left behind the menu button, in place of the old bottom bar and More sheet
     · a thin top bar: on a phone the menu, the page's name once its heading has scrolled away, and Search; on Echo the
       conversation's name, Needs you and, once there's a conversation, New conversation (2-echo-home.js writes those)
     · Search is a box over the page (⌘K), the same finder as before (1-find.js), with recent conversations when it's empty
     · small menus (your account, the conversation's name, the model) are all shMenu()
   The look is LABS: the wordmark, Helvetica, white, black and green — every colour from /palette.css. Styles: shell.css. */
let SHUT = false; try { SHUT = localStorage.getItem("tnl-admin-side") === "shut"; } catch (e) {}
const SI = {
  side: di('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9.5 4v16"/>', 18), plus: di('<path d="M12 5v14M5 12h14"/>', 18), search: di('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>', 18),
  menu: di('<path d="M4 8h16M4 16h11"/>', 20), pen: di('<path d="M12 4.5H7.2A2.7 2.7 0 0 0 4.5 7.2v9.6a2.7 2.7 0 0 0 2.7 2.7h9.6a2.7 2.7 0 0 0 2.7-2.7V12M18 3.9a1.5 1.5 0 0 1 2.1 2.1l-7.6 7.6-3 .9.9-3z"/>', 18), caret: di('<path d="M7 10l5 5 5-5"/>', 14), updown: di('<path d="M8 9l4-4 4 4M8 15l4 4 4-4"/>', 14),
  stop: di('<rect x="8" y="8" width="8" height="8" fill="currentColor"/>', 18), dots: di('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="2.6"/>', 18),
  up: di('<path d="M12 19V6M6 11l6-6 6 6"/>', 18), needs: di('<path d="M6 10a6 6 0 0 1 12 0c0 3.3.7 5 1.7 6.2a.9.9 0 0 1-.7 1.5H5a.9.9 0 0 1-.7-1.5C5.3 15 6 13.3 6 10z"/><path d="M10 20.5a2.3 2.3 0 0 0 4 0"/>', 18), chat: di('<path d="M6.8 4.5h10.4A2.8 2.8 0 0 1 20 7.3v6.4a2.8 2.8 0 0 1-2.8 2.8H9.6l-4 3.1A1 1 0 0 1 4 18.8V7.3a2.8 2.8 0 0 1 2.8-2.8z"/>', 16),
};
const shWide = () => matchMedia("(min-width:1024px)").matches;
const shKey = /Mac|iPhone|iPad/.test(navigator.platform || "") ? "⌘" : "Ctrl ";
const recTitle = (c) => c.title || "Brief · " + new Date(c.at).toLocaleDateString([], { month: "short", day: "numeric" });

/* Echo's conversations, for Recents: read once, and again after an answer (the owner's only) */
async function recLoad() { if (ACCESS !== "owner") return; try { D.convs = (await req("/api/echo/conversations")).conversations || []; } catch (e) { D.convs = D.convs || []; } recPaint(); }
const recHTML = () => (D.convs && D.convs.length ? `<div class="rech">Recents</div>${D.convs.map((c) => `<button class="rec1 ${c.open && TAB === "echohome" ? "on" : ""}" data-conv="${c.id}" title="${esc(recTitle(c))}">${esc(recTitle(c))}</button>`).join("")}` : "");
function recPaint() { const r = $("#recents"); if (r) { r.innerHTML = recHTML(); recWire(r); } }
const recWire = (r) => $$("[data-conv]", r).forEach((b) => b.onclick = () => ehOpenConv(+b.dataset.conv));

function sideHTML(badge) {
  const item = (k) => `<button class="nv ${TAB === k ? "on" : ""}" data-tab="${k}" title="${tabName(k)}" ${TAB === k ? 'aria-current="page"' : ""}>${NAVI[k] || ""}<span>${tabName(k)}</span>${badge(k)}</button>`;
  const groups = GROUPS.map(([g, ks]) => `<div class="grp">${g}</div>${ks.map(item).join("")}`).join("");
  const label = MORE || !SHUT ? "Close the sidebar" : "Open the sidebar";
  return `<aside class="side ${MORE ? "open" : ""}" aria-label="Admin sections">
    <div class="side-top"><button class="brand" data-tab="${ACCESS === "owner" ? "echohome" : "home"}" aria-label="LABS Admin"><img class="bwm" src="/labs-wordmark-ink.png" alt="LABS"> Admin</button><button class="sib" id="sidetog" aria-label="${label}" title="${label}">${SI.side}</button></div>
    <div class="side-act">${ACCESS === "owner" ? `<button class="sa" id="ehnew" title="New conversation"><i>${SI.plus}</i><span>New conversation</span></button>` : ""}
      <button class="sa" id="gopen" title="Search">${SI.search}<span>Search</span><kbd>${shKey}K</kbd></button></div>
    <nav class="side-nav">${groups}<div id="recents">${recHTML()}</div></nav>
    <div class="side-ft"><button class="acct" id="acct" aria-haspopup="menu" aria-label="Your account">${av(ME)}<span><b>${esc(ME.displayName || ME.username)}</b><em>${ACCESS === "owner" ? "Owner" : "Mod"}</em></span>${SI.updown}</button></div></aside>`;
}
const tabName = (k) => (TABS.find(([id]) => id === k) || [k, k === "studio" ? "Studio" : "Admin"])[1];
function topHTML() {
  const echo = TAB === "echohome";
  return `<header class="top ${echo ? "echo" : ""}"><button class="sib ph" data-more aria-label="Menu">${SI.menu}</button><div class="top-t">${echo ? ehTitleHTML() : `<b class="ph" id="toptitle">${tabName(TAB)}</b>`}</div>
    <div class="top-r">${echo ? `${ehTopHTML()}<button class="sib ph" data-ehnew aria-label="New conversation" ${ehHasTalk() ? "" : "hidden"}>${SI.pen}</button>` : `<button class="sib ph" data-gopen aria-label="Search">${SI.search}</button>`}</div></header>`;
}
function shellWire() {
  $$("[data-more]").forEach((b) => b.onclick = () => { MORE = true; paint(); });
  $$("[data-more-x]").forEach((b) => b.onclick = shShut);
  const t = $("#sidetog"); if (t) t.onclick = shToggle;
  $$("#ehnew,[data-ehnew]").forEach((b) => b.onclick = () => ehNew());
  $$("#gopen,[data-gopen]").forEach((b) => b.onclick = openSearch);
  shTitle();
  const a = $("#acct"); if (a) a.onclick = () => shMenu(a, [
    { head: "@" + ME.username },
    { icon: document.documentElement.dataset.theme === "dark" ? I.sun : I.moon, label: document.documentElement.dataset.theme === "dark" ? "Light" : "Dark", run: shTheme },
    ...(ACCESS === "owner" ? [{ icon: NAVI.settings, label: "Settings", run: () => go("settings") }] : []),
    { icon: I.out, label: "Open the app", run: () => { location.href = "/"; } }]);
  const r = $("#recents"); if (r) recWire(r);
}
/* a phone's top bar names the page only once the page's own heading (the same words) has gone up behind it */
function shTitle() {
  const t = $("#toptitle"); if (!t) return;
  const h = $("#main .pg-hd h1"), same = h && h.textContent.trim() === t.textContent;
  t.classList.toggle("off", !!same && h.getBoundingClientRect().bottom > 56);
}
addEventListener("scroll", shTitle, { passive: true });
const shShut = () => { MORE = false; paint(); };
function shToggle() { if (!shWide()) return shShut(); SHUT = !SHUT; try { localStorage.setItem("tnl-admin-side", SHUT ? "shut" : "open"); } catch (e) {} paint(); }
function shTheme() { const th = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = th; try { localStorage.setItem("tnl-theme", th); } catch (e) {} paint(); }

/* a small menu on a button: { label, sub, icon, on, run } or { head }; Esc or a tap outside closes it */
function shMenu(btn, items) {
  const was = $(".shm"); if (was) { const same = was.dataset.for === btn.id; was.remove(); if (same) return; }
  const m = document.createElement("div"); m.className = "shm"; m.dataset.for = btn.id; m.setAttribute("role", "menu");
  m.innerHTML = items.map((x, i) => (x.head ? `<div class="shm-h">${esc(x.head)}</div>` : `<button role="menuitem" data-mi="${i}">${x.icon ? `<i>${x.icon}</i>` : ""}<span><b>${esc(x.label)}</b>${x.sub ? `<em>${esc(x.sub)}</em>` : ""}</span>${x.on ? I.check : ""}</button>`)).join("");
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight, below = r.bottom + 6 + h < innerHeight - 8;
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px"; m.style.top = Math.max(8, below ? r.bottom + 6 : r.top - 6 - h) + "px";
  const end = () => { m.remove(); removeEventListener("pointerdown", away, true); removeEventListener("keydown", key, true); };
  const away = (e) => { if (!m.contains(e.target) && !btn.contains(e.target)) end(); };
  const key = (e) => { const bs = $$("button", m), at = bs.indexOf(document.activeElement);
    if (e.key === "Escape") { e.stopPropagation(); end(); btn.isConnected && btn.focus(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); bs[(at + (e.key === "ArrowDown" ? 1 : bs.length - 1)) % bs.length].focus(); } };
  addEventListener("pointerdown", away, true); addEventListener("keydown", key, true);
  $$("[data-mi]", m).forEach((b) => b.onclick = () => { end(); items[+b.dataset.mi].run(); });
  const f = $("button", m); if (f) f.focus({ preventScroll: true });
}

/* Search: over the page, outside #app so a repaint underneath doesn't touch it; the finding is wireSearch() in 1-find.js */
function openSearch() {
  if ($("#pal")) return $("#gq").focus();
  if (MORE) shShut();
  const p = document.createElement("div"); p.id = "pal"; p.className = "pal";
  p.innerHTML = `<div class="gsrch" role="dialog" aria-modal="true" aria-label="Search"><div class="gsrch-i">${SI.search}<input id="gq" placeholder="Search LABS" value="" autocomplete="off" aria-label="Search the dashboard"><button class="sib" id="gx" aria-label="Close">${I.x}</button></div><div class="gres" id="gres" hidden></div></div>`;
  document.body.appendChild(p);
  p.onclick = (e) => { if (e.target === p) closeSearch(); }; $("#gx").onclick = closeSearch;
  GQ = ""; wireSearch(); $("#gq").focus();
}
function closeSearch() { GQ = ""; const p = $("#pal"); if (p) p.remove(); }
document.addEventListener("keydown", (e) => {
  if (!ME) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); $("#pal") ? closeSearch() : openSearch(); }
  else if ((e.metaKey || e.ctrlKey) && e.key === ".") { e.preventDefault(); shToggle(); }
  else if (e.key === "Escape" && MORE) shShut();
});
