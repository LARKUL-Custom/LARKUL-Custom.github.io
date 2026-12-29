// Layout: snapping, placement without overlaps, automatic fillers and end panels, and wall resizing.
'use strict';

/* ---------- Settings ---------- */
const LAYOUT_DEFAULTS = { snapReach: 4, grid: 1, angleSnap: 45, autoFillers: false, fillerW: 1.5, fillerReach: 3, fillerFloor: false, autoPanels: false, panelReach: 1, autoLights: true, winOnly: false, fridgePanels: true, fitOpenings: true, fitMin: 9, fitMax: 36, blindCorners: true };
const LAYOUT_FIELDS = [
  { k: 'snapReach', label: 'Snap reach', type: 'len', note: 'Cabinets jump to walls, other cabinets and lined-up edges inside this distance.' },
  { k: 'grid', label: 'Wall grid', type: 'len', note: 'Wall ends and lengths round to this.' },
  { k: 'angleSnap', label: 'Wall angles snap to', type: 'selnum', options: [{ v: 90, l: '90° only' }, { v: 45, l: 'Every 45°' }, { v: 15, l: 'Every 15°' }], note: 'Hold Shift while drawing for any angle.' },
  { k: 'autoFillers', label: 'Automatic fillers', type: 'bool', note: 'A cabinet that ends at a wall stops short of it and gets a filler.' },
  { k: 'fillerW', label: 'Filler width', type: 'len' },
  { k: 'fillerReach', label: 'Fill gaps to a wall up to', type: 'len', note: 'Any gap to a wall this size or smaller is filled.' },
  { k: 'fillerFloor', label: 'Base and tall fillers to the floor', type: 'bool', note: 'Off: a filler beside a cabinet with a toe kick stops at the toe, and the toe kick runs on under it to the wall. A cabinet\'s Ends can set each end its own way.' },
  { k: 'autoPanels', label: 'Automatic end panels', type: 'bool', note: 'Any cabinet end that shows gets an applied end panel: one with nothing next to it, the part of a deeper cabinet that sticks out past its neighbour, and the sides above and below a floating shelf or a shorter cabinet.' },
  { k: 'autoLights', label: 'Automatic ceiling lights', type: 'bool', note: 'A closed-in room with no ceiling lights drawn gets recessed pucks in Realistic, shown dashed in the plan. Placing any ceiling light turns them off.' },
  { k: 'fridgePanels', label: 'Automatic fridge panels', type: 'bool', note: 'A fridge with no wall or tall cabinet beside it gets a full-height panel on each open side, floor to the top of the cabinet over it. Cabinets butted against it slide over to make room. Delete a panel to leave that side bare; turning this off takes them all out.' },
  { k: 'panelReach', label: 'Counts as next to something within', type: 'len' },
  { k: 'panelItems', label: 'Panels as separate pieces', type: 'bool', note: 'Each automatic end panel is its own panel in the room that you can pick, move and size. It follows its cabinet until you change it; after that it stays where you put it. Delete one to leave that end bare.' },
  { k: 'blindCorners', label: 'Blind corners in empty corners', type: 'bool', note: 'Jobs from Bid Reader (LARKUL rules): a dead corner becomes a blind corner base when the plain base beside it plus the empty corner makes one with 12" to 24" of doors, and the other run stops 1/2" to 6" past its face (that gap gets a filler). Off, the corner filler goes in as before. For corners you draw, see the Helper tab.' },
  { k: 'fitOpenings', label: 'Fit new cabinets to openings', type: 'bool', note: 'A cabinet dropped into a gap takes the width of the gap when it is inside the range below. It grows only between two cabinets; against a wall it only shrinks to fit.' },
  { k: 'fitMin', label: 'Narrowest fitted width', type: 'len' },
  { k: 'fitMax', label: 'Widest fitted width', type: 'len', note: 'Wider or narrower gaps keep the cabinet at its library size.' },
];
// 0.61.3 (Ayden 2026-11-23: "i want the automatic panels to be placed not just on the cabinet, that way i can adjust when i
// need to"): with Layout › Panels as separate pieces on (new jobs), each automatic end panel is a panel piece of its own in
// the room (a Support Panel, c.autoOf = its cabinet, c.autoEnd = L/R). It follows its cabinet while untouched; once moved
// or resized it is yours (the cabinet's end turns to Never so no second panel comes); deleted, that end stays bare.
// Only plain rectangular panels become pieces; one notched round a shelf or stepped past a neighbour stays on the cabinet.
function panelItemSync() {
  const on = lay().autoPanels && lay().panelItems, lib = typeof libItem === 'function' && libItem('made-panel');
  (S.rooms || []).forEach(r => {
    const sig = k => [k.wall, k.side, k.off, k.w, k.h, k.d, k.elev, k.outset || 0].map(v => typeof v === 'number' ? r3(v) : v).join('|');
    const byId = id => r.cabinets.find(k => k.id === id);
    // Deleted by hand: that end stays bare. Moved or resized by hand: the piece is yours.
    r.cabinets.forEach(c => { if (!c.pItems) return; Object.keys(c.pItems).forEach(e => { if (!byId(c.pItems[e])) { c['panel' + e] = 'off'; delete c.pItems[e]; } }); if (!Object.keys(c.pItems).length) delete c.pItems; });
    r.cabinets.forEach(k => {
      if (!k.autoOf) return;
      const c = byId(k.autoOf);
      if (c && k.autoSig && sig(k) !== k.autoSig) { c['panel' + k.autoEnd] = 'off'; if (c.pItems) { delete c.pItems[k.autoEnd]; if (!Object.keys(c.pItems).length) delete c.pItems; } delete k.autoOf; delete k.autoEnd; delete k.autoSig; }
    });
    // What the automatic panels would be, worked out with the pieces left out.
    const want = new Map(), all = r.cabinets;
    if (on && lib) {
      r.cabinets = all.filter(k => !k.autoOf);
      try { withRoom(r, () => r.cabinets.forEach(c => { if (noAutoEnds(c) || !c.wall) return; ['L', 'R'].forEach(e => { const d = panelItemWant(c, e); if (d) want.set(c.id + ':' + e, { c, e, d }); }); })); }
      finally { r.cabinets = all; }
    }
    const keep = new Set();
    want.forEach(({ c, e, d }, key) => {
      let k = c.pItems && c.pItems[e] && byId(c.pItems[e]);
      if (!k || k.autoOf !== c.id) {
        k = withRoom(r, () => newCab(S, lib, d.wall, d.side, d.off));
        Object.assign(k, { name: c.cat === 'Wall' ? 'Wall End Panel' : c.cat === 'Tall' ? 'Tall End Panel' : 'Base End Panel', cat: c.cat, autoOf: c.id, autoEnd: e, num: null });
        r.cabinets.push(k); c.pItems = { ...(c.pItems || {}), [e]: k.id };
      }
      Object.assign(k, d); k.autoSig = sig(k); keep.add(k.id);
    });
    r.cabinets = r.cabinets.filter(k => {
      if (!k.autoOf || keep.has(k.id)) return true;
      const c = byId(k.autoOf); if (c && c.pItems) { delete c.pItems[k.autoEnd]; if (!Object.keys(c.pItems).length) delete c.pItems; }
      return false;
    });
  });
}
// The panel piece for one end of a cabinet, or null when it has none or it isn't a plain rectangle.
function panelItemWant(c, end) {
  const pcs = panelPieces(c, end); if (!pcs || pcs.length !== 1) return null;
  const pc = pcs[0], d0 = pc.steps[0].d0; if (pc.steps.some(q => Math.abs(q.d0 - d0) > 1e-6)) return null;
  const t = panelThick(c), ps = panelFor(c), D = endDepth(c, end) + ps.frontOverhang, dir = (end === 'L') === (c.side === 1) ? -1 : 1;
  return { wall: c.wall, side: c.side, off: r3(dir < 0 ? c.off - t : c.off + c.w), w: r3(t), h: r3(pc.z1 - pc.z0), elev: r3((c.elev || 0) + pc.z0), outset: r3((c.outset || 0) + d0), d: r3(D - d0) };
}
// 0.64.258 (Ayden 2026-12-07: "auto panels go into the cabinet next to it", "is it possible to just shrink the cabinet?"):
// an end that shows only above or below the cabinet butted against it (a 15" upper beside a shorter 24" fridge upper, a tall
// beside a base) got a panel standing in that cabinet's space. Now the cabinet that carries the panel gets narrower by the
// panel's thickness at that end, so the panel fits in the cabinet's own spot and nothing else moves; the panel then runs the
// end's full height (0.63.84 gap rule). c.pnShrink[end] = { t, w, off } remembers it: when the cabinet in the way goes, or
// the panel is turned off, the cabinet grows back. Resized or moved by hand since, it is yours and stays as it is.
// A strip in front of a shallower neighbour (LARKUL 9.9) is clear of it and changes nothing. Runs before panelItemSync.
// 0.64.267 (Ayden 2026-12-07: "shrunk my hood cabinet instead of the two cabinets on each side", "the cabinets with the
// panels need to shrink"): a hood is never made narrower. When a hood's end is the one blocked (a tall hood reaching past the
// uppers beside it), the upper beside it shrinks instead. Pairs are worked out before anything changes, so the order the
// cabinets were drawn in no longer decides which one shrinks. A hood this shrank before grows back when the job opens.
const noShrink = c => !!hoodKind(c);
const facingEnd = (k, dir) => (dir < 0) === (k.side === 1) ? 'R' : 'L'; // k's end that faces a cabinet on its dir side
function panelRoomSync() {
  let n = 0;
  (S.rooms || []).forEach(r => {
    const all = r.cabinets; r.cabinets = all.filter(k => !k.autoOf);
    try {
      withRoom(r, () => {
        const dirOf = (c, end) => (end === 'L') === (c.side === 1) ? -1 : 1;
        const recs = c => Object.values(c.pnShrink || {}).forEach(v => { v.w = c.w; v.off = c.off; });
        const can = c => lay().autoPanels && !noAutoEnds(c);
        // Is there a panel between c's end and the cabinet beside it that runs into one of them?
        const clash = (c, end) => {
          if (can(c) && !noShrink(c) && panelBlocker(c, end)) return true;
          const d = dirOf(c, end);
          return r.cabinets.some(k => k !== c && can(k) && panelBlocker(k, facingEnd(k, -d)) === c);
        };
        // 1. Shrunk ends that no longer need it (or a hood) grow back.
        r.cabinets.forEach(c => ['L', 'R'].forEach(end => {
          const sh = c.pnShrink && c.pnShrink[end]; if (!sh) return;
          const drop = () => { delete c.pnShrink[end]; if (!Object.keys(c.pnShrink).length) delete c.pnShrink; };
          if (Math.abs(c.w - sh.w) > 0.001 || Math.abs(c.off - sh.off) > 0.001) { drop(); return; } // changed by hand
          const w0 = c.w, o0 = c.off, dir = dirOf(c, end);
          c.w = r3(c.w + sh.t); if (dir < 0) c.off = r3(c.off - sh.t);
          if (conflictsStrict(c) || (!noShrink(c) && clash(c, end))) { c.w = w0; c.off = o0; return; }
          drop(); recs(c); n++;
        }));
        // 0.64.380 (Ayden 2026-12-13: "the panel's own cabinet shrinks, even if you sized it yourself. probably remove this
        // one"): nothing is made narrower for a panel any more. A panel blocked by the cabinet beside it runs only where the end
        // shows (0.63.84 gap rule); cabinets this shrank before grow back (step 1) to the size they were drawn.
      });
    } finally { r.cabinets = all; }
  });
  return n;
}
// The cabinet butted against this end (closer than the panel's thickness) that cuts its panel short, with its box reaching
// back into the panel's depth, so the panel would stand in its spot in plan: or null.
function panelBlocker(c, end) {
  if (panelMode(c, end) === 'off') return null;
  const pcs = panelPieces(c, end); if (!pcs) return null;
  const dir = (end === 'L') === (c.side === 1) ? -1 : 1, t = panelThick(c), back = c.outset || 0;
  const front = back + endDepth(c, end) + panelFor(c).frontOverhang;
  const bands = pcs.flatMap(pc => pc.steps.map(q => ({ b0: back + q.d0 })));
  return S.cabinets.find(k => {
    if (k === c || k.autoOf || k.made || k.moz || k.wall !== c.wall || k.side !== c.side) return false;
    if (typeof isFloatShelf === 'function' && isFloatShelf(k)) return false;
    const gap = dir < 0 ? c.off - (k.off + k.w) : k.off - (c.off + c.w);
    if (gap < -0.01 || gap > t - 0.01) return false;
    // Beside this end (an upper over a base's open end is not), so it covers part of it and the panel stops at it.
    if (!vOverlap(k, c)) return false;
    const k0 = k.outset || 0, k1 = k0 + k.d;
    // Its box reaches into the panel's depth: a shallower neighbour with the strip in front of it is clear.
    return bands.some(bd => Math.min(k1, front) - Math.max(k0, bd.b0) > 0.01);
  }) || null;
}
// 0.63.38 (Ayden 2026-11-24: "panels cant get more panels by the auto panel system, same thing with fillers"): a product
// that is itself a panel, filler or leg never gets an automatic end panel or filler, and its ends have no Auto pick.
// Shop-made and Mozaik products (end panels, panel fronts, fillers), the automatic panel pieces, anything classed
// Fillers and Trim, and anything named as a panel, filler, scribe or leg.
const NO_ENDS_RE = /\b(?:filler|scribe|legs?|levelers?)\b|\bpanel\b/i;
function noAutoEnds(c) {
  if (!c || c.made || c.moz || c.autoOf) return true;
  return trimPiece(c);
}
// A filler, panel, scribe or leg standing in a run (by its library group or its name), not a cabinet with fronts.
function trimPiece(c) {
  const l = c.libId && typeof libItem === 'function' && libItem(c.libId);
  if (l && typeof libGroup === 'function' && libGroup(l) === 'filler') return true;
  const n = String(c.name || '');
  return NO_ENDS_RE.test(n) && !/\bvanity\b|\bon legs\b/i.test(n);
}
function lay() { return { ...LAYOUT_DEFAULTS, ...((S && S.job && S.job.layout) || {}) }; }
// Runs fn in the room that holds cabinet c, so neighbors are looked up in the right room.
function inRoomOf(c, fn) {
  if (!c || !c.wall || wall(c.wall)) return fn();
  const r = S.rooms.find(x => x.cabinets.includes(c));
  return r ? withRoom(r, fn) : fn();
}

