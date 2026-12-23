/* ---- THE BAG · 2026-09-30 ----
   Several items from one seller, one payment, shipping combined (the
   dearest item's shipping — what one parcel costs). Each item is still
   its own order row, so shipping, reviews and rep work per item exactly
   as before; the rows share cart_id (the lead order's id) and the lead
   carries the shipping. Paid and settled only through the same bound
   checks as a single buy: the session must name the lead, and the
   amount must equal the whole group. */
function orderGroup(order) {
  if (!order?.cart_id) return order ? [order] : [];
  return db.prepare(`SELECT * FROM orders WHERE cart_id = ? ORDER BY id`).all(order.cart_id);
}
/* AN ACCEPTED OFFER BUYS ONE PIECE (2026-11-15). The offer prices one order (orders.offer_id), never above what the
   listing asks now, and is spent when that order is paid. Starting again while an earlier checkout at the offer is
   still open closes that one first (its Stripe page stops taking payment) — otherwise several could be opened at
   the offer price and all paid. {busy} = the earlier one can't be closed: it is being paid. */
try { db.exec(`ALTER TABLE orders ADD COLUMN offer_id INTEGER`); } catch {}
try { db.exec(`ALTER TABLE orders ADD COLUMN fee_cents INTEGER`); } catch {}          // LABS's commission on this order, fixed when it's made (2026-11-15)
try { db.exec(`ALTER TABLE orders ADD COLUMN refund_checked_at INTEGER`); } catch {}  // when Stripe was last asked whether it was given back
const feeStamp = (orderId, amountCents, seller) => db.prepare(`UPDATE orders SET fee_cents = ? WHERE id = ?`).run(platformFee(amountCents, feeFor(seller)), orderId);
async function offerFor(l, buyerId, seller) {
  const o = db.prepare(`SELECT id, amount_cents FROM offers WHERE listing_id=? AND buyer_id=? AND status='accepted' ORDER BY created_at DESC LIMIT 1`).get(l.id, buyerId);
  if (!o) return null;
  for (const p of db.prepare(`SELECT * FROM orders WHERE offer_id = ? AND status = 'pending'`).all(o.id)) {
    if (PAYMENTS_ENABLED && p.payment_ref && !(await expireSession(p.payment_ref, seller?.stripe_account))) return { busy: true };
    db.prepare(`UPDATE orders SET status='cancelled', updated_at=? WHERE status='pending' AND (id = ? OR (cart_id IS NOT NULL AND cart_id = ?))`).run(Date.now(), p.id, p.cart_id || -1);
  }
  return { id: o.id, amount: Math.min(o.amount_cents, l.price_cents) };
}
/* the order an offer priced remembers it; with no payments switched on nothing ever settles, so it is spent at once */
function offerTake(orderId, offer) {
  if (!offer) return;
  db.prepare(`UPDATE orders SET offer_id = ? WHERE id = ?`).run(offer.id, orderId);
  if (!PAYMENTS_ENABLED) db.prepare(`UPDATE offers SET status='used' WHERE id = ? AND status='accepted'`).run(offer.id);
}
const OFFER_BUSY = "Your payment is processing. Check your orders in a moment.";
const groupTotal = (g) => g.reduce((n, o) => n + o.amount_cents + (o.shipping_cents || 0), 0);
/* A paid session is only good for the group it was made for. */
function sessionFits(order, out) {
  const g = orderGroup(order);
  const lead = order.cart_id || order.id;
  return out.paid && String(out.orderId || "") === String(lead) && Number(out.amount) === groupTotal(g) ? g : null;
}

