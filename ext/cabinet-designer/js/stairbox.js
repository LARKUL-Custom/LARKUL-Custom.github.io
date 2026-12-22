// 0.64.665 (Ayden 2026-12-22: "i need an easier way to do stairs ... especially when i just want to rough guess"):
// Box stairs. Room tab › Stairs › Box stairs: press where the bottom step goes and drag a box over the space the stairs
// take (or click one corner, then the other). The stairs come out of the box by themselves:
//   - the steps from the floor-to-floor height (7 3/4" rise at most, treads 10" to 12", fitted to the box);
//   - the shape from the box: a long thin box is straight, an in-between box is an L (straight, a landing, then straight
//     on after the turn), a squarer box is a U (back the other way);
//   - the corner you started at is the bottom; the stairs run along the box's long side from there and turn toward the
//     inside of the box.
// When the steps can't fit, it says how much more the box needs. The result is an ordinary drawn stair (stairdraw.js
// stairFromDraw): Leads up to, Under the stairs, styles, Walk, 3D, elevations all work as before. The box is kept on the
// stair (f.sbox, in its wall's frame: a along the wall, b out from its face) so its edges drag on the plan later and the
// stairs re-fit; the panel can start them from the other end or turn them the other way.
'use strict';
const STB_TREAD = 10;   // the least tread depth a box has to give (building code)

