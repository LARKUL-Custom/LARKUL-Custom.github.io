/* 0.64.429 (Ayden 2026-12-15: "i want to be able to move groups of cabinets with the bottom left tools that are available to
   move products"): ONE way to move cabinets along their wall, for one cabinet or several picked ones. The item bar's
   position tools (Left / Right opening, From left / right wall, push, center, the slider), dragging in the plan and the
   arrow keys all go through here, so a group moves as one block: its distances are measured from its outer edges, the
   spacing inside it stays, and each cabinet's own automatic end panel pieces go along.

   A move set is the picked cabinets on the picked one's wall side (just that cabinet when it is the only one picked),
   plus the automatic panel pieces (c.autoOf) of each. Everything about where the set can go is worked out with the set
   left out of the room, cabinet by cabinet, so a base and an upper in one set each keep clear of what is beside them. */
'use strict';

// The cabinets that move when c is moved: every picked cabinet on c's wall side, or c alone.
function moveSet(c) {
  if (!c) return [];
  const m = typeof multiIds === 'function' ? multiIds() : [];
  if (!c.wall || m.length < 2 || !m.includes(c.id)) return [c];
  const sd = c.side || 1, cs = m.map(cab).filter(k => k && k.wall === c.wall && (k.side || 1) === sd);
  // A picked automatic panel piece whose cabinet is picked too just goes along with it (moveAll).
  const out = cs.filter(k => !(k.autoOf && cs.some(x => x.id === k.autoOf)));
  return out.length ? out : [c];
}
// The set and every automatic end panel piece standing at one of its cabinets' ends. The pieces move with it but don't
// count for where it can go: an automatic panel shows only where its end has room (as for one cabinet since 0.64.280).
function moveAll(cs) {
  const ids = new Set(cs.map(k => k.id));
  return [...cs, ...S.cabinets.filter(k => k.autoOf && ids.has(k.autoOf) && !ids.has(k.id))];
}
// Several picked cabinets on one wall side, moved as one: the item bar shows the position tools for the group.
const isGroupMove = c => moveSet(c).length > 1;
// Picked cabinets spread over more than one wall side: they can't move along one wall together.
function groupSplit() {
  const cs = (typeof multiIds === 'function' ? multiIds() : []).map(cab).filter(Boolean); if (cs.length < 2) return false;
  return cs.some(k => !k.wall || k.wall !== cs[0].wall || (k.side || 1) !== (cs[0].side || 1));
}
// Runs fn with these cabinets out of the room, so nothing in the set is in its own way.
function withoutSet(all, fn) {
  const keep = S.cabinets, ids = new Set(all.map(k => k.id));
  S.cabinets = keep.filter(k => !ids.has(k.id));
  try { return fn(); } finally { S.cabinets = keep; }
}
// Ends of the set's run (viewer's L / R) that another cabinet of the set covers: no wall filler goes there.
function innerEnds(all, k) {
  const lo = Math.min(...all.map(x => x.off)), hi = Math.max(...all.map(x => x.off + x.w)), e = 0.01, sd = k.side || 1;
  const out = new Set();
  if (k.off > lo + e) out.add(sd === 1 ? 'L' : 'R');
  if (k.off + k.w < hi - e) out.add(sd === 1 ? 'R' : 'L');
  return out;
}

/* ----- Where the set is: the smallest distance of any of its cabinets, so it reads from the set's outer edges ----- */
// 0.64.523: measured from the outside of a cabinet's end panel at that end (endPanelOut, layout.js), not its box. The panels
// are worked out with the set still in the room: left out, a cabinet would have no neighbours and no panel pieces.
function setFromEndOf(c, end) { const cs = moveSet(c), pt = cs.map(k => endPanelOut(k, end)); return withoutSet(moveAll(cs), () => Math.min(...cs.map((k, i) => fromEnd(k, end) - pt[i]))); }
function setGapOf(c, end) { const cs = moveSet(c), pt = cs.map(k => endPanelOut(k, end)); return withoutSet(moveAll(cs), () => Math.max(0, Math.min(...cs.map((k, i) => openGap(k, end) - pt[i])))); }
// Nothing but the wall on that side of the set: the opening is the wall, so it works like From left / From right.
const setGapIsWall = (c, end) => Math.abs(setGapOf(c, end) - setFromEndOf(c, end)) < 0.01;
// Range of the slider: how far the set's left edge can be from the left wall.
const setSlideSpan = c => Math.max(0, setFromEndOf(c, 'L') + setFromEndOf(c, 'R'));
// Along the wall, a viewer's-end distance change of v turns into this much change of off.
const endSign = (c, end) => ((c.side || 1) === 1) === (end === 'L') ? 1 : -1;

