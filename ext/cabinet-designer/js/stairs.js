// Stairs (0.64.107, Ayden 2026-12-01: "i also want stairs i can add so i can properly map out buildings, maybe we can
// have people go up the stairs into other rooms as well").
// A stair is an appliance-like piece on a wall of the room it starts in (kind 'stair'): straight, L-shaped (a landing,
// then the second flight turns out from the wall) or U-shaped (a landing, then back the other way). It climbs from this
// room's floor to the floor of the room it Leads up to, where it comes up through an opening in the floor (kind
// 'stairhole', on a wall of that room, made for it). Like a joined doorway, the stair and its opening put the two rooms
// together: the upstairs room stands over this one with the opening right over the stair, as high up as the stair
// climbs (house.js houseOf; M.z is how high a room's floor is). Walk climbs the stairs and carries on in the room
// upstairs (walk3d.js).
// Size is worked out from the steps: the floor-to-floor height, how many risers (7 3/4" at most each unless typed), the
// tread depth and the stair's width. Never on the cut list or the price (Ayden can ask for that later).
// The stair's own frame, used everywhere here: a runs along the wall from the left end to the right as seen from the
// room facing the wall, b out from the wall's face into the room, heights up from the floor.
'use strict';
const STAIR_SHAPES = [['straight', 'Straight'], ['L', 'L-shaped (turns at a landing)'], ['U', 'U-shaped (turns back at a landing)'], ['drawn', 'Drawn on the plan (any turns and landings)']];
// 0.64.645: legs (a drawn stair's flights and landings, stairs.js stairDrawn) and outset (how far out from the wall's
// face the stair stands; below 0 it reaches through or behind the wall) go to the opening upstairs too.
const STAIR_KEYS = ['shape', 'sw', 'run', 'n', 'turn', 'h', 'up', 'rail', 'legs', 'outset', 'rs', 'under'];
// 0.64.647 (Ayden 2026-12-21, Tracy Argyle: "match the railing on those stairs of the picture"): the railing's look.
// 'iron': stained wood handrail, square wood newel posts with a cap, black wrought-iron balusters with an S bend.
const STAIR_RAILS = [['', 'Wood rail, white balusters'], ['iron', 'Wood rail and newels, black iron balusters']];
const STAIR_GAP = 4;          // between the two flights of a U stair
const STAIR_RISE = 7.75;      // the most each step goes up when the number of steps is left to work out
const isStair = f => !!f && (f.kind === 'stair' || f.kind === 'stairhole');
const stClamp = (v, a, b) => Math.max(a, Math.min(b, v));
// How far out from its wall's face a stair (or its opening upstairs) stands: f.outset, any amount (0.64.645).
const stairOut = f => +(f && f.outset) || 0;

function stairDims(s) {
  const h = Math.max(12, +s.h || 108), run = stClamp(+s.run || 10, 6, 18), sw = stClamp(+s.sw || 36, 18, 120);
  const legs0 = s.shape === 'drawn' ? stairLegsOk(s.legs) : null, F = legs0 ? legs0.filter(g => g.k > 0).length : 1;
  const n = stClamp(Math.round(+s.n) || Math.ceil(h / STAIR_RISE - 1e-6), 2 * F, Math.max(60, 2 * F));
  const shape = legs0 ? 'drawn' : s.shape === 'L' || s.shape === 'U' ? s.shape : 'straight';
  const n1 = shape === 'straight' || shape === 'drawn' ? n : stClamp(Math.round(+s.turn) || Math.ceil(n / 2), 1, n - 1);
  const d = { h, run, sw, n, r: h / n, shape, n1, n2: n - n1, up: s.up === 'L' && shape !== 'drawn' ? 'L' : 'R', gap: STAIR_GAP, rail: s.rail === 'none' ? 'none' : 'open', rs: s.rs === 'iron' ? 'iron' : '', under: s.under === 'wall' ? 'wall' : '' };
  // A drawn stair's treads, flight by flight: the steps (all but one riser per flight) shared out in the same
  // proportion as the flights' own counts (stored k), at least one tread each.
  if (legs0) { const ks = stairShare(n - F, legs0.filter(g => g.k > 0).map(g => g.k)); let i = 0; d.legs = legs0.map(g => g.k > 0 ? { ang: g.ang, k: ks[i++] } : { ang: g.ang, k: 0, ext: g.ext }); d.flights = F; }
  else d.flights = shape === 'straight' ? 1 : 2;
  return d;
}
// A drawn stair's legs, cleaned: each runs square to its wall (ang 0, 90, 180 or 270 in the stair's frame), turns
// square or carries straight on (never doubles back), k treads (0: a level piece of landing ext long). The first and the
// last always have steps. null when there's nothing usable (the stair then draws straight).
function stairLegsOk(legs) {
  if (!Array.isArray(legs) || !legs.length) return null;
  const out = [];
  legs.forEach(g => {
    if (!g) return;
    const ang = ((Math.round((+g.ang || 0) / 90) * 90) % 360 + 360) % 360, k = Math.max(0, Math.round(+g.k || 0));
    const prev = out[out.length - 1];
    if (prev && Math.abs(((ang - prev.ang + 360) % 360) - 180) < 1) return;
    out.push(k > 0 ? { ang, k } : { ang, k: 0, ext: Math.max(0, +g.ext || 0) });
  });
  if (!out.length) return null;
  if (!(out[0].k > 0)) out[0] = { ang: out[0].ang, k: 1 };
  if (!(out[out.length - 1].k > 0)) out[out.length - 1] = { ang: out[out.length - 1].ang, k: 1 };
  return out;
}
// T shared out in proportion to the weights w (whole numbers, each at least 1, largest remainders first).
function stairShare(T, w) {
  if (!w.length) return [];
  const tot = w.reduce((a, b) => a + b, 0) || 1, n = Math.max(T, w.length), q = w.map(x => x * n / tot);
  const k = q.map(x => Math.max(1, Math.floor(x)));
  let left = n - k.reduce((a, b) => a + b, 0);
  const order = q.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]);
  for (let j = 0; left > 0; j++, left--) k[order[j % order.length][1]]++;
  for (let j = 0; left < 0 && j < 4 * k.length; j++) { const i = k.indexOf(Math.max(...k)); if (k[i] > 1) { k[i]--; left++; } }
  return k;
}

