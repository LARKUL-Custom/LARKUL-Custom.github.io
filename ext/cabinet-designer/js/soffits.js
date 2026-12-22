// 0.64.430 Soffits (Ayden 2026-12-15: "also i need a way to add soffits", "they might not be the total length of the
// ceiling", "there is a 12" soffit with crown attached at the top of that ... above the hood"). A soffit is a box down
// from the ceiling along part of a wall, out from the wall face: room.soffits [{ id, wall, side, a0, a1, d, tall, gap,
// mold }] (a0..a1 along the wall from its start, d out from the wall face, tall = how far down from the ceiling).
// One system for everything that meets it:
// - ceilMax (mainui.js) takes the soffit's bottom (less its own "Cabinets off it", 0 unless set) as the ceiling line for
//   every cabinet whose footprint is under it, so uppers, hoods and talls fit under it, Shift up stops at it and the
//   Helper / keepOffCeiling rules follow. Cabinets not under it keep the room's ceiling gap.
// - Ceiling lights over it hang from its bottom (ceilLowAt, lights.js).
// - Auto molding never crowns a cabinet tight under a soffit (moldCeilGap, build.js): there is no room for one.
// - Its crown (Crown pick) is a placed molding run (room.genMolds, g.sof = soffit id) kept on the soffit's top front
//   edge with returns on its open ends (soffitSync, in mutate), so it prices, cuts, draws, takes textures and tiers
//   like any other molding run.
// - Plan (dashed outline + tag), 3D/Realistic/Walk/photo (a box in the wall's look, hides with its wall in the
//   cutaway), elevations and print (soffits on the wall and the ends of soffits on the walls beside it).
// Draw it on the plan (Room tab › Soffits › Draw a soffit: click where it starts along a wall, then where it ends) or
// add one the length of a picked wall (wall panel › Soffits).
'use strict';

const SOF_TALL = 12, SOF_DEPTH = 14;
const sofRoom = () => (typeof curRoom === 'function' ? curRoom() : null);
const sofAll = () => S.soffits || [];
function sofList() { return sofAll().filter(s => s && wall(s.wall) && +s.a1 - +s.a0 > 0.5 && +s.d > 0 && +s.tall > 0); }
// Its ends along the wall, kept on the wall.
function sofSpan(s) { const w = wall(s.wall), L = w ? wg(w).L : 0; return { a0: Math.max(0, Math.min(L, +s.a0 || 0)), a1: Math.max(0, Math.min(L, +s.a1 || 0)) }; }
// Its footprint in the plan: along the wall from a0 to a1, from the wall face out d.
function sofPoly(s) {
  const w = wall(s.wall); if (!w) return null;
  const g = wg(w), f = (w.thick || 4) / 2, sd = +s.side || 1, { a0, a1 } = sofSpan(s);
  return [wallPt(w, g, sd, a0, f), wallPt(w, g, sd, a1, f), wallPt(w, g, sd, a1, f + +s.d), wallPt(w, g, sd, a0, f + +s.d)];
}
const sofMid = s => { const p = sofPoly(s); return p ? { x: p.reduce((a, q) => a + q.x, 0) / 4, y: p.reduce((a, q) => a + q.y, 0) / 4 } : null; };
// The ceiling it hangs from (the room's ceiling over its middle, stepped ceilings too) and its bottom.
function sofTop(s) { const m = sofMid(s); return m && typeof ceilAt === 'function' ? ceilAt(m.x, m.y) : (typeof ceilTallest === 'function' ? ceilTallest() : 96); }
const sofBottom = s => r3(sofTop(s) - (+s.tall || 0));
// 0.64.437 (Ayden 2026-12-15: the "brackets" by the hood are "just more crown"): cabinets stay the room's ceiling gap under a
// soffit unless its own gap is typed, so the uppers' crown fits between them and the soffit (auto molding sees it as the ceiling).
const sofGap = s => s.gap === undefined || s.gap === '' ? (typeof ceilGap === 'function' ? ceilGap() : 3) : Math.max(0, +s.gap || 0);
function sofInPoly(x, y, P) { let a = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const xi = P[i].x, yi = P[i].y, xj = P[j].x, yj = P[j].y; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) a = !a; } return a; }
// Two convex footprints overlap by more than tol each way (a cabinet only touching a soffit's end or edge isn't under it).
function sofOverlap(A, B, tol = 0.5) {
  const axes = [A, B].flatMap(P => P.map((p, i) => { const q = P[(i + 1) % P.length], dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1; return { x: -dy / l, y: dx / l }; }));
  return axes.every(n => { const pa = A.map(p => p.x * n.x + p.y * n.y), pb = B.map(p => p.x * n.x + p.y * n.y);
    return Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) > tol; });
}
// 0.64.623: only soffits in the same world count for an item s (a soffit or a cabinet): the job's see the job's, a ghost
// option's see the job's (less the pieces it stands in for) and its own, so a ghost pop-out never changes the job's crown
// ends or cabinets, and the job's never end at a ghost.
const sofSameWorld = (s, q) => (q.gplan ? q.gplan === s.gplan : !(s.gplan && typeof gplOutOf === 'function' && gplOutOf(q).includes(s.gplan)));
// The soffits over a cabinet's footprint.
function soffitsOver(c) {
  const L = sofList(); if (!L.length) return [];
  const P = typeof cabPoly === 'function' ? cabPoly(c) : null; if (!P) return [];
  // 0.64.623: a job cabinet fits under the job's soffits only (a ghost pop-out never shortens it); an option's cabinet under its own too.
  return L.filter(s => sofSameWorld(c, s)).filter(s => { const q = sofPoly(s); return q && sofOverlap(P, q); });
}
// Highest a cabinet's top may go under the soffits over it (Infinity with none): the soffit's bottom less its gap.
function soffitMax(c) { const L = soffitsOver(c); return L.length ? Math.min(...L.map(s => sofBottom(s) - sofGap(s))) : Infinity; }
// The lowest soffit bottom over a cabinet (Infinity with none).
function soffitBottomOver(c) { const L = soffitsOver(c); return L.length ? Math.min(...L.map(sofBottom)) : Infinity; }
// 0.64.590: the lowest soffit bottom over a spot a along a wall's face (Infinity with none): an end panel running up there.
function soffitBottomAt(wallId, side, a) {
  const L = sofList().filter(s => s.wall === wallId && (+s.side || 1) === (side || 1) && a >= +s.a0 - 1 && a <= +s.a1 + 1);
  return L.length ? Math.min(...L.map(sofBottom)) : Infinity;
}
// The ceiling over a plan spot, a soffit's bottom where there is one (lights hang from it).
function soffitAt(x, y) { let h = Infinity; sofList().forEach(s => { const P = sofPoly(s); if (P && sofInPoly(x, y, P)) h = Math.min(h, sofBottom(s)); }); return h; }
function ceilLowAt(x, y) { const c = typeof ceilAt === 'function' ? ceilAt(x, y) : 96; return Math.min(c, soffitAt(x, y)); }

