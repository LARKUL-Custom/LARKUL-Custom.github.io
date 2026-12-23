/* ---------- Room doors: what goes in a doorway ---------- */
// 0.63.30 (Ayden 2026-11-24: "add doors to doorways, and give me a way to adjust what type of door goes in the opening,
// whether its open or arched or double door, sliding door stuff like that"). Doors and doorways (fixtures of kind
// 'door' and 'opening') take a Door type (f.dtype): an open or cased doorway, an arched opening, a single swing door,
// double or French doors, a pocket door, a barn door, bypass sliding doors or bifolds. f.swing ('L' / 'R', seen from
// the side it opens to, the side Swing flips) says which jamb it hinges on, slides to or folds to; 'both' on bifolds
// folds to both jambs. They draw in the plan, elevation, 3D and Realistic, and Walk opens and closes them (walk3d.js:
// doorLeafPose). Room doors are not cabinet parts: nothing goes on the cut list, CNC or price.
'use strict';

const ROOM_DOOR_TYPES = [
  { v: 'none', l: 'Open doorway (no casing)', n: 'Opening' },
  { v: 'cased', l: 'Cased opening', n: 'Cased Opening' },
  { v: 'arch', l: 'Arched opening', n: 'Arched Opening' },
  { v: 'single', l: 'Single door', n: 'Door' },
  { v: 'double', l: 'Double doors', n: 'Double Doors' },
  { v: 'french', l: 'French doors (glass)', n: 'French Doors' },
  { v: 'pocket', l: 'Pocket door', n: 'Pocket Door' },
  { v: 'barn', l: 'Barn door', n: 'Barn Door' },
  { v: 'bypass', l: 'Sliding doors (bypass)', n: 'Sliding Doors' },
  { v: 'bifold', l: 'Bifold doors', n: 'Bifold Doors' },
];
// The door type, also for jobs saved before there was one (a door's swing, an opening's casing). Kept free of other
// functions: the walk file carries it as text.
function doorType(f) {
  if (!f || (f.kind !== 'door' && f.kind !== 'opening')) return '';
  if (f.dtype) return f.dtype;
  if (f.kind === 'opening') return f.bare ? 'none' : 'cased';
  return f.swing === 'both' ? 'double' : f.swing === 'none' ? 'cased' : 'single';
}
// A doorway with a door in it, which Walk can open.
function doorHasLeaf(f) { const t = doorType(f); return !!t && t !== 'none' && t !== 'cased' && t !== 'arch'; }
const doorIsArch = f => doorType(f) === 'arch';
// The hinge / slide / fold jamb is the one at the wall's start (a0) — seen from the side it opens to, L is the left.
const doorAtStart = f => (f.swing !== 'R') === (f.side === 1);
// What the second pick means for each type, and its choices.
function doorSideOpts(f) {
  const t = doorType(f), lr = (a, b) => [{ v: 'L', l: a }, { v: 'R', l: b }];
  if (t === 'single') return { label: 'Hinge', options: lr('Left', 'Right') };
  if (t === 'pocket' || t === 'barn' || t === 'bypass') return { label: 'Slides to', options: lr('Left', 'Right') };
  if (t === 'bifold') return { label: 'Folds to', options: [...lr('Left', 'Right'), { v: 'both', l: 'Both (pair)' }] };
  return null;
}
const doorSideVal = f => doorType(f) === 'bifold' ? (f.swing === 'R' || f.swing === 'both' ? f.swing : 'L') : f.swing === 'R' ? 'R' : 'L';
// Picking a type: an open doorway has no casing, everything else does; the name follows unless it was typed.
function doorSetType(f, v) {
  if (!ROOM_DOOR_TYPES.some(x => x.v === v)) return;
  const was = doorType(f), autoName = !f.name || f.name === (fixtPreset(f.lib) || {}).name || ROOM_DOOR_TYPES.some(x => x.n === f.name);
  f.dtype = v;
  if (v === 'none') f.bare = true; else delete f.bare;
  if (v === 'double' || v === 'french') f.swing = 'both';
  else if (f.swing !== 'R' && !(v === 'bifold' && f.swing === 'both')) f.swing = 'L';
  if (v === 'arch' && was !== 'arch') delete f.rise;
  if (autoName) f.name = ROOM_DOOR_TYPES.find(x => x.v === v).n;
}
// 0.64.202 (Ayden 2026-12-03: "after i swapped it to an open doorway the door inside didnt change"): the two halves of a
// joined doorway are one hole with one door. A door may hang in only one half (the other an open doorway: Walk draws
// the half with the door, house.js), but when both halves have a door it is the same door, so its type and style
// follow to the other half, and taking the door out of one half (open, cased or arched) takes it out of both. The hinge
// side of a single door is left to each half (which way it swings depends on the room it is seen from).
function doorMirror(f) {
  const r = roomById(f.leadsTo), g = r && (r.fixtures || []).find(x => x.id === f.leadsDoor);
  if (!g || g.leadsDoor !== f.id || g === f || !doorType(g) || !doorHasLeaf(g)) return;
  g.dtype = doorType(f); g.kind = f.kind;
  if (f.bare) g.bare = true; else delete g.bare;
  if (f.dstyle) g.dstyle = f.dstyle; else delete g.dstyle;
  if (f.pnl) g.pnl = f.pnl; else delete g.pnl;
  if (f.leafOwn) g.leafOwn = JSON.parse(JSON.stringify(f.leafOwn)); else delete g.leafOwn;
  if (f.swing === 'both' || f.swing === 'none') g.swing = f.swing;
  else if (g.swing === 'both' || g.swing === 'none' || !g.swing) g.swing = 'L';
  if (f.rise) g.rise = f.rise; else delete g.rise;
  const autoName = !g.name || g.name === (fixtPreset(g.lib) || {}).name || ROOM_DOOR_TYPES.some(x => x.n === g.name);
  if (autoName) g.name = (ROOM_DOOR_TYPES.find(x => x.v === g.dtype) || {}).n || g.name;
}
// An arched opening: how high the arch rises above where it springs from the jambs (default a quarter of the width,
// 4" to half the width, so 36" gets 9" and a 60" opening 15"), and the circle it is part of.
function archRise(f) {
  const [a0, a1, z0, z1] = fixtInner(f), iw = a1 - a0, ih = z1 - z0, def = Math.max(4, iw / 4);
  return Math.max(0.5, Math.min(+f.rise > 0 ? +f.rise : def, iw / 2, ih - 1));
}
function archOf(f) {
  const [a0, a1, , z1] = fixtInner(f), c = a1 - a0, r = archRise(f), R = (c * c / 4 + r * r) / (2 * r), zs = z1 - r;
  return { a0, a1, zs, z1, r, R, cx: (a0 + a1) / 2, cz: zs + r - R, at: a => zs + r - R + Math.sqrt(Math.max(0, R * R - Math.pow(a - (a0 + a1) / 2, 2))) };
}

