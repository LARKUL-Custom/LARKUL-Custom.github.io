// 0.64.237 (Ayden 2026-12-04: "when i load into a job even if i wait it doesnt load everything so it keeps stuttering
// while loading things"): pictures, models and the texture list come in a moment after a room is drawn, and the card only
// gets each picture and builds each look the first time it is on screen, so turning round or walking stuttered for a while.
// Here every load is counted (loadsBusy), so the 3D view can wait until all of it is in and then draw the whole room once
// behind the scenes (warm3d in walk3d.js): after that, nothing new has to be got ready while you look round.
const LOADS = { n: 0, at: 0 };
(function () {
  const M = typeof THREE === 'object' && THREE.DefaultLoadingManager; if (!M || M.cdCount) return; M.cdCount = true;
  const s = M.itemStart, e = M.itemEnd;
  M.itemStart = function (url) { LOADS.n++; return s.call(this, url); };
  M.itemEnd = function (url) { LOADS.n = Math.max(0, LOADS.n - 1); LOADS.at = performance.now(); return e.call(this, url); };
})();
// A picture read with new Image() (not through three's loaders) counts as loading until it is in (or fails).
function imgTrack(img) {
  LOADS.n++;
  let done = false; const end = () => { if (done) return; done = true; LOADS.n = Math.max(0, LOADS.n - 1); LOADS.at = performance.now(); };
  img.addEventListener('load', end); img.addEventListener('error', end);
  return img;
}
// Something still coming in that will change the 3D room: a picture, a model, the texture list, or a rebuild waiting to run.
function loadsBusy() {
  if (LOADS.n > 0) return true;
  if (typeof rebuild3dSoon === 'function' && rebuild3dSoon.t) return true;
  if (typeof modelGeo === 'object' && modelGeo) for (const k in modelGeo) if (modelGeo[k] && typeof modelGeo[k].then === 'function') return true;
  if (typeof texLibLoading !== 'undefined' && texLibLoading && typeof TEXLIB !== 'undefined' && !TEXLIB) return true;
  return false;
}
// Calls back once nothing has been loading for a moment (a load that finishes often starts the next one), or after max ms.
function loadsSettled(cb, max = 20000) {
  const t0 = performance.now(); let calm = 0;
  const tick = () => {
    const now = performance.now();
    calm = !loadsBusy() && now - LOADS.at > 120 ? calm + 1 : 0;
    if (calm >= 3 || now - t0 > max) return cb(now - t0 > max);
    setTimeout(tick, 60);
  };
  tick();
}
// The 3D view (not walking): once its room is drawn and everything it needs is in, it is drawn once whole behind the
// scenes, when the computer has a spare moment, so the first look round doesn't stutter. Once per drawn room.
function warmSoon(v) {
  if (!v || !v.ok || !v.real || typeof warm3d !== 'function') return;
  const first = v.root.children[0];
  if (!first || v.warmed === first) return;
  clearTimeout(warmSoon.t);
  warmSoon.t = setTimeout(() => loadsSettled(() => {
    if (!v.ok || !v.real || v.root.children[0] !== first || (typeof WALK === 'object' && (WALK.on || WALK.warming))) return;
    // 0.64.741: after the room's own looks are all handed over in their steps (progGate3), or this draw builds the rest
    // on the spot.
    if (v.progMore || v.progWait) return warmSoon(v);
    const go = () => { if (v.root.children[0] === first && v.real) { warm3d(v); v.warmed = first; v.requestRender(); } };
    // 0.64.407: the pictures of parts not on screen yet go to the card a few per frame first, so the whole-room draw has
    // nothing left to send (the looks are already built, progGate3).
    const idle = () => { if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 1500 }); else go(); };
    if (typeof texWarm3 === 'function') texWarm3(v, () => { if (v.root.children[0] === first && v.real) idle(); }); else idle();
  }), 250);
}

