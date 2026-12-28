/* ---------- Textures (0.48.3): how each surface looks, kept apart from what it is made of ----------
   A pick is '#rrggbb' (a paint color), 'textures/...' (a photo from the texture library) or 'm:<material id>' (that
   material's look). Picks are saved as tex: { surface: pick } on the job (S.job.tex), a room (room.tex) or one cabinet
   (c.tex). A blank pick follows the level above, and with no pick anywhere a surface shows its material, so the door
   style, cabinet materials and finish material still decide the look until a texture is picked. Textures never change
   the cut list or the price. */
'use strict';
const TEX_SURF = [
  ['doors', 'Doors'], ['drawers', 'Drawer fronts'], ['finished', 'Finished ends'], ['inside', 'Cabinet inside'],
  ['toe', 'Toe skin'], ['drawerBox', 'Drawer boxes'], ['pulls', 'Pulls'], ['tops', 'Countertops'], ['molding', 'Molding'],
  ['walls', 'Walls'], ['ceiling', 'Ceiling'], ['floor', 'Floor'],
];
// Surfaces a single cabinet can have its own pick for; tops, walls, ceiling and floor belong to the room. A cabinet's molding
// pick colors the molding run it is in (0.58.16).
const TEX_CAB = ['doors', 'drawers', 'finished', 'inside', 'toe', 'drawerBox', 'pulls', 'molding'];
// The first tile sets these three at once, for a one-color job.
const TEX_ALL = ['doors', 'drawers', 'finished'];
const TEX_PAINTS = [['#ffffff', 'White'], ['#f3efe6', 'Off-white'], ['#ece3cf', 'Cream'], ['#d9d6cf', 'Light grey'], ['#a9a8a3', 'Grey'], ['#5f6266', 'Charcoal'],
  ['#232427', 'Black'], ['#2a3a55', 'Navy'], ['#4f6f8f', 'Blue'], ['#8f9f86', 'Sage'], ['#3f5a45', 'Green'], ['#b5a48c', 'Taupe'], ['#7a4b32', 'Brown'], ['#c9a77a', 'Natural oak']];
// Wall paints (0.62.5, Ayden 2026-11-24: "a wall texture setting in job settings, so we can adjust color of paints"):
// common soft house paints for walls and ceilings, shown in place of the cabinet paints when the walls or ceiling are picked.
const WALL_PAINTS = [['#f4f2ec', 'White'], ['#efe9dc', 'Warm white'], ['#e6dccb', 'Cream'], ['#ddd3c2', 'Beige'], ['#cfc6b8', 'Greige'], ['#d6d6d2', 'Light grey'],
  ['#bdbcb6', 'Grey'], ['#8e8f8c', 'Dark grey'], ['#b9ab97', 'Taupe'], ['#b7bfa8', 'Sage'], ['#b9c7cf', 'Soft blue'], ['#5d7180', 'Slate blue'], ['#2e3a4e', 'Navy'], ['#4a4c4f', 'Charcoal']];
const isRoomSurf = k => k === 'walls' || k === 'ceiling';
const paintsFor = k => isRoomSurf(k) ? WALL_PAINTS : TEX_PAINTS;
// Drywall finish of the walls: the room's own, else the job's. Look only (Realistic 3D, Walk, the walk file, Photo, Blender).
// 0.64.510 (Ayden 2026-12-17: "plaster walls, you know how its not perfect and you can kind of see the texture"): Plaster,
// a hand-troweled skim coat: soft swells, overlapping trowel passes with a faint ridge where they meet, a little shine
// where the trowel pressed and a slight tone drift.
const WALL_FINS = [['smooth', 'Smooth'], ['orange', 'Orange peel'], ['knock', 'Knockdown'], ['plaster', 'Plaster, hand troweled']];
function wallFinOf(r) { r = r || curRoom(); return (r && r.wallFin) || S.job.wallFin || 'smooth'; }
// Inches one finish picture covers (it tiles without seams). Plaster's trowel passes are big, so its picture is bigger.
const wallFinIn = fin => fin === 'plaster' ? 48 : 24;
/* The finish as surface pictures for the paint, N x N, tiling without seams: which = 'normal' (a normal map from the
   finish's heights), 'rough' (roughness, plaster's burnish) or 'tone' (multiplies the paint, near white; plaster only).
   A pure pixel loop (only noise2), so it runs on the helper thread (lateCanvas3 in preload.js).
   Orange peel: fine even speckle. Knockdown: flat raised splats an inch or two across with a little speckle on top.
   Plaster (0.64.510), heights in inches over 48 in: the wall's soft swells (a foot or two across), the trowel passes
   (about 7 in, each a slightly tilted flat that melts into the ones round it, outlines bent by noise so they read as
   swept strokes, a faint lip where one laps the next) and a fine sand grain; a little shine where the trowel pressed
   and a slight tone drift. The Blender add-on draws the same surface without a picture (_plaster in
   blender/cabinet_designer_blender.py); keep the two alike. */