// The frame of wall wid on side `side` (the same one stairFromDraw uses): fr plan point -> [a, b], pt [a, b] -> plan point.
function stbFrame(wid, side) {
  const w = wall(wid); if (!w) return null;
  const g = wg(w), s = side === 1 ? 1 : -1, h = (+w.thick || 4) / 2;
  return {
    fr: p => { const dx = p.x - w.x1, dy = p.y - w.y1; return [s * (dx * g.u.x + dy * g.u.y), s * (dx * g.n.x + dy * g.n.y) - h]; },
    pt: (a, b) => { const al = s * a, nn = s * (b + h); return { x: w.x1 + g.u.x * al + g.n.x * nn, y: w.y1 + g.u.y * al + g.n.y * nn }; }
  };
}
// What fits in the box from corner A (the bottom) to corner B, both [a, b]: { shape, sw, loc (walking line in the
// box: x along its long side from A, y across), X, Y } or { err } with how much more the box needs.
function stbPlan(A, B, o = {}) {
  const da = B[0] - A[0], db = B[1] - A[1], longA = Math.abs(da) >= Math.abs(db);
  const X = Math.abs(longA ? da : db), Y = Math.abs(longA ? db : da);
  if (X < 12 || Y < 12) return { err: 'Drag a bigger box: it is the space the stairs take' };
  const n = Math.max(2, Math.round(+o.n) || Math.ceil((+o.h || 108) / STAIR_RISE - 1e-6)), swP = +o.sw || 36;
  // Each shape: its width, the lengths its flights have for treads (spans), the walking line, and whether it's wide enough.
  const sh = {
    straight: () => { const sw = Math.min(60, Math.max(24, Y)); return { sw, spans: [X], loc: [[0, sw / 2], [X, sw / 2]], ok: Y >= 24 }; },
    L: () => { const sw = Math.min(swP, Y - STB_TREAD, X - STB_TREAD); return { sw, spans: [X - sw, Y - sw], loc: [[0, sw / 2], [X - sw / 2, sw / 2], [X - sw / 2, Y]], ok: sw >= 24 }; },
    U: () => { const sw = Math.min(48, (Y - STAIR_GAP) / 2); return { sw, spans: [X - sw, X - sw], loc: [[0, sw / 2], [X - sw / 2, sw / 2], [X - sw / 2, Y - sw / 2], [0, Y - sw / 2]], ok: sw >= 24 }; }
  };
  // Treads short of fitting at 10" each (whole treads per flight); 0 when it fits.
  const short = c => Math.max(0, n - c.spans.length - c.spans.reduce((t, x) => t + Math.floor(x / STB_TREAD + 1e-6), 0));
  // Long and thin: straight. Wider: an L (straight, a landing, straight on after the turn); a U (back the other way)
  // when the box is too short for the L, as long as it's wide enough for two flights side by side.
  const pref = o.shape && sh[o.shape] ? o.shape : Y <= 54 ? 'straight' : 'L';
  const order = [pref, ...(pref === 'straight' ? [] : ['L', 'U'].filter(k => k !== pref))];
  for (const k of order) { const c = sh[k](); if (c.ok && !short(c)) return Object.assign(c, { shape: k, X, Y, n, longA, sa: Math.sign(da) || 1, sb: Math.sign(db) || 1 }); }
  const c = sh[pref](), nm = { straight: 'Straight stairs', L: 'An L', U: 'A U' }[pref];
  const more = c.ok ? Math.ceil(short(c) / (pref === 'U' ? 2 : 1)) * STB_TREAD : 0;
  return { err: c.ok ? `${nm} with ${n} steps needs ${fmtLen(r3(Math.ceil(more)))} more length` + (pref === 'straight' ? ', or make the box wider for an L' : '') : 'The box is too narrow for stairs (24" at least)', n, shape: pref };
}
// The stair from box A-B on wall wid/side (null + flash text in .err when it doesn't fit). keep: an older stair whose
// links, style, height and settings carry over.
function stbStair(wid, side, A, B, keep) {
  const F = stbFrame(wid, side); if (!F) return { err: 'No wall' };
  const kd = keep ? stairDims(keep) : null, last = (S.fixtures || []).filter(f => f.kind === 'stair').slice(-1)[0];
  const wh = S.walls.length ? Math.max(...S.walls.map(w => +w.height || 96)) : 96;
  const h = kd ? kd.h : last ? stairDims(last).h : wh + 12, sw = kd ? kd.sw : last ? stairDims(last).sw : 36;
  const P = stbPlan(A, B, { h, sw, n: keep && keep.n, shape: keep && keep.sbox && keep.sbox.shape });
  if (P.err) return P;
  const n0 = Q => Q.n - Q.spans.length;
  const ex = P.longA ? [P.sa, 0] : [0, P.sb], ey = P.longA ? [0, P.sb] : [P.sa, 0];
  const pts = P.loc.map(([x, y]) => F.pt(A[0] + ex[0] * x + ey[0] * y, A[1] + ex[1] * x + ey[1] * y));
  // The treads given out flight by flight so the shortest tread is as deep as it can be (each flight inside the box),
  // and that one depth for the whole stair (12" at most).
  const ks = P.spans.map(() => 1);
  for (let t = ks.length; t < n0(P) ; t++) { let best = 0; ks.forEach((k, i) => { if (P.spans[i] / (k + 1) > P.spans[best] / (ks[best] + 1)) best = i; }); ks[best]++; }
  const run = Math.min(12, Math.floor(Math.min(...P.spans.map((x, i) => x / ks[i])) * 8) / 8);
  const f = stairFromDraw(pts, wid, side, { sw: r3(P.sw), h, run, ks, n: P.n });
  if (!f) return { err: 'Nothing to build there' };
  if (keep) {
    const geo = new Set(['shape', 'legs', 'sw', 'run', 'off', 'outset', 'w', 'd', 'wall', 'side', 'sbox', 'turn', 'up']);
    Object.keys(keep).forEach(k => { if (!geo.has(k)) f[k] = keep[k]; });
  }
  f.sbox = { a: A.map(r3), b: B.map(r3), wall: wid, side: side === 1 ? 1 : -1 };
  if (keep && keep.sbox && keep.sbox.shape) f.sbox.shape = keep.sbox.shape;
  f._fit = P;
  return f;
}
// The stair's box, moved along if the stair was moved since (From the wall start / Out from the wall typed).
function stbBoxOf(f) {
  const B = f && f.sbox; if (!B || f.wall !== B.wall || !wall(f.wall)) return null;
  const re = stbStair(B.wall, B.side, B.a, B.b, f); if (re.err) return B;
  const p0 = stairStart(f), p1 = stairStart(re), Fr = stbFrame(B.wall, B.side); if (!p0 || !p1 || !Fr) return B;
  const q0 = Fr.fr(p0), q1 = Fr.fr(p1), da = q0[0] - q1[0], db = q0[1] - q1[1];
  if (Math.abs(da) < 0.05 && Math.abs(db) < 0.05) return B;
  return Object.assign({}, B, { a: [r3(B.a[0] + da), r3(B.a[1] + db)], b: [r3(B.b[0] + da), r3(B.b[1] + db)] });
}
// Where a stair's bottom step starts on the plan.
function stairStart(f) { const Fm = stairFrame(f), G = stairGeo(f); return Fm && G.path && G.path.length ? Fm.pt(G.path[0][0], G.path[0][1]) : null; }

