
/* ================================================================
   PLACES v1.6 — 2026-10-28 (Work says who leads the lab, server/labs/leads.js). v1.5 — 2026-10-27 (Fashion #tags add styling and modeling). (Work pages back in time, 2026-10-21) v1.4 — 2026-10-12 (v1.4: the tournament lives in its lab — Work
   gets a Tournament chip with every entry, no #tag needed, and each entry
   is marked; "make it so the art event gets posted in visuals so you
   don't need a specific hashtag").
   v1.3 — 2026-10-12 (Visual's #tags cover every visual art —
   #painting #drawing #illustration #sculpture next to design, photo, film).
   PLACES v1.2 — 2026-10-09. Labs are places, one per genre — not
   servers full of channels. Inside each lab (v1.1: just two):
     Work   everything made here, a grid — filter by #tag
     Talk   one conversation (the lab's home channel; the old channels'
            history is merged in)
   and on the labs list, each genre's #tags (/api/labs/tags).

   Sub-channels are gone from the app, not from the data: every channel
   id stays exactly as stored (CLAUDE.md: ids never change). New posts go
   to the lab's home channel. People tag their own work with #hashtags in
   the caption. Posts made before this version carry their old channel's
   name as a tag (#photography, #feedback…), worked out when read — no
   post is rewritten. PLACES must match LABS in app/core/theme-labs-api.js
   and LAB_HOME in app/labs/places.js (test/places.test.mjs checks).
================================================================ */
const PLACES = {
  hq:       { home: "general",         channels: ["general", "collab-posts"] },
  pharmacy: { home: "creators",        channels: ["creators", "graphic-design", "photography", "cinematography", "video-editing", "archive"] },
  culture:  { home: "music-chat",      channels: ["tracks", "feedback", "music-chat", "beats"] },
  fashion:  { home: "clothing-design", channels: ["clothing-design", "clothing-drops"] },
  akatsuki: { home: "anime-chat",      channels: ["anime-chat", "manga", "anime-news", "anime-ideas"] },
  casino:   { home: "news",            channels: ["magazine", "news", "promos"] },
  tna:      { home: "opportunities",   channels: ["opportunities", "coding", "finance"] },
};
/* The old channel → the tag its posts carry. */
const CHANNEL_TAG = {
  "general": "general", "collab-posts": "collab", "creators": "creators", "graphic-design": "graphicdesign",
  "photography": "photography", "cinematography": "cinematography", "video-editing": "videoediting",
  "tracks": "tracks", "feedback": "feedback", "music-chat": "chat", "beats": "beats",
  "clothing-design": "clothingdesign", "clothing-drops": "drops", "anime-chat": "chat", "manga": "manga",
  "anime-news": "animenews", "anime-ideas": "ideas", "magazine": "magazine", "news": "news", "promos": "promos",
  "opportunities": "opportunities", "coding": "coding", "finance": "finance",
};
const LAB_OF = Object.fromEntries(Object.entries(PLACES).flatMap(([lab, p]) => p.channels.map((c) => [c, lab])));
/* Each role's labs (2026-11-03, for the Showroom's "your labs" lean, server/posts/rank.js). Must match
   ROLE_LABS in app/labs/places.js (test/places.test.mjs checks). */
