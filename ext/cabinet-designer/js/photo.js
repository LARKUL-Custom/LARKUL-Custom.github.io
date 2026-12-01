/* ---------- Photo render (0.64.152) ----------
   Ayden 2026-12-01: the live Realistic look only gets so close to a photo, because it has to stay smooth in Walk. A
   photo render works out how light really travels round the room (sun and sky through the windows and open sides,
   every ceiling can and LED strip, light bouncing off the floor, walls and cabinets, true soft shadows and reflections
   in tops, floors and glass) and builds one still picture over a few seconds to a minute.
   It uses a path tracer (vendor/pt/pathtracer.min.js: three-gpu-pathtracer with its own newer copy of three), loaded
   only when a render starts. The room is copied from the 3D view as it is now (same camera, time of day, lights and
   layers) into that engine, in metres. Look only: nothing here changes the job. */
'use strict';
const PHOTO = { busy: false, samples: 300, maxSec: 90 };
let photoLib = null;
function photoLoad() {
  if (!photoLib) photoLib = import(new URL('vendor/pt/pathtracer.min.js', document.baseURI).href).catch(e => { photoLib = null; throw e; });
  return photoLib;
}
// A picture usable as a texture in the other engine: the same image or canvas object (both engines share the page).
function photoImg(t) { const i = t && t.image; return i && (i.width || i.videoWidth) && (i.complete !== false) ? i : null; }

