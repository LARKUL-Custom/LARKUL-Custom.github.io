// 3D view: three.js scene of walls, cabinets, fronts, pulls, countertops and moldings.
// Scene units are inches. Plan x maps to X, plan y maps to Z, height maps to Y.
'use strict';
const has3D = () => typeof THREE !== 'undefined' && THREE.OrbitControls;
const matCache3 = {};
// True while the room is built in the realistic look: generated wood grain, soft shadows, no outlines.
let R3 = false;
// BEVEL3.off: build without eased edges (the cutout card traces part outlines).
const BEVEL3 = { off: false };
// 0.64.177 (Ayden 2026-12-02, Tracy Argyle "running so bad its freezing"): the turned copies and the waiting picture of a
// material are kept here, NOT in material.userData: three.js copies userData through JSON on every material.clone(), and
// a list of materials in it turned each clone (every piece of a joined room, the Walk, prints) into a full save of those
// materials and their pictures. Each rebuild of a joined house went from about 1/4 second to 2 to 3 seconds.
const surfLate3 = new WeakMap(), surfOf3 = m => surfLate3.get(m) || (surfLate3.set(m, { kids: [], pending: null }), surfLate3.get(m));
// 0.64.169 (Ayden 2026-12-02: renders don't look much more real): real doors, panels and tops have a small roundover that
// catches a thin line of light along every edge; the old ease (1/16" or less) was too small to see. Radii in inches.
const EDGE3 = { box: 0.11, piece: 0.1, frame: 0.125, top: 0.125, seg: 3 };
function mat3(m, opts = {}) {
  if (!m) m = { id: '_none', color: '#cccccc' };
  const tx = opts.noTex ? null : texURL(m);
  const key = m.id + '|' + (m.color || '') + '|' + (m.name || '') + '|' + (tx ? tx.length + tx.slice(-24) : '') + (opts.ghost ? '|g' : '') + (opts.sel ? '|s' + opts.sel : '') + (R3 ? '|r' : '');
  if (matCache3[key]) return matCache3[key];
  if (R3) return (matCache3[key] = realMat3(m, opts));
  const mm = new THREE.MeshStandardMaterial({ color: tx ? 0xffffff : new THREE.Color(m.color || '#cccccc'), roughness: m.kind === 'top' ? 0.35 : 0.8, metalness: 0 });
  if (tx) {
    const t = new THREE.TextureLoader().load(tx, () => viewers.forEach(v => v.requestRender('tex'))); t.userData.src = tx; // print photo fingerprint (print.js)
    // 0.64.58 (Ayden 2026-11-30: "the texture is roughly cut in half and looks odd"): photos are mirrored at each repeat
    // (bookmatched, like real veneer), so a small or uneven photo never shows a hard seam across a door or panel.
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    if ('encoding' in t && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    mm.map = t; mm.userData.texScale = m.texScale || 24;
  }
  if (opts.ghost) { mm.transparent = true; mm.opacity = 0.35; mm.depthWrite = false; }
  if (opts.sel) { mm.emissive = new THREE.Color(opts.sel); mm.emissiveIntensity = 0.32; }
  // 0.64.239: a wood photo on a top runs its grain along the top (topGrainDir3 turns the face to the top's long way).
  return (matCache3[key] = tx && m.kind === 'top' && topWood(m) ? grainAcross3(mm) : mm);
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
// 0.64.407: the pixels are worked out by woodPixels (a pure loop, also run on the helper thread, lateCanvas3 in preload.js).
function woodCanvas(hex, strength, across) {
  const key = 'w' + hex + strength + across; if (texCache3[key]) return texCache3[key];
  return (texCache3[key] = lateCanvas3(512, 512, 'woodPixels', [hex, strength, across], hex || '#cccccc'));
}
function woodPixels(d, N, _h, hex, strength, across) {
  const base = hexRGB(hex), n1 = noise2(3), n2 = noise2(11), n3 = noise2(29);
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
}
// Wood plank floor over a 96 in tile: 5 in planks of random lengths (24 to 72 in) with staggered joints, each board its
// own tone and grain, and a thin dark seam between boards.
function floorCanvas() {
  return texCache3.floor || (texCache3.floor = lateCanvas3(2048, 2048, 'floorPixels', [], '#b38d67'));
}
function floorPixels(d, N) {
  const IN = N / 96, P = 96 / 5, base = hexRGB('#b8916a'), n1 = noise2(5), n2 = noise2(9), n3 = noise2(17);
  // Board joints along each row: a fixed pseudo-random walk so the floor is the same every time, wrapping at 96 in.
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rows = []; for (let r = 0; r < Math.ceil(P); r++) {
    const cuts = []; let at = rnd() * 60; while (at < 96 + 72) { cuts.push(at % 96); at += 24 + rnd() * 48; }
    rows.push({ cuts: cuts.sort((x, y) => x - y), tone: [] }); for (let i = 0; i <= cuts.length; i++) rows[r].tone.push((rnd() - 0.5) * 0.12);
  }
  // 0.64.407 (Ayden 2026-12-14: Realistic "starts to slow down and stutter if not screen freeze" while it loads): which
  // board each pixel across is on and how near a joint it is only depend on the row, so they are worked out once per row
  // (21 rows), not again for every one of the 4 million pixels (that alone held the screen for over a second). Same floor.
  const rowAt = rows.map(row => {
    const ks = new Uint16Array(N), seams = new Uint8Array(N);
    for (let x = 0; x < N; x++) {
      const xi = x / IN; let k = 0; while (k < row.cuts.length && row.cuts[k] <= xi) k++;
      let near = Infinity; for (const c of row.cuts) near = Math.min(near, Math.abs(c - xi), 96 - Math.abs(c - xi));
      ks[x] = k; seams[x] = near < 0.05 ? 1 : 0;
    }
    return { ks, seams };
  });
  for (let y = 0; y < N; y++) {
    const yi = y / IN, r = Math.min(rows.length - 1, Math.floor(yi / 5)), row = rows[r], inRow = yi - r * 5, at = rowAt[r];
    for (let x = 0; x < N; x++) {
      const k = at.ks[x];
      const seam = inRow < 0.06 || inRow > 4.94 || at.seams[x] === 1;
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
}
// Quartz-like stone for a top with no photo: its own color with soft clouds, fine speckle and a few faint veins.
function stoneCanvas(hex) {
  const key = 's' + hex; if (texCache3[key]) return texCache3[key];
  return (texCache3[key] = lateCanvas3(1024, 1024, 'stonePixels', [hex], hex || '#eeeeee'));
}
function stonePixels(d, N, _h, hex) {
  const base = hexRGB(hex), n1 = noise2(21), n2 = noise2(33), n3 = noise2(47);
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
  // 0.64.206: plain woods show a real scanned veneer (js/veneer.js).
  const vn = typeof veneerOf === 'function' && veneerOf(m); if (vn) { const vm = veneerMat3(vn, opts); return m.kind === 'top' ? grainAcross3(vm) : vm; }
  const look = surfaceLook(m);
  const mm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: look.rough, metalness: 0, envMapIntensity: look.env });
  let t = null;
  if (look.canvas) t = new THREE.CanvasTexture(look.canvas);
  else if (look.url) t = new THREE.TextureLoader().load(look.url, () => { const sl = surfLate3.get(mm); if (sl && sl.pending) { const f = sl.pending; sl.pending = null; f(); } viewers.forEach(v => v.requestRender('tex')); });
  if (t && look.url && !look.canvas) t.userData.src = look.url;
  if (t) {
    t.wrapS = t.wrapT = look.url ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping; t.anisotropy = 8;
    if ('encoding' in t && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    mm.map = t; mm.userData.texScale = look.scale;
    if (look.grain) { mm.bumpMap = t; mm.bumpScale = WOOD_BUMP.k; }
    // 0.64.169: the grain as real surface detail and shine (real3d.js realSurf3); stone tops get a faint polish pattern.
    if (typeof realSurf3 === 'function' && !opts.ghost) { if (look.grain) realSurf3(mm, t, 'wood'); else if (m.kind === 'top' && look.rough <= 0.25) realSurf3(mm, t, 'top'); }
  } else mm.color = new THREE.Color(m.color || '#cccccc');
  if (opts.ghost) { mm.transparent = true; mm.opacity = 0.35; mm.depthWrite = false; }
  if (opts.sel) { mm.emissive = new THREE.Color(opts.sel); mm.emissiveIntensity = 0.25; }
  // 0.64.239: a wood photo on a top is turned like the veneers, so its grain runs along the top (topGrainDir3).
  return look.url && m.kind === 'top' && topWood(m) ? grainAcross3(mm) : mm;
}
// 0.64.441 RULE (Ayden 2026-12-15: "i need to swap grain direction on all floating shelves and beams, it always runs long
// unless i specify, long meaning horizontal"): a box (box3: the scans run their grain up y on the sides, along z on top)
// whose long way is x gets its picture turned so the grain runs along it; short = the other way (the piece's own pick).
function grainLong3(m, dx, dz, short) { return ((+dx >= +dz) !== !!short) ? grainAcross3(m) : m; }
// 0.64.476 (Ayden 2026-12-16, Covered Bridge pantry: "all the shelves in the room still go the wrong direction"): a
// cabinet's shelves (fixed, adjustable, split and column shelves) run their grain the long way like the floating shelves
// and beams (0.64.441 rule): the cabinet drew them with the picture as it comes, so the grain ran front to back.
const shG3 = (m, w, d) => grainLong3(m, w, d);
// The same material with its picture turned a quarter turn, for parts whose grain runs the other way.
const TURN_MAPS3 = ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap'];
// A picture turned a quarter turn (the same picture, shared, only its direction changes).
function turnTex3(x) { const t = x.clone(); t.rotation = (x.rotation || 0) + Math.PI / 2; t.needsUpdate = true; return t; }
function grainAcross3(m) {
  if (!m || !m.map) return m;
  const c = grainAcross3.c || (grainAcross3.c = new Map()); if (c.has(m)) return c.get(m);
  const t = turnTex3(m.map);
  // A photo still loading: refresh the turned copy once the original has its picture.
  if (!m.map.image || (m.map.image.complete === false)) { const prev = m.map.onUpdate; m.map.onUpdate = function () { if (prev) prev.call(this); t.needsUpdate = true; viewers.forEach(v => v.requestRender('tex')); }; }
  // 0.64.456 (Ayden 2026-12-16: "all you had to do was just swap the direction of the texture"): every surface picture
  // turns with the color picture. Only the color one turned, so the scan's shine and grain relief (normal, roughness,
  // clearcoat maps) still ran across the board and the long-grain shelves and beams read lighter and more orange.
  const mm = m.clone(); mm.map = t; mm.userData = { ...m.userData, turned: true };
  TURN_MAPS3.forEach(k => { if (k !== 'map' && m[k]) mm[k] = m[k] === m.map ? t : turnTex3(m[k]); });
  c.set(m, mm);
  // 0.64.169: surface maps that arrive later (realSurf3) go on this turned copy too.
  if (!m.userData.surfDone) surfOf3(m).kids.push(mm);
  return mm;
}
const metal3 = color => metal3[color] || (metal3[color] = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.32, metalness: 0.85 }));
// 0.64.311 (Ayden 2026-12-08: "the non realistic needs to show floors and handles now just no fancy stuff"): one pull
// material for every pull in 3D (cabinets, Mozaik products, made products, appliance panels). Realistic keeps the
// shiny metal (needs the studio reflections); the plain look gets a satin metal that reads under its flat light, and
// the pull gets the plain look's outline like every other part, so handles show without shadows or reflections.
const pullPlain3 = {};
// 0.64.687 (Ayden 2026-12-23, A29 rust iron): hardware with look 'rust' (Hardware › Surface) is rough cast iron with a
// mottled rust, not polished metal, in every view (plain and Realistic, Walk, walk file, Photo, Blender).
const rustMat3 = {};
function rustTex3(cov) {
  // Cast iron with rust (0.64.689, matched to the client's A29 photos): an even, matte rust with soft grey-brown shading
  // (the iron showing; h.rust 0-1 = how much is rust, the pipe handles more than the bin pulls), fine streaks running
  // down, and a fine grain. Light and dark only: the pull's finish colour (measured off its own photo) colours it.
  const key = Math.round((cov >= 0 ? cov : 0.75) * 20) / 20;
  if (rustTex3[key]) return rustTex3[key];
  const n = 256, cv = document.createElement('canvas'); cv.width = cv.height = n; const x = cv.getContext('2d'), im = x.createImageData(n, n);
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const oct = (cx, cy) => { const v = new Float32Array(cx * cy).map(rnd), out = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let xx = 0; xx < n; xx++) { const fx = xx / n * cx, fy = y / n * cy, x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const at = (a, b) => v[(b % cy) * cx + (a % cx)]; out[y * n + xx] = (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy; } return out; };
  const a = oct(3, 3), b = oct(7, 7), st = oct(90, 5), st2 = oct(40, 3), f = oct(96, 96), mix = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) mix[i] = 0.5 * a[i] + 0.5 * b[i];
  const sorted = Float32Array.from(mix).sort(), cut = sorted[Math.min(n * n - 1, Math.floor((1 - key) * n * n))];
  const IRON = [0.7, 0.68, 0.72];                                        // grey-brown where the iron shows
  for (let i = 0; i < n * n; i++) {
    const r = key >= 1 ? 1 : Math.max(0, Math.min(1, (mix[i] - cut) * 2.2 + 0.5));
    const g = 0.9 + 0.08 * (a[i] - 0.5) + 0.05 * (st[i] - 0.5) + 0.03 * (st2[i] - 0.5) + 0.16 * (f[i] - 0.5) + 0.16 * (rnd() - 0.5);
    for (let k = 0; k < 3; k++) im.data[i * 4 + k] = Math.max(0, Math.min(255, 255 * (IRON[k] + (1 - IRON[k]) * r) * g));
    im.data[i * 4 + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  return (rustTex3[key] = t);
}
function pullMat3(color, h) {
  if (h && h.look === 'rust') { const k = color + '|' + (+h.rust >= 0 ? +h.rust : ''); return rustMat3[k] || (rustMat3[k] = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), map: rustTex3(+h.rust >= 0 && h.rust !== '' ? +h.rust : 0.75), roughness: 1, metalness: 0 })); }   // matte like rust
  if (R3) return metal3(color);
  return pullPlain3[color] || (pullPlain3[color] = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.45, metalness: 0.35 }));
}
const plain3 = {};
function flat3(color, opacity) {
  const key = color + '|' + (opacity || 1);
  if (!plain3[key]) plain3[key] = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.9, transparent: opacity < 1, opacity: opacity || 1, depthWrite: !(opacity < 1) });
  return plain3[key];
}
const edgeMat3 = () => edgeMat3.m || (edgeMat3.m = new THREE.LineBasicMaterial({ color: 0x2b2b2b, transparent: true, opacity: 0.35 }));
// 0.64.250 Matching edgebanding (RULE, Ayden 2026-12-05): the banded front edges of a cabinet's box parts show the band's
// color, so a white melamine box shows its front edges in the finish's paint or stain beside the fronts (ebMatchLook in
// core.js), the same band the cut list calls for. A band picked by hand shows its own color; no band shows the box.
// Returns an edge-skin maker for cabinet c: edge(kind, m, w, h, x, y, zFront) puts a thin skin on that part's front edge.
function ebSkins3(c, add, M, L3) {
  const ptT = partTpl(cabSet(c, 'partT')), mt = cabMatTOf(c), memo = {};
  const look = (kind, m) => {
    const b = edgeband(partBands(ptT, kind).L1); if (!b) return null;
    const k = kind + '|' + (m ? m.id : ''); if (k in memo) return memo[k];
    // A part cut from its own show material already shows that color: no skin needed. 0.64.453: a Matching band on a shelf
    // is the shelf's own inside look (ebMatchLook), the look the shelf is drawn in, so it needs no skin either.
    if (b.match) return (memo[k] = (m && m.id !== mt.carcass && m.id !== mt.back) || kind === 'shelf' || kind === 'adjShelf' ? null : M(ebMatchLook(c, m, kind)));
    return (memo[k] = M({ id: 'eb3-' + b.id, kind: 'sheet', thick: 0.04, color: b.color || '#d8c49a', texture: null, procedural: null, texScale: 24 }));
  };
  const e = 0.04;
  return (kind, m, w, h, x, y, zFront) => { const lm = w > 0 && h > 0 && look(kind, m); if (lm) add(box3(w, h, e, lm, x, y, zFront + 0.01 - e / 2, false, false)); };
}
// Box with UVs in world inches so textures keep their real scale on every face.
function box3(w, h, d, material, x, y, z, edges = true, ease = true) {
  // Realistic: parts thicker than a back get eased edges (see bevelBox3).
  const mn = Math.min(w, h, d), bev = ease && R3 && !BEVEL3.off && mn >= 0.3 && typeof bevelBox3 === 'function' && !(material.transparent);
  const g = bev ? bevelBox3(w, h, d, Math.min(EDGE3.box, mn / 5)) : new THREE.BoxGeometry(Math.max(w, 0.01), Math.max(h, 0.01), Math.max(d, 0.01));
  const k = (material.userData && material.userData.texScale) || 24;
  const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]], per = uv.count / 6;
  for (let f = 0; f < 6; f++) for (let i = 0; i < per; i++) { const j = f * per + i; uv.setXY(j, uv.getX(j) * dims[f][0] / k, uv.getY(j) * dims[f][1] / k); }
  const mesh = new THREE.Mesh(g, material);
  mesh.position.set(x, y, z);
  if (edges && !R3) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), edgeMat3()); mesh.add(e); }
  return mesh;
}
// 0.64.476 (Ayden 2026-12-16, Covered Bridge pantry: "imagine if you grabbed one 4\" strip of tongue and groove and turned
// it 90 degrees and laid it directly below the bottom of the other ones"): a w x h x d box (made by box3) cut from a picture
// of `boards` boards side by side shows ONE of them: the board's width (with its groove line at each edge) spans the
// piece's short face side and its grain runs the piece's long way, at the picture's real scale k along the grain. The edge
// faces across the board show the board's middle, not a groove line.
function oneBoardUV3(g, w, h, d, boards, k) {
  const pos = g && g.attributes.position, nrm = g && g.attributes.normal, uv = g && g.attributes.uv; if (!uv || !(boards > 0)) return g;
  // The board's long way is the box's longest side, its width the next one, its thickness the thinnest.
  const S = [w, h, d], ax = [0, 1, 2].sort((a, b) => S[b] - S[a]), [L, A, T] = ax, kk = k || 24;
  const P = [pos.getX.bind(pos), pos.getY.bind(pos), pos.getZ.bind(pos)], N = [nrm.getX.bind(nrm), nrm.getY.bind(nrm), nrm.getZ.bind(nrm)];
  for (let i = 0; i < uv.count; i++) {
    const at = j => P[j](i) + S[j] / 2, across = Math.abs(N[A](i)) > 0.5 ? 0.5 : Math.min(1, Math.max(0, at(A) / (S[A] || 1)));
    const along = Math.abs(N[L](i)) > 0.5 ? at(T) : at(L);
    uv.setXY(i, across / boards, along / kk);
  }
  uv.needsUpdate = true; return g;
}
// 0.64.415 (Ayden 2026-12-14: "the molding repeats its texture", a crown showing a tiny tiled stripe while the doors showed
// real grain): three's ExtrudeGeometry gives its points UVs in raw inches, so a picture made for texScale inches (a 39"
// veneer scan) tiled once every INCH unless the caller divided them, and the molding (and shaped boxes, angled corner
// shelves, sink slabs) never did. Every extruded part now goes through here: UVs in inches over the material's picture size.
// along = the grain runs along the extrusion (moldings, trim): the sides take u = the distance round the profile (so curved
// and sloped faces of a crown are not squashed) and v = along the length, the way the scans run their grain up the picture.
// The two ends (cut faces) keep the outline flat on the picture.
function extrudeUV3(g, m, along) {
  const uv = g && g.attributes.uv; if (!uv) return g;
  const k = (m && m.userData && m.userData.texScale) || 24, pos = g.attributes.position, side = along && g.groups && g.groups.find(q => q.materialIndex === 1);
  if (!side) { for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / k, uv.getY(i) / k); uv.needsUpdate = true; return g; }
  for (let i = 0; i < side.start; i++) uv.setXY(i, pos.getX(i) / k, pos.getY(i) / k);
  for (let i = side.start + side.count; i < uv.count; i++) uv.setXY(i, pos.getX(i) / k, pos.getY(i) / k);
  // Side walls come as two triangles per outline edge: each edge's picture runs from the distance round the outline at its
  // start point to that at its end point (a point is found by where it sits on the outline, the closing edge runs to the full length).
  const P = g.parameters && g.parameters.shapes, sh = Array.isArray(P) ? P[0] : P, key = (x, y) => Math.round(x * 1e3) + ',' + Math.round(y * 1e3), at = new Map(), tot = [];
  if (sh) [sh.extractPoints(1).shape, ...sh.extractPoints(1).holes].forEach((pts, ci) => { let s = 0; pts.forEach((p, i) => { if (i) s += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y); if (!at.has(key(p.x, p.y))) at.set(key(p.x, p.y), [s, ci]); }); const a = pts[0], b = pts[pts.length - 1]; tot[ci] = s + Math.hypot(a.x - b.x, a.y - b.y); });
  for (let t = side.start; t + 2 < side.start + side.count; t += 3) {
    const u = [0, 1, 2].map(j => { const q = at.get(key(pos.getX(t + j), pos.getY(t + j))); return q || [pos.getX(t + j) + pos.getY(t + j), -1]; });
    const ci = u[0][1], L = ci >= 0 ? tot[ci] : 0, lo = Math.min(...u.map(q => q[0])), hi = Math.max(...u.map(q => q[0]));
    for (let j = 0; j < 3; j++) { let s = u[j][0]; if (L && hi - lo > L / 2 && s < L / 2) s += L; uv.setXY(t + j, s / k, pos.getZ(t + j) / k); }
  }
  uv.needsUpdate = true; return g;
}
// Group whose local axes are: x from the viewer's left end, y up, z out from the wall face.
// A countertop slab from its plan outline (corners can miter or cut it), thickness down from its top.
function ctTop3(r, tm, outline, holes) {
  const sh = new THREE.Shape((outline || r.poly).map(p => new THREE.Vector2(p.x, p.y)));
  (holes || []).forEach(h => sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p.x, p.y)))));
  // Realistic: a small eased edge all round (1/16"), the slab keeps its outline and thickness.
  const be = R3 && !BEVEL3.off && r.thick > 0.5 ? Math.min(EDGE3.top, r.thick / 6) : 0;
  const g = new THREE.ExtrudeGeometry(sh, be ? { depth: r.thick - 2 * be, bevelEnabled: true, bevelThickness: be, bevelSize: be, bevelOffset: -be, bevelSegments: EDGE3.seg, curveSegments: 1 } : { depth: r.thick, bevelEnabled: false, curveSegments: 1 });
  if (be) { g.translate(0, 0, be); if (typeof creaseNormals3 === 'function') creaseNormals3(g); }
  const k = (tm.userData && tm.userData.texScale) || 24, uv = g.attributes.uv;
  // 0.64.239 (Ayden 2026-12-04: "the butcherblock tops need to always be horizontal unless specified, thats just how they
  // come since we buy them from floor and decor"): a wood top's grain runs the long way of the top (along its wall), or
  // the short way when the top is set to it. The face's picture is turned to that direction (the wood pictures on tops
  // already run their grain along u, see grainAcross3 / woodCanvas), so a top on a wall going up the plan no longer shows
  // its grain across the counter. The edges fold the face picture down over them (0.64.344, below).
  const gd = topGrainDir3(r), cap = g.groups && g.groups[0];
  const c0 = cap ? cap.start : 0, c1 = cap ? cap.start + cap.count : uv.count, idx = g.index;
  const onCap = new Uint8Array(uv.count); for (let i = c0; i < c1; i++) onCap[idx ? idx.getX(i) : i] = 1;
  // 0.64.348 (Ayden 2026-12-11, Argil reclaimed island: "the edge of this has one consistent line instead of feeling like
  // every piece of wood"): a wood top's edges are the ends and sides of its boards, so the face's picture folds down over
  // them: an edge point d below the top takes the face's picture d in from that edge. The end edges show every board (its
  // own tone, the seams lined up with the face), the long edges the outside board's side. Before, an edge took one strip
  // of the picture the whole way along.
  const pos = g.attributes.position, nrm = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    let x = uv.getX(i), y = uv.getY(i);
    if (gd && !onCap[i]) {
      const nx = nrm.getX(i), ny = nrm.getY(i), nl = Math.hypot(nx, ny), d = Math.max(0, pos.getZ(i));
      x = pos.getX(i); y = pos.getY(i); if (nl > 0.2) { x -= nx / nl * d; y -= ny / nl * d; }
    }
    if (gd) uv.setXY(i, (x * gd.x + y * gd.y) / k, (y * gd.x - x * gd.y) / k);
    else uv.setXY(i, x / k, y / k);
  }
  const mesh = new THREE.Mesh(g, tm);
  if (!R3) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), edgeMat3()));
  // Shape y is the plan y (3D z); turned flat, the extrusion goes down.
  mesh.rotation.x = Math.PI / 2; mesh.position.y = r.top + r.thick;
  return mesh;
}
// 0.64.498 (Ayden 2026-12-16, Covered Bridge bay seat: "this is the fabric they want ontop the bench even if we dont do it can
// you add like cushions"): seat cushion on a top (right-click a top › Cushion): a soft rounded pad the top's shape, 1/4" in from its edges (so two
// mitered seat tops show two cushions with a seam between), in a fabric from CUSHION_FABRICS (curtainCanvas pictures, the
// stripes running front to back). Look only: never cut, listed or priced. pts: the top's outline (plan, or the wall
// group's x/z for a plain top); u: the top's wall direction in the same frame.
const cushMat3 = {};
function cushion3(pts, u, base, h, fab) {
  const fb = cushionFab(fab), key = fb.id || 'std';
  if (!cushMat3[key]) { const t = new THREE.CanvasTexture(curtainCanvas(fb)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if ('encoding' in t && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding; cushMat3[key] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, metalness: 0 }); }
  let out = pts;
  if (typeof ClipperLib !== 'undefined') {
    const K = 1000, o = new ClipperLib.ClipperOffset(2, 0.25), res = new ClipperLib.Paths();
    o.AddPath(pts.map(p => ({ X: Math.round(p.x * K), Y: Math.round(p.y * K) })), ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon); o.Execute(res, -0.25 * K);
    if (res.length) out = res.reduce((a, b) => (Math.abs(ClipperLib.Clipper.Area(b)) > Math.abs(ClipperLib.Clipper.Area(a)) ? b : a)).map(q => ({ x: q.X / K, y: q.Y / K }));
  }
  const b = Math.min(1, h / 3), sh = new THREE.Shape(out.map(p => new THREE.Vector2(p.x, p.y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.01, h - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 5, curveSegments: 1 });
  g.translate(0, 0, b); g.computeVertexNormals();
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) { const x = pos.getX(i), y = pos.getY(i) + pos.getZ(i) * 0.5; uv.setXY(i, (x * u.x + y * u.y) / 12, (y * u.x - x * u.y) / 12); }
  const m = new THREE.Mesh(g, cushMat3[key]); m.castShadow = m.receiveShadow = true;
  m.rotation.x = Math.PI / 2; m.position.y = base + h; m.userData.cushion = true;
  return m;
}
// A wood top's grain direction on the plan (a unit vector), or null for stone, laminate and end grain tops. The long way is
// along the top's wall unless the top is deeper than it is long; o.grain 'short' (right-click the top) turns it.
const topWood = m => !!m && !/end ?grain|quartz|granite|marble|stone|soapstone|laminate|solid surface|porcelain|concrete/i.test(m.name || '') && (!!m.grain || /butcher|block|wood|walnut|oak|maple|cherry|hickory|birch|alder/i.test(m.name || ''));
// 0.64.591: a top wearing a wood look (a butcher block picture on it) is a wood top too.
const topIsWood = r => !!r && (topWood(mat(r.tpl && r.tpl.mat)) || (typeof topLookOf === 'function' && topWood(topLookOf(r))));
function topGrainDir3(r) {
  const w = r && wall(r.wall); if (!w || !topIsWood(r)) return null;
  const u = wg(w).u, deep = r.depth > r.len + 0.01, turn = deep !== (r.grain === 'short');
  return turn ? { x: -u.y, y: u.x } : { x: u.x, y: u.y };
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
// 0.64.270: every part moved or turned in the part editor's Position tab (partmove.js) is moved here, so the room,
// the editor, Walk, prints and exports all show it where it was put.
function cabinetMeshes(c, opts = {}) {
  const g = cabinetMeshes0(c, opts);
  if (c && c.partEdits && typeof partsOff3d === 'function') partsOff3d(c, g);
  if (c && c.partEdits && typeof partMoves3d === 'function') partMoves3d(c, g);
  if (c && c.hoodBands && typeof hoodBands3d === 'function') hoodBands3d(c, g);   // 0.64.590 metal bands (hood.js)
  if (c && c.hoodBoards && typeof hoodBoards3d === 'function') hoodBoards3d(c, g);   // 0.64.657 board seams (hood.js), before trim
  if (c && c.hoodCorner && typeof hoodCorner3d === 'function') hoodCorner3d(c, g);   // 0.64.623 metal corner bead (hood.js)
  return g;
}
// Names a mesh with the cut-list part it draws, so the part can be picked and moved in 3D.
const tagP = (name, o) => { o.userData.part = name; return o; };
// 0.64.454: a part inside the box (shelves, nailers, inserts, partitions): hidden with the hardware while every front of
// its cabinet is shut (buildRoomScene marks it hwHide), so it isn't drawn or shadowed until the cabinet opens.
const inP = o => { o.userData.inside = true; return o; };
function cabinetMeshes0(c, opts = {}) {
  if (c.moz && typeof isMoz === 'function' && isMoz(c)) return mozMeshes(c, opts);
  if (c.made && typeof madeDef === 'function' && madeDef(c)) { const g = madeMeshes(c, opts); return typeof madeShape3d === 'function' && c.shape ? madeShape3d(g, c) : g; }
  const grp = new THREE.Group();
  const p = effParams(c), mt = cabMatTOf(c);
  const cm = mat(mt.carcass) || S.materials[0], bm = mat(mt.back) || cm, t = cm.thick, bt = bm.thick;
  const M = m => mat3(m, opts);
  // A face frame takes its thickness off the front of the box.
  const W = c.w, H = c.h, D = c.d - ffThick(c), tk = hasToe(c) ? p.toeKickHeight : 0, sb = tk ? toeSb(c, p) : 0;
  // 0.64.185: Frameless inset: the fronts fill the front iT of the box, so the parts inside start iT back.
  const iT = insetT(c);
  // Textures: each surface wears its pick from the Textures tab (look only; cm and the rest still give sizes).
  const L3 = (m, k) => M(texLook(m, k, c)), bk = boxKey(c), I3 = (m, k) => M(inLook(m, k, c)), cmM = I3(cm, bk), bkM = c.backMat && mat(c.backMat) ? M(bm) : finBack(c) ? I3(bm, 'inside') : L3(bm, 'inside');
  ffMeshes(c, p, m => L3(m, 'finished'), o => grp.add(o));
  let ebTag = null;
  const feet = onFeet(c, p), ffr3 = !!faceFrame(c), ebEdge0 = ffr3 ? () => {} : ebSkins3(c, o => { if (ebTag) o.userData.part = ebTag; grp.add(o); }, M, L3);
  // The band skin on a part's front edge moves with the part: it carries the part's name (set by the tagged add before it).
  const ebEdge = (...a) => ebEdge0(...a), ebT = (n, ...a) => { ebTag = n; try { ebEdge0(...a); } finally { ebTag = null; } };
  if (hasCabShape(c)) cabShape3d(c, p, t, bt, tk, feet ? tk : 0, cmM, bkM, o => grp.add(o));
  if ((cabTopShape(c) || {}).edges && typeof edgeParts3d === 'function') { const dp = buildParts(c).parts.find(q => q.cabId === c.id && / door$/.test(q.name)); edgeParts3d(c, o => grp.add(o), t, feet ? tk : 0, { box: cmM, back: bkM, door: dp ? L3(mat(dp.mat), 'doors') : cmM }); }
  else {
    // 0.58.39: a finished end (and a finished-exterior wall cabinet's bottom) shows in the finish, as the cut list cuts it
    // (same thickness only, like buildParts). It showed the cabinet material before, so an exposed side looked unfinished.
    const fmE = mat(finishMat(c)), finOk = !!fmE && fmE.id !== cm.id && Math.abs(fmE.thick - t) <= 0.07, finM = finOk ? L3(fmE, 'finished') : cmM;
    // Matching edges on the box's front (an inset box gets its finish frame below; a face frame covers the box).
    const ebBox = !iT && !ffr3;
    [[t / 2, 'L'], [W - t / 2, 'R']].forEach(([x, e]) => {
      const sm3 = finOk && !c.finished && endFinished(c, e) ? finM : cmM, sn = e === 'L' ? 'Left side' : 'Right side';
      if (tk && !feet) grp.add(tagP(sn, box3(t, tk, D - sb, sm3, x, tk / 2, (D - sb) / 2)));
      grp.add(tagP(sn, box3(t, H - tk, D, sm3, x, tk + (H - tk) / 2, D / 2)));
      if (ebBox && sm3 === cmM) ebT(sn, 'side', cm, t, H - tk, x, tk + (H - tk) / 2, D);
    });
    const botFin = finOk && c.cat === 'Wall' && ((typeof finExterior === 'function' && finExterior(c)) || effParams(c).lamBottom === 'on');
    grp.add(tagP('Bottom', box3(W - 2 * t, t, D, botFin ? finM : cmM, W / 2, tk + t / 2, D / 2)));
    if (ebBox && !botFin) ebT('Bottom', 'topbot', cm, W - 2 * t, t, W / 2, tk + t / 2, D);
    if ((c.construction || {}).top === 'stretchers') {
      const apH = sinkApronH(c, p), rsAt = rearStretcherAt(p, D, D - p.backInset - bt, bt);
      if (apH) grp.add(tagP('Sink apron', box3(W - 2 * t, apH, t, finOk && !c.finished ? finM : cmM, W / 2, H - apH / 2, D - iT - t / 2)));
      else { const az = apronStretcherZ(c, p, t); grp.add(tagP('Front stretcher', box3(W - 2 * t, t, p.stretcherWidth, cmM, W / 2, az !== null ? az : H - t / 2, D - (az !== null ? iT : 0) - p.stretcherWidth / 2)));
        if (!ffr3 && (az !== null || !iT)) ebT('Front stretcher', 'stretcher', cm, W - 2 * t, t, W / 2, az !== null ? az : H - t / 2, D - (az !== null ? iT : 0)); }
      if (!apH) grp.add(inP(tagP('Rear stretcher', box3(W - 2 * t, t, p.stretcherWidth, cmM, W / 2, H - t / 2, rsAt ? p.stretcherWidth / 2 : p.stretcherWidth / 2 + p.backInset + bt))));
    } else {
      const tM = topLook3(c, cm, M, cmM); grp.add(tagP('Top', box3(W - 2 * t, t, D, tM, W / 2, H - t / 2, D / 2))); if (ebBox) ebT('Top', 'topbot', cm, W - 2 * t, t, W / 2, H - t / 2, D);
      // 0.64.501 (Ayden 2026-12-16, Covered Bridge pantry open shelving seen from below: "those ugly wrong coloured pieces are
      // still there"): the top shows the cabinet material on top (0.64.325 rule), but its underside is the inside of the
      // cabinet: it wears the same look as the sides inside (a finished interior's finish, an Inside pick), not plain box
      // material. A thin skin under the top when the two looks differ; look only.
      if (cmM !== tM) grp.add(tagP('Top', box3(W - 2 * t, 0.02, D - 0.02, cmM, W / 2, H - t - 0.011, D / 2, false, false)));
    }
    const bkFull = backFullHeight(c, p), bkH = bkFull ? H - tk - t : H - tk - 2 * t;
    grp.add(tagP('Back', box3(W - 2 * t, bkH, bt, bkM, W / 2, tk + t + bkH / 2, p.backInset + bt / 2, false)));
  }
  // Nailers (same spots as the cut list); 3D z runs from the back (0) to the front (D).
  if (!hasCabShape(c) && !(cabTopShape(c) || {}).edges) nailerSpots(c, p, { t, bt, D, backY: D - p.backInset - bt, zIn0: tk + t, zIn1: H - t })
    .forEach(n => grp.add(inP(tagP(n.name, box3(W - 2 * t, n.z1 - n.z0, n.y1 - n.y0, cmM, W / 2, (n.z0 + n.z1) / 2, D - (n.y0 + n.y1) / 2)))));
  // 0.64.193 (Ayden 2026-12-03, Covered Bridge in inset: the box showed white round every front): an inset cabinet's
  // front edges are seen between the fronts, so they wear the fronts' finish (banded or painted with the doors).
  if (iT && !hasCabShape(c)) {
    // Ayden 2026-12-03: "we make our framless inset kind of like a faceframe so it follows the finish color rules": the
    // edges take the finish like a face frame (the finish's solid wood, else its front sheet), not the box material.
    const fr0 = computeFronts(c, p)[0], fm = mat(finishRole(c, 'solid')) || (fr0 && mat(frontStyle(c, fr0).ds.mat)) || cm, eM = L3(fm, 'finished'), e = 0.04, zf = D + 0.01 - e / 2;
    // A frame all round, top included (a sink base's apron stands back behind the fronts, so the top band is the frame too).
    [t / 2, W - t / 2].forEach(x => grp.add(box3(t, H - tk, e, eM, x, tk + (H - tk) / 2, zf)));
    grp.add(box3(W - 2 * t, t, e, eM, W / 2, tk + t / 2, zf));
    grp.add(box3(W - 2 * t, t, e, eM, W / 2, H - t / 2, zf));
  }
  // Drawer stretchers and fixed shelves between front rows (caseRails in build.js), where the cut list has them.
  { const rl = caseRails(c, p, null, t), inD0 = D - p.backInset - bt - iT, shM = I3(mat(mt.shelf) || cm, c.tex && c.tex.inside ? 'inside' : bk), bpO = blindPart(c, p, t), [sa, sb2] = bpO ? [bpO.o0, bpO.o1] : [t, W - t];
    // Named as the cut list names them (buildParts): Drawer stretcher / Door stretcher, numbered when there are more.
    const rlName = q => { const g = rl.stretchers.filter(s => !s.door === !q.door); return (q.door ? 'Door stretcher' : 'Drawer stretcher') + (g.length > 1 ? ' ' + (g.indexOf(q) + 1) : ''); };
    rl.stretchers.forEach(q => { const n = rlName(q); grp.add(tagP(n, box3(W - 2 * t, t, p.stretcherWidth, cmM, W / 2, q.z, D - iT - p.stretcherWidth / 2))); ebT(n, 'stretcher', cm, W - 2 * t, t, W / 2, q.z, D - iT); });
    // A corner's fixed shelf is cut to the inside of the corner, flush with the faces so the doors stop on it.
    if (angledCorner(c)) { rl.shelves.forEach(q => grp.add(cornerShelf3d(c, p, t, bt, q.z - t / 2, shM, 0.0625, 0))); rl.shelves.length = 0; }
    const shMat = mat(mt.shelf) || cm;
    rl.shelves.forEach(q => { const n = `Fixed shelf ${q.row + 1}`; grp.add(inP(tagP(n, box3(sb2 - sa, t, Math.max(1, inD0 - 0.0625), shG3(shM, sb2 - sa, inD0), (sa + sb2) / 2, q.z, p.backInset + bt + Math.max(1, inD0 - 0.0625) / 2)))); if (!(c.tex && c.tex.inside)) ebT(n, 'shelf', shMat, sb2 - sa, t, (sa + sb2) / 2, q.z, p.backInset + bt + Math.max(1, inD0 - 0.0625)); });
    [...drawerPartitions(c, p, computeFronts(c, p), t, rl), ...blindPieces(c, p, t, rl)].forEach(q => { grp.add(box3(t, q.z1 - q.z0, inD0 - 0.0625, cmM, q.x + t / 2, (q.z0 + q.z1) / 2, D - iT - (inD0 - 0.0625) / 2)); ebEdge('divider', cm, t, q.z1 - q.z0, q.x + t / 2, (q.z0 + q.z1) / 2, D - iT); }); }
  if (tk && p.toeSkin !== 'off') { if (angledCorner(c)) cornerToe3d(c, tk, sb, t, grainAcross3(L3(toeMat(c, mt) || cm, 'toe')), o => grp.add(o)); else { const te = toeEnds(c), tm3 = grainAcross3(L3(toeMat(c, mt) || cm, 'toe'));
    // 0.64.458: mitered to an angled neighbour's skin (toeEnds in build.js): drawn as its outline, the toe height tall.
    // 0.64.737: an arched skin that only runs on under a filler (no miter) keeps its arch over the cabinet; its foot widens.
    const ta0 = toeArchOf(c, p), straight = te && !(te.a0 > 0.05) && !(te.a1 > 0.05) && Math.abs(te.f0 - te.b0) < 1e-3 && Math.abs(te.f1 - te.b1) < 1e-3;
    if (te && !(ta0 && straight)) { const zf = D - sb, zb = zf - (toeMat(c, mt) || cm).thick, poly = [[te.f0, zf], [te.f1, zf], [te.b1, zb], [te.b0, zb]];
      const gq = new THREE.ExtrudeGeometry(new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, z))), { depth: tk, bevelEnabled: false });
      const me = new THREE.Mesh(extrudeUV3(gq, tm3, true), tm3); me.rotation.x = Math.PI / 2; me.position.set(0, tk, 0);
      if (!R3) me.add(new THREE.LineSegments(new THREE.EdgesGeometry(gq), edgeMat3()));
      grp.add(tagP(feet ? 'Toe skin' : 'Toe kick', me)); }
    else { const ta = ta0, x0 = te ? te.f0 : 0, x1 = te ? te.f1 : W;
      if (!ta) grp.add(tagP(feet ? 'Toe skin' : 'Toe kick', box3(W, tk, t, tm3, W / 2, tk / 2, D - sb - t / 2)));
      else { // 0.64.508: arched between two feet (toeArchOf).
        const sh = new THREE.Shape(), a = ta.foot, b = W - ta.foot, n = 24; sh.moveTo(x0, 0); sh.lineTo(a, 0);
        for (let i = 1; i < n; i++) { const u = i / n; sh.lineTo(a + (b - a) * u, ta.rise * Math.sin(Math.PI * u)); }
        sh.lineTo(b, 0); sh.lineTo(x1, 0); sh.lineTo(x1, tk); sh.lineTo(x0, tk); sh.lineTo(x0, 0);
        const gq = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: 1 }), me = new THREE.Mesh(extrudeUV3(gq, tm3), tm3);
        me.position.set(0, 0, D - sb - t); if (!R3) me.add(new THREE.LineSegments(new THREE.EdgesGeometry(gq, 30), edgeMat3()));
        grp.add(tagP(feet ? 'Toe skin' : 'Toe kick', me)); } } } }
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
  const fronts = computeFronts(c, p), lay = interiorLayout(c, p, fronts), in0 = grp.children.length;
  // 0.64.210: a cabinet's own shelf material (2" W1 oak) shows its own wood, not the Inside pick (a T&G back).
  const inD = D - p.backInset - bt - iT, sm = !mt.shelfTry && mat(c.shelfMat) ? M(mat(c.shelfMat)) : I3(mat(mt.shelf) || cm, c.tex && c.tex.inside ? 'inside' : bk), sT = (!mt.shelfTry && mat(c.shelfMat) || {}).thick || t;
  // shelves, split by a divider when there is one
  // Pocket doors: the shelves stop at the pocket panels (pocket.js).
  const pk3 = lay.pocket, pxL = t + (pk3 ? pk3.wL : 0), pxR = W - t - (pk3 ? pk3.wR : 0);
  const bpS = blindPart(c, p, t), spans = bpS ? [[bpS.o0, bpS.o1]] : lay.divX !== null ? [[pxL, lay.divX - t / 2], [lay.divX + t / 2, pxR]] : [[pxL, pxR]];
  if (pk3) [pk3.L, pk3.R].filter(Boolean).forEach(s => grp.add(box3(t, s.z1 - s.z0, inD - 0.0625, cmM, s.x, (s.z0 + s.z1) / 2, p.backInset + bt + (inD - 0.0625) / 2)));
  // A shelf cut from the box material gets the matching band on its front edge too (not one with an Inside pick: it shows that).
  const smat = (!mt.shelfTry && mat(c.shelfMat)) || mat(mt.shelf) || cm, shEdge = (w, x, z) => ebEdge('adjShelf', smat, w, sT, x, z, p.backInset + bt + inD - p.shelfFrontSetback);
  if (angledCorner(c)) shelfHeights(lay, Math.max(0, p.shelfCount | 0)).forEach(z => grp.add(cornerShelf3d(c, p, t, bt, z, sm)));
  else shelfHeights(lay, Math.max(0, p.shelfCount | 0)).forEach(z => spans.forEach(([a, b], si) => { const n = spans.length > 1 ? (si ? 'Adjustable shelf (right)' : 'Adjustable shelf (left)') : 'Adjustable shelf';
    grp.add(tagP(n, box3(b - a - 0.06, sT, inD - p.shelfFrontSetback, shG3(sm, b - a, inD), (a + b) / 2, z + sT / 2, p.backInset + bt + (inD - p.shelfFrontSetback) / 2))); ebTag = n; try { shEdge(b - a - 0.06, (a + b) / 2, z + sT / 2); } finally { ebTag = null; } }));
  if (!angledCorner(c)) colShelves(lay).forEach(q => { grp.add(box3(q.x1 - q.x0 - 0.06, sT, inD - p.shelfFrontSetback, shG3(sm, q.x1 - q.x0, inD), (q.x0 + q.x1) / 2, q.z + sT / 2, p.backInset + bt + (inD - p.shelfFrontSetback) / 2)); shEdge(q.x1 - q.x0 - 0.06, (q.x0 + q.x1) / 2, q.z + sT / 2); });
  // 0.63.74: openings split inside: partitions, fixed shelves and their adjustable shelves (intsplit.js).
  if (lay.inner && typeof inDrawParts === 'function') inDrawParts(lay).forEach(q => {
    if (q.kind === 'part') { grp.add(box3(t, q.z1 - q.z0, inD - 0.0625, cmM, q.x0 + t / 2, (q.z0 + q.z1) / 2, p.backInset + bt + (inD - 0.0625) / 2)); ebEdge('divider', cm, t, q.z1 - q.z0, q.x0 + t / 2, (q.z0 + q.z1) / 2, p.backInset + bt + inD - 0.0625); }
    else if (q.kind === 'fixed') { const qt = q.z1 - q.z0; grp.add(box3(q.x1 - q.x0, qt, Math.max(1, inD - 0.0625), shG3(sm, q.x1 - q.x0, inD), (q.x0 + q.x1) / 2, q.z0 + qt / 2, p.backInset + bt + Math.max(1, inD - 0.0625) / 2)); if (!(c.tex && c.tex.inside)) ebEdge('shelf', smat, q.x1 - q.x0, qt, (q.x0 + q.x1) / 2, q.z0 + qt / 2, p.backInset + bt + Math.max(1, inD - 0.0625)); }
    else { const qt = q.z1 - q.z0; grp.add(box3(q.x1 - q.x0 - 0.06, qt, inD - p.shelfFrontSetback, shG3(sm, q.x1 - q.x0, inD), (q.x0 + q.x1) / 2, q.z0 + qt / 2, p.backInset + bt + (inD - p.shelfFrontSetback) / 2)); shEdge(q.x1 - q.x0 - 0.06, (q.x0 + q.x1) / 2, q.z0 + qt / 2); }
  });
  // 0.64.703: a shoe fence on each shelf it stands on (shoeFences in build.js): a rod across the opening over the shelf's
  // front, on a post at each end screwed to the sides.
  if (!angledCorner(c)) { const fm = R3 ? metal3('#b9bec2') : flat3('#b9bec2'), zf = p.backInset + bt + inD - p.shelfFrontSetback - SHOE_FENCE_IN, r = SHOE_FENCE_ROD;
    shoeFences(lay, Math.max(0, p.shelfCount | 0), sT).forEach(q => { const w = q.x1 - q.x0 - 0.12;
      grp.add(tagP('Shoe fence', box3(w, r, r, fm, (q.x0 + q.x1) / 2, q.z + SHOE_FENCE_UP, zf, false)));
      [q.x0 + 0.06 + r / 2, q.x1 - 0.06 - r / 2].forEach(x => grp.add(tagP('Shoe fence', box3(r, SHOE_FENCE_UP + r / 2, r * 1.6, fm, x, q.z + (SHOE_FENCE_UP + r / 2) / 2, zf, false)))); }); }
  if (lay.divX !== null) { grp.add(tagP('Vertical divider', box3(t, lay.zIn1 - lay.zIn0, inD, cmM, lay.divX, (lay.zIn0 + lay.zIn1) / 2, p.backInset + bt + inD / 2))); ebT('Vertical divider', 'divider', cm, t, lay.zIn1 - lay.zIn0, lay.divX, (lay.zIn0 + lay.zIn1) / 2, p.backInset + bt + inD); }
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
    const bkH = bx.full ? bx.h : Math.max(0.5, bx.h - bx.rec - bx.bt), u = bx.u, bz = bx.z + bx.rec + bx.bt / 2;
    if (!u) {
      g.add(box3(w - 2 * bx.st, bkH, bx.st, sM, cx, bx.z + bx.h - bkH / 2, zb + bx.st / 2));
      g.add(box3(w - 2 * bx.st, bx.bt, bx.d - bx.st, bM, cx, bz, zb + (bx.d - bx.st) / 2, false));
      return;
    }
    // A plumbing drawer (plumbNotch in build.js): the back either side of the notch, the notch's inner sides and back,
    // and the bottom around it (in front of the notch, then each side of it back to the box back).
    const xa = bx.x0 + u.a, xb = bx.x0 + u.b, zf = zb + u.d, xL = bx.x0 + bx.st, xR = bx.x1 - bx.st;
    [[xL, xa], [xb, xR]].forEach(([p, q]) => q - p > 0.01 && g.add(box3(q - p, bkH, bx.st, sM, (p + q) / 2, bx.z + bx.h - bkH / 2, zb + bx.st / 2)));
    [xa + bx.st / 2, xb - bx.st / 2].forEach(x => g.add(box3(bx.st, bx.h, u.d - bx.st, sM, x, bx.z + bx.h / 2, zb + (u.d - bx.st) / 2)));
    g.add(box3(u.w, bx.h, bx.st, sM, (xa + xb) / 2, bx.z + bx.h / 2, zf - bx.st / 2));
    g.add(box3(w - 2 * bx.st, bx.bt, bx.front - bx.st - zf, bM, cx, bz, (zf + bx.front - bx.st) / 2, false));
    [[xL, xa + bx.st / 2], [xb - bx.st / 2, xR]].forEach(([p, q]) => q - p > 0.01 && g.add(box3(q - p, bx.bt, u.d - bx.st, bM, (p + q) / 2, bz, zb + bx.st + (u.d - bx.st) / 2, false)));
  };
  const ix0 = pxL + lay.spacer, ix1 = pxR - lay.spacer, idx = (ix1 - ix0);
  // 0.64.657: a bin or pull-out on one side of the divider gets that side's width.
  const binX = q => q.side ? [q.x0 + (q.x0 <= lay.x0 + 1e-6 ? lay.spacer : 0), q.x1 - (q.x1 >= lay.x0 + lay.inW - 1e-6 ? lay.spacer : 0)] : [ix0, ix1];
  if (lay.spacer && lay.rollouts.length) [pxL + lay.spacer / 2, pxR - lay.spacer / 2].forEach(x => grp.add(box3(lay.spacer, 2.5, inD, cmM, x, lay.rollouts[0].z + 1.25, p.backInset + bt + inD / 2)));
  // Roll-outs on the cabinet's runner, sized like their cut parts (buildParts): the runner length deep, opening less the runner's allowance wide.
  const sl3 = hwPick(cabSet(c, 'slide'), 'slide'), nom3 = sl3 && nominalFor(sl3, inD), rbm = mat(dmt.bottom) || bm, rsm = mat(dmt.sides) || cm;
  // 0.64.454 (Ayden 2026-12-16: "pulling out the inside trays would be cool"): each roll-out is its own group that slides
  // out on its runner once the door in front of it is open (moveFront, kind 'rollout'), and back in before it shuts. It
  // follows that door (fk: the door's key), so opening one door of a pair in Walk brings out what is behind the pair.
  const roDoor = ro => fronts.find(f => f.type === 'door' && !f.face && f.z0 <= ro.z + ro.h / 2 && f.z1 >= ro.z + ro.h / 2);
  // 0.64.591 (Ayden 2026-12-19, Covered Bridge #115: "in walk mode the trash should open and the drawer needs to be clicked
  // to bring it open"): a roll-out with no door in front of it (a hidden drawer over a waste bin, behind the bin's front)
  // is a front of its own (key ro<i>:0:rollout): opening the front beside it leaves it in, and a tap on it pulls it out.
  lay.rollouts.forEach((ro, ri) => {
    const rg = new THREE.Group(), into = { add: o => rg.add(o) }, dF = roDoor(ro);
    // 0.64.657: a roll-out on one side of the divider fills that side (the hinge spacer only on the cabinet's side).
    const rx0 = ro.x0 !== undefined ? ro.x0 + (ro.x0 <= lay.x0 + 1e-6 ? lay.spacer : 0) : ix0, rx1 = ro.x1 !== undefined ? ro.x1 - (ro.x1 >= lay.x0 + lay.inW - 1e-6 ? lay.spacer : 0) : ix1, rdx = rx1 - rx0;
    if (ro.designed || !nom3) trayBox(rx0 + 0.5, rx1 - 0.5, ro.z, ro.h, inD - 1.5, p.backInset + bt + 0.5, into);
    else {
      const ow = rdx - sl3.widthDeductMM * MM, x0 = rx0 + (rdx - ow) / 2;
      cutBox({ x0, x1: x0 + ow, z: ro.z, h: ro.h, d: nom3, st: rsm.thick, bt: rbm.thick, rec: sl3.bottomRecessMM * MM, front: D, side: rsm, bottom: rbm, full: !!drawerBoxBuild(dmt, rsm.thick, rbm.thick, 0, 0, nom3, ow, ro.h).type }, into);
    }
    // Drawn as box parts, as before (the Drawer boxes layer is the drawers').
    rg.children.forEach(o => { delete o.userData.layer; });
    rg.userData.open = { kind: 'rollout', out: Math.min(drawerTravel(c), (nom3 || inD - 1.5) * 0.9), ...(dF ? { f: dF, fk: frontAddr(dF) } : { fk: 'ro' + ri + ':0:rollout', own: 1 }) };
    grp.add(rg);
  });
  lay.trays.forEach(tr => { const ta = tr.x0 !== undefined ? tr.x0 : t, tb = tr.x1 !== undefined ? tr.x1 : W - t; for (let i = 1; i <= tr.n; i++) grp.add(box3(tr.thick || 0.25, tr.z1 - tr.z0 - 1, inD - 1, c.finInt ? I3(bm, 'inside') : M(bm), ta + (tb - ta) * i / (tr.n + 1), (tr.z0 + tr.z1) / 2, p.backInset + bt + (inD - 1) / 2)); });
  // 0.64.341: a bin or pull-out linked to fronts (linkFronts, rideF = the leading front) goes in that front's group after
  // the fronts are built, so it slides out with them as one, on its own frame.
  const rideIns = [], insInto = q => q.rideF !== undefined ? { add: o => rideIns.push([q.rideF, o]) } : grp;
  // One can for a single bin, two side by side for a double (the default waste bin is a double).
  // 0.64.590: Can height (it.canH, Covered Bridge #115 "the taller cans") sets the cans and the frame that holds them.
  lay.bins.forEach(bn => { const [ix0, ix1] = binX(bn), idx = ix1 - ix0, canH = +((c.inserts || [])[bn.ins] || {}).canH || 0, bh = Math.min(canH > 0 ? canH : 20, bn.z1 - bn.z0 - 2), one = /single|\(1\)|1 can/i.test(((c.inserts || [])[bn.ins] || {}).name || ''), g = insInto(bn);
    if (bn.rideF !== undefined) { const fl = 0.5; g.add(box3(idx - 1, fl, inD - 1.5, flat3('#8d949a'), ix0 + idx / 2, bn.z0 + 0.5 + fl / 2, p.backInset + bt + (inD - 1.5) / 2 + 0.75)); }
    // 0.64.500 (Ayden 2026-12-16: "grab the double from the mozaik files and use that model"): a waste bin made from Mozaik's
    // parts (Trash Blum 563 (Double)/(Single), the CNC Trash Pullout) is drawn as that model: its wood box on the guides and
    // its top with the cans hung in its cut-outs.
    const bi = (typeof intItemOf === 'function' && intItemOf((c.inserts || [])[bn.ins])) || {};
    if ((bi.parts || []).length && typeof mozBin3d === 'function') return mozBin3d(bi, one, { x0: ix0, x1: ix1, z0: bn.z0, z1: bn.z1, back: p.backInset + bt, d: inD, canH }, M(rsm), o => g.add(o));
    const wx = typeof woodBinFrame3d === 'function' && bi.model === 'woodtrash';   // 0.64.422 wood frame (woodins.js)
    if (wx) woodBinFrame3d(ix0 + 0.25, ix1 - 0.25, bn.z0 + 0.5, p.backInset + bt + 0.5, p.backInset + bt + inD - 0.5, o => g.add(o));
    (one ? [0.5] : [0.27, 0.73]).forEach(k => g.add(box3(idx * (one ? 0.6 : 0.42), bh - (wx ? 0.6 : 0), inD * 0.7, flat3(wx ? '#b9bec2' : '#8d949a'), ix0 + idx * k, bn.z0 + bh / 2 + 0.5 + (bn.rideF !== undefined ? 0.5 : 0) + (wx ? 0.6 : 0), p.backInset + bt + inD * 0.45))); });
  // On a corner the susan sits in the corner of the L, pie cut on a 90° corner.
  const lzAt = angledCorner(c) ? cornerSusan(c, p, t, bt) : null;
  (lay.pulls || []).forEach(pl => { const [ix0, ix1] = binX(pl), idx = ix1 - ix0, wi = (typeof intItemOf === "function" && intItemOf((c.inserts || [])[pl.ins])) || {}, wm = wi.model, g = insInto(pl);
    // 0.64.422: a wood pull-out or pantry (woodins.js) is drawn as its maple frame and shelves, its own width (minW), centered.
    const ww = +wi.minW > 0 ? Math.min(idx - 1, +wi.minW - 0.5) : idx - 1;
    // 0.64.599 (Ayden 2026-12-19, Covered Bridge #103 peg board: "still a gap between the cork cabinet and door"): a pull-out
    // that rides its door (linked, rideF) is screwed to the door's back, so it runs out to it; it stopped at the box's inside
    // front, an inch and a half short. One reach for every riding pull-out (wood, peg board, Mozaik's parts).
    const pzf = pl.rideF !== undefined ? c.d + frontOff(c) : p.backInset + bt + inD - 0.5, pd = pzf - (p.backInset + bt);
    // 0.64.500: a pull-out made from Mozaik's parts (the _PAC Spice pull-outs) is drawn as what its parts make (woodins.js mozPullOut3d; 0.64.521: it was also named mozPull3d, the name of the Mozaik drawer pull, so it replaced that one and every Mozaik cabinet with drawers stopped the 3D build).
    if (!wm && (wi.parts || []).length && typeof mozPullOut3d === 'function') return mozPullOut3d(wi, { x0: ix0, x1: ix1, z0: pl.z0, z1: pl.z1, back: p.backInset + bt, d: pl.rideF !== undefined ? pd + 0.25 : inD }, M(rsm), o => g.add(o));
    if (wm && typeof woodPull3d === 'function' && /^(woodpo|woodut|pantry|pegfill)$/.test(wm)) return woodPull3d(wm, ix0 + (idx - ww) / 2, ix0 + (idx + ww) / 2, pl.z0 + 0.5, pl.z1 - 0.5, p.backInset + bt + 0.5, pzf, o => g.add(o));
    g.add(box3(idx * 0.4, pl.z1 - pl.z0 - 2, inD * 0.85, flat3('#9aa1a7'), ix0 + idx / 2, (pl.z0 + pl.z1) / 2, p.backInset + bt + inD * 0.45)); });
  lay.lazy.forEach(lz => { const r = lzAt ? lzAt.r : Math.min(W - 2 * t, inD) / 2 - 0.75; [0.3, 0.72].forEach(k => { const m = new THREE.Mesh(lzAt && lzAt.pie !== null ? new THREE.CylinderGeometry(r, r, 0.6, 40, 1, false, lzAt.pie, Math.PI * 1.5) : new THREE.CylinderGeometry(r, r, 0.6, 40), flat3('#d9cfbf')); m.position.set(lzAt ? lzAt.cx : W / 2, lz.z0 + (lz.z1 - lz.z0) * k, lzAt ? lzAt.cz : p.backInset + bt + inD / 2); grp.add(m); }); });
  // Everything from the shelves to the lazy susans above is inside the box (inP).
  for (let i = in0; i < grp.children.length; i++) grp.children[i].userData.inside = true;
  const cornerPivots = [], hwOn = typeof hw3dOn === 'function' && hw3dOn(opts), frontGs = [];
  // 0.64.753: the part of the face a Grain match cabinet's fronts cover (the one panel they are cut from).
  const gmF = c.grainMatch ? fronts.filter(f => f.type !== 'open' && !f.face) : [];
  const gmSpan = gmF.length ? { x0: Math.min(...gmF.map(f => f.x0)), z0: Math.min(...gmF.map(f => f.z0)), x1: Math.max(...gmF.map(f => f.x1)), z1: Math.max(...gmF.map(f => f.z1)) } : null;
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
    frontGs[fi] = fg;
    const pp0 = pullPlacement(c, f), pp = pp0 && !(typeof pullCovered === 'function' && pullCovered(c, f, pp0)) ? pp0 : null;
    // 0.64.223 (Ayden 2026-12-04: "notch the drawers, make the actual shape missing"): a slab front with a U notch is
    // cut: the front is its outline with the notch taken out of the top edge, so you see through it to the box.
    const cutN = !!(pp && pp.hw.notch && !framed);
    if (cutN) {
      const np = notchPts(pp.hw).map(([x, y]) => [fw / 2 + x, fh + y]).reverse();
      add(piece3([[0, 0], [fw, 0], [fw, fh], ...np, [0, fh]], ft, fmM, false, f.x0, f.z0, D));
    } else doorMeshes(ds, framed, f, ft, fmM, L3(mat(ds.panelMat) || fm, fk), D, add, c.dins && typeof dinsHoles === 'function' ? dinsHoles(c, f, fronts, ds, framed) : null, c.grainMatch);
    if (c.grainMatch) grainMatch3(fg, c.grainMatch === 'h' && cutN, gmSpan);
    if (pp) {
      const L = Math.max(pp.hw.lengthMM * MM, 1), pm = pullMat3(pullColor(c, pp.hw), pp.hw);
      const px = f.x0 + pp.x, py = f.z0 + pp.z, pz = D + ft + 0.55;
      if (pp.hw.notch && cutN) { /* cut into the front above */ }
      else if (pp.hw.notch) {
        // The U notch reads as the shadowed cut into the top of the front.
        const sh = new THREE.Shape(notchPts(pp.hw).map(([x, y]) => new THREE.Vector2(x, y))), nm = new THREE.Mesh(new THREE.ShapeGeometry(sh), flat3('#34302b'));
        nm.position.set(f.x0 + fw / 2, f.z1 - 0.01, D + ft + 0.03); add(nm, 'pulls');
      // 0.64.319: every spot (two knobs on a wide drawer: pullSpots).
      // 0.64.490: each pull in its own shape (pullshape.js: bar on posts, knob, cup, bail, ring, latch).
      } else pullSpots(pp).forEach(q => add(pullMesh3(q.hw, q.vertical, pm, f.x0 + q.x, f.z0 + q.z, D + ft, q.turn), 'pulls'));
    }
    // 0.64.688: a door grill or screen (doorins.js), on the door's face, its viewing door on the back.
    if (c.dins && typeof dins3dFront === 'function') dins3dFront(c, f, fronts, ds, framed, ft, D, add);
    if (hwOn && typeof hw3dFront === 'function') hw3dFront(c, p, f, ft, D, add, o => host.add(o));
    if (f.type === 'drawer' && f.face) host.add(fg);
    else if (f.type === 'drawer') {
      // The box as it is cut (drawerBoxAt in build.js): runner length, width and height, bottom let in its recess.
      const bx = typeof drawerBoxAt === 'function' && drawerBoxAt(c, p, f);
      if (bx) { cutBox(bx, fg); if (typeof woodIns3d === 'function') woodIns3d(c, f, bx, fg, m => L3(m, 'drawerBox')); }
      else if (f.insIdx !== undefined) { /* 0.64.341: on a bin's frame, the bin goes in this group (rideIns) */ }
      else {
        const bl = blindCorner(c), fo = f.open && !bl, ox0 = fo ? f.open.x0 : f.n > 1 || bl ? f.x0 + 0.5 : t + 0.5, ox1 = fo ? f.open.x1 : f.n > 1 || bl ? f.x1 - 0.5 : W - t - 0.5, bd = Math.min(inD - 1, 21);
        trayBox(ox0 + 0.2, ox1 - 0.2, Math.max(f.z0, tk + t) + 0.5, Math.max(2.5, fh - 2.5), bd, D - ffThick(c) - bd, fg);
      }
      fg.userData.open = { kind: 'drawer', f, fk: frontAddr(f) };
      host.add(fg);
    } else if (f.type === 'door') {
      // An overlay hinge turns the door about its front hinge-side corner, so at 90° it stands in front of the
      // cabinet side instead of swinging out past it into the next door.
      // A bi-fold's second door turns about a point halfway through the other door's thickness at the inside corner, so
      // straightened it lines up with that door (cornerFoldPivot, 0.63.72).
      // 0.64.317: a lift-up door (hinged at the top) turns up and out about its top front edge, like a lid.
      if (f.hinge === 'T' && !f.face) {
        const pz = D + ft, py = f.z1, pivot = new THREE.Group();
        pivot.position.set(0, py, pz); fg.position.set(0, -py, -pz); pivot.add(fg);
        pivot.userData.open = { kind: 'lid', max: LIFT_OPEN, f, fk: frontAddr(f) };
        host.add(pivot); return;
      }
      const fold = f.face && cornerFoldDoor(c, f), hx = fold ? cornerFoldPivot(f, ft) : f.hinge === 'R' ? f.x1 : f.x0, pz = D + (fold ? ft / 2 : ft), pivot = new THREE.Group();
      pivot.position.set(hx, 0, pz); fg.position.set(-hx, 0, -pz); pivot.add(fg);
      // A bi-fold's second door turns the other way from a plain door: it straightens out of the L (0.63.72).
      pivot.userData.open = { kind: 'door', sign: (f.hinge === 'R' ? 1 : -1) * (fold ? -1 : 1), f, fk: frontAddr(f) };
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
  // 0.64.341: a front linked to another (linkFronts in build.js) is fastened to it, so it swings or slides with it.
  rideIns.forEach(([i, o]) => { o.userData.layer = o.userData.layer || 'drawerBox'; o.userData.inside = true; (frontGs[i] || grp).add(o); });
  if (fronts.some(f => f.ride !== undefined)) {
    grp.updateMatrixWorld(true);
    fronts.forEach((f, fi) => { const a = frontGs[fi], b = frontGs[f.ride]; if (f.ride !== undefined && a && b && a !== b) b.attach(a); });
  }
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
  const flm = mat(fillerMat(c)) || cm, flM = L3(flm, 'finished'), fo = frontOff(c);
  fillersMade(c).forEach(fl => {
    const fz = c.cat === 'Wall' ? 0 : fillerToe(c, fl.end), x0 = fl.end === 'L' ? -fl.gap - (pL ? pt : 0) : W + (pR ? pt : 0), fh = H + (fl.h || c.h) - c.h - fz, fy0 = fz;
    grp.add(box3(fl.gap, fh, flm.thick, flM, x0 + fl.gap / 2, fy0 + fh / 2, D + fo + flm.thick / 2));
    // 0.64.737 (Ayden 2026-12-28: "the filler is on the right but is a left side filler"): the return stands against the
    // cabinet's side (or its end panel), like the Mozaik filler it is cut as (mozFillerParts: BTH Left's return on its right,
    // Right's on its left), so the face is free to be scribed to the wall. Both ends drew it at the wall.
    const rt = Math.min(fl.gap, flm.thick);
    grp.add(box3(rt, fh, FILLER_RET, flM, fl.end === 'L' ? x0 + fl.gap - rt / 2 : x0 + rt / 2, fy0 + fh / 2, D + fo - FILLER_RET / 2));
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
  // 0.64.317: 'F' / 'B' = a panel standing along its wall showing its front / its back: d is its width along x.
  if (sd === 'F') { g.position.set(xIn, y0, z0); add(g); return true; }
  if (sd === 'B') { g.rotation.y = Math.PI; g.position.set(xIn + d, y0, z0 + pt); add(g); return true; }
  g.rotation.y = sd === 'L' ? -Math.PI / 2 : Math.PI / 2;
  g.position.set(xIn, y0, sd === 'L' ? z0 : z0 + d);
  add(g); return true;
}
// Frame, panels and design grooves of one front, from the door designer's layout. z = D is the cabinet front.
// 0.64.754 Grain match (Ayden 2026-12-30: "is theere no way to set grain match?"): the cabinet's Grain match pick (Face tab)
// only named the fronts on the door order; each front still drew its picture from its own corner, so every drawer in a stack
// showed the same piece of wood. A matched cabinet's fronts now take the wood where they sit on one panel the size of the
// face (front faces' UVs from the cabinet's x and height, in the picture's inches), so the grain runs on from front to
// front across the gaps, as if cut in order from one sheet. Rails cut with their grain across (piece3 across) keep theirs.
// turn: a notched slab (cut by piece3 from the plain material) is turned here for Horizontal; the rest turn in doorMeshes.
// span (Ayden 2026-12-30 on the first pictures: "its not grain matched", "the grain has to line up over the pieces to look
// like one coninous piece"): Realistic's veneer shuffle (below) still moved each front on its own, and the picture repeated every k inches (24" on
// Walnut on Ash), so a 36" face showed blocks of the same wood side by side. A matched face now takes ONE copy of the
// picture over the fronts' whole span, like one flitch: k inches where the face is smaller, stretched evenly to the
// face's longer side where it is bigger (no repeats, so no blocks).
function grainMatch3(fg, turn, span) {
  fg.updateMatrixWorld(true);
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  fg.traverse(o => {
    const m = o.isMesh && !Array.isArray(o.material) && o.material, g = m && o.geometry;
    if (!m || !m.userData || !m.userData.texScale || o.userData.across || !g || !g.attributes.uv || !g.attributes.normal) return;
    const k = Math.max(m.userData.texScale, span ? Math.max(span.x1 - span.x0, span.z1 - span.z0) : 0), sx = span ? span.x0 : 0, sz = span ? span.z0 : 0, gg = g.clone(), pos = gg.attributes.position, nr = gg.attributes.normal, uv = gg.attributes.uv;
    nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < uv.count; i++) {
      n.fromBufferAttribute(nr, i).applyMatrix3(nm); if (Math.abs(n.z) < 0.5 * n.length()) continue;
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); uv.setXY(i, (v.x - sx) / k, (v.y - sz) / k);
    }
    // veneerShuffle3 (0.64.266) moves each Realistic wood part to its own spot of the picture, which broke the match
    // apart again (each front shifted on its own): a matched front keeps the panel's spot.
    uv.needsUpdate = true; gg.userData.vShuf = true; o.geometry = gg;
    if (turn && !m.userData.turned) o.material = grainAcross3(m);
  });
}
function doorMeshes(ds, framed, f, ft, fmM, panelM, D, add, holes, gm) {
  const fw = f.x1 - f.x0, fh = f.z1 - f.z0, lay = doorLayout(ds, fw, fh, framed), X = x => f.x0 + x, Z = z => f.z0 + z;
  const box = (x0, z0, x1, z1, d, zc, m, edges) => add(box3(x1 - x0, z1 - z0, d, m, X((x0 + x1) / 2), Z((z0 + z1) / 2), zc, edges));
  // 0.64.277 (Ayden 2026-12-07: "all maple should be that way"): a framed door's stiles and rails are solid straight-grain wood;
  // its panels (and a routed door's fields) keep the rotary veneer look. Look only.
  const fmP = fmM; if (framed && R3 && typeof veneerFrameMat3 === 'function') fmM = veneerFrameMat3(fmM);
  // 0.64.754: a cabinet with Grain match Horizontal runs its slabs' and panels' grain level (the frame keeps its own).
  const acr = panelAcross(ds, framed) || gm === 'h', pM = mm => acr ? grainAcross3(mm) : mm;
  if (!framed) {
    // 0.64.688: a hole cut through it (a door grill's, doorins.js) is cut through the drawn door too, so you see in
    if (holes && holes.length) add(piece3([[0, 0], [fw, 0], [fw, fh], [0, fh]], ft, pM(fmM), false, f.x0, f.z0, D, holes));
    else add(box3(fw, fh, ft, pM(fmM), f.x0 + fw / 2, f.z0 + fh / 2, D + ft / 2));
  } else {
    // 0.64.272 (Ayden 2026-12-07: "a lot of the regular door rails dont split like traditional doors and dont have the grain
    // follow the rails"): a wood-look frame (a stained or clear wood picture in Realistic) is drawn as stiles and rails with
    // the rails' grain across, like a real five-piece wood door. Painted HDM/MDF stays one solid piece (0.64.20).
    const woodLook = R3 && fmM && fmM.userData && !!fmM.userData.veneer;
    const routed = cncFramed(ds), one = onePieceFrame(ds) && !woodLook, pd = routed ? Math.min(ds.pocketDepth, ft * 0.6) : ft * 0.5;
    if (one && !R3) {
      // One piece: outline of the whole door, frame at full thickness, fields recessed.
      const ol = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(fw, fh, ft)), edgeMat3()); ol.position.set(f.x0 + fw / 2, f.z0 + fh / 2, D + ft / 2); add(ol);
    }
    // Realistic: rails (wider than tall) run their grain across, like a real five-piece door.
    // 0.64.20: a shop-made HDM/MDF frame is one solid piece (onePieceFrame), so no joints show where stiles meet rails.
    if (one && lay.frame.length) add(frame3(lay, fw, fh, ft, fmM, f.x0, f.z0, D));
    // 0.64.45: a mitered bought door: each outside piece runs to the corner on a 45° line, rails with the grain across.
    else if (miterFrame(ds)) framePolys(ds, lay, fw, fh).forEach(p => add(piece3(p.pts, ft, fmM, p.kind === 'rail' || p.kind === 'midrail', f.x0, f.z0, D)));
    // 0.64.280: an arched rail is one piece, its inside edge cut along the arch (was a narrow rail with the shoulders added on).
    else if (railArchOf(ds)) framePolys(ds, lay, fw, fh).forEach(p => p.arch ? add(piece3(p.pts, ft, fmM, true, f.x0, f.z0, D)) : box(p.pts[0][0], p.pts[0][1], p.pts[2][0], p.pts[2][1], ft, D + ft / 2, (p.kind === 'rail' || p.kind === 'midrail') ? grainAcross3(fmM) : fmM, true));
    else lay.frame.forEach(m => box(m.x0, m.z0, m.x1, m.z1, ft, D + ft / 2, (m.kind === 'rail' || m.kind === 'midrail') ? grainAcross3(fmM) : fmM, !one));
    const arches = archGeom(ds, lay, fh);
    lay.fields.forEach(fl => {
      // 0.64.58: a dropped panel (Lewis P1 Dropped scoop) sits deep in the frame with a scoop falling to it from the frame.
      if (droppedPanel(ds, fl) && !routed) { const g = arches.find(a => a.fl === fl); return add(dropPanel3(g ? g.out : [[fl.x0, fl.z0], [fl.x1, fl.z0], [fl.x1, fl.z1], [fl.x0, fl.z1]], ft, pM(panelM), f.x0, f.z0, D)); }
      const w = fl.x1 - fl.x0, h = fl.z1 - fl.z0, r = Math.min(ds.raiseW, w / 2 - 0.5, h / 2 - 0.5);
      // 0.64.280: a shaped opening: the frame (one piece or not) fills round the shape, and what is in it takes the shape.
      if (fl.out && !one && !fl.arch) add(shapeFill3(fl, ft, fmM, f.x0, f.z0, D));
      if (isInlay(fl.pt)) {
        const g = fl.out || inlayMat3(fl.pt).userData.texScale ? piece3(fl.out || [[fl.x0, fl.z0], [fl.x1, fl.z0], [fl.x1, fl.z1], [fl.x0, fl.z1]], 0.15, inlayMat3(fl.pt), false, f.x0, f.z0, D + ft * 0.4 - 0.075)
          : box3(w, h, 0.15, inlayMat3(fl.pt), X((fl.x0 + fl.x1) / 2), Z((fl.z0 + fl.z1) / 2), D + ft * 0.4, false);
        add(g); g.userData.layer = 'glass'; return;
      }
      if (fl.pt === 'open') return;
      if (fl.out) { const back = routed ? ft - pd : 0.25; return add(piece3(fl.out, back, pM(routed ? fmP : panelM), false, f.x0, f.z0, routed ? D : D + ft * 0.35 - back / 2)); }
      // 0.64.75: a bevelled inside edge (Shaker bevel) slopes from the frame's face down the pocket depth, bevelW in (a
      // two-piece: then straight down to the panel set in from the back).
      const bw = fl.pt !== 'glass' && ds.insideProfile === 'bevel' ? Math.min(+ds.bevelW || 0.25, w / 4, h / 4) : 0;
      if (bw > 0) add(bevel3(X(fl.x0), Z(fl.z0), X(fl.x1), Z(fl.z1), bw, D + ft, routed ? D + ft - pd : D + ft * 0.35 + 0.125, fmM));
      if (routed && fl.pt === 'insert') { const pt = ds.type === 'twopiece' ? Math.min(ft - 0.1, (mat(ds.panelMat) || {}).thick || 0.375) : 0.25, z0 = D + (ds.type === 'twopiece' ? 0 : 0.125);
        const hin = (holes || []).filter(h => h.every(([x, z]) => x > fl.x0 && x < fl.x1 && z > fl.z0 && z < fl.z1));
        if (hin.length) return add(piece3([[fl.x0, fl.z0], [fl.x1, fl.z0], [fl.x1, fl.z1], [fl.x0, fl.z1]], pt, panelM, false, f.x0, f.z0, z0, hin));
        return box(fl.x0, fl.z0, fl.x1, fl.z1, pt, z0 + pt / 2, panelM, true); }
      const back = routed ? ft - pd : 0.25, zc = routed ? D + back / 2 : D + ft * 0.35;
      // 0.64.688: a door grill's hole inside this opening is cut through its panel (doorins.js)
      const hin = (holes || []).filter(h => h.every(([x, z]) => x > fl.x0 && x < fl.x1 && z > fl.z0 && z < fl.z1));
      if (hin.length) add(piece3([[fl.x0, fl.z0], [fl.x1, fl.z0], [fl.x1, fl.z1], [fl.x0, fl.z1]], back, pM(routed ? fmP : panelM), false, f.x0, f.z0, zc - back / 2, hin));
      else box(fl.x0, fl.z0, fl.x1, fl.z1, back, zc, pM(routed ? fmP : panelM), !routed);
      if (fl.pt === 'raised' && r > 0.2) box(fl.x0 + r, fl.z0 + r, fl.x1 - r, fl.z1 - r, routed ? ft - 0.05 : ft * 0.75, routed ? D + (ft - 0.05) / 2 : D + ft * 0.4, pM(routed ? fmP : panelM), true);
    });
  }
  // Design grooves as thin dark strips on the field surface.
  if (ds.design !== 'none') {
    const surf = !framed ? D + ft : cncFramed(ds) ? D + (ds.panelType === 'raised' ? ft - 0.05 : ft - Math.min(ds.pocketDepth, ft * 0.6)) : D + ft * 0.35 + (ds.panelType === 'raised' ? ft * 0.375 : 0.125);
    // A bead line (Provincial bead, Bead line border) is one thin line around the face: drawn full width and darker to read.
    const bead = ds.design === 'provincial' || ds.design === 'beadline', gm = flat3('#1c1c1c', bead ? 0.6 : 0.45);
    lay.fields.filter(fl => !framed || !seeThruPt(fl.pt)).forEach(fl => designLines(ds, fl).forEach(l => {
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
function piece3(pts, ft, m, across, x0, z0, D, holes) {
  const V = (x, y) => new THREE.Vector2(x, y), sh = new THREE.Shape(pts.map(([x, z]) => V(x, z)));
  // 0.64.688: holes cut through it (outlines in the same coordinates as pts), like a door grill's hole
  if (holes) holes.forEach(h => sh.holes.push(new THREE.Path(h.map(([x, z]) => V(x, z)))));
  const r = R3 && !BEVEL3.off && !m.transparent ? Math.min(EDGE3.piece, ft / 6) : 0;
  const g = new THREE.ExtrudeGeometry(sh, r ? { depth: ft - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelOffset: -r, bevelSegments: EDGE3.seg, curveSegments: 1 } : { depth: ft, bevelEnabled: false, curveSegments: 1 });
  if (r) { g.translate(0, 0, r); if (typeof creaseNormals3 === 'function') creaseNormals3(g); }
  const k = (m.userData && m.userData.texScale) || 24, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) { const u = uv.getX(i) / k, v = uv.getY(i) / k; if (across) uv.setXY(i, v, u); else uv.setXY(i, u, v); }
  const me = new THREE.Mesh(g, m); me.position.set(x0, z0, D); if (across) me.userData.across = true;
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
  lay.fields.forEach(fl => sh.holes.push(new THREE.Path(fl.out ? fl.out.slice().reverse().map(([x, z]) => V(x, z)) : [V(fl.x0, fl.z0), V(fl.x0, fl.z1), V(fl.x1, fl.z1), V(fl.x1, fl.z0)])));
  const r = R3 && !BEVEL3.off && !m.transparent ? Math.min(EDGE3.frame, ft / 5) : 0;
  const g = new THREE.ExtrudeGeometry(sh, r ? { depth: ft - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelOffset: -r, bevelSegments: EDGE3.seg, curveSegments: 1 } : { depth: ft, bevelEnabled: false, curveSegments: 1 });
  if (r) { g.translate(0, 0, r); if (typeof creaseNormals3 === 'function') creaseNormals3(g); }
  const k = (m.userData && m.userData.texScale) || 24, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / k, uv.getY(i) / k);
  const me = new THREE.Mesh(g, m); me.position.set(x0, z0, D);
  return me;
}
// 0.64.280: the frame material between a shaped opening (fl.out) and its square opening, when the frame is pieces (stiles and rails).
function shapeFill3(fl, ft, m, x0, z0, D) {
  const V = (x, y) => new THREE.Vector2(x, y), sh = new THREE.Shape([V(fl.x0, fl.z0), V(fl.x1, fl.z0), V(fl.x1, fl.z1), V(fl.x0, fl.z1)]);
  sh.holes.push(new THREE.Path(fl.out.slice().reverse().map(([x, z]) => V(x, z))));
  const g = new THREE.ExtrudeGeometry(sh, { depth: ft, bevelEnabled: false, curveSegments: 1 }), k = (m.userData && m.userData.texScale) || 24, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / k, uv.getY(i) / k);
  const me = new THREE.Mesh(g, m); me.position.set(x0, z0, D);
  if (!R3) me.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), edgeMat3()));
  return me;
}
// 0.64.280: what is in a see-through opening, in 3D: clear glass as before; frosted, seeded and reeded glass by how milky they
// are; mesh and cane a woven picture (texScale 1: piece3's UVs are in inches, one tile an inch).
function inlayMat3(pt) {
  if (pt === 'glass') return glass3();
  const c = inlayMat3.c || (inlayMat3.c = {}); if (c[pt]) return c[pt];
  const o = INLAYS[pt] || INLAYS.glass, m = new THREE.MeshStandardMaterial({ color: o.c3, roughness: o.rough, metalness: o.metal ? 0.7 : 0.05, transparent: true, opacity: o.op, depthWrite: false, side: THREE.DoubleSide });
  if (o.grid || o.flutes || o.dots) {
    const cv = document.createElement('canvas'), n = 64; cv.width = cv.height = n; const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, n, n);
    if (o.grid) {
      // A woven grid: wires (mesh) or strands with the cane's open octagons, transparent between them.
      g.clearRect(0, 0, n, n); g.strokeStyle = o.metal ? '#ffffff' : '#ffffff'; g.lineWidth = o.metal ? 5 : 7;
      const L = (a, b, c2, d) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c2, d); g.stroke(); };
      L(0, 0, n, n); L(n, 0, 0, n); L(-n / 2, n / 2, n / 2, -n / 2); L(n / 2, n * 1.5, n * 1.5, n / 2);
      if (!o.metal) { L(n / 2, 0, n / 2, n); L(0, n / 2, n, n / 2); }
      m.alphaMap = new THREE.CanvasTexture(cv); m.opacity = 1; m.alphaTest = 0.4; m.transparent = false; m.depthWrite = true;
    } else if (o.flutes) {
      const gr = g.createLinearGradient(0, 0, n, 0); gr.addColorStop(0, '#9fb0b6'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, '#9fb0b6');
      g.fillStyle = gr; g.fillRect(0, 0, n, n); m.map = new THREE.CanvasTexture(cv);
    } else { g.fillStyle = '#c8dcd8'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc((i * 37) % n, (i * 23 + 11) % n, 2 + (i % 3), 0, 7); g.fill(); } m.map = new THREE.CanvasTexture(cv); }
    [m.map, m.alphaMap].filter(Boolean).forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(o.flutes ? 1 / 0.75 : o.metal ? 1.4 : 1.8, o.flutes ? 0.1 : o.metal ? 1.4 : 1.8); });
    m.userData.texScale = 1;
  }
  return (c[pt] = m);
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
  // 0.64.249: a curtain or blind (fixtures.js softMove) gathers, rolls or folds up.
  if (op.kind === 'soft') { softMove(o, t); return; }
  // 0.64.349: a cabinet opened front by front shows only those fronts open (frontShownT, walk3d.js).
  if (op.fk && typeof frontShownT === 'function') { t = frontShownT(o, o.userData.cabId, t, dt); if (dt === undefined && frontShownT.moving) { frontShownT.moving = false; requestAnimationFrame(animateOpen); } }
  // 0.64.629: a pull-down unit (a hood's hidden spice rack) glides down and is pushed back up (dropY, walk3d.js).
  if (op.kind === 'drop') { o.position.y = dropY(t, op.down); return; }
  if (op.kind === 'pocket') { const m = pocketMove(o, t); o.rotation.y = op.sign * m.a; o.position.set(op.base.x + m.dx, 0, op.base.z + m.dz); }
  else if (op.kind === 'lid') o.rotation.x = -ease(t) * op.max;
  else if (op.kind === 'rollout') o.position.z = (op.own ? ease(t) : rollOut3(t)) * op.out;
  // 0.64.610 (Ayden 2026-12-19: "sometimes when you open something it just slightly stops"): a shut door or drawer is
  // put shut without working out how far it could open. Every open or close starts the open solve over (openSolve), and
  // this ran for every front in the room on that first frame (each one as if it opened last: its neighbours, panels
  // and fronts measured again), 30-60 ms in one frame, the stop. Only the fronts that move need their limit.
  else if ((op.kind === 'door' || op.kind === 'drawer') && !(t > 0)) { glideShut(o); if (op.kind === 'door') o.rotation.y = 0; else o.position.z = 0; }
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
const glideKey = o => { const f = o.userData.open.f; return o.userData.cabId + ':' + (f ? (f.cell !== undefined ? f.cell : f.row) + ':' + f.idx + ':' + f.type : ''); };
// A front drawn shut: its next opening takes its limit straight away, as glideLimit does from shut.
function glideShut(o) { const s = shownLimit[glideKey(o)]; if (s) s.t = 0; }
function glideLimit(o, goal, dt, rate) {
  const k = glideKey(o);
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
  let last = performance.now(), first = true;
  const step = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; let moving = false;
    const ids = new Set([...Object.keys(openT), ...Object.keys(ui.open)]);
    ids.forEach(id => {
      const goal = ui.open[id] ? 1 : 0, cur = openT[id] || 0;
      if (Math.abs(goal - cur) < 1e-3) { openT[id] = goal; return; }
      // A pocket door has two moves (swing, then slide in), so its cabinet takes twice as long.
      // 0.64.249: a curtain or blind takes a second. 0.64.629: a product with pull-down units glides at their pace.
      const c = cab(id), dur = c && (c.pocket === 'on' || c.made === 'pocketdoors') ? 1.1 : c && c.moz && typeof mozDropsOf === 'function' && mozDropsOf(c) ? DROP_DUR : !c && typeof softById === 'function' && softById(id) ? 1 : 0.45;
      openT[id] = cur + Math.sign(goal - cur) * Math.min(Math.abs(goal - cur), dt / dur); moving = true;
    });
    // 0.64.514: room doors opened outside Walk (doorToggle) swing here; Walk moves them in its own loop.
    if (typeof doorStep === 'function' && !(typeof WALK === 'object' && WALK.on)) viewers.forEach(v => { if (v.ok && doorStep(v, dt)) moving = true; });
    limitGliding = false; limitFrame++; if (typeof frontShownT === 'function') { frontShownT.moving = false; frontShownT.fr = limitFrame; }
    viewers.forEach(v => { if (!v.ok) return; v.root.traverse(o => { const id = o.userData.open && (o.userData.cabId || o.userData.openId); if (id) moveFront(o, openT[id] || 0, dt);
      // 0.64.251: a window's sky light follows its covering as it opens or shuts (Only through windows).
      else if (o.isLight && o.userData.winId && o.userData.i0 !== undefined && typeof winOnlyNow === 'function' && winOnlyNow()) o.intensity = o.userData.i0 * winCoverDim(o.userData.winId); }); v.requestRender(first ? undefined : 'move'); });
    first = false;
    openAnim = moving || limitGliding || (typeof frontShownT === 'function' && frontShownT.moving) ? requestAnimationFrame(step) : 0;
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
    this.initScene();
    this.persp = new THREE.PerspectiveCamera(40, 1, 1, 20000);
    this.ortho = new THREE.OrthographicCamera(-100, 100, 100, -100, -20000, 20000);
    this.cam = this.persp;
    this.controls = new THREE.OrbitControls(this.cam, this.renderer.domElement);
    this.controls.screenSpacePanning = true;
    // 0.64.365: a turn or zoom of the camera alone is marked so its frame can keep the shadows already drawn (draw()).
    this.controls.addEventListener('change', () => this.requestRender(true));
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
      if (this.walk || !down || wasMulti || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4 || e.button !== 0 || this.p3NoPick) return;
      // 0.64.280: placing from the library: the click puts it on the wall under the cursor (place3d.js).
      if (typeof ui === 'object' && ui.placing && this === (typeof roomViewer !== 'undefined' && roomViewer) && typeof p3PlaceClick === 'function' && p3PlaceClick(e)) return;
      // 0.63.80: a countertop in front of everything else picks the top (not the cabinet under it).
      // 0.64.253: molding in front of everything else picks the molding run and opens the Molding panel.
      const hm = this.hitMold && this === (typeof roomViewer !== 'undefined' && roomViewer) ? this.hitMold(e.clientX, e.clientY) : null;
      if (hm && typeof moldPick === 'function') { moldPick(hm, true); return; }
      // 0.64.441: a soffit in front of everything else picks it (soffits.js).
      const hs = typeof sofHit3 === 'function' && this === (typeof roomViewer !== 'undefined' && roomViewer) ? sofHit3(this, e.clientX, e.clientY) : null;
      if (hs && typeof sofPick === 'function') { sofPick(hs); return; }
      // 0.64.553: so does a ceiling beam (beams.js), to move it on the plan or with the arrow keys.
      const hb = typeof beamHit3 === 'function' && this === (typeof roomViewer !== 'undefined' && roomViewer) ? beamHit3(this, e.clientX, e.clientY) : null;
      if (hb && typeof beamPick === 'function') { beamPick(hb); return; }
      const ht = this.hitTop && this === (typeof roomViewer !== 'undefined' && roomViewer) ? this.hitTop(e.clientX, e.clientY) : null;
      const id = ht ? 'top:' + ht.key : this.pick(e.clientX, e.clientY); if (this.onPick) this.onPick(id);
    });
    if (typeof onAllFingersUp === 'function') onAllFingersUp(() => { downs.clear(); multi = false; });
    // (on the box round the drawing, before the turning starts; it goes along when the drawing moves, moveTo)
    this.hostDown = e => {
      if (e.button !== 0 || e.target !== el || this.walk) return;
      if (typeof partDrag3d === 'function') partDrag3d(this, e);
      // 0.64.280: a press on the picked cabinet drags it along the walls (place3d.js).
      if (!e.defaultPrevented && typeof p3DragStart === 'function') p3DragStart(this, e);
    };
    host.addEventListener('pointerdown', this.hostDown, true);
    el.addEventListener('dblclick', e => { if (this.walk) return; const lid = this.pickOpen(e.clientX, e.clientY); if (lid) { setOpen([lid]); return; } const id = this.pick(e.clientX, e.clientY); if (id && this.onDouble) this.onDouble(id); else if (id && this.onPick) { this.onPick(id); view3dPreset(this, 'sel'); } });
    this.resize();
  }
  // The scene with its standing lights (sky, sun, fill) and the group the room is built into.
  initScene() {
    this.scene = new THREE.Scene();
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8a8577, 0.85); this.scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 0.55); sun.position.set(-120, 260, 180); this.scene.add(sun); this.scene.add(sun.target);
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.layers.enable(5); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.3; sun.shadow.radius = 5;
    const fill = this.fill = new THREE.DirectionalLight(0xffffff, 0.25); fill.position.set(200, 120, -150); this.scene.add(fill); this.scene.add(fill.target);
    this.root = new THREE.Group(); this.scene.add(this.root);
  }
  // Moves the drawing into another box (the cabinet editor draws its box again when it reopens).
  // 0.64.469: the host may be in another window (the 3D window, pop3d.js): its size is watched and its frames drawn by that
  // window (a window's size watcher sees only its own page), at that screen's sharpness.
  moveTo(host) {
    if (!this.ok || this.host === host) return;
    const W = host.ownerDocument.defaultView || window;
    if (this.raf) { try { this.win().cancelAnimationFrame(this.raf); } catch (_) {} this.raf = 0; }
    this.ro.disconnect(); this.host.removeEventListener('pointerdown', this.hostDown, true); host.addEventListener('pointerdown', this.hostDown, true);
    this.host = host; host.appendChild(this.renderer.domElement);
    this.ro = new W.ResizeObserver(() => this.resize()); this.ro.observe(host);
    this.renderer.setPixelRatio(Math.min(2, W.devicePixelRatio || 1));
    this.resize(); this.requestRender();
  }
  // The window the 3D is showing in (the app's own, or the 3D window).
  win() { const d = this.host && this.host.ownerDocument, w = d && d.defaultView; return w && !w.closed ? w : window; }
  setBackground(css) { if (this.ok) { this.scene.background = new THREE.Color(css); this.requestRender(); } }
  resize() {
    if (!this.ok) return;
    const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return;
    // 0.64.639: the 3D view's sharpness on a phone or tablet in Realistic (touchPR3, real3d.js). Walk sets its own.
    if (this.prBudget && !this.walk && typeof touchPR3 === 'function') { const p = touchPR3(this, w, h); if (Math.abs(this.renderer.getPixelRatio() - p) > 0.001) this.renderer.setPixelRatio(p); }
    this.renderer.setSize(w, h, false);
    this.persp.aspect = w / h; this.persp.updateProjectionMatrix();
    const fh = this.orthoH || 200; this.ortho.left = -fh * w / h / 2; this.ortho.right = fh * w / h / 2; this.ortho.top = fh / 2; this.ortho.bottom = -fh / 2; this.ortho.updateProjectionMatrix();
    this.requestRender();
  }
  // camOnly: only the camera moved (OrbitControls). Any other ask (a rebuild, a door swinging, a picture arriving, the sun)
  // makes the next frame draw the shadows again.
  // 0.64.506: 'tex': a picture came in (or a look got its surface pictures): the looks are checked and the reflections
  // taken again, but the shadows (shapes only) are drawn again once the camera stands still (shadowKeep3), not in the
  // middle of a turn.
  requestRender(camOnly) {
    if (!this.ok) return;
    // 0.64.470: mirT, when something other than the camera last changed (mirrors take their reflection again, real3d.js).
    // 0.64.639: a phone or tablet turning the Realistic view: when the turning stops, one more frame at full quality.
    if (camOnly === true && this.prBudget && typeof touchMove3 === 'function') touchMove3(this);
    if (camOnly === 'tex') { this.shSoft = true; this.progDirty = true; this.mirT = performance.now(); }
    // 0.64.585: 'move': a door or drawer swinging (animateOpen, after its first frame). The shadows and reflections follow
    // it, but nothing new shows and the lights are the same, so the frame doesn't look over every part for looks to build
    // (progGate3: 3-8 ms every 200 ms of a swing on Ayden's PC) or set the lights up again. The first frame of an
    // opening still does (the hardware inside shows then).
    else if (camOnly === 'move') { this.shDirty = true; this.mirT = performance.now(); }
    else if (!camOnly) { this.shDirty = true; this.progDirty = true; this.rigDirty = true; this.mirT = performance.now(); }
    // 0.64.742 (Ayden 2026-12-29: the shop PC went down right after Blender renders): while Blender renders the room on
    // this PC the 3D view draws nothing new (export3d.js blenderAway), so the graphics card is Blender's alone. What was
    // asked is drawn once Blender is done, or at once when the view is clicked.
    if (typeof BLEND === 'object' && BLEND.away) { BLEND.held = true; return; }
    if (this.raf) return; this.raf = this.win().requestAnimationFrame(() => { this.raf = 0; this.draw(true); });
  }
  draw(fromFrame) {
    // 0.64.436: the same lights for every room (lightRig3), so a room change builds no look again.
    const rig = typeof lightRig3 === 'function' && !this.lost;
    // 0.64.668: a direct draw (not a frame on screen) is for a picture: always the full look (Light 3D mode, lite3d.js).
    this.pic = !fromFrame;
    try {
      if (rig) lightRig3(this, this.rigDirty); this.rigDirty = false;
      this.draw0(fromFrame, rig);
    } finally { if (rig) lightRigOff3(this); this.pic = false; }
  }
  draw0(fromFrame, rig) {
    // 0.64.407: a frame waits (the last picture stays up) while the card builds the scene's new looks side by side
    // (progGate3, preload.js), instead of the screen freezing while it builds them one after another. A direct draw (a
    // saved picture, print) still draws at once.
    if (fromFrame && typeof progGate3 === 'function' && !this.lost && !progGate3(this)) {
      if (!this.raf) this.raf = this.win().requestAnimationFrame(() => { this.raf = 0; this.draw(true); });
      return;
    }
    // 0.64.660: is this frame's shade baked (realbake.js)?
    if (typeof rbPre === 'function') rbPre(this);
    if (this.walk && typeof walkHwCull === 'function') { walkHwCull(this); if (typeof walkRes === 'function') walkRes(this); }
    else if (this.hwKeep) hwCull3(this);
    if (this.prBudget && !this.walk && typeof touchRes3 === 'function') touchRes3(this);
    if (typeof seeRooms3 === 'function') seeRooms3(this); if (this.beforeDraw) this.beforeDraw(); if (this.real && this.steady && typeof steadyCam3 === 'function') steadyCam3(this);
    if (this.shKeep && !this.walk) shadowKeep3(this, !fromFrame);
    // Walk shows and hides whole rooms (and their lights) just above, so they are counted again for this frame.
    if (rig) lightRig3(this);
    // 0.64.454: Walk's shadows a light or two a frame (walk3d.js); WALK.shL: the walk file looking round after an opening.
    if (typeof walkShadowStep === 'function' && (this.walk || WALK.shL || WALK.shQ)) walkShadowStep(this);
    // 0.64.470: mirrors show their reflection (taken only when something changed, real3d.js mirOn3) for this frame.
    // 0.64.660: the parts take their baked shade for this frame only (realbake.js).
    const rbs = typeof rbIn === 'function' && this.real && !this.walk ? rbIn(this) : null;
    const mir = this.real && typeof mirOn3 === 'function' ? mirOn3(this) : null;
    try { this.renderer.render(this.scene, this.cam); if (typeof SH_LIT === 'object') SH_LIT.add(this.scene); if (this.real && typeof realAO === 'function') realAO(this); } finally { if (mir) mirOff3(mir); if (rbs && typeof rbOut === 'function') rbOut(rbs); }
    if (typeof keepLooks3 === 'function') keepLooks3(this);
  }
  // Realistic look: tone mapping, soft shadows from one sun and reflections from a soft studio around the room.
  setReal(on) {
    if (!this.ok || this.real === on) return;
    this.realLook(on);
    if (this.prBudget) this.resize();
    // Materials shared with the plain look have to recompile for the shadow and tone settings.
    [plain3, pullPlain3, metal3, matCache3].forEach(c => Object.values(c).forEach(m => { if (m && m.isMaterial) m.needsUpdate = true; }));
  }
  // The renderer, sky and lights for the Realistic look (on) or the plain one.
  realLook(on) {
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
  // room: only what the camera should frame (0.64.176, Ayden 2026-12-02: "when i first enter the 3d view look at how far
  // away the camera is"). The rooms seen through doorways and the other rooms of a house were counted even while hidden,
  // so the first view (and Fit) framed the whole house and the open room sat small in the yard. Now only shown pieces
  // of the open room count, and noBounds (floors, ceilings, lights, labels) is honoured inside groups too.
  bounds(room) {
    const b = new THREE.Box3();
    if (room) {
      const rid = typeof S === 'object' && S ? S.roomId : null, bb = new THREE.Box3();
      this.root.updateMatrixWorld(true);
      const walk = o => {
        if (o.visible === false || o.isSprite || o.isLight || o.userData.noBounds || o.userData.land || o.userData.hlEdge) return;
        if (o.userData.room && rid && o.userData.room !== rid) return;
        const g = o.geometry;
        if (g && (o.isMesh || o.isLine || o.isLineSegments)) { if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingBox.isEmpty()) b.union(bb.copy(g.boundingBox).applyMatrix4(o.matrixWorld)); }
        o.children.forEach(walk);
      };
      this.root.children.forEach(walk);
      if (!b.isEmpty()) return b;
    }
    this.root.children.forEach(o => { if (!o.userData.noBounds && !o.isSprite) b.expandByObject(o); }); return b.isEmpty() ? new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(100, 90, 100)) : b; }
  look(dir, keepDistance) {
    if (!this.ok) return;
    if (this.walk && typeof walkStop === 'function') walkStop();
    const b = this.bounds(true), c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2;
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
    // 0.64.535: a lens other than the usual 40° (best shots) is kept with the view.
    const lens = this.cam === this.persp && Math.abs(this.persp.fov - 40) > 0.01 ? { fov: Math.round(this.persp.fov * 10) / 10 } : {};
    return { mode: this.cam === this.ortho ? 'ortho' : 'persp', pos: P(this.cam.position), target: P(this.controls.target), zoom: this.ortho.zoom, orthoH: this.orthoH || 200, ...lens };
  }
  setView(v) {
    if (!this.ok || !v) return;
    if (this.walk && typeof walkStop === 'function') walkStop();
    const next = v.mode === 'ortho' ? this.ortho : this.persp;
    this.cam = next; this.controls.object = next;
    this.orthoH = v.orthoH || 200; this.ortho.zoom = v.zoom || 1; this.resize();
    // 0.64.535: a view's own lens (best shots are a wider 24 mm-like one); any other view the usual 40°.
    if (next === this.persp) this.persp.fov = v.fov || 40;
    this.controls.target.set(...v.target); next.position.set(...v.pos);
    next.lookAt(this.controls.target); next.updateProjectionMatrix(); this.controls.update(); this.requestRender();
  }
  fit() { const d = this.cam.position.clone().sub(this.controls.target); this.look(d.lengthSq() ? d : { x: 1, y: 1, z: 1 }); }
  /* 0.64.514 (Ayden 2026-12-17, Covered Bridge: "the camera starts so far out now its hard to zoom", "view should just
     start from center of main room and if thats an issue then just add fit as a backup ... add a closeup option"): the 3D
     view opened fitted to everything drawn (look: the whole box of the room, the joined rooms and what stands outside),
     so a big room (the kitchen with the dining folded in, 26' x 29') started 65' out. It now starts on the middle of the
     room you are in: the orbit turns round the middle of its cabinets (else its floor plan) at counter height, from
     about their own half width away, so you are looking into the room and the scroll zooms from there. With no walls drawn yet it falls
     back to look (fit everything). Also the Close up button (the view bar's Zoom to selected when nothing is picked) and
     Walk's first view of a room. */
  lookRoom(dir) { if (typeof lookRoomOf === 'function') lookRoomOf(this, dir); else this.look(dir); }

  // 0.64.606: a lift-up lid (lidHinge3) under the cursor: its open id, else null. Double-click opens or shuts it.
  pickOpen(cx, cy) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(v, this.cam);
    const hit = rc.intersectObjects(this.root.children, true).find(h => h.object.isMesh && h.object.visible);
    for (let p = hit && hit.object; p; p = p.parent) { const id = p.userData.openId; if (id && /^lid:/.test(id)) return id; }
    return null;
  }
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
    // 0.64.349: the moving front hit, with what moves with it (right-click › Open this front).
    let fg = typeof frontGroupKeys === 'function' && frontGroupKeys(hit.object);
    // 0.64.699: on the inside of an open cabinet, the front that shuts there (shutFrontAt, walk3d.js).
    if (!fg && ui.open[id] && typeof shutFrontAt === 'function') { const sf = shutFrontAt(this.root, rc.ray, k => k === id); if (sf && sf.d <= hit.distance + 0.5) fg = frontGroupKeys(sf.g); }
    const fk = fg && fg.id === id ? { keys: fg.keys, all: fg.all } : {};
    for (let o = hit.object; o; o = o.parent) {
      if (o.userData.endP) return { id, end: o.userData.endP, ...fk };
      if (o.userData.coFront) { const [cid, fi] = String(o.userData.coFront).split(':'); if (cid === id) return { id, fi: +fi, ...fk }; }
    }
    return { id, ...fk };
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
  // 0.64.253: the molding run key under the cursor (nothing in front of it), or null.
  hitMold(cx, cy) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(v, this.cam);
    const hit = rc.intersectObjects(this.root.children, true).find(h => h.object.isMesh && h.object.visible && !h.object.userData.noBounds && !(h.object.material && h.object.material.transparent && h.object.material.opacity < 0.5));
    if (!hit) return null;
    for (let o = hit.object; o; o = o.parent) if (o.userData && o.userData.moldKey) return o.userData.room && o.userData.room !== S.roomId ? null : o.userData.moldKey;
    return null;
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

