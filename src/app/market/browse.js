/* ── MARKET · v3.0 — 2026-12-23 ("Remake the market": laid out the way Claude lays out a screen, in LABS' own look) ──
   One head for the Market's three places — Browse · Saved · Orders, one soft switch — with Share, your bag and Sell.
   Browse: one search box with the filters inside it, the categories as a row, then the pieces: the picture, what it is,
   the price, who makes it. The order sits behind one quiet word (Newest). What you're filtering by shows as chips you
   take off with a tap. The listing itself is app/market/listing.js; selling is app/market/sell-walk.js.
   (marketHTML and the card moved here from app/music/tracks.js, where they had been living.) */
const MK_FILT=`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/></svg>`;
const MK_SORT=[["new","Newest"],["low","Price: low to high"],["high","Price: high to low"],["liked","Most saved"]];
const MK_TYPES=[["brand","Brands"],["vintage","Vintage"],["custom","One of one"]];
const MK_RANGE=[["0-25","Under $25"],["25-50","$25–50"],["50-100","$50–100"],["100-","$100+"]];
const mkSort=()=>(MK_SORT.find(([k])=>k===(MKTFILT.sort||"new"))||MK_SORT[0])[1];
/* what the grid under it is */
const mkTitle=()=>MKTFILT.q?`Results for “${MKTFILT.q}”`:MKTFILT.category?catLabel(MKTFILT.category):MKTFILT.type?(MK_TYPES.find(([k])=>k===MKTFILT.type)||["",""])[1]:"All pieces";
const mkOn=()=>[MKTFILT.size&&["size",MKTFILT.size],MKTFILT.type&&["type",(MK_TYPES.find(([k])=>k===MKTFILT.type)||["",MKTFILT.type])[1]],MKTFILT.condition&&["condition",MKTFILT.condition],
  MKTFILT.range&&["range",(MK_RANGE.find(([k])=>k===MKTFILT.range)||["",MKTFILT.range])[1]]].filter(Boolean);
function mktHead(on){
  return `${screenHead({title:"Market",sub:MARKET_PITCH,actions:[shareBtnHTML(`id="mktshare" aria-label="Share the Market"`),bagBtnHTML(),`<button class="btn sm shop-sell" data-mv="sell">Sell</button>`]})}
      ${tabsHTML([["browse","Browse"],["saved","Saved"],["orders","Orders"]],on,"data-mv","mk-tabs")}`;
}
function marketHTML(){
  if(MKTVIEW==="sell"||MKTVIEW==="edit")return sellHTML();
  if(MKTVIEW==="orders")return ordersHTML();
  if(MKTVIEW==="confirmed")return orderDoneHTML();   // app/market/order-done
  if(MKTVIEW==="saved")return savedHTML();
  if(MKTVIEW==="detail")return detailHTML();
  if(MKTVIEW==="bag")return bagHTML();
  const on=mkOn();
  const row=(name,attr,cur,list)=>`<div class="mk-f"><b>${name}</b><div class="fchips">${list.map(([v,t])=>`<button class="chip sm ${(cur||"")===v?"on":""}" ${attr}="${esc(v)}">${esc(t)}</button>`).join("")}</div></div>`;
  return `<div class="scroll" id="mktscroll">
    <div class="shop-head">
      ${mktHead("browse")}
      <div class="shop-search"><label class="shop-qwrap">${UI_IC.search}<input class="shop-q" id="mktq" type="search" aria-label="Search the market" placeholder="Search pieces and brands" value="${esc(MKTFILT.q||"")}" autocomplete="off" enterkeyhint="search"></label>
        <button class="shop-filt ${MKTFILTOPEN||on.length?"on":""}" id="mktfiltbtn" aria-label="Filters" aria-expanded="${!!MKTFILTOPEN}">${MK_FILT}${on.length?`<span>${on.length}</span>`:""}</button></div>
      <div class="shop-cats fchips">
        <button class="chip ${!MKTFILT.category?"on":""}" data-cat="">All</button>
        ${MKTMETA.categories.map(c=>`<button class="chip ${MKTFILT.category===c?"on":""}" data-cat="${esc(c)}">${esc(catLabel(c))}</button>`).join("")}
      </div>
      ${MKTFILTOPEN?`<div class="shop-adv">
        ${row("Made by","data-mtype",MKTFILT.type,[["","Anyone"],...MK_TYPES])}
        ${(MKTMETA.sizes&&MKTMETA.sizes.length)?row("Size","data-size",MKTFILT.size,[["","Any"],...MKTMETA.sizes.map(z=>[z,z])]):""}
        ${row("Condition","data-cond",MKTFILT.condition,[["","Any"],...(MKTMETA.conditions||[]).map(c=>[c,c])])}
        ${row("Price","data-range",MKTFILT.range,[["","Any"],...MK_RANGE])}
      </div>`:""}
      <div class="mk-bar"><h3 id="mkttitle">${esc(mkTitle())}</h3><button class="mk-sort" id="mktsort">${esc(mkSort())}${MK_DOWN}</button></div>
      ${on.length?`<div class="fchips mk-on">${on.map(([k,t])=>`<button class="chip" data-mkoff="${k}" aria-label="Remove ${esc(t)}">${esc(t)}${PC_X}</button>`).join("")}<button class="clearf" id="clearfilt">Clear all</button></div>`:""}
    </div>
    <div class="mkt-grid" id="mktgrid">${mktGridHTML()}</div>
    <div id="mktrecent">${recentHTML()}</div>
    <div class="mktfoot dim"><a href="/policies" target="_blank" rel="noopener">Shipping &amp; returns</a><a href="/terms" target="_blank" rel="noopener">Terms</a><a href="/privacy" target="_blank" rel="noopener">Privacy</a><a href="/contact" target="_blank" rel="noopener">Contact</a>${MKTMETA.legalName?`<span>© ${new Date().getFullYear()} ${esc(MKTMETA.legalName)}</span>`:""}</div>
  </div>`}
