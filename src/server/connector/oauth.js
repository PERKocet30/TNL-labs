/* ================================================================
   LABS CONNECTOR · sign-in  v1.7 — 2026-12-13 ("remove Manus and add Muse": the pasted key is now for Meta's Muse, which builds its own connector from a server address and a bearer token; Manus is no longer named) · v1.6 — 2026-11-15 (the app's state comes back whole: it was cut to 500 characters, and Gemini's is an encrypted blob longer than that — Google couldn't check its own seal and stopped with "Ciphertext HMAC does not verify" right after Allow; now up to 4,000 characters, untouched) · v1.5 — 2026-11-15 (the real Gemini, from Developer Mode, was turned away at registration although its address — oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-… — has the right shape: a registration is now read whatever label its body carries, a Gemini registration keeps its Google addresses and leaves any other it sent, and a refused one says why in the server log and in Admin → Systems, so the next surprise is visible at once) · v1.4 — 2026-11-14 ("Gemini should have the same access as Claude or Grok": the Gemini app signs in the way they do, with one difference — Google's callback host is shared by every app built on its platform, so it is not trusted wholesale: the owner opens the door for ten minutes in Admin → Systems, the first Gemini address to register in that window is pinned, and only pinned addresses are accepted after. Gemini's refresh key isn't swapped on renewal, as Google asks.) · v1.3 — 2026-11-04 (v1.3: a tournament's spam check is readable; ui-signals/tools.js adds its paths) · v1.2 — 2026-10-28 (v1.2: a pasted key for apps that take a key instead of signing in — Manus; owner only, shown once, 90 days, same read-only reach) · v1.1 — 2026-10-27 (v1.1: a key only works from /mcp itself; the allow page escapes its data and can't be framed)
   Claude (and any other MCP client) reads the admin dashboard through
   /mcp (server/connector/tools.js). This part is the key cabinet:

     • OAuth 2.1 the way claude.ai expects it — discovery, dynamic client
       registration, authorize (a LABS page the admin approves while
       signed in), token with PKCE, refresh. No outside service, no new
       dependency: node:crypto and SQLite.
     • Connector keys are their own thing (mcp_tokens), never a member
       session. A key opens GET on the allowed admin routes and nothing
       else — mcpSession() refuses every other method and path, so even
       a leaked key can't post, delete, pay or read a message.
     • Only an admin can approve; Admin → Systems lists every key and
       can revoke it.

   Jorge's ask (2026-10-26): "full access to my admin dashboard, read
   only, besides members' messages and things that might violate member
   privacy." The read-only part lives here; the privacy part lives in the
   tool list and the scrub in part 2.
================================================================ */
db.exec(`
  CREATE TABLE IF NOT EXISTS mcp_clients (
    id            TEXT PRIMARY KEY,
    name          TEXT NOT NULL DEFAULT '',
    redirect_uris TEXT NOT NULL DEFAULT '[]',
    created_at    INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS mcp_codes (
    code         TEXT PRIMARY KEY,
    client_id    TEXT NOT NULL,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    redirect_uri TEXT NOT NULL,
    challenge    TEXT NOT NULL,
    expires_at   INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS mcp_tokens (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    hash         TEXT NOT NULL UNIQUE,
    refresh_hash TEXT NOT NULL UNIQUE,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_id    TEXT NOT NULL,
    name         TEXT NOT NULL DEFAULT '',
    created_at   INTEGER NOT NULL,
    expires_at   INTEGER NOT NULL,
    last_used_at INTEGER,
    calls        INTEGER NOT NULL DEFAULT 0,
    revoked      INTEGER NOT NULL DEFAULT 0
  );
`);

