// 0.64.206 (Ayden 2026-12-04: "find hyper realistic textures online for our wood grains that we can use, like veneers",
// "or at least higher quality"): real scanned veneers for the Realistic look, Walk, walk files, Photo render and Blender.
// The pictures are Poly Haven's veneer scans (CC0, free for any use incl. commercial: polyhaven.com/license), turned so the
// grain runs up the picture, toned to the wood with a clear finish on it, and cut to tile with no seam.
// Each wood has a color picture (2048 px), a surface detail (normal) map and a shine (roughness) map.
// Look only: the cut list, CNC and prices never read these.
'use strict';
// size = inches one picture covers (the real size of the scan). ref = its average color (what "natural" looks like).
// src = the Poly Haven scan it was made from; stand = no scan of this wood exists, the closest one is used.
const VENEER = {
  whiteOak: { n: 'White oak', f: 'White Oak', size: 19.7, ref: '#c7a57c', src: 'white_oak_veneer' },
  riftOak: { n: 'Rift white oak', f: 'Rift White Oak', size: 39.4, ref: '#c9aa80', src: 'silver_oak_veneer_01' },
  // 0.64.334 (Ayden 2026-12-11: "it doesnt look like rustic white oak", "what if we say rustic white oak plain sawn"): plain-sawn
  // character oak boards (cathedrals, pin knots) instead of the clean sliced scan, toned to clear-lacquered white oak.
  rusticOak: { n: 'Rustic white oak', f: 'Rustic White Oak', size: 47.2, ref: '#cdac81', src: 'oak_wood_planks' },
  redOak: { n: 'Red oak', f: 'Red Oak', size: 39.4, ref: '#c49672', src: 'red_oak_veneer' },
  walnut: { n: 'Walnut', f: 'Walnut', size: 70.9, ref: '#6e4e3a', src: 'walnut_veneer' },
  cherry: { n: 'Cherry', f: 'Cherry', size: 39.4, ref: '#c08a62', src: 'cherry_veneer' },
  maple: { n: 'Maple', f: 'Maple', size: 48, ref: '#e3cba3', src: 'rotary-cut maple (Ayden photo)' },
  ash: { n: 'Ash', f: 'Ash', size: 39.4, ref: '#d8c3a0', src: 'ash_veneer' },
  birch: { n: 'Birch', f: 'Birch', size: 39.4, ref: '#dcc19a', src: 'oak_veneer_03', stand: 1 },
  alder: { n: 'Alder', f: 'Alder', size: 39.4, ref: '#c99a70', src: 'okoume_veneer', stand: 1 },
  // 0.64.684 (Ayden 2026-12-23, Tracy Argyle stairs: "i wish the texture of the wood was better"): knotty alder cut from
  // real photos (a soft-grained board with real knots set in; tools/knotty-alder.py), like the site photos' stairs.
  knottyAlder: { n: 'Knotty alder', f: 'Knotty Alder', size: 18, ref: '#c99a70', src: 'pexels 82256 + 129733 (tools/knotty-alder.py)', stand: 1 },
  hickory: { n: 'Hickory', f: 'Hickory', size: 39.4, ref: '#c8a378', src: 'natural_walnut_veneer', stand: 1 },
  // 0.64.342 (Ayden 2026-12-11: a customer's "reclaimed lumber beams" island legs and a rustic reclaimed plank top): one
  // weathered barnwood board face (Poly Haven rough_wood), and 8 planks of it side by side with eased edges and dark seams
  // (planks: 8 = the picture is 8 plank widths wide, so its size comes from the material's picture size, 5" planks = 40").
  reclaimed: { n: 'Reclaimed beam', f: 'Reclaimed Beam', size: 19.7, ref: '#7c6655', src: 'rough_wood' },
  reclaimedPlanks: { n: 'Reclaimed planks', f: 'Reclaimed Planks', size: 40, ref: '#7c6754', src: 'rough_wood', planks: 8 }
};
const VENEER_ON = { on: true, normal: 0.55 };
const veneerURL = (k, part) => `textures/Veneer/${VENEER[k].f}${part ? ' ' + part : ''}.jpg`;
// Which wood a name or picture is. Order matters: rift and rustic before plain oak, red before white.
function veneerKind(s) {
  s = String(s || '').toLowerCase();
  if (!s) return null;
  // Reclaimed (barn) wood of any species is the weathered board, planks when it is a top or planks.
  if (/reclaim|barn ?wood/.test(s)) return /plank|top|board/.test(s) ? 'reclaimedPlanks' : 'reclaimed';
  if (/walnut/.test(s) && !/on ash/.test(s)) return 'walnut';
  if (/\bash\b|ash[-_ ]/.test(s)) return 'ash';
  if (/cherry/.test(s)) return 'cherry';
  if (/hickory|pecan/.test(s)) return 'hickory';
  if (/alder/.test(s)) return 'alder';
  if (/birch/.test(s)) return 'birch';
  if (/maple/.test(s)) return 'maple';
  if (/oak/.test(s)) {
    if (/red|golden|honey|medium/.test(s)) return 'redOak';
    if (/rustic|character|knot/.test(s)) return 'rusticOak';
    if (/rift|qtr|quarter|qrt/.test(s)) return 'riftOak';
    return 'whiteOak';
  }
  return null;
}
// The plain wood photos in the texture library that stand for a wood in general: these show the scanned veneer instead,
// toned to the photo's color. Named designs ("Tobacco Charleston Oak"), burls, birdseye and board photos (Aged Oak T&G)
// keep their own photos. The designer's stain swatches (Aged Oak = Covered Bridge W1, straight golden grain, and Walnut
// on Ash = W2) show a straight-grain scan toned to the swatch (VENEER_PHOTO).
const VENEER_PLAIN = new Set(['Oak/Oak', 'Oak/Oak Natural', 'Oak/Oak Rift Sawn', 'Oak/Rift Oak', 'Oak/Oak-Red', 'Oak/OakRed', 'Oak/OakGrain',
  'Oak/Oak Golden Stain', 'Oak/Oak Golden', 'Oak/Aged Oak', 'Oak/Oak Honey', 'Oak/Oak Medium', 'Walnut/Walnut', 'Walnut/Walnut Dark', 'Walnut/Walnut Black American',
  'Walnut/Natural Wallnut', 'Maple/Maple', 'Maple/Clear Maple', 'Maple/Maple Natural', 'Maple/Maple_Natural', 'Maple/Maple Golden',
  'Cherry/Cherry', 'Cherry/Cherry Natural', 'Cherry/Natural Cherry 2', 'Cherry/Cherry Dark', 'Cherry/Cherry Sadle', 'Cherry/Cherry Carmel',
  'Cherry/Cherry2', 'Cherry/Cherry Kalua', 'Hickory/Hickory', 'Hickory/Natural Hickory', 'Alder/Alder', 'Alder/Alder Light', 'Alder/Alder Medium ',
  'Misc/Ash', 'Misc/Ash-White', 'Misc/Ash-Brown', 'Misc/Ash Dirty', 'Misc/W Ash-White', 'Misc/W Ash-Brown', 'Misc/Birch', 'Misc/Birch-Light',
  'Misc/Birch-White', 'Misc/Birch Sap', 'Misc/Birch Red', 'Misc/Birch-Red', 'Misc/Red Birch', 'Misc/Baltic Birch']);
