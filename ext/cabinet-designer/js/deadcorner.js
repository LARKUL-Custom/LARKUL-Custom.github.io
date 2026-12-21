// Dead corners into blind corners (0.64.195, Ayden 2026-12-03: "almost most dead corners i would prefer to replace with
// blind corners if possible as like a semi default rule"; Covered Bridge kitchen: the 18" base beside the empty corner
// became a 47" Base Blind Corner running into the corner, with the 2" filler on the other wall at its face).
//
// A dead corner is an inside corner where the base runs on both walls stop short and nothing is in it (or only a corner
// filler / fillers). It can be a blind corner when the plain base next to it on one wall (doors and drawers, no sink,
// appliance, pull-out or trash) plus the empty space reaches into the corner with an open part (the doors and drawers)
// 12" to 24" wide, and the run on the other wall stops 1/2" to 6" past the blind corner's face (room for the doors and
// pulls; that space gets a filler). The blind side is as wide as the other wall's cabinets are deep.
//
// Where it runs: Bid Reader imports with LARKUL rules (Layout setting Blind corners in empty corners, on to start; off,
// the corner filler goes in as before), and the drawing helper's "Dead corners that can be a blind corner" rule (Just
// tell me to start, with a Fix button; Fix for me does it as you draw; Off). Either way one Undo puts it back.
'use strict';

