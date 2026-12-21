/* ---------- Furniture (0.64.478) ---------- */
// Ayden 2026-12-16: "now im tempted to do all the models for the tables and such", then "lets add it as an toggleable
// option somewhere, add it to this job and if i need to remove it i can before i talk with the client, However we can
// keep the models as a optional download file for team members if they want to add it to their library. Add it to the
// room tab at the bottom."
// - Furniture is a fixture kind ('furniture', fixtures.js): tables and chairs, stools, sofas, beds, rugs, lamps, plants,
//   TVs. Only there to look at: keeps nothing out, not cut, never priced, not on elevations or the appliance lists.
// - Room tab › Furniture turns a room's furniture off (room.furnOff). fixtList() leaves it out then, so the plan, 3D,
//   Walk, walk files, Photo, Blender, AR and print all follow one switch; the pieces stay in the job for next time.
// - The models are not shipped with Cabinet Designer. They come in one optional file ("Larkul furniture.cdfurn", made by
//   tools/furniture-pack.py from the Mozaik Appliances and Graphics library) that a team member imports here once; it is
//   kept in this browser like other imported models and shows as the "Furniture" library in Products. A job only stores
//   which model a piece uses (f.model), so on a computer without the file it shows as a plain box.
'use strict';
const FURN_LIB = 'Furniture';
const furnHidden = () => { const r = typeof curRoom === 'function' && S && S.rooms ? curRoom() : null; return !!(r && r.furnOff); };
const furnOf = r => ((r && r.fixtures) || []).filter(fixtFurn);
const furnModels = () => (typeof MODEL_LIB !== 'undefined' ? MODEL_LIB : []).filter(x => x.lib === FURN_LIB);

/* ---------- Turn ---------- */
// A piece faces away from the line it is placed on, like a chair against a wall. It turns about its middle. A quarter
// turn swaps its width and depth; 0.64.497 (Ayden 2026-12-16, bay chairs "like the drawing", set round a round table):
// any angle, the box on the plan then being what the turned piece covers, and the model's own size kept in f.tw / f.td.
const FURN_TURNS = [{ v: 0, l: 'Away from the wall' }, { v: 90, l: 'Quarter turn' }, { v: 180, l: 'Toward the wall' }, { v: 270, l: 'Quarter turn the other way' }];
const furnAng = v => { const t = Math.round(((+v || 0) % 360 + 360) % 360 * 10) / 10; return t >= 360 ? 0 : t; };
// The model's own width and depth (before it is turned).
function furnModelWD(f) {
  const t = furnAng(f.turn);
  if (t % 90 && +f.tw > 0 && +f.td > 0) return [+f.tw, +f.td];
  return t % 180 === 90 ? [+f.d, +f.w] : [+f.w, +f.d];
}
function furnSetTurn(f, v) {
  const [mw, md] = furnModelWD(f), t = furnAng(v), a = t * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const cx = f.off + f.w / 2, cz = (+f.outset || 0) + f.d / 2;
  f.w = r3(mw * c + md * s); f.d = r3(mw * s + md * c);
  f.off = r3(cx - f.w / 2); const o = r3(cz - f.d / 2); if (o) f.outset = o; else delete f.outset;
  if (t % 90) { f.tw = r3(mw); f.td = r3(md); } else { delete f.tw; delete f.td; }
  if (t) f.turn = t; else delete f.turn;
}
// A turned piece's Width or Depth box sizes the model itself (its own width/depth), the plan box follows.
function furnSetSize(f, field, v) {
  if (!(furnAng(f.turn) % 90)) return false;
  const [mw, md] = furnModelWD(f), n = Math.max(0.5, +v || 0);
  f.tw = field === 'w' ? n : mw; f.td = field === 'd' ? n : md; furnSetTurn(f, f.turn); return true;
}
// The model turned about its middle, in the fixture's wall group (x along the wall, y up, z out from it).
function furnTurn3(f, fm, selCol) {
  const t = furnAng(f.turn), [mw, md] = furnModelWD(f);
  const mm = modelMesh(fm.model, mw, f.h, md, selCol), piv = new THREE.Group();
  piv.position.set(f.w / 2, f.elev || 0, f.d / 2); piv.rotation.y = t * Math.PI / 180;
  if (mm) { mm.position.set(-mw / 2, 0, -md / 2); if (!selCol) furnFinish(mm, f, mw, md); piv.add(mm); }
  return piv;
}
/* ---------- Color and wood ---------- */
// Mozaik's tables come in SketchUp's plain default material (#e8e8e8, no picture), meant to be painted: a piece's
// Color paints those parts (wood, painted or stained), the parts with their own pictures (cushions, wood seats) keep theirs.
const FURN_COLORS = [{ v: '', l: "The model's own" }, { v: '#c9a57c', l: 'White oak' }, { v: '#a87b50', l: 'Natural oak' }, { v: '#8b6948', l: 'Honey wood' },
  { v: '#5b3a24', l: 'Walnut' }, { v: '#3a2a20', l: 'Espresso' }, { v: '#26221f', l: 'Black' }, { v: '#f2efe8', l: 'White' }, { v: '#9c9488', l: 'Grey wash' }];
