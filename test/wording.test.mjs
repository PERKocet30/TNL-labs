// Wording (2026-12-23): "change the wording throughout the whole app to match Claude's, for a more professional app".
// One calm voice: whole sentences in messages, log in / log out / sign up, a full stop rather than a dash, and never a
// developer's note ("no chat", "bad username") on a member's screen. CLAUDE.md, Design language, has the rules.
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readFileSync, readdirSync } from "node:fs";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const t = (n, hits) => { hits.length ? fail++ : pass++; console.log("  " + (hits.length ? "✗" : "✓") + "  " + n); for (const h of hits.slice(0, 8)) console.log("       " + h); };
const { APP } = await import("../src/app/order.mjs"), { SERVER } = await import("../src/server/order.mjs");
const strip = (s) => s.replace(/;?\s{2,}\/\/ .*$/gm, ";").replace(/\/\*[\s\S]*?\*\//g, (m) => "\n".repeat(m.split("\n").length - 1)).replace(/^\s*\/\/ .*$/gm, "").replace(/<!--[\s\S]*?-->/g, "").replace(/;\s+\/\/ .*$/gm, ";");
const load = (list) => list.map((f) => [f, strip(readFileSync(join(ROOT, f), "utf8")).split("\n")]);
const app = load(APP.filter((f) => /\.(js|html)$/.test(f)).map((f) => "src/app/" + f));
const admin = load(readdirSync(join(ROOT, "public/admin-app")).filter((f) => f.endsWith(".js")).map((f) => "public/admin-app/" + f));
const server = load(SERVER.map((f) => "src/server/" + f));
const find = (files, re) => files.flatMap(([f, lines]) => lines.flatMap((l, i) => [...l.matchAll(re)].map((m) => `${f}:${i + 1} ${m[0].slice(0, 90)}`)));

console.log("\nWORDING — ONE VOICE");
t("log in, log out and sign up — never Sign in, Signed out or Join", find(app, /(["`>])(Sign in|Sign out|Signed out|Join)(?=["`<. ])(?! a community)/g));
t("a message is two sentences, not one with a dash", find([...app, ...admin], /(toast|uiConfirm|uiAlert|confirmIt|needAccount)\("[^"]* (—|\\u2014) [^"]*"/g));
t("nothing 'broke', and nothing is 'gone'", find([...app, ...server], /(["`>])(Something broke|That's gone|That [a-z]+ is gone)/g));
t("no slang on a button or a message", find([...app, ...admin], /(["`>])[^"`<>]*\b(Grab it|Grabbed|Hit \+|hit Resend|lands here|Pulled it)\b/g));
t("Delete post?, not Delete this post?", find([...app, ...admin], /(uiConfirm|confirmIt)\([^;]{0,40}"(Delete|Remove|Discard|Leave) (this|your) /g));
t("American spelling in messages", find([...app, ...admin], /(toast|uiConfirm|uiAlert|confirmIt)\("[^"]*\b(colours?|cancelled|favourites?)\b[^"]*"/g));

console.log("\nWORDING — THE SERVER'S ERRORS REACH MEMBERS AS WRITTEN");
/* the connector speaks a protocol to other programs, and these few never show on a screen */
const wire = /"(listed is logged by listing|private|no|no data|not found|unknown event)"/;
t("every error is a sentence, never a note to ourselves", find(server.filter(([f]) => !f.includes("/connector/")), /\berror: "[a-z][^"]*"/g).filter((h) => !wire.test(h)));
t("no error is joined with a dash", find(server.filter(([f]) => !/connector|knowledge|echo\/|admin\//.test(f)), /\berror: ["`][^"`]* — [^"`]*["`]/g));

console.log("\nWORDING — SENTENCES THAT GO TOGETHER");
t("no doubled full stops or question marks", find([...app, ...admin, ...server], /["`>][^"`<>]*[a-z](\.\.(?!\.)|\?\?(?=[ "`<]*[A-Z])|\?\.(?=["`<]))[^"`<>]*["`<]/g).filter((h) => !/\/\.\.|\.\.\//.test(h)));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