/* ---------- Crown on the soffit: a placed molding run that follows it ---------- */
// An end is open (gets a return back to the wall) unless it stops at a wall that joins there.
// 0.64.438 (Covered Bridge talls wall): a wall's end face is also where it runs on in line into a hidden wall (a room open
// to the next one) or just stops, so an end at the face is shut only when a shown wall is right past it; else it returns.
// 0.64.442: the same test as every other molding end (wallShutAt, build.js).
function sofEndShut(s, a, dir) { const w = wall(s.wall); return !w || wallShutAt(w, +s.side || 1, a, dir, +s.d / 2); }
// 0.64.590 (Ayden 2026-12-18, Covered Bridge: "have the soffit bump out over the 24" cabinets like the walkthrough or the
// fridge"): a deeper soffit can run on from the end of a shallower one on the same wall (a bump-out). The soffit beside
// an end (touching it, same wall and side), or null.
function sofNextTo(s, a, dir) {
  return sofList().find(q => q !== s && sofSameWorld(s, q) && q.wall === s.wall && (+q.side || 1) === (+s.side || 1) && Math.abs((dir < 0 ? sofSpan(q).a1 : sofSpan(q).a0) - a) < 0.5) || null;
}
// Each end: open (a return back to the wall), back (the return stops at a shallower soffit's face beside it: back = how far
// out that face is), or shut (at a wall, or into a soffit as deep or deeper beside it: the crown dies into its side).
function sofOpenEnds(s) {
  const F = typeof wallFaces === 'function' ? wallFaces(s.wall, +s.side || 1) : { lo: -1e9, hi: 1e9 }, { a0, a1 } = sofSpan(s);
  // 0.64.664 (Ayden 2026-12-22, Covered Bridge: "molding needs to join at a 45 degree angle ... no clipping through each
  // other"): crown on the shallower soffit too = its return comes back to the face of that crown (bm = its depth), where
  // the two crowns miter (view3d intoRet). It came back to the soffit's face, behind that crown, and ran through it.
  const end = (a, dir, free) => { const q = sofNextTo(s, a, dir); if (!q) return { ret: free, back: 0, bm: 0 }; const qm = q.mold && molding(q.mold); return +q.d >= +s.d - 0.01 ? { ret: false, back: 0, bm: 0 } : { ret: true, back: +q.d, bm: qm ? +qm.d || 0 : 0 }; };
  const S0 = end(a0, -1, a0 > F.lo + 0.5 || !sofEndShut(s, a0, -1)), E1 = end(a1, 1, a1 < F.hi - 0.5 || !sofEndShut(s, a1, 1));
  return { retS: S0.ret, retE: E1.ret, backS: S0.back, backE: E1.back, bmS: S0.bm, bmE: E1.bm };
}
/* 0.64.590 (Ayden 2026-12-18, Covered Bridge: "the soffits need to have less than a 1/4" between the end of the first crown
   and the soffit" and "change all the soffits to 16" at least"): a soffit set to Fit the crown (s.fit) follows the crown
   on the cabinets under it: its bottom sits right on that crown's top (the crown dies into it, no gap) and its face is out
   at that crown's front edge (flush), never less deep than its Min depth (s.dMin, 16" unless typed). With no crowned
   cabinet under it, it keeps the size it has. */
