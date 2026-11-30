/* Wave Wall slat wall as three.js solids: every slat piece, hook rail, ladder side, one-piece back and frame piece
   with its real thickness, from WaveWall.build(). Shared by Wave Wall's Realistic view (room3d.js) and Cabinet
   Designer, which shows a Wave Wall design hung on a wall of a room.
   Coordinates (inches): x along the first wall from its left end, y up from the bottom of the art, z out from the wall
   face. Corners turn the next wall in or out the same way the 3D view does.
   Placed by position and turn (not fixed matrices), so the group survives three.js toJSON (Cabinet Designer's walk file).
   Usage: WWMesh.build(THREE, B, { slat, rail, back, frame }) -> THREE.Group (materials; any missing one uses slat). */
(function (root) {
  'use strict';
  // Each wall's start, its direction along the wall and the way its face points, in plan (x, z).
  function frames(B) {
    let O = [0, 0], D = [1, 0], N = [0, 1];
    return B.walls.map((w, k) => {
      if (k) {
        const pw = B.walls[k - 1].w; O = [O[0] + D[0] * pw, O[1] + D[1] * pw];
        if (w.corner === 'inside') { const nD = N, nN = [-D[0], -D[1]]; D = nD; N = nN; } else { const nD = [-N[0], -N[1]], nN = D; D = nD; N = nN; }
      }
      return { O, D, N, w: w.w };
    });
  }
  function build(T3, B, m) {
    const d = B.d, F = frames(B), Y0 = B.y0 || 0, out = new T3.Group(), slatM = m.slat, railM = m.rail || slatM, backM = m.back || slatM, frameM = m.frame || slatM;
    const wallGrp = F.map(f => {
      const g = new T3.Group(), M = new T3.Matrix4().makeBasis(new T3.Vector3(f.D[0], 0, f.D[1]), new T3.Vector3(0, 1, 0), new T3.Vector3(f.N[0], 0, f.N[1]));
      M.setPosition(f.O[0], 0, f.O[1]); M.decompose(g.position, g.quaternion, g.scale); out.add(g); return g;
    });
    const shape = pts => { const s = new T3.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
    const ext = (pts, depth) => new T3.ExtrudeGeometry(shape(pts), { depth, bevelEnabled: false, curveSegments: 1 });
    const mesh = (geo, mat, M) => { const me = new T3.Mesh(geo, mat); me.castShadow = true; me.receiveShadow = true; if (M) M.decompose(me.position, me.quaternion, me.scale); return me; };
    const boxAt = (x0, x1, y0, y1, z0, z1, mat) => { const me = mesh(new T3.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat); me.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return me; };
    // Slats: the piece's outline is (along the slat = up, out from the wall). Drawn as a shape in (out, up) and pushed
    // through the slat's thickness, then turned so the push runs along the wall (a turn, not a mirror: faces stay out).
    B.slats.forEach(sl => {
      const g = wallGrp[sl.wall]; if (!g) return;
      const xb = sl.lx + d.t;
      sl.pieces.forEach(pc => {
        const geo = ext(pc.outline.map(([px, py]) => [py, px]), d.t);
        const M = new T3.Matrix4().makeBasis(new T3.Vector3(0, 0, 1), new T3.Vector3(0, 1, 0), new T3.Vector3(-1, 0, 0)).setPosition(xb, Y0 + pc.y0, 0);
        g.add(mesh(geo, slatM, M));
      });
    });
    // Hook rails: the front outline (slots open at the top) pushed back to the wall, T deep.
    B.railParts.forEach(rp => { const g = wallGrp[rp.wall]; if (!g) return; const me = mesh(ext(rp.outline, rp.T), railM); me.position.set(rp.xl, Y0 + rp.y, 0); g.add(me); });
    // Ladder sides stand in a slat gap and lap half their thickness into the backs of the rails.
    B.stiles.forEach(q => { const g = wallGrp[q.wall]; if (!g) return; g.add(boxAt(q.x - q.Wd / 2, q.x + q.Wd / 2, Y0 + q.y0, Y0 + q.y1, 0, q.T / 2, railM)); });
    // One-piece backs: the sheet cut to the art.
    (B.backParts || []).forEach(bp => { const g = wallGrp[bp.wall]; if (!g) return; const me = mesh(ext(bp.outline, bp.T), backM); me.position.set(bp.xl, Y0 + bp.y0, 0); g.add(me); });
    // Frame round the art (first wall only, like the 3D view).
    if (B.frameOn && wallGrp[0]) { const t = d.t, W = d.W, H = d.H, D2 = B.dMax + 0.25; [[0, t, 0, H], [W - t, W, 0, H], [t, W - t, H - t, H], [t, W - t, 0, t]].forEach(f => wallGrp[0].add(boxAt(f[0], f[1], f[2], f[3], 0, D2, frameM))); }
    out.userData.frames = F;
    return out;
  }
  // Plan size of the whole design: x from its left end, z out from the first wall.
  function extent(B) {
    const F = frames(B); let x0 = 0, x1 = 0, z0 = 0, z1 = B.dMax || 0;
    F.forEach(f => [[f.O[0], f.O[1]], [f.O[0] + f.D[0] * f.w, f.O[1] + f.D[1] * f.w]].forEach(([x, z]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }));
    return { x0, x1, z0, z1, H: B.d.H };
  }
  const api = { build, frames, extent };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.WWMesh = api;
})(typeof window !== 'undefined' ? window : globalThis);
