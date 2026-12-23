// Drawn icons v1.0 (2026-09-29): no emoji or glyphs standing in for icons.
// iOS paints them as colour emoji that ignore the theme; every control
// draws its icon with one geometry instead.
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readFileSync, readdirSync } from "node:fs";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const t = (n, ok) => { ok ? pass++ : fail++; console.log("  " + (ok ? "✓" : "✗") + "  " + n); };
const GLYPHS = /[✎🗑🔇🔊▶❚⧉✉↗＋♫★✕🔒◫⚐]/u;
console.log("\nNO GLYPH ICONS IN THE APP");
for (const f of (await import("../src/app/order.mjs")).APP.filter((f) => f.endsWith(".js")).map((f) => "app/" + f)) {
  // comments may talk about glyphs; code may not (block comments blanked, line numbers kept)
  const code = readFileSync(join(ROOT, "src", f), "utf8").replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  const hits = code.split("\n").map((l, i) => [i + 1, l]).filter(([, l]) => GLYPHS.test(l.replace(/(^|[^:"'`])\/\/.*$/, "$1")));
  t(f + (hits.length ? "  → line " + hits.map((h) => h[0]).join(", ") : ""), !hits.length);
}
const icons = readFileSync(join(ROOT, "src/app/core/icons.js"), "utf8");
console.log("\nTHE DRAWN SET");
t("a thin line, round ends and joins, currentColor", /stroke-width="\$\{s<17\?1\.9:1\.6\}" stroke-linecap="round" stroke-linejoin="round"/.test(icons) && /stroke="currentColor"/.test(icons));
{ // one manner everywhere (2026-12-23): only the // mark is square
  const files = [...(await import("../src/app/order.mjs")).APP.map((f) => "src/app/" + f), "src/server/core/look.js", ...readdirSync(join(ROOT, "public/admin-app")).filter((f) => f.endsWith(".js")).map((f) => "public/admin-app/" + f)];
  const odd = files.flatMap((f) => (readFileSync(join(ROOT, f), "utf8").match(/<svg [^>]*linecap="square"[^>]*>.{0,40}/g) || []).filter((x) => !x.includes("M6.5 19.5L11 4.5")).map((x) => f));
  t("no square-ended icon anywhere but the // mark" + (odd.length ? " → " + odd.join(", ") : ""), !odd.length);
}
t("posts get one … menu, not a pencil and a bin", readFileSync(join(ROOT, "src/app/posts/archive-posts.js"), "utf8").includes('data-pmore="${p.id}"'));
t("lab rows lost the ↗ open-arrow (it's in the hold menu)", !readFileSync(join(ROOT, "src/app/messages/labs.js"), "utf8").includes('class="msg-open"'));
t("stars are ink — green stays the one accent", !/#FBBF24/.test(readFileSync(join(ROOT, "src/app/styles/icons.css"), "utf8")) && /\.star\{color:var\(--tx\)/.test(readFileSync(join(ROOT, "src/app/styles/icons.css"), "utf8")));
console.log(`\n  ${pass} passed, ${fail} failed`);
