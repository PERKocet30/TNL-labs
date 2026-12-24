// Post creator v2 (2026-09-28).
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readFileSync } from "node:fs";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const t = (n, ok) => { ok ? pass++ : fail++; console.log("  " + (ok ? "✓" : "✗") + "  " + n); };
const src = readFileSync(join(ROOT, "public/index.html"), "utf8");
const fn = (name) => { const i = src.indexOf("function " + name + "("); const j = src.indexOf("\nfunction ", i + 1); return i < 0 ? "" : src.slice(i, j); };
const html = fn("pcTilesHTML") + fn("pcomposeHTML"), wire = fn("wirePCompose");

console.log("\nPOST CREATOR — LAYOUT");
t("large swipeable preview with a counter", html.includes('id="pctrack"') && html.includes('id="pccount"'));
t("the pictures are cards with remove, and + in the box adds more (2026-12-23)", html.includes('class="pc-strip') && html.includes("data-pcrm") && html.includes('class="pc-plus" data-pcpick'));
t("drag a thumbnail to reorder (2026-09-30)", src.includes("function pcDragWire(c)") && wire.includes("pcDragWire(c);") && html.includes('data-pci="${i}"'));
t("a photo still uploading holds its place in the strip, with a spinner (2026-10-25)", html.includes('${im.busy?`<span class="spin"></span>`') && src.includes(":{busy:true,thumb:local,url:local,local};c.imgs.push(im)"));
t("pills under the box: Music, Tag people, Collaborators, Products, Location, More (2026-12-23) — and no \"Share to a lab\" (Share is for sending out)",
  ["Music", "Tag people", "Collaborators", "Products", "Location", "More"].every((x) => html.includes(`"${x}"`)) && !html.includes("Share to a lab"));
// 2026-10-21 "make sharing into labs and posting on profiles cohesive": every post lives on your
// profile; a lab is where you also show it. The row says so, and the button says Post.
t("the lab sits at the foot of the box: Add a lab, then a chip you can change or take out", html.includes('id="pcto"') && html.includes("Add a lab") && html.includes("data-pclabrm") && html.includes('id="pclab"'));
t("one main button, in the box's corner: Post (Save when editing), never Share", (html.match(/id="pcgo"/g) || []).length === 1 && !html.includes("pcpost") && html.includes('"Posting…":"Post"') && html.includes('"Saving…":"Save"') && !html.includes('"Sharing…"'));
t("a phone keeps everything in the box; a computer shows the work large beside it", html.includes('const wide=isWide()') && html.includes('${wide&&media?`<div class="pc-media">'));
t("the lab picker is called Add a lab and says it stays on your profile", wire.includes('title:"Add a lab"') && wire.includes("always appears on your profile") && !wire.includes("Profile only"));
// 2026-10-21 "Instagram level": tag people on the picture, Preview, Share to your Story, Advanced settings (app/compose/composer-ig.js)
const ig = readFileSync(join(ROOT, "src/app/compose/composer-ig.js"), "utf8");
t("Tag people places them on the picture (pins drawn on the slide; the tap lands on the drawn picture, not the letterbox)", wire.includes("pcTagStart(c)") && html.includes("pcPinsHTML(c,i)") && ig.includes("function pcDrawn(img)") && ig.includes("tapped the letterbox"));
t("Preview, Share to your Story, Advanced settings wait under More", html.includes("pcIgRowsHTML(c)") && ig.includes('id="pcprev"') && ig.includes('id="pcstory"') && ig.includes('id="pcadv"'));
t("Advanced: comments, hide like count, alt text (200)", ig.includes('id="pccoff"') && ig.includes('id="pchide"') && ig.includes('id="pcalt"') && ig.includes('maxlength="200"'));
t("the preview is the Showroom's own card", ig.includes("srCardHTML(PCPREV,0)"));
t("the post carries pins, alt and hideLikes; the Story sheet opens after if asked", readFileSync(join(ROOT, "src/app/compose/queue.js"), "utf8").includes("...pcIgExtras(c)") && readFileSync(join(ROOT, "src/app/compose/queue.js"), "utf8").includes("pcAfterPosted(c,pid)"));
t("a caption counter near the 2,200 limit", html.includes('maxlength="${PC_CAP_MAX}"') && ig.includes("PC_CAP_MAX=2200"));
t("no explanation note under the caption", !html.includes("pcmp-note") && !/Showroom, where collabs rank highest/.test(src));

