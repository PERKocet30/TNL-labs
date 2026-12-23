// ORDER SETTLE v1.0 — 2026-10-18 ("seamless payments"). A buyer who pays and
// never comes back (closed tab, Instagram's browser) still gets their order
// settled — in the background, every 5 minutes, through the same guarded
// path as the checkout return. After paying, the buyer lands on that
// order (?checkout=paid&o=); a payment still clearing isn't called failed.
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdirSync, rmSync, readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TMP = join(ROOT, "test", ".tmp", "order-settle");
rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true });
process.env.TNL_DATA = TMP;
const { db } = await import(ROOT + "/src/db.js");
let pass = 0, fail = 0;
const t = (n, ok) => { ok ? pass++ : fail++; console.log("  " + (ok ? "✓" : "✗") + "  " + n); };

const now = Date.now();
const U = (n, ready = 0) => Number(db.prepare(`INSERT INTO users (username,display_name,email,role,password_hash,email_verified,stripe_account,stripe_ready,rep,created_at) VALUES (?,?,?,?,?,1,?,?,0,?)`)
  .run(n, n, n + "@x.com", "Model", "h", ready ? "acct_" + n : "", ready, now).lastInsertRowid);
const seller = U("seller", 1), buyer = U("buyer");
const L = (title, price, ship, qty = 1) => Number(db.prepare(
  `INSERT INTO listings (seller_id,title,price_cents,shipping_cents,images,quantity,variants,kind,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`)
  .run(seller, title, price, ship, '["/u/a.jpg"]', qty, "[]", "physical", now, now).lastInsertRowid);
const O = (lid, amt, ship, ref, ageMin, checkedMin = ageMin) => Number(db.prepare(
  `INSERT INTO orders (listing_id,buyer_id,seller_id,amount_cents,shipping_cents,payment_ref,status,created_at,updated_at) VALUES (?,?,?,?,?,?,'pending',?,?)`)
  .run(lid, buyer, seller, amt, ship, ref, now - ageMin * 60000, now - checkedMin * 60000).lastInsertRowid);

// Stripe, as the server would see it: session id → what verifySession says
const SESS = {}, asked = [];
const verifySession = async (sid) => { asked.push(sid); return SESS[sid] || { paid: false, clearing: false }; };
const q = { userById: db.prepare(`SELECT * FROM users WHERE id = ?`) };
const told = [], rep = [], routes = {}, timers = [], REFUNDS = {}, took = [];
const read = (f) => readFileSync(join(ROOT, "src", f), "utf8");
const os = read("server/orders/orders-sharing.js");
const part = os.slice(os.indexOf('app.get("/api/market/checkout/done"'), os.indexOf("\n", os.indexOf("setInterval(() => { reconcileAll()")) + 1);
const X = new Function("db", "randomBytes", "q", "notify", "app", "auth", "verified", "maybeAuth", "rateLimit", "baseUrl", "feeFor",
  "createCheckout", "verifySession", "awardRep", "LISTING_SELECT", "shapeListings", "PAYMENTS_ENABLED", "setInterval", "refundState", "revokeRep", "platformFee",
  read("server/market/stock.js") + "\n" + read("server/orders/cart.js") + "\n" + part + "\nreturn {reconcileAll, reconcileOrders, settlePaidOrder, offerFor, offerTake, refundSweep, feeStamp, repPairRecent};")(
  db, randomBytes, q, (...a) => told.push(a),
  { post: (p, ...h) => { routes["POST " + p] = h.at(-1); }, get: (p, ...h) => { routes["GET " + p] = h.at(-1); } },
  null, null, null, () => null, () => "https://x", () => 10, async () => ({}), verifySession,
  (...a) => { rep.push(a); db.prepare(`INSERT INTO rep_events (user_id, kind, amount, source_id, created_at) VALUES (?,?,15,?,?)`).run(a[0], a[1], a[2], Date.now()); }, "", (r) => r, true, (fn, ms) => { timers.push({ fn, ms }); return { unref() {} }; },
  async (sid) => REFUNDS[sid] || { refunded: false }, (...a) => { took.push(a); db.prepare(`INSERT INTO rep_events (user_id, kind, amount, source_id, created_at) VALUES (?,?,-15,?,?)`).run(a[0], a[1], a[2], Date.now()); return -15; }, (cents, pct) => Math.round(cents * pct / 100));

const status = (id) => db.prepare(`SELECT status FROM orders WHERE id=?`).get(id).status;
const tee = L("Tee", 5000, 800, 3), cap = L("Cap", 3000, 0, 1);

