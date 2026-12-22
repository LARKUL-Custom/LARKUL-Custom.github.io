// 0.64.645 (Ayden 2026-12-22: "i want a way of drawing stairs"): draw a stair on the plan along its walking line, the
// way walls are drawn. Room tab › Stairs › Draw stairs: click where the stairs start at the bottom, click at each turn
// (a landing goes there; going straight on through a click puts a landing in the middle of a run; two turns the same
// way close together make a U), and double-click, Enter or right-click at the top. Every leg runs square to the wall
// nearest the first click (the stair hangs off that wall like the others: stairs.js stairFrame), it may start anywhere
// in the room, past the wall's ends or behind it (Out from the wall below 0). The steps come from the floor-to-floor
// height (7 3/4" at most each), shared out over the flights by how long each was drawn, the tread depth fitted to the
// drawn length (9" to 12"). It is an ordinary stair afterwards (shape Drawn): Leads up to, Walk, 3D, elevations.
'use strict';

// Plan points (the walking line, bottom first) to a stair on the wall wid, on side `side`. Legs too short for a step
// between two turns are level landing. sw/h/run: the stair's width, floor-to-floor height and tread depth (run 0:
// fitted to the drawing). Null when there's nothing to build.
function stairFromDraw(pts, wid, side, o = {}) {
  const w = wall(wid); if (!w || !pts || pts.length < 2) return null;
  const g = wg(w), s = side === 1 ? 1 : -1, h = (+w.thick || 4) / 2, sw = o.sw || 36;
  const fr = p => { const al = (p.x - w.x1) * g.u.x + (p.y - w.y1) * g.u.y; return [s * al, ((p.x - w.x1) * g.n.x + (p.y - w.y1) * g.n.y) * s - h]; };
  const F = pts.map(fr), legs = [];
  for (let i = 1; i < F.length; i++) {
    const da = F[i][0] - F[i - 1][0], db = F[i][1] - F[i - 1][1], L = Math.hypot(da, db); if (L < 0.5) continue;
    const ang = ((Math.round(Math.atan2(db, da) * 180 / Math.PI / 90) * 90) % 360 + 360) % 360;
    legs.push({ ang, L });
  }
  if (!legs.length) return null;
  const m = legs.length, span = (g0, i) => g0.L - (i > 0 ? sw / 2 : 0) - (i < m - 1 ? sw / 2 : 0);
  // Which legs have steps: the first and the last always, the rest when there's room for two treads or more (less is a wider landing).
  const stepped = legs.map((g0, i) => i === 0 || i === m - 1 || span(g0, i) >= 20);
  const ht = o.h || 108, n0 = Math.max(2 * stepped.filter(Boolean).length, Math.round(+o.n) || Math.ceil(ht / STAIR_RISE - 1e-6)), F1 = stepped.filter(Boolean).length;
  const spans = legs.map((g0, i) => Math.max(1, span(g0, i))).filter((_, i) => stepped[i]), tot = spans.reduce((a, b) => a + b, 0);
  // o.ks: the treads of each flight given (box stairs, stairbox.js), else shared out by how long each was drawn.
  const ks = o.ks && o.ks.length === F1 && o.ks.reduce((a, b) => a + b, 0) === n0 - F1 ? o.ks : stairShare(n0 - F1, spans);
  const run = o.run || Math.round(stClamp(tot / Math.max(1, n0 - F1), 9, 12) * 8) / 8;
  let j = 0;
  const L2 = legs.map((g0, i) => stepped[i] ? { ang: g0.ang, k: ks[j++] } : { ang: g0.ang, k: 0, ext: r3(Math.max(0, g0.L - sw)) });
  const f = { id: uid('fx'), kind: 'stair', lib: 'st-straight', shape: 'drawn', legs: L2, sw, run, h: ht, wall: w.id, side: s, off: 0, w: 1, d: 1, elev: 0 };
  // Where the stair's box goes so its start lands on the first click (and its frame on the wall).
  const G = stairGeo(f), A0 = F[0][0] - G.org[0];
  let B0 = F[0][1] - G.org[1];
  // Drawn on (or just off) the wall's face: it stands against the face, not half into the wall.
  if (B0 < 0 && B0 > -sw / 2 - 1) B0 = 0;
  f.off = r3(s === 1 ? A0 : -A0 - G.W); f.w = r3(G.W); f.d = r3(G.D);
  if (Math.abs(B0) > 0.01) f.outset = r3(B0);
  return f;
}

