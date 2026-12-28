// House (0.63.53, Ayden 2026-11-24: "draw up a whole job connected but price it as rooms ... so when you're in walk mode
// it feels like a smoother transition"). Rooms stay their own drawings (pricing, cut lists, prints and quotes are per
// room, as before); a doorway that Leads to another room also joins the two rooms there, so the house lays itself out:
// the other room stands against this one, its linked door in the same opening, back to back on the same wall.
// Untick Joined on the doorway for two rooms that aren't really side by side (Walk then jumps between them as before).
// Walk draws every joined room at once (walk3d.js), the 3D view's House button shows them all, and the plan shows the
// joined rooms round the open one drawn like it. The math (m2pt, m2mul ...) and doorPartner live in walk3d.js, which
// the walk file carries too.
'use strict';
// The last 3D build: where each drawn room is in the scene (M), and while building, the walls already drawn by an
// earlier room (cover) and the doorway halves left to their partner (skip).
const HOUSE3 = { M: {}, cover: null, skip: null, half: null };
function houseM(id) { return HOUSE3.M[id] || null; }

// Where room B goes so that its door g is the same opening as door f of room A: B's place in A's plan. The walls
// share one centre line and face opposite ways (each room's inside is on its own side of it).
// 0.64.338: gap = how far B's doorway stands out past A's (a Hallway between them), wall centre to wall centre.
function houseJoinM(rA, f, rB, g, gap = 0) {
  const a = doorWhere(rA, f), b = doorWhere(rB, g); if (!a || !b) return null;
  const nA = { x: a.g.n.x * a.inn, y: a.g.n.y * a.inn }, nB = { x: b.g.n.x * b.inn, y: b.g.n.y * b.inn };
  const t = Math.atan2(-nA.y, -nA.x) - Math.atan2(nB.y, nB.x);
  // Square turns stay exactly square, so walls drawn at right angles line up without slivers.
  const sq = v => Math.abs(v) < 1e-4 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-4 ? Math.sign(v) : v;
  const M = { c: sq(Math.cos(t)), s: sq(Math.sin(t)), x: 0, y: 0 }, p = m2pt(M, b.cx, b.cy);
  M.x = a.cx - p.x - nA.x * gap; M.y = a.cy - p.y - nA.y * gap;
  return M;
}
/* ---------- Hallways (0.64.338) ---------- */
// Ayden 2026-12-11 (Argil, walking into the laundry: a loose kitchen wall stood beside the washer and dryer, the kitchen
// past it): "lets actually add a hallway setting that way this cant happen". Joined rooms stand back to back on their
// doorway's wall; rooms drawn on their own (a Mozaik job) often reach past that wall into each other (the laundry's
// washer alcove sat inside the kitchen), and Walk only cuts the other room away on this side of the doorway's wall, so
// the kitchen's back wall stood in the alcove. A doorway set to Hallway puts the next room a hallway away instead: just
// long enough that the two rooms' boxes are clear of each other and of every room already placed (or the length typed),
// and the hallway between the two doorways is drawn. Nothing of one room can then stand inside another.
const HALL_MIN = 24, HALL_MAX = 600, HALL_STEP = 6;
// The rooms' boxes in the scene (their walls, out past their thickness).
function houseBox(r, M) {
  const ws = (r.walls || []).filter(w => !w.hidden); if (!ws.length) return null;
  const t = Math.max(...ws.map(w => w.thick || 4)) / 2, P = ws.flatMap(w => [m2pt(M, w.x1, w.y1), m2pt(M, w.x2, w.y2)]);
  return { x0: Math.min(...P.map(q => q.x)) - t, x1: Math.max(...P.map(q => q.x)) + t, y0: Math.min(...P.map(q => q.y)) - t, y1: Math.max(...P.map(q => q.y)) + t };
}
const houseBoxHit = (a, b) => !!a && !!b && a.x0 < b.x1 - 0.5 && a.x1 > b.x0 + 0.5 && a.y0 < b.y1 - 0.5 && a.y1 > b.y0 + 0.5;
// The hallway of doorway f (room rA) to door g (room rB): its length (typed on the doorway, else 0 = just long enough)
// and clear width (typed, else the wider doorway's opening plus 6" each side, at least 36").
function hallSize(rA, f, rB, g) {
  const a = doorWhere(rA, f), b = doorWhere(rB, g); if (!a || !b) return null;
  const L = +f.hallLen > 0 ? +f.hallLen : +g.hallLen > 0 ? +g.hallLen : 0;
  const W = +f.hallW > 0 ? +f.hallW : +g.hallW > 0 ? +g.hallW : Math.max(36, a.a1 - a.a0 + 12, b.a1 - b.a0 + 12);
  return { a, b, L, W: Math.max(W, a.a1 - a.a0, b.a1 - b.a0) };
}
// Where room B goes through Hallway doorway f of room A (at MA): { M, L, W } (straight) or { M, arms } (shaped). With no
// length typed, the shortest one (from 24") that keeps B's box clear of every room placed so far (boxes).
function hallPlace(h, f, p, boxes) {
  if (hallShapeOf(f) !== 'straight') return hallPlaceShaped(h, f, p, boxes);
  const z = hallSize(h.r, f, p.r, p.g); if (!z) return null;
  const at = L => { const J = houseJoinM(h.r, f, p.r, p.g, z.a.T / 2 + L + z.b.T / 2); return J && m2mul(h.M, J); };
  let L = z.L || HALL_MIN, M = at(L);
  if (!z.L) while (M && L < HALL_MAX && boxes.some(b => houseBoxHit(b, houseBox(p.r, M)))) { L += HALL_STEP; M = at(L); }
  return M ? { M, L, W: z.W } : null;
}
/* ---------- Shaped hallways (0.64.445) ---------- */
// Ayden 2026-12-15: "i need to be able when i set a hallway to set what i want it to be like a L hallway a T hallway a
// four way hallway and adjust things like that". The same Hallway, with a shape (Straight, L, T, Four-way): it runs
// out of doorway f to where the ways meet, and room B's doorway is at the end of the way it turns to (left, right or
// straight on); a T's other way and a four-way's other two end closed. Each way has its own length and width.
// Settings sit on both doorways, each seen from its own room (hallShape, hallTurn: which way the other room is,
// hallSpare: a T's closed way, hallLen/hallW: its own way, hallLenL/R/O + hallWL/R/O: the closed ways left, right and
// straight on); hallSet keeps the two halves the same hallway (hallConv turns one's ways into the other's).
const HALL_T = 4, HALL_DEAD = 36;
const hallKey = d => ({ left: 'L', right: 'R', on: 'O' })[d];
// The hallway's ways (seen from doorway f of room A), widths and typed lengths: { back, [turn], spares }, each
// { d, W, L (typed, else 0) , to: 'A' | 'B' | 'end' }, plus jx/jy (the meeting square's half sizes along and across
// the way out of A).
function hallArms(rA, f, rB, g) {
  const a = doorWhere(rA, f), b = doorWhere(rB, g); if (!a || !b) return null;
  const wDef = d => Math.max(36, d.a1 - d.a0 + 12), t = hallTurnOf(f);
  const WA = Math.max(+f.hallW > 0 ? +f.hallW : wDef(a), a.a1 - a.a0), WB = Math.max(+g.hallW > 0 ? +g.hallW : wDef(b), b.a1 - b.a0);
  const arms = [{ d: 'back', W: WA, L: +f.hallLen > 0 ? +f.hallLen : 0, to: 'A' }, { d: t, W: WB, L: +g.hallLen > 0 ? +g.hallLen : 0, to: 'B' }];
  hallSparesOf(f).forEach(d => { const k = hallKey(d); arms.push({ d, W: +f['hallW' + k] > 0 ? +f['hallW' + k] : WA, L: +f['hallLen' + k] > 0 ? +f['hallLen' + k] : 0, to: 'end' }); });
  const w = ds => Math.max(0, ...arms.filter(x => ds.includes(x.d)).map(x => x.W)) / 2;
  const jx = w(['left', 'right']), jy = w(['back', 'on']);
  // A way's length runs from the middle of the meeting square: at least to its edge and one wall past it.
  arms.forEach(x => { x.edge = x.d === 'left' || x.d === 'right' ? jy : jx; x.min = x.edge + HALL_T; });
  return { a, b, t, arms, jx, jy };
}
// The hallway resolved: each way's length (typed, or the one given), the meeting point J and the way out n, in A's plan.
function hallGeo(rA, f, rB, g, len) {
  const z = hallArms(rA, f, rB, g); if (!z) return null;
  const n = { x: -z.a.g.n.x * z.a.inn, y: -z.a.g.n.y * z.a.inn };
  z.arms.forEach(x => { x.len = Math.max(x.min, (len && len[x.d]) || x.L || (x.to === 'end' ? x.edge + HALL_DEAD : x.min + HALL_MIN)); });
  const A = z.arms[0], J = { x: z.a.cx + n.x * (z.a.T / 2 + A.len), y: z.a.cy + n.y * (z.a.T / 2 + A.len) };
  return { ...z, n, J };
}
// Where room B stands for a resolved hallway: its doorway at the end of its way, facing back along it.
function hallJoinM(rA, f, rB, g, G) {
  const B = G.arms[1], d = hallDir(G.n, G.t), P = { x: G.J.x + d.x * (B.len + G.b.T / 2), y: G.J.y + d.y * (B.len + G.b.T / 2) };
  const nB = { x: G.b.g.n.x * G.b.inn, y: G.b.g.n.y * G.b.inn }, t = Math.atan2(d.y, d.x) - Math.atan2(nB.y, nB.x);
  const sq = v => Math.abs(v) < 1e-4 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-4 ? Math.sign(v) : v;
  const M = { c: sq(Math.cos(t)), s: sq(Math.sin(t)), x: 0, y: 0 }, q = m2pt(M, G.b.cx, G.b.cy);
  M.x = P.x - q.x; M.y = P.y - q.y;
  return M;
}
// A shaped hallway placed: ways with no length typed grow (the other room's first, 6" at a time, then the way out of
// this room, 12" at a time) until room B and the closed ways stand clear of every room placed so far.
function hallPlaceShaped(h, f, p, boxes) {
  const z = hallArms(h.r, f, p.r, p.g); if (!z) return null;
  const A = z.arms[0], B = z.arms[1];
  const tryAt = (la, lb) => {
    const len = { back: la, [z.t]: lb }, G = hallGeo(h.r, f, p.r, p.g, len); if (!G) return null;
    const M = m2mul(h.M, hallJoinM(h.r, f, p.r, p.g, G)), bb = houseBox(p.r, M);
    const ends = hallPiecesShaped(G).filter(q => q.arm === 'end').map(q => hallRectBox(h.M, q));
    const ok = !boxes.some(x => houseBoxHit(x, bb)) && !ends.some(e => houseBoxHit(e, bb) || boxes.some(x => houseBoxHit(x, e)));
    return { M, ok, G };
  };
  const la0 = A.L || A.min + HALL_MIN, lb0 = B.L || B.min + HALL_MIN;
  let first = null;
  for (let la = la0; la <= la0 + 240; la += 12) {
    for (let lb = lb0; lb <= Math.max(lb0, HALL_MAX); lb += HALL_STEP) {
      const r = tryAt(la, lb); if (!r) return null;
      if (!first) first = r;
      if (r.ok) return hallOut(r);
      if (B.L) break;
    }
    if (A.L) break;
  }
  return first && hallOut(first);
}
function hallOut(r) { const len = {}; r.G.arms.forEach(x => { len[x.d] = x.len; }); return { M: r.M, len, L: r.G.arms[0].len + r.G.arms[1].len, W: r.G.arms[0].W }; }
// A piece's box in the scene (M: room A's place).
function hallRectBox(M, q) {
  const c = Math.cos(q.ang), s = Math.sin(q.ang), P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => m2pt(M, q.x + c * i * q.w / 2 - s * j * q.d / 2, q.y + s * i * q.w / 2 + c * j * q.d / 2));
  return { x0: Math.min(...P.map(o => o.x)), x1: Math.max(...P.map(o => o.x)), y0: Math.min(...P.map(o => o.y)), y1: Math.max(...P.map(o => o.y)) };
}
// A shaped hallway's walls and ceiling, as pieces like hallPieces' (in A's plan). Built round the meeting point J in its
// own square frame (x out of room A, y to the left): the meeting square's walls where no way leaves it, each way's two
// side walls, a closed way's end wall, and round a doorway in an open side the ends like a straight hallway's.
function hallPiecesShaped(G, H = 96) {
  const T = HALL_T, out = [], L = { x: G.n.y, y: -G.n.x }, ang = Math.atan2(G.n.y, G.n.x), { jx, jy } = G;
  const rect = (x0, x1, y0, y1, z0, z1, kind, arm) => {
    if (x1 - x0 < 0.25 || y1 - y0 < 0.25) return;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    out.push({ x: G.J.x + G.n.x * cx + L.x * cy, y: G.J.y + G.n.y * cx + L.y * cy, w: x1 - x0, d: y1 - y0, z0, z1, ang, kind, arm });
  };
  // A way's piece from s0 to s1 along it and t0 to t1 across it, into the square frame.
  const armRect = (d, s0, s1, t0, t1, z0, z1, kind, arm) => {
    if (d === 'on') rect(s0, s1, t0, t1, z0, z1, kind, arm);
    else if (d === 'back') rect(-s1, -s0, t0, t1, z0, z1, kind, arm);
    else if (d === 'left') rect(t0, t1, s0, s1, z0, z1, kind, arm);
    else rect(t0, t1, -s1, -s0, z0, z1, kind, arm);
  };
  const by = d => G.arms.find(x => x.d === d);
  // The meeting square: a wall on each side, open where a way leaves it (the way's width), corners in the x sides.
  [['on', 1], ['back', -1]].forEach(([d, sg]) => {
    const x = by(d), o = x ? x.W / 2 : 0, x0 = sg > 0 ? jx : -jx - T, x1 = x0 + T;
    if (!x) { rect(x0, x1, -jy - T, jy + T, 0, H, 'wall', 'sq'); return; }
    rect(x0, x1, -jy - T, -o, 0, H, 'wall', 'sq'); rect(x0, x1, o, jy + T, 0, H, 'wall', 'sq');
  });
  [['left', 1], ['right', -1]].forEach(([d, sg]) => {
    const x = by(d), o = x ? x.W / 2 : 0, y0 = sg > 0 ? jy : -jy - T, y1 = y0 + T;
    if (!x) { rect(-jx, jx, y0, y1, 0, H, 'wall', 'sq'); return; }
    rect(-jx, -o, y0, y1, 0, H, 'wall', 'sq'); rect(o, jx, y0, y1, 0, H, 'wall', 'sq');
  });
  rect(-jx, jx, -jy, jy, H, H, 'ceil', 'sq');
  G.arms.forEach(x => {
    const s0 = x.edge + T, end = x.len, room = x.to !== 'end', arm = room ? 'room' : 'end';
    // Side walls (into a room's wall a hair, so no gap shows at the corner).
    [-1, 1].forEach(sd => armRect(x.d, s0, end + (room ? 0.5 : 0), sd > 0 ? x.W / 2 : -x.W / 2 - T, sd > 0 ? x.W / 2 + T : -x.W / 2, 0, H, 'wall', arm));
    if (!room) armRect(x.d, end, end + T, -x.W / 2 - T, x.W / 2 + T, 0, H, 'wall', arm);
    armRect(x.d, x.edge, end + (room ? 0.5 : 0), -x.W / 2, x.W / 2, H, H, 'ceil', arm);
    // A doorway in an open side (a hidden wall) has no wall round it: the way's end is closed round the opening.
    const dw = x.to === 'A' ? G.a : x.to === 'B' ? G.b : null, fx = x.to === 'A' ? G.f : G.g;
    if (!dw || !dw.w.hidden || !fx) return;
    const [o0, o1, , z1] = fixtInner(fx), hw = (o1 - o0) / 2;
    armRect(x.d, end, end + T, -x.W / 2 - T, -hw, 0, H, 'wall', arm); armRect(x.d, end, end + T, hw, x.W / 2 + T, 0, H, 'wall', arm);
    if (H - z1 > 0.5) armRect(x.d, end, end + T, -hw, hw, z1, H, 'wall', arm);
  });
  return out;
}
// The doorway's hallway as boxes in room A's own plan: { x, y, w, d, h, ang } each (centre, length along, depth across,
// height, turn), for the 3D and the plan. hl: the placed hallway (houseOf: L, W, and a shaped one's len).
function hallPieces(rA, f, rB, g, hl) {
  if (hallShapeOf(f) !== 'straight') {
    const G = hallGeo(rA, f, rB, g, hl.len); if (!G) return [];
    G.f = f; G.g = g;
    return hallPiecesShaped(G, Math.min(+G.a.w.height || 96, +G.b.w.height || 96));
  }
  const L = hl.L, W = hl.W;
  const a = doorWhere(rA, f), b = doorWhere(rB, g); if (!a || !b) return [];
  const n = { x: -a.g.n.x * a.inn, y: -a.g.n.y * a.inn }, u = { x: -n.y, y: n.x }, T = 4, s0 = a.T / 2, s1 = a.T / 2 + L;
  const H = Math.min(+a.w.height || 96, +b.w.height || 96);
  const at = (along, across) => ({ x: a.cx + n.x * along + u.x * across, y: a.cy + n.y * along + u.y * across });
  const ang = Math.atan2(n.y, n.x), out = [];
  const piece = (along0, along1, across, wid, z0, z1, kind) => {
    const c = at((along0 + along1) / 2, across);
    out.push({ x: c.x, y: c.y, w: along1 - along0, d: wid, z0, z1, ang, kind });
  };
  // The two side walls, from this doorway's wall to the other's (into each wall a hair, so no gap shows at the corners).
  [-1, 1].forEach(sd => piece(s0 - 0.5, s1 + 0.5, sd * (W / 2 + T / 2), T, 0, H, 'wall'));
  // A doorway in an open side (a hidden wall) has no wall round it: the hallway's end is closed round the opening.
  [[a, s0, f], [b, s1, g]].forEach(([d, sAt, x], i) => {
    if (!d.w.hidden) return;
    const [o0, o1, , z1] = fixtInner(x), hw = (o1 - o0) / 2, t0 = i ? sAt : sAt - T, t1 = i ? sAt + T : sAt;
    [-1, 1].forEach(sd => { const w = W / 2 + T - hw; if (w > 0.5) { const c = at((t0 + t1) / 2, sd * (hw + w / 2)); out.push({ x: c.x, y: c.y, w: T, d: w, z0: 0, z1: H, ang, kind: 'wall' }); } });
    if (H - z1 > 0.5) { const c = at((t0 + t1) / 2, 0); out.push({ x: c.x, y: c.y, w: T, d: hw * 2, z0: z1, z1: H, ang, kind: 'wall' }); }
  });
  const c = at((s0 + s1) / 2, 0); out.push({ x: c.x, y: c.y, w: L + 1, d: W, z0: H, z1: H, ang, kind: 'ceil' });
  return out;
}
// Every room joined to room id (through joined doorways, room after room), each with its place in that room's plan.
// The room itself comes first, at no move.
// 0.63.58 (Ayden 2026-11-25: walking into the kitchen, a big blank box from the laundry stood in it): the house is
// laid out the same way whichever room you start from (from the first room of the job in it), so the plan, House and
// Walk always agree. Rooms drawn overlapping still join (Ayden: "just lay the rooms together"); in Walk only the open
// room shows whole and a joined room shows only past its doorway (walk3d.js walkRooms).
function houseOf(id) {
  const r0 = roomById(id); if (!r0) return [];
  const comp = [r0], seen = new Set([r0.id]);
  for (let i = 0; i < comp.length; i++) (comp[i].fixtures || []).forEach(f => { const p = doorPartner(f); if (p && !doorSee(f) && !doorSee(p.g) && !seen.has(p.r.id)) { seen.add(p.r.id); comp.push(p.r); } });
  if (comp.length < 2 && !(r0.fixtures || []).some(f => doorSee(f) && doorPartner(f))) return [{ r: r0, M: M2_ID }];
  const root = comp.reduce((a, b) => (S.rooms.indexOf(b) < S.rooms.indexOf(a) ? b : a));
  const out = [{ r: root, M: M2_ID }], placed = new Map([[root.id, out[0]]]);
  for (let i = 0; i < out.length; i++) {
    const h = out[i];
    (h.r.fixtures || []).forEach(f => {
      const p = doorPartner(f); if (!p || placed.has(p.r.id) || doorSee(f) || doorSee(p.g)) return;
      // 0.64.107: stairs put the room upstairs over this one, its opening over the stairs (stairs.js).
      // 0.64.338: through a Hallway the room stands a hallway away, clear of every room placed so far.
      if (doorHall(f) || doorHall(p.g)) {
        const hp = hallPlace(h, f, p, out.map(o => houseBox(o.r, o.M)).filter(Boolean)); if (!hp) return;
        const e = { r: p.r, M: hp.M, hall: { a: h.r.id, f: f.id, g: p.g.id, L: hp.L, W: hp.W, ...(hp.len ? { len: hp.len } : {}) } }; placed.set(p.r.id, e); out.push(e);
        return;
      }
      const J = typeof isStair === 'function' && isStair(f) ? stairJoinM(h.r, f, p.r, p.g) : houseJoinM(h.r, f, p.r, p.g); if (!J) return;
      const e = { r: p.r, M: m2mul(h.M, J) }; placed.set(p.r.id, e); out.push(e);
    });
  }
  // 0.64.119: a room seen through a See through doorway of any room here stands behind it too, but only to look into
  // (see): it isn't part of the house (its walls, floor and doorway stay its own) and nothing goes on past it.
  out.slice().forEach(h => (h.r.fixtures || []).forEach(f => {
    const p = doorSee(f) && doorPartner(f); if (!p || placed.has(p.r.id)) return;
    const J = houseJoinM(h.r, f, p.r, p.g); if (!J) return;
    const e = { r: p.r, M: m2mul(h.M, J), see: true }; placed.set(p.r.id, e); out.push(e);
  }));
  const me = placed.get(r0.id); if (!me) return [{ r: r0, M: M2_ID }];
  const I = m2inv(me.M);
  return [me, ...out.filter(o => o !== me)].map(o => ({ r: o.r, M: m2mul(I, o.M), ...(o.see && o !== me ? { see: true } : {}), ...(o.hall ? { hall: o.hall } : {}) }));
}
// The joined rooms are drawn while walking, and in the 3D view with House on.
// 0.64.106 (Ayden 2026-11-30: "i dont want a house option i just want that on"): rooms joined at doorways always show
// together in 3D (no House button any more).
// 0.64.187 (Ayden 2026-12-03: "just have that mostly be a walk file thing, maybe for 3d just black out the doorways and
// have the rooms just appear on the top down layout like greyed out"): only Walk and the walk file draw the joined and
// See through rooms; the 3D view shows the open room alone, its doorways into other rooms blacked out
// (fixtures.js fixtBlackout3), and the plan shows the rooms round it in grey (housePlanSVG).
// 0.64.351 (Ayden 2026-12-11: "when i have it joined as one hous always see the other rooms"): the rooms joined as one
// house (Joined: one house, or Hallway between them) show round the open room in the 3D view again, cut where they
// reach into it (houseCut3). See through rooms stay Walk only (their doorways stay black in the 3D view); prints still
// draw one room.
function houseWalking() { return !!((typeof WALK === 'object' && (WALK.on || WALK.pending)) || (typeof WX === 'object' && WX.busy)); }
/* 0.64.487 (Ayden 2026-12-16: "when i entered the pantry room in the tab area, i could walk through the invisible door
   into the kitchen, when inspecting just this room have it show just this room and add a joined house plan above the
   1st room in that menu that will show it all"): picking a room in the room menu shows that room alone, in 3D and Walk
   (its doorways to other rooms blacked out and shut, fixtures.js fixtBlackout3); the menu's Joined house entry (above
   room 1, one per house) shows every joined room together, as before (ui.house3d, kept in this browser). A walk file
   always takes the whole house. */
