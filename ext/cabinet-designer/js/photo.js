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

// The part of mesh x a clipped material shows, as new geometry in world inches. Each triangle is split along every plane
// into pieces that lie wholly on one side of each, and a piece stays when three.js would draw it: on the kept side of
// every plane, or (clipIntersection) of any plane. Positions, normals and UVs are carried over; material groups kept.
function photoClipGeo(P, x, planes, inter) {
  const g = x.geometry, pa = g.attributes.position; if (!pa) return null;
  const na = g.attributes.normal, ua = g.attributes.uv, M = x.matrixWorld, NM = new THREE.Matrix3().getNormalMatrix(M);
  const pl = planes.map(q => [q.normal.x, q.normal.y, q.normal.z, q.constant]);
  const dist = (p, q) => q[0] * p[0] + q[1] * p[1] + q[2] * p[2] + q[3];
  const vert = i => {
    const v = new THREE.Vector3().fromBufferAttribute(pa, i).applyMatrix4(M), o = [v.x, v.y, v.z];
    if (na) { const nn = new THREE.Vector3().fromBufferAttribute(na, i).applyMatrix3(NM).normalize(); o.push(nn.x, nn.y, nn.z); } else o.push(0, 0, 1);
    if (ua) o.push(ua.getX(i), ua.getY(i)); else o.push(0, 0);
    return o;
  };
  const lerp = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
  const split = (poly, q) => {
    const pos = [], neg = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], da = dist(a, q), db = dist(b, q);
      (da >= 0 ? pos : neg).push(a);
      if ((da >= 0) !== (db >= 0)) { const c = lerp(a, b, da / (da - db)); pos.push(c); neg.push(c); }
    }
    return [pos.length >= 3 ? pos : null, neg.length >= 3 ? neg : null];
  };
  const keep = poly => {
    const c = [0, 1, 2].map(k => poly.reduce((s2, p) => s2 + p[k], 0) / poly.length), ok = pl.map(q => dist(c, q) >= 0);
    return inter ? ok.some(Boolean) : ok.every(Boolean);
  };
  const idx = g.index, tri = (t, k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k), nTri = (idx ? idx.count : pa.count) / 3;
  const groups = g.groups.length ? g.groups : [{ start: 0, count: idx ? idx.count : pa.count, materialIndex: 0 }];
  const P3 = [], N3 = [], U2 = [], out = new P.BufferGeometry(); let at = 0;
  groups.forEach(gr => {
    const from = at;
    for (let t = Math.floor(gr.start / 3); t < Math.min(nTri, Math.floor((gr.start + gr.count) / 3)); t++) {
      let pieces = [[vert(tri(t, 0)), vert(tri(t, 1)), vert(tri(t, 2))]];
      for (const q of pl) pieces = pieces.flatMap(pc => split(pc, q).filter(Boolean));
      pieces.filter(keep).forEach(pc => { for (let i = 1; i < pc.length - 1; i++) [pc[0], pc[i], pc[i + 1]].forEach(v => { P3.push(v[0], v[1], v[2]); N3.push(v[3], v[4], v[5]); U2.push(v[6], v[7]); at++; }); });
    }
    if (at > from) out.addGroup(from, at - from, gr.materialIndex || 0);
  });
  if (!at) return null;
  out.setAttribute('position', new P.Float32BufferAttribute(P3, 3)); out.setAttribute('normal', new P.Float32BufferAttribute(N3, 3));
  if (ua) out.setAttribute('uv', new P.Float32BufferAttribute(U2, 2));
  if (!g.groups.length) out.clearGroups();
  return out;
}
// A doorway that leads nowhere in the picture (Ayden 2026-12-02, Blender render: "we either need to see through
// doorways or just black them out when its not connected") would show the yard behind the house. When the camera
// stands inside the room, each door or opening whose next room isn't drawn gets a dark box behind it, like an unlit
// hall. Doorways into a room that is drawn (joined or see-through) stay open. Look only: the job doesn't change.
function photoDoorBacks(P, v, root) {
  const walls = S.walls || []; if (!walls.length) return 0;
  const xs = walls.flatMap(w => [w.x1, w.x2]), ys = walls.flatMap(w => [w.y1, w.y2]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const c = v.cam.position, top = Math.max(...walls.map(w => +w.height || 96));
  if (c.x < Math.min(...xs) || c.x > Math.max(...xs) || c.z < Math.min(...ys) || c.z > Math.max(...ys) || c.y > top) return 0;
  const drawn = new Set(); v.root.traverse(o => { if (o.userData && o.userData.room) drawn.add(o.userData.room); });
  // 0.64.187: a doorway the 3D view already blacks out (fixtures.js fixtBlackout3) goes in as it is.
  const black = new Set(); v.root.traverse(o => { if (o.userData && o.userData.doorBlack) black.add(o.userData.doorBlack); });
  const dark = new P.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 1, side: P.DoubleSide });
  let n = 0;
  (S.fixtures || []).forEach(f => {
    if (!/^(door|opening)$/.test(f.kind) || black.has(f.id) || (f.leadsTo && drawn.has(f.leadsTo) && f.join !== false)) return;
    const w = wall(f.wall); if (!w) return;
    const g = wg(w), mid = (+f.off || 0) + f.w / 2, half = w.thick / 2;
    const pm = { x: w.x1 + g.u.x * mid, y: w.y1 + g.u.y * mid };
    // 0.64.740 (Ayden 2026-12-29, Argyle Kitchen in Blender: the left of the picture black, a dark wall along the island):
    // the side the box goes was "away from the middle of the room's box", wrong in a room that isn't a rectangle. The
    // Argyle Kitchen is the whole floor (great room, stairs, mudroom nook): the 222" Walkway is inside it with room on
    // both sides, and the back door's nook lies past the middle, so both boxes stood in the kitchen, one round the
    // camera. Now the room's side comes from its walls, as the 3D view finds it (wallSideIn3, view3d.js: a line out
    // from the doorway crosses the room's walls an odd number of times on the inside). Room on both sides: an opening
    // inside the room, nothing goes behind it (the 3D view shows straight through it too). Neither side (a wall
    // standing alone): the side away from the middle, as before.
    const inP = typeof wallSideIn3 === 'function' ? wallSideIn3(w, g, pm.x, pm.y, 1) : 0, inN = typeof wallSideIn3 === 'function' ? wallSideIn3(w, g, pm.x, pm.y, -1) : 0;
    if (inP && inN) return;
    const s = inP !== inN ? (inP ? -1 : 1) : (cx - pm.x) * g.n.x + (cy - pm.y) * g.n.y > 0 ? -1 : 1;
    const pad = 6, D = 48, z0 = Math.max(-1, (+f.elev || 0) - 1), z1 = (+f.elev || 0) + f.h + pad;
    const at = (a, d) => wallPt(w, g, s, a, half + d), pts = [];
    const quad = (A, B, C, Dq) => pts.push(A, B, C, A, C, Dq);
    const p3 = (a, d, z) => { const q = at(a, d); return [q.x, z, q.y]; };
    const a0 = (+f.off || 0) - pad, a1 = (+f.off || 0) + f.w + pad;
    quad(p3(a0, D, z0), p3(a1, D, z0), p3(a1, D, z1), p3(a0, D, z1));      // back
    quad(p3(a0, 0, z0), p3(a0, D, z0), p3(a0, D, z1), p3(a0, 0, z1));      // sides
    quad(p3(a1, 0, z0), p3(a1, D, z0), p3(a1, D, z1), p3(a1, 0, z1));
    quad(p3(a0, 0, z0), p3(a1, 0, z0), p3(a1, D, z0), p3(a0, D, z0));      // floor
    quad(p3(a0, 0, z1), p3(a1, 0, z1), p3(a1, D, z1), p3(a0, D, z1));      // top
    const geo = new P.BufferGeometry(); geo.setAttribute('position', new P.Float32BufferAttribute(pts.flat(), 3)); geo.computeVertexNormals();
    const m = new P.Mesh(geo, dark); m.name = 'Doorway (leads nowhere)'; root.add(m); n++;
  });
  return n;
}
// The four upright planes round the walls (floorIn, plan inches in the floor's parent space) in world space, facing in.
function photoFloorPlanes(x) {
  const [x0, y0, x1, y1] = x.userData.floorIn, par = x.parent || x, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const W = (a, b) => par.localToWorld(new THREE.Vector3(a, 0, b)), c = W(cx, cy);
  const pts = [W(x0, y0), W(x1, y0), W(x1, y1), W(x0, y1)];
  return pts.map((a, i) => {
    const b = pts[(i + 1) % 4], n = new THREE.Vector3(-(b.z - a.z), 0, b.x - a.x).normalize();
    if (n.dot(c.clone().sub(a)) < 0) n.negate();
    return new THREE.Plane().setFromNormalAndCoplanarPoint(n, a);
  });
}
// Copies what the 3D view shows into a scene for the path tracer. Returns { scene, camera, sunUp }.
function photoScene(P, v, o = {}) {
  // 0.64.259: Photo render and Blender use the job's real light, not Steady light (real3d.js): it is put back for them.
  if (typeof steadyOn3 === 'function' && steadyOn3(v)) {
    STEADY.hold = true; v.fitShadow(); v.root.updateMatrixWorld(true);
    try { return photoScene(P, v, o); } finally { STEADY.hold = false; v.fitShadow(); v.requestRender(); }
  }
  const IN = 0.0254, root = new P.Group(); root.scale.setScalar(IN);
  const scene = new P.Scene(); scene.add(root);
  const texs = new Map(), mats = new Map(), geos = new Map();
  const tex = (t, data) => {
    if (!t) return null; if (texs.has(t)) return texs.get(t);
    // 0.64.411: a picture with shade baked in for the live view (wall stone) has an unshaded one for traced light.
    const raw = !o.ar && !data && typeof WD_TRACED === 'object' && t.source && WD_TRACED.get(t.source);
    const img = raw || photoImg(t); if (!img) { texs.set(t, null); return null; }
    const n = new P.Texture(img); n.needsUpdate = true; n.colorSpace = data ? P.NoColorSpace : P.SRGBColorSpace;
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
    else if (glow) {
      n = new P.MeshStandardMaterial({ color: 0x000000, emissive: m.color.clone().getHex(), emissiveIntensity: 1.2, roughness: 1 });
      // 0.64.516: a glow is a lit bulb or a can's trim; Blender makes it as bright as a real bulb (cd_kind 'bulb').
      n.userData.cd_kind = 'bulb';
    }
    else {
      n = new P.MeshStandardMaterial({
        color: m.color ? m.color.getHex() : 0xffffff, map: tex(m.map), roughness: m.roughness ?? 0.8, metalness: m.metalness ?? 0,
        bumpMap: tex(m.bumpMap, true), bumpScale: m.bumpScale ?? 1, alphaMap: tex(m.alphaMap, true), alphaTest: m.alphaTest || 0,
        normalMap: tex(m.normalMap, true), roughnessMap: tex(m.roughnessMap, true),
        side: m.side === THREE.DoubleSide ? P.DoubleSide : m.side === THREE.BackSide ? P.BackSide : P.FrontSide,
      });
      if (m.isMeshBasicMaterial) n.roughness = 1;
      // 0.64.411: what the surface is, for the Blender add-on's finishes (glTF material extras).
      if (m.userData && m.userData.surfKind) n.userData.cd_kind = m.userData.surfKind;
      // 0.64.510: a painted wall's finish and paint, so Blender draws plaster as its own untiled surface.
      if (m.userData && m.userData.wallFin) { n.userData.cd_wall = m.userData.wallFin; n.userData.cd_paint = m.userData.paint || ''; }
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
  // 0.64.537 (Ayden 2026-12-17, Scullery in Blender: black band over the curtains and the tall cabinets, black squares and
  // stripes by the doorway): Walk joins the pieces that never move into one drawing copy each (walkBatch, walk3d.js) and
  // moves the pieces themselves to a layer the camera doesn't draw. Both went into the file, every face twice in the
  // same place, and each copy shaded the other black in Blender (and the Photo render). Only what the camera draws goes in.
  const shown = obj => { if (obj.isMesh && !v.cam.layers.test(obj.layers)) return false; for (let x = obj; x; x = x.parent) { if (x === v.scene) return true; if (!x.visible && !(inside && x.userData && x.userData.cut)) return false; } return true; };
  v.scene.updateMatrixWorld(true);
  const camY = v.cam.getWorldPosition(new THREE.Vector3()).y;
  let n = 0;
  // 0.64.533 (Ayden 2026-12-17, Covered Bridge View 1 in Blender: the dining's wall to the kitchen came out black, and
  // black squares over the scullery doorway): joined rooms share a wall line, each room drawing its own wall there. One
  // room's copy can hide (the camera looks through it from its back) while the other room's stands. The hidden copy
  // still stood in Blender to keep the sky out, so it lay over the standing wall's face, invisible but shading it from
  // every lamp: a black, speckled wall. A hidden wall piece that lies inside a standing wall (within STAND_TOL) is left
  // out: the standing wall already keeps the sky out there.
  const STAND_TOL = 3, stand = [];
  if (inside) v.scene.traverse(x => {
    if (!x.isMesh || !x.geometry || x.userData.mat0 || !shown(x)) return;
    let w = false; for (let a = x; a; a = a.parent) if (a.userData && a.userData.cut && a.userData.cut.nx != null) { w = !a.userData.hid; break; }
    if (w) { const b = new THREE.Box3().setFromObject(x); if (!b.isEmpty()) stand.push(b.expandByScalar(STAND_TOL)); }
  });
  const inStanding = x => { const b = new THREE.Box3().setFromObject(x); return !b.isEmpty() && stand.some(s => s.containsBox(b)); };
  // 0.64.540: Pure black and photo backgrounds (pano.js). The black dome and the photo sphere stay out (the photo
  // becomes the sky below, sharp and lighting the room; Blender keeps its own sky).
  let pano = null;
  v.scene.traverse(x => {
    if (!x.isMesh || x.isSprite || !shown(x) || !x.geometry) return;
    const lk = x.userData && x.userData.land;
    if (lk === 'black' || lk === 'pano') { if (lk === 'pano' && x.material && x.material.map) pano = x; return; }
    // 0.64.358: the iPhone AR file (arexport.js) takes only some of the meshes (o.keep).
    if (o.keep && !o.keep(x)) return;
    // 0.64.285 (Ayden 2026-12-07, Blender: "keeps adding global light" in a closed four-wall room): a wall hidden because the
    // camera looks through it (wallCut3) wears an invisible stand-in, so it was left out and the sky poured in where it
    // stood. With the camera inside it stands again in its own material, tagged so Blender hides it from the camera only.
    const hid = inside && x.userData.mat0 ? x.userData.mat0 : null;
    if (hid && stand.length && inStanding(x)) return;
    const ms = [].concat(hid || x.material);
    if (ms.some(m => !m || m.visible === false || m.colorWrite === false)) return;
    let clip = ms.find(m => m.clippingPlanes && m.clippingPlanes.length);
    // 0.64.293 (Ayden 2026-12-07: "the void and extra flooring would just be nothing ... no light came from those"):
    // for Blender the floor ends under the walls (floorIn, view3d.js), not 10 feet past them.
    if (o.blender && x.userData.floorIn && !clip) clip = { clippingPlanes: photoFloorPlanes(x), clipIntersection: false };
    // 0.64.166: seen from above, the ceiling stays out (the live view only shows it from below; the path tracer would
    // show it from above as a hazy lid over the room).
    if (!inside && camY > -1e9) { for (let a = x; a; a = a.parent) if (a.userData && a.userData.isCeil) { if (camY > new THREE.Box3().setFromObject(x).max.y - 0.5) return; break; } }
    // 0.64.182: the next room seen through a doorway is drawn cut to the opening (clipping planes). The path tracer and
    // Blender can't clip, so its surfaces are cut here instead (in world inches), and it shows through the doorway.
    // 0.64.361: wall stone on a 1/4" grid with its sharp shape (the live view uses 1/2", softened), so every joint is real.
    // The iPhone AR file keeps the live 1/2" stone (a phone file stays light).
    const fine = !clip && !o.ar && x.userData && x.userData.wallDetail && typeof wdFineGeo === 'function' ? wdFineGeo(x) : null;
    const g = clip ? photoClipGeo(P, x, clip.clippingPlanes, !!clip.clipIntersection) : geo(fine || x.geometry); if (!g) return;
    // 0.64.464: the trims and bulbs of lights switched off (lights.js) are plain, not glowing (Steady light leaves them lit live).
    const swOff = typeof walkLgIsOff === 'function' && walkLgIsOff(x);
    const nm = ms.map(m => swOff && m && x.userData.shadeGlow ? Object.assign(mat(m).clone(), { emissiveIntensity: 0 }) : swOff && m && m.isMeshBasicMaterial && m.toneMapped === false ? (photoScene.off || (photoScene.off = new P.MeshStandardMaterial({ color: 0xe8e6e1, roughness: 0.6 }))) : swOff && m && m.blending === THREE.AdditiveBlending ? null : mat(m)); if (nm.every(m => !m)) return;
    const mesh = new P.Mesh(g, Array.isArray(hid || x.material) ? nm.map(m => m || new P.MeshStandardMaterial({ visible: false })) : nm[0]);
    mesh.matrixAutoUpdate = false; if (!clip) mesh.matrix.fromArray(x.matrixWorld.elements); root.add(mesh); n++;
    if (o.blender && x.userData.floorIn) mesh.userData.cd_floor = 1; // 0.64.411: Blender's floor finish
    // 0.64.573: a cabinet's own surfaces (fronts, boxes, panels, toes; not pulls, glass or tops) set the picture's
    // exposure (photoMatchK below; Blender reads cd_cab in its add-on).
    if (!hid && nm.some(photoCabSurf)) for (let a = x; a; a = a.parent) if (a.userData && a.userData.cabId) { mesh.userData.cd_cab = 1; break; }
    if (hid) { mesh.userData.cd_hide = 1; mesh.name = 'Wall in front (hidden from the camera)'; }
    // 0.64.295 (Ayden 2026-12-07: "some of the molding there is like black voids"): only the room's shell (walls, what is in
    // them, the ceiling) is seen through from behind in Blender, as in the 3D view; everything else shows both sides.
    else if (o.blender) for (let a = x; a; a = a.parent) if (a.userData && (a.userData.cut || a.userData.isCeil)) { mesh.userData.cd_shell = 1; break; }
    // Tags for the Blender add-on (glTF extras): the app's painted outdoors (sky dome, far and near ground, trees) is
    // swapped for Blender's real sky there.
    for (let a = x; a; a = a.parent) if (a.userData && a.userData.land && a.userData.land !== 'root') { mesh.userData.cd_land = String(a.userData.land); mesh.name = 'Outdoors ' + a.userData.land; break; }
    if (x.userData && x.userData.wallDetail) mesh.name = 'Wall stone';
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
      // 0.64.308: the can's own beam (CAN_BEAM, was cut at 1.2 here) from its trim, not a point, so shadows are soft.
      const can = x.userData.puck && typeof CAN_BEAM === 'object';
      const s = new P.SpotLight(x.color.getHex(), k, 0, can ? CAN_BEAM.angle : Math.min(x.angle, 1.2), x.penumbra, 2);
      if (can) s.radius = CAN_BEAM.r * IN;
      const t = new P.Vector3().setFromMatrixPosition(x.target.matrixWorld).multiplyScalar(IN);
      s.position.copy(p); s.target.position.copy(t); scene.add(s, s.target);
    } else { const s = new P.PointLight(x.color.getHex(), k, 0, 2); s.position.copy(p); scene.add(s); }
  };
  // 0.64.285: the 3D bar's Lights off too (with Steady light on, the 3D view never dims the lamps, so WALK.darkOn is off).
  const darkLamps = (typeof WALK === 'object' && WALK.darkOn) || (!(typeof WALK === 'object' && WALK.on) && typeof lightsOffNow === 'function' && lightsOffNow());
  v.scene.traverse(x => {
    // 0.64.464: and lamps on a light switch that is off (lights.js), Steady light on or not.
    if (!x.isLight || !shown(x) || darkLamps || (typeof walkLgIsOff === 'function' && walkLgIsOff(x))) return;
    const u = x.userData;
    if (u.winSky || u.winBounce || x.isAmbientLight || x.isHemisphereLight || x.isDirectionalLight) return;
    // 0.64.204: a light at 0 Strength (Lights tab) stays off here too.
    if (!(x.intensity > 0.001)) return;
    // Cans: each stands for its share of the room's cans (as in the live look), about 650 lumens each.
    if (x.isSpotLight && u.puck) lamp(x, 1.6 * (u.k0 || x.intensity) / (typeof CAN_K === 'object' ? CAN_K.k : 1.8));
    else if (x.isSpotLight || x.isPointLight) lamp(x, 0.9 * Math.min(6, x.intensity)); // 0.64.204: up to 300% Strength (was capped at 2)
  });
  // The sky: a soft blue overhead going pale at the horizon by day, deep blue at night. The ground below the horizon
  // is the warm grey of a yard or street.
  // 0.64.166 (Ayden 2026-12-01: "looks real grainy", an evening view from outside the room came out dim on a dark
  // grey backdrop): a view from outside the room (a cutaway, like the live 3D) is lit like a showroom: the sky is at
  // least a bright overcast day whatever the hour, and the backdrop is left out here and laid in at the end in the
  // live view's light colour, so the room sits on the same plain backdrop as in the 3D view.
  if (!o.ar) photoDoorBacks(P, v, root);
  // 0.64.191: Lights only (the 3D view's Light pick) is night from outside the room too: no showroom sky.
  const sk = inside || (typeof noDayNow === 'function' && noDayNow()) ? day : Math.max(day, 0.75);
  const sky = new P.GradientEquirectTexture(64);
  const top = new P.Color(0x6f95c8).lerp(new P.Color(0x0b1020), 1 - sk);
  sky.topColor.copy(top).multiplyScalar(1.1 * Math.max(0.02, sk)); sky.bottomColor.copy(new P.Color(0x6d665c)).multiplyScalar((inside ? 0.35 : 0.6) * Math.max(0.02, sk));
  sky.exponent = 2; sky.update();
  scene.environment = sky; scene.environmentIntensity = 1;
  scene.background = inside ? sky : null; scene.backgroundIntensity = 1;
  // The photo round the room: the sky and ground it shows light the room, are what the windows look out on, and (as
  // in the 3D view) are round the room seen from outside too.
  const black = typeof realBlack3 === 'function' && realBlack3(v);
  if (pano && !o.blender && !o.ar) {
    const e = photoPano(P, pano, sk);
    if (e) { scene.environment = e; scene.environmentIntensity = 1; scene.background = e; if ('environmentRotation' in scene) { scene.environmentRotation.y = pano.rotation.y; if (scene.backgroundRotation) scene.backgroundRotation.y = pano.rotation.y; } }
  }
  if (black) scene.background = null;
  const c = v.cam, cam = c.isOrthographicCamera ? new P.OrthographicCamera(c.left / c.zoom, c.right / c.zoom, c.top / c.zoom, c.bottom / c.zoom, c.near, c.far * IN + 100) : new P.PerspectiveCamera(c.fov, c.aspect, 0.05, 2000);
  cam.position.copy(c.position).multiplyScalar(IN); cam.quaternion.copy(c.quaternion);
  if (c.isOrthographicCamera) { cam.left *= IN; cam.right *= IN; cam.top *= IN; cam.bottom *= IN; cam.near = 0.01; cam.far = 5000; cam.position.add(new P.Vector3(0, 0, 1).applyQuaternion(cam.quaternion).multiplyScalar(40)); }
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  return { scene, camera: cam, meshes: n, day, inside, black };
}
// 0.64.540: a photo background (pano.js) as the path tracer's sky: its picture back to light (linear) at 2048 across,
// as bright as the photo is in the live view at this hour.
function photoPano(P, mesh, k) {
  try {
    const img = mesh.material.map.image, W = Math.min(2048, img.width), H = Math.round(W / 2);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.drawImage(img, 0, 0, W, H);
    const px = g.getImageData(0, 0, W, H).data, f = new Float32Array(W * H * 4), c = mesh.material.color, lin = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 255; lin[i] = x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }
    const m = [c.r, c.g, c.b].map(x => x * 1.4 * Math.max(0.05, k));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, o = ((H - 1 - y) * W + x) * 4;
      f[o] = lin[px[i]] * m[0]; f[o + 1] = lin[px[i + 1]] * m[1]; f[o + 2] = lin[px[i + 2]] * m[2]; f[o + 3] = 1;
    }
    const t = new P.DataTexture(f, W, H, P.RGBAFormat, P.FloatType);
    t.mapping = P.EquirectangularReflectionMapping; t.minFilter = t.magFilter = P.LinearFilter; t.wrapS = P.RepeatWrapping; t.needsUpdate = true;
    return t;
  } catch (e) { console.warn('photo background skipped', e); return null; }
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
  // 0.64.532 (Ayden 2026-12-17: stopping a Photo render "froze it for a little while"): Stop before the first pass
  // still made the picture: it waited for the path tracer's shaders (about 2 s held) and cleaned up an empty picture.
  // Now the room is got ready in steps with a frame between (so a Stop or Close click is seen), and a render stopped
  // before its first whole pass ends there with nothing made (null). Stopped later, it keeps the passes it has.
  const halt = () => !!(opts.stop && opts.stop()), frame = () => new Promise(res => requestAnimationFrame(res));
  if (halt()) return null;
  const W = Math.round(opts.width || 1600), H = Math.round(opts.height || W * (v.host.clientHeight / Math.max(1, v.host.clientWidth)) || 900);
  const cv = opts.canvas || document.createElement('canvas'); cv.width = W; cv.height = H;
  const r = new P.WebGLRenderer({ canvas: cv, antialias: false, preserveDrawingBuffer: true, alpha: false });
  r.setPixelRatio(1); r.setSize(W, H, false);
  r.toneMapping = P.AgXToneMapping; r.toneMappingExposure = 1; r.outputColorSpace = P.SRGBColorSpace;
  const { scene, camera, day, inside, black } = photoScene(P, v, { inside: photoInside(v) });
  if (camera.isPerspectiveCamera) { camera.aspect = W / H; camera.updateProjectionMatrix(); }
  else { const h = (camera.top - camera.bottom) / 2, cx = (camera.left + camera.right) / 2; camera.left = cx - h * W / H; camera.right = cx + h * W / H; camera.updateProjectionMatrix(); }
  // The live view's backdrop (a view from outside the room sits on it, as in the 3D view).
  const bg = new P.Color(inside || black ? 0x000000 : 0xe4e1db);
  r.setClearColor(bg, 1);
  // The surfaces seen at each pixel (colour, facing, place), drawn once before the light is worked out: the clean-up at
  // the end uses them to smooth the grain only across the same surface, so edges, wood grain and door profiles stay sharp.
  let gb = {}, pt = null;
  const free = () => { Object.values(gb).forEach(t => t && t.dispose && t.dispose()); pt && pt.dispose && pt.dispose(); r.dispose(); r.forceContextLoss && r.forceContextLoss(); };
  await frame(); if (halt()) { free(); return null; }
  gb = photoSurfaces(P, r, scene, camera, W, H);
  await frame(); if (halt()) { free(); return null; }
  // 0.64.573: the cabinets' own colours, seen from the camera (photoMatch).
  const cabs = photoCabColors(P, r, scene, camera, W, H);
  await frame(); if (halt()) { free(); return null; }
  pt = new P.WebGLPathTracer(r);
  pt.renderToCanvas = true; pt.minSamples = 1; pt.renderDelay = 0; pt.fadeDuration = 0; pt.rasterizeScene = false; pt.dynamicLowRes = false;
  pt.bounces = 5; pt.filterGlossyFactor = 1; pt.textureSize.set(1024, 1024); pt.tiles.set(2, 2); pt.multipleImportanceSampling = true;
  pt.setScene(scene, camera);
  photoClampPaths(pt);
  const want = opts.samples || PHOTO.samples, maxMs = (opts.maxSec || PHOTO.maxSec) * 1000;
  let exposed = false, t0 = performance.now();
  // 0.64.299 (Ayden 2026-12-08, Connole cover "only did half the screen", very grainy): the picture is drawn in tiles
  // (2 x 2, top row first) and the clock ran while the path tracer was still getting its shaders ready, so on a big room
  // time ran out partway through the first pass: the bottom half was never drawn. The clock now starts once it is ready,
  // and a picture always ends on a whole pass (every tile drawn as often as the others), at least one.
  const whole = () => Math.abs(pt.samples - Math.round(pt.samples)) < 1e-3;
  try {
    for (const tw = performance.now(); pt.isCompiling && performance.now() - tw < 180000;) {
      if (halt()) return null;
      pt.renderSample(); await frame();
    }
    t0 = performance.now();
    while (pt.samples < want && (performance.now() - t0 < maxMs || pt.samples < 1 || !whole())) {
      if (halt()) { if (opts.closed && opts.closed()) return null; if (!(pt.samples >= 1)) return null; break; }
      pt.renderSample();
      // After a few passes, set the exposure from how bright the picture is (a camera's auto exposure), a little
      // brighter than average so a room reads light and airy.
      if (!exposed && pt.samples >= 6) { exposed = true; r.toneMappingExposure = photoExposure(P, r, pt.target, day, cabs); if (PHOTO.debug) console.warn('photo exposure', r.toneMappingExposure, 'day', day); }
      if (opts.onProgress) opts.onProgress(Math.floor(pt.samples), want, performance.now() - t0);
      await frame();
    }
    photoFinish(P, r, pt.target, W, H, gb, camera, bg);
    return cv.toDataURL('image/jpeg', 0.92);
  } finally { free(); }
}
// One light path that happens to find a small bright spot (a can seen in a shiny floor, the sun off a top) can be
// hundreds of times brighter than the pixel's true value; it takes thousands of passes to average out and shows as a
// coloured speck. Each path's light is capped, so those specks never appear (the picture is a touch less sparkly).
const PHOTO_CLAMP = 6.0;
function photoClampPaths(pt) {
  try {
    const m = pt._pathTracer && pt._pathTracer.material; if (!m || !m.fragmentShader || /PHOTO_CLAMP/.test(m.fragmentShader)) return;
    m.fragmentShader = m.fragmentShader
      .replace('gl_FragColor.a = backgroundAlpha;', 'gl_FragColor.a = backgroundAlpha; if ( backgroundAlpha < 0.5 ) gl_FragColor.rgb = vec3( 0.0 );')
      .replace('gl_FragColor.a *= opacity;', `{ float PHOTO_CLAMP_m = max( gl_FragColor.r, max( gl_FragColor.g, gl_FragColor.b ) ); if ( PHOTO_CLAMP_m > ${PHOTO_CLAMP.toFixed(1)} ) gl_FragColor.rgb *= ${PHOTO_CLAMP.toFixed(1)} / PHOTO_CLAMP_m; }
					gl_FragColor.a *= opacity;`);
    m.needsUpdate = true;
  } catch (e) { console.warn('photo clamp skipped', e); }
}
// The surface buffers: colour (drawn at twice the size so edges come out smooth), and facing + place in metres.
function photoSurfaces(P, r, scene, camera, W, H) {
  const out = {};
  try {
    const mk = (w, h, type) => new P.WebGLRenderTarget(w, h, { type, depthBuffer: true, minFilter: P.LinearFilter, magFilter: P.LinearFilter });
    out.alb = mk(W * 2, H * 2, P.HalfFloatType); out.nrm = mk(W, H, P.HalfFloatType); out.pos = mk(W, H, P.FloatType);
    out.nrm.texture.minFilter = out.nrm.texture.magFilter = P.NearestFilter; out.pos.texture.minFilter = out.pos.texture.magFilter = P.NearestFilter;
    const keep = [], hide = [];
    scene.traverse(o => { if (o.isMesh) keep.push([o, o.material]); });
    const flat = m => {
      if (!m || m.visible === false) return null;
      // Glass and glows: kept at white, so the clean-up leaves what is seen through them or their glow alone.
      const plain = m.transmission > 0 || (m.emissive && m.emissiveIntensity > 0 && m.emissive.getHex() !== 0);
      return new P.MeshBasicMaterial({ color: plain ? 0xffffff : m.color, map: plain ? null : m.map, side: P.DoubleSide, alphaTest: m.alphaTest || 0, alphaMap: m.alphaMap || null, transparent: false });
    };
    const made = [];
    keep.forEach(([o, m]) => { const nm = Array.isArray(m) ? m.map(flat) : flat(m); (Array.isArray(nm) ? nm : [nm]).forEach(x => x && made.push(x)); if (!nm || (Array.isArray(nm) && nm.every(x => !x))) { hide.push(o); o.visible = false; } else o.material = Array.isArray(nm) ? nm.map(x => x || new P.MeshBasicMaterial({ visible: false })) : nm; });
    const bg = scene.background, env = scene.environment; scene.background = null; scene.environment = null;
    const cc = r.getClearColor(new P.Color()), ca = r.getClearAlpha();
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(out.alb); r.clear(); r.render(scene, camera);
    keep.forEach(([o, m]) => { o.material = m; });
    const sh = which => new P.ShaderMaterial({ side: P.DoubleSide, vertexShader: 'varying vec3 vN; varying vec3 vP; void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: which === 'n' ? 'varying vec3 vN; varying vec3 vP; void main() { vec3 n = dot(vN, vN) > 1e-12 ? normalize(vN) : normalize(cross(dFdx(vP), dFdy(vP))); if (any(isnan(n))) n = vec3(0.0, 1.0, 0.0); gl_FragColor = vec4(gl_FrontFacing ? n : -n, 1.0); }' : 'varying vec3 vP; void main() { gl_FragColor = vec4(vP, 1.0); }' });
    const ns = sh('n'), ps = sh('p');
    scene.overrideMaterial = ns; r.setRenderTarget(out.nrm); r.clear(); r.render(scene, camera);
    scene.overrideMaterial = ps; r.setRenderTarget(out.pos); r.clear(); r.render(scene, camera);
    scene.overrideMaterial = null; ns.dispose(); ps.dispose(); made.forEach(m => m.dispose());
    hide.forEach(o => { o.visible = true; });
    scene.background = bg; scene.environment = env;
    r.setRenderTarget(null); r.setClearColor(cc, ca);
  } catch (e) { console.warn('photo surfaces skipped', e); Object.values(out).forEach(t => t && t.dispose()); return {}; }
  return out;
}
// The finished picture, cleaned:
//  1. a lone pixel much brighter than everything round it (a "firefly") takes its neighbours' value;
//  2. the light falling on each pixel (its colour divided out) is smoothed five times over growing distances, each
//     time only from neighbours on the same surface (same facing, same plane) with a similar light, so shadows and
//     edges stay sharp and the grain goes (the edge-avoiding a-trous filter used by real-time path tracers);
//  3. the colour goes back on (so wood grain and printed detail are as sharp as the textures), then the camera's
//     exposure and tone curve, and a view from outside the room is laid on the live view's backdrop.
const PHOTO_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const PHOTO_FF = `uniform sampler2D map; varying vec2 vUv;
vec3 un(vec4 c) { return c.a > 0.001 ? c.rgb / c.a : vec3(0.0); }
void main() {
  vec2 px = 1.0 / vec2(textureSize(map, 0)); vec4 c0 = texture2D(map, vUv); vec3 c = un(c0); float lc = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float mx = 0.0; vec3 sum = vec3(0.0); float n = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { if (x == 0 && y == 0) continue; vec4 q0 = texture2D(map, vUv + vec2(x, y) * px); if (q0.a < 0.5) continue; vec3 q = un(q0); mx = max(mx, dot(q, vec3(0.2126, 0.7152, 0.0722))); sum += q; n += 1.0; }
  gl_FragColor = vec4(n > 0.0 && lc > 2.5 * mx + 1e-4 ? sum / n : c, c0.a);
}`;
const PHOTO_DEMOD = `uniform sampler2D map; uniform sampler2D alb; uniform sampler2D nrm; varying vec2 vUv;
void main() { vec4 c = texture2D(map, vUv); vec4 a = texture2D(alb, vUv); float g = texture2D(nrm, vUv).a;
  gl_FragColor = g > 0.5 ? vec4(c.rgb / max(a.rgb / max(a.a, 0.001), vec3(0.03)), c.a) : c; }`;
const PHOTO_ATROUS = `uniform sampler2D map; uniform sampler2D nrm; uniform sampler2D pos; uniform float step; uniform float cPhi; uniform float expo;
uniform vec3 camPos; uniform float foot; uniform float ortho; varying vec2 vUv;
void main() {
  vec2 px = 1.0 / vec2(textureSize(map, 0)); vec4 c = texture2D(map, vUv); vec4 n4 = texture2D(nrm, vUv);
  if (n4.a < 0.5) { gl_FragColor = c; return; }
  vec3 n = n4.xyz, p = texture2D(pos, vUv).xyz;
  if (any(isnan(c.rgb)) || any(isinf(c.rgb))) c.rgb = vec3(0.0);
  float fp = ortho > 0.5 ? foot : foot * length(p - camPos), tol = fp * (1.5 + step);
  const float k[3] = float[3](0.375, 0.25, 0.0625);
  vec3 sum = vec3(0.0); float ws = 0.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 uv = vUv + vec2(x, y) * px * step; vec4 nq = texture2D(nrm, uv); if (nq.a < 0.5) continue;
    vec4 cq = texture2D(map, uv); vec3 pq = texture2D(pos, uv).xyz;
    float wn = pow(max(0.0, dot(n, nq.xyz)), 32.0);
    float dp = dot(n, pq - p), wp = exp(-dp * dp / (tol * tol));
    // light differs by more than the grain would explain: an edge of a shadow or a highlight (relative, so it works the
    // same in a dark room or a sunny one)
    float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)), lq = dot(cq.rgb, vec3(0.2126, 0.7152, 0.0722));
    float rd = abs(lq - l) / max(1e-4, 0.5 * (l + lq)); float wc = exp(-rd * rd / cPhi);
    float w = k[abs(x)] * k[abs(y)] * wn * wp * wc;
    if (!(w >= 0.0) || any(isnan(cq.rgb)) || any(isinf(cq.rgb))) continue;
    sum += cq.rgb * w; ws += w;
  }
  gl_FragColor = vec4(ws > 1e-6 ? sum / ws : c.rgb, c.a);
}`;
const PHOTO_OUT = `uniform sampler2D map; uniform sampler2D raw; uniform sampler2D alb; uniform sampler2D nrm; uniform vec3 bg; uniform float useBg; varying vec2 vUv;
void main() {
  vec4 c = texture2D(map, vUv); vec4 a = texture2D(alb, vUv); float g = texture2D(nrm, vUv).a;
  vec3 col = g > 0.5 ? c.rgb * max(a.rgb / max(a.a, 0.001), vec3(0.03)) : texture2D(raw, vUv).rgb;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  if (useBg > 0.5) gl_FragColor.rgb = mix(bg, gl_FragColor.rgb, clamp(c.a, 0.0, 1.0));
}`;
function photoFinish(P, r, target, W, H, gb, camera, bg) {
  const quads = [], rts = [];
  try {
    const q = (fs, uniforms, toneMapped = false) => { const f = new P.FullScreenQuad(new P.ShaderMaterial({ uniforms, vertexShader: PHOTO_VS, fragmentShader: fs, toneMapped, blending: P.NoBlending, depthTest: false, depthWrite: false })); quads.push(f); return f; };
    const rt = () => { const t = new P.WebGLRenderTarget(W, H, { type: P.HalfFloatType, depthBuffer: false }); rts.push(t); return t; };
    const draw = (f, to) => { r.setRenderTarget(to); f.render(r); };
    const ffOut = rt(); draw(q(PHOTO_FF, { map: { value: target.texture } }), ffOut);
    const expo = Math.max(0.05, r.toneMappingExposure);
    let cur = ffOut;
    if (gb && gb.alb && gb.nrm && gb.pos && PHOTO.clean !== false) {
      const d = rt(); draw(q(PHOTO_DEMOD, { map: { value: ffOut.texture }, alb: { value: gb.alb.texture }, nrm: { value: gb.nrm.texture } }), d);
      const ortho = camera.isOrthographicCamera ? 1 : 0;
      const foot = ortho ? (camera.top - camera.bottom) / camera.zoom / H : 2 * Math.tan(camera.fov * Math.PI / 360) / H;
      const a = rt(), b = rt(); let src = d, dst = a;
      const at = q(PHOTO_ATROUS, { map: { value: null }, nrm: { value: gb.nrm.texture }, pos: { value: gb.pos.texture }, step: { value: 1 }, cPhi: { value: 1 }, expo: { value: expo },
        camPos: { value: camera.position.clone() }, foot: { value: foot }, ortho: { value: ortho } });
      const passes = PHOTO.passes || 5;
      for (let i = 0; i < passes; i++) {
        at.material.uniforms.map.value = src.texture; at.material.uniforms.step.value = 1 << i; at.material.uniforms.cPhi.value = (PHOTO.cPhi || 1.5) / (1 << i);
        draw(at, dst); src = dst; dst = dst === a ? b : a;
      }
      cur = src;
    }
    const out = q(PHOTO_OUT, { map: { value: cur.texture }, raw: { value: ffOut.texture }, alb: { value: (gb && gb.alb || ffOut).texture }, nrm: { value: (gb && gb.nrm || ffOut).texture },
      bg: { value: new P.Vector3(...bg.clone().convertLinearToSRGB().toArray()) }, useBg: { value: bg.getHex() ? 1 : 0 } }, true);
    if (!(gb && gb.nrm)) out.material.fragmentShader = out.material.fragmentShader.replace('float g = texture2D(nrm, vUv).a;', 'float g = 0.0;');
    draw(out, null);
  } catch (e) { console.warn('photo clean-up skipped', e); }
  quads.forEach(f => { f.material.dispose(); f.dispose(); }); rts.forEach(t => t.dispose()); r.setRenderTarget(null);
}
// 0.64.573 (Ayden 2026-12-18, Covered Bridge master bath: the W2 walnut vanity came out about 60% lighter and more
// orange than its texture, "we need it to match our texture"): the exposure was set from the whole picture's average
// brightness, so a room of dark wood was turned up until it read as an average room, and the wood with it. A
// photographer shooting cabinets exposes for the cabinets: now the light falling on the cabinets in view (the traced
// light divided by each pixel's own colour, middle value) is set so the cabinets come out at their texture's colour
// through the tone curve, and the rest of the room falls where it falls. The same rule is in the Blender add-on
// (_cabinet_exposure). A picture with no cabinet in it keeps the camera's auto exposure.
// at (0.64.582, Ayden: "not dark enough"): the light level matched is the one 60% of the cabinet pixels are under (the lit
// fronts facing the camera, not the middle pulled down by toe kicks and sides), as in the Blender add-on (MATCH_AT).
// hi3/hiAt (0.64.634, Ayden 2026-12-21, Refuge family kitchen far too bright in Blender): exposing for the cabinets never
// burns the room out. Under ceiling cans the fronts stand in shade while the tops, floor and walls take about 4 times their
// light; matched at their own colour, light painted fronts turned the whole room flat white. The light 97% of the room's
// pixels are under may come out no brighter than hi3 (a bright white that still shows its shading through AgX). The same
// rule is in the Blender add-on (MATCH_HI). Rooms whose cabinets are lit like the rest of the room are not changed.
const PHOTO_MATCH = { lo: 0.6, hi: 1.6, minPx: 40, at: 0.6, hi3: 3.0, hiAt: 0.97 };
// A surface that belongs to a cabinet's finish: not a pull or hinge (metal), glass, a glow or a countertop.
function photoCabSurf(m) {
  return !!m && m.visible !== false && !m.transparent && !(m.transmission > 0) && !((m.metalness || 0) >= 0.5)
    && !(m.emissive && m.emissiveIntensity > 0 && m.emissive.getHex() !== 0) && !['top', 'stone', 'wall'].includes(m.userData && m.userData.cd_kind);
}
// three.js's AgX curve (the Photo render's tone curve, linear sRGB in and out).
function photoAgx(c) {
  const mul = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
  const S2R = [0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956], R2S = [1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187];
  const IN = [0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859];
  const OUT = [1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405];
  let v = mul(IN, mul(S2R, c)).map(x => Math.min(1, Math.max(0, (Math.log2(Math.max(x, 1e-10)) + 12.47393) / 16.499999)));
  v = mul(OUT, v.map(x => { const x2 = x * x, x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; }));
  return mul(R2S, v.map(x => Math.pow(Math.max(0, x), 2.2))).map(x => Math.min(1, Math.max(0, x)));
}
const photoEnc = x => x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
const photoLum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
// The light level k at which a surface of colour a (linear) comes out of the tone curve as bright as its own picture
// (kept between PHOTO_MATCH.lo and hi: a white cabinet can't reach paper white through AgX without burning the room).
function photoMatchK(a, curve = photoAgx) {
  const want = photoLum(a.map(photoEnc)), at = k => photoLum(curve(a.map(x => x * k)).map(photoEnc));
  let lo = PHOTO_MATCH.lo, hi = PHOTO_MATCH.hi;
  if (at(lo) >= want) return lo; if (at(hi) <= want) return hi;
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (at(m) < want) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// The colour of each cabinet surface seen from the camera (linear, no light), everything else black, about 6000
// pixels in all. Returns { buf, w, h } or null.
function photoCabColors(P, r, scene, camera, W, H) {
  const keep = []; let any = false;
  scene.traverse(o => { if (o.isMesh) { keep.push([o, o.material]); if (o.userData.cd_cab) any = true; } });
  if (!any) return null;
  const step = Math.max(1, Math.floor(Math.sqrt(W * H / 6000))), w = Math.ceil(W / step), h = Math.ceil(H / step);
  const made = [], black = new P.MeshBasicMaterial({ color: 0x000000, side: P.DoubleSide });
  const flat = (o, m) => {
    if (!m || m.visible === false) return null;
    if (!o.userData.cd_cab || !photoCabSurf(m)) return m.transparent || m.transmission > 0 ? null : black;
    const n = new P.MeshBasicMaterial({ color: m.color, map: m.map, side: P.DoubleSide, alphaTest: m.alphaTest || 0, alphaMap: m.alphaMap || null }); made.push(n); return n;
  };
  const rt = new P.WebGLRenderTarget(w, h, { type: P.FloatType, depthBuffer: true });
  const bg = scene.background, env = scene.environment, cc = r.getClearColor(new P.Color()), ca = r.getClearAlpha();
  try {
    keep.forEach(([o, m]) => { const nm = Array.isArray(m) ? m.map(x => flat(o, x) || new P.MeshBasicMaterial({ visible: false })) : (flat(o, m) || new P.MeshBasicMaterial({ visible: false })); o.material = nm; });
    scene.background = null; scene.environment = null;
    r.setClearColor(0x000000, 0); r.setRenderTarget(rt); r.clear(); r.render(scene, camera);
    const buf = new Float32Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    return { buf, w, h };
  } catch (e) { console.warn('photo cabinet colours skipped', e); return null; }
  finally {
    keep.forEach(([o, m]) => { if (Array.isArray(o.material)) o.material.forEach(x => !made.includes(x) && x !== black && x.dispose()); else if (!made.includes(o.material) && o.material !== black) o.material.dispose(); o.material = m; });
    made.forEach(m => m.dispose()); black.dispose(); rt.dispose();
    scene.background = bg; scene.environment = env; r.setRenderTarget(null); r.setClearColor(cc, ca);
  }
}
// The exposure that shows the cabinets at their own colour: the middle light level on the cabinet pixels (traced light
// averaged over each small cell, divided by the cell's colour), set to photoMatchK of their average colour.
function photoMatch(buf, w, h, cabs) {
  const { buf: cb, w: cw, h: ch } = cabs, ks = [], sum = [0, 0, 0];
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const j = (y * cw + x) * 4; if (!(cb[j + 3] > 0.5)) continue;
    const a = [cb[j], cb[j + 1], cb[j + 2]], al = photoLum(a); if (!(al > 0.004)) continue;
    const x0 = Math.floor(x * w / cw), x1 = Math.max(x0 + 1, Math.floor((x + 1) * w / cw)), y0 = Math.floor(y * h / ch), y1 = Math.max(y0 + 1, Math.floor((y + 1) * h / ch));
    let L = 0, n = 0;
    for (let yy = y0; yy < y1 && yy < h; yy++) for (let xx = x0; xx < x1 && xx < w; xx++) { const i = (yy * w + xx) * 4, aa = buf[i + 3]; if (!(aa > 0.5)) continue; const l = photoLum([buf[i], buf[i + 1], buf[i + 2]]) / aa; if (isFinite(l)) { L += l; n++; } }
    if (!n) continue;
    ks.push(L / n / al); sum[0] += a[0]; sum[1] += a[1]; sum[2] += a[2];
  }
  if (ks.length < PHOTO_MATCH.minPx) return null;
  ks.sort((a, b) => a - b);
  const light = ks[Math.min(ks.length - 1, Math.floor(ks.length * PHOTO_MATCH.at))], col = sum.map(x => x / ks.length);
  if (!(light > 1e-6)) return null;
  let e = photoMatchK(col) / light;
  // The room's bright parts kept from burning out (PHOTO_MATCH.hi3), over the room's own pixels (not the backdrop).
  const Ls = [], step = Math.max(1, Math.floor(Math.sqrt(w * h / 6000)));
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) { const i = (y * w + x) * 4, aa = buf[i + 3]; if (!(aa > 0.5)) continue; const L = photoLum([buf[i], buf[i + 1], buf[i + 2]]) / aa; if (isFinite(L)) Ls.push(L); }
  if (Ls.length >= PHOTO_MATCH.minPx) { Ls.sort((a, b) => a - b); const hi = Ls[Math.min(Ls.length - 1, Math.floor(Ls.length * PHOTO_MATCH.hiAt))]; if (hi > 1e-6) e = Math.min(e, PHOTO_MATCH.hi3 / hi); }
  if (PHOTO.debug) console.warn('photo match: cabinet px', ks.length, 'light', light, 'colour', col, 'exposure', e);
  return Math.max(0.05, Math.min(60, e));
}
// A camera's auto exposure: the picture's average brightness (log average) is put at a light mid grey, so a room reads
// light and airy, but never so bright that its brightest few parts (a sunny floor, a white top) burn out to white.
// Only the room counts, not the backdrop round a view from outside. With cabinets in view, photoMatch instead.
function photoExposure(P, r, target, day, cabs) {
  try {
    const w = target.width, h = target.height, step = Math.max(1, Math.floor(Math.sqrt(w * h / 6000)));
    const buf = new Float32Array(w * h * 4); r.readRenderTargetPixels(target, 0, 0, w, h, buf);
    const m = cabs && photoMatch(buf, w, h, cabs); if (m) return m;
    let s = 0; const Ls = [];
    for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) { const i = (y * w + x) * 4, a = buf[i + 3]; if (!(a > 0.5)) continue; const L = (0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2]) / a; if (isFinite(L)) { s += Math.log(1e-5 + L); Ls.push(L); } }
    if (PHOTO.debug) { let A = 0, R = 0, n = 0; for (let i = 0; i < buf.length; i += 4 * 97) { A += buf[i + 3]; R += buf[i]; n++; } console.warn('photo alpha avg', A / n, 'r avg', R / n, 'room px', Ls.length); }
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
  photoRender(v, { width: W, height: H, canvas: cv, stop: () => PHOTO.stop, closed: () => !box.isConnected, onProgress: (n, of, ms) => {
    st.textContent = `Working out the light… ${Math.round(100 * n / of)}% (${Math.round(ms / 1000)} s)`; bar.style.width = (100 * n / of) + '%';
  } }).then(u => {
    if (!u) { st.textContent = 'Stopped before the first pass: no picture made.'; box.querySelector('[data-photo=stop]').hidden = true; return; }
    url = u; img.src = u; img.hidden = false; cv.hidden = true; st.textContent = typeof inHub === 'function' && inHub() ? 'Done. Save picture puts it in the job’s Renderings folder.' : 'Done. Save picture downloads it.'; bar.style.width = '100%';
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
