// Cabinet size priority for bid imports (0.64.489, Ayden 2026-12-16, Covered Bridge scullery oven wall: "the best thing
// we can do if we get issues like this is to set a priority on cabinets, like the regular wall cabinet ... least
// priority since there's no restriction on size ... the tall double oven cab has the most priority since it can not
// change size by very much at all, and can not shrink unless specifically specified, these would just be rules for the
// bid reader not for when we design things"). LARKUL bid rules 3.14 hold the same ladder for the reader; this is the
// one place an imported job applies it, after the rows are placed and before the column and run-end line-ups.
//
// The ladder, highest first (a box only ever gives way to one above it):
//   5  a tall that holds an appliance (oven / microwave tower): never narrower than the appliance in it
//   4  other appliance boxes (microwave drawer base: down to the appliance), sink bases, other talls, corner pieces,
//      panels (they keep their thickness and only move)
//   3  bases and vanities
//   2  fillers: grow or shrink freely, never under 3/4" (there is always filler space)
//   1  plain wall cabinets (uppers, stackers, garages): the first to grow or shrink
// Standing appliances, windows and walls never move.
//
// What it does, per wall face:
//  1. An appliance box narrower than its appliance (a 29" tower for 30" double ovens) grows to it: into free wall first,
//     then by pushing the boxes beside it, each lower one giving up width (lowest first along the push) and anything at
//     its minimum or a panel moving over. Notes that say it is narrower on purpose ("narrower per", "as printed") keep it.
//  2. Two boxes that run into each other: the lower one gives way the same way.
//  3. An upper over a base, both edges within 1" of the base's: the plans drew one column, so the upper takes the base's
//     x and width (garages and hutches under uppers are lined up by bidUnderUpper).
// Returns { grown, fixed, aligned, notes }.
'use strict';

const BID_FIT_FIXED = new Set(['dw', 'range', 'fridge', 'ucfridge', 'washer', 'dryer', 'window']);
const BID_FIT_INSIDE = new Set(['oven', 'mw', 'mwdrawer', 'steam', 'warmer', 'coffee']);
const bidFitTx = c => [c.name, c.libId, c.moz, c.notes].filter(Boolean).join(' ').toLowerCase();
const bidFitFiller = c => !c.made && !!((c.moz && /filler|btf|frost-(wall|btf|bth)-/.test(c.moz) && !/corner-filler/.test(c.moz)) || /\bfiller\b/i.test(c.name || ''));
const bidFitKeep = c => /\bnarrower\b|\bas printed\b|\bkeeps? (?:the |its )?print/i.test(c.notes || '');

