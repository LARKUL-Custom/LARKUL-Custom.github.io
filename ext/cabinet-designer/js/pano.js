// 0.64.540 (Ayden 2026-12-17: "i want some other room background options that look more realistic and just pure
// black"): Room tab › Walls › Outside has two more kinds of background.
//   - Pure black: nothing outside the walls. The room stands on black in Realistic 3D, Walk, walk files, Photo render
//     and Blender (the camera sees black past the room; daylight still comes in as before).
//   - Photo backgrounds: a real 360° photo all round the room (Poly Haven HDRIs, CC0, free for any use). Its ground is
//     laid flat round the room (like three.js's GroundedSkybox), so from above or from outside the room the cabinets
//     stand on the photo's grass. The photo is turned so its sun is where the app's
//     sun is, and it darkens with the time of day like the painted outsides.
// The photos are not in the extension (each one is a 20 MB HDR): the hub fetches a photo the first time it is picked
// and keeps it on disk (server.js /sky/pano), so it opens offline after that. Only the photo's name is sent.
'use strict';
const PANOS = [
  { k: 'ph-meadow', id: 'meadow_2', l: 'Photo · Grassy clearing' },
  { k: 'ph-hills', id: 'belfast_farmhouse', l: 'Photo · Farm and rolling hills' },
  { k: 'ph-mountains', id: 'alps_field', l: 'Photo · Mountain valley' },
  { k: 'ph-forest', id: 'je_gray_02', l: 'Photo · Pine forest' },
  { k: 'ph-park', id: 'je_gray_park', l: 'Photo · Park' },
  { k: 'ph-lowsun', id: 'spruit_sunrise', l: 'Photo · Open field, low sun' },
];
// R: how far out the photo's ground reaches (inches); H: the height the photo was taken from (about 5 1/2').
const PANO = { R: 2400, H: 66, W: 4096, got: {}, busy: {}, err: {} };
const panoOf = k => PANOS.find(p => p.k === k);
const isPano = k => !!panoOf(k);
// What a built photo background is for: which photo and whether it had arrived (landBuild caches by it).
const panoKey = k => k + (PANO.got[k] ? ':ok' : ':wait');
function panoUrl(p) {
  if (typeof inHub === 'function' && inHub()) return `/api/ext/cabinet-designer/sky/pano?id=${encodeURIComponent(p.id)}`;
  return `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/${p.id}_4k.hdr`;
}

/* ---------- Reading the photo ---------- */
// Radiance .hdr (RGBE, run-length rows) to { w, h, d: 4 bytes a pixel }.
function panoDecode(buf) {
  const b = new Uint8Array(buf); let p = 0;
  const line = () => { let s = ''; while (p < b.length && b[p] !== 10) s += String.fromCharCode(b[p++]); p++; return s; };
  if (!/^#\?/.test(line())) throw new Error('not an HDR picture');
  while (line() !== '') if (p >= b.length) throw new Error('HDR header has no end');
  const m = /-Y\s+(\d+)\s+\+X\s+(\d+)/.exec(line()); if (!m) throw new Error('HDR picture size not understood');
  const h = +m[1], w = +m[2], d = new Uint8Array(w * h * 4), row = new Uint8Array(w * 4);
  for (let y = 0; y < h; y++) {
    if (w < 8 || w > 0x7fff || b[p] !== 2 || b[p + 1] !== 2 || (b[p + 2] & 0x80)) { d.set(b.subarray(p, p + (h - y) * w * 4), y * w * 4); break; } // flat (old style)
    if (((b[p + 2] << 8) | b[p + 3]) !== w) throw new Error('HDR row size wrong');
    p += 4;
    for (let c = 0; c < 4; c++) {
      const e = (c + 1) * w;
      for (let i = c * w; i < e;) {
        let n = b[p++];
        if (n > 128) { n -= 128; const v = b[p++]; row.fill(v, i, i + n); i += n; }
        else { row.set(b.subarray(p, p + n), i); i += n; p += n; }
      }
    }
    const o = y * w * 4;
    for (let x = 0; x < w; x++) { d[o + x * 4] = row[x]; d[o + x * 4 + 1] = row[w + x]; d[o + x * 4 + 2] = row[2 * w + x]; d[o + x * 4 + 3] = row[3 * w + x]; }
  }
  return { w, h, d };
}
// The light picture to an everyday one (filmic curve, exposed for the ground and the sky, not the sun), at W wide.
// sun: where the sun is in the picture (u, v from 0 to 1), when there is one to see.
function panoTone(D, W) {
  const { w, h, d } = D, lum = i => { const e = d[i + 3]; if (!e) return 0; const f = Math.pow(2, e - 136); return (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) * f; };
  let sl = 0, n = 0, max = 0, mi = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    const i = (y * w + x) * 4, L = lum(i); sl += Math.log(1e-4 + L); n++;
    if (y < h / 2 && L > max) { max = L; mi = i; }
  }
  const key = Math.exp(sl / n), k = 0.2 / key;
  const sun = max > key * 400 ? { u: ((mi / 4) % w + 0.5) / w, v: (Math.floor(mi / 4 / w) + 0.5) / h } : null;
  // Filmic (ACES fit) then the screen's curve; a table for the curve, so 8 million pixels take a moment, not seconds.
  const T = new Uint8Array(4096), aces = x => Math.max(0, Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));
  for (let i = 0; i < 4096; i++) { const x = aces(i / 4095 * 8); T[i] = Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055)); }
  const s = Math.min(1, W / w), cw = Math.round(w * s), ch = Math.round(h * s), out = new Uint8ClampedArray(cw * ch * 4);
  const F = new Float32Array(256); for (let e = 0; e < 256; e++) F[e] = e ? Math.pow(2, e - 136) * k : 0;
  for (let y = 0; y < ch; y++) {
    const sy = Math.min(h - 1, Math.floor((y + 0.5) / s));
    for (let x = 0; x < cw; x++) {
      const i = (sy * w + Math.min(w - 1, Math.floor((x + 0.5) / s))) * 4, f = F[d[i + 3]], o = (y * cw + x) * 4;
      out[o] = T[Math.min(4095, (d[i] * f * 511.875) | 0)]; out[o + 1] = T[Math.min(4095, (d[i + 1] * f * 511.875) | 0)]; out[o + 2] = T[Math.min(4095, (d[i + 2] * f * 511.875) | 0)]; out[o + 3] = 255;
    }
  }
  return { w: cw, h: ch, px: out, sun };
}

