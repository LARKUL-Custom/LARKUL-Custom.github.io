/* ---------- Placing and moving in the 3D view (0.64.280) ----------
   Ayden 2026-12-07: "putting wall cabinets down in 3d is impossible". The 3D view used to aim a drop at the floor under
   the cursor: pointing at a wall above the floor meant a spot behind the wall (outside the room, or on the wrong wall),
   nothing showed while dragging, and a cabinet could not be moved in 3D at all.
   Now the cursor finds the wall face it is on (room side, or a side that already has cabinets), the product slides along
   that face and snaps like it does on the plan (snapAtWall: neighbours, wall ends, corners, openings, hoods over ranges),
   and lands at its own height (uppers at upper height). A see-through box shows where it will go. A picked cabinet on a
   wall can be dragged along its wall, or onto another, the same way. */
'use strict';

// The ray under the cursor in plan inches: origin, direction (x, y up, z = plan y).
function p3Ray(v, cx, cy) {
  const r = v.renderer.domElement.getBoundingClientRect();
  const m = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  const rc = new THREE.Raycaster(); rc.setFromCamera(m, v.cam);
  return { o: rc.ray.origin, d: rc.ray.direction, h: r.height };
}
// Sides of a wall that take cabinets: the room side, and any side that already has cabinets or appliances on it.
function p3Sides(w) {
  if (w.hidden) return [1, -1];
  const s = new Set([typeof roomSideOf === 'function' ? roomSideOf(w) : 1]);
  S.cabinets.forEach(c => { if (c.wall === w.id) s.add(c.side); });
  (S.fixtures || []).forEach(f => { if (f.wall === w.id) s.add(f.side); });
  return [...s];
}
// The wall face under the cursor: { w, side, t (along the wall), y (height), dist, px (inches per screen pixel) }, or null.
function p3WallHit(v, cx, cy) {
  if (!v || !v.ok || !S.walls) return null;
  const R = p3Ray(v, cx, cy); let best = null;
  S.walls.forEach(w => {
    const g = wg(w), H = +w.height || 96;
    p3Sides(w).forEach(side => {
      const nx = g.n.x * side, nz = g.n.y * side, den = R.d.x * nx + R.d.z * nz;
      if (den > -1e-6) return; // looking at the back of this face
      const f = w.thick / 2, px0 = w.x1 + nx * f, pz0 = w.y1 + nz * f;
      const k = ((px0 - R.o.x) * nx + (pz0 - R.o.z) * nz) / den; if (k <= 0) return;
      const x = R.o.x + R.d.x * k, y = R.o.y + R.d.y * k, z = R.o.z + R.d.z * k;
      const t = (x - w.x1) * g.u.x + (z - w.y1) * g.u.y;
      if (t < -6 || t > g.L + 6 || y < -2 || y > H + 2) return;
      if (!best || k < best.dist) best = { w, side, t: Math.max(0, Math.min(g.L, t)), y, dist: k };
    });
  });
  if (best) {
    const fov = (v.cam.fov || 40) * Math.PI / 180;
    best.px = v.cam.isOrthographicCamera ? (v.cam.top - v.cam.bottom) / (v.cam.zoom || 1) / R.h : 2 * best.dist * Math.tan(fov / 2) / R.h;
  }
  return best;
}
// A plan point in front of the wall face at the hit, `out` inches into the room.
const p3PlanPt = (hit, out) => { const g = wg(hit.w), o = hit.w.thick / 2 + out; return { x: hit.w.x1 + g.u.x * hit.t + g.n.x * hit.side * o, y: hit.w.y1 + g.u.y * hit.t + g.n.y * hit.side * o }; };
// Where a library product goes for the cursor in 3D (like snapToWall on the plan), or null.
function p3CabSpot(v, cx, cy, spec, excludeId, delta) {
  const hit = p3WallHit(v, cx, cy);
  if (hit) return snapAtWall(hit.w, { side: hit.side, t: hit.t }, spec, excludeId, delta || 0, hit.px);
  const fp = v.floorPoint(cx, cy);
  return fp ? snapToWall(fp, spec, excludeId, delta || 0, ui.px) : null;
}
// Where an appliance, door or window goes for the cursor in 3D (like fixtSpot on the plan), or null.
function p3FixtSpot(v, cx, cy, f) {
  const hit = p3WallHit(v, cx, cy);
  if (hit) return fixtSpot(f, p3PlanPt(hit, Math.min(6, (f.d || 0) / 2)), hit.px);
  const fp = v.floorPoint(cx, cy);
  return fp ? fixtSpot(f, fp, ui.px) : null;
}

