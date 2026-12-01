// 3D view: three.js scene of walls, cabinets, fronts, pulls, countertops and moldings.
// Scene units are inches. Plan x maps to X, plan y maps to Z, height maps to Y.
'use strict';
const has3D = () => typeof THREE !== 'undefined' && THREE.OrbitControls;
const matCache3 = {};
// True while the room is built in the realistic look: generated wood grain, soft shadows, no outlines.
let R3 = false;
// BEVEL3.off: build without eased edges (the cutout card traces part outlines).
const BEVEL3 = { off: false };
function mat3(m, opts = {}) {
  if (!m) m = { id: '_none', color: '#cccccc' };
  const tx = opts.noTex ? null : texURL(m);
  const key = m.id + '|' + (m.color || '') + '|' + (m.name || '') + '|' + (tx ? tx.length + tx.slice(-24) : '') + (opts.ghost ? '|g' : '') + (opts.sel ? '|s' + opts.sel : '') + (R3 ? '|r' : '');
  if (matCache3[key]) return matCache3[key];
  if (R3) return (matCache3[key] = realMat3(m, opts));
  const mm = new THREE.MeshStandardMaterial({ color: tx ? 0xffffff : new THREE.Color(m.color || '#cccccc'), roughness: m.kind === 'top' ? 0.35 : 0.8, metalness: 0 });
  if (tx) {
    const t = new THREE.TextureLoader().load(tx, () => viewers.forEach(v => v.requestRender()));
    // 0.64.58 (Ayden 2026-11-30: "the texture is roughly cut in half and looks odd"): photos are mirrored at each repeat
    // (bookmatched, like real veneer), so a small or uneven photo never shows a hard seam across a door or panel.
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    if ('encoding' in t && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    mm.map = t; mm.userData.texScale = m.texScale || 24;
  }
  if (opts.ghost) { mm.transparent = true; mm.opacity = 0.35; mm.depthWrite = false; }
  if (opts.sel) { mm.emissive = new THREE.Color(opts.sel); mm.emissiveIntensity = 0.32; }
  matCache3[key] = mm;
  return mm;
}
/* ---------- Realistic look ---------- */
// Tileable value noise: periods px and py are in lattice cells, so a texture built from it repeats without seams.
function noise2(seed) {
  const h = (x, y) => { let n = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  return (x, y, px, py) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const m = (a, p) => ((a % p) + p) % p, x0 = m(ix, px), x1 = m(ix + 1, px), y0 = m(iy, py), y1 = m(iy + 1, py);
    const a = h(x0, y0), b = h(x1, y0), c = h(x0, y1), d = h(x1, y1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}
const hexRGB = hex => { const v = parseInt(String(hex || '#cccccc').replace('#', '').padEnd(6, 'c').slice(0, 6), 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; };
const texCache3 = {};
// Wood grain: growth rings bent by noise, fine pores along the grain, and a little tone drift. strength 0.1 (maple) .. 0.3 (oak).
function woodCanvas(hex, strength, across) {
  const key = 'w' + hex + strength + across; if (texCache3[key]) return texCache3[key];
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'), img = g.createImageData(N, N), d = img.data, base = hexRGB(hex), n1 = noise2(3), n2 = noise2(11), n3 = noise2(29);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (across ? y : x) / N, w = (across ? x : y) / N;
    // Few, wandering growth lines (flat sawn), fine straight streaks along the grain and broad soft tone changes.
    const t = u * 7 + n1(u * 3, w * 2, 3, 2) * 3.2 + n2(u * 2, w * 1, 2, 1) * 1.5;
    const ring = Math.pow(Math.abs(Math.sin(t * Math.PI)), 5);
    const pore = n3(u * 160, w * 2, 160, 2), drift = n2(u * 4, w * 3, 4, 3) - 0.5;
    const v = strength * (0.4 * ring + 0.3 * (pore - 0.5) + 0.45 * drift);
    const i = (y * N + x) * 4;
    for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, base[k] * (1 - v)));
    d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return (texCache3[key] = cv);
}
// Wood plank floor over a 96 in tile: 5 in planks of random lengths (24 to 72 in) with staggered joints, each board its
// own tone and grain, and a thin dark seam between boards.
function floorCanvas() {
  if (texCache3.floor) return texCache3.floor;
  const N = 2048, IN = N / 96, P = 96 / 5, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'), img = g.createImageData(N, N), d = img.data, base = hexRGB('#b8916a'), n1 = noise2(5), n2 = noise2(9), n3 = noise2(17);
  // Board joints along each row: a fixed pseudo-random walk so the floor is the same every time, wrapping at 96 in.
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rows = []; for (let r = 0; r < Math.ceil(P); r++) {
    const cuts = []; let at = rnd() * 60; while (at < 96 + 72) { cuts.push(at % 96); at += 24 + rnd() * 48; }
    rows.push({ cuts: cuts.sort((x, y) => x - y), tone: [] }); for (let i = 0; i <= cuts.length; i++) rows[r].tone.push((rnd() - 0.5) * 0.12);
  }
  for (let y = 0; y < N; y++) {
    const yi = y / IN, r = Math.min(rows.length - 1, Math.floor(yi / 5)), row = rows[r], inRow = yi - r * 5;
    for (let x = 0; x < N; x++) {
      const xi = x / IN; let k = 0; while (k < row.cuts.length && row.cuts[k] <= xi) k++;
      const near = Math.min(...row.cuts.map(c => Math.min(Math.abs(c - xi), 96 - Math.abs(c - xi))));
      const seam = inRow < 0.06 || inRow > 4.94 || near < 0.05;
      const u = x / N, w = y / N, off = r * 0.37 + k * 0.61;
      // Grain runs along the board (x): growth lines vary across it (y) and wander with x.
      const t = (w * 96 * 0.9 + off * 7) + n1(u * 12 + off, w * 24, 12, 24) * 1.4, ring = Math.pow(Math.abs(Math.sin(t * Math.PI)), 6);
      const pore = n3(u * 64, w * 400, 64, 400), drift = n2(u * 6 + off, w * 20, 6, 20) - 0.5;
      const v = seam ? 0.38 : 0.1 * ring + 0.05 * (pore - 0.5) + 0.08 * drift - row.tone[k];
      const i = (y * N + x) * 4;
      for (let c = 0; c < 3; c++) d[i + c] = Math.max(0, Math.min(255, base[c] * (1 - v)));
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return (texCache3.floor = cv);
}
// Quartz-like stone for a top with no photo: its own color with soft clouds, fine speckle and a few faint veins.
function stoneCanvas(hex) {
  const key = 's' + hex; if (texCache3[key]) return texCache3[key];
  const N = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'), img = g.createImageData(N, N), d = img.data, base = hexRGB(hex), n1 = noise2(21), n2 = noise2(33), n3 = noise2(47);
  const light = (base[0] + base[1] + base[2]) / 765 > 0.6;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, w = y / N;
    const cloud = n1(u * 4, w * 4, 4, 4) * 0.6 + n2(u * 9, w * 9, 9, 9) * 0.4 - 0.5;
    const vein = Math.pow(1 - Math.abs(Math.sin((u * 3 + w * 1.5 + n2(u * 5, w * 5, 5, 5) * 1.6) * Math.PI)), 28);
    const speck = n3(u * 512, w * 512, 512, 512);
    let v = 0.05 * cloud + (speck > 0.82 ? 0.08 : speck < 0.12 ? -0.03 : 0) + (light ? 0.14 : -0.12) * vein;
    const i = (y * N + x) * 4;
    for (let c = 0; c < 3; c++) d[i + c] = Math.max(0, Math.min(255, base[c] * (1 - v)));
    d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return (texCache3[key] = cv);
}
const WOOD_STRENGTH = { oak: 0.24, maple: 0.12, birch: 0.1 };
const WOOD_BUMP = { k: 0.1 };
// How a material reads in the realistic look, from its texture setting and name.
function surfaceLook(m) {
  const name = (m.name || '').toLowerCase(), proc = m.procedural;
  // Photos: stone tops get a polished finish, paint a satin one, wood a soft sheen.
  // 0.64.131: wood (a photo or a drawn grain) also gets the grain as a fine surface: the open grain sits a hair lower
  // and catches light and shine at an angle, the way a real veneer or solid door does. Look only.
  const woody = /walnut|cherry|alder|hickory|\bash\b|oak|maple|birch|veneer|butcher|wood|block|ply/.test(name) && !/mdf|paint|melamine|laminate|quartz|granite|stone|marble/.test(name);
  if (m.texture) return { url: texURL(m), rough: m.kind === 'top' && !/butcher|wood|block/.test(name) ? 0.22 : /paint/.test(m.texture.toLowerCase()) ? 0.45 : 0.58, env: m.kind === 'top' ? 0.9 : 0.6, scale: m.texScale || 24, grain: woody && !/paint/.test(m.texture.toLowerCase()) };
  if (proc === 'stone') return { url: texURL(m), rough: 0.18, env: 1, scale: m.texScale || 40 };
  const named = /walnut|cherry|alder|hickory|\bash\b|oak|maple|birch|veneer|butcher|wood/.exec(name);
  if (!/mdf|paint|melamine|laminate/.test(name) && (WOOD_STRENGTH[proc] || named)) {
    const st = WOOD_STRENGTH[proc] || (/oak|ash|hickory/.test(name) ? 0.28 : /walnut|cherry|alder/.test(name) ? 0.22 : 0.12);
    return { canvas: woodCanvas(m.color, st, m.kind === 'top'), rough: 0.55, env: 0.45, scale: m.kind === 'top' ? 36 : 30, grain: true };
  }
  if (m.kind === 'top') return { canvas: stoneCanvas(m.color || '#eeeeee'), rough: 0.22, env: 0.9, scale: 60 };
  return { rough: /paint/.test(name) ? 0.42 : 0.5, env: 0.3 };
}
function realMat3(m, opts) {
  const look = surfaceLook(m);
  const mm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: look.rough, metalness: 0, envMapIntensity: look.env });
  let t = null;
  if (look.canvas) t = new THREE.CanvasTexture(look.canvas);
  else if (look.url) t = new THREE.TextureLoader().load(look.url, () => viewers.forEach(v => v.requestRender()));
  if (t) {
    t.wrapS = t.wrapT = look.url ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping; t.anisotropy = 8;
    if ('encoding' in t && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    mm.map = t; mm.userData.texScale = look.scale;
    if (look.grain) { mm.bumpMap = t; mm.bumpScale = WOOD_BUMP.k; }
  } else mm.color = new THREE.Color(m.color || '#cccccc');
  if (opts.ghost) { mm.transparent = true; mm.opacity = 0.35; mm.depthWrite = false; }
  if (opts.sel) { mm.emissive = new THREE.Color(opts.sel); mm.emissiveIntensity = 0.25; }
  return mm;
}
// The same material with its picture turned a quarter turn, for parts whose grain runs the other way.
function grainAcross3(m) {
  if (!m || !m.map) return m;
  const c = grainAcross3.c || (grainAcross3.c = new Map()); if (c.has(m)) return c.get(m);
  const t = m.map.clone(); t.rotation = Math.PI / 2; t.needsUpdate = true;
  // A photo still loading: refresh the turned copy once the original has its picture.
  if (!m.map.image || (m.map.image.complete === false)) { const prev = m.map.onUpdate; m.map.onUpdate = function () { if (prev) prev.call(this); t.needsUpdate = true; viewers.forEach(v => v.requestRender()); }; }
  const mm = m.clone(); mm.map = t; if (m.bumpMap === m.map) mm.bumpMap = t; mm.userData = { ...m.userData }; c.set(m, mm);
  return mm;
}
const metal3 = color => metal3[color] || (metal3[color] = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.32, metalness: 0.85 }));
const plain3 = {};
function flat3(color, opacity) {
  const key = color + '|' + (opacity || 1);
  if (!plain3[key]) plain3[key] = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.9, transparent: opacity < 1, opacity: opacity || 1, depthWrite: !(opacity < 1) });
  return plain3[key];
}
const edgeMat3 = () => edgeMat3.m || (edgeMat3.m = new THREE.LineBasicMaterial({ color: 0x2b2b2b, transparent: true, opacity: 0.35 }));
// Box with UVs in world inches so textures keep their real scale on every face.
function box3(w, h, d, material, x, y, z, edges = true, ease = true) {
  // Realistic: parts thicker than a back get eased edges (see bevelBox3).
  const mn = Math.min(w, h, d), bev = ease && R3 && !BEVEL3.off && mn >= 0.3 && typeof bevelBox3 === 'function' && !(material.transparent);
  const g = bev ? bevelBox3(w, h, d, Math.min(0.07, mn / 5)) : new THREE.BoxGeometry(Math.max(w, 0.01), Math.max(h, 0.01), Math.max(d, 0.01));
  const k = (material.userData && material.userData.texScale) || 24;
  const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]], per = uv.count / 6;
  for (let f = 0; f < 6; f++) for (let i = 0; i < per; i++) { const j = f * per + i; uv.setXY(j, uv.getX(j) * dims[f][0] / k, uv.getY(j) * dims[f][1] / k); }
  const mesh = new THREE.Mesh(g, material);
  mesh.position.set(x, y, z);
  if (edges && !R3) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), edgeMat3()); mesh.add(e); }
  return mesh;
}
// Group whose local axes are: x from the viewer's left end, y up, z out from the wall face.
// A countertop slab from its plan outline (corners can miter or cut it), thickness down from its top.
function ctTop3(r, tm, outline, holes) {
  const sh = new THREE.Shape((outline || r.poly).map(p => new THREE.Vector2(p.x, p.y)));
  (holes || []).forEach(h => sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p.x, p.y)))));
  // Realistic: a small eased edge all round (1/16"), the slab keeps its outline and thickness.
  const be = R3 && !BEVEL3.off && r.thick > 0.5 ? 0.0625 : 0;
  const g = new THREE.ExtrudeGeometry(sh, be ? { depth: r.thick - 2 * be, bevelEnabled: true, bevelThickness: be, bevelSize: be, bevelOffset: -be, bevelSegments: 2, curveSegments: 1 } : { depth: r.thick, bevelEnabled: false, curveSegments: 1 });
  if (be) g.translate(0, 0, be);
  const k = (tm.userData && tm.userData.texScale) || 24, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / k, uv.getY(i) / k);
  const mesh = new THREE.Mesh(g, tm);
  if (!R3) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), edgeMat3()));
  // Shape y is the plan y (3D z); turned flat, the extrusion goes down.
  mesh.rotation.x = Math.PI / 2; mesh.position.y = r.top + r.thick;
  return mesh;
}
// 0.60.10 (Ayden 2026-11-22: "straight line through the countertop directly where the island back panel is"): tops on
// both sides of one island line (or a thin island wall) are one slab in the shop, so 3D draws them as one piece: their
// outlines joined across the line (and across the wall's thickness), with every sink hole kept. Only tops of the same
// style, height and thickness that overlap along the line are joined. Look only: each run still counts and prices as before.
function islandTops3(runs) {
  const out = new Map(); if (typeof ClipperLib === 'undefined' || runs.length < 2) return out;
  const isl = r => { const w = wall(r.wall); return !!(w && (w.island || w.hidden)); };
  const same = (a, b) => a.wall === b.wall && a.side !== b.side && (a.tpl === b.tpl || (a.tpl && b.tpl && a.tpl.id === b.tpl.id)) && Math.abs(a.top - b.top) < 0.01 && Math.abs(a.thick - b.thick) < 0.01
    && Math.min(a.end + a.ovE, b.end + b.ovE) - Math.max(a.start - a.ovS, b.start - b.ovS) > 1;
  const list = runs.filter(isl), par = new Map(list.map(r => [r, r])), root = r => { while (par.get(r) !== r) r = par.get(r); return r; };
  list.forEach((a, i) => list.slice(i + 1).forEach(b => { if (same(a, b)) par.set(root(a), root(b)); }));
  const groups = new Map(); list.forEach(r => { const k = root(r); (groups.get(k) || groups.set(k, []).get(k)).push(r); });
  const SC = 1000, toP = pts => pts.map(q => ({ X: Math.round(q.x * SC), Y: Math.round(q.y * SC) })), fromP = p => p.map(q => ({ x: q.X / SC, y: q.Y / SC }));
  groups.forEach(g => {
    if (g.length < 2 || new Set(g.map(r => r.side)).size < 2) return;
    const w = wall(g[0].wall), gap = Math.round(((+w.thick || 0) / 2 + 0.02) * SC), holes = [], paths = [];
    g.forEach(r => {
      const ts = typeof topWithSinks === 'function' ? topWithSinks(r) : null;
      const q = toP(ts ? ts.outline : r.poly); paths.push(ClipperLib.Clipper.Area(q) < 0 ? q.reverse() : q); if (ts) holes.push(...ts.holes);
    });
    const off = (src, d) => { const o = new ClipperLib.ClipperOffset(2, 0.25), res = new ClipperLib.Paths(); o.AddPaths(src, ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon); o.Execute(res, d); return res; };
    const joined = off(off(paths, gap), -gap).filter(p => Math.abs(ClipperLib.Clipper.Area(p)) > SC * SC);
    if (joined.length !== 1) return;
    const rec = { first: g[0], outline: fromP(ClipperLib.Clipper.CleanPolygon(joined[0], 0.01 * SC)), holes };
    g.forEach(r => out.set(r, rec));
  });
  return out;
}
function wallGroup(w, side, leftAlong, out = 0) {
  const g = wg(w), xdir = side === 1 ? g.u : { x: -g.u.x, y: -g.u.y };
  const P = wallPt(w, g, side, leftAlong, w.thick / 2 + out);
  const grp = new THREE.Group();
  grp.position.set(P.x, 0, P.y);
  grp.rotation.y = Math.atan2(-xdir.y, xdir.x);
  return grp;
}
function cabinetMeshes(c, opts = {}) {
  if (c.moz && typeof isMoz === 'function' && isMoz(c)) return mozMeshes(c, opts);
  if (c.made && typeof madeDef === 'function' && madeDef(c)) return madeMeshes(c, opts);
  const grp = new THREE.Group();
  const p = effParams(c), mt = cabMatT(cabSet(c, 'cabMatT'));
  const cm = mat(mt.carcass) || S.materials[0], bm = mat(mt.back) || cm, t = cm.thick, bt = bm.thick;
  const M = m => mat3(m, opts);
  // A face frame takes its thickness off the front of the box.
  const W = c.w, H = c.h, D = c.d - ffThick(c), tk = hasToe(c) ? p.toeKickHeight : 0, sb = tk ? p.toeKickSetback : 0;
  // Textures: each surface wears its pick from the Textures tab (look only; cm and the rest still give sizes).
  const L3 = (m, k) => M(texLook(m, k, c)), bk = boxKey(c), I3 = (m, k) => M(inLook(m, k, c)), cmM = I3(cm, bk), bkM = finBack(c) ? I3(bm, 'inside') : L3(bm, 'inside');
  ffMeshes(c, p, m => L3(m, 'finished'), o => grp.add(o));
  const feet = onFeet(c, p);
  if (hasCabShape(c)) cabShape3d(c, p, t, bt, tk, feet ? tk : 0, cmM, bkM, o => grp.add(o));
  if ((cabTopShape(c) || {}).edges && typeof edgeParts3d === 'function') { const dp = buildParts(c).parts.find(q => q.cabId === c.id && / door$/.test(q.name)); edgeParts3d(c, o => grp.add(o), t, feet ? tk : 0, { box: cmM, back: bkM, door: dp ? L3(mat(dp.mat), 'doors') : cmM }); }
  else {
    // 0.58.39: a finished end (and a finished-exterior wall cabinet's bottom) shows in the finish, as the cut list cuts it
    // (same thickness only, like buildParts). It showed the cabinet material before, so an exposed side looked unfinished.
    const fmE = mat(finishMat(c)), finOk = !!fmE && fmE.id !== cm.id && Math.abs(fmE.thick - t) <= 0.07, finM = finOk ? L3(fmE, 'finished') : cmM;
    [[t / 2, 'L'], [W - t / 2, 'R']].forEach(([x, e]) => {
      const sm3 = finOk && !c.finished && endFinished(c, e) ? finM : cmM;
      if (tk && !feet) grp.add(box3(t, tk, D - sb, sm3, x, tk / 2, (D - sb) / 2));
      grp.add(box3(t, H - tk, D, sm3, x, tk + (H - tk) / 2, D / 2));
    });
    grp.add(box3(W - 2 * t, t, D, finOk && c.cat === 'Wall' && ((typeof finExterior === 'function' && finExterior(c)) || effParams(c).lamBottom === 'on') ? finM : cmM, W / 2, tk + t / 2, D / 2));
    if ((c.construction || {}).top === 'stretchers') {
      const apH = sinkApronH(c, p), rsAt = rearStretcherAt(p, D, D - p.backInset - bt, bt);
      if (apH) grp.add(box3(W - 2 * t, apH, t, cmM, W / 2, H - apH / 2, D - t / 2));
      else { const az = apronStretcherZ(c, p, t); grp.add(box3(W - 2 * t, t, p.stretcherWidth, cmM, W / 2, az !== null ? az : H - t / 2, D - p.stretcherWidth / 2)); }
      grp.add(box3(W - 2 * t, t, p.stretcherWidth, cmM, W / 2, H - t / 2, rsAt ? p.stretcherWidth / 2 : p.stretcherWidth / 2 + p.backInset + bt));
    } else grp.add(box3(W - 2 * t, t, D, cmM, W / 2, H - t / 2, D / 2));
    grp.add(box3(W - 2 * t, H - tk - 2 * t, bt, bkM, W / 2, tk + H / 2 - tk / 2, p.backInset + bt / 2, false));
  }
  // Nailers (same spots as the cut list); 3D z runs from the back (0) to the front (D).
  if (!hasCabShape(c) && !(cabTopShape(c) || {}).edges) nailerSpots(c, p, { t, bt, D, backY: D - p.backInset - bt, zIn0: tk + t, zIn1: H - t })
    .forEach(n => grp.add(box3(W - 2 * t, n.z1 - n.z0, n.y1 - n.y0, cmM, W / 2, (n.z0 + n.z1) / 2, D - (n.y0 + n.y1) / 2)));
  // Drawer stretchers and fixed shelves between front rows (caseRails in build.js), where the cut list has them.
  { const rl = caseRails(c, p, null, t), inD0 = D - p.backInset - bt, shM = I3(mat(mt.shelf) || cm, bk), bpO = blindPart(c, p, t), [sa, sb2] = bpO ? [bpO.o0, bpO.o1] : [t, W - t];
    rl.stretchers.forEach(q => grp.add(box3(W - 2 * t, t, p.stretcherWidth, cmM, W / 2, q.z, D - p.stretcherWidth / 2)));
    // A corner's fixed shelf is cut to the inside of the corner, flush with the faces so the doors stop on it.
    if (angledCorner(c)) { rl.shelves.forEach(q => grp.add(cornerShelf3d(c, p, t, bt, q.z - t / 2, shM, 0.0625))); rl.shelves.length = 0; }
    rl.shelves.forEach(q => grp.add(box3(sb2 - sa, t, Math.max(1, inD0 - 0.0625), shM, (sa + sb2) / 2, q.z, p.backInset + bt + Math.max(1, inD0 - 0.0625) / 2)));
    [...drawerPartitions(c, p, computeFronts(c, p), t, rl), ...blindPieces(c, p, t, rl)].forEach(q => grp.add(box3(t, q.z1 - q.z0, inD0 - 0.0625, cmM, q.x + t / 2, (q.z0 + q.z1) / 2, D - (inD0 - 0.0625) / 2))); }
  if (tk && p.toeSkin !== 'off') { if (angledCorner(c)) cornerToe3d(c, tk, sb, t, L3(toeMat(c, mt) || cm, 'toe'), o => grp.add(o)); else grp.add(box3(W, tk, t, L3(toeMat(c, mt) || cm, 'toe'), W / 2, tk / 2, D - sb - t / 2)); }
  // A blind corner's blind panel: inside the face frame's wide stile has it; otherwise it goes on the front beside the doors (blindPanelAt).
  if (blindCorner(c) && !faceFrame(c)) { const q = blindPanelAt(c, p), fr0 = computeFronts(c, p)[0], dm = (fr0 && mat(frontStyle(c, fr0).ds.mat)) || cm, ft = dm.thick;
    grp.add(box3(q.x1 - q.x0, q.z1 - q.z0, ft, L3(dm, 'doors'), (q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2, c.d + frontOff(c) + ft / 2)); }
  // Ladder base: the same rails and rungs as the cut list (buildParts), under the box.
  if (onLadder(c, p) && tk && !angledCorner(c)) {
    const lmat = mat(p.ladderMat) || cm, lt = lmat.thick, lM = L3(lmat, 'inside'), tkt = (toeMat(c, mt) || cm).thick;
    const yf = p.toeKickSetback + (p.toeSkin !== 'off' ? tkt : 0), dep = D - yf, gap = +p.ladderGap > 0 ? +p.ladderGap : 24, n = Math.max(2, Math.ceil((W - lt) / gap - 1e-6) + 1);
    grp.add(box3(W, tk, lt, lM, W / 2, tk / 2, D - yf - lt / 2));
    grp.add(box3(W, tk, lt, lM, W / 2, tk / 2, lt / 2));
    for (let i = 0; i < n; i++) grp.add(box3(lt, tk, dep - 2 * lt, lM, lt / 2 + (W - lt) * i / (n - 1), tk / 2, dep / 2));
  }
  if (onLegs(c, p)) {
    const n = feetCount(c, p), per = Math.ceil(n / 2), leg = R3 ? metal3('#2b2f33') : flat3('#2b2f33');
    if (angledCorner(c)) cornerLegSpots(c, p).forEach(q => grp.add(box3(1.6, tk, 1.6, leg, q.x, tk / 2, q.y, false)));
    else {
      // The legs stand where their holes are drilled in the bottom (legLayout in build.js).
      const lg = typeof cabLeg === 'function' && cabLeg();
      if (lg) { const { xs, ys } = legLayout(c, p, lg, D); xs.forEach(x => ys.forEach(y => grp.add(box3(1.6, tk, 1.6, leg, x, tk / 2, D - y, false)))); }
      else for (let i = 0; i < per; i++) { const x = per > 1 ? 3 + (W - 6) * i / (per - 1) : W / 2; [D - sb - t - 1.5, 3].forEach(z => grp.add(box3(1.6, tk, 1.6, leg, x, tk / 2, z, false))); }
    }
  }
  if (c.addParts && c.addParts.length && typeof addedParts3d === 'function') addedParts3d(c, grp, M);
  const fronts = computeFronts(c, p), lay = interiorLayout(c, p, fronts);
  const inD = D - p.backInset - bt, sm = I3(mat(mt.shelf) || cm, bk);
  // shelves, split by a divider when there is one
  // Pocket doors: the shelves stop at the pocket panels (pocket.js).
  const pk3 = lay.pocket, pxL = t + (pk3 ? pk3.wL : 0), pxR = W - t - (pk3 ? pk3.wR : 0);
  const bpS = blindPart(c, p, t), spans = bpS ? [[bpS.o0, bpS.o1]] : lay.divX !== null ? [[pxL, lay.divX - t / 2], [lay.divX + t / 2, pxR]] : [[pxL, pxR]];
  if (pk3) [pk3.L, pk3.R].filter(Boolean).forEach(s => grp.add(box3(t, s.z1 - s.z0, inD - 0.0625, cmM, s.x, (s.z0 + s.z1) / 2, p.backInset + bt + (inD - 0.0625) / 2)));
  if (angledCorner(c)) shelfHeights(lay, Math.max(0, p.shelfCount | 0)).forEach(z => grp.add(cornerShelf3d(c, p, t, bt, z, sm)));
  else shelfHeights(lay, Math.max(0, p.shelfCount | 0)).forEach(z => spans.forEach(([a, b]) => grp.add(box3(b - a - 0.06, t, inD - p.shelfFrontSetback, sm, (a + b) / 2, z + t / 2, p.backInset + bt + (inD - p.shelfFrontSetback) / 2))));
  if (!angledCorner(c)) colShelves(lay).forEach(q => grp.add(box3(q.x1 - q.x0 - 0.06, t, inD - p.shelfFrontSetback, sm, (q.x0 + q.x1) / 2, q.z + t / 2, p.backInset + bt + (inD - p.shelfFrontSetback) / 2)));
  // 0.63.74: openings split inside: partitions, fixed shelves and their adjustable shelves (intsplit.js).
  if (lay.inner && typeof inDrawParts === 'function') inDrawParts(lay).forEach(q => {
    if (q.kind === 'part') grp.add(box3(t, q.z1 - q.z0, inD - 0.0625, cmM, q.x0 + t / 2, (q.z0 + q.z1) / 2, p.backInset + bt + (inD - 0.0625) / 2));
    else if (q.kind === 'fixed') grp.add(box3(q.x1 - q.x0, t, Math.max(1, inD - 0.0625), sm, (q.x0 + q.x1) / 2, q.z0 + t / 2, p.backInset + bt + Math.max(1, inD - 0.0625) / 2));
    else grp.add(box3(q.x1 - q.x0 - 0.06, t, inD - p.shelfFrontSetback, sm, (q.x0 + q.x1) / 2, q.z0 + t / 2, p.backInset + bt + (inD - p.shelfFrontSetback) / 2));
  });
  if (lay.divX !== null) grp.add(box3(t, lay.zIn1 - lay.zIn0, inD, cmM, lay.divX, (lay.zIn0 + lay.zIn1) / 2, p.backInset + bt + inD / 2));
  // inserts
  const dmt = cabDrawerMatT(c), dbx = L3(mat(dmt.sides) || cm, 'drawerBox');
  const trayBox = (x0, x1, z, h, d, zBack, into) => {
    const w = x1 - x0, st = 0.5, g = into ? { add: o => { o.userData.layer = 'drawerBox'; into.add(o); } } : grp;
    g.add(box3(w, 0.25, d, dbx, (x0 + x1) / 2, z + 0.125, zBack + d / 2, false));
    [x0 + st / 2, x1 - st / 2].forEach(x => g.add(box3(st, h, d, dbx, x, z + h / 2, zBack + d / 2)));
    [zBack + st / 2, zBack + d - st / 2].forEach(zz => g.add(box3(w - 2 * st, h, st, dbx, (x0 + x1) / 2, z + h / 2, zz)));
  };
  // A drawer or roll-out box as it is cut: sides the runner's length, front and back between them, the back on the bottom.
  const cutBox = (bx, into) => {
    const g = into ? { add: o => { o.userData.layer = 'drawerBox'; into.add(o); } } : grp, sM = L3(bx.side, 'drawerBox'), bM = L3(bx.bottom, 'drawerBox'), zb = bx.front - bx.d, w = bx.x1 - bx.x0, cx = (bx.x0 + bx.x1) / 2;
    [bx.x0 + bx.st / 2, bx.x1 - bx.st / 2].forEach(x => g.add(box3(bx.st, bx.h, bx.d, sM, x, bx.z + bx.h / 2, zb + bx.d / 2)));
    g.add(box3(w - 2 * bx.st, bx.h, bx.st, sM, cx, bx.z + bx.h / 2, bx.front - bx.st / 2));
    const bkH = bx.full ? bx.h : Math.max(0.5, bx.h - bx.rec - bx.bt); g.add(box3(w - 2 * bx.st, bkH, bx.st, sM, cx, bx.z + bx.h - bkH / 2, zb + bx.st / 2));
    g.add(box3(w - 2 * bx.st, bx.bt, bx.d - bx.st, bM, cx, bx.z + bx.rec + bx.bt / 2, zb + (bx.d - bx.st) / 2, false));
  };
  const ix0 = pxL + lay.spacer, ix1 = pxR - lay.spacer, idx = (ix1 - ix0);
  if (lay.spacer && lay.rollouts.length) [pxL + lay.spacer / 2, pxR - lay.spacer / 2].forEach(x => grp.add(box3(lay.spacer, 2.5, inD, cmM, x, lay.rollouts[0].z + 1.25, p.backInset + bt + inD / 2)));
  // Roll-outs on the cabinet's runner, sized like their cut parts (buildParts): the runner length deep, opening less the runner's allowance wide.
  const sl3 = hwPick(cabSet(c, 'slide'), 'slide'), nom3 = sl3 && nominalFor(sl3, inD), rbm = mat(dmt.bottom) || bm, rsm = mat(dmt.sides) || cm;
  lay.rollouts.forEach(ro => {
    if (ro.designed || !nom3) return trayBox(ix0 + 0.5, ix1 - 0.5, ro.z, ro.h, inD - 1.5, p.backInset + bt + 0.5);
    const ow = idx - sl3.widthDeductMM * MM, x0 = ix0 + (idx - ow) / 2;
    cutBox({ x0, x1: x0 + ow, z: ro.z, h: ro.h, d: nom3, st: rsm.thick, bt: rbm.thick, rec: sl3.bottomRecessMM * MM, front: D, side: rsm, bottom: rbm, full: !!drawerBoxBuild(dmt, rsm.thick, rbm.thick, 0, 0, nom3, ow, ro.h).type });
  });
  lay.trays.forEach(tr => { for (let i = 1; i <= tr.n; i++) grp.add(box3(0.25, tr.z1 - tr.z0 - 1, inD - 1, M(bm), t + (W - 2 * t) * i / (tr.n + 1), (tr.z0 + tr.z1) / 2, p.backInset + bt + (inD - 1) / 2)); });
  lay.bins.forEach(bn => { const bh = Math.min(20, bn.z1 - bn.z0 - 2); [0.27, 0.73].forEach(k => grp.add(box3(idx * 0.42, bh, inD * 0.7, flat3('#8d949a'), ix0 + idx * k, bn.z0 + bh / 2 + 0.5, p.backInset + bt + inD * 0.45))); });
  // On a corner the susan sits in the corner of the L, pie cut on a 90° corner.
  const lzAt = angledCorner(c) ? cornerSusan(c, p, t, bt) : null;
  (lay.pulls || []).forEach(pl => grp.add(box3(idx * 0.4, pl.z1 - pl.z0 - 2, inD * 0.85, flat3('#9aa1a7'), ix0 + idx / 2, (pl.z0 + pl.z1) / 2, p.backInset + bt + inD * 0.45)));
  lay.lazy.forEach(lz => { const r = lzAt ? lzAt.r : Math.min(W - 2 * t, inD) / 2 - 0.75; [0.3, 0.72].forEach(k => { const m = new THREE.Mesh(lzAt && lzAt.pie !== null ? new THREE.CylinderGeometry(r, r, 0.6, 40, 1, false, lzAt.pie, Math.PI * 1.5) : new THREE.CylinderGeometry(r, r, 0.6, 40), flat3('#d9cfbf')); m.position.set(lzAt ? lzAt.cx : W / 2, lz.z0 + (lz.z1 - lz.z0) * k, lzAt ? lzAt.cz : p.backInset + bt + inD / 2); grp.add(m); }); });
  const cornerPivots = [], hwOn = typeof hw3dOn === 'function' && hw3dOn(opts);
  fronts.forEach((f, fi) => {
    if (f.type === 'open') return;
    // A corner's fronts are built on their own face (x along it, z out of it), so here D is that face.
    const host = f.face ? cornerFaceGroup(f) : grp, D = (f.face ? 0 : c.d) + frontOff(c);
    if (f.face) grp.add(host);
    const { ds, framed } = frontStyle(c, f), fm = mat(ds.mat) || cm, ft = fm.thick, fk = frontKey(f), fmM = L3(fm, fk);
    const fw = f.x1 - f.x0, fh = f.z1 - f.z0, cx = f.x0 + fw / 2, cy = f.z0 + fh / 2;
    // Each front lives in its own group so it can swing on its hinge or slide out.
    const fg = new THREE.Group(), add = (o, ly = 'fronts') => { o.userData.layer = ly; fg.add(o); };
    fg.userData.coFront = c.id + ':' + fi;  // the cutout card cuts each front on its own
    doorMeshes(ds, framed, f, ft, fmM, L3(mat(ds.panelMat) || fm, fk), D, add);
    const pp0 = pullPlacement(c, f), pp = pp0 && !(typeof pullCovered === 'function' && pullCovered(c, f, pp0)) ? pp0 : null;
    if (pp) {
      const L = Math.max(pp.hw.lengthMM * MM, 1), pm = (R3 ? metal3 : flat3)(pullColor(c, pp.hw));
      const px = f.x0 + pp.x, py = f.z0 + pp.z, pz = D + ft + 0.55;
      if (!pp.hw.ccMM) add(box3(L, L, 0.9, pm, px, py, pz - 0.1, false), 'pulls');
      else add(box3(pp.vertical ? 0.45 : L, pp.vertical ? L : 0.45, 0.45, pm, px, py, pz, false), 'pulls');
    }
    if (hwOn && typeof hw3dFront === 'function') hw3dFront(c, p, f, ft, D, add, o => host.add(o));
    if (f.type === 'drawer' && f.face) host.add(fg);
    else if (f.type === 'drawer') {
      // The box as it is cut (drawerBoxAt in build.js): runner length, width and height, bottom let in its recess.
      const bx = typeof drawerBoxAt === 'function' && drawerBoxAt(c, p, f);
      if (bx) cutBox(bx, fg);
      else {
        const bl = blindCorner(c), fo = f.open && !bl, ox0 = fo ? f.open.x0 : f.n > 1 || bl ? f.x0 + 0.5 : t + 0.5, ox1 = fo ? f.open.x1 : f.n > 1 || bl ? f.x1 - 0.5 : W - t - 0.5, bd = Math.min(inD - 1, 21);
        trayBox(ox0 + 0.2, ox1 - 0.2, Math.max(f.z0, tk + t) + 0.5, Math.max(2.5, fh - 2.5), bd, D - ffThick(c) - bd, fg);
      }
      fg.userData.open = { kind: 'drawer', f };
      host.add(fg);
    } else if (f.type === 'door') {
      // An overlay hinge turns the door about its front hinge-side corner, so at 90° it stands in front of the
      // cabinet side instead of swinging out past it into the next door.
      // A bi-fold's second door turns about a point halfway through the other door's thickness at the inside corner, so
      // straightened it lines up with that door (cornerFoldPivot, 0.63.72).
      const fold = f.face && cornerFoldDoor(c, f), hx = fold ? cornerFoldPivot(f, ft) : f.hinge === 'R' ? f.x1 : f.x0, pz = D + (fold ? ft / 2 : ft), pivot = new THREE.Group();
      pivot.position.set(hx, 0, pz); fg.position.set(-hx, 0, -pz); pivot.add(fg);
      // A bi-fold's second door turns the other way from a plain door: it straightens out of the L (0.63.72).
      pivot.userData.open = { kind: 'door', sign: (f.hinge === 'R' ? 1 : -1) * (fold ? -1 : 1), f };
      pivot.userData.hwP = [hx, pz];   // hinge links (hw3d.js) turn about here with the door
      // A pocket door swings to 90°, steps in off the side into its slot, then slides back (pocket.js, pocketMove).
      const pko = pocketOf(c, f, pk3);
      if (pko) {
        // At 90° the door's outside face (and its pull) faces the cabinet side, so its back rides by the pocket panel.
        const back = Math.min(fw + 0.25, inD - 0.25), cl = 0.0625;
        Object.assign(pivot.userData.open, { kind: 'pocket', base: { x: hx, z: pz }, dx: (f.hinge === 'R' ? W - t - pk3.gap + cl + ft : t + pk3.gap - cl - ft) - hx, dz: -(ft + back) });
      }
      host.add(pivot);
      if (f.face) cornerPivots.push({ f, pivot });
    } else host.add(fg);
  });
  // A 90° corner's bi-fold (0.63.68): the second door hangs on the cabinet's door, so it rides with it and
  // straightens in line with it as the pair swings open (0.63.72).
  cornerPivots.forEach(({ f, pivot }) => {
    const g = cornerFoldOf(c, f, fronts), fp = g && cornerPivots.find(q => q.f === g);
    if (!fp) return;
    grp.updateMatrixWorld(true); pivot.attach(fp.pivot.parent); // its face group, so its own swing still starts at 0
    // 0.63.71 (Ayden: "only opens one door not both in one action"): both move at once, the fold riding the swing.
    fp.pivot.userData.open.lead = 1;
  });
  const ps = panelFor(c), pmM = L3(mat(ps.mat) || cm, 'finished'), pt = panelThick(c);
  const ph = ps.toFloor || c.cat === 'Wall' ? H : H - tk, py0 = H - ph, pdL = endDepth(c, 'L') + ps.frontOverhang, pdR = endDepth(c, 'R') + ps.frontOverhang;
  const pL = hasPanel(c, 'L'), pR = hasPanel(c, 'R');
  // Each panel piece, step by step up the end (a strip past a shallower neighbour, notched round a shelf).
  // 0.63.22: a one-piece panel in a framed door style shows its frame and field on the outside face.
  [['L', -pt / 2, pdL], ['R', W + pt / 2, pdR]].forEach(([sd, x, pd]) => (drawnPanels(() => panelPieces(c, sd)) || []).forEach(pc => pc.steps.forEach(q => {
    const h = q.z1 - q.z0, d = pd - q.d0; if (!(h > 0 && d > 0)) return;
    // 0.63.79: each piece knows its end, so a right-click on it can split that panel.
    const addP = o => { o.userData.endP = sd; grp.add(o); };
    if (pc.steps.length === 1 && endPanel3(addP, panelLook(c, d, h, ps.door, sd), sd, sd === 'L' ? 0 : W, q.z0, h, q.d0, d, pt, pmM)) return;
    addP(box3(pt, h, d, pmM, x, q.z0 + h / 2, q.d0 + d / 2));
  })));
  // Fillers to the wall, flush with the fronts, with a short return behind them.
  const flm = mat(fillerMat(c)) || cm, flM = L3(flm, 'finished'), fy0 = c.cat === 'Wall' ? 0 : tk, fo = frontOff(c);
  fillersOf(c).forEach(fl => {
    const x0 = fl.end === 'L' ? -fl.gap - (pL ? pt : 0) : W + (pR ? pt : 0), fh = H - fy0;
    grp.add(box3(fl.gap, fh, flm.thick, flM, x0 + fl.gap / 2, fy0 + fh / 2, D + fo + flm.thick / 2));
    grp.add(box3(Math.min(fl.gap, flm.thick), fh, 3, flM, fl.end === 'L' ? x0 + Math.min(fl.gap, flm.thick) / 2 : x0 + fl.gap - Math.min(fl.gap, flm.thick) / 2, fy0 + fh / 2, D + fo - 1.5));
  });
  if (hwOn && typeof hw3dCab === 'function') hw3dCab(c, grp);
  grp.traverse(o => { o.userData.cabId = c.id; });
  // Layers: drop the meshes of any kind that is turned off (untagged meshes are the box).
  const lay3 = opts.layers;
  if (lay3 && lay3.fasteners && typeof vFasteners3d === 'function') vFasteners3d(c, grp);
  if (lay3) { const off = []; grp.traverse(o => { if (o.isMesh && lay3[o.userData.layer || 'box'] === false) off.push(o); }); off.forEach(o => o.parent.remove(o)); }
  applyOpen(grp, openT[c.id] || 0);
  return grp;
}

// Flat text label that always faces the camera; h is its height in inches.
const spriteCache = {};
function textSprite(text, h, o = {}) {
  const key = text + '|' + (o.color || '') + '|' + (o.bg || '');
  let tex = spriteCache[key];
  if (!tex) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), fpx = 48;
    g.font = `600 ${fpx}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`;
    cv.width = Math.ceil(g.measureText(text).width + fpx * 0.6); cv.height = Math.ceil(fpx * 1.45);
    g.font = `600 ${fpx}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`;
    g.fillStyle = o.bg || 'rgba(255,255,255,0.88)';
    const r = cv.height / 2.6; g.beginPath(); g.moveTo(r, 0); g.arcTo(cv.width, 0, cv.width, cv.height, r); g.arcTo(cv.width, cv.height, 0, cv.height, r); g.arcTo(0, cv.height, 0, 0, r); g.arcTo(0, 0, cv.width, 0, r); g.fill();
    g.fillStyle = o.color || '#1c2326'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(text, cv.width / 2, cv.height / 2 + 2);
    tex = spriteCache[key] = new THREE.CanvasTexture(cv);
    if ('encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.userData = { aspect: cv.width / cv.height };
  }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: !o.onTop, transparent: true }));
  sp.scale.set(h * tex.userData.aspect, h, 1); sp.renderOrder = o.onTop ? 20 : 5; sp.userData.noBounds = true;
  return sp;
}
/* ---------- Door faces ---------- */
// 0.63.22: an end panel in a framed door style, drawn as that door turned to face out of the end (sd 'L' faces -x, 'R' +x).
// xIn = the panel's inside face, y0..y0+h up, z0..z0+d along the depth. Returns false for a slab (draw a plain box).
function endPanel3(add, look, sd, xIn, y0, h, z0, d, pt, M) {
  if (!look || !look.framed) return false;
  const g = new THREE.Group();
  doorMeshes(look.ds, true, { x0: 0, x1: d, z0: 0, z1: h }, pt, M, M, 0, o => g.add(o));
  g.rotation.y = sd === 'L' ? -Math.PI / 2 : Math.PI / 2;
  g.position.set(xIn, y0, sd === 'L' ? z0 : z0 + d);
  add(g); return true;
}
// Frame, panels and design grooves of one front, from the door designer's layout. z = D is the cabinet front.
function doorMeshes(ds, framed, f, ft, fmM, panelM, D, add) {
  const fw = f.x1 - f.x0, fh = f.z1 - f.z0, lay = doorLayout(ds, fw, fh, framed), X = x => f.x0 + x, Z = z => f.z0 + z;
  const box = (x0, z0, x1, z1, d, zc, m, edges) => add(box3(x1 - x0, z1 - z0, d, m, X((x0 + x1) / 2), Z((z0 + z1) / 2), zc, edges));
  const acr = panelAcross(ds, framed), pM = mm => acr ? grainAcross3(mm) : mm;
  if (!framed) {
    add(box3(fw, fh, ft, pM(fmM), f.x0 + fw / 2, f.z0 + fh / 2, D + ft / 2));
  } else {
    const routed = cncFramed(ds), one = onePieceFrame(ds), pd = routed ? Math.min(ds.pocketDepth, ft * 0.6) : ft * 0.5;
    if (one && !R3) {
      // One piece: outline of the whole door, frame at full thickness, fields recessed.
      const ol = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(fw, fh, ft)), edgeMat3()); ol.position.set(f.x0 + fw / 2, f.z0 + fh / 2, D + ft / 2); add(ol);
    }
    // Realistic: rails (wider than tall) run their grain across, like a real five-piece door.
    // 0.64.20: a shop-made HDM/MDF frame is one solid piece (onePieceFrame), so no joints show where stiles meet rails.
    if (one && lay.frame.length) add(frame3(lay, fw, fh, ft, fmM, f.x0, f.z0, D));
    // 0.64.45: a mitered bought door: each outside piece runs to the corner on a 45° line, rails with the grain across.
    else if (miterFrame(ds)) framePolys(ds, lay, fw, fh).forEach(p => add(piece3(p.pts, ft, fmM, p.kind === 'rail' || p.kind === 'midrail', f.x0, f.z0, D)));
    else lay.frame.forEach(m => box(m.x0, m.z0, m.x1, m.z1, ft, D + ft / 2, (m.kind === 'rail' || m.kind === 'midrail') ? grainAcross3(fmM) : fmM, !one));
    // 0.64.55: arched rails (Lewis 118): the shoulders between the rail and the arch, full thickness, grain across.
    const arches = archGeom(ds, lay, fh);
    arches.forEach(g => g.pieces.forEach(pts => add(piece3(pts, ft, fmM, true, f.x0, f.z0, D))));
    lay.fields.forEach(fl => {
      // 0.64.58: a dropped panel (Lewis P1 Dropped scoop) sits deep in the frame with a scoop falling to it from the frame.
      if (droppedPanel(ds, fl) && !routed) { const g = arches.find(a => a.fl === fl); return add(dropPanel3(g ? g.out : [[fl.x0, fl.z0], [fl.x1, fl.z0], [fl.x1, fl.z1], [fl.x0, fl.z1]], ft, pM(panelM), f.x0, f.z0, D)); }
      const w = fl.x1 - fl.x0, h = fl.z1 - fl.z0, r = Math.min(ds.raiseW, w / 2 - 0.5, h / 2 - 0.5);
      if (fl.pt === 'glass') { const g = box3(w, h, 0.15, glass3(), X((fl.x0 + fl.x1) / 2), Z((fl.z0 + fl.z1) / 2), D + ft * 0.4, false); add(g); g.userData.layer = 'glass'; return; }
      if (fl.pt === 'open') return;
      // 0.64.75: a bevelled inside edge (Shaker bevel) slopes from the frame's face down the pocket depth, bevelW in (a
      // two-piece: then straight down to the panel set in from the back).
      const bw = fl.pt !== 'glass' && ds.insideProfile === 'bevel' ? Math.min(+ds.bevelW || 0.25, w / 4, h / 4) : 0;
      if (bw > 0) add(bevel3(X(fl.x0), Z(fl.z0), X(fl.x1), Z(fl.z1), bw, D + ft, routed ? D + ft - pd : D + ft * 0.35 + 0.125, fmM));
      if (routed && fl.pt === 'insert') { const pt = ds.type === 'twopiece' ? Math.min(ft - 0.1, (mat(ds.panelMat) || {}).thick || 0.375) : 0.25; return box(fl.x0, fl.z0, fl.x1, fl.z1, pt, D + pt / 2 + (ds.type === 'twopiece' ? 0 : 0.125), panelM, true); }
      const back = routed ? ft - pd : 0.25, zc = routed ? D + back / 2 : D + ft * 0.35;
      box(fl.x0, fl.z0, fl.x1, fl.z1, back, zc, pM(routed ? fmM : panelM), !routed);
      if (fl.pt === 'raised' && r > 0.2) box(fl.x0 + r, fl.z0 + r, fl.x1 - r, fl.z1 - r, routed ? ft - 0.05 : ft * 0.75, routed ? D + (ft - 0.05) / 2 : D + ft * 0.4, pM(routed ? fmM : panelM), true);
    });
  }
  // Design grooves as thin dark strips on the field surface.
  if (ds.design !== 'none') {
    const surf = !framed ? D + ft : cncFramed(ds) ? D + (ds.panelType === 'raised' ? ft - 0.05 : ft - Math.min(ds.pocketDepth, ft * 0.6)) : D + ft * 0.35 + (ds.panelType === 'raised' ? ft * 0.375 : 0.125);
    // A bead line (Provincial bead, Bead line border) is one thin line around the face: drawn full width and darker to read.
    const bead = ds.design === 'provincial' || ds.design === 'beadline', gm = flat3('#1c1c1c', bead ? 0.6 : 0.45);
    lay.fields.filter(fl => !framed || (fl.pt !== 'glass' && fl.pt !== 'open')).forEach(fl => designLines(ds, fl).forEach(l => {
      const len = Math.hypot(l.x2 - l.x1, l.z2 - l.z1), g = box3(ds.design === 'xbrace' ? ds.grooveW : Math.max(0.08, ds.grooveW * (bead ? 0.9 : 0.45)), len + (bead ? Math.max(0.08, ds.grooveW * 0.9) : 0), ds.design === 'xbrace' ? 0.4 : 0.02, ds.design === 'xbrace' ? fmM : gm, X((l.x1 + l.x2) / 2), Z((l.z1 + l.z2) / 2), surf + (ds.design === 'xbrace' ? 0.2 : 0.012), ds.design === 'xbrace');
      g.rotation.z = Math.atan2(l.z2 - l.z1, l.x2 - l.x1) - Math.PI / 2; add(g);
    }));
  }
}
// 0.64.75: the four sloped faces of a bevelled inside edge around one opening (x0..x1 across, y0..y1 up, in 3D units):
// from the opening's edge at zTop (the frame's face) down to bw in at zBot (the panel). Texture runs like the frame's.
function bevel3(x0, y0, x1, y1, bw, zTop, zBot, m) {
  const o = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], i = [[x0 + bw, y0 + bw], [x1 - bw, y0 + bw], [x1 - bw, y1 - bw], [x0 + bw, y1 - bw]], pos = [], uv = [];
  const k = (m.userData && m.userData.texScale) || 24, v = (q, z) => { pos.push(q[0], q[1], z); uv.push(q[0] / k, q[1] / k); };
  for (let n = 0; n < 4; n++) { const a = o[n], b = o[(n + 1) % 4], c = i[(n + 1) % 4], d = i[n]; [a, b, c].forEach((q, j) => v(q, j < 2 ? zTop : zBot)); [a, c, d].forEach((q, j) => v(q, j === 0 ? zTop : zBot)); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  const me = new THREE.Mesh(g, m);
  if (!R3) me.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 20), edgeMat3()));
  return me;
}
// One flat piece of a door frame from its outline [[x, z], ...] (front-local inches), placed with its back on D. The grain runs
// up, or across for a rail. Eased edges in Realistic, like the one-piece frame.
function piece3(pts, ft, m, across, x0, z0, D) {
  const V = (x, y) => new THREE.Vector2(x, y), sh = new THREE.Shape(pts.map(([x, z]) => V(x, z)));
  const r = R3 && !BEVEL3.off && !m.transparent ? Math.min(0.05, ft / 6) : 0;
  const g = new THREE.ExtrudeGeometry(sh, r ? { depth: ft - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelOffset: -r, bevelSegments: 2, curveSegments: 1 } : { depth: ft, bevelEnabled: false, curveSegments: 1 });
  if (r) g.translate(0, 0, r);
  const k = (m.userData && m.userData.texScale) || 24, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) { const u = uv.getX(i) / k, v = uv.getY(i) / k; if (across) uv.setXY(i, v, u); else uv.setXY(i, u, v); }
  const me = new THREE.Mesh(g, m); me.position.set(x0, z0, D);
  if (!R3) { const ol = new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), edgeMat3()); me.add(ol); }
  return me;
}
/* 0.64.58 (Ayden 2026-11-30: "doors still dont have depth"): a dropped panel with a scoop, like Lewis's (P 1) Dropped scoop.
   out = the opening's outline (front-local inches, arched or square). A ring slopes from just under the frame face at the
   outline down to the flat of the panel, 5/8" in, which sits most of the frame's thickness below the face. */