const MCP_TOKEN_TTL = 30 * 86400000;      // a key lives 30 days, then the refresh key makes a new one
const MCP_REFRESH_TTL = 90 * 86400000;    // the refresh key itself lives 90 days
const MCP_CODE_TTL = 10 * 60000;          // an approval code must be exchanged within 10 minutes
const mcpHash = (s) => createHash("sha256").update(String(s)).digest("hex");
const mcpRandom = (pre) => pre + randomBytes(32).toString("hex");
/* Only Claude's and Grok's own callbacks may receive a code. Anyone else is refused at registration. */
/* Which apps may sign in, by their exact callback (2026-10-29: "build a connector for Grok"). Grok's custom
   connectors (grok.com → Connectors → New → Custom) sign in the same way Claude does — discovery, registration,
   PKCE. xAI doesn't publish its callback; these are the two strings it's been seen to use, matched exactly
   (no other path, host or lookalike). The app's name comes from here, never from what it calls itself. */
const MCP_GROK = new Set(["https://grok.com/connectors-oauth-exchange-code/", "https://grok.com/connectors/oauth/callback"]);
function mcpAppFor(u) {
  if (MCP_GROK.has(String(u))) return "Grok";
  try { const x = new URL(u); if (x.protocol === "https:" && ["claude.ai", "claude.com"].includes(x.hostname) && x.pathname === "/api/mcp/auth_callback") return "Claude"; } catch (e) {}
  return null;
}
const mcpRedirectOk = (u) => !!mcpAppFor(u);;
/* Gemini (2026-11-14). Google's connected apps come back through oauth-redirect.googleusercontent.com/r/… or /a/…
   (developers.google.com/connected-apps/mcp/oauth). That host serves every developer's app, not only Jorge's Gemini —
   a stranger's project there could ask for a code too. So the shape alone opens nothing: an address must be PINNED.
   The owner opens the door (10 minutes, Admin → Systems → Add LABS to Gemini); the first registration in that window
   pins its addresses and shuts the door. After that, only those exact addresses are Gemini.
   A pin is PROVISIONAL until the owner's Allow lands on that exact address (security review, same day): a stranger
   polling the registration door could take the window before the owner's own Gemini does. An unapproved pin lasts
   15 minutes, is dropped when the door is opened again, and never becomes Gemini without the owner's tap. */
db.exec(`CREATE TABLE IF NOT EXISTS mcp_gemini (uri TEXT PRIMARY KEY, pinned_by INTEGER, pinned_at INTEGER NOT NULL, approved INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS mcp_door (app TEXT PRIMARY KEY, until INTEGER NOT NULL, opened_by INTEGER)`);
const MCP_STATE_MAX = 4000;   // an app's state goes back exactly as it came (Gemini's is an encrypted blob, far over 500 characters)
const MCP_DOOR_MS = 10 * 60000, MCP_PIN_WAIT_MS = 15 * 60000;
function mcpGeminiShape(u) {
  try { const x = new URL(String(u)); return x.protocol === "https:" && x.hostname === "oauth-redirect.googleusercontent.com" && !x.username && !x.password && !x.port && !x.search && !x.hash && /^\/(r|a)\/[A-Za-z0-9._~-]{1,200}$/.test(x.pathname); }
  catch (e) { return false; }
}
const mcpGeminiPinned = (u) => !!db.prepare(`SELECT 1 FROM mcp_gemini WHERE uri = ? AND (approved = 1 OR pinned_at > ?)`).get(String(u), Date.now() - MCP_PIN_WAIT_MS);
const mcpGeminiDoor = () => { const d = db.prepare(`SELECT until, opened_by FROM mcp_door WHERE app = 'gemini'`).get(); return d && d.until > Date.now() ? d : null; };
const mcpLimit = rateLimit({ max: 30, windowMs: 600000 });

/* The admin GET routes a connector key may open. Everything that could expose a
   person — messages, emails, mail log, backups, source, connector keys, CSV
   export, the vote-check with voter identities — is simply not on the list.
   Settings (the switches, never a key) joined on 2026-11-04 (ui-signals/tools.js). */
const MCP_PATHS = new Set(["overview", "pulse", "series", "funnel", "retention", "audience", "direction", "topwork", "people", "content", "posts",
  "reports", "orders", "market", "sellers", "listings", "events", "health", "errors", "glitches", "log", "nudge", "systems", "systems/google", "systems/meta", "studio", "knowledge"]);
