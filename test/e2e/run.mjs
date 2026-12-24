/* TAP-THROUGH TESTS v1.0 — 2026-09-29
   A real browser walks the app the way a new member does, at phone size and
   at computer size, against a throwaway copy of the app (test/.tmp/e2e). It
   fails on crashes AND on glitches: a feed that repaints under your thumb, a
   count that moves twice, a menu that opens behind something, a screen that
   takes too long. Every bug we've fixed by hand gets a step here so it can't
   come back.

   Run:  npm run e2e        (needs Playwright + Chromium; CI installs them)
   On a failure the screenshot is in test/.tmp/e2e/shots/. */
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { spawn, execSync, execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const TMP = join(ROOT, "test", ".tmp", "e2e"), DATA = join(TMP, "data"), SHOTS = join(TMP, "shots");
rmSync(TMP, { recursive: true, force: true });
mkdirSync(join(DATA, "uploads"), { recursive: true });
mkdirSync(SHOTS, { recursive: true });
const PORT = 8800 + Math.floor(Math.random() * 150), B = `http://localhost:${PORT}`;
const PASS = "longpassword123";

/* ---- Playwright: the project's copy (CI) or a global one (a dev box) ---- */
async function loadPlaywright() {
  try { return await import("playwright"); } catch {}
  const g = execSync("npm root -g").toString().trim();
  return createRequire(pathToFileURL(join(g, "noop.js")))("playwright");
}
const { chromium } = await loadPlaywright();
const exe = process.env.CHROMIUM_PATH || (process.env.PLAYWRIGHT_BROWSERS_PATH === "/opt/pw-browsers" ? "/opt/pw-browsers/chromium" : undefined);

/* ---- test media, made here: no fixtures to keep in git ---- */
// 1×1 PNGs in a few colours (browsers stretch them; the layout is what's tested)
const PNG = ["iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYPgPAAEDAQAIicLsAAAAAElFTkSuQmCC",
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC",
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNg+M8AAAICAQB7CYF4AAAAAElFTkSuQmCC"];
function wav(seconds, hz) {   // a sine tone, 16-bit mono 22.05kHz
  const rate = 22050, n = Math.floor(seconds * rate), buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * hz * i / rate) * 8000), 44 + i * 2);
  return buf;
}
for (let i = 0; i < 6; i++) writeFileSync(join(DATA, "uploads", `e2e-p${i}.png`), Buffer.from(PNG[i % 3], "base64"));
for (let i = 0; i < 3; i++) writeFileSync(join(DATA, "uploads", `e2e-t${i}.wav`), wav(3, 330 + 110 * i));
const UPLOAD_PNG = join(TMP, "upload.png");
writeFileSync(UPLOAD_PNG, Buffer.from(PNG[0], "base64"));
const UPLOAD_PNG2 = join(TMP, "upload2.png"), UPLOAD_PNG3 = join(TMP, "upload3.png");
/* A 6-second clip for the video editor — WebM, because this Chromium has no H.264. */
const UPLOAD_WEBM = join(TMP, "clip.webm");
execFileSync((await import("ffmpeg-static")).default, ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=320x240:rate=25:duration=6",
  "-f", "lavfi", "-i", "sine=frequency=440:duration=6", "-c:v", "libvpx", "-b:v", "300k", "-c:a", "libvorbis", "-shortest", UPLOAD_WEBM]);
writeFileSync(UPLOAD_PNG2, Buffer.from(PNG[1], "base64")); writeFileSync(UPLOAD_PNG3, Buffer.from(PNG[2], "base64"));

/* ---- seed: two members, published work, three tracks ---- */
writeFileSync(join(TMP, "seed.mjs"), `
process.env.TNL_DATA=${JSON.stringify(DATA)};
const { db } = await import(${JSON.stringify(pathToFileURL(join(ROOT, "src", "db.js")).href)});
const bcrypt = (await import("bcryptjs")).default;
const h = bcrypt.hashSync(${JSON.stringify(PASS)}, 4), now = Date.now();
const ins = db.prepare("INSERT INTO users (username,display_name,email,role,roles,password_hash,email_verified,created_at,avatar_url) VALUES (?,?,?,?,?,?,1,?,'/uploads/e2e-p0.png')");   // a photo: voting needs one (2026-10-28)
const me = Number(ins.run("tester","Tester","tester@example.com","Producer",'["Producer"]',h,now).lastInsertRowid);
const friend = Number(ins.run("friend","Friend","friend@example.com","Graphic Designer",'["Graphic Designer"]',h,now).lastInsertRowid);
const post = db.prepare("INSERT INTO posts (author_id,channel,body,image_url,thumb_url,media_w,media_h,is_work,created_at) VALUES (?,?,?,?,?,?,?,1,?)");
// friend's session, so the poll step needn't sign in again (logins are rate-limited)
db.prepare("INSERT INTO sessions (token,user_id,created_at) VALUES (?,?,?)").run("e2e-friend-session", friend, now);
db.prepare("INSERT INTO sessions (token,user_id,created_at) VALUES (?,?,?)").run("e2e-tester-session", me, now);   // the admin-link step's log-in
for (let i = 0; i < 6; i++) post.run(friend, "graphic-design", "Piece " + (i + 1), "/uploads/e2e-p" + i + ".png", "/uploads/e2e-p" + i + ".png", 800, 1000, now - i * 60000);
// Piece 1 is a six-frame series (a carousel)
db.prepare("UPDATE posts SET images = ? WHERE body = 'Piece 1'").run(JSON.stringify([0, 1, 2, 3, 4, 5].map((i) => ({ url: "/uploads/e2e-p" + i + ".png", thumb: "/uploads/e2e-p" + i + ".png", w: 800, h: 1000 }))));
const tr = db.prepare("INSERT INTO tracks (user_id,title,url,artwork_url,description,duration_ms,bytes,created_at) VALUES (?,?,?,?,?,?,?,?)");
["Night Drive","Reagent","Paper Mode"].forEach((t, i) => tr.run(friend, t, "/uploads/e2e-t" + i + ".wav", i ? "" : "/uploads/e2e-p1.png", "", 3000, 1000, now - i * 1000));   // Night Drive has a cover
`);
execSync(`node --experimental-sqlite ${JSON.stringify(join(TMP, "seed.mjs"))}`, { cwd: ROOT, stdio: "pipe" });

/* ---- the app ---- */
const server = spawn(process.execPath, ["--experimental-sqlite", "src/server.js"], {
  cwd: ROOT, env: { ...process.env, TNL_DATA: DATA, PORT: String(PORT), PUBLIC_URL: B, SENTRY_DSN: "", ADMIN_EMAIL: "tester@example.com",
    // no boot backfill: its AAC copies of the seeded WAVs land mid-run, and this Chromium plays no AAC
    TNL_NO_VIDEO_FIX: "1",
    // the Systems page is walked with no keys (a GITHUB_TOKEN in the runner's own environment must not count)
    EV_NEW_VOTE_WAIT_MS: "0",   /* the 5-minute wait for new accounts is tested in honest.test.mjs; here the member who just joined votes */
    GITHUB_TOKEN: "", RAILWAY_API_TOKEN: "", RAILWAY_PROJECT_TOKEN: "", GOOGLE_SERVICE_ACCOUNT: "", META_ACCESS_TOKEN: "" }, stdio: ["ignore", "pipe", "pipe"] });
let serverLog = ""; server.stdout.on("data", (d) => (serverLog += d)); server.stderr.on("data", (d) => (serverLog += d));
const stop = () => { try { server.kill(); } catch {} };
process.on("exit", stop);
for (let i = 0; ; i++) {
  try { if ((await fetch(B + "/api/health")).ok) break; } catch {}
  if (i > 60) { console.log(serverLog); throw new Error("server didn't start"); }
  await new Promise((r) => setTimeout(r, 250));
}
/* The composer's picker opens from pickFiles (app/media/pick, 2026-11-04): tap where you add photos, then choose. */
const pcFiles = async (p, files) => { const [fc] = await Promise.all([p.waitForEvent("filechooser", { timeout: 8000 }), p.locator("#pcov [data-pcpick]").first().click()]); await fc.setFiles(files); };
/* 2026-11-05: a new post walks through steps (app/compose/composer-walk): straight to its last, caption & details */
/* one screen since 2026-12-23: toDetails opens More (Preview, Story, Advanced); toFirst comes back from the lab & #tags */
const toDetails = async (p) => { await p.evaluate(() => { if (PCOMPOSE && !PCOMPOSE.edit) { PCOMPOSE.step = "compose"; PCOMPOSE.more = true; render(); } }); await p.waitForSelector("#pcbody"); };
const toFirst = async (p) => { await p.evaluate(() => { if (PCOMPOSE && !PCOMPOSE.edit) { PCOMPOSE.step = "compose"; render(); } }); await p.waitForSelector("#pccancel"); };
const api = async (path, token, body) => (await fetch(B + path, {
  method: body ? "POST" : "GET", headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) },
  body: body ? JSON.stringify(body) : undefined })).json();
const login = (u) => api("/api/auth/login", null, { identifier: u, username: u, password: PASS });

/* ---- runner ---- */
let pass = 0, fail = 0;
const browser = await chromium.launch({ executablePath: exe, args: ["--autoplay-policy=no-user-gesture-required"] });
async function device(name, opts) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const problems = [];
  page.on("pageerror", (e) => problems.push("page error: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) problems.push("console: " + m.text()); });
  return { name, ctx, page, problems };
}
async function step(d, title, fn) {
  const before = d.problems.length;
  try {
    await fn(d.page);
    if (d.problems.length > before) throw new Error(d.problems.slice(before).join(" | "));
    pass++; console.log(`  ✓  [${d.name}] ${title}`);
  } catch (e) {
    fail++; console.log(`  ✗  [${d.name}] ${title}\n       ${String(e.message || e).split("\n")[0]}`);
    // on GitHub, also as an annotation — readable from the PR's checks without the log
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=tap-through::[${d.name}] ${title} — ${String(e.message || e).split("\n")[0].replace(/[\r\n%]/g, " ")}`);
    await d.page.screenshot({ path: join(SHOTS, `${d.name}-${title.replace(/[^a-z0-9]+/gi, "-")}.png`) }).catch(() => {});
  }
}
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
/* The app's ✕ and ‹ are a back (app/nav/back): the step lands a moment
   later. A page load fired in that moment is cut short (net::ERR_ABORTED),
   so every load here waits for the back to land first. */
const settled = (p) => p.waitForFunction(() => typeof NAVGO === "undefined" || (!NAVGO && !NAVBUSY), null, { timeout: 3000 }).catch(() => {});
async function settledGoto(p, url) {
  await settled(p);
  return p.goto(url);
}
async function throughDoor(p) {
  await p.waitForSelector("#enterOv", { timeout: 8000 }).catch(() => {});
  for (let k = 0; k < 25 && (await p.locator("#enterOv").count()); k++) {
    await p.locator("#enterOv").getByText("Enter the lab").click({ timeout: 1500 }).catch(() => {});
    await p.waitForTimeout(300);
  }
  ok(!(await p.locator("#enterOv").count()), "the door never opened");
}
async function signedIn(d, user) {
  const { token } = await login(user);
  await d.page.addInitScript((t) => { localStorage.setItem("tnl-token", t); localStorage.setItem("tnl-intro-seen", "1"); }, token);
  await settledGoto(d.page, B + "/");
  await throughDoor(d.page);
  await d.page.waitForFunction(() => typeof ME !== "undefined" && ME && SITE && "studioOpen" in SITE, null, { timeout: 8000 });
  return token;
}
const fast = async (p, ms, fn, what) => { const t = Date.now(); await fn(); const took = Date.now() - t; ok(took < ms, `${what} took ${took}ms (limit ${ms}ms)`); };

/* ================= 1. A new member, on a phone ================= */
console.log("\nNEW MEMBER · PHONE");
{
  const d = await device("phone-new", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = d.page;
  await step(d, "the door is glass, lit by the newest work — black mark by day, white by night — then opens into the Showroom", async () => {
    await settledGoto(p, B + "/");
    await p.waitForSelector("#enterOv .enter-m", { timeout: 8000 });
    const door = await p.evaluate(() => { const r = document.documentElement, was = r.dataset.theme, m = document.querySelector("#enterOv .enter-m"), o = getComputedStyle(document.querySelector("#enterOv .enter-fr"));
      r.dataset.theme = "light"; const day = getComputedStyle(m).filter; r.dataset.theme = "dark"; const night = getComputedStyle(m).filter; r.dataset.theme = was || "light";
      return { frost: o.backdropFilter, bg: o.backgroundColor, day, night }; });
    ok(/blur/.test(door.frost) && /\/ 0\.\d/.test(door.bg) && door.day === "invert(1)" && door.night === "none", "door: " + JSON.stringify(door));
    await p.waitForFunction(() => document.querySelectorAll("#enterOv .enter-art img.lit").length === 6, null, { timeout: 5000 });
    await throughDoor(p);
    await p.waitForFunction(() => !document.querySelector(".enter-out"), null, { timeout: 3000 });   // the melting copy takes itself away
    await fast(p, 4000, () => p.waitForSelector("#sr-grid .sr-card"), "Showroom cards");
  });
  await step(d, "night mode: the moon switches to night, the sun back to day, and it sticks", async () => {
    const th = () => p.evaluate(() => ({ attr: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor,
      saved: localStorage.getItem("tnl-theme"), btn: document.querySelector("[data-theme-set]")?.dataset.themeSet }));
    const t0 = await th();
    ok(t0.attr === "light" && t0.btn === "dark", "didn't start in day mode: " + JSON.stringify(t0));
    await p.locator(".top [data-theme-set]").tap(); await p.waitForTimeout(200);
    const t1 = await th();
    ok(t1.attr === "dark" && t1.bg === "rgb(0, 0, 0)" && t1.saved === "dark" && t1.btn === "light", "night didn't switch on: " + JSON.stringify(t1));
    await p.reload(); await p.waitForTimeout(600);
    ok((await th()).attr === "dark", "night didn't survive a reload");
    await throughDoor(p);
    await p.locator(".top [data-theme-set]").tap(); await p.waitForTimeout(200);
    const t2 = await th();
    ok(t2.attr === "light" && t2.bg === "rgb(255, 255, 255)" && t2.saved === "light", "day didn't come back: " + JSON.stringify(t2));
  });
  await step(d, "sign up: email → password → name → username → what you make", async () => {
    await p.locator("#joinBtn").tap();
    const nextOn = async () => { await p.waitForSelector("#gxnext:not([disabled])", { timeout: 4000 }); await p.locator("#gxnext").tap(); };
    /* 2026-10-20 "cleaner, centered, modern": the mark, centred words, the question in the middle of the screen */
    /* 2026-11-05: each step moves in (app/styles/motion.css, sign-up in motion) — measure once it has landed */
    const settle = () => p.waitForFunction(() => !document.getAnimations().some((a) => a.playState === "running" && a.effect && a.effect.getTiming().iterations !== Infinity), null, { timeout: 3000 }).catch(() => {});
    const look = async () => { await settle(); return lookNow(); };
    const lookNow = () => p.evaluate(() => { const h = document.querySelector(".gx-h"), r = h.getBoundingClientRect(), f = document.querySelector(".gxf, .gx-roles");
      return { mark: !!document.querySelector(".gx-body .gx-mk") && document.querySelector(".gx-mk").getBoundingClientRect().height > 30, centred: getComputedStyle(h).textAlign === "center",
        top: r.top / innerHeight, fieldUnder: f ? f.getBoundingClientRect().top > r.bottom : true }; });
    let L = await look();
    ok(L.mark && L.centred && L.top > 0.15 && L.top < 0.6 && L.fieldUnder, "the email screen isn't centred: " + JSON.stringify(L));
    await p.locator("#em").fill("newbie@example.com"); await nextOn();
    L = await look(); ok(L.mark && L.centred && L.top > 0.15, "the password screen isn't centred: " + JSON.stringify(L));
    // 2026-10-19 "passwords should be more complicated": a weak one keeps Next off, with the checklist saying why
    await p.locator("#pw").fill("password1"); await p.waitForTimeout(100);
    ok(await p.locator("#gxnext").isDisabled() && await p.locator("#pwr li.ok").count() < 3, "a common password was let through");
    await p.locator("#pw").fill("short1"); await p.waitForTimeout(100);
    ok(await p.locator("#gxnext").isDisabled(), "a short password was let through");
    await p.locator("#pw").fill("a-good-password7"); await p.waitForTimeout(100);
    ok(await p.locator("#pwr li.ok").count() === 3, "a good password doesn't tick every line");
    await nextOn();
    await p.locator("#dn").fill("New Member"); await nextOn();
    await p.locator("#un").fill("newmember"); await nextOn();   // waits for the live username check
    L = await look(); ok(L.centred && L.top < 0.15, "the long list of what you make should start at the top: " + JSON.stringify(L));
    /* 2026-11-05 sign-up in motion: the step moved in (and only once — typing or a pick doesn't move it again) */
    ok(await p.evaluate(() => document.querySelector(".gx-body.gx-in") && document.querySelector(".gx-prog i.now")), "the step didn't move in");
    await p.locator(".gx-roles [data-r]").first().tap();
    ok(await p.locator(".gx-roles [data-r].on").count() === 1 && await p.evaluate(() => /1 of 5/.test(document.querySelector("#rcount").textContent)), "the pick didn't land");
    await nextOn();
    await p.waitForFunction(() => typeof ME !== "undefined" && ME && ME.username === "newmember", null, { timeout: 6000 });
  });
  // 2026-10-18 onboarding: "walk through all of the app's features and profile creation"
  await step(d, "after joining: photo, your colour, a line about you, people, then the walkthrough lands in the app", async () => {
    /* "accounts should be prompted to verify their email": the step after joining (mail is off in tests, so it's
       opened here), and it moves on by itself once the link has been tapped */
    await p.evaluate(() => { GFLOW.step = "verify"; window.__v = false; api.authStatus = async () => ({ verified: window.__v }); render(); });
    await p.waitForSelector("#gxresend");
    await p.locator("#gxnext").tap(); await p.waitForTimeout(300);
    ok(/Not confirmed yet/.test(await p.locator(".gx-err").innerText()), "I've confirmed my email didn't say it isn't yet");
    await p.evaluate(() => { window.__v = true; });
    await p.waitForFunction(() => GFLOW && GFLOW.step === "photo", null, { timeout: 7000 });
    /* "uploading a picture in the onboarding doesn't work": it uploads and shows */
    await p.locator("#gxfile").setInputFiles(join(ROOT, "public/icon-512.png"));
    await p.waitForFunction(() => ME && ME.avatarUrl, null, { timeout: 8000 });
    await p.waitForSelector(".gx-av img", { timeout: 4000 });
    ok((await p.locator("#gxnext").innerText()) === "Next", "the photo step still asks for a photo after one uploaded");
    await p.locator("#gxnext").tap(); await p.waitForTimeout(300);
    await p.waitForSelector("[data-gxacc]", { timeout: 4000 });
    const pick = await p.evaluate(() => Object.keys(ACCENTS).find((k) => k !== "lab" && !ACCENTS[k].legacy));
    await p.locator(`[data-gxacc="${pick}"]`).tap();
    await p.waitForFunction((k) => ME && ME.accent === k, pick, { timeout: 4000 });
    ok(await p.evaluate((k) => getComputedStyle(document.documentElement).getPropertyValue("--accent-fill").trim().toLowerCase() === ACCENTS[k].hex.toLowerCase(), pick), "the colour didn't go on at once");
    /* 2026-10-20 "add more colors including black": Black is black by day and wears white at night, never black on black */
    const fill = () => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent-fill").trim().toUpperCase());
    await p.locator('[data-gxacc="black"]').tap();
    await p.waitForFunction(() => ME && ME.accent === "black", null, { timeout: 4000 });
    ok(await fill() === "#000000", "Black isn't black by day");
    await p.evaluate(() => { setTheme("dark"); render(); }); await p.waitForTimeout(150);
    ok(await fill() === "#FFFFFF", "Black is black on the night screen");
    ok(await p.evaluate(() => getComputedStyle(document.querySelector(".gx-tint")).getPropertyValue("--ring").trim().toUpperCase() === "#FFFFFF"), "Black's ring vanishes at night");
    await p.evaluate(() => { setTheme("light"); render(); }); await p.waitForTimeout(150);
    await p.locator(`[data-gxacc="${pick}"]`).tap();
    await p.waitForFunction((k) => ME && ME.accent === k, pick, { timeout: 4000 });
    await p.locator("#gxnext").tap();
    await p.waitForSelector("#gxbio", { timeout: 4000 });
    await p.locator("#gxbio").fill("Painter. Big walls, small zines.");
    await p.locator("#gxig").fill("@newmember_art");
    await p.locator("#gxnext").tap();
    await p.waitForFunction(() => ME && ME.bio === "Painter. Big walls, small zines.", null, { timeout: 4000 });
    ok(await p.evaluate(() => (ME.links || []).some((l) => /instagram\.com\/newmember_art$/.test(l.url))), "the Instagram link didn't save");
    if (await p.locator(".gx-people").count()) await p.locator("#gxnext").tap();
    await p.waitForSelector(".tour-card", { timeout: 4000 });
    const cards = await p.evaluate(() => TOUR.length);
    ok(cards === 7 && /Showroom/.test(await p.locator(".tour-card h1").innerText()), "the walkthrough didn't start with the Showroom");
    ok(await p.locator(".tour-dots i").count() === cards + 1, "the dots don't match the cards");
    for (let k = 0; k < cards; k++) { await p.locator("#tournext").tap(); await p.waitForTimeout(80); }
    ok(/Welcome to LABS, New/.test(await p.locator(".tour-card h1").innerText()), "the last card isn't the welcome");
    await p.locator("#tournext").tap();
    await p.waitForSelector(".app > .nav", { timeout: 4000 });
    ok(await p.evaluate(() => !GATE), "still inside the sign-up screens");
  });
  await step(d, "a new member's Get started list: ticks what's done, every line goes somewhere, ✕ puts it away", async () => {
    await p.waitForSelector("#gs .gs-i", { timeout: 6000 });
    const st = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll("#gs [data-gs]")].map((b) => [b.dataset.gs, b.classList.contains("done")])));
    ok(st.colour && st.bio && st.photo && !st.post && !st.share, "the list doesn't match what they've done: " + JSON.stringify(st));
    await p.locator('#gs [data-gs="lab"]').tap(); await p.waitForTimeout(300);
    ok(await p.evaluate(() => TAB === "labs"), "Visit a lab didn't open the labs");
    await p.evaluate(() => openLab(LABS[0].id)); await p.waitForTimeout(200);
    await p.evaluate(() => { LAB = null; CH = null; TAB = "showroom"; render(); });
    await p.waitForSelector("#gs", { timeout: 4000 });
    ok(await p.locator('#gs [data-gs="lab"].done').count() === 1, "stepping into a lab didn't tick it off");
    await p.locator("#gsx").tap(); await p.waitForTimeout(200);
    await p.evaluate(() => render()); await p.waitForTimeout(200);
    ok(!(await p.locator("#gs").count()), "✕ didn't put the list away");
  });
  /* 2026-11-14, design language v2.2: an empty screen has one line and one button. 92 of 180 people who saw their own
     empty profile in a month left it; the Work tab said "No posts yet Posts you make with others appear here." */
  await step(d, "your own empty profile: one line and one black button, Create your first post, that opens a new post", async () => {
    await p.evaluate(() => openProfile(ME.username));
    await p.waitForSelector(".pf-first [data-pfirst]", { timeout: 6000 });
    const e = await p.evaluate(() => { const b = document.querySelector(".pf-first [data-pfirst]"), s = getComputedStyle(b);
      return { line: document.querySelector(".pf-first p").textContent, label: b.textContent.trim(), bg: s.backgroundColor, h: b.getBoundingClientRect().height,
        buttons: document.querySelectorAll(".pf-first button, .pf-first a").length, old: /Hit \+ Post/.test(document.querySelector(".pf-first").textContent) }; });
    ok(e.line === "Your posts appear here." && e.label === "Create your first post" && e.bg === "rgb(0, 0, 0)" && e.h >= 44 && e.buttons === 1 && !e.old,
      "the empty profile should be one line and one black button: " + JSON.stringify(e));
    await p.locator(".pf-first [data-pfirst]").tap();
    await p.waitForFunction(() => !!PCOMPOSE, null, { timeout: 4000 });
    await p.evaluate(() => { PCOMPOSE = null; PROFILE = null; TAB = "showroom"; render(); }); await p.waitForTimeout(200);
  });
  await step(d, "≡ → How LABS works opens the walkthrough again", async () => {
    await p.evaluate(() => openTour()); await p.waitForSelector(".tour-card");
    const n = await p.evaluate(() => TOUR.length);
    for (let k = 0; k < n; k++) await p.locator("#tournext").tap();
    ok(/You're all set/.test(await p.locator(".tour-card h1").innerText()) && (await p.locator("#tournext").innerText()) === "Done", "the reopened walkthrough doesn't end on Done");
    await p.locator("#tournext").tap(); await p.waitForTimeout(200);
    ok(await p.evaluate(() => !GATE), "Done didn't close it");
  });
  // 2026-10-20: "having to go back to the enter the labs screen after you're already in the app"
  await step(d, "once in, coming back from another page or reloading goes straight in; a new tab still gets the door", async () => {
    await settledGoto(p, B + "/terms"); await p.goBack(); await p.waitForFunction(() => typeof ME !== "undefined" && ME, null, { timeout: 8000 });
    await p.waitForTimeout(400);
    ok(await p.locator("#enterOv").count() === 0, "back from another page showed the door again");
    await p.reload(); await p.waitForFunction(() => typeof ME !== "undefined" && ME, null, { timeout: 8000 }); await p.waitForTimeout(400);
    ok(await p.locator("#enterOv").count() === 0, "a reload showed the door again");
    const t2 = await d.ctx.newPage(); await t2.goto(B + "/");
    ok(await t2.waitForSelector("#enterOv", { timeout: 8000 }).then(() => true, () => false), "a fresh tab skipped the door");
    await t2.close();
  });
  await d.ctx.close();
}

/* ================= 2. A member, on a phone ================= */
console.log("\nMEMBER · PHONE");
{
  const d = await device("phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = d.page;
  const token = await signedIn(d, "tester");
  const card = () => p.evaluate(() => { const b = document.querySelector("#sr-grid [data-like]");
    return { id: b.dataset.like, on: b.classList.contains("on"), n: b.querySelector(".igact-n").textContent }; });
  const serverPost = async (id) => (await api("/api/feed/showroom", token)).posts.find((x) => String(x.id) === id);

  /* 2026-12-23 glass: "add the glass design into our design language and update the whole app" */
  // 2026-12-23 "update the whole app to match Claude's user interface": a phone's menu slides in beside the tab bar
  await step(d, "the menu button slides the sidebar in: New post, Search, the sections and you; a tap beside it, or back, closes it; a row goes there", async () => {
    const shut = () => p.waitForFunction(() => !SIDEOPEN && !document.querySelector("#sdbg"), null, { timeout: 3000 });
    ok(await p.locator(".side").count() === 0 && await p.locator(".app > .nav").count() === 1, "the sidebar is up by itself, or the tab bar is gone");
    await p.locator("#sideopen").tap(); await p.waitForSelector("#sdbg .side");
    const rows = await p.locator("#sdbg .sd").evaluateAll((e) => e.map((x) => x.getAttribute("aria-label")));
    ok(["New post", "Search", "Showroom", "Labs", "Messages", "Notifications", "Profile"].every((r) => rows.includes(r)), "rows missing: " + rows.join());
    ok(await p.evaluate(() => document.querySelectorAll("#searchBtn").length === 1 && document.querySelectorAll("#dmBtn").length === 1), "two of the same button");
    await p.waitForTimeout(400); await p.touchscreen.tap(380, 400); await shut(); await settled(p);
    await p.locator("#sideopen").tap(); await p.waitForSelector("#sdbg"); await settled(p); await p.goBack(); await shut();
    await p.locator("#sideopen").tap(); await p.waitForSelector("#sdbg"); await p.locator('#sdbg .sd[aria-label="Labs"]').tap(); await shut();
    ok(await p.evaluate(() => TAB === "labs"), "the Labs row didn't open Labs");
    await settled(p); await p.goBack();   // a script can press back before the browser has noted the new screen (under 80ms; a thumb can't)
    await p.waitForFunction(() => TAB === "showroom", null, { timeout: 3000 });
    ok(await p.evaluate(() => !SIDEOPEN), "back from Labs opened the menu again instead of the Showroom");
  });
  await step(d, "glass: the feed runs under the top bar and the tab bar, starts and ends clear of both; nothing above switches the frost off", async () => {
    await p.evaluate(() => { TAB = "showroom"; PROFILE = null; render(); }); await p.waitForSelector("#sr-grid [data-like]"); await p.waitForTimeout(900);
    const look = () => p.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), s = document.querySelector("#showroom"), kids = [...s.children].filter((e) => e.offsetHeight);
      const off = []; for (const q of [".app > .nav", ".app > .top .ib"]) for (let e = document.querySelector(q).parentElement; e; e = e.parentElement) { const c = getComputedStyle(e); if (c.opacity !== "1" || c.filter !== "none" || (c.backdropFilter || "none") !== "none") off.push(q + " in " + e.className); }
      return { top: r("#showroom").top, end: r("#showroom").bottom, vh: innerHeight, vw: innerWidth, sw: document.documentElement.scrollWidth, bar: r(".app > .top").bottom, nav: r(".app > .nav").top, first: kids[0].getBoundingClientRect().top, last: kids[kids.length - 1].getBoundingClientRect().bottom,
        frost: getComputedStyle(document.querySelector(".app > .nav")).backdropFilter, off }; });
    let g = await look();
    ok(g.top <= 0 && g.end >= g.vh - 1 && g.first >= g.bar - 1 && /blur/.test(g.frost) && !g.off.length && g.sw <= g.vw, "the feed isn't under glass bars, or starts behind the top one: " + JSON.stringify(g));
    await p.evaluate(() => { const s = document.querySelector("#showroom"); s.scrollTop = s.scrollHeight; }); await p.waitForTimeout(200); g = await look();
    ok(g.last <= g.nav + 1, "the end of the feed hides behind the tab bar: " + JSON.stringify(g));
    await p.evaluate(() => { document.querySelector("#showroom").scrollTop = 0; TAB = "labs"; LAB = null; render(); }); await p.waitForSelector("#lxlist .lx");
    ok(await p.evaluate(() => [...document.querySelectorAll("#lxlist .lx")].every((e) => e.getBoundingClientRect().right <= innerWidth)), "a lab card runs off the side of the phone");
  });
  await step(d, "like: counts once, matches the server, feed doesn't repaint or jump", async () => {
    await p.evaluate(() => { TAB = "showroom"; render(); });
    await p.waitForSelector("#sr-grid [data-like]"); await p.waitForTimeout(600);
    await p.evaluate(() => { document.querySelector("#sr-grid .sr-card").dataset.mark = "e2e"; });
    await p.locator("#sr-grid [data-like]").first().evaluate((b) => b.scrollIntoView({ block: "center" })); await p.waitForTimeout(200);   // clear of the glass tab bar: a tap under it would make the browser scroll
    const scroll0 = await p.evaluate(() => document.getElementById("showroom").scrollTop);
    const c0 = await card();
    await p.locator("#sr-grid [data-like]").first().tap();
    await p.waitForTimeout(1200);
    const c1 = await card(), s = await serverPost(c0.id);
    ok(c1.id === c0.id, `the card under your thumb changed (${c0.id} → ${c1.id})`);
    ok(c1.on && Number(c1.n || 0) === Number(c0.n || 0) + 1, `count went ${c0.n || 0} → ${c1.n || 0}`);
    ok(s.likedByMe === true && s.likeCount === Number(c1.n), "screen and server disagree");
    ok(await p.evaluate(() => !!document.querySelector('#sr-grid .sr-card[data-mark="e2e"]')), "the feed repainted after a like");
    ok(await p.evaluate(() => document.getElementById("showroom").scrollTop) === scroll0, "the feed scrolled by itself");
  });
  await step(d, "a card on screen for a moment is a view, sent in a batch — nothing shown (2026-11-03)", async () => {
    const sent = [];
    await p.route("**/api/views", (r) => { sent.push(r.request().postDataJSON()); r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true,"n":1}' }); });
    await p.evaluate(() => { VSEEN.clear(); VQUEUE.length = 0; document.querySelectorAll(".sr-card[data-vw]").forEach((c) => delete c.dataset.vw); wireViews(); });
    await p.locator("#sr-grid .sr-card").first().scrollIntoViewIfNeeded();
    await p.waitForTimeout(6000);
    const ids = sent.flatMap((b) => b.ids || []);
    ok(ids.length > 0, "no view was sent after six seconds on the Showroom");
    ok(ids.every((x) => Number.isInteger(x)), "a view id that isn't a number");
    ok(await p.evaluate(() => !document.body.textContent.match(/\b\d+ views?\b/i)), "a view count is showing");
    await p.unroute("**/api/views");
  });
  await step(d, "five fast taps end where the server is", async () => {
    await p.evaluate(() => { const b = document.querySelector("#sr-grid [data-like]"); for (let i = 0; i < 5; i++) b.click(); });
    await p.waitForTimeout(1500);
    const c = await card(), s = await serverPost(c.id);
    ok(c.on === s.likedByMe && Number(c.n || 0) === s.likeCount, `screen ${c.on}/${c.n} vs server ${s.likedByMe}/${s.likeCount}`);
  });
  await step(d, "someone else's script error, or a slip once the app is up, never wipes the screen", async () => {
    // 2026-10-27: an iPad on the tournament, working, replaced by "Something broke · Script error."
    const sent = [];
    await p.route("**/api/client-error", (r) => { sent.push(r.request().postDataJSON()); r.fulfill({ status: 200, body: "{}" }); });
    await p.evaluate(() => {
      const fire = (o) => window.dispatchEvent(new ErrorEvent("error", o));
      fire({ message: "Script error.", filename: "", lineno: 0 });                                         // an extension / in-app browser
      fire({ message: "TypeError: x is undefined", filename: "chrome-extension://abc/inject.js", lineno: 3 });
      fire({ message: "TypeError: undefined is not an object (evaluating 'window._META.IABInnerFrame')", filename: location.href, lineno: 1 });
      fire({ message: "TypeError: ours", filename: location.href, lineno: 900, error: new TypeError("ours") }); // ours, after boot
    });
    await p.waitForTimeout(400);
    ok(!(await p.getByText("Something went wrong").count()), "the crash screen replaced the app");
    ok(await p.locator("#sr-grid").count(), "the Showroom is gone");
    ok(sent.length === 1 && /ours/.test(sent[0].message), "reported: " + JSON.stringify(sent.map((x) => x.message)));
    await p.unroute("**/api/client-error");
  });
  await step(d, "share keeps your place in the feed", async () => {
    await p.locator("#sr-grid [data-share]").nth(2).scrollIntoViewIfNeeded();
    const top = await p.evaluate(() => document.getElementById("showroom").scrollTop);
    ok(top > 0, "couldn't scroll the Showroom");
    await p.locator("#sr-grid [data-share]").nth(2).tap(); await p.waitForTimeout(400);
    ok(await p.evaluate(() => document.getElementById("showroom").scrollTop) === top, "share threw the feed to the top");
    await p.evaluate(() => closePicker()); await p.waitForTimeout(200);
  });
  /* 2026-11-15, the fix list's number 3: "every piece leads on" — opened posts were backed out of almost every time */
  await step(d, "an opened post leads on: its lab opens the lab, More from @artist opens their work, Next post and a sideways swipe go to the next piece, the swipe back returns", async () => {
    const at = await p.evaluate(() => { const i = SRPOSTS.findIndex((q, k) => k < SRPOSTS.length - 1 && !q.pending); openPost(SRPOSTS[i]); return i; });
    await p.waitForSelector("#ponext .po-nx", { timeout: 5000 });
    const ids = await p.evaluate((i) => [SRPOSTS[i].id, SRPOSTS[i + 1].id], at);
    ok(/Next post/.test(await p.locator("#ponext .po-nx").innerText()), "an opened post has no Next post");
    await p.locator("#ponext .po-nx").tap();
    await p.waitForFunction((id) => POSTOPEN && POSTOPEN.id === id, ids[1], { timeout: 4000 });
    ok(await p.evaluate(() => document.querySelector("#poov .po-body").scrollTop) === 0, "the next piece didn't open at its top");
    // a sideways swipe on the post (not its carousel): right goes back, left goes on
    const swipe = (dx) => p.evaluate((dx) => { const b = document.querySelector("#poov .po-body"), el = b.querySelector(".post-h") || b, r = el.getBoundingClientRect(), y = r.top + r.height / 2, x0 = innerWidth / 2;
      const t = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
      el.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [t(x0)], changedTouches: [t(x0)] }));
      el.dispatchEvent(new TouchEvent("touchend", { bubbles: true, touches: [], changedTouches: [t(x0 + dx)] })); }, dx);
    await swipe(160);
    await p.waitForFunction((id) => POSTOPEN && POSTOPEN.id === id, ids[0], { timeout: 4000 });
    await swipe(-160);
    await p.waitForFunction((id) => POSTOPEN && POSTOPEN.id === id, ids[1], { timeout: 4000 });
    // More from @artist: their other work, three across; a tap opens it here
    const who = await p.evaluate(() => POSTOPEN.author.username);
    await p.waitForFunction(() => document.querySelector("#ponext .po-more .po-mt img") || (POMORE[POSTOPEN.author.username] || []).filter((q) => q.id !== POSTOPEN.id && (q.imageUrl || (q.images || []).length)).length === 0, null, { timeout: 6000 });
    if (await p.locator("#ponext .po-more [data-popen]").count()) {
      ok(new RegExp("More from @" + who).test(await p.locator("#ponext").innerText()), "More from @artist isn't named");
      const other = await p.locator("#ponext .po-more [data-popen]").first().getAttribute("data-popen");
      await p.locator("#ponext .po-more [data-popen]").first().tap();
      await p.waitForFunction((id) => POSTOPEN && String(POSTOPEN.id) === id, other, { timeout: 4000 });
    }
    // the lab: a post in a lab says which, and one tap goes in
    const lp = await p.evaluate(() => { const q = SRPOSTS.find((x) => x.channel && x.channel !== "profile" && labOfCh(x.channel)); if (q) openPost(q); return q ? labOfCh(q.channel).id : null; });
    ok(lp, "no Showroom post in a lab to test with");
    await p.waitForSelector("#ponext [data-polab]", { timeout: 4000 });
    await p.locator("#ponext [data-polab]").tap();
    await p.waitForFunction((id) => !POSTOPEN && TAB === "labs" && LAB && LAB.id === id, lp, { timeout: 5000 });
    await p.evaluate(() => { TAB = "showroom"; LAB = null; render(); }); await p.waitForTimeout(300);
  });
  /* 2026-11-15, the fix list's number 5: 6 of 14 collab invites sat ignored — the invite gets "Decline" beside Accept */
  await step(d, "a collab invite on an opened post has Accept and Decline; Decline takes the invite away", async () => {
    const fp = await p.evaluate(() => SRPOSTS.find((q) => q.author.username === "friend" && !q.pending));
    ok(fp, "no post by friend in the Showroom to test with");
    const r = await api(`/api/posts/${fp.id}/collab`, "e2e-friend-session", { username: "tester" });
    ok(r.ok, "friend couldn't invite tester: " + JSON.stringify(r));
    const fresh = await api(`/api/posts/${fp.id}`, token);
    await p.evaluate((q) => openPost(q), fresh.post || fresh);
    await p.waitForSelector(`#poov [data-decline="${fp.id}"]`, { timeout: 5000 });
    ok(await p.locator(`#poov [data-accept="${fp.id}"]`).isVisible() && /Decline/.test(await p.locator(`#poov [data-decline="${fp.id}"]`).innerText()), "the invite doesn't offer Accept and Decline");
    await p.locator(`#poov [data-decline="${fp.id}"]`).tap();
    await p.waitForFunction((id) => !document.querySelector(`#poov [data-decline="${id}"]`) && !document.querySelector(`#poov [data-accept="${id}"]`), fp.id, { timeout: 4000 });
    const after = await api(`/api/posts/${fp.id}`, token);
    ok(!((after.post || after).collaborators || []).some((c) => c.username === "tester"), "the invite is still there on the server");
    await p.evaluate(() => { POSTOPEN = null; render(); });
  });
  await step(d, "share from an opened post: menu on top, Into a lab works", async () => {
    await p.evaluate(() => openPost(SRPOSTS[1])); await p.waitForSelector(".po-ov [data-share]");
    await p.locator(".po-ov [data-share]").first().tap(); await p.waitForTimeout(300);
    ok(await p.evaluate(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight * 0.7); return !!(e && e.closest(".pick")); }), "the share menu opened behind the post");
    await p.locator(".pick").getByText("Share to a lab", { exact: true }).tap(); await p.waitForTimeout(300);
    await p.locator(".pick").getByText(/general/i).first().tap();
    await p.waitForFunction(() => /Sent to/.test(TOASTT || ""), null, { timeout: 4000 });   // 2026-10-21: "Sent", not "Shared" — Share is for sending out
    await p.evaluate(() => { POSTOPEN = null; render(); });
  });
  /* "Make it so I can share a post off the app to IG stories" (2026-10-08). */
  await step(d, "Instagram Story: the share menu makes a 1080×1920 card; one tap shares the picture and copies the link", async () => {
    await p.evaluate(() => { window.__igs = []; window.__clip = "";
      navigator.canShare = (d) => !!(d && d.files); navigator.share = (d) => { window.__igs.push(d); return Promise.resolve(); };
      navigator.clipboard.writeText = (t) => { window.__clip = t; return Promise.resolve(); }; });
    const pid = await p.evaluate(() => (SRPOSTS.find((x) => x.imageUrl && x.isWork) || {}).id);
    ok(pid, "no published picture in the Showroom to share");
    await p.locator(`#sr-grid [data-share="${pid}"]`).first().tap(); await p.waitForTimeout(300);
    await p.locator(".pick").getByText("Instagram Story", { exact: true }).tap();
    await p.waitForSelector("#igsbg");
    await p.waitForFunction(() => { const b = document.querySelector("#igsgo"); return b && !b.disabled; }, null, { timeout: 15000 });
    const size = await p.evaluate(() => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.naturalWidth + "x" + i.naturalHeight); i.onerror = () => ok("error"); i.src = IGS.img; }));
    ok(size === "1080x1920", "story card is " + size);
    await p.locator("#igsgo").tap(); await p.waitForTimeout(400);
    const r = await p.evaluate(() => ({ n: __igs.length, type: __igs[0] && __igs[0].files && __igs[0].files[0].type, clip: __clip }));
    ok(r.n === 1 && r.type === "image/png", "the share sheet didn't get the lossless picture: " + JSON.stringify(r));
    ok(new RegExp("/p/" + pid + "$").test(r.clip), "the link wasn't copied for the sticker: " + r.clip);
    await p.locator("#igsx").tap();
    ok(await p.locator("#igsbg").count() === 0, "the Story sheet didn't close");
  });
  /* "Is there any way the music from a post plays in the share cards on Instagram?" (2026-10-11) */
  await step(d, "Instagram Story with a song: the 15-second video is what's shared; if it can't be made, the picture goes", async () => {
    const pid = await p.evaluate(() => (SRPOSTS.find((x) => x.imageUrl && x.isWork) || {}).id);
    /* the video answered in the page (the service worker fetches /p/… itself, past Playwright's routes) */
    await p.evaluate(() => { window.__mp4 = 200; const f = window.fetch; window.__fetch = f;
      window.fetch = (u, o) => /story\.mp4$/.test(String(u)) ? Promise.resolve(new Response(window.__mp4 === 200 ? new Uint8Array(4096) : "", { status: window.__mp4, headers: { "content-type": "video/mp4" } })) : f(u, o); });
    const open = () => p.evaluate((pid) => { window.__igs = []; igStoryOpen(`/p/${pid}/story.jpg`, location.origin + "/p/" + pid, `/p/${pid}/story.mp4`); }, pid);
    try {
      await open();
      await p.waitForFunction(() => { const b = document.querySelector("#igsgo"); return b && !b.disabled; }, null, { timeout: 15000 });
      ok(/with the song/.test(await p.locator(".igs-song").innerText({ timeout: 3000 })), "the sheet doesn't say the song comes with it");
      await p.locator("#igsgo").tap(); await p.waitForTimeout(300);
      let r = await p.evaluate(() => __igs[0] && __igs[0].files[0].type);
      ok(r === "video/mp4", "the share sheet didn't get the video: " + r);
      await p.locator("#igsx").tap();
      await p.evaluate(() => { window.__mp4 = 503; }); await open();
      await p.waitForFunction(() => { const b = document.querySelector("#igsgo"); return b && !b.disabled; }, null, { timeout: 15000 });
      await p.locator("#igsgo").tap(); await p.waitForTimeout(300);
      r = await p.evaluate(() => __igs[0] && __igs[0].files[0].type);
      ok(r === "image/png", "no video, and the picture didn't go either: " + r);
    } finally { await p.evaluate(() => { window.fetch = window.__fetch; IGS = null; igsPaint(); }); }
  });
  await step(d, "carousel: starts on 1, counter follows the swipe, a refresh keeps your slide", async () => {
    await p.evaluate(() => { POSTOPEN = null; TAB = "showroom"; render(); });
    const sel = "#sr-grid [data-caro] .caro-t";
    await p.waitForSelector(sel); await p.locator(sel).first().scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
    const at = () => p.evaluate((s) => { const t = document.querySelector(s), c = t.closest("[data-caro]");
      return { i: Math.round(t.scrollLeft / t.clientWidth), n: c.querySelector(".caro-n").textContent }; }, sel);
    let a = await at(); ok(a.i === 0 && a.n.startsWith("1/"), `didn't start on slide 1 (${JSON.stringify(a)})`);
    // the layout moving it, with no finger on it, must not leave it on another slide
    await p.evaluate((s) => { const t = document.querySelector(s); t.scrollLeft = t.clientWidth * 4; }, sel); await p.waitForTimeout(300);
    a = await at(); ok(a.i === 0 && a.n.startsWith("1/"), `a scroll nobody made moved it to ${JSON.stringify(a)}`);
    // a swipe: the counter must change while the frames move, not after they stop
    const seen = await p.evaluate((s) => new Promise((done) => {
      const t = document.querySelector(s), w = t.clientWidth, n = t.closest("[data-caro]").querySelector(".caro-n"), out = [];
      t.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); t.style.scrollSnapType = "none";
      let x = 0; const tick = () => { x += w / 12; t.scrollLeft = x;
        requestAnimationFrame(() => { out.push(n.textContent); if (x < w * 2.2) requestAnimationFrame(tick); else { t.style.scrollSnapType = ""; done(out); } }); };
      tick(); }), sel);
    ok(seen.slice(0, 10).includes("2/6"), `the counter lagged the swipe (${seen.slice(0, 10).join(" ")})`);
    await p.waitForTimeout(300); a = await at(); ok(a.n === "3/6" && a.i === 2, `landed wrong (${JSON.stringify(a)})`);
    await p.evaluate(() => render()); await p.waitForTimeout(400);
    a = await at(); ok(a.n === "3/6" && a.i === 2, `a refresh threw it back (${JSON.stringify(a)})`);
    const id = await p.evaluate((s) => document.querySelector(s).closest("[data-caro]").dataset.caro.replace(/^s/, ""), sel);
    await p.evaluate((id) => openPostById(Number(id)), id); await p.waitForSelector("#poov [data-caro]"); await p.waitForTimeout(400);
    const o = await p.evaluate(() => { const t = document.querySelector("#poov [data-caro] .caro-t"); return { i: Math.round(t.scrollLeft / t.clientWidth), n: t.closest("[data-caro]").querySelector(".caro-n").textContent }; });
    ok(o.i === 0 && o.n.startsWith("1/"), `the opened post didn't start on slide 1 (${JSON.stringify(o)})`);
    await p.evaluate(() => { POSTOPEN = null; render(); });
  });
  /* Fluid (app/nav/motion.js): places are kept, the tab glides you up,
     double-tap likes, screens move. */
  const srTop = () => p.evaluate(() => document.getElementById("showroom")?.scrollTop ?? -1);
  /* "Glitches etc" (Jorge's recording, 2026-10-13): a carousel of differently shaped pictures landed
     half a slide off, the first sat in a grey box, and the feed jumped as slides loaded. */
  await step(d, "carousel of mixed shapes: the first picture sets the frame, it's sized before anything loads, every slide is exactly the frame", async () => {
    await p.evaluate(() => { POSTOPEN = null; TAB = "showroom"; render(); });
    const id = await p.evaluate(() => { IMG_RETRY_MS = 300; const x = SRPOSTS.find((q) => q.images && q.images.length > 2); x.__orig = x.images;
      x.images = x.images.slice(0, 3).map((im, i) => Object.assign({}, im, [{ w: 1600, h: 900 }, { w: 800, h: 1400 }, { w: 1000, h: 1000 }][i])); render(); return x.id; });
    const m = await p.evaluate((id) => { const c = document.querySelector(`#sr-grid [data-caro="s${id}"]`), t = c.querySelector(".caro-t"), tw = t.clientWidth, th = t.clientHeight;
      return { ratio: +(tw / th).toFixed(2), style: t.style.aspectRatio, slides: [...t.querySelectorAll(".caro-i")].map((im) => [Math.round(im.getBoundingClientRect().width - tw), Math.round(im.getBoundingClientRect().height - th)]) }; }, id);
    ok(Math.abs(m.ratio - 1.78) < 0.03 && m.style, "the frame isn't the first picture's shape, set before loading: " + JSON.stringify(m));
    ok(m.slides.every(([w, h]) => Math.abs(w) <= 1 && Math.abs(h) <= 1), "slides aren't exactly the frame (they'd land half on): " + JSON.stringify(m.slides));
    await p.evaluate((id) => { const x = SRPOSTS.find((q) => q.id === id); if (x && x.__orig) { x.images = x.__orig; delete x.__orig; } render(); }, id);   // only if it's still the object that was changed: a Showroom refresh mid-step brings a fresh one, already right (2026-11-15: restoring from a fresh one wiped its pictures)
  });
  /* Fix today's issues (2026-10-13): one July carousel lost 7 of its 8 pictures on the server and the
     Showroom showed swipeable blank slides; browsers asked for /favicon.ico 33 times a day and got nothing. */
  await step(d, "a carousel with pictures missing from the server drops those slides and counts what's left; the site icon loads", async () => {
    const fav = await fetch(B + "/favicon.ico");
    ok(fav.status === 200 && /icon|image/.test(fav.headers.get("content-type") || ""), "no /favicon.ico: " + fav.status + " " + fav.headers.get("content-type"));
    await p.evaluate(() => { POSTOPEN = null; TAB = "showroom"; render(); });
    /* 2026-11-10: the feed can be mid-refresh right after the repaint — wait for the carousel post instead of assuming it's there (failed twice on #254 with "reading 'images'") */
    await p.waitForFunction(() => SRPOSTS.some((q) => q.images && q.images.length > 2), null, { timeout: 8000 });
    const id = await p.evaluate(() => { const x = SRPOSTS.find((q) => q.images && q.images.length > 2); x.__orig = x.images;
      x.images = [x.images[0], { url: "/uploads/missing-1.jpg", w: 800, h: 1000 }, x.images[1], { url: "/uploads/missing-2.jpg", w: 800, h: 1000 }]; render(); return x.id; });
    const cnt = (id) => p.evaluate((id) => { const c = document.querySelector(`#sr-grid [data-caro="s${id}"]`); return c ? { slides: c.querySelectorAll(".caro-i").length, dots: c.querySelectorAll(".caro-d span").length, n: c.querySelector(".caro-n") && c.querySelector(".caro-n").textContent } : null; }, id);
    await p.waitForFunction((id) => { const c = document.querySelector(`#sr-grid [data-caro="s${id}"]`); return c && c.querySelectorAll(".caro-i").length === 2; }, id, { timeout: 6000 }).catch(() => {});
    let r = await cnt(id);
    ok(r && r.slides === 2 && r.dots === 2 && r.n === "1/2", "the missing slides are still in the carousel: " + JSON.stringify(r));
    await p.evaluate(() => render());
    r = await cnt(id);
    ok(r && r.slides === 2 && r.n === "1/2", "a repaint brought the missing slides back: " + JSON.stringify(r));
    await p.evaluate((id) => { const x = SRPOSTS.find((q) => q.id === id); if (x && x.__orig) { x.images = x.__orig; delete x.__orig; } render(); }, id);   // only if it's still the object that was changed: a Showroom refresh mid-step brings a fresh one, already right (2026-11-15: restoring from a fresh one wiped its pictures)
    /* 2026-11-15: a picture that fails once (a deploy's restart, a weak signal) is tried again before it's called unavailable —
       290 pictures "failed" on the Showroom in a month, most of them still on the server */
    /* a real file that isn't there the first time and is the second (the app's own cache layer answers pictures, so a pretend failure never reaches it) */
    rmSync(join(DATA, "uploads", "e2e-flaky.png"), { force: true });
    await p.evaluate(() => { IMG_RETRY_MS = 1500; const x = SRPOSTS.find((q) => q.imageUrl && !(q.images && q.images.length > 1)); x.__u = [x.imageUrl, x.thumbUrl, x.images]; x.imageUrl = x.thumbUrl = "/uploads/e2e-flaky.png"; x.images = null; window.__flaky = x.id; render();
      const c = document.querySelector(`#sr-grid .sr-card[data-pid="${x.id}"]`); if (c) c.scrollIntoView({ block: "center" }); });   // on screen: a picture further down waits to be asked for
    await p.waitForFunction(() => IMGRETRY.has("/uploads/e2e-flaky.png"), null, { timeout: 6000 });   // it failed once
    ok(await p.evaluate(() => !BADIMG.has("/uploads/e2e-flaky.png") && !document.querySelector(`#sr-grid .sr-card[data-pid="${window.__flaky}"] .img-gone`)), "one failure was enough to call the picture unavailable");
    writeFileSync(join(DATA, "uploads", "e2e-flaky.png"), Buffer.from(PNG[0], "base64"));   // and now it's there
    await p.waitForFunction(() => { const im = document.querySelector(`#sr-grid .sr-card[data-pid="${window.__flaky}"] img.sr-img`); return im && im.complete && im.naturalWidth > 0; }, null, { timeout: 8000 });
    ok(await p.evaluate(() => !document.querySelector(`#sr-grid .sr-card[data-pid="${window.__flaky}"] .img-gone`) && !BADIMG.has("/uploads/e2e-flaky.png")), "a picture that failed once and then loaded was still called unavailable");
    await p.evaluate(() => { const x = SRPOSTS.find((q) => q.id === window.__flaky); if (x && x.__u) { [x.imageUrl, x.thumbUrl, x.images] = x.__u; delete x.__u; } IMG_RETRY_MS = 2000; render(); });
  });
  await step(d, "back from a profile lands where you were in the feed", async () => {
    await p.evaluate(() => { TAB = "showroom"; PROFILE = null; render(); });
    await p.waitForSelector("#sr-grid .sr-card");
    await p.evaluate(() => { document.getElementById("showroom").scrollTop = 1200; }); await p.waitForTimeout(150);
    const y = await srTop(); ok(y > 600, "couldn't scroll the Showroom");
    ok(await p.evaluate(() => { openProfile("friend"); return !!document.querySelector("#app .sheet.mv-in"); }), "the profile didn't slide in");
    await p.waitForFunction(() => PROFILE && PROFILE.user, null, { timeout: 5000 });
    await p.evaluate(() => history.back()); await p.waitForFunction(() => !PROFILE, null, { timeout: 4000 }); await p.waitForTimeout(200);
    ok(Math.abs((await srTop()) - y) < 3, `came back at ${await srTop()}, was at ${y}`);
  });
  await step(d, "switching tabs and back keeps your place too", async () => {
    const y = await srTop();
    await p.locator('.nav [data-tab="labs"]').tap(); await p.waitForSelector(".lx-list");
    await p.locator('.nav [data-tab="showroom"]').tap(); await p.waitForSelector("#sr-grid");
    ok(Math.abs((await srTop()) - y) < 3, `came back at ${await srTop()}, was at ${y}`);
  });
  await step(d, "tapping the tab you're on glides to the top", async () => {
    ok((await srTop()) > 0, "not scrolled");
    await p.locator('.nav [data-tab="showroom"]').tap(); await p.waitForTimeout(900);
    ok((await srTop()) === 0, "still at " + (await srTop()));
  });
  await step(d, "double-tap a picture: liked, with the heart; one tap still opens the artist", async () => {
    const card = p.locator("#sr-grid .sr-card").nth(1);
    const img = card.locator(".sr-img, .caro-i").first();
    await img.scrollIntoViewIfNeeded();
    const id = await card.locator("[data-like]").getAttribute("data-like");
    const before = (await serverPost(id)).likedByMe;
    if (before) { await card.locator("[data-like]").tap(); await p.waitForTimeout(800); }
    await img.dblclick(); await p.waitForTimeout(150);
    ok(await p.locator(".mv-heart").count() === 1, "no heart");
    await p.waitForTimeout(900);
    ok((await serverPost(id)).likedByMe === true, "the double-tap didn't like it");
    ok(await card.locator("[data-like]").evaluate((b) => b.classList.contains("on")), "the heart button isn't on");
    ok(!(await p.evaluate(() => !!PROFILE)), "the double-tap opened the profile");
    await img.click(); await p.waitForFunction(() => PROFILE, null, { timeout: 2000 });
    await p.evaluate(() => { PROFILE = null; render(); });
  });
  /* The recording of 2026-09-30: tap comment mid-feed → the whole app
     repainted, pictures collapsed, the Showroom reshuffled, the feed jumped. */
  const underThumb = () => p.evaluate(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight * 0.3);
    const c = e && e.closest(".sr-card"); const b = c && c.querySelector("[data-like]"); return b ? b.dataset.like : null; });
  await step(d, "comment opens in place: the feed doesn't rebuild or jump, and a comment posts", async () => {
    await p.evaluate(() => { TAB = "showroom"; PROFILE = null; POSTOPEN = null; OPENCOMMENTS = null; render(); });
    await p.waitForSelector("#sr-grid .sr-card");
    const btn = p.locator("#sr-grid [data-comments]").nth(3);
    await btn.scrollIntoViewIfNeeded(); await p.waitForTimeout(200);
    await p.evaluate(() => document.querySelectorAll("#sr-grid .sr-card").forEach((c) => (c.dataset.mark = "keep")));
    const y = await srTop(), who = await underThumb();
    await btn.tap();
    await p.waitForSelector("#sr-grid #cdraft", { timeout: 4000 }); await p.waitForTimeout(400);
    ok(await p.evaluate(() => document.querySelectorAll('#sr-grid .sr-card:not([data-mark="keep"])').length) === 0, "cards were rebuilt");
    ok(await underThumb() === who, `the card under your thumb changed (${who} → ${await underThumb()})`);
    ok(Math.abs((await srTop()) - y) < 40, `the feed jumped: ${y} → ${await srTop()}`);
    await p.locator("#cdraft").fill("clean comment");
    await p.locator("#csend").tap();
    await p.waitForFunction(() => [...document.querySelectorAll("#sr-grid .ctext")].some((e) => /clean comment/.test(e.textContent)), null, { timeout: 5000 });
    ok(await p.evaluate(() => document.querySelectorAll('#sr-grid .sr-card:not([data-mark="keep"])').length) === 0, "sending rebuilt the cards");
    ok(await underThumb() === who, "sending moved the feed");
    await btn.tap(); await p.waitForTimeout(300);
    ok(!(await p.locator("#sr-grid #cdraft").count()), "tapping comment again didn't close it");
    ok(await p.locator("#sr-grid .ig-viewc").filter({ hasText: /View all \d+ comment/ }).count() > 0, "no View all after closing");
  });
  await step(d, "a background refresh that re-ranks the Showroom doesn't move the feed", async () => {
    const y = await srTop(), who = await underThumb();
    ok(who, "no card under the thumb");
    await p.evaluate(() => { window.__showroom = api.showroom; api.showroom = async () => { const d = await window.__showroom(); return { ...d, posts: [...d.posts].reverse() }; }; });
    await p.evaluate(() => loadShowroom(true)); await p.waitForTimeout(700);
    await p.evaluate(() => { api.showroom = window.__showroom; });   // the real ranking again
    ok(await underThumb() === who && Math.abs((await srTop()) - y) < 3, `moved: ${who}@${y} → ${await underThumb()}@${await srTop()}`);
    ok(await p.evaluate(() => document.querySelectorAll('#sr-grid .sr-card:not([data-mark="keep"])').length) === 0, "the grid was rebuilt");
    ok(await p.locator("#sr-new").isHidden(), "a reorder alone shouldn't offer new work");
  });
  /* 2026-12-23 "remake how posts show up to match Claude's user interface" */
  await step(d, "a post reads like a message, and an opened one like a conversation: the box floats, keeps your words, and ··· holds a comment's actions", async () => {
    const o = await p.evaluate(() => { const c = [...document.querySelectorAll("#sr-grid .sr-card")].find((x) => x.querySelector(".sr-body") && x.querySelector("img.sr-img") && x.querySelector("[data-comments]")); if (!c) return null;
      const y = (q) => c.querySelector(q).getBoundingClientRect().top, m = getComputedStyle(c.querySelector(".post-media"));
      return { id: +c.dataset.pid, order: [y(".sr-name"), y(".post-when"), y(".sr-body"), y(".post-media"), y(".sr-acts")], round: parseFloat(m.borderTopLeftRadius), name: c.querySelector(".sr-body b") }; });
    ok(o && o.order.every((v, i) => !i || v > o.order[i - 1]) && o.round > 0 && !o.name, "the card isn't name → time → words → the work → buttons, with the work a soft card: " + JSON.stringify(o));
    await p.evaluate((id) => openPostById(id), o.id);
    await p.waitForSelector("#poov .po-foot #cdraft", { timeout: 5000 }); await settled(p);
    const box = () => p.evaluate(() => { const r = document.querySelector("#poov .cform").getBoundingClientRect(); return { top: Math.round(r.top), gap: innerHeight - r.bottom }; });
    const b0 = await box();
    ok(b0.gap >= 0 && b0.gap < 60, "the comment box isn't floating at the bottom: " + JSON.stringify(b0));
    await p.evaluate(() => { document.querySelector("#poov .po-body").scrollTop = 400; });
    ok((await box()).top === b0.top, "the box scrolled away with the post");
    await p.locator("#poov #cdraft").fill("floating " + d.name); await p.locator("#poov #csend").tap();
    const mine = p.locator("#poov .crow").filter({ hasText: "floating " + d.name }).last();
    await mine.locator(".cmore").waitFor({ timeout: 6000 }); await settled(p);
    await p.locator("#poov #cdraft").fill("half written");
    await mine.locator(".cmore").tap(); await p.getByText("Edit", { exact: true }).last().tap();
    await p.waitForSelector("#poov #ccancel", { timeout: 4000 });
    ok((await p.locator("#poov #cdraft").inputValue()) === "floating " + d.name, "Edit didn't put the comment in the box");
    await p.locator("#poov #ccancel").tap();
    ok((await p.locator("#poov #cdraft").inputValue()) === "half written", "editing a comment threw away what you were writing");
    await p.evaluate(() => { POSTOPEN = null; OPENCOMMENTS = null; render(); }); await p.waitForTimeout(300);
  });
  /* 2026-10-14: every post anywhere — a Talk message, a share — made every open
     Showroom re-rank. Only new finished work refreshes it now, once, after a
     short random wait. */
  await step(d, "a Talk message or a share doesn't refresh the Showroom; new work refreshes it once", async () => {
    await p.evaluate(() => { TAB = "showroom"; PROFILE = null; POSTOPEN = null; OPENCOMMENTS = null; render(); });
    await p.waitForSelector("#sr-grid .sr-card");
    await p.waitForFunction(() => typeof es !== "undefined" && es && es.readyState === 1, null, { timeout: 8000 });
    await p.evaluate(() => { window.__srCalls = 0; window.__srReal = api.showroom; api.showroom = (...a) => { window.__srCalls++; return window.__srReal(...a); }; });
    const ft = "e2e-friend-session";
    await api("/api/posts", ft, { channel: "graphic-design", body: "just talking in the lab" });
    const someWork = (await api("/api/users/friend", ft)).posts.find((x) => x.isWork);
    await api("/api/posts/" + someWork.id + "/share", ft, { channel: "graphic-design" });
    await p.waitForTimeout(3200);
    const quiet = await p.evaluate(() => window.__srCalls);
    ok(quiet === 0, `a Talk message and a share refreshed the Showroom ${quiet} time(s)`);
    const a = await api("/api/posts", ft, { channel: "graphic-design", body: "Work A", imageUrl: "/uploads/e2e-p4.png", thumbUrl: "/uploads/e2e-p4.png", mediaW: 800, mediaH: 1000, isWork: true });
    const b = await api("/api/posts", ft, { channel: "graphic-design", body: "Work B", imageUrl: "/uploads/e2e-p5.png", thumbUrl: "/uploads/e2e-p5.png", mediaW: 800, mediaH: 1000, isWork: true });
    await p.waitForTimeout(3200);
    const calls = await p.evaluate(() => window.__srCalls);
    await p.evaluate(() => { api.showroom = window.__srReal; });
    for (const x of [a, b]) await fetch(B + "/api/posts/" + (x.post || x).id, { method: "DELETE", headers: { authorization: "Bearer " + ft } });
    await p.waitForTimeout(300);
    await p.evaluate(() => { SRNEW = null; const b = $("#sr-new"); if (b) b.hidden = true; });   // the two pieces are gone again
    ok(calls === 1, `two new pieces should refresh the Showroom once, not ${calls} time(s)`);
  });
  await step(d, "the first Showroom picture loads right away; the rest wait", async () => {
    const at = await p.evaluate(() => [...document.querySelectorAll("#sr-grid .sr-card")].slice(0, 2).map((c) => {
      const i = c.querySelector("img.sr-img, img.caro-i"); return i ? i.getAttribute("loading") + "/" + (i.getAttribute("fetchpriority") || "") : "none"; }));
    ok(at[0] === "eager/high", "first picture: " + at[0]);
    ok(at[1] === "lazy/" || at[1] === "none", "second picture: " + at[1]);
  });
  await step(d, "new work waits behind New work; tapping it shows it at the top", async () => {
    const { token: ft } = await login("friend");
    const made = await api("/api/posts", ft, { channel: "graphic-design", body: "Fresh one", imageUrl: "/uploads/e2e-p2.png", thumbUrl: "/uploads/e2e-p2.png", mediaW: 800, mediaH: 1000, isWork: true });
    const newId = String((made.post || made).id);
    const y = await srTop(), who = await underThumb();
    await p.evaluate(() => loadShowroom(true)); await p.waitForTimeout(700);
    ok(await p.locator("#sr-new").isVisible(), "no New work pill");
    ok(await underThumb() === who && Math.abs((await srTop()) - y) < 3, "new work pushed the feed");
    ok(!(await p.locator('#sr-grid [data-like="' + newId + '"]').count()), "new work slipped in under you");
    await p.locator("#sr-new").tap(); await p.waitForTimeout(900);
    ok((await srTop()) === 0, "didn't go to the top");
    ok(await p.locator('#sr-grid [data-like="' + newId + '"]').count() === 1, "the new work isn't there");
    ok(await p.locator("#sr-new").isHidden(), "the pill stayed");
  });
  // 2026-10-18: "New work doesn't go away" — an older piece rising into the top 60 isn't new, and a full repaint clears it
  await step(d, "New work only for newer work: an older piece moving up in the ranking doesn't raise it, and it clears after a full reload", async () => {
    const res = await p.evaluate(() => {
      const keep = SRPOSTS.slice(), hidden = () => document.querySelector("#sr-new").hidden;
      const old = keep[keep.length - 1], minus = keep.slice(0, -1), older = { ...old };
      SRPOSTS = minus; srPaint(); SRNEW = null; document.querySelector("#sr-new").hidden = true;
      srMerge([older, ...minus]);   // the same pieces, one older one back in the top 60
      const afterRankShift = hidden();
      const newer = { ...keep[0], id: Math.max(...keep.map((x) => Number(x.id))) + 1000 };
      srMerge([newer, ...SRPOSTS]);
      const afterNewer = hidden();
      return { afterRankShift, afterNewer, keep };
    });
    ok(res.afterRankShift, "an older piece moving into the Showroom raised New work");
    ok(!res.afterNewer, "genuinely newer work didn't raise New work");
    await p.evaluate(() => { SRPOSTS = []; render(); });   // off screen: the next load paints it all
    await p.evaluate(() => loadShowroom(true)); await p.waitForTimeout(600);
    ok(await p.locator("#sr-new").isHidden(), "New work stayed after the Showroom repainted in full");
    await p.evaluate(() => { render(); }); await p.waitForTimeout(200);
    ok(await p.locator("#sr-new").isHidden(), "New work came back on the next screen paint");
  });
  /* ---- the shop: sizes and colours, the listing page (2026-09-30) ---- */
  const toMarket = () => p.evaluate(async () => { PROFILE = null; TAB = "market"; MKTVIEW = "browse"; render(); await loadMarket(); render(); });
  /* 2026-11-03: a new listing is a walkthrough — one question a screen (app/market/sell-walk.js) */
  const walkTo = async (dept, cat, who) => {
    await toMarket();
    await p.locator('[data-mv="sell"]').first().tap();
    await p.waitForSelector(".sw", { timeout: 5000 });
    ok(await p.locator("#s-title").count() === 0 && await p.locator("[data-swdept]").count() === 9, "the walk doesn't start by asking what you're selling (nine broad departments)");
    await p.locator(`[data-swdept="${dept}"]`).tap();
    if (cat) { await p.waitForSelector(`[data-swcat="${cat}"]`); ok(await p.locator("[data-swdept]").count() === 0, "which kind should be a screen of its own"); await p.locator(`[data-swcat="${cat}"]`).tap(); }
    await p.waitForSelector(".sw [data-stype]", { timeout: 5000 });
    await p.locator(`.sw [data-stype="${who}"]`).tap();
    await p.waitForSelector("#sfile", { state: "attached" });
  };
  await step(d, "sell walkthrough: what → who → photos → words → sizes & stock → details → price → review → publish", async () => {
    await walkTo("Clothing", "Outerwear", "brand");
    ok(await p.evaluate(() => SELLFORM.category === "Outerwear" && SELLFORM.sellType === "brand" && SELLFORM.hasVariants === true), "the first two answers didn't land");
    await p.locator("#sw-next").tap(); await p.waitForTimeout(300);
    ok(await p.locator("#sfile").count() === 1, "Next let you past Photos with no photo");
    await p.locator("#sfile").setInputFiles(UPLOAD_PNG);
    await p.waitForSelector(".pf-img", { timeout: 8000 });
    await p.locator("#sw-next").tap(); await p.waitForSelector("#s-title");
    await p.locator("#s-title").fill("E2E Tee");
    await p.locator("#sw-next").tap(); await p.waitForSelector("[data-pvsize]");
    ok(await p.locator("#s-hasvar").isChecked() && await p.locator("#s-cond").count() === 0, "a brand doesn't start with sizes on");
    for (const s of ["S", "M", "L"]) await p.locator(`[data-pvsize="${s}"]`).tap();   // v2 (2026-10-18): Shopify-style options
    await p.locator("#pvrows .pv-row").nth(1).locator('[data-pvqty="1"]').tap();
    ok((await p.locator("#pvtot").textContent()).startsWith("4 in stock"), "running total: " + (await p.locator("#pvtot").textContent()));
    ok(await p.locator("#pvrows .pv-name").allTextContents().then((x) => x.join()) === "S,M,L", "rows aren't S, M, L");
    await p.locator("#sw-next").tap(); await p.waitForSelector("#sw-skip");
    ok(await p.locator("#s-cond").count() === 0 && await p.locator('[data-spec="fit"]').count() === 1, "Details for a brand's outerwear should ask fit, not condition");
    await p.locator("#sw-skip").tap(); await p.waitForSelector("#s-price");
    await p.locator("#s-price").fill("40"); await p.locator("#s-compare").fill("55");
    ok(/27% off/.test(await p.locator("#s-cmphint").textContent()), "no sale preview: " + (await p.locator("#s-cmphint").textContent()));
    await p.locator("#sw-next").tap(); await p.waitForSelector("#s-post");
    ok((await p.locator(".sw-row").allTextContents()).join(" ").includes("4 in stock across 3 options") && (await p.locator(".sw-title").textContent()) === "E2E Tee", "the review doesn't show the listing as it will be");
    await p.locator('[data-swgo="words"]').tap(); await p.waitForSelector("#s-title");
    ok(await p.locator("#s-title").inputValue() === "E2E Tee", "a review row doesn't go back to its step with what was typed");
    await p.evaluate(() => swGo("review")); await p.waitForSelector("#s-post");
    await p.locator("#s-post").tap();
    await p.waitForFunction(() => MKTVIEW === "detail" && MKTONE && MKTONE.title === "E2E Tee", null, { timeout: 8000 });
    const v = await p.evaluate(() => MKTONE.variants.map((x) => x.size + ":" + x.qty).join());
    ok(v === "S:1,M:2,L:1", "saved as " + v);
    ok(await p.evaluate(() => MKTONE.quantity) === 4, "total stock isn't 4");
    ok(await p.evaluate(() => MKTONE.compareAt === 5500 && MKTONE.wasPrice === 5500 && MKTONE.sale && MKTONE.category === "Outerwear"), "compare-at or category didn't save: " + JSON.stringify(await p.evaluate(() => [MKTONE.compareAt, MKTONE.wasPrice, MKTONE.category])));
    ok(/\$55\.00/.test(await p.locator(".dprice .mwas").textContent()), "the listing doesn't show $55 crossed out");
    ok(await p.evaluate(() => MKTONE.sellType === "brand" && MKTONE.condition === "New"), "not saved as a brand's new stock");
    ok(await p.evaluate(() => !localStorage.getItem(sdKey()) && !SELLFORM), "the draft wasn't cleared after publishing");
  });
  await step(d, "sell walkthrough: vintage asks condition and maker; one of one asks neither and has no stock to count; tagged 1 of 1", async () => {
    await walkTo("Clothing", "Tops", "vintage");
    await p.evaluate(() => swGo("details")); await p.waitForSelector("#s-cond");
    ok(await p.locator("#s-cond option").allTextContents().then((o) => !o.includes("New") && o.includes("Good")), "vintage condition list is wrong");
    ok((await p.locator('label[for="s-brand"]').textContent()) === "Brand / maker", "vintage brand label");
    await p.evaluate(() => swGo("who")); await p.waitForSelector('.sw [data-stype="custom"]');
    await p.locator('.sw [data-stype="custom"]').tap(); await p.waitForSelector("#sfile", { state: "attached" });
    await p.locator("#sfile").setInputFiles(UPLOAD_PNG);
    await p.waitForSelector(".pf-img", { timeout: 8000 });
    await p.locator("#sw-next").tap(); await p.waitForSelector("#s-title");
    await p.locator("#s-title").fill("E2E Custom Jacket");
    await p.locator("#sw-next").tap(); await p.waitForSelector("#s-size");
    ok(await p.locator("#s-hasvar").count() === 0 && await p.locator("#s-qty").count() === 0, "one of one shows stock controls");
    await p.locator("#s-size").fill("One size");
    await p.locator("#sw-next").tap(); await p.waitForSelector("#sw-skip");
    ok(await p.locator("#s-cond").count() === 0 && await p.locator("#s-brand").count() === 0, "one of one still asks condition or brand");
    await p.locator("#sw-next").tap(); await p.waitForSelector("#s-price");
    await p.locator("#s-price").fill("220");
    await p.locator("#sw-next").tap(); await p.waitForSelector("#s-post");
    /* 2026-10-20: a member can put their piece in the LABS Instagram shop (an admin's are always in, so no switch) */
    const admin = await p.evaluate(() => !!ME.isAdmin);
    ok(await p.locator("#s-ig").count() === (admin ? 0 : 1), "the Instagram shop switch shows for the wrong person");
    if (!admin) await p.locator("#s-ig").check();
    await p.locator("#s-post").tap();
    await p.waitForFunction(() => MKTVIEW === "detail" && MKTONE && MKTONE.title === "E2E Custom Jacket", null, { timeout: 8000 });
    if (!admin) ok(await p.evaluate(async () => (await req("/api/market/" + MKTONE.id + "/ig-shop")).on === true), "the Instagram shop switch didn't save");
    ok(await p.evaluate(() => MKTONE.sellType === "custom" && MKTONE.quantity === 1 && !MKTONE.variants.length && MKTONE.condition === "New"), "not a one of one: " + JSON.stringify(await p.evaluate(() => [MKTONE.sellType, MKTONE.quantity, MKTONE.condition])));
    ok(await p.locator(".dchips .dchip", { hasText: "One of one" }).count() === 1, "the page doesn't say One of one");
    await toMarket();
    ok(await p.locator(".mcard", { hasText: "E2E Custom Jacket" }).locator(".mtype", { hasText: "1 of 1" }).count() === 1, "the card isn't tagged 1 of 1");
    await p.evaluate(() => { MKTFILT.type = "custom"; }); await p.evaluate(async () => { await loadMarket(); render(); });
    ok(await p.evaluate(() => MKT.length > 0 && MKT.every((l) => l.sellType === "custom")), "the One of one filter lets other listings through");
    await p.evaluate(async () => { MKTFILT = {}; await loadMarket(); TAB = "showroom"; MKTVIEW = "browse"; render(); });
  });
  await step(d, "sell walkthrough: a jeweller never sees clothing words; a record asks formats; an original painting skips sizes; the edit form still shows everything at once", async () => {
    await walkTo("Jewellery", "Rings", "brand");
    ok(!(await p.evaluate(() => document.querySelector(".sw").textContent)).match(/sizes(,)? (and )?colou?rs/i), "a jeweller was told about sizes and colours");
    await p.evaluate(() => swGo("stock")); await p.waitForSelector("[data-pvsize]");
    ok((await p.locator(".sw-stock").textContent()).includes("Finishes") && await p.locator('[data-pvsize="7"]').count() === 1, "rings should offer ring sizes and finishes");
    await p.evaluate(() => { sdClear(); SELLFORM = null; SELLIMGS = []; MKTVIEW = "browse"; render(); });
    await walkTo("Music", null, "brand");
    await p.evaluate(() => swGo("stock")); await p.waitForSelector("[data-pvsize]");
    ok((await p.locator(".sw-stock").textContent()).includes("Formats") && await p.locator('[data-pvsize="Cassette"]').count() === 1, "a release should offer formats");
    await p.evaluate(() => { sdClear(); SELLFORM = null; SELLIMGS = []; MKTVIEW = "browse"; render(); });
    await walkTo("Art", "Original art", "custom");
    ok(await p.evaluate(() => swSteps(SELLFORM).map(([k]) => k).join()) === "what,kind,who,photos,words,details,price,review", "an original painting is asked for a size");
    ok(await p.evaluate(() => swSteps({ sellType: "brand", category: "Art / Prints", hasVariants: true }).some(([k]) => k === "stock")), "prints aren't asked for sizes and stock");
    await p.evaluate(() => { sdClear(); SELLFORM = null; SELLIMGS = []; MKTVIEW = "browse"; render(); });
    const mine = (await api("/api/market?seller=" + encodeURIComponent(await p.evaluate(() => ME.username)), token)).listings || [];
    ok(mine.length > 0, "the two listings just published aren't on the Market");
    await p.evaluate(async (id) => { const d = await api.mktOne(id); MKTONE = d.listing; MKTOFFERS = d.offers || []; MKTSELLER = d.seller || null; MKTSIMILAR = []; TAB = "market"; MKTVIEW = "detail"; render(); }, mine[0].id);
    await p.waitForSelector("[data-medit]"); await p.locator("[data-medit]").first().tap();
    await p.waitForSelector("#s-title");
    ok(await p.locator(".sw").count() === 0 && await p.locator("#s-price").count() === 1 && await p.locator("#sfile").count() === 1, "editing a listing opened the walkthrough instead of the full form");
    await p.evaluate(() => { MKTEDIT = null; SELLFORM = null; SELLIMGS = []; MKTVIEW = "browse"; TAB = "showroom"; render(); });
  });
  let dropId;
  await step(d, "listing page: swipe photos, readable heart saves in place, Buy bar stays pinned", async () => {
    const { token: ft } = await login("friend");
    dropId = (await api("/api/market", ft, { title: "Drop Tee", price: 50, category: "Tops",
      images: ["/uploads/e2e-p0.png", "/uploads/e2e-p1.png", "/uploads/e2e-p2.png"],
      variants: [{ size: "S", qty: 0 }, { size: "M", qty: 1 }, { size: "L", qty: 3 }] })).id;
    ok(dropId, "couldn't list");
    await toMarket();
    await p.locator(`[data-mopen="${dropId}"]`).first().tap();
    await p.waitForSelector("#lgtrack");
    await p.evaluate(() => { document.querySelector(".lgal").dataset.mark = "e2e"; });
    ok(await p.locator("#lgdots i").count() === 3, "no dots for 3 photos");
    /* 2026-10-18 "errors in market": rounding the gallery's box cut the 4:5 photo to a strip */
    ok(await p.evaluate(() => { const g = document.querySelector(".lgal").getBoundingClientRect(), sl = document.querySelector(".lg-s").getBoundingClientRect();
      return g.height >= sl.height - 1 && sl.height > 100; }), "the listing photo is cut short by its box");
    await p.evaluate(() => { const t = document.querySelector("#lgtrack"); t.scrollLeft = t.clientWidth; }); await p.waitForTimeout(400);
    ok(await p.evaluate(() => document.querySelectorAll("#lgdots i")[1].classList.contains("on")), "dots didn't follow the swipe");
    const heart = p.locator(".mlike.big");
    const look = await heart.evaluate((b) => { const s = getComputedStyle(b); return s.color + " on " + s.backgroundColor; });
    ok(!/^rgb\(255, 255, 255\) on rgb\(2[0-9]{2}/.test(look), "heart is white on light: " + look);
    await heart.tap(); await p.waitForTimeout(700);
    ok(await heart.evaluate((b) => b.classList.contains("on")), "heart didn't fill");
    ok((await api("/api/market/" + dropId, token)).listing.likedByMe === true, "server doesn't have the save");
    ok(await p.evaluate(() => !!document.querySelector('.lgal[data-mark="e2e"]')), "saving repainted the page");
    const pinned = async () => p.evaluate(() => { const b = document.querySelector(".lbar").getBoundingClientRect(), n = document.querySelector(".app > .nav").getBoundingClientRect();
      return Math.abs(b.bottom - n.top) < 2; });
    ok(await pinned(), "Buy bar isn't sitting on the nav at the top of the page");
    await p.evaluate(() => { const s = document.querySelector("#mktscroll"); s.scrollTop = s.scrollHeight; }); await p.waitForTimeout(200);
    ok(await pinned(), "Buy bar moved when scrolled");
    await p.evaluate(() => { document.querySelector("#mktscroll").scrollTop = 0; });
  });
  await step(d, "sizes: sold-out one crossed out, can't buy without a pick, buying takes stock off that size", async () => {
    ok(await p.locator('.lv-o.out[data-lvs="S"]').count() === 1, "S isn't shown sold out");
    const before = (await api("/api/orders", token)).buying.length;
    ok((await p.locator(".lbar-buy").textContent()).trim() === "Choose size", "button: " + (await p.locator(".lbar-buy").textContent()));
    /* Every button in the Buy bar whole (it used to squash Offer to "O"
       and clip "Select a colour"), and the "pick first" toast above the
       bar, not over Offer / Buy (2026-10-07). */
    const barWhole = () => p.evaluate(() => [...document.querySelectorAll(".lbar .btn, .lbar-p b")].every((e) => e.scrollWidth <= e.clientWidth + 1));
    ok(await barWhole(), "a Buy bar button is clipped");
    await p.locator(".lbar-buy").tap(); await p.waitForTimeout(500);
    ok(await p.evaluate(() => { const t = document.querySelector(".toast"), b = document.querySelector(".lbar").getBoundingClientRect();
      if (!t) return true; const r = t.getBoundingClientRect(); return r.bottom <= b.top + 1 || r.top >= b.bottom - 1 || innerWidth >= 1024; }), "the toast covers the Buy bar");
    ok((await api("/api/orders", token)).buying.length === before, "bought without a size");
    const r = await api("/api/market/" + dropId + "/buy", token, {});
    ok(/Choose a size/.test(r.error || ""), "server let a size-less buy through: " + JSON.stringify(r));
    await p.locator('[data-lvs="M"]').tap(); await p.waitForTimeout(150);
    ok(await p.evaluate(() => !!document.querySelector('.lgal[data-mark="e2e"]')), "picking a size repainted the page");
    ok((await p.locator(".lbar-buy").textContent()).trim() === "Buy now", "button didn't become Buy now");
    ok(await barWhole(), "a Buy bar button is clipped after picking a size");
    ok(/Only 1 left/.test(await p.locator(".lv-left").textContent()), "no low-stock line");
    await p.locator(".lbar-buy").tap();
    await p.locator(".ui-ok").tap({ timeout: 6000 });
    await p.waitForFunction(() => MKTVIEW === "orders" && ORDERS, null, { timeout: 6000 });
    const o = (await api("/api/orders", token)).buying[0];
    ok(o.variant === "M", "order doesn't say M: " + o.variant);
    const l = (await api("/api/market/" + dropId, token)).listing;
    ok(l.variants.map((x) => x.size + ":" + x.qty).join() === "S:0,M:0,L:3" && l.quantity === 3 && l.status === "active", "stock after: " + JSON.stringify(l.variants));
    ok(await p.locator(".ordvar", { hasText: "M" }).count() > 0, "the order row doesn't show the size");
    await p.evaluate(() => { TAB = "showroom"; MKTVIEW = "browse"; render(); });
  });
  /* 2026-10-18 "seamless payments": back from Stripe, the buyer lands on that order — not a toast on the home screen */
  await step(d, "back from paying: Order confirmed shows the item, the total and what's next; View order opens orders", async () => {
    const o = (await api("/api/orders", token)).buying[0];
    await settledGoto(p, B + "/?checkout=paid&o=" + o.id); await throughDoor(p);
    await p.waitForSelector(".od-item", { timeout: 8000 });
    ok((await p.locator(".od-h").textContent()).trim() === "Order confirmed", "no Order confirmed heading");
    ok(await p.locator(".od-item .mtitle", { hasText: o.listing.title }).count() === 1, "the item isn't on it");
    ok(/\$/.test(await p.locator(".od-tot").textContent()) && await p.locator(".od-step").count() === 3, "no total or next steps");
    ok(await p.evaluate(() => location.search === ""), "the ?checkout= stayed in the address bar");
    await p.locator(".od-btns [data-mv='orders']").tap();
    await p.waitForFunction(() => MKTVIEW === "orders", null, { timeout: 5000 });
    await p.evaluate(() => { TAB = "showroom"; MKTVIEW = "browse"; render(); });
  });
  /* ---- the bag, saved, recently viewed, price drops, seller tools (2026-09-30) ---- */
  let tote = 0;   // for the Instagram checkout step below (one login: they're rate-limited)
  await step(d, "bag: two things from one seller, combined shipping, one checkout reserves both", async () => {
    const { token: ft } = await login("friend");
    const cap = (await api("/api/market", ft, { title: "Cap", price: 30, shipping: 12, category: "Accessories", images: ["/uploads/e2e-p2.png"] })).id;
    tote = (await api("/api/market", ft, { title: "Tote", price: 20, category: "Accessories", images: ["/uploads/e2e-p2.png"] })).id;
    await api("/api/market/" + dropId, ft, undefined);   // (a view)
    await toMarket();
    await p.locator(`[data-mopen="${dropId}"]`).first().tap(); await p.waitForSelector(".lbar-bag");
    await p.locator(".lbar-bag").tap();
    ok(await p.evaluate(() => bagList().length) === 0, "added without a size");
    await p.locator('[data-lvs="L"]').tap(); await p.locator(".lbar-bag").tap();
    await toMarket();
    await p.locator(`[data-mopen="${cap}"]`).first().tap(); await p.waitForSelector(".lbar-bag");
    await p.locator(".lbar-bag").tap();
    ok(await p.evaluate(() => bagList().length) === 2, "bag doesn't have 2");
    await toMarket();
    ok((await p.locator(".shop-bag [data-bagn]").textContent()) === "2", "no 2 on the bag button");
    await p.locator(".shop-bag").tap();
    await p.waitForSelector(".bag-g");
    const tot = await p.locator(".bag-tot b").textContent();
    ok(tot.replace(/\s/g, "") === "$92.00", "total should be 50 + 30 + 12 shipping (combined): " + tot);
    const before = (await api("/api/orders", token)).buying.length;
    await p.locator(".bag-co").tap();
    await p.locator(".ui-ok").tap({ timeout: 6000 });
    await p.waitForFunction(() => MKTVIEW === "orders" && ORDERS, null, { timeout: 6000 });
    const b = (await api("/api/orders", token)).buying;
    ok(b.length === before + 2, `orders ${before} → ${b.length}`);
    ok(await p.evaluate(() => bagList().length) === 0, "bag not emptied");
    await p.evaluate(() => { MKTVIEW = "browse"; render(); });
  });
  await step(d, "Checkout on a tagged Instagram post opens the LABS bag with exactly that piece in it", async () => {
    await p.evaluate(() => bagPut([{ id: 999999, v: "", at: Date.now() }]));   // something left over from before
    await settledGoto(p, B + "/checkout?products=" + encodeURIComponent(`labs-${tote}:1`) + "&cart_origin=instagram"); await throughDoor(p);
    await p.waitForSelector(".bag-g", { timeout: 8000 });
    ok(await p.evaluate((id) => bagList().some((x) => x.id === id), tote), "the tote isn't in the bag");
    ok(await p.locator(".bag-t", { hasText: "Tote" }).count() === 1, "the bag doesn't show it");
    ok(await p.evaluate(() => bagList().length) === 1, "the bag should be exactly what Checkout sent, not added to what was there");
    ok(await p.evaluate(() => location.search === ""), "?bag= stayed in the address bar");
    await p.evaluate(() => { bagPut([]); MKTVIEW = "browse"; render(); });
  });
  /* 2026-10-25: "These profiles don't actually work. I click them and nothing happens." — Who's building arrives after the page is wired */
  await step(d, "Creatives: tapping a person opens their profile, even when the strip arrives after the page", async () => {
    await p.evaluate(() => { TAB = "showroom"; POSTOPEN = null; PROFILE = null; render(); });
    await p.waitForSelector("#sr-builders", { timeout: 6000 });
    const who = await p.evaluate(async () => {   // the strip filled in late, as it is on a real first load
      const list = SRB.length ? SRB : await api.builders().then((d) => d.builders || []).catch(() => []);
      srBuilders(list, true); return list[0] && list[0].username;
    });
    ok(who, "no one in Who's building to tap");
    await p.locator(`#sr-builders .bcard[data-u="${who}"]`).tap();
    await p.waitForFunction((u) => PROFILE && PROFILE.user && PROFILE.user.username === u, who, { timeout: 5000 }).catch(() => {});
    ok(await p.evaluate((u) => !!(PROFILE && PROFILE.user && PROFILE.user.username === u), who), "tapping " + who + " in Who's building did nothing");
    await p.evaluate(() => { PROFILE = null; TAB = "showroom"; render(); });
  });
  /* 2026-10-25: "Captions work weird" / "not like Instagram": in the feed, the caption up to its first line break and "… more"
     right after the words, which opens the rest in place; the opened post shows it all with its line breaks */
  await step(d, "captions like Instagram's feed: the first line and … more, tap for the rest; the opened post shows it all with its line breaks", async () => {
    const r = await p.evaluate(() => {
      const mk = (cls, body, opened) => { CSLOTPO = !!opened; const e = document.createElement("div"); e.className = cls; e.style.width = "358px";   // a phone's caption width
        e.innerHTML = "<b>june</b> " + capHTML(body); CSLOTPO = false; document.body.append(e); return e; };
      const long = "A TEAM\n\nThe latest drop is live.\nTap in.";
      const one = mk("sr-body", "A TEAM"), feed = mk("sr-body", long), card = mk("post-cap", long), opened = mk("post-cap", long, true);
      const wordy = mk("sr-body", "word ".repeat(40).trim());
      const out = { one: one.offsetHeight, feed: feed.offsetHeight, card: card.offsetHeight, opened: opened.offsetHeight, wordy: wordy.offsetHeight,
        feedText: feed.innerText.replace(/\s+/g, " ").trim(), moreOne: !!one.querySelector(".capmore"), moreOpened: !!opened.querySelector(".capmore"), moreWordy: !!wordy.querySelector(".capmore") };
      feed.querySelector(".capmore").click(); out.feedOpen = feed.offsetHeight; out.openText = feed.innerText;
      [one, feed, card, opened, wordy].forEach((e) => e.remove());
      return out;
    });
    ok(r.feedText === "june A TEAM… more" && r.feed === r.one && r.card === r.one, "the feed should show the first line then … more, on one line: " + JSON.stringify(r));
    ok(!r.moreOne, "a one-line caption shouldn't get … more");
    ok(r.moreWordy && r.wordy <= r.one * 2.2, "a long single-line caption should be cut to about two lines with … more: " + JSON.stringify(r));
    ok(r.feedOpen >= r.one * 3.5 && /A TEAM\n\nThe latest drop is live\.\nTap in\./.test(r.openText), "tapping … more didn't open the rest with its line breaks: " + JSON.stringify(r));
    ok(r.opened >= r.one * 3.5 && !r.moreOpened, "the opened post should show the whole caption, line breaks kept: " + JSON.stringify(r));
  });
  await step(d, "Saved works (it used to say 'no listing'); Recently viewed shows on the Market", async () => {
    await p.evaluate(async () => { MKTRECENT = null; MKT = null; });
    await toMarket();
    await p.waitForSelector("#mktrecent .simcard", { timeout: 5000 });
    ok(await p.locator(`#mktrecent [data-mopen="${dropId}"]`).count() === 1, "the tee isn't in Recently viewed");
    await p.locator('.mk-tabs [data-mv="saved"]').tap();
    await p.waitForSelector(".mkt-grid .mcard", { timeout: 5000 });
    ok(await p.locator(`.mkt-grid [data-mopen="${dropId}"]`).count() === 1, "the saved tee isn't on Saved");
  });
  await step(d, "price drop: the seller cuts it, you're told, it's tagged with the old price", async () => {
    const { token: ft } = await login("friend");
    const r = await fetch(B + "/api/market/" + dropId, { method: "PATCH", headers: { "content-type": "application/json", authorization: "Bearer " + ft }, body: JSON.stringify({ price: 40 }) });
    ok(r.ok, "patch failed");
    ok((await api("/api/notifications", token)).notifications.some((n) => n.kind === "price_drop" && /now \$40\.00 \(was \$50\.00\)/.test(n.body)), "no price-drop notification");
    await p.evaluate(() => { MKT = null; }); await toMarket();
    const card = p.locator(`.mkt-grid [data-mopen="${dropId}"]`).first();
    ok(await card.locator(".mdrop").count() === 1 && /\$50\.00/.test(await card.locator(".mwas").textContent()), "card isn't tagged");
  });
  await step(d, "seller tools: shop stats on Selling, Duplicate prefills a new listing, the sell form keeps a draft", async () => {
    await p.locator('.mk-tabs [data-mv="orders"]').tap();
    await p.locator('[data-ot="selling"]').tap();
    await p.waitForFunction(() => SHOPSTATS && document.querySelectorAll("#shopstats .sst b").length === 6, null, { timeout: 5000 });
    const mine = (await api("/api/market?seller=tester", token)).listings.find((l) => l.title === "E2E Tee");   // (the one of one listed after it has no sizes)
    await p.evaluate(async (id) => { MKTVIEW = "detail"; const d = await api.mktOne(id); MKTONE = d.listing; MKTOFFERS = d.offers || []; MKTSELLER = d.seller; MKTSIMILAR = []; render(); }, mine.id);
    await p.locator("[data-mdup]").tap();
    await p.waitForSelector("#s-post");                           // 2026-11-03: a copy lands on the walk's review — change what's different from there
    ok(await p.evaluate(() => MKTVIEW === "sell" && !MKTEDIT && SELLFORM.hasVariants && SELLFORM.variants.every((v) => !v.id)), "duplicate isn't a fresh listing");
    ok((await p.locator(".sw-title").textContent()) === mine.title, "title not copied");
    await p.locator('[data-swgo="words"]').tap(); await p.waitForSelector("#s-title");
    await p.locator("#s-title").fill("Half-made listing"); await p.locator("#s-title").blur();
    await p.reload(); await throughDoor(p);                      // the app was closed and opened again
    await p.waitForFunction(() => typeof ME !== "undefined" && ME);
    await toMarket();
    await p.locator('[data-mv="sell"]').first().tap();
    await p.waitForSelector("#s-title");                          // the draft resumes at the step it was on
    ok((await p.locator("#s-title").inputValue()) === "Half-made listing" && await p.locator(".sdraft").count() === 1, "draft not restored");
    await p.locator("#sdraftx").tap(); await p.waitForSelector("[data-swdept]");
    ok(await p.evaluate(() => !SELLFORM.title && !SELLFORM.category) && await p.locator("#s-title").count() === 0, "Start over didn't start the walk over");
    await p.evaluate(() => { MKTVIEW = "browse"; SELLFORM = null; TAB = "showroom"; render(); });
  });
  /* ---- the post creator v3 (2026-09-30) ---- */
  const openCreator = async () => { await p.locator('.nav [data-tab="post"]').tap(); await p.waitForSelector("#pcov [data-pcpick]"); };
  await step(d, "the photo picker survives a repaint: photos chosen while the screen repaints still land (an iPhone lost them, 2026-11-04)", async () => {
    await openCreator();
    const [fc] = await Promise.all([p.waitForEvent("filechooser", { timeout: 8000 }), p.locator("#pcov [data-pcpick]").first().click()]);
    await p.evaluate(() => { render(); render(); });   // the screen repaints while the picker is up
    ok(await p.evaluate(() => { const f = document.getElementById("filepick"); return !!f && f.parentElement === document.body && !document.querySelector("#app input[type=file]#pcfile"); }), "the picker's input isn't outside the screen");
    await fc.setFiles([UPLOAD_PNG, UPLOAD_PNG2]);
    await p.waitForFunction(() => PCOMPOSE && PCOMPOSE.imgs.length === 2, null, { timeout: 8000 }).catch(() => {});
    ok(await p.evaluate(() => PCOMPOSE && PCOMPOSE.imgs.length) === 2, "the photos chosen during a repaint were lost");
    await p.evaluate(() => { const c = PCOMPOSE; c.dead = true; PCOMPOSE = null; render(); });
  });
  await step(d, "a video chosen after iOS says cancel still lands (an iPhone lost a 1:59 video, 2026-11-05)", async () => {
    await openCreator();
    const [fc] = await Promise.all([p.waitForEvent("filechooser", { timeout: 8000 }), p.locator("#pcov [data-pcpick]").first().click()]);
    await p.evaluate(() => document.getElementById("filepick").dispatchEvent(new Event("cancel")));   // iOS: the picker closes while it gets the video ready
    await p.waitForTimeout(300);
    await fc.setFiles([UPLOAD_PNG]);                                                                   // …then the file arrives
    await p.waitForFunction(() => PCOMPOSE && (PCOMPOSE.imgs.length || PCOMPOSE.upN || PCOMPOSE.vid || PCOMPOSE.vidbusy), null, { timeout: 8000 }).catch(() => {});
    ok(await p.evaluate(() => !!(PCOMPOSE && (PCOMPOSE.imgs.length || PCOMPOSE.upN))), "the file chosen after a cancel was lost");
    await p.evaluate(() => { const c = PCOMPOSE; c.dead = true; PCOMPOSE = null; render(); });
  });
  /* 2026-11-06 "Now it's getting stuck at 5%. I've been trying to upload this video this whole week" */
  await step(d, "a big upload goes up in pieces and carries on through a dropped connection and a stalled piece", async () => {
    let dropped = 0, stalled = 0;
    await p.route("**/api/upload/pieces/*?at=4194304", (r) => { if (!dropped++) return r.abort("connectionreset"); return r.continue(); });   // the signal drops on piece 2
    await p.route("**/api/upload/pieces/*?at=8388608", async (r) => { if (!stalled++) { await new Promise((ok) => setTimeout(ok, 1500)); return r.abort("timedout"); } return r.continue(); });   // piece 3 freezes once
    const out = await p.evaluate(async () => {
      const b = new Uint8Array(10 * 1024 * 1024); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);   // a 10MB "PNG"
      const seen = [];
      try { const r = await uploadStream(new Blob([b], { type: "image/png" }), (f) => seen.push(f)); return { url: r.url, bytes: r.bytes, max: Math.max(...seen) }; }
      catch (e) { return { err: e.message }; }
    });
    await p.unroute("**/api/upload/pieces/*?at=4194304"); await p.unroute("**/api/upload/pieces/*?at=8388608");
    ok(!out.err, "the upload in pieces failed: " + out.err);
    ok(dropped >= 2 && stalled >= 2, "the dropped and stalled pieces weren't sent again");
    ok(out.bytes === 10 * 1024 * 1024 && /^\/uploads\//.test(out.url) && out.max === 1, "the file didn't arrive whole (" + out.bytes + ")");
  });
  /* 2026-11-05 "if it needs time to load the video from my camera roll let it load up like Instagram" */
  await step(d, "on an iPhone, picking waits like Instagram: Preparing your files… until the files arrive, then they land; Stop goes back", async () => {
    const real = await p.evaluate(() => navigator.userAgent);
    await p.evaluate(() => Object.defineProperty(navigator, "userAgent", { configurable: true, get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1" }));
    try {
      await openCreator();
      let [fc] = await Promise.all([p.waitForEvent("filechooser", { timeout: 8000 }), p.locator("#pcov [data-pcpick]").first().click()]);
      await p.waitForSelector("#pcov .pc-getting", { timeout: 3000 }).catch(() => {});
      ok(/Preparing your files/.test(await p.locator("#pcov").innerText()), "the screen sat empty while the phone got it ready");
      await p.waitForTimeout(700);
      await fc.setFiles([UPLOAD_PNG]);   // …iOS hands it over
      await p.waitForFunction(() => PCOMPOSE && (PCOMPOSE.imgs.length || PCOMPOSE.upN) && !document.querySelector("#pcov .pc-getting"), null, { timeout: 8000 }).catch(() => {});
      ok(await p.evaluate(() => !!(PCOMPOSE && (PCOMPOSE.imgs.length || PCOMPOSE.upN)) && !document.querySelector("#pcov .pc-getting")), "the file didn't land after the wait");
      await p.evaluate(() => { const c = PCOMPOSE; c.dead = true; PCOMPOSE = null; render(); });
      await openCreator();
      [fc] = await Promise.all([p.waitForEvent("filechooser", { timeout: 8000 }), p.locator("#pcov [data-pcpick]").first().click()]);
      await p.waitForSelector("#pcpickstop", { timeout: 3000 });
      await p.locator("#pcpickstop").click();
      await p.waitForSelector("#pcov .pc-pick", { timeout: 3000 }).catch(() => {});
      ok(await p.locator("#pcov .pc-getting").count() === 0 && await p.locator("#pcov .pc-pick").count() === 1, "Stop didn't go back to Add photos or video");
      await p.evaluate(() => { const c = PCOMPOSE; c.dead = true; PCOMPOSE = null; render(); });
    } finally { await p.evaluate((ua) => Object.defineProperty(navigator, "userAgent", { configurable: true, get: () => ua }), real); }
  });
  const myPosts = async () => (await api("/api/users/tester", token)).posts || [];
  await step(d, "creator: never slides sideways; drag a thumbnail to reorder", async () => {
    await openCreator();
    const side = await p.evaluate(() => { const b = document.querySelector(".pc-body"); b.scrollLeft = 40; return { sl: b.scrollLeft, ox: getComputedStyle(b).overflowX }; });
    ok(side.sl === 0 && side.ox === "hidden", "the form can slide sideways: " + JSON.stringify(side));
    await pcFiles(p, [UPLOAD_PNG, UPLOAD_PNG2, UPLOAD_PNG3]);
    /* 2026-10-25 "images aren't uploading": each photo takes its place at once, then its upload lands into that place */
    const at0 = await p.evaluate(() => { PCOMPOSE.imgs.forEach((im, k) => im._k = k); return { n: PCOMPOSE.imgs.length, busy: PCOMPOSE.imgs.filter((i) => i.busy).length, tiles: document.querySelectorAll(".pc-strip .pc-th[data-pci]").length }; });
    ok(at0.n === 3 && at0.tiles === 3, "three photos should have their places the moment they're picked: " + JSON.stringify(at0));
    await p.waitForFunction(() => PCOMPOSE && PCOMPOSE.imgs.length === 3 && !PCOMPOSE.upN, null, { timeout: 10000 });
    const landed = await p.evaluate(() => ({ ks: PCOMPOSE.imgs.map((i) => i._k), ok: PCOMPOSE.imgs.every((i) => !i.busy && /^\/uploads\//.test(i.url) && !i.local) }));
    ok(landed.ks.join() === "0,1,2" && landed.ok, "the uploads should land into their own places, in the order picked: " + JSON.stringify(landed));
    const order0 = await p.evaluate(() => PCOMPOSE.imgs.map((i) => i.url));
    const th = await p.locator('.pc-th[data-pci="0"]').boundingBox(), step2 = (await p.locator('.pc-th[data-pci="1"]').boundingBox()).x - th.x;
    await p.mouse.move(th.x + th.width / 2, th.y + th.height / 2); await p.mouse.down();
    for (let k = 1; k <= 8; k++) await p.mouse.move(th.x + th.width / 2 + (step2 * 2 * k) / 8, th.y + th.height / 2);
    await p.mouse.up(); await p.waitForTimeout(200);
    const order1 = await p.evaluate(() => PCOMPOSE.imgs.map((i) => i.url));
    ok(order1[2] === order0[0] && order1[0] === order0[1], "drag didn't move the first photo to the end: " + JSON.stringify({ order0, order1 }));
    /* 2026-10-25 "rearranging images glitches": a touch the phone turns into a scroll (pointercancel) must reorder nothing */
    const order2 = await p.evaluate(async () => {
      const th = document.querySelector('.pc-th[data-pci="0"]'), r = th.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      const ev = (type, cx) => th.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: "touch", clientX: cx, clientY: y, isPrimary: true }));
      ev("pointerdown", x); await new Promise((ok) => setTimeout(ok, 300));   // held: lifted
      const lifted = th.classList.contains("pc-lift");
      ev("pointermove", x + 140); ev("pointercancel", x + 140);   // the phone took over and scrolled
      return { lifted, order: PCOMPOSE.imgs.map((i) => i.url), lift: th.classList.contains("pc-lift"), moved: [...document.querySelectorAll(".pc-th")].some((t) => t.style.transform) };
    });
    ok(order2.lifted && order2.order.join() === order1.join() && !order2.lift && !order2.moved, "a cancelled drag reordered the photos or left them lifted: " + JSON.stringify(order2));
  });
  await step(d, "photo editor: square crop + a filter make a new square image", async () => {
    await p.evaluate(() => { PCOMPOSE.idx = 0; render(); });
    await p.locator("[data-pcedit]").first().tap();
    await p.waitForSelector(".ped #pedc");
    await p.locator('[data-pedf="mono"]').tap();
    await p.locator('[data-pedt="crop"]').tap(); await p.locator('[data-peda="1:1"]').tap();
    await p.locator('[data-pedt="adjust"]').tap();
    await p.locator('[data-pedj="b"]').fill("40");
    const before = await p.evaluate(() => PCOMPOSE.imgs[0].url);
    await p.locator("#pedok").tap();
    await p.waitForFunction((u) => !PED && PCOMPOSE.imgs[0].url !== u && !PCOMPOSE.upN, before, { timeout: 8000 });
    const im = await p.evaluate(() => PCOMPOSE.imgs[0]);
    ok(im.w === im.h && im.edit.filter === "mono" && im.edit.aspect === "1:1" && im.edit.b === 40 && im.orig === before, "edit: " + JSON.stringify(im));
    await p.locator("[data-pcedit]").first().tap(); await p.waitForSelector(".ped");
    ok(await p.locator('[data-pedf="mono"].on').count() === 1, "reopening forgot the edit");
    await p.locator("#pedx").tap();
    ok(await p.evaluate(() => !document.querySelector(".ped")), "Cancel didn't close the editor");
  });
  await step(d, "drafts: Cancel → Save draft, then Drafts brings it back", async () => {
    await toDetails(p);
    await p.locator("#pcbody").fill("draft from e2e");
    await toFirst(p);
    await p.locator("#pccancel").tap();
    await p.locator(".ui-choose [data-uic='0']").tap();
    await p.waitForFunction(() => !PCOMPOSE);
    ok(await p.evaluate(() => pdList().length) === 1, "no draft saved");
    await openCreator();
    await p.locator("#pcdrafts").tap();
    await p.locator(".pickrow").filter({ hasText: "draft from e2e" }).first().tap();
    await p.waitForFunction(() => PCOMPOSE && PCOMPOSE.body === "draft from e2e" && PCOMPOSE.imgs.length === 3);
    ok(await p.locator("#pcbody").inputValue() === "draft from e2e", "caption not restored");
  });
  await step(d, "share closes at once and posts in the background; tags, place and comments-off land", async () => {
    const before = (await myPosts()).length;
    await p.evaluate(() => { PCOMPOSE.tags = [{ username: "friend", displayName: "Friend" }]; PCOMPOSE.location = "Brooklyn"; render(); });
    await toDetails(p); await p.locator("#pcadv").tap(); await p.waitForSelector("#pccoff");   // 2026-10-21: commenting lives in Advanced settings
    await p.locator("#pccoff").check(); await p.locator("#pcadvdone").tap(); await p.waitForTimeout(200);
    await p.locator("#pcgo").tap();
    ok(await p.evaluate(() => !PCOMPOSE), "the creator didn't close straight away");
    await p.waitForSelector("#pql .pq", { timeout: 2000 });
    await p.waitForFunction(() => PQ.length && PQ.every((c) => c.state === "done"), null, { timeout: 10000 });
    ok(/Posted/.test(await p.locator("#pql .pq").textContent()), "strip doesn't say Posted");
    const posts = await myPosts();
    ok(posts.length === before + 1, `profile posts ${before} → ${posts.length}`);
    const np = posts[0];
    ok(np.tags.join() === "friend" && np.location === "Brooklyn" && np.commentsOff === true && np.images.length === 3, "extras: " + JSON.stringify({ t: np.tags, l: np.location, c: np.commentsOff }));
    ok(await p.evaluate(() => pdList().length) === 0, "the draft wasn't cleared after posting");
    const r = await api("/api/posts/" + np.id + "/comments", token, { body: "hi" });
    ok(/Comments are turned off/.test(r.error || ""), "a comment got through: " + JSON.stringify(r));
    const { token: ft } = await login("friend");
    ok((await api("/api/notifications", ft)).notifications.some((n) => n.kind === "tag" && n.postId === np.id), "friend wasn't told they're tagged");
    await p.locator("#pql [data-pqview]").tap();
    await p.waitForFunction((id) => PROFILE && PROFILE.user && PROFILE.user.username === "tester" && (PROFILE.posts || []).some((x) => x.id === id), np.id, { timeout: 5000 });
    await p.evaluate((id) => openPost(PROFILE.posts.find((x) => x.id === id)), np.id);
    /* 2026-10-12: tagged people are the person icon on the picture; the place sits under the name */
    await p.waitForSelector("#poov .px-tagbtn", { timeout: 5000 });
    ok(/@friend/.test(await p.locator("#poov .px-tagbtn").first().getAttribute("aria-label")), "the person icon on the picture doesn't hold @friend");
    await p.locator("#poov .px-tagbtn").first().tap();
    ok(await p.locator(".pick").getByText("@friend").count() === 1, "tapping the person icon didn't list who's tagged");
    await p.locator("#pickx").tap();
    ok(/Brooklyn/.test(await p.locator("#poov .post-h .post-loc").first().textContent()), "no place under the name");
    /* …and it reads like a message (2026-12-23): the time under the name, the words, the work, then the buttons */
    ok(await p.evaluate(() => { const po = document.querySelector("#poov .post"), parts = [".post-h .post-when", ".post-cap", ".post-media", ".post-acts"].map((q) => po.querySelector(q));
      return parts.every((e, i) => e && (!i || (parts[i - 1].compareDocumentPosition(e) & 4))) && !/^tester\s/.test(parts[1].textContent.trim()) && /ago|Just now/.test(parts[0].textContent); }),
      "the post is in the wrong order: name and time → words → the work → buttons");
    ok(await p.evaluate(() => !document.querySelector("#poov .po-foot")), "a comment box floats over a post with comments off");
    ok(await p.locator('#poov .igact[data-comments]').isHidden(), "comment button still showing");
    /* 2026-10-18 "errors in … post on profiles": the app went soft, but a post is a post — no rounded frame, a square picture */
    ok(await p.evaluate(() => { const po = document.querySelector("#poov .post"), m = po.querySelector(".post-img, .post-vid");
      return getComputedStyle(po).borderTopLeftRadius === "0px" && (!m || getComputedStyle(m).borderTopLeftRadius === "0px"); }), "the opened post got a rounded frame or picture");
    await p.evaluate(() => { POSTOPEN = null; OPENCOMMENTS = null; PROFILE = null; TAB = "showroom"; render(); });
  });
  /* 2026-11-05 "make the post composer walk you through the posting process like Instagram and the onboarding or the listing" */
  /* 2026-11-15, the fix list's number 1: "Pick the picture, add a line, done" — 89 posts started, 11 finished in 30 days */
  /* 2026-12-23 "Remake the post composer": one screen, one box, Post in its corner */
  await step(d, "New post is one screen: the picture, the words, the lab and Post in one box; the rest is pills; + Add a lab opens the lab & #tags and Done or the phone's back returns; the post lands in the lab with its #tag", async () => {
    await p.evaluate(() => { PCOMPOSE = null; PICKER = null; LAB = null; TAB = "showroom"; render(); });
    await openCreator();
    ok(await p.locator(".pc-box #pcgo[disabled]").count() === 1 && await p.locator("#pcwnext").count() === 0 && !/1 \/ 2/.test(await p.locator(".pc .kform").innerText()), "New post isn't one screen with Post off until there's work");
    await pcFiles(p, [UPLOAD_PNG2]);
    await p.waitForFunction(() => PCOMPOSE && PCOMPOSE.imgs.length === 1 && !PCOMPOSE.upN, null, { timeout: 10000 });
    ok(await p.locator(".pc-box .pc-th img").isVisible() && await p.locator(".pc-box #pcbody").isVisible() && await p.locator(".pc-box #pcgo:not([disabled])").isVisible(), "the picture, the words and Post aren't in the one box");
    const box = await p.locator(".pc-box").boundingBox();
    ok(box.y + box.height < 640, "the box runs under the tab bar: Post needs a scroll (" + Math.round(box.y + box.height) + ")");
    for (const id of ["[data-pcmusadd]", "#pctag", "#pccollab", "#pcshop", "#pcloc", "#pcmore"]) ok(await p.locator(".pc-pills " + id).isVisible(), id + " isn't a pill under the box");
    await p.locator("#pclab").tap(); await p.waitForSelector("[data-pcwlab]");
    await p.locator('[data-pcwlab="pharmacy"]').tap();
    ok(await p.locator('[data-pcwlab="pharmacy"].on').count() === 1, "picking // Visual didn't take");
    await p.locator("#pcwtagq").fill("e2ewalk"); await p.locator("#pcwtagf button").tap();
    ok(await p.locator('[data-pcwtag="e2ewalk"].on').count() === 1, "my own #tag didn't land");
    await p.locator("#pcwnext").tap(); await p.waitForSelector("#pcbody");
    ok(/#e2ewalk/.test(await p.locator("#pcbody").inputValue()) && /Visual/.test(await p.locator("#pcto .pc-labchip").innerText()), "the box doesn't carry the lab and the #tag");
    await p.locator("#pclab").tap(); await p.waitForSelector("[data-pcwlab]");
    await p.goBack(); await p.waitForSelector("#pcbody", { timeout: 4000 });
    ok(await p.evaluate(() => PCOMPOSE && PCOMPOSE.imgs.length === 1), "the phone's back lost the post");
    await p.locator("#pcbody").fill("walked through #e2ewalk");
    await p.locator("#pcgo").tap();
    await p.waitForFunction(() => !PCOMPOSE && PQ.length && PQ.every((c) => c.state === "done"), null, { timeout: 10000 });
    const np = (await myPosts())[0];
    ok(np && /#e2ewalk/.test(np.body) && np.channel !== "profile", "the post didn't land in the lab with its #tag: " + JSON.stringify(np && { b: np.body, c: np.channel }));
  });
  /* 2026-12-23 "Remake … the market" */
  await step(d, "Market: Browse · Saved · Orders is one switch; filters sit in the search box and come off as chips; the order is one word", async () => {
    await p.evaluate(() => { TAB = "market"; MKTVIEW = "browse"; MKTFILT = {}; MKTFILTOPEN = false; render(); }); await p.waitForSelector("#mktgrid [data-mopen]"); await p.waitForTimeout(700);   // measured once it has arrived
    const y0 = (await p.locator(".mk-tabs").boundingBox()).y;
    await p.locator("#mktfiltbtn").tap(); await p.locator('[data-range="100-"]').tap();
    await p.waitForSelector('[data-mkoff="range"]', { timeout: 5000 });
    ok(await p.evaluate(() => MKT.every((l) => l.price >= 10000)) && /1/.test(await p.locator("#mktfiltbtn").innerText()), "the price filter didn't take, or the button doesn't count it");
    await p.locator('[data-mkoff="range"]').tap(); await p.waitForSelector("[data-mkoff]", { state: "detached", timeout: 5000 });
    ok(await p.evaluate(() => !MKTFILT.min && !MKTFILT.max && !MKTFILT.range), "taking the chip off left the price behind");
    await p.locator("#mktfiltbtn").tap();
    await p.locator("#mktsort").tap(); await p.locator(".c-ma", { hasText: "Price: low to high" }).tap();
    await p.waitForFunction(() => /low to high/.test(document.querySelector("#mktsort").textContent), null, { timeout: 5000 });
    ok(await p.evaluate(() => MKT.every((l, i) => !i || MKT[i - 1].price <= l.price)), "the pieces aren't cheapest first");
    for (const v of ["saved", "orders", "browse"]) { await p.locator(`.mk-tabs [data-mv="${v}"]`).tap(); await p.waitForSelector(`.mk-tabs .on[data-mv="${v}"]`);
      await p.waitForTimeout(500); ok(Math.abs((await p.locator(".mk-tabs").boundingBox()).y - y0) < 2, "the switch moved under the finger on " + v); }
    await p.evaluate(() => { MKTFILT = {}; MKT = null; TAB = "showroom"; render(); });
  });
  /* "When someone likes your work it doesn't take you directly to the post" (2026-10-12) */
  await step(d, "notifications: Friend liked your post — its picture on the row, a tap opens that post", async () => {
    const np = (await myPosts()).find((x) => x.imageUrl);
    ok(np, "no picture post of yours to like");
    const fs = { "content-type": "application/json", authorization: "Bearer e2e-friend-session" };
    await fetch(B + `/api/posts/${np.id}/like`, { method: "POST", headers: fs, body: JSON.stringify({ liked: true }) });
    await p.evaluate(() => { POSTOPEN = null; PROFILE = null; TAB = "showroom"; render(); });
    await p.locator("#notifBtn").tap();
    const row = p.locator(".nf-row", { hasText: "liked your post." }).first();
    await row.waitFor({ timeout: 6000 });
    ok(/Friend/.test(await row.innerText()), "the like row doesn't name Friend");
    ok(await row.locator("img.nf-th").count() === 1, "no picture of the post on the row");
    ok(await p.locator(".nf-sec").count() >= 1, "no New / Today sections");
    await row.locator("img.nf-th").tap();
    await p.waitForFunction((id) => POSTOPEN && POSTOPEN.id === id && document.querySelector("#poov"), np.id, { timeout: 6000 });
    await p.evaluate(() => { POSTOPEN = null; OPENCOMMENTS = null; render(); });
    await p.locator("#notifBtn").tap(); await p.waitForSelector(".nf-row");
    ok(await p.locator(".nf-row .nf-t", { hasText: "listing_like" }).count() === 0, "a raw code shows in a row");
    await p.locator("#npx").tap();
  });
  /* "Make sure the app is easily navigable. Back buttons and everything need
     to easily move through all sections" (2026-10-12). One trail: the
     phone's back walks it screen by screen, tabs are on it, and ✕ is a back. */
  await step(d, "back walks the trail: notifications → a post → its artist, then back, back, back; tabs and ✕ on the same trail", async () => {
    const np = (await myPosts()).find((x) => x.imageUrl);
    const where = () => p.evaluate(() => ({ post: POSTOPEN && POSTOPEN.id, prof: !!PROFILE, notif: NOTIFOPEN, tab: TAB }));
    const back = async () => { await p.goBack(); await p.waitForTimeout(450); return where(); };
    await p.locator("#notifBtn").tap();
    const row = p.locator(".nf-row", { hasText: "liked your post." }).first();
    await row.waitFor({ timeout: 6000 });
    await row.locator("img.nf-th").tap();
    await p.waitForFunction((id) => POSTOPEN && POSTOPEN.id === id && document.querySelector("#poov"), np.id, { timeout: 6000 });
    await p.locator("#poov [data-u]").first().tap();
    await p.waitForFunction(() => PROFILE && PROFILE.user, null, { timeout: 6000 }); await p.waitForTimeout(300);
    ok(await p.evaluate(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return !!(e && e.closest("#sheetbg") && !e.closest("#poov")); }),
      "the artist's profile opened behind the post (tapping their name looked like nothing happened)");
    let w = await back();
    ok(w.post === np.id && !w.prof, "back from the artist didn't land on the post: " + JSON.stringify(w));
    w = await back();
    ok(!w.post && w.notif, "back from the post didn't land on the notifications: " + JSON.stringify(w));
    w = await back();
    ok(!w.post && !w.notif && !w.prof && w.tab === "showroom", "back from the notifications didn't land on the Showroom: " + JSON.stringify(w));
    await p.locator('.nav [data-tab="market"]').first().tap(); await p.waitForTimeout(300);
    await p.locator('.nav [data-tab="labs"]').first().tap(); await p.waitForTimeout(300);
    w = await back();
    ok(w.tab === "market", "back from Labs didn't return to the Market: " + JSON.stringify(w));
    w = await back();
    ok(w.tab === "showroom", "back from the Market didn't return to the Showroom: " + JSON.stringify(w));
    const d0 = await p.evaluate(() => history.state && history.state.nav);
    await p.evaluate(() => openProfile(SRPOSTS.find((x) => x.author.username !== ME.username).author.username)); await p.waitForSelector("#sheetx");
    await p.locator("#sheetx").tap(); await p.waitForTimeout(450);
    const cl = await p.evaluate(() => ({ prof: !!PROFILE, nav: history.state && history.state.nav }));
    ok(!cl.prof && cl.nav === d0, "closing a profile with ✕ left its back step behind (back would do nothing): " + JSON.stringify(cl) + " vs " + d0);
  });
  await step(d, "artwork quality: a transparent PNG is kept exactly, an oversized JPEG is capped at 3000px; sharp feed copies; the opened post shows the full size", async () => {
    const make = (w, h, type = "image/png") => p.evaluate(([w, h, type]) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
      x.strokeStyle = "#111"; x.lineWidth = 1; for (let i = 0; i < h; i += 6) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i + 40); x.stroke(); }
      x.fillStyle = "#98FC68"; x.fillRect(w / 4, h / 4, w / 2, h / 2); x.clearRect(w / 3, h / 3, w / 4, h / 4);   // a see-through hole
      if (type === "image/jpeg") { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#ff7a45"); g.addColorStop(1, "#18c6a0"); x.globalCompositeOperation = "destination-over"; x.fillStyle = g; x.fillRect(0, 0, w, h); }
      return c.toDataURL(type, .98).split(",")[1]; }, [w, h, type]).then((b) => Buffer.from(b, "base64"));
    const big = await make(4000, 5000, "image/jpeg"), art = await make(2400, 3000);
    await openCreator();
    await pcFiles(p, [{ name: "print.jpg", mimeType: "image/jpeg", buffer: big }, { name: "poster.png", mimeType: "image/png", buffer: art }]);
    await p.waitForFunction(() => PCOMPOSE.imgs.length === 2 && !PCOMPOSE.upN, null, { timeout: 45000 });
    const [capped, im] = await p.evaluate(() => PCOMPOSE.imgs);
    ok(capped.w === 2400 && capped.h === 3000, "a 4000×5000 upload wasn't capped at 3000: " + JSON.stringify(capped));
    const cb = Buffer.from(await (await fetch(B + capped.url)).arrayBuffer());
    ok(cb[0] === 0xff && cb[1] === 0xd8 && cb.length < big.length, "the capped copy isn't a smaller JPEG");
    console.log(`       (sizes: 4000×5000 JPEG ${(big.length / 1e6).toFixed(1)}MB → stored ${(cb.length / 1e6).toFixed(1)}MB; 2400×3000 PNG kept ${(art.length / 1e6).toFixed(1)}MB)`);
    ok(im.w === 2400 && im.h === 3000 && im.tw === 1440 && im.sw === 480, "sizes: " + JSON.stringify(im));
    const orig = Buffer.from(await (await fetch(B + im.url)).arrayBuffer());
    ok(orig.equals(art), `the original wasn't kept byte for byte (${orig.length} vs ${art.length})`);
    const th = Buffer.from(await (await fetch(B + im.thumb)).arrayBuffer());
    ok(th[0] === 0x89 && th[1] === 0x50, "the feed copy of a transparent design isn't a PNG (it would go black)");
    await p.evaluate(() => { PCOMPOSE.imgs.shift(); PCOMPOSE.idx = 0; render(); });
    await toDetails(p);
    await p.locator("#pcbody").fill("Tournament entry");
    await p.locator("#pcgo").tap();
    await p.waitForFunction(() => PQ.length && PQ.every((c) => c.state === "done"), null, { timeout: 15000 });
    const np = (await myPosts())[0];
    ok(np.images && np.images[0].tw === 1440 && np.images[0].sm, "the post didn't keep its copies: " + JSON.stringify(np.images));
    await p.evaluate(async () => { TAB = "showroom"; SRPOSTS = []; render(); await loadShowroom(true); });
    const img = p.locator(`#sr-grid img[src="${np.images[0].thumb}"]`).first();
    await img.waitFor({ timeout: 6000 });
    ok(/480w.*1440w.*2400w/.test(await img.getAttribute("srcset")), "no srcset on the feed picture");
    await p.evaluate((id) => openPostById(id), np.id);
    await p.waitForSelector("#poov img[data-zoom]", { timeout: 5000 });
    ok((await p.locator("#poov img[data-zoom]").first().getAttribute("src")) === np.images[0].url, "the opened post isn't showing the original");
    await p.locator("#poov img[data-zoom]").first().tap();
    await p.waitForSelector("#lb img", { timeout: 3000 });
    ok((await p.locator("#lb img").getAttribute("src")) === np.images[0].url, "zoom isn't the original");
    await p.evaluate(() => { LIGHTBOX = null; POSTOPEN = null; OPENCOMMENTS = null; TAB = "showroom"; render(); });
  });
  await step(d, "shoppable post: tag a product from your shop, it shows under the work, tapping it opens the listing", async () => {
    const tee = (await api("/api/market?seller=tester", token)).listings.find((l) => l.title === "E2E Tee");
    ok(tee, "no E2E Tee to tag");
    await openCreator();
    await pcFiles(p, UPLOAD_PNG);
    await toDetails(p);
    await p.locator("#pcshop").tap();
    await p.locator(".pickrow", { hasText: "E2E Tee" }).first().tap();
    ok(await p.evaluate(() => PCOMPOSE.products.length === 1), "product not tagged");
    await p.waitForFunction(() => !PCOMPOSE.upN, null, { timeout: 8000 });
    await p.locator("#pcgo").tap();
    await p.waitForFunction(() => PQ.length && PQ.every((c) => c.state === "done"), null, { timeout: 10000 });
    const np = (await myPosts())[0];
    ok(np.products.length === 1 && np.products[0].id === tee.id && np.products[0].title === "E2E Tee", "post products: " + JSON.stringify(np.products));
    await p.evaluate(async (id) => { TAB = "showroom"; SRPOSTS = []; render(); await loadShowroom(true); }, np.id);
    const chip = p.locator(`#sr-grid .px-prod[data-pxshop="${tee.id}"]`).first();
    await chip.waitFor({ timeout: 6000 }); await chip.scrollIntoViewIfNeeded();
    await chip.tap();
    await p.waitForFunction((id) => TAB === "market" && MKTVIEW === "detail" && MKTONE && MKTONE.id === id, tee.id, { timeout: 6000 });
    await p.evaluate(() => { TAB = "showroom"; MKTVIEW = "browse"; render(); });
  });
  /* "You should be able to upload music with the post composer too" (2026-10-09). */
  await step(d, "upload a song from the post creator: name it, add a cover — with no photos the cover is the post's picture; your songs come first, and the same file again is the song you have", async () => {
    await openCreator();
    await toDetails(p);
    await p.locator("[data-pcmusadd]").tap();
    { const [fc] = await Promise.all([p.waitForEvent("filechooser", { timeout: 8000 }), p.locator("#pcmusup").click()]); await fc.setFiles({ name: "my-song.wav", mimeType: "audio/wav", buffer: wav(2, 440) }); }
    await p.waitForSelector("#trkeov", { timeout: 10000 });
    ok(await p.evaluate(() => PCOMPOSE.track && PCOMPOSE.track.title === "my-song"), "the song isn't on the post");
    await p.locator("#trketitle").fill("Composer Song");
    await p.locator("#trkeart").setInputFiles(UPLOAD_PNG2);
    await p.waitForFunction(() => TRKEDIT && TRKEDIT.artworkUrl, null, { timeout: 8000 });
    await p.locator("#trkesave").tap();
    await p.waitForFunction(() => !TRKEDIT && PCOMPOSE && PCOMPOSE.track.title === "Composer Song" && PCOMPOSE.track.artworkUrl, null, { timeout: 8000 });
    ok(await p.locator(".pc-cov").count() === 1 && await p.locator(".pc-covtag", { hasText: "Song cover" }).count() === 1, "the cover isn't the picture in the creator");
    await p.locator("#pcgo").tap();
    await p.waitForFunction(() => PQ.length && PQ.every((c) => c.state === "done"), null, { timeout: 10000 });
    const np = (await myPosts())[0];
    ok(np.audioTrack && np.audioTrack.title === "Composer Song" && np.imageUrl && np.imageUrl === np.audioTrack.artworkUrl && np.mediaW > 0,
      "post: " + JSON.stringify({ t: np.audioTrack, img: np.imageUrl, w: np.mediaW }));
    /* The same song twice (2026-10-11): your songs come first in Add music, and the same file again is the song you have. */
    await openCreator();
    await toDetails(p);
    await p.locator("[data-pcmusadd]").tap();
    await p.waitForSelector(".pcmus-row", { timeout: 8000 });
    ok(/Composer Song/.test(await p.locator(".pcmus-row").first().innerText()), "your own song isn't first in Add music: " + await p.locator(".pcmus-row").first().innerText());
    { const [fc] = await Promise.all([p.waitForEvent("filechooser", { timeout: 8000 }), p.locator("#pcmusup").click()]); await fc.setFiles({ name: "my-song.wav", mimeType: "audio/wav", buffer: wav(2, 440) }); }
    await p.waitForFunction(() => PCOMPOSE && PCOMPOSE.track && !PCOMPOSE.musup, null, { timeout: 10000 });
    await p.waitForTimeout(300);
    ok(await p.evaluate((id) => PCOMPOSE.track.id === id && PCOMPOSE.track.title === "Composer Song", np.audioTrack.id), "the same file made a second song: " + JSON.stringify(await p.evaluate(() => PCOMPOSE.track)));
    ok(await p.locator("#trkeov").count() === 0, "it asked to name a song you already named");
    const mine = (await api("/api/tracks?mine=1", token)).tracks.filter((x) => x.title === "Composer Song");
    ok(mine.length === 1, "two copies in the library: " + mine.length);
    await p.evaluate(() => { PCOMPOSE = null; render(); });
    // out of the library again, so the Music steps below play the seeded songs they expect
    await fetch(B + "/api/tracks/" + np.audioTrack.id, { method: "DELETE", headers: { authorization: "Bearer " + token } });
    await p.evaluate(() => { TRACKS = null; });   // the save above loaded the library list; let it load fresh
  });
  /* "You should be able to listen to a song before you pick it for a post" (2026-10-13). */
  /* "You should be able to select what part the song plays" (2026-10-25): a bar under the picked song, a 15-second window to drag */
  await step(d, "which part of the song plays: drag the window under a long song, the times follow, and the post keeps that start", async () => {
    await openCreator();
    await toDetails(p);
    await p.locator("[data-pcmusadd]").tap();
    { const [fc] = await Promise.all([p.waitForEvent("filechooser", { timeout: 8000 }), p.locator("#pcmusup").click()]); await fc.setFiles({ name: "long-song.wav", mimeType: "audio/wav", buffer: wav(24, 330) }); }
    await p.waitForSelector("#trkeov", { timeout: 15000 });
    await p.locator("#trketitle").fill("Long Song");
    await p.locator("#trkesave").tap();
    await p.waitForFunction(() => !TRKEDIT && PCOMPOSE && PCOMPOSE.track && PCOMPOSE.track.title === "Long Song", null, { timeout: 10000 });
    ok(await p.evaluate(() => PCOMPOSE.track.durationMs >= 23000), "the song's length should be known: " + await p.evaluate(() => PCOMPOSE.track.durationMs));
    await p.waitForSelector("#pcpartbar", { timeout: 5000 });
    const before = await p.evaluate(() => ({ start: PCOMPOSE.musStart || 0, t: document.querySelector("#pcpartt").textContent }));
    ok(before.start === 0 && before.t.startsWith("0:00 – 0:15"), "a picked song should start at the top: " + JSON.stringify(before));
    const bar = await p.locator("#pcpartbar").boundingBox();
    await p.mouse.move(bar.x + bar.width * 0.3, bar.y + bar.height / 2); await p.mouse.down();
    await p.mouse.move(bar.x + bar.width * 0.9, bar.y + bar.height / 2, { steps: 6 }); await p.mouse.up();
    const after = await p.evaluate(() => ({ start: PCOMPOSE.musStart || 0, t: document.querySelector("#pcpartt").textContent, left: parseFloat(document.querySelector("#pcpartwin").style.left) }));
    ok(after.start >= 8000 && after.start <= 9000 && after.t.startsWith("0:0" + Math.round(after.start / 1000)) && after.left > 30, "dragging to the end should land the window on the last 15 seconds: " + JSON.stringify(after));
    await p.locator("#pcbody").fill("From the drop");
    await p.locator("#pcgo").tap();
    await p.waitForFunction(() => PQ.length && PQ.every((c) => c.state === "done"), null, { timeout: 10000 });
    const np = (await myPosts())[0];
    ok(np.audioTrack && np.audioTrack.title === "Long Song" && np.audioStart === after.start, "the post should keep where the song starts: " + JSON.stringify({ audioStart: np.audioStart, start: after.start }));
    await fetch(B + "/api/tracks/" + np.audioTrack.id, { method: "DELETE", headers: { authorization: "Bearer " + token } });
    await p.evaluate(() => { TRACKS = null; PQ = []; TAB = "showroom"; render(); });   // the library list loaded with the song in it; let it load fresh
  });
  // 2026-10-29: "Editing a post should bring up the post composer like Instagram"
  await step(d, "typing something opens an edit screen (Cancel · title · Done across the top, a plain field), not a pill-box bubble", async () => {
    const got = p.evaluate(() => uiPrompt("Rename playlist", { value: "Late night mix", okLabel: "Save" }));
    await p.waitForSelector(".ui-ov .ui-in", { timeout: 4000 });
    const look = await p.evaluate(() => { const i = document.querySelector(".ui-ov .ui-in"), c = getComputedStyle(i), ok = document.querySelector(".ui-ov .ui-ok");
      return { r: parseFloat(c.borderTopLeftRadius) || 0, top: c.borderTopWidth, head: !!ok.closest(".ui-ehead"), okBg: getComputedStyle(ok).backgroundColor }; });
    ok(look.r === 0 && look.top === "0px", "the field is still a rounded box: " + JSON.stringify(look));
    ok(look.head && /rgba\(0, 0, 0, 0\)|transparent/.test(look.okBg), "Save isn't a plain word in the top bar: " + JSON.stringify(look));
    await p.locator(".ui-ov .ui-in").fill("Mix two");
    await p.locator(".ui-ov .ui-ok").tap();
    ok(await got === "Mix two" && await p.locator(".ui-ov").count() === 0, "Save didn't hand back what was typed");
    const asked = p.evaluate(() => uiConfirm("Delete post?", "This can't be undone.", { okLabel: "Delete", danger: true }));
    await p.waitForSelector(".ui-ov .ui-alert", { timeout: 4000 }); await p.waitForTimeout(400);
    const sh = await p.evaluate(() => { const r = document.querySelector(".ui-ov .ui-alert").getBoundingClientRect(); return { bottom: Math.round(r.bottom), w: Math.round(r.width), vh: innerHeight, vw: innerWidth }; });
    ok(sh.vw >= 620 || (sh.bottom >= sh.vh - 1 && sh.w === sh.vw), "asking is still a pop-up in the middle, not a sheet from the bottom: " + JSON.stringify(sh));
    await p.locator(".ui-ov .ui-cancel").tap();
    ok(await asked === false && await p.locator(".ui-ov").count() === 0, "Cancel didn't close the sheet");
  });
  await step(d, "⋯ → Edit opens Edit post, the same page as New post with Save: the pictures stay, the caption saves in place", async () => {
    const mine = (await myPosts()).find((x) => x.images && x.images.length || x.imageUrl);
    ok(mine, "no post of mine with a picture to edit");
    await p.evaluate((x) => { POSTOPEN = x; render(); postMenu(x.id); }, mine);
    await p.waitForTimeout(300);
    ok(await p.locator(".c-ma").filter({ hasText: /^\s*Edit\s*$/ }).count() === 1, "⋯ on my own post has no Edit: " + JSON.stringify(await p.evaluate(() => [...document.querySelectorAll(".c-ma")].map((e) => e.textContent.trim()))));
    await p.locator(".c-ma").filter({ hasText: /^\s*Edit\s*$/ }).first().tap();
    await p.waitForSelector("#pcov", { timeout: 4000 });
    const head = await p.evaluate(() => ({ t: document.querySelector("#pcov").textContent, go: document.querySelector("#pcgo").textContent.trim(), th: !!document.querySelector("#pcov .pc-box .pc-th img"),
      add: document.querySelectorAll("#pcov .pc-plus,#pcov .pc-rm,#pcov .pc-the,#pcov .pc-pick,#pcstory").length, imgs: document.querySelectorAll("#pcov .pc-th img").length, cap: document.querySelector("#pcbody").value }));
    ok(head.t.includes("Edit post") && head.go === "Save" && head.th && head.add === 0 && head.imgs >= 1 && head.cap === (mine.body || ""), "the post maker didn't open on the post as Edit post: " + JSON.stringify(head));
    await p.locator("#pccancel").tap(); await p.waitForTimeout(300);
    ok(await p.evaluate(() => !PCOMPOSE), "Cancel with nothing changed should just close");
    await p.evaluate((x) => { postMenu(x.id); }, mine); await p.locator(".c-ma").filter({ hasText: /^\s*Edit\s*$/ }).first().tap(); await p.waitForSelector("#pcbody");
    await p.locator("#pcbody").fill("Edited from the post maker #poster");
    await p.locator("#pcgo").tap();
    await p.waitForFunction(() => !PCOMPOSE, null, { timeout: 6000 });
    const after = (await myPosts()).find((x) => x.id === mine.id);
    ok(after.body === "Edited from the post maker #poster" && after.imageUrl === mine.imageUrl && !!after.editedAt, "the edit didn't save in place: " + JSON.stringify({ body: after.body, img: after.imageUrl === mine.imageUrl }));
    ok(await p.evaluate((id) => likeCopies(id).every((x) => x.body === "Edited from the post maker #poster"), mine.id), "the post on screen still shows the old caption");
    await p.evaluate(() => { POSTOPEN = null; TAB = "showroom"; render(); });
  });
  await step(d, "Add music: ▶ plays a song without picking it, tap again stops it; the row picks it and it keeps playing; closing the post maker stops it", async () => {
    await openCreator();
    await toDetails(p);
    await p.locator("[data-pcmusadd]").tap();
    await p.waitForSelector(".pcmus-row [data-pcprev]", { timeout: 8000 });
    const row = p.locator(".pcmus-row").first(), id = Number(await row.getAttribute("data-pcmuspick"));
    await row.locator("[data-pcprev]").tap(); await p.waitForTimeout(900);
    const s1 = await p.evaluate(() => ({ playing: !!(PCPV && !PCPV.a.paused), at: PCPV && PCPV.a.currentTime, picked: !!PCOMPOSE.track, open: !!PCOMPOSE.pick }));
    ok(s1.playing && s1.at > 0 && !s1.picked && s1.open, "▶ didn't just play the song: " + JSON.stringify(s1));
    ok(await row.locator(".pcmus-pp.on").count() === 1, "the ▶ doesn't show it's playing");
    await row.locator("[data-pcprev]").tap(); await p.waitForTimeout(300);
    ok(await p.evaluate(() => PCPV && PCPV.a.paused), "tapping again didn't stop it");
    await row.locator("[data-pcprev]").tap(); await p.waitForTimeout(500);
    await row.locator(".pcmus-t").tap(); await p.waitForTimeout(400);
    ok(await p.evaluate((id) => PCOMPOSE.track && PCOMPOSE.track.id === id && PCPV && PCPV.id === id && !PCPV.a.paused, id), "picking the song you were hearing stopped it, or didn't pick it");
    await p.locator("[data-pcmusplay]").tap(); await p.waitForTimeout(300);
    ok(await p.evaluate(() => PCPV.a.paused), "the picked song's ▶ didn't pause it");
    await p.locator("[data-pcmusplay]").tap(); await p.waitForTimeout(300);
    await p.evaluate(() => { PCOMPOSE = null; render(); }); await p.waitForTimeout(300);
    ok(await p.evaluate(() => !PCPV), "closing the post maker left the song playing");
  });
  /* 2026-10-30: "I tried uploading a carousel with a video in the middle of it and it didn't work" */
  await step(d, "a carousel with a video in the middle: photo, video, photo post together in that order, and the video plays in the carousel", async () => {
    await openCreator();
    await pcFiles(p, [UPLOAD_PNG, UPLOAD_WEBM, UPLOAD_PNG2]);
    await p.waitForFunction(() => PCOMPOSE && PCOMPOSE.imgs.length === 3 && !PCOMPOSE.upN, null, { timeout: 30000 });
    const kinds = await p.evaluate(() => PCOMPOSE.imgs.map((im) => (im.video ? "video" : "photo")).join(","));
    ok(kinds === "photo,video,photo", "the picks didn't keep their order with the video in the middle: " + kinds);
    ok(await p.locator(".pc-strip .pc-th").nth(1).locator(".pc-vmark").count() === 1, "the video's thumbnail has no play mark");
    await toDetails(p);
    await p.locator("#pcbody").fill("mixed carousel");
    await p.locator("#pcgo").tap();
    await p.waitForFunction(() => PQ.length && PQ.every((c) => c.state === "done"), null, { timeout: 15000 });
    const np = (await myPosts()).find((x) => /mixed carousel/.test(x.body || ""));
    ok(np && np.images && np.images.length === 3 && np.images[1].video && /\.jpg$/.test(np.images[1].url) && !np.videoUrl, "the post isn't a 3-slide carousel with a video slide: " + JSON.stringify(np && np.images));
    await p.evaluate((pp) => openPost(pp), np); await p.waitForSelector(".po-ov .caro video.caro-v", { state: "attached", timeout: 8000 });
    await p.locator(".po-ov .caro-t").first().evaluate((t) => { t.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); t.scrollLeft = t.clientWidth; });   // a swipe, as a finger makes one
    const played = await p.waitForFunction(() => { const v = document.querySelector(".po-ov video.caro-v"); return v && !v.paused; }, null, { timeout: 8000 }).then(() => true, () => false);
    ok(played, "the video slide didn't play when swiped to");
    await p.evaluate(() => { POSTOPEN = null; TAB = "showroom"; render(); });
  });
  /* "Update the post maker to simple video editing, cover etc" (2026-10-08). */
  await step(d, "video editor: a cover arrives by itself; trim, sound off and 4:5 ride on the post and the feed honours them", async () => {
    await openCreator();
    await pcFiles(p, UPLOAD_WEBM);
    await p.waitForFunction(() => PCOMPOSE && PCOMPOSE.vid && !PCOMPOSE.vidbusy, null, { timeout: 15000 });
    ok(await p.evaluate(() => /^\/uploads\/.+-poster\.jpg$/.test(PCOMPOSE.cover || "")), "no automatic cover: " + await p.evaluate(() => PCOMPOSE.cover));
    await p.locator("[data-pcvedit]").tap();
    await p.waitForSelector(".ved");
    await p.waitForFunction(() => VED && VED.dur > 5000, null, { timeout: 8000 });
    const set = (sel, v) => p.locator(sel).evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }, v);
    await set('[data-vedh="start"]', 1000); await set('[data-vedh="end"]', 4000);
    ok((await p.locator("#vedlen").textContent()) === "0:03", "trim length shows " + await p.locator("#vedlen").textContent());
    await set('[data-vedh="start"]', 3800);
    ok(await p.evaluate(() => VED.e.start === 3000), "the handles crossed / went under a second: " + await p.evaluate(() => VED.e.start));
    await set('[data-vedh="start"]', 1000);
    await p.locator('[data-vedt="sound"]').tap(); await p.locator("#vedsnd").uncheck();
    await p.locator('[data-vedt="frame"]').tap(); await p.locator('[data-vedr="4:5"]').tap();
    ok(await p.evaluate(() => getComputedStyle(document.querySelector(".ved-frame")).aspectRatio.replace(/\s/g, "") === "4/5"), "the preview isn't 4:5");
    await p.locator("#vedok").tap();
    await toDetails(p);
    ok((await p.locator("#pcved .pc-v").textContent()) === "Trimmed · Sound off · 4:5", "summary: " + await p.locator("#pcved .pc-v").textContent());
    await p.locator("#pcgo").tap();
    await p.waitForFunction(() => PQ.length && PQ.every((c) => c.state === "done"), null, { timeout: 10000 });
    let np = (await myPosts())[0];
    /* The light feed copy is made in the background; once it lands the feed swaps to it (once). Wait for it,
       so the repaint check below compares like with like on a fast or a slow runner. */
    for (let i = 0; i < 120 && np.videoPlayUrl === np.videoUrl; i++) { await p.waitForTimeout(250); np = (await myPosts())[0]; }
    ok(/-feed\.mp4$/.test(np.videoPlayUrl || ""), "no light feed copy: " + np.videoPlayUrl);
    ok(JSON.stringify(np.video) === JSON.stringify({ start: 1000, end: 4000, muted: true, ratio: "4:5" }) && /-poster\.jpg$/.test(np.thumbUrl), "post: " + JSON.stringify({ v: np.video, th: np.thumbUrl }));
    await p.evaluate(async () => { TAB = "showroom"; SRPOSTS = []; render(); await loadShowroom(true); });
    const vbase = np.videoUrl.replace(/\.[^.]+$/, "");   // the original or its light feed copy
    const v = p.locator(`#sr-grid video[src*="${vbase}"], #sr-grid video[data-src*="${vbase}"]`).first();
    await v.waitFor({ state: "attached", timeout: 6000 });
    await v.scrollIntoViewIfNeeded(); await p.waitForTimeout(500);   // near you, a player is loaded (far ones let go)
    const f = await v.evaluate((el) => ({ fill: el.classList.contains("vfill"), ve: el.dataset.ve, silent: "vsilent" in el.dataset, poster: el.getAttribute("poster"),
      mute: !!el.parentElement.querySelector("[data-vmute]") }));
    ok(f.fill && f.ve === "4000" && f.silent && !f.mute && /-poster\.jpg$/.test(f.poster || ""), "feed video: " + JSON.stringify(f));
    /* "Video still not playing" (2026-10-08): every repaint rebuilt the player, so on a slow
       signal it restarted loading every few seconds. The same player must survive a repaint. */
    await v.evaluate((el) => { el.dataset.e2eKeep = "1"; });
    await p.evaluate(() => { render(); srPaint(); });
    ok(await p.locator('#sr-grid video[data-e2e-keep="1"]').count() === 1, "a repaint threw the video player away (it starts loading from scratch)");
  });
  /* "The app struggles when scrolling thru video and post" (2026-10-08): only players near you stay loaded. */
  await step(d, "scrolling: a video two screens away lets go of its player and keeps its cover; it loads again on the way back", async () => {
    await p.evaluate(() => { TAB = "showroom"; POSTOPEN = null; PROFILE = null; render(); });
    const vid = await p.evaluate(() => (SRPOSTS.find((x) => x.videoUrl) || {}).videoPlayUrl || (SRPOSTS.find((x) => x.videoUrl) || {}).videoUrl);
    ok(vid, "no video in the Showroom to test with");
    await p.evaluate((vid) => { const g = document.querySelector("#sr-grid");
      g.insertAdjacentHTML("afterbegin", `<div id="e2efar"><div style="height:${innerHeight * 4}px"></div><div class="vwrap"><video class="sr-img" src="${vid}#t=0.10" poster="/icon-512.png" muted loop playsinline preload="none" data-auto></video></div></div>`);
      document.querySelector(".content .scroll, #app .scroll")?.scrollTo(0, 0); wireVideos(); }, vid);
    await p.waitForTimeout(400);
    const far = await p.evaluate(() => { const v = document.querySelector("#e2efar video"); return { src: v.getAttribute("src"), kept: v.dataset.src, poster: v.getAttribute("poster") }; });
    ok(!far.src && far.kept && far.poster, "a far-away video still holds its player: " + JSON.stringify(far));
    await p.locator("#e2efar video").scrollIntoViewIfNeeded(); await p.waitForTimeout(600);
    ok(await p.evaluate(() => !!document.querySelector("#e2efar video").getAttribute("src")), "the video didn't load again when scrolled to");
    await p.evaluate(() => { document.querySelector("#e2efar")?.remove(); });
  });
  /* "Audio started playing early for a video without being fully on the post" (2026-10-18) */
  await step(d, "a video waits until it's on screen: 60% in view stays still, all of it plays", async () => {
    await p.evaluate(() => { TAB = "showroom"; POSTOPEN = null; PROFILE = null; render(); });
    const vid = await p.evaluate(() => { const x = SRPOSTS.find((q) => q.videoUrl && /\.webm$/.test(q.videoUrl)); return x && x.videoUrl; });
    ok(vid, "no WebM video in the Showroom to test with");
    await p.evaluate((vid) => { document.querySelector("#sr-grid").insertAdjacentHTML("afterbegin",
      `<div id="e2eP"><div style="height:${innerHeight}px"></div><div class="vwrap"><video class="sr-img" src="${vid}#t=0.10" style="height:300px" muted loop playsinline preload="none" data-auto></video></div><div style="height:${innerHeight}px"></div></div>`); wireVideos(); }, vid);
    await p.evaluate(() => { const v = document.querySelector("#e2eP video"); v.scrollIntoView({ block: "end" }); v.closest(".scroll").scrollBy(0, -120); });
    await p.waitForTimeout(900);
    ok(await p.evaluate(() => document.querySelector("#e2eP video").paused), "a video 60% on screen started playing");
    await p.evaluate(() => { document.querySelector("#e2eP video").scrollIntoView({ block: "center" }); }); await p.waitForTimeout(900);
    ok(await p.evaluate(() => !document.querySelector("#e2eP video").paused), "the video didn't play once it was all on screen");
    await p.evaluate(() => { document.querySelector("#e2eP").remove(); });
  });
  /* "Raising volume unmutes video" can't reach a web page; this is the rest of it (2026-10-08). */
  await step(d, "sound stays on: unmute one video and the next one in view plays with sound, until you mute", async () => {
    await p.evaluate(() => { TAB = "showroom"; POSTOPEN = null; PROFILE = null; setVSound(false); render(); });
    const vid = await p.evaluate(() => { const x = SRPOSTS.find((q) => q.videoUrl); return x && (x.videoPlayUrl || x.videoUrl); });
    ok(vid, "no video with sound in the Showroom to test with");
    await p.evaluate((vid) => { const g = document.querySelector("#sr-grid"), one = (i) => `<div class="vwrap" id="e2eS${i}"><video class="sr-img" src="${vid}#t=0.10" muted loop playsinline preload="none" data-auto></video><button class="vmute" data-vmute aria-label="Sound"></button></div>`;
      g.insertAdjacentHTML("afterbegin", `<div id="e2esnd">${one(1)}<div style="height:${innerHeight * 1.2}px"></div>${one(2)}</div>`); wireVideos(); }, vid);
    await p.locator("#e2eS1 video").scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
    await p.locator("#e2eS1 [data-vmute]").tap(); await p.waitForTimeout(200);
    ok(await p.evaluate(() => !document.querySelector("#e2eS1 video").muted && VSOUND), "tapping sound didn't unmute / turn sound on");
    await p.locator("#e2eS2 video").scrollIntoViewIfNeeded(); await p.waitForTimeout(700);
    const st = await p.evaluate(() => ({ first: document.querySelector("#e2eS1 video").muted, next: document.querySelector("#e2eS2 video").muted }));
    ok(st.next === false && st.first === true, "the next video didn't take the sound (or two play at once): " + JSON.stringify(st));
    await p.locator("#e2eS2 [data-vmute]").tap(); await p.waitForTimeout(200);
    ok(await p.evaluate(() => document.querySelector("#e2eS2 video").muted && !VSOUND), "muting didn't turn sound off for the feed");
    await p.evaluate(() => { document.querySelector("#e2esnd")?.remove(); setVSound(false); });
  });
  /* Jorge's recording (2026-10-08): sound on, the video came back grey — iOS
     neither played nor refused a video asked to start with sound and no tap. */
  await step(d, "a video that won't start with sound (no tap) starts muted instead of sitting grey; chosen sound is playback", async () => {
    await p.evaluate(() => { TAB = "showroom"; POSTOPEN = null; PROFILE = null; setVSound(true); render();
      Object.defineProperty(navigator, "audioSession", { value: { type: "auto" }, configurable: true }); });
    const vid = await p.evaluate(() => { const x = SRPOSTS.find((q) => q.videoUrl && /\.webm$/.test(q.videoUrl)); return x && x.videoUrl; });
    ok(vid, "no WebM video in the Showroom to test with");
    await p.evaluate((vid) => { document.querySelector("#sr-grid").insertAdjacentHTML("afterbegin",
      `<div class="vwrap" id="e2eG"><video class="sr-img" src="${vid}#t=0.10" muted loop playsinline preload="none" data-auto></video><button class="vmute" data-vmute aria-label="Sound"></button></div>`);
      const v = document.querySelector("#e2eG video");
      v.play = function () { return this.muted ? HTMLMediaElement.prototype.play.call(this) : new Promise(() => {}); };   // iOS: holds it, never answers
      wireVideos(); }, vid);
    await p.locator("#e2eG video").scrollIntoViewIfNeeded(); await p.waitForTimeout(2600);
    const g = await p.evaluate(() => { const v = document.querySelector("#e2eG video"); return { muted: v.muted, paused: v.paused, session: navigator.audioSession.type }; });
    ok(g.muted && !g.paused, "the video sat waiting for sound instead of playing muted: " + JSON.stringify(g));
    ok(g.session === "playback", "sound wasn't asked for as playback (the silent switch mutes it): " + g.session);
    await p.evaluate(() => { document.querySelector("#e2eG").remove(); setVSound(false); navigator.audioSession.type = "auto"; });
  });
  /* "Low storage … build and plan for it so things are more efficient" (2026-10-08). */
  await step(d, "Data saver: videos wait for a tap (a play button) instead of playing themselves; off, they play again", async () => {
    await p.evaluate(() => { TAB = "showroom"; POSTOPEN = null; PROFILE = null; setLite(true); render(); });
    // the original WebM — this Chromium has no H.264, so it can't play the light feed copy
    const vid = await p.evaluate(() => { const x = SRPOSTS.find((q) => q.videoUrl && /\.webm$/.test(q.videoUrl)); return x && x.videoUrl; });
    ok(vid, "no WebM video in the Showroom to test with");
    const put = (id) => p.evaluate(([vid, id]) => { document.querySelector("#sr-grid").insertAdjacentHTML("afterbegin",
      `<div class="vwrap" id="${id}"><video class="sr-img" src="${vid}#t=0.10" muted loop playsinline preload="none" data-auto></video></div>`); wireVideos(); }, [vid, id]);
    await put("e2elite"); await p.locator("#e2elite video").scrollIntoViewIfNeeded(); await p.waitForTimeout(700);
    ok(await p.evaluate(() => document.querySelector("#e2elite video").paused && !!document.querySelector("#e2elite .vplay")), "Data saver didn't hold the video for a tap");
    await p.locator("#e2elite .vplay").tap(); await p.waitForTimeout(600);
    ok(await p.evaluate(() => !document.querySelector("#e2elite video").paused), "the play button didn't start it");
    await p.evaluate(() => { document.querySelector("#e2elite").remove(); setLite(false); });
    await put("e2elite2"); await p.locator("#e2elite2 video").scrollIntoViewIfNeeded(); await p.waitForTimeout(700);
    ok(await p.evaluate(() => !document.querySelector("#e2elite2 video").paused && !document.querySelector("#e2elite2 .vplay")), "with Data saver off the video didn't play itself");
    await p.evaluate(() => { document.querySelector("#e2elite2").remove(); try { localStorage.removeItem("tnl-lite"); } catch (e) {} });
    await p.locator('.nav [data-tab="profile"]').tap(); await p.locator("#profmenu").tap();
    ok(await p.locator(".c-ma", { hasText: "Data saver" }).count() === 1, "no Data saver switch in ≡");
    await p.evaluate(() => { closeMenu(); TAB = "showroom"; PROFILE = null; render(); });
  });
  // 2026-10-18: "when sharing a song it shares the person's profile, not the song"
  await step(d, "sharing a song from the Music lab sends the song's own page, not the artist's profile", async () => {
    await p.locator('.nav [data-tab="labs"]').tap();
    await p.locator('[data-lab="culture"]').first().tap();
    await fast(p, 3000, () => p.waitForSelector("[data-trkmore]"), "the Music lab's tracks");
    const id = await p.locator("[data-trkmore]").first().getAttribute("data-trkmore");
    await p.evaluate(() => { window.__shared = null; const real = shareMenu; window.__realShare = real; shareMenu = (o) => { window.__shared = o; }; });
    await p.locator("[data-trkmore]").first().tap(); await p.waitForTimeout(300);
    await p.getByText("Share", { exact: true }).last().tap(); await p.waitForTimeout(300);
    const sh = await p.evaluate(() => { const o = window.__shared; shareMenu = window.__realShare; return o && { ...o, origin: location.origin }; });
    ok(sh && sh.link === sh.origin + "/s/" + id, "the song's share link isn't its own page: " + JSON.stringify(sh && sh.link));
    ok(sh && sh.story === `/tr/${id}/story.jpg`, "the song lost its Story card");
    await p.evaluate(() => { closeMenu && closeMenu(); });
  });
  await step(d, "Music: play, the bar shows, the sound moves, next track", async () => {
    await p.locator('.nav [data-tab="labs"]').tap();
    await p.locator('[data-lab="culture"]').first().tap();
    await fast(p, 3000, () => p.waitForSelector("[data-trkplay]"), "the Music lab's tracks");
    await p.evaluate(() => { if (navigator.audioSession) navigator.audioSession.type = "auto"; });
    await p.locator("[data-trkplay]").first().tap(); await p.waitForTimeout(900);
    ok(await p.evaluate(() => !navigator.audioSession || navigator.audioSession.type === "playback"), "music wasn't played as playback — an iPhone's silent switch mutes it");
    const s = await p.evaluate(() => ({ src: AUDIO && AUDIO.src, rs: AUDIO && AUDIO.readyState, err: AUDIO && AUDIO.error && AUDIO.error.code, t: NOWPLAYING && NOWPLAYING.title, playing: !!AUDIO && !AUDIO.paused, at: AUDIO && AUDIO.currentTime,
      full: !!document.querySelector(".npf .npf-pp") }));
    ok(s.t && s.playing && s.at > 0 && s.full, "playback: " + JSON.stringify(s));
    await p.locator(".npf [data-nownext]").tap(); await p.waitForTimeout(400);
    ok(await p.evaluate(() => NOWPLAYING && NOWPLAYING.title) !== s.t, "next didn't move on");
    await p.locator("[data-npfclose]").tap(); await p.waitForTimeout(400);
    ok(await p.evaluate(() => getComputedStyle(document.querySelector(".nowbar")).display !== "none" && !document.querySelector(".npf")), "closing the song didn't leave the bar playing at the bottom");
    await p.locator(".nowbar [data-nowclose]").tap();
  });
  /* "You listen to music and
     build your own playlist while in the lab" (2026-10-12). */
  await step(d, "Music: ⊕ on the bar makes a playlist from what's playing, ⊕ on a song adds it, the playlist plays as its own list, back walks out", async () => {
    await p.locator('[data-ctx="lib"] .trk-t').first().tap(); await p.waitForTimeout(700);
    const first = await p.evaluate(() => NOWPLAYING && NOWPLAYING.id);
    ok(first, "tapping a song's row didn't play it");
    /* "when you click a song the whole song menu comes up" — the song, full screen */
    ok(await p.locator(".npf .npf-pp").count() === 1 && /PLAYING FROM/.test(await p.locator(".npf-from").innerText()), "tapping a song didn't bring it up full screen");
    await p.locator(".npf [data-nowadd]").tap();
    await p.locator(".pick").getByText("New playlist", { exact: true }).tap();
    await p.locator(".ui-ov input").fill("E2E mix");
    await p.locator(".ui-ov").getByText("Create", { exact: true }).tap();
    await p.waitForFunction(() => PLISTS && PLISTS.some((x) => x.name === "E2E mix"), null, { timeout: 5000 });
    await p.waitForTimeout(300);
    ok(await p.locator(".npf .npf-add.on").count() === 1, "the song's ⊕ didn't become ✓ once it was in a playlist");
    ok(await p.evaluate((id) => NOWPLAYING && NOWPLAYING.id === id, first), "making a playlist changed the song");
    await p.goBack(); await p.waitForTimeout(500);
    ok(await p.evaluate(() => !NOWFULL && !document.querySelector(".npf")), "back didn't close the full-screen song");
    ok(await p.locator(".nowbar .now-add.on").count() === 1, "the bar's ⊕ isn't ✓ for a song in a playlist");
    const row = p.locator('.trk[data-ctx="lib"]').nth(1);
    const second = Number(await row.getAttribute("data-trk"));
    await row.locator("[data-trkadd]").tap();
    await p.locator(".pickrow", { hasText: "E2E mix" }).tap(); await p.waitForTimeout(500);
    ok(await row.locator(".trk-add.on").count() === 1, "the song's ⊕ didn't become ✓");
    await p.locator('[data-musv="playlists"]').tap();
    await p.locator(".pl-row", { hasText: "E2E mix" }).tap();
    await p.waitForSelector('#plplay:not([disabled])', { timeout: 5000 });
    ok(await p.locator('.trk[data-ctx="pl"]').count() === 2, "the playlist doesn't hold both songs");
    await p.locator("#plplay").tap(); await p.waitForTimeout(500);
    const q = await p.evaluate(() => PLAYQ.map((t) => t.id).join());
    ok(q === [first, second].join(), "Play didn't play the playlist as its own list: " + q);
    ok(/PLAYLIST/.test(await p.locator(".npf-from").innerText()) && await p.locator(".npf-row").count() === 1, "the full-screen song doesn't say it's playing from the playlist, with one song up next");
    await p.locator("[data-npfclose]").tap(); await p.waitForTimeout(400);
    await p.goBack(); await p.waitForTimeout(500);
    ok(await p.evaluate(() => !PLIST && MUSVIEW === "playlists"), "back from the playlist didn't land on Playlists");
    await p.locator(".nowbar [data-nowclose]").tap();
    await p.locator('[data-musv="songs"]').tap();
  });
  await step(d, "DM: open a chat, send a message, it arrives", async () => {
    await p.evaluate(() => openDM("friend")); await p.waitForSelector("#cxdraft");
    await p.locator("#cxdraft").fill("hey from e2e");
    await p.locator("#cxsend").tap(); await p.waitForTimeout(800);
    ok(await p.locator(".cx").getByText("hey from e2e").count() > 0, "the message isn't on screen");
    const { token: ft } = await login("friend");
    ok(JSON.stringify(await api("/api/chats", ft)).includes("hey from e2e") || JSON.stringify(await api("/api/dm", ft)).includes("hey from e2e"), "friend's inbox doesn't have it");
  });
  /* 2026-10-20 one kit: the top bar is search · messages · bell; day/night lives in the profile menu */
  await step(d, "signed in, the top bar has no moon; Dark mode in the profile menu switches night on, Light mode brings day back", async () => {
    await p.evaluate(() => { DMOPENPANEL = false; CHAT = null; paintLayer(); PROFILE = null; TAB = "showroom"; render(); });
    ok(await p.locator(".top [data-theme-set]").count() === 0, "the signed-in top bar still has a day/night button");
    const viaMenu = async (label) => { await p.locator('.nav [data-tab="profile"]').tap(); await p.waitForSelector("#profmenu"); await p.locator("#profmenu").tap();
      await p.locator(".c-ma", { hasText: label }).first().tap(); await p.waitForTimeout(200); };
    await viaMenu("Dark mode");
    ok(await p.evaluate(() => document.documentElement.dataset.theme === "dark" && localStorage.getItem("tnl-theme") === "dark"), "night didn't switch on");
    await viaMenu("Light mode");
    ok(await p.evaluate(() => document.documentElement.dataset.theme) === "light", "day didn't come back");
    await p.evaluate(() => { PROFILE = null; TAB = "showroom"; render(); });
  });
  /* 2026-10-20 one kit, part 4: Messages, Notifications and Search wear the kit's head; Chats / Requests are underline tabs; one search field */
  await step(d, "one kit: Messages is ‹ · Messages · new with Chats / Requests underlined; Notifications and Search open with ‹ · title and the one search field", async () => {
    await p.locator("#dmBtn").tap(); await p.waitForSelector("#cxclose");
    ok(await p.locator(".cx .sh .sh-back#cxclose").count() === 1 && await p.locator(".cx .sh .sh-acts #cxnew.ib").count() === 1 && await p.locator(".cx .ktabs [data-itab=requests]").count() === 1 && await p.locator(".cx-h.cx-ih, .cx-tabs").count() === 0, "Messages doesn't wear the kit head and tabs");
    await p.locator("#cxclose").tap(); await p.waitForTimeout(300);
    await p.locator("#notifBtn").tap(); await p.waitForSelector("#npx");
    ok(await p.locator(".nf > .sh .sh-back#npx").count() === 1 && (await p.locator(".nf > .sh .sh-h").innerText()) === "Notifications", "Notifications doesn't wear the kit head");
    await p.locator("#npx").tap(); await p.waitForTimeout(300);
    await p.locator("#searchBtn").tap(); await p.waitForSelector("#sq");
    ok(await p.locator(".sheetc > .sh .sh-back#sx").count() === 1 && await p.locator(".ksearch #sq").count() === 1, "Search doesn't wear the kit head and search field");
    await p.locator("#sx").tap(); await p.waitForTimeout(300);
  });
  /* 2026-11-04 Echo: LABS help pinned at the top of Messages (admins only until the switch). The tester is the first member, so an admin. */
  await step(d, "Echo: pinned at the top of Chats, answers a question with a fact card, takes a thumbs up, learns from 'I meant…', back lands on the inbox", async () => {
    await p.locator("#dmBtn").tap(); await p.waitForSelector("#cxclose");
    ok(await p.locator(".cx-list > :first-child").getAttribute("id") === "echorow", "Echo isn't the first row of Chats");
    await p.locator("#echorow").tap(); await p.waitForSelector("#echodraft", { timeout: 4000 });
    await p.waitForSelector(".echo-chips .chip", { timeout: 4000 });   // the hello and the starter questions
    await p.locator("#echodraft").fill("where is my order"); await p.locator("#echosend").tap();
    await p.waitForSelector("[data-echoturn] .echo-facts", { timeout: 5000 });
    ok((await p.locator("[data-echoturn] .c-b").first().innerText()).includes("Orders") && await p.locator("[data-echoturn] .echo-rate [data-echoyes]").count() === 1, "no answer with a fact card and thumbs");
    await p.locator("[data-echoyes]").first().tap(); await p.waitForTimeout(300);
    ok((await p.locator("[data-echoturn] .echo-rate").first().innerText()).includes("Thanks"), "the thumbs up didn't register");
    await p.locator("#echodraft").fill("zorp"); await p.locator("#echosend").tap();
    await p.waitForSelector("[data-echoperson]", { timeout: 5000 });   // a miss offers a person
    ok(await p.locator("[data-echoturn]").count() === 2, "the miss didn't show as a turn");
    ok(await p.evaluate(() => ECHOOPEN && DMOPENPANEL && !CHAT), "Echo isn't the open screen inside Messages");
    await p.locator("#echoback").tap(); await p.waitForTimeout(400);
    ok(await p.evaluate(() => !ECHOOPEN && DMOPENPANEL) && await p.locator("#echorow").count() === 1, "back didn't land on the inbox with Echo still pinned");
    ok((await p.locator("#echorow .cx-rs").innerText()).includes("don't have an answer"), "the row doesn't carry Echo's last line");
    await p.locator("#cxclose").tap(); await p.waitForTimeout(300);
  });
  /* 2026-10-21 "Instagram level": tag people on the picture, Advanced settings, Preview, hidden like count */
  await step(d, "composer: Tag people puts a pin on the photo where you tap; Advanced hides the like count and takes alt text; Preview is the Showroom card; the post carries it all and the person icon shows the pin", async () => {
    await p.evaluate(() => { PCOMPOSE = null; PICKER = null; LAB = null; TAB = "showroom"; render(); });
    await openCreator();
    await pcFiles(p, [UPLOAD_PNG2]);
    await p.waitForFunction(() => PCOMPOSE && PCOMPOSE.imgs.length === 1 && !PCOMPOSE.upN, null, { timeout: 10000 });
    await p.waitForSelector(".pc-box .pc-th img"); await toDetails(p); await p.waitForTimeout(400);
    await p.locator("#pctag").tap(); await p.waitForSelector(".pc-taghint");
    const img = p.locator("#pctrack .pc-slide img").first();
    await p.waitForFunction(() => { const im = document.querySelector("#pctrack .pc-slide img"); return im && im.complete && im.naturalWidth > 0; }, null, { timeout: 8000 });   // Tag people repaints the stage: the picture is a new element, measured only once it has loaded (2026-11-15: measured too soon once on GitHub, and every step after it fell over)
    const at = await p.evaluate(() => { const im = document.querySelector("#pctrack .pc-slide img"), r = im.getBoundingClientRect(), nw = im.naturalWidth, nh = im.naturalHeight, s = Math.min(r.width / nw, r.height / nh), w = nw * s, h = nh * s;
      return { x: r.left + (r.width - w) / 2 + w * 0.5, y: r.top + (r.height - h) / 2 + h * 0.25 }; });
    await p.mouse.click(at.x, at.y); await p.waitForSelector(".pickrow", { timeout: 5000 });
    await p.locator(".pickrow", { hasText: "friend" }).first().tap(); await p.waitForTimeout(400);
    const pin = await p.evaluate(() => (PCOMPOSE.tags || []).find((u) => u.username === "friend"));
    ok(pin && Math.abs(pin.x - 0.5) < 0.05 && Math.abs(pin.y - 0.25) < 0.05 && await p.locator("#pctrack .pc-pin").count() === 1, "the tap didn't become a pin where the tap was: " + JSON.stringify(pin));
    ok(/Done/.test(await p.locator(".pc-taghint").innerText()), "no Done after placing a pin"); await p.locator(".pc-taghint").tap(); await p.waitForSelector(".pc-box .pc-th img");
    await p.locator("#pcadv").tap(); await p.waitForSelector("#pchide");
    await p.locator("#pchide").check(); await p.locator("#pcalt").fill("A blue test picture"); await p.locator("#pcadvdone").tap(); await p.waitForTimeout(200);
    ok(await p.evaluate(() => PCOMPOSE.hideLikes === true && PCOMPOSE.alt === "A blue test picture"), "Advanced settings didn't stick");
    ok(/Likes hidden/.test(await p.locator("#pcadv .pc-v").innerText()), "the Advanced row doesn't say what's set");
    await p.locator("#pcprev").tap(); await p.waitForSelector("#pcprevbg .sr-card", { timeout: 5000 });
    ok(await p.locator("#pcprevbg .sr-card .post-media img").count() >= 1, "the preview isn't the Showroom card with the picture");
    await p.locator("#pcprevx").tap(); await p.waitForTimeout(200);
    await p.locator("#pcbody").fill("pinned #pintag");
    await p.locator("#pcgo").tap();
    await p.waitForFunction(() => !PCOMPOSE, null, { timeout: 15000 });
    const post = (await myPosts()).find((x) => /pinned #pintag/.test(x.body || ""));
    ok(post && post.pins && post.pins.length === 1 && post.pins[0].username === "friend" && post.hideLikes === true && post.alt === "A blue test picture", "the post didn't carry the pin, hidden likes and alt text: " + JSON.stringify(post && { pins: post.pins, h: post.hideLikes, a: post.alt }));
    await p.evaluate((pp) => openPost(pp), post); await p.waitForSelector(".po-ov [data-pxtags]", { timeout: 8000 });
    const card = p.locator(".po-ov").first();
    await card.locator("[data-pxtags]").first().tap(); await p.waitForTimeout(200);
    ok(await card.locator(".px-pins .px-pin").count() === 1 && /friend/.test(await card.locator(".px-pin").innerText()), "the person icon didn't show the pin on the opened post");
    await card.locator("[data-pxtags]").first().tap(); await p.waitForTimeout(200);
    ok(await card.locator(".px-pins").count() === 0, "tapping again didn't hide the pins");
    await p.evaluate(() => { POSTOPEN = null; TAB = "showroom"; render(); });
  });
  /* 2026-10-30: "see who liked your post", then "I still can't see who liked other people's post" — "1 like" under any post; a tap lists who */
  await step(d, "who liked it: your own post says how many likes, and a tap lists who; someone else's post too", async () => {
    const mine = (await myPosts())[0];
    await api("/api/posts/" + mine.id + "/like", "e2e-friend-session", { liked: true });
    const fresh = (await myPosts()).find((x) => x.id === mine.id);
    await p.evaluate((pp) => openPost(pp), fresh); await p.waitForSelector(".po-ov [data-likers]", { timeout: 8000 });
    const line = p.locator(".po-ov [data-likers]").first();
    ok((await line.innerText()).trim() === "1 like", "your own post doesn't say 1 like: " + await line.innerText());
    const y = await p.evaluate(() => (document.querySelector(".po-ov .po-scroll, .po-ov") || {}).scrollTop || 0);
    await line.tap(); await p.waitForSelector(".pick .pickrow", { timeout: 5000 });
    ok(/Likes/.test(await p.locator(".pick h2").innerText()) && /@friend/.test(await p.locator(".pick .pickrow").first().innerText()), "the list doesn't show who liked it");
    await p.locator("#pickx").tap(); await p.waitForTimeout(250);
    ok(await p.locator(".pick").count() === 0 && await p.evaluate(() => (document.querySelector(".po-ov .po-scroll, .po-ov") || {}).scrollTop || 0) === y, "closing the list didn't land back on the post where it was");
    const theirs = (await api("/api/users/friend", token)).posts.find((x) => !x.hideLikes);
    await api("/api/posts/" + theirs.id + "/like", "e2e-friend-session", { liked: true });
    await p.evaluate((pp) => openPost(pp), (await api("/api/users/friend", token)).posts.find((x) => x.id === theirs.id));
    await p.waitForSelector(".po-ov [data-likers]:not(.zero)", { timeout: 8000 });
    await p.locator(".po-ov [data-likers]").first().tap(); await p.waitForSelector(".pick .pickrow", { timeout: 5000 });
    ok(/@friend/.test(await p.locator(".pick .pickrow").first().innerText()), "someone else's post didn't list who liked it");
    await p.locator("#pickx").tap(); await p.waitForTimeout(250);
    await p.evaluate(() => { POSTOPEN = null; TAB = "showroom"; render(); });
  });
  /* 2026-10-21 "fix all the labs": every post lives on your profile; a lab is where you also show it */
  await step(d, "labs: + inside // Visual opens New post already posting to Your profile · // Visual (take it out → Add a lab); the lab's head says Invite; the archive has no search box", async () => {
    await p.evaluate(() => openLab("pharmacy")); await p.waitForSelector("#labshare");
    ok((await p.locator("#labshare").innerText()).trim() === "Invite", "the lab's head doesn't say Invite");
    await p.locator('.nav [data-tab="post"]').tap(); await p.waitForSelector("#pcov"); await toDetails(p);
    ok(/Visual/.test(await p.locator("#pcto .pc-labchip").innerText()), "New post from inside the lab isn't posting to // Visual");
    ok((await p.locator("#pcgo").innerText()).trim() === "Post" && await p.locator("#pclab").count() === 1 && await p.locator(".pc-opt", { hasText: "Share to a lab" }).count() === 0, "the composer still says Share for posting");
    await p.locator("#pcto [data-pclabrm]").tap(); await p.waitForTimeout(200);
    ok(await p.locator("#pcto .pc-labchip").count() === 0 && /Add a lab/.test(await p.locator("#pclab").innerText()), "taking the lab out didn't leave + Add a lab");
    await p.locator("#pclab").tap(); await p.waitForSelector("[data-pcwlab]");   // 2026-11-15: a new post's + Add a lab opens the lab & #tags screen
    ok(/Lab & #tags/.test(await p.locator(".pc .kform").innerText()) && !/Profile only/.test(await p.locator("#pcov").innerText()), "+ Add a lab didn't open the lab & #tags screen (or it offers Profile only)");
    await p.locator('[data-pcwlab="pharmacy"]').tap(); await p.locator("#pcwnext").tap(); await p.waitForSelector("#pcbody");
    ok(/Visual/.test(await p.locator("#pcto .pc-labchip").innerText()), "picking a lab didn't add its chip");
    await p.evaluate(() => { PCOMPOSE = null; PICKER = null; render(); }); await p.waitForTimeout(200);   // drop the draft without the "discard?" question
    await p.evaluate(() => setLabView("archive")); await p.waitForSelector("#archscroll");
    ok(await p.locator("#archq").count() === 0 && await p.locator("[data-asort=saved]").count() === 1, "the archive still has a search box");
    await p.evaluate(() => openLab("culture")); await p.waitForSelector("#labshare");   // leave Music open, as the later labs step expects
    await p.evaluate(() => { TAB = "showroom"; render(); });
  });
  /* 2026-10-20 one kit, part 3: New post and New listing share the form bar (Cancel · title · the one action) */
  await step(d, "one kit: New post's bar is Cancel · New post, with Post in the box (off until there's something to post); New listing's is Cancel · New listing", async () => {
    await p.locator('.nav [data-tab="post"]').tap(); await p.waitForSelector("#pccancel");
    ok(await p.locator(".pc > .kform #pccancel.kf-b").count() === 1 && await p.locator(".pc-box #pcgo[disabled]").count() === 1 && await p.locator(".pc-top").count() === 0, "New post's bar isn't the kit's form bar (Cancel · New post, Post in the box, off until there's work)");
    await toDetails(p);
    await toFirst(p);
    await p.locator("#pccancel").tap(); await p.waitForTimeout(300);
    await p.evaluate(() => { PCOMPOSE = false; TAB = "market"; MKTVIEW = "sell"; render(); }); await p.waitForSelector(".kform");
    ok((await p.locator(".kform b").first().innerText()) === "New listing" && await p.locator(".pf-top, .pf-x").count() === 0, "New listing's bar isn't the kit's form bar");
    await p.evaluate(() => { MKTVIEW = "browse"; TAB = "showroom"; render(); });
  });
  /* 2026-10-20 one kit, part 2: profiles and Edit profile wear the kit's head and form bar */
  await step(d, "one kit: your profile's head is @name · + · ≡, someone else's is ‹ · @name · ⋯ with a black Follow, and Edit profile's bar is Cancel · title · Done", async () => {
    await p.locator('.nav [data-tab="profile"]').tap(); await p.waitForSelector("#profmenu");
    ok(await p.locator(".pig > .sh .sh-h").count() === 1 && await p.locator(".pig > .sh .sh-acts .ib").count() === 2 && await p.locator(".pig-top, .pig-plus").count() === 0, "your profile doesn't wear the kit head");
    await p.locator("#editb").tap(); await p.waitForSelector("#ed-save");
    ok(await p.locator(".kform #ed-save.btn").count() === 1 && await p.locator(".kform #ed-cancel.kf-b").count() === 1 && await p.locator(".pe-top").count() === 0, "Edit profile's bar isn't the kit's form bar");
    await p.locator("#ed-cancel").tap(); await p.waitForSelector("#editb");
    await p.evaluate(() => openProfile("friend")); await p.waitForSelector("#followb");
    ok(await p.locator(".pig > .sh .sh-back#sheetx").count() === 1 && await p.locator(".pig > .sh .sh-acts #profmore.ib").count() === 1, "someone else's profile has no back · name · more head");
    ok(await p.evaluate(() => { const b = document.querySelector("#followb"); return b && !b.classList.contains("green") && b.classList.contains("btn"); }), "Follow isn't the black main action");
    await p.locator("#sheetx").tap(); await p.waitForTimeout(400);
    await p.evaluate(() => { PROFILE = null; TAB = "showroom"; render(); });
  });
  // 2026-10-28: "make the app fit the size of the phone — the profile grid fills up the edges like Instagram"
  await step(d, "a profile's grid runs edge to edge in 3:4 tiles, three across", async () => {
    await p.evaluate(() => openProfile("friend")); await p.waitForSelector(".pig .worklist.asgrid .work-img", { timeout: 6000 });
    await p.waitForTimeout(300);
    const g = await p.evaluate(() => { const r = document.querySelector(".pig .worklist.asgrid").getBoundingClientRect(), t = document.querySelector(".pig .worklist.asgrid .work-img").getBoundingClientRect();
      return { l: r.left, r: r.right, w: innerWidth, tw: t.width, th: t.height }; });
    ok(Math.abs(g.l) < 1 && Math.abs(g.r - g.w) < 1, `the grid sits inside margins: ${Math.round(g.l)}px to ${Math.round(g.r)}px of ${g.w}px`);
    ok(Math.abs(g.th / g.tw - 4 / 3) < 0.02 && g.tw > g.w / 3 - 3, `tiles are ${Math.round(g.tw)}×${Math.round(g.th)}, not three-across 3:4`);
    // an iPad upright: the profile is the whole screen, not a 390px panel over a dimmed page
    await p.setViewportSize({ width: 820, height: 1180 }); await p.waitForTimeout(300);
    const tab = await p.evaluate(() => { const c = document.querySelector(".sheetc.pig").getBoundingClientRect(), r = document.querySelector(".pig .worklist.asgrid").getBoundingClientRect(); return { cw: c.width, l: r.left, r: r.right }; });
    // …and Messages is the whole screen too (it sat in a 440px column beside a blank white half)
    await p.evaluate(() => { PROFILE = null; render(); openMessages(); }); await p.waitForSelector(".cx-in", { timeout: 4000 }); await p.waitForTimeout(300);
    const cxw = await p.evaluate(() => Math.round(document.querySelector(".cx-in").getBoundingClientRect().width));
    await p.evaluate(() => closeMessages()); await p.waitForTimeout(300);
    ok(cxw === 820, `on an iPad Messages is ${cxw}px wide`);
    await p.evaluate(() => openProfile("friend")); await p.waitForSelector(".pig .worklist.asgrid", { timeout: 4000 });
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(200);
    ok(Math.abs(tab.cw - 820) < 1 && Math.abs(tab.l) < 1 && Math.abs(tab.r - 820) < 1, `on an iPad the profile is ${Math.round(tab.cw)}px wide, grid ${Math.round(tab.l)}–${Math.round(tab.r)}px`);
    await p.evaluate(() => { PROFILE = null; TAB = "showroom"; render(); });
  });
  /* ---- profile v2 (2026-10-07) ---- */
  await step(d, "edit profile: plain rows; a half-typed bio survives the Links screen; Done saves pronouns, bio, links", async () => {
    await p.evaluate(() => { DMOPENPANEL = false; CHAT = null; paintLayer(); });
    await p.locator('.nav [data-tab="profile"]').tap();
    await p.locator("#editb").tap();
    await p.locator("#ed-bio").fill("Beats with @friend.");
    await p.locator("#ed-pro").fill("he/him");
    await p.locator("#ed-links").tap();
    await p.locator('[data-k="url"]').first().fill("tnllabs.com");
    await p.locator('[data-k="title"]').first().fill("Site");
    await p.locator("#pe-addlink").tap();
    await p.locator('[data-k="url"]').nth(1).fill("javascript:alert(1)");
    await p.locator("#pe-back").tap();
    ok(await p.locator("#ed-bio").inputValue() === "Beats with @friend.", "the Links screen wiped the bio");
    await p.locator("#ed-roles").tap();
    await p.locator("#pe-rq").fill("dj");
    await p.locator('#pe-rlist [data-er="DJ"]').tap();
    await p.locator("#pe-back").tap();
    await p.locator("#ed-save").tap();
    await p.waitForFunction(() => !EDITING && PROFILE && PROFILE.user.pronouns === "he/him", null, { timeout: 6000 });
    const u = (await api("/api/users/tester")).user;
    ok(u.bio === "Beats with @friend." && u.pronouns === "he/him" && u.roles.includes("DJ"), "not saved: " + JSON.stringify({ b: u.bio, p: u.pronouns, r: u.roles }));
    ok(u.links.length === 1 && u.links[0].url === "https://tnllabs.com/" && u.links[0].title === "Site", "links: " + JSON.stringify(u.links));
    ok(!("email" in u), "a public profile still carries the email");
    ok((await p.locator(".pig .plink").textContent()).includes("Site") && (await p.locator(".pig-pro").textContent()) === "he/him", "the profile doesn't show them");
    ok(await p.locator('.pbio .mention[data-u="friend"]').count() === 1, "the @mention isn't a link (or took the full stop)");
  });
  await step(d, "profile: no level bar or ladder on the page; ≡ has Dark mode; the level pill opens the short Levels sheet", async () => {
    ok(await p.locator(".plvl, .ladder, [data-ptab=ladder], #logoutb, #blockb").count() === 0, "old clutter still on the profile");
    await p.locator("#profmenu").tap();
    await p.locator(".c-ma", { hasText: "Dark mode" }).tap(); await p.waitForTimeout(200);
    ok(await p.evaluate(() => document.documentElement.dataset.theme) === "dark", "Night didn't switch from ≡");
    await p.locator("#profmenu").tap();
    await p.locator(".c-ma", { hasText: "Light mode" }).tap(); await p.waitForTimeout(200);
    ok(await p.evaluate(() => document.documentElement.dataset.theme) === "light", "Day didn't come back");
    await p.locator("#lvlpill").tap();
    await p.waitForSelector(".lv2");
    ok(await p.locator(".lv2-r").count() === 5 && await p.locator(".cbars, .crung").count() === 0, "Levels isn't the short version");
    await p.locator("#climbx").tap();
  });
  /* "Share button isn't working" (2026-10-08): when the phone refuses the
     share sheet, the tap used to do nothing at all. Now it copies the link,
     or puts it in front of you to copy. */
  await step(d, "Share profile when the phone refuses the share sheet: the link is copied or shown, never nothing", async () => {
    await p.evaluate(() => { window.__gl = []; window.__glReal = window.glitch; window.glitch = (k, x) => window.__gl.push(k + " " + x); });
    await p.evaluate(() => { window.__shareTried = 0; navigator.share = () => { window.__shareTried++; return Promise.reject(new DOMException("blocked", "NotAllowedError")); };
      navigator.clipboard.writeText = () => Promise.reject(new Error("no clipboard")); });
    await p.locator("#shareprof").tap();
    await p.locator(".pick").getByText("Share via…", { exact: true }).tap();
    await p.waitForSelector(".ui-ov .ui-in", { timeout: 4000 });
    ok(await p.evaluate(() => window.__shareTried) === 1, "didn't try the share sheet first");
    ok((await p.locator(".ui-ov .ui-in").inputValue()).endsWith("/u/tester"), "the link offered isn't the profile");
    await p.locator(".ui-ok").tap();
    await p.evaluate(() => { navigator.share = () => Promise.reject(new DOMException("closed", "AbortError")); });
    await p.locator("#shareprof").tap();
    await p.locator(".pick").getByText("Share via…", { exact: true }).tap(); await p.waitForTimeout(400);
    ok(await p.locator(".ui-ov").count() === 0, "closing the sheet yourself shouldn't pop anything up");
    const gl = await p.evaluate(() => { const g = window.__gl; window.glitch = window.__glReal; return g; });
    ok(gl.length === 1 && /share sheet → NotAllowedError/.test(gl[0]), "the refusal wasn't reported (once) for the Glitches page: " + JSON.stringify(gl));
    /* "…to IG stories — for anything on the app": a profile, a listing and a track each have a Story card in their share menu. */
    await p.locator("#shareprof").tap();
    ok(await p.locator(".pick").getByText("Instagram Story", { exact: true }).count() === 1, "no Instagram Story in the profile's share menu");
    await p.evaluate(() => { PICKER = null; render(); });
    const sz = (u) => p.evaluate((u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.naturalWidth + "x" + i.naturalHeight); i.onerror = () => ok("error"); i.src = u; }), u);
    const lid = (await api("/api/market", token)).listings.find((l) => l.images && l.images.length)?.id;
    const tid = (await api("/api/tracks", token)).tracks[0]?.id;
    for (const u of ["/u/tester/story.jpg", lid && `/m/${lid}/story.jpg`, tid && `/tr/${tid}/story.jpg`].filter(Boolean))
      ok((await sz(u)) === "1080x1920", u + " isn't a 1080×1920 Story card: " + await sz(u));
  });
  await step(d, "followers / following open as lists; no Tagged tab (2026-10-18); ⋯ on someone else has Block and Report", async () => {
    await p.locator('[data-flist="following"]').tap();
    await p.waitForSelector(".pick .pickrow, .pick .empty", { timeout: 5000 });
    await p.evaluate(() => { PICKER = null; render(); });
    await p.evaluate(() => openProfile("friend"));
    await p.waitForFunction(() => PROFILE && PROFILE.user.username === "friend" && !PROFILE.loading);
    ok(await p.locator('[data-ptab="tagged"]').count() === 0 && await p.locator("[data-ptab]").count() >= 3, "the profile still has a Tagged tab");
    await p.locator("#profmore").tap();
    ok(await p.locator(".c-ma", { hasText: "Block" }).count() === 1 && await p.locator(".c-ma", { hasText: "Report" }).count() === 1, "⋯ is missing Block/Report");
    await p.evaluate(() => { CMENU = null; paintLayer(); EDITING = false; PROFILE = null; TAB = "showroom"; render(); });
  });
  // 2026-10-09: the music you upload has its own Music tab (a song list), not tiles in the visual grid
  await step(d, "a profile's Music tab: songs with covers, a tap plays, the next one follows, ⋯ shares, a song link picks its song out, leaving stops it", async () => {
    await p.evaluate(() => openProfile("friend"));
    await p.waitForFunction(() => PROFILE && PROFILE.user.username === "friend" && !PROFILE.loading && Array.isArray(PROFILE.tracks));
    await p.locator('[data-ptab="work"]').tap();
    ok(await p.locator(".worklist .pmus-row, .worklist [data-pftrk]").count() === 0, "songs shouldn't be in the visual grid");
    await p.locator('[data-ptab="music"]').tap();
    ok(await p.locator('.pmus-row .pmus-art img[src="/uploads/e2e-p1.png"]').count() === 1, "Night Drive's cover isn't on its row");
    ok(await p.locator(".pmus-row", { hasText: "Reagent" }).count() === 1 && await p.locator(".pmus-row").count() === 3, "the songs aren't all listed");
    ok(await p.locator(".pmus .mcard, .pmus-merch").count() === 0, "merch shows under the songs (taken out 2026-10-11)");
    await p.locator(".pmus-row", { hasText: "Night Drive" }).tap();
    await p.waitForFunction(() => String(MUSAUTOID).startsWith("trk") && NOWPLAYING && NOWPLAYING.title === "Night Drive", null, { timeout: 4000 });
    ok(await p.evaluate(() => nextProfileTrack() && nextProfileTrack().title === "Reagent"), "the next song isn't queued");
    // ⋯ on someone else's song: Share song, no Pin (2026-10-10)
    await p.locator(".pmus-row", { hasText: "Night Drive" }).locator("[data-pftrkmore]").tap();
    await p.waitForSelector(".pick", { timeout: 4000 });
    ok(await p.locator(".pick", { hasText: "Share song" }).count() === 1 && await p.locator(".pick", { hasText: "Pin to top" }).count() === 0, "the song menu is wrong");
    await p.evaluate(() => { PICKER = null; render(); });
    // a song link's landing picks its song out
    const nd = await p.evaluate(() => PROFILE.tracks.find((t) => t.title === "Reagent").id);
    await p.evaluate((id) => { PFSONG = id; render(); }, nd);
    ok(await p.locator(`.pmus-row.hl[data-pftrk="${nd}"]`).count() === 1, "the linked song isn't picked out");
    await p.evaluate(() => { PFSONG = null; });
    await p.evaluate(() => { PROFILE = null; TAB = "showroom"; render(); });
    await p.waitForFunction(() => MUSAUTOID === null && (!AUDIO || AUDIO.paused), null, { timeout: 4000 });
  });

  /* Glitch signals (app/core/glitch.js). Everything above is normal use, so it
     must have recorded nothing: no jumps, no slow screens, no failed saves. */
  const glitches = async () => { await p.evaluate(() => glFlush()); await p.waitForTimeout(600); return api("/api/admin/glitches", token); };
  /* UI signals (app/ui-signals/signals.js, 2026-11-04): every screen change above was
     counted; the admin read sees the screens, the paths and a back — and nothing a member typed. */
  /* Report on every post (app/posts/report, 2026-11-04): "Post should have options to report an issue like Instagram." */
  await step(d, "a Showroom card's ··· has Report: a reason, then a thank-you that offers to block — the report reaches the admin once", async () => {
    await p.evaluate(() => { closeMenu(); PICKER = null; POSTOPEN = null; PROFILE = null; TAB = "showroom"; render(); });
    await p.waitForSelector('.sr-card [data-pmore]', { timeout: 8000 });
    const id = await p.evaluate(() => { const c = SRPOSTS.find((x) => x.author.username === "friend"); return c && c.id; });
    ok(!!id, "no post of friend's in the Showroom to report");
    const before = (await api("/api/admin/reports", token)).reports.filter((r) => r.post_id === id).length;
    await p.locator(`.sr-card[data-pid="${id}"] [data-pmore]`).scrollIntoViewIfNeeded();
    await p.locator(`.sr-card[data-pid="${id}"] [data-pmore]`).tap();
    await p.locator(".c-ma", { hasText: "Report" }).tap({ timeout: 5000 });
    ok(await p.locator(".pick h2", { hasText: "Why are you reporting this post?" }).count() === 1, "the reasons didn't open");
    await p.locator(".pickrow", { hasText: "It's spam" }).tap();
    await p.waitForSelector(".ui-ov .ui-cancel", { timeout: 5000 });
    ok(await p.locator(".ui-ov", { hasText: "Block @friend" }).count() === 1, "the thank-you didn't offer to block");
    await p.locator(".ui-ov .ui-cancel").tap();   // Done — no block
    const after = (await api("/api/admin/reports", token)).reports.filter((r) => r.post_id === id);
    ok(after.length === 1 && after[0].reason === "Spam", "the report didn't reach the admin once: " + JSON.stringify(after.map((r) => r.reason)) + " (before: " + before + ")");   // run again (the computer frame) it's the same report, updated
    ok(await p.evaluate(() => !document.querySelector(".ui-ov") && !PICKER && !CMENU), "something was left open after the report");
  });
  await step(d, "a Showroom card says who liked it, like Instagram: your like puts your face in 'Liked by …', and a tap opens everyone", async () => {
    await p.evaluate(() => { closeMenu(); PICKER = null; POSTOPEN = null; PROFILE = null; TAB = "showroom"; render(); });
    const id = await p.evaluate(() => { const c = SRPOSTS.find((x) => x.author.username === "friend"); return c && c.id; });
    const card = p.locator(`.sr-card[data-pid="${id}"]`);
    await card.scrollIntoViewIfNeeded();
    if (!(await p.evaluate((i) => SRPOSTS.find((x) => x.id === i).likedByMe, id))) await card.locator("[data-like]").tap();
    await p.waitForTimeout(800);
    const line = card.locator(".px-likedby");
    ok(await line.count() === 1, "no 'Liked by' line on the card");
    ok(/Liked by/.test(await line.innerText()) && await line.locator(".lb-avs .av").count() >= 1, "the line doesn't say who, with a face: " + (await line.innerText()));
    await line.tap();
    await p.waitForFunction(() => PICKER && PICKER.title === "Likes" && !PICKER.loading, null, { timeout: 6000 });
    ok(await p.evaluate(() => PICKER.items.length >= 1), "the list of who liked it is empty");
    await p.evaluate(() => { closePicker(); });
  });
  await step(d, "Report a problem (the app itself): a few words and the screen it happened on reach the admin", async () => {
    await p.evaluate(() => { reportProblem(); });
    await p.waitForSelector(".ui-ov .ui-in", { timeout: 5000 });
    await p.locator(".ui-ov .ui-in").first().fill("the cart shows the wrong size " + d.name);
    await p.locator(".ui-ov .ui-ok").tap();
    await p.waitForTimeout(600);
    const r = (await api("/api/admin/reports", token)).reports.find((x) => x.kind === "app" && x.reason.includes("wrong size " + d.name));
    ok(!!r && r.detail === "showroom", "the problem didn't reach the admin with its screen: " + JSON.stringify(r));
    ok(await p.evaluate(() => !document.querySelector(".ui-ov")), "the sheet was left open");
  });
  /* "Sometimes I hit screens without a back button where the only way back is click Labs" (2026-11-04) */
  await step(d, "a listing that won't load still has Back (and Try again) — never bare placeholders with no way out", async () => {
    await p.evaluate(() => { closeMenu(); PICKER = null; POSTOPEN = null; PROFILE = null; pxOpenListing(987654321); });
    await p.waitForSelector("[data-mretry]", { timeout: 8000 });
    ok(await p.locator(".content .sh-back").count() === 1, "no Back on the listing that didn't load");
    await p.locator(".content .sh-back").tap();
    await p.waitForFunction(() => MKTVIEW === "browse", null, { timeout: 5000 }).catch(() => {});
    ok(await p.evaluate(() => TAB === "market" && MKTVIEW === "browse"), "Back didn't leave the broken listing");
    await p.evaluate(() => { TAB = "showroom"; render(); });
  });
  await step(d, "UI signals: screens, the path between them and a back are counted; nothing typed leaves the phone", async () => {
    await p.evaluate(() => { TAB = "showroom"; render(); TAB = "labs"; render(); TAB = "market"; render(); });
    await p.waitForTimeout(100);
    await p.evaluate(() => { TAB = "labs"; render(); });
    // (the queue flushes itself every 10s, so what's still in it isn't checked — the admin read is)
    await p.evaluate(() => uiFlush());
    await p.waitForTimeout(600);
    const scr = await api("/api/admin/ui/screens?days=1", token), paths = await api("/api/admin/ui/paths?days=1", token);
    ok(scr.screens.some((x) => /^labs?/.test(x.screen) && x.views >= 2) && scr.screens.some((x) => x.screen === "market"), "the admin read doesn't show the screens: " + JSON.stringify(scr.screens.slice(0, 5)));
    ok(paths.next.some((x) => /^labs?/.test(x.from) && x.to === "market") || paths.next.length >= 30, "the move labs → market isn't counted: " + JSON.stringify(paths.next.slice(0, 5)));   // the walk above has made many moves; the list keeps the 30 most common
    ok(!JSON.stringify(scr).includes("tester") && !JSON.stringify(paths).includes("tester"), "a username leaked into the UI signals");
    /* 2026-11-09: Share closes the creator before the post goes, so every post this walk made used to count as abandoned */
    const fl = (await api("/api/admin/ui/flows?days=1", token)).flows.find((f) => f.flow === "post") || {};
    ok(fl.done >= 2, "posts shared from the creator aren't counted as finished: " + JSON.stringify(fl));
    ok(await p.evaluate(() => typeof uiLoadCheck === "undefined" && !("load" in UI)), "the load timer is still running — it measured nothing");
    ok(await p.evaluate(() => UI.q.every((e) => typeof e.kind === "string" && String(e.prev).length <= 60 && !/[A-Z]{3}/.test(e.screen))), "a signal carries more than a kind, two names and a number");
  });
  await step(d, "a phone on its side, or a tablet: the Showroom is still one post at a time — two never sit side by side fighting for the sound", async () => {
    await p.evaluate(() => { POSTOPEN = null; PROFILE = null; TAB = "showroom"; render(); });
    await p.waitForFunction(() => document.querySelectorAll("#sr-grid .sr-card").length >= 2, null, { timeout: 6000 });
    const cols = () => p.evaluate(() => { const cs = [...document.querySelectorAll("#sr-grid .sr-card")].slice(0, 6).map((c) => c.getBoundingClientRect());
      return { lefts: [...new Set(cs.map((r) => Math.round(r.left)))], w: Math.round(cs[0].width), vw: innerWidth, stacked: cs.every((r, i) => !i || r.top >= cs[i - 1].bottom - 1) }; });
    for (const [name, vp] of [["a phone on its side", { width: 844, height: 390 }], ["a tablet upright", { width: 820, height: 1180 }]]) {
      await p.setViewportSize(vp); await p.waitForTimeout(350);
      const c = await cols();
      ok(c.lefts.length === 1 && c.stacked, `${name}: posts sit side by side (${JSON.stringify(c)})`);
      ok(c.w <= 560 && c.w >= 300, `${name}: a post is ${c.w}px wide of ${c.vw}px`);
    }
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(250);
    const c = await cols();
    ok(c.lefts.length === 1 && c.w === 390, "upright, a post is the full width as before: " + JSON.stringify(c));
  });
  await step(d, "event: the Showroom banner opens the tournament, its gallery and the enter sheet", async () => {
    const mk = await fetch(B + "/api/admin/events", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token },
      body: JSON.stringify({ slug: "e2e-poster", title: "E2E Poster Tournament", brief: "A poster.", format: "bracket", published: true, opensAt: Date.now() - 1000, submitDays: 7 }) });
    ok(mk.ok, "couldn't create the event (" + mk.status + ")");
    // no extra sign-in here: logins are rate-limited, and the computer run needs one
    await p.evaluate(async () => { await loadEvents(); POSTOPEN = null; TAB = "showroom"; render(); });
    await p.waitForSelector(".ev-banner", { timeout: 4000 });
    await p.locator(".ev-banner .ev-go").tap(); await p.waitForSelector(".ev-h", { timeout: 4000 });
    ok(/0 entries so far/i.test(await p.locator(".ev").innerText()), "the gallery should say there are no entries yet");
    await p.locator("#eventer").tap(); await p.waitForSelector("#evsheet");
    ok(await p.locator("#evsend").isDisabled(), "Enter should wait for a piece and the rules box");
    /* An entry goes up at full quality: the original kept, sharp copies, srcset in the gallery. */
    const art = await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 2000; c.height = 2500; const x = c.getContext("2d");
      for (let i = 0; i < 2500; i += 5) { x.fillStyle = i % 10 ? "#111" : "#98FC68"; x.fillRect(0, i, 2000, 2); }
      return c.toDataURL("image/png").split(",")[1]; }).then((b) => Buffer.from(b, "base64"));
    await p.locator("#evfile").setInputFiles({ name: "entry.png", mimeType: "image/png", buffer: art });
    await p.waitForSelector(".ev-drop img");
    await p.locator("#evagree").check();
    await p.locator("#evsend").tap();
    await p.waitForFunction(() => !EVENTER && EV && EV.me && EV.me.entry, null, { timeout: 30000 });
    const en = await p.evaluate(() => EV.me.entry);
    ok(en.w === 2000 && en.h === 2500 && en.tw === 1440 && en.sm && en.sw === 480, "entry copies: " + JSON.stringify(en));
    ok(Buffer.from(await (await fetch(B + en.imageUrl)).arrayBuffer()).equals(art), "the entry's original wasn't kept byte for byte");
    await p.waitForSelector(`.ev img[srcset*="1440w"]`, { timeout: 5000 });
    await fetch(B + "/api/events/e2e-poster/entry", { method: "DELETE", headers: { authorization: "Bearer " + token } });   // withdraw: the next steps enter elsewhere
    await p.evaluate(() => { EVENTER = null; TAB = "showroom"; render(); });
  });
  await step(d, "labs are places: one list of genres with #tags, a genre's #tag opens its Work narrowed, Talk sends, a #tag in chat opens its page, back comes home", async () => {
    await p.evaluate(() => { POSTOPEN = null; OPENCOMMENTS = null; render(); });
    // Labs keeps the lab you were in (Music, from earlier); Labs again goes to the index
    await p.locator('.nav [data-tab="labs"]').tap(); await p.waitForTimeout(300);
    ok(await p.evaluate(() => LAB && LAB.id === "culture"), "coming back to Labs should keep the lab you were in");
    await p.locator('.nav [data-tab="labs"]').tap(); await p.waitForSelector("#lxlist .lx-tag");
    ok(await p.locator("#lxlist .lx").count() === 7 && await p.locator(".lx-rings").count() === 0, "one list of the 7 genres, not two menus");
    // 2026-10-11: Music wears the cover of the song played most this week (Night Drive, played in the Music step)
    await p.waitForFunction(() => { const i = document.querySelector('#lxlist .lx[data-lab="culture"] .lx-media img'); return i && /e2e-p1\.png$/.test(i.getAttribute("src")); }, null, { timeout: 6000 })
      .catch(async () => { throw new Error("the Music card isn't the most-played cover: " + await p.evaluate(() => document.querySelector('#lxlist .lx[data-lab="culture"] .lx-media')?.innerHTML.slice(0, 120))); });
    await p.locator('#lxlist .lx-tag[data-labtag="pharmacy"][data-t="graphicdesign"]').tap();
    await p.waitForFunction(() => LAB && LAB.id === "pharmacy" && LABVIEW === "work" && LABTAG === "graphicdesign" && (PLACE.pharmacy || {})["work:graphicdesign"], null, { timeout: 5000 });
    ok(await p.locator(".pl-tabs [data-pltab]").count() === 2, "just Work and Talk");
    ok(await p.locator("#plbody .pl-tile").count() >= 1, "an old #graphic-design post should carry #graphicdesign");
    await p.locator('[data-pltab="talk"]').tap(); await p.waitForSelector("#draft");
    await p.locator("#draft").fill("testing places #e2etag"); await p.locator("#sendb").tap();
    const tag = p.locator('#feed .htag[data-tag="e2etag"]').first();
    await tag.waitFor({ timeout: 6000 }); await tag.tap();
    await p.waitForFunction(() => TAGVIEW && TAGVIEW.tag === "e2etag" && TAGVIEW.d && TAGVIEW.d.count === 1, null, { timeout: 5000 });
    await p.evaluate(() => history.back());
    await p.waitForFunction(() => !TAGVIEW && LAB && LAB.id === "pharmacy" && LABVIEW === "talk", null, { timeout: 4000 });
    // 2026-10-27: a pasted welcome came out as one run-on line — the box was one line and the row ignored breaks
    await p.locator("#draft").fill("Welcome e2elines\n\n• one\n• two"); await p.locator("#sendb").tap();
    await p.waitForFunction(() => [...document.querySelectorAll("#feed .msg-b")].some(b => b.textContent.includes("e2elines")), null, { timeout: 6000 });
    const lines = await p.evaluate(() => { const b = [...document.querySelectorAll("#feed .msg-b")].find(x => x.textContent.includes("e2elines"));
      return { text: b.textContent, ws: getComputedStyle(b).whiteSpace, h: b.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(b).lineHeight) }; });
    ok(lines.text.includes("\n\n• one\n• two"), "line breaks in a lab message should survive sending: " + JSON.stringify(lines.text));
    ok(lines.ws === "pre-wrap" && lines.h > lines.lh * 3, `a lab message should show its line breaks (white-space ${lines.ws}, ${Math.round(lines.h)}px tall)`);
    await p.locator("#labback").tap(); await p.waitForSelector(".lx-list");
    await p.evaluate(() => { TAB = "showroom"; render(); });
  });
  /* "Does the Labs reflect the design language" (2026-11-05): the Labs moved in as one block, Older said
     "Loading…", and a lab that failed to load was a dead end */
  await step(d, "the Labs follow the design language: lab cards and a lab's parts rise in turn, Older shimmers, a failure has Try again", async () => {
    if (await p.evaluate(() => mvReduced())) return;
    await p.evaluate(() => { TAB = "showroom"; LAB = null; TAGVIEW = null; render(); });
    await p.locator('.nav [data-tab="labs"]').tap(); await p.waitForSelector("#lxlist .lx");
    const cards = await p.evaluate(() => [...document.querySelectorAll("#lxlist .lx")].slice(0, 3).map((e) => [getComputedStyle(e).animationName, getComputedStyle(e).animationDelay]));
    ok(cards.every(([n]) => n === "mvRise") && new Set(cards.map(([, dl]) => dl)).size > 1, "the lab cards don't rise one after another: " + JSON.stringify(cards));
    await p.locator('#lxlist .lx[data-lab="pharmacy"]').first().tap(); await p.waitForSelector(".room .pl-tabs");
    const parts = await p.evaluate(() => [...document.querySelectorAll(".content .room>*")].slice(0, 3).map((e) => getComputedStyle(e).animationName));
    ok(parts.every((n) => n === "mvRise"), "a lab's head, tabs and body don't come in: " + JSON.stringify(parts));
    // a failure offers the way forward, and it works
    const ok2 = await p.evaluate(async () => { const P = PLACE.pharmacy || (PLACE.pharmacy = {}), k = placeKey(), keep = P[k]; P[k] = { error: "e2e: couldn't reach LABS" }; paintPlace();
      const b = document.querySelector("#plbody [data-plretry]"); if (!b) { P[k] = keep; paintPlace(); return "no Try again"; }
      b.click(); for (let i = 0; i < 40 && !(PLACE.pharmacy[k] && !PLACE.pharmacy[k].error); i++) await new Promise((r) => setTimeout(r, 100));
      return PLACE.pharmacy[k] && !PLACE.pharmacy[k].error ? "" : "Try again didn't load the work"; });
    ok(!ok2, ok2);
    ok(!(await p.evaluate(() => document.getElementById("app").innerText.includes("Loading…"))), "a lab says \"Loading…\"");
    await p.locator("#labback").tap(); await p.waitForSelector(".lx-list");
    await p.evaluate(() => { TAB = "showroom"; render(); });
  });
  /* "Every lab to have a share button with captions that describe what to do inside each lab" (2026-10-15) */
  await step(d, "every lab says what to do there and has a Share that sends that line and a link to the lab", async () => {
    await p.evaluate(() => openLab("pharmacy")); await p.waitForSelector("#labshare");
    ok(/^Share your art/.test(await p.locator(".pl-for").innerText()), "Visual doesn't say what to do there");
    await p.evaluate(() => { window.__shared = null; navigator.share = async (x) => { window.__shared = x; }; });
    await p.locator("#labshare").tap();
    await p.waitForFunction(() => window.__shared, null, { timeout: 3000 });
    const sh = await p.evaluate(() => window.__shared);
    ok(/\/l\/visual$/.test(sh.url) && /^\/\/ Visual on LABS\nShare your art/.test(sh.text), "the share isn't the caption and the lab's link: " + JSON.stringify(sh));
    await p.evaluate(() => openLab("culture")); await p.waitForSelector("#labshare");
    await p.locator("#labshare").tap(); await p.waitForFunction(() => window.__shared && /\/l\/music$/.test(window.__shared.url), null, { timeout: 3000 });
    ok(/Upload songs and beats/.test(await p.evaluate(() => window.__shared.text)), "Music's share doesn't say upload songs and beats");
    await p.evaluate(() => { LAB = null; ROOMOPEN = false; TAB = "showroom"; render(); });
    await settledGoto(p, B + "/?l=fashion"); await throughDoor(p);
    await p.waitForFunction(() => typeof LAB !== "undefined" && LAB && LAB.id === "fashion", null, { timeout: 8000 });
    ok(await p.evaluate(() => location.search === ""), "the ?l= stayed in the address bar");
    await p.evaluate(() => { LAB = null; ROOMOPEN = false; TAB = "showroom"; render(); });
  });
  /* 2026-10-20 "the app feels like patchwork": one screen head for every screen — back · title · actions, one Share pill, underline tabs */
  await step(d, "one kit: Labs, a lab, Market, a listing, bag, orders and saved share one head, one Share, one set of tabs; the top bar is search · messages · bell", async () => {
    const head = async (what) => {
      const h = await p.evaluate(() => ({ sh: document.querySelectorAll(".content .sh").length, h: document.querySelectorAll(".content .sh .sh-h").length,
        old: document.querySelectorAll(".lr-head, .dnav, .backb2, .lx-head, .shop-top, .page-head").length, share: document.querySelectorAll(".content .sh-share").length,
        theme: document.querySelectorAll(".top [data-theme-set]").length, emoji: /🧪/.test(document.querySelector(".top").innerText) }));
      ok(h.sh === 1 && h.h === 1 && h.old === 0 && h.theme === 0 && !h.emoji, what + " doesn't wear the one head: " + JSON.stringify(h));
      return h;
    };
    await p.evaluate(() => { LAB = null; TAB = "labs"; render(); }); await p.waitForSelector(".lx-list"); await head("Labs");
    await p.evaluate(() => openLab("pharmacy")); await p.waitForSelector("#labshare");
    ok((await head("a lab")).share === 1 && await p.locator(".content .ktabs .ktab, .content .pl-tabs .pl-tab").count() >= 2, "a lab has no Share pill or tabs");
    await p.evaluate(() => { LAB = null; ROOMOPEN = false; TAB = "market"; MKTVIEW = "browse"; render(); }); await p.waitForSelector("#mktscroll");
    ok((await head("Market")).share === 1 && await p.locator(".content .sh-acts .shop-sell").count() === 1, "Market's head lacks Share · bag · Sell");
    await p.locator("#mktscroll [data-mopen]").first().tap(); await p.waitForSelector(".lpage");
    ok((await head("a listing")).share === 1 && await p.locator(".content .sh-back").count() === 1, "a listing has no back and Share in its head");
    await p.evaluate(() => { MKTVIEW = "bag"; render(); }); await head("the bag");
    await p.evaluate(async () => { MKTVIEW = "orders"; ORDERS = await api.orders(); ORDTAB = "buying"; render(); });
    ok(await p.locator(".content .ord-t [data-ot]").count() === 2, "Orders lacks Purchases · Sales"); await head("orders");
    await p.evaluate(() => { MKTVIEW = "saved"; render(); }); await head("saved");
    await p.evaluate(() => { MKTVIEW = "browse"; TAB = "showroom"; render(); });
  });
  /* "I want to simplify. Let's just remove moodboards for now" (2026-10-11) */
  await step(d, "Visual's archive is a browse now: an Archive chip, no search box, no moodboards; sorts and opening a picture still work", async () => {
    await p.evaluate(() => openLab("pharmacy")); await p.waitForSelector("#plarchive");
    ok((await p.locator("#plarchive").innerText()).trim() === "Archive", "the chip doesn't just say Archive");
    await p.locator("#plarchive").tap(); await p.waitForSelector("#archscroll");
    ok(await p.locator("#archq, #myboards, #pastein, #pastego, [data-asave], [data-asrc]").count() === 0, "a search box or moodboard controls are still on the archive");
    await p.waitForSelector(".archgrid .archcard", { timeout: 6000 });
    await p.locator(".archgrid .archcard").first().tap(); await p.waitForSelector("#lb");
    await p.locator("#lb").tap(); await p.waitForTimeout(200);
    await p.locator("[data-asort=saved]").tap(); await p.waitForSelector(".archgrid .archcard", { timeout: 5000 });
    ok(await p.locator("[data-asort=saved].on").count() === 1, "the sort chip didn't take");
    await p.locator("#plwork").tap(); await p.waitForSelector(".pl-grid");
    await p.evaluate(() => { LAB = null; ROOMOPEN = false; TAB = "showroom"; render(); });
  });
  // 2026-10-09: the labs that match what you make come first
  await step(d, "your labs first: a stylist who shoots sees Fashion, then Visual, under For you", async () => {
    const was = await p.evaluate(() => ME.roles);
    await p.evaluate(() => { ME.roles = ["Stylist", "Photographer"]; LAB = null; TAB = "labs"; render(); });
    await p.waitForSelector("#lxlist .lx");
    const ids = await p.evaluate(() => [...document.querySelectorAll("#lxlist .lx")].map((x) => x.dataset.lab));
    ok(ids.slice(0, 2).join() === "fashion,pharmacy" && ids.length === 7, "order was " + ids.join());
    ok(await p.locator("#lxlist .lx-sec", { hasText: "For you" }).count() === 1 && await p.locator("#lxlist .lx-sec", { hasText: "More labs" }).count() === 1, "no For you / More labs");
    await p.evaluate((r) => { ME.roles = r; TAB = "showroom"; render(); }, was);
  });
  await step(d, "poll: an Instagram vote link lands on the piece, Vote counts once and moves the scoreboard, Share makes the Story card", async () => {
    const mk = await api("/api/admin/events", token, { slug: "e2e-art", title: "E2E Art Tournament", format: "poll", picks: 1, finalists: 2, judgeWeight: 0, minAccountDays: 0, published: true, opensAt: Date.now() - 1000, submitDays: 1, voteDays: 3 });
    ok(mk.event && mk.event.format === "poll", "couldn't create the poll: " + JSON.stringify(mk).slice(0, 200));
    const fe = await api("/api/events/e2e-art/enter", "e2e-friend-session", { imageUrl: "/uploads/e2e-p3.png", thumbUrl: "/uploads/e2e-p3.png", w: 800, h: 1000, agree: true });
    await api("/api/events/e2e-art/enter", token, { imageUrl: "/uploads/e2e-p4.png", thumbUrl: "/uploads/e2e-p4.png", agree: true });
    const fid = fe.me && fe.me.entry && fe.me.entry.id;
    ok(fid, "friend couldn't enter: " + JSON.stringify(fe).slice(0, 200));
    await api(`/api/admin/events/${mk.event.id}/advance`, token, {});
    // what someone tapping a link sticker on Instagram sees
    await settledGoto(p, B + "/e/e2e-art/" + fid);
    await p.locator("a.btn.block").tap();
    await throughDoor(p);   // the door, as on any fresh load
    await p.waitForSelector(".ev-focus [data-evpick]", { timeout: 6000 });
    ok(await p.evaluate(() => EVFOCUS && location.search === ""), "the vote link didn't open that piece");
    const y0 = await p.evaluate(() => document.querySelector("#evscroll").scrollTop);
    /* 2026-11-15, to the brief of 2026-11-04 ("No held votes"): a brand-new account waits before its first vote. The
       vote used to be held and sent later, and its message sat behind a comment — the button only dimmed, and new
       members tapped it 125 times in a month. Now the button reads "Vote soon" round a ring, a tap says so and sends
       nothing, the note offers the pieces to look at, and when the wait is over the member votes by hand. */
    let posts = 0, waiting = true;
    await p.route("**/api/events/e2e-art/vote", (r) => { posts++; return r.continue(); });
    await p.route("**/api/events/e2e-art", async (r) => { const res = await r.fetch(), j = await res.json();
      if (waiting) { j.me.voteBlock = "Finish setting up your account to vote."; j.me.wait = 0.4; }
      return r.fulfill({ response: res, json: j }); });
    await p.evaluate(async () => { EV_WAIT_MS = 500; await loadEvent(); });
    await p.waitForSelector(".ev-focus .ev-vote.soon", { timeout: 4000 });
    ok(/Vote soon/.test(await p.locator(".ev-focus .ev-vote.soon").innerText()) && await p.locator(".ev-focus .ev-vote.soon .ev-ring .fg").getAttribute("stroke-dasharray") === "20.1 50.27",
      "a waiting account's button should read Vote soon round a ring filled as far as the wait has run");
    ok(/You can vote soon/.test(await p.locator(".ev-note").first().innerText()) && await p.locator("#evseeall").isVisible() && !/\d+\s*min/i.test(await p.locator(".ev-note").first().innerText()),
      "the note should say the vote is coming and offer the pieces to look at — with no minutes");
    await p.locator(".ev-focus [data-evpick]").tap();
    await p.waitForFunction(() => /You can vote soon/.test((document.querySelector("#toastl") || {}).textContent || ""), null, { timeout: 2000 });
    waiting = false;   // the wait ends
    await p.waitForSelector(".ev-focus .ev-vote:not(.soon)", { timeout: 6000 });
    ok(posts === 0 && await p.evaluate(() => EV.me.myVotes.length === 0), `nothing may be held: ${posts} vote calls went out during the wait`);
    ok(/Vote/.test(await p.locator(".ev-focus .ev-vote").innerText()) && await p.locator("#evscroll .ev-ring").count() === 0, "when the wait is over the button should turn into Vote by itself");
    await p.evaluate(() => { EV_WAIT_MS = 20000; try { localStorage.removeItem("tnl-voted"); } catch (e) {} });
    await p.unroute("**/api/events/e2e-art");
    await p.waitForTimeout(2300);   // "You can vote now" clears: the vote's own answer is read next
    await p.locator(".ev-focus [data-evpick]").tap();
    await p.waitForFunction((id) => EV.me.myVotes.includes(id) && EV.board.rows.find((r) => r.entryId === id).votes === 1, fid, { timeout: 6000 });
    ok(/Vote submitted/.test(await p.evaluate(() => (document.querySelector("#toastl") || {}).textContent || "")), "the first vote should say it counted");
    // clicks, not taps: 3 real taps in a second is a rage tap the glitch check would (rightly) count
    await p.evaluate((id) => { for (let k = 0; k < 3; k++) document.querySelector(`.ev-row:not(.on) [data-evpick]`)?.click(); }, fid);
    await p.waitForTimeout(300);
    ok(posts === 1, `${posts} vote calls: one vote is one call, and a used-up day answers on the phone`);
    await p.unroute("**/api/events/e2e-art/vote");
    await p.waitForTimeout(300);
    ok(await p.locator(".ev-focus .ev-vote.on").count() === 1 && await p.locator(`.ev-row .ev-vote.on`).count() === 1, "the button and the board row should both say Voted");
    /* 2026-11-14 — Sending (design language v2.2). A vote on its way only dimmed the button; now the pill says
       "Sending", a second tap sends nothing, and a no puts back what it said. */
    const sending = await p.evaluate(async () => {
      const real = evApi.vote; let calls = 0;
      evApi.vote = () => { calls++; return new Promise((_, no) => setTimeout(() => no(new Error("Try again")), 400)); };
      const b = document.querySelector(".ev-focus .ev-vote"), was = b.textContent.trim(), w0 = b.getBoundingClientRect().width;
      b.click(); b.click();
      const mid = b.textContent.trim(), busy = b.classList.contains("busy"), w1 = b.getBoundingClientRect().width;
      await new Promise((r) => setTimeout(r, 700));
      evApi.vote = real;
      return { was, mid, busy, calls, same: Math.abs(w0 - w1) < 0.5, after: b.textContent.trim(), still: b.classList.contains("busy") };
    });
    ok(sending.mid === "Sending" && sending.busy && sending.calls === 1 && sending.same && sending.after === sending.was && !sending.still,
      `a vote on its way should say Sending, hold its width, send once, and go back on a no (${JSON.stringify(sending)})`);
    await p.waitForTimeout(2300);   // the "Try again" toast clears before the next step reads one
    // 2026-10-28: on a small phone (360px) Share and Vote ran off the right edge
    await p.setViewportSize({ width: 360, height: 780 }); await p.waitForTimeout(250);
    const fr = await p.evaluate(() => Math.max(...[...document.querySelectorAll(".ev-focus .ev-fbar button")].map((b) => b.getBoundingClientRect().right)));
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(200);
    ok(fr <= 360, `on a 360px phone the tournament's buttons reach ${Math.round(fr)}px`);
    ok(await p.evaluate(() => document.querySelector("#evscroll").scrollTop) === y0, "voting jumped the screen");
    ok(await p.locator(".ev-row .ev-mine-s").count() === 1, "your own piece should say Yours, not Vote");
    const srv = await api("/api/events/e2e-art", token);
    ok(srv.board.rows.find((r) => r.entryId === fid).votes === 1, "the server doesn't have the vote");
    await p.locator("#evshare").tap(); await p.waitForSelector("#evshsheet");
    await p.waitForFunction(() => { const i = document.querySelector("#evshpic"); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 });
    await p.locator("#evshx").tap();
    ok(await p.locator("#evshsheet").count() === 0, "the share sheet didn't close");
    /* 2026-10-26: "there's no share feature for the individual entries — everybody can send them to their friends" */
    ok(await p.locator(".ev-focus .ev-fbar [data-evshr]").isVisible() && !(await p.locator(".ev-focus .ev-shr").isVisible()) && await p.locator(".ev-row [data-evshr]").count() === 2, "not every piece has a Share button (the opened piece and each scoreboard row)");
    await p.evaluate(() => { window.__sent = null; navigator.share = async (d) => { window.__sent = d; }; });
    const y1 = await p.evaluate(() => document.querySelector("#evscroll").scrollTop);
    await p.locator(`.ev-row [data-evshr="${fid}"]`).tap(); await p.waitForSelector("#evshsheet");
    ok(/Share @friend's entry/.test(await p.locator("#evshsheet").innerText()), "someone else's piece should open its own share sheet");
    await p.waitForFunction((id) => { const i = document.querySelector("#evshpic"); return i && i.complete && i.naturalWidth > 0 && i.src.includes("/" + id + "/story"); }, fid, { timeout: 15000 });
    await p.locator("#evshsend").tap();
    await p.waitForFunction(() => window.__sent, null, { timeout: 3000 });
    ok(await p.evaluate((id) => window.__sent.url.endsWith("/e/e2e-art/" + id) && /Vote for @friend's entry/.test(window.__sent.text), fid), "Send to friends didn't send that piece's vote link");
    /* "I want to share everybody's work on my Story": the picture goes to the share sheet, and the vote link is copied for the Link sticker */
    await p.evaluate(() => { window.__files = null; window.__clip = ""; navigator.canShare = () => true; navigator.share = async (d) => { window.__files = d.files; };
      navigator.clipboard.writeText = async (x) => { window.__clip = x; }; });
    await p.locator("#evshgo").tap();
    await p.waitForFunction(() => window.__files, null, { timeout: 8000 });
    ok(await p.evaluate((id) => window.__files.length === 1 && window.__files[0].size > 1000 && window.__clip.endsWith("/e/e2e-art/" + id), fid), "Share image to your Story didn't hand over that piece's picture and copy its link");
    await p.locator("#evshx").tap();
    ok(await p.evaluate(() => document.querySelector("#evscroll").scrollTop) === y1, "sharing jumped the screen");
    /* 2026-11-15: a scoreboard row's words opened nothing (140 dead taps in a month) — the row opens the piece, and back returns */
    await p.locator(`.ev-row:has([data-evshr="${fid}"]) .ev-rwho .dim`).tap();
    await p.waitForFunction(() => POSTOPEN && TAB === "event", null, { timeout: 5000 });
    await p.evaluate(() => history.back());
    await p.waitForFunction(() => !POSTOPEN && TAB === "event" && document.querySelector(".ev-row"), null, { timeout: 4000 }); await p.waitForTimeout(250);
    /* …and a refusal that's the member's to fix says so at the tap, with the fix: an unconfirmed email */
    await p.evaluate(() => { ME.emailVerified = false; EV.event.requireVerified = true; EV.me.myVotes = []; render(); });
    await p.locator(`.ev-row [data-evpick="${fid}"]`).tap();
    await p.waitForSelector(".ui-ov", { timeout: 3000 });
    ok(/Confirm your email to vote/.test(await p.locator(".ui-ov").innerText()) && /Send it again/.test(await p.locator(".ui-ok").innerText()), "tapping Vote with an unconfirmed email didn't say so with a way to send the link again");
    await p.getByRole("button", { name: "OK", exact: true }).first().tap();
    await p.waitForFunction(() => !document.querySelector(".ui-ov"), null, { timeout: 3000 });
    await p.evaluate(() => { ME.emailVerified = true; localStorage.removeItem("tnl-evret"); render(); });
    /* 2026-10-29: "remind people they need to upload a profile pic in order to vote when they try to vote" */
    const pic = await p.evaluate(() => { const a = ME.avatarUrl; ME.avatarUrl = ""; EV.me.myVotes = []; render(); return a; });
    await p.locator(`.ev-row [data-evpick="${fid}"]`).tap();
    await p.waitForSelector(".ui-ov", { timeout: 3000 });
    ok(/Add a profile photo to vote/.test(await p.locator(".ui-ov").innerText()) && /Add a photo/.test(await p.locator(".ui-ok").innerText()), "tapping Vote with no photo didn't remind them to add one");
    await p.locator(".ui-ok").tap();
    await p.waitForFunction(() => typeof EDITING !== "undefined" && EDITING, null, { timeout: 6000 });
    ok(await p.evaluate(() => { try { return JSON.parse(localStorage.getItem("tnl-evret")).slug === "e2e-art"; } catch (e) { return false; } }), "Add a photo didn't remember the piece to come back to");
    await p.getByRole("button", { name: "Cancel", exact: true }).first().tap();   // out of Edit profile the way a person would
    await p.waitForFunction(() => !EDITING, null, { timeout: 4000 });
    await p.evaluate((a) => { ME.avatarUrl = a; localStorage.removeItem("tnl-evret"); }, pic);
    await p.evaluate(() => { EVFOCUS = null; PROFILE = null; TAB = "showroom"; render(); });
  });
  /* "Make sure the tournament is easily navigable because I had problems going
     back" (2026-10-12): the home-screen app and Instagram's browser have no back
     button, so the tournament carries its own ‹ — kept at the top as you scroll. */
  await step(d, "event: ‹ at the top goes back — from the banner, scrolled down, from a link; an artist opened from it comes back to it", async () => {
    await p.locator(".ev-banner .ev-go").tap(); await p.waitForSelector(".ev-h", { timeout: 4000 });
    ok(await p.locator("#evback").isVisible(), "no ‹ on the tournament");
    await p.locator("#evback").tap();
    await p.waitForFunction(() => TAB === "showroom" && document.querySelector(".ev-banner"), null, { timeout: 4000 });
    await p.locator(".ev-banner .ev-go").tap(); await p.waitForSelector(".ev-h", { timeout: 4000 });
    await p.evaluate(() => { const s = document.querySelector("#evscroll"); s.scrollTop = s.scrollHeight; });
    await p.waitForTimeout(200);
    const bb = await p.locator("#evback").boundingBox();
    ok(bb && bb.y >= 0 && bb.y < 200 && Math.round(bb.height) >= 44, "scrolled down, the ‹ left the screen (or is too small to tap): " + JSON.stringify(bb));
    await p.evaluate(() => openProfile(ME.username)); await p.waitForFunction(() => PROFILE && PROFILE.user, null, { timeout: 4000 });
    await p.evaluate(() => history.back());
    await p.waitForFunction(() => TAB === "event" && !PROFILE, null, { timeout: 4000 });
    await p.locator("#evback").tap();
    await p.waitForFunction(() => TAB === "showroom", null, { timeout: 4000 });
    // 2026-10-27: a vote link on slow phone data waited for six round trips before asking for the tournament —
    // it now goes out at the start, alongside the rest
    const asked = []; const note = (r) => { const u = new URL(r.url()); if (u.pathname.startsWith("/api/")) asked.push(u.pathname); };
    p.on("request", note);
    await settledGoto(p, B + "/?e=e2e-poster");
    await throughDoor(p);
    await p.waitForSelector(".ev-h", { timeout: 6000 });
    p.off("request", note);
    const at = asked.indexOf("/api/events/e2e-poster"), me = asked.indexOf("/api/me");
    ok(at >= 0 && (me < 0 || at < me), "the tournament was asked for after the rest of the start-up: " + asked.slice(0, 8).join(" "));
    await p.locator("#evback").tap();
    await p.waitForFunction(() => TAB === "showroom" && location.pathname === "/", null, { timeout: 4000 });
  });
  /* 2026-10-20 one kit, part 5: the tournament, order done and the pop-up sheets */
  await step(d, "one kit: the tournament's top is ‹ · Tournament (kept at the top), Enter is a sheet with title · ×, and an order's page opens ‹ · Your order", async () => {
    await p.evaluate(() => { PROFILE = null; POSTOPEN = null; TAB = "showroom"; render(); }); await p.waitForSelector(".ev-banner .ev-go");
    await p.locator(".ev-banner .ev-go").tap(); await p.waitForSelector(".ev-h", { timeout: 6000 });
    ok(await p.locator(".ev > .sh .sh-back#evback").count() === 1 && (await p.locator(".ev > .sh .sh-h").innerText()) === "Tournament" && await p.locator(".ev-top").count() === 0, "the tournament doesn't wear the kit head");
    await p.evaluate(() => { EVENTER = { prep: null, caption: "", agree: false }; render(); }); await p.waitForSelector("#evx");
    ok(await p.locator(".ev-enter .sheeth h2").count() === 1 && await p.locator(".ev-enter .sheeth .x#evx").count() === 1, "Enter isn't a kit sheet");
    await p.locator("#evx").tap(); await p.waitForTimeout(200);
    await p.evaluate(async () => { EVENTER = null; TAB = "market"; ORDERS = await api.orders(); DONEID = ORDERS.buying[0] && ORDERS.buying[0].id; DONESTATE = "paid"; MKTVIEW = "confirmed"; render(); });
    await p.waitForSelector(".od");
    ok(await p.locator(".od > .sh .sh-back[data-mv=browse]").count() === 1 && (await p.locator(".od > .sh .sh-h").innerText()) === "Your order", "order done has no ‹ · Your order head");
    await p.evaluate(() => { MKTVIEW = "browse"; TAB = "showroom"; render(); });
  });
  /* "Make it so the art event gets posted in visuals so you don't need a specific
     hashtag" (2026-10-12): the tournament page leads to its lab, where a
     Tournament chip holds every entry and each one is marked. */
  await step(d, "event: \"Every entry is in // Visual\" opens Visual on its Tournament chip, entries marked; back returns to the tournament", async () => {
    await p.evaluate(() => openEvent("e2e-art")); await p.waitForSelector(".ev-h", { timeout: 5000 });
    await p.locator("[data-evlab]").tap();
    await p.waitForFunction(() => LAB && LAB.id === "pharmacy" && LABTAG === "event:e2e-art" && (PLACE.pharmacy || {})["work:event:e2e-art"], null, { timeout: 5000 });
    ok(await p.locator(".pl-chip.ev.on").count() === 1, "the Tournament chip isn't on");
    ok(await p.locator("#plbody .pl-tile").count() === 2 && await p.locator("#plbody .pl-entry").count() === 2, "the two entries, each marked, should be all that shows");
    await p.locator(".pl-tags [data-pltag='']").tap();
    await p.waitForFunction(() => LABTAG === null && (PLACE.pharmacy || {})["work:"], null, { timeout: 5000 });
    ok(await p.locator("#plbody .pl-entry").count() >= 2, "the entries should be in All too, marked");
    await p.evaluate(() => history.back());
    await p.waitForFunction(() => TAB === "event" && EVSLUG === "e2e-art", null, { timeout: 4000 });
    await p.evaluate(() => { LAB = null; ROOMOPEN = false; TAB = "showroom"; render(); });
  });
  /* "There's no link for me to send out to people to join the tournament"
     (2026-10-12): Invite people on the tournament page, and /tournament. */
  await step(d, "event: Invite people copies labs…/tournament; that link opens the tournament page, and its button lands in the app on the tournament", async () => {
    await p.evaluate(() => openEvent("e2e-art")); await p.waitForSelector("#evinvite", { timeout: 5000 });
    ok(/\/tournament$/.test(await p.locator(".ev-inv-t span").innerText()), "the link shown isn't /tournament");
    await p.evaluate(() => { window.__copied = null; Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
      navigator.clipboard.writeText = async (t) => { window.__copied = t; }; });
    await p.locator("#evinvite").tap();
    await p.waitForFunction(() => window.__copied, null, { timeout: 3000 });
    const link = await p.evaluate(() => window.__copied);
    ok(link === B + "/tournament", "copied " + link);
    await settledGoto(p, link);
    ok(new URL(p.url()).pathname === "/e/e2e-art", "/tournament went to " + p.url());
    await p.locator("a.btn.block").tap();
    await throughDoor(p);
    await p.waitForSelector(".ev-h", { timeout: 6000 });
    ok(await p.evaluate(() => TAB === "event" && EVSLUG === "e2e-art"), "didn't land on the tournament");
    await p.evaluate(() => { TAB = "showroom"; render(); });
  });
  /* 2026-10-19: the watch reported "screen jumps at showroom — #sr-grid moved 0.17": the tournament
     banner arrived after the first paint and pushed the grid down on every visit while the event was live */
  await step(d, "with a tournament live, a fresh load paints the banner first — the Showroom grid doesn't jump", async () => {
    await p.route("**/api/events", async (r) => { await new Promise((x) => setTimeout(x, 400)); await r.continue(); });   // a phone's network, not localhost
    await settledGoto(p, B + "/"); await throughDoor(p);
    await p.waitForSelector("#sr-grid .sr-card", { timeout: 8000 }); await p.waitForTimeout(1200);
    await p.unroute("**/api/events");
    ok(await p.locator("#ev-bannerwrap .ev-banner").count() === 1, "no tournament banner");
    const shifts = await p.evaluate(() => new Promise((res) => { const out = [];
      new PerformanceObserver((l) => { for (const e of l.getEntries()) out.push({ v: e.value, ids: (e.sources || []).map((s) => s.node && (s.node.id || String(s.node.className || ""))).filter(Boolean) }); })
        .observe({ type: "layout-shift", buffered: true });
      setTimeout(() => res(out), 300); }));
    const grid = shifts.filter((s) => s.ids.some((x) => /sr-grid/.test(x)) && s.v > 0.02);
    ok(!grid.length, "the grid moved: " + JSON.stringify(grid));
  });
  /* Quality week (2026-10-20): a budget on how fast the Showroom first paints on
     a fresh visit, so speed can't drift. Loose on CI's shared machines; the
     point is a regression of seconds, not milliseconds. */
  await step(d, "budget: once through the door, the Showroom grid paints within 2.5s", async () => {
    await settledGoto(p, B + "/"); await throughDoor(p);
    const t0 = Date.now();
    await p.waitForSelector("#sr-grid .sr-card", { timeout: 8000 });
    const ms = Date.now() - t0;
    ok(ms < 2500, "the Showroom took " + ms + "ms to paint after the door");
  });
  await step(d, "normal use records no glitches", async () => {
    const g = await glitches();
    ok(!g.recent.length, "recorded: " + g.recent.map((x) => x.kind + " @ " + x.place + " " + x.detail).join(" | "));
  });
  await step(d, "rage taps are reported, with where they happened", async () => {
    await p.evaluate(() => { document.querySelector("#cxclose,#cxback")?.click(); DMOPENPANEL = false; CHAT = null; paintLayer(); TAB = "showroom"; PROFILE = null; render(); });
    await p.waitForSelector("#sr-grid [data-like]");
    const like = p.locator("#sr-grid [data-like]").last();
    await like.scrollIntoViewIfNeeded();
    for (let i = 0; i < 4; i++) await like.tap();          // the same button, still on screen, hammered
    const g = await glitches();
    ok(g.recent.some((x) => x.kind === "rage_tap" && x.detail === "[like]" && x.username === "tester" && x.device === "phone"), "no rage tap: " + JSON.stringify(g.recent));
    ok(g.byKind.some((k) => k.kind === "rage_tap" && k.day >= 1) && g.last24h >= 1, "the admin summary doesn't count it");
  });
  await d.ctx.close();
}

/* ================= 3. A member, on a computer ================= */
console.log("\nMEMBER · COMPUTER");
{
  const d = await device("computer", { viewport: { width: 1440, height: 900 } });
  const p = d.page;
  await signedIn(d, "tester");
  /* 2026-12-23 glass, on a computer: a menu stuck to the bottom edge is a phone's sheet; the song bar was a strip across the foot */
  await step(d, "glass on a computer: the profile menu is a card in the middle of the page; the song bar floats clear of the edges", async () => {
    await p.locator('.side [data-tab="profile"]').click(); await p.waitForSelector("#profmenu"); await p.locator("#profmenu").click(); await p.waitForSelector(".c-menu, .cs"); await p.waitForTimeout(400);
    const m = await p.evaluate(() => { const r = document.querySelector(".c-menu, .cs").getBoundingClientRect(), s = document.querySelector(".side").getBoundingClientRect().right; return { off: Math.abs(r.left + r.width / 2 - (s + innerWidth) / 2), top: r.top, below: innerHeight - r.bottom }; });
    ok(m.off < 3 && m.below > 20 && m.top > 20, "the menu isn't a card in the middle: " + JSON.stringify(m));
    await p.keyboard.press("Escape"); await p.evaluate(() => { const x = document.querySelector(".c-mbg, .cs-bg"); if (x) x.click(); }); await p.waitForTimeout(300);
    const n = await p.evaluate(() => { document.body.classList.add("has-now"); if (!PLAYERBAR) paintPlayer(); const b = document.querySelector(".nowbar"), was = b.style.display; b.style.display = "block"; document.body.classList.remove("now-dock"); const r = b.getBoundingClientRect(), s = document.querySelector(".side").getBoundingClientRect().right; b.style.display = was; document.body.classList.remove("has-now"); return { left: r.left - s, right: innerWidth - r.right, below: innerHeight - r.bottom }; });
    ok(n.left >= 12 && n.right >= 12 && n.below >= 12, "the song bar touches the edge: " + JSON.stringify(n));
    await p.locator('.side [data-tab="showroom"]').click(); await p.waitForTimeout(300);
  });
  await step(d, "sidebar instead of a bottom bar", async () => {
    ok(await p.locator(".side").count() === 1 && (await p.locator(".app > .nav").count()) === 0, "wrong frame for a computer");
  });
  await step(d, "sidebar navigation: Labs, Market, Profile, Showroom", async () => {
    for (const [tab, sel] of [["labs", ".lx-list"], ["market", "#mktscroll"], ["profile", ".sheet.astab"], ["showroom", "#sr-grid"]]) {
      await p.locator(`.side [data-tab="${tab}"]`).click();
      await fast(p, 3000, () => p.waitForSelector(sel), tab);
    }
  });
  // 2026-10-27: the watch's "#sr-grid moved 0.15", 50+ times on computers — "Graphic Designer" wrapped to a second
  // line in Who's building that the placeholder didn't have, and the grid dropped 14px when the people landed
  await step(d, "Creatives is the same height before and after the people land, whatever their names and roles", async () => {
    await p.waitForFunction(() => SRBLOADED && SRB.length, null, { timeout: 6000 });
    const h = () => p.evaluate(() => Math.round(document.getElementById("sr-builders").getBoundingClientRect().height));
    const real = await h();
    await p.evaluate(() => { SRB = SRB.map((x, i) => i ? x : { ...x, display_name: "A Very Long Display Name Indeed", role: "Graphic Designer and Illustrator" });
      document.getElementById("sr-builders").innerHTML = srBuildersHTML(); });
    const long = await h();
    await p.evaluate(() => { SRBLOADED = false; document.getElementById("sr-builders").innerHTML = srBuildersHTML(); });
    const hold = await h();
    await p.evaluate(() => { SRBLOADED = true; document.getElementById("sr-builders").innerHTML = srBuildersHTML(); wireProfileLinks(document.getElementById("sr-builders")); });
    ok(hold === real && long === real, `placeholder ${hold}px, people ${real}px, long name and role ${long}px`);
  });
  // 2026-10-18: "posts with music compete with others… I want it to feel like a virtual showroom" — a gallery wall, one piece in the spotlight
  // v1.1 (same day): "take the grid off computers completely… while scrolling it glitches and swipes thru multiple"
  await step(d, "a laptop: the Showroom is a gallery (no grid) — one piece in the spotlight, ← → walk along it, only that piece's song can play, one swipe is one step", async () => {
    await p.setViewportSize({ width: 1366, height: 768 });
    await p.locator('.side [data-tab="showroom"]').click(); await p.waitForSelector("#sr-grid.sr-wall .sr-card.on"); await p.waitForTimeout(700);
    const look = () => p.evaluate(() => { const cs = [...document.querySelectorAll("#sr-grid .sr-card")], g = document.querySelector("#sr-grid").getBoundingClientRect(), mid = g.left + g.width / 2;
      const on = cs.filter((c) => c.classList.contains("on")), r = on[0] && on[0].getBoundingClientRect(), nb = cs.find((c) => !c.classList.contains("on"));
      /* the band a post's song plays in (the music observer's rootMargin), and how many pieces stand in it */
      const m = musBand().split(" ").map((v) => parseFloat(v) / 100), band = { l: -m[3] * innerWidth, r: innerWidth + m[1] * innerWidth };
      return { on: on.length, i: cs.indexOf(on[0]), off: r ? Math.abs(r.left + r.width / 2 - mid) : 99, w: r && r.width, bottom: r && r.bottom, h: innerHeight,
        nbw: nb && nb.getBoundingClientRect().width, nbo: nb && +getComputedStyle(nb).opacity, inBand: band.r <= band.l ? 0 : cs.filter((c) => { const q = c.getBoundingClientRect(); return q.right > band.l && q.left < band.r && q.width; }).length,
        pageX: document.scrollingElement.scrollWidth - innerWidth }; });
    let a = await look();
    ok(a.on === 1 && a.off < 4, "one piece isn't in the middle under the spotlight: " + JSON.stringify(a));
    ok(a.nbw < a.w * 0.9 && a.nbo < 0.6, "the neighbours aren't smaller and dimmed: " + JSON.stringify(a));
    ok(a.inBand === 1, "more than one piece stands where songs play: " + JSON.stringify(a));
    ok(a.pageX <= 1, "the wall makes the page scroll sideways");
    /* "boxes don't match the post": each frame is cut to its piece — no bars beside the picture, for every piece on the wall */
    const bars = await p.evaluate(() => [...document.querySelectorAll("#sr-grid .sr-card")].map((c) => { const m = c.querySelector(".post-media img.sr-img, .post-media video");
      const w = m && (m.naturalWidth || m.videoWidth), h = m && (m.naturalHeight || m.videoHeight); if (!w || !h) return 0;
      const r = m.getBoundingClientRect(); return Math.round(r.width - Math.min(r.width, r.height * w / h)); }).filter((x) => x > 3));
    ok(!bars.length, "a frame is wider than its piece (bars beside it): " + bars.join(", ") + "px");
    /* "audio started playing early for a video without being fully on the post": the piece beside the spotlight is a video — it waits */
    const vid = await p.evaluate(() => { const x = SRPOSTS.find((q) => q.videoUrl && /\.webm$/.test(q.videoUrl)); return x && x.videoUrl; });
    ok(vid, "no WebM video in the Showroom to test with");
    await p.evaluate((vid) => { document.querySelectorAll("#sr-grid .sr-card")[1].querySelector(".post-media").innerHTML =
      (`<div class="vwrap" id="e2eW"><video class="sr-img" src="${vid}#t=0.10" muted loop playsinline preload="none" data-auto></video></div>`); wireVideos(); }, vid);
    await p.waitForTimeout(900);
    ok(await p.evaluate(() => document.querySelector("#e2eW video").paused), "a video beside the spotlight started playing");
    await p.keyboard.press("ArrowRight"); await p.waitForTimeout(1200); a = await look();
    ok(a.i === 1 && a.off < 4, "→ didn't bring the next piece into the spotlight: " + JSON.stringify(a));
    ok(await p.evaluate(() => !document.querySelector("#e2eW video").paused), "the video didn't start once it was in the spotlight");
    await p.keyboard.press("ArrowLeft"); await p.waitForTimeout(1200);
    ok(await p.evaluate(() => document.querySelector("#e2eW video").paused), "the video kept playing after the spotlight moved on");
    await p.evaluate(() => { document.querySelector("#e2eW").remove(); srPaint(); });
    await p.keyboard.press("ArrowRight"); await p.waitForTimeout(900); a = await look();
    ok(a.bottom <= a.h + 1, "the piece in the spotlight doesn't fit on the screen: " + JSON.stringify(a));
    await p.locator("#galprev").click(); await p.waitForTimeout(900); a = await look();
    ok(a.i === 0 && a.off < 4, "‹ didn't walk back: " + JSON.stringify(a));
    ok(!(await p.locator("[data-srview]").count()), "there's still a Grid switch on a computer");
    /* a trackpad swipe: a burst of sideways wheel events, then a long coast, each 16ms apart — one step, not several */
    await p.locator("#sr-grid .sr-card.on").hover();
    for (let k = 0; k < 70; k++) { await p.mouse.wheel(k < 12 ? 60 : Math.max(2, 40 - k / 2), 0); await p.waitForTimeout(16); }
    await p.waitForTimeout(900); a = await look();
    ok(a.i === 1 && a.off < 4, "one trackpad swipe didn't move exactly one piece: " + JSON.stringify(a));
    /* the same with a mouse wheel spun down quickly */
    for (let k = 0; k < 8; k++) { await p.mouse.wheel(0, 100); await p.waitForTimeout(40); }
    await p.waitForTimeout(900); a = await look();
    ok(a.i === 2 && a.off < 4, "one quick spin of the wheel didn't move exactly one piece: " + JSON.stringify(a));
    await p.setViewportSize({ width: 1440, height: 900 });
  });
  // 2026-10-18 (first look on a laptop): "too many images on screen, can't focus on any", "login isn't centered", "make labs bigger, more square"
  await step(d, "a laptop: the tournament bar keeps its full width over the work, labs are big near-square cards, log-in sits in the middle of the screen", async () => {
    await p.setViewportSize({ width: 1366, height: 768 });
    await p.locator('.side [data-tab="showroom"]').click(); await p.waitForSelector("#sr-grid .sr-card");
    ok(await p.evaluate(() => { const b = document.querySelector("#ev-bannerwrap"); return !b.offsetHeight || b.getBoundingClientRect().width > 900; }), "the tournament bar shrank");
    await p.locator('.side [data-tab="labs"]').click(); await p.waitForSelector(".lx-list .lx");
    const lx = await p.evaluate(() => { const r = document.querySelector(".lx-list .lx").getBoundingClientRect(); return { w: r.width, h: r.height }; });
    ok(lx.w >= 260 && lx.h / lx.w > 0.8 && lx.h / lx.w < 1.4, "lab cards aren't big and near-square: " + JSON.stringify(lx));
    await p.evaluate(() => needAccount("x")); await p.waitForSelector(".gx");
    const gx = await p.evaluate(() => { const r = document.querySelector(".gx").getBoundingClientRect(); return { mid: r.left + r.width / 2, top: r.top, bottom: innerHeight - r.bottom }; });
    ok(Math.abs(gx.mid - 683) < 4 && Math.abs(gx.top - gx.bottom) < 40, "the log-in card isn't in the middle of the screen: " + JSON.stringify(gx));
    await p.evaluate(() => { GATE = null; GATEWHY = ""; render(); });
    await p.setViewportSize({ width: 1440, height: 900 });
  });
  // 2026-10-18: "build a full post composer only for computers — reorganize everything to fit the page"
  await step(d, "a laptop: the post maker is two panes on one screen — the picture left, caption and options right", async () => {
    await p.setViewportSize({ width: 1366, height: 768 });
    await p.locator('.side [data-tab="post"]').click(); await p.waitForSelector("#pcov"); await toDetails(p); await p.waitForSelector("#pcov .pc-side");
    const g = await p.evaluate(() => { const m = document.querySelector(".pc-media").getBoundingClientRect(), sd = document.querySelector(".pc-side").getBoundingClientRect(), pc = document.querySelector(".pc").getBoundingClientRect();
      return { side: sd.left - m.right, top: Math.abs(sd.top - m.top), bottom: pc.bottom, h: innerHeight, mw: m.width, scroll: document.scrollingElement.scrollHeight - innerHeight }; });
    ok(g.side >= -1 && g.side < 4 && g.top < 2 && g.mw > 500, "the picture and the options aren't side by side: " + JSON.stringify(g));
    ok(g.bottom <= g.h && g.scroll <= 1, "the post maker doesn't fit the screen: " + JSON.stringify(g));
    ok(await p.locator(".pc-side #pcbody").count() === 1 && await p.locator(".pc-side #pclab").count() === 1, "the caption and options aren't in the right-hand column");
    await toFirst(p); await p.locator("#pccancel").click(); await p.waitForFunction(() => !PCOMPOSE, null, { timeout: 3000 });
    await p.setViewportSize({ width: 1440, height: 900 });
  });
  await step(d, "an opened post sits beside the sidebar", async () => {
    await p.evaluate(() => openPost(SRPOSTS[0])); await p.waitForSelector(".po-ov");
    const left = await p.evaluate(() => document.querySelector(".po-ov").getBoundingClientRect().left);
    ok(left >= 200, "the post covers the sidebar");
    await p.evaluate(() => { POSTOPEN = null; render(); });
  });
  // 2026-10-14 "DMs not a layer on top of the app": Messages is a page beside the side menu
  await step(d, "Messages is a page beside the side menu: chats on the left, the conversation on the right", async () => {
    await p.locator("#dmBtn").click();
    await fast(p, 4000, () => p.locator("#chatlayer .cx-col").waitFor(), "the chat list column");
    const g = await p.evaluate(() => { const cx = document.querySelector("#chatlayer .cx"), r = cx.getBoundingClientRect();
      return { left: r.left, side: document.querySelector(".side").getBoundingClientRect().width, bg: getComputedStyle(cx).backgroundColor, body: getComputedStyle(document.body).backgroundColor }; });
    ok(g.left >= g.side - 1, "Messages covers the side menu");
    /* 2026-12-24: "seems repetitive" — the sidebar listed the same chats beside the list itself */
    ok(await p.locator(".side [data-schat]").count() > 0 && !(await p.locator(".side #sdchats").isVisible()), "the sidebar lists the same chats again beside Messages");
    ok(g.bg === g.body, "the app is dimmed behind Messages (a layer, not a page): " + g.bg);
    ok(await p.locator("#chatlayer .cx-pane .cx-none").isVisible(), "no 'Your messages' column before a chat is picked");
    await fast(p, 4000, () => p.locator("#chatlayer [data-chat]").first().waitFor(), "a chat in the list");
    await p.locator("#chatlayer [data-chat]").first().click();
    await fast(p, 4000, () => p.locator("#chatlayer .cx-pane #cxdraft").waitFor(), "the conversation column");
    ok(await p.locator("#chatlayer .cx-col [data-chat].sel").count() === 1, "the open chat isn't marked in the list");
    await p.locator('.side [data-tab="labs"]').click();
    await fast(p, 3000, () => p.waitForSelector(".lx-list"), "Labs from the side menu");
    ok(await p.evaluate(() => !DMOPENPANEL && !document.querySelector("#chatlayer .cx")), "Messages stayed open over Labs");
    ok(await p.locator(".side #sdchats").isVisible(), "your chats didn't come back to the sidebar after Messages");
  });
  await step(d, "the sidebar: Search is a box over the page (Ctrl K), it folds to icons and stays folded, your chats open from it", async () => {
    await p.keyboard.press("Control+k"); await p.waitForSelector("#sbg #sq"); await p.waitForTimeout(400);
    const s = await p.evaluate(() => { const r = document.querySelector("#sbg .sheetc").getBoundingClientRect(), e = document.querySelector(".side").getBoundingClientRect().right; return { off: Math.abs(r.left + r.width / 2 - (e + innerWidth) / 2), top: r.top, w: r.width }; });
    ok(s.off < 3 && s.top > 40 && s.w <= 641, "Search isn't a box in the middle: " + JSON.stringify(s));
    await p.locator("#sx").click(); await p.waitForFunction(() => !SEARCHOPEN);
    const w = () => p.evaluate(() => [document.querySelector(".side").getBoundingClientRect().width, Math.round(document.querySelector(".content").getBoundingClientRect().left)]);
    const open = await w(); await p.locator("#sidefold").click(); const shut = await w();
    ok(open[0] > 240 && shut[0] < 60 && shut[1] < 60, "it didn't fold, or the page didn't take the room: " + open + " → " + shut);
    await p.evaluate(() => render()); ok((await w())[0] < 60, "a repaint unfolded it");
    await p.locator("#sidefold").click(); ok((await w())[0] === open[0], "it didn't open again");
    await fast(p, 4000, () => p.locator("#sdchats [data-schat]").first().waitFor(), "your chats in the sidebar");
    await p.locator("#sdchats [data-schat]").first().click();
    await fast(p, 4000, () => p.locator("#chatlayer .cx-pane #cxdraft").waitFor(), "the conversation");
    ok(await p.locator("#sdchats [data-schat].on").count() === 1, "the open chat isn't marked in the sidebar");
    await p.locator('.side [data-tab="labs"]').click(); await fast(p, 3000, () => p.waitForSelector(".lx-list"), "Labs");
  });
  // 2026-11-04: the admin opens on Echo (Echo Home) — the chat beside what needs you; without a key it says so and still shows the queue
  await step(d, "admin → opens on Echo: the conversation beside Needs you; no key, so it says how to wake it; Home is one tap away", async () => {
    await settledGoto(p, B + "/admin");
    await fast(p, 10000, () => p.locator(".eh-off, .eh-hello").first().waitFor(), "Echo Home");   // the shell paints first, the data lands after
    ok((await p.locator(".top h1").first().textContent()) === "Echo", "the first page isn't Echo");
    ok(await p.locator(".eh-off code", { hasText: "ECHO_AI_KEY" }).count() === 1, "without a key, the page doesn't say how to wake Echo");
    ok(await p.locator(".eh-side .rc h3", { hasText: "Needs you" }).count() === 1 && await p.locator(".eh-side #todocv").count() === 1, "Needs you beside the chat doesn't open on its model");
    ok((await p.locator(".side .nv").first().getAttribute("data-tab")) === "echohome" && await p.locator(".side .nv[data-tab=echo] span", { hasText: "Help desk" }).count() === 1, "Echo isn't first in the side menu, or the help desk isn't named");
    // 2026-12-23 "look and function more like Claude": Needs you closes and stays closed; the sidebar folds to icons and back
    await p.locator("#needsx").click(); ok(await p.locator(".eh-side").count() === 0, "Needs you didn't close");
    await p.evaluate(() => paint()); ok(await p.locator(".eh-side").count() === 0, "Needs you came back by itself");
    await p.locator("#needsb").click(); await p.locator(".eh-side #todocv").waitFor({ timeout: 3000 });
    const wide = (await p.locator(".side").boundingBox()).width; await p.locator("#sidetog").click();
    ok((await p.locator(".side").boundingBox()).width < 60 && wide > 240 && await p.locator(".side .nv[data-tab=systems]").isVisible(), "the sidebar didn't fold to a strip of icons");
    await p.locator("#sidetog").click(); ok((await p.locator(".side").boundingBox()).width === wide, "the sidebar didn't open again");
    await p.locator("#acct").click(); ok(await p.locator(".shm button", { hasText: "Open the app" }).count() === 1, "the account menu has no Open the app");
    await p.keyboard.press("Escape"); ok(await p.locator(".shm").count() === 0, "Esc didn't close the account menu");
    await p.locator(".eh-side [data-go=home]").click();
    await fast(p, 6000, () => p.locator(".tour [data-ev-open]").waitFor(), "Home from Echo Home");
    ok(await p.evaluate(() => TAB === "home"), "The full Home didn't open Home");
  });
  await step(d, "admin → Health shows the Glitches panel with the phone's rage tap", async () => {
    // 2026-10-20 (admin v4): Health is its own section; an old #system link lands on Settings
    await settledGoto(p, B + "/admin#health");
    await fast(p, 6000, () => p.locator("h2.sec", { hasText: "Glitches" }).first().waitFor(), "the admin Health page");
    ok(await p.getByText(/× rage taps · /).count() > 0, "the rage tap isn't listed");
    ok(await p.getByText(/Glitches, 24h/).count() > 0, "no Glitches KPI");
    await p.screenshot({ path: join(SHOTS, "admin-glitches.png"), fullPage: false });
    await settledGoto(p, B + "/"); await p.waitForFunction(() => typeof ME !== "undefined" && ME, null, { timeout: 8000 });
  });
  // 2026-11-05 "Including the admin dashboard": the design language's motion and shimmer in /admin
  await step(d, "admin follows the design language: a section's parts rise in turn, loading shimmers (never \"Loading…\"), a number that changes bumps", async () => {
    await settledGoto(p, B + "/admin#health");
    await fast(p, 6000, () => p.locator("h2.sec", { hasText: "Glitches" }).first().waitFor(), "the admin Health page");
    if (await p.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    const seen = await p.evaluate(() => { D.settings = null; go("settings"); const m = document.getElementById("main");
      return { cls: m.className, text: m.innerText, ask: !!m.querySelector(".ask"), anim: [...m.children].slice(0, 2).map((e) => getComputedStyle(e).animationName) }; });
    ok(!/Loading/.test(seen.text), "a section says Loading…: " + seen.text.slice(0, 80));
    ok(/mv-in/.test(seen.cls) && seen.ask, "a section doesn't arrive with its shimmer: " + JSON.stringify(seen));
    await fast(p, 6000, () => p.waitForFunction(() => !document.querySelector("#main .ask")), "Settings landing");
    const landed = await p.evaluate(() => { const m = document.getElementById("main"); return { cls: m.className, anim: [...m.children].slice(0, 2).map((e) => getComputedStyle(e).animationName) }; });
    ok(/mv-(land|in)/.test(landed.cls) && landed.anim.every((n) => n === "amvRise"), "when the shimmer gives way the parts don't rise in: " + JSON.stringify(landed));
    const bumped = await p.evaluate(() => { const v = document.querySelector("#app .nv b, #main .kpi .v"); if (!v) return "none";
      const was = v.textContent; v.textContent = was + "1"; const b = admMvBefore(); v.textContent = was; admMvAfter(b);
      const now = document.querySelector("#app .nv b, #main .kpi .v"); return now && now.classList.contains("mv-bump") ? "" : "no bump"; });
    ok(bumped === "" || bumped === "none", "a changed number doesn't bump");
    await settledGoto(p, B + "/"); await p.waitForFunction(() => typeof ME !== "undefined" && ME, null, { timeout: 8000 });
  });
  // 2026-10-09: Today runs on the direction — the tournament, the labs and their #tags
  await step(d, "admin → Home: the work queue first, numbers with their share, a line chart, the tournament; a lab opens its posts in Content", async () => {
    await settledGoto(p, B + "/admin#today");   // the old link: lands on Home
    await fast(p, 6000, () => p.locator(".tour [data-ev-open]").waitFor(), "the admin Home page");
    ok(await p.evaluate(() => location.hash === "#home" || TAB === "home"), "an old #today link didn't land on Home");
    ok(await p.locator(".rc h3", { hasText: "Needs you" }).count() === 1, "no work queue");
    ok(await p.locator(".kpi .s").count() >= 4, "the numbers don't say their share");
    ok(await p.locator(".line svg path.nw").count() === 1 && await p.locator(".line svg path.pv").count() === 1, "no line chart with last period behind");
    ok(await p.locator(".rc h3", { hasText: "How members take part" }).count() === 1, "no taking-part panel");
    // 2026-10-20: on a computer, a grouped side menu with every section and no bottom bar (twelve since Systems and Instagram, 2026-10-26)
    // 2026-11-04: nine sections in five groups — Orders · Listings · Sellers are Market's tabs, Systems is Health's
    ok(await p.locator(".side .nv").count() === 12, "the side menu isn't the twelve grouped sections (Systems up front)");
    // 2026-10-26: Systems — what's live, what's waiting for a Push; with no keys set, each card says so plainly (2026-11-04: a tab of Health; the old #systems link lands on it)
    /* 2026-11-04: "I said I wanted this at the front of the admin dashboard" — Systems is its own section again, second in the side menu */
    ok((await p.locator(".side .nv").nth(1).getAttribute("data-tab")) === "systems", "Systems isn't up front, right after Echo");
    await p.locator(".side .nv[data-tab=systems]").click();
    await fast(p, 6000, () => p.locator(".pg-hd h1", { hasText: "Systems" }).waitFor(), "the Systems page");
    ok(await p.evaluate(() => location.hash === "#systems" && TAB === "systems"), "Systems didn't open as its own section (#systems)");
    ok((await p.locator(".empty", { hasText: "isn't connected yet" }).count()) === 4, "Systems doesn't say its keys aren't set yet (Railway, GitHub, Google, Meta)");
    ok(await p.locator("#sysfresh").count() === 1, "no Look again on Systems");
    // 2026-10-26: the week's report sits at the top of Systems with a button that emails it now
    ok(await p.locator(".sec", { hasText: "This week" }).count() === 1 && await p.locator("#wkmail").count() === 1, "Systems doesn't show the week with an Email-me-now button");
    await p.locator(".side .nv[data-tab=echohome]").click(); await p.waitForTimeout(400);
    ok(await p.locator(".side .grp").count() === 5, "the side menu isn't in five groups");
    await p.locator("#gopen").click(); await p.locator("#gq").fill("tester");
    await fast(p, 4000, () => p.locator("#gres [data-gp]").first().waitFor(), "member search results");
    await p.locator("#gres [data-gp]").first().dispatchEvent("mousedown");
    await fast(p, 4000, () => p.locator("#person .rec-hd").waitFor(), "the member's record");
    ok(await p.locator("#person [data-ptab]").count() === 4, "the record has no tabs");
    await p.keyboard.press("Escape");
    await p.screenshot({ path: join(SHOTS, "admin-home.png"), fullPage: false });
    await settledGoto(p, B + "/admin#home"); await fast(p, 6000, () => p.locator("[data-labf=pharmacy]").first().waitFor(), "Home again (the labs panel)");   // 2026-11-04: Home isn't in the menu; the lab link lives on it
    await p.locator("[data-labf=pharmacy]").first().click();
    // the lab list arrives with the posts — wait for it, not just the empty select
    await fast(p, 5000, () => p.locator("#clab option[value=pharmacy]").waitFor({ state: "attached" }), "the Labs tab");
    ok(await p.locator("#clab").inputValue() === "pharmacy", "the lab filter wasn't set");
    await settledGoto(p, B + "/"); await p.waitForFunction(() => typeof ME !== "undefined" && ME, null, { timeout: 8000 });
  });
  /* 2026-11-22: "I can't scroll all the features on the left" — on a laptop the side menu ran off the bottom of the screen */
  await step(d, "admin → on a short computer screen the side menu scrolls to its last section, the foot stays, and a tap keeps the menu's place", async () => {
    const size = p.viewportSize();
    await p.setViewportSize({ width: 1280, height: 520 });
    await settledGoto(p, B + "/admin#settings");
    await fast(p, 6000, () => p.locator("[data-systab=data]").waitFor(), "Settings");   // loaded and repainted: the menu is the one that stays
    await p.waitForTimeout(300);
    const m = await p.evaluate(() => { const n = document.querySelector(".side-nav"), f = document.querySelector(".side-ft").getBoundingClientRect(); return { scrolls: n.scrollHeight > n.clientHeight + 4, y: getComputedStyle(n).overflowY, foot: f.bottom <= innerHeight + 1 && f.height > 0 }; });
    ok(m.scrolls && m.y === "auto" && m.foot, "the side menu can't scroll, or its foot is off the screen: " + JSON.stringify(m));
    await p.evaluate(() => { const n = document.querySelector(".side-nav"); n.scrollTop = n.scrollHeight; });   // what a wheel or a finger does
    const r = await p.locator(".side .nv[data-tab=health]").boundingBox();
    ok(r && r.y >= 0 && r.y + r.height <= 520, "Health, the last section, can't be reached");
    await p.locator(".side .nv[data-tab=health]").click();
    await fast(p, 6000, () => p.locator(".pg-hd h1", { hasText: "Health" }).waitFor(), "Health from the side menu");
    ok(await p.evaluate(() => document.querySelector(".side-nav").scrollTop > 0), "the menu jumped back to the top after the tap");
    await p.setViewportSize(size);
  });
  /* 2026-11-15: "the search bar should let you find anything in the dashboard" — it found members only */
  await step(d, "admin → the search bar finds a card, a tab and a member: Ways in opens Analytics on Join, Backups opens Settings on its tab", async () => {
    await settledGoto(p, B + "/admin#home");
    const find = async (words) => { if (!(await p.locator("#gq").count())) await p.keyboard.press("Control+k"); await p.locator("#gq").waitFor({ timeout: 3000 }); await p.fill("#gq", words); };   // 2026-12-23: a box over the page
    await p.keyboard.press("Control+k"); await p.locator("#gres .li", { hasText: "Analytics" }).waitFor({ timeout: 3000 });   // empty, it lists the sections
    await find("ways in");
    await p.locator("#gres .gsec", { hasText: "Go to" }).waitFor({ timeout: 3000 });
    ok(await p.locator("#gres .li", { hasText: "Ways in" }).count() === 1, "Ways in isn't found");
    await p.keyboard.press("Enter");
    await fast(p, 6000, () => p.locator(".rc h3", { hasText: "Ways in" }).waitFor(), "Analytics → Join from the search bar");
    ok(await p.evaluate(() => TAB === "analytics" && ATAB === "join") && await p.locator("#pal").count() === 0, "the result didn't open its tab, or search stayed open");
    await find("backups");
    await p.locator("#gres .li", { hasText: "Backups & email" }).first().dispatchEvent("mousedown");
    await fast(p, 6000, () => p.locator("h2.sec", { hasText: "Backups" }).first().waitFor(), "Settings → Backups from the search bar");
    await find("tester");
    await p.locator("#gres .gsec", { hasText: "Members" }).waitFor({ timeout: 4000 });
    ok(await p.locator("#gres .li", { hasText: "@tester" }).count() >= 1, "a member isn't found any more");
    await find("zzzzqq");
    await p.locator("#gres .empty").waitFor({ timeout: 4000 });
    await p.keyboard.press("Escape");
    ok(await p.locator("#pal").count() === 0, "Esc didn't close search");
  });
  /* 2026-11-15: "meet Google level analytics" — Analytics follows the member's path, counts visits and where they came from
     (this very walk is the visits), takes any dates, and shows the screens only Echo could read */
  await step(d, "admin → Analytics follows the member's path: Arrive counts visits and where they came from (never this automated browser's), any dates narrow it, Use lists the screens, Now says who's here", async () => {
    /* this browser says it's automated, so its own walk rightly isn't a visit: two phones arrive instead, one from a tagged Story link */
    const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
    for (const [n, land, screens] of [[1, "/?utm_source=ig&utm_medium=story&utm_campaign=e2e-open", ["sign-up", "showroom", "event"]], [2, "/", ["showroom", "post"]]])
      await p.request.post(B + "/api/ui", { headers: { "User-Agent": UA, "X-Device": String(n).repeat(24), "Content-Type": "application/json" },
        data: { visit: { id: "e2e".split("").map((c) => c.charCodeAt(0).toString(16)).join("").padEnd(23, "0") + n, ref: "", land, wide: 0 }, events: screens.map((sc, i) => ({ kind: "view", screen: sc, prev: screens[i - 1] || "", ms: 1500 })) } });
    await settledGoto(p, B + "/admin#analytics");
    await fast(p, 6000, () => p.locator("[data-atab=arrive]").waitFor(), "Analytics");
    ok(await p.locator("[data-atab]").count() === 8 && (await p.locator("[data-atab]").allInnerTexts()).join(" ") === "Overview Now Arrive Join Use Make Stay Trade", "the tabs aren't the member's path");
    await p.locator("[data-atab=arrive]").click();
    await fast(p, 6000, () => p.locator(".rc h3", { hasText: "Where visits come from" }).waitFor(), "Arrive");
    const v = await p.evaluate(() => D.visits && { visits: D.visits.now.visits, visitors: D.visits.now.visitors, sources: D.visits.bySource.map((s) => s.name), screens: D.visits.now.screens });
    ok(v && v.visits === 2 && v.visitors === 2 && v.sources.includes("Direct") && v.sources.includes("Instagram") && v.screens > 1, "the two visits weren't counted, or this automated browser's were: " + JSON.stringify(v));
    /* one card, a switch (2026-12-23): each table opens in place, with its own download */
    const before = await p.evaluate(() => scrollY), saves = [];
    for (const k of ["source", "entry", "device", "country", "campaign"]) { await p.locator(`[data-anpick=traffic][data-ank=${k}]`).click();
      saves.push((await p.locator(".an-tabs [data-csv]").count() === 1) === (await p.locator(".an-tabs tbody tr").count() > 0) &&   /* nothing to list, nothing to download */ await p.locator(`[data-ank=${k}][aria-selected=true]`).count() === 1); }
    ok(saves.every(Boolean), "a table behind the switch didn't open with its download: " + saves.join(" "));
    ok(Math.abs(await p.evaluate(() => scrollY) - before) < 200, "switching a table threw the page somewhere else");
    ok(await p.locator(".rc", { hasText: "Campaigns" }).locator("tbody td", { hasText: "e2e-open" }).count() === 1, "the tag on the link isn't a campaign");
    ok(await p.locator(".kpi .k", { hasText: /^Visits$/ }).count() === 1 && await p.locator(".kpi .k", { hasText: "Left right away" }).count() === 1, "Arrive doesn't lead with Visits and Left right away");
    ok(await p.locator("[data-csv]").count() >= 2 && await p.locator("[data-af]").count() === 3, "Arrive has no downloads or filters");
    /* tap a number and the chart is that number; a pointer over the chart reads the day */
    await p.locator("[data-ank=visitors]").click();
    ok(/Visitors by day/.test(await p.locator(".an-ch h3").innerText()) && await p.locator("[data-ank=visitors][aria-pressed=true]").count() === 1, "tapping Visitors didn't put it on the chart");
    await p.locator(".an-hero .lsv").hover(); ok(await p.locator(".an-hero .tip").isVisible() && await p.locator(".an-hero .lcx").isVisible(), "the chart doesn't read under the pointer");
    ok(!/0\.5|2\.5/.test(await p.locator(".an-hero .lyx").innerText()), "the scale counts half a visitor");
    /* any dates: yesterday alone holds none of today's visits; back to 7 days and they return */
    await p.locator("[data-range-pick]").click(); await p.locator("#rfrom").waitFor();
    const yday = await p.evaluate(() => rDay(new Date(Date.now() - 86400000)));
    await p.fill("#rfrom", yday); await p.fill("#rto", yday); await p.locator("#rgo").click();
    await p.waitForFunction(() => D.visits && D.visits.days === 1, null, { timeout: 6000 });
    ok(await p.evaluate(() => D.visits.now.visits === 0 && RANGE === 1 && !!RFROM), "a single day in the past still shows today's visits");
    await p.locator("[data-range='7']").click();
    await p.waitForFunction(() => D.visits && D.visits.days === 7 && D.visits.now.visits >= 2, null, { timeout: 6000 });
    await p.locator("[data-atab=use]").click();
    await fast(p, 6000, () => p.locator(".rc h3", { hasText: /^Screens$/ }).waitFor(), "Use");
    ok(await p.locator(".rc", { has: p.locator("h3", { hasText: /^Screens$/ }) }).locator("tbody tr").count() >= 3 && await p.locator(".rc tbody td", { hasText: "The Showroom" }).count() >= 1, "Use doesn't list the screens in plain words");
    ok(await p.locator("[data-ank=flows]", { hasText: "Started but not finished" }).count() === 1 && await p.locator("[data-ank=next]", { hasText: "Where they go next" }).count() === 1, "Use is missing what people start and where they go next");
    await p.locator("[data-atab=now]").click();
    await fast(p, 6000, () => p.locator(".kpi .k", { hasText: "Here now" }).waitFor(), "Now");
    ok(await p.evaluate(() => D.now && D.now.here >= 2 && D.now.today.visits === 2 && D.now.minutes.length === 30), "Now doesn't count the two who just arrived");
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Analytics is wider than the screen");
  });
  /* admin v4 (2026-10-20): every section opens, with its frame; Orders has status tabs; Analytics its four tabs */
  await step(d, "admin → every section opens on a computer: Orders, Listings, Sellers, Analytics, Settings", async () => {
    for (const [tab, want] of [["orders", "[data-os=paid]"], ["listings", "[data-ls=active]"], ["sellers", ".kpi"], ["analytics", "[data-atab=trade]"], ["settings", "[data-systab=data]"]]) {
      await settledGoto(p, B + "/admin#" + tab);
      await fast(p, 6000, () => p.locator(want).first().waitFor(), "admin → " + tab);
      ok(await p.locator(".pg-hd h1").count() === 1, tab + " has no page title");
      if (["orders", "listings", "sellers"].includes(tab)) ok(await p.locator(`[data-mkt=${tab}][aria-selected=true]`).count() === 1 && await p.evaluate(() => TAB === "market"), "an old #" + tab + " link didn't land on Market's " + tab + " tab");
      /* 2026-11-03: Sellers shows what the walkthrough teaches — the listings made earlier are in it, as counts */
      if (tab === "sellers") ok(await p.locator(".rc", { hasText: "Who's listing" }).count() === 1 && await p.locator(".rc", { hasText: "Listing completion" }).locator(".fun .fs").count() >= 8
        && !(await p.locator(".rc", { hasText: "Who's listing" }).textContent()).includes("tester"), "Sellers doesn't show who lists and the walkthrough funnel (counts only)");
    }
    await settledGoto(p, B + "/admin#analytics"); await fast(p, 6000, () => p.locator("[data-atab=trade]").waitFor(), "Analytics");
    await p.locator("[data-atab=trade]").click();
    await fast(p, 6000, () => p.locator(".an-hero [data-ank=orders]").waitFor(), "Trade's numbers");
    ok(/Sales by day/.test(await p.locator(".an-ch h3").innerText()), "Trade doesn't open on Sales"); await p.locator("[data-ank=orders]").click();
    ok(/Orders by day/.test(await p.locator(".an-ch h3").innerText()), "tapping Orders didn't put it on the chart");
    /* 2026-12-23: no card runs past the edge of the phone (the page hides it, so measure the cards) */
    const vp = p.viewportSize(); await p.setViewportSize({ width: 390, height: 844 });
    for (const [tab, how] of [["Make", () => { ATAB = "make"; load(); }], ["Studio stats", () => go("studio")]]) { await p.evaluate(how); await fast(p, 6000, () => p.locator(".an .two .rc").first().waitFor(), tab); await p.waitForTimeout(300);
      ok(await p.evaluate(() => [...document.querySelectorAll(".an .rc")].every((c) => c.getBoundingClientRect().right <= innerWidth + 1)), tab + ": a card runs off the side"); }
    await p.setViewportSize(vp);
    await settledGoto(p, B + "/admin#orders"); await fast(p, 6000, () => p.locator("[data-os=paid]").waitFor(), "Orders");
    ok(await p.locator(".toc table").first().isVisible() && !(await p.locator(".toc .cards2").first().isVisible()), "Orders on a computer isn't a table");
    await p.screenshot({ path: join(SHOTS, "admin-orders.png"), fullPage: false });
    await settledGoto(p, B + "/"); await p.waitForFunction(() => typeof ME !== "undefined" && ME, null, { timeout: 8000 });
  });
  await step(d, "resizing to phone width switches to the phone frame", async () => {
    await p.setViewportSize({ width: 700, height: 900 }); await p.waitForTimeout(300);
    ok(await p.locator(".side").count() === 0 && (await p.locator(".app > .nav").count()) === 1, "didn't switch to the phone frame");
  });
  /* 2026-10-20 "cleaner, centered, modern": on a computer Join is one centred card, the same height step to step */
  await step(d, "Join on a computer: one centred card that keeps its height from step to step", async () => {
    const v = await browser.newContext({ viewport: { width: 1440, height: 900 } });   // a visitor: Join is for the signed-out
    await v.addInitScript(() => { localStorage.setItem("tnl-intro-seen", "1"); sessionStorage.setItem("tnl-in", "1"); });
    const p = await v.newPage(); await settledGoto(p, B + "/"); await p.waitForFunction(() => typeof render === "function" && typeof GATE !== "undefined");
    const card = () => p.evaluate(() => { const r = document.querySelector(".gate .gx").getBoundingClientRect(); return { h: Math.round(r.height), mid: Math.round(r.left + r.width / 2 - innerWidth / 2), r: getComputedStyle(document.querySelector(".gate .gx")).borderTopLeftRadius }; });
    await p.evaluate(() => { GATE = "join"; render(); }); await p.waitForSelector("#em");
    const a = await card();
    await p.locator("#em").fill("someone@example.com"); await p.locator("#gxnext").click(); await p.waitForSelector("#pw");
    const b = await card();
    ok(Math.abs(a.mid) < 4 && a.h === b.h && a.r === "16px", "the card moved or changed height: " + JSON.stringify([a, b]));
    await v.close();
  });
  await d.ctx.close();
}

/* ================= An email's Open Admin, in a browser that isn't signed in (2026-10-11) ================= */
console.log("\nADMIN LINK FROM AN EMAIL · PHONE");
{
  const d = await device("admin-link", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = d.page;
  await step(d, "Admin signed out: Log in opens the log-in at once (no door) and lands back on Admin's Settings", async () => {
    await settledGoto(p, B + "/admin#settings");
    const btn = p.locator("#adminlogin");
    await btn.waitFor({ timeout: 8000 });
    ok(/Admin access required/.test(await p.locator(".gate").innerText()), "the Admins-only page doesn't say why");
    await btn.tap();
    await p.waitForSelector("#u", { timeout: 8000 });
    ok(await p.locator("#enterOv").count() === 0, "the Enter the lab door stood in the way");
    ok(/Log in to open Admin/.test(await p.locator(".gx-why").innerText()), "the log-in doesn't say it's for Admin");
    ok(await p.evaluate(() => location.search === ""), "the login link stayed in the address bar");
    /* logins are rate-limited by now: the log-in answers with a seeded session, the rest is real */
    const user = (await api("/api/me", "e2e-tester-session")).user;
    await p.route("**/api/auth/login", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ token: "e2e-tester-session", user }) }));
    await p.locator("#u").fill("tester"); await p.locator("#p").fill(PASS); await p.locator("#go").tap();
    await p.waitForURL(/\/admin#settings$/, { timeout: 8000 });
    await p.locator("[data-systab=data]").waitFor({ timeout: 8000 });   // Settings, signed in
  });
  // 2026-12-23 "use the same user interface as Claude": the bottom bar and More became one sidebar, from the left; tables are cards
  await step(d, "admin on a phone: the menu slides in with every section, a tap opens one and closes it, Orders are cards", async () => {
    ok(!(await p.locator(".side").isVisible()) && await p.locator(".bbar").count() === 0, "the sidebar is open by itself, or the bottom bar is back");
    await p.locator(".top [data-more]").tap();
    await fast(p, 3000, () => p.locator(".side .nv[data-tab=analytics]").waitFor(), "the sidebar");
    ok(await p.locator(".side .nv").count() === 12 && await p.locator("#ehnew").isVisible() && await p.locator("#acct").isVisible(), "the sidebar isn't the twelve sections with New conversation and the account");
    await p.mouse.click(380, 420); await p.waitForTimeout(100);
    ok(!(await p.locator(".side").isVisible()), "a tap beside the sidebar didn't close it");
    await p.locator(".top [data-more]").tap(); await p.locator(".side .nv[data-tab=market]").tap();
    await fast(p, 6000, () => p.locator("[data-os=paid]").waitFor(), "Orders from the sidebar");
    ok(!(await p.locator(".side").isVisible()), "the sidebar stayed open");
    ok(!(await p.locator(".toc table").first().isVisible()), "Orders on a phone is a sideways table");
    await p.screenshot({ path: join(SHOTS, "admin-phone-orders.png"), fullPage: false });
  });
  // 2026-11-04: "my message keeps getting deleted" — a send whose connection dropped used to empty the box and drop the
  // question. Now the page asks the server: an answer that was written appears; a question that never arrived says so, words back in the box.
  await step(d, "Echo Home on a phone: a dropped send isn't lost — the saved answer is fetched; one that never arrived comes back to the box", async () => {
    const hello = (turns) => ({ name: "Echo", brain: true, model: "claude-opus-5-5", models: [{ id: "claude-opus-5-5", name: "Claude Opus 5.5", short: "Opus 5.5", line: "" }], sub: "LABS's own",
      hello: "Hi — I'm Echo.", preview: false, topics: [], starters: [], briefToday: true, turns });
    let serverTurns = [], phase = "saved";
    await p.route("**/api/echo", (r) => (r.request().method() === "GET" ? r.fulfill({ json: hello(serverTurns) }) : r.continue()));
    await p.route("**/api/echo/ask", (r) => {
      const q = r.request().postDataJSON().q;
      if (phase === "saved") serverTurns = [{ id: 901, asked: q, label: "", files: [], proposals: [], kind: "brain", text: "Here is the answer you nearly lost.", tools: ["overview"], model: "Opus 5.5", createdAt: Date.now() }];
      return r.abort("failed");   // the phone dropped the line
    });
    await settledGoto(p, B + "/admin");
    await fast(p, 8000, () => p.locator("#ehdraft").waitFor(), "Echo Home with the brain on");
    await p.locator("#ehdraft").fill("how are we doing?"); await p.locator("#ehsend").tap();
    await fast(p, 12000, () => p.locator(".eh-a .eh-text", { hasText: "nearly lost" }).waitFor(), "the answer, fetched after the dropped send");
    ok(await p.locator(".eh-qb", { hasText: "how are we doing?" }).count() === 1, "the question vanished from the conversation");
    phase = "lost";
    await p.locator("#ehdraft").fill("second question"); await p.locator("#ehsend").tap();
    await fast(p, 25000, () => p.locator(".eh-a.failed .eh-text", { hasText: /reach Echo/ }).waitFor(), "a plain 'didn't reach Echo' in the conversation");
    ok(await p.locator("#ehdraft").inputValue() === "second question", "the words weren't put back in the box");
    ok(await p.locator(".eh-qb", { hasText: "second question" }).count() === 1, "the question vanished from the conversation");
    await p.unroute("**/api/echo"); await p.unroute("**/api/echo/ask");
  });
  // 2026-11-04: "I don't like having to scroll all the way down — a module I can scroll in, with a button to the bottom, like Claude"
  await step(d, "Echo Home on a phone: a long conversation scrolls in its own box, Needs you is one tap away, ↓ goes back to the latest", async () => {
    const turns = Array.from({ length: 14 }, (_, i) => ({ id: 800 + i, asked: "Question " + (i + 1), label: "", files: [], proposals: [], kind: "brain",
      text: Array.from({ length: 6 }, () => "A long answer line that takes up room on a phone screen.").join("\n\n") + " End " + (i + 1) + ".", tools: [], model: "Opus 5.5", createdAt: Date.now() }));
    await p.route("**/api/echo", (r) => (r.request().method() === "GET" ? r.fulfill({ json: { name: "Echo", brain: true, model: "claude-opus-5-5", models: [{ id: "claude-opus-5-5", name: "Claude Opus 5.5", short: "Opus 5.5", line: "" }],
      sub: "LABS's own", hello: "Hi — I'm Echo.", preview: false, topics: [], starters: [], briefToday: true, turns } }) : r.continue()));
    await settledGoto(p, B + "/admin");
    await fast(p, 8000, () => p.locator(".eh-a .eh-text", { hasText: "End 14." }).waitFor({ state: "attached" }), "the long conversation");
    await p.waitForTimeout(300);
    const m = await p.evaluate(() => { const c = document.querySelector(".eh-chat"), f = document.querySelector("#ehfeed");
      return { chatH: c.getBoundingClientRect().height, vh: innerHeight, scrolls: f.scrollHeight - f.clientHeight, atEnd: f.scrollHeight - f.scrollTop - f.clientHeight, page: document.documentElement.scrollHeight }; });
    ok(m.scrolls > 400, "the conversation doesn't scroll in its own box (it grows the page instead)");
    ok(m.chatH <= m.vh, "the conversation box is taller than the screen");
    ok(m.page <= m.vh + 1, "the page scrolls as well as the conversation");
    /* 2026-12-23 glass: the conversation runs under the composer and the top bar, but its last words end above the composer — also when the box grows */
    const under = () => p.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), all = document.querySelectorAll(".eh-a"); return { box: r(".eh-box").top, feedTop: r("#ehfeed").top, feedEnd: r("#ehfeed").bottom, last: all[all.length - 1].getBoundingClientRect().bottom, frost: getComputedStyle(document.querySelector(".eh-box")).backdropFilter }; });
    let g = await under();
    ok(g.feedTop < 1 && g.feedEnd > g.box + 40 && g.last <= g.box && /blur/.test(g.frost), "the conversation doesn't run under a frosted composer, or its last words hide behind it: " + JSON.stringify(g));
    await p.locator("#ehdraft").fill("one\ntwo\nthree\nfour\nfive"); await p.waitForTimeout(100); g = await under();
    ok(g.last <= g.box, "a taller message box covers the last words: " + JSON.stringify(g));
    await p.locator("#ehdraft").fill("");
    ok(m.atEnd < 8 && !(await p.locator("#ehdown.on").count()), "it didn't open on the latest message, or ↓ shows at the bottom");
    await p.evaluate(() => { const f = document.querySelector("#ehfeed"); f.scrollTop = 0; f.dispatchEvent(new Event("scroll")); });
    await fast(p, 2000, () => p.locator("#ehdown.on").waitFor(), "the ↓ after scrolling up");
    await p.locator("#ehdown").tap();
    await p.waitForFunction(() => { const f = document.querySelector("#ehfeed"); return f.scrollHeight - f.scrollTop - f.clientHeight < 8; }, null, { timeout: 3000 });
    await p.waitForTimeout(250);
    ok(!(await p.locator("#ehdown.on").count()), "↓ didn't go away at the latest");
    await p.locator("#needsb").tap(); await fast(p, 4000, () => p.locator(".eh-side #todocard").waitFor(), "Needs you from the top bar");
    await p.locator("#needsx").tap(); ok(await p.locator(".eh-side").count() === 0 && await p.locator("#ehdraft").isVisible(), "closing Needs you didn't go back to the conversation");
    await p.unroute("**/api/echo");
  });
  // 2026-12-23 "there's certain buttons and features I think need to be fixed", "study the usefulness of buttons"
  await step(d, "admin walk-through on a phone: Search at the top right, New conversation only inside one, Needs you readable, Stop and Try again, ⋯ on an entry", async () => {
    let turns = [{ id: 921, asked: "Who's stuck?", label: "", files: [], proposals: [], kind: "brain", text: "Two sellers.", tools: [], model: "Opus 5.5", createdAt: Date.now() }], asks = [], free = null;
    await p.route("**/api/echo", (r) => (r.request().method() === "GET" ? r.fulfill({ json: { name: "Echo", brain: true, model: "claude-opus-5-5", models: [{ id: "claude-opus-5-5", name: "Claude Opus 5.5", short: "Opus 5.5", line: "" }],
      sub: "", hello: "Hi", preview: false, topics: [], starters: [], briefToday: true, turns } }) : r.continue()));
    await p.route("**/api/echo/reset", (r) => { turns = []; r.fulfill({ json: { ok: true, putAway: 1 } }); });
    await p.route("**/api/echo/ask", async (r) => { asks.push(r.request().postDataJSON().q); await new Promise((x) => { free = x; }); r.fulfill({ json: { turn: { id: 930 + asks.length, asked: asks.at(-1), label: "", files: [], proposals: [], kind: "brain", text: "Stopped.", failed: true, tools: [], createdAt: Date.now() } } }); });
    await p.route("**/api/echo/stop", (r) => { free(); r.fulfill({ json: { ok: true, stopped: 1 } }); });
    await settledGoto(p, B + "/admin");
    await fast(p, 8000, () => p.locator(".eh-text", { hasText: "Two sellers" }).waitFor(), "the conversation");
    await p.locator("#needsb").tap(); await p.locator(".eh-side").waitFor();
    ok(await p.evaluate(() => { const c = getComputedStyle(document.querySelector(".eh-side")).backgroundColor; return !/rgba|\/|transparent/.test(c); }), "Needs you lets the conversation show through its words");
    await p.locator("#needsx").tap();
    await p.locator("[data-ehagain]").tap(); await fast(p, 2000, () => p.locator("#ehstop").waitFor(), "Stop while Echo answers");
    await p.locator("#ehstop").tap(); await fast(p, 3000, () => p.locator(".eh-text", { hasText: "Stopped." }).waitFor(), "the answer stopping");
    ok(asks.join() === "Who's stuck?" && await p.locator("#ehstop").count() === 0 && await p.locator("[data-ehagain]").count() === 1, "Try again didn't ask the same thing, or Stop stayed");
    await p.locator("#ehdraft").fill("half a thought"); await p.locator(".top [data-ehnew]").tap(); await p.locator(".eh-hello").waitFor();
    ok(await p.locator("#ehdraft").inputValue() === "half a thought", "New conversation threw away what was typed");
    ok(!(await p.locator(".top [data-ehnew]").isVisible()), "New conversation shows where there's nothing to leave");
    await p.evaluate(() => go("knowledge")); await p.locator("[data-knm]").first().waitFor();
    ok(await p.locator(".top [data-ehnew]").count() === 0 && await p.evaluate(() => document.querySelector("#toptitle").classList.contains("off")), "a page still has New conversation, or says its name twice");
    await p.locator(".top [data-gopen]").tap(); await p.locator("#gq").waitFor(); await p.locator("#gx").tap();
    await p.locator("[data-knm]").first().tap(); await p.locator(".shm button", { hasText: "Edit" }).tap(); await p.locator("#kf-title").waitFor(); await p.locator("#kf-x").tap();
    const small = await p.evaluate(() => [...document.querySelectorAll("#main .btn,#main .pill,#main .ib")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height < 37; }).length);
    ok(small === 0, small + " buttons are too small for a thumb");
    for (const u of ["", "/reset", "/ask", "/stop"]) await p.unroute("**/api/echo" + u);
  });
  // 2026-12-23 "function more like Claude": New conversation opens on a greeting, and Recents brings an old conversation back
  await step(d, "Echo on a phone: New conversation opens on a greeting; Recents opens the old one again; what you type swaps Talk for Send", async () => {
    const turn = (id, asked, text) => ({ id, asked, label: "", files: [], proposals: [], kind: "brain", text, tools: ["overview"], model: "Opus 5.5", createdAt: Date.now() });
    let open = 1; const all = { 1: [turn(701, "Who's stuck?", "Two sellers.")], 2: [turn(702, "Plan the drop", "Friday works.")] }, resets = [];
    await p.route("**/api/echo", (r) => (r.request().method() === "GET" ? r.fulfill({ json: { name: "Echo", brain: true, model: "claude-opus-5-5", models: [{ id: "claude-opus-5-5", name: "Claude Opus 5.5", short: "Opus 5.5", line: "The default." }],
      sub: "", hello: "Hi", preview: false, topics: [], starters: [{ id: -1, question: "How are we doing this week?" }], briefToday: true, turns: all[open] || [] } }) : r.continue()));
    await p.route("**/api/echo/conversations", (r) => r.fulfill({ json: { on: true, conversations: [1, 2].map((id) => ({ id, title: all[id][0].asked, at: Date.now(), open: id === open })) } }));
    await p.route("**/api/echo/reset", (r) => { resets.push(open); open = 0; r.fulfill({ json: { ok: true, putAway: 1 } }); });
    await p.route("**/api/echo/open", (r) => { open = r.request().postDataJSON().id; r.fulfill({ json: { ok: true, turns: all[open] } }); });
    await settledGoto(p, B + "/admin");
    await fast(p, 8000, () => p.locator(".eh-text", { hasText: "Two sellers" }).waitFor(), "the open conversation");
    ok((await p.locator(".top h1").innerText()) === "Who's stuck?" && /Looked at overview/.test(await p.locator(".eh-saw").innerText()), "the conversation isn't named, or doesn't say what Echo looked at");
    await p.locator(".top [data-ehnew]").tap();
    await fast(p, 4000, () => p.locator(".eh-hello h2").waitFor(), "the greeting");
    ok(resets.join() === "1" && await p.locator("#ehstart [data-ehask]").count() === 1 && await p.locator(".eh-a").count() === 0, "New conversation didn't start clean, with ways to start");
    ok(!(await p.locator("#ehsend").isVisible()) || !(await p.evaluate(() => evCan())), "Send shows with nothing to send");
    await p.locator("#ehdraft").fill("hello"); ok(await p.locator("#ehsend").isVisible() && !(await p.locator("#ehtalk").isVisible()), "typing didn't bring Send");
    await p.locator(".top [data-more]").tap(); await p.locator(".rec1", { hasText: "Plan the drop" }).tap();
    await fast(p, 4000, () => p.locator(".eh-text", { hasText: "Friday works" }).waitFor(), "the old conversation from Recents");
    ok((await p.locator(".top h1").innerText()) === "Plan the drop" && !(await p.locator(".side").isVisible()), "the reopened conversation isn't named, or the sidebar stayed over it");
    await p.locator("#ehmodel").tap(); ok(await p.locator(".shm button", { hasText: "Claude Opus 5.5" }).count() === 1, "the model menu didn't open"); await p.keyboard.press("Escape");
    for (const u of ["", "/conversations", "/reset", "/open"]) await p.unroute("**/api/echo" + u);
  });
  /* 2026-11-04: "make Echo interactive too, like speaking with a virtual AI" — Talk. A pretend microphone and voice stand in
     for the phone's own (a test browser can't hear or speak): you say something, a pause sends it, Echo says it back
     sentence by sentence, then listens again; End closes it and the conversation is there in writing. */
  await step(d, "Echo Home → Talk: speak, a pause sends it, Echo answers out loud and listens again; End leaves it all in writing", async () => {
    const turns = [{ id: 880, asked: "Hi", label: "", files: [], proposals: [], kind: "brain", text: "Hello.", tools: [], model: "Opus 5.5", createdAt: Date.now() }];
    let asked = null;
    await p.route("**/api/echo", (r) => (r.request().method() === "GET" ? r.fulfill({ json: { name: "Echo", brain: true, model: "claude-opus-5-5", models: [{ id: "claude-opus-5-5", name: "Claude Opus 5.5", short: "Opus 5.5", line: "" }],
      sub: "LABS's own", hello: "Hi — I'm Echo.", preview: false, topics: [], starters: [], briefToday: true, turns } }) : r.continue()));
    await p.route("**/api/echo/ask", async (r) => { asked = JSON.parse(r.request().postData() || "{}").q; await new Promise((x) => setTimeout(x, 300));
      r.fulfill({ json: { turn: { id: 881, asked, label: "", files: [], proposals: [], kind: "brain", text: "**All good.** Ten members joined this week.\n\n- The tournament is busy.", tools: ["pulse"], model: "Opus 5.5", createdAt: Date.now() } } }); });
    await settledGoto(p, B + "/admin");
    await fast(p, 8000, () => p.locator(".eh-a .eh-text", { hasText: "Hello." }).waitFor({ state: "attached" }), "Echo Home");
    await p.evaluate(() => {
      window.__spoken = [];
      window.webkitSpeechRecognition = window.SpeechRecognition = class { start() { window.__rec = this; } stop() { setTimeout(() => this.onend && this.onend(), 0); } };
      window.__say = (words) => window.__rec.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: words }], { isFinal: true })] });
      speechSynthesis.speak = (u) => { window.__spoken.push(u.text); setTimeout(() => { u.onstart && u.onstart(); setTimeout(() => u.onend && u.onend(), 40); }, 10); };
      speechSynthesis.cancel = () => {};
      ehPaintFoot();
    });
    await p.locator("#ehtalk").tap();
    await fast(p, 3000, () => p.locator("#ev.ev-in").waitFor(), "the Talk screen");
    await p.waitForFunction(() => EV.state === "listening" && window.__rec, null, { timeout: 4000 });
    ok(await p.evaluate(() => /listening/i.test(window.__spoken[0] || "")), "Echo didn't say it's listening when Talk opened");
    await p.evaluate(() => window.__say("How are we doing"));
    ok(/How are we doing/.test(await p.locator("#evsub").innerText()), "your words don't show as you say them");
    await p.waitForFunction(() => EV.state === "thinking", null, { timeout: 4000 });
    await p.waitForFunction(() => window.__spoken.some((s) => /Ten members/.test(s)), null, { timeout: 6000 });
    ok(asked === "How are we doing", "the pause didn't send what you said");
    ok(await p.evaluate(() => window.__spoken.some((s) => s === "All good.") && !window.__spoken.some((s) => /\*\*|^- /.test(s))), "Echo didn't speak sentence by sentence, or read out the markdown");
    await p.waitForFunction(() => EV.state === "listening", null, { timeout: 4000 });
    ok(true, "Echo listens again after answering");
    await p.locator("#evend").tap();
    await p.waitForTimeout(200);
    ok(!(await p.locator("#ev").count()) && await p.evaluate(() => !EV.open && !EV.raf), "End didn't close Talk, or the orb kept drawing");
    ok(await p.locator(".eh-a .eh-text", { hasText: "Ten members joined" }).count() === 1, "the spoken conversation isn't in writing behind Talk");
    await p.unroute("**/api/echo"); await p.unroute("**/api/echo/ask");
  });
  // 2026-10-14: on a phone, People starts in Cards (no sideways swiping) and has one search box, not two
  await step(d, "admin → People on a phone: cards, and one search box", async () => {
    await p.locator(".top [data-more]").tap(); await p.locator(".side .nv[data-tab=people]").tap();
    await fast(p, 6000, () => p.locator("#pres .li").first().waitFor(), "People's member cards");
    ok(await p.locator("#pres .pdb").count() === 0, "a phone opened People as the sideways table");
    ok(await p.locator("#gq").count() === 0 && await p.locator("#pq").count() === 1, "People shows two search boxes");
    /* 2026-10-29: "I can't scroll the members list" — the Table view on a phone was cut off at 70% of the screen with no scroll */
    await p.locator("[data-pview=table]").tap();
    await fast(p, 4000, () => p.locator("#pres .pdb").waitFor(), "People's table view");
    ok(await p.evaluate(() => { const w = document.querySelector(".pdb-wrap"), c = getComputedStyle(w); return c.overflowY !== "hidden" && c.maxHeight === "none" && w.scrollHeight <= w.clientHeight + 1; }),
      "the members table on a phone is cut off instead of running its full length");
    /* 2026-10-31: "the members are out of place, they should be most recent to old" — a tapped Member heading kept the table A→Z for good */
    await p.locator('#pres [data-pdbk="name"]').tap(); await p.waitForTimeout(200);
    ok(await p.evaluate(() => PPREF.k === "name" && PPREF.up === true), "tapping Member didn't sort A→Z");
    await p.reload(); await fast(p, 8000, () => p.locator("#pres .pdb").waitFor(), "People's table after opening Admin again");
    ok(await p.evaluate(() => { const th = document.querySelector('#pres th [data-pdbk="joined"]').closest("th");
      return th.getAttribute("aria-sort") === "descending" && PPREF.k === "joined" && !PPREF.up; }), "opening Admin again kept the old A→Z sort instead of newest first");
    await p.locator("[data-pview=cards]").tap();
    await p.locator(".top [data-more]").tap(); await p.locator(".side .nv[data-tab=echohome]").tap();
    await p.locator(".top [data-more]").tap(); await p.locator("#gopen").tap(); await fast(p, 4000, () => p.locator("#gq").waitFor(), "search from the sidebar"); await p.keyboard.press("Escape");
  });
  /* 2026-11-04: "a 3D graphic showing where everyone in the world is logging into LABS from" — the globe on People */
  await step(d, "admin → People on a phone: the globe draws, a row flies to its country, the page still scrolls past it, and it stops when you leave", async () => {
    await p.route("**/api/admin/globe**", (r) => r.fulfill({ json: { days: 30, total: 12, placed: 10, countries: [
      { c: "US", members: 6, active: 4, today: 1, cities: [["Atlanta", 3]] }, { c: "NG", members: 3, active: 2, today: 0, cities: [["Lagos", 3]] }, { c: "GB", members: 1, active: 0, today: 0, cities: [] }] } }));
    await p.evaluate(() => { D.globe = null; });
    await p.locator(".top [data-more]").tap(); await p.locator(".side .nv[data-tab=people]").tap();
    await fast(p, 6000, () => p.locator("#glcv").waitFor(), "the globe on People");
    await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const c = document.querySelector("#glcv"), x = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < x.length; i += 16) if (x[i]) n++; return n > 1000; }), "the globe's canvas is blank");
    ok(await p.locator(".gl-list [data-glc]").count() === 3, "the globe's list doesn't show the three countries");
    await p.locator('[data-glc="NG"]').tap(); await p.waitForTimeout(900);
    ok(/Nigeria/.test(await p.locator("#glpick").innerText()) && /Lagos/.test(await p.locator("#glpick").innerText()), "tapping Nigeria didn't say what's there");
    ok(await p.evaluate(() => Math.abs(GL.rot.lon - 8) < 3), "tapping Nigeria didn't turn the globe to it");
    ok(await p.evaluate(() => getComputedStyle(document.querySelector("#glcv")).touchAction === "pan-y"), "a finger on the globe can't scroll the page past it");
    await p.locator(".top [data-more]").tap(); await p.locator(".side .nv[data-tab=echohome]").tap(); await p.waitForTimeout(300);
    ok(await p.evaluate(() => GL.raf === 0), "the globe kept drawing after leaving People");
    await p.unroute("**/api/admin/globe**");
  });
  /* 2026-11-04: "the same type of interactive model for the system networks" — the map on Health → Systems */
  await step(d, "admin → Systems on a phone: the map draws every service, the one that needs attention is picked, a row opens its page, and it stops when you leave", async () => {
    const node = (id, name, state, go) => ({ id, name, does: name + " does things", state, line: name + " line", facts: [["Thing", 1]], go });
    await p.route("**/api/admin/systems/map", (r) => r.fulfill({ json: { at: Date.now(), nodes: [node("labs", "LABS", "on", "health"), node("members", "Members' phones", "on", "health"),
      node("cloudflare", "Cloudflare", "on", "settings"), node("railway", "Railway", "on", "systems"), node("data", "Database", "on", "health"), node("github", "GitHub", "on", "systems"),
      node("stripe", "Stripe", "warn", "market"), node("resend", "Resend", "on", "health"), node("claude", "Claude", "on", "echohome"), node("connector", "Connected apps", "off", "systems"),
      node("google", "Google", "off", "systems"), node("meta", "Instagram", "off", "instagram")] } }));
    await settledGoto(p, B + "/admin#systems");
    await fast(p, 8000, () => p.locator("#smcv").waitFor(), "the systems map");
    await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const c = document.querySelector("#smcv"), x = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < x.length; i += 16) if (x[i]) n++; return n > 500; }), "the systems map's canvas is blank");
    ok(await p.locator(".sm-list [data-smn]").count() === 12, "the map's list doesn't name all twelve");
    ok(/Stripe/.test(await p.locator("#smpick").innerText()) && /Needs attention/.test(await p.locator("#smpick").innerText()), "the service that needs attention wasn't picked first");
    ok(await p.locator(".sm-list [data-smn]").first().getAttribute("data-smn") === "stripe", "what needs attention isn't at the top of the list");
    /* one engine draws it (2026-12-23): every service is a node you can tap, and the background lets go */
    ok(await p.evaluate(() => RINGS.smcv.hit.length === 11 && new Set(RINGS.smcv.links.map((l) => l.a)).size === 11), "a service is missing from the map, or isn't joined to anything");
    ok(await p.evaluate(() => { const b = document.querySelector("#smcv"); b.focus(); b.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" })); return !!RINGS.smcv.hover && RINGS.smcv.hover !== "stripe"; }), "the arrow keys don't step through the map");
    await p.locator('[data-smn="claude"]').tap(); await p.waitForTimeout(800);
    ok(/Claude/.test(await p.locator("#smpick").innerText()), "tapping Claude didn't show Claude");
    await p.locator("[data-smgo]").tap();
    await fast(p, 6000, () => p.waitForFunction(() => TAB === "echohome"), "Open Echo from the map");
    await p.waitForTimeout(200);
    ok(await p.evaluate(() => !RINGS.smcv.raf), "the map kept drawing after leaving Systems");
    await p.unroute("**/api/admin/systems/map");
  });
  /* 2026-11-04: "I don't see the interactive admin dashboard network. Make the whole admin dashboard interactive." — the Network, in the phone's bar */
  /* 2026-11-04: "this interactive dashboard is way better and should be front of the admin dashboard, like Echo's to-do and
     Members and Analytics" — the spinning models at the front: Echo Home's Needs you, and Analytics' member's path */
  await step(d, "the models at the front: Needs you spins the whole dashboard (a section with something waiting opens it), Analytics opens on a member's path", async () => {
    const st = (id, name, value, needs = []) => ({ id, name, says: name + " says", value, before: Math.max(0, value - 1), label: "things", facts: [["Thing", 2]], go: "people", goName: "Members", needs: needs.map((text) => ({ text, level: "high" })) });
    const sec = (id, name, value, needs = []) => ({ id, name, does: name + " does things", value, label: "things", needs: needs.map((text) => ({ text, level: "high" })) });
    const sv = (id, name, state) => ({ id, name, does: name, state, line: name + " line", facts: [], go: "health" });
    await p.route("**/api/admin/network**", (r) => r.fulfill({ json: { at: Date.now(), days: 30,
      stages: [st("arrive", "Arrive", 5), st("join", "Join", 3, ["2 new members haven't posted yet"]), st("see", "See", 9), st("make", "Make", 4), st("respond", "Respond", 12), st("earn", "Earn", 40), { ...st("trade", "Trade", 2500), money: true }, st("talk", "Talk", 7)],
      sections: [sec("people", "Members", 40), sec("market", "Market", 3), sec("content", "Content", 9, ["2 open reports"]), sec("events", "Events", 1), sec("health", "Health", 0)],
      outside: [sv("meta", "Instagram", "off"), sv("stripe", "Stripe", "warn"), sv("resend", "Resend", "on")], base: [sv("labs", "LABS", "on"), sv("trust", "Trust", "on")] } }));
    await settledGoto(p, B + "/admin");
    await p.locator("#needsb").tap();   // a panel you open on a phone (2026-12-23)
    await fast(p, 8000, () => p.locator("#todocv").waitFor({ state: "attached" }), "Needs you's model on Echo Home");
    await p.locator("#todocv").scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
    const drawn = (sel) => p.evaluate((s) => { const c = document.querySelector(s), x = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < x.length; i += 16) if (x[i]) n++; return n > 500; }, sel);
    ok(await drawn("#todocv"), "Needs you's model is blank");
    ok(/1 item needs attention/.test(await p.locator("#todopick").innerText()), "the model doesn't say how many things need you");
    ok(await p.locator("#todocard .q").count() === 1, "the full queue isn't under the model");
    /* a tap on a node: find Content on the canvas and tap it */
    await p.evaluate(() => ringAim("todocv", "s:content")); await p.waitForTimeout(800);
    const at = await p.evaluate(() => { const h = RINGS.todocv.hit.find((x) => x.key === "s:content"), b = document.querySelector("#todocv").getBoundingClientRect(); return h && { x: b.left + h.x, y: b.top + h.y }; });
    ok(!!at, "Content isn't on the model");
    await p.mouse.click(at.x, at.y); await p.waitForTimeout(400);
    ok(/Content/.test(await p.locator("#todopick").innerText()) && /2 open reports/.test(await p.locator("#todopick").innerText()), "tapping Content on the model didn't show what's waiting there");
    await p.locator("#todopick [data-nwgo]").tap();
    await fast(p, 6000, () => p.waitForFunction(() => TAB === "content"), "Open Content from the model");
    await p.waitForTimeout(200);
    ok(await p.evaluate(() => !RINGS.todocv.raf), "Needs you's model kept drawing after leaving Echo Home");
    /* Analytics: the member's path at the front */
    await p.evaluate(() => go("analytics"));
    await fast(p, 8000, () => p.locator("#pathcv").waitFor(), "Analytics' member's path");
    await p.waitForTimeout(400);
    ok(await drawn("#pathcv"), "the member's path model is blank");
    ok((await p.locator("#pathcard .sm-list .gl-n").allInnerTexts()).map((t) => t.replace(/^\d+ /, "")).join(" ") === "Arrive Join See Make Respond Earn Trade Talk", "the path isn't the Blueprint's eight stages in order");
    ok(await p.evaluate(() => ATAB === "overview" && document.querySelector("[data-atab]").dataset.atab === "overview" && document.querySelector("#pathcv").getBoundingClientRect().top < innerHeight), "Analytics doesn't open on the member's path");
    await p.locator('#pathcard .sm-list [data-nwk="join"]').tap(); await p.waitForTimeout(300);
    ok(/Join/.test(await p.locator("#pathpick").innerText()) && /haven't posted/.test(await p.locator("#pathpick").innerText()) && /Resend/.test(await p.locator("#pathpick").innerText()), "tapping Join didn't show its needs and what it leans on");
    await p.locator("#pathpick [data-nwgo]").tap();
    await fast(p, 6000, () => p.waitForFunction(() => TAB === "people"), "Open Members from the path");
    await p.unroute("**/api/admin/network**");
  });
  await step(d, "a shared lab link, signed out: join first, and the lab is remembered for after", async () => {
    await p.evaluate(() => localStorage.removeItem("tnl-token"));   // signed out (the step before signed this phone in)
    await settledGoto(p, B + "/?l=visual"); await throughDoor(p);
    await p.waitForFunction(() => typeof GATE !== "undefined" && GATE === "join", null, { timeout: 8000 });
    ok(await p.evaluate(() => LABNEXT === "pharmacy" && /\/\/ Visual/.test(GATEWHY)), "the join screen doesn't know which lab you came for");
    await p.evaluate(() => { GATE = null; LABNEXT = null; render(); });
  });
  await step(d, "only this site's own pages can be the way back", async () => {
    await settledGoto(p, B + "/"); await p.waitForFunction(() => typeof gxNext === "function");
    const r = await p.evaluate(() => ["/admin#system", "//evil.example", "https://evil.example", "/\\evil.example", "javascript:alert(1)", "/admin\"x"].map((n) => gxNext(n)));
    ok(JSON.stringify(r) === JSON.stringify(["/admin#system", null, null, null, null, null]), "gxNext let something through: " + JSON.stringify(r));
  });
  await d.ctx.close();
}

/* ================= Inside Instagram's own browser (2026-10-09) ================= */
console.log("\nINSIDE INSTAGRAM · PHONE");
{
  const d = await device("instagram", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22H20 Instagram 350.0.0.0 (iPhone15,2; iOS 18_7; en_US; en; scale=3.00; 1179x2556)" });
  const p = d.page;
  await p.addInitScript(() => localStorage.setItem("tnl-intro-seen", "1"));
  await settledGoto(p, B + "/"); await throughDoor(p);
  /* Chromium has no x-safari: link (and stops taking taps once asked to open one): record where it went instead */
  await p.evaluate(() => { goOut = (u) => { window.__out = u; }; });
  await step(d, "Join says you're in Instagram's browser; Open in Safari tries Safari, then shows the taps that always work", async () => {
    await p.evaluate(() => { GATE = "join"; render(); });
    const out = p.locator(".gx-out");
    ok(await out.count() === 1 && /Instagram's browser/.test(await out.innerText()), "no Instagram line on Join");
    await out.locator("[data-outgo]").tap(); await p.waitForTimeout(1500);
    ok(await p.evaluate(() => window.__out) === "x-safari-" + B + "/", "didn't ask Safari to open this page: " + await p.evaluate(() => window.__out));
    const m = p.locator(".ui-ov");
    ok(await m.count() === 1 && /Open in Safari/.test(await m.innerText()) && /•••/.test(await m.innerText()), "no fallback help over Join");
    await p.locator(".ui-ov .ui-ok").tap(); await p.waitForTimeout(200);
    ok(await p.locator(".ui-ov").count() === 0, "the help didn't close");
    await p.evaluate(() => { gateClose(); render(); });
  });
  await step(d, "the Story sheet offers Safari instead of a share that can't happen here", async () => {
    await p.evaluate(() => igStoryOpen("/icon-white-512.png", location.origin + "/u/friend")); await p.waitForTimeout(400);
    ok(await p.locator("#igsgo").count() === 0, "the Share to Instagram button is still there inside Instagram");
    ok(/Open in Safari/.test(await p.locator("#igsl [data-outgo]").innerText()), "no Open in Safari on the Story sheet");
    ok(await p.locator("#igsl img").count() === 1, "the picture isn't there to press and hold");
    await p.locator("#igsx").tap();
  });
  /* v1.1: from a public page straight to the thing, behind the quick door */
  await step(d, "a post's public page: Open in the app lands on that post — quick door, no film — and its Story sheet sits on top", async () => {
    const pid = (await api("/api/users/friend", "e2e-friend-session")).posts.find((x) => x.isWork && x.imageUrl).id;
    await p.evaluate(() => { localStorage.removeItem("tnl-intro-seen"); sessionStorage.removeItem("tnl-in"); localStorage.setItem("tnl-token", "e2e-friend-session"); });   // a fresh visit, as from Instagram
    await settledGoto(p, B + "/p/" + pid);
    await p.locator("a.btn.block").tap();
    await p.waitForSelector("#enterOv", { timeout: 8000 });
    ok(await p.locator("#enterVid").count() === 0 && await p.locator("#enterSkip").count() === 0, "a deep link shouldn't play the intro film");
    await throughDoor(p);
    await p.evaluate(() => { goOut = (u) => { window.__out = u; }; });
    await p.waitForFunction((id) => POSTOPEN && POSTOPEN.id === id, pid, { timeout: 6000 });
    ok(await p.evaluate(() => location.search === ""), "the ?p= should be cleaned from the address");
    await p.locator(".po-ov [data-share]").first().tap(); await p.waitForTimeout(300);
    await p.locator(".pick").getByText("Instagram Story", { exact: true }).tap(); await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const r = document.querySelector("#igsx").getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!(e && e.closest("#igsbg")); }), "the Story sheet is behind the open post");
    await p.locator("#igsx").tap(); await p.locator("#poclose").tap();
    await p.waitForFunction(() => !NAVGO && !NAVBUSY, null, { timeout: 3000 });   // ✕ is a back: let it land before the next page load
  });
  await step(d, "a profile's public page: Open in the app opens that profile", async () => {
    await settledGoto(p, B + "/u/friend");
    await p.locator("a.btn.block").tap();
    await throughDoor(p);
    await p.evaluate(() => { goOut = (u) => { window.__out = u; }; });
    await p.waitForFunction(() => PROFILE && PROFILE.user && PROFILE.user.username === "friend", null, { timeout: 6000 });
    // back to how this section started: a visitor
    await p.evaluate(() => { localStorage.removeItem("tnl-token"); });
    await settledGoto(p, B + "/"); await throughDoor(p);
  });
  /* 2026-10-23: the weekly reminder email's button lands on that step (server/mail/nudge, app/gate/getstarted) */
  await step(d, "the reminder email's button: /?start=photo opens Edit profile, /?start=music your Music tab, through log in", async () => {
    await p.evaluate(() => localStorage.setItem("tnl-token", "e2e-friend-session"));   // signed in, as the email's reader would be
    await settledGoto(p, B + "/?login=1&next=%2F%3Fstart%3Dphoto"); await throughDoor(p);
    await p.waitForFunction(() => typeof EDITING !== "undefined" && EDITING === true, null, { timeout: 8000 });
    ok(await p.evaluate(() => location.search === ""), "?start= stayed in the address bar");
    await settledGoto(p, B + "/?start=music"); await throughDoor(p);
    await p.waitForFunction(() => PROFILE && PROFILE.user && PROFILE.user.username === myName() && PTAB === "music", null, { timeout: 8000 });
    await p.evaluate(() => { localStorage.removeItem("tnl-token"); });   // back to a visitor, as this section expects
    await settledGoto(p, B + "/"); await throughDoor(p);
  });
  /* 2026-10-21: "Take the intro off" — a first visit is the plain door, no film, no SKIP, one tap */
  await step(d, "a first visit: the plain door, no intro film, one tap in", async () => {
    await p.evaluate(() => { localStorage.removeItem("tnl-intro-seen"); sessionStorage.removeItem("tnl-in"); });
    await settledGoto(p, B + "/");
    await p.waitForSelector("#enterOv", { timeout: 8000 });
    ok(await p.locator("#enterVid").count() === 0 && await p.locator("#enterSkip").count() === 0 && await p.locator("#enterOv video").count() === 0, "a first visit still had the film or SKIP");
    ok(await p.evaluate(() => !/tnl-enter/.test(document.documentElement.innerHTML)), "the app still points at the intro film");
    await p.locator("#enterBtn").tap();
    await p.waitForFunction(() => !document.querySelector("#enterOv"), null, { timeout: 4000 });
    ok(await p.evaluate(() => localStorage.getItem("tnl-intro-seen") === "1" && sessionStorage.getItem("tnl-in") === "1"), "the tap should mark this device as in");
    await p.evaluate(() => { goOut = (u) => { window.__out = u; }; });
  });
  await step(d, "keep-it-on-your-phone becomes Open in Safari (no Add to Home Screen steps that can't work here)", async () => {
    await p.evaluate(() => { try { localStorage.removeItem("tnl_install_dismissed"); } catch (e) {} maybeOfferInstall(); });
    const c = p.locator(".installc");
    ok(await c.count() === 1 && /Instagram's browser/.test(await c.innerText()) && !/Add to Home Screen/.test(await c.innerText()), "the card isn't the Safari one");
    await p.screenshot({ path: join(SHOTS, "instagram-card.png") });
    await c.locator("[data-installx]").tap(); await p.waitForTimeout(200);
    ok(await p.locator(".installc").count() === 0, "the card didn't close");
  });
  await d.ctx.close();
}

/* ================= Continue with Google or Apple (2026-10-20) ================= */
console.log("\nGOOGLE / APPLE · PHONE");
{
  const d = await device("oauth", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = d.page;
  /* the provider itself can't run here (test/oauth.test.mjs does that): the app's side, with the claim answered in the page */
  await d.ctx.addInitScript(() => { localStorage.setItem("tnl-intro-seen", "1"); if (location.search.includes("signup=abc123")) localStorage.setItem("tnl-oa-b", "feedfacefeedface"); const f = window.fetch;
    window.fetch = (u, o) => /\/api\/auth\/oauth\/claim$/.test(String(u)) ? Promise.resolve(new Response(JSON.stringify({ signup: { email: "nova@x.test", name: "Nova Maker", provider: "google" } }), { status: 200, headers: { "content-type": "application/json" } })) : f(u, o); });
  await step(d, "back from Google as someone new: Join opens on your name, already filled, three steps (no email or password)", async () => {
    await settledGoto(p, B + "/?signup=abc123&b=feedfacefeedface"); await throughDoor(p);   // this browser started it (its mark)
    await p.waitForSelector("#dn", { timeout: 6000 });
    ok(await p.locator("#dn").inputValue() === "Nova Maker", "the name from Google isn't filled in");
    ok(await p.locator(".gx-prog i").count() === 3 && await p.locator("#em, #pw").count() === 0, "it still asks for an email or a password");
    ok(await p.evaluate(() => location.search === ""), "the code stayed in the address bar");
    await p.locator("#gxnext").tap(); await p.waitForSelector("#un", { timeout: 4000 });
    ok(/^nova/.test(await p.locator("#un").inputValue()), "no username suggested from the name");
    await p.locator("#gxback").tap(); await p.waitForSelector("#dn", { timeout: 4000 });
    ok(await p.locator("#em").count() === 0, "back from username went to the email screen");
  });
  await step(d, "Log in and Join show Continue with Apple / Google when they're switched on; Google goes to its sign-in", async () => {
    await p.evaluate(() => { SITE.oauth = { google: true, apple: true, facebook: true }; gateClose(); GATE = "join"; render(); goOut = (u) => { window.__out = u; }; });
    await p.waitForSelector("[data-oauth=google]", { timeout: 4000 });
    ok(await p.locator("[data-oauth=apple]").count() === 1 && await p.locator("[data-oauth=facebook]").count() === 1 && /or/.test(await p.locator(".gx-or").innerText()), "the buttons or the divider are missing");
    await p.screenshot({ path: join(SHOTS, "oauth-join.png") });
    await p.locator("[data-oauth=google]").tap(); await p.waitForTimeout(200);
    ok(await p.evaluate(() => /\/api\/auth\/oauth\/google\/start\?mode=join&b=[a-f0-9]{32}$/.test(window.__out || "") && window.__out.endsWith(localStorage.getItem("tnl-oa-b"))), "Google didn't start with this browser's mark: " + await p.evaluate(() => window.__out));
    await p.evaluate(() => { gateClose(); GATE = "login"; render(); });
    ok(await p.locator("[data-oauth=google][data-oamode=login]").count() === 1, "Log in has no Google button");
    await p.evaluate(() => { SITE.oauth = { google: false, apple: false, facebook: false }; render(); });
    ok(await p.locator("[data-oauth]").count() === 0, "the buttons show while switched off");
    await p.evaluate(() => { gateClose(); render(); });
  });
  await step(d, "a ?signin= link someone else sent (not started on this device) is refused", async () => {
    await p.evaluate(() => localStorage.removeItem("tnl-token"));
    await settledGoto(p, B + "/?signin=xyz&b=0000000000000000"); await throughDoor(p);
    await p.waitForTimeout(600);
    ok(await p.evaluate(() => !TOKEN && !ME), "signed in from someone else's link");
    ok(await p.evaluate(() => location.search === ""), "the code stayed in the address bar");
  });
  await d.ctx.close();
}

await browser.close();
stop();
console.log(`\n  ${pass} passed, ${fail} failed`);
if (fail) console.log("  screenshots of each failure: test/.tmp/e2e/shots/");
process.exit(fail ? 1 : 0);
