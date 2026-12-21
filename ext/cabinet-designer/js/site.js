// The real view outside the windows (0.64.504, Ayden 2026-12-16: "would it be possible to get pictures from their house
// outside so we can throw up pngs with what their windows would actually see ... i would like to have some online
// service i can use to see it"). The job's Site (Room › Walls › Site: an address, a map pin or "lat, lon") puts the
// house on the real ground: the real hills, canyon walls and skyline all round it, in their real directions (the
// house's North, compass.js), covered with the real aerial photo. Room › Outside "Real site" shows it; a room with no
// Outside of its own takes it once the job has a site. Realistic 3D, Walk, walk files and Blender all show it.
//
// Where it comes from (both US government, public domain, free, no key; nothing about the client is sent, only map tile
// numbers, through the hub, which keeps every tile on disk so a job opens offline after the first time, server.js):
//   - height: USGS 3DEP elevation (AWS Terrain Tiles, Terrarium PNG),
//   - picture: USDA NAIP aerial photos (The National Map, USGSImageryOnly). Without them (offline, outside the US) the
//     ground is painted from its own slopes and heights instead, so the shape is still the real one.
//
// How it stays light for the walk file: three meshes of rings round the house (near 150 m at real size and 0.5 m
// photos; to 1.5 km; to 20 km), one picture each, unlit (the photo already has its light), ~50k triangles in all.
// Past 150 m the ground is drawn closer than it really is but at the same angle from the house (radius squeezed,
// height squeezed the same), so from inside it looks exactly as far and as high as it really is, while everything
// stays inside the sky (the 3D camera only sees ~500 m). The hazier the farther, like the real air.
'use strict';
const SITE = {
  key: '', data: null, busy: null, err: '', note: '',
  NEAR: 150, MID: 1500, FAR: 20000,          // ring zones, metres from the house
  SQ: { d1: 5906, max: 13000, L: 4000 },     // squeeze: real size to d1" (150 m), then toward max" over L metres
  SPOKES: 320, HAZE: [185, 198, 212],
};
const SITE_ZONES = [
  { k: 'near', r0: 0, r1: SITE.NEAR, half: 165, elevZ: 15, imgZ: 18, rings: 40 },
  { k: 'mid', r0: SITE.NEAR, r1: SITE.MID, half: 1560, elevZ: 13, imgZ: 16, rings: 30 },
  { k: 'far', r0: SITE.MID, r1: SITE.FAR, half: 20400, elevZ: 10, imgZ: 12, rings: 26 },
];
function siteOf() {
  const s = typeof S === 'object' && S && S.job && S.job.site;
  return s && s.lat !== '' && s.lat !== undefined && isFinite(+s.lat) && isFinite(+s.lon) && Math.abs(+s.lat) < 85 ? s : null;
}
const siteKey = s => (s ? (+s.lat).toFixed(6) + ',' + (+s.lon).toFixed(6) : '');
// What the landscape cache is built for: the site, and whether its ground has arrived yet.
const siteLandKey = () => { const s = siteOf(); return 'site:' + siteKey(s) + (SITE.data && SITE.key === siteKey(s) ? ':ok' : ':wait'); };

/* ---------- Map maths (Web Mercator tiles, metres round the house) ---------- */
const siteMPerLat = lat => 111132.92 - 559.82 * Math.cos(2 * lat * Math.PI / 180) + 1.175 * Math.cos(4 * lat * Math.PI / 180);
const siteMPerLon = lat => 111412.84 * Math.cos(lat * Math.PI / 180) - 93.5 * Math.cos(3 * lat * Math.PI / 180);
function sitePx(lat, lon, z) {
  const n = 256 * Math.pow(2, z), s = Math.sin(lat * Math.PI / 180);
  return [(lon + 180) / 360 * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n];
}
// Metres east / north of the site to latitude, longitude.
const siteLL = (s, e, n) => [+s.lat + n / siteMPerLat(+s.lat), +s.lon + e / siteMPerLon(+s.lat)];

