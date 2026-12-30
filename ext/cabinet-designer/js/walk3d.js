// Walk: a first-person tour of the room in the 3D view, at eye height (5'6").
// Keys W A S D or the arrows walk (Shift walks faster), dragging looks around, a click or tap on a cabinet opens
// or closes its doors and drawers, Esc stops. On a tablet a small stick at the bottom left walks.
// Full screen (button or F) fills the screen and locks the mouse: moving the mouse looks, a click opens what is
// under the dot in the middle, Esc leaves full screen (a second Esc stops walking).
// Walking speeds up and slows down smoothly, at the same pace whatever the frame rate.
// Walls, cabinets, tops, appliances and shapes all block the way; doorways in walls are open.
// C crouches (eye down to 30", to look into base cabinets) and C again stands up; on a phone, the Crouch button.
'use strict';
const WALK = { on: false, eye: 66, crouchEye: 30, r: 9, speed: 54, fast: 120, vx: 0, vz: 0, turnV: 0 };
// 0.64.607 (Ayden 2026-12-19: "when walking around and clicking items sometimes i highlight them in walk, that shouldnt
// be possible"): while walking the 3D view is Walk's alone. Shift walks faster, and a click with Shift (or Ctrl) held
// went to the 3D view's own Shift/Ctrl-click pick (quick.js) first, which picked the cabinet (blue) instead of opening
// it. Every editing tool that listens on the page for presses on the 3D view asks this first and stays out of it.
function walkOwns(e) { return WALK.on && !!(e && e.target && e.target.closest && e.target.closest('#room3d')); }
// 0.64.99 (Ayden 2026-12-01: "when walking add a C to crouch button"): crouching is a toggle, so you can crouch and
// then look round with the mouse or a finger. The eye eases down and up (WALK.eyeY) rather than jumping. Walls and
// cabinets still block you as if standing, so you can't crouch under a wall cabinet and stand up inside it.
// Crouched walks at 60% of the pace.
function walkEyeWant() { return WALK.crouch ? WALK.crouchEye : WALK.eye; }
function walkCrouch(on) {
  if (!WALK.on) return;
  WALK.crouch = on === undefined ? !WALK.crouch : !!on;
  walkCrouchBtn(); walkLoop();
}
// 0.64.125 (Ayden 2026-12-01: "add keybinds for all of the walk tools with a tiny key below the word so they know what
// to press"): each Walk bar button's word with its key in small letters under it (not on touch screens).
const WALK_KEYS = { help: 'H', prev: 'P', next: 'N', full: 'F', lights: 'L', crouch: 'C', stop: 'Esc', sun: '[ ]', home: 'R' };
function wkLabel(text, k) {
  const key = WALK_KEYS[k]; if (!key || matchMedia('(pointer: coarse)').matches) return text;
  return `<span class="wkl">${text}<kbd class="wkk">${key}</kbd></span>`;
}
function walkCrouchBtn() {
  const b = WALK.ui && WALK.ui.querySelector('[data-walk=crouch]'); if (!b) return;
  b.innerHTML = `${icon(WALK.crouch ? 'check' : 'down')}${b.classList.contains('walkcrouch') ? (WALK.crouch ? 'Stand up' : 'Crouch') : wkLabel(WALK.crouch ? 'Stand up' : 'Crouch', 'crouch')}`;
  b.classList.toggle('on', !!WALK.crouch); b.setAttribute('aria-pressed', String(!!WALK.crouch));
}

/* ---------- Rooms joined into one house (0.63.53) ---------- */
// A doorway that leads to another room joins the two rooms there (unless Joined is unticked): the other room stands
// against this one with its linked door in the same opening. Walk draws every joined room at once, so walking through
// the doorway just carries on into the next room. Each room keeps its own plan; M is where a room sits in the scene:
// its plan point x,y is at (c*x - s*y + x, s*x + c*y + y) there (the scene's x and z).
// 0.64.107: z is how high the room's floor is (a room upstairs, joined by stairs: stairs.js).
const M2_ID = { c: 1, s: 0, x: 0, y: 0, z: 0 };
const m2pt = (M, x, y) => ({ x: M.c * x - M.s * y + M.x, y: M.s * x + M.c * y + M.y });
const m2dir = (M, x, y) => ({ x: M.c * x - M.s * y, y: M.s * x + M.c * y });
const m2inv = M => ({ c: M.c, s: -M.s, x: -(M.c * M.x + M.s * M.y), y: M.s * M.x - M.c * M.y, z: -(M.z || 0) });
const m2mul = (A, B) => ({ c: A.c * B.c - A.s * B.s, s: A.s * B.c + A.c * B.s, x: A.c * B.x - A.s * B.y + A.x, y: A.s * B.x + A.c * B.y + A.y, z: (A.z || 0) + (B.z || 0) });
// Stairs and the opening upstairs they come up through are linked like doorways, but they aren't doorways.
const walkStairF = f => !!f && (f.kind === 'stair' || f.kind === 'stairhole');
const m2ang = M => Math.atan2(M.s, M.c);
function doorJoined(f) { return !!(f && f.leadsTo && f.leadsDoor && f.join !== false); }
// 0.64.119 (Ayden 2026-11-30: "have the doorways match and not join the rooms but the doorways can see through into the
// next room"): a doorway set to See through lines the next room up behind it, but the rooms stay apart: each keeps its
// own walls, floor and doorway, and the next room only shows through the opening (seeRooms3).
function doorSee(f) { return doorJoined(f) && f.join === 'see'; }
// 0.64.338 (Ayden 2026-12-11, Argil: walking into the laundry a loose kitchen wall stood beside the washer and dryer;
// "lets actually add a hallway setting that way this cant happen"): a doorway set to Hallway joins the rooms like
// Joined, but the next room stands a hallway away (house.js houseOf), never on top of this one, with the hallway between
// the two doorways drawn (its own walls, ceiling and floor). Walk goes straight through it; the next room becomes the
// open one halfway down the hallway.
function doorHall(f) { return doorJoined(f) && f.join === 'hall'; }
// The other half of a joined doorway: { r, g } (its room and door), or null.
function doorPartner(f) {
  const r = doorJoined(f) && roomById(f.leadsTo), g = r && (r.fixtures || []).find(x => x.id === f.leadsDoor);
  return g && doorJoined(g) && g.leadsDoor === f.id ? { r, g } : null;
}
// 0.63.58: a joined doorway only counts where both halves really are the same opening in the scene (MA, MB: where
// their rooms are). A room joined through another doorway first, or one left out for overlapping a room already
// placed (house.js houseOf), leaves this pair apart: each half is its own door and Walk jumps through it as before.
function doorLiveAt(rA, f, MA, p, MB) {
  if (doorSee(f) || doorSee(p.g)) return false;
  if (walkStairF(f) || walkStairF(p.g)) return false;
  if (doorHall(f) || doorHall(p.g)) return !!doorHallAt(rA, f, MA, p, MB);
  const a = doorWhere(rA, f), b = doorWhere(p.r, p.g); if (!a || !b || !MA || !MB) return false;
  const qa = m2pt(MA, a.cx, a.cy), qb = m2pt(MB, b.cx, b.cy);
  return Math.hypot(qa.x - qb.x, qa.y - qb.y) < 2;
}
// 0.64.338: a Hallway pair as it stands in the scene: { L } (the hallway's length, wall face to wall face) when the other
// half is straight out through this doorway's wall, else null. Read from where the rooms are, so the walk file (which
// has no house.js) knows it too.
// 0.64.445 (Ayden 2026-12-15: "when i set a hallway ... set what i want it to be like a L hallway a T hallway a four way
// hallway and adjust things like that"): a shaped hallway (hallShapeOf) runs out of this doorway to where the ways meet,
// then turns (hallTurnOf) to the other doorway. Also { pts } (this doorway, the meeting point, the other doorway, in the
// scene) and L is the walk along it, wall face to wall face.
function doorHallAt(rA, f, MA, p, MB) {
  const a = doorWhere(rA, f), b = doorWhere(p.r, p.g); if (!a || !b || !MA || !MB) return null;
  const qa = m2pt(MA, a.cx, a.cy), qb = m2pt(MB, b.cx, b.cy), n = m2dir(MA, -a.g.n.x * a.inn, -a.g.n.y * a.inn);
  const dx = qb.x - qa.x, dy = qb.y - qa.y;
  const t = hallShapeOf(f) === 'straight' ? 'on' : hallTurnOf(f), d = hallDir(n, t);
  // The other doorway faces back along the way into it (its inside is on past it).
  const nb = m2dir(MB, b.g.n.x * b.inn, b.g.n.y * b.inn); if (nb.x * d.x + nb.y * d.y < 0.99) return null;
  if (t === 'on') {
    const L = dx * n.x + dy * n.y - a.T / 2 - b.T / 2;
    return Math.abs(dx * n.y - dy * n.x) < 2 && L > 1 ? { L, pts: [qa, qb] } : null;
  }
  // Out along n to the meeting point, then along d to the other doorway.
  const sA = dx * n.x + dy * n.y, sB = dx * d.x + dy * d.y;
  if (sA < a.T / 2 + 1 || sB < b.T / 2 + 1) return null;
  const J = { x: qa.x + n.x * sA, y: qa.y + n.y * sA };
  return { L: sA + sB - a.T / 2 - b.T / 2, pts: [qa, J, qb] };
}
// The hallway's shape on a Hallway doorway: 'straight', 'L' (one turn), 'T' (three ways meet) or 'X' (four ways).
function hallShapeOf(f) { return f && ['L', 'T', 'X'].includes(f.hallShape) ? f.hallShape : 'straight'; }
// The ways out of the meeting point, seen walking out of the doorway: turns in degrees, left positive ('back' is the way
// back to this doorway).
const HALL_ANG = { on: 0, left: 90, right: -90, back: 180 };
const hallAngName = a => { a = ((Math.round(a) % 360) + 540) % 360 - 180; return a === 0 ? 'on' : a === 90 ? 'left' : a === -90 ? 'right' : 'back'; };
// Which way the other room's doorway is from the meeting point: an L turns left or right; a T or four-way may also go
// straight on.
function hallTurnOf(f) {
  const s = hallShapeOf(f), t = f && f.hallTurn;
  if (s === 'straight') return 'on';
  if (s === 'L') return t === 'left' ? 'left' : 'right';
  return t === 'left' || t === 'right' || t === 'on' ? t : s === 'T' ? 'left' : 'on';
}
// The ways that end closed (no room at their end): a T's other way (left, right or straight on, not the other room's),
// a four-way's other two.
function hallSparesOf(f) {
  const s = hallShapeOf(f), t = hallTurnOf(f), free = ['left', 'on', 'right'].filter(d => d !== t);
  if (s === 'X') return free;
  if (s !== 'T') return [];
  const sp = f && f.hallSpare;
  return [free.includes(sp) ? sp : t === 'on' ? 'right' : t === 'left' ? 'right' : 'left'];
}
// Way d seen from this doorway, as the other doorway sees it (walking out of its room, which goes off at turn t).
const hallConv = (d, t) => hallAngName(HALL_ANG[d] - HALL_ANG[t] - 180);
// Direction n (in the plan) turned to way t.
function hallDir(n, t) {
  const r = HALL_ANG[t] * Math.PI / 180, c = Math.round(Math.cos(r)), s = Math.round(Math.sin(r));
  return { x: n.x * c + n.y * s, y: n.y * c - n.x * s };
}
// How far along a hallway (pts from doorWhere's doorway, first wall face 0) point q is, and how far off it.
function hallAlong(hl, q, T0) {
  let best = null, run = -T0;
  for (let i = 0; i + 1 < hl.pts.length; i++) {
    const a = hl.pts[i], b = hl.pts[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 1e-6) continue;
    const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, t = Math.max(0, Math.min(L, (q.x - a.x) * ux + (q.y - a.y) * uy));
    const off = Math.hypot(q.x - a.x - ux * t, q.y - a.y - uy * t);
    if (!best || off < best.off - 1e-6) best = { s: run + t, off };
    run += L;
  }
  return best || { s: 0, off: Infinity };
}
// Both halves of a joined doorway are the same opening (one door, one casing), not two ends of a hallway.
function doorOne(f, r) { const p = doorLive(f, r); return p && !doorHall(f) && !doorHall(p.g) ? p : null; }
// f is a door of room r (the open room unless given): the joined half in the scene, { r, g }, or null.
function doorLive(f, r = curRoom()) { const p = doorPartner(f); return p && r && doorLiveAt(r, f, walkM(r.id), p, walkM(p.r.id)) ? p : null; }
// Both halves of a joined doorway are one door: it opens and shuts as one, under one name.
function doorKey(f, r) { const p = doorOne(f, r); return p && p.g.id < f.id ? p.g.id : f.id; }
// The door of a doorway that has a leaf to open: { f, r } with its own, else its partner's (the one drawn).
function walkLeafDoor(f) { if (doorHasLeaf(f)) return { f, r: curRoom() }; const p = doorOne(f); return p && doorHasLeaf(p.g) ? { f: p.g, r: p.r } : null; }
const leafKey = l => doorKey(l.f, l.r);
// Where a room is in the 3D scene (null when it isn't drawn there); the app and the walk file each answer houseM.
function walkM(id) { return typeof houseM === 'function' ? houseM(id) : id === S.roomId ? M2_ID : null; }
// 0.63.59 (Ayden 2026-11-25: "dont show any other rooms while walking other than what you can see through the door"):
// while walking only the open room shows whole. A room joined to it shows only past the doorway's wall (each of its
// pieces gets its own copy of its look, clipped at that wall), so a room drawn overlapping this one never pokes in;
// rooms further away hide. Done again on each step through a doorway. Lights aren't clipped.
function walkRooms(v) {
  if (!v || !v.root || !v.renderer) return;
  // 0.64.635: the cut below works on each part's own look; the baked look goes back on after (walkbake.js).
  const baked = typeof BAKE === 'object' && BAKE.on && !bakeStale(v);
  if (baked) bakeMats(v, false);
  try { walkRooms0(v); } finally { if (baked) bakeMats(v, true); }
}
function walkRooms0(v) {
  const r = curRoom(), planes = {}, M = r && walkM(r.id);
  // 0.63.62 (Ayden 2026-11-25: "can still see the other side of things through the wall"): the cut is the open room's
  // whole box (its walls and their thickness) on this side of the doorway's wall, so a joined room drawn overlapping
  // it disappears anywhere inside it, behind any wall, not just past the doorway (clipIntersection: a point is cut
  // only when it is inside every plane). Past the doorway's wall it shows, which is what you see through the door.
  const box = r && M && walkRoomBox(r, M);
  if (r && M) (r.fixtures || []).forEach(f => {
    const p = doorLive(f, r); if (!p || planes[p.r.id]) return;
    const d = doorWhere(r, f); if (!d) return;
    const c = m2pt(M, d.cx, d.cy), n = m2dir(M, d.g.n.x * d.inn, d.g.n.y * d.inn);
    // At this room's face of the doorway wall, so the wall between stays whole (one room draws it) and only what
    // reaches into this room is cut.
    planes[p.r.id] = [new THREE.Plane(new THREE.Vector3(-n.x, 0, -n.y), c.x * n.x + c.y * n.y + d.T / 2 + 0.05), ...(box || [])];
  });
  WALK.planes = planes;
  // 0.64.125: rooms further away, through the doorways that lead to them (walkChains3).
  const chains = {}, depth = { [S.roomId]: [] };
  if (r && M) {
    const q = [r];
    for (let i = 0; i < q.length; i++) {
      const a = q[i], path = depth[a.id]; if (path.length >= 4) continue;
      (a.fixtures || []).forEach(f => {
        const p = doorLive(f, a); if (!p || depth[p.r.id] || planes[p.r.id]) { if (p && !depth[p.r.id] && planes[p.r.id]) { depth[p.r.id] = [{ r: a, f }]; q.push(p.r); } return; }
        depth[p.r.id] = [...path, { r: a, f }]; q.push(p.r);
        if (depth[p.r.id].length >= 2) chains[p.r.id] = { path: depth[p.r.id], pl: Array.from({ length: 1 + 4 * depth[p.r.id].length }, () => new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6)) };
      });
    }
  }
  WALK.chains = chains;
  // 0.64.107: the room up or down the stairs from this one shows whole (the ceiling or floor between hides it but at the
  // stairs' opening).
  const whole = walkStairRooms(r);
  v.renderer.localClippingEnabled = true; v.renderer.shadowMap.needsUpdate = true;
  v.root.children.forEach(g => {
    const id = g.userData.room; if (!id || g.userData.see) return;
    const ch = !(id === S.roomId || whole.has(id) || planes[id]) && chains[id];
    g.userData.chain = !!ch;
    const pl = id === S.roomId || whole.has(id) ? null : planes[id] || (ch && ch.pl);
    g.visible = id === S.roomId || whole.has(id) || !!pl;
    const bx = new THREE.Box3(), ctr = new THREE.Vector3(); g.updateMatrixWorld(true);
    g.traverse(o => {
      if (!o.material || o.isLight) return;
      const u = o.userData;
      // A ceiling light's own look stays (Lights off changes it); one inside the cut just hides.
      let lamp = false; for (let p = o; p; p = p.parent) if (p.userData.layer === 'lights') lamp = true;
      if (lamp) {
        if (u.cutHide) { o.visible = true; delete u.cutHide; }
        if (pl && g.visible && o.visible && (ch || walkCutPt(pl, bx.setFromObject(o).getCenter(ctr)))) { o.visible = false; u.cutHide = true; }
        return;
      }
      // 0.64.237: the cut copies are kept (walkClip), not thrown away, so their looks stay ready for the next doorway.
      if (u.mat0) { o.material = u.mat0; delete u.mat0; }
      if (!pl || !g.visible) return;
      u.mat0 = o.material;
      const key = id + (ch ? '|c' : '|p') + pl.length, cl = m => walkClip(m, key, pl, !ch);
      o.material = Array.isArray(o.material) ? o.material.map(cl) : cl(o.material);
    });
  });
  v.requestRender();
}
// The rooms joined to room r by stairs (up or down) that are really over or under it in the scene: { id: { f, p } }.
function walkStairLinks(r) {
  const out = new Map(), M = r && walkM(r.id); if (!M) return out;
  (r.fixtures || []).forEach(f => {
    if (!walkStairF(f)) return;
    const p = doorPartner(f), MB = p && walkM(p.r.id); if (!MB || !walkStairF(p.g)) return;
    if (Math.abs((MB.z || 0) - (M.z || 0)) < 1) return;
    out.set(p.r.id, { f, p, z: MB.z || 0 });
  });
  return out;
}
function walkStairRooms(r) { return new Set(walkStairLinks(r).keys()); }
// The open room's box in the scene as 4 planes facing out (inside the box = behind all four): its walls' ends, out
// past their thickness.
function walkRoomBox(r, M) {
  const ws = (r.walls || []).filter(w => !w.hidden); if (!ws.length) return null;
  const T = Math.max(...ws.map(w => w.thick || 4)) + 0.5, xs = ws.flatMap(w => [w.x1, w.x2]), ys = ws.flatMap(w => [w.y1, w.y2]);
  const x0 = Math.min(...xs) - T, x1 = Math.max(...xs) + T, y0 = Math.min(...ys) - T, y1 = Math.max(...ys) + T;
  return [[-1, 0, x0, 0], [1, 0, x1, 0], [0, -1, 0, y0], [0, 1, 0, y1]].map(([nx, ny, px, py]) => {
    const n = m2dir(M, nx, ny), q = m2pt(M, px, py);
    return new THREE.Plane(new THREE.Vector3(n.x, 0, n.y), -(n.x * q.x + n.y * q.y));
  });
}
// Cut away by the planes of walkRooms: a point inside all of them; a box wholly inside all of them.
function walkCutPt(pls, Q) { return !!pls && pls.every(pl => pl.distanceToPoint(Q) < 0); }
function walkCutBox(pls, b) { return !!pls && pls.every(pl => pl.normal.x * (pl.normal.x > 0 ? b.max.x : b.min.x) + pl.normal.z * (pl.normal.z > 0 ? b.max.z : b.min.z) + pl.constant < 0.5); }
// Puts each joined room's pieces back on their own looks (leaving Walk, or before the room is drawn again).
function walkRoomsOff(v) {
  if (!v || !v.root) return; WALK.planes = null;
  v.root.traverse(o => { const u = o.userData; if (u.cutHide) { o.visible = true; delete u.cutHide; } if (u.mat0) { o.material = u.mat0; delete u.mat0; } if (u.room && o.parent === v.root && !u.see) o.visible = true; });
  WALK_CL.forEach(c => c.forEach(k => k.dispose && k.dispose())); WALK_CL.clear();
}
// 0.64.237 (Ayden 2026-12-04: "when im going through doorways it freezes for a second"): each step through a joined
// doorway made new cut copies of every look in the rooms round you and threw the old ones away, and the card had to
// build the shader of each new copy again (about a second on a kitchen). Now each look's cut copy is made once per room
// and kind of cut and kept for the whole walk; only its cut planes change. Thrown away when the walk ends.
const WALK_CL = new Map();
function walkClip(m, key, pl, inter) {
  let c = WALK_CL.get(key); if (!c) WALK_CL.set(key, c = new Map());
  let k = c.get(m);
  // The look itself changed since (a picture arrived and gave it surface detail): copy it again.
  if (k && k.userData.srcV !== m.version) { k.dispose(); k = null; }
  if (!k) { k = m.clone(); k.userData.srcV = m.version; c.set(m, k); }
  k.clippingPlanes = pl; k.clipIntersection = inter;
  return k;
}
// 0.64.237: draw the whole scene once, out of sight, so every look's shader is built, every picture is sent to the card
// and every shadow is drawn now, not the first time each thing comes into view (that was the stutter while looking round
// and after stepping into the next room). Nothing is skipped for being off screen, and the hardware Walk hides in shut
// cabinets is drawn too (it shows when one opens). The picture is drawn over on the next frame.
function warm3d(v) {
  if (!v || !v.ok || !v.renderer || !v.scene) return;
  const r = v.renderer, culled = [], shown = [];
  v.scene.traverse(o => {
    if ((o.isMesh || o.isLine || o.isLineSegments || o.isPoints || o.isSprite) && o.frustumCulled) { o.frustumCulled = false; culled.push(o); }
    // 0.64.538: and what is in a room out of sight (walkUnseenHide), so opening its door has nothing new to build.
    if (o.userData && (o.userData.hwHide || o.userData.walkUnseen) && !o.visible) { o.visible = true; shown.push(o); }
  });
  const sh = r.shadowMap.autoUpdate, rooms = [];
  try {
    if (typeof seeRooms3 === 'function') seeRooms3(v);
    if (v.beforeDraw) v.beforeDraw();
    // 0.64.506 (Ayden 2026-12-16: walked into the Covered Bridge scullery, turned with the mouse, "decently long maybe
    // around 10 seconds"): rooms two doorways away and See through rooms show only while their doorway is in view
    // (walkChains3, seeRooms3: hidden from where this draw stands), so their cut looks (9 cut planes from the scullery)
    // were never built here and were built one by one the first time you turned to face the doorway. They are drawn too.
    v.root.children.forEach(g => { if ((g.userData.chain || g.userData.see) && !g.visible) { g.visible = true; rooms.push(g); } });
    r.shadowMap.needsUpdate = true;
    // 0.64.471: with the same lights as every frame (lightRig3), or this draw built looks for another light count.
    if (typeof lightRig3 === 'function') lightRig3(v, true);
    r.render(v.scene, v.cam);
    if (v.real && typeof realAO === 'function') realAO(v);
    if (typeof keepLooks3 === 'function') keepLooks3(v);
  } catch (e) { console.warn('warm3d', e); }
  finally {
    if (typeof lightRigOff3 === 'function') lightRigOff3(v);
    culled.forEach(o => { o.frustumCulled = true; }); shown.forEach(o => { o.visible = false; }); rooms.forEach(g => { g.visible = false; });
    r.shadowMap.autoUpdate = sh; r.shadowMap.needsUpdate = true;
  }
}
// 0.64.237: every room the walk can step into through a joined doorway is made ready too, the way it shows from each
// side (whole, cut at the doorway, or seen further on), so stepping through has nothing new to build.
// 0.64.467 (Ayden 2026-12-16: "make sure the loading icon at the beginning always spins while loading and maybe a
// progress bar"): it was one long step (every room's looks built one after another in a single frame, the walk file also
// built the first room's looks before that), so the page, the spinner too, froze until it was all done. Now it goes a
// step at a time with frames in between: the pictures are sent to the card a few a frame (texWarm3), each room's looks
// are handed to the card to build side by side (progPrep3) and waited for frame by frame (progReady3), then that room is
// drawn once. prog(fraction) moves the loading bar. done() once all of it is ready.
function walkWarmAll(v, done, prog) {
  const fin = () => { if (done) done(); };
  if (!v || !v.ok) return fin();
  const start = S.roomId, ids = new Set([start]);
  v.root.children.forEach(g => { const id = g.userData.room; if (id && !g.userData.see && roomById(id)) ids.add(id); });
  const rooms = [...ids].filter(id => id !== start).concat([start]), N = 1 + rooms.length * 2;
  let k = 0;
  const say = () => { if (prog) prog(Math.min(1, ++k / N)); };
  const live = () => WALK.on && WALK.v === v;
  const next = f => requestAnimationFrame(() => setTimeout(f, 0));
  // In room id for the length of fn (the walk itself stays in the start room between steps).
  const inRoom = (id, fn) => { S.roomId = id; try { walkRooms(v); return fn(); } finally { S.roomId = start; walkRooms(v); } };
  const room = i => {
    if (!live()) return fin();
    if (i >= rooms.length) { try { walkSolids(v); } catch (e) { console.warn('walkWarmAll', e); } return fin(); }
    const id = rooms[i];
    let list = null;
    try { list = inRoom(id, () => warmPrep3(v)); } catch (e) { console.warn('walkWarmAll', e); }
    say();
    // 0.64.749: waits as long as the card keeps finishing looks (progReady3's caps: nothing more built for 15 s, 90 s in
    // all). It drew after 8 s at most, and a draw of looks the card is still building holds up the whole app until they
    // are built (Ayden's home PC builds Covered Bridge's big looks in seconds each).
    const pw = list && list.length && typeof progReady3 === 'function' ? { list, t0: performance.now() } : null;
    const wait = () => {
      if (!live()) return fin();
      if (pw) { v.progWait = pw; if (!progReady3(v)) return next(wait); }
      try { inRoom(id, () => warm3d(v)); } catch (e) { console.warn('walkWarmAll', e); }
      say(); next(() => room(i + 1));
    };
    next(wait);
  };
  if (typeof texWarm3 === 'function') texWarm3(v, () => { say(); next(() => room(0)); });
  else { say(); room(0); }
}
// Hands every look the room needs (as warm3d shows it: nothing culled, hidden hardware shown) to the card to build side
// by side. The programs being built, or null where the card can't (then warm3d builds them as before). any: hand them
// over even then.
function warmPrep3(v, any) {
  if (typeof progPrep3 !== 'function' || typeof progExt3 !== 'function' || (!any && !progExt3(v.renderer))) return null;
  const shown = [];
  v.scene.traverse(o => { if (o.userData && (o.userData.hwHide || o.userData.walkUnseen) && !o.visible) { o.visible = true; shown.push(o); } });
  // 0.64.506: with the same lights as the draw (lightRig3), or the looks handed over were for another light count and the
  // draw built its own one by one after all.
  try { if (typeof seeRooms3 === 'function') seeRooms3(v); if (typeof lightRig3 === 'function') lightRig3(v, true); return progPrep3(v); }
  finally { if (typeof lightRigOff3 === 'function') lightRigOff3(v); shown.forEach(o => { o.visible = false; }); }
}
// The loading screen over the walk; off() fades it away, set(fraction) moves its bar.
function walkLoadScreen(text) {
  const box = WALK.ui; if (!box) return { off() {}, set() {} };
  // 0.64.607 (Ayden 2026-12-19: "a tiny loading screen with my logo on the front for when people download the html walk
  // file so they know their walkthrough is loading"): a walk file sets WALK.loadHead (its logo and the job's name) and
  // the screen is the file's own opening card (.wx-load) over the whole page, so the card the file opens with carries
  // straight on into the walk getting ready: one logo screen from the first moment to the first step. The app keeps its own.
  const brand = typeof WALK.loadHead === 'string', host = brand ? document.body : box;
  let el = [...host.children].find(x => x.classList.contains('walkload'));
  if (!el) { el = document.createElement('div'); el.className = brand ? 'walkload wx-load run' : 'walkload'; host.appendChild(el); }
  el.innerHTML = brand ? `${WALK.loadHead}<span>${walkEsc(text)}</span><i class="wxbar"><em></em></i>` : `<div><i></i><span>${walkEsc(text)}</span></div><b><em></em></b>`;
  el.style.transition = 'none'; el.style.opacity = '1'; el.style.display = 'flex';
  const bar = el.querySelector('em'); let at = 0;
  return { el, set(f) { f = Math.max(at, Math.min(1, f || 0)); at = f; if (bar) bar.style.transform = `scaleX(${f})`; },
    off() { this.set(1); requestAnimationFrame(() => { el.style.transition = 'opacity .25s ease-out'; el.style.opacity = '0'; setTimeout(() => { if (el.style.opacity === '0') el.style.display = 'none'; }, 280); }); } };
}
// Waits (behind the loading screen) until every picture and model is in, then gets everything ready (walkWarmAll), then
// calls done. The walk file has its pictures inside it, so there it only gets ready. scr: the loading screen (its bar:
// the first third while pictures and models come in, the rest while the rooms get ready).
function walkReady(v, done, scr) {
  WALK.warming = true; WALK.vx = WALK.vz = 0;
  const bar = f => { if (scr && scr.set) scr.set(f); };
  const end = () => { WALK.warming = false; WALK.keys = {}; if (done) done(); };
  const go = () => {
    try { if (WALK.on && WALK.v === v) walkWarmAll(v, end, f => bar(0.33 + 0.67 * f)); else end(); }
    catch (e) { console.warn('walkReady', e); end(); }
  };
  // Pictures and models still coming in: the most seen at once is the whole, so the bar fills as they arrive.
  let peak = 0;
  const watch = () => { if (!WALK.warming || typeof LOADS !== 'object') return; peak = Math.max(peak, LOADS.n); if (peak) bar(0.33 * (1 - LOADS.n / peak)); setTimeout(watch, 100); };
  watch();
  requestAnimationFrame(() => requestAnimationFrame(() => (typeof loadsSettled === 'function' ? loadsSettled(go, 25000) : go())));
}
// The walker in the open room's own plan: x, z and the way they face.
function walkLocal() {
  const M = walkM(S.roomId) || M2_ID, I = m2inv(M), p = m2pt(I, WALK.x, WALK.z);
  return { x: p.x, z: p.y, yaw: WALK.yaw + m2ang(M), I };
}
// Puts the walker at x, z (facing yaw) in the open room's own plan.
function walkSetLocal(x, z, yaw) {
  const M = walkM(S.roomId) || M2_ID, p = m2pt(M, x, z);
  WALK.x = p.x; WALK.z = p.y; if (yaw !== undefined) WALK.yaw = yaw - m2ang(M);
}

