/* ---------- Best shots (0.64.535) ----------
   Ayden 2026-12-17: "queue for blender for the print pages and just use those renders for prints", "it wont do it for
   every elevation but for the room overalls", "it needs to pick the best angle ... with highlights for specialty items",
   "can you make the automatic best shots views?".

   How the best angle is found, like an interior photographer walking the room:
   - Where you could stand: just inside each corner, in each doorway, and back against each wall (25%, 50%, 75% along
     it), inside the room and not in a cabinet. The camera is at 54" and level (straight walls, two-point perspective),
     a 24 mm-like lens.
   - What each spot sees: points across the front of every cabinet (and under every ceiling beam). A point counts when it
     is in the picture, faces the camera and nothing stands in front of it (a real ray through the room's 3D, so islands,
     walls and talls block what they block). Each point is worth its share of the front, more the more squarely it faces
     you, and more for specialty pieces: hoods x3, Specialty products x2.5, islands x1.6, beams x1.5, talls x1.3.
   - Each spot is turned to where the most of that is, a little either side is tried, and the spot that sees the most
     wins (a little extra for filling the picture).
   - Highlights: up to two close ups per room of its specialty pieces (hoods, Specialty products, the island), framed on
     the piece from a three-quarter angle where the room has space for it.
   The shots are plain saved views (room.views, best: true), so the 3D view, Print and Blender all use them, and they can
   be moved, renamed or deleted like any other. Making them again replaces the old best shots only. */
'use strict';

const BEST = { eye: 54, fov: 55, cache: new Map() };
// How much a piece counts for the angle (1 = a plain cabinet), and the close up it can have (tag; pieces with the same
// tag are one close up: the hutch's uppers and lowers, a row of floating shelves, the island).
function bestWeight(c, w) {
  const n = String(c.name || '');
  if (typeof hoodKind === 'function' && hoodKind(c)) return { k: 3, tag: 'Hood' };
  if ((w && w.island) || /\bisland\b/i.test(n)) return { k: 1.6, tag: 'Island' };
  if (/\bhutch\b/i.test(n)) return { k: 2, tag: 'Hutch' };
  if (/banquette|window seat|bench seat/i.test(n)) return { k: 2, tag: 'Banquette' };
  if (/floating shel/i.test(n)) return { k: 1.5, tag: 'Floating shelves' };
  if (/apron|farm ?house sink/i.test(n)) return { k: 1.5, tag: 'Apron sink' };
  if (/mantel|bookcase|built-?in|desk|bar\b|coffee|wine/i.test(n)) return { k: 2, tag: n.replace(/\s*\(.*$/, '').slice(0, 40) };
  const l = c.libId && typeof libItem === 'function' && libItem(c.libId), g = l && typeof libGroup === 'function' ? libGroup(l) : '';
  // End panels, fillers, appliance panels: they come with the cabinets beside them, not something to show off.
  if (g === 'filler' || /panel|filler|post\b|frame top|scribe|\bbacks?\b/i.test(n)) return { k: 0.6 };
  if (g === 'special') return { k: 1.5, tag: n.replace(/\s*\(.*$/, '').slice(0, 40) };
  if (c.cat === 'Tall') return { k: 1.3 };
  return { k: 1 };
}
// The room as the camera may use it: its walls, whether they close it in, its middle, and its cabinets' footprints
// (6" round, so the camera never stands against a cabinet). A room the walls don't close (a run of walls, an alcove):
// its middle is 5' out from the cabinet fronts, and the room reaches from the walls to 4' past that.
function bestRoom(polys) {
  const W = (S.walls || []).filter(w => !w.hidden && !w.island);
  const ends = W.flatMap(w => [[w.x1, w.y1], [w.x2, w.y2]]);
  const closed = W.length >= 3 && ends.every(([a, b]) => ends.filter(([c, d]) => Math.hypot(c - a, d - b) < 3).length >= 2);
  let cx = 0, cy = 0;
  if (closed) { cx = ends.reduce((t, e) => t + e[0], 0) / ends.length; cy = ends.reduce((t, e) => t + e[1], 0) / ends.length; }
  else {
    let n = 0;
    (S.cabinets || []).forEach(c => { const p = typeof cabPoly === 'function' && cabPoly(c), w = wall(c.wall); if (!p || !w) return; const g = wg(w), s = c.side || 1, k = c.w || 1;
      cx += ((p[2].x + p[3].x) / 2 + g.n.x * s * 60) * k; cy += ((p[2].y + p[3].y) / 2 + g.n.y * s * 60) * k; n += k; });
    if (n) { cx /= n; cy /= n; } else if (ends.length) { cx = ends[0][0]; cy = ends[0][1]; }
  }
  const xs = [...ends.map(e => e[0]), cx], ys = [...ends.map(e => e[1]), cy], pad = closed ? 0 : 48;
  return { W, polys, closed, cx, cy, box: [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad] };
}
function bestInside(R, x, y) {
  if (!R.W.length) return true;
  // Open room: in the box, and on the room's side of every wall it stands in front of or behind.
  if (!R.closed) return x > R.box[0] && x < R.box[2] && y > R.box[1] && y < R.box[3] && R.W.every(w => {
    const g = wg(w), t = (x - w.x1) * g.u.x + (y - w.y1) * g.u.y; if (t < 0 || t > g.L) return true;
    const side = (x - w.x1) * g.n.x + (y - w.y1) * g.n.y, mid = (R.cx - w.x1) * g.n.x + (R.cy - w.y1) * g.n.y;
    return side * mid > 0;
  });
  let n = 0;
  R.W.forEach(w => { const a = w.y1 > y, b = w.y2 > y; if (a !== b && x < w.x1 + (y - w.y1) * (w.x2 - w.x1) / (w.y2 - w.y1)) n++; });
  return n % 2 === 1;
}
const bestSegDist = (w, x, y) => { const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - w.x1) * dx + (y - w.y1) * dy) / L2)); return Math.hypot(w.x1 + dx * t - x, w.y1 + dy * t - y); };
const bestInPoly = (P, x, y) => { let n = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a.y > y) !== (b.y > y) && x < a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y)) n++; } return n % 2 === 1; };

