// GLASS v1.0 (2026-12-23): "Add the glass design into our design language and update the whole app." What floats is
// see-through and frosted, from one recipe (src/palette.js), in the app and the admin; what is the page stays solid.
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readFileSync, readdirSync } from "node:fs";
import { paletteCss } from "../src/palette.js";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const t = (n, ok) => { ok ? pass++ : fail++; console.log("  " + (ok ? "✓" : "✗") + "  " + n); };
const read = (p) => readFileSync(join(ROOT, p), "utf8"), bare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "");
const g = bare(read("src/app/styles/glass.css")), sh = bare(read("public/admin-app/shell.css")), pal = paletteCss();
console.log("\nONE RECIPE");
const names = ["--glass", "--glass2", "--clear", "--frost", "--rim", "--shade", "--lift"];
t("the recipe is in the palette, so the app and the admin both have it", names.every((n) => pal.includes(n + ":")));
t("…and nowhere else", ![g, sh].some((s) => names.some((n) => s.includes(n + ":"))));
t("solid first, for an old browser", /:root\{--glass:var\(--bg\);--glass2:var\(--bg\);--clear:none;--frost:none/.test(pal) && /@supports \(color:color-mix.*\) and \(backdrop-filter:blur\(1px\)\)\{/.test(pal));
// 2026-12-23: iPhones got solid bars — Safari doesn't know prefers-reduced-transparency, and "not (unknown)" is false
t("glass is the default: it never hangs on a question Safari can't answer", !/@media[^{]*not[^{]*prefers-reduced-transparency/.test(bare(pal) + g + sh));
t("…and solid for someone who asks, after the glass so it wins", bare(pal).lastIndexOf("@media (prefers-reduced-transparency:reduce)") > bare(pal).lastIndexOf("--glass:color-mix") && /reduce\)\{:root,\[data-theme="dark"\]\{--glass:var\(--bg\);--glass2:var\(--bg\);--clear:none;--frost:none/.test(pal));
// 2026-12-23 "still not working": blur 20 + a white tint + brightness made everything behind the bar pure white on a white page
t("a control's glass shows what passes under it: a light blur, never brightened, not the page's own white", (() => { const p = bare(pal), day = p.slice(p.indexOf("--glass:color-mix")), c = /--clear:blur\((\d+)px\)([^;]*);/.exec(day); return +c[1] <= 8 && !/brightness/.test(c[2]) && /--glass:color-mix\(in srgb,color-mix\(in srgb,var\(--tx\) \d+%,var\(--bg\)\) [1-5]\d%/.test(day); })());
t("the bar, the round buttons and the admin's take it", [".app>.nav{", ".app>.top .ib{", ".po-x{"].every((k) => g.split("}").some((r) => r.includes(k) && r.includes("var(--clear)"))) && sh.split("}").some((r) => r.includes(".top>.sib") && r.includes("var(--clear)")));
t("no colour typed in the glass styles", !/#[0-9a-f]{3,8}\b|rgba?\(/i.test(g));
for (const [n, s] of [["app", g], ["admin", sh]]) t(`${n}: every frost has Safari's spelling beside it`, (s.match(/(?<!-webkit-)backdrop-filter:/g) || []).length === (s.match(/-webkit-backdrop-filter:/g) || []).length);
console.log("\nEVERYWHERE SOMETHING FLOATS");
for (const s of [".enter-fr", ".toast", ".upd", ".sr-new", ".pq", ".st-nec", ".vplay", ".vmute", ".caro-n", ".galn", ".msize", ".app>.nav", ".app>.top .ib", ".nowbar", ".pickc", ".c-menu", ".cs", ".ui-alert", ".lbar", ".cx-th", ".composer", ".echo-box", ".c-jump", ".po-x", ".sheetc"]) t(`${s} is glass`, g.split("}").some((r) => r.includes(s) && /var\(--glass2?\)|var\(--(frost|clear)\)/.test(r)));
t("posts, pictures and cards stay solid", !/\.(post|sr-card|post-img|lcard|bcard|lx)\b[^{}]*\{[^}]*--(glass|frost)/.test(g));
const order = read("src/app/order.mjs");
t("the glass styles load last", order.indexOf('"styles/glass.css"') > order.indexOf('"styles/wide.css"'));
console.log("\nTHE FROST ISN'T SWITCHED OFF");
t("no arrival holds its last frame", !/animation:a?mv(Rise|Toast)[^;}]* both/.test(read("src/app/styles/motion.css") + read("public/admin-app/motion.css")));
const styles = readdirSync(join(ROOT, "src/app/styles")).filter((f) => f.endsWith(".css")).map((f) => [f, bare(read("src/app/styles/" + f))]);
t("an asking sheet's own backdrop isn't frosted (the sheet would have nothing to frost)", !styles.some(([, s]) => s.split("}").some((r) => /\.ui-ov(\.ui-alertov)?\{[^}]*backdrop-filter/.test(r))));
// 2026-12-23 "make sure the whole app follows the new design language"
t("nothing in the app frosts with a blur of its own", styles.every(([, s]) => !/backdrop-filter:blur/.test(s)) && !/backdrop-filter:blur/.test(sh));
console.log(`\n  ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