/* ---------- 0.64.407: loading spread over time, shaders made ahead ----------
   Ayden 2026-12-14: "in the realistic view and when things load it starts to slow down and stutter if not screen freeze
   until things are done ... maybe storing the shaders so it doesnt need to constantly reload". Four things held the screen
   while a room came in: (1) every new look (shader) was built one after the other inside the first frame that showed it,
   the screen waiting on each; (2) every picture that arrived in the same moment was unpacked and sent to the card in the
   same frame; (3) the made-up pictures (plank floor, drawn wood grain and stone, stained veneers) were worked out pixel by
   pixel on the screen's own thread; (4) the room was rebuilt once per batch of models as they trickled in.
   Here: looks are handed to the card ahead of time all at once (it builds them side by side) and the old picture stays up
   until they are ready (progPrep3/progReady3, used by Viewer3D.draw); pictures are unpacked off the screen's thread and sent
   to the card a few per frame (texPace3); made-up and stained pictures are worked out by a helper thread (picWork3). The
   desktop app also keeps up to 256 MB of built looks on disk between runs (desktop/main.js), so a look is built once. */

// Pictures handed to the 3D a few per frame: at most about one 2048 x 2048 picture's worth of pixels each frame.
const PACE = { q: [], raf: 0, px: 4.5e6 };
function texPace3(px, fn) {
  PACE.q.push([Math.max(1, px || 1), fn]);
  if (!PACE.raf) PACE.raf = requestAnimationFrame(texPump3);
}
function texPump3() {
  PACE.raf = 0; let used = 0;
  while (PACE.q.length && (!used || used + PACE.q[0][0] <= PACE.px)) {
    const [px, fn] = PACE.q.shift(); used += px;
    try { fn(); } catch (e) { console.warn('texPace3', e); }
  }
  if (PACE.q.length) PACE.raf = requestAnimationFrame(texPump3);
}
// Every picture three.js reads from a file: unpacked (decode) away from the screen's thread, then given to its texture in
// its turn. The texture and its onLoad see the picture exactly as before, a frame or two later; until then it counts as
// still loading (loadsBusy, Print's picture wait).
(function () {
  const TL = typeof THREE === 'object' && THREE.TextureLoader; if (!TL || TL.prototype.cdPaced) return; TL.prototype.cdPaced = true;
  TL.prototype.load = function (url, onLoad, onProgress, onError) {
    const texture = new THREE.Texture(), m = this.manager, loader = new THREE.ImageLoader(m), tag = 'paced:' + url;
    loader.setCrossOrigin(this.crossOrigin); loader.setPath(this.path);
    m.itemStart(tag);
    loader.load(url, image => {
      const give = () => texPace3((image.naturalWidth || image.width) * (image.naturalHeight || image.height), () => {
        texture.image = image; texture.needsUpdate = true;
        try { if (onLoad) onLoad(texture); } finally { m.itemEnd(tag); }
      });
      if (image && typeof image.decode === 'function') image.decode().then(give, give); else give();
    }, onProgress, e => { m.itemEnd(tag); if (onError) onError(e); });
    return texture;
  };
})();