// Photos that show a different scan than their wood name says.
const VENEER_PHOTO = { 'Oak/Aged Oak': 'riftOak' };
// 0.64.257 (Ayden 2026-12-07: "we have a consistent color we do often", "USCD Toffee", "the wood with the stain is always
// maple"): the shop's own stains, a picture made from a scan in the stain's color. They show that picture (size = inches it
// covers) with the scan's shine, and its surface detail when the picture is that scan (normal).
// 0.64.262 ("i buy rotary cut maple to match their doors", "pretty much all my maple will be rotary cut"): the maple scan
// is now Ayden's own photo of his rotary-cut maple, and Toffee is that same picture stained to USCD's Toffee door (#9a7d5d),
// so its grain lines up with the maple surface detail.
// 0.64.265 ("this color has like a metallic sheen kind of, thats the best way i can describe it in person"): a stain can
// carry its finish's shine: rough = how glossy (the scan's shine map times this), metal = a touch of metallic sheen.
// 0.64.276-0.64.277 (Ayden 2026-12-07: "its like a shine look kind of but it shifts the greys and browns", "our inner door panel
// doesnt look as rotary as it should", "all maple should be that way"): a real maple door is solid straight maple on its stiles
// and rails and rotary maple veneer in the panel (and the boxes and end panels are rotary veneer ply). So a maple look is the
// rotary picture, and door frames wear frame (straight). Toffee: rotary picture in Toffee's tone, frame = the Toffee pick's own
// straight picture, with a clear coat whose shine greys the brown as the angle changes.
// 0.64.278 (Ayden on the side by side: "the inner panel is different"): Toffee's panel picture is the panel of USCD's own Toffee
// door (book-matched seamless, about 21"), its figure at 85%, toned to the sample.
// 0.64.332-0.64.334 (Ayden 2026-12-11: "a light lacquered rustic white oak texture", then "looks almost raw ... more accurate to like a
// 10 sheen lacquer"): the rustic white oak (plain sawn) scan toned the way clear lacquer wets white oak (#cdac81), with that
// scan's surface detail and a flat 10-sheen coat (rough raised, barely any clear coat).
// 0.64.582 (Ayden 2026-12-18, Covered Bridge vanity render beside the W2 swatch: "its not dark enough or the grain is
// present enough"): Walnut on Ash (W2) showed a straight-grain ash scan toned to the swatch's average colour, so its
// cathedral figure and dark grain lines were gone. It shows its own picture now (about 24" across), with the ash scan's shine.
const VENEER_OWN = { 'Ash/Walnut on Ash': { k: 'ash', size: 24, normal: false, rough: 1, coat: 0.3 },
  'Maple/Toffee': { k: 'maple', url: 'textures/Veneer/Toffee panel.jpg', size: 21, normal: false, rough: 0.75, coat: 0.5, frame: { size: 39.4, normal: false } },
  'Oak/Rustic White Oak Light Lacquer': { k: 'rusticOak', size: 47.2, normal: true, rough: 1.3, coat: 0.1 } };