const ROLE_LABS = {
  "Graphic Designer":["pharmacy"],"Illustrator":["pharmacy","akatsuki"],"3D Artist":["pharmacy"],"Motion Designer":["pharmacy"],
  "Animator":["pharmacy","akatsuki"],"Art Director":["pharmacy","fashion"],"Painter":["pharmacy"],"Sculptor":["pharmacy"],
  "Artist":["pharmacy"],"Muralist":["pharmacy"],"Printmaker":["pharmacy"],"Mixed Media Artist":["pharmacy"],
  "Tattoo Artist":["pharmacy"],"Curator":["pharmacy","casino"],"Manga Artist":["akatsuki","pharmacy"],"Character Designer":["akatsuki","pharmacy"],
  "Photographer":["pharmacy","fashion"],"Videographer":["pharmacy"],"Video Editor":["pharmacy"],"Cinematographer":["pharmacy"],"AMV Editor":["akatsuki","pharmacy"],
  "Fashion Designer":["fashion"],"Stylist":["fashion"],"Model":["fashion"],"Tailor":["fashion"],"Sneaker Customizer":["fashion"],"Cosplayer":["akatsuki","fashion"],
  "Producer":["culture"],"Beatmaker":["culture"],"Lyricist / Singer":["culture"],"Rapper":["culture"],"DJ":["culture"],"Audio Engineer":["culture"],"Musician":["culture"],
  "Writer":["casino"],"Copywriter":["casino","tna"],"Journalist":["casino"],"Content Creator":["casino","pharmacy"],"Actor":["pharmacy"],
  "Web Designer":["pharmacy","tna"],"Web Developer":["tna"],"App Developer":["tna"],"UI/UX Designer":["pharmacy","tna"],"Product Designer":["pharmacy","tna"],
  "Entrepreneur":["tna"],"Founder":["tna"],"Brand Strategist":["tna","casino"],"Marketer":["tna","casino"],"Manager":["tna","culture"],"A&R":["culture","tna"],
  "Photographer's Agent":["tna","pharmacy"],"Event Organizer":["tna","hq"],
  /* more titles, lab by lab (2026-11-05) */
  "Fine Artist":["pharmacy"],"Digital Artist":["pharmacy"],"Concept Artist":["pharmacy","akatsuki"],"Sketch Artist":["pharmacy"],"Portrait Artist":["pharmacy"],"Watercolorist":["pharmacy"],"Calligrapher":["pharmacy"],"Collage Artist":["pharmacy"],"Installation Artist":["pharmacy"],"Performance Artist":["pharmacy","culture"],"Street Artist":["pharmacy"],"Graffiti Artist":["pharmacy"],"Ceramicist":["pharmacy"],"Glass Artist":["pharmacy"],"Woodworker":["pharmacy"],"Architect":["pharmacy","tna"],"Art Teacher":["pharmacy"],"Filmmaker":["pharmacy"],"Director":["pharmacy"],"Photojournalist":["pharmacy","casino"],
  "Composer":["culture"],"Songwriter":["culture"],"Vocalist":["culture"],"Guitarist":["culture"],"Drummer":["culture"],"Pianist":["culture"],"Mixing Engineer":["culture"],"Dancer":["culture","pharmacy"],"Choreographer":["culture","pharmacy"],"Music Video Director":["culture","pharmacy"],
  "Jewelry Designer":["fashion","pharmacy"],"Textile Artist":["fashion","pharmacy"],"Metalsmith":["fashion","pharmacy"],"Makeup Artist":["fashion"],"Hairstylist":["fashion"],"Pattern Maker":["fashion"],"Embroiderer":["fashion"],"Shoe Designer":["fashion"],"Creative Director":["fashion","tna"],"Vintage Reseller":["fashion","tna"],
  "Comic Artist":["akatsuki","pharmacy"],"Webtoon Artist":["akatsuki","pharmacy"],"Fan Artist":["akatsuki","pharmacy"],"Figure Sculptor":["akatsuki","pharmacy"],"Voice Actor":["akatsuki","culture"],"VTuber":["akatsuki"],
  "Editor":["casino"],"Reporter":["casino"],"Critic":["casino"],"Columnist":["casino"],"Blogger":["casino"],"Podcaster":["casino","culture"],"Poet":["casino"],"Author":["casino"],"Screenwriter":["casino","pharmacy"],"Playwright":["casino","pharmacy"],"Spoken Word Artist":["casino","culture"],
  "Investor":["tna"],"Publicist":["tna","casino"],"Talent Manager":["tna","culture"],"Art Dealer":["tna","pharmacy"],"Gallerist":["tna","pharmacy"],"Promoter":["tna","culture"],"Merch Maker":["tna","fashion"],"Consultant":["tna"],
  "Collector":["hq","pharmacy"],"Community Builder":["hq","tna"],"Art Lover":["hq"],
};

/* When the old channels stopped being rooms. Set once, on the first boot
   of this version; posts from before it carry their channel's tag. */
db.exec(`CREATE TABLE IF NOT EXISTS place_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
db.prepare(`INSERT OR IGNORE INTO place_meta (key, value) VALUES ('cutover', ?)`).run(String(Date.now()));
const PLACE_CUTOVER = Number(db.prepare(`SELECT value FROM place_meta WHERE key = 'cutover'`).get().value);

/* #tags in a caption: letters, numbers, underscore, 2–30 long. Not inside
   a link (…/#x) or an HTML entity (&#39;). Lowercase, deduped. */
const TAG_RE = /(^|[^\w&#/])#([a-z0-9_]{2,30})(?![\w])/gi;
function bodyTags(body) {
  const out = new Set();
  for (const m of String(body || "").replace(/https?:\/\/\S+/g, " ").matchAll(TAG_RE)) out.add(m[2].toLowerCase());
  return [...out];
}
function rowTags(row) {
  const t = bodyTags(row.body);
  const old = (row.created_at ?? row.createdAt) < PLACE_CUTOVER ? CHANNEL_TAG[row.channel] : null;
  if (old && !t.includes(old)) t.push(old);
  return t;
}
const cleanTag = (s) => String(s || "").replace(/^#/, "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 30);
const placeOr404 = (req, res) => { const p = PLACES[req.params.lab]; if (!p) res.status(404).json({ error: "Lab not found." }); return p; };
const inList = (arr) => arr.map((c) => `'${c.replace(/'/g, "")}'`).join(",");

