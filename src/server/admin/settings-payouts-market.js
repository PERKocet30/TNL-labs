/* SETTINGS · PAYOUTS · MARKET — 2026-11-20 (the Market meta carries the company's legal name for its footer). */
/* ---- settings. Change the app without a deploy. ---- */
app.get("/api/admin/settings", auth, admin, (req, res) => {
  res.json({ settings: allSettings(), defaults: SETTING_DEFAULTS });
});

app.patch("/api/admin/settings", auth, admin, (req, res) => {
  const patch = req.body || {};
  const changed = [];
  for (const [k, v] of Object.entries(patch)) {
    if (setSetting(k, v, req.user.id)) changed.push(k);
  }
  if (changed.length) console.log(`[admin] @${req.user.username} changed: ${changed.join(", ")}`);
  res.json({ ok: true, changed, settings: allSettings() });
});

/* The dashboard page. Gated in the browser too, but the real gate is every
   endpoint above — the page is inert without a valid admin token. */
app.get("/admin", (_req, res) => res.sendFile(join(__dirname, "..", "public", "admin.html")));

/* ================================================================
   MARKET — peer-to-peer listings. Anyone verified can sell.
================================================================ */
const CATEGORIES = [...TAX_CATS.keys()];   // grouped, with sizes and details: server/market/taxonomy (2026-10-18)
const CONDITIONS = ["New", "Deadstock", "Like New", "Good", "Worn", "Distressed"];   // "New": a brand's own stock (2026-10-18)
/* Loops are listings with kind='loop'. They inherit offers, saves, reviews,
   search and the fee ladder for free — no parallel system to maintain. What
   differs: they deliver instantly, they can be free, and there's nothing to
   ship. */
/* What producers actually sell, in their words. Deliberately different from
   the studio's SLOTS: a slot is where one sound goes on a track, this is
   what someone puts a price on. "Drum Kit" is 40 slots in one listing. */
const LOOP_CATEGORIES = [
  "Loop", "Drum Kit", "One Shot", "Sample Pack",
  "808 Pack", "Melody Loop", "Acapella", "Stem", "MIDI", "Preset",
];
const KEYS = ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B",
  "Cm","C#m","Dm","D#m","Em","Fm","F#m","Gm","G#m","Am","A#m","Bm"];

/* Same N+1 problem the feed had: two queries per listing. Batched. */
function listingSidecar(rows, viewerId) {
  const ids = rows.map((r) => r.id);
  const counts = new Map(), mine = new Set();
  if (!ids.length) return { counts, mine };
  const holes = ids.map(() => "?").join(",");
  for (const r of db.prepare(
    `SELECT listing_id, COUNT(*) n FROM listing_likes WHERE listing_id IN (${holes}) GROUP BY listing_id`
  ).all(...ids)) counts.set(r.listing_id, r.n);
  if (viewerId) {
    for (const r of db.prepare(
      `SELECT listing_id FROM listing_likes WHERE user_id = ? AND listing_id IN (${holes})`
    ).all(viewerId, ...ids)) mine.add(r.listing_id);
  }
  return { counts, mine };
}
function shapeListings(rows, viewerId) {
  const side = listingSidecar(rows, viewerId);
  return rows.map((r) => shapeListing(r, viewerId, side));
}

