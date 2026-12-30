// Walk file: one .html file a client can open in any browser (phone, tablet or computer, nothing to install) to walk
// through their job in first person. It holds the Realistic 3D of every room (parts, appliance models, pictures),
// the same Walk controls as the 3D view (js/walk3d.js, copied in as it is when the file is made) and the LARKUL
// logo. No prices, cut lists, drilling or part data go in: only shapes, looks and lights.
// Doors and drawers still open with a tap, and the time of day can be changed.
'use strict';
const WX = { busy: false, maxTex: 1024, floorTex: 2048 };
// 0.64.500: where interior designers open the designer file (viewer/ in this repo, published with the phone app).
const VIEWER_URL = 'https://larkul-custom.github.io/viewer/';

async function walkExport(opt = {}) {
  if (WX.busy) return;
  if (typeof CompressionStream === 'undefined') { flash('This browser cannot make a walk file (it needs a newer Chrome or Edge)'); return; }
  // 0.64.641 (Ayden 2026-12-21: "add a walk file that is the best performance"): Best performance = the phone file's
  // light contents (simple hardware, no outside view, no grain/shine maps) with pictures at half size (512 px, floor
  // 1024), and the player opens in its quickest mode on any device: baked light on, no lamp shadows, one picture pixel
  // per screen pixel, no soft shading, no mirror reflections. Phones, iPads and slow computers.
  WX.fast = !!opt.fast && !opt.designer;
  WX.busy = true; WX.phone = !!opt.phone || WX.fast; WX.designer = !!opt.designer && !WX.phone;
  WX.maxTex = WX.fast ? 512 : 1024; WX.floorTex = WX.fast ? 1024 : 2048;
  const keep = { tab: ui.tab, view: ui.viewMode, room: S.roomId, render: ui.render3d, hidden: ui.hidden3d, cut: ui.cutaway, op: ui.wallOp, layers: ui.layers, open: ui.open, house: ui.house3d, cam: null };
  const openWas = { ...openT };
  if (typeof WALK !== 'undefined' && WALK.on) walkStop();
  if (ui.sel) select(null);
  try {
    flash('Making the walk file…');
    if (ui.tab !== 'room') goTab('room');
    if (ui.viewMode !== '3d') setView('3d');
    await wxFrames(2); ensureRoomViewer();
    const v = roomViewer; if (!v || !v.ok) throw new Error('3D is not available in this browser');
    keep.cam = v.getView();
    // Realistic, every wall shown, no labels, every door and drawer shut.
    ui.render3d = true; ui.hidden3d = false; ui.cutaway = false; ui.wallOp = 1;
    ui.layers = { ...(ui.layers || {}), walls: true, ceiling: true, floor: true, labels: false, fasteners: false };
    ui.open = {}; Object.keys(openT).forEach(k => delete openT[k]);
    const ctx = wxCtx(), rooms = [], scenes = [];
    const list = S.rooms.filter(r => (r.walls && r.walls.length) || (r.cabinets && r.cabinets.length));
    // 0.63.53: rooms joined at their doorways (house.js) go in as one scene, so walking from one into the next is
    // seamless in the file too. Each room keeps its own plan and its place in the scene (M).
    ui.house3d = true;
    const done = new Set();
    // 0.64.654 (Ayden 2026-12-22, designer view): the designer file carries each look ticked In designer file (dkit.js)
    // as its own 3D: the rooms are built once as drawn, then once with each look on (put back after each). A room keeps
    // the scene of each look (r.looks), so the file swaps the whole job to a look.
    const looks = WX.designer && typeof dkFileLooks === 'function' ? dkFileLooks() : [];
    for (let li = 0; li <= looks.length; li++) {
    const lookBack = li ? dkLookPut(looks[li - 1], []) : null;
    try {
    done.clear();
    for (const r of list) {
      if (done.has(r.id)) continue;
      const H = (typeof houseOf === 'function' ? houseOf(r.id) : [{ r, M: { c: 1, s: 0, x: 0, y: 0 } }]).filter(h => !h.see && !done.has(h.r.id));
      H.forEach(h => done.add(h.r.id));
      if (S.roomId !== r.id) { S.roomId = r.id; if (v) v.fitted = false; }
      // 0.64.57: the room goes in with daylight as usual, plus what Only through windows adds (the invisible shell that
      // keeps the sun out but at the windows, and the sky light at each window), shown only when that light is picked.
      const L0 = S.job.layout;
      let sc;
      try {
        S.job.layout = { ...(L0 || {}), winOnly: false, noDay: false, lightsOff: false };
        // 0.64.504: the real ground round the house (site.js) is in before the scene is taken.
        if (typeof siteReady === 'function' && siteOf()) await siteReady();
        buildRoom3D(); await wxModels(); buildRoom3D(); v.fitShadow(); await wxFrames(1);
        sc = await wxScene(v, ctx, scenes.length);
        S.job.layout = { ...(L0 || {}), winOnly: true, noDay: false, lightsOff: false }; buildRoom3D();
        const wo = await wxWinOnly(v, ctx); if (wo) sc.children.push(wo);
      } finally { S.job.layout = L0; }
      const k = scenes.length; scenes.push(sc);
      if (li) H.forEach(h => { const R = rooms.find(x => x.id === h.r.id); if (R) { R.looks = R.looks || [R.scene]; R.looks[li] = k; } });
      else H.forEach(h => { if (list.includes(h.r)) rooms.push(withRoom(h.r, () => wxRoom(h.r, k, h.M, h.r.id === keep.room && h.r.id === r.id ? keep.cam : null))); });
    }
    } finally { if (lookBack) dkLookBack(lookBack); }
    }
    if (!rooms.length) throw new Error('this job has no rooms to walk');
    // 0.64.503: the designer file has each room's floor plan and wall elevations (the Print drawings, no prices).
    if (WX.designer) WX.draw = wxDrawings(list);
    // 0.64.654: and the Designer panel's data (dkit.js): looks, cabinet numbers, material boards, colors to match.
    if (WX.designer && typeof dkFileData === 'function') { try { WX.dk = await dkFileData(list, looks); } catch (e) { console.warn('designer kit', e); WX.dk = null; } }
    const html = await wxFile(rooms, scenes, ctx);
    const clean = t => String(t || '').replace(/[^\w -]/g, '').trim();
    // 0.64.500: the designer file (Send to designer) is the same file with the viewer's extras, named .cdview so it opens
    // in LARKUL Viewer (the web link or the Windows app), see viewer/README.md.
    const name = WX.designer ? `${clean(S.job.name) || 'Job'} for designers.cdview` : `${clean(S.job.name) || 'Job'} walkthrough${WX.fast ? ' (fast)' : WX.phone ? ' (phone)' : ''}.html`, blob = new Blob([html], { type: 'text/html' });
    const mb = (blob.size / 1048576).toFixed(1);
    // In the hub: saved to the job's Walk Files folder (0.64.89) and put on the clipboard as a file, so Ctrl+V in an email attaches it.
    if (inHub()) {
      const where = await saveToJob(new File([blob], name, { type: 'text/html' }), 'walk');
      const clip = await fetch(`/api/ext/cabinet-designer/walk/clip?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { 'Content-Type': 'text/html' }, body: blob }).then(r => r.ok).catch(() => false);
      const what = WX.designer ? 'Designer file' : 'Walk file';
      flash((WX.designer ? `${what} ${clip ? 'copied' : 'saved'} (${mb} MB)${clip ? ', paste it into an email with Ctrl+V. Also saved to ' + where : ' to ' + where}. They open it in LARKUL Viewer: ${VIEWER_URL}` : clip ? `Walk file copied (${mb} MB). Paste it into an email with Ctrl+V. Also saved to ${where}.` : `Walk file saved to ${where} (${mb} MB). Send it to the client; it opens in any browser.`) + (WX.designer ? '' : ` On an iPhone or iPad they open it in Safari at ${VIEWER_URL}.`));
    }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); flash(`${WX.designer ? 'Designer' : 'Walk'} file downloaded (${mb} MB)`); }
    return blob;
  } catch (e) {
    flash('Could not make the ' + (WX.designer ? 'designer' : 'walk') + ' file: ' + (e && e.message || e)); console.error(e);
  } finally {
    WX.designer = false; WX.draw = null; WX.dk = null;
    S.roomId = keep.room; ui.house3d = keep.house; ui.render3d = keep.render; ui.hidden3d = keep.hidden; ui.cutaway = keep.cut; ui.wallOp = keep.op; ui.layers = keep.layers; ui.open = keep.open;
    Object.assign(openT, openWas);
    WX.busy = false;
    if (ui.tab === 'room') { renderRoom(); if (keep.cam && roomViewer) requestAnimationFrame(() => roomViewer.setView(keep.cam)); }
    if (keep.view !== ui.viewMode) setView(keep.view);
    if (keep.tab !== ui.tab) goTab(keep.tab);
  }
}
// 0.64.34 (Ayden 2026-11-27: "i think ill just get rid of the share link entirely and just give them an option to download
// a file to walk through it"): the Share link button (0.64.27, the walk file put on the website) is gone; the walk file
// is the one way to send a walkthrough.
const wxFrames = n => new Promise(res => { const f = () => (n-- <= 0 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
// Waits for appliance and shape models that are still being read (each one redraws the room when it comes in).
async function wxModels() {
  const t0 = performance.now(); let calm = 0;
  while (performance.now() - t0 < 30000 && calm < 2) {
    const busy = typeof modelGeo === 'object' && Object.values(modelGeo).some(g => g && typeof g.then === 'function');
    calm = busy ? 0 : calm + 1;
    await new Promise(r => setTimeout(r, 120));
  }
  // 0.64.450: and every picture the room is still reading (a reclaimed plank top's boards, a stone): a file made right
  // after opening the job packed those pieces before their picture came in, plain white, and the room is built again
  // just after this with them in.
  if (typeof loadsSettled === 'function') await new Promise(r => loadsSettled(r, 30000 - (performance.now() - t0)));
}

/* ---------- The scene, packed small ---------- */
// Geometry goes into one binary block (normals as bytes, indexes as 16 bit where they fit, the same data stored once);
// materials, textures and pictures use three.js's own JSON format, with pictures shrunk to 1024 px (the floor 2048).
const WX_TEX = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'alphaMap', 'emissiveMap', 'aoMap', 'lightMap', 'displacementMap', 'specularMap', 'envMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'transmissionMap'];
function wxCtx() {
  return { meta: { geometries: {}, materials: {}, textures: {}, images: {}, shapes: {}, skeletons: {}, animations: {}, nodes: {} }, chunks: [], size: 0, seen: new Map(), mats: new Set(), badTex: new Set(), imgDone: new Set(), geo: new Map() };
}
function wxHash(u8) {
  let h = 2166136261 >>> 0, h2 = 0x9e3779b9;
  const n = u8.length, step = n > 4096 ? 1 : 1;
  for (let i = 0; i < n; i += step) { h ^= u8[i]; h = Math.imul(h, 16777619) >>> 0; h2 = (h2 + u8[i] * (i + 1)) >>> 0; }
  return n + ':' + h + ':' + h2;
}
function wxChunk(ctx, arr) {
  const u8 = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength), key = arr.constructor.name + wxHash(u8);
  if (ctx.seen.has(key)) return ctx.seen.get(key);
  const pad = (4 - ctx.size % 4) % 4; if (pad) { ctx.chunks.push(new Uint8Array(pad)); ctx.size += pad; }
  const ref = { $b: [ctx.size, arr.length, arr.constructor.name] };
  ctx.chunks.push(u8.slice()); ctx.size += u8.byteLength; ctx.seen.set(key, ref);
  return ref;
}
function wxAttrArray(a) {
  if (!a.isInterleavedBufferAttribute) return a.array;
  const out = new (a.array.constructor)(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent ? a.getComponent(i, k) : [a.getX, a.getY, a.getZ, a.getW][k].call(a, i);
  return out;
}
function wxGeo(g, ctx) {
  if (ctx.geo.has(g.uuid)) return ctx.geo.get(g.uuid);
  const attributes = {};
  for (const [name, a] of Object.entries(g.attributes)) {
    let arr = wxAttrArray(a), normalized = !!a.normalized;
    // 0.64.26: points rounded to 1/512" (a twentieth of a millimetre, never seen): the low bits go quiet and the file packs
    // about a third smaller.
    if (name === 'position' && arr instanceof Float32Array) { const q = new Float32Array(arr.length); for (let i = 0; i < arr.length; i++) q[i] = Math.round(arr[i] * 512) / 512; arr = q; }
    if (name === 'uv' && arr instanceof Float32Array) { const q = new Float32Array(arr.length); for (let i = 0; i < arr.length; i++) q[i] = Math.round(arr[i] * 4096) / 4096; arr = q; }
    if (name === 'normal' && arr instanceof Float32Array) { const q = new Int8Array(arr.length); for (let i = 0; i < arr.length; i++) q[i] = Math.round(Math.max(-1, Math.min(1, arr[i])) * 127); arr = q; normalized = true; }
    attributes[name] = { itemSize: a.itemSize, type: arr.constructor.name, array: wxChunk(ctx, arr), normalized };
  }
  if (!attributes.position) { ctx.geo.set(g.uuid, null); return null; }
  const data = { attributes };
  if (g.index) {
    let ix = g.index.array; let mx = 0; for (let i = 0; i < ix.length; i++) if (ix[i] > mx) mx = ix[i];
    if (mx < 65536 && !(ix instanceof Uint16Array)) ix = Uint16Array.from(ix);
    data.index = { type: ix.constructor.name, array: wxChunk(ctx, ix) };
  }
  if (g.groups && g.groups.length) data.groups = g.groups.map(x => ({ ...x }));
  ctx.meta.geometries[g.uuid] = { uuid: g.uuid, type: 'BufferGeometry', data };
  ctx.geo.set(g.uuid, g.uuid);
  return g.uuid;
}
// A texture's picture as a small JPEG (PNG when it has see-through parts), or null when it is not a picture.
async function wxImage(tex, ctx) {
  const src = tex.source || { uuid: tex.uuid, data: tex.image }, d = src.data;
  if (ctx.imgDone.has(src.uuid)) return !!ctx.meta.images[src.uuid];
  ctx.imgDone.add(src.uuid);
  if (!d || tex.isRenderTargetTexture || tex.isCubeTexture || tex.isDataTexture && !(d.data instanceof Uint8Array || d.data instanceof Uint8ClampedArray)) return false;
  if (typeof HTMLImageElement !== 'undefined' && d instanceof HTMLImageElement && !d.complete) { try { await d.decode(); } catch (_) { return false; } }
  const w = d.naturalWidth || d.videoWidth || d.width, h = d.naturalHeight || d.videoHeight || d.height; if (!w || !h) return false;
  const floor = typeof realFloor3 === 'function' && realFloor3.m && realFloor3.m.map === tex || !!(tex.userData && (tex.userData.floor || tex.userData.land));
  // 0.64.540: a photo background (pano.js) keeps 4096 px across: it is the whole view round the room, 2048 reads soft.
  const k = Math.min(1, (tex.userData && tex.userData.pano ? 4096 : floor ? WX.floorTex : WX.maxTex) / Math.max(w, h)), cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const g = cv.getContext('2d');
  try {
    if (d.data && !d.getContext && !(d instanceof HTMLImageElement)) { const t = document.createElement('canvas'); t.width = w; t.height = h; t.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.data.buffer, d.data.byteOffset, w * h * 4), w, h), 0, 0); g.drawImage(t, 0, 0, cw, ch); }
    else g.drawImage(d, 0, 0, cw, ch);
    const px = g.getImageData(0, 0, cw, ch).data; let alpha = false;
    for (let i = 3; i < px.length; i += 4 * 7) if (px[i] < 250) { alpha = true; break; }
    ctx.meta.images[src.uuid] = { uuid: src.uuid, url: alpha ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.82) };
    return true;
  } catch (e) { return false; }
}
async function wxPrepMats(v, ctx) {
  const mats = new Set();
  v.root.traverse(o => { if (o.material) [].concat(o.material).forEach(m => m && mats.add(m)); });
  // 0.64.169: the phone file leaves out the grain surface and shine maps (realSurf3), to stay light.
  for (const m of mats) for (const k of WX_TEX) { const t = m[k]; if (t && t.isTexture && ((WX.phone && t.userData && t.userData.surf) || !(await wxImage(t, ctx)))) ctx.badTex.add(t); }
}
function wxMat(m, ctx) {
  if (!m) return undefined;
  if (ctx.meta.materials[m.uuid]) return m.uuid;
  const off = []; WX_TEX.forEach(k => { if (m[k] && ctx.badTex.has(m[k])) { off.push([k, m[k]]); m[k] = null; } });
  const r1 = m.roughness; if (off.some(([k]) => k === 'roughnessMap') && m.userData && m.userData.rough0 != null) m.roughness = m.userData.rough0;
  try {
    const j = m.toJSON(ctx.meta);
    if (typeof realCeil3 === 'function' && realCeil3.m === m) j.userData = { ...(j.userData || {}), ceil: 1 };
    ctx.meta.materials[m.uuid] = j;
  } finally { off.forEach(([k, t]) => { m[k] = t; }); if (r1 !== undefined) m.roughness = r1; }
  return m.uuid;
}
// What the walk file keeps from each object's notes: what blocks the way, what opens, and nothing about parts.
function wxUserData(o) {
  const u = o.userData || {}, out = {};
  // 0.64.464: light switches (lg, lgName) too, so the file's Walk bar has the room's switches.
  // 0.64.528: ghost options (gpl, ghostplans.js) too, so the file's Walk bar shows or hides each one.
  // 0.64.57: ceiling cans (puck, k0: they ease off as daylight comes up, and Lights off reaches them) and the window sky
  // lights (winSky, winBounce) keep their notes, as in the app.
  ['noBounds', 'cut', 'layer', 'fixtId', 'wall', 'land', 'noAO', 'wallDetail', 'room', 'hw', 'hwHide', 'puck', 'k0', 'winSky', 'winBounce', 'walkOn', 'doorBlack', 'lg', 'lgName', 'gpl', 'gplSub', 'gplSubOf', 'gplClash', 'gplWait', 'shadeGlow', 'shKind', 'bounceRoom', 'panoSun'].forEach(k => { if (u[k] !== undefined && typeof u[k] !== 'object') out[k] = u[k]; });
  // 0.64.21: hinge links and guide middle members follow their door or drawer (hwFollow) in the file too.
  if (u.hwLink) out.hwLink = u.hwLink; if (u.hwP) out.hwP = u.hwP; if (u.hwHalf) out.hwHalf = true;
  if (u.cabId) out.cabId = u.cabId;
  if (Array.isArray(u.walkBoxes)) out.walkBoxes = u.walkBoxes.map(a => a.slice());   // 0.64.665: a wall's doorways stay open
  // 0.64.470: a mirror's glass and the room's box its reflection lines up with (real3d.js).
  if (Array.isArray(u.mir)) out.mir = u.mir.slice();
  if (u.open && u.cabId) {
    const op = u.open;
    if (op.kind === 'door') out.open = { kind: 'door', sign: op.sign, swing: doorSwing(o), ...(op.lead ? { lead: op.lead } : {}) };
    else if (op.kind === 'lid') out.open = { kind: 'lid', max: op.max };
    else if (op.kind === 'pocket') out.open = { kind: 'pocket', sign: op.sign, base: { x: op.base.x, z: op.base.z }, dx: op.dx, dz: op.dz };
    else if (op.kind === 'rollout') out.open = { kind: 'rollout', out: op.out, ...(op.own ? { own: 1 } : {}) };
    else if (op.kind === 'drop') out.open = { kind: 'drop', down: op.down, pace: op.pace };   // 0.64.629: a pull-down unit
    else out.open = { kind: 'drawer', travel: drawerOut(o) };
    if (op.fk && op.kind !== 'pocket') out.open.fk = op.fk;   // 0.64.349: opens on its own (frontToggle, walk3d.js)
    // 0.64.357: the cabinet's open order (fronts opening after others, frontOrder in build.js) goes with it.
    if (op.fk && typeof frontOrder === 'function') { const c = cab(u.cabId), ord = c && frontOrder(c); if (ord) out.open.order = ord; }
  }
  // 0.64.249: a curtain's or blind's moving part (softMove, plain numbers) and the fixture it opens with.
  if (u.open && u.open.kind === 'soft' && u.openId) { out.openId = u.openId; out.open = { ...u.open }; }
  // 0.64.606: a lift-up lid (view3d.js lidHinge3) opens on a tap too.
  if (u.open && u.open.kind === 'lid' && u.openId && !u.cabId) { out.openId = u.openId; out.open = { kind: 'lid', max: u.open.max }; }
  if (u.doorLeaf) out.doorLeaf = JSON.parse(JSON.stringify(u.doorLeaf));
  // 0.64.500: the designer file's Photo render and Blender (photo.js photoScene) need to know the ceiling and where the
  // floor stops under the walls. Look only, nothing about parts or prices.
  if (WX.designer) { if (u.isCeil) out.isCeil = true; if (u.floorIn && typeof u.floorIn === 'object') out.floorIn = JSON.parse(JSON.stringify(u.floorIn)); }
  return Object.keys(out).length ? out : null;
}
function wxNode(o, ctx) {
  if (o.isSprite || o.isCamera || o.userData.hlEdge) return null;
  // 0.64.30 (Ayden 2026-11-27: "remove the hinges guides and locks and remove the background outside"): the Phone walk
  // file (0.64.38) carries no hinges, plates, drawer guides or locks and no outside landscape (sky dome, ground, trees);
  // the Computer one keeps them, like the app.
  // 0.64.540: Pure black stays (one plain dome, nothing to slow a phone down), so the phone sees black past the room too.
  if (WX.phone && (o.userData.hw || (o.userData.land && o.userData.land !== 'root' && o.userData.land !== 'black'))) return null;
  // 0.64.522: a room's own bounce light, hidden until Walk stands in that room (walk3d.js walkCullRooms), goes in too.
  // 0.64.586 (Ayden 2026-12-18: "walk file when loaded doesnt show any pullouts or cabinet interior parts", "no drawers",
  // "no shelves"): hardware, drawer boxes and insides of a shut cabinet (hwHide) are hidden by the 3D view while it is
  // shut (hwCull3, since 0.64.365; the insides since 0.64.454), so the room was packed without them and the file had
  // nothing to show when a cabinet opened. They go in: the file hides and shows them itself (walkHwCull).
  if (o.visible === false && !o.userData.cut && !o.userData.hwHide && !o.userData.gplSub && !o.userData.gpl && !(o.isLight && o.userData.bounceRoom)) return null;
  let j;
  if (o.isLight) { j = o.toJSON().object; delete j.children; }
  else {
    o.updateMatrix();
    j = { uuid: o.uuid, type: o.isMesh ? 'Mesh' : o.isLineSegments ? 'LineSegments' : o.isLine ? 'Line' : o.isPoints ? 'Points' : 'Group', matrix: o.matrix.toArray().map(n => Math.round(n * 1e5) / 1e5) };
    if (o.geometry && (o.isMesh || o.isLine || o.isPoints)) {
      const m0 = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m0 || m0.visible === false) return null;
      j.geometry = wxGeo(o.geometry, ctx); if (!j.geometry) return null;
      j.material = Array.isArray(o.material) ? o.material.map(m => wxMat(m, ctx)) : wxMat(o.material, ctx);
    }
  }
  if (o.castShadow) j.castShadow = true;
  if (o.receiveShadow) j.receiveShadow = true;
  if (o.renderOrder) j.renderOrder = o.renderOrder;
  if (o.frustumCulled === false) j.frustumCulled = false;
  const ud = wxUserData(o); if (ud) j.userData = ud; else delete j.userData;
  // 0.64.595: the job's pieces a ghost option stands in for start hidden (the option starts shown); the Walk bar brings them back.
  // 0.64.746: an option that starts off (it clashes with one that is on) is packed too, hidden, so the file can turn it on.
  if ((o.userData.gplSub || o.userData.gpl) && !o.visible) j.visible = false;
  // 0.64.57: a spot light's aim (ceiling cans shine straight down, window sky lights into the room). The aim point is
  // not packed on its own, so the cans in the file all pointed at one spot on the floor.
  if (o.isSpotLight && o.target && o.target.parent === o.parent) j.userData = { ...(j.userData || {}), tgt: o.target.position.toArray() };
  const kids = o.children.map(c => wxNode(c, ctx)).filter(Boolean);
  if (kids.length) j.children = kids;
  if (j.type === 'Group' && !kids.length && !(ud && ud.open)) return null;
  return j;
}
// The 3D scene as it stands (one room, or the rooms joined to it), packed.
async function wxScene(v, ctx, k) {
  v.root.updateMatrixWorld(true);
  await wxPrepMats(v, ctx);
  const kids = v.root.children.map(c => wxNode(c, ctx)).filter(Boolean);
  return { uuid: THREE.MathUtils.generateUUID(), type: 'Group', matrix: new THREE.Matrix4().toArray(), userData: { scene: k }, children: kids };
}
// 0.64.57: what Only through windows adds to the room just built (winSeal3 shell, windowSky3 lights), in one group the
// walk file shows only with that light picked.
// 0.64.586: only the shell and the window lights themselves. A joined room has its shell inside the room's group, and the
// whole room group went in here, so the file carried every joined room twice (the second copy, built without the 3D
// view's hidden insides, sat in this group, shown only with Only through windows).
async function wxWinOnly(v, ctx) {
  v.root.updateMatrixWorld(true);
  const own = o => o.userData.seal || (o.isLight && (o.userData.winSky || o.userData.winBounce));
  const pick = o => {
    if (own(o)) return wxNode(o, ctx);
    if (o.isLight || o.visible === false || (!o.isGroup && o.type !== 'Object3D')) return null;
    const kids = o.children.map(pick).filter(Boolean); if (!kids.length) return null;
    o.updateMatrix();
    const j = { uuid: o.uuid, type: 'Group', matrix: o.matrix.toArray().map(n => Math.round(n * 1e5) / 1e5), children: kids };
    const ud = wxUserData(o); if (ud) { delete ud.open; j.userData = ud; }
    return j;
  };
  const kids = v.root.children.map(pick).filter(Boolean);
  return kids.length ? { uuid: THREE.MathUtils.generateUUID(), type: 'Group', matrix: new THREE.Matrix4().toArray(), userData: { winOnly: 1 }, children: kids } : null;
}
// One room as the Walk needs it (the open room's own plan), in scene k at place M.
function wxRoom(r, k, M, cam) {
  const L = typeof roomLights === 'function' ? roomLights() : [];
  return {
    id: r.id, name: r.name || 'Room', cam: cam && cam.mode !== 'ortho' ? cam : null, scene: k, M,
    lamps: L.some(l => l.kind === 'ceiling') || (typeof AUTO_CEIL === 'object' && AUTO_CEIL.n > 0),
    sunFace: typeof sunFacing === 'function' ? sunFacing() : null,
    walls: S.walls.map(w => ({ id: w.id, x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2, thick: w.thick, height: w.height, hidden: !!w.hidden })),
    fixtures: (S.fixtures || []).filter(f => /door|opening|window|arch|pass|stair/i.test(f.kind || f.type || '')).map(f => wxFixt(f)),
    cabs: (S.cabinets || []).map(c => ({ wall: c.wall, side: c.side, w: c.w })),
  };
}
// Doorways and windows as the Walk needs them (where they are in the wall and where they lead); nothing else.
function wxFixt(f) {
  const out = {};
  for (const [k, val] of Object.entries(f)) if (val === null || ['string', 'number', 'boolean'].includes(typeof val)) out[k] = val;
  delete out.price; delete out.cost; delete out.note; delete out.notes;
  return out;
}

/* ---------- Drawings (designer file) ---------- */
// 0.64.500 (Ayden 2026-12-16): each room's floor plan and wall elevations, drawn by Print's own pages (print.js
// printPlanPage / printElevPage: the Builder drawings, dimensions and cabinet numbers, no prices), only the drawing
// kept. The styles they use go with them: every rule of the app's stylesheets that matches something in them.
function wxDrawings(list) {
  if (typeof printPlanPage !== 'function' || typeof printElevPage !== 'function') return null;
  const head = () => '', svgOf = h => { const m = /<svg class="mp-svg"[\s\S]*<\/svg>/.exec(h || ''); return m ? m[0] : ''; };
  const rooms = {};
  list.forEach(r => {
    const out = [];
    try { const p = svgOf(printPlanPage(r, head)); if (p) out.push({ name: 'Floor plan', svg: p }); } catch (e) { console.warn('designer plan', e); }
    try { printWallSides(r).forEach(ws => { const e = svgOf(printElevPage(r, ws, head)); if (e) out.push({ name: ws.name, svg: e }); }); } catch (e) { console.warn('designer elevations', e); }
    if (out.length) rooms[r.id] = out;
  });
  if (!Object.keys(rooms).length) return null;
  const box = document.createElement('div'); box.className = 'mp-page mp-draw'; box.style.cssText = 'position:fixed;left:-10000px;top:0;width:800px;height:600px';
  box.innerHTML = Object.values(rooms).flat().map(d => d.svg).join(''); document.body.appendChild(box);
  let css = '';
  try {
    for (const sh of document.styleSheets) {
      let rules; try { rules = sh.cssRules; } catch (_) { continue; }
      for (const r of rules || []) {
        if (r.type !== 1 || !r.selectorText) continue;
        if (/(^|,)\s*:root\b/.test(r.selectorText) && /--/.test(r.cssText)) { css += r.cssText.replace(/:root/g, '.wxd-draw') + '\n'; continue; }
        let hit = false; try { hit = !!box.querySelector(r.selectorText) || box.matches(r.selectorText); } catch (_) {}
        if (hit) css += r.cssText + '\n';
      }
    }
  } finally { box.remove(); }
  return { css, rooms };
}

/* ---------- The file ---------- */
async function wxText(url) { const r = await fetch(url); if (!r.ok) throw new Error('could not read ' + url); return r.text(); }
async function wxDataUrl(url) { const b = await (await fetch(url)).blob(); return new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(b); }); }
async function wxGzip(parts) {
  const s = new Blob(parts).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(s).blob();
}
// The Walk's own styles from the app, so the walk file looks like Walk in the 3D view.
function wxWalkCss() {
  let out = '';
  for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch (_) { continue; } for (const r of rules || []) if ((r.selectorText && /walk/.test(r.selectorText)) || (r.type === 7 && /walk/.test(r.name))) out += r.cssText + '\n'; }  // 0.64.467: with the spinner's turn (@keyframes walkspin)
  return out;
}
// 0.64.424 (Ayden 2026-12-15, walk file "aoNormalOf is not defined"): the Realistic look (js/real3d.js: corner shading,
// sun, lights) goes in as the WHOLE file, like walk3d.js, instead of a hand-picked list of its functions: 0.64.405 added
// aoNormalOf there and the list never got it, so every walk file stopped at the first frame. Anything still picked one
// by one below (from other files) is checked by the cabinet guard (guard/cabinets/walkfile.js): a name the file's code
// uses that the file doesn't carry fails the check.
// 0.64.500 (Ayden 2026-12-16): the designer file also carries the app's Photo render (js/photo.js) and Blender export
// (js/export3d.js) whole, the path tracer, and the Blender add-on, with WXD_SHIM answering the names they use.
function wxPlayerCode(lib) {
  const dz = lib.photo ? [lib.photo, lib.ex3, wallPt.toString(), `const WXD_PT = ${JSON.stringify(lib.pt)};\nconst BLEND_ADDON = ${JSON.stringify(lib.addon || '')};\n${WXD_SHIM}`, ...(typeof wxdKit === 'function' ? [dkLab, dkPalette, dkNear, dkRoles, wxdKit].map(f => f.toString()) : [])] : [];
  const fns = [Viewer3D, progExt3, progPrep3, progReady3, progLinkCheck3, progLinkLater3, progGate3, progNext3, progBg3, texWarm3, shadowKeep3, hwCull3, lightRig3, lightRigOff3, keepLooks3, sunTurn, landSun, pocketMove, wg, roomViewDir, hwLinkSet, hwFollow, softMove].map(f => f.toString()).join('\n');
  const consts = `const BEVEL3 = ${JSON.stringify(BEVEL3)};\nconst surfLate3 = new WeakMap(), surfOf3 = ${surfOf3.toString()};\nconst ease = ${ease.toString()};\nconst CASE = ${JSON.stringify(CASE)};\nconst fixtInner = ${fixtInner.toString()};\n${doorType.toString()}\n${doorHasLeaf.toString()}\nconst fixtList = () => S.fixtures || [];\nconst fixtById = id => fixtList().find(f => f.id === id);\n`;
  // 0.64.711: the code ends by telling the file's opener (WX_BOOT) it is ready; WX_BOOT starts it once the rooms are unpacked.
  return [lib.three, lib.orbit, lib.icons, WX_SHIM, lib.real, consts, fns, lib.walk, ...dz, wxPlayer.toString(), 'window.WXGO = function () { wxPlayer(WXDATA); }; if (window.WXREADY) window.WXREADY();'].join('\n;\n');
}
async function wxFile(rooms, scenes, ctx) {
  const [three, orbit, icons, walk, real, logo, bake] = await Promise.all([wxText('vendor/three.min.js'), wxText('vendor/OrbitControls.js'), wxText('js/icons.js'), wxText('js/walk3d.js'), wxText('js/real3d.js'), wxDataUrl('img/logo.png'), wxText('js/walkbake.js')]);
  const dz = WX.designer ? await Promise.all([wxText('js/photo.js'), wxText('js/export3d.js'), wxText('vendor/pt/pathtracer.min.js'), wxText('blender/cabinet_designer_blender.py')]) : null;
  const meta = ctx.meta, vals = o => Object.values(o);
  const data = {
    v: 1, phone: !!WX.phone, fast: WX.fast ? 1 : 0, designer: WX.designer ? 1 : 0, ...(WX.designer && WX.draw ? { draw: WX.draw } : {}), ...(WX.designer && WX.dk ? { dk: WX.dk } : {}), name: S.job.name || 'Your job', made: new Date().toISOString().slice(0, 10), sun: typeof SUN === 'object' ? SUN.hour : 15, sky: typeof sunSkyNow === 'function' ? sunSkyNow() : null, winOnly: typeof winOnlyNow === 'function' && winOnlyNow(), noDay: typeof noDayNow === 'function' && noDayNow(), lightsOff: typeof lightsOffNow === 'function' && lightsOffNow(),
    // 0.64.464: the light switches that are off (lights.js), as in the app; the file's Walk bar switches them.
    lgOff: typeof lightGroupsSync === 'function' ? lightGroupsSync() : {},
    // 0.64.477: the rooms whose lights are off seen from the other rooms of the house (lights.js lightAwaySync).
    lgAway: typeof lightAwaySync === 'function' ? lightAwaySync() : {},
    rooms,
    scene: { metadata: { version: 4.5, type: 'Object', generator: 'Cabinet Designer walk file' }, geometries: vals(meta.geometries), materials: vals(meta.materials), textures: vals(meta.textures), images: vals(meta.images), object: { uuid: THREE.MathUtils.generateUUID(), type: 'Group', matrix: new THREE.Matrix4().toArray(), children: scenes } },
  };
  const enc = new TextEncoder(), code = wxScriptSafe(wxPlayerCode({ three, orbit, icons, walk: walk + '\n;\n' + bake, real, ...(dz ? { photo: dz[0], ex3: dz[1], pt: dz[2], addon: dz[3] } : {}) })), json = enc.encode(JSON.stringify(data));
  // 0.64.711 (Ayden 2026-12-26: "it's telling everybody it's a virus ... I want a file they can download that doesn't look
  // like a virus"): the code used to ride gzipped in the packed block and was unpacked into a new script when opened.
  // Hidden code that unpacks itself and runs is how virus emails sneak past scanners ("HTML smuggling"), so mail, Drive
  // and antivirus flagged the file. The code now sits in the file as plain script anyone can read (id wxc, after
  // WX_BOOT); the packed block holds only the rooms (data, never run). Its head keeps the code length, now 0.
  const head = new Uint32Array([0, json.length]), pad = new Uint8Array((4 - (8 + json.length) % 4) % 4);
  const gz = await wxGzip([head, json, pad, ...ctx.chunks]);
  const b64 = await new Promise(res => { const f = new FileReader(); f.onload = () => res(String(f.result).split(',')[1]); f.readAsDataURL(gz); });
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // 0.64.355 (Ayden 2026-12-11: "can it detect when its opened without downloading it and just tell them they need to
  // download the file"): a preview (email, Google Drive, OneDrive, a phone's file viewer) runs no code, so the file says
  // it in plain words that need no code: a note at the very top for viewers that show the file as text, and the card
  // below, readable even when the preview drops the styles. Running code hides it; see WX_BOOT for framed previews.
  return `<!doctype html>
<!-- DOWNLOAD THIS FILE FIRST. This is a 3D walkthrough of your job from LARKUL Custom. A preview (email, Google Drive,
     OneDrive, a phone's file viewer) can't show it. Download or save the file, then open it in Chrome, Safari or Edge.
     On an iPhone or iPad: save it to Files, then open ${VIEWER_URL} in Safari and tap "Open a job file". -->
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">
<title>${esc(data.name)} · Walkthrough</title><meta name="description" content="3D walkthrough by LARKUL Custom">
<style>${wxWalkCss()}\n${WX_CSS}${WX.designer && typeof WXK_CSS === 'string' ? '\n' + WXK_CSS : ''}</style></head><body>
<div class="wx-wrap view3d-wrap" id="wxwrap"><div class="wx-host" id="wxhost"></div></div>
<div class="wx-load" id="wxload"><img src="${logo}" alt="LARKUL Custom" width="160" height="80" style="height:80px;width:auto"><b>${esc(data.name)}</b>
<p class="wx-dl" style="font-size:20px;font-weight:700;margin:6px 0 0">Please download this file to see your 3D walkthrough</p>
<span id="wxmsg">You’re looking at a preview, and a preview can’t show the 3D. Download or save the file, then open it in Chrome, Safari or Edge. It works best on a computer.</span>
<p class="wx-dl wx-ios" style="margin:4px 0 0;max-width:520px"><b>On an iPhone or iPad:</b> tap Share, then <b>Save to Files</b>. Then open <a href="${VIEWER_URL}" target="_blank" rel="noopener">${VIEWER_URL.replace(/^https:\/\/|\/$/g, '')}</a> in Safari, tap <b>Open a job file</b> and pick this file.</p>
<a id="wxhere" class="btn link" href="#" hidden>Try it here anyway</a><i class="wxbar"><em></em></i></div>
<script>${WX_EARLY}</script>
<img id="wxlogo" src="${logo}" alt="" hidden>
<script id="wxd" type="application/octet-stream">${b64}</script>
<script>${WX_BOOT}</script>
<script id="wxc">${code}</script></body></html>`;
}
// 0.64.711: the player code goes in the page as a plain script, so nothing in it may end the script tag early.
function wxScriptSafe(code) { return code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '\\x3C!--'); }
// 0.64.607 (Ayden 2026-12-19: "a tiny loading screen with my logo on the front ... so they know their walkthrough is
// loading"): runs as soon as the browser reaches it, before it reads the packed block (megabytes, seconds on a phone),
// so a downloaded file shows the logo card saying it is opening from the first moment instead of "Please download this
// file". A preview that runs no code keeps the download words; one in a frame is left to WX_BOOT ("Try it here anyway").
const WX_EARLY = `(function () { try { if (window.self !== window.top) return; } catch (_) { return; }
  var l = document.getElementById('wxload'), m = document.getElementById('wxmsg'); if (!l || !m) return;
  l.className = 'wx-load run'; m.textContent = 'Opening your 3D walkthrough…'; })();`;
// Unpacks the file: the code and the room come gzipped in one block (about a quarter of the size).
const WX_BOOT = `(async function () {
  var msg = function (t) { var m = document.getElementById('wxmsg'); if (m) m.textContent = t; };
  // 0.64.27: the card's own words are for a viewer that runs no code (a phone's file preview); running code says so.
  // Anything that goes wrong while opening is written on the card, so a phone shows why instead of waiting forever.
  var ld = document.getElementById('wxload');
  // 0.64.637 (Ayden 2026-12-21: "the html walk files will work on iphone right?"): an iPhone or iPad only previews a
  // file from Mail or Files and never runs it, but Safari runs it opened through LARKUL Viewer (viewer/, the web link).
  var DL = ' If you opened it from an email or a preview, download the file first, then open it in Chrome, Safari or Edge. On an iPhone or iPad, save it to Files and open it at ${VIEWER_URL} in Safari.';
  window.WXDL = DL;
  // 0.64.424 (Ayden 2026-12-15): a mistake in the file's own code (a name it doesn't carry, like "aoNormalOf is not
  // defined") is not fixed by downloading, so it no longer says to; it says the file needs making again.
  var FIX = ' This is a problem in the file itself, not your computer or browser. Please let LARKUL Custom know so they can send you a new one.';
  var tip = function (e, t) { return (e && /^(Reference|Type|Syntax|Range)Error$/.test(e.name)) || /\\b(Reference|Type|Syntax|Range)Error\\b/.test(String(t)) ? FIX : DL; };
  window.WXTIP = tip;
  // 0.64.355: a preview that runs code inside a frame (some mail and file sites) keeps the download card up, with a
  // way to try anyway. Opened from a download (file://) or a link, the page is never in a frame.
  var framed = false; try { framed = window.self !== window.top; } catch (_) { framed = true; }
  if (framed) {
    var here = document.getElementById('wxhere');
    if (here) { here.hidden = false; await new Promise(function (r) { here.onclick = function (e) { e.preventDefault(); here.remove(); r(); }; }); }
  }
  if (ld && !/\\brun\\b/.test(ld.className)) ld.className += ' run';
  msg('Opening your 3D walkthrough…');
  var fail = function (t, e) { if (document.getElementById('wxload')) { msg('This walkthrough could not open: ' + t + '.' + tip(e, t)); if (ld) ld.className = 'wx-load err'; } };
  window.addEventListener('error', function (e) { fail(e.message || 'an error', e.error); });
  window.addEventListener('unhandledrejection', function (e) { fail((e.reason && e.reason.message) || String(e.reason), e.reason); });
  setTimeout(function () { var m = document.getElementById('wxmsg'); if (m && document.getElementById('wxload') && / …$|…$/.test(m.textContent)) m.textContent += ' (taking a while: if nothing changes, close other apps and tabs and open the file again.' + DL + ')'; }, 30000);
  try {
    if (typeof DecompressionStream === 'undefined') { msg('Please open this file in an up to date Chrome, Safari, Edge or Firefox.' + DL); if (ld) ld.className = 'wx-load err'; return; }
    // 0.64.26: the browser's own base64 reader (fetch of a data: link) is many times quicker on a phone than a loop.
    var el0 = document.getElementById('wxd'), t = el0.textContent, blob; el0.remove();
    try { blob = await (await fetch('data:application/octet-stream;base64,' + t)).blob(); }
    catch (_) { var s = atob(t), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); s = null; blob = new Blob([u]); }
    t = null; msg('Unpacking the rooms…');
    var buf = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    msg('Building the 3D…'); await new Promise(function (r) { requestAnimationFrame(function () { setTimeout(r, 0); }); });
    var head = new Uint32Array(buf, 0, 2), dec = new TextDecoder();
    var json = JSON.parse(dec.decode(new Uint8Array(buf, 8 + head[0], head[1]))), at = 8 + head[0] + head[1]; at += (4 - at % 4) % 4;
    window.WXDATA = { data: json, bin: buf.slice(at) };
    // 0.64.711: the player is the plain script after this one (id wxc); it may still be loading on a slow phone.
    if (!window.WXGO) await new Promise(function (r) { window.WXREADY = r; });
    window.WXGO();
  } catch (e) { fail(e && e.message || e, e); }
})();`;

// Names the Walk and the 3D view expect from the app, answered by the walk file.
const WX_SHIM = `
const ui = { viewMode: '3d', tab: 'room', sel: null, render3d: true, hidden3d: false, open: {}, layers: {} };
const S = { walls: [], fixtures: [], rooms: [], roomId: null, cabinets: [], shapes: [] };
let roomViewer = null, openAnim = 0, R3 = true;
const openT = {}, plain3 = {}, pullPlain3 = {}, metal3 = {}, matCache3 = {}, viewers = [], AUTO_CEIL = { n: 0 };
const $ = s => document.querySelector(s);
const has3D = () => typeof THREE !== 'undefined';
const WXP = { scenes: {}, shown: null, opens: new Set(), order: {}, lamps: false, ceil: null };
function setView() {} function select() {} function fixSel() {} function save() {} function view3dPreset() {} function render() {}
function ensureRoomViewer() {} function renderRoom() {} function fitView() {}
function flash(t) { const f = document.getElementById('wxflash'); if (!f) return; f.textContent = t; f.hidden = false; clearTimeout(flash.t); flash.t = setTimeout(() => { f.hidden = true; }, 2600); }
function curRoom() { return S.rooms.find(r => r.id === S.roomId) || S.rooms[0]; }
function roomById(id) { return S.rooms.find(r => r.id === id); }
function switchRoom(id) { if (!roomById(id) || id === S.roomId) return; wxShow(id); }
function roomQuiet(id) { switchRoom(id); }
// Where a room is in the scene on show: rooms joined to the open one share its scene (see walk3d.js walkM).
function houseM(id) { const r = roomById(id), c = curRoom(); return r && c && r.scene === c.scene ? r.M || { c: 1, s: 0, x: 0, y: 0 } : null; }
function buildRoom3D() {
  const v = roomViewer; if (!v) return;
  // Door leaves stand as far open as the Walk says (the app redraws them; here they turn in place).
  if (typeof DOORS === 'object') v.root.traverse(o => { const d = o.userData.doorLeaf; if (d) doorLeafPose(o, ease(doorAjar(d.id))); });
  v.requestRender();
}
function wall(id) { return S.walls.find(w => w.id === id); }
function cab(id) { return WXP.opens.has(id) ? { id, order: WXP.order[id] || null } : null; }
function openable(c) { return !!c && WXP.opens.has(c.id); }
function clearDoorLimits() {}
function setOpen(ids, v) { ids.forEach(id => { const was = !!ui.open[id]; if (v === undefined ? !ui.open[id] : v) ui.open[id] = true; else delete ui.open[id]; frontPartReset(id, was); }); wxAnimateOpen(); }
function roomLights() { return WXP.lamps ? [{ kind: 'ceiling' }] : []; }
// 0.64.57: the light picked in the walk file (Daylight + lights, Lights only, Window light only).
function winOnlyNow() { return !!WXP.winOnly; }
function realCeil3() { return WXP.ceil || (WXP.ceil = new THREE.MeshStandardMaterial()); }
function onAllFingersUp() {}
// 0.64.28: problems after the walkthrough opened are listed in a small box at the bottom (tap it to hide), so a phone
// shows what went wrong instead of just stopping.
function wxLog(t) {
  let b = document.getElementById('wxlog');
  if (!b) { b = document.createElement('div'); b.id = 'wxlog'; b.className = 'wx-log'; b.addEventListener('click', () => { b.hidden = true; }); document.body.appendChild(b); }
  const line = document.createElement('div'); line.textContent = String(t).slice(0, 300); b.appendChild(line);
  while (b.children.length > 6) b.firstChild.remove();
  b.hidden = false;
}
window.addEventListener('error', e => { if (!document.getElementById('wxload')) wxLog('Error: ' + (e.message || 'unknown') + (e.lineno ? ' (line ' + e.lineno + ')' : '')); });
window.addEventListener('unhandledrejection', e => { if (!document.getElementById('wxload')) wxLog('Error: ' + ((e.reason && e.reason.message) || e.reason)); });
// A picture bigger than max pixels is drawn smaller (phones: less graphics memory).
function wxShrinkTex(t, max) {
  const im = t.image; if (!im || !im.width || Math.max(im.width, im.height) <= max || !(im instanceof HTMLImageElement || im instanceof HTMLCanvasElement || (typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap))) return;
  const k = max / Math.max(im.width, im.height), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
  try { c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); t.image = c; t.needsUpdate = true; } catch (_) {}
}
`;

// 0.64.500 (Ayden 2026-12-16): what the designer file adds to the walk file: Look around as well as Walk, the time of
// day, and the app's own Photo render and Blender export (js/photo.js and js/export3d.js, carried whole). These answer
// the names those two use from the app.
const WXD_SHIM = `
S.job = { get name() { return (window.WXDATA && WXDATA.data && WXDATA.data.name) || 'Job'; } };
function inHub() { return false; }
function lightsOffNow() { return typeof WALK === 'object' && !!WALK.dark; }
function noDayNow() { return !!WXP.noDay; }
function lightMode() { return WXP.mode || 'day'; }
function steadyNow() { return false; }
// 0.64.504: the real site (site.js) is already baked into the file's scene; export3d.js only asks whether it is loaded.
const SITE = { data: true };
// The path tracer comes in the file (WXD_PT), loaded the first time a photo or Blender file is made.
photoLoad = function () {
  if (!photoLib) photoLib = import(URL.createObjectURL(new Blob([WXD_PT], { type: 'text/javascript' }))).catch(e => { photoLib = null; throw e; });
  return photoLib;
};
// The room's drawings (made by Print in Cabinet Designer, see wxDrawings), one at a time, fitted to the screen.
function wxdDraw() {
  const D = WXDATA.data.draw, list = D && D.rooms[S.roomId]; if (!list) { flash('No drawings for this room'); return; }
  if (!document.getElementById('wxdcss')) { const st = document.createElement('style'); st.id = 'wxdcss'; st.textContent = D.css; document.head.appendChild(st); }
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const box = document.createElement('div'); box.className = 'wxd-draw';
  box.innerHTML = '<div class="wxd-dhead"><b>' + esc((curRoom() || {}).name || '') + '</b><span class="wxd-dtabs">' + list.map((d, i) => '<button class="btn sm" data-i="' + i + '" aria-pressed="' + (i === 0) + '">' + esc(d.name) + '</button>').join('') + '</span><button class="btn sm" data-x="1">' + icon('close') + 'Close</button></div><div class="wxd-dpic mp-page mp-draw"></div>';
  document.body.appendChild(box);
  const pic = box.querySelector('.wxd-dpic'), show = i => { pic.innerHTML = list[i].svg; box.querySelectorAll('[data-i]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.i === i))); };
  show(0);
  box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x) box.remove(); else show(+b.dataset.i); });
  const esc2 = e => { if (e.key === 'Escape') { box.remove(); removeEventListener('keydown', esc2, true); } }; addEventListener('keydown', esc2, true);
}
// Photo and Blender in the Walk bar too (they shoot from where you stand), and Look around in the bar at the bottom.
function wxdUI(v, bar) {
  document.body.classList.add('wx-dz');
  const tools = '<button class="btn" data-wxd="photo" title="A photo-quality picture of this view (takes a minute or two)">' + icon('camera') + 'Photo</button>'
    + '<button class="btn" data-wxd="blender" title="Open this view in Blender (free from blender.org) for a photo">' + icon('cube') + 'Blender</button>';
  const draw = WXDATA.data.draw ? '<button class="btn" data-wxd="draw" title="The floor plan and wall elevations of this room">' + icon('elev') + 'Drawings</button>' : '';
  const box = document.createElement('span'); box.className = 'wxd-tools';
  box.innerHTML = '<button class="btn primary" data-wxd="walk" title="Walk through the rooms">' + icon('walk') + 'Walk</button>'
    + '<label class="wx-sun" title="Time of day">' + icon('sun') + '<input id="wxsun" type="range" min="5" max="22" step="0.25" value="' + SUN.hour + '" aria-label="Time of day"><span id="wxsunl">' + sunLabel(SUN.hour) + '</span></label>' + tools + draw;
  bar.appendChild(box);
  box.querySelector('#wxsun').addEventListener('input', e => walkSunSet(v, +e.target.value));
  const go = (k, b) => {
    if (b) b.blur();
    if (k === 'walk') { walkStart(); return; }
    // A full screen walk is left first, so the picture's window shows.
    if (WALK.on) walkFull(false);
    if (k === 'photo') photoOpen(); else if (k === 'blender') blenderExport(); else if (k === 'draw') wxdDraw();
  };
  bar.addEventListener('click', e => { const b = e.target.closest('[data-wxd]'); if (b) go(b.dataset.wxd, b); });
  const ui0 = walkUI;
  walkUI = function (v2, on) {
    ui0(v2, on);
    const st = on && WALK.ui && WALK.ui.querySelector('[data-walk=stop]'); if (!st) return;
    const t = document.createElement('span'); t.className = 'wxd-tools'; t.innerHTML = tools.replace(/class="btn"/g, 'class="btn sm"');
    st.before(t);
    t.addEventListener('pointerdown', e => e.stopPropagation());
    t.addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('[data-wxd]'); if (b) go(b.dataset.wxd, b); });
  };
}
`;

// The walk file's page: everything below runs in the client's browser, not in Cabinet Designer.
function wxPlayer(W) {
  const D = W.data, bin = W.bin;
  // Geometry: point each attribute at its part of the binary block.
  const T = { Float32Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, Float64Array };
  D.scene.geometries.forEach(g => {
    const fix = a => { if (a && a.array && a.array.$b) { const [o, n, t] = a.array.$b; a.array = new T[t](bin, o, n); } };
    Object.values(g.data.attributes).forEach(fix); fix(g.data.index);
  });
  const host = document.getElementById('wxhost'), wrap = document.getElementById('wxwrap'), logo = document.getElementById('wxlogo').src;
  // 0.64.30: the simple look (now only with ?lite=1 on the link) draws without smoothed edges.
  const gc0 = HTMLCanvasElement.prototype.getContext, fastStart = new URLSearchParams(location.search).get('lite') === '1';
  if (fastStart) HTMLCanvasElement.prototype.getContext = function (t, o) { return gc0.call(this, t, o && typeof o === 'object' ? { ...o, antialias: false } : o); };
  let v;
  try { v = new Viewer3D(host); } finally { HTMLCanvasElement.prototype.getContext = gc0; }
  roomViewer = v; viewers.push(v);
  // 0.64.355: no 3D at all is what most previews that do run code give; the download card says what to do.
  if (!v.ok) { document.getElementById('wxmsg').textContent = 'This viewer can’t show 3D. Download or save the file, then open it in Chrome, Safari or Edge. It works best on a computer.'; document.getElementById('wxload').className = 'wx-load'; return; }
  // 0.64.28: a phone that runs out of graphics memory drops the 3D; it's noted on screen and brought back when the
  // browser allows (every look and picture is sent to the graphics chip again).
  const el3 = v.renderer.domElement;
  el3.addEventListener('webglcontextlost', e => { e.preventDefault(); wxLog('The phone dropped the 3D (graphics memory). Trying to bring it back…'); });
  el3.addEventListener('webglcontextrestored', () => {
    v.scene.traverse(o => [].concat(o.material || []).forEach(m => { if (!m) return; m.needsUpdate = true; for (const k in m) if (m[k] && m[k].isTexture) m[k].needsUpdate = true; }));
    v.renderer.shadowMap.needsUpdate = true; v.requestRender(); wxLog('3D back.');
  });
  v.setReal(true); SUN.hour = D.sun || 15; SUN.sky = D.sky || null;
  S.rooms = D.rooms;
  // 0.64.28 (Ayden 2026-11-27: the link "loads once then freezes after running like 7 frames"): phones and tablets run a
  // safe mode. One picture pixel per screen pixel, never changed while walking (changing the picture's size makes the
  // phone set up its drawing memory again, and Walk's speed check did that as you started and stopped). No soft shade
  // (it draws the whole room a second time into extra pictures each frame). One small sun shadow, drawn only when
  // something changes; no lamp shadows. Pictures at most 1024 px. Add ?safe=1 to the link to try it on a computer,
  // ?safe=0 to turn it off on a phone.
  const qs = new URLSearchParams(location.search), force = qs.get('safe');
  WXP.debug = qs.get('debug') === '1';
  WXP.phone = force === '1' ? true : force === '0' ? false : !!D.phone || matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;
  // 0.64.641: the Best performance file runs this mode on every device (?safe=0 still turns it off).
  if (D.fast && force !== '0') WXP.phone = true;
  // 0.64.709: the Phone and Best performance files keep the app's light: no light or time of day controls (walk3d.js walkNoLight).
  WXP.noLight = !!(D.phone || D.fast);
  const phone = WXP.phone;
  if (phone) {
    v.renderer.setPixelRatio(1); v.sun.shadow.mapSize.set(1024, 1024); v.resize();
    AO.on = false; walkRes = function () {};
    v.renderer.shadowMap.autoUpdate = false;
  }
  // 0.64.641: the Best performance file opens with baked light (walkbake.js): the lamps' light and shadows are worked
  // out once, so walking and opening fronts draw no lamp lights at all. The Walk bar's Baked light button turns it off.
  if (D.fast && typeof BAKE === 'object') BAKE.want = true;
  // 0.64.29 (Ayden 2026-11-27: "literally runs at like 5 frames a second even with the safe=1 added", on the PC): a
  // browser drawing 3D without the graphics card (hardware acceleration off or the card refused, so the computer's main
  // chip draws every pixel) runs this room at about 5 frames a second, the same as Ayden saw. Such a browser, or any
  // that walks slower than about 20 frames a second, switches once to Simple look: no shadows, plain (matte) surfaces,
  // and a smaller picture stretched to the screen; about 8 times quicker there. ?lite=1 forces it, ?lite=0 never.
  const soft = (() => { try { const gl = v.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); const n = String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(n) ? n : ''; } catch (_) { return ''; } })();
  WXP.soft = soft;
  // 0.64.710: ?debug=1 shows what draws the 3D (the graphics card's name, or that the browser draws without it).
  if (WXP.debug) { let n = soft; try { const gl = v.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); n = n || String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch (_) { } wxLog('Drawing with: ' + n + (soft ? ' (no graphics card: hardware acceleration is off or refused)' : '')); }
  const liteQ = qs.get('lite'), mats = new Map();
  const plain = m => {
    if (!m || !(m.isMeshStandardMaterial)) return m;
    let l = mats.get(m); if (l) return l;
    l = new THREE.MeshLambertMaterial({ color: m.color, map: m.map, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity, alphaMap: m.alphaMap, transparent: m.transparent, opacity: m.opacity, side: m.side, depthWrite: m.depthWrite, visible: m.visible, toneMapped: m.toneMapped });
    l.userData = m.userData; l.name = m.name; mats.set(m, l); return l;
  };
  const liteObj = o => o.traverse(x => { if (x.isMesh && x.material) x.material = Array.isArray(x.material) ? x.material.map(plain) : plain(x.material); });
  window.wxLite = why => {
    if (WXP.lite) return; WXP.lite = why;
    const r = v.renderer; AO.on = false;
    r.shadowMap.enabled = false; mats.forEach(l => { l.needsUpdate = true; });
    Object.values(WXP.scenes).flat().forEach(liteObj); liteObj(v.scene);
    if (WXP.ceil) WXP.ceil = mats.get(WXP.ceil) || WXP.ceil;
    v.requestRender();
  };
  // 0.64.33 (Ayden 2026-11-27: "that share link looks so bad there is no point of it, could we do a 3d preview that they
  // can rotate maybe at near full quality"): the walkthrough opens at the full look (shadows, soft shading, smooth edges,
  // shiny surfaces) and draws only when something moves; a moment after it stops, one full picture.
  // Phones keep their safe mode (one size, no soft shading). ?lite=1 on the link still gives the old simple look.
  walkRes = function () {};
  // 0.64.426 (Ayden 2026-12-15: "get really blurry when you move even a little ... its rebuilding the lighting every
  // time i even shift my head"): moving starts at full sharpness and only gets smaller when this computer really
  // can't keep up (moveQ3, the same check as the app's Walk); a computer drawing without its graphics card may still go
  // down to 20%. The shadows are kept while you look round and walk and on the still picture after it, and drawn again
  // only when something changes (a door or drawer, the light, the time of day): before, every stop drew every light's
  // shadow again, the pause and the light "rebuilding" after each little move.
  const D2 = WXP.draft = { full: v.renderer.getPixelRatio(), movedAt: 0, t: 0, q: {} };
  v.controls.addEventListener('change', () => { D2.movedAt = performance.now(); });
  const movedAt = () => Math.max(D2.movedAt, (typeof WALK === 'object' && WALK.movedAt) || 0);
  v.beforeDraw = () => {
    // Hinges, guides and screws behind shut doors are hidden when looking around too, not only while walking.
    if (!v.walk && typeof walkHwCull === 'function') walkHwCull(v);
    const r = v.renderer;
    if (WXP.lite) {
      AO.on = false;
      v.scene.traverse(x => { if (x.isMesh && x.material && x.material.isMeshStandardMaterial) x.material = plain(x.material); });
      if (WXP.ceil && mats.get(WXP.ceil)) WXP.ceil = mats.get(WXP.ceil);
      return;
    }
    if (phone) { AO.on = false; r.shadowMap.autoUpdate = false; return; }
    const now = performance.now(), moving = now - movedAt() < 200, anim = typeof openAnim !== 'undefined' && !!openAnim;
    const w = v.host.clientWidth, h = v.host.clientHeight; if (!w || !h) return;
    // 0.64.710 (Ayden 2026-12-25, Chrome on his home PC: "the full detail one gets so blurry when moving is actually
    // sickening"): the picture never gets smaller or softer while moving, on any computer; the same picture moving and
    // still. A browser drawing without its graphics card (soft) leaves out the soft shade all the time instead, so its
    // look doesn't change when you stop.
    const pr = D2.full;
    if (Math.abs(r.getPixelRatio() - pr) > 0.001) { r.setPixelRatio(pr); r.setSize(w, h, false); }
    v.aoMove = soft ? 'off' : '';
    r.shadowMap.autoUpdate = false;
    // 0.64.454: a door or drawer moving redraws the shadows a light or two a frame (walkShadowsSoon), not all every frame.
    // 0.64.712: and the frame after it stops too (walking: the kept shadows, walkShCacheStep, finish it), not every light's
    // shadow at once (that frame drew the house once per light: the hitch at the end of every opening).
    if (anim || (D2.anim && v.walk)) walkShadowsSoon(v); else if (v.shDirty !== false) r.shadowMap.needsUpdate = true;
    v.shDirty = false; D2.anim = anim;
    // 0.64.712: no full picture a moment after the last move: since 0.64.710 it is the same picture moving and still.
  };
  // A picture that takes over 1.5 s to draw is noted on screen (what the phone was doing helps find what froze it).
  const draw0 = v.draw.bind(v);
  v.draw = function () {
    const t0 = performance.now(); draw0(); const dt = performance.now() - t0;
    // 0.64.710: noted for us only (?debug=1 on the link); a client never sees a red bar about a slow picture.
    if (dt > 1500 && WXP.debug && WXP.shownOnce && (phone || now0() - movedAt() < 200)) wxLog(`A picture took ${(dt / 1000).toFixed(1)} s to draw (${WALK.on ? 'walking' : 'looking around'}${typeof openAnim !== 'undefined' && openAnim ? ', opening' : ''}).`);
  };
  const now0 = () => performance.now();
  if (liteQ === '1') wxLite('asked');
  // 0.64.57 (Ayden 2026-11-30: "no option in the walk file for lights only, window light only"): the Walk bar picks the
  // light. Daylight + lights: as the app shows it. Lights only: no daylight at all (the sun, sky and outside go dark,
  // as at night), only the room's lights. Window light only: the app's Only through windows (daylight comes in only
  // at the windows, the sun's patches move with the time of day, the room's lights stay on). Lights off still turns
  // the room's lights off with any of them.
  const sunAt0 = sunAt;
  sunAt = h => sunAt0(WXP.noDay ? 2 : h);
  // 0.64.191: the file opens with the light picked in the app's 3D view (Lights only, Window light, lights off).
  WXP.mode = D.noDay ? 'night' : D.winOnly ? 'win' : 'day';
  window.wxLightMode = m => {
    WXP.mode = m; WXP.winOnly = m === 'win'; WXP.noDay = m === 'night';
    Object.values(WXP.scenes).flat().forEach(o => { if (o.userData.winOnly) o.visible = WXP.winOnly; });
    const sl = WALK.ui && WALK.ui.querySelector('.walksun input');
    if (sl) { sl.disabled = WXP.noDay; sl.parentElement.title = WXP.noDay ? 'No daylight with Lights only' : 'Time of day'; }
    v.fitShadow(); v.renderer.shadowMap.needsUpdate = true; v.requestRender();
  };
  const walkUI0 = walkUI;
  walkUI = function (v2, on) {
    walkUI0(v2, on);
    if (!on || !WALK.ui) return;
    // 0.64.665 (Ayden 2026-12-22: too many options): no Light picker on the bar; the file keeps the light picked in the app.
    wxLightMode(WXP.mode);
  };
  // Walk only: no Stop walking (the button is hidden, Esc only leaves full screen); a room picked from the list is
  // walked from its own start.
  // 0.64.500: the designer file also has Look around (turn the room like the 3D view), so Stop walking works there.
  const walkStop0 = walkStop;
  if (!D.designer) walkStop = () => { if (WXP.switching) walkStop0(); };
  window.wxGoRoom = id => {
    const dark = !!WALK.dark;
    const was = !!WALK.on;
    WXP.switching = true; try { walkStop0(); wxShow(id); if (was || !D.designer) walkStart(); } finally { WXP.switching = false; }
    if (WALK.on || dark || walkLgAny()) { WALK.dark = dark; walkLights(v); walkLightsBtn(); walkGroupBtns(); v.requestRender(); }
  };
  const say = t => { const m = document.getElementById('wxmsg'); if (m) m.textContent = t; };
  new THREE.ObjectLoader().parseAsync(D.scene).then(all => {
    // 0.64.450: the pieces that never move joined into one per look (walkBatch, walk3d.js), before the rooms are listed.
    // 0.64.712: a room on its own is packed without a room group (its parts straight in the look's group): the look's
    // group stands in for it while joining, so the still parts along each wall join too (walkBatchWide), as in a house.
    const solo = all.children.filter(g => !g.children.some(c => c.userData.room));
    solo.forEach(g => { g.userData.room = 'wx:' + g.userData.scene; });
    try { WXP.batch = walkBatch(all); } catch (e) { wxLog('Could not join pieces: ' + (e && e.message || e)); }
    finally { solo.forEach(g => { g.children.forEach(c => { if (c.userData.wide) delete c.userData.room; }); delete g.userData.room; }); }
    all.children.forEach(g => { WXP.scenes[g.userData.scene] = g.children.slice(); });
    // 0.64.57: spot lights aimed where they were in the app.
    all.traverse(x => { const t = x.userData.tgt; if (x.isSpotLight && t && x.parent) { x.target.position.fromArray(t); x.parent.add(x.target); } });
    Object.values(WXP.scenes).flat().forEach(o => o.traverse(x => {
      if (x.userData.open && x.userData.cabId) { WXP.opens.add(x.userData.cabId); if (x.userData.open.order) WXP.order[x.userData.cabId] = x.userData.open.order;
        if (x.userData.open.kind === 'drop') (WXP.slow || (WXP.slow = {}))[x.userData.cabId] = x.userData.open.pace; }
      // 0.64.249: curtains and blinds start as they were drawn.
      if (x.userData.open && x.userData.openId && x.userData.open.kind !== 'soft') WXP.opens.add(x.userData.openId);
      else if (x.userData.open && x.userData.openId) { const id = x.userData.openId; WXP.opens.add(id); (WXP.cloth || (WXP.cloth = new Set())).add(id); if (x.userData.open.start) { ui.open[id] = true; openT[id] = 1; } softMove(x, openT[id] || 0); }
      if (x.material) [].concat(x.material).forEach(m => { if (m && m.userData && m.userData.ceil) WXP.ceil = m; });
      // 0.64.470: mirrors reflect the room here too (real3d.js mirOn3).
      if (Array.isArray(x.userData.mir) && x.isMesh && typeof MIR3 !== 'undefined' && !D.fast) MIR3.add(x);
      if (phone && x.isLight && x.castShadow) x.castShadow = false;
      if (phone && x.material) [].concat(x.material).forEach(m => { if (m) for (const k in m) if (m[k] && m[k].isTexture) wxShrinkTex(m[k], 1024); });
    }));
    WALK.lgOff = { ...(D.lgOff || {}) }; WALK.lgAway = { ...(D.lgAway || {}) };
    wxUI();
    wxShow(D.rooms[0].id, true);
    say('Getting the picture ready…');
    // 0.64.467: the looks are built by Walk's own loading screen (walkReady: a step at a time, spinner and bar moving),
    // not all at once here first (that froze the page, spinner and all, for as long as it took).
    requestAnimationFrame(() => setTimeout(() => {
      WXP.shownOnce = true;
      // 0.64.57 (Ayden 2026-11-30: "it still asks if you want to look around in 3d like a pan camera instead of the walk
      // only option"): the file opens straight into Walk; there is no turn-around view to pick.
      // 0.64.500: the designer file opens in Look around (Walk is a button away).
      // 0.64.607: Walk's loading screen is the file's logo card (walk3d.js walkLoadScreen), so it carries straight on.
      WALK.loadHead = `<img src="${logo}" alt="LARKUL Custom" style="height:80px;width:auto"><b>${String(D.name || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))}</b>`;
      if (!D.designer) try { walkStart(); } catch (e) { wxLog('Walk could not start: ' + (e && e.message || e)); }
      if (WALK.on) { WALK.dark = !!D.lightsOff; walkLights(v); walkLightsBtn(); walkGroupBtns(); v.requestRender(); }
      const l = document.getElementById('wxload'); if (l) l.remove();
    }, 0));
  }).catch(e => { say('This walkthrough could not open: ' + (e && e.message || e) + '.' + (window.WXTIP ? window.WXTIP(e, e && e.message) : window.WXDL || '')); const l = document.getElementById('wxload'); if (l) l.className = 'wx-load err'; });

  window.wxShow = (id, first) => {
    const r = roomById(id); if (!r) return;
    // A room joined to the one on show is already in the scene: only the open room changes.
    const same = WXP.shown === r.scene;
    if (!same) {
      while (v.root.children.length) v.root.remove(v.root.children[0]);
      (WXP.scenes[r.scene] || []).forEach(o => { if (o.userData.winOnly) o.visible = !!WXP.winOnly; v.root.add(o); }); WXP.shown = r.scene;
    }
    S.roomId = id; S.walls = r.walls || []; S.fixtures = r.fixtures || []; S.cabinets = r.cabs || []; WXP.lamps = !!r.lamps; WXP.sunFace = r.sunFace || null;
    if (!same) { WXP.ceil = null; v.root.traverse(x => { if (x.material) [].concat(x.material).forEach(m => { if (m && m.userData && m.userData.ceil) WXP.ceil = m; }); }); v.fitShadow(); }
    if (!(typeof WALK !== 'undefined' && WALK.on)) { if (r.cam) v.setView(r.cam); else v.look(roomViewDir(0.75)); }
    v.requestRender();
    const sel = document.getElementById('wxroom'); if (sel) sel.value = id;
    const nm = document.getElementById('wxrname'); if (nm) nm.textContent = r.name;
  };

  // Doors and drawers open with the same moves as Cabinet Designer, using the swing each one was given there.
  window.wxAnimateOpen = () => {
    if (openAnim) return;
    let last = performance.now(), first = true;
    const step = now => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; let moving = false;
      new Set([...Object.keys(openT), ...Object.keys(ui.open)]).forEach(id => {
        const goal = ui.open[id] ? 1 : 0, cur = openT[id] || 0;
        if (Math.abs(goal - cur) < 1e-3) { openT[id] = goal; return; }
        openT[id] = cur + Math.sign(goal - cur) * Math.min(Math.abs(goal - cur), dt / (WXP.cloth && WXP.cloth.has(id) ? 1 : WXP.slow && WXP.slow[id] || 0.45)); moving = true;
      });
      frontShownT.moving = false; frontShownT.fr = (frontShownT.fr || 0) + 1;
      v.root.traverse(o => { const op = o.userData.open, oid = o.userData.cabId || o.userData.openId; if (!op || !oid) return; let t = openT[oid] || 0;
        if (op.kind === 'soft') { softMove(o, t); return; }
        if (op.fk) t = frontShownT(o, oid, t, dt);   // 0.64.349: one front at a time
        if (op.kind === 'pocket') { const m = pocketMove(o, t); o.rotation.y = op.sign * m.a; o.position.set(op.base.x + m.dx, 0, op.base.z + m.dz); }
        else if (op.kind === 'lid') o.rotation.x = -ease(t) * op.max;
        else if (op.kind === 'door') o.rotation.y = op.sign * (op.lead ? ease(t) * ease(t) : ease(t)) * op.swing;
        else if (op.kind === 'rollout') o.position.z = (op.own ? ease(t) : rollOut3(t)) * op.out;
        else if (op.kind === 'drop') o.position.y = dropY(t, op.down);
        else o.position.z = ease(t) * op.travel;
        hwFollow(o);
      });
      // 0.64.712: after the first frame, a move only (as the app's animateOpen): no look or light check each frame.
      v.requestRender(first ? undefined : 'move'); first = false;
      moving = moving || frontShownT.moving;
      openAnim = moving ? requestAnimationFrame(step) : 0;
      // Safe mode draws shadows only on a change: once the door or drawer stops. Full look while walking: the shadows
      // still due finish a light or two a frame (beforeDraw, walkShadowsSoon).
      if (!moving) { if (phone || !v.walk) v.renderer.shadowMap.needsUpdate = true; else walkShadowsSoon(v); }
    };
    openAnim = requestAnimationFrame(step);
  };

  // The page around the 3D: logo and job name, room picker, time of day, Walk; a welcome card to start.
  function wxUI() {
    const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const top = document.createElement('div'); top.className = 'wx-top';
    top.innerHTML = `<img src="${logo}" alt="LARKUL Custom"><div><b>${esc(D.name)}</b><span id="wxrname"></span></div>`;
    // 0.64.57: the file is Walk only, so the bar below holds just the room picker (time of day and light are in the
    // Walk bar at the top).
    const bar = document.createElement('div'); bar.className = 'wx-bar';
    bar.innerHTML = D.rooms.length > 1 ? `<select id="wxroom" aria-label="Room">${D.rooms.map(r => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')}</select>` : '';
    const fl = document.createElement('div'); fl.className = 'wx-flash'; fl.id = 'wxflash'; fl.hidden = true;
    wrap.append(top, bar, fl);
    const rs = bar.querySelector('#wxroom'); if (rs) rs.addEventListener('change', () => { rs.blur(); wxGoRoom(rs.value); });
    if (D.designer && typeof wxdUI === 'function') wxdUI(v, bar);
    // 0.64.654: the Designer panel (dkit.js wxdKit): notes and color picks, looks, materials, inspiration.
    if (D.designer && typeof wxdKit === 'function') wxdKit(v, bar);
  }
  window.wxBtn = () => { if (typeof renderRoomWalkBtn === 'function') renderRoomWalkBtn(); };
}