/* Candidate rows for a tag: the caption mentions it, or the post is from
   before the cutover in a channel that carries it. rowTags() then checks
   the exact word (#photo isn't #photography). */
function tagCandidates(tag, channels, { workOnly = false, since = 0, limit = 400 } = {}) {
  const fromCh = Object.entries(CHANNEL_TAG).filter(([c, t]) => t === tag && (!channels || channels.includes(c))).map(([c]) => c);
  const where = [`(p.body LIKE ? ${fromCh.length ? `OR (p.channel IN (${inList(fromCh)}) AND p.created_at < ${PLACE_CUTOVER})` : ""})`];
  if (channels) where.push(`p.channel IN (${inList(channels)})`);
  if (workOnly) where.push(`p.is_work = 1`);
  if (since) where.push(`p.created_at >= ${Number(since)}`);
  return db.prepare(`SELECT p.id, p.body, p.channel, p.created_at, p.is_work FROM posts p WHERE ${where.join(" AND ")} ORDER BY p.created_at DESC LIMIT ${limit}`)
    .all(`%#${tag}%`).filter((r) => rowTags(r).includes(tag));
}

/* Posts by id, shaped like every other feed, with their tags, in the order
   given, minus anyone the viewer has blocked. */
function placePosts(ids, req) {
  if (!ids.length) return [];
  const hidden = req.user ? blockedIds(req.user.id) : new Set();
  const rows = feedRows({ ids, viewerId: req.user?.id, limit: ids.length }).filter((r) => !hidden.has(r.author_username));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const at = new Map(ids.map((id, i) => [Number(id), i]));   // keep the order asked for (rising is by score)
  // tournament entries say so (a published event; a disqualified entry is just a post again)
  const ent = new Map(db.prepare(`SELECT e.post_id, v.slug, v.title FROM event_entries e JOIN events v ON v.id = e.event_id
    WHERE v.published = 1 AND e.dq_reason IS NULL AND e.post_id IN (${ids.map(Number).filter(Number.isFinite).join(",")})`).all()
    .map((r) => [r.post_id, { slug: r.slug, title: r.title }]));
  return shapePosts(rows).map((p) => ({ ...p, tags: rowTags(byId.get(p.id) || p), ...(ent.has(p.id) ? { entry: ent.get(p.id) } : {}) }))
    .sort((a, b) => at.get(a.id) - at.get(b.id));
}

/* The tournament running in this lab: published, open (or finished in the
   last two weeks), posting into one of the lab's channels, with entries. */
function labEvent(P) {
  for (const ev of db.prepare(`SELECT * FROM events WHERE published = 1 AND channel IN (${inList(P.channels)}) ORDER BY id DESC`).all()) {
    tickEvent(ev);
    const ph = phaseAt(evJSON(ev.schedule, []));
    if (ph.phase === "upcoming" || evJSON(ev.state, {}).void) continue;
    if (ph.phase === "results" && Date.now() - (ph.start || 0) > 14 * 86400000) continue;
    const n = db.prepare(`SELECT COUNT(*) n FROM event_entries WHERE event_id = ? AND dq_reason IS NULL`).get(ev.id).n;
    if (n) return { slug: ev.slug, title: ev.title, n, id: ev.id };
  }
  return null;
}

