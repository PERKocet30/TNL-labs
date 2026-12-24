/* LABS admin — the 3D models v2.0, 2026-12-23 ("upgrade the charts and system and network models as well"). One engine for
   every spinning model: the Systems map (7-systems6-map.js), Echo Home's Needs you and Analytics' member's path (2-network.js).
   LABS in the middle, an inner ring of big nodes, an outer ring of small ones, over a floor that fades out. Lines are the real
   connections, drawn as arcs with traffic on them. Quiet by default: nodes are neutral with a small state light, and red is
   kept for what needs attention. Point at a node (or pick one) and it and what it's connected to stay lit while the rest steps
   back. Names never sit on each other. Drag to rotate, tap to open, tap the background to let go; arrow keys step through the
   nodes and Enter opens one. Palette colours only; still under reduced motion; draws nothing when it's off screen, and stops
   when its canvas leaves the page. v1.0, 2026-11-04.
     ringHTML(id, label)     the canvas in its frame
     ringMount(id, opts)     opts: { center, inner(), outer(), pick(), onPick(key), links(), path }
                             nodes: { key, name, value?, state: on|warn|wait|off, at? (0–1 round the ring), out? (traffic leaves LABS) }
                             links(): [[from, to]] — "" is LABS; a node in no link is joined to LABS. path: the inner ring is a journey, in order
     ringAim(id, key)        turn the model so that node is in front */