const DC_OPEN_MIN = 12, DC_OPEN_MAX = 24, DC_CLEAR_MIN = 0.5, DC_CLEAR_MAX = 6;
// Plain bases that can grow into the corner: doors and drawers only, one front across each row.
const DC_NOT = /sink|lav\b|dish|\bdw\b|range|cook|oven|fridge|refr|trash|waste|pull.?out|roll.?out|micro|wine|bev|ice|appliance|panel|filler|susan|corner|blind|spice|tray|open|shelf|desk|vanity sink|apron|farm/i;
function dcPlainBase(c) {
  if (!c || c.cat !== 'Base' || c.moz || c.made || c.corner || c.autoOf || (c.elev || 0) > 1 || c.d < 18) return false;
  if (DC_NOT.test(`${c.libId || ''} ${c.name || ''}`)) return false;
  const rows = c.rows || [];
  return rows.length > 0 && rows.every(r => r.type === 'door' || r.type === 'drawer') && !(c.inserts || []).length;
}
const dcOneAcross = c => (c.rows || []).every(r => (r.count || 1) === 1);
const dcFiller = c => !!c && (typeof isScribe === 'function' ? isScribe(c) : false);
function dcLib(id) {
  const l = (S.library || []).find(x => x.id === id || x.moz === id) || (typeof libItem === 'function' && libItem(id));
  if (l) return l;
  if (id === 'b-blind' && typeof cornerLibItems === 'function') return cornerLibItems().find(x => x.id === 'b-blind') || null;
  const d = typeof mozDef === 'function' && mozDef(id);
  return d ? { id, name: d.name, cat: 'Base', w: 3, h: 34.5, d: 4, elev: 0, moz: id, rows: [], params: {}, construction: { toeKick: false, top: 'full' } } : null;
}
const dcDepth = (a, b) => (typeof bidPolyDepth === 'function' ? bidPolyDepth(a, b) : 0);
const dcLen = v => (t => /["']/.test(t) ? t : t + '"')(fmtLen(Math.max(0, r3(v))));

// The dead corners of the open room, each with a plan for a blind corner or the reason there isn't one.
function deadCorners() {
  const out = [];
  const onWall = c => !c.moz && !c.made && !c.autoOf && !(typeof isFloatShelf === 'function' && isFloatShelf(c)) && wall(c.wall) && !(wall(c.wall).island || wall(c.wall).hidden);
  const bases = S.cabinets.filter(c => c.cat === 'Base' && (c.elev || 0) < 1 && onWall(c));
  const walls = S.walls.filter(w => !w.island && !w.hidden);
  const face = (w, side) => { const g = wg(w); return { w, g, side, p: wallPt(w, g, side, 0, w.thick / 2), n: { x: g.n.x * side, y: g.n.y * side } }; };
  const dot = (a, b) => a.x * b.x + a.y * b.y;
  for (let i = 0; i < walls.length; i++) for (let j = i + 1; j < walls.length; j++) [1, -1].forEach(sA => [1, -1].forEach(sB => {
    const A = face(walls[i], sA), B = face(walls[j], sB);
    const onA = bases.filter(c => c.wall === A.w.id && c.side === sA), onB = bases.filter(c => c.wall === B.w.id && c.side === sB);
    if (!onA.length || !onB.length || Math.abs(dot(A.g.u, B.g.u)) > 0.1) return;
    const P = typeof ctjMeet === 'function' && ctjMeet(A.p, A.g.u, B.p, B.g.u); if (!P) return;
    const aP = dot({ x: P.x - A.w.x1, y: P.y - A.w.y1 }, A.g.u), bP = dot({ x: P.x - B.w.x1, y: P.y - B.w.y1 }, B.g.u);
    const end = (F, at) => at < F.w.thick + 1 ? 1 : at > F.g.L - F.w.thick - 1 ? -1 : 0, eA = end(A, aP), eB = end(B, bP);
    if (!eA || !eB || dot({ x: A.g.u.x * eA, y: A.g.u.y * eA }, B.n) < 0.9 || dot({ x: B.g.u.x * eB, y: B.g.u.y * eB }, A.n) < 0.9) return;
    const near = (list, at, e) => list.map(c => ({ c, gap: e > 0 ? c.off - at : at - (c.off + c.w) })).filter(x => x.gap > -0.5).sort((a, b) => a.gap - b.gap)[0];
    const nA = near(onA, aP, eA), nB = near(onB, bP, eB); if (!nA || !nB) return;
    const dA = nA.c.d + (nA.c.outset || 0), dB = nB.c.d + (nB.c.outset || 0);
    // Not a dead corner: a cabinet (a corner cabinet, a run carried into the corner) already fills it.
    if (nA.gap - dB < -0.25 || nB.gap - dA < -0.25) return;
    const where = `${curRoom ? (curRoom().name || 'Room') : 'Room'}, the corner of ${wallName(A.w)} and ${wallName(B.w)}`;
    const sides = [{ F: A, at: aP, e: eA, n: nA, o: { F: B, at: bP, e: eB, n: nB } }, { F: B, at: bP, e: eB, n: nB, o: { F: A, at: aP, e: eA, n: nA } }];
    const tries = sides.map(s => dcPlan(s)), ok = tries.filter(t => t.plan);
    // Both fit: the one whose doors come out nearest 18" wide.
    ok.sort((a, b) => Math.abs(a.plan.open - 18) - Math.abs(b.plan.open - 18));
    out.push({ where, plan: ok[0] ? ok[0].plan : null, why: ok[0] ? '' : tries.map(t => t.why).filter(Boolean).join('; ') });
  }));
  return out;
}
// The blind corner on side s's wall, built and checked but not placed yet.
function dcPlan(s) {
  const nb = s.n.c, o = s.o, ob = o.n.c, nm = (typeof cabTag === 'function' && cabTag(nb)) || nb.name;
  if (!dcPlainBase(nb)) return { why: `${nm} beside it is not a plain door or drawer base` };
  const dO = ob.d + (ob.outset || 0), W = r3(s.n.gap + nb.w), open = r3(W - dO);
  if (open < DC_OPEN_MIN || open > DC_OPEN_MAX) return { why: `${nm} would make a ${dcLen(W)} blind corner with ${dcLen(open)} of doors (${DC_OPEN_MIN}" to ${DC_OPEN_MAX}" fits)` };
  const lib = dcLib('b-blind'); if (!lib) return { why: 'no Base Blind Corner in the library' };
  // The blind side is on the corner end: the high end on side 1 is the cabinet's right.
  const cside = (s.e < 0) === (s.F.side === 1) ? 'R' : 'L';
  const c = newCab(S, lib, s.F.w.id, s.F.side, r3(s.e < 0 ? s.at - W : s.at));
  // Everything picked on the base by hand (materials, door style, hardware, look) comes with it.
  const SKIP = new Set(['id', 'libId', 'name', 'cat', 'w', 'off', 'wall', 'side', 'rows', 'libParams', 'params', 'custom', 'vars', 'inserts', 'corner', 'num', 'notes', 'panelL', 'panelR', 'shape', 'mozPrm', 'mp', 'partEdits', 'addParts', 'pItems', 'fixt', 'autoOf', 'heldOpen']);
  Object.keys(nb).forEach(k => { if (!SKIP.has(k) && nb[k] !== undefined) c[k] = clone(nb[k]); });
  Object.assign(c, { w: W, d: nb.d, h: nb.h, elev: nb.elev || 0 });
  if (nb.outset) c.outset = nb.outset;
  if (nb.num != null) c.num = nb.num;
  c.corner = { ...(c.corner || {}), type: 'blind', side: cside, blind: r3(dO) };
  if (dcOneAcross(nb)) c.rows = clone(nb.rows);
  const far = cside === 'R' ? 'L' : 'R';
  c['panel' + cside] = 'off'; c['panel' + far] = nb['panel' + far] || c['panel' + far] || '';
  c.notes = [nb.notes, `Blind corner in the dead corner: ${dcLen(nb.w)} ${nb.name || 'base'} + ${dcLen(s.n.gap)} empty corner (helper rule, Undo to go back)`].filter(Boolean).join('; ');
  const poly = cabPoly(c); if (!poly) return { why: 'the blind corner could not be drawn there' };
  // Fillers in the corner go (a corner filler, a filler the blind corner now covers); anything else there stops it.
  const gone = S.cabinets.filter(k => k !== nb && vOverlap(k, c) && cabPoly(k) && dcDepth(poly, cabPoly(k)) > 0.1);
  const hit = gone.filter(k => !dcFiller(k) && !(typeof isCornerFiller === 'function' && isCornerFiller(k)) && !k.autoOf);
  if (hit.length) return { why: `${(typeof cabTag === 'function' && cabTag(hit[0])) || hit[0].name} is in the corner` };
  // The other wall: its run has to stop past the blind corner's face, with room for the doors and pulls.
  const face = c.d + (c.outset || 0), clear = r3(o.n.gap - face);
  if (clear < DC_CLEAR_MIN) return { why: `the ${(typeof cabTag === 'function' && cabTag(ob)) || ob.name} run on the other wall leaves only ${dcLen(clear)} past a blind corner's face` };
  if (clear > DC_CLEAR_MAX) return { why: `the run on the other wall stops ${dcLen(clear)} past a blind corner's face (over ${DC_CLEAR_MAX}" of filler)` };
  // A filler there already counts; what's left gets a filler, flush with the door faces of the cabinet it sits beside.
  const near = S.cabinets.filter(k => !gone.includes(k) && !k.autoOf && k.wall === o.F.w.id && k.side === o.F.side && vOverlap(k, ob))
    .map(k => o.e > 0 ? k.off - o.at : o.at - (k.off + k.w)).filter(g => g > -0.5);
  const fillW = r3(Math.min(...near) - face);
  let fill = null;
  if (fillW > 0.25) {
    const left = (o.e > 0) === (o.F.side === 1), fl = dcLib(left ? 'moz-frost-btf-left' : 'moz-frost-btf-right');
    if (fl) {
      const at = o.e > 0 ? o.at + face : o.at - face - fillW;
      fill = newCab(S, fl, o.F.w.id, o.F.side, r3(at));
      const fr = typeof computeFronts === 'function' ? computeFronts(ob).find(f => f.type !== 'open') : null;
      const ft = fr && typeof frontStyle === 'function' ? ((mat(frontStyle(ob, fr).ds.mat) || {}).thick || 0.75) : 0;
      Object.assign(fill, { w: fillW, h: ob.h, elev: ob.elev || 0, notes: 'Filler at the blind corner\'s face (helper rule)' });
      fill.outset = r3((ob.outset || 0) + ob.d + (ft ? ft + (typeof frontOff === 'function' ? frontOff(ob) : 0) : 0) - fill.d);
    }
  }
  return { plan: { c, nb, gone, fill, open, W, where: s.F.w, text: `${dcLen(nb.w)} ${nb.name || 'base'} and the dead corner can be a ${dcLen(W)} blind corner (${dcLen(open)} doors)` } };
}
// Puts a plan in: the blind corner takes the base's place, corner fillers in its way go, a filler goes on the other wall.
function dcApply(plan) {
  const i = S.cabinets.indexOf(plan.nb); if (i < 0) return false;
  S.cabinets.splice(i, 1, plan.c);
  plan.gone.filter(k => k !== plan.nb).forEach(k => { const j = S.cabinets.indexOf(k); if (j >= 0 && !k.autoOf) S.cabinets.splice(j, 1); });
  // Automatic panel pieces that followed the old base go with it.
  for (let j = S.cabinets.length - 1; j >= 0; j--) if (S.cabinets[j].autoOf === plan.nb.id) S.cabinets.splice(j, 1);
  if (plan.fill) S.cabinets.push(plan.fill);
  if (typeof ui !== 'undefined' && ui && ui.sel && ui.sel.id === plan.nb.id) ui.sel = { type: 'cab', id: plan.c.id };
  return true;
}

// Bid Reader import, LARKUL rules (before the corner fillers go in). Returns how many and the notes.
function bidBlindCorners(rooms, notes) {
  let n = 0;
  rooms.forEach(rm => withRoom(rm, () => {
    deadCorners().forEach(d => {
      if (!d.plan) return;
      d.plan.c.notes = d.plan.c.notes.replace('(helper rule, Undo to go back)', '(added on import; Layout › Blind corners in empty corners turns this off)');
      if (d.plan.fill) d.plan.fill.notes = 'Filler at the blind corner\'s face (added on import)';
      if (dcApply(d.plan)) { n++; if (notes) notes.push(`${d.where}: ${d.plan.text}, made it one`); }
    });
  }));
  return n;
}