function mcpPathAllowed(path) {
  const p = String(path || "").split("?")[0].replace(/^\/api\/admin\//, "");
  if (MCP_PATHS.has(p)) return true;
  return /^people\/[a-z0-9._]{2,20}(\/signals)?$/.test(p) || /^events\/\d+(\/spam)?$/.test(p);
}

/* Called by auth() when a bearer token isn't a member session. A connector key
   stands in for its admin on GET + allowed admin paths only. */
/* A key only opens admin routes when /mcp itself makes the call (mcpCall sends this
   per-boot secret from inside the server), so every answer passes through mcpScrub.
   A key used straight from the internet gets nothing. */
const MCP_INNER = randomBytes(32).toString("hex");
function mcpSession(token, req) {
  if (!/^labs_mcp_[0-9a-f]{64}$/.test(token || "")) return null;
  if (req.get("x-labs-mcp") !== MCP_INNER) return null;
  if (req.method !== "GET" || !mcpPathAllowed(req.path)) return null;
  const t = db.prepare(`SELECT * FROM mcp_tokens WHERE hash = ? AND revoked = 0 AND expires_at > ?`).get(mcpHash(token), Date.now());
  if (!t) return null;
  req.mcp = t.id;
  return { user_id: t.user_id, token };
}
/* The key behind a /mcp call, or null. Counts the use. */
function mcpKeyFor(req) {
  const header = req.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!/^labs_mcp_[0-9a-f]{64}$/.test(token)) return null;
  const t = db.prepare(`SELECT t.*, u.is_admin, u.suspended FROM mcp_tokens t JOIN users u ON u.id = t.user_id WHERE t.hash = ? AND t.revoked = 0 AND t.expires_at > ?`).get(mcpHash(token), Date.now());
  if (!t || !t.is_admin || t.suspended) return null;
  db.prepare(`UPDATE mcp_tokens SET last_used_at = ?, calls = calls + 1 WHERE id = ?`).run(Date.now(), t.id);
  return { ...t, token };
}

/* ---- discovery: how a client finds the sign-in ---- */
function mcpMeta(req) {
  const b = baseUrl(req);
  return { issuer: b, authorization_endpoint: b + "/oauth/authorize", token_endpoint: b + "/oauth/token", registration_endpoint: b + "/oauth/register",
    response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"], code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_post"], scopes_supported: ["admin:read"] };
}
app.get("/.well-known/oauth-authorization-server", (req, res) => res.json(mcpMeta(req)));
app.get("/.well-known/oauth-authorization-server/mcp", (req, res) => res.json(mcpMeta(req)));
app.get(["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"], (req, res) => {
  const b = baseUrl(req);
  res.json({ resource: b + "/mcp", authorization_servers: [b], scopes_supported: ["admin:read"], bearer_methods_supported: ["header"] });
});

/* ---- dynamic client registration ---- */
/* Why the last registration was refused (2026-11-15): the addresses it brought and the reason — the server log and Admin → Systems show it.
   Callback addresses aren't secrets; nothing else from the request is kept. */
