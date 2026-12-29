/* ---------- Realistic look: corner shading (ambient occlusion) ----------
   After the picture is drawn, the room is drawn once more at half size as plain normals and depth. A small shader
   darkens every spot that has things close around it (inside corners, under wall cabinets, the toe kick, between
   doors), and that shade is laid over the picture. Look only: nothing here touches what is built or cut. */
'use strict';
const AO = { on: true };
// A phone or tablet (a finger is the pointer).
const aoCoarse = () => { try { return matchMedia('(pointer: coarse)').matches; } catch (_) { return false; } };
/* ---------- Phones and tablets: the same look, fewer pixels (0.64.639) ----------
   Ayden 2026-12-21 (iPad): "it runs slow on the ipad, especially realistic", "it looks not as good as well, the lighting
   is rough". An iPad's screen has two pixels for every one of a PC screen's each way, so its Realistic 3D drew about
   2.3x the pixels Ayden's PC draws for the same view, every one with every light, on a smaller graphics chip. To keep up,
   phones and tablets were given a cheaper look: the corner shade worked out at half size with fewer samples (blocky,
   dotted along edges and inside corners) and no shadows from the cans (counters under the uppers lit, bright spots on
   the tops). Now they get the PC's look, shade and shadows, drawn within a pixel budget instead: at most REAL_TOUCH.px
   picture pixels (about what a PC's 3D view draws), which on an iPad is still sharper than a PC screen's one pixel
   each. And while a finger turns the view, the same moving-picture check as Walk (moveQ3, walk3d.js) steps the shade and
   then the size down only if frames are really slow; the moment the finger stops, the full picture is drawn. */