// The width the appliance in a box needs: an appliance fixture set in it, or the size its notes give
// ("for 30in double ovens", "30\" DBL OVENS", "24in microwave drawer"). 0 when it holds none.
function bidFitNeed(c, fixtures) {
  if (c.made || bidFitFiller(c)) return 0;
  let need = 0;
  (fixtures || []).forEach(f => {
    if (!BID_FIT_INSIDE.has(f.kind) || f.wall !== c.wall || (+f.side || 1) !== (+c.side || 1)) return;
    const o = Math.min(f.off + f.w, c.off + c.w) - Math.max(f.off, c.off);
    const fe = +f.elev || 0, v = Math.min(fe + (+f.h || 0), (+c.elev || 0) + c.h) - Math.max(fe, +c.elev || 0);
    if (o >= 0.5 * f.w && v > 0.5) need = Math.max(need, +f.w || 0);
  });
  const t = String(c.notes || '').toLowerCase().replace(/[”″]/g, '"');
  const re = /\b(\d{2}(?:\.\d+)?)\s*(?:in\b|"|-?inch\b)\s*(?:built[- ]in\s+|dbl\.?\s+|double\s+|single\s+|combo\s+|convection\s+|speed\s+|steam\s+|wall\s+)*(ovens?|microwave(?:\s+drawer)?|mw drawer)\b/g;
  for (let m; (m = re.exec(t));) { const n = +m[1]; if (n >= 15 && n <= 48) need = Math.max(need, n); }
  return need;
}
// Where a box stands on the ladder, and how narrow it may go.
function bidFitRank(c, need) {
  const t = bidFitTx(c);
  if (c.made === 'panel') return { pri: 4, min: c.w, panel: true };
  if (bidFitFiller(c)) return { pri: 2, min: 0.75 };
  if (/corner-filler|corner|blind/.test(t)) return { pri: 4, min: c.w };
  if (need) return { pri: c.cat === 'Tall' ? 5 : 4, min: need };
  if (c.cat === 'Tall') return { pri: 4, min: 12 };
  if (/sink/.test(t) && c.cat !== 'Wall') return { pri: 4, min: c.w };
  if (c.cat === 'Wall') return /hood|microwave/.test(t) ? { pri: 3, min: 9 } : { pri: 1, min: 9 };
  return { pri: 3, min: 9 };
}

// The pieces on one wall face that take part: cabinets (not automatic panels, not floating shelves) and the standing
// appliances and windows, which never move.
function bidFitPieces(rm, wallId, side, B) {
  const fx = rm.fixtures || [];
  const cabs = (rm.cabinets || []).filter(c => c.wall === wallId && (+c.side || 1) === side && !c.autoOf && c.w > 0
    && !(typeof isFloatShelf === 'function' && isFloatShelf(c)))
    .map(c => {
      const need = bidFitNeed(c, fx), rk = bidFitRank(c, need);
      // Its own end panels (a tall's panel through the counter) stand beside the box and take wall space with it.
      let pl = 0, ph = 0;
      try { (typeof panelSpans === 'function' ? withRoom(rm, () => panelSpans(c, false)) : []).forEach(({ a: [a0, a1] }) => {
        if (a1 <= c.off + 0.01) pl = Math.max(pl, a1 - a0); else ph = Math.max(ph, a1 - a0); }); } catch (_) { pl = ph = 0; }
      return { c, need, ...rk, own: rk.pri, min: rk.min + pl + ph, pl, ph, lo: c.off - pl, hi: c.off + c.w + ph, e0: +c.elev || 0, e1: (+c.elev || 0) + c.h };
    });
  const fixed = fx.filter(f => BID_FIT_FIXED.has(f.kind) && f.wall === wallId && (+f.side || 1) === side && f.w > 0)
    .map(f => ({ f, pri: 99, min: f.w, lo: f.off, hi: f.off + f.w, e0: +f.elev || 0, e1: (+f.elev || 0) + (+f.h || 0) }));
  // An upper drawn over a base as one column (both sides within 1") stands with the base: it moves with it, and only
  // gives width as the base would. A garage and the upper over it are both plain wall cabinets: either gives.
  cabs.forEach(U => {
    if (U.c.cat !== 'Wall' || U.pri !== 1) return;
    const b = cabs.filter(p => p !== U && p.c.cat !== 'Wall' && p.e0 < 1 && p.e1 <= U.e0 + 0.5).find(p => Math.abs(p.c.off - U.c.off) <= 1 && Math.abs(p.c.off + p.c.w - U.c.off - U.c.w) <= 1);
    if (b) U.pri = Math.max(U.pri, b.pri);
  });
  // The run on a wall joined at either end fills the corner as deep as its own cabinets: nothing is pushed into it.
  const corner = [];
  const w = (rm.walls || []).find(x => x.id === wallId);
  if (w && B) [[w.x1, w.y1, 0], [w.x2, w.y2, 1]].forEach(([x, y, atEnd]) => (rm.walls || []).forEach(o => {
    if (o === w || o.hidden) return;
    const oAt = Math.hypot(o.x1 - x, o.y1 - y) < 1 ? 0 : Math.hypot(o.x2 - x, o.y2 - y) < 1 ? 1 : -1; if (oAt < 0) return;
    const Lo = Math.hypot(o.x2 - o.x1, o.y2 - o.y1), to = (+o.thick || 0) / 2;
    (rm.cabinets || []).filter(k => k.wall === o.id && !k.autoOf && k.w > 0 && (oAt ? k.off + k.w >= Lo - to - 1 : k.off <= to + 1)).forEach(k => {
      const deep = (+k.d || 0) + (+k.outset || 0) + 1, e0 = +k.elev || 0, e1 = e0 + (+k.h || 0);
      const mine = cabs.filter(p => Math.min(p.e1, e1) - Math.max(p.e0, e0) > 0.01);
      let lo = atEnd ? B[1] - deep : B[0], hi = atEnd ? B[1] : B[0] + deep;
      if (atEnd) lo = Math.max(lo, ...mine.map(p => p.hi)); else hi = Math.min(hi, ...mine.map(p => p.lo));
      if (hi - lo > 0.05) corner.push({ pri: 99, min: 0, lo, hi, e0, e1 });
    });
  }));
  return cabs.concat(fixed, corner);
}
const bidFitV = (a, b) => Math.min(a.e1, b.e1) - Math.max(a.e0, b.e0) > 0.01;

// Moves the edge of X on one side (dir +1 right, -1 left) out to E, pushing what is beyond it. A piece pushed gives up
// width when it ranks t or lower on the ladder and is over its minimum, else it moves over; a piece at or above xPri, a
// standing appliance or the wall's end stops it. Returns the new { lo, hi } of every piece, or null when it can't be done.
// bidFitTry asks t = 1 first, then 2..., so the lowest boxes give way first and the ones above them only move.
function bidFitPush(pieces, X, dir, E, xPri, B, t) {
  const st = new Map(pieces.map(p => [p, { lo: p.lo, hi: p.hi }]));
  const u = (p, s) => dir > 0 ? { n: s.lo, f: s.hi } : { n: -s.hi, f: -s.lo };   // near / far edge going outward
  const mid = p => dir * (p.lo + p.hi) / 2;
  const put = (p, n, f) => st.set(p, dir > 0 ? { lo: n, hi: f } : { lo: -f, hi: -n });
  { const s = u(X, st.get(X)); put(X, s.n, dir * E); }
  const end = dir > 0 ? B[1] : -B[0];                  // the wall's end, going outward
  if (dir * E > end + 0.05) return null;
  const queue = [X];
  for (let guard = 0; queue.length && guard < 500; guard++) {
    const Y = queue.shift(), y = u(Y, st.get(Y));
    for (const Z of pieces) {
      if (Z === Y || Z === X || mid(Z) <= mid(Y) || !bidFitV(Y, Z)) continue;
      const z = u(Z, st.get(Z)), need = y.f - z.n;
      if (need <= 0.01) continue;
      if (Z.pri >= xPri) return null;
      const w = z.f - z.n, give = Z.panel || Z.pri > t ? 0 : Math.max(0, Math.min(need, w - Z.min));
      const nf = z.f + need - give;
      if (nf > Math.max(end, u(Z, { lo: Z.lo, hi: Z.hi }).f) + 0.05) return null;   // past the wall (unless it already was)
      put(Z, z.n + need, nf);
      queue.push(Z);
    }
  }
  return st;
}
function bidFitTry(pieces, X, dir, E, B) {
  for (let t = 1; t < X.pri; t++) { const st = bidFitPush(pieces, X, dir, E, X.pri, B, t); if (st) return { st, t }; }
  return null;
}
function bidFitApply(st, moved) {
  st.forEach((s, p) => {
    if (Math.abs(s.lo - p.lo) < 0.001 && Math.abs(s.hi - p.hi) < 0.001) return;
    if (!p.c) return;                                      // appliances and corners never move (they block before this)
    p.c.off = r3(s.lo + p.pl); p.c.w = r3(s.hi - p.ph - s.lo - p.pl); p.lo = s.lo; p.hi = s.hi; moved.add(p.c);
  });
}

function bidFitRuns(rooms) {
  const out = { grown: 0, fixed: 0, aligned: 0, notes: [] };
  const lbl = c => `${c.name || 'cabinet'} ${fmtLen(c.w)}`;
  (rooms || []).forEach(rm => {
    const walls = (rm.walls || []).filter(w => !w.hidden);
    walls.forEach(w => [1, -1].forEach(side => {
      // The run stops at the face of a wall joined at either end, else at the wall's end.
      const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1), t = (+w.thick || 0) / 2;
      const joined = (x, y) => walls.some(o => o !== w && [[o.x1, o.y1], [o.x2, o.y2]].some(([a, b]) => Math.hypot(a - x, b - y) < 1));
      const B = [joined(w.x1, w.y1) ? t : 0, L - (joined(w.x2, w.y2) ? t : 0)];
      const pieces = bidFitPieces(rm, w.id, side, B); if (!pieces.some(p => p.c)) return;
      const moved = new Set();
      // 1. Appliance boxes hold the appliance's width.
      pieces.filter(p => p.c && p.need && p.need > p.c.w + 0.05 && p.need - p.c.w <= 6 && !bidFitKeep(p.c)).sort((a, b) => b.pri - a.pri).forEach(X => {
        const g = X.need - X.c.w, was = X.c.w;
        // Free wall first: each side alone, then both sides together (half each), keeping the side that pushes least.
        const tries = [];
        [1, -1].forEach(dir => { const r = bidFitTry(pieces, X, dir, dir > 0 ? X.hi + g : X.lo - g, B); if (r) tries.push(r); });
        const cost = r => { let n = r.t * 1000; r.st.forEach((s, p) => { if (p !== X) n += Math.abs((s.hi - s.lo) - (p.hi - p.lo)) * (10 - Math.min(p.pri, 9)) + (Math.abs(s.lo - p.lo) > 0.001 ? 0.01 : 0); }); return n; };
        let best = (tries.sort((a, b) => cost(a) - cost(b))[0] || {}).st;
        if (!best) {
          const r = bidFitTry(pieces, X, 1, X.hi + g / 2, B);
          if (r) { const lo = { ...X, lo: X.lo, hi: r.st.get(X).hi }; const pp = pieces.map(p => p === X ? lo : { ...p, ...r.st.get(p) }); const l = bidFitTry(pp, lo, -1, X.lo - g / 2, B);
            if (l) { best = new Map(); pieces.forEach((p, i) => best.set(p, l.st.get(pp[i]))); } }
        }
        if (!best) { out.notes.push(`${rm.name}: ${lbl(X.c)} holds a ${fmtLen(X.need)} appliance but there is no room beside it to grow, check it`); return; }
        bidFitApply(best, moved); out.grown++;
        out.notes.push(`${rm.name}: ${X.c.name || 'cabinet'} ${fmtLen(was)} -> ${fmtLen(X.c.w)} to hold its ${fmtLen(X.need)} appliance`);
      });
      // 2. Boxes that run into each other: the lower one gives way.
      const sorted = () => pieces.filter(p => p.c).sort((a, b) => a.lo - b.lo);
      for (let pass = 0; pass < 3; pass++) {
        let any = false;
        const list = sorted();
        for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
          const A = list[i], Z = list[j], ov = Math.min(A.hi, Z.hi) - Math.max(A.lo, Z.lo);
          if (ov <= 0.1 || !bidFitV(A, Z) || A.pri === Z.pri || ov >= Math.min(A.hi - A.lo, Z.hi - Z.lo) - 0.1) continue;
          const X = A.pri > Z.pri ? A : Z, dir = X === A ? 1 : -1;
          const r = bidFitTry(pieces, X, dir, dir > 0 ? X.hi : X.lo, B);
          if (!r) continue;
          bidFitApply(r.st, moved); any = true; out.fixed++;
        }
        if (!any) break;
      }
      // 3. Uppers over a base drawn as one column take the base's x and width.
      pieces.forEach(U => {
        if (!U.c || U.c.cat !== 'Wall' || U.own !== 1 || bidFitKeep(U.c) || /\b(step|steps|stepped|set ?back|held back|inset from)\b/i.test(U.c.notes || '')) return;
        const under = pieces.filter(p => p.c && p !== U && p.e1 <= U.e0 + 0.5 && Math.min(p.hi, U.hi) - Math.max(p.lo, U.lo) > 0.5 * (U.hi - U.lo));
        const top = under.sort((a, b) => b.e1 - a.e1)[0];
        if (!top || top.c.cat === 'Wall' || top.e0 > 1) return;                     // a garage or hutch under it: bidUnderUpper
        const d0 = Math.abs(top.c.off - U.c.off), d1 = Math.abs(top.c.off + top.c.w - U.c.off - U.c.w);
        if (d0 > 1 || d1 > 1 || (d0 < 0.05 && d1 < 0.05)) return;
        if (pieces.some(p => p !== U && p !== top && bidFitV(p, U) && p.lo < top.c.off + top.c.w + U.ph - 0.05 && top.c.off - U.pl < p.hi - 0.05)) return;
        const b0 = top.c.off, b1 = top.c.off + top.c.w;
        U.c.off = r3(b0); U.c.w = r3(b1 - b0); U.lo = b0 - U.pl; U.hi = b1 + U.ph; out.aligned++;
      });
    }));
  });
  return out;
}