function siteTileUrl(src, z, x, y) {
  if (typeof inHub === 'function' && inHub()) return `/api/ext/cabinet-designer/site/tile?src=${src}&z=${z}&x=${x}&y=${y}`;
  return src === 'elev' ? `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`
    : `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}`;
}
async function siteTile(src, z, x, y) {
  try {
    const r = await fetch(siteTileUrl(src, z, x, y)); if (!r.ok) return null;
    return await createImageBitmap(await r.blob());
  } catch (e) { return null; }
}
// The tiles covering a square of half metres round the site, drawn into one canvas. got = share of tiles that came.
async function siteMosaic(s, src, z, half) {
  const [a0, b0] = siteLL(s, -half, half), [a1, b1] = siteLL(s, half, -half);
  const p0 = sitePx(a0, b0, z), p1 = sitePx(a1, b1, z);
  const tx0 = Math.floor(p0[0] / 256), ty0 = Math.floor(p0[1] / 256), tx1 = Math.floor(p1[0] / 256), ty1 = Math.floor(p1[1] / 256);
  const cv = document.createElement('canvas'); cv.width = (tx1 - tx0 + 1) * 256; cv.height = (ty1 - ty0 + 1) * 256;
  const g = cv.getContext('2d', { willReadFrequently: src === 'elev' });
  const jobs = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) jobs.push([tx, ty]);
  let got = 0, i = 0;
  // Six at a time: quick, and kind to the servers.
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (i < jobs.length) {
      const [tx, ty] = jobs[i++], b = await siteTile(src, z, tx, ty);
      if (b) { g.drawImage(b, (tx - tx0) * 256, (ty - ty0) * 256); got++; if (b.close) b.close(); }
    }
  }));
  return { cv, g, z, ox: tx0 * 256, oy: ty0 * 256, got: got / jobs.length };
}
// Pixel of the mosaic at metres east/north (fractional).
const siteMosPx = (s, M, e, n) => { const [la, lo] = siteLL(s, e, n), p = sitePx(la, lo, M.z); return [p[0] - M.ox, p[1] - M.oy]; };
// Terrarium heights (metres) for a whole mosaic.
function siteHeights(M) {
  const w = M.cv.width, h = M.cv.height, d = M.g.getImageData(0, 0, w, h).data, H = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) H[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
  return { H, w, h };
}
function siteSample(s, M, e, n) {
  const [x, y] = siteMosPx(s, M, e, n), { H, w, h } = M.hm;
  const x0 = Math.max(0, Math.min(w - 2, Math.floor(x - 0.5))), y0 = Math.max(0, Math.min(h - 2, Math.floor(y - 0.5)));
  const fx = Math.max(0, Math.min(1, x - 0.5 - x0)), fy = Math.max(0, Math.min(1, y - 0.5 - y0)), i = y0 * w + x0;
  return (H[i] * (1 - fx) + H[i + 1] * fx) * (1 - fy) + (H[i + w] * (1 - fx) + H[i + w + 1] * fx) * fy;
}

/* ---------- Loading a site ---------- */
// Loads the job's site once (tiles from the hub, then the meshes' data); the 3D view rebuilds when it arrives.
function siteEnsure() {
  const s = siteOf(), k = siteKey(s);
  if (!s) return null;
  if (SITE.key === k && (SITE.data || SITE.busy)) return SITE.busy || Promise.resolve(SITE.data);
  SITE.key = k; SITE.data = null; SITE.err = '';
  SITE.busy = siteLoad(s).then(d => {
    if (SITE.key !== k) return null;
    SITE.data = d; SITE.busy = null;
    if (typeof LAND === 'object') Object.keys(LAND.cache).forEach(q => { if (q.startsWith('site')) delete LAND.cache[q]; });
    if (typeof buildRoom3D === 'function' && typeof ui === 'object' && ui.viewMode === '3d') buildRoom3D();
    if (typeof renderDock === 'function') renderDock();
    return d;
  }, e => { if (SITE.key === k) { SITE.busy = null; SITE.err = e && e.message || String(e); } console.error('site', e); return null; });
  return SITE.busy;
}
// For the walk file and Blender: wait for the site's ground before taking the scene.
async function siteReady() { const p = siteEnsure(); if (p) await p; }

