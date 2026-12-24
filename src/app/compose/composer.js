/* v2026-12-23: remade ("Remake the post composer", laid out the way Claude asks for a message) — one screen, one round box: your pictures, your words, + and the lab at its foot, Post at its corner. What else a post can carry is a row of pills under it; Preview, Story and Advanced wait under More. A computer shows the work large beside the box. New post and Edit post are the same page. */
/* v2026-11-15: two screens — your work, then a line and Post (a big Post at the bottom too). People, music, products, location, Story and Advanced fold under "Add more" (open by itself when anything in it is set); "+ Add a lab" opens the lab & #tags screen (app/compose/composer-walk). */
/* v2026-11-05 (later): the video bar's words come from pcVidText (app/compose/post-mixed) — the size, and "making it 1080p" after 100% for a big one. */
/* v2026-11-05 (latest): while iOS gets a picked video ready, the work area says "Preparing your files…" (c.picking, app/media/pick onWait) instead of sitting empty.
/* v2026-11-05 (later): a new post walks you through it — your work → where it belongs → caption & details (app/compose/composer-walk); this page is the last step.
/* v2026-11-05: tapping Post counts the post flow as done — it posts after the screen closes, so Echo's flows showed every post as abandoned. */
/* v2026-11-04: the photo picker opens from pickFiles (app/media/pick) — an input outside the screen, so a repaint while it's up can't lose what you chose (iPhone). */
/* v2026-10-29: Edit opens this page on the post — "Edit info" · Done (app/compose/post-edit).
/* v2026-10-25: pick which part of the song plays — the bar under the picked song (pcPartHTML/pcPartWire, app/compose/preview).
/* v2026-10-25: a photo takes its place in the strip the moment it's picked and uploads land into it, two at a time (pcAddPhotos, app/compose/queue); a drag the phone turns into a scroll reorders nothing.
/* v2026-10-21 (later the same day): tag people on the picture, Preview, Share to your Story, Advanced settings — app/compose/composer-ig.js. Posting to · Your profile · + Add a lab (one post, one place list; Share is for sending out). v2026-10-20: the bar is the kit's formHead */
/* ── POST CREATOR · v2.4 · 2026-10-13 (v2.4: ▶ to listen before you pick a song; v2.3: your songs first in Add music; v2 2026-09-28; v2.1: your labs first in Share to a lab; v2.2: upload a song from here, and its cover is the post's picture when there are no photos) ────────────────────────────────
   One page: the work large at the
   top (swipe it, reorder it, see each upload land), the caption with
   @mentions, then three rows — invite collaborators, add music, share to a
   lab. Posts go to your profile (channel "profile"); picking a lab posts
   into that channel instead, so it shows in the room too. Collaborator
   invites go out the moment the post exists. */
const PC_CHEV=`<svg class="pc-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`;
const PC_X=`<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
const PC_PICK=`<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M3.5 15.5l5-5 4 4 2.5-2.5 5.5 5.5"/><circle cx="15.5" cy="9.5" r="1.25"/></svg>`;
/* Frame timing with a fallback — boot.test renders in a DOM without it. */
const pcRaf=f=>(typeof requestAnimationFrame==="function"?requestAnimationFrame(f):setTimeout(f,16));
const pcCaf=h=>(typeof cancelAnimationFrame==="function"?cancelAnimationFrame(h):clearTimeout(h));
/* Share is ready as soon as there's something to post — photos still
   uploading finish in the background (app/compose/queue.js). */
const pcCan=c=>!!((c.body||"").trim()||c.imgs.length||c.vid||c.upN||c.vidbusy||pcCover(c))&&!c.busy&&!c.musup;
/* A song with a cover and no photos or video: the cover is the picture. */
const pcCover=c=>!c.imgs.length&&!c.upN&&!c.vid&&!c.vidbusy&&c.track&&c.track.artworkUrl||"";
const PC_EDIT=`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 19.5l1-4L16 5a2.1 2.1 0 0 1 3 3L8.5 18.5zM14.2 6.8l3 3"/></svg>`;
const PC_TAG=`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/></svg>`;
const PC_PIN=`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>`;

