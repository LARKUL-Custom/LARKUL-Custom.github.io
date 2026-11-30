/* Wave Wall room view: the carved wall hung in a plain room, rendered with three.js under a few kinds of light
   (daylight through a side window, low evening sun, ceiling lights, an LED grazer over the wall). Units are inches.
   Renders only when something changes, so it costs nothing while you aren't touching it.
   Needs a global THREE (r128 or later). Usage: const R = WWRoom.create(host); R.set({ C, W, H, panels, light }). */
(function (root) {
  'use strict';
  // 0.5.12: Daylight and Evening became one Sunlight with a time of day (Ayden: "a realistic view with slider for time").
  const LIGHTS = [
    { id: 'sun', name: 'Sunlight', note: 'Sun through a side window at the time of day on the slider' },
    { id: 'room', name: 'Living room', note: 'Plain, even room light, nothing aimed at the wall' },
    { id: 'ceiling', name: 'Ceiling lights', note: 'Warm recessed lights at night' },
    { id: 'graze', name: 'Wall grazer', note: 'An LED strip right over the wall: the deepest shadows' },
  ];

  // Small value noise for the wood grain.
  function noise(seed) {
    const h = (x, y) => { let t = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2147483647); t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
    const s = t => t * t * (3 - 2 * t);
    return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = s(x - xi), fy = s(y - yi), a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; };
  }

// The wood picture for a W x H wall (inches): glued-up boards running up, each its own tone, with grain.
function woodCanvas(W, H, w) {
    const k = Math.min(2048 / W, 2048 / H, 14), cw = Math.max(64, Math.round(W * k)), ch = Math.max(64, Math.round(H * k));
    const can = document.createElement('canvas'); can.width = cw; can.height = ch; const x2 = can.getContext('2d'), img = x2.createImageData(cw, ch), D = img.data;
    const n = noise((w.seed | 0) + 11), n2 = noise((w.seed | 0) + 23), base = w.rgb, painted = w.id === 'painted', board = w.board || 5.5;
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      const x = i / k, y = (ch - j) / k, bd = Math.floor(x / board), bx = x - bd * board;
      let t = 1;
      if (!painted) {
        // Each board its own tone; grain runs up the board and wanders a little; a few darker figure lines.
        const tone = 0.9 + 0.16 * n(bd * 5.7, 1.3), wob = n(bx * 0.35 + bd * 9, y * 0.035) * 3.2 + n2(bx * 0.9, y * 0.012 + bd) * 0.8;
        const ring = Math.sin((bx + wob) * 5.2 + bd * 2.1), fine = Math.sin((bx + wob * 0.6) * 31);
        t = tone * (0.97 + 0.045 * ring - 0.018 * Math.pow(Math.max(0, ring), 6) * 3 + 0.012 * fine) * (0.985 + 0.03 * n2(x * 2.2, y * 0.08));
        if (bx < 0.04 * board / 5.5) t *= 0.93;                              // glue line
      } else t = 0.995 + 0.01 * n(x * 3, y * 3);
      const q = (j * cw + i) * 4; D[q] = base[0] * t; D[q + 1] = base[1] * t; D[q + 2] = base[2] * t; D[q + 3] = 255;
    }
    x2.putImageData(img, 0, 0);
    return can;
  }

  function create(host) {
    const T3 = root.THREE;
    const renderer = new T3.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, root.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T3.PCFSoftShadowMap;
    renderer.toneMapping = T3.ACESFilmicToneMapping;
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = 'srgb'; else renderer.outputEncoding = T3.sRGBEncoding;
    const cvs = renderer.domElement; cvs.className = 'room3d'; cvs.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    host.insertBefore(cvs, host.firstChild);
    const scene = new T3.Scene(), camera = new T3.PerspectiveCamera(38, 1, 1, 3000);
    const srgb = hex => { const c = new T3.Color(hex); if (c.convertSRGBToLinear) c.convertSRGBToLinear(); return c; };
    const texSRGB = t => { if ('colorSpace' in t) t.colorSpace = 'srgb'; else t.encoding = T3.sRGBEncoding; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; };

    let room = null, wall = null, lights = null, st = { light: 'day' }, sig = '', geoSig = '', woodSig = '';
    let cam = null, frame = 0, R0 = null;

    // ---- the room: back wall, floor, ceiling, a left wall with a window, a baseboard ----
    function buildRoom(W, H) {
      if (room) { scene.remove(room); room.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
      room = new T3.Group(); scene.add(room);
      const RW = Math.max(W + 120, 192), CH = Math.max(108, Math.ceil(H + 14)), RD = 280, L = -RW / 2;
      R0 = { RW, CH, RD, L, winZ0: 30, winZ1: 150, winY0: 18, winY1: CH - 10 };
      const paint = new T3.MeshStandardMaterial({ color: srgb(0xe9e5de), roughness: 0.95 });
      const box = (w, h, d, x, y, z, m) => { const o = new T3.Mesh(new T3.BoxGeometry(w, h, d), m || paint); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; room.add(o); return o; };
      box(RW + 12, CH + 12, 4, 0, CH / 2, -2);                       // back wall, its face at z = 0
      box(RW + 12, 4, RD, 0, CH + 2, RD / 2);                         // ceiling
      // Floor: wide oak planks.
      const fc = document.createElement('canvas'); fc.width = 1024; fc.height = 1024; const fx = fc.getContext('2d'), nz = noise(7);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) {
        const t = 0.82 + 0.18 * nz(i * 3.1, j * 7.7); fx.fillStyle = `rgb(${150 * t | 0},${112 * t | 0},${78 * t | 0})`; const off = (i * 397) % 1024;
        fx.fillRect(i * 128, (j * 1024 / 3 + off) % 1024, 128, 1024 / 3 + 1); fx.fillRect(i * 128, (j * 1024 / 3 + off) % 1024 - 1024, 128, 1024 / 3 + 1);
      }
      fx.globalAlpha = 0.08; for (let k = 0; k < 900; k++) { const x = Math.random() * 1024; fx.fillStyle = k % 2 ? '#000' : '#fff'; fx.fillRect(x, 0, 1, 1024); }
      fx.globalAlpha = 0.5; fx.fillStyle = '#3a2a1c'; for (let i = 0; i < 8; i++) fx.fillRect(i * 128, 0, 2, 1024);
      const ft = texSRGB(new T3.CanvasTexture(fc)); ft.wrapS = ft.wrapT = T3.RepeatWrapping; ft.repeat.set((RW + 12) / 56, RD / 140);
      const floor = new T3.Mesh(new T3.PlaneGeometry(RW + 12, RD), new T3.MeshStandardMaterial({ map: ft, roughness: 0.55 }));
      floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, RD / 2); floor.receiveShadow = true; room.add(floor);
      // Left wall in pieces around the window.
      const { winZ0, winZ1, winY0, winY1 } = R0;
      box(4, CH, winZ0, L - 2, CH / 2, winZ0 / 2);
      box(4, CH, RD - winZ1, L - 2, CH / 2, (winZ1 + RD) / 2);
      box(4, winY0, winZ1 - winZ0, L - 2, winY0 / 2, (winZ0 + winZ1) / 2);
      box(4, CH - winY1, winZ1 - winZ0, L - 2, (CH + winY1) / 2, (winZ0 + winZ1) / 2);
      const trim = new T3.MeshStandardMaterial({ color: srgb(0xf4f2ee), roughness: 0.6 });
      box(6, 1.5, winZ1 - winZ0 + 4, L + 1, winY0 - 0.75, (winZ0 + winZ1) / 2, trim);          // sill
      box(1.2, winY1 - winY0, 2, L - 1, (winY0 + winY1) / 2, (winZ0 + winZ1) / 2, trim);      // mullion
      const glass = new T3.Mesh(new T3.PlaneGeometry(winZ1 - winZ0, winY1 - winY0), new T3.MeshBasicMaterial({ color: 0xffffff }));
      glass.rotation.y = Math.PI / 2; glass.position.set(L - 3.5, (winY0 + winY1) / 2, (winZ0 + winZ1) / 2); room.add(glass); R0.glass = glass;
      // Right wall, plain.
      box(4, CH, RD, -L + 2, CH / 2, RD / 2);
      R0.base = box(RW, 4.5, 0.7, 0, 2.25, 0.35, trim);
      R0.trim = trim;
    }

    // ---- the carved wall: one solid per panel, with a hairline between panels ----
    const woodTexture = (W, H, w) => texSRGB(new T3.CanvasTexture(woodCanvas(W, H, w)));
    function buildWall(o) {
      const { C, W, H, panels } = o, c = C.c, T = c.T;
      if (wall) { scene.remove(wall); wall.traverse(q => { if (q.geometry) q.geometry.dispose(); }); }
      wall = new T3.Group(); scene.add(wall);
      const y0 = H >= 86 ? 0 : Math.max(8, 60 - H / 2); R0.y0 = y0; R0.base.visible = y0 > 0;
      const tot = Math.max(20000, Math.min(260000, 520000 * Math.min(1, 9216 / (W * H)) + 120000)), g = Math.max(0.06, Math.min(c.spacing / 7, Math.sqrt(W * H / tot)));
      const gap = 0.05;
      panels.forEach(p => {
        const ax = p.x0 + (p.x0 > 0.01 ? gap / 2 : 0), bx = p.x0 + p.w - (p.x0 + p.w < W - 0.01 ? gap / 2 : 0), ay = p.y0 + (p.y0 > 0.01 ? gap / 2 : 0), by = p.y0 + p.h - (p.y0 + p.h < H - 0.01 ? gap / 2 : 0);
        const nx = Math.max(2, Math.ceil((bx - ax) / g) + 1), ny = Math.max(2, Math.ceil((by - ay) / g) + 1);
        const pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2), Z = new Float32Array(nx * ny);
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const x = ax + (bx - ax) * i / (nx - 1), y = ay + (by - ay) * j / (ny - 1), k = j * nx + i, z = T + C.z(x, y); Z[k] = z;
          pos[k * 3] = x - W / 2; pos[k * 3 + 1] = y + y0; pos[k * 3 + 2] = z; uv[k * 2] = x / W; uv[k * 2 + 1] = y / H;
        }
        const idx = new (nx * ny > 65535 ? Uint32Array : Uint16Array)((nx - 1) * (ny - 1) * 6); let m = 0;
        for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, cc = a + nx, d = cc + 1; idx[m++] = a; idx[m++] = b; idx[m++] = d; idx[m++] = a; idx[m++] = d; idx[m++] = cc; }
        const top = new T3.BufferGeometry(); top.setAttribute('position', new T3.BufferAttribute(pos, 3)); top.setAttribute('uv', new T3.BufferAttribute(uv, 2)); top.setIndex(new T3.BufferAttribute(idx, 1)); top.computeVertexNormals();
        // The four edges, from the wall out to the carved face.
        const sp = [], su = [], si = [];
        const edge = (pts, nrm) => { const b = sp.length / 3; pts.forEach(([x, y, z]) => { sp.push(x - W / 2, y + y0, z, x - W / 2, y + y0, 0); su.push(x / W, y / H, x / W, y / H); });
          for (let q = 0; q < pts.length - 1; q++) { const a = b + q * 2, a1 = a + 1, n0 = a + 2, n1 = a + 3; if (nrm) si.push(a, a1, n1, a, n1, n0); else si.push(a, n1, a1, a, n0, n1); } };
        const row = j => Array.from({ length: nx }, (_, i) => [ax + (bx - ax) * i / (nx - 1), ay + (by - ay) * j / (ny - 1), Z[j * nx + i]]);
        const col = i => Array.from({ length: ny }, (_, j) => [ax + (bx - ax) * i / (nx - 1), ay + (by - ay) * j / (ny - 1), Z[j * nx + i]]);
        edge(row(0), true); edge(row(ny - 1), false); edge(col(0), false); edge(col(nx - 1), true);
        const side = new T3.BufferGeometry(); side.setAttribute('position', new T3.Float32BufferAttribute(sp, 3)); side.setAttribute('uv', new T3.Float32BufferAttribute(su, 2)); side.setIndex(si); side.computeVertexNormals();
        [top, side].forEach(gm => { const me = new T3.Mesh(gm, R0.woodMat); me.castShadow = true; me.receiveShadow = true; wall.add(me); });
      });
    }

    // ---- light setups ----
    // The sun through the left window at an hour of the day (5 to 21): low, warm and raking in the morning and
    // evening, high and white at midday. Before sunrise and after sunset it's the room's own light.
    function sunAt(hour) {
      const t = (hour - 6.5) / 13, up = Math.sin(Math.PI * Math.max(0, Math.min(1, t)));
      if (t <= 0 || t >= 1) return null;
      const el = (4 + 54 * up) * Math.PI / 180, az = (18 + 40 * up) * Math.PI / 180, k = Math.min(1, up / 0.55), ks = k * k * (3 - 2 * k);
      const mix = (a, b) => { const A = [a >> 16 & 255, a >> 8 & 255, a & 255], B = [b >> 16 & 255, b >> 8 & 255, b & 255]; return A.reduce((v, x, i) => v * 256 + Math.round(x + (B[i] - x) * ks), 0); };
      return { dir: [-Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)], col: mix(0xff8a3c, 0xfff1dc), inten: 1.2 + 1.3 * ks, fill: 0.16 + 0.36 * ks, sky: mix(0xffb98a, 0xd8e4ff), gnd: mix(0x4e3a2c, 0x8a7258), glass: mix(0xffb070, 0xeaf3ff), exp: 1.0 + 0.05 * ks, dusk: up < 0.25 ? 1 - up / 0.25 : 0 };
    }
    function setLights(id, W, H, hour) {
      if (lights) { scene.remove(lights); lights.traverse(l => { if (l.shadow && l.shadow.map) l.shadow.map.dispose(); if (l.geometry) l.geometry.dispose(); }); }
      lights = new T3.Group(); scene.add(lights);
      const { RW, CH, L, winZ0, winZ1, winY0, winY1 } = R0, y0 = R0.y0 || 0, top = y0 + H, mid = y0 + H / 2;
      const glassM = R0.glass.material;
      const sun = (col, inten, dir, fill, sky, gnd, glassCol) => {
        const s = new T3.DirectionalLight(srgb(col), inten), tgt = new T3.Object3D(); tgt.position.set(-W * 0.15, mid, 0);
        s.position.set(tgt.position.x + dir[0] * 600, tgt.position.y + dir[1] * 600, dir[2] * 600); s.target = tgt; lights.add(tgt);
        s.castShadow = true; const sc = s.shadow.camera, half = Math.max(RW, CH) * 0.75; sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 300; sc.far = 1000;
        s.shadow.mapSize.set(4096, 4096); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.03; if ('radius' in s.shadow) s.shadow.radius = 2; lights.add(s);
        lights.add(new T3.HemisphereLight(srgb(sky), srgb(gnd), fill));
        // Light bouncing in from the window opening.
        const b = new T3.PointLight(srgb(sky), fill * 0.55, 0, 1); b.position.set(L + 20, (winY0 + winY1) / 2, (winZ0 + winZ1) / 2); lights.add(b);
        const sky2 = new T3.DirectionalLight(srgb(sky), fill * 0.6); sky2.position.set(-500, 120, 260); lights.add(sky2);
        glassM.color.copy(srgb(glassCol));
      };
      const spot = (col, inten, at, to, ang, pen, sh) => {
        const s = new T3.SpotLight(srgb(col), inten, 0, ang, pen, 1); s.position.set(...at); s.target.position.set(...to); lights.add(s.target);
        if (sh) { s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -0.0003; s.shadow.normalBias = 0.02; s.shadow.camera.near = 2; s.shadow.camera.far = 400; }
        lights.add(s); return s;
      };
      if (id === 'day' || id === 'evening') { hour = id === 'day' ? 13 : 18.5; id = 'sun'; }
      const S = id === 'sun' ? sunAt(hour == null ? 13 : hour) : null;
      if (id === 'sun' && !S) id = 'night';
      if (id === 'room' || id === 'night') {
        // Ordinary room light: a soft ceiling fixture in the middle of the room and light bouncing off the walls.
        // Nothing points at the wall, so the carving shows the way it would day to day.
        const fx = new T3.PointLight(srgb(0xfff1e0), 1.05, 0, 1); fx.position.set(0, CH - 10, Math.min(R0.RD * 0.45, 110)); fx.castShadow = true;
        fx.shadow.mapSize.set(2048, 2048); fx.shadow.bias = -0.0005; fx.shadow.normalBias = 0.03; if ('radius' in fx.shadow) fx.shadow.radius = 4; fx.shadow.camera.near = 4; fx.shadow.camera.far = 600; lights.add(fx);
        const lamp = new T3.Mesh(new T3.CylinderGeometry(7, 7, 2, 32), new T3.MeshBasicMaterial({ color: 0xfff6ea })); lamp.position.set(0, CH - 1, fx.position.z); lights.add(lamp);
        lights.add(new T3.HemisphereLight(srgb(0xfdf6ee), srgb(0x8a7462), 0.32));
        const fill = new T3.DirectionalLight(srgb(0xfff4ea), 0.25); fill.position.set(-120, 160, 400); lights.add(fill);
        glassM.color.copy(srgb(id === 'night' ? 0x1a2236 : 0xdfe8f2)); renderer.toneMappingExposure = 0.95;
      } else if (id === 'sun') {
        // Sun comes in from the left window and rakes across the wall; a lamp comes on toward dusk.
        sun(S.col, S.inten, S.dir, S.fill, S.sky, S.gnd, S.glass);
        if (S.dusk > 0) { const lamp = new T3.PointLight(srgb(0xffb46a), 0.5 * S.dusk, 0, 1); lamp.position.set(-L - 30, 60, 90); lights.add(lamp); }
        renderer.toneMappingExposure = S.exp;
      } else if (id === 'ceiling') {
        const n = Math.max(2, Math.min(5, Math.round(W / 42) + 1));
        for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * Math.min(48, (W + 24) / n); spot(0xffc488, 1.5, [x, CH - 0.5, 20], [x, Math.max(10, mid - 14), 0], 0.62, 0.7, true);
          const can = new T3.Mesh(new T3.CircleGeometry(2.4, 24), new T3.MeshBasicMaterial({ color: 0xfff4e0 })); can.rotation.x = Math.PI / 2; can.position.set(x, CH - 0.05, 20); lights.add(can); }
        const up = new T3.PointLight(srgb(0xffc488), 0.25, 0, 1); up.position.set(0, 20, 60); lights.add(up);
        lights.add(new T3.HemisphereLight(srgb(0xffd9b0), srgb(0x6a5442), 0.2));
        glassM.color.copy(srgb(0x1a2236)); renderer.toneMappingExposure = 1.1;
      } else {
        const n = Math.max(2, Math.min(6, Math.round(W / 22)));
        for (let i = 0; i < n; i++) { const x = (i + 0.5 - n / 2) * (W / n); spot(0xfff0dc, 1.3, [x, top + 3, 3.5], [x, Math.max(0, top - 60), 0.2], 0.95, 1, true); }
        lights.add(new T3.HemisphereLight(srgb(0xfff0e0), srgb(0x2c2622), 0.2));
        const strip = new T3.Mesh(new T3.BoxGeometry(W, 0.6, 1.4), new T3.MeshBasicMaterial({ color: 0xfff6ea })); strip.position.set(0, top + 3.4, 3.5); lights.add(strip);
        glassM.color.copy(srgb(0x1a2236)); renderer.toneMappingExposure = 1.3;
      }
    }

    // ---- camera: drag to look around, scroll or pinch to zoom, double-click to reset ----
    const home = () => ({ yaw: 0.32, pitch: 0.06, dist: 1 });
    function place() {
      const { W, H } = st, y0 = R0.y0 || 0, aspect = Math.max(0.3, (cvs.clientWidth || 1) / (cvs.clientHeight || 1));
      const fov = camera.fov * Math.PI / 180, fit = Math.max((H + 24) / 2 / Math.tan(fov / 2), (W + 24) / 2 / Math.tan(fov / 2) / aspect);
      const d = Math.min(R0.RD - 10, Math.max(48, fit * 1.45)) * cam.dist, tx = 0, ty = y0 + H / 2, tz = st.tz || 0;
      camera.position.set(tx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * d, Math.max(8, Math.min(R0.CH - 6, ty + Math.sin(cam.pitch) * d)), tz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * d);
      camera.position.x = Math.max(R0.L + 6, Math.min(-R0.L - 6, camera.position.x)); camera.position.z = Math.max(st.tz + 12, Math.min(R0.RD - 6, camera.position.z));
      camera.lookAt(tx, ty, tz);
    }
    function render() { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { if (!(st.C || st.B) || !cvs.isConnected) return; resize(true); place(); renderer.render(scene, camera); }); }
    function resize(quiet) {
      const w = cvs.clientWidth || host.clientWidth, h = cvs.clientHeight || host.clientHeight; if (!w || !h) return;
      const s = renderer.getSize(new T3.Vector2()); if (s.x !== w || s.y !== h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
      if (!quiet) render();
    }
    const pts = new Map(); let drag = null, pinch = 0;
    cvs.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); cvs.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch }; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    cvs.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()], dd = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) cam.dist = Math.max(0.15, Math.min(1.6, cam.dist * pinch / dd)); pinch = dd; render(); return; }
      if (!drag) return;
      cam.yaw = Math.max(-1.1, Math.min(1.1, drag.yaw - (e.clientX - drag.x) * 0.006)); cam.pitch = Math.max(-0.35, Math.min(0.8, drag.pitch + (e.clientY - drag.y) * 0.005)); render();
    });
    const up = e => { pts.delete(e.pointerId); pinch = 0; if (!pts.size) drag = null; };
    cvs.addEventListener('pointerup', up); cvs.addEventListener('pointercancel', up);
    cvs.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(0.15, Math.min(1.6, cam.dist * (e.deltaY < 0 ? 0.9 : 1.1))); render(); }, { passive: false });
    cvs.addEventListener('dblclick', () => { cam = home(); render(); });
    if (root.ResizeObserver) new ResizeObserver(() => resize()).observe(host);

    // ---- a slat wall (wwmesh.js): every slat, rail, ladder side and back with its real thickness ----
    const tile = (w, rot) => { const t = texSRGB(new T3.CanvasTexture(woodCanvas(24, 48, w))); t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(1 / 24, 1 / 48); if (rot) { t.center.set(0.5, 0.5); t.rotation = Math.PI / 2; } return t; };
    const SLAT_WOOD = { oak: [200, 149, 90], walnut: [107, 68, 40], white: [238, 234, 226], black: [52, 52, 56] };
    let slatMats = null, slatMatSig = '';
    function buildSlats(o) {
      const B = o.B, H = B.d.H;
      if (wall) { scene.remove(wall); wall.traverse(q => { if (q.geometry) q.geometry.dispose(); }); }
      wall = new T3.Group(); scene.add(wall);
      const y0 = H >= 86 ? 0 : Math.max(8, 60 - H / 2); R0.y0 = y0; R0.base.visible = y0 > 0;
      const fin = o.finish || 'oak', ms = fin;
      if (ms !== slatMatSig) {
        if (slatMats) Object.values(slatMats).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
        const painted = fin === 'white' || fin === 'black', rgb = SLAT_WOOD[fin] || SLAT_WOOD.oak;
        slatMats = { slat: new T3.MeshStandardMaterial({ map: tile({ id: painted ? 'painted' : fin, rgb, seed: 3, board: 6 }), roughness: painted ? 0.8 : 0.6 }),
          rail: new T3.MeshStandardMaterial({ map: tile({ id: 'rail', rgb: [205, 170, 125], seed: 9, board: 3 }, true), roughness: 0.65 }),
          back: new T3.MeshStandardMaterial({ color: srgb(0x8f7a62), roughness: 0.9 }) };
        slatMatSig = ms;
      }
      const g = root.WWMesh.build(T3, B, slatMats), E = root.WWMesh.extent(B);
      g.position.set(-(E.x0 + E.x1) / 2, y0, 0); wall.add(g);
      // Walls after a corner: a plain wall behind each, so the art isn't standing in the room.
      const paint = new T3.MeshStandardMaterial({ color: srgb(0xe9e5de), roughness: 0.95 });
      (g.userData.frames || []).slice(1).forEach(f => {
        const me = new T3.Mesh(new T3.BoxGeometry(f.w, R0.CH, 4), paint); me.receiveShadow = true; me.castShadow = true;
        const c = [f.O[0] + f.D[0] * f.w / 2 - f.N[0] * 2, f.O[1] + f.D[1] * f.w / 2 - f.N[1] * 2];
        me.position.set(c[0] - (E.x0 + E.x1) / 2, R0.CH / 2, c[1]); me.rotation.y = Math.atan2(-f.D[1], f.D[0]); wall.add(me);
      });
    }

    // o: { C (from Carve.makeCarve), W, H, panels, light, hour } for a carved wall, or { B (WaveWall.build), finish, light, hour } for slats
    function set(o) {
      if (o.B) {
        const E = root.WWMesh.extent(o.B), W = Math.max(12, E.x1 - E.x0), H = o.B.d.H, roomSig = [W, H].join(), gs = JSON.stringify([o.sig || '', o.finish || 'oak']);
        if (!cam) cam = home();
        if (roomSig !== sig) { buildRoom(W, H); sig = roomSig; geoSig = ''; }
        st = { ...st, ...o, W, H, tz: Math.min(E.z1, o.B.dMax || 0) / 2, C: null };
        if (gs !== geoSig) { buildSlats(o); geoSig = gs; }
        setLights(st.light || 'sun', W, H, st.hour);
        render(); return;
      }
      const c = o.C.c, wood = (o.woods || []).find(q => q.id === c.wood) || { id: c.wood, rgb: [196, 158, 116] };
      const roomSig = [o.W, o.H].join(), gs = JSON.stringify([o.sig || '', o.W, o.H, o.panels.map(p => [p.x0, p.y0, p.w, p.h])]), ws = JSON.stringify([wood.id, c.seed, c.board, o.W, o.H]);
      const first = !cam; if (first) cam = home();
      if (roomSig !== sig) { buildRoom(o.W, o.H); sig = roomSig; geoSig = ''; }
      if (ws !== woodSig) {
        if (R0.woodMat && R0.woodMat.map) R0.woodMat.map.dispose();
        const painted = wood.id === 'painted';
        R0.woodMat = R0.woodMat || new T3.MeshStandardMaterial({ roughness: 0.62 });
        R0.woodMat.map = woodTexture(o.W, o.H, { ...wood, seed: c.seed, board: c.board }); R0.woodMat.roughness = painted ? 0.82 : 0.6; R0.woodMat.needsUpdate = true; woodSig = ws;
      }
      st = { ...st, ...o, B: null, tz: c.T };
      if (gs !== geoSig) { buildWall(o); geoSig = gs; }
      setLights(st.light || 'sun', o.W, o.H, st.hour);
      render();
    }
    function snapshot() { place(); renderer.render(scene, camera); return cvs.toDataURL('image/png'); }
    return { set, render, resize, snapshot, canvas: cvs, reset() { cam = home(); render(); }, LIGHTS };
  }

  const api = { create, LIGHTS, woodCanvas };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.WWRoom = api;
})(typeof window !== 'undefined' ? window : globalThis);
