/* ================================================================
   AUTH  (2026-11-14: signing in takes as long for a name nobody has as for one somebody has; connector keys accepted 2026-10-27; visit days 2026-10-29)
================================================================ */
/* Checked on EVERY authenticated request. A suspension that only removes
   sessions is worthless the moment they log back in. */
function auth(req, res, next) {
  const header = req.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Log in to continue." });
  /* A connector key (server/connector/oauth.js) stands in for its admin on GET +
     the allowed admin routes only; mcpSession() answers null for anything else. */
  const s = q.sessionByToken.get(token) || mcpSession(token, req);
  if (!s) return res.status(401).json({ error: "Your session has expired. Log in again." });
  req.user = q.userById.get(s.user_id);
  req.token = token;
  if (!req.user) return res.status(401).json({ error: "This account is no longer available." });
  /* Checked on EVERY request, not just at login. A suspension that only
     kills existing sessions is undone the moment they sign back in. */
  if (req.user.suspended) {
    db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(req.user.id);
    return res.status(403).json({ error: "This account is suspended.", suspended: true });
  }
  /* 2026-10-27: an account on a throwaway email (server/trust/honest) can look, but not post, vote, like or
     message until it has a real one — "any accounts not meeting standards have to update". */
  if (req.method !== "GET" && emailThrowaway(req.user.email) && !/^\/api\/auth\/(email|logout|resend)$/.test(req.path))
    return res.status(403).json({ error: "Temporary email addresses can't post, vote, or like. Add a permanent email first.", fixEmail: true });
  if (!req.mcp) memberDay(req.user.id);   // "came back today" (server/trust/visits)
  next();
}
// optional auth: attaches req.user if a valid token is present, else continues
function maybeAuth(req, _res, next) {
  const header = req.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (token) {
    const s = q.sessionByToken.get(token);
    const u = s && q.userById.get(s.user_id);
    if (u && !u.suspended) req.user = u;   // a suspended account is nobody here too (2026-11-15)
  }
  next();
}
/* The address as the router reads it: any capitals, a trailing slash (2026-11-15). Express matches /api/auth/Register
   and /api/auth/register/ to the same route, so a check that compares req.path letter for letter is skipped by either. */
const routePath = (req) => String(req.path || "").toLowerCase().replace(/\/+$/, "") || "/";