/* ---------- The box tool ---------- */
// ui.stBox: { A (first corner, plan), at (pointer), wid, side, down (pressed, dragging) }
function stbStart() {
  if (typeof WALK !== 'undefined' && WALK.on) return;
  if (typeof stdOthersOff === 'function') stdOthersOff();
  if (ui.stDraw && typeof stdStop === 'function') stdStop();
  if (!(S.walls || []).some(w => !w.hidden)) { flash('Draw the walls first: the stairs go against the nearest wall'); return; }
  ui.stBox = { A: null, at: null };
  if (ui.viewMode !== 'plan') setView('plan');
  render(); stbHint();
}
function stbStop() { ui.stBox = null; const gr = document.querySelector('#plan > g.st-live'); if (gr) gr.innerHTML = ''; render(); stbHint(); }
function stbHint() {
  const D = ui.stBox, msg = !D || ui.viewMode !== 'plan' ? '' : !D.A
    ? 'Press where the <b>bottom step</b> goes and drag a box over the space the stairs take. Long and thin = straight, wider = L, too short for an L = U. <b>Esc</b> or <button class="btn sm" data-act="v-st-box">Done</button>'
    : 'Click the other corner of the box. <b>Esc</b> starts again.';
  let el = document.getElementById('sthint'); const card = document.getElementById('plan-card');
  if (!msg) { if (el && !ui.stDraw) el.hidden = true; return; }
  if (!el) { el = document.createElement('div'); el.id = 'sthint'; el.className = 'mdimhint'; }
  if (card && el.parentNode !== card) card.appendChild(el);
  if (el._m !== msg) { el.innerHTML = msg; el._m = msg; }
  el.hidden = false;
}
function stbSnap(svg, e) {
  const p = typeof mdSnap === 'function' ? mdSnap(svg, e.clientX, e.clientY) : null;
  const q = p ? { x: p.x, y: p.y } : toWorld(e);
  return { x: r3(q.x), y: r3(q.y) };
}
// The box (frame corners) from the first corner to the pointer, square to the wall.
function stbCorners() {
  const D = ui.stBox; if (!D || !D.A || !D.at) return null;
  const F = stbFrame(D.wid, D.side); if (!F) return null;
  const q = a => [Math.round(a[0] * 4) / 4, Math.round(a[1] * 4) / 4];
  return [q(F.fr(D.A)), q(F.fr(D.at))];
}
// Live drawing: the dashed box, the stairs in it (or why they don't fit) and the sizes.
function stbBoxSVG(wid, side, A, B, f, hot) {
  const F = stbFrame(wid, side); if (!F) return '';
  const px = ui.px || 1, c = [F.pt(A[0], A[1]), F.pt(B[0], A[1]), F.pt(B[0], B[1]), F.pt(A[0], B[1])];
  let s = `<polygon class="st-box${f && !f.err ? '' : ' bad'}" points="${polyPts(c)}" fill="${f && !f.err ? 'rgba(31,95,191,.08)' : 'rgba(200,40,40,.10)'}" stroke="${f && !f.err ? '#1f5fbf' : '#c62828'}" stroke-width="${1.5 * px}" stroke-dasharray="${6 * px} ${4 * px}" pointer-events="none"/>`;
  s += `<circle cx="${c[0].x}" cy="${c[0].y}" r="${4 * px}" fill="#1f5fbf" pointer-events="none"><title>Bottom step</title></circle>`;
  if (f && !f.err) s += stairPlanSVG(f, 'fixt fx-stair live', '');
  const lab = (p, q, t) => { const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; let ang = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI; if (ang > 90 || ang <= -90) ang += 180; return `<text x="${r3(m.x)}" y="${r3(m.y)}" font-size="${11 * px}" text-anchor="middle" dy="${-5 * px}" fill="#1f5fbf" stroke="#fff" stroke-width="${3 * px}" paint-order="stroke" transform="rotate(${r3(ang)} ${r3(m.x)} ${r3(m.y)})" pointer-events="none">${t}</text>`; };
  s += lab(c[0], c[1], fmtLen(r3(Math.abs(B[0] - A[0])))) + lab(c[1], c[2], fmtLen(r3(Math.abs(B[1] - A[1]))));
  const say = !f ? '' : f.err ? f.err : `${{ straight: 'Straight', L: 'L with a landing', U: 'U with a landing' }[f._fit.shape]}: ${stairDims(f).n} steps of ${fmtLen(r3(stairDims(f).r))}, ${fmtLen(stairDims(f).run)} treads`;
  if (say) { const P = c[2]; s += `<text x="${r3(P.x)}" y="${r3(P.y + 18 * px)}" font-size="${12 * px}" font-weight="600" text-anchor="end" fill="${f.err ? '#c62828' : '#1a7a2e'}" stroke="#fff" stroke-width="${3 * px}" paint-order="stroke" pointer-events="none">${esc(say)}</text>`; }
  return s;
}
function stbLive(extra) {
  const svg = document.getElementById('plan'); if (!svg) return;
  let gr = svg.querySelector(':scope > g.guide.st-live');
  if (!gr) { gr = document.createElementNS('http://www.w3.org/2000/svg', 'g'); gr.setAttribute('class', 'guide st-live'); gr.setAttribute('pointer-events', 'none'); svg.appendChild(gr); }
  const D = ui.stBox, px = ui.px || 1; let s = extra || '';
  if (D && D.at && !D.A) s += `<circle class="md-snap nss" cx="${D.at.x}" cy="${D.at.y}" r="${5 * px}"/>`;
  const C = stbCorners(); if (C) s += stbBoxSVG(D.wid, D.side, C[0], C[1], stbStair(D.wid, D.side, C[0], C[1]));
  gr.innerHTML = s;
}
function stbFinish() {
  const D = ui.stBox, C = stbCorners(); if (!D || !C) return;
  const f = stbStair(D.wid, D.side, C[0], C[1]);
  if (f.err) { flash(f.err); D.A = null; D.down = false; stbLive(); stbHint(); return; }
  delete f._fit;
  ui.stBox = null; stbHint();
  mutate(() => { S.fixtures = S.fixtures || []; S.fixtures.push(f); stairFit(f); });
  ui.sel = { type: 'fixt', id: f.id }; render();
  flash(`Stairs added: ${stairSays(f)} Drag the box's edges to change it; pick the room they lead up to in its panel.`);
}
function stbDown(e) {
  if (!ui.stBox) return stbGripDown(e);
  const D = ui.stBox; if (ui.viewMode !== 'plan' || e.button === 1) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (e.button === 2) { if (D.A) { D.A = null; stbLive(); stbHint(); } else stbStop(); return; }
  if (e.button !== 0) return;
  const p = stbSnap(e.currentTarget, e);
  if (!D.A) {
    const b = typeof stdWallAt === 'function' ? stdWallAt(p) : null; if (!b) return;
    D.wid = b.w.id; D.side = b.side; D.A = p; D.at = p; D.down = true;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {}
    stbLive(); stbHint(); return;
  }
  D.at = p; stbFinish();
}
function stbMove(e) {
  if (ui.stGrip) return stbGripMove(e);
  if (!ui.stBox || ui.viewMode !== 'plan') return;
  ui.stBox.at = stbSnap(e.currentTarget, e); stbLive();
}
function stbUp(e) {
  if (ui.stGrip) return stbGripUp(e);
  const D = ui.stBox; if (!D || !D.down) return;
  D.down = false;
  // A drag makes the box in one go; a plain click waits for the other corner.
  const p = stbSnap(e.currentTarget, e);
  if (D.A && Math.hypot(p.x - D.A.x, p.y - D.A.y) > 12) { D.at = p; stbFinish(); }
}