const droppedPanel = (ds, fl) => !!ds && ds.type === 'fivepiece' && (fl.pt || ds.panelType) === 'flat' && /dropped/i.test(ds.vPanel || '');
function scoopInset(pts, w) {
  const P = pts.filter((p, i) => { const q = pts[(i + pts.length - 1) % pts.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3; }), n = P.length;
  const area = P.reduce((a, p, i) => { const q = P[(i + 1) % n]; return a + p[0] * q[1] - q[0] * p[1]; }, 0), sg = area > 0 ? 1 : -1;
  const nrm = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [-dz / l * sg, dx / l * sg]; };
  return { P, I: P.map((p, i) => { const a = nrm(P[(i + n - 1) % n], p), b = nrm(p, P[(i + 1) % n]); let x = a[0] + b[0], z = a[1] + b[1]; const l = Math.hypot(x, z) || 1; x /= l; z /= l; const c = Math.max(0.5, x * a[0] + z * a[1]); return [p[0] + x * w / c, p[1] + z * w / c]; }) };
}
function dropPanel3(out, ft, m, x0, z0, D) {
  const g = new THREE.Group(), w = 0.625, zTop = ft * 0.8, zFlat = ft * 0.25, { P, I } = scoopInset(out, w), n = P.length, k = (m.userData && m.userData.texScale) || 24;
  const pos = [], uv = [], v = (x, z, y) => { pos.push(x, z, y); uv.push(z / k, x / k); };
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = P[i], b = P[j], c = I[j], d = I[i]; v(a[0], a[1], zTop); v(b[0], b[1], zTop); v(c[0], c[1], zFlat); v(a[0], a[1], zTop); v(c[0], c[1], zFlat); v(d[0], d[1], zFlat); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.computeVertexNormals();
  const ring = new THREE.Mesh(rg, m); ring.material = m; if (ring.material.side !== THREE.DoubleSide) { ring.material = m.clone(); ring.material.side = THREE.DoubleSide; }
  g.add(ring);
  // 0.64.59 (Ayden 2026-11-30: "can see through the backside of all doors"): the panel is a solid board under the whole
  // opening, from the back of the door up to the flat, so an open door shows a real panel back (not one-sided faces).
  g.add(piece3(P, zFlat, m, false, 0, 0, 0));
  if (!R3) { const ol = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(I.map(([x, z]) => new THREE.Vector3(x, z, zFlat + 0.01))), edgeMat3()); g.add(ol); }
  g.position.set(x0, z0, D); return g;
}
// One-piece door frame: the whole face with a hole for each opening, eased on its outside and inside edges in Realistic.
// Front-local x right and z up, placed with its back on D. UVs in inches over the material's scale, grain running up.
function frame3(lay, fw, fh, ft, m, x0, z0, D) {
  const V = (x, y) => new THREE.Vector2(x, y), sh = new THREE.Shape([V(0, 0), V(fw, 0), V(fw, fh), V(0, fh)]);
  lay.fields.forEach(fl => sh.holes.push(new THREE.Path([V(fl.x0, fl.z0), V(fl.x0, fl.z1), V(fl.x1, fl.z1), V(fl.x1, fl.z0)])));
  const r = R3 && !BEVEL3.off && !m.transparent ? Math.min(0.07, ft / 5) : 0;
  const g = new THREE.ExtrudeGeometry(sh, r ? { depth: ft - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelOffset: -r, bevelSegments: 2, curveSegments: 1 } : { depth: ft, bevelEnabled: false, curveSegments: 1 });
  if (r) g.translate(0, 0, r);
  const k = (m.userData && m.userData.texScale) || 24, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / k, uv.getY(i) / k);
  const me = new THREE.Mesh(g, m); me.position.set(x0, z0, D);
  return me;
}
const glass3 = () => glass3.m || (glass3.m = new THREE.MeshStandardMaterial({ color: 0xbcd9e8, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.35, depthWrite: false }));