function baseUrl(req) {
  let u = (process.env.PUBLIC_URL || "").trim();
  if (u) {
    if (!/^https?:\/\//i.test(u)) u = "https://" + u; // tolerate a pasted host with no scheme
    return u.replace(/\/+$/, "");                       // and a stray trailing slash
  }
  return `${req.protocol}://${req.get("host")}`;
}

async function issueVerification(user, req) {
  q.clearVerifyTokens.run(user.id);
  const token = randomBytes(24).toString("hex");
  const ttl = Date.now() + 24 * 60 * 60 * 1000;
  q.makeVerifyToken.run(token, user.id, ttl, Date.now());
  const url = `${baseUrl(req)}/api/auth/verify?token=${token}`;
  const result = await sendVerifyEmail(user.email, user.display_name, url);
  // Link on screen only on a laptop with no mail set up (mailLinkOk, server/core/guard).
  return { ...result, url: mailLinkOk(result) ? url : undefined };
}

/* Live username check for the sign-up flow. Same rule as register below;
   when a name is taken it offers up to three that are free. Usernames are
   public (every profile has a URL), so answering this leaks nothing. */
app.get("/api/auth/username", rateLimit({ max: 120, windowMs: 600000 }), (req, res) => {
  const u = String(req.query.u || "").trim().toLowerCase();
  const valid = (x) => /^[a-z0-9._]{2,20}$/.test(x) && !x.endsWith(".");   // a final "." falls off shared links
  if (!valid(u)) return res.json({ available: false, valid: false, suggestions: [] });
  if (!q.userByName.get(u)) return res.json({ available: true, valid: true, suggestions: [] });
  const base = u.slice(0, 16).replace(/[._]+$/, "");
  const tries = [base + "_", base + ".labs", base + "_tnl", ...[0, 1, 2, 3].map(() => base + Math.floor(10 + Math.random() * 90))];
  const suggestions = [];
  for (const t of tries) {
    if (suggestions.length >= 3) break;
    if (valid(t) && !suggestions.includes(t) && !q.userByName.get(t)) suggestions.push(t);
  }
  res.json({ available: false, valid: true, suggestions });
});

app.post("/api/auth/register", rateLimit({ max: 5, windowMs: 3600000 }), async (req, res) => {
  // The door can be closed from the dashboard.
  if (!settingBool("signupsOpen")) {
    return res.status(403).json({ error: "LABS is invite only right now." });
  }
  const { username, displayName, role, roles, password } = req.body || {};
  /* Continue with Google / Apple / Facebook (server/auth/oauth): a ticket stands in for the email and password. */
  const tk = req.body?.oauth ? oauthTicket(req.body.oauth) : null;
  if (req.body?.oauth && !tk) return res.status(410).json({ error: "This login expired. Tap Continue with Google, Apple, or Facebook again." });
  const email = tk ? tk.email : req.body?.email;
  const roleList = Array.isArray(roles) ? roles.filter(r=>typeof r==="string"&&r.trim()).slice(0,5) : (role ? [role] : []);
  if (!/^[a-z0-9._]{2,20}$/.test(username || "") || username.endsWith(".")) return res.status(400).json({ error: "Enter a valid username." });
  if (!displayName?.trim()) return res.status(400).json({ error: "Enter your name." });
  if (!/^\S+@\S+\.\S+$/.test(email || "")) return res.status(400).json({ error: "Enter a valid email address." });
  if (emailThrowaway(email)) return res.status(400).json({ error: "Temporary email addresses aren't allowed. Use a permanent email." });   // server/trust/honest
  if (!tk) { const pwBad = pwProblem(password, { username, email }); if (pwBad) return res.status(400).json({ error: pwBad }); }   // server/auth/passwords
  if (q.userByName.get(username)) return res.status(409).json({ error: "That username isn't available." });
  if (db.prepare(`SELECT 1 FROM users WHERE email = ? COLLATE NOCASE`).get(email.trim()))   // capitals don't make a new address (2026-11-15)
    return res.status(409).json({ error: "An account with this email already exists." });

  const hash = await bcrypt.hash(tk ? randomBytes(24).toString("hex") : password, 10);   // with a ticket: no password to log in with
  const info = q.createUser.run(username, displayName.trim().slice(0, 40), email.trim(), roleList[0] || "Member", hash, Date.now());   // 40, as Edit profile allows: the name goes into the confirm email (2026-11-15)
  db.prepare(`UPDATE users SET roles = ? WHERE id = ?`).run(JSON.stringify(roleList), info.lastInsertRowid);
  const user = q.userById.get(info.lastInsertRowid);
  const token = randomBytes(24).toString("hex");
  q.createSession.run(token, user.id, Date.now());
  ensureAdmin(); // the very first signup becomes the founder/admin
  if (tk) { oauthJoined(user.id, req.body.oauth); return res.json({ token, user: publicUser(q.userById.get(user.id)), mailSent: false, oauth: true }); }
  const fresh = q.userById.get(user.id);
  /* If email is broken, this is the switch that stops it costing you
     members. Flip it in the dashboard; people are verified on arrival. */
  if (settingBool("autoVerify")) {
    q.markVerified.run(user.id);
    const done = q.userById.get(user.id);
    console.log(`[auth] @${done.username} auto-verified (autoVerify is on)`);
    return res.json({ token, user: publicUser(done), mailSent: false, autoVerified: true });
  }
  const mail = await issueVerification(fresh, req);
  res.json({ token, user: publicUser(fresh), mailSent: mail.sent, verifyUrl: mail.url });
});

/* Click-through from the email. A real page, not JSON — this is often the
   first thing a new member sees, so it shouldn't look like an API error. */
app.get("/api/auth/verify", (req, res) => {
  const row = q.verifyToken.get(String(req.query.token || ""));
  const page = (title, msg, state) => lookPage({
    title: `${title} — LABS`, center: true,
    body: `${lookEyebrow(state === "ok" ? "Welcome" : "Account")}
${lookIcon(state === "ok" ? "check" : "alert")}
<h1>${title}</h1>
<p class="p">${msg}</p>
<a class="btn" href="/">${state === "ok" ? "Enter the lab" : "Back to LABS"}</a>
${state === "expired" ? `<p class="cap" style="margin-top:18px">Log in and tap <b>Resend</b> in the banner at the top to get a new link.</p>` : ""}
${state === "ok" ? `<script>setTimeout(()=>location.href="/",2500)</script>` : ""}`,
  });

  if (!row) {
    // Either a bad link, or one that already worked — those look identical
    // once the token is consumed, so don't accuse anyone of anything.
    return res.status(400).send(page("Link no longer valid",
      "This link has been used or has expired. If you already confirmed your email, log in.", "used"));
  }
  if (row.expires_at < Date.now()) {
    return res.status(400).send(page("Link expired", "Verification links expire after 24 hours.", "expired"));
  }
  q.markVerified.run(row.user_id);
  q.clearVerifyTokens.run(row.user_id);
  const u = q.userById.get(row.user_id);
  console.log(`[auth] @${u?.username} verified`);
  res.send(page("Entry submitted", "Your account is ready.", "ok"));
});

/* Resend, with a real cooldown. Without one, an impatient person taps five
   times, sends five links, and the first four stop working — which reads
   as "the app is broken". */
app.post("/api/auth/resend", auth, rateLimit({ max: 4, windowMs: 900000, key: "user" }), async (req, res) => {
  if (req.user.email_verified) return res.json({ ok: true, already: true });
  const last = db.prepare(`SELECT created_at FROM verify_tokens WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`)
    .get(req.user.id);
  if (last && Date.now() - last.created_at < 60000) {
    const wait = Math.ceil((60000 - (Date.now() - last.created_at)) / 1000);
    return res.status(429).json({ error: `Email sent. Check your inbox, or try again in ${wait}s` });
  }
  const mail = await issueVerification(req.user, req);
  res.json({ ok: true, mailSent: mail.sent, verifyUrl: mail.url, email: req.user.email });
});

/* Lets the app notice you verified in another tab without a reload. */
app.get("/api/auth/status", auth, (req, res) => {
  res.json({ verified: !!req.user.email_verified, email: req.user.email });
});

/* Emails are stored as typed, so look them up case-insensitively.
   Exact match first; older rows could differ only by case. */
function usersByEmail(email) {
  const e = String(email || "").trim();
  if (!e) return [];
  const exact = db.prepare(`SELECT * FROM users WHERE email = ?`).get(e);
  if (exact) return [exact];
  return db.prepare(`SELECT * FROM users WHERE LOWER(TRIM(email)) = ? ORDER BY email_verified DESC, id`).all(e.toLowerCase());   // the confirmed one first, then the oldest (2026-11-15)
}

const NOBODY_HASH = bcrypt.hashSync(randomBytes(24).toString("hex"), 10);
/* Log in with a username or an email. Usernames can't contain "@"
   (see register), so anything shaped like an address is an email;
   a leading "@" on a handle is just how people type it. */
app.post("/api/auth/login", rateLimit({ max: 8, windowMs: 900000 }),
  rateLimitBy((req) => String(req.body?.identifier ?? req.body?.username ?? "").replace(/^@/, ""), { max: 10, windowMs: 900000 }), async (req, res) => {
  const body = req.body || {};
  const id = String(body.identifier ?? body.username ?? "").trim();
  const password = String(body.password || "");
  let candidates = [];
  if (/^[^@\s]+@[^@\s]+$/.test(id)) {
    candidates = usersByEmail(id);
  } else {
    const name = id.replace(/^@/, "");
    const u = q.userByName.get(name) || q.userByName.get(name.toLowerCase());
    if (u) candidates = [u];
  }
  let user = null;
  for (const c of candidates) {
    if (await bcrypt.compare(password, c.password_hash)) { user = c; break; }
  }
  /* Nobody by that name: check the password against a made-up one anyway, so
     how long the answer takes doesn't say which names and emails have accounts. */
  if (!candidates.length) await bcrypt.compare(password, NOBODY_HASH);
  if (!user) return res.status(401).json({ error: "Incorrect username, email, or password." });
  const token = randomBytes(24).toString("hex");
  q.createSession.run(token, user.id, Date.now());
  res.json({ token, user: publicUser(user) });
});

app.post("/api/auth/logout", auth, (req, res) => {
  q.deleteSession.run(req.token);
  res.json({ ok: true });
});

app.get("/api/me", auth, (req, res) => res.json({ user: { ...publicUser(req.user), fixEmail: emailThrowaway(req.user.email) } }));
/* A real email in place of a throwaway one (or any change of address): confirmed again from the new inbox. */
app.post("/api/auth/email", auth, rateLimit({ max: 4, windowMs: 900000, key: "user" }), async (req, res) => {
  const email = String(req.body?.email || "").trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: "Enter a valid email address." });
  if (emailThrowaway(email)) return res.status(400).json({ error: "Temporary email addresses aren't allowed. Use a permanent email." });
  if (email.toLowerCase() === String(req.user.email).toLowerCase()) return res.status(400).json({ error: "This is already your email." });
  if (db.prepare(`SELECT 1 FROM users WHERE email = ? COLLATE NOCASE AND id != ?`).get(email, req.user.id)) return res.status(409).json({ error: "An account with this email already exists." });
  /* 2026-11-15 (the audit): moving an account off a real address takes its password — a signed-in phone alone could
     move the account to someone else's email and then reset the password. Replacing a throwaway address (the only
     place the app offers this) stays as it was. Every other device is signed out, open reset links go, and the old
     address is told. */
  const old = String(req.user.email || ""), real = !emailThrowaway(old);
  if (real && !(await bcrypt.compare(String(req.body?.password || ""), req.user.password_hash)))
    return res.status(403).json({ error: "Enter your password to change your email.", needPassword: true });
  db.prepare(`UPDATE users SET email = ?, email_verified = 0 WHERE id = ?`).run(email, req.user.id);
  db.prepare(`DELETE FROM sessions WHERE user_id = ? AND token != ?`).run(req.user.id, req.token);
  db.prepare(`DELETE FROM reset_tokens WHERE user_id = ?`).run(req.user.id);
  if (real && req.user.email_verified && MAIL_ENABLED) sendEmailChangedEmail(old, req.user.display_name || req.user.username, baseUrl(req)).catch(() => {});
  const mail = await issueVerification({ ...req.user, email }, req);
  console.log(`[auth] @${req.user.username} changed email`);
  res.json({ ok: true, email, mailSent: mail.sent, verifyUrl: mail.url });
});