// Everything about a stair's shape, in its own frame (a, b): W x D (its footprint), the flights (each tread and riser
// comes from them), the landing, the opening in the floor above (hole), where that opening needs a guard rail upstairs
// (guards) and the walking line for the plan arrow (path).
function stairGeo(s) {
  const d = stairDims(s), { run, sw, n, r, n1, n2, gap } = d;
  if (d.shape === 'drawn') return stairGeoDrawn(d);
  const fl = [], lands = [];
  let W, D, hole, guards, path;
  if (d.shape === 'straight') {
    W = (n - 1) * run; D = sw;
    fl.push({ p: [0, 0], dir: [1, 0], perp: [0, 1], k: n - 1, z0: 0, open: [sw] });
    hole = [[0, 0], [W, 0], [W, D], [0, D]];
    guards = [[[0, sw], [W, sw]], [[0, 0], [0, sw]]];
    path = [[0, sw / 2], [W, sw / 2]];
  } else if (d.shape === 'L') {
    const L1 = (n1 - 1) * run; W = L1 + sw; D = sw + (n2 - 1) * run;
    fl.push({ p: [0, 0], dir: [1, 0], perp: [0, 1], k: n1 - 1, z0: 0, open: [sw] });
    lands.push({ a0: L1, a1: W, b0: 0, b1: sw, top: n1 * r, rails: [[[W, 0], [W, sw]]] });
    fl.push({ p: [L1, sw], dir: [0, 1], perp: [1, 0], k: n2 - 1, z0: n1 * r, open: [0, sw] });
    if (n2 > 1) {
      hole = [[0, 0], [W, 0], [W, D], [L1, D], [L1, sw], [0, sw]];
      guards = [[[W, 0], [W, D]], [[L1, sw], [L1, D]], [[0, sw], [L1, sw]], [[0, 0], [0, sw]]];
    } else {
      hole = [[0, 0], [W, 0], [W, D], [0, D]];
      guards = [[[W, 0], [W, D]], [[0, sw], [L1, sw]], [[0, 0], [0, sw]]];
    }
    path = [[0, sw / 2], [L1 + sw / 2, sw / 2], [L1 + sw / 2, D]];
  } else {
    const L1 = (n1 - 1) * run, sh = Math.max(0, (n2 - 1) * run - L1), b2 = sw + gap;
    W = sh + L1 + sw; D = 2 * sw + gap;
    const ax = sh + L1 - (n2 - 1) * run;
    fl.push({ p: [sh, 0], dir: [1, 0], perp: [0, 1], k: n1 - 1, z0: 0, open: [sw] });
    lands.push({ a0: sh + L1, a1: W, b0: 0, b1: D, top: n1 * r, rails: [[[W, 0], [W, D]]] });
    fl.push({ p: [sh + L1, b2], dir: [-1, 0], perp: [0, 1], k: n2 - 1, z0: n1 * r, open: [0, sw] });
    if (ax > 0.5) {
      hole = [[0, 0], [W, 0], [W, D], [ax, D], [ax, b2], [0, b2]];
      guards = [[[W, 0], [W, D]], [[ax, D], [W, D]], [[0, b2], [ax, b2]], [[0, 0], [0, b2]]];
    } else {
      hole = [[0, 0], [W, 0], [W, D], [0, D]];
      guards = [[[W, 0], [W, D]], [[0, D], [W, D]], [[0, 0], [0, b2]]];
    }
    path = [[sh, sw / 2], [sh + L1 + sw / 2, sw / 2], [sh + L1 + sw / 2, b2 + sw / 2], [ax, b2 + sw / 2]];
  }
  // Going up to the left: everything mirrored end for end.
  const mx = d.up === 'L' ? a => W - a : a => a, mp = q => [mx(q[0]), q[1]];
  fl.forEach(f => { f.p = mp(f.p); if (d.up === 'L') f.dir = [-f.dir[0], f.dir[1]]; if (d.up === 'L') f.perp = [-f.perp[0], f.perp[1]]; });
  lands.forEach(l => { if (d.up === 'L') [l.a0, l.a1] = [W - l.a1, W - l.a0]; l.rails = l.rails.map(sg => sg.map(mp)); });
  return { d, W, D, flights: fl, lands, hole: hole.map(mp), guards: guards.map(sg => sg.map(mp)), path: path.map(mp) };
}
// 0.64.645 (Ayden 2026-12-22: "i want a way of drawing stairs"): a stair drawn on the plan, leg by leg along its
// walking line. Each leg is a flight (k treads, its last riser up to the landing or the floor above) or a level piece of
// landing (k 0, ext long); where two legs meet there is a square landing as wide as the stair. Worked out from the bottom
// (the start at 0, 0 of the walking line) and then moved so the whole stair sits in a box from (0, 0) to (W, D) like the
// other shapes; org is where the start went. Railings on both open sides of each flight and round each landing (the
// sides against a wall are left off where it's drawn: stairRailFree).
function stairGeoDrawn(d) {
  const { run, sw, r } = d, fl = [], lands = [], rects = [], path = [[0, 0]];
  const add = (p, q, k) => [p[0] + q[0] * k, p[1] + q[1] * k];
  const rect = (c0, u, L) => { const v = [-u[1], u[0]], a = add(c0, v, -sw / 2), b = add(add(c0, u, L), v, sw / 2); return { a0: Math.min(a[0], b[0]), a1: Math.max(a[0], b[0]), b0: Math.min(a[1], b[1]), b1: Math.max(a[1], b[1]) }; };
  const unit = g => { const t = g.ang * Math.PI / 180; return [Math.round(Math.cos(t)), Math.round(Math.sin(t))]; };
  let c = [0, 0], z = 0, top = null;
  d.legs.forEach((g, i) => {
    const u = unit(g), v = [-u[1], u[0]], last = i === d.legs.length - 1;
    const s0 = i > 0 ? add(c, u, sw / 2) : c;
    if (g.k > 0) {
      const L = g.k * run;
      fl.push({ p: add(s0, v, -sw / 2), dir: u, perp: v, k: g.k, z0: z, open: [0, sw] });
      rects.push(rect(s0, u, L));
      z += (g.k + 1) * r; c = add(s0, u, L);
      if (last) top = [add(c, v, -sw / 2), add(c, v, sw / 2)];
    } else {
      c = add(s0, u, g.ext);
      if (g.ext > 0.01) { const R = rect(s0, u, g.ext); rects.push(R); lands.push({ ...R, top: z, rails: [[add(s0, v, -sw / 2), add(c, v, -sw / 2)], [add(s0, v, sw / 2), add(c, v, sw / 2)]] }); }
    }
    if (!last) {
      // The landing where this leg meets the next: a square round the turn, its railing on the sides nobody walks
      // in or out of.
      const V = add(c, u, sw / 2), nx = unit(d.legs[i + 1]), R = rect(add(c, u, 0), u, sw);
      const sides = [[u, 1], [[-u[0], -u[1]], 0], [v, 2], [[-v[0], -v[1]], 3]], rails = [];
      sides.forEach(([dir]) => {
        if (dir[0] === -u[0] && dir[1] === -u[1]) return;
        if (dir[0] === nx[0] && dir[1] === nx[1]) return;
        const m = add(V, dir, sw / 2), w = [-dir[1], dir[0]];
        rails.push([add(m, w, -sw / 2), add(m, w, sw / 2)]);
      });
      rects.push(R); lands.push({ ...R, top: z, rails });
      c = V;
    }
    path.push(c);
  });
  // Into its box.
  const A0 = Math.min(...rects.map(q => q.a0)), B0 = Math.min(...rects.map(q => q.b0));
  const W = Math.max(...rects.map(q => q.a1)) - A0, D = Math.max(...rects.map(q => q.b1)) - B0, mv = p => [p[0] - A0, p[1] - B0];
  fl.forEach(f => { f.p = mv(f.p); });
  lands.forEach(l => { l.a0 -= A0; l.a1 -= A0; l.b0 -= B0; l.b1 -= B0; l.rails = l.rails.map(sg => sg.map(mv)); });
  rects.forEach(q => { q.a0 -= A0; q.a1 -= A0; q.b0 -= B0; q.b1 -= B0; });
  // The opening upstairs: everything the stair covers, one outline; its guard rail all round but where you step off.
  const hole = stairUnion(rects), tp = top && top.map(mv);
  const onTop = p => { if (!tp) return false; const [a, b] = tp, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / L < 0.5; };
  const guards = hole.map((p, i) => [p, hole[(i + 1) % hole.length]]).filter(([p, q]) => !(onTop(p) && onTop(q)));
  return { d, W, D, flights: fl, lands, hole, guards, path: path.map(mv), org: mv([0, 0]) };
}
// The outline of boxes { a0, a1, b0, b1 } that touch or overlap, as one polygon (its box when it can't be worked out).
function stairUnion(rects) {
  const box = () => { const a0 = Math.min(...rects.map(q => q.a0)), a1 = Math.max(...rects.map(q => q.a1)), b0 = Math.min(...rects.map(q => q.b0)), b1 = Math.max(...rects.map(q => q.b1)); return [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]; };
  if (typeof ClipperLib === 'undefined') return box();
  const SC = 1000, c = new ClipperLib.Clipper(), res = new ClipperLib.Paths();
  rects.forEach(q => c.AddPath([[q.a0, q.b0], [q.a1, q.b0], [q.a1, q.b1], [q.a0, q.b1]].map(([a, b]) => ({ X: Math.round(a * SC), Y: Math.round(b * SC) })), ClipperLib.PolyType.ptSubject, true));
  c.Execute(ClipperLib.ClipType.ctUnion, res, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
  if (res.length !== 1) return box();
  // Drop points in the middle of a straight edge.
  let pts = res[0].map(p => [p.X / SC, p.Y / SC]);
  pts = pts.filter((p, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]; return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 1e-6; });
  return pts.length > 2 ? pts : box();
}
// A point of a flight: s along it from its first riser, t across it (0 to its width).
const stFlPt = (f, s, t) => [f.p[0] + f.dir[0] * s + f.perp[0] * t, f.p[1] + f.dir[1] * s + f.perp[1] * t];
// The treads of a stair as boxes in its frame: { a0, a1, b0, b1, top, land }.
function stairTreads(G) {
  const { run, sw, r } = G.d, out = [];
  G.flights.forEach(f => {
    for (let i = 1; i <= f.k; i++) {
      const p = stFlPt(f, (i - 1) * run, 0), q = stFlPt(f, i * run, sw);
      out.push({ a0: Math.min(p[0], q[0]), a1: Math.max(p[0], q[0]), b0: Math.min(p[1], q[1]), b1: Math.max(p[1], q[1]), top: f.z0 + i * r });
    }
  });
  G.lands.forEach(l => out.push({ a0: l.a0, a1: l.a1, b0: l.b0, b1: l.b1, top: l.top, land: true }));
  return out;
}