/* ---------- Opening doors and drawers ---------- */
const openT = {};     // cabinet id -> 0 (closed) .. 1 (open), animated
function applyOpen(root, t) {
  root.traverse(o => {
    const op = o.userData.open; if (!op) return;
    moveFront(o, t);
  });
}
// A bi-fold's second door straightens as the pair swings, late (cornerFoldShare, 0.63.72).
const stageT = (op, t) => op.lead ? cornerFoldShare(t) : t;
// Puts one door or drawer at open amount t (0 shut .. 1 open).
// dt (seconds, from the open animation) lets a front whose room changed glide to its new limit.
function moveFront(o, t, dt) {
  const op = o.userData.open;
  if (op.kind === 'pocket') { const m = pocketMove(o, t); o.rotation.y = op.sign * m.a; o.position.set(op.base.x + m.dx, 0, op.base.z + m.dz); }
  else if (op.kind === 'door') o.rotation.y = op.sign * (op.lead ? stageT(op, ease(t)) : ease(t)) * glideLimit(o, doorSwing(o), dt, 2.6);
  else o.position.z = ease(t) * glideLimit(o, drawerOut(o), dt, 40);
  if (typeof hwFollow === 'function') hwFollow(o);
}
// How far each front is shown able to open, by cabinet and front. When another front opens or closes beside an
// open one and its limit changes, it moves there at a door's or drawer's opening speed (radians or inches a second)
// instead of jumping (0.64.23, Ayden: the open door closed "very suddenly").
// A front starting to open from shut takes its limit straight away; each front moves once a frame in every viewer.
const shownLimit = {};
let limitGliding = false, limitFrame = 0;
function glideLimit(o, goal, dt, rate) {
  const f = o.userData.open.f, k = o.userData.cabId + ':' + (f ? (f.cell !== undefined ? f.cell : f.row) + ':' + f.idx + ':' + f.type : '');
  const s = shownLimit[k], t = openT[o.userData.cabId] || 0;
  if (!s || !(s.t > 0) || !(t > 0)) { shownLimit[k] = { v: goal, t, fr: limitFrame }; return goal; }
  // Drawn again (the room redraws when a cabinet opens): stay where it was shown and glide from there.
  if (dt === undefined) { if (s.v !== goal) requestAnimationFrame(animateOpen); return s.v; }
  if (s.fr === limitFrame) return s.v;
  const d = goal - s.v, step = dt * rate;
  s.v = Math.abs(d) <= step ? goal : s.v + Math.sign(d) * step; s.t = t; s.fr = limitFrame;
  if (s.v !== goal) limitGliding = true;
  return s.v;
}
// A door opens as far as it can before it hits something (see doorLimit).
// A joined room's cabinet (House, Walk) works out its moves in its own room.
function inRoomOf3(o, fn) { const id = o.userData.room, r = id && id !== S.roomId && typeof roomById === 'function' && typeof withRoom === 'function' && roomById(id); return r ? withRoom(r, fn) : fn(); }
function doorSwing(o) { return inRoomOf3(o, () => { const c = cab(o.userData.cabId), f = o.userData.open.f; return c && f ? doorLimit(c, f) : 1.75; }); }
// A drawer slides out as far as it can; drawers go before doors, then bigger fronts first (see openSolve).
function drawerOut(o) { return inRoomOf3(o, () => { const c = cab(o.userData.cabId), f = o.userData.open.f; return c ? (f ? frontTravel(c, f) : drawerTravel(c)) : 0; }); }
let openAnim = 0;
function animateOpen() {
  if (openAnim) return;
  let last = performance.now();
  const step = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; let moving = false;
    const ids = new Set([...Object.keys(openT), ...Object.keys(ui.open)]);
    ids.forEach(id => {
      const goal = ui.open[id] ? 1 : 0, cur = openT[id] || 0;
      if (Math.abs(goal - cur) < 1e-3) { openT[id] = goal; return; }
      // A pocket door has two moves (swing, then slide in), so its cabinet takes twice as long.
      const c = cab(id), dur = c && (c.pocket === 'on' || c.made === 'pocketdoors') ? 1.1 : 0.45;
      openT[id] = cur + Math.sign(goal - cur) * Math.min(Math.abs(goal - cur), dt / dur); moving = true;
    });
    limitGliding = false; limitFrame++;
    viewers.forEach(v => { if (!v.ok) return; v.root.traverse(o => { if (o.userData.open && o.userData.cabId) moveFront(o, openT[o.userData.cabId] || 0, dt); }); v.requestRender(); });
    openAnim = moving || limitGliding ? requestAnimationFrame(step) : 0;
  };
  openAnim = requestAnimationFrame(step);
}
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
class Viewer3D {
  constructor(host, onPick) {
    this.host = host; this.onPick = onPick; this.ok = false;
    if (!has3D()) { host.innerHTML = '<div class="v3msg">The 3D engine did not load.</div>'; return; }
    try { this.renderer = new THREE.WebGLRenderer({ antialias: true }); }
    catch (e) { host.innerHTML = '<div class="v3msg">This browser could not start 3D (WebGL is off or unavailable).</div>'; return; }
    this.ok = true;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    if ('outputEncoding' in this.renderer && THREE.sRGBEncoding) this.renderer.outputEncoding = THREE.sRGBEncoding;
    host.appendChild(this.renderer.domElement);
    // 0.64.125 (Ayden 2026-12-01: "every time i go into 3d its a grey screen even when i hit fit"): when the browser drops
    // the 3D's graphics memory (too many 3D pictures at once, e.g. after printing), ask for it back and draw the room
    // again once it returns, instead of staying grey until the page is reloaded.
    this.renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.lost = false; this.realSets = null;
      if (typeof roomViewer !== 'undefined' && this === roomViewer && typeof buildRoom3D === 'function') { try { buildRoom3D(); } catch (_) {} }
      this.requestRender();
    });
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8a8577, 0.85); this.scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 0.55); sun.position.set(-120, 260, 180); this.scene.add(sun); this.scene.add(sun.target);
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.3; sun.shadow.radius = 5;
    const fill = this.fill = new THREE.DirectionalLight(0xffffff, 0.25); fill.position.set(200, 120, -150); this.scene.add(fill); this.scene.add(fill.target);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.persp = new THREE.PerspectiveCamera(40, 1, 1, 20000);
    this.ortho = new THREE.OrthographicCamera(-100, 100, 100, -100, -20000, 20000);
    this.cam = this.persp;
    this.controls = new THREE.OrbitControls(this.cam, this.renderer.domElement);
    this.controls.screenSpacePanning = true;
    this.controls.addEventListener('change', () => this.requestRender());
    // Phones: when every finger is off the screen, the controls forget any finger whose lift was lost.
    if (typeof onAllFingersUp === 'function') onAllFingersUp(() => { if (this.controls.resetPointers) this.controls.resetPointers(); });
    this.persp.position.set(-150, 160, 250); this.controls.target.set(70, 30, 40); this.controls.update();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
    // A tap picks; a two-finger pinch or turn on a tablet never does (it used to drop the picked cabinet).
    const el = this.renderer.domElement, downs = new Map(); let multi = false;
    el.addEventListener('pointerdown', e => { downs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (downs.size > 1) multi = true; });
    el.addEventListener('pointercancel', e => { downs.delete(e.pointerId); if (!downs.size) multi = false; });
    el.addEventListener('pointerup', e => {
      const down = downs.get(e.pointerId), wasMulti = multi; downs.delete(e.pointerId); if (!downs.size) multi = false;
      if (this.walk || !down || wasMulti || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4 || e.button !== 0) return;
      // 0.63.80: a countertop in front of everything else picks the top (not the cabinet under it).
      const ht = this.hitTop && this === (typeof roomViewer !== 'undefined' && roomViewer) ? this.hitTop(e.clientX, e.clientY) : null;
      const id = ht ? 'top:' + ht.key : this.pick(e.clientX, e.clientY); if (this.onPick) this.onPick(id);
    });
    if (typeof onAllFingersUp === 'function') onAllFingersUp(() => { downs.clear(); multi = false; });
    host.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target !== el || this.walk) return;
      if (typeof partDrag3d === 'function') partDrag3d(this, e);
    }, true);
    el.addEventListener('dblclick', e => { if (this.walk) return; const id = this.pick(e.clientX, e.clientY); if (id && this.onDouble) this.onDouble(id); else if (id && this.onPick) { this.onPick(id); view3dPreset(this, 'sel'); } });
    this.resize();
  }
  // Moves the drawing into another box (the cabinet editor draws its box again when it reopens).
  moveTo(host) {
    if (!this.ok || this.host === host) return;
    this.ro.disconnect(); this.host = host; host.appendChild(this.renderer.domElement); this.ro.observe(host); this.resize();
  }
  setBackground(css) { if (this.ok) { this.scene.background = new THREE.Color(css); this.requestRender(); } }
  resize() {
    if (!this.ok) return;
    const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.persp.aspect = w / h; this.persp.updateProjectionMatrix();
    const fh = this.orthoH || 200; this.ortho.left = -fh * w / h / 2; this.ortho.right = fh * w / h / 2; this.ortho.top = fh / 2; this.ortho.bottom = -fh / 2; this.ortho.updateProjectionMatrix();
    this.requestRender();
  }
  requestRender() { if (!this.ok || this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); }); }
  draw() { if (this.walk && typeof walkHwCull === 'function') { walkHwCull(this); if (typeof walkRes === 'function') walkRes(this); } if (typeof seeRooms3 === 'function') seeRooms3(this); if (this.beforeDraw) this.beforeDraw(); this.renderer.render(this.scene, this.cam); if (this.real && typeof realAO === 'function') realAO(this); }
  // Realistic look: tone mapping, soft shadows from one sun and reflections from a soft studio around the room.
  setReal(on) {
    if (!this.ok || this.real === on) return;
    this.real = on; const r = this.renderer;
    const tc = THREE.ShaderChunk;
    // Wood grain bumps (0.64.131): a face seen exactly edge on has no slope to work with, and three.js then divides by
    // zero (a black speck); it keeps the plain face there instead.
    if (tc && tc.bumpmap_pars_fragment && !/nb, nb/.test(tc.bumpmap_pars_fragment)) tc.bumpmap_pars_fragment = tc.bumpmap_pars_fragment.replace('return normalize( abs( fDet ) * surf_norm - vGrad );', 'vec3 nb = abs( fDet ) * surf_norm - vGrad; return dot( nb, nb ) > 1e-20 ? normalize( nb ) : surf_norm;');
    r.shadowMap.enabled = on; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = on ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; r.toneMappingExposure = on ? 0.95 : 1;
    this.scene.environment = on ? this.studio() : null;
    this.hemi.intensity = on ? 0.55 : 0.85; this.sun.intensity = on ? 1.9 : 0.55;
    // Realistic: warm light from above, a cool sky fill and a warm floor bounce, like a room with daylight and bulbs.
    this.sun.color.set(on ? 0xfff1df : 0xffffff); this.hemi.color.set(on ? 0xeef2ff : 0xffffff); this.hemi.groundColor.set(on ? 0xb39b7e : 0x8a8577); this.sun.castShadow = on; this.fill.intensity = on ? 0.2 : 0.25;
    if (!on) { this.fill.position.set(200, 120, -150); this.fill.color.set(0xffffff); this.sun.position.set(-120, 260, 180); this.sun.target.position.set(0, 0, 0); }
    // Materials shared with the plain look have to recompile for the shadow and tone settings.
    [plain3, metal3, matCache3].forEach(c => Object.values(c).forEach(m => { if (m && m.isMaterial) m.needsUpdate = true; }));
  }
  studio() {
    if (this.env) return this.env;
    const pm = new THREE.PMREMGenerator(this.renderer), sc = new THREE.Scene();
    const room = new THREE.Mesh(new THREE.BoxGeometry(100, 60, 100), new THREE.MeshBasicMaterial({ color: 0x4a4844, side: THREE.BackSide })); room.position.y = 20; sc.add(room);
    // Soft boxes: a big one overhead and two dimmer ones at the sides.
    const lamp = (w, h, x, y, z, rx, ry, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); sc.add(m); };
    lamp(40, 30, 0, 48, 0, Math.PI / 2, 0, 1.6); lamp(20, 50, -45, 25, 10, 0, Math.PI / 2, 0.9); lamp(20, 50, 45, 25, -10, 0, Math.PI / 2, 0.5);
    this.env = pm.fromScene(sc, 0.04).texture; pm.dispose();
    return this.env;
  }
  // Point the sun's shadow at the whole room.
  fitShadow() {
    const b = this.bounds(), c = b.getCenter(new THREE.Vector3()), R = Math.max(60, b.getSize(new THREE.Vector3()).length() / 2), s = this.sun.shadow.camera;
    // Realistic: the sun's place and every light level come from the time of day (realLight in real3d.js).
    if (typeof realLight === 'function') realLight(this);
    const dir = this.sunDir || new THREE.Vector3(-0.3, 1.9, 0.6).normalize();
    this.sun.target.position.copy(c); this.sun.position.copy(c).add(dir.clone().multiplyScalar(R * 2));
    s.left = -R; s.right = R; s.top = R; s.bottom = -R; s.near = 1; s.far = R * 4; s.updateProjectionMatrix();
    // Walk draws the shadows only when something changes (0.64.7); a new room or a new sun is a change.
    this.renderer.shadowMap.needsUpdate = true;
  }
  clear() {
    this.root.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    while (this.root.children.length) this.root.remove(this.root.children[0]);
  }
  setMode(mode) {
    if (!this.ok) return;
    const next = mode === 'ortho' ? this.ortho : this.persp; if (next === this.cam) return;
    next.position.copy(this.cam.position); next.quaternion.copy(this.cam.quaternion);
    this.cam = next; this.controls.object = next; this.controls.update(); this.fit();
  }
  bounds() {
    const b = new THREE.Box3();
    this.root.children.forEach(o => { if (!o.userData.noBounds && !o.isSprite) b.expandByObject(o); }); return b.isEmpty() ? new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(100, 90, 100)) : b; }
  look(dir, keepDistance) {
    if (!this.ok) return;
    if (this.walk && typeof walkStop === 'function') walkStop();
    const b = this.bounds(), c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2;
    const d = new THREE.Vector3(dir.x, dir.y, dir.z).normalize();
    // In a tall, narrow view the side to side angle is the smaller one, so fit to whichever is smaller.
    const asp = Math.min(1, this.persp.aspect || 1), half = Math.atan(Math.tan((this.persp.fov * Math.PI / 180) / 2) * asp);
    const dist = keepDistance ? this.cam.position.distanceTo(this.controls.target) : r / Math.sin(half) * 1.1;
    this.controls.target.copy(c);
    this.cam.position.copy(c).add(d.multiplyScalar(dist));
    this.orthoH = r * 1.6 / asp; this.ortho.zoom = 1; this.resize();
    this.cam.lookAt(c); this.controls.update(); this.requestRender();
  }
  // Frame one box from direction dir.
  lookBox(box, dir) {
    const c = box.getCenter(new THREE.Vector3()), r = Math.max(1.5, box.getSize(new THREE.Vector3()).length() / 2); // 1.5 so a dollhouse cabinet fills the view
    const d = new THREE.Vector3(dir.x, dir.y, dir.z).normalize();
    this.controls.target.copy(c);
    this.cam.position.copy(c).add(d.multiplyScalar(r / Math.sin((this.persp.fov * Math.PI / 180) / 2) * 1.7));
    this.orthoH = r * 2.4; this.ortho.zoom = 1; this.resize();
    this.cam.lookAt(c); this.controls.update(); this.requestRender();
  }
  // The camera as plain numbers, for saved views.
  getView() {
    const P = v => [v.x, v.y, v.z].map(n => Math.round(n * 100) / 100);
    return { mode: this.cam === this.ortho ? 'ortho' : 'persp', pos: P(this.cam.position), target: P(this.controls.target), zoom: this.ortho.zoom, orthoH: this.orthoH || 200 };
  }
  setView(v) {
    if (!this.ok || !v) return;
    if (this.walk && typeof walkStop === 'function') walkStop();
    const next = v.mode === 'ortho' ? this.ortho : this.persp;
    this.cam = next; this.controls.object = next;
    this.orthoH = v.orthoH || 200; this.ortho.zoom = v.zoom || 1; this.resize();
    this.controls.target.set(...v.target); next.position.set(...v.pos);
    next.lookAt(this.controls.target); next.updateProjectionMatrix(); this.controls.update(); this.requestRender();
  }
  fit() { const d = this.cam.position.clone().sub(this.controls.target); this.look(d.lengthSq() ? d : { x: 1, y: 1, z: 1 }); }
  pick(cx, cy) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(v, this.cam);
    const hit = rc.intersectObjects(this.root.children, true).find(h => h.object.isMesh && (h.object.userData.cabId || h.object.userData.shapeId || h.object.userData.fixtId) && !(h.object.userData.room && h.object.userData.room !== S.roomId));
    return hit ? hit.object.userData.cabId || hit.object.userData.shapeId || hit.object.userData.fixtId : null;
  }
  // 0.63.79: what part of a cabinet is under the cursor: { id, fi } on a front (its index in computeFronts), { id, end }
  // on an end panel, or { id } elsewhere. null when nothing is there.
  pickPart(cx, cy) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(v, this.cam);
    const hit = rc.intersectObjects(this.root.children, true).find(h => h.object.isMesh && (h.object.userData.cabId || h.object.userData.shapeId) && !(h.object.userData.room && h.object.userData.room !== S.roomId));
    if (!hit) return null;
    const id = hit.object.userData.cabId || hit.object.userData.shapeId;
    for (let o = hit.object; o; o = o.parent) {
      if (o.userData.endP) return { id, end: o.userData.endP };
      if (o.userData.coFront) { const [cid, fi] = String(o.userData.coFront).split(':'); if (cid === id) return { id, fi: +fi }; }
    }
    return { id };
  }
  // 0.63.12: the countertop piece nearest under the cursor (nothing in front of it): { key, part, p } with p the plan
  // point hit; part only when a backsplash, side splash or waterfall was hit. null when something else is in front.
  hitTop(cx, cy) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(v, this.cam);
    const hit = rc.intersectObjects(this.root.children, true).find(h => h.object.isMesh && h.object.visible && !h.object.userData.noBounds && !(h.object.material && h.object.material.transparent && h.object.material.opacity < 0.5));
    if (!hit || !hit.object.userData.ctKey || (hit.object.userData.room && hit.object.userData.room !== S.roomId)) return null;
    return { key: hit.object.userData.ctKey, part: hit.object.userData.ctPart || '', p: { x: hit.point.x, y: hit.point.z } };
  }
  // Floor point under the cursor, as a plan point.
  floorPoint(cx, cy) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(v, this.cam);
    const pt = new THREE.Vector3();
    return rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pt) ? { x: pt.x, y: pt.z } : null;
  }
}
const viewers = [];

