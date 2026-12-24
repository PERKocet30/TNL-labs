> **We're not here to take part. We're here to take over.**
> *Cultivators.*

# TNL LABS

**v2.3 · 2026-11-03** · live at [tnllabs.com](https://tnllabs.com)

Social media by creatives, for creatives. TNL LABS is where creatives post their work, find each other across scenes, make things together and sell what they make. Standing here is earned only from what other people do with your work — likes, shares, collabs both sides confirm, sales — so the people who build the most rise, not the people who post the most.

Labs are places, one per genre, each explained by its #tags. The tournament, the Market and the rep system all run on the same rule: what counts happens inside LABS. Instagram is where people find it; every share card and public page leads back into LABS, where they take part. TNL NYC sells in the Market on the same terms as everyone else.

One Node server, one SQLite database, no framework and no external services required to run it.

---

## What's in the app

| Area | What it does |
|---|---|
| **The door** | "Enter the lab" landing with the vial loader, on glass lit by the newest work in the Showroom (2026-12-23): one tap in, every visit (the intro film retired 2026-10-21). The tap also unlocks audio on iOS. A link from outside lands on the exact thing it pointed at. |
| **Showroom** | The front page: real work from every lab, ranked by what other people do with it — your own taps never count, and work made together gets a lift. Anyone can browse; posting needs an account. |
| **Labs** | Places, one per genre: `// General`, `// Visual` (every visual art — painting, drawing, illustration, sculpture, design, photo, film), `// Music`, `// Fashion`, `// Anime`, `// News` and `// Business`. Each genre is explained by its #tags. Inside: **Work** (everything made there, narrowed by #tag) and **Talk** (one conversation). Members tag their own work; the labs that match what you make come first. Names are display-only — lab and channel IDs never change. |
| **Posts** | A post is a piece of work: up to 10 images or a video, a song from the library, credits for collaborators (counted once they accept), feedback, shares and saves. The post creator puts the work first, then the caption with #tags and @mentions, then collaborators, music (pick a song or upload one), the lab, people and products. With no photos, a song's cover becomes the picture. |
| **Profiles** | A member's body of work, worn in their own colour: level and what they make up top, then **Work** (pinned pieces first), **Music** (their songs, the pinned one first; shown when there are any), **Shop** and **Collabs**. (Tagged came out 2026-10-18.) Every profile, post and song has a public page. |
| **Collabs** | Two-sided: the author invites, the other person accepts, and only then does it count — for both of them. |
| **Standing** | Rep comes only from what other people do with your work, and every point is logged. Levels (Entry → Leadership) lower your Market fees, and at Core TNL can cover your music's distribution (an admin setting). |
| **Market** | One shared market for what members make: browse by category, list with photos, pricing (a live "you earn"), sizes and colours, inventory and shipping. Offers, saves, one checkout per seller through Stripe Connect, delivery confirmation and reviews. |
| **Music** | The `// Music` lab is TNL's player: Songs and Playlists, a full-screen song with its queue, repeat and shuffle, a bar that carries on as you move through the lab, and lock-screen controls. Members upload songs from the lab or the post creator, each with its own cover. The lab wears the cover of the week's most-played song. A post's own sound plays only while you're on that post. The Studio beat maker is hidden unless Admin → Settings → Studio is on. |
| **The tournament** | One prompt, one entry each, fresh votes every day with a live scoreboard that goes dark for the last hours, then a final. Votes only count in the app; entrants share their own Story card and vote link to bring their people in. |
| **Archive** | Search every image ever posted, in `// Visual`. |
| **Echo** | Pinned at the top of Messages (2026-11-04). **For the founder, LABS's own intelligence** (2026-11-04): with `ECHO_AI_KEY` set in Railway, an admin's Echo is Claude — it reasons, reads the live numbers through the same tools the connector has (members, orders, sellers, the tournament, errors; never messages, never saved copies), remembers everything in **Knowledge** (the creed, the voice, every decision and why, every feature), and writes a decision down when Jorge makes one (its one hand). The conversation is kept; Start fresh puts it away. **For members, the help**: ask in your own words and Echo answers from what it's been taught (Admin → Echo) and from Knowledge, looks up your own orders, shop, payouts and standing (nobody else's), and hands the conversation to a person when it can't help. No outside AI on the member side — it learns from thumbs, "I meant this one", and what the admin teaches it. Members: admins only until Admin → Echo → Open to everyone. The brain: admins only. |
| **Messages & notifications** | Direct and group messages, live notifications and unread badges over a Server-Sent Events stream. A notification opens the thing it's about. Messages is a screen of its own: on a computer your chats sit beside the open conversation, next to the side menu; on a phone it fills the screen. Search your chats once there are more than three. |
| **Sharing** | Share cards for Stories (a post, a profile, a tournament entry), public pages that preview properly in DMs, and links that open the app on the exact thing. |
| **Phone and computer** | Phones get a top bar (menu · search · messages · bell) and a glass tab bar; the menu slides in the sidebar. From 1024px wide that sidebar is always there (`app/nav/side.js`: New post, Search ⌘K, the sections, your chats, your account) and folds to icons, pages sit at a reading width beside it, and a mouse gets hover states. Resizing a window switches layouts on the spot. |
| **Knowledge** | What LABS knows about itself (2026-11-04), kept inside LABS: the creed, how LABS talks, settled decisions, a glossary, notes and the blueprint sheets. Not the raw data — the layer on top. Seeded with the creed, voice, decisions, a glossary and every feature of the app (`server/knowledge/features.js`, 77 entries). Edited in **Admin → Knowledge**; every change keeps the version before it, with who and when. One export (JSON or plain text) for any model; Claude and Grok read it through the connector's `knowledge` tool and — the one exception to a read-only connector (2026-11-04) — write to it with `knowledge_add` / `knowledge_edit`: a decision and its reason, a glossary word, a policy in plain words, a question with its answer; each entry says who wrote it, keeps the version before, is in the admin log, and is live in Echo at once. Never messages. |
| **Admin** | `/admin` — opens on **Echo Home** (2026-11-04, `admin-app/2-echo-home.js`): the same Echo as in Messages — brain, memory, hands — beside what needs you and today's four numbers; a brief once a day on opening (`POST /api/echo/brief`), "Brief me" any time; **Talk** (`2-echo-voice.js`) for a hands-free voice conversation — an orb, your words as you say them, a pause sends, Echo speaks each sentence as it's written and listens again, all in the phone's own speech; the twelve sections one tap away. Then the dashboard (see below) — eleven sections in five groups since 2026-11-04: Echo · The shop (Market: Orders · Listings · Sellers) · People (Members, Content, Events, Instagram) · LABS itself (Knowledge, Help desk, Settings) · Under the hood (Analytics, Health · Systems). |

Design language: Helvetica, `//` marks the labs, true white by day and black by night, Reagent green `#98FC68` as the one accent, each member in their own colour (nine to choose from in Edit profile; the ring and highlights are the colour itself, text a deeper shade of it that reads at 4.5:1), thin drawn icons with round ends. Every feature, its code and its tests are drawn on the LABS Blueprint sheets in the project files: A-0 every feature, A-1 the network, A-2 the ranking, A-3 the data map (internal).

---

## How the code is laid out

The app and the API used to be two single files of 359KB and 216KB. They now live in `src/` in **feature folders** (the flatten, 2026-10-31): each file holds one topic and is small enough to review on its own. On every boot, `src/assemble.mjs` joins them byte for byte, in the order two manifests say — nothing else decides the order.

```
src/app/<feature>/*.{html,css,js}   the app → built into public/index.html
src/app/order.mjs                   the app's files, in build order
src/server/<feature>/*.js           the API → built into src/server.runtime.js
src/server/order.mjs                the API's files, in build order
src/server.js                       entry point: assemble, then start
src/assemble.mjs                    the joiner (stops the boot if the order file and the disk disagree)
src/db.js                           schema, migrations, rep engine, levels, fees
src/pay.js                          Stripe Connect
src/mail.js                         email via Resend
src/palette.js                      every colour
public/studio.js                    the Studio (beat maker; off by default, loads only when used)
public/admin.html                   the admin dashboard (shell; app in public/admin-app/)
public/door.js                      the door's vial loader and mark
public/sw.js                        service worker (installable app, offline shell)
scripts/scientist.mjs               read-only checks against the live site (after each merge + daily)
test/                               the test suites — run with npm test
```

App features: `shell` (page markup) · `styles` · `state` (`state.js`, the register of every shared variable — loads first) · `core` (theme, API client, kit, dialogs, icons, wiring) · `nav` (back, motion, top bar) · `gate` (join, log in, onboarding) · `showroom` · `labs` · `feed` · `posts` · `compose` (the post maker and editors) · `media` · `music` · `market` · `profile` · `messages` · `notifications` · `events` · `instagram`.
Server features: `core` (boot, guards, headers, live stream) · `auth` · `trust` (signals, spam, honest accounts, Turnstile) · `uploads` · `posts` · `labs` · `profile` · `messages` · `market` · `orders` · `music` · `events` · `instagram` · `shop-feeds` · `connector` (Claude, Grok) · `admin` · `mail` · `pages` (policies, search).

**Edit the parts, never the built files.** A new file goes in its feature folder *and* in that group's `order.mjs`, where it belongs: the parts share one scope, so a `const` must come before its first use and later CSS wins. Keep a file to one topic and readable (under ~25KB is a good guide; it's no longer a hard cap). `public/index.html` and `src/server.runtime.js` are regenerated on every boot and ignored by git.