const REAL_TOUCH = { px: 1.2e6, low: 5 };
// 0.64.668: Light 3D mode (lite3d.js) gives any computer the same budget and moving-picture steps.
const touchy3 = v => aoCoarse() || (typeof liteFor3 === 'function' && liteFor3(v));
// The 3D view's pixel ratio: the screen's (at most 2) on a computer or in the plain look; within the budget on a touch
// screen in Realistic (never under one picture pixel per screen point).
function touchPR3(v, w, h) {
  const W = v.win ? v.win() : window, d = Math.min(2, W.devicePixelRatio || 1);
  if (!v.real || !touchy3(v) || !w || !h) return d;
  return Math.max(Math.min(1, d), Math.min(d, Math.sqrt(REAL_TOUCH.px / (w * h))));
}
// A camera-only frame on a touch screen: note the time and draw once more when the turning stops (full quality then).
function touchMove3(v) {
  if (!v.real || !touchy3(v)) return;
  v.touchAt = performance.now(); clearTimeout(v.touchT); v.touchT = setTimeout(() => { v.touchT = 0; v.requestRender('still'); }, 280);  // 'still': a camera-only frame that isn't a move
}
// Before each frame: full quality standing still; while turning, the step moveQ3 picks (shade half/off, then smaller).
function touchRes3(v) {
  // 0.64.668: a picture (a direct draw, v.pic) keeps the size it was given.
  if (v.pic) return;
  if (!v.real || !touchy3(v) || typeof moveQ3 !== 'function') { if (v.touchQ) { v.touchQ = null; v.aoMove = ''; } return; }
  const now = performance.now(), moving = now - (v.touchAt || 0) < 250, q = v.touchQ || (v.touchQ = {});
  // 0.64.660 (Ayden 2026-12-22: "it gets so blurry"): with the shade baked (realbake.js) a turn keeps the full picture.
  if (v.aoBaked) { q.lv = 0; q.chk = null; }
  let lv = moveQ3(q, moving, now, v.aoBaked ? 0 : REAL_TOUCH.low);
  // 0.64.668: Light 3D mode works the live shade out at half size from the first moment of a turn (a computer that
  // slow draws a frame too seldom for the check to step down in time); baked, the full shade stays.
  if (moving && !v.aoBaked && typeof liteFor3 === 'function' && liteFor3(v)) lv = Math.max(lv, 1);
  v.aoMove = moving ? moveAO3(lv) : '';
  const w = v.host.clientWidth, h = v.host.clientHeight; if (!w || !h) return;
  const pr = touchPR3(v, w, h) * MOVE_Q[lv].s;
  if (Math.abs(v.renderer.getPixelRatio() - pr) > 0.001) { v.renderer.setPixelRatio(pr); v.renderer.setSize(w, h, false); }
}
const AO_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// Shade from depth and normals: spiral samples within `radius` inches around each point (the SAO way).
const AO_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDepth; uniform sampler2D tNormal;
uniform mat4 invProj; uniform mat4 proj; uniform vec2 size; uniform float radius; uniform float strength; uniform float radius2; uniform float strength2;
#define SAMPLES __N__
#define SAMPLES2 __N2__
vec3 viewPos(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  vec4 p = invProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
void main() {
  float d = texture2D(tDepth, vUv).x;
  if (d >= 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec3 P = viewPos(vUv);
  vec3 N = normalize(texture2D(tNormal, vUv).xyz * 2.0 - 1.0);
  // How many pixels the radius covers at this depth.
  vec4 e = proj * vec4(P + vec3(radius, 0.0, 0.0), 1.0); vec4 c = proj * vec4(P, 1.0);
  float rpx = clamp(abs(e.x / e.w - c.x / c.w) * 0.5 * size.x, 3.0, 90.0);
  // Every pixel uses the same spiral (no random turn), so flat faces come out clean, not grainy.
  // 0.64.354 (Ayden 2026-12-11, Argil island legs: "one piece on the old legs is wrong textured and always lit up", "still
  // bright"): the spiral is the same for every pixel, so near the edge of the picture a given sample falls off it at one
  // exact distance from the edge. Off-picture samples used to count as open air, so the shade stepped lighter in sharp
  // lines parallel to the picture's edge (a bright top band on legs and island backs under the top, never moving with
  // the lights). The shade is now the average of the samples that land on the picture.
  float a0 = 0.0, occ = 0.0, nIn = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    float t = (float(i) + 0.5) / float(SAMPLES);
    float ang = a0 + float(i) * 2.39996;
    // Snapped to a pixel centre, so the depth read belongs to the exact spot the position is worked out for.
    vec2 uv = (floor((vUv * size) + vec2(cos(ang), sin(ang)) * max(t * rpx, 1.5)) + 0.5) / size;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
    nIn += 1.0;
    vec3 v = viewPos(uv) - P;
    float vv = dot(v, v), vn = dot(v, N);
    // Closer and more in front of the surface shades more; far things fade out so edges don't halo.
    float f = max(1.0 - vv / (radius * radius), 0.0);
    occ += f * max(vn / sqrt(vv + 0.01) - 0.08, 0.0);
  }
  occ = clamp(occ * 2.0 * strength / max(nIn, 1.0), 0.0, 1.0);
  // 0.64.131: a second, wide and soft shade (about a foot and a half round): room corners, the wall under the uppers,
  // the floor along the toe kicks and the ceiling along the walls get the gentle darkening light bounced round a real
  // room has. The tight shade above keeps the crisp door and gap lines.
  if (radius2 > 0.0) {
    vec4 e2 = proj * vec4(P + vec3(radius2, 0.0, 0.0), 1.0);
    float rp2 = clamp(abs(e2.x / e2.w - c.x / c.w) * 0.5 * size.x, 4.0, 220.0), occ2 = 0.0, nIn2 = 0.0;
    // 0.64.354: the wide shade reaches up to 220 px, so with one spiral for every pixel each sample crossed a nearby
    // edge (a countertop's underside, the edge of the picture) at the same distance for a whole row of pixels: the shade
    // stepped in hard straight lines ("always lit up" bands on legs and island backs under a top). The wide spiral is now
    // turned per pixel in a 4 x 4 pattern that the blur passes even out, so those steps become a smooth fade.
    vec2 q = mod(floor(vUv * size), 4.0);
    float turn2 = 1.1 + 6.2832 * (mod(q.x * 4.0 + q.y * 7.0, 16.0) / 16.0);
    for (int i = 0; i < SAMPLES2; i++) {
      float t = (float(i) + 0.5) / float(SAMPLES2), ang = turn2 + float(i) * 2.39996;
      vec2 uv = (floor((vUv * size) + vec2(cos(ang), sin(ang)) * max(t * rp2, 2.0)) + 0.5) / size;
      if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
      nIn2 += 1.0;
      vec3 v = viewPos(uv) - P;
      float vv = dot(v, v), vn = dot(v, N);
      occ2 += max(1.0 - vv / (radius2 * radius2), 0.0) * max(vn / sqrt(vv + 0.01) - 0.15, 0.0);
    }
    occ2 = clamp(occ2 * 2.0 * strength2 / max(nIn2, 1.0), 0.0, 1.0);
    occ = 1.0 - (1.0 - occ) * (1.0 - occ2);
  }
  gl_FragColor = vec4(vec3(1.0 - occ), 1.0);
}`;
// Smooths the shade in two passes (across, then up and down), 5 taps each so door details stay crisp; taps on a surface at another depth are skipped so the shade stays sharp at edges. The second pass
// multiplies it over the picture.
const AO_BLUR = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tAO; uniform sampler2D tDepth; uniform sampler2D tNormal; uniform vec2 dir; uniform mat4 invProj;
float lin(vec2 uv) { float d = texture2D(tDepth, uv).x; vec4 p = invProj * vec4(0.0, 0.0, d * 2.0 - 1.0, 1.0); return -p.z / p.w; }
void main() {
  float z0 = lin(vUv), tol = 0.12 + 0.002 * z0, sum = 0.0, wsum = 0.0, dsum = 0.0, dw = 0.0;
  vec3 n0 = texture2D(tNormal, vUv).xyz * 2.0 - 1.0;
  // A one or two pixel wide crack (a door gap seen from afar) gets no shade of its own: depth catches it only here and
  // there, which would draw it as a dashed line.
  float zl = min(lin(vUv - dir), lin(vUv - 2.0 * dir)), zr = min(lin(vUv + dir), lin(vUv + 2.0 * dir));
  if (zl < z0 - tol && zr < z0 - tol) { gl_FragColor = vec4(1.0); return; }
  for (int i = -2; i <= 2; i++) {
    vec2 uv = vUv + float(i) * dir;
    // Only taps on the same face count: same depth and facing the same way (eased edges don't smear onto faces).
    float a = texture2D(tAO, uv).x, wd = abs(lin(uv) - z0) < tol ? 1.0 : 0.02, w = wd * (dot(texture2D(tNormal, uv).xyz * 2.0 - 1.0, n0) > 0.9 ? 1.0 : 0.02);
    sum += a * w; wsum += w; dsum += a * wd; dw += wd;
  }
  // A pixel with hardly any neighbours on its face (an eased edge seen from afar) takes the plain depth blur instead,
  // so thin edges don't come out as dotted lines.
  gl_FragColor = vec4(vec3(wsum > 1.5 ? sum / wsum : dsum / dw), 1.0);
}`;
function aoSetup(v) {
  if (v.aoS) return v.aoS;
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = m => { const s = new THREE.Scene(), me = new THREE.Mesh(tri, m); me.frustumCulled = false; s.add(me); return s; };
  const shade = new THREE.ShaderMaterial({
    vertexShader: AO_VERT, fragmentShader: AO_FRAG.replace('__N__', '16').replace('__N2__', '12'), depthTest: false, depthWrite: false,
    uniforms: { tDepth: { value: null }, tNormal: { value: null }, invProj: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, size: { value: new THREE.Vector2() }, radius: { value: 2.5 }, strength: { value: 1.3 }, radius2: { value: 18 }, strength2: { value: 0.7 } },
  });
  const blur = () => new THREE.ShaderMaterial({
    vertexShader: AO_VERT, fragmentShader: AO_BLUR, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
    uniforms: { tAO: { value: null }, tDepth: { value: null }, tNormal: { value: null }, dir: { value: new THREE.Vector2() }, invProj: { value: new THREE.Matrix4() } },
  });
  const blurX = blur(), mix = blur();
  // dst = dst * src: the shade only ever darkens the picture.
  Object.assign(mix, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor });
  // 0.64.1: one normal picture material per face side. Built-in SketchUp models (fridges, ranges...) are drawn
  // two-sided because many of their faces are wound inward; a one-sided normal pass dropped those faces, so the shade
  // came from the parts inside the appliance and its door looked see-through (Ayden 2026-11-26, Johnson fridge).
  const normal = [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide].map(side => new THREE.MeshNormalMaterial({ side }));
  return (v.aoS = { cam, shade, blurX, mix, normal, shadeScene: quad(shade), blurScene: quad(blurX), mixScene: quad(mix), w: 0, h: 0 });
}
// The normal picture material for a piece: one per face side, and for a piece cut by clipping planes a copy carrying
// the same planes (shared array, so planes moved every frame, as See through rooms do, cut it the same way).
const AO_CLIP = new WeakMap();
function aoNormalOf(S, m) {
  const i = m.side === THREE.DoubleSide ? 2 : m.side === THREE.BackSide ? 1 : 0, pl = m.clippingPlanes;
  if (!pl || !pl.length) return S.normal[i];
  let c = AO_CLIP.get(pl); if (!c) AO_CLIP.set(pl, c = {});
  const k = i + (m.clipIntersection ? 'i' : 'u') + (m.polygonOffset ? m.polygonOffsetFactor + ',' + m.polygonOffsetUnits : '');
  return c[k] || (c[k] = new THREE.MeshNormalMaterial({ side: S.normal[i].side, clippingPlanes: pl, clipIntersection: !!m.clipIntersection, polygonOffset: !!m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor || 0, polygonOffsetUnits: m.polygonOffsetUnits || 0 }));
}
function aoTargets(S, w, h) {
  if (S.w === w && S.h === h) return;
  // 0.64.6: Walk switches between full and half size as you move and stop; both sets are kept (no new buffers each time).
  S.sets = S.sets || {}; const key = w + 'x' + h, old = S.sets[key];
  if (old) { Object.assign(S, old); return; }
  const keys = Object.keys(S.sets);
  if (keys.length >= 2) { const o = S.sets[keys[0]]; o.nt.depthTexture.dispose(); o.nt.dispose(); o.at.dispose(); o.bt.dispose(); delete S.sets[keys[0]]; }
  const dt = new THREE.DepthTexture(w, h); dt.type = THREE.FloatType;
  S.nt = new THREE.WebGLRenderTarget(w, h, { depthTexture: dt, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  S.at = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  S.bt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  S.w = w; S.h = h; S.sets[key] = { nt: S.nt, at: S.at, bt: S.bt, w, h };
}
// 0.64.741 (Ayden 2026-12-29: "adjust what loads in what priority and in steps"): the shade's own looks (the parts'
// normal pictures, the shade and its two smoothing passes) are handed to the card ahead, right after the looks on screen
// (preload.js progNext3), the same way and with the same settings aoRun draws them, so the first Realistic frame has
// nothing of its own to build on the spot (Covered Bridge: 5 looks). Again only when the lights change. The programs
// being built, or null.
function aoPrep3(v) {
  if (!v.real || v.even || !AO.on || v.walk || !v.scene || !v.cam) return null;
  const r = v.renderer, key = [v.rig && v.rig.key, r.shadowMap.enabled, r.outputEncoding].join('|');
  if (v.aoPrepKey === key) return null;
  v.aoPrepKey = key;
  const S = aoSetup(v), sz = r.getDrawingBufferSize(new THREE.Vector2());
  const k = sz.x * sz.y > 5e6 ? 2 : 1; aoTargets(S, Math.max(1, Math.round(sz.x / k)), Math.max(1, Math.round(sz.y / k)));
  // One part for each normal look aoRun draws (face side and what the part's shape carries), not the cut ones (three.js
  // can't build those ahead, preload.js progPrep3).
  const pick = new Map();
  v.scene.traverse(o => {
    if (!o.isMesh || !o.visible || !o.layers.test(v.cam.layers) || o.userData.noAO) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.transparent || m.depthWrite === false || m.colorWrite === false || m.visible === false || (m.clippingPlanes && m.clippingPlanes.length)) return;
    const g = o.geometry, a = (g && g.attributes) || {}, n = aoNormalOf(S, m);
    const f = n.id + '|' + o.type + (o.receiveShadow ? 1 : 0) + (a.color ? 1 : 0) + (a.tangent ? 1 : 0) + (a.uv2 ? 1 : 0) + (o.isInstancedMesh ? 1 : 0);
    if (!pick.has(f)) pick.set(f, [o, n]);
  });
  const before = new Set(r.info.programs), keep = { tm: r.toneMapping, rt: r.getRenderTarget(), chk: r.debug.checkShaderErrors };
  const px = Object.assign(Object.create(v.scene), { background: null, overrideMaterial: null });
  try {
    r.debug.checkShaderErrors = false; r.toneMapping = THREE.NoToneMapping;
    px.traverse = cb => pick.forEach(([o, n]) => { const m0 = o.material; o.material = n; try { cb(o); } finally { o.material = m0; } });
    r.setRenderTarget(S.nt); r.compile(px, v.cam);
    r.setRenderTarget(S.at); r.compile(S.shadeScene, S.cam);
    r.setRenderTarget(S.bt); r.compile(S.blurScene, S.cam);
    r.setRenderTarget(null); r.compile(S.mixScene, S.cam);
  } catch (e) { console.warn('aoPrep3', e); }
  finally { r.toneMapping = keep.tm; r.setRenderTarget(keep.rt); r.debug.checkShaderErrors = keep.chk; }
  return r.info.programs.filter(p => !before.has(p));
}
// Called by Viewer3D.draw() right after the picture is drawn, only in the realistic look.
function realAO(v) {
  if (v.even) return; // even light, no shade (realStudio)
  if (!AO.on) return;
  const r = v.renderer, S = aoSetup(v), sz = r.getDrawingBufferSize(new THREE.Vector2());
  // Full size; half size on very big pictures. 0.64.639: phones and tablets too (their picture is within REAL_TOUCH.px).
  // Half size there drew the shade in blocks a quarter the picture's pixels, dotted along edges ("the lighting is rough").
  // 0.64.6 (Ayden 2026-11-26: "the walk is really really framy now"): while walking or looking round, the shade is
  // worked out at half size too (it is soft, so it looks the same in motion); the moment you stop, Walk draws one frame
  // at full size again (walkCam).
  // 0.64.426: the moving-picture check (moveQ3, walk3d.js) says how: 'half' while moving, 'off' when the computer can't
  // keep up with it on (Walk and the walk file alike).
  if (v.aoMove === 'off') return;
  // 0.64.660: the shade is baked on the surfaces (realbake.js): this frame already has it.
  if (v.aoBaked) return;
  const walking = v.aoMove === 'half';
  const k = walking || sz.x * sz.y > 5e6 ? 2 : 1, w = Math.max(1, Math.round(sz.x / k)), h = Math.max(1, Math.round(sz.y / k));
  aoRun(v, v.cam, w, h, false);
}
// The shade for camera cam at w x h: multiplied over the picture on screen (toTex false), or kept in S.ft (realbake.js
// bakes it onto the surfaces from there).
function aoRun(v, cam, w, h, toTex) {
  const r = v.renderer, S = aoSetup(v);
  aoTargets(S, w, h);
  // Only solid things shade: glass, glows, light washes, labels and lines stay out of the shade picture.
  // Each solid draws its normals with its own face side (two-sided models stay solid in the shade picture).
  const hide = [], swap = [];
  v.scene.traverse(o => {
    if (!o.visible) return;
    // 0.64.454: a piece the camera doesn't draw (a joined piece's originals, walkBatch) stays as it is.
    if (!o.isLight && !o.layers.test(cam.layers)) return;
    if (o.isSprite || o.isLine || o.isLineSegments || o.isPoints || o.isLight) { if (!o.isLight) { hide.push(o); o.visible = false; } return; }
    if (o.isMesh) {
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      // 0.64.405 (Ayden 2026-12-14: "you can see background fence through everything"): a piece cut by clipping planes
      // (a joined room cut where it reaches into the open one, a room seen through a doorway) draws into the shade
      // picture with the same cut. It used to stay out, so the shade picture saw past it to whatever stood behind (the
      // yard fence, the next room) and laid those outlines over it like mist.
      if (!m || o.userData.noAO || m.transparent || m.depthWrite === false || m.colorWrite === false || m.visible === false) { hide.push(o); o.visible = false; }
      else { swap.push([o, o.material]); o.material = aoNormalOf(S, m); }
    }
  });
  const keep = { bg: v.scene.background, ov: v.scene.overrideMaterial, tm: r.toneMapping, sh: r.shadowMap.autoUpdate, ac: r.autoClear, cc: r.getClearColor(new THREE.Color()), ca: r.getClearAlpha() };
  try {
    v.scene.background = null; v.scene.overrideMaterial = null; r.toneMapping = THREE.NoToneMapping; r.shadowMap.autoUpdate = false;
    r.setClearColor(0x8080ff, 1); r.setRenderTarget(S.nt); r.clear(); r.render(v.scene, cam);
    S.shade.uniforms.tDepth.value = S.nt.depthTexture; S.shade.uniforms.tNormal.value = S.nt.texture;
    S.shade.uniforms.proj.value.copy(cam.projectionMatrix); S.shade.uniforms.invProj.value.copy(cam.projectionMatrixInverse);
    S.shade.uniforms.size.value.set(w, h);
    // Radius grows a little with the room so whole-room views still read, but stays near a hand's width.
    S.shade.uniforms.radius.value = cam.isOrthographicCamera ? Math.max(4, (cam.top - cam.bottom) / cam.zoom / 60) : 2.5;
    S.shade.uniforms.radius2.value = AO.wide === false ? 0 : cam.isOrthographicCamera ? Math.max(18, (cam.top - cam.bottom) / cam.zoom / 14) : 18;
    r.setRenderTarget(S.at); r.render(S.shadeScene, S.cam);
    const B = S.blurX.uniforms, M = S.mix.uniforms;
    B.tAO.value = S.at.texture; B.tDepth.value = S.nt.depthTexture; B.tNormal.value = S.nt.texture; B.dir.value.set(1 / w, 0); B.invProj.value.copy(cam.projectionMatrixInverse);
    r.setRenderTarget(S.bt); r.render(S.blurScene, S.cam);
    M.tAO.value = S.bt.texture; M.tDepth.value = S.nt.depthTexture; M.tNormal.value = S.nt.texture; M.dir.value.set(0, 1 / h); M.invProj.value.copy(cam.projectionMatrixInverse);
    if (toTex) {
      if (!S.ft || S.ft.width !== w || S.ft.height !== h) { if (S.ft) S.ft.dispose(); S.ft = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); }
      const b = S.mix.blending; S.mix.blending = THREE.NoBlending; r.setRenderTarget(S.ft); r.render(S.mixScene, S.cam); S.mix.blending = b;
    } else { r.setRenderTarget(null); r.autoClear = false; S.mix.blending = AO.debug ? THREE.NoBlending : THREE.CustomBlending; r.render(S.mixScene, S.cam); }
  } finally {
    v.scene.background = keep.bg; v.scene.overrideMaterial = keep.ov; r.toneMapping = keep.tm; r.shadowMap.autoUpdate = keep.sh; r.autoClear = keep.ac;
    r.setClearColor(keep.cc, keep.ca); r.setRenderTarget(null);
    hide.forEach(o => { o.visible = true; });
    swap.forEach(([o, m]) => { o.material = m; });
  }
}

