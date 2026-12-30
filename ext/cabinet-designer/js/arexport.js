/* ---------- iPhone AR file (0.64.358) ----------
   Ayden 2026-12-11: "is there a file for iphones?" … "an ar file could be very cool though right?" … "we can try it but
   that top bar is getting pretty full". The Walk file is a web page, and an iPhone only previews a web page it is sent.
   What an iPhone does open by itself (Mail, Messages, Files, Safari) is a .usdz: Apple's AR Quick Look puts the model
   on the floor in front of you through the camera, at its real size, and you walk round it.
   So the Walk file menu has an iPhone AR choice (no new button on the 3D bar): the open room's cabinets, the picked
   cabinets, or one wall. The file is made from the Realistic 3D the app already draws, through the same copy the Photo
   render and Blender use (photoScene in photo.js: every surface with its picture, wood grain and shine maps, glass),
   and three.js's own USDZ writer (vendor/pt/usdz.min.js). Walls, floor, ceiling, lights, labels, hinges and the outdoors
   stay out: only what we build (cabinets, panels, tops, molding) and the appliances among them. No prices or part data
   go in, only shapes and looks. Look only: nothing in the job changes. */
'use strict';
const ARX = { busy: false, tex: 1024 };
let arLib = null;
function arLoad() {
  if (!arLib) arLib = Promise.all([photoLoad(), import(new URL('vendor/pt/usdz.min.js', document.baseURI).href)])
    .then(([P, U]) => ({ P, USDZExporter: U.USDZExporter })).catch(e => { arLib = null; throw e; });
  return arLib;
}
// The cabinets picked now (one, or several with Shift/Ctrl).
function arPicked() {
  const many = typeof multiIds === 'function' ? multiIds() : [];
  if (many.length > 1) return many;
  return ui.sel && ui.sel.type === 'cab' && cab(ui.sel.id) ? [ui.sel.id] : [];
}
// What an AR file can be made of right now, for the Walk file menu.
function arScopes() {
  const r = curRoom(), out = [{ id: 'room', label: `This room${r && r.name ? ' (' + r.name + ')' : ''}` }];
  const ids = arPicked();
  if (ids.length) out.push({ id: 'picked', label: ids.length === 1 ? 'The picked cabinet' : `The ${ids.length} picked cabinets` });
  const wid = ui.sel && ui.sel.type === 'wall' ? ui.sel.id : ids.length ? (cab(ids[0]) || {}).wall : null, w = wid && wall(wid);
  if (w && (S.cabinets || []).some(c => c.wall === wid)) out.push({ id: 'wall:' + wid, label: `${wallName(w)} only` });
  return out;
}
// Doorways, windows, passage doors and stairs belong to the walls, which stay out.
const arWallFixt = f => !!f && /door|opening|window|arch|pass|stair/i.test(f.kind || f.type || '');