// 0.64.207 (Ayden 2026-12-04, Covered Bridge walk-through cabinet: "the doors for the walkthrough cab need to be cabinet
// door on the front, not on the inner wall ... it will be like a fake cabinet that when you open the doors of you can
// enter into the pantry"): a hinged door's leaves can hang out in front of the wall face (Leaves out from the wall),
// flush with the cabinet fronts either side, so the doorway behind them is just the opening through the wall.
const doorLeafOut = f => { const t = doorType(f); return t === 'single' || t === 'double' || t === 'french' ? Math.max(0, +f.leafOut || 0) : 0; };

// 0.64.325 (Ayden 2026-12-10, Covered Bridge: "the doors for the walkthrough match almost the doors for the pantry next to
// it, he made the face glass and cant seem to match it"): a Cabinet doors leaf is built like the fronts of a real cabinet:
// the cabinet it is set to look like (f.likeCab), else the nearest cabinet with a door on its wall. Each row of that
// cabinet's face (a short top panel, a door with its mid rails...) becomes a piece of the leaf, in that cabinet's own door
// style, finish, panels and pull; the row that grows ('*') takes up the leaf's extra height. Panels (f.pnl) can still
// swap the door pieces' panels (glass...); left blank they are the cabinet's own.
function doorMatchCab(f) {
  const all = (S.cabinets || []).filter(c => !c.autoOf && !c.made && !(c.moz && typeof isMoz === 'function' && isMoz(c)));
  const hasDoor = c => { try { return (computeFronts(c) || []).some(x => x.type === 'door' && !x.face); } catch (e) { return false; } };
  if (f.likeCab) { const c = all.find(x => x.id === f.likeCab); if (c && hasDoor(c)) return c; }
  const mid = (+f.off || 0) + (+f.w || 0) / 2, near = all.filter(c => c.wall === f.wall && (c.side || 1) === (f.side || 1)).sort((a, b) => Math.abs(a.off + a.w / 2 - mid) - Math.abs(b.off + b.w / 2 - mid));
  return [...near, ...all].find(hasDoor) || null;
}
// 0.64.577 (Ayden 2026-12-18: "i cant edit this door and this didnt build as a cabinet walkthrough, i get that its so different
// but i cant edit the doors is bad"): a Cabinet doors leaf always builds as cabinet fronts, and each of its pieces can be
// edited like a cabinet's face section. With no cabinet with doors to face it like (a room with none, or only Mozaik ones),
// it stands in a tall cabinet from the product library (the job's door template, finish and pull, as a new cabinet would
// get), so it still builds as a walk-through instead of the drawn frame. Each piece (top first) keeps its own picks in
// f.leafOwn[i]: style, panels (pnl), pull or knob (hwPull), mid rails (midR) and mid stiles (midS); blank = as the cabinet.
// They ride on the piece's front the way a face section's do (f.style, f.pnl, f.hwPull, f.mids), so frontStyle,
// pullPlacement and the split rules treat them as on any cabinet.
const WT_STAND = new Map();
function doorStandInCab(f) {
  const lib = S.library || [], k = WT_STAND.get(f.id);
  if (k && k.lib === lib && k.n === lib.length) return k.c;
  const hasDoor = c => { try { return (computeFronts(c) || []).some(x => x.type === 'door' && !x.face); } catch (e) { return false; } };
  const tall = lib.filter(l => l && l.cat === 'Tall' && !l.moz && !l.corner && (l.rows || []).length);
  let c = null;
  for (const l of [...tall.filter(l => /pantry/i.test(l.name || '')), ...tall]) {
    try { const x = newCab(S, l, null, f.side || 1, 0); x.id = '_wt-' + f.id; x.standIn = true; if (hasDoor(x)) { c = x; break; } } catch (e) {}
  }
  WT_STAND.set(f.id, { lib, n: lib.length, c });
  return c;
}
const doorLeafCab = f => doorMatchCab(f) || doorStandInCab(f);
// The pieces' own picks (f.leafOwn, top first), on the piece's front pf.
function leafOwnOn(f, i, pf) {
  const o = (f.leafOwn || [])[i]; if (!o) return pf;
  if (o.style && S.doorStyles.some(d => d.id === o.style)) pf.style = o.style;
  if (o.pnl) pf.pnl = o.pnl;
  if (o.hwPull) pf.hwPull = o.hwPull;
  const n = v => v === '' || v === undefined || v === null || !isFinite(+v) ? null : Math.max(0, +v | 0);
  if (n(o.midR) !== null || n(o.midS) !== null) pf.mids = { ...(n(o.midR) !== null ? { R: n(o.midR) } : {}), ...(n(o.midS) !== null ? { S: n(o.midS) } : {}) };
  return pf;
}
// The leaf's pieces for the doorway's panel: [{ i, type, label }] top first.
function wtLeafList(f) {
  const c = doorLeafCab(f); if (!c) return [];
  const rows = cabLeafRows(c), nd = rows.filter(x => x.type === 'door').length;
  let d = 0;
  return rows.map((x, i) => ({ i, type: x.type, label: x.type === 'door' ? (nd > 1 ? `Door ${++d} (from the top)` : 'Door') : x.type === 'drawer' ? 'Drawer front' : i === 0 ? 'Top panel' : 'Panel' }));
}
// Sets one pick on piece i of doorway f (forms.js, ref wtl:<fixture id>:<i>); a joined doorway's other side follows.
function wtLeafSet(f, i, k, v) {
  if (!['style', 'pnl', 'hwPull', 'midR', 'midS'].includes(k) || !(i >= 0)) return;
  const L = (f.leafOwn = Array.isArray(f.leafOwn) ? f.leafOwn : []);
  while (L.length <= i) L.push({});
  if (v === '' || v === undefined || v === null) delete L[i][k]; else L[i][k] = String(v);
  while (L.length && !Object.keys(L[L.length - 1] || {}).length) L.pop();
  if (!L.length) delete f.leafOwn;
  if (typeof doorMirror === 'function') doorMirror(f);
}
// The doorway panel's boxes for each piece of a Cabinet doors leaf.
function wtLeafProps(f) {
  const list = wtLeafList(f); if (!list.length) return '';
  const c = doorLeafCab(f), hwOpts = typeof hwOf === 'function' ? hwOf('pull').map(h => ({ v: h.id, l: h.name })) : [];
  const nOpts = (max, l) => [{ v: '', l }, ...Array.from({ length: max + 1 }, (_, n) => ({ v: String(n), l: String(n) }))];
  const styles = (typeof doorPickList === 'function' ? doorPickList(S.doorStyles, '') : S.doorStyles).map(d => ({ v: d.id, l: d.name }));
  const box = ({ i, type, label }) => {
    const o = (f.leafOwn || [])[i] || {}, R = `wtl:${f.id}:${i}`;
    return `<div class="psec box"><div class="pshead"><b>${esc(label)}</b>${Object.keys(o).length ? '<span class="chip">own</span>' : ''}</div><div class="grid2">`
      + fld('Style', R, 'style', o.style || '', 'select', { options: [{ v: '', l: 'As cabinet' }, ...styles] })
      + fld('Panels', R, 'pnl', o.pnl || '', 'select', { options: [{ v: '', l: f.pnl ? 'As doorway' : 'As cabinet' }, ...PANEL_SWAPS.filter(p => p.v).map(p => ({ v: p.v, l: p.l }))] })
      + (type === 'door' || type === 'drawer' ? fld('Pull or knob', R, 'hwPull', o.hwPull || '', 'select', { options: [{ v: '', l: 'As cabinet' }, ...hwOpts] }) : '')
      + fld('Mid rails', R, 'midR', o.midR ?? '', 'select', { options: nOpts(4, 'As cabinet') })
      + fld('Mid stiles', R, 'midS', o.midS ?? '', 'select', { options: nOpts(3, 'Style rules') })
      + `</div></div>`;
  };
  const from = c && c.standIn ? `No cabinet with doors to match here, so the doors are built like the library's ${esc(c.name)}.` : c ? `Built like ${esc((typeof LBL !== 'undefined' && LBL[c.id]) || '')} ${esc(c.name)}; each piece can be changed below.` : '';
  return `<div id="wt-doors"><div class="note show">${from}</div>` + list.map(box).join('') + '</div>';
}
// The item bar's Edit doors button on a Cabinet doors walk-through: opens the side panel at the doors' boxes.
const wtEditable = f => !!f && roomDoorStyle(f) === 'cabinet' && (doorType(f) === 'single' || doorType(f) === 'double');
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-act="wt-doors"]'); if (!b) return;
  e.stopPropagation(); ui.propsShut = false; renderProps();
  requestAnimationFrame(() => { const el = document.getElementById('wt-doors'); if (el) { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); el.classList.add('flashin'); setTimeout(() => el.classList.remove('flashin'), 1200); } });
});
// The pieces of one leaf w wide and h tall, from the bottom (z 0) up, x 0 at the hinge: [{ f, ds, framed, pull }].
// 0.64.434 (Ayden 2026-12-15, Covered Bridge: "the walkthrough and the pantry almost synced up but didnt, the heights of the
// middle rail are different"): when the cabinet stands beside the opening about as tall as it (each end within LEAF_LINE_UP),
// the leaf lines up with it: every line between pieces and every mid rail at the same height off the floor as on the
// cabinet; only the bottom piece runs down to the opening's bottom (no toe kick on a door) and the top piece to its top.
// Otherwise (a base cabinet beside a tall door) the growing row takes up the extra height as before.
const LEAF_LINE_UP = 12;
// The cabinet's face rows, top first (one front per row).
function cabLeafRows(c) {
  const fr = computeFronts(c).filter(x => !x.face && x.type !== 'open'), byRow = new Map();
  fr.forEach(x => { const k = x.row ?? x.z0; if (!byRow.has(k)) byRow.set(k, x); });
  return [...byRow.values()].sort((a, b) => b.z1 - a.z1);
}
// 0.64.555 (Ayden 2026-12-18, Covered Bridge walk-through: "gap at the top of the walkthrough, and the doors need to be
// slightly off the floor to not scratch or drag probably 1""): where a Cabinet doors leaf stands, bottom and top, in the
// heights of the opening z0..z1. Its bottom is the walk-through floor gap (Settings › Product rules › Walk-through doors,
// 1") up off the floor, so the doors clear it. Its top: the leaf used to stop at the opening's head, so on a pair hung out
// in front of the wall (Leaves out from the wall, the fake cabinet face) between talls a bit taller than the opening (CB:
// opening 91 1/4, broom tall 92) it stood short of the talls' doors with a strip of wall and no crown above it. Hung out
// in front of the wall, the leaf now tops out with the fronts of the cabinet it is faced like when that cabinet stands
// about as tall (LEAF_LINE_UP), and top is that cabinet's top, which the crown runs across (build.js moldDoorBridges).
// Inside the wall it still stops under the head.
function wtFloorGap() {
  const j = ((S.job || {}).rules || {}).wtFloor;
  if (j !== undefined && j !== '' && j !== null && isFinite(+j) && +j >= 0) return +j;
  const v = typeof shopVal === 'function' ? +shopVal('wtFloor') : NaN;
  return isFinite(v) && v >= 0 ? v : 1;
}
function cabLeafSpan(f, z0, z1) {
  const sp = { lo: z0, hi: z1 - 0.15, top: null }, t = doorType(f);
  if (roomDoorStyle(f) !== 'cabinet' || !(t === 'single' || t === 'double')) return sp;
  sp.lo = z0 + Math.min(wtFloorGap(), Math.max(0, (z1 - z0) / 4));
  if (doorLeafOut(f) > 0) {
    const c = doorMatchCab(f), rows = c ? cabLeafRows(c) : [], cz = c ? +c.elev || 0 : 0;
    if (rows.length && Math.abs(cz + c.h - z1) <= LEAF_LINE_UP && Math.abs(cz + rows[rows.length - 1].z0 - z0) <= LEAF_LINE_UP) { sp.hi = cz + rows[0].z1; sp.top = cz + c.h; }
  }
  return sp;
}
function cabLeafPieces(f, w, h, lb) {
  const c = doorLeafCab(f); if (!c || !(w > 2) || !(h > 2)) return null;
  const rows = cabLeafRows(c); if (!rows.some(x => x.type === 'door')) return null;
  const n = rows.length, cz = +c.elev || 0;
  if (lb === undefined) lb = typeof fixtInner === 'function' ? fixtInner(f)[2] : +f.elev || 0;
  // Lined up: each piece where it is on the cabinet, measured from the leaf's bottom; the two ends stretched to the leaf.
  let box = rows.map((x, i) => [i === n - 1 ? 0 : cz + x.z0 - lb, i ? cz + x.z1 - lb : h]);
  const ends = [cz + rows[n - 1].z0 - lb, h - (cz + rows[0].z1 - lb)];
  if (c.standIn || !(ends.every(d => Math.abs(d) <= LEAF_LINE_UP) && box.every(([a, b]) => b - a > 1))) {
    const starOf = x => { const r = (c.rows || [])[x.row]; return !!r && r.h === '*'; }, grow = rows.some(starOf) ? rows.filter(starOf) : rows.filter(x => x.type === 'door');
    const span = rows[0].z1 - rows[n - 1].z0, extra = (h - span) / grow.length;
    let z = h; box = rows.map((x, i) => { const hh = x.z1 - x.z0 + (grow.includes(x) ? extra : 0); if (i) z -= Math.max(0, rows[i - 1].z0 - x.z1); z -= hh; return [z, z + hh]; });
    box.lined = false;
  } else box.lined = true;
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = rows[i], [z0, z1] = box[i], hh = z1 - z0;
    if (!(hh > 1)) return null;
    const pf = leafOwnOn(f, i, { ...x, x0: 0, x1: w, z0, z1, n: 1, ...(x.type === 'door' && f.pnl ? { pnl: f.pnl } : {}) });
    let { ds, framed } = frontStyle(c, pf);
    const ownM = ((f.leafOwn || [])[i] || {}); if (box.lined && framed && ownM.midR == null && ownM.midS == null) ds = leafRailsLike(c, x, ds, cz + x.z1 - lb - z1, z0 - (cz + x.z0 - lb));
    // The pull where the cabinet has it: as far in from the latch edge, as high on the piece (lined up: as high off the
    // floor as on the cabinet), kept on the piece.
    const pp = typeof pullPlacement === 'function' ? pullPlacement(c, pf.hwPull ? { ...x, hwPull: pf.hwPull } : x) : null, fw = x.x1 - x.x0, pz = pp ? pp.z + (box.lined ? cz + x.z0 - lb - z0 : 0) : 0;
    const pull = pp && !pp.hw.notch ? { d: Math.min(pp.x, fw - pp.x), z: Math.min(Math.max(pz, 1), hh - 1), hw: pp.hw, vertical: pp.vertical } : null;
    out.push({ f: pf, ds, framed, pull });
  }
  return { c, pieces: out.reverse() };
}
// The leaf piece's door style with the cabinet front x's mid rails, so each lands at the same height as on the cabinet: the
// same count and widths, the openings between them the cabinet's sizes, the top opening taller by up (the piece's top above
// the cabinet front's), the bottom one by dn (its bottom below). Mid stiles are left to the style (the leaf is its own width).
function leafRailsLike(c, x, ds, up, dn) {
  const cd = frontStyle(c, x); if (!cd.framed) return ds;
  const fw = x.x1 - x.x0, fh = x.z1 - x.z0, { nR, mrs } = doorMids(cd.ds, fw, fh);
  const lay = doorLayout(cd.ds, fw, fh, true), hs = [...new Set(lay.fields.map(fl => `${fl.z0}|${fl.z1}`))].map(k => k.split('|').map(Number)).sort((a, b) => b[1] - a[1]).map(([a, b]) => b - a);
  if (!nR || hs.length !== nR + 1) return ds;
  hs[0] += up; hs[nR] += dn; if (!hs.every(v => v > 0.5)) return ds;
  return { ...ds, midRails: nR, midRailsF: '', midRailWs: mrs.map(String), midRailW: 0, splitH: hs.map(v => String(Math.round(v * 1e4) / 1e4)) };
}