function houseOn() { return !!ui.house3d || !!(typeof WX === 'object' && WX.busy); }
// The houses of the job (2 or more joined rooms): [{ id: its first room, rooms: [room...] }].
function houseList() {
  const done = new Set(), out = [];
  (S.rooms || []).forEach(r => {
    if (done.has(r.id)) return; const H = houseOf(r.id).filter(h => !h.see); H.forEach(h => done.add(h.r.id));
    if (H.length > 1) out.push({ id: H[0].r.id, rooms: H.map(h => h.r) });
  });
  return out;
}
// Room menu: show one room alone, or (house: true) the joined house it is in.
function roomPick(id, house) {
  const was = !!ui.house3d; ui.house3d = !!house;
  try { localStorage.setItem('cabinet-designer.v2.house3d', ui.house3d ? '1' : '0'); } catch (_) {}
  if (id !== S.roomId) { switchRoom(id); return; }
  if (was !== ui.house3d) { if (roomViewer) roomViewer.fitted = false; render(); }
}
// A pick from a room menu: a room's id, or __house:<first room> for a Joined house (stays in the open room when it is in it).
function roomMenuPick(v) {
  if (!String(v).startsWith('__house:')) return roomPick(v, false);
  const id = v.slice(8), h = houseList().find(x => x.id === id);
  roomPick(h && h.rooms.some(r => r.id === S.roomId) ? S.roomId : id, true);
}
function houseFrame() { return typeof WALK === 'object' && (WALK.on || WALK.pending) && roomById(WALK.frame) ? WALK.frame : S.roomId; }
function houseSize(id = S.roomId) { return houseOf(id).length; }