/* ---------- Realistic look: surface detail (0.64.169) ----------
   Ayden 2026-12-02: the renders don't look "that much more realistic". A real wood or quartz surface isn't one flat
   picture: the open grain sits lower and is duller than the wood round it, so light and shine move across it as you
   look. From each wood or stone picture two more are made once: a surface map (which way each spot faces, from how
   light or dark the grain is) and a shine map (dark grain duller, the rest a satin finish; stone polished with soft
   cloudy patches). Look only. SURF3.on = false turns it off (for comparing). */
const SURF3 = { on: true, size: 512, wood: { n: 0.45, r0: 0.54, rv: 0.16 }, top: { n: 0, r0: 0.22, rv: 0.06 } };
const surfCache3 = new Map();
function surfMaps3(img, kind) {
  const key = kind + '|' + (img.src || img.uuid || (img.__surfId || (img.__surfId = Math.random().toString(36).slice(2))));
  if (surfCache3.has(key)) return surfCache3.get(key);
  const W0 = img.naturalWidth || img.width, H0 = img.naturalHeight || img.height; if (!W0 || !H0) return null;
  const k = Math.min(1, SURF3.size / Math.max(W0, H0)), w = Math.max(8, Math.round(W0 * k)), h = Math.max(8, Math.round(H0 * k));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', { willReadFrequently: true });
  let d; try { g.drawImage(img, 0, 0, w, h); d = g.getImageData(0, 0, w, h).data; } catch (_) { surfCache3.set(key, null); return null; }
  const L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255;
  // Only the fine detail counts (the grain, not a darker board): the picture less a blur of itself.
  const R = Math.max(2, Math.round(Math.min(w, h) / 48)), I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += L[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } }
  const hp = new Float32Array(w * h); let s2 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R + 1), y0 = Math.max(0, y - R), y1 = Math.min(h, y + R + 1);
    const m = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    const v = L[y * w + x] - m; hp[y * w + x] = v; s2 += v * v;
  }
  const sd = Math.sqrt(s2 / (w * h)) || 1e-3, P = SURF3[kind] || SURF3.wood;
  const nc = document.createElement('canvas'); nc.width = w; nc.height = h; const ng = nc.getContext('2d'), nd = ng.createImageData(w, h);
  const rc = document.createElement('canvas'); rc.width = w; rc.height = h; const rg = rc.getContext('2d'), rd = rg.createImageData(w, h);
  // Slopes are scaled by the detail's own spread, so a faint maple and a strong oak both get a visible grain.
  const at = (x, y) => hp[((y + h) % h) * w + ((x + w) % w)] / sd;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 0.5, dy = (at(x, y + 1) - at(x, y - 1)) * 0.5, s = P.n * 0.12;
    let nx = -dx * s, ny = dy * s, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * w + x) * 4;
    nd.data[i] = Math.round((nx * 0.5 + 0.5) * 255); nd.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255); nd.data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255); nd.data[i + 3] = 255;
    const r = Math.max(0.05, Math.min(1, P.r0 - P.rv * 0.5 * Math.max(-2, Math.min(2, at(x, y)))));
    rd.data[i] = rd.data[i + 1] = rd.data[i + 2] = Math.round(r * 255); rd.data[i + 3] = 255;
  }
  ng.putImageData(nd, 0, 0); rg.putImageData(rd, 0, 0);
  const tx = c => { const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.userData.surf = true; return t; };
  const out = { normal: tx(nc), rough: tx(rc), r0: P.r0 };
  surfCache3.set(key, out); return out;
}
// Puts the surface and shine maps on a material once its picture is there (and on its turned copies, grainAcross3).
function realSurf3(mm, t, kind) {
  if (!SURF3.on || !t || BEVEL3.off) return;
  const go = () => {
    const img = t.image; if (!img || !(img.naturalWidth || img.width)) return;
    const s = surfMaps3(img, kind); if (!s) return;
    [mm, ...((surfLate3.get(mm) || {}).kids || [])].forEach(m => {
      [s.normal, s.rough].forEach(x => { x.wrapS = t.wrapS; x.wrapT = t.wrapT; });
      m.userData.surfKind = kind; // 0.64.411: Blender gives each kind its finish (wood lacquer, polished top)
      // A turned copy (grainAcross3) gets the surface maps turned with its picture.
      const tn = m.userData.turned && typeof turnTex3 === 'function';
      m.normalMap = tn ? turnTex3(s.normal) : s.normal; m.normalScale.set(1, 1); m.roughnessMap = tn ? turnTex3(s.rough) : s.rough; m.userData.rough0 = m.roughness; m.roughness = 1;
      if (m.bumpMap === m.map || (m.bumpMap && m.bumpMap.source === t.source)) m.bumpMap = null;
      m.needsUpdate = true;
    });
    mm.userData.surfDone = true;
    if (typeof viewers !== 'undefined') viewers.forEach(v => v.requestRender('tex'));
  };
  const ready = t.image && (t.image.naturalWidth || t.image.width) && t.image.complete !== false;
  if (ready) go(); else surfOf3(mm).pending = go;
}