/* ---------- Plan ---------- */
// P(a, b): a along the wall, b across it (+ toward the side it opens to); h is half the wall's thickness.
function doorPlanSVG(f, P, h, a0, a1, cls) {
  const t = doorType(f), iw = a1 - a0, st = doorAtStart(f), L = (u, v) => { const a = P(u[0], u[1]), b = P(v[0], v[1]); return `M${a.x} ${a.y}L${b.x} ${b.y}`; };
  const rect = (x0, x1, b0, b1, c) => `<polygon class="${c} nss" points="${polyPts([P(x0, b0), P(x1, b0), P(x1, b1), P(x0, b1)])}"/>`;
  let s = '';
  if (t === 'single' || t === 'double' || t === 'french') {
    // Seen from the side it swings into, LH means the hinge is on the left. A double door has a leaf on each jamb.
    const leaves = t !== 'single' ? [[a0, a0 + iw / 2], [a1, a1 - iw / 2]] : [st ? [a0, a1] : [a1, a0]];
    const lo = h + doorLeafOut(f);
    leaves.forEach(([ha, fa]) => {
      const r = Math.abs(fa - ha), hp = P(ha, lo), leaf = P(ha, lo + r), shut = P(fa, lo);
      s += `<line class="${cls} fx-leafln nss" x1="${hp.x}" y1="${hp.y}" x2="${leaf.x}" y2="${leaf.y}"/>`;
      const ax = leaf.x - hp.x, ay = leaf.y - hp.y, bx = shut.x - hp.x, by = shut.y - hp.y, gs = ax * by - ay * bx > 0 ? 1 : 0;
      s += `<path class="fx-swing nss" d="M${leaf.x} ${leaf.y}A${r} ${r} 0 0 ${gs} ${shut.x} ${shut.y}"/>`;
    });
  } else if (t === 'pocket') {
    // The door in the middle of the wall, and the pocket it slides into (dashed) inside the wall beside the opening.
    s += rect(a0, a1, -0.69, 0.69, cls + ' fx-leafpl');
    s += st ? rect(a0 - iw + 3, a0, -0.9, 0.9, 'fx-swing') : rect(a1, a1 + iw - 3, -0.9, 0.9, 'fx-swing');
  } else if (t === 'barn') {
    // On the wall's face, a little wider than the opening; dashed where it slides to.
    const w2 = iw + 4, b0 = h + 0.9, b1 = b0 + 1.375;
    s += rect(a0 - 2, a1 + 2, b0, b1, cls + ' fx-leafpl');
    s += st ? rect(a0 - 2 - w2 + 2, a0 + 0, b0, b1, 'fx-swing') : rect(a1, a1 + w2, b0, b1, 'fx-swing');
    s += `<path class="fx-swing nss" d="${L([Math.min(a0 - 2, st ? a0 - w2 : a0), b1 + 0.6], [Math.max(a1 + 2, st ? a1 : a1 + w2), b1 + 0.6])}"/>`;
  } else if (t === 'bypass') {
    // Two panels on their own tracks, overlapping 2" in the middle.
    const lw = iw / 2 + 1;
    s += rect(a0, a0 + lw, -1.45, -0.2, cls + ' fx-leafpl') + rect(a1 - lw, a1, 0.2, 1.45, cls + ' fx-leafpl');
  } else if (t === 'bifold') {
    // Each pair of panels drawn part open (30°) toward the side they fold to.
    const stacks = f.swing === 'both' ? [[a0, 1, iw / 2], [a1, -1, iw / 2]] : [st ? [a0, 1, iw] : [a1, -1, iw]];
    const ca = Math.cos(Math.PI / 6), sa = Math.sin(Math.PI / 6);
    stacks.forEach(([ha, dir, sw]) => {
      const pw = sw / 2, p0 = P(ha, h), p1 = P(ha + dir * pw * ca, h + pw * sa), p2 = P(ha + dir * 2 * pw * ca, h);
      s += `<path class="${cls} fx-leafln nss" d="M${p0.x} ${p0.y}L${p1.x} ${p1.y}L${p2.x} ${p2.y}"/>`;
    });
  }
  return s;
}