const FURN_PAINT3 = new Map();
const furnPlain = m => m.isMesh && m.material && !Array.isArray(m.material) && !m.material.map && !m.material.transparent && m.material.color && m.material.color.getHexString() === 'e8e8e8';
function furnPaint(grp, col) {
  if (!grp || !col) return grp;
  grp.traverse(m => {
    if (!furnPlain(m)) return;
    const k = m.material.uuid + col; let t = FURN_PAINT3.get(k);
    if (!t) { t = m.material.clone(); t.color = new THREE.Color(col); if ('roughness' in t) t.roughness = 0.55; FURN_PAINT3.set(k, t); }
    m.material = t;
  });
  return grp;
}
// 0.64.497 (Ayden 2026-12-16, the bay and dining tables were a flat color: "what texture does it list for the table"):
// a piece's Wood (f.tex, any picture in the texture library, the scanned veneers first) goes on those same plain parts,
// stained by its Color when it has one, the way a cabinet's wood look is (mat3: Realistic shows the real veneer scan).
// The models carry no picture coordinates on their plain parts, so the wood is laid on them like a box (decor.js does the
// same): grain up the legs and sides, along the long way of the piece on its top.
const FURN_WOODS = () => [{ v: '', l: 'None (color only)' },
  ...(typeof VENEER !== 'undefined' ? Object.keys(VENEER).filter(k => !VENEER[k].planks).map(k => ({ v: veneerURL(k), l: VENEER[k].n + ' (scan)' })) : []),
  ...(typeof TEXLIB !== 'undefined' && Array.isArray(TEXLIB) ? TEXLIB.filter(t => t.c === 'Wood' && !t.h).map(t => ({ v: 'textures/' + t.p, l: (t.s ? t.s + ' › ' : '') + t.n })) : [])];