// Smooth shading over a rounded edge: each corner of each triangle takes the average facing of the triangles that share
// that point and face within 40 degrees of it, so a 3-step roundover reads as one soft curve and flat faces stay flat.
function creaseNormals3(g, deg = 40) {
  if (!g || g.index || !g.attributes.position) return g;
  const pos = g.attributes.position, n = pos.count, cos = Math.cos(deg * Math.PI / 180);
  const F = [], key = i => Math.round(pos.getX(i) * 256) + ',' + Math.round(pos.getY(i) * 256) + ',' + Math.round(pos.getZ(i) * 256);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < n / 3; t++) {
    a.fromBufferAttribute(pos, t * 3); b.fromBufferAttribute(pos, t * 3 + 1); c.fromBufferAttribute(pos, t * 3 + 2);
    const nn = new THREE.Vector3().crossVectors(b.sub(a), c.sub(a)), area = nn.length(); F.push(area > 1e-12 ? nn.multiplyScalar(1 / area) : nn.set(0, 0, 0));
  }
  const by = new Map();
  for (let i = 0; i < n; i++) { const k = key(i); let l = by.get(k); if (!l) by.set(k, l = []); l.push(i); }
  const nor = new Float32Array(n * 3);
  for (const l of by.values()) for (const i of l) {
    const f = F[(i / 3) | 0]; let x = 0, y = 0, z = 0;
    for (const j of l) { const q = F[(j / 3) | 0]; if (q.dot(f) >= cos) { x += q.x; y += q.y; z += q.z; } }
    const L = Math.hypot(x, y, z) || 1; nor[i * 3] = x / L; nor[i * 3 + 1] = y / L; nor[i * 3 + 2] = z / L;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}
