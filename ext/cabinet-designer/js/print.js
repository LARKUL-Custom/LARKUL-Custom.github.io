// Drawings for Print (libs2.js): a dimensioned elevation of every wall with the cabinet numbers, the floor plan
// of each room and 3D pictures, as landscape pages the builders can read. Lists (cut list, hardware) stay in libs2.js.
'use strict';

// Page drawing area in CSS pixels: the preset's paper less the margins, the title block and (elevations) the cabinet list.
function printArea(kind) {
  const pg = typeof mpPaper === 'function' ? mpPaper() : { iw: 10.3, ih: 7.8 };
  return { w: Math.round(pg.iw * 96), h: Math.round(Math.max(2, pg.ih - (kind === 'elev' ? 1.55 : 1.05)) * 96) };
}

// Draws with nothing picked, dragged, opened or zoomed, so the paper shows the job and not the screen.
function printQuiet(fn) {
  const K = ['sel', 'multi', 'dropCab', 'ghost', 'ghostLib', 'fixtGhost', 'shapeGhost', 'ghostBlocked', 'measure', 'drawWalls', 'drawMold', 'moldFrom', 'guides', 'open', 'elevZ', 'placing', 'mouse', 'drag', 'dims', 'px', 'elevPx', 'elevL', 'chainDim', 'placeLight', 'topEdit', 'printing'];
  const keep = {}; K.forEach(k => { keep[k] = ui[k]; });
  Object.assign(ui, { sel: null, multi: [], dropCab: null, ghost: null, fixtGhost: null, shapeGhost: null, ghostBlocked: false, measure: null, drawWalls: false, drawMold: false, moldFrom: null, guides: null, open: {}, elevZ: null, placing: null, mouse: null, drag: null, dims: { ...(ui.dims || {}), cab: true, fronts: false }, chainDim: null, placeLight: false, topEdit: null, printing: true });
  try { return fn(); } finally { K.forEach(k => { ui[k] = keep[k]; }); }
}

// The wall sides of a room that have something to show: cabinets, panels, shapes, appliances, a stone or panelled wall
// or Wave Wall art. 0.64.137 (Ayden 2026-12-01: "eliminate useless window and wall elevations that dont show anything"):
// a wall with only a door, window or opening on it (or only a 3D decor model or a stair opening) is a bare wall: no
// elevation, 3D or render page for it. The doors and windows still show on the floor plan.
function printWallSides(room) {
  return withRoom(room, () => { const lone = new Set(printLoneFillers().map(q => q.f)); return S.walls.flatMap(w => {
    const main = elevSide(w);
    // 0.64.558 (Ayden 2026-12-18: "it also took a pic of non cabinet related things": a tub, a shower wall, a window):
    // a wall side prints only for what the shop makes on it: cabinets, panels and shapes, or Wave Wall art. Appliances,
    // tubs, showers, mirrors and tiled or stone walls alone are not ours; they still show on the walls that have cabinets.
    // 0.64.562 (Ayden 2026-12-18, a whole page for a 4 1/4" wall end showing only the edge of a 2" filler): fillers alone
    // don't make a page. A filler is a sliver seen with the cabinet it closes up to; it is listed on that cabinet's page
    // (printLoneFillers); one with no cabinet beside it keeps its page.
    const on = sd => S.cabinets.some(c => c.wall === w.id && c.side === sd && !lone.has(c)) || (S.shapes || []).some(s => s.wall === w.id && (+s.side || 1) === sd)
      || sd === main && typeof wwaArts === 'function' && wwaArts(w).length > 0;
    return [main, -main].filter(on).map(side => ({ w, side, name: wallName(w) + (side !== main ? ' (other side)' : '') }));
  }); });
}

// A filler (Mozaik filler product or a library filler), by the same group the pricing counts fillers by.
function printFiller(c) {
  if (!c || c.autoOf) return false;
  const md = c.moz && typeof mozDef === 'function' && mozDef(c.moz); if (md) return md.group === 'filler';
  const l = c.libId && typeof libItem === 'function' && libItem(c.libId); return !!l && typeof libGroup === 'function' && libGroup(l) === 'filler';
}
// The fillers on wall sides that get no page (fillers alone), each with the cabinet it stands against (within 1" in the
// plan): they go in that cabinet's page list, so every piece we make is still on a page.
function printLoneFillers() {
  const sideHas = (wid, sd) => S.cabinets.some(c => c.wall === wid && c.side === sd && !printFiller(c)) || (S.shapes || []).some(s => s.wall === wid && (+s.side || 1) === sd);
  const segD = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0; return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy); };
  const polyD = (P, Q) => Math.min(...[[P, Q], [Q, P]].flatMap(([A, B]) => A.flatMap(p => B.map((b, i) => segD(p, b, B[(i + 1) % B.length])))));
  return S.cabinets.filter(c => printFiller(c) && !sideHas(c.wall, c.side)).map(f => {
    const P = cabPoly(f); if (!P) return null;
    let best = null, bd = 1;
    S.cabinets.forEach(o => { if (o === f || printFiller(o) || o.autoOf) return; const Q = cabPoly(o); if (!Q) return; const d = polyD(P, Q); if (d <= bd) { bd = d; best = o; } });
    return best && { f, by: best };
  }).filter(Boolean);
}

const elevFx = (f, L, side) => side === 1 ? f.off : L - f.off - f.w;
// One wall side's elevation as a page: the drawing with its dimensions, and the cabinets on it listed by number.
function printElevPage(room, { w, side, name }, head) {
  return withRoom(room, () => printQuiet(() => {
    const d = renderElev({ wall: w, side, ...printArea('elev') }); if (!d) return '';
    const L = wg(w).L, cs = S.cabinets.filter(c => c.wall === w.id && c.side === side).sort((a, b) => (a.cat === 'Wall') - (b.cat === 'Wall') || elevX(a, L) - elevX(b, L));
    const lone = printLoneFillers().filter(q => cs.includes(q.by)).map(q => q.f);
    const list = cs.concat(lone).map(c => `<div class="mp-cab"><b>${esc(LBL[c.id] || '')}</b> ${esc(c.name)} <span>${fmtLen(c.w)} W × ${fmtLen(c.h)} H × ${fmtLen(c.d)} D${printNote(c.notes) ? ' · ' + esc(printNote(c.notes).split('\n')[0]) : ''}</span></div>`).join('')
      // The appliances on this wall too (fridge, range, dishwasher, sink), so the builders know the openings they need.
      + fixtList().filter(f => f.wall === w.id && f.side === side && !fixtHole(f) && f.kind !== 'stairhole' && f.kind !== 'furniture').sort((a, b) => elevFx(a, L, side) - elevFx(b, L, side))
        .map(f => `<div class="mp-cab mp-fx"><b>${f.kind === 'stair' ? 'Stairs' : 'Appliance'}</b> ${esc(fixtName(f))} <span>${fmtLen(f.w)} W × ${fmtLen(f.h)} H${f.d ? ' × ' + fmtLen(f.d) + ' D' : ''}</span></div>`).join('');
    return `<section class="mp-page land mp-draw">${head(roomLabel(room), name + ' · ' + fmtLen(L, 1), 'Elevation|' + w.id + '|' + side)}
      <svg class="mp-svg" viewBox="${d.vb}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(name)} elevation">${d.html}</svg>
      ${list ? `<div class="mp-cabs">${list}</div>` : ''}</section>`;
  }));
}

// The room's floor plan, framed to fit the page, with the wall names and cabinet numbers.
function printPlanPage(room, head) {
  return withRoom(room, () => printQuiet(() => {
    const pts = [];
    S.walls.forEach(w => pts.push({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }));
    S.cabinets.forEach(c => { const p = cabPoly(c); if (p) pts.push(...p); });
    if (!pts.length) return '';
    let x0 = Math.min(...pts.map(p => p.x)), x1 = Math.max(...pts.map(p => p.x)), y0 = Math.min(...pts.map(p => p.y)), y1 = Math.max(...pts.map(p => p.y));
    const pad = 30; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    const PA = printArea('plan'), ar = PA.h / PA.w; let vw = x1 - x0; if ((y1 - y0) / vw > ar) vw = (y1 - y0) / ar;
    const view = { x: (x0 + x1) / 2 - vw / 2, y: (y0 + y1) / 2 - vw * ar / 2, w: vw, h: vw * ar };
    const d = renderPlan({ view, ...PA }); if (!d) return '';
    return `<section class="mp-page land mp-draw">${head(roomLabel(room), 'Floor plan')}<svg class="mp-svg" viewBox="${d.vb}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(room.name)} floor plan">${d.html}</svg></section>`;
  }));
}

