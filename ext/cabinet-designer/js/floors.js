// 0.64.359 Floor areas: a step up inside a room (Ayden 2026-12-11: "if a kitchen has a step up in yet how can i draw
// that correctly?"). Room tab › Floor areas: draw the raised part of the floor on the plan (click one corner, then the
// opposite one) and give it a height. One system for everything standing on it:
// - Cabinets, appliances and shapes whose middle is on an area sit up by its height (floorSync, run on every edit in
//   mutate). Their Elevation box still reads from the floor they stand on; c.elev stays the height off the room's main
//   floor, so tops, molding, ceiling gaps, the 3D, elevations and print all follow without knowing about areas. c.flr
//   is the step already added to c.elev, so a cabinet moved off the area, or an area made higher, lower or removed,
//   puts it right again. Uppers over the area go up with it as far as the ceiling line lets them.
// - The plan draws each area dashed with "Step up 7"" in it; 3D and Realistic draw the platform (the room's floor on
//   top and on its edges); Walk steps up onto it like a stair tread (walkOn, WALK_STEP 10"); elevations and print show
//   the step at the floor line where an area comes up to the wall.
// Areas are plan rectangles (room.floors [{ id, x, y, w, d, h }], plan inches, x right, y down); two areas that touch
// or overlap make an L, the higher one wins where they overlap.
'use strict';

const FLR_REACH = 48; // an area this close to a wall shows on that wall's elevation
const flrRoom = () => (typeof curRoom === 'function' ? curRoom() : null);
const flrList = () => (S.floors || []).filter(a => a && +a.h > 0 && +a.w > 0 && +a.d > 0);

// How high the floor is at a plan spot (0 = the room's main floor).
function floorAt(x, y) {
  let h = 0;
  flrList().forEach(a => { if (x > a.x - 0.01 && x < a.x + a.w + 0.01 && y > a.y - 0.01 && y < a.y + a.d + 0.01) h = Math.max(h, +a.h); });
  return h;
}
const flrMid = poly => poly && poly.length ? { x: poly.reduce((s, p) => s + p.x, 0) / poly.length, y: poly.reduce((s, p) => s + p.y, 0) / poly.length } : null;
// The middle of a shape's footprint in the plan.
function flrShapeMid(s) {
  const w = wall(s.wall); if (!w || !s.pts || typeof shapeBox !== 'function') return null;
  const g = wg(w), b = shapeBox(s.pts), flat = s.plane === 'flat', dep = flat ? b.h : (typeof shapeT === 'function' ? shapeT(s) : +s.thick || 0.75);
  return wallPt(w, g, s.side || 1, (s.off || 0) + b.w / 2, w.thick / 2 + (s.outset || 0) + dep / 2);
}
// What stands on the floor and goes up with it: every cabinet, appliances that aren't in or on the wall's openings, shapes.
const FLR_SKIP_FIXT = new Set(['curtain', 'rail', 'stair', 'stairhole']);
function flrItems() {
  const out = [];
  (S.cabinets || []).forEach(c => out.push([c, () => flrMid(cabPoly(c)), true]));
  (S.fixtures || []).forEach(f => { if (typeof fixtFloor === 'function' && fixtFloor(f) && !FLR_SKIP_FIXT.has(f.kind)) out.push([f, () => flrMid(fixtPoly(f))]); });
  (S.shapes || []).forEach(s => out.push([s, () => flrShapeMid(s), true]));
  return out;
}
// Each item's elevation follows the area under it (run in mutate, so every edit, move, paste and undo agrees).
// o.flr is how much it was raised; o.elev - o.flr is where it would be on the main floor, worked from again each time.
// Anything standing on the floor goes up the whole step. Uppers and hung appliances go up with it only as far as the
// ceiling line lets them (Room › Ceiling, Cabinets off the ceiling): uppers already at the line stay put.
function floorSync() {
  const on = flrList().length > 0, gap = typeof ceilGap === 'function' ? ceilGap() : 0;
  flrItems().forEach(([o, mid, cabLike]) => {
    const had = +o.flr || 0; if (!on && !had) return;
    const p = on && o.wall ? mid() : null, base = (+o.elev || 0) - had;
    let rise = p ? floorAt(p.x, p.y) : 0;
    if (rise > 0 && base > 0.5 && +o.h > 0 && typeof ceilAt === 'function') {
      const top = ceilAt(p.x, p.y) - (cabLike ? gap : 0);
      if (isFinite(top)) rise = Math.max(0, Math.min(rise, r3(top - base - +o.h)));
    }
    if (Math.abs(rise - had) < 1e-6) return;
    o.elev = r3(base + rise);
    if (rise > 0) o.flr = rise; else delete o.flr;
  });
}
// The Elevation box shows and takes the height off the floor the item stands on (mainui.js, forms.js: elev - flr).