/* ---------- Elevation ---------- */
// EX(a): elevation x of a point a along the wall; z0..z1 the opening inside the casing; fs the label size.
function doorElevSVG(f, EX, a0, a1, z0, z1, side) {
  const t = doorType(f), iw = a1 - a0, ih = z1 - z0, st = doorAtStart(f);
  const R = (u0, u1, v0, v1, c) => { const x = Math.min(EX(u0), EX(u1)); return `<rect class="${c} nss" x="${x}" y="${-v1}" width="${Math.abs(u1 - u0)}" height="${v1 - v0}"/>`; };
  const knob = (a, z = z0 + 36) => `<circle class="fx-knob nss" cx="${EX(a)}" cy="${-z}" r="1.1"/>`;
  const glassIn = (u0, u1) => t === 'french' ? R(u0 + 4, u1 - 4, z0 + 9, z1 - 4, 'fx-glass') : '';
  // 0.64.322: a cabinet-faced leaf as in 3D (cabLeaf): 3" frame, a 7" top panel, a mid rail, glass in the two fields when
  // f.pnl is see-through, and a bar pull at the latch edge across the mid rail (Covered Bridge walk-through pantry doors).
  const cabSee = f.pnl && typeof seeThruPt === 'function' && seeThruPt(f.pnl);
  const cabIn = (u0, u1, kA) => {
    const b = sp.lo, e = sp.hi, sw = 3, l = Math.min(u0, u1) + sw, r = Math.max(u0, u1) - sw, tp = e - sw - 7, mid = b + (e - b - sw - 7) / 2;
    const fld = (v0, v1) => R(l, r, v0, v1, cabSee ? 'fx-glass' : 'fx-line');
    return R(l, r, tp, e - sw, 'fx-line') + fld(b + sw, mid - sw / 2) + fld(mid + sw / 2, tp - sw) + (kA === undefined ? '' : R(kA - 0.4, kA + 0.4, mid - 7, mid + 7, 'fx-knob'));
  };
  // 0.64.325: the leaf drawn as the matched cabinet's fronts (cabLeafPieces); the drawn frame above if none matches.
  const sp = cabLeafSpan(f, z0, z1);
  const cabFace = (u0, u1, kA) => {
    const lo = Math.min(u0, u1), w = Math.abs(u1 - u0), L = cabLeafPieces(f, w, sp.hi - sp.lo, sp.lo); if (!L) return null;
    const hingeLo = kA === undefined || kA > lo + w / 2, U = x => hingeLo ? lo + x : lo + w - x;
    // 0.64.562 (Ayden 2026-12-18, Covered Bridge walk-through #104 "why is that one white?"): each piece is filled with
    // its front's finish, as the matched cabinet's own fronts are (frontsSVG), not the plain door color.
    const cab = L.c;
    return L.pieces.map(({ f: pf, ds, framed, pull }) => {
      const fw = pf.x1 - pf.x0, fh = pf.z1 - pf.z0, lay = doorLayout(ds, fw, fh, framed), Z = v => sp.lo + pf.z0 + v;
      const fm = cab && typeof fillFor === 'function' ? texLook(mat(ds.mat), frontKey(pf), cab) : null; if (fm && typeof texDefs === 'function') texDefs([fm.id]);
      const fill = fm ? (x => `<rect ${fillFor(fm, 'ev-front')} x="${x}" y="${-Z(fh)}" width="${fw}" height="${fh}"/>`)(Math.min(EX(U(0)), EX(U(fw)))) : '';
      return fill + R(U(0), U(fw), Z(0), Z(fh), 'fx-line') + lay.fields.map(fl => R(U(fl.x0), U(fl.x1), Z(fl.z0), Z(fl.z1), typeof seeThruPt === 'function' && seeThruPt(fl.pt) ? 'fx-glass' : 'fx-line')).join('')
        + (pull ? (q => q.vertical !== false ? R(U(fw - pull.d) - 0.4, U(fw - pull.d) + 0.4, Z(pull.z) - q, Z(pull.z) + q, 'fx-knob') : R(U(fw - pull.d) - q, U(fw - pull.d) + q, Z(pull.z) - 0.4, Z(pull.z) + 0.4, 'fx-knob'))(Math.max(0.6, (pull.hw.lengthMM || 0) / 25.4 / 2)) : '');
    }).join('');
  };
  const leaf = (u0, u1, kA) => roomDoorStyle(f) === 'cabinet' && (t === 'single' || t === 'double')
    ? R(u0 + 0.25, u1 - 0.25, sp.lo, sp.hi, 'fx-leaf') + (cabFace(u0, u1, kA) ?? cabIn(u0, u1, kA))
    : R(u0 + 0.25, u1 - 0.25, z0 + 0.25, z1, 'fx-leaf') + glassIn(u0, u1) + (kA === undefined ? '' : knob(kA));
  if (t === 'single') return leaf(a0, a1, st ? a1 - 2.5 : a0 + 2.5);
  if (t === 'double' || t === 'french') { const m = (a0 + a1) / 2; return leaf(a0, m, m - 2.5) + leaf(m, a1, m + 2.5); }
  if (t === 'pocket') {
    // The pocket inside the wall, dashed, and a finger pull at the door's leading edge.
    const pk = st ? R(a0 - iw + 3, a0, z0, z1, 'fx-swing') : R(a1, a1 + iw - 3, z0, z1, 'fx-swing'), pa = st ? a1 - 2 : a0 + 1;
    return pk + leaf(a0, a1) + R(pa, pa + 1, z0 + 33, z0 + 39, 'fx-knob');
  }
  if (t === 'barn') {
    // Over the opening on the wall, with the track above and a Z brace; a bar pull on the edge it slides away from.
    const w2 = iw + 4, b0 = a0 - 2, b1 = a1 + 2, tr0 = st ? b0 - w2 + 4 : b0, tr1 = st ? b1 : b1 + w2 - 4, x = Math.min(EX(b0), EX(b1)), y = -(z1 + 2);
    const ex = u => EX(u), pa = st ? b1 - 3 : b0 + 3;
    return R(b0, b1, Math.max(0, z0 + 0.5), z1 + 2, 'fx-leaf') + `<path class="fx-line nss" d="M${x} ${y + 6}H${x + w2}M${x} ${-(z0 + 6.5)}H${x + w2}M${ex(st ? b1 : b0)} ${-(z0 + 6.5)}L${ex(st ? b0 : b1)} ${y + 6}"/>` +
      R(tr0, tr1, z1 + 3, z1 + 4.5, 'fx-track') + R(pa - 0.5, pa + 0.5, z0 + 30, z0 + 48, 'fx-knob');
  }
  if (t === 'bypass') {
    // The back panel first, then the front one over it, each with a recessed pull.
    const lw = iw / 2 + 1;
    return leaf(a0, a0 + lw) + R(a0 + 2, a0 + 3, z0 + 33, z0 + 39, 'fx-knob') + leaf(a1 - lw, a1) + R(a1 - 3, a1 - 2, z0 + 33, z0 + 39, 'fx-knob');
  }
  if (t === 'bifold') {
    const both = f.swing === 'both', n = both ? 4 : 2, pw = iw / n;
    let s = '';
    for (let i = 0; i < n; i++) s += leaf(a0 + i * pw, a0 + (i + 1) * pw);
    // Knobs on the panels that lead (the ones away from the jamb they fold to).
    if (both) s += knob(a0 + 2 * pw - 2) + knob(a0 + 2 * pw + 2);
    else s += st ? knob(a1 - pw - 2) : knob(a0 + pw + 2);
    return s;
  }
  return '';
}
// The arch in the elevation: the opening's outline (for the hole) and the casing's outside.
function archElevD(f, EX) {
  const k = archOf(f), z0 = fixtInner(f)[2];
  const A = (u0, u1, r, bot) => { const c = Math.abs(u1 - u0), R2 = (c * c / 4 + r * r) / (2 * r), x0 = EX(u0), x1 = EX(u1), l = Math.min(x0, x1), rr = Math.max(x0, x1);
    return `M${l} ${-bot}V${-k.zs}A${R2} ${R2} 0 0 1 ${rr} ${-k.zs}V${-bot}Z`; };
  return { hole: A(k.a0, k.a1, k.r, z0), outer: A(f.off, f.off + f.w, k.r + (f.bare ? 0 : CASE), f.elev || 0) };
}

