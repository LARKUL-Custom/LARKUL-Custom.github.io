/* ---------- Baked shade for the Realistic 3D view (0.64.660) ----------
   Ayden 2026-12-22: "i really do not like when i move the drawing around in realistic it reloads the shading ... it gets
   so blurry", "a false bake idea ... if the light is sitting on the same thing it bakes it after like 4 seconds".
   The soft corner shade of the Realistic look (realAO, real3d.js) is worked out from the picture itself, every frame: the
   whole room drawn once more for its depths and facings, then shaded. That is about a third of each frame, and on a
   phone or tablet the moving-picture check (touchRes3) drops it to half size, then off, then makes the whole picture
   smaller while a finger turns the view: the shade comes and goes and the room goes blurry.
   Now, once nothing in the room has changed for 4 seconds, the shade is baked onto the surfaces: worked out the usual way
   from the view on screen and a few views round it, and kept in a shade picture laid over every part (the same unfolded
   pieces as Walk's baked light, walkbake.js). While baked, a frame lays that picture over the parts and works out no
   shade, so turning the view keeps the same shade at full size, and a phone or tablet never makes the picture smaller.
   - The light stays live: the time of day, lights off, switches and light settings change at once and need no bake.
   - A change to what is in the room (an edit, a door or drawer opening, Layers) goes back to the live shade at once
     and bakes again 4 seconds after the last change.
   - A view held still for 4 seconds that the bake hadn't seen well adds itself to the bake (parts first seen there get
     their shade).
   - Only the 3D view's Realistic look with the perspective camera; Walk keeps its own (walkbake.js).
   - The parts take their baked looks only while a frame is drawn: outside a frame (prints, Photo render, Blender, AR
     and walk files, saved pictures) every part has its own shape and look as before. */
const RB = { want: true, on: false, busy: false, key: '', at: 0, T: null, P: 2048, S_MAX: 2, MAX_PAGES: 4, pages: [], meshes: [], vmeshes: [], views: [], mats: new Map(), src: new WeakMap(), wait: null, vpg: null };
const RB_QUIET = 4000;
// Automated runs (the cabinet guard) don't bake on their own: a bake starts after 4 quiet seconds, which a check run
// would reach at random. window.cdBakeTest = true lets a test bake.
const rbAuto = () => !(typeof navigator === 'object' && navigator.webdriver) || window.cdBakeTest === true;
// Does the bake apply to this view now?
function rbFor(v) {
  return !!(v && v === roomViewer && v.ok && v.real && !v.walk && !v.even && !v.steady && !v.lost && typeof AO === 'object' && AO.on && v.cam && v.cam.isPerspectiveCamera && !ui.hidden3d && typeof bakeOk === 'function' && bakeOk(v));
}
// What the shade is worked out from: the room as built (a rebuild starts with new pieces) and the fronts open. Not the
// light, the camera, the walls the cutaway hides or a piece shown for a moment (a pick outline).
function rbKey(v) {
  const ot = typeof openT === 'object' ? openT : {}, uo = (typeof ui === 'object' && ui.open) || {};
  const op = Object.keys(uo).filter(k => uo[k]).concat(Object.keys(ot).filter(k => ot[k] > 0).map(k => k + '~' + Math.round(ot[k] * 20))).sort().join(',');
  const c0 = v.root.children[0];
  return (c0 ? c0.id : 0) + '|' + op + '|' + (typeof S === 'object' && S ? S.roomId : '') + '|' + JSON.stringify(typeof layers3d === 'function' ? layers3d() : {});
}