async function siteLoad(s) {
  const zones = [];
  for (const Z of SITE_ZONES) {
    const [E, I] = await Promise.all([siteMosaic(s, 'elev', Z.elevZ, Z.half), siteMosaic(s, 'img', Z.imgZ, Z.half)]);
    if (E.got < 0.5) throw new Error('the ground heights could not be downloaded (is this PC online?)');
    E.hm = siteHeights(E);
    zones.push({ Z, E, I });
  }
  // The ground right at the house: the middle of the near heights.
  const n0 = zones[0], h0 = siteSample(s, n0.E, 0, 0);
  const photo = zones.every(z => z.I.got > 0.8 && !siteBlank(z.I));
  zones.forEach(z => { z.tex = photo ? siteHaze(s, z.I, z.Z) : sitePaint(s, z.E, z.Z); });
  SITE.note = photo ? 'Aerial photo: USDA NAIP via USGS The National Map. Heights: USGS 3DEP.' : 'No aerial photo here (offline or outside the US): the ground is painted from its real slopes. Heights: USGS 3DEP.';
  return { s, h0, zones, photo };
}
// ArcGIS answers "no picture here" with a plain tile; a mosaic that is nearly one colour has no photo.
function siteBlank(M) {
  const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); g.drawImage(M.cv, 0, 0, 16, 16);
  const d = g.getImageData(0, 0, 16, 16).data; let lo = 255, hi = 0;
  for (let i = 0; i < d.length; i += 4) { const v = d[i] + d[i + 1] + d[i + 2]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return hi - lo < 24;
}
// Distance haze baked into the picture (clear mountain air: a little by 5 km, about a third at 20 km).
function siteHaze(s, M, Z) {
  if (Z.k === 'near') return M.cv;
  const w = M.cv.width, h = M.cv.height, img = M.g.getImageData(0, 0, w, h), d = img.data, [cx, cy] = siteMosPx(s, M, 0, 0);
  const mpp = siteMPerLon(+s.lat) * 360 / (256 * Math.pow(2, M.z)), [hr, hg, hb] = SITE.HAZE;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const r = Math.hypot(x - cx, y - cy) * mpp, k = 0.42 * (1 - Math.exp(-r / 14000)), i = (y * w + x) * 4;
    d[i] += (hr - d[i]) * k; d[i + 1] += (hg - d[i + 1]) * k; d[i + 2] += (hb - d[i + 2]) * k;
  }
  M.g.putImageData(img, 0, 0); return M.cv;
}
// No photo: paint the ground from its slopes (grass and scrub on the gentle parts, rock on the steep, snow up high),
// shaded by the land itself from the north-west.
function sitePaint(s, E, Z) {
  const { H, w, h } = E.hm, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'), img = g.createImageData(w, h), d = img.data, [cx, cy] = siteMosPx(s, E, 0, 0);
  const mpp = siteMPerLon(+s.lat) * 360 / (256 * Math.pow(2, E.z)), [hr, hg, hb] = SITE.HAZE;
  const at = (x, y) => H[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) / (2 * mpp), dy = (at(x, y + 1) - at(x, y - 1)) / (2 * mpp), sl = Math.atan(Math.hypot(dx, dy)), z = at(x, y);
    const sh = Math.max(0.35, Math.min(1.25, 0.85 + (dx + dy) * -0.45)), t = Math.min(1, Math.max(0, (sl - 0.35) / 0.45)), sn = Math.min(1, Math.max(0, (z - 3000) / 300));
    let r = 118 + (150 - 118) * t, gg = 122 + (134 - 122) * t, b = 78 + (118 - 78) * t;
    r += (236 - r) * sn; gg += (238 - gg) * sn; b += (242 - b) * sn;
    const k = Z.k === 'near' ? 0 : 0.42 * (1 - Math.exp(-Math.hypot(x - cx, y - cy) * mpp / 14000)), i = (y * w + x) * 4;
    d[i] = r * sh + (hr - r * sh) * k; d[i + 1] = gg * sh + (hg - gg * sh) * k; d[i + 2] = b * sh + (hb - b * sh) * k; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); return cv;
}

