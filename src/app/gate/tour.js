/* ── HOW LABS WORKS · v1.1 · 2026-10-25 ─────────────────────────────
   v1.1: the Market card says what's actually for sale — clothing, art and
   prints, the same words as the Market's own pitch ("you can't sell beats
   right now").
   "A better onboarding process for new members. Walk through all of the
   app's features and profile creation." After joining (photo → colour →
   bio → people) a new member swipes through what's here, one card per
   part of the app, and lands in the Showroom with the Get started list
   (app/gate/getstarted.js). ≡ on your profile → How LABS works opens
   the same cards any time (GATE="tour"). Swipe, tap Next, or ← →. */
const TOUR=[   // short, like Instagram's: what each place is, never how the ranking works (2026-10-18)
  {ic:()=>UI_IC.tabGrid,h:"The Showroom",p:()=>"See new work from every lab. Like, comment, and share."},
  {ic:()=>UI_IC.hash,h:"The labs",p:()=>`${LABS.map(l=>labMark(l.name)).join(" · ")}. Find your community and share your work.`},
  {ic:()=>UI_IC.plusSq,h:"Post your work",p:()=>"Tap + to share photos, videos, and songs, and tag your collaborators."},
  {ic:()=>UI_IC.tabShop,h:"The Market",p:()=>"Buy and sell work by creatives, including clothing, art, and prints."},
  {ic:()=>UI_IC.home,h:"Your profile",p:()=>`Your work and profile at ${location.host}/u/${esc(ME?ME.username:"you")}. Share it anywhere.`},
  {ic:()=>UI_IC.dm,h:"Messages",p:()=>"Message people, start group chats, and share posts."},
  {ic:()=>UI_IC.bell,h:"Notifications",p:()=>"See likes, comments, follows, and collabs."},
];
function tourHTML(G){
  const n=TOUR.length,i=Math.max(0,Math.min(n,G.ti||0)),last=i===n;
  const first=(ME&&ME.displayName||"").split(" ")[0];
  const card=last
    ?`<div class="tour-ic tour-me">${ME&&ME.avatarUrl?`<img src="${esc(ME.avatarUrl)}" alt="">`:GX_PERSON}</div>
      <h1 class="gx-h">${G.made?`Welcome to LABS${first?", "+esc(first):""}.`:"You're all set"}</h1>
      <p class="gx-p">${G.made&&G.made.mailSent&&!(ME&&ME.emailVerified)?`We sent a link to <b>${esc(G.f.email)}</b> to confirm your email. `:""}${G.made?"Find your Get started checklist in the Showroom.":"You can reopen this tour anytime from the menu on your profile."}</p>`
    :`<div class="tour-ic">${TOUR[i].ic()}</div><h1 class="gx-h">${esc(TOUR[i].h)}</h1><p class="gx-p">${TOUR[i].p()}</p>`;
  return `<div class="gate"><div class="gx gx-tour">
    <header class="gx-top">${i>0?`<button class="gx-ic" id="tourback" aria-label="Back">${GX_BACK}</button>`:"<span></span>"}
      ${last?"<span></span>":`<button class="gx-skip" id="tourskip">Skip</button>`}</header>
    <main class="gx-body center"><div class="tour-card" id="tourcard">${card}</div></main>
    <footer class="gx-foot tour-foot"><div class="tour-dots" aria-hidden="true">${TOUR.map((_,k)=>`<i class="${k===i?"on":""}"></i>`).join("")}<i class="${last?"on":""}"></i></div>
      <button class="gx-btn" id="tournext">${last?(G.made?"Start exploring":"Done"):"Next"}</button></footer>
  </div></div>`;
}
function tourDone(G){
  try{localStorage.setItem("tnl-toured","1")}catch(e){}
  if(G.leaving)return;G.leaving=true;   // one tap is enough: it waits on the Get started list and showed nothing (2026-11-15)
  if(G.made){gsMark("new");   // their Get started list's numbers first, so it's there as the Showroom opens
    gsLoad(true).finally(()=>{gateClose();if(!labNext()&&!evBackTo()){TAB="showroom";render()}setTimeout(maybeOfferInstall,600)});return}   // joined to vote: back to that piece (2026-11-15)
  gateClose();render();
}
function wireTour(G){
  const go=d=>{const k=(G.ti||0)+d;if(k<0)return;if(k>TOUR.length)return tourDone(G);G.ti=k;render()};
  const on=(s,fn)=>{const el=$(s);if(el)el.onclick=fn};
  on("#tournext",()=>go(1));on("#tourback",()=>go(-1));
  on("#tourskip",()=>{G.ti=TOUR.length;render()});
  const c=$("#tourcard");
  if(c){let x0=null;c.ontouchstart=e=>{x0=e.touches[0].clientX};
    c.ontouchend=e=>{if(x0==null)return;const dx=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(dx)>50)go(dx<0?1:-1)}}
  if(!TOURKEYS){TOURKEYS=true;document.addEventListener("keydown",e=>{const g=GFLOW;
    if(!g||g.step!=="tour"||!GATE)return;
    if(e.key==="ArrowRight"){e.preventDefault();$("#tournext")&&$("#tournext").click()}
    else if(e.key==="ArrowLeft"&&(g.ti||0)>0){e.preventDefault();g.ti--;render()}})}
}
const openTour=()=>{GATE="tour";render()};