/* ---------- Every frame (Viewer3D.draw0) ---------- */
// Before the frame: is this frame baked? (A change since the bake drops it; the 4 s wait starts again.)
function rbPre(v) {
  v.aoBaked = false;
  if (v !== roomViewer) return;
  const ok = rbFor(v);
  if (!ok) { if (RB.on || RB.busy) rbOff(v); rbArm(v); return; }
  const key = rbKey(v);
  if (key !== RB.lastKey) { RB.lastKey = key; RB.changed = performance.now(); }
  if ((RB.on || RB.busy) && RB.key !== key) rbOff(v);
  v.aoBaked = RB.on && RB.ready && !RB.wait;
  rbArm(v);
}
// The parts take their baked shapes and looks for this frame (after the cutaway has hidden its walls). Returns what to
// put back after the frame.
function rbIn(v) {
  if (!v.aoBaked && !RB.compile) return null;
  const sw = [];
  const put = (o, geo, mat) => { const m0 = o.material, g0 = o.geometry; o.geometry = geo; o.material = mat; sw.push([o, g0, m0, mat]); };
  RB.meshes.forEach(b => {
    const o = b.o; if (!o.parent || !o.visible) return;
    const m = o.material; if (o.userData.mat0 && o.userData.mat0 !== m) return;   // a cutaway wall shown as a ghost
    put(o, b.geo, Array.isArray(m) ? m.map(x => rbLook(x, b.page)) : rbLook(m, b.page));
  });
  if (RB.compile) {
    // The baked looks are handed to the card (inside a frame, so the lights are counted as a frame counts them); they
    // go on once it has built them (rbPre waits), the frame itself still drawn live.
    RB.compile = false;
    const r = v.renderer, before = new Set(r.info.programs), objs = sw.map(x => x[0]);
    const px = Object.assign(Object.create(v.scene), { traverse: cb => objs.forEach(cb) });
    const chk = r.debug.checkShaderErrors; r.debug.checkShaderErrors = false;
    try { r.compile(px, v.cam); } catch (e) { console.warn('rb compile', e); } finally { r.debug.checkShaderErrors = chk; }
    RB.wait = { list: r.info.programs.filter(p => !before.has(p)), t0: performance.now() };
    rbOut(sw); return null;
  }
  return sw;
}
function rbOut(sw) {
  if (!sw) return;
  for (let i = sw.length - 1; i >= 0; i--) { const [o, g0, m0, mat] = sw[i]; if (o.material === mat) { o.geometry = g0; o.material = m0; } }
}
// The baked looks are on the card: the bake shows from the next frame.
// 0.64.749 (Ayden's home PC, RTX 5060 Ti, Covered Bridge: the first turn after the bake froze the app 7 s): it waited 6 s at
// most, then the baked looks went on while the card was still building them (11 big looks there, more than 6 s even side
// by side), and their first draw held the whole app until they were built. Waiting costs nothing (the live shade stays
// on screen), so it waits as long as the card keeps finishing looks (the same caps as progReady3: nothing more built for
// 15 s, 90 s in all, only for a card that stops saying).
function rbWaitDone(v) {
  const w = RB.wait; if (!w) return true;
  const r = v.renderer, gl = r.getContext(), ext = typeof progExt3 === 'function' ? progExt3(r) : null, now = performance.now();
  if (ext) {
    const built = w.list.filter(p => !p.program || gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR)).length;
    if (built !== w.n) { w.n = built; w.tn = now; }
    if (built < w.list.length && now - (w.tn || w.t0) < 15000 && now - w.t0 < 90000) { gl.flush(); return false; }
  }
  RB.wait = null; return true;
}