/* ---------- Realistic look: eased edges ----------
   Real parts have slightly eased edges that catch the light. In the realistic look a box gets a small round edge
   (about 1/16"), drawn only: its size and place are the same as the plain box. UVs stay in world inches. */
function bevelBox3(w, h, d, r) {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3), pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  const half = [w / 2, h / 2, d / 2], hi = half.map(a => a - r);
  // The two inner grid lines (at a sixth) move out to where the round starts.
  const at = (v, a) => Math.abs(Math.abs(v) - half[a] / 3) < 1e-6 * (half[a] + 1) ? Math.sign(v) * hi[a] : v;
  const p = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    p[0] = at(pos.getX(i), 0); p[1] = at(pos.getY(i), 1); p[2] = at(pos.getZ(i), 2);
    const q = p.map((v, a) => Math.max(-hi[a], Math.min(hi[a], v))), o = p.map((v, a) => v - q[a]), L = Math.hypot(o[0], o[1], o[2]) || 1;
    pos.setXYZ(i, q[0] + o[0] / L * r, q[1] + o[1] / L * r, q[2] + o[2] / L * r);
    nor.setXYZ(i, o[0] / L, o[1] / L, o[2] / L);
  }
  // Same for the UVs of each face, whose u and v run along these face sizes (BoxGeometry's face order).
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]], per = uv.count / 6;
  const ut = (t, L) => Math.abs(t - 1 / 3) < 1e-4 ? r / L : Math.abs(t - 2 / 3) < 1e-4 ? 1 - r / L : t;
  for (let f = 0; f < 6; f++) for (let i = 0; i < per; i++) { const j = f * per + i; uv.setXY(j, ut(uv.getX(j), dims[f][0]), ut(uv.getY(j), dims[f][1])); }
  return g;
}

/* ---------- Realistic look: light from the real sources ----------
   The sun stands where it would at the chosen time of day (plan top = north) and only gets in where nothing blocks it:
   walls and the ceiling cast shadows, so daylight comes through windows, door openings and open sides of the room.
   The room's own ceiling lights and LED strips stay lit (lights.js); at night they are what lights the room. The sky
   and the light bounced around the room fade with the sun. */
