/* ---------- Imported 3D models: SketchUp models brought in a whole folder at a time ---------- */
// SketchUp files can't be read in the browser, so the SketchUp extension in tools/sketchup turns a folder of them
// into small mesh files (.cdm.json) in a "CD Models" folder. Picking that folder here (a Mozaik library folder
// works as is) brings in every model at once. With Mozaik's .moz products and Library.ndx in the same pick, each
// product comes in under its Mozaik name, folder and size, with the SketchUp model its .moz names.
// The models are kept in this browser (IndexedDB), not in the job: a job only stores which model a fixture uses,
// so it opens anywhere and shows a plain box where the model isn't imported.
'use strict';
let MODEL_LIB = [];      // [{ id, kind, folder, name, w, h, d, elev, model, md, lib }]
const modelGeo = {};     // model key -> { box, mats } once read, or a promise while it loads
const modelTpl = {};     // model key -> THREE.Group in a 1 x 1 x 1 box, shared by every copy in the room

/* ---------- Storage ---------- */
function mdbOpen() {
  if (mdbOpen.p) return mdbOpen.p;
  mdbOpen.p = new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') { rej(new Error('no IndexedDB')); return; }
    const r = indexedDB.open(KEY + '.models', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('geo'); r.result.createObjectStore('meta'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return mdbOpen.p;
}
function mdb(store, mode, fn) {
  return mdbOpen().then(db => new Promise((res, rej) => {
    const t = db.transaction(store, mode), req = fn(t.objectStore(store));
    t.oncomplete = () => res(req && 'result' in req ? req.result : undefined);
    t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  }));
}
async function loadModelLib() {
  try { const v = await mdb('meta', 'readonly', s => s.get('items')); if (Array.isArray(v)) MODEL_LIB = v; } catch (_) {}
}
const saveModelLib = () => mdb('meta', 'readwrite', s => s.put(MODEL_LIB, 'items'));
const modelItem = id => MODEL_LIB.find(x => x.id === id);
// Each imported library shows on its own in the Products tree, picked on the library switch, with Mozaik's folder
// tree: its top folders are the categories and the folders under them open below.
const modelLibs = () => [...new Set(MODEL_LIB.map(x => x.lib))].sort((a, b) => a.localeCompare(b));
function modelTreeItems(lib) {
  return MODEL_LIB.filter(x => x.lib === lib).map(d => {
    const p = String(d.path || d.folder || '').split(/\/| › /).map(s => s.trim()).filter(Boolean), top = p[0] || 'Models';
    return { key: 'fixt:' + d.id, g: 'mdl:' + top, f: p.slice(1).join(' › ') || top, name: d.name, html: fixtButton(d) };
  });
}
const modelGroups = lib => [...new Set(modelTreeItems(lib).map(x => x.g))].map(g => [g, g.slice(4)]);

/* ---------- Built-in models (0.62.0) ---------- */
// Ayden 2026-11-23: "I still want better appliances overall". The appliance, sink, faucet and hood models from his
// SketchUp export ship with Cabinet Designer in models/ (packed small by tools/std-models.py), so every computer draws
// them with nothing to import. Keys are 'std:<model name>'. A job's imported model that isn't in this browser falls
// back to the built-in one of the same name.
// 0.63.40: room door leaves cut from Ayden's Mozaik door models (tools/door-models.py, js/roomdoors.js).
const STD_DOOR_MODELS = ['Door Leaf Panel', 'Door Leaf Slab', 'Door Leaf Glass', 'Door Leaf Half Glass', 'Door Leaf Closet', 'Door Leaf Panel Bare', 'Door Leaf Slab Bare',
  'Door Leaf Glass Bare', 'Door Leaf Half Glass Bare', 'Door Leaf Closet Bare', 'Door Leaf Patio Slider', 'Door Leaf Patio Fixed', 'Door Pocket Pull', 'Barn Door Leaf',
  'Barn Door Rail', 'Door Leaf Louvred'];
// 0.63.44: Ayden's Mozaik windows (tools/window-models.py): casing, sash, mullions and clear glass.
const STD_WINDOW_MODELS = ['Window_Basic 1', 'Window_Basic 2', 'Window_Basic 3', 'Window_Single Hung 1', 'Window_Single Hung 2',
  'Window_Single Hung 1 (w Top Mullions)', 'Window_Picture', 'Window_Picture w Bars', 'Window_Casement 1 (Transom)', 'Window_Casement 2 (Transom)',
  'Window_Farm House 1', 'Window_Farm House 2', 'Window_Sliding'];
const STD_MODELS = ['Standard Fridge (L)', 'French Door Fridge', 'French Door Fridge w Ice', 'Side by Side Fridge', 'Bottom Drawer Fridge (L)',
  'Pro French Door', 'Pro Column (L)', 'Pro Side By Side', 'Undercounter Glass Door (L)', 'Wine Cooler (L)', 'Dishwasher', 'Pro Dishwasher',
  'Slide In Range', 'Floor Mount Range', 'Pro Range 30', 'Pro Range 36', 'Pro Range 48', 'Pro Range 60', 'Cooktop', 'Gas Range',
  'Pro Rangetop 30', 'Pro Rangetop 36', 'Pro Rangetop 48', 'Microwave', 'Over the Range Microwave', 'Front Load Washer', 'Front Load Dryer',
  'Top Load Washer', 'Top Load Dryer', 'Washer_Dryer_Combo', 'Undermount Single Sink', 'Undermount Double Sink', 'Undermount Triple Sink',
  'Undermount Zero Radius Single', 'Undermount Zero Radius Double', 'Single Drop In Sink', 'Double Drop In Sink', 'Farmhouse', 'Apron Stainless',
  'Undermount Bar Sink', 'Drop In Vanity Oval', 'Undermount Vanity Oval', 'Faucet_Kitchen 1', 'Faucet_Kitchen 4', 'Faucet_Kitchen 5',
  'Faucet_Kitchen 7', 'Faucet_Pot Filler 1', 'Faucet_Vanity 1', 'Faucet_Vanity 5', 'Chimney Hood', 'Glass Hood', 'Contemorary Hood',
  'Metal Hood_Taper 3s', 'Professional Hood w Full Extention', 'Standard Hood'];
// 0.64.24: Blum's own hinge, plate, locking device and TANDEM 563H runners (tools/blum-models.py), drawn by js/hw3d.js.
const STD_HW_MODELS = ['Blum Hinge Cup', 'Blum Hinge Arm', 'Blum Plate', 'Blum Lock'].concat(...[15, 18, 21].map(l => ['Blum 563H ' + l + ' Cabinet', 'Blum 563H ' + l + ' Drawer']));
// 0.64.461 (Ayden 2026-12-16, Covered Bridge kitchen: "find a model and add the lights over the island"): his own
// pendants, hanging lights and chandeliers (tools/light-models.py), drawn by ceiling lights set to Hanging model (lights.js).
const STD_LIGHT_MODELS = ['Light_Hanging 1', 'Light_Hanging 2', 'Light_Hanging 3', 'Light_Hanging 4', 'Light_Hanging 5', 'Light_Hanging 6',
  'Light_Hanging 7', 'Light_Hanging 8', 'Light_Hanging 9', 'Light_Hanging 10', 'Light_Pendant 1', 'Light_Pendant 2', 'Light_Pendant 3',
  'Light_Pendant 4', 'Light_Pendant 5', 'Light_Pendant 6', 'Ceiling Light',
  // 0.64.502 (Ayden 2026-12-16, Covered Bridge pantry L6 and island L3): pleated-shade lights built in tools/light-shapes.py
  // (scalloped drum semi-flush; long canopy, bar and two pleated linen cones), their shades glow when lit (lights.js modelShades3).
  'Scalloped Drum', 'Linear Two Shade', 'Schoolhouse Chain'];
// 0.64.463 (Ayden 2026-12-16, Covered Bridge: "i need models for all of these", the plans' wall sconces, picture lights and
// vanity sconces): his own wall lights (tools/light-models.py), drawn by the Wall lights presets (fixtures.js).
const STD_WALL_LIGHT_MODELS = ['Lamp Sconce', 'Light_Wall_Sconce', 'Bullet Sconce', 'Antique Sconce', 'Coastal Sconce 1', 'Coastal Sconce 2',
  'Half Round Sconce', 'Library Sconce', 'Rustic 1 Lamp Sconce', 'Rustic 2 Lamp Sconce', 'Sconce 1', 'Sconce 2', 'Sconce_Brown',
  'Wall Mount Lantern', 'library light', 'Light_Vanity 4 Bulb', 'Light_Vanity 4 Bulb Vertical'];
// 0.64.462 (Ayden 2026-12-16: "go through all our mozaik sink models and find our bathroom sinks, i also want more sink
// models as well"): the rest of his Mozaik sinks and faucets (tools/sink-models.py): kitchen, bathroom (vessels, pedestal,
// wall mount, square drop-in and undermount), utility, and every faucet. FIXT_LIB / STD_OF / FAUCETS in fixtures.js use them.
const STD_SINK_MODELS = ['Triple Drop In Sink', 'Double Drop In Sink 70-30', 'Bar Drop In Sink', 'Undermount Double Sink 70-30',
  'Undermount Bar Sink Round', 'Undermount Zero Radius Bar', 'Farm House Modern', 'Apron Stainless 2', 'Sink Composite Small',
  'Sink Composite Medium', 'Sink Composite Large', 'Sink Composite Double', 'Drop In Vanity Square', 'Undermount Vanity Square', 'Vanity Sink',
  'Sink_Pedestal', 'Sink_Wall Mount', ...Array.from({ length: 17 }, (_, i) => 'Sink_Vessel ' + (i + 1)), 'Utility Sink', 'Scullery Sink',
  'Faucet_Kitchen 2', 'Faucet_Kitchen 3', 'Faucet_Kitchen 6', 'Faucet_Kitchen 8', 'Faucet_Pot Filler 2', 'Faucet_Pot Filler 3',
  'Faucet_Vanity 2', 'Faucet_Vanity 3', 'Faucet_Vanity 4', 'Faucet_Vanity 6', 'Faucet_Vanity 7', 'Faucet_Vanity 8',
  'Faucet_Vessel 1', 'Faucet_Vessel 2', 'Faucet_Vessel 3', 'Faucet_Wall Mount 1', 'Faucet_Wall Mount 2', 'Faucet_Wall Mount 3',
  'Faucet_Wall Mount 4', 'Riobel Faucet'];
// 0.64.505 (Ayden 2026-12-16, Covered Bridge master bath: freestanding tub, Rohl floor tub filler, shower heads and hand
// showers): his Mozaik tubs, toilets and bidet, and shower/tub trim made by tools/plumbing-models.py. FIXT_LIB / STD_OF use them.
const STD_PLUMB_MODELS = ['Freestanding Tub Oval', 'Freestanding Tub', 'Tubs_Freestanding 1', 'Freestanding Claw Foot Tub', 'Standard Tub', 'Tub w Deck',
  'Toilet_1', 'Toilet_2', 'Toilet_3', 'Toilet_5', 'Bidet', 'Tub Filler Floor', 'Shower Head Arm', 'Hand Shower Slide Bar', 'Shower Valve Trim', 'Faucet_Bridge 1', 'Faucet_Bridge 2'];
const STD_BY_LOW = new Map(STD_MODELS.concat(STD_DOOR_MODELS, STD_WINDOW_MODELS, STD_HW_MODELS, STD_LIGHT_MODELS, STD_WALL_LIGHT_MODELS, STD_SINK_MODELS, STD_PLUMB_MODELS).map(n => [n.toLowerCase(), n]));
const stdSlug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
// The built-in model for an imported model key ("products/standard fridge (l)"), by its file name.
const stdFor = key => { const n = STD_BY_LOW.get(String(key || '').split('/').pop().toLowerCase()); return n ? 'std:' + n : null; };
// Reads a packed model (format in tools/std-models.py) into the shape an imported model has.
function stdDecode(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  if (String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'CDB1') throw new Error('not a model');
  const hl = dv.getUint32(4, true), h = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + hl)).replace(/[\0 ]+$/, ''));
  const [x0, y0, z0, x1, y1, z1] = h.box, sc = [(x1 - x0) / 65535, (y1 - y0) / 65535, (z1 - z0) / 65535];
  const pts = (off, n) => { const q = new Uint16Array(buf, off, n * 3), out = new Float32Array(n * 3); for (let k = 0; k < n * 3; k += 3) { out[k] = x0 + q[k] * sc[0]; out[k + 1] = y0 + q[k + 1] * sc[1]; out[k + 2] = z0 + q[k + 2] * sc[2]; } return out; };
  return { box: h.box, e: h.e ? pts(h.e[0], h.e[1]) : null, std: true, name: h.name, ...(h.baseX != null ? { baseX: h.baseX } : {}), mats: h.mats.map(m => ({
    c: m.c, o: +m.o || 1, ...(m.g ? { g: m.g } : {}), p: pts(m.p, m.n), i: Uint32Array.from(m.i32 ? new Uint32Array(buf, m.i, m.ni) : new Uint16Array(buf, m.i, m.ni)),
    ...(m.tex && m.u != null ? { u: new Float32Array(buf.slice(m.u, m.u + m.n * 8)), tex: new Blob([u8.subarray(m.tex[0], m.tex[0] + m.tex[1])], { type: m.tex[2] }) } : {}),
  })) };
}
function stdFetch(key) {
  const n = key.slice(4);
  if (!STD_BY_LOW.has(n.toLowerCase())) return Promise.resolve(null);
  return fetch('models/' + stdSlug(n) + '.cdb').then(r => r.ok ? r.arrayBuffer() : null).then(b => b ? stdDecode(b) : null);
}

