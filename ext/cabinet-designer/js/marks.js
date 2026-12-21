// Marks: box what's wrong and say why (0.64.486, Ayden 2026-12-16).
//
// "our mark tool for flagging things really sucks, wish i could just click it and select a portion or something and add a
// comment to tell it what went wrong". The Mark a miss button (top bar) now works on the drawing itself: click it, drag a
// box round what is wrong in the plan, an elevation or the 3D view (a plain click marks the spot), and write what went
// wrong. Each mark keeps:
//   - a picture: the box with some room round it (red outline) and the whole view, so anyone can see what was meant;
//   - where it was: the room, the view, the camera (3D), the plan window, or the wall and its zoom (elevation), so Show
//     brings the same view back with the box on it;
//   - what was in the box: the cabinets, appliances, windows, shapes and walls (with label, size, wall and spot), and in
//     3D the parts you could see (door 2, end panel, countertop, molding run...);
//   - the comment and a reason (the same reasons Bid Reader learns from), and any changes you made since the job came in
//     that touch what is in the box (ticked for you; the rest can be ticked too).
// Marks are saved with the job (S.job.marks, so the .cdjob.json carries them) and, in the hub, written to the job's
// Plans & Job › Marks folder as marks.json plus the pictures, so a Claude thread can read and fix them. They also go into
// For Bid Reader › misses.json like before, so Bid Reader still learns from every mark. The Marks list (from the box bar
// or the comment card) shows them all with their pictures: Show, Fixed / Open again, Delete, and Copy for Claude.
'use strict';
const MARK_DIR = 'Marks';
const MK = { on: false, drag: null, pend: null, mode: 'closed', filter: 'open', busy: false, err: '' };

const markPane = () => ui.viewMode === '3d' ? $('#room3d-card') : ui.viewMode === 'elev' ? $('#elev-card') : $('#plan-card');
const markViewName = v => v === '3d' ? '3D' : v === 'elev' ? 'Elevation' : 'Plan';
const marksOf = () => (S && S.job && S.job.marks) || [];
const markOpenN = () => marksOf().filter(m => m.status !== 'fixed').length;

// The top bar button shows how many marks are still open.
function markBadge() {
  const b = document.querySelector('.hdr-actions [data-act="ms-open"]'); if (!b) return;
  let s = b.querySelector('.mk-n'); const n = S && S.job ? markOpenN() : 0;
  if (!n) { if (s) s.remove(); return; }
  if (!s) { s = document.createElement('span'); s.className = 'mk-n'; b.appendChild(s); }
  s.textContent = n;
}

/* ---------- Mark mode: a box over the view ---------- */
function markStart() {
  if (!S || !S.job) return;
  if (typeof missEnsureBase === 'function') missEnsureBase();
  if (ui.tab !== 'room') { goTab('room'); return void requestAnimationFrame(() => requestAnimationFrame(markStart)); }
  if (ui.viewMode === '3d' && !(roomViewer && roomViewer.ok)) return flash('The 3D view is not ready yet');
  MK.on = true; MK.drag = null; markOverlay();
}
function markStop() { MK.on = false; MK.drag = null; markOverlay(); }
function markOverlay() {
  let ov = $('#markov');
  if (!MK.on) { if (ov) ov.remove(); return; }
  const pane = markPane(); if (!pane) return markStop();
  if (!ov) {
    ov = document.createElement('div'); ov.id = 'markov'; ov.className = 'markov'; document.body.appendChild(ov);
    ov.addEventListener('pointerdown', markDown); ov.addEventListener('pointermove', markMove); ov.addEventListener('pointerup', markUp);
    ov.addEventListener('contextmenu', e => { e.preventDefault(); markStop(); });
  }
  const r = pane.getBoundingClientRect();
  Object.assign(ov.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  const n = marksOf().length;
  ov.innerHTML = `<div class="mk-bar">${icon('edit')}<span>Drag a box round what's wrong in this ${markViewName(ui.viewMode).toLowerCase()} view (or click a spot). Esc stops.</span>
    ${n ? `<button class="btn sm" data-act="mk-list">Marks (${n})</button>` : ''}<button class="btn sm" data-act="mk-stop">Cancel</button></div><div class="mk-box" hidden></div>`;
}
function markDown(e) {
  if (e.button !== 0 || e.target.closest('.mk-bar')) return;
  e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
  MK.drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY };
}
function markMove(e) {
  const d = MK.drag; if (!d) return;
  d.x1 = e.clientX; d.y1 = e.clientY;
  const ov = $('#markov'), b = ov && ov.querySelector('.mk-box'); if (!b) return;
  const r = ov.getBoundingClientRect();
  Object.assign(b.style, { left: Math.min(d.x0, d.x1) - r.left + 'px', top: Math.min(d.y0, d.y1) - r.top + 'px', width: Math.abs(d.x1 - d.x0) + 'px', height: Math.abs(d.y1 - d.y0) + 'px' });
  b.hidden = false;
}
function markUp(e) {
  const d = MK.drag; if (!d) return; MK.drag = null;
  const pr = markPane().getBoundingClientRect();
  let box = { x: Math.min(d.x0, d.x1), y: Math.min(d.y0, d.y1), w: Math.abs(d.x1 - d.x0), h: Math.abs(d.y1 - d.y0) };
  // A click (or a tiny drag) marks the spot: a box about an inch and a half across round it.
  if (box.w < 10 && box.h < 10) box = { x: d.x1 - 45, y: d.y1 - 45, w: 90, h: 90 };
  const x0 = Math.max(pr.left, box.x), y0 = Math.max(pr.top, box.y), x1 = Math.min(pr.right, box.x + box.w), y1 = Math.min(pr.bottom, box.y + box.h);
  if (x1 - x0 < 4 || y1 - y0 < 4) return;
  box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  MK.on = false; markOverlay();
  markCapture(box, pr).then(p => { MK.pend = p; markComment(); }, err => { flash('Could not mark: ' + (err && err.message || err)); });
}

