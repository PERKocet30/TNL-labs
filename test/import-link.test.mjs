// List from a link (2026-12-05): a seller pastes the link to a piece where it's already sold and the
// sell walkthrough is filled in from that page (server/market/import-link.js, app/market/sell-import.js).
// Part 1 runs the real page-reading code (lifted from the server parts) on pages written here.
// Part 2 boots a test copy and checks the two routes can't be turned into a way to fetch anything.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { rmSync, mkdirSync, readFileSync } from "node:fs";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(ROOT, "test/.tmp/import-link");
rmSync(DATA, { recursive: true, force: true }); mkdirSync(join(DATA, "uploads"), { recursive: true });
process.env.TNL_DATA = DATA;
let pass = 0, fail = 0;
const t = (n, ok) => { ok ? pass++ : fail++; console.log("  " + (ok ? "✓" : "✗") + "  " + n); };

const links = readFileSync(join(ROOT, "src/server/posts/links.js"), "utf8");
const imp = readFileSync(join(ROOT, "src/server/market/import-link.js"), "utf8");
const cut = (s, from, to) => s.slice(s.indexOf(from), s.indexOf(to));
const L = new Function(cut(links, "const unescapeHtml", "/* Title, site, description and image") + cut(imp, "const IMPORT_MAX_IMAGES", "const importSeen")
  + cut(imp, "function impImageType", "app.get(\"/api/market/import-image\"") + "\nreturn { impText, impPrice, impImages, impShopify, impLdProduct, impFromLd, impFromMeta, impPage, impImageType };")();

console.log("\nREADING A PAGE");
const shop = L.impShopify({ product: { title: "  Camo  Shiesty ", body_html: "<p>Heavy knit.</p><ul><li>One size</li><li>Made in NYC &amp; LA</li></ul><script>alert(1)</script>", vendor: "TNL LABS",
  images: [{ src: "https://cdn.shop.test/a.jpg" }, { src: "//cdn.shop.test/b.jpg" }, { src: "http://cdn.shop.test/plain.jpg" }, { src: "https://cdn.shop.test/a.jpg" }],
  variants: [{ price: "45.00" }, { price: "50.00" }] } }, "https://shop.test/products/camo");
t("a Shopify product gives its title, brand and first price", shop.title === "Camo Shiesty" && shop.brand === "TNL LABS" && shop.price === "45.00");
t("its description is plain words, one line a block, no script", shop.description === "Heavy knit.\nOne size\nMade in NYC & LA" && !/alert|<|>/.test(shop.description));
t("pictures are https only, once each (a // link becomes https)", JSON.stringify(shop.images) === JSON.stringify(["https://cdn.shop.test/a.jpg", "https://cdn.shop.test/b.jpg"]));
t("not a product → nothing", L.impShopify({ errors: "Not Found" }, "https://x.test") === null && L.impShopify(null, "https://x.test") === null);

const ld = (o) => `<html><head><title>Shop</title><script type="application/ld+json">${JSON.stringify(o)}</script></head><body></body></html>`;
const p1 = L.impPage(ld({ "@context": "https://schema.org", "@type": "Product", name: "Sashiko Hoodie", description: "Hand stitched.", brand: { "@type": "Brand", name: "ByMF" },
  image: ["https://img.test/1.jpg", "/2.jpg"], offers: { "@type": "Offer", price: "60", priceCurrency: "usd" } }), "https://store.test/p/hoodie");
t("JSON-LD Product: name, words, brand, price, currency", p1.title === "Sashiko Hoodie" && p1.description === "Hand stitched." && p1.brand === "ByMF" && p1.price === "60.00" && p1.currency === "USD");
t("a relative picture is made absolute against the page", p1.images[1] === "https://store.test/2.jpg");
const p2 = L.impPage(ld({ "@graph": [{ "@type": "WebSite", name: "Store" }, { "@type": ["Thing", "Product"], name: "Ring", image: { url: "https://img.test/ring.png" },
  offers: [{ "@type": "AggregateOffer", lowPrice: 1299.5, priceCurrency: "EUR" }] }] }), "https://store.test/ring");
t("a Product inside @graph, an offer list, a low price, a picture object", p2.title === "Ring" && p2.price === "1299.50" && p2.currency === "EUR" && p2.images[0] === "https://img.test/ring.png");
const p3 = L.impPage(`<head><meta property="og:title" content="Print &amp; frame"><meta property="og:description" content="A2 print"><meta property="product:price:amount" content="1,250.00">
  <meta property="product:price:currency" content="USD"><meta property="og:image" content="https://img.test/print.webp"></head>`, "https://art.test/print");