const SUN = { hour: 15 };
try { const h = parseFloat(localStorage.getItem('cabinet-designer.v2.sunhour')); if (h >= 5 && h <= 22) SUN.hour = h; } catch (_) {}
const sunLabel = h => { const m = Math.round(h * 60), hh = Math.floor(m / 60) % 24, mm = m % 60; return `${(hh + 11) % 12 + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`; };
// Sun position for an hour of the day: rises in the east at 6, highest (60°) in the south at 1 PM, sets in the west at 20.
function sunAt(h) {
  // 0.64.466: once the house's north is set (compass.js), the real sun for the job's latitude and month.
  if (SUN.sky) return sunSky(h, SUN.sky);
  const t = (h - 6) / 14, el = Math.sin(Math.PI * Math.max(0, Math.min(1, t))) * 60 * Math.PI / 180, az = (90 + 180 * t) * Math.PI / 180;
  const up = t > 0 && t < 1 ? Math.sin(el) : -0.2;
  // x east, y up, z south (plan y runs down the page).
  return { dir: new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.max(up, 0.02), -Math.cos(az) * Math.cos(el)).normalize(), day: Math.max(0, Math.min(1, (h - 5.5) / 1.5, (20.5 - h) / 1.5)), low: Math.max(0, 1 - el / (35 * Math.PI / 180)), hi: Math.sin(el) / Math.sin(Math.PI / 3) };
}
// The real sun (0.64.466): where it is at clock hour h on the 21st of sky.month at latitude sky.lat (Mountain time,
// daylight saving March to October, so the sun is highest about 1:30 PM in summer, 12:30 PM in winter). Same shape as
// above: dir (x east, y up, z south), day (0 at night to 1), low (warm while under 35 degrees), hi (1 at 60 degrees).
function sunSky(h, sky) {
  const R = Math.PI / 180, m = Math.max(1, Math.min(12, Math.round(sky.month) || 9)), doy = [21, 52, 80, 111, 141, 172, 202, 233, 264, 294, 325, 355][m - 1];
  const dec = 23.44 * R * Math.sin(2 * Math.PI * (284 + doy) / 365), lat = (isFinite(+sky.lat) ? +sky.lat : 40.7) * R;
  const noon = 12.5 + (m >= 3 && m <= 10 ? 1 : 0), H = (h - noon) * 15 * R;
  const east = -Math.cos(dec) * Math.sin(H), north = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.cos(H) * Math.sin(lat);
  const up = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(H) * Math.cos(lat), el = Math.asin(Math.max(-1, Math.min(1, up))), elD = el / R;
  return { dir: new THREE.Vector3(east, Math.max(up, 0.02), -north).normalize(), day: Math.max(0, Math.min(1, (elD + 3) / 9)), low: Math.max(0, 1 - el / (35 * R)), hi: Math.max(0, Math.sin(el)) / Math.sin(Math.PI / 3) };
}
const mixHex = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, k)));
const REAL_CAL = { spot: 0.3, bounce: 0.25, expo: 0.7 };
function realLight(v) {
  // 0.64.154 (Ayden 2026-12-01: "when quick editing a door and go into 3d view its dark, it should be globaly lit and
  // have no shadows"): the cabinet editor's 3D view took the room's light (time of day, cans that aren't in its scene,
  // Only through windows), so it went dark. An even-lit viewer (v.even) gets its own even light from everywhere, no shadows.
  if (v.even) { realStudio(v); return; }
  // 0.64.259: Steady light (Ayden's own pick, the 3D bar): one fixed even light, whatever the time, sun or room lights.
  // (Guarded: realLight is copied into walk files, which have none of these.)
  v.steady = typeof steadyOn3 === 'function' && steadyOn3(v);
  if (typeof steadyLamps3 === 'function') steadyLamps3(v, v.steady);
  if (v.steady) { realSteady(v); return; }
  // 0.64.191: Lights only (the 3D view's Light pick) is the sun at 2 AM: no daylight, only the room's lights.
  // 0.64.466: the job's sky (compass.js; a walk file carries it).
  if (typeof sunSkyNow === 'function') SUN.sky = sunSkyNow();
  const S0 = sunAt(typeof noDayNow === 'function' && noDayNow() ? 2 : SUN.hour), F0 = typeof sunFacing === 'function' ? sunFacing() : typeof WXP === 'object' ? WXP.sunFace : null;
  // 0.64.8: the sun comes from the room's facing (lights.js sunFacing; the walk file carries it per room).
  if (F0 && typeof sunTurn === 'function') S0.dir = sunTurn(S0.dir, F0); else if (F0 && typeof WXP === 'object' && WXP.sunTurn) S0.dir = WXP.sunTurn(S0.dir, F0);
  // 0.64.37 (Ayden 2026-11-28: the time slider "didnt change"): daylight used to be full from 7 AM to 7 PM, so only the
  // sun's direction moved. Now it follows how high the sun is: a morning or late afternoon is dimmer and warmer than
  // midday (about a third of it just after sunrise), and the sun is warm while it is under 35 degrees.
  const d = S0.day * (S0.hi === undefined ? 1 : 0.3 + 0.7 * Math.max(0, Math.min(1, S0.hi))), hasLamps = typeof roomLights === 'function' && (roomLights().some(l => l.kind === 'ceiling') || (typeof AUTO_CEIL === 'object' && AUTO_CEIL.n > 0));
  v.sunDir = S0.dir;
  // Sun: warm and orange when low, white at midday, gone at night.
  v.sun.intensity = 2.4 * d;
  // 0.64.467 (Ayden 2026-12-16: "while walking changing brightness to night really makes it run like poop"): the sun
  // stopped casting a shadow at night, and a light starting or stopping casting one makes the card build every look in
  // the room again (22 on Covered Bridge, 11 s here): each pass of the time slider over dusk froze Walk. The sun now always
  // casts; at night it is at 0 and its shadow picture is just not drawn (shadow.autoUpdate, walkShadowStep skips lights at 0).
  v.sun.castShadow = true; v.sun.shadow.autoUpdate = S0.day > 0.01; v.sun.color.copy(mixHex(0xfff3e2, 0xffa860, S0.low));
  // Sky and bounce: bright in the day, a dim blue at night.
  v.hemi.intensity = hasLamps ? 0.12 + 0.26 * d : 0.14 + 0.42 * d; v.hemi.color.copy(mixHex(0x5a6a90, 0xeef2ff, d)); v.hemi.groundColor.copy(mixHex(0x2a2a30, 0xb39b7e, d));
  // A soft light from overhead stands in for room lighting when the room has no ceiling lights drawn.
  v.fill.intensity = hasLamps ? 0.05 + 0.1 * d : 0.18 + 0.12 * d; v.fill.color.set(0xfff4e8);
  v.fill.position.set(0, 1, 0.25); v.fill.target.position.set(0, 0, 0);
  v.renderer.toneMappingExposure = hasLamps ? 0.72 + 0.1 * d : 0.75 + 0.2 * d;
  // 0.64.131 (Ayden 2026-12-01: "any way we can make the realistic graphics better?"): white paint, quartz and ceilings
  // came out grey and every face was lit about the same. Now less of the light is the even fill from everywhere and more
  // comes from the real sources (sun, cans), and the picture is a quarter brighter: whites read white, and the room has
  // shape (brighter where the light falls, softer in corners and under cabinets, with the wide shade in realAO).
  // v.bal = false gives the old balance (for comparing).
  const bal = v.bal !== false;
  if (bal) { v.hemi.intensity *= 0.8; v.fill.intensity *= 0.8; v.sun.intensity *= 1.2; v.renderer.toneMappingExposure *= 1.25; }
  if (typeof realCeil3 === 'function') realCeil3().emissive.copy(mixHex(0x141418, hasLamps ? 0x2a2927 : 0x5a5854, d));
  // 0.63.52 (Ayden 2026-11-25: "look at how bright and like hard to see it is"): ceiling cans on in daylight used to add
  // their full night strength on top of the sun and sky, washing the room out. Their light and bounce now ease off as
  // the daylight comes up (cans still show by day, softer), and the exposure is a little lower when cans are on.
  // 0.64.411 (Ayden 2026-12-14: "whats really decent lighting for blender is bad in preview"; picked Blender's look for
  // both): with ceiling cans the live view was about 1.8x as bright as Blender on the same view (Argil kitchen, cell by
  // cell, 5 AM and 3 PM), mostly the cans' even bounce washing every face out. REAL_CAL scales the cans' spots, their
  // bounce and the exposure so the live view (and print pictures, same realLight) matches Blender's photo: fitted on the
  // Argil kitchen (night 0.93x, day 1.13x of Blender, was 1.69x/1.63x) and a Covered Bridge cutaway at 8 PM (0.80x,
  // was 1.07x). Photo render and Blender take the cans' own strength (k0), not these. Rooms with no ceiling lights are unchanged.
  const cal = hasLamps && v.bal !== false ? (typeof REAL_CAL === 'object' ? REAL_CAL : { spot: 0.3, bounce: 0.25, expo: 0.7 }) : null;
  if (cal) v.renderer.toneMappingExposure *= cal.expo;
  v.root.traverse(o => { const u = o.userData; if (!o.isLight || !u.puck || u.k0 === undefined) return;
    const k = u.k0 * (o.isAmbientLight ? 1 - 0.75 * d : 1 - 0.5 * d) * (v.bal === false ? 1 : o.isAmbientLight ? 0.8 : 1.2) * (cal ? (o.isSpotLight ? cal.spot : cal.bounce) : 1); if (u.lit0 !== undefined) u.lit0 = k; if (!(typeof WALK === 'object' && WALK.darkOn) && !u.lgOff) o.intensity = k; });
  v.envK = 0.25 + 0.75 * d;
  // Only through windows (Lights tab): no fill from overhead, almost no sky everywhere, a dark ceiling, and the sky
  // light at each window (windowSky3 in lights.js) follows the daylight. The sun still comes in where walls let it.
  if (typeof winOnlyNow === 'function' ? winOnlyNow() : typeof lay === 'function' && lay().winOnly) {
    v.hemi.intensity = 0; v.hemi.color.set(0xf4efe6); v.hemi.groundColor.set(0xb8a894); v.fill.intensity = 0;
    // 0.64.35 (Ayden 2026-11-28: "after turning on the only through windows the lighting gets very bright and the slider
    // stops working ... just have the rays come through the window"): the sky light at each window was a strong wide
    // wash that lit the whole room evenly at every hour, so the sun's patches didn't show and the hour changed nothing.
    // Now it is a faint glow by the window, the exposure is the usual one, and the sun is a little stronger, so the
    // light is the patches the sun throws through the window, moving with the time of day.
    v.sun.intensity = 3 * d;
    if (typeof realCeil3 === 'function') realCeil3().emissive.set(0x000000);
    v.envK = 0;
    // 0.64.251: dimmed behind a shut window covering (winCoverDim, fixtures.js); i0 is the open window's light.
    const dim = o => (typeof winCoverDim === 'function' && o.userData.winId ? winCoverDim(o.userData.winId) : 1);
    v.root.traverse(o => { if (o.isSpotLight && o.userData.winSky) { o.userData.i0 = o.userData.winSky * 0.5 * d; o.intensity = o.userData.i0 * dim(o); } if (o.isPointLight && o.userData.winBounce) { o.userData.i0 = o.userData.winBounce * 0.3 * d; o.intensity = o.userData.i0 * dim(o); } });
  }
  v.scene.traverse(o => { if (!o.isMesh) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
    if (!m || !m.isMeshStandardMaterial) return;
    if (m.userData.env0 === undefined) m.userData.env0 = m.envMapIntensity;
    m.envMapIntensity = m.userData.env0 * v.envK;
  }); });
  v.setBackground(realBlack3(v) ? '#000000' : '#' + mixHex(0x1c2233, 0xe4e1db, d).getHexString());
  // 0.63.48: the sky and far hills of a landscape outside follow the time of day too (landscape.js).
  if (typeof landSun === 'function') landSun(v, S0);
}
// 0.64.540: the room's Outside is Pure black (landscape.js): the backdrop past the room is black at every hour, here, in
// Walk and in walk files (which carry the black dome but not the room's settings), and Photo render and Blender follow it.
const realBlack3 = v => !!(v && v.root && v.root.children.some(g => g.userData.land === 'root' && g.children.some(o => o.userData.land === 'black')));
// Even light for one cabinet on its own (the cabinet editor's 3D view): bright sky light from all round, a soft key
// light from the front left that casts no shadow, and the studio reflections at full strength.
function realStudio(v) {
  v.sunDir = new THREE.Vector3(-0.5, 1, 1).normalize();
  v.sun.intensity = 1.2; v.sun.castShadow = false; v.sun.color.set(0xffffff);
  v.hemi.intensity = 0.8; v.hemi.color.set(0xffffff); v.hemi.groundColor.set(0xc8c0b4);
  v.fill.intensity = 0.35; v.fill.color.set(0xffffff); v.fill.position.set(0.4, 0.3, 1); v.fill.target.position.set(0, 0, 0);
  v.renderer.toneMappingExposure = 0.95; v.envK = 1;
  v.scene.traverse(o => { if (!o.isMesh) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
    if (!m || !m.isMeshStandardMaterial) return;
    if (m.userData.env0 === undefined) m.userData.env0 = m.envMapIntensity;
    m.envMapIntensity = m.userData.env0;
  }); });
  v.setBackground('#e4e1db');
}
/* 0.64.259 (Ayden 2026-12-07: "sometimes i want realistic without needing to adjust lights or the lighting, just some
   global value thats consistent"): Steady light, a button on the 3D bar (Realistic). It keeps the realistic materials,
   reflections and corner shade, but swaps the light for one fixed, even light that is the same every time: no sun, no
   time of day, no light through windows, the room's cans and LED strips left out, and the Lights tab's Strength and
   Color, Lights off and Only through windows don't change it. A soft light from over your shoulder follows the camera,
   so every wall you look at is lit the same way. It is your own setting (kept on this computer, not in the job), and
   only the 3D view uses it: Walk, walk files, Photo render, Blender and printed pictures keep the job's real light. */
