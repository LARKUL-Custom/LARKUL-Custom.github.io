/* Wave Wall sculpt view: the carved wall up close in 3D under a raking light, for shaping it with the brush. The wood
   moves right under the cursor while you brush: only the part under the brush is recomputed and sent to the screen.
   Needs a global THREE (r128 or later) and WWRoom (room3d.js, for the wood picture).
   const S = WWSculpt.create(host, { brushing: () => bool, start(p, e), move(p, e), end(), hover(p, e) });
   S.set({ C, W, H, wood, sig }) builds the wall; S.update(C, [x0, y0, x1, y1]) redoes the part inside that box (inches);
   S.cursor(p, r) shows the brush ring. p is [x, y] as parts of the wall (0..1, y up). */
(function (root) {
  'use strict';
  function create(host, cb) {
    const T3 = root.THREE;
    const renderer = new T3.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(1.5, root.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T3.PCFShadowMap;
    renderer.toneMapping = T3.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = 'srgb'; else renderer.outputEncoding = T3.sRGBEncoding;
    const cvs = renderer.domElement; cvs.className = 'sculpt3d'; cvs.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    host.insertBefore(cvs, host.firstChild);
    const srgb = hex => { const c = new T3.Color(hex); if (c.convertSRGBToLinear) c.convertSRGBToLinear(); return c; };
    const scene = new T3.Scene(); scene.background = srgb(0xd9dde3);
    const camera = new T3.PerspectiveCamera(32, 1, 1, 4000);
    // Light low from the upper left, the way carving shows best, plus soft fill so the shadows aren't black.
    const sun = new T3.DirectionalLight(srgb(0xfff4e6), 2.8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.02;
    scene.add(sun, sun.target, new T3.HemisphereLight(srgb(0xeef2ff), srgb(0x6b5a48), 0.42));
    const fill = new T3.DirectionalLight(srgb(0xdfe6ff), 0.35); fill.position.set(300, -100, 400); scene.add(fill);
    const mat = new T3.MeshStandardMaterial({ roughness: 0.62, color: 0xffffff });
    const ring = new T3.LineLoop(new T3.BufferGeometry(), new T3.LineBasicMaterial({ color: 0x2563eb, depthTest: false, transparent: true, opacity: 0.95 }));
    ring.renderOrder = 10; ring.visible = false; scene.add(ring);
    let mesh = null, side = null, M = null, st = { sig: '', woodSig: '' }, cam = { yaw: -0.3, pitch: 0.32, dist: 1 }, frame = 0, C = null;

    function buildMesh(o) {
      const { W, H } = o; C = o.C;
      if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); } if (side) { scene.remove(side); side.geometry.dispose(); }
      const g = Math.max(0.12, Math.sqrt(W * H / 200000)), nx = Math.max(2, Math.round(W / g) + 1), ny = Math.max(2, Math.round(H / g) + 1);
      const pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2);
      const B = C.base ? new Float32Array(nx * ny * 5) : null;   // the pattern's part of each point, kept so brushing only redoes the brush part
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, x = W * i / (nx - 1), y = H * j / (ny - 1); pos[k * 3] = x - W / 2; pos[k * 3 + 1] = y - H / 2; pos[k * 3 + 2] = B ? C.zViewB(C.base(x, y, B, k * 5), k * 5, x, y) : C.zView(x, y); uv[k * 2] = x / W; uv[k * 2 + 1] = y / H; }
      const idx = new (nx * ny > 65535 ? Uint32Array : Uint16Array)((nx - 1) * (ny - 1) * 6); let m = 0;
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx[m++] = a; idx[m++] = b; idx[m++] = d; idx[m++] = a; idx[m++] = d; idx[m++] = c; }
      const geo = new T3.BufferGeometry(); geo.setAttribute('position', new T3.BufferAttribute(pos, 3)); geo.setAttribute('uv', new T3.BufferAttribute(uv, 2));
      geo.setAttribute('normal', new T3.BufferAttribute(new Float32Array(nx * ny * 3), 3)); geo.setIndex(new T3.BufferAttribute(idx, 1));
      M = { W, H, nx, ny, g: W / (nx - 1), gy: H / (ny - 1), pos, B, nrm: geo.attributes.normal.array, geo };
      normals(0, nx - 1, 0, ny - 1);
      mesh = new T3.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
      // The board's edge and back, so it reads as a solid slab.
      const T = o.C.c.T, back = T - 0.5; side = new T3.Mesh(new T3.BoxGeometry(W, H, 0.48), new T3.MeshStandardMaterial({ color: srgb(0x8a7258), roughness: 0.8 })); side.position.z = -back - 0.26; side.receiveShadow = true; scene.add(side);
      const sc = sun.shadow.camera, half = Math.max(W, H) * 0.75; sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 100; sc.far = 1400; sc.updateProjectionMatrix();
      sun.position.set(-0.75 * 600, 0.45 * 600, 0.35 * 600);
    }
    // Normals from the heights around each point (central differences), for the points i0..i1, j0..j1.
    function normals(i0, i1, j0, j1) {
      const { nx, ny, pos, nrm, g, gy } = M;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * nx + i, zl = pos[(j * nx + Math.max(0, i - 1)) * 3 + 2], zr = pos[(j * nx + Math.min(nx - 1, i + 1)) * 3 + 2], zd = pos[(Math.max(0, j - 1) * nx + i) * 3 + 2], zu = pos[(Math.min(ny - 1, j + 1) * nx + i) * 3 + 2];
        const dx = (zr - zl) / (g * (Math.min(nx - 1, i + 1) - Math.max(0, i - 1))), dy = (zu - zd) / (gy * (Math.min(ny - 1, j + 1) - Math.max(0, j - 1))), l = Math.hypot(dx, dy, 1);
        nrm[k * 3] = -dx / l; nrm[k * 3 + 1] = -dy / l; nrm[k * 3 + 2] = 1 / l;
      }
    }
    // Redo the heights inside a box (inches, wall coordinates) and send just those rows to the screen.
    // While brushing, quiet = true and the brush calls now() once both the wood and the ring are set, so the frame
    // that changed the wood is the frame that shows it (no extra frame of lag).
    // rebase: the pattern itself moved here (Push), so its kept part is worked out again for these points.
    function update(nC, bb, quiet, rebase) {
      if (!M) return; C = nC; const { nx, ny, pos, g, gy, W, H, B } = M, fast = B && C.zViewB;
      const i0 = Math.max(0, Math.floor(bb[0] / g) - 1), i1 = Math.min(nx - 1, Math.ceil(bb[2] / g) + 1), j0 = Math.max(0, Math.floor(bb[1] / gy) - 1), j1 = Math.min(ny - 1, Math.ceil(bb[3] / gy) + 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * nx + i, x = W * i / (nx - 1), y = H * j / (ny - 1); pos[k * 3 + 2] = fast ? C.zViewB(rebase ? C.base(x, y, B, k * 5) : B, k * 5, x, y) : C.zView(x, y); }
      const a = Math.max(0, i0 - 1), b = Math.min(nx - 1, i1 + 1), c = Math.max(0, j0 - 1), d = Math.min(ny - 1, j1 + 1);
      normals(a, b, c, d);
      const P = M.geo.attributes.position, N = M.geo.attributes.normal, off = c * nx * 3, cnt = (d - c + 1) * nx * 3;
      [P, N].forEach(A => { if (A.updateRange) { A.updateRange.offset = off; A.updateRange.count = cnt; } A.needsUpdate = true; });
      if (!quiet) render();
    }
    const zAt = (x, y) => (C ? C.zView(Math.max(0, Math.min(M.W, x)), Math.max(0, Math.min(M.H, y))) : 0);
    function cursor(p, r, quiet) {
      if (!p || !M) { if (ring.visible) { ring.visible = false; if (!quiet) render(); } return; }
      const x = p[0] * M.W, y = p[1] * M.H, pts = new Float32Array(72 * 3);
      for (let k = 0; k < 72; k++) { const t = k / 72 * Math.PI * 2, X = x + Math.cos(t) * r, Y = y + Math.sin(t) * r; pts[k * 3] = X - M.W / 2; pts[k * 3 + 1] = Y - M.H / 2; pts[k * 3 + 2] = zAt(X, Y) + 0.06; }
      ring.geometry.setAttribute('position', new T3.BufferAttribute(pts, 3)); ring.visible = true; if (!quiet) render();
    }

    function place() {
      const aspect = Math.max(0.3, (cvs.clientWidth || 1) / (cvs.clientHeight || 1)), fov = camera.fov * Math.PI / 180, { W, H } = M;
      const fit = Math.max((H * 1.12) / 2 / Math.tan(fov / 2), (W * 1.12) / 2 / Math.tan(fov / 2) / aspect), d = fit * cam.dist;
      camera.position.set(Math.sin(cam.yaw) * Math.cos(cam.pitch) * d, Math.sin(cam.pitch) * d, Math.cos(cam.yaw) * Math.cos(cam.pitch) * d);
      camera.lookAt(0, 0, 0);
    }
    function now() { cancelAnimationFrame(frame); if (!M || !cvs.isConnected || cvs.style.display === 'none') return; place(); renderer.render(scene, camera); }
    function render() { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { if (!M || !cvs.isConnected || cvs.style.display === 'none') return; resize(true); place(); renderer.render(scene, camera); }); }
    function resize(quiet) {
      const w = cvs.clientWidth || host.clientWidth, h = cvs.clientHeight || host.clientHeight; if (!w || !h) return;
      const s = renderer.getSize(new T3.Vector2()); if (s.x !== w || s.y !== h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
      if (!quiet) render();
    }
    // Where the mouse points on the wall: the ray from the camera, walked onto the carved surface.
    const ray = new T3.Raycaster(), v2 = new T3.Vector2();
    function pick(e) {
      if (!M) return null; const r = cvs.getBoundingClientRect(); v2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      place(); ray.setFromCamera(v2, camera); const o = ray.ray.origin, dv = ray.ray.direction; if (Math.abs(dv.z) < 1e-6) return null;
      let zc = 0, x = 0, y = 0;
      for (let it = 0; it < 4; it++) { const t = (zc - o.z) / dv.z; x = o.x + dv.x * t + M.W / 2; y = o.y + dv.y * t + M.H / 2; zc = zAt(x, y); }
      if (x < -M.W * 0.1 || x > M.W * 1.1 || y < -M.H * 0.1 || y > M.H * 1.1) return null;
      return [Math.round(x / M.W * 10000) / 10000, Math.round(y / M.H * 10000) / 10000];
    }
    let drag = null;
    cvs.addEventListener('contextmenu', e => e.preventDefault());
    cvs.addEventListener('pointerdown', e => {
      cvs.setPointerCapture(e.pointerId);
      if (e.button === 2 || e.button === 1 || !cb.brushing()) { drag = { kind: 'orbit', x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch }; return; }
      const p = pick(e); if (!p) return; drag = { kind: 'brush' }; cb.start(p, e);
    });
    cvs.addEventListener('pointermove', e => {
      if (drag && drag.kind === 'orbit') { cam.yaw = Math.max(-1.2, Math.min(1.2, drag.yaw - (e.clientX - drag.x) * 0.005)); cam.pitch = Math.max(-0.6, Math.min(1.1, drag.pitch - (e.clientY - drag.y) * 0.005)); render(); return; }
      const p = cb.brushing() ? pick(e) : null; cb.hover(p, e); if (drag && drag.kind === 'brush' && p) cb.move(p, e);
    });
    const up = () => { if (drag && drag.kind === 'brush') cb.end(); drag = null; };
    cvs.addEventListener('pointerup', up); cvs.addEventListener('pointercancel', up);
    cvs.addEventListener('pointerleave', () => { if (!drag) cb.hover(null); });
    cvs.addEventListener('wheel', e => { if (cb.brushing() && !e.ctrlKey) return; e.preventDefault(); cam.dist = Math.max(0.12, Math.min(2, cam.dist * (e.deltaY < 0 ? 0.9 : 1.1))); render(); }, { passive: false });
    cvs.addEventListener('dblclick', () => { if (cb.brushing()) return; cam = { yaw: -0.3, pitch: 0.32, dist: 1 }; render(); });
    if (root.ResizeObserver) new ResizeObserver(() => resize()).observe(host);

    function set(o) {
      const ws = JSON.stringify([o.wood && o.wood.id, o.C.c.seed, o.C.c.board, o.W, o.H]);
      if (ws !== st.woodSig) {
        if (mat.map) mat.map.dispose();
        const t = new T3.CanvasTexture(root.WWRoom.woodCanvas(o.W, o.H, { ...(o.wood || { rgb: [196, 158, 116] }), seed: o.C.c.seed, board: o.C.c.board }));
        if ('colorSpace' in t) t.colorSpace = 'srgb'; else t.encoding = T3.sRGBEncoding; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
        mat.map = t; mat.roughness = o.wood && o.wood.id === 'painted' ? 0.82 : 0.62; mat.needsUpdate = true; st.woodSig = ws;
      }
      if (o.sig !== st.sig) { buildMesh(o); st.sig = o.sig; } else C = o.C;
      render();
    }
    return { set, update, cursor, render, now, resize, canvas: cvs, mark(sig) { st.sig = sig; }, snapshot() { place(); renderer.render(scene, camera); return cvs.toDataURL('image/png'); } };
  }
  const api = { create };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.WWSculpt = api;
})(typeof window !== 'undefined' ? window : globalThis);