// Look around unverified; contribute only once the email is confirmed.
/* An account is full access. Confirmation mail still goes out and still
   works, it just doesn't hold anyone at the door — links get disabled when
   a message lands in spam, which stranded the first outside signup.
   Money is unaffected: listing and buying need Stripe onboarding. */
function verified(req, res, next) {
  next();
}

/* ================================================================
   POSTS & FEED
================================================================ */
/* The Showroom feed — work across every lab, newest first. `work=1`
   returns only posts carrying actual output (an image or a beat), so
   the front page is a portfolio wall, not chatter. */
/* The line between the storefront and the workshop.
   PUBLIC: the Showroom, the Market, profiles, search — the things that
   explain what TNL is to someone who's never heard of it.
   MEMBERS ONLY: the labs. That's where people actually talk, and it's not
   a marketing surface. You get in by joining. */
app.get("/api/feed", auth, (req, res) => {
  const workOnly = req.query.work === "1";
  const rows = feedRows({
    channel: req.query.channel,
    viewerId: req.user?.id,
    workOnly,
    limit: workOnly ? 120 : 50,
  });
  const hidden = req.user ? blockedIds(req.user.id) : new Set();
  /* The Showroom is a wall of work you can see: a picture or a video. A
     text-only post lives on its profile and in its lab (2026-10-28: "Hi"
     showed up as an empty loop card). */
  const shown = (r) => !hidden.has(r.author_username) && (!workOnly || r.image_url || r.video_url);
  res.json({
    posts: shapePosts(rows.filter(shown)),
    pins: req.query.channel ? pinsFor(String(req.query.channel)).filter((p) => !hidden.has(p.author.username)) : undefined,
  });
});