const STEADY = { on: false, hold: false };
try { STEADY.on = localStorage.getItem('cabinet-designer.v2.steady') === '1'; } catch (_) {}
function steadyNow() { return STEADY.on; }
function steadyOn3(v) {
  // A print picture asked for it (print3DShot o.steady). 0.64.638: held off like the rest while Photo render or Blender
  // takes the job's real light (photo.js photoScene sets STEADY.hold and copies the scene again): a print picture with
  // Steady light ignored the hold, so photoScene called itself forever ("Maximum call stack size exceeded") and the
  // Commercial bid's room pictures never made their Blender files or Photo renders.
  if (v && v.printSteady) return !STEADY.hold;
  return STEADY.on && !STEADY.hold && !!v && typeof roomViewer !== 'undefined' && v === roomViewer && !v.walk && !v.even
    && !(typeof WALK === 'object' && WALK.on) && !(typeof WX === 'object' && WX.busy);
}
// The room's own lights (cans, strips, the glow at windows) are hidden while Steady light is on, and shown again after.
function steadyLamps3(v, off) {
  v.root.traverse(o => { if (!o.isLight) return; const u = o.userData;
    if (off) { if (o.visible) { o.visible = false; u.stHid = true; } } else if (u.stHid) { o.visible = true; delete u.stHid; } });
}
function realSteady(v) {
  v.sunDir = new THREE.Vector3(-0.3, 1, 0.5).normalize();
  // The "sun" is the soft key light over your shoulder (steadyCam3 aims it); no shadows, so walls and the ceiling never block it.
  v.sun.intensity = 1.2; v.sun.castShadow = false; v.sun.color.set(0xfff8ef);
  v.hemi.intensity = 0.7; v.hemi.color.set(0xffffff); v.hemi.groundColor.set(0xc9bfb1);
  v.fill.intensity = 0.3; v.fill.color.set(0xfff6ea); v.fill.position.set(0, 1, 0.2); v.fill.target.position.set(0, 0, 0);
  // 0.64.274 (Ayden 2026-12-07, Toffee in Steady light vs regular): Steady light showed mid-tone wood about 30% lighter than
  // its real color (Toffee #9a7d5d came out about #cbaf87). Exposure 0.6 puts a material's color on screen close to its swatch;
  // whites read a little greyer than before. 0.64.278: 0.53 (Toffee measured 165,133,93 at 0.6 vs the sample door 154,125,92).
  v.renderer.toneMappingExposure = 0.53; v.envK = 0.85;
  if (typeof realCeil3 === 'function') realCeil3().emissive.set(0x4a4946);
  v.scene.traverse(o => { if (!o.isMesh) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
    if (!m || !m.isMeshStandardMaterial) return;
    if (m.userData.env0 === undefined) m.userData.env0 = m.envMapIntensity;
    m.envMapIntensity = m.userData.env0 * v.envK;
  }); });
  v.setBackground(realBlack3(v) ? '#000000' : '#e4e1db');
  if (typeof landSun === 'function') landSun(v, sunAt(13));
  steadyCam3(v);
}
// Every frame with Steady light: the key light comes from above and behind the camera, toward what it looks at.
function steadyCam3(v) {
  const c = v.cam, t = v.controls ? v.controls.target : new THREE.Vector3();
  const back = c.position.clone().sub(t); back.y = 0; if (back.lengthSq() < 1e-6) back.set(0, 0, 1); back.normalize();
  const side = new THREE.Vector3(back.z, 0, -back.x);
  const dir = back.multiplyScalar(0.75).add(side.multiplyScalar(0.35)).add(new THREE.Vector3(0, 0.9, 0)).normalize();
  v.sun.target.position.copy(t); v.sun.position.copy(t).addScaledVector(dir, 500);
}
function toggleSteady() {
  STEADY.on = !STEADY.on;
  try { localStorage.setItem('cabinet-designer.v2.steady', STEADY.on ? '1' : '0'); } catch (_) {}
  viewers.forEach(v => { if (v.ok && v.real) { v.fitShadow(); v.requestRender(); } });
  if (typeof render === 'function') render();
  if (typeof flash === 'function') flash(STEADY.on ? 'Steady light: the same even light every time' : 'Steady light off: sun, windows and room lights');
}
// The small time of day slider beside Realistic.
function sunSet(h) {
  SUN.hour = h; try { localStorage.setItem('cabinet-designer.v2.sunhour', String(h)); } catch (_) {}
  const l = document.getElementById('sunlbl'); if (l) l.textContent = sunLabel(h);
  if (typeof compassDraw === 'function') compassDraw();
  viewers.forEach(v => { if (v.ok && v.real) { v.fitShadow(); v.requestRender(); } });
}
document.addEventListener('input', e => { if (e.target && e.target.id === 'sunhour') sunSet(+e.target.value); });

/* ---------- Mirrors: a real reflection of the room, kept cheap (0.64.470) ----------
   Ayden 2026-12-16 (Covered Bridge master bath: "can we add mirrors like they have in the bathroom?"). Each mirror's
   glass (mirrors.js, userData.mir) shows the room from a picture of all round it (a cube picture, 512 a side, 256 on
   phones) taken from just in front of the glass. The picture is NOT drawn again every frame (that would draw the whole
   house six more times a frame and Walk would stutter): it is taken once when the room is built, and again only after
   something other than the camera changed (a light, a switch, the sun, a door) and things have been still for a moment,
   one side of the cube a frame. Where a reflected ray meets the room's walls is worked out against the room's box, so
   the cabinets, walls and floor line up as you walk past the mirror (not only far things, like a plain sky picture).
   The picture is drawn with the very looks of the screen (its tone and color output), so no look is built again for it
   and the glass shows it as is. Only Realistic, Walk and walk files: the plain look, Photo, Blender and the iPhone file
   see the glass's own shiny metal (mirBase3), and Photo and Blender reflect with it on their own. */