/* ---------- Pictures ---------- */
// Draws the view into a canvas at its own resolution: the 3D canvas as it is drawn now, the plan or elevation as a picture
// of its SVG (styles copied in, since the page's style sheet does not go with it).
async function markViewCanvas(pr) {
  if (ui.viewMode === '3d') {
    const v = roomViewer, cv = v.renderer.domElement, r = cv.getBoundingClientRect();
    v.draw();
    const out = document.createElement('canvas'); out.width = cv.width; out.height = cv.height;
    out.getContext('2d').drawImage(cv, 0, 0);
    return { cv: out, sx: cv.width / r.width, sy: cv.height / r.height, left: r.left, top: r.top };
  }
  const svg = ui.viewMode === 'elev' ? $('#elev') : $('#plan'), r = svg.getBoundingClientRect();
  const k = Math.min(2, Math.max(1, 1600 / Math.max(1, r.width)));
  const cv = await markSvgCanvas(svg, r, k);
  return { cv, sx: k, sy: k, left: r.left, top: r.top };
}
const MK_STYLE = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin',
  'opacity', 'display', 'visibility', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline', 'paint-order', 'letter-spacing'];
async function markSvgCanvas(svg, r, k) {
  const cl = svg.cloneNode(true), src = svg.querySelectorAll('*'), dst = cl.querySelectorAll('*');
  for (let i = 0; i < src.length; i++) {
    const cs = getComputedStyle(src[i]), el = dst[i];
    if (el.tagName === 'foreignObject') { el.remove(); continue; }
    el.setAttribute('style', MK_STYLE.map(p => `${p}:${cs.getPropertyValue(p)}`).join(';'));
  }
  const W = Math.round(r.width * k), H = Math.round(r.height * k);
  cl.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); cl.setAttribute('width', W); cl.setAttribute('height', H);
  // The view's own window: the corners of the box on screen, back in the drawing's units.
  const m = svg.getScreenCTM();
  if (m) { const inv = m.inverse(), a = new DOMPoint(r.left, r.top).matrixTransform(inv), b = new DOMPoint(r.right, r.bottom).matrixTransform(inv);
    cl.setAttribute('viewBox', `${a.x} ${a.y} ${b.x - a.x} ${b.y - a.y}`); cl.setAttribute('preserveAspectRatio', 'none'); }
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(cl));
  const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('the drawing could not be pictured')); i.src = url; });
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), bg = getComputedStyle(svg.closest('.card') || svg).backgroundColor;
  g.fillStyle = bg && bg !== 'rgba(0, 0, 0, 0)' ? bg : '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H);
  return cv;
}
// One picture out of the view: part of it (rc, screen px) at most maxW wide, with the box outlined in red.
function markPic(V, rc, box, maxW, q = 0.82) {
  const sx = (rc.x - V.left) * V.sx, sy = (rc.y - V.top) * V.sy, sw = rc.w * V.sx, sh = rc.h * V.sy;
  const k = Math.min(1, maxW / sw), W = Math.max(1, Math.round(sw * k)), H = Math.max(1, Math.round(sh * k));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.drawImage(V.cv, sx, sy, sw, sh, 0, 0, W, H);
  const f = W / rc.w; g.strokeStyle = '#e0242b'; g.lineWidth = Math.max(2, Math.round(W / 260));
  g.strokeRect((box.x - rc.x) * f, (box.y - rc.y) * f, box.w * f, box.h * f);
  return cv.toDataURL('image/jpeg', q);
}