const SOF_FIT_MIN = 16;
const sofPast = s => (s && +s.past > 0 ? +s.past : 0);
function sofFitOf(s) {
  if (!s.fit || typeof moldingRuns !== 'function') return null;
  const { a0, a1 } = sofSpan(s), sd = +s.side || 1;
  const R = moldingRuns().filter(r => !r.generic && !r.base && !r.rail && r.wall === s.wall && (+r.side || 1) === sd && Math.min(r.end, a1) - Math.max(r.start, a0) > 0.5);
  if (!R.length) return null;
  const top = Math.max(...R.map(r => (r.z || 0) + (r.h || 0))), front = Math.max(...R.map(r => (r.fz || 0) - (r.inset || 0) + ((r.m && r.m.d) || 0)));
  const min = s.dMin !== undefined && s.dMin !== '' && +s.dMin > 0 ? +s.dMin : SOF_FIT_MIN;
  // 0.64.664 (Ayden 2026-12-22, Covered Bridge only: "have it go 1/4 past the molding"): Past the crown (s.past) sets the
  // face that far out in front of the crown's front edge; 0 (flush) unless typed, so other jobs keep theirs.
  return { tall: r3(sofTop(s) - top), d: r3(Math.max(min, front + sofPast(s))) };
}
// Run in mutate: each soffit with a crown has one placed run (g.sof) on its top front edge; its spot and size follow
// the soffit, everything else on it (texture, tiers) stays as set. Runs whose soffit is gone or has no crown go.
function soffitSync() {
  const rm = sofRoom(); if (!rm) return;
  const sofs = sofAll(), G = rm.genMolds || [];
  if (!sofs.length && !G.some(g => g.sof)) return;
  sofs.forEach(s => { const f = s && wall(s.wall) ? sofFitOf(s) : null; if (f && f.tall > 0) { s.tall = f.tall; s.d = f.d; } });
  const keep = new Set();
  sofs.forEach(s => {
    if (!s || !s.mold || !molding(s.mold) || !wall(s.wall)) return;
    const m = molding(s.mold), { a0, a1 } = sofSpan(s), e = sofOpenEnds(s);
    let g = G.find(x => x.sof === s.id);
    if (!g) { g = { id: uid('gm'), sof: s.id }; G.push(g); }
    Object.assign(g, { wall: s.wall, side: +s.side || 1, off: r3(a0), len: r3(a1 - a0), mold: s.mold, z: r3(Math.max(0, sofTop(s) - (+m.h || 3))), d: r3(Math.max(0, +s.d - 0.75)), retS: e.retS, retE: e.retE, backS: r3(e.backS + (e.retS ? e.bmS : 0)), backE: r3(e.backE + (e.retE ? e.bmE : 0)) });
    // 0.64.623: its crown is in the soffit's ghost option, or gives way with it.
    ['gplan', 'gplOut'].forEach(k => { if (s[k]) g[k] = s[k]; else delete g[k]; });
    keep.add(g.id);
  });
  const left = G.filter(g => !g.sof || keep.has(g.id));
  if (left.length !== G.length || !rm.genMolds) rm.genMolds = left;
}

