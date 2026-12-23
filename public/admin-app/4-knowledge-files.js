/* LABS admin — Knowledge's files v1.2, 2026-12-23 (Replace: a new version in an old one's place; Delete, for one that's off). v1.1, 2026-12-23 (any kind of file but a program; which AI kept one). v1.0, 2026-12-22 ("why can't the knowledge be files"). The real
   files kept with an entry (server/knowledge/files.js): attach from the entry, tap one to save it,
   take one off and put it back while editing. The same chips sit under Echo's answer on Echo Home
   when it opened one. The files are private, so each is fetched with the admin's own session —
   there is no link to copy. */
const KFILE_MAX = 50 * 1024 * 1024, KFPICS = new Map();   // file id → a blob: address for its little picture
const kfSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
const kfIcon = (f) => (/^(image|svg)$/.test(f.kind) && f.bytes < 4 * 1048576 ? `<i class="kf-pic" data-kfpic="${f.id}">${KFPICS.has(f.id) ? `<img src="${KFPICS.get(f.id)}" alt="">` : ""}</i>` : `<i class="kf-pic kf-ext">${esc((/\.([a-z0-9]{1,5})$/i.exec(f.name) || [0, "file"])[1].toUpperCase())}</i>`);
const kfChips = (files) => ((files || []).length ? `<div class="kf-row">${files.map((f) => `<button class="kf" data-kfsave="${f.id}" data-name="${esc(f.name)}" aria-label="Save ${esc(f.name)}">${kfIcon(f)}<span><b>${esc(f.name)}</b><small>${kfSize(f.bytes)}${f.by ? " · from " + esc(noteName(f.by)) : ""}</small></span>${I.down}</button>`).join("")}</div>` : "");
/* while editing: take one off, or put one back */
const kfEdit = (e) => ((e.files || []).length || (e.filesOff || []).length ? `<label class="l">Files</label>${(e.files || []).map((f) => `<div class="kf-ed"><span>${esc(f.name)}</span><button class="btn ghost sm" data-kfnew="${f.id}" data-name="${esc(f.name)}">Replace</button><button class="btn ghost sm" data-kfoff="${f.id}" data-name="${esc(f.name)}">Take off</button></div>`).join("")}${(e.filesOff || []).map((f) => `<div class="kf-ed off"><span><s>${esc(f.name)}</s>${f.until ? `<small>until ${new Date(f.until).toLocaleDateString([], { month: "short", day: "numeric" })}</small>` : ""}</span><button class="btn ghost sm" data-kfback="${f.id}">Put back</button><button class="btn ghost sm" data-kfdel="${f.id}" data-name="${esc(f.name)}">Delete</button></div>`).join("")}` : "");
async function kfFetch(id) {
  const r = await fetch(`${API}/api/admin/knowledge/files/${id}`, { headers: { Authorization: "Bearer " + TOKEN } });
  if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error || "Couldn't get that file"); }
  return r.blob();
}
/* A phone gets its share sheet (Save to Files, AirDrop, Messages); a computer, or a phone that won't, downloads. */
async function kfSave(b) {
  if (b.disabled) return; b.disabled = true; b.classList.add("busy");
  try {
    const blob = await kfFetch(b.dataset.kfsave), name = b.dataset.name, file = new File([blob], name, { type: blob.type });
    if (matchMedia("(pointer:coarse)").matches && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    /* saved as plain bytes, so an SVG can never open as a page of LABS */
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([blob], { type: "application/octet-stream" })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    toast("Saved");
  } catch (e) { toast(e.message); } finally { b.disabled = false; b.classList.remove("busy"); }
}
function kfWire(root) {
  $$("[data-kfsave]", root).forEach((b) => b.onclick = () => kfSave(b));
  const pics = $$("[data-kfpic]", root).filter((i) => !i.firstChild); if (!pics.length) return;
  const eye = new IntersectionObserver((seen) => seen.forEach(async (x) => {
    if (!x.isIntersecting) return; eye.unobserve(x.target); const id = +x.target.dataset.kfpic;
    try { if (!KFPICS.has(id)) KFPICS.set(id, URL.createObjectURL(await kfFetch(id))); x.target.innerHTML = `<img src="${KFPICS.get(id)}" alt="">`; } catch (e) {}
  }), { rootMargin: "200px" });
  pics.forEach((i) => eye.observe(i));
}
/* An iPhone photo (HEIC) opens on Apple's devices and few others, so the device that can draw it turns it into a JPG on the way in. One that can't sends it as it is. */
async function kfJpg(f) {
  const url = URL.createObjectURL(f);
  try { const i = new Image(); i.src = url; await i.decode(); const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext("2d").drawImage(i, 0, 0); const b = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.92)); return b ? new File([b], f.name.replace(/\.hei[cf]$/i, ".jpg"), { type: "image/jpeg" }) : f; }
  catch (e) { return f; } finally { URL.revokeObjectURL(url); }
}
/* Pick files for an entry; they go up one at a time and the button says so. With `old`, one file that takes its place. A name already there asks first: two of the same is how they pile up. */
const kfSend = async (path, f) => { const r = await fetch(`${API}/api/admin/knowledge/${path}?name=${encodeURIComponent(f.name)}`, { method: "POST", headers: { "Content-Type": "application/octet-stream", Authorization: "Bearer " + TOKEN }, body: f }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Couldn't save that"); };
function kfAttach(btn, { old = 0, here = [], then = load } = {}) {
  const pick = document.createElement("input"); pick.type = "file"; pick.multiple = !old; pick.id = "kfpick"; pick.hidden = true;
  $("#kfpick")?.remove(); document.body.appendChild(pick);
  pick.onchange = async () => {
    const files = [...pick.files]; pick.remove(); if (!files.length) return;
    const was = btn.textContent; let ok = 0, swapped = 0, why = ""; btn.disabled = true; btn.textContent = "Sending";
    for (let f of files) {
      if (/\.hei[cf]$/i.test(f.name)) f = await kfJpg(f);
      if (f.size > KFILE_MAX) { why = `${f.name} is over 50MB`; continue; }
      try {
        const twin = old ? null : here.find((x) => x.name.toLowerCase() === f.name.toLowerCase());
        if (twin && !(await confirmIt(`Replace “${twin.name}”?`, "It's already here. The old one can be put back for 30 days, then it's cleared.", { ok: "Replace" }))) continue;
        await kfSend(old || twin ? `files/${old || twin.id}/replace` : `${btn.dataset.kfadd}/files`, f); ok++; if (old || twin) swapped++;
      } catch (e) { why = `${f.name}: ${e.message}`; }
    }
    btn.disabled = false; btn.textContent = was;
    if (why || ok) toast(why || (swapped === ok ? (ok === 1 ? "Replaced" : `${ok} files replaced`) : ok === 1 ? "File added" : `${ok} files added`)); if (ok) then();
  };
  pick.click();
}