/* ---------- Room scene ---------- */
let roomViewer = null;
function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#eeeeee'; }
function buildRoom3D() {
  const v = roomViewer; if (!v || !v.ok) return;
  R3 = !!ui.render3d && !ui.hidden3d;
  try { buildRoomScene(v); } finally { R3 = false; }
  if (ui.hidden3d) hiddenLine3d(v);
}
// Hidden line look (like Mozaik's): no colors, textures or shading, white faces with crisp black edges, and lines
// behind a face are hidden. Applied over the built room, so it never changes what is built.
const HL = {};
function hiddenLine3d(v) {
  if (!HL.line) {
    HL.line = new THREE.LineBasicMaterial({ color: 0x1a1a1a });
    HL.glass = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.15, depthWrite: false });
    HL.face = {};
  }
  v.setReal(false); v.setBackground('#ffffff');
  const face = side => HL.face[side] || (HL.face[side] = new THREE.MeshBasicMaterial({ color: 0xffffff, side, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  const meshes = [];
  v.root.traverse(o => { if (o.userData.hw) o.visible = false; else if (o.isMesh && !o.isSprite) meshes.push(o); else if ((o.isLineSegments || o.isLine) && !o.userData.keepLine) o.material = HL.line; });
  meshes.forEach(o => {
    const m0 = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m0 || m0.visible === false || m0.colorWrite === false) return;
    if (m0.transparent && m0.opacity < 0.95) { o.material = HL.glass; return; }
    o.material = face(m0.side);
    // Meshes drawn without outlines (models, round parts) get them here; 30° keeps curved faces from going solid black.
    if (!o.children.some(c => c.isLineSegments) && o.geometry && o.geometry.attributes.position && o.geometry.attributes.position.count < 60000) {
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 30), HL.line); e.userData.hlEdge = true; o.add(e);
    }
  });
  v.requestRender();
}
function realWall3(op = 1) {
  const k = op >= 0.98 ? 1 : Math.round(op * 50) / 50, c = realWall3.c || (realWall3.c = {});
  return c[k] || (c[k] = new THREE.MeshStandardMaterial({ color: 0xeceae5, roughness: 0.95, envMapIntensity: 0.3, transparent: k < 1, opacity: k, depthWrite: k >= 1 }));
}
// The ceiling faces away from the sun; in a real room it is lit by light bouncing off the floor and counters.
function realCeil3() { return realCeil3.m || (realCeil3.m = new THREE.MeshStandardMaterial({ color: 0xf2f0ec, emissive: 0x5a5854, roughness: 0.95, envMapIntensity: 0.3 })); }
// What the 3D room shows. Each is on unless turned off in the Layers menu (the ceiling only shows from below).
const LAYERS3D = [['walls', 'Walls'], ['ceiling', 'Ceiling'], ['floor', 'Floor'], ['box', 'Cabinet boxes'], ['fronts', 'Doors and drawer fronts'], ['drawerBox', 'Drawer boxes'], ['pulls', 'Pulls'], ['hardware', 'Hinges, pull screws and shelf holes'], ['tops', 'Countertops'], ['molding', 'Molding'], ['shapes', 'Shapes, appliances and fixtures'], ['lights', 'Lights'], ['labels', 'Labels and sizes'], ['glass', 'Glass (3D and elevation)'], ['fasteners', 'Joint fasteners']];
// Fasteners start hidden; everything else starts shown.
const layers3d = () => ({ ...Object.fromEntries(LAYERS3D.map(([k]) => [k, k !== 'fasteners'])), ...(ui.layers || {}) });
function realFloor3() {
  if (realFloor3.m) return realFloor3.m;
  const t = new THREE.CanvasTexture(floorCanvas()); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if ('encoding' in t && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
  return (realFloor3.m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, envMapIntensity: 0.4 }));
}
function buildRoomScene(v) {
  v.setReal(R3);
  v.setBackground(R3 ? '#e4e1db' : cssVar('--paper'));
  v.clear(); v.beforeDraw = null;
  if (typeof WALK === 'object') WALK.autoN = 0;
  // 0.63.53: in Walk (and with House on) every room joined to this one through its doorways is drawn round it
  // (house.js); each room in its own group at its place, and one floor under them all.
  // 0.64.119: a walk file leaves out the rooms seen through See through doorways (it steps into them instead).
  const H = typeof houseOf === 'function' && houseOn() && !v.oneRoom ? houseOf(houseFrame()).filter(h => !(h.see && typeof WX === 'object' && WX.busy)) : null;
  if (H && H.length > 1) {
    houseBuild3(v, H, () => roomScene3(v, { house: true }));
    if (layers3d().floor) withRoom(H[0].r, () => floor3(v, houseWallPts(H.filter(h => !h.see)), houseLow(H), R3 && typeof landOf === 'function' && landOf() !== 'plain' ? 8 : undefined));
    v.houseBuilt = true;
    if (R3 && typeof houseLand3 === 'function') houseLand3(v);
  } else {
    if (typeof HOUSE3 === 'object') { HOUSE3.M = { [S.roomId]: M2_ID }; HOUSE3.list = null; }
    v.houseBuilt = false;
    roomScene3(v, {});
  }
  wallCut3(v);
  // 0.64.128 (Ayden 2026-12-01: "we can see rooms through each other"): rebuilt in the middle of a walk (a setting, a
  // door, the lights), each joined room is cut back to its doorway again right away, not only once you move.
  if (v.walk && typeof WALK === 'object' && WALK.on && WALK.v === v && typeof walkRooms === 'function') { try { walkRooms(v); if (typeof walkSolids === 'function') walkSolids(v); } catch (_) {} }
  if (!v.fitted && !v.walk) { v.fitted = true; v.look(roomViewDir(0.75)); }
  if (R3) {
    // 0.64.25: hardware (hinges, guides, shelf holes) casts no shadow: too small to see, and every shadow redraw drew it.
    v.root.traverse(o => { if (o.isMesh && !o.material.transparent && !o.receiveShadow && o.userData.layer !== 'lights' && !o.userData.hw) { o.castShadow = true; o.receiveShadow = true; } });
    // Walls and the ceiling cast shadows too, so daylight only gets in through windows, doorways and open sides.
    v.fitShadow();
  }
  v.requestRender();
}
// Floor under the room (pts: its wall ends), well past the walls, so open sides and wide views never run off its edge.
// 0.64.125: with an outside (landscape) the floor stops just past the walls (pad), so windows look out on the yard,
// not on floor running on outside.
function floor3(v, pts, y = 0, padTo) {
  if (!pts.length) return;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const pad = padTo != null ? padTo : Math.max(120, 0.6 * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)));
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
  const fg = new THREE.PlaneGeometry(x1 - x0, y1 - y0);
  const fpk = texPickOf('floor');
  if (R3 && !fpk) { const uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0) / 96, uv.getY(i) * (y1 - y0) / 96); }
  const fl = new THREE.Mesh(fg, floorLook3(R3 ? realFloor3() : flat3(cssVar('--floor3d')), fg, x1 - x0, y1 - y0));
  fl.rotation.x = -Math.PI / 2; fl.position.set((x0 + x1) / 2, y - 0.02, (y0 + y1) / 2); fl.userData.noBounds = true; fl.receiveShadow = true; v.root.add(fl);
}
// The room side of a wall with no cabinets on it: a line straight out from the middle of the wall crosses the room's
// other walls an odd number of times on the inside (so L and U shaped rooms come out right); when both sides or neither
// do (an open room), the side facing the middle of the room.
function wallInSide3(w, g, mx, my, mid) {
  const cross = sg => S.walls.reduce((n, o) => {
    if (o === w || o.hidden) return n;
    const ex = o.x2 - o.x1, ey = o.y2 - o.y1, dx = g.n.x * sg, dy = g.n.y * sg, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) return n;
    const ox = o.x1 - mx, oy = o.y1 - my, t = (ox * ey - oy * ex) / den, u = (ox * dy - oy * dx) / den;
    return t > 1 && u >= 0 && u < 1 ? n + 1 : n;
  }, 0) % 2;
  const a = cross(1), b = cross(-1);
  if (a !== b) return a ? 1 : -1;
  return (mid.x - mx) * g.n.x + (mid.y - my) * g.n.y >= 0 ? 1 : -1;
}
// 0.64.109 (Ayden 2026-12-01: "have the camera autohide walls when it looks through them so i can still easily edit
// fully drawn rooms"): every wall (with its windows, doors, stone and caps) whose room side faces away from the camera
// hides, live as the view turns, in every joined room too (each tested in its own room's frame). Cabinets stay. In the
// Realistic look a hidden wall still casts its shadow (it only stops drawing), so the room's light doesn't jump as you
// orbit. Walk always shows every wall.
const WALL_GHOST = {};
function wallGhost3(side) { return WALL_GHOST[side] || (WALL_GHOST[side] = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, colorWrite: false, depthWrite: false, side })); }
function wallCut3(v) {
  const list = []; v.root.traverse(o => { if (o.userData.cut) list.push(o); });
  if (!list.length) return;
  const ghost = v === roomViewer, cp = new THREE.Vector3();
  const hide = (o, h) => {
    if (!!o.userData.hid === h) return; o.userData.hid = h;
    if (!ghost) { o.visible = !h; return; }
    o.traverse(m => {
      // Edge lines and labels just hide; meshes keep casting their shadow.
      if (!m.isMesh) { if (m.isLine || m.isPoints || m.isSprite) { if (h) { m.userData.vis0 = m.visible; m.visible = false; } else if (m.userData.vis0 != null) { m.visible = m.userData.vis0; m.userData.vis0 = null; } } return; }
      if (h) { const m0 = Array.isArray(m.material) ? m.material[0] : m.material; m.userData.mat0 = m.material; m.material = wallGhost3(m0 && m0.side != null ? m0.side : THREE.FrontSide); }
      else if (m.userData.mat0) { m.material = m.userData.mat0; m.userData.mat0 = null; }
    });
  };
  v.beforeDraw = () => {
    v.cam.getWorldPosition(cp);
    list.forEach(o => {
      if (v.walk || !o.parent) return hide(o, false);
      const c = o.userData.cut, p = o.parent.worldToLocal(cp.clone());
      // 0.64.125: a ceiling step's drop hides while you look down into the room from over it.
      if (c.drop != null) return hide(o, p.y > c.drop + 2);
      hide(o, (p.x - c.x) * c.nx + (p.z - c.z) * c.nz <= -2);
    });
  };
}
// One room's walls, cabinets, tops, molding, appliances and lights into v.root. o.house: one room of several (no
// floor of its own).
function roomScene3(v, o) {
  // Layers turn whole kinds of things off; walls also have an opacity from the Layers menu.
  const L = layers3d(), op = Math.max(0, Math.min(1, ui.wallOp ?? 1)), wallMode = !L.walls || op <= 0.02 ? 'hidden' : op < 0.98 ? 'faded' : 'solid';
  const pts = []; S.walls.forEach(w => pts.push([w.x1, w.y1], [w.x2, w.y2]));
  const mid = pts.length ? { x: pts.reduce((a, p) => a + p[0], 0) / pts.length, y: pts.reduce((a, p) => a + p[1], 0) / pts.length } : { x: 0, y: 0 };
  // Cutaway (Layers › Hide walls in front of the camera, on unless turned off): walls between the camera and the room
  // hide as you orbit, so you see in without lowering the opacity. 0.64.109: joined rooms too (wallCut3).
  const cutaway = !!ui.cutaway && wallMode !== 'hidden';
  // 0.64.123 (Ayden 2026-12-01: "dorrways and windows dont get hidden like walls in preview drawings"): each wall's
  // cut, so its doorways and windows (fixt3d) hide with it.
  v.wallCuts = {};
  S.walls.forEach(w => {
    // An island line (a see-through wall from Mozaik) only places cabinets; there's no wall to draw.
    if (wallMode === 'hidden') return;
    const g = wg(w), mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2;
    // 0.64.123: a hidden wall (one only holding a doorway in an open side) still hides its doorway with the cutaway.
    if (w.hidden) { if (cutaway) { const inw = w.viewSide ? elevSide(w) : wallInSide3(w, g, mx, my, mid); v.wallCuts[w.id] = { x: mx, z: my, nx: g.n.x * inw, nz: g.n.y * inw, ux: g.u.x, uz: g.u.y, half: g.L / 2 + (w.thick || 4) }; } return; }
    const grp = new THREE.Group();
    grp.position.set(mx, 0, my);
    grp.rotation.y = Math.atan2(-g.u.y, g.u.x);
    const wm = wallLook3(op, R3 ? realWall3(op) : flat3(cssVar('--wall3d'), op));
    fixtWall3(w, g, wm, wallMode !== 'faded').forEach(m => grp.add(m));
    // The room side of a wall is the side its cabinets are on (elevSide), else the side facing the middle of the room.
    const hasCabs = S.cabinets.some(c => c.wall === w.id), inward = hasCabs || w.viewSide ? elevSide(w) : wallInSide3(w, g, mx, my, mid);
    const cut = { x: mx, z: my, nx: g.n.x * inward, nz: g.n.y * inward, ux: g.u.x, uz: g.u.y, half: g.L / 2 + (w.thick || 4) };
    grp.userData.wall = true; if (cutaway) { grp.userData.cut = cut; v.wallCuts[w.id] = cut; }
    v.root.add(grp);
    // 0.63.4: stone or panels on the room side of the wall, with real depth (walldetail.js). Not on faded walls.
    if (wallMode === 'solid' && typeof wdMeshes3 === 'function') { const dg = wdMeshes3(w, inward); if (dg) { dg.userData.wall = true; if (cutaway) dg.userData.cut = cut; v.root.add(dg); } }
    // 0.64.43: Wave Wall art hung on the wall (wwart.js), every slat and rail at its real depth.
    if (typeof wwaMeshes3 === 'function') { const ag = wwaMeshes3(w, inward); if (ag) { if (cutaway) ag.userData.cut = cut; v.root.add(ag); } }
    capsOf(w).forEach(cp => {
      const cg = wallGroup(w, cp.side, cp.side === 1 ? cp.a0 : cp.a1);
      cg.add(box3(cp.t, cp.height, cp.len, wm, cp.t / 2, cp.height / 2, cp.len / 2, wallMode !== 'faded'));
      cg.userData.wall = true; if (cutaway) cg.userData.cut = cut;
      v.root.add(cg);
    });
  });
  // 0.64.1: in Walk (and the walk file) the room's open sides get walls, look only (walk3d.js walkAutoWalls).
  if (wallMode !== 'hidden' && typeof walkAutoWalls === 'function' && walkWallsOn())
    WALK.autoN = (WALK.autoN || 0) + walkAutoWalls(v, wallLook3(op, R3 ? realWall3(op) : flat3(cssVar('--wall3d'), op)), L.ceiling ? ceilLook3(R3 ? realCeil3() : flat3(cssVar('--wall3d'))) : null);
  // floor and a ceiling at the tallest wall. The ceiling faces down, so it shows from inside the room and never blocks a view from above.
  if (pts.length && L.ceiling && S.walls.length) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), hgt = Math.max(...S.walls.map(w => w.height || 96));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const vc = typeof vCeiling3d === 'function' ? vCeiling3d(v, ceilLook3(R3 ? realCeil3() : flat3(cssVar('--wall3d')))) : null;
    if (vc) { if (cutaway) vc.traverse(o => { if (o.userData.ceilDrop != null) o.userData.cut = { drop: o.userData.ceilDrop }; }); v.root.add(vc); }
    else { const cl = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), ceilLook3(R3 ? realCeil3() : flat3(cssVar('--wall3d'))));
      cl.rotation.x = Math.PI / 2; cl.position.set((x0 + x1) / 2, hgt, (y0 + y1) / 2); cl.userData.noBounds = true; cl.userData.wall = true; v.root.add(cl); }
  }
  // 0.63.48: with a landscape outside (Room tab › Outside, landscape.js) the floor stops at the walls and the ground takes over.
  const landOn = R3 && pts.length && typeof landOf === 'function' && landOf() !== 'plain';
  const loop = landOn && typeof roomLoop === 'function' ? roomLoop() : null;
  // 0.64.125: in a house the outside is added once, round the whole house (house.js houseLand3).
  if (landOn && !o.house) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), t = Math.max(4, ...S.walls.map(w => +w.thick || 4));
    landAdd(v, { x0: Math.min(...xs) - t, x1: Math.max(...xs) + t, y0: Math.min(...ys) - t, y1: Math.max(...ys) + t });
  }
  // 0.64.107: a room with an opening for stairs from below has it cut out of its floor.
  if (pts.length && L.floor && !o.house) { if (typeof stairHoles === 'function' && stairHoles('stairhole').length) stairPadFloor3(v, pts); else floor3(v, pts, 0, landOn ? 8 : undefined); }
  const selId = ui.sel && ui.sel.type === 'cab' ? ui.sel.id : null, selCol = cssVar('--sel'), dropCol = cssVar('--drop');
  // Labels grow with the room so they stay readable when the whole room is in view.
  const ext = pts.length ? Math.hypot(Math.max(...pts.map(p => p[0])) - Math.min(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]))) : 120;
  const k = Math.max(1, Math.min(2.4, ext / 70));
  S.cabinets.forEach(c => {
    const w = wall(c.wall); if (!w) return;
    const grp = wallGroup(w, c.side, c.side === 1 ? c.off : c.off + c.w, c.outset || 0);
    const hot = ui.dropCab === c.id ? dropCol : selId === c.id ? selCol : null;
    const m = cabinetMeshes(c, hot ? { sel: hot, layers: L } : { layers: L }); m.position.y = c.elev; grp.add(m);
    // 0.64.25: hardware behind shut doors and drawers is hidden while walking (walk3d.js walkHwCull) until it opens.
    if (hwHideable(c)) m.traverse(o => { if (o.userData.hw) o.userData.hwHide = true; });
    const p = effParams(c), D = c.d;
    if (ui.dims.fronts && !R3 && L.labels && L.fronts) computeFronts(c, p).filter(f => f.type !== 'open').forEach(f => {
      const fw = f.x1 - f.x0, fh = f.z1 - f.z0, ft = (mat(frontStyle(c, f).ds.mat) || { thick: 0.75 }).thick;
      const sp = textSprite(`${fmtLen(fw)} × ${fmtLen(fh)}`, Math.min(2.1 * k, fh * 0.3, fw / 6), { onTop: true });
      const fy = f.type === 'drawer' && fh < 12 ? f.z0 + fh * 0.72 : f.z0 + fh / 2;
      if (f.face) { const q = facePt(f.face, f.x0 + fw / 2, ft + 1); sp.position.set(q.x, fy, q.z); } else sp.position.set(f.x0 + fw / 2, fy, D + ft + 1);
      m.add(sp);
    });
    if ((ui.dims.cab && !R3 && L.labels && !c.autoOf) || hot) {
      // Printed pictures show just the cabinet number, smaller; the sizes are on the elevation pages.
      // Tiny cabinets (the dollhouse set) get a tag in proportion, so it doesn't bury them.
      const ks = k * Math.min(1, Math.max(c.w, c.h) / 24);
      const sp = textSprite(ui.printing ? LBL[c.id] || '' : `${LBL[c.id] || ''}  ${fmtLen(c.w)} × ${fmtLen(c.h)}`, (ui.printing ? 1.7 : 2.6) * ks, hot ? { onTop: true, bg: hot, color: '#ffffff' } : { onTop: true });
      sp.position.set(c.w / 2, c.h + 2.2 * ks, D * 0.6); m.add(sp);
    }
    v.root.add(grp);
    if (hot) {
      // Outline drawn on top of everything so the selection shows through walls and other cabinets.
      grp.updateMatrixWorld(true);
      // 0.63.98 (Ayden 2026-11-26: "select looks odd on the btf left"): the box goes round the piece itself, not its name tag
      // (a 3" filler's tag is wider than it is, so the box ballooned out past it).
      const bb = new THREE.Box3();
      m.traverse(o => { if (o.isSprite || o.userData.noBounds) return; const g = o.geometry; if (!g || o.visible === false) return; if (!g.boundingBox) g.computeBoundingBox(); if (g.boundingBox && !g.boundingBox.isEmpty()) bb.union(g.boundingBox.clone().applyMatrix4(o.matrixWorld)); });
      const bh = new THREE.Box3Helper(bb.isEmpty() ? new THREE.Box3().setFromObject(m) : bb, new THREE.Color(hot)); bh.material.depthTest = false; bh.material.transparent = true; bh.renderOrder = 15;
      bh.userData.noBounds = true; v.root.add(bh);
    }
  });
  if (L.shapes) S.shapes.forEach(s => {
    const sel = ui.sel && ui.sel.type === 'shape' && ui.sel.id === s.id, g = shapeMesh3(s, sel ? { sel: selCol } : {});
    if (g) v.root.add(g);
  });
  if (L.shapes) fixt3d(v, selCol);
  const topRuns = L.tops ? countertopRuns().filter(r => r.on) : [], islTops = islandTops3(topRuns);
  topRuns.forEach(r => {
    const w = wall(r.wall), a = r.start - r.ovS, b = r.end + r.ovE;
    const grp = wallGroup(w, r.side, r.side === 1 ? a : b), tm = mat3(texLook(mat(r.tpl.mat), 'tops'));
    // A top with sinks gets the real cutouts through it (undermount and drop-in holes, apron notches).
    const ts = typeof topWithSinks === 'function' ? topWithSinks(r) : null, isl = islTops.get(r);
    // 0.63.12: every piece of a top knows its top (and the side it stands on), so a right-click in 3D opens that side's menu.
    const tag = (o, part) => { o.traverse(x => { x.userData.ctKey = r.key; if (part) x.userData.ctPart = part; }); return o; };
    if (isl) { if (isl.first === r) v.root.add(tag(ctTop3(r, tm, isl.outline, isl.holes))); }
    else if (ts && ts.sinks.length) v.root.add(tag(ctTop3(r, tm, ts.outline, ts.holes)));
    else if (r.poly) v.root.add(tag(ctTop3(r, tm)));
    else grp.add(tag(box3(r.len, r.thick, r.depth, tm, r.len / 2, r.top + r.thick / 2, r.depth / 2)));
    if (r.bs > 0) { const off = r.side === 1 ? r.ovS : r.ovE; (r.bsSegs || [[r.start, r.end]]).forEach(([s0, s1]) => { const lx = off + (r.side === 1 ? s0 - r.start : r.end - s1); grp.add(tag(box3(s1 - s0, r.bs, 0.75, tm, lx + (s1 - s0) / 2, r.top + r.thick + r.bs / 2, 0.375), 'back')); }); }
    // Side splashes where an end butts a wall (0.60.8), in front of the backsplash.
    [['S', ctX0(r)], ['E', ctX1(r) - 0.75]].forEach(([e, x]) => { if (!r['ss' + e]) return; const lx = r.side === 1 ? x - a : b - x - 0.75, bd = r.bs > 0 ? 0.75 : 0, sh = r.ssH || r.bs; grp.add(tag(box3(0.75, sh, r.depth - bd, tm, lx + 0.375, r.top + r.thick + sh / 2, bd + (r.depth - bd) / 2), e)); });
    // Waterfall ends: a panel the top's thickness from the floor up under the top, flush with its end.
    [['S', ctX0(r)], ['E', ctX1(r) - r.thick]].forEach(([e, x]) => { if (!r['wf' + e]) return; const lx = r.side === 1 ? x - a : b - x - r.thick; grp.add(tag(box3(r.thick, r.top, r.depth, tm, lx + r.thick / 2, r.top / 2, r.depth / 2), e)); });
    v.root.add(grp);
  });
  if (L.molding) moldingRuns().forEach(r => {
    const w = wall(r.wall), m = r.m, mm = mat3(typeof moldLook === 'function' ? moldLook(r) : mat(m.mat));
    // Left and right as seen facing the wall: the start is on the left on side 1.
    const [lE, rE] = r.side === 1 ? ['S', 'E'] : ['E', 'S'];
    const leftRet = r['ret' + lE], rightRet = r['ret' + rE], lExt = r['ext' + lE], rExt = r['ext' + rE], lBack = r['back' + lE] || 0, rBack = r['back' + rE] || 0;
    const a = (r.side === 1 ? r.start : r.end);
    const grp = wallGroup(w, r.side, a);
    const fz = r.fz, run = r.end - r.start;
    const outl = moldProfile({ ...m, h: r.h });
    if (outl) {
      const shp = new THREE.Shape(outl.map(p => new THREE.Vector2(p.x, p.y)));
      const piece = (len, ry, x, z) => {
        if (!(len > 0.01)) return;
        const geo = new THREE.ExtrudeGeometry(shp, { depth: len, bevelEnabled: false, curveSegments: 4 }), me = new THREE.Mesh(geo, mm);
        me.rotation.y = ry; me.position.set(x, r.z, z); grp.add(me);
        if (!R3) { const ol = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat3()); ol.rotation.y = ry; ol.position.copy(me.position); grp.add(ol); }
      };
      const x0 = -lExt, x1 = run + rExt;
      piece(x1 - x0, -Math.PI / 2, x1, fz);
      if (leftRet) piece(fz - lBack, Math.PI, x0 + m.d, fz);
      if (rightRet) piece(fz - rBack, 0, x1 - m.d, rBack);
      v.root.add(grp); return;
    }
    const steps = m.profile === 'flat' ? [[1, 1]] : m.profile === 'base' ? [[0.8, 1], [0.2, 0.55]] : m.profile === 'crown' ? [[0.45, 0.4], [0.55, 1]] : [[0.5, 0.55], [0.5, 1]];
    let y = r.z;
    steps.forEach(([hf, df]) => {
      const h = r.h * hf, d = m.d * df;
      const x0 = leftRet ? -d : -lExt, x1 = run + (rightRet ? d : rExt);
      grp.add(box3(x1 - x0, h, d, mm, (x0 + x1) / 2, y + h / 2, fz + d / 2));
      if (leftRet && fz - lBack > 0.01) grp.add(box3(d, h, fz - lBack, mm, x0 + d / 2, y + h / 2, (fz + lBack) / 2));
      if (rightRet && fz - rBack > 0.01) grp.add(box3(d, h, fz - rBack, mm, x1 - d / 2, y + h / 2, (fz + rBack) / 2));
      y += h;
    });
    v.root.add(grp);
  });
  addLights3d(v, R3, L.lights, L.ceiling);
}
// Every opening of the cabinet is closed off by a door or drawer front you can't see through (no open shelf, no glass).
function hwHideable(c) {
  try {
    if (typeof openable === 'function' && !openable(c)) return false;
    const fr = computeFronts(c); if (!fr.length || fr.some(f => f.type === 'open')) return false;
    return !fr.some(f => { const ds = (frontStyle(c, f) || {}).ds || {}; return ds.panelType === 'glass' || (ds.fields || []).some(q => q.pt === 'glass'); });
  } catch (_) { return false; }
}
// Presentation picture of the 3D view at about 2400 pixels wide, without the selection highlight.
function roomImage() {
  const v = roomViewer; if (!v || !v.ok) return null;
  const keep = ui.sel; ui.sel = null; buildRoom3D();
  const r = v.renderer, pr = r.getPixelRatio(), w = v.host.clientWidth, h = v.host.clientHeight;
  let url = null;
  try { r.setPixelRatio(Math.min(4, Math.max(pr, 2400 / w))); r.setSize(w, h, false); v.draw(); url = r.domElement.toDataURL('image/png'); }
  finally { r.setPixelRatio(pr); r.setSize(w, h, false); ui.sel = keep; buildRoom3D(); }
  return url;
}
/* The room's 3D view looks at the fronts of the cabinets. It used to look from one fixed corner, so in a room whose
   cabinets face the other way it opened behind the walls, looking at their backs. The look comes from the way the
   cabinets face (an L kitchen gets the open corner), turned a little for a three-quarter view; an empty room or one
   whose cabinets face every way (islands) keeps the old corner. */