// 3D pictures come from one hidden viewer, so the room on screen keeps its camera.
let printViewer = null;
const printPics = {};
function printViewer3D() {
  if (!has3D()) return null;
  if (!printViewer) {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-10000px;top:0;width:1500px;height:1000px;pointer-events:none';
    document.body.appendChild(host); printViewer = new Viewer3D(host);
    printViewer.requestRender = () => {};
    // 0.64.123 (Ayden 2026-12-01: print pictures drew the whole joined house, framed wrong, with doorway frames standing
    // in open sides): a printed room is that room alone.
    printViewer.oneRoom = true;
  }
  return printViewer.ok ? printViewer : null;
}
// The room's saved 3D views, or one view from the front corner when none are saved.
// 0.64.535: with Blender renders ticked, a room with no saved views gets its best shots (bestshots.js) instead.
function print3DViews(room, aspect) {
  if ((room.views || []).length) return room.views;
  const best = typeof printBlenderWanted === 'function' && printBlenderWanted() && typeof bestShots === 'function' ? bestShots(room, aspect) : [];
  return best.length ? best.map((s, i) => ({ id: 'best' + i, ...s })) : [{ id: 'iso', name: '3D view' }];
}
// o.real: the realistic look (the cover picture); o.aspect: width / height of the box the picture goes in.
function print3DShot(room, vw, o = {}) {
  const v = printViewer3D(); if (!v) return null;
  // 0.64.517: bigger paper (Tabloid, ARCH: the Visual presentation) gets sharper pictures, up to 2400 wide; Letter stays 1600.
  // 0.64.662 o.scale: a picture zoomed into on a page laid out by hand (printlay.js) is drawn that much bigger, so it stays sharp.
  const pg = typeof mpPaper === 'function' ? mpPaper() : null, W0 = pg ? Math.min(2400, Math.max(1600, Math.round(pg.iw * 96 * 1.5))) : 1600, W = Math.min(4096, Math.round(W0 * (o.scale || 1))), H = Math.round(W / (o.aspect || 1.5));
  v.host.style.width = W + 'px'; v.host.style.height = H + 'px';
  return withRoom(room, () => printQuiet(() => {
    // Printed 3D keeps the walls but cuts away the ones between the camera and the cabinets, and drops the ceiling.
    // 0.64.157 (Ayden 2026-12-01: "can see through the ceiling in print tabs"): the wall pictures are taken from inside
    // the room looking straight at a wall, so they keep the ceiling (it only shows from below, never blocks a view);
    // without it the space over the uppers was the backdrop (dark blue in the evening) with the cans hanging in it.
    const keep = [ui.layers, ui.cutaway, ui.wallOp]; ui.layers = { ...(ui.layers || {}), walls: true, ceiling: true, ...(o.wall ? { labels: o.nums !== false, fasteners: false } : {}) }; ui.cutaway = true; ui.wallOp = 1;
    const real = o.real ?? !!ui.render3d;
    R3 = real;
    // 0.64.603 o.steady (the bid's room pictures, Ayden: "the lighting makes it look weird"): Steady light, one even light.
    v.printSteady = !!o.steady;
    // 0.64.528: What if pictures (o.noGhost) show no ghost option but the ones tried (ghostplans.js).
    const gNone = typeof GPL === 'object' ? GPL.none : false; if (o.noGhost && typeof GPL === 'object') GPL.none = true;
    try { printSceneBuild(v, room, real, o); } finally { R3 = false; [ui.layers, ui.cutaway, ui.wallOp] = keep; if (typeof GPL === 'object') GPL.none = gNone; }
    // o.probe (printPicRun): the scene is built so its textures and models start loading; nothing is drawn. Returns how
    // many are still on their way, so the picture is taken once they are in rather than taken twice.
    if (o.probe) return printSceneLoading(v);
    if (!real) v.setBackground('#ffffff');
    if (!o.wall) printCutaway(v);
    v.resize();
    // o.wall (installer drawings): straight at one wall side, turned a little, framed on that wall's cabinets.
    if (o.wall) printWallCam(v, o.wall, o.aspect || 1.5);
    else if (vw.pos) v.setView(vw); else view3dPreset(v, 'iso');
    // o.fit (the cover): with no saved view, frame the whole kitchen (cabinets, tops and the walls left after the
    // cutaway, not the floor) so all of it fits the picture with a small margin and nothing is cut off.
    if (o.fit && !vw.pos) printFitAll(v, o.aspect || 1.5);
    // 0.64.619 o.focus (bid sheet room pictures, Ayden: "this picture doesnt have a focus on the cabinets"): a view from
    // inside the room turns to the cabinets and narrows its lens until they fill the picture.
    if (o.focus && vw.pos && v.cam && v.cam.isPerspectiveCamera) printFocusCabs(v, o.aspect || 1.5);
    // 0.64.400 o.crop { x, y, s } (fractions of the picture): only that square-scaled part of the same view, drawn at the
    // full picture size (the camera's view offset), for What if pictures closed in on what the option changes.
    if (o.crop) { const c = v.cam, k = o.crop, was = v.afterShot; c.setViewOffset(W, H, k.x * W, k.y * H, k.s * W, k.s * H); v.afterShot = () => { c.clearViewOffset(); if (was) was(); }; }
    // 0.64.408 (Ayden 2026-12-14: "preview pics are too bright and the ceiling is taking the outside color"): the 3D
    // pictures dropped the ceiling, so a picture taken from inside the room (a saved view) showed the sky over the walls
    // (dark blue in the evening) with the cans hanging in it, lighting the room with nothing over it; open doorways
    // showed the same sky. The ceiling now stays whenever the camera is under it (like the wall pictures since 0.64.157),
    // and comes off only for a view from above the room (where it would shade the floor). What shows past an opening
    // (doorways to rooms not in the picture) is the light daytime backdrop at any hour, as on paper it reads as more room.
    printCeilFor(v);
    printNearHide(v);
    if (real) { v.fitShadow(); v.setBackground('#e4e1db'); }
    // 0.64.563 o.prep (printPicRun): everything set as for the picture, then its looks (shader programs) handed to the card
    // to build side by side (preload.js progPrep3) instead of drawn: the list of programs to wait for. Print's viewer is
    // its own WebGL context, so the first pictures of a session built every look one by one inside the draw (seconds on
    // Windows, the page frozen while it did).
    if (o.prep) { let l = null; try { l = typeof progPrep3 === 'function' ? progPrep3(v) : null; } catch (_) {} if (v.afterShot) { v.afterShot(); v.afterShot = null; } return l || []; }
    v.draw();
    if (real) { try { printLastSig = printSceneSig(v, [W, H]); } catch (_) { printLastSig = null; } }
    // 0.64.535: Blender renders for Print (printblender.js): this picture's scene as a .glb for Blender, same camera and size.
    if (o.blender && real && typeof blenderGlbOf === 'function') {
      const glb = blenderGlbOf(o.P, v, W, H);
      if (v.afterShot) { v.afterShot(); v.afterShot = null; }
      return glb;
    }
    // 0.64.152: Photo render in print: the same view, handed to the path tracer (photo.js); the picture comes later.
    if (o.photo && real && typeof photoRender === 'function') {
      const pr = photoRender(v, { P: o.P, width: W, height: H, samples: o.samples || 160, maxSec: o.maxSec || 50, stop: o.stop });
      if (v.afterShot) { v.afterShot(); v.afterShot = null; }
      return pr;
    }
    const url = v.renderer.domElement.toDataURL('image/jpeg', 0.9);
    if (v.afterShot) { v.afterShot(); v.afterShot = null; }
    return url;
  }));
}
// 0.64.558 (Ayden 2026-12-18: "print still freezes when selected and loads very poorly"): every picture built the whole
// room's 3D from nothing, twice (once to start its textures loading, once to take it), so Covered Bridge's 31 pictures
// built a room 72 times. The room built for one picture is now kept for the next picture of the same room: only the
// camera, the cutaway and what that picture hides change, and those are put back first. Built again when the job
// changes (jobRev), Print is opened again, the look is another (realistic or plain, cabinet numbers, ghost options, a What
// if option tried: o.tryKey), or the picture before it was still waiting for models (printSceneKeep.stale).
const printSceneKeep = { key: null, vis: null, base: null, stale: false };
function printSceneBuild(v, room, real, o) {
  const key = [room.id, real ? 1 : 0, JSON.stringify(ui.layers || {}), o.noGhost ? 1 : 0, o.tryKey || '', typeof jobRev === 'number' ? jobRev : 0, o.steady ? 's' : ''].join('|');
  const K = printSceneKeep;
  // 0.64.565: a scene built while models were still being read has plain boxes in their place: it is built again once
  // they are all in (any picture of the room, not only the one whose wait saw them arrive).
  if (K.key === key && K.models && !printModelsLoading()) K.stale = true;
  if (K.key === key && !K.stale && K.vis && v.root) {
    K.vis.forEach((vis, ob) => { ob.visible = vis; });
    v.beforeDraw = K.base; v.afterShot = null;
    v.setReal(R3); return false;
  }
  buildRoomScene(v);
  K.key = key; K.stale = false; K.models = printModelsLoading() > 0; K.base = v.beforeDraw; K.vis = new Map();
  v.root.traverse(ob => K.vis.set(ob, ob.visible));
  return true;
}
const printSceneForget = () => { printSceneKeep.key = null; printSceneKeep.vis = null; printSceneKeep.base = null; };
// 0.64.558 (Ayden 2026-12-18, "weird white line" across the Pantry's Wall 1 picture): the under-cabinet light strip of
// the uppers behind the camera stayed when those uppers were left out (lights are drawn on their own), right in front of
// the lens at eye height. Whatever is still in the picture within 18" of the camera (the camera stands in it or against
// it, so it shows huge or sliced open) is left out of every 3D picture; the walls go by the cutaway.
function printNearHide(v) {
  const cam = v.cam; if (!cam || !cam.isPerspectiveCamera) return;
  cam.updateMatrixWorld(true); v.root.updateMatrixWorld(true);
  const b = new THREE.Box3(), wallish = o => { for (let x = o; x && x !== v.root; x = x.parent) { if (x.visible === false) return true; const u = x.userData || {}; if (u.wall || u.isCeil || (u.cut && !u.beam)) return true; } return false; };
  const hide = [];
  v.root.traverse(m => {
    if (!(m.isMesh || m.isLine || m.isSprite) || !m.visible) return;
    b.setFromObject(m); if (b.isEmpty()) return;
    if (b.max.y - b.min.y < 1 && b.min.y < 0.3) return; // the floor
    // A light's glow strip shows as a bright line across the picture from further off.
    if (printInCamera(cam, b, m.userData.layer === 'lights' ? 36 : 18) && !wallish(m)) hide.push(m);
  });
  // A cabinet or appliance goes whole, not the one part of it that is near.
  const whole = m => { let w = m; for (let x = m; x && x !== v.root; x = x.parent) if (x.userData && (x.userData.cabId || x.userData.fixtId)) w = x; return w; };
  hide.forEach(m => { whole(m).visible = false; });
}
// The ceiling stays in a picture taken from under it and comes off for one taken from above.
function printCeilFor(v) {
  const y = v.cam.position.y;
  v.root.children.forEach(o => { if (!o.userData.isCeil || !o.visible) return;
    const b = new THREE.Box3().setFromObject(o); if (!b.isEmpty() && y > b.max.y - 0.5) o.visible = false; });
}
// Printed 3D: besides the walls whose room side faces away from the camera, hide any wall that stands between the
// camera and the cabinets (the line from the camera to the middle of the cabinets crosses it), whatever the room's shape.
// span (a wall picture): { c, ux, uz, half } a line across the front of the run; every sight line to it is checked, not
// only the one to its middle.
function printCutaway(v, only, span) {
  const base = v.beforeDraw;
  const cb = new THREE.Box3(); v.root.traverse(m => { if (m.isMesh && m.userData.cabId && (!only || only.has(m.userData.cabId))) cb.expandByObject(m); });
  if (cb.isEmpty() && !span) return;
  const c = span ? span.c : cb.getCenter(new THREE.Vector3());
  // 0.64.164 (Ayden 2026-12-02, 7th & Main bath vanity "wall shows in the print view"): a wall standing off to one side
  // between the camera and the run (a tight bath, a wall stub) hid half the picture, as only the line to the middle of
  // the cabinets was checked. A wall picture checks sight lines to points all along the run's front.
  const aims = span ? Array.from({ length: 11 }, (_, i) => { const f = (i / 10 - 0.5) * 2 * span.half; return { x: c.x + span.ux * f, z: c.z + span.uz * f }; }) : [c];
  v.beforeDraw = () => {
    if (base) base();
    const p = v.cam.position;
    v.root.children.forEach(o => {
      const k = o.userData.cut; if (!k || !o.visible || !k.half) return;
      // Where a camera-to-cabinets line meets the wall line: t along the sight line (0..1), s along the wall.
      // 0.64.558 (Ayden 2026-12-18, Covered Bridge Kitchen Wall 2: a wall seen end on stood down the middle of the
      // picture): only walls the sight line crossed were cut away, so a wall running along the sight line (its line
      // met far past its end) stayed, its end square in the picture. A wall goes when a sight line passes through it at
      // all: within half its thickness (and an inch) of its middle line, anywhere along it.
      // 0.64.567 (Ayden 2026-12-18, Covered Bridge Pantry Wall 2 picture: "this wall is gone"): the sight line to the end
      // of the run passed 3" past the END of the jog wall beside it (Wall 4, standing back from the corner) without ever
      // crossing it, and that "near" counted, so the wall behind the uppers went and they hung on the backdrop. Near only
      // counts along the wall's length (its ends pulled in by the same margin); a sight line through its end still crosses it.
      const r = (k.thick || 4) / 2 + 1, ax = k.x - k.ux * k.half, az = k.z - k.uz * k.half, bx = k.x + k.ux * k.half, bz = k.z + k.uz * k.half;
      const e = Math.min(r, k.half / 2), sx = ax + k.ux * e, sz = az + k.uz * e, tx = bx - k.ux * e, tz = bz - k.uz * e;
      if (aims.some(a => { const qx = p.x + (a.x - p.x) * 0.97, qz = p.z + (a.z - p.z) * 0.97;
        return printSegDist(p.x, p.z, qx, qz, ax, az, bx, bz) === 0 || printSegDist(p.x, p.z, qx, qz, sx, sz, tx, tz) < r; })) o.visible = false;
    });
  };
}
// The least distance between segments p1-p2 and p3-p4 (plan, inches): 0 when they cross.
function printSegDist(x1, y1, x2, y2, x3, y3, x4, y4) {
  const cross = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d1 = cross(x3, y3, x4, y4, x1, y1), d2 = cross(x3, y3, x4, y4, x2, y2), d3 = cross(x1, y1, x2, y2, x3, y3), d4 = cross(x1, y1, x2, y2, x4, y4);
  if (((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0))) return 0;
  const pt = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)); return Math.hypot(ax + dx * t - px, ay + dy * t - py); };
  return Math.min(pt(x1, y1, x3, y3, x4, y4), pt(x2, y2, x3, y3, x4, y4), pt(x3, y3, x1, y1, x2, y2), pt(x4, y4, x1, y1, x2, y2));
}
// Aim a perspective camera at the middle of the cabinets it sees and close the lens in until they fill the picture
// (8% margin). Only ever narrows: a view that already fits stays as it was. Lens no tighter than 28°.
function printFocusCabs(v, aspect) {
  const cam = v.cam, box = new THREE.Box3(), b = new THREE.Box3(), pts = [];
  const seen = o => { for (let x = o; x; x = x.parent) if (x.visible === false) return false; return true; };
  v.root.updateMatrixWorld(true);
  v.root.traverse(m => { if (m.isMesh && m.userData.cabId && seen(m)) { b.setFromObject(m); if (!b.isEmpty()) { box.union(b); [b.min, b.max].forEach(a => [b.min, b.max].forEach(c => [b.min, b.max].forEach(d => pts.push(new THREE.Vector3(a.x, c.y, d.z))))); } } });
  if (box.isEmpty()) return;
  const mid = box.getCenter(new THREE.Vector3());
  cam.lookAt(mid); if (v.controls) v.controls.target.copy(mid);
  cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  let need = 0;
  for (const p of pts) { const q = p.clone().applyMatrix4(cam.matrixWorldInverse); if (q.z >= -1) continue; const n = p.clone().project(cam); need = Math.max(need, Math.abs(n.x), Math.abs(n.y)); }
  need = Math.min(1, need * 1.08); if (!(need > 0) || need >= 0.98) { if (v.controls) v.controls.update(); return; }
  const t = Math.tan(cam.fov * Math.PI / 360) * need;
  cam.fov = Math.max(28, Math.atan(t) * 360 / Math.PI); cam.updateProjectionMatrix();
  if (v.controls) v.controls.update(); cam.lookAt(mid);
}
function printFitAll(v, aspect) {
  const cb = new THREE.Box3(); v.root.traverse(m => { if (m.isMesh && m.userData.cabId) cb.expandByObject(m); });
  if (cb.isEmpty()) return;
  v.lookBox(cb, typeof roomViewDir === 'function' ? roomViewDir(1.15, Math.SQRT2) : { x: -1, y: 1.15, z: 1 });
  v.root.updateMatrixWorld(true);
  if (v.beforeDraw) v.beforeDraw(); // the cutaway hides the walls in front for this camera
  const cam = v.cam; cam.updateMatrixWorld(true);
  const inv = cam.matrixWorldInverse.clone(), pts = [], b = new THREE.Box3(), q = new THREE.Vector3();
  // 0.64.125 (Ayden 2026-12-01: "i want the main views to be closer to the main part of the design per room"): framed
  // on the cabinets, tops and appliances only; the walls round them (and their doorways and windows) may run off the
  // edge of the picture.
  const seen = o => { for (let x = o; x; x = x.parent) { if (x.visible === false || (x.userData && (x.userData.noBounds || x.userData.wall || x.userData.cut || x.userData.wallDetail))) return false; } return true; };
  v.root.traverse(m => {
    if (!m.isMesh || m.isSprite || !seen(m)) return;
    b.setFromObject(m); if (b.isEmpty()) return;
    const sz = b.getSize(q.clone());
    if (!m.userData.cabId && sz.y < 0.6 && b.min.y < 0.3 && sz.x * sz.z > 4000) return; // the floor
    [b.min.x, b.max.x].forEach(x => [b.min.y, b.max.y].forEach(y => [b.min.z, b.max.z].forEach(z => pts.push(new THREE.Vector3(x, y, z).applyMatrix4(inv)))));
  });
  if (!pts.length) return;
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  // Slide the camera sideways so the kitchen sits in the middle, then size the view to fit it.
  const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
  const shift = right.multiplyScalar((x0 + x1) / 2).add(up.multiplyScalar((y0 + y1) / 2));
  cam.position.add(shift); v.controls.target.add(shift);
  v.orthoH = Math.max(y1 - y0, (x1 - x0) / aspect) * 1.08; v.ortho.zoom = 1;
  cam.lookAt(v.controls.target); v.controls.update(); v.resize();
}
// Furniture and 3D models (tables, chairs, stools): not the shop's work, never shown in front of it.
const printFurniture = o => { let y = false; o.traverse(m => { const id = m.userData && m.userData.fixtId; if (!y && id) { const f = fixtList().find(q => q.id === id); if (f && (f.kind === 'furniture' || f.kind === 'model')) y = true; } }); return y; };
// The part of the picture box b covers, seen by camera cam: { x0, x1, y0, y1 } in -1..1, or null when none of it is in
// front of the camera. Corners behind the camera count as at its near plane (the piece reaches past the picture's edge).
function printScreenRect(cam, b) {
  const inv = cam.matrixWorldInverse, P = cam.projectionMatrix, q = new THREE.Vector3(), out = { x0: 1, x1: -1, y0: 1, y1: -1 };
  let any = false;
  [b.min.x, b.max.x].forEach(x => [b.min.y, b.max.y].forEach(y => [b.min.z, b.max.z].forEach(z => {
    q.set(x, y, z).applyMatrix4(inv); if (q.z > -1) q.z = -1; else any = true;
    q.applyMatrix4(P); out.x0 = Math.min(out.x0, q.x); out.x1 = Math.max(out.x1, q.x); out.y0 = Math.min(out.y0, q.y); out.y1 = Math.max(out.y1, q.y);
  })));
  if (!any) return null;
  ['x0', 'y0'].forEach(k => { out[k] = Math.max(-1, out[k]); }); ['x1', 'y1'].forEach(k => { out[k] = Math.min(1, out[k]); });
  return out.x1 > out.x0 && out.y1 > out.y0 ? out : null;
}
// Does box b reach within d" in front of camera cam, inside the picture (the camera stands in it, or so close that the
// picture would show it sliced open)?
function printInCamera(cam, b, d) {
  // 0.64.563 (Ayden 2026-12-18: "keeps removing the bench"): first how near the box really comes to the camera. The box
  // turned into the camera's space is the box round its turned corners, much bigger for a long piece seen at an angle (the
  // bay banquette's seat, 47" off, counted as within 18").
  if (b.distanceToPoint(cam.position) > d) return false;
  const n = b.clone().applyMatrix4(cam.matrixWorldInverse); // camera space: looking down -z
  if (n.min.z > 0) return false; // all of it behind the camera
  if (n.max.z < -d) return false;
  // At distance d the picture is this wide and high; the box must reach into it.
  const t = Math.tan((cam.fov || 50) * Math.PI / 360), hh = t * d, hw = hh * (cam.aspect || 1.5);
  return n.max.x > -hw && n.min.x < hw && n.max.y > -hh && n.min.y < hh;
}
// One wall side in 3D for the installers: the camera in front of the wall, turned a little and looking down a little,
// framed on that wall's cabinets and appliances; walls between the camera and them are cut away.
function printWallCam(v, ws, aspect) {
  const { w, side } = ws, ids = new Set(S.cabinets.filter(c => c.wall === w.id && c.side === side).map(c => c.id));
  // Furniture and models standing by a wall (a table and chairs at the bench) are not what the picture is of.
  const fx = new Set(fixtList().filter(f => f.wall === w.id && f.side === side && !fixtHole(f) && f.kind !== 'furniture' && f.kind !== 'model').map(f => f.id));
  // 0.64.130 (check 2026-12-01): panels and other shapes on the wall count too, and a wall with only a doorway or window
  // is framed on that opening. Before, such a wall printed the whole room from the corner under that wall's name.
  const shp = new Set((S.shapes || []).filter(x => x.wall === w.id && x.side === side).map(x => x.id));
  v.root.updateMatrixWorld(true);
  const box = new THREE.Box3(), take = m => ids.has(m.userData.cabId) || fx.has(m.userData.fixtId) || shp.has(m.userData.shapeId);
  v.root.traverse(m => { if (m.isMesh && take(m)) box.expandByObject(m); });
  if (box.isEmpty()) { fixtList().filter(f => f.wall === w.id).forEach(f => fx.add(f.id)); v.root.traverse(m => { if (m.isMesh && fx.has(m.userData.fixtId)) box.expandByObject(m); }); }
  if (box.isEmpty()) { view3dPreset(v, 'iso'); return; }
  // Taken from inside the room, standing back from the wall at about eye height (Ayden 2026-11-24: the 3D pictures need
  // the walls), so the wall and the walls at its ends show as they will be. Walls between the camera and the cabinets
  // (a room shallower than the camera needs) are cut away.
  const g = wg(w), nx = g.n.x * side, nz = g.n.y * side, c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const W = Math.abs(g.u.x) * sz.x + Math.abs(g.u.y) * sz.z + 12, H = sz.y + 14, front = (Math.abs(nx) * sz.x + Math.abs(nz) * sz.z) / 2;
  // How deep the room is in front of this wall: the first wall the line out from the cabinets meets.
  let depth = Infinity;
  const walls = []; v.root.children.forEach(o => { if (o.userData.cut) walls.push(o); });
  const rc = new THREE.Raycaster(new THREE.Vector3(c.x + nx * (front + 1), Math.min(60, c.y), c.z + nz * (front + 1)), new THREE.Vector3(nx, 0, nz).normalize());
  const hit = rc.intersectObjects(walls, true)[0]; if (hit) depth = hit.distance + front + 1;
  const p = v.persp, keepFov = p.fov; let fov = 50;
  const need = f => { const t = Math.tan(f * Math.PI / 360); return Math.max(H / 2 / t, W / 2 / (t * aspect)) + front; };
  // Stand back far enough to see the whole wall; in a tight room, widen the view (up to 75°) before going outside it.
  while (need(fov) > depth - 8 && fov < 75) fov += 5;
  const D = need(fov);
  v.setMode('persp'); p.fov = fov; p.updateProjectionMatrix();
  // 0.64.126 (Ayden 2026-12-01: "i want the elevation view renders to look down on those cabinets at an angle to avoid
  // only seeing the countertop"): a run of base cabinets (an island, a counter run) is seen from well above its top,
  // looking down onto it; taller runs keep the eye-height view.
  // 0.64.128 (Ayden: "base 3d views are so zoomed out now"): the camera keeps its distance and only tips down 30°
  // (it used to rise straight up from where it stood, which put it much further away).
  const low = box.max.y < 54, tilt = Math.PI / 6, Dh = low ? front + (D - front) * Math.cos(tilt) : D;
  // 0.64.157: never above the ceiling (it shows only from below): a base run's raised camera stays just under it.
  const ceilH = Math.max(...S.walls.map(w => w.height || 96));
  const eye = Math.min(low ? c.y + 3 + (D - front) * Math.sin(tilt) : Math.max(c.y, 54), ceilH - 4);
  v.cam = p; v.controls.object = p;
  v.controls.target.set(c.x, c.y + 3, c.z);
  p.position.set(c.x + nx * Dh, eye, c.z + nz * Dh);
  p.lookAt(v.controls.target); v.controls.update(); v.resize();
  // What stands between the camera and the run is left out of the picture: a cabinet or a chair in front of the run, an
  // island between, the run across the room the camera backs into. 0.64.558 (Ayden 2026-12-18, Covered Bridge Wall 5: a
  // chair filled the picture, and "it cuts off the bench even though that is in frame"): this was decided by where things
  // stand along the wall's normal only, so a chair 13" in front of the run stayed while the bench's other half, running
  // off along the next wall towards the camera, was taken out. Now by what the camera sees, and by what joins what:
  // - furniture and models (tables, chairs, stools) in front of the run go when they cover part of it (0.64.563: a
  //   cushion on the bench, a chair off to the side stay);
  // - what joins the run (the bench round the corner, the next run of an L or U, touching it or touching what does)
  //   stays whole;
  // - anything else in front of the run goes, with all that touches it, when it covers part of the run in the picture;
  // - and whatever is within 18" of the camera (printNearHide).
  // 0.64.563 (Ayden 2026-12-18: "keeps removing the bench", "keeps cutting off surroundings even though they are in
  // LOS"): what joins the run is never taken out now, however far it reaches towards the camera (the bay banquette's
  // angled ends were taken as a peninsula, its thin front panels as loose boards), and nothing is taken out only for
  // standing in the near part of the room: only what covers the run, or is at the camera.
  p.updateMatrixWorld(true);
  const ob = new THREE.Box3(), mine = o => { let y = false; o.traverse(m => { if (take(m)) y = true; }); return y; };
  const run = printScreenRect(p, box), runA = run ? (run.x1 - run.x0) * (run.y1 - run.y0) : 0;
  // Where the run's front really is along the wall's normal (its box is square to the house, so on a wall at an angle
  // the box reaches well past the fronts).
  const fr = S.cabinets.filter(cb => ids.has(cb.id)).flatMap(cb => (typeof cabPoly === 'function' && cabPoly(cb)) || []).map(q => (q.x - c.x) * nx + (q.y - c.z) * nz);
  const runFront = fr.length ? Math.max(...fr) : front;
  const items = [], runBoxes = [];
  v.root.children.forEach(o => {
    // Ceiling beams count (a beam over a doorway the camera looks through).
    if ((o.userData.cut && !o.userData.beam) || (o.userData.noBounds && !o.userData.beam) || o.isLight || !o.visible) return;
    const b = new THREE.Box3().setFromObject(o); if (b.isEmpty()) return;
    const s3 = b.getSize(new THREE.Vector3()); if (s3.y < 1 && b.min.y < 0.3) return; // the floor
    if (mine(o)) { runBoxes.push(b.clone().expandByScalar(2)); return; }
    const ps = [b.min.x, b.max.x].flatMap(x => [b.min.z, b.max.z].map(z => (x - c.x) * nx + (z - c.z) * nz)), mid = (Math.min(...ps) + Math.max(...ps)) / 2;
    items.push({ o, b, mid, furn: printFurniture(o), beam: !!o.userData.beam });
  });
  // Joined to the run: touching it, or touching something that is (not a beam; furniture only off the floor, a cushion
  // on the bench, not a chair pulled up to it).
  const joined = new Set(), grow = b => b.clone().expandByScalar(2);
  let todo = runBoxes.slice();
  while (todo.length) { const nx2 = []; items.forEach(it => { if (joined.has(it) || it.beam || (it.furn && it.b.min.y < 6)) return; if (todo.some(b => b.intersectsBox(it.b))) { joined.add(it); nx2.push(grow(it.b)); } }); todo = nx2; }
  const hide = new Set();
  items.forEach(it => {
    if (printInCamera(p, it.b, 18)) { hide.add(it); return; }
    if (it.mid < runFront + 2) return; // beside or behind the run
    const r = printScreenRect(p, it.b); if (!r || !run) return;
    const ov = Math.max(0, Math.min(r.x1, run.x1) - Math.max(r.x0, run.x0)) * Math.max(0, Math.min(r.y1, run.y1) - Math.max(r.y0, run.y0));
    // Part of the run's L or U stays, unless it is a peninsula across the front of the run (well out from it, covering
    // a good part of it: Covered Bridge's Scullery Wall 3).
    if (joined.has(it)) return;
    if (ov > runA * 0.04) hide.add(it);
  });
  // What touches a piece that goes, and is not joined to the run, goes with it (its end panels, fillers, top, apron front,
  // drawn on their own, stood as loose boards once their cabinet was gone).
  todo = [...hide].filter(it => !it.furn).map(it => grow(it.b));
  while (todo.length) { const nx2 = []; items.forEach(it => { if (hide.has(it) || it.furn || it.beam || joined.has(it)) return; if (todo.some(b => b.intersectsBox(it.b))) { hide.add(it); nx2.push(grow(it.b)); } }); todo = nx2; }
  hide.forEach(it => { it.o.visible = false; });
  // The line across the front of what's pictured, 3" in from each end (so the walls at the ends of a niche stay).
  const fc = new THREE.Vector3(c.x + nx * front, c.y, c.z + nz * front), ul = Math.hypot(g.u.x, g.u.y) || 1;
  printCutaway(v, ids.size ? ids : null, { c: fc, ux: g.u.x / ul, uz: g.u.y / ul, half: Math.max(0, (W - 12) / 2 - 3) });
  v.afterShot = () => { p.fov = keepFov; p.updateProjectionMatrix(); };
}
// 0.64.124 (Ayden 2026-12-01: "an option in the print area to add more pictures, where it get elevation views as 3d
// renders as well"): real = the same wall picture in the Realistic look (light, shadows, textures), no cabinet numbers.
function printWall3DPage(room, ws, head, real) {
  const PA = printArea('plan'), aspect = PA.w / PA.h, key = room.id + '|wall|' + ws.w.id + '|' + ws.side + '|' + aspect.toFixed(2) + (real ? '|real' : '');
  const url = printPic(key, x => print3DShot(room, { id: 'wall' }, { aspect, real: !!real, wall: ws, nums: !real, ...x }), !!real, aspect);
  if (!url) return '';
  return `<section class="mp-page land mp-draw">${head(roomLabel(room), ws.name + (real ? ' · 3D render' : ' · 3D'), 'Wall 3D|' + ws.w.id + '|' + ws.side + (real ? '|render' : ''))}<div class="mp-pic"><img src="${url}" alt="${esc(room.name)} ${esc(ws.name)} in 3D" data-pic="${esc(key)}"></div></section>`;
}