/* ---------- Doors in doorways (fixtures): open and close while walking ---------- */
// How far each door is open (0 shut, 1 open), for this session only; nothing is saved in the job.
const DOOR_OPEN = Math.PI / 2, DOORS = { goal: {}, t: {} };
function doorAjar(id) { return DOORS.t[id] || 0; }
// 0.63.30: each moving piece of a room door (roomdoors.js) at t (0 shut, 1 open): a swing door turns on its hinge, a
// pocket, barn or bypass door slides, a bifold's first panel turns on the jamb and its second folds back on it.
const DOOR_FOLD = Math.PI * 0.42;
function doorLeafPose(o, t) {
  const d = o.userData.doorLeaf; if (!d) return;
  if (d.kind === 'slide') o.position.x = d.x0 + d.dx * t;
  else if (d.kind === 'fold') o.rotation.y = d.k * DOOR_FOLD * t;
  else if (d.kind === 'fold2') o.rotation.y = -2 * d.k * DOOR_FOLD * t;
  else o.rotation.y = d.k * DOOR_OPEN * t;
}
// 0.64.514: outside Walk the 3D view's open animation (animateOpen, view3d.js) swings them, so the Open button opens a
// picked door too (fixtToggle, fixtures.js).
function doorToggle(id) { DOORS.goal[id] = DOORS.goal[id] ? 0 : 1; if (WALK.on) walkLoop(); else if (typeof animateOpen === 'function') animateOpen(); }
// The key a picked door or doorway opens by (its own leaves, else the linked door's in the room it leads to), or null.
function fixtLeafKey(f) { const l = walkLeafDoor(f); return l ? leafKey(l) : null; }
// Moves the door leaves toward open or shut; true while any is still moving.
function doorStep(v, dt) {
  let moving = false;
  Object.keys(DOORS.goal).forEach(id => {
    const g = DOORS.goal[id], t = DOORS.t[id] || 0; if (Math.abs(g - t) < 1e-3) { DOORS.t[id] = g; return; }
    DOORS.t[id] = t + Math.sign(g - t) * Math.min(Math.abs(g - t), dt / 0.7); moving = true;
  });
  if (!moving) return false;
  const e = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  let model = false;
  v.root.traverse(o => { const d = o.userData.doorLeaf; if (d) doorLeafPose(o, e(doorAjar(d.id))); });
  // A door drawn from an imported model has no leaf to turn until the room is drawn again with a plain leaf.
  Object.keys(DOORS.goal).forEach(id => { if (DOORS.goal[id] && !walkLeafOf(v, id)) model = true; });
  if (model) buildRoom3D();
  v.requestRender(); return true;
}
function walkLeafOf(v, id) { let f = null; v.root.traverse(o => { if (!f && o.userData.doorLeaf && o.userData.doorLeaf.id === id) f = o; }); return f; }

/* ---------- Doorways that lead to another room ---------- */
// Sets where a doorway leads. The other room gets a door linked back: the one already linked to this door, else one
// already leading here, else its first door that leads nowhere.
function doorLink(f, roomId) {
  const here = S.roomId, old = roomById(f.leadsTo);
  if (old) (old.fixtures || []).slice().forEach(g => { if (g.leadsDoor === f.id) { delete g.leadsTo; delete g.leadsDoor; if (typeof doorMadeGone === 'function') doorMadeGone(old, g, f); } });
  delete f.leadsTo; delete f.leadsDoor;
  const r = roomById(roomId); if (!r || roomId === here) return;
  f.leadsTo = roomId;
  const doors = (r.fixtures || []).filter(g => g.kind === 'door' || g.kind === 'opening');
  // 0.64.100: of the free ones, the doorway closest in width (and kind) to this one, not just the first.
  const free = doors.filter(x => !roomById(x.leadsTo)).sort((a, b) => (a.kind !== f.kind) - (b.kind !== f.kind) || Math.abs(a.w - f.w) - Math.abs(b.w - f.w));
  const g = doors.find(x => x.leadsDoor === f.id) || doors.find(x => x.leadsTo === here && !x.leadsDoor) || free[0];
  if (g) { g.leadsTo = here; g.leadsDoor = f.id; f.leadsDoor = g.id; }
}
// The room's middle (from its walls), to tell its inside from the other side of a doorway.
function roomMid(r) {
  const ws = (r.walls || []).filter(w => !w.hidden); if (!ws.length) return null;
  const xs = ws.flatMap(w => [w.x1, w.x2]), ys = ws.flatMap(w => [w.y1, w.y2]);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}
// Where a doorway is: its middle on the wall, the way into the room, and how far along/through counts as inside it.
function doorWhere(r, f) {
  const w = (r.walls || []).find(x => x.id === f.wall); if (!w) return null;
  const g = wg(w), [a0, a1] = fixtInner(f), m = roomMid(r), a = (a0 + a1) / 2;
  const cx = w.x1 + g.u.x * a, cy = w.y1 + g.u.y * a, inn = m && (m.x - cx) * g.n.x + (m.y - cy) * g.n.y < 0 ? -1 : 1;
  return { w, g, a0, a1, cx, cy, inn, T: w.thick || 4 };
}
// Walked out through a linked doorway: on into the room it leads to.
function walkDoorways(v) {
  const r = curRoom(); if (!r) return false;
  const P = walkLocal();
  for (const f of r.fixtures || []) {
    if (!roomById(f.leadsTo) || f.leadsTo === r.id || walkStairF(f)) continue;
    const d = doorWhere(r, f); if (!d) continue;
    const px = P.x - d.w.x1, pz = P.z - d.w.y1, along = px * d.g.u.x + pz * d.g.u.y, across = (px * d.g.n.x + pz * d.g.n.y) * d.inn;
    // 0.64.338: through a Hallway the next room becomes the open one halfway down it (and this one again on the way back).
    const p = doorLive(f, r), hl = p && (doorHall(f) || doorHall(p.g)) && doorHallAt(r, f, M2_ID, p, m2mul(m2inv(walkM(r.id)), walkM(p.r.id))), side = hl ? 30 : 6;
    // 0.64.445: along a shaped hallway, past half of the walk down it (round its turn), on its way.
    const ha = hl && hallAlong(hl, { x: P.x, y: P.z }, d.T / 2);
    const out = ha ? ha.s > hl.L / 2 && ha.off < 60 : across < -(d.T / 2 + 6), was = WALK.door && WALK.door[f.id];
    if (WALK.door) WALK.door[f.id] = out ? 'out' : 'in';
    if (out && was === 'in' && (ha || (along > d.a0 - side && along < d.a1 + side))) { if (p) walkCross(f); else walkGoRoom(f); return true; }
  }
  return false;
}
// 0.63.53: through a joined doorway the next room is already there: nothing is drawn again and the walker stays
// where they are; only the open room changes (for clicks, its doors and the room name).
function walkCross(f) {
  const to = roomById(f.leadsTo); if (!to) return;
  if (typeof roomQuiet === 'function') roomQuiet(to.id); else switchRoom(to.id);
  WALK.door = {}; walkRooms(WALK.v); walkSolids(WALK.v); walkLgRoom(WALK.v);
  if (typeof houseLand3 === 'function') houseLand3(WALK.v);
  walkNote(to.name);
}
// 0.64.107: walked up (or down) the stairs into the room over (or under) this one: it becomes the open room, as through
// a joined doorway. Up once you stand at its floor; back down two steps below it, so the top step doesn't flicker.
function walkLevels(v) {
  const r = curRoom(), M = r && walkM(r.id); if (!M) return false;
  const fy = WALK.fy || 0, mz = M.z || 0;
  for (const [id, L] of walkStairLinks(r)) {
    const to = roomById(id); if (!to) continue;
    const goUp = L.z > mz && fy >= L.z - 0.5, goDown = L.z < mz && fy <= mz - 14;
    if (!goUp && !goDown) continue;
    // Over (or under) that room's own floor, not just anywhere at that height.
    const MB = walkM(id), q = m2pt(m2inv(MB), WALK.x, WALK.z), ws = (to.walls || []).filter(w => !w.hidden);
    if (ws.length) { const xs = ws.flatMap(w => [w.x1, w.x2]), ys = ws.flatMap(w => [w.y1, w.y2]); if (q.x < Math.min(...xs) - 6 || q.x > Math.max(...xs) + 6 || q.y < Math.min(...ys) - 6 || q.y > Math.max(...ys) + 6) continue; }
    if (typeof roomQuiet === 'function') roomQuiet(id); else switchRoom(id);
    WALK.door = {}; walkRooms(v); walkSolids(v); walkLgRoom(v); walkNote(to.name); walkRoomSel();
    return true;
  }
  return false;
}
// 0.64.127 (Ayden 2026-12-01: "add a quick loading screen"): stepping through a doorway into a room that isn't joined
// builds that room, which takes a moment; a short "Loading <room>…" screen covers it instead of a frozen frame, then
// fades away once the room is there.
function walkGoRoom(f) {
  const to = roomById(f.leadsTo), box = WALK.ui; if (!to) return;
  if (!box) return walkGoRoomNow(f);
  if (WALK.going) return;
  WALK.going = true; WALK.vx = WALK.vz = 0;
  const scr = walkLoadScreen(`Loading ${to.name || 'room'}…`);
  // Two frames so the screen is drawn before the room is built. 0.64.237: it stays until the room's pictures are in
  // and everything in it is ready (walkReady), so the room doesn't stutter once the screen goes.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    let ok = false;
    try { walkGoRoomNow(f); ok = true; } finally {
      if (ok && WALK.on) walkReady(WALK.v, () => { WALK.going = false; scr.off(); }, scr);
      else { WALK.going = false; scr.off(); }
    }
  }));
}
// 0.64.246 (Ayden 2026-12-05: "i still freeze when in walk mode after attempting to enter other rooms ... for like 6
// seconds"): changing rooms in Walk used switchRoom, which drew the whole house again twice on its own (once at once and
// once a frame later) on top of the walk's own rebuild, and the doorway's open door made a fourth. Now the room changes
// without touching the 3D view and the walk draws the new room once.
function walkSwitch(id) {
  if (typeof roomQuiet === 'function' && typeof renderRoom === 'function') { roomQuiet(id); if (roomViewer) roomViewer.fitted = true; }
  else switchRoom(id);
}
function walkGoRoomNow(f) {
  const from = S.roomId, to = roomById(f.leadsTo); if (!to) return;
  const v = WALK.v, keepYaw = WALK.yaw;
  WALK.frame = to.id;
  walkSwitch(to.id); v.fitted = true;
  if (ui.viewMode !== '3d') return;
  if (S.roomId !== to.id) return;
  // Step in through the door that leads back, a little way into the room, facing in.
  const g = (to.fixtures || []).find(x => x.id === f.leadsDoor) || (to.fixtures || []).find(x => x.leadsTo === from);
  // Its door is open, the way you came through (set before the room is drawn, so it is drawn once).
  const lg0 = g && walkLeafDoor(g);
  if (lg0) { const key = leafKey(lg0); DOORS.goal[key] = 1; DOORS.t[key] = 1; }
  buildRoom3D(); walkRooms(v); walkSolids(v); WALK.door = {}; WALK.fy = WALK.fyS = 0;
  walkLights(v);
  const d = g && doorWhere(to, g);
  if (d) {
    const nx = d.g.n.x * d.inn, ny = d.g.n.y * d.inn, k = d.T / 2 + WALK.r + 14;
    walkSetLocal(d.cx + nx * k, d.cy + ny * k, Math.atan2(-nx, -ny));
    if (walkHits(WALK.x, WALK.z)) for (let s = 6; s < 60 && walkHits(WALK.x, WALK.z); s += 6) walkSetLocal(d.cx + nx * (k + s), d.cy + ny * (k + s));
  } else { walkPlace(v); WALK.yaw = keepYaw; }
  WALK.vx = WALK.vz = 0; WALK.pitch = Math.max(-0.3, Math.min(0.3, WALK.pitch));
  walkCam(v); v.requestRender();
  walkNote(to.name); walkRoomSel();
}

const walkEsc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// The rooms you can walk (any with walls or cabinets), in the job's order.
function walkRoomList() { return (S.rooms || []).filter(r => (r.walls && r.walls.length) || (r.cabinets && r.cabinets.length) || (r.cabs && r.cabs.length)); }
function walkRoomPick() {
  const L = walkRoomList(); if (L.length < 2) return '';
  const opts = L.map(r => `<option value="${walkEsc(r.id)}"${r.id === S.roomId ? ' selected' : ''}>${walkEsc(r.name || 'Room')}</option>`).join('');
  return `<span class="walkroom"><button class="btn sm" data-walk="prev" title="Previous room (P)">${icon('chevl')}${wkLabel('Back', 'prev')}</button>`
    + `<select aria-label="Room" title="Go to a room">${opts}</select>`
    + `<button class="btn sm" data-walk="next" title="Next room (N)">${wkLabel('Next room', 'next')}${icon('chevr')}</button></span>`;
}
function walkRoomSel() { const s = WALK.ui && WALK.ui.querySelector('.walkroom select'); if (s) s.value = S.roomId; walkGroupBtns(); }
function walkStepRoom(d) {
  const L = walkRoomList(); if (L.length < 2) return;
  const i = Math.max(0, L.findIndex(r => r.id === S.roomId));
  walkJumpRoom(L[(i + d + L.length) % L.length].id);
}
// Straight to a room, doorway or not: the same short loading screen as stepping through an unjoined doorway, then you
// stand in the middle of that room. The Walk file has its own way to show a room (wxGoRoom).
function walkJumpRoom(id) {
  const to = roomById(id); if (!to || WALK.going) return;
  if (id === S.roomId) { walkRoomSel(); return; }
  if (typeof wxGoRoom === 'function') { wxGoRoom(id); walkRoomSel(); return; }
  const v = WALK.v, box = WALK.ui;
  WALK.going = true; WALK.vx = WALK.vz = 0; WALK.keys = {};
  const scr = walkLoadScreen(`Loading ${to.name || 'room'}…`);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    let ok = false;
    try {
      DOORS.goal = {}; DOORS.t = {};
      WALK.frame = id; walkSwitch(id); v.fitted = true;
      if (ui.viewMode === '3d' && S.roomId === id) {
        buildRoom3D(); walkRooms(v); walkSolids(v); WALK.door = {}; WALK.fy = WALK.fyS = 0;
        walkLights(v);
        walkPlace(v); if (WALK.homeGo && WALK.home && WALK.home.id === id) walkHomeSet(); else walkHomeKeep();
        WALK.vx = WALK.vz = 0; walkCam(v); v.requestRender();
      }
      walkRoomSel(); walkNote(WALK.homeGo ? 'Back to the start' : to.name || 'Room'); ok = true;
    } finally {
      WALK.homeGo = false;
      if (ok && WALK.on) walkReady(v, () => { WALK.going = false; scr.off(); }, scr);
      else { WALK.going = false; scr.off(); }
    }
  }));
}
/* 0.64.712: Back to the start (R, or the How to walk card's button on a phone): where this walk started (or where the
   room picked from the Walk bar starts), facing the same way. Open doors and drawers stay open. */
function walkHomeKeep() { WALK.home = { id: S.roomId, frame: WALK.frame, x: WALK.x, z: WALK.z, yaw: WALK.yaw, pitch: WALK.pitch, fy: WALK.fy || 0 }; }
function walkHomeSet() {
  const h = WALK.home; if (!h) return;
  WALK.x = h.x; WALK.z = h.z; WALK.yaw = h.yaw; WALK.pitch = h.pitch; WALK.fy = WALK.fyS = h.fy;
  WALK.vx = WALK.vz = WALK.turnV = 0; WALK.goal = null; WALK.veer = 0;
}
function walkHome() {
  const v = WALK.v, h = WALK.home; if (!WALK.on || WALK.going || !v || !h || !roomById(h.id)) return;
  if (S.roomId !== h.id) {
    // Another room of the same drawn house (a joined doorway, the stairs): only the open room changes, as walking back.
    if (WALK.frame === h.frame) {
      if (typeof roomQuiet === 'function') roomQuiet(h.id); else switchRoom(h.id);
      WALK.door = {}; walkSetHome(v); walkRooms(v); walkSolids(v); walkLgRoom(v); walkRoomSel();
      if (typeof houseLand3 === 'function') houseLand3(v);
      walkNote('Back to the start'); return;
    }
    // A room drawn on its own (an unjoined doorway): drawn again, then the start (a walk file: that room's start).
    if (typeof wxGoRoom === 'function') { wxGoRoom(h.id); walkRoomSel(); walkNote('Back to the start'); return; }
    WALK.homeGo = true; walkJumpRoom(h.id); if (!WALK.going) WALK.homeGo = false; return;
  }
  WALK.door = {}; walkSetHome(v);
  walkNote('Back to the start');
}
function walkSetHome(v) { walkHomeSet(); walkCam(v); v.requestRender(); walkLoop(); }

function walkToggle() { if (WALK.on) walkStop(); else walkStart(); }