// The 3D view (not Walk, which cuts the house its own way, walk3d.js walkRooms): every other room is cut away inside the
// open room's box, and a room joined straight to it only on this side of the doorway's wall, so a room drawn reaching
// into this one (rooms put together from separate drawings, like a Mozaik job) never stands in it. Each piece gets a
// copy of its look with the cut; copies are kept while the same look comes back on the next draw (no shader rebuilds on
// every edit) and let go when it doesn't.
const HOUSE_CL = new Map();
function houseCut3(v) {
  if (typeof roomViewer === 'undefined' || v !== roomViewer) return;
  // 0.64.696: the spare-moment stand-in (preload.js roomStandIn3) keeps its copies apart, so getting the house ready
  // never lets go of the copies the view is drawing.
  const CL = v.houseCl || HOUSE_CL, keep = new Set();
  const done = () => { CL.forEach((k, m) => { if (!keep.has(m)) { k.forEach(c => c.dispose && c.dispose()); CL.delete(m); } }); };
  v.houseCut = false;
  if (!v || !v.root || !v.renderer || houseWalking() || !HOUSE3.M) return done();
  const r = curRoom(), M = r && HOUSE3.M[r.id]; if (!M) return done();
  const box = walkRoomBox(r, M); if (!box) return done();
  const planes = {};
  (r.fixtures || []).forEach(f => {
    const p = doorLive(f, r); if (!p || planes[p.r.id]) return;
    const d = doorWhere(r, f); if (!d) return;
    const c = m2pt(M, d.cx, d.cy), n = m2dir(M, d.g.n.x * d.inn, d.g.n.y * d.inn);
    planes[p.r.id] = [new THREE.Plane(new THREE.Vector3(-n.x, 0, -n.y), c.x * n.x + c.y * n.y + d.T / 2 + 0.05), ...box];
  });
  v.renderer.localClippingEnabled = true;
  v.root.children.forEach(g => {
    const id = g.userData.room; if (!id || id === S.roomId || g.userData.see) return;
    const pl = planes[id] || box, key = id + '|' + pl.length;
    g.traverse(o => {
      if (!o.material || o.isLight) return;
      const cl = m => {
        if (!m || m.clippingPlanes) return m;
        keep.add(m); let c = CL.get(m); if (!c) CL.set(m, c = new Map());
        let k = c.get(key); if (k && k.userData.srcV !== m.version) { k.dispose(); k = null; }
        if (!k) { k = m.clone(); k.userData.srcV = m.version; c.set(key, k); }
        k.clippingPlanes = pl; k.clipIntersection = true; return k;
      };
      o.material = Array.isArray(o.material) ? o.material.map(cl) : cl(o.material);
    });
    v.houseCut = true;
  });
  done();
}

