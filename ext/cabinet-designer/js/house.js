// House (0.63.53, Ayden 2026-11-24: "draw up a whole job connected but price it as rooms ... so when you're in walk mode
// it feels like a smoother transition"). Rooms stay their own drawings (pricing, cut lists, prints and quotes are per
// room, as before); a doorway that Leads to another room also joins the two rooms there, so the house lays itself out:
// the other room stands against this one, its linked door in the same opening, back to back on the same wall.
// Untick Joined on the doorway for two rooms that aren't really side by side (Walk then jumps between them as before).
// Walk draws every joined room at once (walk3d.js), the 3D view's House button shows them all, and the plan shows the
// joined rooms round the open one in light grey. The math (m2pt, m2mul ...) and doorPartner live in walk3d.js, which
// the walk file carries too.
'use strict';
// The last 3D build: where each drawn room is in the scene (M), and while building, the walls already drawn by an
// earlier room (cover) and the doorway halves left to their partner (skip).
const HOUSE3 = { M: {}, cover: null, skip: null };
function houseM(id) { return HOUSE3.M[id] || null; }

// Where room B goes so that its door g is the same opening as door f of room A: B's place in A's plan. The walls
// share one centre line and face opposite ways (each room's inside is on its own side of it).
function houseJoinM(rA, f, rB, g) {
  const a = doorWhere(rA, f), b = doorWhere(rB, g); if (!a || !b) return null;
  const nA = { x: a.g.n.x * a.inn, y: a.g.n.y * a.inn }, nB = { x: b.g.n.x * b.inn, y: b.g.n.y * b.inn };
  const t = Math.atan2(-nA.y, -nA.x) - Math.atan2(nB.y, nB.x);
  // Square turns stay exactly square, so walls drawn at right angles line up without slivers.
  const sq = v => Math.abs(v) < 1e-4 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-4 ? Math.sign(v) : v;
  const M = { c: sq(Math.cos(t)), s: sq(Math.sin(t)), x: 0, y: 0 }, p = m2pt(M, b.cx, b.cy);
  M.x = a.cx - p.x; M.y = a.cy - p.y;
  return M;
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
  return [me, ...out.filter(o => o !== me)].map(o => ({ r: o.r, M: m2mul(I, o.M), ...(o.see && o !== me ? { see: true } : {}) }));
}
// The joined rooms are drawn while walking, and in the 3D view with House on.
// 0.64.106 (Ayden 2026-11-30: "i dont want a house option i just want that on"): rooms joined at doorways always show
// together in 3D (no House button any more).
function houseOn() { return true; }
function houseFrame() { return typeof WALK === 'object' && (WALK.on || WALK.pending) && roomById(WALK.frame) ? WALK.frame : S.roomId; }
function houseSize(id = S.roomId) { return houseOf(id).length; }