/* ----- Install list (Installer drawings): every cabinet to hang or set, wall by wall, with where it goes and what goes
   with it, a box to tick, then the appliances, molding and tops. No prices. ----- */
function printInstallPage(room, head, pr = {}) {
  // In the order they go in (Ayden 2026-11-24): base and tall cabinets, uppers, fillers, panels, molding, then the rest
  // (appliances, shelves and other products, countertops). Each section is sorted wall by wall, left to right.
  return withRoom(room, () => {
    const tbl = (h, rows) => `<table class="t mp-t mp-inst"><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
    const ps = typeof priceSheet === 'function' ? priceSheet() : null, who = ps && typeof roomInstaller === 'function' ? roomInstaller(ps, room) : null;
    const wn = id => wall(id) ? wallName(wall(id)) + '' : 'Not on a wall', wi = id => { const i = S.walls.findIndex(w => w.id === id); return i < 0 ? 999 : i; };
    // Where a thing starts from the left end of its wall as you face it (the inside face of the wall at that end).
    const fromLeft = (wallId, side, x0, w) => { const ww = wall(wallId); if (!ww) return null; const L = wg(ww).L, f = wallFaces(wallId, side), eL = side === 1 ? f.lo : L - f.hi; return Math.max(0, (side === 1 ? x0 : L - x0 - w) - eL); };
    const cl = c => fromLeft(c.wall, c.side, c.off, c.w);
    const order = (a, b) => wi(a.wall) - wi(b.wall) || (a.side || 1) - (b.side || 1) || (cl(a) ?? 0) - (cl(b) ?? 0);
    // By the product's classification (Products page), then by name for cabinets without a library product.
    const grp = c => { const l = c.libId && typeof libItem === 'function' && libItem(c.libId); return l && typeof libGroup === 'function' ? libGroup(l) : ''; };
    const isTrim = c => grp(c) === 'filler' && /mold|trim/i.test(c.name || '') || grp(c) === 'molding';
    const isFiller = c => !isTrim(c) && (grp(c) === 'filler' || /filler/i.test(c.name || ''));
    // Standing panels (Support Panel, Mozaik's TEP/BEP end panels) are panels, not specialty products.
    const isPanel = c => !isTrim(c) && !isFiller(c) && (!!c.autoOf || grp(c) === 'panel' || c.libId === 'made-panel' || c.libId === 'made-apfront' || (typeof EP_RE !== 'undefined' && EP_RE.test(String(c.name || '').trim())) || /panel/i.test(c.name || '') && !/door|front/i.test(c.name || ''));
    const isOther = c => !isTrim(c) && !isFiller(c) && !isPanel(c) && ((typeof isSpecialty === 'function' && isSpecialty(c)) || c.made || c.noCount);
    const all = S.cabinets.slice().sort(order), cabs = all.filter(c => !isTrim(c) && !isFiller(c) && !isPanel(c) && !isOther(c));
    const box = '<td class="mp-box"></td>', H8 = ['✓', '#', 'Cabinet', 'Wall', 'W × H × D', 'From left', 'Bottom', 'Top', 'Notes'];
    const cabRow = (c, note) => `<tr>${box}<td><b>${esc(LBL[c.id] || '')}</b></td><td>${esc(typeof epName === 'function' ? epName(c.name) : c.name)}</td><td>${esc(wn(c.wall))}</td><td>${fmtLen(c.w)} × ${fmtLen(c.h)} × ${fmtLen(c.d)}</td><td>${cl(c) == null ? '' : fmtLen(cl(c))}</td><td>${c.elev > 0.01 ? fmtLen(c.elev) : 'Floor'}</td><td>${fmtLen((c.elev || 0) + c.h)}</td><td>${esc(note ?? printNote(c.notes).split('\n')[0])}</td></tr>`;
    // Heading and table in one block, so a heading never sits alone at the bottom of a sheet (mpPaginate keeps it with its rows).
    const sec = (h, rows, cols = H8) => rows.length ? `<div class="mp-instsec"><h4 class="mp-muh mp-insth">${h}</h4>${tbl(cols, rows)}</div>` : '';
    const base = cabs.filter(c => c.cat !== 'Wall').map(c => cabRow(c)), upper = cabs.filter(c => c.cat === 'Wall').map(c => cabRow(c));
    // Fillers: the automatic ones beside cabinets, then filler products placed on their own.
    const fl = [];
    all.filter(c => !c.autoOf && wall(c.wall)).forEach(c => {
      const ftk = c.cat === 'Wall' || !hasToe(c) ? 0 : effParams(c).toeKickHeight;
      fillersMade(c).forEach(f => fl.push(`<tr>${box}<td></td><td>Filler ${f.end === 'L' ? 'left' : 'right'} of <b>${esc(LBL[c.id] || '')}</b></td><td>${esc(wn(c.wall))}</td><td>${fmtLen(f.gap)} W × ${fmtLen((f.h || c.h) - ftk)} H</td><td>${fmtLen(fromLeft(c.wall, c.side, f.a0, f.gap) ?? 0)}</td><td>${c.elev > 0.01 ? fmtLen(c.elev) : 'Floor'}</td><td>${fmtLen((c.elev || 0) + (f.h || c.h))}</td><td></td></tr>`));
    });
    all.filter(isFiller).forEach(c => fl.push(cabRow(c)));
    // Panels: end panel pieces, panels drawn on a cabinet's end, and panel products.
    const pn = [];
    all.filter(c => !c.autoOf && !isPanel(c)).forEach(c => ['L', 'R'].forEach(e => { if (!S.cabinets.some(k => k.autoOf === c.id && k.autoEnd === e) && hasPanel(c, e)) pn.push(`<tr>${box}<td></td><td>End panel ${e === 'L' ? 'left' : 'right'} of <b>${esc(LBL[c.id] || '')}</b></td><td>${esc(wn(c.wall))}</td><td>${fmtLen(c.h)} H × ${fmtLen(c.d)} D</td><td></td><td>${c.elev > 0.01 ? fmtLen(c.elev) : 'Floor'}</td><td>${fmtLen((c.elev || 0) + c.h)}</td><td></td></tr>`); }));
    all.filter(isPanel).forEach(c => pn.push(cabRow(c, c.autoOf ? `End panel ${c.autoEnd === 'L' ? 'left' : 'right'} of ${LBL[c.autoOf] || ''}` : undefined)));
    // Molding in feet (Ayden 2026-11-24), each run and the total of each kind.
    const ft = n => `${(n / 12).toFixed(1)} ft`, runs = moldingRuns().slice().sort((a, b) => wi(a.wall) - wi(b.wall)), mTot = {};
    runs.forEach(r => { const k = r.m.name || 'Molding'; mTot[k] = (mTot[k] || 0) + r.len; });
    const md = runs.map(r => `<tr>${box}<td>${esc(r.m.name || 'Molding')}</td><td>${esc(wn(r.wall))}</td><td><b>${ft(r.len)}</b> <span class="muted">(${fmtLen(r.len)}${r.lret ? `, L: ${fmtLen(r.h)} face + ${fmtLen(r.lret)} return` : ''}${r.retS || r.retE ? `, ${[r.retS, r.retE].filter(Boolean).length === 2 ? 'both ends return' : 'one end returns'}` : ''})</span></td></tr>`)
      .concat(Object.entries(mTot).map(([k, n]) => `<tr class="mp-insttot"><td></td><td>Total ${esc(k)}</td><td></td><td><b>${ft(n)}</b></td></tr>`));
    // The rest: shelves, hoods and other products, appliances, countertops.
    const other = all.filter(isOther).map(c => cabRow(c));
    const fx = fixtList().filter(f => wall(f.wall) && !fixtHole(f) && f.kind !== 'stairhole' && f.kind !== 'furniture').sort((a, b) => wi(a.wall) - wi(b.wall)).map(f => `<tr>${box}<td>${esc(fixtName(f))}</td><td>${esc(wn(f.wall))}</td><td>${fmtLen(f.w)} W × ${fmtLen(f.h)} H${f.d ? ' × ' + fmtLen(f.d) + ' D' : ''}</td></tr>`);
    // Countertops only when the shop makes them (Ayden 2026-11-24): the Print pick 'insttops', and never when the room's
    // tops are priced at $0 (by others).
    // 0.64.114: wood tops are always the shop's own (their own $/sq ft, not the room's stone price).
    const topsOurs = (pr.items || []).includes('insttops'), stoneOurs = !(ps && typeof topSqFor === 'function' && !(topSqFor(ps, room) > 0));
    const tp = !topsOurs ? [] : countertopRuns().filter(t => t.on && t.priced && !(typeof topByOthers === 'function' && topByOthers(t.tpl)) && (stoneOurs || (typeof topShopMade === 'function' ? topShopMade(t.tpl) : woodTop(t.tpl)))).sort((a, b) => wi(a.wall) - wi(b.wall)).map(t => `<tr>${box}<td>Countertop${t.tpl && mat(t.tpl.mat) ? ' · ' + esc(mat(t.tpl.mat).name) : ''}</td><td>${esc(wn(t.wall))}</td><td>${fmtLen(t.len)} long${t.bs > 0 ? `, ${fmtLen(t.bs)} backsplash` : ''}</td></tr>`);
    const H4 = ['✓', 'What', 'Wall', 'Size'];
    // Trim products (C mold, ceiling trim) go with the molding.
    all.filter(isTrim).forEach(c => md.unshift(`<tr>${box}<td><b>${esc(LBL[c.id] || '')}</b> ${esc(c.name)}</td><td>${esc(wn(c.wall))}</td><td><b>${ft(c.w)}</b> <span class="muted">(${fmtLen(c.w)}, ${fmtLen(c.elev || 0)} off the floor)</span></td></tr>`));
    if (!base.length && !upper.length && !fl.length && !pn.length && !other.length) return '';
    // Each group on its own sheet (Ayden 2026-11-24: "all base in one page, all uppers in one page dont mix the cabinets");
    // a group too long for one sheet runs onto the next (mpPaginate). Fillers and panels share a sheet, the rest share one.
    const sheets = [['Base and tall cabinets', sec('1. Base and tall cabinets', base)], ['Upper cabinets', sec('2. Upper cabinets', upper)],
      ['Fillers and panels', sec('3. Fillers', fl) + sec('4. Panels', pn)], ['Molding', sec('5. Molding', md, H4)],
      ['Products, appliances and tops', sec('6. Hoods, shelves and other products', other) + sec('7. Appliances', fx, H4) + sec('8. Countertops', tp, H4)]].filter(([, h]) => h);
    return sheets.map(([what, body], i) => `<section class="mp-page mp-flow mp-draw mp-instp">${head(roomLabel(room), 'Install list · ' + what)}
      ${i === 0 ? `<h3 class="mp-nh">Install list${who ? ` <span class="muted">· ${esc(who.name)}</span>` : ''}</h3>
      <div class="mp-instnote muted">From left is measured from the left end of the wall as you face it (the inside face of the wall at that end). Heights are off the finished floor.</div>` : ''}${body}</section>`).join('');
  });
}

// Pictures are kept while Print is open; each remembers how to take itself again once textures have loaded.
const printShots = {};
// photo: this picture can be made again as a Photo render (Print's "Photo render the realistic pictures").
const printPhotoKeys = new Set();
function printPic(key, shot, photo, aspect, now) {
  // Each shot notes the fingerprint of what it showed (printSceneSig), so a photo render of it can be found again.
  printShots[key] = x => { printLastSig = null; printLastPending = false; const r = shot(x); if (printLastSig) { printSceneSigs[key] = printLastSig; printScenePending[key] = printLastPending; } return r; };
  if (photo) printPhotoKeys.add(key);
  // Photo render unticked: a photo already in this picture goes back to the plain realistic picture.
  if (photo && printPhotoDone.has(key) && (!printPhotoWanted() || printPhotoSkip.has(key))) { printPhotoDone.delete(key); delete printPics[key]; delete printLateDone[key]; }
  // 0.64.402 (Ayden 2026-12-14: "the print is so so slow"): every picture was taken while the preview was being made,
  // all of them before any page showed, with its textures and models still loading, and then all taken again 0.9 s later
  // once they had loaded (twice the work, the app frozen both times). Now the pages show at once with a light "Drawing
  // the 3D picture" box in each picture's place, and the pictures are taken one at a time behind it (printPicRun), each
  // once, after what it shows has loaded.
  // now: the picture is needed right away (the What if pictures are compared to decide their pages): taken here, and
  // taken once more behind the pages only if something in it was still loading.
  if (!printPics[key] && now) {
    try { printPics[key] = printShots[key](); } catch (_) { printPics[key] = null; }
    if (printPics[key] && !printScenePending[key]) printLateDone[key] = true; else if (printPics[key]) printPicLater(key);
  }
  if (!printPics[key]) {
    if (!printViewer3D()) return null;
    printPicLater(key);
    return printPicWait(aspect);
  }
  return printPics[key];
}
// The box shown where a picture is still being drawn, the picture's shape.
function printPicWait(aspect) {
  const W = 1600, H = Math.round(W / (aspect || 1.5));
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#f4f3f0"/><text x="${W / 2}" y="${H / 2}" font-family="sans-serif" font-size="44" fill="#8a8780" text-anchor="middle">Drawing the 3D picture…</text></svg>`);
}

function print3DPages(room, head) {
  const PA0 = printArea('plan');
  return print3DViews(room, PA0.w / PA0.h).map(vw => {
    const PA = printArea('plan'), aspect = PA.w / PA.h, key = room.id + '|' + vw.id + '|' + aspect.toFixed(2);
    if (typeof printBlenderKey === 'function') printBlenderKey(key + '|real');
    const url = printPic(key + '|real', x => print3DShot(room, vw, { aspect, fit: true, real: true, ...x }), true, aspect);
    if (!url) return '';
    return `<section class="mp-page land mp-draw">${head(roomLabel(room), vw.name || '3D view', '3D view|' + vw.id)}<div class="mp-pic"><img src="${url}" alt="${esc(room.name)} ${esc(vw.name || '3D view')}" data-pic="${esc(key + '|real')}"></div></section>`;
  }).join('');
}
// The pictures still to take, in page order; taken one at a time so the pages stay usable meanwhile.
let printLateDone = {};
const printQueue = []; let printQueueRun = null, printQueueAll = 0;
function printPicLater(key) {
  if (!printQueue.includes(key)) { printQueue.push(key); printQueueAll++; }
  if (!printQueueRun) printQueueRun = printPicRun().finally(() => { printQueueRun = null; printQueueAll = 0; printBarNote(); if (printQueue.length) printPicLater(printQueue.shift()); });
}
// Print and Save PDF wait for this, so no page goes out with a picture still being drawn.
function printPicsReady() { return printQueueRun || Promise.resolve(); }
const printOpen = () => { const el = document.getElementById('multiprint'); return !!(el && !el.hidden); };
async function printPicRun() {
  const nap = ms => new Promise(res => setTimeout(res, ms));
  // Textures or models that never arrive (a missing file) hold the pictures up for 10 s at most in all.
  const until = performance.now() + 10000;
  await nap(30);
  let n = 0;
  while (printQueue.length) {
    if (!printOpen()) { printQueue.length = 0; break; }
    const k = printQueue.shift();
    const imgs = () => document.querySelectorAll(`img[data-pic="${CSS.escape(k)}"]`);
    if (printLateDone[k] || !printShots[k] || !imgs().length) continue;
    n++; printBarNote(`Drawing the 3D pictures: ${Math.min(n, printQueueAll)} of ${printQueueAll}…`);
    let left = 0; try { left = printShots[k]({ probe: true }) || 0; } catch (_) {}
    // Models still on their way are not in the scene built: it is built again for the picture once they are in.
    // (Pictures still loading are: they show in the scene built as they come in.)
    if (left && printModelsLoading()) printSceneKeep.stale = true;
    while (left && performance.now() < until) { await nap(150); try { left = printSceneLoading(printViewer); } catch (_) { left = 0; } }
    // 0.64.563: the picture's looks built by the card side by side first (6 s at most), the page free meanwhile.
    await printProgWait(k);
    let url = null; try { url = printShots[k](); } catch (_) {}
    printPics[k] = url; printLateDone[k] = true;
    imgs().forEach(i => { if (url) i.src = url; else { const p = i.closest('.mp-pic'); i.remove(); if (p) p.textContent = 'The 3D picture could not be drawn here.'; } });
    if (/\|wi\|/.test(k)) printWiSettle();
    await nap(0);
  }
  // Photos already made of these pictures (nothing in them changed) go straight in; new ones wait for the button.
  if (printOpen()) await printPhotoKept();
  // 0.64.535: Blender renders of these pictures go in over them (printblender.js).
  if (printOpen() && typeof printBlenderKept === 'function') await printBlenderKept();
}
// 0.64.563 (Ayden 2026-12-18: "print still freezes when starting it"): the looks a picture needs, handed to the card ahead
// (print3DShot o.prep) and waited for without holding the page. A card that can't build them side by side builds them in
// the hand-over, as the draw did before.
async function printProgWait(k) {
  let list = []; try { list = printShots[k]({ prep: true }) || []; } catch (_) { list = []; }
  const v = printViewer, r = v && v.renderer; if (!list.length || !r || typeof progExt3 !== 'function') return;
  const ext = progExt3(r), gl = r.getContext(); if (!ext) return;
  const t0 = performance.now();
  while (performance.now() - t0 < 6000 && !list.every(p => !p.program || gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR))) await new Promise(res => setTimeout(res, 30));
}
// Textures whose picture hasn't loaded yet and models still being read, for the scene in viewer v.
function printSceneLoading(v) {
  if (!v || !v.scene) return 0;
  let n = 0; const seen = new Set();
  const tex = t => {
    if (!t || !t.isTexture || seen.has(t) || t.isRenderTargetTexture || t.isDataTexture) return; seen.add(t);
    const im = t.image;
    // A picture that failed has finished too (complete, no size): it is not waited for.
    const ok = im && !im.cdLate && (typeof HTMLImageElement !== 'undefined' && im instanceof HTMLImageElement ? im.complete : im.data || im.width > 0);
    if (!ok) n++;
  };
  v.scene.traverse(o => { if (!o.visible) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m) ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'emissiveMap', 'bumpMap'].forEach(k => tex(m[k])); }); });
  if (typeof modelGeo !== 'undefined') for (const k in modelGeo) if (modelGeo[k] && typeof modelGeo[k].then === 'function') n++;
  return n;
}
const printModelsLoading = () => { let n = 0; if (typeof modelGeo !== 'undefined') for (const k in modelGeo) if (modelGeo[k] && typeof modelGeo[k].then === 'function') n++; return n; };
// The note in Print's top bar: the pictures being drawn, and the Photo render button (Make photo renders / Stop).
function printBarNote(text) {
  const row = document.querySelector('#multiprint .mp-bar .row-actions'); if (!row) return;
  let el = row.querySelector('.mp-picnote'); if (!el) { el = document.createElement('span'); el.className = 'mp-picnote'; row.insertBefore(el, row.firstChild); }
  if (text != null) printBarNote.text = text;
  if (!printQueueRun) printBarNote.text = '';
  const todo = printPhotoTodo().length, photo = printPhotoWanted() && typeof photoLoad === 'function';
  const btn = printPhotoBusy ? `<button class="btn sm" data-act="mp-photostop" title="Stop the photo renders. The pictures already done are kept.">${icon('close')}Stop photo renders</button>`
    : photo && todo && !printQueueRun ? `<button class="btn sm" data-act="mp-photo" title="Make the realistic pictures again as Photo renders (about half a minute each). The app is slow while they run.">${icon('camera')}Make photo renders (${todo})</button>` : '';
  el.innerHTML = (printBarNote.text ? `<span class="muted">${esc(printBarNote.text)}</span>` : '') + btn + (typeof printBlenderBtn === 'function' ? printBlenderBtn() : '');
  el.hidden = !el.innerHTML;
}
printBarNote.text = '';
function printPicsClear() { Object.keys(printPics).forEach(k => delete printPics[k]); printLateDone = {}; printPhotoDone.clear(); printQueue.length = 0; if (typeof printBlenderClear === 'function') printBlenderClear(); }
// 0.64.152 (Ayden 2026-12-01: photo renders for print and clients): with "Photo render the realistic pictures" ticked,
// once the preview is up every realistic picture in it is made again as a Photo render, one at a time, and swapped in as
// each finishes (a note at the bottom counts them). Kept while Print is open, so changing other picks doesn't redo them.
const printPhotoDone = new Set(); let printPhotoBusy = false;
// 0.64.299 (Ayden 2026-12-08: "after generating all 5 photos ... just restarted them all and is doing them again",
// "nothing has changed"): opening Print again (or a new paper size / page direction, or reopening the app) threw the
// finished photo renders away and made them all again. Each finished photo is now kept with a fingerprint of what it
// shows (its room, the job's materials, doors, textures and lights, Steady light), in memory and in the browser's own
// storage (IndexedDB, newest 40), and used again as long as the fingerprint is the same. Pricing, notes and scope
// don't count; any change to the room or its looks makes that picture again.
// 0.64.320 (Ayden 2026-12-08: "whenever i reopen a job that already had photos rendered in the print tab and nothing
// changed it restarts the process"): 0.64.299 fingerprinted the saved job (materials, finishes, the room, its file path).
// Those change when nothing in the picture does: steps that run as a job opens add the missing shop materials and finishes
// with new random ids (a job opened and closed without an edit isn't saved, so it gets new ids every time), the job's
// file path moves (folders, renamed customer), the room id is kept but unrelated libraries change. So the photo is now
// found by what the picture shows: the 3D scene the realistic picture was taken from (every visible mesh's shape,
// place, colours and textures, the lights, the camera, the picture size and the photo settings). The same picture gives
// the same fingerprint in any job, after any reopen; anything that changes the look makes a new one.
const PRINT_PHOTO_VER = 'p634'; // 0.64.573/582: cabinets exposed to their own colours (photoMatch), W2 own picture; 0.64.634 room kept from burning out: older photos are made again
let printLastSig = null, printLastPending = false;
const printSceneSigs = {}, printScenePending = {};
const printPhotoMem = new Map();
function printPhotoSig(k) { return printSceneSigs[k] || null; }
function printSceneSig(v, extra) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  const add = x => { const t = String(x); for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } h1 = Math.imul(h1 ^ 124, 2654435761); };
  const n = x => typeof x === 'number' ? (Math.round(x * 1000) / 1000).toString() : String(x);
  const arr = a => { if (!a) return; for (let i = 0; i < a.length; i++) add(n(a[i])); };
  let pending = false;
  const texSeen = new Map(), small = document.createElement('canvas'); small.width = small.height = 8;
  const sc = small.getContext('2d', { willReadFrequently: true });
  // A texture is known by its file (not a blob: link, which is new every time the app starts) or, for a picture the
  // app drew or loaded from a blob, by its look shrunk to 8 x 8 and rounded. One still loading is "pending": the
  // fingerprint is taken again once it has loaded (printPhotoRun).
  const thumb = im => { try { sc.clearRect(0, 0, 8, 8); sc.drawImage(im, 0, 0, 8, 8); const d = sc.getImageData(0, 0, 8, 8).data; let q = ''; for (let i = 0; i < d.length; i++) q += (d[i] >> 4).toString(16); return q; } catch (_) { return 'x'; } };
  const fileOf = u => { if (!u || /^(blob|data):/.test(u)) return ''; try { const x = new URL(u, location.href); return x.pathname + x.search; } catch (_) { return u; } };
  const texId = t => {
    if (!t) return '-'; if (texSeen.has(t)) return texSeen.get(t);
    let id = '';
    const im = t.image, src = fileOf(t.userData && t.userData.src) || fileOf(im && (im.currentSrc || im.src));
    const ready = im && (typeof HTMLImageElement !== 'undefined' && im instanceof HTMLImageElement ? im.complete && im.naturalWidth > 0 : im.width > 0);
    if (src) id = 'u' + src.slice(0, 300);
    else if (ready && im.data) id = 'd' + im.width + 'x' + im.height + ':' + im.data.length;
    else if (ready) id = 'c' + im.width + 'x' + im.height + thumb(im);
    else { id = 'p'; pending = true; }
    id += '|' + [t.repeat && t.repeat.x, t.repeat && t.repeat.y, t.offset && t.offset.x, t.offset && t.offset.y, t.rotation, t.wrapS, t.wrapT, t.flipY].map(n).join(',');
    texSeen.set(t, id); return id;
  };
  const matId = m => {
    if (!m) return '-';
    const p = [m.type, m.visible, m.side, m.transparent, m.opacity, m.alphaTest, m.colorWrite, m.depthWrite, m.blending, m.toneMapped, m.vertexColors, m.flatShading,
      m.color && m.color.getHexString(), m.emissive && m.emissive.getHexString(), m.emissiveIntensity, m.roughness, m.metalness, m.transmission, m.ior, m.thickness,
      m.clearcoat, m.sheen, m.envMapIntensity, m.normalScale && m.normalScale.x, m.aoMapIntensity];
    ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'emissiveMap', 'bumpMap'].forEach(k => p.push(texId(m[k])));
    const ud = m.userData || {}; Object.keys(ud).sort().forEach(k => { const x = ud[k]; if (x == null || typeof x !== 'object') p.push(k + '=' + n(x)); else if (x.isMaterial) p.push(k + '=' + matId(x)); });
    return p.map(n).join(',');
  };
  const shown = o => { for (let x = o; x; x = x.parent) if (x.visible === false) return false; return true; };
  v.scene.updateMatrixWorld(true);
  v.scene.traverse(o => {
    if (!shown(o)) return;
    if (o.isLight) { add('L' + o.type); add(o.color && o.color.getHexString()); add(n(o.intensity)); arr(o.matrixWorld.elements); ['distance', 'angle', 'penumbra', 'decay', 'width', 'height', 'castShadow'].forEach(k => add(n(o[k]))); if (o.groundColor) add(o.groundColor.getHexString()); return; }
    if (!(o.isMesh || o.isLine || o.isPoints || o.isSprite)) return;
    add('M' + o.type + (o.name || '')); arr(o.matrixWorld.elements);
    const ud = o.userData || {}; Object.keys(ud).sort().forEach(k => { const x = ud[k]; if (x == null || typeof x !== 'object') add(k + '=' + n(x)); });
    const g = o.geometry, pa = g && g.attributes && g.attributes.position;
    if (pa) { add(pa.count); const st = Math.max(1, Math.floor(pa.count / 300)); for (let i = 0; i < pa.count; i += st) add(n(pa.getX(i)) + ',' + n(pa.getY(i)) + ',' + n(pa.getZ(i))); add(g.index ? g.index.count : 0); add((g.groups || []).map(q => q.start + ':' + q.count + ':' + q.materialIndex).join(';')); }
    if (o.isInstancedMesh) { add('I' + o.count); arr(o.instanceMatrix && o.instanceMatrix.array && o.instanceMatrix.array.slice(0, 16 * Math.min(o.count, 200))); }
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => add(matId(m)));
  });
  const c = v.cam; c.updateMatrixWorld(true); add('C' + c.type); arr(c.matrixWorld.elements); arr(c.projectionMatrix.elements);
  const bg = v.scene.background; add('B' + (bg && bg.isColor ? bg.getHexString() : bg && bg.isTexture ? texId(bg) : '-'));
  // What the photo takes from outside the scene (photo.js photoScene): day or night, lights off, Steady light, can beams.
  const g = (f, ...a) => { try { return typeof f === 'function' ? f(...a) : undefined; } catch (_) { return 'x'; } };
  add([PRINT_PHOTO_VER, typeof noDayNow === 'function' && g(noDayNow), typeof lightsOffNow === 'function' && g(lightsOffNow),
    typeof STEADY !== 'undefined' && STEADY.hold, typeof STEADY !== 'undefined' && STEADY.on, typeof CAN_K !== 'undefined' && CAN_K.k,
    typeof CAN_BEAM !== 'undefined' && JSON.stringify(CAN_BEAM), typeof PHOTO !== 'undefined' && PHOTO.samples, typeof PHOTO !== 'undefined' && PHOTO.maxSec, typeof PHOTO_CLAMP !== 'undefined' && PHOTO_CLAMP].map(n).join(','));
  // 0.64.464: light switches that are off (only then, so pictures made before switches keep their key).
  if (typeof walkLgAny === 'function' && walkLgAny()) add('LG' + Object.keys(WALK.lgOff).filter(k => WALK.lgOff[k]).sort().join('|'));
  arr(extra);
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  printLastPending = pending;
  return PRINT_PHOTO_VER + ':' + (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36);
}
let printPhotoDbP = null;
function printPhotoDb() {
  if (!printPhotoDbP) printPhotoDbP = new Promise(res => {
    try { const q = indexedDB.open('cd-print-photos', 1); q.onupgradeneeded = () => q.result.createObjectStore('p'); q.onsuccess = () => res(q.result); q.onerror = () => res(null); } catch (_) { res(null); }
  });
  return printPhotoDbP;
}
// Kept by fingerprint in memory and in the browser's own storage (IndexedDB, newest 60 photos).
async function printPhotoCached(sig) {
  if (!sig) return null;
  const m = printPhotoMem.get(sig); if (m) return m;
  const db = await printPhotoDb(); if (!db) return null;
  const v = await new Promise(res => { try { const q = db.transaction('p').objectStore('p').get(sig); q.onsuccess = () => res(q.result); q.onerror = () => res(null); } catch (_) { res(null); } });
  if (!v || !v.url) return null;
  printPhotoMem.set(sig, v.url); return v.url;
}
async function printPhotoKeep(sig, url) {
  if (!sig) return;
  printPhotoMem.set(sig, url);
  const db = await printPhotoDb(); if (!db) return;
  try {
    const st = db.transaction('p', 'readwrite').objectStore('p'); st.put({ url, t: Date.now() }, sig);
    const all = await new Promise(res => { const out = []; const c = st.openCursor(); c.onsuccess = () => { const x = c.result; if (!x) return res(out); out.push([x.key, (x.value && x.value.t) || 0]); x.continue(); }; c.onerror = () => res(out); });
    all.sort((a, b) => b[1] - a[1]).slice(60).forEach(([key]) => st.delete(key));
  } catch (_) {}
}
// 0.64.299 (Ayden 2026-12-08: "only want to swap the first page" back to a regular 3D render): with Photo render ticked,
// each picture in the preview has a button to use the regular realistic picture there instead (and back again), kept
// while the app is open. The rest of the pictures keep their photos.
// printPhotoSkip (pictures kept as regular renders) is kept on the job: libs2.js, 0.64.421.
function printPhotoButtons(root) {
  const bl = typeof printBlenderWanted === 'function' && printBlenderWanted();
  if (!printPhotoWanted() && !bl) return;
  root.querySelectorAll('.mp-page').forEach(p => {
    // 0.64.400: a page with several pictures (What if pairs) switches them all.
    const ks = [...new Set([...p.querySelectorAll('img[data-pic]')].map(i => i.dataset.pic).filter(x => printPhotoWanted() ? printPhotoKeys.has(x) : PB.keys.has(x)))], k = ks[0]; if (!k) return;
    const skip = printPhotoSkip.has(k), b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm mp-ph'; b.dataset.pic = ks.join('\n');
    const what = bl ? 'Blender render' : 'Photo render';
    b.title = skip ? `Make this picture a ${what} like the others` : `Use the regular realistic 3D picture on this page instead of the ${what}`;
    b.textContent = skip ? `Use ${what}` : 'Use regular render';
    p.appendChild(b);
  });
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('#multiprint .mp-ph'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const ks = b.dataset.pic.split('\n'), skip = !printPhotoSkip.has(ks[0]);
  ks.forEach(k => {
    if (skip) {
      printPhotoSkip.add(k); printPhotoDone.delete(k); if (typeof PB === 'object') PB.done.delete(k);
      let url = null; try { url = printShots[k] && printShots[k]({}); } catch (_) {}
      if (url) { printPics[k] = url; printLateDone[k] = true; document.querySelectorAll(`img[data-pic="${CSS.escape(k)}"]`).forEach(i => { i.src = url; }); }
    } else { printPhotoSkip.delete(k); printPhotoDone.delete(k); }
  });
  const bl = typeof printBlenderWanted === 'function' && printBlenderWanted(), what = bl ? 'Blender render' : 'Photo render';
  if (!skip) { printPhotoRun(); if (bl) printBlenderKept(); }
  b.textContent = skip ? `Use ${what}` : 'Use regular render';
  b.title = skip ? `Make this picture a ${what} like the others` : `Use the regular realistic 3D picture on this page instead of the ${what}`;
}, true);
function printPhotoWanted() { try { return typeof mpPreset === 'function' && (mpPreset().items || []).includes('photo'); } catch (_) { return false; } }
// The pictures on the pages that are to be Photo renders and aren't yet.
const printPhotoTodo = () => !printPhotoWanted() ? [] : [...new Set([...document.querySelectorAll('#multiprint img[data-pic]')].map(i => i.dataset.pic))].filter(k => printPhotoKeys.has(k) && !printPhotoDone.has(k) && !printPhotoSkip.has(k) && printShots[k] && printLateDone[k] && !(typeof PB === 'object' && PB.done.has(k)));
const printPhotoPut = (k, url) => { printPics[k] = url; printLateDone[k] = true; document.querySelectorAll(`img[data-pic="${CSS.escape(k)}"]`).forEach(i => { i.src = url; }); };
// Photos already made of exactly these pictures go straight in (0.64.320); nothing new is rendered here.
async function printPhotoKept() {
  let kept = 0;
  for (const k of printPhotoTodo()) {
    // A picture taken while something in it was still loading is taken once more for its fingerprint.
    if (printScenePending[k]) { try { const u = printShots[k](); if (u) printPhotoPut(k, u); } catch (_) {} }
    const url = printScenePending[k] ? null : await printPhotoCached(printPhotoSig(k)); if (url) { printPhotoPut(k, url); printPhotoDone.add(k); kept++; }
  }
  if (kept) flash(`Photo render for print: ${kept} picture${kept === 1 ? '' : 's'} kept from before (nothing in ${kept === 1 ? 'it' : 'them'} changed)`);
  printBarNote();
}
// 0.64.402 (Ayden 2026-12-14: "its the photo renders that started on bootup", "its actually slowing the whole thing
// down"): with "Photo render the realistic pictures" ticked, opening Print started rendering every picture (about half a
// minute each, the graphics card flat out, the whole app slow) and kept going after Print was closed. Now they start
// only from the Make photo renders button in Print's bar, stop with Stop photo renders, and stop when Print is closed.
// A picture stopped halfway keeps its regular realistic picture.
let printPhotoStop = false;
async function printPhotoRun() {
  if (printPhotoBusy || !printPhotoWanted() || typeof photoLoad !== 'function') return;
  await printPicsReady(); await printPhotoKept();
  if (!printPhotoTodo().length || !printOpen()) return;
  printPhotoBusy = true; printPhotoStop = false; printBarNote();
  let done = 0, P;
  const stop = () => printPhotoStop || !printOpen() || !printPhotoWanted();
  try {
    try { P = await photoLoad(); } catch (e) { flash('Photo render could not start here: ' + e.message); return; }
    for (let list = printPhotoTodo(); list.length && !stop(); list = printPhotoTodo()) {
      const k = list[0], all = done + list.length;
      printBarNote(''); flash(`Photo render for print: picture ${done + 1} of ${all}…`);
      let url = null; try { url = await printShots[k]({ photo: true, P, stop }); } catch (_) {}
      if (stop()) break;
      printPhotoDone.add(k); done++;
      // Kept under the fingerprint of the scene the photo was made from (the same as the realistic picture's when nothing moved).
      if (url && typeof url === 'string') { printPhotoPut(k, url); printPhotoKeep(printScenePending[k] ? null : printPhotoSig(k), url); }
    }
    if (done) flash(`Photo render for print: ${done} picture${done === 1 ? '' : 's'} done${stop() ? ', the rest stopped' : ''}`);
  } finally { printPhotoBusy = false; printPhotoStop = false; printBarNote(); }
}