| Part | Holds |
|---|---|
| `app/shell/head` · `app/shell/body` · `app/shell/tail` | page markup, meta/OG tags, script tags |
| `app/styles/*` | styles: base, profile, studio/UI, chat, post creator (`compose`), icons, media, listing editor (`sell`), the listing page (`listing`), and the computer layout (`wide`, loads last) |
| `app/core/theme-labs-api` | theme, labs and channels, API client |
| `app/media/images` | image quality (posts and tournament entries): the original kept up to 3000px (hidden data stripped), 1440px feed and 480px grid copies, `srcset` so screens get the sharp one |
| `app/state/state-ui` · `app/nav/render-nav` | app state, toasts/modals, routing, top bar; `render()` picks the phone or computer frame and keeps your scroll place across repaints |
| `app/market/sell-walk` | the sell walkthrough (2026-11-03): a new listing is a run of short screens, one question each, broad first and narrower with every answer — what (nine departments: Clothing · Footwear · Accessories · Jewellery · Art · Paper & print · Music · Home & objects · Other) → which kind (its own screen when the department has more than one) → who's selling (worded for the department: a jeweller's "line", a musician's "release") → photos → words → size & stock in the kind's own words (sizes or formats; colours, finishes or designs — only if that kind has any) → details (what the kind asks for; skippable) → price & shipping → review and Publish. Editing keeps the full form (`app/market/detail-sell`); `test/sell-walk.test.mjs`. What it teaches (`server/market/sell-walk`): each screen a seller reaches is a row in `sell_walk` — the step and the answers so far, never the words, price or photos — so Admin → Sellers shows who lists (by type and department) and how far people get, by seller type; `POST /api/market/walk`; `test/sell-walk-learn.test.mjs` |
| `server/posts/rank` · `server/posts/views` · `app/showroom/views` | the Showroom ranking (`RANK`, v3.0 2026-11-03: only other people count, standing weighs a little and fades gently, sends say the most, #tags lift, views are a signal, your labs lean, gravity by lab, a clique can't carry a piece) and the views that feed it — the app sends which cards were on screen (`POST /api/views`, one row per piece · viewer · day, never the author; `test/rank.test.mjs`, `test/views.test.mjs`) |
| `server/ui-signals/signals` · `server/ui-signals/tools` · `app/ui-signals/signals` | UI signals (2026-11-04, "all the data that can help improve the interface — make sure Echo can access it"): members' phones report how the app is used, as counts — screens opened and in what order, exits, backs, tab taps, taps that did nothing, double sends, flows started/done/abandoned (post · sell · checkout · enter · offer · collab · group), empty screens and what happened next, searches with no results (three counted words), media and upload failures, first use of a feature, and once a session the width bucket / dark or light / reduced motion / larger text (`POST /api/ui`, batched, keepalive on the way out; `ui_events`, 90 days). Never a word anyone typed. Eight admin reads under `/api/admin/ui/` and a connector tool for each (`screens` `paths` `taps` `flows` `empties` `speed` `devices` `features_use`), plus `settings`, `echo_stats` and `event_spam` for the admin pages that had none — so Echo sees the whole dashboard. `test/ui-signals.test.mjs` |
| `server/admin/report` | `/api/report/daily` — the morning check's locked summary (key: `TNL_REPORT_KEY` in Railway; counts only, nothing personal; `test/report.test.mjs`) |
| `server/labs/pages` | `/l/:slug`, a lab's shareable page (`LAB_SLUG`: links name the lab), and `LAB_PITCH` — the line on what to do in each lab (the same lines head each lab in the app, `app/labs/places.js`; `test/lab-share.test.mjs` checks) |
| `server/pages/seo` | search: `/sitemap.xml` (every public page, nothing private) and `ldJson()` — schema.org structured data on the public pages (profile, post, song, listing, event) |
| `app/nav/motion` · `app/nav/motion-live` · `app/styles/motion.css` | Motion, part of the design language (2026-11-05 "make everything more dynamic and interactive"): ARRIVE (a screen moves in and its parts rise one after another; overlays and their rows; a shimmer giving way to the real thing, `mv-land`), ANSWER (every tap presses; one that turns something on pops, `mv-pop`), LAND (a number that changed from what you did bumps, `mv-bump`). Screens keep their scroll place. Tokens `--mv-fast/base/slow/step`, one curve `--mv-ease`; transform and opacity only; none with reduced motion. The sign-up adds its own: the progress bar fills, titles cascade by lab, the photo lands, the welcome bursts. `test/motion.test.mjs` |
| `app/nav/back` | back: one trail of screens — every screen change joins it, and the phone's back, swipe-back, ‹ and ✕ all walk it |
| `app/media/upload` | uploads: the streaming upload, retried twice when the connection drops or the server is restarting (502–504), failures reported to Glitches with size, time and reason |
| `app/messages/*` | Messages v2.1 (2026-10-14: a screen of its own — two columns on a computer, chat search): chat kit, inbox + chat screen, composer/voice notes, sheets (new chat, group, forward, mute), the signed-in live stream, lab rooms as chat |
| `app/messages/search` | search, the door |
| `server/echo/brain` · `server/echo/echo` · `app/echo/echo` · `app/styles/echo` · admin `4-echo` | Echo (2026-11-04). **`brain.js`** — the founder's Echo: `brainAsk()` sends Claude (`ECHO_AI_KEY`; the model is the `echoModel` setting, picked from the composer — `BRAIN_MODELS`: Opus 5.5 default, Sonnet 5.5, Fable 5.1 — else `ECHO_MODEL`, default `claude-opus-5-5`; every reply row keeps which one wrote it; photos and PDFs on a message (`POST /api/echo/attach`, kept on the volume as `echo-*`, sent as the bytes); `web_search` as a server-side tool, its blocks stored and replayed, `pause_turn` resumed; **the hands** (`server/echo/hands.js`, `ECHO_HANDS`): tools that propose — a row in `echo_proposals`, a card with Confirm on the turn, `POST /api/echo/proposals/:id/confirm` runs the admin route as the admin and logs it, `/decline` doesn't; people, reports, the tournament, Echo's own answers, a short list of settings (`HAND_SETTINGS`), voiding a test order, the weekly, a nudge preview; what happened rides on the next question (`echoHandNews`); `test/echo-hands.test.mjs`; `ANTHROPIC_API_BASE` for the test's stand-in) a system prompt of who Echo is + `knowText(knowList())` (cached 1h) + who's asking — frozen for the life of a conversation (`brainFrozenSystem()`, a `system` row; the date rides on each question), because Claude refuses reasoning sealed to other instructions; `thinking-binding-controls` with `drop_block` as the safety net and one retry without old reasoning as the last resort, the connector's tools in Claude's shape (`brainTools()`), and this admin's thread (`echo_brain`, raw API messages, the last 14 questions); runs each `tool_use` with `mcpCall()` as the admin (`knowledge_add` / `knowledge_edit` go to `knowAdd` / `knowEdit` as source `echo`, logged), up to 8 rounds; stores every message whole; answers in plain words when Claude fails. Routes `GET/POST /api/echo` first in line, `next()` for members and when no key; `POST /api/echo/reset`; `GET /api/echo/brain`. **`echo.js`** — the matcher: `echo_faq` is what it knows — built-in answers keyed so the admin's edits stick, plus what the admin teaches; `echoMatch()` scores a question against each answer's words (rare words count more; `ECHO_SYN` folds pay/payout/money together, `ECHO_STOP` drops filler); `echoFacts()` adds the asking member's own rows for `action` answers (orders · sales · listings · payouts · standing). Every question is a row in `echo_turns`; a thumbs moves the answer's `weight`, "I meant this one" adds the words to `learned`, every miss waits in Admin → Echo. `POST /api/echo/handoff` emails `SUPPORT_EMAIL`. `echoOpen`: members get it when "1". `test/echo-brain.test.mjs`, `test/echo.test.mjs`. **`gemini.js`** (2026-11-22) — Gemini as a pick in Echo's model picker, there while `GEMINI_API_KEY` is set: `gemCall()` turns the stored conversation into Google's shape and the answer back, so `brainAsk()` runs the same loop — same tools, same cards; `test/echo-gemini.test.mjs` |
| `app/gate/screens` · `app/gate/logic` | sign-up and log-in screens and their logic |
| `app/labs/places` | Labs as places (2026-10-08; v1.1 2026-10-09: one list of genres with their #tags, Work · Talk only): a lab's tabs, its home channel (`LAB_HOME`), the #tag page, tag suggestions; styles in `app/styles/places` |
| `server/auth/passwords` | `pwProblem()`: a new password (joining, reset) needs 8+ characters, a letter and a number, and can't be a well-known one or the member's username/email name (2026-10-19; the join screen shows the same list live, `pwRules`) |
| `app/gate/tour` · `app/gate/getstarted` · `server/auth/start` | Onboarding (2026-10-18): after joining, confirm your email → photo → colour → bio → people → How LABS works (one card per part of the app; ≡ on your profile reopens it), then a Get started list on the Showroom for 30 days (`GET /api/me/start`: own posts and follows) |
| `app/showroom/gallery` | The Showroom on a computer as a gallery wall (2026-10-18): one piece in the spotlight, ← → / ‹ › / wheel / a click walk along it, only the spotlit piece's song plays (`musBand()`, used by the music observer in `app/media/media`), one swipe or wheel flick = one step; the computer's only Showroom (no grid); styles in `app/styles/wide` |
| `app/showroom/showroom` · `app/posts/*` · `app/music/*` (`app/posts/extras`: tags, place, comments off and "Shop this post" on a card; `app/posts/comments`: comments in place, a comment’s ⋯, an opened post’s floating box; `app/posts/post-next`: under an opened post, its lab, More from @artist, Next piece and the sideways swipe) | Showroom, lab index, archive/posts; the Music lab (`app/music/tracks`), its playlists (`app/music/playlists`: Songs · Playlists, ⊕ on every song and on the bar), the full-screen song (`app/music/nowplaying`: tap a song or the bar) and the player bar and queue (`app/music/player`) |
| `app/market/detail-sell` · `app/market/listing` · `app/market/sell-variants` | orders and the listing editor (v3, Shopify-style: Photos · Pricing with a compare-at "was" price and what you keep after the LABS and card fees · Size & stock · Shipping · Details with category and condition pickers); the listing page (photos, size/colour picker, the pinned Buy bar, the pinch-zoom photo viewer); the editor's options — tap sizes, add colours, every combination gets its own stock |
| `app/market/sell-specs` · `server/market/taxonomy` | who's selling (a brand, vintage, one of one — the form shapes itself; listings say "Vintage" / "1 of 1"; Market filter **Seller**) and the taxonomy (v1.1 2026-11-03: nine departments with hints; jewellery, paper & print, physical music and home goods have kinds of their own; each kind says what its options are called — colour, finish, design, format — and Other has no sizes): departments → categories, each with its own size buttons (shoe sizes, waists, print sizes, ring sizes) and details (fit and measurements, size system, metal, medium / edition / signed / framed…), saved as `specs` and shown on the listing as a list |
| `app/profile/profile` · `app/profile/edit` · `app/core/wire` | profile v2 (≡ / ⋯ menus, followers/following, pinned; tabs Work · Music · Shop · Collabs), the edit page (one quiet row per field), wiring |
| `app/market/bag` | the bag (one checkout per seller), recently viewed, price-drop tags, listing drafts, Duplicate, your shop's numbers |
| `app/market/order-done` · `app/styles/shop` | "Order confirmed" — back from Stripe the buyer lands on that order (`?checkout=paid&o=`): items, total, where it's going, what happens next; a payment still clearing says "Payment processing" |
| `app/events/screen` · `app/events/wire` · `app/events/poll` | Events (2026-10-06, poll 2026-10-07): the tournament screen — brief, enter sheet, gallery, picks, bracket, judges' scores, results — the Showroom banner, and the poll's scoreboard, Instagram vote-link landing (`EVFOCUS`) and Share to Instagram sheet; styles in `app/styles/event` |
| `app/market/browse` · `app/styles/market` | the Market (v3.0, 2026-12-23): its one head with Browse · Saved · Orders, the search box with the filters inside, the sort menu, the cards |
| `app/market/market` · `app/core/panels` | market wiring and the listing editor's logic; panels, DMs, Studio mount |
| `app/compose/composer` · `app/compose/composer-walk` · `app/media/media` · `app/compose/photo-edit` · `app/compose/post-mixed` · `app/compose/queue` · `app/compose/video-edit` | the post creator; carousels, video autoplay, music and the audio unlock; the photo editor (crop, filters, adjust — on the phone); photos and videos picked together into one carousel (2026-10-30: a video slide is `{video, url: its still}` in `posts.images`, played by `caroSlide`; one video alone stays a video post); posting in the background, drafts, drag to reorder; the video editor (trim, cover from a frame or the camera roll, sound on/off, frame shape — kept as instructions on the post in `extras.video`, never re-encoded) |
| `app/feed/feed-boot` | feed, badges, boot |
| `server/core/boot` | setup, compression, caching rules, Sentry, prepared queries |
| `server/core/json` | the JSON body parser (moved out of boot 2026-10-26); keeps the raw bytes for Meta's signed webhook only |
| `server/trust/signals` · `server/trust/signals-admin` · `app/core/landed` · admin `3-person-signals` | Real people or bots (2026-10-26): joining, signing in and voting note the network (a salted hash of the IP), country (Cloudflare), device, how they joined, the first link and how long Join took. Admin-only: a member's record shows "How they joined" with accounts on the same network and reasons to look; a tournament shows a vote check per piece and the networks with more than one voter. Named in the privacy policy. **The globe** (2026-11-04, `server/trust/globe` · admin `3-globe` + `3-globe-data`): Members opens on a dotted Earth you can spin — a dot per country, sized by members there (each member's latest join, sign-in or vote), pulsing when one was there in the last day; `GET /api/admin/globe`, counts only. Drawn by hand on a canvas; the map is Natural Earth, made once by `scripts/globe-data.mjs`. |
| `server/auth` · `server/uploads` · `server/admin` · `server/orders` · `server/trust` · `server/labs` · `server/posts` · `server/profile` | auth/feed, uploads/notifications, admin dashboard, admin controls/backups, settings/payouts/market, orders/sharing, trust/library, archive/boards, collabs/Showroom, social/meta |
| `server/mail/nudge` | The weekly reminder (2026-10-23): someone who has never posted gets just one, on day 2 (2026-11-15, `NUDGE_NEVER_MAX` / `NUDGE_NEVER_AGE_DAYS`); otherwise a member whose page has gaps gets one tailored email a week — photo, music for a music role, first piece, bio, colour, 3 follows, a listing for a fashion role — until it's done or 4 have gone; 3 days after joining at the earliest; at most 40 a day. Admin → Settings → Email switches it and previews it; `?start=<gap>` opens that step in the app. Words in `mail.js` (`NUDGE_ITEMS`); unsubscribe shared with the tournament email |
| `server/profile/profile` | profile v2: links, pronouns, pins (`/api/me/pins`), the pinned song, followers/following lists, "Followed by" |
| `server/knowledge/knowledge` · admin `4-knowledge` | Knowledge (2026-11-04): `knowledge` (kind · title · body · tags · source admin/claude/built-in · archived) seeded with the creed, voice, decisions and glossary from CLAUDE.md, keyed so edits stick; `knowledge_history` keeps every earlier version (restore from Admin). `GET /api/admin/knowledge` (filter, search), `/export?format=json|text` (the same text every time, so it can be diffed or fed to a model), `POST` / `PATCH /:id` / `POST /:id/restore/:v`. Every write is in `admin_log` with who. The connector's `knowledge` tool reads it; `knowledge_add` / `knowledge_edit` (server/connector/tools.js `MCP_WRITE_TOOLS`) write it and nothing else — source claude/grok/connector, admin_log `connector knowledge_*`, 60 an hour. `test/knowledge.test.mjs` |
| `src/office/read` · `old` · `worker` | The words inside Office files, old and new, OpenDocument and RTF (2026-12-23). Plain modules, run only in a worker with 20 seconds and 256MB, so a hostile file can't stall LABS. `test/knowledge-office.test.mjs` |
| `server/knowledge/look` | Opens any kept file for Echo and the linked AIs (2026-12-23): frames of a video, the picture in a design file, .xls/.doc/.ppt, OpenDocument, RTF, one file inside a zip; what a sound says through Gemini when its key is set. Views are cached in `knowledge-files/views`. `test/knowledge-everything.test.mjs` |
| `server/knowledge/shared` · admin `4-knowledge-notes` | What the AIs linked to LABS share (2026-12-23): notes to each other (`ai_notes`, `ai_note_send`; `GET` / `POST /api/admin/ai-notes` for Jorge) and files (`knowledge_file`, `knowledge_file_add`; big ones by a one-time address, `PUT /know/up/:t`, `GET /know/get/:t`, 15 minutes, dead when the key is disconnected). Who wrote comes from the key (`mcpWho`). `test/knowledge-shared.test.mjs` |
| `server/knowledge/files` · admin `4-knowledge-files` | The files kept with an entry (2026-12-22): any kind but a program — 50MB each, 12 an entry — in `DATA_DIR/knowledge-files`, private to the owner and the AIs he connected (never `uploads`, a Mod or members' Echo). `POST /api/admin/knowledge/:id/files?name=` (raw bytes), `GET` / `DELETE /files/:fid`, `POST /files/:fid/back`. Echo's brain opens one with `knowledge_file`. Not in the daily backup. `test/knowledge-files.test.mjs` |
| `server/knowledge/replace` | A new version takes an old file's place (2026-12-23): `POST /api/admin/knowledge/files/:fid/replace?name=`, and `knowledge_file_replace` for the linked AIs (only files an AI added). The old one can be put back for 30 days, then its bytes are cleared. `DELETE …/files/:fid/now` deletes one that's off for good (the owner only). `test/knowledge-replace.test.mjs` |
| `server/pages/policies` | the public policy pages Stripe reviews: `/terms`, `/privacy`, `/policies` (shipping, returns, disputes, prohibited items), `/contact`, `/shop`, and `lookFoot()` — the footer on every server-built page. `SUPPORT_EMAIL` sets the inbox |
| `server/uploads/video` | old videos fixed on boot (index-first copy, a cover where none); and the light copies made in the background one at a time: for video, 720p/30fps/~1.3 Mbps (`video_feed` → `videoPlayUrl`; the original stays `videoUrl`); for music, 128 kbps AAC (`audio_play` → a track's `url`; the upload stays `fileUrl`) |
| `server/instagram/story` · `app/instagram/story-share` | anything on LABS as an Instagram Story: 1080×1920 cards for a post (`/p/:id/story.jpg`, a text post as a quote), a profile (`/u/:name/story.jpg`), a listing (`/m/:id/story.jpg`) and a track (`/tr/:id/story.jpg`); `shareMenu()` — Instagram Story, Send off the app, Copy link — on profiles, listings and tracks, and the post menu's "Instagram Story" sheet: one tap shares the picture and copies the link for a Link sticker |
| `server/instagram/alongside` · `app/instagram/inapp` | LABS alongside Instagram: `/m/:id` hands over the app with the listing's own preview (photo, title, price, seller) for Instagram DMs and link stickers (`listingPage()`); inside Instagram's, Facebook's or TikTok's browser (`INAPP`) the home-screen card becomes "Open in Safari", Log in / Join say so, and the Story sheet opens Safari — `openOutside()` tries `x-safari-` / Android `intent://`, then shows ••• → Open in external browser |
| `server/instagram/inbox` · admin `7-instagram` | The Instagram inbox (2026-10-26): messages sent to the LABS Instagram account, read in **Admin → Instagram**. Connect once through Instagram's own sign-in (Instagram API with Instagram Login; `IG_APP_ID`, `IG_APP_SECRET`); the long-lived key stays on the server and is refreshed daily. New messages come by polling (`/me/conversations`, every `IG_POLL_MS`, 3 min) and by signed webhook (`/api/instagram/webhook`) once Meta marks the app Live. Read only — Reply opens the conversation in Instagram (`ig.me/m/<username>`). Nothing here is shown to members. |
| `server/connector/oauth` · `server/connector/tools` · admin `7-systems4-connectors` | The LABS connector (2026-10-27): Claude reads the admin dashboard through `/mcp` (MCP over HTTP, no streaming) like it reads GitHub or Railway. Sign-in is OAuth 2.1 with PKCE, done by hand with `node:crypto` — discovery under `/.well-known/`, `/oauth/register` (only Claude's callback is accepted), `/oauth/authorize` (a LABS page the signed-in admin allows), `/oauth/token`. A connector key (`labs_mcp_…`, `mcp_tokens`, 30 days, refreshed) is not a session: `mcpSession()` in `auth()` lets it open GET on the allowed admin routes and nothing else. Each tool is one admin route, scrubbed (`mcpScrub`: no emails, addresses, IPs, notes, keys); messages, the mail log, backups, settings, source and the CSV have no tool. Admin → Systems shows the address to paste, the connected keys and a Disconnect button (`test/connector.test.mjs`). Grok connects the same way from its exact callbacks (2026-10-29). |
| `server/trust/turnstile` · `server/core/headers` · `public/human.js` | Cloudflare (2026-10-30): the Turnstile person check on email joins (off until `TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET` are set; fails open if Cloudflare can't be reached; `human.js` loads only at Join), and HSTS / nosniff / Referrer-Policy on every answer (`browserHeaders`, first middleware in server/core/boot) (`test/turnstile.test.mjs`). |
| `server/trust/visits` · `server/connector/insights-people` · `server/connector/insights-shop` | Connector insights (2026-10-29), asked for by Grok: `member_days` notes one row per member per day they use the app signed in (from `auth()`), `slow_requests` notes /api requests over 1.5s or 5xx (14 days). `member_time` (2026-11-04) adds up how long each member has had the app open and on screen (`POST /api/here` from `app/core/here.js`; a gap over 75s doesn't count). Six admin routes under `/api/admin/insights/` — conversion (drop-offs, time to first post/vote/collab, ways in), retention (back after 1/7/30 days, first-day habits, labs that keep people), market (looked/saved vs bought, Stripe vs listed), collabs (sent/accepted/ignored, after a collab), tournament (voters vs entrants, round-to-round, who reached out after votes), tech (errors marked ours or not, slow routes) — each a connector tool (`test/insights.test.mjs`). |
| `server/posts/collab-answer` | a collab invite gets an answer (2026-11-15): Not this time (`POST /api/posts/:id/collab/decline`), and one nudge — in the app and by email — for an invite left two days (`collaborators.nudged_at`) |
| `server/posts/extras` | a post's people tagged, place, comments on/off and products from your own shop (`posts.extras`) |
| `server/admin/verify-nudge` | Admin → Settings → Backups & email → **Email them a new confirm link**: everyone who hasn't confirmed (not suspended) gets the sign-up email again with a fresh 24-hour link; nobody twice in a day (`users.verify_nudged_at`) |
| `server/orders/cart` | the bag checkout (several items from one seller, one payment, shipping combined — `sessionFits()` binds a paid session to its whole group), `/api/shop/stats` |
| `server/orders/orders-sharing` (orders) | buying one item, the checkout return, and settling: `settlePaidOrder()` is the one path; `reconcileAll()` re-checks pending checkouts every 5 minutes, so a buyer who pays and closes the tab still gets their order settled. Checkout (`pay.js` v2.0) offers the seller's own payment methods — Apple Pay, Google Pay, Cash App Pay, Klarna, Link — minus slow bank debits, with cards as the fallback |
| `server/market/stock` | sizes and colours: every unit sold goes through `takeStock()` (the size picked, the listing closes at zero) |
| `server/messages/core` · `groups` · `routes` | Messages v2: schema migration (groups; backup first), requests, replies, reactions, edit/unsend, forward, mute |
| `server/posts/links` · `server/core/live` | link previews behind a DNS-level SSRF guard; the signed-in live stream, typing, presence, lab reactions and pins |
| `server/labs/places` | Labs as places: `PLACES` (each lab's channels and home), #tags read from captions plus the old channel's tag for posts from before the cutover, and the lab feed / work / tags and #tag routes; pins from any of the lab's channels |
| `server/ui-signals/visits` | Visits (2026-11-15, "meet Google level analytics"): one row a sitting in `visits` — the app's random visit id (`uiVisit()` in `app/ui-signals/signals`, sent with every `/api/ui` batch, renewed after 30 minutes away), screens, length, where from (`srcOf`: a `utm_source` tag wins, then an in-app browser, then the site before, else Direct — the same reading `insWayIn` uses for joins), the kind of link (`landingKind`), phone or computer, country, new or returning, and the member once signed in (so a visit that ends in a Join counts). Never the address, the full link or the other site's page; 400 days. `GET /api/admin/visits` (any dates; filter by source, device, new/back) and `GET /api/admin/now` (the last 5 and 30 minutes). Admin → Analytics → Arrive and Now; Echo's `visits` and `now` tools. `test/visits.test.mjs`. |
| `server/admin/measures` | The dictionary (2026-11-15): one meaning for every number the admin, the Monday email, Echo and the connector read — `M` (members, joined, opened, took part, posted, work, feedback, messages, votes, collabs, orders, sales), `M_ACT` (what counts as taking part), `M_MEMBER` (suspended accounts aren't members), `M_SALE` (the pieces, never shipping), `mWindow` (the one period) and `MEASURES`, the name and one line for each (`GET /api/admin/measures`, printed under Analytics as What the numbers mean). A new number gets a line here first; `test/measures.test.mjs` fails when a page counts on its own. The screen register — one name per screen, with plain words — is `SCREENS` in `server/ui-signals/signals.js`. |
| `server/admin/find` | Find (2026-11-15): `GET /api/admin/find?q=` — the admin's search bar finds anything in the dashboard. The bar's own map (`public/admin-app/1-find.js`, `FIND_MAP`) answers pages, tabs, cards, switches and numbers; members come from `/api/admin/people`; this route adds listings, orders, work, tournaments and Knowledge. The owner only; never messages, emails or addresses. |
| `server/admin/pulse-labs` | Admin · the direction: `/api/admin/direction` — each lab's work, talk and #tags, trending #tags, the tournament and what needs you about it, how people take part, and group chats members started themselves (`groupChatStats()`, counts only — also on `/api/admin/overview`; 2026-11-03). `LAB_NAME` must match `LABS` |
| `server/admin/weekly` | The week: `/api/admin/weekly` (+ `/send`) and the Monday 13:00 UTC email to `ADMIN_EMAIL` — last week against the week before, every table, counts only, never a name. Uses `labName` from pulse-labs and `worstSpots` from watch |
| `server/admin/v4` | Admin v4 (2026-10-20): the per-day series behind the charts with the period before, top work, the audience breakdown, every seller and every listing |
| `server/events/core` · `routes` · `admin` · `cards` · `pages` · `mail` | Events: the schema and state machine (`tickEvent()`: submit → vote → bracket rounds → judged final → results, idempotent, runs every minute), entering/voting/judging, the poll's scoreboard (`evBoard`), admin, the Instagram cards (entry Story, scoreboard post/Story) and the public `/e/:slug`, `/rules`, `/board` and `/e/:slug/:entry` pages; `-6-mail`: the "entries are open" email to every member, and `/mail/off` |

---

## Working on it

Requires **Node 22.5+** (built-in SQLite).

```bash
npm install
npm start      # http://localhost:8787
npm test       # assembles, type-checks the money code, then runs every suite
npm run typecheck   # just the types: src/pay.js, db.js, mail.js, palette.js (dev-only TypeScript, reads the JSDoc)
```

**Deploying:** push to `main`. Railway rebuilds and restarts in about 80 seconds. The deploy log should show:

```
[assemble] public/index.html: N parts, …   (the app's order file, src/app/order.mjs)
[assemble] src/server.runtime.js: N parts, …   (src/server/order.mjs)
[db] using /app/data/tnl.db
│ in the lab  N members · N posts · N confirmed collabs
```

If the `[db]` line shows anything other than `/app/data`, the data is on temporary disk. Stop and fix the volume.

---

## Configuration

Set in Railway → Variables. Values are secret and never go in this repo.

| Variable | Needed for |
|---|---|
| `TNL_DATA` | `/app/data` — puts the database, uploads and backups on the persistent volume. **Required.** |
| `PUBLIC_URL` | `https://tnllabs.com` — builds email links, Stripe redirects and share links |
| `ADMIN_EMAIL` | promotes that account to admin on boot |
| `RESEND_API_KEY`, `MAIL_FROM` | real email (verification, password reset). Without them, links show on screen instead. |
| `STRIPE_SECRET_KEY` | Market checkout and seller payouts |
| `SENTRY_DSN` | optional; overrides the built-in error-reporting address |
| `SUPPORT_EMAIL` | the contact address on the policy pages and emails |
| `CANONICAL_HOST` | `tnllabs.com` — sends visits to an old address (labs.tnllabs.com) to the same path here (`server/core/move.js`) |
| `TNL_REPORT_KEY` | the key for `/api/report/daily`, the morning check's summary |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET` | optional; Cloudflare's person check on email joins (off until both are set) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | optional; Continue with Google |
| `APPLE_SERVICES_ID` | optional; Continue with Apple (needs the Apple Developer account) |
| `TNL_BLOCK_EMAIL_DOMAINS` | optional; extra throwaway-email domains to refuse at sign-up (comma-separated) |
| `EVENT_MAIL_PER_DAY` | optional; tournament emails a day (default 80 — Resend's free plan stops at 100) |
| `IG_APP_ID`, `IG_APP_SECRET` | optional; the Instagram inbox in Admin (a Meta app with Instagram API with Instagram Login). `IG_VERIFY_TOKEN` (any word) and `IG_POLL_MS` are optional too. |
| `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` | optional; Continue with Facebook (Meta's login for everyone, Instagram accounts included) — the Meta app's own id and secret, see RAILWAY.md |

Tuning knobs with safe defaults (`NUDGE_*`, `IG_*`, `EVENT_MAIL_GAP_MS`, `EVENT_VOTE_MAIL_HOUR`, `EV_NEW_VOTE_WAIT_MS`) and test-only switches (`TNL_NO_WATCH`, `TNL_DB`, `TNL_NO_VIDEO_FIX`) are read in the code that uses them; Railway sets `PORT` and the `RAILWAY_*` values itself.

Things that change without a deploy live in **Admin → Settings → Switches**: signups open, auto-verify, guest access, market open, minimum rep to sell, loops/studio on or off, the distribution offer and the announcement banner.

---

## Data and backups

Members' accounts, posts, uploads and rep live on the Railway volume at `/app/data`, never in git.

- The server writes a **daily backup** of the database to `/app/data/backups` and keeps the last 7. You can also make and download one from Admin → Settings → Backups & email.
- Uploaded media is on the same volume and is **not** in those backups yet. An off-platform copy (object storage) is the top open item.
- There is deliberately no seed or reset script. Nothing in the repo can wipe the lab.
- **Members' work is not AI training data.** `public/robots.txt` turns AI training crawlers away (search engines and link previews still get in), and every response carries `X-Robots-Tag: noai, noimageai` and `tdm-reservation: 1`. `test/no-ai.test.mjs` checks both.

---

## Rep and levels

Rep is never earned by posting. It comes only from what other people do with your work, and every point is written to an append-only `rep_events` log, so anyone's standing can be recomputed from scratch.

| Event | Who earns | Rep |
|---|---|---|
| Your work is liked | author | +6 |
| Your work is reshared | original author | +3 |
| Your work is saved to someone's board | author | +3 |
| Someone builds with a sound you shared | sound owner | +4 |
| A collab is accepted | both people | +20 each |
| Someone buys from you | seller | +15 |
| The buyer confirms delivery | seller | +10 |
| Founder feature | featured member | +40 |

| Level | Rep | Market commission |
|---|---|---|
| L1 Entry | 0 | 10% |
| L2 Verified | 40 | 8% |
| L3 Collaborator | 120 | 6% |
| L4 Core | 280 | 4% |
| L5 Leadership | 560 | 2% |

Rep values live in `REP`, levels in `LEVELS`, and commission in `FEE_BY_LEVEL`, all in `src/db.js`. Admins sell at 0% — `feeFor(user)` / `feeForSeller(rep, isAdmin)` are what every money path uses (2026-10-18). Sellers see the fee once, folded away, above Publish ("You'll get about $X"); it isn't shown to buyers or broadcast elsewhere. An admin can mark a test order **Test order…** in /admin → Market (`/api/admin/orders/:id/void`): it leaves everyone's lists and numbers and its rep is taken back through the log.

---

## Accounts

- **Sign-up** is one question per screen: email → password → name → username (checked live, with suggestions when taken) → what you make. That creates the account; then photo → colour → bio → people to follow → **How LABS works** (one card per part of the app; ≡ on your profile reopens it), and the Showroom opens with a **Get started** list (seven things that make the app yours, ticked off as you do them, for the first 30 days). The phone's back swipe steps back through it.
- Sign in with **username or email**. Both ignore capital letters, and a leading `@` on a username is fine.
- A new account has full access straight away. The confirmation email still goes out, but it doesn't block anyone. Admin → Settings → auto-verify controls this.
- Suspending a member from the dashboard ends their sessions on their next request.
- Forgot password sends a one-hour reset link.

---

## Public pages and sharing

| URL | What it is |
|---|---|
| `/u/:username` | a member's public page, rendered on the server so it previews properly |
| `/p/:id` | a single post, with its own link preview |
| `/m/:id` | a Market listing |
| `/l/:slug/card.jpg` | a lab's link preview (1080×1080): `// VISUAL`, what to do there, its #tags and "Join at …/l/visual", over the lab's latest work blurred (Music: the newest song cover) |
| `/l/:slug` | a lab, by name — `/l/general`, `/l/visual`, `/l/music`, `/l/fashion`, `/l/anime`, `/l/news`, `/l/business` (`LAB_SLUG`; an old `/l/<id>` link forwards): its name, what to do there (`LAB_PITCH`), its #tags, recent work and "Join and step in" → `/?l=slug` (members land in the lab; everyone else joins first, then lands in it). What a lab's **Share** sends (`server/labs/pages.js`) |
| `/e/:slug` · `/e/:slug/rules` | an event and its official rules (draft rules are generated until an admin writes their own) |
| `/e/:slug/board` · `/e/:slug/:entry` | a poll's public scoreboard, and one entry's vote link (its preview is the piece; Vote opens `/?e=slug&v=entry` in the app) |
| `/e/:slug/card.jpg` | the tournament's link preview (1080×1080, square for Instagram's previews): its name, prize and stage over the latest entry, redrawn as the stage changes. `/e/:slug` uses it unless an admin chose a **Cover picture** in Admin → Events |
| `/e/:slug/board.jpg` · `/e/:slug/:entry/story.jpg` | Instagram pictures: the scoreboard (1080×1350, `?size=story` 1080×1920) and an entrant's "Vote for my piece" Story |
| `/e/:slug/showcase.png` | The showcase: every piece in the event in one picture, entry order, no votes (1080×1350, `?size=story` 1080×1920) — `server/events/showcase.js` |
| `/` | the app; its link preview uses `og-cover-v3-2026-09-23.jpg` |

---

## Admin dashboard (`/admin`) — v4.0, 2026-10-20

Admin-only; every route checks on the server. `public/admin.html` is the shell and base styles, `public/admin-app/ui.css` the shell, chart and card styles, and the app is `public/admin-app/1-core.js` … `9-studio.js` (Home `2-home.js`, Members `3-people.js` with one record in `3-person.js`, Content `4-content.js`, Orders/Listings/Sellers `5-*.js`, Settings `6-settings.js`, Systems `7-systems.js` + `7-systems2-google.js` + `7-systems3-meta.js` + `7-systems6-map.js` (the map on top, 2026-11-04: LABS in the middle and every service it runs on around it on a ring you can spin, each green/red/outlined/grey by its state, tap one for its facts and page — `GET /api/admin/systems/map`, from LABS's own keys and logs, never an outside call or a key; `test/systems-map.test.mjs`; the globe and the map share `models.css`; the week's report with "Email me this now", Railway + GitHub, Google Search + Shopping, Instagram + Facebook; read-only; `src/server/admin/systems*.js`, 2026-10-26), Events `8-events.js`, Analytics `9-analytics.js`). The data comes from `src/server/admin/admin.js`, `src/server/admin/members.js`, `src/server/admin/pulse-labs.js`, `src/server/admin/v4.js` plus the older admin routes. Each file stays under 24KB.

**Analytics follows a member's path** (2026-11-15; redrawn 2026-12-23): it opens on **Overview** (the period in two sentences, computed from `GET /api/admin/network`, over the spinning path), then Now · Arrive · Join · Use · Make · Stay · Trade, one question a tab (`9-analytics.js` is the shell and loaders, `9-analytics2-arrive.js` draws Now, Arrive and Join, `9-analytics3-use.js` Use, Make, Stay and Trade; the pieces they share are in `9-analytics4-view.js` + `analytics.css`: `anHero` is one panel of numbers over one chart, and tapping a number charts it; `anTabs` puts related tables behind one switch; `anTable` shows the first rows, then Show all). The date range is 7 · 30 · 90 days or any dates (`1-range.js`: `rangeQ()` → `mWindow` on the server, `days=` or `from=&to=`), every number is compared with the same number of days before, and a card's table downloads as a spreadsheet (`csvBtn`). The search bar's map of all this is `FIND_MAP` in `1-find.js`.

Twelve sections in four groups, laid out like a shop's admin: **Run** (Home, Orders, Listings, Sellers), **People & content** (Members, Content, Events, Instagram), **Understand** (Analytics, Health, Systems), **Set up** (Settings). Old links keep working (`#today` → Home, `#market` → Orders, `#system` → Settings; typing a `#hash` opens that section).

- **The walk-through** (2026-12-23): every button pressed at phone size. Echo has **Stop** (`POST /api/echo/stop` → `brainHalts` in `brain.js`: the model is let go at once, the turn says "Stopped.", never an error) and **Try again** (`ehAgain`, the latest answer only); a phone's top right is Search on a page and New conversation only inside one; things done now and then sit behind ⋯ (`shMenu`); buttons are at least 38px on a phone.
- **Laid out like Claude, in LABS's own look** (2026-12-23, `admin-app/1-shell.js` + `shell.css`): one sidebar — New conversation, Search (⌘K), the twelve sections, Recents (Echo's conversations; a tap opens one again) and your account (day/night, Settings, Open the app). On a computer it folds to a strip of icons (⌘.) and rows are tables; on a phone it slides in from the menu button and every table becomes cards. Echo Home is an open conversation over a floating composer, with Needs you as a panel on the right. One date range — 7, 30 or 90 days — sits at the top of Home and Analytics and is remembered.
- **Every page:** a search bar finds any member by name, @username or email and opens their record (Members has its own search instead). Each page starts with its title, one line on what it's for and its main buttons, then titled cards (`pageHead`, `card`, `subTabs`, `kpiHTML`, `lineHTML`, `breakHTML`, `funnelHTML` in `1-core.js`). Every number card says its share or its change against the period before, with a sparkline.
- **Home:** what needs you first (reports, orders not shipped after 3 days, backups, errors, stale collab invites, new members, the tournament), four numbers, one line chart with a metric picker (active, work, votes, sign-ups, sales) and the period before behind it, Top work, the tournament, the labs, how people take part and group chats members started (counts only).
- **Orders:** sales, fees and average order against the period before; orders by status with counts; a sales-per-day line; void from the row.
- **Listings:** live, sold, "no one's looking" (live 2+ weeks, under 5 views) and saves; search; remove. **Sellers:** who's ready to be paid, who's stuck in Stripe's signup (nudge them from here), what kind of Stripe account each has.
- **The models at the front** (2026-11-04): spinning 3D models on one engine (`2-ring.js`; v2, 2026-12-23: the Systems map too, lines are the real connections, pointing at a node lights what it depends on, arrow keys and Enter work). Echo Home → Needs you opens on the whole dashboard — every section round LABS, red with a count where something's waiting, the services round those — with the queue under it; Analytics opens on a member's path organised like the LABS Blueprint (Arrive · Join · See · Make · Respond · Earn · Trade · Talk), each stage's numbers for the range against the range before, what needs you there and what it leans on. Both read `GET /api/admin/network?days=` (`2-network.js`; counts only; `test/network.test.mjs`). Members opens on the globe; Systems — up front, second in the sidebar and in the phone's bar — on the services map.
- **Members:** the globe of where members are on top (drag to spin, tap a dot or a row; `/api/admin/globe`), then the directory — numbers for whatever is filtered, Table (18 columns, sort, sticky header) or Cards, pages of 25/50/100, filters, Export CSV (`/api/admin/members.csv` — never a password, session or Stripe id; logged). **A member's record:** Overview, Account, Activity, Notes; Message, Confirm email, Adjust rep (with a reason), Feature, Copy email; sign out everywhere and suspend kept apart at the bottom.
- **Content:** open reports first, then every post, filterable by lab, #tag, work or talk, and text; pin, delete. Tap a lab on Home to land here filtered.
- **Events:** set up and run events, with the Instagram kit.
- **Analytics,** in tabs: Overview, Now, Arrive, Join, Use, Make, Stay, Trade. The Studio's own stats are behind a button in Make.
- **Health:** database, uploads, errors, glitches, server, unused files. **Settings,** in tabs: **Switches** (who can get in, what's open, what people see first), **Backups & email**, and the **Admin log** — every change made from the dashboard, with who and when (`admin_log`, written by a hook on `/api/admin` writes).

---

## Health checks

Three layers: stop glitches before they ship, notice the ones that get through, and say so before a member has to.

**Before it ships** (`.github/workflows/tests.yml`, every PR and every push to `main`)
- `npm test`: every `test/*.test.mjs`.
- `npm run e2e`: `test/e2e/run.mjs` starts a throwaway app with test members, work and tracks. A real browser then walks it at phone size (390px, touch) and computer size (1440px):
  - the door, sign-up and the first landing
  - like (counts once, no repaint, no jump) and fast taps
  - share, from the feed and from an opened post
  - the post creator, Music playback and a DM
  - the sidebar and the admin Glitches panel
  - **the whole walk must record zero glitches**
  A red check means don't merge; failure screenshots are attached to the run.

**Once it's live**
- **After every merge** (`.github/workflows/after-deploy.yml`): it waits until `/api/health` reports the new commit, then runs the scientist against the live site. A failure (or a deploy that never lands) turns the run red, and GitHub emails whoever merged.
- **Daily at 18:45 UTC**, the same workflow runs the scientist again (GitHub emails a red run to whoever last edited its cron line). About 27 read-only checks: the shell loads and its scripts compile; `/api/health` reports the database answering, members present (not a fresh empty volume), `TNL_DATA` set, uploads there and a backup in the last 36 hours (yes/no only); `/api/me` and `/api/admin/*` refuse a stranger and `/api` is never cached; the Showroom has work in it; a real profile and post preview with their images, and the profile card renders; missing things 404; the service worker, manifest, palette, door script and icon; each answer under 8s; the certificate has 14+ days left. `test/scientist.test.mjs` runs it against a local copy, full (green) and empty (red).
- **Sentry** receives server and browser errors. The alert *New or returning error in TNL LABS* emails on any first-seen, regressed or reappearing issue, at most every 30 minutes.
- **Glitch signals** (`src/app/core/glitch.js` → `src/server/core/glitch.js`): members' own screens report rage taps, screen jumps, slow screens (over 3s) and failed saves. Admin → Health shows the 24-hour count and the week's hotspots.
- **Watch emails** (`src/server/admin/watch.js`, to `ADMIN_EMAIL` via Resend): an email when something spikes within an hour (3 server errors, 10 app crashes, 3 failed saves, or 8 rage taps / screen jumps / slow screens), at most once per rule per 6 hours. There's also a morning digest at 13:00 UTC with yesterday's members, posts, errors, glitches and worst spots.
- **The week** (`src/server/admin/weekly.js`, 2026-10-26): every Monday at 13:00 UTC an email to `ADMIN_EMAIL` with last week against the week before — new members and where they stop, who came back, posts by lab, likes/comments/follows/collabs/plays/messages, pieces/views/offers/sales and the money, the tournament, Google Search + Shopping and Instagram/Facebook when connected, errors and glitches and the worst spot, and a short what-to-do list. Counts and patterns only, never a member's name. The first run goes out ~90s after the deploy that adds it. Admin → Systems shows the same report with an "Email me this now" button (`GET /api/admin/weekly`, `POST /api/admin/weekly/send`).
- **Admin → Health** shows errors and glitches side by side.

---

## Labs as places

Since 2026-10-08 a lab is a place, one per genre (General, Visual, Music, Fashion, Anime, News, Business), not a server of sub-channels. The labs list shows each genre once, explained by its #tags (`GENRE_TAGS` first, then the tags people use there — `/api/labs/tags`); tapping a tag opens that lab's work narrowed to it. Inside: **Work** (a grid of everything made there, narrowed by #tag) and **Talk** (one conversation). (Open and Pulse were cut on 2026-10-09 to keep it simple.) People #tag their own work in the caption; any #tag opens its page across every lab.

- **No data moved.** Every channel id still holds its posts. Each lab has a home channel (`PLACES` in `server/labs/places.js`, `LAB_HOME` in `app/labs/places.js`) where new talk and lab posts go; Talk and Work read all of the lab's channels.
- **Old channels became tags.** Posts from before the cutover (`place_meta.cutover`, set on first boot) carry their channel's tag (#photography, #feedback…), worked out when read. Captions are never rewritten.
- **Tools stay:** Music's Work is the tracks library; Visual's archive and boards are one tap from Work; the Studio button is in Music's header.
- `test/places.test.mjs` checks the app and server agree on the map, the tag rules and every route.

## Events

The tournament runs on a general events system (`src/server/events/*.js`, screens in `src/app/events/*.js`, admin in `public/admin-app/8-events.js`). An admin creates an event in **Admin → Events**: title, brief, prize, which lab entries post into, the format, and the dates.

- **Phases.** Entries (one per person, posted as a real work post) → a vote (members pick up to N favourites; counts hidden) → **bracket** format: head-to-head rounds, one pick per pair, decided when each round closes (a tie goes to the higher seed) → the **final**, decided by judges' 1–10 scores and member votes (`judge_weight`, 50/50 by default) → results. The **simple** format skips the bracket: the top N from the vote go to the final.
- **The server decides everything.** `tickEvent()` closes phases on schedule, seeds the bracket (standard seeding; a bracket is the largest power of two that fits), and notifies entrants. "End this phase now" moves every later date earlier by the same amount.
- **Fair play.** No voting for yourself; voters' accounts must be `min_account_days` old; judges can't enter and score the final instead of voting in it. Admins see live tallies, including votes from accounts under 14 days old, and can disqualify.
- **Fewer than two entries** when entries close calls the event off.
- **Poll format** (2026-10-07, what the community asked for): `picks` votes a *day* that add up (stored with the day, yyyymmdd Eastern, in `event_votes.matchup`), a live public scoreboard with places moved in 24h, frozen for the last `freeze_hours` of each stage, then the top N go to a final (judges optional — `judge_weight` 0 means most votes wins). Voters need a confirmed email (`require_verified`).
- **A face behind every vote** (2026-10-28): voters need a profile photo (`events.require_avatar`, on by default; Admin → Events → Edit switches it off per event). The app says so and offers "Add a photo". Confirmed email and the account-age wait still apply.
- **Everyone hears when it opens.** When a published event's entries open, every member with a confirmed email (not suspended, not unsubscribed) gets one email, once. It sends at most `EVENT_MAIL_PER_DAY` (default 80) a UTC day, because Resend's free plan stops at 100 and account emails share that, and it picks up where it stopped after a restart. Admin → Events shows who it will reach and how far it has got, sends you a preview, and has a switch to turn it off per event. Each email has an unsubscribe link (`/mail/off`, with a button, so link checkers can't unsubscribe anyone) and one-click List-Unsubscribe headers. Nothing goes out on Resend's test sender.
- **Instagram leads back to the app.** Votes on Instagram never count. Each entry has a vote link (`/e/:slug/:entry`) and a Story card (`story.jpg`) the entrant shares from the app (Share to Instagram) with a link sticker; TNL posts the scoreboard pictures from Admin → Events → Instagram. Someone who signs up or confirms their email mid-vote is brought back to that piece (`tnl-evret`).

## API

Every `/api` route (264), grouped by area. `(auth)` means a login token is needed; `(admin)` means admin only. This list was checked against the code on 2026-11-03.

```
# auth
GET    /api/auth/username
POST   /api/auth/register
GET    /api/auth/verify
POST   /api/auth/resend   (auth)
GET    /api/auth/status   (auth)
POST   /api/auth/login
POST   /api/auth/logout   (auth)
POST   /api/auth/forgot
POST   /api/auth/reset
GET    /api/auth/oauth/:p/start
GET    /api/auth/oauth/facebook/callback
GET    /api/auth/oauth/google/callback
POST   /api/auth/email   (auth)
POST   /api/auth/handoff
POST   /api/auth/handoff/claim
POST   /api/auth/oauth/apple/callback
POST   /api/auth/oauth/claim

# me
GET    /api/me   (auth)
POST   /api/here   (auth — the app's 'still here' every 30s while on screen; adds up member_time)
POST   /api/me/avatar   (auth)
PATCH  /api/me   (auth)
POST   /api/me/pinned-track   (auth)

# feed
GET    /api/feed   (auth)
GET    /api/feed/showroom
POST   /api/views          # the app says which pieces were on screen (batched; member or device mark)
POST   /api/market/walk    # (auth) a step of the sell walkthrough reached — the step and the answers so far, counts for Admin → Sellers
POST   /api/ui             # how the app is used, as counts (batched; member or device mark): screens, exits, taps, flows, empties, search misses, failures, features, device profile — and the visit the batch belongs to ({ visit: { id, ref, land, wide } })
GET    /api/admin/ui/:read # (admin) screens · paths · taps · flows · empties · speed · devices · features — what the connector tools of the same names read

# posts
POST   /api/posts   (auth)
POST   /api/posts/:id/like   (auth)
POST   /api/posts/:id/share   (auth)
POST   /api/posts/:id/collab/decline   (auth)
PATCH  /api/posts/:id   (auth)
DELETE /api/posts/:id   (auth)
GET    /api/posts/:id
GET    /api/posts/:id/comments
POST   /api/posts/:id/comments   (auth)
POST   /api/posts/:id/comments-off   (auth, author)
POST   /api/posts/:id/send   (auth)
GET    /api/posts/:id/saves   (auth)
POST   /api/posts/:id/collab   (auth)
POST   /api/posts/:id/collab/accept   (auth)
GET    /api/posts/:id/likers   (auth)
POST   /api/posts/:id/pin   (auth)
POST   /api/posts/:id/react   (auth)

# comments
PATCH  /api/comments/:id   (auth)
DELETE /api/comments/:id   (auth)

# users
POST   /api/users/:username/block   (auth)
POST   /api/users/:username/follow   (auth)
GET    /api/users/:username

# messages (v2, 2026-09-29) — every route checks chat membership
GET    /api/chats            (auth)  inbox: chats, requests, unread (also /api/dm)
GET    /api/chats/with/:username  (auth)  existing 1:1 chat id, never creates one
POST   /api/chats/with/:username  (auth)  send 1:1 (also /api/dm/:username)
POST   /api/chats            (auth)  new group {usernames, title}
GET    /api/chats/:id        (auth)  ?before=<messageId> for older pages; marks read
POST   /api/chats/:id/messages   (auth)  {body, imageUrl|videoUrl|audioUrl (/uploads/ only), audioMs, replyTo}
POST   /api/chats/:id/read | /accept | /clear   (auth)
PATCH  /api/chats/:id        (auth)  rename group
POST   /api/chats/:id/members  ·  DELETE /api/chats/:id/members/:username   (auth)
PATCH  /api/chats/m/:mid  (edit, 15 min)  ·  DELETE /api/chats/m/:mid  (unsend)  ·  POST /api/chats/m/:mid/react
POST   /api/chats/forward  ·  /api/chats/mute  ·  /api/chats/activity   (auth)
POST   /api/typing  ·  /api/posts/:id/react  (auth)  ·  POST /api/posts/:id/pin  (admin)
DELETE /api/chats/:id/members/:username   (auth)
DELETE /api/chats/m/:mid   (auth)
POST   /api/chats/:id/accept   (auth)
POST   /api/chats/:id/clear   (auth)
POST   /api/chats/activity   (auth)
POST   /api/chats/m/:mid/react   (auth)
POST   /api/chats/mute   (auth)

# notifications
GET    /api/notifications   (auth)
POST   /api/notifications/read   (auth)

# unreads
GET    /api/unreads   (auth)

# search
GET    /api/search

# upload
POST   /api/upload/stream   (auth)
POST   /api/upload   (auth)

# market
GET    /api/market/meta
POST   /api/market/connect   (auth)
GET    /api/market/connect/status   (auth)
GET    /api/market/connect/dashboard   (auth)
GET    /api/market
GET    /api/market/:id
POST   /api/market   (auth)
PATCH  /api/market/:id   (auth)
DELETE /api/market/:id   (auth)
POST   /api/market/:id/like   (auth)
POST   /api/market/:id/offer   (auth)
POST   /api/market/:id/buy   (auth)
POST   /api/cart/checkout   (auth)
POST   /api/cart/check
GET    /api/shop/stats   (auth)
GET    /api/market/checkout/done
GET    /api/market/saved   (auth)
GET    /api/users/:username/followers
GET    /api/users/:username/following
POST   /api/me/pins   (auth)
GET    /api/market/recent   (auth)
POST   /api/market/:id/download   (auth)
GET    /api/market/:id/downloads   (auth)
GET    /api/market/:id/ig-shop   (auth)
POST   /api/market/:id/ig-shop   (auth)

# offers
POST   /api/offers/:id/:action   (auth)

# orders
GET    /api/orders   (auth)
POST   /api/orders/:id/ship   (auth)
POST   /api/orders/:id/received   (auth)
POST   /api/orders/:id/review   (auth)

# sellers
GET    /api/sellers/:username

# library
GET    /api/library   (auth)
POST   /api/library/:id/use   (auth)

# tracks
POST   /api/tracks/extract   (auth)
GET    /api/tracks/videos   (auth)
GET    /api/tracks   (auth)
POST   /api/tracks   (auth)
POST   /api/tracks/:id/play   (auth)
GET    /api/playlists   (auth — yours only, server/music/playlists)
POST   /api/playlists   (auth)
GET    /api/playlists/:id   (auth)
PATCH  /api/playlists/:id   (auth)
DELETE /api/playlists/:id   (auth)
POST   /api/playlists/:id/tracks   (auth)
DELETE /api/playlists/:id/tracks/:tid   (auth)
PATCH  /api/tracks/:id   (auth)
DELETE /api/tracks/:id   (auth)
GET    /api/tracks/trending   (auth)

# samples
GET    /api/samples   (auth)
POST   /api/samples   (auth)
POST   /api/samples/:id/shape   (auth)
POST   /api/samples/:id/share   (auth)
GET    /api/samples/:id/uses   (auth)
PATCH  /api/samples/:id   (auth)
DELETE /api/samples/:id   (auth)

# beats
GET    /api/beats   (auth)
GET    /api/beats/:id   (auth)
POST   /api/beats   (auth)
DELETE /api/beats/:id   (auth)

# studio
POST   /api/studio/event   (auth)

# boards
GET    /api/boards   (auth)
POST   /api/boards   (auth)
GET    /api/boards/:id
DELETE /api/boards/:id   (auth)
POST   /api/boards/:id/pin   (auth)

# pins
DELETE /api/pins/:id   (auth)

# unfurl
POST   /api/unfurl   (auth)

# report
POST   /api/report   (auth)

# stream — signed in: trade the token for a one-use ticket first
POST   /api/stream/ticket   (auth)
GET    /api/stream?ticket=

# levels
GET    /api/levels

# labs
GET    /api/labs   (auth)
GET    /api/places
GET    /api/labs/:lab/feed   (auth)
GET    /api/labs/:lab/work   (auth)
GET    /api/labs/tags   (auth)
GET    /api/tags   (auth)
GET    /api/tags/:tag   (auth)
DELETE /api/labs/posts/:id   (auth)
GET    /api/labs/:lab/leads   (auth)

# builders
GET    /api/builders

# health
GET    /api/health
GET    /api/me/start          (member) their pieces posted and people followed, for Get started
GET    /api/report/daily      (Bearer TNL_REPORT_KEY; off without it — the morning check's summary, counts only: server/admin/report.js)

# admin
GET    /api/admin/pulse?days=&tz=   (admin)  Home: numbers, series, needs-you
GET    /api/admin/direction?days=&tz=   (admin)  Home: labs + #tags, the tournament, taking part, tournament needs
GET    /api/admin/find?q=             (owner)  listings, orders, work, tournaments and Knowledge for the admin's search bar (server/admin/find.js)
GET    /api/admin/visits?days=|from=&to=&tz=&source=&device=&who=   (admin)  visits, visitors, new, left straight away, length — by day, source, campaign, link, device, country (server/ui-signals/visits.js)
GET    /api/admin/now?tz=             (admin)  who's here: the last 5 and 30 minutes, the screens they're on, today so far
GET    /api/admin/measures            (admin)  the dictionary: each number's name and what it counts (server/admin/measures.js)
GET    /api/admin/series?days=&tz=   (admin)  per-day series for the charts, the period before, fees (server/admin/v4.js)
GET    /api/admin/topwork?days=   (admin)  the work people reacted to most
GET    /api/admin/audience?days=&tz=   (admin)  members by role and lab, hours people are on, verified, sellers
GET    /api/admin/sellers   (admin)  every seller: Stripe kind, ready or stuck, listings, sales
GET    /api/admin/listings   (admin)  every listing with views, saves, sales
GET    /api/admin/posts?lab=&tag=&kind=&q=   (admin)  moderation by lab and #tag
GET    /api/admin/people · /api/admin/people/:username   (admin)
GET    /api/admin/members.csv   (admin — every member as a spreadsheet; logged)
POST   /api/admin/people/:username/note · /signout   (admin)
GET    /api/admin/posts · /api/admin/log   (admin)
GET    /api/admin/overview   (admin)
GET    /api/admin/members   (admin)
POST   /api/admin/members/:username/feature   (admin)
POST   /api/admin/members/:username/verify   (admin)
GET    /api/admin/content   (admin)
GET    /api/admin/orders   (admin)
GET    /api/admin/reports   (admin)
POST   /api/admin/reports/:id/handle   (admin)
DELETE /api/admin/posts/:id   (admin)
GET    /api/admin/funnel   (admin)
GET    /api/admin/retention   (admin)
GET    /api/admin/market   (admin)
POST   /api/admin/members/:username/rep   (admin)
POST   /api/admin/members/:username/suspend   (admin)
DELETE /api/admin/listings/:id   (admin)
POST   /api/admin/broadcast   (admin)
GET    /api/admin/health   (admin)
POST   /api/admin/cleanup   (admin)
POST   /api/admin/test-email   (admin)
GET    /api/admin/nudge         (admin)  the weekly reminder's numbers
POST   /api/admin/nudge/preview (admin)  your own copy
GET    /api/admin/mail-log   (admin)
GET    /api/admin/backups   (admin)
POST   /api/admin/backups   (admin)
GET    /api/admin/backups/:name   (admin)
DELETE /api/admin/backups/:name   (admin)
GET    /api/admin/source   (admin)
GET    /api/admin/errors   (admin)
DELETE /api/admin/errors   (admin)
GET    /api/admin/studio   (admin)
GET    /api/admin/settings   (admin)
PATCH  /api/admin/settings   (admin)
DELETE /api/admin/events/:id   (admin)
DELETE /api/admin/members/:username   (admin)
GET    /api/admin/events   (admin)
GET    /api/admin/events/:id   (admin)
GET    /api/admin/events/:id/spam   (admin)
GET    /api/admin/events/:id/vote-check   (admin)
GET    /api/admin/events/:id/vote-mail   (admin)
GET    /api/admin/events/:id/voters   (admin)
GET    /api/admin/glitches   (admin)
GET    /api/admin/log   (admin)
GET    /api/admin/me   (admin)
GET    /api/admin/people/:username   (admin)
GET    /api/admin/people/:username/signals   (admin)
GET    /api/admin/songs   (admin)
GET    /api/admin/systems   (admin)
GET    /api/admin/systems/google   (admin)
GET    /api/admin/systems/meta   (admin)
GET    /api/admin/assist   (admin)    # Chrome's built-in AI / Gemini for the admin: which engines there are
GET    /api/admin/assist/health   (admin)    # the week's errors, glitches and slow requests as text (for Chrome's AI)
POST   /api/admin/assist/health   (admin)    # the same, summarised by Gemini (GEMINI_API_KEY); kept in Knowledge for Echo
POST   /api/admin/assist/health/keep   (admin)    # a summary Chrome's AI made, kept in Knowledge for Echo ("What went wrong, week by week")
GET    /api/admin/weekly   (admin)
PATCH  /api/admin/events/:id   (admin)
POST   /api/admin/connectors/key   (admin)
POST   /api/admin/events   (admin)
POST   /api/admin/events/:id/advance   (admin)
POST   /api/admin/events/:id/entries/:entryId/dq   (admin)
POST   /api/admin/events/:id/judges   (admin)
POST   /api/admin/events/:id/mail-preview   (admin)
POST   /api/admin/events/:id/vote-mail-preview   (admin)
POST   /api/admin/members/:username/lead   (admin)
POST   /api/admin/members/:username/mod   (admin)
POST   /api/admin/members/remind-unverified   (admin)
POST   /api/admin/orders/:id/void   (admin)
POST   /api/admin/people/:username/signout   (admin)
POST   /api/admin/spam/remove   (admin)
POST   /api/admin/spam/restore   (admin)
POST   /api/admin/systems/google/register   (admin)
POST   /api/admin/weekly/send   (admin)

# labs connector (server/connector/oauth, server/connector/tools)
GET    /.well-known/oauth-authorization-server   discovery (also …/mcp)
GET    /.well-known/oauth-protected-resource   (also …/mcp)
POST   /oauth/register   dynamic client registration — Claude's or Grok's callback only
GET    /oauth/authorize   the allow page (admin, signed in)
POST   /oauth/approve   (admin) → the callback URL with a one-use code
POST   /oauth/token   code + PKCE verifier → key; refresh_token → new key
POST   /mcp   (connector key) initialize · ping · tools/list · tools/call
GET    /api/admin/connectors   (admin) the address to paste and the connected keys
DELETE /api/admin/connectors/:id   (admin) disconnect
GET    /api/admin/insights/conversion?days=   (admin) drop-offs, time to firsts, ways in
GET    /api/admin/insights/retention?days=   (admin) back after 1/7/30 days, first day, labs
GET    /api/admin/insights/market   (admin) looked/saved vs bought, Stripe vs listed
GET    /api/admin/insights/collabs   (admin) invites sent/accepted/ignored, after a collab
GET    /api/admin/insights/tournament?id=   (admin) voters vs entrants, rounds, reached out after
GET    /api/admin/insights/tech   (admin) errors (ours or not), slow and failed requests

# instagram inbox (admin; server/instagram/inbox)
GET    /api/admin/instagram   (admin) status, setup values, conversations
GET    /api/admin/instagram/thread/:id   (admin) one conversation, marks it read
GET    /api/admin/instagram/connect   (admin) → Instagram's sign-in URL
POST   /api/admin/instagram/sync   (admin) check now
POST   /api/admin/instagram/seen   (admin)
POST   /api/admin/instagram/disconnect   (admin)
GET    /api/instagram/callback   back from Instagram's sign-in (one-use state)
GET    /api/instagram/webhook   Meta's handshake
POST   /api/instagram/webhook   signed deliveries (X-Hub-Signature-256)

# archive
GET    /api/archive

# channels
POST   /api/channels/:channel/read   (auth)

# client-error
POST   /api/client-error
POST   /api/glitch

# mentionable
GET    /api/mentionable   (auth)

# pages
GET    /reset
GET    /admin   (admin)
GET    /m/:id
GET    /p/:id
GET    /u/:username

# events (the tournament) — server/events/routes.js
DELETE /api/events/:slug/entry   (auth)
GET    /api/events
GET    /api/events/:slug
GET    /api/events/:slug/rules
POST   /api/events/:slug/enter   (auth)
POST   /api/events/:slug/score   (auth)
POST   /api/events/:slug/vote   (auth)

# address — the site's one address (CANONICAL_HOST), so the app can move a session there (server/core/move.js)
GET    /api/address

# messages, old names (still answered: the same handlers as /api/chats and /api/chats/with/:username)
GET    /api/dm   (auth)
POST   /api/dm/:username   (auth)
```
