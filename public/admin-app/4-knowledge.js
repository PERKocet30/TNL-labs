/* LABS admin — Knowledge v1.6, 2026-12-23 (notes between the AIs on top: 4-knowledge-notes.js; the export downloads). v1.5, 2026-12-22 (files on an entry: 4-knowledge-files.js). v1.3, 2026-11-14 (Gemini wrote this). v1.2, 2026-11-04 (Echo wrote this). v1.1, 2026-11-04 (more kinds; who wrote it: Claude, Grok, an app). v1.0, 2026-11-04. What LABS knows about itself
   (server/knowledge): the creed, how LABS talks, settled decisions, the
   glossary, notes, the blueprint sheets. LABS owns the memory; Claude
   only updates it. Everything here can be read, edited and put back the
   way it was: each entry keeps its earlier versions with who and when.
   Export gives any model the same text. */
let KNOWKIND = "", KNOWQ = "", KNOWEDIT = null, KNOWHIST = null, KNOWARCH = false;
LOADERS.knowledge = async () => {
  D.knowledge = await req(`/api/admin/knowledge?kind=${encodeURIComponent(KNOWKIND)}&q=${encodeURIComponent(KNOWQ)}${KNOWARCH ? "&archived=1" : ""}`);
  await noteLoad();
  D.knowhist = KNOWHIST ? await req(`/api/admin/knowledge/${KNOWHIST}/history`).catch(() => null) : null;
};
const knowWhen = (t) => (t ? new Date(t).toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "");
VIEWS.knowledge = () => {
  const d = D.knowledge;
  const head = pageHead("Knowledge", "What LABS knows about itself — the creed, how it talks, what's decided, the words. Kept here, not in a chat. Any model reads the export.",
    `<div class="row wrapx" style="gap:6px"><button class="btn sm" id="knownew">Add</button><button class="ib" id="knowmore" aria-haspopup="menu" aria-label="More for Knowledge">${SI.dots}</button></div>`);
  if (!d) return `${head}${askel()}`;
  const K = d.kinds;
  const chips = `<div class="row wrapx" style="gap:6px;margin:0 0 10px"><button class="btn ghost sm ${!KNOWKIND ? "on" : ""}" data-knowkind="">All</button>${Object.entries(K).map(([k, n]) => `<button class="btn ghost sm ${KNOWKIND === k ? "on" : ""}" data-knowkind="${k}">${n}</button>`).join("")}
    <input class="in" id="knowq" placeholder="Search" value="${esc(KNOWQ)}" ><button class="btn ghost sm ${KNOWARCH ? "on" : ""}" id="knowarch" title="Entries put away">Archive</button></div>`;
  const form = (f) => `<div class="panel" style="margin:8px 0 12px"><h3 style="margin:0 0 8px">${f.id ? "Edit" : "Add to what LABS knows"}</h3>
    <div class="row wrapx" style="gap:8px"><select class="sel" id="kf-kind">${Object.entries(K).map(([k, n]) => `<option value="${k}" ${f.kind === k ? "selected" : ""}>${n}</option>`).join("")}</select>
      <input class="in" id="kf-title" maxlength="160" value="${esc(f.title || "")}" placeholder="Title" style="flex:1;min-width:200px"></div>
    <label class="l" for="kf-body">The words</label><textarea class="in" id="kf-body" maxlength="20000" style="min-height:140px" placeholder="Plain words. This is what a model reads.">${esc(f.body || "")}</textarea>
    <label class="l" for="kf-tags">Tags (optional)</label><input class="in" id="kf-tags" maxlength="200" value="${esc(f.tags || "")}" placeholder="e.g. rep levels">
    ${f.id ? kfEdit(f) : ""}
    <div class="row wrapx" style="gap:8px;margin-top:12px"><button class="btn sm" id="kf-go">${f.id ? "Save" : "Add"}</button><button class="btn ghost sm" id="kf-x">Cancel</button>
      ${f.id ? `<button class="btn ghost sm" id="kf-hist">History</button><button class="btn ghost sm" id="kf-arch" style="margin-left:auto">${f.archived ? "Bring back" : "Put away"}</button>` : ""}</div></div>`;
  const hist = (e) => { const h = D.knowhist; if (!h) return askel("rows");
    return `<div class="panel" style="margin:0 0 12px"><div class="row sp"><h3 style="margin:0">Earlier versions of “${esc(e.title)}”</h3><button class="btn ghost sm" id="kh-x">Close</button></div>
      ${h.history.length ? h.history.map((v) => `<div class="set" style="align-items:flex-start"><div class="t" style="flex:1"><b>${esc(v.title)} <span class="tag">${esc(K[v.kind] || v.kind)}</span></b><span style="white-space:pre-wrap">${esc(v.body)}</span><span class="mono">${v.by ? "by @" + esc(v.by) + " · " : ""}${knowWhen(v.at)}</span></div><button class="btn ghost sm" data-knowrestore="${v.version}" data-entry="${e.id}">Restore</button></div>`).join("")
      : `<div class="empty">This is the only version so far.</div>`}</div>`; };
  const groups = Object.entries(K).map(([k, n]) => [k, n, d.entries.filter((e) => e.kind === k)]).filter(([, , es]) => es.length);
  const list = groups.length ? groups.map(([k, n, es]) => `<h2 class="sec">${n} <span class="mono">${es.length}</span></h2><div class="list">${es.map((e) => KNOWEDIT && KNOWEDIT.id === e.id ? form(KNOWEDIT) + (KNOWHIST === e.id ? hist(e) : "")
    : `<div class="li" style="align-items:flex-start"><div class="b"><b>${esc(e.title)}${e.source === "claude" ? `<span class="tag on">Claude wrote this</span>` : e.source === "grok" ? `<span class="tag on">Grok wrote this</span>` : e.source === "gemini" ? `<span class="tag on">Gemini wrote this</span>` : e.source === "muse" ? `<span class="tag on">Muse wrote this</span>` : e.source === "connector" ? `<span class="tag on">an app wrote this</span>` : e.source === "echo" ? `<span class="tag on">Echo wrote this</span>` : ""}${e.archived ? `<span class="tag warn">put away</span>` : ""}</b>
      <span style="white-space:pre-wrap;overflow-wrap:anywhere;color:var(--tx)">${esc(e.body)}</span>${kfChips(e.files)}
      <span class="mono">${e.tags ? esc(e.tags) + " · " : ""}${e.updatedBy ? "by @" + esc(e.updatedBy).replace("@LABS", "LABS") + " · " : ""}${knowWhen(e.updatedAt)}</span></div>
      <div class="kn-act"><button class="ib" id="knm${e.id}" data-knm="${e.id}" data-kfadd="${e.id}" aria-haspopup="menu" aria-label="More for ${esc(e.title)}">${SI.dots}</button></div></div>`).join("")}</div>`).join("")
    : `<div class="empty">${KNOWQ ? "Nothing matches." : KNOWARCH ? "Nothing put away." : "Nothing here yet — tap Add."}</div>`;
  return `${head}${notesView()}${chips}${KNOWEDIT && !KNOWEDIT.id ? form(KNOWEDIT) : ""}${list}
    <p class="dim" style="margin-top:16px;font-size:12.5px">Claude, Grok, Gemini and Muse can add and edit here, open the files, add their own and replace those with newer ones (Systems → Connected apps). Each one says who did it, keeps the version before, and is in the admin log. They can't take a file off, put anything away or delete. Not the raw data — members, posts and orders already live in LABS. This is the layer on top: what it means, what's decided, how LABS talks. Messages are never part of it.</p>`;
};
WIRES.knowledge = () => {
  const d = D.knowledge; if (!d) return;
  kfWire(document); notesWire();
  /* what you do now and then sits behind ⋯, as in Claude (2026-12-23): the export here, Edit and Attach on each entry */
  const km = $("#knowmore"); if (km) km.onclick = () => shMenu(km, [{ icon: I.down, label: "Export as text", sub: "To paste into any model", run: () => knowExport(km, "text") }, { icon: I.down, label: "Export as JSON", sub: "For a program", run: () => knowExport(km, "json") }]);
  const kEdit = (id) => { KNOWEDIT = { ...d.entries.find((e) => e.id === id) }; KNOWHIST = null; paint(); };
  $$("[data-knm]").forEach((b) => { const id = +b.dataset.knm, e = d.entries.find((x) => x.id === id); b.onclick = () => shMenu(b, [{ icon: SI.pen, label: "Edit", run: () => kEdit(id) }, ...(e.archived ? [] : [{ icon: SI.plus, label: "Attach a file", run: () => kfAttach(b, { here: e.files || [] }) }])]); });
  const kfAgain = async (words) => { await LOADERS.knowledge(); const e = D.knowledge.entries.find((x) => x.id === KNOWEDIT.id); KNOWEDIT = { ...KNOWEDIT, ...words, files: e.files, filesOff: e.filesOff }; paint(); };   // what's typed in the form stays
  $$("[data-kfnew]").forEach((b) => b.onclick = () => kfAttach(b, { old: +b.dataset.kfnew, then: () => kfAgain(read()) }));
  const kfMove = async (id, on) => { const words = read(); if (await act(() => req(`/api/admin/knowledge/files/${id}${on ? "/back" : ""}`, { method: on ? "POST" : "DELETE" }), on ? "Put back" : "Taken off")) await kfAgain(words); };
  $$("[data-kfdel]").forEach((b) => b.onclick = async () => { const words = read(); if (await confirmIt(`Delete “${b.dataset.name}”?`, "It's gone for good and can't be put back.", { ok: "Delete", danger: true }) && await act(() => req(`/api/admin/knowledge/files/${b.dataset.kfdel}/now`, { method: "DELETE" }), "Deleted")) await kfAgain(words); });
  $$("[data-kfoff]").forEach((b) => b.onclick = () => kfMove(b.dataset.kfoff, false));
  $$("[data-kfback]").forEach((b) => b.onclick = () => kfMove(b.dataset.kfback, true));
  $$("[data-knowkind]").forEach((b) => b.onclick = () => { KNOWKIND = b.dataset.knowkind; KNOWEDIT = null; load(); });
  const q = $("#knowq"); if (q) { q.onchange = () => { KNOWQ = q.value.trim(); load(); }; q.onkeydown = (e) => { if (e.key === "Enter") { KNOWQ = q.value.trim(); load(); } }; }
  const ar = $("#knowarch"); if (ar) ar.onclick = () => { KNOWARCH = !KNOWARCH; KNOWEDIT = null; load(); };
  const nw = $("#knownew"); if (nw) nw.onclick = () => { KNOWEDIT = { kind: KNOWKIND || "note", title: "", body: "", tags: "" }; KNOWHIST = null; paint(); $("#kf-title")?.focus(); };
  const read = () => ({ kind: $("#kf-kind").value, title: $("#kf-title").value.trim(), body: $("#kf-body").value.trim(), tags: $("#kf-tags").value.trim() });
  const go = $("#kf-go"); if (go) go.onclick = async () => {
    const f = read(); if (!f.title || !f.body) return toast("A title and the words, please");
    const id = KNOWEDIT && KNOWEDIT.id;
    const r = await act(() => req(id ? "/api/admin/knowledge/" + id : "/api/admin/knowledge", { method: id ? "PATCH" : "POST", body: f }), id ? "Saved — the version before is kept" : "Added");
    if (r) { KNOWEDIT = null; KNOWHIST = null; load(); }
  };
  const x = $("#kf-x"); if (x) x.onclick = () => { KNOWEDIT = null; KNOWHIST = null; paint(); };
  const hb = $("#kf-hist"); if (hb) hb.onclick = () => { KNOWHIST = KNOWEDIT.id; load(); };
  const hx = $("#kh-x"); if (hx) hx.onclick = () => { KNOWHIST = null; paint(); };
  const arc = $("#kf-arch"); if (arc) arc.onclick = async () => {
    const f = KNOWEDIT;
    if (!f.archived && !(await confirmIt("Put this away?", "It leaves the export and what models read. You can bring it back from Archive.", { ok: "Put away" }))) return;
    await act(() => req("/api/admin/knowledge/" + f.id, { method: "PATCH", body: { archived: !f.archived } }), f.archived ? "Brought back" : "Put away"); KNOWEDIT = null; load();
  };
  $$("[data-knowrestore]").forEach((b) => b.onclick = async () => {
    await act(() => req(`/api/admin/knowledge/${b.dataset.entry}/restore/${b.dataset.knowrestore}`, { method: "POST" }), "Restored — today's version is kept too"); KNOWEDIT = null; KNOWHIST = null; load();
  });
};
