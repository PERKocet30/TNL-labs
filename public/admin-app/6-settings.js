/* LABS admin v4.5 — 2026-11-15 (Weekly reminders: someone who hasn't posted gets just one, on day 2). v4.4 — 2026-11-09 (v4.4: Health → Storage is used of the volume's size, with how full; Weekly reminders say how many came back after one). v4.3 — 2026-11-04 (v4.3: the country vote wait is minutes spent in the app). v4.2 — 2026-10-29 (v4.2: Who can get in → a longer wait to vote by country). v4.1 — 2026-10-23 (v4.1: Email → "Weekly reminders": the finish-your-page email, its numbers and a preview to yourself, server/mail/nudge). v4.0 — 2026-10-20 (v4: System is two sections — Settings here: switches, email, backups, the admin log; Health is its own page, 6-health.js, built from the same loader). v2.5 — 2026-10-19. v2.5: "Email them a new confirm link" under Email — everyone unconfirmed gets a fresh link (server/admin/verify-nudge). v2.4 — 2026-10-15. v2.4: the landing headline and tagline fields are gone — nothing in the app showed them.
   v2.3 — 2026-10-14. v2.3: the unused archive-board field is gone.
   v2.2 — 2026-10-14. System, in tabs: Settings · Health · Backups & email · Admin log.
   v2.1 — 2026-10-09. System: switches, safety nets, and the log of who changed what.
   v2.1: Studio stats live here, by the Studio switch (they were under Content). */
let MAILRESULT = null, SYSTAB = "settings";
const SYSTABS = [["settings", "Switches"], ["data", "Backups & email"], ["log", "Admin log"]];
LOADERS.settings = LOADERS.health = async () => {
  const [health, settings, backups, errors, maillog, log, glitches, nudge] = await Promise.all(["/api/admin/health", "/api/admin/settings", "/api/admin/backups",
    "/api/admin/errors", "/api/admin/mail-log", "/api/admin/log", "/api/admin/glitches", "/api/admin/nudge"].map((u) => req(u).catch(() => null)));
  Object.assign(D, { health, settings, backups, errors, maillog, log, glitches, nudge });
};
const mb = (b) => ((b || 0) / 1048576).toFixed(1) + " MB";
const gb = (b) => ((b || 0) / 1073741824).toFixed(1) + " GB";
const ACTIONS = [[/\/rep$/, "Adjusted rep"], [/\/feature$/, "Featured"], [/\/verify$/, "Confirmed email"], [/\/suspend$/, "Suspended / restored"],
  [/\/note$/, "Wrote a note"], [/\/signout$/, "Signed out everywhere"], [/broadcast/, "Messaged a group"], [/DELETE .*posts/, "Deleted a post"],
  [/DELETE .*listings/, "Removed a listing"], [/reports\/.*handle/, "Handled a report"], [/settings/, "Changed settings"], [/cleanup/, "Cleaned up files"],
  [/POST .*backups/, "Made a backup"], [/DELETE .*backups/, "Deleted a backup"], [/errors/, "Cleared the error log"], [/test-email/, "Sent a test email"],
  [/^pin post/, "Pinned a post"], [/^unpin post/, "Unpinned a post"]];
const actionName = (a) => (ACTIONS.find(([re]) => re.test(a)) || [0, a])[1];