function wallFinPixels(d, N, _h, fin, which) {
  const h = new Float32Array(N * N), plaster = fin === 'plaster', sh = plaster ? new Float32Array(N * N) : null, tn = plaster ? new Float32Array(N * N) : null;
  if (plaster) {
    const G = 7, n1 = noise2(73), n2 = noise2(91), n3 = noise2(113), n4 = noise2(151), n5 = noise2(197), md = a => ((a % G) + G) % G;
    let seed = 509; const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
    const C = []; // each pass: its centre in its cell, its tilt and how hard it was pressed
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = rnd() * Math.PI * 2, k = rnd(); C.push({ x: i + 0.1 + 0.8 * rnd(), y: j + 0.1 + 0.8 * rnd(), tx: Math.cos(a) * k, ty: Math.sin(a) * k, p: rnd() }); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, w = y / N;
      const gx = u * G + 1.1 * (n1(u * 3, w * 3, 3, 3) - 0.5) + 0.3 * (n2(u * 9, w * 9, 9, 9) - 0.5);
      const gy = w * G + 1.1 * (n2(u * 3 + 1.5, w * 3, 3, 3) - 0.5) + 0.3 * (n1(u * 9, w * 9 + 4.5, 9, 9) - 0.5);
      const ci = Math.floor(gx), cj = Math.floor(gy);
      let d1 = 9, d2 = 9, sw = 0, sp = 0, spr = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = ci + di, jj = cj + dj, c = C[md(jj) * G + md(ii)], dx = gx - (c.x + ii - md(ii)), dy = gy - (c.y + jj - md(jj)), q = dx * dx + dy * dy;
        // Every pass near the point counts, the nearest most (like Blender's Smooth F1).
        const wt = Math.exp(-q / 0.25); sw += wt; sp += wt * (c.tx * dx + c.ty * dy); spr += wt * c.p;
        if (q < d1) { d2 = d1; d1 = q; } else if (q < d2) d2 = q;
      }
      const press = spr / sw, e = Math.sqrt(d2) - Math.sqrt(d1), b = Math.min(1, e / 0.14), lap = 1 - b * b * (3 - 2 * b), i = y * N + x;
      h[i] = 0.32 * (n3(u * 4, w * 4, 4, 4) - 0.5 + 0.5 * (n4(u * 9, w * 9, 9, 9) - 0.5)) + 0.12 * sp / sw + 0.002 * lap + 0.006 * (n5(u * 380, w * 380, 380, 380) - 0.5);
      sh[i] = Math.max(0, Math.min(1, 0.5 * (1 - lap) * (0.5 + press) + 0.35 * (n4(u * 11, w * 11, 11, 11) - 0.5)));
      tn[i] = n1(u * 4, w * 4 + 3.3, 4, 4) - 0.5 + 0.3 * (press - 0.5);
    }
  } else {
    const n1 = noise2(5), n2 = noise2(17), n3 = noise2(41);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, w = y / N; let v;
      if (fin === 'knock') {
        const q = 0.55 * n1(u * 12, w * 12, 12, 12) + 0.3 * n2(u * 30, w * 30, 30, 30) + 0.15 * n3(u * 70, w * 70, 70, 70), t = Math.min(1, Math.max(0, (q - 0.5) / 0.16));
        v = 0.3 + 0.5 * t * t * (3 - 2 * t) + 0.08 * (n3(u * 200, w * 200, 200, 200) - 0.5);
      } else v = 0.5 + 0.6 * (n3(u * 150, w * 150, 150, 150) - 0.5) + 0.4 * (n2(u * 290, w * 290, 290, 290) - 0.5);
      h[y * N + x] = v;
    }
  }
  // Slope: plaster's heights are inches (a pixel is 48/N in), so its slope is real; the others are scaled to look like
  // the bump maps they were before 0.64.510.
  const k = plaster ? N / 48 / 2 : fin === 'knock' ? 0.9 : 0.6, at = (x, y) => h[(((y % N) + N) % N) * N + (((x % N) + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, o = i * 4;
    if (which === 'normal') {
      const dx = (at(x + 1, y) - at(x - 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.hypot(dx, dy, 1);
      d[o] = Math.round((0.5 - 0.5 * dx / l) * 255); d[o + 1] = Math.round((0.5 + 0.5 * dy / l) * 255); d[o + 2] = Math.round((0.5 + 0.5 / l) * 255);
    } else d[o] = d[o + 1] = d[o + 2] = which === 'rough' ? Math.round((0.95 - (sh ? 0.17 * sh[i] : 0)) * 255) : Math.round(Math.max(0, Math.min(255, 249 + (tn ? 9 * tn[i] : 6))));
    d[o + 3] = 255;
  }
}
// The pictures of finish fin, made once and shared by every paint color (on the helper thread when there is one).
function drywallMaps(fin) {
  const c = drywallMaps.c || (drywallMaps.c = {}); if (c[fin]) return c[fin];
  const N = fin === 'plaster' ? 1024 : 512;
  const one = (which, fill) => {
    if (typeof lateCanvas3 === 'function') return lateCanvas3(N, N, 'wallFinPixels', [fin, which], fill);
    const e = document.createElement('canvas'); e.width = e.height = N; const g = e.getContext('2d'), img = g.createImageData(N, N);
    wallFinPixels(img.data, N, N, fin, which); g.putImageData(img, 0, 0); return e;
  };
  return (c[fin] = { normal: one('normal', '#8080ff'), rough: fin === 'plaster' ? one('rough', '#f2f2f2') : null, tone: fin === 'plaster' ? one('tone', '#ffffff') : null });
}
// Painted drywall for Realistic 3D: the paint color with the finish as surface maps (UVs are inches / 24, see box3).
// 0.64.510: a normal map, not a bump map: the path tracer (Photo) and the glTF file (Blender, walk file) carry normal maps
// and dropped bump maps, so Orange peel and Knockdown only ever showed in the live view. The material says it is a wall
// and which finish (surfKind, wallFin, paint) so Blender can give plaster its own endless, untiled surface.
function paint3(color, fin, op = 1) {
  const k = op >= 0.98 ? 1 : Math.round(op * 50) / 50, key = color + '|' + fin + '|' + k, c = paint3.c || (paint3.c = {});
  if (c[key]) return c[key];
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.95, envMapIntensity: 0.3, transparent: k < 1, opacity: k, depthWrite: k >= 1 });
  if (fin !== 'smooth' && k >= 1) {
    const T = paint3.t || (paint3.t = {}), mk = cvs => { const t = new THREE.CanvasTexture(cvs); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.repeat.setScalar(24 / wallFinIn(fin)); return t; };
    const tx = T[fin] || (T[fin] = (() => { const q = drywallMaps(fin), o = { normal: mk(q.normal) }; if (q.rough) o.rough = mk(q.rough); if (q.tone) { o.tone = mk(q.tone); if ('encoding' in o.tone && THREE.sRGBEncoding) o.tone.encoding = THREE.sRGBEncoding; } return o; })());
    m.normalMap = tx.normal; m.normalScale.set(1, 1);
    if (tx.rough) { m.roughnessMap = tx.rough; m.roughness = 1; }
    if (tx.tone) m.map = tx.tone;
    m.userData.surfKind = 'wall'; m.userData.wallFin = fin; m.userData.paint = '#' + new THREE.Color(color).getHexString();
  }
  m.userData.texScale = 24;
  return (c[key] = m);
}

// The pick that shows on surface k of cabinet c (or of the open room when c is not given).
// 0.64.190 (Ayden 2026-12-03, Covered Bridge: "updated the colors on doors but not panels"): an automatic end panel takes
// the color picks of the cabinet it belongs to, so a cabinet colored on its own has matching end panels.
function texPickOf(k, c) {
  const r = curRoom();
  // 0.64.618 (Ayden 2026-12-19, Refuge on the home PC: "the shelves are wrong"): a room's, job's or kind's color pick is a
  // look on the finish the cabinet follows. A cabinet with a finish of its own (Harding Oak floating shelves in a Grey
  // kitchen) showed the room's Grey on its fronts and finished parts; those surfaces now show its own finish material, and
  // only its own picks change them. Its automatic end panels go with it. Inside, drawer boxes, pulls and molding still follow.
  const own = !!c && FIN_SURF.includes(k) && ownFinish(c);
  if (c && c.autoOf && typeof cab === 'function') { const o = cab(c.autoOf); if (o && o.tex && !c.tex) c = o; else if (o && !c.tex) c = { cat: o.cat }; }
  if (own) return texOwn(c, k) || (k === 'toe' ? texOwn(c, 'doors') || texOwn(c, 'finished') : '');
  // 0.64.294 (Ayden 2026-12-08: "bases toe skin should follow the color of the attached base"): a cabinet's toe skin wears
  // the cabinet's own color, the color picked for its kind (Bases), then the room's or job's front color; a room or job Toe
  // skin pick only shows on cabinets with no color picked (a cabinet's own Toe skin pick still wins).
  if (k === 'toe' && c) return texOwn(c, 'toe') || texOwn(c, 'doors') || texOwn(c, 'finished') || texCatPick(c, 'toe') || texCatPick(c, 'doors') || texCatPick(c, 'finished') || texGen('doors', r) || texGen('finished', r) || texGen('toe', r);
  return texOwn(c, k) || texCatPick(c, k) || texGen(k, r);
}
const FIN_SURF = ['doors', 'drawers', 'finished', 'toe'];
// The cabinet (or the cabinet an automatic end panel belongs to) picks a finish other than the one its room or job gives it.
function ownFinish(c) {
  const o = c.autoOf && typeof cab === 'function' ? cab(c.autoOf) : null, f = c.finish || (o && o.finish) || '';
  return !!f && typeof roomSet === 'function' && f !== roomSet('finish');
}
const texOwn = (c, k) => (c && c.tex && TEX_CAB.includes(k) && c.tex[k]) || '';
const texGen = (k, r) => (r && r.tex && r.tex[k]) || (S.job.tex && S.job.tex[k]) || '';
/* 0.64.294 (Ayden 2026-12-08: "add one called like bases and walls that way i can swap those out"): picks for every cabinet
   of one kind, saved on the room or job as 'Base.doors', 'Wall.finished'... They sit between a cabinet's own pick and
   the plain room/job pick. */
const TEX_KINDS = [['Base', 'Bases'], ['Wall', 'Uppers'], ['Tall', 'Talls']];
const TEX_KIND_KEYS = ['doors', 'drawers', 'finished'];
const texKindOf = c => { const k = c && (typeof cabKind === 'function' ? cabKind(c) : c.cat); return k && TEX_KINDS.some(([x]) => x === k) ? k : ''; };
function texCatPick(c, k) {
  const cat = texKindOf(c); if (!cat || !TEX_CAB.includes(k)) return '';
  const r = curRoom(), key = cat + '.' + k;
  return (r && r.tex && r.tex[key]) || (S.job.tex && S.job.tex[key]) || '';
}
// Keys plus the same keys for each kind, so a whole-room or whole-job pick reaches the kind picks too.
const texWithKinds = keys => [...keys, ...TEX_KINDS.flatMap(([cat]) => keys.filter(k => TEX_CAB.includes(k)).map(k => cat + '.' + k))];
// The keys a Textures tile writes, and the surface it stands for.
const texTileKeys = k => k === 'all' ? TEX_ALL : k.startsWith('kind:') ? TEX_KIND_KEYS.map(x => k.slice(5) + '.' + x) : [k];
const texSurfOf = k => k.includes('.') ? k.split('.')[1] : k;
const skinHash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
// A look-only stand-in for material m wearing pick p. It keeps m's size and kind; mat(id) finds it (SKINS in core.js) so the
// elevation can make its texture pattern.
function skinOf(p, m) {
  const base = m || { kind: 'sheet', thick: 0.75 }, kind = base.kind || 'sheet', id = 'sk' + skinHash(p + '|' + kind);
  let lk = null;
  if (p[0] === '#') lk = { name: 'Paint color', color: p, texture: null, procedural: null, texScale: 24 };
  else if (p.startsWith('fl:')) { const f = typeof floorOf === 'function' && floorOf(p.slice(3)); if (!f) return m; lk = { name: f.n, color: f.col, texture: null, procedural: null, texScale: typeof floorRep === 'function' ? floorRep(f) : 96 }; }
  else if (isLibTex(p)) {
    // 0.64.189: one redraw when the list arrives. Every surface asked again while it loaded and each added its own redraw,
    // so a room with library pictures rebuilt hundreds of times in a row (Tracy Argyle's Laundry froze the app for minutes).
    if (typeof loadTexLib === 'function' && !TEXLIB && !skinOf.wait) skinOf.wait = loadTexLib().then(() => { if (typeof redrawView === 'function') redrawView(); });
    const t = (TEXLIB || []).find(x => 'textures/' + x.p === p);
    lk = { name: t ? t.n : 'Photo', color: (t && t.col) || base.color || '#cccccc', texture: p, procedural: null, texScale: t && t.in > 0 ? t.in : p.startsWith('textures/Veneer/') ? 39.4 : kind === 'top' || (t && t.c === 'Tops') ? 48 : 24 };
  } else if (p.startsWith('m:')) {
    const src = S.materials.find(x => x.id === p.slice(2)); if (!src) return m;
    lk = { name: src.name, color: src.color, texture: src.texture, procedural: src.procedural, texScale: src.texScale || 24 };
  }
  if (!lk) return m;
  return (SKINS[id] = { ...base, ...lk, id, kind, dynamic: false, skin: p });
}
// 0.64.476: how many boards stand side by side across material m's picture (textures/index.json brd, e.g. the Aged Oak
// T&G picture holds 8 boards), 0 for a picture that is not boards. A single board cut from such a material shows one
// of those boards (oneBoardUV3), not a slice of the whole panel.
function texBoards(m) {
  const p = m && m.texture; if (!p || typeof TEXLIB === 'undefined' || !TEXLIB) return 0;
  const t = TEXLIB.find(x => 'textures/' + x.p === p); return (t && +t.brd) || 0;
}
// Material m as it should look on surface k of cabinet c.
function texLook(m, k, c) { const p = texPickOf(k, c) || (k === 'toe' ? texPickOf('finished', c) : ''); return p ? skinOf(p, m) : m; }
/* 0.64.591 (Ayden 2026-12-19: "i need butcherblock textures in our cabinet designer for tops, i also need an easy way to swap
   top texture"): butcher block pictures by wood (textures/Tops/Butcher Block, edge-glued staves cut from the wood scans, grain
   along the picture, 48" across; made by tools/butcher-block-textures.py). A top's look, in order: its own pick (Look on the
   picked top's item bar or its right-click menu, kept on the top as tex.tops), the room's or job's Countertops pick, then a
   butcher block style with no countertop picture of its own shows its wood's picture (by name, the same wood that prices it). Look only:
   the cut list and price follow the top's style. */
const BB_TEX = [['walnut', 'Walnut'], ['maple', 'Maple'], ['cherry', 'Cherry'], ['hickory', 'Hickory'], ['whiteoak', 'White Oak'], ['redoak', 'Red Oak'], ['acacia', 'Acacia'], ['beech', 'Beech'], ['hevea', 'Hevea']];
const bbTexPath = k => { const w = BB_TEX.find(x => x[0] === k); return w ? `textures/Tops/Butcher Block/${w[1]}.jpg` : ''; };
function topLookOf(r) {
  const m = r && r.tpl ? mat(r.tpl.mat) : null, p = (r && r.texPick) || texPickOf('tops');
  if (p) return skinOf(p, m);
  // A plain wood photo or scan on the material (Wood/, Veneer/) is one board's face, not a glued-up top: it shows staves too.
  const k = m && (!m.texture || /^textures\/(Wood|Veneer)\//.test(m.texture)) && typeof bbWood === 'function' ? bbWood(r.tpl) : null;
  return k ? skinOf(bbTexPath(k), m) : m;
}
// The color a cabinet shows on top (0.64.294, Ayden 2026-12-08: "molding should follow the color of the attached product",
// "for two tone hoods and other things it would follow the color on the top"): its own pick, else its kind's pick, for the
// finished ends and box (the top of a hood or a cabinet), then the doors.
function texTopPick(c, kindToo) {
  if (!c) return '';
  if (c.autoOf && typeof cab === 'function') { const o = cab(c.autoOf); if (o) c = o; }
  return texOwn(c, 'finished') || texOwn(c, 'doors') || texOwn(c, 'drawers') || (kindToo ? texCatPick(c, 'finished') || texCatPick(c, 'doors') : '');
}
// 0.64.325 (Ayden 2026-12-10, Covered Bridge pantry: "leave all cabinet tops showing cabinet color ... like just cabinet tops
// unless i specify otherwise or change the material of the parts myself"): a cabinet's top panel shows the cabinet material
// (with the room's or job's Cabinet inside pick), not the paint a Finished box, a Finished interior or the cabinet's own
// color picks put on the rest of the box. Ayden can still color it by changing the top's material.
function topLook(m) { return m ? texLook(m, 'inside') : m; }
const topLook3 = (c, m, M, dflt) => { const l = topLook(m, c); return l ? M(l) : dflt; };
// Finished interior (c.finInt, Ayden 2026-11-20): the inside looks like the picked finish (with its Finished look pick),
// the same way the cut list cuts it from the finish material. Look only.
function inLook(m, k, c) {
  // 0.64.200 (Ayden 2026-12-03, Covered Bridge pantry: painted frame, stained T&G back and shelves): a cabinet's own Inside
  // pick wins over the finished-interior look, so the back and shelves can wear a stain while the box shows the paint.
  if (k === 'inside' && c && c.tex && c.tex.inside) return texLook(m, 'inside', c);
  if (c && c.finInt && typeof finishMat === 'function') { const f = mat(finishMat(c)); if (f) return texLook(f, 'finished', c); }
  return texLook(m, k, c);
}
// A cabinet marked Finished shows its whole box as finished; otherwise the box is the inside.
const boxKey = c => (c && c.finished ? 'finished' : 'inside');
const frontKey = f => (f && (f.type === 'drawer' || f.type === 'false') ? 'drawers' : 'doors');
// Mozaik products: doors, toe skins and show parts by part type; the box follows Finished.
function mozSurf(q, c) {
  const t = (q && (q.type || q.t)) || '';
  if (/^(DOOR|DOORFRAME|DOORPANEL)$/.test(t)) return 'doors';
  if (t === 'TOESKIN') return 'toe';
  const g = q && (q.group || (typeof mozGroup === 'function' ? mozGroup(t) : ''));
  return g === 'show' ? 'finished' : g === 'back' ? 'inside' : boxKey(c);
}
const pickColor = (p, m) => !p ? '' : p[0] === '#' ? p : ((skinOf(p, m) || {}).color || '');
// Pull finish: a pick's color, else the pull's own.
function pullColor(c, h) { return pickColor(texPickOf('pulls', c)) || (h && h.finish) || '#333333'; }
// Walls and floor (3D and the elevation's wall).
function wallLook3(op, def) {
  const p = texPickOf('walls'), fin = wallFinOf();
  if (!p) return R3 && fin !== 'smooth' ? paint3('#eceae5', fin, op) : def;
  if (p[0] === '#') return R3 ? paint3(p, fin, op) : flat3(p, op);
  if (op < 0.98) return flat3(pickColor(p), op);
  return mat3(skinOf(p, { kind: 'sheet' }));
}
// The ceiling has its own paint (0.62.5); before, it took the wall pick. In Realistic it keeps the soft bounce glow.
function ceilLook3(def) {
  const p = texPickOf('ceiling'); if (!p) return def;
  if (p[0] !== '#') return mat3(skinOf(p, { kind: 'sheet' }));
  if (!R3) return flat3(p);
  const c = ceilLook3.c || (ceilLook3.c = {});
  return c[p] || (c[p] = new THREE.MeshStandardMaterial({ color: new THREE.Color(p), emissive: new THREE.Color(p).multiplyScalar(0.36), roughness: 0.95, envMapIntensity: 0.3 }));
}
function floorLook3(def, geo, w, h, pick) {
  const p = pick || texPickOf('floor'); if (!p) return def;
  // 0.63.48: a painted floor from the Room tab's Floor list (FLOORS in landscape.js), one picture per 96".
  if (p.startsWith('fl:')) {
    const f = typeof floorOf === 'function' && floorOf(p.slice(3)); if (!f) return def;
    const rp = typeof floorRep === 'function' ? floorRep(f) : 96, uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / rp, uv.getY(i) * h / rp);
    return floorMat3(f);
  }
  const m = skinOf(p, { kind: 'sheet' }), mm = mat3(m), k = (mm.userData && mm.userData.texScale) || m.texScale || 24, uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / k, uv.getY(i) * h / k);
  return mm;
}
const wallFill2d = () => { const p = texPickOf('walls'); return p ? ` style="fill:${esc(pickColor(p))}"` : ''; };