/* ---------- Where it is ---------- */
// The stair's frame in its room's plan: plan point of (a, b), and the frame's origin and directions.
function stairFrame(f, w) {
  w = w || wall(f.wall); if (!w) return null;
  const g = wg(w), h = (w.thick || 4) / 2, s = f.side === 1 ? 1 : -1;
  const o = stairOut(f), pt = (a, b) => wallPt(w, g, s, s === 1 ? f.off + a : f.off + f.w - a, h + o + b);
  return { pt, o: pt(0, 0), u: s === 1 ? g.u : { x: -g.u.x, y: -g.u.y }, n: { x: g.n.x * s, y: g.n.y * s } };
}
// The same for a stair in room r (any room, not just the open one).
function stairFrameIn(r, f) { const w = (r.walls || []).find(x => x.id === f.wall); return w ? stairFrame(f, w) : null; }
// Where room B goes so that its stair piece g is right over (or under) piece f of room A: B's place in A's plan, with
// the height of its floor (z) over A's.
function stairJoinM(rA, f, rB, g) {
  const a = stairFrameIn(rA, f), b = stairFrameIn(rB, g); if (!a || !b) return null;
  const t = Math.atan2(a.u.y, a.u.x) - Math.atan2(b.u.y, b.u.x);
  const sq = v => Math.abs(v) < 1e-9 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-9 ? Math.sign(v) : v;
  const M = { c: sq(Math.cos(t)), s: sq(Math.sin(t)), x: 0, y: 0 }, p = m2pt(M, b.o.x, b.o.y);
  M.x = a.o.x - p.x; M.y = a.o.y - p.y;
  const st = f.kind === 'stair' ? f : g;
  M.z = (f.kind === 'stair' ? 1 : -1) * stairDims(st).h;
  return M;
}
// A stair and its opening upstairs only count as one where they really are one over the other in the scene.
function stairLiveAt(rA, f, MA, p, MB) {
  if (!MA || !MB) return false;
  const a = stairFrameIn(rA, f), b = stairFrameIn(p.r, p.g); if (!a || !b) return false;
  const qa = m2pt(MA, a.o.x, a.o.y), qb = m2pt(MB, b.o.x, b.o.y), st = f.kind === 'stair' ? f : p.g;
  return Math.hypot(qa.x - qb.x, qa.y - qb.y) < 2 && Math.abs(((MB.z || 0) - (MA.z || 0)) - (f.kind === 'stair' ? 1 : -1) * stairDims(st).h) < 1;
}