/* ---------- What is in the box ---------- */
function markWallN(id) { const i = S.walls.findIndex(w => w.id === id); return i < 0 ? '' : `${S.walls[i].island ? 'island' : 'wall'} ${i + 1}`; }
function markItem(t, id) {
  const R = v => Math.round((+v || 0) * 1000) / 1000;
  if (t === 'cab') { const c = cab(id); if (!c) return null;
    return { t, id, label: LBL[id] || '', name: c.name || c.cat || 'Cabinet', cat: c.cat || '', lib: c.libId || '', wall: markWallN(c.wall), off: R(c.off), w: R(c.w), h: R(c.h), d: R(c.d), elev: R(c.elev), ...(c.autoOf ? { autoOf: c.autoOf } : {}) }; }
  if (t === 'fx') { const f = typeof fixtById === 'function' && fixtById(id); if (!f) return null;
    return { t, id, name: (typeof fixtName === 'function' ? fixtName(f) : f.name) || f.kind || 'Fixture', kind: f.kind || '', wall: markWallN(f.wall), off: R(f.off), w: R(f.w), h: R(f.h), d: R(f.d), elev: R(f.elev) }; }
  if (t === 'shape') { const s = typeof shapeById === 'function' && shapeById(id); if (!s) return null; return { t, id, name: s.name || 'Shape', wall: markWallN(s.wall) }; }
  if (t === 'wall') { const w = wall(id); if (!w) return null; return { t, id, name: markWallN(id).replace(/^./, c => c.toUpperCase()), len: R(Math.hypot(w.x2 - w.x1, w.y2 - w.y1)), h: R(w.h || 0) }; }
  return null;
}
const markItemText = x => x.t === 'cab' ? `${x.label ? x.label + ' ' : ''}${x.name} ${fmtLen(x.w)} x ${fmtLen(x.h)} x ${fmtLen(x.d)}${x.wall ? ` on ${x.wall}` : ''}`
  : x.t === 'fx' ? `${x.name} ${fmtLen(x.w)} wide${x.wall ? ` on ${x.wall}` : ''}` : x.t === 'wall' ? `${x.name}, ${fmtLen(x.len)} long` : x.name;
const rOver = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
// Enough of it is in the box: 15% of the smaller of the two (so a tall cabinet half in a small box counts, a sliver doesn't).
const rIn = (a, b) => { const o = rOver(a, b), m = Math.min(a.w * a.h, b.w * b.h); return m > 0 && o / m >= 0.15; };
function segCross(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
}
function polyHitsRect(poly, r) {
  const inR = p => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;
  if (poly.some(inR)) return true;
  const cs = [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }, { x: r.x0, y: r.y1 }];
  if (poly.length > 2 && cs.some(c => inPoly(c, poly))) return true;
  for (let i = 0; i < poly.length; i++) for (let j = 0; j < 4; j++) if (segCross(poly[i], poly[(i + 1) % poly.length], cs[j], cs[(j + 1) % 4])) return true;
  return false;
}
function markFindPlan(box) {
  const a = toWorld({ clientX: box.x, clientY: box.y }), b = toWorld({ clientX: box.x + box.w, clientY: box.y + box.h });
  const r = { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) }, out = [];
  S.cabinets.forEach(c => { const p = cabPoly(c); if (p && polyHitsRect(p, r)) out.push(['cab', c.id]); });
  (S.fixtures || []).forEach(f => { const p = typeof fixtPoly === 'function' && fixtPoly(f); if (p && polyHitsRect(p, r)) out.push(['fx', f.id]); });
  S.walls.forEach(w => { if (polyHitsRect([{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }], r)) out.push(['wall', w.id]); });
  const R = v => Math.round(v * 100) / 100;
  return { found: out, area: { x0: R(r.x0), y0: R(r.y0), x1: R(r.x1), y1: R(r.y1) } };
}
function markFindElev(box) {
  const out = [], seen = new Set();
  document.querySelectorAll('#elev [data-cab], #elev [data-fixt], #elev [data-shape]').forEach(el => {
    const [t, id] = el.dataset.cab ? ['cab', el.dataset.cab] : el.dataset.fixt ? ['fx', el.dataset.fixt] : ['shape', el.dataset.shape];
    if (seen.has(id)) return;
    const q = el.getBoundingClientRect();
    if (rIn({ x: q.left, y: q.top, w: q.width, h: q.height }, box)) { seen.add(id); out.push([t, id]); }
  });
  if (ui.elevWall) out.push(['wall', ui.elevWall]);
  return { found: out };
}
// 3D: what you can see in the box (rays through a grid of points, the part each one hits first) and every cabinet or
// appliance that stands mostly in it (its box as drawn on screen), behind a door or not.
function markFind3D(box) {
  const v = roomViewer, cv = v.renderer.domElement, r = cv.getBoundingClientRect(), out = [], seen = new Set(), parts = new Map();
  const add = (t, id) => { if (id && !seen.has(id)) { seen.add(id); out.push([t, id]); } };
  const rc = new THREE.Raycaster(), N = 9, lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const cx = box.x + box.w * (i + 0.5) / N, cy = box.y + box.h * (j + 0.5) / N;
    rc.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), v.cam);
    const hit = rc.intersectObjects(v.root.children, true).find(h => h.object.isMesh && h.object.visible && !h.object.userData.noBounds
      && !(h.object.material && h.object.material.transparent && h.object.material.opacity < 0.5));
    if (!hit || (hit.object.userData.room && hit.object.userData.room !== S.roomId)) continue;
    lo.min(hit.point); hi.max(hit.point);
    let part = '', layer = '', front = null, end = '', top = '', mold = '', id = '', t = '';
    for (let o = hit.object; o; o = o.parent) { const u = o.userData || {};
      if (!part && u.part) part = u.part; if (!layer && u.layer) layer = u.layer;
      if (front == null && u.coFront) front = +String(u.coFront).split(':')[1]; if (!end && u.endP) end = u.endP;
      if (!top && u.ctKey) top = u.ctKey; if (!mold && u.moldKey) mold = u.moldKey;
      if (!id && u.cabId) { id = u.cabId; t = 'cab'; } if (!id && u.fixtId) { id = u.fixtId; t = 'fx'; } if (!id && u.shapeId) { id = u.shapeId; t = 'shape'; } }
    if (id) add(t, id);
    const key = top ? `top:${top}` : mold ? `mold:${mold}` : `${id}|${part}|${front ?? ''}|${end}`;
    if (!id && !top && !mold && !part) continue;
    const p = parts.get(key) || { ...(id ? { item: id } : {}), ...(part ? { part } : {}), ...(layer ? { layer } : {}), ...(front != null ? { front: front + 1 } : {}),
      ...(end ? { end } : {}), ...(top ? { top } : {}), ...(mold ? { mold } : {}), hits: 0 };
    p.hits++; parts.set(key, p);
  }
  // Items standing mostly in the box (their box in the room, as drawn on screen).
  const scr = pts => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, front = false;
    pts.forEach(([x, y, z]) => { const q = new THREE.Vector3(x, y, z).project(v.cam); if (q.z < 1) front = true;
      const sx = r.left + (q.x + 1) / 2 * r.width, sy = r.top + (1 - q.y) / 2 * r.height; x0 = Math.min(x0, sx); y0 = Math.min(y0, sy); x1 = Math.max(x1, sx); y1 = Math.max(y1, sy); });
    return front ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null; };
  const boxPts = (poly, e, h) => poly.flatMap(p => [[p.x, e, p.y], [p.x, e + h, p.y]]);
  S.cabinets.forEach(c => { const p = cabPoly(c), q = p && scr(boxPts(p, +c.elev || 0, +c.h || 0)); if (q && rIn(q, box)) add('cab', c.id); });
  (S.fixtures || []).forEach(f => { const p = typeof fixtPoly === 'function' && fixtPoly(f), q = p && scr(boxPts(p, +f.elev || 0, +f.h || 0)); if (q && rIn(q, box)) add('fx', f.id); });
  const R = n => Math.round(n * 10) / 10;
  return { found: out, parts: [...parts.values()].sort((a, b) => b.hits - a.hits).slice(0, 24),
    ...(isFinite(lo.x) ? { area: { from: [R(lo.x), R(lo.y), R(lo.z)], to: [R(hi.x), R(hi.y), R(hi.z)] } } : {}) };
}