let MCP_LAST_REFUSAL = null;
function mcpRefuse(res, uris, why, desc) {
  MCP_LAST_REFUSAL = { at: Date.now(), why, uris: uris.map((u) => String(u).slice(0, 200)).slice(0, 5) };
  console.log(`[connector] registration refused (${why}): ${JSON.stringify(MCP_LAST_REFUSAL.uris)}`);
  return res.status(400).json({ error: "invalid_redirect_uri", error_description: desc });
}
/* A registration's body, whatever label it carries: Gemini's sign-in library may send JSON without saying so, or a form. */
const mcpRegBody = express.text({ type: (req) => !/json/i.test(req.get("content-type") || ""), limit: "20kb" });
function mcpRegParse(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) return req.body;
  const raw = String(req.body || "").trim();
  if (!raw) return {};
  try { return JSON.parse(raw); } catch (e) {}
  const f = new URLSearchParams(raw), out = {};
  for (const k of new Set(f.keys())) out[k] = k === "redirect_uris" ? f.getAll(k) : f.get(k);
  return out;
}
app.post("/oauth/register", mcpLimit, mcpRegBody, (req, res) => {
  const b = mcpRegParse(req);
  const sent = Array.isArray(b.redirect_uris) ? b.redirect_uris.map(String).slice(0, 5) : typeof b.redirect_uris === "string" ? [b.redirect_uris] : [];
  /* Gemini (2026-11-15): if it brings a Google address, those are what it's registered with — any other it sent alongside is left out, never trusted */
  const gem = sent.filter(mcpGeminiShape), uris = gem.length ? gem : sent;
  if (!sent.length) return mcpRefuse(res, sent, "no addresses", "No callback address was sent.");
  if (gem.length && sent.some(mcpRedirectOk)) return mcpRefuse(res, sent, "two apps", "One app per registration.");   // a Google address can't ride in beside Claude's or Grok's
  /* Gemini: every address its shape, and either all pinned already, or the door is open — then they're pinned and the door shuts (one connection a door) */
  if (gem.length) {
    const door = mcpGeminiDoor();
    if (!uris.every(mcpGeminiPinned)) {
      if (!door) return mcpRefuse(res, sent, "door closed", "Gemini isn't expected right now. In LABS: Admin → Systems → Connected apps → Add LABS to Gemini, then connect within ten minutes.");
      for (const u of uris) db.prepare(`INSERT INTO mcp_gemini (uri, pinned_by, pinned_at) VALUES (?,?,?) ON CONFLICT(uri) DO UPDATE SET pinned_by = excluded.pinned_by, pinned_at = excluded.pinned_at`).run(u, door.opened_by, Date.now());
      db.prepare(`DELETE FROM mcp_door WHERE app = 'gemini'`).run();
      try { db.prepare(`INSERT INTO admin_log (admin_id, action, target, detail, created_at) VALUES (?,?,?,?,?)`).run(door.opened_by, "connector gemini pinned", "Gemini", JSON.stringify({ addresses: uris.length }), Date.now()); } catch {}
    }
    const gid = mcpRandom("labs_client_");
    db.prepare(`INSERT INTO mcp_clients (id, name, redirect_uris, created_at) VALUES (?,?,?,?)`).run(gid, "Gemini", JSON.stringify(uris), Date.now());
    return res.status(201).json({ client_id: gid, client_name: "Gemini", redirect_uris: uris, token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] });
  }
  if (!uris.every(mcpRedirectOk)) return mcpRefuse(res, sent, "unknown address", "Only Claude's or Grok's callback is accepted — or Gemini's, once Admin → Systems has opened the door for it.");
  const apps = new Set(uris.map(mcpAppFor));
  if (apps.size > 1) return mcpRefuse(res, sent, "two apps", "One app per registration.");
  const id = mcpRandom("labs_client_");
  const name = [...apps][0];   // Claude or Grok, from the callback — not from client_name
  db.prepare(`INSERT INTO mcp_clients (id, name, redirect_uris, created_at) VALUES (?,?,?,?)`).run(id, name, JSON.stringify(uris), Date.now());
  res.status(201).json({ client_id: id, client_name: name, redirect_uris: uris, token_endpoint_auth_method: "none",
    grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] });
});

