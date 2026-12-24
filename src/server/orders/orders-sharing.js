/* ---- buying ---- ORDERS v2.2 — 2026-11-09 (a deleted post says 410 Gone, Search Console); v2.1 — 2026-10-27 (ship / received only once paid: canShip, canReceive in server/core/guard); v2.0 — 2026-10-18
   v2.0: after paying, the buyer lands on "Order confirmed" for that order
   (?checkout=paid&o=), a payment that's still clearing says so instead of
   "failed", and paid orders settle in the background every few minutes —
   a buyer who pays and closes the tab (Instagram's browser does that) no
   longer leaves the seller waiting until someone opens their orders. */
const postIdWasUsed = (id) => Number.isInteger(id) && id > 0 && id <= (db.prepare(`SELECT seq FROM sqlite_sequence WHERE name='posts'`).get() || {}).seq;
app.post("/api/market/:id/buy", auth, verified, rateLimit({ max: 20, windowMs: 3600000, key: "user" }), async (req, res) => {
  const l = db.prepare(`SELECT * FROM listings WHERE id = ?`).get(Number(req.params.id));
  if (!l) return res.status(404).json({ error: "Listing not found." });
  if (l.status !== "active") return res.status(400).json({ error: "This item has sold." });
  if (l.seller_id === req.user.id) return res.status(400).json({ error: "You can't buy your own listing." });
  const isLoop = l.kind === "loop";
  const { name, address } = req.body || {};
  const v = pickVariant(l, req.body?.variant);
  if (v?.error) return res.status(400).json({ error: v.error });
  const vLabel = variantLabel(v);
  // Shipping addresses for physical items are collected by Stripe Checkout now
  // and saved back on payment — so we don't demand them up front.
  // Loops ship nowhere.

  /* An accepted offer is the price — for one piece, and never more than the listing asks now (2026-11-15, the audit:
     it used to be good for every unit in stock, for ever, and charged MORE than the price once the seller lowered it).
     It is marked used when the order is paid (settlePaidOrder). */
  const offer = await offerFor(l, req.user.id, q.userById.get(l.seller_id));   // server/orders/cart: one order per offer
  if (offer?.busy) return res.status(409).json({ error: OFFER_BUSY });
  const amount = offer ? offer.amount : l.price_cents;

  /* Check we can actually route the money BEFORE writing an order row.
     Doing it after leaves orphaned orders every time someone bumps into
     an unconfigured seller. */
  const seller = q.userById.get(l.seller_id);
  if (!seller || seller.suspended) return res.status(409).json({ error: "This listing isn't available right now." });   // a suspended seller sells nothing (2026-11-15)
  if (PAYMENTS_ENABLED && (!seller?.stripe_account || !seller.stripe_ready)) {
    /* Don't hand this off to a DM. Every sale goes through the platform or
       it doesn't happen — that's the only way the commission exists, and
       the only way the buyer has any protection. Tell the seller instead. */
    notify(l.seller_id, req.user.id, "sale", null,
      `Someone tried to buy "${l.title}". Finish setting up payouts to sell it.`);
    return res.status(409).json({
      error: "This seller hasn't finished setting up payments yet. We've notified them. Check back soon.",
      sellerNotConnected: true,
    });
  }

  const now = Date.now();
  const info = db.prepare(`
    INSERT INTO orders (listing_id, buyer_id, seller_id, amount_cents, shipping_cents, ship_name, ship_address, variant_id, variant, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(l.id, req.user.id, l.seller_id, amount, l.shipping_cents,
    isLoop ? "" : (name || "").trim().slice(0, 80),
    isLoop ? "" : (address || "").trim().slice(0, 300), v?.id || "", vLabel, now, now);
  const orderId = Number(info.lastInsertRowid);
  offerTake(orderId, offer);
  feeStamp(orderId, amount, seller);

  if (PAYMENTS_ENABLED) {
    const base = baseUrl(req);
    const out = await createCheckout({
      orderId, title: vLabel ? `${l.title} — ${vLabel}` : l.title, amountCents: amount, shippingCents: l.shipping_cents,
      currency: (l.currency || "usd").toLowerCase(),
      successUrl: `${base}/api/market/checkout/done?session_id={CHECKOUT_SESSION_ID}&o=${orderId}`,
      cancelUrl: `${base}/?checkout=cancelled`,
      buyerEmail: req.user.email,
      sellerAccount: seller.stripe_account,
      feePct: feeFor(seller),   // their level sets their rate; an admin's is 0
      platformPaysStripe: seller.stripe_kind === "express",
      collectShipping: !isLoop,        // Stripe collects the address for physical goods
    });
    if (out.error) {
      db.prepare(`DELETE FROM orders WHERE id = ?`).run(orderId); // don't leave a ghost
      return checkoutFailed(res, out, l.seller_id, req.user.id, `"${l.title}"`);
    }
    db.prepare(`UPDATE orders SET payment_ref = ? WHERE id = ?`).run(out.id, orderId);
    return res.json({ orderId, checkoutUrl: out.url });
  }

  // No payment provider configured: reserve the item and let them settle up.
  // NOTE: no rep is awarded here, deliberately. Nothing verifiable happened —
  // two friends could "buy" from each other all day for free. Rep needs
  // evidence, and in arrange mode there is none. Once Stripe is on, a sale
  // costs real money to fake, so it earns rep.
  takeStock(l.id, v?.id);
  notify(l.seller_id, req.user.id, "sale", null, `bought "${l.title}"${vLabel ? ` (${vLabel})` : ""}. Arrange payment and shipping.`, l.id);
  res.json({ orderId, arrange: true });
});

app.get("/api/market/checkout/done", async (req, res) => {
  const sid = String(req.query.session_id || "");
  const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(Number(req.query.o || 0));
  if (!order) return res.redirect("/?checkout=failed");
  const seller = q.userById.get(order.seller_id);
  /* 2026-11-15 (the audit): only the payment LABS itself started for this order can settle it. A seller on the Standard
     kind holds their own Stripe keys and could make a look-alike payment (same order number, same total) with no
     commission on it; the checks below would have passed it. */
  if (!sid || !order.payment_ref || sid !== order.payment_ref) return res.redirect("/?checkout=failed");
  const out = await verifySession(sid, seller?.stripe_account);
  if (!out.paid) return res.redirect(out.clearing ? `/?checkout=processing&o=${order.cart_id || order.id}` : "/?checkout=failed");
  /* Bind the session to THIS order. "Paid" only proves money moved on the
     seller's account — not that it moved for the order named in the query
     string. This route is unauthenticated and order ids are sequential,
     so without these checks one cheap paid session could confirm any
     pending order on the same seller: it flips to paid, rep is awarded,
     the listing marks sold, and no matching money exists. The session
     carries the order id it was created for and the total actually
     charged — assert both before touching anything. */
  /* A bag is several rows paid as one: the session must name the lead
     row and the total must be the whole group (sessionFits, server/orders/cart). */
  const group = sessionFits(order, out);
  if (!group) return res.redirect("/?checkout=failed");
  for (const o of group) settlePaidOrder(o, out);
  res.redirect(`/?checkout=paid&o=${order.cart_id || order.id}`);
});

/* SALE REP CAN'T BE FARMED (2026-11-15, the audit). Two accounts trading $1 pieces reached the top level for about $10:
   15 for each sale and 10 for each "received", with no limit and no need to ship. Now a seller earns sale rep and
   delivery rep from the same buyer once in 30 days, and delivery rep only for an order that was marked shipped. */
const REP_PAIR_MS = 30 * 86400000;
const repPairRecent = (sellerId, buyerId, kind) => !!db.prepare(`SELECT 1 FROM rep_events r JOIN orders o ON o.id = r.source_id
  WHERE r.user_id = ? AND r.kind = ? AND r.amount > 0 AND o.seller_id = ? AND o.buyer_id = ? AND r.created_at > ?
    AND o.status IN ('paid','shipped','complete') LIMIT 1`)   // only a sale that still stands: one that was refunded or voided doesn't block the next real one
  .get(sellerId, kind, sellerId, buyerId, Date.now() - REP_PAIR_MS);

/* A REFUND IS HEARD (2026-11-15, the audit). Nothing told LABS a seller had refunded: the order stayed paid, the rep
   stayed, the totals counted it. On the same five-minute check, Stripe is asked about paid orders from the last 120
   days — each at most every 6 hours, 10 a tick. A full refund marks the order (and the rest of its bag) refunded,
   takes back the rep that sale gave through the log, and tells both people. A part refund changes nothing. */
const REFUND_WINDOW_MS = 120 * 86400000, REFUND_EVERY_MS = 6 * 3600000;
function markRefunded(order) {
  const group = order.cart_id ? db.prepare(`SELECT * FROM orders WHERE cart_id = ?`).all(order.cart_id) : [order];
  const given = db.prepare(`SELECT COALESCE(SUM(amount), 0) n FROM rep_events WHERE user_id = ? AND kind = ? AND source_id = ?`);
  for (const g of group) {
    if (!["paid", "shipped", "complete"].includes(g.status)) continue;
    for (const kind of ["sale_made", "delivery_confirmed"]) if (given.get(g.seller_id, kind, g.id).n > 0) revokeRep(g.seller_id, kind, g.id);
    db.prepare(`UPDATE orders SET status='refunded', updated_at=? WHERE id=?`).run(Date.now(), g.id);
    const l = db.prepare(`SELECT title FROM listings WHERE id=?`).get(g.listing_id);
    notify(g.buyer_id, g.seller_id, "refunded", null, `refunded "${l?.title || "your order"}"`);
    notify(g.seller_id, null, "refunded", null, `Your refund for "${l?.title || "an order"}" has been recorded.`);
  }
}
async function refundSweep(now = Date.now()) {
  if (!PAYMENTS_ENABLED) return 0;
  const rows = db.prepare(`SELECT * FROM orders WHERE status IN ('paid','shipped','complete') AND payment_ref IS NOT NULL AND payment_ref != ''
    AND created_at > ? AND (refund_checked_at IS NULL OR refund_checked_at < ?) AND (cart_id IS NULL OR cart_id = id)
    ORDER BY COALESCE(refund_checked_at, 0), created_at DESC LIMIT 10`).all(now - REFUND_WINDOW_MS, now - REFUND_EVERY_MS);
  for (const o of rows) {
    db.prepare(`UPDATE orders SET refund_checked_at = ? WHERE id = ?`).run(now, o.id);
    const st = await refundState(o.payment_ref, q.userById.get(o.seller_id)?.stripe_account);
    if (st.refunded) markRefunded(o);
  }
  return rows.length;
}

/* Settle one verified-paid order. Shared by the checkout redirect above
   and the reconciler below — one definition, so the two paths can't
   drift. Re-reads status at the moment of settling: the caller's row
   may be stale, and this is what makes a double-settle impossible. */
function settlePaidOrder(order, out) {
  const cur = db.prepare(`SELECT status FROM orders WHERE id=?`).get(order.id);
  if (!cur || cur.status !== "pending") return;
  db.prepare(`UPDATE orders SET status='paid', updated_at=? WHERE id=?`).run(Date.now(), order.id);
  /* the offer that set this order's price is spent: one accepted offer buys one piece (2026-11-15). By the order's
     own offer_id — an order the offer didn't price leaves it alone. */
  const priced = db.prepare(`SELECT offer_id FROM orders WHERE id=?`).get(order.id)?.offer_id;
  if (priced) db.prepare(`UPDATE offers SET status='used' WHERE id=? AND status='accepted'`).run(priced);
  if (out.ship) db.prepare(`UPDATE orders SET ship_name=?, ship_address=? WHERE id=?`)
    .run((out.ship.name || "").slice(0, 80), (out.ship.address || "").slice(0, 300), order.id);
  const l = db.prepare(`SELECT * FROM listings WHERE id=?`).get(order.listing_id);
  const vl = order.variant ? ` (${order.variant})` : "";
  /* One unit sold (of the size they picked); the listing only closes when
     stock runs out. Stock isn't reserved at checkout, so two buyers can pay
     for the last unit. The money is real either way — the order still
     settles below — but the seller is told plainly so they refund one from
     their Stripe dashboard instead of shipping air. */
  if (l && !takeStock(l.id, order.variant_id)) notify(order.seller_id, order.buyer_id, "sale", null,
    `OVERSOLD: "${l.title}"${vl} was already sold out when this payment completed. Refund it from Market → Orders → Sold → Your payouts`);
  // A sale is validation with money behind it — the hardest signal to fake.
  if (!repPairRecent(order.seller_id, order.buyer_id, "sale_made")) awardRep(order.seller_id, "sale_made", order.id);
  notify(order.seller_id, order.buyer_id, "sale", null, `paid for "${l?.title || "your listing"}"${vl}. It's ready to ship.`, l?.id);
}

/* The redirect was the ONLY confirmation path. A buyer who pays and
   never lands back — closed tab, dead connection, a transient Stripe
   error on verify — leaves the seller with real money, the order stuck
   'pending', and the listing still active and sellable twice. So:
   whenever someone opens their orders, their stale pending checkouts
   are re-verified against Stripe and settled through the same guarded
   path as the redirect, with the same order-id and amount binding.
   Bounded on purpose: ≥5 min old, ≤5 per load, re-checked at most once
   per 5 min (updated_at doubles as the last-checked stamp), and after
   25h — past any Checkout session's lifetime — an unpaid one is marked
   cancelled so it is never asked about again. The listing was never
   marked sold on this path, so cancelling reverts nothing. */
async function reconcileRows(stale) {
  const now = Date.now();
  for (const order of stale) {
    const cur = db.prepare(`SELECT status FROM orders WHERE id=?`).get(order.id);
    if (!cur || cur.status !== "pending") continue;   // a row of a bag settled a moment ago
    db.prepare(`UPDATE orders SET updated_at=? WHERE id=?`).run(now, order.id);
    const seller = q.userById.get(order.seller_id);
    const out = await verifySession(order.payment_ref, seller?.stripe_account);
    const group = sessionFits(order, out);
    if (group) {
      for (const o of group) settlePaidOrder(o, out);
    } else if (now - order.created_at > (out.clearing ? 14 * 86400000 : 90000000)) {
      // unpaid past any session's life — or, if it was still clearing, two weeks
      db.prepare(`UPDATE orders SET status='cancelled', updated_at=? WHERE id=?`).run(now, order.id);
    }
  }
}
const STALE_PENDING = `SELECT * FROM orders
    WHERE status='pending' AND payment_ref IS NOT NULL AND payment_ref != '' AND updated_at < ?`;
async function reconcileOrders(userId) {
  await reconcileRows(db.prepare(`${STALE_PENDING} AND (buyer_id = ? OR seller_id = ?)
    ORDER BY created_at DESC LIMIT 5`).all(Date.now() - 300000, userId, userId));
}
/* …and on its own, every 5 minutes, for everyone: 20 at a time, each
   re-checked at most every 5 minutes, newest first. */
async function reconcileAll() {
  if (!PAYMENTS_ENABLED) return 0;
  const rows = db.prepare(`${STALE_PENDING} ORDER BY created_at DESC LIMIT 20`).all(Date.now() - 300000);
  await reconcileRows(rows);
  return rows.length;
}
setInterval(() => { reconcileAll().catch((e) => console.error("[orders] background settle", e?.message || e)); }, 300000).unref?.();
setInterval(() => { refundSweep().catch((e) => console.error("[orders] refund check", e?.message || e)); }, 300000).unref?.();

app.get("/api/orders", auth, async (req, res) => {
  await reconcileOrders(req.user.id).catch(() => {});
  const reviewed = new Set(db.prepare(`SELECT order_id FROM reviews WHERE buyer_id = ?`).all(req.user.id).map((x) => x.order_id));
  const shape = (r) => ({
    id: r.id, amount: r.amount_cents, shipping: r.shipping_cents, status: r.status,
    paid: ["paid","shipped","complete"].includes(r.status), reviewed: reviewed.has(r.id), canShip: canShip(r),
    tracking: r.tracking, shipName: r.ship_name, shipAddress: r.ship_address, createdAt: r.created_at,
    variant: r.variant || "", cart: r.cart_id || r.id,
    listing: { id: r.listing_id, title: r.title, images: (() => { try { return JSON.parse(r.images || "[]"); } catch { return []; } })() },
    other: { username: r.other_username, displayName: r.other_name, avatarUrl: r.other_avatar || "" },
  });
  const buying = db.prepare(`
    SELECT o.*, l.title, l.images, u.username AS other_username, u.display_name AS other_name, u.avatar_url AS other_avatar
    FROM orders o JOIN listings l ON l.id = o.listing_id JOIN users u ON u.id = o.seller_id
    WHERE o.buyer_id = ? AND o.status != 'void' ORDER BY o.created_at DESC LIMIT 40`).all(req.user.id);   // void: a test order (server/orders/void)
  const selling = db.prepare(`
    SELECT o.*, l.title, l.images, u.username AS other_username, u.display_name AS other_name, u.avatar_url AS other_avatar
    FROM orders o JOIN listings l ON l.id = o.listing_id JOIN users u ON u.id = o.buyer_id
    WHERE o.seller_id = ? AND o.status != 'void' ORDER BY o.created_at DESC LIMIT 40`).all(req.user.id);
  res.json({ buying: buying.map(shape), selling: selling.map(shape) });
});

app.post("/api/orders/:id/ship", auth, (req, res) => {
  const o = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(Number(req.params.id));
  if (!o) return res.status(404).json({ error: "Order not found." });
  if (o.seller_id !== req.user.id) return res.status(403).json({ error: "This isn't your sale." });
  if (o.status === "void") return res.status(400).json({ error: "This was a test order." });
  if (!canShip(o)) return res.status(400).json({ error: o.status === "pending" ? "that order isn't paid yet" : "that order can't be marked shipped" });
  const tracking = (req.body?.tracking || "").toString().slice(0, 80);
  db.prepare(`UPDATE orders SET status='shipped', tracking=?, updated_at=? WHERE id=?`).run(tracking, Date.now(), o.id);
  notify(o.buyer_id, req.user.id, "shipped", null, tracking ? `shipped your order — ${tracking}` : "shipped your order");
  res.json({ ok: true });
});

app.post("/api/orders/:id/received", auth, (req, res) => {
  const o = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(Number(req.params.id));
  if (!o) return res.status(404).json({ error: "Order not found." });
  if (o.buyer_id !== req.user.id) return res.status(403).json({ error: "This isn't your order." });
  if (o.status === "void") return res.status(400).json({ error: "This was a test order." });
  if (o.status === "refunded") return res.status(400).json({ error: "This order was refunded." });
  if (o.status === "complete") return res.json({ ok: true });
  if (!canReceive(o)) return res.status(400).json({ error: "This order hasn't shipped yet." });
  // Only pay rep for deliveries on orders that were actually PAID. An
  // arrange-mode order is two people clicking buttons — no evidence, no rep.
  /* 2026-11-15: and only for an order that was marked shipped, once per buyer in 30 days (repPairRecent, above) */
  if (o.status === "shipped" && o.payment_ref && !repPairRecent(o.seller_id, o.buyer_id, "delivery_confirmed")) {
    awardRep(o.seller_id, "delivery_confirmed", o.id);
  }
  db.prepare(`UPDATE orders SET status='complete', updated_at=? WHERE id=?`).run(Date.now(), o.id);
  notify(o.seller_id, req.user.id, "order_complete", null, "confirmed delivery");
  res.json({ ok: true });
});

/* ================================================================
   UNREADS — the dot next to a channel name. Without this nobody knows
   anything happened, so nobody comes back.
================================================================ */
app.get("/api/unreads", auth, (req, res) => {
  // Never counts your own posts — you know what you wrote.
  const rows = db.prepare(`
    SELECT p.channel, COUNT(*) n FROM posts p
    LEFT JOIN channel_reads r ON r.user_id = ? AND r.channel = p.channel
    WHERE p.author_id != ? AND p.created_at > COALESCE(r.last_read_at, 0)
    GROUP BY p.channel`).all(req.user.id, req.user.id);
  const out = {};
  for (const r of rows) out[r.channel] = r.n;
  res.json({ unreads: out, muted: [...mutesFor(req.user.id)] });
});

app.post("/api/channels/:channel/read", auth, (req, res) => {
  db.prepare(
    `INSERT INTO channel_reads (user_id, channel, last_read_at) VALUES (?,?,?)
     ON CONFLICT(user_id, channel) DO UPDATE SET last_read_at = excluded.last_read_at`
  ).run(req.user.id, String(req.params.channel).slice(0, 40), Date.now());
  res.json({ ok: true });
});

/* ================================================================
   MENTIONS — @someone is how a conversation becomes a collaboration.
================================================================ */
const MENTION_RE = /@([a-z0-9._]{2,20})/gi;
function notifyMentions(text, actorId, postId, kind) {
  if (!text) return;
  const seen = new Set();
  let m;
  MENTION_RE.lastIndex = 0;
  while ((m = MENTION_RE.exec(text))) {
    const name = m[1].toLowerCase();
    if (seen.has(name)) continue;
    seen.add(name);
    const u = q.userByName.get(name);
    if (u && u.id !== actorId) {
      notify(u.id, actorId, kind || "mention", postId, text.slice(0, 80));
    }
  }
}

/* People you can @ — used by the mention picker. */
app.get("/api/mentionable", auth, (req, res) => {
  const term = (req.query.q || "").toString().toLowerCase().slice(0, 20);
  const hidden = blockedIds(req.user.id);
  const rows = db.prepare(`
    SELECT username, display_name, avatar_url, role, accent FROM users
    WHERE username != ? AND (? = '' OR username LIKE ? OR LOWER(display_name) LIKE ?)
    ORDER BY rep DESC LIMIT 8`).all(req.user.username, term, `${term}%`, `${term}%`);
  res.json({
    people: rows.filter((r) => !hidden.has(r.username)).map((r) => ({
      username: r.username, displayName: r.display_name, avatarUrl: r.avatar_url || "", role: r.role, accentHex: accentHex(r.accent),
    })),
  });
});

/* ================================================================
   SHARING
   Three different things people mean by "share":
     1. send it to a person      -> lands in their DMs
     2. put it in another lab    -> the reshare we already had
     3. send it OUT of the app   -> needs a public page a stranger can open
   This is (1) and (3). Cross-lab reshare stays where it was.
================================================================ */
app.post("/api/posts/:id/send", auth, verified, rateLimit({ max: 20, windowMs: 60000, key: "user" }), (req, res) => {
  const post = q.postById.get(Number(req.params.id));
  if (!post) return res.status(404).json({ error: "Post not found." });
  // `to` is what the app used to send; the route only read `username`, so in-app sends 404'd.
  const to = q.userByName.get(req.body?.username || req.body?.to || "");
  if (!to) return res.status(404).json({ error: "Member not found." });
  if (to.id === req.user.id) return res.status(400).json({ error: "You can't do this to your own account." });
  if (isBlocked(req.user.id, to.id)) return res.status(403).json({ error: "This isn't available." });

  const note = (req.body?.note || "").toString().trim().slice(0, 500);

  /* The post travels as a card (messaging v2), the note as its own line. */
  const t = threadFor(req.user.id, to.id);
  dmSend(t, req.user, { body: "", postId: post.id });
  if (note) dmSend(t, req.user, { body: note });
  res.json({ ok: true, chatId: t.id });
});

/* A single post, open to anyone with the link. This is what makes sharing
   out of the app worth anything — otherwise you're sending people to a
   sign-up wall and they just leave. Server-rendered so it previews in
   iMessage, Discord, and IG DMs. */
/* A shared listing link. The SPA reads /m/:id on boot and opens the
   listing (guests included — the Market is public); the server's only
   job is to hand over the app instead of a 404. */
app.get("/m/:id", (req, res) => listingPage(req, res));   // with the listing's own preview (server/instagram/alongside)

/* One post for the app — a /?p= link from its public page (2026-10-09).
   Published work for anyone; chat only for members, like the labs. */
app.get("/api/posts/:id", maybeAuth, (req, res) => {
  const rows = feedRows({ viewerId: req.user?.id || 0, limit: 1, postId: Number(req.params.id) || 0 });
  if (!rows.length || (!rows[0].is_work && !req.user)) return res.status(404).json({ error: "This post isn't available." });
  if (req.user && blockedIds(req.user.id).has(rows[0].author_username)) return res.status(404).json({ error: "This post isn't available." });
  res.json({ post: shapePost(rows[0]) });
});

app.get("/p/:id", (req, res) => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const notFound = lookNotFound("This post is private or has been removed.");
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(404).send(notFound);   // /p/abc used to show the newest post (2026-11-09)
  const rows = feedRows({ viewerId: 0, limit: 1, postId: id });
  /* Search Console 2026-11-09: a post that was deleted (its number was used — ids never come back) says 410 Gone,
     so Google drops the page in days instead of re-trying it for weeks; a number that never existed stays 404 */
  if (!rows.length) return res.status(postIdWasUsed(id) ? 410 : 404).send(notFound);
  const p = shapePost(rows[0]);
  // Only published work is shareable. Chat stays private, by design.
  if (!p.isWork) return res.status(404).send(notFound);

  const abs = (path) => (path ? (/^https?:/.test(path) ? path : `${baseUrl(req)}${path}`) : null);
  const img = abs(p.imageUrl) || abs(p.videoUrl && p.thumbUrl) || abs(p.author.avatarUrl) || `${baseUrl(req)}/labs-logo.png`;
  const accepted = p.collaborators.filter((c) => c.status === "accepted");
  const title = accepted.length
    ? `${p.author.displayName} × ${accepted.map((c) => c.display_name || c.username).join(" × ")}`
    : `${p.author.displayName} — LABS`;
  /* A collab in the title is the whole pitch: this is what happens here.
     Two names on one piece is more interesting than either name alone. */
  const desc = [
    p.body ? p.body.slice(0, 120) : null,
    `#${p.channel}`,
    p.likeCount ? `${p.likeCount} ♥` : null,
  ].filter(Boolean).join(" · ").slice(0, 200);
  const canonical = `${baseUrl(req)}/p/${p.id}`;

  const au = q.userByName.get(p.author.username);
  res.send(lookPage({
    title: esc(title),
    accent: accentHex(au && au.accent),   // the author's colour, as in the app
    head: `<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="LABS">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:secure_url" content="${esc(img)}">
<meta property="og:image:width" content="${p.mediaW || 512}">
<meta property="og:image:height" content="${p.mediaH || 512}">
<meta property="og:image:alt" content="${esc(title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(img)}">
<meta name="description" content="${esc(desc)}">
${ldJson({ "@context": "https://schema.org", "@type": "SocialMediaPosting", url: canonical, headline: (p.body || title).slice(0, 110), image: img,
  datePublished: new Date(p.createdAt).toISOString(), ...(p.editedAt ? { dateModified: new Date(p.editedAt).toISOString() } : {}),
  author: [ldPerson(p.author, baseUrl(req)), ...accepted.map((c) => ldPerson(c, baseUrl(req)))],
  interactionStatistic: { "@type": "InteractionCounter", interactionType: "https://schema.org/LikeAction", userInteractionCount: p.likeCount || 0 },
  isPartOf: { "@type": "WebSite", name: "LABS", url: baseUrl(req) } })}`,
    body: `
<a class="who" href="/u/${esc(p.author.username)}">
  ${p.author.avatarUrl ? `<img class="av ring" src="${esc(abs(p.author.avatarUrl))}" alt="">` : `<div class="av ring">${esc(p.author.displayName.slice(0, 2).toUpperCase())}</div>`}
  <div><div class="name">${esc(p.author.displayName)}</div><div class="cap">@${esc(p.author.username)} · ${esc(p.author.role)}</div></div>
</a>
${p.body ? `<p class="body" style="margin:0 0 14px">${esc(p.body)}</p>` : ""}
${p.imageUrl ? `<img class="media" src="${esc(p.imageUrl)}" alt="" style="max-height:none">` : ""}
${p.videoUrl ? `<video class="media" src="${esc(p.videoPlayUrl || p.videoUrl)}#t=${((p.video?.start || 0) / 1000).toFixed(2)}${p.video?.end ? "," + (p.video.end / 1000).toFixed(2) : ""}"${p.thumbUrl && p.thumbUrl !== p.imageUrl ? ` poster="${esc(p.thumbUrl)}"` : ""}${p.video?.muted ? " muted" : ""} controls playsinline preload="metadata"></video>` : ""}
${accepted.length ? `<div class="cap meta"><span class="mk">//</span> Built with ${accepted.map((c) => esc(c.display_name || c.username)).join(" + ")}</div>` : ""}
<div class="cap meta">${lookCount(p.likeCount, "like")} · ${lookCount(p.shareCount, "share")} · #${esc(p.channel)}</div>
<a class="btn block acc" href="/?p=${p.id}">Open in the app</a>
<p class="cap" style="margin-top:14px;text-align:center"><a href="/">Explore more work</a></p>`,
  }));
});