const MK_DOWN=`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
const mktGridHTML=()=>!MKT?skel("tiles"):MKT.length?MKT.map(mktCardHTML).join(""):`<div class="empty">${mkOn().length||MKTFILT.q||MKTFILT.category?"Nothing matches yet.":"Nothing listed yet."}</div>`;
function wireMktBrowse(){
  const so=$("#mktsort");if(so)so.onclick=()=>openMenu({react:false,actions:MK_SORT.map(([k,t])=>({icon:(MKTFILT.sort||"new")===k?DI.check:`<span class="mk-noic"></span>`,label:t,run:()=>{MKTFILT.sort=k;loadMarket().then(render)}}))});
  document.querySelectorAll("[data-mkoff]").forEach(b=>b.onclick=()=>{const k=b.dataset.mkoff;MKTFILT[k]=undefined;if(k==="range")MKTFILT.min=MKTFILT.max=undefined;loadMarket().then(render)});
}

function mktCardHTML(l){
  if(l.kind==="loop")return `<button class="mcard loop" data-mopen="${l.id}">
    <div class="mloop">
      <div class="mloop-ic">${UI_IC.music}</div>
      ${l.isFree?`<span class="freetag">Free</span>`:""}
      ${l.bpm?`<span class="bpmtag mono">${l.bpm} BPM${l.musicalKey?" · "+esc(l.musicalKey):""}</span>`:""}
    </div>
    <div class="mbody">
      <div class="mtitle">${esc(l.title)}</div>
      <div class="mprice">${l.isFree?"Free":money(l.price)}</div>
      <div class="dim mloop-by">@${esc(l.seller.username)}</div>
    </div>
  </button>`;return `<div class="mcard" data-mopen="${l.id}">
  <div class="mimgwrap"><img class="mimg" src="${esc(l.images[0]||"")}" alt="${esc(l.title)}" loading="lazy">
    ${l.status==="sold"?`<div class="soldtag">SOLD</div>`: l.wasPrice?`<span class="mdrop">${l.sale?"Sale":"Price drop"}</span>`:""}
    ${(()=>{const s=(l.variants||[]).length?[...new Set(l.variants.filter(v=>v.qty>0&&v.size).map(v=>v.size))]:[l.size].filter(Boolean);
      return s.length?`<span class="msize">${esc(s.length>3?s[0]+"–"+s[s.length-1]:s.join(" · "))}</span>`:""})()}
    <button class="mlike ${l.likedByMe?"on":""}" data-mlike="${l.id}">${MK_HEART(l.likedByMe)}${l.likeCount?" "+l.likeCount:""}</button>
  </div>
  <div class="mbody">
    <div class="mtitle">${esc(l.title)}</div>
    <div class="mprice">${money(l.price)}${priceHTML(l)}</div>
    <div class="mtype">${esc([sellTypeTag(l),(l.sellType==="brand"&&l.brand)||l.seller.displayName||l.seller.username].filter(Boolean).join(" · "))}</div>
  </div>
</div>`}