function walkStart() {
  if (ui.viewMode !== '3d') { setView('3d'); requestAnimationFrame(() => walkStart()); return; }
  ensureRoomViewer(); const v = roomViewer; if (!v || !v.ok || WALK.on) return;
  // 0.64.607: cabinets picked with Shift/Ctrl (ui.multi) are let go too, not only the one picked (ui.sel).
  if (ui.sel || (typeof multiIds === 'function' && multiIds().length)) select(null);
  // Every room joined to this one is drawn round it, in this room's plan, for the whole walk (WALK.frame).
  WALK.frame = S.roomId; WALK.pending = true;
  // The tour is in the Realistic look; it goes back to the plain look after if Walk turned it on.
  WALK.lookWas = { render: !!ui.render3d, hidden: !!ui.hidden3d };
  try {
    if (!ui.render3d || ui.hidden3d) { ui.render3d = true; ui.hidden3d = false; renderRoom(); }
    // Drawn again for the walk: joined rooms round it, open sides closed in, or the Lights tab's windows-only light off.
    // 0.64.351: the 3D view's house is cut its own way (house.js houseCut3): Walk draws it again to cut it the Walk way.
    else if ((typeof houseOf === 'function' && (typeof houseOn !== 'function' || houseOn()) && (!v.houseBuilt || v.houseCut) && houseOf(S.roomId).length > 1) || (typeof roomScene3 === 'function' && WALK.autoWalls === true && walkOpenSides(S.walls).segs.length)) buildRoom3D();
  } finally { WALK.pending = false; }
  WALK.v = v; WALK.saved = v.getView(); WALK.fov = v.persp.fov; WALK.room0 = S.roomId; WALK.door = {};
  v.cam = v.persp; v.controls.object = v.persp; v.controls.enabled = false;
  // 0.64.712: a phone held upright sees as much across as one held sideways (walkFov).
  if (!v.walkFovHook) { const r0 = v.resize; v.walkFovHook = true; v.resize = function () { r0.apply(this, arguments); if (this.walk && WALK.on && WALK.v === this) walkFov(this); }; }
  // 0.64.7 (Ayden 2026-11-26: "its still very choppy"): while walking only the camera moves, so the shadows (the sun's
  // and the ceiling lights') are drawn once and kept, and drawn again only when something moves (a door or drawer, a
  // rebuilt room, the sun). Before, every light's shadow was drawn again every frame, the biggest cost in a frame.
  // A high-resolution screen walks at one picture pixel per screen pixel (not two), a quarter of the work.
  WALK.pr0 = v.renderer.getPixelRatio(); if (WALK.pr0 > 1) { v.renderer.setPixelRatio(1); v.resize(); }
  WALK.prW = v.renderer.getPixelRatio(); WALK.resOn = 0; WALK.q = null;
  v.renderer.shadowMap.autoUpdate = false; v.renderer.shadowMap.needsUpdate = true;
  WALK.on = true; v.walk = true; WALK.keys = {}; WALK.stick = null; WALK.solids = null; WALK.vx = WALK.vz = WALK.turnV = 0;
  // 0.64.746: the ghost options start as the drawing has them on (of two that clash, one).
  walkGplSeed(v);
  walkFov(v);
  WALK.crouch = false; WALK.eyeY = WALK.eye; WALK.fy = WALK.fyS = 0;
  // 0.64.191: the walk starts with the room's lights as the 3D view's Light pick has them (Lights off/on is for the walk).
  if (typeof lightsOffNow === 'function') WALK.dark = lightsOffNow();
  walkBatchView(v); walkRooms(v);
  walkLights(v);
  walkPlace(v); walkHomeKeep();
  walkUI(v, true);
  walkCam(v); v.requestRender(); walkLoop();
  renderRoomWalkBtn();
  // 0.64.237 (Ayden 2026-12-04: "even if i wait it doesnt load everything so it keeps stuttering"): a short loading
  // screen while every picture and model comes in and every room is made ready, then a smooth walk.
  const scr = walkLoadScreen('Getting the walk ready…'); WALK.going = true;
  walkReady(v, () => { WALK.going = false; scr.off(); if (WALK.on) { walkCam(v); v.requestRender(); walkHelpFirst(); } }, scr);
}

function walkStop() {
  if (!WALK.on) return;
  walkFull(false); WALK.noLock = false; WALK.lockFails = 0;
  const v = WALK.v; WALK.on = false; v.walk = false; WALK.keys = {}; WALK.stick = null; WALK.vx = WALK.vz = WALK.turnV = 0;
  // 0.64.635: baked light off first: every part's own shape and look back before the walk's own pieces go.
  if (typeof bakeOff === 'function') bakeOff(v);
  if (WALK.raf) cancelAnimationFrame(WALK.raf); WALK.raf = 0;
  // The time still easing toward the slider: it lands there (the 3D view after the walk shows the hour picked).
  if (WALK.sunRaf) cancelAnimationFrame(WALK.sunRaf); WALK.sunRaf = 0;
  if (WALK.sunTo !== undefined) { const h = WALK.sunTo; WALK.sunTo = undefined; if (typeof sunSet === 'function') sunSet(h); else SUN.hour = h; }
  // Lights back on: lights off is only for the walk.
  walkPlanOff(v);
  { const off = typeof lightsOffNow === 'function' && lightsOffNow() && !!v.real; WALK.dark = false; walkLights(v, off); v.requestRender(); }
  walkRoomsOff(v); walkUnbatch(v.root); v.hwc = null; walkHwShow(); walkResOff(v); walkShadowsOff(v);
  // 0.64.528: ghost options hidden for the walk show again (as the drawing has them: 0.64.746 walkGplSeed).
  if (WALK.gplOff) { walkGplSeed(v); walkGplApply(v); }
  walkUI(v, false);
  v.renderer.shadowMap.autoUpdate = true; v.renderer.shadowMap.needsUpdate = true;
  if (WALK.pr0 > 1) { v.renderer.setPixelRatio(WALK.pr0); v.resize(); } WALK.pr0 = 0;
  v.persp.fov = WALK.fov || 40; v.persp.updateProjectionMatrix();
  v.controls.enabled = true;
  // Doors go back to shut, and the joined rooms go (or are drawn round the room you ended up in, with House on).
  const doors = Object.keys(DOORS.goal).length; DOORS.goal = {}; DOORS.t = {};
  // The walls the Walk closed open sides with go, and the Lights tab's own light comes back.
  // 0.64.532 (Ayden 2026-12-17: "stopping walk was slow"): the room was built twice here (~1.9 s held on Covered Bridge):
  // once for the walls and doors, then again by renderRoom to put back the look from before the walk. The look goes back
  // first, so one build does both (renderRoom builds the 3D when it has the look to change, else buildRoom3D).
  WALK.frame = null;
  const lw = WALK.lookWas, look = lw && ui.render3d && !ui.hidden3d && (!lw.render || lw.hidden);
  if (look) { ui.render3d = lw.render; ui.hidden3d = lw.hidden; renderRoom(); }
  else if ((doors || v.houseBuilt || WALK.autoN) && ui.viewMode === '3d') buildRoom3D();
  // Walked into another room: show it from the usual corner; else the view from before the walk.
  if (S.roomId !== WALK.room0) { v.fitted = true; v.lookRoom(roomViewDir(0.75)); } else v.setView(WALK.saved);
  renderRoomWalkBtn();
}
function renderRoomWalkBtn() { const b = $('#walk3d'); if (b) { b.innerHTML = `${icon('walk')}Walk`; b.setAttribute('aria-pressed', String(WALK.on)); } }

// Where the tour starts: the middle of the room, looking the way the 3D view was looking, moved to the nearest
// clear spot if a cabinet or island is standing there.
function walkPlace(v) {
  const pts = []; S.walls.filter(w => !w.hidden).forEach(w => pts.push([w.x1, w.y1], [w.x2, w.y2]));
  let cx, cz;
  if (pts.length) { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), q = m2pt(walkM(S.roomId) || M2_ID, (Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2); cx = q.x; cz = q.y; }
  else { const b = v.bounds(), c = b.getCenter(new THREE.Vector3()); cx = c.x; cz = b.max.z + 60; }
  const d = new THREE.Vector3(); v.persp.getWorldDirection(d);
  if (Math.hypot(d.x, d.z) < 0.05) d.set(0, 0, -1);
  WALK.yaw = Math.atan2(-d.x, -d.z); WALK.pitch = -0.08;
  walkSolids(v);
  // Step back from the middle (away from the way we look) so more of the room is in view, if there is room.
  WALK.x = cx; WALK.z = cz;
  const fx = -Math.sin(WALK.yaw), fz = -Math.cos(WALK.yaw);
  for (let k = 36; k > 0; k -= 12) { if (!walkHits(cx - fx * k, cz - fz * k)) { WALK.x = cx - fx * k; WALK.z = cz - fz * k; break; } }
  if (walkHits(WALK.x, WALK.z)) {
    outer: for (let ring = 1; ring < 40; ring++) for (let a = 0; a < 16; a++) {
      const t = a / 16 * Math.PI * 2, x = cx + Math.cos(t) * ring * 8, z = cz + Math.sin(t) * ring * 8;
      if (!walkHits(x, z)) { WALK.x = x; WALK.z = z; break outer; }
    }
  }
  walkPlaceClear();
}
// 0.64.712 (Covered Bridge: the walk started facing the island, 3" from it, so W did nothing): with less than 3' clear
// ahead, step back (up to 8') and/or turn (45 or 90 degrees) to the spot and way with the longest clear walk ahead; the
// way the 3D view looked is kept when stepping back gives room enough.
function walkClearAhead(x, z, yaw, max) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw); let d = 0;
  while (d < max && !walkHits(x + fx * (d + 6), z + fz * (d + 6))) d += 6;
  return d;
}
function walkPlaceClear() {
  if (walkHits(WALK.x, WALK.z)) return;
  const MAX = 120, x0 = WALK.x, z0 = WALK.z, y0 = WALK.yaw;
  if (walkClearAhead(x0, z0, y0, MAX) >= 36) return;
  const bx = Math.sin(y0), bz = Math.cos(y0), spots = [[x0, z0]];
  for (let k = 6; k <= 96; k += 6) { const x = x0 + bx * k, z = z0 + bz * k; if (walkHits(x, z)) break; if (k % 12 === 0) spots.push([x, z]); }
  let best = null;
  for (const dy of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2]) for (const [x, z] of spots) {
    const d = walkClearAhead(x, z, y0 + dy, MAX);
    if (!best || d > best.d) best = { d, x, z, yaw: y0 + dy };
    if (d >= MAX) break;
  }
  // Only for a real gain (a foot or more): a small room with little clear anywhere keeps the start as it was.
  if (best && best.d >= walkClearAhead(x0, z0, y0, MAX) + 12) { WALK.x = best.x; WALK.z = best.z; WALK.yaw = best.yaw; }
}
// 0.64.712: a phone held upright: the view is as wide across as about 70 degrees (the sideways view's 62 tall), so the
// room isn't seen through a slot; sideways and on a computer, 62 as before.
function walkFov(v) {
  const a = v.persp.aspect || 1, f = a < 1 ? Math.max(62, Math.min(95, 2 * Math.atan(Math.tan(35 * Math.PI / 180) / a) * 180 / Math.PI)) : 62;
  if (Math.abs(v.persp.fov - f) > 0.01) { v.persp.fov = f; v.persp.updateProjectionMatrix(); }
}

function walkCam(v) {
  v.persp.position.set(WALK.x, (WALK.fyS || 0) + (WALK.eyeY || WALK.eye), WALK.z);
  v.persp.rotation.set(WALK.pitch, WALK.yaw, 0, 'YXZ');
  v.persp.updateMatrixWorld();
  walkMoved();
}
// 0.64.6: moving draws the shade at half size (realAO); once still for a moment, one sharp frame (camera only: 0.64.426).
function walkMoved() {
  WALK.movedAt = performance.now(); clearTimeout(WALK.sharpT);
  // 0.64.712: a walk file draws the same picture moving and still (walkexport.js, 0.64.710): no frame again after a stop.
  if (typeof WXP === 'object') return;
  WALK.sharpT = setTimeout(() => { if (WALK.on && WALK.v) WALK.v.requestRender(true); }, 300);
}

/* ---------- What blocks the way ---------- */
// Every solid mesh from knee to head height, kept as its own box and placement so turned walls and cabinets
// block exactly where they stand (not a big square around them).
// 0.64.467 (Ayden 2026-12-16: "a lot of moments when walking around and interacting where it just freezes"; "it was the
// curtains this time"): while a door, drawer or curtain moved, every solid in the house was measured again every 150 ms
// (about 25 ms each time on Covered Bridge, 5-7 times an opening). Now only the pieces that move (inside a door, drawer,
// leaf or curtain group) are measured again (part = true); everything is measured when the room is built.
function walkSolidsMoving(v) {
  const L = WALK.solidsMov; if (!L || !WALK.solids || WALK.first !== v.root.children[0] || WALK.count !== v.root.children.length) return walkSolids(v);
  const wb = new THREE.Box3(), done = new Set();
  L.forEach(({ s, o, top }) => {
    if (!done.has(top)) { done.add(top); top.updateMatrixWorld(true); }
    wb.copy(s.box).applyMatrix4(o.matrixWorld);
    s.m.copy(o.matrixWorld); s.inv.copy(o.matrixWorld).invert();
    s.x0 = wb.min.x; s.x1 = wb.max.x; s.y0 = wb.min.y; s.y1 = wb.max.y; s.z0 = wb.min.z; s.z1 = wb.max.z;
  });
  WALK.at = performance.now();
}
function walkSolids(v) {
  const out = [], wb = new THREE.Box3(), floors = [], mov = []; v.root.updateMatrixWorld(true); WALK.doorIds = null;
  // The outermost moving group a piece is in (a door's pivot, a drawer, a doorway leaf, a curtain), or null.
  const moverOf = o => { let top = null; for (let p = o; p && p !== v.root; p = p.parent) { const u = p.userData; if (u.open || u.doorLeaf || u.openId) top = p; } return top; };
  // 0.64.107: what you can stand on besides the ground floor (stair treads, landings, the floor of a room upstairs).
  let lo = 0, hi = 0; v.root.children.forEach(g => { if (g.userData.room) { lo = Math.min(lo, g.position.y); hi = Math.max(hi, g.position.y); } });
  WALK.base = lo;
  v.root.traverse(o => {
    if (o.isMesh && o.userData.walkOn && walkSolid(o, true)) floors.push(o);
    // 0.64.450: a walk file's joined piece (wxBatch) is only for drawing; its own pieces, still there, are what you bump into.
    if (!o.isMesh || o.isSprite || o.userData.noBounds || o.userData.batch || o.userData.hlEdge || !walkSolid(o)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    // 0.64.665: a piece made of several boxes in one mesh (a wall with its doorways and windows left out) is bumped
    // into box by box, so its doorways stay open.
    // Plain numbers [x0, y0, z0, x1, y1, z1] in the mesh's own space, so a walk file keeps them.
    const bs = Array.isArray(o.userData.walkBoxes) ? o.userData.walkBoxes.map(a => new THREE.Box3(new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(a[3], a[4], a[5]))) : [o.geometry.boundingBox];
    bs.forEach(b => {
      if (!b || b.isEmpty()) return;
      wb.copy(b).applyMatrix4(o.matrixWorld);
      if (wb.max.y < lo + 6 || wb.min.y > hi + WALK.eye + 6) return;
      // A joined room's piece wholly in the cut (inside this room, this side of its doorway's wall) is cut away: it doesn't block either.
      const pl = WALK.on && WALK.planes && walkRoomOf(o) !== S.roomId && WALK.planes[walkRoomOf(o)] || null;
      if (walkCutBox(pl, wb)) return;
      const s = { pl, on: !!o.userData.walkOn, box: b.clone(), m: o.matrixWorld.clone(), inv: o.matrixWorld.clone().invert(), x0: wb.min.x, x1: wb.max.x, y0: wb.min.y, y1: wb.max.y, z0: wb.min.z, z1: wb.max.z };
      out.push(s);
      const top = moverOf(o); if (top) mov.push({ s, o, top });
    });
  });
  WALK.solids = out; WALK.floors = floors; WALK.solidsMov = mov; WALK.first = v.root.children[0]; WALK.count = v.root.children.length; WALK.at = performance.now();
}
function walkRoomOf(o) { for (let p = o; p; p = p.parent) if (p.userData.room) return p.userData.room; return null; }
// A mesh you can bump into: shown (walls hidden by the cutaway still count), not a light, not see-through helpers.
function walkSolid(o, any) {
  const m0 = Array.isArray(o.material) ? o.material[0] : o.material;
  if (!m0 || m0.visible === false || m0.colorWrite === false || !o.geometry) return false;
  if (any) { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true; }
  let leaf = false;
  for (let p = o; p; p = p.parent) if (p.userData.see || p.userData.chain) return false;
  for (let p = o; p; p = p.parent) { if (p.userData.layer === 'lights') return false; if (p.visible === false && !p.userData.cut) return false; if (p.userData.doorLeaf) leaf = true; if (p.userData.wallDetail) return false; }
  // Stone and panels on a wall never block (their mesh's box ran across the doorways: an invisible wall, Ayden
  // 2026-11-24); the wall behind them does. A doorway's casing, jambs or imported model never blocks it (an imported Mozaik door or opening is one mesh whose
  // box fills the whole opening, which stopped you there like an invisible wall). The wall beside it blocks, and a
  // door's own leaf does until you walk into it and it opens.
  // 0.64.205: a Blacked out doorway is a wall to the walker.
  if (o.userData.doorBlack) return true;
  if (!leaf && o.userData.fixtId && walkDoorIds().has(o.userData.fixtId)) return false;
  return true;
}
// The doors and openings of every room (Walk can draw joined rooms together), read again for each walkSolids.
function walkDoorIds() {
  if (WALK.doorIds) return WALK.doorIds;
  const ids = new Set(); (S.rooms || []).forEach(r => (r.fixtures || []).forEach(f => { if (f.kind === 'door' || f.kind === 'opening') ids.add(f.id); }));
  return (WALK.doorIds = ids);
}
const WALK_TMP = { p: null, q: null };
// True when a person standing at x,z would touch something (tested at knee, waist and head height).
function walkHits(x, z) {
  const r = WALK.r, P = WALK_TMP.p || (WALK_TMP.p = new THREE.Vector3()), Q = WALK_TMP.q || (WALK_TMP.q = new THREE.Vector3());
  const fy = WALK.fy || 0;
  for (const s of WALK.solids || []) {
    if (x + r < s.x0 || x - r > s.x1 || z + r < s.z0 || z - r > s.z1) continue;
    // 0.64.107: a stair tread or riser no higher than a step up from where you stand is stepped onto, not into
    // (walkFloorAt); a higher one blocks, a little closer in so the next step up never stops you.
    if (s.on && s.y1 <= fy + WALK_STEP) continue;
    const rr = s.on ? Math.min(r, 6) : r;
    for (const y0 of [14, 38, WALK.eye - 4]) {
      const y = y0 + fy;
      if (y < s.y0 - rr || y > s.y1 + rr) continue;
      P.set(x, y, z).applyMatrix4(s.inv); s.box.clampPoint(P, Q); Q.applyMatrix4(s.m);
      // A joined room's piece only blocks outside the cut (the part inside this room is cut away).
      if (walkCutPt(s.pl, Q)) continue;
      if ((Q.x - x) ** 2 + (Q.y - y) ** 2 + (Q.z - z) ** 2 < rr * rr) return true;
    }
  }
  return false;
}
// 0.64.107: stairs. How high a step up can be, and how far down you'll step (more is a drop: you stop at the edge).
const WALK_STEP = 10, WALK_DROP = 12;
// The floor under x,z for someone standing at WALK.fy: the highest tread, landing or upstairs floor no more than a step
// up, else the ground floor of the house.
function walkFloorAt(x, z) {
  const fl = WALK.floors, fy = WALK.fy || 0; if (!fl || !fl.length) return WALK.base || 0;
  // 0.64.665 (Ayden 2026-12-22, Tracy Argyle: "cant walk up the stairs"): the joined drawing (walkBatch) moves each piece
  // it draws to layer 1, out of the camera's sight; the ray looks there too, or it missed every tread and landing.
  const rc = WALK_TMP.rc || (WALK_TMP.rc = new THREE.Raycaster()); rc.layers.enable(1);
  rc.set(new THREE.Vector3(x, fy + WALK_STEP + 0.5, z), new THREE.Vector3(0, -1, 0)); rc.near = 0; rc.far = 100000;
  const h = rc.intersectObjects(fl, false)[0];
  return h ? Math.max(h.point.y, WALK.base || 0) : WALK.base || 0;
}
// Moves by dx,dz, sliding along whatever is in the way. Someone already touching something (a door swung
// into them) can always step out.
function walkMove(dx, dz) {
  // Rounding leaves tiny sideways bits (1e-16) when walking straight along an axis; they are not a move.
  if (Math.abs(dx) < 1e-6) dx = 0; if (Math.abs(dz) < 1e-6) dz = 0;
  if (!dx && !dz) return false;
  const x = WALK.x, z = WALK.z, stuck = walkHits(x, z), fl = WALK.floors && WALK.floors.length;
  const ok = (nx, nz) => (stuck || !walkHits(nx, nz)) && (!fl || walkFloorAt(nx, nz) >= (WALK.fy || 0) - WALK_DROP);
  if (ok(x + dx, z + dz)) { WALK.x += dx; WALK.z += dz; WALK.veer = 0; return true; }
  if (dx && ok(x + dx, z)) { WALK.x += dx; return true; }
  if (dz && ok(x, z + dz)) { WALK.z += dz; return true; }
  // Head-on into a corner or a door jamb: veer round it, to the side that is open (kept while you push on, so you
  // don't wobble), which also eases you into a doorway you aren't quite lined up with.
  if (!WALK.veer) {
    // The nearer side where a step forward would be clear.
    const L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, px = -uz, pz = ux;
    // None within a foot (a flat wall or cabinet run): just stop, don't drift along it.
    WALK.veer = 2;
    for (let k = 2; k <= 12; k += 2) {
      if (!walkHits(x + ux * 4 + px * k, z + uz * 4 + pz * k)) { WALK.veer = 1; break; }
      if (!walkHits(x + ux * 4 - px * k, z + uz * 4 - pz * k)) { WALK.veer = -1; break; }
    }
  }
  if (WALK.veer === 2) return false;
  for (const t0 of [0.45, 0.9, 1.35]) {
    const t = t0 * WALK.veer, c = Math.cos(t), s = Math.sin(t), nx = (dx * c - dz * s) * 0.8, nz = (dx * s + dz * c) * 0.8;
    if (ok(x + nx, z + nz)) { WALK.x += nx; WALK.z += nz; return true; }
  }
  return false;
}

// Opens the shut door just ahead (within a foot) of someone walking toward it (dx,dz is the way they push).
function walkBumpDoor(dx, dz) {
  const r = curRoom(), L = Math.hypot(dx, dz); if (!r || !L) return false;
  const P = walkLocal(), u = m2dir(P.I, dx / L, dz / L), ux = u.x, uz = u.y;
  for (const f of r.fixtures || []) {
    const lf = walkLeafDoor(f); if (!lf || DOORS.goal[leafKey(lf)]) continue;
    const d = doorWhere(r, f); if (!d) continue;
    // Heading at the wall, not along it.
    if (Math.abs(ux * d.g.n.x + uz * d.g.n.y) < 0.5) continue;
    for (let k = WALK.r; k <= WALK.r + 12; k += 3) {
      const px = P.x + ux * k - d.w.x1, pz = P.z + uz * k - d.w.y1;
      const along = px * d.g.u.x + pz * d.g.u.y, across = px * d.g.n.x + pz * d.g.n.y;
      if (along > d.a0 - 2 && along < d.a1 + 2 && Math.abs(across) < d.T / 2 + 10) { doorToggle(leafKey(lf)); return true; }
    }
  }
  return false;
}

/* ---------- Moving ---------- */
function walkLoop() {
  if (WALK.raf || !WALK.on) return;
  let last = performance.now();
  const step = now => {
    WALK.raf = 0; if (!WALK.on) return;
    const v = WALK.v;
    // The tour ends if the 3D view is closed.
    if (ui.viewMode !== '3d' || ui.tab !== 'room' || !v.host.isConnected) { walkStop(); return; }
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    // The room was rebuilt (a door opened, a change) or doors are still swinging: read the solids again.
    const rebuilt = v.root.children[0] !== WALK.first || v.root.children.length !== WALK.count;
    if (rebuilt) { walkBatchView(v); walkRooms(v); }
    if (rebuilt) walkSolids(v); else if (typeof openAnim !== 'undefined' && openAnim && now - WALK.at > 150) walkSolidsMoving(v);
    // A room drawn again comes with its lights on; the Walk's lights off goes back on it.
    // 0.64.522: and the walk's light plan (switches, other rooms, rooms out of sight, shadows) goes back on it.
    if (rebuilt) walkLights(v);
    // 0.64.237: no walking while the loading screen is up.
    const k = WALK.going ? {} : WALK.keys, fwd = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), side = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0), turn = (k.ArrowLeft || k.KeyQ ? 1 : 0) - (k.ArrowRight || k.KeyE ? 1 : 0);
    let f = fwd, s = side;
    if (WALK.stick && !WALK.going) { f += -WALK.stick.y; s += WALK.stick.x; }
    // A tapped spot on the floor (0.64.26): walk toward it at the usual pace, easing in the last two feet; keys or the
    // stick take over.
    const G = WALK.goal;
    if (G && (fwd || side || WALK.stick)) WALK.goal = null;
    else if (G) {
      const gx = G.x - WALK.x, gz = G.z - WALK.z, gd = Math.hypot(gx, gz);
      if (gd < 4 || G.stuck > 20) WALK.goal = null;
      else {
        // Into the walker's own forward/sideways (yaw): forward is (-sin, -cos), right is (cos, -sin).
        const k2 = Math.min(1, gd / 24), fx = -Math.sin(WALK.yaw), fz = -Math.cos(WALK.yaw);
        f = (gx * fx + gz * fz) / gd * k2; s = (gx * -fz + gz * fx) / gd * k2;
      }
    }
    // The speed you want, as a direction on the floor; the real speed eases toward it (quick to start, a little
    // softer to stop), so steps blend instead of jerking on and off.
    const n = Math.hypot(f, s), want = n > 0.05, sp = (k.ShiftLeft || k.ShiftRight ? WALK.fast : WALK.speed) * (WALK.crouch ? 0.6 : 1);
    let tx = 0, tz = 0;
    if (want) { const m = Math.min(1, n) * sp / n, fx = -Math.sin(WALK.yaw), fz = -Math.cos(WALK.yaw); tx = (fx * f - fz * s) * m; tz = (fz * f + fx * s) * m; }
    const ease = 1 - Math.exp(-dt * (want ? 9 : 7));
    WALK.vx += (tx - WALK.vx) * ease; WALK.vz += (tz - WALK.vz) * ease;
    WALK.turnV += (turn * 1.7 - WALK.turnV) * (1 - Math.exp(-dt * 10));
    if (!want && Math.hypot(WALK.vx, WALK.vz) < 0.4) WALK.vx = WALK.vz = 0;
    if (!turn && Math.abs(WALK.turnV) < 0.005) WALK.turnV = 0;
    const moving = !!(WALK.vx || WALK.vz), turning = !!WALK.turnV;
    if (turning) WALK.yaw += WALK.turnV * dt;
    // Crouching or standing up: the eye eases there in about a third of a second.
    const eyeTo = walkEyeWant(), eyeY = WALK.eyeY || WALK.eye;
    const ducking = Math.abs(eyeTo - eyeY) > 0.05;
    WALK.eyeY = ducking ? eyeY + (eyeTo - eyeY) * (1 - Math.exp(-dt * 11)) : eyeTo;
    // Walking into a shut door opens it, so you can go on through.
    if (want) walkBumpDoor(tx, tz);
    const px0 = WALK.x, pz0 = WALK.z;
    if (moving) {
      // 0.64.107: on stairs a long frame's move goes in short steps, each on the floor under it, so a slow frame never
      // jumps a step and runs into the one after.
      const x0 = WALK.x, z0 = WALK.z, stp = WALK.floors && WALK.floors.length ? Math.max(1, Math.ceil(Math.hypot(WALK.vx, WALK.vz) * dt / 2)) : 1;
      for (let i = 0; i < stp; i++) { if (!walkMove(WALK.vx * dt / stp, WALK.vz * dt / stp)) break; if (stp > 1) WALK.fy = walkFloorAt(WALK.x, WALK.z); }
      if (WALK.goal) WALK.goal.stuck = Math.hypot(WALK.x - x0, WALK.z - z0) < 0.05 ? WALK.goal.stuck + 1 : 0;
      // Bumping into something takes the speed out of that direction, so you slide along it and don't stick.
      if (WALK.x === x0) WALK.vx = 0; if (WALK.z === z0) WALK.vz = 0;
    }
    // 0.64.107: up and down stairs: you stand on what is under you, the eye follows smoothly; at the top (or bottom)
    // the room up (or down) the stairs becomes the open room.
    if (moving) { WALK.fy = walkFloorAt(WALK.x, WALK.z); walkLevels(v); }
    // 0.64.712: holding forward half a second without getting anywhere: once, a note on how to get round it.
    if (fwd > 0 && !WALK.going && Math.hypot(WALK.x - px0, WALK.z - pz0) < 0.01) { WALK.blockT = (WALK.blockT || 0) + dt; if (WALK.blockT > 0.5 && !walkLoop.said) { walkLoop.said = true; walkNote("Something's in the way: turn with the mouse or \u2190 \u2192 to walk around it."); } }
    else WALK.blockT = 0;
    const climb = Math.abs((WALK.fy || 0) - (WALK.fyS || 0)) > 0.05;
    WALK.fyS = climb ? WALK.fyS + (WALK.fy - WALK.fyS) * (1 - Math.exp(-dt * 12)) : WALK.fy || 0;
    if (moving && walkDoorways(v)) { if (!WALK.on) return; }
    const doors = doorStep(v, dt);
    // 0.64.522: a door to another room opened (or shut all the way): that room's lights come on (or go off), no rebuild.
    if ((doors || WALK.doorsMoving) && walkPlanKey() !== WALK.planKey) { walkLights(v); v.requestRender(); }
    // Shadows follow anything that moved this frame (and once more when it stops).
    const anim = typeof openAnim !== 'undefined' && !!openAnim;
    // 0.64.8 drew every shadow again every 4th frame of an opening; 0.64.454 spreads them out (walkShadowsSoon below).
    const moved = doors || anim;
    // 0.64.522 (Ayden 2026-12-17: "when i open a drawer all the lighting changes"): a door or drawer swinging counted as
    // moving for the moving-picture check (moveQ3), and its frames are the slow ones (the shadows are drawn again), so
    // every opening stepped the soft shading down to half size or off and the whole room's shading changed until it
    // stopped. Only the camera moving (walking, turning, crouching) counts now: an opening draws exactly like standing
    // still.
    // 0.64.454: a rebuilt room draws every shadow at once; a door or drawer moving (and stopping) asks for them a light
    // or two a frame instead (walkShadowsSoon), so no frame has to draw the room once per light.
    if (rebuilt) v.renderer.shadowMap.needsUpdate = true;
    else if (moved || (!doors && WALK.doorsMoving) || (!anim && WALK.animWas)) walkShadowsSoon(v);
    if (!anim && WALK.animWas) v.requestRender();
    WALK.animWas = anim;
    // Doors swinging: read where they are now and then, and once more when they stop.
    if ((doors && now - WALK.at > 150) || (!doors && WALK.doorsMoving)) walkSolidsMoving(v);
    WALK.doorsMoving = doors;
    // 0.64.426: only the camera moved (unless the room was rebuilt): the shadows are kept (the walk file's draw reads it).
    if (moving || turning || rebuilt || ducking || climb) { walkCam(v); v.requestRender(!rebuilt); }
    if (want || turn || moving || turning || ducking || climb || doors || (typeof openAnim !== 'undefined' && openAnim)) WALK.raf = requestAnimationFrame(step);
  };
  WALK.raf = requestAnimationFrame(step);
}