console.log("\nPOST CREATOR — BEHAVIOUR");
t("posts to the profile unless a lab is picked", src.includes('channel:c.ch?c.ch.id:"profile"'));
t("collaborator invites go out after the post exists", /const pid=d&&d\.post&&d\.post\.id;\s*if\(pid\)for\(const u of c\.collabs\|\|\[\]\)\{try\{await api\.invite\(pid,u\.username\)/.test(src));
t("at most 5 collaborators", wire.includes("c.collabs.length>=5"));
// 2026-10-09: upload a song from here; with no photos its cover is the post's picture
t("Add music offers Upload audio (audio files), through the library's own upload", html.includes('id="pcmusup"') && wire.includes("pickFiles({accept:TRACK_ACCEPT") && wire.includes("const t=await uploadTrackFile(file);") && src.includes("async function uploadTrackFile(file)"));
t("…then the name-and-cover sheet opens for it", wire.includes("TRKEDIT={id:t.id,title:t.title,artworkUrl:\"\",busy:false,fresh:true}"));
t("no photos + a song with a cover → the cover is the picture, and it can be shared", src.includes("const pcCover=c=>!c.imgs.length&&!c.upN&&!c.vid&&!c.vidbusy&&c.track&&c.track.artworkUrl") && src.includes("cov?[{url:cov,thumb:cov,"));
// 2026-10-08: labs are places — the picker lists the genres, each posting to its home channel
t("lab picker lists the places (each lab's home channel), not sub-channels — your labs first", wire.includes("for(const l of labsOrdered()){const ch=labHome(l);"));
t("# in the caption suggests tags people already use", wire.includes("papi.tags(") && wire.includes("data-pctag"));
t("@ in the caption asks the server for people", wire.includes("api.mentionable(m[2])"));
t("You can add up to 10 photos and videos., in one carousel; one video on its own stays a video post (2026-10-30)", wire.includes("pcPick(c,files)") && fn("pcAddMixed").includes("const room=10-c.imgs.length;")
  && fn("pcPick").includes("vids.length===1&&files.length===1)return pcPickVideo(c,vids[0])") && !wire.includes("Video posts stand alone"));
t("uploads run two at a time and land into their own place; a cancelled drag reorders nothing (2026-10-25)", src.includes("const PC_UP_AT_ONCE=2;") && fn("pcAddMixed").includes("delete im.busy;Object.assign(im,up)") && fn("pcDragWire").includes("th.onpointercancel=()=>{clearTimeout(hold);if(!d)return;const was=d;d=null;if(was.on)drop()}"));
t("an in-progress upload, invite or lab choice counts as a draft", /const pcDirty=\(\)=>[^\n]*PCOMPOSE\.upN[^\n]*PCOMPOSE\.collabs[^\n]*PCOMPOSE\.ch/.test(src));

console.log("\nSHARE BUTTON — runs the real rule");
const pcCover = new Function("return " + src.slice(src.indexOf("const pcCover=") + 14, src.indexOf("||\"\";", src.indexOf("const pcCover=")) + 4))();
const pcCan = new Function("pcCover", "return " + src.slice(src.indexOf("const pcCan=") + 12, src.indexOf(";\n", src.indexOf("const pcCan="))))(pcCover);
t("empty → disabled", !pcCan({ body: "", imgs: [] }));
t("caption only → enabled", pcCan({ body: "hi", imgs: [] }));
t("photos → enabled", pcCan({ body: "", imgs: [{}] }));
t("while photos upload → can share (it posts when they land)", pcCan({ body: "", imgs: [], upN: 1 }));
t("while video uploads → can share (it posts when it lands)", pcCan({ body: "", imgs: [], vid: null, vidbusy: true }));
t("while sharing → disabled", !pcCan({ body: "hi", imgs: [], busy: true }));
t("just a song with a cover → enabled (the cover is the picture)", pcCan({ body: "", imgs: [], track: { artworkUrl: "/uploads/c.jpg" } }));
t("just a song without a cover → still needs a caption or photos", !pcCan({ body: "", imgs: [], track: { artworkUrl: "" } }));
t("while the song uploads → disabled", !pcCan({ body: "hi", imgs: [], musup: true }));

console.log("\nTHE PHOTO PICKER — OUTSIDE THE SCREEN (2026-11-04: an iPhone lost picked photos to a repaint)");
const pick = fn("pickFiles");
t("no file input is drawn inside the composer any more", !html.includes('type="file"') && !html.includes("pcfile"));
t("every place you add photos opens the picker", (html.match(/data-pcpick/g) || []).length === 2 && wire.includes('querySelectorAll("[data-pcpick]")') && wire.includes('pickFiles({accept:"image/*,video/*",multiple:true'));
t("the picker's input lives on <body>, made once, never in a render", pick.includes('document.getElementById("filepick")') && pick.includes("document.body.appendChild(fi)"));
t("the files are copied before the input is cleared", pick.includes("const files=[...(fi.files||[])];if(!files.length)return false;fi.value=\"\""));
console.log("\nA CANCEL IS ONLY A MAYBE (2026-11-05: an iPhone video came back empty — iOS said cancel, then the video arrived)");
t("a cancel doesn't end the pick: it keeps listening and looks for files the phone fills in", /fi\.oncancel=\(\)=>\{if\(settled\|\|take\(\)\)return;/.test(pick) && pick.includes("poll=setInterval(take,500)") && !pick.includes("fi.oncancel=()=>done([])"));
t("…a late change or input still lands", pick.includes("fi.onchange=fi.oninput=()=>{take()}"));
t("…and the pick ends after a long wait, or when the next pick starts", pick.includes("wait=setTimeout(()=>done([]),PICK_WAIT_MS)") && pick.includes("if(pickOpen)pickOpen([])"));
t("tapping Post counts the post flow as done (it posts after the screen closes)", wire.includes('if(UI.flow==="post")UI.flowDone=true') && wire.indexOf("UI.flowDone=true") < wire.indexOf("pqSubmit(c)"));
t("the picked files go to the composer they were picked for, only if it's still open", wire.includes("if(files.length&&PCOMPOSE===c)pcPick(c,files)"));
t("each pick is counted (start, then done or abandon) so a lost pick shows in Echo's flows", pick.includes('uiPush("flow",where,"start")') && pick.includes('uiPush("flow",where,files.length?"done":"abandon")'));

console.log("\nLET IT LOAD, LIKE INSTAGRAM (2026-11-05: \"if it needs time to load the video from my camera roll let it load up\")");
t("on an iPhone the screen waits from the moment the picker opens, and looks for the files until they come", /if\(ios\)\{[\s\S]{0,200}onWait\(\)[\s\S]{0,120}poll=setInterval\(take,500\);wait=setTimeout\(\(\)=>done\(\[\]\),PICK_WAIT_MS\)/.test(pick));
t("…an iPhone's cancel with nothing still waits a while, then lets go", pick.includes("ios?PICK_CANCEL_MS:PICK_WAIT_MS") && /const PICK_CANCEL_MS=\d+/.test(src));
t("the composer says it's getting it (with a Stop), instead of sitting empty", wire.includes("onWait:()=>{if(PCOMPOSE===c&&!c.dead){c.picking=true;render()}}") && html.includes("Preparing your files…") && html.includes('id="pcpickstop"'));
t("Stop ends the wait", wire.includes('$("#pcpickstop");if(ps)ps.onclick=()=>{c.pickStopped=true;pickStop()}') && /function pickStop\(\)\{if\(pickOpen\)pickOpen\(\[\]\)\}/.test(src));
t("the wait ends with the files (they land) or with nothing (back to the empty box)", wire.includes("const was=c.picking;c.picking=false;"));

console.log(`\n  ${pass} passed, ${fail} failed`);