// Before drawing: a wall on the same line as a wall of a room drawn earlier (the shared wall at a doorway) leaves that
// stretch to it, so the two never fight over the same faces; and a joined doorway is drawn once (casing, door), by the
// half with a door to open, else by the earlier room.
function housePrep(list) {
  list = list.filter(h => !h.see);
  const cover = new Map(), skip = new Set(), segs = [], at = new Map(list.map((h, i) => [h.r.id, i]));
  // 0.63.62 (Ayden 2026-11-25: "can still see the other side of things through the wall"): only a wall holding a joined
  // doorway leaves its line to the other room. Other walls that happen to lie on a wall of another room (rooms drawn
  // overlapping) stay; that room is cut away in Walk, and a room relying on its walls was left open.
  // 0.64.338: a Hallway's two doorways are on walls a hallway apart: neither gives way, and each is drawn.
  const hall = (f, p) => doorHall(f) || doorHall(p.g);
  const live = h => new Set((h.r.fixtures || []).filter(f => { const p = doorPartner(f); return p && !houseStair(f) && !hall(f, p) && at.has(p.r.id) && doorLiveAt(h.r, f, h.M, p, list[at.get(p.r.id)].M); }).map(f => f.wall));
  const all = [], half = new Map(), halfAdd = (k, iv) => { if (!half.has(k)) half.set(k, []); half.get(k).push(iv); };
  list.forEach(h => {
    const mine = [], dw = live(h), walls = [];
    (h.r.walls || []).forEach(w => {
      if (w.hidden) return;
      const a = m2pt(h.M, w.x1, w.y1), b = m2pt(h.M, w.x2, w.y2), L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 1) return;
      const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }, T = w.thick || 4, ivs = [];
      // 0.64.698 (Ayden 2026-12-23, Tracy Argyle: "this portion by the door is bad"): two joined rooms back to back on one
      // wall line (the closet's wall behind the hallway's) each drew the whole wall there, so the two walls' faces lay in
      // the same planes and flickered, one room's paint through the other's. Like a real shared wall, each keeps the half
      // on its own room's side (up to the lower wall's top), painted as that room; no doorway on it, so neither gives way.
      const side = withRoom(h.r, () => typeof wallRoomSide3 === 'function' ? wallRoomSide3(w) : 0), g = wg(w), n = m2dir(h.M, g.n.x, g.n.y);
      const me = { h, w, a, u, L, T, z: h.M.z || 0, H: w.height || 0, side, sn: { x: n.x * side, y: n.y * side }, door: dw.has(w.id) };
      all.forEach(o => {
        if (!side || !o.side || o.h === h || o.door || me.door || Math.abs(o.z - me.z) > 1) return;
        if (Math.abs(u.x * o.u.y - u.y * o.u.x) > 0.01 || Math.abs((o.a.x - a.x) * -u.y + (o.a.y - a.y) * u.x) > 0.75) return;
        if (o.sn.x * me.sn.x + o.sn.y * me.sn.y > -0.5) return;
        const q0 = (o.a.x - a.x) * u.x + (o.a.y - a.y) * u.y, q1 = q0 + o.L * (o.u.x * u.x + o.u.y * u.y);
        const lo = Math.max(0, Math.min(q0, q1)), hi = Math.min(L, Math.max(q0, q1)); if (hi - lo <= 1) return;
        const top = Math.min(me.H, o.H), at = p => { const x = a.x + u.x * p - o.a.x, y = a.y + u.y * p - o.a.y; return x * o.u.x + y * o.u.y; };
        halfAdd(h.r.id + ':' + w.id, { a0: lo, a1: hi, z1: top, keep: side });
        halfAdd(o.h.r.id + ':' + o.w.id, { a0: Math.min(at(lo), at(hi)), a1: Math.max(at(lo), at(hi)), z1: top, keep: o.side });
      });
      walls.push(me);
      segs.forEach(s => {
        // 0.64.107: only a wall on the same floor (a room upstairs has its own walls over this one's).
        if (Math.abs(s.z - (h.M.z || 0)) > 1) return;
        if (Math.abs(u.x * s.u.y - u.y * s.u.x) > 0.01) return;
        if (Math.abs((s.a.x - a.x) * -u.y + (s.a.y - a.y) * u.x) > 0.75) return;
        const p0 = (s.a.x - a.x) * u.x + (s.a.y - a.y) * u.y, p1 = (s.b.x - a.x) * u.x + (s.b.y - a.y) * u.y;
        const lo = Math.max(-T / 2 - 0.01, Math.min(p0, p1) - s.t / 2), hi = Math.min(L + T / 2 + 0.01, Math.max(p0, p1) + s.t / 2);
        if (hi - lo > 1) ivs.push({ a0: lo, a1: hi });
      });
      if (ivs.length) cover.set(h.r.id + ':' + w.id, ivs);
      if (dw.has(w.id)) mine.push({ a, b, u, t: T, z: h.M.z || 0 });
    });
    segs.push(...mine);
    all.push(...walls);
    (h.r.fixtures || []).forEach(f => {
      const p = doorPartner(f); if (!p || houseStair(f) || hall(f, p) || !at.has(p.r.id) || at.get(p.r.id) > at.get(h.r.id)) return;
      if (!doorLiveAt(h.r, f, h.M, p, list[at.get(p.r.id)].M)) return;
      if (doorHasLeaf(f) && !doorHasLeaf(p.g)) skip.add(p.r.id + ':' + p.g.id); else skip.add(h.r.id + ':' + f.id);
    });
  });
  return { cover, skip, half };
}
const houseStair = f => typeof isStair === 'function' && isStair(f);
// The lowest floor of the house (rooms upstairs stand higher, M.z).
function houseLow(list) { return Math.min(0, ...list.map(h => h.M.z || 0)); }
function houseCover(w) { return (HOUSE3.cover && HOUSE3.cover.get(S.roomId + ':' + w.id)) || null; }
// 0.64.698: the stretches of a wall shared back to back with a joined room's wall: only its own room's half is drawn there.
function houseHalf(w) { return (HOUSE3.half && HOUSE3.half.get(S.roomId + ':' + w.id)) || null; }
function houseSkip(f) { return !!(HOUSE3.skip && HOUSE3.skip.has(S.roomId + ':' + f.id)); }