/* ---------- Less to draw (0.64.25, Ayden 2026-11-26: "make as many performance changes as possible to get it running
   so smooth its like air") ---------- */
// Hinges, drawer guides, pull screws and shelf holes inside a cabinet whose doors and drawers are all shut can't be
// seen, and the real Blum models are most of the triangles in a kitchen (about 270,000 of 320,000 in the Johnson
// kitchen). While walking they are hidden until that cabinet opens (marked hwHide when the room is drawn: no glass,
// no open shelf). Runs before every Walk frame (Viewer3D.draw), in the walk file too.
/* ---------- Shadows a light or two a frame (0.64.454) ----------
   Ayden 2026-12-16 ("anytime i open a cabinet it stutters"): each redraw of the shadows draws the room once for every
   light that casts them (Covered Bridge: the sun, 4 cans and 4 lamps, each lamp 6 times, about 15,500 draws), and Walk
   did that every 4th frame of an opening and again when it stopped (the walk file every frame of it): those frames were
   the stutter. Now an opening asks for the shadows to be drawn again a light or two a frame, nearest the eye first, in
   turn, so every frame costs about the same; each light's shadow is at most a few frames behind the door. Anything that
   sets renderer.shadowMap.needsUpdate itself (a rebuilt room, the sun, a doorway) still gets every shadow at once.
   Runs just before each Walk frame is drawn (Viewer3D.draw0), the walk file too. */
const SH_PER_FRAME = 2;
/* 0.64.702 (Ayden 2026-12-24, Argyle: "un natural lighting", "butlers pantry is still broke": walk into the laundry, open
   the washer and dryer door, walk back out, and the butler's pantry seen from the kitchen is washed out, sun pouring out
   of its doorway onto the kitchen floor; Reset lighting cleared it). Only some lights' shadows are drawn again (shOnly:
   the lamps taking a shadow as you walk, the sun when the hour changes) unless every shadow is already due: a step
   through a doorway hides the rooms you can't see from the new room and shows the ones you can (walkRooms asks for
   every shadow again for that), but the walk's light plan (walkShadowPlan) ran right after it and turned that into
   "only the lamps taking a shadow", so the sun's shadow picture stayed as it was last drawn. Opening the washer door
   in the laundry drew it with the pantry hidden (out of sight from there), so back in the kitchen the pantry had no
   walls or ceiling in the sun's shadow and the sun lit it right through. Any shadow ask now keeps a full redraw that
   is already due. */
function walkShSome(v) {
  const sm = v.renderer.shadowMap;
  if (!(sm.needsUpdate && !WALK.shOnly)) WALK.shOnly = true;
  sm.needsUpdate = true;
}
function walkShLights(v) {
  const c = WALK.shL;
  if (c && c.first === v.root.children[0] && c.n === v.root.children.length && c.sn === v.scene.children.length) return c.list;
  const list = []; v.scene.traverse(o => { if (o.isLight && o.castShadow && o.shadow) list.push(o); });
  WALK.shL = { first: v.root.children[0], n: v.root.children.length, sn: v.scene.children.length, list };
  return list;
}
function walkShadowsSoon(v) {
  const q = WALK.shQ || (WALK.shQ = []), eye = v.cam.position, wp = new THREE.Vector3();
  const add = walkShLights(v).filter(l => !q.includes(l));
  // The sun first (it reaches everything), then the nearest lights.
  add.map(l => [l, l.isDirectionalLight ? -1 : l.getWorldPosition(wp).distanceTo(eye)]).sort((a, b) => a[1] - b[1]).forEach(([l]) => q.push(l));
}
function walkShadowStep(v) {
  const sm = v.renderer.shadowMap; if (!sm.enabled) return;
  const list = walkShLights(v);
  list.forEach(l => { l.shadow.autoUpdate = false; });
  const full = sm.needsUpdate && !WALK.shOnly; WALK.shOnly = false;
  // 0.64.467: a light at 0 (the sun at night, Lights off) draws no shadow picture; it is drawn the first frame it is lit.
  const lit = l => !(l.intensity > 0) ? (l.userData.shStale = true, false) : true;
  // Lit again (Lights on, morning): its last picture still stands until its turn comes, a light or two a frame.
  const back = list.filter(l => l.userData.shStale && l.intensity > 0);
  if (back.length) { const q = WALK.shQ || (WALK.shQ = []); back.forEach(l => { l.userData.shStale = false; if (!q.includes(l)) q.push(l); }); }
  if (WALK.shSun) { WALK.shSun = false; const s = list.find(l => l.isDirectionalLight); if (s && lit(s)) { s.shadow.needsUpdate = true; sm.needsUpdate = true; } }
  if (full) { list.forEach(l => { if (lit(l)) l.shadow.needsUpdate = true; }); WALK.shQ = null; return; }
  // 0.64.536: while a door or drawer moves, the still part of each shadow is kept and only what moves is drawn again.
  if (walkShCacheStep(v, list, lit)) return;
  const q = WALK.shQ; if (!q || !q.length) return;
  q.splice(0, SH_PER_FRAME).forEach(l => { if (lit(l)) { l.shadow.needsUpdate = true; sm.needsUpdate = true; } });
  if (q.length) v.requestRender(true);
}
/* ---------- Still shadows kept while a door or drawer moves (0.64.536) ----------
   Ayden 2026-12-17 ("everytime i open doors in walk again it stutters and slows"): every frame of an opening drew the
   whole house again for two shadow-casting lights (Covered Bridge: about 2,200 draws a frame on top of the 1,900 for
   the picture), and each light's shadow was a few frames behind the door. Now each light's shadow picture is drawn once
   without the things that are open or moving (kept in a copy of its own, WALK.shC), and each frame of the opening the
   copy is put back and only the open and moving fronts and doors are drawn into it: every light's shadow follows the
   door every frame, for a few dozen draws. A light's copy is made again when what is open, or what shows, changes
   (another cabinet opening, its insides shown), two lights a frame. Same pictures; WebGL2 only (copied with
   blitFramebuffer), else as before. Used by Walk and walk files. */
const SH_MOVE_LAYER = 30;
const SH_BUILD_PER_FRAME = 1;
function walkShMovers(v) {
  const roots = [], ids = [];
  const T = typeof openT === 'object' ? openT : {}, O = (typeof ui === 'object' && ui.open) || {};
  v.root.traverse(o => {
    const u = o.userData; if (!o.visible) return;
    if (u.open) { const id = u.cabId || u.openId; if (id && ((T[id] || 0) > 0 || O[id])) { roots.push(o); ids.push(id + (u.open.fk ? '|' + u.open.fk : '') + ':' + o.id); } }
    else if (u.doorLeaf && typeof DOORS === 'object' && ((DOORS.t[u.doorLeaf.id] || 0) > 0 || DOORS.goal[u.doorLeaf.id])) { roots.push(o); ids.push('d' + u.doorLeaf.id + ':' + o.id); }
  });
  return { roots, ids };
}
function walkShCacheOK(v) {
  const r = v.renderer; return !!(r.capabilities && r.capabilities.isWebGL2 && r.shadowMap.type !== THREE.VSMShadowMap && !(typeof aoCoarse === 'function' && aoCoarse()));
}
function walkShBlit(v, from, to) {
  const r = v.renderer, gl = r.getContext(), P = r.properties, a = P.get(from).__webglFramebuffer, b = P.get(to).__webglFramebuffer;
  if (!a || !b || Array.isArray(a) || Array.isArray(b)) return false;
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, a); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b);
  gl.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  // Bound back to what three.js has bound (it keeps track and would not bind it again).
  const cur = r.getRenderTarget(), fb = cur ? P.get(cur).__webglFramebuffer : null;
  gl.bindFramebuffer(gl.FRAMEBUFFER, Array.isArray(fb) ? fb[r.getActiveCubeFace()] : fb);
  return true;
}
function walkShCacheOff() {
  const C = WALK.shC; WALK.shC = null; if (!C) return;
  C.forEach(e => { e.rt && e.rt.dispose(); });
}
// One light's shadow picture: the kept still part (built again when key changed), then what moves, drawn into it.
function walkShLight(v, l, key, mv, build, draw) {
  const r = v.renderer, sm = r.shadowMap, sh = l.shadow, C = WALK.shC || (WALK.shC = new Map());
  let e = C.get(l);
  const fresh = e && e.key === key && sh.map && e.rt.width === sh.map.width && e.rt.height === sh.map.height;
  if (!fresh && !build) return false;
  const smNeed = sm.needsUpdate, clear0 = r.clear;
  try {
    if (!fresh) {
      // The still part: everything but what is open or moving, drawn the usual way, then copied.
      mv.roots.forEach(o => { o.visible = false; });
      try { sh.needsUpdate = true; sm.needsUpdate = true; draw([l], v.cam); } finally { mv.roots.forEach(o => { o.visible = true; }); }
      if (!sh.map) return false;
      if (!e || e.rt.width !== sh.map.width || e.rt.height !== sh.map.height) {
        if (e) e.rt.dispose();
        e = { rt: new THREE.WebGLRenderTarget(sh.map.width, sh.map.height, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), key: null }; C.set(l, e);
        const was = r.getRenderTarget(); r.setRenderTarget(e.rt); r.setRenderTarget(was);
      }
      if (!walkShBlit(v, sh.map, e.rt)) return false;
      e.key = key;
      r.clear = () => {};                      // the still part is in the picture already
    } else r.clear = () => { walkShBlit(v, e.rt, sh.map); };   // put the still part back in place of clearing
    // Then only what moves (the shadow pass draws what the camera's layers allow: the movers' own layer).
    const cam = WALK.shCam || (WALK.shCam = new THREE.PerspectiveCamera()); cam.layers.set(SH_MOVE_LAYER);
    sh.needsUpdate = true; sm.needsUpdate = true; draw([l], cam);
    return true;
  } finally { r.clear = clear0; sh.needsUpdate = false; sm.needsUpdate = smNeed; }
}
// Decides, before the frame is drawn, which lights take the kept copy (WALK.shPlan); they are drawn inside the frame's
// own shadow pass (walkShHook: three.js can only draw while a frame is being drawn).
function walkShCacheStep(v, list, lit) {
  WALK.shPlan = null;
  const moving = (typeof openAnim !== 'undefined' && !!openAnim) || !!WALK.doorsMoving || !!(typeof DOORS === 'object' && Object.keys(DOORS.goal).some(id => Math.abs((DOORS.goal[id] || 0) - (DOORS.t[id] || 0)) > 1e-3));
  // Stopped: the lights still waiting their turn (the last redraw when an opening ends) use their kept copy when it
  // still holds; the others go the usual way.
  const q = WALK.shQ || [];
  if ((!moving && !(q.length && WALK.shC)) || !walkShCacheOK(v)) return false;
  const mv = walkShMovers(v); if (!mv.roots.length) return false;
  mv.roots.forEach(o => o.traverse(k => { if (k.isMesh || k.isLine) k.layers.enable(SH_MOVE_LAYER); }));
  // What shows besides the movers (insides shown when a cabinet opens, a room shown through a door): its count.
  let still = 0; v.root.traverseVisible(o => { if (o.isMesh && o.castShadow && !o.layers.isEnabled(SH_MOVE_LAYER)) still++; });
  const key = [v.root.children[0] && v.root.children[0].id, v.root.children.length, still, mv.ids.sort().join(',')].join('|');
  const C = WALK.shC, fresh = l => { const e = C && C.get(l); return !!(e && e.key === key && l.shadow.map && e.rt.width === l.shadow.map.width && e.rt.height === l.shadow.map.height); };
  const plan = []; let builds = 0;
  (moving ? list : q.slice()).forEach(l => {
    if (!lit(l)) return;
    if (fresh(l)) plan.push([l, false]);
    // 0.64.632 (Ayden 2026-12-21, Tracy Argyle: "everytime i open something it freezes very shortly"): one light's
    // still picture is made again a frame, not two: those frames drew the house once per light being made (Tracy's
    // kitchen: 4,500 draws against 1,900 for a frame standing still), the short stop at the start of every opening.
    else if (moving && builds < SH_BUILD_PER_FRAME) { builds++; plan.push([l, true]); }
    else return;
    const i = q.indexOf(l); if (i >= 0) q.splice(i, 1);
  });
  if (!plan.length) return moving;
  WALK.shPlan = { v, key, mv, plan }; walkShHook(v);
  v.renderer.shadowMap.needsUpdate = true;
  if (builds) v.requestRender(true);
  return moving;
}
function walkShHook(v) {
  const sm = v.renderer.shadowMap; if (sm.walkHook) return;
  const orig = sm.render; sm.walkHook = true;
  sm.render = function (lights, scene, camera) {
    const P = WALK.shPlan; WALK.shPlan = null;
    if (P && P.v.renderer.shadowMap === sm) {
      const draw = (L, cam) => orig.call(sm, L, scene, cam);
      P.plan.forEach(([l, build]) => { try { walkShLight(P.v, l, P.key, P.mv, build, draw); } catch (e) { console.warn('walk shadow copy', e); l.shadow.needsUpdate = true; } });
      sm.needsUpdate = lights.some(l => l.shadow && l.shadow.needsUpdate);
    }
    return orig.call(sm, lights, scene, camera);
  };
}
// The time of day changed: only the sun's shadow is drawn again (the lamps' shadows don't depend on it).
function walkSunShadow(v) { WALK.shSun = true; walkShSome(v); v.requestRender(true); }
function walkSunEase(v) {
  WALK.sunRaf = 0; const to = WALK.sunTo; if (!WALK.on || to === undefined) return;
  const d = to - SUN.hour, end = Math.abs(d) < 0.03, h = end ? to : SUN.hour + Math.sign(d) * Math.max(0.03, Math.abs(d) * 0.12);
  SUN.hour = h;
  if (typeof realLight === 'function') realLight(v);
  // The sun's shadow already covers the walk's rooms (fitShadow): only its direction changes.
  const c = v.sun.target.position, R = v.sun.shadow.camera.right || 60, dir = v.sunDir || new THREE.Vector3(-0.3, 1.9, 0.6).normalize();
  v.sun.position.copy(c).addScaledVector(dir, R * 2);
  WALK.sunN = (WALK.sunN || 0) + 1;
  if (end || WALK.sunN % 3 === 0) walkSunShadow(v); else v.requestRender(true);
  if (!end) { WALK.sunRaf = requestAnimationFrame(() => walkSunEase(v)); return; }
  WALK.sunTo = undefined; WALK.sunN = 0;
  try { if (typeof sunSet === 'function') localStorage.setItem('cabinet-designer.v2.sunhour', String(h)); } catch (_) {}
  const l = document.getElementById('sunlbl'); if (l && typeof sunLabel === 'function') l.textContent = sunLabel(h);
}
// Every light draws its own shadow again on its own (when the walk ends).
// 0.64.522: every light (the walk's light plan moves shadows from lamp to lamp, not only the ones listed last).
function walkShadowsOff(v) { if (v && v.scene) v.scene.traverse(l => { if (l.isLight && l.shadow && !l.userData.rigPad) l.shadow.autoUpdate = true; }); WALK.shQ = null; WALK.shL = null; walkShCacheOff(); }
function walkHwCull(v) {
  if (WALK.hwFirst !== v.root.children[0] || WALK.hwN !== v.root.children.length) {
    WALK.hw = []; v.root.traverse(o => { if (o.userData.hwHide) WALK.hw.push(o); });
    WALK.hwFirst = v.root.children[0]; WALK.hwN = v.root.children.length;
  }
  const ot = typeof openT === 'object' ? openT : {}, uo = (typeof ui === 'object' && ui.open) || {};
  for (const o of WALK.hw) { const id = o.userData.cabId; o.visible = !!(uo[id] || ot[id] > 0); }
}
/* ---------- How sharp a moving picture is (0.64.426, one system for Walk and the walk file) ----------
   Ayden 2026-12-15 ("get really blurry when you move even a little ... its rebuilding the lighting every time i even
   shift my head"): moving frames were drawn smaller by two separate speed checks (Walk down to 55%, the walk file
   started at 1100 px wide and went down to 20%), each fooled by the slow sharp frame drawn after every stop (counted
   as a slow moving frame, so each little look round made the next one smaller), and each kept shrinking the picture
   even on a computer where a smaller picture is no quicker (too many things to draw, not too many pixels).
   Now one check (moveQ3) for both: moving starts at full sharpness with the soft shade at half size, and only steps
   down when moving frames are really slow (only frames that follow a moving frame count). Each step first drops the
   soft shade (it draws the whole room a second time), then the picture size, never below 70% (55% on a computer
   with no graphics card, which may go to 20%). Steps that do not make frames quicker are taken back and not tried
   again for 30 s. Keeping up for 1.5 s steps back up. Standing still is always full size with every light and shade. */