/* ---------- Room tab ---------- */
function flrRoomBox() {
  const ws = S.walls || [], xs = ws.flatMap(w => [w.x1, w.x2]), ys = ws.flatMap(w => [w.y1, w.y2]);
  return { x: xs.length ? Math.min(...xs) : 0, y: ys.length ? Math.min(...ys) : 0 };
}
// rflr:<id> in forms.js: an area's boxes. Left and Top are from the room's left and top walls (their centre lines).
function floorRef(id) {
  const a = (S.floors || []).find(q => q.id === id); if (!a) return null;
  const B = flrRoomBox();
  return {
    get h() { return a.h; }, set h(v) { if (v > 0) a.h = v; },
    get w() { return a.w; }, set w(v) { if (v > 0) a.w = v; },
    get d() { return a.d; }, set d(v) { if (v > 0) a.d = v; },
    get x() { return r3(a.x - B.x); }, set x(v) { a.x = r3(B.x + v); },
    get y() { return r3(a.y - B.y); }, set y(v) { a.y = r3(B.y + v); },
    get floor() { return a.floor || ''; }, set floor(v) { if (v) a.floor = v; else delete a.floor; },
  };
}
function floorBox() {
  const A = S.floors || [], drawing = !!ui.flrDraw;
  const rows = A.map((a, i) => `<div class="flr-row"><div class="eyebrow">Area ${i + 1}</div><div class="autogrid">${fld('Step up', 'rflr:' + a.id, 'h', a.h, 'len')}${typeof FLOORS !== 'undefined' ? fld('Floor on it', 'rflr:' + a.id, 'floor', a.floor || '', 'select', { options: [{ v: '', l: "The room's floor" }, ...FLOORS.map(f => ({ v: f.k, l: f.n, g: f.g }))] }) : ''}${fld('Width (left to right)', 'rflr:' + a.id, 'w', a.w, 'len')}${fld('Depth (top to bottom)', 'rflr:' + a.id, 'd', a.d, 'len')}${fld('From the left', 'rflr:' + a.id, 'x', floorRef(a.id).x, 'len')}${fld('From the top', 'rflr:' + a.id, 'y', floorRef(a.id).y, 'len')}</div><div class="row-actions"><button class="btn sm" data-act="v-flr-del" data-id="${a.id}">${icon('trash')}Remove</button></div></div>`).join('');
  return `<div class="psec box">${secHead('ruler', 'Floor areas (step up)', 'slate')}
    ${rows || '<div class="note show">No raised floor in this room.</div>'}
    <div class="row-actions"><button class="btn sm${drawing ? ' on' : ''}" data-act="v-flr-draw" aria-pressed="${drawing}">${icon('plus')}${drawing ? 'Drawing… (Esc to stop)' : 'Draw a floor area'}</button></div>
    <div class="note show">For a step up inside the room: draw the raised part on the plan (click one corner, then the opposite one) and set how high it steps up. Cabinets and appliances on it sit up by that much; their Elevation reads from the floor they stand on. Shows on the plan, in 3D and Walk (you step up onto it), on elevations and in print. Two areas side by side make an L.</div></div>`;
}