/* ---------- Boxes (Room tab and the wall panel) ---------- */
// rsof:<id> in forms.js. From the left and Length read as the wall's elevation shows it (from the inside face).
function soffitRef(id) {
  const s = sofAll().find(q => q.id === id); if (!s) return null;
  const F = () => (typeof wallFaces === 'function' && wall(s.wall) ? wallFaces(s.wall, +s.side || 1) : { lo: 0, hi: 0 });
  const left = () => ((+s.side || 1) === 1 ? +s.a0 - F().lo : F().hi - +s.a1);
  return {
    get wall() { return s.wall; }, set wall(v) { const w = wall(v); if (!w || v === s.wall) return; const len = +s.a1 - +s.a0, sd = typeof elevSide === 'function' ? elevSide(w) : 1, f = wallFaces(v, sd); s.wall = v; s.side = sd; s.a0 = r3(f.lo); s.a1 = r3(Math.min(f.hi, f.lo + len)); },
    get tall() { return s.tall; }, set tall(v) { if (v > 0) s.tall = v; },
    get bottom() { return sofBottom(s); }, set bottom(v) { const t = r3(sofTop(s) - v); if (t > 0) s.tall = t; },
    get d() { return s.d; }, set d(v) { if (v > 0) s.d = v; },
    // Kept between the wall's inside faces: a start past the end moves it back, a length past the end stops there.
    get left() { return r3(left()); }, set left(v) { const f = F(), len = Math.min(+s.a1 - +s.a0, f.hi - f.lo), x = Math.max(0, Math.min(f.hi - f.lo - len, v)); if ((+s.side || 1) === 1) { s.a0 = r3(f.lo + x); s.a1 = r3(s.a0 + len); } else { s.a1 = r3(f.hi - x); s.a0 = r3(s.a1 - len); } },
    get len() { return r3(+s.a1 - +s.a0); }, set len(v) { if (!(v > 0)) return; const f = F(); if ((+s.side || 1) === 1) s.a1 = r3(Math.min(f.hi, +s.a0 + v)); else s.a0 = r3(Math.max(f.lo, +s.a1 - v)); },
    get gap() { return sofGap(s); }, set gap(v) { if (v === '' || v === null || !isFinite(v)) delete s.gap; else s.gap = Math.max(0, +v); },
    get mold() { return s.mold || ''; }, set mold(v) { if (v) s.mold = v; else delete s.mold; },
    // 0.64.623: in a ghost option, or giving way to one (ghostplans.js), like any item.
    get gplan() { return s.gplan || ''; }, set gplan(v) { v = String(v || '').trim(); if (v) { s.gplan = v; delete s.gplOut; if (typeof gplEnsure === 'function') gplEnsure(v); } else delete s.gplan; },
    get gplOut() { return s.gplOut || ''; }, set gplOut(v) { v = String(v || '').trim(); if (v && !s.gplan) { s.gplOut = v; if (typeof gplOutOf === 'function') gplOutOf(s).forEach(gplEnsure); } else delete s.gplOut; },
    get fit() { return !!s.fit; }, set fit(v) { if (v) s.fit = true; else delete s.fit; },
    get past() { return sofPast(s); }, set past(v) { if (v === '' || v === null || !isFinite(v) || !(+v > 0)) delete s.past; else s.past = +v; },
    get dMin() { return s.dMin !== undefined && s.dMin !== '' ? +s.dMin : SOF_FIT_MIN; }, set dMin(v) { if (v === '' || v === null || !isFinite(v)) delete s.dMin; else s.dMin = Math.max(0, +v); },
  };
}
// 0.64.441 (Ayden 2026-12-15: "this is way too big"): one tight row per soffit, short labels (the long ones on hover).
function sofRow(s, i, withWall) {
  const R = 'rsof:' + s.id, ref = soffitRef(s.id), mo = [{ v: '', l: 'No crown' }, ...(S.moldings || []).map(m => ({ v: m.id, l: m.name }))];
  return `<div class="flr-row sof-row${ui.sofPick === s.id ? ' on' : ''}" data-sofrow="${s.id}"><div class="eyebrow">Soffit ${i + 1}${withWall ? '' : ` · ${esc(wallName(wall(s.wall)))}`}<button class="btn sm ghost icon-only" data-act="v-sof-del" data-id="${s.id}" title="Remove this soffit" aria-label="Remove soffit ${i + 1}">${icon('trash')}</button></div><div class="tightgrid">
    ${withWall ? fld('Wall', R, 'wall', s.wall, 'select', { options: S.walls.filter(w => !w.island).map(w => ({ v: w.id, l: wallName(w) })) }) : ''}
    ${fld('Depth', R, 'd', s.d, 'len', { title: 'Out from the wall' })}${fld('Tall', R, 'tall', s.tall, 'len', { title: 'Down from the ceiling' })}${fld('Bottom', R, 'bottom', ref.bottom, 'len', { title: 'Bottom off the floor' })}
    ${fld('From left', R, 'left', ref.left, 'len')}${fld('Length', R, 'len', ref.len, 'len')}${fld('Cab gap', R, 'gap', sofGap(s), 'len', { title: 'Cabinets under the soffit stay this far below it, room for their crown (the room\'s Cabinets off the ceiling unless typed; 0: right up to it)' })}
    ${fld('Crown', R, 'mold', s.mold || '', 'select', { options: mo })}
    ${fld('Ghost option', R, 'gplan', s.gplan || '', 'text', { ph: 'None: in the job', title: 'A ghost option this soffit is in: drawn while the option is shown, priced only as its What if' })}${s.gplan ? '' : fld('Gives way to', R, 'gplOut', s.gplOut || '', 'text', { ph: 'None', title: 'A ghost option that stands in for this soffit: while it is shown (or tried) this soffit is left out' })}
    ${fld('Fit crown', R, 'fit', !!s.fit, 'bool', { title: 'Bottom on the top of the crown on the cabinets under it, face flush with that crown\'s front (Depth and Tall follow it)' })}${s.fit ? fld('Min depth', R, 'dMin', ref.dMin, 'len', { title: 'Never less deep than this' }) + fld('Past the crown', R, 'past', ref.past, 'len', { title: 'Face this far out in front of the crown below (0 = flush)' }) : ''}</div></div>`;
}
function soffitBox() {
  const A = sofList(), drawing = !!ui.sofDraw;
  return `<div class="psec box">${secHead('ruler', 'Soffits', 'slate')}
    ${A.map((s, i) => sofRow(s, i, true)).join('') || '<div class="note show">No soffits in this room.</div>'}
    <div class="row-actions"><button class="btn sm${drawing ? ' on' : ''}" data-act="v-sof-draw" aria-pressed="${drawing}">${icon('plus')}${drawing ? 'Drawing… (Esc to stop)' : 'Draw a soffit'}</button></div>
    <div class="note">A box down from the ceiling along part of a wall. Draw it on the plan (click where it starts, then where it ends), or click one on the plan, elevation or 3D to pick it; on the plan drag its front edge for depth. Cabinets under it stay the ceiling gap below it; Crown runs along its top edge.</div></div>`;
}
// The wall panel's box: the soffits on this wall, and one more the length of the wall.
function soffitWallBox(w) {
  if (!w || w.island) return '';
  const A = sofList().filter(s => s.wall === w.id);
  return `<div class="psec box">${secHead('ruler', 'Soffits', 'slate')}${A.map((s, i) => sofRow(s, i, false)).join('')}
    <div class="row-actions"><button class="btn sm" data-act="v-sof-wall" data-id="${w.id}">${icon('plus')}Add a soffit on this wall</button><button class="btn sm" data-act="v-sof-draw">${icon('wall')}Draw one on the plan</button></div>
    ${A.length ? '' : '<div class="note">Adds one the length of the wall; then set where it starts and how long it is.</div>'}</div>`;
}
// A new soffit on a wall from a0 to a1: as deep as the uppers there plus 1", 12" tall, crown like the last soffit's.
function sofNew(wid, side, a0, a1) {
  // Over uppers (hoods too) when there are any there, else over the talls.
  const on = S.cabinets.filter(c => c.wall === wid && (c.side || 1) === side && c.cat !== 'Base' && !c.autoOf && c.off < a1 - 0.01 && c.off + c.w > a0 + 0.01);
  const ups = on.some(c => c.cat === 'Wall') ? on.filter(c => c.cat === 'Wall') : on;
  const last = sofAll().slice(-1)[0];
  const d = ups.length ? Math.ceil((Math.max(...ups.map(c => +c.d || 12)) + 1) * 2) / 2 : last ? +last.d : SOF_DEPTH;
  return { id: uid('sf'), wall: wid, side, a0: r3(Math.min(a0, a1)), a1: r3(Math.max(a0, a1)), d, tall: last ? +last.tall : SOF_TALL, ...(last && last.mold ? { mold: last.mold } : {}) };
}
function sofAdd(s) { mutate(() => { const rm = sofRoom(); rm.soffits = rm.soffits || []; rm.soffits.push(s); }); flash('Soffit added. Set its size and crown under Room › Soffits or on the wall.'); }