// 0.64.454 (Ayden 2026-12-16: "if i move at all it rebuilds the whole scene"): nothing was built again, but every move
// started with the soft shade at half size and every stop drew it full size again, so the shading changed each time
// you moved and stopped. Moving now starts exactly like standing still (ao 'full'); half size is the first step down,
// only on a computer that can't keep up.
const MOVE_Q = [{ s: 1, ao: 'full' }, { s: 1, ao: true }, { s: 1, ao: false }, { s: 0.85, ao: false }, { s: 0.7, ao: false }, { s: 0.55, ao: false }, { s: 0.4, ao: false }, { s: 0.3, ao: false }, { s: 0.2, ao: false }];
const MOVE_SLOW = 28, MOVE_OK = 19; // ms a frame: slower than ~36 a second steps down, keeping up with a 60 Hz screen steps up
// q: the check's own state (one per view). moving: this frame is part of a move. floor: the lowest step allowed.
// Returns the step for this frame (always 0, full, when still).
function moveQ3(q, moving, now, floor) {
  const gap = now - (q.last || 0);
  if (moving && q.was && gap < 250) q.ft = q.ft ? q.ft * 0.8 + gap * 0.2 : gap;
  q.last = now; q.was = moving;
  if (!moving) { q.ft = 0; q.chk = null; return 0; }
  const lv = q.lv || 0, low = Math.min(floor === undefined ? 4 : floor, MOVE_Q.length - 1);
  if (q.stop !== undefined && now - q.stopAt > 30000) q.stop = undefined;
  if (q.ft && now - (q.at || 0) > 500) {
    q.at = now;
    if (q.chk) {
      // Stepping down: once frames are at least 10% quicker than before the first step, keep it. Not yet: one more step
      // (a screen shows whole frames, so one small step may not show). Still no quicker at the lowest step: a smaller
      // picture doesn't help on this computer, so back to where it started, not tried again for 30 s.
      if (q.ft <= q.chk.ft * 0.9) q.chk = null;
      else if (lv < low) { q.lv = lv + 1; q.upAt = now; }
      else { q.lv = q.chk.lv; q.stop = q.chk.lv; q.stopAt = now; q.upAt = now; q.chk = null; }
    } else if (q.ft > MOVE_SLOW && lv < low && (q.stop === undefined || lv < q.stop)) { q.chk = { lv, ft: q.ft }; q.lv = lv + 1; q.upAt = now; }
    else if (q.ft < MOVE_OK && lv > 0 && now - (q.upAt || 0) > 1500) { q.lv = lv - 1; q.upAt = now; }
  }
  return q.lv || 0;
}
// The soft shade for a moving frame at step lv (realAO): '' full size, 'half', or 'off'.
function moveAO3(lv, soft) { const a = MOVE_Q[lv].ao; return a === 'full' && !soft ? '' : a && !soft ? 'half' : 'off'; }
function walkRes(v) {
  const now = performance.now(), moving = now - (WALK.movedAt || 0) < 250, q = WALK.q || (WALK.q = {});
  const want = moveQ3(q, moving, now);
  // The soft shade: half size while moving, left out on the steps that drop it (realAO).
  v.aoMove = moving ? moveAO3(want) : '';
  const pr = (WALK.prW || 1) * MOVE_Q[want].s;
  if (Math.abs(v.renderer.getPixelRatio() - pr) < 0.001) return;
  WALK.resOn = want; const w = v.host.clientWidth, h = v.host.clientHeight; if (!w || !h) return;
  v.renderer.setPixelRatio(pr); v.renderer.setSize(w, h, false);
}
function walkResOff(v) { if (WALK.resOn) { v.renderer.setPixelRatio(WALK.prW || 1); WALK.resOn = 0; v.resize(); } WALK.q = null; v.aoMove = ''; }
// 0.64.428's walkKeepLooks (shaders kept while walking) is now keepLooks3 in view3d.js, for every view, all the time.
/* ---------- Fewer things to draw (0.64.450) ----------
   Ayden 2026-12-15 ("the walk file still runs very poorly ... anytime i open a cabinet it stutters"): every part of every
   cabinet, every wall, trim and model came into the file as its own piece, and the graphics card is asked to draw each
   piece on its own: Covered Bridge's kitchen was about 1,700 draws a frame, plus the soft shade drawing the room again,
   plus about 1,650 more each time the shadows are drawn (the start and end of every door or drawer opening, the light,
   the time of day). Each draw is a fixed cost whatever its size, so a room of thousands of small pieces is slow on any
   computer, and the shadow redraw at the end of an opening was the stutter.
   Now, as the file opens, the pieces that never move or hide on their own (a cabinet's box parts, walls, trim, tops,
   models, and each door's or drawer's own parts) are joined into one piece per look in each group, the way a game draws
   its level. A door, drawer, leaf, curtain or moving hinge part still moves as one piece (its parts are joined inside
   it), room lights stay apart, and hardware joins only with its own cabinet's, so it still shows when that cabinet
   opens. Each joined piece keeps its notes (which cabinet, which doorway), so a tap still finds the cabinet. The
   original pieces stay in the scene, not drawn (layer 1), so walking still bumps into each one exactly as before.
   0.64.454 (Ayden 2026-12-16: "Walk is still super stuttery"; "would it not be cheaper to build once and only rebuild what
   has been affected?"): moved here from walkexport.js so the app's Walk does the same, once when the walk starts and
   again only when the room is built again (walkLoop's rebuilt); walkUnbatch takes it apart when the walk ends, so the
   3D view picks single parts as before. Notes that are things (not words or numbers) join only with the same thing;
   a part's own name (part, endP, coFront) is left off the joined piece. */
function walkBatch(root) {
  // A piece that moves against the rest of its group (a door, drawer, leaf, curtain, hinge link, guide member) keeps its
  // own place; the pieces inside it still join with each other (they move together). Room lights are left alone (Lights
  // off and the cut at doorways change each one on its own). Hardware that shows when its cabinet opens joins only with
  // the same cabinet's (their notes must match), so it still shows and hides as one.
  // 0.64.470: a mirror's glass (u.mir) stays its own piece: it takes the mirror look each frame (real3d.js mirOn3).
  const moves = o => { const u = o.userData; return !!(u.open || u.doorLeaf || u.openId || u.hwLink || u.hwHalf || u.hwP || u.mir); };
  const attrSig = g => Object.keys(g.attributes).sort().map(k => { const a = g.attributes[k]; return k + a.itemSize + (a.isInterleavedBufferAttribute ? 'i' : ''); }).join(',');
  const bins = new Map(), ids = new Map(), own = new Set(['part', 'endP', 'coFront']);
  const noteKey = u => Object.keys(u).filter(k => !own.has(k)).sort().map(k => {
    const x = u[k]; if (x === null || typeof x !== 'object' && typeof x !== 'function') return k + '=' + JSON.stringify(x);
    if (!ids.has(x)) ids.set(x, ids.size); return k + '#' + ids.get(x);
  }).join(';');
  const visit = o => {
    // Hidden until its cabinet opens (hwHide) still joins: the joined piece shows and hides the same way.
    if (o.isLight || (o.visible === false && !o.userData.hwHide) || o.userData.layer === 'lights' || o.userData.batch) return;
    o.children.forEach(visit);
    if (moves(o) || !o.isMesh || o.layers.mask !== 1 || o.isSkinnedMesh || o.isInstancedMesh || o.children.length || !o.geometry || !o.parent) return;
    const m = o.material, g = o.geometry;
    if (!m || Array.isArray(m) || m.transparent || m.visible === false || !g.attributes.position || g.morphAttributes && Object.keys(g.morphAttributes).length) return;
    if (Object.values(g.attributes).some(a => a.isInterleavedBufferAttribute)) return;
    const k = [o.parent.id, m.uuid, attrSig(g), o.castShadow, o.receiveShadow, o.renderOrder, o.frustumCulled, noteKey(o.userData)].join('|');
    let b = bins.get(k); if (!b) bins.set(k, b = []); b.push(o);
  };
  root.children.forEach(visit);
  const nm = new THREE.Matrix3(), v3 = new THREE.Vector3();
  let joined = 0, made = 0;
  bins.forEach(list => {
    if (list.length < 2) return;
    let nv = 0, ni = 0;
    list.forEach(o => { o.updateMatrix(); const g = o.geometry, n = g.attributes.position.count; nv += n; ni += g.index ? g.index.count : n; });
    const g0 = list[0].geometry, out = new THREE.BufferGeometry(), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const arrs = {};
    Object.keys(g0.attributes).forEach(k => { arrs[k] = new Float32Array(nv * g0.attributes[k].itemSize); });
    let vo = 0, io = 0;
    list.forEach(o => {
      const g = o.geometry, M = o.matrix, n = g.attributes.position.count, flip = M.determinant() < 0;
      nm.getNormalMatrix(M);
      for (const k in arrs) {
        const a = g.attributes[k], sz = a.itemSize, dst = arrs[k];
        for (let i = 0; i < n; i++) {
          if (k === 'position') { v3.fromBufferAttribute(a, i).applyMatrix4(M); dst[(vo + i) * 3] = v3.x; dst[(vo + i) * 3 + 1] = v3.y; dst[(vo + i) * 3 + 2] = v3.z; }
          else if (k === 'normal') { v3.fromBufferAttribute(a, i).applyMatrix3(nm).normalize(); dst[(vo + i) * 3] = v3.x; dst[(vo + i) * 3 + 1] = v3.y; dst[(vo + i) * 3 + 2] = v3.z; }
          else for (let c = 0; c < sz; c++) dst[(vo + i) * sz + c] = a.getComponent ? a.getComponent(i, c) : a.array[i * sz + c];
        }
      }
      // A mirrored piece is drawn with its faces turned (three.js does that for its own copy): the joined one turns them here.
      const src = g.index ? g.index.array : null, cnt = src ? src.length : n;
      for (let i = 0; i < cnt; i += 3) {
        const a = src ? src[i] : i, b = src ? src[i + 1] : i + 1, c = src ? src[i + 2] : i + 2;
        idx[io + i] = vo + a; idx[io + i + 1] = vo + (flip ? c : b); idx[io + i + 2] = vo + (flip ? b : c);
      }
      vo += n; io += cnt;
    });
    for (const k in arrs) out.setAttribute(k, new THREE.BufferAttribute(arrs[k], g0.attributes[k].itemSize));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    const o0 = list[0], mesh = new THREE.Mesh(out, o0.material);
    mesh.visible = o0.visible; mesh.castShadow = o0.castShadow; mesh.receiveShadow = o0.receiveShadow; mesh.renderOrder = o0.renderOrder; mesh.frustumCulled = o0.frustumCulled;
    mesh.userData = { ...o0.userData, batch: true }; own.forEach(k => delete mesh.userData[k]); delete mesh.userData.walkOn;
    o0.parent.add(mesh);
    // The pieces themselves stay for walking into (walkSolids) but are no longer drawn, shaded or shadowed.
    list.forEach(o => o.layers.set(1));
    joined += list.length; made++;
  });
  const wide = walkBatchWide(root, moves, attrSig);
  return { joined, made, wide };
}
/* 0.64.538 (Ayden 2026-12-17: "find every major performance change ... in order of least impact to quality"): the
   joining above stays inside each cabinet (each group), so a kitchen still drew one piece per look per cabinet: Covered
   Bridge 827 still pieces in Walk. Now the still pieces of every cabinet, top and trim along the same wall (each part
   of a room directly under it) are joined again into one per look: 827 -> about 70. What moves, hides or switches on its
   own keeps out: doors, drawers, leaves and their parts (moves), hardware and insides shown when a cabinet opens
   (hwHide), ghost options (gpl), lights, windows-only pieces (winOnly), mirrors, see-through rooms, see-through looks.
   A tap finds the part itself (walkTap looks at the original pieces, kept for walking into), so it still opens the
   cabinet it is on. Same picture. */
function walkBatchWide(root, moves, attrSig) {
  if (typeof WALK === 'object' && WALK.noWide) return { joined: 0, made: 0 };
  const tops = []; const find = o => { if (o.userData.room && !o.isLight) { if (!o.userData.see) tops.push(o); return; } o.children.forEach(find); };
  find(root);
  const inv = new THREE.Matrix4(), M = new THREE.Matrix4(), nm = new THREE.Matrix3(), v3 = new THREE.Vector3();
  let joined = 0, made = 0;
  tops.forEach(R => {
    R.updateMatrixWorld(true);
    const bins = new Map();
    const visit = o => {
      const u = o.userData;
      if (o.isLight || o.visible === false || u.hwHide || u.gpl || u.gplSub || u.winOnly || u.layer === 'lights' || u.see || u.chain || moves(o)) return;
      o.children.forEach(visit);
      if (!o.isMesh || o.layers.mask !== 1 || o.isSkinnedMesh || o.isInstancedMesh || !o.geometry || o.children.length) return;
      const m = o.material, g = o.geometry;
      if (!m || Array.isArray(m) || m.transparent || m.visible === false || !g.attributes.position || (g.morphAttributes && Object.keys(g.morphAttributes).length)) return;
      if (Object.values(g.attributes).some(a => a.isInterleavedBufferAttribute)) return;
      const k = [m.uuid, attrSig(g), o.castShadow, o.receiveShadow, o.renderOrder, o.frustumCulled].join('|');
      let b = bins.get(k); if (!b) bins.set(k, b = []); b.push(o);
    };
    // The room's own parts: cabinets, tops, molding, models. Walls, ceilings, beams and soffits (cut at doorways and
    // shown or hidden on their own), lights and anything already hidden keep out.
    R.children.forEach(C => { const u = C.userData; if (C.isMesh || C.visible === false || u.wall || u.isCeil || u.cut || u.beam || u.soffit || u.lg || u.layer || u.batch) return; visit(C); });
    {
      const C = R;
      inv.copy(C.matrixWorld).invert();
      bins.forEach(list => {
        if (list.length < 2) return;
        let nv = 0, ni = 0;
        list.forEach(o => { const g = o.geometry, n = g.attributes.position.count; nv += n; ni += g.index ? g.index.count : n; });
        const g0 = list[0].geometry, out = new THREE.BufferGeometry(), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), arrs = {};
        Object.keys(g0.attributes).forEach(k => { arrs[k] = new Float32Array(nv * g0.attributes[k].itemSize); });
        let vo = 0, io = 0;
        list.forEach(o => {
          M.multiplyMatrices(inv, o.matrixWorld);
          const g = o.geometry, n = g.attributes.position.count, flip = M.determinant() < 0; nm.getNormalMatrix(M);
          for (const k in arrs) {
            const a = g.attributes[k], sz = a.itemSize, dst = arrs[k];
            for (let i = 0; i < n; i++) {
              if (k === 'position') { v3.fromBufferAttribute(a, i).applyMatrix4(M); dst[(vo + i) * 3] = v3.x; dst[(vo + i) * 3 + 1] = v3.y; dst[(vo + i) * 3 + 2] = v3.z; }
              else if (k === 'normal') { v3.fromBufferAttribute(a, i).applyMatrix3(nm).normalize(); dst[(vo + i) * 3] = v3.x; dst[(vo + i) * 3 + 1] = v3.y; dst[(vo + i) * 3 + 2] = v3.z; }
              else for (let c = 0; c < sz; c++) dst[(vo + i) * sz + c] = a.getComponent ? a.getComponent(i, c) : a.array[i * sz + c];
            }
          }
          const src = g.index ? g.index.array : null, cnt = src ? src.length : n;
          for (let i = 0; i < cnt; i += 3) {
            const a = src ? src[i] : i, b = src ? src[i + 1] : i + 1, c = src ? src[i + 2] : i + 2;
            idx[io + i] = vo + a; idx[io + i + 1] = vo + (flip ? c : b); idx[io + i + 2] = vo + (flip ? b : c);
          }
          vo += n; io += cnt;
        });
        for (const k in arrs) out.setAttribute(k, new THREE.BufferAttribute(arrs[k], g0.attributes[k].itemSize));
        out.setIndex(new THREE.BufferAttribute(idx, 1));
        const o0 = list[0], mesh = new THREE.Mesh(out, o0.material);
        mesh.castShadow = o0.castShadow; mesh.receiveShadow = o0.receiveShadow; mesh.renderOrder = o0.renderOrder; mesh.frustumCulled = o0.frustumCulled;
        mesh.userData = { batch: true, wide: true, room: R.userData.room };
        C.add(mesh);
        // A piece joined before (one per look per cabinet) goes: it is in the new one; an original stays for walking into.
        list.forEach(o => { if (o.userData.batch) { o.visible = false; o.userData.batchGone = true; } else o.layers.set(1); });
        joined += list.length; made++;
      });
    }
  });
  return { joined, made };
}
// Takes the joined pieces out again and draws the originals (the 3D view picks and moves single parts).
// The app's Walk: joined once per build of the room (the lists of what hides until opened are made again).
function walkBatchView(v) {
  if (!v || !v.root || WALK.noBatch) return;
  try { WALK.batch = walkBatch(v.root); } catch (e) { WALK.batch = { err: String(e && e.message || e) }; }
  WALK.hwFirst = null; v.hwc = null;
}
function walkUnbatch(root) {
  const gone = [];
  root.traverse(o => { if (o.userData.batch) gone.push(o); else if (o.isMesh && o.layers.mask === 2) o.layers.set(0); });
  gone.forEach(o => { o.parent.remove(o); o.geometry.dispose(); });
}

function walkHwShow() { (WALK.hw || []).forEach(o => { o.visible = true; }); WALK.hw = null; WALK.hwFirst = null; }

// Keys while walking go to the walk only (so W does not start drawing walls and F does not change the view).
window.addEventListener('keydown', e => {
  if (!WALK.on) return;
  const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  e.stopImmediatePropagation(); e.preventDefault();
  // 0.64.652: H or ? opens and closes How to walk; Esc closes it; walking keys close it and walk.
  if ((e.code === 'KeyH' || e.key === '?') && !e.repeat) { walkHelp(); return; }
  if (e.key === 'Escape' && walkHelpOpen()) { walkHelp(false); return; }
  if (walkHelpOpen() && /^(Key[WASDQE]|Arrow)/.test(e.code)) walkHelp(false);
  if (e.key === 'Escape') {
    // Esc leaves full screen first (the browser may already have done it with this same press).
    if (walkIsFull()) { walkFull(false); return; }
    if (performance.now() - (WALK.fullLeft || 0) < 400) return;
    walkStop(); return;
  }
  if (e.code === 'KeyF' && !e.repeat) { walkFull(!walkIsFull()); return; }
  if (e.code === 'KeyC') { if (!e.repeat) walkCrouch(); return; }
  // 0.64.712: R, back to the start (Reset lighting's R went in 0.64.707).
  if (e.code === 'KeyR') { if (!e.repeat) { if (walkHelpOpen()) walkHelp(false); walkHome(); } return; }
  // 0.64.125: the rest of the Walk bar's buttons by key (the same as clicking them); [ and ] move the time of day.
  if ((e.code === 'KeyN' || e.code === 'KeyP') && !e.repeat && walkRoomList().length > 1) { walkStepRoom(e.code === 'KeyN' ? 1 : -1); return; }
  if (/^Digit[1-9]$/.test(e.code) && !e.repeat) { const b = WALK.ui && WALK.ui.querySelectorAll('[data-lg],[data-gh]')[+e.code.slice(5) - 1]; if (b) b.click(); return; }
  const btn = { KeyL: 'lights' }[e.code];
  if (btn) { if (!e.repeat) { const b = WALK.ui && WALK.ui.querySelector(`[data-walk=${btn}]`); if (b) b.click(); } return; }
  if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
    const r = WALK.ui && WALK.ui.querySelector('.walksun input');
    if (r) { const h = Math.max(+r.min, Math.min(+r.max, +r.value + (e.code === 'BracketLeft' ? -0.5 : 0.5))); r.value = h; walkSunSet(WALK.v, h); walkNote('Time of day ' + sunLabel(h)); }
    return;
  }
  WALK.keys[e.code] = true; walkLoop();
}, true);
window.addEventListener('keyup', e => { if (WALK.on) { delete WALK.keys[e.code]; } }, true);
window.addEventListener('blur', () => { WALK.keys = {}; WALK.stick = null; });

/* ---------- Full screen with the mouse locked ---------- */
// 0.64.636 (Ayden 2026-12-21: "the fullscreen doesnt actually use the fullscreen on ipad"): iPad Safari goes full screen
// through the webkit- names only (webkitRequestFullscreen, webkitFullscreenElement, webkitfullscreenchange), so the view
// went full screen but Walk never saw it: the 'full' look and the resize never came and the 3D stayed its old size in a
// black screen. Every full screen check now goes through walkFsEl() (either name), both change events are heard, and a
// device that can't go full screen at all (iPhone Safari, or a page that may not) fills the whole browser window
// instead (WALK.cssFull, class walk-fill on the view), with the same button to come back, since a finger has no Esc.
function walkFsEl() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
function walkIsFull() { return !!WALK.on && !!WALK.v && (walkFsEl() === WALK.v.host.parentElement || !!WALK.cssFull || document.pointerLockElement === WALK.v.renderer.domElement); }
function walkFill(on) {
  const v = WALK.v; if (!v) return;
  const card = v.host.parentElement;
  WALK.cssFull = !!on;
  card.classList.toggle('walk-fill', !!on);
  if (WALK.ui) WALK.ui.classList.toggle('full', !!on || walkFsEl() === card);
  if (!on) WALK.fullLeft = performance.now();
  v.resize();
}
function walkFull(on) {
  const v = WALK.v; if (!v) return;
  const card = v.host.parentElement, el = v.renderer.domElement;
  if (on) {
    if (!WALK.on) return;
    WALK.noLock = false; WALK.lockFails = 0;   // 0.64.48: every Full screen press tries the lock afresh
    // 0.64.48: the mouse lock is asked for FIRST. Going full screen uses up the click, so a lock asked for after it
    // was always refused ("a user gesture is required") and the mouse only locked on the next click.
    walkLock();
    const ask = card.requestFullscreen || card.webkitRequestFullscreen;
    let p = null; try { p = ask ? ask.call(card) : null; } catch (_) { p = null; }
    if (!ask) { walkFill(true); return; }
    if (p && p.catch) p.catch(() => { if (WALK.on && !walkFsEl()) walkFill(true); });
    // Older iPads answer with no promise: whether it worked shows a moment later.
    setTimeout(() => { if (WALK.on && !walkFsEl() && !WALK.cssFull && document.pointerLockElement !== el) walkFill(true); }, 700);
  } else {
    if (WALK.cssFull) walkFill(false);
    if (document.pointerLockElement === el) try { document.exitPointerLock(); } catch (_) {}
    if (walkFsEl() === card) try { const out = document.exitFullscreen || document.webkitExitFullscreen; const q = out && out.call(document); if (q && q.catch) q.catch(() => {}); } catch (_) {}
  }
}
function walkLock() {
  const el = WALK.v && WALK.v.renderer.domElement; if (!el || !el.requestPointerLock) return;
  if (matchMedia('(pointer: coarse)').matches) return;   // a finger looks by dragging, full screen or not
  if (WALK.noLock) return;
  try { const p = el.requestPointerLock(); if (p && p.catch) p.catch(walkLockRefused); } catch (_) { walkLockRefused(); }
}
// 0.64.48 (Ayden 2026-11-30: "whenever i go into walk and fullscreen it doesnt lock my mouse"): one refused lock used to
// turn the lock off until the page was reloaded. Chrome refuses a lock asked for within about a second of Esc leaving
// one (and when the window isn't focused yet), so going back into full screen soon after left the mouse loose for good.
// Now a refusal only counts for this full screen: a click asks again, and only after 3 refusals in a row (a page that
// may never lock, like a sandboxed one) does it settle on drag-to-look. Each Full screen press starts the count over.
function walkLockRefused() {
  // The browser may say no twice for one ask (the pointerlockerror event and the refused promise).
  const now = performance.now(); if (now - (WALK.lockFailT || 0) < 250) return; WALK.lockFailT = now;
  WALK.lockFails = (WALK.lockFails || 0) + 1;
  if (WALK.lockFails >= 3) { walkNoLock(); return; }
  if (WALK.on) walkNote('Click to lock the mouse and look around · Esc leaves full screen');
}
// 0.64.28 (Ayden 2026-11-27: the shared link "freezes" and full screen doesn't work on the PC): a page that may not
// lock the mouse (the website's walk page is sandboxed, some browsers ask first) keeps full screen and looks by
// dragging, instead of each click asking for the lock again and the view never turning.
function walkNoLock() {
  if (WALK.noLock) return; WALK.noLock = true;
  if (WALK.on) walkNote('Drag to look · W A S D to walk · Esc leaves full screen');
}
document.addEventListener('pointerlockerror', () => { if (WALK.on) walkLockRefused(); });
// Leaving one leaves the other: the browser's own Esc may only drop the mouse lock or only the full screen.
document.addEventListener('pointerlockchange', () => {
  if (!WALK.v) return;
  const locked = document.pointerLockElement === WALK.v.renderer.domElement;
  if (WALK.ui) WALK.ui.classList.toggle('locked', locked);
  if (locked) WALK.lockFails = 0;
  if (!locked) { WALK.fullLeft = performance.now(); WALK.keys = {}; if (walkFsEl() === WALK.v.host.parentElement) walkFull(false); }
  else walkNote('Move the mouse to look · click to open · Esc leaves full screen');
});
function walkFsChange() {
  if (!WALK.v) return;
  const full = walkFsEl() === WALK.v.host.parentElement;
  if (full && WALK.cssFull) walkFill(false);   // the real full screen came after all
  if (WALK.ui) WALK.ui.classList.toggle('full', full || !!WALK.cssFull);
  if (!full) { WALK.fullLeft = performance.now(); if (document.pointerLockElement === WALK.v.renderer.domElement) try { document.exitPointerLock(); } catch (_) {} }
  WALK.v.resize();
  // iPad Safari lays the full screen view out a moment after the event: size it again once it has.
  setTimeout(() => { if (WALK.v) WALK.v.resize(); }, 250);
}
document.addEventListener('fullscreenchange', walkFsChange);
document.addEventListener('webkitfullscreenchange', walkFsChange);
// A short note at the top that fades out.
function walkNote(t) {
  const h = WALK.ui && WALK.ui.querySelector('.walkhint'); if (!h) return;
  h.textContent = t; h.classList.remove('gone'); clearTimeout(WALK.hintT);
  WALK.hintT = setTimeout(() => h.classList.add('gone'), 4000);
}