/* ---------- When to bake ---------- */
// Called with every frame: the bake (or one more view of it) runs once nothing has been drawn for 4 s.
function rbArm(v) {
  RB.at = performance.now();
  if (RB.wait) { if (!RB.waitT) RB.waitT = setTimeout(function chk() { RB.waitT = 0; if (!RB.wait) return; if (rbWaitDone(v)) v.requestRender('still'); else RB.waitT = setTimeout(chk, 50); }, 50); }
  clearTimeout(RB.T); RB.T = null;
  if (!RB.want || !rbAuto() || !rbFor(v)) return;
  RB.T = setTimeout(() => rbQuiet(v), RB_QUIET + 50);
}
function rbQuiet(v) {
  RB.T = null;
  if (!rbFor(v) || RB.busy || RB.wait) return;
  if (performance.now() - RB.at < RB_QUIET) { RB.T = setTimeout(() => rbQuiet(v), RB_QUIET - (performance.now() - RB.at) + 50); return; }
  if (typeof loadsBusy === 'function' && loadsBusy()) { RB.T = setTimeout(() => rbQuiet(v), 1000); return; }
  if (typeof document === 'object' && document.hidden) { RB.T = setTimeout(() => rbQuiet(v), 2000); return; }
  if (!RB.on) { if (RB.failKey !== rbKey(v)) rbBake(v); } else if (rbNewView(v)) rbAddViews(v, [rbCamCopy(v.cam)]);
}
// A view still held that the bake has no view near (turned 20° or more, or moved a fifth of the way off).
function rbNewView(v) {
  const c = v.cam, d = new THREE.Vector3(); c.getWorldDirection(d);
  return !RB.views.some(w => w.dir.dot(d) > Math.cos(20 * Math.PI / 180) && w.pos.distanceTo(c.position) < Math.max(12, 0.2 * w.dist));
}
function rbCamCopy(c) { const k = c.clone(); k.updateMatrixWorld(true); k.updateProjectionMatrix(); return k; }
// The view on screen and six round the spot it looks at (turned 35° and 70° either way, from higher, from farther).
function rbViews(v) {
  const c = v.cam, t = v.controls ? v.controls.target.clone() : c.position.clone().add(c.getWorldDirection(new THREE.Vector3()).multiplyScalar(120));
  const off = c.position.clone().sub(t), list = [rbCamCopy(c)];
  const turn = (yaw, up, k) => {
    const o = off.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw * Math.PI / 180);
    const r = o.length(), el = Math.asin(Math.max(-1, Math.min(1, o.y / r))) + up * Math.PI / 180, hz = Math.hypot(o.x, o.z) || 1;
    const p = new THREE.Vector3(o.x / hz * Math.cos(el) * r * k, Math.sin(el) * r * k, o.z / hz * Math.cos(el) * r * k).add(t);
    const q = c.clone(); q.position.copy(p); q.up.set(0, 1, 0); q.lookAt(t); q.updateMatrixWorld(true); q.updateProjectionMatrix(); list.push(q);
  };
  [[-35, 0, 1], [35, 0, 1], [-70, 0, 1], [70, 0, 1], [0, 20, 1], [0, 0, 1.4]].forEach(a => turn(...a));
  return list;
}