/* ----- What each surface shows when nothing is picked: its material (or the pull's finish) ----- */
function texBase(k, c) {
  if (k === 'doors' || k === 'drawers') { const t = doorTpl(cabSet(c, 'doorT')), ds = withFinish(doorStyle(k === 'drawers' ? t.drawer || t.door : t.door), c); return mat(ds.mat); }
  if (k === 'finished') return mat(finishMat(c || null));
  const mt = cabMatTOf(c), cm = mat(mt.carcass);
  if (k === 'inside') return cm;
  if (k === 'toe') return toeMat(c, mt) || cm;
  if (k === 'drawerBox') return mat(cabDrawerMatT(c).sides);
  if (k === 'tops') return mat(countertop(roomSet('countertop')).mat);
  if (k === 'molding') { const m = S.moldings.find(x => x.id === roomSet('molding')) || S.moldings[0]; return moldFinishLook(m && mat(m.mat), c); }
  if (k === 'pulls') { const t = doorTpl(cabSet(c, 'doorT')), h = hw(t.pull); return { id: '_pull', color: (h && h.finish) || '#333333' }; }
  if (k === 'walls') return { id: '_wall', name: 'Wall', color: cssVar('--wall3d') || '#ece9e2' };
  if (k === 'ceiling') return { id: '_ceil', name: 'Ceiling', color: '#f2f0ec' };
  if (k === 'floor') return { id: '_floor', name: 'Wood floor', color: '#b98d5f', procedural: 'oak' };
  return null;
}