/* ---------- One light layout for the card (0.64.436) ----------
   Ayden 2026-12-15: "it takes forever to load one room". three.js writes how many lights of each kind a scene has (and
   how many cast shadows) into every look's shader, so a room with a different number of ceiling cans, strip lights or
   windows than the last one needed every look built again (Covered Bridge, back to the Kitchen: 28 looks, about three
   quarters of the wait), and the old ones were thrown away as the looks moved over. Now each view keeps the most of each
   kind it has drawn (Realistic and plain apart) and fills the rest with lights that give no light (strength 0, out of
   reach, no shadow picture drawn), so every room draws with the same shaders and a room change builds no look again.
   The fillers are only in the scene while a frame is drawn, so nothing else (photo render, Blender, print, walk file
   pictures) ever sees them. A filled count is only used when the whole set is no bigger than one the view has really
   drawn, so the card is never asked for more lights or shadow pictures than it has handled. */
function lightRig3(v, again) {
  const RIG3 = { S: ['PointLight+', 'SpotLight+', 'DirectionalLight+'], P: ['PointLight', 'SpotLight', 'DirectionalLight', 'HemisphereLight'] };
  const sc = v.scene, cam = v.cam; if (!sc || !cam || typeof THREE !== 'object') return;
  const R = v.rig || (v.rig = { grp: new THREE.Group(), pads: {}, hi: [{}, {}, {}, {}], used: {} });
  const first = v.root && v.root.children[0], n = v.root ? v.root.children.length : 0;
  if (again || !R.list || R.first !== first || R.n !== n) {
    R.list = []; sc.traverse(o => { if (o.isLight && !o.userData.rigPad) R.list.push(o); }); R.first = first; R.n = n;
  }
  // 0.64.668: Light 3D mode (lite3d.js): for this frame the lamps and cans cast no shadow (only the sun does); they are
  // given back after the frame (lightRigOff3), so anything outside a frame sees every lamp as it was set up.
  const lite = !!(v.real && !v.steady && !v.even && typeof liteFor3 === 'function' && liteFor3(v));
  if (lite) {
    const off = R.liteOff || (R.liteOff = []);
    for (const o of R.list) if (o.castShadow && (o.isSpotLight || o.isPointLight)) { o.castShadow = false; off.push(o); }
    if (typeof lite3Told === 'function') lite3Told();
  }
  // What three.js counts: every light shown to the camera (lights are never left out for being off screen).
  const cur = {};
  for (const o of R.list) {
    let on = o.layers.test(cam.layers);
    for (let x = o; on && x; x = x.parent) { if (!x.visible) on = false; if (x === sc) break; }
    if (on && o.parent) { const k = o.type + (o.castShadow ? '+' : ''); cur[k] = (cur[k] || 0) + 1; }
  }
  // 0.64.471 (Ayden 2026-12-16, Covered Bridge: "when swapping rooms it loads really badly"): the most drawn so far was
  // not enough. Each room seen first raised it (the Dining view has one lamp shadow more than the Kitchen view, the
  // Kitchen one can shadow more), so every first visit built every look again (Dining: 38). Now the Realistic view
  // starts with the whole shadow set any view can have (4 lamp, 4 can and the sun, lights.js LAMPS3), and the other
  // lights in steps of 4, so the first room drawn already has the looks every other room needs.
  // 0.64.635: Walk's Baked light (walkbake.js) has the lamps out of the scene: its own set, so its looks really have
  // no lamps to add up (filling it up to the live set would keep every lamp's cost).
  // 0.64.668: Light 3D mode has its own set too: the sun's shadow only.
  const hk = v.baked ? 2 : lite ? 3 : v.real ? 1 : 0, hi = R.hi[hk] || (R.hi[hk] = {}), want = {}, FIX = v.baked || lite ? { 'DirectionalLight+': 1 } : v.real ? { 'PointLight+': 4, 'SpotLight+': 4, 'DirectionalLight+': 1 } : {};
  const sum = (o, ks) => ks.reduce((a, k) => a + (o[k] || 0), 0), step = n => n > 2 ? Math.ceil(n / 4) * 4 : n;
  // Each shadow picture takes one of the card's picture slots; the parts' own pictures (colour, bumps, roughness, the
  // room's reflection) need about 6 more, so the filled set never asks for more than the card has.
  const units = (v.renderer && v.renderer.capabilities && v.renderer.capabilities.maxTextures) || 16;
  RIG3.S.forEach(k => { hi[k] = Math.max(hi[k] || 0, cur[k] || 0, FIX[k] || 0); });
  const sOk = sum(hi, RIG3.S) <= Math.max(units - 6, sum(cur, RIG3.S));
  RIG3.S.forEach(k => { want[k] = sOk ? hi[k] : (cur[k] || 0); });
  // 0.64.659 (Ayden 2026-12-22: "starting a joined room still takes forever"): a lamp that casts a shadow can give it up
  // (Walk hands the house's few shadows to the lamps nearest you, walk3d.js walkShadowPlan; the sun at night), and then
  // three.js counts it as a plain lamp. Covered Bridge's 4 shadowed cans went plain as the walk started (17 plain spots
  // -> 21, filled to 24 not 20), so every look was built a second time (Walk start 82 shaders, now 43). The plain set is
  // filled for every lamp of the kind, shadowed or not, so a shadow changing hands never needs new looks.
  RIG3.P.forEach(k => { hi[k] = Math.max(hi[k] || 0, step((cur[k] || 0) + (cur[k + '+'] || 0))); });
  const pOk = sum(hi, RIG3.P) <= 64;
  RIG3.P.forEach(k => { want[k] = pOk ? Math.max(hi[k], cur[k] || 0) : (cur[k] || 0); });
  const key = RIG3.S.concat(RIG3.P).map(k => want[k] - (cur[k] || 0)).join(',');
  if (key !== R.key) {
    // 0.64.506: a new light layout gives every look a new shader: handed to the card ahead (progGate3), not built one by
    // one inside the frame (a turn of the camera alone doesn't look for new looks).
    if (R.key !== undefined) v.progDirty = true;
    R.key = key; R.grp.children.slice().forEach(c => R.grp.remove(c));
    RIG3.S.concat(RIG3.P).forEach(k => {
      const list = R.pads[k] || (R.pads[k] = []);
      for (let i = 0; i < want[k] - (cur[k] || 0); i++) {
        let l = list[i];
        if (!l) {
          const t = k.replace('+', '');
          l = t === 'PointLight' ? new THREE.PointLight(0, 0, 1, 2) : t === 'SpotLight' ? new THREE.SpotLight(0, 0, 1, 0.1, 0, 2) : t === 'DirectionalLight' ? new THREE.DirectionalLight(0, 0) : new THREE.HemisphereLight(0, 0, 0);
          l.position.set(0, -1e6, 0); l.userData.rigPad = true; l.layers.enableAll();
          // A filler that counts as casting a shadow never draws its shadow picture.
          if (k.endsWith('+')) { l.castShadow = true; l.shadow.autoUpdate = false; l.shadow.needsUpdate = false; l.shadow.mapSize.set(1, 1); }
          list[i] = l;
        }
        R.grp.add(l);
      }
    });
  }
  if (R.grp.children.length && R.grp.parent !== sc) sc.add(R.grp);
}
/* 0.64.436: a look (shader) once built stays built. three.js throws a shader away the moment no part uses it, and every
   room change, house cut and doorway swaps parts between their own look and a cut copy of it (the rooms joined to this
   one are drawn cut at their doorways): the Covered Bridge bath's own cut copies were let go on the way to the bath and
   all built again on the way back to the Kitchen (31 shaders). Since 0.64.428 Walk kept them while walking
   (walkKeepLooks); now every view keeps every shader it builds (one extra use each), up to 400 of them, so going back
   to a room builds nothing. */