function shapeListing(r, viewerId, side) {
  let images = [];
  try { images = JSON.parse(r.images || "[]"); } catch {}
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    price: r.price_cents,
    shipping: r.shipping_cents,
    currency: r.currency,
    category: r.category,
    brand: r.brand,
    size: r.size,
    condition: r.condition,
    colour: r.colour,
    images,
    shipsFrom: r.ships_from,
    kind: r.kind || "physical",
    ...loopAudio(r, viewerId),   // server/core/guard
    bpm: r.bpm || null,
    musicalKey: r.musical_key || "",
    stems: !!r.stems,
    downloads: r.downloads || 0,
    isFree: (r.price_cents || 0) === 0,
    acceptsOffers: !!r.accepts_offers,
    quantity: r.quantity ?? 1,
    variants: parseVariants(r),
    wasPrice: priceDrop(r), compareAt: r.compare_cents || null, sale: r.compare_cents > r.price_cents, sellType: r.sell_type || "",
    specs: (() => { try { return JSON.parse(r.specs || "{}"); } catch { return {}; } })(), specList: specRows(r),
    status: r.status,
    views: r.views,
    createdAt: r.created_at,
    likeCount: side ? (side.counts.get(r.id) || 0)
      : db.prepare(`SELECT COUNT(*) n FROM listing_likes WHERE listing_id = ?`).get(r.id).n,
    likedByMe: side ? side.mine.has(r.id)
      : (viewerId ? !!db.prepare(`SELECT 1 FROM listing_likes WHERE listing_id = ? AND user_id = ?`).get(r.id, viewerId) : false),
    seller: {
      username: r.seller_username,
      displayName: r.seller_name,
      avatarUrl: r.seller_avatar || "", accentHex: accentHex(r.seller_accent),
      rep: r.seller_rep,
      level: levelFor(r.seller_rep || 0).id,
    },
  };
}

const LISTING_SELECT = `
  SELECT l.*, u.username AS seller_username, u.display_name AS seller_name,
         u.avatar_url AS seller_avatar, u.accent AS seller_accent, u.rep AS seller_rep
  FROM listings l JOIN users u ON u.id = l.seller_id`;

/* Sizes read the way a rail hangs: XS S M L XL, then numbers (shoe and
   waist sizes) low to high, then anything else A–Z. Not "L M S". */
const SIZE_RAIL = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL"];
function sizeOrder(a, b) {
  const ra = SIZE_RAIL.indexOf(a.toUpperCase()), rb = SIZE_RAIL.indexOf(b.toUpperCase());
  if (ra >= 0 || rb >= 0) return ra < 0 ? 1 : rb < 0 ? -1 : ra - rb;
  const na = parseFloat(a), nb = parseFloat(b);
  if (!isNaN(na) || !isNaN(nb)) return isNaN(na) ? 1 : isNaN(nb) ? -1 : na - nb || a.localeCompare(b);
  return a.localeCompare(b);
}

app.get("/api/market/meta", maybeAuth, (req, res) => {
  const sizes = db.prepare(`SELECT size FROM listings WHERE status='active' AND size != ''
    UNION SELECT json_extract(v.value,'$.size') FROM listings l, json_each(l.variants) v
    WHERE l.status='active' AND json_extract(v.value,'$.size') != ''`).all().map((r) => String(r.size)).sort(sizeOrder);
  const brands = db.prepare(`SELECT brand, COUNT(*) n FROM listings WHERE status='active' AND brand != '' GROUP BY brand ORDER BY n DESC LIMIT 20`).all().map((r) => r.brand);
  res.json({
    categories: CATEGORIES, conditions: CONDITIONS, sizes, brands, taxonomy: TAXONOMY_META,
    loopCategories: LOOP_CATEGORIES, keys: KEYS,
    paymentsEnabled: PAYMENTS_ENABLED, legalName: LEGAL_NAME,   // the Market's footer (2026-11-20)
    feePct: req.user ? feeFor(req.user) : FEE_BY_LEVEL[1],
    feeLadder: LEVELS.map((l) => ({ level: l.id, name: l.name, at: l.at, fee: FEE_BY_LEVEL[l.id] })),
  });
});

/* ---- seller payouts (Stripe Connect · v2.0 2026-10-19: Express) ----
   The money lands in the seller's own Stripe account; we never hold it.
   New sellers get Stripe Express — the short signup (pay.js v3.0). Someone
   who started the long Standard signup and never finished it starts again
   the short way; anyone who finished keeps what they have. */