async function arExport(scope = 'room') {
  if (ARX.busy) return;
  const wid = String(scope).startsWith('wall:') ? scope.slice(5) : null;
  const ids = new Set(scope === 'picked' ? arPicked() : wid ? (S.cabinets || []).filter(c => c.wall === wid).map(c => c.id) : []);
  const fixtIds = new Set(wid ? (S.fixtures || []).filter(f => f.wall === wid && !arWallFixt(f)).map(f => f.id) : []);
  if (scope !== 'room' && !ids.size) { flash('Pick the cabinets for the AR file first.'); return; }
  ARX.busy = true;
  const keep = { tab: ui.tab, view: ui.viewMode, render: ui.render3d, hidden: ui.hidden3d, cut: ui.cutaway, op: ui.wallOp, layers: ui.layers, open: ui.open, house: ui.house3d, sel: ui.sel, multi: ui.multi, multiW: ui.multiW, cam: null };
  const openWas = { ...openT };
  if (typeof WALK !== 'undefined' && WALK.on) walkStop();
  try {
    flash('Making the iPhone AR file…');
    if (ui.tab !== 'room') goTab('room');
    if (ui.viewMode !== '3d') setView('3d');
    await wxFrames(2); ensureRoomViewer();
    const v = roomViewer; if (!v || !v.ok) throw new Error('3D is not available in this browser');
    keep.cam = v.getView();
    // Realistic, the open room only, every front shut, nothing picked (no highlight colours), and only what we build.
    ui.sel = null; ui.multi = []; ui.multiW = [];
    ui.render3d = true; ui.hidden3d = false; ui.cutaway = false; ui.wallOp = 1; ui.house3d = false;
    ui.layers = { ...(ui.layers || {}), walls: false, ceiling: false, floor: false, lights: false, labels: false, fasteners: false, hardware: false, drawerBox: false, box: true, fronts: true, pulls: true, tops: true, molding: true, shapes: true, glass: true };
    ui.open = {}; Object.keys(openT).forEach(k => delete openT[k]);
    buildRoom3D(); await wxModels(); buildRoom3D(); await wxFrames(1);
    const { P, USDZExporter } = await arLoad();
    const sel = arSelect(v, ids, fixtIds, scope === 'room');
    if (!sel.n) throw new Error(scope === 'room' ? 'this room has nothing built to show' : 'nothing to show for those cabinets');
    const { scene } = photoScene(P, v, { ar: true, keep: sel.keep });
    const out = arScene(P, scene, sel.face);
    const usdz = await new USDZExporter().parseAsync(out, { quickLookCompatible: true, maxTextureSize: ARX.tex, includeAnchoringProperties: true, ar: { anchoring: { type: 'plane' }, planeAnchoring: { alignment: 'horizontal' } } });
    const clean = t => String(t || '').replace(/[^\w -]/g, '').trim();
    const what = scope === 'room' ? clean((curRoom() || {}).name) || 'Room' : wid ? clean(wallName(wall(wid))) : 'Picked cabinets';
    const name = `${clean(S.job.name) || 'Job'} ${what} AR.usdz`, blob = new Blob([usdz], { type: 'model/vnd.usdz+zip' });
    const mb = (blob.size / 1048576).toFixed(1);
    // Like the Walk file: in the hub it is saved in the job's Walk Files folder and copied, so Ctrl+V in an email attaches it.
    if (inHub()) {
      const where = await saveToJob(new File([blob], name, { type: blob.type }), 'walk');
      const clip = await fetch(`/api/ext/cabinet-designer/walk/clip?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: blob }).then(r => r.ok).catch(() => false);
      flash(clip ? `iPhone AR file copied (${mb} MB). Paste it into an email or text with Ctrl+V. Also saved to ${where}.` : `iPhone AR file saved to ${where} (${mb} MB). On an iPhone, tap it in Mail or Messages and pick AR.`);
    }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); flash(`iPhone AR file downloaded (${mb} MB)`); }
    return blob;
  } catch (e) {
    flash('Could not make the iPhone AR file: ' + (e && e.message || e)); console.error(e);
  } finally {
    ui.house3d = keep.house; ui.render3d = keep.render; ui.hidden3d = keep.hidden; ui.cutaway = keep.cut; ui.wallOp = keep.op; ui.layers = keep.layers; ui.open = keep.open;
    ui.sel = keep.sel; ui.multi = keep.multi; ui.multiW = keep.multiW;
    Object.assign(openT, openWas);
    ARX.busy = false;
    if (ui.tab === 'room') { renderRoom(); if (keep.cam && roomViewer) requestAnimationFrame(() => roomViewer.setView(keep.cam)); }
    if (keep.view !== ui.viewMode) setView(keep.view);
    if (keep.tab !== ui.tab) goTab(keep.tab);
  }
}
// Which of the 3D view's meshes go in, and which way the cabinets face. One rule for picked cabinets and a wall: their
// own parts, and anything that sits wholly within them (3" round), so the tops, molding, fillers, end panels and the
// range between them come along. A whole room: everything left once the walls and lights are off.
function arSelect(v, ids, fixtIds, all) {
  v.root.updateMatrixWorld(true);
  const tagOf = (x, k) => { for (let a = x; a && a !== v.root; a = a.parent) if (a.userData && a.userData[k] !== undefined) return a.userData[k]; return undefined; };
  const out = x => {
    for (let a = x; a && a !== v.root; a = a.parent) {
      const u = a.userData || {};
      if (u.land || u.wall || u.cut || u.isCeil || u.floorIn || u.seal || u.hlEdge || u.doorLeaf || u.winSky || u.hw || u.walkOn) return true;
      if (['lights', 'labels', 'ops', 'fasteners', 'hardware', 'drawerBox', 'floor'].includes(u.layer)) return true;
      // 0.64.746: a ghost option that is off, or the job's pieces an option that is on stands in for.
      if ((u.gpl || u.gplSub) && a.visible === false) return true;
    }
    const f = x.userData.fixtId && typeof fixtById === 'function' && fixtById(x.userData.fixtId);
    return arWallFixt(f);
  };
  const mine = x => { const c = tagOf(x, 'cabId'); return (c && ids.has(c)) || (x.userData.fixtId && fixtIds.has(x.userData.fixtId)); };
  const box = new THREE.Box3(), b = new THREE.Box3();
  let n = 0;
  if (!all) { v.root.traverse(x => { if (x.isMesh && x.visible && !out(x) && mine(x)) box.expandByObject(x); }); box.expandByScalar(3); }
  const keep = x => !out(x) && (all || mine(x) || (!box.isEmpty() && box.containsBox(b.setFromObject(x))));
  v.root.traverse(x => { if (x.isMesh && keep(x)) n++; });
  // Which way the cabinets face: each cabinet's front (its own +z) weighed by its width; the way most of them face wins.
  const dirs = new Map(), q = new THREE.Quaternion();
  v.root.traverse(x => {
    const c = x.userData && x.userData.cabId; if (!c || (x.parent && x.parent.userData && x.parent.userData.cabId === c)) return;
    if (!all && !ids.has(c)) return;
    const cb = cab(c); if (!cb) return;
    const d = new THREE.Vector3(0, 0, 1).applyQuaternion(x.getWorldQuaternion(q)), a = Math.round(Math.atan2(d.x, d.z) * 180 / Math.PI);
    dirs.set(a, (dirs.get(a) || 0) + (+cb.w || 1));
  });
  let face = 0, best = -1; dirs.forEach((w, a) => { if (w > best) { best = w; face = a * Math.PI / 180; } });
  return { keep, n, face };
}
// The copy made ready for AR Quick Look: no lights, the fronts turned to face you (+z), the middle of it where you
// tap and its floor on the floor. Quick Look has no picture offset/repeat it reads right and no two-sided surfaces,
// so each picture's placement goes into the surface's own map coordinates, and two-sided surfaces get a back face.
function arScene(P, scene, face) {
  const lights = []; scene.traverse(o => { if (o.isLight) lights.push(o); });
  lights.forEach(l => { if (l.target && l.target.parent) l.target.parent.remove(l.target); if (l.parent) l.parent.remove(l); });
  scene.environment = null; scene.background = null;
  const turn = new P.Matrix4().makeRotationY(-face);
  scene.updateMatrixWorld(true);
  const meshes = []; scene.traverse(o => { if (o.isMesh) meshes.push(o); });
  const out = new P.Scene(), bb = new P.Box3();
  const bakes = new Map(), texs = new Map(), mats = new Map(), backs = new Map();
  const hole = new P.MeshStandardMaterial({ transparent: true, opacity: 0 });
  const glass = new P.MeshStandardMaterial({ color: 0xdfe9e6, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.28 });
  // A picture with its placement taken out (the placement now lives in the map coordinates).
  const plain = t => {
    if (!t) return null; if (texs.has(t)) return texs.get(t);
    const n = t.clone(); n.repeat.set(1, 1); n.offset.set(0, 0); n.rotation = 0; n.center.set(0, 0); n.updateMatrix();
    // The USDZ writer reads pictures and canvases only: a picture made of raw pixels is drawn onto a canvas first.
    const im = t.image, ok = im instanceof HTMLImageElement || im instanceof HTMLCanvasElement || (typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap);
    if (!ok) {
      let cv = null;
      try {
        if (im && im.data && im.width && im.height && im.data.length >= im.width * im.height * 4) {
          cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
          cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(im.data.buffer, im.data.byteOffset, im.width * im.height * 4), im.width, im.height), 0, 0);
        }
      } catch (_) { cv = null; }
      if (!cv) { texs.set(t, null); return null; }
      n.image = cv;
    }
    texs.set(t, n); return n;
  };
  const same = (a, b) => a.repeat.equals(b.repeat) && a.offset.equals(b.offset) && a.rotation === b.rotation && a.center.equals(b.center);
  const mat = m => {
    if (mats.has(m)) return mats.get(m);
    let n;
    if (m === hole) n = hole;
    else if (m.transmission > 0) n = glass;
    else {
      n = m.clone(); const lead = m.map || m.normalMap || m.roughnessMap;
      ['map', 'normalMap', 'roughnessMap', 'alphaMap', 'emissiveMap'].forEach(k => { if (!m[k]) return; n[k] = lead && same(m[k], lead) ? plain(m[k]) : null; });
      n.bumpMap = null;
      const cut = n.alphaTest > 0 || n.transparent;
      ['map', 'normalMap', 'roughnessMap', 'emissiveMap'].forEach(k => { if (n[k]) n[k].userData = { ...(n[k].userData || {}), mimeType: cut && k === 'map' ? 'image/png' : 'image/jpeg' }; });
      if (n.alphaMap) n.alphaMap.userData = { ...(n.alphaMap.userData || {}), mimeType: 'image/png' };
      n.side = P.FrontSide;
    }
    mats.set(m, n); return n;
  };
  // The map coordinates of geometry g with picture t's placement put in.
  const bake = (g, t) => {
    if (!t || !g.attributes.uv) return g;
    t.updateMatrix(); const M = t.matrix;
    if (M.equals(new P.Matrix3())) return g;
    const key = g.uuid + '|' + M.elements.map(x => x.toFixed(6)).join(',');
    if (bakes.has(key)) return bakes.get(key);
    const n = g.clone(), uv = n.attributes.uv, p = new P.Vector2();
    for (let i = 0; i < uv.count; i++) { p.fromBufferAttribute(uv, i).applyMatrix3(M); uv.setXY(i, p.x, p.y); }
    uv.needsUpdate = true; bakes.set(key, n); return n;
  };
  // The faces of g turned round; with flip their normals reversed too (the same surface seen from behind).
  const turnFaces = (n, flip) => {
    const pa = n.attributes.position, na = n.attributes.normal, ua = n.attributes.uv;
    for (let i = 0; i + 2 < pa.count; i += 3) [pa, na, ua].forEach(a => { if (!a) return; for (let k = 0; k < a.itemSize; k++) { const t0 = a.array[(i + 1) * a.itemSize + k]; a.array[(i + 1) * a.itemSize + k] = a.array[(i + 2) * a.itemSize + k]; a.array[(i + 2) * a.itemSize + k] = t0; } });
    if (flip && na) for (let i = 0; i < na.array.length; i++) na.array[i] = -na.array[i];
    return n;
  };
  const back = g => { if (!backs.has(g)) backs.set(g, turnFaces(g.index ? g.toNonIndexed() : g.clone(), true)); return backs.get(g); };
  meshes.forEach(o => {
    const ms = [].concat(o.material).map(m => (m && m.visible !== false ? m : hole));
    if (ms.every(m => m === hole)) return;
    const lead = ms.length === 1 ? (ms[0].map || ms[0].normalMap || ms[0].roughnessMap) : null;
    // Several surfaces on one piece: each keeps its own picture placement only if they share it.
    const leads = ms.map(m => m.map || m.normalMap || m.roughnessMap).filter(Boolean);
    const one = lead || (leads.length && leads.every(t => same(t, leads[0])) ? leads[0] : null);
    const g = bake(o.geometry, one);
    const nm = ms.map(m => {
      const n = mat(m);
      if (one || n === glass) return n;
      // Different placements on one piece: the pictures go, the colours stay.
      const c = n.clone(); ['map', 'normalMap', 'roughnessMap', 'alphaMap', 'emissiveMap'].forEach(k => { c[k] = null; }); return c;
    });
    let M = new P.Matrix4().multiplyMatrices(turn, o.matrixWorld), geo = g;
    // A mirrored piece (USDZ has no mirror in a placement): its placement goes into its points, faces turned back round.
    if (M.determinant() < 0) { geo = turnFaces((g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(M), false); M = new P.Matrix4(); }
    const add = gg => { const x = new P.Mesh(gg, Array.isArray(o.material) ? nm : nm[0]); x.matrixAutoUpdate = false; x.matrix.copy(M); x.name = o.name || ''; out.add(x); };
    add(geo);
    if (ms.some(m => m.side === P.DoubleSide || m.side === P.BackSide)) add(back(geo));
    geo.computeBoundingBox(); bb.union(geo.boundingBox.clone().applyMatrix4(M));
  });
  // Its middle where you tap; the room's floor stays at the floor, so uppers keep their height.
  const c = bb.getCenter(new P.Vector3()), shift = new P.Matrix4().makeTranslation(-c.x, 0, -c.z);
  out.children.forEach(x => { x.matrix.premultiply(shift); });
  out.userData.size = bb.getSize(new P.Vector3());
  return out;
}