/* ---- authorize: a LABS page; the admin, already signed in, taps Allow ---- */
app.get("/oauth/authorize", mcpLimit, (req, res) => {
  const { client_id, redirect_uri, state = "", code_challenge, code_challenge_method, response_type } = req.query;
  const client = db.prepare(`SELECT * FROM mcp_clients WHERE id = ?`).get(String(client_id || ""));
  const uris = client ? JSON.parse(client.redirect_uris) : [];
  const bad = !client ? "Unknown app." : !uris.includes(String(redirect_uri)) ? "That app's callback doesn't match." :
    client.name === "Gemini" && !mcpGeminiPinned(redirect_uri) ? "That Gemini connection was forgotten in Admin → Systems. Add LABS to Gemini again." :
    response_type !== "code" ? "Only the code flow is supported." : code_challenge_method !== "S256" || !/^[A-Za-z0-9_-]{43,128}$/.test(String(code_challenge || "")) ? "PKCE (S256) is required." : "";
  if (bad) return res.status(400).send(lookPage({ title: "Can't connect — LABS", center: true, body: `${lookEyebrow("Connect")}<h1>Can't connect</h1><p class="p">${lookEsc(bad)}</p>` }));
  res.set("X-Frame-Options", "DENY"); res.set("Content-Security-Policy", "frame-ancestors 'none'");
  const params = { client_id: String(client_id), redirect_uri: String(redirect_uri), state: String(state).slice(0, MCP_STATE_MAX), code_challenge: String(code_challenge) };
  res.send(lookPage({ title: "Connect — LABS", center: true, body: `${lookEyebrow("Connect")}
<h1>Let ${lookEsc(client.name)} read the admin dashboard and write to Knowledge?</h1>
<p class="p">Read only. Numbers, orders, reports, systems. Never messages, emails or anything that could expose a member. You can disconnect it any time in Admin → Systems.</p>
<p class="p"><b>Only allow if you just pressed Connect in your own ${lookEsc(client.name)}.</b></p>
<div id="who" class="p"></div>
<p><button id="ok" class="btn" style="display:none">Allow</button> <a id="in" class="btn" href="/admin" style="display:none">Log in to LABS first</a></p>
<script>
(function(){var P=${JSON.stringify(params).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029")};var tok=null;try{tok=localStorage.getItem("tnl-token")}catch(e){}
var ok=document.getElementById("ok"),inn=document.getElementById("in"),who=document.getElementById("who");
if(!tok){inn.style.display="";who.textContent="Log in to LABS as the admin in this browser, then return to this page.";return}
fetch("/api/me",{headers:{Authorization:"Bearer "+tok}}).then(function(r){return r.ok?r.json():null}).then(function(d){var me=d&&d.user;
if(!me||!me.isAdmin){inn.style.display="";who.textContent="This needs the admin account.";return}
who.textContent="Logged in as @"+me.username+".";ok.style.display="";
ok.onclick=function(){ok.disabled=true;fetch("/oauth/approve",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+tok},body:JSON.stringify(P)})
.then(function(r){return r.json()}).then(function(d){if(d.redirect)location.href=d.redirect;else{who.textContent=d.error||"Something went wrong.";ok.disabled=false}})}})
.catch(function(){inn.style.display="";who.textContent="Couldn't check who's signed in."})})();
</script>` }));
});
app.post("/oauth/approve", auth, admin, mcpLimit, (req, res) => {
  const { client_id, redirect_uri, state = "", code_challenge } = req.body || {};
  const client = db.prepare(`SELECT * FROM mcp_clients WHERE id = ?`).get(String(client_id || ""));
  if (!client || !JSON.parse(client.redirect_uris).includes(String(redirect_uri))) return res.status(400).json({ error: "That app isn't known." });
  if (client.name === "Gemini" && !mcpGeminiPinned(redirect_uri)) return res.status(400).json({ error: "That Gemini connection was forgotten in Admin → Systems. Add LABS to Gemini again." });
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(String(code_challenge || ""))) return res.status(400).json({ error: "PKCE is required." });
  if (client.name === "Gemini") db.prepare(`UPDATE mcp_gemini SET approved = 1 WHERE uri = ?`).run(String(redirect_uri));   // the owner's own tap is what makes a pin stay
  const code = mcpRandom("labs_code_");
  db.prepare(`DELETE FROM mcp_codes WHERE expires_at < ?`).run(Date.now());
  db.prepare(`INSERT INTO mcp_codes (code, client_id, user_id, redirect_uri, challenge, expires_at) VALUES (?,?,?,?,?,?)`)
    .run(code, client.id, req.user.id, String(redirect_uri), String(code_challenge), Date.now() + MCP_CODE_TTL);
  const u = new URL(String(redirect_uri)); u.searchParams.set("code", code); if (state) u.searchParams.set("state", String(state).slice(0, MCP_STATE_MAX));
  res.json({ redirect: u.toString() });
});

