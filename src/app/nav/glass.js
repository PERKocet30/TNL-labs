/* GLASS v1.0 — 2026-12-23 (app/styles/glass.css). A conversation runs under its composer, so it ends above it: the
   composer's height, kept on the screen as --foot while it grows (a longer message, a photo, a reply). If you were at the
   latest message you stay at it. wireLayer() calls glassFit() before the chat finds its place again. GLASSRO: state/state.js. */
function glassFit(){
  if(GLASSRO)GLASSRO.disconnect();
  const foot=document.querySelector("#chatlayer .cx-th~.c-foot"),box=foot&&foot.parentElement,feed=box&&box.querySelector(".cx-feed");
  if(!feed)return;
  const fit=()=>{
    const h=foot.offsetHeight+"px";if(!foot.offsetHeight||box.style.getPropertyValue("--foot")===h)return;
    const end=feed.scrollHeight-feed.scrollTop-feed.clientHeight<8;
    box.style.setProperty("--foot",h);if(end)feed.scrollTop=feed.scrollHeight;
  };
  fit();
  if(typeof ResizeObserver!=="undefined"){GLASSRO=new ResizeObserver(fit);GLASSRO.observe(foot)}
}