/* ---------- The draw tool ---------- */
// ui.stDraw: { pts (plan points so far), at (where the pointer is, snapped), wid/side (the wall it hangs off) }.
function stdOthersOff() {
  if (typeof stopDrawing === 'function') stopDrawing();
  if (ui.mdim && typeof mdStop === 'function') mdStop();
  if (ui.flrDraw && typeof flrStop === 'function') flrStop();
  if (ui.sofDraw && typeof sofStop === 'function') sofStop();
  if (ui.beamDraw && typeof beamStop === 'function') beamStop();
  if (ui.stBox && typeof stbStop === 'function') stbStop();
}
function stdStart() {
  if (typeof WALK !== 'undefined' && WALK.on) return;
  stdOthersOff();
  if (!(S.walls || []).some(w => !w.hidden)) { flash('Draw the walls first: the stairs hang off the nearest wall'); return; }
  ui.stDraw = { pts: [], at: null };
  if (ui.viewMode !== 'plan') setView('plan');
  render(); stdHint();
}
function stdStop() { ui.stDraw = null; render(); stdHint(); }
function stdHint() {
  const D = ui.stDraw, msg = !D || ui.viewMode !== 'plan' ? '' : !D.pts.length
    ? 'Click where the stairs start, at the bottom. It snaps to walls and corners. <b>Esc</b> or <button class="btn sm" data-act="v-st-draw">Done</button>'
    : `Click at each turn (a landing goes there), then <b>double-click</b>, <b>Enter</b> or <b>right-click</b> at the top. <b>Esc</b> takes the last point off.`;
  let el = document.getElementById('sthint'); const card = document.getElementById('plan-card');
  if (!msg) { if (el) el.hidden = true; return; }
  if (!el) { el = document.createElement('div'); el.id = 'sthint'; el.className = 'mdimhint'; }
  if (card && el.parentNode !== card) card.appendChild(el);
  if (el._m !== msg) { el.innerHTML = msg; el._m = msg; }
  el.hidden = false;
}
// The wall a stair started at p hangs off: the nearest one, on p's side.
function stdWallAt(p) {
  let best = null;
  (S.walls || []).filter(w => !w.hidden).forEach(w => { const r = segDist(p, w); if (!best || r.d < best.d) best = { w, d: r.d, side: r.side }; });
  return best;
}
// The pointer, snapped (walls, corners), then square to the stair's wall from the last point.
function stdSnap(svg, e) {
  let p = typeof mdSnap === 'function' ? mdSnap(svg, e.clientX, e.clientY) : null; p = p ? { x: p.x, y: p.y } : toWorld(e);
  const D = ui.stDraw, last = D && D.pts[D.pts.length - 1], w = D && wall(D.wid);
  if (last && w) {
    const g = wg(w), dx = p.x - last.x, dy = p.y - last.y, a = dx * g.u.x + dy * g.u.y, b = dx * g.n.x + dy * g.n.y;
    p = Math.abs(a) >= Math.abs(b) ? { x: last.x + g.u.x * a, y: last.y + g.u.y * a } : { x: last.x + g.n.x * b, y: last.y + g.n.y * b };
  }
  return { x: r3(p.x), y: r3(p.y) };
}
// The stair as it stands with the pointer as its top.
function stdStair(withAt = true) {
  const D = ui.stDraw; if (!D || !D.pts.length) return null;
  const pts = withAt && D.at ? [...D.pts, D.at] : D.pts;
  const last = (S.fixtures || []).filter(f => f.kind === 'stair').slice(-1)[0], wh = S.walls.length ? Math.max(...S.walls.map(w => +w.height || 96)) : 96;
  return stairFromDraw(pts, D.wid, D.side, { sw: last ? stairDims(last).sw : 36, h: last ? stairDims(last).h : wh + 12 });
}
function stdLive() {
  const svg = document.getElementById('plan'); if (!svg || !ui.stDraw) return;
  let gr = svg.querySelector(':scope > g.guide.st-live');
  if (!gr) { gr = document.createElementNS('http://www.w3.org/2000/svg', 'g'); gr.setAttribute('class', 'guide st-live'); gr.setAttribute('pointer-events', 'none'); svg.appendChild(gr); }
  const D = ui.stDraw, px = ui.px || 1; let s = '';
  if (D.at) s += `<circle class="md-snap nss" cx="${D.at.x}" cy="${D.at.y}" r="${5 * px}"/>`;
  const f = stdStair(); if (f) {
    s += stairPlanSVG(f, 'fixt fx-stair live', '');
    const d = stairDims(f);
    const P = D.at || D.pts[D.pts.length - 1];
    s += `<text class="p-beam-t" x="${P.x}" y="${P.y - 14 * px}" font-size="${11 * px}" text-anchor="middle">${d.n} steps of ${fmtLen(r3(d.r))}, ${fmtLen(d.run)} treads</text>`;
  }
  gr.innerHTML = s;
}
function stdFinish() {
  const D = ui.stDraw; if (!D) return;
  const f = D.pts.length >= 2 ? stdStair(false) : null;
  ui.stDraw = null; stdHint();
  if (!f) { flash('Click at least the bottom and the top of the stairs'); render(); return; }
  mutate(() => { S.fixtures = S.fixtures || []; S.fixtures.push(f); stairFit(f); });
  ui.sel = { type: 'fixt', id: f.id }; render();
  flash(`Stairs added: ${stairSays(f)} Pick the room they lead up to in its panel.`);
}
function stdDown(e) {
  const D = ui.stDraw; if (!D || ui.viewMode !== 'plan' || e.button === 1) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (e.button === 2) { if (D.pts.length >= 2 || (D.pts.length === 1 && D.at && Math.hypot(D.at.x - D.pts[0].x, D.at.y - D.pts[0].y) > 6)) { if (D.at) D.pts.push(D.at); stdFinish(); } else if (D.pts.length) { D.pts = []; stdLive(); stdHint(); } else stdStop(); return; }
  if (e.button !== 0) return;
  const now = Date.now(), dbl = D.t && now - D.t < 400; D.t = now;
  if (!D.pts.length) {
    const p = stdSnap(e.currentTarget, e), b = stdWallAt(p); if (!b) return;
    D.wid = b.w.id; D.side = b.side; D.pts.push(p); D.at = p; stdLive(); stdHint(); return;
  }
  const p = stdSnap(e.currentTarget, e), last = D.pts[D.pts.length - 1];
  // A second click on the same spot (or a quick double-click) ends it there.
  if (Math.hypot(p.x - last.x, p.y - last.y) < 3) { if (dbl || D.pts.length >= 2) stdFinish(); return; }
  // Never straight back over the leg just drawn.
  const prev = D.pts[D.pts.length - 2];
  if (prev) { const ax = last.x - prev.x, ay = last.y - prev.y, bx = p.x - last.x, by = p.y - last.y; if (ax * bx + ay * by < -0.5 * Math.hypot(ax, ay) * Math.hypot(bx, by)) { flash('Stairs turn at a landing: click to the side, not back'); return; } }
  D.pts.push(p); D.at = p;
  stdLive(); stdHint();
}
function stdMove(e) { if (!ui.stDraw || ui.viewMode !== 'plan') return; ui.stDraw.at = stdSnap(e.currentTarget, e); stdLive(); }
(function stdInit() {
  const hook = () => {
    const svg = document.getElementById('plan'); if (!svg || svg._std) return; svg._std = true;
    svg.addEventListener('pointerdown', stdDown, true);
    svg.addEventListener('pointermove', stdMove);
    svg.addEventListener('contextmenu', e => { if (ui.stDraw) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
  window.addEventListener('keydown', e => {
    const D = typeof ui === 'undefined' ? null : ui.stDraw; if (!D) return;
    if (e.key === 'Enter') { e.stopImmediatePropagation(); e.preventDefault(); stdFinish(); return; }
    if (e.key !== 'Escape') return;
    e.stopImmediatePropagation(); if (D.pts.length) { D.pts.pop(); if (!D.pts.length) D.at = null; stdLive(); stdHint(); } else stdStop();
  }, true);
})();
// Room tab › Stairs: the room's stairs and the Draw stairs button.
function stairBox() {
  const list = (S.fixtures || []).filter(f => f.kind === 'stair'), on = !!ui.stDraw;
  const rows = list.map(f => `<button class="btn sm ghost" data-act="v-st-pick" data-id="${esc(f.id)}">${icon('ruler')}${esc(fixtName(f))}${f.leadsTo && roomById(f.leadsTo) ? ' up to ' + esc(roomById(f.leadsTo).name) : ''}</button>`).join('');
  return `<div class="psec box">${secHead('ruler', 'Stairs', 'slate')}
    ${rows ? `<div class="row-actions">${rows}</div>` : '<div class="note show">No stairs in this room.</div>'}
    <div class="row-actions"><button class="btn sm${on ? ' on' : ''}" data-act="v-st-draw" aria-pressed="${on}">${icon('wall')}${on ? 'Drawing… (Esc to stop)' : 'Draw stairs'}</button><button class="btn sm${ui.stBox ? ' on' : ''}" data-act="v-st-box" aria-pressed="${!!ui.stBox}" title="Drag a box where the stairs go: they fit themselves in (straight, L or U)">${icon('box')}${ui.stBox ? 'Drag a box… (Esc to stop)' : 'Box stairs'}</button></div>
    ${typeof stairPresetRows === 'function' ? stairPresetRows() : ''}
    <div class="note show"><b>Box stairs</b> (quickest): press where the bottom step goes and drag a box over the space the stairs take. Long and thin makes straight stairs, wider an L (straight, landing, straight on after the turn), and a U when it's too short for an L; the steps fit themselves. <b>Draw stairs</b> on the plan like walls: click the bottom, click at each turn (a landing goes there), and double-click or right-click at the top. Two turns close together make a U. The steps come from the floor-to-floor height; change it, the width, the steps or each flight's treads in the stairs' panel, and pick the room they lead up to.</div></div>`;
}
if (typeof vAct === 'function') {
  const vActSt = vAct;
  vAct = function (a, id) {
    if (a === 'v-st-draw') { if (ui.stDraw) stdStop(); else stdStart(); return true; }
    if (a === 'v-st-pick') { ui.sel = { type: 'fixt', id }; render(); return true; }
    return vActSt(a, id);
  };
}