/* ---------- Size, links and the side panel ---------- */
// Sets its width and depth from its steps, and makes its other half (the opening upstairs, or the stair down) the same.
function stairFit(f) {
  if (!isStair(f)) return;
  const G = stairGeo(f); f.w = r3(G.W); f.d = r3(G.D); f.h = r3(G.d.h); f.elev = 0;
  // 0.64.645: a stair may run past either end of its wall (an open stair, or one drawn round a corner), as long as some
  // of it is still along the wall.
  const w = wall(f.wall); if (w) { const L = wg(w).L; f.off = r3(stClamp(f.off || 0, Math.min(0, 1 - f.w), Math.max(0, L - 1))); }
  const p = doorPartner(f); if (!p) return;
  STAIR_KEYS.forEach(k => { if (f[k] === undefined) delete p.g[k]; else p.g[k] = Array.isArray(f[k]) ? JSON.parse(JSON.stringify(f[k])) : f[k]; });
  p.g.w = f.w; p.g.d = f.d; p.g.elev = 0;
}
// A new opening for stair f in room r: on wall wid, else the wall with the same place in r's list as the stair's wall
// here (rooms drawn one over the other usually are), else r's longest wall. On the side facing into r.
function stairNewHole(f, r, wid) {
  const ws = (r.walls || []).filter(w => !w.hidden), i = S.walls.findIndex(w => w.id === f.wall);
  let w = wid ? ws.find(x => x.id === wid) : (r.walls || [])[i];
  if (!w || w.hidden || wg(w).L < f.w - 0.01) w = ws.slice().sort((a, b) => wg(b).L - wg(a).L)[0];
  if (!w) return null;
  const g = wg(w), L = g.L, m = roomMid(r), side = m && ((m.x - w.x1) * g.n.x + (m.y - w.y1) * g.n.y) < 0 ? -1 : 1;
  const o = { id: uid('fx'), kind: 'stairhole', lib: 'st-hole', wall: w.id, side, off: r3(stClamp(f.off || 0, 0, Math.max(0, L - f.w))), w: f.w, d: f.d, h: f.h, elev: 0 };
  STAIR_KEYS.forEach(k => { if (f[k] !== undefined) o[k] = Array.isArray(f[k]) ? JSON.parse(JSON.stringify(f[k])) : f[k]; });
  (r.fixtures = r.fixtures || []).push(o);
  return o;
}
// Leads up to (a stair) or Comes up from (an opening): links the other room's half back, or makes the opening upstairs.
function stairLink(f, roomId) {
  const here = S.roomId, old = roomById(f.leadsTo);
  if (old) (old.fixtures || []).forEach(g => { if (g.leadsDoor === f.id) { delete g.leadsTo; delete g.leadsDoor; } });
  // An opening upstairs left with no stairs is taken out (a hole in the floor with nothing coming up through it).
  if (old && f.kind === 'stair') stairDropHoles(old);
  delete f.leadsTo; delete f.leadsDoor;
  const r = roomById(roomId); if (!r || roomId === here) return;
  f.leadsTo = roomId;
  const want = f.kind === 'stair' ? 'stairhole' : 'stair', list = (r.fixtures || []).filter(g => g.kind === want);
  let g = list.find(x => x.leadsDoor === f.id) || list.find(x => !roomById(x.leadsTo));
  if (!g && f.kind === 'stair') g = stairNewHole(f, r);
  if (!g) return;
  g.leadsTo = here; g.leadsDoor = f.id; f.leadsDoor = g.id;
  if (f.kind === 'stair') stairFit(f); else withRoom(r, () => stairFit(g));
}
// Which opening upstairs the stair comes up through: any opening of that room, or a new one on one of its walls.
function stairMeetOpts(f) {
  const r = roomById(f.leadsTo); if (!r) return [];
  const want = f.kind === 'stair' ? 'stairhole' : 'stair', wn = w => 'Wall ' + ((r.walls || []).indexOf(w) + 1);
  const opts = (r.fixtures || []).filter(g => g.kind === want).map(g => {
    const w = (r.walls || []).find(x => x.id === g.wall), to = g.id !== f.leadsDoor && g.leadsDoor && roomById(g.leadsTo);
    return { v: g.id, l: `${want === 'stair' ? 'Stairs' : 'Opening'} on ${w ? wn(w) : 'no wall'}${to ? ` (now goes to ${to.name})` : ''}` };
  });
  if (f.kind === 'stair') (r.walls || []).filter(w => !w.hidden && wg(w).L >= f.w - 0.01).forEach(w => opts.push({ v: 'new:' + w.id, l: `New opening on ${wn(w)}` }));
  return f.leadsDoor && opts.some(o => o.v === f.leadsDoor) ? opts : [{ v: '', l: 'Pick where in ' + r.name }, ...opts];
}
function stairMeet(f, v) {
  const here = S.roomId, r = roomById(f.leadsTo); if (!r || r.id === here) return;
  const old = (r.fixtures || []).find(x => x.id === f.leadsDoor);
  if (old && old.leadsDoor === f.id) { delete old.leadsTo; delete old.leadsDoor; }
  delete f.leadsDoor;
  if (f.kind === 'stair') stairDropHoles(r, v);
  if (!v) return;
  const g = v.startsWith('new:') ? (f.kind === 'stair' ? stairNewHole(f, r, v.slice(4)) : null) : (r.fixtures || []).find(x => x.id === v);
  if (!g) return;
  const was = roomById(g.leadsTo), wd = was && (was.fixtures || []).find(x => x.id === g.leadsDoor);
  if (wd && wd.leadsDoor === g.id && wd !== f) delete wd.leadsDoor;
  g.leadsTo = here; g.leadsDoor = f.id; f.leadsDoor = g.id;
  if (f.kind === 'stair') stairFit(f); else withRoom(r, () => stairFit(g));
}
// Takes out the openings in room r that no stairs come up through any more (keep: one about to be picked).
function stairDropHoles(r, keep) {
  r.fixtures = (r.fixtures || []).filter(g => g.kind !== 'stairhole' || g.id === keep || (roomById(g.leadsTo) && (roomById(g.leadsTo).fixtures || []).some(x => x.id === g.leadsDoor && x.leadsDoor === g.id)));
}
// A stair field typed in the side panel or the item bar (forms.js). True when it was a stair field.
function stairSet(o, field, v) {
  if (!isStair(o)) return false;
  if (field === 'leadsTo') { stairLink(o, v); return true; }
  if (field === 'leadsDoor') { stairMeet(o, v); return true; }
  if (field === 'n' || field === 'turn') { if (+v > 0) o[field] = Math.round(+v); else delete o[field]; }
  else if (field === 'h' || field === 'sw' || field === 'run') { if (!(+v > 0)) return true; o[field] = +v; if (field === 'h' && o.n && !(v / o.n <= 9)) delete o.n; }
  else if (field === 'rs' || field === 'under') { if (v) o[field] = v; else delete o[field]; }
  else if (field === 'shape' || field === 'up' || field === 'rail') { if (field === 'shape' && v === 'drawn' && !stairLegsOk(o.legs)) o.legs = stairLegsFrom(o); o[field] = v; if (field === 'shape') delete o.turn; }
  // 0.64.645: how far out from the wall (any amount: below 0 it goes into or past the wall), and a drawn stair's steps
  // flight by flight ("7, 6": its Steps up follow).
  else if (field === 'outset') { const n = r3(+v || 0); if (n) o.outset = n; else delete o.outset; }
  else if (field === 'ks') {
    const d = stairDims(o); if (d.shape !== 'drawn') return true;
    const ks = String(v).split(/[^0-9]+/).filter(Boolean).map(x => Math.max(1, Math.round(+x)));
    const st = d.legs.filter(g => g.k > 0); if (ks.length !== st.length) { flash(`This stair has ${st.length} flights: type ${st.length} numbers`); return true; }
    let i = 0; o.legs = d.legs.map(g => g.k > 0 ? { ang: g.ang, k: ks[i++] } : { ang: g.ang, k: 0, ext: g.ext });
    o.n = ks.reduce((a, b) => a + b, 0) + st.length;
  }
  else return false;
  stairFit(o);
  return true;
}
// The legs of a straight, L or U stair, for when it is turned into a drawn one (same steps, same turns).
function stairLegsFrom(o) {
  const d = stairDims(o), a = d.up === 'L' ? 180 : 0, b = d.up === 'L' ? 0 : 180;
  if (d.shape === 'L') return [{ ang: a, k: d.n1 - 1 }, { ang: 90, k: d.n2 - 1 }];
  if (d.shape === 'U') return [{ ang: a, k: d.n1 - 1 }, { ang: 90, k: 0, ext: d.gap }, { ang: b, k: d.n2 - 1 }];
  return [{ ang: a, k: d.n - 1 }];
}
// A drawn stair's railing from p to q (its frame) is left off where it runs along a wall's face (within 3").
function stairRailFree(f, p, q) {
  if (f.shape !== 'drawn') return true;
  const F = stairFrame(f); if (!F) return true;
  const P = F.pt(p[0], p[1]), Q = F.pt(q[0], q[1]), M = { x: (P.x + Q.x) / 2, y: (P.y + Q.y) / 2 }, L = Math.hypot(Q.x - P.x, Q.y - P.y) || 1;
  return !(S.walls || []).some(w => {
    if (w.hidden) return false;
    const r = segDist(M, w), g = r.g, par = Math.abs(((Q.x - P.x) * g.u.y - (Q.y - P.y) * g.u.x) / L) < 0.05;
    return par && r.t > -1 && r.t < g.L + 1 && Math.abs(r.d - (+w.thick || 4) / 2) < 3;
  });
}
// The other half (and the room it's in) of a stair or an opening.
function stairOther(f) { const p = doorPartner(f); return p && isStair(p.g) ? p : null; }
// The rooms a stair can lead up to (any other room), or an opening can come up from.
function stairRoomOpts(f) { return [{ v: '', l: 'Nowhere yet' }, ...S.rooms.filter(r => r.id !== S.roomId).map(r => ({ v: r.id, l: r.name }))]; }
function stairSays(f) {
  const d = stairDims(f), G = stairGeo(f), treads = d.n - d.flights, nl = G.lands.length;
  const lands = d.shape === 'drawn' ? (d.flights > 1 ? ` in ${d.flights} flights (${d.legs.filter(g => g.k > 0).map(g => g.k).join(', ')} treads)` : '') + (nl ? `, with ${nl > 1 ? 'landings' : 'a landing'} between` : '') : d.shape !== 'straight' ? ' and a landing' : '';
  return `${d.n} steps up of ${fmtLen(r3(d.r))}, ${treads} treads ${fmtLen(d.run)} deep${lands}. Takes ${fmtLen(r3(G.W))} along the wall and ${fmtLen(r3(G.D))} out from it.`;
}
// The side panel's stair part (fixtProps in fixtures.js shows it in place of the usual sizes).
function stairProps(f) {
  const R = 'fixt:' + f.id, d = stairDims(f), up = f.kind === 'stair', other = stairOther(f);
  const to = roomById(f.leadsTo), flr = up ? 'Floor to floor (how high it climbs)' : 'Floor to floor (from the floor below)';
  const meet = to && `<div title="${up ? `Where in ${esc(to.name)} the stairs come up: the two rooms are put one over the other there. Pick a new one to make an opening on that wall (slide it to the right spot in that room).` : `Which stairs in ${esc(to.name)} come up here.`}">${fld(up ? 'Comes up at' : 'Stairs', R, 'leadsDoor', other ? f.leadsDoor : '', 'select', { options: stairMeetOpts(f), wide: true })}</div>`;
  return `<div class="psec box">${secHead('ruler', up ? 'Stairs' : 'Opening for stairs', 'teal')}
    <div class="grid2">${fld('Shape', R, 'shape', d.shape, 'select', { options: STAIR_SHAPES.map(([v, l]) => ({ v, l })), wide: true })}
    ${fld('Stair width', R, 'sw', d.sw, 'len')}${fld(flr, R, 'h', d.h, 'len')}
    ${fld('Steps up (risers)', R, 'n', d.n, 'int')}${fld('Tread depth', R, 'run', d.run, 'len')}
    ${d.shape === 'L' || d.shape === 'U' ? fld('Landing after step', R, 'turn', d.n1, 'int') : ''}
    ${d.shape === 'drawn' ? (d.flights > 1 ? fld('Treads in each flight', R, 'ks', d.legs.filter(g => g.k > 0).map(g => g.k).join(', '), 'text') : '') : fld('Goes up toward', R, 'up', d.up, 'select', { options: [{ v: 'R', l: 'The right' }, { v: 'L', l: 'The left' }] })}
    ${fld('Railing', R, 'rail', d.rail, 'select', { options: [{ v: 'open', l: 'On the open sides' }, { v: 'none', l: 'None' }] })}
    ${fld('Under the stairs', R, 'under', d.under, 'select', { options: [{ v: '', l: 'Open' }, { v: 'wall', l: 'Closed wall' }], wide: true })}
    ${d.rail !== 'none' ? fld('Railing style', R, 'rs', d.rs, 'select', { options: STAIR_RAILS.map(([v, l]) => ({ v, l })), wide: true }) : ''}
    ${fld('From the wall start', R, 'off', f.off, 'len')}${up ? fld('Out from the wall', R, 'outset', stairOut(f), 'len') : ''}</div>
    <div class="note">${esc(stairSays(f))} Left and right as seen from the room, facing the wall.${up ? ' To draw stairs with turns and landings, use Room › Stairs › Draw stairs.' : ''}</div>
    ${S.rooms.length > 1 ? fld(up ? 'Leads up to' : 'Comes up from', R, 'leadsTo', to ? f.leadsTo : '', 'select', { options: stairRoomOpts(f), wide: true }) : `<div class="note">Add the room upstairs (Rooms), then pick it here: the stairs lead up into it and Walk climbs them.</div>`}
    ${meet || ''}
    ${other ? `<div class="note">${up ? `${esc(other.r.name)} sits ${fmtLen(d.h)} up, over this room, with its opening over these stairs.` : `${esc(other.r.name)} is ${fmtLen(d.h)} down; its stairs come up through this opening.`} Walk goes ${up ? 'up' : 'down'} them into it.</div>
      <div class="row-actions"><button class="btn sm" data-act="room-open" data-id="${esc(other.r.id)}">${icon(up ? 'up' : 'down')}Open ${esc(other.r.name)}</button></div>` : ''}</div>`;
}
// The item bar's stair boxes.
function stairBar(o, R) {
  const d = stairDims(o), sel = (label, f, val, options) => `<label class="ib-f${f === 'shape' || f === 'leadsTo' ? ' ib-wide' : ''}"><span>${label}</span>${ctl(R, f, val, 'select', { options, label })}</label>`;
  const box = (label, f, val, t = 'len') => `<label class="ib-f"><span>${label}</span>${ctl(R, f, val, t, { label })}</label>`;
  return `${sel('Shape', 'shape', d.shape, STAIR_SHAPES.map(([v, l]) => ({ v, l: l.replace(/ \(.*/, '') })))}${box('Width', 'sw', d.sw)}${box('Floor to floor', 'h', d.h)}${box('Steps', 'n', d.n, 'int')}${d.shape === 'drawn' ? '' : sel('Goes up to', 'up', d.up, [{ v: 'R', l: 'Right' }, { v: 'L', l: 'Left' }])}${o.kind === 'stair' ? box('Out from wall', 'outset', stairOut(o)) : ''}${S.rooms.length > 1 ? sel(o.kind === 'stair' ? 'Leads up to' : 'Comes up from', 'leadsTo', roomById(o.leadsTo) ? o.leadsTo : '', stairRoomOpts(o)) : ''}`;
}
// Deleting one half takes the other's link off; deleting the stairs takes their opening upstairs with them.
function stairDel(f) {
  const p = stairOther(f); if (!p) return;
  if (f.kind === 'stair') p.r.fixtures = (p.r.fixtures || []).filter(x => x !== p.g);
  else { delete p.g.leadsTo; delete p.g.leadsDoor; }
}