function roomViewDir(up, flat = Math.hypot(0.6, 1)) {
  let fx = 0, fy = 0;
  (S.cabinets || []).forEach(c => { const w = wall(c.wall); if (!w) return; const g = wg(w), k = (c.side || 1) * (c.w || 1); fx += g.n.x * k; fy += g.n.y * k; });
  const L = Math.hypot(fx, fy), tot = (S.cabinets || []).reduce((a, c) => a + (c.w || 1), 0);
  if (!L || L < tot * 0.25) return { x: -0.6 / Math.hypot(0.6, 1) * flat, y: up, z: 1 / Math.hypot(0.6, 1) * flat };
  fx /= L; fy /= L;
  const dx = fx - fy * 0.45, dy = fy + fx * 0.45, n = Math.hypot(dx, dy);
  return { x: dx / n * flat, y: up, z: dy / n * flat };
}
function view3dPreset(v, k) {
  if (!v || !v.ok) return;
  if (k === 'iso') { v.setMode('ortho'); v.look(typeof designerViewer !== 'undefined' && v === designerViewer ? { x: -1, y: 1.15, z: 1 } : roomViewDir(1.15, Math.SQRT2)); }
  else if (k === 'persp') { v.setMode('persp'); v.look(typeof designerViewer !== 'undefined' && v === designerViewer ? { x: -0.6, y: 0.75, z: 1 } : roomViewDir(0.75)); }
  else if (k === 'top') v.look({ x: 0, y: 1, z: 0.001 });
  else if (k === 'fit') v.fit();
  else if (k === 'sel') {
    const id = ui.sel && ui.sel.type === 'cab' && ui.sel.id, c = id && cab(id), w = c && wall(c.wall); if (!w) return;
    const box = new THREE.Box3(); v.root.traverse(o => { if (o.isMesh && o.userData.cabId === id) box.expandByObject(o); });
    if (box.isEmpty()) return;
    const g = wg(w); v.lookBox(box, { x: g.n.x * c.side - g.u.x * c.side * 0.35, y: 0.45, z: g.n.y * c.side - g.u.y * c.side * 0.35 });
  }
  else if (k === 'front') {
    const w = wall(ui.elevWall); if (!w) return v.fit();
    const g = wg(w), s = elevSide(w); v.look({ x: g.n.x * s, y: 0.12, z: g.n.y * s });
  }
}