// Straight-grain pictures for solid-wood door frames, by wood (the old scan of plain sliced maple).
const VENEER_FRAME = { maple: { url: 'textures/Veneer/Maple straight.jpg', nUrl: 'textures/Veneer/Maple straight normal.jpg', rUrl: 'textures/Veneer/Maple straight rough.jpg', size: 39.4 } };
// The colors the app gives a wood when nobody picked a stain: these mean "natural", not an orange or yellow stain.
// Photo picks keep their own tone (Oak Natural stays its soft grey-beige); only these made-up defaults are dropped.
const VENEER_STOCK = new Set(['#d58f5c', '#c9a77a', '#c98f63', '#cb9468', '#e6d3b3', '#e9d8bb', '#eadcc0', '#d6b07c', '#cdac8d', '#ceb389']);
const libTexOf = m => m && typeof m.texture === 'string' && m.texture.startsWith('textures/') ? decodeURIComponent(m.texture.slice(9)) : null;
// The scanned veneer a material shows in the Realistic look, or null to keep what it has.
// { k: wood key, url, nUrl, rUrl, size, tint: '#rrggbb' or null (natural) }
function veneerOf(m) {
  if (!VENEER_ON.on || !m || m.id === '_floor' || m.kind === 'top' && !/butcher|block|wood|endgrain/i.test(m.name || '')) return null;
  const name = String(m.name || ''), lt = libTexOf(m);
  if (/mdf|hdf|paint|melamine|laminate|tfm|plam|hpl|quartz|granite|stone|marble|glass|rubberwood|endgrain|end grain/i.test(name)) return null;
  if (lt && lt.startsWith('Veneer/')) { const k = Object.keys(VENEER).find(q => lt === `Veneer/${VENEER[q].f}.jpg`); return k ? veneerLook(k, m.color, true, m) : null; }
  if (lt && /paint|melamine|stone|tops\//i.test(lt)) return null;
  const byName = veneerKind(name) || (/\bply\b|veneer|butcher|block/i.test(name) ? 'maple' : null);
  let photoKind = null, over = null;
  if (lt && lt.startsWith('Wood/')) {
    const key = lt.slice(5).replace(/\.[a-z0-9]+$/i, '');
    if (VENEER_OWN[key]) {
      const o = VENEER_OWN[key], f = o.frame;
      return { k: o.k, url: o.url || m.texture, nUrl: o.normal ? veneerURL(o.k, 'normal') : null, rUrl: veneerURL(o.k, 'rough'), size: o.size, tint: null, rough: o.rough, metal: o.metal, coat: o.coat,
        frame: f ? { k: o.k, url: f.url || m.texture, nUrl: f.normal ? veneerURL(o.k, 'normal') : null, rUrl: veneerURL(o.k, 'rough'), size: f.size, tint: null, rough: o.rough, metal: o.metal, coat: o.coat } : null };
    }
    photoKind = veneerKind(key.split('/').pop()) || veneerKind(key.split('/')[0]); over = VENEER_PHOTO[key] || null;
    // A named design or a figured wood keeps its own photo, unless the material's name says it is another wood.
    if (!VENEER_PLAIN.has(key) && !(byName && photoKind && byName !== photoKind)) return null;
  } else if (m.texture) return null;
  const k = over || byName || photoKind;
  if (!k || (!m.texture && !m.procedural && !byName)) return null;
  return veneerLook(k, m.color, false, m);
}
function veneerLook(k, col, natural, m) {
  const v = VENEER[k], c = String(col || '').toLowerCase();
  const tint = natural || !c || VENEER_STOCK.has(c) ? null : c;
  const fr = VENEER_FRAME[k];
  // A planks picture is as big as the material's picture size (8 x its plank width), so the seams fall where its boards are.
  const size = v.planks && m && +m.texScale > 0 ? +m.texScale : v.size;
  return { k, url: veneerURL(k), nUrl: veneerURL(k, 'normal'), rUrl: veneerURL(k, 'rough'), size, tint, frame: fr ? { k, ...fr, tint } : null };
}
const veneerTex3 = {};
function veneerMap3(url, srgb) {
  if (veneerTex3[url]) return veneerTex3[url];
  const t = new THREE.TextureLoader().load(url, () => { if (typeof viewers !== 'undefined') viewers.forEach(v => v.requestRender('tex')); }); t.userData.src = url;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb && 'encoding' in t && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
  if (srgb && 'colorSpace' in t && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  return (veneerTex3[url] = t);
}
// A stained veneer: the scan recolored to the stain through a lookup per channel, in linear light. Stain soaks deeper into
// the open grain, so the darker the stain the more the grain stands out (contrast power 1 for natural, up to 1.7).
function veneerStain3(look) {
  const key = look.url + '|' + look.tint; if (veneerTex3[key]) return veneerTex3[key];
  // 0.64.226 (Ayden 2026-12-04: Tracy Argyle doors went black once the textures finished loading): the canvas is made at
  // the scan's full size from the start, filled with the stain color, so the card never has to change its size (the turned
  // copies of a texture, grainAcross3, kept the first tiny upload and drew black). When the scan arrives every copy that
  // shares this picture is told to upload it again.
  const N = 2048, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const x = cv.getContext('2d', { willReadFrequently: true }); x.fillStyle = look.tint; x.fillRect(0, 0, N, N);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if ('encoding' in t && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const srgb = v => { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); };
  const want = hexRGB(look.tint).map(lin), ref = hexRGB(VENEER[look.k].ref).map(lin);
  const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], dark = Math.min(1, Math.max(0, 1 - lum(want) / lum(ref)) * 1.4), g = 1 + 0.7 * dark;
  const lut = [0, 1, 2].map(c => { const a = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) a[v] = srgb(want[c] * Math.pow(lin(v) / ref[c], g)); return a; });
  const here = () => {
    const img = new Image();
    img.onload = () => {
      x.drawImage(img, 0, 0, N, N);
      const d = x.getImageData(0, 0, N, N), p = d.data;
      for (let i = 0; i < p.length; i += 4) { p[i] = lut[0][p[i]]; p[i + 1] = lut[1][p[i + 1]]; p[i + 2] = lut[2][p[i + 2]]; }
      x.putImageData(d, 0, 0);
      veneerRefresh(t);
    };
    img.onerror = () => {};
    if (typeof imgTrack === 'function') imgTrack(img);
    img.src = look.url;
  };
  // 0.64.407 (Ayden 2026-12-14: Realistic stutters while it loads): the scan is read and recolored on the helper thread
  // (picWork3, preload.js), not on the screen's (4 million pixels per stain), then sent to the card in its turn (texPace3).
  // Same pixels; done here like before where there is no helper thread.
  const sent = typeof picWork3 === 'function' && picWork3({ url: new URL(look.url, location.href).href, w: N, h: N, lut }, res => {
    if (res.err) return here();
    const d = x.createImageData(N, N); d.data.set(res.d); x.putImageData(d, 0, 0);
    if (typeof texPace3 === 'function') texPace3(N * N, () => veneerRefresh(t)); else veneerRefresh(t);
  });
  if (!sent) here();
  return (veneerTex3[key] = t);
}
// Upload a changed picture again on the texture and on every copy of it (turned copies, copies in other views).
function veneerRefresh(t) {
  t.needsUpdate = true;
  const hit = m => ['map', 'bumpMap'].forEach(k => { const q = m && m[k]; if (q && q !== t && q.source === t.source) q.needsUpdate = true; });
  if (typeof grainAcross3 === 'function' && grainAcross3.c) grainAcross3.c.forEach(hit);
  if (typeof viewers !== 'undefined') viewers.forEach(v => {
    if (v && v.scene) v.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(hit); });
    if (v && v.requestRender) v.requestRender();
  });
}
// A Realistic material showing the scanned veneer: color, surface detail and shine from the scan.
function veneerMat3(look, opts) {
  const mm = look.coat && !opts.ghost ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.6, clearcoat: look.coat, clearcoatRoughness: 0.3 })
    : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.6 });
  // Plain strings only (three copies userData on every clone): the frame look, built on demand by veneerFrameMat3.
  if (look.frame) mm.userData.frameLook = { ...look.frame };
  mm.map = look.tint ? veneerStain3(look) : veneerMap3(look.url, true);
  mm.userData.texScale = look.size; mm.userData.veneer = look.k; mm.userData.src = look.tint || 'natural'; mm.userData.rough0 = 0.5;
  if (!opts.ghost) {
    if (look.nUrl) { mm.normalMap = veneerMap3(look.nUrl, false); mm.normalScale.set(VENEER_ON.normal, VENEER_ON.normal); }
    mm.roughnessMap = veneerMap3(look.rUrl, false);
  } else mm.roughness = 0.5;
  // A sheen finish (Toffee): glossier, with a little metallic shine that catches the light.
  if (look.rough != null && !opts.ghost) { mm.roughness = look.rough; mm.userData.rough0 = 0.5 * look.rough; }
  if (look.metal) mm.metalness = look.metal;
  mm.userData.surfDone = true; mm.userData.surfKind = 'wood'; // 0.64.411: Blender's wood finish
  if (opts.ghost) { mm.transparent = true; mm.opacity = 0.35; mm.depthWrite = false; }
  if (opts.sel) { mm.emissive = new THREE.Color(opts.sel); mm.emissiveIntensity = 0.25; }
  return mm;
}

// The material a door's stiles and rails show: the straight-grain frame look of its wood, or the material itself.
const veneerFrame3 = {};
function veneerFrameMat3(fm) {
  const fl = fm && fm.userData && fm.userData.frameLook;
  if (!fl) return fm;
  const sel = fm.emissive && fm.emissiveIntensity ? '#' + fm.emissive.getHexString() : null;
  const ck = JSON.stringify(fl) + (fm.transparent ? '|g' : '') + (sel || '');
  return veneerFrame3[ck] || (veneerFrame3[ck] = veneerMat3(fl, { ghost: !!fm.transparent, sel }));
}