/* ---------- 3D ---------- */
const modelReady = key => !!(modelGeo[key] && !modelGeo[key].then && !modelGeo[key].missing);
// Starts reading a model (from this browser's storage, or a built-in one); redraws the room and the preview once it's in.
// An imported model missing here draws with the built-in model of the same name, when there is one.
// 0.64.439: the shop's own prints that have a model (models/printed/printed.json, tools/printed-models.py).
let printedListP = null;
const printedList = () => printedListP || (printedListP = fetch('models/printed/printed.json').then(r => r.ok ? r.json() : null).then(j => new Set((j && j.files) || [])).catch(() => new Set()));
function modelLoad(key) {
  // 0.64.506: a model asked for by the spare-moment warm-up of another room (preload.js roomsWarm3) doesn't rebuild the
  // room on screen when it comes in, unless that room asks for it too in the meantime.
  const RQ = typeof RW3 === 'object' ? RW3 : null;
  if (!key) return;
  if (modelGeo[key]) { if (RQ && !RQ.busy) RQ.quiet.delete(key); return; }
  if (RQ && RQ.busy) RQ.quiet.add(key);
  const got = g => {
    modelGeo[key] = g || { missing: true };
    const quiet = RQ && RQ.quiet.delete(key);
    if (g) {
      if (!quiet && typeof roomViewer !== 'undefined' && roomViewer && (typeof room3dShown === 'function' ? room3dShown() : ui.viewMode === '3d')) (typeof rebuild3dSoon === 'function' ? rebuild3dSoon : buildRoom3D)();
      for (const k in peekPics) if (k.startsWith('fixt|')) delete peekPics[k];
      const el = document.getElementById('libpeek'); if (el && ui.libPeek) el.innerHTML = libPeekHTML(ui.libPeek);
    }
  };
  if (key.startsWith('std:')) { modelGeo[key] = stdFetch(key).then(got).catch(() => { modelGeo[key] = { missing: true }; }); return; }
  // 0.64.439: the shop's own 3D prints (showpieces.js), packed by tools/printed-models.py into models/printed/.
  // Only the prints listed in models/printed/printed.json are fetched, so one not made yet is no failed request.
  if (key.startsWith('printed:')) { const f = key.slice(8); modelGeo[key] = printedList().then(l => l.has(f) ? fetch('models/printed/' + encodeURIComponent(f) + '.cdb') : null).then(r => r && r.ok ? r.arrayBuffer() : null).then(b => b ? stdDecode(b) : null).then(got).catch(() => { modelGeo[key] = { missing: true }; }); return; }
  // 0.64.381: decorative parts from the supplier list (decor.js), packed like the built-in models in models/decor/.
  if (key.startsWith('decor:')) { modelGeo[key] = fetch('models/decor/' + encodeURIComponent(key.slice(6)) + '.cdb').then(r => r.ok ? r.arrayBuffer() : null).then(b => b ? stdDecode(b) : null).then(got).catch(() => { modelGeo[key] = { missing: true }; }); return; }
  modelGeo[key] = mdb('geo', 'readonly', s => s.get(key)).catch(() => null)
    .then(g => g || (stdFor(key) ? stdFetch(stdFor(key)) : null)).then(got).catch(() => { modelGeo[key] = { missing: true }; });
}
// The model's own size in inches [w, d, h] once loaded (SketchUp's x, y, z), else null.
const modelSize = key => { const g = modelGeo[key]; if (!g || g.then || g.missing) return null; const b = g.box; return [b[3] - b[0], b[4] - b[1], b[5] - b[2]]; };
// 0.64.5 (Ayden 2026-11-26: "faucet isnt lined up with the center of the sink"): where the model stands on the floor,
// across its width, in inches from its left side: the middle of its points in the bottom 1/2". A faucet's box takes in its
// side handle, so centring the box put the spout about 1" off the sink's centre; its base (under the spout) is centred instead.
const modelBaseX = key => {
  const g = modelGeo[key]; if (!g || g.then || g.missing) return null;
  if (g.baseX != null) return g.baseX;
  const [x0, , z0, x1] = g.box; let lo = Infinity, hi = -Infinity;
  g.mats.forEach(m => { const p = m.p; for (let j = 0; j < p.length; j += 3) if (p[j + 2] - z0 <= 0.5) { if (p[j] < lo) lo = p[j]; if (p[j] > hi) hi = p[j]; } });
  return g.baseX = lo <= hi ? (lo + hi) / 2 - x0 : (x1 - x0) / 2;
};
// 0.64.527: how far the model's base (its points in the bottom 1/2") runs out from the model's back, [from, to] inches,
// with the model standing as placed (its back to the wall, front out): a faucet's deck plate behind its spout.
const modelBaseD = key => {
  const g = modelGeo[key]; if (!g || g.then || g.missing) return null;
  if (g.baseD) return g.baseD;
  const [, y0, z0, , y1] = g.box; let lo = Infinity, hi = -Infinity;
  g.mats.forEach(m => { const p = m.p; for (let j = 0; j < p.length; j += 3) if (p[j + 2] - z0 <= 0.5) { if (p[j + 1] < lo) lo = p[j + 1]; if (p[j + 1] > hi) hi = p[j + 1]; } });
  return g.baseD = lo <= hi ? [y1 - hi, y1 - lo] : [0, y1 - y0];
};
const mdlMats = {};
const MDL_SHADOW_N = 'vec3 shadowWorldNormal = inverseTransformDirection( transformedNormal, viewMatrix );';
function mdlShadowFix(m) {
  const chunk = THREE.ShaderChunk && THREE.ShaderChunk.shadowmap_vertex;
  if (!chunk || !chunk.includes(MDL_SHADOW_N)) return;
  const fixed = chunk.replace(MDL_SHADOW_N, 'vec3 shadowWorldNormal = inverseTransformDirection( dot( transformedNormal, -mvPosition.xyz ) < 0.0 ? -transformedNormal : transformedNormal, viewMatrix );');
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <shadowmap_vertex>', fixed); };
  m.customProgramCacheKey = () => 'mdlShadowFix';
}
function mdlMat(c, o, tex, steel) {
  const k = c + '|' + o + '|' + (tex ? tex.uuid : '') + (steel ? '|s' : '');
  if (mdlMats[k]) return mdlMats[k];
  // A textured material's picture already carries SketchUp's colour, so it isn't tinted again (steel is toned down a little
  // so it doesn't read as white). Stainless steel
  // (0.62.0) is a little metallic, so Realistic shows the room in it.
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(steel ? (tex ? '#a4a8ad' : '#aeb2b7') : tex ? '#ffffff' : c), map: tex || null, roughness: steel ? 0.4 : 0.6, metalness: steel ? 0.5 : 0.05, envMapIntensity: steel ? 0.35 : 1, side: THREE.DoubleSide, transparent: o < 1, opacity: o, depthWrite: !(o < 1) });
  // 0.64.178 (Ayden 2026-12-02: "firdge has some weird hatching effect on it"): SketchUp models have faces drawn the
  // wrong way round (the fridge door's front points into the fridge). Both sides show, but the shadow look-up was nudged
  // along the drawn way, into the model, so the face shadowed itself in a fine cross hatch. The nudge now goes to the
  // side you are looking at.
  mdlShadowFix(m);
  // 0.63.48: see-through parts (window and door glass) are clear glass: almost no colour of their own, just a faint
  // tint and a sharp reflection, so the landscape outside (landscape.js) shows through instead of a milky pane.
  if (o < 0.7 && !tex) { m.color.set(0x1b2328); m.opacity = Math.min(o, 0.2); m.roughness = 0.05; m.metalness = 0; m.envMapIntensity = 0.6; }
  return mdlMats[k] = m;
}
// Which parts of a built-in model are stainless steel: SketchUp's brushed-metal pictures (light, colourless), and
// the plain faces (SketchUp's default material, which the fridge doors, range bodies, hoods and faucets are drawn in)
// of everything but the laundry and the white fireclay and vanity sinks.
const STEEL_NAMES = /^(?!.*(washer|dryer|farmhouse|vanity)).*/i;
function mdlSteel(g, m) {
  if (!g.std) return false;
  const v = parseInt(String(m.c).slice(1), 16), r = v >> 16 & 255, gg = v >> 8 & 255, b = v & 255;
  const grey = Math.max(r, gg, b) - Math.min(r, gg, b) < 12;
  if (m.tex) return grey && r >= 0xa0 && r <= 0xe0;
  return grey && m.c.toLowerCase() === '#e8e8e8' && STEEL_NAMES.test(g.name || '');
}
// Pictures for textured materials, read once from storage and shared.
const mdlTex = new Map();
function mdlTexture(blob) {
  if (mdlTex.has(blob)) return mdlTex.get(blob);
  const t = new THREE.Texture(); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (THREE.SRGBColorSpace && 'colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace; else if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
  const img = new Image(), url = URL.createObjectURL(blob);
  img.onload = () => {
    t.image = img; t.needsUpdate = true; URL.revokeObjectURL(url);
    // 0.64.237: drawn on the next frame, not right away once per picture (each was a whole extra frame).
    if (typeof roomViewer !== 'undefined' && roomViewer && roomViewer.requestRender) try { roomViewer.requestRender(); } catch (_) {}
    for (const k in peekPics) if (k.startsWith('fixt|')) delete peekPics[k];
    const el = document.getElementById('libpeek'); if (el && ui.libPeek) el.innerHTML = libPeekHTML(ui.libPeek);
  };
  if (typeof imgTrack === 'function') imgTrack(img);
  img.src = url; mdlTex.set(blob, t);
  return t;
}
// Smooth shading across curved surfaces (SketchUp's soft edges), sharp corners kept: each corner's normal averages
// the triangles at that point that face within 35 degrees of its own. Worked out in inches, before the stretch.
function creaseNormals(pos) {
  const n = pos.length / 9, fn = new Float32Array(n * 3), map = new Map(), out = new Float32Array(pos.length), cos = Math.cos(35 * Math.PI / 180);
  const key = j => Math.round(pos[j] * 200) + ',' + Math.round(pos[j + 1] * 200) + ',' + Math.round(pos[j + 2] * 200);
  for (let t = 0; t < n; t++) {
    const a = t * 9, ux = pos[a + 3] - pos[a], uy = pos[a + 4] - pos[a + 1], uz = pos[a + 5] - pos[a + 2], vx = pos[a + 6] - pos[a], vy = pos[a + 7] - pos[a + 1], vz = pos[a + 8] - pos[a + 2];
    fn[t * 3] = uy * vz - uz * vy; fn[t * 3 + 1] = uz * vx - ux * vz; fn[t * 3 + 2] = ux * vy - uy * vx;
    for (let c = 0; c < 3; c++) { const k = key(a + c * 3); let l = map.get(k); if (!l) map.set(k, l = []); l.push(t); }
  }
  const len = t => Math.hypot(fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]) || 1;
  for (let t = 0; t < n; t++) {
    const lt = len(t), ax = fn[t * 3] / lt, ay = fn[t * 3 + 1] / lt, az = fn[t * 3 + 2] / lt;
    for (let c = 0; c < 3; c++) {
      let x = 0, y = 0, z = 0;
      for (const o of map.get(key(t * 9 + c * 3))) {
        const lo = len(o), d = (fn[o * 3] * ax + fn[o * 3 + 1] * ay + fn[o * 3 + 2] * az) / lo;
        // Triangles facing the other way (a face drawn twice, back to back) count turned over.
        if (Math.abs(d) >= cos) { const sg = d < 0 ? -1 : 1; x += sg * fn[o * 3]; y += sg * fn[o * 3 + 1]; z += sg * fn[o * 3 + 2]; }
      }
      const l = Math.hypot(x, y, z) || 1, j = t * 9 + c * 3; out[j] = x / l; out[j + 1] = y / l; out[j + 2] = z / l;
    }
  }
  return out;
}
// The model fitted into a 1 x 1 x 1 box in the room's fixture axes: x along the wall, y up, z out from the wall.
// SketchUp's axes are x right, y back, z up, and Mozaik's models face -y, so y turns into the depth.
function modelTemplate(key) {
  if (modelTpl[key]) return modelTpl[key];
  const g = modelGeo[key]; if (!g || g.then || g.missing) return null;
  const [x0, y0, z0, x1, y1, z1] = g.box, sx = Math.max(x1 - x0, 1e-6), sy = Math.max(y1 - y0, 1e-6), sz = Math.max(z1 - z0, 1e-6);
  const grp = new THREE.Group();
  let tris = 0;
  g.mats.forEach(m => {
    const p = m.p, idx = m.i, raw = new Float32Array(idx.length * 3), pos = new Float32Array(idx.length * 3), uv = m.u && m.tex ? new Float32Array(idx.length * 2) : null;
    for (let n = 0; n < idx.length; n++) {
      const j = idx[n] * 3;
      raw[n * 3] = p[j]; raw[n * 3 + 1] = p[j + 1]; raw[n * 3 + 2] = p[j + 2];
      pos[n * 3] = (p[j] - x0) / sx; pos[n * 3 + 1] = (p[j + 2] - z0) / sz; pos[n * 3 + 2] = (y1 - p[j + 1]) / sy;
      if (uv) { uv[n * 2] = m.u[idx[n] * 2]; uv[n * 2 + 1] = m.u[idx[n] * 2 + 1]; }
    }
    // Normals from inches, turned into the box's axes (a normal stretches the other way from the points).
    const nr = creaseNormals(raw), nm = new Float32Array(nr.length);
    for (let n = 0; n < nr.length; n += 3) {
      const a = nr[n] * sx, b = nr[n + 2] * sz, c = -nr[n + 1] * sy, l = Math.hypot(a, b, c) || 1;
      nm[n] = a / l; nm[n + 1] = b / l; nm[n + 2] = c / l;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nm, 3));
    if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const mesh = new THREE.Mesh(geo, mdlMat(m.c, m.o, uv ? mdlTexture(m.tex) : null, mdlSteel(g, m))); tris += idx.length / 3;
    // 0.64.477: a light's bulb (Mozaik draws them in its own pale yellows), so a lit light can make it glow (lights.js modelBulbs3).
    if (!uv && MDL_BULB.test(m.c || '')) mesh.userData.bulb = true;
    // 0.64.502: a lampshade (g 1) or frosted diffuser (g 2) of a light built in tools/light-shapes.py (lights.js modelShades3).
    if (m.g) mesh.userData.shade = m.g;
    grp.add(mesh);
  });
  // SketchUp's own edge lines (the hard ones), like the rest of the drawing.
  if (g.e && g.e.length) {
    const e = g.e, ep = new Float32Array(e.length);
    for (let n = 0; n < e.length; n += 3) { ep[n] = (e[n] - x0) / sx; ep[n + 1] = (e[n + 2] - z0) / sz; ep[n + 2] = (y1 - e[n + 1]) / sy; }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
    const ln = new THREE.LineSegments(eg, mdlEdgeMat()); ln.userData.mdlEdges = true; grp.add(ln);
  }
  grp.userData.tris = tris;
  return modelTpl[key] = grp;
}
// Mozaik's bulb colors (the light it gives off in its own renders).
const MDL_BULB = /^#(f8ff8f|fcffca)$/i;
const mdlEdgeMat = () => mdlEdgeMat.m || (mdlEdgeMat.m = new THREE.LineBasicMaterial({ color: 0x1e1e1e, transparent: true, opacity: 0.45 }));
// A copy sized w x h x d with its low front-left corner at the origin, or null until the model is loaded.
// Selected, it keeps its pictures and glows in the selection colour. Realistic view leaves the edge lines off.
function modelMesh(key, w, h, d, selCol) {
  modelLoad(key);
  const t = modelTemplate(key); if (!t) return null;
  const grp = new THREE.Group();
  t.children.forEach(m => {
    if (m.userData.mdlEdges) { if (!R3) grp.add(new THREE.LineSegments(m.geometry, m.material)); return; }
    let mat = m.material;
    if (selCol) { mat = mat.clone(); mat.emissive = new THREE.Color(selCol); mat.emissiveIntensity = 0.35; }
    const k = new THREE.Mesh(m.geometry, mat); if (m.userData.bulb && !selCol) k.userData.bulb = true; if (m.userData.shade) k.userData.shade = m.userData.shade; grp.add(k);
  });
  grp.scale.set(Math.max(w, 0.01), Math.max(h, 0.01), Math.max(d, 0.01));
  return grp;
}