// Before drawing: a wall on the same line as a wall of a room drawn earlier (the shared wall at a doorway) leaves that
// stretch to it, so the two never fight over the same faces; and a joined doorway is drawn once (casing, door), by the
// half with a door to open, else by the earlier room.
function housePrep(list) {
  list = list.filter(h => !h.see);
  const cover = new Map(), skip = new Set(), segs = [], at = new Map(list.map((h, i) => [h.r.id, i]));
  // 0.63.62 (Ayden 2026-11-25: "can still see the other side of things through the wall"): only a wall holding a joined
  // doorway leaves its line to the other room. Other walls that happen to lie on a wall of another room (rooms drawn
  // overlapping) stay; that room is cut away in Walk, and a room relying on its walls was left open.
  const live = h => new Set((h.r.fixtures || []).filter(f => { const p = doorPartner(f); return p && !houseStair(f) && at.has(p.r.id) && doorLiveAt(h.r, f, h.M, p, list[at.get(p.r.id)].M); }).map(f => f.wall));
  list.forEach(h => {
    const mine = [], dw = live(h);
    (h.r.walls || []).forEach(w => {
      if (w.hidden) return;
      const a = m2pt(h.M, w.x1, w.y1), b = m2pt(h.M, w.x2, w.y2), L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 1) return;
      const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }, T = w.thick || 4, ivs = [];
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
    (h.r.fixtures || []).forEach(f => {
      const p = doorPartner(f); if (!p || houseStair(f) || !at.has(p.r.id) || at.get(p.r.id) > at.get(h.r.id)) return;
      if (!doorLiveAt(h.r, f, h.M, p, list[at.get(p.r.id)].M)) return;
      if (doorHasLeaf(f) && !doorHasLeaf(p.g)) skip.add(p.r.id + ':' + p.g.id); else skip.add(h.r.id + ':' + f.id);
    });
  });
  return { cover, skip };
}
const houseStair = f => typeof isStair === 'function' && isStair(f);
// The lowest floor of the house (rooms upstairs stand higher, M.z).
function houseLow(list) { return Math.min(0, ...list.map(h => h.M.z || 0)); }
function houseCover(w) { return (HOUSE3.cover && HOUSE3.cover.get(S.roomId + ':' + w.id)) || null; }
function houseSkip(f) { return !!(HOUSE3.skip && HOUSE3.skip.has(S.roomId + ':' + f.id)); }

// Draws each room of the house (list from houseOf) in its own group at its place; draw(i) draws the open room's things.
// The ceiling lights are shared out so a big house doesn't slow the 3D down, and only the first room's bounce light
// stays (it lights everything in the scene).
function houseBuild3(v, list, draw) {
  HOUSE3.M = {}; HOUSE3.list = list; list.forEach(h => { HOUSE3.M[h.r.id] = h.M; });
  const prep = housePrep(list), root = v.root;
  HOUSE3.cover = prep.cover; HOUSE3.skip = prep.skip;
  LAMPS3.cap = Math.max(6, Math.floor(36 / list.length)); LAMPS3.sh = 8;
  let ceilN = 0;
  const low = houseLow(list);
  try {
    list.forEach((h, i) => {
      const grp = new THREE.Group(); grp.position.set(h.M.x, h.M.z || 0, h.M.y); grp.rotation.y = -m2ang(h.M);
      v.root = grp; LAMPS3.amb = i === 0;
      // 0.64.107: a room upstairs stands on its own floor, with the stairs' openings in it.
      try { withRoom(h.r, () => { draw(i); if ((h.M.z || 0) > low + 0.5 && layers3d().floor && typeof stairRoomFloor3 === 'function') stairRoomFloor3(v, houseUnder(list, h)); }); } finally { v.root = root; }
      if (i === 0) ceilN = AUTO_CEIL.n;
      // 0.64.119: a See through room has its own floor and shows only through the doorway (walk3d.js seeRooms3).
      if (h.see && layers3d().floor) withRoom(h.r, () => { const r0 = v.root; v.root = grp; try { floor3(v, (h.r.walls || []).flatMap(w => [[w.x1, w.y1], [w.x2, w.y2]]), 0.04 /* 0.64.121: a hair over this room's floor, never in its plane */); } finally { v.root = r0; } });
      grp.traverse(o => { o.userData.room = h.r.id; });
      if (h.see && typeof seeRoomPrep === 'function') seeRoomPrep(grp);
      root.add(grp);
    });
  } finally {
    HOUSE3.cover = HOUSE3.skip = null; LAMPS3.cap = Infinity; LAMPS3.sh = Infinity; LAMPS3.amb = true; AUTO_CEIL.n = ceilN;
  }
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
function houseLand3(v) {
  if (!v || !v.root || !v.real || typeof landAdd !== 'function') return;
  const H = (HOUSE3.list || []).filter(h => !h.see); if (!H.length) return;
  const old = v.root.children.find(o => o.userData.houseLand), P = houseWallPts(H);
  // Walking into a room with the same outside changes nothing (no rebuild, no hitch).
  if (old && old.userData.kind === landOf()) return;
  if (!P.length) return;
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]), t = 6, n = v.root.children.length;
  if (old) v.root.remove(old);
  landAdd(v, { x0: Math.min(...xs) - t, x1: Math.max(...xs) + t, y0: Math.min(...ys) - t, y1: Math.max(...ys) + t });
  const g = v.root.children.length > n - (old ? 1 : 0) ? v.root.children[v.root.children.length - 1] : null;
  if (g) { g.userData.houseLand = true; g.userData.kind = landOf(); }
  if (g !== old && typeof sunSet === 'function' && typeof SUN === 'object') sunSet(SUN.hour);
}
function houseWallPts(list) { return list.flatMap(h => (h.r.walls || []).flatMap(w => [m2pt(h.M, w.x1, w.y1), m2pt(h.M, w.x2, w.y2)]).map(p => [p.x, p.y])); }

