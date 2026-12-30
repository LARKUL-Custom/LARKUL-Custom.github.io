// 0.63.85: Measure tool (Ayden 2026-11-26: "click once and that first connection can and will auto connect to hotspots like
// corners of cabs or other stuff but it doesnt need to connect ... really soft connect, then the second one is the same thing
// but it finishes the connection so i can see that dimension").
// Works in the plan and the elevation. Each click softly snaps to the nearest corner (cabinets, walls, tops, appliances,
// fronts, shapes, other dimensions' ends), else an edge's middle, else a point on an edge, else lands where you clicked.
// The second click finishes the dimension; it stays drawn (saved with the room) and prints with the drawing.
// Nearly level or plumb (within 10°) it measures straight across or up; Shift always measures straight; else the true length.
// Saved as room.mdims[] = { id, v: 'plan' | 'elev', wall, side, a: {x, y}, b: {x, y}, k: 'h' | 'v' | 'a' } in drawing units.
'use strict';

const MD_R = { corner: 13, mid: 9, edge: 7 }; // snap reach in screen pixels
const mdRoom = () => S.rooms.find(r => r.id === S.roomId) || S.rooms[0];
const mdSvg = () => document.getElementById(ui.viewMode === 'elev' ? 'elev' : 'plan');
const mdView = () => (ui.viewMode === 'elev' ? 'elev' : 'plan');
function mdOn() { return !!ui.mdim && (ui.viewMode === 'plan' || ui.viewMode === 'elev'); }

// The dimensions belonging to the drawing being shown (or printed).
function mdList(v, w, side) {
  const r = mdRoom(); return ((r && r.mdims) || []).filter(d => d.v === v && (v === 'plan' || (d.wall === w && d.side === side)));
}
function mdKind(a, b, straight) {
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
  if (straight) return dx >= dy ? 'h' : 'v';
  const ang = Math.atan2(Math.min(dx, dy), Math.max(dx, dy)) * 180 / Math.PI;
  return ang < 10 ? (dx >= dy ? 'h' : 'v') : 'a';
}
function mdLen(d) { return d.k === 'h' ? Math.abs(d.b.x - d.a.x) : d.k === 'v' ? Math.abs(d.b.y - d.a.y) : Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y); }