function keepLooks3(v) {
  const KEEP3 = 400, list = v.renderer && v.renderer.info && v.renderer.info.programs; if (!list) return;
  const kept = v.keptLooks || (v.keptLooks = new Set());
  if (kept.size >= KEEP3 || list.length === v.keptN) return;
  for (const p of list) if (!kept.has(p) && kept.size < KEEP3) { kept.add(p); p.usedTimes++; }
  v.keptN = list.length;
}
// Takes the fillers out again once the frame is drawn.
function lightRigOff3(v) {
  const R = v.rig; if (R && R.grp.parent) R.grp.parent.remove(R.grp);
  // 0.64.668: the lamps Light 3D mode kept from casting shadows for the frame cast them again.
  if (R && R.liteOff && R.liteOff.length) { R.liteOff.forEach(o => { o.castShadow = true; }); R.liteOff.length = 0; }
}

/* ---------- Less to draw each frame (0.64.365) ----------
   Ayden 2026-12-11 ("any way we can improve performance, with argyle its not amazing", in Realistic): since 0.64.351
   draws the joined rooms in the 3D view, Argil (2)'s kitchen drew about 15,300 times a frame (5,600 before): every
   shadow-casting light (the sun and up to eight ceiling cans) drew the whole house into its shadow picture again on every
   frame of a turn, though nothing in the room had moved. Walk has kept its shadows since 0.64.7; the 3D view now does
   too: a frame where only the camera moved keeps the shadows, and anything else that asks for a frame (a rebuild, a door
   or drawer opening, a picture coming in, the sun, a light setting) draws them again. Steady light's key light follows
   the camera, so with it on the shadow is drawn every frame as before (it is the only light). Looks the same; only the repeat work is gone. */
