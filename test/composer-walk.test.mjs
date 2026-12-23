/* POST WALKTHROUGH v1.0 — 2026-11-05. "Make the post composer walk you through the posting process like
   Instagram and the onboarding process or the product listing" — your work → where it belongs (a lab,
   #tags) → caption & details. Runs the real #tag rules from app/compose/composer-walk.js. */
import { readFileSync } from "node:fs";
let pass = 0, fail = 0;
const t = (n, ok) => { ok ? pass++ : fail++; console.log("  " + (ok ? "✓" : "✗") + "  " + n); };
const R = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const w = R("src/app/compose/composer-walk.js"), src = w, comp = R("src/app/compose/composer.js"), back = R("src/app/nav/back.js"),
  mo = R("src/app/nav/motion.js"), q = R("src/app/compose/queue.js"), order = R("src/app/order.mjs"), css = R("src/app/styles/compose.css");

console.log("\nONE SCREEN");
t("a new post is one screen (2026-12-23); the lab & #tags are its one side screen, Done back", /const PCW_STEPS=\["compose","place"\]/.test(w) && comp.includes('if(!c.edit)return pcwGo(c,"place");') && w.includes('<button class="gx-btn" id="pcwnext">Done</button>'));
t("nothing to step through: no Next, no 1 / 2, no progress bar", !/pcwwords|sw-prog|>Next</.test(w) && !comp.includes("pcwwords"));
t("loaded right after the composer", order.indexOf('"compose/composer.js"') < order.indexOf('"compose/composer-walk.js"'));
t("Edit post is the same page and never opens the side screen", /pcwStep=c=>c&&!c\.edit&&c\.step==="place"/.test(w) && w.includes('c.edit?"Edit post":"New post"'));
t("the head: Cancel · New post · your drafts while it's empty; Back on the side screen", /formHead\(\{id:"pcwback",back:true\}/.test(w) && /formHead\(\{id:"pccancel",label:"Cancel"\}/.test(w) && w.includes("pdRowHTML(c)"));
t("the phone's back goes from the lab & #tags to the post", back.includes("else if(PCOMPOSE&&pcwBack()){navRearm(d);return}") && /function pcwBack\(\)/.test(w));
t("the side screen moves in and back out (motion)", mo.includes('return "compose:"+pcwStep(PCOMPOSE)') && mo.includes("2+Math.max(0,PCW_STEPS.indexOf(pcwStep(PCOMPOSE)))"));
t("a restored draft opens on the post", q.includes('draftId:it.d.id,idx:0,step:"compose"'));

console.log("\nWHERE IT BELONGS");
t("one tap picks its lab — your labs first, each with what it's for; tap again takes it out", /labsOrdered\(\)\.map/.test(w) && /LAB_ID\[l\.id\]\|\|\{\}\)\.for/.test(w) && /if\(pcwLabId\(c\)===l\.id\)c\.ch=null/.test(w) && /const h=labHome\(l\);c\.ch=\{id:h\.id,label:l\.name,lab:l\.name\}/.test(w));
t("#tags people use in that lab, one tap each (a shimmer while they load)", /papi\.tags\(lab,""\)/.test(w) && /pcw-sk/.test(w));
t("…or your own", /id="pcwtagq"[^>]*placeholder="Add a tag"/.test(w));
t("optional — it stays on your profile, and the lab screen never blocks posting", !w.includes("pcwskip") && /Your post always appears on your profile/.test(w));
t("never explains the ranking", !/showroom|rank|feature|boost/i.test(w.slice(w.indexOf("function pcwHTML"))));

console.log("\n#TAGS GO IN THE CAPTION — the real rules");
const grab = (name) => w.slice(w.indexOf(name), w.indexOf("\n", w.indexOf(name)));
const env = new Function("PC_CAP_MAX", "toast", grab("const PCW_TAG_RE") + "\n" + grab("const pcwTags") + "\n" + w.slice(w.indexOf("function pcwToggleTag"), w.indexOf("\nfunction pcwHead")) + "\nreturn {pcwTags,pcwToggleTag};");
let toasted = ""; const T = env(2200, (m) => (toasted = m));
const c = { body: "" };
T.pcwToggleTag(c, "Painting"); t("a #tag into an empty caption", c.body === "#painting");
T.pcwToggleTag(c, "#oil"); t("the next one joins the line", c.body === "#painting #oil");
c.body = "Train journey\n#collage"; T.pcwToggleTag(c, "art"); t("after a caption, on the #tag line", c.body === "Train journey\n#collage #art");
c.body = "Train journey"; T.pcwToggleTag(c, "art"); t("after words, a blank line then the #tag", c.body === "Train journey\n\n#art");
T.pcwToggleTag(c, "ART"); t("tapping it again takes it out", c.body === "Train journey");
c.body = "my #art piece"; T.pcwToggleTag(c, "art"); t("…from the middle of the caption too", c.body === "my piece");
T.pcwToggleTag(c, "a"); t("too short says so", /2 to 30/.test(toasted));
c.body = Array.from({ length: 10 }, (_, i) => "#tag" + i).join(" "); toasted = ""; T.pcwToggleTag(c, "more"); t("ten is the most", /up to 10/.test(toasted) && !c.body.includes("#more"));
t("read the way the labs read them (not inside a link)", T.pcwTags("see https://x.com/#frag and #real").join() === "real");

t("your own #tag survives a repaint while you type", /value="\$\{esc\(c\.pcwQ\|\|""\)\}"/.test(src) && /oninput=\(\)=>\{c\.pcwQ=tq\.value\}/.test(src));
console.log(`\n  ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