/* ---------- Plan ---------- */
function floorPlanSVG(fs) {
  const A = flrList(); if (!A.length) return '';
  return `<g class="p-flrs" pointer-events="none">${A.map(a => `<rect class="p-flr nss" x="${a.x}" y="${a.y}" width="${a.w}" height="${a.d}"><title>Step up ${fmtLen(a.h)}"</title></rect>`).join('')}</g>`;
}
// The "Step up 7"" tags, drawn over the cabinets, each in the open part of its area nearest its middle (cabinets and
// appliances usually stand on much of it).
function floorPlanTagsSVG(fs) {
  const A = flrList(); if (!A.length) return '';
  const polys = [...(S.cabinets || []).map(c => cabPoly(c)), ...(S.fixtures || []).filter(f => typeof fixtHole === 'function' && !fixtHole(f)).map(f => fixtPoly(f))].filter(Boolean);
  const free = (x, y) => !polys.some(p => inPoly({ x, y }, p));
  return `<g class="p-flrs" pointer-events="none">${A.map(a => {
    const t = `Step up ${fmtLen(a.h)}"`, tw = t.length * fs * 0.85 * 0.55, n = 8; let best = null;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const x = a.x + tw / 2 + (a.w - tw) * i / n, y = a.y + fs + (a.d - 2 * fs) * j / n;
      if (!free(x - tw / 2, y) || !free(x + tw / 2, y) || !free(x, y)) continue;
      const d = Math.hypot(x - a.x - a.w / 2, y - a.y - a.d / 2); if (!best || d < best.d) best = { x, y, d };
    }
    if (!best && Math.min(a.w, a.d) > fs * 3) best = { x: a.x + a.w / 2, y: a.y + a.d / 2 };
    return best ? `<text class="p-flr-t" x="${best.x}" y="${best.y}" font-size="${fs * 0.85}" text-anchor="middle" dominant-baseline="middle">${t}</text>` : '';
  }).join('')}</g>`;
}

/* ---------- Draw tool (plan) ---------- */
function flrHint() {
  const msg = !ui.flrDraw || ui.viewMode !== 'plan' ? '' : ui.flrDraw.a ? 'Click the opposite corner of the raised floor. <b>Right-click</b> or <b>Esc</b> drops the first corner.'
    : 'Click one corner of the raised floor. It snaps to walls and cabinet corners. <b>Esc</b> or <button class="btn sm" data-act="v-flr-draw">Done</button>';
  let h = document.getElementById('flrhint');
  const card = document.getElementById('plan-card');
  if (!msg) { if (h) h.hidden = true; return; }
  if (!h) { h = document.createElement('div'); h.id = 'flrhint'; h.className = 'mdimhint'; }
  if (card && h.parentNode !== card) card.appendChild(h);
  if (h._m !== msg) { h.innerHTML = msg; h._m = msg; }
  h.hidden = false;
}
function flrStart() {
  if (typeof WALK !== 'undefined' && WALK.on) return;
  if (typeof stopDrawing === 'function') stopDrawing();
  if (ui.mdim && typeof mdStop === 'function') mdStop();
  if (ui.stDraw && typeof stdStop === 'function') stdStop();
  if (ui.stBox && typeof stbStop === 'function') stbStop();
  ui.flrDraw = { a: null, at: null };
  if (ui.viewMode !== 'plan') setView('plan');
  render(); flrHint();
}
function flrStop() { ui.flrDraw = null; render(); flrHint(); }
function flrSnap(svg, e) {
  if (typeof mdSnap === 'function') { const p = mdSnap(svg, e.clientX, e.clientY); if (p) return { x: r3(p.x), y: r3(p.y) }; }
  const p = toWorld(e); return { x: r3(p.x), y: r3(p.y) };
}
function flrLive() {
  const svg = document.getElementById('plan'); if (!svg || !ui.flrDraw) return;
  let g = svg.querySelector(':scope > g.guide.flr-live');
  if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'guide flr-live'); g.setAttribute('pointer-events', 'none'); svg.appendChild(g); }
  const { a, at } = ui.flrDraw, px = ui.px || 1; let s = '';
  if (at) s += `<circle class="md-snap nss" cx="${at.x}" cy="${at.y}" r="${5 * px}"/>`;
  if (a && at) s += `<rect class="p-flr live nss" x="${Math.min(a.x, at.x)}" y="${Math.min(a.y, at.y)}" width="${Math.abs(at.x - a.x)}" height="${Math.abs(at.y - a.y)}"/>`
    + `<text class="p-flr-t" x="${(a.x + at.x) / 2}" y="${(a.y + at.y) / 2}" font-size="${11 * px}" text-anchor="middle" dominant-baseline="middle">${fmtLen(Math.abs(at.x - a.x))} × ${fmtLen(Math.abs(at.y - a.y))}</text>`;
  g.innerHTML = s;
}
function flrDown(e) {
  if (!ui.flrDraw || ui.viewMode !== 'plan') return;
  if (e.button === 1) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (e.button === 2) { if (ui.flrDraw.a) { ui.flrDraw.a = null; flrLive(); flrHint(); } else flrStop(); return; }
  if (e.button !== 0) return;
  const p = flrSnap(e.currentTarget, e);
  if (!ui.flrDraw.a) { ui.flrDraw.a = p; ui.flrDraw.at = p; flrLive(); flrHint(); return; }
  const a = ui.flrDraw.a, w = Math.abs(p.x - a.x), d = Math.abs(p.y - a.y);
  ui.flrDraw = null; flrHint();
  if (w < 6 || d < 6) { flash('A floor area needs to be at least 6" each way'); render(); return; }
  const last = (S.floors || []).slice(-1)[0];
  mutate(() => { S.floors = S.floors || []; S.floors.push({ id: uid('fa'), x: r3(Math.min(a.x, p.x)), y: r3(Math.min(a.y, p.y)), w: r3(w), d: r3(d), h: last ? last.h : 7 }); });
  flash('Floor area added. Set how high it steps up under Room › Floor areas.');
}
function flrMove(e) { if (!ui.flrDraw || ui.viewMode !== 'plan') return; ui.flrDraw.at = flrSnap(e.currentTarget, e); flrLive(); }
(function flrInit() {
  const hook = () => {
    const svg = document.getElementById('plan'); if (!svg || svg._flr) return; svg._flr = true;
    svg.addEventListener('pointerdown', flrDown, true);
    svg.addEventListener('pointermove', flrMove);
    svg.addEventListener('contextmenu', e => { if (ui.flrDraw) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
  window.addEventListener('keydown', e => {
    if (typeof ui === 'undefined' || !ui.flrDraw || e.key !== 'Escape') return;
    e.stopImmediatePropagation(); if (ui.flrDraw.a) { ui.flrDraw.a = null; flrLive(); flrHint(); } else flrStop();
  }, true);
})();
if (typeof vAct === 'function') {
  const vActFlr = vAct;
  vAct = function (a, id) {
    if (a === 'v-flr-draw') { if (ui.flrDraw) flrStop(); else flrStart(); return true; }
    if (a === 'v-flr-del') { mutate(() => { S.floors = (S.floors || []).filter(q => q.id !== id); if (!S.floors.length) delete flrRoom().floors; }); return true; }
    return vActFlr(a, id);
  };
}

/* ---------- 3D ---------- */
// Each area as a platform: the room's floor on top and down its edges, walked onto in Walk.
function floorAreas3(v) {
  flrList().forEach(a => {
    const h = +a.h, grp = new THREE.Group();
    const face = (W, H, x, y, z, rx, ry) => {
      // 0.64.505 (Covered Bridge wet room: "microcement for wet room flooring"): an area may have its own floor (a.floor).
      const g = new THREE.PlaneGeometry(W, H), m = new THREE.Mesh(g, floorMatOf3(g, W, H, a.floor && typeof floorOf === 'function' && floorOf(a.floor) ? 'fl:' + a.floor : undefined));
      m.rotation.set(rx, ry, 0); m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = true; m.userData.walkOn = 1; return m;
    };
    const cx = a.x + a.w / 2, cz = a.y + a.d / 2;
    grp.add(face(a.w, a.d, cx, h, cz, -Math.PI / 2, 0)); // top
    grp.add(face(a.w, h, cx, h / 2, a.y + a.d, 0, 0)); // edge facing +y (plan down)
    grp.add(face(a.w, h, cx, h / 2, a.y, 0, Math.PI)); // edge facing -y
    grp.add(face(a.d, h, a.x + a.w, h / 2, cz, 0, Math.PI / 2)); // edge facing +x
    grp.add(face(a.d, h, a.x, h / 2, cz, 0, -Math.PI / 2)); // edge facing -x
    grp.userData.layer = 'floor'; grp.userData.flrArea = a.id;
    v.root.add(grp);
  });
}

/* ---------- Elevation ---------- */
// The step where an area comes up to (or near) this wall: the raised floor seen from the room, at the floor line.
function floorElevSVG(w, side, L) {
  const A = flrList(); if (!A.length) return '';
  const g = wg(w), t = (w.thick || 4) / 2;
  return A.map(a => {
    const P = [[a.x, a.y], [a.x + a.w, a.y], [a.x + a.w, a.y + a.d], [a.x, a.y + a.d]].map(([x, y]) => {
      const dx = x - w.x1, dy = y - w.y1; return { u: dx * g.u.x + dy * g.u.y, n: (dx * g.n.x + dy * g.n.y) * side - t };
    });
    const n0 = Math.min(...P.map(p => p.n)), n1 = Math.max(...P.map(p => p.n)); if (n1 < 0.5 || n0 > FLR_REACH) return '';
    const a0 = Math.max(0, Math.min(...P.map(p => p.u))), a1 = Math.min(L, Math.max(...P.map(p => p.u))); if (a1 - a0 < 0.5) return '';
    const x = side === 1 ? a0 : L - a1;
    return `<rect class="ev-step nss" x="${x}" y="${-a.h}" width="${a1 - a0}" height="${a.h}"><title>Floor steps up ${fmtLen(a.h)}"${n0 > 1 ? `, ${fmtLen(n0)}" out from this wall` : ''}</title></rect>`;
  }).join('');
}