app.post("/api/market/connect", auth, verified, async (req, res) => {
  if (!PAYMENTS_ENABLED) return res.status(400).json({ error: "Payments aren't available yet." });
  let acct = req.user.stripe_account, kind = req.user.stripe_kind || "standard";
  const base = baseUrl(req);
  const who = { email: req.user.email, username: req.user.username, profileUrl: `${base}/u/${encodeURIComponent(req.user.username)}` };
  let stuck = false;
  if (acct && !String(kind).startsWith("express")) {
    const st = await accountStatus(acct);
    stuck = !st.error && !st.ready && !st.detailsSubmitted;   // halfway through the long signup
  }
  if (!acct || stuck) {
    const made = await createSellerAccount({ ...who, expressOnly: stuck });   // stuck + Express off → carry on with theirs
    if (made.error && !stuck) return res.status(502).json({ error: made.error });
    if (!made.error) {
      acct = made.id; kind = made.kind;
      db.prepare(`UPDATE users SET stripe_account = ?, stripe_kind = ?, stripe_ready = 0 WHERE id = ?`).run(acct, kind, req.user.id);
    }
  }
  const link = await onboardingLink(acct, `${base}/?connect=refresh`, `${base}/?connect=done`, kind);
  if (link.error) return res.status(502).json({ error: link.error });
  res.json({ url: link.url });
});


app.get("/api/market/connect/status", auth, async (req, res) => {
  if (!req.user.stripe_account) return res.json({ connected: false, ready: false });
  const st = await accountStatus(req.user.stripe_account);
  db.prepare(`UPDATE users SET stripe_ready = ? WHERE id = ?`).run(st.ready ? 1 : 0, req.user.id);
  res.json({ connected: true, ...st });
});

app.get("/api/market/connect/dashboard", auth, async (req, res) => {
  if (!req.user.stripe_account) return res.status(400).json({ error: "Payouts aren't connected." });
  const l = await loginLink(req.user.stripe_account, req.user.stripe_kind);
  if (l.error) return res.status(502).json({ error: l.error });
  res.json({ url: l.url });
});

try { db.exec(`ALTER TABLE listings ADD COLUMN taken_down INTEGER NOT NULL DEFAULT 0`); } catch {}   // 2026-11-15: removed by an admin or Mod — not the seller's to bring back
/* A listing's photos are LABS uploads, like a post's (2026-11-15, the audit: any web address was accepted, so a seller
   could point a listing at a picture on their own server and change it after people had looked). */
const listingImgs = (images) => (Array.isArray(images) ? images : []).filter((i) => typeof i === "string" && /^\/uploads\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(i)).slice(0, 8);
app.get("/api/market", maybeAuth, (req, res) => {
  const { category, size, condition, brand, q: term, sort, seller, max, min, kind, key, bpm, free, type } = req.query;
  const where = [`l.status = 'active'`, `l.kind != 'loop'`, `u.suspended = 0`];   // loops are gone (2026-10-28); a suspended seller's pieces aren't for sale (2026-11-15)
  const params = [];
  if (kind) { where.push(`l.kind = ?`); params.push(kind); }
  if (type) { where.push(`l.sell_type = ?`); params.push(String(type)); }
  if (key) { where.push(`l.musical_key = ?`); params.push(key); }
  if (free === "1") where.push(`l.price_cents = 0`);
  if (bpm) { const b = Number(bpm); where.push(`l.bpm BETWEEN ? AND ?`); params.push(b - 5, b + 5); }
  if (category) { where.push(`l.category = ?`); params.push(category); }
  if (size) { where.push(SIZE_MATCH); params.push(size, size); }
  if (condition) { where.push(`l.condition = ?`); params.push(condition); }
  if (brand) { where.push(`l.brand LIKE ?`); params.push(`%${brand}%`); }
  if (seller) { where.push(`u.username = ?`); params.push(seller); }
  if (min) { where.push(`l.price_cents >= ?`); params.push(Math.round(Number(min) * 100)); }
  if (max) { where.push(`l.price_cents <= ?`); params.push(Math.round(Number(max) * 100)); }
  if (term) { where.push(`(l.title LIKE ? OR l.description LIKE ? OR l.brand LIKE ?)`); const t = `%${term}%`; params.push(t, t, t); }
  const order = sort === "low" ? `l.price_cents ASC` : sort === "high" ? `l.price_cents DESC`
    : sort === "liked" ? `(SELECT COUNT(*) FROM listing_likes ll WHERE ll.listing_id = l.id) DESC` : `l.created_at DESC`;
  const rows = db.prepare(`${LISTING_SELECT} WHERE ${where.join(" AND ")} ORDER BY ${order} LIMIT 60`).all(...params);
  const hidden = req.user ? blockedIds(req.user.id) : new Set();
  res.json({ listings: shapeListings(rows.filter((r) => !hidden.has(r.seller_username)), req.user?.id) });
});

