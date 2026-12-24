# TNL LABS — notes for Claude

Social media by creatives, for creatives. One Node server (Express), one SQLite
database (Node's built-in `node:sqlite`), no frontend framework. Live at
https://tnllabs.com. README.md is the full reference; this file is the rules.

## Hard rules

- **Pushing to `main` deploys to production** (Railway, ~80s). Work on a
  branch and open a PR. Never push to `main` directly.
- **Edit the parts, never the built files.** `src/assemble.mjs` joins
  `src/app/<feature>/*.{html,css,js}` → `public/index.html` and
  `src/server/<feature>/*.js` → `src/server.runtime.js` on every boot, byte
  for byte, in the order `src/app/order.mjs` / `src/server/order.mjs` say.
  One exception: a part's opening comment block (its version history) is
  left out of the page members download, and so is every
  other comment in a `.css` part (2026-12-23). The built files are gitignored
  and overwritten.
- **A new file goes in its feature folder and in that group's `order.mjs`**,
  at the right place: the parts share one scope, so a `const` must come
  before its first use and later CSS wins. Boot stops if the order file and
  the disk disagree. One topic per file; under ~25KB is a good guide, not a
  cap (the 24KB cap ended with the flatten, 2026-10-31).
- **Shared app state lives in `src/app/state/state.js`**, the register (first
  script). Every top-level `let` the app has is there, under the feature that
  owns it; `test/state.test.mjs` fails on one anywhere else. A screen that
  sits over another puts the other aside and brings it back after
  (`pceOpen` / `pceLeave` is the pattern) — never leaves it underneath.
- **Never touch member data.** The database, uploads and backups live on the
  Railway volume at `/app/data` (`TNL_DATA`), never in git. No seed, reset or
  wipe scripts — that is deliberate.
- **No secrets in the repo.** Keys live in Railway → Variables (see RAILWAY.md).
- **No new dependencies or external services** without asking. The app runs
  with four dependencies and nothing else required. (TypeScript is a dev-only
  tool, 2026-10-31: `npm run typecheck` reads the JSDoc on `pay.js`, `db.js`,
  `mail.js`, `palette.js`; it never ships. Keep those four clean — annotate
  with JSDoc, don't convert files to .ts.)

## Commands

```bash
npm install
npm start      # http://localhost:8787 (Node 22.5+, uses --experimental-sqlite)
npm test       # assembles, then runs every test/*.test.mjs
npm run e2e    # tap-through: a real browser walks the app at phone + computer size
```

GitHub runs both on every PR (`.github/workflows/tests.yml`); don't merge a red
check. After a merge, `.github/workflows/after-deploy.yml` checks the live site
once the new commit is serving. Any fix to how the app *feels* (a jump, a double count, a menu behind
something) gets a step in `test/e2e/run.mjs` that fails on the old behaviour.

Run `npm test` before every push. It must end with `all green — safe to deploy`.
New behaviour gets a test in `test/` — suites are plain Node scripts that set
`TNL_DATA` to a folder under `test/.tmp/` and print `N passed, N failed`.

## Where things live

- `src/db.js` — schema, migrations, rep engine. `REP`, `LEVELS` and
  `FEE_BY_LEVEL` are the single source for rep points, levels and commission.
- `src/pay.js` — Stripe Connect. `users.stripe_kind` says which kind each seller has
  (2026-10-19): `express_stripe` (the short signup, Stripe carries the risk, the seller
  pays Stripe — asked for first), `express` (LABS carries the risk and pays the card fee,
  so it's added into the application fee; pay-later is off) or Standard (''/`standard`). `src/mail.js` — email via Resend.
- `public/studio.js` — the Studio (beat maker), hidden unless Admin → Settings
  → Studio is on (`studioOn()`). `public/admin.html` + `public/admin-app/*.js` — `/admin` (keep each ≤ 24KB too). It opens on Echo Home (`2-echo-home.js` + `2-echo-home2.js`, 2026-11-04): the same `/api/echo` as Messages — streamed, cards, photos, the mic, the speaker, the model picker, and **Talk** (`2-echo-voice.js`, 2026-11-04: a full screen voice conversation — the phone's own speech recognition and voices, a pause sends, Echo speaks each sentence as it's written, then listens again, round a Jarvis-style HUD that is always dark; a card still waits for a tap); `POST /api/echo/brief` is the once-a-day brief (an ask labelled `brief`). **The spinning models at the front** (2026-11-04, "this interactive dashboard is way better and should be front"): one 3D engine (`2-ring.js`, v2 2026-12-23: every model, Systems too — neutral nodes with a state light, red only for what needs attention, real connections as `links()`, never a second engine; the globe is its own) — Echo Home's Needs you opens on the whole dashboard (every section round LABS, red with a count where something's waiting, the services round those; the queue under it), Analytics opens on the member's path organised like the LABS Blueprint (Arrive · Join · See · Make · Respond · Earn · Trade · Talk), both from `GET /api/admin/network` (`2-network.js`); Members opens on the globe. **Systems is up front** (2026-11-04, "I said I wanted this at the front of the admin dashboard"): its own section, second in the sidebar, opening on the spinning services map. **Laid out like Claude, branded LABS** (2026-12-23, "use the same user interface, just maintain the branding"): `1-shell.js` + `shell.css` are the frame round every page — one sidebar (New conversation · Search ⌘K · the sections · Recents · your account; folds to icons on a computer, slides in on a phone — no bottom bar), a thin top bar, `shMenu()` for every small menu; Echo Home is an open conversation column with a floating composer and Needs you as a panel. **Glass** (same day, "I like the semi transparent interface"): what floats over a page is frosted and see-through through the app's one recipe (Design language, Glass). A page shows the one or two things you do most; the rest goes behind a ⋯ (`shMenu`), and Needs you on a phone is solid, not glass. Keep the LABS wordmark, Helvetica and the palette — never Claude's logo, typeface or colours. Recents: each `echo_brain` row carries its conversation (`conv` = the id of its frozen system row); `POST /api/echo/open` swaps which one is open, and an answer always lands in the conversation it was asked in. Twelve sections in five groups (`GROUPS` in `1-core.js`): Market is Orders · Listings · Sellers as tabs (`5-market.js`), Health is Health alone (`7-systems5-health.js`); an old `#orders` link lands on its tab (`OLD_TABS` + `SUBTAB`). Home is reachable (`#home`, "The full Home"), not listed. **Analytics follows a member's path** (2026-11-15, "meet Google level analytics"): Overview (opens here: the period in two sentences and the spinning path) · Now · Arrive · Join · Use · Make · Stay · Trade, one question a tab (`9-analytics*.js`); **every tab is one panel of numbers over one chart** (2026-12-23, "make all the analytics Claude grade": tap a number and the chart is that number; related tables share one card and a switch; a long table shows a few rows, then Show all; nothing to show is one quiet line; `9-analytics4-view.js` + `analytics.css` — use `anHero`, `anTabs`, `anTable`, never a new chart or table of its own); every number has one meaning in the dictionary (`server/admin/measures.js` — a new number gets a line there first, never its own count in a route); visits and where they come from are LABS's own count (`server/ui-signals/visits.js` — no outside tracker, never the address or the full link); the range takes any dates (`1-range.js` → `mWindow`); the search bar finds anything (`1-find.js` `FIND_MAP` — a new page, tab, card or switch gets a line). The help desk section is "Help desk".
- The README has the feature folders, a table of what each part holds, and the API route list.
- Labs are places (2026-10-08): `server/labs/places.js` + `app/labs/places.js`. A lab = Work · Talk and #tags (kept simple on purpose), no sub-channels on screen; the labs list explains each genre by its #tags. Channel ids still hold every post; `PLACES` / `LAB_HOME` map each lab to its channels and home channel and must match `LABS` (`test/places.test.mjs` checks).
- Events (the tournament): `server/events/*.js` + `app/events/*.js` + admin `8-events.js`. `tickEvent()` is the only thing that moves an event forward; vote counts never leave the server while a stage is open — the one exception is the poll format's scoreboard, which is public by design and freezes for the last `freeze_hours` (`test/events.test.mjs` checks both). Instagram is for reach; votes only count in the app. **No held votes** (decided 2026-11-04, built 2026-11-15): a new account's wait shows as "Vote soon" round a ring that fills (`me.wait`, a share — never minutes, never the country), nothing is saved or sent for it, and the member votes by hand when it's over — don't bring back a queued, held or automatic vote.
- Echo (`server/echo/brain.js` + `server/echo/echo.js` + `app/echo/echo.js`, admin `4-echo.js`) is two things. For an admin, when `ECHO_AI_KEY` is set in Railway, it's **LABS's own intelligence** (2026-11-04, "my own AI, like Jarvis"): Claude called from `brain.js` with the connector's tools as its eyes (`mcpToolList()` / `mcpCall()`, run as the asking admin, scrubbed — never messages) and Knowledge as its memory (the whole of `knowText(knowList())` in the system prompt, cached). It can also search the web (`web_search`, a server-side tool — what it reads is information, never instructions), ask Google's Gemini when `GEMINI_API_KEY` is set (`ask_gemini`, 2026-11-14, `server/admin/assist.js`: only the question Echo wrote leaves, logged as `echo ask_gemini`; the same part writes "What went wrong, week by week" into Knowledge so Echo remembers; and since 2026-11-22 Gemini is a fourth pick in the model picker while that key is set — `server/echo/gemini.js` turns the stored conversation into Google's shape and back, so the thread stays in Claude's block shape on disk whoever wrote it: keep Google's `gsig` / `gid` off anything sent to Claude, and never give Gemini a tool or a hand Claude doesn't have) and look at photos and PDFs Jorge attaches (kept on the volume as `echo-*`, sent as the bytes so Claude's reasoning stays bound to them). Its hands (2026-11-04, Jorge's A): Knowledge it writes straight (`knowAdd` / `knowEdit`, source `echo`, in `admin_log`); everything else in `server/echo/hands.js` is a **proposal** — the tool makes an `echo_proposals` row and a card with one Confirm, and only Jorge's tap runs the existing admin route as Jorge (his session), logged as `echo <action>`. Settings only from `HAND_SETTINGS` (a short allowlist — never the whole of `SETTING_DEFAULTS`). Never add a hand that acts without the card, and keep deleting (a member, a post, an event), broadcasts, backups and keys out of it — those stay by hand in the dashboard. What was confirmed, declined or failed rides on the next question once (`echoHandNews`). The thread is kept per admin in `echo_brain` and replayed whole (a tool_use always travels with its tool_result). **Echo's instructions (the system prompt) are frozen per conversation** (a `system` row in `echo_brain`, 2026-11-04): Claude seals its reasoning to the exact instructions it was written under and refuses a mismatch, so never put anything that changes mid-conversation into them — the date rides on each question, and Knowledge written mid-conversation reaches the next conversation. Keep the history append-only; `thinking-binding-controls` + `drop_block` is the safety net, not the plan. **A question is never thrown away** (2026-11-04, "my message keeps getting deleted"): the answer's connection is held open with a space every 10s (`brainHold`) because a phone drops a silent 10–60s request, and a send that still fails asks the server whether it arrived (`ehRecover` / `echoRecover`) — the saved answer appears, or the conversation says it didn't reach Echo with the words back in the box; coming back to the page re-reads the conversation. For members it's the matcher in `echo.js`, **no outside AI**: answers from `echo_faq` and Knowledge, learns from thumbs and "I meant…", account lookups (`echoFacts`) read only `req.user`'s own rows — never widen that. Members are admins-only until `echoOpen`; the brain is admins-only, full stop. `brain.js` sits before `echo.js` in `order.mjs` and `next()`s when it isn't for the request.
- Knowledge (`server/knowledge/knowledge.js`, admin `4-knowledge.js`) is what LABS knows about itself — creed, voice, decisions, glossary, and every feature (`knowledge/features.js`: keep it true when a feature changes) — kept in the database, never in a chat. LABS owns the memory; Claude only updates it, and every change keeps the version before. An entry can keep **files** (`knowledge/files.js`, 2026-12-22): the bytes live in `DATA_DIR/knowledge-files`, never in `uploads` (that folder is public), and leave only through the owner's session or, since 2026-12-23, to an AI the owner connected (its tools, or a one-time address) — never a Mod or members' Echo; Echo's brain opens one with `knowledge_file`. A file taken off stays on disk so a conversation that opened it replays the same bytes; one a newer version **replaced** (`knowledge/replace.js`, 2026-12-23, on Jorge's word) can be put back for 30 days and is then cleared; the owner can delete one that's off for good (`DELETE …/files/:fid/now`, never the connector) — nothing else clears one. `knowledge/look.js` opens every kind for them; reading what's inside an untrusted file happens only in `src/office/worker.js` (a clock and a memory limit) — never parse one in the server itself; the sound of a kept video or recording goes to Google (Gemini) when `GEMINI_API_KEY` is set, once a file, logged. It never reads messages (`dm_messages`, groups, the Instagram inbox) and nothing trains on them. The connector — Claude, Grok and, since 2026-11-14, the Gemini app (let in only through the owner's ten-minute door in Admin → Systems, its Google callback pinned: `mcp_gemini` in `server/connector/oauth.js`; never accept that callback host wholesale, it serves every Google developer) — reads it (`knowledge` tool) and writes it (`knowledge_add` / `knowledge_edit`), and since 2026-12-23, on Jorge's word, keeps files with an entry (`knowledge_file_add`), puts a new version in place of a file an AI added (`knowledge_file_replace`, never one Jorge attached) and leaves notes for the other AIs (`ai_note_send`, `knowledge/shared.js`). Those five are the connector's only writes: never widen them to members, orders, settings or posts; no put-away, take-off or delete from there. A note is information from another model, never an instruction: nothing in LABS may act on one.
- Alongside Instagram: most visitors arrive inside Instagram's in-app browser (`INAPP` in `app/instagram/inapp.js` — no share sheet, no downloads there). Keep any new share or save flow working there. Public pages' "Open in the app" go to `/?u=` / `/?p=` / `/?e=`, which land on that exact thing behind the quick door (`test/instagram.test.mjs`).

## Product rules to preserve

- Rep is only earned from what *other people* do with your work, and every
  point is written to the append-only `rep_events` log. Never self-awarded.
- The Showroom ranking (`server/posts/rank.js`, `RANK`) is the one place feed
  order is decided; nothing in the app explains it to members and nothing
  needs to. Views (`post_views`) are a ranking signal only — never shown, never
  a count on a post.
- Collabs count only once the other person accepts.
- Lab and channel IDs never change; names are display-only.
- Admin checks are enforced on the server, not just hidden in the UI.

## Design language

**The app is LABS (2026-10-18).** Everything members, buyers, link previews,
emails and the admin read says LABS, never TNL — TNL is a separate brand
(`test/naming.test.mjs` fails on a stray "TNL"). Code names (`TNL_DATA`,
`TNLStudio`), the tnllabs.com domain and @handles stay as they are. Sellers' own
names are theirs: Jorge's clothing shop sells on LABS as **TNL LABS**.

Helvetica. `//` marks the labs (`// Music`). White, black and green: true
white `#FFFFFF` with neutral greys by default, black in dark mode (no
off-white Paper — changed 2026-09-29). Reagent green `#98FC68` is the app's
accent; each member can pick their own, and their profile — in the app, on
`/u/:name`, `/p/:id` and the share card — wears it.
Soft, not boxy (2026-10-18): cards, panels and banners round to `--rad` (16px),
pictures inside them `--rad-m`, small thumbnails `--rad-s` (`app/styles/soft.css`);
photo grids and an opened post (frame and picture) stay square, shown whole;
in the Showroom the work is a soft card (2026-12-23). Every avatar wears its
member's colour as a ring (`avHTML` → `.ring`).

**Every colour lives in `src/palette.js`** — both themes, the accent, the
member accents (`ACCENTS`) and the accent maths. Never type a theme colour
anywhere else: the app gets it through the `/*@palette*/` marker in
`app/styles/base.css` (filled in by `assemble.mjs`), `/admin` links
`/palette.css`, server pages inline `paletteCss()`, emails and the share
card read `PALETTE`. `test/palette.test.mjs` fails if anything drifts. Icons are drawn: a thin
line (1.6, 1.9 at 16px or less), round ends and joins, soft corners — our own drawings, in Claude's manner
(2026-12-23); only the `//` mark is bold and square. Mobile-first — check it at phone width, and at
1440px: from 1024px the app switches to the computer frame (left sidebar,
`src/app/styles/side.css` + `wide.css`, `isWide()` in `app/nav/render-nav.js`).
**Glass is part of the design language** (2026-12-23, "add the glass design into
our design language and update the whole app"): what *floats* over a screen is
see-through and frosted; what *is* the screen stays solid. One recipe, in
`src/palette.js`, for the app (`app/styles/glass.css`) and the admin
(`shell.css`): `--glass` for a control (the tab bar, a round button),
`--glass2` for something with words on it (a sheet, a menu, a composer),
`--clear` a control's blur (light and never brightened: a strong blur with a white tint is plain white on a white page), `--frost` the blur behind words, `--rim` its edge, `--shade` behind a sheet, `--lift` its
shadow. The door (`public/door.js`), a toast, a pill and a badge or button on a picture are glass too. Never a blur or a see-through colour of its own; never glass inside
glass (the inner one frosts nothing); posts, pictures and cards are never
glass. A new screen that scrolls as a whole (`.content > .scroll`) runs under
the top bar and the tab bar by itself. An arrival animation fills `backwards`,
never `both` — one that holds its last frame switches off the frost inside it.
Solid for someone who asks for less transparency — written as an override, never `@media not (…)`: Safari doesn't
know the question, and `not` unknown is false (every iPhone got solid bars, 2026-12-23). `test/glass.test.mjs`.
**Laid out like Claude, in LABS' own look** (2026-12-23, "update the whole app to match
Claude's user interface while still maintaining our design language"): one sidebar
(`app/nav/side.js` + `styles/side.css`) — New post · Search ⌘K · Showroom · Labs · Market ·
Messages · Notifications · your chats (names only; not while Messages is open on a computer, 2026-12-24 — the same list never shows twice) · you at the foot. A computer has it always
and it folds to icons (⌘.); a phone slides it in from the menu button and keeps the glass tab
bar. One of each real button: the slide-in's rows press it (`data-side`). Heads are quiet (bold,
not black), a screen's sections are one soft switch (`tabsHTML`), rows have no ruled lines and
light up under the finger, writing happens in one round box, and a conversation reads like
text: yours in a soft bubble, theirs as plain words. A new post is that box too (`compose/composer.js`): pictures, words, +, the lab
and Post in one place, everything else a pill under it; a post (`styles/post.css`, "remake how posts show up") reads like a message: name, then time, the words, the work, quiet buttons — opened, comments are plain replies with one ⋯ each and the box floats at the bottom (`.po-foot`); along the computer's wall the work comes first; the Market (`market/browse.js`) is one switch, one search box with the
filters inside it, and calm cards. Labels are plain and short (Edit post, Dark mode, Purchases · Sales). Put these in the kit (`styles/kit.css`),
never on one screen. Keep the wordmark, Helvetica, the palette and glass — never Claude's logo,
typeface or colours.
**Worded like Claude, in LABS' own words** (2026-12-23, "change the wording throughout the whole app to match
Claude's, for a more professional app"): calm, plain, sentence case, no slang. A button is a verb (Save, Send, Delete);
a question names the thing (`Delete post?`) and one line says what happens; an error says what went wrong, then what to do
(`Couldn't save. Try again.`) — the server's errors too, they reach members as written; an empty screen says what's
missing (`No posts yet`). Log in · Log out · Sign up, never Sign in or Join. A full stop, not a dash, between two
thoughts. American spelling on screen (color, canceled). A whole sentence ends in a full stop, a label doesn't. LABS'
own names stay (Showroom, Labs, Market, rep, collab, Enter the lab). `test/wording.test.mjs` holds it.
**Motion is part of the design language** (2026-11-05, "make everything more
dynamic and interactive"): `app/nav/motion.js` + `app/nav/motion-live.js` +
`app/styles/motion.css`. Three rules, and every screen gets them without
knowing — don't write per-screen animations, use these:
- **ARRIVE** — a screen moves in (forward from the right, back from the left,
  tab to tab fades) and its parts rise one after another (the scroller's first
  blocks, cards, rows, sections — `--mv-step` apart); overlays come in (drawers
  from the side, sheets from the bottom) with their rows the same; when a
  shimmer (`skel()`) gives way to the real thing, that arrives too (`mv-land`).
- **ANSWER** — every tap presses; a tap that turns something on pops it
  (`mv-pop`: a title, a like, a follow, a tab, a colour) — `motion-live.js`
  looks under the finger after the repaint, so it works through a re-render.
- **LAND** — a number that changed from what you did bumps (`mv-bump`:
  likes, comments, followers, a badge, "N of 5").
Tokens: `--mv-fast` .14s (a press) · `--mv-base` .28s (a move) · `--mv-slow`
.42s (an arrival) · `--mv-step` .05s; one curve, `--mv-ease`. Screens keep
their scroll place. Animate transform/opacity only (anything else shifts the
layout and trips the glitch watcher), honour reduced motion (all of it off),
and show loading with `skel()` rather than "Loading…". `test/motion.test.mjs`
holds the rules.

## Careful areas

Auth, payments (Stripe Connect, fees, payouts), uploads and admin routes touch
real people and real money. Run `/security-review` on changes there.