console.log("\nIN THE BACKGROUND");
t("a background check is scheduled every 5 minutes", timers.length === 1 && timers[0].ms === 300000);
t("…and so is one that asks Stripe about refunds", os.includes('setInterval(() => { refundSweep().catch((e) => console.error("[orders] refund check", e?.message || e)); }, 300000)'));
const paidGone = O(tee, 5000, 800, "cs_paid", 10);
SESS.cs_paid = { paid: true, orderId: String(paidGone), amount: 5800, ship: { name: "B", address: "1 St" } };
const fresh = O(tee, 5000, 800, "cs_fresh", 2);           // still on Stripe's page
SESS.cs_fresh = { paid: true, orderId: String(fresh), amount: 5800 };
const abandoned = O(cap, 3000, 0, "cs_gone", 26 * 60);    // never paid, a day old
const clearing = O(cap, 3000, 0, "cs_clear", 26 * 60);    // a bank payment, a day in
SESS.cs_clear = { paid: false, clearing: true };
const wrong = O(cap, 3000, 0, "cs_wrong", 10);            // a paid session that isn't this order's
SESS.cs_wrong = { paid: true, orderId: "999", amount: 3000 };
await timers[0].fn(); await new Promise((r) => setTimeout(r, 50));
t("paid and never came back: settled without anyone opening orders", status(paidGone) === "paid");
t("…the seller is told to ship and earns the sale's rep", told.some((a) => a[0] === seller && /ready to ship/.test(a[4])) && rep.some((a) => a[0] === seller && a[1] === "sale_made"));
t("…the address the buyer gave Stripe is kept", db.prepare(`SELECT ship_address FROM orders WHERE id=?`).get(paidGone).ship_address === "1 St");
t("…one unit leaves the stock", db.prepare(`SELECT quantity FROM listings WHERE id=?`).get(tee).quantity === 2);
t("someone still on Stripe's page isn't asked about yet (5-minute grace)", status(fresh) === "pending" && !asked.includes("cs_fresh"));
t("unpaid past a checkout's life: cancelled", status(abandoned) === "cancelled");
t("still clearing a day later: kept (bank payments take days)", status(clearing) === "pending");
t("a paid session that names another order changes nothing", status(wrong) === "pending");
asked.length = 0; await timers[0].fn();
t("each order is asked about at most every 5 minutes", !asked.includes("cs_clear") && !asked.includes("cs_wrong"));
t("settling twice is impossible", rep.filter((a) => a[2] === paidGone).length === 1);

console.log("\nTHE WAY BACK FROM STRIPE");
const back = O(cap, 3000, 0, "cs_back", 1);
SESS.cs_back = { paid: true, orderId: String(back), amount: 3000 };
let to = null; const res = { redirect: (u) => { to = u; } };
await routes["GET /api/market/checkout/done"]({ query: { session_id: "cs_back", o: String(back) } }, res);
t("paid: lands on that order's confirmation", to === `/?checkout=paid&o=${back}` && status(back) === "paid");
const slow = O(tee, 5000, 800, "cs_slow", 1);
SESS.cs_slow = { paid: false, clearing: true };
await routes["GET /api/market/checkout/done"]({ query: { session_id: "cs_slow", o: String(slow) } }, res);
t("still clearing: says processing, not failed", to === `/?checkout=processing&o=${slow}` && status(slow) === "pending");
await routes["GET /api/market/checkout/done"]({ query: { session_id: "cs_nope", o: String(slow) } }, res);
t("not paid: failed", to === "/?checkout=failed");