// Draws each room of the house (list from houseOf) in its own group at its place; draw(i) draws the open room's things.
// The ceiling lights are shared out so a big house doesn't slow the 3D down, and only the first room's bounce light
// stays (it lights everything in the scene).
const HOUSE_LAMPS = 36;
function houseBuild3(v, list, draw) {
  HOUSE3.M = {}; HOUSE3.list = list; list.forEach(h => { HOUSE3.M[h.r.id] = h.M; });
  const prep = housePrep(list), root = v.root, groups = {};
  HOUSE3.cover = prep.cover; HOUSE3.skip = prep.skip; HOUSE3.half = prep.half;
  // 0.64.477: the house's 36 lamps shared by what each room's lights want (lights.js roomLampNeed), not evenly.
  // 0.64.534: the room you're in (first) and the house's main room (most cabinets) get their lights as they have them
  // alone; the others share what's left.
  const main = typeof houseMainIdx === 'function' ? houseMainIdx(list) : -1, lead = [0, main].filter(i => i >= 0 && !list[i].see);
  const share = typeof lampShares === 'function' ? lampShares(list.map((h, i) => h.see ? 0 : withRoom(h.r, () => roomLampNeed(lead.includes(i)))), HOUSE_LAMPS, lead) : null;
  LAMPS3.cap = Math.max(6, Math.floor(HOUSE_LAMPS / list.length)); LAMPS3.sh = 4; LAMPS3.shS = 4;
  let ceilN = 0;
  const low = houseLow(list), under = withRoom(list[0].r, () => texPickOf('floor')) || '';
  try {
    list.forEach((h, i) => {
      const grp = new THREE.Group(); grp.position.set(h.M.x, h.M.z || 0, h.M.y); grp.rotation.y = -m2ang(h.M);
      v.root = grp; LAMPS3.amb = i === 0; if (share) LAMPS3.cap = share[i];
      // 0.64.107: a room upstairs stands on its own floor, with the stairs' openings in it.
      try { withRoom(h.r, () => { draw(i); if ((h.M.z || 0) > low + 0.5 && layers3d().floor && typeof stairRoomFloor3 === 'function') stairRoomFloor3(v, houseUnder(list, h)); }); } finally { v.root = root; }
      // 0.64.465 (Ayden 2026-12-16, Covered Bridge: "none of the floors changed"): the house stands on one floor, the one
      // picked in the room you're in, so every joined room showed that floor. A room with its own floor pick lays it
      // over that, cut to its walls.
      if (i > 0 && !h.see && !((h.M.z || 0) > low + 0.5) && layers3d().floor && typeof roomFloor3 === 'function') withRoom(h.r, () => roomFloor3(grp, under));
      if (i === 0) ceilN = AUTO_CEIL.n;
      // 0.64.119: a See through room has its own floor and shows only through the doorway (walk3d.js seeRooms3).
      if (h.see && layers3d().floor) withRoom(h.r, () => { const r0 = v.root; v.root = grp; try { floor3(v, (h.r.walls || []).flatMap(w => [[w.x1, w.y1], [w.x2, w.y2]]), 0.04 /* 0.64.121: a hair over this room's floor, never in its plane */); } finally { v.root = r0; } });
      grp.userData.room = h.r.id; groups[h.r.id] = grp;
      if (h.see && typeof seeRoomPrep === 'function') seeRoomPrep(grp);
      root.add(grp);
    });
    // 0.64.338: each hallway goes with the room it leads out of (so Walk shows and cuts it with that room).
    list.forEach(h => { const hl = h.hall, grp = hl && groups[hl.a]; if (grp) hallBuild3(grp, roomById(hl.a), h.r, hl); });
    Object.values(groups).forEach(grp => grp.traverse(o => { o.userData.room = grp.userData.room; }));
  } finally {
    HOUSE3.cover = HOUSE3.skip = HOUSE3.half = null; LAMPS3.cap = Infinity; LAMPS3.sh = Infinity; LAMPS3.shS = Infinity; LAMPS3.amb = true; AUTO_CEIL.n = ceilN;
  }
}
// The hallway of a Hallway doorway, in room A's group (its own plan): side walls (and the ends round a doorway in an open
// side) in A's wall look, and a ceiling. The house floor already runs under it.
function hallBuild3(grp, rA, rB, hl) {
  const f = (rA.fixtures || []).find(x => x.id === hl.f), g = (rB.fixtures || []).find(x => x.id === hl.g); if (!f || !g) return;
  const R = typeof R3 !== 'undefined' && R3, wm = withRoom(rA, () => wallLook3(1, R ? realWall3(1) : flat3(cssVar('--wall3d'), 1)));
  const cm = withRoom(rA, () => ceilLook3(R ? realCeil3() : flat3(cssVar('--wall3d'))));
  hallPieces(rA, f, rB, g, hl).forEach(q => {
    let m;
    if (q.kind === 'ceil') {
      if (!layers3d().ceiling) return;
      m = new THREE.Mesh(new THREE.PlaneGeometry(q.w, q.d), cm); m.rotation.order = 'YXZ'; m.rotation.set(Math.PI / 2, -q.ang, 0, 'YXZ');
      m.position.set(q.x, q.z0, q.y); m.userData.noBounds = true; m.userData.isCeil = true;
    } else {
      m = new THREE.Mesh(new THREE.BoxGeometry(q.w, q.z1 - q.z0, q.d), wm); m.rotation.y = -q.ang;
      m.position.set(q.x, (q.z0 + q.z1) / 2, q.y); m.castShadow = m.receiveShadow = true;
    }
    m.userData.wall = true; m.userData.hall = true; grp.add(m);
  });
}
// The Hallway doorway's own settings (under The rooms): its length (shown as it is now when not typed) and clear width.
// 0.64.445: its shape, which way the other room is, and each way's length and width (seen from this room).
function hallProps(f, R) {
  if (!doorHall(f)) return joinOverlapNote(f);
  const h = houseOf(S.roomId).find(k => k.hall && (k.hall.f === f.id || k.hall.g === f.id)), p = doorPartner(f);
  const sh = hallShapeOf(f), shapeF = fld('Hallway shape', R, 'hallShape', sh, 'select', { options: [{ v: 'straight', l: 'Straight' }, { v: 'L', l: 'L (one turn)' }, { v: 'T', l: 'T (three ways)' }, { v: 'X', l: 'Four-way' }] });
  if (sh === 'straight') {
    const typed = +f.hallLen > 0 || !!(p && +p.g.hallLen > 0), z = p && hallSize(curRoom(), f, p.r, p.g);
    return `<div class="grid2">${shapeF}</div><div class="grid2">${fld('Hallway length', R, 'hallLen', h ? r3(h.hall.L) : +f.hallLen || 0, 'len')}${fld('Hallway width', R, 'hallW', h ? r3(h.hall.W) : z ? r3(z.W) : 36, 'len')}</div>
    <div class="note">${typed ? 'Length as typed (0 makes it just long enough again).' : 'Just long enough that the two rooms stay clear of each other. Type a length to set it.'} Wall face to wall face; width is inside the hallway.</div>`;
  }
  if (!p) return `<div class="grid2">${shapeF}</div>`;
  // The placed hallway, seen from this room: its ways' lengths (houseOf may have placed it from the other doorway).
  const mine = h && h.hall.f === f.id, t = hallTurnOf(f), other = esc(p.r.name || 'the other room');
  const lenOf = d => { if (!h || !h.hall.len) return 0; if (mine) return h.hall.len[d] || 0; const tB = hallTurnOf(p.g); return h.hall.len[d === 'back' ? tB : d === t ? 'back' : hallConv(d, t)] || 0; };
  const G = hallArms(curRoom(), f, p.r, p.g); if (!G) return `<div class="grid2">${shapeF}</div>`;
  const W = d => { const x = G.arms.find(o => o.d === d); return x ? r3(x.W) : 36; };
  const dirOpts = ds => ds.map(v => ({ v, l: { left: 'Left', right: 'Right', on: 'Straight on' }[v] }));
  const turnF = fld('Other room is', R, 'hallTurn', t, 'select', { options: dirOpts(sh === 'L' ? ['left', 'right'] : ['left', 'on', 'right']) });
  const spares = hallSparesOf(f), spareF = sh === 'T' ? fld('Other way goes', R, 'hallSpare', spares[0], 'select', { options: dirOpts(['left', 'on', 'right'].filter(d => d !== t)) }) : '';
  const way = d => ({ left: 'Left way', right: 'Right way', on: 'Straight-on way' })[d];
  const rows = [
    fld('Out of this room', R, 'hallLen', r3(lenOf('back')), 'len') + fld('Width', R, 'hallW', W('back'), 'len'),
    fld('Into the other room', R, 'hallLenB', r3(lenOf(t)), 'len') + fld('Width', R, 'hallWB', W(t), 'len'),
    ...spares.map(d => fld(`${way(d)} (closed)`, R, 'hallLen' + hallKey(d), r3(lenOf(d)), 'len') + fld('Width', R, 'hallW' + hallKey(d), W(d), 'len'))
  ];
  const typed = +f.hallLen > 0 && +p.g.hallLen > 0;
  return `<div class="grid2">${shapeF}${turnF}${spareF}</div>${rows.map(r => `<div class="grid2">${r}</div>`).join('')}
    <div class="note">The other room is ${other}. Left and right as you walk out of this room. Each way is measured from the middle of where the ways meet: to the doorway's wall face, or to the closed end. ${typed ? 'Lengths as typed (0 makes one just long enough again).' : 'A way with no length typed is just long enough that the rooms stay clear of each other.'} Widths are inside the hallway.</div>`;
}
// A Joined doorway whose two rooms run into each other once put together (more than their shared wall): says so, and
// that Hallway keeps them apart.
function joinOverlapNote(f) {
  const p = doorPartner(f); if (!p || doorSee(f) || doorSee(p.g) || doorHall(f) || doorHall(p.g) || houseStair(f)) return '';
  const H = houseOf(S.roomId), me = H[0], o = H.find(h => h.r.id === p.r.id); if (!o || !doorLiveAt(me.r, f, me.M, p, o.M)) return '';
  const a = houseBox(me.r, me.M), hb = houseBox(o.r, o.M);
  const t = Math.max(...[...(curRoom().walls || []), ...(p.r.walls || [])].map(w => w.thick || 4)) + 1;
  if (!a || !hb || Math.min(a.x1, hb.x1) - Math.max(a.x0, hb.x0) <= t || Math.min(a.y1, hb.y1) - Math.max(a.y0, hb.y0) <= t) return '';
  return `<div class="note warn">${esc(p.r.name)} runs into this room where they join, so Walk can show bits of it in here. Pick Hallway between them to keep the rooms apart.</div>`;
}
// Length or width of a Hallway, on both doorways (0 = back to the automatic one).
// 0.64.445: a shaped hallway's settings are on both doorways, each seen from its own room: its shape, which way the
// other room is (mirrored: out of one room right is out of the other left), its own way's length and width, and the
// closed ways' (turned into the other room's ways, hallConv).
function hallSet(f, field, v) {
  const p = doorPartner(f), num = o => k => { if (+v > 0) o[k] = r3(+v); else delete o[k]; };
  const shaped = hallShapeOf(f) !== 'straight';
  if (field === 'hallShape') {
    const sh = ['L', 'T', 'X'].includes(v) ? v : null;
    [f, p && p.g].filter(Boolean).forEach(o => {
      if (sh) o.hallShape = sh; else delete o.hallShape;
      // A new shape starts with every way just long enough (a straight length isn't a length of one way, nor back).
      delete o.hallLen; ['L', 'R', 'O'].forEach(k => delete o['hallLen' + k]);
    });
    if (sh) { f.hallTurn = hallTurnOf(f); if (sh === 'T') f.hallSpare = hallSparesOf(f)[0]; else delete f.hallSpare; }
    else ['hallTurn', 'hallSpare'].forEach(k => { delete f[k]; if (p) delete p.g[k]; });
    return hallMirror(f);
  }
  if (field === 'hallTurn' || field === 'hallSpare') {
    if (['left', 'right', 'on'].includes(v)) f[field] = v;
    f.hallTurn = hallTurnOf(f); if (hallShapeOf(f) === 'T') f.hallSpare = hallSparesOf(f)[0];
    return hallMirror(f);
  }
  if (!shaped) { if (field === 'hallLen' || field === 'hallW') { num(f)(field); if (p) num(p.g)(field); } return; }
  if (field === 'hallLen' || field === 'hallW') return num(f)(field);
  if (field === 'hallLenB' || field === 'hallWB') { if (p) num(p.g)(field.slice(0, -1)); return; }
  const m = /^hall(Len|W)([LRO])$/.exec(field); if (!m) return;
  num(f)(field); hallMirror(f);
}
// The other doorway made the same hallway as f, seen from its room.
function hallMirror(f) {
  const p = doorPartner(f); if (!p) return;
  const g = p.g, sh = hallShapeOf(f);
  if (sh === 'straight') { delete g.hallShape; delete g.hallTurn; delete g.hallSpare; return; }
  const t = hallTurnOf(f), dir = { L: 'left', R: 'right', O: 'on' };
  g.hallShape = sh; g.hallTurn = hallConv('back', t);
  if (sh === 'T') g.hallSpare = hallConv(hallSparesOf(f)[0], t); else delete g.hallSpare;
  ['Len', 'W'].forEach(k => {
    ['L', 'R', 'O'].forEach(K => delete g['hall' + k + K]);
    ['L', 'R', 'O'].forEach(K => { const v = f['hall' + k + K], d = hallConv(dir[K], t); if (v > 0 && d !== 'back') g['hall' + k + hallKey(d)] = v; });
  });
}
// How deep the floor of room h can be: down to the tops of the walls of the rooms below it.
function houseUnder(list, h) {
  const z = h.M.z || 0, tops = list.filter(k => (k.M.z || 0) < z - 0.5).map(k => (k.M.z || 0) + Math.max(0, ...(k.r.walls || []).map(w => +w.height || 96)));
  return tops.length ? z - Math.max(...tops) : 0;
}
// Every wall end of the house, in the scene.
// 0.64.125 (Ayden 2026-12-01: "windows dont interact with total room outside, and i can set outside view per room but
// you can see it doesnt really work"): a house gets ONE outside, round the whole house, unclipped, so every window and
// open side looks out at the same yard. It is the outside of the room you are in (Room tab › Outside), and changes when
// you walk into a room with another outside. (Each room used to add its own, cut to that room's box: through a window
// you saw part landscape, part grey and the floor.)
// 0.64.428 (Ayden 2026-12-15: "still loads really bad when entering a room ... no loading screen and constant
// stuttering after that, it will eventually all load and catch up"): a room with no Outside picked counted as Plain, so
// in Argil (2) (only the Kitchen has the yard) every step out of the kitchen took the yard away and every step back in
// built it again (about 0.2 s, then its pictures and looks arriving for seconds, with no loading screen: through a
// joined doorway nothing is meant to load). And the yard was missing from the other rooms' windows. A room with no
// Outside of its own now looks out at the house's (houseLandKind); only a room set to another outside changes it.
function houseLandKind(list) {
  const ok = k => typeof LAND_KINDS === 'object' && LAND_KINDS.some(o => o.v === k), L = (list || []).filter(h => !h.see);
  const cur = curRoom(), own = cur && cur.land;
  if (ok(own)) return own;
  const h = L.find(x => ok(x.r.land)); return h ? h.r.land : typeof landDefault === 'function' ? landDefault() : 'plain';
}
function houseLand3(v) {
  if (!v || !v.root || !v.real || typeof landAdd !== 'function') return;
  const H = (HOUSE3.list || []).filter(h => !h.see); if (!H.length) return;
  const old = v.root.children.find(o => o.userData.houseLand), P = houseWallPts(H), kind = houseLandKind(H);
  // Walking into a room with the same outside changes nothing (no rebuild, no hitch).
  const lk = typeof landKey === 'function' ? landKey(kind) : kind;
  if (old && old.userData.kind === lk) return;
  if (!P.length) return;
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]), t = 6, n = v.root.children.length;
  if (old) v.root.remove(old);
  landAdd(v, { x0: Math.min(...xs) - t, x1: Math.max(...xs) + t, y0: Math.min(...ys) - t, y1: Math.max(...ys) + t }, kind);
  const g = v.root.children.length > n - (old ? 1 : 0) ? v.root.children[v.root.children.length - 1] : null;
  if (g) { g.userData.houseLand = true; g.userData.kind = lk; }
  if (g !== old && typeof sunSet === 'function' && typeof SUN === 'object') sunSet(SUN.hour);
}
// 0.64.445: and the hallways' walls (a T's or four-way's closed ways can reach past the rooms), so the floor runs under them.
function houseWallPts(list) {
  const pts = list.flatMap(h => (h.r.walls || []).flatMap(w => [m2pt(h.M, w.x1, w.y1), m2pt(h.M, w.x2, w.y2)]).map(p => [p.x, p.y]));
  list.forEach(h => {
    const hl = h.hall, A = hl && list.find(k => k.r.id === hl.a), f = A && (A.r.fixtures || []).find(x => x.id === hl.f), g = A && (h.r.fixtures || []).find(x => x.id === hl.g);
    if (f && g) hallPieces(A.r, f, h.r, g, hl).forEach(q => { const b = hallRectBox(A.M, q); pts.push([b.x0, b.y0], [b.x1, b.y1]); });
  });
  return pts;
}