/* ---------- Door models ---------- */
// 0.63.40 (Ayden 2026-11-24: "I want actual doors for doorways"; he picked his own Mozaik door models): the leaves
// draw with the moving parts cut out of his Mozaik door graphics (tools/door-models.py packs them into models/), each
// stretched so its leaf fits the opening. Door style picks which one; Plain is the drawn slab from 0.63.33, which also
// shows while a model is still loading.
const ROOM_DOOR_STYLES = [
  { v: 'panel', l: 'Panel', m: 'Door Leaf Panel' },
  { v: 'slab', l: 'Slab', m: 'Door Leaf Slab' },
  { v: 'glass', l: 'Full glass', m: 'Door Leaf Glass' },
  { v: 'halfglass', l: 'Half glass', m: 'Door Leaf Half Glass' },
  { v: 'closet', l: 'Closet panel', m: 'Door Leaf Closet' },
  { v: 'patio', l: 'Sliding glass (patio)', m: 'Door Leaf Patio Slider' },
  { v: 'barn', l: 'Barn door', m: 'Barn Door Leaf' },
  { v: 'louvred', l: 'Louvred', m: 'Door Leaf Louvred' },
  { v: 'plain', l: 'Plain (drawn)' },
  // 0.64.201 (Ayden 2026-12-03, Covered Bridge dual swing pantry door: "i need to be able to open that walkthrough cab and
  // go through it"): leaves faced like the cabinet doors (shaker frame, a short top panel, the room's door color).
  { v: 'cabinet', l: 'Cabinet doors (like the cabinet beside it)' },
];
const DOOR_STYLE_OF = {
  single: ['panel', 'slab', 'glass', 'halfglass', 'closet', 'plain', 'cabinet'], double: ['panel', 'slab', 'glass', 'halfglass', 'closet', 'plain', 'cabinet'],
  french: ['glass', 'halfglass', 'plain'], pocket: ['panel', 'slab', 'glass', 'halfglass', 'closet', 'plain'], barn: ['barn', 'plain'],
  bypass: ['patio', 'panel', 'slab', 'closet', 'plain'], bifold: ['louvred', 'closet', 'panel', 'slab', 'plain'],
};
function roomDoorStyle(f) { const ok = DOOR_STYLE_OF[doorType(f)] || []; return ok.includes(f.dstyle) ? f.dstyle : ok[0] || ''; }
const roomDoorStyleOpts = f => (DOOR_STYLE_OF[doorType(f)] || []).map(v => ({ v, l: ROOM_DOOR_STYLES.find(x => x.v === v).l }));
// Where each piece's leaf body is, in the model's own inches [x0, y0, z0, x1, y1, z1] (the rest is handles, hangers).
// A piece not listed is all leaf.
const DM_BODY = (() => {
  const o = {}, lf = (n, x1) => { o[n] = o[n + ' Bare'] = [3.5, 8.375, 0, x1, 9.875, 80]; };
  lf('Door Leaf Panel', 32.5); lf('Door Leaf Slab', 32.5); lf('Door Leaf Glass', 39.5); lf('Door Leaf Half Glass', 39.5); lf('Door Leaf Closet', 19.5);
  o['Door Leaf Patio Slider'] = [3.5, 8.375, 0.5, 37.5, 9.875, 80]; o['Door Leaf Patio Fixed'] = [35.625, 9.875, 0.5, 69.625, 11.375, 80];
  o['Barn Door Leaf'] = [3, 2.5, 0, 35, 3.5, 84];
  return o;
})();
// The piece sized so its leaf body spans x 0..w and y z0..z0+h, its middle on z = 0 (+z is the side the model's
// handle or pull faces); depth keeps its own inches. Null until the model is in (it redraws the room then).
function doorModel3(name, w, h, z0, selCol) {
  if (typeof modelMesh !== 'function') return null;
  const key = 'std:' + name, mm = modelMesh(key, 1, 1, 1, selCol); if (!mm) return null;
  const b = modelGeo[key].box, B = DM_BODY[name] || b, sx = w / (B[3] - B[0]), sz = h / (B[5] - B[2]);
  mm.scale.set((b[3] - b[0]) * sx, (b[5] - b[2]) * sz, b[4] - b[1]);
  mm.position.set(-(B[0] - b[0]) * sx, z0 - (B[2] - b[2]) * sz, -(b[4] - (B[1] + B[4]) / 2));
  return mm;
}
// The piece a leaf of this door draws with; pocket, bypass and bifold leaves leave their lever handles off.
function doorLeafModel(f) {
  const t = doorType(f), s = ROOM_DOOR_STYLES.find(x => x.v === roomDoorStyle(f)), n = s && s.m; if (!n) return null;
  return (t === 'pocket' || t === 'bypass' || t === 'bifold') && DM_BODY[n + ' Bare'] ? n + ' Bare' : n;
}