/* ----- The Textures tab under the drawing ----- */
function texLevel() {
  const many = multiIds().length > 1, c = ui.sel && ui.sel.type === 'cab' && !many ? cab(ui.sel.id) : null;
  let s = ui.texScope || 'job';
  // 0.64.294: with several cabinets picked, the cabinet level is all of them ("These N picked").
  if ((s === 'cab' || s === 'sel') && many) s = 'sel'; else if (s === 'sel' || (s === 'cab' && !c)) s = c ? 'cab' : 'room';
  if (s === 'sel') { const cs = multiIds().map(cab).filter(Boolean); return { s, c: cs[0], cs, obj: { tex: texAgree(cs) } }; }
  return { s, c, obj: s === 'cab' ? c : s === 'room' ? curRoom() : S.job };
}
// The picks the picked cabinets share: a surface they all have the same own pick for, or MIXED when they differ.
function texAgree(cs) {
  const t = {};
  TEX_CAB.forEach(k => { const v = cs.map(c => (c.tex && c.tex[k]) || ''); if (v.some(Boolean)) t[k] = v.every(x => x === v[0]) ? v[0] : MIXED; });
  return t;
}
// The pick a level would show if it had none of its own (the level above, then the material).
function texAbove(k, lv) {
  const r = curRoom();
  if (k.includes('.')) { if (lv.s === 'room') return (S.job.tex && S.job.tex[k]) || (S.job.tex && S.job.tex[texSurfOf(k)]) || ''; if (lv.s === 'job') return ''; }
  if (lv.s === 'cab' || lv.s === 'sel') return (r.tex && r.tex[k]) || (S.job.tex && S.job.tex[k]) || '';
  if (lv.s === 'room') return (S.job.tex && S.job.tex[k]) || '';
  return '';
}
// Swarm 12-27: a color reads by its name: the shop's paints, a metal finish (pulls), then the SW / BM / F&B paint of that exact color.
const pullMetals = () => (typeof LIGHT_METALS !== 'undefined' ? LIGHT_METALS.filter(m => m.v).map(m => [m.v, m.l]) : []);
const texName = p => !p ? '' : p[0] === '#' ? (([...TEX_PAINTS, ...WALL_PAINTS, ...pullMetals()].find(([c]) => c === p.toLowerCase()) || [])[1] || (typeof paintName === 'function' && paintName(p)) || p.toUpperCase()) : (skinOf(p) || {}).name || 'Texture';
// The color chips a surface offers: metal finishes for pulls (Realistic draws a color pick on a pull as metal), wall paints
// for walls and ceiling, the shop's paints for the rest.
const chipsFor = k => k === 'pulls' && pullMetals().length ? pullMetals() : paintsFor(k);
// The "Paint name or code" box beside the chips: Enter puts that SW / BM / F&B color on.
const paintBox = id => `<input id="${id}" class="tx-paintq" type="search" placeholder="Paint name or code" title="A Sherwin-Williams, Benjamin Moore or Farrow &amp; Ball color: SW 7008, Alabaster, HC-154, F&amp;B 2005. Enter puts it on." aria-label="Paint name or code">`;
function texDock() {
  const lv = texLevel(), own = (lv.obj && lv.obj.tex) || {}, surfs = lv.s === 'cab' || lv.s === 'sel' ? TEX_CAB : TEX_SURF.map(([k]) => k);
  const kinds = lv.s === 'job' || lv.s === 'room' ? TEX_KINDS.map(([cat]) => 'kind:' + cat) : [];
  const label = k => k === 'all' ? 'All fronts' : k.startsWith('kind:') ? (TEX_KINDS.find(([x]) => x === k.slice(5)) || [])[1] : (TEX_SURF.find(([x]) => x === k) || [])[1];
  if (!ui.texSurf || (ui.texSurf !== 'all' && !surfs.includes(ui.texSurf) && !kinds.includes(ui.texSurf))) ui.texSurf = 'all';
  // At Whole job, a room's own pick is what the open room shows, so the tile shows that (marked Room) until a job pick replaces it.
  const rmOwn = k => lv.s === 'job' ? ((curRoom() || {}).tex || {})[k] || '' : '';
  const shown = k => { const p = rmOwn(k) || (own[k] === MIXED ? '' : own[k]) || texAbove(k, lv) || (k.includes('.') ? rmOwn(texSurfOf(k)) || own[texSurfOf(k)] || texAbove(texSurfOf(k), lv) : ''), b = texBase(texSurfOf(k), lv.c); return { p, b, m: p ? skinOf(p, b) : b }; };
  const where = k => rmOwn(k) ? `<span class="tx-src">Room</span> ` : own[k] === MIXED ? `<span class="tx-src set">Mixed</span> ` : own[k] ? `<span class="tx-src set">${lv.s === 'job' ? 'Job' : lv.s === 'room' ? 'Room' : lv.s === 'sel' ? 'Picked' : 'Cabinet'}</span> ` : texAbove(k, lv) ? `<span class="tx-src">${(lv.s === 'cab' || lv.s === 'sel') && (curRoom().tex || {})[k] ? 'Room' : 'Job'}</span> ` : '';
  const tile = k => {
    const keys = texTileKeys(k), many = keys.length > 1, sh = shown(k === 'toe' && (lv.s === 'job' || lv.s === 'room') ? 'doors' : keys[0]), same = keys.every(x => shown(x).p === sh.p);
    // 0.64.294: toe skins and molding follow the cabinets they are on (a room or job pick only shows where no color is picked).
    const follows = (k === 'toe' || k === 'molding') && (lv.s === 'job' || lv.s === 'room');
    const sub = follows ? 'Follows each cabinet' : many ? (same ? (sh.p ? texName(sh.p) : 'Their materials') : 'Mixed') : sh.p ? texName(sh.p) : (sh.b && sh.b.name) || '';
    const tip = (follows ? '' : many ? (k !== 'all' && own[keys[0]] && own[keys[0]] !== MIXED ? where(keys[0]) : '') : where(k)) + sub;
    return `<button class="tx-surf${ui.texSurf === k ? ' on' : ''}" data-act="tx-surf" data-id="${k}" aria-pressed="${ui.texSurf === k}" title="${esc(label(k) + (tip ? ': ' + String(tip).replace(/<[^>]*>/g, '') : ''))}">
      ${k === 'pulls' ? `<span class="sw" style="width:26px;height:26px;background:${esc(sh.p ? pickColor(sh.p) : (sh.b || {}).color || '#333')}"></span>` : swatch(sh.m, 26) || '<span class="sw none"></span>'}
      <span class="tx-sl"><b>${esc(label(k))}</b><span>${follows ? '' : many ? (k !== 'all' && own[keys[0]] && own[keys[0]] !== MIXED ? where(keys[0]) : '') : where(k)}${esc(sub)}</span></span></button>`;
  };
  const k = ui.texSurf, keys = texTileKeys(k), cur = own[keys[0]] && own[keys[0]] !== MIXED && keys.every(x => own[x] === own[keys[0]]) ? own[keys[0]] : '';
  const used = [...new Set([S.job, ...S.rooms, ...allCabs()].flatMap(o => Object.values((o && o.tex) || {})).filter(Boolean))].slice(0, 16);
  const chip = (p, ttl) => `<button class="accsw${cur === p ? ' on' : ''}" data-act="tx-set" data-id="${esc(p)}" title="${esc(ttl || texName(p))}" aria-label="${esc(ttl || texName(p))}" style="${p[0] === '#' ? `--c:${esc(p)}` : `--c:${esc(pickColor(p))};background-image:url('${esc(texURL(skinOf(p)) || '')}');background-size:cover`}"></button>`;
  const mats = azOpts(S.materials, m => !m.dynamic);
  const scope = [['job', 'Whole job'], ['room', 'This room'], ...(lv.cs ? [['sel', `These ${lv.cs.length} picked`]] : lv.c ? [['cab', `Cabinet ${esc(cabLabel(lv.c))}`]] : [])];
  return `<div class="tx-dock">${typeof cgRow === 'function' ? cgRow() : ''}
    <div class="tx-picks"><div class="seg" role="group" aria-label="Where the textures apply">${scope.map(([s, l]) => `<button data-act="tx-scope" data-id="${s}" aria-pressed="${lv.s === s}">${l}</button>`).join('')}</div>
      <b class="tx-for">${esc(label(k))}</b>
      <button class="btn sm${cur ? '' : ' on'}" data-act="tx-clear" aria-pressed="${!cur}">${icon('undo')}${k.startsWith('kind:') ? 'Default (same as all fronts)' : lv.s === 'job' ? (isRoomSurf(k) || k === 'floor' ? 'Default' : 'Default (follow material)') : 'Default (same as ' + (lv.s === 'cab' || lv.s === 'sel' ? 'room)' : 'job)')}</button>
      <div class="swatches">${chipsFor(texSurfOf(k)).map(([p, n]) => chip(p, n)).join('')}<label class="accsw custom" title="Any color"><input type="color" id="tx-color" value="${esc(cur && cur[0] === '#' ? cur : '#8f9f86')}" aria-label="Any color"></label></div>
      ${texSurfOf(k) === 'pulls' ? '' : paintBox('tx-paint')}
      ${k === 'pulls' ? '' : `<button class="btn sm" data-act="tx-lib">${icon('palette')}Wood and photos</button>
      <label class="tx-like"><span>Like</span><select id="tx-mat" aria-label="Look like a material"><option value="">a material…</option>${mats.map(o => `<option value="${esc(o.v)}"${cur === 'm:' + o.v ? ' selected' : ''}>${esc(o.l)}</option>`).join('')}</select></label>`}
      ${used.length ? `<span class="tx-used"><span class="tx-src">In this job</span>${used.map(p => chip(p)).join('')}</span>` : ''}
      ${Object.keys(own).length ? `<button class="btn sm" data-act="tx-reset">${lv.s === 'job' ? 'Clear all textures' : lv.s === 'room' ? 'Room follows the job' : lv.s === 'sel' ? `All ${lv.cs.length} follow the room` : 'Cabinet follows the room'}</button>` : ''}
      <span class="note help">Look only: the cut list, materials and price don't change.</span></div>
    <div class="tx-surfs">${['all', ...kinds, ...surfs].map(tile).join('')}</div></div>`;
}
const cabLabel = c => (typeof LBL !== 'undefined' && LBL[c.id]) || c.name || '';
function texSet(p) {
  const lv = texLevel(), keys = texTileKeys(ui.texSurf); if (!lv.obj) return;
  // 0.64.294: these N picked: the same pick on each of them (each keeps its own picks for the other surfaces).
  if (lv.s === 'sel') {
    mutate(() => lv.cs.forEach(c => { const t = c.tex = { ...(c.tex || {}) }; keys.forEach(k => { if (p) t[k] = p; else delete t[k]; }); if (!Object.keys(t).length) delete c.tex; }));
    flash(`${p ? 'Changed' : 'Reset'} ${keys.map(k => (TEX_SURF.find(([x]) => x === k) || [])[1]).join(', ').toLowerCase()} on ${lv.cs.length} cabinets`);
    return;
  }
  mutate(() => { const t = lv.obj.tex = { ...(lv.obj.tex || {}) }; keys.forEach(k => { if (p) t[k] = p; else delete t[k]; }); if (!Object.keys(t).length) delete lv.obj.tex; texClearBelow(lv.s, lv.obj, keys); });
}
// 0.60.1 (Ayden 2026-11-20, "this textures tab doesnt actually change the textures"): a pick for the whole job or a room
// now reaches everything in it. Before, a room's or cabinet's own pick (e.g. one made with a Settings Look button for
// "This room") stayed on top, so a Whole job pick changed nothing you could see. Picking at a level clears the same
// surfaces below it: job -> rooms, cabinets, placed molding runs and panels; room -> its cabinets, runs and panels.
function texClearBelow(s, obj, keys) {
  const rooms = s === 'job' ? S.rooms : s === 'room' ? [obj] : [];
  // 0.64.294: a plain pick clears the kind picks (Bases, Uppers, Talls) of the same surfaces at its level and below; a kind
  // pick clears the same surfaces on the cabinets of that kind, so it shows.
  const plain = keys.filter(k => !k.includes('.')), kindK = keys.filter(k => k.includes('.'));
  const wide = texWithKinds(plain);
  const dropK = (o, ks) => { if (!o || !o.tex) return; ks.forEach(k => delete o.tex[k]); if (!Object.keys(o.tex).length) delete o.tex; };
  const drop = o => dropK(o, keys);
  if (plain.length && obj && obj.tex) { const t = obj.tex; wide.filter(k => k.includes('.')).forEach(k => delete t[k]); }
  rooms.forEach(r => {
    if (s === 'job') dropK(r, [...wide, ...kindK]);
    (r.cabinets || []).forEach(drop);
    if (kindK.length) (r.cabinets || []).forEach(c => { const o = c.autoOf ? cab(c.autoOf) || c : c; dropK(c, kindK.filter(k => k.startsWith(o.cat + '.')).map(texSurfOf)); });
    if (keys.includes('molding')) (r.genMolds || []).forEach(drop);
    if (keys.includes('finished')) (r.shapes || []).forEach(drop);
  });
}
function texAct(a, id) {
  switch (a) {
    case 'tx-surf': ui.texSurf = id; renderDock(); return true;
    case 'tx-scope': ui.texScope = id; renderDock(); return true;
    case 'tx-set': texSet(id); return true;
    case 'tx-clear': texSet(''); return true;
    case 'tx-fin': { const [cid, on] = id.split(':'), c = cab(cid); if (c) mutate(() => { if (on === '1') c.finished = true; else delete c.finished; }); return true; }
    case 'tx-reset': { const lv = texLevel(); if (lv.s === 'sel') mutate(() => lv.cs.forEach(c => { delete c.tex; })); else if (lv.obj) mutate(() => { delete lv.obj.tex; }); return true; }
    case 'tx-paintpick': { const tp = ui.texPick; if (!tp || !/^#[0-9a-f]{6}$/i.test(id)) return true; // a paint from the texture library's search
      const p = id.toLowerCase(); closeTexPick();
      if (tp.quick) { const [k, rid] = txqSplit(tp.quick); txqSet(k, rid, p); } else if (tp.surf) texSet(p);
      flash(`${texName(p)} is on (look only)`); return true; }
    case 'tx-q': case 'tx-qclose': case 'tx-qset': case 'tx-qlib': case 'tx-qdef': case 'tx-qroom': return txqAct(a, id);
    case 'tx-lib': { const b = texBase(ui.texSurf === 'all' ? 'doors' : texSurfOf(texTileKeys(ui.texSurf)[0]), texLevel().c); openTexPick(null); ui.texPick.surf = ui.texSurf; ui.texPick.cat = ui.texSurf === 'tops' ? 'Tops' : texGuessCat(b); renderTexPick(); return true; }
  }
  return false;
}
// Swarm 12-27: "Paint name or code" + Enter (the Textures tab, or a Look popover).
document.addEventListener('keydown', e => {
  const id = e.target && e.target.id; if (e.key !== 'Enter' || (id !== 'tx-paint' && id !== 'tx-qpaint')) return;
  e.preventDefault();
  const v = e.target.value.trim(); if (!v) return;
  const go = () => {
    const h = paintLookup(v); if (!h) { flash(`No Sherwin-Williams, Benjamin Moore or Farrow & Ball color is called "${v}"`); return; }
    if (id === 'tx-qpaint') { if (!ui.txq) return; const [k, rid] = txqSplit(ui.txq.id); txqSet(k, rid, h); } else texSet(h);
    flash(`${texName(h)} is on (look only)`);
  };
  if (typeof PAINTS !== 'undefined' && PAINTS) go(); else loadPaints().then(go);
});
document.addEventListener('change', e => {
  if (e.target.id === 'tx-color') texSet(e.target.value.toLowerCase());
  else if (e.target.id === 'tx-mat' && e.target.value) texSet('m:' + e.target.value);
});

/* ----- Finished product: every surface you can see is a finished one ----- */
// On: the box takes the Finished ends and panels texture, and its visible parts are cut from the finish material.
function finishedBox(c) {
  const fm = mat(finishMat(c));
  return `<div class="psec box">${secHead('palette', 'Finished product', 'amber')}
    <div class="seg" role="group" aria-label="Finished product"><button data-act="tx-fin" data-id="${c.id}:0" aria-pressed="${!c.finished}">Not finished</button><button data-act="tx-fin" data-id="${c.id}:1" aria-pressed="${!!c.finished}">Finished</button></div>
    <div class="note">${c.finished ? `Every surface you see is finished: it is cut from ${esc((fm || {}).name || 'the finish material')} and wears the finished texture.` : 'Turn on for shelves, mantels and boxes that are seen all over.'}</div></div>`;
}

/* ----- Quick look on the Settings tiles (0.58.12, Ayden 2026-11-19): change how a pick looks without swapping the
   template or finish. Writes the same tex picks as the Textures tab (S.job.tex or room.tex), so there is one texture
   system; look only, the cut list, CNC and price never change. ----- */
const TXQ_KEYS = {
  doorT: [['doors', 'drawers'], 'Doors and drawer fronts'],
  finish: [TEX_ALL, 'Doors, drawer fronts and finished ends'],
  cabMatT: [['inside'], 'Cabinet (unfinished parts)'],
  drawerMatT: [['drawerBox'], 'Drawer boxes'],
  drawerWood: [['drawerBox'], 'Drawer boxes'],
  pull: [['pulls'], 'Pulls'],
  countertop: [['tops'], 'Countertops'],
  molding: [['molding'], 'Molding'],
  wallPaint: [['walls'], 'Wall paint'],
  ceilPaint: [['ceiling'], 'Ceiling paint'],
};
// A Look popover's id: '<kind>:<what>'. What can hold ':' itself (a top's key is 'wall:side:cabinet' or 'gen:<id>').
const txqSplit = id => { const i = String(id).indexOf(':'); return i < 0 ? [String(id), ''] : [id.slice(0, i), id.slice(i + 1)]; };
// One top's own look (0.64.591), kept on the top (its ctRuns entry, or the placed top) as tex.tops.
const txqTopStore = (r, write) => r ? (typeof topGen === 'function' && topGen(r)) || (write ? (S.ctRuns[r.key] = S.ctRuns[r.key] || {}) : S.ctRuns[r.key] || {}) : null;
// A new style on one top shows its own picture: that top's own look comes off (as lookFollowsPick does for a room).
function topLookOff(st) { if (st && st.tex && st.tex.tops) { delete st.tex.tops; if (!Object.keys(st.tex).length) delete st.tex; return 1; } return 0; }
// Where a tile's look is saved: the room it is for, or the whole job.
const txqObj = rid => (rid && roomById(rid)) || S.job;
// The pick a tile shows: its own (same on every surface it covers), the job's when a room has none, or '' (the material).
function txqPick(k, rid) {
  if (k === 'top') { const r = typeof topRunByKey === 'function' ? topRunByKey(rid) : null, own = (r && r.texPick) || '', up = texPickOf('tops');
    return own ? { p: own, from: 'own' } : up ? { p: up, from: 'room' } : { p: '', from: '' }; }
  if (k === 'shape') { const s = shapeById(rid), own = (s && s.tex && s.tex.finished) || '', up = s && s.mat === SHAPE_FIN ? texPickOf('finished') : '';
    return own ? { p: own, from: 'own' } : up ? { p: up, from: 'room' } : { p: '', from: s && s.mat === SHAPE_FIN ? 'finish' : '' }; }
  if (k === 'mrun') { const r = mrunFind(rid), own = r ? mrunOwn(r) : '', up = texPickOf('molding');
    return own ? { p: own, from: 'own' } : up ? { p: up, from: 'room' } : { p: '', from: 'finish' }; }
  const keys = (TXQ_KEYS[k] || [[]])[0], o = txqObj(rid), t = o.tex || {}, j = S.job.tex || {};
  const one = src => src[keys[0]] && keys.every(x => src[x] === src[keys[0]]) ? src[keys[0]] : keys.some(x => src[x]) ? 'mixed' : '';
  const own = one(t), none = k === 'molding' ? 'finish' : ''; if (own || o === S.job) return { p: own, from: own ? 'own' : none };
  const up = one(j); return { p: up, from: up ? 'job' : none };
}
// Color for the tile's little drawing (blank = draw it in the material's color).
function txqColor(k, rid) { const q = txqPick(k, rid); return q.p && q.p !== 'mixed' ? pickColor(q.p) : ''; }
function txqSet(k, rid, p) {
  const putK = (o, x) => { const t = o.tex = { ...(o.tex || {}) }; if (p) t[x] = p; else delete t[x]; if (!Object.keys(t).length) delete o.tex; };
  const put = o => putK(o, 'molding'), put2 = o => putK(o, 'finished');
  if (k === 'shape') { const s = shapeById(rid); if (!s) return; mutate(() => put2(s)); renderTxq(); return; }
  if (k === 'top') { const r = typeof topRunByKey === 'function' ? topRunByKey(rid) : null; if (!r) return; mutate(() => putK(txqTopStore(r, true), 'tops')); renderTxq(); return; }
  if (k === 'mrun') { const r = mrunFind(rid); if (!r) return; mutate(() => { if (r.generic) put((S.genMolds || []).find(g => g.id === r.generic) || {}); else r.cabs.forEach(id => { const c = cab(id); if (c) put(c); }); }); renderTxq(); return; }
  const keys = (TXQ_KEYS[k] || [[]])[0], o = txqObj(rid); if (!keys.length) return;
  mutate(() => { const t = o.tex = { ...(o.tex || {}) }; keys.forEach(x => { if (p) t[x] = p; else delete t[x]; }); if (!Object.keys(t).length) delete o.tex; texClearBelow(o === S.job ? 'job' : 'room', o, keys); });
  renderTxq();
}
/* 0.64.47 (Ayden 2026-11-30: "I swapped the material but it didnt swap textures ... there needs to be a way to remove textures
   and a place and time to use default textures, like if i just swapped to it use default textures"). Picking a finish, door
   template, material template, pulls, countertop or molding on the Settings page drops the Look picks over the surfaces that
   pick covers, so the new material's own texture shows. A room pick takes them off that room and its cabinets, and a whole
   job's look is kept for the other rooms (moved down onto each of them) but no longer covers this room. Undo puts it back. */
function lookFollowsPick(k, room) {
  const keys = texWithKinds((TXQ_KEYS[k] || [[]])[0]); if (!keys.length) return 0;
  let n = 0;
  const drop = o => { if (!o || !o.tex) return; keys.forEach(x => { if (o.tex[x]) { delete o.tex[x]; n++; } }); if (!Object.keys(o.tex).length) delete o.tex; };
  const j = S.job.tex || {}, jobKeys = keys.filter(x => j[x]);
  if (room && jobKeys.length) {
    // The job's look stays on the rooms that had nothing of their own; then it leaves the job.
    S.rooms.forEach(r => { if (r === room) return; const t = r.tex = { ...(r.tex || {}) }; jobKeys.forEach(x => { if (!t[x]) t[x] = j[x]; }); });
  }
  // 0.64.591: a top's own look (on its ctRuns entry or placed top) comes off with the room's or job's Countertops pick.
  const tops = r => { Object.values(r.ctRuns || {}).forEach(drop); (r.genTops || []).forEach(drop); };
  if (!room) { drop(S.job); S.rooms.forEach(r => { drop(r); (r.cabinets || []).forEach(drop); (r.shapes || []).forEach(drop); tops(r); }); }
  else { if (jobKeys.length) drop(S.job); drop(room); (room.cabinets || []).forEach(drop); (room.shapes || []).forEach(drop); tops(room); }
  return n;
}
// The Look button under a tile's dropdown.
function txqBtn(k, rid) {
  if (!TXQ_KEYS[k] && k !== 'mrun' && k !== 'shape' && k !== 'top') return '';
  const q = txqPick(k, rid), id = k + ':' + (rid || ''), on = ui.txq && ui.txq.id === id;
  const sw = q.p && q.p !== 'mixed' ? `<span class="sw" style="background:${esc(pickColor(q.p))}${isLibTex(q.p) || q.p.startsWith('m:') ? `;background-image:url('${esc(texURL(skinOf(q.p)) || '')}');background-size:cover` : ''}"></span>` : '<span class="sw none"></span>';
  const txt = q.p === 'mixed' ? 'Mixed' : k === 'top' && !q.p ? 'Style' : q.p ? texName(q.p) + (q.from === 'job' ? ' (job)' : q.from === 'room' ? ' (room)' : '') : q.from === 'finish' ? 'Finish' : k === 'wallPaint' || k === 'ceilPaint' ? 'Default' : 'Material';
  return `<button class="tt-look${q.from === 'own' ? ' set' : ''}" data-act="tx-q" data-id="${esc(id)}" aria-expanded="${on}" aria-haspopup="dialog" title="Change the look only">${sw}<span class="tt-lk">Look</span><span class="tt-lv">${esc(txt)}</span></button>`;
}
function renderTxq() {
  let el = document.getElementById('txqpop');
  const q = ui.txq;
  if (!q) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'txqpop'; el.className = 'txq'; el.setAttribute('role', 'dialog'); document.body.appendChild(el); }
  const [k, rid] = txqSplit(q.id), shp = k === 'shape' ? shapeById(rid) : null, run = k === 'mrun' ? mrunFind(rid) : null, top = k === 'top' && typeof topRunByKey === 'function' ? topRunByKey(rid) : null;
  const room = run || shp || top ? curRoom() : rid ? roomById(rid) : null, cur = txqPick(k, rid), own = cur.from === 'own' ? cur.p : '';
  if ((k === 'shape' && !shp) || (k === 'top' && !top)) { ui.txq = null; el.remove(); return; }
  const title = shp ? 'Panel: ' + (shp.name || 'Shape') : run ? 'Molding: ' + mrunName(run) : top ? 'Top: ' + (top.generic ? top.name || 'Placed top' : `Top ${countertopRuns().findIndex(x => x.key === top.key) + 1}`) + ' · ' + wallName(wall(top.wall)) : TXQ_KEYS[k][1];
  const jobHas = keys => room && !run && !shp && keys.some(x => (S.job.tex || {})[x]);
  /* 0.64.93 (Ayden 2026-11-30, "no option to revert to default"): the button that takes the look off used to read just
     "Material", which looked like a heading. It now says Default, with what the default follows, and has a reset icon. */
  const follows = top ? (texPickOf('tops') ? 'same as the room' : 'its style') : shp ? (shp.mat === SHAPE_FIN ? 'same as finished ends' : 'follow material') : run ? (texPickOf('molding') ? 'same as the room' : 'same as finish') : jobHas(TXQ_KEYS[k][0]) ? 'same as job' : k === 'molding' ? 'same as finish' : k === 'wallPaint' || k === 'ceilPaint' ? '' : 'follow material';
  const clear = follows ? `Default (${follows})` : 'Default';
  const chip = (p, ttl) => `<button class="accsw${own === p ? ' on' : ''}" data-act="tx-qset" data-id="${esc(p)}" title="${esc(ttl || texName(p))}" aria-label="${esc(ttl || texName(p))}" style="${p[0] === '#' ? `--c:${esc(p)}` : `--c:${esc(pickColor(p))};background-image:url('${esc(texURL(skinOf(p)) || '')}');background-size:cover`}"></button>`;
  const used = [...new Set([S.job, ...S.rooms, ...allCabs()].flatMap(o => Object.values((o && o.tex) || {})).filter(Boolean))].filter(p => ![...TEX_PAINTS, ...WALL_PAINTS].some(([c]) => c === p)).slice(0, 10);
  const mats = azOpts(S.materials, m => !m.dynamic);
  el.setAttribute('aria-label', 'Look of ' + title);
  el.innerHTML = `<div class="txq-h"><b>${esc(title)}</b><span class="muted">${room ? esc(room.name) : 'Whole job'}</span><button class="btn sm iconbtn" data-act="tx-qclose" aria-label="Close">${icon('close')}</button></div>
    <div class="txq-row"><button class="btn sm${own ? '' : ' on'}" data-act="tx-qset" data-id="" aria-pressed="${!own}" title="${own ? 'Take this look off and go back to the default' : 'Showing the default'}">${icon('undo')}${esc(clear)}</button>${TXQ_KEYS[k] && (own || cur.p) && follows !== 'follow material' ? `<button class="btn sm" data-act="tx-qdef" title="Take the look off and show the material's own texture">${icon('close')}Material's own texture</button>` : ''}</div>
    ${top || k === 'countertop' ? `<div class="txq-used"><span class="muted">Butcher block</span>${BB_TEX.map(([w]) => chip(bbTexPath(w), ((BB_WOODS.find(x => x[0] === w) || [])[1] || w) + ' butcher block')).join('')}</div>` : ''}
    <div class="swatches">${(TXQ_KEYS[k] ? chipsFor(TXQ_KEYS[k][0][0]) : TEX_PAINTS).map(([p, n]) => chip(p, n)).join('')}<label class="accsw custom" title="Any color"><input type="color" id="tx-qcolor" value="${esc(own && own[0] === '#' ? own : '#8f9f86')}" aria-label="Any color"></label>${k === 'pull' ? '' : paintBox('tx-qpaint')}</div>
    ${used.length ? `<div class="txq-used"><span class="muted">In this job</span>${used.map(p => chip(p)).join('')}</div>` : ''}
    ${k === 'pull' ? '' : `<div class="txq-row"><button class="btn sm" data-act="tx-qlib">${icon('palette')}Wood and photos</button>
    <select id="tx-qmat" aria-label="Look like a material"><option value="">Like a material…</option>${mats.map(o => `<option value="${esc(o.v)}"${own === 'm:' + o.v ? ' selected' : ''}>${esc(o.l)}</option>`).join('')}</select></div>`}
    ${top && own && room ? `<div class="txq-row"><button class="btn sm" data-act="tx-qroom" title="Every top in ${esc(room.name)} wears this look (tops with their own look take it too)">${icon('copy')}Use on every top in this room</button></div>` : ''}
    <div class="note">Look only. The cut list, CNC and price stay the same${top ? ' (they follow the top\'s Style)' : ''}.</div>`;
  txqPlace(); requestAnimationFrame(txqPlace);
}
// Sit under the Look button (found again after each redraw); stay on screen.
function txqPlace() {
  const el = document.getElementById('txqpop'); if (!el || !ui.txq) return;
  const b = document.querySelector(`.tt-look[data-id="${CSS.escape(ui.txq.id)}"]`), at = ui.txq.at;
  if (!b && !at) { ui.txq = null; el.remove(); return; }
  // 0.64.591: opened from a right-click menu (a top's Look…), it sits where the menu was.
  const r = b ? b.getBoundingClientRect() : { left: at[0], top: at[1], bottom: at[1] }, w = el.offsetWidth, h = el.offsetHeight;
  let x = Math.min(Math.max(8, r.left), innerWidth - w - 8), y = r.bottom + 6;
  if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 6);
  el.style.left = x + 'px'; el.style.top = y + 'px';
}
function txqAct(a, id) {
  switch (a) {
    case 'tx-q': ui.txq = ui.txq && ui.txq.id === id ? null : { id }; renderTxq(); return true;
    case 'tx-qclose': ui.txq = null; renderTxq(); return true;
    case 'tx-qdef': { const [k, rid] = txqSplit(ui.txq.id), r = rid ? roomById(rid) : null; mutate(() => lookFollowsPick(k, r)); renderTxq(); return true; }
    case 'tx-qset': { const [k, rid] = txqSplit(ui.txq.id); txqSet(k, rid, id); return true; }
    case 'tx-qroom': { // 0.64.591: a top's own look onto the room's Countertops pick, off each top's own
      const [, rid] = txqSplit(ui.txq.id), r = topRunByKey(rid), room = curRoom(), p = r && r.texPick; if (!p || !room) return true;
      mutate(() => { const t = room.tex = { ...(room.tex || {}) }; t.tops = p; countertopRuns().forEach(x => { const st = txqTopStore(x); if (st && st.tex) { delete st.tex.tops; if (!Object.keys(st.tex).length) delete st.tex; } }); });
      flash(`Every top in ${room.name} shows ${texName(p)}`); renderTxq(); return true; }
    case 'tx-qlib': { const [k] = txqSplit(ui.txq.id), s = k === 'mrun' ? 'molding' : k === 'shape' ? 'finished' : k === 'top' ? 'tops' : TXQ_KEYS[k][0][0]; openTexPick(null); ui.texPick.quick = ui.txq.id; ui.texPick.surf = s; ui.texPick.cat = s === 'tops' ? 'Tops' : texGuessCat(texBase(s)); renderTexPick(); return true; }
  }
  return false;
}
document.addEventListener('change', e => {
  if (!ui.txq) return;
  const [k, rid] = txqSplit(ui.txq.id);
  if (e.target.id === 'tx-qcolor') txqSet(k, rid, e.target.value.toLowerCase());
  else if (e.target.id === 'tx-qmat' && e.target.value) txqSet(k, rid, 'm:' + e.target.value);
});
document.addEventListener('pointerdown', e => {
  if (ui.txq && !e.target.closest('#txqpop, .tt-look, #texpick')) { ui.txq = null; renderTxq(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && ui.txq) { ui.txq = null; renderTxq(); } });
addEventListener('resize', () => txqPlace());

/* ----- Molding look (0.58.16, Ayden 2026-11-19): molding wears the finish look unless it is given its own. Order: the
   run's own pick (its cabinets' molding pick, or a placed run's), then the room's or job's Molding pick, then the
   Finished ends look, then the finish material. Look only: runs, lengths, cut list and price come from the molding. ----- */
function moldFinishLook(base, c) {
  const fp = texPickOf('finished', c); if (fp) return skinOf(fp, base);
  const fm = typeof finishMat === 'function' && finishMat(c || null), m = fm && mat(fm);
  return m && base ? skinOf('m:' + m.id, base) : m || base;
}
// The run's own pick: the one on most of its width (a placed run keeps its own).
function mrunOwn(r) {
  if (r.generic) { const g = (S.genMolds || []).find(x => x.id === r.generic); return (g && g.tex && g.tex.molding) || ''; }
  const w = {}; r.cabs.forEach(id => { const c = cab(id); if (!c) return; const p = (c.tex && c.tex.molding) || ''; w[p] = (w[p] || 0) + (c.w || 1); });
  return Object.keys(w).sort((a, b) => w[b] - w[a])[0] || '';
}
// 0.64.590 (Ayden 2026-12-18, Covered Bridge: "all soffit crown like at the top into the ceiling is the white color of the
// ceiling now"): crown up at the ceiling (a soffit's crown, a crown run along the ceiling line) wears the ceiling's paint
// unless the run has its own pick.
const mrunAtCeil = r => { if (!r.generic) return false; const g = (S.genMolds || []).find(x => x.id === r.generic); return !!(g && (g.sof || g.ceil)); };
function moldLook(r) {
  const cp = mrunAtCeil(r) ? texPickOf('ceiling') : '';
  const base = mat(r.m.mat), p = mrunOwn(r) || cp || mrunTop(r, false) || texPickOf('molding') || mrunTop(r, true);
  return p ? skinOf(p, base) : moldFinishLook(base, null);
}
// 0.64.294: the color the run's cabinets show on top (most of its width): their own pick first, then with kindToo the
// pick for their kind (Uppers...). A placed run has no cabinets.
function mrunTop(r, kindToo) {
  if (r.generic || !r.cabs) return '';
  const w = {}; r.cabs.forEach(id => { const c = cab(id); if (!c) return; const p = texTopPick(c, kindToo); if (p) w[p] = (w[p] || 0) + (c.w || 1); });
  return Object.keys(w).sort((a, b) => w[b] - w[a])[0] || '';
}
// A run is found again by its first cabinet, or by a placed run's id.
const mrunKey = r => (r.generic ? 'g.' + r.generic : r.postKey || (r.base ? 'b.' : r.rail ? 'l.' : 'c.') + r.cabs[0]) + (r.tier ? '^' + r.tier : ''); // 0.64.337: tiers
const mrunFind = key => moldingRuns().find(r => mrunKey(r) === key);
function mrunName(r) {
  const wn = typeof wallName === 'function' ? wallName(wall(r.wall)) : '';
  if (r.generic) return `${wn ? wn + ', ' : ''}placed run${r.tier ? ', tier ' + r.tier : ''}`;
  const nm = r.post === 'shape' ? [((S.shapes || []).find(s => s.id === r.postOf) || {}).name || 'Leg'] : r.cabs.map(id => cab(id)).filter(Boolean).map(c => cabLabel(c) || c.name).filter(Boolean);
  return `${wn ? wn + ': ' : ''}${nm.slice(0, 3).join(', ')}${nm.length > 3 ? ' +' + (nm.length - 3) : ''}`;
}
// Under the Molding tab: one Look for the room, then one per run, so a hood's molding can be its own color.
function moldLookCard() {
  const runs = moldingRuns(), rm = curRoom();
  return `<div class="card cardbody ml-card"><div class="ml-row"><b>Look of all molding in ${esc(rm.name)}</b>${txqBtn('molding', rm.id)}</div>
    ${runs.length ? `<div class="ml-runs">${runs.map(r => `<div class="ml-row"><span class="ml-n">${esc(mrunName(r))} <span class="muted">${esc(r.m.name)}, ${fmtLen(r.len)}</span></span>${txqBtn('mrun', mrunKey(r))}</div>`).join('')}</div>` : ''}
    <div class="note">Molding wears the finish look unless you pick one. Pick a run to give just it a color, or select a cabinet and use Textures › Molding. Look only: lengths and price stay the same.</div></div>`;
}