app.post("/api/cart/checkout", auth, verified, rateLimit({ max: 20, windowMs: 3600000, key: "user" }), async (req, res) => {
  const want = Array.isArray(req.body?.items) ? req.body.items.slice(0, 20) : [];
  if (!want.length) return res.status(400).json({ error: "Your bag is empty." });
  const lines = [], seen = new Set();
  for (const w of want) {
    const l = db.prepare(`SELECT * FROM listings WHERE id = ?`).get(Number(w?.listingId));
    if (!l) return res.status(400).json({ error: "An item in your bag is no longer available." });
    const key = l.id + ":" + (w.variant || "");
    if (seen.has(key)) continue;
    seen.add(key);
    if (l.status !== "active") return res.status(400).json({ error: `"${l.title}" has sold`, listingId: l.id });
    if (l.kind === "loop") return res.status(400).json({ error: "Loops must be purchased separately." });
    if (l.seller_id === req.user.id) return res.status(400).json({ error: "You can't buy your own listing." });
    if (lines.length && l.seller_id !== lines[0].l.seller_id) return res.status(400).json({ error: "You can check out with one seller at a time." });
    const v = pickVariant(l, w.variant);
    if (v?.error) return res.status(400).json({ error: `${l.title}: ${v.error}`, listingId: l.id });
    // Two lines of the same size can't take more than there is.
    const same = lines.filter((x) => x.l.id === l.id && (x.v?.id || "") === (v?.id || "")).length;
    if (!v && same >= (l.quantity ?? 1)) continue;
    /* an accepted offer: one piece of that listing at the offer, never above the price it asks now (offerFor, above) */
    const offer = lines.some((x) => x.l.id === l.id) ? null : await offerFor(l, req.user.id, q.userById.get(l.seller_id));
    if (offer?.busy) return res.status(409).json({ error: OFFER_BUSY });
    lines.push({ l, v, amount: offer ? offer.amount : l.price_cents, offer });
  }
  if (!lines.length) return res.status(400).json({ error: "The items in your bag are no longer available." });
  const seller = q.userById.get(lines[0].l.seller_id);
  if (!seller || seller.suspended) return res.status(409).json({ error: "These items aren't available right now." });   // a suspended seller sells nothing (2026-11-15)
  if (PAYMENTS_ENABLED && (!seller?.stripe_account || !seller.stripe_ready)) {
    notify(seller.id, req.user.id, "sale", null, "Someone tried to buy your items. Finish setting up payouts to sell them.");
    return res.status(409).json({ error: "This seller hasn't finished setting up payments yet. We've notified them.", sellerNotConnected: true });
  }
  const ship = Math.max(...lines.map((x) => x.l.shipping_cents || 0));
  const now = Date.now(), ids = [];
  const ins = db.prepare(`INSERT INTO orders (listing_id, buyer_id, seller_id, amount_cents, shipping_cents, variant_id, variant, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?)`);
  db.exec("BEGIN");
  try {
    lines.forEach((x, i) => ids.push(Number(ins.run(x.l.id, req.user.id, seller.id, x.amount, i ? 0 : ship,
      x.v?.id || "", variantLabel(x.v), now, now).lastInsertRowid)));
    db.prepare(`UPDATE orders SET cart_id = ? WHERE id IN (${ids.map(() => "?").join(",")})`).run(ids[0], ...ids);
    lines.forEach((x, i) => { offerTake(ids[i], x.offer); feeStamp(ids[i], x.amount, seller); });
    db.exec("COMMIT");
  } catch (e) { db.exec("ROLLBACK"); throw e; }
  const lead = ids[0], drop = () => db.prepare(`DELETE FROM orders WHERE cart_id = ?`).run(lead);

  if (PAYMENTS_ENABLED) {
    const base = baseUrl(req);
    const out = await createCheckout({
      orderId: lead, title: "", amountCents: lines.reduce((n, x) => n + x.amount, 0), shippingCents: ship,
      items: lines.map((x) => ({ title: x.v ? `${x.l.title} — ${variantLabel(x.v)}` : x.l.title, amountCents: x.amount })),
      currency: (lines[0].l.currency || "usd").toLowerCase(),
      successUrl: `${base}/api/market/checkout/done?session_id={CHECKOUT_SESSION_ID}&o=${lead}`,
      cancelUrl: `${base}/?checkout=cancelled`,
      buyerEmail: req.user.email, sellerAccount: seller.stripe_account,
      feePct: feeFor(seller), collectShipping: true, platformPaysStripe: seller.stripe_kind === "express",
    });
    if (out.error) { drop(); return checkoutFailed(res, out, seller.id, req.user.id, `${lines.length} item${lines.length > 1 ? "s" : ""}`); }
    db.prepare(`UPDATE orders SET payment_ref = ? WHERE cart_id = ?`).run(out.id, lead);
    return res.json({ orderId: lead, checkoutUrl: out.url });
  }
  // No card payments: reserve everything and let them settle up (no rep — see the single buy).
  for (const x of lines) takeStock(x.l.id, x.v?.id);
  notify(seller.id, req.user.id, "sale", null, `bought ${lines.length} item${lines.length > 1 ? "s" : ""}: ${lines.map((x) => x.l.title + (x.v ? ` (${variantLabel(x.v)})` : "")).join(", ").slice(0, 160)}. Arrange payment and shipping.`);
  res.json({ orderId: lead, arrange: true, count: lines.length });
});

