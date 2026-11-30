/* ================================================================
   BROWSER SAFETY HEADERS v1.1 — 2026-11-29 (the roadmap's security
   week). Added:
   · No framing: another site can't load LABS inside its own page and
     trick a tap (X-Frame-Options + frame-ancestors, this site only).
   · Other sites can't call the API from a browser: corsFor() answers
     only LABS's own addresses (and localhost for tests). The connector's
     doors (/mcp, /oauth, /.well-known) stay open — they take a key, not
     a sign-in — and /uploads keeps its own open header for previews.
     A phone app (Capacitor) will need its origin added to LABS_ORIGINS.
   · The server no longer says what it runs on (X-Powered-By off, in
     server/core/boot).
   test/headers.test.mjs.
   v1.0 — 2026-10-30 ("optimize Cloudflare" —
   Cloudflare passes these straight on to the browser).
   · HSTS: only over https (Cloudflare says so in X-Forwarded-Proto), a
     year, this host only — no subdomains, so nothing else under
     tnllabs.com is forced to https.
   · nosniff: a file is what its type says, never guessed.
   · strict-origin-when-cross-origin: a site someone leaves LABS for sees
     "tnllabs.com", never the page they were on (a profile, a post).
================================================================ */
function browserHeaders(req, res, next) {   // used first thing, in server/core/boot
  if (req.secure || req.get("x-forwarded-proto") === "https") res.set("Strict-Transport-Security", "max-age=31536000");
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.set("X-Frame-Options", "SAMEORIGIN");
  res.set("Content-Security-Policy", "frame-ancestors 'self'");
  next();
}

const LABS_ORIGINS = new Set(["tnllabs.com", "labs.tnllabs.com", "www.tnllabs.com"]);
const CORS_OPEN = /^\/(mcp|oauth|\.well-known)(\/|$)/;
function labsOrigin(origin) {
  let u; try { u = new URL(String(origin || "")); } catch { return false; }
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h === "127.0.0.1") return true;
  return u.protocol === "https:" && (LABS_ORIGINS.has(h) || (!!CANON && h === CANON));
}
function corsFor(req, cb) {   // handed to cors() in server/core/boot
  if (CORS_OPEN.test(req.path)) return cb(null, { origin: true });
  cb(null, { origin: labsOrigin(req.get("origin")) });
}