function shadowKeep3(v, any) {
  const r = v.renderer; if (!r || !r.shadowMap.enabled) return;
  r.shadowMap.autoUpdate = false;
  // 0.64.506 (Ayden 2026-12-16, Covered Bridge scullery: "i spun around too fast ... and it froze"): a picture coming in
  // while the camera turns no longer draws every shadow again in that frame (the sun and up to eight lamps and cans, the
  // whole house each: 1,621 draws in place of 685); that waits until the camera has stood still for a frame.
  v.cam.updateMatrixWorld(); const cm = v.cam.matrixWorld.elements, still = !!v.shCam && cm.every((x, i) => Math.abs(x - v.shCam[i]) < 1e-3); v.shCam = cm.slice();
  if (any || v.shDirty !== false || v.steady || (v.shSoft && still)) { r.shadowMap.needsUpdate = true; v.shSoft = false; }
  else if (v.shSoft) { clearTimeout(v.shSoftT); v.shSoftT = setTimeout(() => v.requestRender(true), 120); }
  v.shDirty = false;
}
/* Hinges, drawer guides, pull screws and shelf holes inside a cabinet with every door and drawer shut can't be seen, and
   they are most of the triangles in a room (Argil (2) kitchen: about 707,000 of 1,089,000, the Blum models). Walk has
   hidden them since 0.64.25 (walkHwCull); the 3D view now does the same (marked hwHide when built: no glass, no open
   shelf), and each shows the moment its cabinet opens. With the cabinet boxes or the fronts turned off in Layers they
   all show, as before. */