/* ---------- Baking ---------- */
const rbFrame = () => new Promise(res => requestAnimationFrame(() => res()));
// Waits until the view has been left alone for a moment (a turn or an edit while baking): the bake never fights a move.
async function rbIdle(v) { for (let i = 0; i < 600; i++) { await rbFrame(); if (performance.now() - RB.at > 400) return true; if (!RB.busy) return false; } return false; }
async function rbBake(v) {
  RB.busy = true; const key = rbKey(v), job = RB.job = {};
  try {
    rbOff(v, true); RB.busy = true; RB.job = job; RB.key = key;
    await rbBuild(v, job);
    if (RB.job !== job || !rbFor(v) || rbKey(v) !== key) { rbOff(v); return; }
    RB.key = key; RB.on = true; RB.views = [];
    await rbAddViews(v, rbViews(v), job, true);
    if (RB.job !== job) return;
    RB.ready = true; RB.compile = true; v.requestRender('still');
  } catch (e) {
    // Stopped (the room changed, Realistic went off): baked again later. Could not be made here (too much, out of card
    // memory): live shade, not tried again until the room changes.
    const why = String(e && e.message || e); rbOff(v); RB.failed = why;
    if (why !== 'stopped') { console.warn('realistic bake', e); RB.failKey = key; }
  }
  finally { if (RB.job === job) RB.busy = false; }
}
// The parts' pieces laid out in shade pictures (pages), with a pile per page that every view adds its shade into.
async function rbBuild(v, job) {
  const cam = v.cam, r = v.renderer, P = RB.P; v.root.updateMatrixWorld(true);
  const takes = []; v.root.traverse(o => { if (o.isMesh && bakeTakes(o, cam) && bakeShown(o)) takes.push(o); });
  const atlas = [], verts = []; let t0 = performance.now();
  for (let i = 0; i < takes.length; i++) {
    const o = takes[i];
    if (bakeUp(o, x => x.hw || x.layer === 'lights')) verts.push({ o });
    else {
      const m = bakeCharts(o); if (m) {
        const nc = m.charts.length, mean = m.charts.reduce((a, c) => a + c.w * c.h, 0) / nc;
        if (nc > 48 && nc > m.T * 0.1 && mean < 4) verts.push(m); else atlas.push(m);
      }
    }
    if (performance.now() - t0 > 8) { if (!await rbIdle(v) || RB.job !== job) throw new Error('stopped'); t0 = performance.now(); }
  }
  const area = atlas.reduce((a, m) => a + m.charts.reduce((b, c) => b + (Math.max(c.w, 3) + 2) * (Math.max(c.h, 3) + 2), 0), 0);
  let s = Math.min(RB.S_MAX, Math.sqrt(0.55 * P * P * RB.MAX_PAGES / Math.max(1, area))), n = null;
  for (let k = 0; k < 30 && n === null; k++) { n = bakePack(atlas, s, P, RB.MAX_PAGES); if (n === null) s *= 0.88; }
  if (n === null) throw new Error('too much to bake');
  const acc = () => new THREE.WebGLRenderTarget(P, P, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
  RB.pages = []; for (let i = 0; i < n; i++) RB.pages.push({ acc: acc() });
  RB.meshes = [];
  atlas.forEach(m => {
    const geo = bakeAtlasGeo(m, s, P, 0), page = geo.userData.bakePage; geo.deleteAttribute('bakeSel');
    RB.meshes.push({ o: m.o, geo, page });
  });
  // Corners (hardware, light fixtures, curved models): one texel each, read back into the parts.
  let nv = 0; verts.forEach(m => { m.base = nv; nv += m.o.geometry.attributes.position.count; });
  RB.vmeshes = verts; RB.nv = nv;
  if (nv) {
    const VW = 2048, VH = Math.max(1, Math.ceil(nv / VW)); RB.VW = VW; RB.VH = VH; RB.whU = { value: new THREE.Vector2(VW, VH) };
    RB.vpg = { acc: new THREE.WebGLRenderTarget(VW, VH, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false }) };
    const P3 = new Float32Array(nv * 3), N3 = new Float32Array(nv * 3), XY = new Float32Array(nv * 2), v3 = new THREE.Vector3(), nm = new THREE.Matrix3();
    let at = 0;
    verts.forEach(m => {
      const g = m.o.geometry, pa = g.attributes.position, na = g.attributes.normal, c = pa.count, M = m.o.matrixWorld; nm.getNormalMatrix(M);
      const flip = bakeMatsOf(m.o)[0].side === THREE.BackSide ? -1 : 1;
      for (let i = 0; i < c; i++, at++) {
        v3.fromBufferAttribute(pa, i).applyMatrix4(M); P3[at * 3] = v3.x; P3[at * 3 + 1] = v3.y; P3[at * 3 + 2] = v3.z;
        if (na) v3.fromBufferAttribute(na, i).applyMatrix3(nm).normalize().multiplyScalar(flip); else v3.set(0, 0, 0);
        N3[at * 3] = v3.x; N3[at * 3 + 1] = v3.y; N3[at * 3 + 2] = v3.z;
        const k = m.base + i; XY[at * 2] = k % VW; XY[at * 2 + 1] = Math.floor(k / VW);
      }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P3, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N3, 3)); g.setAttribute('bakeXY', new THREE.BufferAttribute(XY, 2));
    g.computeBoundingSphere(); RB.vpg.geo = g;
    // Each part's own copy of its shape with its corners' shade (filled in by every view).
    verts.forEach(m => {
      const g0 = m.o.geometry, out = new THREE.BufferGeometry();
      Object.keys(g0.attributes).forEach(k => out.setAttribute(k, g0.attributes[k]));
      if (g0.index) out.setIndex(g0.index); (g0.groups || []).forEach(gr => out.addGroup(gr.start, gr.count, gr.materialIndex));
      const a = new THREE.BufferAttribute(new Float32Array(g0.attributes.position.count).fill(1), 1); out.setAttribute('rbAO', a); m.ao = a;
      out.boundingSphere = g0.boundingSphere; out.boundingBox = g0.boundingBox;
      RB.meshes.push({ o: m.o, geo: out, page: 'v' });
    });
  }
  // Every texel a piece covers (alpha 1), before any view.
  const cov = bakeRaw('precision highp float;\nattribute vec3 position;\nattribute vec2 uv2;\nvoid main(){ gl_Position = vec4( uv2 * 2.0 - 1.0, 0.0, 1.0 ); }', 'void main(){ gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 ); }');
  const sc = new THREE.Scene(), bcam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  const keep = rbKeepR(r);
  try {
    r.autoClear = false;
    RB.pages.forEach((pg, i) => {
      r.setRenderTarget(pg.acc); r.setClearColor(0x000000, 0); r.clear(true, false, false);
      RB.meshes.forEach(b => { if (b.page !== i) return; const p = new THREE.Mesh(b.geo, cov); p.matrixAutoUpdate = false; p.frustumCulled = false; sc.add(p); });
      r.render(sc, bcam); sc.clear();
    });
    if (RB.vpg) { r.setRenderTarget(RB.vpg.acc); r.setClearColor(0x000000, 0); r.clear(true, false, false); }
  } finally { rbPutR(r, keep); cov.dispose(); }
  RB.stat = { parts: RB.meshes.length, corners: verts.length, pages: n, s: Math.round(s * 100) / 100 };
}
function rbKeepR(r) { return { rt: r.getRenderTarget(), ac: r.autoClear, cc: r.getClearColor(new THREE.Color()), ca: r.getClearAlpha(), cl: r.localClippingEnabled }; }
function rbPutR(r, k) { r.setRenderTarget(k.rt); r.autoClear = k.ac; r.setClearColor(k.cc, k.ca); r.localClippingEnabled = k.cl; }