// One dimension drawn: line with end ticks, an extension line to the second point when measured straight, the length on it.
// 0.64.750 (Ayden 2026-12-29, "drag that dimension value away from the drawing ... bring it straight out"): d.o pulls the
// dimension line straight out from the two points it measures, by d.o drawing units along the line's normal (mdNorm), with
// an extension line from each point out to it, like Mozaik. No d.o = on the points, drawn exactly as before.
function mdNorm(d) {
  if (d.k === 'h') return { x: 0, y: 1 };
  if (d.k === 'v') return { x: 1, y: 0 };
  const L = Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y) || 1; return { x: -(d.b.y - d.a.y) / L, y: (d.b.x - d.a.x) / L };
}
// How far out a point is from where the dimension starts, along mdNorm (screen point -> offset for the pull and the drag).
function mdOffAt(d, p) { const n = mdNorm(d); return (p.x - d.a.x) * n.x + (p.y - d.a.y) * n.y; }
function mdSVG(d, px, opts = {}) {
  const { a, b } = d; let p1 = a, p2 = b, ext = '';
  if (d.o) {
    // Pulled out: the line sits d.o out from the first point; each point gets an extension line out to it, starting a
    // little off the drawing and running a little past the line.
    const n = mdNorm(d), o = d.o;
    if (d.k === 'h') { p1 = { x: a.x, y: a.y + o }; p2 = { x: b.x, y: a.y + o }; }
    else if (d.k === 'v') { p1 = { x: a.x + o, y: a.y }; p2 = { x: a.x + o, y: b.y }; }
    else { p1 = { x: a.x + n.x * o, y: a.y + n.y * o }; p2 = { x: b.x + n.x * o, y: b.y + n.y * o }; }
    const xl = (q, p) => {
      const L = Math.hypot(p.x - q.x, p.y - q.y); if (L < 0.01) return '';
      const vx = (p.x - q.x) / L, vy = (p.y - q.y) / L, g = Math.min(3 * px, L / 2), over = 3 * px;
      return `M${q.x + vx * g} ${q.y + vy * g}L${p.x + vx * over} ${p.y + vy * over}`;
    };
    ext = xl(a, p1) + xl(b, p2);
  }
  else if (d.k === 'h') { p2 = { x: b.x, y: a.y }; if (Math.abs(b.y - a.y) > 0.01) ext = `M${b.x} ${b.y}L${p2.x} ${p2.y}`; }
  else if (d.k === 'v') { p2 = { x: a.x, y: b.y }; if (Math.abs(b.x - a.x) > 0.01) ext = `M${b.x} ${b.y}L${p2.x} ${p2.y}`; }
  const L = Math.hypot(p2.x - p1.x, p2.y - p1.y); if (L < 1e-6) return '';
  const ux = (p2.x - p1.x) / L, uy = (p2.y - p1.y) / L, nx = -uy, ny = ux, t = 5 * px;
  // Architect's ticks: a short bar across each end and a slash through it.
  const tick = p => `M${p.x + nx * t} ${p.y + ny * t}L${p.x - nx * t} ${p.y - ny * t}M${p.x + (ux + nx) * t * 0.7} ${p.y + (uy + ny) * t * 0.7}L${p.x - (ux + nx) * t * 0.7} ${p.y - (uy + ny) * t * 0.7}`;
  let ang = Math.atan2(uy, ux) * 180 / Math.PI; if (ang > 90 || ang <= -90) ang += 180;
  // The text sits on the side of the line that is up on screen (left for a plumb line).
  let sx = nx, sy = ny; if (sy > 1e-6 || (Math.abs(sy) <= 1e-6 && sx > 0)) { sx = -sx; sy = -sy; }
  const fs = (opts.fs || 12) * px, m = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }, tx = m.x + sx * 4 * px, ty = m.y + sy * 4 * px;
  const del = opts.del ? `<g class="md-del" data-mdel="${esc(d.id)}" transform="translate(${m.x - sx * 9 * px} ${m.y - sy * 9 * px})"><title>Delete this dimension</title><circle r="${7 * px}"/><path class="nss" d="M${-3 * px} ${-3 * px}L${3 * px} ${3 * px}M${3 * px} ${-3 * px}L${-3 * px} ${3 * px}"/></g>` : '';
  // On screen (never on paper) a wide see-through band along the line and the number are the handle that drags it out.
  const grab = opts.drag ? ` data-mdrag="${esc(d.id)}" data-k="${d.k}"` : '', band = opts.drag ? `<path class="md-hit" fill="none" d="M${p1.x} ${p1.y}L${p2.x} ${p2.y}"><title>Drag to pull this dimension out from the drawing</title></path>` : '';
  return `<g class="mdim${opts.live ? ' live' : ''}"${grab}>${band}<path class="nss" d="M${p1.x} ${p1.y}L${p2.x} ${p2.y}${tick(p1)}${tick(p2)}"/>${ext ? `<path class="${d.o ? 'md-xl' : 'md-ext'} nss" d="${ext}"/>` : ''}`
    + `<text x="${tx}" y="${ty}" font-size="${fs}" text-anchor="middle" dominant-baseline="text-after-edge" transform="rotate(${ang} ${tx} ${ty})">${fmtLen(mdLen(d))}</text>${del}</g>`;
}
// The saved dimensions for renderPlan / renderElev (screen and paper). The × to delete one shows while the tool is on.
function mdimSVG(v, px, w, side) {
  const del = mdOn() && !ui.printing && !(ui.mdim && ui.mdim.a);
  // 0.64.750: a saved dimension can be dragged out any time the drawing is on screen (not while a measurement is half done).
  const drag = !ui.printing && !(ui.mdim && ui.mdim.a);
  const s = mdList(v, w, side).map(d => mdSVG(d, px, { del, drag })).join('');
  return s ? `<g class="mdims"${del || drag ? '' : ' pointer-events="none"'}>${s}</g>` : '';
}