/* ---------- Taking the mark ---------- */
async function markCapture(box, pr) {
  const view = ui.viewMode, room = curRoom();
  const F = ui.viewMode === '3d' ? markFind3D(box) : ui.viewMode === 'elev' ? markFindElev(box) : markFindPlan(box);
  const items = F.found.map(([t, id]) => markItem(t, id)).filter(Boolean);
  const V = await markViewCanvas(pr);
  // The box with a third of its size round it (at least 60 px), so what is next to it shows too.
  const mx = Math.max(60, box.w / 3), my = Math.max(60, box.h / 3);
  const ctx = { x: Math.max(pr.left, box.x - mx), y: Math.max(pr.top, box.y - my) };
  ctx.w = Math.min(pr.right, box.x + box.w + mx) - ctx.x; ctx.h = Math.min(pr.bottom, box.y + box.h + my) - ctx.y;
  const whole = { x: pr.left, y: pr.top, w: pr.width, h: pr.height };
  const w = ui.viewMode === 'elev' ? wall(ui.elevWall) : null;
  return {
    id: uid('mark'), view, room: room.id, roomName: room.name || 'Room',
    ...(view === '3d' ? { cam: roomViewer.getView(), look: ui.hidden3d ? 'hidden line' : ui.render3d ? 'realistic' : 'plain' } : {}),
    ...(view === 'plan' ? { plan: { x: ui.view.x, y: ui.view.y, w: ui.view.w } } : {}),
    ...(w ? { wall: { id: w.id, n: markWallN(w.id), side: elevSide(w) }, ...(ui.elevZ && ui.elevZ.wall === w.id ? { elevZ: { ...ui.elevZ } } : {}) } : {}),
    box: { x: (box.x - pr.left) / pr.width, y: (box.y - pr.top) / pr.height, w: box.w / pr.width, h: box.h / pr.height },
    ...(F.area ? { area: F.area } : {}), items, ...(F.parts && F.parts.length ? { parts: F.parts } : {}),
    crop: markPic(V, ctx, box, 1200), full: markPic(V, whole, box, 1400, 0.78), thumb: markPic(V, ctx, box, 320, 0.72),
  };
}