function hwCull3(v) {
  const c = v.hwc || (v.hwc = {});
  if (c.first !== v.root.children[0] || c.n !== v.root.children.length) {
    c.list = []; v.root.traverse(o => { if (o.userData.hwHide) c.list.push(o); });
    c.first = v.root.children[0]; c.n = v.root.children.length;
  }
  const L = typeof layers3d === 'function' ? layers3d() : {}, all = !L.box || !L.fronts || !L.hardware || !!ui.hidden3d;
  const ot = typeof openT === 'object' ? openT : {}, uo = (typeof ui === 'object' && ui.open) || {};
  // Hidden line keeps the insides (their lines show through), only the hardware stays out of it.
  for (const o of c.list) { const id = o.userData.cabId; o.visible = all ? !(ui.hidden3d && o.userData.hw) : !!(uo[id] || ot[id] > 0); }
}

/* ---------- Room scene ---------- */
let roomViewer = null;
function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#eeeeee'; }
function buildRoom3D() {
  const v = roomViewer; if (!v || !v.ok) return;
  R3 = !!ui.render3d && !ui.hidden3d;
  const real = R3, walking = typeof WALK === 'object' && WALK.on;
  // 0.64.191: the 3D view's Light pick with the room's lights off (Walk keeps its own Lights off button).
  if (!walking && typeof WALK === 'object') WALK.darkOn = false;
  try { buildRoomScene(v); } finally { R3 = false; }
  if (ui.hidden3d) hiddenLine3d(v);
  // 0.64.464: and the room's light switches (lights.js) that are off; not while a walk file is being made (its lamps go
  // in lit, with the switches, so the file can turn them back on).
  // 0.64.477: and the joined rooms' lights, off from here unless turned on (walk3d.js walkLgIsOff).
  const lgOff = typeof lightGroupsSync === 'function' && !(typeof WX === 'object' && WX.busy) && (Object.keys(lightGroupsSync()).length > 0 || (typeof walkLgAwayAny === 'function' && walkLgAwayAny()));
  if (!walking && real && !v.steady && typeof walkLights === 'function' && typeof lightsOffNow === 'function' && (lightsOffNow() || lgOff)) { walkLights(v, lightsOffNow()); v.requestRender(); }
  // 0.64.477: drawn again in the middle of a walk (a model came in, a setting changed): the walk's lights as they were
  // (Lights off, switches, the other rooms' lights), not all on.
  if (walking && WALK.v === v && typeof walkLights === 'function') walkLights(v);
  // 0.64.528: ghost options hidden for this walk stay hidden when the room is drawn again (walk3d.js walkGplApply).
  if (walking && WALK.v === v && typeof walkGplApply === 'function') walkGplApply(v);
  // 0.64.237: once its pictures and models are in, the room is drawn once whole behind the scenes (preload.js).
  if (!walking && real && typeof warmSoon === 'function') warmSoon(v);
  if (typeof pop3Built === 'function') pop3Built();
  // 0.64.506: built with its box not laid out yet (no size): built again once it is (setView).
  v.builtBlind = !v.host.clientWidth || !v.host.clientHeight;
}
// 0.64.469: the room's 3D is showing: in the 3D view, or in its own window (pop3d.js) while plan or elevation is up.
function room3dShown() { return ui.viewMode === '3d' || (typeof pop3On === 'function' && pop3On()); }
// The window a viewer's drawing is in, for drags that follow the pointer past the drawing.
const win3 = v => (v && typeof v.win === 'function' ? v.win() : window);
// 0.64.189: rebuilds asked for by things that finish loading (models, stone depth pictures) come together into one, so a
// room with many models doesn't rebuild once per model as they arrive.
// 0.64.407 (Ayden 2026-12-14: Realistic stutters while things load): models came in over several seconds and each batch
// rebuilt the whole room (4 rebuilds on Argil, each holding the screen); now the rebuild waits until the models still
// coming are in (at most 1.5 s more), so they come in with one rebuild.
function rebuild3dSoon() {
  if (rebuild3dSoon.t) return;
  const t0 = performance.now();
  const go = () => {
    const more = typeof modelGeo === 'object' && Object.values(modelGeo).some(g => g && typeof g.then === 'function');
    if (more && performance.now() - t0 < 1500) { rebuild3dSoon.t = setTimeout(go, 80); return; }
    rebuild3dSoon.t = 0; if (roomViewer && room3dShown()) buildRoom3D();
  };
  rebuild3dSoon.t = setTimeout(go, 60);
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
/* 0.64.512 (Ayden 2026-12-17, Covered Bridge dining: "lighting affects these corners and all seams in the dining room"):
   a low sun drew bright lines down wall joints (two walls in line, a mitered corner). A wall's shadow came only from its
   far (room side) face, the way three.js draws shadows for one-sided looks, and where two walls meet those faces are two
   pieces built in two wall frames whose shared edge lands a hair apart, so the shadow picture had a crack along it.
   Walls now cast from both faces and their ends (DoubleSide shadow): the outside face and the end faces close the crack.
   Every wall look (paint, pictures, the plain Realistic wall), every view that draws shadows; walk files keep it (the
   material carries shadowSide). A copy per look, so a look shared with anything else is left as it was. */
function wallShadow3(m) {
  if (!m || m.transparent || m.shadowSide === THREE.DoubleSide) return m;
  const c = wallShadow3.c || (wallShadow3.c = new WeakMap()); if (c.has(m)) return c.get(m);
  const w = m.clone(); w.shadowSide = THREE.DoubleSide; w.userData = m.userData;
  // Same color objects, so the Realistic light's changes and live paint picks reach the copy too.
  if (m.color) w.color = m.color; if (m.emissive) w.emissive = m.emissive;
  c.set(m, w); return w;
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
// The floor's look for a floor piece w x h inches (geometry g, UVs 0..1): the floor picked on the Room tab, else the
// plank floor, one picture per 96". 0.64.311: the plain look shows the same floor picture (it was a flat white), only
// without the Realistic light and shadows; every floor (room, house, stairs between floors) comes through here.
// pick: a floor of its own (a floor area's), else the room's.
function floorMatOf3(g, w, h, pick) {
  if (!(pick || texPickOf('floor'))) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 96, uv.getY(i) * h / 96); }
  return floorLook3(realFloor3(), g, w, h, pick);
}
function buildRoomScene(v) {
  v.setReal(R3);
  v.setBackground(R3 ? '#e4e1db' : cssVar('--paper'));
  v.clear(); v.beforeDraw = null;
  if (typeof mirReset3 === 'function') mirReset3();
  if (typeof WALK === 'object') WALK.autoN = 0;
  // 0.63.53: in Walk (and with House on) every room joined to this one through its doorways is drawn round it
  // (house.js); each room in its own group at its place, and one floor under them all.
  // 0.64.119: a walk file leaves out the rooms seen through See through doorways (it steps into them instead).
  // 0.64.351: the 3D view draws the rooms joined as one house too (not the See through ones, Walk only).
  const H = typeof houseOf === 'function' && houseOn() && !v.oneRoom ? houseOf(houseFrame()).filter(h => !(h.see && ((typeof WX === 'object' && WX.busy) || !houseWalking()))) : null;
  if (H && H.length > 1) {
    houseBuild3(v, H, () => roomScene3(v, { house: true }));
    if (layers3d().floor) withRoom(H[0].r, () => floor3(v, houseWallPts(H.filter(h => !h.see)), houseLow(H), R3 && typeof houseLandKind === 'function' && houseLandKind(H) !== 'plain' ? 8 : undefined));
    v.houseBuilt = true;
    if (R3 && typeof houseLand3 === 'function') houseLand3(v);
  } else {
    if (typeof HOUSE3 === 'object') { HOUSE3.M = { [S.roomId]: M2_ID }; HOUSE3.list = null; }
    v.houseBuilt = false;
    roomScene3(v, {});
  }
  if (typeof houseCut3 === 'function') houseCut3(v);
  wallCut3(v);
  // 0.64.128 (Ayden 2026-12-01: "we can see rooms through each other"): rebuilt in the middle of a walk (a setting, a
  // door, the lights), each joined room is cut back to its doorway again right away, not only once you move.
  // 0.64.538: and its still pieces joined again first (walk3d.js walkBatch). This build marked the walk's solids as read
  // (walkSolids), so the walk's own check for a rebuilt room (walkLoop) never saw it and the room stayed unjoined: on
  // Covered Bridge every walk drew ~1,170 pieces a frame (the loading screen's build), not the joined ~400.
  if (v.walk && typeof WALK === 'object' && WALK.on && WALK.v === v && typeof walkRooms === 'function') { try { if (typeof walkBatchView === 'function') walkBatchView(v); walkRooms(v); if (typeof walkSolids === 'function') walkSolids(v); } catch (_) {} }
  if (!v.fitted && !v.walk) { v.fitted = true; v.lookRoom(roomViewDir(0.75)); }
  if (R3) {
    // 0.64.25: hardware (hinges, guides, shelf holes) casts no shadow: too small to see, and every shadow redraw drew it.
    v.root.traverse(o => { if (o.isMesh && !o.material.transparent && !o.receiveShadow && o.userData.layer !== 'lights' && !o.userData.hw) { o.castShadow = true; o.receiveShadow = true; } });
    // Walls and the ceiling cast shadows too, so daylight only gets in through windows, doorways and open sides.
    v.fitShadow();
    veneerShuffle3(v.root);
  }
  v.progNow = true; v.requestRender();
}
/* 0.64.266 (Ayden 2026-12-07: "texture is identical on all doors", "there shows no variation"): every part's UVs start at
   its own corner, so each door showed the same spot of the wood picture. In Realistic each wood-picture part now starts at
   its own spot, picked from where it sits (same spot on every rebuild, print and walk), like doors cut from different
   parts of a sheet. The grain still runs the same way; only where in the picture it starts changes. */