/* ----- Moving it ----- */
// Shifts every piece of the set by d along the wall. An automatic panel piece keeps following its cabinet.
function shiftSet(all, d) {
  if (!d) return;
  all.forEach(k => { k.off = r3(k.off + d); });
  all.forEach(k => { if (k.autoOf && k.autoSig) k.autoSig = [k.wall, k.side, k.off, k.w, k.h, k.d, k.elev, k.outset || 0].map(v => typeof v === 'number' ? r3(v) : v).join('|'); });
}
// The shift nearest to want that keeps every cabinet of the set clear of the rest (findFree for a whole set), or null.
function freeShift(cs, want) {
  const k0 = cs[0], w = k0 && wall(k0.wall); if (!w) return null;
  const L = wg(w).L, e = 0.005;
  return withoutSet(moveAll(cs), () => {
    let lo = -Infinity, hi = Infinity; const bl = [];
    cs.forEach(k => {
      lo = Math.max(lo, -k.off); hi = Math.min(hi, L - k.w - k.off);
      blockedOffs(k, k.wall, k.side, k.id, innerEnds(cs, k)).forEach(([x0, x1]) => bl.push([x0 - k.off, x1 - k.off]));
    });
    if (hi < lo - e) return null;
    const ok = v => v >= lo - e && v <= hi + e && !bl.some(([x0, x1]) => v > x0 + e && v < x1 - e);
    const cands = [Math.max(lo, Math.min(hi, want)), lo, hi, ...bl.flatMap(([x0, x1]) => [x0, x1])].filter(ok);
    if (!cands.length) return null;
    return cands.reduce((b, v) => Math.abs(v - want) < Math.abs(b - want) ? v : b);
  });
}
// Moves c's set by want along the wall to the nearest free spot. Nothing free anywhere: it goes where asked and shows
// red (0.62.4: an edit is never refused). Returns { moved, want, got } in inches along the wall.
function moveSetBy(c, want) {
  const cs = moveSet(c), f = freeShift(cs, want), got = f === null ? want : f;
  shiftSet(moveAll(cs), got);
  return { want, got, free: f !== null };
}
// What the item bar says after a move: '' when it landed where asked.
function moveNote(c, r) {
  if (!r.free) { const cs = moveSet(c), bad = cs.find(k => k.wall && conflicts(k)); return bad ? overlapSay(bad) : ''; }
  return Math.abs(r.got - r.want) > 0.01 ? 'Another cabinet or wall is in the way, so it moved to the nearest free spot.' : '';
}
// The set v from the viewer's left or right wall (From left wall / From right wall).
// 0.64.523: a panel comes or goes with the move (an end set against the wall needs none; one moved off the wall shows and
// gets one), so the distance is checked again after the move and the set steps once more to land on v.
function moveSetTo(c, end, v, at) {
  const r = moveSetBy(c, endSign(c, end) * (v - at(c, end)));
  if (!r.free || Math.abs(r.got - r.want) > 0.01) return r;
  const d = v - at(c, end); if (Math.abs(d) < 0.01) return r;
  const r2 = moveSetBy(c, endSign(c, end) * d);
  return { want: r.want + r2.want, got: r.got + r2.got, free: r2.free };
}
function moveSetFromEnd(c, end, v) { return moveSetTo(c, end, v, setFromEndOf); }
// The set v from whatever is next to it on that side (Left opening / Right opening).
function moveSetGap(c, end, v) { return moveSetTo(c, end, v, setGapOf); }
// Centered on the whole wall, or in the opening it stands in.
function centerSet(c, inOpening) {
  const at = e => inOpening ? setGapOf(c, e) : setFromEndOf(c, e), d = () => endSign(c, 'L') * (at('R') - at('L')) / 2;
  const r = moveSetBy(c, d());
  // A panel that came or went with the move (0.64.523): one more step to even it up.
  if (!r.free || Math.abs(r.got - r.want) > 0.01) return r;
  const d2 = d(); if (Math.abs(d2) < 0.01) return r;
  const r2 = moveSetBy(c, d2);
  return { want: r.want + r2.want, got: r.got + r2.got, free: r2.free };
}
// A cabinet set a distance off a wall gets a filler that fills that gap; flush to the wall it needs none. For a set, the
// cabinet at that end of it gets it.
function setEndFiller(c, end, v) {
  const all = moveSet(c), lo = Math.min(...all.map(k => k.off)), hi = Math.max(...all.map(k => k.off + k.w));
  const atLow = endSign(c, end) > 0;
  all.filter(k => atLow ? Math.abs(k.off - lo) < 0.01 : Math.abs(k.off + k.w - hi) < 0.01).forEach(k => {
    if (k['fill' + end] !== 'off') k['fill' + end] = v > 0.01 ? 'on' : '';
  });
}
// Arrow keys in the plan: the picked cabinet (or group) steps along its wall the way the arrow points on screen.
function nudgeKey(e) {
  if (ui.viewMode !== 'plan' || !ui.sel || ui.sel.type !== 'cab') return false;
  const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!v) return false;
  const c = cab(ui.sel.id), w = c && wall(c.wall); if (!w) return false;
  const u = wg(w).u, along = v[0] * u.x + v[1] * u.y; if (Math.abs(along) < 0.3) return false;
  e.preventDefault();
  const step = e.shiftKey ? 1 / 16 : 0.5;
  let r; mutate(() => { r = moveSetBy(c, Math.sign(along) * step); });
  const n = moveNote(c, r); if (n) flash(n);
  return true;
}