app.post("/api/posts", auth, verified, rateLimit({ max: 20, windowMs: 60000, key: "user" }), (req, res) => {
  const { channel, body, mediaW, mediaH, isWork, images, audioTrackId } = req.body || {};
  const beat = null;   // loops are gone from LABS (2026-10-28): a "beat" in the request is ignored
  // Media must be a file uploaded here — never someone else's URL.
  const up = (v) => (typeof v === "string" && /^\/uploads\/[A-Za-z0-9._-]+$/.test(v) ? v : null);
  let mw = mediaW, mh = mediaH;
  let imageUrl = up(req.body?.imageUrl), videoUrl = up(req.body?.videoUrl), thumbUrl = up(req.body?.thumbUrl);

  /* Music rides on the post — the id must point at a real library track
     (Instagram model: pick a sound from the catalog, never a raw file). */
  const atrk = (() => { const n = Number(audioTrackId);
    if (!Number.isInteger(n) || n <= 0) return null;
    return db.prepare(`SELECT id, duration_ms FROM tracks WHERE id = ?`).get(n) || null; })();
  const atid = atrk ? atrk.id : null;
  /* Which part of the song (2026-10-25): a start in ms, inside the song, never so late that nothing's left to play. */
  const astart = (() => { if (!atrk) return 0; const n = Math.round(Number(req.body?.audioStart) || 0);
    const max = atrk.duration_ms ? Math.max(0, atrk.duration_ms - 1000) : 0; return Math.max(0, atrk.duration_ms ? Math.min(n, max) : n); })();

  /* Several images, one post. Most lab chat is exactly this: someone drops
     four refs mid-sentence and it's ONE thought, not four posts.
     image_url stays the first one, so old posts, link previews and OG tags
     keep working with no special-casing anywhere. */
  const gallery = Array.isArray(images)
    ? images.filter((i) => i && typeof i.url === "string" && /^\/uploads\/[A-Za-z0-9._-]+$/.test(i.url)).slice(0, 10)
      .map((i) => {
        const own = (v) => (typeof v === "string" && /^\/uploads\/[A-Za-z0-9._-]+$/.test(v) ? v : null);
        const px = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 && Number(v) <= 20000 ? Number(v) : null);
        /* The original, a feed copy (tw wide) and a grid copy (sw wide) —
           the widths let the browser pick the right one (srcset). */
        const g = { url: i.url, thumb: own(i.thumb) || i.url, w: px(i.w), h: px(i.h) };
        if (own(i.thumb) && px(i.tw)) g.tw = px(i.tw);
        if (own(i.sm) && px(i.sw)) { g.sm = own(i.sm); g.sw = px(i.sw); }
        if (own(i.video)) g.video = own(i.video);   // a video slide (2026-10-30): url/thumb are its still frame
        return g;
      })
    : [];
  /* One slide left and it's a video: that's a video post, its frame the cover. */
  if (gallery.length === 1 && gallery[0].video && !videoUrl) { const v = gallery.pop(); videoUrl = v.video; thumbUrl = v.url; mw = v.w; mh = v.h; }
  const first = gallery[0];

  if (!body?.trim() && !beat && !imageUrl && !videoUrl && !first) return res.status(400).json({ error: "Add a photo, video, or text to post." });
  // Beats are always work. Chat media is only work if the author says so.
  const work = beat ? 1 : (isWork ? 1 : 0);
  const info = q.createPost.run(
    req.user.id, channel || "general", (body || "").trim(),
    beat ? JSON.stringify(beat) : null,
    (first ? first.url : imageUrl) || null, videoUrl || null,
    (first ? first.thumb : thumbUrl) || null,
    Number(first ? first.w : mw) || null, Number(first ? first.h : mh) || null,
    work, null,
    /* Kept for one picture too since 2026-10-07: it carries the copies'
       widths. The client still only makes a carousel from 2 or more. */
    gallery.length > 1 || gallery.some((g) => g.tw || g.sm) ? JSON.stringify(gallery) : null,
    atid,
    Date.now()
  );
  if (astart) db.prepare(`UPDATE posts SET audio_start = ? WHERE id = ?`).run(astart, Number(info.lastInsertRowid));   // which part of the song
  applyExtras(Number(info.lastInsertRowid), req.body, req.user.id);   // tags, place, comments off
  for (const v of [videoUrl, ...gallery.map((g) => g.video)]) if (v) queueFeedVideo(v);   // a light copy for the feed, in the background
  const row = feedRows({ authorId: req.user.id, viewerId: req.user.id, limit: 1 })
    .find((r) => r.id === Number(info.lastInsertRowid));
  /* A reply in a lab quotes a message from the same room. */
  const quoted = Number(req.body?.replyTo) ? q.postById.get(Number(req.body.replyTo)) : null;
  if (quoted && quoted.channel === (channel || "general") && quoted.channel !== "profile") {
    db.prepare(`UPDATE posts SET reply_to = ? WHERE id = ?`).run(quoted.id, row.id);
    row.reply_to = quoted.id;
    if (quoted.author_id !== req.user.id && !isBlocked(quoted.author_id, req.user.id))
      notify(quoted.author_id, req.user.id, "reply", row.id, (body || "").trim().slice(0, 80));
  }
  const post = shapePost(row);
  notifyMentions(post.body, req.user.id, post.id, "mention");
  if (!first && !imageUrl && !videoUrl && !beat) previewLater("post", post.id, post.body);
  /* BandLab move, TNL economy: publishing a remix credits the original.
     Rep uses the existing share_received kind — a remix IS your work
     re-circulating. Self-remixes earn nothing. */
  if (beat?.remixOf?.postId) {
    const op = db.prepare(`SELECT author_id FROM posts WHERE id = ?`).get(Number(beat.remixOf.postId));
    if (op && op.author_id !== req.user.id) {
      awardRep(op.author_id, "share_received", post.id);
      notify(op.author_id, req.user.id, "share", post.id, `remixed "${(beat.remixOf.name || "your loop").slice(0, 60)}".`);
    }
  }
  broadcast("post", post);
  res.json({ post });
});