console.log("\nTHE AUDIT, 2026-11-15");
/* only the payment LABS started for this order settles it — a look-alike on the seller's own Stripe (same order number, same total, no commission) doesn't */
const mine = O(cap, 3000, 0, "cs_mine", 1);
SESS.cs_lookalike = { paid: true, orderId: String(mine), amount: 3000 };
await routes["GET /api/market/checkout/done"]({ query: { session_id: "cs_lookalike", o: String(mine) } }, res);
t("a paid session that isn't the one LABS started for this order: refused, nothing settles", to === "/?checkout=failed" && status(mine) === "pending" && !asked.includes("cs_lookalike"));
const noref = O(cap, 3000, 0, null, 1);
await routes["GET /api/market/checkout/done"]({ query: { session_id: "cs_lookalike", o: String(noref) } }, res);
t("…nor an order LABS never started a payment for", to === "/?checkout=failed" && status(noref) === "pending");
/* an accepted offer buys one piece: it is spent when that order is paid */
const offerId = Number(db.prepare(`INSERT INTO offers (listing_id, buyer_id, amount_cents, status, created_at) VALUES (?,?,?,'accepted',?)`).run(tee, buyer, 4000, now).lastInsertRowid);
const full = O(tee, 5000, 800, "cs_full", 1);   // an older checkout at the full price, not priced by the offer
SESS.cs_full = { paid: true, orderId: String(full), amount: 5800 };
await routes["GET /api/market/checkout/done"]({ query: { session_id: "cs_full", o: String(full) } }, res);
t("paying an order the offer didn't price leaves the offer alone", status(full) === "paid" && db.prepare(`SELECT status FROM offers WHERE id=?`).get(offerId).status === "accepted");
const off = O(tee, 4000, 800, "cs_offer", 1);
db.prepare(`UPDATE orders SET offer_id = ? WHERE id = ?`).run(offerId, off);
SESS.cs_offer = { paid: true, orderId: String(off), amount: 4800 };
await routes["GET /api/market/checkout/done"]({ query: { session_id: "cs_offer", o: String(off) } }, res);
t("paying with an accepted offer spends it — the next piece is at the listing's price", status(off) === "paid" && db.prepare(`SELECT status FROM offers WHERE listing_id=? AND buyer_id=?`).get(tee, buyer).status === "used");

/* one order per offer: starting again closes the earlier checkout at the offer; one that's being paid can't be closed */
const closed = []; let paidAlready = false;
globalThis.expireSession = async (sid) => { closed.push(sid); return !paidAlready; };
const hat = L("Hat", 6000, 0, 10);
const hatRow = db.prepare(`SELECT * FROM listings WHERE id=?`).get(hat), sellerRow = q.userById.get(seller);
const hatOffer = Number(db.prepare(`INSERT INTO offers (listing_id, buyer_id, amount_cents, status, created_at) VALUES (?,?,?,'accepted',?)`).run(hat, buyer, 3500, now).lastInsertRowid);
const o1 = await X.offerFor(hatRow, buyer, sellerRow);
const first = O(hat, o1.amount, 0, "cs_hat1", 1); X.offerTake(first, o1);
t("an accepted offer prices the order, and the order remembers which offer", o1.amount === 3500 && db.prepare(`SELECT offer_id FROM orders WHERE id=?`).get(first).offer_id === hatOffer);
const o2 = await X.offerFor(hatRow, buyer, sellerRow);
t("starting again closes the earlier checkout first — two can't both be paid at the offer", o2 && o2.amount === 3500 && closed.includes("cs_hat1") && status(first) === "cancelled");
const second = O(hat, o2.amount, 0, "cs_hat2", 1); X.offerTake(second, o2);
SESS.cs_hat1 = { paid: true, orderId: String(first), amount: 3500 };
await routes["GET /api/market/checkout/done"]({ query: { session_id: "cs_hat1", o: String(first) } }, res);
t("…and the closed one can't settle even if someone comes back with it", status(first) === "cancelled");
paidAlready = true;   // Stripe: that checkout is complete — it can't be closed
const o3 = await X.offerFor(hatRow, buyer, sellerRow);
t("while the offer's checkout is being paid, another can't be opened at the offer", o3 && o3.busy === true && status(second) === "pending");
SESS.cs_hat2 = { paid: true, orderId: String(second), amount: 3500 };
await routes["GET /api/market/checkout/done"]({ query: { session_id: "cs_hat2", o: String(second) } }, res);
t("paid: the offer is spent, and the next piece is at the listing's price", status(second) === "paid" && db.prepare(`SELECT status FROM offers WHERE id=?`).get(hatOffer).status === "used" && (await X.offerFor(hatRow, buyer, sellerRow)) === null);