/* ---------- The comment card ---------- */
function markComment() {
  const p = MK.pend; if (!p) return;
  const ids = new Set(p.items.map(x => x.id)), done = new Set((S.job.missDone || []));
  const all = typeof missDiff === 'function' ? missDiff(S.job.missBase, missSnap()).filter(c => !done.has(c.key + '|' + c.text)) : [];
  // The changes you made since the job came in, those about what is in the box ticked.
  p.changes = all.map(c => ({ ...c, on: ids.has(String(c.key).split('|')[2]) }));
  p.reason = p.changes.some(c => c.on) && typeof missGuessReason === 'function' ? missGuessReason(p.changes.filter(c => c.on)) : 'other';
  p.text = p.text || '';
  MK.mode = 'new'; MK.err = ''; MK.busy = false; markRender();
  setTimeout(() => { const t = $('#mk-text'); if (t) t.focus(); }, 30);
}
const mkPartText = x => [x.item ? (LBL[x.item] || (markItem('cab', x.item) || markItem('fx', x.item) || {}).name || '') : '', x.top ? 'Countertop' : x.mold ? 'Molding run' : '',
  x.front ? `front ${x.front}` : '', x.end ? `${x.end === 'L' ? 'left' : x.end === 'R' ? 'right' : x.end} end panel` : '', x.part || ''].filter(Boolean).join(' · ');