// Looks (shader programs) made ahead. Once per change of the scene, every look the scene can need (also hidden parts and
// parts off screen) is handed to the card in one go; the card builds them side by side while the old picture stays up,
// then the frame is drawn. Without the card's "parallel shader compile" this still hands them over in one go.
function progExt3(r) {
  if (r.cdPsc === undefined) { try { r.cdPsc = r.getContext().getExtension('KHR_parallel_shader_compile') || null; } catch (_) { r.cdPsc = null; } }
  return r.cdPsc;
}
// 0.64.741 (Ayden 2026-12-29: "adjust what loads in what priority and in steps"): opt.on: only the looks of parts the
// camera sees now (shown, in the picture); opt.max: about this many new looks handed over in this call. A look left out
// is not marked as handed over, so the next call picks it up. The list it gives has .more (looks of that kind still to
// hand over). With no opt: every new look at once, as before (print, Walk's warm-up and the other rooms' warm-up).
function progPrep3(v, opt) {
  const r = v.renderer, sc = v.scene, cam = v.cam; if (!r || !sc || !cam) return null;
  const on = !!(opt && opt.on), max = (opt && opt.max) || Infinity;
  // What changes a look besides the material: the lights (how many of each kind, which cast shadows) and the renderer.
  const lit = {};
  sc.traverseVisible(o => { if (o.isLight && o.layers.test(cam.layers)) { const k = o.type + (o.castShadow ? '+' : ''); lit[k] = (lit[k] || 0) + 1; } });
  const sig = [r.shadowMap.enabled, r.shadowMap.type, r.toneMapping, r.outputEncoding, !!sc.environment, !!sc.fog, r.localClippingEnabled, JSON.stringify(lit)].join('|');
  const seen = v.progSeen || (v.progSeen = new Set()); if (seen.size > 50000) seen.clear();
  // On screen: shown (it and every group it is in), on the camera's layers and in the picture (or never left out).
  let fr = null;
  const shows = o => {
    if (!o.visible || !o.layers.test(cam.layers)) return false;
    for (let x = o.parent; x && x !== sc; x = x.parent) if (!x.visible) return false;
    if (o.frustumCulled === false) return true;
    // Where everything stands now (a scene just built has not been placed yet: three.js does it at the draw).
    if (!fr) { sc.updateMatrixWorld(); cam.updateMatrixWorld(); fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); }
    try { return o.isSprite ? fr.intersectsSprite(o) : !o.geometry || fr.intersectsObject(o); } catch (_) { return true; }
  };
  // Every part with a look not handed over yet (on screen only, with opt.on), in the scene's order.
  const cand = [];
  sc.traverse(o => {
    const ms = o.material; if (!ms) return;
    const g = o.geometry, a = (g && g.attributes) || {}, f = o.type + (o.receiveShadow ? 1 : 0) + (a.color ? 1 : 0) + (a.tangent ? 1 : 0) + (a.uv2 ? 1 : 0) + (g && g.morphAttributes && Object.keys(g.morphAttributes).length ? 1 : 0);
    // 0.64.506: a look cut by its own planes (rooms cut at their doorways) is left to the draw: three.js's compile() builds
    // it with the cut-plane count of whatever was drawn last (it never sets them up), a wasted shader the draw then builds
    // again with the right count (warm3d draws them ahead in Walk).
    const ks = []; (Array.isArray(ms) ? ms : [ms]).forEach(m => { if (!m || (r.localClippingEnabled && m.clippingPlanes && m.clippingPlanes.length)) return; const k = m.uuid + m.version + f + sig; if (!seen.has(k)) ks.push(k); });
    if (ks.length && (!on || shows(o))) cand.push([o, ks]);
  });
  if (!cand.length) return null;
  // A stand-in for the scene that lights and surrounds the same way but only lists the parts it is given.
  const px = v.progProxy && v.progProxy.cdOf === sc ? v.progProxy : (v.progProxy = Object.assign(Object.create(sc), { cdOf: sc }));
  const chk = r.debug.checkShaderErrors; r.debug.checkShaderErrors = false;
  const before = new Set(r.info.programs);
  let list = [], i = 0;
  try {
    // Handed over a few parts' looks at a time; many parts share a look the card already has (nothing new to build), so
    // it goes on until about max new ones are on their way (all of them with no max).
    while (i < cand.length && list.length < Math.max(1, Math.ceil(max / 2))) {
      const objs = [], sent = new Set();
      for (; i < cand.length; i++) {
        const fresh = cand[i][1].filter(k => !seen.has(k) && !sent.has(k));
        if (fresh.length && sent.size && sent.size + fresh.length > max) break;
        fresh.forEach(k => sent.add(k)); objs.push(cand[i][0]);
      }
      sent.forEach(k => seen.add(k));
      px.traverse = cb => objs.forEach(cb);
      try { r.compile(px, cam); } catch (e) { console.warn('progPrep3', e); }
      list = r.info.programs.filter(p => !before.has(p));
    }
  } finally { r.debug.checkShaderErrors = chk; }
  list.more = i < cand.length;
  return list;
}
// True once every look handed over is built (or when the card can't tell): then the frame is drawn.
// 0.64.732: it waited 6 s at most (the spare-moment warm-up 8 s), then drew anyway, and a draw of looks the card is still
// building holds up the whole app until they are built (Covered Bridge's Realistic: ~30 shaders for the view, ~40 for the
// joined house and rooms, each ~97 KB). Waiting costs nothing: the picture on screen stays and the app keeps working. The
// caps (nothing more built for 15 s, 90 s in all) are only for a card that stops saying. Kept inside: the walk file
// carries this function as text.
function progReady3(v) {
  const w = v.progWait; if (!w) return true;
  const r = v.renderer, gl = r.getContext(), ext = progExt3(r), now = performance.now();
  // 0.64.732: how many the card has built so far. A card that stops telling (nothing more done for 15 s) is drawn over,
  // as before; while they come in, a small note on the 3D view says so, so the picture standing still isn't a freeze.
  const built = ext ? w.list.filter(p => !p.program || gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR)).length : w.list.length;
  if (built !== w.n) { w.n = built; w.tn = now; }
  const done = !ext || built === w.list.length || now - (w.tn || w.t0) > 15000 || now - w.t0 > 90000;
  // 0.64.749 (Ayden's home PC, RTX 5060 Ti: progReady3 itself held the app 3-10 s): the browser keeps the looks handed
  // over in its own queue until something sends it on, and nothing did while the picture waited (no frame is drawn),
  // so the card hadn't started them; the check below then sent them and waited for the whole build. Sent on at once.
  if (ext && !done) gl.flush();
  // 0.64.741: a background step (progBg3) never holds a frame and shows no note.
  if (w.bg && !done) return true;
  const el = r.domElement && r.domElement.parentElement, note = el && el.querySelector(':scope > .prog-note');
  if (done || !el || v.progQuiet || w.bg) { if (note && !v.progQuiet) note.remove(); }
  else if (now - w.t0 > 400) {
    const n = note || el.appendChild(Object.assign(document.createElement('div'), { className: 'prog-note' }));
    if (!note) n.style.cssText = 'position:absolute;left:50%;bottom:14px;transform:translateX(-50%);padding:5px 12px;border-radius:6px;background:rgba(20,22,26,.78);color:#fff;font:500 12px/1.3 system-ui,sans-serif;pointer-events:none;z-index:5';
    n.textContent = `Getting the look ready: ${built} of ${w.list.length}`;
  }
  if (!done) return false;
  v.progWait = null;
  // The error report three.js gives when it builds a look itself (checkShaderErrors), for the looks built here.
  // 0.64.749: only for looks the card has finished (asking about one still being built waits for it, the app stopped);
  // the rest are looked at once they are done (progLinkLater3).
  const later = [];
  w.list.forEach(p => { try { if (!p.program) return; if (ext && !gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR)) { later.push(p); return; } progLinkCheck3(gl, p.program); } catch (_) {} });
  if (later.length) progLinkLater3(gl, ext, later);
  return true;
}
function progLinkCheck3(gl, pr) {
  if (gl.getProgramParameter(pr, gl.LINK_STATUS) === false) console.error('THREE.WebGLProgram: Shader Error - ' + gl.getProgramInfoLog(pr));
}
function progLinkLater3(gl, ext, list) {
  setTimeout(() => {
    const left = [];
    list.forEach(p => { try { if (!p.program || gl.isContextLost()) return; if (!gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR)) left.push(p); else progLinkCheck3(gl, p.program); } catch (_) {} });
    if (left.length) progLinkLater3(gl, ext, left);
  }, 500);
}
// Called at the top of Viewer3D.draw for a frame: false = keep the picture on screen and try again next frame.
// 0.64.741 (Ayden 2026-12-29: "Let's fix it a little then and adjust what loads in what priority and in steps"): clicking
// Realistic on Covered Bridge handed all ~30 of the room's new looks to the card in one go (the parts on screen, the ones
// behind the camera and the hardware hidden in shut cabinets alike) and the picture waited for the last of them, a burst
// of work on every core of the PC. Now it goes in steps, in this order:
//   1. the looks of the parts on screen, 8 at a time, each 8 built before the next 8 go; the picture waits for these only;
//   2. the shade's own looks (real3d.js aoPrep3), which the first frame used to build on the spot;
//   2b. the picture is drawn;
//   3. the rest of the room's looks (off screen, hidden inside cabinets), 4 at a time in the background, a pause between,
//      while the picture stays live; turning the camera onto a part whose look isn't handed over yet hands it over first;
//   4. then the room's whole-room draw behind the scenes (warmSoon: pictures, shadows, shade), as before;
// The finished picture is the same: only the order and the size of each step changed. A card that can't build looks side
// by side gets every new look in one go as before (it builds them on the spot either way).
function progGate3(v) {
  const now = performance.now(), w = v.progWait;
  if (v.progDirty && !(w && !w.bg)) {
    // Door swings and other moving frames ask for this every frame; looking every 200 ms is plenty.
    if (!v.progAt || now - v.progAt > 200 || v.progNow) {
      v.progDirty = false; v.progNow = false; v.progAt = now;
      if (!progExt3(v.renderer)) { progPrep3(v); v.progMore = false; }
      else { v.progMore = true; progNext3(v); }
    }
  } else if (v.progMore && !(w && !w.bg) && (!v.progAt || now - v.progAt > 200)) {
    // Still looks to hand over in the background: the camera turned onto a part not ready yet goes first.
    v.progAt = now; progNext3(v, true);
  }
  if (!progReady3(v)) return false;
  // A step on screen done: the next one at once (the picture waits for it too), or the background ones start.
  if (v.progMore && !v.progWait) { progNext3(v); if (v.progWait && !v.progWait.bg) return progReady3(v); }
  return true;
}
// The next step: the parts on screen first (the picture waits), else (unless onlyOn) a few of the rest in the background.
// Kept inside (8 on screen, 4 behind, 150 ms apart): the walk file carries these functions as text.
function progNext3(v, onlyOn) {
  const now = performance.now(), w = v.progWait;
  if (w && !w.bg) return;
  // progPrep3 gives an empty list only when every look left was already on the card: nothing to wait for.
  let list = progPrep3(v, { on: true, max: 8 });
  if (list && list.length) {
    // A background step still being built is waited for too (its looks may be on screen now).
    v.progWait = { list: w && w.bg ? w.list.concat(list) : list, t0: now };
    return;
  }
  if (w && w.bg) { if (!v.progBgT) progBg3(v); return; }
  // Then the shade's own looks (real3d.js aoPrep3): the next frame draws the shade.
  list = typeof aoPrep3 === 'function' ? aoPrep3(v) : null;
  // 0.64.745: and the shadows' own looks (shPrep3), which the first frame and the first cutaway wall built on the spot.
  const sh = typeof shPrep3 === 'function' ? shPrep3(v) : null;
  if (sh && sh.length) list = (list || []).concat(sh);
  if (list && list.length) { v.progWait = { list, t0: now }; return; }
  if (onlyOn) return;
  list = progPrep3(v, { max: 4 });
  if (!list || !list.length) { v.progMore = false; return; }
  v.progWait = { list, t0: now, bg: true };
  progBg3(v);
}
// 0.64.745 (Ayden 2026-12-29, home PC: Realistic "just freezes anytime i try to move the camera" on the first open
// after an update): with nothing built yet, 4 looks were still built on the spot, each holding up the whole app while
// the card built it (~1.5 s each on a slow build): the shadow pictures' depth looks (one per face side, and one for
// see-through cut-outs: three.js makes these inside its shadow pass, where compile() never looks) and the see-through
// look a cutaway wall takes when it hides (wallGhost3, swapped on only inside a frame). Here they are handed to the card
// ahead, with the same settings the shadow pass and the frame use, so the card builds them side by side with the rest.
// Only looks not handed over yet; the picture is the same (nothing drawn, only built).
const SH_LIT = new WeakSet();
function shPrep3(v) {
  const r = v.renderer, sc = v.scene, cam = v.cam; if (!r || !sc || !cam || !v.real || !r.shadowMap.enabled) return null;
  let shadows = false; sc.traverseVisible(o => { if (o.isLight && o.castShadow && !o.isPointLight) shadows = true; });
  if (!shadows) return null;
  // three.js draws the shadow pictures before it counts the frame's lights, so the shadow pass builds its looks with the
  // light count of the scene's last frame: none before the scene's first frame (SH_LIT, marked by Viewer3D.draw0). A look
  // three.js has built keeps it after that, so each is handed over once, with the count its first frame gives it.
  const lit = SH_LIT.has(sc);
  const seen = v.shSeen || (v.shSeen = new Set()), sig = [r.shadowMap.type, r.toneMapping, r.outputEncoding, r.localClippingEnabled].join('|');
  const SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
  const cut = m => r.localClippingEnabled && m.clippingPlanes && m.clippingPlanes.length;
  const depth = [], ghost = [];
  const shapeKey = o => { const a = (o.geometry && o.geometry.attributes) || {}; return o.type + (o.isInstancedMesh ? 1 : 0) + (o.isSkinnedMesh ? 1 : 0) + (a.uv ? 1 : 0); };
  // The shadow pass's look for a part (three.js WebGLShadowMap getDepthMaterial): the side flipped, the picture and
  // its cut-off only for a see-through cut-out.
  const addDepth = (o, m) => {
    if (!m || !m.visible || cut(m)) return;
    const side = m.shadowSide != null ? m.shadowSide : SIDE[m.side], at = (m.map || m.alphaMap) && m.alphaTest > 0, dm = m.displacementMap && m.displacementScale !== 0;
    const k = 'd|' + shapeKey(o) + side + (at ? '|a' + (m.map ? 1 : 0) + (m.alphaMap ? 1 : 0) : '') + (dm ? '|dm' : '') + (m.wireframe ? '|w' : '') + '|' + sig;
    if (seen.has(k)) return; seen.add(k);
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side, wireframe: !!m.wireframe });
    if (at) { d.map = m.map; d.alphaMap = m.alphaMap; d.alphaTest = m.alphaTest; }
    if (dm) { d.displacementMap = m.displacementMap; d.displacementScale = m.displacementScale; d.displacementBias = m.displacementBias; }
    depth.push([o, d]);
  };
  const ghostOk = typeof wallGhost3 === 'function' && typeof roomViewer !== 'undefined' && v === roomViewer;
  sc.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    if (o.castShadow) ms.forEach(m => addDepth(o, m));
    // A cutaway wall (view3d.js wallCut3): its parts take wallGhost3 of their face side while it hides.
    if (!ghostOk) return;
    let w = o; while (w && !w.userData.cut) w = w.parent;
    if (!w) return;
    const m0 = ms[0], g = wallGhost3(m0 && m0.side != null ? m0.side : THREE.FrontSide);
    if (o.castShadow) addDepth(o, g);
    const k = 'g|' + shapeKey(o) + g.uuid + g.version + (o.receiveShadow ? 1 : 0) + '|' + sig;
    if (!seen.has(k)) { seen.add(k); ghost.push([o, g]); }
  });
  if (!depth.length && !ghost.length) return null;
  const before = new Set(r.info.programs), keep = { rt: r.getRenderTarget(), chk: r.debug.checkShaderErrors };
  const px = Object.assign(Object.create(sc), { overrideMaterial: null });
  // Before the first frame: a stand-in light that casts a shadow but is no kind three.js counts (no lights, shadows on).
  const none = { isLight: true, castShadow: true, visible: true, layers: cam.layers };
  const go = (list, noLights) => { px.traverseVisible = noLights ? cb => cb(none) : sc.traverseVisible; px.traverse = cb => list.forEach(([o, m]) => { const m0 = o.material; o.material = m; try { cb(o); } finally { o.material = m0; } }); r.compile(px, cam); };
  try {
    r.debug.checkShaderErrors = false;
    // The shadow pass draws into the shadow picture (a target: plain colour encoding), the frame onto the screen.
    if (depth.length) { const t = v.shPrepRT || (v.shPrepRT = new THREE.WebGLRenderTarget(1, 1)); r.setRenderTarget(t); go(depth, !lit); }
    if (ghost.length) { r.setRenderTarget(null); go(ghost); }
  } catch (e) { console.warn('shPrep3', e); }
  finally { r.setRenderTarget(keep.rt); r.debug.checkShaderErrors = keep.chk; }
  return r.info.programs.filter(p => !before.has(p));
}
// The background steps go on by themselves (no frame is drawn for them): each waits for the last to be built.
function progBg3(v) {
  clearTimeout(v.progBgT);
  v.progBgT = setTimeout(() => {
    v.progBgT = 0;
    const w = v.progWait;
    if (!v.ok || !v.scene || v.lost || !w || !w.bg) return;
    if (v.progDirty) return;   // the next frame looks over the scene again
    progReady3(v); if (v.progWait === w) return progBg3(v);
    if (!v.progMore) return;
    // With the same lights as a frame (lightRig3), or the looks handed over would be for another light count.
    try { if (typeof lightRig3 === 'function') lightRig3(v); progNext3(v); }
    catch (e) { console.warn('progBg3', e); v.progMore = false; }
    finally { if (typeof lightRigOff3 === 'function') lightRigOff3(v); }
    // A step on screen (or new lights): a frame waits for it and looks again.
    if ((v.progDirty || (v.progWait && !v.progWait.bg)) && !v.raf) v.raf = v.win().requestAnimationFrame(() => { v.raf = 0; v.draw(true); });
  }, 150);
}