/* The see-through box showing where it will go. It lives in the scene (not the room), so rebuilding the room keeps it. */
function p3Ghost(v, poly, elev, h, bad) {
  p3GhostOff(v, true);
  if (!v || !v.ok || !poly || poly.length < 3) { v && v.ok && v.requestRender(); return; }
  const sh = new THREE.Shape(poly.map(p => new THREE.Vector2(p.x, -p.y)));
  const geo = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.5, h), bevelEnabled: false });
  const col = bad ? 0xe01b24 : 0x2f80ed;
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.28, depthWrite: false }));
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthTest: false }));
  const g = new THREE.Group(); g.add(m); g.add(e); g.rotation.x = -Math.PI / 2; g.position.y = elev || 0;
  g.renderOrder = 999; e.renderOrder = 1000; g.userData.noBounds = true; m.userData.noBounds = true; e.userData.noBounds = true;
  v.scene.add(g); v.p3g = g; v.requestRender();
}
function p3GhostOff(v, quiet) {
  if (!v || !v.p3g) return;
  v.scene.remove(v.p3g); v.p3g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  v.p3g = null; if (!quiet) v.requestRender();
}
// The box for a library product at a spot (g from p3CabSpot), or for an appliance.
function p3GhostCab(v, l, g) {
  if (!g) return p3GhostOff(v);
  const spec = { ...l, w: g.w || l.w, ...(g.cside && l.corner ? { corner: { ...l.corner, side: g.cside } } : {}) };
  p3Ghost(v, cabPoly(spec, g), typeof placeElev === 'function' ? placeElev(l, g) : l.elev || 0, l.h, g.bad);
}
function p3GhostFixt(v, f) { if (!f || !f.wall) return p3GhostOff(v); p3Ghost(v, fixtPoly(f), f.elev || 0, f.h || 1, false); }

/* Click a product in the library, then click a wall in 3D (Shift keeps placing), like on the plan. */
function p3PlaceMove(e) {
  const v = roomViewer; if (!v || !v.ok || ui.viewMode !== '3d' || !ui.placing || String(ui.placing).startsWith('shape:')) return;
  if (String(ui.placing).startsWith('fixt:')) { const f = fixtNew(ui.placing.slice(5)), at = f && p3FixtSpot(v, e.clientX, e.clientY, f); ui.fixtGhost = at ? Object.assign(f, at) : null; p3GhostFixt(v, ui.fixtGhost); return; }
  const l = libItem(ui.placing); ui.ghost = l ? p3CabSpot(v, e.clientX, e.clientY, l, null, 0) : null; ui.ghostLib = null;
  if (l) p3GhostCab(v, l, ui.ghost);
}
function p3PlaceClick(e) {
  const v = roomViewer; if (!v || !v.ok || !ui.placing) return false;
  const keep = e.shiftKey ? ui.placing : null;
  if (String(ui.placing).startsWith('shape:')) { const fp = v.floorPoint(e.clientX, e.clientY); if (fp && placeShape(ui.placing.slice(6), fp)) { ui.placing = keep; renderRoom(); } return true; }
  if (String(ui.placing).startsWith('fixt:')) {
    const f = fixtNew(ui.placing.slice(5)), at = f && p3FixtSpot(v, e.clientX, e.clientY, f);
    if (!at) { flash('There is no room for that there.'); return true; }
    mutate(() => { S.fixtures = S.fixtures || []; S.fixtures.push(Object.assign(f, at)); if (typeof fridgePlaced === 'function') fridgePlaced(f); });
    ui.sel = { type: 'fixt', id: f.id }; ui.elevWall = f.wall; ui.fixtGhost = null; ui.placing = keep; p3GhostOff(v); renderRoom(); return true;
  }
  const l = libItem(ui.placing), g = l && p3CabSpot(v, e.clientX, e.clientY, l, null, 0);
  if (!g) { flash('There is no room for that cabinet there.'); return true; }
  ui.placing = keep; ui.ghost = null; p3GhostOff(v); placeCabinet(l.id, g); return true;
}