// 0.64.463 (Ayden 2026-12-16, Covered Bridge lighting schedule: aged brass, antique brass, bronze, aged iron): a model's
// metal parts in a picked finish. Metal = plain grey parts (no picture, not see-through, not near white); shades, glass,
// bulbs and pictures keep their own look. One copy of each material per finish.
const MODEL_TINT3 = new Map();
// 0.64.505: o.glaze = a glazed finish (porcelain tub, fireclay sink): not metal, o.rough its roughness.
function modelTint(grp, col, o) {
  if (!grp || !col) return grp;
  const glaze = !!(o && o.glaze), rough = o && o.rough != null ? o.rough : 0.2;
  const hsl = {};
  grp.traverse(m => {
    if (!m.isMesh || !m.material || m.material.map || m.material.transparent || m.userData.shade) return;
    // 0.64.508 (Ayden 2026-12-17, Covered Bridge: bath faucets white though set to satin nickel): o.metal = the model is
    // metal all through (a faucet), so its light parts take the finish too. Mozaik's Faucet_Vanity 3 is one #e8e8e8
    // material, over the 0.86 cut that keeps white glass and porcelain on lights white, so it was never tinted.
    m.material.color.getHSL(hsl); if (hsl.s > 0.18 || (hsl.l > 0.86 && !(o && o.metal))) return;
    const k = m.material.uuid + col + (glaze ? '|g' + rough : ''); let t = MODEL_TINT3.get(k);
    if (!t) { t = m.material.clone(); t.color = new THREE.Color(col); if ('metalness' in t) { t.metalness = glaze ? 0 : 0.7; t.roughness = glaze ? rough : 0.38; } MODEL_TINT3.set(k, t); }
    m.material = t;
  });
  return grp;
}