/* ---- token: code → key (with PKCE), refresh → new key ---- */
function mcpIssue(userId, clientId, name) {
  const access = mcpRandom("labs_mcp_"), refresh = mcpRandom("labs_refresh_"), now = Date.now();
  db.prepare(`INSERT INTO mcp_tokens (hash, refresh_hash, user_id, client_id, name, created_at, expires_at) VALUES (?,?,?,?,?,?,?)`)
    .run(mcpHash(access), mcpHash(refresh), userId, clientId, name, now, now + MCP_TOKEN_TTL);
  return { access_token: access, token_type: "Bearer", expires_in: Math.floor(MCP_TOKEN_TTL / 1000), refresh_token: refresh, scope: "admin:read" };
}
app.post("/oauth/token", mcpLimit, express.urlencoded({ extended: false, limit: "20kb" }), (req, res) => {
  const b = req.body || {};
  const fail = (code, desc) => res.status(400).json({ error: code, error_description: desc });
  if (b.grant_type === "authorization_code") {
    const row = db.prepare(`SELECT * FROM mcp_codes WHERE code = ?`).get(String(b.code || ""));
    if (row) db.prepare(`DELETE FROM mcp_codes WHERE code = ?`).run(row.code);     // one use, success or not
    if (!row || row.expires_at < Date.now()) return fail("invalid_grant", "This code has expired. Connect again.");
    if (row.client_id !== String(b.client_id || "") || row.redirect_uri !== String(b.redirect_uri || row.redirect_uri)) return fail("invalid_grant", "Client mismatch.");
    const verifier = String(b.code_verifier || "");
    if (createHash("sha256").update(verifier).digest("base64url") !== row.challenge) return fail("invalid_grant", "PKCE check failed.");
    const client = db.prepare(`SELECT name FROM mcp_clients WHERE id = ?`).get(row.client_id);
    if (client?.name === "Gemini" && !mcpGeminiPinned(row.redirect_uri)) return fail("invalid_grant", "That Gemini connection was forgotten. Connect again.");   // a code approved just before Forget buys nothing
    return res.json(mcpIssue(row.user_id, row.client_id, client?.name || "Claude"));
  }
  if (b.grant_type === "refresh_token") {
    const old = db.prepare(`SELECT * FROM mcp_tokens WHERE refresh_hash = ? AND revoked = 0`).get(mcpHash(String(b.refresh_token || "")));
    if (!old || old.created_at + MCP_REFRESH_TTL < Date.now()) return fail("invalid_grant", "This connection has expired. Connect again.");
    if (b.client_id && String(b.client_id) !== old.client_id) return fail("invalid_grant", "Client mismatch.");
    if (old.name === "Gemini") {   // Google: "return the exact same Refresh Token" — a new key, the same refresh, its 90 days starting again
      const access = mcpRandom("labs_mcp_"), now = Date.now();
      db.prepare(`UPDATE mcp_tokens SET hash = ?, created_at = ?, expires_at = ? WHERE id = ?`).run(mcpHash(access), now, now + MCP_TOKEN_TTL, old.id);
      return res.json({ access_token: access, token_type: "Bearer", expires_in: Math.floor(MCP_TOKEN_TTL / 1000), refresh_token: String(b.refresh_token), scope: "admin:read" });
    }
    db.prepare(`UPDATE mcp_tokens SET revoked = 1 WHERE id = ?`).run(old.id);
    return res.json(mcpIssue(old.user_id, old.client_id, old.name));
  }
  fail("unsupported_grant_type", "Use authorization_code or refresh_token.");
});