VIEWS.system = () => VIEWS.settings();
VIEWS.settings = (only) => {
  const h = D.health, g = D.settings && D.settings.settings;
  if (!h || !g) return askel();
  const tog = (k, label, desc) => `<div class="set"><div class="t"><b>${esc(label)}</b><span>${desc}</span></div>
    <button class="sw ${g[k] === "1" ? "on" : ""}" data-tog="${k}" role="switch" aria-checked="${g[k] === "1"}" aria-label="${esc(label)}"></button></div>`;
  const ok = (on, yes, no) => `<span class="tag ${on ? "on" : "warn"}">${on ? yes : no}</span>`;
  const unver = D.maillog ? D.maillog.members.filter((m) => !m.verified) : [];
  const N = D.nudge;
  const E = D.errors, G = D.glitches;
  const GNAME = { rage_tap: "rage taps", layout_jump: "screen jumps", slow_screen: "slow screens", action_failed: "failed saves" };
  const GWHY = { rage_tap: "tapped 3+ times fast — it didn't seem to respond", layout_jump: "the screen moved while they read",
    slow_screen: "took over 3 seconds to load", action_failed: "the server couldn't save it" };
  const tabs = {
    settings: () => `<div class="split"><div><h2 class="sec">Who can get in</h2>
  <div class="panel">${tog("signupsOpen", "Signups open", "Off makes LABS invite-only.")}${tog("guestAccess", "Guests can look around", "The Showroom, Market and profiles without an account.")}
    ${tog("autoVerify", "Skip email confirmation", "Only while email is broken — anyone could sign up with an address they don't own.")}
    <label class="l" for="votewait">Minutes in the app before voting, by country joined from</label><input class="in" id="votewait" maxlength="200" value="${esc(g.voteWaitCountries || "")}" placeholder="e.g. IN:10">
    <span class="dim" style="font-size:12px">Country code:minutes, comma-separated. New accounts from these countries wait this long before voting; everyone else waits 5. They only see “Finish setting up your account to vote.”</span></div>
  <h2 class="sec">Sign in with</h2>
  <div class="panel">${tog("signinGoogle", "Google", "Shows once its keys are in Railway.")}${tog("signinApple", "Apple", "Shows once its keys are in Railway.")}${tog("signinFacebook", "Facebook", "Shows once its keys are in Railway.")}</div>
  <h2 class="sec">What's open</h2>
  <div class="panel">${tog("marketOpen", "Market", "Buying and selling.")}${tog("studioOpen", "Studio", "Make songs in // Music. Off: only admins see it.")}${g.studioOpen === "1" ? `<div class="set"><div class="t"><span>Studio is on.</span></div><button class="btn ghost sm" data-studio>Studio stats ${I.chev}</button></div>` : ""}${tog("loopsOpen", "Loop market", "Producers selling sounds.")}
    <div class="set"><div class="t"><b>Rep needed to sell</b><span>0 lets anyone list.</span></div><input class="in" id="minrep" aria-label="Rep needed to sell" type="number" min="0" max="1000" value="${esc(g.minRepToSell)}" style="width:90px"></div>
    ${tog("distroOn", "Offer distribution", "Reach the level below and LABS puts your music out. It costs real money per artist.")}
    ${g.distroOn === "1" ? `<div class="set"><div class="t"><b>Level that earns it</b></div><select class="sel" id="distrolvl">${[[2, "Verified"], [3, "Collaborator"], [4, "Core"], [5, "Leadership"]]
      .map(([v, l]) => `<option value="${v}" ${String(g.distroLevel) === String(v) ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <label class="l" for="distroblurb">The terms, in one line</label><input class="in" id="distroblurb" maxlength="200" value="${esc(g.distroBlurb)}">` : ""}</div></div><div><h2 class="sec">What people see first</h2>
  <div class="panel">
    <label class="l" for="announce" style="margin-top:0">Banner across the app — blank hides it</label><input class="in" id="announce" maxlength="200" value="${esc(g.announcement)}" placeholder="e.g. Drop this Friday.">
    <button class="btn" id="savetext" style="margin-top:12px">Save</button></div></div></div>`,
    health: () => `<div class="grid g2 g4">
    <div class="kpi"><div class="k">Database</div><div class="v">${mb(h.dbBytes)}</div><div class="d">${h.sessions} signed-in sessions</div></div>
    ${h.disk && h.disk.totalBytes ? `<div class="kpi"><div class="k">Storage</div><div class="v">${gb(h.disk.totalBytes - h.disk.freeBytes)}</div><div class="d">of ${gb(h.disk.totalBytes)} · ${Math.round(100 * (1 - h.disk.freeBytes / h.disk.totalBytes))}% full · ${num(h.uploadCount)} files · ${h.orphans} unused</div></div>`
      : `<div class="kpi"><div class="k">Uploads</div><div class="v">${mb(h.uploadBytes)}</div><div class="d">${num(h.uploadCount)} files · ${h.orphans} unused</div></div>`}
    <div class="kpi"><div class="k">Errors, 24h</div><div class="v">${E ? E.last24h : "—"}</div><div class="d">${E && E.byKind.length ? E.byKind.map((k) => k.n + " " + k.kind).join(" · ") : "all quiet"}</div></div>
    <div class="kpi"><div class="k">Glitches, 24h</div><div class="v">${G ? G.last24h : "—"}</div><div class="d">${G && G.byKind.some((k) => k.day) ? G.byKind.filter((k) => k.day).map((k) => k.day + " " + (GNAME[k.kind] || k.kind)).join(" · ") : "feels smooth"}</div></div>
    <div class="kpi"><div class="k">Server</div><div class="v">${h.memMB} MB</div><div class="d">up ${Math.floor(h.uptimeS / 3600)}h ${Math.floor((h.uptimeS % 3600) / 60)}m · Node ${esc(h.node)}</div></div>
  </div>
  <div class="split"><div><h2 class="sec">Glitches <span class="mono">what felt broken this week, from members' own screens</span></h2>
  <div class="panel">${G && G.hotspots.length ? `<div class="list">${G.hotspots.map((g) => `<div class="li"><span class="b"><b style="font-weight:500;font-size:13px">${g.n}× ${esc(GNAME[g.kind] || g.kind)} · ${esc(g.place)}</b>
      <span>${esc(g.detail || "")}${g.detail ? " — " : ""}${esc(GWHY[g.kind] || "")} · ${g.people} ${g.people === 1 ? "person" : "people"} · last ${ago(g.last)} ago</span></span></div>`).join("")}</div>`
    : `<div class="empty">Nothing felt broken this week.</div>`}</div>
  <h2 class="sec">Errors <a class="mono" href="https://tnl-labs.sentry.io/issues/" target="_blank" style="margin-left:auto">Sentry ${I.out}</a></h2>
  <div class="panel">${E && E.errors.length ? `<div class="list">${E.errors.slice(0, 12).map((e) => `<div class="li"><span class="b"><b style="font-weight:500;font-size:13px">${esc(e.message)}</b>
      <span>${esc(e.kind)} · ${esc(e.path || "—")}${e.username ? " · @" + esc(e.username) : ""} · ${ago(e.created_at)} ago</span></span></div>`).join("")}</div>
    <button class="btn ghost sm" id="clearerrors" style="margin-top:8px">Clear the log</button>` : `<div class="empty">Nothing logged.</div>`}</div></div><div><h2 class="sec">Unused files</h2>
  <div class="panel"><div class="row sp"><span class="dim" style="font-size:13px">${h.orphans ? `${h.orphans} files (${mb(h.orphanBytes)}) nothing points at — unsent photos, replaced avatars, abandoned uploads.` : "Nothing to clean."}</span>
    ${h.orphans ? `<button class="btn ghost sm" id="cleanup">Clean up</button>` : ""}</div></div></div></div>`,
    data: () => `<div class="split"><div><h2 class="sec">Backups</h2>
  <div class="panel"><div class="row sp"><span class="dim" style="font-size:13px">Daily, 7 kept, on the same volume — download one now and then.</span><button class="btn sm" id="backup">Back up now</button></div>
    ${D.backups && D.backups.backups.length ? `<div class="list" style="margin-top:10px">${D.backups.backups.map((b) => `<div class="li"><span class="b"><b style="font-size:12.5px">${esc(b.name)}</b><span>${(b.bytes / 1024).toFixed(0)} KB · ${ago(b.at)} ago</span></span>
      <button class="btn ghost sm" data-dl="${esc(b.name)}" aria-label="Download">${I.down}</button></div>`).join("")}</div>` : `<div class="empty">No backups yet.</div>`}
    <button class="btn ghost sm" id="dlsource" style="margin-top:10px">${I.down} Download the app's code</button></div></div><div><h2 class="sec">Email</h2>
  <div class="panel"><div class="row"><input class="in" id="testto" placeholder="Send a test to… (blank = you)"><button class="btn sm" id="testmail">Test</button></div>
    ${MAILRESULT ? `<div class="${MAILRESULT.ok ? "" : "warnbox"}" style="font-size:12.5px;margin-top:8px">${MAILRESULT.ok ? I.check + " Resend accepted it" : "Resend rejected it"} · to ${esc(MAILRESULT.to || "")} ${MAILRESULT.error ? "· " + esc(MAILRESULT.error) : ""}</div>` : ""}
    ${unver.length ? `<label class="l">${unver.length} waiting to confirm their email</label><div class="list">${unver.slice(0, 12).map((m) => `<div class="li"><span class="b"><b>@${esc(m.username)}</b><span>${esc(m.email)} · joined ${ago(m.joined)} ago</span></span>
      <button class="btn ghost sm" data-verify="${esc(m.username)}">Confirm</button></div>`).join("")}</div>
    <button class="btn sm" id="nudgeall" style="margin-top:10px">Email them a new confirm link</button>
    <div class="dim" style="font-size:12px;margin-top:6px">Everyone who hasn't confirmed, not just these. Nobody gets it twice in a day.</div>` : ""}
    ${N ? `<div style="margin-top:14px">${tog("nudgeMail", "Weekly reminders", `A member whose page has gaps — photo, colour, bio, first piece, music for a producer — gets one email a week saying which, until it's done or ${N.max} have gone.${N.neverPosted ? ` Someone who hasn't posted yet gets just ${N.neverPosted.max === 1 ? "one" : N.neverPosted.max}, on day ${N.neverPosted.fromDay}.` : ""} Each has an unsubscribe.`)}
    <div class="row sp" style="margin-top:6px"><span class="dim" style="font-size:12px">${N.ready ? `${N.due} due now · ${N.sentWeek} sent this week · ${N.sentTotal} ever · up to ${N.perDay} a day${N.reminded ? ` · ${N.cameBack} of ${N.reminded} came back after one` : ""}` : N.mailOn ? (N.on ? "Paused: email is on Resend's test sender." : "Off.") : "Off: email isn't set up."}${N.lastError ? ` · <span class="warn">last error: ${esc(N.lastError)}</span>` : ""}</span>
      <button class="btn ghost sm" id="nudgeme">Send me mine</button></div></div>` : ""}</div></div></div>`,
    log: () => `<h2 class="sec">Admin log <span class="mono">every change made from here, newest first</span></h2>
  <div class="panel scroll">${D.log && D.log.log.length ? `<table class="tbl"><thead><tr><th>Who</th><th>What</th><th>About</th><th>Detail</th><th class="num">When</th></tr></thead>
    <tbody>${D.log.log.slice(0, 60).map((l) => `<tr><td>@${esc(l.by || "?")}</td><td>${esc(actionName(l.action))}</td><td>${l.target ? esc(l.target) : "—"}</td>
      <td class="dim" style="max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(l.detail)}">${l.detail && l.detail !== "{}" ? esc(l.detail) : ""}</td><td class="num dim">${ago(l.at)}</td></tr>`).join("")}</tbody></table>`
    : `<div class="empty">Nothing yet — changes you make will show here.</div>`}</div>`,
  };
  if (only === "health") return `${pageHead("Health", "Is the app well: server, storage, errors and what felt broken on members' screens", `<div class="row wrapx" style="gap:6px">${ok(h.onVolume, "Data on the volume", "Data NOT on a volume")}${ok(h.mail, "Email on", "Email off")}${ok(h.payments, "Payments on", "Payments off")}</div>`)}<div class="systab">${tabs.health()}</div>`;
  return `
  ${pageHead("Settings", "Switches, email, backups, and a record of every change made from here.", `<div class="row wrapx" style="gap:6px">${ok(h.onVolume, "Data on the volume", "Data NOT on a volume")}${ok(h.mail, "Email on", "Email off")}
    ${ok(h.payments, "Payments on", "Payments off")}${ok(h.publicUrl, "Public URL set", "Public URL unset")}</div>`)}
  ${subTabs(SYSTABS, SYSTAB === "health" ? "settings" : SYSTAB, "data-systab")}
  <div class="systab">${tabs[SYSTAB === "health" ? "settings" : SYSTAB]()}</div>`;
};
/* Health: the same numbers, their own page — the morning report's links land here. */
VIEWS.health = () => VIEWS.settings("health");