/* ---------- Editing the box of a picked stair: drag an edge ---------- */
const stbPicked = () => { const s = ui.sel; if (!s || s.type !== 'fixt' || ui.viewMode !== 'plan') return null; const f = fixtById(s.id); return f && f.kind === 'stair' && f.sbox ? f : null; };
// The four edge handles: { k: 'a0'|'a1'|'b0'|'b1' (which side of the box), p (plan point) }.
function stbGrips(f, B) {
  const F = stbFrame(B.wall, B.side); if (!F) return [];
  const a0 = Math.min(B.a[0], B.b[0]), a1 = Math.max(B.a[0], B.b[0]), b0 = Math.min(B.a[1], B.b[1]), b1 = Math.max(B.a[1], B.b[1]);
  return [['a0', a0, (b0 + b1) / 2], ['a1', a1, (b0 + b1) / 2], ['b0', (a0 + a1) / 2, b0], ['b1', (a0 + a1) / 2, b1]].map(([k, a, b]) => ({ k, p: F.pt(a, b) }));
}
function stbGripSVG() {
  const f = stbPicked(); if (!f || ui.stGrip) return '';
  const B = stbBoxOf(f); if (!B) return '';
  const F = stbFrame(B.wall, B.side), px = ui.px || 1;
  const c = [F.pt(B.a[0], B.a[1]), F.pt(B.b[0], B.a[1]), F.pt(B.b[0], B.b[1]), F.pt(B.a[0], B.b[1])];
  return `<g class="st-grips"><polygon points="${polyPts(c)}" fill="none" stroke="#1f5fbf" stroke-width="${px}" stroke-dasharray="${5 * px} ${4 * px}" pointer-events="none"/>`
    + stbGrips(f, B).map(g => `<circle class="handle nss" cx="${r3(g.p.x)}" cy="${r3(g.p.y)}" r="${6 * px}"><title>Drag to change the box; the stairs re-fit</title></circle>`).join('') + '</g>';
}
function stbGripDown(e) {
  const f = stbPicked(); if (!f || e.button !== 0) return;
  const B = stbBoxOf(f); if (!B) return;
  const p = toWorld(e), tol = 9 * (ui.px || 1), g = stbGrips(f, B).find(q => Math.hypot(q.p.x - p.x, q.p.y - p.y) <= tol);
  if (!g) return;
  e.stopImmediatePropagation(); e.preventDefault();
  try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {}
  ui.stGrip = { id: f.id, k: g.k, B, nb: null };
}
// The box with edge k moved to the pointer (whichever corner holds that edge).
function stbGripBox(G, p) {
  const F = stbFrame(G.B.wall, G.B.side), q = F.fr(p), i = G.k[0] === 'a' ? 0 : 1, lo = G.k[1] === '0';
  const v = Math.round(q[i] * 4) / 4, A = G.B.a.slice(), Bb = G.B.b.slice();
  const aIsLo = A[i] <= Bb[i];
  if (lo === aIsLo) A[i] = v; else Bb[i] = v;
  return { a: A, b: Bb };
}
function stbGripMove(e) {
  const G = ui.stGrip, f = fixtById(G.id); if (!f) { ui.stGrip = null; return; }
  const nb = stbGripBox(G, toWorld(e)); G.nb = nb;
  stbLive(stbBoxSVG(G.B.wall, G.B.side, nb.a, nb.b, stbStair(G.B.wall, G.B.side, nb.a, nb.b, f)));
}
function stbGripUp() {
  const G = ui.stGrip; ui.stGrip = null; stbLive('');
  const f = fixtById(G.id); if (!f || !G.nb) { render(); return; }
  const nf = stbStair(G.B.wall, G.B.side, G.nb.a, G.nb.b, f);
  if (nf.err) { flash(nf.err); render(); return; }
  stbReplace(f, nf);
}
// Puts the re-fitted stair nf in place of f (same id, links, settings).
function stbReplace(f, nf) {
  delete nf._fit;
  mutate(() => {
    const i = S.fixtures.indexOf(f); if (i < 0) return;
    Object.keys(f).forEach(k => delete f[k]); Object.assign(f, nf);
    stairFit(f);
  });
  render();
  flash(`Stairs re-fit: ${stairSays(f)}`);
}
// Panel buttons: start from the other end of the box, turn toward the other side, or set the shape.
function stbFlip(id, how) {
  const f = fixtById(id); if (!f || !f.sbox) return;
  const B = stbBoxOf(f), longA = Math.abs(B.b[0] - B.a[0]) >= Math.abs(B.b[1] - B.a[1]);
  const i = how === 'end' ? (longA ? 0 : 1) : (longA ? 1 : 0), A = B.a.slice(), Bb = B.b.slice();
  [A[i], Bb[i]] = [Bb[i], A[i]];
  const nf = stbStair(B.wall, B.side, A, Bb, f);
  if (nf.err) { flash(nf.err); return; }
  stbReplace(f, nf);
}
function stbShape(id, v) {
  const f = fixtById(id); if (!f || !f.sbox) return;
  const B = stbBoxOf(f), keep = Object.assign({}, f, { sbox: Object.assign({}, B, { shape: v || undefined }) });
  if (!v) delete keep.sbox.shape;
  const nf = stbStair(B.wall, B.side, B.a, B.b, keep);
  if (nf.err) { flash(nf.err); return; }
  if (!v) delete nf.sbox.shape;
  stbReplace(f, nf);
}
function stbProps(f) {
  if (!f || f.kind !== 'stair' || !f.sbox) return '';
  const cur = f.sbox.shape || '', id = esc(f.id), opt = (v, l) => `<button class="btn sm${cur === v ? ' on' : ''}" data-act="v-stb-shape" data-id="${id}|${v}">${l}</button>`;
  return `<div class="psec box">${secHead('ruler', 'Box stairs', 'slate')}
    <div class="row-actions">${opt('', 'Fit to box')}${opt('straight', 'Straight')}${opt('L', 'L')}${opt('U', 'U')}</div>
    <div class="row-actions"><button class="btn sm" data-act="v-stb-end" data-id="${id}">${icon('flip')}Start from the other end</button>${stairDims(f).flights > 1 ? `<button class="btn sm" data-act="v-stb-turn" data-id="${id}">${icon('flip')}Turn the other way</button>` : ''}</div>
    <div class="note show">On the plan, drag the dots on the dashed box to make it longer, shorter or wider: the steps, landing and shape re-fit. To move the landing, change Treads in each flight.</div></div>`;
}