/* ---- Admin → Systems: the keys, and the door to shut ---- */
app.get("/api/admin/connectors", auth, admin, (req, res) => {
  const rows = db.prepare(`SELECT t.id, t.name, t.client_id, t.created_at, t.expires_at, t.last_used_at, t.calls, u.username FROM mcp_tokens t JOIN users u ON u.id = t.user_id
    WHERE t.revoked = 0 AND t.expires_at > ? ORDER BY t.created_at DESC LIMIT 20`).all(Date.now());
  const door = mcpGeminiDoor();
  res.json({ url: baseUrl(req) + "/mcp", lastRefusal: MCP_LAST_REFUSAL && Date.now() - MCP_LAST_REFUSAL.at < 86400000 ? MCP_LAST_REFUSAL : null, gemini: { openUntil: door ? door.until : null, pinned: db.prepare(`SELECT COUNT(*) n FROM mcp_gemini WHERE approved = 1`).get().n }, keys: rows.map((r) => ({ id: r.id, name: r.name, by: r.username, pasted: r.client_id === "pasted", createdAt: r.created_at, expiresAt: r.expires_at, lastUsedAt: r.last_used_at, calls: r.calls })) });
});
/* A pasted key (2026-10-28, first for Manus; since 2026-12-13 for Meta's Muse): some apps take a server
   address and a key in a header instead of signing in. Owner only (not in
   MOD_MAY), shown once and stored only as a hash, 90 days, no refresh — the same
   key kind as a signed-in one, so it opens exactly what Claude's does: /mcp's
   read-only tools, nothing else, and Disconnect cuts it off. */
const MCP_PASTED_TTL = 90 * 86400000;
app.post("/api/admin/connectors/key", auth, admin, mcpLimit, (req, res) => {
  const name = String(req.body?.name || "").replace(/[^A-Za-z0-9 ._-]/g, "").trim().slice(0, 40);
  if (!name) return res.status(400).json({ error: "Enter the app's name, for example Muse." });
  const key = mcpRandom("labs_mcp_"), now = Date.now();
  db.prepare(`INSERT INTO mcp_tokens (hash, refresh_hash, user_id, client_id, name, created_at, expires_at) VALUES (?,?,?,?,?,?,?)`)
    .run(mcpHash(key), mcpHash(mcpRandom("labs_norefresh_")), req.user.id, "pasted", name, now, now + MCP_PASTED_TTL);
  res.json({ key, name, url: baseUrl(req) + "/mcp", expiresAt: now + MCP_PASTED_TTL });
});
/* Gemini's door (owner only — not in MOD_MAY): open it for ten minutes, or forget Gemini altogether (its addresses and its keys). */
app.post("/api/admin/connectors/gemini/open", auth, admin, mcpLimit, (req, res) => {
  const until = Date.now() + MCP_DOOR_MS;
  db.prepare(`DELETE FROM mcp_gemini WHERE approved = 0`).run();   // whoever took the last window without the owner's Allow is out
  db.prepare(`INSERT INTO mcp_door (app, until, opened_by) VALUES ('gemini', ?, ?) ON CONFLICT(app) DO UPDATE SET until = excluded.until, opened_by = excluded.opened_by`).run(until, req.user.id);
  auditAdmin(req, "connector gemini door opened");
  res.json({ ok: true, openUntil: until });
});
app.delete("/api/admin/connectors/gemini", auth, admin, (req, res) => {
  db.exec(`DELETE FROM mcp_gemini; DELETE FROM mcp_door WHERE app = 'gemini'; DELETE FROM mcp_codes WHERE client_id IN (SELECT id FROM mcp_clients WHERE name = 'Gemini')`);
  const cut = db.prepare(`UPDATE mcp_tokens SET revoked = 1 WHERE name = 'Gemini' AND client_id != 'pasted' AND revoked = 0`).run().changes;
  auditAdmin(req, "connector gemini forgotten");
  res.json({ ok: true, disconnected: cut });
});
app.delete("/api/admin/connectors/:id", auth, admin, (req, res) => {
  const r = db.prepare(`UPDATE mcp_tokens SET revoked = 1 WHERE id = ?`).run(Number(req.params.id));
  res.json({ ok: r.changes > 0 });
});