// All the drawing pages for the preset's picks, room by room (plan, then the walls, then 3D).
// Page order (Ayden 2026-11-19): the realistic 3D pictures come first (after the cover), then the room settings (Job specs)
// and Scope of work (libs2.js mpPages), then each room's wall elevations, its floor plan and its countertop layout.
function print3DFirst(pr, rooms, head) {
  return pr.items.includes('3d') ? rooms.map(room => print3DPages(room, head)).filter(Boolean) : [];
}
function printDrawings(pr, rooms, head) {
  const want = k => pr.items.includes(k);
  if (!want('plan') && !want('elev') && !want('tops') && !want('install') && !want('wall3d') && !want('wallreal')) return [];
  const out = [];
  rooms.forEach(room => {
    // Installer drawings: the plan and the install list first, then each wall's elevation with its 3D picture next to it.
    const inst = want('install');
    if (inst && want('plan')) out.push(printPlanPage(room, head));
    if (inst) out.push(printInstallPage(room, head, pr));
    printWallSides(room).forEach(ws => { if (want('elev')) out.push(printElevPage(room, ws, head)); if (want('wall3d')) out.push(printWall3DPage(room, ws, head)); if (want('wallreal')) out.push(printWall3DPage(room, ws, head, true)); });
    if (!inst && want('plan')) out.push(printPlanPage(room, head));
    if (want('tops') && typeof printTopsPage === 'function') out.push(printTopsPage(room, head));
  });
  return out.filter(Boolean);
}