(function stbInit() {
  const hook = () => {
    const svg = document.getElementById('plan'); if (!svg || svg._stb) return; svg._stb = true;
    svg.addEventListener('pointerdown', stbDown, true);
    svg.addEventListener('pointermove', stbMove);
    svg.addEventListener('pointerup', stbUp);
    svg.addEventListener('contextmenu', e => { if (ui.stBox) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
  window.addEventListener('keydown', e => {
    const D = typeof ui === 'undefined' ? null : ui.stBox; if (!D || e.key !== 'Escape') return;
    e.stopImmediatePropagation(); if (D.A) { D.A = null; D.down = false; stbLive(); stbHint(); } else stbStop();
  }, true);
})();
// The plan draws the picked stair's box handles with the fixtures; the stair panel gets the Box stairs part.
if (typeof fixtPlanSVG === 'function') { const fpsB = fixtPlanSVG; fixtPlanSVG = function (...a) { return fpsB.apply(this, a) + (a[0] ? '' : stbGripSVG()); }; }
if (typeof stairProps === 'function') { const spB = stairProps; stairProps = function (f) { return spB(f) + stbProps(f); }; }
if (typeof vAct === 'function') {
  const vActStb = vAct;
  vAct = function (a, id) {
    if (a === 'v-st-box') { if (ui.stBox) stbStop(); else stbStart(); return true; }
    if (a === 'v-stb-end') { stbFlip(id, 'end'); return true; }
    if (a === 'v-stb-turn') { stbFlip(id, 'turn'); return true; }
    if (a === 'v-stb-shape') { const i = String(id).lastIndexOf('|'); stbShape(id.slice(0, i), id.slice(i + 1)); return true; }
    return vActStb(a, id);
  };
}