/* ---------- Kinds ---------- */
// Which fixture kind a Mozaik product acts as, from its library folder and name. Anything else is a loose model:
// it goes where it's put and keeps nothing out of its space (rugs, art, lights, decor).
function modelKind(folder, name) {
  const p = (folder + '/' + name).toLowerCase(), n = name.toLowerCase(), leaf = (folder.split('/').pop() + '/' + name).toLowerCase();
  if (/dishwasher/.test(p)) return 'dw';
  // Looked at on the last folder only, since Mozaik files ranges under "Ranges+Cooktops".
  if (/hood|microwave|cooktop|rangetop|small appliance|commercial/.test(leaf) || /commercial/.test(p)) return 'model';
  if (/refrigerator|fridge|wine|beverage/.test(p)) return /undercounter|under counter|u-c\b|\buc\b/.test(p) ? 'ucfridge' : 'fridge';
  if (/(^|\/)ranges\b|ranges -|\brange\b/.test(p)) return 'range';
  if (/laundry - (front|top) load|laundry - combo|\bwasher\b|\bdryer\b/.test(p)) return /dryer/.test(n) && !/washer/.test(n) ? 'dryer' : 'washer';
  if (/kitchen sinks|bathroom sinks\/(drop-in|undermount)/.test(p)) return 'sink';
  if (/architectural\/doors/.test(p)) return 'door';
  if (/architectural\/windows/.test(p)) return 'window';
  // 0.64.478: Mozaik's Graphics › Furniture (tables and chairs, stools, sofas, beds) is furniture (furniture.js).
  if (/(^|\/)furniture(\/|$)/.test(folder.toLowerCase())) return 'furniture';
  return 'model';
}