/* ----- Notes sheet (Ayden 2026-11-19: right after the cover): the job's notes, then ruled lines to write on ----- */
function printNotesPage(pr, rooms, head) {
  // Notes are just notes (Ayden 2026-11-19): the laminate line on a bid job, the job's notes, and lines to write on.
  const notes = printNote(S.job.notes), lines = Array.from({ length: 40 }, () => '<i></i>').join('');
  return `<section class="mp-page land mp-draw mp-notesp">${head(rooms.length > 1 ? 'All rooms' : (rooms[0] || {}).name || '', 'Notes')}
    <h3 class="mp-nh">Notes</h3>${matAssumed() ? `<div class="mp-assume">${MAT_ASSUMED}</div>` : ''}${notes ? `<div class="mp-nt">${esc(notes)}</div>` : ''}<div class="mp-lines">${lines}</div></section>`;
}

/* ----- Scope of work: what the job includes, room by room, from the drawing, with the shop's own notes ----- */
const SCOPE_EST = 'This is an estimate only. The final price can vary or change with final measurements, selections, materials and site conditions.';
// The estimate notice as its own section on the price pages (Ayden 2026-11-20: bigger, its own part of the pricing).
const printEstSec = () => `<div class="mp-estsec"><b>This is an estimate</b><div>${SCOPE_EST}</div></div>`;
// One sentence for a room: "Build and install 8 base and 5 wall cabinets with Shaker doors, plus a slat wall, countertops and molding."
// Products that aren't cabinets (slat walls, desks, floating shelves, anything priced on its own or left out of the
// cabinet counts) and the bid's own rows are named, so nothing priced goes unmentioned (Ayden 2026-11-19: slat wall).
function printScopeIdea(room, inst, ps) {
  return withRoom(room, () => {
    const special = c => c.noCount || c.made || (ps && typeof ownRule === 'function' && ownRule(c, ps));
    // 0.64.159 (Ayden 2026-12-01: "scope of work didnt adjust with the room count upgrade"): items marked Addition in a bid room
    // are named on their own line, and a room standing for N the same says so, with each unit's work and the totals.
    const isAdd = c => !room.add && c.add && !c.autoOf, N = roomN(room);
    // 0.64.420: a Mozaik filler is not a cabinet: named once as fillers, not counted as a base/wall/tall cabinet.
    const filler = c => typeof isMozFiller === 'function' && isMozFiller(c) && !c.noCount;
    const cabs = S.cabinets.filter(c => !special(c) && !filler(c) && !isAdd(c)), n = cat => cabs.filter(c => c.cat === cat).length;
    const kindsOf = (k = 1) => { const a = [['Base', 'base'], ['Wall', 'wall'], ['Tall', 'tall']].map(([c, w]) => n(c) ? `${n(c) * k} ${w}` : '').filter(Boolean);
      const other = cabs.filter(c => !CAT_FT.some(([cat]) => cat === c.cat)).length; if (other) a.push(`${other * k} other`); return a; };
    const kinds = kindsOf();
    const list = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '';
    const low = t => String(t || '').trim();
    const named = new Map(), add = (name, q) => { const k = low(name); if (k) named.set(k, (named.get(k) || 0) + (q || 1)); };
    S.cabinets.filter(c => special(c) && !isAdd(c)).forEach(c => add(c.name, 1));
    (room.bidItems || []).forEach(it => add(it.name, +it.qty || 1));
    const dt = doorTpl(roomSet('doorT', room)), extra = [...named].map(([k, q]) => q > 1 ? `${q} × ${k}` : k);
    const nFill = S.cabinets.filter(c => filler(c) && !special(c) && !isAdd(c)).length; if (nFill) extra.push(nFill === 1 ? 'a filler' : `${nFill} fillers`);
    if (countertopRuns().some(t => t.on)) extra.push('countertops');
    if (moldingRuns().length) extra.push('molding');
    const adds = new Map(); S.cabinets.filter(isAdd).forEach(c => { const k = low(c.name); if (k) adds.set(k, (adds.get(k) || 0) + 1); });
    const addT = adds.size ? ` Addition, priced separately: ${list([...adds].map(([k, q]) => q > 1 ? `${q} × ${k}` : k))}${N > 1 ? ' in each unit' : ''}.` : '';
    if (!cabs.length && !extra.length && !addT) return '';
    const what = cabs.length ? `${list(kinds)} cabinet${cabs.length === 1 ? '' : 's'}${dt && dt.name ? ` with ${dt.name} doors` : ''}` : '';
    const body = cabs.length || extra.length ? `${inst ? 'build and install' : 'build'} ${[what, list(extra)].filter(Boolean).join(', plus ')}.` : '';
    const lead = room.add ? 'Addition, priced separately: ' : '';
    if (N <= 1) return (lead ? lead + body : body.replace(/^./, ch => ch.toUpperCase())) + addT;
    const all = cabs.length ? ` In all: ${list(kindsOf(N))} cabinets (${cabs.length * N}).` : '';
    return `${lead}${N} units the same, each: ${body}${all}${addT}`;
  });
}
function printScopePage(pr, rooms, head) {
  const ps = typeof priceSheet === 'function' ? priceSheet() : null, who = ps && typeof jobInstaller === 'function' ? jobInstaller(ps) : null;
  // Just the room and the general idea of the work, one line each (Ayden 2026-11-19); the details are on the room pages.
  // 0.64.159: rooms standing for N the same are named "Unit 1A (15)"; additions come after the bid's rooms, marked.
  const ord = [...rooms.filter(r => !r.add), ...rooms.filter(r => r.add)];
  const ideas = ord.map(room => [room, printScopeIdea(room, ps && roomInstaller(ps, room), ps)]).filter(([, t]) => t);
  const cards = ideas.length ? `<table class="mp-spect mp-scopet">${ideas.map(([r, t]) => `<tr${r.add ? ' class="mp-scadd"' : ''}><th>${esc(typeof roomLabel === 'function' ? roomLabel(r) : r.name)}${r.add ? '<br><i>Addition</i>' : ''}</th><td>${esc(t)}</td></tr>`).join('')}</table>` : '';
  let price = '';
  // What-if options (Pricing › Quote): what the price would go to with each change, beside the estimated price.
  let optT = '';
  if (pr.estimate && ps && typeof priceJob === 'function') { try { const q = priceJob(ps); price = money(q.total); optT = typeof whatIfPrintTables === 'function' && !(typeof mpOptsEnd === 'function' && mpOptsEnd(pr)) ? whatIfPrintTables(ps, q, 'mp-wi', 'New price') : ''; } catch (_) { price = ''; } }
  const inst = (ps && typeof anyInstaller === 'function' ? anyInstaller(ps) : who) ? 'Installation is included.' : 'Installation is not included.';
  return `<section class="mp-page ${ideas.length > 14 ? 'mp-flow' : 'land'} mp-draw mp-scope">${head(rooms.length > 1 ? 'All rooms' : (rooms[0] || {}).name || '', 'Scope of work')}
    <h3 class="mp-nh">Scope of work</h3><div class="mp-specs mp-scopel">${cards || '<div class="muted">Nothing drawn yet.</div>'}</div>
    <div class="mp-scopex"><b>${esc(inst)}</b>${S.job.scope ? `<div class="mp-scopen">${esc(S.job.scope)}</div>` : ''}</div>
    ${pr.estimate ? `<div class="mp-estimate">${price ? `<div class="mp-estp"><span>Estimated price</span><b>${price}</b></div>` : ''}${optT}</div>${printEstSec()}` : ''}</section>`;
}