/* Like / unlike — toggling. Liking someone else's post awards THEM rep. */
/* Like. The client sends the state it wants ({ liked: true|false }) so two
   quick taps can't cross in flight and flip it the wrong way; with no body
   it still toggles, for older clients. Returns the state and the count. */
const likeCountQ = db.prepare(`SELECT COUNT(*) AS n FROM likes WHERE post_id = ?`);
app.post("/api/posts/:id/like", auth, verified, (req, res) => {
  const post = q.postById.get(Number(req.params.id));
  if (!post) return res.status(404).json({ error: "Post not found." });
  const already = !!q.likeExists.get(post.id, req.user.id);
  const liked = typeof req.body?.liked === "boolean" ? req.body.liked : !already;
  if (liked !== already) {
    if (liked) {
      q.like.run(post.id, req.user.id, Date.now());
      if (post.author_id !== req.user.id) { awardRep(post.author_id, "like_received", post.id); notify(post.author_id, req.user.id, "like", post.id); }
    } else {
      q.unlike.run(post.id, req.user.id);
      if (post.author_id !== req.user.id) revokeRep(post.author_id, "like_received", post.id);
    }
  }
  const likeCount = likeCountQ.get(post.id).n;
  // Everyone else only needs the new number; whether YOU like it is yours.
  if (liked !== already) broadcast("like", { postId: post.id, likeCount });
  res.json({ liked, likeCount });
});

