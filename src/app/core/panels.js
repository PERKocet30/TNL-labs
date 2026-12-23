/* Every [data-u] on screen becomes a tappable profile link. This has to be
   callable from ANY code path that injects HTML — search results, feeds,
   comments, the DM list. It used to live inside wireFeed() only, which is
   why searching for someone and tapping their name did nothing: the search
   panel repaints itself and never called wireFeed. */
function wireProfileLinks(root){
  (root||document).querySelectorAll("[data-u]").forEach(el=>{
    if(el.dataset.uBound)return;          // don't stack listeners on repaint
    el.dataset.uBound="1";
    el.onclick=e=>{e.stopPropagation();openProfile(el.dataset.u)};
  });
}

function wirePanels(){
  wireProfileLinks();
  // notifications
  const npb=$("#npbg");if(npb)npb.onclick=e=>{if(e.target===npb){NOTIFOPEN=false;render()}};
  const npx=$("#npx");if(npx)npx.onclick=()=>{NOTIFOPEN=false;render()};
  wireNotifs();   // each row lands on what it's about (app/notifications/notifs.js)

  // search
  const sbg=$("#sbg");if(sbg)sbg.onclick=e=>{if(e.target===sbg){SEARCHOPEN=false;render()}};
  const sx=$("#sx");if(sx)sx.onclick=()=>{SEARCHOPEN=false;render()};
  const sq=$("#sq");if(sq){let t=null;sq.oninput=()=>{
    SEARCHQ=sq.value;clearTimeout(t);
    if(!SEARCHQ.trim()&&!SEARCHROLE){SEARCHRES=null;SEARCHING=false;return renderSearchOnly()}
    SEARCHING=true;renderSearchOnly();
    t=setTimeout(async()=>{
      const mine=SEARCHQ;
      try{const r=await api.search(SEARCHQ,SEARCHROLE);
        if(mine!==SEARCHQ)return;            // a newer keystroke won
        SEARCHRES=r;SEARCHING=false;renderSearchOnly();
      }catch(e){SEARCHING=false;renderSearchOnly()}
    },250)}}
  document.querySelectorAll("[data-sr]").forEach(b=>b.onclick=async()=>{
    SEARCHROLE=SEARCHROLE===b.dataset.sr?"":b.dataset.sr;
    SEARCHING=true;renderSearchOnly();
    try{SEARCHRES=await api.search(SEARCHQ,SEARCHROLE)}catch(e){}
    SEARCHING=false;renderSearchOnly()});
}
function renderSearchOnly(){
  const c=document.querySelector("#sbg .sheetc");if(!c)return;
  const val=$("#sq")?.value||"";
  c.innerHTML=searchPanelHTML().replace(/^<div class="sheet" id="sbg"><div class="sheetc">/,"").replace(/<\/div><\/div>$/,"");
  const sq=$("#sq");if(sq){sq.value=val;sq.focus();sq.setSelectionRange(val.length,val.length)}
  wirePanels();
}

/* THE STUDIO (v2, 2026-12-23): public/studio/*.js + studio.css, a multitrack studio over the whole
   screen. Loaded on first use, in order; most visits never open it.
   Admin → Settings → Studio. Off (the default) hides it from members; an admin still sees its button in
   // Music, to try it first. */
const studioOn=()=>SITE.studioOpen===true||!!(ME&&ME.isAdmin);
const STUDIO_V="?v=1.0",STUDIO_PARTS=["1-dsp","3-sounds","4-model","5-engine","7-record","8-app","9-timeline","10-sheets","11-notes"];
function ensureStudio(){
  if(window.TNLStudio)return Promise.resolve();
  if(!STUDIOLOAD){
    window.LABS_STUDIO_V=STUDIO_V;
    const put=(tag,at)=>new Promise((ok,no)=>{const e=document.createElement(tag);Object.assign(e,at);e.onload=ok;e.onerror=()=>no(new Error("studio didn't load"));document.head.appendChild(e)});
    const css=put("link",{rel:"stylesheet",href:"/studio/studio.css"+STUDIO_V});
    STUDIOLOAD=Promise.all([css,...STUDIO_PARTS.map(f=>put("script",{src:"/studio/"+f+".js"+STUDIO_V,async:false}))]).catch(e=>{STUDIOLOAD=null;throw e});
  }
  return STUDIOLOAD;
}
function withStudio(fn){ensureStudio().then(fn,()=>toast("Couldn't load the Studio. Check your connection."))}

/* The Studio lays itself over the page (#labs-studio, outside #app), so a repaint underneath never touches it. */
function mountStudio(){
  const el=$("#studiomount");
  if(!el)return;
  if(!window.TNLStudio)return withStudio(()=>{if($("#studiomount"))mountStudio()});
  if(AUDIO&&!AUDIO.paused)AUDIO.pause();
  TNLStudio.mount(el,{
    api,toast,user:myName(),inapp:!!INAPP,
    confirm:uiConfirm,prompt:uiPrompt,
    colors:Object.values(ACCENTS).filter(a=>!a.legacy&&!a.neutral).map(a=>a.hex),ink:onAccent,
    upload:async b=>(await uploadStream(b)).url,
    close:()=>navBack(()=>{TAB="labs";try{openLab("culture")}catch(e){}}),
    join:()=>needAccount("Join to save and publish your music."),
    /* out of the Studio and into // Music, with the new song's name and cover sheet open */
    published:t=>{TNLStudio.unmount();TAB="labs";openLab("culture","work");TRACKS=null;TRKEDIT={id:t.id,title:t.title,artworkUrl:t.artworkUrl||"",busy:false,fresh:true};render();toast("Published")},
    // what gets used, never the audio (studio_events, db.js)
    event:(kind,d)=>{ if(!ME)return;
      req("/api/studio/event",{method:"POST",body:{kind,...d}}).catch(()=>{}) },
  });
}

/* Autoplay, the way a feed should do it: muted when it scrolls into view,
   paused the moment it leaves. Muted is not a style choice — browsers block
   autoplay WITH sound, so an unmuted autoplay simply never starts.

   One observer, rebuilt each render (the DOM is replaced wholesale), and
   disconnected first so observers don't pile up on every repaint. */
/* Carousels. CSS scroll-snap does the swiping — no library, no drag maths,
   and it inherits momentum scrolling for free. This just keeps the dots and
   the counter honest about where you are. */