/* ---------- Plan ---------- */
function stairPlanSVG(f, cls, id) {
  const F = stairFrame(f); if (!F) return '';
  const G = stairGeo(f), up = f.kind === 'stair', P = q => F.pt(q[0], q[1]), pts = a => polyPts(a.map(P));
  const ln = (p, q, c) => { const a = P(p), b = P(q); return `<line class="${c} nss" x1="${r3(a.x)}" y1="${r3(a.y)}" x2="${r3(b.x)}" y2="${r3(b.y)}"/>`; };
  let s = '';
  if (up) {
    s += `<polygon class="${cls} fx-stair nss" points="${pts(G.hole)}"${id}/>`;
    stairTreads(G).forEach(t => { s += `<polygon class="fx-tread${t.land ? ' land' : ''} nss" points="${pts([[t.a0, t.b0], [t.a1, t.b0], [t.a1, t.b1], [t.a0, t.b1]])}" pointer-events="none"/>`; });
  } else {
    s += `<polygon class="${cls} fx-stairhole nss" points="${pts(G.hole)}"${id}/>`;
    G.guards.forEach(([p, q]) => { s += ln(p, q, 'fx-guard'); });
  }
  // The walking line, with its arrow at the top end (going up here, down from the opening upstairs).
  const path = up ? G.path : G.path.slice().reverse(), pp = path.map(P);
  s += `<polyline class="fx-walkln nss" points="${polyPts(pp)}" pointer-events="none"/>`;
  const e = pp[pp.length - 1], e0 = pp[pp.length - 2], L = Math.hypot(e.x - e0.x, e.y - e0.y) || 1, ux = (e.x - e0.x) / L, uy = (e.y - e0.y) / L, k = Math.min(6, G.d.sw / 5);
  s += `<polygon class="fx-arrow nss" points="${polyPts([e, { x: e.x - ux * k * 1.6 - uy * k * 0.7, y: e.y - uy * k * 1.6 + ux * k * 0.7 }, { x: e.x - ux * k * 1.6 + uy * k * 0.7, y: e.y - uy * k * 1.6 - ux * k * 0.7 }])}" pointer-events="none"/>`;
  const st = pp[0], fs = Math.min(13 * (ui.px || 0.1), G.d.sw * 0.3);
  const a = Math.atan2(pp[1].y - st.y, pp[1].x - st.x) * 180 / Math.PI, ang = a > 90 || a <= -90 ? a + 180 : a;
  const lx = st.x + ux * 0 + (pp[1].x - st.x) / (Math.hypot(pp[1].x - st.x, pp[1].y - st.y) || 1) * Math.min(14, G.d.run * 1.4), ly = st.y + (pp[1].y - st.y) / (Math.hypot(pp[1].x - st.x, pp[1].y - st.y) || 1) * Math.min(14, G.d.run * 1.4);
  s += `<text class="lbl fx-lbl" x="${r3(lx)}" y="${r3(ly)}" font-size="${r3(fs)}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${r3(ang)} ${r3(lx)} ${r3(ly)})" pointer-events="none">${up ? 'UP' : 'DN'}</text>`;
  return s;
}