/* ---------- Picking a soffit (0.64.441) ---------- */
// Ayden 2026-12-15: "i need to be able to change the depth of the soffit". Its boxes were only under Room › Soffits and
// on its wall's panel, and nothing on the plan, elevation or 3D took a click on it. Now a click on a soffit anywhere picks
// it: the bottom panel's Molding tab opens on the soffit's boxes (Depth, Tall, Length...), and on the plan its front edge drags
// to set the depth (cabinets under it follow through mutate, like a typed depth).
function sofPick(id) {
  const s = sofAll().find(q => q.id === id); if (!s) return;
  // Like a molding run (moldPick): the bottom panel's Molding tab opens on its row (Ayden: "almost needs to be in the molding tab").
  ui.sel = null; ui.multi = []; ui.multiW = []; ui.sofPick = id; ui.elevWall = s.wall;
  ui.dock = 'molding'; ui.dockOpen = true; if (ui.dockMin) ui.dockMin = false;
  renderRoom();
  requestAnimationFrame(() => { const el = document.querySelector(`#dock [data-sofrow="${CSS.escape(id)}"]`); if (el) el.scrollIntoView({ block: 'nearest' }); });
}
// The soffit under a plan point: { s, edge } with edge when on its front edge (within tol), the depth handle.
function sofHitPlan(p, tol) {
  for (const s of sofList().slice().reverse()) {
    const P = sofPoly(s); if (!P) continue;
    const a = P[2], b = P[3], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
    const edge = Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k) <= tol;
    if (edge || inPoly(p, P)) return { s, edge };
  }
  return null;
}
// Depth with the front edge at p (out from the wall's room face), to the 1/4".
function sofDepthAt(s, p) {
  const w = wall(s.wall), g = wg(w), v = ((p.x - w.x1) * g.n.x + (p.y - w.y1) * g.n.y) * (+s.side || 1) - (w.thick || 4) / 2;
  return Math.max(1, Math.round(v * 4) / 4);
}
// 3D: the soffit nearest the camera under the cursor, if it is in front of everything else.
function sofHit3(v, cx, cy) {
  if (!v || !v.renderer || !sofAll().length) return null;
  const r = v.renderer.domElement.getBoundingClientRect(), m = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  const rc = new THREE.Raycaster(); rc.setFromCamera(m, v.cam);
  const shown = o => { for (let x = o; x; x = x.parent) if (x.visible === false) return false; return true; };
  const h = rc.intersectObjects(v.root.children, true).find(h => h.object.isMesh && shown(h.object) && !h.object.userData.noBounds && !(h.object.material && h.object.material.transparent && h.object.material.opacity < 0.5));
  if (!h) return null;
  for (let o = h.object; o; o = o.parent) if (o.userData && o.userData.soffit) return o.userData.soffit;
  return null;
}