// What the shots look at, in the room's 3D built in viewer v (open room = the room being shot, withRoom).
function bestTargets(v) {
  const boxes = new Map(), beams = new Map();
  v.root.updateMatrixWorld(true);
  v.root.traverse(m => {
    if (!m.isMesh) return;
    const id = m.userData.cabId; if (id) { const b = boxes.get(id) || new THREE.Box3(); b.expandByObject(m); boxes.set(id, b); }
    for (let x = m; x; x = x.parent) if (x.userData && x.userData.beam) { const b = beams.get(x.userData.beam) || new THREE.Box3(); b.expandByObject(m); beams.set(x.userData.beam, b); break; }
  });
  const pts = [], items = [];
  (S.cabinets || []).forEach(c => {
    const b = boxes.get(c.id), w = wall(c.wall); if (!b || b.isEmpty() || !w || c.autoOf || typeof cabPoly !== 'function') return;
    const p = cabPoly(c); if (!p) return;
    const g = wg(w), s = c.side || 1, n = new THREE.Vector3(g.n.x * s, 0, g.n.y * s), wt = bestWeight(c, w);
    const y0 = b.min.y, y1 = b.max.y, area = Math.max(1, Math.hypot(p[2].x - p[3].x, p[2].y - p[3].y) * (y1 - y0)) / 6;
    const mine = [];
    [0.15, 0.5, 0.85].forEach(fx => [0.25, 0.75].forEach(fy => {
      const x = p[3].x + (p[2].x - p[3].x) * fx, z = p[3].y + (p[2].y - p[3].y) * fx;
      const q = { p: new THREE.Vector3(x, y0 + (y1 - y0) * fy, z).addScaledVector(n, 1.5), n, a: area * wt.k, id: c.id };
      pts.push(q); mine.push(q);
    }));
    items.push({ c, w, box: b, n, k: wt.k, tag: wt.tag, pts: mine, island: !!w.island });
  });
  beams.forEach((b, id) => {
    if (b.isEmpty()) return;
    const sz = b.getSize(new THREE.Vector3()), long = sz.x > sz.z, L = Math.max(sz.x, sz.z), c = b.getCenter(new THREE.Vector3());
    [0.2, 0.5, 0.8].forEach(f => { const p = c.clone(); p.y = b.min.y - 1; if (long) p.x = b.min.x + sz.x * f; else p.z = b.min.z + sz.z * f; pts.push({ p, n: new THREE.Vector3(0, -1, 0), a: L * Math.min(sz.x, sz.z) / 3 * 1.5, id: 'beam:' + id }); });
  });
  return { pts, items };
}
// Everything that can stand in front of what the camera looks at (not the ceiling, lines, labels or see-through glows).
function bestBlockers(v) {
  const out = [];
  v.root.traverse(m => {
    if (!m.isMesh || m.isSprite || !m.geometry) return;
    for (let x = m; x; x = x.parent) { if (x.visible === false) return; if (x.userData && x.userData.isCeil) return; }
    const mt = [].concat(m.material)[0]; if (mt && (mt.transparent && mt.opacity < 0.5 || mt.colorWrite === false)) return;
    const b = new THREE.Box3().setFromObject(m); if (b.isEmpty()) return;
    let cut = null; for (let x = m; x && !cut; x = x.parent) if (x.userData && x.userData.cut && x.userData.wall) cut = x.userData.cut;
    let beam = false; for (let x = m; x && !beam; x = x.parent) if (x.userData && x.userData.beam) beam = true;
    out.push({ m, b, id: m.userData.cabId || null, cut, beam });
  });
  return out;
}
// Is target point q seen from camera position e (nothing in between)?
// skip: the wall the camera looks through (a small room shot from behind one of its walls).
function bestSees(e, q, blockers, rc, skip) {
  const d = q.p.clone().sub(e), L = d.length(); if (L < 1) return false;
  d.divideScalar(L); rc.set(e, d); rc.far = L - 2; rc.near = 0;
  const hit = new THREE.Vector3();
  for (const o of blockers) {
    if ((o.id && o.id === q.id) || (skip && o.cut === skip)) continue;
    if (!rc.ray.intersectBox(o.b, hit) || hit.distanceTo(e) > L - 2) continue;
    const hits = []; o.m.raycast(rc, hits); if (hits.length) return false;
  }
  return true;
}
// How good a picture camera cam is: what it sees of the targets, a little more when they fill the picture.
function bestScore(cam, pts, blockers, rc, only, quick, skip) {
  cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  const e = cam.position, ndc = new THREE.Vector3(); let s = 0, x0 = 1, x1 = -1, y0 = 1, y1 = -1, seen = 0, all = 0;
  for (const q of pts) {
    if (only && !only.has(q)) continue;
    all++;
    const to = e.clone().sub(q.p), L = to.length(); if (L < 30) continue;
    const f = q.n.dot(to.divideScalar(L)); if (f < 0.12) continue;
    ndc.copy(q.p).project(cam); if (Math.abs(ndc.x) > 0.96 || Math.abs(ndc.y) > 0.96 || ndc.z > 1) continue;
    if (!quick && !bestSees(e, q, blockers, rc, skip)) continue;
    s += q.a * Math.sqrt(f); seen++;
    x0 = Math.min(x0, ndc.x); x1 = Math.max(x1, ndc.x); y0 = Math.min(y0, ndc.y); y1 = Math.max(y1, ndc.y);
  }
  const fill = seen > 1 ? Math.min(1, (x1 - x0) * (y1 - y0) / 4) : 0;
  return { s: s * (0.75 + 0.25 * fill), seen, all };
}
// 0.64.558 (Ayden 2026-12-18, a Covered Bridge best shot with a wall seen edge on down the middle of the picture, a
// close up with the camera inside the cabinets beside the sink, a far view half floor): scoring counted only the
// cabinet fronts seen, so a picture could win with a wall end, a cabinet sliced open at the camera or a sea of floor in
// it. Now the whole picture is looked at too: rays across it find what each part of the picture shows first.
// near: something within 18" of the camera in the picture (it would be sliced open); close: the share of the picture
// within 48" that is not what the picture is of (a door beside a close up's piece filling its side); blocked: the share of the picture
// that is a wall or anything else that is not what we show, standing in front of what we show; floor: the share that is
// floor. The score is cut for each.
// 0.64.563 (Ayden 2026-12-18, Covered Bridge scullery: floating shelves filling the front of the picture, the right half
// past the end of the room): empty: the share that shows nothing (out past the room); fore: the share that is a piece
// at less than half the distance of what is shown (shelves or a counter run hanging in front of the picture).
function bestClear(cam, blockers, rc, skip, dT, mine) {
  cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  const e = cam.position, d = new THREE.Vector3(), hit = new THREE.Vector3(), C = 16, Rw = 8;
  let near = false, blocked = 0, floor = 0, close = 0, empty = 0, fore = 0;
  for (let i = 0; i < C; i++) for (let j = 0; j < Rw; j++) {
    d.set((i + 0.5) / C * 2 - 1, (j + 0.5) / Rw * 2 - 1, 0.5).unproject(cam).sub(e).normalize();
    rc.set(e, d); rc.near = 0; rc.far = 2000;
    let best = null, bd = Infinity;
    for (const o of blockers) {
      if (skip && o.cut === skip) continue;
      if (!rc.ray.intersectBox(o.b, hit)) continue; const hd = hit.distanceTo(e); if (hd >= bd) continue;
      const hs = []; o.m.raycast(rc, hs); if (hs.length && hs[0].distance < bd) { bd = hs[0].distance; best = o; }
    }
    if (!best) { if (d.y < 0.05) empty++; continue; } // nothing: the ceiling (not in the list) above, out past the room level
    const isFloor = !best.id && best.b.max.y - best.b.min.y < 1 && best.b.min.y < 0.3;
    if (isFloor) { floor++; continue; }
    if (bd < 18) near = true;
    if (bd < 48 && !(mine && best.id && mine.has(best.id))) close++;
    if (!best.id && !best.beam && bd < dT * 0.75) blocked++;
    if (best.id && bd < dT * 0.5 && !(mine && mine.has(best.id))) fore++;
  }
  const N = C * Rw;
  return { near, close: close / N, blocked: blocked / N, floor: floor / N, empty: empty / N, fore: fore / N };
}
// How much a picture's score keeps after bestClear: none with something at the camera, less the more of it is blocked
// or floor (a third of the picture floor is normal for a room shot).
function bestClearK(cam, blockers, rc, skip, pts, mine) {
  const e = cam.position, ds = pts.map(q => q.p.distanceTo(e)).sort((a, b) => a - b), dT = ds.length ? ds[Math.floor(ds.length / 2)] : 200;
  const c = bestClear(cam, blockers, rc, skip, dT, mine);
  if (c.near) return 0;
  return Math.max(0, 1 - c.blocked * 3) * Math.max(0, 1 - c.close * 4) * Math.max(0.5, Math.min(1, 1.3 - c.floor)) * Math.max(0, 1 - c.empty * 2.5) * Math.max(0, 1 - c.fore * 1.5);
}
// Where a camera may stand: inside the room, at least a foot and a half off its walls, not in a cabinet.
function bestStandOk(R, x, y, off = 18) {
  if (!bestInside(R, x, y)) return false;
  if (R.W.some(w => bestSegDist(w, x, y) < off)) return false;
  return !R.polys.some(P => bestInPoly(P, x, y));
}
function bestSpots(R) {
  const { W, cx, cy } = R; if (!W.length) return [];
  const out = [], add = (x, y) => { if (bestStandOk(R, x, y)) out.push({ x, y }); };
  const inward = (w, x, y) => { const g = wg(w); return (cx - x) * g.n.x + (cy - y) * g.n.y >= 0 ? g.n : { x: -g.n.x, y: -g.n.y }; };
  // Just inside each corner, on the line to the middle of the room.
  const ends = []; W.forEach(w => { ends.push({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }); });
  ends.filter((p, i) => ends.findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) < 2) === i).forEach(p => {
    const dx = cx - p.x, dy = cy - p.y, L = Math.hypot(dx, dy) || 1; [30, 48].forEach(k => add(p.x + dx / L * k, p.y + dy / L * k));
  });
  // Back against each wall (and, in a room the walls don't close, further out in front of it), and in each doorway.
  W.forEach(w => { [0.25, 0.5, 0.75].forEach(f => { const x = w.x1 + (w.x2 - w.x1) * f, y = w.y1 + (w.y2 - w.y1) * f, n = inward(w, x, y);
    (R.closed ? [30] : [30, 72, 108, 144]).forEach(k => add(x + n.x * k, y + n.y * k)); }); });
  if (!R.closed) add(cx, cy);
  // Through a wall (Ayden 2026-12-17: "i dont really have a clean way of getting pictures of small rooms"): behind each
  // wall, looking in through it (the wall is hidden from the camera, in the app and in Blender, light still stops at
  // it), the way a photographer can't but a drawing can. Counts a little less than standing in the room.
  W.forEach(w => { [0.3, 0.5, 0.7].forEach(f => { const x = w.x1 + (w.x2 - w.x1) * f, y = w.y1 + (w.y2 - w.y1) * f, n = inward(w, x, y), t = (w.thick || 4) / 2;
    [6, 36, 72].forEach(k => { const px = x - n.x * (t + k), py = y - n.y * (t + k); if (!R.polys.some(P => bestInPoly(P, px, py))) out.push({ x: px, y: py, thru: w.id }); }); }); });
  (typeof fixtList === 'function' ? fixtList() : []).forEach(f => {
    const w = W.find(q => q.id === f.wall); if (!w || !(typeof fixtHole === 'function' && fixtHole(f))) return;
    const g = wg(w), a = (f.off || 0) + (f.w || 0) / 2, x = w.x1 + g.u.x * a, y = w.y1 + g.u.y * a, n = inward(w, x, y);
    [6, 24].forEach(k => { const px = x + n.x * k, py = y + n.y * k; if (bestInside(R, px, py) && !R.polys.some(P => bestInPoly(P, px, py))) out.push({ x: px, y: py, door: true }); });
  });
  return out;
}
// The cabinets' footprints, 6" round (the camera never stands in or against one).
function bestPolys() {
  return (S.cabinets || []).map(c => { const p = typeof cabPoly === 'function' && cabPoly(c); if (!p) return null;
    const mx = p.reduce((a, q) => a + q.x, 0) / 4, my = p.reduce((a, q) => a + q.y, 0) / 4;
    return p.map(q => { const dx = q.x - mx, dy = q.y - my, L = Math.hypot(dx, dy) || 1; return { x: q.x + dx / L * 6, y: q.y + dy / L * 6 }; }); }).filter(Boolean);
}
// The best shots of the room built in viewer v (call inside withRoom). aspect: the picture's width / height.
function bestShotsIn(v, aspect = 1.5) {
  const { pts, items } = bestTargets(v); if (!pts.length) return [];
  const blockers = bestBlockers(v), rc = new THREE.Raycaster();
  const polys = bestPolys();
  const cam = new THREE.PerspectiveCamera(BEST.fov, aspect, 1, 20000);
  const aimAt = (x, y, z, tx, ty, tz) => { cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); };
  // The middle of what is worth seeing, weighted.
  const tot = pts.reduce((a, q) => a + q.a, 0), mid = pts.reduce((a, q) => a.addScaledVector(q.p, q.a / tot), new THREE.Vector3());
  const shots = [];
  // The room overall: every spot, lens and turn scored quickly (what is in the picture and faces the camera), then the
  // ten best scored again with what stands in the way.
  const tries = [];
  const R = bestRoom(polys), cuts = v.wallCuts || {};
  // Lenses: the usual 24 mm-like one, then wider ones (a small room) that count a little less.
  const LENS = [[BEST.fov, 1], [65, 0.92], [75, 0.85]];
  for (const sp of bestSpots(R)) {
    const base = Math.atan2(mid.z - sp.y, mid.x - sp.x), skip = sp.thru ? cuts[sp.thru] : null;
    if (sp.thru && !skip) continue;
    for (const [fov, k0] of LENS) {
      cam.fov = fov;
      for (const da of [0, -0.21, 0.21, -0.42, 0.42]) {
        const a = base + da; aimAt(sp.x, BEST.eye, sp.y, sp.x + Math.cos(a) * 100, BEST.eye, sp.y + Math.sin(a) * 100);
        const k = k0 * (sp.thru ? 0.8 : 1), r = bestScore(cam, pts, blockers, rc, null, true, skip);
        if (r.s > 0) tries.push({ q: r.s * k, k, pos: cam.position.clone(), a, fov, sp, skip });
      }
    }
  }
  // Each spot's three best turns, from the best twelve spots.
  const per = new Map(); tries.sort((x, y) => y.q - x.q).forEach(t => { const l = per.get(t.sp) || []; if (l.length < 3) l.push(t); per.set(t.sp, l); });
  let best = null;
  [...per.values()].slice(0, 12).flat().forEach(t => {
    cam.fov = t.fov; aimAt(t.pos.x, t.pos.y, t.pos.z, t.pos.x + Math.cos(t.a) * 100, BEST.eye, t.pos.z + Math.sin(t.a) * 100);
    let sc = bestScore(cam, pts, blockers, rc, null, false, t.skip).s * t.k;
    if (sc > 0 && (!best || sc > best.sc)) sc *= bestClearK(cam, blockers, rc, t.skip, pts);
    if (!best || sc > best.sc) best = { ...t, sc };
  });
  if (best && best.sc > 0) {
    const t = best.pos.clone().add(new THREE.Vector3(Math.cos(best.a) * 100, 0, Math.sin(best.a) * 100));
    shots.push({ name: 'Best shot', mode: 'persp', pos: best.pos.toArray().map(r2), target: t.toArray().map(r2), fov: best.fov, best: 'overall' });
  }
  // Highlights: the room's specialty pieces, those with the same tag (the hutch, the island, the floating shelves) as one.
  const hl = new Map();
  items.filter(i => i.tag).forEach(i => {
    const h = hl.get(i.tag) || { name: i.tag, box: new THREE.Box3(), side: new Map(), pts: [], w: i.k }; hl.set(i.tag, h);
    h.box.union(i.box); h.pts.push(...i.pts);
    const key = i.n.x.toFixed(2) + ',' + i.n.z.toFixed(2); if (!h.side.has(key)) h.side.set(key, { n: i.n, a: 0 }); h.side.get(key).a += i.c.w || 1;
  });
  // Seen from the side with the most front (an island from its working side).
  // A piece up on the wall (a hood, shelves) is shown with the counter under it, as a photographer frames a range wall.
  [...hl.values()].forEach(h => { if (h.box.min.y > 32) h.box.min.y = 32; });
  [...hl.values()].forEach(h => { h.n = [...h.side.values()].sort((a, b) => b.a - a.a)[0].n; h.k = h.w * Math.sqrt(h.box.getSize(new THREE.Vector3()).length()); });
  [...hl.values()].sort((a, b) => b.k - a.k).slice(0, 2).forEach(h => {
    const pick = bestCloseUp(cam, R, pts, blockers, rc, h, aspect);
    if (pick) shots.push({ name: 'Close up: ' + h.name, mode: 'persp', pos: pick.pos.toArray().map(r2), target: pick.target.toArray().map(r2), fov: pick.fov, best: 'close' });
  });
  return shots;
}
const r2 = x => Math.round(x * 100) / 100;
// One close up of a piece (or pieces) h { box, n: the side it is seen from, pts: its points to see }: from a three-quarter
// angle and straight on, three lenses (fovs), stepped back as far as the room lets (at least 3 feet). null: no spot shows half
// of it. Used by the best shots' highlights and Print's Before and after pictures (bestFocusIn).
function bestCloseUp(cam, R, pts, blockers, rc, h, aspect, fovs = [45, 55, 65]) {
  const c = h.box.getCenter(new THREE.Vector3()), sz = h.box.getSize(new THREE.Vector3()), only = new Set(h.pts);
  const across = Math.abs(h.n.x) > Math.abs(h.n.z) ? sz.z : sz.x, deep = Math.abs(h.n.x) > Math.abs(h.n.z) ? sz.x : sz.z;
  const aimAt = (x, y, z, tx, ty, tz) => { cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); };
  let pick = null;
  for (const fov of fovs) {
    cam.fov = fov;
    const tv = Math.tan(fov * Math.PI / 360), th = tv * aspect;
    const dist = Math.max(sz.y * 0.65 / tv, across * 0.65 / th) + deep / 2;
    for (const da of [0.35, -0.35, 0]) {
      const dx = h.n.x * Math.cos(da) - h.n.z * Math.sin(da), dz = h.n.x * Math.sin(da) + h.n.z * Math.cos(da);
      const ey = Math.max(40, Math.min(66, c.y));
      let k = dist; while (k >= 36 && !bestStandOk(R, c.x + dx * k, c.z + dz * k, 12)) k -= 6;
      if (k < 36) continue;
      aimAt(c.x + dx * k, ey, c.z + dz * k, c.x, c.y, c.z);
      const r = bestScore(cam, pts, blockers, rc, only), seen = r.all ? r.seen / r.all : 0;
      const sc = seen >= 0.5 ? seen * (k >= dist * 0.85 ? 1 : 0.8) * (fov === 55 ? 1 : 0.95) * bestClearK(cam, blockers, rc, null, h.pts, new Set(h.pts.map(q => q.id))) : 0;
      if (sc > 0.3 && (!pick || sc > pick.sc)) pick = { sc, pos: cam.position.clone(), fov, target: c };
    }
    if (pick && pick.sc > 0.8) break;
  }
  return pick;
}
// 0.64.566 (Ayden 2026-12-18, Print's ghost option Before and after pictures: "it needs to be a 3d of that section where it
// matters"): a close up of the items ids (a Set of cabinet, appliance and shape ids) in the room built in viewer v (call
// inside withRoom), framed like a best shot's highlight: seen from the side their fronts face (an island from its
// working side), with the counter under a piece up on the wall. Pieces that are not cabinets (a bench seat or counter
// piece placed by hand: its top's ctKey 'gen:'+id, a shape, an appliance) are seen from the room's middle side. Can't stand back far enough anywhere: from the middle of the room,
// looking at them. null: none of them is in the 3D.
function bestFocusIn(v, ids, aspect = 1.5) {
  if (!v || !ids || !ids.size) return null;
  const { pts, items } = bestTargets(v), mine = items.filter(i => ids.has(i.c.id));
  const box = new THREE.Box3(), side = new Map(), hp = [];
  mine.forEach(i => { box.union(i.box); hp.push(...i.pts); const key = i.n.x.toFixed(2) + ',' + i.n.z.toFixed(2); if (!side.has(key)) side.set(key, { n: i.n, a: 0 }); side.get(key).a += i.c.w || 1; });
  const other = new THREE.Box3();
  v.root.updateMatrixWorld(true);
  v.root.traverse(m => { if (!m.isMesh) return; for (let x = m; x && x !== v.root; x = x.parent) { const u = x.userData || {}, id = u.fixtId || u.shapeId || (typeof u.ctKey === 'string' && u.ctKey.startsWith('gen:') ? u.ctKey.slice(4) : null); if (id) { if (ids.has(id)) other.expandByObject(m); break; } } });
  if (!other.isEmpty()) box.union(other);
  if (box.isEmpty()) return null;
  const R = bestRoom(bestPolys()), c = box.getCenter(new THREE.Vector3());
  let n = side.size ? [...side.values()].sort((a, b) => b.a - a.a)[0].n.clone() : new THREE.Vector3(R.cx - c.x, 0, R.cy - c.z);
  if (n.lengthSq() < 1) n.set(0, 0, 1); n.normalize();
  // Points to see on the face of what is not a cabinet: the side of its box toward the camera.
  const ob = other.isEmpty() ? null : other, extra = [];
  if (ob) {
    const oc = ob.getCenter(new THREE.Vector3()), os = ob.getSize(new THREE.Vector3()), t = new THREE.Vector3(-n.z, 0, n.x);
    const half = Math.abs(n.x) * os.x / 2 + Math.abs(n.z) * os.z / 2, wide = Math.abs(t.x) * os.x + Math.abs(t.z) * os.z, a = Math.max(1, wide * os.y) / 6;
    [0.15, 0.5, 0.85].forEach(fx => [0.25, 0.75].forEach(fy => extra.push({ p: oc.clone().addScaledVector(t, (fx - 0.5) * wide).setY(ob.min.y + os.y * fy).addScaledVector(n, half + 1.5), n, a, id: null })));
    hp.push(...extra);
  }
  if (box.min.y > 32) box.min.y = 32;
  const blockers = bestBlockers(v), rc = new THREE.Raycaster(), cam = new THREE.PerspectiveCamera(BEST.fov, aspect, 1, 20000);
  // Wider lenses too: what the option is has to be all in the picture, even in a small room (a pantry, a scullery).
  const all = [...pts, ...extra], tgt = box.getCenter(new THREE.Vector3());
  let pick = bestCloseUp(cam, R, all, blockers, rc, { box, n, pts: hp }, aspect, [45, 55, 65, 75, 85]);
  // No spot straight out from them (a bench in a bay, behind an island): every place a photographer could stand in the
  // room (bestSpots: corners, along the walls, doorways, through a wall), looking at them with the narrowest lens that
  // holds all of them, scored on how much of them it sees and what stands in front.
  if (!pick) {
    const only = new Set(hp), corners = [];
    [box.min.x, box.max.x].forEach(x => [box.min.y, box.max.y].forEach(y => [box.min.z, box.max.z].forEach(z => corners.push(new THREE.Vector3(x, y, z)))));
    const ndc = new THREE.Vector3();
    for (const sp of bestSpots(R)) {
      const skip = sp.thru ? (v.wallCuts || {})[sp.thru] : null; if (sp.thru && !skip) continue;
      for (const ey of [BEST.eye, 40]) {
        cam.position.set(sp.x, ey, sp.y); cam.lookAt(tgt);
        const fov = [45, 55, 65, 75, 85].find(f => { cam.fov = f; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); return corners.every(q => { ndc.copy(q).project(cam); return Math.abs(ndc.x) < 0.92 && Math.abs(ndc.y) < 0.92 && ndc.z < 1; }); });
        if (!fov) continue;
        cam.fov = fov;
        const r = bestScore(cam, all, blockers, rc, only, false, skip), seen = r.all ? r.seen / r.all : 0; if (seen < 0.3) continue;
        const sc = seen * (sp.thru ? 0.8 : 1) * (1.1 - fov / 200) * bestClearK(cam, blockers, rc, skip, hp, new Set(hp.map(q => q.id)));
        if (sc > 0 && (!pick || sc > pick.sc)) pick = { sc, pos: cam.position.clone(), fov };
      }
    }
  }
  const pos = pick ? pick.pos : new THREE.Vector3(R.cx, BEST.eye, R.cy);
  return { name: 'Before and after', mode: 'persp', pos: pos.toArray().map(r2), target: tgt.toArray().map(r2), fov: pick ? pick.fov : 65, zoom: 1, orthoH: 200 };
}
// The best shots of a room, worked out in Print's hidden viewer (the room on screen keeps its camera). Kept while the
// room's walls, cabinets and openings stay the same.
function bestShots(room, aspect = 1.5) {
  const v = typeof printViewer3D === 'function' && printViewer3D(); if (!v || !room) return [];
  const sig = JSON.stringify([room.walls, room.cabinets, room.fixtures, room.beams, aspect.toFixed(2)]);
  const hit = BEST.cache.get(room.id); if (hit && hit.sig === sig) return hit.shots;
  let shots = [];
  try {
    // The room's 3D as Print builds it (walls and ceiling in, nothing drawn): print3DShot's probe.
    print3DShot(room, { id: 'best' }, { probe: true, real: false, aspect });
    shots = withRoom(room, () => bestShotsIn(v, aspect));
  } catch (e) { console.warn('Best shots', e); shots = []; }
  BEST.cache.set(room.id, { sig, shots }); return shots;
}
// Saves the best shots of the open room as its saved views (3D bar › saved views › Make best shots), replacing the
// best shots made before. Views you saved yourself stay.
function bestShotsSave(rooms = [curRoom()]) {
  let n = 0;
  const made = rooms.map(r => ({ r, shots: bestShots(r) }));
  mutate(() => made.forEach(({ r, shots }) => {
    r.views = (r.views || []).filter(x => !x.best);
    shots.forEach(s => { r.views.push({ id: uid('v'), ...s, zoom: 1, orthoH: 200 }); n++; });
  }));
  const first = (curRoom().views || []).find(x => x.best);
  if (first && typeof roomViewer !== 'undefined' && roomViewer) { ui.view3d = first.id; roomViewer.setView(first); }
  if (typeof renderViews3d === 'function') renderViews3d();
  flash(n ? `Best shots saved as views: ${n} (${made.map(m => m.shots.map(s => s.name).join(', ')).filter(Boolean).join('; ')}). Print and Blender use them.` : 'No best shot found here: the room needs walls and cabinets.');
  return n;
}
