/* COMMENTS IN PLACE — 2026-09-30. Tapping comment used to repaint the whole
   app twice (open, then when the comments arrived): every picture in the
   feed was rebuilt, carousels collapsed for a frame, the Showroom refreshed,
   and the focused box scrolled the page — the feed jumped. Now each post has
   a comment slot and only that slot changes; the rest of the screen isn't
   touched. */
/* While a post is open on top, its comments live in the opened post only —
   the same card behind it would otherwise carry a second, hidden #cdraft
   and a send could read the wrong box. */
function cslotHTML(p){
  if(p.commentsOff)return p.commentCount?`<div class="px-off dim">Comments are turned off</div>`:"";
  const here=OPENCOMMENTS===p.id&&(!POSTOPEN||Number(POSTOPEN.id)!==Number(p.id)||CSLOTPO);
  return (p.commentCount&&!here?`<button class="ig-viewc" data-comments="${p.id}">View all ${p.commentCount} comment${p.commentCount==1?"":"s"}</button>`:"")
    +(here?commentsHTML(p):"");
}
/* Repaint every comment slot whose content changed. No slot on screen (a
   view without them) → the full repaint it always was. */
function paintComments(){
  const slots=[...document.querySelectorAll("[data-cslot]")];
  if(!slots.length)return render();
  for(const s of slots){
    const p=findAnyPost(+s.dataset.cslot);if(!p)continue;
    CSLOTPO=!!s.closest("#poov");const html=cslotHTML(p);CSLOTPO=false;
    if(s._html!==html){s.innerHTML=html;s._html=html}
  }
  /* the opened post's box is its own part: it's only redrawn when it switches to editing a comment, so a
     comment landing while you type never wipes what you wrote */
  const f=document.querySelector("#poov .po-foot");
  if(f&&f.dataset.edit!==String(CEDIT||"")){
    const d=f.querySelector("#cdraft");if(d&&!f.dataset.edit)f.dataset.kept=d.value;   // half-written words wait while you edit another comment
    f.dataset.edit=String(CEDIT||"");f.innerHTML=cformHTML();
    if(!CEDIT&&f.dataset.kept)f.querySelector("#cdraft").value=f.dataset.kept}
  wireFeed();
}
/* an opened post's floating box */
const cfootHTML=p=>p.commentsOff||p.pending||p.failed?"":`<div class="po-foot" data-edit="${CEDIT||""}">${cformHTML()}</div>`;
/* bring the comments (or the one just sent) up above the box */
function poToComments(last){const s=document.querySelector("#poov [data-cslot]"),c=last&&s?[...s.querySelectorAll(".crow")].pop():s;
  if(c)c.scrollIntoView({block:"center",behavior:mvReduced()?"auto":"smooth"})}
/* Focus the box without the browser yanking the page to it; if it's below
   the fold, glide it into view instead. */
function focusDraft(){
  const d=$("#cdraft");if(!d)return;
  try{d.focus({preventScroll:true})}catch(e){d.focus()}
  if(d.closest(".po-foot"))return;   // it floats: always in view
  const r=d.getBoundingClientRect();
  if(r.bottom>innerHeight-80||r.top<0)d.scrollIntoView({block:"center",behavior:mvReduced()?"auto":"smooth"});
}
/* A post's comment count, on every copy of it (card, opened post, profile). */
function bumpComments(id,by){let n=0;for(const p of likeCopies(id)){p.commentCount=Math.max(0,(p.commentCount||0)+by);n=p.commentCount}
  /* the count beside the comment button (2026-10-12) */
  document.querySelectorAll(`.igact[data-comments="${id}"] .igact-n`).forEach(el=>el.textContent=n||"")}
/* a comment's ⋯: what you can do with it (one quiet button a row, 2026-12-23) */
function commentMenu(id){
  const c=COMMENTS.find(x=>x.id===id),p=findAnyPost(OPENCOMMENTS);if(!c||!ME)return;
  const mine=c.author.username===myName(),acts=[{icon:CI.copy,label:"Copy text",run:()=>copyText(c.body)}];
  if(mine)acts.push({icon:CI.edit,label:"Edit",run:()=>{CEDIT=id;paintComments();setTimeout(focusDraft,60)}});
  else acts.push({icon:DI.flag,label:"Report",danger:true,run:()=>reportThing({kind:"comment",id,username:c.author.username})});
  if(mine||p&&(p.author.username===myName()||curates(p)))acts.push({icon:CI.trash,label:"Delete",danger:true,run:async()=>{
    if(!(await uiConfirm("Delete comment?","",{okLabel:"Delete",danger:true})))return;
    try{await api.delComment(id);bumpComments(OPENCOMMENTS,-1);COMMENTS=(await api.comments(OPENCOMMENTS)).comments;paintComments()}catch(e){toast(e.message)}}});
  openMenu({react:false,preview:(c.author.displayName+": "+c.body).slice(0,120),actions:acts});
}