/* Stripe wouldn't open checkout. A setup problem on the seller's Stripe
   account (no payment methods switched on) is the seller's to fix — tell
   them, and tell the buyer plainly; Stripe's own wording goes to the log. */
function checkoutFailed(res, out, sellerId, buyerId, what) {
  if (out.setup) {
    /* An Express seller has no payment settings of their own — what's missing
       is the rest of their payouts signup (2026-10-19). */
    const express = String(q.userById.get(sellerId)?.stripe_kind || "").startsWith("express");
    notify(sellerId, buyerId, "sale", null, express
      ? `Someone tried to buy ${what}, but your payouts aren't set up yet. Open the Market, tap Sell, and finish setting up payouts.`
      : `Someone tried to buy ${what}, but your Stripe account can't accept cards yet. In Stripe, open Settings → Payment methods and turn on Cards.`);
    return res.status(409).json({ error: "This seller isn't accepting card payments yet. We've notified them. You haven't been charged.", sellerNotConnected: true });
  }
  return res.status(502).json({ error: "Couldn't open checkout. You haven't been charged. Try again in a minute." });
}

/* Your shop at a glance: what's live, what's owed a parcel, what it made. */
app.get("/api/shop/stats", auth, (req, res) => {
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const me = req.user.id, month = Date.now() - 30 * 86400000;
  const paid = `status IN ('paid','shipped','complete')`;
  const gross = one(`SELECT COALESCE(SUM(amount_cents),0) n FROM orders WHERE seller_id=? AND ${paid}`, me).n;
  const fee = feeFor(req.user);
  // TNL's cut only comes off what went through card checkout; a sale the
  // buyer paid you for directly is all yours.
  const carded = one(`SELECT COALESCE(SUM(amount_cents),0) n FROM orders WHERE seller_id=? AND ${paid} AND payment_ref IS NOT NULL AND payment_ref != ''`, me).n;
  res.json({
    active: one(`SELECT COUNT(*) n FROM listings WHERE seller_id=? AND status='active'`, me).n,
    views: one(`SELECT COALESCE(SUM(views),0) n FROM listings WHERE seller_id=? AND status='active'`, me).n,
    saves: one(`SELECT COUNT(*) n FROM listing_likes ll JOIN listings l ON l.id=ll.listing_id WHERE l.seller_id=? AND l.status='active'`, me).n,
    toShip: one(`SELECT COUNT(*) n FROM orders WHERE seller_id=? AND status IN ('pending','paid') AND (status='paid' OR payment_ref IS NULL OR payment_ref='')`, me).n,
    sold: one(`SELECT COUNT(*) n FROM orders WHERE seller_id=? AND ${paid}`, me).n,
    gross, net: gross - Math.round(carded * fee / 100), feePct: fee,
    month: one(`SELECT COALESCE(SUM(amount_cents),0) n FROM orders WHERE seller_id=? AND ${paid} AND created_at>?`, me, month).n,
  });
});

/* The bag lives on the phone; this checks it against the shop — what's
   still for sale, at what price, in which sizes. */
app.post("/api/cart/check", maybeAuth, (req, res) => {
  const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).map(Number).filter(Number.isInteger).slice(0, 40);
  if (!ids.length) return res.json({ listings: [] });
  const rows = db.prepare(`${LISTING_SELECT} WHERE l.id IN (${ids.map(() => "?").join(",")})`).all(...ids);
  res.json({ listings: shapeListings(rows, req.user?.id) });
});