console.log("\nSALE REP CAN'T BE FARMED · THE FEE IS SAVED · A REFUND IS HEARD (2026-11-15)");
const pal = U("pal"), shop = U("shop", 1);
const PO = (lid, who, amt, ref) => Number(db.prepare(`INSERT INTO orders (listing_id,buyer_id,seller_id,amount_cents,shipping_cents,payment_ref,status,created_at,updated_at) VALUES (?,?,?,?,0,?,'pending',?,?)`).run(lid, who, shop, amt, ref, now, now).lastInsertRowid);
const sock = Number(db.prepare(`INSERT INTO listings (seller_id,title,price_cents,shipping_cents,images,quantity,variants,kind,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`).run(shop, "Sock", 100, 0, '["/u/a.jpg"]', 50, "[]", "physical", now, now).lastInsertRowid);
const before = rep.filter((a) => a[0] === shop && a[1] === "sale_made").length;
for (let i = 0; i < 3; i++) { const id = PO(sock, pal, 100, "cs_sock" + i); X.settlePaidOrder(db.prepare(`SELECT * FROM orders WHERE id=?`).get(id), { paid: true }); }
t("three $1 sales to the same buyer: all paid, sale rep once", db.prepare(`SELECT COUNT(*) n FROM orders WHERE seller_id=? AND status='paid'`).get(shop).n === 3 && rep.filter((a) => a[0] === shop && a[1] === "sale_made").length - before === 1);
const other = PO(sock, buyer, 100, "cs_sock_b"); X.settlePaidOrder(db.prepare(`SELECT * FROM orders WHERE id=?`).get(other), { paid: true });
t("a sale to a different buyer still earns it", rep.filter((a) => a[0] === shop && a[1] === "sale_made").length - before === 2);
const fo = PO(sock, pal, 5000, "cs_fee"); X.feeStamp(fo, 5000, q.userById.get(shop));
t("the commission is written on the order when it's made (the stand-in rate here is 10%)", db.prepare(`SELECT fee_cents FROM orders WHERE id=?`).get(fo).fee_cents === 500);
/* refunds: asked on the five-minute check; a full refund marks the order, takes the sale's rep back, tells both people */
const sold = db.prepare(`SELECT id FROM orders WHERE seller_id=? AND status='paid' AND payment_ref='cs_sock0'`).get(shop).id;
REFUNDS.cs_sock1 = { refunded: false, partial: true }; REFUNDS.cs_sock0 = { refunded: true };
told.length = 0; await X.refundSweep();
t("a full refund on Stripe: the order says refunded, the rep that sale gave is taken back, both are told", status(sold) === "refunded" && took.some((a) => a[0] === shop && a[1] === "sale_made" && a[2] === sold) && told.filter((a) => a[2] === "refunded").length === 2);
t("a part refund, and orders nobody refunded, are left as they are", db.prepare(`SELECT status FROM orders WHERE payment_ref='cs_sock1'`).get().status === "paid" && status(other) === "paid");
REFUNDS.cs_sock2 = { refunded: true }; took.length = 0; await X.refundSweep();
/* a refunded sale doesn't block the next real one to the same buyer (the review of this change, 2026-11-15) */
{ const n0 = rep.filter((a) => a[0] === shop && a[1] === "sale_made").length;
  const re = PO(sock, pal, 100, "cs_sock_re"); X.settlePaidOrder(db.prepare(`SELECT * FROM orders WHERE id=?`).get(re), { paid: true });
  t("the sale that earned the rep was refunded, so the buyer's next real purchase earns it", rep.filter((a) => a[0] === shop && a[1] === "sale_made").length - n0 === 1);
  db.prepare(`UPDATE orders SET refund_checked_at = ? WHERE id = ?`).run(now, re); }
t("each order is asked about at most every six hours", db.prepare(`SELECT status FROM orders WHERE payment_ref='cs_sock2'`).get().status === "paid" && took.length === 0);
db.prepare(`UPDATE orders SET refund_checked_at = ? WHERE payment_ref = 'cs_sock2'`).run(now - 7 * 3600000); await X.refundSweep();
t("…then again: that one is refunded too, and it gave no rep, so none is taken", db.prepare(`SELECT status FROM orders WHERE payment_ref='cs_sock2'`).get().status === "refunded" && took.length === 0);

console.log("\nIN THE APP");
const app = read("app/market/order-done.js"), boot = read("app/feed/feed-boot.js"), router = read("app/market/browse.js");
t("the return opens Order confirmed for that order", boot.includes('if(p.get("o"))orderDoneOpen(p.get("o"),st)') && router.includes('if(MKTVIEW==="confirmed")return orderDoneHTML();'));
t("it shows what was bought, the total, where it's going and what's next", ["Subtotal", "Shipping", "Total", "Shipping to", "What happens next", "View order", "Keep shopping"].every((w) => app.includes(w)));
t("a bag shows every item (orders carry their bag id)", app.includes("o.cart===DONEID") && os.includes("cart: r.cart_id || r.id"));
t("clearing has its own words", app.includes("Payment processing"));
console.log(`\n  ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