function veneerShuffle3(root) {
  root.updateMatrixWorld(true);
  const p = new THREE.Vector3(), fr = x => x - Math.floor(x);
  root.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.uv) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    if (!ms.some(m => m && m.map && m.userData && m.userData.veneer)) return;
    const g = o.geometry; if (g.userData.vShuf) return; g.userData.vShuf = true;
    o.getWorldPosition(p);
    const h = Math.round(p.x * 10) * 73856093 ^ Math.round(p.y * 10) * 19349663 ^ Math.round(p.z * 10) * 83492791;
    const du = fr(Math.sin(h) * 43758.5453), dv = fr(Math.sin(h * 1.7 + 1) * 24634.6345);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + du, uv.getY(i) + dv);
    uv.needsUpdate = true;
  });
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
  const fl = new THREE.Mesh(fg, floorMatOf3(fg, x1 - x0, y1 - y0));
  fl.rotation.x = -Math.PI / 2; fl.position.set((x0 + x1) / 2, y - 0.02, (y0 + y1) / 2); fl.userData.noBounds = true; fl.receiveShadow = true; v.root.add(fl);
  // 0.64.293: where the room's walls stand (plus their thickness), for Blender, which leaves the floor past them out.
  fl.userData.floorIn = floorIn3(pts);
}
// 0.64.465: this room's own floor (Room tab pick), cut to its walls (the room's outline, else the box round them), a hair
// over the house floor it's drawn on; nothing when it's the same floor as that one (under: that floor's pick).
function roomFloor3(grp, under) {
  const p = texPickOf('floor') || ''; if (p === under || !S.walls.length) return;
  let pts = typeof roomLoop === 'function' ? roomLoop() : null;
  if (!pts) { const xs = S.walls.flatMap(w => [w.x1, w.x2]), ys = S.walls.flatMap(w => [w.y1, w.y2]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys); pts = [[a, c], [b, c], [b, d], [a, d]]; }
  const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), W = Math.max(...xs) - x0, H = Math.max(...ys) - y0;
  if (W < 1 || H < 1) return;
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, -y)))), pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - x0) / W, (-pos.getY(i) - y0) / H);
  const m = new THREE.Mesh(g, floorMatOf3(g, W, H)); m.rotation.x = -Math.PI / 2; m.position.y = 0.03; m.receiveShadow = true; m.userData.noBounds = true;
  grp.add(m);
}
function floorIn3(pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), t = Math.max(6, ...S.walls.map(w => +w.thick || 4.5)) + 0.5;
  return [Math.min(...xs) - t, Math.min(...ys) - t, Math.max(...xs) + t, Math.max(...ys) + t];
}
// The room side of a wall with no cabinets on it: a line straight out from the middle of the wall crosses the room's
// other walls an odd number of times on the inside (so L and U shaped rooms come out right); when both sides or neither
// do (an open room), the side facing the middle of the room (roomSideOf, views2d.js: walls all in one line go by the
// cabinets' side).
// 0.64.740: the crossing count on its own (wallSideIn3), shared with the Photo/Blender doorway backs (photo.js).
// Is the room on the side sg (+1: the wall's g.n side) of wall w at the plan point (mx, my) on it: 1 yes, 0 no.
function wallSideIn3(w, g, mx, my, sg) {
  return S.walls.reduce((n, o) => {
    if (o === w || o.hidden) return n;
    const ex = o.x2 - o.x1, ey = o.y2 - o.y1, dx = g.n.x * sg, dy = g.n.y * sg, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) return n;
    const ox = o.x1 - mx, oy = o.y1 - my, t = (ox * ey - oy * ex) / den, u = (ox * dy - oy * dx) / den;
    return t > 1 && u >= 0 && u < 1 ? n + 1 : n;
  }, 0) % 2;
}
function wallInSide3(w, g, mx, my, mid) {
  const a = wallSideIn3(w, g, mx, my, 1), b = wallSideIn3(w, g, mx, my, -1);
  if (a !== b) return a ? 1 : -1;
  return roomSideOf(w);
}
// The room side of a wall (+1: its g.n side): the side its cabinets are on (elevSide), else the side facing into the room.
function wallRoomSide3(w, g = wg(w)) {
  return S.cabinets.some(c => c.wall === w.id) || w.viewSide ? elevSide(w) : wallInSide3(w, g, (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2);
}
// 0.64.109 (Ayden 2026-12-01: "have the camera autohide walls when it looks through them so i can still easily edit
// fully drawn rooms"): every wall (with its windows, doors, stone and caps) whose room side faces away from the camera
// hides, live as the view turns, in every joined room too (each tested in its own room's frame). Cabinets stay. In the
// Realistic look a hidden wall still casts its shadow (it only stops drawing), so the room's light doesn't jump as you
// orbit. Walk always shows every wall.
const WALL_GHOST = {};
function wallGhost3(side) { return WALL_GHOST[side] || (WALL_GHOST[side] = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, colorWrite: false, depthWrite: false, side })); }
// Is the point (world) inside a room of what's drawn: on a room's plan and between its floor and its walls' tops. Each
// room is tested in its own group's frame (house.js). 0.64.509: on the room's outline (roomLoop, the shape its floor and
// ceiling take), not by counting every wall the line crosses: a hidden open side lying under a real wall, a doorway line
// inside the room or a partition flipped that count, so from the yard beside Covered Bridge's dining the camera read as
// inside and no wall hid. A room with no closed outline (an open side) takes its walls with the gaps closed
// (roomOutlineWalls(true), 0.64.521).
function camRooms3(v) {
  const list = typeof HOUSE3 === 'object' && HOUSE3.list ? HOUSE3.list.filter(h => !h.see) : [{ r: curRoom(), g: v.root }];
  return list.map(h => {
    const g = h.g || v.root.children.find(o => o.userData.room === h.r.id); if (!g || !h.r || !(h.r.walls || []).length) return null;
    const top = Math.max(...h.r.walls.map(w => +w.height || +h.r.wallHeight || 96));
    const loop = withRoom(h.r, () => roomLoop()), segs = loop ? loop.map((p, i) => [p, loop[(i + 1) % loop.length]])
      : withRoom(h.r, () => roomOutlineWalls(true)).map(o => [o.a, o.b]);
    return { g, top, segs };
  }).filter(Boolean);
}
function camInRooms3(v, cp) {
  if (!v.camRooms) v.camRooms = camRooms3(v);
  return v.camRooms.some(({ g, top, segs }) => {
    const p = g.worldToLocal(cp.clone());
    if (p.y < 0 || p.y > top) return false;
    let n = 0;
    segs.forEach(([a, b]) => { if ((a[1] > p.z) !== (b[1] > p.z) && p.x < a[0] + (p.z - a[1]) * (b[0] - a[0]) / (b[1] - a[1])) n++; });
    return n % 2 === 1;
  });
}
// Does the line from the camera to what it looks at (both in a wall's frame) pass through that wall (cut c)?
// past(x, z), in the wall's frame: is that spot inside the house? Given, a wall hides only when the house goes on past
// it. 0.64.515 (Ayden 2026-12-17: a solid black square on the dining wall in Blender): from inside, an outside wall
// whose room side read backwards (a room folded into an L, walls laid over each other) hid when the line to the
// look-at spot crossed it, and past it was only the yard, which Photo and Blender show as the plain night backdrop.
function camThroughWall3(c, p, t, past) {
  const d0 = (p.x - c.x) * c.nx + (p.z - c.z) * c.nz, d1 = (t.x - c.x) * c.nx + (t.z - c.z) * c.nz;
  if (d0 > -2 || d1 <= 0) return false;
  const s = d0 / (d0 - d1), qx = p.x + (t.x - p.x) * s, qz = p.z + (t.z - p.z) * s;
  if (Math.abs((qx - c.x) * c.ux + (qz - c.z) * c.uz) > c.half) return false;
  // The spot just past the wall, through its thickness and 6" on.
  const k = (c.thick || 4) / 2 + 6;
  return !past || past(qx + c.nx * k, qz + c.nz * k);
}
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
  v.camRooms = null;
  const tp = new THREE.Vector3();
  v.beforeDraw = () => {
    v.cam.getWorldPosition(cp);
    if (v.controls) tp.copy(v.controls.target); else tp.copy(cp);
    // 0.64.405 (Ayden 2026-12-14: "you can see background fence through everything ... through other unloaded but
    // joined rooms"): standing inside a room of the house (on its plan, under its walls' tops), nothing is cut away.
    // The test was each wall alone (is the camera behind it?), so from inside the kitchen the side and far walls of the
    // joined rooms beyond its doorways hid (the camera is behind them), and so did walls of an L-shaped room you stand
    // in: the yard fence and the sky showed through. From outside the house, or from over it, walls cut as before.
    // 0.64.509 (Ayden 2026-12-17: "joined walls dont dissapear, im trying to get saved views so i can render"): from
    // inside, a wall still hides when it stands between the camera and the spot it looks at (the line to it passes
    // through the wall from its back), so a saved view taken from one part of the house into another isn't blocked by
    // a wall of that room or of a joined one; the far walls past that spot stay, so the yard never shows through.
    const inside = !v.walk && camInRooms3(v, cp);
    list.forEach(o => {
      if (v.walk || !o.parent) return hide(o, false);
      const c = o.userData.cut, p = o.parent.worldToLocal(cp.clone());
      // 0.64.125: a ceiling step's drop hides while you look down into the room from over it.
      if (c.drop != null) return hide(o, !inside && p.y > c.drop + 2);
      if (inside) return hide(o, camThroughWall3(c, p, o.parent.worldToLocal(tp.clone()),
        (x, z) => camInRooms3(v, o.parent.localToWorld(new THREE.Vector3(x, 48, z)))));
      hide(o, (p.x - c.x) * c.nx + (p.z - c.z) * c.nz <= -2);
    });
  };
}
// One room's walls, cabinets, tops, molding, appliances and lights into v.root. o.house: one room of several (no
// floor of its own).
// 0.64.528: with ghost options drawn (ghostplans.js gplScene3), the room as drawn and then each option shown, in a group of its own.
function roomScene3(v, o) { return typeof gplScene3 === 'function' ? gplScene3(v, o) : roomSceneBase3(v, o); }
function roomSceneBase3(v, o) {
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
    if (w.hidden) { if (cutaway) { const inw = w.viewSide ? elevSide(w) : wallInSide3(w, g, mx, my, mid); v.wallCuts[w.id] = { x: mx, z: my, nx: g.n.x * inw, nz: g.n.y * inw, ux: g.u.x, uz: g.u.y, half: g.L / 2 + (w.thick || 4), thick: w.thick || 4 }; } return; }
    const grp = new THREE.Group();
    grp.position.set(mx, 0, my);
    grp.rotation.y = Math.atan2(-g.u.y, g.u.x);
    const wm = wallShadow3(wallLook3(op, R3 ? realWall3(op) : flat3(cssVar('--wall3d'), op)));
    fixtWall3(w, g, wm, wallMode !== 'faded', undefined, { ceil: wallMode === 'solid' && L.ceiling ? ceilLook3(R3 ? realCeil3() : flat3(cssVar('--wall3d'))) : null }).forEach(m => grp.add(m));
    // The room side of a wall is the side its cabinets are on (elevSide), else the side facing the middle of the room.
    const inward = wallRoomSide3(w, g);
    const cut = { x: mx, z: my, nx: g.n.x * inward, nz: g.n.y * inward, ux: g.u.x, uz: g.u.y, half: g.L / 2 + (w.thick || 4), thick: w.thick || 4 };
    grp.userData.wall = true; if (cutaway) { grp.userData.cut = cut; v.wallCuts[w.id] = cut; }
    v.root.add(grp);
    // 0.63.4: stone or panels on the room side of the wall, with real depth (walldetail.js). Not on faded walls.
    if (wallMode === 'solid' && typeof wdMeshes3 === 'function') { const dg = wdMeshes3(w, inward); if (dg) { dg.userData.wall = true; if (cutaway) dg.userData.cut = cut; v.root.add(dg); } }
    // 0.64.511: outlets, switches and baseboard (Job › Walls › Room details).
    if (wallMode === 'solid' && typeof roomDetails3 === 'function') { const rg = roomDetails3(w, inward); if (rg) { rg.userData.wall = true; if (cutaway) rg.userData.cut = cut; v.root.add(rg); } }
    // 0.64.570: the Trim style's ceiling crown, baseboard, chair rail and wainscot (roomtrim.js).
    if (wallMode === 'solid' && typeof roomTrim3 === 'function') { const tg = roomTrim3(w, inward); if (tg) { tg.userData.wall = true; if (cutaway) tg.userData.cut = cut; v.root.add(tg); } }
    // 0.64.43: Wave Wall art hung on the wall (wwart.js), every slat and rail at its real depth.
    if (typeof wwaMeshes3 === 'function') { const ag = wwaMeshes3(w, inward); if (ag) { if (cutaway) ag.userData.cut = cut; v.root.add(ag); } }
    capsOf(w).forEach(cp => {
      const cg = wallGroup(w, cp.side, cp.side === 1 ? cp.a0 : cp.a1);
      cg.add(box3(cp.t, cp.height, cp.len, wm, cp.t / 2, cp.height / 2, cp.len / 2, wallMode !== 'faded'));
      cg.userData.wall = true; if (cutaway) cg.userData.cut = cut;
      v.root.add(cg);
    });
  });
  // 0.64.430: soffits (soffits.js) in the walls' look, hiding with their wall.
  // 0.64.623: kept in v.sof3 so a ghost option's soffits are drawn the same way (ghostplans.js gplSoffits3).
  v.sof3 = null;
  if (wallMode !== 'hidden' && typeof soffits3 === 'function') { v.sof3 = { wallMat: wallLook3(op, R3 ? realWall3(op) : flat3(cssVar('--wall3d'), op)), edges: wallMode !== 'faded', cutaway }; soffits3(v, v.sof3.wallMat, v.sof3.edges, v.sof3.cutaway); }
  // 0.64.437: ceiling beams (beams.js); with the cutaway they hide while you look down from over them, like ceiling drops.
  if (typeof beams3 === 'function') { const n0 = v.root.children.length; beams3(v); if (cutaway) v.root.children.slice(n0).forEach(o => { if (o.userData.beam) { const b = beamAll().find(q => q.id === o.userData.beam); if (b) o.userData.cut = { drop: beamTop(b) - +b.h }; } }); }
  // 0.64.1: in Walk (and the walk file) the room's open sides get walls, look only (walk3d.js walkAutoWalls).
  if (wallMode !== 'hidden' && typeof walkAutoWalls === 'function' && walkWallsOn())
    WALK.autoN = (WALK.autoN || 0) + walkAutoWalls(v, wallLook3(op, R3 ? realWall3(op) : flat3(cssVar('--wall3d'), op)), L.ceiling ? ceilLook3(R3 ? realCeil3() : flat3(cssVar('--wall3d'))) : null);
  // floor and a ceiling at the tallest wall. The ceiling faces down, so it shows from inside the room and never blocks a view from above.
  if (pts.length && L.ceiling && S.walls.length) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), hgt = Math.max(...S.walls.map(w => w.height || 96));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const vc = typeof vCeiling3d === 'function' ? vCeiling3d(v, ceilLook3(R3 ? realCeil3() : flat3(cssVar('--wall3d')))) : null;
    if (vc) { vc.userData.isCeil = true; if (cutaway) vc.traverse(o => { if (o.userData.ceilDrop != null) o.userData.cut = { drop: o.userData.ceilDrop }; }); v.root.add(vc); }
    else { const cl = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), ceilLook3(R3 ? realCeil3() : flat3(cssVar('--wall3d'))));
      cl.rotation.x = Math.PI / 2; cl.position.set((x0 + x1) / 2, hgt, (y0 + y1) / 2); cl.userData.noBounds = true; cl.userData.wall = true; cl.userData.isCeil = true; v.root.add(cl); }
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
  // 0.64.359: raised floor areas (a step up in the room, floors.js), in a house too.
  if (L.floor && typeof floorAreas3 === 'function') floorAreas3(v);
  roomItems3(v, L, pts, null);
  addLights3d(v, R3, L.lights, L.ceiling);
}
/* 0.64.528: the room's cabinets, shapes, fixtures, tops and molding, split out of roomScene3 so a ghost option (ghostplans.js)
   is drawn by exactly the same code. only (a Set of item ids) draws just those items, and only the tops and molding runs
   standing wholly on them; null = everything in the room as it is. */