// The cabinet editor's preview as a live 3D view of the one cabinet, to turn around (See it in 3D).
let edViewer = null, edViewKey = '', edViewId = '';
function edView3D(c) {
  const host = document.getElementById('ed3d'); if (!host || !c || !has3D()) return;
  if (!edViewer) { edViewer = new Viewer3D(host); if (!edViewer.ok) return; edViewer.even = true; viewers.push(edViewer); }
  if (!edViewer.ok) return;
  edViewer.moveTo(host);
  // 0.63.28: the big 3D view (ed3dview.js) picks the look (Shaded, Wireframe, Hidden line) and which parts show.
  const st = typeof ed3State === 'function' ? ed3State() : { look: 'shaded', layers: null };
  const real = !!ui.render3d && st.look === 'shaded', key = JSON.stringify(c) + '|' + real + '|' + document.documentElement.dataset.theme + '|' + st.look + '|' + JSON.stringify(st.layers) + '|' + !!st.ops;
  if (key === edViewKey && host.contains(edViewer.renderer.domElement) && !ui.ed3Fresh) return edViewer.requestRender();
  edViewKey = key;
  // Drawn in the same look as the room (plain or realistic).
  R3 = real;
  try {
    edViewer.setReal(R3); edViewer.setBackground(R3 ? '#e4e1db' : cssVar('--sunk'));
    edViewer.clear();
    const m = cabinetMeshes(c, st.layers ? { layers: st.layers } : {}); m.position.x = -c.w / 2; edViewer.root.add(m);
    if (st.ops && typeof ops3d === 'function') ops3d(c, m, st.layers);
    if (R3) edViewer.fitShadow();
  } finally { R3 = false; }
  if (st.look === 'hidden') hiddenLine3d(edViewer);
  else if (st.look === 'wire' && typeof wire3d === 'function') wire3d(edViewer);
  // A new cabinet (or a new size) is framed from the front left; other edits keep where you turned it.
  // Opening or closing the big view frames it again from its camera pick.
  const fit = [c.id, c.w, c.h, c.d].join('|');
  if (edViewId !== fit || ui.ed3Fresh) {
    edViewId = fit; ui.ed3Fresh = false; edViewer.resize();
    if (ui.ed3Big && typeof ed3Camera === 'function') ed3Camera(ui.ed3Cam || 'iso'); else edViewer.look({ x: -0.8, y: 0.5, z: 1.4 });
  }
  edViewer.requestRender();
}
function edView3DFit() { if (edViewer && edViewer.ok) edViewer.look({ x: -0.8, y: 0.5, z: 1.4 }); }