/* ---------- 3D ---------- */
// The leaves inside the wall group grp (x along the wall from its start, y up, z through the wall: 0 on the side -1
// face, T on the side 1 face). Each moving piece carries userData.doorLeaf, which Walk turns, slides or folds.
function doorLeaves3(f, grp, T, a0, a1, z0, z1, m) {
  const t = doorType(f), iw = a1 - a0, ih = z1 - z0, st = doorAtStart(f), out = f.side === 1 ? 1 : -1, id = typeof doorKey === 'function' ? doorKey(f) : f.id;
  const sp = cabLeafSpan(f, z0, z1); // 0.64.555: the leaf's bottom and top (a Cabinet doors leaf off the floor, up to the cabinet's fronts)
  const ajar = typeof doorAjar === 'function' ? doorAjar(id) : 0;
  const pose = o => { if (typeof doorLeafPose === 'function') doorLeafPose(o, ajar); return o; };
  // A leaf spanning x 0 → dir*w from its group's origin, from z0 up; French doors get a glass field.
  const slab = (w, h, th, dir, mat = m.wood) => {
    const g = new THREE.Group(), cx = dir * w / 2;
    if (t !== 'french' || m.hot) { g.add(box3(w - 0.2, h, th, m.hot || mat, cx, z0 + h / 2, 0)); return g; }
    const sw = 4.5, rb = 9, rt = 4.5;
    [[dir * sw / 2, sw, h, z0 + h / 2], [dir * (w - sw / 2), sw, h, z0 + h / 2]].forEach(([x, bw, bh, y]) => g.add(box3(bw - 0.1, bh, th, mat, x, y, 0)));
    g.add(box3(w - 2 * sw, rb, th, mat, cx, z0 + rb / 2, 0)); g.add(box3(w - 2 * sw, rt, th, mat, cx, z0 + h - rt / 2, 0));
    g.add(box3(w - 2 * sw, h - rb - rt, 0.25, m.glass, cx, z0 + rb + (h - rb - rt) / 2, 0, false));
    return g;
  };
  // 0.63.40: a leaf drawn with its door model, the plain slab while that is loading or for Plain.
  // Cabinet-faced leaf: 3" stiles and rails, a rail 7" under the top (the short top panel) and one at the middle, panels
  // set back 1/4"; all in the room's door color.
  // 0.64.322 (Ayden 2026-12-09, Covered Bridge walk-through pantry doors drawn with glass): f.pnl (a see-through panel:
  // glass, frosted, seeded, reeded, mesh, cane) fills the two big fields under the top panel; the top panel stays solid.
  const cabLeaf = (w, h, th, dir) => {
    const g = new THREE.Group(), cm = m.hot || m.cab || m.wood, cx = dir * w / 2, sw = 3, y1 = sp.lo + h, rails = [sp.lo + sw / 2, y1 - sw / 2, y1 - sw - 7 - sw / 2, sp.lo + (h - sw - 7) / 2];
    [[dir * sw / 2], [dir * (w - sw / 2)]].forEach(([x]) => g.add(box3(sw - 0.05, h, th, cm, x, sp.lo + h / 2, 0)));
    rails.forEach(y => g.add(box3(w - 2 * sw, sw, th, cm, cx, y, 0)));
    const see = f.pnl && typeof seeThruPt === 'function' && seeThruPt(f.pnl);
    if (!see) g.add(box3(w - 2 * sw, h - 2 * sw, th - 0.5, cm, cx, sp.lo + h / 2, 0));
    else {
      const topB = y1 - 2 * sw - 7, gm = m.hot || (f.pnl === 'open' ? null : m.glass);
      g.add(box3(w - 2 * sw, 7, th - 0.5, cm, cx, y1 - sw - 3.5, 0));
      if (gm) g.add(box3(w - 2 * sw, topB - sp.lo - sw, 0.25, gm, cx, sp.lo + sw + (topB - sp.lo - sw) / 2, 0, false));
    }
    return g;
  };
  // 0.64.325: built as the matched cabinet's fronts (cabLeafPieces), face out toward the side it opens to; cabLeaf if none.
  const cabFace = (w, h, th, dir) => {
    const L = cabLeafPieces(f, w, h, sp.lo); if (!L) return cabLeaf(w, h, th, dir);
    const g = new THREE.Group(), inner = new THREE.Group(), c = L.c, cm = mat(cabMatTOf(c).carcass) || S.materials[0];
    L.pieces.forEach(({ f: pf, ds, framed, pull }) => {
      const fm = mat(ds.mat) || cm, ft = Math.min(th, fm.thick || 0.75), fk = frontKey(pf), M = mm => m.hot || mat3(texLook(mm, fk, c));
      const add = o => inner.add(o), fz = { ...pf, z0: sp.lo + pf.z0, z1: sp.lo + pf.z1 };
      doorMeshes(ds, framed, fz, ft, M(fm), M(mat(ds.panelMat) || fm), -ft / 2, add);
      if (pull) { const q = Math.max(1, (pull.hw.lengthMM || 0) * MM), pm = m.hot || pullMat3(pullColor(c, pull.hw), pull.hw), x = pf.x1 - pull.d, y = sp.lo + pf.z0 + pull.z;
        add(pullMesh3(pull.hw, pull.vertical !== false && !!pull.hw.ccMM, pm, x, y, ft / 2)); }
    });
    inner.scale.set(dir < 0 ? -1 : 1, 1, out); g.add(inner);
    return g;
  };
  const dm = doorLeafModel(f), plain = roomDoorStyle(f) === 'cabinet' ? cabFace : slab;
  const mleaf = (w, h, th, dir, name = dm) => {
    const mm = name && doorModel3(name, w, h, sp.lo, m.selCol); if (!mm) return plain(w, h, th, dir);
    const g = new THREE.Group(); g.add(mm); if (dir < 0) g.scale.x = -1; return g;
  };
  const hang = (o, leafData) => { o.userData.doorLeaf = { id, ...leafData }; grp.add(pose(o)); return o; };
  const lh = sp.hi - sp.lo; // ih - 0.15 but on a Cabinet doors leaf
  if (t === 'single' || t === 'double' || t === 'french') {
    const zc = (f.side === 1 ? T - 0.7 : 0.7) + out * doorLeafOut(f), lv = t === 'single' ? [[st ? a0 : a1, st ? 1 : -1, iw]] : [[a0, 1, iw / 2], [a1, -1, iw / 2]];
    lv.forEach(([hx, dir, lw]) => {
      const piv = new THREE.Group(); piv.position.set(hx, 0, zc); piv.add(mleaf(lw, lh, 1.375, dir));
      // Swings toward the side the door opens to (side 1 is +z here).
      hang(piv, { k: -out * dir });
    });
  } else if (t === 'pocket') {
    // Rides in the middle of the wall and slides into it, leaving 3" out to pull it back by.
    const g = new THREE.Group(); g.position.set(0, 0, T / 2);
    const lf = mleaf(iw, lh, 1.375, 1); lf.position.x = a0; g.add(lf);
    // Its finger pull (from the Mozaik pocket door) near the edge that stays out.
    const pl = dm && doorModel3('Door Pocket Pull', 3.696, 3, z0 + 34.5, m.selCol); if (pl) { pl.position.x += st ? a1 - 4.7 : a0 + 1; g.add(pl); }
    hang(g, { kind: 'slide', x0: 0, dx: (st ? -1 : 1) * (iw - 3) });
  } else if (t === 'barn') {
    // Hung on the face of the wall, 2" past the opening each side and 2" above it, on a black track over where it goes.
    const w2 = iw + 4, zc = f.side === 1 ? T + 1.6 : -1.6, g = new THREE.Group(); g.position.set(0, 0, zc);
    const bh = z1 + 2 - Math.max(0, z0 + 0.5), y0 = Math.max(0, z0 + 0.5), x0 = a0 - 2;
    const t0 = st ? x0 - w2 + 4 : x0, t1 = st ? x0 + w2 : x0 + 2 * w2 - 4;
    // The Mozaik barn door (door, hangers and pull) and its rail, the pull on the edge away from where it slides.
    const bm = dm && doorModel3(dm, w2, bh, y0, m.selCol), rail = bm && doorModel3('Barn Door Rail', t1 - t0, 3, y0 + bh * 83.5 / 84, m.selCol);
    if (bm && rail) {
      const bw = new THREE.Group(); bw.add(bm); bw.scale.set(st ? 1 : -1, 1, out); bw.position.x = st ? x0 : x0 + w2; g.add(bw);
      hang(g, { kind: 'slide', x0: 0, dx: (st ? -1 : 1) * (w2 - 4) });
      rail.position.x += t0; rail.position.z += zc - out * 0.25; grp.add(rail);
      return;
    }
    g.add(box3(w2, bh, 1.375, m.hot || m.wood, x0 + w2 / 2, y0 + bh / 2, 0));
    // Rails and a Z brace on the room side (cosmetic, very thin).
    const fz = out * 0.75, br = m.hot || m.wood;
    [y0 + 6.5, y0 + bh - 6].forEach(y => g.add(box3(w2 - 1, 5, 0.25, br, x0 + w2 / 2, y, fz)));
    const dy = bh - 12.5 - 5, dx = w2 - 6, dl = Math.hypot(dx, dy), brace = box3(dl, 4.5, 0.25, br, x0 + w2 / 2, y0 + 6.5 + 2.5 + dy / 2, fz);
    brace.rotation.z = (st ? -1 : 1) * Math.atan2(dy, dx); g.add(brace);
    [[x0 + 5], [x0 + w2 - 5]].forEach(([x]) => g.add(box3(0.4, 5, 0.3, m.hot || m.dark, x, y0 + bh + 1, -out * 0.2)));
    const pa = st ? x0 + w2 - 3 : x0 + 3; g.add(box3(0.75, 16, 0.75, m.hot || m.dark, pa, z0 + 39, out * 1.3));
    hang(g, { kind: 'slide', x0: 0, dx: (st ? -1 : 1) * (w2 - 4) });
    grp.add(box3(t1 - t0, 1.5, 0.3, m.hot || m.dark, (t0 + t1) / 2, y0 + bh + 3, zc - out * 0.2));
  } else if (t === 'bypass') {
    // Back panel (side -1 track) on the start half, front panel on the end half; the one away from where they slide
    // to moves over the other.
    const lw = iw / 2 + 1, back = new THREE.Group(), front = new THREE.Group();
    back.position.set(0, 0, T / 2 - 0.8); front.position.set(0, 0, T / 2 + 0.8);
    // Patio: the fixed panel and the slider from the Mozaik patio door; the slider's handle on its outside edge.
    const pat = dm === 'Door Leaf Patio Slider', lb = mleaf(lw, lh, 1.25, 1, pat ? (st ? 'Door Leaf Patio Fixed' : dm) : dm), lf = mleaf(lw, lh, 1.25, 1, pat ? (st ? dm : 'Door Leaf Patio Fixed') : dm);
    if (pat && st) { lf.scale.x = -lf.scale.x; lf.position.x = a1; } else lf.position.x = a1 - lw;
    if (pat && !st) { lb.scale.x = -lb.scale.x; lb.position.x = a0 + lw; } else lb.position.x = a0;
    back.add(lb); front.add(lf);
    if (st) { grp.add(back); hang(front, { kind: 'slide', x0: 0, dx: -(iw - lw) }); }
    else { grp.add(front); hang(back, { kind: 'slide', x0: 0, dx: iw - lw }); }
  } else if (t === 'bifold') {
    // Two panels per jamb: the first turns on the jamb, the second on the first's edge, so its end runs along the track.
    const zc = f.side === 1 ? T - 0.7 : 0.7, stacks = f.swing === 'both' ? [[a0, 1, iw / 2], [a1, -1, iw / 2]] : [st ? [a0, 1, iw] : [a1, -1, iw]];
    stacks.forEach(([hx, dir, sw]) => {
      const pw = sw / 2, p1 = new THREE.Group(), p2 = new THREE.Group();
      p1.position.set(hx, 0, zc); p1.add(mleaf(pw, lh, 1.125, dir));
      p2.position.set(dir * pw, 0, 0); p2.add(mleaf(pw, lh, 1.125, dir));
      p2.userData.doorLeaf = { id, kind: 'fold2', k: -out * dir }; pose(p2); p1.add(p2);
      hang(p1, { kind: 'fold', k: -out * dir });
    });
  }
}
// An arched opening's casing on both faces.
// 0.64.193 (Ayden 2026-12-03, Covered Bridge: "the doorway doesnt have a fully finished trim"): the casing is one piece
// on each face, legs and arch together. Before, two straight legs stopped flat where the arch springs and the arch was
// a ring of short blocks; on an arch flatter than a half circle its ends tilt out, so a wedge was missing at each leg
// and the blocks left notches. Now the legs run up their outer edge until they meet the outer curve (radius + casing),
// and the inner edge follows the opening, so the trim runs round unbroken.
function archCasing3(f, grp, T, trim) {
  const k = archOf(f), c = f.bare ? 0 : CASE; if (!c) return;
  const [, , z0] = fixtInner(f), h = (k.a1 - k.a0) / 2, Ro = k.R + c;
  const zo = k.cz + Math.sqrt(Math.max(0, Ro * Ro - (h + c) * (h + c)));
  const tIn = Math.asin(Math.min(1, h / k.R)), tOut = Math.asin(Math.min(1, (h + c) / Ro)), n = Math.max(16, Math.round(k.r * 3));
  const P = (x, y) => new THREE.Vector2(x, y), pts = [P(k.a0 - c, z0), P(k.a0 - c, zo)];
  for (let i = 1; i < n; i++) { const u = -tOut + 2 * tOut * i / n; pts.push(P(k.cx + Ro * Math.sin(u), k.cz + Ro * Math.cos(u))); }
  pts.push(P(k.a1 + c, zo), P(k.a1 + c, z0), P(k.a1, z0), P(k.a1, k.zs));
  for (let i = 1; i < n; i++) { const u = tIn - 2 * tIn * i / n; pts.push(P(k.cx + k.R * Math.sin(u), k.cz + k.R * Math.cos(u))); }
  pts.push(P(k.a0, k.zs), P(k.a0, z0));
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.5, bevelEnabled: false, curveSegments: 1 });
  const tk = (trim.userData && trim.userData.texScale) || 24, uv = geo.attributes.uv; if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tk, uv.getY(i) / tk);
  [-0.25, T + 0.25].forEach(zc => {
    const me = new THREE.Mesh(geo, trim); me.position.z = zc - 0.25;
    if (!R3) me.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat3()));
    grp.add(me);
  });
}
// The wall filled in above an arch, either side of its curve, in the wall's own centred frame (fixtWall3): x from
// -L/2, z through the wall from -t/2.
function archSpandrel3(f, L, t, wm) {
  const k = archOf(f), n = 24, pts = [new THREE.Vector2(k.a0 - L / 2, k.z1 + 0.01), new THREE.Vector2(k.a0 - L / 2, k.zs)];
  for (let i = 1; i < n; i++) { const a = k.a0 + (k.a1 - k.a0) * i / n; pts.push(new THREE.Vector2(a - L / 2, Math.min(k.z1, k.at(a)))); }
  pts.push(new THREE.Vector2(k.a1 - L / 2, k.zs), new THREE.Vector2(k.a1 - L / 2, k.z1 + 0.01));
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: t, bevelEnabled: false, curveSegments: 1 });
  const uv = geo.attributes.uv; if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 24, uv.getY(i) / 24);
  const me = new THREE.Mesh(geo, wm); me.position.z = -t / 2;
  return me;
}