/* ---------- Loading ---------- */
// Gets the photo once (from the hub's copy on disk, else Poly Haven), then the 3D view is drawn again with it.
function panoEnsure(k) {
  const p = panoOf(k); if (!p) return null;
  if (PANO.got[k]) return Promise.resolve(PANO.got[k]);
  if (PANO.busy[k]) return PANO.busy[k];
  if (typeof LOADS === 'object') LOADS.n++;
  const done = () => { if (typeof LOADS === 'object') { LOADS.n = Math.max(0, LOADS.n - 1); LOADS.at = performance.now(); } };
  PANO.busy[k] = (async () => {
    const r = await fetch(panoUrl(p)); if (!r.ok) throw new Error(`the photo could not be downloaded (${r.status}). Is this PC online?`);
    const t = panoTone(panoDecode(await r.arrayBuffer()), PANO.W);
    const cv = document.createElement('canvas'); cv.width = t.w; cv.height = t.h; cv.getContext('2d').putImageData(new ImageData(t.px, t.w, t.h), 0, 0);
    return { cv, sun: t.sun };
  })().then(g => {
    done(); PANO.busy[k] = null; PANO.got[k] = g; delete PANO.err[k];
    if (typeof LAND === 'object') Object.keys(LAND.cache).forEach(q => { if (q.startsWith(k + ':')) delete LAND.cache[q]; });
    if (typeof buildRoom3D === 'function' && typeof ui === 'object' && ui.viewMode === '3d') buildRoom3D();
    return g;
  }, e => { done(); PANO.busy[k] = null; PANO.err[k] = e && e.message || String(e); console.error('pano', e); if (typeof flash === 'function') flash('Photo background: ' + PANO.err[k]); return null; });
  return PANO.busy[k];
}
// For the walk file and Blender: wait for the room's photo before taking the scene.
async function panoReady(k) { const p = panoEnsure(k); if (p) await p; }

/* ---------- The photo round the room ---------- */
// A sphere round the room with the photo inside it; below the photo's horizon it is pressed flat into the ground, so
// the grass the photo stands on lies round the room at floor level.
function panoBuild(k, ext, grp) {
  const P = PANO.got[k]; if (!P) return false;
  const cx = (ext.x0 + ext.x1) / 2, cz = (ext.y0 + ext.y1) / 2, R = Math.max(PANO.R, 4 * Math.hypot(ext.x1 - ext.x0, ext.y1 - ext.y0)), H = PANO.H;
  const g = new THREE.SphereGeometry(R, 256, 128), pos = g.attributes.position, uv = g.attributes.uv, y1 = -H * 1.5, q = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    q.fromBufferAttribute(pos, i);
    if (q.y < 0) { const f = q.y < y1 ? -H / q.y : 1 - (q.y * q.y) / (3 * y1 * y1); q.multiplyScalar(f); pos.setXYZ(i, q.x, q.y, q.z); }
    uv.setX(i, 1 - uv.getX(i)); // seen from inside, not mirrored
  }
  g.computeBoundingSphere();
  const tex = new THREE.CanvasTexture(P.cv); tex.anisotropy = 8; tex.wrapS = THREE.RepeatWrapping;
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace; else if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
  tex.userData.land = true; tex.userData.pano = true;
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false, toneMapped: false, fog: false }));
  m.position.set(cx, H - 0.6, cz); m.renderOrder = -20; m.frustumCulled = false;
  // Never a shadow caster (its ground lies under the room): the room's shadow pass makes casters of meshes that don't receive.
  m.castShadow = false; m.receiveShadow = true;
  Object.assign(m.userData, { noBounds: true, noAO: true, land: 'pano' });
  // The photo's sun, as an angle round the sphere (landSun turns the photo so it lines up with the app's sun).
  if (P.sun) m.userData.panoSun = Math.atan2(Math.sin((1 - P.sun.u) * Math.PI * 2), -Math.cos((1 - P.sun.u) * Math.PI * 2));
  grp.add(m);
  return true;
}