// Copies what the 3D view shows into a scene for the path tracer. Returns { scene, camera, sunUp }.
function photoScene(P, v, o = {}) {
  const IN = 0.0254, root = new P.Group(); root.scale.setScalar(IN);
  const scene = new P.Scene(); scene.add(root);
  const texs = new Map(), mats = new Map(), geos = new Map();
  const tex = t => {
    if (!t) return null; if (texs.has(t)) return texs.get(t);
    const img = photoImg(t); if (!img) { texs.set(t, null); return null; }
    const n = new P.Texture(img); n.needsUpdate = true; n.colorSpace = P.SRGBColorSpace;
    n.wrapS = t.wrapS === THREE.MirroredRepeatWrapping ? P.MirroredRepeatWrapping : t.wrapS === THREE.ClampToEdgeWrapping ? P.ClampToEdgeWrapping : P.RepeatWrapping; n.wrapT = n.wrapS;
    n.repeat.copy(t.repeat); n.offset.copy(t.offset); n.rotation = t.rotation; n.center.copy(t.center); n.flipY = t.flipY;
    texs.set(t, n); return n;
  };
  // Every surface becomes a physically based one. Glows (can trims, lamp shades lit from inside) become real emitters.
  const mat = m => {
    if (mats.has(m)) return mats.get(m);
    let n = null;
    const glow = m.isMeshBasicMaterial && m.toneMapped === false;
    if (m.blending === THREE.AdditiveBlending || (m.isMeshBasicMaterial && m.transparent && m.depthWrite === false)) n = null; // light washes and halos: the real light does that now
    else if (glow) n = new P.MeshStandardMaterial({ color: 0x000000, emissive: m.color.clone().getHex(), emissiveIntensity: 1.2, roughness: 1 });
    else {
      n = new P.MeshStandardMaterial({
        color: m.color ? m.color.getHex() : 0xffffff, map: tex(m.map), roughness: m.roughness ?? 0.8, metalness: m.metalness ?? 0,
        bumpMap: tex(m.bumpMap), bumpScale: m.bumpScale ?? 1, alphaMap: tex(m.alphaMap), alphaTest: m.alphaTest || 0,
        side: m.side === THREE.DoubleSide ? P.DoubleSide : m.side === THREE.BackSide ? P.BackSide : P.FrontSide,
      });
      if (m.isMeshBasicMaterial) n.roughness = 1;
      if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0 && !m.userData.ceil) { n.emissive.setHex(m.emissive.getHex()); n.emissiveIntensity = m.emissiveIntensity ?? 1; if (m.emissiveMap) n.emissiveMap = tex(m.emissiveMap); }
      if (m.transparent && m.opacity < 0.98) {
        // Glass (clear, a little green at the edge) passes light; anything else see-through keeps its opacity.
        if (m.opacity <= 0.4 && (m.roughness ?? 1) <= 0.2) n = new P.MeshPhysicalMaterial({ color: 0xf4faf8, roughness: 0.02, metalness: 0, transmission: 1, ior: 1.5, thickness: 0.004, side: P.DoubleSide });
        else { n.transparent = true; n.opacity = m.opacity; }
      }
    }
    mats.set(m, n); return n;
  };
  const geo = g => {
    if (geos.has(g)) return geos.get(g);
    const n = new P.BufferGeometry();
    for (const [k, a] of Object.entries(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(k)) continue;
      let arr = a.array, size = a.itemSize;
      if (a.isInterleavedBufferAttribute) { arr = new Float32Array(a.count * size); for (let i = 0; i < a.count; i++) for (let c = 0; c < size; c++) arr[i * size + c] = [a.getX, a.getY, a.getZ, a.getW][c].call(a, i); }
      n.setAttribute(k, new P.BufferAttribute(arr, size, a.normalized));
    }
    if (!n.attributes.position) { geos.set(g, null); return null; }
    if (!n.attributes.normal) n.computeVertexNormals();
    if (g.index) n.setIndex(new P.BufferAttribute(g.index.array, 1));
    g.groups.forEach(x => n.addGroup(x.start, x.count, x.materialIndex));
    geos.set(g, n); return n;
  };
  // Walls the camera looks through stay hidden (as in the view); with the camera inside the room every wall and the
  // ceiling stand, so the light only gets in where a real room lets it.
  const inside = o.inside;
  const shown = obj => { for (let x = obj; x; x = x.parent) { if (x === v.scene) return true; if (!x.visible && !(inside && x.userData && x.userData.cut)) return false; } return true; };
  v.scene.updateMatrixWorld(true);
  let n = 0;
  v.scene.traverse(x => {
    if (!x.isMesh || x.isSprite || !shown(x) || !x.geometry) return;
    const ms = [].concat(x.material);
    if (ms.some(m => !m || m.visible === false || m.colorWrite === false || (m.clippingPlanes && m.clippingPlanes.length))) return;
    const g = geo(x.geometry); if (!g) return;
    const nm = ms.map(mat); if (nm.every(m => !m)) return;
    const mesh = new P.Mesh(g, Array.isArray(x.material) ? nm.map(m => m || new P.MeshStandardMaterial({ visible: false })) : nm[0]);
    mesh.matrixAutoUpdate = false; mesh.matrix.fromArray(x.matrixWorld.elements); root.add(mesh); n++;
  });
  // Lights, in physical units (candela for cans and strips at metre distances). The even fill and sky light of the
  // live look are left out: the sky itself and the light bounced round the room do that here.
  const day = Math.max(0, Math.min(1, v.sun.intensity / 2.4)), dir = v.sun.position.clone().sub(v.sun.target.position).normalize();
  if (v.sun.intensity > 0.01) {
    const s = new P.DirectionalLight(v.sun.color.getHex(), 3.2 * v.sun.intensity / 2.4);
    s.position.set(dir.x, dir.y, dir.z); s.target.position.set(0, 0, 0); scene.add(s, s.target);
  }
  const lamp = (x, k) => {
    const p = new P.Vector3().setFromMatrixPosition(x.matrixWorld).multiplyScalar(IN);
    if (x.isSpotLight) {
      const s = new P.SpotLight(x.color.getHex(), k, 0, Math.min(x.angle, 1.2), x.penumbra, 2);
      const t = new P.Vector3().setFromMatrixPosition(x.target.matrixWorld).multiplyScalar(IN);
      s.position.copy(p); s.target.position.copy(t); scene.add(s, s.target);
    } else { const s = new P.PointLight(x.color.getHex(), k, 0, 2); s.position.copy(p); scene.add(s); }
  };
  const darkLamps = typeof WALK === 'object' && WALK.darkOn;
  v.scene.traverse(x => {
    if (!x.isLight || !shown(x) || darkLamps) return;
    const u = x.userData;
    if (u.winSky || u.winBounce || x.isAmbientLight || x.isHemisphereLight || x.isDirectionalLight) return;
    // Cans: each stands for its share of the room's cans (as in the live look), about 650 lumens each.
    if (x.isSpotLight && u.puck) lamp(x, 1.6 * (u.k0 || x.intensity) / (typeof CAN_K === 'object' ? CAN_K.k : 1.8));
    else if (x.isSpotLight || x.isPointLight) lamp(x, 0.9 * Math.min(2, x.intensity || 1));
  });
  // The sky: a soft blue overhead going pale at the horizon by day, deep blue at night. The ground below the horizon
  // is the warm grey of a yard or street.
  const sky = new P.GradientEquirectTexture(64);
  const top = new P.Color(0x6f95c8).lerp(new P.Color(0x0b1020), 1 - day), hz = new P.Color(0xdbe4ee).lerp(new P.Color(0x161a26), 1 - day);
  sky.topColor.copy(top).multiplyScalar(1.1 * Math.max(0.02, day)); sky.bottomColor.copy(new P.Color(0x6d665c)).multiplyScalar(0.35 * Math.max(0.02, day));
  sky.exponent = 2; sky.update();
  scene.environment = sky; scene.environmentIntensity = 1;
  scene.background = sky; scene.backgroundIntensity = 1;
  void hz;
  const c = v.cam, cam = c.isOrthographicCamera ? new P.OrthographicCamera(c.left / c.zoom, c.right / c.zoom, c.top / c.zoom, c.bottom / c.zoom, c.near, c.far * IN + 100) : new P.PerspectiveCamera(c.fov, c.aspect, 0.05, 2000);
  cam.position.copy(c.position).multiplyScalar(IN); cam.quaternion.copy(c.quaternion);
  if (c.isOrthographicCamera) { cam.left *= IN; cam.right *= IN; cam.top *= IN; cam.bottom *= IN; cam.near = -1000; cam.far = 1000; }
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  return { scene, camera: cam, meshes: n, day };
}
// Is the camera inside the room (within its walls and under its ceiling)?
function photoInside(v) {
  const b = new THREE.Box3(); v.root.traverse(o => { if (o.isMesh && o.userData.cut) b.expandByObject(o); });
  const p = v.cam.position; return !b.isEmpty() && !v.cam.isOrthographicCamera && p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z && p.y < b.max.y;
}
// Renders the view to a picture. opts: { width, height, samples, maxSec, onProgress(samples, of) }. Resolves a data URL.
// With opts.P (the loaded engine) the room is copied straight away, before anything waits, so the caller may change
// the view right after (Print does).
async function photoRender(v, opts = {}) {
  const P = opts.P || await photoLoad();
  const W = Math.round(opts.width || 1600), H = Math.round(opts.height || W * (v.host.clientHeight / Math.max(1, v.host.clientWidth)) || 900);
  const cv = opts.canvas || document.createElement('canvas'); cv.width = W; cv.height = H;
  const r = new P.WebGLRenderer({ canvas: cv, antialias: false, preserveDrawingBuffer: true, alpha: false });
  r.setPixelRatio(1); r.setSize(W, H, false);
  r.toneMapping = P.AgXToneMapping; r.toneMappingExposure = 1; r.outputColorSpace = P.SRGBColorSpace;
  const { scene, camera, day } = photoScene(P, v, { inside: photoInside(v) });
  if (camera.isPerspectiveCamera) { camera.aspect = W / H; camera.updateProjectionMatrix(); }
  else { const h = (camera.top - camera.bottom) / 2, cx = (camera.left + camera.right) / 2; camera.left = cx - h * W / H; camera.right = cx + h * W / H; camera.updateProjectionMatrix(); }
  const pt = new P.WebGLPathTracer(r);
  pt.renderToCanvas = true; pt.minSamples = 1; pt.renderDelay = 0; pt.fadeDuration = 0; pt.rasterizeScene = false; pt.dynamicLowRes = false;
  pt.bounces = 6; pt.filterGlossyFactor = 0.5; pt.textureSize.set(1024, 1024); pt.tiles.set(2, 2); pt.multipleImportanceSampling = true;
  pt.setScene(scene, camera);
  const want = opts.samples || PHOTO.samples, t0 = performance.now(), maxMs = (opts.maxSec || PHOTO.maxSec) * 1000;
  let exposed = false;
  try {
    while (pt.samples < want && performance.now() - t0 < maxMs) {
      if (opts.stop && opts.stop()) break;
      pt.renderSample();
      // After a few passes, set the exposure from how bright the picture is (a camera's auto exposure), a little
      // brighter than average so a room reads light and airy.
      if (!exposed && pt.samples >= 6) { exposed = true; r.toneMappingExposure = photoExposure(P, r, pt.target, day); if (PHOTO.debug) console.warn('photo exposure', r.toneMappingExposure, 'day', day); }
      if (opts.onProgress) opts.onProgress(Math.floor(pt.samples), want, performance.now() - t0);
      await new Promise(res => requestAnimationFrame(res));
    }
    pt.renderSample();
    photoFinish(P, r, pt.target, W, H);
    return cv.toDataURL('image/jpeg', 0.92);
  } finally {
    pt.dispose && pt.dispose(); r.dispose(); r.forceContextLoss && r.forceContextLoss();
  }
}
// The finished picture, cleaned: a lone pixel much brighter than everything round it (a "firefly": a rare light path
// that hasn't averaged out yet) takes its neighbours' value, then a light edge-keeping smoothing takes out the last grain.
const PHOTO_FF = `uniform sampler2D map; varying vec2 vUv;
void main() {
  vec2 px = 1.0 / vec2(textureSize(map, 0)); vec4 c = texture2D(map, vUv); float lc = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  float mx = 0.0; vec3 sum = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { if (x == 0 && y == 0) continue; vec4 q = texture2D(map, vUv + vec2(x, y) * px); mx = max(mx, dot(q.rgb, vec3(0.2126, 0.7152, 0.0722))); sum += q.rgb; }
  gl_FragColor = lc > 2.5 * mx + 1e-4 ? vec4(sum / 8.0, c.a) : c;
}`;
function photoFinish(P, r, target, W, H) {
  try {
    const rt = new P.WebGLRenderTarget(W, H, { type: P.HalfFloatType, depthBuffer: false });
    const ff = new P.FullScreenQuad(new P.ShaderMaterial({ uniforms: { map: { value: target.texture } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: PHOTO_FF, toneMapped: false, blending: P.NoBlending }));
    r.setRenderTarget(rt); ff.render(r);
    const dn = new P.FullScreenQuad(new P.DenoiseMaterial({ map: rt.texture, blending: P.NoBlending, premultipliedAlpha: r.getContextAttributes().premultipliedAlpha }));
    dn.material.sigma = 2.2; dn.material.kSigma = 1.5; dn.material.threshold = 0.06 / Math.max(0.05, r.toneMappingExposure);
    r.setRenderTarget(null); dn.render(r);
    ff.dispose(); dn.dispose(); rt.dispose();
  } catch (e) { console.warn('photo clean-up skipped', e); }
}
// A camera's auto exposure: the picture's average brightness (log average) is put at a light mid grey, so a room reads
// light and airy, but never so bright that its brightest few parts (a sunny floor, a white top) burn out to white.
function photoExposure(P, r, target, day) {
  try {
    const w = target.width, h = target.height, step = Math.max(1, Math.floor(Math.sqrt(w * h / 6000)));
    const buf = new Float32Array(w * h * 4); r.readRenderTargetPixels(target, 0, 0, w, h, buf);
    let s = 0; const Ls = [];
    for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) { const i = (y * w + x) * 4, a = buf[i + 3] || 1, L = (0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2]) / a; if (isFinite(L)) { s += Math.log(1e-5 + L); Ls.push(L); } }
    if (!Ls.length) return 1;
    Ls.sort((a, b) => a - b);
    const avg = Math.exp(s / Ls.length), hi = Ls[Math.floor(Ls.length * 0.97)] || avg;
    return Math.max(0.05, Math.min(60, (day > 0.2 ? 0.3 : 0.24) / Math.max(1e-5, avg), 1.6 / Math.max(1e-5, hi)));
  } catch (_) { return 1; }
}