const furnWoodName = p => decodeURIComponent(String(p || '').split('/').pop()).replace(/\.[a-z0-9]+$/i, '');
function furnWoodLook(f) {
  const p = String(f.tex || ''); if (!p) return null;
  const vk = typeof VENEER !== 'undefined' ? Object.keys(VENEER).find(k => veneerURL(k) === p) : null;
  // A veneer scan by its wood's name (veneerOf reads the name), a library photo as itself; f.color stains either.
  return { id: 'furn:' + p, name: vk ? VENEER[vk].n + ' veneer' : furnWoodName(p), texture: p, color: f.color || '', kind: 'sheet' };
}
const FURN_UVGEO = new Map();
function furnBoxUV(geo, M, k, alongX) {
  const key = geo.uuid + '|' + M.elements.map(x => x.toFixed(4)).join(',') + '|' + k + '|' + alongX;
  let g = FURN_UVGEO.get(key); if (g) return g;
  g = (geo.index ? geo.toNonIndexed() : geo.clone()); const p = g.attributes.position, n = p.count, uv = new Float32Array(n * 2), v = new THREE.Vector3(), q = [];
  for (let i = 0; i < n; i += 3) {
    q.length = 0; for (let c = 0; c < 3; c++) { v.fromBufferAttribute(p, i + c).applyMatrix4(M); q.push(v.x, v.y, v.z); }
    const ux = q[3] - q[0], uy = q[4] - q[1], uz = q[5] - q[2], wx = q[6] - q[0], wy = q[7] - q[1], wz = q[8] - q[2];
    const nx = Math.abs(uy * wz - uz * wy), ny = Math.abs(uz * wx - ux * wz), nz = Math.abs(ux * wy - uy * wx);
    for (let c = 0; c < 3; c++) {
      const x = q[c * 3], y = q[c * 3 + 1], z = q[c * 3 + 2], o = (i + c) * 2;
      // The scans run their grain up the picture (v): up y on the sides, along the long way on the top and bottom.
      if (ny >= nx && ny >= nz) { uv[o] = (alongX ? z : x) / k; uv[o + 1] = (alongX ? x : z) / k; }
      else if (nx >= nz) { uv[o] = z / k; uv[o + 1] = y / k; }
      else { uv[o] = x / k; uv[o + 1] = y / k; }
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (FURN_UVGEO.size > 300) { const k0 = FURN_UVGEO.keys().next().value; FURN_UVGEO.get(k0).dispose(); FURN_UVGEO.delete(k0); }
  FURN_UVGEO.set(key, g); return g;
}
function furnWood(grp, f, mw, md) {
  const look = furnWoodLook(f); if (!grp || !look || typeof mat3 !== 'function') return false;
  const mm = mat3(look), k = (mm.userData && mm.userData.texScale) || 24, alongX = (+mw || 0) >= (+md || 0);
  // modelMesh draws a unit model scaled up to the piece's size by the group: its scale times the part's own place.
  const S0 = new THREE.Matrix4().makeScale(grp.scale.x, grp.scale.y, grp.scale.z), M = new THREE.Matrix4();
  grp.traverse(m => {
    if (m === grp || !furnPlain(m) || !m.geometry || !m.geometry.attributes.position) return;
    m.updateMatrix(); M.multiplyMatrices(S0, m.matrix);
    // The picture coordinates are laid in the piece's own inches, so the copy is drawn in the mesh's place as before.
    m.geometry = furnBoxUV(m.geometry, M, k, alongX); m.material = mm;
  });
  return true;
}
// Wood if the piece has one, else its Color.
function furnFinish(grp, f, mw, md) { if (!furnWood(grp, f, mw, md) && f.color) furnPaint(grp, f.color); return grp; }
// The plan label: its name, short, on pieces big enough to hold it (a table, a sofa, a bed); chairs and stools go unnamed.
const furnPlanLabel = f => Math.min(+f.w || 0, +f.d || 0) >= 30 ? String(f.name || '').replace(/\s*\(.*?\)\s*/g, ' ').trim() : '';

/* ---------- The optional model file ---------- */
// Format in tools/furniture-pack.py: b'CDF1', header length, header JSON, then each model as a .cdb (js/models.js stdDecode).
async function furnImport(file) {
  let buf; try { buf = await file.arrayBuffer(); } catch (_) { flash('Could not read that file.'); return; }
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  if (buf.byteLength < 8 || String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'CDF1') { flash('That is not the furniture models file (Larkul furniture.cdfurn).'); return; }
  let head; try { const hl = dv.getUint32(4, true); head = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + hl))); } catch (_) { flash('That furniture file is damaged.'); return; }
  try { await mdbOpen(); } catch (_) { flash('This browser can\'t store models.'); return; }
  const keys = [], bad = [];
  for (let i = 0; i < head.models.length; i += 20) {
    const batch = [];
    head.models.slice(i, i + 20).forEach(m => {
      try { const g = stdDecode(buf.slice(m.at, m.at + m.len)); delete g.std; batch.push([m.key, g]); } catch (_) { bad.push(m.key); }
    });
    try { await mdb('geo', 'readwrite', s => { batch.forEach(([k, g]) => s.put(g, k)); }); } catch (_) { flash('Ran out of room to store the models.'); return; }
    batch.forEach(([k]) => { keys.push(k); delete modelGeo[k]; delete modelTpl[k]; });
    modelProg(`Adding furniture models: ${keys.length} of ${head.models.length}`);
  }
  const ok = new Set(keys);
  const items = (head.items || []).filter(it => ok.has(it.model)).map(it => ({ id: 'furn-' + hashStr(it.name + '|' + it.folder), kind: 'furniture', lib: FURN_LIB,
    folder: showFolder(it.folder || 'Furniture'), path: it.folder || 'Furniture', name: it.name, w: r3(it.w), h: r3(it.h), d: r3(it.d), md: r3(it.d), elev: 0, model: it.model }));
  // Adding the file again replaces the Furniture library whole (models no longer in it go).
  const old = furnModels(), still = new Set(items.map(x => x.model)), drop = [...new Set(old.map(x => x.model))].filter(k => !still.has(k));
  if (drop.length) { try { await mdb('geo', 'readwrite', s => { drop.forEach(k => s.delete(k)); }); } catch (_) {} }
  MODEL_LIB = MODEL_LIB.filter(x => x.lib !== FURN_LIB).concat(items).sort((a, b) => a.folder.localeCompare(b.folder) || a.name.localeCompare(b.name));
  try { await saveModelLib(); } catch (_) { flash('Could not save the model list.'); }
  modelProg('');
  ui.libView = FURN_LIB; try { localStorage.setItem(KEY + '.libView', FURN_LIB); } catch (_) {}
  renderSources(); if (typeof render === 'function') render();
  flash(`Added ${items.length} furniture model${items.length === 1 ? '' : 's'}${bad.length ? ` (${bad.length} could not be read)` : ''}. They are in Products › ${FURN_LIB}.`);
}
function furnPickFile() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.cdfurn';
  inp.onchange = () => { if (inp.files && inp.files[0]) furnImport(inp.files[0]); };
  inp.click();
}

