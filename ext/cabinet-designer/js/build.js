// Build: wall geometry, front layout, parts and machining, countertop and molding runs.
'use strict';

/* ---------- Geometry ---------- */
function wg(w) {
  const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L = Math.hypot(dx, dy) || 1;
  const u = { x: dx / L, y: dy / L }; return { L, u, n: { x: -u.y, y: u.x } };
}
function wallPt(w, g, s, a, b) { return { x: w.x1 + g.u.x * a + g.n.x * s * b, y: w.y1 + g.u.y * a + g.n.y * s * b }; }
function cabPoly(c, o) {
  const w = wall(o ? o.wall : c.wall); if (!w) return null;
  const g = wg(w), s = o ? o.side : c.side, off = o ? o.off : c.off, f = w.thick / 2 + (c.outset || 0);
  return [wallPt(w, g, s, off, f), wallPt(w, g, s, off + c.w, f), wallPt(w, g, s, off + c.w, f + c.d), wallPt(w, g, s, off, f + c.d)];
}
function panelThick(c) { return (mat(panelFor(c).mat) || { thick: 0.75 }).thick; }
// One applied panel piece as a part: its length (up the end) and width (front to back, overhang and scribe included),
// and the notched outline when its back edge steps. Panel x runs up from the piece's bottom, y forward from its back edge.
// The scribe at the back is only there when the piece reaches the wall; a strip in front of a neighbour gets none, nor does
// an island panel reaching back past the cabinet (over a back panel or the cabinet behind it, 0.63.89).
// 0.63.4: a wall marked Scribe adds its scribe extra on top.
function panelGeom(c, end, pc, ps) {
  ps = ps || panelFor(c);
  const D = endDepth(c, end), dmin = Math.min(...pc.steps.map(q => q.d0)), sc = Math.abs(dmin) < 1e-6 ? ps.scribe + (typeof wallScribeX === 'function' ? wallScribeX(wall(c.wall)) : 0) : 0;
  const L = pc.z1 - pc.z0, W = D - dmin + ps.frontOverhang + sc, y = dd => dd - dmin + sc;
  const yb = q => q.d0 - dmin < 1e-6 ? 0 : r3(y(q.d0));
  let outline = null;
  if (pc.steps.some(q => Math.abs(q.d0 - dmin) > 1e-6)) {
    const pts = [];
    pc.steps.forEach(q => { pts.push({ x: r3(q.z0 - pc.z0), y: yb(q) }, { x: r3(q.z1 - pc.z0), y: yb(q) }); });
    pts.push({ x: L, y: W }, { x: 0, y: W });
    outline = pts.filter((q, i) => !i || Math.hypot(q.x - pts[i - 1].x, q.y - pts[i - 1].y) > 1e-4);
  }
  // A point on the piece, kept an inch inside its edges.
  const full = !outline && dmin < 1e-6 && pc.steps.length === 1;
  const inside = (x, yy) => full || x > 1 && x < L - 1 && yy < W - 1 && pc.steps.some(q => x + pc.z0 > q.z0 + 1 && x + pc.z0 < q.z1 - 1 && yy > yb(q) + 1);
  return { D, dmin, sc, L, W, y, yb, outline, inside, full };
}
// Applied panel spans along the wall: [a0, a1] for the viewer's left and right ends. explicitOnly skips automatic ones.
function panelSpans(c, explicitOnly) {
  const pt = panelThick(c), s = c.side, out = [];
  const leftA = s === 1 ? [c.off - pt, c.off] : [c.off + c.w, c.off + c.w + pt];
  const rightA = s === 1 ? [c.off + c.w, c.off + c.w + pt] : [c.off - pt, c.off];
  const on = end => explicitOnly ? panelMode(c, end) === 'on' : hasPanel(c, end);
  if (on('L')) out.push({ end: 'L', a: leftA });
  if (on('R')) out.push({ end: 'R', a: rightA });
  return out;
}
function panelPolys(c, explicitOnly) {
  // 0.58.27: neighbor checks ask every cabinet in the room for its "Always" panels; most have none, so skip the panel lookup.
  if (explicitOnly && panelMode(c, 'L') !== 'on' && panelMode(c, 'R') !== 'on') return [];
  const w = wall(c.wall); if (!w) return [];
  const g = wg(w), s = c.side, f = w.thick / 2 + (c.outset || 0), oh = panelFor(c).frontOverhang;
  return panelSpans(c, explicitOnly).map(({ end, a: [a0, a1] }) => {
    // A strip in front of a shallower neighbour starts at that neighbour's face.
    const pcs = explicitOnly ? null : panelPieces(c, end), d0 = pcs ? Math.min(...pcs.flatMap(pc => pc.steps.map(q => q.d0))) : 0, d1 = endDepth(c, end) + oh;
    return [wallPt(w, g, s, a0, f + d0), wallPt(w, g, s, a1, f + d0), wallPt(w, g, s, a1, f + d1), wallPt(w, g, s, a0, f + d1)];
  });
}
// Filler strips in plan: flush with the fronts, across the gap to the wall.
function fillerPolys(c) {
  const w = wall(c.wall); if (!w) return [];
  const g = wg(w), s = c.side, f = w.thick / 2 + (c.outset || 0), t = (mat(fillerMat(c)) || { thick: 0.75 }).thick;
  const b = f + c.d + frontOff(c); // 0.63.91: flush with the fronts, which stand 1/8 off the cabinet
  return fillersMade(c).map(fl => [wallPt(w, g, s, fl.a0, b), wallPt(w, g, s, fl.a1, b), wallPt(w, g, s, fl.a1, b + t), wallPt(w, g, s, fl.a0, b + t)]);
}
const fillerMat = c => finishRole(c, 'sheet');
// 0.58.38: the toe skin (or built-in toe kick) is a part you see, so it is cut from the cabinet's finish (Ayden 2026-11-19:
// it wasn't following the finish of the cabinet it's on). It stays in the template's toe material when the finish sheet is
// not the same thickness (within 1/16"), or is a bought door material.
// 0.64.83 (Ayden 2026-11-30: "toeskin should be automatically added on as a 3/4 material, wit follows the finish"): when the
// finish sheet is not 3/4 (or is bought), the toe skin takes the finish's other 3/4 sheet, else the 3/4 sheet of the same
// wood ("Red Oak Veneer 1/4" -> "Red Oak Veneer 3/4"), before falling back to the template's toe material.
function toeMat(c, mt) {
  mt = mt || cabMatTOf(c);
  const tm = mat(mt.toeKick) || mat(mt.carcass), fm = toeFinishSheet(c, tm ? tm.thick : 0.75);
  if (!fm || !tm || fm.id === tm.id) return tm;
  return fm;
}
// 0.64.458 (Ayden 2026-12-16, Covered Bridge bay banquette: "toe skin in this situation needs to cover all gaps"): where two
// cabinets meet at an angle (bay walls, angled runs, any wall joint) their toe skins sit back from the fronts, so straight
// skins leave a wedge open (or cross) at the joint. Each skin's end is run to where the two skins' faces meet, cut on the
// miter, so they close the gap the way a shop miters a toe at a corner. One rule for every cabinet with a toe skin (base and
// tall, toe on, on a wall); straight runs (same direction), back-to-back cabinets and angled corner cabinets (their own
// faced toe, corner.js) are untouched. Returns null (plain W-long skin) or the skin's outline ends in the cabinet's own x:
// 0.64.508 (Ayden 2026-12-17, Covered Bridge island ID-6.7 "continuous flush furniture plinth" and the vanity ID-6.16
// "arched bottom rails + feet"): a cabinet on legs may have its toe skin flush with its fronts (toeFlush: the front's
// thickness in front of the box, a furniture plinth) instead of set back, and its bottom edge cut in an arch between
// two feet (toeArch: how far the arch rises, toeFootW: each foot's width, 3" to start). Look and cut note only: the skin
// is the same board (its blank is cut as before; the arch is marked on it), and the box and its legs do not change.
// The setback the toe skin sits at.
function toeSb(c, p) { p = p || effParams(c); return p.toeFlush === 'on' && onFeet(c, p) ? -frontThick(c) : (+p.toeKickSetback || 0); }
// The arch cut in a toe skin's bottom edge, or null: { rise, foot } (rise kept 3/4" short of the skin's height).
function toeArchOf(c, p) { p = p || effParams(c); const tk = +p.toeKickHeight || 0, r = Math.min(+p.toeArch || 0, tk - 0.75), f = +p.toeFootW > 0 ? +p.toeFootW : 3; return r > 0.1 && onFeet(c, p) && c.w > 2 * f + 2 ? { rise: r3(r), foot: f } : null; }
// { f0, b0, f1, b1 } = front/back face x at the left (x=0) and right (x=W) ends, and a0/a1 = each end's cut, degrees off square.
function toeFrame(c) {
  if (!c || !c.wall || typeof toeSkinable !== 'function' || !toeSkinable(c) || (typeof hasCabShape === 'function' && hasCabShape(c))) return null;
  const p = effParams(c); if (p.toeSkin === 'off' || !(+p.toeKickHeight > 0)) return null;
  const w = wall(c.wall); if (!w) return null;
  const g = wg(w), s = c.side === -1 ? -1 : 1, O = wallPt(w, g, s, s === 1 ? c.off : c.off + c.w, w.thick / 2 + (c.outset || 0));
  const ux = { x: s * g.u.x, y: s * g.u.y }, uz = { x: s * g.n.x, y: s * g.n.y };
  const zf = c.d - (typeof ffThick === 'function' ? ffThick(c) : 0) - toeSb(c, p), t = (toeMat(c) || { thick: 0.75 }).thick;
  return { c, O, ux, uz, zf, zb: zf - t, W: c.w, P: (x, z) => ({ x: O.x + ux.x * x + uz.x * z, y: O.y + ux.y * x + uz.y * z }) };
}
// 0.64.564 (Ayden 2026-12-18): a toe-height filler (Mozaik BTH, or a to-the-floor one built at the toe, fillerToeH) beside
// this cabinet on its run: the skin runs on under it, to the filler's middle when a toe-skinned cabinet stands on its far
// side (the two skins meet there), else across its whole width. In the cabinet's own x: how far past end e (0 left, 1 right).
const TOE_FILL_TOUCH = 0.5;
// 0.64.737 (Ayden 2026-12-28): the cabinet's own filler at that end (fillersMade) that stops at the toe: the skin runs on
// under it to the wall, and under its end panel when that stops at the toe too. A panel to the floor stops it at the box.
function toeUnderOwn(c, e) {
  const end = e ? 'R' : 'L', fl = typeof fillersMade === 'function' ? fillersMade(c).find(f => f.end === end) : null;
  const pan = typeof hasPanel === 'function' && hasPanel(c, end);
  if (pan && endToFloor(c, end, 'panel')) return 0;
  const pt = pan ? panelThick(c) : 0;
  return fl && fillerToe(c, end) > 0 ? r3(pt + fl.gap) : pt;
}
function toeUnderFiller(c, e) {
  const own = toeUnderOwn(c, e); if (own > 0) return own;
  const s = c.side === -1 ? -1 : 1, pe = (e === 1) === (s === 1) ? c.off + c.w : c.off, toRight = pe > c.off + c.w / 2;
  const run = (S.cabinets || []).filter(k => k !== c && !k.autoOf && k.wall === c.wall && k.side === c.side && Math.abs((+k.elev || 0) - (+c.elev || 0)) < 0.5);
  const toeFill = k => k.moz && (mozDef(k.moz) || {}).group === 'filler' && (/-bth-(left|right)$/.test(k.moz) || (typeof fillerToeH === 'function' && fillerToeH(k) > 0));
  const F = run.find(k => toeFill(k) && Math.abs(toRight ? k.off - pe : k.off + k.w - pe) < TOE_FILL_TOUCH); if (!F) return 0;
  const fe = toRight ? F.off + F.w : F.off, far = run.some(k => k !== F && Math.abs(toRight ? k.off - fe : k.off + k.w - fe) < TOE_FILL_TOUCH && toeFrame(k));
  return r3((toRight ? fe - pe : pe - fe) / (far ? 2 : 1));
}
function toeEnds(c) {
  const A = toeFrame(c); if (!A) return null;
  const ex = [toeUnderFiller(c, 0), toeUnderFiller(c, 1)];
  const others = (S.cabinets || []).filter(n => n !== c && n.id !== c.id && Math.abs((n.elev || 0) - (c.elev || 0)) < 0.5).map(toeFrame).filter(Boolean);
  if (!others.length) return ex[0] > 0 || ex[1] > 0 ? { f0: -ex[0], b0: -ex[0], f1: A.W + ex[1], b1: A.W + ex[1], a0: 0, a1: 0 } : null;
  // Where line (P + u*a) meets line (Q + v*b): a along the first.
  const meet = (P, u, Q, v) => { const den = u.x * v.y - u.y * v.x; if (Math.abs(den) < 1e-9) return null; return ((Q.x - P.x) * v.y - (Q.y - P.y) * v.x) / den; };
  const out = { f0: 0, b0: 0, f1: A.W, b1: A.W, a0: 0, a1: 0 }; let any = false;
  [0, 1].forEach(e => {
    const xe = e ? A.W : 0; let best = null;
    others.forEach(B => {
      const sn = A.ux.x * B.ux.y - A.ux.y * B.ux.x, cs = A.ux.x * B.ux.x + A.ux.y * B.ux.y;
      if (Math.abs(sn) < 0.035 || cs < -0.2) return;                       // same direction (a straight run) or facing back
      const lim = 2 * (Math.max(A.c.d - A.zb, B.c.d - B.zb)) + 1, turn = Math.atan2(Math.abs(sn), cs) * 180 / Math.PI;
      // Along A's face lines to B's, and along B's front line to A's.
      const af = meet(A.P(0, A.zf), A.ux, B.P(0, B.zf), B.ux), bf = meet(B.P(0, B.zf), B.ux, A.P(0, A.zf), A.ux);
      if (af === null || bf === null) return;
      // They meet at this end of A, somewhere along B's skin (not a far-off crossing of two long walls).
      const d = Math.abs(af - xe); if (d > lim || bf < -lim || bf > B.W + lim || (best && d >= best.d)) return;
      // B's skin ends here too (a bay, an L where the fronts meet): both run to the miter, the back faces meet. B's skin
      // runs on past (A butts into a blind corner's face): A stops against B's skin, front and back at its front face.
      const bEnd = Math.min(Math.abs(bf), Math.abs(bf - B.W)) <= lim, ab = meet(A.P(0, A.zb), A.ux, B.P(0, bEnd ? B.zb : B.zf), B.ux);
      if (ab === null || Math.abs(ab - xe) > lim) return;
      best = { d, af, ab, ang: bEnd ? turn / 2 : Math.abs(90 - turn) };
    });
    if (!best) { if (ex[e] > 0) { if (e) { out.f1 = out.b1 = A.W + ex[e]; } else { out.f0 = out.b0 = -ex[e]; } any = true; } return; }
    if (e) { out.f1 = best.af; out.b1 = best.ab; out.a1 = best.ang; } else { out.f0 = best.af; out.b0 = best.ab; out.a0 = best.ang; }
    any = true;
  });
  return any ? out : null;
}
const toeWood = m => String((m && m.name) || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\b\d+(\.\d+)?\s*\/\s*\d+\b|\d+(\.\d+)?\s*("|in|mm)?/g, ' ')
  .replace(/\b(veneer|ply|plywood|sheet|panel|core|mdf core|prefinished)\b/g, ' ').replace(/\s+/g, ' ').trim();
function toeFinishSheet(c, thick) {
  const ok = m => m && !m.doorBuy && (!m.kind || m.kind === 'sheet') && Math.abs(m.thick - thick) <= 0.07;
  const f = typeof finishOf === 'function' ? finishOf(c || null) : null, fm = mat(finishMat(c));
  if (ok(fm)) return fm;
  if (f) { const r = ['sheet', 'panel', 'front', 'solid'].map(k => mat(f[k])).find(ok); if (r) return r; }
  const w = toeWood(fm); if (!w) return null;
  return (S.materials || []).find(m => ok(m) && toeWood(m) === w) || null;
}
// The material a cabinet's show parts are made in: the room's finish pick, else its door style's material.
const finishMat = c => finishRole(c, 'sheet');
function segDist(p, w) {
  const g = wg(w); const t = (p.x - w.x1) * g.u.x + (p.y - w.y1) * g.u.y;
  const tc = Math.max(0, Math.min(g.L, t));
  const q = { x: w.x1 + g.u.x * tc, y: w.y1 + g.u.y * tc };
  return { d: Math.hypot(p.x - q.x, p.y - q.y), t, side: ((p.x - w.x1) * g.n.x + (p.y - w.y1) * g.n.y) >= 0 ? 1 : -1, g };
}
function inPoly(p, poly) {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) ins = !ins;
  }
  return ins;
}
const vOverlap = (a, b) => Math.min(a.elev + a.h, b.elev + b.h) - Math.max(a.elev, b.elev) > 0.01;
/* ---------- End caps ---------- */
// A short return at either end of a wall, so a run can stop against it without drawing a whole wall.
// End caps come out 26" from the wall, a 24" deep cabinet plus a countertop's overhang.
const CAP_LEN = 26;
const capDefaults = w => ({ on: false, len: CAP_LEN, thick: w.thick, height: w.height, side: 1 });
// True when another wall starts or ends at this wall's start ('S') or end ('E'). A joined end is a corner, so it gets no end cap.
function wallEndJoined(w, end) {
  const x = end === 'S' ? w.x1 : w.x2, y = end === 'S' ? w.y1 : w.y2;
  return S.walls.some(k => k !== w && [[k.x1, k.y1], [k.x2, k.y2]].some(([a, b]) => Math.hypot(a - x, b - y) < 0.5));
}
// 0.64.648: walls disconnected by hand (w.apart, layout.js) touch without joining.
const wallsApartB = (a, b) => typeof wallsApart === 'function' && wallsApart(a, b);
/* 0.64.442 (Ayden 2026-12-15, Covered Bridge kitchen: "molding still doesnt run to the back consistently"): a molding
   end at a wall's end face took "another wall shares this end point" (wallEndJoined) as a wall standing there. A wall
   also shares its end with a hidden wall it runs on into (a room open to the next one) or with one in line, so the crown
   on the broom tall (#102) stopped in the air with no return. One test for every run end (cabinet crown and base runs,
   soffit crown): the end is shut only when a shown wall stands right past it, out where the run is (dist from the wall
   face). Anything else is open and returns. */
function wallShutAt(w, side, a, dir, dist) {
  if (!w) return true;
  const g = wg(w), p = wallPt(w, g, side || 1, a + dir, (w.thick || 4) / 2 + Math.max(0.25, dist || 0));
  return S.walls.some(q => {
    if (q.id === w.id || q.hidden || q.island) return false;
    const dx = q.x2 - q.x1, dy = q.y2 - q.y1, L2 = dx * dx + dy * dy || 1, k = Math.max(0, Math.min(1, ((p.x - q.x1) * dx + (p.y - q.y1) * dy) / L2));
    return Math.hypot(p.x - (q.x1 + dx * k), p.y - (q.y1 + dy * k)) <= (+q.thick || 4) / 2 + 0.25;
  });
}
/* 0.64.360 (Ayden 2026-12-11: "the next wall run i get to isnt joined to the wall i just did"): two walls that share an
   end meet in a miter at any angle. Every wall used to be a box running half its thickness past both ends, which only
   looks joined at 90 degrees: at 45 degrees the boxes overlapped with a notch and a corner sticking out. wallEndCut gives
   where each face of a wall stops at one end; wallPoly (plan, paper, what keeps cabinets out) and fixtWall3 (3D, Walk,
   photos) are both built from it. An open end, a tee (three or more walls at one point), a see-through line and a very
   sharp corner keep the square end; walls in line meet flush at the shared point. */
function wallJoinAt(w, end) {
  if (w.hidden) return null;
  const x = end === 'S' ? w.x1 : w.x2, y = end === 'S' ? w.y1 : w.y2, near = (a, b) => Math.hypot(a - x, b - y) < 0.5, out = [];
  (S.walls || []).forEach(k => { if (k === w || k.hidden || wallsApartB(w, k)) return; if (near(k.x1, k.y1)) out.push({ k, end: 'S' }); else if (near(k.x2, k.y2)) out.push({ k, end: 'E' }); });
  return out.length === 1 ? out[0] : null;
}
// Along-wall positions where the wall's faces stop at one end: lo on the -n face (b = -thick/2), hi on the +n face.
function wallEndCut(w, end) {
  const g = wg(w), h = w.thick / 2, aJ = end === 'S' ? 0 : g.L, sq = end === 'S' ? { lo: -h, hi: -h } : { lo: g.L + h, hi: g.L + h };
  const j = wallJoinAt(w, end); if (!j || !(h > 0)) return sq;
  const k = j.k, gk = wg(k), hk = (+k.thick || 0) / 2, J = { x: aJ ? w.x2 : w.x1, y: aJ ? w.y2 : w.y1 };
  // Directions away from the joint along each wall.
  const dw = end === 'S' ? g.u : { x: -g.u.x, y: -g.u.y }, dk = j.end === 'S' ? gk.u : { x: -gk.u.x, y: -gk.u.y };
  const cr = dw.x * dk.y - dw.y * dk.x, dot = dw.x * dk.x + dw.y * dk.y;
  if (Math.abs(cr) < 0.02) return dot < 0 ? { lo: aJ, hi: aJ } : sq;
  // A face on the left of this wall's direction meets the other wall's face on the right of its direction, and the other way.
  const at = b => {
    const sw = (end === 'S' ? 1 : -1) * Math.sign(b), kn = { x: -dk.y * -sw, y: dk.x * -sw };
    const p = { x: J.x + g.n.x * b, y: J.y + g.n.y * b }, q = { x: J.x + kn.x * hk, y: J.y + kn.y * hk };
    const d = g.u.x * dk.y - g.u.y * dk.x, s = ((q.x - p.x) * dk.y - (q.y - p.y) * dk.x) / d;
    return aJ + s;
  };
  const lo = at(-h), hi = at(h), lim = 4 * Math.max(h, hk);
  // Past about 30 degrees the point would run far out: square end.
  if (Math.abs(lo - aJ) > lim || Math.abs(hi - aJ) > lim) return sq;
  return { lo, hi };
}
/* 0.64.363 (Ayden 2026-12-11: "i cant connect a wall to the back of another one without it removing the end caps"):
   an end cap goes only where a joined wall would take its place. Every joined end used to lose its cap, so a wall
   joined on from behind (on the side away from the cap) took the cap off the room side. Now the cap stays unless a
   wall joined at that end runs out on the cap's side or straight on. side = the cap's side (+1 = the n side). */
function capEndFree(w, end, side) {
  const x = end === 'S' ? w.x1 : w.x2, y = end === 'S' ? w.y1 : w.y2, g = wg(w), s = side === -1 ? -1 : 1;
  return !(S.walls || []).some(k => k !== w && [[k.x1, k.y1, k.x2, k.y2], [k.x2, k.y2, k.x1, k.y1]].some(([a, b, c, d]) =>
    Math.hypot(a - x, b - y) < 0.5 && ((c - a) * g.n.x + (d - b) * g.n.y) * s > -0.5));
}
// The side a wall end's cap is on, or would be on when it is turned on (the cabinet side, like the wall panel sets).
const capSideOf = (w, end) => { const cp = w['cap' + end]; return cp && (cp.side === 1 || cp.side === -1) ? cp.side : elevSide(w); };
// Does something stand at this end of a wall line (another wall joined to it or within reach of it)? 0.63.29.
function wallEndStops(w, end) {
  if (wallEndJoined(w, end)) return true;
  const p = end === 'S' ? { x: w.x1, y: w.y1 } : { x: w.x2, y: w.y2 };
  return S.walls.some(k => k !== w && !k.island && !k.hidden && segDist(p, k).d < (k.thick || 4.5) / 2 + (w.thick || 4.5) / 2 + 1);
}
function capsOf(w) {
  const h = w.thick / 2, L = wg(w).L, out = [];
  [['S', w.capS], ['E', w.capE]].forEach(([end, cp]) => {
    if (!cp || !cp.on || !capEndFree(w, end, cp.side)) return;
    const t = cp.thick > 0 ? cp.thick : w.thick, a0 = end === 'S' ? -h : L + h - t;
    out.push({ end, a0, a1: a0 + t, t, side: cp.side === -1 ? -1 : 1, len: cp.len > 0 ? cp.len : CAP_LEN, height: cp.height > 0 ? cp.height : w.height, inner: end === 'S' ? a0 + t : a0 });
  });
  // Custom caps sit anywhere along the wall; a is the along-wall position of the face nearer the wall start.
  (w.caps || []).forEach(cp => {
    const t = cp.thick > 0 ? cp.thick : w.thick, a0 = Math.max(-h, Math.min(L + h - t, +cp.a || 0));
    out.push({ end: 'C', id: cp.id, a0, a1: a0 + t, t, side: cp.side === -1 ? -1 : 1, len: cp.len > 0 ? cp.len : CAP_LEN, height: cp.height > 0 ? cp.height : w.height, inner: a0 });
  });
  return out;
}
function capPoly(w, cp) {
  const g = wg(w), f = w.thick / 2;
  return [wallPt(w, g, cp.side, cp.a0, f), wallPt(w, g, cp.side, cp.a1, f), wallPt(w, g, cp.side, cp.a1, f + cp.len), wallPt(w, g, cp.side, cp.a0, f + cp.len)];
}
// Viewer-facing x of a cabinet in its wall's elevation.
const elevX = (c, L) => c.side === 1 ? c.off : L - c.off - c.w;
/* ---------- Fronts ---------- */
const falseOn = c => !!c && c.falseFront === 'on';
// 0.64.3 (Ayden 2026-11-26: "we always give the sink top drawer a false handle to look more fitting, and it also follows
// reduced rail rules and other top drawer rules"): a false front in a base cabinet's top row of fronts (the sink base's
// tip-out panel) gets a drawer pull unless its row says no pull (row.pull false), and a false front with a pull counts as
// a drawer: drawer style, top drawer style and the style's Top drawer fronts rules. Mozaik's own pull choice comes in
// as row.pull (mozimport.js).
const falsePullDefault = (c, r, top) => !!r && r.type === 'false' && (r.pull === true || (r.pull !== false && top && !!c && c.cat === 'Base'));
const drawerLike = f => !!f && (f.type === 'drawer' || (f.type === 'false' && (f.was ? f.was === 'drawer' : !f.apron && !!f.pull)));
// Is there an end panel at this end (viewer's L or R): an automatic one, or a panel product butted against it.
let panelBesideBusy = 0;
function panelBeside(c, end) {
  if (!c || !c.wall || c.made || c.moz) return false;
  if (c.pItems && c.pItems[end]) return true;
  const dir = (end === 'L') === ((c.side || 1) === 1) ? -1 : 1, at = dir < 0 ? c.off : c.off + c.w;
  if ((S.cabinets || []).some(k => k !== c && k.made === 'panel' && k.wall === c.wall && (k.side || 1) === (c.side || 1)
    && Math.abs((dir < 0 ? k.off + k.w : k.off) - at) < 0.1 && Math.min(k.elev + k.h, c.elev + c.h) - Math.max(k.elev, c.elev) > 1)) return true;
  if (panelBesideBusy || typeof hasPanel !== 'function') return false;
  panelBesideBusy++; try { return hasPanel(c, end) || (typeof panelCarried === 'function' && panelCarried(c, end)); } catch (e) { return false; } finally { panelBesideBusy--; }
}
// Every front of a cabinet's face, with linked fronts tied to the front they open with (linkFronts).
function computeFronts(c, p) { return linkFronts(c, ledFronts(c, frontExtend(c, frontEndTrim(c, faceFronts(c, p))))); }
// 0.64.739 (Ayden 2026-12-28: "if it has leds the doors are 1\" taller and hang 1\" lower", "so the doors need to be 1\"
// taller so they can hang 1\" lower"): an upper with an LED strip under it has the fronts at the bottom of its box run on
// down by the shop's LED drop (upperPanelDrop, shopset.js: the same drop as its end panels), to hide the strip. Their
// tops stay where they are. Like Extend (f.ext): the opening behind stays where the layout put it, so the hinges stay on
// the box, a drawer keeps its box, and cut sizes, CNC, price, 3D, elevations and print all read the taller front.
// Inset fronts sit in their opening and don't drop.
function ledFronts(c, fs) {
  if (!fs || !fs.length || !c || c.cat !== 'Wall' || typeof upperPanelDrop !== 'function') return fs;
  if (typeof insetOn === 'function' && insetOn(c)) return fs;
  const d = upperPanelDrop(c); if (!(d > 0.001)) return fs;
  const out = fs.map(f => {
    if (!f || f.face || f.apron || f.type === 'open' || !isFinite(f.z0) || f.z0 > 1) return f;
    const g = Object.assign({}, f, { z0: r3(f.z0 - d), ext: f.ext || { x0: f.x0, x1: f.x1, z0: f.z0, z1: f.z1 }, led: d });
    if (f.type === 'drawer' && !isFinite(f.boxZ0)) { g.boxZ0 = f.z0; if (!isFinite(f.boxZ1)) g.boxZ1 = f.z1; }
    return g;
  });
  Object.keys(fs).forEach(k => { if (!/^\d+$/.test(k)) out[k] = fs[k]; });
  return out;
}
// 0.64.596 (Ayden 2026-12-19: "in the face options of doors i need to have adjustment options to extend the door size in
// directions"): a face section's Extend top / bottom / left / right (leaf.extT, extB, extL, extR, inches; less than 0
// pulls the edge in) moves that edge of its fronts past where the face layout put it: top and bottom on every front of
// the section, left on its leftmost front and right on its rightmost. ONE step every front reader goes through
// (computeFronts): cut sizes, CNC, edge banding, price, pulls, hinges, 3D, elevations and print all read the extended
// front. What stays where the layout put it: the opening behind the front, so a drawer keeps its box (boxZ0/boxZ1) and
// partitions, stretchers and shelves don't move. f.ext keeps the front's layout size, for the Face tab's size boxes.
const FRONT_EXT = [['extT', 'Top'], ['extB', 'Bottom'], ['extL', 'Left'], ['extR', 'Right']];
const frontExtOf = lf => { if (!lf) return null; let o = null; FRONT_EXT.forEach(([k]) => { const v = +lf[k]; if (isFinite(v) && Math.abs(v) > 0.001) (o = o || {})[k] = v; }); return o; };
function frontExtend(c, fs) {
  if (!fs || !fs.length || !(c.rows || []).some(r => frontExtOf(r) || (r.cols || []).some(q => frontExtOf(q) || (q.rows || []).some(frontExtOf)))) return fs;
  const out = fs.map(f => {
    if (!f || f.face || f.apron || !(f.row >= 0) || !isFinite(f.x0) || !isFinite(f.x1)) return f;
    const e = frontExtOf(faceLeafAt(c, frontSec(f))); if (!e) return f;
    const n = Math.max(1, f.n | 0), x0 = f.x0 - (f.idx === 0 ? e.extL || 0 : 0), x1 = f.x1 + (f.idx === n - 1 ? e.extR || 0 : 0);
    const z0 = f.z0 - (e.extB || 0), z1 = f.z1 + (e.extT || 0);
    if (x1 - x0 < 2 || z1 - z0 < 2) return f;
    const g = Object.assign({}, f, { x0: r3(x0), x1: r3(x1), z0: r3(z0), z1: r3(z1), ext: { x0: f.x0, x1: f.x1, z0: f.z0, z1: f.z1 } });
    if (f.type === 'drawer') { if (!isFinite(f.boxZ0)) g.boxZ0 = f.z0; if (!isFinite(f.boxZ1)) g.boxZ1 = f.z1; }
    return g;
  });
  Object.keys(fs).forEach(k => { if (!/^\d+$/.test(k)) out[k] = fs[k]; });   // overfull, rowZ, ff ride on the list
  return out;
}
// Buildable audit 2026-12-27 ("Door Extend has no limits"): what an extended front runs into, as notes for the
// build's warnings. Sizes are left as set (an extend is a choice): a front below the floor, up into the countertop over a
// base, past the box's end (over the next cabinet's front, or hanging in the open), or any outward extend on an inset
// cabinet (an inset front bigger than its opening can't close).
function frontExtendNotes(c, p, fronts) {
  const out = [], ext = (fronts || []).filter(f => f && f.ext && !f.face); if (!ext.length) return out;
  const nm = f => (f.type === 'drawer' ? 'drawer front' : f.type === 'false' ? 'false front' : 'door') + ` at ${fmtLen(f.ext.z0, 1)}`;
  const say = m => { if (!out.includes(m)) out.push(m); }, el = +c.elev || 0, tol = 1 / 16, inset = typeof insetT === 'function' && insetT(c) > 0;
  const topped = c.cat === 'Base' && !c.noTop && !(c.h > 60);
  ext.forEach(f => {
    const e = f.ext;
    if (f.z0 < e.z0 - 1e-3 && el + f.z0 < -1e-3) say(`Extended ${nm(f)} runs ${fmtLen(-(el + f.z0), 1)} below the floor. Shorten its bottom extend.`);
    if (topped && f.z1 > e.z1 + 1e-3 && f.z1 > c.h + 1e-3) say(`Extended ${nm(f)} runs ${fmtLen(f.z1 - c.h, 1)} above the box top, into the countertop. Shorten its top extend.`);
    if (f.x0 < e.x0 - 1e-3 && f.x0 < -tol) say(`Extended ${nm(f)} runs ${fmtLen(-f.x0, 1)} past the box's left end: it covers the next cabinet's front or hangs in the open.`);
    if (f.x1 > e.x1 + 1e-3 && f.x1 > c.w + tol) say(`Extended ${nm(f)} runs ${fmtLen(f.x1 - c.w, 1)} past the box's right end: it covers the next cabinet's front or hangs in the open.`);
    if (inset && (f.x0 < e.x0 - 1e-3 || f.x1 > e.x1 + 1e-3 || f.z0 < e.z0 - 1e-3 || f.z1 > e.z1 + 1e-3)) say(`Extended ${nm(f)} on an inset cabinet is bigger than its opening, so it can't close. Inset fronts can only be extended in (less than 0).`);
  });
  return out;
}
// 0.64.480 (Ayden 2026-12-16, Covered Bridge bay banquette: "the dwr fronts clip through eachother at the end", "change all
// the fronts"): where two cabinets meet at an angle with their faces turning toward each other (a bay, an angled run, an
// inside corner, a cabinet butted into the face of the one beside it) the fronts stand 7/8" in front of the boxes, so an end
// front ran into its neighbour's front (Covered Bridge bay 1/2", 7th & Main / Refuge inside corners up to 7/8"). Every front
// was sized to its own box end only. Now an end front that would run into another cabinet's front stops where the two
// fronts' faces meet, keeping its own end reveal from there, so they meet the way they would on a straight run. Cut sizes,
// CNC, price, pulls and 3D all read these fronts. Fronts that already clear (outside angles, a neighbour's front standing in
// front of this one), straight runs and the faced fronts of 45°/90° corner cabinets are untouched.
let frontEndBusy = 0;
function frontFaceFrame(c) {
  if (!c || !c.wall || (c.moz && typeof isMoz === 'function' && isMoz(c)) || c.made || (typeof angledCorner === 'function' && angledCorner(c))
    || (typeof hasCabShape === 'function' && hasCabShape(c))) return null;
  const w = wall(c.wall); if (!w) return null;
  const g = wg(w), s = c.side === -1 ? -1 : 1, O = wallPt(w, g, s, s === 1 ? c.off : c.off + c.w, w.thick / 2 + (c.outset || 0));
  const ux = { x: s * g.u.x, y: s * g.u.y }, uz = { x: s * g.n.x, y: s * g.n.y }, zf = c.d + frontOff(c) + FRONT_T, el = +c.elev || 0;
  const P = (x, z) => ({ x: O.x + ux.x * x + uz.x * z, y: O.y + ux.y * x + uz.y * z });
  // One front as its plan outline and its heights (room heights).
  const rect = f => ({ p: [P(f.x0, zf - FRONT_T), P(f.x1, zf - FRONT_T), P(f.x1, zf), P(f.x0, zf)], z0: el + f.z0, z1: el + f.z1 });
  return { c, ux, W: c.w, P, zf, z0: el, z1: el + (+c.h || 0), rect };
}
// How deep two convex plan outlines overlap (0 or less = apart).
function polyOverlap(a, b) {
  let m = Infinity;
  for (const P of [a, b]) for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length], nx = p.y - q.y, ny = q.x - p.x, L = Math.hypot(nx, ny) || 1;
    const pr = X => X.map(v => (v.x * nx + v.y * ny) / L), A = pr(a), B = pr(b);
    m = Math.min(m, Math.min(Math.max(...A), Math.max(...B)) - Math.max(Math.min(...A), Math.min(...B)));
  }
  return m;
}
// The cabinets whose fronts turn in at an end of c: { e (0 = x=0 end, 1 = x=W end), t (inches the faces' meeting point is in
// from that end), fr (that cabinet's front outlines) }.
function frontEnds(c) {
  if (frontEndBusy || !S || !Array.isArray(S.cabinets) || !S.cabinets.includes(c)) return null;
  const A = frontFaceFrame(c); if (!A) return null;
  const meet = (P, u, Q, v) => { const den = u.x * v.y - u.y * v.x; if (Math.abs(den) < 1e-9) return null; return ((Q.x - P.x) * v.y - (Q.y - P.y) * v.x) / den; };
  const out = [], LIM = 3;
  frontEndBusy++;
  try {
    S.cabinets.forEach(n => {
      if (n === c || n.wall === c.wall) return;
      const B = frontFaceFrame(n); if (!B || Math.min(A.z1, B.z1) - Math.max(A.z0, B.z0) < 0.1) return;
      const sn = A.ux.x * B.ux.y - A.ux.y * B.ux.x, cs = A.ux.x * B.ux.x + A.ux.y * B.ux.y;
      if (Math.abs(sn) < 0.035 || cs < -0.2) return;                         // in line, or facing back
      const af = meet(A.P(0, A.zf), A.ux, B.P(0, B.zf), B.ux), bf = meet(B.P(0, B.zf), B.ux, A.P(0, A.zf), A.ux);
      if (af === null || bf === null || bf < -LIM || bf > B.W + LIM) return;   // B's face line has to reach the meeting point
      const e = A.W - af > 0 && A.W - af < LIM ? 1 : af > 0 && af < LIM ? 0 : -1; if (e < 0) return;
      const fs = (faceFronts(n, effParams(n)) || []).filter(f => !f.face && isFinite(f.x0) && isFinite(f.x1)); if (!fs.length) return;
      out.push({ e, t: e ? A.W - af : af, fr: fs.map(B.rect) });
    });
  } finally { frontEndBusy--; }
  return out.length ? { A, out } : null;
}
function frontEndTrim(c, fs) {
  if (!fs || !fs.length) return fs;
  let E = null; try { E = frontEnds(c); } catch (_) { E = null; }
  if (!E) return fs;
  const W = c.w, near = 1;
  return fs.map(f => {
    if (!f || f.face || !isFinite(f.x0) || !isFinite(f.x1)) return f;
    const r = E.A.rect(f); let x0 = f.x0, x1 = f.x1;
    E.out.forEach(o => {
      if (o.e ? x1 < W - near : x0 > near) return;
      if (!o.fr.some(q => Math.min(q.z1, r.z1) - Math.max(q.z0, r.z0) > 0.1 && polyOverlap(q.p, r.p) > 0.005)) return;
      if (o.e) x1 = Math.min(x1, f.x1 - o.t); else x0 = Math.max(x0, f.x0 + o.t);
    });
    return (x0 === f.x0 && x1 === f.x1) || x1 - x0 < 2 ? f : Object.assign({}, f, { x0, x1, endTrim: true });
  });
}
function faceFronts(c, p) {
  if (c.moz && typeof isMoz === 'function' && isMoz(c)) return [];
  if (c.made && typeof madeDef === 'function' && madeDef(c)) return [];
  p = p || effParams(c);
  // Face frame cabinets: fronts overlay the frame's openings.
  const ffr = faceFrame(c); if (ffr) return ffFronts(c, p, ffr);
  const tk = hasToe(c) ? p.toeKickHeight : 0;
  // 0.64.185: Frameless inset (faceframe.js): the fronts fill the box's opening, the inset reveal in from the sides, the
  // top and the bottom, and the same reveal between fronts. Mozaik's own reveals don't apply.
  const ins = insetOn(c), iRv = ins ? Math.max(0, +(p.insetReveal ?? 0.09375) || 0) : 0, iBx = ins ? (mat(cabMatTOf(c).carcass) || S.materials[0]).thick : 0;
  // 0.63.19: a Mozaik cabinet's fronts start and stop where Mozaik drew them (c.frontZ0 up from the cabinet's bottom,
  // c.revT down from its top; Mozaik puts the whole 1/4" reveal at the top and none over the toe).
  const zb = ins ? tk + iBx + iRv : isFinite(c.frontZ0) ? +c.frontZ0 : tk + p.frontBottomReveal, gap = ins ? iRv : p.frontGap, revT = ins ? iBx + iRv : isFinite(c.revT) ? +c.revT : p.frontTopReveal;
  // 0.62.4 (Ayden 2026-11-24, Argil: "the farm sink has two drawers that open, you can't even see the top drawer"):
  // under an apron (farm house) sink the fronts start below the sink's apron, like Mozaik's sink bases; the apron
  // fills the top of the face, so nothing hides or opens behind it.
  const apS = c.cat === 'Base' && typeof apronSinkOn === 'function' ? apronSinkOn(c) : null;
  const apTop = apS ? ((typeof apronTop === 'function' && apronTop(c)) || c.elev + c.h) - c.elev : 0;
  // 0.64.333 (Ayden 2026-12-11, Argil butler's pantry, Mozaik's Apron Sink Front): a face whose top row already has a
  // section for the apron (col.apron: drawers each side of it) wraps the sink itself, so its fronts stay where they are
  // and the apron stands in that section instead of a front.
  const apWrap = !!apS && (c.rows || []).some(r => Array.isArray(r.cols) && r.cols.some(q => q && q.apron));
  // Where the sink's apron is on the face: x from the cabinet's left as you face it, zb its bottom up from the cabinet's bottom.
  const apX = apS ? (c.side === -1 ? c.off + c.w - (apS.off + apS.w) : apS.off - c.off) : 0;
  const apSp = apS ? { x0: apX, x1: apX + apS.w, zb: apTop - (+apS.h || 0) + sinkLift(apS) } : null;
  const zt = Math.min(c.h - revT, apS && !apWrap ? apSp.zb - gap : Infinity);
  const bw = blindCorner(c) ? blindWidth(c) : 0;
  // A blind corner's fronts only cover the open part; the blind side has its blind panel.
  // 0.63.19 (Ayden 2026-11-24: "when importing from mozaik i want to follow the exact drawing"): a Mozaik cabinet keeps
  // Mozaik's own side reveals (c.revL / c.revR: 1/16" where it meets the next cabinet, 1/8" at an open end).
  // 0.64.238 (Ayden 2026-12-04, Covered Bridge banquette: "i think these corners will hit eachother, they need an 1/8 on
  // each side like a regular door gaps"): beside an end panel the fronts stand a full gap off it, like the gap between doors.
  const pg = e => !ins && !isFinite(c['rev' + e]) && panelBeside(c, e) ? Math.max(p.frontSideReveal, gap) : null;
  const rvL = ins ? iBx + iRv : isFinite(c.revL) ? +c.revL : pg('L') ?? p.frontSideReveal, rvR = ins ? iBx + iRv : isFinite(c.revR) ? +c.revR : pg('R') ?? p.frontSideReveal;
  // 0.64.196: a frameless inset blind corner's doors sit between the blind partition and the far side, the reveal from each.
  const ibp = ins && bw ? blindPart(c, p, iBx) : null;
  const xl = ibp ? (ibp.side === 'L' ? ibp.x1 + iRv : rvL) : bw && cornerSide(c) === 'L' ? bw + gap : rvL;
  const xr = ibp ? (ibp.side === 'R' ? ibp.x0 - iRv : c.w - rvR) : bw && cornerSide(c) === 'R' ? c.w - bw - gap : c.w - rvR;
  // A row holding an appliance (bidprod.js) is as tall as the appliance's cutout needs.
  // A microwave opening (bidprod.js, mwSpot) is as tall as its clear height needs.
  const rows = (c.rows || []).map((r, i) => r.appl && typeof applOpen === 'function' && applOpen(r.appl) ? { ...r, h: applRowH(c, p, r, i) }
    : r.mw && typeof mwSpot === 'function' && mwSpot(c, i) ? { ...r, h: mwRowH(c, p, i) } : r);
  const fixed = rows.reduce((a, r) => a + (r.h === '*' ? 0 : (+r.h || 0)), 0);
  const stars = rows.filter(r => r.h === '*').length;
  const avail = (zt - zb) - gap * Math.max(0, rows.length - 1);
  // The automatic rows share what is left, each on a 1/16" (share16, core.js).
  const starHs = share16(avail - fixed, stars, p.frontStep); let si = 0;
  const rowH = rows.map(r => r.h === '*' ? starHs[si++] : (+r.h || 0));
  const out = []; let z = zt;
  if (angledCorner(c)) {
    const zs = rows.map((r, ri) => { const h = rowH[ri], z1 = z; z = z1 - h - gap; return [z1 - h, z1]; });
    return Object.assign(cornerFronts(c, p, rows, zs), { overfull: fixed > avail + 0.001 });
  }
  const rowZ = {}, topRow = rows.findIndex(r => r.type !== 'open');
  rows.forEach((r, ri) => {
    const h = rowH[ri], z1 = z, z0 = z - h;
    rowZ[ri] = [z0, z1];
    // 0.63.0: a row split side by side into sections, each its own front (or a stack of them), like Mozaik's face splits.
    const cols = !bw ? rowCols(c, r) : null;
    if (cols) { colFronts(c, p, r, ri, cols, xl, xr, z0, z1, gap, out, ri === topRow, apWrap ? apSp : null); z = z0 - gap; return; }
    const n = Math.max(1, r.count | 0), fw = ((xr - xl) - gap * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const x0 = xl + i * (fw + gap);
      let hinge = null;
      // A blind corner's single door hinges at the blind edge unless the row says otherwise (Mozaik, Ayden 2026-11-13).
      if (r.type === 'door') hinge = n === 1 ? (r.hinge === 'L' || r.hinge === 'R' || r.hinge === 'T' ? r.hinge : bw && !faceFrame(c) ? cornerSide(c) : p.hingeSide) : n === 2 ? (i === 0 ? 'L' : 'R') : (i % 2 ? 'R' : 'L');
      // 0.62.4 (Ayden 2026-11-24: "a false front option so it stays like the design but is false front and removes all
      // interior parts that aren't needed"): with False front on, every door and drawer front stays where it is, in its
      // own style and with its pull, but is glued on (no hinges, slides or drawer box). f.was keeps what it looked like.
      if (falseOn(c) && (r.type === 'door' || r.type === 'drawer')) out.push({ type: 'false', was: r.type, row: ri, idx: i, n, x0, x1: x0 + fw, z0, z1, hinge, style: r.style || '', pull: true, ...fMids(r) });
      // 0.64.222 (Ayden 2026-12-04, Covered Bridge pantry ID-6.11: "shortened drawer fronts to see into cab"): a drawer row's
      // Front drop (r.drop) lowers the front's top so you see into the drawer over it. The box keeps the opening's height (boxTop).
      // 0.64.435: a U notch drawer front drops on its own (rowDrop).
      else if (r.type === 'drawer' && rowDrop(c, r) > 0 && z1 - z0 - rowDrop(c, r) >= 2) out.push({ type: 'drawer', row: ri, idx: i, n, x0, x1: x0 + fw, z0, z1: z1 - rowDrop(c, r), boxZ1: z1, drop: rowDrop(c, r), hinge, style: r.style || '', ...(r.pull ? { pull: true } : {}), ...fMids(r) });
      else out.push({ type: r.type, row: ri, idx: i, n, x0, x1: x0 + fw, z0, z1, hinge, style: r.style || '', ...(r.type === 'false' ? (falsePullDefault(c, r, ri === topRow) ? { pull: true } : {}) : r.pull ? { pull: true } : {}), ...fMids(r) });
    }
    z = z0 - gap;
  });
  // 0.64.339 (Ayden 2026-12-11, Argil master closet: "sinks and top drawers dont work in this view"): a drawer whose box
  // would run up into the bowl of a sink in the top over it (an undermount or drop-in over a drawer bank) can't be a
  // drawer: it is a false front in its place, with its pull, like a sink base's tip-out front (no box, no runners).
  const sk = !apS && c.cat === 'Base' && typeof sinksOver === 'function' ? sinksOver(c) : [];
  if (sk.length) out.forEach((f, i) => {
    if (f.type !== 'drawer' || f.face) return;
    if (sk.some(q => Math.min(f.x1, q.x1) - Math.max(f.x0, q.x0) > 1 && (isFinite(f.boxZ1) ? f.boxZ1 : f.z1) - 0.5 > q.z0)) out[i] = { ...f, type: 'false', was: 'drawer', pull: true, sink: true };
  });
  // 0.63.0 (Ayden 2026-11-24, Argil butler pantry sink: "this needs work", the apron floated with open gaps beside it):
  // the face wraps the sink's apron like Mozaik's farm sink base: a false front stands each side of the apron, from
  // over the fronts up to the top, so no opening shows round it.
  if (apS && !apWrap) apronFill(out, apSp, xl, xr, zt + gap, Math.min(c.h - (ins ? revT : p.frontTopReveal), apTop - (ins ? iRv : p.frontTopReveal)), gap);
  out.overfull = out.overfull || fixed > avail + 0.001;
  out.rowZ = rowZ;
  return out;
}
// 0.64.410 (Ayden 2026-12-14, Argil butler's pantry, with a picture of the Mozaik sink base: "the sink doesnt have any wood
// around the part they cut out of the cabinet to close the gaps"): ONE rule for every apron (farm house) sink on a base:
// the face space the sink leaves open (x0..x1, z0..z1) is closed with wood, like a face frame round the sink: a stile each
// side of the sink, as tall as the space, and a rail under the sink between them, down to the fronts under it. Each is a
// false front (f.apron, f.fill 'stile' / 'rail', no pull) in the cabinet's front style, so it is cut, drawn and priced as
// a face part; too narrow for its style's frame it is a slab (frontStyle). A sink base whose fronts start right under the
// sink (the plain apron sink base) gets the stiles only; a face with a section for the apron (col.apron, drawers each side
// of it, Mozaik's Apron Sink Front) gets the stiles and the rail in that section. sp: the sink on the face (apSp).
function apronFill(out, sp, x0, x1, z0, z1, gap) {
  if (!sp || !(z1 - z0 > 0.5)) return;
  const a = Math.max(x0, Math.min(x1, sp.x0 - gap / 2)), b = Math.min(x1, Math.max(x0, sp.x1 + gap / 2)), rt = Math.min(z1, sp.zb - gap / 2);
  const rail = b - a > 0.5 && rt - z0 > 0.25, n = rail ? 3 : 2, at = { type: 'false', row: -1, n, hinge: null, style: '', apron: true };
  if (a - x0 > 0.5) out.push({ ...at, idx: 0, fill: 'stile', x0, x1: a, z0, z1 });
  if (x1 - b > 0.5) out.push({ ...at, idx: 1, fill: 'stile', x0: b, x1, z0, z1 });
  if (rail) out.push({ ...at, idx: 2, fill: 'rail', x0: a, x1: b, z0, z1: rt });
}
// 0.64.341 (Ayden 2026-12-11: "let me connect fronts together so they open together even and especially if its a false
// front"): face sections that carry the same link tag (leaf.link, set on the Face tab's "Opens with") open as one.
// One section leads: a drawer before a door, then the bigger front (false fronts never lead). Every front of the
// other sections is fastened to the leading front it lines up with most, so it is built as a front with no hinges,
// slides or box of its own (type 'false', was = what it looks like) and rides on that front: it swings or slides with it
// in 3D, Walk and the open views. f.ride = the index of the front it rides on, f.rideKey that front's key; the leading
// front gets reachZ0/reachZ1, the height it sweeps with its riders, and a leading drawer's box runs up or down behind the
// fronts riding on it (boxZ0/boxZ1), with no stretcher or shelf between them (caseRails).
// A section key: "i" for a plain row, "i.j" / "i.j.k" for side-by-side sections (as fsSecs in facesec.js).
const frontSec = f => String(f.cell !== undefined ? f.cell : f.row);
const frontAddr = f => frontSec(f) + ':' + f.idx + ':' + f.type;
function faceLeafAt(c, key) {
  const [ri, j, k] = String(key).split('.').map(Number), r = (c.rows || [])[ri]; if (!r) return null;
  if (!Number.isFinite(j)) return r;
  const col = (r.cols || [])[j]; if (!col) return null;
  return Number.isFinite(k) ? (col.rows || [])[k] || null : col;
}
// 0.64.357 (Ayden 2026-12-11, Argil laundry #213: "the left opens first then the right, you cant open the right without
// opening the left"): a section can open after another (leaf.after = that section's key, or a split column's "row.col"
// for all of its stack; Face tab "Opens after"). Its fronts open only with the other's, after them, and shut first.
const secUnder = (sec, a) => sec === a || sec.startsWith(a + '.');
// { section key: [keys it opens after] } for the cabinet's fronts, or null when none waits on another.
function frontOrder(c) {
  let out = null;
  (c.rows || []).forEach((r, ri) => (Array.isArray(r.cols) ? r.cols : []).forEach((col, j) => {
    const sub = Array.isArray(col.rows) && col.rows.length > 1 ? col.rows : null;
    (sub ? sub.map((q, k) => [`${ri}.${j}.${k}`, q]) : [[`${ri}.${j}`, col]]).forEach(([key, q]) => { if (q && q.after !== undefined && q.after !== '' && String(q.after) !== key) (out = out || {})[key] = [String(q.after)]; });
  }));
  return out;
}
// Two side-by-side sections of row ri (j and j + 1) where one opens after the other: a pair of doors closing on each
// other, with no partition between them (drawerPartitions) and one opening behind both (colOpening).
function colPaired(c, ri, j) {
  const r = (c.rows || [])[ri], cols = r && Array.isArray(r.cols) ? r.cols : null; if (!cols || !cols[j] || !cols[j + 1] || !rowCols(c, r)) return false;
  const keys = k => { const col = cols[k], sub = Array.isArray(col.rows) && col.rows.length > 1 ? col.rows : null; return sub ? sub.map((q, s) => [`${ri}.${k}.${s}`, q]) : [[`${ri}.${k}`, col]]; };
  const waits = (a, b) => keys(a).some(([, q]) => q && q.after !== undefined && q.after !== '' && keys(b).some(([kk]) => secUnder(kk, String(q.after)) || secUnder(String(q.after), kk)));
  return waits(j + 1, j) || waits(j, j + 1);
}
// Does any row or section of this cabinet carry a link tag?
const faceHasLinks = c => (c.rows || []).some(r => r.link || (r.cols || []).some(q => q.link || (q.rows || []).some(x => x.link))) || (c.inserts || []).some(it => it && Array.isArray(it.rows) && it.rows.length);
// Inserts a front can ride on: a waste bin or a full-height pull-out (its frame slides out with the fronts on it).
const LINK_INS = ['trash', 'pullout'];
function linkFronts(c, out) {
  if (!out || !out.length || !faceHasLinks(c) || falseOn(c)) return out;
  const groups = {};
  out.forEach((f, i) => { if (f.face || f.apron || f.type === 'open' || f.row < 0) return; const lf = faceLeafAt(c, frontSec(f)); if (lf && lf.link) (groups[lf.link] = groups[lf.link] || []).push(i); });
  const span = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
  // A waste bin or pull-out with the same tag (it.link): the leading front is fastened to its frame instead of having a
  // drawer box and runners, and the bin fills the space behind every front of the group (interiorLayout) and slides
  // out with them. With a bin, a false front can lead (a bin behind false fronts only).
  // A bin can also name its rows (it.rows, the Mozaik import's No Guide fronts before 0.64.341): those plain rows join it.
  (c.inserts || []).forEach((it, ii) => { if (!it || it.link || !LINK_INS.includes(it.type) || !Array.isArray(it.rows)) return;
    const tag = '_ins' + ii, ix = out.map((f, i) => i).filter(i => { const f = out[i]; return !f.face && !f.apron && f.cell === undefined && f.type !== 'open' && it.rows.map(Number).includes(f.row) && !(faceLeafAt(c, frontSec(f)) || {}).link; });
    if (ix.length) groups[tag] = ix;
  });
  const insOf = {}; (c.inserts || []).forEach((it, ii) => { const tag = it && (it.link || (Array.isArray(it.rows) ? '_ins' + ii : '')); if (tag && LINK_INS.includes(it.type) && groups[tag] && insOf[tag] === undefined) insOf[tag] = ii; });
  Object.entries(groups).forEach(([tag, ix]) => {
    const ins = insOf[tag];
    let movers = ix.filter(i => out[i].type === 'door' || out[i].type === 'drawer');
    const secs = new Set(ix.map(i => frontSec(out[i])));
    // 0.64.503 (Ayden 2026-12-16, Covered Bridge #115: "while it looks like a door since it pulls out its more like a
    // drawer"): a door linked to a bin leads on its frame like a drawer front, as Mozaik builds its trash base (a door with
    // its hinges taken off, on the pull-out). Only fronts with no door or drawer fall back to a false front leading.
    if (ins !== undefined && !movers.length) movers = ix.filter(i => out[i].type === 'false');
    if (!movers.length || (secs.size < 2 && ins === undefined)) return;
    const rank = i => (out[i].type === 'drawer' ? 0 : out[i].type === 'false' ? 2 : 1) * 1e6 - (out[i].x1 - out[i].x0) * (out[i].z1 - out[i].z0);
    const leadSec = frontSec(out[movers.slice().sort((a, b) => rank(a) - rank(b) || a - b)[0]]);
    let leads = ix.filter(i => frontSec(out[i]) === leadSec && movers.includes(i));
    if (ins !== undefined) {
      // One front leads on a bin's frame (the biggest in the leading section); the rest ride on it.
      leads = [leads.slice().sort((a, b) => rank(a) - rank(b) || a - b)[0]];
      const L = out[leads[0]];
      // It moves as a drawer (no hinges, no box: the bin's frame on its guides) and keeps the look it was drawn with (was).
      out[leads[0]] = { ...L, type: 'drawer', ...(L.type === 'false' ? { was: L.was || 'false' } : L.type === 'door' ? { was: 'door' } : {}), insIdx: ins,
        insZ0: Math.min(...ix.map(i => out[i].z0)), insZ1: Math.max(...ix.map(i => out[i].z1)), reachZ0: Math.min(...ix.map(i => out[i].z0)), reachZ1: Math.max(...ix.map(i => out[i].z1)) };
    }
    ix.forEach(i => {
      const f = out[i]; if (leads.includes(i) || (ins === undefined && frontSec(f) === leadSec)) return;
      // The leading front it lines up with most: across when stacked, up and down when side by side.
      let best = leads[0], bs = -1;
      leads.forEach(j => { const g = out[j], s = span(f.x0, f.x1, g.x0, g.x1) * 1e3 + span(f.z0, f.z1, g.z0, g.z1); if (s > bs) { bs = s; best = j; } });
      const g = out[best];
      out[i] = { ...f, type: 'false', was: f.was || (f.type === 'false' ? undefined : f.type), ride: best, rideKey: frontAddr(g),
        ...(f.type === 'false' ? {} : faceLeafAt(c, frontSec(f)).pull === false ? { pull: false } : { pull: true }) };
      if (!out[i].was) delete out[i].was;
      // What the leading front sweeps as it opens: its riders in line with it (stacked) go with it.
      if (span(f.x0, f.x1, g.x0, g.x1) > 0.5) {
        g.reachZ0 = Math.min(isFinite(g.reachZ0) ? g.reachZ0 : g.z0, f.z0); g.reachZ1 = Math.max(isFinite(g.reachZ1) ? g.reachZ1 : g.z1, f.z1);
        if (g.type === 'drawer' && g.insIdx === undefined) { g.boxZ0 = Math.min(isFinite(g.boxZ0) ? g.boxZ0 : g.z0, f.z0); g.boxZ1 = Math.max(isFinite(g.boxZ1) ? g.boxZ1 : g.z1, f.z1); }
      }
      (g.riders = g.riders || []).push(i);
    });
  });
  return out;
}
// The front a riding front opens with (linkFronts), or the front itself.
const frontMover = (fronts, f) => f && f.ride !== undefined && fronts[f.ride] ? fronts[f.ride] : f;
// The height a front takes up as it opens: its own, or with the fronts riding on it.
const reachZ0 = f => isFinite(f.reachZ0) ? f.reachZ0 : f.z0;
const reachZ1 = f => isFinite(f.reachZ1) ? f.reachZ1 : f.z1;
// Are two face rows linked (some section of one opens with some section of the other)?
function rowsLinked(c, a, b) {
  // A bin's own row list (it.rows) links its rows too.
  const insT = i => (c.inserts || []).map((it, ii) => it && !it.link && LINK_INS.includes(it.type) && Array.isArray(it.rows) && it.rows.map(Number).includes(i) ? '_ins' + ii : '');
  const tags = i => { const r = (c.rows || [])[i]; return !r ? [] : [r.link, ...(r.cols || []).flatMap(q => [q.link, ...(q.rows || []).map(x => x.link)]), ...insT(i)].filter(Boolean); };
  const A = tags(a); if (!A.length) return false;
  return tags(b).some(t => A.includes(t));
}
// 0.63.0 (Ayden 2026-11-24: "i want that system to be almost identical to mozaik"): a face row can be split side by side
// into sections (row.cols), and each section can be split again top to bottom (col.rows), like Mozaik's section splits
// (A over B | C/D). A section is a front (or a pair of doors) of its own type, hinge and style. Frameless cabinets only;
// behind each side-by-side split stands a partition (drawerPartitions) that takes the hinge plates and runners.
// Returns the sections, or null when the row is a plain row.
function rowCols(c, r) {
  if (!r || !Array.isArray(r.cols) || r.cols.length < 2) return null;
  if (faceFrame(c) || angledCorner(c) || (typeof blindCorner === 'function' && blindCorner(c))) return null;
  return r.cols;
}
// Sizes along one direction: numbers stay, '*' share what is left. Returns the sizes and whether they overflow.
function secSizes(list, span, gap, step) {
  const fixed = list.reduce((a, q) => a + (q === '*' || q === '' || q === undefined ? 0 : (+q || 0)), 0), stars = list.filter(q => q === '*' || q === '' || q === undefined).length;
  const avail = span - gap * Math.max(0, list.length - 1), sh = share16(avail - fixed, stars, step); let si = 0;
  return { sizes: list.map(q => q === '*' || q === '' || q === undefined ? sh[si++] : (+q || 0)), over: fixed > avail + 0.001 };
}
function colFronts(c, p, r, ri, cols, xl, xr, z0, z1, gap, out, topRow, apWrap) {
  // 0.63.25: a Mozaik face keeps Mozaik's own space between its columns (r.colGap, 1" on the Ryan Servro vanity) and
  // between the fronts of a column (col.vgap).
  const cg = isFinite(r.colGap) ? +r.colGap : gap;
  const ws = secSizes(cols.map(q => q.w), xr - xl, cg, p.frontStep); if (ws.over) out.overfull = true;
  const nc = cols.length; let x = xl;
  const xs = ws.sizes.map(w => { const a = x; x = a + w + cg; return [a, a + w]; });
  cols.forEach((col, j) => {
    const [x0, x1] = xs[j], gxL = j ? (xs[j - 1][1] + x0) / 2 : null, gxR = j < nc - 1 ? (x1 + xs[j + 1][0]) / 2 : null;
    // The sink's apron stands in its section (computeFronts, apWrap): no front there, the section's wood frames the sink.
    if (apWrap && col.apron) { apronFill(out, apWrap, x0, x1, z0, z1, gap); return; }
    const leaves = Array.isArray(col.rows) && col.rows.length > 1 ? col.rows : [col];
    const vg = isFinite(col.vgap) ? +col.vgap : gap;
    const hs = secSizes(leaves.map(q => q === col ? '*' : q.h), z1 - z0, vg, p.frontStep); if (hs.over) out.overfull = true;
    let zz = z1;
    leaves.forEach((lf, k) => {
      const lz1 = zz, lz0 = zz - hs.sizes[k]; zz = lz0 - vg;
      const type = lf.type || 'door', n = type === 'door' ? Math.max(1, lf.count | 0) : 1, fw = ((x1 - x0) - gap * (n - 1)) / n;
      const cell = leaves.length > 1 ? `${ri}.${j}.${k}` : `${ri}.${j}`;
      for (let i = 0; i < n; i++) {
        const fx0 = x0 + i * (fw + gap);
        let hinge = null;
        if (type === 'door') hinge = n === 1 ? (lf.hinge === 'L' || lf.hinge === 'R' || lf.hinge === 'T' ? lf.hinge : j === 0 ? 'L' : j === nc - 1 ? 'R' : p.hingeSide) : n === 2 ? (i === 0 ? 'L' : 'R') : (i % 2 ? 'R' : 'L');
        const base = { row: ri, cell, col: j, ncol: nc, sub: leaves.length > 1 ? k : null, idx: i, n, x0: fx0, x1: fx0 + fw, z0: lz0, z1: lz1, hinge, style: lf.style || '', gxL, gxR, ...fMids(lf) };
        if (falseOn(c) && (type === 'door' || type === 'drawer')) out.push({ type: 'false', was: type, ...base, pull: true });
        else out.push({ type, ...base, ...(type === 'false' ? (falsePullDefault(c, lf, topRow && k === 0) ? { pull: true } : {}) : lf.pull ? { pull: true } : {}) });
      }
    });
  });
}
// A section's opening inside the cabinet, side to side: from the cabinet side or the partition on its left to the one
// on its right (t = the partition and side thickness). Null for a front that isn't in a side-by-side section.
function colOpening(c, f, t, fr) {
  if (!f || f.cell === undefined) return null;
  // 0.64.357: a pair closing on each other (colPaired) has no partition between: the opening runs on to the next one
  // (fr = the cabinet's fronts, to find it).
  const gx = (j, side) => { const q = fr && fr.find(x => x.row === f.row && x.col === j); return q ? q[side] : undefined; };
  let gL = f.gxL, gR = f.gxR;
  for (let j = f.col; gL !== null && gL !== undefined && colPaired(c, f.row, j - 1); j--) { const g = gx(j - 1, 'gxL'); if (g === undefined) break; gL = g; }
  for (let j = f.col; gR !== null && gR !== undefined && colPaired(c, f.row, j); j++) { const g = gx(j + 1, 'gxR'); if (g === undefined) break; gR = g; }
  return { o0: gL !== null && gL !== undefined ? gL + t / 2 : t, o1: gR !== null && gR !== undefined ? gR - t / 2 : c.w - t };
}
/* ---------- Doors stop at what they hit ---------- */
// How far a drawer slides out when its cabinet is opened.
const drawerTravel = c => Math.max(4, Math.min(c.d - 3, 21)) * 0.85;
const segHit = (a, b, c, d) => { const o = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
// True when two plan polygons overlap: an edge crosses, or one sits inside the other.
const polysHit = (A, B) => A.some(p => inPoly(p, B)) || B.some(p => inPoly(p, A)) || A.some((p, i) => B.some((q, j) => segHit(p, A[(i + 1) % A.length], q, B[(j + 1) % B.length])));
const DOOR_MAX = 1.75, FRONT_T = 0.75;
// 0.64.317: a lift-up door (hinged at the top) opens up to 100° and takes a lift-up stay that holds it there.
const LIFT_OPEN = 100 * Math.PI / 180, LIFT_STAY = 'Lift-up door stay (Blum AVENTOS HK-XS), per door';
function planBox(P) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of P) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; } return { x0, y0, x1, y1 }; }
// Where a front sits in plan: P(x, b) is x across the cabinet from its left end, b out from the closed front face.
function frontFrame(c) {
  const w = wall(c.wall); if (!w) return null;
  const g = wg(w), fb = w.thick / 2 + (c.outset || 0) + c.d + FRONT_T + frontOff(c);
  return { w, P: (x, b) => wallPt(w, g, c.side, c.side === 1 ? c.off + x : c.off + c.w - x, fb + b) };
}
// One front's own frame in plan: L(x, out) is x along the front's face and out in front of the face it closes on.
// A 45° or 90° corner's fronts sit on their angled faces.
function frontLocal(c, f, fr) {
  if (!f.face) return (x, out) => fr.P(x, out - FRONT_T);
  return (x, out) => { const q = facePt(f.face, x, out); return fr.P(q.x, q.z - c.d - FRONT_T); };
}
// Where a front's pull is across the front (x0..x1 from the front's own left edge), and how far it stands out.
const PULL_OUT = 1.0;
function pullSpan(c, f) {
  let pp = null; try { pp = pullPlacement(c, f); } catch (_) {}
  if (!pp || pp.push) return null;
  const L = Math.max((pp.hw.lengthMM || 0) * MM, 1), w = pp.hw.ccMM && pp.vertical ? 0.45 : L;
  return { x0: pp.x - w / 2, x1: pp.x + w / 2 };
}
// A door open to angle a, in plan: the door, plus its pull as a small block. It turns on its front hinge-side corner
// (an overlay hinge), so at 90° it stands in front of its own cabinet side and two doors hinged next to each other both clear.
function doorPoly(c, f, a, fr, k = 1) {
  const R = f.hinge === 'R', hx = R ? f.x1 : f.x0, fw = f.x1 - f.x0, dir = R ? -1 : 1, L = frontLocal(c, f, fr), ps = pullSpan(c, f);
  const at = (s, t) => L(hx + dir * (s * Math.cos(a) + t * Math.sin(a)), FRONT_T + s * Math.sin(a) - t * Math.cos(a));
  const out = [[at(0, 0), at(fw, 0), at(fw, FRONT_T), at(0, FRONT_T)]];
  if (ps) { const s0 = R ? f.x1 - (f.x0 + ps.x1) : ps.x0, s1 = R ? f.x1 - (f.x0 + ps.x0) : ps.x1; out.push([at(s0, -PULL_OUT), at(s1, -PULL_OUT), at(s1, 0), at(s0, 0)]); }
  // A 90° corner's bi-fold (0.63.72): once it opens, the second door rides on this one, straightened in line with it.
  const g = a > 0 && typeof cornerFoldOf === 'function' && cornerFoldOf(c, f);
  if (g) {
    const fc = f.face, toS = q => { const dx = q.x - fc.ox, dz = q.z - fc.oz, x = dx * fc.ux + dz * fc.uz, o = -dx * fc.uz + dz * fc.ux; return at(dir * (x - hx), FRONT_T - o); };
    out.push(cornerFoldedLeaf(g, FRONT_T, k * Math.PI / 2).map(toS)); // k: how far it has straightened (0..1)
  }
  return out;
}
// A drawer pulled out by tr, in plan: the part that sticks out past the cabinet with its front, plus its pull.
function drawerPoly(c, f, tr, fr) {
  const e = 0.05, L = frontLocal(c, f, fr), o = FRONT_T + tr, ps = pullSpan(c, f);
  const out = [[L(f.x0 + e, e), L(f.x1 - e, e), L(f.x1 - e, o), L(f.x0 + e, o)]];
  if (ps) out.push([L(f.x0 + ps.x0, o), L(f.x0 + ps.x1, o), L(f.x0 + ps.x1, o + PULL_OUT), L(f.x0 + ps.x0, o + PULL_OUT)]);
  return out;
}
// A cabinet's footprint in plan; a 45° or 90° corner is its real angled or L shape, not the box around it.
function cabPlanPoly(o) {
  if (typeof angledCorner === 'function' && angledCorner(o)) { const fr = frontFrame(o); if (fr) return cornerTop(o).pts.map(q => fr.P(q.x, q.y - o.d - FRONT_T - frontOff(o))); }
  return cabPoly(o);
}
// A Mozaik piece with no doors or drawers (a light rail, an apron, a closet hang unit) stands only where its boards are:
// the plan outline of each board whose heights pass over(z0, z1) (room heights), each keeping the whole piece's outline
// (whole). Null for anything else (it stands as its whole box). 0.64.101 for fronts swinging under a light rail; 0.64.333
// (Ayden 2026-12-11, Argil master closet: "backsplash isnt working") the backsplash runs under a hang unit whose box came
// down to the counter but whose only board is a nailer up at 80".
function mozBoardPolys(o, over) {
  const bx = o.moz && typeof mozPartBoxes === 'function' && !computeFronts(o).length ? mozPartBoxes(o) : null, fo = bx && frontFrame(o);
  if (!fo) return null;
  const e = -FRONT_T - frontOff(o), whole = cabPlanPoly(o);
  return bx.filter(q => over((o.elev || 0) + q.z0, (o.elev || 0) + q.z1)).map(q => {
    const pg = [fo.P(q.x0, e - q.y0), fo.P(q.x1, e - q.y0), fo.P(q.x1, e - q.y1), fo.P(q.x0, e - q.y1)]; pg.whole = whole; return pg; });
}
// Things a front of cabinet c between heights z0 and z1 can't go into: other cabinets, other walls, end caps.
function fixedObstacles(c, z0, z1) {
  const w = wall(c.wall), over = (a0, a1) => a0 < z1 - 0.25 && a1 > z0 + 0.25, obs = [];
  S.cabinets.forEach(o => { if (o.id === c.id) return;
    // A Mozaik piece with no fronts (a light rail, an apron) is in the way only where its boards are (0.64.101).
    const bp = mozBoardPolys(o, over); if (bp) { obs.push(...bp); return; }
    const poly = cabPlanPoly(o); if (poly && over(o.elev || 0, (o.elev || 0) + o.h)) obs.push(poly); });
  // Standing appliances (dishwasher, range, fridge, laundry) are in the way too, so a door beside one stops at its face
  // instead of swinging through it (0.64.4). 0.64.457 (Ayden 2026-12-16: "door goes through the curtain"): so is every
  // other fixture standing in the room, curtains and blinds where their cloth is now (fixtBlocks, fixtures.js).
  // 0.64.482 (Ayden 2026-12-16, the same scullery upper: "the handle can go into the curtain cause thats realistic", "its ok
  // if it clips"): cloth gives way, so a front swings or slides into a curtain or blind (soft) and stops only at its rod.
  (S.fixtures || []).forEach(fx => { if (typeof fixtBlocks === 'function') fixtBlocks(fx).forEach(b => { if (!b.soft && over(b.z0, b.z1)) obs.push(b.poly); }); });
  S.walls.forEach(ww => { if (ww !== w) { const gg = wg(ww), t = ww.thick / 2; obs.push([wallPt(ww, gg, 1, 0, -t), wallPt(ww, gg, 1, gg.L, -t), wallPt(ww, gg, 1, gg.L, t), wallPt(ww, gg, 1, 0, t)]); }
    // End caps are short walls too, on any wall, including the one this cabinet hangs on.
    capsOf(ww).forEach(cp => { if (cp.height === undefined || over(0, cp.height)) obs.push(capPoly(ww, cp)); }); });
  return obs;
}
// Two doors hinged on the same line, swinging away from each other (side-by-side cabinets), would cross past square,
// so each stops at 90°.
function pairCap(c, f) {
  const R = f.hinge === 'R', hx = R ? f.x1 : f.x0, z0 = (c.elev || 0) + f.z0, z1 = (c.elev || 0) + f.z1, over = (a0, a1) => a0 < z1 - 0.25 && a1 > z0 + 0.25;
  const wx = (cc, x) => cc.side === 1 ? cc.off + x : cc.off + cc.w - x, lean = (cc, ff) => (ff.hinge === 'R' ? -1 : 1) * cc.side;
  const hxW = wx(c, hx), myLean = lean(c, f);
  return S.cabinets.some(o => o.id !== c.id && o.wall === c.wall && o.side === c.side && Math.abs((o.outset || 0) + o.d - (c.outset || 0) - c.d) < 3
    && computeFronts(o).some(d => d.type === 'door' && over((o.elev || 0) + d.z0, (o.elev || 0) + d.z1) && lean(o, d) === -myLean && Math.abs(wx(o, d.hinge === 'R' ? d.x1 : d.x0) - hxW) < 2.5)) ? Math.PI / 2 - 0.02 : DOOR_MAX;
}
// Opens one front as far as it goes before it meets a fixed obstacle or a front already placed.
// Doors: the swing in radians. Drawers: how far out it slides.
function openOne(c, f, placed, cap, shutAll, turn) {
  const fr = frontFrame(c); if (!fr) return { v: f.type === 'door' ? DOOR_MAX : drawerTravel(c) };
  // 0.64.341: a front with fronts riding on it (linkFronts) is in the way as high as they all reach.
  const z0 = (c.elev || 0) + reachZ0(f), z1 = (c.elev || 0) + reachZ1(f), selfK = frontKey3(c, f);
  // A pocket door ends up inside its own cabinet, so once open it is in nobody's way (pocket.js).
  if (f.type === 'door' && typeof pocketDoor === 'function' && pocketDoor(c, f)) return { v: Math.PI / 2, poly: [], z0, z1 };
  // A bi-fold's second door straightens in line with the door it hangs on, and rides with it (doorPoly draws it there).
  if (typeof cornerFoldDoor === 'function' && cornerFoldDoor(c, f)) return { v: Math.PI / 2, poly: [], z0, z1 };
  const fold = f.type === 'door' && typeof cornerFoldOf === 'function' && cornerFoldOf(c, f), foldKey = fold ? frontKey3(c, fold) : null;
  // Cabinets, walls and fronts that stay shut are still; anything one of them already touches with this front shut
  // (a corner door's edge over the next front, say) is how the cabinets were placed, not this front running into it.
  // A bi-fold pair (0.63.71) also ignores a cabinet placed over or right against its own (flagged as an overlap):
  // that is how they were placed, not the doors running into them. Else the pair stays shut and only the folding door
  // seems to move.
  const own = fold ? cabPlanPoly(c) : null;
  // 0.64.4 (Ayden 2026-11-26: "corner door cant open all the way but it should be open more than this, like almost
  // max"): a bi-fold pair against a cabinet with no filler used to skip that cabinet and its fronts and stop square.
  // Now it skips only the cabinet bodies its own footprint touches (that is how they were placed) and swings on toward
  // 185° until it meets their doors, drawers or pulls. Fronts already touching the pair shut are placement, not the
  // swing running into them.
  const near = placed.filter(p => !(p.c.id === c.id && (frontKey3(p.c, p.f) === frontKey3(c, f) || frontKey3(p.c, p.f) === foldKey)) && p.z0 < z1 - 0.25 && p.z1 > z0 + 0.25);
  const fronts = near.filter(p => p.v <= 0).reduce((a, p) => a.concat(p.poly), [])
    .concat((shutAll || []).filter(q => q.key !== selfK && q.lead !== selfK && q.key !== foldKey && q.z0 < z1 - 0.25 && q.z1 > z0 + 0.25).reduce((a, q) => a.concat(q.poly), []));
  // 0.64.88 (Ayden 2026-11-30, Argil laundry corner: closing the corner door ran it through the open door beside it):
  // an open front is in the way along its whole path back to shut (its sweep), not only where it stands, so a door
  // opened next to it stops where the other can still close past it. Only for a cabinet opened after it: cabinets
  // opened together (Open all) move together, as before.
  const swept = p => turn !== undefined && p.turn !== undefined && p.turn < turn && p.sweep;
  let moving = near.filter(p => p.v > 0 && !swept(p)).reduce((a, p) => a.concat(p.poly), []);
  const sweeps = near.filter(p => p.v > 0 && swept(p)).reduce((a, p) => a.concat(p.sweep), []);
  const shut = f.type === 'door' ? (fold ? doorPoly(c, f, 1e-4, fr, 0) : doorPoly(c, f, 0, fr)) : drawerPoly(c, f, 0, fr);
  // 0.64.4 (Ayden 2026-11-26, the door left of the sink beside a dishwasher filler: it should open "close to the max"):
  // a filler or panel standing just in front of a door's hinge edge (up to 1/4" off its face, as Mozaik places the
  // filler between a dishwasher and the door beside it) is placement too, so the door opens past it instead of stopping
  // at a few degrees. The real hinge throws the door clear of it.
  const SHUT_TOL = 0.25, LS = f.type === 'door' && !fold ? frontLocal(c, f, fr) : null;
  if (LS) shut.push([LS(f.x0, 0), LS(f.x1, 0), LS(f.x1, FRONT_T + SHUT_TOL), LS(f.x0, FRONT_T + SHUT_TOL)]);
  const clearShut = o => !shut.some(poly => polysHit(poly, o));
  if (fold) moving = moving.filter(clearShut);
  // A sweep step touching this front shut (the other door folded back flat across its face) is shrunk, not dropped.
  moving = moving.concat(sweeps.map(o => clearShut(o) ? o : shrinkPoly(o, SHUT_TOL)));
  // 0.64.88 (Ayden 2026-11-30, Argil laundry: the corner's bi-fold swung back flat through the shut doors of the
  // cabinet beside it): a bi-fold keeps the shut fronts it touches as obstacles, a little smaller (the touch is how
  // they were placed), so the pair stops against their faces instead of passing through them.
  const keepNear = fold ? fronts.filter(o => !clearShut(o)).map(o => shrinkPoly(o, SHUT_TOL)) : [];
  const obs = fixedObstacles(c, z0, z1).filter(o => clearShut(o) && !(o.whole && !clearShut(o.whole)) && !(own && polysHit(own, o.whole || o))).concat(fronts.filter(clearShut), keepNear, moving);
  // Boxes first: an obstacle whose box is clear of the front's box can't touch it (same answer, much less work).
  // Only what this front can reach is checked: a circle round its hinge as wide as the door (and its bi-fold leaf).
  const ob = obs.map(o => [o, planBox(o)]);
  if (f.type === 'door') {
    const hx0 = f.hinge === 'R' ? f.x1 : f.x0, ctr = frontLocal(c, f, fr)(hx0, FRONT_T), rr = (f.x1 - f.x0) + (fold ? fold.x1 - fold.x0 : 0) + PULL_OUT + 2;
    for (let i = ob.length - 1; i >= 0; i--) { const q = ob[i][1]; if (q.x1 < ctr.x - rr || q.x0 > ctr.x + rr || q.y1 < ctr.y - rr || q.y0 > ctr.y + rr) ob.splice(i, 1); }
  }
  const hit = polys => polys.some(poly => { const b = planBox(poly); return ob.some(([o, q]) => !(q.x1 < b.x0 || q.x0 > b.x1 || q.y1 < b.y0 || q.y0 > b.y1) && polysHit(poly, o)); });
  if (f.type === 'door') {
    // a bi-fold pair stops at its hinge (185°) or where it meets something
    const pairMax = CORNER_PAIR_MAX;
    const max = Math.min(fold ? pairMax : f.face ? DOOR_MAX : pairCap(c, f), cap || (fold ? pairMax : DOOR_MAX)); let v = max;
    // A bi-fold pair straightens as it swings (both by the same share of their move, as in 3D), so each angle it
    // could stop at is checked along the whole way there.
    if (fold) { v = 0; for (let m = max; m > 0.04; m -= 0.04) { let ok = true; for (let k = 0.1; k <= 1 + 1e-9 && ok; k += 0.1) if (hit(doorPoly(c, f, k * m, fr, cornerFoldShare(k)))) ok = false; if (ok) { v = m; break; } } }
    else for (let a = 0.04; a <= max + 1e-9; a += 0.02) if (hit(doorPoly(c, f, a, fr))) { v = Math.max(0, a - 0.06); break; }
    return { v, poly: doorPoly(c, f, v, fr), sweep: doorSweep(c, f, v, fr, !!fold), z0, z1 };
  }
  // A drawer on a corner's angled face doesn't slide out in 3D; it stays shut but still blocks.
  const full = f.face ? 0 : drawerTravel(c); let v = full;
  if (full && hit(drawerPoly(c, f, full, fr))) { v = 0; for (let t = 0.25; t <= full; t += 0.25) { if (hit(drawerPoly(c, f, t, fr))) break; v = t; } }
  return { v, poly: drawerPoly(c, f, v, fr), z0, z1 };
}
// A door's path from shut to open v, as the door (and pull, and bi-fold leaf) at steps along the way.
function doorSweep(c, f, v, fr, fold) {
  const n = Math.max(1, Math.ceil(v / 0.12)), out = [];
  for (let i = 0; i <= n; i++) { const k = i / n; out.push(...(fold ? doorPoly(c, f, k * v, fr, cornerFoldShare(k)) : doorPoly(c, f, k * v, fr))); }
  return out;
}
const frontKey3 = (c, f) => c.id + ':' + (f.cell !== undefined ? f.cell : f.row) + ':' + f.idx + ':' + f.type;
// 0.64.728 (Ayden 2026-12-28, Argyle Master Closet: "all the drawers in the closet open only this far"): the solve and the
// room's shut fronts are kept per room (by its cabinet list), not once for the whole job. Walk and walk files work out a
// joined room's fronts in that room (inRoomOf3, withRoom); with one cache, the room solved first answered for every room,
// so the closet's drawers were stopped at 1 1/4" by the kitchen's shut fronts, which sit on the same plan spot in the
// kitchen's own plan. Opening one room's cabinets still clears them all (an edit or open can reach a joined room).
let openCache = new WeakMap(), shutCache = new WeakMap();
// 0.64.88 (Ayden 2026-11-30: closing the Argil laundry corner opened the cabinet beside it "and vice versa"): each
// open front keeps the amount it opened to while other cabinets open and close, so only the cabinet clicked moves.
// It is let go when its own cabinet opens or closes (forgetOpen, from setOpen). After an edit it can only open less.
const heldOpen = {};
function forgetOpen(id) { const pre = id + ':'; Object.keys(heldOpen).forEach(k => { if (k.startsWith(pre)) delete heldOpen[k]; }); }
function clearDoorLimits() { openCache = new WeakMap(); shutCache = new WeakMap(); }
// Only which cabinets are open changed (setOpen): the shut fronts of the room are the same, so they are kept.
function clearOpenSolve() { openCache = new WeakMap(); }
// Every open cabinet's doors and drawers, worked out together so none of them run into each other.
// First every drawer slides out, then every door goes to 90° at most, bigger fronts first: a front that would hit
// one already placed opens only as far as it can. Drawers go first (Ayden 2026-11-26: "give drawer cabinet priority"),
// so an open door next to a drawer cabinet swings less instead of holding its drawers back. A 90° corner's bi-fold
// goes before both (0.64.4, Ayden: the corner door "should be open more than this, like almost max"): it needs the
// most room to fold back, so a drawer or door beside it gives way only where it would run into the fold.
// Then doors swing on past 90° where nothing is in the way.
function openSolve() {
  const key = S.cabinets, had = openCache.get(key); if (had) return had;
  // 0.64.482: a window's curtains are fitted round the cabinets and crown beside it (winCover, fixtures.js), so they are
  // worked out once for the whole solve instead of once per front.
  const memo = typeof winCoverMemo !== 'undefined' && !winCoverMemo; if (memo) winCoverMemo = new Map();
  // 0.64.606 (Ayden 2026-12-19, Covered Bridge banquette: "none of the secret drawers or lift up seats work"): fronts open
  // in the room as it is shown (ghostplans.js gplAsOpen: the options shown in, the job pieces they stand in for out), so
  // a secret drawer is not stopped by the plain panel it replaces, nor by an option that is hidden.
  const run = () => openCache.get(key) || (() => { const r = openSolveRun(); openCache.set(key, r); return r; })();
  try { return typeof gplAsOpen === 'function' ? gplAsOpen(run) : run(); } finally { if (memo) winCoverMemo = null; }
}
function openSolveRun() {
  const items = [];
  // 0.64.349: a cabinet opened front by front (frontToggle, walk3d.js) solves only the fronts open; the rest stay shut.
  S.cabinets.forEach((c, ci) => { if (!ui.open[c.id]) return; computeFronts(c).forEach(f => { if ((f.type === 'door' || f.type === 'drawer') && (typeof frontPartOn !== 'function' || frontPartOn(c.id, frontAddr(f)))) items.push({ c, f, ci, area: (f.x1 - f.x0) * (f.z1 - f.z0) }); }); });
  const drw = it => typeof cornerFoldOf === 'function' && it.f.type === 'door' && cornerFoldOf(it.c, it.f) ? 0 : it.f.type === 'drawer' ? 1 : 2;
  // 0.64.23 (Ayden: opening one door snapped the open one beside it shut, both ways): a cabinet that was already
  // open keeps its fronts (up to 90°), and one opened after it opens only as far as it clears them.
  // Cabinets opened together (Open all) share a turn, so drawers, then bigger fronts, still go first among them.
  const turn = it => typeof ui.open[it.c.id] === 'number' ? ui.open[it.c.id] : 0;
  items.sort((a, b) => turn(a) - turn(b) || drw(a) - drw(b) || b.area - a.area || a.ci - b.ci || a.f.row - b.f.row || a.f.idx - b.f.idx || (a.f.x0 - b.f.x0));
  // Every front in the room, shut, with its pull: a door or drawer can't swing or slide into one that stays closed.
  const sig = S.cabinets.length + ':' + S.cabinets.map(c => c.id).join(','), sc = shutCache.get(S.cabinets), same = sc && sc.sig === sig;
  const shutAll = same ? sc.list : [];
  if (!same) S.cabinets.forEach(c => { const fr = frontFrame(c); if (!fr) return; computeFronts(c).forEach(f => { if (f.type !== 'door' && f.type !== 'drawer' && f.type !== 'false') return;
    const z0 = (c.elev || 0) + f.z0, z1 = (c.elev || 0) + f.z1;
    shutAll.push({ key: frontKey3(c, f), lead: f.ride !== undefined ? c.id + ':' + f.rideKey : null, z0, z1, poly: f.type === 'door' ? doorPoly(c, f, 0, fr) : drawerPoly(c, f, 0, fr) }); }); });
  shutCache.set(S.cabinets, { sig, list: shutAll });
  const placed = [], byKey = {}, SQUARE = Math.PI / 2 - 0.02;
  items.forEach(it => {
    const k = frontKey3(it.c, it.f), h = heldOpen[k];
    let r = openOne(it.c, it.f, placed, h !== undefined ? Math.max(h, 1e-3) : SQUARE, shutAll, turn(it));
    // A drawer already out stays out as far as it was.
    if (h !== undefined && it.f.type === 'drawer' && r.v > h) { const fr = frontFrame(it.c); r = { ...r, v: h, poly: drawerPoly(it.c, it.f, h, fr) }; }
    const p = { c: it.c, f: it.f, ...r, held: h !== undefined, turn: turn(it) }; if (r.poly) placed.push(p); byKey[k] = p; });
  // Past 90° comes last for the fronts just opened. A front opened earlier keeps what it had (heldOpen), past 90° too,
  // so opening or closing a cabinet never moves the doors of another one.
  placed.forEach(p => {
    if (p.f.type !== 'door' || p.held || p.v < SQUARE - 1e-6) return;
    const r = openOne(p.c, p.f, placed, 0, shutAll, p.turn); if (r.v > p.v) Object.assign(p, r);
  });
  // A bi-fold's second door straightens only when the pair swings out at all; a pair that can't open stays an L
  // instead of the second door turning out through the cabinet beside it.
  items.forEach(it => { if (it.f.type !== 'door' || typeof cornerFoldOf !== 'function') return; const g = cornerFoldOf(it.c, it.f), m = byKey[frontKey3(it.c, it.f)];
    const gk = g && frontKey3(it.c, g); if (gk && byKey[gk] && m && m.v < 0.02) byKey[gk] = { ...byKey[gk], v: 0 }; });
  Object.values(byKey).forEach(p => { heldOpen[frontKey3(p.c, p.f)] = p.v; });
  return { placed, byKey, shutAll };
}
// How far one front opens: looked up when its cabinet is open, else worked out as if it opened last (closing animation).
// A front that is closing keeps the amount it had while open, so it slides or swings back the way it went out
// (a drawer held back by a bigger one doesn't jump out to full travel and close through it).
const lastOpen = {};
function openAmount(c, f) {
  const sol = openSolve(), k = frontKey3(c, f), hit = sol.byKey[k];
  if (hit) { if (ui.open[c.id]) lastOpen[k] = hit.v; else if (k in lastOpen) return lastOpen[k]; return hit.v; }
  if (!ui.open[c.id] && k in lastOpen) return lastOpen[k];
  const one = () => openOne(c, f, sol.placed, Math.PI / 2 - 0.02, sol.shutAll), r = typeof gplAsOpen === 'function' ? gplAsOpen(one) : one(); sol.byKey[k] = { c, f, ...r }; return r.v;
}
// The widest a door can swing (radians, up to 1.75) before it runs into a wall, a cabinet that sticks out past it,
// or another open door or drawer.
const doorLimit = (c, f) => openAmount(c, f);
// How far a drawer slides out, after anything in its way.
const frontTravel = (c, f) => openAmount(c, f);
// Which door style a front uses, after the template's frame-height rule.
// Top, middle and bottom drawer fronts can each have their own style on the door template. One drawer is the top one.
// Which drawer a drawer front is in its cabinet: 'top', 'bot' (the lowest of two or more) or 'mid'.
// 0.64.378 (Ayden 2026-12-13, Argil (2): What if "Slab top drawer fronts" showed a saving though every top drawer is already a
// slab): the top drawer front is the highest drawer front with NO front of any kind above it, the same front the shop's slab top
// drawer rule (slabTopDrawer) means. It used to be just the highest drawer front, so a lone drawer under an oven opening or
// doors, or the false front under an apron sink's rim, counted as a "top drawer" for the template's Top drawer pick and the
// What if, but not for the slab rule: the What if turned those framed fronts into slabs and priced the difference.
function frontAbove(c, f, all) {
  return (all || computeFronts(c)).some(x => x !== f && !(Math.abs(x.z0 - f.z0) < 0.01 && Math.abs(x.x0 - f.x0) < 0.01) && x.z0 >= f.z1 - 0.01 && x.x1 > f.x0 + 0.01 && x.x0 < f.x1 - 0.01);
}
function drawerSlot(c, f) {
  const all = computeFronts(c), dr = all.filter(drawerLike).sort((a, b) => b.z1 - a.z1), i = dr.findIndex(x => Math.abs(x.z0 - f.z0) < 0.01 && Math.abs(x.x0 - f.x0) < 0.01);
  const topZ = dr.length ? dr[0].z1 : 0, botZ = dr.length ? dr[dr.length - 1].z0 : 0;
  if (i >= 0 && Math.abs(f.z1 - topZ) < 0.01 && !frontAbove(c, f, all)) return 'top';
  if (i >= 0 && dr.length > 1 && Math.abs(f.z0 - botZ) < 0.01) return 'bot';
  return 'mid';
}
function drawerSlotStyle(c, f, dt) {
  if (!dt.drawerTop && !dt.drawerBot) return dt.drawer;
  const s = drawerSlot(c, f);
  return s === 'top' ? dt.drawerTop || dt.drawer : s === 'bot' ? dt.drawerBot || dt.drawer : dt.drawer;
}
/* 0.64.353 (Ayden 2026-12-11, Argil (2): "my what if doesn't work right, i tried to remove the shaker drawer fronts and replace
   with slab", +$0.00): a What if drawer front option (whatif.js) used to write the style into the door templates, the bottom
   layer of how a front gets its style. Two layers above it won: the job's Door style pick (S.job.doorSwap, which mapped the
   Slab right back to 5-piece shaker) and a front's own style (Mozaik imports give every front one). frontTry is the top layer:
   while an option is priced, every drawer front in the job (not mini cabinets) takes the option's style, over the template, the
   swap and the front's own pick; { drawer } for all drawer fronts, { drawerTop } for the top drawer front of each cabinet.
   Only wiTry sets it, and puts it back to null before anything is drawn or saved. */
let frontTry = null;
// 0.64.371 (Ayden 2026-12-12: "what if current door styles specifically and doors and drawer fronts separate"): { door } puts
// the option's style on every door (base, wall, tall, hood "Same as the doors") the same way, drawer fronts left alone.
// slot 'door' asks for the door style; any other slot (or none) asks for the drawer front's.
function frontTryId(c, f, slot) {
  if (!frontTry || /^mini-/.test(c.libId || '') || /^mini-/.test(cabSet(c, 'doorT') || '')) return '';
  const id = slot === 'door' ? frontTry.door : ((slot || (frontTry.drawerTop ? drawerSlot(c, f) : 'mid')) === 'top' && frontTry.drawerTop) || frontTry.drawer;
  return id && S.doorStyles.some(d => d.id === id) ? id : '';
}
// Follows a style's size rules to its replacement, a few hops at most so two styles that point at each other stop.
/* 0.64.380 (Ayden 2026-12-13: "should be part of the door as a replacement option when a minimum and maxium size has been
   met, so for a minimum it can be replaced with {door style} same thing with maximum"): a style has its own replacement
   under its minimum size (swapMin) and over its maximum (swapMax), both shown on the door style. Older styles had one
   swap for both: it stands in for either one left blank. */
const sizeSwapOf = (d, fw, fh) => {
  const n = k => d[k] === '' || d[k] == null ? NaN : +d[k], ok = id => !!id && id !== d.id && S.doorStyles.some(x => x.id === id);
  const lo = fw < n('minW') || fh < n('minH'), hi = fw > n('maxW') || fh > n('maxH');
  const pick = k => d[k] !== undefined && d[k] !== null ? d[k] : d.swap, to = lo ? pick('swapMin') : hi ? pick('swapMax') : '';
  return ok(to) ? to : '';
};
function sizeRuleStyle(ds, fw, fh) {
  for (let i = 0, to; i < 4 && (to = sizeSwapOf(ds, fw, fh)); i++) ds = doorStyle(to);
  return ds;
}
/* 0.64.376 (Ayden 2026-12-12, Argil (2): the job's Door style pick reached the doors but not the panels set "Same as the doors";
   "how many bugs are going to keep popping up"): ONE way every piece in a door style gets its style, so a pick made at any
   layer reaches every piece. Before, fronts (frontBaseStyle), hood fronts (hoodFaceDs), hood sections (hsPieces), end panels
   and legs (panelDoorPick) each walked the layers themselves and each missed a different one: panels and legs missed the Door
   style pick and every What if, hood sections missed the Door style pick. The layers, top first:
     1. a What if being priced (frontTry: doors, drawer fronts, top drawer front), not on mini cabinets;
     2. the piece's own pick (a front's or hood section's style, a panel's or hood's style picked by hand), else the base
        (the door template's door, drawer front or false front, or "Same as the doors");
     3. the job's Door style pick (S.job.doorSwap) on whatever 1-2 gave.
   kind: 'door' | 'drawer' | anything else (false fronts: no What if). f: the front, for the top drawer slot. c may be null (a
   leg drawn in the room): then only the job-wide What if applies. Quote check (quotecheck.js) checks every job against it. */
function styleFor(c, kind, own, base, f) {
  const ok = id => !!id && S.doorStyles.some(d => d.id === id);
  const tr = c ? (kind === 'door' ? frontTryId(c, f, 'door') : kind === 'drawer' ? frontTryId(c, f, f ? undefined : 'mid') : '')
    : kind === 'door' && frontTry && ok(frontTry.door) ? frontTry.door : '';
  if (tr) return tr;
  return doorSwapId(ok(own) ? own : base);
}
// The style a front gets before size rules: an opening can pick its own style; otherwise the door template decides.
function frontBaseStyle(c, f, dt) {
  dt = dt || doorTpl(cabSet(c, 'doorT'));
  const ty = f.was || f.type, dw = ty === 'drawer' || drawerLike(f);
  // 0.64.288: the job's door library swap (doorSwapId) shows the library's closest style in its place (styleFor, layer 3).
  return doorStyle(styleFor(c, ty === 'door' ? 'door' : dw ? 'drawer' : 'false', f.style, ty === 'door' ? (c.cat === 'Wall' && dt.wallDoor) || dt.door : dw ? drawerSlotStyle(c, f, dt) : dt.falseFront, f));
}
// 0.64.20 (Ayden 2026-11-26: "painted hdm doors dont have this 5 piece look because they are made from one piece with a panel put in"):
// a shop-made HDM/MDF framed door is one solid frame, so it is drawn with no stile/rail joints, only the panel seam.
// Bought framed doors (wood, Bywater 5 piece melamine) keep their five-piece joints.
// 0.64.46 (Ayden 2026-11-30: "when i specify panel grain you can make the grain go the horizontal right?"): a bought door's
// panel (a slab: the whole face) runs its grain across when its order says Horizontal Grain: the Bywater Face (for a slab
// Bywater's default is Horizontal Grain, as the CSV sends it), or the order form's Panel face.
function panelAcross(ds, framed) {
  if (ds && ds.grainH) return true;
  if (!ds || ds.source !== 'buyout') return false;
  const face = typeof doorExportOf === 'function' && doorExportOf(S) === 'bywater' && typeof bywaterStyle === 'function' ? bywaterStyle(ds, framed).face : ds.vFace;
  return /horizontal/i.test(String(face || ''));
}
/* 0.64.55 (Ayden 2026-11-30: "since these are the doors were getting through lewis they have an interior panel and show depth";
   then "the upper and lower rails are cut into to produce the shape not just the added on corners"): arched rails, like
   Lewis's (118) Double flat top arch. ds.arch 'flattop' arches the top rail of each top opening, 'flattop2' (double) the
   bottom rail too. The rail width (2 1/2") is at the stiles; the arch is cut INTO the rail: across the middle the rail is
   archRise (default 1") narrower, and the inside edge comes back down in an S curve (smoothstep) to full width where it meets
   the stile, over archRun (default 28% of the opening) at each end. doorLayout makes the arched rail the narrow (cut) width and
   the opening that much taller; archGeom returns the shoulders left at each end (frame material, grain across) and each arched
   opening's outline. Square openings have none. */
// 0.64.280 (Ayden 2026-12-07: "we need something to tell other door styles to have the arch ... we can do arch shakers and arch
// beveled"): any framed style can have the arch (routed and two-piece cut it into the one-piece frame on the CNC).
const railArchOf = ds => ds && ds.type !== 'slab' && (ds.arch === 'flattop' || ds.arch === 'flattop2') ? ds.arch : '';
// How deep the arch cuts into the top ('T') or bottom ('B') rail: archRise (default 1"), leaving at least 3/4" of rail.
function archCut(ds, side) {
  const a = railArchOf(ds); if (!a || (side === 'B' && a !== 'flattop2')) return 0;
  const R = (+ds[side === 'T' ? 'rT' : 'rB'] > 0 ? +ds[side === 'T' ? 'rT' : 'rB'] : +ds.rail) || 0;
  return Math.max(0, Math.min(+ds.archRise > 0 ? +ds.archRise : 1, R - 0.75));
}
function archGeom(ds, lay, fh) {
  const a0 = railArchOf(ds); if (!a0) return [];
  const T = lay.frame.find(m => m.kind === 'rail' && m.side === 'T'), B = lay.frame.find(m => m.kind === 'rail' && m.side === 'B');
  if (!T || !B) return [];
  const sm = t => t * t * (3 - 2 * t), N = 12;
  return lay.fields.map(fl => {
    if (fl.cutShaped) return null;
    const top = Math.abs(fl.z1 - T.z0) < 0.01, bot = a0 === 'flattop2' && Math.abs(fl.z0 - B.z1) < 0.01;
    if (!top && !bot) return null;
    const { x0, x1, z0, z1 } = fl, W = x1 - x0, H = z1 - z0;
    const a = Math.min(+ds.archRun > 0 ? +ds.archRun : W * 0.28, W * 0.45), hT = top ? Math.min(archCut(ds, 'T'), H / 3) : 0, hB = bot ? Math.min(archCut(ds, 'B'), H / 3) : 0;
    if (!(a > 0.2 && (hT > 0.1 || hB > 0.1))) return null;
    // A curve from the stile (t = 0, at full rail width) to the flat (t = 1): x along from xs in direction dx, z off ze by dz.
    const curve = (xs, dx, ze, dz) => { const h = dz > 0 ? hB : hT; return Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return [xs + dx * a * t, ze + dz * h * (1 - sm(t))]; }); };
    const pieces = [], out = [];
    // topE: the arched edge under the top rail, right stile to left; botE: over the bottom rail, left to right.
    let topE = null, botE = null;
    if (bot) { const L = curve(x0, 1, z0, 1), R = curve(x1, -1, z0, 1); pieces.push([[x0, z0], ...L.slice().reverse()].reverse(), [[x1, z0], ...R]); botE = [...L, ...R.slice().reverse()]; out.push(...botE); }
    else out.push([x0, z0], [x1, z0]);
    if (top) { const R = curve(x1, -1, z1, -1), L = curve(x0, 1, z1, -1); pieces.push([[x1, z1], ...R.slice().reverse()].reverse(), [[x0, z1], ...L]); topE = [...R, ...L.slice().reverse()]; out.push(...topE); }
    else out.push([x1, z1], [x0, z1]);
    return { fl, pieces, out, topE, botE };
  }).filter(Boolean);
}
/* 0.64.280 (Ayden 2026-12-07: "the lewis front still has the archs as seperate from the rails when they should be one piece"):
   an arched rail is one piece: its full width at the stiles, its inside edge cut along the arch of every opening under (or
   over) it. Polygons [[x, z], ...] for the top ('T') and bottom ('B') rails that have an arch; xa..xb = the rail's ends. */
function archRailPolys(ds, lay, fh, xa, xb) {
  const g = archGeom(ds, lay, fh); if (!g.length) return {};
  const T = lay.frame.find(m => m.kind === 'rail' && m.side === 'T'), B = lay.frame.find(m => m.kind === 'rail' && m.side === 'B'), out = {};
  const tops = g.filter(q => q.topE).sort((a, b) => b.fl.x0 - a.fl.x0), bots = g.filter(q => q.botE).sort((a, b) => a.fl.x0 - b.fl.x0);
  if (tops.length) { const zf = T.zf ?? T.z0; out.T = [[xa[0], fh], [xb[0], fh], [xb[1], zf], ...tops.flatMap(q => q.topE), [xa[1], zf]]; }
  if (bots.length) { const zf = B.zf ?? B.z1; out.B = [[xa[0], 0], [xa[1], zf], ...bots.flatMap(q => q.botE), [xb[1], zf], [xb[0], 0]]; }
  return out;
}
// A mitered frame: the outside stiles and rails meet on 45° lines at the four corners.
const miterFrame = ds => !!ds && ds.joint === 'miter' && ds.type !== 'slab' && !onePieceFrame(ds);
// The four outside frame pieces of a front as polygons [[x, z], ...] in front-local inches, each with its kind: square-cut
// (stiles full height, rails between them) or mitered (each piece runs to the corner on a 45° line). Mid rails and stiles
// are always square-cut. Used for the joint lines and the grain direction in elevation, door previews and 3D.
function framePolys(ds, lay, fw, fh) {
  const st = lay.frame.filter(m => m.kind === 'stile' || m.kind === 'rail');
  const rect = m => ({ kind: m.kind, pts: [[m.x0, m.z0], [m.x1, m.z0], [m.x1, m.z1], [m.x0, m.z1]] });
  if (!miterFrame(ds)) {
    const T = st.find(m => m.side === 'T'), ar = T && railArchOf(ds) ? archRailPolys(ds, lay, fh, [T.x0, T.x0], [T.x1, T.x1]) : {};
    return lay.frame.map(m => m.kind === 'rail' && ar[m.side] ? { kind: 'rail', pts: ar[m.side], arch: true } : rect(m));
  }
  const L = st.find(m => m.side === 'L'), R = st.find(m => m.side === 'R'), B = st.find(m => m.side === 'B'), T = st.find(m => m.side === 'T');
  const sl = L.x1, sr = R.x0, rb = B.zf ?? B.z1, rt = T.zf ?? T.z0, ar = railArchOf(ds) ? archRailPolys(ds, lay, fh, [0, sl], [fw, sr]) : {};
  return [
    { kind: 'stile', pts: [[0, 0], [sl, rb], [sl, rt], [0, fh]] }, { kind: 'stile', pts: [[fw, 0], [fw, fh], [sr, rt], [sr, rb]] },
    ar.B ? { kind: 'rail', pts: ar.B, arch: true } : { kind: 'rail', pts: [[0, 0], [fw, 0], [sr, rb], [sl, rb]] }, ar.T ? { kind: 'rail', pts: ar.T, arch: true } : { kind: 'rail', pts: [[0, fh], [sl, rt], [sr, rt], [fw, fh]] },
    ...lay.frame.filter(m => m.kind !== 'stile' && m.kind !== 'rail').map(m => ({ kind: m.kind, pts: [[m.x0, m.z0], [m.x1, m.z0], [m.x1, m.z1], [m.x0, m.z1]] })),
  ];
}
// 0.64.73 (Ayden 2026-11-30: "when its a buyout door i want those settings to take affect"): a bought framed door (Buyout,
// Bywater, or any frame material but HDM/MDF, routed and two-piece styles too) is a real five-piece door, so it shows its
// joints, Traditional/Mitered, and rails with the grain across. Only a shop-made HDM/MDF frame is one solid piece.
const boughtFrame = ds => !!ds && ds.type !== 'slab' && (ds.source === 'buyout' || !!ds.bwBuy || (typeof makerFor === 'function' && makerFor(ds).kind !== 'shop'));
const fivePieceLook = ds => !!ds && ds.type !== 'slab' && !onePieceFrame(ds);
const onePieceFrame = ds => !!ds && (cncFramed(ds) || ds.type === 'fivepiece') && !boughtFrame(ds);
// 0.64.754: a cabinet's fronts in Grain match order (c.grainMatch 'v' top down then left to right, 'h' left to right then
// top down); corner faces and open sections aren't on the flat face, so they are left out. [] when the cabinet isn't matched.
function grainOrder(c, fronts) {
  if (!c || (c.grainMatch !== 'v' && c.grainMatch !== 'h')) return [];
  const fs = fronts.filter(f => f.type !== 'open' && !f.face), h = c.grainMatch === 'h';
  return fs.length > 1 ? fs.slice().sort((a, b) => h ? (a.x0 - b.x0) || (b.z1 - a.z1) : (b.z1 - a.z1) || (a.x0 - b.x0)) : [];
}
// 0.64.207 (Ayden 2026-12-04: "shaker jobs get a slab drawer by default"): on a 5 piece style the narrow top drawer
// front (10" or less, nothing but drawers below it, the top front of its cabinet) is a slab in the same finish. A top drawer
// style picked on the door template (or the job's Top drawer front) wins, and so does a style picked on the opening.
// 0.64.213: on/off and the height come from Settings › Shop (Slab top drawer, 10" unless changed there).
// 0.64.380 (Ayden 2026-12-13: "just what i select"): that rule is gone; a top drawer is the style picked for it (the door
// template's Top drawer front, else the drawer fronts). slabTopMax stays for old callers and is always 0.
const slabTopMax = () => 0;
// A hardwood a door maker lists (not MDF, HDM, melamine or laminate): doorWoodKey in pricing.js.
const hardwoodMat = m => typeof doorWoodKey === 'function' && !!doorWoodKey(m);
// 0.64.380: jobBuysHardwood (hardwood slabs bought on jobs with hardwood shaker) is gone; the door style's Hardwood maker says.
function frontStyle(c, f) {
  const dt = doorTpl(cabSet(c, 'doorT'));
  let ds = frontBaseStyle(c, f, dt);
  const fh = f.z1 - f.z0, fw = f.x1 - f.x0;
  ds = withFinish(swapPanels(sizeRuleStyle(ds, fw, fh), panelSwapOf(c, f)), c);
  // 0.63.22 (Ayden 2026-11-24: "we only make hdm doors in house, if the material is maple doors we have other people make it"):
  // a door style with a frame in any material but HDM/MDF is ordered from the door maker (Buyout).
  // 0.64.380: who makes it is the style's Paint grade / Hardwood maker pick (applyMaker in pricing.js), nothing else.
  const pre = ds;
  if (typeof applyMaker === 'function') ds = applyMaker(ds);
  // 0.64.45: bought framed doors are traditional (cope and stick) or mitered, by the job's or room's Door joints pick.
  if (ds.type !== 'slab' && ds.source === 'buyout') ds = { ...ds, joint: cabSet(c, 'doorJoint') === 'miter' ? 'miter' : 'cope' };
  if (grainH(c)) ds = { ...ds, grainH: true };
  // 0.63.35: the style's split rules and the section's own mid stiles and rails (Face tab).
  ds = splitDs(ds, fw, fh, frontKind(c, f, ds), f.mids);
  const { nR, nS, mrs, mss } = doorMids(ds, fw, fh), sum = a => a.reduce((x, y) => x + y, 0);
  /* 0.64.380 (Ayden 2026-12-13: "i just want it to be whatever i select", "same thing for all doors and drawers"): a front is
     the style picked for it, nothing else. No hidden rule turns a picked framed style into a slab any more: the shop's slab
     top drawer rule and the door template's "Slab under" height are gone, and a front too short or narrow for the style's
     full rails or stiles gets its outside rails (or stiles) cut down to fit, not a slab. Only a front too small for even 1"
     rails and a 2" panel (or the style's own, if narrower) is a slab. */
  const mp = +ds.minPanel > 0 ? +ds.minPanel : 2, fit = (k1, k2, k0, oa, mids, n, sz, o1, o2) => {
    const a = +ds[k1] || ds[k0], b = +ds[k2] || ds[k0], room = sz - mids - (n + 1) * mp;
    if (a + b <= room + 1e-6) return;
    const w = Math.floor(room / 2 * 16) / 16;
    if (w >= Math.min(1, ds[k0] || 1)) ds = { ...ds, [k1]: Math.min(a, w), [k2]: Math.min(b, w), [o1]: Math.min(a, w), [o2]: Math.min(b, w), _fit: 1 };
  };
  if (ds.type !== 'slab') { fit('rT', 'rB', 'rail', 0, sum(mrs), nR, fh, 'topRail', 'botRail'); fit('sL', 'sR', 'stile', 0, sum(mss), nS, fw, 'leftStile', 'rightStile'); }
  const needH = (+ds.rT || ds.rail) + (+ds.rB || ds.rail) + sum(mrs) + (nR + 1) * mp, needW = (+ds.sL || ds.stile) + (+ds.sR || ds.stile) + sum(mss) + (nS + 1) * mp;
  const framed = ds.type !== 'slab' && fh >= needH - 1e-6 && fw >= needW - 1e-6;
  // 0.64.108: a framed style's front too small for its frame is ordered as a slab, so it is priced as one (doorWoodTable).
  if (!framed && ds.type !== 'slab') ds = { ...ds, _flat: 1 };
  // 0.64.410: the wood round an apron sink (apronFill) too small for the style's frame is a strip the shop cuts from the
  // front material, like a flat panel (panelBuys): made here at the style's own rate, never ordered as a door maker's slab.
  if (f.apron && !framed && !pre.bought) ds = { ...pre, ...(ds.grainH ? { grainH: true } : {}), type: 'slab', source: 'make', woodCost: 'off' };
  return { ds, framed, dt };
}
// Frame members and panel openings of one front, in front-local inches (x from the left edge, z up from the bottom).
// A slab, or a front too small for its frame, is one field covering the whole face.
function doorLayout(ds, fw, fh, framed) {
  if (!framed) return { frame: [], fields: [{ x0: 0, z0: 0, x1: fw, z1: fh, i: 0, pt: ds.panelType }] };
  // 0.63.39: a piece can have its own left and right stiles and top and bottom rails (sL, sR, rT, rB; else stile and rail).
  const own = k => +ds[k] > 0 ? +ds[k] : 0;
  // 0.64.55: an arched rail is cut into: it is the narrow width across the middle (archCut), the opening that much taller.
  const S = ds.stile, R = ds.rail, SL = own('sL') || S, SR = own('sR') || S, RT = (own('rT') || R) - archCut(ds, 'T'), RB = (own('rB') || R) - archCut(ds, 'B'), { nR, nS, mrs, mss } = doorMids(ds, fw, fh), sum = a => a.reduce((x, y) => x + y, 0);
  const frame = [
    { kind: 'stile', side: 'L', x0: 0, z0: 0, x1: SL, z1: fh }, { kind: 'stile', side: 'R', x0: fw - SR, z0: 0, x1: fw, z1: fh },
    { kind: 'rail', side: 'B', x0: SL, z0: 0, x1: fw - SR, z1: RB, zf: own('rB') || R }, { kind: 'rail', side: 'T', x0: SL, z0: fh - RT, x1: fw - SR, z1: fh, zf: fh - (own('rT') || R) },
  ];
  const ws = splitSizes(ds.splitW, nS + 1, fw - SL - SR - sum(mss), fw, fh), hs = splitSizes(ds.splitH, nR + 1, fh - RT - RB - sum(mrs), fw, fh), fields = [];
  const cols = [], rows = []; let x = SL, z = fh - RT;
  ws.forEach((w, i) => { cols.push([x, x + w]); x += w + (mss[i] || 0); });
  hs.forEach((h, i) => { rows.push([z - h, z]); z -= h + (mrs[i] || 0); });
  // A mid stile runs between the rails' full widths (an arched rail is only cut narrower inside the openings).
  for (let i = 0; i < nS; i++) frame.push({ kind: 'midstile', i, x0: cols[i][1], z0: own('rB') || R, x1: cols[i][1] + mss[i], z1: fh - (own('rT') || R) });
  // Each opening is numbered across then down from the top left, and can swap its panel for another kind.
  cols.forEach(([x0, x1], ci) => {
    for (let ri = 0; ri < nR; ri++) frame.push({ kind: 'midrail', i: ri, x0, z0: rows[ri][0] - mrs[ri], x1, z1: rows[ri][0] });
    rows.forEach(([z0, z1], ri) => { const i = ri * cols.length + ci; fields.push({ x0, z0, x1, z1, i, pt: twoPt(ds, (ds.fieldPanels || [])[i] || ds.panelType) }); });
  });
  fields.sort((a, b) => a.i - b.i);
  fields.forEach(fl => { const o = cutOutline(ds, fl); if (o) { fl.out = o; fl.cutShaped = 1; } });
  // 0.64.280: an arched opening's outline (the frame is one piece with the arch cut in), like any shaped opening.
  if (railArchOf(ds)) archGeom(ds, { frame, fields }, fh).forEach(g => { g.fl.out = g.out.map(([x, z]) => [r3(x), r3(z)]); g.fl.arch = 1; });
  return { frame, fields };
}
/* 0.64.280: swapping what is in a door's openings without a new style (RULE Ayden 2026-12-04: a style is a shape). The swap
   comes from the opening (f.pnl / f.pshape, Face tab or the opening's Panel pick) or else, for doors only, from the cabinet
   (c.pnl / c.pshape, "Door panels"). A slab cut through gets a border (Settings › Shop, 2 1/2" unless changed) and is made
   like a one-piece routed door: the opening cut out, with a rabbet on the back for the glass. */
function panelSwapOf(c, f) {
  if (f && (f.pnl || f.pshape)) return { pt: f.pnl || '', shape: f.pshape || '' };
  if (c && (c.pnl || c.pshape) && f && (f.was || f.type) === 'door') return { pt: c.pnl || '', shape: c.pshape || '' };
  return null;
}
function swapPanels(ds, sw) {
  if (!ds || !sw || (!sw.pt && !sw.shape)) return ds;
  const o = { ...ds };
  if (sw.pt === 'solid') {
    if (seeThruPt(o.panelType)) o.panelType = 'flat';
    o.fieldPanels = (o.fieldPanels || []).map(v => v && seeThruPt(v) ? '' : v);
  } else if (sw.pt) {
    if (o.type === 'slab') {
      const b = typeof shopVal === 'function' ? +shopVal('cutBorder') || 2.5 : 2.5;
      Object.assign(o, { type: 'routed', stile: b, rail: b, sL: 0, sR: 0, rT: 0, rB: 0, midRails: 0, midStiles: 0, midRailsF: '', midStilesF: '', splitH: [], splitW: [], insideProfile: 'square', design: 'none', cncGroup: '', _slabCut: 1 });
    }
    o.panelType = sw.pt; o.fieldPanels = [];
  }
  if (sw.shape) o.cutShape = sw.shape === 'square' ? '' : sw.shape;
  return o;
}
// The shape cut in one opening (fl.out: [[x, z], ...] counter-clockwise, front-local inches), or null when it is square.
// It goes on every see-through opening (glass, mesh, open...), or every opening when the style says Shape every opening (cutAll).
// Arch top and Cathedral rise cutRise (else a third of the height, at most half the width) from where the sides stop.
function cutOutline(ds, fl) {
  const sh = ds && ds.cutShape; if (!sh || !(ds.cutAll || seeThruPt(fl.pt))) return null;
  const { x0, z0, x1, z1 } = fl, w = x1 - x0, h = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  if (!(w > 1 && h > 1)) return null;
  const arc = (rx, rz, ax, az, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [ax + rx * Math.cos(a), az + rz * Math.sin(a)]; });
  let pts = null;
  if (sh === 'round') { const r = Math.min(w, h) / 2; pts = arc(r, r, cx, cz, 0, 2 * Math.PI, 48).slice(0, -1); }
  else if (sh === 'oval') pts = arc(w / 2, h / 2, cx, cz, 0, 2 * Math.PI, 48).slice(0, -1);
  else if (sh === 'diamond') pts = [[cx, z0], [x1, cz], [cx, z1], [x0, cz]];
  else if (sh === 'octagon') { const k = Math.min(w, h) * 0.29; pts = [[x0 + k, z0], [x1 - k, z0], [x1, z0 + k], [x1, z1 - k], [x1 - k, z1], [x0 + k, z1], [x0, z1 - k], [x0, z0 + k]]; }
  else if (sh === 'arch' || sh === 'cathedral') {
    const rise = Math.max(0.25, Math.min(+ds.cutRise > 0 ? +ds.cutRise : Math.min(w / 2, h / 3), h - 0.5)), zs = z1 - rise;
    if (sh === 'arch') pts = [[x0, z0], [x1, z0], ...arc(w / 2, rise, cx, zs, 0, Math.PI, 24)];
    else {
      // Two curves meeting in a point: each a piece of a circle that stops before its top.
      const a = 0.5, g = t => Math.sqrt(Math.max(0, 1 - (1 - a * t) ** 2)) / Math.sqrt(1 - (1 - a) ** 2), N = 14;
      const right = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return [x1 - t * w / 2, zs + rise * g(t)]; });
      const left = right.slice(0, -1).reverse().map(([x, z]) => [2 * cx - x, z]);
      pts = [[x0, z0], [x1, z0], ...right, ...left];
    }
  } else if (sh === 'custom') {
    const nums = String(ds.cutPts || '').split(/[\s;]+/).map(q => q.split(',').map(Number)).filter(q => q.length === 2 && q.every(Number.isFinite));
    if (nums.length >= 3) pts = nums.map(([u, v]) => [x0 + w * Math.max(0, Math.min(100, u)) / 100, z0 + h * Math.max(0, Math.min(100, v)) / 100]);
  }
  if (!pts || pts.length < 3) return null;
  const area = pts.reduce((t, p, i) => { const q = pts[(i + 1) % pts.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0);
  if (Math.abs(area) < 0.5) return null;
  return (area < 0 ? pts.reverse() : pts).map(([x, z]) => [r3(x), r3(z)]);
}
const cutShapeName = (ds, fl) => fl && fl.arch ? 'Arched' : ((CUT_SHAPES.find(x => x.v === (ds && ds.cutShape)) || {}).l || '').replace(/ \(.*\)$/, '');
// Names a door formula can use: W and H are the door's width and height, plus the job variables.
const doorVars = (fw, fh) => k => k === 'W' ? fw : k === 'H' ? fh : (v => v ? +v.v : undefined)((S.job.vars || []).find(x => x.k === k));
const MAX_MIDS = 12;
// Mid rails and mid stiles of one door: how many (a number, or a formula like round(H/12) - 1 that wins when set)
// and each one's width (its own size or formula, else the style's mid rail or mid stile width). Top to bottom, left to right.
function doorMids(ds, fw, fh) {
  const vars = doorVars(fw, fh);
  const count = (f, n) => { const t = String(f ?? '').trim(); if (t) { try { const v = Math.round(evalExpr(t, vars)); if (isFinite(v)) return Math.max(0, Math.min(MAX_MIDS, v)); } catch (_) {} } return Math.max(0, Math.min(MAX_MIDS, n | 0)); };
  const widths = (list, n, dflt) => Array.from({ length: n }, (_, i) => { const t = String((list || [])[i] ?? '').trim(); if (t) { try { const v = evalExpr(t, vars); if (v > 0) return v; } catch (_) {} } return dflt; });
  const nR = count(ds.midRailsF, ds.midRails), nS = count(ds.midStilesF, ds.midStiles);
  return { nR, nS, mrs: widths(ds.midRailWs, nR, ds.midRailW || ds.rail), mss: widths(ds.midStileWs, nS, ds.midStileW || ds.stile) };
}
/* 0.63.35 (Ayden 2026-11-24: "make me in the door styles to automatically add rails or stiles when parameters are met ...
   automatic stiles when a product is to wide or rails when a product is too long or when its marked as an island end panel it
   automatically gets a split unless its below a certain width"). A door style keeps split rules: for a kind of front or panel,
   wider than / taller than -> this many mid stiles and mid rails. The biggest count of every rule that fits wins. A section's
   or panel's own count (Face tab, mids {S, R}) wins over the rules. Counts that would not leave a panel field drop to fit. */
const SPLIT_KINDS = [['any', 'Every front and panel'], ['door', 'Doors'], ['drawer', 'Drawer and false fronts'], ['topdrawer', 'Top drawer fronts'], ['panel', 'End panels (all)'], ['island', 'Island end panels'], ['apfront', 'Appliance panel fronts'], ['leg', 'Leg faces']];
// 0.64.319: and its own pull or knob (hwPull, a hardware id) and how many on each front (pullN), from the row or leaf.
// 0.64.701: and where a cup/bin pull goes on a side-hinged door (pullOn 'stile': stood on end on the latch stile).
const fPull = o => ({ ...(o && o.hwPull ? { hwPull: o.hwPull } : {}), ...(o && +o.pullN > 1 ? { pullN: +o.pullN | 0 } : {}), ...(o && (o.pullOn === 'stile' || o.pullOn === 'stileIn') ? { pullOn: o.pullOn } : {}) });
// 0.64.483: an opening's own top drawer rails pick (redRail 'on' = reduced, 'off' = the style's; Face tab), over the rule.
const fRed = o => o && (o.redRail === 'on' || o.redRail === 'off') ? { redRail: o.redRail } : {};
const fMids = o => ({ ...(o && o.mids && (o.mids.S != null || o.mids.R != null) ? { mids: { ...o.mids } } : {}), ...fPanel(o), ...fPull(o), ...fRed(o) });
// 0.64.280: an opening's own panel swap (pnl: PANEL_SWAPS) and opening shape (pshape: CUT_SHAPES, 'square' = none) ride along
// with its mids onto every front it makes.
const fPanel = o => o && (o.pnl || o.pshape) ? { ...(o.pnl ? { pnl: o.pnl } : {}), ...(o.pshape ? { pshape: o.pshape } : {}) } : {};
// What kind of front this is for the rules.
/* 0.63.50: the top drawer of a cabinet is 'drawer-top' when the style has a Top drawer fronts rule.
   0.64.483 (Ayden 2026-12-16: "top drawer fronts that are not slab ... need to have the same width styles as a regular drawer
   front but smaller rails, to like 1.5"; "the top drawers on dwr banks get reduced shaker, the only thing that wont is cabinets
   where its not the top dwr front or on single or double dwr cabs"): the top drawer of a drawer bank is 'drawer-bank', which
   takes the Product rules top drawer rails (topDrawerRail) at any height and every rule a top drawer takes. The top drawer is
   the drawer (or drawer-like false front) at the very top of the cabinet's fronts: nothing above it. It is reduced on a drawer
   bank (at least the rule's count of drawers stacked, side by side counts once) and over doors (a drawer over doors, a sink's
   false front); a cabinet of only 1 or 2 drawers keeps the style's rails. */
function frontKind(c, f, ds) {
  if (c && c.made === 'apfront') return 'apfront';
  const t = (f && (f.was || f.type)) || 'door';
  const dl = (t === 'drawer' || drawerLike(f)) && ds && ds.type !== 'slab' && c && !c.made;
  // Picked by hand on the front (Face tab › Top drawer rails): reduced, or the style's rails, whatever the rule says.
  if (dl && f.redRail === 'on') return 'drawer-bank';
  if (dl && f.redRail === 'off') return 'drawer';
  const td = dl ? topDrawerRail() : null;
  if (td && ((ds.splitRules || []).some(r => r.on === 'topdrawer') || td.w > 0)) {
    try {
      const fr = computeFronts(c), top = Math.max(...fr.map(x => x.z1));
      if (Math.abs(f.z1 - top) < 0.01) {
        // Ayden 2026-12-16 ("they do get it since its a top dwr"): a drawer (or a sink's false front) over doors is a top
        // drawer too; only cabinets of 1 or 2 drawers and nothing else keep the style's rails.
        const rows = new Set(fr.filter(drawerLike).map(x => Math.round(x.z0 * 8))), doorsUnder = fr.some(x => !drawerLike(x) && x.type !== 'open' && x.z1 <= f.z0 + 0.01);
        return td.w > 0 && (rows.size >= Math.max(1, td.bank) || doorsUnder) ? 'drawer-bank' : 'drawer-top';
      }
    } catch (_) {}
  }
  return t === 'drawer' || t === 'false' ? 'drawer' : 'door';
}
// 0.64.483: the Product rules top drawer front rails (w, 0 = off) and how many drawers stacked make a drawer bank (bank), the
// job's own or else the shop's (Settings › Product rules › Doors and drawer fronts).
function jobLenRule(k, def) {
  const j = ((S && S.job || {}).rules || {})[k];
  if (j !== undefined && j !== '' && j !== null && isFinite(+j) && +j >= 0) return +j;
  const v = typeof shopVal === 'function' ? +shopVal(k) : NaN;
  return isFinite(v) && v >= 0 ? v : def;
}
function topDrawerRail() { return { w: jobLenRule('topDrwRail', 1.5), bank: jobLenRule('topDrwBank', 3) }; }
const splitNum = v => v !== '' && v !== null && v !== undefined && isFinite(+v);
function splitRuleHits(r, fw, fh, kind) {
  const on = r.on || 'any';
  if (on !== 'any' && on !== kind && !(on === 'panel' && kind === 'island') && !(on === 'drawer' && /^drawer-(top|bank)$/.test(kind)) && !(on === 'topdrawer' && /^drawer-(top|bank)$/.test(kind))) return false;
  if (splitNum(r.wOver) && !(fw > +r.wOver)) return false;
  if (splitNum(r.hOver) && !(fh > +r.hOver)) return false;
  if (splitNum(r.hUnder) && !(fh < +r.hUnder)) return false;
  return true;
}
// The rule counts for a front or panel fw wide and fh tall: { S, R, rules } (null = no rule sets it).
function splitRuleCounts(ds, fw, fh, kind) {
  let S = null, R = null, sw = null, rw = null; const rules = [];
  (ds && ds.splitRules || []).forEach((r, i) => {
    if (!splitRuleHits(r, fw, fh, kind)) return;
    const hs = splitNum(r.stiles), hr = splitNum(r.rails), ws = splitNum(r.stileW) && +r.stileW > 0, wr = splitNum(r.railW) && +r.railW > 0; if (!hs && !hr && !ws && !wr) return;
    if (hs) S = Math.max(S ?? 0, +r.stiles | 0); if (hr) R = Math.max(R ?? 0, +r.rails | 0);
    // 0.63.50 (Ayden 2026-11-25: reduced shaker drawers, top and bottom rails 1 1/2; legs the other way, stiles 1 1/2):
    // a rule can also set the outside stile or rail width. The narrowest of the rules that fit wins.
    if (ws) sw = Math.min(sw ?? Infinity, +r.stileW); if (wr) rw = Math.min(rw ?? Infinity, +r.railW); rules.push(i);
  });
  return { S, R, rules, sw, rw };
}
// The style with its split rules and the piece's own counts worked in. Unchanged when nothing applies (same outputs).
// ds._extraMids = mid stiles and rails past the style's own (each one adds the style's Each extra mid price).
function splitDs(ds, fw, fh, kind, man) {
  if (!ds || ds.type === 'slab' || !(fw > 0) || !(fh > 0)) return ds;
  const base = doorMids(ds, fw, fh), rc = splitRuleCounts(ds, fw, fh, kind);
  // 0.64.483: a drawer bank's top drawer front's rails are the Product rules width when narrower than the style's (stiles stay the style's).
  // A style's own Top drawer rule still counts: the narrowest wins, and a width set by hand (Face tab) over both.
  // (Reduced picked by hand with the rule's width at 0: 1 1/2".)
  if (kind === 'drawer-bank') { const w = topDrawerRail().w || 1.5; if (w < (+ds.rail || 0)) rc.rw = Math.min(rc.rw ?? Infinity, w); }
  let nS = man && splitNum(man.S) ? +man.S | 0 : rc.S, nR = man && splitNum(man.R) ? +man.R | 0 : rc.R;
  // 0.63.39 (Ayden 2026-11-24: "let me click on the face and set the opening distance and rail or stile width"): a panel's
  // own sizes: st / rl = its outside stiles / rails, ms / mr = each mid stile / rail, W / H = each opening across / up.
  const ONE = ['sL', 'sR', 'rT', 'rB'], pos = v => splitNum(v) && +v > 0;
  // Rule widths for the outside frame, under anything set by hand.
  if (rc.sw || rc.rw) { const m2 = { ...(man || {}) }; [['sL', rc.sw], ['sR', rc.sw], ['rT', rc.rw], ['rB', rc.rw]].forEach(([k, v]) => { if (v && !pos(m2[k])) m2[k] = v; }); man = m2; }
  const sz = man && [...ONE, 'ms', 'mr', 'W', 'H'].some(k => ONE.includes(k) ? pos(man[k]) : Array.isArray(man[k]) && man[k].some(pos));
  if (nS === null && nR === null && !sz) return ds;
  if (nS === null) nS = base.nS; if (nR === null) nR = base.nR;
  nS = Math.max(0, Math.min(MAX_MIDS, nS)); nR = Math.max(0, Math.min(MAX_MIDS, nR));
  if (nS === base.nS && nR === base.nR && !sz) return ds;
  const o = { ...ds };
  // Its own outside stiles and rails, also on the door order (Left stile, Right stile, Top rail, Bottom rail).
  if (sz) [['sL', 'leftStile'], ['sR', 'rightStile'], ['rT', 'topRail'], ['rB', 'botRail']].forEach(([k, v]) => { if (pos(man[k])) { o[k] = +man[k]; o[v] = +man[k]; } });
  const mp = +o.minPanel > 0 ? +o.minPanel : 2, msw = +o.midStileW || +o.stile || 0, mrw = +o.midRailW || +o.rail || 0;
  const fS = (+o.sL || o.stile) + (+o.sR || o.stile), fR = (+o.rT || o.rail) + (+o.rB || o.rail);
  while (nS > 0 && fS + nS * msw + (nS + 1) * mp > fw) nS--;
  while (nR > 0 && fR + nR * mrw + (nR + 1) * mp > fh) nR--;
  if (nS !== base.nS) { o.midStiles = nS; o.midStilesF = ''; o.midStileWs = []; o.splitW = []; o.fieldPanels = []; }
  if (nR !== base.nR) { o.midRails = nR; o.midRailsF = ''; o.midRailWs = []; o.splitH = []; o.fieldPanels = []; }
  if (sz) {
    const arr = (a, n) => Array.isArray(a) && a.some(v => splitNum(v) && +v > 0) ? Array.from({ length: n }, (_, i) => splitNum(a[i]) && +a[i] > 0 ? String(+a[i]) : '') : null;
    const ms = arr(man.ms, nS), mr = arr(man.mr, nR), W = arr(man.W, nS + 1), H = arr(man.H, nR + 1);
    if (ms) { o.midStileWs = ms; o.midStilesF = ''; o.midStiles = nS; } if (mr) { o.midRailWs = mr; o.midRailsF = ''; o.midRails = nR; }
    if (W) o.splitW = W; if (H) o.splitH = H;
    o._own = true;
  }
  o._extraMids = Math.max(0, nS - base.nS) + Math.max(0, nR - base.nR);
  return o;
}
// 0.63.35: a routed panel with mid stiles or rails gets one recess per panel field, not one across the whole panel.
// The part runs L along its length (the panel's height) and W across (its width); y0 = where the face starts across
// (past a scribe strip). null = no mids, keep the one recess.
function panelFieldPockets(ds, L, W, y0, depth, face) {
  if (!ds || ds.type === 'slab') return null;
  // 0.64.70: a panel with its own outside stile or rail width (like the 6" bottom rail on base end panels) needs its recess
  // placed from the layout too, not centred on the style's frame width.
  const own = ds._own || ['sL', 'sR', 'rT', 'rB'].some(k => +ds[k] > 0);
  const m = doorMids(ds, W, L); if (!m.nS && !m.nR && !own) return null;
  const lay = doorLayout(ds, W, L, true); if (lay.fields.length < 2 && !own) return null;
  return lay.fields.map(fl => ({ type: 'pocket', x: r3(fl.z0), y: r3(y0 + fl.x0), w: r3(fl.z1 - fl.z0), h: r3(fl.x1 - fl.x0), depth: depth || 0.25, face, why: 'panel recess' }));
}
// Opening sizes across one direction of a split door. Each entry is a size or a formula of W and H (the door's width
// and height) or a job variable; blank or * shares what is left. With every entry set, the last one takes the rest.
function splitSizes(list, n, space, fw, fh) {
  const vars = doorVars(fw, fh);
  const vals = Array.from({ length: n }, (_, i) => {
    const t = String((list || [])[i] ?? '').trim(); if (!t || t === '*') return null;
    try { const v = evalExpr(t, vars); return v > 0 ? v : null; } catch (_) { return null; }
  });
  if (!vals.includes(null)) vals[n - 1] = null;
  const fixed = vals.reduce((a, v) => a + (v || 0), 0), stars = vals.filter(v => v === null).length;
  if (fixed > space) return vals.map(v => v === null ? 0 : v * space / fixed);
  return vals.map(v => v === null ? (space - fixed) / stars : v);
}
// Panel design lines inside one field: V-grooves, beadboard or an X brace, as {x1, z1, x2, z2}.
function designLines(ds, fl) {
  const w = fl.x1 - fl.x0, h = fl.z1 - fl.z0, out = [];
  if (ds.design === 'xbrace') return [{ x1: fl.x0, z1: fl.z0, x2: fl.x1, z2: fl.z1 }, { x1: fl.x0, z1: fl.z1, x2: fl.x1, z2: fl.z0 }];
  if (ds.design === 'provincial' || ds.design === 'beadline') return beadLines(ds, fl);
  if (ds.design === 'vgroove' || ds.design === 'beadboard') {
    const n = Math.max(1, Math.round(w / Math.max(ds.grooveSpacing, 0.5))) - 1;
    for (let i = 1; i <= n; i++) { const x = fl.x0 + w * i / (n + 1); out.push({ x1: x, z1: fl.z0, x2: x, z2: fl.z1 }); }
  }
  if (ds.design === 'hgroove') {
    const n = Math.max(1, Math.round(h / Math.max(ds.grooveSpacing, 0.5))) - 1;
    for (let i = 1; i <= n; i++) { const z = fl.z0 + h * i / (n + 1); out.push({ x1: fl.x0, z1: z, x2: fl.x1, z2: z }); }
  }
  return out;
}
// 0.64.45: a bead line routed around the face, ds.beadInset in from the edges (Johnson kitchen, Ayden 2026-11-30).
// Provincial: each top corner turns in on a curve of ds.beadTopR around the corner (each bottom one on ds.beadBotR), meeting
// the straight lines in a sharp point, the old French provincial look. Bead line: a plain rectangle (drawer fronts).
// Returned as short straight pieces so the elevation, 3D, Realistic and the CNC groove all follow the curve.
function beadLines(ds, fl) {
  const w = fl.x1 - fl.x0, h = fl.z1 - fl.z0, i = Math.max(0.25, Math.min(+ds.beadInset || 1.5, w / 4, h / 4));
  const a = fl.x0 + i, b = fl.x1 - i, u = fl.z0 + i, t = fl.z1 - i, bw = b - a, bh = t - u;
  if (bw < 0.5 || bh < 0.5) return [];
  const prov = ds.design === 'provincial', lim = r => prov ? Math.max(0, Math.min(+r || 0, bw / 3, bh / 3)) : 0;
  const rt = lim(ds.beadTopR), rb = lim(ds.beadBotR), pts = [];
  // A quarter circle around corner (cx, cz) from angle d0 to d1 (degrees), bowing in toward the middle of the door.
  const arc = (cx, cz, r, d0, d1) => { if (r < 0.05) { pts.push([cx, cz]); return; } const n = Math.max(4, Math.ceil(r * 3)); for (let k = 0; k <= n; k++) { const q = (d0 + (d1 - d0) * k / n) * Math.PI / 180; pts.push([cx + r * Math.cos(q), cz + r * Math.sin(q)]); } };
  arc(a, t, rt, -90, 0); arc(b, t, rt, 180, 270); arc(b, u, rb, 90, 180); arc(a, u, rb, 0, 90);
  pts.push(pts[0]);
  const out = [];
  for (let k = 1; k < pts.length; k++) { const [x1, z1] = pts[k - 1], [x2, z2] = pts[k]; if (Math.hypot(x2 - x1, z2 - z1) > 1e-6) out.push({ x1, z1, x2, z2 }); }
  return out;
}
const PANEL_FIELD = t => t === 'flat' || t === 'raised';
// A two-piece door drops a separate panel into every flat or raised opening.
const twoPt = (ds, pt) => ds.type === 'twopiece' && PANEL_FIELD(pt) ? 'insert' : pt;
// Pull position on a front, in front-local inches: x from the left edge, z up from the bottom edge.
// Each hinge's height up a door of height fh (from the door's own bottom), the same spots the cups are drilled at.
// Measured from the door's own bottom and top, so the hinges (and the plates that follow them) fit any door height.
function hingeHeights(p, fh, hg) {
  const n = fh <= hg.max2 ? 2 : fh <= hg.max3 ? 3 : 4, a = p.hingeInsetB ?? p.hingeInset, b = fh - p.hingeInset, out = [];
  for (let i = 0; i < n; i++) out.push(a + (b - a) * i / (n - 1));
  return out;
}
// Buildable audit 2026-12-27: the hinges of one front, measured from its bottom (a lift-up door's from its left
// edge). A front extended past its opening (Extend, frontExtend) keeps its hinges where they were on the opening it covers,
// so the plates stay on the box side: an extend below the box put the bottom plate below the floor. Used by the cut list,
// the 3D hinges and the assembly check alike.
function frontHinges(p, f, hg, lift) {
  const e = f.ext, a = lift ? 'x0' : 'z0', b = lift ? 'x1' : 'z1';
  const lo = e ? Math.max(f[a], e[a]) : f[a], hi = e ? Math.min(f[b], e[b]) : f[b];
  if (!e || !(hi - lo > 2)) return hingeHeights(p, f[b] - f[a], hg);
  return hingeHeights(p, hi - lo, hg).map(h => r3(h + lo - f[a]));
}
// 0.64.35 (Ayden 2026-11-27, Johnson kitchen: "random handle in the corner cab, not connected to any door", on the
// filler at the corner): a door that runs into a corner behind the filler or cabinet on the other wall has its pull
// spot buried behind that piece, so in 3D its pull poked out of the filler's face. A pull whose spot is inside another
// cabinet, filler or panel at its height isn't drawn in 3D (the room, Walk and the walk file). The cut list, drilling
// and hardware count still have it, as drawn.
function pullCovered(c, f, pp) {
  if (f.face || !S || !S.cabinets || !S.cabinets.includes(c)) return false;
  const fr = typeof frontFrame === 'function' && frontFrame(c); if (!fr) return false;
  const L = Math.max((pp.hw.lengthMM || 0) * MM, 1), hx = pp.hw.ccMM && pp.vertical ? 0.2 : L / 2, hz = pp.vertical ? L / 2 : 0.2;
  const x = f.x0 + pp.x, z = (c.elev || 0) + f.z0 + pp.z, P = fr.P;
  // The pull as it stands off the shut front (1/4" to 3/4" out), a little smaller than its own size.
  const poly = [P(x - hx, 0.25), P(x + hx, 0.25), P(x + hx, 0.75), P(x - hx, 0.75)], b = planBox(poly);
  // A cabinet placed over this one is an overlap (flagged before print), not a corner piece: its pulls stay.
  let mine; const body = () => mine === undefined ? (mine = cabPlanPoly(c)) : mine;
  return S.cabinets.some(o => {
    if (o.id === c.id || !((o.elev || 0) < z + hz - 0.25 && (o.elev || 0) + o.h > z - hz + 0.25)) return false;
    const q = cabPlanPoly(o); if (!q) return false;
    const qb = planBox(q); if (qb.x1 < b.x0 || qb.x0 > b.x1 || qb.y1 < b.y0 || qb.y0 > b.y1) return false;
    if (!polysHit(poly, q)) return false;
    const m = body(); return !(m && polysHit(shrinkPoly(m, 0.1), shrinkPoly(q, 0.1)));
  });
}
// A plan polygon pulled in toward its middle by d, so pieces that only touch along an edge don't count as overlapping.
function shrinkPoly(P, d) {
  const cx = P.reduce((a, p) => a + p.x, 0) / P.length, cy = P.reduce((a, p) => a + p.y, 0) / P.length;
  return P.map(p => { const dx = p.x - cx, dy = p.y - cy, l = Math.hypot(dx, dy) || 1; return { x: p.x - dx / l * Math.min(d, l / 2), y: p.y - dy / l * Math.min(d, l / 2) }; });
}
// 0.64.196 (Ayden 2026-12-03: "let me adjust handle position in the settings, so i can have handles at the top of drawers
// instead of in the center always"): Settings › Construction › Doors and drawer fronts › Drawer pulls (job, room or one
// cabinet). How far down from a drawer front's top edge its pull sits (to the pull's centre), 0 = centred.
// Blank follows the door template's Drawer from top (0 = centred). "Near the top" with no inches typed puts the pull on the
// middle of a framed front's top rail (like door pulls on the stile), 2" down on a slab, and inside a bead line.
// Never lower than the middle of the front, so a short top drawer keeps its pull centred. f may be null (an appliance
// panel lining up with the drawers beside it): then the template's top drawer style stands in for the front.
function drawerPullDown(c, f, dt) {
  dt = dt || doorTpl(cabSet(c, 'doorT'));
  let p = {}; try { p = effParams(c) || {}; } catch (_) {}
  if (p.drawerPullAt === 'center') return 0;
  if (p.drawerPullAt !== 'top') return +dt.drawerPullFromTop > 0 ? +dt.drawerPullFromTop : 0;
  if (+p.drawerPullTop > 0) return +p.drawerPullTop;
  try {
    let ds, framed;
    if (f) ({ ds, framed } = frontStyle(c, f));
    else { ds = doorStyle(frontTryId(c, null, 'top') || doorSwapId(dt.drawerTop || dt.drawer)); framed = !!ds && ds.type !== 'slab'; }
    if (ds && (ds.design === 'provincial' || ds.design === 'beadline')) return Math.max(2, (+ds.beadInset || 1.5) + 1);
    if (ds && framed) { const r = +ds.rT > 0 ? +ds.rT : +ds.rail; if (r > 0) return r / 2; }
  } catch (_) {}
  return 2;
}
// How far a drawer row's front is lowered under its opening (0 = not at all). A Front drop typed on the row wins (0 keeps
// it up). 0.64.435 (Ayden 2026-12-15, "the second image i sent i think is the right one, so copy that ... for the
// drawers": the Covered Bridge pantry drawers, fronts down 2" with the box showing over them and through the U): a drawer
// whose pull is a U finger notch drops its front 2" on its own, so every notch drawer looks like that.
const NOTCH_DROP = 2;
function rowDrop(c, r) {
  if (!r || r.type !== 'drawer') return 0;
  if (r.drop !== undefined && r.drop !== null && r.drop !== '') return Math.max(0, +r.drop || 0);
  const own = r.hwPull && (h => h && h.kind === 'pull' ? h : null)(hw(r.hwPull));
  const p = own || hwPick(cabSet(c, 'pull') || doorTpl(cabSet(c, 'doorT')).drawerPull, 'pull');
  return p && p.notch ? NOTCH_DROP : 0;
}
// 0.64.435 (Ayden 2026-12-15, "the second image i sent i think is the right one, so copy that ... for the drawers"): a
// drawer box keeps the full height of its opening behind a dropped front (boxZ1), so it shows over the front (a U finger
// notch caps it, boxHeight). Replaces the 1/4" caps of 0.64.223 (under a dropped front) and 0.64.245 (under
// the U). The 3D box (drawerBoxAt) and the cut list both reach to boxTop.
const boxTop = f => isFinite(f.boxZ1) ? f.boxZ1 : f.z1;
// 0.64.455 (Ayden 2026-12-16: "the drawers are too tight to the top have them be .5 below the U of the drawer front"):
// behind a front with a U finger notch, the box top stays 1/2" under the bottom of the U. Both the 3D box (drawerBoxAt)
// and the cut list take their height through boxHeight.
const NOTCH_BOX_GAP = 0.5;
function boxHeight(c, f, sl, z0, z1) {
  let bh = Math.floor(((z1 - z0) - (sl.bottomClearMM + sl.topClearMM) * MM) * 4) / 4;
  try {
    const pp = pullPlacement(c, f);
    if (pp && pp.notch) bh = Math.min(bh, Math.floor((f.z1 - notchDepth(pp.hw) - NOTCH_BOX_GAP - (z0 + sl.bottomClearMM * MM)) * 4) / 4);
  } catch (_) {}
  return bh;
}
function pullPlacement(c, f) {
  // A false front gets a pull only when its row asks for one (glued-on drawer fronts that should look like drawers).
  if (f.type !== 'door' && f.type !== 'drawer' && !(f.type === 'false' && f.pull)) return null;
  // 0.64.341: a false front leading on a bin's frame (linkFronts) keeps its own pull pick.
  if (f.type === 'drawer' && f.was === 'false' && !f.pull) return null;
  // A 90° corner's bi-fold takes one pull (Ayden 2026-11-25: "corner only needs one set of handles"), on the folding
  // door at its free end: pulling it folds that door onto the other one, then the pair swings open (0.63.68).
  if (f.type === 'door' && typeof cornerFoldOf === 'function' && cornerFoldOf(c, f)) return null;
  const dt = doorTpl(cabSet(c, 'doorT'));
  const asDoor = (f.was || f.type) === 'door';
  // 0.64.319 (Ayden 2026-12-09, Covered Bridge scullery: knobs on the glass uppers and two knobs on the drawer, bar pulls only
  // on the garage and oven drawer): a row or Face tab opening can carry its own pull or knob (hwPull, a hardware id) and how
  // many on each front (pullN); they ride on the front (fPull). The cabinet's pull, then the door template's, otherwise.
  const own = f.hwPull && (h => h && h.kind === 'pull' ? h : null)(hw(f.hwPull));
  const p = own || hwPick(cabSet(c, 'pull') || (asDoor ? dt.pull : dt.drawerPull), 'pull'); if (!p) return null;
  const pp = pullPlacement1(c, f, dt, asDoor, p);
  // Two on a front (a wide drawer with two knobs, a lift-up door with two pulls): each a quarter in from the ends, at the
  // same height. Side-hinged doors keep one (a pull at the latch edge). pp.also = the other spots (pullSpots).
  const n = Math.max(1, Math.min(3, +f.pullN | 0 || 1)), fw = f.x1 - f.x0;
  if (pp && n > 1 && !pp.notch && (!asDoor || f.hinge === 'T')) {
    const xs = Array.from({ length: n }, (_, i) => fw * (2 * i + 1) / (2 * n));
    return { ...pp, x: xs[0], vertical: false, also: xs.slice(1).map(x => ({ x, z: pp.z })) };
  }
  return pp;
}
// Every spot a front's pulls go (one, or two/three across a front with row.pullN), each a placement like pullPlacement's.
// 0.64.595: push to open (hw.push) has no spot: nothing drawn or drilled.
function pullSpots(pp) { return !pp || pp.push ? [] : [pp, ...(pp.also || []).map(a => ({ ...pp, x: a.x, z: a.z, also: null }))]; }
function pullPlacement1(c, f, dt, asDoor, p) {
  const fh = f.z1 - f.z0, fw = f.x1 - f.x0, len = p.lengthMM * MM;
  // 0.64.207 (Ayden 2026-12-04, Covered Bridge pantry: "they wanted different drawers and doors, the ones with the U shape
  // fronts"): a U finger notch is cut down from the top edge of the front, centred, instead of a pull or knob.
  if (p.notch) return { hw: p, x: fw / 2, z: fh - notchDepth(p) / 2, vertical: false, notch: true };
  if (p.push) return { hw: p, x: fw / 2, z: fh / 2, vertical: false, push: true };
  // 0.64.503: a door-look front leading on a waste bin's frame (linkFronts, was 'door') pulls straight out like a drawer, so
  // its pull goes across, centred, on the middle of its top rail (a slab front: the template's From end down from the top).
  if (asDoor && f.insIdx !== undefined) {
    let zt = dt.pullFromEnd;
    try { const fs = frontStyle(c, f); if (fs.framed) { const rt = +fs.ds.rT > 0 ? +fs.ds.rT : +fs.ds.rail; if (rt > 0) zt = rt / 2; } } catch (_) {}
    return { hw: p, x: fw / 2, z: fh - Math.min(Math.max(zt, 0.5), fh / 2), vertical: false };
  }
  if (!asDoor) {
    const down = drawerPullDown(c, f, dt);
    const z = down > 0 ? fh - Math.min(down, fh / 2) : fh / 2;
    return { hw: p, x: fw / 2, z, vertical: false };
  }
  // 0.64.31 (Ayden 2026-11-27: "handles dont line up correctly, they need to be closer to the center of the stile same height"):
  // on a framed door the pull sits on the middle of its latch-side stile, so a pair's pulls line up on the meeting stiles.
  // A slab door (or one too small for its frame) keeps the template's From edge.
  // 0.64.317 (Ayden 2026-12-09, Covered Bridge scullery appliance garage: "looks like its supposed to swing up and the
  // handel is in the center middle"): a lift-up door (hinged at the top, f.hinge 'T') takes its pull across, centred, on
  // the bottom rail (a slab door: the template's From end up from the bottom edge).
  // 0.64.674 (Ayden 2026-12-23, Tracy Argyle: client's cast iron bin pulls on doors and drawers): a bin (cup) pull only
  // works lying across, its hood opening down, so on a side-hinged door it goes across the middle of the rail nearest the
  // hand: the top rail on a base door or a door low on a tall, the bottom rail on a wall door or a door high on a tall.
  // Stood on end, as every door pull was, it would hang sideways. (Slab door: the template's From end in from that edge.)
  // 0.64.701 (Ayden 2026-12-23, Argyle laundry: "turned these sideways and used them on the stiles where the door would open
  // and use them like cups"): a front set to On the stile (pullOn 'stile') stands it on end where a door pull goes, centred on
  // the latch-side stile, its hood opening toward the door's latch edge so the fingers hook in from there (turn: +1 opens to
  // +x, hinge on the left). Holes run up and down like any upright pull.
  // 0.64.706 (Ayden 2026-12-25, Argyle laundry: "flip these handles", "like rotate them 180"): On end, turned (pullOn
  // 'stileIn') is the same cup on the latch stile turned half round, its hood opening toward the middle of the door.
  const cupStile = (f.pullOn === 'stile' || f.pullOn === 'stileIn') && (f.hinge === 'L' || f.hinge === 'R');
  if (!cupStile && typeof pullShapeOf === 'function' && ['cup', 'bin'].includes(pullShapeOf(p))) {
    const low = c.cat === 'Wall' || (c.cat === 'Tall' && (+c.elev || 0) + f.z0 >= 48);
    let zr = dt.pullFromEnd;
    try { const fs = frontStyle(c, f); if (fs.framed) { const rr = low ? (+fs.ds.rB > 0 ? +fs.ds.rB : +fs.ds.rail) : (+fs.ds.rT > 0 ? +fs.ds.rT : +fs.ds.rail); if (rr > 0) zr = rr / 2; } } catch (_) {}
    zr = Math.min(Math.max(zr, 0.5), fh / 2);
    return { hw: p, x: fw / 2, z: low ? zr : fh - zr, vertical: false };
  }
  if (f.hinge === 'T') {
    let zb = dt.pullFromEnd;
    try { const fs = frontStyle(c, f); if (fs.framed) { const rb = +fs.ds.rB > 0 ? +fs.ds.rB : +fs.ds.rail; if (rb > 0) zb = rb / 2; } } catch (_) {}
    return { hw: p, x: fw / 2, z: Math.min(Math.max(zb, 0.5), fh / 2), vertical: false };
  }
  let edge = dt.pullFromEdge, endLo = dt.pullFromEnd, endHi = dt.pullFromEnd, ds = null;
  try {
    const fs = frontStyle(c, f); ds = fs.ds;
    if (fs.framed) { const sw = f.hinge === 'L' ? (+ds.sR > 0 ? +ds.sR : ds.stile) : (+ds.sL > 0 ? +ds.sL : ds.stile); if (sw > 0) edge = sw / 2; }
    // 0.64.47 (Ayden 2026-11-30: "content aware handles or a place for me to put handles so they dont overlap door specialtys
    // like the arches"): on a bead line door the pull goes inside the bead, clear of the line and of its corner curves.
    else if (ds.design === 'provincial' || ds.design === 'beadline') {
      const i = Math.min(+ds.beadInset || 1.5, fw / 4, fh / 4), pw = Math.max(p.ccMM ? 0.5 : p.lengthMM * MM, 0.5), clear = 0.75;
      const curve = r => ds.design === 'provincial' ? Math.max(0, Math.min(+r || 0, (fw - 2 * i) / 3, (fh - 2 * i) / 3)) : 0;
      edge = i + clear + pw / 2; endHi = i + curve(ds.beadTopR) + clear; endLo = i + curve(ds.beadBotR) + clear;
      // 0.64.54 (Ayden 2026-11-30: "they should be at the top left and right of doors here, that way they avoid the groove and
      // are closest to the center gap"): a knob on a French Provincial door sits in the corner pocket outside the bead, where
      // the line curves in, on the latch side: top corner on a base door, bottom on a wall door. The spot is the point on the
      // corner's diagonal as far from the door edges as from the curve (t = (R + i*sqrt2) / (1 + sqrt2) in from both edges).
      // A bar pull, or a pocket too small for the knob, stays inside the bead.
      const knob = !p.ccMM || len <= 1.5, wall = c.cat === 'Wall', R = curve(wall ? ds.beadBotR : ds.beadTopR);
      const t = (R + i * Math.SQRT2) / (1 + Math.SQRT2), kr = Math.max(len, 0.5) / 2;
      if (ds.design === 'provincial' && knob && c.cat !== 'Tall' && !(+ds.pullEdge > 0) && !(+ds.pullEnd > 0) && t - kr >= 0.35)
        return { hw: p, x: f.hinge === 'L' ? fw - t : t, z: wall ? t : fh - t, vertical: true };
    }
    // The door style's own pull spot wins (Door designer › Pulls): from the latch edge, from the top (base) or bottom (wall).
    if (+ds.pullEdge > 0) edge = +ds.pullEdge;
    if (+ds.pullEnd > 0) endLo = endHi = +ds.pullEnd;
  } catch (_) {}
  const x = f.hinge === 'L' ? fw - edge : edge;
  const lo = endLo + len / 2, hi = fh - endHi - len / 2;
  let z;
  if (c.cat === 'Wall') z = lo;
  else if (c.cat === 'Tall') z = 40 - c.elev - f.z0;
  else z = hi;
  z = Math.max(Math.min(lo, hi), Math.min(Math.max(lo, hi), z));
  return cupStile && typeof pullShapeOf === 'function' && ['cup', 'bin'].includes(pullShapeOf(p)) ? { hw: p, x, z, vertical: true, turn: (f.hinge === 'L' ? 1 : -1) * (f.pullOn === 'stileIn' ? -1 : 1) } : { hw: p, x, z, vertical: true };
}
// Pull holes go right through the front, so their depth is the front material's thickness (T).
// A U notch: lengthMM wide, notchMM deep (default 3/5 of its width), cut from the front's top edge. No holes.
const notchDepth = h => Math.max(0.5, (+h.notchMM || (+h.lengthMM || 76) * 0.6) * MM);
// 0.64.222 (Ayden 2026-12-04, Covered Bridge pantry: "slabs with the square U design"): notchShape 'square' cuts a
// square-bottomed U (small 1/8" corner radius, like a router bit leaves) any depth, not the round bottom.
function notchPts(h, n = 12) {
  if (h.notchShape === 'square') {
    const hw = Math.max(0.5, (+h.lengthMM || 76) * MM) / 2, d = notchDepth(h), q = Math.min(0.125, hw / 2, d / 2), out = [[-hw, 0], [-hw, -(d - q)]];
    for (let i = 1; i < 4; i++) { const a = Math.PI + Math.PI / 2 * i / 4; out.push([-hw + q + q * Math.cos(a), -(d - q) + q * Math.sin(a)]); }
    out.push([-hw + q, -d], [hw - q, -d]);
    for (let i = 1; i < 4; i++) { const a = Math.PI * 1.5 + Math.PI / 2 * i / 4; out.push([hw - q + q * Math.cos(a), -(d - q) + q * Math.sin(a)]); }
    return out.concat([[hw, -(d - q)], [hw, 0]]);
  }
  const w = Math.max(0.5, (+h.lengthMM || 76) * MM), r = w / 2, d = Math.max(r, notchDepth(h)), pts = [[-r, 0], [-r, -(d - r)]];
  for (let i = 1; i < n; i++) { const a = Math.PI + Math.PI * i / n; pts.push([r * Math.cos(a), -(d - r) + r * Math.sin(a)]); }
  return pts.concat([[r, -(d - r)], [r, 0]]);
}
function pullHoles(pp, T) {
  // 0.64.490: a pull with no hole size (a cupboard latch screwed on the face) is not drilled.
  if (pp.hw.notch || !(+pp.hw.holeDiaMM > 0)) return [];
  const cc = pp.hw.ccMM * MM, out = [];
  if (!cc) out.push({ x: pp.z, y: pp.x });
  else if (pp.vertical) out.push({ x: pp.z - cc / 2, y: pp.x }, { x: pp.z + cc / 2, y: pp.x });
  else out.push({ x: pp.z, y: pp.x - cc / 2 }, { x: pp.z, y: pp.x + cc / 2 });
  return out.map(h => ({ type: 'bore', x: h.x, y: h.y, dia: pp.hw.holeDiaMM * MM, depth: T, face: 'front', through: true, why: 'pull' }));
}

/* ---------- Slide geometry ---------- */
function nominalFor(sl, inD) {
  const ls = [...sl.lengths].sort((a, b) => b - a);
  // A runner with its own minimum inside depths (from the maker's sheet) uses those.
  const need = l => sl.minDepthMM && sl.minDepthMM[l] ? sl.minDepthMM[l] * MM : l + sl.rearClearMM * MM;
  return ls.find(l => need(l) <= inD + 1e-6) || null;
}
// "Blum TANDEM 563H 21" 563H5330B (pair)": the part number goes on the hardware list when the runner has one.
const slideBomName = (sl, nominal) => `${sl.name} ${nominal}"${sl.partNos && sl.partNos[nominal] ? ' ' + sl.partNos[nominal] : ''} (pair)`;
function slideHoleY(sl, nominal, h) {
  const Lmm = nominal * 25.4, first = 37, pitch = 32;
  const last = first + pitch * Math.floor((Lmm - first - 25) / pitch);
  let ymm;
  if (h.ref === 'set') { const set = (sl.holeSets || {})[nominal], k = Math.max(1, h.i | 0) - 1; if (!set || set[k] === undefined) return null; ymm = set[k] + (+h.y || 0); }
  else if (h.ref === 'front') ymm = h.y;
  else if (h.ref === 'slideEnd') ymm = Lmm - h.y;
  else if (h.ref === 'mid32') ymm = first + pitch * Math.round(((first + last) / 2 - first) / pitch) + h.y;
  else ymm = last + h.y;
  return ymm * MM;
}

/* ---------- Interior ---------- */
// How a bin or pull-out rides: on the front leading its link (linkFronts, rideF = that front's index).
const insRide = low => low.rideF !== undefined ? { rideF: low.rideF } : {};
// Where shelves and inserts sit inside the box, in cabinet coordinates (x from the left outside, z up from the cabinet bottom).
function interiorLayout(c, p, fronts) {
  p = p || effParams(c); fronts = fronts || computeFronts(c, p);
  const cm = mat(cabMatTOf(c).carcass) || S.materials[0], t = cm.thick;
  // 0.64.656 (Covered Bridge #103, a 6" pull-out with no box of its own, between the cabinets beside it): a side turned off
  // in the part editor leaves its room to the opening, so the inside runs to the cabinet's edge there (a utensil pull-out
  // made for a 6" opening fits the 6" space, and draws that wide).
  const sOff = n => !!(c.partEdits && c.partEdits[n] && c.partEdits[n].off), tL = sOff('Left side') ? 0 : t, tR = sOff('Right side') ? 0 : t;
  const tk = hasToe(c) ? p.toeKickHeight : 0, zIn0 = tk + t, zIn1 = c.h - t, inW = c.w - tL - tR;
  // A microwave opening holds the microwave, not shelves or inserts; the doors over one start on its fixed shelf.
  const mwRow = i => typeof mwSpot === 'function' && !!mwSpot(c, i);
  const doorZones = fronts.filter(f => (f.type === 'door' || f.type === 'open') && f.idx === 0 && f.cell === undefined && !mwRow(f.row))
    .map(f => Object.assign([Math.max(f.z0, zIn0, mwRow(f.row + 1) ? f.z0 - p.frontGap / 2 + t : -1e9), Math.min(f.z1, zIn1)], { row: f.row }));
  // 0.63.69 (Ayden 2026-11-25): a fixed shelf or stretcher at a split closes each opening off, so an opening runs from
  // its face, not the door's edge (adjustable shelves then space evenly in it).
  const stops = (() => { const rl = caseRails(c, p, fronts, t); return [...rl.stretchers, ...rl.shelves]; })();
  doorZones.forEach(z => stops.forEach(q => {
    if (q.z < z[0] - t || q.z > z[1] + t) return;
    if (q.z < (z[0] + z[1]) / 2) z[0] = Math.max(z[0], r3(q.z + t / 2)); else z[1] = Math.min(z[1], r3(q.z - t / 2));
  }));
  const zones = doorZones.length ? doorZones : (fronts.length ? [] : [[zIn0, zIn1]]);
  const low = zones.length ? zones[zones.length - 1] : null, ins = falseOn(c) ? [] : c.inserts || [];
  const hasDoors = fronts.some(f => f.type === 'door');
  // Pocket doors: each pocket (slot + pocket panel) takes its width out of the inside (pocket.js).
  const pk = typeof pocketInfo === 'function' ? pocketInfo(c, p, fronts, t, zIn0, zIn1) : null;
  const out = { p, t, zIn0, zIn1, inW: pk ? inW - pk.wL - pk.wR : inW, x0: tL + (pk ? pk.wL : 0), pocket: pk, zones, low, spacer: Math.max(hasDoors && !faceFrame(c) ? t : 0, ffOverhang(c, t)), fences: 0, divX: null, linkZones: [], rollouts: [], trays: [], bins: [], lazy: [], pulls: [], bom: [] };
  // An insert goes in the door opening it names (it.row), or else the bottom one.
  const used = new Set();
  // 0.64.657 (Ayden 2026-12-22, Argyle butlers pantry trash #311: "The trash pulls the drawer fronts out the lower two and
  // then the pull out trays are just pulled seperatly", "the interior editor should be like mozaiks where i can just split
  // and seperate and change whats their the size of it"): the space behind fronts that open with a waste bin or pull-out
  // (linked fronts) is an inside opening of its own, keyed by the leading front's row, so it can be split like a door
  // opening (row.inner, intsplit.js); a split can be a roll-out tray or just a line, and an insert can go in one of the
  // split openings (it.at = its key), getting that opening's width and height.
  out.linkZones = [];
  ins.forEach((it, k) => {
    if (!it || !LINK_INS.includes(it.type)) return;
    const lk = fronts.find(f => f.insIdx === k); if (!lk || out.linkZones.some(z => z.row === lk.row)) return;
    out.linkZones.push(Object.assign([r3(Math.max(zIn0, lk.insZ0)), r3(Math.min(zIn1, lk.insZ1))], { row: lk.row, link: it.link }));
  });
  const inr0 = typeof innerTree === 'function' ? innerTree(c, p, out, t) : null;
  const leafOf = it => inr0 && it && it.at !== undefined && it.at !== '' ? inr0.zones.find(z => z.key === String(it.at)) || null : null;
  const insX = it => { const lf = leafOf(it); return lf ? { x0: lf.x0, x1: lf.x1, side: 'in' } : { x0: out.x0, x1: out.x0 + out.inW }; };
  ins.forEach((it, ii) => {
    // 0.64.341: a bin linked to fronts (linkFronts) fills the space behind them all, from the lowest to the highest, and
    // slides out with them.
    const lk = fronts.find(f => f.insIdx === ii);
    const lf = leafOf(it);
    const low = (lf && Object.assign([lf[0], lf[1]], lk ? { rideF: fronts.indexOf(lk) } : {})) || (lk && Object.assign([Math.max(zIn0, lk.insZ0), Math.min(zIn1, lk.insZ1)], { rideF: fronts.indexOf(lk) }))
      || (it.row !== undefined && it.row !== '' && zones.find(z => z.row === +it.row)) || out.low;
    // A product made in the insert designer builds its own parts (dpBuild); it is still drawn like its kind.
    const designed = typeof intItemOf === 'function' && ((intItemOf(it) || {}).parts || []).length > 0;
    // These fill their opening top to bottom, so it gets no adjustable shelves (tray dividers would have to go through them).
    if (SHELF_BLOCKERS.includes(it.type) && low) used.add(low);
    const sx = insX(it);
    if (it.type === 'divider') out.divX = it.x > 0 ? Math.min(c.w - t * 1.5, t + it.x) : c.w / 2;
    // 0.64.590: one at its own height (it.z) goes in even with no door opening (behind fronts that slide out with a bin).
    else if (['rollout', 'rotray', 'roshelf'].includes(it.type) && (low || +it.z > 0)) {
      // Roll-out trays and shelves are roll-outs with low sides (a lip on a shelf).
      const label = { rollout: 'Roll-out', rotray: 'Roll-out tray', roshelf: 'Roll-out shelf' }[it.type];
      const n = Math.max(1, it.n | 0), h = it.h > 0 ? it.h : { rollout: 4, rotray: 2.5, roshelf: 1.5 }[it.type], step = low ? (low[1] - low[0]) / n : 0;
      // 0.64.343: one placed at its own height (it.z up from the cabinet bottom, a Mozaik import) stays there.
      if (it.z > 0) out.rollouts.push({ z: Math.max(zIn0, Math.min(zIn1 - h, +it.z)), h: Math.min(h, zIn1 - zIn0), label, designed, ins: ii, ...sx });
      else for (let i = 0; i < n; i++) out.rollouts.push({ z: low[0] + 0.5 + i * step, h: Math.min(h, step - 1), label, designed, ins: ii, ...sx });
    } else if (it.type === 'traydiv' && low) {
      // 0.64.395: Mozaik places each tray divider as its own insert (n 1): those in one opening share it, spaced evenly
      // across it together, not stacked on one spot.
      const tr = { n: Math.max(1, it.n | 0), z0: low[0], z1: low[1], designed, ins: ii, thick: +it.thick > 0.6 ? 0.75 : +it.thick > 0.3 ? 0.5 : 0.25, dado: it.dado === 'on', ...sx };
      const same = !designed && out.trays.find(q => !q.designed && q.z0 === tr.z0 && q.z1 === tr.z1 && q.x0 === tr.x0 && q.x1 === tr.x1 && q.thick === tr.thick && q.dado === tr.dado);
      if (same) same.n += tr.n; else out.trays.push(tr);
    }
    else if (it.type === 'trash') { if (low) out.bins.push({ z0: low[0], z1: low[1], ins: ii, ...insRide(low), ...sx }); out.bom.push(it.name || insertType('trash').def.name); }
    else if (it.type === 'lazy') { if (low) out.lazy.push({ z0: low[0], z1: low[1], ins: ii }); out.bom.push(it.name || insertType('lazy').def.name); }
    else if (it.type === 'pullout') { if (low) out.pulls.push({ z0: low[0], z1: low[1], ins: ii, ...insRide(low), ...sx }); out.bom.push(it.name || insertType('pullout').def.name); }
    else if (it.type === 'other') { out.bom.push(it.name || 'Insert'); if (isShoeFence(it)) out.fences++; }
    else if (it.type === 'drawerins') out.bom.push(it.name || 'Drawer insert');   // drawn in its drawer (woodIns3d, woodins.js)
  });
  // 0.64.590 (Ayden 2026-12-18, Covered Bridge #115: "they want a hidden trash drawer, so no front but you can pull it out in
  // the top of that cabinet"): a roll-out placed at its own height (it.z) in the same opening as a waste bin or pull-out
  // takes its space: the bin or pull-out stops 1/2" under it, so the two never build into each other.
  out.rollouts.filter(ro => (c.inserts[ro.ins] || {}).z > 0).forEach(ro => [...out.bins, ...out.pulls].forEach(b => {
    if (ro.x1 <= b.x0 + 1e-6 || ro.x0 >= b.x1 - 1e-6) return;   // 0.64.657: beside it, the other side of the divider
    if (ro.z > b.z0 + 6 && ro.z < b.z1) b.z1 = r3(ro.z - 0.5);
  }));
  out.shelfZones = zones.filter(z => !used.has(z));
  // 0.63.74: an opening split inside (row.inner, intsplit.js) has its own fixed shelves, partitions and shelves.
  const inr = inr0;
  if (inr) {
    // A split that is a roll-out tray is a roll-out across its opening, pulled on its own; an opening holding a bin,
    // pull-out or roll-out gets no automatic shelves.
    inr.shelves.filter(q => q.tray).forEach(q => out.rollouts.push({ z: q.z, h: q.t, label: 'Roll-out tray', designed: false, ins: -1, x0: q.x0, x1: q.x1, side: 'in', split: q.key + '|' + q.j }));
    inr.zones.forEach(zn => { if (!zn.own && ins.some(it => it && String(it.at) === zn.key && SHELF_BLOCKERS.includes(it.type))) zn.k = 0; }); out.inner = inr; out.shelfZones = out.shelfZones.filter(z => !inr.rows.includes(z.row)); }
  // Shelves set opening by opening (row.shelves) replace the cabinet's single shelf count.
  const rows = c.rows || [];
  out.perRow = rows.some(r => r.shelves !== undefined && r.shelves !== '') ? out.shelfZones.map(z => ({ z, k: Math.max(0, (rows[z.row] || {}).shelves | 0) })) : null;
  // V1: with a minimum shelf spacing, each opening gets as many shelves as keep the gaps at least that tall.
  const gap = +p.shelfMinSep;
  if (!out.perRow && gap > 0) out.perRow = out.shelfZones.map(z => ({ z, k: Math.max(0, Math.floor((z[1] - z[0] - gap) / (gap + t) + 1e-6)) }));
  // 0.63.69 (Ayden: "split the opening so if like an adjustable shelf comes in above it splits the opening evenly"): when a
  // fixed shelf or stretcher stands between the openings, the cabinet's shelf count is shared out opening by opening (the
  // same share the quick editor shows, upper openings first) and each opening spaces its own shelves evenly.
  const sz = out.shelfZones, lo = sz.length ? Math.min(...sz.map(z => z[0])) : 0, hi = sz.length ? Math.max(...sz.map(z => z[1])) : 0;
  if (!out.perRow && sz.length > 1 && stops.some(q => q.z > lo && q.z < hi)) {
    const n = Math.max(0, p.shelfCount | 0); out.perRow = sz.map((z, k) => ({ z, k: Math.floor(n / sz.length) + (k < n % sz.length ? 1 : 0) }));
  }
  out.colZones = colZones(c, p, fronts, t, zIn0, zIn1);
  return out;
}
// 0.63.0: the openings behind side-by-side sections that are doors or open: each its own width (side or partition to
// partition) and height, with the adjustable shelves set on that section (leaf.shelves; none set = as many as keep the
// shelf gaps at least the Minimum shelf spacing, else one in a section taller than 20").
function colZones(c, p, fronts, t, zIn0, zIn1) {
  const out = []; if (falseOn(c) || !fronts.some(f => f.cell !== undefined)) return out;
  const rails = caseRails(c, p, fronts, t);
  fronts.filter(f => f.cell !== undefined && f.idx === 0 && (f.type === 'door' || f.type === 'open')).forEach(f => {
    const lf = colLeaf(c, f.cell); if (!lf) return;
    // A section paired with the one before it (no partition between) shares that one's opening and shelves.
    if (f.col > 0 && colPaired(c, f.row, f.col - 1)) return;
    const o = colOpening(c, f, t, fronts), [z0, z1] = drawerSpan(c, p, f, Math.max(f.z0, zIn0), Math.min(f.z1, zIn1), t, rails);
    const gap = +p.shelfMinSep, hh = z1 - z0;
    const k = lf.shelves !== undefined && lf.shelves !== '' ? Math.max(0, lf.shelves | 0) : gap > 0 ? Math.max(0, Math.floor((hh - gap) / (gap + t) + 1e-6)) : hh > 20 ? 1 : 0;
    out.push(Object.assign([z0, z1], { row: f.row, cell: f.cell, col: f.col, x0: o.o0, x1: o.o1, k }));
  });
  return out;
}
// Mozaik's section letters: A, B, C... over every opening, top row first, side-by-side sections left to right, each
// one's stack top to bottom. Keyed by the row index (plain rows) or the cell key.
function faceLetters(c) {
  const out = {}; let n = 0;
  const L = i => i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(65 + Math.floor(i / 26) - 1) + String.fromCharCode(65 + i % 26);
  (c.rows || []).forEach((r, ri) => {
    const cols = rowCols(c, r);
    if (!cols) { out[ri] = L(n++); return; }
    cols.forEach((col, j) => { const sub = Array.isArray(col.rows) && col.rows.length > 1 ? col.rows : null; if (!sub) out[`${ri}.${j}`] = L(n++); else sub.forEach((_, k) => { out[`${ri}.${j}.${k}`] = L(n++); }); });
  });
  return out;
}
// The section a cell key ("row.col" or "row.col.sub") names, or null.
function colLeaf(c, cell) {
  const [ri, j, k] = String(cell).split('.').map(Number), r = (c.rows || [])[ri], col = r && Array.isArray(r.cols) ? r.cols[j] : null;
  if (!col) return null;
  return Number.isFinite(k) ? (col.rows || [])[k] || null : col;
}

/* ---------- Shelf pin rows ---------- */
// 0.64.19 (Ayden 2026-11-26: "the upper top adjustable shelf is one pin above where it should be ... see the bottom one
// is centered in the holes"): shelves were drawn where an even spread put them, while the holes were drilled at the
// nearest pin row, and a set near the end of the zone was pushed back inside it. Now one rule places both: each shelf
// picks the pin row nearest its even-spread height (kept far enough in that its whole set fits), the set of holes is
// centred on that row, and the shelf is drawn resting on the pins in it (bottom face on top of the pin).
const shelfPin = () => hwPick(roomSet('shelfpin'), 'shelfpin');
// The pin rows an opening from a to b can take, on the pin pitch from the zone inset.
function pinGrid(p, pin, a, b) {
  const g = [], pitch = pin.pitchMM * MM; if (!(pitch > 0)) return g;
  for (let z = a + p.pinZoneInset; z <= b - p.pinZoneInset + 1e-6; z += pitch) g.push(z);
  return g;
}
// The row a shelf wanted at height want sits on (an index into g, -1 for none). With sets of holes, far enough from
// the ends that the whole set fits round it.
function pinCentre(p, g, want) {
  if (!g.length) return -1;
  let c0 = g.reduce((m, z, j) => Math.abs(z - want) < Math.abs(g[m] - want) ? j : m, 0);
  if (p.shelfDrill !== 'line') { const n = Math.max(1, p.shelfHoles | 0), h = Math.floor(n / 2); if (g.length >= n) c0 = Math.max(h, Math.min(g.length - n + h, c0)); }
  return c0;
}
// The holes drilled in an opening (a..b) for shelves wanted at the heights in wants: every row for line bore, else a
// set (Shelf holes, 5 to start) centred on each shelf's row.
function pinHoleZs(p, pin, a, b, wants) {
  const g = pinGrid(p, pin, a, b);
  if (p.shelfDrill === 'line' || !g.length) return g;
  const n = Math.max(1, p.shelfHoles | 0), out = new Set();
  wants.forEach(w => { const c0 = pinCentre(p, g, w), lo = Math.max(0, Math.min(g.length - n, c0 - Math.floor(n / 2))); g.slice(lo, lo + n).forEach(z => out.add(z)); });
  return [...out].sort((x, y) => x - y);
}
// Where a shelf wanted at want in the opening a..b is drawn: its bottom face on top of the pin in its row. No pins
// (or no row fits): where it was wanted.
function pinRest(p, a, b, want) {
  const pin = p && shelfPin(); if (!pin) return want;
  const g = pinGrid(p, pin, a, b), c0 = pinCentre(p, g, want);
  return c0 < 0 ? want : r3(g[c0] + pin.pinDiaMM * MM / 2);
}
// 0.63.0: the adjustable shelves of side-by-side sections: { x0, x1, z (bottom face) } each, spread evenly in the section.
const colWants = zn => Array.from({ length: zn.k }, (_, i) => zn[0] + (zn[1] - zn[0]) * (i + 1) / (zn.k + 1));
function colShelves(lay) {
  return (lay.colZones || []).flatMap(zn => colWants(zn).map(z => ({ x0: zn.x0, x1: zn.x1, z: pinRest(lay.p, zn[0], zn[1], z) })));
}
// Shelf heights (bottom face) spread over the openings shelves can use, each with its opening: [{ z, zone }].
function shelfWants(lay, n) {
  if (lay.perRow) return lay.perRow.flatMap(({ z: zn, k }) => Array.from({ length: k }, (_, i) => ({ z: zn[0] + (zn[1] - zn[0]) * (i + 1) / (k + 1), zone: zn })));
  if (!n || !lay.shelfZones.length) return [];
  const z0 = Math.min(...lay.shelfZones.map(z => z[0])), z1 = Math.max(...lay.shelfZones.map(z => z[1])), out = [];
  for (let i = 1; i <= n; i++) { const z = z0 + (z1 - z0) * i / (n + 1), zone = lay.shelfZones.find(([a, b]) => z > a + 1 && z < b - 1); if (zone) out.push({ z, zone }); }
  return out;
}
// Shelf heights (bottom face) as drawn: each resting on the pins drilled for it.
function shelfHeights(lay, n) {
  return shelfWants(lay, n).map(w => pinRest(lay.p, w.zone[0], w.zone[1], w.z));
}
// 0.64.703 (Ayden 2026-12-25, Argyle laundry #217: "needs shoe guards on the shelves"): a shoe fence (the library's
// Shoe fence, or a Mozaik "Shoe Fence 18") was only a line on the order and in the price, never drawn, so a pantry that
// had them looked like it had none. Each shoe fence now stands on one shelf: the shelves a shoe can stand on are the
// floor of each shelf opening (the cabinet bottom or the fixed shelf under it) and every shelf in it, from the bottom up,
// one fence each, as many as the cabinet has. Returned: [{ z: the shelf's top face, x0, x1 }], for the 3D and elevation.
const isShoeFence = it => !!it && it.type === 'other' && (it.item === 'il-shoefence' || /\bshoe\s*fence/i.test(it.name || ''));
function shoeFences(lay, n, sT) {
  if (!lay || !(lay.fences > 0)) return [];
  const xa = lay.x0, xb = lay.x0 + lay.inW, spots = [];
  (lay.shelfZones || []).forEach(zn => spots.push({ z: zn[0], x0: xa, x1: xb }));
  shelfHeights(lay, n).forEach(z => spots.push({ z: z + sT, x0: xa, x1: xb }));
  (lay.colZones || []).forEach(zn => spots.push({ z: zn[0], x0: zn.x0, x1: zn.x1 }));
  colShelves(lay).forEach(q => spots.push({ z: q.z + sT, x0: q.x0, x1: q.x1 }));
  return spots.sort((a, b) => a.z - b.z || a.x0 - b.x0).slice(0, lay.fences);
}
// A shoe fence's rail: this far over the shelf and back from the shelf's front edge (a bought chrome fence, 3/8" rod).
const SHOE_FENCE_UP = 2.5, SHOE_FENCE_IN = 1, SHOE_FENCE_ROD = 0.375;

/* ---------- Edgebanding ---------- */
// Which band goes on each edge of a part kind under a part template: { L1: bandId or '', ... }.
// 0.64.670 (Ayden 2026-12-22: "we cant edgeband 1/4"): a part thinner than 3/8" (1/4 backs, bottoms, tray dividers) gets
// no edge banding, whatever its kind's rule says. One test for every part the box makes (build.js and made products).
const EB_MIN_T = 0.375;
const bandsFor = (tpl, kind, m) => (+(m && m.thick) || 0) < EB_MIN_T - 1e-6 ? { L1: '', L2: '', W1: '', W2: '' } : partBands(tpl, kind);
// A part's ops seen from its other end (x -> L - x): bores, edge bores and straight grooves.
function mirrorOpsX(ops, L) {
  const r = v => Math.round(v * 1e6) / 1e6;
  return ops.map(o => { const q = { ...o };
    if (q.x !== undefined) q.x = r(L - q.x);
    if (q.x1 !== undefined) { q.x1 = r(L - o.x1); q.x2 = r(L - o.x2); }
    return q; });
}
// Whether a pair of drawer sides needs a left and a right: its face bores are not the same mirrored end for end.
// (Edge bores in an end, as on Blum's rear hooks, stay one part cut twice: each side is bored at its own rear end, and the
// CNC file already sends such a pair as a left and a right, cncHanded.)
function drawerSideHanded(ops, L) {
  const key = o => [o.face, Math.round(o.x * 1000) / 1000, Math.round(o.y * 1000) / 1000, o.dia].join('|');
  const b = ops.filter(o => o.type === 'bore' && o.x !== undefined);
  if (!b.length) return false;
  const A = new Set(b.map(key));
  return !mirrorOpsX(b, L).every(o => A.has(key(o)));
}

function partBands(tpl, kind) {
  const r = (tpl && tpl.rules && tpl.rules[kind]) || {}, out = {};
  EDGE_KEYS.forEach(k => { out[k] = r[k] && edgeband(r[k]) ? r[k] : ''; });
  return out;
}
// Readable list of banded edges, such as "Front" or "All 4" or "Front, Top".
function edgeSummary(kind, band) {
  const on = EDGE_KEYS.filter(k => band[k]);
  if (!on.length) return '';
  if (on.length === 4) return 'All 4';
  const names = partKind(kind).edges; return on.map(k => names[k]).join(', ');
}
const bandLen = p => EDGE_KEYS.reduce((a, k) => a + (p.band && p.band[k] ? (k[0] === 'L' ? p.L : p.W) : 0), 0);

/* ---------- Legs and drawer boxes, shared by the cut list and the 3D ---------- */
// Where the legs stand under a plain cabinet: x from its left outside, y from the front of the box (D deep).
function legLayout(c, p, leg, D) {
  const W = c.w, xl = endFinished(c, 'L') ? +leg.inFin : +leg.inUnfin, xr = W - (endFinished(c, 'R') ? +leg.inFin : +leg.inUnfin), span = xr - xl;
  const per = +leg.maxSep > 0 ? Math.ceil(span / +leg.maxSep) + 1 : (p.feetCount | 0) > 0 ? Math.max(2, Math.ceil((p.feetCount | 0) / (leg.noBack ? 1 : 2))) : W > 36 ? 3 : 2;
  return { xs: Array.from({ length: per }, (_, i) => xl + span * i / Math.max(1, per - 1)), ys: leg.noBack ? [+leg.inToe] : [+leg.inToe, D - +leg.inBack] };
}
const cabLeg = () => { const l = hw(roomSet('leg')) || S.hardware.find(h => h.feet); return l && l.kind === 'leg' ? l : null; };
// The drawer box behind a drawer front, as it is cut: x0/x1 across the cabinet outside, z up from the cabinet bottom,
// d long (the runner length), st side and bt bottom thickness, rec the bottom's recess. Null when no runner fits.
// Case parts between front rows, as Ayden's Mozaik library (2026 Larkul) builds them (0.55.44):
// - a drawer stretcher under the top drawer of a drawer stack when more fronts sit below it, centred on the gap between
//   the two fronts (Mozaik "Drawer Stretcher Alignment"), the top stretcher's width deep, at the front;
// - a fixed shelf over a drawer stack when a door or opening sits above it (Mozaik's F.Shelf), and under any row set to
//   "Fixed shelf under it". z is each part's centre height. The automatic ones can be turned off (drawerRails).
// Face frame cabinets (the frame's rails do this), angled and blind corners (the blind panel is in the way) and shaped
// cabinets get only the fixed shelves asked for by hand.
function caseRails(c, p, fronts, t) {
  p = p || effParams(c); fronts = fronts || computeFronts(c, p);
  if (t === undefined) t = (mat(cabMatTOf(c).carcass) || S.materials[0]).thick;
  const out = { stretchers: [], shelves: [] }, rows = c.rows || [];
  if (c.moz && typeof isMoz === 'function' && isMoz(c)) return out;
  if (c.made && typeof madeDef === 'function' && madeDef(c)) return out;
  // A row split side by side (rowCols) counts as one opening as tall as the row.
  // A 45° or 90° corner's fronts sit on its faces (f.face); any of them gives the row's height.
  const ac = angledCorner(c), rz = fronts.rowZ || {}, first = i => rowCols(c, rows[i]) && rz[i] ? { z0: rz[i][0], z1: rz[i][1] } : fronts.find(f => f.row === i && (ac || !f.face));
  const tk = hasToe(c) ? p.toeKickHeight : 0, zIn0 = tk + t, zIn1 = c.h - t;
  const auto = p.drawerRails !== 'off' && !faceFrame(c) && !angledCorner(c) && !hasCabShape(c) && !(cabTopShape(c) || {}).edges;
  const solid = !faceFrame(c) && !angledCorner(c) && !hasCabShape(c) && !(cabTopShape(c) || {}).edges;
  // 0.63.72 (Ayden 2026-11-25, a 90° corner tall with split doors had no fixed shelf at the split): an upper or tall
  // 45°/90° corner gets its door-split fixed shelf too, cut to the inside of the corner (cornerInside).
  const cornerStop = p.drawerRails !== 'off' && ac && c.cat !== 'Base' && !faceFrame(c);
  rows.forEach((r, i) => {
    const f = first(i), nx = rows[i + 1]; if (!f) return;
    // 0.64.341: no automatic stretcher, shelf or stop between rows whose fronts open as one (linkFronts): a drawer's box
    // runs up behind the front riding on it, and a door swings with its rider as one tall door.
    const lk = !!nx && rowsLinked(c, i, i + 1);
    // 0.63.0: a side-by-side row has a fixed shelf over and under it (where another row is), so its partitions stand on
    // something and the sections behind them close off, as Mozaik's automatic interior does.
    if (nx && solid && (rowCols(c, r) || rowCols(c, nx))) {
      const b = first(i + 1);
      if (b && !lk) out.shelves.push({ row: i, auto: true, cols: true, z: r3(Math.min(zIn1 - t, Math.max(zIn0 + t, (f.z0 + b.z1) / 2))) });
      return;
    }
    if (rowCols(c, r)) return;
    // A microwave opening always has its fixed shelf, placed as Ayden's Mozaik library does (mwShelfZ in bidprod.js).
    const mz = typeof mwShelfZ === 'function' ? mwShelfZ(c, p, i, f, t) : null;
    if (nx && (mz !== null || r.fixShelf || (auto && !lk && !r.noStop && r.type !== 'drawer' && nx.type === 'drawer'))) {
      // 0.63.70 (Ayden: fixed shelf "centered between both doors"): a door over a drawer gets its shelf centred on the gap
      // too, so the door has something to close against (it used to sit just under the door, flush with its bottom).
      const b2 = r.type === 'door' || nx.type === 'door' ? first(i + 1) : null, zc = b2 ? (f.z0 + b2.z1) / 2 : f.z0 - t / 2;
      out.shelves.push({ row: i, auto: mz === null && !r.fixShelf, ...(mz !== null ? { mw: true } : {}), z: r3(Math.min(zIn1 - t, Math.max(zIn0 + t, mz !== null ? mz : zc))) });
    }
    if (auto && !lk && !r.noStop && r.type === 'drawer' && !(i > 0 && rows[i - 1].type === 'drawer' && !rowCols(c, rows[i - 1])) && nx) {
      const b = first(i + 1); if (b) out.stretchers.push({ row: i, z: r3(Math.min(zIn1 - t, Math.max(zIn0 + t, (f.z0 + b.z1) / 2))) });
    }
    // 0.63.69 (Ayden 2026-11-25): every other split with a door at it gets a stop for the doors to close against, so
    // they can't swing into the cabinet, centred on the gap between the fronts. Door over drawer and drawer over door
    // already have one (above).
    const b = nx && !lk && (auto || cornerStop) && !r.noStop && first(i + 1);
    if (b && doorStopSplit(c, r, nx, f, b) && !out.shelves.some(q => q.row === i) && !out.stretchers.some(q => q.row === i)) {
      const z = r3(Math.min(zIn1 - t, Math.max(zIn0 + t, (f.z0 + b.z1) / 2)));
      // Bases get a Door stretcher at the front, uppers and talls a fixed shelf (Ayden 2026-11-25: fixed shelf "only on
      // uppers and talls").
      if (c.cat === 'Base') out.stretchers.push({ row: i, door: true, z }); else out.shelves.push({ row: i, auto: true, door: true, z, ...(ac ? { corner: true } : {}) });
    }
    // 0.64.726 (Ayden 2026-12-28, Argyle double oven #302: "missing a fixed shelf"): two open rows one over the other are
    // two openings only because a fixed shelf stands between them (Mozaik's F.Shelf), whatever the cabinet: the tray
    // divider opening over the wall oven hung its dividers over the open top of the oven with nothing to stand on.
    // Every split had a part but this one (door stop, drawer stretcher, shelf over drawers). Centred on the gap.
    if (b && r.type === 'open' && nx.type === 'open' && !r.mw && !nx.mw && !out.shelves.some(q => q.row === i)) {
      out.shelves.push({ row: i, auto: true, open: true, z: r3(Math.min(zIn1 - t, Math.max(zIn0 + t, (f.z0 + b.z1) / 2))) });
    }
  });
  // Buildable audit 2026-12-27 (argil-2 master closet sinks): a sink base's apron (sinkApronH) stands down from
  // the top behind the false front; a stretcher that would run into it is left out (the apron is the stop there).
  const apH = out.stretchers.length ? sinkApronH(c, p) : 0;
  if (apH > 0) out.stretchers = out.stretchers.filter(q => q.z + t / 2 <= c.h - apH + 1e-3);
  return out;
}
// A split between two front rows that needs a door stop: a door on one side, a door, drawer or open opening on the other
// (false fronts, appliances and microwave openings have their own parts), and no pocket door sliding in past it.
function doorStopSplit(c, r, nx, f, b) {
  const ok = ty => ty === 'door' || ty === 'drawer' || ty === 'open';
  if (!ok(r.type) || !ok(nx.type) || (r.type !== 'door' && nx.type !== 'door')) return false;
  if (r.mw || nx.mw) return false;
  if (typeof pocketDoor === 'function' && [f, b].some(x => x.type === 'door' && pocketDoor(c, x))) return false;
  return true;
}
// A blind corner (no face frame), as Ayden's Mozaik library builds it (0.55.47, Ayden 2026-11-13): an inside panel stands
// at the blind edge, just behind the edge of the doors like a cabinet side, so a door hinged on that edge gets its plates
// on it (hinged the other way they go on the cabinet side). The blind panel goes on the front, beside the doors.
// x0/x1 are the inside panel's faces, o0/o1 the opening beside it.
// A sink base stands its front stretcher up as a 7" apron behind the fronts, as Ayden's Mozaik library does (Ayden
// 2026-11-18). 0.64.474 (Ayden 2026-12-16: "on all sink cabinets we use an apron thats usually like 7" tall behind the
// false front so the doors can hit on it and the false front can be mounted to it"): every sink cabinet, vanity sinks
// too (they kept the flat stretcher before). Only a cabinet with no false front at the top keeps the flat stretcher: an
// apron (farm house) sink sitting in it (its face is the front; apronStretcherZ drops the stretcher under it) or real
// drawers on top. Returns the apron height, or 0.
function sinkApronH(c, p) {
  p = p || effParams(c); const h = +p.sinkApron || 0;
  if (h <= 0 || c.cat !== 'Base' || (c.construction || {}).top !== 'stretchers' || faceFrame(c) || angledCorner(c) || blindCorner(c) || hasCabShape(c) || (cabTopShape(c) || {}).edges) return 0;
  const lib = [...(S.library || []), ...(typeof AMERICAN_LIB !== 'undefined' ? AMERICAN_LIB : [])].find(l => l.id === c.libId) || {};
  const txt = [c.name, lib.name, lib.folder, lib.desc].join(' ');
  if (/farm|apron/i.test(txt) || (typeof apronSinkOn === 'function' && apronSinkOn(c))) return 0;
  // 0.64.339: a cabinet whose top drawer is a false front because a sink's bowl comes down into it (computeFronts,
  // sinksOver) is a sink base whatever its name: the apron stands behind that front, no rear stretcher, so the bowl
  // has the room (the master closet's 18" deep sinks sat on both stretchers, which showed through the cutout).
  if (typeof sinksOver === 'function' && sinksOver(c).length && computeFronts(c, p).some(f => f.sink)) return sinkApronFit(c, p, h);
  // Real drawers at the top (a drawer sink) keep the flat stretcher: the apron would stand in front of them.
  if (((c.rows || [])[0] || {}).type === 'drawer') return 0;
  // 0.64.341: so do top fronts riding on a drawer (linkFronts): its box runs up behind them.
  if (faceHasLinks(c)) { const fr = computeFronts(c, p), t0 = fr.find(f => f.row === 0 && f.ride !== undefined); if (t0 && frontMover(fr, t0).type === 'drawer') return 0; }
  return /sink/i.test(txt) ? sinkApronFit(c, p, h) : 0;
}
// The apron's height in this cabinet: at most half the cabinet. Under an open space (an open vanity on legs: false front
// over open shelves) nothing hides the apron below the false front, so it stops at the false front's bottom edge.
function sinkApronFit(c, p, h) {
  h = Math.min(h, c.h / 2);
  if (((c.rows || [])[1] || {}).type !== 'open') return h;
  const top = computeFronts(c, p).filter(f => f.row === 0 && f.type === 'false' && typeof f.z0 === 'number');
  return top.length ? Math.max(0, Math.min(h, r3(c.h - Math.min(...top.map(f => f.z0))))) : h;
}
// 0.62.6 (Ayden 2026-11-24, Argil farm sink: "stretcher in top of cabinet with sink that covers the front"): under an apron
// (farm house) sink that drops into the cabinet, the front stretcher comes down to just under the sink's apron, on top of
// the fronts, so the sink's face shows and the sink sits on it. Returns its centre height up from the cabinet bottom, or
// null when the stretcher stays at the top (no apron sink, or the sink sits above the cabinet).
function apronStretcherZ(c, p, t) {
  if (c.cat !== 'Base' || (c.construction || {}).top !== 'stretchers' || typeof apronSinkOn !== 'function') return null;
  const f = apronSinkOn(c); if (!f) return null;
  const top = ((typeof apronTop === 'function' && apronTop(c)) || c.elev + c.h) - c.elev, bot = top - (+f.h || 0) + sinkLift(f);
  if (!(bot < c.h - t / 2 - 0.01)) return null;
  const tk = hasToe(c) ? (p || effParams(c)).toeKickHeight : 0;
  return r3(Math.max(tk + 2 * t, bot - t / 2));
}
// 0.64.302 (Ayden 2026-12-08, "yes" to matching Mozaik): a sink base with the apron has no rear stretcher, its back runs
// up to the top of the sides like Mozaik's sink bases (room behind for the plumbing and the sink's clips). True there.
function backFullHeight(c, p) { return sinkApronH(c, p) > 0; }
// The room left in every groove and dado (see the carcass in buildParts).
function grooveClear(p) { return Math.max(0, +(p.grooveClear ?? 0.03125) || 0); }
// The rear stretcher runs out to the back edge with the back in a groove in it (Ayden 2026-11-18, like Mozaik), when the
// back sits inside its width. Returns its front edge (inches from the cabinet front) and the groove, or null.
function rearStretcherAt(p, D, backY, bt) {
  const sw = p.stretcherWidth; if (!(D - backY < sw - 0.25)) return null;
  return { y0: r3(D - sw), y1: D, groove: r3(backY + bt / 2 - (D - sw)) };
}
function blindPart(c, p, t) {
  if (!blindCorner(c) || faceFrame(c)) return null;
  p = p || effParams(c); const bw = blindWidth(c), g = p.frontGap, sr = p.frontSideReveal, W = c.w;
  if (cornerSide(c) === 'L') { const x0 = r3(bw + g - sr); return { side: 'L', x0, x1: r3(x0 + t), o0: r3(x0 + t), o1: r3(W - t) }; }
  const x1 = r3(W - bw - g + sr); return { side: 'R', x0: r3(x1 - t), x1, o0: t, o1: r3(x1 - t) };
}
// The x of the inside face a door's hinge plates screw to (cabinet frame, x right), or null when nothing there takes
// them: the box side at the door's hinge edge, a blind corner's inside panel (the blind side's door hangs on it), or
// the partition of a side-by-side section split at that edge. The same places the cut list drills the plates (cabParts),
// so the 3D arm (hw3dFront) clips onto the plate the drilling put there.
function hingeMountX(c, p, f, t) {
  if (!f || f.face || faceFrame(c) || c.pocket === 'on') return null;
  const R = f.hinge === 'R', W = c.w;
  if (R ? Math.abs(f.x1 - W) < 1 : Math.abs(f.x0) < 1) return R ? W - t : t;
  const bp = blindPart(c, p, t);
  if (bp && bp.side === (R ? 'R' : 'L') && (R ? Math.abs(bp.x1 - f.x1) : Math.abs(f.x0 - bp.x0)) < t + 0.5) return R ? bp.x0 : bp.x1;
  if (f.cell !== undefined) {
    const g = R ? f.gxR : f.gxL;
    if (g !== null && g !== undefined && Math.abs((R ? f.x1 : f.x0) - g) < 1) return R ? g - t / 2 : g + t / 2;
  }
  return null;
}
// The inside panel's pieces: one between each pair of the bottom, drawer stretchers and the top (x = its left face).
function blindPieces(c, p, t, rails) {
  const bp = blindPart(c, p, t); if (!bp) return [];
  const tk = hasToe(c) ? p.toeKickHeight : 0, out = [];
  const cuts = [tk + t, ...rails.stretchers.flatMap(q => [r3(q.z - t / 2), r3(q.z + t / 2)]), c.h - t].sort((a, b) => a - b);
  for (let i = 0; i + 1 < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] > 0.5) out.push({ x: bp.x0, z0: r3(cuts[i]), z1: r3(cuts[i + 1]) });
  return out;
}
// The height a drawer's box can use: its front, inside the cabinet, between the stretchers and fixed shelves around it.
function drawerSpan(c, p, f, z0, z1, t, rails) {
  // 0.64.341: a drawer with fronts riding on it (linkFronts) has its box behind all of them (boxZ0..boxZ1).
  const b0 = isFinite(f.boxZ0) ? f.boxZ0 : f.z0, b1 = f.riders && isFinite(f.boxZ1) ? f.boxZ1 : f.z1;
  [...rails.stretchers, ...rails.shelves].forEach(q => {
    if (q.z < b0 - t || q.z > b1 + t) return;
    if (q.z < (b0 + b1) / 2) z0 = Math.max(z0, q.z + t / 2); else z1 = Math.min(z1, q.z - t / 2);
  });
  // 0.64.252 (bug check 2026-12-05, Tracy Argyle kitchen #120): under an apron sink the front stretcher comes down to the
  // apron (apronStretcherZ), so the drawer box under it stops under that stretcher. It ran up into it before.
  const az = apronStretcherZ(c, p, t);
  if (az !== null && az > (f.z0 + f.z1) / 2) z1 = Math.min(z1, az - t / 2);
  // Buildable audit 2026-12-27: a sink base's apron (sinkApronH, at most half the cabinet) stands where the stretcher over the top drawer was
  // (caseRails leaves that one out), so the drawer box stops under the apron.
  const apH = z1 > c.h / 2 ? sinkApronH(c, p) : 0;
  if (apH > 0) z1 = Math.min(z1, c.h - apH);
  return [z0, z1];
}
// Partitions between side-by-side drawers (Mozaik's Partition): one between each pair, the carcass thickness, as deep as the
// inside, from the rail or bottom under the row to the top or rail over it. The drawer boxes already fit openings this
// thick apart (drawerBoxAt). Only where caseRails runs, and only rows with something solid above and below.
function drawerPartitions(c, p, fronts, t, rails) {
  const out = []; if (faceFrame(c) || angledCorner(c) || hasCabShape(c) || (cabTopShape(c) || {}).edges) return out;
  if (p.drawerRails === 'off' && !(c.rows || []).some(r => rowCols(c, r))) return out;
  // A blind corner's drawers share the opening beside its inside panel (blindPart).
  const bp = blindPart(c, p, t), tk = hasToe(c) ? p.toeKickHeight : 0, zIn0 = tk + t, zIn1 = c.h - t, x0 = bp ? bp.o0 : t, inW = bp ? bp.o1 - bp.o0 : c.w - 2 * t;
  (c.rows || []).forEach((r, i) => {
    // 0.63.0: a partition behind each side-by-side split, as tall as the row between what is over and under it. It is
    // made even with automatic drawer rails off: the sections hinge and run on it.
    const cols = rowCols(c, r), rz = (fronts.rowZ || {})[i];
    if (cols && rz) {
      const [z0, z1] = drawerSpan(c, p, { z0: rz[0], z1: rz[1] }, Math.max(rz[0], zIn0), Math.min(rz[1], zIn1), t, rails);
      // Both edges of each section: a section with no front of its own (the apron sink's, apWrap) still has its partitions.
      const gx = [...new Set(fronts.filter(f => f.row === i).flatMap(f => [f.gxL, f.gxR]).filter(g => g !== null && g !== undefined).map(g => r3(g)))].sort((a, b) => a - b);
      // 0.64.357: none between a pair of sections closing on each other (colPaired).
      const paired = g => fronts.some(f => f.row === i && f.gxR !== null && f.gxR !== undefined && Math.abs(r3(f.gxR) - g) < 1e-6 && colPaired(c, i, f.col));
      gx.forEach((g, k) => { if (!paired(g)) out.push({ row: i, k: k + 1, cols: true, x: r3(g - t / 2), z0: r3(z0), z1: r3(z1) }); });
      return;
    }
    if (p.drawerRails === 'off') return;
    const fs = fronts.filter(f => f.row === i && f.type === 'drawer' && !f.face); if (r.type !== 'drawer' || fs.length < 2) return;
    const f = fs[0], [z0, z1] = drawerSpan(c, p, f, Math.max(f.z0, zIn0), Math.min(f.z1, zIn1), t, rails);
    const lo = z0 > f.z0 + 1e-6 || f.z0 - zIn0 < 1, hi = z1 < f.z1 - 1e-6 || zIn1 - f.z1 < 1;
    if (!lo || !hi) return;
    const n = fs.length, openW = (inW - (n - 1) * t) / n;
    for (let k = 1; k < n; k++) out.push({ row: i, k, x: r3(x0 + k * openW + (k - 1) * t), z0: r3(lo && z0 > f.z0 + 1e-6 ? z0 : zIn0), z1: r3(hi && z1 < f.z1 - 1e-6 ? z1 : zIn1) });
  });
  return out;
}
function drawerBoxAt(c, p, f) {
  const sl = hwPick(cabSet(c, 'slide'), 'slide'); if (!sl || f.face || f.insIdx !== undefined) return null;
  const mt = cabMatTOf(c), dmt = cabDrawerMatT(c);
  const cm = mat(mt.carcass) || S.materials[0], t = cm.thick, bm = mat(mt.back) || cm, bt = bm.thick;
  const ffr = faceFrame(c), W = c.w, D = c.d - (ffr ? ffr.thick : 0), tk = hasToe(c) ? p.toeKickHeight : 0, iT = insetT(c), inD = D - p.backInset - bt - iT, inW = W - 2 * t;
  const nominal = nominalFor(sl, inD); if (!nominal) return null;
  const ffOpen = !!(ffr && f.open && !blindCorner(c));
  const [z0, z1] = drawerSpan(c, p, f, Math.max(ffOpen ? f.open.z0 : isFinite(f.boxZ0) ? f.boxZ0 : f.z0, tk + t), Math.min(ffOpen ? f.open.z1 : boxTop(f), c.h - t), t, caseRails(c, p, null, t));
  const bh = boxHeight(c, f, sl, z0, z1);
  if (bh < 2.5) return null;
  const bwD = blindCorner(c) ? blindWidth(c) : 0, bp = blindPart(c, p, t);
  let ox0, openW;
  if (ffOpen) { ox0 = f.open.x0; openW = f.open.x1 - f.open.x0; }
  else if (f.cell !== undefined) { const o = colOpening(c, f, t); ox0 = o.o0; openW = o.o1 - o.o0; }
  else if (bp) { const n = f.n > 1 ? f.n : 1; openW = (bp.o1 - bp.o0 - (n - 1) * t) / n; ox0 = bp.o0 + (n > 1 ? f.idx : 0) * (openW + t); }
  else if (bwD) { openW = W - t - bwD; ox0 = cornerSide(c) === 'L' ? bwD : t; }
  else if (f.n > 1) { openW = (inW - (f.n - 1) * t) / f.n; ox0 = t + f.idx * (openW + t); }
  else { openW = inW; ox0 = t; }
  const ow = openW - sl.widthDeductMM * MM, x0 = ox0 + (openW - ow) / 2;
  const dm = mat(dmt.sides) || cm, dbm = mat(dmt.bottom) || bm;
  return { x0, x1: x0 + ow, z: z0 + sl.bottomClearMM * MM, h: bh, d: nominal, st: dm.thick, bt: dbm.thick, rec: sl.bottomRecessMM * MM, front: D - iT, side: dm, bottom: dbm, full: !!drawerBoxBuild(dmt, dm.thick, dbm.thick, 0, 0, nominal, ow, bh).type, u: plumbNotch(c, f, ow, nominal, dm.thick) };
}

// How a drawer or roll-out box is built from its drawer material template (DRAWER_BOX_TYPES in core.js): st side and bt bottom
// thickness, bd the bottom dado, rec the runner's bottom recess, len the side length, ow the box outside width, bh its height.
// The standard box keeps its old sizes exactly; the melamine ones have a full-height back and the bottom in all four parts.
function drawerBoxBuild(dmt, st, bt, bd, rec, len, ow, bh) {
  const type = DRAWER_BOX_TYPES.some(t => t.v && t.v === dmt.box) ? dmt.box : '';
  if (!type) return { type, gd: bd, trim: 0, notchW: 0, notchH: 0, backH: bh - rec - bt, botL: r3(len - st + bd - DRAWER_BOTTOM_CLEAR / 2), botW: r3(ow - 2 * st + 2 * bd - DRAWER_BOTTOM_CLEAR) };
  const s12 = type === 'slide12', bl = ow - 2 * st;
  const trim = s12 ? Math.max(0, Math.min(st - 0.25, +dmt.trim >= 0 ? +dmt.trim : 0.125)) : 0, gd = bd + trim;
  const notchW = s12 ? Math.max(0, Math.min(bl / 2 - 0.5, +dmt.notchW > 0 ? +dmt.notchW : 35 * MM)) : 0;
  return { type, gd, trim, notchW, notchH: s12 && notchW > 0 ? rec : 0, backH: bh, botL: r3(len - 2 * st + 2 * gd - DRAWER_BOTTOM_CLEAR), botW: r3(bl + 2 * gd - DRAWER_BOTTOM_CLEAR) };
}
// A drawer back L long and W tall with a notch nw wide and nh tall at each bottom corner, for the runners.
// CNC frame (origin bottom left, y up): the box bottom edge is the L1 edge at y = W, like the groove's y from L1.
function notchedBack(L, W, nw, nh) {
  const P = [[0, 0, 'L2'], [L, 0, 'W2'], [L, W - nh, null], [L - nw, W - nh, null], [L - nw, W, 'L1'], [nw, W, null], [nw, W - nh, null], [0, W - nh, 'W1']];
  const r6 = v => Math.round(v * 1e6) / 1e6;
  return { outline: P.map(([x, y]) => ({ x: r6(x), y: r6(y) })), outlineEdges: P.map(q => q[2]) };
}

// 0.64.343 (Ayden 2026-12-11, Argil: "it didnt follow the plumbing drawers"): a plumbing (U-shaped) drawer, like Mozaik's
// "Ushape" boxes under sinks: a notch out of the back of the box for the drain, set on the drawer's opening (row):
// plumbW clear wide between two inner sides, plumbD deep from the box back (12" when blank), its centre plumbX right of
// the box centre. The box back goes in two pieces either side of it and an inner back closes the notch at its front.
// a and b are the inner sides' outside faces, measured from the box's left outside; null = a plain box.
function plumbNotch(c, f, ow, len, st) {
  const r = (c.rows || [])[f.row]; if (!r || r.type !== 'drawer' || !(+r.plumbW > 0) || f.face) return null;
  const w = Math.min(+r.plumbW, ow - 4 * st - 2), d = Math.min(+r.plumbD > 0 ? +r.plumbD : 12, len - 2 * st - 1);
  if (w < 1 || d < 1) return null;
  const half = w / 2 + st, cx = Math.max(st + 1 + half, Math.min(ow - st - 1 - half, ow / 2 + (+r.plumbX || 0)));
  return { w: r3(w), d: r3(d), a: r3(cx - half), b: r3(cx + half) };
}
// A drawer back piece with the runner notch at one bottom corner only (the U drawer's two back pieces): 'L' or 'R' end.
function notchedBackEnd(L, W, nw, nh, end) {
  const P = end === 'L' ? [[0, 0, 'L2'], [L, 0, 'W2'], [L, W, 'L1'], [nw, W, null], [nw, W - nh, null], [0, W - nh, 'W1']]
    : [[0, 0, 'L2'], [L, 0, 'W2'], [L, W - nh, null], [L - nw, W - nh, null], [L - nw, W, 'L1'], [0, W, 'W1']];
  const r6 = v => Math.round(v * 1e6) / 1e6;
  return { outline: P.map(([x, y]) => ({ x: r6(x), y: r6(y) })), outlineEdges: P.map(q => q[2]) };
}

/* ---------- Parts ---------- */
// The sheet tray dividers are cut from: 1/4 = the box's back sheet (its 1/4), 1/2 = the 1/2 of the box material (its Sizes
// available, else a 1/2 sheet of the same material by name). With no 1/2 of that material in the job, the back sheet,
// and a warning to add one.
// 0.64.670 (Ayden 2026-12-22: "argyles job cant use 1/2 so its either 3/4 or 1/4"): 3/4 = the box material itself.
function trayMat(cm, bm, thick, warn) {
  if (!(thick > 0.3)) return bm;
  if (thick > 0.6) return cm;
  const all = (typeof S !== 'undefined' && S.materials) || [], half = all.filter(x => (x.kind || 'sheet') === 'sheet' && !x.doorBuy && Math.abs((+x.thick || 0) - 0.5) < 0.04);
  const hit = (typeof famThick === 'function' && famThick(cm, 0.5, all)) || (typeof sheetTwin === 'function' && sheetTwin(half, sheetKey(cm.name)));
  if (hit) return hit;
  if (warn) warn.push(`Tray dividers: no 1/2" ${cm.name.replace(/\s*(veneer\s*)?(3\/4|0?\.75)"?/i, '').trim() || 'sheet'} in Materials, so they are cut from ${bm.name}. Add the 1/2" in Materials › Sizes available.`);
  return bm;
}
// 0.64.704 (Ayden 2026-12-25: "make the trays in the bottom of the oven cabinet in the drawer matching material to the
// drawer box"): tray dividers in a drawer are cut from the drawer box's own material, not the cabinet's: 1/4 = the box
// bottom's sheet, 1/2 = the 1/2 of the box sides' material, thicker = the box sides'. One pick for the cut part
// (buildParts) and the 3D (woodIns3d), so they always read as the box they stand in.
function drawerTrayMat(it, sides, bottom, warn) { return trayMat(sides, bottom, +it.thick > 0.3 ? +it.thick : 0.25, warn); }
// 0.64.727 (Ayden 2026-12-28, Argyle oven #302: "everything on this wall needs to be rustic white oak, since it all has
// some kind of finished interior aspects"): tray dividers stand inside the box, so in a cabinet finished inside they are
// cut from the finish like the sides and back they stand between: 3/4 and 1/2 from the finish's sheet (and its 1/2),
// 1/4 from the finish's panel sheet (as the finished back). They were cut from the box's own 1/4 back sheet (Pelee
// Island Pear) whatever the inside was. One pick for the cut part and the 3D look (view3d).
function trayMats(c, cm, bm) {
  if (!c || !c.finInt || typeof finishMat !== 'function') return { cm, bm, fin: false };
  const fm = mat(finishMat(c)), pm = mat(finishRole(c, 'panel')), sheet = m => m && (m.kind || 'sheet') === 'sheet' && !m.doorBuy;
  return { cm: sheet(fm) ? fm : cm, bm: sheet(pm) && Math.abs(pm.thick - bm.thick) <= 0.07 ? pm : bm, fin: true };
}
function buildParts(c) {
  // Mozaik products (fillers, C mold, hoods...) bring their own parts (js/mozprod.js).
  if (c.moz && typeof isMoz === 'function' && isMoz(c)) { const mb = mozBuildParts(c); return typeof shelfExtras === 'function' ? shelfExtras(c, mb) : mb; }
  if (c.made && typeof madeBuildParts === 'function' && madeDef(c)) return madeBuildParts(c);
  const p = effParams(c), lbl = LBL[c.id] || c.name;
  const mt = cabMatTOf(c), dmt = cabDrawerMatT(c);
  const cm = mat(mt.carcass) || S.materials[0], t = cm.thick;
  // 0.64.207 (Covered Bridge pantry: W1 Aged Oak shelves are 2" thick on the plan): a cabinet can carry its own shelf
  // material (c.shelfMat), cut at that material's thickness and kept out of the finish swap.
  const bm = mat(mt.back) || cm, bt = bm.thick, sm = (!mt.shelfTry && mat(c.shelfMat)) || mat(mt.shelf) || cm, tkm = toeMat(c, mt) || cm;
  const pin = hwPick(roomSet('shelfpin'), 'shelfpin'), hg = cabHinge(c), sl = hwPick(cabSet(c, 'slide'), 'slide');
  const hgAll = hg;
  // Room in every groove and dado (Ayden 2026-11-10: a little slop, or a slightly thick sheet won't go in).
  const gcB = grooveClear(p);
  // A face frame is part of the cabinet's depth, so the box behind it is that much shallower.
  const ffr = faceFrame(c), W = c.w, H = c.h, D = c.d - (ffr ? ffr.thick : 0), tk = hasToe(c) ? p.toeKickHeight : 0;
  const parts = [], bom = {}, warn = [], ptT = partTpl(cabSet(c, 'partT'));
  const addB = (k, q) => { if (k) bom[k] = (bom[k] || 0) + q; };
  const part = (name, m, L, Wd, o = {}) => {
    // 0.64.443: adjustable shelves (o.adj) take the template's adjustable shelf rule, not the fixed shelf one.
    const band = bandsFor(ptT, o.adj ? 'adjShelf' : o.kind, m);
    const pt = { cab: lbl, cabId: c.id, name, kind: o.kind || '', mat: m.id, L, W: Wd, T: m.thick, qty: o.qty || 1, grain: !!m.grain, band, edges: edgeSummary(o.kind, band), ops: o.ops || [] };
    if (o.adj) pt.adj = true;
    if (!(L > 0) || !(Wd > 0)) warn.push(`${name} has a zero or negative size. Check the cabinet dimensions.`);
    parts.push(pt); return pt;
  };
  const zIn0 = tk + t, zIn1 = H - t, inW = W - 2 * t;
  // 0.64.185: an inset cabinet's fronts fill the front iT of the box, so everything inside starts iT back: inD is the depth
  // behind the fronts, and holes measured from the front edge (hinge plates, runners, shelf pins) move back by iT.
  const iT = insetT(c), backY = D - p.backInset - bt, inD = backY - iT;
  const leftOps = [], rightOps = [];
  // Where each hinge's mounting plate sits on a side, so shelf pin holes stay out from under it.
  const plateZones = [], edgePlateAt = [];
  const fronts = computeFronts(c, p), rails = caseRails(c, p, fronts, t);
  const dParts = drawerPartitions(c, p, fronts, t, rails).map(q => ({ ...q, ops: [] })), bpC = blindPart(c, p, t);
  if (fronts.overfull) warn.push('Front rows are taller than the cabinet. Reduce a fixed row height.');
  warn.push(...frontExtendNotes(c, p, fronts));
  // Pocket doors (pocket.js): their hinges go on the pocket system, not on the cabinet side.
  const pk = typeof pocketInfo === 'function' ? pocketInfo(c, p, fronts, t, zIn0, zIn1) : null;

  // 0.64.754 Grain match (Face tab): the fronts cut from one panel, in the order they sit (top down, or left to right).
  const gmOrd = grainOrder(c, fronts);
  const frontPart = (label, f) => {
    const hg = (f.face && cornerHingeHw(c, f)) || hgAll; // a corner door can take its own hinge
    const fh = f.z1 - f.z0, fw = f.x1 - f.x0, isDoor = f.type === 'door';
    const { ds, framed } = frontStyle(c, f), dm = mat(ds.mat) || cm;
    const cupY = hg ? (hg.cupEdgeMM + hg.cupDiaMM / 2) * MM : 0; // no hinge: the front is glued on
    const hinges = [];
    // 0.64.317: a lift-up door (f.hinge 'T') hangs from its top edge: its hinges go across the top (cups along the top
    // edge), its plates on the cabinet's top panel, and it takes a lift-up stay to hold it open (one per door).
    const lift = isDoor && f.hinge === 'T';
    if (isDoor && hg) {
      hinges.push(...frontHinges(p, f, hg, lift)); const n = hinges.length;
      // Buildable audit 2026-12-27: warnings, nothing resized. A single door wider than the shop's limit (24",
      // p.maxDoorW) sags and swings far into the room; hinges are capped at 4, so a very tall door ends up with them more
      // than 36" apart; and a door too short for two hinge cups (a 12" base's 1 5/8" door) has its cups run into each other.
      const say = m => { if (!warn.includes(m)) warn.push(m); }, span = lift ? fw : fh;
      const maxW = +p.maxDoorW > 0 ? +p.maxDoorW : 24;
      if (!lift && !f.face && fw > maxW + 1e-3) say(`${lbl}: a ${fmtLen(fw, 1)} wide single door is wider than ${fmtLen(maxW, 1)}: it sags and swings far out into the room. Make it a pair of doors.`);
      const gap = Math.max(0, ...hinges.slice(1).map((h, i) => h - hinges[i]));
      if (gap > 36 + 1e-3) say(`${lbl}: its ${fmtLen(span, 1)} door has ${n} hinges ${fmtLen(gap, 1)} apart (at most 4 are placed); more than 36" apart the door can bow. Add a hinge by hand.`);
      const cupR = Math.max(hg.cupDiaMM / 2, ...(hg.cupExtra || []).map(e => Math.abs(+e.dx || 0) + (+e.dia || 0) / 2)) * MM;
      if (n > 1 && (hinges[1] - hinges[0] < 2 * cupR + 0.125 || hinges[0] < cupR || span - hinges[n - 1] < cupR)) say(`${lbl}: a ${fmtLen(span, 1)} door is too short for its hinge cups (with the hinges set in ${fmtLen(p.hingeInsetB ?? p.hingeInset, 1)} and ${fmtLen(p.hingeInset, 1)} from its ends it needs at least ${fmtLen(r3((p.hingeInsetB ?? p.hingeInset) + p.hingeInset + 2 * cupR + 0.125), 1)}). Make it a false front or change the rows.`);
      if (lift) { addB(LIFT_STAY, 1); const lm = `${lbl} has a lift-up door: screw its hinge plates to the cabinet top and fit the lift-up stay by the maker's template (not drilled by the CNC).`; if (!warn.includes(lm)) warn.push(lm); }
      const hk = cornerHinge(c, f, hg);
      // On a face frame the plates screw to the frame's stile, so the box sides get no plate holes.
      addB(hk.name, n); if (hk.plate) addB(hk.name + (ffr ? ' face frame mounting plate' : ' mounting plate'), n); if (hk.addOn) addB(hk.addOn, n);
      // A corner door's plates go on whatever its hinge end meets: a box side, or the end panel on the return leg
      // (drilled once that panel is made, in edgePlates). A bi-fold's second door hangs on the first, so no plates.
      const he = f.face && hk.plate ? cornerHingeEnd(f) : null, atSide = he && (Math.abs(he.x) < 0.05 ? 'L' : Math.abs(he.x - W) < 0.05 ? 'R' : '');
      if (he && !atSide && !ffr) hinges.forEach(hp => edgePlateAt.push({ p: { x: he.x, y: he.z }, z: f.z0 + hp, hg }));
      // A door in the middle of a row (4 doors across, no divider) hinges on nothing: no side can take its plates.
      // (A blind corner door hinges on the blind inside panel, which takes the plates.)
      // 0.63.0: a door in a side-by-side section hinged on the split screws its plates to the partition there.
      const hp = f.cell !== undefined && !ffr ? dParts.find(q => q.row === f.row && q.cols && q.k === (f.hinge === 'R' ? f.col + 1 : f.col) && (f.hinge === 'R' ? f.gxR !== null && Math.abs(f.gxR - f.x1) < 1 : f.gxL !== null && Math.abs(f.x0 - f.gxL) < 1)) : null;
      const midHinge = !lift && !f.face && !ffr && hk.plate && !hp && (f.hinge === 'R' ? (bpC && bpC.side === 'R' ? bpC.x1 : W) - f.x1 : f.x0 - (bpC && bpC.side === 'L' ? bpC.x0 : 0)) > t + 0.5;
      const mhMsg = `A door hinges in the middle of ${lbl} with no side to screw its hinge plates to. Change the door count, or hinge the door on a side.`;
      if (midHinge && !warn.includes(mhMsg)) warn.push(mhMsg);
      const inPocket = pocketOf(c, f, pk);
      if (inPocket) { addB(POCKET_HW, 1); if (fw > inD - 0.5) warn.push(`A ${fmtLen(fw)}" pocket door is wider than ${lbl} is deep inside (${fmtLen(inD)}"), so it can't slide all the way in.`); }
      const hpP = hp;
      if (!lift && (!f.face || atSide) && !ffr && hk.plate && !midHinge && !inPocket) hinges.forEach(hp => {
        const z = f.z0 + hp, ops = hpP ? hpP.ops : (atSide || f.hinge) === 'L' ? leftOps : rightOps, dz = hpP ? hpP.z0 : 0;
        hg.plateHoles.forEach(ph => ops.push({ type: 'bore', x: hpP ? r3(z + ph.dz * MM - dz) : z + ph.dz * MM, y: ph.y * MM + (hpP ? 0 : iT), dia: ph.dia * MM, depth: hpP ? Math.min(ph.depth * MM, Math.floor((t - 0.13) / 2 * 100) / 100) : ph.depth * MM, face: hpP ? (f.hinge === 'R' ? 'left' : 'right') : 'inside', why: 'hinge plate' }));
        if (hg.plateHoles.length) { const ys = hg.plateHoles.map(ph => ph.y * MM + (hpP ? 0 : iT)), half = Math.max(25, ...hg.plateHoles.map(ph => Math.abs(ph.dz) + 10)) * MM;
          plateZones.push({ ops, z0: z - dz - half, z1: z - dz + half, y0: Math.min(...ys) - 12 * MM, y1: Math.max(...ys) + 12 * MM }); }
      });
    }
    // Cup holes in front-local coordinates, y from the left edge as seen from the front.
    const sgn = f.hinge === 'R' ? -1 : 1, edgeY = f.hinge === 'R' ? fw : 0;
    const cupOps = [];
    hinges.forEach(hp => {
      // A lift-up door's cups run along its top edge (front-local x is up the door, y across it).
      if (lift) {
        cupOps.push({ type: 'bore', x: fh - cupY, y: hp, dia: hg.cupDiaMM * MM, depth: hg.cupDepthMM * MM, face: 'back', why: 'hinge cup' });
        (hg.cupExtra || []).forEach(e => cupOps.push({ type: 'bore', x: fh - (cupY + e.dy * MM), y: hp + e.dx * MM, dia: e.dia * MM, depth: e.depth * MM, face: 'back', why: 'hinge dowel' }));
        return;
      }
      cupOps.push({ type: 'bore', x: hp, y: edgeY + sgn * cupY, dia: hg.cupDiaMM * MM, depth: hg.cupDepthMM * MM, face: 'back', why: 'hinge cup' });
      (hg.cupExtra || []).forEach(e => cupOps.push({ type: 'bore', x: hp + e.dx * MM, y: edgeY + sgn * (cupY + e.dy * MM), dia: e.dia * MM, depth: e.depth * MM, face: 'back', why: 'hinge dowel' }));
    });
    const pp = pullPlacement(c, f), pullOps = pullSpots(pp).flatMap(q => pullHoles(q, dm.thick));
    // 0.64.543: where an applique goes on this front, a small crosshair the applique hides (decor.js decorMarks).
    const markOps = typeof decorMarks === 'function' ? decorMarks(c, f) : [];
    // 0.64.688: the hole cut through the door for a grill or screen (doorins.js), a through path.
    const dinsOps = c.dins && typeof dinsCutOps === 'function' ? dinsCutOps(c, f, fronts, ds, framed) : [];
    if (pp) addB(pp.hw.name, pp.push ? 1 : pullSpots(pp).length);
    // Buyout fronts come from the door maker: hinges and pulls stay on the list, but no parts get cut.
    // 0.64.688: a grill hole in a bought door is cut in the shop once the door is in: on the hardware list, where it goes.
    // 0.64.723: both grill work lines say when the grill's install pays for them (dinsPaidTag, doorins.js).
    // 0.64.697: a grill left without its back door shows the hole's cut edge inside the door: it gets sanded and finished.
    if (dinsOps.length) { const q = dinsOnFront(c, f, fronts); if (q && q.D.door && !dinsBackOf(c, q.st)) addB(`Grill hole edge sanded and finished inside the ${label.toLowerCase()} (no back door on the grill)${dinsPaidTag(q.st, dinsHw(q.st.hw))}`, 1); }
    if (ds.source === 'buyout' && dinsOps.length) { const q = dinsOnFront(c, f, fronts), sp = dinsSpot(q, f, ds, framed), ac = Math.abs(sp.cx - fw / 2) < 0.01 ? 'centered across' : `${fmtLen(sp.cx)}" from its left edge`;
      addB(`Grill hole cut by hand in the bought ${label.toLowerCase()}${dinsPaidTag(q.st, dinsHw(q.st.hw))}: ${fmtLen(q.D.holeW)}" × ${fmtLen(q.D.holeH)}", its middle ${fmtLen(r3(fh - sp.cz))}" down from the top, ${ac}`, 1); }
    if (ds.source === 'buyout') return;
    const lay = doorLayout(ds, fw, fh, framed), dName = (PANEL_DESIGNS.find(d => d.v === ds.design) || {}).l || '';
    const edgeOp = ds.edgeProfile !== 'square' ? [{ type: 'edge', profile: ds.edgeProfile, face: 'front', why: 'outside edge' }] : [];
    // Design grooves for one field, shifted into the coordinates of the part they are cut in (part x = front z, part y = front x).
    const grooveOps = (fl, ox = 0, oz = 0, extraDepth = 0) => ds.design === 'none' || (ds.design === 'xbrace' && ds.type === 'fivepiece') ? [] : designLines(ds, fl).map(l => ({
      type: 'groove', x1: l.z1 - oz, y1: l.x1 - ox, x2: l.z2 - oz, y2: l.x2 - ox, width: ds.grooveW, depth: ds.grooveDepth + extraDepth, face: 'front',
      tool: ds.design === 'beadboard' ? 'beading bit' : ds.design === 'xbrace' ? 'flat bit' : '90° V-bit', why: dName }));
    // 0.64.280: what goes in a see-through opening (glass of any kind, mesh, cane) is bought cut to size, shaped when the opening is.
    const glassBom = fl => addB(`${(INLAYS[fl.pt] || INLAYS.glass).bom}${fl.out ? ', ' + cutShapeName(ds, fl).toLowerCase() : ''} ${fmtLen(fl.x1 - fl.x0 + 2 * (ds.tenon || 0.375) - 0.125, 1)} × ${fmtLen(fl.z1 - fl.z0 + 2 * (ds.tenon || 0.375) - 0.125, 1)}`, 1);
    // A shaped opening as the bit's path in the part (part x = front z, part y = front x), turned so 'right' keeps the bit inside.
    const shapePath = (fl, o) => { const pts = fl.out.map(([x, z]) => ({ x: r3(z), y: r3(x) })).reverse(); return { type: 'path', pts, closed: true, pocket: false, ...o }; };
    // Buildable audit 2026-12-27 (#5BS picture frame: a 3/4" border over a 1/4" recess left 1/2" of wood under
    // the cup): a one-piece framed front (routed, two-piece, glass) has its hinge cups and dowels in the border. A hole
    // that reaches the recess, opening or its rabbet and goes deeper than the wood left there breaks through the face.
    if (framed && ds.type !== 'fivepiece' && cupOps.length) {
      // Each cut as a rectangle in the part (x up, y across) and the wood it leaves: a pocket T less its depth, an opening
      // none, and the rabbet round a glass or panel opening (on the back) T less the rabbet's depth.
      const T = dm.thick, rect = (fl, g, left) => ({ x0: fl.z0 - g, x1: fl.z1 + g, y0: fl.x0 - g, y1: fl.x1 + g, left, g });
      const cut = lay.fields.flatMap(fl => { const ins = fl.pt === 'insert' || twoPt(ds, fl.pt) === 'insert';
        if (!seeThruPt(fl.pt) && !ins) return [rect(fl, 0, T - (+ds.pocketDepth || 0))];
        const two = ds.type === 'twopiece', rw = isInlay(fl.pt) || ins ? (two && ins ? +ds.recessW || 0.375 : 0.375) : 0, rd = two && ins ? +ds.recessD || 0.375 : 0.375;
        return [rect(fl, 0, 0), ...(rw ? [rect(fl, rw, T - rd)] : [])]; });
      const hits = (o, k) => o.depth > k.left - 1 / 32 && o.x + o.dia / 2 > k.x0 && o.x - o.dia / 2 < k.x1 && o.y + o.dia / 2 > k.y0 && o.y - o.dia / 2 < k.y1;
      const bad = cupOps.filter(o => cut.some(k => hits(o, k))), open = cupOps.some(o => cut.some(k => !k.left && hits(o, k)));
      if (bad.length) {
        const need = r3(Math.max(...cupOps.map(o => (lift ? fh - o.x : Math.abs(o.y - edgeY)) + o.dia / 2)) + Math.max(0, ...cut.map(k => k.g)) + 1 / 16);
        const m = `${lbl}: the hinge cups${bad.some(o => o.why === 'hinge dowel') ? ' and dowels' : ''} on the ${label.toLowerCase()} reach into its ${open ? 'opening' : 'recess'}, where the wood is too thin, so they would break through the face. Its hinge-side border needs to be at least ${fmtLen(need, 1)} wide (or use another door style).`;
        if (!warn.includes(m)) warn.push(m);
      }
    }
    if (ds.type === 'fivepiece' && framed) {
      const pm = mat(ds.panelMat) || bm, tn = ds.tenon, insideOp = ds.insideProfile !== 'square' ? [{ type: 'edge', profile: ds.insideProfile, face: 'front', why: 'inside edge (sticking)' }] : [];
      // Stile ops measured from the stile's outer edge.
      const toStile = (ops, outerAtLeft) => ops.filter(o => outerAtLeft ? o.y < ds.stile : o.y > fw - ds.stile).map(o => ({ ...o, y: outerAtLeft ? o.y : fw - o.y }));
      const all = [...cupOps, ...pullOps];
      part(label + ' stile (left)', dm, fh, ds.stile, { kind: 'frame', ops: [...toStile(all, true), ...edgeOp, ...insideOp] });
      part(label + ' stile (right)', dm, fh, ds.stile, { kind: 'frame', ops: [...toStile(all, false), ...edgeOp.map(o => ({ ...o })), ...insideOp.map(o => ({ ...o }))] });
      part(label + ' rail', dm, fw - 2 * ds.stile + 2 * tn, ds.rail, { qty: 2, kind: 'frame', ops: [...edgeOp, ...insideOp] });
      const mids = {};
      lay.frame.filter(m => m.kind === 'midrail' || m.kind === 'midstile').forEach(m => {
        const isRail = m.kind === 'midrail', L = (isRail ? m.x1 - m.x0 : m.z1 - m.z0) + 2 * tn, Wd = isRail ? m.z1 - m.z0 : m.x1 - m.x0, k = m.kind + L.toFixed(3) + Wd.toFixed(3);
        (mids[k] = mids[k] || { name: label + (isRail ? ' mid rail' : ' mid stile'), L, Wd, qty: 0 }).qty++;
      });
      Object.values(mids).forEach(m => part(m.name, dm, m.L, m.Wd, { qty: m.qty, kind: 'frame', ops: insideOp.map(o => ({ ...o })) }));
      const panels = {};
      lay.fields.forEach(fl => {
        if (isInlay(fl.pt)) return glassBom(fl);
        if (fl.pt === 'open') return;
        const raised = fl.pt === 'raised', L = fl.z1 - fl.z0 + 2 * tn - 0.125, Wd = fl.x1 - fl.x0 + 2 * tn - 0.125;
        // an applique mark inside this field goes on its panel (measured from the panel's own edge, tenon included)
        const pMarks = markOps.filter(o => Math.min(o.x1, o.x2) > fl.z0 && Math.max(o.x1, o.x2) < fl.z1 && Math.min(o.y1, o.y2) > fl.x0 && Math.max(o.y1, o.y2) < fl.x1)
          .map(o => ({ ...o, x1: r3(o.x1 - fl.z0 + tn - 0.0625), x2: r3(o.x2 - fl.z0 + tn - 0.0625), y1: r3(o.y1 - fl.x0 + tn - 0.0625), y2: r3(o.y2 - fl.x0 + tn - 0.0625) }));
        // a grill hole inside this field is cut through its panel (its points measured the same way)
        const pIn = o => o.pts.every(q => q.x > fl.z0 && q.x < fl.z1 && q.y > fl.x0 && q.y < fl.x1);
        const pHoles = dinsOps.filter(pIn).map(o => ({ ...o, pts: o.pts.map(q => ({ x: r3(q.x - fl.z0 + tn - 0.0625), y: r3(q.y - fl.x0 + tn - 0.0625) })) }));
        const pfl = { x0: 0, z0: 0, x1: Wd, z1: L }, ops = [...grooveOps(pfl), ...pMarks, ...pHoles], k = L.toFixed(3) + Wd.toFixed(3) + raised + (pMarks.length ? JSON.stringify(pMarks) : '') + (pHoles.length ? JSON.stringify(pHoles) : '');
        if (raised) ops.push({ type: 'profile', x: 0, y: 0, w: L, h: Wd, inset: ds.raiseW + tn, depth: ds.pocketDepth || 0.25, face: 'front', tool: 'raised panel bit', why: 'raised panel' });
        (panels[k] = panels[k] || { L, Wd, ops, raised, qty: 0 }).qty++;
        if (ds.design === 'xbrace') part(label + ' X brace', dm, Math.hypot(fl.x1 - fl.x0, fl.z1 - fl.z0), ds.grooveW, { qty: 2, kind: 'frame' });
      });
      Object.values(panels).forEach(pn => part(label + (pn.raised ? ' raised panel' : ' panel'), pn.raised ? (mat(ds.panelMat) || dm) : pm, pn.L, pn.Wd, { qty: pn.qty, kind: 'frame', ops: pn.ops }));
      const nGlass = lay.fields.filter(fl => isInlay(fl.pt)).length;
      if (nGlass) addB('Glass retainer clips', 8 * nGlass);
    } else {
      // 0.64.75: on a framed door whose opening is cut out for a separate panel (two-piece, Shaker bevel), a pull hole
      // inside the opening would land in the part that drops out, so it is drilled through that panel instead.
      const inOpen = o => framed && lay.fields.some(fl => (fl.pt === 'insert' || twoPt(ds, fl.pt) === 'insert') && o.x > fl.z0 && o.x < fl.z1 && o.y > fl.x0 && o.y < fl.x1);
      const ops = [...cupOps, ...pullOps.filter(o => !inOpen(o)), ...markOps.filter(o => !inOpen({ x: o.x1, y: o.y1 }) && !inOpen({ x: o.x2, y: o.y2 })), ...dinsOps.filter(o => !o.pts.some(q => inOpen(q))), ...edgeOp], inserts = {};
      lay.fields.forEach(fl => {
        const pk = { x: fl.z0, y: fl.x0, w: fl.z1 - fl.z0, h: fl.x1 - fl.x0 };
        if (!framed) { ops.push(...grooveOps(fl)); return; }
        if (seeThruPt(fl.pt) || fl.pt === 'insert') {
          const why = fl.pt === 'insert' ? 'panel opening' : fl.pt === 'open' ? 'open panel' : (INLAYS[fl.pt].bom.toLowerCase() + ' opening');
          // 0.64.280: a shaped opening is cut through on its outline (the bit inside it), its rabbet is the bit run round the outside.
          // A square see-through opening is a path too (so the CNC cuts it), unless the style's CNC Cutlist tool group cuts its openings.
          const asPath = fl.out || (fl.pt !== 'insert' && !ds.cncGroup), ofl = fl.out ? fl : { ...fl, out: [[fl.x0, fl.z0], [fl.x1, fl.z0], [fl.x1, fl.z1], [fl.x0, fl.z1]] };
          if (asPath) ops.push(shapePath(ofl, { side: 'right', through: true, depth: 0, face: 'front', why: why + (fl.out ? ' (' + cutShapeName(ds, fl).toLowerCase() + ')' : '') }));
          else ops.push({ type: 'cutout', ...pk, face: 'front', why });
          if (isInlay(fl.pt)) { ops.push(asPath ? shapePath(ofl, { side: 'left', through: false, depth: 0.375, face: 'back', why: 'glass rabbet' }) : { type: 'rabbet', ...pk, width: 0.375, depth: 0.375, face: 'back', why: 'glass rabbet' }); glassBom(fl); }
          if (fl.pt === 'insert') {
            // A separate panel dropped into a rabbet from the back, cut from the panel material.
            const two = ds.type === 'twopiece', rw = two ? +ds.recessW || 0.375 : 0.375, rd = two ? +ds.recessD || 0.375 : 0.375, gap = two ? +ds.panelGap || 0 : 0.0625;
            // 0.64.280: a shaped (arched) opening: the rabbet is the bit run round the outline and round it rw further out
            // (so any bit at least half the recess clears it), and the panel is cut to the outline grown by the recess.
            const grow = d => typeof offsetPath === 'function' ? offsetPath(fl.out.map(([x, z]) => ({ x, y: z })), -d, true).map(q => [r3(q.x), r3(q.y)]) : fl.out;
            if (fl.out) ops.push(shapePath(fl, { side: 'left', through: false, depth: rd, face: 'back', why: 'panel rabbet' }), shapePath({ out: grow(rw) }, { side: 'right', through: false, depth: rd, face: 'back', why: 'panel rabbet' }));
            else ops.push({ type: 'rabbet', ...pk, width: rw, depth: rd, face: 'back', why: 'panel rabbet' });
            const L = pk.w + 2 * rw - gap, Wd = pk.h + 2 * rw - gap, off = rw - gap / 2, pt = (mat(ds.panelMat) || dm).thick;
            const shapeOp = fl.out ? [{ type: 'path', closed: true, pocket: false, side: 'left', through: true, depth: 0, face: 'front', why: 'panel shape (' + cutShapeName(ds, fl).toLowerCase() + ')',
              pts: grow(off).map(([x, z]) => ({ x: r3(z - fl.z0 + off), y: r3(x - fl.x0 + off) })).reverse() }] : [];
            const ph = pullOps.filter(o => o.x > fl.z0 && o.x < fl.z1 && o.y > fl.x0 && o.y < fl.x1).map(o => ({ ...o, x: r3(o.x - fl.z0 + off), y: r3(o.y - fl.x0 + off), depth: pt }));
            // 0.64.688: a grill hole in this opening goes through the panel set in it
            const dh = dinsOps.filter(o => o.pts.every(q => q.x > fl.z0 && q.x < fl.z1 && q.y > fl.x0 && q.y < fl.x1)).map(o => ({ ...o, pts: o.pts.map(q => ({ x: r3(q.x - fl.z0 + off), y: r3(q.y - fl.x0 + off) })) }));
            const k = L.toFixed(3) + Wd.toFixed(3) + ph.map(o => o.x + ',' + o.y).join(';') + (fl.out ? JSON.stringify(shapeOp[0].pts) : '') + (dh.length ? JSON.stringify(dh) : '');
            (inserts[k] = inserts[k] || { L, Wd, ops: [...grooveOps({ x0: 0, z0: 0, x1: Wd, z1: L }), ...ph, ...shapeOp, ...dh], qty: 0 }).qty++;
          }
          return;
        }
        if (fl.out) ops.push(shapePath(fl, { pocket: true, side: 'right', through: false, depth: ds.pocketDepth, face: 'front', why: 'panel recess (' + cutShapeName(ds, fl).toLowerCase() + ')' }));
        else ops.push({ type: 'pocket', ...pk, depth: ds.pocketDepth, face: 'front', profile: ds.insideProfile, why: 'panel recess' });
        if (fl.pt === 'raised') ops.push({ type: 'profile', ...pk, inset: ds.raiseW, depth: ds.pocketDepth, face: 'front', tool: 'raised panel bit', why: 'raised panel' });
        ops.push(...grooveOps(fl, 0, 0, ds.pocketDepth));
      });
      if (framed) { const nIn = lay.fields.filter(fl => isInlay(fl.pt)).length; if (nIn) addB('Glass retainer clips', 8 * nIn); }
      const fp = part(label, dm, fh, fw, { kind: label === 'Drawer front' ? 'drawerFront' : 'door', ops });
      // 0.64.754: a grain-matched cabinet's fronts say their place on the one panel they are cut from (grainOrder).
      const go = gmOrd.indexOf(f); if (go >= 0) fp.comment = `Grain match ${c.grainMatch === 'h' ? 'horizontal' : 'vertical'}: ${go + 1} of ${gmOrd.length} ${c.grainMatch === 'h' ? 'left to right' : 'top down'}, cut in order from one panel`;
      // CNC Cutlist cuts the recess and edges of a made door with its own panel tool group.
      // 0.64.75: only when it shows its frame; a front too small for one is a slab and gets no frame cuts.
      if (ds.cncGroup && framed) fp.cncGroup = ds.cncGroup;
      Object.values(inserts).forEach(pn => part(label + (ds.type === 'twopiece' ? ' panel' : ' insert panel'), mat(ds.panelMat) || dm, pn.L, pn.Wd, { qty: pn.qty, kind: 'frame', ops: pn.ops }));
    }
  };

  // One front panel (the mini cabinets): doors and false fronts become V-grooved lines and shaker recesses on a single
  // glued-on panel, so no small fronts get cut. Drawers with boxes and corner faces still get their own fronts.
  // 0.64.298 (Ayden 2026-12-08: "we can do one piece doors if they are big enough"): 'auto' cuts each front on its own
  // when every one is at least p.minFront (4") both ways, the smallest part his CNC holds; else one front panel.
  const fSm = f => (f.type === 'door' || f.type === 'false') && Math.min(f.x1 - f.x0, f.z1 - f.z0) < (+p.minFront || 4);
  const onePc = !!p.onePieceFront && (p.onePieceFront !== 'auto' || fronts.some(fSm)) && fronts.some(f => f.type === 'door' || f.type === 'false') && !fronts.some(f => f.face);
  if (onePc) {
    const fl = fronts.filter(f => f.type === 'door' || f.type === 'false'), X0 = Math.min(...fl.map(f => f.x0)), X1 = Math.max(...fl.map(f => f.x1)), Z0 = Math.min(...fl.map(f => f.z0)), Z1 = Math.max(...fl.map(f => f.z1));
    const { ds } = frontStyle(c, fl[0]), dm = mat(ds.mat) || cm, g = p.frontGap, ops = [], seen = new Set();
    const line = (za, xa, zb, xb) => { const o = { type: 'groove', x1: r3(za - Z0), y1: r3(xa - X0), x2: r3(zb - Z0), y2: r3(xb - X0), width: g, depth: r3(g / 2), face: 'front', tool: '90° V-bit', why: 'front line' }, k = [o.x1, o.y1, o.x2, o.y2].join(); if (!seen.has(k)) { seen.add(k); ops.push(o); } };
    fl.forEach(f => {
      if (f.x1 < X1 - 1e-3) line(f.z0, f.x1 + g / 2, f.z1, f.x1 + g / 2);
      if (f.z0 > Z0 + 1e-3) line(f.z0 - g / 2, Math.max(X0, f.x0 - g), f.z0 - g / 2, Math.min(X1, f.x1 + g));
      const st = frontStyle(c, f);
      const pf = st.framed && st.ds.type === 'routed' && panelFieldPockets(st.ds, f.z1 - f.z0, f.x1 - f.x0, 0, st.ds.pocketDepth, 'front');
      if (pf) pf.forEach(o => ops.push({ ...o, x: r3(o.x + f.z0 - Z0), y: r3(o.y + f.x0 - X0) }));
      else if (st.framed && st.ds.type === 'routed') { const fr = st.ds.stile; ops.push({ type: 'pocket', x: r3(f.z0 - Z0 + fr), y: r3(f.x0 - X0 + fr), w: r3(f.z1 - f.z0 - 2 * fr), h: r3(f.x1 - f.x0 - 2 * fr), depth: st.ds.pocketDepth, face: 'front', why: 'panel recess' }); }
    });
    part('Front panel', dm, r3(Z1 - Z0), r3(X1 - X0), { kind: 'door', ops });
  }
  fronts.forEach(f => {
    if (onePc && (f.type === 'door' || f.type === 'false')) return;
    if (f.type === 'door') frontPart('Door', f);
    // 0.64.341: a front riding on another (linkFronts) is cut as what it looks like (a drawer or door front fastened on).
    else if (f.type === 'false') frontPart(f.fill === 'rail' ? 'Sink rail' : f.fill === 'stile' ? 'Sink stile' : f.ride !== undefined && f.was === 'drawer' ? 'Drawer front' : f.ride !== undefined && f.was === 'door' ? 'Door' : 'False front', f);
    else if (f.type === 'drawer') {
      frontPart(f.was === 'false' ? 'False front' : 'Drawer front', f);
      if (f.insIdx !== undefined) return;   // 0.64.341: on a waste bin or pull-out's frame (linkFronts): no box, no runners
      if (f.face) { if (!warn.some(w => w.startsWith('Drawers on a corner'))) warn.push('Drawers on a corner\'s angled faces get their fronts only; build the drawer boxes by hand.'); return; }
      if (!sl) { warn.push('No drawer slide in the hardware library.'); return; }
      const dm = mat(dmt.sides) || cm, dbm = mat(dmt.bottom) || bm, st = dm.thick;

      const nominal = nominalFor(sl, inD);
      if (!nominal) { warn.push(`No ${sl.name} length fits ${fmtLen(inD, 1)} inside depth.`); return; }
      // A face frame drawer fits between the rails of its opening.
      const ffOpen = !!(ffr && f.open && !blindCorner(c));
      const [z0, z1] = drawerSpan(c, p, f, Math.max(ffOpen ? f.open.z0 : isFinite(f.boxZ0) ? f.boxZ0 : f.z0, zIn0), Math.min(ffOpen ? f.open.z1 : boxTop(f), zIn1), t, rails);
      const boxBot = z0 + sl.bottomClearMM * MM;
      const bh = boxHeight(c, f, sl, z0, z1);
      if (bh < 2.5) { warn.push(`Drawer opening at ${fmtLen(f.z0, 1)} is too short for a drawer box.`); return; }
      // A blind corner's drawer runs beside the blind side, on a partition the height of its opening.
      const bwD = blindCorner(c) ? blindWidth(c) : 0;
      // 0.64.300 (cabinet build guard, 2026-12-08): the runner on the blind side screws to this partition, not to the
      // cabinet side far off behind the blind panel (a face frame blind corner drilled its 3 runner holes there).
      const bwPart = bwD && !bpC ? part('Drawer partition', cm, r3(z1 - z0), r3(inD), { kind: 'divider' }) : null;
      // Behind a face frame the drawer fits the frame's opening; spacers on the sides bring the runners out to it.
      const openW = ffOpen ? f.open.x1 - f.open.x0 : f.cell !== undefined ? (o => o.o1 - o.o0)(colOpening(c, f, t)) : bpC ? (bpC.o1 - bpC.o0 - (f.n > 1 ? f.n - 1 : 0) * t) / (f.n > 1 ? f.n : 1) : bwD ? W - t - bwD : f.n > 1 ? (inW - (f.n - 1) * t) / f.n : inW;
      const ffSp = ffOpen && f.n === 1 ? Math.max(ffr.ls, ffr.rs) - t : 0;
      const kk = f.cell !== undefined ? f.col : f.idx, pL = dParts.find(q => q.row === f.row && q.k === kk), pR = dParts.find(q => q.row === f.row && q.k === kk + 1);
      if (f.cell === undefined && f.n > 1 && f.idx === 0 && !dParts.some(q => q.row === f.row)) warn.push('Side-by-side drawers need a center divider. One is only made where a stretcher, shelf, top or bottom holds it.');
      const ow = openW - sl.widthDeductMM * MM, rec = sl.bottomRecessMM * MM, bdT = dbm.thick, bd = p.drawerBottomDado;
      const bx = drawerBoxBuild(dmt, st, bdT, bd, rec, nominal, ow, bh);
      const groove = len => ({ type: 'groove', x1: 0, y1: rec + bdT / 2, x2: len, y2: rec + bdT / 2, width: r3(bdT + gcB), depth: bx.gd, face: 'inside', why: 'drawer bottom' });
      // For 1/2" slides: the inside of the sides is cut back below the bottom, so the runner sees a thinner side. The box front
      // stays full thickness: the locking devices screw on there (Ayden).
      const trimOp = len => bx.trim > 0 ? [{ type: 'groove', x1: 0, y1: rec / 2, x2: len, y2: rec / 2, width: rec, depth: bx.trim, face: 'inside', why: 'trim for the runner' }] : [];
      const sideOps = [groove(nominal), ...trimOp(nominal)], backOps = bx.type ? [groove(ow - 2 * st)] : [], bottomOps = [];
      (sl.boxOps || []).forEach(o => {
        const op = { dia: o.dia * MM, depth: o.depth * MM, why: sl.name };
        if (o.part === 'side' && o.type === 'hbore') sideOps.push({ ...op, type: 'hbore', edge: (o.edge || 'rear') + ' end', x: o.edge === 'front' ? 0 : nominal, y: o.y * MM, inset: o.inset * MM });
        else if (o.part === 'side') sideOps.push({ ...op, type: 'bore', x: o.x * MM, y: o.y * MM, face: 'outside' });
        else if (o.part === 'back') backOps.push({ ...op, type: 'bore', x: o.x * MM, y: o.y * MM, face: 'back' });
        else if (o.part === 'bottom') bottomOps.push({ ...op, type: 'bore', x: o.x * MM, y: o.y * MM, face: 'bottom' }, { ...op, type: 'bore', x: o.x * MM, y: bx.botW - o.y * MM, face: 'bottom' });
      });
      // The side the runner sees: the trimmed thickness below the bottom on a box for thinner-side slides.
      const runSide = st - bx.trim;
      // 0.64.172: a side mount (sideThickMM 0, the HR MAX 303FU) fits any side thickness.
      if (+sl.sideThickMM > 0 && (bx.type === 'slide12' ? runSide - sl.sideThickMM * MM > 0.03 : Math.abs(st - sl.sideThickMM * MM) > 0.03) && !warn.some(w => w.startsWith('Drawer box material')))
        warn.push(bx.type === 'slide12' ? `Drawer box material is ${fmtLen(st, 1)}; trimmed to ${fmtLen(runSide, 1)} it is still thicker than the ${fmtLen(sl.sideThickMM * MM, 1)} sides ${sl.name} expects. Trim more in the drawer material template.`
          : `Drawer box material is ${fmtLen(st, 1)} but ${sl.name} expects ${fmtLen(sl.sideThickMM * MM, 1)} sides.`);
      // Buildable audit 2026-12-27: a side whose face holes are not the same turned end for end (the HR MAX
      // 303FU side mount's one bore 37 mm from the front) can't be one part cut twice: the right side is the left one
      // turned end for end, so its hole landed at the back. Such sides are cut as a left and a right, the right one's
      // x mirrored (drawn from its rear end, the way it is turned round to go on the right).
      if (drawerSideHanded(sideOps, nominal)) {
        part('Drawer side (L)', dm, nominal, bh, { kind: 'drawerBox', ops: sideOps });
        part('Drawer side (R)', dm, nominal, bh, { kind: 'drawerBox', ops: mirrorOpsX(sideOps, nominal) });
      } else part('Drawer side', dm, nominal, bh, { qty: 2, kind: 'drawerBox', ops: sideOps });
      part('Drawer box front', dm, ow - 2 * st, bh, { kind: 'drawerBox', ops: [groove(ow - 2 * st)] });
      const u = plumbNotch(c, f, ow, nominal, st);
      if (!u) {
        const bk = part('Drawer box back', dm, ow - 2 * st, bx.backH, { kind: 'drawerBox', ops: backOps });
        if (bx.notchH > 0) Object.assign(bk, notchedBack(ow - 2 * st, bx.backH, bx.notchW, bx.notchH));
        part('Drawer bottom', dbm, bx.botL, bx.botW, { kind: 'drawerBottom', ops: bottomOps });
      } else {
        // Plumbing drawer (plumbNotch): the back in two pieces, each keeping the runner's holes and notch at its end;
        // two inner sides from the inner back to the box back and the inner back hold the bottom in their grooves too.
        const BL = ow - 2 * st, lL = r3(u.a - st), rL = r3(ow - st - u.b), inS = r3(u.d - st), og = bx.gd, o0 = st - og;
        const bkL = part('Drawer box back', dm, lL, bx.backH, { kind: 'drawerBox', ops: [...backOps.filter(o => o.x === undefined || o.x < lL).map(o => ({ ...o, ...(o.type === 'groove' ? { x2: lL } : {}) }))] });
        const bkR = part('Drawer box back, right', dm, rL, bx.backH, { kind: 'drawerBox', ops: [...backOps.filter(o => o.x === undefined || o.x > BL - rL).map(o => o.type === 'groove' ? { ...o, x2: rL } : { ...o, x: r3(o.x - (BL - rL)) })] });
        bkL.uEnd = 'L'; bkR.uEnd = 'R';
        if (bx.notchH > 0) { Object.assign(bkL, notchedBackEnd(lL, bx.backH, bx.notchW, bx.notchH, 'L')); Object.assign(bkR, notchedBackEnd(rL, bx.backH, bx.notchW, bx.notchH, 'R')); }
        part('Plumbing notch side', dm, inS, bh, { qty: 2, kind: 'drawerBox', ops: [groove(inS)] });
        part('Plumbing notch back', dm, u.w, bh, { kind: 'drawerBox', ops: [groove(u.w)] });
        // The bottom with the notch cut out of its back edge, into the inner parts' grooves (CNC frame: x front to back, y left to right).
        const nx = r3(nominal - u.d + og - o0), ny0 = r3(u.a + og - o0), ny1 = r3(u.b - og - o0), r6 = v => Math.round(v * 1e6) / 1e6;
        const P = [[0, 0, 'L2'], [bx.botL, 0, 'W2'], [bx.botL, ny0, null], [nx, ny0, null], [nx, ny1, null], [bx.botL, ny1, 'W2'], [bx.botL, bx.botW, 'L1'], [0, bx.botW, 'W1']];
        const bo = part('Drawer bottom', dbm, bx.botL, bx.botW, { kind: 'drawerBottom', ops: bottomOps });
        Object.assign(bo, { outline: P.map(([x, y]) => ({ x: r6(x), y: r6(y) })), outlineEdges: P.map(q => q[2]), note: `Plumbing notch ${fmtLen(u.w, 1)} wide × ${fmtLen(u.d, 1)} deep` });
      }
      // 0.64.670 (Ayden 2026-12-22, Argyle double oven: "the drawer has trays ... the extra work for those parts not only
      // to build but to cut and edgeband"): shop-made tray dividers in a drawer (drawer insert, model traydiv) are cut like
      // the cabinet's tray dividers, front to back inside the box, as tall as the 3D draws them, in the drawer box's material
      // (drawerTrayMat, 0.64.704; was the cabinet's back sheet),
      // as many as drawerTrayN gives for their share of the box (two inserts in one drawer share it, as in woodIns3d).
      const dIns = (c.inserts || []).filter(it => it.type === 'drawerins' && it.row !== undefined && it.row !== '' && +it.row === f.row);
      dIns.forEach(it => { if (drawerInsModel(it) !== 'traydiv') return;
        const inW = (ow - 2 * st - 0.25) / dIns.length, n = drawerTrayN(inW) - 1, h = r3(bh - rec - bdT - 0.9), dd = r3(nominal - 2 * st - 0.25);
        if (n > 0 && h > 0.5) part('Drawer tray divider', drawerTrayMat(it, dm, dbm, warn), dd, h, { qty: n, kind: 'divider' }); });
      addB(slideBomName(sl, nominal), 1);
      addB(sl.bomExtra, 1);
      if (ffSp > 0.03) {
        if (false && Math.abs(ffSp - t) > 0.07 && !warn.some(w => w.startsWith('Drawer spacers'))) warn.push(`Drawer spacers need to be ${fmtLen(ffSp, 1)} thick to bring the runners out to the face frame; the box material is ${fmtLen(t, 1)}.`);
        part('Drawer slide spacer', cm, inD, 2.5, { qty: 2, kind: 'spacer', ops: (sl.cabHoles || []).filter(h => slideHoleY(sl, nominal, h) !== null).map(h => ({ type: 'bore', x: slideHoleY(sl, nominal, h), y: 1.25, dia: h.dia * MM, depth: h.depth * MM, face: 'inside', why: sl.name + ' runner' })) });
      } else (sl.cabHoles || []).forEach(h => {
        if (slideHoleY(sl, nominal, h) === null) return;
        const op = { type: 'bore', x: boxBot + h.z * MM, y: slideHoleY(sl, nominal, h) + iT, dia: h.dia * MM, depth: h.depth * MM, face: 'inside', why: sl.name + ' runner' };
        // Side by side: a runner on a partition goes on that partition's face, the cabinet side only gets the end drawers'.
        // A partition has runners on both faces at the same spots: keep each hole short enough that the two leave 1/8" between them.
        const pDep = Math.min(op.depth, Math.floor((t - 0.13) / 2 * 100) / 100);
        if ((pL || pR) && pDep < op.depth - 1e-6 && !warn.some(w => w.startsWith('Drawer partition'))) warn.push(`Drawer partition: runner holes are ${fmtLen(pDep, 1)} deep from each face so they don't meet. Use runner screws no longer than ${fmtLen(pDep, 1)} there.`);
        // A partition starts iT back on an inset cabinet, so its holes are measured from there.
        const bL = bwPart && cornerSide(c) === 'L', bR = bwPart && cornerSide(c) === 'R';
        if (pL) pL.ops.push({ ...op, depth: pDep, x: r3(op.x - pL.z0), y: iT ? r3(op.y - iT) : op.y, face: 'right' }); else if (bL) bwPart.ops.push({ ...op, x: r3(op.x - z0), face: 'right' }); else leftOps.push(op);
        if (pR) pR.ops.push({ ...op, depth: pDep, x: r3(op.x - pR.z0), y: iT ? r3(op.y - iT) : op.y, face: 'left' }); else if (bR) bwPart.ops.push({ ...op, x: r3(op.x - z0), face: 'left' }); else rightOps.push({ ...op });
      });
    }
  });

  // Interior: roll-outs take over their door opening, shelves use the rest.
  const lay = interiorLayout(c, p, fronts);
  const ins0 = c.inserts || [];
  lay.rollouts.forEach((ro, i) => {
    if (!sl || ro.designed) return;
    const nominal = nominalFor(sl, inD); if (!nominal) { if (!i) warn.push(`No ${sl.name} length fits behind the doors for roll-outs.`); return; }
    const dm = mat(dmt.sides) || cm, dbm = mat(dmt.bottom) || bm, st = dm.thick, bdT = dbm.thick, bd = p.drawerBottomDado, rec = sl.bottomRecessMM * MM;
    // 0.64.657: a roll-out on one side of the divider is as wide as that side; the hinge spacer only on the cabinet's side.
    const roSp = (ro.x0 <= lay.x0 + 1e-6 ? lay.spacer : 0) + (ro.x1 >= lay.x0 + lay.inW - 1e-6 ? lay.spacer : 0);
    const ow = (ro.x1 - ro.x0) - roSp - sl.widthDeductMM * MM, bh = ro.h;
    const bx = drawerBoxBuild(dmt, st, bdT, bd, rec, nominal, ow, bh);
    const groove = len => ({ type: 'groove', x1: 0, y1: rec + bdT / 2, x2: len, y2: rec + bdT / 2, width: r3(bdT + gcB), depth: bx.gd, face: 'inside', why: 'roll-out bottom' });
    const trimOp = len => bx.trim > 0 ? [{ type: 'groove', x1: 0, y1: rec / 2, x2: len, y2: rec / 2, width: rec, depth: bx.trim, face: 'inside', why: 'trim for the runner' }] : [];
    const tag = lay.rollouts.length > 1 ? ` ${i + 1}` : '', RO = ro.label || 'Roll-out';
    part(RO + ' side' + tag, dm, nominal, bh, { qty: 2, kind: 'drawerBox', ops: [groove(nominal), ...trimOp(nominal)] });
    part(RO + ' front' + tag, dm, ow - 2 * st, bh, { kind: 'drawerBox', ops: [groove(ow - 2 * st)] });
    const bk = part(RO + ' back' + tag, dm, ow - 2 * st, Math.max(0.5, bx.backH), { kind: 'drawerBox', ...(bx.type ? { ops: [groove(ow - 2 * st)] } : {}) });
    if (bx.notchH > 0) Object.assign(bk, notchedBack(ow - 2 * st, bk.W, bx.notchW, bx.notchH));
    part(RO + ' bottom' + tag, dbm, bx.botL, bx.botW, { kind: 'drawerBottom' });
    if (lay.spacer > 0) part(RO + ' spacer' + tag, cm, inD, 2.5, { qty: 2, kind: 'spacer', ops: (sl.cabHoles || []).filter(h => slideHoleY(sl, nominal, h) !== null).map(h => ({ type: 'bore', x: slideHoleY(sl, nominal, h), y: 1.25, dia: h.dia * MM, depth: h.depth * MM, face: 'inside', why: sl.name + ' runner' })) });
    addB(slideBomName(sl, nominal), 1);
    addB(sl.bomExtra, 1);
  });
  if (lay.divX !== null) part('Vertical divider', cm, lay.zIn1 - lay.zIn0, inD - 0.0625, { kind: 'divider' });
  // 0.64.388 (Ayden 2026-12-14: "the dividers need to have option that automatically adjust the cabinet they are in where
  // the dado groove adjust width size"; "we like using either 1/4 or 1/2"): tray dividers are 1/4 or 1/2 of the box's own
  // material (trayMat) and, when dadoed, stand in grooves cut in the bottom and the top (not a base's stretchers), each as
  // wide as the divider plus the groove room, at the dividers' even spacing across the opening. The divider runs into
  // each groove, the room short of its bottom; an end with no groove stops 1/2" short, as before. The grooves are cut once
  // the bottom and top are made (trayCuts, below).
  const trayCuts = [];
  lay.trays.forEach(tr => {
    if (tr.designed) return;
    const tms = trayMats(c, cm, bm), tm = trayMat(tms.cm, tms.bm, tr.thick, warn), dd = tr.dado && p.dadoDepth > 0 ? p.dadoDepth : 0;
    const atBot = dd > 0 && Math.abs(tr.z0 - lay.zIn0) < 2e-3, atTop = dd > 0 && Math.abs(tr.z1 - lay.zIn1) < 2e-3 && (c.construction || {}).top !== 'stretchers';
    const tp = part('Tray divider', tm, r3(tr.z1 - tr.z0 + (atBot ? dd - gcB : -0.5) + (atTop ? dd - gcB : -0.5)), inD - 1, { qty: tr.n, kind: 'divider' });
    if (tms.fin && tm.id !== cm.id && tm.id !== bm.id) tp.fin = true;
    if (atBot || atTop) trayCuts.push({ n: tr.n, w: r3((+tm.thick || tr.thick) + gcB), atBot, atTop });
    else if (tr.dado && dd > 0) warn.push('Tray dividers: no bottom or top at their opening to dado into, so they stand loose.');
  });
  lay.bom.forEach(n => addB(n, 1));
  const dpGuides = (typeof dpBuild === 'function' && dpBuild(c, part, addB, warn)) || {};
  // 0.64.395 (Ayden 2026-12-14, Argil (2) trash pull-outs at $0: "trash pullout hardware is the same undermount guides we
  // use same cost"): a waste bin pull-out runs on a pair of the cabinet's drawer guides, at the length its depth takes,
  // with their locking devices, listed and priced like a drawer's. So does any designed pull-out whose Mozaik parts list
  // its guides (Undermount Guide L and R = one pair, dpBuild).
  if (sl) [...new Set([...lay.bins, ...lay.pulls].map(bn => bn.ins).concat(Object.keys(dpGuides).map(Number)))].forEach(k => {
    // 0.64.503 (Covered Bridge #103 spice pull-out): a pull-out a front rides on (linkFronts) slides on the cabinet's guides
    // like a bin, even when its Mozaik parts don't list them (the _PAC Spice 563H pull-outs don't).
    const rides = (lay.pulls || []).some(q => q.ins === k && q.rideF !== undefined);
    const g = dpGuides[k], it = ins0[k] || {}; if (!g && it.type !== 'trash' && !rides) return;
    const nominal = nominalFor(sl, inD), pairs = g ? Math.max(1, Math.ceil(g / 2)) : 1;
    if (!nominal) { warn.push(`No ${sl.name} length fits ${lbl}'s depth for its ${it.type === 'trash' ? 'waste bin' : 'pull-out'}.`); return; }
    addB(slideBomName(sl, nominal), pairs); addB(sl.bomExtra, pairs);
  });

  // Shelf pins over the door openings that have no roll-outs
  let shelves = falseOn(c) ? 0 : lay.perRow ? lay.perRow.reduce((a, r) => a + r.k, 0) : Math.max(0, p.shelfCount | 0);
  const zones = lay.perRow ? lay.perRow.filter(r => r.k).map(r => r.z) : lay.shelfZones;
  if (shelves && !zones.length) { if (!lay.colZones.length && !lay.inner) warn.push(lay.zones.length ? 'Inserts fill the door opening, so adjustable shelves were skipped.' : 'Shelves are set but this cabinet has no door opening. Shelves skipped.'); shelves = 0; }
  if (lay.divX !== null && ([...lay.rollouts, ...lay.bins].some(q => !q.side) || lay.lazy.length)) warn.push('The divider runs through the roll-outs or pull-out. Remove one of them, or check the sizes by hand.');
  if (shelves && pin) {
    const pitch = pin.pitchMM * MM, ys = [iT + pin.pinSetbackMM * MM, iT + inD - pin.pinSetbackMM * MM], divOps = [];
    // Line bore drills the whole opening on the pin pitch; a set drills a few holes (5 to start) centered on each shelf.
    // 0.64.19: the holes go where the shelves are drawn (shelfWants / pinHoleZs, the same rule as shelfHeights).
    const wants = shelfWants(lay, shelves);
    zones.forEach(zn => {
      const [a, b] = zn, mine = wants.filter(w => w.zone === zn).map(w => w.z);
      if (!mine.length && p.shelfDrill !== 'line') return;
      for (const z of pinHoleZs(p, pin, a, b, mine)) {
        ys.forEach(y => {
          // 0.64.185: a pin that would land under a hinge plate is left out on both sides, so the shelf never sits on three pins.
          const clash = ops => ops.some(o => o.why !== 'shelf pin' && o.type === 'bore' && Math.hypot(o.x - z, o.y - y) < 12 * MM)
            || plateZones.some(pz => pz.ops === ops && z > pz.z0 && z < pz.z1 && y > pz.y0 && y < pz.y1);
          if (!clash(leftOps) && !clash(rightOps)) [leftOps, rightOps].forEach(ops => ops.push({ type: 'bore', x: z, y, dia: pin.pinDiaMM * MM, depth: pin.pinDepthMM * MM, face: 'inside', why: 'shelf pin' }));
          if (lay.divX !== null) ['left', 'right'].forEach(face => divOps.push({ type: 'bore', x: z - lay.zIn0, y: iT ? r3(y - iT) : y, dia: pin.pinDiaMM * MM, depth: Math.min(pin.pinDepthMM * MM, t * 0.4), face, why: 'shelf pin' }));
        });
      }
    });
    if (lay.divX !== null) {
      parts.find(q => q.name === 'Vertical divider' && q.cabId === c.id).ops.push(...divOps);
      const wl = lay.divX - t / 2 - t - 0.0625 - (pk ? pk.wL : 0), wr = W - t - (lay.divX + t / 2) - 0.0625 - (pk ? pk.wR : 0);
      part('Adjustable shelf (left)', sm, wl, inD - p.shelfFrontSetback, { qty: shelves, kind: 'shelf', adj: true });
      part('Adjustable shelf (right)', sm, wr, inD - p.shelfFrontSetback, { qty: shelves, kind: 'shelf', adj: true });
      addB(pin.name, 8 * shelves);
    } else {
      part('Adjustable shelf', sm, (bpC ? bpC.o1 - bpC.o0 : lay.inW) - 0.0625, inD - p.shelfFrontSetback, { qty: shelves, kind: 'shelf', adj: true });
      addB(pin.name, 4 * shelves);
    }
  }

  // 0.63.0: adjustable shelves in side-by-side sections: each its own width, pins in the side or partition on each side.
  if (pin && lay.colZones.length) {
    const pitch = pin.pitchMM * MM, ys = [iT + pin.pinSetbackMM * MM, iT + inD - pin.pinSetbackMM * MM], L = faceLetters(c);
    lay.colZones.filter(zn => zn.k > 0).forEach(zn => {
      const [a, b] = zn, k = zn.k, zs = pinHoleZs(p, pin, a, b, colWants(zn));
      const pl = dParts.find(q => q.cols && q.row === zn.row && q.k === zn.col), pr = dParts.find(q => q.cols && q.row === zn.row && q.k === zn.col + 1);
      const sides = [[pl, leftOps, 'right'], [pr, rightOps, 'left']];
      zs.forEach(z => ys.forEach(ys0 => sides.forEach(([pp, so, face]) => {
        const ops = pp ? pp.ops : so, x = pp ? r3(z - pp.z0) : z, y = pp && iT ? r3(ys0 - iT) : ys0;
        const clash = ops.some(o => o.why !== 'shelf pin' && o.type === 'bore' && Math.hypot(o.x - x, o.y - y) < 12 * MM) || plateZones.some(pz => pz.ops === ops && x > pz.z0 && x < pz.z1 && y > pz.y0 && y < pz.y1);
        if (!clash) ops.push({ type: 'bore', x, y, dia: pin.pinDiaMM * MM, depth: pp ? Math.min(pin.pinDepthMM * MM, t * 0.4) : pin.pinDepthMM * MM, face: pp ? face : 'inside', why: 'shelf pin' });
      })));
      part(`Adjustable shelf (${L[zn.cell] || zn.cell})`, sm, r3(zn.x1 - zn.x0 - 0.0625), inD - p.shelfFrontSetback, { qty: k, kind: 'shelf', adj: true });
      addB(pin.name, 4 * k);
    });
  }

  // 0.63.74: openings split inside (intsplit.js): their partitions, fixed shelves and adjustable shelves, pins included.
  const inB = lay.inner && typeof innerParts === 'function' ? innerParts(c, { part, p, t, cm, sm, inD, lay, leftOps, rightOps, pin, plateZones, addB, warn }) : null;
  // Pocket panels: one each side a door slides into, front to back between the bottom and the top (or as high as the
  // doors reach). The shelves rest on them, so that side's shelf pins move onto the panel's inside face.
  if (pk) [pk.L, pk.R].filter(Boolean).forEach(s => {
    const from = s.side === 'L' ? leftOps : rightOps, face = s.side === 'L' ? 'right' : 'left';
    const pins = []; for (let i = from.length - 1; i >= 0; i--) if (from[i].why === 'shelf pin' && from[i].x >= s.z0 && from[i].x <= s.z1) pins.unshift(...from.splice(i, 1));
    const pp = part(`Pocket panel (${s.side === 'L' ? 'left' : 'right'})`, cm, r3(s.z1 - s.z0), r3(inD - 0.0625), { kind: 'divider', ops: pins.map(o => ({ ...o, x: r3(o.x - s.z0), face })) });
    pp.pocket = s.side;
  });

  // Carcass
  // On feet the sides start at the top of the legs, so their machining moves down by the leg height.
  const feet = onFeet(c, p), sh = feet ? tk : 0, down = o => { const q = { ...o }; ['x', 'x1', 'x2'].forEach(k => { if (typeof q[k] === 'number') q[k] = r3(q[k] - sh); }); return q; };
  // The back dado runs the full length of each side, out both ends (Ayden 2026-11-09: a stopped groove ended short, as
  // the CNC stops a bit radius before an end inside the part and leaves it round, so the back's corners did not go in).
  // Room in every groove and dado (Ayden 2026-11-10: a little slop, or a slightly thick sheet won't go in): the groove is
  // gc wider than the panel, and the panel stops gc short of the groove's bottom.
  const gc = gcB, gReach = Math.max(0, p.dadoDepth - gc);
  const apZ = apronStretcherZ(c, p, t), apH = sinkApronH(c, p), rsAt = rearStretcherAt(p, D, backY, bt), rsA0 = rsAt ? rsAt.y0 : r3(backY - p.stretcherWidth);
  const backGroove = { type: 'groove', x1: sh, y1: backY + bt / 2, x2: H, y2: backY + bt / 2, width: r3(bt + gc), depth: p.dadoDepth, face: 'inside', why: 'back dado' };
  const toe = tk && !feet ? [{ type: 'notch', x: 0, y: 0, w: tk, h: p.toeKickSetback, why: 'toe kick' }] : [];
  // No dado (depth 0, the dollhouse set): the back is glued in between the sides, top and bottom.
  const grooves = p.dadoDepth > 0 ? [backGroove] : [];
  // Pin holes (the dollhouse set): through both sides at set heights (p.pinZ, up from the cabinet bottom; a tall cabinet has
  // the base heights low and the wall heights high), 1/4 and 3/4 of the depth, so cabinets side by side pin together with
  // rod, and an applied end panel's matching blind holes pin it onto an exposed side.
  const pinD = +p.pinHoles || 0, pinSpots = [];
  if (pinD > 0) (Array.isArray(p.pinZ) && p.pinZ.length ? p.pinZ : [tk + (H - tk) * 0.25, tk + (H - tk) * 0.75]).filter(z => z > tk + t && z < H - t)
    .forEach(z => [0.25, 0.75].forEach(fy => pinSpots.push({ z: r3(z), y: r3(Math.min(D * fy, backY - (+p.miniTabs > 0 ? 0.5 : pinD))) })));
  const pinOps = pinSpots.map(q => ({ type: 'bore', x: q.z, y: q.y, dia: pinD, depth: t, through: true, face: 'inside', why: 'pin hole' }));
  // 0.64.298 (Ayden 2026-12-08: "a way for the cabinets to lock together maybe with like a tiny magnet hole"): a magnet
  // hole right through each side at each pin height, halfway between the two pins. The magnet is epoxied in flush with
  // the outside face (a steel bar laid on the face pulls it flush while the glue sets), so the hole's depth never matters
  // and the inside needn't be reached. Poles: on a right side the lower magnet of each pair shows N, the upper S; a left
  // side is the other way round, so any cabinet joins any other (a pantry's heights match the bases' and uppers').
  const magD = +p.magnetD || 0, magSpots = [];
  if (magD > 0 && pinSpots.length) [...new Set(pinSpots.map(q => q.z))].forEach((z, i) => { const ys = pinSpots.filter(q => q.z === z).map(q => q.y);
    magSpots.push({ z, y: r3((Math.min(...ys) + Math.max(...ys)) / 2), i }); });
  const magHole = typeof miniRoundHole === 'function' ? (x, y, depth, face, why) => miniRoundHole(x, y, r3(magD + 0.0156), depth, face, why) : null;
  const pole = (i, rightLike) => (i % 2 === 0) === rightLike ? 'N' : 'S';
  const magOps = right => magHole ? magSpots.map(q => magHole(q.z, q.y, 0, 'inside', `magnet (${pole(q.i, right)} out)`)) : [];
  // Blind corner: what the opening's blind-side wall carries (plates of doors hinged there, runners, shelf pins) goes on the
  // inside panel, one piece between each pair of the bottom, drawer stretchers and the top.
  const bpPieces = [];
  if (bpC) {
    blindPieces(c, p, t, rails).forEach(q => bpPieces.push({ ...q, ops: [] }));
    const from = bpC.side === 'L' ? leftOps : rightOps, face = bpC.side === 'L' ? 'right' : 'left';
    from.splice(0).forEach(o => { const z = o.x ?? o.x1, q = bpPieces.find(b => z >= b.z0 - 1e-6 && z <= b.z1 + 1e-6);
      // 0.64.196: frameless inset, the inside panel's front is the fronts' thickness back (iT), like a partition.
      const yb = iT ? { ...(typeof o.y === 'number' ? { y: r3(o.y - iT) } : {}), ...(typeof o.y1 === 'number' ? { y1: r3(o.y1 - iT), y2: r3(o.y2 - iT) } : {}) } : {};
      if (q) q.ops.push({ ...o, ...(typeof o.x === 'number' ? { x: r3(o.x - q.z0) } : {}), ...(typeof o.x1 === 'number' ? { x1: r3(o.x1 - q.z0), x2: r3(o.x2 - q.z0) } : {}), ...yb, face }); });
    // The shelves rest on the inside panel there too.
    pinOps.forEach(o => { const q = bpPieces.find(b => o.x >= b.z0 + 0.5 && o.x <= b.z1 - 0.5); if (q) q.ops.push({ ...o, x: r3(o.x - q.z0), ...(iT ? { y: r3(o.y - iT) } : {}), face }); });
  }
  const pinL = bpC && bpC.side === 'L' ? [] : [...pinOps, ...magOps(false)], pinR = bpC && bpC.side === 'R' ? [] : [...pinOps, ...magOps(true)];
  part('Left side', cm, H - sh, D, { kind: 'side', ops: [...grooves, ...toe, ...leftOps, ...pinL].map(down) });
  part('Right side', cm, H - sh, D, { kind: 'side', ops: [...grooves, ...toe, ...rightOps, ...pinR.map(o => ({ ...o }))].map(down) });
  const panelGroove = { type: 'groove', x1: 0, y1: backY + bt / 2, x2: inW, y2: backY + bt / 2, width: r3(bt + gc), depth: p.dadoDepth, face: 'inside', why: 'back dado' };
  part('Bottom', cm, inW, D, { kind: 'topbot', ops: p.dadoDepth > 0 ? [panelGroove] : [] });
  if ((c.construction || {}).top === 'stretchers') {
    // The apron's face shows between the false front and the doors, so it follows the cabinet's finish like a finished
    // end (cut from the finish sheet below when that is the box's thickness; Ayden 2026-12-16 "follows color rules of the
    // cab finish").
    if (apH) { const q = part('Sink apron', cm, inW, apH, { kind: 'stretcher' }); q.jy = r3(t / 2 + iT); q.finEnd = true; }
    else part('Front stretcher', cm, inW, p.stretcherWidth, { kind: 'stretcher' });
    if (!apH) part('Rear stretcher', cm, inW, p.stretcherWidth, { kind: 'rearStretcher', ops: rsAt && p.dadoDepth > 0 ? [{ ...panelGroove, y1: rsAt.groove, y2: rsAt.groove }] : [] });
  } else part('Top', cm, inW, D, { kind: 'topbot', ops: p.dadoDepth > 0 ? [{ ...panelGroove }] : [] });
  // Tray divider dados (see trayCuts above): across the bottom's and top's inside face, from where the dividers start at the
  // front to the back, centred on each divider (measured from the inside of the left side).
  trayCuts.forEach(tc => {
    const xs = Array.from({ length: tc.n }, (_, i) => r3((W - 2 * t) * (i + 1) / (tc.n + 1)));
    [[tc.atBot, 'Bottom'], [tc.atTop, 'Top']].forEach(([on, nm]) => { const pt = on && parts.find(q => q.cabId === c.id && q.name === nm);
      if (pt) pt.ops = [...(pt.ops || []), ...xs.map(x => ({ type: 'groove', x1: x, y1: r3(iT + 1), x2: x, y2: r3(backY), width: tc.w, depth: p.dadoDepth, face: 'inside', why: 'tray divider dado' }))]; });
  });
  // Drawer stretchers (caseRails): flat, the top stretcher's width deep, at the front, joined into the sides like it.
  // Door stretchers (0.63.69) stop the doors at a split between door rows in a base; same part, own name.
  rails.stretchers.forEach(q => { const grp = rails.stretchers.filter(s => !s.door === !q.door), n = grp.indexOf(q);
    q.pt = part((q.door ? 'Door stretcher' : 'Drawer stretcher') + (grp.length > 1 ? ' ' + (n + 1) : ''), cm, inW, p.stretcherWidth, { kind: 'stretcher' }); });
  // Full height (sink base): from in the bottom's groove up to the top of the sides, the groove's room short of it.
  part('Back', bm, backFullHeight(c, p) ? r3(H - gc - zIn0 + gReach) : r3((zIn1 - zIn0) + 2 * gReach), r3(inW + 2 * gReach), { kind: 'back' });
  if (tk && p.toeSkin !== 'off') {
    // 0.64.458: mitered to its angled neighbour's skin (toeEnds): cut at the long point, the miter noted for the saw.
    const te = toeEnds(c), q = part(feet ? 'Toe skin' : 'Toe kick', tkm, te ? r3(Math.max(te.f1, te.b1) - Math.min(te.f0, te.b0)) : W, tk, { kind: 'toekick' });
    if (te) q.note = [[te.a0, 'left'], [te.a1, 'right']].filter(([a]) => a > 0.05).map(([a, s]) => `Miter ${+a.toFixed(1)}° on the ${s} end`).join(', ');
    const ta = toeArchOf(c, p); if (ta) q.note = [q.note, `Arched bottom edge: rises ${fmtLen(ta.rise)} between ${fmtLen(ta.foot)} feet at each end`].filter(Boolean).join(', ');
  }
  // Ladder base (2026-11-09; its two settings are not in SHOP_PARAMS so older jobs export byte for byte the same): a box built under the cabinet, the toe kick height tall. Front and back rails run the full
  // width, rungs fit between them at each end and at most ladderGap apart. The front sits behind the toe skin (or at the
  // setback when the skin is off), the back is flush with the cabinet back. Cut from the cabinet material unless one is set.
  if (onLadder(c, p) && tk) {
    if (angledCorner(c)) warn.push('The ladder base is not drawn for angled corner cabinets yet. Build it by hand or use legs.');
    else {
      const lm = mat(p.ladderMat) || cm, lt = lm.thick, yf = r3(toeSb(c, p) + (p.toeSkin !== 'off' ? tkm.thick : 0)), dep = r3(D - yf);
      const gap = +p.ladderGap > 0 ? +p.ladderGap : 24, n = Math.max(2, Math.ceil((W - lt) / gap - 1e-6) + 1);
      if (hasCabShape(c)) warn.push('This cabinet has a shape; the ladder base is cut square to its width and depth. Check it.');
      part('Ladder front rail', lm, W, tk, { kind: 'ladder' });
      part('Ladder back rail', lm, W, tk, { kind: 'ladder' });
      part('Ladder rung', lm, r3(dep - 2 * lt), tk, { kind: 'ladder', qty: n });
    }
  }
  // Face frame parts stay off the cut list for now (Ayden, 2026-11-03); ffParts in faceframe.js builds them when wanted.
  // A front, side or top shape cuts the box panels to it.
  const shBox = hasCabShape(c) ? applyCabShape(c, parts, { p, t, bt, tk, sh, D, dd: Math.max(0, p.dadoDepth - Math.max(0, +(p.grooveClear ?? 0.03125) || 0)), warn }) : null;
  if ((cabTopShape(c) || {}).edges && typeof edgeParts === 'function') edgeParts(c, parts, { t, bt, sh, warn }, part, cm);
  if (isCorner(c)) cornerParts(c, parts, { p, t, bt, tk, feet: onFeet(c, p), part, cm, sm, warn, addB, ptT });
  // Legs press into holes on the underside of the bottom (the flip side on the CNC), laid out from the leg's insets.
  if (onLegs(c, p)) {
    const leg = hw(roomSet('leg')) || S.hardware.find(h => h.feet), bot = parts.find(q => q.cabId === c.id && q.name === 'Bottom');
    let n = feetCount(c, p);
    if (leg && leg.kind === 'leg' && bot && angledCorner(c)) {
      // A corner gets a leg in from each corner of its footprint (ops measured from the bottom's front edge).
      const spots = cornerLegSpots(c, p), pat = (leg.holesMM || []).length ? leg.holesMM : [{ x: 0, y: 0 }];
      spots.forEach(q => pat.forEach(o => { const dx = (+o.x || 0) * MM * (q.x > W / 2 ? -1 : 1), dy = (+o.y || 0) * MM;
        bot.ops.push({ type: 'bore', x: r3(q.x + dx - t), y: r3(D - q.y + dy), dia: +leg.holeDia, depth: Math.min(+leg.holeDepth, t - 0.0625), face: 'outside', why: leg.name, leg: true }); }));
      n = spots.length;
    } else if (leg && leg.kind === 'leg' && bot) {
      const { xs, ys } = legLayout(c, p, leg, D);
      // A leg with a screw pattern (holesMM, offsets from its centre) gets each screw marked; the pattern's x offset
      // points toward the middle of the cabinet, so legs on the right half mirror it.
      const pat = (leg.holesMM || []).length ? leg.holesMM : [{ x: 0, y: 0 }];
      xs.forEach(x => ys.forEach(y => pat.forEach(o => { const dx = (+o.x || 0) * MM * (x > W / 2 ? -1 : 1), dy = (+o.y || 0) * MM;
        bot.ops.push({ type: 'bore', x: r3(x + dx - t), y: r3(y + dy), dia: +leg.holeDia, depth: Math.min(+leg.holeDepth, t - 0.0625), face: 'outside', why: leg.name, leg: true }); })));
      n = xs.length * ys.length;
    }
    // A cabinet too small for its legs (a mini on feet): the screw holes would run off the bottom or into each other.
    if (bot) { const lo = bot.ops.filter(o => o.leg), off = lo.some(o => o.x - o.dia / 2 < 0 || o.x + o.dia / 2 > bot.L || o.y - o.dia / 2 < 0 || o.y + o.dia / 2 > bot.W)
        || lo.some((o, i) => lo.some((q, j) => j > i && Math.hypot(o.x - q.x, o.y - q.y) < (o.dia + q.dia) / 2 + 0.0625));
      if (off) { bot.ops = bot.ops.filter(o => !o.leg); warn.push(`${lbl} is too small for its legs: their holes would run off the bottom or into each other, so none are drilled. Pick a different base.`); } }
    addB(leg ? leg.name : `Cabinet leveler leg ${fmtLen(tk, 1)}`, n); if (p.toeSkin !== 'off') addB('Toe skin clip', Math.ceil(n / 2));
  }

  // Joinery from the joint templates: the finished-end template on exposed ends, the unfinished one elsewhere.
  const spots = (loc, a, b) => {
    loc = loc || JOINT_LOC; const f = a + (+loc.front || 0), e = b - (+loc.back || 0);
    if (e <= f + 0.01) return [(a + b) / 2];
    // A set count spreads that many holes evenly between the insets (one goes in the middle).
    if (loc.mode === 'count') { const k = Math.max(1, +(loc.count ?? 3) | 0 || 1); return k === 1 ? [r3((f + e) / 2)] : Array.from({ length: k }, (_, i) => r3(f + (e - f) * i / (k - 1))); }
    const n = +loc.maxGap > 0 ? Math.max(1, Math.ceil((e - f) / +loc.maxGap - 1e-6)) : 1;
    return Array.from({ length: n + 1 }, (_, i) => r3(f + (e - f) * i / n));
  };
  // J1-J6: each joint type has its own spots (joints2.js), and the fastener kind decides the machining.
  const jx = { t, addB, spread: spots, a: undefined, b: undefined, warn, cat: c.cat, gc: gcB };
  const jFor = end => { const J = hw(cabSet(c, endFinished(c, end) ? 'jointF' : 'jointU')); return J && J.kind === 'joint' ? J : null; };
  const sideP = { L: parts.find(q => q.cabId === c.id && q.name === 'Left side'), R: parts.find(q => q.cabId === c.id && q.name === 'Right side') };
  ['L', 'R'].forEach(end => {
    const fin = endFinished(c, end), J = jFor(end);
    if (J && J.applies && sideP[end] && (!J.applies[fin ? 'fin' : 'unfin'] || J.applies[c.cat] === false)) warn.push(`${J.name} is not set for ${fin ? 'finished' : 'unfinished'} ends of ${c.cat.toLowerCase()} cabinets (${end === 'L' ? 'left' : 'right'} end). Check the joint template.`);
    if (fin && sideP[end]) sideP[end].finEnd = true;
  });
  // Joins a panel into both sides. Horizontal panels (fx = height of their center) run front to back from a to b;
  // vertical ones (zr = [z0, z1]) sit at the back, in front of the back panel.
  const joinSides = (type, pt, fx, zr0, a0 = 0, b0 = backY, only) => ['L', 'R'].filter(e => !only || e === only).forEach(end => {
    // A blind corner's fixed shelf stops at the inside panel, so its blind end is fastened into that (flush at the front).
    const bq = type === 'shelf' && !zr0 && bpC && end === bpC.side ? bpPieces.find(q => q.pt && fx > q.z0 && fx < q.z1) : null;
    const J = jFor(end), sp = bq ? bq.pt : sideP[end]; if (!J || !sp || !pt) return;
    // A shaped cabinet (and a 45° or 90° corner) joins only where the panel and the side really meet (cabShapeMeet).
    const sm = shBox && !bq ? cabShapeMeet(shBox, pt, sp, end, fx, zr0, a0, b0, pt.jy ?? backY - t / 2) : null; if (shBox && !bq && !sm) return;
    const a = sm ? sm.a : a0, b = sm ? sm.b : b0, zr = sm ? sm.zr : zr0, m0 = sm ? sm.m0 : a0;
    // A side that is not the full depth (the open end of a 45° or 90° corner) starts that much further back:
    // its holes are measured from its own front edge, the panel's from the cabinet front.
    const off = sm ? sm.off : bq || sp.outline ? 0 : Math.max(0, r3(D - sp.W));
    const fem = [], label = `${J.name} (${pt.name.toLowerCase()})`;
    let pairs;
    if (zr) pairs = jtSpots(J, type, zr[0], zr[1], spots, t).map(z => ({ x: z, y: r3((pt.jy ?? backY - t / 2) - off), m: r3(zr0[1] - z) }));
    // m runs along the panel's own edge, from its front (a rear stretcher starts well back of the cabinet front).
    else pairs = jtSpots(J, type, Math.max(a, off), b, spots, t).map(y => ({ x: fx, y: r3(y - off), m: r3(y - m0) }));
    jx.a = zr ? undefined : a; jx.b = zr ? undefined : b; jx.zr = zr || undefined; jx.type = type; jx.side = sp; jx.off = off; jx.zs = bq ? [bq.z0, bq.z1] : [sh, H];
    jtFasten(J, fem, pt, end === 'L' ? 0 : r3(pt.L), end === 'L' ? 'W1' : 'W2', pairs, label, jx);
    sp.ops.push(...fem.map(bq ? o => { const q = { ...o, face: bpC.side === 'L' ? 'right' : 'left' }; ['x', 'x1', 'x2'].forEach(k => { if (typeof q[k] === 'number') q[k] = r3(q[k] - bq.z0); }); return q; } : down));
  });
  [['Bottom', 'bottom', zIn0 - t / 2, 0, backY], ['Top', 'top', zIn1 + t / 2, 0, backY], ['Front stretcher', 'stretcher', apZ !== null ? apZ : zIn1 + t / 2, apZ !== null ? iT : 0, (apZ !== null ? iT : 0) + p.stretcherWidth], ['Rear stretcher', 'stretcher', zIn1 + t / 2, rsA0, backY]]
    .forEach(([name, type, fx, a, b]) => { const pt = parts.find(q => q.cabId === c.id && q.name === name); if (pt) joinSides(type, pt, fx, null, a, b); });
  rails.stretchers.forEach(q => joinSides('stretcher', q.pt, q.z, null, iT, iT + p.stretcherWidth));
  { const ap = parts.find(q => q.cabId === c.id && q.name === 'Sink apron'); if (ap) joinSides('nailer', ap, null, [r3(zIn1 + t - ap.W), r3(zIn1 + t)]); }
  // Drawer partitions: fastened through what is under and over them, like the vertical divider into the bottom and top.
  // 0.63.0: the partitions behind side-by-side sections are named Partition (Mozaik's name), the drawer ones as before.
  const dpN = dParts.filter(q => !q.cols), cpN = dParts.filter(q => q.cols), colJoins = [];
  [...dParts.map(q => q.cols ? { ...q, name: 'Partition' + (cpN.length > 1 ? ' ' + (cpN.indexOf(q) + 1) : '') } : { ...q, name: 'Drawer partition' + (dpN.length > 1 ? ' ' + (dpN.indexOf(q) + 1) : '') }),
   ...bpPieces.map((q, i) => ({ ...q, blindUp: i > 0, name: 'Blind corner inside panel' + (bpPieces.length > 1 ? (i ? ' (upper)' : ' (lower)') : '') }))].forEach(q => {
    const pt = part(q.name, cm, r3(q.z1 - q.z0), r3(inD - 0.0625), { kind: 'divider', ops: q.ops }), src = bpPieces.find(b => b.ops === q.ops); if (src) src.pt = pt;
    const J = hw(cabSet(c, 'jointU')); if (!J || J.kind !== 'joint') return;
    const mine = n => parts.find(z => z.cabId === c.id && z.name === n), rs = rails.stretchers.find(s => Math.abs(s.z + t / 2 - q.z0) < 1e-3), sh = rails.shelves.find(s => Math.abs(s.z - t / 2 - q.z1) < 1e-3), rsA = rails.stretchers.find(s => Math.abs(s.z - t / 2 - q.z1) < 1e-3);
    const shelfPt = s => s && parts.find(z => z.cabId === c.id && z.name === `Fixed shelf ${s.row + 1}`);
    // [host part, the partition edge (top or bottom), where it touches front to back]
    // A blind corner's upper inside panel stands on the drawer stretcher the lower one is fastened up into (one hole can't hold both).
    const shB = q.cols && rails.shelves.find(s => Math.abs(s.z + t / 2 - q.z0) < 1e-3);
    // [host, at top, where the host runs front to back from the box front]; the partition starts iT back (inset).
    const below = rs ? (q.blindUp ? [] : [[rs.pt, 0, iT, iT + p.stretcherWidth]]) : shB ? [[shelfPt(shB), 0, iT, iT + pt.W]] : [[mine('Bottom'), 0, 0, iT + pt.W]];
    const top = mine('Top'), above = rsA ? [[rsA.pt, 1, iT, iT + p.stretcherWidth]] : sh ? [[shelfPt(sh), 1, iT, iT + pt.W]] : top ? [[top, 1, 0, iT + pt.W]] : [[mine('Front stretcher'), 1, 0, p.stretcherWidth], [mine('Rear stretcher'), 1, rsA0, backY]];
    const fasten = ([host, atTop, a, b], shelf) => {
      if (!host) return;
      const fem = []; jx.a = a; jx.b = b; jx.type = 'divider'; jx.side = null; jx.off = 0; jx.zr = undefined;
      jtFasten(J, fem, pt, atTop ? r3(pt.L) : 0, atTop ? 'W2' : 'W1', jtSpots(J, 'divider', Math.max(a, iT), Math.min(b, iT + pt.W), spots, t).map(y => ({ x: r3(q.x + t / 2 - t), y: r3(y - a), m: iT ? r3(y - iT) : y })), `${J.name} (${q.name.replace(/ \d+$| \((upper|lower)\)$/, '').toLowerCase()})`, jx);
      // A partition standing on a drawer stretcher meets its top face; 'inside' is the stretcher's underside. Blind holes
      // (dowels) have to start there, so the whole joint goes on the top face (a through hole is the same from either side).
      // 0.63.0: a fixed shelf takes the joint on the face the partition meets: its top under it, its underside over it.
      if (shelf) return host.ops.push(...jtShift(host, fem.map(o => ({ ...o, face: atTop ? 'bottom' : 'top' }))));
      host.ops.push(...jtShift(host, !atTop && rs && host === rs.pt && fem.some(o => o.type === 'bore' && !o.through) ? fem.map(o => ({ ...o, face: 'top' })) : fem));
    };
    // The fixed shelves are made later (qBuildExtras): a side-by-side partition fastens to them once they are there.
    if (q.cols) {
      const now = [...(shB ? [] : below), ...(sh && !rsA ? [] : above)];
      now.forEach(h => fasten(h));
      if (shB) colJoins.push(() => fasten([shelfPt(shB), 0, iT, iT + pt.W], true));
      if (sh && !rsA) colJoins.push(() => fasten([shelfPt(sh), 1, iT, iT + pt.W], true));
      return;
    }
    [...below, ...above].forEach(h => fasten(h));
  });
  { const ns = jtNailers(c, p, part, { cm, inW, zIn0, zIn1, t, bt, D, backY }); ns.forEach(q => joinSides('nailer', q, null, q.jz));
    // Buildable audit 2026-12-27 (an 8" wall cabinet): nailers that overlap are drilled in the same spots.
    const ov = ns.filter((a, i) => ns.some((b, j) => j !== i && a.jz[0] < b.jz[1] - 1e-3 && b.jz[0] < a.jz[1] - 1e-3));
    if (ov.length) warn.push(`${ov.map(q => q.name).join(' and ')} overlap in this ${fmtLen(H, 1)} tall cabinet, so their holes are drilled in the same spots. Use one nailer (Nailers: top or bottom) or narrower nailers.`); }
  // A shaped cabinet's end panels (the open end of a corner's return) join to the bottom, top and the side they butt against.
  if (hasCabShape(c) && typeof edgeJoin === 'function') edgeJoin(c, parts, { t, sh, zIn0, zIn1, H, W, spots, jx, jFor, box: shBox });
  if (edgePlateAt.length && typeof edgePlates === 'function') edgePlates(c, parts, edgePlateAt, hg, t, sh, warn);
  if (lay.divX !== null) {
    const J = hw(cabSet(c, 'jointU')), dv = parts.find(q => q.cabId === c.id && q.name === 'Vertical divider');
    if (J && J.kind === 'joint' && dv) ['Bottom', 'Top'].forEach((name, i) => {
      const pt = parts.find(q => q.cabId === c.id && q.name === name); if (!pt) return;
      const fem = []; jx.a = 0; jx.b = dv.W; jx.type = 'divider'; jx.side = null; jx.off = 0; jx.zr = undefined;
      jtFasten(J, fem, dv, i ? r3(dv.L) : 0, i ? 'W2' : 'W1', jtSpots(J, 'divider', 0, dv.W, spots, t).map(y => ({ x: lay.divX - t, y, m: y })), `${J.name} (divider)`, jx);
      pt.ops.push(...jtShift(pt, fem));
    });
  }
  if (pk) {
    const J = hw(cabSet(c, 'jointU'));
    if (J && J.kind === 'joint') [pk.L, pk.R].filter(Boolean).forEach(s => {
      const pp = parts.find(q => q.cabId === c.id && q.pocket === s.side); if (!pp) return;
      [['Bottom', zIn0, 0, 'W1'], ['Top', zIn1, 1, 'W2']].forEach(([name, zEnd, i, end]) => {
        if (Math.abs((i ? s.z1 : s.z0) - zEnd) > 0.01) return;
        const pt = parts.find(q => q.cabId === c.id && q.name === name); if (!pt) return;
        const fem = []; jx.a = 0; jx.b = pp.W; jx.type = 'divider'; jx.side = null; jx.off = 0; jx.zr = undefined;
        jtFasten(J, fem, pp, i ? r3(pp.L) : 0, end, jtSpots(J, 'divider', 0, pp.W, spots, t).map(y => ({ x: s.x - t, y, m: y })), `${J.name} (pocket panel)`, jx);
        pt.ops.push(...jtShift(pt, fem));
      });
    });
  }
  const jtLateCtx = { jt: (type, pt, fx, zr) => joinSides(type, pt, fx, zr, iT, Math.min(backY, iT + pt.W)), jFor, spread: spots, addB };

  // Applied end panels. 0.58.30: a panel covers only the part of the end that shows (see panelPieces): a strip past a
  // shallower neighbour, or a panel notched around a floating shelf or a shorter cabinet beside it.
  const ps = panelFor(c), pm = mat(ps.mat) || cm, buyP = typeof panelBuys === 'function' && panelBuys(ps.door, pm.id), buyPanels = [];
  ['L', 'R'].forEach(sd => {
    const pcs = panelPieces(c, sd); if (!pcs) return;
    pcs.forEach((pc, i) => {
      const g = panelGeom(c, sd, pc, ps), { L, W: Wd } = g;
      // 0.63.22: a door-style panel the shop doesn't make is ordered (door order, priced as a front of its style), not cut.
      // 0.63.35: the panel's style with its split rules and own mid stiles and rails for this end.
      const sds = typeof panelLook === 'function' && ps.door && ps.door.type !== 'slab' ? panelLook(c, Wd, L, ps.door, sd).ds : ps.door;
      if (buyP) { const nm = `Applied end panel${i ? ' ' + (i + 1) : ''} (${sd})`, ds = buyStyle(sds, c); buyPanels.push({ cab: lbl, cabId: c.id, name: nm, kind: 'applied', mat: pm.id, L: r3(g.L), W: r3(Wd), qty: 1, ds, buy: true }); addB(`${nm}, ${ds.name} ${fmtLen(Wd, 1)} × ${fmtLen(g.L, 1)} (buyout)`, 1); return; }
      const pOk = ps.type === 'routed' && ps.frame > 0 && (g.full || (!g.outline && Wd - 2 * ps.frame - g.sc > 1 && L - 2 * ps.frame > 1));
      const multi = pOk && panelFieldPockets(sds, L, Wd - g.sc, g.sc, ps.pocketDepth, 'show');
      const ops = multi || (pOk ? [{ type: 'pocket', x: ps.frame, y: ps.frame + g.sc, w: L - 2 * ps.frame, h: Wd - 2 * ps.frame - g.sc, depth: ps.pocketDepth, face: 'show', why: 'panel recess' }] : []);
      // Blind pin holes on the hidden face, lined up with the side's (the panel's y runs from its back edge).
      pinSpots.forEach(q => { const y = g.y(g.D - q.y), x = r3(q.z - pc.z0); if (g.inside(x, y)) ops.push({ type: 'bore', x, y: r3(y), dia: pinD, depth: r3(pm.thick / 2), face: 'hidden', why: 'pin hole' }); });
      // Magnets facing the side's (a panel on the left meets a left side, so it shows the poles a right side would).
      magSpots.forEach(q => { const y = g.y(g.D - q.y), x = r3(q.z - pc.z0); if (magHole && g.inside(x, y)) ops.push(magHole(x, r3(y), r3((+p.magnetT || 0.125) + 0.03125), 'hidden', `magnet (${pole(q.i, sd === 'L')} out)`)); });
      const pt = part(`Applied end panel${i ? ' ' + (i + 1) : ''} (${sd})`, pm, g.L, Wd, { kind: 'applied', ops });
      if (g.outline) pt.outline = g.outline;
      if (sds !== ps.door) pt.pds = sds;
    });
  });
  // One rod per pin spot for each applied panel and for the cabinet beside this one on its right (each pair counted once).
  if (pinSpots.length) {
    const rods = ['L', 'R'].filter(sd => !!panelPieces(c, sd)).length * pinSpots.length
      + (typeof nearestAt === 'function' && c.wall && inRoomOf(c, () => { const n = nearestAt(c, 1); return n && n.kind === 'cab' && n.gap < 0.05; }) ? pinSpots.length : 0);
    if (rods) addB(`${fmtLen(pinD, 1)} dowel pin, ${fmtLen(t * 2, 1)} long`, rods);
  }
  // One magnet in each side's hole and one in each applied panel's.
  if (magSpots.length) addB(`${fmtLen(magD, 1)} × ${fmtLen(+p.magnetT || 0.125, 1)} neodymium disc magnet`, magSpots.length * (2 + ['L', 'R'].filter(sd => !!panelPieces(c, sd)).length));
  // Fillers between the cabinet and a wall, in the front material
  // 0.64.529: one filler up a stack of cabinets is made by the bottom one, as tall as the stack (fl.h); the ones above make none.
  fillersMade(c).forEach(fl => {
    const fm = mat(fillerMat(c)) || cm, FH = fl.h || H;
    // 0.63.4: against a wall marked Scribe, the filler is cut wider by the wall's scribe extra.
    const sx = typeof wallScribeX === 'function' ? wallScribeX(wall(fl.wallId)) : 0;
    // 0.64.507 RULE (Ayden 2026-12-17: "even though its a 2\" filler or a 1\" filler or whatever we always do a 3\" filler and
    // like a 4\" return", "the filler and the return are synced", "what size are the mozaik ones just copy that exactly,
    // literally exactly"): a cabinet's filler is cut as the filler product of his Mozaik library for its kind, at the gap's
    // width (mozFillerParts): its face (3" at least, Mozaik's own wall and floor scribe) and its return (D 4": 3 9/16"),
    // with Mozaik's tongue grooves and reveal. It was one strip the gap's width with no return.
    // 0.64.737: stops at the toe (BTH / TTH) or runs to the floor (BTF / TTF) by the end's pick (fillerToe, layout.js).
    const ftk = fillerToe(c, fl.end);
    const mp = typeof mozFillerParts === 'function' ? mozFillerParts(c, fl, { H: FH, tk: ftk, w: Math.round((fl.gap + sx) * 1000) / 1000, fm }) : null;
    if (mp && mp.length) { mp.forEach(q => parts.push({ ...q, name: `${/^Return/i.test(q.name) ? 'Filler return' : 'Filler'} (${fl.end}${sx ? ', scribe' : ''})` })); return; }
    part(sx ? `Filler (${fl.end}, scribe)` : `Filler (${fl.end})`, fm, c.cat === 'Wall' ? FH : FH - ftk, Math.round((fl.gap + sx) * 1000) / 1000, { kind: 'filler' });
  });
  S.hardware.filter(h => h.kind === 'other' && !h.feet && h.perCabinet > 0 && (!h.cats || !h.cats.length || [].concat(h.cats).join(',').includes(c.cat))).forEach(h => {
    addB(h.name, h.perCabinet);
  });
  // Hand edits from the part editor (shape, operations, size), worked out again for this size.
  if (typeof qBuildExtras === 'function') qBuildExtras(c, parts, warn, part, { cm, sm, inW, shW: bpC ? bpC.o1 - bpC.o0 : inW, inD, t, fronts, addB, zIn0, zIn1, rails });
  colJoins.forEach(fn => fn());
  if (inB) innerJoints(c, inB, { parts, J: hw(cabSet(c, 'jointU')), jx, spots, joinSides, rails, t, zIn0, zIn1, backY, sw: p.stretcherWidth });
  if (typeof jtLate === 'function') jtLate(c, parts, jtLateCtx);
  if (typeof jtTabSlot === 'function') jtTabSlot(c, parts, jx);
  // A shaped cabinet: what the shape cut away is left off, and what runs past it is named (cabshape.js).
  if (shBox) cabShapeTidy(c, parts, shBox, warn, fronts);
  if (+p.miniTabs > 0 && typeof dollTabSlot === 'function') dollTabSlot(c, parts, { p, t, tk, sh, D, H, backY, zIn0, zIn1, inW });
  if (p.onePieceFront && typeof dollPockets === 'function') dollPockets(c, parts);
  if (typeof vBuildExtras === 'function') vBuildExtras(c, parts, warn, p, { t, inD, zIn0, zIn1, addB, pin });
  if (typeof bidBuildExtras === 'function') bidBuildExtras(c, parts, warn, part, { p, cm, addB, legs: onLegs(c, p) });
  if (c.addParts && c.addParts.length && typeof addedParts === 'function') addedParts(c, parts, warn, part, cm);
  const removed = (c.partEdits && typeof applyPartEdits === 'function') ? applyPartEdits(c, parts, warn, ptT) : [];
  if (removed.length && typeof peDropRemovedJoints === 'function') peDropRemovedJoints(c, parts, removed, bom, warn);
  // Buildable audit 2026-12-27: an adjustable shelf on pins only at its ends sags past about 36" (p.maxShelfSpan).
  { const ms = +p.maxShelfSpan > 0 ? +p.maxShelfSpan : 36, long = parts.filter(q => q.cabId === c.id && q.adj && !q.outline && q.L > ms + 1e-3);
    if (long.length) warn.push(`${long.map(q => q.name).filter((v, i, a) => a.indexOf(v) === i).join(', ')}: ${fmtLen(Math.max(...long.map(q => q.L)), 1)} long, with nothing under it between the sides (over ${fmtLen(ms, 1)} a shelf sags). Add a partition or split the opening.`); }
  // A Finished product (editor › Materials and hardware): the box parts you can see are cut from the finish material, when it is the same thickness.
  // An angled corner or shaped cabinet can't make up for a sheet of another thickness, so it only swaps to the same thickness.
  // Tab and slot parts (outlines with tabs sized from the sheet) can't either.
  const exactT = angledCorner(c) || hasCabShape(c) || parts.some(q => q.cabId === c.id && q.outline && ['topbot', 'stretcher', 'rearStretcher'].includes(q.kind));
  const swapOK = (fm, q) => Math.abs(fm.thick - q.T) <= (exactT ? 0.001 : 0.07);
  // Cut from the finish sheet: edge holes stay in the middle of the part's own (measured) thickness.
  const swapTo = (q, fm) => { const T0 = q.T; q.ops.forEach(o => { if ((o.type === 'hbore' || o.type === 'edgeslot') && Math.abs((o.inset ?? -1) - T0 / 2) < 0.002) o.inset = r3(fm.thick / 2); });
    q.mat = fm.id; q.T = fm.thick; q.grain = !!fm.grain; q.fin = true; };
  if (c.finished) {
    const fm = mat(finishMat(c)); let off = 0;
    if (fm && fm.id !== cm.id) parts.forEach(q => { if (q.cabId !== c.id || q.fin === false || q.mat !== cm.id || !['side', 'topbot', 'shelf', 'divider'].includes(q.kind)) return; if (swapOK(fm, q)) swapTo(q, fm); else off++; });
    if (off) warn.push(`Finished: ${fm.name} is not the same thickness as ${cm.name}, so ${off} box part${off === 1 ? '' : 's'} stay in ${cm.name}.`);
  }
  // Finished ends (exposed sides) and finished interiors are cut from the finish's sheet material, like a Finished product.
  { const fm = mat(finishMat(c)), keep = new Set();
    if (fm && fm.id !== cm.id) parts.forEach(q => {
      if (q.cabId !== c.id || q.fin === false || q.mat !== cm.id) return;
      const inside = c.finInt && ['side', 'topbot', 'shelf', 'divider', 'stretcher', 'rearStretcher'].includes(q.kind);
      if (!q.finEnd && !inside) return;
      if (swapOK(fm, q)) swapTo(q, fm); else keep.add(q.name);
    });
    if (keep.size) warn.push(`${fm.name} is not the same thickness as ${cm.name}, so ${[...keep].join(', ')} stay${keep.size === 1 ? 's' : ''} in ${cm.name}.`); }
  // 0.64.79 (Ayden 2026-11-30: "these two microwave cabinets have finished backs when they shouldnt"): a microwave
  // cabinet's back sits behind the microwave, so it stays in the backs material even when the opening is finished inside
  // (the Microwave Shelf comes finished inside). finBack(c) below.
  // 0.64.56 (Ayden 2026-11-30: "make sure things actually follow the finish schedule"): the back of a cabinet finished
  // inside is seen, so it is cut from the finish's door panel sheet (Red Oak Veneer 1/4 for Red Oak) when that is the
  // back's thickness. It stayed in the backs material (Maple Veneer 1/4) whatever the finish was.
  // 0.64.325: a back picked for this cabinet (Interior › Back, c.backMat, e.g. the tongue and groove panel) is the seen
  // back already, so the finish's panel sheet does not take its place.
  if (finBack(c) && !(c.backMat && mat(c.backMat))) { const pm = mat(finishRole(c, 'panel'));
    if (pm && (pm.kind || 'sheet') === 'sheet' && !pm.doorBuy) parts.forEach(q => { if (q.cabId !== c.id || q.kind !== 'back' || q.fin === false || q.mat === pm.id) return;
      if (Math.abs(pm.thick - q.T) <= 0.07) { q.mat = pm.id; q.T = pm.thick; q.grain = !!pm.grain; q.fin = true; }
      else if (pm.thick < 0.5) warn.push(`The back is seen (finished inside) but ${pm.name}, the finish's panel sheet, is not its thickness, so it stays in ${(mat(q.mat) || {}).name || 'the backs material'}.`); }); }
  // The cabinet keeps its outside size (Ayden 2026-11-20). A side cut from a finish sheet a little thicker or thinner
  // than the cabinet material moves its inside face, so the panels between the sides get that much shorter (or longer)
  // at that end. Holes stay where they are in the cabinet: work measured from that end moves with it.
  { const sd = n => parts.find(q => q.cabId === c.id && q.kind === 'side' && q.name.startsWith(n)), sL = sd('Left side'), sR = sd('Right side');
    const dL = sL ? sL.T - t : 0, dR = sR ? sR.T - t : 0;
    if ((Math.abs(dL) > 1e-4 || Math.abs(dR) > 1e-4) && !angledCorner(c) && !hasCabShape(c)) {
      let odd = 0;
      parts.forEach(q => {
        if (q.cabId !== c.id) return;
        if (q.kind === 'back') { if (q.W > inW - 0.5 && q.W < W - 0.01) q.W = r3(q.W - dL - dR); return; }
        if (!['topbot', 'stretcher', 'rearStretcher', 'nailer', 'shelf'].includes(q.kind) || Math.abs(q.L - inW) > 0.6) return;
        if (q.outline) { odd++; return; }
        const adj = q.kind === 'shelf' && Math.abs(q.L - inW) > 0.02; // an adjustable shelf: just as much shorter
        if (adj) { q.L = r3(q.L - dL - dR); return; }
        if (Math.abs(dL) > 1e-4) jtLedgeGrow(q, 'W1', -dL);
        if (Math.abs(dR) > 1e-4) jtLedgeGrow(q, 'W2', -dR);
      });
      if (odd) warn.push(`A finished side is a different thickness from ${cm.name}; ${odd} shaped part${odd === 1 ? ' was' : 's were'} left as drawn. Check the fit by hand.`);
    } }
  // Same up and down: a bottom from a thicker sheet stays flush with the sides' bottom edge and a top with their top edge,
  // so the inside gets that much shorter. What stands between them (the back in its dados, a divider, drawer partitions,
  // a blind corner's inside panel) gets shorter to match; a drawer stretcher or fixed shelf grows half each way.
  if (!angledCorner(c) && !hasCabShape(c)) {
    const mine = n => parts.find(q => q.cabId === c.id && q.name.startsWith(n)), dOf = q => q ? q.T - t : 0;
    const bot = mine('Bottom'), topP = mine('Top') || mine('Front stretcher'), rear = mine('Rear stretcher') || mine('Top');
    const endD = z => { if (Math.abs(z - zIn0) < 2e-3) return dOf(bot); if (Math.abs(z - zIn1) < 2e-3) return dOf(topP);
      const s = rails.stretchers.find(q => Math.abs(q.z - t / 2 - z) < 2e-3 || Math.abs(q.z + t / 2 - z) < 2e-3); if (s) return dOf(s.pt) / 2;
      const f = rails.shelves.find(q => Math.abs(q.z - t / 2 - z) < 2e-3 || Math.abs(q.z + t / 2 - z) < 2e-3); if (f) return dOf(mine(`Fixed shelf ${f.row + 1}`)) / 2;
      return 0; };
    const trim = (pt, d0, d1) => { if (!pt || pt.outline) return; if (Math.abs(d0) > 1e-4) jtLedgeGrow(pt, 'W1', -d0); if (Math.abs(d1) > 1e-4) jtLedgeGrow(pt, 'W2', -d1); };
    if (Math.abs(dOf(bot)) > 1e-4 || Math.abs(dOf(topP)) > 1e-4 || rails.stretchers.some(q => Math.abs(dOf(q.pt)) > 1e-4) || Math.abs(dOf(rear)) > 1e-4) {
      const bk = parts.find(q => q.cabId === c.id && q.kind === 'back' && q.name.startsWith('Back'));
      if (bk && bk.L > zIn1 - zIn0 + 0.01 && bk.L < H - 0.01) bk.L = r3(bk.L - dOf(bot) - dOf(rear));
      if (lay.divX !== null) trim(mine('Vertical divider'), endD(zIn0), endD(zIn1));
      dParts.forEach(q => trim(parts.find(z => z.cabId === c.id && z.ops === q.ops && z.kind === 'divider'), endD(q.z0), endD(q.z1)));
      bpPieces.forEach(q => trim(q.pt, endD(q.z0), endD(q.z1)));
    }
  }
  // A finished interior is called out on every part you see inside the box.
  if (c.finInt) parts.forEach(q => { if (q.cabId === c.id && ['side', 'topbot', 'back', 'shelf', 'divider', 'stretcher', 'rearStretcher'].includes(q.kind) && (q.kind !== 'back' || finBack(c))) q.name += ' (finished inside)'; });
  return { parts, bom, warn, fronts, inD, inW, removed, buyPanels };
}
function allParts() {
  const out = [];
  S.cabinets.forEach(c => { if (!c.noCut) out.push(...buildParts(c).parts); });
  return out;
}

/* ---------- Countertop runs ---------- */
// bridges: spans a run carries on over without a cabinet (a dishwasher under the countertop). A run that is
// only bridges is left out; one that starts on a bridge takes the height of the first cabinet after it.
// anyTop (0.63.46, base molding): cabinets of different heights stay in one run.
// same(cur, c, k), when given, decides whether cabinet c carries on the current run instead of an exact key match.
// gap(k), when given, is the widest gap (inches) a run carries on over to the next cabinet of key k (default 1/4").
// 0.64.734: an automatic end panel piece stops at its upper's door tops (panelTopToDoors), up to 1" under the box top. It
// is still part of the run of the cabinet it stands against (the Cmold sits down on the doors and the panel together), so
// it runs at that cabinet's top: its own cabinet, or the one at the top of the stack its panel runs up.
function panelPieceTop(c) {
  const t = c.elev + c.h; if (!c.autoOf) return t;
  const k = S.cabinets.find(x => !x.autoOf && x.wall === c.wall && (x.side || 1) === (c.side || 1) && (Math.abs(x.off - (c.off + c.w)) < 0.05 || Math.abs(x.off + x.w - c.off) < 0.05)
    && x.elev + x.h > t + 0.001 && x.elev + x.h - t <= 1.01 && x.elev < t);
  return k ? k.elev + k.h : t;
}
function runsBy(filter, keyOf, bridges, anyTop, same, gap) {
  const runs = [];
  S.walls.forEach(w => [1, -1].forEach(side => {
    const cs = S.cabinets.filter(c => c.wall === w.id && c.side === side && filter(c)).concat((bridges || []).filter(b => b.wall === w.id && b.side === side)).sort((a, b) => a.off - b.off);
    let cur = null;
    cs.forEach(c => {
      if (c.bridge) {
        if (cur && c.off <= cur.end + 0.25) { cur.end = Math.max(cur.end, c.off + c.w); cur.d = Math.max(cur.d, c.d); }
        else { cur = { wall: w.id, side, start: c.off, end: c.off + c.w, top: null, bottom: 0, d: c.d, cabs: [], k: null }; runs.push(cur); }
        return;
      }
      // A 45° or 90° corner is only its leg deep along its own wall; its return leg is covered from the other wall (cornerBridges).
      // 0.60.8: a corner filler in an empty corner is as deep as the cabinets on its own wall (the rest of it is behind the
      // other wall's cabinets, carried by a bridge on that wall).
      const cd = angledCorner(c) ? cornerLeg(c) : cfLeg(c, true) || c.d;
      const top = (typeof apronTop === 'function' && apronTop(c)) || panelPieceTop(c), k = keyOf(c), fl = fillersOf(c), s0 = Math.min(c.off, ...fl.map(x => x.a0)), s1 = Math.max(c.off + c.w, ...fl.map(x => x.a1));
      if (cur && s0 <= cur.end + (gap && cur.top !== null ? Math.max(0.25, gap(k)) : 0.25) && (cur.top === null || ((anyTop || Math.abs(top - cur.top) < 0.01) && (same ? same(cur, c, k) : cur.k === k)))) {
        if (cur.top === null) { cur.top = top; cur.k = k; cur.bottom = c.elev; }
        cur.end = Math.max(cur.end, s1); cur.d = Math.max(cur.d, cd + (c.outset || 0)); cur.bottom = Math.min(cur.bottom, c.elev); cur.cabs.push(c.id);
      }
      else { cur = { wall: w.id, side, start: s0, end: s1, top, bottom: c.elev, d: cd + (c.outset || 0), cabs: [c.id], k }; runs.push(cur); }
    });
  }));
  return runs.filter(r => r.cabs.length);
}
// Does this end of a top butt a wall (a wall the run's wall meets there, or a wall cap)? Open wall ends, cabinets and
// appliances don't count.
function ctWallEnd(r, e) {
  const w = wall(r.wall); if (!w) return false;
  const L = wg(w).L, at = e === 'S' ? r.start : r.end, f = w.thick / 2;
  if (e === 'S' && at <= f + 0.5) return wallEndJoined(w, 'S');
  if (e === 'E' && at >= L - f - 0.5) return wallEndJoined(w, 'E');
  if (typeof wdEndAt === 'function' && wdEndAt(r, at)) return true;
  return capsOf(w).some(cp => cp.side === r.side && Math.abs((e === 'S' ? cp.a1 : cp.a0) - at) < 0.5 && cp.height > r.top + 0.01);
}
// Is a run end against a wall or another cabinet? "at" is the along-wall position of that end.
function endBlocked(r, at, dir) {
  const w = wall(r.wall), L = wg(w).L;
  // The end of a wall line with nothing there (an island line, a pony wall's free end) is not a wall: the top is open
  // there (0.63.29, Ayden 2026-11-24: islands got no overhang past their end panels). Another wall at or near that end
  // (touching or within its thickness) still stops it.
  const atS = at <= w.thick / 2 + 0.5, atE = at >= L - w.thick / 2 - 0.5;
  if ((atS && wallEndStops(w, 'S')) || (atE && wallEndStops(w, 'E'))) return true;
  if (typeof wdEndAt === 'function' && wdEndAt(r, at)) return true;
  if (capsOf(w).some(cp => cp.side === r.side && (Math.abs(cp.a0 - at) < 0.5 || Math.abs(cp.a1 - at) < 0.5) && cp.height > r.bottom + 0.01)) return true;
  if (typeof fixtBlocksEnd === 'function' && fixtBlocksEnd(r, at, dir)) return true;
  return S.cabinets.some(k => k.wall === r.wall && k.side === r.side && !r.cabs.includes(k.id) &&
    k.elev < r.top - 0.01 && k.elev + k.h > r.bottom + 0.01 && Math.abs((dir < 0 ? k.off + k.w : k.off) - at) < 0.5);
}
// The return leg of each 45° or 90° base corner, as a span on the wall it comes out along, so the top on that wall
// carries on over it to the corner (and the corner joint between the two tops is found like any other).
// 0.60.8: a corner filler (Ayden's Mozaik one, in an empty corner) has the same: its depth along the other wall, as deep
// as the cabinets there.
const cfLeg = (c, own) => typeof isCornerFiller === 'function' && isCornerFiller(c) ? (n => own ? c.d - n[1] : c.w - n[0])(cfNotch(c)) : 0;
function cornerBridges() {
  const out = [];
  S.cabinets.forEach(c => {
    if (c.cat !== 'Base' || !(angledCorner(c) || cfLeg(c))) return;
    const leg = angledCorner(c) ? cornerLeg2(c) : cfLeg(c);
    const poly = cabPoly(c); if (!poly) return;
    S.walls.forEach(w2 => {
      if (w2.id === c.wall) return;
      const g = wg(w2), f = w2.thick / 2;
      [1, -1].forEach(side => {
        const along = poly.map(q => (q.x - w2.x1) * g.u.x + (q.y - w2.y1) * g.u.y), out2 = poly.map(q => ((q.x - w2.x1) * g.n.x + (q.y - w2.y1) * g.n.y) * side);
        const o0 = Math.min(...out2); if (o0 > f + 0.6 || o0 < -0.6 || Math.max(...out2) - f < leg - 0.01) return;
        const a0 = Math.min(...along), a1 = Math.max(...along);
        if (a0 < -0.5 || a1 > g.L + 0.5) return;
        out.push({ bridge: true, corner: c.id, wall: w2.id, side, off: a0, w: a1 - a0, d: leg + (c.outset || 0) });
      });
    });
  });
  return out;
}
// 0.64.69 (Ayden 2026-11-30, Argil butler's pantry: "you left dead corners topless even though we need tops there"): an
// empty inside corner (no corner cabinet or corner filler, only the two runs stopping short of it, like Mozaik's 3" fillers
// either side) still gets its top. Two tops on the same height a hair apart along a wall (a filler 3/8" off its cabinet) are
// one top. Then where both runs stop short of a corner (neither top covers it) and each reaches back over the other's gap, each carries on to
// the wall face; both tops then cover the corner and meet in the usual mitered joint (ctjoint.js).
function ctDeadCorners(runs) {
  for (let i = runs.length - 1; i >= 0; i--) {
    const a = runs[i], b = runs.find(r => r !== a && r.wall === a.wall && r.side === a.side && Math.abs(r.top - a.top) < 0.01 && a.start - r.end > -0.01 && a.start - r.end <= 0.5);
    if (!b) continue;
    b.end = Math.max(b.end, a.end); b.d = Math.max(b.d, a.d); b.bottom = Math.min(b.bottom, a.bottom); b.cabs.push(...a.cabs); runs.splice(i, 1);
  }
  const ends = [];
  runs.forEach(r => {
    const w = wall(r.wall); if (!w || w.island || w.hidden) return;
    const g = wg(w), f = w.thick / 2;
    ['S', 'E'].forEach(e => {
      const face = e === 'S' ? f : g.L - f, gap = e === 'S' ? r.start - face : face - r.end;
      const p = e === 'S' ? { x: w.x1, y: w.y1 } : { x: w.x2, y: w.y2 };
      ends.push({ r, w, g, e, face, gap, p });
    });
  });
  const ext = [];
  ends.forEach(A => {
    if (!(A.gap > 0.5) || A.gap > 40) return;
    ends.forEach(B => {
      if (B.r === A.r || B.w === A.w || Math.abs(B.r.top - A.r.top) > 0.5 || !(B.gap > 0.5) || B.gap > A.r.d + 6 || A.gap > B.r.d + 6) return;
      if (Math.hypot(A.p.x - B.p.x, A.p.y - B.p.y) > 0.5) return;
      // The gap on A's wall, halfway out across A's depth, has to lie over B's cabinets' band (an inside corner).
      const along = (A.e === 'S' ? A.face + A.gap / 2 : A.face - A.gap / 2), out = A.w.thick / 2 + A.r.d / 2;
      const q = { x: A.w.x1 + A.g.u.x * along + A.g.n.x * out * A.r.side, y: A.w.y1 + A.g.u.y * along + A.g.n.y * out * A.r.side };
      const b2 = (q.x - B.w.x1) * B.g.n.x * B.r.side + (q.y - B.w.y1) * B.g.n.y * B.r.side, a2 = (q.x - B.w.x1) * B.g.u.x + (q.y - B.w.y1) * B.g.u.y;
      if (a2 < -0.5 || a2 > B.g.L + 0.5 || b2 < B.w.thick / 2 - 0.5 || b2 > B.w.thick / 2 + B.r.d + 6) return;
      // Nothing else stands in the gap at counter height on A's wall.
      const g0 = A.e === 'S' ? A.face : A.r.end, g1 = A.e === 'S' ? A.r.start : A.face;
      if (S.cabinets.some(k => k.wall === A.r.wall && k.side === A.r.side && !A.r.cabs.includes(k.id) && k.off < g1 - 0.01 && k.off + k.w > g0 + 0.01 && k.elev < A.r.top - 0.01 && k.elev + k.h > A.r.bottom + 0.01)) return;
      ext.push(A);
    });
  });
  ext.forEach(A => { if (A.e === 'S') A.r.start = r3(A.face); else A.r.end = r3(A.face); A.r.deadCorner = true; });
}
// 0.61.3: worked out with automatic end panel pieces left out, so tops and molding are as with panels on the cabinets.
const BASE_TOP_RAISE = 24;
function countertopRuns() { return withoutPieces(countertopRunsAll); }
function countertopRunsAll() {
  // Automatic runs on base cabinets (unless the room turned them off), then any tops placed by hand.
  // 0.64.605 (Refuge check 2026-12-19): a Base item raised off its floor (Mozaik BTF fillers placed up with the uppers) got a
  // top at the ceiling. Tops only go on base items standing at counter level: bottom no more than 24" over its floor (c.flr
  // = a floor area's step), so floating vanities still get theirs.
  const baseLow = c => (+c.elev || 0) - (+c.flr || 0) <= BASE_TOP_RAISE;
  const runs = curRoom().autoTops === false ? [] : runsBy(c => c.cat === 'Base' && !c.noTop && !(c.h > 60) && baseLow(c), () => 'top', (typeof fixtUnderList === 'function' ? fixtUnderList() : []).concat(cornerBridges()));
  ctDeadCorners(runs);
  // 0.63.25 (Ayden 2026-11-24, Argil island: "it doesn't run one top out past the back cabinets onto the legs"): legs or
  // columns standing on the floor out in front of a run's cabinets (Mozaik's "MF (O) Column" 36" out from the island's
  // 12" seating cabinets) carry the top: it runs out to their outside face.
  runs.forEach(r => {
    (S.shapes || []).forEach(s => {
      if (s.plane !== 'upright' || s.wall !== r.wall || (+s.side || 1) !== r.side || !/column|\blegs?\b|\bpost\b/i.test(s.name || '')) return;
      const w = Math.max(...(s.pts || []).map(q => q.x)), h = Math.max(...(s.pts || []).map(q => q.y)), top = (+s.elev || 0) + h;
      if (!(Math.abs(top - r.bottom) < 1.01 || Math.abs(top - r.top) < 1.01) || s.off + w < r.start - 1 || s.off > r.end + 1) return;
      const out = (+s.outset || 0) + (+s.thick || 0); if (out > r.d && out < r.d + 48) r.d = r3(out);
    });
  });
  runs.forEach(r => { r.key = r.wall + ':' + r.side + ':' + r.cabs[0]; });
  // 0.64.65 (Ayden 2026-11-30, "just let me click then and press delete to remove them"): a deleted automatic top (o.del,
  // with the cabinets it sat on in o.cabs) stays gone through Rebuild tops, and when its run's first cabinet changes
  // (a cabinet added or removed at the start) the run that now sits on any of those cabinets stays off too.
  // Leave off unticked (o.off === false) puts a top back.
  const liveKeys = new Set(runs.map(r => r.key));
  const gone = Object.entries(S.ctRuns).filter(([k, o]) => o && o.del && !liveKeys.has(k) && Array.isArray(o.cabs)).map(([, o]) => o.cabs);
  const ov = topOver();
  runs.forEach(r => {
    const o = S.ctRuns[r.key] || {}; r.o = o;
    r.tpl = countertop(o.top || roomSet('countertop'));
    r.on = o.off === false || (o.off !== true && !o.del && !gone.some(cs => cs.some(id => r.cabs.includes(id))));
    // 0.63.78 (Ayden 2026-11-25, "only one countertop we would do and its butcherblock custom"): a top can be left out of
    // the price (o.price false: still drawn, someone else does it) or given its own $/sq ft (o.rate, blank = the room's).
    r.priced = o.price !== false; r.rate = o.rate;
    r.blockS = endBlocked(r, r.start, -1) || ctEndUp(r, 'S'); r.blockE = endBlocked(r, r.end, 1) || ctEndUp(r, 'E');
    // 0.63.29 (Ayden 2026-11-24, "doesnt account for panels and true overhang from those panels"): an applied end panel on
    // the run's end cabinet moves that end of the top out to the panel's outside face, so the overhang is past the panel.
    r.panS = ctEndPanel(r, 'S'); r.panE = ctEndPanel(r, 'E'); r.start -= r.panS; r.end += r.panE;
    // 0.64.431: the overhang is the one countertop rule (topOver), not the top style's own numbers.
    r.ovS = has(o, 'ovS') ? o.ovS : (r.blockS ? 0 : Math.min(ov, ctEndRoom(r, r.start, -1)));
    r.ovE = has(o, 'ovE') ? o.ovE : (r.blockE ? 0 : Math.min(ov, ctEndRoom(r, r.end, 1)));
    r.len = (r.end - r.start) + r.ovS + r.ovE;
    r.thick = r.tpl.thick;
    // 0.63.5: in front of a wall's stone or panels the top starts at their face (r.back off the wall face).
    const wdw = typeof wdDepthAt === 'function' && wall(r.wall);
    r.back = wdw && wdw.detail ? wdDepthAt(wdw, r.side, r.top, r.top + r.thick, r.start, r.end) : 0;
    // 0.63.93 (Ayden 2026-11-26: tops "dont account for the back panel on the island"): an island top runs back over the
    // island's back panel and past it by the open end overhang (ovB on the top to change it), like an open end.
    const ib = islandTopBack(r); if (ib) { r.back = -r3(ib + (has(o, 'ovB') ? Math.max(0, +o.ovB || 0) : ov)); r.backPanel = ib; }
    // 0.63.12: a front overhang set on this top by right-clicking its front edge (ovF), else the rule's.
    r.ovF = has(o, 'ovF') ? Math.max(-r.d + 1, +o.ovF || 0) : ov;
    r.depth = r.d + r.ovF - r.back;
  });
  (S.genTops || []).forEach(g => {
    if (!wall(g.wall)) return;
    const tpl = countertop(g.top || roomSet('countertop')), start0 = +g.off || 0, len0 = Math.max(0.25, +g.len || 0);
    const r = { generic: g.id, key: 'gen:' + g.id, name: g.name, wall: g.wall, side: +g.side || 1, start: start0, end: start0 + len0, top: +g.z || 0, bottom: +g.z || 0, cabs: [], o: {}, tpl, on: true, priced: g.price !== false, rate: g.rate, ovS: 0, ovE: 0, len: len0, depth: +g.depth || 25.5, thick: +g.thick || tpl.thick, back: Math.max(0, +g.out || 0) };
    genTopFit(g, r, runs, ov);
    // 0.64.746 (Ayden 2026-12-30, Dan Hildenbrand bath: "just edit the top shape to have it fit", "the sink didnt actually get
    // cut out"): a placed top can carry its own outline (g.shape: points along the wall from g.off and out from the wall),
    // like a top stepping from a shallow base to a deeper vanity in one piece. It keeps that outline (no overhang fit), and
    // its sinks are cut through it like any top's (topWithSinks reads r.poly).
    const gShape = Array.isArray(g.shape) && g.shape.length >= 3 ? g.shape : null;
    if (gShape) {
      const xs = gShape.map(q => +q.x || 0), ys = gShape.map(q => +q.y || 0), x0 = Math.min(...xs), w = wall(g.wall), gw = wg(w), f = w.thick / 2;
      r.start = start0 + x0; r.end = start0 + Math.max(...xs); r.len = r.end - r.start; r.ovS = 0; r.ovE = 0; r.depth = Math.max(...ys);
      r.poly = gShape.map(q => wallPt(w, gw, r.side, start0 + (+q.x || 0), f + (+q.y || 0))); r.shapePoly = r.poly.slice();
    }
    const start = r.start, len = r.len, depth = r.depth; r.d = depth - ov;
    // 0.63.93: a top placed by hand on an island line runs back over the back panel too, unless it was set off the wall.
    if (!(+g.out > 0)) { const ib = islandTopBack(r); if (ib) { const x = r3(ib + (has(g, 'ovB') ? Math.max(0, +g.ovB || 0) : ov)); r.back = -x; r.depth = r3(depth + x); r.backPanel = ib; } }
    // 0.64.69: which ends stand against a wall, tall cabinet or appliance, so a wood top built in the shop gets its live
    // edge only on the ends that show (topCoreParts).
    r.blockS = endBlocked(r, start, -1); r.blockE = endBlocked(r, start + len, 1);
    runs.push(r);
  });
  // 0.63.93 (Ayden 2026-11-26, Johnson kitchen: "some weird pushed out area" where the peninsula top meets the sink run): a
  // filler on its own under a top placed by hand (its cabinets' tops turned off) carries no top of its own. It made a
  // little top 1/2" proud of the hand-placed one, which took the corner joint from it. A lone filler with no top over it
  // (beside a range) keeps its strip.
  const fillerOnly = r => r.cabs.length && r.cabs.every(id => { const k = S.cabinets.find(x => x.id === id), d = k && k.moz && typeof mozDef === 'function' && mozDef(k.moz); return d && d.group === 'filler'; });
  const covered = r => runs.some(g => g.generic && g.wall === r.wall && g.side === r.side && Math.min(g.end, r.end) - Math.max(g.start, r.start) > 0.5);
  for (let i = runs.length - 1; i >= 0; i--) if (!runs[i].generic && fillerOnly(runs[i]) && covered(runs[i])) runs.splice(i, 1);
  // 0.64.380 (Ayden 2026-12-13: "this was just for argyle"): the 0.64.32 rule that ran the shorter of an island's two tops
  // out (up to 6") to end with the longer one is gone; a top's ends are what is set on it (Tops tab edge handles).
  // Corners where two tops meet: mitered or one running through (ctjoint.js). Reshapes the tops and their lengths.
  runs.corners = typeof ctjApply === 'function' ? ctjApply(runs) : [];
  // 0.59.1 (Ayden 2026-11-19, right-click a top's edge in the Tops tab): each top's backsplash height (bs on the run, or
  // the style's) and waterfall ends (wfS / wfE: the top turns down to the floor at that end, only where no corner joins).
  // area: what the top is priced and counted by, its face plus any waterfall panels.
  runs.forEach(r => {
    const st = r.generic ? (S.genTops || []).find(g => g.id === r.generic) || {} : r.o || {};
    // An island top (on an island wall or a see-through island line) gets no backsplash unless one is set on it
    // by right-click (Ayden 2026-11-19: "it wont ever be there"); every job, old ones too, since it is worked out here.
    const wl = wall(r.wall), island = !!(wl && (wl.island || wl.hidden));
    r.island = island;
    r.bs = has(st, 'bs') && st.bs !== '' ? Math.max(0, +st.bs || 0) : island || r.back ? 0 : Math.max(0, +r.tpl.backsplash || 0);
    const j = r.joints || {}, wfH = r.top + r.thick;
    r.wfS = !!st.wfS && !j.S; r.wfE = !!st.wfE && !j.E;
    // 0.64.239 (Ayden 2026-12-04): wood tops show their grain the long way unless the top is set to the short way.
    r.grain = st.grain === 'short' ? 'short' : 'long';
    // Seat cushion on this top (look only: drawn, never cut, listed or priced; cushions are bought or made by others).
    r.cushion = Math.max(0, Math.min(8, +st.cushion || 0)); r.cushFab = st.cushFab || '';
    // 0.64.595 (Ayden 2026-12-19, Covered Bridge bench: "piano hinges on this bench so certain parts will open up and have
    // storage inside"): a placed top can be a lift-up lid, hinged along its back edge on a piano hinge (right-click › Lift-up
    // lid). Drawn shut; it opens like a front (0.64.606, view3d.js lidHinge3). Priced by
    // pricing.js liftLidLines: the piano hinge by the foot plus each lid's stays and fitting, on top of the top itself.
    r.lid = !!(r.generic && st.lid);
    // 0.64.591: the top's own look (Look on the picked top), see topLookOf (textures.js). Look only.
    r.texPick = (st.tex && st.tex.tops) || '';
    // 0.60.8 (Ayden 2026-11-20: "if a countertop is against a wall give it backsplash on the left or right or whatever side
    // touches"): an end that butts a wall (no corner joint, no waterfall) gets a side splash as tall as the backsplash.
    // Right-click the end on the Tops tab to take it off (ssS / ssE false) or put one on.
    // 0.63.12 (Ayden 2026-11-24, right-click any side of a top): a side splash put on by hand stays even with no backsplash;
    // ssH is its height, the backsplash's, else the style's, else 4".
    ['S', 'E'].forEach(e => { r['ss' + e] = !j[e] && !r['wf' + e] && (has(st, 'ss' + e) ? !!st['ss' + e] : r.bs > 0 && ctWallEnd(r, e)); });
    r.ssH = r.bs > 0 ? r.bs : Math.max(0, +r.tpl.backsplash || 0) || 4;
    // 0.64.505: a ledge (shelf) of the top's material on the backsplash, bsLedge deep from the wall (the splash's 3/4 in it),
    // the top's thickness, along the same stretches as the backsplash (Covered Bridge range wall "stone ledge 3-4" deep").
    r.bsLedge = r.bs > 0 && +st.bsLedge > 0.75 ? Math.min(12, +st.bsLedge) : 0;
    r.area = r.len * r.depth + ((r.wfS ? 1 : 0) + (r.wfE ? 1 : 0)) * wfH * r.depth;
    // 0.62.6 (Ayden 2026-11-24, Argil butler's pantry: "backsplash into cabinet"): the backsplash stops at a cabinet standing
    // on the countertop against the wall (an open tall on the counter); bsSegs are the stretches along the wall it runs.
  });
  // 0.64.173 (Ayden 2026-12-02, U-shaped tops: "didnt add backsplash to the mitered corner area"): where a corner joins two
  // tops, each backsplash runs along its wall right into the corner, not only over its own cabinets. One of the two goes
  // to the wall (the top that runs through, or the first one at a miter); the other stops against its face, 3/4" short.
  runs.forEach(r => { r.bsLo = r.start; r.bsHi = r.end; });
  (runs.corners || []).forEach(k => {
    const thru = k.type === 'B' ? 'B' : 'A';
    [['A', 'B'], ['B', 'A']].forEach(([me, ot]) => {
      const fr = k[me], r = fr.r, e = k['e' + me], at = fr.along(k.P0), cut = me !== thru && k[ot].r.bs > 0 ? 0.75 : 0;
      if (e === 'S') r.bsLo = r3(at + cut); else r.bsHi = r3(at - cut);
    });
  });
  runs.forEach(r => { r.bsSegs = r.bs > 0 ? bsSegsOf(r, r.top + r.thick) : []; });
  return runs;
}

// Fabrics a seat cushion can be drawn in (curtainCanvas pictures: pattern, color, stripe color). The first is the default.
const CUSHION_FABRICS = [
  { id: '', name: 'Cream soft stripe', pattern: 'band', color: '#e6dccf', color2: '#bfb8ad' },
  { id: 'oat', name: 'Oatmeal linen', pattern: 'plain', color: '#d8cdb9' },
  { id: 'tick', name: 'Blue ticking', pattern: 'ticking', color: '#ece6da', color2: '#5d6f86' },
  { id: 'sage', name: 'Sage', pattern: 'plain', color: '#9aa58c' },
  { id: 'char', name: 'Charcoal', pattern: 'plain', color: '#4b4a48' },
];
const cushionFab = id => CUSHION_FABRICS.find(f => f.id === (id || '')) || CUSHION_FABRICS[0];
/* 0.64.431 (Ayden 2026-12-15: "tops still arent fixed to always have like 1.5\" overhang", "unless it runs into a wall it
   just always has that"). ONE overhang for every countertop, front and open ends: Settings › Product rules › Countertops
   (the shop's, a job can set its own). It used to be each top style's own Front/End overhang, so tops from a bid or a
   Mozaik job came in with 1" / 0" and a shop style had 1.5" / 1". */
function topOver() {
  const j = ((S.job || {}).rules || {}).topOver;
  if (j !== undefined && j !== '' && j !== null && isFinite(+j) && +j >= 0) return +j;
  const v = typeof shopVal === 'function' ? +shopVal('topOver') : NaN;
  return isFinite(v) && v >= 0 ? v : 1.5;
}
/* 0.64.431: a top placed by hand (S.genTops: bid and Mozaik imports, Draw tops, a split or joined top) kept the spot and
   size it was given, so it never got the overhang: it stopped short of an end panel, ran 3/4" into the first cabinet or
   sat behind a deeper cabinet's face (Covered Bridge). Now every edge of a placed top that sits at its cabinets follows
   the same rule as an automatic top: the front at the cabinets' front + the overhang, an end at the outside face of the
   run (past its end panel) + the overhang, or at whatever stops it (wall, tall cabinet, appliance) with none.
   Left as placed: an edge set by hand (g.hand, set when an edge is dragged, typed or moved), an end with a corner joint,
   an end with another top beside it, and an edge that reaches well past the cabinets on purpose (over a corner, a
   seating overhang): more than 3" past where the rule puts it, or an end more than 3" inside its cabinets (a cut). */
const TOP_FIT_REACH = 3;
// How far an open end of a top (at, dir -1 toward the wall's start) can reach before it runs into a cabinet standing up
// past the top beside it (a tall a hair away from the run): the overhang stops at its face. Infinity when none is near.
function ctEndRoom(r, at, dir) {
  let room = Infinity;
  S.cabinets.forEach(k => {
    if (k.wall !== r.wall || k.side !== r.side || r.cabs.includes(k.id) || !((k.elev || 0) < r.top + 3 && (k.elev || 0) + k.h > r.top + 0.01)) return;
    const gap = dir < 0 ? at - (k.off + k.w) : k.off - at;
    if (gap > -0.5 && gap < room) room = Math.max(0, gap);
  });
  return room;
}
function genTopFit(g, r, runs, ov) {
  const u = typeof topUnder === 'function' ? topUnder(r) : null; if (!u) return;
  const hand = g.hand || {}, run = { wall: r.wall, side: r.side, start: u.lo, end: u.hi, top: r.top, bottom: r.bottom, cabs: u.ids };
  const span = q => [q.start - (q.ovS || 0), q.end + (q.ovE || 0)];
  const beside = (a, b) => runs.some(q => q !== r && q.on !== false && q.wall === r.wall && q.side === r.side && Math.abs(q.top - r.top) < 0.5 &&
    (([q0, q1]) => Math.min(q1, Math.max(a, b) + 0.5) - Math.max(q0, Math.min(a, b) - 0.5) > 0)(span(q)));
  [['S', -1, u.lo], ['E', 1, u.hi]].forEach(([e, dir, face]) => {
    if (hand[e] || has(g, 'j' + e)) return;
    const pan = ctEndPanel(run, e), outer = face + dir * pan, want = endBlocked(run, face, dir) || ctEndUp(run, e) ? outer : outer + dir * Math.min(ov, ctEndRoom(run, outer, dir));
    const at = e === 'S' ? r.start : r.end, past = (at - want) * dir, inside = (face - at) * dir;
    if (past > TOP_FIT_REACH || inside > TOP_FIT_REACH || beside(at, want)) return;
    if (e === 'S') r.start = r3(want); else r.end = r3(want);
  });
  r.len = r3(r.end - r.start);
  // 0.64.520 (Ayden 2026-12-17, Covered Bridge: "the island countertop is floating just a little"): a placed top sits on
  // the cabinets under it. Bid/Mozaik/chat tops came in with their own height (CB 34 13/16 over 34 1/2 boxes, 5/16" of
  // air under every hand-placed top); within the 1" topUnder already reads as "on them" the top now drops or rises onto
  // the box tops, unless its height was set by hand (item bar height, elevation drag: hand.Z).
  if (!hand.Z && u.z !== null && Math.abs(u.z - r.top) > 0.01) { r.top = r.bottom = u.z; }
  if (!hand.F) { const want = u.d + ov, front = r.back + r.depth; if (Math.abs(front - want) <= TOP_FIT_REACH) r.depth = r3(want - r.back); }
}
// How far behind an island top's cabinets the island's back panel reaches (the line's thickness plus the panel), or 0:
// an upright panel shape on the other side of an island line, along the top and standing up under it.
function islandTopBack(r) {
  const w = wall(r.wall); if (!w || !(w.island || w.hidden)) return 0;
  const a0 = r.start, a1 = r.end;
  const bk = (S.shapes || []).filter(s => s.wall === r.wall && (+s.side || 1) === -r.side && s.plane === 'upright' && +s.thick > 0 && +s.thick <= 2
    && !(typeof shapeLeg === 'function' && shapeLeg(s)) && (s.pts || []).length).filter(s => {
    const b = shapeBox(s.pts), s0 = (+s.off || 0) + b.x0, s1 = (+s.off || 0) + b.x1, top = (+s.elev || 0) + b.y1;
    return Math.min(s1, a1) - Math.max(s0, a0) > 1 && Math.abs(top - r.top) < 3;
  });
  if (!bk.length) return 0;
  // Cabinets back to back on the other side carry their own top there.
  if (S.cabinets.some(k => k.wall === r.wall && k.side === -r.side && k.cat === 'Base' && Math.min(k.off + k.w, a1) - Math.max(k.off, a0) > 1)) return 0;
  return r3((+w.thick || 0) + Math.max(...bk.map(s => (+s.outset || 0) + +s.thick)));
}
// How thick the applied end panel is on a run's end cabinet at that end (0 when none reaches up under the top).
function ctEndPP(r, e) {
  const at = e === 'S' ? r.start : r.end, c = r.cabs.map(id => S.cabinets.find(x => x.id === id)).find(k => k && Math.abs((e === 'S' ? k.off : k.off + k.w) - at) < 0.3);
  if (!c || typeof panelPieces !== 'function') return null;
  const end = (e === 'S') === (c.side === 1) ? 'L' : 'R', pp = panelPieces(c, end);
  return pp && pp.length ? { c, z1: Math.max(...pp.map(p => p.z1)) } : null;
}
// 0.64.531: an end panel that runs up past the box (Runs up past the top, layout.js panelUpZ) stands beside the top: the
// top stops against it, no overhang and not over the panel.
function ctEndUp(r, e) { const q = ctEndPP(r, e); return !!q && q.z1 > q.c.h + 0.5; }
function ctEndPanel(r, e) {
  const q = ctEndPP(r, e);
  return q && q.z1 >= q.c.h - 0.5 && q.z1 <= q.c.h + 0.5 ? +panelThick(q.c) || 0 : 0;
}
// Stretches [a0, a1] along the wall where a top's backsplash runs: its length less the cabinets sitting on the top.
// 0.63.64 (Ayden 2026-11-25, Argil: "backsplash doesnt end at the cabinet"): any cabinet standing where the backsplash
// goes cuts it, on this wall or the wall around the corner (an open tall in the corner over the end of the top), sitting
// on the top or standing on the floor: its plan outline over the backsplash strip and its height past the top.
function bsSegsOf(r, onTop) {
  const w = wall(r.wall), g = wg(w), b0 = w.thick / 2 + (r.back || 0), b1 = b0 + 1.01, hi = has(r, 'bsHi') ? r.bsHi : r.end, lo = has(r, 'bsLo') ? r.bsLo : r.start, top = onTop + Math.max(r.bs, 0.5);
  const cut = S.cabinets.filter(k => !k.autoOf && !r.cabs.includes(k.id) && (k.elev || 0) < top - 0.01 && (k.elev || 0) + k.h > onTop + 0.01).flatMap(k => {
    // 0.64.333: a Mozaik piece with no fronts cuts it only where its boards are.
    const bp = mozBoardPolys(k, (a0, a1) => a0 < top - 0.01 && a1 > onTop + 0.01);
    return bp ? bp : [cabPoly(k)];
  }).map(poly => {
    if (!poly) return null;
    const a = poly.map(q => (q.x - w.x1) * g.u.x + (q.y - w.y1) * g.u.y), b = poly.map(q => ((q.x - w.x1) * g.n.x + (q.y - w.y1) * g.n.y) * r.side);
    if (Math.min(...b) > b1 - 0.01 || Math.max(...b) < b0 + 0.01) return null;
    return [Math.max(lo, Math.min(...a)), Math.min(hi, Math.max(...a))];
  }).filter(s => s && s[1] - s[0] > 0.01).sort((x, y) => x[0] - y[0]);
  const out = []; let at = lo;
  cut.forEach(([a, b]) => { if (a - at > 0.25) out.push([r3(at), r3(a)]); at = Math.max(at, b); });
  if (hi - at > 0.25) out.push([r3(at), r3(hi)]);
  /* 0.64.513 (Ayden 2026-12-17, Covered Bridge range wall: a stone "trim piece" standing beside the hutch on the counter):
     at an open end of the top (no wall, no corner joint), a cabinet standing on the top near that end left the backsplash
     a stub between the top's end and the cabinet: just the end overhang and the end panel, a few inches of splash with
     its ledge on top, standing out in the air. A stretch that runs from an open end only up to a cabinet standing on the
     top, no longer than the overhang + an end panel + a little (6"), is not a backsplash: it is left off. Every top. */
  const j = r.joints || {}, stub = 6;
  if (out.length && !r.blockS && !j.S && Math.abs(out[0][0] - lo) < 0.01 && out[0][1] < hi - 0.01 && out[0][1] - out[0][0] <= stub) out.shift();
  if (out.length && !r.blockE && !j.E && Math.abs(out[out.length - 1][1] - hi) < 0.01 && out[out.length - 1][0] > lo + 0.01 && out[out.length - 1][1] - out[out.length - 1][0] <= stub) out.pop();
  return out;
}

/* ---------- Molding runs ---------- */
// Auto runs follow the cabinets: a run breaks where the cabinet depth or top changes. Each end either dies into a
// wall or a cabinet that covers it, turns back along the cabinet side to the wall (a return), turns back only as far
// as a shallower neighbor's face (a short return), or meets the run on the other wall of an inside corner.
// Every run carries: fz (front of the doors), extS / extE (how far the front piece goes past the run's ends),
// backS / backE (where a return stops, out from the wall face), front, returns and len.
const moldCabD = c => (angledCorner(c) ? cornerLeg(c) : c.d) + (c.outset || 0);
// 0.63.97 (Ayden 2026-11-26: "the molding goes back to the wall when it doesn't need to"): runs follow the faces the
// molding sits on, not the cabinet boxes. A panel or filler has no doors, so its face is its own front (made flush with
// the doors); a cabinet's face is its doors, 3/4 + the door gap past the box. Faces within 1/4" are one run, so a filler
// or panel beside the cabinets no longer breaks the run into pieces that each return to the wall. Base molding sits on
// the box front, so for base runs every face is the box (or panel) front.
// 0.64.197 (Covered Bridge fridge): an appliance panel front or pocket doors are the fronts themselves, so their face is
// their own front even when they carry rows (a top panel over a door pair).
// 0.64.207 (Ayden 2026-12-04, Covered Bridge pantry: "molding is floating all over this room"): open shelving (every row
// open) has no doors either, so its crown sits on the box front instead of 7/8" out in the air.
const moldNoFront = c => !!c.autoOf || c.made === 'apfront' || c.made === 'pocketdoors' || (noAutoEnds(c) && !(c.rows || []).length) || ((c.rows || []).length > 0 && c.rows.every(r => r.type === 'open'));
const moldFace = (c, base) => moldCabD(c) + (base || moldNoFront(c) ? 0 : 0.75 + jobFrontOff());
const MOLD_FACE_TOL = 0.25;
// Automatic end panel pieces carry their cabinet's molding, so the crown runs over them instead of stopping at a 3/4" gap.
// 0.64.310 (Ayden 2026-12-09, Covered Bridge hutches #108/#109, #111/#112: "molding doesnt miter and return back to the
// wall"): a stack's end panels belong to the lower cabinet and run up the whole stack, but the crown is on the top one
// (stackedOver), so the panels carried no crown, stood beside the run as neighbours flush with its face, and both ends
// stopped flat. A panel piece that reaches the top of its cabinet's stack carries the crown of the cabinet on top, so
// the run reaches over it and returns down its side like any end panel.
/* 0.64.620 (Ayden 2026-12-19, Refuge on the home PC: the floating shelves looked like open channels with a lip): a
   floating shelf or mantel (a Mozaik fold product, group shelf/mantel) carried the crown or Cmold picked for the uppers
   beside it, so a molding run stood along its top front edge like a lip. Every molding run (crown, base, light rail)
   asks moldOf, so these never carry one, whatever was picked on them. */
const moldNeverG = new Map();
const moldNever = c => {
  if (!c || !c.moz || typeof mozDef !== 'function') return false;
  if (!moldNeverG.has(c.moz)) moldNeverG.set(c.moz, ['shelf', 'mantel'].includes((mozDef(c.moz) || {}).group));
  return moldNeverG.get(c.moz);
};
function moldOf(c, key) { if (moldNever(c)) return null; const t = moldSrc(c, key); return t ? t[key] : null; }
// The cabinet whose molding pick a cabinet (or an automatic panel piece) carries.
function moldSrc(c, key) {
  if (c[key]) return c;
  const k = c.autoOf && S.cabinets.find(x => x.id === c.autoOf); if (!k) return null;
  if (k[key]) return k;
  if (key !== 'molding') return null;
  let t = k; for (let i = 0, n; i < 8 && (n = stackedOver(t)); i++) t = n;
  return t !== k && t[key] && Math.abs(c.elev + c.h - (t.elev + t.h)) <= 0.5 ? t : null;
}
/* 0.64.337 (Ayden 2026-12-11, Argil: "there are two moldings one above the other, can we make a tier system so we can
   draw that"): a top molding can carry tiers, more moldings stacked one on the other (a flat Cmold band on the doors,
   then a crown on the band). c.moldTiers (or a placed run's g.tiers) = [{ mold, lap }], bottom to top, above the
   cabinet's own molding (tier 1). Each tier is a run of its own (r.tier = 2, 3...) built from the one under it: same
   ends and returns, its back on the lower tier's face, standing on the lower tier's top or lapped lap" down over its
   face (Mozaik sets crown 1" down on a 5" flat). So pricing, the cut list, plan, elevation, 3D and print take each tier
   as a run with its own profile, and the corners, edits and returns follow the run under it. */
/* 0.64.346 (Ayden 2026-12-11: "put it in tops and molding as well so i can access it and change it for the whole job"):
   one stack of tiers for the job (S.job.defaults.moldTiers), a room's own (room.settings.moldTiers), or a cabinet's own
   (c.moldTiers, set from a run's Tiers list). A cabinet with no list of its own takes its room's, the room the job's,
   like every other pick. moldUp raises the bottom molding off the cabinet tops the same way (job, room; a run's own dz). */
const moldTiersOwn = o => !o ? null : Array.isArray(o.moldTiers) ? o.moldTiers : o.moldTier ? [{ mold: o.moldTier }] : null;
function moldStack(r) {
  const rm = r || (typeof curRoom === 'function' ? curRoom() : null), rs = (rm && rm.settings) || {}, d = S.job.defaults || {};
  return { tiers: moldTiersOwn(rs) || moldTiersOwn(d) || [], up: has(rs, 'moldUp') ? +rs.moldUp || 0 : +d.moldUp || 0, own: !!moldTiersOwn(rs), ownUp: has(rs, 'moldUp') };
}
function moldTiersOf(c) {
  const t = c && moldSrc(c, 'molding'); if (!t) return [];
  // A cabinet's own list wins; with none it stacks the room's tiers, unless its own molding is already the stack's first
  // tier (a ceiling trim product carrying the crown itself).
  const S0 = moldStack().tiers, L = Array.isArray(t.moldTiers) ? t.moldTiers : S0.length && S0[0] && S0[0].mold === t.molding ? [] : S0;
  return L.filter(x => x && molding(x.mold) && !molding(x.mold).base);
}
/* 0.64.346 (Ayden 2026-12-11: "have it ask for a height from the bottom of the other crown so that way i can stack the
   crown however i want"): a tier's up = inches from the bottom of the molding under it to its own bottom. Older tiers
   kept lap (how far it laps down over the one below) = the lower molding's height - up. */
const moldTierUp = (lowH, t) => t && t.up !== undefined && t.up !== null && t.up !== '' ? Math.max(0, +t.up || 0) : lowH - Math.min(Math.max(0, +(t && t.lap) || 0), lowH);
/* 0.64.484 (Ayden 2026-12-16: "we use an L shaped piece identical system to our fillers where we have the filler and
   return, we use them as cmold and when there is crown we use it because crown needs cmold"). Two parts, one system:
   - Cmold is built like a filler: an L, the face board flush with the doors (on the door tops, 0.64.256/0.64.295) and a
     return lying back on the cabinet top behind it, FILLER_RET deep like the filler's return (layout.js). Each Cmold run
     carries it as lret: 3D draws the L in every piece (front, end returns, corners, mitered as one), the material list
     counts both boards, print says so. Its price is still the price sheet's Cmold per foot.
   - Crown always stands on Cmold: a cabinet (or a drawn run) whose molding is a crown gets the job's Cmold as its bottom
     run and the crown as the tier on it (moldLayersOf), through the tier system (0.64.337), so the ends, returns, staggers,
     corners, run edits, plan, elevation, price and print treat both like any stacked molding. The crown sits on the Cmold
     face (flush with the doors, where it stood before), crownCmoldUp from the Cmold's bottom (Settings › Product rules ›
     Molding; 1/2" lines a 3 1/2" crown's top up with a 4" Cmold's). Product rule crownCmold switches it per shop / job.
     Soffit crown (soffits.js) is nailed to the soffit and gets none. */
const moldIsCmold = m => moldFlat(m) && (m.id === 'mo-cmold' || /^\s*c[\s-]?mold\b/i.test(m.name || ''));
const moldLRet = m => moldIsCmold(m) ? FILLER_RET : 0;
const moldNeedsCmold = m => !!m && m.profile === 'crown' && !m.base && !m.bottom && !m.fill;
const jobCmold = () => molding('mo-cmold') || (S.moldings || []).find(moldIsCmold) || null;
// The Cmold a crown stands on, or null (not a crown, the rule is off, the job has no Cmold).
function crownCmoldFor(m) {
  if (!moldNeedsCmold(m) || (typeof ruleOn === 'function' && !ruleOn('crownCmold'))) return null;
  const cm = jobCmold(); return cm && cm.id !== m.id ? cm : null;
}
function crownCmoldUp() {
  const j = ((S.job || {}).rules || {}).crownUp;
  if (j !== undefined && j !== '' && j !== null && isFinite(+j) && +j >= 0) return +j;
  const v = typeof shopVal === 'function' ? +shopVal('crownUp') : NaN;
  return isFinite(v) && v >= 0 ? v : 0.5;
}
const crownCmold = c => { const t = c && moldSrc(c, 'molding'); return t && !t.moz ? crownCmoldFor(molding(t.molding)) : null; };
// The molding a cabinet's top run is built from: its Cmold when its molding is a crown, else its molding.
const moldBottomOf = c => { const cm = crownCmold(c); return cm ? cm.id : moldOf(c, 'molding'); };
// Its tiers, bottom up: the crown on the Cmold first, then the tiers it was given.
function moldLayersOf(c) {
  const cm = crownCmold(c), L = moldTiersOf(c); if (!cm) return L;
  return [{ mold: moldOf(c, 'molding'), up: crownCmoldUp(), auto: true }].concat(L);
}
const moldTierSig = c => moldLayersOf(c).map(x => x.mold + ':' + (x.up !== undefined && x.up !== null && x.up !== '' ? 'u' + (+x.up || 0) : +x.lap || 0)).join(',');
// The tier standing on run prev (a run or a tier): n is its tier number (2 for the first one above).
function moldTierRun(prev, t, n) {
  const m = molding(t.mold); if (!m || m.base) return null;
  // 0.64.664 (Ayden 2026-12-22, Covered Bridge: crowns "no clipping through each other"): up from where the board under it
  // would stand on the cabinet top. A flat board that drops down onto its doors (prev.drop, the doors' top reveal) took the
  // tier down with it, so the crown over uppers with a 1/4" reveal stood 1/8" under the crown of the 1/8"-reveal fridge
  // column beside it (same cabinet tops) and the two met out of line at their corner, one through the other.
  const w = wall(prev.wall), up = moldTierUp(prev.h, t), lap = Math.max(0, prev.h - up), z = prev.z + (+prev.drop || 0) + up;
  const h = m.fill ? Math.max(0.5, Math.min(12, ((w && w.height) || z + m.h) - z)) : m.h;
  // Its back on the lower tier's face: a flat board's face is the run face (it is inset), anything else stands out its depth.
  const fz = prev.fz - (prev.inset || 0) + (prev.m.d || 0), md = m.d || 0;
  // 0.64.484: an end that reaches over a gap to the cabinet beside it (ext, 0.64.432) reaches it on every tier; a short
  // return back to a shallower run's molding comes back to that run's same tier, standing md further out than the one
  // under it (it came back to a cabinet with no molding: its door face, the same for every tier).
  const tb = e => prev['back' + e] > 0 && prev['backRun' + e] ? prev['back' + e] + md : prev['back' + e] || 0;
  const q = { ...prev, tier: n, m, k: m.id, h, z, fz, inset: moldFlat(m) ? md : 0, lret: moldLRet(m), lap, up, extS: prev.retS ? md : prev.extS || 0, extE: prev.retE ? md : prev.extE || 0,
    backS: tb('S'), backE: tb('E'), lo: z, hi: z + h };
  delete q.drop; delete q.mkey; delete q.parent;
  return q;
}
function moldingRuns() { return moldingRunsAll(); }
// 0.63.46 (Ayden 2026-11-25: "from the molding tab auto add bases as well"): base molding is its own pick on a cabinet
// (c.baseMold), so a cabinet can have crown on top and base at the floor. A base run sits on the floor (the cabinet's
// bottom), its back against the cabinet face (flush with the box front, over the toe space), and ends the same way crown
// does: returns at open ends, short returns to a shallower neighbor, butts at inside corners, stops at appliances.
// 0.64.190 (Ayden 2026-12-03, Covered Bridge hutch: "the cmold is applied twice in the center of the cabinet"): a
// cabinet with another standing right on its top (a stacked upper or stacker) gets no crown; the top one carries it.
function stackedOver(c) {
  if (!c || c.cat === 'Base') return null;
  const top = c.elev + c.h;
  return (S.cabinets || []).find(k => k !== c && !k.autoOf && k.wall === c.wall && (k.side || 1) === (c.side || 1) && Math.abs(k.elev - top) <= 0.5
    && Math.min(k.off + k.w, c.off + c.w) - Math.max(k.off, c.off) >= Math.min(k.w, c.w) / 2) || null;
}
/* 0.64.346 (Ayden 2026-12-11, Argil kitchen: "tiered molding didnt put it stacked on my moulding at all, just put it on
   the island"): Auto build molding measured "how close to the ceiling" against the cabinet's own wall. An island stands
   on a hidden wall only as high as the island (34 1/2"), so the island's applied-door end panels (filed as Tall, 35"
   high) were "at the ceiling", took the crown, and the crown tier then stood up off the island top. Every Auto build
   test now asks this one rule: the ceiling is the room's for islands and hidden/low walls, and a cabinet whose top does
   not clear the base cabinets' counter (base top + 3") is never an upper or a tall that reaches up: Auto build takes
   its automatic molding back off (one it was given by hand stays). */
function moldCeilGap(c) {
  const w = wall(c.wall); if (!w) return Infinity;
  const top = c.elev + c.h;
  const baseTop = Math.max(34.5, ...(S.cabinets || []).filter(k => k.cat === 'Base' && !k.autoOf && k.elev < 1).map(k => k.elev + k.h));
  if (top <= baseTop + 3) return Infinity;
  const ceil = w.island || w.hidden || (w.height || 0) < top ? (typeof ceilHeight === 'function' ? ceilHeight() : 96) : w.height;
  // 0.64.430: tight under a soffit (soffits.js) there is no room for crown; the soffit carries its own.
  const sb = typeof soffitBottomOver === 'function' ? soffitBottomOver(c) : Infinity;
  if (isFinite(sb)) { if (sb - top < 1) return Infinity; return Math.min(ceil, sb) - top; }
  return ceil - top;
}
/* 0.64.432 (Ayden 2026-12-15, Covered Bridge scullery from above: "all of these moldings in the scullery run into the
   back"): a run ended wherever the next cabinet was more than 1/4" (runs) or 1/2" (moldEnd) away. The scullery uppers
   stand 3/4" apart and the oven tower 1/2" past the last upper, so each end there turned a return back to the wall: two
   returns crossed the 3/4" gap on top of each other (each one stands its molding's depth past the box), and the tower's
   return ran right across the upper's top into the wall. A molding stands its own depth (m.d) past a cabinet end, so:
   - two cabinets carrying the same molding on the same face join one run across any gap narrower than both returns
     (2 x m.d): the returns would hit each other, the molding runs on across instead (moldGapJoin, runsBy);
   - a run end finds the cabinet beside it anywhere within its molding's depth, the room its return needs (moldNear,
     moldEnd): a flush or deeper neighbour stops it square (the front piece reaches over the gap to it), a shallower one
     takes the short return back to that cabinet's molding or doors. */
const moldGapJoin = k => { const m = molding(String(k).split('@')[0]); return m ? 2 * (m.d || 0) : 0; };
// 0.64.440 (Covered Bridge walk-through doors, Ayden 2026-12-15 "make the opening 92" like the tall"): a door or opening in
// the wall whose head lines up with the tops of crowned cabinets touching it on both sides (cabinet-faced walk-through
// doors between talls) carries their crown across it as one run, like the gap rule above. Any other doorway still stops it.
function moldDoorBridges() {
  const out = [];
  (S.fixtures || []).filter(f => (f.kind === 'door' || f.kind === 'opening') && wall(f.wall)).forEach(f => {
    // 0.64.555: Cabinet doors hung out in front of the wall top out with the cabinet beside them (roomdoors.js cabLeafSpan),
    // so its top is the head the crown runs across, whatever the opening behind them.
    const sp = typeof cabLeafSpan === 'function' && typeof fixtInner === 'function' ? cabLeafSpan(f, fixtInner(f)[2], fixtInner(f)[3]) : null;
    const top = sp && sp.top !== null ? sp.top : (+f.elev || 0) + (+f.h || 0), a0 = +f.off || 0, a1 = a0 + (+f.w || 0);
    [1, -1].forEach(side => {
      const near = (at, dir) => S.cabinets.find(c => c.wall === f.wall && (c.side || 1) === side && !c.autoOf && molding(moldOf(c, 'molding')) && !stackedOver(c)
        && Math.abs((dir < 0 ? c.off + c.w : c.off) - at) <= 1 && Math.abs(c.elev + c.h - top) < 0.05);
      const L = near(a0, -1), R = near(a1, 1);
      if (L && R && moldOf(L, 'molding') === moldOf(R, 'molding')) out.push({ bridge: true, door: f.id, wall: f.wall, side, off: L.off + L.w, w: R.off - (L.off + L.w), d: 0 });
    });
  });
  return out;
}
const moldNear = r => Math.max(0.5, (r.m && r.m.d) || 0);
function moldingRunsAll() {
  const sameFace = base => (cur, c, k) => cur.k === k && Math.abs(Math.max(...cur.cabs.map(id => moldFace(S.cabinets.find(x => x.id === id), base))) - moldFace(c, base)) <= MOLD_FACE_TOL;
  // 0.64.254: 45° and 90° corners get their own runs that follow their angled faces (cornerMoldRuns below).
  // 0.64.337: cabinets with different tiers make separate runs (the key carries the tiers after '@').
  // 0.64.501 (Ayden 2026-12-16, Covered Bridge pantry: "you can see through the filler at the very top, the molding should
  // meet in that corner and be miterfolded so you would never see it"): a corner filler is the corner itself, not a cabinet
  // along the wall. It carried its own straight crown run across its whole width, deeper than the cabinets either side,
  // with a return, and the two neighbours' crowns met behind it. It now carries none: the crowns of the cabinets on the
  // two walls run on over it and meet mitered at the corner (moldCorners), like over any inside corner.
  const top = runsBy(c => !!molding(moldOf(c, 'molding')) && !stackedOver(c) && !moldCornerCab(c) && !(typeof isCornerFiller === 'function' && isCornerFiller(c)), c => { const k = moldBottomOf(c), t = moldTierSig(c); return t ? k + '@' + t : k; }, moldDoorBridges(), false, sameFace(false), moldGapJoin);
  // 0.64.481: a post's base wraps round it on its own (postMoldRuns), so it is not part of a run along the wall.
  const base = runsBy(c => !!molding(moldOf(c, 'baseMold')) && !moldCornerCab(c) && !moldPostCab(c), c => moldOf(c, 'baseMold'), null, true, sameFace(true), moldGapJoin);
  base.forEach(r => { r.base = true; });
  // 0.64.570: a light rail of its own under the uppers (c.railMold, Trim style), beside the crown on top: a run along the
  // bottom of the wall cabinets, built like a light rail molding (m.bottom) and ended the same way.
  const rail = S.cabinets.some(c => c.railMold) ? runsBy(c => !!molding(moldOf(c, 'railMold')) && !moldCornerCab(c) && !(typeof isCornerFiller === 'function' && isCornerFiller(c)), c => moldOf(c, 'railMold'), null, true, sameFace(false), moldGapJoin) : [];
  rail.forEach(r => { r.rail = true; });
  const runs = top.concat(base, rail);
  runs.forEach(r => { r.face = Math.max(...r.cabs.map(id => moldFace(S.cabinets.find(x => x.id === id), r.base))); });
  // 0.64.256 (Ayden 2026-12-07: "it needs to start on top of the panels"): an end panel drawn on a cabinet's end (not a
  // separate piece) stands its thickness past the box, so the run reaches over it and its return sits on the panel.
  runs.forEach(r => {
    const cs = r.cabs.map(id => S.cabinets.find(x => x.id === id)).filter(Boolean);
    const endPan = (c, e) => { try { return typeof hasPanel === 'function' && (hasPanel(c, e) || (typeof panelCarried === 'function' && panelCarried(c, e))) ? panelThick(c) : 0; } catch (_) { return 0; } };
    const first = cs.find(c => Math.abs(c.off - r.start) < 0.05), last = cs.find(c => Math.abs(c.off + c.w - r.end) < 0.05);
    r.panS = first ? endPan(first, r.side === 1 ? 'L' : 'R') : 0; r.panE = last ? endPan(last, r.side === 1 ? 'R' : 'L') : 0;
  });
  runs.forEach(r => {
    r.k = String(r.k).split('@')[0];
    const m = molding(r.k), w = wall(r.wall);
    r.m = m;
    if (r.base) {
      r.h = m.h; r.z = r.bottom; r.fz = r.face;
      r.lo = r.z - 0.01; r.hi = r.z + r.h;
      return;
    }
    r.h = m.fill ? Math.max(0.5, Math.min(12, w.height - r.top)) : m.h;
    r.z = m.bottom || r.rail ? r.bottom - r.h : r.top + moldStack().up;
    r.fz = r.face; // 0.63.91: on the door faces, which stand 1/8 off the cabinet (0.63.97: a panel's own front)
    // 0.64.256 (Ayden 2026-12-07, Cmold on a run of uppers: "still the molding is on the outside", "it needs to start on
    // top of the panels and above the doors"): a flat molding (Cmold, flat band) has no projection to lean out with, so
    // it stands right on top of the doors and end panels, its face flush with theirs, instead of 3/4" out in front of
    // them and wrapped round the ends. inset = how far its outline moves back in (3D, plan, elevation and lengths).
    r.inset = moldFlat(m) ? m.d || 0 : 0;
    r.lret = moldLRet(m); // 0.64.484: Cmold is an L (face + return on the cabinet top)
    // 0.64.295 (Ayden 2026-12-07, Connole in Blender: "some of the molding there is like black voids"): the doors stop
    // their top reveal (1/8"-1/4") under the cabinet top, so a flat board laid at the cabinet top left a dark slot between
    // the door tops and the board. It sits down on the door tops (the lowest drop the run's doors allow).
    if (r.inset && !m.bottom && !r.rail) {
      const ds = r.cabs.map(id => S.cabinets.find(x => x.id === id)).filter(Boolean).map(c => moldDrop(c, true)).filter(isFinite);
      const drop = ds.length ? Math.min(...ds) : 0;
      if (drop > 0.01) { r.drop = r3(drop); r.z -= r.drop; }
    }
    // The heights a neighbor has to fill to stop this run: the molding itself plus the edge it sits on.
    r.lo = m.bottom || r.rail ? r.z : r.top - 0.01; r.hi = m.bottom || r.rail ? r.bottom + 0.01 : r.z + r.h;
  });
  runs.forEach(r => {
    ['S', 'E'].forEach(e => {
      const at = e === 'S' ? r.start : r.end, n = moldEnd(r, at, e === 'S' ? -1 : 1, runs);
      r['ret' + e] = n.ret; r['back' + e] = n.back || 0; r['backRun' + e] = !!n.run; r['ext' + e] = n.ret ? r.m.d : n.gap || 0;
    });
  });
  // The ends were found from the cabinet boxes; now the runs reach over their end panels (above).
  // 0.64.432: an end that reaches over a gap to its neighbour (ext) reaches that much less past its end panel.
  runs.forEach(r => { r.start -= r.panS || 0; r.end += r.panE || 0; if (!r.retS) r.extS = Math.max(0, r.extS - (r.panS || 0)); if (!r.retE) r.extE = Math.max(0, r.extE - (r.panE || 0)); });
  // 0.64.337: the tiers stacked on each top run (their corners are worked out with the others below).
  const tiers = [];
  runs.forEach(r => {
    if (r.base || r.rail || r.m.bottom) return;
    const c0 = r.cabs.map(id => S.cabinets.find(x => x.id === id)).find(Boolean);
    let prev = r; moldLayersOf(c0).forEach((t, i) => { const q = moldTierRun(prev, t, i + 2); if (q) { tiers.push(q); prev = q; } });
  });
  runs.push(...tiers);
  const corners = cornerMoldRuns(runs);
  runs.push(...corners);
  moldCorners(runs);
  runs.push(...postMoldRuns(runs));
  // 0.64.253: runs edited by hand (moved ends, returns, split, deleted; moldgrips.js).
  if (typeof moldEditsApply === 'function') { const kept = moldEditsApply(runs); runs.length = 0; runs.push(...kept); }
  runs.forEach(moldLens);
  (S.genMolds || []).forEach(g => {
    const m0 = molding(g.mold || roomSet('molding')); if (!m0 || !wall(g.wall)) return;
    // 0.64.484: a drawn crown stands on Cmold too (a soffit's crown is nailed to the soffit): the Cmold where the crown was
    // drawn, its face where the crown's back was, the crown on it.
    // 0.64.590: crown run at the ceiling line (g.ceil, a room's crown all the way around) is nailed to the wall and ceiling too.
    const cm = !g.sof && !g.ceil && crownCmoldFor(m0), m = cm || m0;
    const start = +g.off || 0, run = Math.max(0.25, +g.len || 0), d = +g.d || 0, retS = !!g.retS, retE = !!g.retE;
    const r = { generic: g.id, mkey: 'g.' + g.id, wall: g.wall, side: +g.side || 1, start, end: start + run, top: +g.z || 0, bottom: +g.z || 0, d, cabs: [], k: m.id, m, retS, retE, h: m.h, z: +g.z || 0,
      fz: d + 0.75, backS: +g.backS || 0, backE: +g.backE || 0, extS: retS ? m.d : 0, extE: retE ? m.d : 0, ...(cm ? { inset: cm.d || 0, lret: moldLRet(cm) } : {}) };
    moldLens(r); runs.push(r);
    let prev = r; (cm ? [{ mold: m0.id, up: crownCmoldUp(), auto: true }] : []).concat(g.tiers || []).forEach((t, i) => { const q = moldTierRun(prev, t, i + 2); if (!q) return; q.mkey = 'g.' + g.id + '^' + q.tier; moldLens(q); runs.push(q); prev = q; });
  });
  // 0.64.599 (Ayden 2026-12-19, Covered Bridge pantry: "crown doesnt look mitered to form smooth joints and some to join at
  // all"): placed runs (a room's crown all the way around, a soffit's crown) were added after the corners were worked out,
  // so where two of them met in a corner each just stopped square at its wall's end. They get their corners now: inside
  // corners as the cabinet runs do, and outside corners (round a wall's end) mitered on the corner line.
  if ((S.genMolds || []).length) { moldCorners(runs, true); runs.forEach(r => { if (r.generic) moldLens(r); }); }
  return runs;
}
function moldLens(r) {
  if (r.corner) return;
  const md = r.m.d, ins = r.inset || 0;
  r.front = (r.end - r.start) + r.extS + r.extE - (r.retS ? ins : 0) - (r.retE ? ins : 0);
  r.returns = (r.retS ? Math.max(0, r.fz - r.backS) + md - ins : 0) + (r.retE ? Math.max(0, r.fz - r.backE) + md - ins : 0);
  r.len = r.front + r.returns;
}
// A run's outline in the plan: the front piece and its returns.
function moldPlanPts(r) {
  const w = wall(r.wall); if (!w) return null;
  if (r.corner) { const fr = moldFrame(w, r.side, r.frame.left, r.frame.out), o = moldPathOuter(r); return r.path.map(p => fr.w(p.x, p.z)).concat(o.reverse().map(p => fr.w(p.x, p.z))); }
  const g = wg(w), f = w.thick / 2, md = r.m.d, P = (a, b) => wallPt(w, g, r.side, a, f + b);
  const ins = r.inset || 0, a0 = r.start - r.extS + (r.retS ? ins : 0), a1 = r.end + r.extE - (r.retE ? ins : 0), fz = r.fz - ins, fo = fz + md;
  // 0.64.254: an end cut to meet a corner's crown has its outer edge on the cut line.
  const o0 = a0 - (r.retS ? 0 : r.mjS || 0) * md, o1 = a1 + (r.retE ? 0 : r.mjE || 0) * md;
  return [...(r.retS ? [P(a0, r.backS)] : [P(a0, fz)]), P(o0, fo), P(o1, fo), ...(r.retE ? [P(a1, r.backE), P(a1 - md, r.backE), P(a1 - md, fz)] : [P(a1, fz)]), ...(r.retS ? [P(a0 + md, fz), P(a0 + md, r.backS)] : [])];
}
// One end of an auto run. dir -1 is the start, 1 the end.
function moldEnd(r, at, dir, runs) {
  const w = wall(r.wall), L = wg(w).L, f = w.thick / 2, band = { wall: r.wall, side: r.side, top: r.hi, bottom: r.lo };
  // A wall end stops it only where another wall joins (a wall that just ends leaves the cabinet side open).
  // 0.64.442: only a shown wall right past the end stops it (wallShutAt), not any wall sharing the wall's end point.
  if ((at <= f + 0.5 || at >= L - f - 0.5) && wallShutAt(w, r.side, at, dir, r.fz / 2)) return { ret: false };
  if (capsOf(w).some(cp => cp.side === r.side && (Math.abs(cp.a0 - at) < 0.5 || Math.abs(cp.a1 - at) < 0.5) && cp.height > r.lo)) return { ret: false };
  if (typeof fixtBlocksEnd === 'function' && fixtBlocksEnd(band, at, dir)) return { ret: false };
  // Base molding also stops at a dishwasher or other appliance that slides in under the counter.
  if (r.base && typeof fixtList === 'function' && fixtList().some(f => fixtFloor(f) && !fixtLoose(f) && f.wall === r.wall && f.side === r.side && (+f.elev || 0) < r.hi && Math.abs((dir < 0 ? f.off + f.w : f.off) - at) < 0.5)) return { ret: false };
  // The deepest cabinet right beside this end that reaches the molding's height.
  // 0.64.432: anywhere within the molding's depth (moldNear): closer than that, a return would run into it.
  let nd = -1, gap = 0; const near = moldNear(r);
  S.cabinets.forEach(k => {
    if (k.wall !== r.wall || k.side !== r.side || r.cabs.includes(k.id) || !(k.elev < r.hi && k.elev + k.h > r.lo)) return;
    const fl = fillersOf(k), e = dir < 0 ? Math.max(k.off + k.w, ...fl.map(x => x.a1)) : Math.min(k.off, ...fl.map(x => x.a0));
    const g = (e - at) * dir; // how far past this end it starts (- = it overlaps the end)
    if (g > -0.5 && g < near) { const f = moldFace(k, r.base); if (f > nd) { nd = f; gap = Math.max(0, g); } }
  });
  // 0.64.481: a leg (an upright shape) standing right at the end stops a base run the same way: the base meets it.
  if (r.base) moldPostItems(true).forEach(p => {
    if (!p.shape || p.w.id !== r.wall || p.side !== r.side || !(p.elev < r.hi && p.elev + p.H > r.lo)) return;
    const g = ((dir < 0 ? p.off + p.W : p.off) - at) * dir, f = p.outset + p.D;
    if (g > -0.5 && g < near && f > nd) { nd = f; gap = Math.max(0, g); }
  });
  if (nd < 0) return { ret: true, back: 0 };
  if (nd >= r.fz - MOLD_FACE_TOL) return { ret: false, gap };
  // A shallower neighbor: the return comes back to its doors, or to the face of its own molding.
  // 0.64.484: the face of that run's molding: a flat board (Cmold) is inset, its face is the run face; the same molding
  // first (Cmold back to the Cmold beside it).
  const os = runs.filter(q => q !== r && q.wall === r.wall && q.side === r.side && ((dir < 0 ? q.end : q.start) - at) * dir > -0.5 && ((dir < 0 ? q.end : q.start) - at) * dir < near && q.lo < r.hi && q.hi > r.lo);
  const o = os.find(q => q.k === r.k) || os[0];
  return { ret: true, back: o ? o.fz - (o.inset || 0) + o.m.d : nd, run: !!o };
}
// Inside corners: where runs on two walls that meet come together, the longer one runs through to the other's back
// face and the other stops against its front, so they never overlap or run over the other wall's cabinets.
// 0.64.599: two placed runs round the outside of a wall's end (each ends where the other's back runs, and each lies behind
// the other's face): both run on to where their backs meet and are mitered out to where their faces cross, like a
// return (mj 1: the front edge one molding depth past the back). True if it set them.
function moldOutside(A, B, fzOf) {
  const X = (a, b) => a.x * b.y - a.y * b.x;
  const meet = (p1, u1, p2, u2) => { const k = X(u1, u2); if (Math.abs(k) < 1e-9) return null; const t = X({ x: p2.x - p1.x, y: p2.y - p1.y }, u2) / k; return { x: p1.x + u1.x * t, y: p1.y + u1.y * t }; };
  const pb = meet(A.at(0, fzOf(A)), A.g.u, B.at(0, fzOf(B)), B.g.u), pf = meet(A.at(0, fzOf(A) + A.r.m.d), A.g.u, B.at(0, fzOf(B) + B.r.m.d), B.g.u);
  if (!pb || !pf) return false;
  // A placed run drawn to its wall's end stops on the corner wall's centre line, half that wall short of the corner.
  const endAt = (P, Q) => { const t = P.along(pb), k = 0.6 + Q.w.thick / 2; return Math.abs(P.r.end - t) < k ? 'E' : Math.abs(P.r.start - t) < k ? 'S' : null; };
  const eA = endAt(A, B), eB = endAt(B, A); if (!eA || !eB || A.r['ret' + eA] || B.r['ret' + eB] || A.r['cin' + eA] || B.r['cin' + eB] || A.r['mj' + eA] != null || B.r['mj' + eB] != null) return false;
  const far = (P, e) => P.at(e === 'E' ? P.r.start : P.r.end, fzOf(P) + P.r.m.d / 2);
  if (!(A.out(far(B, eB)) < -0.5 && B.out(far(A, eA)) < -0.5)) return false;
  [[A, eA], [B, eB]].forEach(([P, e]) => { const t = P.along(pb); P.r['ext' + e] = Math.max(0, e === 'E' ? t - P.r.end : P.r.start - t); P.r['back' + e] = 0; P.r['mj' + e] = Math.abs(P.along(pf) - t) / P.r.m.d; });
  return true;
}
function moldCorners(runs, gen) {
  const X = (a, b) => a.x * b.y - a.y * b.x;
  const meet = (p1, u1, p2, u2) => { const k = X(u1, u2); if (Math.abs(k) < 1e-9) return null; const t = X({ x: p2.x - p1.x, y: p2.y - p1.y }, u2) / k; return { x: p1.x + u1.x * t, y: p1.y + u1.y * t }; };
  const F = r => { const w = wall(r.wall), g = wg(w), f = w.thick / 2; return { r, w, g, f, at: (a, b) => wallPt(w, g, r.side, a, f + b), along: q => (q.x - w.x1) * g.u.x + (q.y - w.y1) * g.u.y, out: q => ((q.x - w.x1) * g.n.x + (q.y - w.y1) * g.n.y) * r.side - f }; };
  const fr = runs.filter(r => wall(r.wall) && !r.corner).map(F), used = new Set();
  for (let i = 0; i < fr.length; i++) for (let j = i + 1; j < fr.length; j++) {
    const A = fr[i], B = fr[j];
    if (gen ? !A.r.generic && !B.r.generic : A.r.generic || B.r.generic) continue;
    if (A.w.id === B.w.id || Math.abs(X(A.g.u, B.g.u)) < 0.25 || Math.abs(A.r.z - B.r.z) > 0.5 || !A.r.base !== !B.r.base || !A.r.rail !== !B.r.rail || (A.r.tier || 1) !== (B.r.tier || 1)) continue;
    // Along each run: where the other run's back face and front face cross its molding.
    // 0.64.501 (Ayden 2026-12-16, Covered Bridge pantry corner: "you can see through ... at the very top"): a flat molding
    // with an inset (Cmold, a flat band) stands back by its inset, its face flush with the doors, so its back is at fz -
    // inset and its front at fz + d - inset. The corner used fz and fz + d, so the run that stops at the corner stopped
    // its inset short of the other run's face and left a hole up into the corner.
    const fzOf = P => P.r.fz - (P.r.inset || 0);
    const cross = (P, Q, dq) => { const p = meet(P.at(0, fzOf(P) + P.r.m.d / 2), P.g.u, Q.at(0, dq), Q.g.u); return p && P.along(p); };
    const aIn = cross(A, B, fzOf(B)), aOut = cross(A, B, fzOf(B) + B.r.m.d), bIn = cross(B, A, fzOf(A)), bOut = cross(B, A, fzOf(A) + A.r.m.d);
    if ([aIn, aOut, bIn, bOut].some(v => v == null)) continue;
    if (gen && moldOutside(A, B, fzOf)) continue;
    // Which end of each run is at the corner: it has to reach from about the other's front face back to its wall.
    const endOf = (P, tIn, tOut, reach) => {
      const lo = Math.min(tIn, tOut), hi = Math.max(tIn, tOut), dirOut = tOut > tIn ? 1 : -1;
      // 0.64.501: an end may also stop up to 3" outside the other run's front, where a corner filler's leg (Mozaik's 3"
      // notch at most) stands between the cabinet and the corner; the molding carries on over the filler to meet.
      const near = x => dirOut > 0 ? x >= lo - reach - 0.5 && x <= hi + 3.5 : x <= hi + reach + 0.5 && x >= lo - 3.5;
      if (near(P.r.end) && P.r.start < lo - 0.5 && dirOut < 0) return 'E';
      if (near(P.r.start) && P.r.end > hi + 0.5 && dirOut > 0) return 'S';
      return null;
    };
    const eA = endOf(A, aIn, aOut, B.r.fz), eB = endOf(B, bIn, bOut, A.r.fz); if (!eA || !eB) continue;
    if (A.r['mj' + eA] != null || B.r['mj' + eB] != null) continue; // already meets a 45° / 90° corner's crown
    const uk = (P, e) => (P.r.base ? 'b' : P.r.rail ? 'l' : '') + (P.r.generic || P.r.cabs[0]) + (P.r.tier ? '^' + P.r.tier : '') + e;
    if (used.has(uk(A, eA)) || used.has(uk(B, eB))) continue;
    // Both runs have to be in front of the other's wall.
    const far = (P, e) => P.at(e === 'E' ? P.r.start : P.r.end, P.r.fz / 2);
    if (A.out(far(B, eB)) < -0.5 || B.out(far(A, eA)) < -0.5) continue;
    used.add(uk(A, eA)); used.add(uk(B, eB));
    // The run that goes further into the corner runs through; ties go to the longer run.
    const into = (P, e, tIn) => e === 'E' ? P.r.end - tIn : tIn - P.r.start;
    const dA = into(A, eA, aIn), dB = into(B, eB, bIn);
    const aT = Math.abs(dA - dB) > 0.25 ? dA > dB : (A.r.end - A.r.start) >= (B.r.end - B.r.start);
    // 0.64.234: cin marks the corner end for the 3D crown, which miters both runs on the corner line ('thru' reaches the
    // other's face, 'stop' butts its front; in 3D its face runs on to the corner line too).
    const set = (P, e, t, k) => { P.r['ret' + e] = false; P.r['back' + e] = 0; P.r['ext' + e] = e === 'E' ? t - P.r.end : P.r.start - t; P.r['cin' + e] = k; };
    if (aT) { set(A, eA, aIn, 'thru'); set(B, eB, bOut, 'stop'); } else { set(B, eB, bIn, 'thru'); set(A, eA, aOut, 'stop'); }
  }
}

/* 0.64.254 (Ayden 2026-12-07, Auto build molding on a 45° upper corner: "it did not do the corner right", "the molding
   doesnt go directly above the cabinet/panel sides and instead goes around the cabinet"): the crown on a 45° or 90°
   corner ran straight along its wall over the whole box, past the angled doors, with its flat filler out over the corner,
   and the upper on the other wall wrapped a return around its side into the corner cabinet. A corner now gets its own run
   that follows its door faces (the angled face, or the two faces of the L), mitered where the faces meet and where it
   meets the crown of the cabinets beside it on both walls (22.5° on a 45° corner, 45° on an L). An end with nothing
   beside it returns along the cabinet's side back to the wall, right on the side, like any other run.
   A corner run carries path: points in the cabinet's own frame (x across from its left end, z out from the wall) along
   the face the crown sits on, miters: the signed tan of each point's cut (+ outside corner, - inside), frame: where that
   frame sits on the wall. A run beside it gets mjS / mjE (its end's cut) and its ext reaches the joint. */
const moldFlat = m => !!m && m.profile === 'flat' && !m.base;
const moldCornerCab = c => typeof angledCorner === 'function' && angledCorner(c);
// The cabinet frame on a wall: x along to the right as you face it, z out from the wall face (as wallGroup in 3D).
function moldFrame(w, side, left, out) {
  const g = wg(w), X = side === 1 ? { x: g.u.x, y: g.u.y } : { x: -g.u.x, y: -g.u.y }, Z = { x: -X.y, y: X.x }, O = wallPt(w, g, side, left, w.thick / 2 + out);
  return { X, Z, w: (x, z) => ({ x: O.x + X.x * x + Z.x * z, y: O.y + X.y * x + Z.y * z }), l: p => ({ x: (p.x - O.x) * X.x + (p.y - O.y) * X.y, z: (p.x - O.x) * Z.x + (p.y - O.y) * Z.y }), dir: v => ({ x: v.x * X.x + v.y * X.y, z: v.x * Z.x + v.y * Z.y }) };
}
function moldMeet(p1, u1, p2, u2) {
  const k = u1.x * u2.z - u1.z * u2.x; if (Math.abs(k) < 1e-9) return null;
  const t = ((p2.x - p1.x) * u2.z - (p2.z - p1.z) * u2.x) / k; return { x: p1.x + u1.x * t, z: p1.z + u1.z * t };
}
// The cut where a run going along u1 turns to u2: tan of half the turn, + where it turns back (outside), - inside.
function moldMiter(u1, u2) {
  const d = Math.max(-1, Math.min(1, u1.x * u2.x + u1.z * u2.z)), t = Math.tan(Math.acos(d) / 2), n1 = { x: -u1.z, z: u1.x };
  return Math.abs(t) < 1e-6 ? 0 : (u2.x * n1.x + u2.z * n1.z < 0 ? t : -t);
}
// The outer edge of a corner run (its crown's projection out from the path), for the plan.
function moldPathOuter(r) {
  const P = r.path, md = r.m.d || 0, seg = i => { const a = P[i], b = P[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, u = { x: (b.x - a.x) / L, z: (b.z - a.z) / L }; return { u, p: { x: a.x - u.z * md, z: a.z + u.x * md } }; };
  const out = [];
  for (let i = 0; i < P.length; i++) {
    if (i === 0 || i === P.length - 1) { const s = seg(Math.min(i, P.length - 2)), t = ((r.miters || [])[i] || 0) * (i === 0 ? -md : md); out.push({ x: P[i].x - s.u.z * md + s.u.x * t, z: P[i].z + s.u.x * md + s.u.z * t }); continue; }
    const a = seg(i - 1), b = seg(i); out.push(moldMeet(a.p, a.u, b.p, b.u) || { x: P[i].x - a.u.z * md, z: P[i].z + a.u.x * md });
  }
  return out;
}
// 0.64.295: how far a cabinet's door tops stand under its top (a flat molding sits down on them). 0 with no doors, or
// more than 1" (something else up there); raw: Infinity instead of 0 when it has no fronts.
function moldDrop(c, raw) {
  let fr = []; try { fr = computeFronts(c) || []; } catch (_) { fr = []; }
  const t = fr.reduce((a, f) => Math.max(a, isFinite(f.z1) ? f.z1 : -Infinity), -Infinity);
  if (!isFinite(t)) return raw ? Infinity : 0;
  const d = c.h - t; return d > 0.01 && d <= 1 ? d : 0;
}
function cornerMoldRuns(runs) {
  const out = [];
  [false, true].forEach(base => S.cabinets.forEach(c => {
    if (!moldCornerCab(c) || c.autoOf) return;
    const w = wall(c.wall), m = w && molding(base ? moldOf(c, 'baseMold') : moldBottomOf(c)); if (!m || (!base && stackedOver(c))) return;
    const side = c.side || 1, left = side === 1 ? c.off : c.off + c.w, outset = c.outset || 0, fr = moldFrame(w, side, left, outset);
    const top = c.elev + c.h, L = cornerSide(c) === 'L', W = c.w, D = c.d;
    // 0.64.337: the corner's tiers too, each out on the face of the one under it and up on its top (moldTierRun).
    const layers = [{ m }].concat(base || m.bottom ? [] : moldLayersOf(c).map(t => ({ m: molding(t.mold), t })));
    let prevL = null; const kinds = {};
    layers.forEach((ly, ti) => {
    const m = ly.m, off = !prevL ? (base ? 0 : 0.75 + jobFrontOff()) : prevL.off + (moldFlat(prevL.m) ? 0 : prevL.m.d || 0);
    const zT = prevL ? prevL.z + moldTierUp(prevL.h, ly.t) : 0;
    const h = prevL ? (m.fill ? Math.max(0.5, Math.min(12, w.height - zT)) : m.h) : base ? m.h : m.fill ? Math.max(0.5, Math.min(12, w.height - top)) : m.h;
    const z = prevL ? zT : base ? c.elev : m.bottom ? c.elev - h : top - (moldFlat(m) ? moldDrop(c) : 0) + moldStack().up;
    const r = { wall: c.wall, side, cabs: [c.id], k: m.id, m, h, z, top, bottom: c.elev, base, corner: true, frame: { left, out: outset },
      retS: false, retE: false, extS: 0, extE: 0, backS: 0, backE: 0, lret: base ? 0 : moldLRet(m), drop: !prevL && !base && moldFlat(m) ? moldDrop(c) : 0, ...(prevL ? { tier: ti + 1 } : {}) };
    r.lo = base ? z - 0.01 : m.bottom || prevL ? z : top - 0.01; r.hi = base ? z + h : m.bottom ? c.elev + 0.01 : z + h;
    // Each door face moved out to the front of its doors (base molding sits on the box).
    const lines = cornerFaces(c).map(f => ({ p: { x: f.ox - f.uz * off, z: f.oz + f.ux * off }, u: { x: f.ux, z: f.uz }, len: f.len }));
    const first = lines[0], last = lines[lines.length - 1], lastEnd = { x: last.p.x + last.u.x * last.len, z: last.p.z + last.u.z * last.len };
    const g = wg(w), f = w.thick / 2;
    // Where it meets a run beside it (on its own wall or the other wall): that run's face line crosses the end face.
    const join = (pt, ln, atStart) => {
      const pw = fr.w(pt.x, pt.z); let best = null;
      runs.forEach(q => {
        if (q.corner || !q.base !== !base || Math.abs(q.z - z) > 0.5 || (q.tier || 1) !== ti + 1) return;
        const qw = wall(q.wall); if (!qw) return;
        const qg = wg(qw);
        ['S', 'E'].forEach(e => {
          const at = e === 'S' ? q.start : q.end, qp = wallPt(qw, qg, q.side, at, qw.thick / 2 + q.fz), d = Math.hypot(qp.x - pw.x, qp.y - pw.y);
          // The run has to come in from the side away from the corner: its other end is further off.
          if (d > 2.5 || (best && best.d <= d)) return;
          const qx = q.side === 1 ? qg.u : { x: -qg.u.x, y: -qg.u.y }, qu = fr.dir(qx), right = q.side === 1 ? 'E' : 'S';
          if ((atStart && e !== right) || (!atStart && e === right)) return;
          const J = moldMeet(fr.l(qp), qu, ln.p, ln.u); if (!J) return;
          best = { d, q, e, J, qu };
        });
      });
      if (!best) return null;
      const { q, e, J, qu } = best, qw = wall(q.wall), qg = wg(qw), Jw = fr.w(J.x, J.z), aJ = (Jw.x - qw.x1) * qg.u.x + (Jw.y - qw.y1) * qg.u.y;
      const t = atStart ? moldMiter(qu, ln.u) : moldMiter(ln.u, qu);
      q['ret' + e] = false; q['back' + e] = 0; q['cin' + e] = null; q['ext' + e] = e === 'E' ? aJ - q.end : q.start - aJ; q['mj' + e] = t;
      return { J, t };
    };
    // An end with nothing to meet: the own-wall end stops where a cabinet beside covers it, otherwise both ends return
    // along the cabinet's side to the wall (or to a shallower neighbor's face).
    const ownEnd = L ? 'E' : 'S';
    // 0.64.337: a tier's ends do what the bottom tier's ends did (kinds), since its band is above whatever covers them.
    const endInfo = (atStart) => {
      const e = atStart ? 'S' : 'E', ln = atStart ? first : last, pt = atStart ? first.p : lastEnd, want = prevL ? kinds[e] : null;
      const j = !want || want === 'join' ? join(pt, ln, atStart) : null; if (j) { kinds[e] = 'join'; return { pts: [j.J], m: j.t }; }
      if (want === 'join' || want === 'square') return { pts: [pt], m: 0, square: true, wallEnd: !!kinds['w' + e] };
      let back = 0;
      if (want) back = kinds['b' + e] || 0;
      else if (e === ownEnd) {
        const at = (side === 1) === (e === 'E') ? c.off + c.w : c.off, dir = (side === 1) === (e === 'E') ? 1 : -1;
        const n = moldEnd({ ...r, fz: pt.z + outset }, at, dir, runs);
        if (!n.ret) { kinds[e] = 'square'; return { pts: [pt], m: 0, square: true }; }
        back = Math.max(0, (n.back || 0) - outset);
      } else {
        // The return leg's end: a cabinet or panel on the other wall standing right against it (a tall beside the
        // corner) covers it, so the crown stops square there instead of wrapping round into it.
        const b2 = cornerLeg2(c), mp = fr.w(L ? b2 / 2 : W - b2 / 2, D + 0.5);
        if (S.cabinets.some(k => k !== c && k.elev < r.hi && k.elev + k.h > r.lo && (pl => pl && inPoly(mp, pl))(cabPoly(k)))) { kinds[e] = 'square'; kinds['w' + e] = true; return { pts: [pt], m: 0, square: true, wallEnd: true }; }
      }
      kinds[e] = 'ret'; kinds['b' + e] = back;
      // The side the return runs along: straight back to the wall from the face's end.
      const V = e === ownEnd ? { x: L ? W : 0, z: back } : { x: L ? 0 : W, z: D };
      const vu = atStart ? { x: pt.x - V.x, z: pt.z - V.z } : { x: V.x - pt.x, z: V.z - pt.z }, vl = Math.hypot(vu.x, vu.z) || 1; vu.x /= vl; vu.z /= vl;
      const J = moldMeet(V, vu, ln.p, ln.u) || pt;
      return { pts: atStart ? [V, J] : [J, V], m: atStart ? moldMiter(vu, ln.u) : moldMiter(ln.u, vu), ret: true, V };
    };
    const s = endInfo(true), en = endInfo(false);
    const path = [], miters = [];
    if (s.ret) { path.push(s.pts[0], s.pts[1]); miters.push(0, s.m); } else { path.push(s.pts[0]); miters.push(s.m); }
    for (let i = 1; i < lines.length; i++) { path.push(moldMeet(lines[i - 1].p, lines[i - 1].u, lines[i].p, lines[i].u)); miters.push(moldMiter(lines[i - 1].u, lines[i].u)); }
    if (en.ret) { path.push(en.pts[0], en.pts[1]); miters.push(en.m, 0); } else { path.push(en.pts[0]); miters.push(en.m); }
    r.path = path; r.miters = miters; r.retS = !!s.ret; r.retE = !!en.ret; r.squareS = !!s.square; r.squareE = !!en.square;
    const lens = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.z - path[i].z)), md = m.d || 0;
    r.returns = (s.ret ? lens[0] + md * Math.abs(s.m) : 0) + (en.ret ? lens[lens.length - 1] + md * Math.abs(en.m) : 0);
    r.len = lens.reduce((a, b) => a + b, 0) + miters.reduce((a, t, i) => a + (i > 0 && i < miters.length - 1 ? md * Math.abs(t) : 0), 0) + (s.ret ? md * Math.abs(s.m) : 0) + (en.ret ? md * Math.abs(en.m) : 0);
    r.front = r.len - r.returns;
    const al = path.map(p => left + (side === 1 ? p.x : -p.x));
    r.start = Math.min(...al); r.end = Math.max(...al);
    r.fz = r.face = Math.max(...path.map(p => p.z)) + outset;
    out.push(r);
    prevL = { m, off, z, h };
    });
  }));
  return out;
}

/* 0.64.481 (Ayden 2026-12-16, Covered Bridge island ID-6.7: the 5" island posts have a block at the floor, "cant you just
   do base molding around this", "we still need code for island legs and posts"): base molding wraps a post or leg on
   every side that shows, like a plinth block. A post is a made panel thicker than a sheet both ways (Covered Bridge's 5"
   x 39 7/8" island posts) or a leg shape (an island's 6x6 legs, reclaimed beam legs), with Base molding picked on it
   (cabinet settings / the leg's settings, or Auto build base on islands). Its sides are followed round from the front
   (front, right, back, left as you face it); wherever something stands against a side (a cabinet, another leg, a shown
   wall, or the base molding of the cabinets beside it) the molding stops square against it, and where nothing does it
   turns the corner on a 45° miter. With nothing against it at all it is one closed ring. The cabinets' own base runs stop
   square against the post (moldEnd). Drawn like a corner cabinet's run (r.corner path in the post's frame), so the plan,
   3D, walk file, elevation, lengths, price and cut counts all take it the same way. */
const moldPostCab = c => !!c && !c.autoOf && c.made === 'panel' && +c.w >= 1.5 && +c.d >= 1.5;
const moldPostShape = s => !!s && s.wall && typeof shapeLeg === 'function' && shapeLeg(s);
// Every post and leg in the room: its footprint on its wall (W along, D out from outset) and base molding (any = even with none).
function moldPostItems(any) {
  const out = [];
  S.cabinets.forEach(c => {
    if (!moldPostCab(c)) return; const w = wall(c.wall), m = molding(moldOf(c, 'baseMold'));
    if (w && (m || any)) out.push({ id: c.id, cab: c, w, side: c.side || 1, off: +c.off || 0, W: +c.w, D: +c.d, outset: +c.outset || 0, elev: +c.elev || 0, H: +c.h || 0, m });
  });
  (S.shapes || []).forEach(s => {
    if (!moldPostShape(s)) return; const w = wall(s.wall), m = molding(s.baseMold); if (!w || !(m || any)) return;
    const b = typeof shapeBox === 'function' ? shapeBox(s.pts || []) : null, D = typeof shapeBeam === 'function' && shapeBeam(s) ? shapeT(s) : +s.thick || 0;
    if (b && b.w > 0.5 && D > 0.5) out.push({ id: s.id, shape: s, w, side: +s.side || 1, off: +s.off || 0, W: b.w, D, outset: +s.outset || 0, elev: +s.elev || 0, H: b.h, m });
  });
  return out;
}
function postMoldRuns(runs) {
  const all = moldPostItems(true), out = [];
  if (!all.some(p => p.m)) return out;
  const baseP = runs.filter(r => r.base && !r.post).map(r => ({ r, P: moldPlanPts(r) })).filter(x => x.P);
  all.filter(p => p.m).forEach(p => {
    const { w, side, W, D, outset, m } = p, md = m.d || 0, h = m.h, z = p.elev, left = side === 1 ? p.off : p.off + W, fr = moldFrame(w, side, left, outset);
    const lo = z - 0.01, hi = z + h, band = k => (+k.elev || 0) < hi && (+k.elev || 0) + (+k.h || 0) > lo;
    const foot = q => { const f = moldFrame(q.w, q.side, q.side === 1 ? q.off : q.off + q.W, q.outset); return [f.w(0, 0), f.w(q.W, 0), f.w(q.W, q.D), f.w(0, q.D)]; };
    const others = all.filter(q => q !== p && !q.cab && q.elev < hi && q.elev + q.H > lo).map(foot);
    // Is the spot just outside the post covered (so no molding shows there)?
    const covered = pt => {
      if (S.cabinets.some(k => k !== p.cab && band(k) && (pl => pl && inPoly(pt, pl))(cabPoly(k)))) return true;
      if (others.some(pl => inPoly(pt, pl))) return true;
      if (baseP.some(x => x.r.z < hi && x.r.z + x.r.h > lo && inPoly(pt, x.P))) return true;
      return S.walls.some(v => {
        if (v.hidden || v.island) return false;
        const g = wg(v), t = (pt.x - v.x1) * g.u.x + (pt.y - v.y1) * g.u.y; if (t < -0.01 || t > g.L + 0.01) return false;
        return Math.abs((pt.x - v.x1) * g.n.x + (pt.y - v.y1) * g.n.y) <= (+v.thick || 0) / 2 + 0.01;
      });
    };
    // The four sides, going round from the front: front left to right, right side back, back right to left, left side out.
    const C = [{ x: 0, z: D }, { x: W, z: D }, { x: W, z: 0 }, { x: 0, z: 0 }], segs = [];
    C.forEach((a, e) => {
      const b = C[(e + 1) % 4], L = Math.hypot(b.x - a.x, b.z - a.z), u = { x: (b.x - a.x) / L, z: (b.z - a.z) / L }, n = { x: -u.z, z: u.x };
      const open = t => !covered(fr.w(a.x + u.x * t + n.x * 0.1, a.z + u.z * t + n.z * 0.1));
      const N = Math.max(2, Math.ceil(L / 0.25)), ts = [...Array(N + 1)].map((_, i) => Math.min(L - 0.02, Math.max(0.02, L * i / N))), on = ts.map(open);
      const edge = (i) => { let A = ts[i], B = ts[i + 1]; const want = on[i]; for (let k = 0; k < 8; k++) { const M = (A + B) / 2; if (open(M) === want) A = M; else B = M; } return (A + B) / 2; };
      let s0 = on[0] ? 0 : null;
      for (let i = 0; i < N; i++) {
        if (on[i] === on[i + 1]) continue;
        const t = edge(i);
        if (on[i]) { if (t - s0 > 0.05) segs.push({ e, u, t0: s0, t1: t, L, a }); s0 = null; } else s0 = t;
      }
      if (s0 != null && L - s0 > 0.05) segs.push({ e, u, t0: s0, t1: L, L, a });
    });
    if (!segs.length) return;
    const at = (sg, t) => ({ x: sg.a.x + sg.u.x * t, z: sg.a.z + sg.u.z * t });
    const joins = (A, B) => A.t1 > A.L - 0.05 && B.e === (A.e + 1) % 4 && B.t0 < 0.05;
    const nS = segs.length, closed = nS === 4 && segs.every((sg, i) => joins(sg, segs[(i + 1) % 4]));
    let first = closed ? 0 : segs.findIndex((sg, i) => !joins(segs[(i + nS - 1) % nS], sg));
    if (first < 0) first = 0;
    const chains = []; let cur = null;
    for (let k = 0; k < nS; k++) {
      const i = (first + k) % nS, sg = segs[i];
      if (cur && joins(cur[cur.length - 1], sg)) cur.push(sg); else { cur = [sg]; chains.push(cur); }
    }
    chains.forEach((ch, ci) => {
      const path = [at(ch[0], ch[0].t0)], miters = [0];
      ch.forEach((sg, i) => { if (i) { path.push(at(sg, 0)); miters.push(moldMiter(ch[i - 1].u, sg.u)); } });
      path.push(at(ch[ch.length - 1], ch[ch.length - 1].t1)); miters.push(0);
      if (closed) { const t = moldMiter(ch[ch.length - 1].u, ch[0].u); miters[0] = t; miters[miters.length - 1] = t; }
      const lens = path.slice(1).map((q, i) => Math.hypot(q.x - path[i].x, q.z - path[i].z));
      const r = { wall: w.id, side, cabs: p.cab ? [p.cab.id] : [], k: m.id, m, h, z, top: p.elev + p.H, bottom: p.elev, base: true, corner: true, post: p.shape ? 'shape' : 'cab', postOf: p.id,
        postKey: 'b.' + p.id + (ci ? '#' + ci : ''), frame: { left, out: outset }, path, miters, closed, retS: false, retE: false, extS: 0, extE: 0, backS: 0, backE: 0, lo, hi, d: outset + D };
      const corners = miters.slice(1, -1).reduce((a, t) => a + Math.abs(t), 0);
      r.len = lens.reduce((a, b) => a + b, 0) + md * (corners + (closed ? Math.abs(miters[0]) : 0));
      r.front = ch.filter(sg => sg.e === 0).reduce((a, sg) => a + sg.t1 - sg.t0, 0); r.returns = Math.max(0, r.len - r.front);
      // Cuts: both ends of every piece (a miter at each corner, square at an open end).
      r.cuts = 2 * (path.length - 1);
      const xs = path.concat(moldPathOuter(r)).map(q => left + (side === 1 ? q.x : -q.x));
      r.start = Math.min(...xs); r.end = Math.max(...xs);
      r.fz = r.face = Math.max(...path.map(q => q.z)) + outset;
      out.push(r);
    });
  });
  return out;
}

// Microwave cabinets (Microwave Shelf, Microwave Upper Open, Microwave Drawer, or one holding a microwave): the microwave
// covers the back, so a finished interior never finishes the back (Ayden 2026-11-30). Every other finished-inside cabinet does.
function mwCab(c) {
  return !!c && (/^(mw|w-mw|b-mw)/.test(c.libId || '') || /^mw/.test(c.appl || '') || (c.rows || []).some(r => r && r.mw) || /microwave/i.test(c.name || ''));
}
function finBack(c) { return !!(c && c.finInt) && !mwCab(c); }

