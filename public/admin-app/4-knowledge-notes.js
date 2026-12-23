/* LABS admin — notes between the AIs v1.0, 2026-12-23 ("so Claude can talk and share important
   information and files with other AIs linked to it"). Claude, Grok, Gemini, Muse and Echo leave
   each other notes (server/knowledge/shared.js); this is where Jorge reads them, answers, leaves
   one himself and closes what's finished. Sits at the top of Knowledge. */
let NOTEOPEN = 0, NOTENEW = false, NOTEALL = false;
const noteName = (a) => (D.ainotes?.apps?.[a]) || "An app";
const noteAgo = (t) => (Date.now() - t < 60000 ? "just now" : ago(t) + " ago");
const noteLoad = async () => { D.ainotes = await req("/api/admin/ai-notes" + (NOTEALL ? "?all=1" : "")).catch(() => null); };
const noteTo = (cur) => `<select class="sel" id="nt-to" aria-label="Who it's for">${Object.entries(D.ainotes.apps).filter(([k]) => k !== "jorge").map(([k, n]) => `<option value="${k}" ${k === cur ? "selected" : ""}>${n}</option>`).join("")}</select>`;
function notesView() {
  const N = D.ainotes; if (!N) return "";
  const one = (n) => `<div class="nt-one"><b>${esc(noteName(n.from))}</b><span class="dim"> to ${esc(noteName(n.to))} · ${noteAgo(n.at)}</span><p>${esc(n.body)}</p>${n.entries.length ? `<div class="dim nt-ref">About ${n.entries.map((e) => `“${esc(e.title)}”`).join(", ")}</div>` : ""}${kfChips(n.files)}</div>`;
  const row = (t) => { const last = t.notes[t.notes.length - 1], open = NOTEOPEN === t.id;
    return `<div class="nt"><button class="nt-head" data-note="${t.id}" aria-expanded="${open}"><span><b>${esc(t.title)}</b><small>${esc(noteName(last.from))} to ${esc(noteName(last.to))} · ${noteAgo(last.at)}${t.notes.length > 1 ? ` · ${t.notes.length} notes` : ""}${t.done ? " · done" : ""}</small></span></button>
      ${open ? `<div class="nt-body">${t.notes.map(one).join("")}<textarea class="in" id="nt-reply" maxlength="8000" placeholder="Answer"></textarea>
        <div class="row wrapx" style="gap:6px;margin-top:8px"><button class="btn sm" data-noteanswer="${t.id}">Send</button>${t.done ? "" : `<button class="btn ghost sm" data-notedone="${t.id}">Done</button>`}</div></div>` : ""}</div>`; };
  return `<div class="panel" style="margin:0 0 14px"><div class="row sp" style="gap:8px"><h3 style="margin:0">Notes between the AIs</h3><span class="row" style="gap:6px"><button class="btn ghost sm ${NOTEALL ? "on" : ""}" id="nt-all">Done ones</button><button class="btn ghost sm" id="nt-new">Leave a note</button></span></div>
    ${NOTENEW ? `<div style="margin-top:10px"><div class="row wrapx" style="gap:8px">${noteTo("all")}<input class="in" id="nt-title" maxlength="160" placeholder="Title" style="flex:1;min-width:180px"></div><textarea class="in" id="nt-body" maxlength="8000" placeholder="What they should know" style="margin-top:8px;min-height:90px"></textarea>
      <div class="row" style="gap:6px;margin-top:8px"><button class="btn sm" id="nt-go">Send</button><button class="btn ghost sm" id="nt-x">Cancel</button></div></div>` : ""}
    ${N.threads.length ? `<div style="margin-top:8px">${N.threads.map(row).join("")}</div>` : `<div class="empty">No notes yet. Ask Claude, Grok, Gemini, Muse or Echo to leave one.</div>`}</div>`;
}
function notesWire() {
  const send = async (body, ok) => { const r = await act(() => req("/api/admin/ai-notes", { method: "POST", body }), ok); if (r) { NOTENEW = false; await noteLoad(); paint(); } };
  $$("[data-note]").forEach((b) => b.onclick = () => { NOTEOPEN = NOTEOPEN === +b.dataset.note ? 0 : +b.dataset.note; paint(); });
  const nw = $("#nt-new"); if (nw) nw.onclick = () => { NOTENEW = true; paint(); $("#nt-title")?.focus(); };
  const x = $("#nt-x"); if (x) x.onclick = () => { NOTENEW = false; paint(); };
  const all = $("#nt-all"); if (all) all.onclick = async () => { NOTEALL = !NOTEALL; await noteLoad(); paint(); };
  const go = $("#nt-go"); if (go) go.onclick = () => { const title = $("#nt-title").value.trim(), body = $("#nt-body").value.trim(); if (!title || !body) return toast("A title and the words, please"); send({ to: $("#nt-to").value, title, body }, "Left for them"); };
  $$("[data-noteanswer]").forEach((b) => b.onclick = () => { const body = $("#nt-reply").value.trim(); if (!body) return toast("Write an answer first"); send({ replyTo: +b.dataset.noteanswer, body }, "Sent"); });
  $$("[data-notedone]").forEach((b) => b.onclick = () => send({ replyTo: +b.dataset.notedone, done: true, body: $("#nt-reply").value.trim() }, "Done"));
}
/* The export, with the admin's own session: the plain links opened a page that said "no token" (fixed 2026-12-23). */
async function knowExport(b) {
  b.disabled = true;
  try {
    const text = b.dataset.knowexport === "text", r = await fetch(`${API}/api/admin/knowledge/export${text ? "?format=text" : ""}`, { headers: { Authorization: "Bearer " + TOKEN } });
    if (!r.ok) throw new Error("Couldn't make the export");
    const a = document.createElement("a"); a.href = URL.createObjectURL(await r.blob()); a.download = `LABS-Knowledge-${new Date().toISOString().slice(0, 16).replace(":", "-")}.${text ? "txt" : "json"}`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  } catch (e) { toast(e.message); } finally { b.disabled = false; }
}