/* ---------- How to walk (0.64.652) ----------
   Ayden 2026-12-22 ("for the walk file i want it to be easier to operate ... its not clear what buttons do what or whats
   going on, how to move, what ghost options are, what keybinds do what"): one How to walk card, made from the Walk bar
   as it is right now, so it always lists exactly the buttons on screen (app, walk file, designer file, phone): how to
   move and look, then every button with its key and what it does in plain words, light switches and the job's
   options (ghost options) included. Help (H or ?) on the bar opens it; it shows by itself when a walk file opens and
   the first time Walk is used in the app. Starting to move (a walk key, a click or tap on the 3D, the stick) or Got it
   closes it, so it never stands in the way. Kept in this file because the walk file copies it in as it is. */
// A walk file (clients): the short Walk bar.
function walkLean() { return typeof WXP === 'object'; }
// 0.64.709 (Ayden 2026-12-25: "remove options on performance and phone for lighting changes and things related to
// that"): the Phone and Best performance walk files (WXP.noLight, walkexport.js) open on the light set in the app and
// keep it: no Time of day, no Lights off, and a click on a light does nothing. The Computer file keeps them.
function walkNoLight() { return typeof WXP === 'object' && !!WXP.noLight; }
function walkHelpRows(coarse) {
  const bar = WALK.ui && WALK.ui.querySelector('.walkbar'); if (!bar) return [];
  const has = sel => { const e = (WALK.ui || bar).querySelector(sel); return !!(e && e.getClientRects().length); };
  const key = k => coarse ? '' : k;
  const rows = [];
  const add = (sel, ic, name, k, what) => { if (has(sel)) rows.push({ ic, name, k: key(k), what }); };
  add('[data-walk=full]', 'expand', 'Full screen', 'F', coarse ? 'Fills the screen. Tap again to come back.' : 'Fills the screen; the mouse then looks without dragging. Esc comes back.');
  add('.walksun', 'sun', 'Time of day', '[ ]', 'Morning, afternoon or evening light.');
  add('.walklight', 'bulb', 'Light', '', 'Daylight and lamps together, lamps only, window light only, or everything off.');
  add('[data-walk=lights]', 'bulb', WALK.dark ? 'Lights on' : 'Lights off', 'L', "The room's lights off or on.");
  const lg = [...bar.querySelectorAll('[data-lg]')], gh = [...bar.querySelectorAll('[data-gh]')];
  if (lg.length) rows.push({ ic: 'bulb', name: 'Light switches', k: key(lg.length > 1 ? '1-' + Math.min(9, lg.length) : '1'), what: 'Like the switches on the wall: each one turns its own lights on or off (' + lg.map(b => b.textContent.replace(/\d+$/, '').trim()).join(', ') + ').' });
  if (gh.length) { const n0 = lg.length + 1, n1 = Math.min(9, lg.length + gh.length); rows.push({ ic: 'eye', name: 'Options', k: key(n0 > 9 ? '' : n0 === n1 ? String(n0) : n0 + '-' + n1), what: 'Choices to compare (' + gh.map(b => b.textContent.replace(/\d+$/, '').trim()).join(', ') + '). Each shows or hides one; blue is showing.' }); }
  add('[data-walk=crouch]', 'down', 'Crouch', 'C', 'Look into the base cabinets. Again to stand up.');
  add('.walkroom', 'home', 'Rooms', 'P N', 'Go to another room.');
  add('[data-wxd=photo]', 'camera', 'Photo', '', 'A photo-quality picture of this view (takes a minute or two).');
  add('[data-wxd=blender]', 'cube', 'Blender', '', 'Opens this view in Blender for a photo.');
  add('[data-walk=stop]', 'close', 'Stop walking', 'Esc', 'Back to the normal 3D view.');
  if (!walkLean()) rows.push({ ic: 'hint', name: 'Help', k: key('H'), what: 'Opens this card again.' });
  return rows;
}
function walkHelpHTML() {
  const coarse = matchMedia('(pointer: coarse)').matches, e = walkEsc;
  const kb = k => k ? `<kbd>${e(k)}</kbd>` : '';
  const move = coarse ? [
    ['walk', 'Walk', 'Push the stick, or tap the floor.'],
    ['expand', 'Look around', 'Drag one finger.'],
    ['home', 'Back to the start', 'Tap Back to the start below.'],
    walkNoLight() ? ['door', 'Doors and drawers', 'Tap to open.'] : ['door', 'Doors, drawers, lights', 'Tap to open or switch.'],
  ] : [
    ['walk', 'Walk', `${kb('W')}${kb('A')}${kb('S')}${kb('D')} or arrows, or click the floor. ${kb('Shift')} faster`],
    ['expand', 'Look around', 'Drag with the mouse.'],
    ['home', 'Back to the start', `${kb('R')}`],
    walkNoLight() ? ['door', 'Doors and drawers', 'Click to open.'] : ['door', 'Doors, drawers, lights', 'Click to open or switch.'],
  ];
  const rows = walkHelpRows(coarse);
  return `<div class="walkhelp-card" role="dialog" aria-label="How to walk"><div class="walkhelp-head"><b>How to walk</b><button class="btn sm" data-wh="x" title="Close (H)">${icon('close')}</button></div>`
    + `<div class="walkhelp-sec">Moving</div>`
    + move.map(([ic, t, d]) => `<div class="walkhelp-row">${icon(ic)}<b>${e(t)}</b><span>${d.replace(/<(?!\/?kbd>)/g, '&lt;')}</span></div>`).join('')
    + `<div class="walkhelp-sec">The buttons at the top</div>`
    + rows.map(r => `<div class="walkhelp-row">${icon(r.ic)}<b>${e(r.name)}${kb(r.k)}</b><span>${e(r.what)}</span></div>`).join('')
    + `<div class="walkhelp-foot" style="gap:8px;flex-wrap:wrap"><button class="btn" data-wh="home" title="Back to where the walk started${coarse ? '' : ' (R)'}">${icon('home')}Back to the start</button><button class="btn primary" data-wh="go">${icon('walk')}Got it, start walking</button></div></div>`;
}
function walkHelpOpen() { return !!(WALK.ui && WALK.ui.querySelector('.walkhelp')); }
function walkHelp(on) {
  const box = WALK.ui; if (!box) return;
  if (on === undefined) on = !walkHelpOpen();
  const was = box.querySelector('.walkhelp'); if (was) was.remove();
  const hb = box.querySelector('[data-walk=help]'); if (hb) hb.setAttribute('aria-pressed', String(!!on));
  if (!on) return;
  // The mouse lock hides the pointer: let it go so the card can be read and clicked.
  if (WALK.v && document.pointerLockElement === WALK.v.renderer.domElement) try { document.exitPointerLock(); } catch (_) {}
  const el = document.createElement('div'); el.className = 'walkhelp'; el.innerHTML = walkHelpHTML();
  ['pointerdown', 'wheel', 'touchstart'].forEach(k => el.addEventListener(k, ev => ev.stopPropagation(), { passive: true }));
  el.addEventListener('click', ev => { ev.stopPropagation(); const b = ev.target.closest('[data-wh]'); if (!b) return; walkHelp(false); if (b.dataset.wh === 'home') walkHome(); });
  box.appendChild(el);
  // Under the Walk bar, however many rows it has.
  const bar = box.querySelector('.walkbar');
  if (bar) el.style.paddingTop = Math.max(12, Math.round(bar.getBoundingClientRect().bottom - box.getBoundingClientRect().top + 10)) + 'px';
}
// Shown by itself once: every time a walk file opens (a client), the first time ever in the app.
function walkHelpFirst() {
  if (!WALK.on || !WALK.ui) return;
  const file = typeof WXP === 'object';
  if (file) { if (WXP.helpSeen) return; WXP.helpSeen = true; }
  else { try { if (localStorage.getItem('cdWalkHelp')) return; localStorage.setItem('cdWalkHelp', '1'); } catch (_) { return; } }
  walkHelp(true);
}