// Adds the shade of each view into the piles, then makes the shade pictures again from them.
const RB_PV = 'precision highp float;\nattribute vec3 position;\nattribute vec3 normal;\nattribute vec2 uv2;\nuniform mat4 modelMatrix;\nvarying vec3 vW;\nvarying vec3 vN;\nvoid main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; vN = mat3( modelMatrix ) * normal; gl_Position = vec4( uv2 * 2.0 - 1.0, 0.0, 1.0 ); }';
const RB_PP = 'precision highp float;\nattribute vec3 position;\nattribute vec3 normal;\nattribute vec2 bakeXY;\nuniform vec2 wh;\nvarying vec3 vW;\nvarying vec3 vN;\nvoid main(){ vW = position; vN = normal; gl_Position = vec4( ( bakeXY + 0.5 ) / wh * 2.0 - 1.0, 0.0, 1.0 ); gl_PointSize = 1.0; }';
// A texel takes the shade of the pixel it shows at, when it is what the view sees there (same depth) and faces it.
// Weighted by how square on it is seen, less near the picture's edges (the shade there has fewer samples).
const RB_PF = `uniform sampler2D tAO; uniform sampler2D tDepth; uniform mat4 vp; uniform mat4 view; uniform mat4 invProj; uniform vec3 eye;
varying vec3 vW; varying vec3 vN;
float lin(vec2 uv) { float d = texture2D(tDepth, uv).x; vec4 p = invProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return -p.z / p.w; }
void main() {
  vec4 c = vp * vec4(vW, 1.0); if (c.w <= 0.0) discard;
  vec2 nd = c.xy / c.w; if (abs(nd.x) > 0.995 || abs(nd.y) > 0.995) discard;
  vec2 uv = nd * 0.5 + 0.5;
  float z = -(view * vec4(vW, 1.0)).z, zs = lin(uv);
  if (abs(z - zs) > 0.15 + 0.004 * z) discard;
  float f = dot(vN, vN) > 0.0 ? dot(normalize(vN), normalize(eye - vW)) : 1.0; if (f <= 0.03) discard;
  vec2 e = 1.0 - smoothstep(0.8, 0.995, abs(nd));
  float w = sqrt(f) * e.x * e.y;
  gl_FragColor = vec4(texture2D(tAO, uv).x * w, w, 0.0, 0.0);
}`;
async function rbAddViews(v, cams, job, first) {
  RB.busy = true; job = job || (RB.job = RB.job || {});
  const r = v.renderer, sz = r.getDrawingBufferSize(new THREE.Vector2()), k = sz.x * sz.y > 5e6 ? 2 : 1, w = Math.max(1, Math.round(sz.x / k)), h = Math.max(1, Math.round(sz.y / k));
  const uni = () => ({ tAO: { value: null }, tDepth: { value: null }, vp: { value: new THREE.Matrix4() }, view: { value: new THREE.Matrix4() }, invProj: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() } });
  const add = m => Object.assign(m, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const tri = add(bakeRaw(RB_PV, RB_PF, uni())), pts = add(bakeRaw(RB_PP, RB_PF, Object.assign(uni(), { wh: RB.whU || { value: new THREE.Vector2(1, 1) } })));
  const scs = RB.pages.map((pg, i) => { const s = new THREE.Scene(); RB.meshes.forEach(b => { if (b.page !== i) return; const p = new THREE.Mesh(b.geo, tri); p.matrixAutoUpdate = false; p.matrix.copy(b.o.matrixWorld); p.matrixWorld.copy(b.o.matrixWorld); p.frustumCulled = false; s.add(p); }); return s; });
  const vsc = new THREE.Scene(); if (RB.vpg) { const p = new THREE.Points(RB.vpg.geo, pts); p.frustumCulled = false; vsc.add(p); }
  const bcam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1), live = v.cam;
  try {
    for (const c of cams) {
      if (!await rbIdle(v)) return;
      if (RB.job !== job || !RB.on || !rbFor(v)) return;
      if (rbKey(v) !== RB.key) { rbOff(v); return; }
      // The walls the cutaway hides for that view.
      const keep = rbKeepR(r);
      try {
        v.cam = c; if (v.beforeDraw) v.beforeDraw(); if (typeof seeRooms3 === 'function') seeRooms3(v);
        aoRun(v, c, w, h, true);
      } finally { v.cam = live; if (v.beforeDraw) v.beforeDraw(); if (typeof seeRooms3 === 'function') seeRooms3(v); }
      const S = v.aoS, vp = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      [tri, pts].forEach(m => { const u = m.uniforms; u.tAO.value = S.ft.texture; u.tDepth.value = S.nt.depthTexture; u.vp.value.copy(vp); u.view.value.copy(c.matrixWorldInverse); u.invProj.value.copy(c.projectionMatrixInverse); u.eye.value.setFromMatrixPosition(c.matrixWorld); });
      try {
        r.autoClear = false;
        RB.pages.forEach((pg, i) => { r.setRenderTarget(pg.acc); r.render(scs[i], bcam); });
        if (RB.vpg) { r.setRenderTarget(RB.vpg.acc); r.render(vsc, bcam); }
      } finally { rbPutR(r, keep); }
      const d = new THREE.Vector3(); c.getWorldDirection(d);
      RB.views.push({ pos: c.position.clone(), dir: d, dist: v.controls ? c.position.distanceTo(v.controls.target) : 120 });
      if (!first) await rbFrame();
    }
    rbResolve(v);
    if (!first) v.requestRender('still');
  } finally { tri.dispose(); pts.dispose(); if (RB.job === job) RB.busy = false; }
}
// The corners' shade from their pile, read back into the parts. (The pieces' shade is read from the piles themselves: a
// texel's shade is its weighted mean, so the light picture filter mixing in the empty padding round a piece takes nothing
// from it, and a texel no view has seen well has none.)
function rbResolve(v) {
  if (!RB.vpg) return;
  const r = v.renderer, keep = rbKeepR(r);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene(), bcam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1); quad.frustumCulled = false; sc.add(quad);
  const fl = new THREE.WebGLRenderTarget(RB.VW, RB.VH, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false });
  const cp = bakeRaw(BAKE_QV, 'uniform sampler2D t; varying vec2 vUv;\nvoid main(){ gl_FragColor = texture2D( t, vUv ); }', { t: { value: RB.vpg.acc.texture } });
  try {
    r.autoClear = true; quad.material = cp; r.setRenderTarget(fl); r.render(sc, bcam);
    const buf = new Float32Array(RB.VW * RB.VH * 4); r.readRenderTargetPixels(fl, 0, 0, RB.VW, RB.VH, buf);
    RB.vmeshes.forEach(m => {
      const a = m.ao.array;
      for (let i = 0; i < a.length; i++) { const j = (m.base + i) * 4, wt = buf[j + 1], s0 = wt > 1e-4 ? buf[j] / wt : 1; a[i] = 1 + (s0 - 1) * Math.min(1, wt * 3); }
      m.ao.needsUpdate = true;
    });
  } finally { rbPutR(r, keep); fl.dispose(); cp.dispose(); quad.geometry.dispose(); }
}

