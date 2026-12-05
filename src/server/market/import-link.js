/* ================================================================
   LIST FROM A LINK · v1.0 — 2026-12-05. "Make it easier for people and
   brands to list their product — seamless and easy."
   A seller who already sells a piece somewhere (their Shopify store, their
   own site, another market) pastes its link on the first screen of the sell
   walkthrough, and LABS reads the page for them: title, description, price,
   brand and photos. Nothing is listed — the walkthrough carries on with the
   answers filled in, and the seller checks every one.

   How a page is read, best source first:
     1. a Shopify product (/products/<handle>): the store's own product JSON
     2. the page's product data (JSON-LD, schema.org Product)
     3. the page's preview tags (og:title, og:image, product:price:amount)
   The page is fetched through safeGet (server/posts/links.js): public
   addresses only, checked at connect time on every hop — the same guard the
   link previews use. A page is somebody else's words: it is read by
   position and parsed as data, never run, and every field is cut to size.

   Photos are copied, not pointed at. The app asks for each picture through
   /api/market/import-image and puts it through its own upload (uploadWork),
   so a listing's photos are LABS uploads like any other and can't change
   after. That route only hands back pictures this seller's last import
   found (10 minutes), and only real JPEG / PNG / WebP by their first bytes —
   it is not a door to fetch anything.
     POST /api/market/import-link  { url } → { title, description, price, currency, brand, site, images }
     GET  /api/market/import-image?u=<one of those images>
================================================================ */
const IMPORT_MAX_IMAGES = 6;
const impCut = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/* HTML → plain words, by position (no pattern runs across the page). Blocks become line breaks. */
function impText(html, max = 2000) {
  const s = String(html ?? "").slice(0, 60000); let out = "", i = 0;
  while (i < s.length && out.length < max * 2) {
    const a = s.indexOf("<", i);
    if (a === -1) { out += s.slice(i); break; }
    out += s.slice(i, a);
    const b = s.indexOf(">", a); if (b === -1) break;
    const tag = s.slice(a + 1, Math.min(b, a + 12)).toLowerCase().replace(/^\//, "");
    if (/^(script|style)\b/.test(tag) && s[a + 1] !== "/") { const end = s.toLowerCase().indexOf("</" + tag.match(/^[a-z]+/)[0], b); i = end === -1 ? s.length : end; continue; }
    if (/^(br|p|div|li|h[1-6]|tr)\b/.test(tag)) out += "\n";
    i = b + 1;
  }
  return out.split("\n").map((l) => unescapeHtml(l)).filter(Boolean).join("\n").slice(0, max);
}
/* "1,299.00" · 45 · "45.5" → "1299.00" · "45.00" · "45.50"; anything else → "" */
function impPrice(v) {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n >= 1 && n < 1000000 ? n.toFixed(2) : "";
}
/* picture links: https only, absolute, once each, at most six */
function impImages(list, base) {
  const out = [];
  for (const x of [].concat(list || [])) {
    let u = typeof x === "string" ? x : x && (x.src || x.url || x.contentUrl);
    if (!u || typeof u !== "string") continue;
    try { u = new URL(u.startsWith("//") ? "https:" + u : u, base).href; } catch { continue; }
    if (!/^https:\/\//i.test(u) || u.length > 600 || out.includes(u)) continue;
    out.push(u); if (out.length >= IMPORT_MAX_IMAGES) break;
  }
  return out;
}
/* 1 · a Shopify store's product JSON ({ product: { title, body_html, vendor, images, variants } }) */
function impShopify(obj, base) {
  const p = obj && obj.product; if (!p || typeof p !== "object" || !p.title) return null;
  const v = Array.isArray(p.variants) && p.variants[0] || {};
  return { title: impCut(p.title, 120), description: impText(p.body_html), price: impPrice(v.price), currency: "",
    brand: impCut(p.vendor, 60), images: impImages(p.images || (p.image ? [p.image] : []), base) };
}
/* 2 · JSON-LD: every <script type="application/ld+json">, found by position; the first schema.org Product wins */
function impLdProduct(html) {
  const low = html.toLowerCase(); let found = null;
  for (let i = low.indexOf("application/ld+json"), n = 0; i !== -1 && n < 20 && !found; i = low.indexOf("application/ld+json", i + 10), n++) {
    const a = html.indexOf(">", i), b = a === -1 ? -1 : low.indexOf("</script", a);
    if (a === -1 || b === -1 || b - a > 300000) continue;
    let data; try { data = JSON.parse(html.slice(a + 1, b)); } catch { continue; }
    const stack = [data]; let seen = 0;
    while (stack.length && seen++ < 400 && !found) {
      const x = stack.pop();
      if (Array.isArray(x)) { stack.push(...x.slice(0, 50)); continue; }
      if (!x || typeof x !== "object") continue;
      if ([].concat(x["@type"] || []).some((t) => /^(https?:\/\/schema\.org\/)?Product$/i.test(String(t)))) { found = x; break; }
      if (x["@graph"]) stack.push(x["@graph"]);
      if (x.mainEntity) stack.push(x.mainEntity);
    }
  }
  return found;
}
function impFromLd(p, base) {
  if (!p || !p.name) return null;
  const offer = [].concat(p.offers || [])[0] || {}, o = [].concat(offer.offers || [])[0] || offer;
  const brand = p.brand && (typeof p.brand === "string" ? p.brand : p.brand.name);
  return { title: impCut(p.name, 120), description: impText(p.description), price: impPrice(o.price ?? o.lowPrice ?? (o.priceSpecification || {}).price),
    currency: impCut(o.priceCurrency || (o.priceSpecification || {}).priceCurrency, 3).toUpperCase(), brand: impCut(brand, 60), images: impImages(p.image, base) };
}
/* 3 · the preview tags every shop page carries */
function impFromMeta(html, base) {
  const tags = metaTags(html), m = (k) => unescapeHtml(tags.get(k) || "");
  const title = m("og:title") || m("twitter:title") || unescapeHtml(pageTitle(html));
  return { title: impCut(title, 120), description: impCut(m("og:description") || m("description"), 2000),
    price: impPrice(m("product:price:amount") || m("og:price:amount")), currency: impCut(m("product:price:currency") || m("og:price:currency"), 3).toUpperCase(),
    brand: impCut(m("product:brand") || m("og:brand"), 60), images: impImages([m("og:image:secure_url"), m("og:image"), m("twitter:image")].filter(Boolean), base) };
}
/* a page → what we could read: product data first, the preview tags fill what it left empty */
function impPage(html, base) {
  const ld = impFromLd(impLdProduct(html), base), meta = impFromMeta(html, base);
  if (!ld) return meta.title ? meta : null;
  for (const k of ["description", "price", "currency", "brand"]) if (!ld[k]) ld[k] = meta[k];
  if (!ld.images.length) ld.images = meta.images;
  return ld;
}

const importSeen = new Map();   // seller → { at, urls } : the pictures their last import found
async function importFromLink(url) {
  let u; try { u = new URL(String(url || "").trim()); } catch { throw Object.assign(new Error("That doesn't look like a link."), { status: 400 }); }
  let got = null;
  const shop = /^(.*\/products\/[^/?#.]+)/.exec(u.pathname);
  if (shop) {
    try {
      const r = await safeGet(u.origin + shop[1] + ".json", { maxBytes: 400000, stopAt: null, accept: "application/json" });
      got = r.cut ? null : impShopify(JSON.parse(r.body), r.url);
    } catch { got = null; }
  }
  if (!got) {
    const r = await safeGet(u.href, { maxBytes: 900000, timeout: 8000, stopAt: null });
    got = /html|xml/i.test(r.type) || !r.type ? impPage(r.body, r.url) : null;
  }
  if (!got || !got.title) throw Object.assign(new Error("Couldn't read that page. Add the listing by hand."), { status: 422 });
  return { ...got, site: siteOf(u.href).slice(0, 60) };
}
app.post("/api/market/import-link", auth, rateLimit({ max: 10, windowMs: 60000, key: "user" }), async (req, res) => {
  const url = String((req.body || {}).url || "").slice(0, 600);
  try {
    const got = await importFromLink(url);
    importSeen.set(req.user.id, { at: Date.now(), urls: new Set(got.images) });
    if (importSeen.size > 500) importSeen.delete(importSeen.keys().next().value);
    res.json(got);
  } catch (e) {
    res.status(e.status === 400 || e.status === 422 ? e.status : 422).json({ error: e.status === 400 || e.status === 422 ? e.message : e.blocked ? "That link can't be read from here." : "Couldn't read that page. Add the listing by hand." });
  }
});
/* the first bytes say what a file is — never its name or what the other server calls it */
function impImageType(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(4) === 0x0d0a1a0a) return "image/png";
  if (b.length > 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return "";
}
app.get("/api/market/import-image", auth, rateLimit({ max: 40, windowMs: 60000, key: "user" }), async (req, res) => {
  const u = String(req.query.u || ""), mine = importSeen.get(req.user.id);
  if (!mine || Date.now() - mine.at > 600000 || !mine.urls.has(u)) return res.status(403).json({ error: "Paste the link again." });
  try {
    const r = await safeGet(u, { maxBytes: 12 * 1024 * 1024, timeout: 12000, stopAt: null, accept: "image/jpeg,image/png,image/webp,image/*" });
    const type = r.cut ? "" : impImageType(r.buf);
    if (!type) return res.status(415).json({ error: "That picture can't be used." });
    res.set({ "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Disposition": "attachment" }).send(r.buf);
  } catch { res.status(502).json({ error: "That picture didn't come through." }); }
});
