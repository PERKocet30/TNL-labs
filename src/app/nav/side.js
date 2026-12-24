/* THE SIDEBAR v1.0 — 2026-12-23 ("update the whole app to match Claude's user interface while still maintaining our design
   language"). One sidebar, laid out the way Claude's is: New post, Search, the sections, your chats, and you at the foot.
     · a computer: always there; it folds to a strip of icons (the button at its top, or ⌘.). ⌘K is Search.
     · a phone: it slides in from the left behind the menu button; the glass tab bar stays, because a thumb lives there.
   There is one of each real button. On a computer they are in the sidebar; on a phone the slide-in's rows carry
   data-side="<the real button>" — a tap closes the sidebar, then presses that one — so nothing is wired twice.
   Styles: app/styles/side.css. State: SIDEOPEN, SIDESHUT (app/state/state.js). */
const SD_I={
  fold:di('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9.5 4v16"/>',18),
  menu:di('<path d="M4 8h16M4 16h11"/>',20),
};
const sideKey=/Mac|iPhone|iPad/.test(typeof navigator!=="undefined"&&navigator.platform||"")?"⌘":"Ctrl ";
const SDREQ={at:0};
const sideBadge=n=>n?`<span class="badge">${n>9?"9+":n}</span>`:"";

function sideHTML(slide){
  const mine=!!(PROFILE&&ME&&PROFILE.user&&PROFILE.user.username===ME.username);
  const row=(sel,icon,label,o={})=>{
    const real=sel[0]==="#"?`id="${sel.slice(1)}"`:`data-tab="${sel}"`;
    return `<button class="sd ${o.cls||""} ${o.on?"on":""}" ${slide?`data-side="${sel[0]==="#"?sel:`.nav [data-tab=${sel}]`}"`:real} aria-label="${label}" title="${label}"><i>${icon}</i><span>${label}</span>${o.end||""}</button>`};
  const at=t=>TAB===t&&!PROFILE&&!PCOMPOSE&&!(slide&&DMOPENPANEL);
  return `<aside class="side" aria-label="Menu">
    <div class="sd-top"><img class="mark wm" src="/labs-wordmark.png" alt="LABS"><button class="sd-b" id="sidefold" aria-label="${slide?"Close the menu":SIDESHUT?"Open the sidebar":"Fold the sidebar"}">${SD_I.fold}</button></div>
    <div class="sd-act">${row("post",UI_IC.navPost,"New post",{cls:"sd-new",on:!!PCOMPOSE})}
      ${row("#searchBtn",UI_IC.search,"Search",{end:slide?"":`<kbd>${sideKey}K</kbd>`})}</div>
    <nav class="sd-nav">${row("showroom",UI_IC.navShowroom,"Showroom",{on:at("showroom")})}
      ${row("labs",UI_IC.navLabs,"Labs",{on:at("labs")})}
      ${SITE.marketOpen!==false?row("market",UI_IC.navMarket,"Market",{on:at("market")}):""}
      ${ME?row("#dmBtn",UI_IC.dm,"Messages",{on:DMOPENPANEL,end:sideBadge(DMUNREAD)})+row("#notifBtn",UI_IC.bell,"Notifications",{on:NOTIFOPEN,end:sideBadge(UNREAD)}):""}
      <div id="sdchats">${sdChatsHTML()}</div></nav>
    ${ME?`<div class="sd-ft"><button class="sd sd-me ${mine&&!PCOMPOSE?"on":""}" ${slide?`data-side=".nav [data-tab=profile]"`:`data-tab="profile"`} aria-label="Profile" title="Your profile">${avHTML(ME,"sm")}<span><b>${esc(ME.displayName||ME.username)}</b><em>@${esc(ME.username)}</em></span></button>
      <button class="sd-b" id="sdmenu" aria-label="Settings" title="Settings">${DI.more}</button></div>`
    :`<div class="sd-ft sd-guest"><button class="btn green" id="joinBtn">Sign up</button><button class="btn ghost" id="loginBtn">Log in</button>
      <button class="sd-b" data-theme-set="${THEME==="light"?"dark":"light"}" aria-label="${THEME==="light"?"Switch to night":"Switch to day"}">${THEME==="light"?UI_IC.moon:UI_IC.sun}</button></div>`}</aside>`;
}
const slideHTML=()=>`<div class="sd-bg" id="sdbg" role="dialog" aria-modal="true" aria-label="Menu">${sideHTML(true)}</div>`;

/* your chats, newest first: names only, never a line of what was said */
function sdChatsHTML(){
  const l=ME&&INBOX?INBOX.threads.slice(0,12):[];
  return l.length?`<div class="sd-h">Chats</div>${l.map(c=>`<button class="sd sd-chat ${DMOPENPANEL&&CHAT&&CHAT.id===c.id?"on":""}" data-schat="${c.id}" title="${esc(chatTitle(c))}"><span>${esc(chatTitle(c))}</span>${c.unread?`<em class="sd-dot" aria-label="Unread"></em>`:""}</button>`).join("")}`:"";
}
function sdPaint(){
  const b=$("#sdchats");if(!b)return;
  b.innerHTML=sdChatsHTML();sdWireChats(b);
}
function sdWireChats(b){b.querySelectorAll("[data-schat]").forEach(x=>x.onclick=async()=>{
  const id=+x.dataset.schat;
  if(PCOMPOSE&&!await pcLeave())return;
  if(SIDEOPEN||PCOMPOSE){SIDEOPEN=false;render()}
  if(!DMOPENPANEL)openMessages();
  openChat(id)})}
/* read once when the sidebar is first up; live.js reads again when a message lands */
function sdLoad(){
  if(!ME||INBOX||!(isWide()||SIDEOPEN)||Date.now()-SDREQ.at<30000)return;
  SDREQ.at=Date.now();loadInbox();
}
function sdFold(){
  if(!isWide()){SIDEOPEN=false;return render()}
  SIDESHUT=!SIDESHUT;try{localStorage.setItem("tnl-side",SIDESHUT?"shut":"open")}catch(e){}
  render();if(DMOPENPANEL)paintLayer();
}
function wireSide(){
  document.body.classList.toggle("side-shut",SIDESHUT&&isWide());
  const o=$("#sideopen");if(o)o.onclick=()=>{SIDEOPEN=true;render()};
  const f=$("#sidefold");if(f)f.onclick=sdFold;
  const bg=$("#sdbg");if(bg)bg.onclick=e=>{if(e.target===bg){SIDEOPEN=false;render()}};
  document.querySelectorAll("[data-side]").forEach(b=>b.onclick=()=>{SIDEOPEN=false;render();const r=document.querySelector(b.dataset.side);if(r)r.click()});
  const m=$("#sdmenu");if(m)m.onclick=()=>{if(SIDEOPEN){SIDEOPEN=false;render()}myMenu()};
  const c=$("#sdchats");if(c)sdWireChats(c);
  sdLoad();
}
document.addEventListener("keydown",e=>{
  if(GATE||ENTER)return;
  if(e.key==="Escape"&&SIDEOPEN){SIDEOPEN=false;return render()}
  if(!(e.metaKey||e.ctrlKey)||PCOMPOSE||EDITING)return;
  if(e.key.toLowerCase()==="k"){const s=$("#searchBtn");if(s&&!SEARCHOPEN){e.preventDefault();s.click()}}
  else if(e.key==="."&&isWide()){e.preventDefault();sdFold()}
});