/* Only numbers are listings — /api/market/saved and /recent (registered
   later) were caught here and answered "no listing". */
app.get("/api/market/:id", maybeAuth, (req, res, next) => {
  if (!/^\d+$/.test(req.params.id)) return next();
  const r = db.prepare(`${LISTING_SELECT} WHERE l.id = ?`).get(Number(req.params.id));
  if (!r || r.kind === "loop") return res.status(404).json({ error: "Listing not found." });
  if (!req.user || req.user.id !== r.seller_id) {
    db.prepare(`UPDATE listings SET views = views + 1 WHERE id = ?`).run(r.id);
    if (req.user) db.prepare(
      `INSERT INTO listing_views (listing_id, user_id, viewed_at) VALUES (?,?,?)
       ON CONFLICT(listing_id, user_id) DO UPDATE SET viewed_at = excluded.viewed_at`
    ).run(r.id, req.user.id, Date.now());
  }
  const offers = req.user && (req.user.id === r.seller_id)
    ? db.prepare(`SELECT o.*, u.username, u.display_name FROM offers o JOIN users u ON u.id = o.buyer_id
                  WHERE o.listing_id = ? AND o.status = 'pending' ORDER BY o.amount_cents DESC`).all(r.id)
    : req.user
      ? db.prepare(`SELECT * FROM offers WHERE listing_id = ? AND buyer_id = ? ORDER BY created_at DESC LIMIT 5`).all(r.id, req.user.id)
      : [];
  /* Same category, similar price, still for sale. The cheapest useful
     version of "you might also like" — no ML, just relevance. */
  const similar = db.prepare(`${LISTING_SELECT}
    WHERE l.status='active' AND l.id != ? AND l.category = ?
      AND l.price_cents BETWEEN ? AND ?
    ORDER BY ABS(l.price_cents - ?) ASC LIMIT 6`)
    .all(r.id, r.category, Math.round(r.price_cents * 0.4), Math.round(r.price_cents * 2.2), r.price_cents);
  res.json({
    listing: shapeListing(r, req.user?.id),
    offers,
    seller: sellerStats(r.seller_id),
    similar: shapeListings(similar, req.user?.id),
  });
});