WIRES.health = () => WIRES.settings();
WIRES.settings = () => {
  $$("[data-systab]").forEach((b) => b.onclick = () => { SYSTAB = b.dataset.systab; paint(); });
  const stu = $("[data-studio]"); if (stu) stu.onclick = () => go("studio");
  const save = async (body, msg = "Saved — live now") => { const d = await act(() => req("/api/admin/settings", { method: "PATCH", body }), msg); if (d) { D.settings.settings = d.settings; paint(); } };
  $$("[data-tog]").forEach((b) => b.onclick = async () => {
    const k = b.dataset.tog, on = D.settings.settings[k] === "1";
    if (k === "autoVerify" && !on && !(await confirmIt("Skip email confirmation?", "Anyone could sign up with an address they don't own. Only while email is broken.", { ok: "Turn on", danger: true }))) return;
    if (k === "signupsOpen" && on && !(await confirmIt("Close signups?", "Nobody new can join until you turn this back on.", { ok: "Close signups", danger: true }))) return;
    save({ [k]: on ? "0" : "1" }, "Changed — live now");
  });
  const mr = $("#minrep"); if (mr) mr.onchange = () => save({ minRepToSell: mr.value });
  const vw = $("#votewait"); if (vw) vw.onchange = () => save({ voteWaitCountries: vw.value.trim() });   // 2026-10-29
  const dl = $("#distrolvl"); if (dl) dl.onchange = () => save({ distroLevel: dl.value });
  const db_ = $("#distroblurb"); if (db_) db_.onchange = () => save({ distroBlurb: db_.value });
  const st = $("#savetext"); if (st) st.onclick = () => save({ announcement: $("#announce").value });
  const bk = $("#backup"); if (bk) bk.onclick = async () => { bk.disabled = true; await act(() => req("/api/admin/backups", { method: "POST" }), (d) => "Backed up — " + (d.bytes / 1024).toFixed(0) + " KB"); load(); };
  $$("[data-dl]").forEach((b) => b.onclick = () => download("/api/admin/backups/" + encodeURIComponent(b.dataset.dl), b.dataset.dl));
  const src = $("#dlsource"); if (src) src.onclick = () => download("/api/admin/source", "LABS.zip");
  const tm = $("#testmail"); if (tm) tm.onclick = async () => { tm.disabled = true;
    try { MAILRESULT = await req("/api/admin/test-email", { method: "POST", body: { to: $("#testto").value.trim() || undefined } }); }
    catch (e) { MAILRESULT = { ok: false, error: e.message }; } paint(); };
  const na = $("#nudgeall"); if (na) na.onclick = async () => {
    if (!(await confirmIt("Email a new confirm link?", "Everyone who hasn't confirmed their email gets the sign-up email again, with a fresh link that lasts 24 hours.", { ok: "Send" }))) return;
    na.disabled = true;
    await act(() => req("/api/admin/members/remind-unverified", { method: "POST" }), (d) => d.sending ? `Sending to ${d.sending} ${d.sending === 1 ? "person" : "people"}` : "Everyone's had one today already");
  };
  const nm = $("#nudgeme"); if (nm) nm.onclick = async () => { nm.disabled = true;
    await act(() => req("/api/admin/nudge/preview", { method: "POST" }), (d) => `Sent to ${d.to} — ${d.items.length} ${d.items.length === 1 ? "gap" : "gaps"}`); nm.disabled = false; };
  $$("[data-verify]").forEach((b) => b.onclick = async () => { await act(() => req("/api/admin/members/" + encodeURIComponent(b.dataset.verify) + "/verify", { method: "POST" }), "Confirmed"); load(); });
  const cl = $("#cleanup"); if (cl) cl.onclick = async () => {
    if (!(await confirmIt("Delete unused files?", "Only files nothing in the database points at. Can't be undone.", { ok: "Delete", danger: true }))) return;
    await act(() => req("/api/admin/cleanup", { method: "POST" }), (d) => `Removed ${d.removed} files, freed ${mb(d.freed)}`); load();
  };
  const ce = $("#clearerrors"); if (ce) ce.onclick = async () => { if (!(await confirmIt("Clear the error log?", ""))) return; await act(() => req("/api/admin/errors", { method: "DELETE" }), "Cleared"); load(); };
};

/* authenticated downloads: the token has to ride along */
async function download(path, fallback) {
  toast("Preparing download…");
  try {
    const r = await fetch(API + path, { headers: { Authorization: "Bearer " + TOKEN } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const m = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") || "");
    const u = URL.createObjectURL(await r.blob()), a = document.createElement("a");
    a.href = u; a.download = m ? m[1] : fallback; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);
    toast("Downloaded — keep a copy off Railway");
  } catch (e) { toast("Download failed"); }
}