// 0.64.606: a lift-up top (r.lid) on its piano hinge: what was drawn for the top (its own shape, cushion and all, in the
// room's coordinates in grp) goes on a pivot along the top's back edge, shut; the knuckle stays put. Opens to 75 degrees.
const LID_OPEN = 75 * Math.PI / 180;
function lidHinge3(r, w, a, b, grp, tag) {
  const lg = wallGroup(w, r.side, r.side === 1 ? a : b, Math.max(0, r.back || 0)), L0 = b - a, hy = r.top + r.thick;
  const piv = new THREE.Group(); piv.position.set(0, hy, 0);
  piv.userData.open = { kind: 'lid', max: LID_OPEN }; piv.userData.openId = 'lid:' + r.key;
  lg.add(piv); lg.updateMatrixWorld(true);
  const inv = piv.matrixWorld.clone().invert();
  grp.children.slice().forEach(x => { x.updateMatrixWorld(true); x.applyMatrix4(inv); piv.add(x); });
  piv.rotation.x = -ease(openT[piv.userData.openId] || 0) * LID_OPEN;   // open as far as it is (after the pieces are on it)
  // The piano hinge: a brushed steel knuckle the length of the lid along its back top edge.
  const hm = mat3({ id: 'piano-hinge', name: 'Piano hinge', color: '#a9a9a6', kind: 'metal' });
  const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, Math.max(0.5, L0 - 1), 10), hm); kn.rotation.z = Math.PI / 2; kn.position.set(L0 / 2, hy, 0.05); kn.userData.layer = 'hardware';
  lg.add(tag(kn)); return lg;
}
function roomItems3(v, L, pts, only) {
  const mine = x => !only || only.has(x.id), runMine = r => !only || (r.generic && only.has(r.generic)) || (r.cabs && r.cabs.length > 0 && r.cabs.every(id => only.has(id)));
  // 0.64.606: a job top whose shape changes when a shown ghost option is in (a seat mitered into the option's seat) is
  // drawn with the option (only holds 'top:'+key) and left out of the room as drawn (GPL.skipTop, ghostplans.js gplScene3).
  const skipTop = typeof GPL === 'object' && GPL.skipTop, topMine = r => only ? runMine(r) || only.has('top:' + r.key) : !(skipTop && skipTop.has(r.key));
  const selId = ui.sel && ui.sel.type === 'cab' ? ui.sel.id : null, selCol = cssVar('--sel'), dropCol = cssVar('--drop');
  // 0.64.294: every picked cabinet is outlined in 3D (Shift/Ctrl click, box, group), not just the last one.
  const selSet = new Set(typeof multiIds === 'function' && multiIds().length > 1 && !ui.printing ? multiIds() : []);
  // Labels grow with the room so they stay readable when the whole room is in view.
  const ext = pts.length ? Math.hypot(Math.max(...pts.map(p => p[0])) - Math.min(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]))) : 120;
  const k = Math.max(1, Math.min(2.4, ext / 70));
  S.cabinets.forEach(c => {
    if (!mine(c)) return;
    const w = wall(c.wall); if (!w) return;
    const grp = wallGroup(w, c.side, c.side === 1 ? c.off : c.off + c.w, c.outset || 0);
    const hot = ui.dropCab === c.id ? dropCol : selId === c.id || selSet.has(c.id) ? selCol : null;
    const m = cabinetMeshes(c, hot ? { sel: hot, layers: L } : { layers: L }); m.position.y = c.elev; grp.add(m);
    // 0.64.25: hardware behind shut doors and drawers is hidden while walking (walk3d.js walkHwCull) until it opens.
    // 0.64.454 (Ayden 2026-12-16: "is it because its shading the inside of the cabinets even before they are open?"): it
    // was. The insides (drawer boxes, shelves, nailers, roll-outs, bins: about a third of every shadow redraw on Covered
    // Bridge) are hidden the same way, so a shut cabinet draws and shadows as just its box and fronts.
    if (hwHideable(c)) m.traverse(o => { const u = o.userData; if (u.hw || u.inside || u.layer === 'drawerBox') u.hwHide = true; });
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
    if (!mine(s)) return;
    const sel = ui.sel && ui.sel.type === 'shape' && ui.sel.id === s.id, g = shapeMesh3(s, sel ? { sel: selCol } : {});
    if (g) v.root.add(g);
  });
  if (L.shapes) fixt3d(v, selCol, only);
  const topRuns = L.tops ? countertopRuns().filter(r => r.on) : [], islTops = islandTops3(topRuns);
  topRuns.forEach(r => {
    if (!topMine(r)) return;
    const w = wall(r.wall), a = r.start - r.ovS, b = r.end + r.ovE;
    const grp = wallGroup(w, r.side, r.side === 1 ? a : b), tm = mat3(typeof topLookOf === 'function' ? topLookOf(r) : texLook(mat(r.tpl.mat), 'tops'));
    // A top with sinks gets the real cutouts through it (undermount and drop-in holes, apron notches).
    const ts = typeof topWithSinks === 'function' ? topWithSinks(r) : null, isl = islTops.get(r);
    // 0.63.12: every piece of a top knows its top (and the side it stands on), so a right-click in 3D opens that side's menu.
    const tag = (o, part) => { o.traverse(x => { x.userData.ctKey = r.key; if (part) x.userData.ctPart = part; }); return o; };
    // 0.64.595: a lift-up lid (build.js r.lid): the top and its cushion turn on a piano hinge along the back edge.
    // 0.64.606 (Ayden 2026-12-19: "one is lifted up ... when it should be closed till i open it"): drawn shut, it opens
    // like a front (userData.open kind 'lid', openId 'lid:'+key: double-click in 3D, a tap in Walk and walk files), and it
    // keeps its top's own shape (a mitered corner seat lifts as one piece), so its cushion meets the next one at the miter.
    const dst = r.lid ? new THREE.Group() : v.root;
    if (isl) { if (isl.first === r) dst.add(tag(ctTop3(r, tm, isl.outline, isl.holes))); }
    else if (ts && ts.sinks.length) dst.add(tag(ctTop3(r, tm, ts.outline, ts.holes)));
    else if (r.poly) dst.add(tag(ctTop3(r, tm)));
    else grp.add(tag(box3(r.len, r.thick, r.depth, tm, r.len / 2, r.top + r.thick / 2, r.depth / 2)));
    if (r.bs > 0) { const off = r.side === 1 ? r.ovS : r.ovE; (r.bsSegs || [[r.start, r.end]]).forEach(([s0, s1]) => { const lx = off + (r.side === 1 ? s0 - r.start : r.end - s1); grp.add(tag(box3(s1 - s0, r.bs, 0.75, tm, lx + (s1 - s0) / 2, r.top + r.thick + r.bs / 2, 0.375), 'back'));
      if (r.bsLedge) { const lt = Math.min(r.thick, 1.5); grp.add(tag(box3(s1 - s0, lt, r.bsLedge, tm, lx + (s1 - s0) / 2, r.top + r.thick + r.bs + lt / 2, r.bsLedge / 2), 'back')); } }); }
    // Side splashes where an end butts a wall (0.60.8), in front of the backsplash.
    [['S', ctX0(r)], ['E', ctX1(r) - 0.75]].forEach(([e, x]) => { if (!r['ss' + e]) return; const lx = r.side === 1 ? x - a : b - x - 0.75, bd = r.bs > 0 ? 0.75 : 0, sh = r.ssH || r.bs; grp.add(tag(box3(0.75, sh, r.depth - bd, tm, lx + 0.375, r.top + r.thick + sh / 2, bd + (r.depth - bd) / 2), e)); });
    // Waterfall ends: a panel the top's thickness from the floor up under the top, flush with its end.
    [['S', ctX0(r)], ['E', ctX1(r) - r.thick]].forEach(([e, x]) => { if (!r['wf' + e]) return; const lx = r.side === 1 ? x - a : b - x - r.thick; grp.add(tag(box3(r.thick, r.top, r.depth, tm, lx + r.thick / 2, r.top / 2, r.depth / 2), e)); });
    if (r.cushion > 0) {
      if (r.poly && !isl && !(ts && ts.sinks.length)) dst.add(tag(cushion3(r.poly, wg(w).u, r.top + r.thick, r.cushion, r.cushFab)));
      else grp.add(tag(cushion3([{ x: 0, y: 0 }, { x: r.len, y: 0 }, { x: r.len, y: r.depth }, { x: 0, y: r.depth }], { x: 1, y: 0 }, r.top + r.thick, r.cushion, r.cushFab)));
    }
    dst.add(grp);
    if (r.lid) v.root.add(lidHinge3(r, w, a, b, dst, tag));
  });
  const moldAll = L.molding ? moldingRuns() : [];
  if (L.molding) moldAll.forEach(r => {
    if (!runMine(r)) return;
    // 0.64.574: a Trim style can color its cabinet moldings (trimstyle.js trimRunColor).
    const tcol = typeof trimRunColor === 'function' ? trimRunColor(r) : null;
    const w = wall(r.wall), m = r.m, mm = (tcol && trimMat3(tcol)) || mat3(typeof moldLook === 'function' ? moldLook(r) : mat(m.mat));
    // Left and right as seen facing the wall: the start is on the left on side 1.
    const [lE, rE] = r.side === 1 ? ['S', 'E'] : ['E', 'S'];
    // 0.64.224 (Ayden 2026-12-04, fridge panel beside a 13" upper: a light hole where the short return met the upper's crown):
    // a short return runs its crown's depth further back, behind the shallower run's crown, so the two crowns overlap.
    const sb = k => { const b = r['back' + k] || 0; return b > 0 ? Math.max(0, b - (r.m.d || 0)) : 0; };
    const leftRet = r['ret' + lE], rightRet = r['ret' + rE], lExt = r['ext' + lE], rExt = r['ext' + rE], lBack = sb(lE), rBack = sb(rE);
    const a = (r.side === 1 ? r.start : r.end);
    const grp = wallGroup(w, r.side, a);
    grp.userData.moldKey = r.mkey || mrunKey(r); // 0.64.253: picked in 3D (moldgrips.js)
    const fz = r.fz, run = r.end - r.start;
    // 0.64.227 (Ayden 2026-12-04, Covered Bridge: "this looks double stepped, look more at their molding"): a stock crown,
    // cove or base is drawn in 3D with its real curved face (the same outline the Molding tab shows), not stacked boxes.
    // 0.64.254: a corner's run is a plain block in its outline when the molding has no profile drawn.
    // 0.64.256: a flat molding (Cmold) is a plain board whose face is flush with the doors and end panels (r.inset).
    const ins = r.inset || (r.corner && typeof moldFlat === 'function' && moldFlat(m) ? m.d || 0 : 0);
    // 0.64.484 (Ayden 2026-12-16: Cmold is "an L shaped piece identical system to our fillers"): a Cmold run (r.lret) is the
    // face board plus its return lying back on the cabinet top (r.drop under the face's bottom, where the doors stop short of
    // the top), one outline, so every piece (front, end returns, corners) is the L and the miters cut both boards as one.
    const bd = m.d || 0.75, lr = ins && r.lret > 0 ? r.lret : 0, rb = Math.min(Math.max(0, r.drop || 0), Math.max(0, r.h - bd));
    const flatPts = lr ? [{ x: 0, y: 0 }, { x: bd, y: 0 }, { x: bd, y: r.h }, { x: 0, y: r.h }, { x: 0, y: rb + bd }, { x: -lr, y: rb + bd }, { x: -lr, y: rb }, ...(rb > 0.001 ? [{ x: 0, y: rb }] : [])]
      : [{ x: 0, y: 0 }, { x: bd, y: 0 }, { x: bd, y: r.h }, { x: 0, y: r.h }];
    const outl0 = moldProfile({ ...m, h: r.h }) || stockMoldPts({ ...m, h: r.h }) || (r.corner || ins ? flatPts : null), outl = outl0 && ins ? outl0.map(p => ({ x: p.x - ins, y: p.y })) : outl0;
    if (outl) {
      const shp = new THREE.Shape(outl.map(p => new THREE.Vector2(p.x, p.y)));
      // 0.64.234 (Ayden 2026-12-04: "new molding doesnt miter in the corners"): each piece's ends are cut on 45° lines.
      // m0 / m1 = the start / end of the extrusion: 1 an outside corner (the outer edge runs on past the face by its
      // projection), -1 an inside corner (the face runs to the corner, the outer edge stops short), 0 square.
      const piece = (len, ry, x, z, m0 = 0, m1 = 0) => {
        if (!(len > 0.01)) return;
        const geo = new THREE.ExtrudeGeometry(shp, { depth: len, bevelEnabled: false, curveSegments: 4 }), me = new THREE.Mesh(geo, mm);
        if (m0 || m1) {
          const pa = geo.attributes.position;
          for (let i = 0; i < pa.count; i++) { const sx = ins ? pa.getX(i) : Math.max(0, pa.getX(i)), ez = pa.getZ(i); if (ez < 1e-4) pa.setZ(i, ez - m0 * sx); else if (ez > len - 1e-4) pa.setZ(i, ez + m1 * sx); }
          pa.needsUpdate = true;
          // The cut ends face along the miter now: their normals come from their own triangles.
          const g0 = geo.groups.find(g => g.materialIndex === 0), nr = geo.attributes.normal;
          if (g0) for (let t = g0.start; t < g0.start + g0.count; t += 3) {
            const v = k => new THREE.Vector3(pa.getX(t + k), pa.getY(t + k), pa.getZ(t + k)), A = v(0), n = v(1).sub(A).cross(v(2).sub(A)).normalize();
            for (let k = 0; k < 3; k++) nr.setXYZ(t + k, n.x, n.y, n.z);
          }
          nr.needsUpdate = true; geo.computeBoundingSphere(); geo.computeBoundingBox();
        }
        extrudeUV3(geo, mm, true); // 0.64.415: grain along the run at the picture's real size
        me.rotation.y = ry; me.position.set(x, r.z, z); (into || grp).add(me);
        // 0.64.570: a carved White River molding (Trim style) gets its carving along the piece (trimstyle.js).
        const om = m.orn && typeof trimOrn3 === 'function' ? trimOrn3(m, r.h, len, m0, m1, mm, ins) : null;
        if (om) { om.rotation.y = ry; om.position.copy(me.position); (into || grp).add(om); }
        if (!R3) { const ol = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat3()); ol.rotation.y = ry; ol.position.copy(me.position); (into || grp).add(ol); }
      };
      let into = null;
      // 0.64.254: a 45° / 90° corner's crown follows its door faces (r.path in the cabinet's frame), each piece cut to
      // its neighbors (r.miters), with a flat filler under it cut on the same lines.
      if (r.corner) {
        const cg = wallGroup(w, r.side, r.frame.left, r.frame.out), P = r.path, T = r.miters; into = cg;
        for (let i = 0; i + 1 < P.length; i++) {
          const a = P[i], b = P[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z); if (!(len > 0.01)) continue;
          const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
          piece(len, Math.atan2(-u.x, -u.z), b.x, b.z, T[i + 1], T[i]);
        }
        // 0.64.356 (Ayden 2026-12-11: "i dont like these panels built into the crown, the tiered crown will be attached to
        // the cmold, get rid of all top panels"): no flat filler board under the molding (was 0.64.224-0.64.346).
        v.root.add(cg); return;
      }
      const x0 = -lExt, x1 = run + rExt;
      // How each end of the front piece meets what is beside it: an outside miter onto a return, an inside miter on a
      // corner of two walls, or into a deeper run's return that comes back to this run's face (its short return).
      const cin = e => r['cin' + e], md = m.d || 0;
      const intoRet = e => { const at = e === 'S' ? r.start : r.end, oe = e === 'S' ? 'E' : 'S';
        return !r['ret' + e] && !cin(e) && moldAll.some(o => o !== r && o.wall === r.wall && o.side === r.side && !o.base === !r.base && Math.abs(o.z - r.z) < 0.5 && o['ret' + oe] && Math.abs((oe === 'S' ? o.start : o.end) - at) < 0.3 && Math.abs((o['back' + oe] || 0) - (r.fz + md)) < 0.3); };
      const endM = e => r['mj' + e] != null ? r['mj' + e] : r['ret' + e] ? 1 : cin(e) || intoRet(e) ? -1 : 0, endX = e => cin(e) === 'stop' ? (ins ? -md : md) : 0;
      const f0 = leftRet ? 0 : x0 - endX(lE), f1 = rightRet ? run : x1 + endX(rE);
      piece(f1 - f0, -Math.PI / 2, f1, fz, endM(rE), endM(lE));
      // 0.64.356 (Ayden 2026-12-11: "get rid of all top panels"): no 3/4" flat filler board laid on the cabinet tops
      // under the molding any more (0.64.224 put one there); a tier attaches to the face of the molding under it.
      // A flat board's return lies on the end panel's face: 0.02" proud so the panel top it covers never shows through.
      const pr = ins ? 0.02 : 0;
      if (leftRet) piece(fz - lBack, Math.PI, x0 + m.d - pr, fz, 1, lBack > 0 ? -1 : 0);
      if (rightRet) piece(fz - rBack, 0, x1 - m.d + pr, rBack, rBack > 0 ? -1 : 0, 1);
      v.root.add(grp); return;
    }
    const steps = m.profile === 'flat' ? [[1, 1]] : m.profile === 'base' ? [[0.8, 1], [0.2, 0.55]] : m.profile === 'crown' ? [[0.45, 0.4], [0.55, 1]] : [[0.5, 0.55], [0.5, 1]];
    // 0.64.415: a block molding's grain runs along the run and its returns too (box3 runs it up a face).
    let y = r.z; const gm = grainAcross3(mm);
    steps.forEach(([hf, df]) => {
      const h = r.h * hf, d = m.d * df;
      const x0 = leftRet ? -d : -lExt, x1 = run + (rightRet ? d : rExt);
      grp.add(box3(x1 - x0, h, d, gm, (x0 + x1) / 2, y + h / 2, fz + d / 2));
      if (leftRet && fz - lBack > 0.01) grp.add(box3(d, h, fz - lBack, gm, x0 + d / 2, y + h / 2, (fz + lBack) / 2));
      if (rightRet && fz - rBack > 0.01) grp.add(box3(d, h, fz - rBack, gm, x1 - d / 2, y + h / 2, (fz + rBack) / 2));
      y += h;
    });
    v.root.add(grp);
  });
  // 0.64.253: the molding run picked in the Molding panel shows a box round it.
  const mSel = typeof mgSelKey === 'function' ? mgSelKey() : '';
  if (mSel && !only) v.root.children.filter(o => o.userData && o.userData.moldKey === mSel).forEach(o => { const bh = new THREE.BoxHelper(o, 0x2563eb); bh.userData.noBounds = true; v.root.add(bh); });
}
// Every opening of the cabinet is closed off by a door or drawer front you can't see through (no open shelf, no glass).
function hwHideable(c) {
  try {
    if (typeof openable === 'function' && !openable(c)) return false;
    const fr = computeFronts(c); if (!fr.length || fr.some(f => f.type === 'open')) return false;
    // 0.64.454: a front with a U notch pull (cut into its top edge) shows the drawer box through the notch.
    if (fr.some(f => { const pp = typeof pullPlacement === 'function' && pullPlacement(c, f); return !!(pp && pp.hw && pp.hw.notch); })) return false;
    return !fr.some(f => { const ds = (frontStyle(c, f) || {}).ds || {}; return dsHasInlay(ds) || ds.panelType === 'open'; });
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
// 0.64.514: the start / Close up view (Viewer3D.lookRoom); kept out of the class, which walk files carry.
function lookRoomOf(v, dir) {
  if (!v.ok) return;
  // The middle of the room's cabinets (where the room is used: a dining corner or hall folded into it does not pull
  // the view off them), else of its outline, else of its walls.
  const ws = (S.walls || []).filter(w => !w.island), loop = typeof roomLoop === 'function' ? roomLoop() : null;
  const cp = (S.cabinets || []).flatMap(c => { try { return cabPoly(c) || []; } catch (_) { return []; } });
  const pts = cp.length > 2 ? cp : loop && loop.length > 2 ? loop.map(p => ({ x: p[0], y: p[1] })) : ws.flatMap(w => [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }]);
  if (pts.length < 2) { v.look(dir); return; }
  if (v.walk && typeof walkStop === 'function') walkStop();
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (x1 - x0 < 12 && y1 - y0 < 12) { v.look(dir); return; }
  const c = new THREE.Vector3((x0 + x1) / 2, 36, (y0 + y1) / 2), R = Math.max(x1 - x0, y1 - y0) / 2;
  const d = new THREE.Vector3(dir.x, dir.y, dir.z).normalize();
  // The camera may stand in the room (clear of every wall) or up over the wall tops (the ceiling hides from above).
  // Anywhere else (inside or behind a wall: a small room) the close view would look at wall backs, so it falls back to
  // the whole-room fit (look), as Ayden asked.
  const dist = Math.max(60, R * 1.3);
  const top = Math.max(96, ...ws.map(w => +w.height || 96)), at = k => c.clone().add(d.clone().multiplyScalar(k));
  const clear = q => q.y >= top + 6 || ((!loop || vInPoly(q.x, q.z, loop)) && ws.every(w => !w.hidden ? segDist({ x: q.x, y: q.z }, w).d > (+w.thick || 4) / 2 + 12 : true));
  if (!clear(at(dist))) { v.look(dir); return; }
  v.controls.target.copy(c);
  v.cam.position.copy(at(dist));
  v.orthoH = R * 2.2; v.ortho.zoom = 1; v.resize();
  v.cam.lookAt(c); v.controls.update(); v.requestRender();
}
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
  // 0.64.514: Close up: the picked cabinet when there is one, else the middle of the room (lookRoom).
  else if (k === 'close') { if (ui.sel && ui.sel.type === 'cab' && cab(ui.sel.id)) view3dPreset(v, 'sel'); else { const d = v.cam.position.clone().sub(v.controls.target); v.lookRoom(d.lengthSq() ? d : roomViewDir(0.75)); } }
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
// The stock outline of a crown, cove or base molding (x out from the face, y up), sampled from the Molding tab's curves.
function stockMoldPts(m) {
  const d = m.d, h = m.h, out = [], P = (x, y) => out.push({ x, y });
  const bez = (a, b, c, e, n = 14) => { for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; P(u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * e[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * e[1]); } };
  if (m.profile === 'crown') { P(0, 0); P(d * 0.22, 0); P(d * 0.22, h * 0.08); bez([d * 0.22, h * 0.08], [d * 0.22, h * 0.45], [d * 0.95, h * 0.4], [d * 0.92, h * 0.86]); P(d, h * 0.9); P(d, h); P(0, h); }
  else if (m.profile === 'cove') { P(0, 0); P(d * 0.18, 0); bez([d * 0.18, 0], [d * 0.2, h * 0.55], [d * 0.5, h * 0.86], [d, h * 0.86]); P(d, h); P(0, h); }
  else if (m.profile === 'base') { P(0, 0); P(d, 0); P(d, h * 0.74); bez([d, h * 0.74], [d, h * 0.86], [d * 0.4, h * 0.84], [d * 0.35, h * 0.96]); P(d * 0.3, h); P(0, h); }
  else return null;
  return out;
}