// Library picture: the product drawn in 3D once, off screen, and kept as an image (like Mozaik's preview
// above its product tree). One small hidden viewer does every picture; textures that load late redraw it once.
let peekViewer = null; const peekPics = {};
// A 3D picture of one placed cabinet (the cabinet editor's header, like Mozaik's product picture), kept until it changes.
function cabPic3D(c, onLate) {
  if (!has3D() || !c) return null;
  const json = JSON.stringify(c), key = 'cab|' + c.id + '|' + json.length + '|' + [...json].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 0) + '|' + document.documentElement.dataset.theme;
  if (peekPics[key]) return peekPics[key];
  if (!libPeek3D({ id: '_warm', w: 1, h: 1, d: 1 }) && !peekViewer) return null;
  const v = peekViewer; if (!v || !v.ok) return null;
  const shot = () => {
    v.scene.background = new THREE.Color(cssVar('--panel')); v.clear();
    const m = cabinetMeshes(c); m.position.x = -c.w / 2; v.root.add(m);
    v.resize(); v.look({ x: -0.8, y: 0.5, z: 1.4 }); v.draw();
    return v.renderer.domElement.toDataURL('image/png');
  };
  let url = null;
  try { url = peekPics[key] = shot(); } catch (_) { return null; }
  setTimeout(() => { try { peekPics[key] = shot(); if (onLate) onLate(peekPics[key]); } catch (_) {} }, 700);
  return url;
}
// A 3D picture of an appliance or fixture preset for the preview above the Products tree. It is drawn the
// way the room draws it, on a stand-in wall that is swapped in only while the picture is taken.
function fixtPeek3D(d, onLate) {
  if (!has3D() || !d) return null;
  // 0.62.0: built-in presets draw with their built-in model (and a sink with its faucet).
  const mk = d.model || (typeof fixtStdOf === 'function' && fixtStdOf(d.id)), fk = d.kind === 'sink' && !d.cooktop && typeof fixtFaucet === 'function' ? 'std:' + fixtFaucet(d) : null;
  if (mk) modelLoad(mk); if (fk && fk !== 'std:none') modelLoad(fk);
  const key = 'fixt|' + d.id + '|' + document.documentElement.dataset.theme + (mk ? (modelReady(mk) ? '|m' : '|w') : '') + (fk ? (modelReady(fk) ? '|f' : '|g') : '');
  if (peekPics[key]) return peekPics[key];
  if (!libPeek3D({ id: '_warm', w: 1, h: 1, d: 1 }) && !peekViewer) return null;
  const v = peekViewer; if (!v || !v.ok) return null;
  const shot = () => {
    const keepW = S.walls, keepF = S.fixtures, keepC = S.cabinets, f = fixtNew(d.id);
    try {
      S.walls = [{ id: '_pw', x1: -200, y1: 0, x2: 200, y2: 0, thick: 4, height: 96 }]; S.cabinets = [];
      Object.assign(f, { id: '_pf', wall: '_pw', side: 1, off: 200 - f.w / 2 }); S.fixtures = [f];
      v.scene.background = new THREE.Color(cssVar('--panel')); v.clear();
      fixt3d(v, '#ffffff');
      v.resize(); v.look({ x: -0.8, y: 0.5, z: 1.4 }); v.draw();
      return v.renderer.domElement.toDataURL('image/png');
    } finally { S.walls = keepW; S.fixtures = keepF; S.cabinets = keepC; }
  };
  let url = null;
  try { url = peekPics[key] = shot(); } catch (_) { return null; }
  setTimeout(() => { try { peekPics[key] = shot(); if (onLate) onLate(peekPics[key]); } catch (_) {} }, 700);
  return url;
}
function libPeek3D(l, onLate) {
  if (!has3D() || !l) return null;
  const key = l.id + '|' + [l.w, l.h, l.d].join('x') + '|' + (S.roomId || '') + '|' + document.documentElement.dataset.theme;
  if (peekPics[key]) return peekPics[key];
  if (!peekViewer) {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-10000px;top:0;width:360px;height:280px;pointer-events:none';
    document.body.appendChild(host); peekViewer = new Viewer3D(host);
    if (!peekViewer.ok) return null;
    peekViewer.requestRender = () => {};
  }
  const v = peekViewer; if (!v.ok) return null;
  const shot = () => {
    v.scene.background = new THREE.Color(cssVar('--panel')); v.clear();
    const c = newCab(S, l, null, 1, 0); c.id = '_peek';
    const m = cabinetMeshes(c); m.position.x = -c.w / 2; v.root.add(m);
    // Corners with an angled or L face are seen from the open side, so the doors show.
    const sx = l.corner && l.corner.type !== 'blind' ? (cornerSide(l) === 'L' ? 0.8 : -0.8) : -0.8;
    v.resize(); v.look({ x: sx, y: 0.5, z: 1.4 }); v.draw();
    return v.renderer.domElement.toDataURL('image/png');
  };
  let url = null;
  try { url = peekPics[key] = shot(); } catch (_) { return null; }
  // Wood textures arrive a moment later: take the picture again once.
  setTimeout(() => { try { peekPics[key] = shot(); if (onLate) onLate(peekPics[key]); } catch (_) {} }, 700);
  return url;
}