/* ---------- Looking, clicking and the touch stick ---------- */
function walkUI(v, on) {
  const el = v.renderer.domElement;
  if (!on) {
    if (WALK.ui) WALK.ui.remove(); WALK.ui = null;
    if (WALK.off) WALK.off(); WALK.off = null;
    clearTimeout(WALK.hintT); return;
  }
  const coarse = matchMedia('(pointer: coarse)').matches;
  // 0.64.665 (Ayden 2026-12-22: "for the walk file, way to many options for them ... we need to reduce the amount of
  // options, like closed room or some other stuff"): a walk file (WXP, walkexport.js) is for clients, so its bar keeps
  // only Help, Full screen, Time of day, Lights off, Options, Crouch and the rooms. The light switch row stays in the
  // app's Walk only (a click on a light still turns it on or off).
  // 0.64.707 (Ayden 2026-12-25: "lets get rid of a lot of the walk options"): the app's Walk has the same short bar.
  // Baked light, Only through windows (still in the Lights tab), Close open sides and Reset lighting are gone, with
  // their keys K, O, B and R.
  const box = document.createElement('div'); box.className = 'walkui';
  // 0.64.26: on a phone or tablet that allows it (Android, iPad), Full screen hides the browser's own bars; 0.64.636: one
  // that doesn't (iPhone) fills the whole browser window instead, so every device gets the button.
  const fullOk = true;
  box.innerHTML = `<div class="walkbar"><span class="walkhint">${coarse ? 'Stick or tap the floor to walk · drag to look · tap a cabinet to open it · tap the i button for help' : 'W A S D, arrows or click the floor to walk · drag to look · click a cabinet to open it · R back to the start · H for help'}</span>`
    // 0.64.652: How to walk (H): how to move and what every button here does.
    + `<button class="btn sm" data-walk="help" aria-pressed="false" title="How to walk: moving, and what each button does (H)">${icon('hint')}${wkLabel('Help', 'help')}</button>`
    + (fullOk ? `<button class="btn sm" data-walk="full" title="${coarse ? 'Fill the screen' : 'Fill the screen and look by moving the mouse (F). Esc comes back.'}">${icon('expand')}${wkLabel('Full screen', 'full')}</button>` : '')
    // 0.63.31 (Ayden 2026-11-24): the time of day and the room's lights, right in the Walk bar, to set before full screen.
    + (v.real && typeof SUN === 'object' && !walkNoLight() ? `<label class="walksun" title="Time of day ([ earlier, ] later)">${coarse ? icon('sun') : `<span class="wkl">${icon('sun')}<kbd class="wkk">[ ]</kbd></span>`}<input type="range" min="5" max="22" step="0.25" value="${SUN.hour}" aria-label="Time of day"><span class="wst">${sunLabel(SUN.hour)}</span></label>` : '')
    + (walkNoLight() ? '' : `<button class="btn sm walklights" data-walk="lights" aria-pressed="false" title="Turn the room's ceiling lights and LED strips off or on"></button>`)
    + `<span class="walkgrps"></span>`
    + (coarse ? '' : `<button class="btn sm" data-walk="crouch" aria-pressed="false" title="Crouch down to look into the base cabinets (C). C again stands up."></button>`)
    // 0.64.162 (Ayden 2026-12-01: "people need a way of going to the next room in walks"): the room you are in, with
    // the previous and next rooms either side, right in the Walk bar (N and P), in the app and in the Walk file.
    + walkRoomPick()
    + `<button class="btn sm" data-walk="stop" title="Stop walking (Esc)">${icon('close')}${wkLabel('Stop walking', 'stop')}</button></div><div class="walkdot"></div>`
    + (coarse ? '<div class="walkstick"><i></i></div><button class="btn walkcrouch" data-walk="crouch" aria-pressed="false" title="Crouch down to look into the base cabinets; tap again to stand up"></button>' : '');
  v.host.parentElement.appendChild(box); WALK.ui = box;
  WALK.hintT = setTimeout(() => { const h = box.querySelector('.walkhint'); if (h) h.classList.add('gone'); }, 6000);
  box.querySelector('[data-walk=stop]').addEventListener('click', e => { e.stopPropagation(); walkStop(); });
  box.querySelector('[data-walk=help]').addEventListener('click', e => { e.stopPropagation(); e.currentTarget.blur(); walkHelp(); });
  const fb = box.querySelector('[data-walk=full]'); if (fb) fb.addEventListener('click', e => { e.stopPropagation(); fb.blur(); walkFull(!walkIsFull()); });
  const sr = box.querySelector('.walksun input');
  if (sr) sr.addEventListener('input', e => { e.stopPropagation(); walkSunSet(v, +sr.value); });
  box.addEventListener('click', e => {
    const g = e.target.closest && e.target.closest('[data-gh]'); if (g) { e.stopPropagation(); g.blur(); walkGplToggle(v, g.dataset.gh); return; }
    const b = e.target.closest && e.target.closest('[data-lg]'); if (!b) return; e.stopPropagation(); b.blur(); walkLgToggle(v, b.dataset.lg);
  });
  walkBarBtns();
  const rp = box.querySelector('.walkroom select');
  if (rp) {
    ['pointerdown', 'keydown'].forEach(k => rp.addEventListener(k, e => e.stopPropagation()));
    rp.addEventListener('change', e => { e.stopPropagation(); rp.blur(); walkJumpRoom(rp.value); });
    box.querySelectorAll('[data-walk=prev],[data-walk=next]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); b.blur(); walkStepRoom(b.dataset.walk === 'next' ? 1 : -1); }));
  }
  const cb = box.querySelector('[data-walk=crouch]');
  if (cb) { walkCrouchBtn(); cb.addEventListener('pointerdown', e => e.stopPropagation()); cb.addEventListener('click', e => { e.stopPropagation(); cb.blur(); walkCrouch(); }); }
  const lb = box.querySelector('[data-walk=lights]');
  if (lb) { walkLightsBtn(); lb.addEventListener('click', e => { e.stopPropagation(); lb.blur(); WALK.dark = !WALK.dark; walkLights(v); walkLightsBtn(); v.requestRender(); }); }

  // Dragging looks; a short tap or click on a cabinet opens or closes it.
  const drags = new Map();
  const locked = () => document.pointerLockElement === el;
  const down = e => {
    if (e.target !== el) return;
    if (walkHelpOpen()) walkHelp(false);   // 0.64.652: starting to look or walk puts How to walk away
    // Mouse locked: a click opens what is under the dot in the middle.
    if (locked()) { if (e.button === 0) { const r = el.getBoundingClientRect(); walkTap(v, r.left + r.width / 2, r.top + r.height / 2); } return; }
    // In full screen without the lock (it was refused or lost), a click locks it again.
    if (walkFsEl() === v.host.parentElement && e.pointerType === 'mouse' && !WALK.noLock) { walkLock(); return; }
    drags.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), touch: e.pointerType === 'touch' });
    // 0.64.26: two fingers on the screen pinch (no tap, no look); a new touch stops a walk to a tapped spot.
    if (drags.size > 1) { drags.forEach(d => { d.multi = true; }); WALK.pinchD = 0; }
    if (e.pointerType === 'touch') WALK.goal = null;
    try { el.setPointerCapture(e.pointerId); } catch (_) {}
  };
  const move = e => {
    // Mouse locked: moving the mouse turns your head (right looks right, up looks up), no button needed.
    if (locked()) {
      const k = 0.0022, mx = e.movementX || 0, my = e.movementY || 0; if (!mx && !my) return;
      WALK.yaw -= mx * k; WALK.pitch = Math.max(-1.35, Math.min(1.35, WALK.pitch - my * k));
      walkCam(v); v.requestRender(true); return;
    }
    const d = drags.get(e.pointerId); if (!d) return;
    // 0.64.26: pinch apart to step forward, together to step back (like zooming in on a photo), against walls as walking.
    if (drags.size > 1) {
      d.x = e.clientX; d.y = e.clientY;
      const [a, b] = [...drags.values()], dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (WALK.pinchD) {
        const step = (dist - WALK.pinchD) * 0.35, fx = -Math.sin(WALK.yaw), fz = -Math.cos(WALK.yaw);
        if (Math.abs(step) > 0.01) { walkMove(fx * step, fz * step); walkDoorways(v); walkCam(v); v.requestRender(true); }
      }
      WALK.pinchD = dist; return;
    }
    const k = e.pointerType === 'touch' ? 0.006 : 0.0045;
    // Grab the view and pull it, like the normal 3D view and street view photos.
    WALK.yaw += (e.clientX - d.x) * k; WALK.pitch = Math.max(-1.3, Math.min(1.3, WALK.pitch + (e.clientY - d.y) * k));
    d.x = e.clientX; d.y = e.clientY; walkCam(v); v.requestRender(true);
  };
  const up = e => {
    const d = drags.get(e.pointerId); if (!d) return; drags.delete(e.pointerId);
    if (drags.size < 2) WALK.pinchD = 0;
    // A finger lifted after a pinch is no tap; a finger that moved less than a fidget is (touch screens wobble more).
    if (!d.multi && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < (d.touch ? 10 : 6) && performance.now() - d.t < 500 && e.button === 0) walkTap(v, e.clientX, e.clientY, d.touch, true);
  };
  const cancel = e => { drags.delete(e.pointerId); if (drags.size < 2) WALK.pinchD = 0; };
  el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', cancel);
  WALK.off = () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', cancel); };

  // The touch stick: push it the way you want to walk.
  const st = box.querySelector('.walkstick');
  if (st) {
    const knob = st.querySelector('i'); let id = null;
    const set = e => {
      const r = st.getBoundingClientRect(), R = r.width / 2;
      let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; }
      WALK.stick = { x, y }; knob.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`; walkLoop();
    };
    const end = e => { if (e.pointerId !== id) return; id = null; WALK.stick = null; knob.style.transform = ''; };
    st.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (walkHelpOpen()) walkHelp(false); id = e.pointerId; try { st.setPointerCapture(id); } catch (_) {} set(e); });
    st.addEventListener('pointermove', e => { if (e.pointerId === id) set(e); });
    st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
  }
}

// Time of day from the Walk bar: the app's own slider (sunSet: saved, shadows fitted) or, in a walk file, just the sun.
// 0.64.467 (Ayden 2026-12-16: "adjusting time is very bad on the walk as well ... can it be more gradual at all?"): in
// Walk the slider (and [ ]) sets where the time is going (WALK.sunTo) and each frame moves the time a step toward it
// (walkSunEase), so day turns to night gradually however fast the slider is dragged. A step only sets light strengths
// and the sun's place (realLight): no rebuild, no new look (the sun keeps casting at night and the light count stays
// the same), the room is not measured again, the frame is a camera-only one (no look check, no light rig check), and
// the sun's shadow (about 1,000 draws on Covered Bridge) is drawn every third step and at the end, not every step.
function walkSunSet(v, h) {
  if (WALK.on && v.walk && v.sun) { WALK.sunTo = h; if (!WALK.sunRaf) WALK.sunRaf = requestAnimationFrame(() => walkSunEase(v)); }
  else if (typeof sunSet === 'function') sunSet(h); else { SUN.hour = h; if (v.fitShadow) v.fitShadow(); v.requestRender(); }
  const l = WALK.ui && WALK.ui.querySelector('.walksun .wst'); if (l) l.textContent = sunLabel(h);
  // The other time sliders on the page follow (the one beside Realistic, the walk file's bar).
  ['sunhour', 'wxsun'].forEach(id => { const r = document.getElementById(id); if (r && +r.value !== h) r.value = h; });
  const wl = document.getElementById('wxsunl'); if (wl) wl.textContent = sunLabel(h);
}
// Lights off (WALK.dark): every room lamp goes to 0, glowing bulbs and discs turn plain, LED washes hide. Window light
// and the sun stay. Only the Walk's look: nothing in the job changes, and it is undone when the walk stops.
// Lamps keep their place in the scene (intensity 0, not hidden), so no shader has to be built again.
const WALK_OFF = {};
// 0.64.464: light switches (lights.js): a lamp or glow on a switch that is off (WALK.lgOff['<room id>:<switch id>'],
// userData.lg on it or a group above it) goes off the same way, Lights off or not. u.lgOff tells realLight to leave it at 0.
function walkLgKey(o) { for (let p = o; p; p = p.parent) if (p.userData && p.userData.lg) return p.userData.lg; return null; }
// 0.64.477: and a joined room's lights are off while another room is the open one, unless that room's lights were
// turned on from the others (WALK.lgAway, lights.js lightAwaySync).
// 0.64.708 (Ayden 2026-12-25, Argyle at night: the kitchen seen from the laundry doorway was dark, its floor and island
// top brown, and bright once he stepped in): not while walking. Walk already turns off the lights of every room you
// can't see (walkCullRooms, 0.64.522: the light from other rooms of 0.64.477 stays gone), so a room you can see into
// through an open way shows its lights as its own switches have them: the same through the door as inside it. The 3D
// view (not walking) keeps the 0.64.477 rule.
function walkLgIsOff(o) {
  const k = walkLgKey(o); if (!k) return false;
  if (WALK.lgOff && WALK.lgOff[k]) return true;
  const rid = k.slice(0, k.indexOf(':'));
  return !!(WALK.lgAway && WALK.lgAway[rid] && typeof S === 'object' && S && rid !== S.roomId && !WALK.on);
}
function walkLgAny() { return (!!WALK.lgOff && Object.keys(WALK.lgOff).some(k => WALK.lgOff[k])) || walkLgAwayAny(); }
// Some room in the scene other than the open one is dark from here (its lamps carry its room id in their lg tag).
function walkLgAwayAny() { return !!WALK.lgAway && typeof S === 'object' && !!S && Object.keys(WALK.lgAway).some(r => WALK.lgAway[r] && r !== S.roomId); }
// Into another room of the house (a joined doorway, the stairs): its lights come on, the room left goes dark. No rebuild.
function walkLgRoom(v) { if (v) { walkLights(v); v.requestRender(); } if (typeof walkGroupBtns === 'function') walkGroupBtns(); }
function walkLights(v, force) {
  const dark0 = force === undefined ? !!WALK.dark : force;
  const inLights = o => { for (let p = o; p; p = p.parent) if (p.userData.layer === 'lights') return true; return false; };
  // 0.64.522: while walking, the rooms out of sight are worked out first (walkSeenRooms): their lights are off for now.
  const plan = WALK.on && WALK.v === v;
  if (plan) walkCullRooms(v);
  v.root.traverse(o => {
    const u = o.userData, sw = walkLgIsOff(o) || !!u.walkCull, dark = dark0 || sw;
    // 0.64.477: and every lamp on a switch (the wall lights' spot lights were left on by Lights off and their switch).
    if ((o.isPointLight && !u.winBounce) || (o.isLight && (u.puck || (!o.isAmbientLight && !o.isHemisphereLight && !o.isDirectionalLight && walkLgKey(o))))) { if (u.lit0 === undefined) u.lit0 = o.intensity; o.intensity = dark ? 0 : u.lit0; if (sw) u.lgOff = true; else delete u.lgOff; return; }
    // 0.64.522: any other light of a room out of sight (a window's daylight in it) is off too while it can't be seen;
    // Lights off leaves those as they are. u.lgOff keeps realLight (the time of day) from turning it back on.
    if (o.isLight && !o.isAmbientLight && !o.isHemisphereLight && (u.walkCull || u.cull0 !== undefined)) {
      if (u.walkCull) { if (u.cull0 === undefined) u.cull0 = o.intensity; o.intensity = 0; u.lgOff = true; }
      else { o.intensity = u.cull0; delete u.cull0; delete u.lgOff; }
      return;
    }
    if (!o.isMesh || !inLights(o)) return;
    const m = u.litMat || o.material; if (!m || Array.isArray(m) || m.colorWrite === false) return;
    // 0.64.502: a lit lampshade or diffuser (lights.js modelShades3) goes back to its own unlit look, not the plain grey.
    if (u.shadeGlow) {
      if (dark) { if (!u.litMat) { u.litMat = m; o.material = WALK_OFF[m.uuid] || (WALK_OFF[m.uuid] = Object.assign(m.clone(), { emissiveIntensity: 0 })); } }
      else if (u.litMat) { o.material = u.litMat; delete u.litMat; }
      return;
    }
    if (m.blending === THREE.AdditiveBlending) { o.visible = !dark; return; }
    if (m.isMeshBasicMaterial && m.toneMapped === false) {
      if (dark) { u.litMat = m; o.material = WALK_OFF.m || (WALK_OFF.m = new THREE.MeshStandardMaterial({ color: 0xe8e6e1, roughness: 0.6 })); }
      else if (u.litMat) { o.material = u.litMat; delete u.litMat; }
    }
  });
  WALK.darkOn = dark0;
  if (plan) walkShadowPlan(v);
  // 0.64.635: Baked light: turned down with Lights off, baked again for a switch or a rebuilt room (walkbake.js).
  if (plan && typeof bakeSync === 'function') bakeSync(v, dark0);
}
/* ---------- Lights of rooms you can't see cost nothing (0.64.522) ----------
   Ayden 2026-12-17 ("in the joined room the walk can get a bit slow especially when you went into the other rooms and
   turned on their lights then tried to open doors or drawers"; "if its on can we have it just not load when they arent in
   that room or the room cant actually be seen in anyway"; "the pantry through the walkthrough can be seen when the door is
   open so if i have the lights on its shows but when the door is closed its off"). A lit lamp costs every frame (each
   part of the scene adds up its light) and every shadow redraw (each opening redraws the shadow pictures of every lit
   lamp that casts one, a point lamp six times): a lamp in a room behind a shut door gave nothing you could see.
   A room can be seen from the one you stand in when a way into it is open to the eye: a doorway with no door, a door
   open (or opening, or not quite shut yet), a door with glass, and the stairs; on from there through more open ways, as
   far as Walk shows rooms (4 doorways). The lights of every other room are off while it can't be seen (intensity 0, its
   switches as they were), so they draw no shadow and add no light; they come back as they were the moment a door to them
   opens. Nothing is built again: the same lamps, the same looks. */
function walkSeenRooms() {
  const r = curRoom(), seen = new Set(); if (!r) return seen;
  seen.add(r.id); walkStairRooms(r).forEach(id => seen.add(id));
  const q = [{ r, d: 0 }];
  for (let i = 0; i < q.length; i++) {
    const { r: a, d } = q[i]; if (d >= 4) continue;
    (a.fixtures || []).forEach(f => {
      const p = doorLive(f, a); if (!p || seen.has(p.r.id) || !walkSightThru(f, a, p)) return;
      seen.add(p.r.id); q.push({ r: p.r, d: d + 1 });
    });
  }
  return seen;
}
// A joined doorway (f of room r, p its other half) lets the eye through: no door in it, or its door open or moving, or
// a door you can see through (French doors, glass or open panels).
function walkSightThru(f, r, p) {
  const leaf = typeof doorHasLeaf !== 'function' ? null : doorHasLeaf(f) ? { f, r } : p && doorHasLeaf(p.g) ? { f: p.g, r: p.r } : null;
  if (!leaf) return true;
  const k = doorKey(leaf.f, leaf.r);
  return (DOORS.t[k] || 0) > 0.005 || !!DOORS.goal[k] || walkLeafSees(leaf.f);
}
function walkLeafSees(f) {
  if (typeof doorType === 'function' && doorType(f) === 'french') return true;
  const pt = f && f.pnl; return !!pt && pt !== 'solid' && (typeof seeThruPt !== 'function' || seeThruPt(pt));
}
// What the plan was made for: the room you're in and the rooms seen from it. walkLoop makes it again when this changes
// (a door opened or shut, a step into the next room).
function walkPlanKey() { return S.roomId + '|' + [...walkSeenRooms()].sort().join(','); }
function walkCullRooms(v) {
  const seen = walkSeenRooms(), here = S.roomId; WALK.planKey = here + '|' + [...seen].sort().join(',');
  // A room's bounce light (its cans' light off the floor and counters, lights.js cans3) lights the whole scene, so only
  // one shows: the room you're in (else the one the house was built round, as before).
  let own = false; v.root.traverse(o => { if (o.isLight && o.userData.bounceRoom && walkRoomOf(o) === here) own = true; });
  v.root.traverse(o => {
    if (!o.isLight || o.userData.rigPad) return;
    const u = o.userData, rid = walkRoomOf(o); if (!rid) return;
    if (u.bounceRoom) { o.visible = own ? rid === here : u.bounceRoom === 'first'; return; }
    if (seen.has(rid)) delete u.walkCull; else u.walkCull = true;
  });
  walkUnseenHide(v, seen);
}
/* 0.64.536 (Ayden 2026-12-17: "find every major performance change"): what is in a room you can't see (the pantry with
   its door shut) was still drawn into every shadow picture (Covered Bridge: a third of each shadow redraw) and checked
   every frame. Its cabinets, tops, molding and lights are hidden until a way to it opens (walkSeenRooms); its walls and
   ceiling stay, so no light gets through where it couldn't before. */
function walkUnseenHide(v, seen) {
  v.root.children.forEach(g => {
    const id = g.userData.room; if (!id || g.userData.see) return;
    const hide = !seen.has(id) && id !== S.roomId;
    g.children.forEach(c => {
      const u = c.userData; if (u.wall || u.isCeil) return;
      if (hide) { if (c.visible && !u.walkUnseen) { u.walkUnseen = true; c.visible = false; } }
      else if (u.walkUnseen) { delete u.walkUnseen; c.visible = true; }
    });
  });
}
/* The shadows go with you (0.64.522). Ayden 2026-12-17 (Covered Bridge scullery: "the lighting on these cabinets looks
   weird"): a house shares out 4 can shadows and 4 lamp shadows (lights.js LAMPS3), handed out room by room as it's built,
   so a walk started in the kitchen gave all of them to the kitchen; the scullery's cans cast none (no shade under the
   top, between the doors) and its bounce light was the kitchen's, off once you left it. Every lamp that could cast a
   shadow is marked (u.shKind 'S' spot, 'P' point), and the same number of each kind casts as when the house was built
   (so every look stays as built: three.js counts them), now the lit ones in the room you're in first, then the nearest
   you can see. A lamp taking one draws its shadow picture that frame; lamps giving theirs up keep their last picture. */
function walkShadowPlan(v) {
  // 0.64.635: baked light: the lamps are out of the scene (their shadows are in the baked light).
  if (typeof BAKE === 'object' && BAKE.on && !bakeStale(v)) return;
  const first = v.root.children[0];
  if (WALK.shCapOf !== first) {
    WALK.shCapOf = first; WALK.shCap = { S: 0, P: 0 };
    v.root.traverse(o => { const k = o.isLight && o.userData.shKind; if (!k) return; if (o.userData.sh0 === undefined) o.userData.sh0 = o.castShadow; if (o.castShadow) WALK.shCap[k]++; });
  }
  const here = S.roomId, eye = v.cam.position, wp = new THREE.Vector3(), L = { S: [], P: [] };
  // Lit and in sight; the room you're in first, its wall lights before its cans (as the house hands them out), then the
  // nearest. A lamp shining all round (point) draws its shadow six times over, so only the room you're in gets those.
  v.root.traverse(o => {
    const k = o.isLight && o.userData.shKind; if (!k) return;
    const own = walkRoomOf(o) === here, ok = o.intensity > 0 && !o.userData.walkCull && (own || k !== 'P');
    L[k].push([o, ok ? (own ? 0 : 1e6) + (o.userData.shWall ? 0 : 1e5) + o.getWorldPosition(wp).distanceTo(eye) : Infinity]);
  });
  const now = [];
  ['S', 'P'].forEach(k => L[k].sort((a, b) => a[1] - b[1]).forEach(([l, d], i) => {
    const on = i < WALK.shCap[k] && d < Infinity;
    if (on && !l.castShadow) now.push(l);
    l.castShadow = on;
  }));
  if (!now.length) return;
  // Drawn this frame (walkShadowStep: shOnly keeps it from drawing all the others again too).
  WALK.shL = null; now.forEach(l => { l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; l.userData.shStale = false; });
  walkShSome(v); v.requestRender(true);
}
// Out of Walk: every light as the room was built (no rooms out of sight, its own shadows, the first bounce light).
function walkPlanOff(v) {
  if (!v || !v.root) return;
  v.root.traverse(o => {
    if (!o.isLight) return; const u = o.userData;
    if (u.bounceRoom) o.visible = u.bounceRoom === 'first';
    if (u.sh0 !== undefined) { o.castShadow = u.sh0; delete u.sh0; }
    if (u.walkCull) delete u.walkCull;
  });
  v.root.traverse(o => { if (o.userData.walkUnseen) { delete o.userData.walkUnseen; o.visible = true; } });
  WALK.shCapOf = null; WALK.planKey = null;
}
// The switches of the room you stand in, as the 3D scene has them (its lamps' lg tags), so a walk file needs no list.
function walkGroupList() {
  const v = WALK.v, out = new Map(), pre = (S && S.roomId) + ':'; if (!v || !v.root) return [];
  v.root.traverse(o => { const k = o.userData && o.userData.lg; if (k && k.startsWith(pre) && !out.has(k)) out.set(k, o.userData.lgName || 'Lights'); });
  // In the Lights tab's order: the kinds (lights.js LG_KINDS), then switches made by hand.
  const ord = ['cans', 'flush', 'pendants', 'walls', 'under', 'above', 'inside', 'toe'], at = k => { const i = ord.indexOf(k.slice(pre.length)); return i < 0 ? ord.length : i; };
  return [...out].sort((a, b) => at(a[0]) - at(b[0])).map(([k, name]) => ({ k, name, off: !!(WALK.lgOff && WALK.lgOff[k]) }));
}
function walkGroupBtns() {
  const box = WALK.ui && WALK.ui.querySelector('.walkgrps'); if (!box) return;
  const G = walkGroupList(), esc2 = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // One switch only: Lights off already does it.
  const lg = G.length > 1 && !walkLean() ? G : [], O = walkGplList(), at = i => lg.length + i, coarse = matchMedia('(pointer: coarse)').matches;
  // 0.64.652: a small label in front of each set, so a client knows the eye buttons are choices to compare.
  box.innerHTML = (lg.length ? '<span class="walkcap">Lights</span>' : '') + (lg.length ? G.map((g, i) => `<button class="btn sm walkgrp${g.off ? '' : ' on'}" data-lg="${esc2(g.k)}" aria-pressed="${!g.off}" title="${esc2(g.name)}: ${g.off ? 'off' : 'on'} (${i < 9 ? 'key ' + (i + 1) : 'click'} to switch)">${icon('bulb')}${i < 9 && !matchMedia('(pointer: coarse)').matches ? `<span class="wkl">${esc2(g.name)}<kbd class="wkk">${i + 1}</kbd></span>` : esc2(g.name)}</button>`).join('') : '')
    // 0.64.528: ghost options (ghostplans.js) shown in the drawing, each on or off for this walk; keys go on after the light switches.
    + (O.length ? '<span class="walkcap" title="Choices drawn in to compare: show or hide each one">Options</span>' : '')
    + O.map((g, i) => `<button class="btn sm walkgrp walkgh${g.off ? '' : ' on'}" data-gh="${esc2(g.k)}" aria-pressed="${!g.off}" title="Option ${esc2(g.k)}: ${g.off ? 'hidden' : 'shown'} (${at(i) < 9 ? 'key ' + (at(i) + 1) : 'click'} to switch)">${icon(g.off ? 'eyeoff' : 'eye')}${at(i) < 9 && !coarse ? `<span class="wkl">${esc2(g.k)}<kbd class="wkk">${at(i) + 1}</kbd></span>` : esc2(g.k)}</button>`).join('');
  walkGplApply(WALK.v);
}
/* 0.64.528 (Ayden 2026-12-17: "make that accessible in walk so they can walkthrough with options"): every ghost option
   shown in the drawing (ghostplans.js) is in the 3D scene in a group of its own (userData.gpl = its name). In Walk and in
   walk files each one has a button on the Walk bar (and a number key after the light switches) that shows or hides it
   for this walk only: the job is not changed. Hidden, it is not drawn and you walk through where it stands.
   Kept in this file because the walk file copies it in as it is. */
function walkGplList() {
  const v = WALK.v, out = new Set(); if (!v || !v.root) return [];
  v.root.traverse(o => { const k = o.userData && o.userData.gpl; if (k) out.add(k); });
  return [...out].map(k => ({ k, off: !!(WALK.gplOff && WALK.gplOff[k]) }));
}
// 0.64.746: which options are on when the drawing (or a walk file) opens: of two that clash, the one the drawing has on
// (ghostplans.js gplScene3 marks the others userData.gplWait). Every walk starts that way.
function walkGplSeed(v) {
  const off = {}; if (v && v.root) v.root.traverse(o => { const u = o.userData || {}; if (u.gpl && u.gplWait) off[u.gpl] = true; });
  WALK.gplOff = off;
}
// The options that can't be on with option k (they would stand in the same place): from every room's groups, both ways.
function walkGplClash(v, k) {
  const out = new Set(); if (!v || !v.root) return out;
  v.root.traverse(o => { const u = o.userData || {}; if (!u.gpl || !u.gplClash) return; const l = String(u.gplClash).split(',').map(t => t.trim()).filter(Boolean); if (u.gpl === k) l.forEach(x => out.add(x)); else if (l.includes(k)) out.add(u.gpl); });
  out.delete(k); return out;
}
// Shown or hidden as the options are on or off: an option's own group while it is on, the job's pieces it stands in for
// (userData.gplSub, ghostplans.js gplScene3) while every option they give way to (gplSubOf) is off. 3D uses it too.
function gplGroupVis(root, isOff) {
  let n = 0; if (!root) return 0;
  root.traverse(o => {
    const u = o.userData || {}; if (!u.gpl && !u.gplSub) return;
    const vis = u.gpl ? !isOff(u.gpl) : String(u.gplSubOf || u.gplSub).split(',').every(k => isOff(k.trim()));
    if (o.visible !== vis) { o.visible = vis; n++; }
  });
  return n;
}
function walkGplApply(v) {
  if (!v || !v.root) return;
  const n = gplGroupVis(v.root, k => !!(WALK.gplOff && WALK.gplOff[k]));
  if (n && WALK.on && typeof walkSolids === 'function') walkSolids(v);
  // 0.64.635: what casts the baked shadows changed: baked again.
  if (n && WALK.on && typeof bakeSync === 'function') bakeSync(v, !!WALK.darkOn);
  if (n) v.requestRender();
}
function walkGplToggle(v, k) {
  WALK.gplOff = { ...(WALK.gplOff || {}) }; const went = [];
  if (WALK.gplOff[k]) {
    delete WALK.gplOff[k];
    // 0.64.746 (Ayden 2026-12-29: "turns off other ghost when that one is on so things dont overlap").
    walkGplClash(v, k).forEach(x => { if (!WALK.gplOff[x]) { WALK.gplOff[x] = true; went.push(x); } });
  } else WALK.gplOff[k] = true;
  walkGroupBtns(); walkGplApply(v); if (typeof clearDoorLimits === 'function') clearDoorLimits();
  walkNote(k + (WALK.gplOff[k] ? ' hidden' : ' shown') + (went.length ? ' (' + went.join(', ') + ' hidden)' : ''));
}
// Flip a switch from the Walk bar: in the app the job's (saved, undo), in a walk file only for this look.
function walkLgToggle(v, k) {
  const name = (walkGroupList().find(g => g.k === k) || {}).name || 'Lights';
  if (typeof lightGroupToggle === 'function') lightGroupToggle(k);
  else { WALK.lgOff = { ...(WALK.lgOff || {}) }; if (WALK.lgOff[k]) delete WALK.lgOff[k]; else WALK.lgOff[k] = true; walkLights(v); v.requestRender(); walkGroupBtns(); }
  walkNote(name + (WALK.lgOff && WALK.lgOff[k] ? ' off' : ' on'));
}
// The Walk bar's Only through windows and Close open sides buttons show what is on.
function walkBarBtns() {
  walkGroupBtns();
}
// The room drawn again in the middle of a walk (a Walk bar setting changed): the walker stays put.
function walkRebuild(v) {
  buildRoom3D(); walkRooms(v); walkSolids(v); walkLights(v);
  // Closing a side in round where you stand would trap you: step back into the room.
  if (walkHits(WALK.x, WALK.z)) walkPlace(v);
  walkBarBtns(); walkCam(v); v.requestRender();
}
function walkLightsBtn() {
  const b = WALK.ui && WALK.ui.querySelector('[data-walk=lights]'); if (!b) return;
  b.innerHTML = `${icon('bulb')}${wkLabel(WALK.dark ? 'Lights on' : 'Lights off', 'lights')}`; b.setAttribute('aria-pressed', String(!!WALK.dark)); b.title = WALK.dark ? 'Turn the room lights on' : 'Turn the room lights off';
}

/* ---------- One front at a time (0.64.349) ----------
   Ayden 2026-12-11: "on trash cabinets when i open it i need to only open the top or bottom". A cabinet can open
   whole (Open Cabinet, O, Open all) or front by front: a tap in Walk, or right-click › Open this front in 3D, opens
   just the front that was hit, with every front linked to it (linkFronts: a false front, a bin), and another tap shuts it.
   ui.openPart[id] lists the fronts open (their keys, frontAddr in build.js); none listed = the whole cabinet.
   Kept in this file because the walk file (walkexport.js) copies it in as it is. */
// The fronts that move together with the one a mesh belongs to: the outermost moving group (a door's pivot, a
// drawer) and every moving group inside it (a bi-fold's second door). { id, keys } or null.
function frontGroupKeys(obj) {
  let top = null; for (let p = obj; p; p = p.parent) if (p.userData && p.userData.open && p.userData.open.fk && p.userData.cabId) top = p;
  if (!top) return null;
  const id = top.userData.cabId, list = (g, out = []) => { g.traverse(x => { const o = x.userData && x.userData.open; if (o && o.fk && !out.includes(o.fk)) out.push(o.fk); }); return out; };
  // all: every moving front of the cabinet (its outermost group with that cabId), so one can shut on a cabinet open whole.
  let cg = top; for (let p = top.parent; p && p.userData && p.userData.cabId === id; p = p.parent) cg = p;
  const all = list(cg);
  return { id, keys: frontPairKeys(id, list(top), all), all };
}
// 0.64.699 (Ayden 2026-12-23: "in walk mode if i open the 4 doors on a pantry and close one section it closes all 4
// doors"): with a section's doors swung open, a tap where they shut lands on the cabinet's inside (a shelf, the back),
// not on a front, and that used to open or shut the WHOLE cabinet (so did a tap through the gap between two shut
// doors). The fronts of the cabinets (open(id)) are looked for where they sit shut: the nearest one whose shut place
// the ray crosses is the front that was meant, with what moves with it (frontGroupKeys). Every front kind sits shut with its group turned back to none and slid back in (moveFront's
// rest pose). { g, id, d } (the front's outermost moving group, its cabinet, how far along the ray) or null.
function shutFrontAt(root, ray, open) {
  let best = null;
  const M = new THREE.Matrix4(), Mi = new THREE.Matrix4(), L = new THREE.Matrix4(), B = new THREE.Box3(), P = new THREE.Vector3(), lr = new THREE.Ray();
  root.updateWorldMatrix(true, true);
  const look = o => {
    if (!o.visible) return;
    const op = o.userData && o.userData.open, id = o.userData && o.userData.cabId;
    if (op && op.fk && id) {
      if (!open(id) || !o.parent) return;
      // The front's own shape, in its group's frame (riders, a bi-fold's second door, its pull all inside it).
      const box = new THREE.Box3(); Mi.copy(o.matrixWorld).invert();
      o.traverse(m => { if (!m.isMesh || m.isSprite || !m.geometry) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); B.copy(m.geometry.boundingBox).applyMatrix4(L.multiplyMatrices(Mi, m.matrixWorld)); box.union(B); });
      if (box.isEmpty()) return;
      // Where the group stands shut: no turn, slid back in (a drawer, a roll-out), up (a pull-down unit), at its base (a pocket door).
      const sp = op.kind === 'pocket' && op.base ? P.set(op.base.x, 0, op.base.z) : P.copy(o.position);
      if (op.kind === 'drawer' || op.kind === 'rollout') sp.z = 0; else if (op.kind === 'drop') sp.y = 0;
      M.multiplyMatrices(o.parent.matrixWorld, L.makeTranslation(sp.x, sp.y, sp.z));
      lr.copy(ray).applyMatrix4(Mi.copy(M).invert());
      const q = lr.intersectBox(box, new THREE.Vector3()); if (!q) return;
      const d = q.applyMatrix4(M).distanceTo(ray.origin);
      if (!best || d < best.d) best = { g: o, id, d };
      return;   // the outermost moving group stands for every group inside it
    }
    o.children.forEach(look);
  };
  look(root);
  return best;
}
// 0.64.449 (Ayden 2026-12-15: "it opens one side or the other, sometimes both as it should"): doors that share one
// opening are one pair and open and shut as one, wherever the tap lands: the doors of one section (a row of 2 doors)
// and door sections tied by Opens after (a Mozaik Pair Doors leaf, frontOrder). Drawers, trash and false fronts still go
// one at a time. keys/all are front keys (frontAddr: section:idx:type).
// 0.64.454: a roll-out behind a door starts sliding out once the door is most of the way open (t 0.6) and is all the way
// back in before the door swings past it shutting (the app's moveFront and the walk file alike).
function rollOut3(t) { return ease(Math.max(0, (t - 0.6) / 0.4)); }
// 0.64.629 (Ayden 2026-12-20: hidden spice racks in a hood bottom, "push to open ... they just slow glide down and can be
// pushed back up and lock"): how far a pull-down unit (mozMeshes part.drop, kind 'drop') is shown down at open amount t
// (0 up and locked .. 1 all the way down), inches, down = how far it travels. It takes DROP_DUR seconds (slow, the lift's
// damper). First the push: it goes up 1/8" and lets go; then it glides, gathering speed slowly and easing to a soft stop.
// Shutting runs the same way back: pushed up past shut by 1/8", where it clicks and locks, and settles.
const DROP_DUR = 1.6, DROP_PUSH = 0.125;
function dropY(t, down) {
  if (!(t > 0)) return 0;
  if (t < 0.12) return DROP_PUSH * Math.sin(Math.PI * t / 0.12);
  const s = Math.min(1, (t - 0.12) / 0.88), e = (s * s * (3 - 2 * s) + 1 - Math.pow(1 - s, 3)) / 2;
  return -e * down;
}
function frontPairKeys(id, keys, all) {
  const door = k => /:door$/.test(k), sec = k => String(k).split(':')[0];
  if (!keys.some(door) || !all) return keys;
  const ord = cabOrder(id), waits = (a, b) => !!(ord && (ord[sec(a)] || []).some(s => inSec(sec(b), s)));
  const tied = (a, b) => sec(a) === sec(b) || waits(a, b) || waits(b, a);
  const out = keys.slice();
  for (let i = 0; i < out.length; i++) if (door(out[i])) all.forEach(k => { if (door(k) && !out.includes(k) && tied(out[i], k)) out.push(k); });
  return out;
}
const frontPartOn = (id, fk) => { const p = ui.openPart && ui.openPart[id]; return !p || p.includes(fk); };
// Opens or shuts one front (keys = it and the fronts moving with it) of cabinet id.
// 0.64.357: fronts that open after others (frontOrder in build.js): opening one opens the fronts it waits on too, and
// shutting one shuts every front waiting on it.
// The cabinet's order { section: [sections it opens after] } (the walk file carries it with the cabinet, c.order).
function cabOrder(id) { const c = typeof cab === 'function' ? cab(id) : null; return !c ? null : c.order !== undefined ? c.order : typeof frontOrder === 'function' ? frontOrder(c) : null; }
const inSec = (sec, a) => sec === a || sec.startsWith(a + '.');
function frontOrderKeys(id, list, all, opening) {
  const ord = cabOrder(id); if (!ord) return list;
  const sec = k => String(k).split(':')[0], every = [...new Set([...(all || []), ...list])];
  const leaders = k => { const a = ord[sec(k)]; return a ? every.filter(x => a.some(s => inSec(sec(x), s))) : []; };
  const out = list.slice();
  if (opening) { for (let i = 0; i < out.length; i++) leaders(out[i]).forEach(x => { if (!out.includes(x)) out.push(x); }); return out; }
  let gone = true; while (gone) { gone = false; for (let i = out.length - 1; i >= 0; i--) if (leaders(out[i]).some(x => !out.includes(x))) { out.splice(i, 1); gone = true; } }
  return out;
}
// Does this front wait on others (waits), or do others wait on it (first)? For the swing in turn (frontShownT).
function frontOrderOf(id, fk) {
  const ord = cabOrder(id); if (!ord) return null;
  const sec = String(fk).split(':')[0];
  return { waits: !!ord[sec], first: Object.values(ord).some(a => a.some(s => inSec(sec, s))) };
}
function frontToggle(id, keys, all) {
  if (!keys || !keys.length) return;
  const part = ui.openPart || (ui.openPart = {});
  if (!ui.open[id]) { part[id] = frontOrderKeys(id, keys.slice(), all, true); frontToggle.keep = true; try { setOpen([id], true); } finally { frontToggle.keep = false; } return; }
  // The whole cabinet is open: this front shuts and the rest stay open.
  const p = part[id] || (all && all.length ? all : keys), shut = p.includes(keys[0]);
  const np = frontOrderKeys(id, shut ? p.filter(k => !keys.includes(k)) : [...p, ...keys.filter(k => !p.includes(k))], all, !shut);
  // The last open front shut: the cabinet closes (the list stays, so only that front swings back). 0.64.591: a roll-out
  // of its own (ro<i>:0:rollout, behind another front) never stays out with every front shut: it goes in with them.
  if (!np.length || (shut && np.every(k => /^ro\d+:0:rollout$/.test(k)))) { setOpen([id], false); return; }
  part[id] = np;
  if (typeof forgetOpen === 'function') forgetOpen(id);
  if (typeof clearOpenSolve === 'function') clearOpenSolve(); else if (typeof clearDoorLimits === 'function') clearDoorLimits();
  frontToggle.keep = true; try { setOpen([id], true); } finally { frontToggle.keep = false; }
}
// A cabinet opened whole (not by frontToggle) forgets which fronts were open on their own.
function frontPartReset(id, wasOpen) { if (!wasOpen && ui.open[id] && !frontToggle.keep && ui.openPart) delete ui.openPart[id]; }
// How far a moving front is shown open: its cabinet's amount t, but only as far as its own share has come (each front
// eases to open or shut on its own when the fronts open change, at a drawer's pace). dt from the open animation.
const openPF = {};
function frontShownT(o, id, t, dt) {
  const fk = o.userData.open && o.userData.open.fk; if (!fk || !id) return t;
  const k = id + '|' + fk, goal = frontPartOn(id, fk) ? 1 : 0;
  // A shut cabinet starts each front from where it should be; each front moves once a frame (fr) in every viewer.
  const e = openPF[k] || (openPF[k] = { v: goal, fr: -1, t: 0 });
  // 0.64.449 (Ayden 2026-12-15: "it will open one side partially and then close while the other side opens"): the
  // snap has to happen when the cabinet STARTS opening (its last amount was 0), with the fronts open now. It used to
  // happen at the last shut frame, with the fronts open then, so a door opened last time began each new opening open
  // and swung shut while the door tapped now opened. A front going shut starts from where it is shown (never past t).
  if (!(t > 0) || !(e.t > 0)) e.v = goal;
  else if (e.v !== goal) {
    if (goal === 0 && e.v > t) e.v = t;
    if (dt && e.fr !== frontShownT.fr) e.v += Math.sign(goal - e.v) * Math.min(Math.abs(goal - e.v), dt / (o.userData.open.pace || 0.45))   // 0.64.629: a pull-down unit at its own pace;
    if (e.v !== goal) frontShownT.moving = true;
  }
  e.fr = frontShownT.fr; e.t = t;
  // 0.64.357: one opening after another swings in turn: the front it waits on opens first (in the first part of the
  // swing) and it follows; shutting, it goes first. The views opened all the way show both open.
  const v = Math.min(t, e.v); if (v >= 1 || v <= 0) return v;
  const od = frontOrderOf(id, fk); if (!od) return v;
  return od.waits ? Math.max(0, (v - 0.45) / 0.55) : od.first ? Math.min(1, v / 0.55) : v;
}

// Opens or closes the cabinet under the pointer when it is within reach of the room (12').
// floor: a tap or click (mouse not locked, not a drag) on the floor walks there.
function walkTap(v, cx, cy, touch, floor) {
  const r = v.renderer.domElement.getBoundingClientRect();
  const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), v.cam);
  rc.far = 144;
  // 0.64.538: the parts themselves (kept for walking into, layer 1), not the joined pieces drawn for them, so a tap knows
  // which cabinet and which part it is on (walkBatchWide joins whole walls).
  rc.layers.enable(1);
  const hit = rc.intersectObjects(v.root.children, true).find(h => h.object.isMesh && !h.object.isSprite && !h.object.userData.batch && h.object.visible && walkSolid(h.object));
  // 0.64.464 (Ayden 2026-12-16: "a way to turn them on in walk as well without light switches ... so the customer can
  // turn them on or off"): a click or tap on a light (a can, a pendant, a sconce) flips its switch, in the app and walk files.
  const lk = !walkNoLight() && walkLightAt(v, rc, hit ? hit.distance : Infinity); if (lk) { walkLgToggle(v, lk); return; }
  const fx = hit && hit.object.userData.fixtId && fixtById(hit.object.userData.fixtId);
  // A door leaf (this room's or a joined room's) opens wherever it is hit; a casing opens its doorway's door.
  let leaf = null; for (let p = hit && hit.object; p && !leaf; p = p.parent) leaf = p.userData.doorLeaf || null;
  const lf = fx && walkLeafDoor(fx), key = leaf ? leaf.id : lf ? leafKey(lf) : null;
  // 0.62.4 (Ayden 2026-11-24: "when walking and opening cabinets it's hard to select the pocket door"): a tap anywhere on
  // a cabinet's closed front face counts, open or shut, even where the door has slid away into its pocket or something
  // in front of it (a trim, a filler edge) took the ray first.
  const fh = walkFrontHit(v, rc, hit ? hit.distance + 2 : 144);
  if (key && !(fh && fh.d < hit.distance - 0.5)) { doorToggle(key); return; }
  // 0.64.249: a curtain or blind (fixtures.js softMove) opens or closes where it is hit.
  let sid = null; for (let p = hit && hit.object; p && !sid; p = p.parent) sid = p.userData.openId || null;
  if (sid && !(fh && fh.d < hit.distance - 0.5)) { setOpen([sid]); walkLoop(); return; }
  // 0.64.349: a tap on a front opens or shuts that front (and what is linked to it), not the whole cabinet.
  const fg = hit && hit.object && frontGroupKeys(hit.object), fc = fg && cab(fg.id);
  if (fc && openable(fc) && (!fh || fh.c.id === fg.id || hit.distance <= fh.d + 0.5)) { frontToggle(fg.id, fg.keys, fg.all); walkLoop(); return; }
  // 0.64.699: a tap where a front shuts (inside an open cabinet, or through the gap between two shut doors) opens or shuts
  // that front and what moves with it, not the whole cabinet.
  const sf = shutFrontAt(v.root, rc.ray, id => { const c = cab(id); return !!c && openable(c); });
  const sg = sf && sf.d <= rc.far && (!hit || sf.d <= hit.distance + 0.5) && (!fh || fh.c.id === sf.id || sf.d <= fh.d + 0.5) && frontGroupKeys(sf.g);
  if (sg) { frontToggle(sg.id, sg.keys, sg.all); walkLoop(); return; }
  if (fh) { setOpen([fh.c.id]); walkLoop(); return; }
  const hr = hit && hit.object.userData.room, id = hit && (!hr || hr === S.roomId) && hit.object.userData.cabId, c = id && cab(id);
  if (c && openable(c)) { setOpen([c.id]); walkLoop(); return; }
  // 0.64.26: on a touch screen a tap on the floor walks there (stops short of whatever is in the way).
  // 0.64.712: a click on the floor does too (not with the mouse locked in full screen: that click is the dot's).
  if (touch || floor) {
    const fl = rc.intersectObjects(v.root.children, true).find(h => h.object.isMesh && h.object.visible && !h.object.isSprite);
    if (fl && fl.point.y < (WALK.fy || 0) + 2 && fl.distance > 12) { WALK.goal = { x: fl.point.x, z: fl.point.z, stuck: 0 }; walkLoop(); }
    else if (!hit || hit.point.y < (WALK.fy || 0) + 2) { rc.far = 600; const far = rc.intersectObjects(v.root.children, true).find(h => h.object.isMesh && h.object.visible && h.point.y < (WALK.fy || 0) + 2); if (far) { WALK.goal = { x: far.point.x, z: far.point.z, stuck: 0 }; walkLoop(); } }
  }
}
// The light switch key of the light the ray points at (a lamp or a glowing trim/bulb on a switch, within a few inches
// of the ray, growing with distance so a far can is still easy to hit), not behind something solid. Null if none.
function walkLightAt(v, rc, solidD) {
  let best = null; const P = new THREE.Vector3(), o = rc.ray.origin, dir = rc.ray.direction;
  v.root.traverse(x => {
    if (!x.visible || x.isHemisphereLight || x.isAmbientLight || !(x.isLight || (x.isMesh && (x.userData.litMat || (x.material && x.material.toneMapped === false))))) return;
    const k = walkLgKey(x); if (!k || !k.startsWith(S.roomId + ':')) return;
    x.getWorldPosition(P); const t = P.clone().sub(o).dot(dir); if (t < 6 || t > 360 || t > solidD + 8) return;
    const off = P.clone().sub(o).addScaledVector(dir, -t).length(), tol = 5 + 0.045 * t;
    if (off <= tol && (!best || off / tol < best.s)) best = { k, s: off / tol };
  });
  return best && best.k;
}
// The nearest openable cabinet whose closed front face the ray crosses within maxD: { c, d } or null.
function walkFrontHit(v, rc, maxD) {
  if (typeof frontFrame !== 'function' || !v.root) return null;
  let best = null; const T = new THREE.Vector3();
  const M = walkM(S.roomId) || M2_ID, W = (p, y) => { const q = m2pt(M, p.x, p.y); return v.root.localToWorld(new THREE.Vector3(q.x, y, q.y)); };
  S.cabinets.forEach(c => {
    if (!c.wall || !openable(c)) return;
    const fr = frontFrame(c); if (!fr) return;
    const a = fr.P(0, 0), b = fr.P(c.w, 0), y0 = c.elev || 0, y1 = y0 + c.h;
    const A = W(a, y0), B = W(b, y0), C = W(b, y1), D = W(a, y1);
    const p = rc.ray.intersectTriangle(A, B, C, false, T) || rc.ray.intersectTriangle(A, C, D, false, T);
    if (!p) return;
    const d = rc.ray.origin.distanceTo(p);
    if (d <= maxD && d <= (rc.far || 144) && (!best || d < best.d)) best = { c, d };
  });
  return best;
}

/* ---------- Open sides closed in while walking (0.64.1) ---------- */
// Ayden 2026-11-26: "i need some way to like autobuild walls when in walk so they cant just see the outside void". A
// room drawn with a side left open (a U of walls, an L, one wall, a galley) gets plain walls along the open sides while
// walking, in the room's wall look, as tall as its walls; they block the way like walls. Only the Walk's look (and the
// walk file's): nothing is added to the drawing, the cut list or the price. A side where a joined room stands (house.js)
// stays open. The Walk bar's Close open sides turns it on (WALK.autoWalls); since 0.64.86 it starts off (Ayden
// 2026-11-30: "make close open sides off be default", on some kitchens the walls cut into the cabinets) and stays on
// for the rest of the session once turned on, walk files included.
// The stretches to close, in the room's own plan: [{ ax, ay, bx, by, nx, ny }] (n points out of the room), and the
// extra floor area past the walls when the room had to be made deeper ({ x0, x1, y0, y1 } or null).
function walkOpenSides(walls, others) {
  const ws = (walls || []).filter(w => !w.hidden && !w.island && Math.hypot(w.x2 - w.x1, w.y2 - w.y1) > 1);
  if (!ws.length) return { segs: [], ext: null };
  const T = Math.max(...ws.map(w => +w.thick || 4)), tol = T + 2;
  // Wall ends that meet (within a wall's thickness) are one corner.
  const nodes = [], nodeOf = (x, y) => { let k = nodes.findIndex(p => Math.hypot(p.x - x, p.y - y) <= tol); if (k < 0) { k = nodes.length; nodes.push({ x, y, deg: 0 }); } return k; };
  const E = ws.map(w => { const a = nodeOf(w.x1, w.y1), b = nodeOf(w.x2, w.y2); nodes[a].deg++; nodes[b].deg++; return { w, a, b }; });
  const dSeg = (x, y, w) => { const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - w.x1) * dx + (y - w.y1) * dy) / L2)); return Math.hypot(w.x1 + t * dx - x, w.y1 + t * dy - y); };
  // Walls that go all the way round (a closed loop anywhere) need nothing.
  const par = nodes.map((_, i) => i), find = i => par[i] === i ? i : (par[i] = find(par[i]));
  for (const e of E) { const a = find(e.a), b = find(e.b); if (a === b) return { segs: [], ext: null }; par[a] = b; }
  // A loose end: a wall end that meets no other wall (not even the middle of one, like a T).
  const free = nodes.map((p, i) => i).filter(i => nodes[i].deg === 1 && !ws.some(w => !E.some(e => e.w === w && (e.a === i || e.b === i)) && dSeg(nodes[i].x, nodes[i].y, w) <= tol));
  if (!free.length) return { segs: [], ext: null };
  const near = (x, y) => ws.some(w => dSeg(x, y, w) <= (+w.thick || 4) / 2 + 6);
  // Inside another room drawn beside this one (joined at a doorway): left open.
  const inOther = (x, y) => (others || []).some(b => x > b.x0 - T && x < b.x1 + T && y > b.y0 - T && y < b.y1 + T);
  const cand = [];
  let mid = null, ext = null;
  // One run of walls from one loose end to the other: closed straight across, or an L made into a box.
  const comps = new Set(E.map(e => find(e.a)));
  if (comps.size === 1 && E.length >= 2 && free.length === 2) {
    const path = [free[0]], used = new Set();
    while (path.length <= E.length) {
      const at = path[path.length - 1], e = E.find((x, j) => !used.has(j) && (x.a === at || x.b === at)); if (!e) break;
      used.add(E.indexOf(e)); path.push(e.a === at ? e.b : e.a);
    }
    const P = path.map(i => nodes[i]), A = P[0], B = P[P.length - 1];
    if (P.length === 3) {
      const C = { x: A.x + B.x - P[1].x, y: A.y + B.y - P[1].y };
      const u1 = { x: A.x - P[1].x, y: A.y - P[1].y }, u2 = { x: B.x - P[1].x, y: B.y - P[1].y };
      const sin = Math.abs(u1.x * u2.y - u1.y * u2.x) / ((Math.hypot(u1.x, u1.y) * Math.hypot(u2.x, u2.y)) || 1);
      if (sin > 0.3) { mid = { x: (P[1].x + C.x) / 2, y: (P[1].y + C.y) / 2 }; cand.push([A, C], [C, B]); }
    } else if (P.length > 3) { mid = { x: P.reduce((s, p) => s + p.x, 0) / P.length, y: P.reduce((s, p) => s + p.y, 0) / P.length }; cand.push([A, B]); }
  }
  if (!cand.length) {
    // Anything else (one wall, two walls facing each other, walls apart): the box round all the walls, its open stretches closed.
    const xs = ws.flatMap(w => [w.x1, w.x2]), ys = ws.flatMap(w => [w.y1, w.y2]);
    let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    // Too thin to stand in (one wall, or walls in a line): deeper on the side the cabinets are on, to 10 ft.
    const D = 120;
    if (x1 - x0 < 48 || y1 - y0 < 48) {
      const w = ws.slice().sort((a, b) => Math.hypot(b.x2 - b.x1, b.y2 - b.y1) - Math.hypot(a.x2 - a.x1, a.y2 - a.y1))[0], g = wg(w);
      const s = typeof elevSide === 'function' ? elevSide(w) : 1, nx = g.n.x * s, ny = g.n.y * s, e0 = { x0, x1, y0, y1 };
      if (x1 - x0 < 48) { if (nx >= 0) x1 = Math.max(x1, x0 + D); else x0 = Math.min(x0, x1 - D); }
      if (y1 - y0 < 48) { if (ny >= 0) y1 = Math.max(y1, y0 + D); else y0 = Math.min(y0, y1 - D); }
      ext = { x0, x1, y0, y1, was: e0 };
    }
    mid = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    const c = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
    cand.push([c[0], c[1]], [c[1], c[2]], [c[2], c[3]], [c[3], c[0]]);
  }
  // Each side in 3" steps: the stretches with no wall along them and no joined room there get a wall.
  const segs = [];
  cand.forEach(([A, B]) => {
    const L = Math.hypot(B.x - A.x, B.y - A.y); if (L < 6) return;
    const ux = (B.x - A.x) / L, uy = (B.y - A.y) / L; let nx = -uy, ny = ux;
    if (mid && ((A.x + B.x) / 2 - mid.x) * nx + ((A.y + B.y) / 2 - mid.y) * ny < 0) { nx = -nx; ny = -ny; }
    // Next to a wall a stretch runs on into it (reach), so the corner is closed; next to a joined room it stops short.
    const n = Math.max(1, Math.ceil(L / 3)), reach = T / 2 + 6; let run = null, runWall = false, last = -1;
    const flush = (endWall) => {
      if (run === null) return;
      const a = Math.max(0, run - (runWall ? reach : 0)), b = Math.min(L, last + (endWall ? reach : 0));
      if (b - a > 4) segs.push({ ax: A.x + ux * a, ay: A.y + uy * a, bx: A.x + ux * b, by: A.y + uy * b, nx, ny, T }); run = null;
    };
    let prevWall = true;
    for (let i = 0; i <= n; i++) {
      const t = i / n * L, x = A.x + ux * t, y = A.y + uy * t, wl = near(x, y), open = !wl && !inOther(x, y);
      if (open) { if (run === null) { run = t; runWall = prevWall; } last = t; } else flush(wl);
      prevWall = !open && wl;
    }
    flush(true);
  });
  return { segs, ext };
}
// Walk (or the walk file being made) with Close open sides on.
function walkWallsOn() { return (WALK.on || WALK.pending || (typeof WX === 'object' && WX.busy)) && WALK.autoWalls === true; }
// The other rooms drawn round this one (a house), as boxes in this room's plan.
function walkOtherBoxes() {
  if (typeof HOUSE3 !== 'object' || !HOUSE3.M) return [];
  const M = HOUSE3.M[S.roomId]; if (!M) return [];
  const I = m2inv(M), out = [];
  Object.keys(HOUSE3.M).forEach(id => {
    if (id === S.roomId) return; const r = roomById(id), ws = r && (r.walls || []).filter(w => !w.hidden); if (!ws || !ws.length) return;
    const Mo = HOUSE3.M[id], P = ws.flatMap(w => [[w.x1, w.y1], [w.x2, w.y2]]).map(([x, y]) => m2pt(I, m2pt(Mo, x, y).x, m2pt(Mo, x, y).y));
    out.push({ x0: Math.min(...P.map(p => p.x)), x1: Math.max(...P.map(p => p.x)), y0: Math.min(...P.map(p => p.y)), y1: Math.max(...P.map(p => p.y)) });
  });
  return out;
}
// Into v.root (the open room's plan): the walls along the open sides, in the wall look wm, and a ceiling over any area
// the room was made deeper by. Returns how many walls were added.
function walkAutoWalls(v, wm, ceilMat) {
  const { segs, ext } = walkOpenSides(S.walls, walkOtherBoxes());
  if (!segs.length) return 0;
  const vis = S.walls.filter(w => !w.hidden), cl = typeof roomCeiling === 'function' ? roomCeiling() : {};
  const H = Math.max(+cl.h || 0, ...vis.map(w => +w.height || 96));
  segs.forEach(s => {
    const L = Math.hypot(s.bx - s.ax, s.by - s.ay), T = s.T;
    // A hair thinner than the real walls, so where it runs into one their faces don't flicker against each other.
    const m = new THREE.Mesh(new THREE.BoxGeometry(L + T, H, T - 0.5), wm);
    m.position.set((s.ax + s.bx) / 2, H / 2, (s.ay + s.by) / 2);
    m.rotation.y = Math.atan2(-(s.by - s.ay), s.bx - s.ax);
    m.castShadow = m.receiveShadow = true;
    m.userData.wall = true; m.userData.autoWall = true; v.root.add(m);
  });
  if (ext && ceilMat) {
    const e = ext, w0 = e.was;
    [[e.x0, w0.x0, e.y0, e.y1], [w0.x1, e.x1, e.y0, e.y1], [w0.x0, w0.x1, e.y0, w0.y0], [w0.x0, w0.x1, w0.y1, e.y1]].forEach(([x0, x1, y0, y1]) => {
      if (x1 - x0 < 1 || y1 - y0 < 1) return;
      const c = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), ceilMat);
      c.rotation.x = Math.PI / 2; c.position.set((x0 + x1) / 2, H, (y0 + y1) / 2); c.userData.noBounds = true; c.userData.wall = true; c.userData.autoWall = true; v.root.add(c);
    });
  }
  return segs.length;
}

// 0.64.119: the rooms seen through a See through doorway (built in their own groups, userData.see, by house.js). Each
// shows only inside the opening as seen from the camera: its pieces carry clipping planes (the far face of the doorway's
// wall, and one through the camera and each side of the opening), moved every frame. From the far side of that wall, or
// with no See through doorway into it from the open room, it hides. Nothing in it lights, shadows or blocks this room.
// The view through doorway f of room r (at M in the scene) from camera point C: pl[k..k+3] become the planes through the
// camera and each side of its opening (inside = what shows through it), and pl[far] (when given) the far face of its
// wall. False when the camera isn't on this room's side of that wall.
function doorPortal(r, f, M, C, pl, k, far) {
  const d = doorWhere(r, f); if (!d) return false;
  const [a0, a1, z0, z1] = fixtInner(f), y = M.z || 0, n = m2dir(M, -d.g.n.x * d.inn, -d.g.n.y * d.inn), c = m2pt(M, d.cx, d.cy);
  if ((C.x - c.x) * n.x + (C.z - c.y) * n.y >= d.T / 2 - 0.5) return false;
  const at = a => m2pt(M, d.w.x1 + d.g.u.x * a, d.w.y1 + d.g.u.y * a), A = at(a0), B = at(a1);
  const Q = [new THREE.Vector3(A.x, y + z0, A.y), new THREE.Vector3(B.x, y + z0, B.y), new THREE.Vector3(B.x, y + z1, B.y), new THREE.Vector3(A.x, y + z1, A.y)];
  if (far !== undefined) pl[far].setFromNormalAndCoplanarPoint(new THREE.Vector3(n.x, 0, n.y), new THREE.Vector3(c.x + n.x * (d.T / 2 + 0.05), 0, c.y + n.y * (d.T / 2 + 0.05)));
  const mid = new THREE.Vector3(c.x + n.x * 12, y + (z0 + z1) / 2, c.y + n.y * 12);
  for (let i = 0; i < 4; i++) {
    const nn = Q[i].clone().sub(C).cross(Q[(i + 1) % 4].clone().sub(C)); if (nn.lengthSq() < 1e-9) return false;
    pl[k + i].setFromNormalAndCoplanarPoint(nn.normalize(), C);
    if (pl[k + i].distanceToPoint(mid) < 0) pl[k + i].negate();
  }
  return true;
}
function seeRooms3(v) {
  if (!v || !v.root || !v.cam) return;
  if (WALK.on && WALK.chains) walkChains3(v);
  const groups = v.root.children.filter(g => g.userData.see); if (!groups.length) return;
  const r = curRoom(), M = r && walkM(r.id), C = v.cam.position;
  groups.forEach(g => {
    const f = r && M && (r.fixtures || []).find(x => doorSee(x) && x.leadsTo === g.userData.room);
    g.visible = !!f && doorPortal(r, f, M, C, g.userData.seePl, 1, 0);
  });
  v.renderer.localClippingEnabled = true;
}
// 0.64.125 (Ayden 2026-11-30: "when im inside another room i can see through other rooms across the house"): while
// walking, a room two or more doorways away showed nothing, so its doorway looked straight out to the yard. Now it
// shows through each doorway on the way to it (the planes of every opening on the path, and the far face of the last
// doorway's wall), moved every frame like See through rooms; it never blocks the way or lights this room.
function walkChains3(v) {
  const C = v.cam.position;
  v.root.children.forEach(g => {
    const c = g.userData.chain && WALK.chains[g.userData.room]; if (!c) return;
    let on = true;
    c.path.forEach((s, i) => { if (on && !doorPortal(s.r, s.f, walkM(s.r.id), C, c.pl, 1 + i * 4, i === c.path.length - 1 ? 0 : undefined)) on = false; });
    g.visible = on;
  });
}
// Gives every piece of a See through room its own copy of its look with the moving clipping planes (once, as it's built),
// and keeps it from lighting or shadowing anything.
function seeRoomPrep(g) {
  const pl = g.userData.seePl = [0, 1, 2, 3, 4].map(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6));
  g.userData.see = true;
  g.traverse(o => {
    o.userData.see = true;
    if (o.isLight) { o.visible = false; return; }
    o.castShadow = false;
    if (!o.material) return;
    // 0.64.121 (Ayden 2026-11-30: "the floor seen in other rooms overlapp and have texture bugs that make it flicker"):
    // its floor lies in the same plane as this room's floor (which runs on past the walls), so the two fought pixel by
    // pixel. Inside the opening the next room's floor always wins: it is drawn pulled a hair toward the camera (only the
    // floor: pulling everything let shelves show through the cabinet doors).
    const fl = !!o.userData.noBounds && o.geometry && o.geometry.type === 'PlaneGeometry';
    const cl = m => { const k = m.clone(); k.clippingPlanes = pl; k.clipIntersection = false; if (fl) { k.polygonOffset = true; k.polygonOffsetFactor = -1; k.polygonOffsetUnits = -4; } return k; };
    o.material = Array.isArray(o.material) ? o.material.map(cl) : cl(o.material);
  });
}