/* Share — reposts an existing post into a channel. Awards the ORIGINAL author rep. */
app.post("/api/posts/:id/share", auth, verified, (req, res) => {
  const original = q.postById.get(Number(req.params.id));
  if (!original) return res.status(404).json({ error: "Post not found." });
  const target = (req.body?.channel || original.channel).trim();
  const info = q.createPost.run(
    req.user.id, target, req.body?.comment?.trim() || "",
    original.beat_json, original.image_url, original.video_url,
    original.thumb_url, original.media_w, original.media_h, 0, original.id,
    original.images,   // a shared series is still a series
    original.audio_track_id,   // and it keeps its sound
    Date.now()
  );
  if (original.audio_start) db.prepare(`UPDATE posts SET audio_start = ? WHERE id = ?`).run(original.audio_start, Number(info.lastInsertRowid));   // …from the same part of the song
  if (original.author_id !== req.user.id) { awardRep(original.author_id, "share_received", original.id); notify(original.author_id, req.user.id, "share", original.id); }
  const row = feedRows({ authorId: req.user.id, viewerId: req.user.id, limit: 1 })
    .find((r) => r.id === Number(info.lastInsertRowid));
  const post = shapePost(row);
  broadcast("post", post);
  res.json({ post });
});

/* ================================================================
   IMAGE UPLOAD
   The browser compresses/resizes before sending, so we receive a
   modest base64 data URL. We validate by MAGIC BYTES rather than by
   trusting the declared mime type, then write a random filename —
   never anything derived from user input.
================================================================ */