/* ---------- Elevation: the stair seen from the room, facing its wall ---------- */
function stairElevSVG(f, x, cls) {
  if (f.kind !== 'stair') return '';
  const G = stairGeo(f), n3 = v => Math.round(v * 1000) / 1000;
  let s = '';
  // Each tread and the landing filled down to the floor (nearest last, so it shows over the flight behind it), its
  // edge on top, and the stepped outline of each flight that runs along the wall.
  const T = stairTreads(G).sort((p, q) => p.b1 - q.b1);
  T.forEach(t => { s += `<rect class="fx-stairel nss" x="${n3(x + t.a0)}" y="${n3(-t.top)}" width="${n3(t.a1 - t.a0)}" height="${n3(t.top)}"/><rect class="fx-line nss" x="${n3(x + t.a0)}" y="${n3(-t.top)}" width="${n3(t.a1 - t.a0)}" height="1"/>`; });
  G.flights.forEach(fl => {
    if (Math.abs(fl.dir[0]) < 0.5) return;
    const a0 = stFlPt(fl, 0, 0)[0], ds = fl.dir[0] * G.d.run;
    let d = `M${n3(x + a0)} ${n3(-fl.z0)}`;
    for (let i = 1; i <= fl.k; i++) d += `V${n3(-(fl.z0 + i * G.d.r))}H${n3(x + a0 + ds * i)}`;
    s += `<path class="fx-line nss" d="${d}V${n3(-(fl.z0 + (fl.k + 1) * G.d.r))}"/>`;
  });
  // The handrail over each flight along the wall.
  if (G.d.rail !== 'none') G.flights.forEach(fl => {
    if (fl.k < 1 || Math.abs(fl.dir[0]) < 0.5) return;
    const a0 = stFlPt(fl, 0, 0)[0], a1 = stFlPt(fl, fl.k * G.d.run, 0)[0];
    s += `<path class="fx-line nss" d="M${n3(x + a0)} ${n3(-(fl.z0 + G.d.r + 34))}L${n3(x + a1)} ${n3(-(fl.z0 + (fl.k + 1) * G.d.r + 34))}"/>`;
  });
  return s + `<rect class="ev-hit" x="${n3(x)}" y="${n3(-G.d.h)}" width="${n3(G.W)}" height="${n3(G.d.h)}"/>`;
}

