/* ================================================================
   KNOWLEDGE · replace v1.0 — 2026-12-23 ("there should be a file replace
   tool so old files don't pile up"). A new version takes an old file's
   place on its entry: the old one leaves the list at once, waits 30 days in
   case it's wanted back, then its bytes and everything made from them are
   cleared. Only a REPLACED file is cleared by itself; one simply taken off stays
   until the owner deletes it ("delete button is good too").
     POST /api/admin/knowledge/files/:fid/replace?name=   raw bytes → { file }
     DELETE /api/admin/knowledge/files/:fid/now           gone for good: the owner only, and only once it's off
     knowledge_file_replace                               the linked AIs (shared.js)
   An AI replaces what an AI added, never a file the owner attached: a second
   version of his is his to make, and nothing of his is ever cleared by one.
   Putting an old version back takes the newer one off, and starts its 30 days.
   The row stays when the bytes go, so an old number still leads to the file
   that took its place (knowFileNewest).
   test/knowledge-replace.test.mjs
================================================================ */
const knowHas = (table, col) => db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col);
if (!knowHas("knowledge_files", "replaced_by")) db.exec(`ALTER TABLE knowledge_files ADD COLUMN replaced_by INTEGER`);
if (!knowHas("knowledge_files", "replaced_at")) db.exec(`ALTER TABLE knowledge_files ADD COLUMN replaced_at INTEGER`);
if (!knowHas("knowledge_files", "cleared")) db.exec(`ALTER TABLE knowledge_files ADD COLUMN cleared INTEGER NOT NULL DEFAULT 0`);
const KNOW_OLD_MS = 30 * 86400000;
/* The version in use today, from any older one's number. */
function knowFileNewest(f) {
  for (let i = 0; f && f.replaced_by && i < 200; i++) f = knowFileGet(f.replaced_by);
  return f;
}
const knowFileGone = (id) => { const f = knowFileGet(id), n = f && f.replaced_by ? knowFileNewest(f) : null; return n && !n.removed && !n.entry_archived ? `File ${f.id} was replaced. The one in use is file ${n.id}: ${n.name}.` : "No file with that number."; };
/* May this one be replaced, by whom? → { f } or { error } */
function knowReplaceable(id, app) {
  const f = knowFileGet(id);
  if (!f || f.removed || f.entry_archived) return { error: knowFileGone(id) };
  if (app && !f.by_app) return { error: "Jorge attached that one himself, so only he replaces it. Add yours under its own name, or tell him." };
  return { f };
}
const knowFileSwap = (oldId, newId) => db.prepare(`UPDATE knowledge_files SET removed = 1, replaced_by = ?, replaced_at = ? WHERE id = ?`).run(newId, Date.now(), oldId);
/* Put an old version back: the one that took its place steps aside, and waits its own 30 days. */
function knowFileBack(f) {
  const now = knowFileNewest(f);
  db.prepare(`UPDATE knowledge_files SET removed = 0, replaced_by = NULL, replaced_at = NULL WHERE id = ?`).run(f.id);
  if (now && now.id !== f.id && !now.removed) knowFileSwap(now.id, f.id);
}
const knowSameName = (entryId, name) => db.prepare(`SELECT id, name, by_app FROM knowledge_files WHERE entry_id = ? AND removed = 0`).all(entryId).find((f) => f.name.toLowerCase() === String(name).trim().toLowerCase());

app.post("/api/admin/knowledge/files/:fid/replace", auth, admin, rateLimit({ max: 60, windowMs: 300000, key: "user" }), (req, res) => {
  if (req.mcp) return res.status(403).json({ error: "Not through a connector" });
  const { f, error } = knowReplaceable(req.params.fid, ""); if (error) return knowFileNo(req, res, 404, error);
  knowFileReceive(req, res, { entryId: f.entry_id, name: req.query.name || f.name, userId: req.user.id, app: "", replaces: f.id });
});

/* The bytes, and every picture or text made from them. */
function knowFileClear(f) {
  rmSync(join(KNOW_FILE_DIR, f.file), { force: true });
  for (const v of readdirSync(KNOW_VIEW_DIR)) if (v.startsWith(`view-${f.id}-`)) rmSync(join(KNOW_VIEW_DIR, v), { force: true });
  db.prepare(`UPDATE knowledge_files SET cleared = 1, bytes = 0 WHERE id = ?`).run(f.id);
}
app.delete("/api/admin/knowledge/files/:fid/now", auth, admin, (req, res) => {
  if (req.mcp) return res.status(403).json({ error: "Not through a connector" });
  const f = knowFileGet(req.params.fid); if (!f || f.cleared) return res.status(404).json({ error: "File not found." });
  if (!f.removed) return res.status(400).json({ error: "Take it off first" });
  knowFileClear(f);
  db.prepare(`INSERT INTO admin_log (admin_id, action, target, detail, created_at) VALUES (?,?,?,?,?)`).run(req.user.id, "knowledge file delete", String(f.entry_id), JSON.stringify({ file: f.id, name: f.name }), Date.now());
  res.json({ ok: true });
});
/* The clearing: replaced, off, and past its 30 days. */
function knowOldClear() {
  const old = db.prepare(`SELECT id, file FROM knowledge_files WHERE removed = 1 AND cleared = 0 AND replaced_by IS NOT NULL AND replaced_at < ? LIMIT 200`).all(Date.now() - KNOW_OLD_MS);
  if (!old.length) return 0;
  for (const f of old) knowFileClear(f);
  console.log(`[knowledge] cleared ${old.length} replaced file${old.length === 1 ? "" : "s"}`);
  return old.length;
}
const knowOldTick = () => { try { knowOldClear(); } catch (e) { console.error("[knowledge] couldn't clear old files", e.message); } };
if (!process.env.TNL_NO_WATCH || process.env.KNOW_CLEAR_TEST) { setTimeout(knowOldTick, process.env.KNOW_CLEAR_TEST ? 10 : 120000).unref?.(); setInterval(knowOldTick, 6 * 3600000).unref?.(); }