const MIR3 = new Set();
const MIR_WAIT = 350;   // ms of quiet after a change before the reflection is taken again
function mirBase3() { return mirBase3.m || (mirBase3.m = new THREE.MeshStandardMaterial({ color: 0xe9eef0, metalness: 1, roughness: 0.02, envMapIntensity: 1 })); }
// Drop the mirrors whose room is gone (a rebuilt scene).
// 0.64.506: a dropped mirror's cube picture and look are kept for the next mirror built (MIR_POOL), not thrown away:
// three.js numbers a hand-written shader anew once the last look using it is gone, so every rebuild of a room with a
// mirror built the mirror's shader again and sent two new cube pictures to the card (Covered Bridge master bath, every visit).
const MIR_POOL = [];
function mirReset3() {
  MIR3.forEach(m => {
    let o = m; while (o.parent) o = o.parent; if (o.isScene) return;
    const s = m.userData.mirS;
    if (s) { if (MIR_POOL.length < 8) MIR_POOL.push({ rt: s.rt, mat: s.mat }); else { s.rt.dispose(); s.mat.dispose(); } m.userData.mirS = null; }
    MIR3.delete(m);
  });
}
// Shown in this scene: every piece up to the scene showing.
function mirShown3(m, scene) { for (let o = m; o; o = o.parent) { if (o === scene) return true; if (!o.visible) return false; } return false; }
function mirMat3(rt) {
  return new THREE.ShaderMaterial({
    uniforms: { env: { value: rt.texture }, bMin: { value: new THREE.Vector3() }, bMax: { value: new THREE.Vector3() }, probe: { value: new THREE.Vector3() }, nrm: { value: new THREE.Vector3(0, 0, 1) }, tint: { value: new THREE.Color(0.9, 0.92, 0.92) } },
    vertexShader: `varying vec3 vW;
#include <clipping_planes_pars_vertex>
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <clipping_planes_vertex>
}`,
    fragmentShader: `uniform samplerCube env; uniform vec3 bMin, bMax, probe, nrm, tint; varying vec3 vW;
#include <clipping_planes_pars_fragment>
void main() {
#include <clipping_planes_fragment>
  vec3 v = isOrthographic ? normalize(vec3(-viewMatrix[0][2], -viewMatrix[1][2], -viewMatrix[2][2])) : normalize(vW - cameraPosition);
  vec3 r = reflect(v, nrm); r += vec3(1e-5);
  vec3 f = max((bMax - vW) / r, (bMin - vW) / r);
  vec3 d = vW + r * max(0.0, min(min(f.x, f.y), f.z)) - probe;
  gl_FragColor = vec4(textureCube(env, d).rgb * tint, 1.0);
}`,
    clipping: true, toneMapped: false, fog: false,
  });
}
// A mirror's cube picture, its look and where it stands (world): made the first time it shows.
function mirState3(v, m) {
  if (m.userData.mirS) return m.userData.mirS;
  const r = v.renderer, res = aoCoarse() || (typeof WXP === 'object' && WXP && WXP.phone) ? 256 : 512;
  // RGBA8 with the screen's color output: the same looks as the screen draws with (no new ones to build), stored as is.
  const pi = MIR_POOL.findIndex(q => q.rt.width === res && q.rt.texture.encoding === r.outputEncoding), got = pi >= 0 ? MIR_POOL.splice(pi, 1)[0] : null;
  const rt = got ? got.rt : new THREE.WebGLCubeRenderTarget(res, { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, encoding: r.outputEncoding });
  if (!got) { rt.texture.internalFormat = 'RGBA8'; rt.isXRRenderTarget = true; }
  const mat = got ? got.mat : mirMat3(rt), u = mat.uniforms;
  m.updateWorldMatrix(true, false);
  const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox();
  const c = g.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(m.matrixWorld), n = m.getWorldDirection(new THREE.Vector3());
  u.nrm.value.copy(n); u.probe.value.copy(c).addScaledVector(n, 1.5);
  // The room's box (its walls, floor to ceiling) in the room's frame, turned into the world.
  const b = m.userData.mir, frame = m.parent && m.parent.parent, box = new THREE.Box3();
  if (Array.isArray(b) && b.length === 6) {
    for (let i = 0; i < 8; i++) box.expandByPoint(new THREE.Vector3(i & 1 ? b[3] : b[0], i & 2 ? b[4] : b[1], i & 4 ? b[5] : b[2]).applyMatrix4(frame ? frame.matrixWorld : new THREE.Matrix4()));
  } else box.setFromCenterAndSize(c, new THREE.Vector3(240, 240, 240));
  box.expandByPoint(u.probe.value.clone().addScalar(1)); box.expandByPoint(u.probe.value.clone().addScalar(-1));
  // A room drawn as just this wall (or open in front): a room 10' deep and as wide in front of the mirror stands in.
  const ahead = new THREE.Ray(u.probe.value, n).intersectBox(box, new THREE.Vector3());
  if (!ahead || ahead.distanceTo(u.probe.value) < 36) { const f = u.probe.value.clone().addScaledVector(n, 60); box.union(new THREE.Box3().setFromCenterAndSize(f, new THREE.Vector3(120, 0, 120))); box.max.y = Math.max(box.max.y, 96); box.min.y = Math.min(box.min.y, 0); }
  u.bMin.value.copy(box.min); u.bMax.value.copy(box.max);
  const cc = new THREE.CubeCamera(1, Math.max(240, box.getSize(new THREE.Vector3()).length() * 1.5), rt);
  cc.position.copy(u.probe.value); cc.updateMatrixWorld(true);
  return (m.userData.mirS = { rt, mat, cc, t: -1, next: 6 });
}
// One side (or all six) of a mirror's cube picture, with the mirror itself hidden (other mirrors show as silver) and
// walls the 3D view hides put back.
function mirFaces3(v, s, faces, self) {
  const r = v.renderer, prev = r.getRenderTarget(), ghost = [];
  if (!v.walk) v.scene.traverse(o => { if (o.isMesh && o.userData.mat0) { ghost.push([o, o.material]); o.material = o.userData.mat0; } });
  self.visible = false;
  s.cc.layers.mask = v.cam.layers.mask;
  try { faces.forEach(i => { r.setRenderTarget(s.rt, i); r.render(v.scene, s.cc.children[i]); }); }
  finally { r.setRenderTarget(prev); self.visible = true; ghost.forEach(([o, mt]) => { o.material = mt; }); }
}
// Before a frame (Viewer3D.draw0): bring the reflections up to date (cheaply) and put the mirror look on the glass.
function mirOn3(v) {
  if (!MIR3.size || !v.real || v.lost) return null;
  const shown = []; MIR3.forEach(m => { if (mirShown3(m, v.scene)) shown.push(m); });
  if (!shown.length) return null;
  const now = performance.now(), changed = v.mirT || 0;
  // While walking or turning nothing is taken again (it would cost a frame), only once the camera stands still.
  v.cam.updateMatrixWorld(); const cm = v.cam.matrixWorld.elements, moving = !!v.mirCam && cm.some((x, i) => Math.abs(x - v.mirCam[i]) > 1e-3); v.mirCam = cm.slice();
  let busy = false, wait = false;
  shown.forEach(m => {
    const s = mirState3(v, m);
    if (s.t < 0) { mirFaces3(v, s, [0, 1, 2, 3, 4, 5], m); s.t = now; s.next = 6; return; }
    if (busy) return;
    if (s.next >= 6 && changed > s.t) { if (now - changed < MIR_WAIT || moving) { wait = true; return; } s.next = 0; s.t = now; }
    if (s.next < 6) { if (moving) { wait = true; return; } mirFaces3(v, s, [s.next++], m); busy = true; }
  });
  if (busy) v.requestRender(true);
  else if (wait && !v.mirTimer) v.mirTimer = setTimeout(() => { v.mirTimer = 0; v.requestRender(true); }, MIR_WAIT + 20);
  shown.forEach(m => { const s = m.userData.mirS; m.userData.mirBase = m.material; s.mat.clippingPlanes = m.material.clippingPlanes || null; m.material = s.mat; });
  return shown;
}
function mirOff3(shown) { if (shown) shown.forEach(m => { if (m.userData.mirBase) m.material = m.userData.mirBase; m.userData.mirBase = null; }); }