/* Dragging a picked cabinet in 3D: press on the picked cabinet and drag. It slides along its wall face (or onto the
   wall under the cursor) and snaps like a plan drag; a box shows the new spot and it moves there when let go. */
function p3DragStart(v, e) {
  if (v !== roomViewer || !room3dShown() || ui.placing || (typeof WALK === 'object' && WALK.on)) return false;
  if (!ui.sel || ui.sel.type !== 'cab') return false;
  const id = v.pick(e.clientX, e.clientY), c = id === ui.sel.id && cab(id);
  if (!c || !c.wall || !wall(c.wall) || c.autoOf) return false;
  const hit = p3WallHit(v, e.clientX, e.clientY);
  const d = { id: c.id, x: e.clientX, y: e.clientY, live: false, g: null, delta: hit && hit.w.id === c.wall ? hit.t - (c.off + c.w / 2) : 0, wall: c.wall };
  v.controls.enabled = false;
  const move = ev => {
    if (!d.live && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 5) return;
    d.live = true; v.renderer.domElement.style.cursor = 'grabbing';
    const cc = cab(d.id); if (!cc) return;
    const h = p3WallHit(v, ev.clientX, ev.clientY);
    const g = h ? snapAtWall(h.w, { side: h.side, t: h.t }, cc, cc.id, h.w.id === d.wall ? d.delta : 0, h.px) : null;
    d.g = g || d.g;
    if (d.g) p3Ghost(v, cabPoly({ ...cc, ...(d.g.cside && cc.corner ? { corner: { ...cc.corner, side: d.g.cside } } : {}) }, d.g), cc.elev || 0, cc.h, false);
    const ht = $('#hint'); if (ht && d.g) ht.textContent = `${cc.name}: ${fmtLen(d.g.off)} along ${wallName(wall(d.g.wall))}. Let go to move it there.`;
  };
  const up = () => {
    W.removeEventListener('pointermove', move); W.removeEventListener('pointerup', up); W.removeEventListener('pointercancel', up); unhook();
    v.controls.enabled = true; v.renderer.domElement.style.cursor = ''; p3GhostOff(v);
    if (!d.live) return;
    // The click that ends a drag is not a pick.
    v.p3NoPick = true; setTimeout(() => { v.p3NoPick = false; }, 0);
    const cc = cab(d.id), g = d.g;
    if (!cc || !g || (g.wall === cc.wall && g.side === cc.side && Math.abs(g.off - cc.off) < 0.001)) { renderRoom(); return; }
    mutate(() => {
      cc.wall = g.wall; cc.side = g.side; cc.off = g.off; if (g.cside && cc.corner) cc.corner = { ...cc.corner, side: g.cside };
      ['L', 'R'].forEach(k => { if (cc['fill' + k] === 'on') cc['fill' + k] = ''; }); fillerSettle(cc);
    });
    ui.elevWall = cc.wall; renderRoom();
  };
  // 0.64.469: the pointer is followed in the window the 3D is in (its own window when popped out, pop3d.js).
  const W = win3(v); W.addEventListener('pointermove', move); W.addEventListener('pointerup', up); W.addEventListener('pointercancel', up);
  const unhook = typeof onAllFingersUp === 'function' ? onAllFingersUp(up) : () => {};
  e.stopPropagation(); e.preventDefault();
  return true;
}

// Hook the room's 3D view: placing hover and click, and cabinet drags (after partDrag3d, which wins on an added part).
document.addEventListener('pointermove', e => {
  if (!ui.placing || ui.viewMode !== '3d' || !e.target.closest || !e.target.closest('#room3d') || (typeof walkOwns === 'function' && walkOwns(e))) return;
  p3PlaceMove(e);
});
document.addEventListener('pointerleave', e => { if (e.target && e.target.id === 'room3d' && roomViewer) p3GhostOff(roomViewer); }, true);