/* ---------- Import ---------- */
const relOf = f => String(f.webkitRelativePath || f.name).replace(/\\/g, '/');
const dirOf = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
const baseOf = p => p.slice(p.lastIndexOf('/') + 1);
const xmlAttr = (tag, k) => { const m = tag.match(new RegExp('\\s' + k + '="([^"]*)"')); return m ? m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'") : ''; };
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
// Mozaik's Library.ndx: product name -> its folder path.
function ndxFolders(text) {
  const nodes = {}, out = {};
  for (const m of text.matchAll(/<Node\b[^>]*>/g)) { const t = m[0], id = xmlAttr(t, 'ID'); nodes[id] = { name: xmlAttr(t, 'Name').trim(), parent: xmlAttr(t, 'ParentID'), folder: xmlAttr(t, 'IsFolder') === 'True' }; }
  const path = id => { const p = []; let n = nodes[id], k = 0; while (n && k++ < 50) { p.unshift(n.name); n = nodes[n.parent]; } return p.join('/'); };
  // A product can also sit in Quick Access; its real folder wins.
  Object.values(nodes).forEach(n => { if (n.folder) return; const f = path(n.parent); if (!(n.name in out) || /^quick access/i.test(out[n.name])) out[n.name] = f; });
  return out;
}
const showFolder = f => f.split('/').filter(Boolean).slice(-2).join(' › ') || 'Models';
function modelProg(text) { const el = document.getElementById('mdlprog'); if (el) { el.textContent = text; el.hidden = !text; } }

async function importModels(fileList) {
  const files = [...fileList], cdm = files.filter(f => /\.cdm\.json$/i.test(f.name));
  if (!cdm.length) {
    flash(files.some(f => /\.skp$/i.test(f.name)) ? 'That folder has SketchUp files but no exported models yet. Run Extensions > Export models for Cabinet Designer in SketchUp on it first.' : 'There are no exported models in that folder.');
    return;
  }
  try { await mdbOpen(); } catch (_) { flash('This browser can\'t store models.'); return; }
  // Models by file name; the key is the path inside "CD Models", so two libraries can each have a "Sink.skp".
  const keyOf = f => { const r = relOf(f), i = r.toLowerCase().indexOf('cd models/'); return (i >= 0 ? r.slice(i + 10) : r).replace(/\.cdm\.json$/i, '').toLowerCase(); };
  const byName = {};
  cdm.forEach(f => { const k = keyOf(f), b = baseOf(k); (byName[b] || (byName[b] = [])).push({ f, k }); });
  const pickModel = (skp, mozRel) => {
    const c = byName[skp.replace(/\.skp$/i, '').toLowerCase()]; if (!c) return null;
    const want = dirOf(mozRel.split('/').slice(1).join('/')).toLowerCase();
    return c.find(x => dirOf(x.k) === want) || c.find(x => want.endsWith(dirOf(x.k)) || dirOf(x.k).endsWith(want)) || c[0];
  };
  // Mozaik products, each filed under its library's folder tree.
  modelProg('Reading the Mozaik products…');
  const ndx = {};
  for (const f of files.filter(f => /(^|\/)library\.ndx$/i.test(relOf(f)))) { try { ndx[dirOf(relOf(f))] = { lib: baseOf(dirOf(relOf(f))), map: ndxFolders(await f.text()) }; } catch (_) {} }
  const items = [], used = new Set();
  let noModel = 0;
  for (const f of files.filter(f => /\.moz$/i.test(f.name))) {
    const rel = relOf(f), libDir = dirOf(dirOf(rel)), lib = ndx[libDir] || ndx[dirOf(rel)];
    let tag = '';
    try { const t = await f.text(), m = t.match(/<Product\b[^>]*>/); tag = m ? m[0] : ''; } catch (_) {}
    if (!tag) continue;
    // Mozaik's tree lists a product by its file name. A .moz the tree doesn't list is an old leftover Mozaik doesn't show.
    const name = f.name.replace(/\.moz$/i, '').trim() || xmlAttr(tag, 'ProdName').trim(), skp = xmlAttr(tag, 'SketchUpFile');
    if (lib && !(name in lib.map)) continue;
    const mdl = skp && xmlAttr(tag, 'UseSUModel') !== '0' && pickModel(skp, rel);
    if (!mdl) { noModel++; continue; }
    used.add(mdl.k);
    const folder = (lib && lib.map[name]) || '', kind = modelKind(folder, name), mm = v => r3((parseFloat(v) || 0) / 25.4);
    const w = mm(xmlAttr(tag, 'Width')), h = mm(xmlAttr(tag, 'Height')), d = mm(xmlAttr(tag, 'Depth'));
    let elev = mm(xmlAttr(tag, 'Elev'));
    if (kind === 'window' && !elev) elev = r3(Math.max(0, 84 - h));
    const libName = (lib && lib.lib) || baseOf(libDir) || 'Mozaik';
    items.push({ id: 'mdl-' + hashStr(libName + '/' + name), kind, lib: libName, folder: showFolder(folder || dirOf(mdl.k)), path: folder || 'Other', name, w: w || 24, h: h || 24, d: kind === 'door' || kind === 'window' ? 0 : d || 24, elev, model: mdl.k });
  }
  // Models no Mozaik product points at come in under their own file name, except the extra graphics inside a
  // Mozaik library (its Products and CustomParts folders), which are only there for the products above.
  const loose = cdm.map(f => ({ f, k: keyOf(f) })).filter(x => !used.has(x.k) && !/(^|\/)(products|customparts)(\/|$)/.test(dirOf(x.k)));
  const todo = cdm.filter(f => used.has(keyOf(f)) || loose.some(x => x.f === f));
  // Geometry, a batch at a time so a thousand files don't sit in memory together.
  const boxes = {}, pics = new Map(files.filter(f => /\.(jpe?g|png)$/i.test(f.name)).map(f => [relOf(f).toLowerCase(), f]));
  let done = 0, bad = 0;
  for (let i = 0; i < todo.length; i += 25) {
    const batch = [];
    for (const f of todo.slice(i, i + 25)) {
      try {
        const j = JSON.parse(await f.text());
        // A textured material names its picture beside the model file ("<model>.tex/0.jpg"); the picture is stored with it.
        const here = dirOf(relOf(f));
        const g = { box: j.box, e: Array.isArray(j.e) && j.e.length ? Float32Array.from(j.e) : null, mats: (j.mats || []).map(m => {
          const tf = m.t && Array.isArray(m.u) ? pics.get((here + '/' + m.t).toLowerCase()) : null;
          return { c: m.c || '#cccccc', o: +m.o || 1, p: Float32Array.from(m.p), i: Uint32Array.from(m.i), ...(tf ? { u: Float32Array.from(m.u), tex: tf.slice(0, tf.size, tf.type || (/\.png$/i.test(tf.name) ? 'image/png' : 'image/jpeg')) } : {}) };
        }) };
        if (!g.mats.length || !Array.isArray(g.box)) { bad++; continue; }
        const k = keyOf(f); batch.push([k, g]); boxes[k] = g.box;
      } catch (_) { bad++; }
    }
    try { await mdb('geo', 'readwrite', s => { batch.forEach(([k, g]) => s.put(g, k)); }); } catch (_) { flash('Ran out of room to store the models.'); break; }
    batch.forEach(([k]) => { delete modelGeo[k]; delete modelTpl[k]; });
    done += batch.length; modelProg(`Importing models: ${done} of ${todo.length}`);
  }
  loose.forEach(({ f, k }) => {
    const b = boxes[k]; if (!b) return;
    const r = relOf(f), i = r.toLowerCase().indexOf('cd models/'), name = baseOf(r).replace(/\.cdm\.json$/i, ''), folder = dirOf(i >= 0 ? r.slice(i + 10) : r) || 'SketchUp models', kind = modelKind(folder, name);
    items.push({ id: 'mdl-' + hashStr('file/' + k), kind, lib: 'SketchUp models', folder: showFolder(folder), path: folder, name, w: r3(b[3] - b[0]), h: r3(b[5] - b[2]), d: kind === 'door' || kind === 'window' ? 0 : r3(b[4] - b[1]), elev: 0, model: k });
  });
  items.forEach(it => { const b = boxes[it.model]; if (b) it.md = r3(b[4] - b[1]); });
  const kept = items.filter(it => boxes[it.model]), ids = new Set(kept.map(x => x.id));
  // Importing a library again replaces it whole: its old items and their stored models go, so nothing from an
  // earlier export lingers.
  const libsNew = new Set(kept.map(x => x.lib));
  const keepKeys = new Set(kept.map(x => x.model).concat(MODEL_LIB.filter(x => !libsNew.has(x.lib)).map(x => x.model)));
  const dropKeys = [...new Set(MODEL_LIB.filter(x => libsNew.has(x.lib)).map(x => x.model))].filter(k => !keepKeys.has(k));
  if (dropKeys.length) { try { await mdb('geo', 'readwrite', s => { dropKeys.forEach(k => s.delete(k)); }); } catch (_) {} dropKeys.forEach(k => { delete modelGeo[k]; delete modelTpl[k]; }); }
  MODEL_LIB = MODEL_LIB.filter(x => !libsNew.has(x.lib)).concat(kept).sort((a, b) => a.folder.localeCompare(b.folder) || a.name.localeCompare(b.name));
  try { await saveModelLib(); } catch (_) { flash('Could not save the model list.'); }
  modelProg('');
  // Show the library just brought in.
  const libsIn = [...new Set(kept.map(x => x.lib))]; if (libsIn.length) ui.libView = libsIn.includes(ui.libView) ? ui.libView : libsIn[0];
  renderSources();
  flash(`Imported ${kept.length} model${kept.length === 1 ? '' : 's'}${noModel ? `. ${noModel} Mozaik product${noModel === 1 ? ' has' : 's have'} no 3D model` : ''}${bad ? `. ${bad} file${bad === 1 ? '' : 's'} could not be read` : ''}.`);
}
function pickModelFolder() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.multiple = true; inp.webkitdirectory = true;
  inp.onchange = () => { if (inp.files && inp.files.length) importModels(inp.files); };
  inp.click();
}
async function removeModels(ids) {
  const gone = MODEL_LIB.filter(x => ids.includes(x.id)), keep = MODEL_LIB.filter(x => !ids.includes(x.id));
  const still = new Set(keep.map(x => x.model)), drop = [...new Set(gone.map(x => x.model))].filter(k => !still.has(k));
  MODEL_LIB = keep;
  try { await saveModelLib(); await mdb('geo', 'readwrite', s => { drop.forEach(k => s.delete(k)); }); } catch (_) {}
  drop.forEach(k => { delete modelGeo[k]; delete modelTpl[k]; });
  renderSources();
}

loadModelLib().then(() => { try { const v = localStorage.getItem(KEY + '.libView'); if (v && MODEL_LIB.some(x => x.lib === v)) ui.libView = v; } catch (_) {} if (MODEL_LIB.length && typeof renderSources === 'function') try { renderSources(); } catch (_) {} });