/* ---------- Footprints ---------- */
// Point p in a wall's frame: a runs along the wall from its start, b goes out from the wall's centerline on side s.
function wallFrame(w, s) {
  const g = wg(w);
  return p => ({ a: (p.x - w.x1) * g.u.x + (p.y - w.y1) * g.u.y, b: s * ((p.x - w.x1) * g.n.x + (p.y - w.y1) * g.n.y) });
}
// 0.64.360: a wall's outline, its ends mitered where it meets another wall (wallEndCut, build.js).
function wallPoly(w) { const g = wg(w), h = w.thick / 2, cs = wallEndCut(w, 'S'), ce = wallEndCut(w, 'E'); return [wallPt(w, g, 1, cs.lo, -h), wallPt(w, g, 1, ce.lo, -h), wallPt(w, g, 1, ce.hi, h), wallPt(w, g, 1, cs.hi, h)]; }
// Applied panels set to "Always" (or an older yes) take room; automatic ones only show where there is room.
// 0.63.20 (Ayden 2026-11-24: "turning off the automatic panels doesnt remove them from the job"): an end panel or filler
// that came in with a Mozaik job is set to Always on its cabinet, but it is still one the program put there, so the
// Panels / Fillers switches take it out and bring it back. One you set on that end yourself (Ends pick, endHand) stays.
// Bid Reader jobs keep theirs: there the bid decides (bidDraw).
const mozDrawn = (c, end) => !!c.fromMozaik && !(S.job && S.job.bidDraw) && !(c.endHand && c.endHand[end]);
const panelMode = (c, end) => { const m = c['panel' + end] || ((end === 'L' ? c.appliedL : c.appliedR) ? 'on' : ''); return m === 'on' && mozDrawn(c, end) && !lay().autoPanels ? 'off' : m; };
const fillMode = (c, end) => { const m = c['fill' + end] || ''; return m === 'on' && mozDrawn(c, end) && !lay().autoFillers ? 'off' : m; };
// Everything that blocks a cabinet of this height and depth on one side of a wall, as spans along the wall.
function obstacles(wallId, side, spec, excludeId) {
  const w = wall(wallId); if (!w) return [];
  const F = wallFrame(w, side), f = w.thick / 2 + (spec.outset || 0), b0 = f, b1 = f + spec.d, out = [];
  // 0.58.27: plain loop instead of four map() calls; this runs for every cabinet in the room on every neighbor check.
  // 0.64.202 (Covered Bridge bay, Ayden 2026-12-04 "things that are slightly wrong"): only the part of the piece inside
  // the cabinet's depth counts. A wall or cabinet at an angle (a 45 degree bay) used to block its whole length along this
  // wall, so a banquette tight in a bay corner read as running 2-1/4" into the wall beside it.
  const add = (poly, kind, id) => {
    let pts = [];
    for (let i = 0; i < poly.length; i++) pts.push(F(poly[i]));
    const clip = (P, keep, cut) => {
      const o = [];
      for (let i = 0; i < P.length; i++) {
        const p = P[i], q = P[(i + 1) % P.length], kp = keep(p), kq = keep(q);
        if (kp) o.push(p);
        if (kp !== kq) { const t = (cut - p.b) / (q.b - p.b); o.push({ a: p.a + t * (q.a - p.a), b: cut }); }
      }
      return o;
    };
    pts = clip(pts, p => p.b >= b0, b0); pts = clip(pts, p => p.b <= b1, b1);
    if (pts.length < 2) return;
    let al = Infinity, ah = -Infinity, bl = Infinity, bh = -Infinity;
    for (const p of pts) { if (p.a < al) al = p.a; if (p.a > ah) ah = p.a; if (p.b < bl) bl = p.b; if (p.b > bh) bh = p.b; }
    if (Math.min(bh, b1) - Math.max(bl, b0) > 0.01) out.push({ a0: al, a1: ah, kind, id });
  };
  S.walls.forEach(k => {
    // 0.63.5: a wall's stone or panel detail is part of it for what stands beside it (walldetail.js).
    const sl = k.id !== w.id && k.detail && typeof wdSlabPoly === 'function' ? wdSlabPoly(k, spec) : null;
    if (k.id !== w.id) { add(wallPoly(k), 'wall', k.id); if (sl) add(sl, 'wall', k.id); } capsOf(k).forEach(cp => add(capPoly(k, cp), 'wall', k.id)); });
  S.cabinets.forEach(k => {
    if (k.id === excludeId || !vOverlap(k, spec)) return;
    // 0.64.280 (Ayden 2026-12-07: "It is already against that side" with 21" of open wall, "moving to nearest free spot"
    // with nothing there): a cabinet's own automatic end panel pieces (Panels as separate pieces) stand at its ends and
    // follow it, so they are part of it, not something in its way. They read as a neighbour at 0" and pushed it away.
    if (excludeId && k.autoOf && k.autoOf === excludeId) return;
    // 0.63.84 (Ayden 2026-11-26: "cant actually dragndrop a panel into this 3/4 gap"): a panel put down by hand takes the
    // place of an automatic end panel piece standing there (the cabinet then needs none, so panelItemSync drops it).
    if (k.autoOf && spec.made === 'panel' && !spec.autoOf) return;
    // Pocket Doors (0.61.9) are fronts standing in front of other pieces: nothing is kept out of their space.
    if (k.made === 'pocketdoors') return;
    const p = cabPoly(k); if (!p) return;
    add(p, 'cab', k.id);
    panelPolys(k, true).forEach(pp => add(pp, 'cab', k.id));
  });
  // Doors, windows and appliances keep cabinets out of their space.
  if (typeof fixtObstacles === 'function') fixtObstacles(wallId, side, spec, excludeId, add, out);
  return out;
}
// Extra width a cabinet carries past its box at the low and high ends along the wall (panels set to Always).
function ownExtents(c, side) {
  const pt = panelThick(c), lo = side === 1 ? 'L' : 'R', hi = side === 1 ? 'R' : 'L';
  return [panelMode(c, lo) === 'on' ? pt : 0, panelMode(c, hi) === 'on' ? pt : 0];
}
// The room a wall keeps clear at this end (viewer's L / R) of a cabinet for its automatic filler: Layout's filler width, or 0.
// None when that end's filler is set to Never; none at a corner cabinet's corner end, which goes tight to the return wall
// (0.63.61); none for a piece that never gets a filler of its own (0.64.429, Ayden 2026-12-15: a BTH filler typed to
// Right opening 0 stopped 1 1/2" off the wall, "Another cabinet or wall is in the way": fillersOf gives a filler, panel or
// Mozaik product no filler, but placing still kept one's width clear for it). Every placing check asks this one.
function wallPad(c, end) {
  const ly = lay();
  if (!ly.autoFillers || !c || noAutoEnds(c) || c['fill' + end] === 'off' || cornerEnd(c, end)) return 0;
  return ly.fillerW;
}
// Offsets along the wall the cabinet's box may not start in, given what is already there.
// inner: viewer's ends (a Set of 'L' / 'R') covered by other cabinets moving with it (groupmove.js), so no filler there.
function blockedOffs(c, wallId, side, excludeId, inner) {
  // Pocket Doors go anywhere along the wall: they stand in front of what is there (pocketDoorsSync sets their outset).
  if (c && c.made === 'pocketdoors') return [];
  const [eLo, eHi] = ownExtents(c, side), out = [];
  const lo = side === 1 ? 'L' : 'R', hi = side === 1 ? 'R' : 'L', pad = (o, e) => o.kind === 'wall' && !(inner && inner.has(e)) ? wallPad(c, e) : 0;
  obstacles(wallId, side, c, excludeId).forEach(o => out.push([o.a0 - pad(o, hi) - c.w - eHi, o.a1 + pad(o, lo) + eLo]));
  return out;
}
// The free offset nearest to want, or null when the cabinet fits nowhere on that wall side.
function findFree(c, wallId, side, want, excludeId) {
  const w = wall(wallId); if (!w) return null;
  const L = wg(w).L, lo = 0, hi = L - c.w, bl = blockedOffs(c, wallId, side, excludeId), e = 0.005;
  if (hi < lo - e) return null;
  const ok = v => v >= lo - e && v <= hi + e && !bl.some(([x0, x1]) => v > x0 + e && v < x1 - e);
  const cands = [Math.max(lo, Math.min(hi, want)), lo, hi, ...bl.flatMap(([x0, x1]) => [x0, x1])].filter(ok);
  if (!cands.length) return null;
  return cands.reduce((b, v) => Math.abs(v - want) < Math.abs(b - want) ? v : b);
}
// Pulls an offset onto nearby edges: walls (less the filler), cabinet ends, and edges of cabinets above or below.
function snapOff(c, wallId, side, off, excludeId, px) {
  const reach = Math.max(lay().snapReach, 12 * (px || 0)), cands = [];
  blockedOffs(c, wallId, side, excludeId).forEach(([x0, x1]) => cands.push(x0, x1));
  S.cabinets.forEach(k => { if (k.id !== excludeId && k.wall === wallId && k.side === side) cands.push(k.off, k.off + k.w - c.w, k.off + k.w, k.off - c.w); });
  const w = wall(wallId); if (w) cands.push(0, wg(w).L - c.w);
  let best = reach, out = Math.round(off * 4) / 4;
  cands.forEach(v => { const d = Math.abs(v - off); if (d < best) { best = d; out = v; } });
  return out;
}
// The opening around spot t along a wall side, between two cabinets or walls (keeping a wall's filler clear).
// Returns { off, w } when its width is inside the fit range and differs from the cabinet's own, otherwise null.
function fitOpening(spec, wallId, side, t) {
  const ly = lay(); if (!ly.fitOpenings || spec.made === 'pocketdoors') return null;
  const obs = obstacles(wallId, side, spec, null), e = 0.01;
  if (obs.some(o => t > o.a0 + e && t < o.a1 - e)) return null;
  const left = obs.filter(o => o.a1 <= t + e).sort((a, b) => b.a1 - a.a1)[0], right = obs.filter(o => o.a0 >= t - e).sort((a, b) => a.a0 - b.a0)[0];
  if (!left || !right) return null;
  const lo = side === 1 ? 'L' : 'R', hi = side === 1 ? 'R' : 'L', pad = (o, e) => o.kind === 'wall' ? wallPad(spec, e) : 0;
  const off = left.a1 + pad(left, lo), w = Math.round((right.a0 - pad(right, hi) - off) * 1000) / 1000;
  if (w < ly.fitMin - e || w > ly.fitMax + e || Math.abs(w - spec.w) < e) return null;
  // It only grows to fill a gap between two cabinets; next to a wall it can shrink to fit but never grows.
  if (w > spec.w && (left.kind !== 'cab' || right.kind !== 'cab')) return null;
  return { off: Math.round(off * 1000) / 1000, w };
}
// True when this end (viewer's L or R) of a corner cabinet is the one that goes into the corner.
const cornerEnd = (c, end) => !!(c && c.corner && typeof isCorner === 'function' && isCorner(c) && cornerSide(c) === end);
// 0.63.61 (Ayden 2026-11-25: "corner cabinets need to attach to two walls"): a corner cabinet near either end of its wall
// is pulled into that corner, back on this wall and its corner end tight to the return wall, and its Left/Right switch
// turns to that end. Returns { off, cside } or null when neither end of the wall is close or the corner end is not a wall.
function cornerSnap(spec, w, side, want, excludeId, px) {
  if (!spec || !spec.corner || !isCorner(spec)) return null;
  const reach = Math.max(spec.w * 0.75, lay().snapReach, 12 * (px || 0)), L = wg(w).L;
  let best = null;
  [[0, side === 1 ? 'L' : 'R'], [L - spec.w, side === 1 ? 'R' : 'L']].forEach(([at, end]) => {
    const sp = { ...spec, corner: { ...spec.corner, side: end } }, off = findFree(sp, w.id, side, at, excludeId);
    if (off === null || Math.abs(off - want) > reach) return;
    // Only a real corner: the corner end must touch a wall (another cabinet in the way means it is not in the corner).
    const lowEnd = (end === 'L') === (side === 1), n = nearestAtNow({ ...sp, wall: w.id, side, off, id: excludeId }, lowEnd ? -1 : 1);
    if (!n || n.kind !== 'wall' || n.gap > 0.05) return;
    if (!best || Math.abs(off - want) < Math.abs(best.off - want)) best = { off: Math.round(off * 1000) / 1000, cside: end };
  });
  return best;
}
// 0.63.84 (Ayden 2026-11-26: "i cant drag and drop into areas where it could fit, for example i want to drop a 3/4 tall
// panel here"): a thin piece (an end panel, a filler strip, 1 1/2" or less) dropped on or near a narrow gap goes into it,
// against the side nearer the pointer. A gap a little too narrow still takes it (the rule: never block, flag the overlap).
// Returns { off, bad } or null when no such gap is near spot t.
function thinGapSpot(spec, wallId, side, t, px) {
  if (!spec || !(spec.w <= 1.5) || spec.made === 'pocketdoors') return null;
  const w = wall(wallId); if (!w) return null;
  const L = wg(w).L, e = 0.01, reach = Math.max(2, 12 * (px || 0));
  const obs = obstacles(wallId, side, spec, null).map(o => [Math.max(0, o.a0), Math.min(L, o.a1)]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
  // The open stretches between what stands on this wall side (walls count, so a gap at a wall's end is one too).
  const free = []; let x = 0;
  obs.forEach(([a, b]) => { if (a > x + e) free.push([x, a]); x = Math.max(x, b); });
  if (L > x + e) free.push([x, L]);
  let best = null;
  free.forEach(([a, b]) => {
    const gw = b - a; if (gw < spec.w - 0.25 || gw > 3) return;
    const d = t < a ? a - t : t > b ? t - b : 0; if (d > reach || (best && d >= best.d)) return;
    const off = gw <= spec.w + e ? a : (t - a <= b - t ? a : b - spec.w);
    best = { d, off: Math.round(off * 1000) / 1000, bad: gw < spec.w - e };
  });
  return best && { off: best.off, bad: best.bad };
}
// 0.63.84: a new piece dropped where it does not fit goes where it was dropped anyway, flagged as an overlap (Ayden 2026-11-24
// rule: never block an edit for overlaps), instead of jumping far down the wall or saying there is no room.
function dropOff(spec, wallId, side, want, off, px) {
  const reach = Math.max(lay().snapReach, 12 * (px || 0), spec.w / 2);
  if (off !== null && Math.abs(off - want) <= reach) return { off: Math.round(off * 1000) / 1000 };
  const w = wall(wallId); if (!w) return off === null ? null : { off };
  const L = wg(w).L; if (spec.w > L + 0.01) return null;
  return { off: Math.round(Math.max(0, Math.min(L - spec.w, want)) * 1000) / 1000, bad: true };
}
function hoodOverRange(spec, wallId, side, t, excludeId) {
  if (!hoodKind(spec)) return null;
  const rg = hoodRangeFor(wallId, side, t, spec.w, true);
  if (!rg) return null;
  const want = r3(rg.off + (rg.w - spec.w) / 2), L = wg(wall(wallId)).L;
  if (want < -0.01 || want + spec.w > L + 0.01) return null;
  // Only where it fits (an upper beside it would be run into): otherwise it snaps like any upper.
  const off = findFree(spec, wallId, side, want, excludeId);
  return off !== null && Math.abs(off - want) < 0.01 ? want : null;
}
function snapToWall(pt, spec, excludeId, delta, px) {
  let best = null;
  S.walls.forEach(w => {
    const r = segDist(pt, w);
    if (r.d > spec.d + w.thick / 2 + 30) return;
    if (!best || r.d < best.r.d) best = { w, r };
  });
  if (!best) return null;
  return snapAtWall(best.w, best.r, spec, excludeId, delta, px);
}
// The same, on a wall already chosen (r = { side, t }: the side of it and the spot along it), e.g. the wall face under
// the cursor in 3D (place3d.js).
function snapAtWall(w, r, spec, excludeId, delta, px) {
  // 0.64.280 (Ayden 2026-12-07): a hood dropped or dragged near a range or cooktop centres over it at its own width,
  // like a wall cabinet would line up, instead of being squeezed into the opening between the uppers beside it.
  const hd = hoodOverRange(spec, w.id, r.side, r.t, excludeId);
  if (hd !== null) return { wall: w.id, side: r.side, off: hd };
  // A new cabinet over an opening takes the opening's width.
  const thin = !excludeId && thinGapSpot(spec, w.id, r.side, r.t, px);
  if (thin) return { wall: w.id, side: r.side, off: thin.off, ...(thin.bad ? { bad: true } : {}) };
  const fit = !excludeId && fitOpening(spec, w.id, r.side, r.t);
  if (fit) return { wall: w.id, side: r.side, off: fit.off, w: fit.w };
  const raw = r.t - spec.w / 2 - (delta || 0), cs = cornerSnap(spec, w, r.side, raw, excludeId, px);
  if (cs) return { wall: w.id, side: r.side, off: cs.off, cside: cs.cside };
  const want = snapOff(spec, w.id, r.side, raw, excludeId, px);
  const off = findFree(spec, w.id, r.side, want, excludeId);
  if (!excludeId) { const d = dropOff(spec, w.id, r.side, want, off, px); return d && { wall: w.id, side: r.side, ...d }; }
  return off === null ? null : { wall: w.id, side: r.side, off: Math.round(off * 1000) / 1000 };
}
// 0.64.142 (Ayden 2026-12-01: "fillers and things dont really count to overlap since they are scribed"): fillers (and
// ceiling fillers), panels and the automatic panel pieces are cut to fit on site, so running into something is not an
// overlap for them, nor for what they run into. Placement (findFree, snapping) still keeps them apart as before.
const isScribe = c => !!c && (c.made === 'panel' || !!c.autoOf || (c.moz && typeof mozDef === 'function' && (mozDef(c.moz) || {}).group === 'filler'));
const scribeHit = (c, k) => isScribe(c) || (k.kind === 'cab' && isScribe(S.cabinets.find(x => x.id === k.id)));
// True when a cabinet's box runs into a wall or another cabinet (at its own spot, or at o), scribe pieces included: for
// placing things (sliding a run, auto panels, bid pieces), so nothing is put down over something else.
function conflictsStrict(c, o) {
  const wl = o ? o.wall : c.wall, sd = o ? o.side : c.side, off = o ? o.off : c.off;
  if (!wall(wl) || c.made === 'pocketdoors') return false;
  return obstacles(wl, sd, c, c.id).some(k => Math.min(k.a1, off + c.w) - Math.max(k.a0, off) > 0.01);
}
// The same for flagging an overlap (shown red, listed before it goes out): scribe pieces don't count.
function conflicts(c, o) {
  const wl = o ? o.wall : c.wall, sd = o ? o.side : c.side, off = o ? o.off : c.off;
  if (!wall(wl) || c.made === 'pocketdoors' || isScribe(c)) return false;
  return obstacles(wl, sd, c, c.id).some(k => Math.min(k.a1, off + c.w) - Math.max(k.a0, off) > 0.01 && !scribeHit(c, k));
}
// 0.62.4 (Ayden 2026-11-24: "I don't care if it overlaps as long as it tells me in some way so I can fix it before it
// gets sent out"): every piece in the job that runs into a wall, a cabinet or an appliance, room by room, each pair once.
// [{ room, c, what: 'the wall' | other piece's name }]. Shown red in the plan, on the item, and on Print, CNC and the quote.
const cabTag = c => (c.num ? '#' + c.num : LBL[c.id] || '');
function jobOverlaps() {
  const out = [], seen = new Set();
  (S.rooms || []).forEach(r => withRoom(r, () => S.cabinets.forEach(c => {
    if (!c.wall || !wall(c.wall) || c.made === 'pocketdoors') return;
    obstacles(c.wall, c.side, c, c.id).forEach(k => {
      if (Math.min(k.a1, c.off + c.w) - Math.max(k.a0, c.off) <= 0.01 || scribeHit(c, k)) return;
      const key = r.id + '|' + [c.id, k.kind + ':' + k.id].sort().join('|'), key2 = r.id + '|' + [k.id, 'cab:' + c.id].sort().join('|');
      if (seen.has(key) || seen.has(key2)) return; seen.add(key); seen.add(r.id + '|' + ['cab:' + c.id, k.id].sort().join('|'));
      const o = k.kind === 'cab' && S.cabinets.find(x => x.id === k.id), f = k.kind !== 'cab' && k.kind !== 'wall' && (S.fixtures || []).find(x => x.id === k.id);
      // An automatic end panel piece (0.61.3) stands where its cabinet's own panel is: that is the same panel, not an overlap.
      if (o && (o.autoOf === c.id || c.autoOf === o.id)) return;
      out.push({ room: r, c, what: k.kind === 'wall' ? 'a wall' : o ? `${o.name} ${cabTag(o)}`.trim() : f ? fixtName(f) : 'something' });
    });
  })));
  return out;
}
// The warning box listing them (empty when there are none).
function overlapsNote(list) {
  const hn = typeof helperNote === 'function' ? helperNote() : '';
  const L = list || jobOverlaps(); if (!L.length) return hn;
  const many = S.rooms.length > 1, show = L.slice(0, 8);
  return `<div class="warnbox ovl-note"><b>${L.length} overlap${L.length === 1 ? '' : 's'} to fix before this goes out:</b> ${show.map(o => esc(`${many ? o.room.name + ': ' : ''}${o.c.name} ${cabTag(o.c)} runs into ${o.what}`)).join('; ')}${L.length > show.length ? `; and ${L.length - show.length} more` : ''}. They show red in the plan.</div>${hn}`;
}
// Moves a cabinet to the nearest free spot on its wall side. Returns false when there is no room for it.
function settle(c) {
  const off = findFree(c, c.wall, c.side, c.off, c.id);
  if (off === null) return false;
  c.off = Math.round(off * 1000) / 1000; return true;
}

/* ---------- Fillers and automatic panels ---------- */
// The nearest thing past one end of a cabinet: { gap, kind } or null when nothing is that side of it on the wall.
// 0.58.27: while the screen is drawn the job does not change, so each cabinet's neighbor answer is kept and reused.
// A cabinet asks the same question many times (finished ends, panels, fillers, joints) and every ask walks the whole room.
// Kept per room (cabinet and wall lists) and per cabinet, and only while its place and size stay the same.
let nearMemo = null;
function nearWindow(fn) { if (nearMemo) return fn(); nearMemo = new WeakMap(); try { return fn(); } finally { nearMemo = null; } }
// This cabinet's answers kept for the drawing window (null outside one).
function nearSlot(c) {
  if (!nearMemo || !c || typeof c !== 'object' || !S.cabinets || !S.walls) return null;
  let a = nearMemo.get(S.cabinets); if (!a) nearMemo.set(S.cabinets, a = new WeakMap());
  let b = a.get(S.walls); if (!b) a.set(S.walls, b = new WeakMap());
  let m = b.get(c); if (!m) b.set(c, m = new Map());
  return m;
}
function nearestAt(c, dir) {
  if (!nearMemo || !c || typeof c !== 'object' || !S.cabinets || !S.walls) return nearestAtNow(c, dir);
  let a = nearMemo.get(S.cabinets); if (!a) nearMemo.set(S.cabinets, a = new WeakMap());
  let b = a.get(S.walls); if (!b) a.set(S.walls, b = new WeakMap());
  let m = b.get(c); if (!m) b.set(c, m = new Map());
  const k = [dir, c.id, c.wall, c.side, c.off, c.w, c.d, c.h, c.elev, c.outset].join('|');
  if (!m.has(k)) m.set(k, nearestAtNow(c, dir));
  const r = m.get(k); return r && { ...r };
}
function nearestAtNow(c, dir) {
  const lo = c.off, hi = c.off + c.w;
  let best = null;
  obstacles(c.wall, c.side, c, c.id).forEach(o => {
    if (Math.min(o.a1, hi) - Math.max(o.a0, lo) > 0.01) return;
    const gap = dir < 0 ? lo - o.a1 : o.a0 - hi;
    if (gap > -0.01 && (!best || gap < best.gap)) best = { gap: Math.max(0, gap), kind: o.kind, id: o.id };
  });
  return best;
}
// A Mozaik filler placed beside a cabinet starts at the same outset as that cabinet's doors:
// its face (the product's front) lines up with the door faces. Corner fillers and ceiling trim keep their own spot.
// Returns the outset to use, or null when there is no cabinet touching either end.
// 0.64.380: Settings › Product rules › Fillers (fillerFlush) can turn it off, for the shop or one job.
function fillerFlushOutset(c) {
  if (typeof ruleOn === 'function' && !ruleOn('fillerFlush')) return null;
  const d = c && c.moz && typeof mozDef === 'function' && mozDef(c.moz);
  if (!d || d.group !== 'filler' || /corner|ceiling/.test(c.moz) || !c.wall) return null;
  return inRoomOf(c, () => {
    if (!wall(c.wall)) return null;
    let best = null;
    obstacles(c.wall, c.side, { ...c, outset: 0, d: 999 }, c.id).forEach(o => {
      if (o.kind !== 'cab') return;
      // 0.64.241 (Ayden 2026-12-04, Covered Bridge pantry: "bad base corner"): only a cabinet on the filler's own run sets
      // its face. A blind corner on the other wall of the corner (24" deep) stood the filler 6" proud of the 18" run.
      const nb = cab(o.id); if (!nb || nb.moz || nb.wall !== c.wall) return;
      const gap = Math.min(Math.abs(o.a0 - (c.off + c.w)), Math.abs(c.off - o.a1));
      if (gap > 1 + 0.01 || (best && gap >= best.gap)) return;
      best = { gap, nb };
    });
    // 0.63.95 (Ayden 2026-11-26: the filler went in at the wall beside the dishwasher): beside an appliance it lines up
    // with the door faces of the nearest cabinet on the same run.
    if (!best && obstacles(c.wall, c.side, { ...c, outset: 0, d: 999 }, c.id).some(o => o.kind === 'fx' && Math.min(Math.abs(o.a0 - (c.off + c.w)), Math.abs(c.off - o.a1)) <= 1.01)) {
      const mid = c.off + c.w / 2;
      S.cabinets.forEach(k => {
        if (k === c || k.wall !== c.wall || k.side !== c.side || k.moz || k.made || k.autoOf || !vOverlap(k, c)) return;
        const gap = Math.abs(k.off + k.w / 2 - mid);
        if (!best || gap < best.gap) best = { gap, nb: k };
      });
    }
    if (!best) return null;
    const nb = best.nb, fr = computeFronts(nb).find(f => f.type !== 'open');
    const ft = fr ? ((mat(frontStyle(nb, fr).ds.mat) || {}).thick || 0.75) : 0;
    return Math.round(((nb.outset || 0) + nb.d + (ft ? ft + frontOff(nb) : 0) - c.d) * 1000) / 1000;
  });
}
// 0.63.95 (Ayden 2026-11-26: "filler isnt being placed right, it needs to go from the dishwasher to the cabinet on the
// other wall to form like a fake connection or seamless look"): a Mozaik filler put in a narrow gap (6" or less, at its own
// front) stretches across it, and where the gap ends at a cabinet on the other wall of a corner it runs to that cabinet's
// door face, so the two runs meet. Returns { off, w } or null when it is not in such a gap.
const FILLER_GAP_MAX = 6;
function fillerGapFit(c) {
  const d = c && c.moz && typeof mozDef === 'function' && mozDef(c.moz);
  if (!d || d.group !== 'filler' || /corner|ceiling/.test(c.moz) || !c.wall) return null;
  return inRoomOf(c, () => {
    const w = wall(c.wall); if (!w) return null;
    const L = wg(w).L, F = wallFrame(w, c.side), e = 0.01, b0 = w.thick / 2 + (c.outset || 0), b1 = b0 + c.d;
    const spans = obstacles(c.wall, c.side, c, c.id).map(o => {
      const k = o.kind === 'cab' && cab(o.id);
      // A cabinet on another wall: its doors count too (the box alone stops short of the face the filler meets).
      if (k && k.wall !== c.wall) {
        const p = cabPoly({ ...k, d: faceOut(k) - (k.outset || 0) }); if (p) {
          const q = p.map(F), bl = Math.min(...q.map(v => v.b)), bh = Math.max(...q.map(v => v.b));
          if (Math.min(bh, b1) - Math.max(bl, b0) > e) return [Math.min(...q.map(v => v.a)), Math.max(...q.map(v => v.a))];
        }
      }
      return [o.a0, o.a1];
    }).map(([a, b]) => [Math.max(0, a), Math.min(L, b)]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
    const free = []; let x = 0;
    spans.forEach(([a, b]) => { if (a > x + e) free.push([x, a]); x = Math.max(x, b); });
    if (L > x + e) free.push([x, L]);
    const mid = c.off + c.w / 2, g = free.find(([a, b]) => mid >= a - e && mid <= b + e);
    if (!g || g[1] - g[0] > FILLER_GAP_MAX + e || g[1] - g[0] < 0.125) return null;
    const off = r3(g[0]), fw = r3(g[1] - g[0]);
    return Math.abs(off - c.off) < 0.001 && Math.abs(fw - c.w) < 0.001 ? null : { off, w: fw };
  });
}
// A Mozaik filler just put down or moved: flush with the doors beside it, then across the gap it stands in.
function fillerSettle(c) {
  const fo = fillerFlushOutset(c); if (fo !== null) { c.outset = fo; c.foAuto = fo; }
  const g = fillerGapFit(c); if (g) { c.off = g.off; c.w = g.w; }
}
// 0.64.196 (Ayden 2026-12-03, Covered Bridge: "gaps all over the scullery, i think its because he drew it as faceframe 1.5
// and nothing got adjusted correctly when i swapped it"): Mozaik fillers brought in from a bid had no outset, so they stood
// against the wall, 4" deep, and the cabinet sides beside them showed as a white gap at the front. A Mozaik filler with no
// outset of its own (none, or the one this last set) stays flush with the fronts beside it, and follows them when the
// construction changes (frameless 1/8" off the box, frameless inset flush with the box, face frame on the frame). An
// outset typed in by hand is kept. Runs on opening a job and after every change.
function fillerFrontSync() {
  (S.rooms || []).forEach(r => withRoom(r, () => r.cabinets.forEach(c => {
    if (!c.moz || (c.outset !== undefined && c.outset !== c.foAuto)) return;
    const fo = fillerFlushOutset(c); if (fo === null) return;
    if (c.outset !== fo) c.outset = fo;
    c.foAuto = fo;
  })));
}
// A Mozaik filler (not a corner filler or ceiling trim) with a frameless inset cabinet touching it on both ends on its run:
// it fills the space between their boxes, flush with them, so its face is its own width (Mozaik's notched fillers widen the
// face to 3" behind overlay doors to scribe to a wall; between inset boxes that would run into the cabinet beside it).
function fillerBetween(c) {
  const d = c && c.moz && typeof mozDef === 'function' && mozDef(c.moz);
  if (!d || d.group !== 'filler' || /corner|ceiling/.test(c.moz) || !c.wall) return false;
  const r = (S.rooms || []).find(x => x.cabinets.includes(c)), list = r ? r.cabinets : S.cabinets || [];
  const isFl = k => k.moz && (mozDef(k.moz) || {}).group === 'filler';
  const ins = k => typeof insetOn === 'function' && (r && typeof withRoom === 'function' ? withRoom(r, () => insetOn(k)) : insetOn(k));
  const touch = right => list.some(k => k !== c && !isFl(k) && !k.autoOf && k.w > 1.01 && ins(k) && k.wall === c.wall && k.side === c.side && vOverlap(k, c)
    && Math.abs(right ? k.off - (c.off + c.w) : k.off + k.w - c.off) < 0.06);
  return touch(false) && touch(true);
}
// 0.64.564 (Ayden 2026-12-18, Covered Bridge scullery filler #424 between #412 and #414: "the corner filler goes too low,
// the toe skins would actually fit in there and make the corner, mitered 45"): a base filler to the floor (Mozaik BTF)
// standing in a run beside a cabinet with a toe skin stops at the toe, as Mozaik's toe-height filler (BTH) does, and the
// toe skins run on under it (toeEnds): straight through between cabinets in line, mitered where the run turns a corner.
// The toe height of the toe-skinned cabinets touching it on its run (the tallest), or 0 (it stays to the floor).
const FILLER_TOE_TOUCH = 0.5;
function fillerToeH(c) {
  if (!c || !c.moz || !/-btf-(left|right)$/.test(c.moz) || !c.wall || (+c.elev || 0) > 0.01 || typeof toeFrame !== 'function') return 0;
  const r = (S.rooms || []).find(x => x.cabinets.includes(c)), list = r ? r.cabinets : S.cabinets || [];
  const run = () => list.filter(k => k !== c && !k.autoOf && k.wall === c.wall && k.side === c.side && Math.abs((+k.elev || 0) - (+c.elev || 0)) < 0.5
    && (Math.abs(k.off - (c.off + c.w)) < FILLER_TOE_TOUCH || Math.abs(k.off + k.w - c.off) < FILLER_TOE_TOUCH) && toeFrame(k));
  const ks = r && typeof withRoom === 'function' && !S.cabinets.includes(c) ? withRoom(r, run) : run();
  return ks.reduce((m, k) => Math.max(m, +effParams(k).toeKickHeight || 0), 0);
}
// 0.63.89 (Ayden 2026-11-26: "our panels always line up with the doors at a default level, so almost always 7/8 so depth
// plus 7/8"): a panel's front reaches the cabinet's depth plus the panel fit's front overhang (7/8" by default). How far
// that is out from the wall for cabinet k, outset included.
const PANEL_FLUSH = 0.875;
function panelFlushOut(k) {
  let ov = PANEL_FLUSH;
  try { const v = +panelFor(k).frontOverhang; if (isFinite(v)) ov = v; } catch (_) {}
  return (k.outset || 0) + k.d + ov;
}
// A standing panel (Base, Wall or Tall End Panel, Support Panel) placed against a cabinet takes that cabinet's depth plus
// the overhang, so its front lines up with the doors. Returns the depth to use, or null with no cabinet within 1".
function panelFlushDepth(c) {
  if (!c || c.made !== 'panel' || c.autoOf || !c.wall) return null;
  return inRoomOf(c, () => {
    if (!wall(c.wall)) return null;
    let best = null;
    obstacles(c.wall, c.side, { ...c, outset: 0, d: 999 }, c.id).forEach(o => {
      if (o.kind !== 'cab') return;
      const nb = cab(o.id); if (!nb || nb.made || nb.moz || nb.autoOf || (typeof isFloatShelf === 'function' && isFloatShelf(nb))) return;
      const gap = Math.min(Math.abs(o.a0 - (c.off + c.w)), Math.abs(c.off - o.a1));
      if (gap > 1 + 0.01 || (best && gap >= best.gap)) return;
      best = { gap, nb };
    });
    return best ? r3(panelFlushOut(best.nb) - (c.outset || 0)) : null;
  });
}
// 0.64.196: a standing end panel placed flush with a cabinet beside it follows that cabinet's panel depth when the
// construction changes (7/8" past the box frameless, flush with the side on frameless inset). One sized by hand to
// anything else is kept. Runs on opening a job and after every change.
function panelDepthSync() {
  (S.rooms || []).forEach(r => withRoom(r, () => r.cabinets.forEach(c => {
    if (c.made !== 'panel' || c.autoOf || c.autoFridge) return;
    const pd = panelFlushDepth(c); if (pd === null || Math.abs(pd - c.d) < 0.001) return;
    const was = Math.abs(pd + PANEL_FLUSH - c.d) < 0.01; // a frameless panel next to a cabinet now inset (back: pdAuto)
    if (was || (c.pdAuto !== undefined && Math.abs(c.pdAuto - c.d) < 0.001)) { c.d = pd; c.pdAuto = pd; }
  })));
}
// 0.64.529 (Ayden 2026-12-17, Covered Bridge scullery: the appliance garage's end showed under the upper's end panel, "same
// idea for panels"): an end panel placed by hand at the end of a cabinet that has cabinets stacked on or under it (stackAt:
// same end lined up, same depth) runs the whole stack as ONE piece, like the automatic panels (0.64.238) and the fillers
// (fillerJoin). The stack stops at a cabinet whose end already has a placed panel of its own, and the panel only joins
// when the whole stack fits its sheet. It follows the stack while untouched: pj0 is its own size, pjAuto the size it was
// given; sized or moved up/down by hand it stays as set; Keep apart on the cabinet's end (joinOff) or pjOff stops it.
const isPlacedEndPanel = P => !!(P && P.made === 'panel' && !P.autoOf && !P.autoFridge && P.wall && P.w <= 1.6);
function placedPanelSpan(P) {
  const base = P.pj0 || { elev: P.elev, h: P.h }; if (P.pjOff) return base;
  return inRoomOf(P, () => {
    if (!wall(P.wall)) return base;
    const sd = P.side || 1, b0 = base.elev, b1 = base.elev + base.h;
    let K = null, end = null;
    (S.cabinets || []).forEach(k => {
      if (K || k === P || k.autoOf || noAutoEnds(k) || k.wall !== P.wall || (k.side || 1) !== sd || Math.abs((k.outset || 0) - (P.outset || 0)) > 0.1) return;
      const low = Math.abs(P.off + P.w - k.off) < 0.05, high = Math.abs(k.off + k.w - P.off) < 0.05; if (!low && !high) return;
      // It is this cabinet's end panel: it covers the cabinet's end from its panel bottom to its top.
      if (b0 > k.elev + Math.max(0, panelZ0(k)) + 0.5 || b1 < k.elev + k.h - 0.5) return;
      K = k; end = low === (sd === 1) ? 'L' : 'R';
    });
    if (!K) return base;
    const own = k => (S.cabinets || []).some(x => x !== P && isPlacedEndPanel(x) && x.wall === P.wall && (x.side || 1) === sd && Math.abs(x.off - P.off) < 0.05 && x.elev < k.elev + k.h - 0.5 && x.elev + x.h > k.elev + 0.5);
    let lo = K, hi = K; const seen = new Set([K]);
    for (let b = stackAt(lo, end, false); b && !seen.has(b) && !own(b); b = stackAt(lo, end, false)) { seen.add(b); lo = b; }
    for (let b = stackAt(hi, end, true); b && !seen.has(b) && !own(b); b = stackAt(hi, end, true)) { seen.add(b); hi = b; }
    if (lo === K && hi === K) return base;
    const z0 = lo === K ? b0 : lo.elev + panelZ0(lo), z1 = hi === K ? b1 : hi.elev + hi.h;
    let maxL = 96; try { maxL = stackMaxLen(K); } catch (_) {}
    return z1 - z0 > maxL + 0.01 ? base : { elev: r3(z0), h: r3(z1 - z0) };
  });
}
function panelStackSync() {
  const eq = (a, b) => Math.abs(a.elev - b.elev) < 0.001 && Math.abs(a.h - b.h) < 0.001;
  (S.rooms || []).forEach(r => withRoom(r, () => r.cabinets.forEach(P => {
    if (!isPlacedEndPanel(P)) return;
    if (P.pjAuto && !eq(P, P.pjAuto)) { delete P.pjAuto; delete P.pj0; } // sized or moved by hand: kept as set
    const sp = placedPanelSpan(P);
    if (eq(P, sp)) { if (P.pj0 && eq(P.pj0, sp)) { delete P.pj0; delete P.pjAuto; } return; }
    if (!P.pj0) P.pj0 = { elev: P.elev, h: P.h };
    P.elev = sp.elev; P.h = sp.h; P.pjAuto = { elev: sp.elev, h: sp.h };
    if (eq(P.pj0, sp)) { delete P.pj0; delete P.pjAuto; }
  })));
}
// 0.64.484 (Ayden 2026-12-16: "we use an L shaped piece identical system to our fillers where we have the filler and
// return"): a filler is an L, the face board flush with the fronts and a return behind it. The return runs this far back
// from the face board. Cmold is the same L laid on the cabinet tops (build.js moldLRet): one number for both.
const FILLER_RET = 3;
// Fillers between a cabinet and a wall, by the viewer's end: [{ end, gap, a0, a1, h, carried }].
// 0.64.529 (Ayden 2026-12-17, Covered Bridge scullery: "the filler on this wall cabinet could have been one filler all the
// way down and cover the appliance garage filler as well"): cabinets stacked one on the other (stackAt: same end lined up,
// same depth) with the same filler at that end get ONE filler up the whole stack, like their end panels (0.64.238). The
// bottom one's filler runs up (h = its height from the cabinet's bottom); the ones above keep theirs in the list for
// where things end (tops, molding, dimensions) but marked carried (the id of the cabinet that makes it), and
// fillersMade() leaves them out of the parts, drawings, price and counts. A stack too tall for the filler's sheet starts a
// new filler where it no longer fits. Keep apart: the cabinet's end set apart (joinOff).
function fillersOf(c) {
  const own = fillersBase(c); if (!own.length) return own;
  return own.map(fl => fillerJoin(c, fl));
}
const fillersMade = c => fillersOf(c).filter(f => !f.carried);
// This end of the cabinet stays apart from cabinets stacked on or under it (no shared filler or end panel).
const joinOff = (c, end) => !!(c && c.endApart && c.endApart[end]);
function fillerJoin(c, fl) {
  const same = k => { if (!k) return null; const f = fillersBase(k).find(x => x.end === fl.end); return f && Math.abs(f.a0 - fl.a0) < 0.05 && Math.abs(f.a1 - fl.a1) < 0.05 && f.wallId === fl.wallId ? f : null; };
  const nx = (k, up) => { const b = stackAt(k, fl.end, up); return b && !joinOff(b, fl.end) && same(b) ? b : null; };
  if (joinOff(c, fl.end)) return { ...fl, h: c.h };
  // Down to the bottom of the stack whose fillers line up, then up from there in sheet-long pieces.
  let root = c; const seen = new Set([c]);
  for (let b = nx(root, false); b && !seen.has(b); b = nx(root, false)) { seen.add(b); root = b; }
  if (root === c && !nx(c, true)) return { ...fl, h: c.h };
  let maxL = 96; try { maxL = typeof sheetMaxLen === 'function' ? sheetMaxLen(mat(fillerMat(root))) : 96; } catch (_) {}
  let head = root; const up = new Set();
  for (let k = root; k && !up.has(k); k = nx(k, true)) {
    up.add(k);
    if (k !== head && k.elev + k.h - head.elev > maxL + 0.01) head = k;
    if (k === c) {
      if (head !== c) return { ...fl, h: c.h, carried: head.id };
      let top = c.elev + c.h; const seen2 = new Set([c]);
      for (let b = nx(c, true); b && !seen2.has(b) && b.elev + b.h - c.elev <= maxL + 0.01; b = nx(b, true)) { seen2.add(b); top = b.elev + b.h; }
      return { ...fl, h: r3(top - c.elev) };
    }
  }
  return { ...fl, h: c.h };
}
// 0.64.737 (Ayden 2026-12-28: "the toe underneath doesnt also run under the fillers like it should, or have the fillers drop
// down to the floor since there isnt even a setting on the auto fillers or auto panels"): how a cabinet's filler or end panel
// at this end (viewer's L / R) meets the floor beside a toe kick: true = down to the floor, false = it stops at the toe and
// the toe kick runs on under it. The cabinet's own pick (Ends: Toe runs under / To the floor, c.endFloor) wins; else the
// job's Layout › Base and tall fillers to the floor for a filler, the panel fit's To the floor for an end panel.
// RULE (Ayden 2026-12-28: "one of those has to happen cause that weird gap before the toe and below the fillers is bad"):
// never a gap under a filler or end panel. A plain toe skin runs on under it; beside a toe that can't run on (arched,
// shaped, or no skin) it goes to the floor.
function endToFloor(c, end, kind) {
  const o = c && c.endFloor && c.endFloor[end];
  if (o === 'floor') return true; if (o === 'toe') return !toeRunsOn(c, true);
  return (kind === 'panel' ? !!panelFor(c).toFloor : !!lay().fillerFloor) || !toeRunsOn(c);
}
// Can this cabinet's toe skin run on past its ends (a plain straight skin)? arched: an arched skin counts too (picked by hand
// on the cabinet's Ends: its arch stays over the cabinet and its foot runs on under the filler).
function toeRunsOn(c, arched) {
  if (!c || !hasToe(c)) return false;
  const p = effParams(c);
  return p.toeSkin !== 'off' && +p.toeKickHeight > 0 && (arched || !(typeof toeArchOf === 'function' && toeArchOf(c, p))) && !(typeof hasCabShape === 'function' && hasCabShape(c))
    && !(typeof angledCorner === 'function' && angledCorner(c)) && !c.moz && !c.made;
}
// The toe height a cabinet's filler at this end stops at (0: it runs to the floor, or there is no toe).
const fillerToe = (c, end) => c.cat === 'Wall' || !hasToe(c) || endToFloor(c, end, 'filler') ? 0 : +effParams(c).toeKickHeight || 0;
const fillerW16 = g => Math.max(0, Math.floor((g + 0.005) * 16) / 16);
function fillersBase(c) {
  if (noAutoEnds(c)) return []; // a panel, filler or Mozaik product is its own filler or trim
  const ly = lay(); if (!c.wall || (!ly.autoFillers && fillMode(c, 'L') !== 'on' && fillMode(c, 'R') !== 'on')) return [];
  return inRoomOf(c, () => {
    if (!wall(c.wall)) return [];
    const out = [];
    [-1, 1].forEach(dir => {
      const end = (dir < 0) === (c.side === 1) ? 'L' : 'R', mode = fillMode(c, end);
      const n = nearestAt(c, dir); if (!n || n.kind !== 'wall' || n.gap < 0.01 || mode === 'off') return;
      // Automatic fills small gaps; "Always" fills whatever gap there is, as when the cabinet was set a distance off the wall.
      if (mode !== 'on' && n.gap > Math.max(ly.fillerReach, ly.fillerW) + 0.01) return;
      const a0 = dir < 0 ? c.off - n.gap : c.off + c.w;
      // 0.64.737 (Ayden 2026-12-28: "it needs to round to the 1/16"): the filler is cut to a 1/16", rounded down so it never
      // runs into the wall (a gap within 0.005" under a 1/16 counts as that 1/16). a0..a1 stay the space to the wall, which
      // tops and molding run across; gap is the filler's width (box, drawings, cut list, price).
      out.push({ end, gap: fillerW16(n.gap), space: n.gap, a0, a1: a0 + n.gap, wallId: n.id });
    });
    return out;
  });
}
// Does this end of the cabinet get an applied panel? end is the viewer's L or R.
function hasPanel(c, end) { return !!panelPieces(c, end); }
// Is this end covered by the one panel of a cabinet it is stacked on (0.64.238)? Then it has no panel of its own but its
// fronts still stand off one (0.64.252: the upper's doors kept the 1/16 reveal while the panel ran up beside them).
function panelCarried(c, end) {
  const seen = new Set([c]);
  for (let b = stackAt(c, end, false); b && !seen.has(b); b = stackAt(b, end, false)) {
    seen.add(b); const pp = panelPieces(b, end); if (pp) return b.elev + pp[pp.length - 1].z1 > c.elev + 1;
  }
  return false;
}
// Where the panel at this end goes: null for none, else pieces [{ z0, z1, steps: [{ z0, z1, d0 }] }] in the cabinet's
// own terms: z up from its bottom, d0 how far from its back the panel starts (0 = full depth). A full end panel is one
// piece with one step at d0 0.
// 0.58.30: any part of an end that can be seen gets covered (Ayden 2026-11-19). A neighbour butted against the end covers
// it only over the height it shares and only out to its own front face (doors included). An upper deeper than the
// cabinets beside it gets a panel on the strip that sticks out; a floating shelf between two uppers leaves the sides above
// and below it showing, so each upper gets a panel notched around the shelf. Set to Never, nothing.
// 0.61.3: when this end's panel is a piece of its own in the room (panelItemSync), the piece is what is drawn (drawnPanels),
// but for everything else (cut list, CNC, price, molding returns, tops) the cabinet still has its panel, worked out with
// the automatic pieces left out of the room, so nothing changes but the drawing.
// Runs fn in the current room with its automatic end panel pieces left out.
function withoutPieces(fn) {
  const r = typeof curRoom === 'function' && curRoom(); if (!r || !r.cabinets.some(x => x.autoOf)) return fn();
  const all = r.cabinets; r.cabinets = all.filter(x => !x.autoOf);
  try { return withRoom(r, fn); } finally { r.cabinets = all; }
}
let panelDrawing = 0;
function drawnPanels(fn) { panelDrawing++; try { return fn(); } finally { panelDrawing--; } }
// 0.64.238 (Ayden 2026-12-04, Covered Bridge: "panels need to go the whole length not just the cabinet side ... so there is
// no seam and its one panel", "only for cabinets that are stacked on top of eachother"): where cabinets stand stacked
// (one sitting right on the other, the same end lined up, the same depth), the bottom one's end panel runs on up the
// whole stack as one piece and the ones on top get none at that end.
// any: also a cabinet set apart at that end (joinOff), to offer joining it again.
function stackAt(c, end, up, any) {
  if (!c || !c.wall || c.autoOf || noAutoEnds(c) || (!any && joinOff(c, end))) return null;
  const dir = (end === 'L') === ((c.side || 1) === 1) ? -1 : 1, at = k => dir < 0 ? k.off : k.off + k.w, top = c.elev + c.h;
  return (S.cabinets || []).find(k => k !== c && !k.autoOf && !noAutoEnds(k) && (any || !joinOff(k, end)) && k.wall === c.wall && (k.side || 1) === (c.side || 1)
    && Math.abs(at(k) - at(c)) < 0.3 && Math.abs((k.outset || 0) - (c.outset || 0)) < 0.1 && Math.abs(endDepth(k, end) - endDepth(c, end)) < 0.1
    && (up ? Math.abs(k.elev - top) < 0.3 : Math.abs(k.elev + k.h - c.elev) < 0.3)) || null;
}
// 0.64.252 (bug check 2026-12-05): a stack's one panel stops at what a sheet can cut. A 90" pantry with an 18" upper on
// it made one 108" panel (no warning, can't be cut from a 97" sheet); the cabinet that doesn't fit starts its own panel.
// A cabinet on top only gives up its panel when the one below really carries it up past it.
function stackMaxLen(c) {
  try { const m = typeof panelFor === 'function' ? mat(panelFor(c).mat) : null; return typeof sheetMaxLen === 'function' ? sheetMaxLen(m) : Math.max(12, ((m && m.sheetL) || 97) - 1); } catch (_) { return 96; }
}
// 0.64.734 (Ayden 2026-12-28, Covered Bridge kitchen upper #123: "the height should match the door at the top, so its
// like a .25 below the top of the cabinet"): an upper's end panel stops at the top of its doors, not at the top of the box,
// so the doors and the panel line up and the Cmold that sits down on the doors (moldDrop) sits on the panel too, instead of
// the panel standing up into it. Frameless overlay uppers with doors only: inset and face frame doors are inside the box
// edge, and a stack's panel stops at the doors of the cabinet at the top of the stack.
function panelPieces(c, end) { return panelTopToDoors(c, end, panelPiecesStack(c, end)); }
function panelDoorTop(k) {
  if (!k || k.cat !== 'Wall' || k.moz || k.made) return 0;
  if ((typeof insetOn === 'function' && insetOn(k)) || (typeof faceFrame === 'function' && faceFrame(k))) return 0;
  let fr = []; try { fr = (computeFronts(k) || []).filter(f => f.type !== 'open'); } catch (_) { fr = []; }
  const t = fr.reduce((a, f) => Math.max(a, isFinite(f.z1) ? f.z1 : -Infinity), -Infinity);
  if (!isFinite(t)) return 0;
  const d = k.h - t; return d > 0.01 && d <= 1 ? d : 0;
}
function panelTopToDoors(c, end, pcs) {
  if (!pcs || !pcs.length) return pcs;
  const last = pcs[pcs.length - 1], top = (c.elev || 0) + last.z1;
  // The cabinet whose top the panel reaches: c, or one stacked on it.
  let k = c; const seen = new Set([c]);
  while (k && Math.abs(k.elev + k.h - top) > 0.01) { const b = stackAt(k, end, true, true); if (!b || seen.has(b)) { k = null; break; } seen.add(b); k = b; }
  const d = k ? panelDoorTop(k) : 0; if (!d) return pcs;
  const z1 = r3(last.z1 - d);
  return pcs.map((pc, i) => i < pcs.length - 1 ? pc : { ...pc, z1, steps: pc.steps.map(q => Math.abs(q.z1 - last.z1) < 0.001 ? { ...q, z1 } : q) });
}
function panelPiecesStack(c, end) {
  const own = panelPiecesBase(c, end); if (!own) return own;
  // Down to the bottom of the stack of cabinets that each have a panel at this end.
  let root = c; const down = new Set([c]);
  for (let b = stackAt(root, end, false); b && !down.has(b) && panelPiecesBase(b, end); b = stackAt(root, end, false)) { down.add(b); root = b; }
  if (root === c && !stackAt(c, end, true)) return own;
  // Up from there: each cabinet joins the panel below it while that panel reaches its bottom and still fits a sheet.
  let head = null, out = null, open = false, mine = false; const seen = new Set();
  for (let k = root; k && !seen.has(k); k = stackAt(k, end, true)) {
    seen.add(k);
    const kp = k === c ? own : panelPiecesBase(k, end); if (!kp) break;
    const last = out && out[out.length - 1], z1 = head ? k.elev + k.h - head.elev : 0;
    if (open && z1 - last.z0 <= stackMaxLen(head) + 0.01) {
      const st = last.steps[last.steps.length - 1];
      if (st.d0 === 0) st.z1 = z1; else last.steps.push({ z0: last.z1, z1, d0: 0 });
      last.z1 = z1;
      if (k === c) return null;
      continue;
    }
    if (mine) break;
    head = k; out = kp.map(pc => ({ ...pc, steps: pc.steps.map(q => ({ ...q })) })); open = Math.abs(out[out.length - 1].z1 - k.h) <= 0.01;
    if (k === c) mine = true;
  }
  return mine ? out : own;
}
// 0.64.531 (Ayden 2026-12-17, Covered Bridge hutch #108 over base #101, ID-6.4: "the countertop is still overhanging this
// side, i understand they want a panel to cover up this countertop side"): an end can be set to run its panel up through
// the countertop (c.panelUp[end], Panels › Runs up past the top): the panel goes on up to the bottom of a cabinet standing
// on the top at that end (a hutch, an appliance garage), else 1 1/2" past the box, and the top stops against it
// (ctEndUp, build.js) instead of running over the panel and overhanging.
function panelUpZ(c, end) {
  if (!c.panelUp || !c.panelUp[end]) return null;
  const dir = (end === 'L') === ((c.side || 1) === 1) ? -1 : 1, at = k => dir < 0 ? k.off : k.off + k.w, top = (c.elev || 0) + c.h;
  const on = (S.cabinets || []).filter(k => k !== c && !k.autoOf && k.wall === c.wall && (k.side || 1) === (c.side || 1) && Math.abs(at(k) - at(c)) < 0.3 && (k.elev || 0) > top - 0.01 && (k.elev || 0) < top + 4);
  if (on.length) return Math.min(...on.map(k => k.elev || 0)) - (c.elev || 0);
  // 0.64.590 (Ayden 2026-12-18, Covered Bridge coco area: "there is a panel that is at the end of the base cabinet that goes
  // up into the soffit"): with nothing standing on the top there, under a soffit the panel runs on up to the soffit's bottom.
  const sb = typeof soffitBottomAt === 'function' ? soffitBottomAt(c.wall, c.side || 1, at(c)) : Infinity;
  return isFinite(sb) && sb > top + 1.5 ? sb - (c.elev || 0) : c.h + 1.5;
}
function panelPiecesBase(c, end) {
  const pcs = panelPiecesBase0(c, end), up = pcs && pcs.length ? panelUpZ(c, end) : null;
  if (up === null || !(up > c.h)) return pcs;
  return pcs.map((pc, i) => i < pcs.length - 1 || Math.abs(pc.z1 - c.h) > 0.01 ? pc : { ...pc, z1: up, steps: pc.steps.map((q, j) => j === pc.steps.length - 1 ? { ...q, z1: up } : q) });
}
function panelPiecesBase0(c, end) {
  const id = c.pItems && c.pItems[end], k = id && S.cabinets.find(x => x.id === id);
  if (k) {
    if (panelDrawing || k.autoOf !== c.id) return null;
    const r = S.rooms.find(x => x.cabinets.includes(c)); if (!r) return null;
    const all = r.cabinets; r.cabinets = all.filter(x => !x.autoOf);
    try { return withRoom(r, () => panelPiecesBase(c, end)); } finally { r.cabinets = all; }
  }
  const own = panelPiecesOwn(c, end);
  const isl = islandPartner(c, end); if (!isl) return islandBackReach(c, end, own);
  // 0.61.0 (Ayden 2026-11-23: "the island need end panels that cover all the cabinets even if its double sided"): on an
  // island with cabinets back to back, one end panel runs across both. The taller cabinet carries it (side 1 when they
  // match) out past its back to the other cabinet's front; the other one gets no panel at that end.
  if (!isl.owner) return panelPiecesOwn(isl.k, isl.end) ? null : own;
  if (!own) return own;
  // 0.63.89: out past the other cabinet's front by the panel overhang too (flush with its doors, like this side).
  const w = wall(c.wall), ext = -r3((c.outset || 0) + (w ? w.thick : 0) + panelFlushOut(isl.k)), z0 = isl.k.elev - c.elev, z1 = z0 + isl.k.h;
  return own.map(pc => ({ ...pc, steps: pc.steps.map(q => { const mid = (q.z0 + q.z1) / 2; return mid > z0 && mid < z1 ? { ...q, d0: Math.min(q.d0, ext) } : q; }) }));
}
// 0.63.89 (Ayden 2026-11-26: "if the island has a back panel the sides overlap it always so it needs to go an extra 3/4"):
// an island end panel runs back past the cabinet over the island's back panel (a panel shape on the other side of the
// island line, across this end), so it covers the back panel's edge.
// 0.64.380: Settings › Product rules › Islands (islBackOver) can turn it off, for the shop or one job.
function islandBackReach(c, end, own) {
  if (!own || !c.wall || (typeof ruleOn === 'function' && !ruleOn('islBackOver'))) return own;
  const w = wall(c.wall); if (!w || !(w.hidden || w.island)) return own;
  const dir = (end === 'L') === (c.side === 1) ? -1 : 1, at = dir < 0 ? c.off : c.off + c.w;
  const bk = (S.shapes || []).filter(s => s.wall === c.wall && s.side === -c.side && s.plane === 'upright'
    && +s.thick > 0 && +s.thick <= 2 && !(typeof shapeLeg === 'function' && shapeLeg(s))).map(s => {
    const b = shapeBox(s.pts || []), a0 = (+s.off || 0) + b.x0, a1 = (+s.off || 0) + b.x1, e0 = (+s.elev || 0) + b.y0, e1 = (+s.elev || 0) + b.y1;
    return { s, a0, a1, z0: e0 - c.elev, z1: e1 - c.elev };
  }).filter(q => q.a0 <= at + 1 && q.a1 >= at - 1 && q.z1 > 0.5 && q.z0 < c.h - 0.5);
  if (!bk.length) return own;
  return own.map(pc => ({ ...pc, steps: pc.steps.map(q => {
    const mid = (q.z0 + q.z1) / 2, hit = bk.filter(b => mid > b.z0 && mid < b.z1);
    if (!hit.length) return q;
    const ext = -r3((c.outset || 0) + w.thick + Math.max(...hit.map(b => (+b.s.outset || 0) + +b.s.thick)));
    return { ...q, d0: Math.min(q.d0, ext) };
  }) }));
}
// 0.64.22 (Ayden 2026-11-26: "the back overlaps the side instead of the side overtaking the back"): an end panel product
// (Support/Base/Tall End Panel) standing at the end of an island or peninsula whose back panel runs across behind it is
// pushed back over the back panel (deeper by the back panel's thickness), and the back panel stops at the end panel's
// inside face, so the end panel covers the back panel's edge. Done once per panel (c.bkCover) and never again, so hand
// changes to either stay. Only back panels that are plain upright boards (straight ends) are cut back.
function islandBackCover(st) {
  if (typeof ruleOn === 'function' && !ruleOn('islBackOver', st)) return 0;
  const isLeg = s => typeof shapeLeg === 'function' && shapeLeg(s), rooms = (st && st.rooms) || [];
  let n = 0;
  rooms.forEach(r => (r.cabinets || []).forEach(c => {
    if (c.made !== 'panel' || c.autoOf || c.bkCover || !c.wall || Math.abs(+c.outset || 0) > 0.01) return;
    const w = (r.walls || []).find(x => x.id === c.wall); if (!w || !(w.hidden || w.island)) return;
    const a0 = c.off, a1 = c.off + c.w, e0 = c.elev || 0, e1 = e0 + c.h;
    const s = (r.shapes || []).find(q => q.wall === c.wall && q.side === -c.side && q.plane === 'upright' && +q.thick > 0 && +q.thick <= 2 && !isLeg(q) && (() => {
      const b = shapeBox(q.pts || []), q0 = (+q.off || 0), q1 = q0 + b.w, z0 = (+q.elev || 0) + b.y0, z1 = (+q.elev || 0) + b.y1;
      // The back panel runs across the end panel and goes on past it on one side only (the island's back).
      return q0 <= a0 + 0.01 && q1 >= a1 - 0.01 && (Math.abs(q0 - a0) < 0.01 || Math.abs(q1 - a1) < 0.01) && q1 - q0 > c.w + 1 && Math.min(z1, e1) - Math.max(z0, e0) > 1;
    })());
    if (!s) return;
    const b = shapeBox(s.pts), xs = s.pts.map(p => p.x);
    if (xs.some(x => Math.abs(x - b.x0) > 0.01 && Math.abs(x - b.x1) > 0.01) || s.pts.some(p => p.r || p.b)) return;
    const q0 = +s.off || 0, q1 = q0 + b.w, atStart = Math.abs(q0 - a0) < 0.01, nw = r3(b.w - c.w);
    // The along-the-wall start is off; a shape on side -1 is drawn mirrored, but its run along the wall is the same.
    s.pts = s.pts.map(p => Math.abs(p.x - b.x1) <= 0.01 ? { ...p, x: r3(b.x0 + nw) } : p);
    if (atStart) s.off = r3(a1);
    const t = r3((+w.thick || 0) + (+s.outset || 0) + +s.thick);
    c.outset = -t; c.d = r3(+c.d + t); c.bkCover = s.id; n++;
  }));
  return n;
}
// The cabinet back to back with this one at this end, on the other side of an island line: { k, end (k's end), owner
// (this cabinet carries the shared panel) }, or null.
function islandPartner(c, end) {
  if (noAutoEnds(c) || !c.wall) return null;
  const w = wall(c.wall); if (!w || !(w.hidden || w.island)) return null;
  const dir = (end === 'L') === (c.side === 1) ? -1 : 1, at = k => dir < 0 ? k.off : k.off + k.w;
  const k = (S.cabinets || []).find(x => x !== c && x.wall === c.wall && x.side === -c.side && !noAutoEnds(x) && Math.abs(at(x) - at(c)) <= 1
    && Math.min(x.elev + x.h, c.elev + c.h) - Math.max(x.elev, c.elev) > 1);
  if (!k) return null;
  const tc = c.elev + c.h, tk = k.elev + k.h, owner = Math.abs(tc - tk) > 0.5 ? tc > tk : c.side === 1;
  return { k, end: (dir < 0) === (k.side === 1) ? 'L' : 'R', owner };
}
function panelPiecesOwn(c, end) {
  if (noAutoEnds(c)) return null;
  const m = panelMode(c, end), full = () => { const z0 = panelZ0(c, end); return [{ z0, z1: c.h, steps: [{ z0, z1: c.h, d0: 0 }] }]; };
  // Products wrapped in the finish material all round (open shelf units, the open vanity) are their own finished ends.
  if (c.wrap && m !== 'on') return null;
  if (m === 'on') return full();
  if (m === 'off' || !c.wall) return null;
  // A finished exterior (laminate outside) is its own finished end; it gets no applied panel unless one is asked for.
  if (typeof finExterior === 'function' && finExterior(c)) return null;
  const ly = lay(); if (!ly.autoPanels) return null;
  return exposedPieces(c, end);
}
// What of this end shows, whatever covers it (panel, finished end): null when nothing does, else panel pieces.
function exposedPieces(c, end) {
  const full = () => { const z0 = panelZ0(c, end); return [{ z0, z1: c.h, steps: [{ z0, z1: c.h, d0: 0 }] }]; };
  return inRoomOf(c, () => {
    if (!wall(c.wall)) return null;
    const dir = (end === 'L') === (c.side === 1) ? -1 : 1, n = nearestAt(c, dir);
    if (!n) return full();
    if (n.kind === 'wall' && fillersOf(c).some(f => f.end === end)) return null;
    if (n.gap > Math.max(lay().panelReach, panelThick(c) + 0.01)) return applianceGap(c, dir, n) ? null : full();
    return endExposed(c, end, dir);
  });
}
// 0.58.38: an opening 15" to 36" wide between two base cabinets on the floor is an appliance space (dishwasher, range), even
// when no appliance is drawn in it, as on jobs from Bid Reader. The cabinets beside it get no automatic panel there.
function applianceGap(c, dir, n) {
  if (c.cat !== 'Base' || (c.elev || 0) > 1 || n.kind !== 'cab' || n.gap < 14.5 || n.gap > 36.5) return false;
  const lo = c.off, hi = c.off + c.w;
  return obstacles(c.wall, c.side, c, c.id).some(o => {
    if (o.kind !== 'cab') return false;
    const gap = dir < 0 ? lo - o.a1 : o.a0 - hi; if (Math.abs(gap - n.gap) > 0.01) return false;
    const k = cab(o.id); return !!k && k.cat === 'Base' && (k.elev || 0) <= 1 && !k.moz && !k.made;
  });
}
// The bottom of an end panel, up from the cabinet's bottom: a base stops on its toe kick unless the fit runs to the floor.
// 0.64.213 (Ayden 2026-12-04: upper end panels drop 1" only when the job has LED lights): a wall cabinet's end panel starts
// below its box by the LED drop in Settings › Shop when the job has LED strips (shopset.js upperPanelDrop), to hide them.
// 0.64.313 (Ayden 2026-12-09, Covered Bridge hutch "still odd"): a wall cabinet that SITS on the counter (hutch, appliance
// garage) has no LED strip under it to hide and stands on the top, so its end panel starts at its own bottom: dropping it
// ran the panel 1" down past the end of the top / into the stone.
// 0.64.529: a wall cabinet whose bottom is at counter height (30" to 40") sits on a top whatever carries it: Covered Bridge's
// scullery appliance garage stands on the corner's top, with no base under it on its own wall, and its panel dropped 1".
function sitsOnCounter(c) {
  const e = +c.elev || 0, sd = k => +k.side || 1;
  if (c.cat === 'Wall' && e >= 30 && e <= 40) return true;
  return (S.cabinets || []).some(k => k !== c && !k.autoOf && k.cat === 'Base' && k.wall === c.wall && sd(k) === sd(c) && !((+k.elev || 0) > 1)
    && k.off < c.off + c.w - 0.05 && c.off < k.off + k.w - 0.05 && e >= k.h - 0.5 && e <= k.h + 3.5);
}
// 0.64.737: an end's pick (Ends: Toe runs under / To the floor, endToFloor) when the end is known; a panel never leaves a gap
// over a toe that can't run on under it (arched, shaped, no skin): it goes to the floor.
function panelZ0(c, end) { return c.cat === 'Wall' ? (sitsOnCounter(c) ? 0 : -(typeof upperPanelDrop === 'function' ? upperPanelDrop(c) : 0)) : (end ? endToFloor(c, end, 'panel') : panelFor(c).toFloor || !toeRunsOn(c)) ? 0 : effParams(c).toeKickHeight; }
// How far a cabinet's front sticks out from the wall: box plus its doors (a product with no doors, just its box).
function faceOut(k) {
  let ft = 0;
  if (!k.moz && !k.made) { const fr = computeFronts(k).find(f => f.type !== 'open'); if (fr) ft = (mat(frontStyle(k, fr).ds.mat) || {}).thick || 0.75; }
  return (k.outset || 0) + k.d + (ft ? ft + frontOff(k) : 0);
}
// The parts of an end that cabinets butted against it leave showing, as panel pieces (see panelPieces).
// Bands up the end: each one is covered out to the deepest neighbour face in it. Strips under 1/2" deep or 1" tall
// are left, they hide behind the panel's own overhang and the molding.
function endExposed(c, end, dir) {
  const memo = nearSlot(c), mk = ['exp', end, c.wall, c.side, c.off, c.w, c.d, c.h, c.elev, c.outset].join('|');
  if (memo && memo.has(mk)) return memo.get(mk);
  const reach = Math.max(lay().panelReach, panelThick(c) + 0.01), lo = c.off, hi = c.off + c.w, back = c.outset || 0;
  const z0 = panelZ0(c, end), D = endDepth(c, end), covers = [];
  let wallHit = false;
  obstacles(c.wall, c.side, c, c.id).forEach(o => {
    const gap = dir < 0 ? lo - o.a1 : o.a0 - hi; if (gap < -0.01 || gap > reach) return;
    // 0.63.86 (Ayden 2026-11-25, Johnson kitchen): an appliance beside the end covers it only over its own height and out to
    // its own front (an under-cabinet hood beside a 42" upper left the rest of the upper's side bare and unpanelled), and a
    // window or door opening covers nothing: the end beside a window shows (LARKUL rule 9.8).
    if (o.kind === 'fx') {
      const f = (typeof fixtList === 'function' ? fixtList() : S.fixtures || []).find(x => x.id === o.id);
      if (!f) { wallHit = true; return; }
      if (typeof fixtHole === 'function' && fixtHole(f)) return;
      const fe = +f.elev || 0;
      covers.push({ z0: Math.max(z0, fe - c.elev), z1: Math.min(c.h, fe + (+f.h || 0) - c.elev), d: Math.min(D, (+f.d || 0) - back) });
      return;
    }
    if (o.kind !== 'cab') { wallHit = true; return; }
    const k = cab(o.id); if (!k) return;
    // 0.63.84 (Ayden 2026-11-26: "wall panels arent going full height when they need too"): a cabinet standing a panel's
    // thickness or more away leaves room for the whole panel beside it, so it does not cut the panel short (a tall's end
    // panel in the 3/4" gap beside the cabinet over the fridge runs full height instead of stopping under it). Only one
    // panel goes in a gap: the cabinet reaching higher and lower than the other one carries it (two the same: the one
    // nearer the wall's start), and the other cabinet's end stays covered by it.
    const ce = c.elev || 0, ke = k.elev || 0, spans = ce <= ke + 0.01 && ce + c.h >= ke + k.h - 0.01, same = Math.abs(ce - ke) < 0.01 && Math.abs(c.h - k.h) < 0.01;
    if (gap >= panelThick(c) - 0.01 && spans && (!same || c.off < k.off)) return;
    // A filler beside the end (a Mozaik filler product) is that end's finish: a filler and a panel are never both needed.
    // A fridge panel that wants fillers too is set to Always.
    const kd = k.moz && typeof mozDef === 'function' && mozDef(k.moz);
    if (kd && kd.group === 'filler' && !/ceiling/.test(k.moz)) { wallHit = true; return; }
    // 0.64.234 (Ayden 2026-12-04, Covered Bridge pantry: a stray piece under the joint of two uppers): two wall cabinets
    // side by side both drop their ends by the LED drop, so the one beside covers that drop too (no 1" stub between them).
    const kz0 = k.cat === 'Wall' && c.cat === 'Wall' ? panelZ0(k) : 0;
    covers.push({ z0: Math.max(z0, k.elev + kz0 - c.elev), z1: Math.min(c.h, k.elev + k.h - c.elev), d: Math.min(D, faceOut(k) - back) });
    // A base's countertop covers the end too, up its thickness and out to its overhang (a tall beside a base run).
    if (k.cat === 'Base' && !k.noTop && curRoom().autoTops !== false && typeof countertop === 'function') {
      const tp = countertop(roomSet('countertop')) || {}, kt = k.elev + k.h - c.elev;
      if (+tp.thick > 0) covers.push({ z0: Math.max(z0, kt), z1: Math.min(c.h, kt + +tp.thick), d: Math.min(D, (k.outset || 0) + k.d + topOver() - back) });
    }
  });
  let out = null;
  if (!wallHit) {
    const zs = [...new Set([z0, c.h, ...covers.flatMap(v => [v.z0, v.z1])].filter(z => z >= z0 - 1e-6 && z <= c.h + 1e-6).map(z => Math.round(z * 1000) / 1000))].sort((a, b) => a - b);
    const bands = [];
    for (let i = 0; i + 1 < zs.length; i++) {
      const a = zs[i], b = zs[i + 1], mid = (a + b) / 2; if (b - a < 1e-6) continue;
      const cov = Math.max(0, ...covers.filter(v => v.z0 < mid && v.z1 > mid).map(v => v.d));
      const prev = bands[bands.length - 1];
      if (prev && Math.abs(prev.d0 - cov) < 1e-6 && Math.abs(prev.z1 - a) < 1e-6) prev.z1 = b; else bands.push({ z0: a, z1: b, d0: Math.round(cov * 1000) / 1000 });
    }
    // A band that is too thin or too shallow to see counts as covered, and splits the end into separate pieces.
    const pieces = [];
    let cur = null;
    bands.forEach(bd => {
      const show = D - bd.d0 > 0.5 && bd.z1 - bd.z0 >= 1;
      if (!show) { cur = null; return; }
      if (!cur) pieces.push(cur = { z0: bd.z0, z1: bd.z1, steps: [] });
      cur.z1 = bd.z1; cur.steps.push(bd);
    });
    out = pieces.length ? pieces : null;
  }
  if (memo) memo.set(mk, out);
  return out;
}
// Is this end of the cabinet a finished (exposed) end? Set by hand per end, else: no neighbor, wall or applied panel covers it.
function endFinished(c, end) {
  const o = end === 'L' ? c.endL : c.endR;
  if (o === 'fin') return true; if (o === 'unfin') return false;
  if (!c.wall || hasPanel(c, end)) return false;
  // Covered by the island panel the cabinet back to back with it carries.
  const isl = islandPartner(c, end); if (isl && !isl.owner && panelPiecesOwn(isl.k, isl.end)) return false;
  // 0.58.39: any part of the end that shows makes it a finished end (a deeper upper's strip past its neighbour, the side
  // above and below a floating shelf), the same test the automatic panels use. Before, only an end with nothing near it.
  return !!exposedPieces(c, end);
}
// Moves cabinets that end at a wall so the gap matches the filler setting. from and to are layout settings.
function refitFillers(from, to) {
  let moved = 0;
  S.rooms.forEach(r => withRoom(r, () => {
    S.cabinets.forEach(c => {
      if (!wall(c.wall)) return;
      [-1, 1].forEach(dir => {
        // 0.63.20: only ends that take an automatic filler move. Fillers and panels placed as products, ends set to Never
        // or Always, and a Mozaik job's own fillers stay where they are (they were sliding 1 1/2" each time).
        const end = (dir < 0) === (c.side === 1) ? 'L' : 'R'; if (noAutoEnds(c) || (c['fill' + end] || '') !== '') return;
        const n = nearestAt(c, dir); if (!n || n.kind !== 'wall') return;
        const had = from.autoFillers ? from.fillerW : 0, want = to.autoFillers ? to.fillerW : 0;
        if (n.gap > Math.max(had, from.fillerReach || 0, to.fillerReach) + 0.01 || Math.abs(n.gap - want) < 0.01) return;
        if (!to.autoFillers && Math.abs(n.gap - had) > 0.01) return;
        if (shiftRun(c, -dir * (want - n.gap))) moved++;
      });
    });
  }));
  return moved;
}
// Slides a cabinet and the cabinets butted against it in the same direction. Undone if anything would overlap.
function shiftRun(c, d) {
  const run = [c], dir = Math.sign(d);
  for (let i = 0; i < run.length; i++) {
    const k = run[i];
    S.cabinets.forEach(o => {
      if (run.includes(o) || o.wall !== k.wall || o.side !== k.side || !vOverlap(o, k)) return;
      const gap = dir > 0 ? o.off - (k.off + k.w) : k.off - (o.off + o.w);
      if (gap > -0.01 && gap < Math.abs(d) + 0.01) run.push(o);
    });
  }
  const was = run.map(k => k.off);
  run.forEach(k => { k.off = Math.round((k.off + d) * 1000) / 1000; });
  const L = wg(wall(c.wall)).L;
  if (run.some(k => k.off < -0.01 || k.off + k.w > L + 0.01 || conflictsStrict(k))) { run.forEach((k, i) => { k.off = was[i]; }); return false; }
  return true;
}

/* ---------- Walls ---------- */
const samePt = (x, y, p) => Math.abs(x - p.x) < 0.01 && Math.abs(y - p.y) < 0.01;
// Keeps a wall's cabinets where they are in the room when its start point moves by d.
function startMoved(w, d) { const g = wg(w), k = d.x * g.u.x + d.y * g.u.y; S.cabinets.forEach(c => { if (c.wall === w.id) c.off = Math.round((c.off - k) * 1000) / 1000; }); }
/* 0.64.648 (Ayden 2026-12-22: "i also need a way to disconnect walls or split walls at cursor, that way i can delete
   sections of walls"). Two walls are joined where their ends meet; a disconnected pair keeps its ids in w.apart (both
   walls), so they still touch but no longer act as one: moving one end or the whole wall leaves the other where it is,
   and the ends stay square (no miter) until they are reconnected. wallsApart is the one test every join uses
   (carryJoined, a Shift-dragged corner, a new thickness, the miter in wallJoinAt). Tops and molding still stop
   against a disconnected wall that stands there (wallEndJoined is where walls are, not how they join). */
const wallsApart = (a, b) => !!(a && b && ((Array.isArray(a.apart) && a.apart.includes(b.id)) || (Array.isArray(b.apart) && b.apart.includes(a.id))));
// The other walls whose end meets this wall's end ('S' start, 'E' end), joined or not.
const wallsAtEnd = (w, end) => { const p = end === 'S' ? { x: w.x1, y: w.y1 } : { x: w.x2, y: w.y2 }; return S.walls.filter(k => k !== w && (samePt(k.x1, k.y1, p) || samePt(k.x2, k.y2, p))); };
function wallSetApart(w, k, on) {
  [[w, k], [k, w]].forEach(([a, b]) => {
    const L = (Array.isArray(a.apart) ? a.apart : []).filter(id => id !== b.id && S.walls.some(x => x.id === id));
    if (on) L.push(b.id);
    if (L.length) a.apart = L; else delete a.apart;
  });
}
// Disconnects one end of a wall from every wall meeting it there; returns how many.
function disconnectWallEnd(w, end) { const ks = wallsAtEnd(w, end).filter(k => !wallsApart(w, k)); ks.forEach(k => wallSetApart(w, k, true)); return ks.length; }
// Joins a wall again to every disconnected wall its ends still meet; returns how many.
function reconnectWall(w) { const ks = [...wallsAtEnd(w, 'S'), ...wallsAtEnd(w, 'E')].filter(k => wallsApart(w, k)); ks.forEach(k => wallSetApart(w, k, false)); return ks.length; }
/* Splits a wall in two at a (inches along it from its start). The first piece keeps the wall's id and name, the second is a
   new wall (the last in the list) with the same settings; the two meet in line (flush, joined), so nothing looks
   different until one piece is moved or deleted. Whatever stands on the wall goes to the piece holding its middle and
   keeps its place in the room: cabinets and panels, shapes, fixtures (windows, doors, lights, stairs), placed tops and
   molding, soffits (one across the split is cut in two), end caps, wall art and wall finishes. Both pieces keep the
   side the wall was looked at from, so "left" stays the same. Returns the new piece. */
// What stands across the spot a split would cut (within 1/2"): a cabinet run, a top or molding run, a window or door.
// Those runs are built wall by wall, so a split there would stop them at the cut: the split is refused instead.
function wallSplitBlock(w, a) {
  const over = (x, w0, len) => x.wall === w.id && w0 < a + 0.5 && w0 + len > a - 0.5;
  const c = (S.cabinets || []).find(k => over(k, +k.off || 0, +k.w || 0)); if (c) return c.name || 'a cabinet';
  // Tops and molding as built (automatic runs reach across small gaps between cabinets) and as placed by hand.
  const run = r => r && r.wall === w.id && r.on !== false && over(r, (+r.start || 0) - (+r.ovS || 0), (+r.end || 0) + (+r.ovE || 0) - (+r.start || 0) + (+r.ovS || 0));
  if ((S.genTops || []).some(g => over(g, +g.off || 0, +g.len || 0)) || (typeof countertopRuns === 'function' && countertopRuns().some(run))) return 'a countertop';
  if ((S.genMolds || []).some(g => !g.sof && over(g, +g.off || 0, +g.len || 0)) || (typeof moldingRuns === 'function' && moldingRuns().some(run))) return 'a molding run';
  const f = (S.fixtures || []).find(x => (typeof fixtHole !== 'function' || fixtHole(x)) && over(x, +x.off || 0, +x.w || 0));
  return f ? (typeof fixtName === 'function' ? fixtName(f) : 'a window or door') : '';
}
function splitWall(w, a) {
  const g = wg(w), L = g.L; a = Math.round(+a * 1000) / 1000;
  if (!(a > 0.5 && a < L - 0.5)) return null;
  const es = elevSide(w), id = uid('w'), P = { x: w.x1 + g.u.x * a, y: w.y1 + g.u.y * a };
  const w2 = { ...JSON.parse(JSON.stringify(w)), id, x1: P.x, y1: P.y, viewSide: es };
  w.x2 = P.x; w.y2 = P.y; w.viewSide = es;
  delete w2.capS; delete w.capE;
  const r3s = v => Math.round(v * 1000) / 1000, onB = x => (+x.off || 0) + (+x.w || +x.len || 0) / 2 >= a;
  // Every item standing on it (off from the wall start, w or len along it). A piece that belongs to a cabinet (an end
  // panel piece, autoOf; a part placed on its front, aplOf) goes with that cabinet, and a panel piece nobody has moved
  // keeps its signature (autoSig, panelItemSync) so it still counts as untouched and stays priced with its cabinet.
  const sig = k => [k.wall, k.side, k.off, k.w, k.h, k.d, k.elev, k.outset || 0].map(v => typeof v === 'number' ? r3s(v) : v).join('|');
  const onW = x => x && x.wall === w.id, cabs = (S.cabinets || []).filter(onW), toB = new Set(cabs.filter(onB).map(c => c.id));
  const owner = x => x.autoOf || (x.aplOf ? String(x.aplOf).split('|')[0] : null);
  const goes = x => { const o = owner(x); return o && cabs.some(c => c.id === o) ? toB.has(o) : onB(x); };
  const move = x => {
    if (!onW(x) || !goes(x)) return;
    const kept = x.autoOf && x.autoSig && x.autoSig === sig(x);
    x.wall = id; x.off = r3s((+x.off || 0) - a); if (kept) x.autoSig = sig(x);
  };
  [S.cabinets, S.shapes, S.fixtures, S.genTops].forEach(A => (A || []).forEach(move));
  (S.genMolds || []).forEach(x => { if (!x.sof) move(x); });
  const sofs = [];
  (S.soffits || []).forEach(s => {
    if (s.wall !== w.id) return;
    const a0 = Math.min(+s.a0, +s.a1), a1 = Math.max(+s.a0, +s.a1);
    if (a0 >= a - 0.5) { s.wall = id; s.a0 = r3s(Math.max(0, a0 - a)); s.a1 = r3s(a1 - a); }
    else if (a1 > a + 0.5) { const t = JSON.parse(JSON.stringify(s)); t.id = uid('sf'); t.wall = id; t.a0 = 0; t.a1 = r3s(a1 - a); s.a1 = a; sofs.push(t); }
  });
  if (sofs.length) S.soffits.push(...sofs);
  // End caps placed along it (a = the cap face nearer the start).
  if (Array.isArray(w.caps)) { w2.caps = w.caps.filter(c => +c.a >= a).map(c => ({ ...c, a: r3s(+c.a - a) })); w.caps = w.caps.filter(c => !(+c.a >= a)); if (!w.caps.length) delete w.caps; if (!w2.caps.length) delete w2.caps; }
  // Wall art (x from the left end as the elevation shows it) and wall finishes (from / to, the same way).
  const L1 = a, L2 = L - a, toA = x => es === 1 ? x : L - x, fromA = (A, len) => es === 1 ? A : len - A;
  if (Array.isArray(w.art)) {
    const one = [], two = [];
    w.art.forEach(t => { const W = typeof wwaSize === 'function' ? wwaSize(t).W : 0, mid = toA(+t.x + W / 2); (mid >= a ? two : one).push(t); });
    two.forEach(t => { t.x = r3s(es === 1 ? +t.x - a : +t.x); });
    w.art = one; w2.art = two; if (!one.length) delete w.art; if (!two.length) delete w2.art;
  }
  if (w.detail && w.detail.kind) {
    const d = w.detail, num = v => (v === '' || v == null || !isFinite(+v) ? null : +v);
    const A0 = toA(num(d.from) || 0), A1 = num(d.to) == null ? (es === 1 ? L : 0) : toA(num(d.to)), lo = Math.min(A0, A1), hi = Math.max(A0, A1);
    const span = (s0, s1, len, base) => { const b0 = Math.max(lo, s0) - base, b1 = Math.min(hi, s1) - base; if (b1 - b0 < 0.5) return null; const f = fromA(es === 1 ? b0 : b1, len), t = fromA(es === 1 ? b1 : b0, len); return { from: f < 0.01 ? '' : r3s(f), to: t > len - 0.01 ? '' : r3s(t) }; };
    const s1 = span(0, L1, L1, 0), s2 = span(a, L, L2, a);
    if (s1) Object.assign(w.detail, s1); else delete w.detail;
    if (s2) Object.assign(w2.detail, s2); else delete w2.detail;
  }
  // Disconnected neighbours at the far end stay disconnected from the piece now there.
  (Array.isArray(w.apart) ? w.apart : []).forEach(kid => { const k = S.walls.find(x => x.id === kid); if (k) (k.apart = k.apart || []).push(id); });
  ['x1', 'y1'].forEach(f => { w2[f] = r3s(w2[f]); }); w.x2 = r3s(w.x2); w.y2 = r3s(w.y2);
  S.walls.push(w2); // last, so the other walls keep their numbers (Wall 3 stays Wall 3)
  return w2;
}
// Walls joined at point p follow a move of d: a wall running the same way stretches, any other wall slides along with it.
// from = the wall whose end moved there: a wall disconnected from it stays put.
function carryJoined(p, d, seen, from) {
  const dl = Math.hypot(d.x, d.y); if (dl < 1e-9) return;
  S.walls.forEach(k => {
    if (seen.has(k.id) || wallsApart(from, k)) return;
    const e = samePt(k.x1, k.y1, p) ? 1 : samePt(k.x2, k.y2, p) ? 2 : 0; if (!e) return;
    seen.add(k.id);
    const g = wg(k), across = Math.abs(g.u.x * d.y - g.u.y * d.x) / dl;
    if (across < 0.02) {
      if (e === 1) { k.x1 += d.x; k.y1 += d.y; startMoved(k, d); } else { k.x2 += d.x; k.y2 += d.y; }
    } else {
      const other = e === 1 ? { x: k.x2, y: k.y2 } : { x: k.x1, y: k.y1 };
      k.x1 += d.x; k.y1 += d.y; k.x2 += d.x; k.y2 += d.y;
      carryJoined(other, d, seen, k);
    }
  });
}
// Moves one end of a wall by d (end 1 is the start); the walls joined there come along.
function moveWallEnd(w, end, d) {
  const p = end === 1 ? { x: w.x1, y: w.y1 } : { x: w.x2, y: w.y2 };
  if (end === 1) { w.x1 += d.x; w.y1 += d.y; startMoved(w, d); } else { w.x2 += d.x; w.y2 += d.y; }
  carryJoined(p, d, new Set([w.id]), w);
  tidyWalls();
}
// Slides a whole wall by d; walls joined to either end stretch or follow.
function moveWall(w, d) {
  const p1 = { x: w.x1, y: w.y1 }, p2 = { x: w.x2, y: w.y2 }, seen = new Set([w.id]);
  w.x1 += d.x; w.y1 += d.y; w.x2 += d.x; w.y2 += d.y;
  carryJoined(p1, d, seen, w); carryJoined(p2, d, seen, w);
  tidyWalls();
}
// 0.63.57 (Ayden): a new thickness keeps the room side where it is and grows or shrinks outward. Walls running
// straight on from this one take the same thickness so the face stays one line; walls meeting it at a corner stretch.
function setWallThick(w, t) {
  if (!(t >= 0)) return;
  const d = (t - w.thick) / 2; if (w.hidden || Math.abs(d) < 1e-9) { w.thick = t; return; }
  const g = wg(w), out = -elevSide(w), D = { x: g.n.x * out * d, y: g.n.y * out * d };
  const grp = [w], par = k => Math.abs(wg(k).u.x * g.u.y - wg(k).u.y * g.u.x) < 0.02, ends = k => [{ x: k.x1, y: k.y1 }, { x: k.x2, y: k.y2 }];
  for (let i = 0; i < grp.length; i++) S.walls.forEach(k => { if (!grp.includes(k) && !k.hidden && !wallsApart(grp[i], k) && par(k) && ends(grp[i]).some(p => ends(k).some(q => samePt(q.x, q.y, p)))) grp.push(k); });
  const pts = grp.flatMap(k => ends(k).map(p => [p, k])), seen = new Set(grp.map(k => k.id));
  grp.forEach(k => { k.x1 += D.x; k.y1 += D.y; k.x2 += D.x; k.y2 += D.y; k.thick = t; });
  pts.forEach(([p, k]) => carryJoined(p, D, seen, k));
  tidyWalls();
}
function setWallLen(w, L) {
  if (!(L > 1)) return;
  const g = wg(w);
  // 0.64.98 (Ayden: "when i extended it the wall went the wrong way"): when the far end stops at another wall and the
  // start is free, the start moves instead, so the wall grows out into the room, not through the wall it meets.
  if (!w.hidden && wallEndStops(w, 'E') && !wallEndStops(w, 'S')) return moveWallEnd(w, 1, { x: -g.u.x * (L - g.L), y: -g.u.y * (L - g.L) });
  moveWallEnd(w, 2, { x: g.u.x * (L - g.L), y: g.u.y * (L - g.L) });
}
function tidyWalls() { S.walls.forEach(k => ['x1', 'y1', 'x2', 'y2'].forEach(f => { k[f] = Math.round(k[f] * 1000) / 1000; })); }
// Snaps a free point for wall drawing: wall ends first, then lines through other wall ends, then the grid.
function wallSnap(p, skip) {
  const px = ui.px, ly = lay(), reach = 14 * px, pts = [];
  // 0.63.1: while drawing, the chain's own corners are its drawn (inside face) points, not its centerline ends.
  const ch = ui.drawing && ui.drawing.chain, own = ch ? ch.ids : [];
  // 0.63.63: while drawing walls, each wall end and end cap offers its center line and both corners (attachPts).
  if (ui.drawWalls) attachPts(own).forEach(q => pts.push(q));
  // 0.64.82: cabinet, filler and panel corners too (after the wall points, so a wall corner in the same spot wins).
  if (ui.drawWalls) cabAttachPts().forEach(q => pts.push(q));
  else S.walls.forEach(w => { if (!own.includes(w.id)) [[w.x1, w.y1], [w.x2, w.y2]].forEach(([x, y]) => { if (!skip || !samePt(x, y, skip)) pts.push({ x, y }); }); });
  if (ch) ch.pts.forEach(q => { if (!samePt(q.x, q.y, ui.drawing)) pts.push({ x: q.x, y: q.y }); });
  else if (ui.drawing && ui.drawing.first && !samePt(ui.drawing.first.x, ui.drawing.first.y, ui.drawing)) pts.push(ui.drawing.first);
  // 0.64.363: a wall's center point is picked over its front and back corners near it (ATT_MID_PULL, views2d.js).
  let best = null, bd = reach;
  const pull = typeof ATT_MID_PULL === 'number' ? ATT_MID_PULL * px : 0;
  pts.forEach(q => { const d0 = Math.hypot(p.x - q.x, p.y - q.y), d = d0 - (q.att && q.att.kind === 'center' ? pull : 0); if (d0 < reach + pull && d < bd) { bd = d; best = q; } });
  if (best) return { x: best.x, y: best.y, at: true, att: best.att };
  // Starting a wall: the side of a wall (its center line or either face) is an attach point too.
  if (ui.drawWalls && !ui.drawing) { const sd = attachSide(p, reach, own); if (sd) return sd; }
  // 0.64.82: the left or right side of a cabinet, filler or panel, to start or stop a wall tight against it.
  if (ui.drawWalls) { const cs = cabAttachSide(p, reach); if (cs) return cs; }
  const g = ly.grid > 0 ? ly.grid : 1, out = { x: Math.round(p.x / g) * g, y: Math.round(p.y / g) * g, guides: [] };
  let bx = 10 * px, by = 10 * px;
  pts.forEach(q => {
    if (Math.abs(p.x - q.x) < bx) { bx = Math.abs(p.x - q.x); out.x = q.x; out.gx = q; }
    if (Math.abs(p.y - q.y) < by) { by = Math.abs(p.y - q.y); out.y = q.y; out.gy = q; }
  });
  return out;
}

/* ---------- Position from the wall ends ---------- */
// Inside faces of the walls (or caps) at each end of a cabinet's wall, along the wall; the bare wall ends when nothing meets them.
// 0.64.737 (Ayden 2026-12-28, Covered Bridge master bath #603: "i also set the distance from the wall to 1.5 and the filler is
// not 1.5", it was 1 19/32): a wall that stands just past this wall's end (the half wall 0.1" beyond where the vanity's back
// wall is split) is the wall the cabinet meets, so From left / right wall reads to its face, as the filler (nearestAt) does.
// The bare wall end counted first, so From right wall measured to the split and the filler came out 0.1" wider.
const RUN_PAST = 3;
function runLimits(c) {
  const w = wall(c.wall), L = wg(w).L; let lo = null, hi = null;
  obstacles(c.wall, c.side, c, c.id).filter(o => o.kind === 'wall').forEach(o => {
    if (o.a0 <= 0.5 && o.a1 < L / 2 && o.a1 >= -RUN_PAST) lo = lo === null ? o.a1 : Math.max(lo, o.a1);
    if (o.a1 >= L - 0.5 && o.a0 > L / 2 && o.a0 <= L + RUN_PAST) hi = hi === null ? o.a0 : Math.min(hi, o.a0);
  });
  return { lo: lo === null ? 0 : lo, hi: hi === null ? L : hi };
}
// Distance from the viewer's left or right wall face (looking at the cabinet's front) to the cabinet box.
function fromEnd(c, end) {
  const { lo, hi } = runLimits(c), left = end === 'L';
  return (c.side === 1) === left ? c.off - lo : hi - (c.off + c.w);
}
function setFromEnd(c, end, v) {
  const { lo, hi } = runLimits(c), left = end === 'L';
  c.off = r3((c.side === 1) === left ? lo + v : hi - v - c.w);
}
// 0.64.523 (Ayden 2026-12-17: "when i have the panels on and i say 2.25 from the right wall that includes the panel, right
// now its still based on the cab"): how far a cabinet's end panel stands out past its box at that end (viewer's L / R): the
// panel's thickness when the end has one (its own, an automatic piece, or the one the cabinet below carries up beside it),
// else 0. Every distance typed or shown for placing a cabinet (From left / right wall, Left / Right opening, center, the
// slider, the cabinet editor) reads from the outside of this panel, not the box.
function endPanelOut(c, end) {
  if (!c || !c.wall || c.autoOf) return 0;
  return inRoomOf(c, () => hasPanel(c, end) || panelCarried(c, end) ? panelThick(c) : 0);
}
// From the wall face to the outside of the cabinet's end panel (to its box when that end has none).
const fromEndOut = (c, end) => fromEnd(c, end) - endPanelOut(c, end);
// The inside wall faces on one side of a wall, for placing things by "from the left wall" before a cabinet exists.
// 0 from the left is the inside face of the wall at that end; the wall's thickness is behind it, never in front.
const wallFaces = (wallId, side) => wall(wallId) ? runLimits({ id: null, wall: wallId, side, off: 0, w: 0, d: 1, h: 1, elev: 0, outset: 0 }) : { lo: 0, hi: 0 };
// Saved jobs from before 0.57.3: a row of bid-placed items (same wall, side and height) whose first one starts inside the
// left wall moves right together, so the first one sits at 0 and the 2" gaps stay. Rows that start at or past 0 stay put.
function bidFaceFix(st) {
  st.rooms.forEach(rm => withRoom(rm, () => {
    const rows = {};
    (rm.cabinets || []).forEach(c => { if (c.fromBid && c.wall && wall(c.wall)) (rows[[c.wall, c.side, r3(c.elev || 0)].join('|')] ||= []).push(c); });
    Object.values(rows).forEach(cs => {
      const d = -Math.min(...cs.map(c => fromEnd(c, 'L'))); if (!(d > 0.01)) return;
      cs.forEach(c => { c.off = r3(c.off + (c.side === -1 ? -d : d)); });
    });
  }));
}
// The along-the-wall offset for something w wide that sits x from the viewer's left wall face.
// 0.63.1: a wall's length on the room side, face to face between the walls at its ends (its centerline length when nothing meets it).
function insideLen(w) { const L = wg(w).L; if (w.hidden) return L; const f = typeof wdRaw === 'function' ? wdRaw(() => wallFaces(w.id, elevSide(w))) : wallFaces(w.id, elevSide(w)); return r3(f.hi > f.lo ? f.hi - f.lo : L); }
function offFromLeft(wallId, side, x, w) { const { lo, hi } = wallFaces(wallId, side); return r3(side === -1 ? hi - x - w : lo + x); }
// Centers a cabinet between the wall faces, or in the open space between its nearest neighbors.
function centerCab(c, inOpening) {
  let { lo, hi } = runLimits(c);
  if (inOpening) {
    const a = nearestAt(c, -1), b = nearestAt(c, 1);
    if (a) lo = Math.max(lo, c.off - a.gap); if (b) hi = Math.min(hi, c.off + c.w + b.gap);
  }
  c.off = r3((lo + hi) / 2 - c.w / 2);
}

/* ---------- Autofill (like Mozaik's) ---------- */
// The empty stretches on cabinet c's wall side at c's height, as [start, end] along the wall,
// keeping a filler's width clear at each wall that meets this one.
function autofillSpans(c) {
  const w = wall(c.wall); if (!w) return [];
  const L = wg(w).L, lo = c.side === 1 ? 'L' : 'R', hi = c.side === 1 ? 'R' : 'L', pad = (o, e) => o.kind === 'wall' ? wallPad(c, e) : 0;
  const obs = obstacles(c.wall, c.side, c, null).map(o => [o.a0 - pad(o, hi), o.a1 + pad(o, lo)]).sort((a, b) => a[0] - b[0]);
  const out = []; let at = 0;
  obs.forEach(([a0, a1]) => { if (a0 > at) out.push([at, Math.min(a0, L)]); at = Math.max(at, a1); });
  if (at < L) out.push([at, L]);
  return out.filter(([a, b]) => b - a > 0.01);
}
// Fills every empty stretch on c's wall side with copies of c, split evenly so each is between the
// fit-opening min and max widths (Layout settings). Returns the new cabinets. Stretches too narrow are left.
function autofillWall(c) {
  const ly = lay(), min = ly.fitMin || 9, max = ly.fitMax || 36, made = [];
  autofillSpans(c).forEach(([a, b]) => {
    const span = b - a; if (span < min - 0.01) return;
    const n = Math.max(1, Math.ceil(span / max - 0.001)), each = Math.floor(span / n * 16) / 16;
    if (each < min - 0.01) return;
    let off = a;
    for (let i = 0; i < n; i++) {
      const nc = clone(c); nc.id = uid('c'); nc.w = r3(i === n - 1 ? b - off : each); nc.off = r3(off);
      off += nc.w;
      if (conflictsStrict(nc)) continue;
      S.cabinets.push(nc); made.push(nc);
    }
  });
  return made;
}