app.post("/api/market", auth, verified, rateLimit({ max: 15, windowMs: 3600000, key: "user" }), (req, res) => {
  const body = req.body || {};
  if (body.kind === "loop") return res.status(400).json({ error: "Loops aren't sold on LABS." });
  const isLoop = false;
  const cents = Math.round(Number(body.price) * 100) || 0;
  const free = isLoop && cents === 0;

  /* Payouts first — but ONLY if money is involved. A producer giving a loop
     away shouldn't have to hand Stripe their bank details first; that would
     kill the exact behaviour we most want. Free loops list with nothing. */
  if (!settingBool("marketOpen")) return res.status(403).json({ error: "The Market is closed right now." });
  const minRep = Number(setting("minRepToSell")) || 0;
  if (req.user.rep < minRep) {
    return res.status(403).json({ error: `You need ${minRep} rep to sell. You earn rep when people engage with your work.` });
  }
  if (PAYMENTS_ENABLED && !free && !req.user.stripe_ready) {
    return res.status(403).json({
      error: isLoop
        ? "Set up payouts to sell loops, or set the price to $0 to offer it for free."
        : "Set up payouts before you create a listing.",
      needsPayouts: true,
    });
  }

  const { title, description, price, shipping, category, brand, size, condition, colour, images, shipsFrom, acceptsOffers,
          audioUrl, bpm, musicalKey, stems, quantity } = body;
  const vars = isLoop ? [] : cleanVariants(body.variants);
  if (vars.length && !stockOf(vars)) return res.status(400).json({ error: "Add stock to at least one size." });
  if (!title?.trim()) return res.status(400).json({ error: "Add a title." });

  if (isLoop) {
    if (!audioUrl || !String(audioUrl).startsWith("/uploads/")) {
      return res.status(400).json({ error: "Upload an audio file first." });
    }
    if (cents !== 0 && cents < 100) return res.status(400).json({ error: "Set the price to $0 or at least $1." });
  } else {
    if (!Number.isFinite(cents) || cents < 100) return res.status(400).json({ error: "The price must be at least $1." });
  }
  if (cents > 5000000) return res.status(400).json({ error: "This price is too high." });

  const imgs = listingImgs(images);
  // A loop is heard, not seen — artwork is optional.
  if (!isLoop && !imgs.length) return res.status(400).json({ error: "Add at least one photo." });

  const cat = isLoop
    ? (LOOP_CATEGORIES.includes(category) ? category : "Loop")
    : (CATEGORIES.includes(category) ? category : "Other");
  const shipCents = isLoop ? 0 : Math.max(0, Math.round(Number(shipping || 0) * 100));
  const now = Date.now();
  const info = db.prepare(`
    INSERT INTO listings (seller_id, title, description, price_cents, shipping_cents, category, brand, size, condition, colour, images, ships_from, accepts_offers, kind, audio_url, bpm, musical_key, stems, quantity, variants, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    req.user.id, title.trim().slice(0, 120), (description || "").slice(0, 2000), cents, shipCents,
    cat, (brand || "").slice(0, 60), vars.length ? "" : (size || "").slice(0, 20),
    isLoop ? "" : (CONDITIONS.includes(condition) ? condition : "Good"), (colour || "").slice(0, 30),
    JSON.stringify(imgs), isLoop ? "" : (shipsFrom || "").slice(0, 60),
    (isLoop && free) ? 0 : (acceptsOffers === false ? 0 : 1),
    isLoop ? "loop" : "physical",
    isLoop ? audioUrl : null,
    isLoop ? (Number(bpm) || null) : null,
    isLoop && KEYS.includes(musicalKey) ? musicalKey : "",
    isLoop && stems ? 1 : 0,
    isLoop ? 1 : vars.length ? stockOf(vars) : Math.min(500, Math.max(1, Math.round(Number(quantity)) || 1)),
    JSON.stringify(vars), now, now);
  if (!isLoop) { setCompare(Number(info.lastInsertRowid), body.compareAt, cents); setSellType(Number(info.lastInsertRowid), body.sellType); setSpecs(Number(info.lastInsertRowid), body.specs, cat); }
  if (body._walk) try { sellWalkLog(req.user.id, { walk: body._walk, step: "listed", category: cat, sellType: body.sellType }, Number(info.lastInsertRowid)); } catch (e) {}   // the walkthrough's last step (server/market/sell-walk)
  res.json({ id: Number(info.lastInsertRowid) });
});

app.patch("/api/market/:id", auth, (req, res) => {
  const l = db.prepare(`SELECT * FROM listings WHERE id = ?`).get(Number(req.params.id));
  if (!l) return res.status(404).json({ error: "Listing not found." });
  if (l.seller_id !== req.user.id) return res.status(403).json({ error: "You don't have permission to change this." });
  const { title, description, price, status, shipping, quantity, images,
          brand, size, condition, colour, category, shipsFrom, acceptsOffers,
          bpm, musicalKey, stems } = req.body || {};
  const isLoop = l.kind === "loop";
  let imgs = null;
  if (images !== undefined) {
    imgs = listingImgs(images);
    if (!isLoop && !imgs.length) return res.status(400).json({ error: "Keep at least one photo." });
  }
  const next = {
    title: (title ?? l.title).toString().slice(0, 120),
    description: (description ?? l.description).toString().slice(0, 2000),
    price_cents: price !== undefined ? Math.round(Number(price) * 100) : l.price_cents,
    shipping_cents: shipping !== undefined ? Math.max(0, Math.round(Number(shipping) * 100)) : l.shipping_cents,
    status: l.taken_down ? l.status : ["active", "sold", "removed"].includes(status) ? status : l.status,   // taken down by a mod: it stays down (2026-11-15)
    /* Restock: quantity edits are how a brand adds a second run. Loops
       stay single — changing their semantics is a decision, not a
       side-effect of an edit route. */
    quantity: (!isLoop && quantity !== undefined) ? Math.min(500, Math.max(0, Math.round(Number(quantity)) || 0)) : (l.quantity ?? 1),
    images: imgs !== null ? JSON.stringify(imgs) : l.images,
    brand: (brand ?? l.brand ?? "").toString().slice(0, 60),
    size: (size ?? l.size ?? "").toString().slice(0, 20),
    condition: condition !== undefined ? (CONDITIONS.includes(condition) ? condition : l.condition) : l.condition,
    colour: (colour ?? l.colour ?? "").toString().slice(0, 30),
    category: category !== undefined ? (CATEGORIES.includes(category) || LOOP_CATEGORIES.includes(category) ? category : l.category) : l.category,
    ships_from: (shipsFrom ?? l.ships_from ?? "").toString().slice(0, 60),
    accepts_offers: acceptsOffers !== undefined ? (acceptsOffers ? 1 : 0) : l.accepts_offers,
    /* A producer mistypes the BPM once and it is wrong forever otherwise.
       Physical listings have no loop metadata to change. */
    bpm: (isLoop && bpm !== undefined) ? (Number(bpm) || null) : l.bpm,
    musical_key: (isLoop && musicalKey !== undefined) ? (KEYS.includes(musicalKey) ? musicalKey : l.musical_key) : l.musical_key,
    stems: (isLoop && stems !== undefined) ? (stems ? 1 : 0) : l.stems,
  };
  /* Free loops are legal (price 0) — the old unconditional check made
     them permanently uneditable. */
  if (!Number.isFinite(next.price_cents) || !Number.isFinite(next.shipping_cents)) return res.status(400).json({ error: "Enter a valid price." });   // NaN slipped past the checks below (2026-11-15)
  if (next.price_cents < 100 && !(isLoop && next.price_cents === 0)) return res.status(400).json({ error: "This price is too low." });
  if (next.price_cents > 5000000) return res.status(400).json({ error: "This price is too high." });   // the same cap as a new listing
  /* Variants replace size and quantity: the stock is theirs to add up. */
  next.variants = l.variants || "[]";
  if (!isLoop && req.body?.variants !== undefined) {
    const vs = cleanVariants(req.body.variants);
    next.variants = JSON.stringify(vs);
    if (vs.length) { next.quantity = stockOf(vs); next.size = ""; }
  }
  db.prepare(`UPDATE listings SET title=?, description=?, price_cents=?, shipping_cents=?, status=?, quantity=?, images=?, brand=?, size=?, condition=?, colour=?, category=?, ships_from=?, accepts_offers=?, bpm=?, musical_key=?, stems=?, variants=?, updated_at=? WHERE id=?`)
    .run(next.title, next.description, next.price_cents, next.shipping_cents, next.status, next.quantity, next.images,
         next.brand, next.size, next.condition, next.colour, next.category, next.ships_from, next.accepts_offers,
         next.bpm, next.musical_key, next.stems, next.variants, Date.now(), l.id);
  priceChanged(l, next.price_cents, req.user.id);
  if (!isLoop) { setCompare(l.id, req.body?.compareAt, next.price_cents); setSellType(l.id, req.body?.sellType); setSpecs(l.id, req.body?.specs, next.category); }
  res.json({ ok: true });
});

app.delete("/api/market/:id", auth, (req, res) => {
  const l = db.prepare(`SELECT * FROM listings WHERE id = ?`).get(Number(req.params.id));
  if (!l) return res.status(404).json({ error: "Listing not found." });
  if (l.seller_id !== req.user.id && !req.user.is_admin) return res.status(403).json({ error: "You don't have permission to change this." });
  db.prepare(`UPDATE listings SET status = 'removed', taken_down = CASE WHEN ? THEN 1 ELSE taken_down END, updated_at = ? WHERE id = ?`).run(l.seller_id !== req.user.id ? 1 : 0, Date.now(), l.id);   // an admin removing someone else's: it stays down (2026-11-15)
  res.json({ ok: true });
});

app.post("/api/market/:id/like", auth, (req, res) => {
  const l = db.prepare(`SELECT * FROM listings WHERE id = ?`).get(Number(req.params.id));
  if (!l) return res.status(404).json({ error: "Listing not found." });
  const has = db.prepare(`SELECT 1 FROM listing_likes WHERE listing_id = ? AND user_id = ?`).get(l.id, req.user.id);
  if (has) { db.prepare(`DELETE FROM listing_likes WHERE listing_id = ? AND user_id = ?`).run(l.id, req.user.id); return res.json({ liked: false }); }
  db.prepare(`INSERT INTO listing_likes (listing_id, user_id, created_at) VALUES (?,?,?)`).run(l.id, req.user.id, Date.now());
  notify(l.seller_id, req.user.id, "listing_like", null, `liked "${l.title}"`, l.id);
  res.json({ liked: true });
});

/* ---- offers ---- */
app.post("/api/market/:id/offer", auth, verified, rateLimit({ max: 20, windowMs: 3600000, key: "user" }), (req, res) => {
  const l = db.prepare(`SELECT * FROM listings WHERE id = ?`).get(Number(req.params.id));
  if (!l) return res.status(404).json({ error: "Listing not found." });
  if (l.status !== "active") return res.status(400).json({ error: "This listing isn't available." });
  if (l.seller_id === req.user.id) return res.status(400).json({ error: "You can't make an offer on your own listing." });
  if (!l.accepts_offers) return res.status(400).json({ error: "This seller isn't accepting offers." });
  const cents = Math.round(Number(req.body?.amount) * 100);
  if (!Number.isFinite(cents) || cents < 100) return res.status(400).json({ error: "Enter a higher offer." });
  if (cents > l.price_cents) return res.status(400).json({ error: "Your offer is higher than the asking price. You can buy it now instead." });
  db.prepare(`UPDATE offers SET status='withdrawn' WHERE listing_id=? AND buyer_id=? AND status='pending'`).run(l.id, req.user.id);
  db.prepare(`INSERT INTO offers (listing_id, buyer_id, amount_cents, created_at) VALUES (?,?,?,?)`)
    .run(l.id, req.user.id, cents, Date.now());
  notify(l.seller_id, req.user.id, "offer", null, `offered $${(cents / 100).toFixed(2)} on "${l.title}"`, l.id);
  res.json({ ok: true });
});

app.post("/api/offers/:id/:action", auth, (req, res) => {
  const o = db.prepare(`SELECT * FROM offers WHERE id = ?`).get(Number(req.params.id));
  if (!o) return res.status(404).json({ error: "Offer not found." });
  const l = db.prepare(`SELECT * FROM listings WHERE id = ?`).get(o.listing_id);
  const action = req.params.action;
  if (action === "withdraw") {
    if (o.buyer_id !== req.user.id) return res.status(403).json({ error: "You don't have permission to change this." });
    db.prepare(`UPDATE offers SET status='withdrawn' WHERE id=?`).run(o.id);
    return res.json({ ok: true });
  }
  if (l.seller_id !== req.user.id) return res.status(403).json({ error: "You can only change your own listings." });
  if (action === "decline") {
    db.prepare(`UPDATE offers SET status='declined' WHERE id=?`).run(o.id);
    notify(o.buyer_id, req.user.id, "offer_declined", null, `declined your offer on "${l.title}"`, l.id);
    return res.json({ ok: true });
  }
  if (action === "accept") {
    db.prepare(`UPDATE offers SET status='accepted' WHERE id=?`).run(o.id);
    db.prepare(`UPDATE offers SET status='declined' WHERE listing_id=? AND id!=? AND status='pending'`).run(l.id, o.id);
    notify(o.buyer_id, req.user.id, "offer_accepted", null, `accepted your offer on "${l.title}". You can buy it now.`, l.id);
    return res.json({ ok: true });
  }
  res.status(400).json({ error: "This action isn't supported." });
});