// Into the next room without drawing anything again (Walk through a joined doorway): what is open, picked and listed
// follows; the 3D stays as it is.
function roomQuiet(id) {
  if (!roomById(id) || id === S.roomId) return;
  S.roomId = id; save();
  ui.sel = null; ui.drawing = null; ui.ghost = null; fixSel();
  renderRoom.keep3d = true; render();
}

// The plan: the joined rooms round the open one, in light grey; a click on a room's name opens it.
function housePlanSVG(fs) {
  if (ui.printing || ui.drawWalls) return '';
  const H = houseOf(S.roomId).filter(h => !h.see); if (H.length < 2) return '';
  // 0.64.107: only the rooms on this floor (rooms upstairs or down are left out of the plan).
  return H.slice(1).filter(h => Math.abs(h.M.z || 0) < 1).map(h => {
    const M = h.M; let s = '';
    withRoom(h.r, () => {
      S.cabinets.forEach(c => { const p = cabPoly(c); if (p) s += `<polygon class="hn-cab nss" points="${polyPts(p)}"/>`; });
      S.walls.forEach(w => {
        if (w.hidden) return;
        const g = wg(w), t = (w.thick || 4) / 2, P = (a, b) => ({ x: w.x1 + g.u.x * a + g.n.x * b, y: w.y1 + g.u.y * a + g.n.y * b });
        s += `<polygon class="hn-wall nss" points="${polyPts([P(-t, -t), P(g.L + t, -t), P(g.L + t, t), P(-t, t)])}"/>`;
      });
    });
    const m = roomMid(h.r), c = m && m2pt(M, m.x, m.y);
    return `<g class="house-nb" pointer-events="none" transform="matrix(${r3(M.c)} ${r3(M.s)} ${r3(-M.s)} ${r3(M.c)} ${r3(M.x)} ${r3(M.y)})">${s}</g>`
      + (c ? `<text class="house-lbl" data-hroom="${esc(h.r.id)}" x="${r3(c.x)}" y="${r3(c.y)}" font-size="${fs * 1.15}" text-anchor="middle" dominant-baseline="middle"><title>Open ${esc(h.r.name)}</title>${esc(h.r.name)}</text>` : '');
  }).join('');
}
// Joined on a doorway is one setting for both halves.
// 0.64.119: 'join' (one house), 'see' (See through: lined up, apart) or 'off' (Walk jumps); true/false as before.
function doorSetJoin(f, on) {
  const p = doorPartner(f) || (() => { const r = roomById(f.leadsTo), g = r && (r.fixtures || []).find(x => x.id === f.leadsDoor); return g ? { r, g } : null; })();
  const set = o => { if (on === 'see') o.join = 'see'; else if (on === true || on === 'join') delete o.join; else o.join = false; };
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
  const all = [...G(cur), ...G(open, 'Open sides of ' + r.name), ...G(rest, 'Doorways already in ' + r.name), ...G(walls, 'New doorway in a clear stretch of wall')];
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
    } else w = (r.walls || []).find(x => x.id === v.slice(4));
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