/* ---------- The ground in 3D ---------- */
// Real metres from the house to scene inches: real size near the house, squeezed (same angle from the house) beyond.
function siteSqueeze(r) {
  const Q = SITE.SQ, d = r * 39.37;
  return d <= Q.d1 ? d : Q.d1 + (Q.max - Q.d1) * (1 - Math.exp(-(r - Q.d1 / 39.37) / Q.L));
}
// The ground group for the house box ext (scene inches; the site is its middle). Built in compass directions (x east,
// z south); landAdd turns it to the house's North (siteTurn).
function siteGround(ext) {
  const D = SITE.data; if (!D) return null;
  const s = D.s, grp = new THREE.Group(); grp.userData.land = 'site'; grp.userData.siteGround = true; grp.userData.noBounds = true;
  // Flat under and round the house (it stands on its floor; the real ground takes over 25 m out).
  const rh = Math.hypot(ext.x1 - ext.x0, ext.y1 - ext.y0) / 2 / 39.37 + 3, rb = rh + 25;
  const A = SITE.SPOKES;
  // Ground height (metres over the house's ground) at e east, so south: from the finest zone that covers the point.
  const hAt = (e, so, r = Math.hypot(e, so)) => {
    const src = D.zones.find(q => r <= q.Z.half * 0.98) || D.zones[2];
    let hh = siteSample(s, src.E, e, -so) - D.h0;
    if (r < rb) { const k = r <= rh ? 0 : (r - rh) / (rb - rh); hh = hh * k * k * (3 - 2 * k) - 0.6 / 39.37 * (1 - k); }
    return hh;
  };
  SITE_ZONES.forEach((Z, zi) => {
    const z = D.zones[zi], tex = z.tex, n = Z.rings + 1, pos = new Float32Array(n * (A + 1) * 3), uv = new Float32Array(n * (A + 1) * 2);
    const M = D.photo ? z.I : z.E, tw = tex.width, th = tex.height;
    for (let j = 0; j < n; j++) {
      const t = j / Z.rings, r = Z.k === 'near' ? Z.r1 * Math.pow(t, 1.25) : Z.r0 * Math.pow(Z.r1 / Z.r0, t);
      for (let a = 0; a <= A; a++) {
        const ang = a / A * Math.PI * 2, e = r * Math.cos(ang), so = r * Math.sin(ang);
        const hh = hAt(e, so, r);
        const dd = siteSqueeze(r), sc = r > 0.01 ? dd / (r * 39.37) : 1;
        let X = dd * Math.cos(ang), Y = hh * 39.37 * sc, Zs = dd * Math.sin(ang);
        const L = Math.hypot(X, Y, Zs); if (L > 13800) { const k = 13800 / L; X *= k; Y *= k; Zs *= k; }
        const o = (j * (A + 1) + a);
        pos.set([X, Y, Zs], o * 3);
        const [px, py] = siteMosPx(s, M, e, -so); uv.set([px / tw, 1 - py / th], o * 2);
      }
    }
    const idx = [];
    for (let j = 0; j < Z.rings; j++) for (let a = 0; a < A; a++) {
      const p = j * (A + 1) + a, q = p + A + 1;
      idx.push(p, p + 1, q, p + 1, q + 1, q);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeBoundingSphere();
    const map = new THREE.CanvasTexture(tex); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.userData.land = true;
    if (Z.k === 'near') map.userData.floor = true;
    // Unlit: the photo already has the sun in it; it dims with the time of day like the far hills (landSun). Blender
    // keeps it (its sky replaces only the painted sky and far band) and shows it through the windows.
    const mat = new THREE.MeshBasicMaterial({ map, toneMapped: false, fog: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat); m.userData.land = 'site'; m.userData.noAO = true; m.userData.noBounds = true; m.userData.site = Z.k;
    m.castShadow = false; m.receiveShadow = false; m.renderOrder = -10 + zi; m.frustumCulled = false;
    grp.add(m);
  });
  siteTrees(grp, D, hAt, rb);
  return grp;
}
// Trees standing where the photo shows tree tops (dark green), from just past the house to 150 m out: through a window
// you see trunks and crowns standing up, not a flat picture of them. Only over a real photo; same trees every time.
function siteTrees(grp, D, hAt, rb) {
  if (!D.photo || typeof landCross !== 'function') return;
  const s = D.s, M = D.zones[0].I, w = M.cv.width, h = M.cv.height, px = M.g.getImageData(0, 0, w, h).data, r = landRand(911), fl = {};
  let n = 0;
  for (let e = -147; e <= 147; e += 5) for (let no = -147; no <= 147; no += 5) {
    const ej = e + (r() - 0.5) * 4, nj = no + (r() - 0.5) * 4, rr = Math.hypot(ej, nj), q = r();
    if (rr < rb - 12 || rr > 148 || n >= 700) continue;
    const [x, y] = siteMosPx(s, M, ej, nj); if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
    const i = ((y | 0) * w + (x | 0)) * 4, R = px[i], G = px[i + 1], B = px[i + 2], lum = (R + G + B) / 3;
    if (!(G > R * 1.03 && G > B * 1.06 && lum < 100) || q < 0.3) continue;
    const pine = q > 0.82, ht = pine ? 300 + r() * 360 : 170 + r() * 230, X = ej * 39.37, Z = -nj * 39.37, yb = hAt(ej, -nj, rr) * 39.37 - 2;
    const tint = new THREE.Color().setHSL(pine ? 0.28 : 0.2 + r() * 0.05, 0.12, 0.72 + r() * 0.22);
    const geos = landCross(X, Z, ht * (pine ? 0.42 : 0.85), ht, r() * Math.PI, tint); geos.forEach(g => g.translate(0, yb, 0));
    (fl[pine ? 'pine' : 'broad'] = fl[pine ? 'pine' : 'broad'] || []).push(...geos); n++;
  }
  Object.entries(fl).forEach(([pic, geos]) => {
    const m = landMesh(landMerge(geos), landStd('tree-' + pic, { map: landTexture('tree-' + pic, () => landTreeCanvas(pic)), alphaTest: 0.45, vertexColors: true, envMapIntensity: 0 }), { noAO: true, shadow: false });
    grp.add(m);
  });
}
// Turn the ground to the house's North: the same compass the sun takes (lights.js sunFacing), so the sun sets behind
// the real ridge. No North set: the top of the plan is north.
function siteTurn(g) {
  if (!g) return;
  const rm = typeof curRoom === 'function' ? curRoom() : null, n = rm && typeof northScene === 'function' ? northScene(rm) : null;
  let t = 0;
  if (n !== null) t = n * Math.PI / 180;
  else { const F = typeof sunFacing === 'function' ? sunFacing() : null; if (F && F.m) t = Math.atan2(F.m[2], F.m[0]); }
  g.rotation.y = -t;
}
function siteTurnAll() {
  if (typeof viewers === 'undefined') return;
  viewers.forEach(v => { if (!v.root) return; let hit = false; v.root.traverse(o => { if (o.userData && o.userData.siteGround) { siteTurn(o); hit = true; } }); if (hit && v.requestRender) v.requestRender(); });
}

/* ---------- Room › Walls › Site ---------- */
function siteFields() {
  const s = siteOf(), st = SITE.busy && SITE.key === siteKey(s) ? 'Loading the ground…' : SITE.err && SITE.key === siteKey(s) ? 'Could not load: ' + SITE.err : s && SITE.data ? SITE.note : '';
  const val = s ? (s.addr || `${(+s.lat).toFixed(5)}, ${(+s.lon).toFixed(5)}`) : '';
  return `<label class="f site-f"><span>Site</span><input type="text" data-site="q" value="${esc(val)}" placeholder="Address, or lat, lon" aria-label="Where the house is: an address, a map pin (lat, lon) or a map link" title="Where the house really is, for the real view out of the windows (Outside › Real site): type the address, or paste a map pin as lat, lon (or a map link), and press Enter. Empty = no site.${s ? ` Now: ${(+s.lat).toFixed(5)}, ${(+s.lon).toFixed(5)}.` : ''}${st ? ' ' + esc(st) : ''}"></label>`;
}
// "40.0358, -111.5533", a map link with @lat,lon or ?q=lat,lon, or an address (US Census geocoder, through the hub).
function siteParse(q) {
  const m = String(q).match(/(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)/);
  return m && Math.abs(+m[1]) < 85 && Math.abs(+m[2]) <= 180 ? { lat: +m[1], lon: +m[2] } : null;
}
async function siteSet(q) {
  q = String(q || '').trim();
  if (!q) { snapshot(); delete S.job.site; save(); SITE.key = ''; SITE.data = null; siteRebuild(); flash('Site cleared.'); return; }
  let p = siteParse(q), addr = '';
  if (!p) {
    if (!(typeof inHub === 'function' && inHub())) { flash('Paste the map pin as lat, lon (finding an address needs the hub).'); return; }
    flash('Finding the address…');
    const r = await fetch(`/api/ext/cabinet-designer/site/find?q=${encodeURIComponent(q)}`).then(x => x.json()).catch(e => ({ error: e.message }));
    if (r.error) { flash('Could not find it: ' + r.error); return; }
    if (!r.matches || !r.matches.length) { flash('That address was not found (rural roads often aren\'t). Drop a pin on any map and paste its lat, lon here.'); return; }
    p = r.matches[0]; addr = p.addr;
  }
  snapshot();
  // The first site for a job: every room looks out at it (their stand-in yards, streets and forests go; Room › Outside
  // picks one again for a room, Undo puts them all back).
  const first = !siteOf();
  if (first) S.rooms.forEach(r => { if (r.land && r.land !== 'site') delete r.land; });
  S.job.site = { lat: Math.round(p.lat * 1e6) / 1e6, lon: Math.round(p.lon * 1e6) / 1e6 }; if (addr) S.job.site.addr = addr;
  // The sun takes the same latitude.
  const c = S.job.compass = S.job.compass || {}; c.lat = Math.round(p.lat * 10) / 10;
  save(); siteRebuild();
  flash(`Site set${addr ? ': ' + addr : ''}.${first ? ' Every room now looks out at it.' : ''} Loading the ground round the house…`);
}
function siteRebuild() {
  if (typeof LAND === 'object') Object.keys(LAND.cache).forEach(q => { if (q.startsWith('site')) delete LAND.cache[q]; });
  siteEnsure();
  if (typeof buildRoom3D === 'function' && typeof ui === 'object' && ui.viewMode === '3d') buildRoom3D();
  if (typeof renderDock === 'function') renderDock();
}
document.addEventListener('change', e => { if (e.target && e.target.dataset && e.target.dataset.site === 'q') siteSet(e.target.value); });