/* the pictures, as cards in the writing box (a phone) or under the big one (a computer): hold and drag to reorder */
function pcTilesHTML(c,wide){
  return `<div class="pc-strip${c.imgs.length===1&&!c.upN?" one":""}">
      ${c.imgs.map((im,i)=>{const can=!c.edit&&!im.gif&&!im.busy&&!im.video;
        return `<div class="pc-th ${i===c.idx?"on":""}${im.busy?" pc-busy":""}" ${c.edit?"":`data-pci="${i}"`}><button class="pc-thb" data-pcgo="${i}"${!wide&&can?` data-pctap`:""} aria-label="${im.video||im.isv?"Video":"Photo"} ${i+1}"><img src="${esc(wide?im.thumb:im.url||im.thumb)}" alt="" draggable="false">${pcVidMark(im)}</button>
        ${im.busy?`<span class="spin"></span>`:c.edit?"":`<button class="pc-rm sm" data-pcrm="${i}" aria-label="Remove photo">${PC_X}</button>`}
        ${!wide&&can?`<button class="pc-the" data-pcedit="${i}" aria-label="Edit photo">${PC_EDIT}</button>`:""}</div>`}).join("")}
    </div>`;
}
function pcomposeHTML(){
  const c=PCOMPOSE; c.collabs=c.collabs||[]; c.idx=Math.min(c.idx||0,Math.max(0,c.imgs.length-1));
  if(!c.edit&&pcwStep(c)==="place")return pcwHTML(c);   // the lab & #tags (app/compose/composer-walk)
  const wide=isWide();   // a computer: the work large on the left, the box on the right. A phone: everything in the box
  let media="";
  if(c.edit)media=c.vid||wide||c.tagMode?pceMediaHTML(c):c.imgs.length?pcTilesHTML(c,false):"";   // Edit post: the work as posted (app/compose/post-edit)
  else if(c.picking)media=`<div class="pc-stage pc-busy pc-getting" role="status" aria-live="polite"><span class="spin"></span>
      <span class="pc-gt">Preparing your files…</span>
      <span class="dim pc-keep">This can take a moment</span>
      <button type="button" class="btn sm ghost" id="pcpickstop">Stop</button></div>`;
  else if(c.vidbusy)media=`<div class="pc-stage pc-busy"><span class="spin"></span>
      <div class="pc-prog"><i id="pcvidbar" style="width:${Math.round((c.vidprog||0)*100)}%"></i></div>
      <span class="dim" id="pcvidprog">${esc(pcVidText(c.vidprog,c.vidsize))}</span>
      <span class="dim pc-keep">Keep LABS open until this finishes</span></div>`;
  else if(c.vid){const ve=c.vedit||{},r=VRATIO[ve.ratio];
    media=`<div class="pc-stage"><video id="pcvid" class="${r?"vfill":""}" src="${esc(c.vid.url)}#t=${((ve.start||0)/1000||.1).toFixed(2)}"${c.cover?` poster="${esc(c.cover)}"`:""}${r?` style="aspect-ratio:${r}"`:""} playsinline ${ve.muted?"muted ":""}controls preload="metadata"></video>
      <button class="pc-rm" data-pcvidrm aria-label="Remove video">${PC_X}</button>
      <button class="pc-edit pc-edit-top" data-pcvedit aria-label="Edit video">${PC_EDIT}<span>Edit</span></button></div>`}
  else if(c.imgs.length||c.upN)media=`${wide||c.tagMode?`
    <div class="pc-stage">
      <div class="pc-track ${c.tagMode?"tagging":""}" id="pctrack">${c.imgs.map((im,i)=>`<div class="pc-slide"><img src="${esc(im.url||im.thumb)}" alt="">${pcVidMark(im)}${pcPinsHTML(c,i)}</div>`).join("")}
        ${c.upN&&!c.imgs.length?`<div class="pc-slide pc-busy"><span class="spin"></span></div>`:""}</div>
      ${c.imgs.length>1?`<span class="pc-count" id="pccount">${c.idx+1}/${c.imgs.length}</span>`:""}
      ${wide&&c.imgs.length&&!(c.imgs[c.idx]||{}).gif&&!(c.imgs[c.idx]||{}).busy&&!(c.imgs[c.idx]||{}).video?`<button class="pc-edit" data-pcedit aria-label="Edit photo">${PC_EDIT}<span>Edit</span></button>`:""}
    </div>`:""}${c.tagMode&&!wide?"":pcTilesHTML(c,wide)}`;
  else if(pcCover(c))media=`<div class="pc-stage"><img class="pc-cov" src="${esc(pcCover(c))}" alt="${esc(c.track.title)} — cover"><span class="pc-covtag">${UI_IC.music} Song cover</span></div>`;
  else media=`<button type="button" class="pc-pick" data-pcpick>${PC_PICK}<b>Add photos or video</b><span>Up to 10 in one post</span></button>`;
  const tags=c.tags||[],prods=c.products||[];
  const canAdd=!c.edit&&!c.vid&&!c.vidbusy&&!c.picking&&c.imgs.length<10;
  /* Every post lives on your profile; a lab is where people also see it. One lab, taken out with its ×
     (the one you're standing in comes already picked). */
  const to=`<span class="pc-to" id="pcto">${c.ch?`<span class="pc-chip pc-labchip"><button class="pc-labn" id="pclab" aria-label="Change lab"><i class="lg">//</i>${esc(c.ch.lab)}</button><button data-pclabrm aria-label="Take it out of ${esc(c.ch.lab)}">${PC_X}</button></span>`
        :`<button class="pc-chip pc-add2" id="pclab"><i class="lg">//</i><span>Add a lab</span></button>`}</span>`;
  const pill=(attrs,ic,label,v,on)=>`<button type="button" class="pc-pill${on?" on":""}" ${attrs}>${ic}<span>${label}</span>${v?`<span class="pc-v">${v}</span>`:""}</button>`;
  const more=c.more||c.storyAfter||c.commentsOff||c.hideLikes||c.alt;
  const box=`<div class="pc-box">
      ${wide?"":media?`<div class="pc-media">${media}</div>`:""}
      <textarea class="pc-ta" id="pcbody" rows="3" maxlength="${PC_CAP_MAX}" placeholder="${c.edit?"Write a caption":"Say something about it. Use #tags so people find it"}">${esc(c.body||"")}</textarea>
      <div class="pc-ment" id="pcment" hidden></div>${pcCapCountHTML(c)}
      <div class="pc-bar">${canAdd?`<button type="button" class="pc-plus" data-pcpick aria-label="Add photos or videos">${UI_IC.plus}</button>`:""}${to}
        <button class="btn pc-go" id="pcgo" ${pcCan(c)?"":"disabled"}>${c.edit?(c.busy?"Saving…":"Save"):(c.busy?"Posting…":"Post")}</button></div>
    </div>`;
  return `<div class="pcmp-ov" id="pcov"><div class="pc${c.edit?" pce":""}${media?"":" pc-nomedia"}" role="dialog" aria-label="${c.edit?"Edit post":"New post"}">
    ${pcwHead(c)}
    <div class="pc-body">${wide&&media?`<div class="pc-media">${media}</div>`:""}<div class="pc-side">
      ${box}
      <div class="pc-pills">
        ${c.vid&&!c.edit?pill('id="pcved"',PC_EDIT,"Edit video",vedSummary(c.vedit))+pill('id="pccov"',c.cover?`<img class="pc-covth" src="${esc(c.cover)}" alt="">`:PC_PICK.replace(/40/g,"22"),"Cover",c.cover?"":"First frame"):""}
        ${c.track?"":pill("data-pcmusadd",UI_IC.music,"Music","",c.pick)}
        ${pill('id="pctag"',PC_TAG,"Tag people",tags.length||"",c.tagMode||tags.length)}
        ${pill('id="pccollab"',IG_COLLAB,"Collaborators",c.collabs.length||"",c.collabs.length)}
        ${pill('id="pcshop"',UI_IC.navMarket,"Products",prods.length||"",prods.length)}
        ${c.location?"":pill('id="pcloc"',PC_PIN,"Location")}
        ${pill(`id="pcmore" aria-expanded="${!!more}"`,DI.more,"More","",more)}
      </div>
      ${c.track?`<div class="pc-set"><div class="pc-opt pc-on"><button class="pc-ic pc-pp" data-pcmusplay aria-label="${pcPvOn(c.track.id)?"Pause":"Play"}">${pcPvOn(c.track.id)?DI.pause:DI.play}</button>
            <span class="pc-l"><b>${esc(c.track.title)}</b><span class="dim">@${esc(c.track.by.username)}</span></span>
            <button class="pc-x" data-pcmusrm aria-label="Remove music">${PC_X}</button></div>${pcPartHTML(c)}</div>`:""}
      ${c.musup?`<div class="pc-mus"><div class="pcmus-up busy"><span class="spin"></span><b>Uploading your song…</b></div></div>`:""}
      ${c.pick&&!c.musup?`<div class="pc-mus"><label class="pcmus-up" id="pcmusup" role="button" tabindex="0"><span class="pc-ic">${UI_IC.plus}</span><span class="pc-l"><b>Upload audio</b><span class="dim">Add a title and cover next</span></span></label>
          <input class="pc-q" id="pcmusq" placeholder="Search tracks or artists" value="${esc(c.q||"")}">
          <div class="pcmus-list">${pcmusRowsHTML(c.list,!!(c.q&&c.q.trim()))}</div></div>`:""}
      ${tags.length||c.collabs.length||prods.length||c.location?`<div class="pc-chips">${c.collabs.map((u,i)=>`<span class="pc-chip">${avHTML(u,"")}@${esc(u.username)}<span class="dim">invited</span>
          <button data-pccrm="${i}" aria-label="Remove">${PC_X}</button></span>`).join("")}${tags.map((u,i)=>`<span class="pc-chip">${avHTML(u,"")}@${esc(u.username)}${u.x!=null?`<span class="dim">on the photo</span>`:""}
          <button data-pctrm="${i}" aria-label="Remove">${PC_X}</button></span>`).join("")}${prods.map((l,i)=>`<span class="pc-chip pc-prod"><img src="${esc(l.images[0]||"")}" alt="">${esc(l.title)} · ${money(l.price)}
          <button data-pcprm="${i}" aria-label="Remove">${PC_X}</button></span>`).join("")}${c.location?`<span class="pc-chip pc-locchip"><button class="pc-labn" id="pcloc">${PC_PIN}${esc(c.location)}</button><button data-pclocx aria-label="Remove location">${PC_X}</button></span>`:""}</div>`:""}
      ${more?`<div class="pc-opts">${pcIgRowsHTML(c)}</div>`:""}
    </div></div>
  </div></div>`;
}

/* Picker rows, extracted so the search box can repaint just the list without
   a full render() stealing the keyboard mid-word. */
function pcmusRowsHTML(list,searching){
  if(!list)return `${skel()}`;
  if(!list.length)return searching
    ?`<div class="empty">No results</div>`
    :`<div class="empty">No tracks yet<br>Upload one to get started.</div>`;
  if(!searching)list=[...list].sort((a,b)=>(b.by.username===myName())-(a.by.username===myName()));   // your songs first (2026-10-11)
  return list.map(t=>`<div class="pcmus-row" data-pcmuspick="${t.id}"><div class="trk-art">${t.artworkUrl?`<img src="${esc(t.artworkUrl)}" alt="">`:DI.music}</div><div class="pcmus-meta"><div class="pcmus-t">${esc(t.title)}</div><div class="dim">@${esc(t.by.username)}${t.durationMs?" · "+mmss(t.durationMs):""}</div></div>${pcPrevBtn(t)}</div>`).join("");   // ▶ listens first (app/compose/preview.js)
}

function wirePCompose(){
  const ov=$("#pcov");if(!ov){if(PED&&!PCOMPOSE)pedClose();pcPrevStop();return}const c=PCOMPOSE;
  const syncGo=()=>{const g=$("#pcgo");if(g)g.disabled=!pcCan(c)};
  const am=$("#pcmore");if(am)am.onclick=()=>{c.more=!c.more;render()};   // Preview, Story, Advanced
  pcwWire(c);   // the lab and #tags (app/compose/composer-walk)

  /* ── media ── */
  /* photos, a video, or both in one carousel (app/compose/post-mixed) */
  ov.querySelectorAll("[data-pcpick]").forEach(b=>b.onclick=async e=>{e.preventDefault();
    const files=await pickFiles({accept:"image/*,video/*",multiple:true,where:"pick:post",
      onWait:()=>{if(PCOMPOSE===c&&!c.dead){c.picking=true;render()}}});   // iOS getting a video ready: say so, like Instagram
    const was=c.picking;c.picking=false;
    if(files.length&&PCOMPOSE===c)pcPick(c,files);
    else if(PCOMPOSE===c){c.pickStopped=false;if(was)render()}});
  const ps=$("#pcpickstop");if(ps)ps.onclick=()=>{c.pickStopped=true;pickStop()};
  const tr=$("#pctrack");
  if(tr){
    pcRaf(()=>{tr.scrollLeft=(c.idx||0)*tr.clientWidth});
    let raf=0;tr.onscroll=()=>{pcCaf(raf);raf=pcRaf(()=>{
      const i=Math.round(tr.scrollLeft/Math.max(1,tr.clientWidth));if(i===c.idx||i>=c.imgs.length)return;c.idx=i;
      const n=$("#pccount");if(n)n.textContent=(i+1)+"/"+c.imgs.length;
      document.querySelectorAll(".pc-th").forEach((t,k)=>t.classList.toggle("on",k===i));
      const l=$('[data-pcmv="-1"]'),r=$('[data-pcmv="1"]');if(l)l.disabled=!i;if(r)r.disabled=i>=c.imgs.length-1})};
  }
  document.querySelectorAll("[data-pcgo]").forEach(b=>b.onclick=()=>{c.idx=+b.dataset.pcgo;
    if(b.dataset.pctap!==undefined)return pedOpen(c,c.idx);   // a phone: tap the picture to edit it
    if(tr)tr.scrollTo({left:c.idx*tr.clientWidth,behavior:"smooth"})});
  pcDragWire(c);
  document.querySelectorAll("[data-pcedit]").forEach(b=>b.onclick=()=>{if(b.dataset.pcedit)c.idx=+b.dataset.pcedit;pedOpen(c,c.idx||0)});
  document.querySelectorAll("[data-pcrm]").forEach(b=>b.onclick=()=>{c.imgs.splice(+b.dataset.pcrm,1);c.idx=Math.min(c.idx||0,Math.max(0,c.imgs.length-1));render()});
  const vr=document.querySelector("[data-pcvidrm]");if(vr)vr.onclick=()=>{c.vid=null;c.cover=null;c.vedit=null;render()};
  const dr=$("#pcdrafts");if(dr)dr.onclick=()=>pdOpen(c);

  /* ── video cover: scrub to a frame, keep it ── */
  /* Trim, cover, sound, frame — the video editor (app/compose/video-edit). */
  const cv=$("#pccov");if(cv)cv.onclick=()=>vedOpen(c,"cover");
  const vd=$("#pcved");if(vd)vd.onclick=()=>vedOpen(c,"trim");
  const ve=document.querySelector("[data-pcvedit]");if(ve)ve.onclick=()=>vedOpen(c,"trim");

  /* ── tag people, location, comments ── */
    const tg=$("#pctag");if(tg)tg.onclick=()=>pcTagStart(c);   // on the picture when there is one (app/compose/composer-ig)
  document.querySelectorAll("[data-pctrm]").forEach(b=>b.onclick=()=>{c.tags.splice(+b.dataset.pctrm,1);render()});
  const lx=document.querySelector("[data-pclocx]");if(lx)lx.onclick=()=>{c.location="";render()};
  const lc=$("#pcloc");if(lc)lc.onclick=async()=>{
    const v=await uiPrompt("Add location",{placeholder:"City, venue or studio",value:c.location||"",okLabel:"Add"});
    if(v!=null&&PCOMPOSE===c){c.location=v.replace(/\s+/g," ").trim().slice(0,60);render()}};
  pcIgWire(c);   // preview, Story after, advanced settings, pins (app/compose/composer-ig)
  /* ── products from your own shop (shoppable posts) ── */
  const sh=$("#pcshop");if(sh)sh.onclick=async()=>{
    if((c.products||[]).length>=5)return toast("You can tag up to 5 products.");
    openPicker({title:"Tag products",loading:true,note:"Tag items from your shop so people can buy them.",empty:"You don't have any listings yet. Create one in the Market first.",
      onPick:it=>{if(PCOMPOSE===c&&it.l){(c.products=c.products||[]).push(it.l);render()}}});
    try{const d=await api.mkt("seller="+encodeURIComponent(myName()));
      if(PICKER){PICKER.items=(d.listings||[]).filter(l=>l.kind!=="loop"&&!(c.products||[]).some(x=>x.id===l.id))
        .map(l=>({label:l.title,sub:money(l.price),avatar:l.images[0]||"",l}));PICKER.loading=false;render()}}catch(e){if(PICKER){PICKER.loading=false;render()}}
  };
  document.querySelectorAll("[data-pcprm]").forEach(b=>b.onclick=()=>{c.products.splice(+b.dataset.pcprm,1);render()});

  /* ── caption: grows as you type, @ suggests people ── */
  const ta=$("#pcbody"),mb=$("#pcment");
  const grow=()=>{if(!ta)return;ta.style.height="auto";ta.style.height=Math.min(ta.scrollHeight,360)+"px"};
  let mt=null;
  if(ta){grow();ta.oninput=()=>{c.body=ta.value;grow();syncGo();
    const m=/(^|\s)@([a-z0-9._]{0,20})$/i.exec(ta.value.slice(0,ta.selectionStart));
    const h=/(^|\s)#([a-z0-9_]{0,30})$/i.exec(ta.value.slice(0,ta.selectionStart));
    clearTimeout(mt);
    /* # suggests the tags people already use (in the lab you're sharing to) */
    if(h){mt=setTimeout(async()=>{let tg=[];try{tg=(await papi.tags(c.ch?(labOfCh(c.ch.id)||{}).id:"",h[2])).tags||[]}catch(e){}
      if(!mb||PCOMPOSE!==c)return;
      mb.innerHTML=tg.slice(0,6).map(t=>`<button class="pc-mrow pc-trow" data-pctag="${esc(t.tag)}"><span class="pc-hash">#</span><span><b>#${esc(t.tag)}</b><span class="dim">${t.count} ${t.count===1?"post":"posts"}</span></span></button>`).join("");
      mb.hidden=!tg.length;
      mb.querySelectorAll("[data-pctag]").forEach(x=>x.onmousedown=e=>{e.preventDefault();
        const pos=ta.selectionStart,before=ta.value.slice(0,pos).replace(/#([a-z0-9_]{0,30})$/i,"#"+x.dataset.pctag+" ");
        ta.value=before+ta.value.slice(pos);c.body=ta.value;ta.setSelectionRange(before.length,before.length);
        mb.hidden=true;mb.innerHTML="";grow();syncGo();ta.focus()})},200);return}
    if(!m){if(mb){mb.hidden=true;mb.innerHTML=""}return}
    mt=setTimeout(async()=>{let ppl=[];try{ppl=(await api.mentionable(m[2])).people||[]}catch(e){}
      if(!mb||PCOMPOSE!==c)return;
      mb.innerHTML=ppl.slice(0,6).map(u=>`<button class="pc-mrow" data-pcment="${esc(u.username)}">${avHTML(u,"")}<span><b>${esc(u.displayName)}</b><span class="dim">@${esc(u.username)}</span></span></button>`).join("");
      mb.hidden=!ppl.length;
      mb.querySelectorAll("[data-pcment]").forEach(x=>x.onmousedown=e=>{e.preventDefault();
        const pos=ta.selectionStart,before=ta.value.slice(0,pos).replace(/@([a-z0-9._]{0,20})$/i,"@"+x.dataset.pcment+" ");
        ta.value=before+ta.value.slice(pos);c.body=ta.value;ta.setSelectionRange(before.length,before.length);
        mb.hidden=true;mb.innerHTML="";grow();syncGo();ta.focus()})},200)}}

  /* ── rows ── */
  const toPeople=ppl=>ppl.filter(u=>!c.collabs.find(x=>x.username===u.username))
    .map(u=>({label:u.displayName,sub:"@"+u.username+(u.role?" · "+u.role:""),avatar:u.avatarUrl,u}));
  const cb=$("#pccollab");if(cb)cb.onclick=async()=>{
    if(c.collabs.length>=5)return toast("You can invite up to 5 collaborators.");
    openPicker({title:"Invite collaborators",search:"Search people",loading:true,
      note:"They're added after they accept.",
      onSearch:async q=>toPeople((await api.mentionable(q)).people||[]),
      onPick:it=>{if(PCOMPOSE===c&&it.u&&!c.collabs.find(x=>x.username===it.u.username)){c.collabs.push(it.u);render()}}});
    try{const d=await api.mentionable("");if(PICKER){PICKER.items=toPeople(d.people||[]);PICKER.loading=false;render()}}catch(e){}
  };
  document.querySelectorAll("[data-pccrm]").forEach(b=>b.onclick=()=>{c.collabs.splice(+b.dataset.pccrm,1);render()});
  const lb=$("#pclab");if(lb)lb.onclick=()=>{
    if(!c.edit)return pcwGo(c,"place");   // a new post: the lab & #tags screen (app/compose/composer-walk, 2026-11-15)
    /* Labs are places: pick the genre, tag the rest with #hashtags. Your labs first. */
    const items=[];
    for(const l of labsOrdered()){const ch=labHome(l);
      items.push({label:labMark(l.name),sub:(LAB_ID[l.id]||{}).for||"",icon:"//",ch:{id:ch.id,label:l.name,lab:l.name}})}
    openPicker({eyebrow:"POSTING TO",title:"Add a lab",note:"Your post always appears on your profile. A lab helps more people see it.",items,onPick:it=>{if(PCOMPOSE===c){c.ch=it.ch;render()}}});
  };
  const lrm=document.querySelector("[data-pclabrm]");if(lrm)lrm.onclick=()=>{c.ch=null;render()};
  const ma=document.querySelector("[data-pcmusadd]");if(ma)ma.onclick=async()=>{
    c.pick=!c.pick;render();
    if(c.pick&&!c.list){try{c.list=(await api.tracks("")).tracks}catch(e){c.list=[]}render()}};
  const pickTrack=el=>el.onclick=()=>{c.track=(c.list||[]).find(t=>String(t.id)===el.dataset.pcmuspick)||null;c.pick=false;c.musStart=0;
    if(PCPV&&(!c.track||PCPV.id!==c.track.id))pcPrevStop();   // the one you were hearing carries on if it's the one you picked
    render()};
  document.querySelectorAll("[data-pcmuspick]").forEach(pickTrack);
  const mq=$("#pcmusq");if(mq){let dq=null;mq.oninput=()=>{c.q=mq.value;clearTimeout(dq);
    dq=setTimeout(async()=>{try{c.list=(await api.tracks(c.q)).tracks}catch(e){c.list=[]}
      const box=document.querySelector(".pcmus-list");   // repaint rows only — keeps the keyboard up
      if(box){box.innerHTML=pcmusRowsHTML(c.list,!!c.q.trim());box.querySelectorAll("[data-pcmuspick]").forEach(pickTrack)}},300)}}
  const mf=$("#pcmusup");if(mf)mf.onclick=async e=>{e.preventDefault();
    const file=(await pickFiles({accept:TRACK_ACCEPT,where:"pick:song"}))[0];   // app/media/pick: outside the screen
    if(PCOMPOSE!==c)return;
    if(!file||!trackFileOk(file))return;
    c.musup=true;c.pick=false;render();
    try{
      const t=await uploadTrackFile(file);
      c.musup=false;c.list=null;
      if(t){c.track=t;if(PCOMPOSE===c&&!t.existing)TRKEDIT={id:t.id,title:t.title,artworkUrl:"",busy:false,fresh:true}}
      render();
    }catch(e){c.musup=false;render();toast(e.message||"Upload failed. Try again.")}
  };
  const mr=document.querySelector("[data-pcmusrm]");if(mr)mr.onclick=()=>{c.track=null;c.musStart=0;pcPrevStop();render()};
  const mp=document.querySelector("[data-pcmusplay]");if(mp)mp.onclick=()=>pcPrevToggle(c.track,c.musStart||0);
  pcPartWire(c);   // which part of the song (app/compose/preview)

  /* No scrim dismiss — Cancel is the way out, and it asks before binning a draft. */
  const cc=$("#pccancel");if(cc)cc.onclick=async()=>{if(await pcLeave())render()};

  /* ── share ── */
  const go=$("#pcgo");
  if(go)go.onclick=async()=>{
    if(c.edit)return pceSave(c);   // saves in place (app/compose/post-edit)
    if(!pcCan(c)){if(!c.busy)toast("Add a photo, video, or text to post.");return}
    try{if(UI.flow==="post")UI.flowDone=true}catch(e){}   // tapping Post finishes the flow: the post lands after the screen has closed (2026-11-05)
    pqSubmit(c);   // closes now; posts in the background (app/compose/queue.js)
  };
}