/* ---------- 3D ---------- */
const stairMats = () => stairMats.m || (stairMats.m = {
  tread: new THREE.MeshStandardMaterial({ color: 0xa8744a, roughness: 0.55 }),
  riser: new THREE.MeshStandardMaterial({ color: 0xf1efe9, roughness: 0.85 }),
  rail: new THREE.MeshStandardMaterial({ color: 0x5a3a24, roughness: 0.5 }),
  post: new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 0.7 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xb07b4a, roughness: 0.55 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x1d1c1b, roughness: 0.45, metalness: 0.6 }),
});
// A box from point p to point q (in the group's x, y, z), w across and h up (as level as it can be).
// The walls' look (a closed wall under the stairs).
function stairWallMat() { return typeof R3 !== 'undefined' && R3 && typeof realWall3 === 'function' ? realWall3(1) : flat3(cssVar('--wall3d')); }
function stairBeam3(p, q, w, h, m) {
  const P = new THREE.Vector3(...p), Q = new THREE.Vector3(...q), L = P.distanceTo(Q); if (L < 0.01) return null;
  const X = Q.clone().sub(P).normalize(), up = Math.abs(X.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Vector3().crossVectors(X, up).normalize(), Y = new THREE.Vector3().crossVectors(Z, X).normalize();
  const me = new THREE.Mesh(new THREE.BoxGeometry(L, h, w), m);
  me.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  me.position.copy(P).add(Q).multiplyScalar(0.5);
  return me;
}
// A railing along a line (a, b points of the frame) whose top runs from height z0 to z1: posts at both ends,
// balusters in between standing on base(t) (t 0 to 1 along the line), and the handrail on top.
function stairRail3(grp, p, q, z0, z1, base, m, every = 4.5) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 1) return;
  const iron = m.style === 'iron', hrm = iron ? m.wood : m.rail;
  const hr = stairBeam3([p[0], z0, p[1]], [q[0], z1, q[1]], iron ? 3 : 2.5, iron ? 2.75 : 2.25, hrm); if (hr) grp.add(hr);
  const n = Math.max(1, Math.round(L / every)), ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = p[0] + (q[0] - p[0]) * t, b = p[1] + (q[1] - p[1]) * t, top = z0 + (z1 - z0) * t - 1.1, bot = base(t);
    const post = i === 0 || i === n;
    if (iron && post) {
      // A square wood newel with a cap, standing past the handrail like the photo's.
      const ht = top - bot + 8; if (ht <= 0.5) continue;
      grp.add(box3(4.5, ht, 4.5, m.wood, a, bot + ht / 2, b, false));
      grp.add(box3(5.75, 1.25, 5.75, m.wood, a, bot + ht + 0.625, b, false));
    } else if (iron) {
      // A black iron baluster with an S bend along the rail (four short straight pieces).
      const ht = top - bot; if (ht <= 0.5) continue;
      const k = [0, 0.3, 0.5, 0.7, 1], off = [0, 1.1, 0, -1.1, 0], s = 1;
      for (let j = 0; j < 4; j++) {
        const P0 = [a + ux * off[j] * s, bot + ht * k[j], b + uy * off[j] * s], P1 = [a + ux * off[j + 1] * s, bot + ht * k[j + 1], b + uy * off[j + 1] * s];
        const o = stairBeam3(P0, P1, 0.625, 0.625, m.iron); if (o) grp.add(o);
      }
    } else {
      const wd = post ? 3.5 : 1.25, ht = post ? top - bot + 4 : top - bot;
      if (ht > 0.5) grp.add(box3(wd, ht, wd, post ? m.rail : m.post, a, bot + ht / 2, b, false));
    }
  }
}
// The stairs (in their room) or the opening upstairs (its guard rails and, below the floor, nothing: the room below
// draws the stairs). In the wall group of the stair (x = a, z = b).
function stair3(v, f, w, hot) {
  const G = stairGeo(f), { run, sw, r } = G.d, m0 = hot ? { tread: hot, riser: hot, rail: hot, post: hot, wood: hot, iron: hot } : stairMats(), grp = wallGroup(w, f.side, f.side === 1 ? f.off : f.off + f.w, stairOut(f));
  const m = G.d.rs ? { ...m0, style: G.d.rs } : m0;
  const walkOn = o => { o.userData.walkOn = 1; return o; };
  if (f.kind === 'stairhole') {
    if (G.d.rail !== 'none') G.guards.forEach(([p, q]) => stairRail3(grp, p, q, 36, 36, () => 0, m));
    v.root.add(grp); return grp;
  }
  // Treads (1" thick, the walking surface) and the landing on a block down to the floor.
  stairTreads(G).forEach(t => {
    grp.add(walkOn(box3(t.a1 - t.a0, 1, t.b1 - t.b0, m.tread, (t.a0 + t.a1) / 2, t.top - 0.5, (t.b0 + t.b1) / 2, false)));
    if (t.land) grp.add(walkOn(box3(t.a1 - t.a0 - 0.02, t.top - 1, t.b1 - t.b0 - 0.02, m.riser, (t.a0 + t.a1) / 2, (t.top - 1) / 2, (t.b0 + t.b1) / 2, false)));
  });
  G.flights.forEach(fl => {
    // Risers: one at the front of each tread, and the last one up to the landing or the floor above.
    for (let i = 1; i <= fl.k + 1; i++) {
      const s0 = i === 1 ? 0 : (i - 1) * run - 0.75, s1 = s0 + 0.75, zb = fl.z0 + (i - 1) * r, zt = fl.z0 + i * r - 1;
      if (zt - zb < 0.1) continue;
      const p = stFlPt(fl, s0, 0), q = stFlPt(fl, s1, sw);
      grp.add(walkOn(box3(Math.abs(q[0] - p[0]), zt - zb, Math.abs(q[1] - p[1]), m.riser, (p[0] + q[0]) / 2, (zb + zt) / 2, (p[1] + q[1]) / 2, false)));
    }
    if (fl.k < 1) return;
    // Stringers along both sides and the sloped ceiling under the flight.
    const S0 = 0, S1 = fl.k * run, n0 = fl.z0 + r, n1 = fl.z0 + (fl.k + 1) * r;
    [0.75, sw - 0.75].forEach(t => {
      const p = stFlPt(fl, S0, t), q = stFlPt(fl, S1, t), o = stairBeam3([p[0], n0 - 4.5, p[1]], [q[0], n1 - 4.5, q[1]], 1.5, 11, m.style === 'iron' ? m.wood : m.riser);
      if (o) grp.add(o);
    });
    // 0.64.649 (Ayden 2026-12-21, Tracy Argyle: "I want that closed wall"): Under the stairs › Closed wall: on each open
    // side (not along a wall) a wall in the walls' look from the floor up to the stringer, its top sloped with the flight.
    if (G.d.under === 'wall') fl.open.forEach(t => {
      if (!stairRailFree(f, stFlPt(fl, 0, t), stFlPt(fl, S1, t))) return;
      const T = 3.5, tin = t < sw / 2 ? t + T / 2 : t - T / 2, zl = s => Math.max(0, n0 - 10 + (n1 - n0) * s / S1);
      // A doorway in the stair's wall behind it (the door under the stairs) is kept: the same width, notched out of the
      // closed wall's bottom.
      const cuts = Math.abs(fl.dir[0]) < 0.5 ? [] : fixtList().filter(d => d !== f && d.wall === f.wall && !isStair(d) && fixtHole(d) && !(+d.elev > 1)).map(d => {
        const A = x => f.side === 1 ? x - f.off : f.off + f.w - x, s0 = (A(d.off) - fl.p[0]) / fl.dir[0], s1 = (A(d.off + d.w) - fl.p[0]) / fl.dir[0];
        const x0 = Math.max(0.5, Math.min(s0, s1)), x1 = Math.min(S1 - 0.5, Math.max(s0, s1)), top = Math.min(+d.h || 80, zl(x0) - 2, zl(x1) - 2);
        return x1 - x0 >= 6 && top >= 24 ? [x0, x1, top] : null;
      }).filter(Boolean).sort((p, q) => p[0] - q[0]);
      const sh = new THREE.Shape(); sh.moveTo(0, 0);
      let at = 0;
      cuts.forEach(([x0, x1, top]) => { if (x0 < at) return; sh.lineTo(x0, 0); sh.lineTo(x0, top); sh.lineTo(x1, top); sh.lineTo(x1, 0); at = x1; });
      sh.lineTo(S1, 0); sh.lineTo(S1, zl(S1)); sh.lineTo(0, zl(0)); sh.closePath();
      const ge = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false }); ge.translate(0, 0, -T / 2);
      const me = new THREE.Mesh(ge, hot || stairWallMat()), P = stFlPt(fl, 0, tin);
      me.rotation.y = -Math.atan2(fl.dir[1], fl.dir[0]); me.position.set(P[0], 0, P[1]); grp.add(me);
    });
    const pm = stFlPt(fl, S0, sw / 2), qm = stFlPt(fl, S1, sw / 2), so = stairBeam3([pm[0], n0 - 10.5, pm[1]], [qm[0], n1 - 10.5, qm[1]], sw, 1, m.riser);
    if (so) grp.add(so);
    // Handrails on the open sides.
    if (G.d.rail !== 'none') fl.open.forEach(t => {
      if (!stairRailFree(f, stFlPt(fl, 0, t), stFlPt(fl, S1, t))) return;
      const tt = t < sw / 2 ? 1.5 : sw - 1.5, p = stFlPt(fl, S0 + run * 0.5, tt), q = stFlPt(fl, S1 - 0.5, tt);
      const zs = s => fl.z0 + r + s * r / run, sA = run * 0.5, sB = S1 - 0.5;
      // Each baluster stands on the tread under it.
      const base = t => fl.z0 + (Math.min(fl.k - 1, Math.floor((sA + (sB - sA) * t) / run)) + 1) * r;
      stairRail3(grp, p, q, zs(sA) + 34, zs(sB) + 34, base, m, run / 2);
    });
  });
  if (G.d.rail !== 'none') G.lands.forEach(l => l.rails.forEach(([p, q]) => { if (stairRailFree(f, p, q)) stairRail3(grp, p, q, l.top + 36, l.top + 36, () => l.top, m); }));
  // Where the floor above is higher than this room's ceiling: the sides of the opening between the two.
  const ch = Math.max(...S.walls.map(x => x.height || 96));
  if (G.d.h > ch + 0.5) G.hole.forEach((p, i) => {
    const q = G.hole[(i + 1) % G.hole.length], o = stairBeam3([p[0], (ch + G.d.h) / 2, p[1]], [q[0], (ch + G.d.h) / 2, q[1]], 0.5, G.d.h - ch, m.riser);
    if (o) { o.userData.noBounds = true; grp.add(o); }
  });
  v.root.add(grp); return grp;
}
// The openings of this room's stairs in its own plan (for the ceiling here and the floor upstairs).
function stairHoles(kind) {
  return (S.fixtures || []).filter(f => f.kind === kind).map(f => { const F = stairFrame(f); return F ? stairGeo(f).hole.map(q => F.pt(q[0], q[1])) : null; }).filter(Boolean);
}
// A floor with the stairs' openings cut out (outline pts in plan, holes in plan), top at y: a room upstairs. thick > 0:
// a slab that deep (its edges in the walls' look), so the floor between two storeys shows from outside.
function stairFloor3(pts, holes, y, look, thick = 0, edge = null) {
  const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, -p.y)));
  holes.forEach(h => sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p.x, -p.y)))));
  const g = thick > 0 ? new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false, curveSegments: 1 }) : new THREE.ShapeGeometry(sh), uv = g.attributes.uv;
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys), W = Math.max(...xs) - x0 || 1, H = Math.max(...ys) - y0 || 1;
  if (thick > 0) g.translate(0, 0, -thick);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - x0) / W, (uv.getY(i) + y0 + H) / H);
  const m = look(g, W, H), me = new THREE.Mesh(g, thick > 0 && edge ? [m, edge] : m);
  me.rotation.x = -Math.PI / 2; me.position.y = y; me.userData.noBounds = true; me.receiveShadow = true;
  return me;
}
// The floor of a room that stands on another (upstairs in a house): its own floor at its level, the stairs' openings cut
// out, as deep as the floor between (up to 12"). Walk stands on it (walkOn).
function stairRoomFloor3(v, deep = 0) {
  const ws = S.walls.filter(w => !w.hidden); if (!ws.length) return;
  const loop = typeof roomLoop === 'function' ? roomLoop() : null, t = Math.max(4, ...ws.map(w => +w.thick || 4)) / 2;
  const xs = ws.flatMap(w => [w.x1, w.x2]), ys = ws.flatMap(w => [w.y1, w.y2]);
  let pts = loop && loop.length > 2 ? loop.map(([x, y]) => ({ x, y })) : [{ x: Math.min(...xs) - t, y: Math.min(...ys) - t }, { x: Math.max(...xs) + t, y: Math.min(...ys) - t }, { x: Math.max(...xs) + t, y: Math.max(...ys) + t }, { x: Math.min(...xs) - t, y: Math.max(...ys) + t }];
  // A closed room's floor reaches the outside faces of its walls.
  if (loop && loop.length > 2 && typeof ClipperLib !== 'undefined') {
    const SC = 1000, o = new ClipperLib.ClipperOffset(2, 0.25), res = new ClipperLib.Paths();
    o.AddPath(pts.map(p => ({ X: Math.round(p.x * SC), Y: Math.round(p.y * SC) })), ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon); o.Execute(res, t * SC);
    if (res.length === 1) pts = res[0].map(p => ({ x: p.X / SC, y: p.Y / SC }));
  }
  const wm = R3 ? realWall3(1) : flat3(cssVar('--wall3d'));
  const me = stairFloor3(pts, stairHoles('stairhole'), 0.01, stairFloorLook, Math.max(0, Math.min(12, deep)), wm);
  me.userData.walkOn = 1; me.userData.layer = 'floor';
  v.root.add(me);
}
function stairFloorLook(g, W, H) {
  return floorMatOf3(g, W, H);
}
// The usual floor round a room (well past its walls) with the openings for stairs from below cut out: a room upstairs
// on its own in the 3D view.
function stairPadFloor3(v, pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const pad = Math.max(120, 0.6 * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)));
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
  const fl = stairFloor3([{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], stairHoles('stairhole'), -0.02, stairFloorLook);
  if (fl && typeof floorIn3 === 'function') fl.userData.floorIn = floorIn3(pts); // 0.64.293: Blender leaves the floor past the walls out
  v.root.add(fl);
}