/* ----- Job specs: what the job is made of, room by room (door style, finish, cabinet material, hardware, color) ----- */
function printSpecRows(room) {
  return withRoom(room, () => {
    const rs = k => roomSet(k, room), nm = x => (x && x.name) || '';
    const dt = doorTpl(rs('doorT')), fin = finishList().find(f => f.id === rs('finish')) || finishList()[0], cm = cabMatT(rs('cabMatT')), dm = cabDrawerMatT(null, room);
    const pick = texPickOf('doors'), paint = TEX_PAINTS.find(([h]) => h.toLowerCase() === String(pick).toLowerCase());
    const color = !pick ? `Natural ${esc(nm(fin))}` : pick[0] === '#' ? `<i class="mp-sw" style="background:${esc(pick)}"></i>${paint ? esc(paint[1]) + ' ' : ''}<span class="muted">${esc(pick)}</span>` : esc(nm(skinOf(pick, null)));
    const pull = hw(rs('pull') || (dt && dt.pull));
    const rows = [['Door style', esc(nm(dt))], ['Door and drawer front material', esc(nm(fin)) + (fin && mat(fin.front) ? ` <span class="muted">${esc(mat(fin.front).name)}</span>` : '')], ['Stain / paint color', color],
      ['Cabinet material', esc(nm(cm)) + (cm && mat(cm.carcass) ? ` <span class="muted">${esc(mat(cm.carcass).name)}</span>` : '')], ['Drawer boxes', esc(nm(dm))],
      ['Drawer guides', esc(nm(hw(rs('slide'))))], ['Hinges', esc(nm(hw(rs('hinge'))))], ['Pulls and knobs', esc(nm(pull)) || 'None'],
      ['Countertops', esc(nm(countertop(rs('countertop'))))]];
    // Cabinets that differ from their room, so the shop doesn't miss them.
    const odd = [];
    S.cabinets.forEach(c => {
      const d = [];
      if (c.doorT && c.doorT !== rs('doorT')) d.push('door style ' + nm(doorTpl(c.doorT)));
      if (c.finish && c.finish !== rs('finish')) d.push('finish ' + nm(finishList().find(f => f.id === c.finish)));
      if (c.cabMatT && c.cabMatT !== rs('cabMatT')) d.push('cabinet ' + nm(cabMatT(c.cabMatT)));
      if (c.slide && c.slide !== rs('slide')) d.push('guides ' + nm(hw(c.slide)));
      if (c.hinge && c.hinge !== rs('hinge')) d.push('hinges ' + nm(hw(c.hinge)));
      if (c.tex && c.tex.doors && c.tex.doors !== pick) d.push('color ' + (c.tex.doors[0] === '#' ? c.tex.doors : nm(skinOf(c.tex.doors, null))));
      if (d.length) odd.push(`<b>${esc(LBL[c.id] || '')}</b> ${esc(d.join(', '))}`);
    });
    return { rows, odd };
  });
}
// Two rooms to a page, so a big job's specs never run off the bottom.
// Which material goes on which parts, from the parts the cabinets are cut into (Ayden 2026-11-19: the Refuge job didn't
// say which laminate goes where). Parts are put in plain groups so the shop and the customer can read it.
const MAT_USE = [['Doors and drawer fronts', /^(door|drawer front|false front)|door (stile|rail|panel|raised|glass)/i], ['Drawer boxes', /drawer (side|box|bottom)/i],
  ['Finished ends, panels and fillers', /fin\.? ?end|end panel|applied|filler|front (lower |top )?panel|^panel|scribe/i], ['Toe skin', /toe/i], ['Backs', /back/i], ['Shelves', /shelf/i],
  ['Countertops', /countertop|^top \(/i], ['Molding', /molding|crown|light rail/i]];
function printMatUse(room) {
  return withRoom(room, () => {
    const by = {}, cabsOf = {}, n = S.cabinets.length;
    S.cabinets.forEach(c => { let ps = []; try { ps = buildParts(c).parts; } catch (_) {}
      ps.forEach(p => { const m = mat(p.mat); if (!m) return; const nm = String(p.report || p.name || ''), g = (MAT_USE.find(([, re]) => re.test(nm)) || ['Cabinet box (sides, tops, bottoms, stretchers)'])[0];
        ((by[m.id] = by[m.id] || { m, g: new Set() }).g).add(g); (cabsOf[m.id] = cabsOf[m.id] || new Set()).add(c.id); }); });
    const rows = Object.values(by).map(({ m, g }) => { const cs = [...cabsOf[m.id]], few = cs.length < n && cs.length <= 8;
      return [m.name, [...g].join(', ') + (few ? ` <span class="muted">(only on ${cs.map(id => esc(LBL[id] || '')).join(', ')})</span>` : '')]; });
    countertopRuns().filter(t => t.on).forEach(t => { const m = mat(t.tpl && t.tpl.mat); if (m && !rows.some(r => r[0] === m.name)) rows.push([m.name, 'Countertops']); });
    return rows;
  });
}
// A bid job's documents often don't say which laminate goes where: the print says the materials are our pick, to confirm.
// A job from a bid: cabinets placed from the takeoff, bid lines on a room, an import from Bid Reader, or a job in the Bids folder.
const jobFromBid = () => (S.rooms || []).some(r => (r.cabinets || []).some(c => c.fromBid) || (r.bidItems || []).length)
  || /bid reader/i.test(S.job.notes || '') || (typeof jobs !== 'undefined' && /^Jobs\/Bids\//.test(jobs.path || ''));
// Bid jobs only, and only on the Notes sheet (Ayden 2026-11-19: no Print option for it, just put it in the notes).
const matAssumed = () => jobFromBid();
const MAT_ASSUMED = 'Laminate: the bid documents do not state which laminate goes in which room. The laminate shown on the room settings pages is our assumption. Please confirm each room before we order material.';
// Notes on paper read like the shop wrote them: lines left by imports and the takeoff tools ("Imported from…", "From
// Bid Reader", "(Claude: …)", "Seen 3× in plans; check qty") are left off (Ayden 2026-11-19).
function printNote(t) {
  return String(t || '').split('\n').map(l => l.replace(/\((?:Claude|AI)\b[^)]*\)/gi, '').replace(/\bSeen \d+× in plans; check qty\b/gi, '').replace(/(^|\s·\s)From Bid Reader\b/gi, '').replace(/\s+·\s*$/, '').trim())
    .filter(l => l && !/^imported from\b/i.test(l) && !/\b(claude|chatgpt|\bAI\b|drawn in cabinet designer|cabinet designer)\b/i.test(l)).join('\n');
}
function printSpecPage(pr, rooms, head) {
  const out = [];
  for (let i = 0; i < Math.max(1, rooms.length); i += 2) out.push(printSpecSheet(pr, rooms.slice(i, i + 2), head, rooms.length, i === 0));
  return out.join('');
}
function printSpecSheet(pr, rooms, head, all, first) {
  const cards = rooms.map(room => {
    const { rows, odd } = printSpecRows(room);
    const mu = printMatUse(room);
    return `<div class="mp-spec"><h3>${esc(room.name)}</h3><table class="mp-spect">${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v || '—'}</td></tr>`).join('')}</table>
      ${mu.length ? `<h4 class="mp-muh">Materials and where they go</h4><table class="mp-spect mp-mut">${mu.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${v}</td></tr>`).join('')}</table>` : ''}${odd.length ? `<div class="mp-odd"><b>Different on these cabinets</b><br>${odd.join('<br>')}</div>` : ''}</div>`;
  }).join('');
  return `<section class="mp-page land mp-draw">${head(all > 2 ? rooms.map(r => r.name).join(', ') : all > 1 ? 'All rooms' : (rooms[0] || {}).name || '', 'Room settings')}<div class="mp-specs">${cards}</div>${first && printNote(S.job.notes) && !pr.items.includes('notes') ? `<div class="mp-notes"><b>Notes</b> ${esc(printNote(S.job.notes))}</div>` : ''}</section>`;
}