function markRender() {
  const el = $('#missdlg'); if (!el) return;
  if (MK.mode === 'closed') { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  el.innerHTML = MK.mode === 'list' ? markListHTML() : markNewHTML();
}
function markNewHTML() {
  const p = MK.pend, n = marksOf().length, on = p.changes.filter(c => c.on).length;
  const where = `${esc(p.roomName)} · ${markViewName(p.view)}${p.wall ? ` · ${esc(p.wall.n)}` : ''}`;
  const chips = p.items.length ? p.items.map(x => `<span class="mk-chip">${esc(markItemText(x))}</span>`).join('') : '<span class="note">Nothing drawn in the box (just the spot).</span>';
  const parts = (p.parts || []).filter(x => x.part || x.top || x.mold || x.front || x.end).slice(0, 8);
  return `<div class="qe mk-dlg" role="dialog" aria-modal="true" aria-labelledby="mk-title">
    <div class="qe-head"><b id="mk-title">${icon('edit')}Mark #${n + 1}</b><span class="muted">${where}</span>${n ? `<button class="btn sm" data-act="mk-list">All marks (${n})</button>` : ''}<button class="btn sm qe-x" data-act="mk-cancel" aria-label="Close">${icon('close')}</button></div>
    <div class="ms-body">${MK.err ? `<div class="warnbox">${esc(MK.err)}</div>` : ''}
      <div class="mk-top"><img class="mk-pic" src="${p.crop}" alt="The marked spot">
        <div class="mk-side"><div class="ms-lbl">In the box</div><div class="mk-chips">${chips}</div>
          ${parts.length ? `<div class="ms-lbl">Parts you can see</div><div class="mk-chips">${parts.map(x => `<span class="mk-chip sub">${esc(mkPartText(x))}</span>`).join('')}</div>` : ''}</div></div>
      <div class="ms-why"><div class="ms-lbl">What went wrong</div>
        <textarea id="mk-text" rows="3" placeholder="Say what is wrong and what it should be. For example: the uppers should stop at the window casing, not the glass.">${esc(p.text)}</textarea>
        <div class="seg ms-reasons">${MISS_REASONS.map(([k, l]) => `<button aria-pressed="${p.reason === k}" data-act="mk-reason" data-id="${k}">${l}</button>`).join('')}</div></div>
      ${p.changes.length ? `<details class="mk-ch"${on ? ' open' : ''}><summary>Changes you made since the job came in: ${on} of ${p.changes.length} go with this mark</summary>
        <div class="ms-list">${p.changes.map((c, i) => `<label class="checkrow ms-ch"><input type="checkbox" data-mk-ch="${i}"${c.on ? ' checked' : ''}> <span>${esc(c.room)}: ${esc(c.text)}</span></label>`).join('')}</div></details>` : ''}
    </div>
    <div class="qe-foot"><span class="note">Saved with the job${inHub() ? ' and in its Plans &amp; Job › Marks folder (picture + marks.json, for Claude to read). Bid Reader learns from it too.' : '.'} Ctrl+Enter saves.</span>
      <button class="btn" data-act="mk-again" title="Draw the box again">Box again</button>
      <button class="btn primary" data-act="mk-save"${MK.busy || !p.text.trim() ? ' disabled' : ''}>${MK.busy ? 'Saving…' : 'Save mark'}</button></div></div>`;
}

async function markSave() {
  const p = MK.pend; if (!p || MK.busy || !p.text.trim()) return;
  MK.busy = true; MK.err = ''; markRender();
  const job = S.job, list = job.marks || (job.marks = []);
  const num = list.reduce((a, m) => Math.max(a, m.n || 0), 0) + 1, changes = p.changes.filter(c => c.on).map(({ key, on, ...c }) => c);
  const reasonText = (MISS_REASONS.find(r => r[0] === p.reason) || [, 'Other'])[1];
  const m = { id: p.id, n: num, at: new Date().toISOString(), status: 'open', text: p.text.trim(), reason: p.reason, reasonText,
    room: p.room, roomName: p.roomName, view: p.view, ...(p.cam ? { cam: p.cam, look: p.look } : {}), ...(p.plan ? { plan: p.plan } : {}),
    ...(p.wall ? { wall: p.wall } : {}), ...(p.elevZ ? { elevZ: p.elevZ } : {}), box: p.box, ...(p.area ? { area: p.area } : {}),
    items: p.items, ...(p.parts ? { parts: p.parts } : {}), ...(changes.length ? { changes } : {}), thumb: p.thumb };
  const dir = typeof jobOutDir === 'function' ? jobOutDir('plans') : null;
  try {
    if (dir) {
      const base = `mark-${String(num).padStart(2, '0')}`;
      await cdFiles.mkdir(`${dir}/${MARK_DIR}`).catch(() => {});
      await hubSaveOver(markFile(p.crop, base + '.jpg'), `${dir}/${MARK_DIR}`, cdFiles);
      await hubSaveOver(markFile(p.full, base + '-view.jpg'), `${dir}/${MARK_DIR}`, cdFiles);
      m.pic = `${MARK_DIR}/${base}.jpg`; m.viewPic = `${MARK_DIR}/${base}-view.jpg`;
    } else m.crop = p.crop; // no job folder (outside the hub): the picture stays in the job
  } catch (e) { MK.busy = false; MK.err = 'Could not save the picture: ' + (e.message || e); markRender(); return; }
  list.push(m);
  // Bid Reader learns from marks like it did from misses: same file, same reasons, now with what was in the box.
  job.misses = (job.misses || []).concat({ id: m.id, at: m.at, reason: m.reason, why: m.text.slice(0, 300), n: changes.length }).slice(-50);
  if (changes.length) job.missDone = (job.missDone || []).concat(p.changes.filter(c => c.on).map(c => c.key + '|' + c.text)).slice(-500);
  save();
  markWriteFolder().catch(() => {});
  if (inHub() && typeof learnRead === 'function') learnRead(MISS_FILE).then(all => learnWrite(MISS_FILE, all.concat({
    id: m.id, at: m.at, job: job.name || '', customer: job.customer || '', folder: typeof jobs !== 'undefined' ? jobs.folder || '' : '',
    ...(job.bidId ? { bidId: job.bidId } : {}), fromBid: !!job.bidDraw, reason: m.reason, reasonText, why: m.text,
    rooms: [m.roomName], view: m.view, items: m.items.map(markItemText), changes, app: (typeof APP_VERSION !== 'undefined' ? APP_VERSION : ''),
  }).slice(-1000))).catch(() => {});
  MK.busy = false; MK.pend = null; MK.mode = 'closed'; markRender(); markBadge();
  flash(`Mark #${num} saved${dir ? ' to the job and Plans & Job › Marks' : ' with the job'}. Mark a miss again for the next one.`);
}
function markFile(dataUrl, name) {
  const bin = atob(dataUrl.split(',')[1]), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return new File([b], name, { type: 'image/jpeg' });
}
// Plans & Job › Marks › marks.json: every mark of the job, written so a Claude thread can read it and fix them.
async function markWriteFolder() {
  const dir = typeof jobOutDir === 'function' ? jobOutDir('plans') : null; if (!dir) return false;
  const job = S.job, out = {
    about: 'Marks from Cabinet Designer: things Ayden boxed on the drawing and said were wrong. Each has the room, the view (plan, elevation with its wall, or 3D with its camera), the box (as parts of the view, 0-1), what was in the box (items: cabinets with label/size/wall/spot, appliances, walls; parts: what the 3D view showed there), his comment, and pictures (pic = the box with some room round it, viewPic = the whole view, red outline = the box). status open = still to fix; set it to fixed once done. The same marks are in the job file (.cdjob.json) under job.marks.',
    job: job.name || '', customer: job.customer || '', folder: typeof jobs !== 'undefined' ? jobs.folder || '' : '', saved: new Date().toISOString(),
    marks: marksOf().map(({ thumb, crop, ...m }) => ({ ...m, items: m.items, itemsText: (m.items || []).map(markItemText) })),
  };
  await cdFiles.mkdir(`${dir}/${MARK_DIR}`).catch(() => {});
  await hubSaveOver(new File([JSON.stringify(out, null, 1)], 'marks.json', { type: 'application/json' }), `${dir}/${MARK_DIR}`, cdFiles);
  return true;
}

/* ---------- The marks list ---------- */
function markList() { MK.mode = 'list'; MK.err = ''; markRender(); }
function markListHTML() {
  const all = marksOf(), open = all.filter(m => m.status !== 'fixed'), shown = MK.filter === 'all' ? all : MK.filter === 'fixed' ? all.filter(m => m.status === 'fixed') : open;
  const when = t => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const row = m => `<div class="mk-row${m.status === 'fixed' ? ' fixed' : ''}">
      <button class="mk-thumb" data-act="mk-show" data-id="${m.id}" title="Show it on the drawing"><img src="${m.thumb || m.crop || ''}" alt=""></button>
      <div class="mk-info"><div class="mk-h"><b>#${m.n}</b> ${esc(m.roomName || '')} · ${markViewName(m.view)}${m.wall ? ` · ${esc(m.wall.n)}` : ''} <span class="muted">${when(m.at)} · ${esc(m.reasonText || '')}${m.status === 'fixed' ? ' · fixed' : ''}</span></div>
        <div class="mk-text">${esc(m.text)}</div>
        ${(m.items || []).length ? `<div class="mk-chips">${m.items.slice(0, 8).map(x => `<span class="mk-chip">${esc(markItemText(x))}</span>`).join('')}${m.items.length > 8 ? `<span class="note">+${m.items.length - 8} more</span>` : ''}</div>` : ''}
        <div class="row-actions"><button class="btn sm" data-act="mk-show" data-id="${m.id}">${icon('eye')}Show</button>
          <button class="btn sm" data-act="mk-fixed" data-id="${m.id}">${icon('check')}${m.status === 'fixed' ? 'Open again' : 'Fixed'}</button>
          <button class="btn sm danger" data-act="mk-del" data-id="${m.id}">${icon('trash')}Delete</button></div></div></div>`;
  return `<div class="qe mk-dlg mk-listdlg" role="dialog" aria-modal="true" aria-labelledby="mk-ltitle">
    <div class="qe-head"><b id="mk-ltitle">${icon('list')}Marks on this job</b><span class="muted">${open.length} open, ${all.length - open.length} fixed</span>
      <button class="btn sm primary" data-act="mk-new">${icon('plus')}Mark something</button><button class="btn sm qe-x" data-act="mk-close" aria-label="Close">${icon('close')}</button></div>
    <div class="ms-body">${MK.err ? `<div class="warnbox">${esc(MK.err)}</div>` : ''}
      <div class="seg">${[['open', `Open (${open.length})`], ['fixed', `Fixed (${all.length - open.length})`], ['all', `All (${all.length})`]].map(([k, l]) => `<button aria-pressed="${MK.filter === k}" data-act="mk-filter" data-id="${k}">${l}</button>`).join('')}</div>
      <div class="mk-rows">${shown.length ? shown.slice().reverse().map(row).join('') : `<div class="note">${all.length ? 'None here.' : 'No marks yet. Mark something: drag a box round what is wrong on the plan, an elevation or the 3D view and say what went wrong.'}</div>`}</div></div>
    <div class="qe-foot"><span class="note">${inHub() && jobOutDir('plans') ? 'Kept with the job and in Plans &amp; Job › Marks (marks.json and the pictures). A Claude thread can read them there and fix them.' : 'Kept with the job (in its .cdjob.json).'}</span>
      <button class="btn" data-act="mk-copy" title="Copies the open marks as text, to paste to Claude">${icon('copy')}Copy for Claude</button></div></div>`;
}
// The open marks as plain text, to paste to a Claude thread.
function markClaudeText() {
  const job = S.job, open = marksOf().filter(m => m.status !== 'fixed'), dir = typeof jobOutDir === 'function' && jobOutDir('plans');
  const lines = [`Cabinet Designer marks to fix, job "${job.name || ''}"${job.customer ? ` (${job.customer})` : ''}: ${open.length} open.`,
    dir ? `Pictures and details: Files › Cabinet Designer › ${String(dir).split('/').join(' › ')} › ${MARK_DIR} (marks.json; mark-NN.jpg is the box, mark-NN-view.jpg the whole view). Also in the job file under job.marks.` : 'Details are in the job file under job.marks.', ''];
  open.forEach(m => {
    lines.push(`#${m.n} ${m.roomName} · ${markViewName(m.view)}${m.wall ? ` · ${m.wall.n}` : ''} · ${m.reasonText}: ${m.text}`);
    if ((m.items || []).length) lines.push(`   In the box: ${m.items.map(markItemText).join('; ')}`);
    const parts = (m.parts || []).map(mkPartText).filter(Boolean); if (parts.length) lines.push(`   Parts seen: ${parts.slice(0, 8).join('; ')}`);
    (m.changes || []).forEach(c => lines.push(`   Changed: ${c.text}`));
  });
  return lines.join('\n');
}

/* ---------- Show a mark: its room, its view, the box on it ---------- */
function markShow(id) {
  const m = marksOf().find(x => x.id === id); if (!m) return;
  MK.mode = 'closed'; markRender();
  if (ui.tab !== 'room') goTab('room');
  if (m.room && m.room !== S.roomId && roomById(m.room)) switchRoom(m.room);
  if (m.view === 'elev' && m.wall && wall(m.wall.id)) { ui.elevWall = m.wall.id; ui.elevZ = m.elevZ ? { ...m.elevZ } : null; }
  setView(m.view || 'plan');
  setTimeout(() => {
    if (m.view === 'plan' && m.plan) { ui.view = { ...ui.view, ...m.plan }; renderPlan(); }
    if (m.view === 'elev') renderElev();
    if (m.view === '3d' && m.cam && roomViewer && roomViewer.ok) roomViewer.setView(m.cam);
    setTimeout(() => markFlash(m), 60);
  }, 120);
}
function markFlash(m) {
  const pane = markPane(); if (!pane || !m.box) return;
  const r = pane.getBoundingClientRect(), b = document.createElement('div');
  b.className = 'mk-flash'; b.innerHTML = `<span>#${m.n} ${esc(m.text.slice(0, 90))}</span>`;
  Object.assign(b.style, { left: r.left + m.box.x * r.width + 'px', top: r.top + m.box.y * r.height + 'px', width: m.box.w * r.width + 'px', height: m.box.h * r.height + 'px' });
  document.body.appendChild(b);
  const off = () => { b.remove(); document.removeEventListener('pointerdown', off, true); };
  setTimeout(() => document.addEventListener('pointerdown', off, true), 50); setTimeout(off, 8000);
}

function markAct(a, id) {
  switch (a) {
    case 'ms-open': markStart(); return true;
    case 'mk-stop': markStop(); return true;
    case 'mk-list': MK.on = false; markOverlay(); markList(); return true;
    case 'mk-close': MK.mode = 'closed'; markRender(); return true;
    case 'mk-cancel': MK.pend = null; MK.mode = 'closed'; markRender(); return true;
    case 'mk-new': case 'mk-again': MK.pend = null; MK.mode = 'closed'; markRender(); markStart(); return true;
    case 'mk-save': markSave(); return true;
    case 'mk-reason': if (MK.pend) { MK.pend.reason = id; markRender(); } return true;
    case 'mk-filter': MK.filter = id; markRender(); return true;
    case 'mk-show': markShow(id); return true;
    case 'mk-fixed': { const m = marksOf().find(x => x.id === id); if (!m) return true;
      if (m.status === 'fixed') { m.status = 'open'; delete m.fixedAt; } else { m.status = 'fixed'; m.fixedAt = new Date().toISOString(); }
      save(); markWriteFolder().catch(() => {}); markRender(); markBadge(); return true; }
    case 'mk-del': { const m = marksOf().find(x => x.id === id); if (!m || !confirm(`Delete mark #${m.n}?`)) return true;
      S.job.marks = marksOf().filter(x => x.id !== id); save(); markWriteFolder().catch(() => {}); markRender(); markBadge(); return true; }
    case 'mk-copy': { const t = markClaudeText();
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => flash('Open marks copied: paste them to Claude'), () => flash('Could not copy')); return true; }
  }
  return false;
}