/* ----- Hotspots, read off what is drawn, so anything on the drawing can be snapped to ----- */
let mdHot = null; // { svg, pts: [{x, y}], segs: [[a, b]] } in drawing units; cleared on every redraw
const MD_SKIP = '.ghost,.guide,.handle,.ev-halo,.ev-sel,.ev-drop,.g-minor,.g-major,.mdims,.md-live,[data-rz],.lbl,.dimtxt,.lbl-m,.cab-lbls,.house-plan,.ev-ceilgap';
function mdimAfter(svg) {
  mdHot = null;
  if (!svg || !mdOn()) return;
  let g = svg.querySelector(':scope > g.md-live');
  if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'md-live'); g.setAttribute('pointer-events', 'none'); }
  svg.appendChild(g);
  mdLive();
}
function mdCollect(svg) {
  if (mdHot && mdHot.svg === svg) return mdHot;
  const pts = [], segs = [], inv = svg.getScreenCTM() && svg.getScreenCTM().inverse();
  if (!inv) return { svg, pts, segs };
  svg.querySelectorAll('rect,polygon,polyline,line').forEach(el => {
    if (el.closest('defs,pattern,clipPath,mask,symbol,title') || el.closest(MD_SKIP)) return;
    if (el.getAttribute('fill') && /^url\(#(gmin|gmaj)\)/.test(el.getAttribute('fill'))) return;
    const m = el.getScreenCTM(); if (!m) return;
    const M = inv.multiply(m), P = (x, y) => ({ x: M.a * x + M.c * y + M.e, y: M.b * x + M.d * y + M.f });
    let q = [], closed = true;
    if (el.localName === 'rect') {
      const x = +el.getAttribute('x') || 0, y = +el.getAttribute('y') || 0, w = +el.getAttribute('width') || 0, h = +el.getAttribute('height') || 0;
      if (!(w > 0 && h > 0)) return; q = [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)];
    } else if (el.localName === 'line') {
      closed = false; q = [P(+el.getAttribute('x1') || 0, +el.getAttribute('y1') || 0), P(+el.getAttribute('x2') || 0, +el.getAttribute('y2') || 0)];
    } else {
      closed = el.localName === 'polygon';
      q = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number).reduce((o, v, i, arr) => (i % 2 ? o : o.concat([P(v, arr[i + 1])])), []).filter(p => isFinite(p.x) && isFinite(p.y));
    }
    if (!q.length) return;
    pts.push(...q);
    for (let i = 0; i < q.length - (closed ? 0 : 1); i++) segs.push([q[i], q[(i + 1) % q.length]]);
  });
  // The ends of dimensions already drawn here, so they chain.
  const w = ui.elevWall && typeof wall === 'function' && wall(ui.elevWall);
  mdList(mdView(), w && w.id, w && elevSide(w)).forEach(d => { pts.push(d.a, d.b); });
  mdHot = { svg, pts, segs };
  return mdHot;
}
// Where a click at screen point (cx, cy) lands: { x, y (drawing units), how: 'corner' | 'mid' | 'edge' | 'free' }.
function mdSnap(svg, cx, cy) {
  const ctm = svg.getScreenCTM(); if (!ctm) return null;
  const S2 = p => ({ x: ctm.a * p.x + ctm.c * p.y + ctm.e, y: ctm.b * p.x + ctm.d * p.y + ctm.f });
  const inv = ctm.inverse(), free = { x: inv.a * cx + inv.c * cy + inv.e, y: inv.b * cx + inv.d * cy + inv.f, how: 'free' };
  const H = mdCollect(svg);
  let best = null, bd = MD_R.corner;
  H.pts.forEach(p => { const s = S2(p), d = Math.hypot(s.x - cx, s.y - cy); if (d < bd) { bd = d; best = p; } });
  if (best) return { x: best.x, y: best.y, how: 'corner' };
  bd = MD_R.mid;
  H.segs.forEach(([a, b]) => { const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, s = S2(m), d = Math.hypot(s.x - cx, s.y - cy); if (d < bd) { bd = d; best = m; } });
  if (best) return { x: best.x, y: best.y, how: 'mid' };
  bd = MD_R.edge;
  H.segs.forEach(([a, b]) => {
    const sa = S2(a), sb = S2(b), vx = sb.x - sa.x, vy = sb.y - sa.y, l2 = vx * vx + vy * vy; if (l2 < 1) return;
    const t = Math.max(0, Math.min(1, ((cx - sa.x) * vx + (cy - sa.y) * vy) / l2)), d = Math.hypot(sa.x + vx * t - cx, sa.y + vy * t - cy);
    if (d < bd) { bd = d; best = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
  });
  if (best) return { x: best.x, y: best.y, how: 'edge' };
  return free;
}
const mdPx = () => (ui.viewMode === 'elev' ? ui.elevPx : ui.px) || 1;
// The drawing point under a screen point, without snapping.
function mdWorld(svg, cx, cy) { const m = svg.getScreenCTM(); if (!m) return null; const i = m.inverse(); return { x: i.a * cx + i.c * cy + i.e, y: i.b * cx + i.d * cy + i.f }; }
// 0.64.750: how far a dimension is pulled out for a pointer at drawing point p: straight out only (along mdNorm), to the
// nearest 1/16. Within 6 px of the points it stays on them; within 8 px of another dimension's line it lines up with it.
function mdPullTo(d, p) {
  const px = mdPx(); let o = mdOffAt(d, p);
  if (Math.abs(o) < 6 * px) return 0;
  if (d.k !== 'a') {
    const ax = d.k === 'h' ? 'y' : 'x', at = d.a[ax] + o; let best = null, bd = 8 * px;
    mdList(mdView(), d.wall, d.side).forEach(q => {
      if (q.id === d.id || q.k !== d.k) return; const line = q.a[ax] + (q.o || 0), dd = Math.abs(line - at); if (dd < bd) { bd = dd; best = line; }
    });
    if (best != null) return r3(best - d.a[ax]);
  }
  return Math.round(o * 16) / 16;
}
// The snap marker under the pointer, after the first click the dimension it would make, and after the second the
// dimension being pulled out.
function mdLive() {
  const svg = mdSvg(), g = svg && svg.querySelector(':scope > g.md-live'); if (!g) return;
  const px = mdPx(), M = ui.mdim || {}, at = M.at, a = M.a; let s = '';
  if (a && M.b) { g.innerHTML = mdSVG({ a, b: M.b, k: M.k, o: M.o || 0 }, px, { live: true }); return; }
  if (a) s += `<circle class="md-pt nss" cx="${a.x}" cy="${a.y}" r="${3.5 * px}"/>`;
  if (a && at) s += mdSVG({ a, b: at, k: mdKind(a, at, M.shift) }, px, { live: true });
  if (at) {
    const r = 6 * px;
    if (at.how === 'corner') s += `<circle class="md-snap nss" cx="${at.x}" cy="${at.y}" r="${r}"/>`;
    else if (at.how === 'mid') s += `<path class="md-snap nss" d="M${at.x} ${at.y - r}L${at.x + r} ${at.y + r * 0.7}L${at.x - r} ${at.y + r * 0.7}Z"/>`;
    else if (at.how === 'edge') s += `<rect class="md-snap nss" x="${at.x - r * 0.7}" y="${at.y - r * 0.7}" width="${r * 1.4}" height="${r * 1.4}"/>`;
    else s += `<path class="md-free nss" d="M${at.x - r} ${at.y}H${at.x + r}M${at.x} ${at.y - r}V${at.y + r}"/>`;
  }
  g.innerHTML = s;
}
function mdRedraw() { if (ui.viewMode === 'elev') renderElev(); else renderPlan(); mdHint(); }
function mdHint() {
  const msg = !mdOn() ? '' : ui.mdim.b ? 'Move out from the drawing to pull the dimension straight out, then click to place it. <b>Right-click</b> or <b>Esc</b> cancels it.'
    : ui.mdim.a ? 'Click the second point. <b>Shift</b> measures straight across or up. <b>Right-click</b> or <b>Esc</b> cancels it.'
    : 'Click the first point. It snaps to corners and edges near the pointer, or lands anywhere. Drag a dimension to pull it out, click its <b>×</b> to delete it. <b>Right-click</b>, <b>Esc</b> or <button class="btn sm" data-act="v-mdim">Done</button>';
  let h = document.getElementById('mdimhint');
  const card = document.getElementById(ui.viewMode === 'elev' ? 'elev-card' : 'plan-card');
  if (!msg) { if (h) h.hidden = true; return; }
  if (!h) { h = document.createElement('div'); h.id = 'mdimhint'; h.className = 'mdimhint'; }
  if (card && h.parentNode !== card) card.appendChild(h);
  if (h._m !== msg) { h.innerHTML = msg; h._m = msg; }
  h.hidden = false;
}
function mdStart() {
  // 0.63.96: D is a Walk key (step right) and the 3D view has no Measure, so the tool only starts from the plan or elevation
  // (Ayden 2026-11-26: walking kept throwing him out of Walk into the plan with Measure on).
  if (ui.viewMode === '3d' || (typeof WALK !== 'undefined' && WALK.on)) return;
  if (typeof stopDrawing === 'function') stopDrawing();
  ui.chainDim = null;
  ui.mdim = { a: null, at: null, shift: false };
  render(); mdHint();
}
function mdStop() { ui.mdim = null; mdHot = null; render(); mdHint(); }
// Right-click or Esc: a dimension being made is dropped; with none started the tool stops.
function mdBack() { if (ui.mdim.a) { ui.mdim.a = null; ui.mdim.b = null; ui.mdim.o = 0; mdRedraw(); } else mdStop(); }

// A click of the tool at screen point (cx, cy): first point, second point (the length is set), then where it is pulled out to.
function mdClick(svg, cx, cy, shift) {
  const M = ui.mdim;
  if (M.b) {
    const d = { id: uid('md'), v: mdView(), a: { x: r3(M.a.x), y: r3(M.a.y) }, b: { x: r3(M.b.x), y: r3(M.b.y) }, k: M.k };
    if (M.o) d.o = r3(M.o);
    M.a = null; M.b = null; M.o = 0;
    if (d.v === 'elev') { const w = wall(ui.elevWall); if (!w) { mdRedraw(); return; } d.wall = w.id; d.side = elevSide(w); }
    mutate(() => { const r = mdRoom(); r.mdims = r.mdims || []; r.mdims.push(d); });
    mdHint(); return;
  }
  const p = mdSnap(svg, cx, cy); if (!p) return;
  if (!M.a) { M.a = { x: p.x, y: p.y }; M.at = p; mdLive(); mdHint(); mdRedraw(); return; }
  const b = { x: p.x, y: p.y }, k = mdKind(M.a, b, shift);
  if (mdLen({ a: M.a, b, k }) < 1 / 64) { M.a = null; mdRedraw(); return; }
  // 0.64.750: the length is set; the next click places it, pulled straight out as far as the pointer has moved.
  M.b = b; M.k = k; M.o = 0; M.at = null; mdLive(); mdHint();
}

// 0.64.750: dragging a saved dimension (its line or number) pulls it straight out or back in. A press that doesn't move is a
// plain click (with the tool on, a point there).
let mdDrag = null;
function mdDragStart(e, g) {
  const d = mdList(mdView(), ...mdWallSide()).find(q => q.id === g.dataset.mdrag); if (!d) return false;
  const svg = e.currentTarget; try { svg.setPointerCapture(e.pointerId); } catch (_) {}
  mdDrag = { id: d.id, svg, g, sx: e.clientX, sy: e.clientY, shift: e.shiftKey, o0: d.o || 0, o: d.o || 0, moved: false };
  return true;
}
function mdWallSide() { const w = ui.viewMode === 'elev' && ui.elevWall && typeof wall === 'function' && wall(ui.elevWall); return w ? [w.id, elevSide(w)] : [undefined, undefined]; }
function mdDragMove(e) {
  const D = mdDrag; if (!D) return;
  if (!D.moved && Math.hypot(e.clientX - D.sx, e.clientY - D.sy) < 4) return;
  D.moved = true;
  const d = mdList(mdView(), ...mdWallSide()).find(q => q.id === D.id), p = mdWorld(D.svg, e.clientX, e.clientY); if (!d || !p) return;
  D.o = mdPullTo(d, p);
  const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  tmp.innerHTML = mdSVG({ ...d, o: D.o }, mdPx(), { del: false, drag: true });
  const n = tmp.firstElementChild; if (n && D.g.isConnected) { n.classList.add('dragging'); D.g.replaceWith(n); D.g = n; }
}
function mdDragEnd(e) {
  const D = mdDrag; if (!D) return; mdDrag = null;
  try { D.svg.releasePointerCapture(e.pointerId); } catch (_) {}
  if (!D.moved) { if (mdOn() && !ui.mdim.a) mdClick(D.svg, D.sx, D.sy, D.shift); return; }
  if (D.o === D.o0) { mdRedraw(); return; }
  mutate(() => { const d = (mdRoom().mdims || []).find(q => q.id === D.id); if (d) { if (D.o) d.o = r3(D.o); else delete d.o; } });
  mdHint();
}

function mdDown(e) {
  const svg = e.currentTarget, busy = (typeof drawingNow === 'function' && drawingNow()) || ui.chainDim || ui.placing;
  if (e.pointerType === 'touch' && !e.isPrimary) return;
  // Starting another drawing tool (walls, placing, chain) hands the clicks back to it.
  if (busy) { if (ui.mdim) { ui.mdim = null; mdHint(); } return; }
  if (e.button !== 0) return; // middle button still pans; right-click is mdRight's
  const del = e.target.closest && e.target.closest('[data-mdel]');
  if (del && mdOn() && !ui.mdim.a) { e.stopImmediatePropagation(); e.preventDefault(); const id = del.dataset.mdel; mutate(() => { const r = mdRoom(); r.mdims = (r.mdims || []).filter(d => d.id !== id); }); mdHint(); return; }
  const g = e.target.closest && e.target.closest('[data-mdrag]');
  if (g && !(ui.mdim && ui.mdim.a) && mdDragStart(e, g)) { e.stopImmediatePropagation(); e.preventDefault(); return; }
  if (!mdOn()) return;
  e.stopImmediatePropagation(); e.preventDefault();
  mdClick(svg, e.clientX, e.clientY, e.shiftKey);
}
function mdMove(e) {
  if (mdDrag) { mdDragMove(e); return; }
  if (!mdOn()) return;
  const svg = e.currentTarget, M = ui.mdim;
  if (M.b) { const p = mdWorld(svg, e.clientX, e.clientY); if (p) { M.o = mdPullTo({ a: M.a, b: M.b, k: M.k, v: mdView(), wall: mdWallSide()[0], side: mdWallSide()[1] }, p); mdLive(); } return; }
  const p = mdSnap(svg, e.clientX, e.clientY); if (!p) return;
  M.at = p; M.shift = e.shiftKey; mdLive();
}
// 0.64.750 (Ayden 2026-12-29, "needs to cancel with a right click"): a right-click anywhere on the plan or elevation card
// (cabinet numbers, labels and the hint over the drawing included, not just the drawing itself) is the tool's, on the
// window before any other handler: it drops the dimension being made, or stops the tool.
function mdRightHere(e) {
  if (!mdOn() || e.button !== 2) return false;
  if ((typeof drawingNow === 'function' && drawingNow()) || ui.chainDim) return false;
  return !!(e.target.closest && e.target.closest('#plan-card,#elev-card'));
}
(function mdInit() {
  const hook = () => {
    ['plan', 'elev'].forEach(id => {
      const svg = document.getElementById(id); if (!svg || svg._md) return; svg._md = true;
      svg.addEventListener('pointerdown', mdDown, true);
      svg.addEventListener('pointermove', mdMove);
      svg.addEventListener('pointerup', mdDragEnd, true);
      svg.addEventListener('pointercancel', e => { if (mdDrag) { mdDrag = null; mdRedraw(); } });
      svg.addEventListener('pointerleave', () => { if (mdOn() && ui.mdim.at) { ui.mdim.at = null; mdLive(); } });
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
  window.addEventListener('pointerdown', e => { if (mdRightHere(e)) { e.stopImmediatePropagation(); e.preventDefault(); mdBack(); } }, true);
  window.addEventListener('contextmenu', e => { if (typeof ui !== 'undefined' && ui.mdim && e.target.closest && e.target.closest('#plan-card,#elev-card')) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  window.addEventListener('keydown', e => {
    if (typeof ui === 'undefined') return;
    const typing = e.target && e.target.closest && e.target.closest('input,textarea,select,[contenteditable],dialog,.qe');
    if (mdOn() && e.key === 'Escape') { e.stopImmediatePropagation(); mdBack(); return; }
    if (mdOn() && e.key === 'Shift' && ui.mdim.a && !ui.mdim.b) { ui.mdim.shift = true; mdLive(); }
    if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'd' || e.key === 'D') && ui.tab === 'room' && !ui.quick && (ui.viewMode === 'plan' || ui.viewMode === 'elev') && !(typeof WALK !== 'undefined' && WALK.on)) { e.preventDefault(); if (ui.mdim) mdStop(); else mdStart(); }
  }, true);
  window.addEventListener('keyup', e => { if (typeof ui !== 'undefined' && mdOn() && e.key === 'Shift' && !ui.mdim.b) { ui.mdim.shift = false; mdLive(); } });
})();
// The toolbar button, beside Cabinet and Door in the Dimensions group.
function mdBtn() { return ui.viewMode === '3d' ? '' : `<button data-act="v-mdim" aria-pressed="${mdOn()}" title="Measure: click two points to add a dimension (D). Each click snaps to nearby corners and edges.">${mdOn() ? 'Done' : 'Measure'}</button>`; }
const vActMd = vAct;
vAct = function (a, id) {
  if (a === 'v-mdim') { if (ui.mdim) mdStop(); else mdStart(); return true; }
  return vActMd(a, id);
};