/* The most used tags among some posts. */
function topTags(rows, n = 12) {
  const c = new Map();
  for (const r of rows) for (const t of rowTags(r)) c.set(t, (c.get(t) || 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([tag, count]) => ({ tag, count }));
}

app.get("/api/places", (_req, res) => res.json({ places: PLACES }));

/* Talk: one conversation per lab — every channel's history, newest 50.
   Pins: the newest three pinned anywhere in the lab (v1.2 — a post pinned
   from /admin in an old channel used to vanish; pins are kept per channel). */
app.get("/api/labs/:lab/feed", auth, (req, res) => {
  const P = placeOr404(req, res); if (!P) return;
  const ids = db.prepare(`SELECT id FROM posts WHERE channel IN (${inList(P.channels)}) ORDER BY created_at DESC LIMIT 50`).all().map((r) => r.id);
  const hidden = blockedIds(req.user.id);
  const pinIds = db.prepare(`SELECT post_id FROM channel_pins WHERE channel IN (${inList(P.channels)}) ORDER BY created_at DESC LIMIT 3`).all().map((r) => r.post_id);
  const pins = shapePosts(pinIds.map((id) => feedRows({ postId: id, limit: 1 })[0]).filter(Boolean));
  res.json({ lab: req.params.lab, home: P.home, posts: placePosts(ids, req), pins: pins.filter((p) => !hidden.has(p.author.username)) });
});

/* Work: everything made here, optionally one #tag; plus the lab's tags. */
/* 2026-10-21 ("searching the archive doesn't make sense"): the Work grid is the
   archive — it keeps scrolling back in time. ?before=<created_at> gives the next
   page of older pieces; `more` says whether there are any. */
const WORK_PAGE = 60;
app.get("/api/labs/:lab/work", auth, (req, res) => {
  const P = placeOr404(req, res); if (!P) return;
  const tag = cleanTag(req.query.tag), before = Number(req.query.before) || 0;
  const lev = labEvent(P), evOn = !!lev && req.query.event === lev.slug;
  const cut = before ? `AND created_at < ${before}` : "";
  let ids = evOn
    ? db.prepare(`SELECT post_id id FROM event_entries WHERE event_id = ? AND dq_reason IS NULL ORDER BY created_at DESC LIMIT 120`).all(lev.id).map((r) => r.id)
    : tag
    ? tagCandidates(tag, P.channels, { workOnly: true, limit: 400 }).filter((r) => !before || r.created_at < before).slice(0, WORK_PAGE + 1).map((r) => r.id)
    : db.prepare(`SELECT id FROM posts WHERE channel IN (${inList(P.channels)}) AND is_work = 1 ${cut} ORDER BY created_at DESC LIMIT ${WORK_PAGE + 1}`).all().map((r) => r.id);
  const more = !evOn && ids.length > WORK_PAGE; if (more) ids = ids.slice(0, WORK_PAGE);
  const recent = db.prepare(`SELECT body, channel, created_at FROM posts WHERE channel IN (${inList(P.channels)}) ORDER BY created_at DESC LIMIT 400`).all();
  res.json({ lab: req.params.lab, tag: evOn ? null : tag || null, posts: placePosts(ids, req), more, tags: topTags(recent, 16).filter((t) => !PLAIN_TAGS.has(t.tag)),
    event: lev ? { slug: lev.slug, title: lev.title, n: lev.n } : null, eventOn: evOn ? lev.slug : null, leads: leadsFor(req.params.lab) });
});

/* The labs list: each genre explained by its #tags — its own first (so a
   new or quiet lab still says what it's for), then what people use most
   there. Generic room names don't count as tags here. (v1.1, 2026-10-09) */
const GENRE_TAGS = {
  hq: ["collab", "intro", "wip"], pharmacy: ["painting", "graphicdesign", "photography", "illustration", "drawing", "digitalart", "sculpture", "film"], culture: ["beats", "feedback", "tracks"],
  fashion: ["streetwear", "clothingdesign", "styling", "modeling", "drops"], akatsuki: ["manga", "anime", "ideas"], casino: ["news", "magazine", "promos"],
  tna: ["opportunities", "coding", "finance"],
};
const PLAIN_TAGS = new Set(["chat", "general", "creators"]);
app.get("/api/labs/tags", auth, (_req, res) => {
  const tags = {};
  for (const [lab, P] of Object.entries(PLACES)) {
    const rows = db.prepare(`SELECT body, channel, created_at FROM posts WHERE channel IN (${inList(P.channels)}) ORDER BY created_at DESC LIMIT 400`).all();
    const used = topTags(rows, 20).map((t) => t.tag).filter((t) => !PLAIN_TAGS.has(t));
    tags[lab] = [...new Set([...GENRE_TAGS[lab], ...used])].slice(0, Math.max(8, GENRE_TAGS[lab].length + 4));   // room for what people use, too
  }
  res.json({ tags });
});

/* A #tag across every lab: the work that carries it first, then the talk. */
app.get("/api/tags/:tag", auth, (req, res) => {
  const tag = cleanTag(req.params.tag);
  if (tag.length < 2) return res.status(400).json({ error: "Enter a valid tag." });
  const all = tagCandidates(tag, null, { limit: 600 });
  const work = [...all.filter((r) => r.is_work), ...all.filter((r) => !r.is_work)].slice(0, 120);
  const labs = {};
  for (const r of all) { const l = LAB_OF[r.channel]; if (l) labs[l] = (labs[l] || 0) + 1; }
  res.json({ tag, count: all.length, labs, posts: placePosts(work.map((r) => r.id), req) });
});

/* Tags people use, for suggestions while writing a caption. */
app.get("/api/tags", auth, (req, res) => {
  const P = PLACES[req.query.lab] || null;
  const rows = db.prepare(`SELECT body, channel, created_at FROM posts ${P ? `WHERE channel IN (${inList(P.channels)})` : ""} ORDER BY created_at DESC LIMIT 800`).all();
  const q = cleanTag(req.query.q);
  res.json({ tags: topTags(rows, 40).filter((t) => !q || t.tag.startsWith(q)).slice(0, 12) });
});