// Into the next room without drawing anything again (Walk through a joined doorway): what is open, picked and listed
// follows; the 3D stays as it is.
function roomQuiet(id) {
  if (!roomById(id) || id === S.roomId) return;
  S.roomId = id; save();
  ui.sel = null; ui.drawing = null; ui.ghost = null; fixSel();
  renderRoom.keep3d = true; render();
}

// 0.64.642 (Ayden 2026-12-21: "the actual program runs bad on the iPad"): a joined room's drawing is kept until something
// it is drawn from changes (the job or a library: jobRev, DATA_STAMP; its place in the house; the zoom; the plan's
// settings), so picking a cabinet in the open room doesn't draw every joined room again (Covered Bridge: 42 of the 67 ms
// of a pick's plan). What only the open room uses (the picked item, the panel under the drawing) is left out of the key.
const HOUSE_NB = new Map();
// 2026-12-27 (swarm): the panel under the drawing (dock, dockOpen, dockSec) flips Item <-> Helper on every pick, which drew
// every joined room again (~50 ms on 7th & Main). The one thing a joined room takes from it, whether the countertops show
// (planTopsOn: the Countertops panel open), is in the key on its own.
const HOUSE_NB_SKIP = new Set(['sel', 'view', 'multi', 'multiW', 'elevWall', 'ptab', 'dockCab', 'dockWas', 'quick', 'qeBig', 'mouse', 'typed', 'libSel', 'libFold', 'partSel', 'partEdit', 'dock', 'dockOpen', 'dockSec']);
function houseNbSVG(h, fs) {
  const draw = () => houseUpright(withRoom(h.r, () => planRoomSVG(null, fs, ui.px, true)), h.M);
  let k; try {
    k = JSON.stringify([typeof jobRev === 'number' ? jobRev : null, typeof DATA_STAMP === 'number' ? DATA_STAMP : null, h.r.id, h.M, fs, ui.px,
      Object.keys(ui).filter(x => !HOUSE_NB_SKIP.has(x)).map(x => [x, ui[x]]), typeof GPL === 'object' ? GPL : null, typeof openT === 'object' ? openT : null,
      typeof planTopsOn === 'function' ? planTopsOn() : null]);
  } catch (_) { return draw(); }
  const was = HOUSE_NB.get(h.r.id); if (was && was.k === k) return was.s;
  const out = draw(); HOUSE_NB.set(h.r.id, { k, s: out }); return out;
}
// The plan: the joined (and See through) rooms round the open one, drawn like it (0.64.530); a click on a room's name opens it.
function housePlanSVG(fs) {
  if (ui.printing || ui.drawWalls) return '';
  // 0.64.187: the rooms seen through See through doorways show in grey too (they're no longer drawn in 3D but in Walk).
  const H = houseOf(S.roomId); if (H.length < 2) return '';
  // 0.64.107: only the rooms on this floor (rooms upstairs or down are left out of the plan).
  // 0.64.338: the hallways between them. 0.64.530: drawn as walls, like the rooms round them.
  const halls = H.filter(h => h.hall && Math.abs(h.M.z || 0) < 1).map(h => {
    const A = H.find(k => k.r.id === h.hall.a), fA = A && (A.r.fixtures || []).find(x => x.id === h.hall.f), gB = (h.r.fixtures || []).find(x => x.id === h.hall.g);
    if (!A || !fA || !gB) return '';
    return hallPieces(A.r, fA, h.r, gB, h.hall).filter(q => q.kind === 'wall').map(q => {
      const c = Math.cos(q.ang), sn = Math.sin(q.ang), P = (a, b) => m2pt(A.M, q.x + c * a - sn * b, q.y + sn * a + c * b);
      return `<polygon class="wallpoly house-nb nss" pointer-events="none" points="${polyPts([P(-q.w / 2, -q.d / 2), P(q.w / 2, -q.d / 2), P(q.w / 2, q.d / 2), P(-q.w / 2, q.d / 2)])}"/>`;
    }).join('');
  }).join('');
  // 0.64.530 (Ayden 2026-12-17: "when you were in the joined house mode all the plans were as visible as the kitchen"):
  // each joined room is drawn by the plan's own room drawing (views2d.js planRoomSVG), so it shows everything the open
  // room does: walls with names and lengths, cabinets with numbers, panels, fillers, appliances, doors, windows, lights,
  // soffits, beams and molding. It was a grey outline of cabinet boxes and walls only. Words stay upright on screen
  // (houseUpright), and the room still only opens from its name.
  return halls + H.slice(1).filter(h => Math.abs(h.M.z || 0) < 1).map(h => {
    const M = h.M, s = houseNbSVG(h, fs);
    const m = roomMid(h.r), c = m && m2pt(M, m.x, m.y);
    return `<g class="house-nb" pointer-events="none" transform="matrix(${r3(M.c)} ${r3(M.s)} ${r3(-M.s)} ${r3(M.c)} ${r3(M.x)} ${r3(M.y)})">${s}</g>`
      + (c ? `<text class="house-lbl" data-hroom="${esc(h.r.id)}" x="${r3(c.x)}" y="${r3(c.y)}" font-size="${fs * 1.15}" text-anchor="middle" dominant-baseline="middle"><title>Open ${esc(h.r.name)}</title>${esc(h.r.name)}</text>` : '');
  }).join('');
}
// A joined room's drawing sits in a group turned by its place in the house (M). Each word in it is turned back so it reads
// on screen the way it would in its own room's plan: level, or along its wall the right way up.
function houseUpright(s, M) {
  const th = Math.atan2(M.s, M.c) * 180 / Math.PI;
  if (Math.abs(th) < 0.01) return s;
  return s.replace(/<text\b([^>]*)>/g, (all, at) => {
    const x = +((at.match(/\sx="([^"]*)"/) || [])[1] || 0), y = +((at.match(/\sy="([^"]*)"/) || [])[1] || 0);
    const rm = at.match(/\stransform="rotate\(([-\d.e]+)[^"]*"/), a = rm ? +rm[1] : null;
    let net = 0;
    if (a !== null) { net = ((a + th) % 360 + 540) % 360 - 180; if (net > 90) net -= 180; else if (net <= -90) net += 180; }
    const t = `transform="rotate(${r3(net - th)} ${x} ${y})"`;
    return '<text' + (rm ? at.replace(/\stransform="[^"]*"/, ' ' + t) : at + ' ' + t) + '>';
  });
}
// Joined on a doorway is one setting for both halves.
// 0.64.119: 'join' (one house), 'see' (See through: lined up, apart) or 'off' (Walk jumps); true/false as before.
// 0.64.338: 'hall' (Hallway: one house, a hallway between).
function doorSetJoin(f, on) {
  const p = doorPartner(f) || (() => { const r = roomById(f.leadsTo), g = r && (r.fixtures || []).find(x => x.id === f.leadsDoor); return g ? { r, g } : null; })();
  const set = o => { if (on === 'see' || on === 'hall') o.join = on; else if (on === true || on === 'join') delete o.join; else o.join = false; };
  set(f); if (p) set(p.g);
}
// 0.64.100 (Ayden 2026-12-01: "some doorways dont have the option to join rooms"): Leads to links the other room's first
// free doorway, so a doorway whose room had none free (or picked the wrong one of two) never joined: no Joined box, and
// through it Walk showed only floor and sky. Meets picks which doorway of the other room this one is, any of them
// (one already linked elsewhere is moved here), or a new doorway the same as this one on a wall of that room.
// 0.64.106 (Ayden 2026-11-30: "it wants to connect to walls with cabinets instead of the open space"): a new doorway goes
// in the open part of a wall (the longest stretch with no cabinet, appliance, doorway or shape against it), on an open
// side of the room (a hidden Mozaik wall, or a side with no wall at all: a hidden wall is added there), never over
// cabinets. Open sides come first in the list; a wall with no stretch wide enough isn't offered.
function doorFreeSpot(r, w, width) {
  const g = wg(w), L = g.L, busy = [], T = (w.thick || 4) / 2;
  if (!w.hidden) withRoom(r, () => {
    (r.cabinets || []).forEach(c => {
      const P = typeof cabPoly === 'function' ? cabPoly(c) : null; if (!P || !P.length) return;
      const pr = P.map(p => ({ a: (p.x - w.x1) * g.u.x + (p.y - w.y1) * g.u.y, n: Math.abs((p.x - w.x1) * g.n.x + (p.y - w.y1) * g.n.y) }));
      if (Math.min(...pr.map(q => q.n)) > T + 3) return;
      busy.push([Math.min(...pr.map(q => q.a)), Math.max(...pr.map(q => q.a))]);
    });
  });
  (r.fixtures || []).concat(r.shapes || []).forEach(x => { if (x.wall === w.id && x.w > 0) busy.push([x.off, x.off + x.w]); });
  busy.sort((p, q) => p[0] - q[0]);
  let at = 0, best = null;
  const gap = (a, b) => { if (b - a > (best ? best.b - best.a : -1)) best = { a, b }; };
  busy.forEach(([a, b]) => { if (a > at) gap(at, Math.min(a, L)); at = Math.max(at, b); });
  if (at < L) gap(at, L);
  // Keep clear of the corners by the walls' thickness, so the casing doesn't run into the next wall.
  if (!best) return null;
  const a = best.a + (best.a < 0.5 ? T * 2 : 0), b = best.b - (best.b > L - 0.5 ? T * 2 : 0);
  return b - a >= width ? { off: r3(Math.max(0, (a + b - width) / 2)), free: b - a } : null;
}
// The open sides of a room drawn with no wall there. A run of walls with two loose ends is closed the way its end walls
// point (an L: on along each end wall to where they'd meet), so a doorway there stays square to the room; anything
// else uses Walk's Close open sides stretches.
function doorOpenSides(r) {
  const ws = (r.walls || []).filter(w => !w.hidden && !w.island && Math.hypot(w.x2 - w.x1, w.y2 - w.y1) > 1);
  const ends = [];
  ws.forEach(w => [[w.x1, w.y1, w.x2, w.y2], [w.x2, w.y2, w.x1, w.y1]].forEach(([x, y, ox, oy]) => {
    if (ws.some(v => v !== w && [[v.x1, v.y1], [v.x2, v.y2]].some(([a, b]) => Math.hypot(a - x, b - y) <= (v.thick || 4) + 2))) return;
    const L = Math.hypot(x - ox, y - oy); ends.push({ x, y, dx: (x - ox) / L, dy: (y - oy) / L, w });
  }));
  if (ends.length === 2) {
    const [P, Q] = ends, cr = P.dx * Q.dy - P.dy * Q.dx, segs = [];
    if (Math.abs(cr) < 1e-6) segs.push([P, Q]);
    else {
      const t = ((Q.x - P.x) * Q.dy - (Q.y - P.y) * Q.dx) / cr, u = ((Q.x - P.x) * P.dy - (Q.y - P.y) * P.dx) / cr;
      if (t > -1 && u > -1) { const C = { x: P.x + P.dx * t, y: P.y + P.dy * t }; segs.push([P, C, P.w], [C, Q, Q.w]); } else segs.push([P, Q]);
    }
    return segs.map(([A, B, w]) => ({ ax: A.x, ay: A.y, bx: B.x, by: B.y, w })).filter(q => Math.hypot(q.bx - q.ax, q.by - q.ay) > 6);
  }
  return typeof walkOpenSides === 'function' ? walkOpenSides(r.walls || []).segs : [];
}
function doorMeetOpts(f) {
  const r = roomById(f.leadsTo); if (!r) return [];
  const wn = w => 'Wall ' + ((r.walls || []).indexOf(w) + 1), nm = fixtName(f).toLowerCase();
  // Each doorway told apart by its size and place on its wall; one that already meets a doorway of another room isn't
  // offered (pick that room's doorway to move it).
  const where = g => { const w = (r.walls || []).find(x => x.id === g.wall); return w ? (w.hidden ? 'in the open side' : `on ${wn(w)}, ${fmtLen(g.off)} along`) : ''; };
  const opts = (r.fixtures || []).filter(g => (g.kind === 'door' || g.kind === 'opening') && (g.id === f.leadsDoor || !(roomById(g.leadsTo) && g.leadsDoor && g.leadsTo !== S.roomId)))
    .sort((a, b) => (b.id === f.leadsDoor) - (a.id === f.leadsDoor))
    .map(g => ({ v: g.id, l: `${g.id === f.leadsDoor ? '✓ ' : ''}${fixtName(g)} ${fmtLen(g.w)} wide ${where(g)}${g.meetFor === f.id ? ' (added for this doorway)' : ''}${g.id !== f.leadsDoor && g.leadsDoor && g.leadsTo === S.roomId ? ` (now meets ${fixtName(fixtList().find(x => x.id === g.leadsDoor) || {}) || "another doorway"} here)` : ''}` }));
  const open = [], walls = [];
  (r.walls || []).filter(w => !w.island).forEach(w => {
    const sp = doorFreeSpot(r, w, f.w); if (!sp) return;
    (w.hidden ? open : walls).push({ free: sp.free, v: 'new:' + w.id, l: w.hidden ? `New ${nm} in the open side (${fmtLen(sp.free)} open)` : `New ${nm} on ${wn(w)} (${fmtLen(sp.free)} clear)` });
  });
  // Sides with no wall at all (the room is drawn open there).
  doorOpenSides(r).forEach((q, i) => {
    // One already holding a hidden wall (added here before, or a Mozaik open wall) is listed by that wall instead.
    const mx = (q.ax + q.bx) / 2, my = (q.ay + q.by) / 2;
    if ((r.walls || []).some(w => w.hidden && (() => { const g = wg(w), a = (mx - w.x1) * g.u.x + (my - w.y1) * g.u.y; return a > -1 && a < g.L + 1 && Math.abs((mx - w.x1) * g.n.x + (my - w.y1) * g.n.y) < (w.thick || 4) + 1; })())) return;
    const L = Math.hypot(q.bx - q.ax, q.by - q.ay); if (L >= f.w + 1) open.push({ v: 'side:' + i, l: `New ${nm} in the open side${q.w ? ' next to ' + wn(q.w) : ''} (${fmtLen(L)} with no wall)` });
  });
  walls.sort((p, q) => q.free - p.free);
  const cur = opts.filter(o => o.v === f.leadsDoor), rest = opts.filter(o => o.v !== f.leadsDoor);
  // In groups, so each kind of choice is plain: open sides first, then the doorways already there, then new ones on a wall.
  const G = (a, g) => a.map(({ v, l }) => ({ v, l, g }));
  const all = [...G(cur), ...G(open, 'Open sides of ' + r.name), ...G(rest, 'Doorways already in ' + r.name), ...G(walls, 'New doorway in a clear stretch of wall'),
    // 0.64.205: or not through to that room yet: the doorway shows black (fixtures.js doorBlackSet).
    ...G([{ v: '__black', l: "Blacked out (can't go through yet)" }], 'Not open yet')];
  return f.leadsDoor && all.some(o => o.v === f.leadsDoor) ? all : [{ v: '', l: 'Pick its doorway in ' + r.name }, ...all];
}
// A doorway Meets added for doorway f (and the hidden wall it added for it) goes again when f meets another one or leads
// somewhere else, so trying a few choices leaves no spare doorways behind.
function doorMadeGone(r, g, f) {
  if (!r || !g || g.meetFor !== f.id || g.leadsDoor) return;
  r.fixtures = (r.fixtures || []).filter(x => x !== g);
  const w = (r.walls || []).find(x => x.id === g.wall);
  if (w && w.meetFor === f.id && !(r.fixtures || []).some(x => x.wall === w.id) && !(r.cabinets || []).some(c => c.wall === w.id) && !(r.shapes || []).some(x => x.wall === w.id)) r.walls = r.walls.filter(x => x !== w);
}
// 0.64.695 (Ayden 2026-12-23, Tracy Argyle butler's pantry: "this oven cabinet ... is into the wall"): an open side of a
// room is where its runs end (Mozaik draws no wall there; its wall lengths are clear to that line). The hidden wall a
// doorway Meets adds there stood with its centre line on it, and joined rooms share one centre line (houseJoinM), so the
// other room's wall stood half its thickness inside this room: 3" over the pantry's fillers, oven tower and drawer bank.
// The wall now takes the thickness of the wall it meets and stands just outside the room, its room face on that line.
function openSideOut(r, w, f) {
  const here = roomById(S.roomId), fw = here && (here.walls || []).find(x => x.id === f.wall);
  const T = +(fw && fw.thick) || +w.thick || 4.5, m = typeof roomMid === 'function' && roomMid(r); w.thick = T;
  if (!m) return;
  const g = wg(w), s = (m.x - w.x1) * g.n.x + (m.y - w.y1) * g.n.y > 0 ? -1 : 1, d = s * T / 2;
  w.x1 = r3(w.x1 + g.n.x * d); w.y1 = r3(w.y1 + g.n.y * d); w.x2 = r3(w.x2 + g.n.x * d); w.y2 = r3(w.y2 + g.n.y * d);
}
function doorMeet(f, v) {
  const here = S.roomId, r = roomById(f.leadsTo); if (!r || r.id === here) return;
  // Whatever this door was linked with lets go of it.
  const old = (r.fixtures || []).find(x => x.id === f.leadsDoor);
  if (old && old.leadsDoor === f.id) { delete old.leadsTo; delete old.leadsDoor; delete old.join; }
  delete f.leadsDoor; delete f.join;
  if (old && old.id !== v) doorMadeGone(r, old, f);
  if (!v) return;
  let g;
  if (v.startsWith('new:') || v.startsWith('side:')) {
    let w;
    if (v.startsWith('side:')) {
      // An open side with no wall: a hidden wall along it holds the doorway (nothing is drawn there).
      const q = doorOpenSides(r)[+v.slice(5)]; if (!q) return;
      const like = (r.walls || []).find(x => !x.hidden) || {};
      w = { id: uid('w'), x1: r3(q.ax), y1: r3(q.ay), x2: r3(q.bx), y2: r3(q.by), thick: like.thick || 4.5, height: like.height || 96, hidden: true, meetFor: f.id };
      (r.walls = r.walls || []).push(w);
      openSideOut(r, w, f);
    } else {
      w = (r.walls || []).find(x => x.id === v.slice(4));
      // An open side drawn as a wall with no thickness (a bid's open side) stands out of the room the same way.
      if (w && w.hidden && !(+w.thick > 0) && !(r.fixtures || []).some(x => x.wall === w.id)) openSideOut(r, w, f);
    }
    if (!w) return;
    const sp = doorFreeSpot(r, w, f.w) || { off: r3(Math.max(0, (wg(w).L - f.w) / 2)) };
    g = { ...clone(f), id: uid('fx'), wall: w.id, off: sp.off, side: 1, meetFor: f.id };
    delete g.leadsTo; delete g.leadsDoor; delete g.join; delete g.fromMozaik;
    (r.fixtures = r.fixtures || []).push(g);
  } else g = (r.fixtures || []).find(x => x.id === v);
  if (!g) return;
  // The doorway it was linked with before (in some other room) lets go of it.
  const was = roomById(g.leadsTo), wd = was && (was.fixtures || []).find(x => x.id === g.leadsDoor);
  if (wd && wd.leadsDoor === g.id && wd !== f) { delete wd.leadsDoor; delete wd.join; }
  g.leadsTo = here; g.leadsDoor = f.id; delete g.join; f.leadsDoor = g.id;
}