/* ---------- Plan ---------- */
function soffitPlanSVG(fs) {
  const A = sofList(); if (!A.length) return '';
  return `<g class="p-sofs" pointer-events="none">${A.map(s => {
    const P = sofPoly(s), w = wall(s.wall), g = wg(w), sd = +s.side || 1, { a0, a1 } = sofSpan(s);
    const t = `Soffit ${fmtLen(s.tall)}" · ${fmtLen(sofBottom(s))}" up`, q = wallPt(w, g, sd, (a0 + a1) / 2, (w.thick || 4) / 2 + +s.d + fs * 0.9);
    let ang = Math.atan2(g.u.y, g.u.x) * 180 / Math.PI; if (ang > 90 || ang <= -90) ang += 180;
    return `<polygon class="p-sof nss${ui.sofPick === s.id ? ' sel' : ''}${s.gplan ? ' gpl-ghost' : ''}" points="${P.map(p => `${p.x},${p.y}`).join(' ')}"><title>${t}</title></polygon>`
      + (a1 - a0 > t.length * fs * 0.45 ? `<text class="p-sof-t" x="${q.x}" y="${q.y}" font-size="${fs * 0.75}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${ang} ${q.x} ${q.y})">${t}</text>` : '');
  }).join('')}</g>`;
}