t("no product data: the preview tags are enough", p3.title === "Print & frame" && p3.description === "A2 print" && p3.price === "1250.00" && p3.images.length === 1);
const p4 = L.impPage(ld({ "@type": "Product", name: "Tee" }).replace("<title>Shop</title>", `<meta property="og:image" content="https://img.test/tee.jpg"><meta property="product:price:amount" content="25">`), "https://s.test/tee");
t("the preview tags fill what the product data left empty", p4.title === "Tee" && p4.price === "25.00" && p4.images[0] === "https://img.test/tee.jpg");
t("a page with nothing to read → nothing", L.impPage("<html><body>hello</body></html>", "https://x.test") === null);
t("broken JSON-LD is skipped, not thrown", L.impPage(`<script type="application/ld+json">{ not json</script><title>Fallback</title>`, "https://x.test").title === "Fallback");

console.log("\nA PAGE CAN'T MISBEHAVE");
t("every field is cut to size", L.impShopify({ product: { title: "x".repeat(5000), body_html: "y".repeat(90000), vendor: "z".repeat(900), images: [] } }, "https://x.test").title.length === 120
  && L.impText("y".repeat(90000)).length === 2000);
t("at most six pictures", L.impImages(Array.from({ length: 30 }, (_, i) => `https://i.test/${i}.jpg`), "https://x.test").length === 6);
t("no javascript:, data: or file: pictures", L.impImages(["javascript:alert(1)", "data:image/png;base64,AAAA", "file:///etc/passwd", "ftp://x/y.jpg"], "https://x.test").length === 0);
t("prices: under $1, text and silly numbers are left out", L.impPrice("0.50") === "" && L.impPrice("free") === "" && L.impPrice(1e9) === "" && L.impPrice(NaN) === "" && L.impPrice("$45") === "45.00");
const big = "<meta ".repeat(200000) + "<".repeat(200000); const t0 = Date.now(); L.impPage(big, "https://x.test"); L.impText("<".repeat(60000) + "<p".repeat(30000));
t("a page built to be slow is read in the time its length takes (" + (Date.now() - t0) + "ms)", Date.now() - t0 < 1500);
const deep = {}; let d = deep; for (let i = 0; i < 2000; i++) d = d.mainEntity = {}; d["@type"] = "Product"; d.name = "Hidden";
t("JSON-LD nested without end is given up on", L.impLdProduct(ld(deep)) === null);
t("a file is what its first bytes say", L.impImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0])) === "image/jpeg" && L.impImageType(Buffer.from("89504e470d0a1a0a00", "hex")) === "image/png"
  && L.impImageType(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 ")])) === "image/webp" && L.impImageType(Buffer.from("<svg onload=alert(1)>")) === "" && L.impImageType(Buffer.from("<html>")) === "");

console.log("\nTHE ROUTES");
const { db } = await import(join(ROOT, "src/db.js"));
const now = Date.now();
const uid = Number(db.prepare(`INSERT INTO users (username, display_name, email, password_hash, created_at, email_verified) VALUES ('seller','Seller','s@x.test','h',?,1)`).run(now).lastInsertRowid);
db.prepare(`INSERT INTO sessions (token, user_id, created_at) VALUES ('tok-seller', ?, ?)`).run(uid, now);
const PORT = 8893, B = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ["--experimental-sqlite", "--no-warnings", "src/server.runtime.js"], {
  cwd: ROOT, env: { ...process.env, TNL_DATA: DATA, PORT: String(PORT), STRIPE_SECRET_KEY: "", TNL_NO_VIDEO_FIX: "1", TNL_NO_WATCH: "1" }, stdio: "ignore" });
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(B + "/api/health")).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  const H = { "Content-Type": "application/json", Authorization: "Bearer tok-seller" };
  const post = (url, h = H) => fetch(B + "/api/market/import-link", { method: "POST", headers: h, body: JSON.stringify({ url }) });
  t("signed out: no", (await post("https://example.com/products/x", { "Content-Type": "application/json" })).status === 401);
  let r = await post("not a link"); let j = await r.json();
  t("not a link → 400, in plain words", r.status === 400 && /link/.test(j.error));
  for (const u of [`http://localhost:${PORT}/api/health`, "http://127.0.0.1/products/x", "http://169.254.169.254/latest/meta-data/", "http://[::1]/", "https://user:pw@example.com/", "file:///etc/passwd", "http://10.0.0.5:8080/products/x"]) {
    r = await post(u); j = await r.json();
    t("the server's own network can't be read: " + u.slice(0, 44), r.status === 422 && !j.title && !/ok|health|ami-/.test(JSON.stringify(j)));
  }
  r = await fetch(B + "/api/market/import-image?u=" + encodeURIComponent("https://example.com/a.jpg"), { headers: H });
  t("a picture nobody's import found is refused", r.status === 403);
  r = await fetch(B + "/api/market/import-image?u=" + encodeURIComponent("https://example.com/a.jpg"));
  t("pictures need a signed-in seller", r.status === 401);
} finally { srv.kill(); }

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
