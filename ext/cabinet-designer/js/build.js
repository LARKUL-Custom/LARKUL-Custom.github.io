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
  return fillersOf(c).map(fl => [wallPt(w, g, s, fl.a0, b), wallPt(w, g, s, fl.a1, b), wallPt(w, g, s, fl.a1, b + t), wallPt(w, g, s, fl.a0, b + t)]);
}
const fillerMat = c => finishRole(c, 'sheet');
// 0.58.38: the toe skin (or built-in toe kick) is a part you see, so it is cut from the cabinet's finish (Ayden 2026-11-19:
// it wasn't following the finish of the cabinet it's on). It stays in the template's toe material when the finish sheet is
// not the same thickness (within 1/16"), or is a bought door material.
// 0.64.83 (Ayden 2026-11-30: "toeskin should be automatically added on as a 3/4 material, wit follows the finish"): when the
// finish sheet is not 3/4 (or is bought), the toe skin takes the finish's other 3/4 sheet, else the 3/4 sheet of the same
// wood ("Red Oak Veneer 1/4" -> "Red Oak Veneer 3/4"), before falling back to the template's toe material.
function toeMat(c, mt) {
  mt = mt || cabMatT(cabSet(c, 'cabMatT'));
  const tm = mat(mt.toeKick) || mat(mt.carcass), fm = toeFinishSheet(c, tm ? tm.thick : 0.75);
  if (!fm || !tm || fm.id === tm.id) return tm;
  return fm;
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
// Does something stand at this end of a wall line (another wall joined to it or within reach of it)? 0.63.29.
function wallEndStops(w, end) {
  if (wallEndJoined(w, end)) return true;
  const p = end === 'S' ? { x: w.x1, y: w.y1 } : { x: w.x2, y: w.y2 };
  return S.walls.some(k => k !== w && !k.island && !k.hidden && segDist(p, k).d < (k.thick || 4.5) / 2 + (w.thick || 4.5) / 2 + 1);
}
function capsOf(w) {
  const h = w.thick / 2, L = wg(w).L, out = [];
  [['S', w.capS], ['E', w.capE]].forEach(([end, cp]) => {
    if (!cp || !cp.on || wallEndJoined(w, end)) return;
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
function computeFronts(c, p) {
  if (c.moz && typeof isMoz === 'function' && isMoz(c)) return [];
  if (c.made && typeof madeDef === 'function' && madeDef(c)) return [];
  p = p || effParams(c);
  // Face frame cabinets: fronts overlay the frame's openings.
  const ffr = faceFrame(c); if (ffr) return ffFronts(c, p, ffr);
  const tk = hasToe(c) ? p.toeKickHeight : 0;
  // 0.63.19: a Mozaik cabinet's fronts start and stop where Mozaik drew them (c.frontZ0 up from the cabinet's bottom,
  // c.revT down from its top; Mozaik puts the whole 1/4" reveal at the top and none over the toe).
  const zb = isFinite(c.frontZ0) ? +c.frontZ0 : tk + p.frontBottomReveal, gap = p.frontGap, revT = isFinite(c.revT) ? +c.revT : p.frontTopReveal;
  // 0.62.4 (Ayden 2026-11-24, Argil: "the farm sink has two drawers that open, you can't even see the top drawer"):
  // under an apron (farm house) sink the fronts start below the sink's apron, like Mozaik's sink bases; the apron
  // fills the top of the face, so nothing hides or opens behind it.
  const apS = c.cat === 'Base' && typeof apronSinkOn === 'function' ? apronSinkOn(c) : null;
  const apTop = apS ? ((typeof apronTop === 'function' && apronTop(c)) || c.elev + c.h) - c.elev : 0;
  const zt = Math.min(c.h - revT, apS ? apTop - (+apS.h || 0) + sinkLift(apS) - gap : Infinity);
  const bw = blindCorner(c) ? blindWidth(c) : 0;
  // A blind corner's fronts only cover the open part; the blind side has its blind panel.
  // 0.63.19 (Ayden 2026-11-24: "when importing from mozaik i want to follow the exact drawing"): a Mozaik cabinet keeps
  // Mozaik's own side reveals (c.revL / c.revR: 1/16" where it meets the next cabinet, 1/8" at an open end).
  const rvL = isFinite(c.revL) ? +c.revL : p.frontSideReveal, rvR = isFinite(c.revR) ? +c.revR : p.frontSideReveal;
  const xl = bw && cornerSide(c) === 'L' ? bw + gap : rvL, xr = bw && cornerSide(c) === 'R' ? c.w - bw - gap : c.w - rvR;
  // A row holding an appliance (bidprod.js) is as tall as the appliance's cutout needs.
  // A microwave opening (bidprod.js, mwSpot) is as tall as its clear height needs.
  const rows = (c.rows || []).map((r, i) => r.appl && typeof applOpen === 'function' && applOpen(r.appl) ? { ...r, h: applRowH(c, p, r, i) }
    : r.mw && typeof mwSpot === 'function' && mwSpot(c, i) ? { ...r, h: mwRowH(c, p, i) } : r);
  const fixed = rows.reduce((a, r) => a + (r.h === '*' ? 0 : (+r.h || 0)), 0);
  const stars = rows.filter(r => r.h === '*').length;
  const avail = (zt - zb) - gap * Math.max(0, rows.length - 1);
  const starH = stars ? Math.max(0, (avail - fixed) / stars) : 0;
  const out = []; let z = zt;
  if (angledCorner(c)) {
    const zs = rows.map(r => { const h = r.h === '*' ? starH : (+r.h || 0), z1 = z; z = z1 - h - gap; return [z1 - h, z1]; });
    return Object.assign(cornerFronts(c, p, rows, zs), { overfull: fixed > avail + 0.001 });
  }
  const rowZ = {}, topRow = rows.findIndex(r => r.type !== 'open');
  rows.forEach((r, ri) => {
    const h = r.h === '*' ? starH : (+r.h || 0), z1 = z, z0 = z - h;
    rowZ[ri] = [z0, z1];
    // 0.63.0: a row split side by side into sections, each its own front (or a stack of them), like Mozaik's face splits.
    const cols = !bw ? rowCols(c, r) : null;
    if (cols) { colFronts(c, p, r, ri, cols, xl, xr, z0, z1, gap, out, ri === topRow); z = z0 - gap; return; }
    const n = Math.max(1, r.count | 0), fw = ((xr - xl) - gap * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const x0 = xl + i * (fw + gap);
      let hinge = null;
      // A blind corner's single door hinges at the blind edge unless the row says otherwise (Mozaik, Ayden 2026-11-13).
      if (r.type === 'door') hinge = n === 1 ? (r.hinge === 'L' || r.hinge === 'R' ? r.hinge : bw && !faceFrame(c) ? cornerSide(c) : p.hingeSide) : n === 2 ? (i === 0 ? 'L' : 'R') : (i % 2 ? 'R' : 'L');
      // 0.62.4 (Ayden 2026-11-24: "a false front option so it stays like the design but is false front and removes all
      // interior parts that aren't needed"): with False front on, every door and drawer front stays where it is, in its
      // own style and with its pull, but is glued on (no hinges, slides or drawer box). f.was keeps what it looked like.
      if (falseOn(c) && (r.type === 'door' || r.type === 'drawer')) out.push({ type: 'false', was: r.type, row: ri, idx: i, n, x0, x1: x0 + fw, z0, z1, hinge, style: r.style || '', pull: true, ...fMids(r) });
      else out.push({ type: r.type, row: ri, idx: i, n, x0, x1: x0 + fw, z0, z1, hinge, style: r.style || '', ...(r.type === 'false' ? (falsePullDefault(c, r, ri === topRow) ? { pull: true } : {}) : r.pull ? { pull: true } : {}), ...fMids(r) });
    }
    z = z0 - gap;
  });
  // 0.63.0 (Ayden 2026-11-24, Argil butler pantry sink: "this needs work", the apron floated with open gaps beside it):
  // the face wraps the sink's apron like Mozaik's farm sink base: a false front stands each side of the apron, from
  // over the fronts up to the top, so no opening shows round it.
  if (apS) {
    const ax0 = c.side === -1 ? c.off + c.w - (apS.off + apS.w) : apS.off - c.off, ax1 = ax0 + apS.w;
    const z0 = zt + gap, z1 = Math.min(c.h - p.frontTopReveal, apTop - p.frontTopReveal);
    if (z1 - z0 > 0.5) [[xl, Math.min(xr, ax0 - gap / 2)], [Math.max(xl, ax1 + gap / 2), xr]].forEach(([a, b], i) => {
      if (b - a > 0.5) out.push({ type: 'false', row: -1, idx: i, n: 2, x0: a, x1: b, z0, z1, hinge: null, style: '', apron: true });
    });
  }
  out.overfull = out.overfull || fixed > avail + 0.001;
  out.rowZ = rowZ;
  return out;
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
function secSizes(list, span, gap) {
  const fixed = list.reduce((a, q) => a + (q === '*' || q === '' || q === undefined ? 0 : (+q || 0)), 0), stars = list.filter(q => q === '*' || q === '' || q === undefined).length;
  const avail = span - gap * Math.max(0, list.length - 1), sh = stars ? Math.max(0, (avail - fixed) / stars) : 0;
  return { sizes: list.map(q => q === '*' || q === '' || q === undefined ? sh : (+q || 0)), over: fixed > avail + 0.001 };
}
function colFronts(c, p, r, ri, cols, xl, xr, z0, z1, gap, out, topRow) {
  // 0.63.25: a Mozaik face keeps Mozaik's own space between its columns (r.colGap, 1" on the Ryan Servro vanity) and
  // between the fronts of a column (col.vgap).
  const cg = isFinite(r.colGap) ? +r.colGap : gap;
  const ws = secSizes(cols.map(q => q.w), xr - xl, cg); if (ws.over) out.overfull = true;
  const nc = cols.length; let x = xl;
  const xs = ws.sizes.map(w => { const a = x; x = a + w + cg; return [a, a + w]; });
  cols.forEach((col, j) => {
    const [x0, x1] = xs[j], gxL = j ? (xs[j - 1][1] + x0) / 2 : null, gxR = j < nc - 1 ? (x1 + xs[j + 1][0]) / 2 : null;
    const leaves = Array.isArray(col.rows) && col.rows.length > 1 ? col.rows : [col];
    const vg = isFinite(col.vgap) ? +col.vgap : gap;
    const hs = secSizes(leaves.map(q => q === col ? '*' : q.h), z1 - z0, vg); if (hs.over) out.overfull = true;
    let zz = z1;
    leaves.forEach((lf, k) => {
      const lz1 = zz, lz0 = zz - hs.sizes[k]; zz = lz0 - vg;
      const type = lf.type || 'door', n = type === 'door' ? Math.max(1, lf.count | 0) : 1, fw = ((x1 - x0) - gap * (n - 1)) / n;
      const cell = leaves.length > 1 ? `${ri}.${j}.${k}` : `${ri}.${j}`;
      for (let i = 0; i < n; i++) {
        const fx0 = x0 + i * (fw + gap);
        let hinge = null;
        if (type === 'door') hinge = n === 1 ? (lf.hinge === 'L' || lf.hinge === 'R' ? lf.hinge : j === 0 ? 'L' : j === nc - 1 ? 'R' : p.hingeSide) : n === 2 ? (i === 0 ? 'L' : 'R') : (i % 2 ? 'R' : 'L');
        const base = { row: ri, cell, col: j, ncol: nc, sub: leaves.length > 1 ? k : null, idx: i, n, x0: fx0, x1: fx0 + fw, z0: lz0, z1: lz1, hinge, style: lf.style || '', gxL, gxR, ...fMids(lf) };
        if (falseOn(c) && (type === 'door' || type === 'drawer')) out.push({ type: 'false', was: type, ...base, pull: true });
        else out.push({ type, ...base, ...(type === 'false' ? (falsePullDefault(c, lf, topRow && k === 0) ? { pull: true } : {}) : lf.pull ? { pull: true } : {}) });
      }
    });
  });
}
// A section's opening inside the cabinet, side to side: from the cabinet side or the partition on its left to the one
// on its right (t = the partition and side thickness). Null for a front that isn't in a side-by-side section.
function colOpening(c, f, t) {
  if (!f || f.cell === undefined) return null;
  return { o0: f.gxL !== null && f.gxL !== undefined ? f.gxL + t / 2 : t, o1: f.gxR !== null && f.gxR !== undefined ? f.gxR - t / 2 : c.w - t };
}
/* ---------- Doors stop at what they hit ---------- */
// How far a drawer slides out when its cabinet is opened.
const drawerTravel = c => Math.max(4, Math.min(c.d - 3, 21)) * 0.85;
const segHit = (a, b, c, d) => { const o = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
// True when two plan polygons overlap: an edge crosses, or one sits inside the other.
const polysHit = (A, B) => A.some(p => inPoly(p, B)) || B.some(p => inPoly(p, A)) || A.some((p, i) => B.some((q, j) => segHit(p, A[(i + 1) % A.length], q, B[(j + 1) % B.length])));
const DOOR_MAX = 1.75, FRONT_T = 0.75;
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
  if (!pp) return null;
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
// Things a front of cabinet c between heights z0 and z1 can't go into: other cabinets, other walls, end caps.
function fixedObstacles(c, z0, z1) {
  const w = wall(c.wall), over = (a0, a1) => a0 < z1 - 0.25 && a1 > z0 + 0.25, obs = [];
  S.cabinets.forEach(o => { if (o.id === c.id) return;
    // A Mozaik piece with no fronts (a light rail, an apron) is in the way only where its boards are (0.64.101).
    const bx = o.moz && typeof mozPartBoxes === 'function' && !computeFronts(o).length ? mozPartBoxes(o) : null, fo = bx && frontFrame(o);
    // Each board keeps the whole piece (whole) so a piece placed against or over the front is still let through as before.
    if (fo) { const e = -FRONT_T - frontOff(o), whole = cabPlanPoly(o); bx.forEach(q => { if (!over((o.elev || 0) + q.z0, (o.elev || 0) + q.z1)) return;
      const pg = [fo.P(q.x0, e - q.y0), fo.P(q.x1, e - q.y0), fo.P(q.x1, e - q.y1), fo.P(q.x0, e - q.y1)]; pg.whole = whole; obs.push(pg); }); return; }
    const poly = cabPlanPoly(o); if (poly && over(o.elev || 0, (o.elev || 0) + o.h)) obs.push(poly); });
  // Standing appliances (dishwasher, range, fridge, laundry) are in the way too, so a door beside one stops at its face
  // instead of swinging through it (0.64.4).
  (S.fixtures || []).forEach(fx => { if (!['dw', 'range', 'fridge', 'ucfridge', 'washer', 'dryer'].includes(fx.kind) || !wall(fx.wall)) return;
    if (over(fx.elev || 0, (fx.elev || 0) + (fx.h || 34.5))) { const p = cabPoly(fx); if (p) obs.push(p); } });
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
  const z0 = (c.elev || 0) + f.z0, z1 = (c.elev || 0) + f.z1;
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
    .concat((shutAll || []).filter(q => q.key !== frontKey3(c, f) && q.key !== foldKey && q.z0 < z1 - 0.25 && q.z1 > z0 + 0.25).reduce((a, q) => a.concat(q.poly), []));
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
let openCache = null, shutCache = null;
// 0.64.88 (Ayden 2026-11-30: closing the Argil laundry corner opened the cabinet beside it "and vice versa"): each
// open front keeps the amount it opened to while other cabinets open and close, so only the cabinet clicked moves.
// It is let go when its own cabinet opens or closes (forgetOpen, from setOpen). After an edit it can only open less.
const heldOpen = {};
function forgetOpen(id) { const pre = id + ':'; Object.keys(heldOpen).forEach(k => { if (k.startsWith(pre)) delete heldOpen[k]; }); }
function clearDoorLimits() { openCache = null; shutCache = null; }
// Only which cabinets are open changed (setOpen): the shut fronts of the room are the same, so they are kept.
function clearOpenSolve() { openCache = null; }
// Every open cabinet's doors and drawers, worked out together so none of them run into each other.
// First every drawer slides out, then every door goes to 90° at most, bigger fronts first: a front that would hit
// one already placed opens only as far as it can. Drawers go first (Ayden 2026-11-26: "give drawer cabinet priority"),
// so an open door next to a drawer cabinet swings less instead of holding its drawers back. A 90° corner's bi-fold
// goes before both (0.64.4, Ayden: the corner door "should be open more than this, like almost max"): it needs the
// most room to fold back, so a drawer or door beside it gives way only where it would run into the fold.
// Then doors swing on past 90° where nothing is in the way.
function openSolve() {
  if (openCache) return openCache;
  const items = [];
  S.cabinets.forEach((c, ci) => { if (!ui.open[c.id]) return; computeFronts(c).forEach(f => { if (f.type === 'door' || f.type === 'drawer') items.push({ c, f, ci, area: (f.x1 - f.x0) * (f.z1 - f.z0) }); }); });
  const drw = it => typeof cornerFoldOf === 'function' && it.f.type === 'door' && cornerFoldOf(it.c, it.f) ? 0 : it.f.type === 'drawer' ? 1 : 2;
  // 0.64.23 (Ayden: opening one door snapped the open one beside it shut, both ways): a cabinet that was already
  // open keeps its fronts (up to 90°), and one opened after it opens only as far as it clears them.
  // Cabinets opened together (Open all) share a turn, so drawers, then bigger fronts, still go first among them.
  const turn = it => typeof ui.open[it.c.id] === 'number' ? ui.open[it.c.id] : 0;
  items.sort((a, b) => turn(a) - turn(b) || drw(a) - drw(b) || b.area - a.area || a.ci - b.ci || a.f.row - b.f.row || a.f.idx - b.f.idx || (a.f.x0 - b.f.x0));
  // Every front in the room, shut, with its pull: a door or drawer can't swing or slide into one that stays closed.
  const shutAll = shutCache && shutCache.cabs === S.cabinets ? shutCache.list : [];
  if (!(shutCache && shutCache.cabs === S.cabinets)) S.cabinets.forEach(c => { const fr = frontFrame(c); if (!fr) return; computeFronts(c).forEach(f => { if (f.type !== 'door' && f.type !== 'drawer' && f.type !== 'false') return;
    const z0 = (c.elev || 0) + f.z0, z1 = (c.elev || 0) + f.z1;
    shutAll.push({ key: frontKey3(c, f), z0, z1, poly: f.type === 'door' ? doorPoly(c, f, 0, fr) : drawerPoly(c, f, 0, fr) }); }); });
  shutCache = { cabs: S.cabinets, list: shutAll };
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
  return (openCache = { placed, byKey, shutAll });
}
// How far one front opens: looked up when its cabinet is open, else worked out as if it opened last (closing animation).
// A front that is closing keeps the amount it had while open, so it slides or swings back the way it went out
// (a drawer held back by a bigger one doesn't jump out to full travel and close through it).
const lastOpen = {};
function openAmount(c, f) {
  const sol = openSolve(), k = frontKey3(c, f), hit = sol.byKey[k];
  if (hit) { if (ui.open[c.id]) lastOpen[k] = hit.v; else if (k in lastOpen) return lastOpen[k]; return hit.v; }
  if (!ui.open[c.id] && k in lastOpen) return lastOpen[k];
  const r = openOne(c, f, sol.placed, Math.PI / 2 - 0.02, sol.shutAll); sol.byKey[k] = { c, f, ...r }; return r.v;
}
// The widest a door can swing (radians, up to 1.75) before it runs into a wall, a cabinet that sticks out past it,
// or another open door or drawer.
const doorLimit = (c, f) => openAmount(c, f);
// How far a drawer slides out, after anything in its way.
const frontTravel = (c, f) => openAmount(c, f);
// Which door style a front uses, after the template's frame-height rule.
// Top, middle and bottom drawer fronts can each have their own style on the door template. One drawer is the top one.
function drawerSlotStyle(c, f, dt) {
  if (!dt.drawerTop && !dt.drawerBot) return dt.drawer;
  const dr = computeFronts(c).filter(drawerLike).sort((a, b) => b.z1 - a.z1), i = dr.findIndex(x => Math.abs(x.z0 - f.z0) < 0.01 && Math.abs(x.x0 - f.x0) < 0.01);
  const topZ = dr.length ? dr[0].z1 : 0, botZ = dr.length ? dr[dr.length - 1].z0 : 0;
  if (i >= 0 && Math.abs(f.z1 - topZ) < 0.01) return dt.drawerTop || dt.drawer;
  if (i >= 0 && dr.length > 1 && Math.abs(f.z0 - botZ) < 0.01) return dt.drawerBot || dt.drawer;
  return dt.drawer;
}
// Follows a style's size rules to its replacement, a few hops at most so two styles that point at each other stop.
function sizeRuleStyle(ds, fw, fh) {
  const out = d => { const n = k => d[k] === '' || d[k] == null ? NaN : +d[k]; return fw < n('minW') || fw > n('maxW') || fh < n('minH') || fh > n('maxH'); };
  for (let i = 0; i < 4 && ds.swap && ds.swap !== ds.id && S.doorStyles.some(d => d.id === ds.swap) && out(ds); i++) ds = doorStyle(ds.swap);
  return ds;
}
// The style a front gets before size rules: an opening can pick its own style; otherwise the door template decides.
function frontBaseStyle(c, f, dt) {
  dt = dt || doorTpl(cabSet(c, 'doorT'));
  const ty = f.was || f.type;
  return doorStyle(f.style && S.doorStyles.some(d => d.id === f.style) ? f.style : ty === 'door' ? (c.cat === 'Wall' && dt.wallDoor) || dt.door : ty === 'drawer' || drawerLike(f) ? drawerSlotStyle(c, f, dt) : dt.falseFront);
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
const railArchOf = ds => ds && ds.type === 'fivepiece' && (ds.arch === 'flattop' || ds.arch === 'flattop2') ? ds.arch : '';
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
    const top = Math.abs(fl.z1 - T.z0) < 0.01, bot = a0 === 'flattop2' && Math.abs(fl.z0 - B.z1) < 0.01;
    if (!top && !bot) return null;
    const { x0, x1, z0, z1 } = fl, W = x1 - x0, H = z1 - z0;
    const a = Math.min(+ds.archRun > 0 ? +ds.archRun : W * 0.28, W * 0.45), hT = top ? Math.min(archCut(ds, 'T'), H / 3) : 0, hB = bot ? Math.min(archCut(ds, 'B'), H / 3) : 0;
    if (!(a > 0.2 && (hT > 0.1 || hB > 0.1))) return null;
    // A curve from the stile (t = 0, at full rail width) to the flat (t = 1): x along from xs in direction dx, z off ze by dz.
    const curve = (xs, dx, ze, dz) => { const h = dz > 0 ? hB : hT; return Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return [xs + dx * a * t, ze + dz * h * (1 - sm(t))]; }); };
    const pieces = [], out = [];
    if (bot) { const L = curve(x0, 1, z0, 1), R = curve(x1, -1, z0, 1); pieces.push([[x0, z0], ...L.slice().reverse()].reverse(), [[x1, z0], ...R]); out.push(...L, ...R.slice().reverse()); }
    else out.push([x0, z0], [x1, z0]);
    if (top) { const R = curve(x1, -1, z1, -1), L = curve(x0, 1, z1, -1); pieces.push([[x1, z1], ...R.slice().reverse()].reverse(), [[x0, z1], ...L]); out.push(...R, ...L.slice().reverse()); }
    else out.push([x1, z1], [x0, z1]);
    return { fl, pieces, out };
  }).filter(Boolean);
}
// A mitered frame: the outside stiles and rails meet on 45° lines at the four corners.
const miterFrame = ds => !!ds && ds.joint === 'miter' && ds.type !== 'slab' && !onePieceFrame(ds);
// The four outside frame pieces of a front as polygons [[x, z], ...] in front-local inches, each with its kind: square-cut
// (stiles full height, rails between them) or mitered (each piece runs to the corner on a 45° line). Mid rails and stiles
// are always square-cut. Used for the joint lines and the grain direction in elevation, door previews and 3D.
function framePolys(ds, lay, fw, fh) {
  const st = lay.frame.filter(m => m.kind === 'stile' || m.kind === 'rail');
  if (!miterFrame(ds)) return lay.frame.map(m => ({ kind: m.kind, pts: [[m.x0, m.z0], [m.x1, m.z0], [m.x1, m.z1], [m.x0, m.z1]] }));
  const L = st.find(m => m.side === 'L'), R = st.find(m => m.side === 'R'), B = st.find(m => m.side === 'B'), T = st.find(m => m.side === 'T');
  const sl = L.x1, sr = R.x0, rb = B.z1, rt = T.z0;
  return [
    { kind: 'stile', pts: [[0, 0], [sl, rb], [sl, rt], [0, fh]] }, { kind: 'stile', pts: [[fw, 0], [fw, fh], [sr, rt], [sr, rb]] },
    { kind: 'rail', pts: [[0, 0], [fw, 0], [sr, rb], [sl, rb]] }, { kind: 'rail', pts: [[0, fh], [sl, rt], [sr, rt], [fw, fh]] },
    ...lay.frame.filter(m => m.kind !== 'stile' && m.kind !== 'rail').map(m => ({ kind: m.kind, pts: [[m.x0, m.z0], [m.x1, m.z0], [m.x1, m.z1], [m.x0, m.z1]] })),
  ];
}
// 0.64.73 (Ayden 2026-11-30: "when its a buyout door i want those settings to take affect"): a bought framed door (Buyout,
// Bywater, or any frame material but HDM/MDF, routed and two-piece styles too) is a real five-piece door, so it shows its
// joints, Traditional/Mitered, and rails with the grain across. Only a shop-made HDM/MDF frame is one solid piece.
const boughtFrame = ds => !!ds && ds.type !== 'slab' && (ds.source === 'buyout' || !!ds.bwBuy || (typeof shopMadeDoorMat === 'function' && !shopMadeDoorMat(mat(ds.mat))));
const fivePieceLook = ds => !!ds && ds.type !== 'slab' && !onePieceFrame(ds);
const onePieceFrame = ds => !!ds && (cncFramed(ds) || ds.type === 'fivepiece') && !boughtFrame(ds);
function frontStyle(c, f) {
  const dt = doorTpl(cabSet(c, 'doorT'));
  let ds = frontBaseStyle(c, f, dt);
  const fh = f.z1 - f.z0, fw = f.x1 - f.x0;
  ds = withFinish(sizeRuleStyle(ds, fw, fh), c);
  // 0.63.22 (Ayden 2026-11-24: "we only make hdm doors in house, if the material is maple doors we have other people make it"):
  // a door style with a frame in any material but HDM/MDF is ordered from the door maker (Buyout).
  if (ds.type !== 'slab' && ds.source !== 'buyout' && typeof shopMadeDoorMat === 'function' && !shopMadeDoorMat(mat(ds.mat))) ds = { ...ds, source: 'buyout' };
  // 0.64.45: bought framed doors are traditional (cope and stick) or mitered, by the job's or room's Door joints pick.
  if (ds.type !== 'slab' && ds.source === 'buyout') ds = { ...ds, joint: cabSet(c, 'doorJoint') === 'miter' ? 'miter' : 'cope' };
  if (grainH(c)) ds = { ...ds, grainH: true };
  // 0.63.35: the style's split rules and the section's own mid stiles and rails (Face tab).
  ds = splitDs(ds, fw, fh, frontKind(c, f, ds), f.mids);
  const { nR, nS, mrs, mss } = doorMids(ds, fw, fh), sum = a => a.reduce((x, y) => x + y, 0);
  const mp = +ds.minPanel > 0 ? +ds.minPanel : 2, needH = (+ds.rT || ds.rail) + (+ds.rB || ds.rail) + sum(mrs) + (nR + 1) * mp, needW = (+ds.sL || ds.stile) + (+ds.sR || ds.stile) + sum(mss) + (nS + 1) * mp;
  const framed = ds.type !== 'slab' && fh >= Math.max(needH, (f.was || f.type) === 'door' ? 0 : dt.minFrameHeight || 0) && fw >= needW;
  // 0.64.108: a framed style's front too small for its frame is ordered as a slab, so it is priced as one (doorWoodTable).
  if (!framed && ds.type !== 'slab') ds = { ...ds, _flat: 1 };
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
    { kind: 'rail', side: 'B', x0: SL, z0: 0, x1: fw - SR, z1: RB }, { kind: 'rail', side: 'T', x0: SL, z0: fh - RT, x1: fw - SR, z1: fh },
  ];
  const ws = splitSizes(ds.splitW, nS + 1, fw - SL - SR - sum(mss), fw, fh), hs = splitSizes(ds.splitH, nR + 1, fh - RT - RB - sum(mrs), fw, fh), fields = [];
  const cols = [], rows = []; let x = SL, z = fh - RT;
  ws.forEach((w, i) => { cols.push([x, x + w]); x += w + (mss[i] || 0); });
  hs.forEach((h, i) => { rows.push([z - h, z]); z -= h + (mrs[i] || 0); });
  for (let i = 0; i < nS; i++) frame.push({ kind: 'midstile', i, x0: cols[i][1], z0: RB, x1: cols[i][1] + mss[i], z1: fh - RT });
  // Each opening is numbered across then down from the top left, and can swap its panel for another kind.
  cols.forEach(([x0, x1], ci) => {
    for (let ri = 0; ri < nR; ri++) frame.push({ kind: 'midrail', i: ri, x0, z0: rows[ri][0] - mrs[ri], x1, z1: rows[ri][0] });
    rows.forEach(([z0, z1], ri) => { const i = ri * cols.length + ci; fields.push({ x0, z0, x1, z1, i, pt: twoPt(ds, (ds.fieldPanels || [])[i] || ds.panelType) }); });
  });
  fields.sort((a, b) => a.i - b.i);
  return { frame, fields };
}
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
const fMids = o => o && o.mids && (o.mids.S != null || o.mids.R != null) ? { mids: { ...o.mids } } : {};
// What kind of front this is for the rules.
// 0.63.50: the top drawer of a cabinet is 'drawer-top' when the style has a Top drawer fronts rule (only then is it looked for).
function frontKind(c, f, ds) {
  if (c && c.made === 'apfront') return 'apfront';
  const t = (f && (f.was || f.type)) || 'door';
  if ((t === 'drawer' || drawerLike(f)) && ds && (ds.splitRules || []).some(r => r.on === 'topdrawer') && c && !c.made) {
    try { const dr = computeFronts(c).filter(drawerLike); const top = Math.max(...dr.map(x => x.z1)); if (Math.abs(f.z1 - top) < 0.01) return 'drawer-top'; } catch (_) {}
  }
  return t === 'drawer' || t === 'false' ? 'drawer' : 'door';
}
const splitNum = v => v !== '' && v !== null && v !== undefined && isFinite(+v);
function splitRuleHits(r, fw, fh, kind) {
  const on = r.on || 'any';
  if (on !== 'any' && on !== kind && !(on === 'panel' && kind === 'island') && !(on === 'drawer' && kind === 'drawer-top') && !(on === 'topdrawer' && kind === 'drawer-top')) return false;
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
function pullPlacement(c, f) {
  // A false front gets a pull only when its row asks for one (glued-on drawer fronts that should look like drawers).
  if (f.type !== 'door' && f.type !== 'drawer' && !(f.type === 'false' && f.pull)) return null;
  // A 90° corner's bi-fold takes one pull (Ayden 2026-11-25: "corner only needs one set of handles"), on the folding
  // door at its free end: pulling it folds that door onto the other one, then the pair swings open (0.63.68).
  if (f.type === 'door' && typeof cornerFoldOf === 'function' && cornerFoldOf(c, f)) return null;
  const dt = doorTpl(cabSet(c, 'doorT'));
  const asDoor = (f.was || f.type) === 'door';
  const p = hwPick(cabSet(c, 'pull') || (asDoor ? dt.pull : dt.drawerPull), 'pull'); if (!p) return null;
  const fh = f.z1 - f.z0, fw = f.x1 - f.x0, len = p.lengthMM * MM;
  if (!asDoor) {
    const z = dt.drawerPullFromTop > 0 ? fh - dt.drawerPullFromTop : fh / 2;
    return { hw: p, x: fw / 2, z, vertical: false };
  }
  // 0.64.31 (Ayden 2026-11-27: "handles dont line up correctly, they need to be closer to the center of the stile same height"):
  // on a framed door the pull sits on the middle of its latch-side stile, so a pair's pulls line up on the meeting stiles.
  // A slab door (or one too small for its frame) keeps the template's From edge.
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
  return { hw: p, x, z, vertical: true };
}
// Pull holes go right through the front, so their depth is the front material's thickness (T).
function pullHoles(pp, T) {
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
// Where shelves and inserts sit inside the box, in cabinet coordinates (x from the left outside, z up from the cabinet bottom).
function interiorLayout(c, p, fronts) {
  p = p || effParams(c); fronts = fronts || computeFronts(c, p);
  const cm = mat(cabMatT(cabSet(c, 'cabMatT')).carcass) || S.materials[0], t = cm.thick;
  const tk = hasToe(c) ? p.toeKickHeight : 0, zIn0 = tk + t, zIn1 = c.h - t, inW = c.w - 2 * t;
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
  const out = { p, t, zIn0, zIn1, inW: pk ? inW - pk.wL - pk.wR : inW, x0: t + (pk ? pk.wL : 0), pocket: pk, zones, low, spacer: Math.max(hasDoors && !faceFrame(c) ? t : 0, ffOverhang(c, t)), divX: null, rollouts: [], trays: [], bins: [], lazy: [], pulls: [], bom: [] };
  // An insert goes in the door opening it names (it.row), or else the bottom one.
  const used = new Set();
  ins.forEach((it, ii) => {
    const low = (it.row !== undefined && it.row !== '' && zones.find(z => z.row === +it.row)) || out.low;
    // A product made in the insert designer builds its own parts (dpBuild); it is still drawn like its kind.
    const designed = typeof intItemOf === 'function' && ((intItemOf(it) || {}).parts || []).length > 0;
    // These fill their opening top to bottom, so it gets no adjustable shelves (tray dividers would have to go through them).
    if (SHELF_BLOCKERS.includes(it.type) && low) used.add(low);
    if (it.type === 'divider') out.divX = it.x > 0 ? Math.min(c.w - t * 1.5, t + it.x) : c.w / 2;
    else if (['rollout', 'rotray', 'roshelf'].includes(it.type) && low) {
      // Roll-out trays and shelves are roll-outs with low sides (a lip on a shelf).
      const label = { rollout: 'Roll-out', rotray: 'Roll-out tray', roshelf: 'Roll-out shelf' }[it.type];
      const n = Math.max(1, it.n | 0), h = it.h > 0 ? it.h : { rollout: 4, rotray: 2.5, roshelf: 1.5 }[it.type], step = (low[1] - low[0]) / n;
      for (let i = 0; i < n; i++) out.rollouts.push({ z: low[0] + 0.5 + i * step, h: Math.min(h, step - 1), label, designed, ins: ii });
    } else if (it.type === 'traydiv' && low) out.trays.push({ n: Math.max(1, it.n | 0), z0: low[0], z1: low[1], designed, ins: ii });
    else if (it.type === 'trash') { if (low) out.bins.push({ z0: low[0], z1: low[1], ins: ii }); out.bom.push(it.name || insertType('trash').def.name); }
    else if (it.type === 'lazy') { if (low) out.lazy.push({ z0: low[0], z1: low[1], ins: ii }); out.bom.push(it.name || insertType('lazy').def.name); }
    else if (it.type === 'pullout') { if (low) out.pulls.push({ z0: low[0], z1: low[1], ins: ii }); out.bom.push(it.name || insertType('pullout').def.name); }
    else if (it.type === 'other') out.bom.push(it.name || 'Insert');
  });
  out.shelfZones = zones.filter(z => !used.has(z));
  // 0.63.74: an opening split inside (row.inner, intsplit.js) has its own fixed shelves, partitions and shelves.
  const inr = typeof innerTree === 'function' ? innerTree(c, p, out, t) : null;
  if (inr) { out.inner = inr; out.shelfZones = out.shelfZones.filter(z => !inr.rows.includes(z.row)); }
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
    const o = colOpening(c, f, t), [z0, z1] = drawerSpan(c, p, f, Math.max(f.z0, zIn0), Math.min(f.z1, zIn1), t, rails);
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

/* ---------- Edgebanding ---------- */
// Which band goes on each edge of a part kind under a part template: { L1: bandId or '', ... }.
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
  if (t === undefined) t = (mat(cabMatT(cabSet(c, 'cabMatT')).carcass) || S.materials[0]).thick;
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
    // 0.63.0: a side-by-side row has a fixed shelf over and under it (where another row is), so its partitions stand on
    // something and the sections behind them close off, as Mozaik's automatic interior does.
    if (nx && solid && (rowCols(c, r) || rowCols(c, nx))) {
      const b = first(i + 1);
      if (b) out.shelves.push({ row: i, auto: true, cols: true, z: r3(Math.min(zIn1 - t, Math.max(zIn0 + t, (f.z0 + b.z1) / 2))) });
      return;
    }
    if (rowCols(c, r)) return;
    // A microwave opening always has its fixed shelf, placed as Ayden's Mozaik library does (mwShelfZ in bidprod.js).
    const mz = typeof mwShelfZ === 'function' ? mwShelfZ(c, p, i, f, t) : null;
    if (nx && (mz !== null || r.fixShelf || (auto && !r.noStop && r.type !== 'drawer' && nx.type === 'drawer'))) {
      // 0.63.70 (Ayden: fixed shelf "centered between both doors"): a door over a drawer gets its shelf centred on the gap
      // too, so the door has something to close against (it used to sit just under the door, flush with its bottom).
      const b2 = r.type === 'door' || nx.type === 'door' ? first(i + 1) : null, zc = b2 ? (f.z0 + b2.z1) / 2 : f.z0 - t / 2;
      out.shelves.push({ row: i, auto: mz === null && !r.fixShelf, ...(mz !== null ? { mw: true } : {}), z: r3(Math.min(zIn1 - t, Math.max(zIn0 + t, mz !== null ? mz : zc))) });
    }
    if (auto && !r.noStop && r.type === 'drawer' && !(i > 0 && rows[i - 1].type === 'drawer' && !rowCols(c, rows[i - 1])) && nx) {
      const b = first(i + 1); if (b) out.stretchers.push({ row: i, z: r3(Math.min(zIn1 - t, Math.max(zIn0 + t, (f.z0 + b.z1) / 2))) });
    }
    // 0.63.69 (Ayden 2026-11-25): every other split with a door at it gets a stop for the doors to close against, so
    // they can't swing into the cabinet, centred on the gap between the fronts. Door over drawer and drawer over door
    // already have one (above).
    const b = nx && (auto || cornerStop) && !r.noStop && first(i + 1);
    if (b && doorStopSplit(c, r, nx, f, b) && !out.shelves.some(q => q.row === i) && !out.stretchers.some(q => q.row === i)) {
      const z = r3(Math.min(zIn1 - t, Math.max(zIn0 + t, (f.z0 + b.z1) / 2)));
      // Bases get a Door stretcher at the front, uppers and talls a fixed shelf (Ayden 2026-11-25: fixed shelf "only on
      // uppers and talls").
      if (c.cat === 'Base') out.stretchers.push({ row: i, door: true, z }); else out.shelves.push({ row: i, auto: true, door: true, z, ...(ac ? { corner: true } : {}) });
    }
  });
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
// 2026-11-18). Farm house, apron and vanity sinks keep the flat stretcher like there, and so does a sink with real drawers on top. Returns the apron height, or 0.
function sinkApronH(c, p) {
  p = p || effParams(c); const h = +p.sinkApron || 0;
  if (h <= 0 || c.cat !== 'Base' || (c.construction || {}).top !== 'stretchers' || faceFrame(c) || angledCorner(c) || blindCorner(c) || hasCabShape(c) || (cabTopShape(c) || {}).edges) return 0;
  const lib = [...(S.library || []), ...(typeof AMERICAN_LIB !== 'undefined' ? AMERICAN_LIB : [])].find(l => l.id === c.libId) || {};
  const txt = [c.name, lib.name, lib.folder, lib.desc].join(' ');
  // Real drawers at the top (a drawer sink) keep the flat stretcher: the apron would stand in front of them.
  if (((c.rows || [])[0] || {}).type === 'drawer') return 0;
  return /sink/i.test(txt) && !/farm|apron|vanity/i.test(txt) ? Math.min(h, c.h / 2) : 0;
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
  [...rails.stretchers, ...rails.shelves].forEach(q => {
    if (q.z < f.z0 - t || q.z > f.z1 + t) return;
    if (q.z < (f.z0 + f.z1) / 2) z0 = Math.max(z0, q.z + t / 2); else z1 = Math.min(z1, q.z - t / 2);
  });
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
      const gx = [...new Set(fronts.filter(f => f.row === i && f.gxR !== null && f.gxR !== undefined).map(f => r3(f.gxR)))].sort((a, b) => a - b);
      gx.forEach((g, k) => out.push({ row: i, k: k + 1, cols: true, x: r3(g - t / 2), z0: r3(z0), z1: r3(z1) }));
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
  const sl = hwPick(cabSet(c, 'slide'), 'slide'); if (!sl || f.face) return null;
  const mt = cabMatT(cabSet(c, 'cabMatT')), dmt = cabDrawerMatT(c);
  const cm = mat(mt.carcass) || S.materials[0], t = cm.thick, bm = mat(mt.back) || cm, bt = bm.thick;
  const ffr = faceFrame(c), W = c.w, D = c.d - (ffr ? ffr.thick : 0), tk = hasToe(c) ? p.toeKickHeight : 0, inD = D - p.backInset - bt, inW = W - 2 * t;
  const nominal = nominalFor(sl, inD); if (!nominal) return null;
  const ffOpen = !!(ffr && f.open && !blindCorner(c));
  const [z0, z1] = drawerSpan(c, p, f, Math.max(ffOpen ? f.open.z0 : f.z0, tk + t), Math.min(ffOpen ? f.open.z1 : f.z1, c.h - t), t, caseRails(c, p, null, t));
  const bh =Math.floor(((z1 - z0) - (sl.bottomClearMM + sl.topClearMM) * MM) * 4) / 4; if (bh < 2.5) return null;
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
  return { x0, x1: x0 + ow, z: z0 + sl.bottomClearMM * MM, h: bh, d: nominal, st: dm.thick, bt: dbm.thick, rec: sl.bottomRecessMM * MM, front: D, side: dm, bottom: dbm, full: !!drawerBoxBuild(dmt, dm.thick, dbm.thick, 0, 0, nominal, ow, bh).type };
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

/* ---------- Parts ---------- */
function buildParts(c) {
  // Mozaik products (fillers, C mold, hoods...) bring their own parts (js/mozprod.js).
  if (c.moz && typeof isMoz === 'function' && isMoz(c)) { const mb = mozBuildParts(c); return typeof shelfExtras === 'function' ? shelfExtras(c, mb) : mb; }
  if (c.made && typeof madeBuildParts === 'function' && madeDef(c)) return madeBuildParts(c);
  const p = effParams(c), lbl = LBL[c.id] || c.name;
  const mt = cabMatT(cabSet(c, 'cabMatT')), dmt = cabDrawerMatT(c);
  const cm = mat(mt.carcass) || S.materials[0], t = cm.thick;
  const bm = mat(mt.back) || cm, bt = bm.thick, sm = mat(mt.shelf) || cm, tkm = toeMat(c, mt) || cm;
  const pin = hwPick(roomSet('shelfpin'), 'shelfpin'), hg = hwPick(cabSet(c, 'hinge'), 'hinge'), sl = hwPick(cabSet(c, 'slide'), 'slide');
  const hgAll = hg;
  // Room in every groove and dado (Ayden 2026-11-10: a little slop, or a slightly thick sheet won't go in).
  const gcB = Math.max(0, +(p.grooveClear ?? 0.03125) || 0);
  // A face frame is part of the cabinet's depth, so the box behind it is that much shallower.
  const ffr = faceFrame(c), W = c.w, H = c.h, D = c.d - (ffr ? ffr.thick : 0), tk = hasToe(c) ? p.toeKickHeight : 0;
  const parts = [], bom = {}, warn = [], ptT = partTpl(cabSet(c, 'partT'));
  const addB = (k, q) => { if (k) bom[k] = (bom[k] || 0) + q; };
  const part = (name, m, L, Wd, o = {}) => {
    const band = partBands(ptT, o.kind);
    const pt = { cab: lbl, cabId: c.id, name, kind: o.kind || '', mat: m.id, L, W: Wd, T: m.thick, qty: o.qty || 1, grain: !!m.grain, band, edges: edgeSummary(o.kind, band), ops: o.ops || [] };
    if (!(L > 0) || !(Wd > 0)) warn.push(`${name} has a zero or negative size. Check the cabinet dimensions.`);
    parts.push(pt); return pt;
  };
  const zIn0 = tk + t, zIn1 = H - t, inW = W - 2 * t;
  const backY = D - p.backInset - bt, inD = backY;
  const leftOps = [], rightOps = [];
  // Where each hinge's mounting plate sits on a side, so shelf pin holes stay out from under it.
  const plateZones = [], edgePlateAt = [];
  const fronts = computeFronts(c, p), rails = caseRails(c, p, fronts, t);
  const dParts = drawerPartitions(c, p, fronts, t, rails).map(q => ({ ...q, ops: [] })), bpC = blindPart(c, p, t);
  if (fronts.overfull) warn.push('Front rows are taller than the cabinet. Reduce a fixed row height.');
  // Pocket doors (pocket.js): their hinges go on the pocket system, not on the cabinet side.
  const pk = typeof pocketInfo === 'function' ? pocketInfo(c, p, fronts, t, zIn0, zIn1) : null;

  const frontPart = (label, f) => {
    const hg = (f.face && cornerHingeHw(c, f)) || hgAll; // a corner door can take its own hinge
    const fh = f.z1 - f.z0, fw = f.x1 - f.x0, isDoor = f.type === 'door';
    const { ds, framed } = frontStyle(c, f), dm = mat(ds.mat) || cm;
    const cupY = hg ? (hg.cupEdgeMM + hg.cupDiaMM / 2) * MM : 0; // no hinge: the front is glued on
    const hinges = [];
    if (isDoor && hg) {
      hinges.push(...hingeHeights(p, fh, hg)); const n = hinges.length;
      const hk = cornerHinge(c, f, hg);
      // On a face frame the plates screw to the frame's stile, so the box sides get no plate holes.
      addB(hk.name, n); if (hk.plate) addB(hk.name + (ffr ? ' face frame mounting plate' : ' mounting plate'), n);
      // A corner door's plates go on whatever its hinge end meets: a box side, or the end panel on the return leg
      // (drilled once that panel is made, in edgePlates). A bi-fold's second door hangs on the first, so no plates.
      const he = f.face && hk.plate ? cornerHingeEnd(f) : null, atSide = he && (Math.abs(he.x) < 0.05 ? 'L' : Math.abs(he.x - W) < 0.05 ? 'R' : '');
      if (he && !atSide && !ffr) hinges.forEach(hp => edgePlateAt.push({ p: { x: he.x, y: he.z }, z: f.z0 + hp, hg }));
      // A door in the middle of a row (4 doors across, no divider) hinges on nothing: no side can take its plates.
      // (A blind corner door hinges on the blind inside panel, which takes the plates.)
      // 0.63.0: a door in a side-by-side section hinged on the split screws its plates to the partition there.
      const hp = f.cell !== undefined && !ffr ? dParts.find(q => q.row === f.row && q.cols && q.k === (f.hinge === 'R' ? f.col + 1 : f.col) && (f.hinge === 'R' ? f.gxR !== null && Math.abs(f.gxR - f.x1) < 1 : f.gxL !== null && Math.abs(f.x0 - f.gxL) < 1)) : null;
      const midHinge = !f.face && !ffr && hk.plate && !hp && (f.hinge === 'R' ? (bpC && bpC.side === 'R' ? bpC.x1 : W) - f.x1 : f.x0 - (bpC && bpC.side === 'L' ? bpC.x0 : 0)) > t + 0.5;
      const mhMsg = `A door hinges in the middle of ${lbl} with no side to screw its hinge plates to. Change the door count, or hinge the door on a side.`;
      if (midHinge && !warn.includes(mhMsg)) warn.push(mhMsg);
      const inPocket = pocketOf(c, f, pk);
      if (inPocket) { addB(POCKET_HW, 1); if (fw > inD - 0.5) warn.push(`A ${fmtLen(fw)}" pocket door is wider than ${lbl} is deep inside (${fmtLen(inD)}"), so it can't slide all the way in.`); }
      const hpP = hp;
      if ((!f.face || atSide) && !ffr && hk.plate && !midHinge && !inPocket) hinges.forEach(hp => {
        const z = f.z0 + hp, ops = hpP ? hpP.ops : (atSide || f.hinge) === 'L' ? leftOps : rightOps, dz = hpP ? hpP.z0 : 0;
        hg.plateHoles.forEach(ph => ops.push({ type: 'bore', x: hpP ? r3(z + ph.dz * MM - dz) : z + ph.dz * MM, y: ph.y * MM, dia: ph.dia * MM, depth: hpP ? Math.min(ph.depth * MM, Math.floor((t - 0.13) / 2 * 100) / 100) : ph.depth * MM, face: hpP ? (f.hinge === 'R' ? 'left' : 'right') : 'inside', why: 'hinge plate' }));
        if (hg.plateHoles.length) { const ys = hg.plateHoles.map(ph => ph.y * MM), half = Math.max(25, ...hg.plateHoles.map(ph => Math.abs(ph.dz) + 10)) * MM;
          plateZones.push({ ops, z0: z - dz - half, z1: z - dz + half, y0: Math.min(...ys) - 12 * MM, y1: Math.max(...ys) + 12 * MM }); }
      });
    }
    // Cup holes in front-local coordinates, y from the left edge as seen from the front.
    const sgn = f.hinge === 'R' ? -1 : 1, edgeY = f.hinge === 'R' ? fw : 0;
    const cupOps = [];
    hinges.forEach(hp => {
      cupOps.push({ type: 'bore', x: hp, y: edgeY + sgn * cupY, dia: hg.cupDiaMM * MM, depth: hg.cupDepthMM * MM, face: 'back', why: 'hinge cup' });
      (hg.cupExtra || []).forEach(e => cupOps.push({ type: 'bore', x: hp + e.dx * MM, y: edgeY + sgn * (cupY + e.dy * MM), dia: e.dia * MM, depth: e.depth * MM, face: 'back', why: 'hinge dowel' }));
    });
    const pp = pullPlacement(c, f), pullOps = pp ? pullHoles(pp, dm.thick) : [];
    if (pp) addB(pp.hw.name, 1);
    // Buyout fronts come from the door maker: hinges and pulls stay on the list, but no parts get cut.
    if (ds.source === 'buyout') return;
    const lay = doorLayout(ds, fw, fh, framed), dName = (PANEL_DESIGNS.find(d => d.v === ds.design) || {}).l || '';
    const edgeOp = ds.edgeProfile !== 'square' ? [{ type: 'edge', profile: ds.edgeProfile, face: 'front', why: 'outside edge' }] : [];
    // Design grooves for one field, shifted into the coordinates of the part they are cut in (part x = front z, part y = front x).
    const grooveOps = (fl, ox = 0, oz = 0, extraDepth = 0) => ds.design === 'none' || (ds.design === 'xbrace' && ds.type === 'fivepiece') ? [] : designLines(ds, fl).map(l => ({
      type: 'groove', x1: l.z1 - oz, y1: l.x1 - ox, x2: l.z2 - oz, y2: l.x2 - ox, width: ds.grooveW, depth: ds.grooveDepth + extraDepth, face: 'front',
      tool: ds.design === 'beadboard' ? 'beading bit' : ds.design === 'xbrace' ? 'flat bit' : '90° V-bit', why: dName }));
    const glassBom = fl => addB(`Glass ${fmtLen(fl.x1 - fl.x0 + 2 * (ds.tenon || 0.375) - 0.125, 1)} × ${fmtLen(fl.z1 - fl.z0 + 2 * (ds.tenon || 0.375) - 0.125, 1)}`, 1);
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
        if (fl.pt === 'glass') return glassBom(fl);
        if (fl.pt === 'open') return;
        const raised = fl.pt === 'raised', L = fl.z1 - fl.z0 + 2 * tn - 0.125, Wd = fl.x1 - fl.x0 + 2 * tn - 0.125, k = L.toFixed(3) + Wd.toFixed(3) + raised;
        const pfl = { x0: 0, z0: 0, x1: Wd, z1: L }, ops = [...grooveOps(pfl)];
        if (raised) ops.push({ type: 'profile', x: 0, y: 0, w: L, h: Wd, inset: ds.raiseW + tn, depth: ds.pocketDepth || 0.25, face: 'front', tool: 'raised panel bit', why: 'raised panel' });
        (panels[k] = panels[k] || { L, Wd, ops, raised, qty: 0 }).qty++;
        if (ds.design === 'xbrace') part(label + ' X brace', dm, Math.hypot(fl.x1 - fl.x0, fl.z1 - fl.z0), ds.grooveW, { qty: 2, kind: 'frame' });
      });
      Object.values(panels).forEach(pn => part(label + (pn.raised ? ' raised panel' : ' panel'), pn.raised ? (mat(ds.panelMat) || dm) : pm, pn.L, pn.Wd, { qty: pn.qty, kind: 'frame', ops: pn.ops }));
      const nGlass = lay.fields.filter(fl => fl.pt === 'glass').length;
      if (nGlass) addB('Glass retainer clips', 8 * nGlass);
    } else {
      // 0.64.75: on a framed door whose opening is cut out for a separate panel (two-piece, Shaker bevel), a pull hole
      // inside the opening would land in the part that drops out, so it is drilled through that panel instead.
      const inOpen = o => framed && lay.fields.some(fl => (fl.pt === 'insert' || twoPt(ds, fl.pt) === 'insert') && o.x > fl.z0 && o.x < fl.z1 && o.y > fl.x0 && o.y < fl.x1);
      const ops = [...cupOps, ...pullOps.filter(o => !inOpen(o)), ...edgeOp], inserts = {};
      lay.fields.forEach(fl => {
        const pk = { x: fl.z0, y: fl.x0, w: fl.z1 - fl.z0, h: fl.x1 - fl.x0 };
        if (!framed) { ops.push(...grooveOps(fl)); return; }
        if (fl.pt === 'glass' || fl.pt === 'open' || fl.pt === 'insert') {
          ops.push({ type: 'cutout', ...pk, face: 'front', why: { glass: 'glass opening', open: 'open panel', insert: 'panel opening' }[fl.pt] });
          if (fl.pt === 'glass') { ops.push({ type: 'rabbet', ...pk, width: 0.375, depth: 0.375, face: 'back', why: 'glass rabbet' }); glassBom(fl); }
          if (fl.pt === 'insert') {
            // A separate panel dropped into a rabbet from the back, cut from the panel material.
            const two = ds.type === 'twopiece', rw = two ? +ds.recessW || 0.375 : 0.375, rd = two ? +ds.recessD || 0.375 : 0.375, gap = two ? +ds.panelGap || 0 : 0.0625;
            ops.push({ type: 'rabbet', ...pk, width: rw, depth: rd, face: 'back', why: 'panel rabbet' });
            const L = pk.w + 2 * rw - gap, Wd = pk.h + 2 * rw - gap, off = rw - gap / 2, pt = (mat(ds.panelMat) || dm).thick;
            const ph = pullOps.filter(o => o.x > fl.z0 && o.x < fl.z1 && o.y > fl.x0 && o.y < fl.x1).map(o => ({ ...o, x: r3(o.x - fl.z0 + off), y: r3(o.y - fl.x0 + off), depth: pt }));
            const k = L.toFixed(3) + Wd.toFixed(3) + ph.map(o => o.x + ',' + o.y).join(';');
            (inserts[k] = inserts[k] || { L, Wd, ops: [...grooveOps({ x0: 0, z0: 0, x1: Wd, z1: L }), ...ph], qty: 0 }).qty++;
          }
          return;
        }
        ops.push({ type: 'pocket', ...pk, depth: ds.pocketDepth, face: 'front', profile: ds.insideProfile, why: 'panel recess' });
        if (fl.pt === 'raised') ops.push({ type: 'profile', ...pk, inset: ds.raiseW, depth: ds.pocketDepth, face: 'front', tool: 'raised panel bit', why: 'raised panel' });
        ops.push(...grooveOps(fl, 0, 0, ds.pocketDepth));
      });
      const fp = part(label, dm, fh, fw, { kind: label === 'Drawer front' ? 'drawerFront' : 'door', ops });
      // CNC Cutlist cuts the recess and edges of a made door with its own panel tool group.
      // 0.64.75: only when it shows its frame; a front too small for one is a slab and gets no frame cuts.
      if (ds.cncGroup && framed) fp.cncGroup = ds.cncGroup;
      Object.values(inserts).forEach(pn => part(label + (ds.type === 'twopiece' ? ' panel' : ' insert panel'), mat(ds.panelMat) || dm, pn.L, pn.Wd, { qty: pn.qty, kind: 'frame', ops: pn.ops }));
    }
  };

  // One front panel (the mini cabinets): doors and false fronts become V-grooved lines and shaker recesses on a single
  // glued-on panel, so no small fronts get cut. Drawers with boxes and corner faces still get their own fronts.
  const onePc = !!p.onePieceFront && fronts.some(f => f.type === 'door' || f.type === 'false') && !fronts.some(f => f.face);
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
    else if (f.type === 'false') frontPart('False front', f);
    else if (f.type === 'drawer') {
      frontPart('Drawer front', f);
      if (f.face) { if (!warn.some(w => w.startsWith('Drawers on a corner'))) warn.push('Drawers on a corner\'s angled faces get their fronts only; build the drawer boxes by hand.'); return; }
      if (!sl) { warn.push('No drawer slide in the hardware library.'); return; }
      const dm = mat(dmt.sides) || cm, dbm = mat(dmt.bottom) || bm, st = dm.thick;

      const nominal = nominalFor(sl, inD);
      if (!nominal) { warn.push(`No ${sl.name} length fits ${fmtLen(inD, 1)} inside depth.`); return; }
      // A face frame drawer fits between the rails of its opening.
      const ffOpen = !!(ffr && f.open && !blindCorner(c));
      const [z0, z1] = drawerSpan(c, p, f, Math.max(ffOpen ? f.open.z0 : f.z0, zIn0), Math.min(ffOpen ? f.open.z1 : f.z1, zIn1), t, rails);
      const boxBot = z0 + sl.bottomClearMM * MM;
      const bh = Math.floor(((z1 - z0) - (sl.bottomClearMM + sl.topClearMM) * MM) * 4) / 4;
      if (bh < 2.5) { warn.push(`Drawer opening at ${fmtLen(f.z0, 1)} is too short for a drawer box.`); return; }
      // A blind corner's drawer runs beside the blind side, on a partition the height of its opening.
      const bwD = blindCorner(c) ? blindWidth(c) : 0;
      if (bwD && !bpC) part('Drawer partition', cm, r3(z1 - z0), r3(inD), { kind: 'divider' });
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
      if ((bx.type === 'slide12' ? runSide - sl.sideThickMM * MM > 0.03 : Math.abs(st - sl.sideThickMM * MM) > 0.03) && !warn.some(w => w.startsWith('Drawer box material')))
        warn.push(bx.type === 'slide12' ? `Drawer box material is ${fmtLen(st, 1)}; trimmed to ${fmtLen(runSide, 1)} it is still thicker than the ${fmtLen(sl.sideThickMM * MM, 1)} sides ${sl.name} expects. Trim more in the drawer material template.`
          : `Drawer box material is ${fmtLen(st, 1)} but ${sl.name} expects ${fmtLen(sl.sideThickMM * MM, 1)} sides.`);
      part('Drawer side', dm, nominal, bh, { qty: 2, kind: 'drawerBox', ops: sideOps });
      part('Drawer box front', dm, ow - 2 * st, bh, { kind: 'drawerBox', ops: [groove(ow - 2 * st)] });
      const bk = part('Drawer box back', dm, ow - 2 * st, bx.backH, { kind: 'drawerBox', ops: backOps });
      if (bx.notchH > 0) Object.assign(bk, notchedBack(ow - 2 * st, bx.backH, bx.notchW, bx.notchH));
      part('Drawer bottom', dbm, bx.botL, bx.botW, { kind: 'drawerBottom', ops: bottomOps });
      addB(slideBomName(sl, nominal), 1);
      addB(sl.bomExtra, 1);
      if (ffSp > 0.03) {
        if (false && Math.abs(ffSp - t) > 0.07 && !warn.some(w => w.startsWith('Drawer spacers'))) warn.push(`Drawer spacers need to be ${fmtLen(ffSp, 1)} thick to bring the runners out to the face frame; the box material is ${fmtLen(t, 1)}.`);
        part('Drawer slide spacer', cm, inD, 2.5, { qty: 2, kind: 'spacer', ops: (sl.cabHoles || []).filter(h => slideHoleY(sl, nominal, h) !== null).map(h => ({ type: 'bore', x: slideHoleY(sl, nominal, h), y: 1.25, dia: h.dia * MM, depth: h.depth * MM, face: 'inside', why: sl.name + ' runner' })) });
      } else (sl.cabHoles || []).forEach(h => {
        if (slideHoleY(sl, nominal, h) === null) return;
        const op = { type: 'bore', x: boxBot + h.z * MM, y: slideHoleY(sl, nominal, h), dia: h.dia * MM, depth: h.depth * MM, face: 'inside', why: sl.name + ' runner' };
        // Side by side: a runner on a partition goes on that partition's face, the cabinet side only gets the end drawers'.
        // A partition has runners on both faces at the same spots: keep each hole short enough that the two leave 1/8" between them.
        const pDep = Math.min(op.depth, Math.floor((t - 0.13) / 2 * 100) / 100);
        if ((pL || pR) && pDep < op.depth - 1e-6 && !warn.some(w => w.startsWith('Drawer partition'))) warn.push(`Drawer partition: runner holes are ${fmtLen(pDep, 1)} deep from each face so they don't meet. Use runner screws no longer than ${fmtLen(pDep, 1)} there.`);
        if (pL) pL.ops.push({ ...op, depth: pDep, x: r3(op.x - pL.z0), face: 'right' }); else leftOps.push(op);
        if (pR) pR.ops.push({ ...op, depth: pDep, x: r3(op.x - pR.z0), face: 'left' }); else rightOps.push({ ...op });
      });
    }
  });

  // Interior: roll-outs take over their door opening, shelves use the rest.
  const lay = interiorLayout(c, p, fronts);
  lay.rollouts.forEach((ro, i) => {
    if (!sl || ro.designed) return;
    const nominal = nominalFor(sl, inD); if (!nominal) { if (!i) warn.push(`No ${sl.name} length fits behind the doors for roll-outs.`); return; }
    const dm = mat(dmt.sides) || cm, dbm = mat(dmt.bottom) || bm, st = dm.thick, bdT = dbm.thick, bd = p.drawerBottomDado, rec = sl.bottomRecessMM * MM;
    const ow = lay.inW - 2 * lay.spacer - sl.widthDeductMM * MM, bh = ro.h;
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
  lay.trays.forEach(tr => { if (!tr.designed) part('Tray divider', bm, tr.z1 - tr.z0 - 1, inD - 1, { qty: tr.n, kind: 'divider' }); });
  lay.bom.forEach(n => addB(n, 1));
  if (typeof dpBuild === 'function') dpBuild(c, part, addB, warn);

  // Shelf pins over the door openings that have no roll-outs
  let shelves = falseOn(c) ? 0 : lay.perRow ? lay.perRow.reduce((a, r) => a + r.k, 0) : Math.max(0, p.shelfCount | 0);
  const zones = lay.perRow ? lay.perRow.filter(r => r.k).map(r => r.z) : lay.shelfZones;
  if (shelves && !zones.length) { if (!lay.colZones.length && !lay.inner) warn.push(lay.zones.length ? 'Inserts fill the door opening, so adjustable shelves were skipped.' : 'Shelves are set but this cabinet has no door opening. Shelves skipped.'); shelves = 0; }
  if (lay.divX !== null && (lay.rollouts.length || lay.bins.length || lay.lazy.length)) warn.push('The divider runs through the roll-outs or pull-out. Remove one of them, or check the sizes by hand.');
  if (shelves && pin) {
    const pitch = pin.pitchMM * MM, ys = [pin.pinSetbackMM * MM, inD - pin.pinSetbackMM * MM], divOps = [];
    // Line bore drills the whole opening on the pin pitch; a set drills a few holes (5 to start) centered on each shelf.
    // 0.64.19: the holes go where the shelves are drawn (shelfWants / pinHoleZs, the same rule as shelfHeights).
    const wants = shelfWants(lay, shelves);
    zones.forEach(zn => {
      const [a, b] = zn, mine = wants.filter(w => w.zone === zn).map(w => w.z);
      if (!mine.length && p.shelfDrill !== 'line') return;
      for (const z of pinHoleZs(p, pin, a, b, mine)) {
        ys.forEach(y => {
          [leftOps, rightOps].forEach(ops => {
            const clash = ops.some(o => o.why !== 'shelf pin' && o.type === 'bore' && Math.hypot(o.x - z, o.y - y) < 12 * MM)
              || plateZones.some(pz => pz.ops === ops && z > pz.z0 && z < pz.z1 && y > pz.y0 && y < pz.y1);
            if (!clash) ops.push({ type: 'bore', x: z, y, dia: pin.pinDiaMM * MM, depth: pin.pinDepthMM * MM, face: 'inside', why: 'shelf pin' });
          });
          if (lay.divX !== null) ['left', 'right'].forEach(face => divOps.push({ type: 'bore', x: z - lay.zIn0, y, dia: pin.pinDiaMM * MM, depth: Math.min(pin.pinDepthMM * MM, t * 0.4), face, why: 'shelf pin' }));
        });
      }
    });
    if (lay.divX !== null) {
      parts.find(q => q.name === 'Vertical divider' && q.cabId === c.id).ops.push(...divOps);
      const wl = lay.divX - t / 2 - t - 0.0625 - (pk ? pk.wL : 0), wr = W - t - (lay.divX + t / 2) - 0.0625 - (pk ? pk.wR : 0);
      part('Adjustable shelf (left)', sm, wl, inD - p.shelfFrontSetback, { qty: shelves, kind: 'shelf' });
      part('Adjustable shelf (right)', sm, wr, inD - p.shelfFrontSetback, { qty: shelves, kind: 'shelf' });
      addB(pin.name, 8 * shelves);
    } else {
      part('Adjustable shelf', sm, (bpC ? bpC.o1 - bpC.o0 : lay.inW) - 0.0625, inD - p.shelfFrontSetback, { qty: shelves, kind: 'shelf' });
      addB(pin.name, 4 * shelves);
    }
  }

  // 0.63.0: adjustable shelves in side-by-side sections: each its own width, pins in the side or partition on each side.
  if (pin && lay.colZones.length) {
    const pitch = pin.pitchMM * MM, ys = [pin.pinSetbackMM * MM, inD - pin.pinSetbackMM * MM], L = faceLetters(c);
    lay.colZones.filter(zn => zn.k > 0).forEach(zn => {
      const [a, b] = zn, k = zn.k, zs = pinHoleZs(p, pin, a, b, colWants(zn));
      const pl = dParts.find(q => q.cols && q.row === zn.row && q.k === zn.col), pr = dParts.find(q => q.cols && q.row === zn.row && q.k === zn.col + 1);
      const sides = [[pl, leftOps, 'right'], [pr, rightOps, 'left']];
      zs.forEach(z => ys.forEach(y => sides.forEach(([pp, so, face]) => {
        const ops = pp ? pp.ops : so, x = pp ? r3(z - pp.z0) : z;
        const clash = ops.some(o => o.why !== 'shelf pin' && o.type === 'bore' && Math.hypot(o.x - x, o.y - y) < 12 * MM) || plateZones.some(pz => pz.ops === ops && x > pz.z0 && x < pz.z1 && y > pz.y0 && y < pz.y1);
        if (!clash) ops.push({ type: 'bore', x, y, dia: pin.pinDiaMM * MM, depth: pp ? Math.min(pin.pinDepthMM * MM, t * 0.4) : pin.pinDepthMM * MM, face: pp ? face : 'inside', why: 'shelf pin' });
      })));
      part(`Adjustable shelf (${L[zn.cell] || zn.cell})`, sm, r3(zn.x1 - zn.x0 - 0.0625), inD - p.shelfFrontSetback, { qty: k, kind: 'shelf' });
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
    .forEach(z => [0.25, 0.75].forEach(fy => pinSpots.push({ z: r3(z), y: r3(Math.min(D * fy, backY - pinD)) })));
  const pinOps = pinSpots.map(q => ({ type: 'bore', x: q.z, y: q.y, dia: pinD, depth: t, through: true, face: 'inside', why: 'pin hole' }));
  // Blind corner: what the opening's blind-side wall carries (plates of doors hinged there, runners, shelf pins) goes on the
  // inside panel, one piece between each pair of the bottom, drawer stretchers and the top.
  const bpPieces = [];
  if (bpC) {
    blindPieces(c, p, t, rails).forEach(q => bpPieces.push({ ...q, ops: [] }));
    const from = bpC.side === 'L' ? leftOps : rightOps, face = bpC.side === 'L' ? 'right' : 'left';
    from.splice(0).forEach(o => { const z = o.x ?? o.x1, q = bpPieces.find(b => z >= b.z0 - 1e-6 && z <= b.z1 + 1e-6);
      if (q) q.ops.push({ ...o, ...(typeof o.x === 'number' ? { x: r3(o.x - q.z0) } : {}), ...(typeof o.x1 === 'number' ? { x1: r3(o.x1 - q.z0), x2: r3(o.x2 - q.z0) } : {}), face }); });
    // The shelves rest on the inside panel there too.
    pinOps.forEach(o => { const q = bpPieces.find(b => o.x >= b.z0 + 0.5 && o.x <= b.z1 - 0.5); if (q) q.ops.push({ ...o, x: r3(o.x - q.z0), face }); });
  }
  const pinL = bpC && bpC.side === 'L' ? [] : pinOps, pinR = bpC && bpC.side === 'R' ? [] : pinOps;
  part('Left side', cm, H - sh, D, { kind: 'side', ops: [...grooves, ...toe, ...leftOps, ...pinL].map(down) });
  part('Right side', cm, H - sh, D, { kind: 'side', ops: [...grooves, ...toe, ...rightOps, ...pinR.map(o => ({ ...o }))].map(down) });
  const panelGroove = { type: 'groove', x1: 0, y1: backY + bt / 2, x2: inW, y2: backY + bt / 2, width: r3(bt + gc), depth: p.dadoDepth, face: 'inside', why: 'back dado' };
  part('Bottom', cm, inW, D, { kind: 'topbot', ops: p.dadoDepth > 0 ? [panelGroove] : [] });
  if ((c.construction || {}).top === 'stretchers') {
    if (apH) { const q = part('Sink apron', cm, inW, apH, { kind: 'stretcher' }); q.jy = r3(t / 2); }
    else part('Front stretcher', cm, inW, p.stretcherWidth, { kind: 'stretcher' });
    part('Rear stretcher', cm, inW, p.stretcherWidth, { kind: 'rearStretcher', ops: rsAt && p.dadoDepth > 0 ? [{ ...panelGroove, y1: rsAt.groove, y2: rsAt.groove }] : [] });
  } else part('Top', cm, inW, D, { kind: 'topbot', ops: p.dadoDepth > 0 ? [{ ...panelGroove }] : [] });
  // Drawer stretchers (caseRails): flat, the top stretcher's width deep, at the front, joined into the sides like it.
  // Door stretchers (0.63.69) stop the doors at a split between door rows in a base; same part, own name.
  rails.stretchers.forEach(q => { const grp = rails.stretchers.filter(s => !s.door === !q.door), n = grp.indexOf(q);
    q.pt = part((q.door ? 'Door stretcher' : 'Drawer stretcher') + (grp.length > 1 ? ' ' + (n + 1) : ''), cm, inW, p.stretcherWidth, { kind: 'stretcher' }); });
  part('Back', bm, r3((zIn1 - zIn0) + 2 * gReach), r3(inW + 2 * gReach), { kind: 'back' });
  if (tk && p.toeSkin !== 'off') part(feet ? 'Toe skin' : 'Toe kick', tkm, W, tk, { kind: 'toekick' });
  // Ladder base (2026-11-09; its two settings are not in SHOP_PARAMS so older jobs export byte for byte the same): a box built under the cabinet, the toe kick height tall. Front and back rails run the full
  // width, rungs fit between them at each end and at most ladderGap apart. The front sits behind the toe skin (or at the
  // setback when the skin is off), the back is flush with the cabinet back. Cut from the cabinet material unless one is set.
  if (onLadder(c, p) && tk) {
    if (angledCorner(c)) warn.push('The ladder base is not drawn for angled corner cabinets yet. Build it by hand or use legs.');
    else {
      const lm = mat(p.ladderMat) || cm, lt = lm.thick, yf = r3(p.toeKickSetback + (p.toeSkin !== 'off' ? tkm.thick : 0)), dep = r3(D - yf);
      const gap = +p.ladderGap > 0 ? +p.ladderGap : 24, n = Math.max(2, Math.ceil((W - lt) / gap - 1e-6) + 1);
      if (hasCabShape(c)) warn.push('This cabinet has a shape; the ladder base is cut square to its width and depth. Check it.');
      part('Ladder front rail', lm, W, tk, { kind: 'ladder' });
      part('Ladder back rail', lm, W, tk, { kind: 'ladder' });
      part('Ladder rung', lm, r3(dep - 2 * lt), tk, { kind: 'ladder', qty: n });
    }
  }
  // Face frame parts stay off the cut list for now (Ayden, 2026-11-03); ffParts in faceframe.js builds them when wanted.
  // A front, side or top shape cuts the box panels to it.
  if (hasCabShape(c)) applyCabShape(c, parts, { p, t, bt, tk, sh, D, dd: Math.max(0, p.dadoDepth - Math.max(0, +(p.grooveClear ?? 0.03125) || 0)), warn });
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
  const joinSides = (type, pt, fx, zr, a = 0, b = backY, only) => ['L', 'R'].filter(e => !only || e === only).forEach(end => {
    // A blind corner's fixed shelf stops at the inside panel, so its blind end is fastened into that (flush at the front).
    const bq = type === 'shelf' && !zr && bpC && end === bpC.side ? bpPieces.find(q => q.pt && fx > q.z0 && fx < q.z1) : null;
    const J = jFor(end), sp = bq ? bq.pt : sideP[end]; if (!J || !sp || !pt) return;
    // A side that is not the full depth (the open end of a 45° or 90° corner) starts that much further back:
    // its holes are measured from its own front edge, the panel's from the cabinet front.
    const off = bq || sp.outline ? 0 : Math.max(0, r3(D - sp.W));
    const fem = [], label = `${J.name} (${pt.name.toLowerCase()})`;
    let pairs;
    if (zr) pairs = jtSpots(J, type, zr[0], zr[1], spots, t).map(z => ({ x: z, y: r3((pt.jy ?? backY - t / 2) - off), m: r3(zr[1] - z) }));
    // m runs along the panel's own edge, from its front (a rear stretcher starts well back of the cabinet front).
    else pairs = jtSpots(J, type, Math.max(a, off), b, spots, t).map(y => ({ x: fx, y: r3(y - off), m: r3(y - a) }));
    jx.a = zr ? undefined : a; jx.b = zr ? undefined : b; jx.zr = zr || undefined; jx.type = type; jx.side = sp; jx.off = off; jx.zs = bq ? [bq.z0, bq.z1] : [sh, H];
    jtFasten(J, fem, pt, end === 'L' ? 0 : r3(pt.L), end === 'L' ? 'W1' : 'W2', pairs, label, jx);
    sp.ops.push(...fem.map(bq ? o => { const q = { ...o, face: bpC.side === 'L' ? 'right' : 'left' }; ['x', 'x1', 'x2'].forEach(k => { if (typeof q[k] === 'number') q[k] = r3(q[k] - bq.z0); }); return q; } : down));
  });
  [['Bottom', 'bottom', zIn0 - t / 2, 0, backY], ['Top', 'top', zIn1 + t / 2, 0, backY], ['Front stretcher', 'stretcher', apZ !== null ? apZ : zIn1 + t / 2, 0, p.stretcherWidth], ['Rear stretcher', 'stretcher', zIn1 + t / 2, rsA0, backY]]
    .forEach(([name, type, fx, a, b]) => { const pt = parts.find(q => q.cabId === c.id && q.name === name); if (pt) joinSides(type, pt, fx, null, a, b); });
  rails.stretchers.forEach(q => joinSides('stretcher', q.pt, q.z, null, 0, p.stretcherWidth));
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
    const below = rs ? (q.blindUp ? [] : [[rs.pt, 0, 0, p.stretcherWidth]]) : shB ? [[shelfPt(shB), 0, 0, pt.W]] : [[mine('Bottom'), 0, 0, pt.W]];
    const top = mine('Top'), above = rsA ? [[rsA.pt, 1, 0, p.stretcherWidth]] : sh ? [[shelfPt(sh), 1, 0, pt.W]] : top ? [[top, 1, 0, pt.W]] : [[mine('Front stretcher'), 1, 0, p.stretcherWidth], [mine('Rear stretcher'), 1, rsA0, backY]];
    const fasten = ([host, atTop, a, b], shelf) => {
      if (!host) return;
      const fem = []; jx.a = a; jx.b = b; jx.type = 'divider'; jx.side = null; jx.off = 0; jx.zr = undefined;
      jtFasten(J, fem, pt, atTop ? r3(pt.L) : 0, atTop ? 'W2' : 'W1', jtSpots(J, 'divider', a, Math.min(b, pt.W), spots, t).map(y => ({ x: r3(q.x + t / 2 - t), y: r3(y - a), m: y })), `${J.name} (${q.name.replace(/ \d+$| \((upper|lower)\)$/, '').toLowerCase()})`, jx);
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
      if (shB) colJoins.push(() => fasten([shelfPt(shB), 0, 0, pt.W], true));
      if (sh && !rsA) colJoins.push(() => fasten([shelfPt(sh), 1, 0, pt.W], true));
      return;
    }
    [...below, ...above].forEach(h => fasten(h));
  });
  jtNailers(c, p, part, { cm, inW, zIn0, zIn1, t, bt, D, backY }).forEach(q => joinSides('nailer', q, null, q.jz));
  // A shaped cabinet's end panels (the open end of a corner's return) join to the bottom, top and the side they butt against.
  if (hasCabShape(c) && typeof edgeJoin === 'function') edgeJoin(c, parts, { t, sh, zIn0, zIn1, H, W, spots, jx, jFor });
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
  const jtLateCtx = { jt: (type, pt, fx, zr) => joinSides(type, pt, fx, zr, 0, Math.min(backY, pt.W)), jFor, spread: spots, addB };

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
  // Fillers between the cabinet and a wall, in the front material
  fillersOf(c).forEach(fl => {
    const fm = mat(fillerMat(c)) || cm;
    // 0.63.4: against a wall marked Scribe, the filler is cut wider by the wall's scribe extra.
    const sx = typeof wallScribeX === 'function' ? wallScribeX(wall(fl.wallId)) : 0;
    part(sx ? `Filler (${fl.end}, scribe)` : `Filler (${fl.end})`, fm, c.cat === 'Wall' ? H : H - tk, Math.round((fl.gap + sx) * 1000) / 1000, { kind: 'filler' });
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
  if (typeof vBuildExtras === 'function') vBuildExtras(c, parts, warn, p, { t, inD, zIn0, zIn1, addB, pin });
  if (typeof bidBuildExtras === 'function') bidBuildExtras(c, parts, warn, part, { p, cm, addB, legs: onLegs(c, p) });
  if (c.addParts && c.addParts.length && typeof addedParts === 'function') addedParts(c, parts, warn, part, cm);
  const removed = (c.partEdits && typeof applyPartEdits === 'function') ? applyPartEdits(c, parts, warn, ptT) : [];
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
  if (finBack(c)) { const pm = mat(finishRole(c, 'panel'));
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
function runsBy(filter, keyOf, bridges, anyTop, same) {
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
      const top = (typeof apronTop === 'function' && apronTop(c)) || c.elev + c.h, k = keyOf(c), fl = fillersOf(c), s0 = Math.min(c.off, ...fl.map(x => x.a0)), s1 = Math.max(c.off + c.w, ...fl.map(x => x.a1));
      if (cur && s0 <= cur.end + 0.25 && (cur.top === null || ((anyTop || Math.abs(top - cur.top) < 0.01) && (same ? same(cur, c, k) : cur.k === k)))) {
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
function countertopRuns() { return withoutPieces(countertopRunsAll); }
function countertopRunsAll() {
  // Automatic runs on base cabinets (unless the room turned them off), then any tops placed by hand.
  const runs = curRoom().autoTops === false ? [] : runsBy(c => c.cat === 'Base' && !c.noTop && !(c.h > 60), () => 'top', (typeof fixtUnderList === 'function' ? fixtUnderList() : []).concat(cornerBridges()));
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
  runs.forEach(r => {
    const o = S.ctRuns[r.key] || {}; r.o = o;
    r.tpl = countertop(o.top || roomSet('countertop'));
    r.on = o.off === false || (o.off !== true && !o.del && !gone.some(cs => cs.some(id => r.cabs.includes(id))));
    // 0.63.78 (Ayden 2026-11-25, "only one countertop we would do and its butcherblock custom"): a top can be left out of
    // the price (o.price false: still drawn, someone else does it) or given its own $/sq ft (o.rate, blank = the room's).
    r.priced = o.price !== false; r.rate = o.rate;
    r.blockS = endBlocked(r, r.start, -1); r.blockE = endBlocked(r, r.end, 1);
    // 0.63.29 (Ayden 2026-11-24, "doesnt account for panels and true overhang from those panels"): an applied end panel on
    // the run's end cabinet moves that end of the top out to the panel's outside face, so the overhang is past the panel.
    r.panS = ctEndPanel(r, 'S'); r.panE = ctEndPanel(r, 'E'); r.start -= r.panS; r.end += r.panE;
    r.ovS = has(o, 'ovS') ? o.ovS : (r.blockS ? 0 : r.tpl.endOverhang);
    r.ovE = has(o, 'ovE') ? o.ovE : (r.blockE ? 0 : r.tpl.endOverhang);
    r.len = (r.end - r.start) + r.ovS + r.ovE;
    r.thick = r.tpl.thick;
    // 0.63.5: in front of a wall's stone or panels the top starts at their face (r.back off the wall face).
    const wdw = typeof wdDepthAt === 'function' && wall(r.wall);
    r.back = wdw && wdw.detail ? wdDepthAt(wdw, r.side, r.top, r.top + r.thick) : 0;
    // 0.63.93 (Ayden 2026-11-26: tops "dont account for the back panel on the island"): an island top runs back over the
    // island's back panel and past it by the open end overhang (ovB on the top to change it), like an open end.
    const ib = islandTopBack(r); if (ib) { r.back = -r3(ib + (has(o, 'ovB') ? Math.max(0, +o.ovB || 0) : +r.tpl.endOverhang || 0)); r.backPanel = ib; }
    // 0.63.12: a front overhang set on this top by right-clicking its front edge (ovF), else the style's.
    r.ovF = has(o, 'ovF') ? Math.max(-r.d + 1, +o.ovF || 0) : +r.tpl.frontOverhang || 0;
    r.depth = r.d + r.ovF - r.back;
  });
  (S.genTops || []).forEach(g => {
    if (!wall(g.wall)) return;
    const tpl = countertop(g.top || roomSet('countertop')), start = +g.off || 0, len = Math.max(0.25, +g.len || 0), depth = +g.depth || 25.5;
    const r = { generic: g.id, key: 'gen:' + g.id, name: g.name, wall: g.wall, side: +g.side || 1, start, end: start + len, top: +g.z || 0, bottom: +g.z || 0, d: depth - tpl.frontOverhang, cabs: [], o: {}, tpl, on: true, priced: g.price !== false, rate: g.rate, ovS: 0, ovE: 0, len, depth, thick: +g.thick || tpl.thick, back: Math.max(0, +g.out || 0) };
    // 0.63.93: a top placed by hand on an island line runs back over the back panel too, unless it was set off the wall.
    if (!(+g.out > 0)) { const ib = islandTopBack(r); if (ib) { const x = r3(ib + (has(g, 'ovB') ? Math.max(0, +g.ovB || 0) : +tpl.endOverhang || 0)); r.back = -x; r.depth = r3(depth + x); r.backPanel = ib; } }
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
  // 0.64.32 (Ayden 2026-11-27, Argil island: "these weird top issue again"): the two tops of an island (one on each side
  // of the island line, like the sink side's and a top placed by hand over the seating side) end together. The shorter
  // one's end runs out to the longer one's (up to 6"), so the island's end is one straight edge, not a 3/4" step.
  runs.forEach(a => {
    const w = wall(a.wall); if (!w || !(w.island || w.hidden)) return;
    runs.forEach(b => {
      if (b === a || b.wall !== a.wall || b.side === a.side || Math.abs(b.top - a.top) > 1) return;
      const a0 = a.start - a.ovS, a1 = a.end + a.ovE, b0 = b.start - b.ovS, b1 = b.end + b.ovE;
      if (Math.min(a1, b1) - Math.max(a0, b0) < 1) return;
      if (b0 < a0 - 0.01 && a0 - b0 <= 6) a.ovS = r3(a.ovS + a0 - b0);
      if (b1 > a1 + 0.01 && b1 - a1 <= 6) a.ovE = r3(a.ovE + b1 - a1);
      a.len = r3(a.end - a.start + a.ovS + a.ovE);
    });
  });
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
    // 0.60.8 (Ayden 2026-11-20: "if a countertop is against a wall give it backsplash on the left or right or whatever side
    // touches"): an end that butts a wall (no corner joint, no waterfall) gets a side splash as tall as the backsplash.
    // Right-click the end on the Tops tab to take it off (ssS / ssE false) or put one on.
    // 0.63.12 (Ayden 2026-11-24, right-click any side of a top): a side splash put on by hand stays even with no backsplash;
    // ssH is its height, the backsplash's, else the style's, else 4".
    ['S', 'E'].forEach(e => { r['ss' + e] = !j[e] && !r['wf' + e] && (has(st, 'ss' + e) ? !!st['ss' + e] : r.bs > 0 && ctWallEnd(r, e)); });
    r.ssH = r.bs > 0 ? r.bs : Math.max(0, +r.tpl.backsplash || 0) || 4;
    r.area = r.len * r.depth + ((r.wfS ? 1 : 0) + (r.wfE ? 1 : 0)) * wfH * r.depth;
    // 0.62.6 (Ayden 2026-11-24, Argil butler's pantry: "backsplash into cabinet"): the backsplash stops at a cabinet standing
    // on the countertop against the wall (an open tall on the counter); bsSegs are the stretches along the wall it runs.
    r.bsSegs = r.bs > 0 ? bsSegsOf(r, wfH) : [];
  });
  return runs;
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
function ctEndPanel(r, e) {
  const at = e === 'S' ? r.start : r.end, c = r.cabs.map(id => S.cabinets.find(x => x.id === id)).find(k => k && Math.abs((e === 'S' ? k.off : k.off + k.w) - at) < 0.3);
  if (!c || typeof panelPieces !== 'function') return 0;
  const end = (e === 'S') === (c.side === 1) ? 'L' : 'R', pp = panelPieces(c, end);
  return pp && pp.length && Math.max(...pp.map(p => p.z1)) >= c.h - 0.5 ? +panelThick(c) || 0 : 0;
}
// Stretches [a0, a1] along the wall where a top's backsplash runs: its length less the cabinets sitting on the top.
// 0.63.64 (Ayden 2026-11-25, Argil: "backsplash doesnt end at the cabinet"): any cabinet standing where the backsplash
// goes cuts it, on this wall or the wall around the corner (an open tall in the corner over the end of the top), sitting
// on the top or standing on the floor: its plan outline over the backsplash strip and its height past the top.
function bsSegsOf(r, onTop) {
  const w = wall(r.wall), g = wg(w), b0 = w.thick / 2 + (r.back || 0), b1 = b0 + 1.01, hi = onTop + Math.max(r.bs, 0.5);
  const cut = S.cabinets.filter(k => !k.autoOf && !r.cabs.includes(k.id) && (k.elev || 0) < hi - 0.01 && (k.elev || 0) + k.h > onTop + 0.01).map(k => {
    const poly = cabPoly(k); if (!poly) return null;
    const a = poly.map(q => (q.x - w.x1) * g.u.x + (q.y - w.y1) * g.u.y), b = poly.map(q => ((q.x - w.x1) * g.n.x + (q.y - w.y1) * g.n.y) * r.side);
    if (Math.min(...b) > b1 - 0.01 || Math.max(...b) < b0 + 0.01) return null;
    return [Math.max(r.start, Math.min(...a)), Math.min(r.end, Math.max(...a))];
  }).filter(s => s && s[1] - s[0] > 0.01).sort((x, y) => x[0] - y[0]);
  const out = []; let at = r.start;
  cut.forEach(([a, b]) => { if (a - at > 0.25) out.push([r3(at), r3(a)]); at = Math.max(at, b); });
  if (r.end - at > 0.25) out.push([r3(at), r3(r.end)]);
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
const moldNoFront = c => !!c.autoOf || (noAutoEnds(c) && !(c.rows || []).length);
const moldFace = (c, base) => moldCabD(c) + (base || moldNoFront(c) ? 0 : 0.75 + jobFrontOff());
const MOLD_FACE_TOL = 0.25;
// Automatic end panel pieces carry their cabinet's molding, so the crown runs over them instead of stopping at a 3/4" gap.
const moldOf = (c, key) => c[key] || (c.autoOf && (k => k && k[key])(S.cabinets.find(x => x.id === c.autoOf))) || null;
function moldingRuns() { return moldingRunsAll(); }
// 0.63.46 (Ayden 2026-11-25: "from the molding tab auto add bases as well"): base molding is its own pick on a cabinet
// (c.baseMold), so a cabinet can have crown on top and base at the floor. A base run sits on the floor (the cabinet's
// bottom), its back against the cabinet face (flush with the box front, over the toe space), and ends the same way crown
// does: returns at open ends, short returns to a shallower neighbor, butts at inside corners, stops at appliances.
function moldingRunsAll() {
  const sameFace = base => (cur, c, k) => cur.k === k && Math.abs(Math.max(...cur.cabs.map(id => moldFace(S.cabinets.find(x => x.id === id), base))) - moldFace(c, base)) <= MOLD_FACE_TOL;
  const top = runsBy(c => !!molding(moldOf(c, 'molding')), c => moldOf(c, 'molding'), null, false, sameFace(false));
  const base = runsBy(c => !!molding(moldOf(c, 'baseMold')), c => moldOf(c, 'baseMold'), null, true, sameFace(true));
  base.forEach(r => { r.base = true; });
  const runs = top.concat(base);
  runs.forEach(r => { r.face = Math.max(...r.cabs.map(id => moldFace(S.cabinets.find(x => x.id === id), r.base))); });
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
    r.z = m.bottom ? r.bottom - r.h : r.top;
    r.fz = r.face; // 0.63.91: on the door faces, which stand 1/8 off the cabinet (0.63.97: a panel's own front)
    // The heights a neighbor has to fill to stop this run: the molding itself plus the edge it sits on.
    r.lo = m.bottom ? r.z : r.top - 0.01; r.hi = m.bottom ? r.bottom + 0.01 : r.z + r.h;
  });
  runs.forEach(r => {
    ['S', 'E'].forEach(e => {
      const at = e === 'S' ? r.start : r.end, n = moldEnd(r, at, e === 'S' ? -1 : 1, runs);
      r['ret' + e] = n.ret; r['back' + e] = n.back || 0; r['ext' + e] = n.ret ? r.m.d : 0;
    });
  });
  moldCorners(runs);
  runs.forEach(moldLens);
  (S.genMolds || []).forEach(g => {
    const m = molding(g.mold || roomSet('molding')); if (!m || !wall(g.wall)) return;
    const start = +g.off || 0, run = Math.max(0.25, +g.len || 0), d = +g.d || 0, retS = !!g.retS, retE = !!g.retE;
    const r = { generic: g.id, wall: g.wall, side: +g.side || 1, start, end: start + run, top: +g.z || 0, bottom: +g.z || 0, d, cabs: [], k: m.id, m, retS, retE, h: m.h, z: +g.z || 0,
      fz: d + 0.75, backS: 0, backE: 0, extS: retS ? m.d : 0, extE: retE ? m.d : 0 };
    moldLens(r); runs.push(r);
  });
  return runs;
}
function moldLens(r) {
  const md = r.m.d;
  r.front = (r.end - r.start) + r.extS + r.extE;
  r.returns = (r.retS ? Math.max(0, r.fz - r.backS) + md : 0) + (r.retE ? Math.max(0, r.fz - r.backE) + md : 0);
  r.len = r.front + r.returns;
}
// A run's outline in the plan: the front piece and its returns.
function moldPlanPts(r) {
  const w = wall(r.wall); if (!w) return null;
  const g = wg(w), f = w.thick / 2, md = r.m.d, P = (a, b) => wallPt(w, g, r.side, a, f + b);
  const a0 = r.start - r.extS, a1 = r.end + r.extE, fz = r.fz, fo = fz + md;
  return [...(r.retS ? [P(a0, r.backS)] : [P(a0, fz)]), P(a0, fo), P(a1, fo), ...(r.retE ? [P(a1, r.backE), P(a1 - md, r.backE), P(a1 - md, fz)] : [P(a1, fz)]), ...(r.retS ? [P(a0 + md, fz), P(a0 + md, r.backS)] : [])];
}
// One end of an auto run. dir -1 is the start, 1 the end.
function moldEnd(r, at, dir, runs) {
  const w = wall(r.wall), L = wg(w).L, f = w.thick / 2, band = { wall: r.wall, side: r.side, top: r.hi, bottom: r.lo };
  // A wall end stops it only where another wall joins (a wall that just ends leaves the cabinet side open).
  if (at <= f + 0.5 && wallEndJoined(w, 'S')) return { ret: false };
  if (at >= L - f - 0.5 && wallEndJoined(w, 'E')) return { ret: false };
  if (capsOf(w).some(cp => cp.side === r.side && (Math.abs(cp.a0 - at) < 0.5 || Math.abs(cp.a1 - at) < 0.5) && cp.height > r.lo)) return { ret: false };
  if (typeof fixtBlocksEnd === 'function' && fixtBlocksEnd(band, at, dir)) return { ret: false };
  // Base molding also stops at a dishwasher or other appliance that slides in under the counter.
  if (r.base && typeof fixtList === 'function' && fixtList().some(f => fixtFloor(f) && !fixtLoose(f) && f.wall === r.wall && f.side === r.side && (+f.elev || 0) < r.hi && Math.abs((dir < 0 ? f.off + f.w : f.off) - at) < 0.5)) return { ret: false };
  // The deepest cabinet right beside this end that reaches the molding's height.
  let nd = -1;
  S.cabinets.forEach(k => {
    if (k.wall !== r.wall || k.side !== r.side || r.cabs.includes(k.id) || !(k.elev < r.hi && k.elev + k.h > r.lo)) return;
    const fl = fillersOf(k), e = dir < 0 ? Math.max(k.off + k.w, ...fl.map(x => x.a1)) : Math.min(k.off, ...fl.map(x => x.a0));
    if (Math.abs(e - at) < 0.5) nd = Math.max(nd, moldFace(k, r.base));
  });
  if (nd < 0) return { ret: true, back: 0 };
  if (nd >= r.fz - MOLD_FACE_TOL) return { ret: false };
  // A shallower neighbor: the return comes back to its doors, or to the face of its own molding.
  const o = runs.find(q => q !== r && q.wall === r.wall && q.side === r.side && Math.abs((dir < 0 ? q.end : q.start) - at) < 0.5 && q.lo < r.hi && q.hi > r.lo);
  return { ret: true, back: o ? o.fz + o.m.d : nd };
}
// Inside corners: where runs on two walls that meet come together, the longer one runs through to the other's back
// face and the other stops against its front, so they never overlap or run over the other wall's cabinets.
function moldCorners(runs) {
  const X = (a, b) => a.x * b.y - a.y * b.x;
  const meet = (p1, u1, p2, u2) => { const k = X(u1, u2); if (Math.abs(k) < 1e-9) return null; const t = X({ x: p2.x - p1.x, y: p2.y - p1.y }, u2) / k; return { x: p1.x + u1.x * t, y: p1.y + u1.y * t }; };
  const F = r => { const w = wall(r.wall), g = wg(w), f = w.thick / 2; return { r, w, g, f, at: (a, b) => wallPt(w, g, r.side, a, f + b), along: q => (q.x - w.x1) * g.u.x + (q.y - w.y1) * g.u.y, out: q => ((q.x - w.x1) * g.n.x + (q.y - w.y1) * g.n.y) * r.side - f }; };
  const fr = runs.filter(r => wall(r.wall)).map(F), used = new Set();
  for (let i = 0; i < fr.length; i++) for (let j = i + 1; j < fr.length; j++) {
    const A = fr[i], B = fr[j];
    if (A.w.id === B.w.id || Math.abs(X(A.g.u, B.g.u)) < 0.25 || Math.abs(A.r.z - B.r.z) > 0.5 || !A.r.base !== !B.r.base) continue;
    // Along each run: where the other run's back face and front face cross its molding.
    const cross = (P, Q, dq) => { const p = meet(P.at(0, P.r.fz + P.r.m.d / 2), P.g.u, Q.at(0, dq), Q.g.u); return p && P.along(p); };
    const aIn = cross(A, B, B.r.fz), aOut = cross(A, B, B.r.fz + B.r.m.d), bIn = cross(B, A, A.r.fz), bOut = cross(B, A, A.r.fz + A.r.m.d);
    if ([aIn, aOut, bIn, bOut].some(v => v == null)) continue;
    // Which end of each run is at the corner: it has to reach from about the other's front face back to its wall.
    const endOf = (P, tIn, tOut, reach) => {
      const lo = Math.min(tIn, tOut), hi = Math.max(tIn, tOut), dirOut = tOut > tIn ? 1 : -1;
      const near = x => dirOut > 0 ? x >= lo - reach - 0.5 && x <= hi + 0.5 : x <= hi + reach + 0.5 && x >= lo - 0.5;
      if (near(P.r.end) && P.r.start < lo - 0.5 && dirOut < 0) return 'E';
      if (near(P.r.start) && P.r.end > hi + 0.5 && dirOut > 0) return 'S';
      return null;
    };
    const eA = endOf(A, aIn, aOut, B.r.fz), eB = endOf(B, bIn, bOut, A.r.fz); if (!eA || !eB) continue;
    const uk = (P, e) => (P.r.base ? 'b' : '') + P.r.cabs[0] + e;
    if (used.has(uk(A, eA)) || used.has(uk(B, eB))) continue;
    // Both runs have to be in front of the other's wall.
    const far = (P, e) => P.at(e === 'E' ? P.r.start : P.r.end, P.r.fz / 2);
    if (A.out(far(B, eB)) < -0.5 || B.out(far(A, eA)) < -0.5) continue;
    used.add(uk(A, eA)); used.add(uk(B, eB));
    // The run that goes further into the corner runs through; ties go to the longer run.
    const into = (P, e, tIn) => e === 'E' ? P.r.end - tIn : tIn - P.r.start;
    const dA = into(A, eA, aIn), dB = into(B, eB, bIn);
    const aT = Math.abs(dA - dB) > 0.25 ? dA > dB : (A.r.end - A.r.start) >= (B.r.end - B.r.start);
    const set = (P, e, t) => { P.r['ret' + e] = false; P.r['back' + e] = 0; P.r['ext' + e] = e === 'E' ? t - P.r.end : P.r.start - t; };
    if (aT) { set(A, eA, aIn); set(B, eB, bOut); } else { set(B, eB, bIn); set(A, eA, aOut); }
  }
}

// Microwave cabinets (Microwave Shelf, Microwave Upper Open, Microwave Drawer, or one holding a microwave): the microwave
// covers the back, so a finished interior never finishes the back (Ayden 2026-11-30). Every other finished-inside cabinet does.
function mwCab(c) {
  return !!c && (/^(mw|w-mw|b-mw)/.test(c.libId || '') || /^mw/.test(c.appl || '') || (c.rows || []).some(r => r && r.mw) || /microwave/i.test(c.name || ''));
}
function finBack(c) { return !!(c && c.finInt) && !mwCab(c); }