/* ---------- Draw tool (plan): click where it starts along a wall, then where it ends ---------- */
// The wall nearest a plan spot (within 48" of its face, along its length) and the spot along it, snapped to the wall's
// inside faces and to the ends of uppers on it.
function sofWallAt(p, only) {
  let best = null;
  S.walls.forEach(w => {
    if (w.island || (only && w.id !== only)) return;
    const g = wg(w), dx = p.x - w.x1, dy = p.y - w.y1, t = dx * g.u.x + dy * g.u.y, n = dx * g.n.x + dy * g.n.y;
    if (!only && (t < -6 || t > g.L + 6 || Math.abs(n) > 48)) return;
    if (!best || Math.abs(n) < Math.abs(best.n)) best = { w, t, n };
  });
  if (!best) return null;
  const w = best.w, L = wg(w).L, side = only ? ui.sofDraw.a.side : Math.abs(best.n) > (w.thick || 4) / 2 ? (best.n > 0 ? 1 : -1) : elevSide(w);
  const F = wallFaces(w.id, side), snaps = [F.lo, F.hi];
  S.cabinets.forEach(c => { if (c.wall === w.id && (c.side || 1) === side && c.cat !== 'Base') snaps.push(c.off, c.off + c.w); });
  let a = Math.max(F.lo, Math.min(F.hi, best.t)), tol = 3 * (ui.px || 1) + 1.5, hit = null;
  snaps.forEach(v => { if (Math.abs(v - a) < tol && (!hit || Math.abs(v - a) < Math.abs(hit - a))) hit = v; });
  a = hit != null ? hit : Math.round(a * 4) / 4;
  return { wall: w.id, side, a: r3(Math.max(0, Math.min(L, a))) };
}
function sofHint() {
  const msg = !ui.sofDraw || ui.viewMode !== 'plan' ? '' : ui.sofDraw.a ? 'Click where the soffit ends along the same wall. <b>Right-click</b> or <b>Esc</b> drops the start.'
    : 'Click a wall where the soffit starts (on the room side). It snaps to the wall ends and the uppers. <b>Esc</b> or <button class="btn sm" data-act="v-sof-draw">Done</button>';
  let h = document.getElementById('sofhint'); const card = document.getElementById('plan-card');
  if (!msg) { if (h) h.hidden = true; return; }
  if (!h) { h = document.createElement('div'); h.id = 'sofhint'; h.className = 'mdimhint'; }
  if (card && h.parentNode !== card) card.appendChild(h);
  if (h._m !== msg) { h.innerHTML = msg; h._m = msg; }
  h.hidden = false;
}
function sofStart() {
  if (typeof WALK !== 'undefined' && WALK.on) return;
  if (typeof stopDrawing === 'function') stopDrawing();
  if (ui.mdim && typeof mdStop === 'function') mdStop();
  if (ui.flrDraw && typeof flrStop === 'function') flrStop();
  if (ui.stDraw && typeof stdStop === 'function') stdStop();
  if (ui.stBox && typeof stbStop === 'function') stbStop();
  ui.sofDraw = { a: null, at: null };
  if (ui.tab !== 'room') ui.tab = 'room'; // started from the Molding page
  if (ui.viewMode !== 'plan') setView('plan');
  render(); sofHint();
}
function sofStop() { ui.sofDraw = null; render(); sofHint(); }
function sofLive() {
  const svg = document.getElementById('plan'); if (!svg || !ui.sofDraw) return;
  let gq = svg.querySelector(':scope > g.guide.sof-live');
  if (!gq) { gq = document.createElementNS('http://www.w3.org/2000/svg', 'g'); gq.setAttribute('class', 'guide sof-live'); gq.setAttribute('pointer-events', 'none'); svg.appendChild(gq); }
  const { a, at } = ui.sofDraw, px = ui.px || 1; let s = '';
  if (at) { const w = wall(at.wall), g = wg(w), q = wallPt(w, g, at.side, at.a, (w.thick || 4) / 2); s += `<circle class="md-snap nss" cx="${q.x}" cy="${q.y}" r="${5 * px}"/>`; }
  if (a && at && at.wall === a.wall) {
    const tmp = sofNew(a.wall, a.side, a.a, at.a), P = sofPoly(tmp), m = sofMid(tmp);
    s += `<polygon class="p-sof live nss" points="${P.map(p => `${p.x},${p.y}`).join(' ')}"/><text class="p-sof-t" x="${m.x}" y="${m.y}" font-size="${11 * px}" text-anchor="middle" dominant-baseline="middle">${fmtLen(Math.abs(at.a - a.a))}</text>`;
  }
  gq.innerHTML = s;
}
function sofDown(e) {
  if (!ui.sofDraw || ui.viewMode !== 'plan' || e.button === 1) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (e.button === 2) { if (ui.sofDraw.a) { ui.sofDraw.a = null; sofLive(); sofHint(); } else sofStop(); return; }
  if (e.button !== 0) return;
  const p = sofWallAt(toWorld(e), ui.sofDraw.a ? ui.sofDraw.a.wall : null);
  if (!p) { flash('Click on or near a wall.'); return; }
  if (!ui.sofDraw.a) { ui.sofDraw.a = p; ui.sofDraw.at = p; sofLive(); sofHint(); return; }
  const a = ui.sofDraw.a; ui.sofDraw = null; sofHint();
  if (Math.abs(p.a - a.a) < 3) { flash('A soffit needs to be at least 3" long'); render(); return; }
  sofAdd(sofNew(a.wall, a.side, a.a, p.a));
}
function sofMove(e) { if (!ui.sofDraw || ui.viewMode !== 'plan') return; ui.sofDraw.at = sofWallAt(toWorld(e), ui.sofDraw.a ? ui.sofDraw.a.wall : null); sofLive(); }
(function sofInit() {
  const hook = () => {
    const svg = document.getElementById('plan'); if (!svg || svg._sof) return; svg._sof = true;
    svg.addEventListener('pointerdown', sofDown, true);
    svg.addEventListener('pointermove', sofMove);
    svg.addEventListener('contextmenu', e => { if (ui.sofDraw) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
  window.addEventListener('keydown', e => {
    if (typeof ui === 'undefined' || !ui.sofDraw || e.key !== 'Escape') return;
    e.stopImmediatePropagation(); if (ui.sofDraw.a) { ui.sofDraw.a = null; sofLive(); sofHint(); } else sofStop();
  }, true);
})();
if (typeof vAct === 'function') {
  const vActSof = vAct;
  vAct = function (a, id) {
    if (a === 'v-sof-draw') { if (ui.sofDraw) sofStop(); else sofStart(); return true; }
    if (a === 'v-sof-wall') { const w = wall(id); if (!w) return true; const sd = elevSide(w), F = wallFaces(w.id, sd); sofAdd(sofNew(w.id, sd, F.lo, F.hi)); return true; }
    if (a === 'v-sof-del') { mutate(() => { const rm = sofRoom(); rm.soffits = sofAll().filter(q => q.id !== id); if (!rm.soffits.length) delete rm.soffits; }); return true; }
    return vActSof(a, id);
  };
}

/* ---------- Price ---------- */
// 0.64.604 (Ayden 2026-12-19, Covered Bridge: "we need to make the soffit so come up with a price for that, its not a lot of
// craftmanship mostly just empty boxes hdm that are painted on the visible sides"; reverses 0.64.437 "design only, never
// priced"): a soffit is priced like a ceiling beam, by the sq ft of its box that shows: the face (length x tall), the
// bottom (length x depth) and each open end (depth x tall, less a shallower soffit's face beside it). That is HDM per sq
// ft + paint per sq ft + a light shop labor per sq ft, + install per foot. Every rate is on Libraries > Prices >
// Countertops and molding > Soffits (job override like every price line). A soffit marked Not in the price is $0.
const SOF_PX0 = { sofHdm: 6, sofPaint: 3, sofLab: 8, sofInstFt: 5 };
const SOF_PX_ROWS = [['sofHdm', 'Soffit box: HDM', '$ per sq ft'], ['sofPaint', 'Soffit paint (sides that show)', '$ per sq ft'], ['sofLab', 'Soffit labor', '$ per sq ft'], ['sofInstFt', 'Soffit install', '$ per ft']];
const sofPx = (ps, k) => numOr(((ps || {}).topSq || {})[k], SOF_PX0[k]);
function sofSqFt(s) {
  const { a0, a1 } = sofSpan(s), L = Math.max(0, a1 - a0), t = +s.tall || 0, d = +s.d || 0, e = sofOpenEnds(s);
  const endSq = (ret, back) => ret ? Math.max(0, d - (+back || 0)) * t : 0;
  return { L, sf: (L * t + L * d + endSq(e.retS, e.backS) + endSq(e.retE, e.backE)) / 144 };
}
function priceSoffits(ps) {
  return sofList().map((s, i) => {
    const { L, sf } = sofSqFt(s), ft = L / 12, name = `Soffit ${i + 1} (${fmtLen(L, 1)} long, ${fmtLen(+s.d)} deep × ${fmtLen(+s.tall)} tall`;
    if (s.noPrice) return { name: name + ', not in the price)', amount: 0, grp: 'own', sum: 'Soffits' };
    const rate = sofPx(ps, 'sofHdm') + sofPx(ps, 'sofPaint') + sofPx(ps, 'sofLab'), inst = ft * sofPx(ps, 'sofInstFt');
    return { name: `${name}, ${+sf.toFixed(1)} sq ft × ${money(rate)} HDM + paint + labor, install ${money(inst)})`, amount: Math.round((sf * rate + inst) * 100) / 100, grp: 'own', sum: 'Soffits' };
  });
}

/* ---------- 3D ---------- */
// 0.64.437 (Ayden 2026-12-15: "the soffit would probably be the cabinet color"; priced since 0.64.604): a soffit
// wears the finished look of the cabinets under it (else those on its wall, else the room's finish).
// 0.64.623: never a hood's (a stained wood hood under a soffit is its own finish; the soffit over it stays cabinet color).
function sofLookCab(s) {
  const P = sofPoly(s), on = S.cabinets.filter(c => !c.autoOf && c.wall === s.wall && (c.side || 1) === (+s.side || 1) && c.cat !== 'Base' && !(typeof hoodKind === 'function' && hoodKind(c)));
  return on.find(c => { const q = cabPoly(c); return q && P && sofOverlap(q, P); }) || on[0] || S.cabinets.find(c => !c.autoOf && c.cat !== 'Base') || null;
}
function sofMat(s) {
  const c = sofLookCab(s), m = typeof mat === 'function' && typeof finishRole === 'function' ? mat(finishRole(c, 'sheet')) : null;
  return m && typeof texLook === 'function' ? texLook(m, 'finished', c) : m;
}
// only (a Set of soffit ids): just those (a ghost option's, ghostplans.js gplSoffits3).
function soffits3(v, wallMat, edges, cutaway, only) {
  sofList().forEach(s => {
    if (only && !only.has(s.id)) return;
    const sm = edges ? sofMat(s) : null, material = sm && typeof mat3 === 'function' ? mat3(sm) : wallMat; // faded walls: the walls' see-through look
    const w = wall(s.wall), sd = +s.side || 1, { a0, a1 } = sofSpan(s), len = a1 - a0, top = sofTop(s), t = Math.min(+s.tall, top);
    const grp = wallGroup(w, sd, sd === 1 ? a0 : a1);
    const m = box3(len, t, +s.d, material, len / 2, top - t / 2, +s.d / 2, edges);
    m.castShadow = true; m.receiveShadow = true; grp.add(m);
    grp.userData.wall = true; grp.userData.soffit = s.id;
    if (cutaway && v.wallCuts && v.wallCuts[w.id]) grp.userData.cut = v.wallCuts[w.id];
    v.root.add(grp);
  });
}

/* ---------- Elevation ---------- */
// Each soffit that comes to this wall's face, seen from the room: on this wall its front, on a wall beside it its end.
function soffitElevSVG(w, side, L, fs) {
  const A = sofList(); if (!A.length) return '';
  const g = wg(w), t = (w.thick || 4) / 2;
  return A.map(s => {
    const P = sofPoly(s).map(p => { const dx = p.x - w.x1, dy = p.y - w.y1; return { u: dx * g.u.x + dy * g.u.y, n: (dx * g.n.x + dy * g.n.y) * side - t }; });
    const n0 = Math.min(...P.map(p => p.n)), n1 = Math.max(...P.map(p => p.n)); if (n1 < 0.5 || n0 > 2) return '';
    const a0 = Math.max(0, Math.min(...P.map(p => p.u))), a1 = Math.min(L, Math.max(...P.map(p => p.u))); if (a1 - a0 < 0.5) return '';
    const x = side === 1 ? a0 : L - a1, top = sofTop(s), bot = sofBottom(s), lbl = `Soffit ${fmtLen(s.tall)}"`;
    return `<rect class="ev-sof nss${ui.sofPick === s.id ? ' sel' : ''}${s.gplan ? ' gpl-ghost' : ''}" data-sof="${s.id}" x="${x}" y="${-top}" width="${a1 - a0}" height="${top - bot}"><title>${lbl}, bottom ${fmtLen(bot)}" off the floor</title></rect>`
      + (a1 - a0 > lbl.length * fs * 0.6 && top - bot > fs * 1.2 ? `<text class="ev-sof-t" x="${x + (a1 - a0) / 2}" y="${-(top + bot) / 2}" font-size="${fs * 0.85}" text-anchor="middle" dominant-baseline="middle" pointer-events="none">${lbl}</text>` : '');
  }).join('');
}