/* ----- Price sheet (Ayden 2026-11-19): the customer's prices in Print, one page per room or one for the whole job.
   Same numbers as Pricing › Quote (customer copy): markup spread over the rooms, job charges, tax and payments at the end. */
// 0.64.419 (Ayden 2026-12-15: "i kind of just like the room totals and if i need a breakdown that should be a seperate
// option"): two styles, Cabinet list and Room totals; the Breakdown is its own tick (pr.priceBreak) that adds its own page.
// Presets saved with the old Breakdown style print Room totals, breakdown page off.
const priceStyleOf = pr => pr.priceStyle === 'list' ? 'list' : ['breakdown', 'total'].includes(pr.priceStyle) || pr.priceList === false ? 'total' : 'list';
function printPricePages(pr, rooms, head, part) {
  const ps = typeof priceSheet === 'function' ? priceSheet() : null; if (!ps || typeof priceJob !== 'function') return [];
  let q; try { q = priceJob(ps); } catch (_) { return []; }
  const ids = new Set(rooms.map(r => r.id)), R = q.rooms.filter(x => ids.has(x.r.id)), whole = R.length === q.rooms.length;
  const jl = q.jobLines.reduce((a, l) => a + (+l.amount || 0), 0), base = q.sub - jl, f = base > 0 ? (q.sub + q.markup) / base : 1, mm = v => money(v * f);
  // 0.64.117: a room's price is its all-in share in whole cents (roomsAllIn), so the rooms add up to the subtotal exactly.
  const ai = typeof roomsAllIn === 'function' ? new Map(roomsAllIn(q).map(x => [x.R, x.price])) : null, rt = x => x.add ? x.price : ai ? ai.get(x) : x.total * f;
  // 0.64.156: the printed rooms' additions (rooms marked Addition, and items marked Addition in them), priced apart.
  const AD = (q.adds || []).filter(x => ids.has(x.r.id)), adSum = AD.reduce((a, x) => a + x.grand, 0);
  const est = pr.estimate ? printEstSec() : '';
  // Cabinet list off (Ayden 2026-11-30: "sometimes i do need it, but this time i dont"): each room shows its total only.
  // 0.64.296 (Ayden 2026-12-08): Cabinet list (each cabinet's price) or room totals; the Breakdown (the job by what the money
  // is for, with no cabinet prices and nothing that shows the rates) is its own page since 0.64.419.
  const style = priceStyleOf(pr), brief = style === 'total';
  const bdTbl = (rs, goal, foot) => typeof priceBreakdown === 'function' ? breakdownTable(priceBreakdown(ps, q, rs, goal), 't mp-t mp-price mp-bd', foot) : '';
  // 0.64.130: the rows are rounded together so they add up to the room's printed total to the cent.
  const rowsOf = x => { const g = x.add ? x.factor : f, v = (ai || x.add) && typeof roomRowsCents === 'function' ? roomRowsCents([...x.cabs.map(k => k.total * g), ...x.lines.map(l => l.amount * g)], rt(x)) : null; return i => v ? money(v[i]) : null; };
  const roomTbl = x => { const rv = rowsOf(x), n = x.cabs.length; return brief ? `<h3 class="mp-nh">${esc(x.name)}</h3><table class="t mp-t mp-price"><tbody><tr><td><b>${esc(x.name)} total</b>${(x.n || 1) > 1 ? ` <span class="bd-what">(${x.n} the same · ${money(rt(x) / x.n)} each)</span>` : ''}</td><td class="r"><b>${money(rt(x))}</b></td></tr></tbody></table>` : `<h3 class="mp-nh">${esc(x.name)}</h3><table class="t mp-t mp-price"><thead><tr><th>#</th><th>Cabinet</th><th>Size (W × H × D)</th><th class="r">Price</th></tr></thead><tbody>
    ${x.cabs.map((k, ki) => `<tr><td>${esc(k.label || '')}</td><td>${esc(k.c.name)}${k.n > 1 ? ` × ${k.n}` : ''}</td><td>${fmtLen(k.c.w)} × ${fmtLen(k.c.h)} × ${fmtLen(k.c.d)}</td><td class="r">${rv(ki) || mm(k.total)}</td></tr>`).join('') || '<tr><td colspan="4">No cabinets</td></tr>'}
    ${x.lines.map((l, li) => `<tr><td></td><td colspan="2">${esc(lineName(l.name))}</td><td class="r">${rv(n + li) || mm(l.amount)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="3"><b>${esc(x.name)} total</b>${(x.n || 1) > 1 ? ` <span class="bd-what">(${x.n} the same · ${money(rt(x) / x.n)} each)</span>` : ''}</td><td class="r"><b>${money(rt(x))}</b></td></tr>${x.add && x.tops && x.tops.length ? `${x.tops.map(l => `<tr><td colspan="3">${esc(lineName(l.name))}</td><td class="r">${money(l.amount)}</td></tr>`).join('')}<tr><td colspan="3"><b>${esc(x.name)} with countertops</b></td><td class="r"><b>${money(x.grand)}</b></td></tr>` : ''}</tfoot></table>`; };
  const adHead = AD.length ? `<h3 class="mp-nh mp-addh">Additions (not included in the total)</h3>` : '';
  const adTot = () => AD.length ? `<table class="t mp-t mp-ptot"><tbody>${AD.map(x => `<tr><td>${esc(x.name)}</td><td class="r">${money(x.grand)}</td></tr>`).join('')}<tr><td><b>Additions total</b></td><td class="r"><b>${money(adSum)}</b></td></tr><tr><td><b>Total with all additions</b></td><td class="r"><b>${money((whole ? q.total : roomsSum + topsSum) + adSum)}</b></td></tr></tbody></table>` : '';
  // Job charges and markup are spread over the room prices (as on the customer's quote), so the totals are the subtotal,
  // tax and total. Totals: the whole job's (with payments), or the rooms printed with tax on them when only some are.
  // The final amount stands on its own, big and centred on the page, so nobody mistakes a subtotal for it (Ayden 2026-11-30).
  const finalBox = (label, v) => `<div class="mp-final"><span>${esc(label)}</span><b>${money(v)}</b></div>`;
  const roomsSum = R.reduce((a, x) => a + rt(x), 0), taxPart = 0; // no tax on bids (Ayden 2026-12-01)
  // 0.64.135 (Ayden 2026-12-01: "keep the countertop price completely separated from the rest of the bid"): the printed rooms'
  // countertops are their own line after the cabinets' subtotal, at their own price (no charges, no markup).
  // 0.64.419 (Ayden 2026-12-15: "i dont like the countertops"): no Countertops table of its own any more; the one line says
  // what they are under it ("Kitchen: Sink cutouts"). Same amounts, same total.
  const TR = R.filter(x => x.tops && x.tops.length), topsSum = TR.reduce((a, x) => a + x.topsTotal, 0);
  const topsWhat = TR.map(x => `${x.name}: ${x.tops.map(l => lineName(l.name)).join(', ')}`).join('; ');
  const topsRow = TR.length ? `<tr><td>Countertops${topsWhat ? `<div class="bd-what">${esc(topsWhat)}</div>` : ''}</td><td class="r">${money(topsSum)}</td></tr>` : '';
  // 0.64.419 (Ayden 2026-12-15: "If we could add the room totals and fit it into one page that would be the best"): the
  // last price page is one block: every room's total, the countertops line, the total box, the options and the payments.
  const sub = TR.length || q.tax ? `<tr class="mp-psub"><td>${TR.length ? 'Cabinets subtotal' : 'Subtotal'}</td><td class="r">${money(roomsSum)}</td></tr>` : '';
  const taxRow = whole && q.tax ? `<tr><td>Tax ${ps.tax}%</td><td class="r">${money(typeof taxShown === 'function' ? taxShown(q) : q.tax)}</td></tr>` : '';
  // 0.64.603 (Ayden: "when rooms have quantity ... see single price"): a room built more than once shows its count and one's price.
  const oneOf = x => (x.n || 1) > 1 ? `<div class="bd-what">${x.n} the same · ${money(rt(x) / x.n)} each</div>` : '';
  const roomTotals = `<table class="t mp-t mp-price mp-prooms"><thead><tr><th>Room</th><th class="r">Price</th></tr></thead><tbody>${R.map(x => `<tr><td>${esc(x.name)}${oneOf(x)}</td><td class="r">${money(rt(x))}</td></tr>`).join('')}</tbody>${sub || topsRow || taxRow ? `<tfoot>${sub}${topsRow}${taxRow}</tfoot>` : ''}</table>`;
  const opts = typeof whatIfPrintTables === 'function' ? whatIfPrintTables(ps, q, 't mp-t mp-ptot mp-pwi') : '';
  const pays = q.payments.length ? `<table class="t mp-t mp-ptot mp-ppay"><thead><tr><th>Payment schedule</th><th class="r">Amount</th></tr></thead><tbody>${q.payments.map(x => `<tr><td>${esc(x.name)} (${x.pct}%)</td><td class="r">${money(x.amount)}</td></tr>`).join('')}</tbody></table>` : '';
  // Side by side (rooms left; total box and payments right) so it all fits one sheet; a long room list stacks instead,
  // so the paginator can carry its rows onto the next sheet.
  const two = (left, right) => R.length <= 12 ? `<div class="mp-pfin">${left}<div class="mp-pfinr">${right}</div></div>` : left + right;
  const totals = whole
    ? `${two(roomTotals, finalBox(pr.estimate ? 'Estimated total' : 'Total', q.total) + pays)}${opts}`
    : two(roomTotals, finalBox((pr.estimate ? 'Estimated total' : 'Total') + ' for these rooms', roomsSum + topsSum + taxPart));
  // 0.64.568 (Ayden 2026-12-18: "make the last pricing page better for the visual presentation"): with Pictures first (the
  // Visual presentation) the whole-job price closes the set as a presentation page, not a table: each room as a card
  // (its plan tag under the name), the total big beside them with the payments under it, then every option as a card
  // (groups first and boxed, then single options, then the job with every Leave out option taken out, set apart).
  // Same numbers, from the same places, as the regular page.
  const visual = pr.order === 'visual' && whole;
  const vName = n => { const m = /^(.*?)\s*\(([^()]*)\)$/.exec(n || ''); return m && m[1] ? `<b>${esc(m[1])}</b><small>${esc(m[2])}</small>` : `<b>${esc(n || 'Room')}</b>`; };
  const vOpts = () => {
    if (typeof whatIfPrintRows !== 'function') return '';
    let W; try { W = whatIfPrintRows(ps, q); } catch (_) { return ''; }
    const card = (cls, name, what, diff, total) => `<div class="vp-opt ${cls}"><div class="vp-on">${name}</div>${what ? `<div class="vp-ow">${what}</div>` : ''}<div class="vp-od"><span>${wiSigned(diff)}</span><b>${money(total)}</b></div></div>`;
    const cards = [...W.grp.map(G => card('vp-grp', esc(G.g), G.os.map(o => esc(wiName(o))).join(' + '), G.diff, G.total)),
      ...W.one.map(R => card('', esc(R.name), '', R.diff, R.total))];
    const all = W.all ? card('vp-all', `${W.all.os.length === 2 ? 'Both' : `All ${W.all.os.length}`} options taken out`, W.all.os.map(o => esc(wiName(o))).join(' + '), W.all.diff, W.all.total) : '';
    return cards.length || all ? `<div class="vp-opts"><div class="vp-h">Options<span>Each one is the whole job priced again with that change. The total above is the job as drawn.</span></div><div class="vp-ogrid">${cards.join('')}</div>${all ? `<div class="vp-allrow">${all}</div>` : ''}</div>` : '';
  };
  const vTotals = () => `<div class="vp">
    <div class="vp-top"><div class="vp-rooms">${R.map(x => `<div class="vp-room">${vName(x.name)}<span>${money(rt(x))}</span></div>`).join('')}</div>
      <div class="vp-side">${finalBox(pr.estimate ? 'Estimated total' : 'Total', q.total)}${TR.length || q.tax ? `<div class="vp-sub"><span>${TR.length ? 'Cabinets' : 'Subtotal'}</span><b>${money(roomsSum)}</b></div>${TR.length ? `<div class="vp-sub"><span>Countertops${topsWhat ? `<small>${esc(topsWhat)}</small>` : ''}</span><b>${money(topsSum)}</b></div>` : ''}${q.tax ? `<div class="vp-sub"><span>Tax ${ps.tax}%</span><b>${money(typeof taxShown === 'function' ? taxShown(q) : q.tax)}</b></div>` : ''}` : ''}
        ${q.payments.length ? `<div class="vp-pays"><div class="vp-h">Payment schedule</div>${q.payments.map(x => `<div class="vp-pay"><span>${esc(x.name)}<small>${x.pct}%</small></span><b>${money(x.amount)}</b></div>`).join('')}</div>` : ''}</div></div>
    ${vOpts()}</div>`;
  const page = (what, body) => `<section class="mp-page mp-flow mp-draw mp-pricep${visual ? ' mp-vprice' : ''}">${head(what.room, what.sheet)}${body}</section>`;
  const allName = whole ? 'All rooms' : R.map(x => x.name).join(', ');
  // The breakdown (0.64.296, no cabinet prices: the job by what the money is for) is its own page when ticked.
  const bdPage = pr.priceBreak && typeof priceBreakdown === 'function' ? [page({ room: allName, sheet: 'Price breakdown' }, `<h3 class="mp-nh">Price breakdown</h3>${bdTbl(R, roomsSum, TR.length ? 'Cabinets subtotal' : 'Total')}${TR.length ? `<table class="t mp-t mp-price mp-bd"><tbody>${topsRow}</tbody></table>` : ''}`)] : [];
  // Per room (Ayden 2026-11-19): one page per room at the end, plus a separate whole-job price page right after the
  // Notes sheet (part 'summary'); part 'rooms' gives the room pages only.
  if (pr.priceBy === 'room') {
    const sumPage = page({ room: allName, sheet: 'Price summary' }, `<h3 class="mp-nh">Price summary</h3>${visual ? vTotals() : totals}${adHead}${adTot()}${est}`);
    if (part === 'summary') return [sumPage, ...bdPage];
    const out = [...R, ...AD].map(x => page({ room: x.name, sheet: x.add ? 'Addition price' : 'Price' }, (x.add ? adHead : '') + roomTbl(x)));
    return part === 'rooms' ? out : [sumPage, ...bdPage, ...out];
  }
  if (part === 'summary') return [];
  // Cabinet list: each room's cabinets first; the room totals and the rest close the last page.
  const body = brief ? '' : R.map(roomTbl).join('');
  const adBody = AD.length ? adHead + (brief ? '' : AD.map(roomTbl).join('')) + adTot() : '';
  return [page({ room: allName, sheet: 'Price' }, body + (visual ? (body ? '' : '<h3 class="mp-nh">Price</h3>') + vTotals() : totals) + adBody + est), ...bdPage];
}

/* ---------- What if pictures (Ayden 2026-12-14: "it would kind of be nice to get side by side pics of what the what ifs
   would change", for print) ----------
   Print item 'whatif': for every What if option (Pricing › Quote) and every Group, a page with each room it changes as
   two realistic pictures side by side from the same camera: the job as drawn, and the job with the option tried (wiTry,
   the same try the price comes from, put back right after the picture). Above them the option's name, the difference
   and the new total. Whether a room changes is decided by the pictures themselves: both are shrunk and compared pixel by
   pixel; when the change is in one part of the room both pictures close in on that part (same camera, full size), and an option that changes nothing you can see (drawer box bottoms, hinges, slides, an installer) gets no
   pictures and is named on a line under the last picture page instead. Each option and group has its own tick under
   the option in Pricing › Quote › Options (0.64.558; S.job.wiPicOff: option ids and 'g:' + group name left out). */
const printWiThumbs = {}, printWiCams = {};
// The picture just drawn in the print viewer, shrunk to 240 wide, as RGB numbers. Read in the same task as the draw.
function printWiThumb() {
  const v = printViewer; if (!v || !v.renderer) return null;
  const src = v.renderer.domElement, W = 240, H = Math.max(1, Math.round(W * src.height / Math.max(1, src.width)));
  try {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, W, H);
    return { W, H, d: x.getImageData(0, 0, W, H).data };
  } catch (_) { return null; }
}
// Where two pictures differ: pixels changed by more than a shade. null = no difference you can see (a stray pixel or two
// of edge smoothing doesn't count); else the part of the picture to close in on ({ x, y, s } fractions, or null crop
// when the change covers most of the picture).
function printWiDiff(a, b) {
  if (!a || !b || a.W !== b.W || a.H !== b.H) return { crop: null };
  const xs = [], ys = [];
  for (let i = 0, p = 0; i < a.d.length; i += 4, p++) {
    if (Math.abs(a.d[i] - b.d[i]) > 20 || Math.abs(a.d[i + 1] - b.d[i + 1]) > 20 || Math.abs(a.d[i + 2] - b.d[i + 2]) > 20) { xs.push(p % a.W); ys.push(Math.floor(p / a.W)); }
  }
  if (xs.length < Math.max(6, Math.round(a.W * a.H * 0.0003))) return null;
  // The changed area without the odd far-off pixel (2% to 98% of the changed pixels each way).
  const q = (v, f) => v[Math.min(v.length - 1, Math.floor(f * v.length))];
  xs.sort((m, n) => m - n); ys.sort((m, n) => m - n);
  const x0 = q(xs, 0.02) / a.W, x1 = (q(xs, 0.98) + 1) / a.W, y0 = q(ys, 0.02) / a.H, y1 = (q(ys, 0.98) + 1) / a.H;
  const sz = Math.max(0.4, Math.max(x1 - x0, y1 - y0) * 1.3);
  if (sz > 0.75) return { crop: null };
  const cl = c => Math.min(1 - sz, Math.max(0, c - sz / 2));
  return { crop: { x: cl((x0 + x1) / 2), y: cl((y0 + y1) / 2), s: sz } };
}
// Options and groups that print, each with the options it tries, its rooms, the difference and the new total.
// 0.64.554 (Ayden 2026-12-18: "in the print settings having an option to do side by sides where ghost items are like a
// before and after"): mode 'ghost' = the Ghost options before and after pages (print item 'ghost'): every ghost option's
// group, shown or hidden in the room (the room's switch is for the drawings; this page is asked for by name), with its own
// ticks (S.job.gplPicOff). While that item prints, the What if pictures leave the ghost groups to it.
const wiIsGhost = os => os.some(o => o.k === 'gplan');
function printWiItems(ps, base, mode, pr) {
  if (typeof wiPrices !== 'function') return [];
  const ghost = mode === 'ghost', off = new Set((ghost ? S.job.gplPicOff : S.job.wiPicOff) || []), out = [];
  const ghostPages = !ghost && pr && pr.items && pr.items.includes('ghost');
  // 0.64.558: a job-wide option's pictures go only to the rooms its price changes (same cabinets, tops and lines = nothing
  // in that room changed), so the pages are known when they are made, before any picture is compared. An option that
  // changes no room's price (a look only) keeps every room, and its pictures show which ones change.
  const roomTot = q => new Map((q.rooms || []).map(R => [R.r && R.r.id, Math.round(((R.total || 0) + (R.topsTotal || 0)) * 100)]));
  const baseTot = roomTot(base);
  const priced = q => { const t = roomTot(q), ids = S.rooms.filter(r => t.get(r.id) !== baseTot.get(r.id)).map(r => r.id); return ids.length ? S.rooms.filter(r => ids.includes(r.id)) : null; };
  const roomsOf = (os, q) => os.some(o => !wiRoomOf(o)) ? (q ? priced(q) : null) : [...new Set(os.map(o => wiRoomOf(o)))];
  // 0.64.528: a ghost option has its pictures with its group (ghostplans.js), and none while it is hidden.
  if (!ghost) wiPrices(ps, base).filter(R => R.q && !R.same && !off.has(R.o.id) && R.o.k !== 'gplan').forEach(R => out.push({ name: R.name, os: [R.o], rooms: roomsOf([R.o], R.q), diff: R.diff, total: R.total }));
  const keepG = G => ghost ? wiIsGhost(G.os) : !(ghostPages && wiIsGhost(G.os)) && !(typeof wiHiddenGhost === 'function' && wiHiddenGhost(G.os));
  if (typeof wiGroupPrices === 'function') wiGroupPrices(ps, base).filter(G => G.q && !off.has('g:' + G.g) && keepG(G)).forEach(G => out.push({ name: G.g, sub: ghost && G.os.length === 1 ? null : G.os.map(o => wiName(o)), os: G.os, rooms: roomsOf(G.os, G.q), diff: G.diff, total: G.total }));
  return out;
}
const printWiSig = os => os.map(o => [o.k, o.v, o.part || '', o.tpl || '', o.room || ''].join(':')).join('+');
// One room's pair: as drawn (from the room's first saved view, else framed like the 3D page) and with the options tried,
// from exactly the camera the first one used.
// 0.64.558 (Ayden 2026-12-18: "print still freezes when selected"): the pairs were taken while the pages were made, all of
// them before Print showed (two to eight whole-room 3D builds and pictures per option and room: Covered Bridge's four
// options froze the app 75 s). They now go in the picture queue like every other picture; the pages show at once, and
// each pair is compared once both are drawn (printWiSettle): a room the option doesn't change comes off its page, and a
// change in one part of the room is closed in on.
// 0.64.566 (Ayden 2026-12-18, the ghost option Before and after pictures: "it needs to be a 3d of that section where it
// matters"): an option that brings its own items into the room (a ghost option: an island, a hutch, a bench) is shown
// close up on those items (bestFocusIn, bestshots.js), both pictures from that camera: before without them, after with
// them. Its pictures have keys of their own (the room's whole-room "as drawn" picture is another camera). Options that
// change what is there (a door style, a finish) keep the whole room, closed in on what changed.
function printWiFocusIds(room, os) {
  if (typeof gplItems !== 'function') return null;
  const ids = new Set();
  os.forEach(o => { if (o.k === 'gplan' && o.v) gplItems(o.v, room).forEach(q => { if (q.x && q.x.id) ids.add(q.x.id); }); });
  return ids.size ? ids : null;
}
function printWiKeys(room, os, aspect) {
  const focus = printWiFocusIds(room, os), f = focus ? '|f:' + printWiSig(os) : '', a = aspect.toFixed(2);
  // The close up's camera is worked out again when the job changes (the items moved): jobRev in its key.
  return { ck: room.id + '|' + a + f + (focus && typeof jobRev === 'number' ? '|' + jobRev : ''), bk: room.id + '|wi|base' + f + '|' + a, wk: room.id + '|wi|' + printWiSig(os) + '|' + a, focus };
}
// The close up camera of a focused pair, worked out once in the room as it is with the options tried (the scene the
// "after" picture is taken in, so it is built once for both). null: none of the items is in the 3D (whole room then).
const printWiFocusTried = new Set();
function printWiFocusCam(room, os, aspect, ids, ck) {
  if (printWiCams[ck]) return { id: 'wi', ...printWiCams[ck] };
  if (printWiFocusTried.has(ck) || typeof bestFocusIn !== 'function') return null;
  printWiFocusTried.add(ck);
  const v = printViewer3D(); if (!v) return null;
  let view = null;
  try {
    wiTryAll(os, () => {
      print3DShot(room, { id: 'wi' }, { aspect, real: true, noGhost: true, tryKey: printWiSig(os), probe: true });
      view = (typeof gplAsJob === 'function' ? gplAsJob : f => f())(() => withRoom(room, () => bestFocusIn(v, ids, aspect)));
    });
  } catch (e) { console.warn('Before and after close up', e); view = null; }
  if (!view) return null;
  printWiCams[ck] = view;
  return { id: 'wi', ...view };
}
function printWiPair(room, os, aspect, crop) {
  const vw = print3DViews(room, aspect)[0], { ck, bk, wk, focus } = printWiKeys(room, os, aspect), tryKey = printWiSig(os);
  if (focus) crop = null;
  const fcam = () => focus ? printWiFocusCam(room, os, aspect, focus, ck) : null;
  const cs = crop ? '|crop' + [crop.x, crop.y, crop.s].map(n => n.toFixed(3)).join(',') : '';
  const cam = () => fcam() || (printWiCams[ck] ? { id: 'wi', ...printWiCams[ck] } : vw);
  const shoot = (k, fn) => x => { const r = fn(x || {}); if (!crop && !(x && (x.photo || x.probe || x.prep))) printWiThumbs[k] = printWiThumb(); return r; };
  const a = printPic(bk + cs, shoot(bk, x => { const fc = fcam(), r = print3DShot(room, fc || (crop ? cam() : vw), { aspect, fit: fc ? false : crop ? !printWiCams[ck] : true, real: true, noGhost: true, crop, ...x }); if (!fc && !crop && !x.photo && !x.probe && !x.prep && printViewer) printWiCams[ck] = printViewer.getView(); return r; }), true, aspect);
  const b = a && printPic(wk + cs, shoot(wk, x => wiTryAll(os, () => print3DShot(room, cam(), { aspect, fit: !printWiCams[ck], real: true, noGhost: true, tryKey, crop, ...x }))), true, aspect);
  return a && b ? { a, b, bk: bk + cs, wk: wk + cs, focus: !!focus } : null;
}
// Once both pictures of a pair are drawn: what to show of it. null = not drawn yet; { gone } = nothing you can see
// changes; { crop } = close in on that part (null crop = the whole picture).
function printWiVerdict(bk, wk) {
  if (!printLateDone[bk] || !printLateDone[wk] || !printWiThumbs[bk] || !printWiThumbs[wk]) return null;
  const D = printWiDiff(printWiThumbs[bk], printWiThumbs[wk]);
  return D ? { crop: D.crop } : { gone: true };
}
// The What if pages as they are drawn: each row whose pair is in is settled once. Rooms with no change come off; a page
// left with no room comes off, its option named on the last What if page; the pages are numbered again.
function printWiSettle() {
  const root = document.querySelector('#multiprint .mp-pages'); if (!root) return;
  let changed = false;
  root.querySelectorAll('.mp-wirow[data-wi]:not([data-wiok])').forEach(row => {
    const W = printWiRows[row.dataset.wi]; if (!W) return;
    const V = printWiVerdict(W.bk, W.wk); if (!V) return;
    row.dataset.wiok = '1';
    if (V.gone) { const pg = row.closest('.mp-page'); row.remove(); changed = true;
      if (pg && !pg.querySelector('.mp-wirow')) { (printWiSettle.unseen = printWiSettle.unseen || new Set()).add(pg.dataset.winame || ''); pg.remove(); } return; }
    // A close up (printWiFocusIds) is already on what the option is: not closed in on again.
    if (V.crop && !W.focus) {
      const P = printWiPair(W.room, W.os, W.aspect, V.crop); if (!P) return;
      const [ia, ib] = row.querySelectorAll('img[data-pic]');
      if (ia) { ia.dataset.pic = P.bk; ia.src = P.a; } if (ib) { ib.dataset.pic = P.wk; ib.src = P.b; }
      if (!printLateDone[P.bk]) printPicLater(P.bk); if (!printLateDone[P.wk]) printPicLater(P.wk);
    }
  });
  if (!changed) return;
  const un = [...(printWiSettle.unseen || [])].filter(Boolean), last = [...root.querySelectorAll('.mp-wip')].pop();
  root.querySelectorAll('.mp-wiun').forEach(n => n.remove());
  if (last && un.length) last.insertAdjacentHTML('beforeend', `<div class="mp-wiun muted">No pictures for ${esc(un.join(', '))}: nothing in the pictures changes (inside the cabinets, hardware or installation). The price difference is on the price sheet.</div>`);
  if (typeof mpNumber === 'function') mpNumber(root);
}
const printWiRows = {};
function printWhatIfPages(pr, rooms, head, mode) {
  const ps = typeof priceSheet === 'function' ? priceSheet() : null; if (!ps || typeof priceJob !== 'function') return [];
  const ghost = mode === 'ghost', kind = ghost ? 'Before and after' : 'What if';
  // Picture pages carry no prices (Ayden 2026-12-18): each option's price is on the price page.
  let q, items; try { q = priceJob(ps); items = printWiItems(ps, q, mode, pr); } catch (_) { return []; }
  if (!items.length || !printViewer3D()) return [];
  printWiSettle.unseen = new Set();
  const PA = printArea('plan'), pages = [], unseen = [];
  // Two rooms to a page at most; one room gets the whole page height.
  const aspectFor = n => Math.max(0.8, ((PA.w - 16) / 2) / Math.max(60, (PA.h - 56 - n * 34) / n));
  items.forEach(it => {
    const list = rooms.filter(r => !it.rooms || it.rooms.includes(r)), aspect = aspectFor(Math.min(2, list.length));
    // Pairs already drawn (Print opened before) are settled here; the rest show as they are drawn.
    const pairs = list.map(r => {
      const K = printWiKeys(r, it.os, aspect), V = printWiVerdict(K.bk, K.wk);
      if (V && V.gone) return null;
      let P = null; try { P = printWiPair(r, it.os, aspect, V && V.crop); } catch (_) {}
      if (!P) return null;
      const id = r.id + '|' + printWiSig(it.os) + '|' + aspect.toFixed(2);
      printWiRows[id] = { room: r, os: it.os, aspect, bk: K.bk, wk: K.wk, focus: !!K.focus };
      return { r, P, id, done: !!V };
    }).filter(Boolean);
    if (!pairs.length) { unseen.push(it.name); return; }
    for (let i = 0; i < pairs.length; i += 2) {
      const sl = pairs.slice(i, i + 2), where = sl.length === 1 ? roomLabel(sl[0].r) : kind;
      pages.push(`<section class="mp-page land mp-draw mp-wip" data-winame="${esc(it.name)}">${head(where, kind + ' · ' + it.name + (i ? ' (continued)' : ''))}
        <div class="mp-wih"><div><b>${esc(it.name)}</b>${it.sub ? `<span class="muted"> · ${esc(it.sub.join(' + '))}</span>` : ''}</div></div>
        ${sl.map(({ r, P, id, done }) => `<div class="mp-wirow" data-wi="${esc(id)}"${done ? ' data-wiok="1"' : ''}>${pairs.length > 1 ? `<div class="mp-wirm">${esc(roomLabel(r))}</div>` : ''}<div class="mp-wipair">
          <figure><div class="mp-pic"><img src="${P.a}" alt="${esc(r.name)} as drawn" data-pic="${esc(P.bk)}"></div><figcaption>${ghost ? 'Before' : 'As drawn'}</figcaption></figure>
          <figure><div class="mp-pic"><img src="${P.b}" alt="${esc(r.name)} with ${esc(it.name)}" data-pic="${esc(P.wk)}"></div><figcaption>${ghost ? 'After, with' : 'With'} ${esc(it.name)}</figcaption></figure></div></div>`).join('')}
      </section>`);
    }
  });
  unseen.forEach(n => printWiSettle.unseen.add(n));
  if (pages.length && unseen.length) pages[pages.length - 1] = pages[pages.length - 1].replace(/<\/section>$/, `<div class="mp-wiun muted">No pictures for ${esc(unseen.join(', '))}: nothing in the pictures changes (inside the cabinets, hardware or installation). The price difference is on the price sheet.</div></section>`);
  return pages;
}