/* ---------- Wiring ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-act^="mk-"],[data-act="ms-open"]');
  if (b && markAct(b.dataset.act, b.dataset.id)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  if (e.target.id === 'missdlg' && MK.mode !== 'closed') { if (MK.mode === 'list') { MK.mode = 'closed'; markRender(); } }
}, true);
document.addEventListener('input', e => {
  if (e.target.id === 'mk-text' && MK.pend) { MK.pend.text = e.target.value; const s = document.querySelector('[data-act="mk-save"]'); if (s) s.disabled = MK.busy || !MK.pend.text.trim(); }
}, true);
document.addEventListener('change', e => {
  const t = e.target; if (!(t.dataset && t.dataset.mkCh !== undefined) || !MK.pend) return;
  const c = MK.pend.changes[+t.dataset.mkCh]; if (c) c.on = t.checked;
  const s = document.querySelector('.mk-ch summary'); if (s) s.textContent = `Changes you made since the job came in: ${MK.pend.changes.filter(x => x.on).length} of ${MK.pend.changes.length} go with this mark`;
}, true);
document.addEventListener('keydown', e => {
  if (MK.on && e.key === 'Escape') { e.stopImmediatePropagation(); markStop(); return; }
  if (MK.mode === 'new' && $('#missdlg') && !$('#missdlg').hidden) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopImmediatePropagation(); markSave(); }
    else if (e.key === 'Escape') { e.stopImmediatePropagation(); MK.pend = null; MK.mode = 'closed'; markRender(); }
  } else if (MK.mode === 'list' && e.key === 'Escape') { e.stopImmediatePropagation(); MK.mode = 'closed'; markRender(); }
}, true);
addEventListener('resize', () => { if (MK.on) markOverlay(); });