/* ---------- The Photo render button and window ---------- */
function photoOpen() {
  const v = typeof roomViewer !== 'undefined' && roomViewer; if (!v || !v.ok || PHOTO.busy) return;
  if (!v.real) { flash('Photo render works from the Realistic look: turn on Realistic first.'); return; }
  PHOTO.busy = true; PHOTO.stop = false;
  const box = document.createElement('div'); box.className = 'photo-modal';
  box.innerHTML = `<div class="photo-card"><div class="photo-head"><b>Photo render</b><span class="photo-st">Getting the room ready…</span><span class="grow"></span>
    <button class="btn" data-photo="stop">Stop</button><button class="btn" data-photo="save" disabled>Save picture</button><button class="btn" data-photo="close">Close</button></div>
    <div class="photo-pic"><canvas></canvas><img alt="Photo render" hidden></div>
    <div class="photo-bar"><i></i></div></div>`;
  document.body.appendChild(box);
  const st = box.querySelector('.photo-st'), bar = box.querySelector('.photo-bar i'), img = box.querySelector('img'), save = box.querySelector('[data-photo=save]');
  let url = null;
  const close = () => { PHOTO.stop = true; box.remove(); PHOTO.busy = false; };
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-photo]'); if (!b) { if (e.target === box && url) close(); return; }
    if (b.dataset.photo === 'close') close();
    else if (b.dataset.photo === 'stop') { PHOTO.stop = true; b.disabled = true; }
    else if (b.dataset.photo === 'save' && url) photoSave(url);
  });
  // The picture is as wide as the 3D view at twice its size (at most 2000 px), the same shape.
  const k = Math.min(2, 2000 / Math.max(1, v.host.clientWidth)), W = Math.round(v.host.clientWidth * k), H = Math.round(v.host.clientHeight * k);
  const cv = box.querySelector('canvas');
  photoRender(v, { width: W, height: H, canvas: cv, stop: () => PHOTO.stop, onProgress: (n, of, ms) => {
    st.textContent = `Working out the light… ${Math.round(100 * n / of)}% (${Math.round(ms / 1000)} s)`; bar.style.width = (100 * n / of) + '%';
  } }).then(u => {
    url = u; img.src = u; img.hidden = false; cv.hidden = true; st.textContent = 'Done. Save picture puts it in the job’s Renderings folder.'; bar.style.width = '100%';
    save.disabled = false; box.querySelector('[data-photo=stop]').hidden = true;
  }).catch(e => { st.textContent = 'Photo render could not run here: ' + (e && e.message || e); box.querySelector('[data-photo=stop]').hidden = true; })
    .finally(() => { if (!box.isConnected) PHOTO.busy = false; });
}
function photoSave(url) {
  const clean = t => String(t || '').replace(/[^\w -]/g, '').trim();
  const name = `${clean(S.job && S.job.name) || 'job'} ${clean((typeof curRoom === 'function' && curRoom() || {}).name) || 'room'} photo.jpg`;
  if (typeof inHub === 'function' && inHub() && typeof saveToJob === 'function')
    return fetch(url).then(r => r.blob()).then(b => saveToJob(new File([b], name, { type: 'image/jpeg' }), 'render')).then(w => flash('Picture saved to ' + w), e => flash('Could not save: ' + e.message));
  photoDownload(url, name); flash('Picture downloaded');
}
function photoDownload(url, name) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
