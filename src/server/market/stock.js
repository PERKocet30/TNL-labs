/* ---- STOCK · sizes and colours · 2026-09-30 ----
   A listing can carry variants: [{id, size, colour, qty}]. None = one item
   with a quantity, as it always was. Every unit that leaves goes through
   takeStock(), so the arrange path and the paid path can't drift. */
const variantLabel = (v) => (v ? [v.size, v.colour].filter(Boolean).join(" / ") : "");
function parseVariants(r) {
  try { const v = JSON.parse(r?.variants || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
const stockOf = (vs) => vs.reduce((n, v) => n + (v.qty || 0), 0);

/* What a seller sends → what we store. Ids are kept when a row is edited
   (an order points at one), made up for new rows. Blank rows and repeats
   are dropped. */
function cleanVariants(list) {
  if (!Array.isArray(list)) return [];
  const out = [], seen = new Set();
  for (const x of list.slice(0, 40)) {
    const size = String(x?.size ?? "").trim().slice(0, 20), colour = String(x?.colour ?? "").trim().slice(0, 30);
    if (!size && !colour) continue;
    const key = (size + "|" + colour).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    let id = String(x?.id ?? "").replace(/[^a-z0-9]/gi, "").slice(0, 12);
    if (!id || out.some((o) => o.id === id)) id = randomBytes(4).toString("hex");
    out.push({ id, size, colour, qty: Math.min(500, Math.max(0, Math.round(Number(x?.qty)) || 0)) });
  }
  return out;
}

/* Which variant a buyer asked for. null when the listing has none;
   { error } when it has some and the pick is missing or sold out. */
function pickVariant(l, variantId) {
  const vs = parseVariants(l);
  if (!vs.length) return null;
  const v = vs.find((x) => x.id === String(variantId || ""));
  if (!v) return { error: "Choose a size first." };
  if (v.qty < 1) return { error: `${variantLabel(v)} is sold out` };
  return v;
}

/* One unit leaves. Returns false when there was nothing left to take (the
   caller tells the seller it oversold). The listing closes at zero. */
function takeStock(listingId, variantId) {
  const l = db.prepare(`SELECT * FROM listings WHERE id=?`).get(listingId);
  if (!l || l.status !== "active") return false;
  const vs = parseVariants(l), now = Date.now();
  let left;
  if (vs.length) {
    const v = vs.find((x) => x.id === variantId);
    if (!v || v.qty < 1) return false;
    v.qty--;
    left = stockOf(vs);
    db.prepare(`UPDATE listings SET variants=?, updated_at=? WHERE id=?`).run(JSON.stringify(vs), now, l.id);
  } else left = Math.max(0, (l.quantity ?? 1) - 1);
  if (left === 0) db.prepare(`UPDATE listings SET quantity=0, status='sold', sold_at=?, updated_at=? WHERE id=?`).run(now, now, l.id);
  else db.prepare(`UPDATE listings SET quantity=?, updated_at=? WHERE id=?`).run(left, now, l.id);
  return true;
}

/* A seller changed the price. A cut tags the listing "Price dropped" for
   two weeks and tells everyone who saved it; a rise clears the tag. The
   "was" price is the highest in the current run of cuts. */
const DROP_MS = 14 * 86400000;
const usd = (c) => "$" + (c / 100).toFixed(2);
function priceChanged(l, cents, actorId) {
  if (cents === l.price_cents || l.kind === "loop") return;
  if (cents > l.price_cents) {
    db.prepare(`UPDATE listings SET prev_price_cents=NULL, price_dropped_at=NULL WHERE id=?`).run(l.id);
    return;
  }
  const running = l.prev_price_cents && Date.now() - (l.price_dropped_at || 0) < DROP_MS ? l.prev_price_cents : 0;
  db.prepare(`UPDATE listings SET prev_price_cents=?, price_dropped_at=? WHERE id=?`).run(Math.max(l.price_cents, running), Date.now(), l.id);
  if (l.status !== "active") return;
  for (const r of db.prepare(`SELECT user_id FROM listing_likes WHERE listing_id=?`).all(l.id))
    notify(r.user_id, actorId, "price_drop", null, `"${l.title}" is now ${usd(cents)} (was ${usd(l.price_cents)})`);
}
const priceDrop = (r) => r.compare_cents > r.price_cents ? r.compare_cents
  : r.prev_price_cents > r.price_cents && Date.now() - (r.price_dropped_at || 0) < DROP_MS ? r.prev_price_cents : null;

/* SELLER TYPE · 2026-10-18 — "different options for brands or vintage
   sellers… a brand can sell multiple new items with different variations,
   versus someone selling a custom piece." A custom piece is one of one, so
   its stock is held at 1 with no sizes to pick — the "1 of 1" tag can't lie. */
const SELL_TYPES = ["brand", "vintage", "custom"];
function setSellType(id, v) {
  if (v === undefined) return;
  const t = SELL_TYPES.includes(v) ? v : "";
  db.prepare(`UPDATE listings SET sell_type=? WHERE id=?`).run(t, id);
  if (t === "custom") db.prepare(`UPDATE listings SET quantity=MIN(quantity,1), variants='[]' WHERE id=?`).run(id);
}

/* COMPARE-AT · 2026-10-18 — the seller's own "was" price, like Shopify's
   compare-at price: $80 crossed out next to $65. Kept only when it's above
   the price (anything else clears it); it beats an automatic price drop. */
function setCompare(id, v, priceCents) {
  if (v === undefined) return;
  const c = Math.round(Number(v) * 100) || 0;
  db.prepare(`UPDATE listings SET compare_cents=? WHERE id=?`).run(c > priceCents && c <= 5000000 ? c : null, id);
}

/* Market search by size: the listing's own size, or a variant that's still
   in stock in that size. */
const SIZE_MATCH = `(l.size = ? OR EXISTS (SELECT 1 FROM json_each(l.variants) v
  WHERE json_extract(v.value,'$.size') = ? AND json_extract(v.value,'$.qty') > 0))`;