// Pictures not on the card yet (parts off screen, hidden parts) sent a few per frame, then done().
function texWarm3(v, done) {
  const r = v.renderer, list = [], seen = new Set();
  const tex = t => {
    if (!t || !t.isTexture || seen.has(t) || t.isRenderTargetTexture || t.isCubeTexture || !t.image || t.version < 1) return; seen.add(t);
    if (r.properties.get(t).__version !== t.version) list.push(t);
  };
  v.scene.traverse(o => [].concat(o.material || []).forEach(m => { if (m) ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'emissiveMap', 'bumpMap', 'lightMap', 'displacementMap'].forEach(k => tex(m[k])); }));
  if (!list.length) return done();
  const step = () => {
    if (!v.ok) return done();
    const t0 = performance.now();
    while (list.length && (performance.now() - t0 < 6)) { const t = list.shift(); try { if (r.properties.get(t).__version !== t.version) r.initTexture(t); } catch (_) {} }
    if (list.length) requestAnimationFrame(step); else done();
  };
  requestAnimationFrame(step);
}

// A helper thread for picture work. The made-up pictures (floor, wood, stone) are written by their own functions (pure
// pixel loops in view3d.js), sent to the thread as text; a stained veneer is read and recolored there. Anything that can't
// run there (an old browser, a page that forbids it) is done here like before.
const PICW = { w: null, n: 0, cb: {}, bad: false };
function picWorker3() {
  if (PICW.w || PICW.bad) return PICW.w;
  try {
    if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function') throw new Error('no worker');
    const fns = ['noise2', 'floorPixels', 'woodPixels', 'stonePixels', 'wallFinPixels'].map(n => typeof window[n] === 'function' ? window[n].toString() : '').join('\n');
    const src = `'use strict';\nconst hexRGB = ${hexRGB.toString()};\n${fns}\n` + `
const MAKE = { floorPixels: typeof floorPixels === 'function' ? floorPixels : null, woodPixels: typeof woodPixels === 'function' ? woodPixels : null, stonePixels: typeof stonePixels === 'function' ? stonePixels : null, wallFinPixels: typeof wallFinPixels === 'function' ? wallFinPixels : null };
onmessage = async e => {
  const q = e.data;
  try {
    let d;
    if (q.make) { d = new Uint8ClampedArray(q.w * q.h * 4); MAKE[q.make](d, q.w, q.h, ...q.args); }
    else {
      const bm = await createImageBitmap(q.blob), oc = new OffscreenCanvas(q.w, q.h), x = oc.getContext('2d');
      x.drawImage(bm, 0, 0, q.w, q.h); if (bm.close) bm.close();
      d = x.getImageData(0, 0, q.w, q.h).data;
      const L = q.lut; for (let i = 0; i < d.length; i += 4) { d[i] = L[0][d[i]]; d[i + 1] = L[1][d[i + 1]]; d[i + 2] = L[2][d[i + 2]]; }
    }
    postMessage({ id: q.id, d }, [d.buffer]);
  } catch (err) { postMessage({ id: q.id, err: String(err && err.message || err) }); }
};`;
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    w.onmessage = e => { const f = PICW.cb[e.data.id]; delete PICW.cb[e.data.id]; if (f) f(e.data); };
    w.onerror = () => { PICW.bad = true; const cbs = PICW.cb; PICW.cb = {}; Object.values(cbs).forEach(f => f({ err: 'worker failed' })); };
    PICW.w = w;
  } catch (_) { PICW.bad = true; }
  return PICW.w;
}
// Sends job q to the helper thread; done({ d } or { err }). False when there is no helper thread (do it here instead).
// A job with url: the picture is fetched here (the page's own way to its files) and handed over as it came.
function picWork3(q, done) {
  const w = picWorker3(); if (!w) return false;
  const id = ++PICW.n; LOADS.n++;
  PICW.cb[id] = res => { LOADS.n = Math.max(0, LOADS.n - 1); LOADS.at = performance.now(); done(res); };
  const send = m => { try { w.postMessage(m); } catch (e) { const f = PICW.cb[id]; delete PICW.cb[id]; if (f) f({ err: String(e) }); } };
  if (q.url) fetch(q.url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }).then(blob => send({ ...q, url: undefined, blob, id }), e => { const f = PICW.cb[id]; delete PICW.cb[id]; if (f) f({ err: String(e) }); });
  else send({ ...q, id });
  return true;
}
// A made-up picture w x h by maker (floorPixels / woodPixels / stonePixels / wallFinPixels with args): a canvas now, in its plain color
// (fill), with the real pixels put in once the helper thread has them; then every texture showing it is sent again.
// Same pixels as working them out here, which is what happens without a helper thread.
function lateCanvas3(w, h, maker, args, fill) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  const put = d => { const img = g.createImageData(w, h); img.data.set(d); g.putImageData(img, 0, 0); };
  const here = () => { const d = new Uint8ClampedArray(w * h * 4); window[maker](d, w, h, ...args); put(d); };
  g.fillStyle = 'rgb(' + hexRGB(fill).join(',') + ')'; g.fillRect(0, 0, w, h); cv.cdLate = true;
  const sent = picWork3({ make: maker, w, h, args }, res => {
    if (res.err) here(); else put(res.d);
    cv.cdLate = false;
    texPace3(w * h, () => canvasRefresh3(cv));
  });
  if (!sent) { here(); cv.cdLate = false; }
  return cv;
}
// Every texture that shows canvas cv (in a 3D view, or kept for the next build) is sent to the card again.
function canvasRefresh3(cv) {
  const hit = m => { if (m) ['map', 'bumpMap', 'roughnessMap', 'normalMap'].forEach(k => { const t = m[k]; if (t && t.image === cv) t.needsUpdate = true; }); };
  if (typeof matCache3 === 'object') Object.values(matCache3).forEach(hit);
  if (typeof grainAcross3 === 'function' && grainAcross3.c) grainAcross3.c.forEach(hit);
  if (typeof realFloor3 === 'function' && realFloor3.m) hit(realFloor3.m);
  if (typeof viewers !== 'undefined') viewers.forEach(v => { if (v && v.scene) v.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(hit); }); if (v && v.requestRender) v.requestRender(); });
}

/* 0.64.752 (Ayden 2026-12-30: "argyle froze the entire ... extension hub when opened for over 20 seconds"): the spare-moment
   warm-up of 0.64.506/0.64.696 (roomsWarm3) is gone. Right after a job opened, with the floor plan up, it built the
   Realistic looks of every room and of each Joined house (Argyle: 6 rooms + the house with 24 lights) on the graphics card.
   On the shop PC each of those looks took the card 2-3 s, and the card is shared by the whole hub window, so the hub stood
   still for over a minute (its shader cache got a new entry every 2-3 s from 12:31:50 to 12:33:09 while Argyle opened).
   A room's Realistic look is now built only when that room is shown in 3D, in the steps of 0.64.741 (what is on screen
   first, "Getting the look ready"). */