/* ---------- The parts' baked looks ---------- */
// The same look with the shade picture laid over it (multiplied in at the very end, as the live shade is multiplied over
// the finished picture), made once per look and page.
function rbLook(m, page) {
  if (!m) return m;
  const key = m.uuid + '|' + page; let k = RB.mats.get(key);
  if (k && k.userData.rbV !== m.version) { RB.src.delete(k); k.dispose(); k = null; }
  if (!k) {
    k = m.clone(); k.clippingPlanes = m.clippingPlanes; k.userData.rbV = m.version;
    const ob = m.onBeforeCompile, key0 = m.hasOwnProperty('customProgramCacheKey') ? m.customProgramCacheKey : null, vx = page === 'v';
    const tex = vx ? null : RB.pages[page].acc.texture;
    k.onBeforeCompile = (sh, r) => {
      if (ob && ob !== THREE.Material.prototype.onBeforeCompile) ob.call(k, sh, r);
      if (vx) {
        sh.vertexShader = 'attribute float rbAO;\nvarying float vRbAO;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRbAO = rbAO;');
        sh.fragmentShader = 'varying float vRbAO;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb *= vRbAO;');
      } else {
        sh.uniforms.rbMap = { value: tex };
        sh.vertexShader = '#ifndef USE_UV2\nattribute vec2 uv2;\n#endif\nvarying vec2 vRbUv;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRbUv = uv2;');
        sh.fragmentShader = 'uniform sampler2D rbMap;\nvarying vec2 vRbUv;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n{ vec2 rbS = texture2D( rbMap, vRbUv ).xy; gl_FragColor.rgb *= rbS.y > 1e-4 ? mix( 1.0, rbS.x / rbS.y, clamp( rbS.y * 3.0, 0.0, 1.0 ) ) : 1.0; }');
      }
    };
    k.customProgramCacheKey = () => (vx ? 'rbV' : 'rbA') + (key0 ? key0.call(m) : '');
    RB.mats.set(key, k); RB.src.set(k, m);
  }
  return k;
}

/* ---------- Off ---------- */
// Live shade again: the bake let go (keepJob: only clearing before a new bake).
function rbOff(v, keepJob) {
  if (!keepJob) RB.job = null;
  RB.busy = false; RB.on = false; RB.ready = false; RB.key = ''; RB.compile = false; RB.wait = null; RB.views = [];
  RB.meshes.forEach(b => b.geo.dispose());
  RB.meshes = []; RB.vmeshes = [];
  RB.mats.forEach(k => k.dispose()); RB.mats.clear();
  RB.pages.forEach(p => p.acc.dispose()); RB.pages = [];
  if (RB.vpg) { RB.vpg.acc.dispose(); RB.vpg.geo.dispose(); RB.vpg = null; }
  if (v) v.aoBaked = false;
}