const WX_CSS = `

/* 0.64.500: the designer file (wxdUI): Walk, time of day, Photo and Blender in the bar at the bottom while looking
   around; Photo and Blender in the Walk bar too, and Stop walking back to looking around. */
.wx-dz .wx-wrap [data-walk=stop]{display:inline-flex}
.wxd-tools{display:inline-flex;align-items:center;gap:8px}.wx-dz .wx-bar select{max-width:200px}.wx-bar .wx-sun{padding:0 4px}
.wxd-draw{position:fixed;inset:0;z-index:35;background:#fff;display:flex;flex-direction:column}
.wxd-dhead{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid var(--line);flex-wrap:wrap}.wxd-dtabs{display:flex;gap:6px;flex-wrap:wrap;flex:1}
.wxd-dtabs .btn[aria-pressed=true]{background:var(--ink);color:#fff;border-color:var(--ink)}
.wxd-dpic{flex:1;min-height:0;display:flex;padding:12px;overflow:auto;touch-action:pinch-zoom}.wxd-dpic svg{flex:1;width:100%;height:100%;min-height:0}
.photo-modal{position:fixed;inset:0;z-index:40;background:rgba(20,24,32,.55);display:flex;align-items:center;justify-content:center;padding:16px}
.photo-card{background:var(--panel);border-radius:12px;padding:12px;max-width:min(96vw,1400px);max-height:94vh;display:flex;flex-direction:column;gap:10px;box-shadow:0 10px 40px rgba(0,0,0,.3)}
.photo-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.photo-head .grow{flex:1}.photo-st{color:var(--t-n);font-size:13px}
.photo-pic{min-height:0;overflow:auto}.photo-pic canvas,.photo-pic img{display:block;max-width:100%;max-height:72vh;margin:auto}.photo-card [hidden]{display:none!important}
.photo-bar{height:4px;background:var(--line);border-radius:2px;overflow:hidden}.photo-bar i{display:block;height:100%;width:0;background:var(--accent)}
:root{--accent:#2563eb;--panel:#fff;--line:#d8dce3;--t-n:#56647a;--ink:#1d2533;color-scheme:light}
*{box-sizing:border-box}html,body{margin:0;height:100%;overflow:hidden;background:#e4e1db;font:14px/1.4 'IBM Plex Sans',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:var(--ink);-webkit-tap-highlight-color:transparent}
.wx-wrap{position:fixed;inset:0}.wx-host{position:absolute;inset:0}.wx-host canvas{display:block;width:100%!important;height:100%!important;touch-action:none}
.walkui{position:absolute;inset:0}
.wx-wrap:has(.walkui) #walk3d,.wx-wrap:has(.walkui) .wx-sun{display:none}
.wx-wrap [data-walk=stop]{display:none}.wx-bar:empty{display:none}
.walklight{display:flex}.walklight select{font:inherit;font-size:12px;font-weight:600;color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:5px 6px;background:var(--panel);cursor:pointer}
.walksun:has(input:disabled){opacity:.45}
/* 0.64.162: the room picker with Back and Next room sits in the Walk bar; the old one at the bottom goes while walking. */
.walkroom{display:inline-flex;align-items:center;gap:4px}.walkroom select{font:inherit;font-size:12px;font-weight:600;color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:5px 6px;background:var(--panel);max-width:160px;cursor:pointer}
.wx-wrap:has(.walkroom) .wx-bar{display:none}
/* 0.64.57: the file is always walking, so the job name moves to the bottom left, clear of the Walk bar at the top. */
.wx-wrap:has(.walkui) .wx-top{top:auto;bottom:max(12px,env(safe-area-inset-bottom))}
.ic{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;flex:none}
.btn{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--panel);color:var(--ink);border-radius:8px;padding:7px 12px;font:inherit;font-weight:600;cursor:pointer}
.btn.sm{padding:4px 9px;font-size:12px}.btn.primary{background:var(--accent);border-color:var(--accent);color:#fff}
.btn.big{font-size:16px;padding:12px 22px;border-radius:10px}.btn.link{border:0;background:none;color:var(--t-n);font-weight:500;text-decoration:underline}
.wx-top{position:absolute;left:max(12px,env(safe-area-inset-left));top:max(12px,env(safe-area-inset-top));display:flex;align-items:center;gap:10px;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:6px 12px 6px 6px;max-width:calc(100% - 24px);z-index:6}
.wx-top img{height:34px;width:auto}.wx-top div{display:flex;flex-direction:column;min-width:0}.wx-top b,.wx-top span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.wx-top span{font-size:12px;color:var(--t-n)}
.wx-bar{position:absolute;left:50%;transform:translateX(-50%);bottom:max(14px,env(safe-area-inset-bottom));display:flex;align-items:center;gap:8px;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:6px;z-index:6;max-width:calc(100% - 24px)}
.wx-bar select{font:inherit;border:1px solid var(--line);border-radius:8px;padding:7px 8px;background:#fff;max-width:40vw}
.wx-sun{display:flex;align-items:center;gap:6px;color:var(--t-n);font-size:12px;white-space:nowrap}.wx-sun input{width:110px;accent-color:var(--accent)}
.wx-load{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:#f4f3f0;z-index:20;padding:16px;text-align:center}.wx-load img{height:80px}.wx-load span{color:var(--t-n)}
.wx-load p{max-width:520px}.wx-load span{max-width:520px}.wx-load.run .wx-dl,.wx-load.err .wx-dl,.wx-load [hidden]{display:none!important}.wx-load .btn.link{font-size:13px}
.wx-load.run span::before{content:'';display:block;width:26px;height:26px;margin:4px auto 10px;border:3px solid var(--line);border-top-color:var(--accent);border-radius:50%;animation:wxspin .8s linear infinite}
@keyframes wxspin{to{transform:rotate(360deg)}}
/* 0.64.607: the logo card is also Walk's loading screen in the file, with its bar (walk3d.js walkLoadScreen). */
.wx-load:not(.run) .wxbar{display:none}.wx-load .wxbar{display:block;width:220px;height:4px;border-radius:2px;background:var(--line);overflow:hidden;margin-top:2px}.wx-load .wxbar em{display:block;height:100%;background:var(--accent);transform:scaleX(0);transform-origin:left;transition:transform .3s ease-out}
button,select,input{touch-action:manipulation}
.wx-flash{position:absolute;left:50%;top:64px;transform:translateX(-50%);background:var(--ink);color:#fff;border-radius:8px;padding:6px 12px;font-size:13px;z-index:9}
@media (max-width:700px),(max-height:500px){.wx-wrap:has(.walkui) .wx-top{display:none}}
@media (max-width:560px){.wx-sun span{display:none}.wx-sun input{width:80px}.wx-top img{height:28px}}
/* 0.64.26: phones and tablets. While walking the room picker moves to the bottom right, clear of the stick; the Walk
   bar shows icons only, in finger-sized buttons, its hints in a note under it. */
.wx-wrap:has(.walkui) .wx-bar{left:auto;right:max(12px,env(safe-area-inset-right));transform:none}
.wx-wrap:has(.walkui) .wx-bar:not(:has(select)){display:none}
.wx-log{position:fixed;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom));z-index:30;background:rgba(150,20,20,.92);color:#fff;font-size:12px;line-height:1.35;border-radius:8px;padding:6px 10px;max-height:30vh;overflow:auto}
@media (max-width:560px){.walkhelp .walkhelp-row{grid-template-columns:20px 1fr;gap:0 10px;padding:3px 0}.walkhelp .walkhelp-row span{grid-column:2}.walkhelp .walkhelp-sec{margin:8px 0 2px}.walkhelp .walkhelp-card{padding:10px 14px 10px}}
@media (pointer:coarse){
.btn{min-height:40px}.wx-bar select{min-height:40px}
.walkbar{top:max(10px,env(safe-area-inset-top));gap:6px;padding:5px}
.walkbar .btn{width:44px;height:44px;padding:0;justify-content:center;font-size:0;gap:0}.walkbar .btn .ic{width:20px;height:20px}
.walkbar .walklights[aria-pressed=true]{background:var(--ink);color:#fff}
/* 0.64.464: light switches on their own row under the bar, named, finger-sized, so a client sees what each turns on. */
.walkbar:has(.walkgrps:not(:empty)){flex-wrap:wrap;justify-content:center;width:calc(100% - 24px);box-sizing:border-box}
.walkgrps{flex-basis:100%;display:flex;gap:6px;justify-content:center;flex-wrap:wrap}
.walkbar .btn.walkgrp{width:auto;padding:0 12px;font-size:13px;gap:6px}
.walkhint{position:absolute;top:calc(100% + 8px);left:50%;transform:translateX(-50%);background:rgba(29,37,51,.88);color:#fff;font-size:13px;padding:7px 12px;border-radius:9px;white-space:normal;width:max-content;max-width:min(92vw,420px);text-align:center;pointer-events:none}
.walkbar:has(.walkhint){padding-left:5px}
.walksun .wst{display:none}.walksun input{width:min(24vw,140px)}
.walklight select{height:44px;max-width:42vw;font-size:13px;padding:4px}
.walkroom select{height:44px;max-width:34vw;font-size:13px;padding:4px}
.wx-wrap:has(.walkui) .wx-top{display:none}
.walkstick{width:clamp(150px,22vmin,200px);height:clamp(150px,22vmin,200px);left:max(18px,env(safe-area-inset-left));bottom:max(22px,env(safe-area-inset-bottom))}.walkstick i{width:40%;height:40%}
}
`;