/* ---------- Room tab ---------- */
function furnBox() {
  const r = curRoom(); if (!r) return '';
  const here = furnOf(r).length, off = !!r.furnOff, others = S.rooms.filter(x => furnOf(x).length), lib = furnModels().length;
  const anyOn = others.some(x => !x.furnOff), anyOff = others.some(x => x.furnOff);
  return `<div class="psec box">${secHead('chair', 'Furniture', 'amber')}
    <div class="row-actions"><button class="btn${off ? '' : ' on'}" data-act="v-furn-room" aria-pressed="${!off}" title="Tables, chairs, stools, sofas, rugs and the like in this room">${icon(off ? 'eyeoff' : 'eye')}${off ? 'Furniture off in this room' : 'Furniture on in this room'}</button>
    ${others.length > 1 || (others.length && others[0] !== r) ? `${anyOn ? `<button class="btn sm" data-act="v-furn-all" data-id="off">Turn off in every room</button>` : ''}${anyOff ? `<button class="btn sm" data-act="v-furn-all" data-id="on">Turn on in every room</button>` : ''}` : ''}</div>
    <div class="note show">${here ? `${here} piece${here === 1 ? '' : 's'} in this room${off ? ', hidden' : ''}.` : 'No furniture in this room yet.'} Just to look at: never priced, not on the cut list or elevations. Off hides it on the plan, in 3D, Walk, walk files, Photo, Blender and print; it stays in the job for next time.</div>
    <div class="row-actions">${lib ? `<button class="btn sm" data-act="v-furn-lib">${icon('plus')}Add furniture (${lib} models)</button>` : ''}<button class="btn sm" data-act="v-furn-file" title="The optional furniture models file (Larkul furniture.cdfurn). Kept in this browser; not part of the job or Cabinet Designer.">${icon('upload')}${lib ? 'Update the furniture models file' : 'Add the furniture models file'}</button></div>
    ${lib ? '' : '<div class="note show">The furniture models are an optional download (Larkul furniture.cdfurn). Add the file once on each computer to place tables, chairs and stools from Products › Furniture. Furniture placed by someone else shows as plain boxes until then.</div>'}</div>`;
}
if (typeof vAct === 'function') {
  const vActFurn = vAct;
  vAct = function (a, id) {
    if (a === 'v-furn-room') { const r = curRoom(); if (r) mutate(() => { if (r.furnOff) delete r.furnOff; else r.furnOff = true; }); if (ui.sel && ui.sel.type === 'fixt' && !fixtById(ui.sel.id)) ui.sel = null; return true; }
    if (a === 'v-furn-all') { mutate(() => S.rooms.forEach(r => { if (id === 'off' && furnOf(r).length) r.furnOff = true; else delete r.furnOff; })); if (ui.sel && ui.sel.type === 'fixt' && !fixtById(ui.sel.id)) ui.sel = null; return true; }
    if (a === 'v-furn-file') { furnPickFile(); return true; }
    if (a === 'v-furn-lib') { ui.libView = FURN_LIB; try { localStorage.setItem(KEY + '.libView', FURN_LIB); } catch (_) {} ui.libOpen = true; renderSources(); render(); flash(`Products › ${FURN_LIB}: drag a piece onto the plan, or into the room in 3D.`); return true; }
    return vActFurn(a, id);
  };
}