const RINGS = {};
const RTAU = Math.PI * 2, rStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const ringHTML = (id, label = "An interactive model. Use the arrow keys to choose an item and Enter to open it.") => `<div class="gl-w rg-w"><canvas id="${id}" tabindex="0" role="img" aria-label="${esc(label)}"></canvas></div>`;
const ringAng = (list, i, outer) => (list[i].at != null ? list[i].at * RTAU : (i / list.length) * RTAU + (outer ? Math.PI / list.length : 0));
function ringMount(id, opts) {
  const cv = $("#" + id); if (!cv) return;
  const R = RINGS[id] || (RINGS[id] = { yaw: 0.25, pitch: 0.62, vel: 0, drag: null, idle: 0, to: null, hit: [], raf: 0, aimed: false, hover: "", lit: {}, zoom: 1 });
  R.opts = opts; R.hover = ""; R.read = 0; R.wake = performance.now() + 800;
  if (!R.aimed && opts.pick()) { R.aimed = true; const f = ringFront(id, opts.pick()); if (f !== null) R.yaw = f; }
  const at = (e, pad) => { const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; return R.hit.filter((h) => Math.hypot(h.x - x, h.y - y) < h.r + pad).sort((a, c) => c.z - a.z)[0]; };
  const awake = () => { R.wake = performance.now() + 900; };
  cv.onpointerdown = (e) => { R.drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: false }; R.to = null; R.vel = 0; awake(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} };
  cv.onpointermove = (e) => {
    awake(); const g = R.drag;
    if (!g) { if (e.pointerType !== "touch") { const h = at(e, 6); R.hover = h ? h.key : ""; cv.style.cursor = h ? "pointer" : ""; } return; }
    const w = cv.clientWidth, dx = e.clientX - g.x, dy = e.clientY - g.y, dt = Math.max(1, performance.now() - g.t);
    if (Math.abs(e.clientX - g.x0) + Math.abs(e.clientY - g.y0) > 5) { g.moved = true; R.hover = ""; }
    R.yaw += (dx / w) * 3; if (e.pointerType !== "touch") R.pitch = Math.max(0.25, Math.min(1.1, R.pitch + (dy / w) * 2));
    R.vel = ((dx / w) * 3) / dt; g.x = e.clientX; g.y = e.clientY; g.t = performance.now();
  };
  cv.onpointerup = (e) => { const g = R.drag; R.drag = null; R.idle = performance.now(); if (!g || g.moved) return; const h = at(e, 12), k = R.opts.pick(); if (h) R.opts.onPick(h.key); else if (k) R.opts.onPick(k); awake(); };
  cv.onpointerleave = () => { R.hover = ""; awake(); };
  cv.onpointercancel = () => { R.drag = null; R.idle = performance.now(); };
  cv.onkeydown = (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], keys = [...R.opts.inner(), ...R.opts.outer()].map((n) => n.key); if (!keys.length) return;
    if (step) { e.preventDefault(); const i = keys.indexOf(R.hover || R.opts.pick()); R.hover = keys[(i < 0 ? (step > 0 ? 0 : keys.length - 1) : i + step + keys.length) % keys.length]; ringAim(id, R.hover); }
    else if ((e.key === "Enter" || e.key === " ") && R.hover) { e.preventDefault(); R.opts.onPick(R.hover); }
    awake();
  };
  cv.onblur = () => { R.hover = ""; awake(); };
  if (!R.raf) { R.born = performance.now(); R.raf = requestAnimationFrame((t) => ringFrame(id, t)); }
}
/* the yaw that brings a node round to the front, the short way */
function ringFront(id, key) {
  const R = RINGS[id]; if (!R || !R.opts) return null;
  const inn = R.opts.inner(), out = R.opts.outer(), i = inn.findIndex((x) => x.key === key), j = out.findIndex((x) => x.key === key);
  if (i < 0 && j < 0) return null;
  let d = (Math.PI / 2 - (i >= 0 ? ringAng(inn, i, false) : ringAng(out, j, true)) - R.yaw) % RTAU; if (d > Math.PI) d -= RTAU; if (d < -Math.PI) d += RTAU; return R.yaw + d;
}
function ringAim(id, key) {
  const R = RINGS[id], f = ringFront(id, key); if (!R || f === null) return; R.idle = performance.now(); R.wake = R.idle + 900;
  if (rStill()) R.yaw = f; else R.to = { yaw: f, from: R.yaw, t0: performance.now() };
}
/* what to draw, and the palette: read twice a second, not sixty times */
function ringRead(R, now) {
  if (R.read && now - R.read < 500) return; R.read = now;
  const cs = getComputedStyle(document.documentElement), col = (v) => cs.getPropertyValue(v).trim();
  R.C = { on: col("--accent-fill"), warn: col("--red"), wait: col("--dim"), off: col("--line2"), tx: col("--tx"), dim: col("--dim"), card: col("--card"), el: col("--el"), line: col("--line2"), onAcc: col("--on-accent") };
  const inn = R.inn = R.opts.inner(), out = R.out = R.opts.outer(), all = R.all = Object.fromEntries([...inn, ...out].map((n) => [n.key, n]));
  const links = ((R.opts.links && R.opts.links()) || []).filter(([a, b]) => all[a] && (b === "" || all[b])), has = new Set(links.map(([a]) => a));
  const st = (a, b) => (all[a].state === "off" ? "off" : all[a].state === "warn" || (b && all[b].state === "warn" && !R.opts.path) ? "warn" : all[a].state);
  const inner = new Set(inn.map((n) => n.key));
  R.links = [...links.map(([a, b]) => ({ a, b, st: st(a, b), side: inner.has(b) })), ...[...inn, ...out].filter((n) => !has.has(n.key)).map((n) => ({ a: n.key, b: "", st: n.state, side: false }))];
  if (R.opts.path) for (let i = 0; i + 1 < inn.length; i++) R.links.push({ a: inn[i].key, b: inn[i + 1].key, st: "on", way: true });
}
function ringFrame(id, now) {
  const R = RINGS[id], cv = $("#" + id);
  if (!R || !cv || !cv.isConnected) { if (R) R.raf = 0; return; }
  R.raf = requestAnimationFrame((t) => ringFrame(id, t));
  const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  const box = cv.getBoundingClientRect(); if (box.bottom < 0 || box.top > innerHeight) return;
  const still = rStill(); if (still && now > R.wake && now - (R.drawn || 0) < 500) return; R.drawn = now;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const dt = Math.min(64, now - (R.last || now)); R.last = now;
  ringRead(R, now); const { inn, out, C, links } = R, pick = R.opts.pick(), focus = R.hover || pick || ""; if (!inn.length && !out.length) return;
  if (R.to) { const k = Math.min(1, (now - R.to.t0) / 700), e = 1 - Math.pow(1 - k, 4); R.yaw = R.to.from + (R.to.yaw - R.to.from) * e; if (k >= 1) R.to = null; }
  else if (!R.drag && !still) { if (Math.abs(R.vel) > 0.00002) { R.yaw += R.vel * dt; R.vel *= Math.pow(0.94, dt / 16); } else if (!focus && now - R.idle > 2500) R.yaw += dt * 0.00008; }
  /* who stays lit: the one in hand, and what it's joined to */
  const near = new Set([focus]); if (focus) for (const L of links) if (!L.way) { if (L.a === focus) near.add(L.b); if (L.b === focus) near.add(L.a); }
  const ease = still ? 1 : 1 - Math.pow(0.86, dt / 16), lit = (k) => { const want = !focus || near.has(k) ? 1 : 0.3; R.lit[k] = (R.lit[k] ?? 1) + (want - (R.lit[k] ?? 1)) * ease; return R.lit[k]; };
  R.zoom += ((pick ? 1.05 : 1) - R.zoom) * ease;
  const cw = Math.cos(R.yaw), sw = Math.sin(R.yaw), cp = Math.cos(R.pitch), sp = Math.sin(R.pitch);
  const c = cv.getContext("2d"), W = cv.width, H = cv.height, open = still ? 1 : 1 - Math.pow(1 - Math.min(1, (now - R.born) / 900), 4);
  const cx = W / 2, cy = H * 0.44, u = Math.max(0.82, Math.min(w, h * 1.5) / 420) * dpr, Rr = Math.min(W * 0.4, (H * 0.56 - 34 * u) / Math.max(0.55, sp * 1.24)) * R.zoom / 1.05, f = Rr * 4.2;   // the front name always fits
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, W, H); c.lineCap = "round"; c.lineJoin = "round";
  const P = ([x, y, z]) => { const x1 = x * cw - z * sw, z1 = x * sw + z * cw, y2 = y * cp + z1 * sp, z2 = z1 * cp - y * sp, s = f / (f - z2); return { x: cx + x1 * s, y: cy + y2 * s, z: z2, s }; };
  const r1 = (out.length ? Rr * 0.6 : Rr * 0.88) * open, r2 = Rr * open, lift = Rr * 0.1, floor = Rr * 0.13, at = { "": [0, -lift * 1.2, 0] };
  inn.forEach((n, i) => { const a = ringAng(inn, i, false); at[n.key] = [Math.cos(a) * r1, -lift, Math.sin(a) * r1]; });
  out.forEach((n, i) => { const a = ringAng(out, i, true); at[n.key] = [Math.cos(a) * r2, 0, Math.sin(a) * r2]; });
  const pos = Object.fromEntries(Object.entries(at).map(([k, v]) => [k, P(v)]));
  /* the floor: three rings and a soft pool of light under LABS */
  const F = P([0, floor, 0]); c.save(); c.translate(F.x, F.y); c.scale(1, Math.max(0.2, sp)); const g0 = c.createRadialGradient(0, 0, 0, 0, 0, Rr); g0.addColorStop(0, C.tx); g0.addColorStop(1, "transparent"); c.globalAlpha = 0.06; c.fillStyle = g0; c.beginPath(); c.arc(0, 0, Rr, 0, 7); c.fill(); c.restore();
  const orbit = (r, a) => { c.globalAlpha = a; c.strokeStyle = C.line; c.lineWidth = dpr; c.beginPath(); for (let k = 0; k <= 72; k++) { const t = (k / 72) * RTAU, p = P([Math.cos(t) * r, floor, Math.sin(t) * r]); k ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y); } c.stroke(); };
  orbit(r1 * 0.5, 0.35); orbit(r1, 0.6); if (out.length) orbit(r2, 0.6);
  /* a connection: an arc between two nodes. The journey follows its ring; the rest rise a little and land */
  const arc = (L) => { const A = at[L.a], B = at[L.b]; if (L.way) { const a = Math.atan2(A[2], A[0]); let d = Math.atan2(B[2], B[0]) - a; if (d < 0) d += RTAU; return (t) => P([Math.cos(a + d * t) * r1, -lift, Math.sin(a + d * t) * r1]); }
    const up = Math.hypot(A[0] - B[0], A[2] - B[2]) * 0.16; return (t) => P([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - Math.sin(t * Math.PI) * up, A[2] + (B[2] - A[2]) * t]); };
  links.forEach((L, i) => {
    const on = focus && !L.way && (L.a === focus || L.b === focus), dim = Math.min(lit(L.a), lit(L.b)), warn = L.st === "warn", Q = arc(L), N = 18, pts = Array.from({ length: N + 1 }, (_, k) => Q(k / N));
    const base = L.st === "off" ? 0.5 : on ? 0.9 : L.way ? 0.75 : L.side ? 0.3 : 0.55;
    c.globalAlpha = base * (on ? 1 : dim) * open; c.strokeStyle = warn ? C.warn : on || L.way ? C.tx : C.line; c.lineWidth = (on ? 1.8 : L.way ? 1.6 : 1.2) * dpr; c.setLineDash(L.st === "off" ? [2 * dpr, 5 * dpr] : []);
    c.beginPath(); pts.forEach((p, k) => (k ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke(); c.setLineDash([]);
    if (still || L.st === "off" || (L.side && !on && focus)) return;
    /* the traffic: a point of light with a tail */
    const back = !L.way && (R.all[L.a] || {}).out, t0 = (now * (L.way ? 0.00022 : 0.00026) + i * 0.173) % 1;
    for (let k = 0; k < 7; k++) { const t = t0 - k * 0.022; if (t < 0) break; const p = Q(back ? 1 - t : t); c.globalAlpha = Math.sin(t0 * Math.PI) * (1 - k / 7) * (on ? 1 : dim) * (L.side && !on ? 0.5 : 1) * open; c.fillStyle = warn ? C.warn : C.on; c.beginPath(); c.arc(p.x, p.y, (2.1 - k * 0.24) * dpr * p.s, 0, 7); c.fill(); }
  });
  /* the nodes, back to front, each with its shadow on the floor */
  const font = (wgt, px) => `${wgt} ${Math.round(px)}px Helvetica, Arial, sans-serif`, names = [];
  const shade = (p, r, a) => { const g = c.createRadialGradient(p.x - r * 0.35, p.y - r * 0.45, r * 0.1, p.x, p.y, r * 1.05); g.addColorStop(0, "transparent"); g.addColorStop(1, C.tx); c.globalAlpha = a; c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fill(); };
  const draw = [{ key: "" }, ...inn.map((n) => ({ key: n.key, n, big: true })), ...out.map((n) => ({ key: n.key, n }))].map((d) => ({ ...d, p: pos[d.key] })).sort((a, b) => a.p.z - b.p.z);
  R.hit = []; c.textAlign = "center"; c.textBaseline = "middle";
  for (const { key, n, big, p } of draw) {
    const core = !key, grow = key && focus === key ? 1.14 : 1, r = (core ? 27 : big ? 17 : 10.5) * u * p.s * grow, L = core ? 1 : lit(key), depth = core ? 1 : Math.max(0.55, Math.min(1, 0.82 + p.z / (Rr * 2))), a = L * depth * open, st = core ? "on" : n.state, sel = key && pick === key;
    const s = P([at[key][0], floor, at[key][2]]); c.globalAlpha = (core ? 0.05 : 0.07) * a; c.fillStyle = C.tx; c.beginPath(); c.ellipse(s.x, s.y, r * 0.9, r * 0.9 * Math.max(0.2, sp), 0, 0, 7); c.fill();
    c.globalAlpha = open; c.fillStyle = core ? C.on : sel ? C.tx : C.card; c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fill();   // solid first: a line never shows through a node
    shade(p, r, (core ? 0.16 : 0.1) * a);
    if (!core) { c.globalAlpha = a; c.lineWidth = (st === "warn" ? 2 : 1.25) * dpr; c.strokeStyle = sel ? C.tx : st === "warn" ? C.warn : focus === key ? C.tx : C.line; if (st === "off") c.setLineDash([2 * dpr, 3 * dpr]); c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.stroke(); c.setLineDash([]); }
    if (core) { c.globalAlpha = open; c.fillStyle = C.onAcc; c.font = font(700, r * 0.48); c.fillText(R.opts.center || "LABS", p.x, p.y); continue; }
    const v = big && n.value != null ? String(n.value) : n.name.slice(0, 1).toUpperCase();
    c.globalAlpha = st === "off" ? a * 0.7 : a; c.fillStyle = sel ? C.card : st === "off" ? C.dim : C.tx; c.font = font(600, r * (v.length > 4 ? 0.52 : v.length > 3 ? 0.62 : big ? 0.78 : 0.95)); c.fillText(v, p.x, p.y + r * 0.05);
    /* the state light, on its shoulder */
    if (st !== "off") { const q = r * 0.72, d = (big ? 4.4 : 3.4) * u * p.s; c.globalAlpha = open; c.fillStyle = C.card; c.beginPath(); c.arc(p.x + q, p.y - q, d * 1.5, 0, 7); c.fill(); c.globalAlpha = a; c.fillStyle = C[st] || C.on; c.beginPath(); c.arc(p.x + q, p.y - q, d, 0, 7); c.fill(); }
    R.hit.push({ key, x: p.x / dpr, y: p.y / dpr, r: r / dpr, z: p.z });
    names.push({ key, n, big, p, r, a, rank: (focus === key ? 1e6 : near.has(key) && focus ? 1e5 : 0) + (st === "warn" ? 5e4 : 0) + (big ? 1e4 : 0) + p.z / Rr });
  }
  /* the names: the one in hand first, then the ones in front; one that would sit on another waits */
  const m0 = pos[""], q0 = 27 * u * m0.s, taken = [[m0.x - q0, m0.y - q0, m0.x + q0, m0.y + q0]];   // never on LABS either
  for (const { key, n, big, p, r, a } of names.sort((x, y) => y.rank - x.rank)) {
    const px = Math.max(10.5 * dpr, (big ? 11.5 : 10.5) * u * Math.min(1.08, p.s)); c.font = font(focus === key ? 700 : big ? 600 : 500, px);
    const tw = c.measureText(n.name).width, x = Math.max(tw / 2 + 3 * dpr, Math.min(W - tw / 2 - 3 * dpr, p.x)), y = p.y + r + px * 0.85, b = [x - tw / 2 - 3 * dpr, y - px * 0.6, x + tw / 2 + 3 * dpr, y + px * 0.6];
    const over = (o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1];
    if (focus !== key && (taken.some(over) || names.some((o) => o.key !== key && over([o.p.x - o.r, o.p.y - o.r, o.p.x + o.r, o.p.y + o.r])))) continue;
    taken.push(b); c.globalAlpha = Math.min(1, a * 1.1); c.lineWidth = 3.5 * dpr; c.strokeStyle = C.card; c.strokeText(n.name, x, y); c.fillStyle = n.state === "off" ? C.dim : C.tx; c.fillText(n.name, x, y);
  }
  c.globalAlpha = 1;
}
