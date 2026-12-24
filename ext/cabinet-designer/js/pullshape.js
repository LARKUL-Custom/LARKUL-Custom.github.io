/* ---------- Pull and knob shapes (0.64.490) ---------- */
// Ayden 2026-12-16 (Covered Bridge): "did you make all those handle styles to follow this clients wishes ... all the
// hardware ... on their spec list?". Every pull was drawn as a plain box (a bar) or a square block (a knob) wherever it
// showed (room 3D, Walk, walk file, Mozaik and made products, room doors, elevations), so a cupboard latch, a bin pull, a
// bail pull, a drop ring and a bar on posts all looked the same. Root cause: the hardware had no shape, only a length and
// a hole spacing. Now each pull or knob carries its shape (shape) and its real size, and ONE maker draws it for every view:
//   shape  'bar' (round bar on two posts), 'knob', 'cup' (bin/cup pull), 'bail' (drop bail on two rosettes),
//          'ring' (drop ring on a rosette), 'latch' (cupboard latch: plate + turn); missing = bar when ccMM > 0, else knob.
//   lengthMM overall width (knob/ring: diameter), hMM height (cup/bail/latch), projMM how far it stands off the front.
// Sizes come from the maker's spec sheet (the plan set's hardware schedule), drawn from those sizes, not the maker's model.
// The drilling (pullHoles in build.js) is unchanged: it still goes by ccMM (0 = one hole).
// 0.64.687 (Ayden 2026-12-23, Tracy Argyle, A29 hardware "in action"): 'pipe' (iron pipe handle: a thick pipe with domed
// caps, held by a ring at each post on a round wall plate) and 'bin' (cast bin pull: a flat hood with angled ends under a
// strap with a screw ear at each end). The client's 16 5/8" pipe handle drew as a thin rod and the bin pull as a round cup.
const PULL_SHAPES = [['bar', 'Bar on posts'], ['knob', 'Knob'], ['cup', 'Cup / bin pull'], ['bin', 'Cast bin pull (screw ears)'], ['pipe', 'Pipe handle (caps, round plates)'], ['bail', 'Bail (drop) pull'], ['ring', 'Drop ring'], ['latch', 'Cupboard latch']];
function pullShapeOf(h) {
  if (!h) return 'bar';
  if (h.shape && PULL_SHAPES.some(s => s[0] === h.shape)) return h.shape;
  if (/latch/i.test(h.name || '')) return 'latch';
  if (/\b(cup|bin) pull/i.test(h.name || '')) return 'cup';
  return +h.ccMM > 0 ? 'bar' : 'knob';
}
// Size in inches: L across, H up, P out from the front, C hole spacing.
function pullDims(h) {
  const MMi = 1 / 25.4, s = pullShapeOf(h), L = Math.max((+h.lengthMM || 32) * MMi, 0.4), C = (+h.ccMM || 0) * MMi;
  const dH = { bar: 0.4, knob: L, cup: L * 0.42, bin: L * 0.28, pipe: 1, bail: L * 0.4, ring: L * 1.5, latch: L * 0.85 }[s];
  const dP = { bar: Math.min(1.35, 0.9 + L * 0.03), knob: Math.max(0.75, L * 0.85), cup: 0.85, bin: 1.1, pipe: 2, bail: 0.6, ring: 0.45, latch: 0.9 }[s];
  return { s, L, C, H: +h.hMM > 0 ? h.hMM * MMi : dH, P: +h.projMM > 0 ? h.projMM * MMi : dP };
}
// One merged geometry per pull look (cached), so a pull stays ONE mesh, as the boxes were (draw calls, walk file batching).
const PULL_GEO = new Map();
function pullGeo3(h, vertical, turn) {
  const d = pullDims(h), tn = (d.s === 'cup' || d.s === 'bin') && (turn === 1 || turn === -1) ? turn : 0, key = [d.s, d.L, d.C, d.H, d.P, !!vertical, tn].map(v => typeof v === 'number' ? v.toFixed(3) : v).join('|');
  if (PULL_GEO.has(key)) return PULL_GEO.get(key);
  const parts = [], T = THREE, put = (g, x = 0, y = 0, z = 0) => { g.translate(x, y, z); parts.push(g); };
  // Round along x (bar, posts): a cylinder turned to lie on x or z.
  const rodX = (r, len, x, y, z) => { const g = new T.CylinderGeometry(r, r, len, 14); g.rotateZ(Math.PI / 2); put(g, x, y, z); };
  const rodZ = (r0, r1, len, x, y, z0) => { const g = new T.CylinderGeometry(r1, r0, len, 14); g.rotateX(Math.PI / 2); put(g, x, y, z0 + len / 2); };
  const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => { const g = new T.SphereGeometry(r, 16, 10); g.scale(sx, sy, sz); put(g, x, y, z); };
  // A turned profile (r, z) about the z axis (knobs, rosettes).
  const lathe = (pts, x, y) => { const g = new T.LatheGeometry(pts.map(([r, z]) => new T.Vector2(Math.max(r, 0.001), z)), 24); g.rotateX(Math.PI / 2); put(g, x, y, 0); };
  const { s, L, C, H, P } = d;
  if (s === 'bar') {
    const br = Math.min(0.22, Math.max(0.16, H / 2)), cc = C > 0 ? Math.min(C, L - 0.3) : L * 0.7, zb = P - br;
    [-1, 1].forEach(k => { lathe([[0, 0], [0.3, 0], [0.3, 0.06], [0.17, 0.14], [0.13, zb]], k * cc / 2, 0); });
    rodX(br, L - 2 * br, 0, 0, zb); [-1, 1].forEach(k => ball(br, k * (L / 2 - br), 0, zb));
  } else if (s === 'knob') {
    const D = L, r = D / 2;
    lathe([[0, 0], [r * 0.62, 0], [r * 0.62, P * 0.06], [r * 0.32, P * 0.16], [r * 0.26, P * 0.42], [r * 0.78, P * 0.62], [r, P * 0.78], [r * 0.9, P * 0.94], [r * 0.45, P], [0, P]], 0, 0);
  } else if (s === 'cup') {
    // A hood opening down: a curved shell (quarter round in y-z, long along x), closed ends, a plate behind its top edge.
    const R = Math.max(P, H * 0.9), t = 0.07, w = L * 0.86, cy = H * 0.5 - R;
    const ann = new T.Shape(); ann.absarc(0, 0, R, Math.PI / 2, -Math.PI / 9, true); ann.absarc(0, 0, R - t, -Math.PI / 9, Math.PI / 2, false);
    // Turned -90° about y: the profile's x (out) becomes +z, the extrusion runs along -x.
    const sh = new T.ExtrudeGeometry(ann, { depth: w, bevelEnabled: false, curveSegments: 14 }); sh.rotateY(-Math.PI / 2); put(sh, w / 2, cy, 0);
    const endS = new T.Shape(); endS.moveTo(0, 0); endS.absarc(0, 0, R, Math.PI / 2, -Math.PI / 9, true); endS.lineTo(0, 0);
    [-1, 1].forEach(k => { const e = new T.ExtrudeGeometry(endS, { depth: t, bevelEnabled: false, curveSegments: 14 }); e.rotateY(-Math.PI / 2); put(e, k > 0 ? w / 2 : -w / 2 + t, cy, 0); });
    const pl = new T.BoxGeometry(L, Math.min(H * 0.55, R), 0.1); put(pl, 0, cy + R - Math.min(H * 0.55, R) / 2, 0.05);
  } else if (s === 'pipe') {
    // Traced from the client's A29 photo (0.64.689): a thick pipe (H = its diameter), a flat round cap at each end a little
    // wider than the pipe, and at each post a round rod from a slightly dished round wall plate (two small screw holes
    // near its edge) straight out through the pipe, its plain end showing a little past it, a thin ring round the pipe
    // where it goes through. P = how far the pipe's far side is.
    const r = Math.min(H / 2, P / 2.6), zc = P - r, cc = C > 0 ? Math.min(C, L - 2) : L * 0.6, pr = Math.max(0.9, r * 2.5), rr = r * 0.45;
    rodX(r, L - 0.7, 0, 0, zc);
    [-1, 1].forEach(k => {
      const cx = k * (L / 2 - 0.2), px = k * cc / 2;
      const cp = new T.LatheGeometry([[0.001, -0.2], [r * 1.42, -0.2], [r * 1.42, 0.05], [r * 1.3, 0.16], [r * 0.9, 0.21], [0.001, 0.22]].map(([u, v]) => new T.Vector2(u, v)), 20);
      cp.rotateZ(k > 0 ? -Math.PI / 2 : Math.PI / 2); put(cp, cx, 0, zc);                                            // cap
      lathe([[0, 0], [pr, 0], [pr, 0.06], [pr * 0.85, 0.1], [pr * 0.4, 0.15], [0, 0.16]], px, 0);                     // dished wall plate
      [-1, 1].forEach(j => { const ph = new T.TorusGeometry(0.06, 0.025, 6, 12); put(ph, px + j * pr * 0.74, 0, 0.115); });  // its two screw holes
      rodZ(rr, rr, P + r * 0.55 - 0.12, px, 0, 0.12);                                                                   // the rod, through the pipe
      const rg = new T.TorusGeometry(r * 1.06, rr * 0.55, 8, 24); rg.rotateY(Math.PI / 2); put(rg, px, 0, zc);              // thin ring round the pipe
    });
  } else if (s === 'bin') {
    // Traced from the client's A29 photos (0.64.689, Ayden "really look at the handles i sent"), measured off her front
    // photo: one casting with soft edges. A flat ear plate at each end, the full height, a screw hole near its outer edge;
    // between them the hood, open at the back (a strip along the top joins the ears), a flat top, a front face 0.62 of the height,
    // and thin end walls that slant out in plan from the narrower front face (0.33 L each side) to the ears (0.384 L), so
    // straight on they show as a slanted band, and below the lip their bottom edges run out and down to the ears.
    const T3 = 0.15, tw = 0.13, xb = L * 0.384, xf = L * 0.33, lip = H * 0.62, yt = H / 2, yb = -H / 2, bv = 0.035;
    const ext = (sh, d) => new T.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 3, curveSegments: 12 });
    const poly = pts => { const q = new T.Shape(); pts.forEach(([u, v], i) => i ? q.lineTo(u, v) : q.moveTo(u, v)); q.closePath(); return q; };
    const top = ext(poly([[-xb + bv, -bv], [xb - bv, -bv], [xf - bv, -P + bv], [-xf + bv, -P + bv]]), T3 - 2 * bv); top.rotateX(-Math.PI / 2); put(top, 0, yt - T3 + bv, 0);
    const fr = ext(poly([[-xf + bv, yt - lip + bv], [xf - bv, yt - lip + bv], [xf - bv, yt - bv], [-xf + bv, yt - bv]]), T3 - 2 * bv); put(fr, 0, 0, P - T3 + bv);
    const bk = ext(poly([[-xb + bv, yt - H * 0.26 + bv], [xb - bv, yt - H * 0.26 + bv], [xb - bv, yt - bv], [-xb + bv, yt - bv]]), 0.16 - 2 * bv); put(bk, 0, 0, bv);
    [-1, 1].forEach(k => {
      const sd = ext(poly([[bv, yb + bv], [bv, yt - bv], [P - bv, yt - bv], [P - bv, yt - lip + bv]]), tw - 2 * bv); sd.rotateY(-Math.PI / 2);
      sd.translate(k > 0 ? xb - bv : -xb + tw - bv, 0, 0);
      const pa = sd.attributes.position;   // the slant in plan: out at the door, in at the front face
      for (let i = 0; i < pa.count; i++) pa.setX(i, pa.getX(i) - k * (xb - xf) * Math.max(0, Math.min(1, pa.getZ(i) / P)));
      sd.computeVertexNormals(); parts.push(sd);
    });
    [-1, 1].forEach(k => {
      const x0 = k > 0 ? xb - 0.1 : -L / 2 + bv, x1 = k > 0 ? L / 2 - bv : -xb + 0.1;
      const ep = poly([[x0, yb + bv], [x1, yb + bv], [x1, yt - 0.06], [x0, yt - 0.06]]);
      const hx = k * L * 0.438, hy = -H * 0.03, hole = new T.Path(); hole.absarc(hx, hy, 0.09, 0, Math.PI * 2, true); ep.holes.push(hole);
      put(ext(ep, 0.17 - 2 * bv), 0, 0, bv);
      lathe([[0.1, 0.2], [0.14, 0.205], [0.17, 0.2]], hx, hy);    // the hole's eased edge
    });
  } else if (s === 'bail') {
    const cc = C > 0 ? C : L * 0.75, rr = 0.24;
    [-1, 1].forEach(k => lathe([[0, 0], [rr, 0], [rr, 0.08], [rr * 0.6, 0.2], [rr * 0.35, 0.32], [0, 0.34]], k * cc / 2, 0));
    const curve = new T.CatmullRomCurve3([[-cc / 2, 0, 0.3], [-cc / 2 * 0.95, -H * 0.55, 0.42], [-cc * 0.28, -H * 0.95, P], [0, -H, P], [cc * 0.28, -H * 0.95, P], [cc / 2 * 0.95, -H * 0.55, 0.42], [cc / 2, 0, 0.3]].map(p => new T.Vector3(...p)));
    parts.push(new T.TubeGeometry(curve, 28, 0.09, 8, false));
  } else if (s === 'ring') {
    // A small rosette with the ring hanging from it: rosette top to ring bottom = H.
    const rr = Math.max(0.2, L * 0.27), ringR = Math.max(0.25, (H - rr) / 2);
    lathe([[0, 0], [rr, 0], [rr * 0.95, 0.08], [rr * 0.6, 0.18], [rr * 0.3, Math.max(0.24, P * 0.6)], [0, Math.max(0.26, P * 0.65)]], 0, 0);
    const tor = new T.TorusGeometry(ringR, 0.065, 8, 28); put(tor, 0, -ringR, 0.16);
  } else {   // latch: plate with rounded corners, a turn (oval) standing off it on a short neck
    const ps = new T.Shape(), w = L, hh = H, q = Math.min(w, hh) * 0.18;
    ps.moveTo(-w / 2 + q, -hh / 2); ps.lineTo(w / 2 - q, -hh / 2); ps.quadraticCurveTo(w / 2, -hh / 2, w / 2, -hh / 2 + q); ps.lineTo(w / 2, hh / 2 - q); ps.quadraticCurveTo(w / 2, hh / 2, w / 2 - q, hh / 2);
    ps.lineTo(-w / 2 + q, hh / 2); ps.quadraticCurveTo(-w / 2, hh / 2, -w / 2, hh / 2 - q); ps.lineTo(-w / 2, -hh / 2 + q); ps.quadraticCurveTo(-w / 2, -hh / 2, -w / 2 + q, -hh / 2);
    parts.push(new T.ExtrudeGeometry(ps, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1, curveSegments: 4 }));
    rodZ(0.14, 0.12, P * 0.55, 0, 0, 0.16); ball(Math.min(w, hh) * 0.3, 0, 0, P * 0.72, 1.35, 0.85, 0.55);
  }
  if (vertical && (s === 'bar' || s === 'latch' || s === 'pipe')) parts.forEach(q => q.rotateZ(Math.PI / 2));   // before the merge, so its picture's up is up
  // 0.64.701: a cup/bin pull stood on end on a door stile (pullPlacement turn): its hood opening (down, -y) turned to face
  // +x (turn 1) or -x (turn -1).
  if (tn) parts.forEach(q => q.rotateZ(tn * Math.PI / 2));
  let g = pullMerge3(parts);
  g.computeBoundingBox(); g.computeBoundingSphere();
  PULL_GEO.set(key, g); return g;
}
// Merges geometries (non-indexed, position + normal) into one.
function pullMerge3(list) {
  const flat = list.map(g => { const n = g.index ? g.toNonIndexed() : g; if (!n.attributes.normal) n.computeVertexNormals(); return n; });
  const cnt = flat.reduce((a, g) => a + g.attributes.position.count, 0), pos = new Float32Array(cnt * 3), nor = new Float32Array(cnt * 3);
  let o = 0; flat.forEach(g => { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; });
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  // Texture coordinates by the way each face looks (0.64.689): side faces take (z, y), top and bottom (x, z), the rest (x, y),
  // so a picture's up stays up on every face (rust streaks run down the sides too). About 2 1/4" a picture.
  const uv = new Float32Array(cnt * 2), K = 0.45;
  for (let i = 0; i < cnt; i++) { const ax = Math.abs(nor[i * 3]), ay = Math.abs(nor[i * 3 + 1]), az = Math.abs(nor[i * 3 + 2]), x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const [u, v] = ax >= ay && ax >= az ? [z, y] : ay >= az ? [x, z] : [x, y]; uv[i * 2] = u * K; uv[i * 2 + 1] = v * K; }
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
// The pull mesh: (x, y) its centre on the front, face = the front's face (z), standing out toward +z.
function pullMesh3(h, vertical, pm, x, y, face, turn) {
  const m = new THREE.Mesh(pullGeo3(h, vertical, turn), pm); m.position.set(x, y, face);
  m.userData.noBounds = true; return m;
}
// The pull in an elevation (SVG, y down): px, py its centre, fill its finish.
function pullSVG(h, px, py, vertical, fill, turn) {
  const d = pullDims(h), { s, L, C, H } = d;
  // 0.64.701: a cup/bin pull stood on end on a stile (turn as in pullGeo3; SVG y runs down, so the turn is the other way round).
  if ((s === 'cup' || s === 'bin') && (turn === 1 || turn === -1)) return `<g transform="rotate(${-turn * 90} ${Math.round(px * 1000) / 1000} ${Math.round(py * 1000) / 1000})">${pullSVG(h, px, py, false, fill)}</g>`;
  const f = `fill:${fill}`, sk = `fill:none;stroke:${fill};stroke-width:0.14`, R = v => Math.round(v * 1000) / 1000;
  if (s === 'knob') return `<circle class="ev-pull" cx="${R(px)}" cy="${R(py)}" r="${R(L / 2)}" style="${f}"/>`;
  if (s === 'ring') { const ro = Math.max(0.2, L * 0.27), rr = Math.max(0.25, (H - ro) / 2); return `<g class="ev-pull"><circle cx="${R(px)}" cy="${R(py)}" r="${R(ro)}" style="${f}"/><circle cx="${R(px)}" cy="${R(py + rr)}" r="${R(rr)}" style="${sk}"/></g>`; }
  if (s === 'cup') return `<path class="ev-pull" d="M${R(px - L / 2)} ${R(py - H / 2)}H${R(px + L / 2)}V${R(py - H / 2 + 0.12)}C${R(px + L / 2)} ${R(py + H / 2)} ${R(px - L / 2)} ${R(py + H / 2)} ${R(px - L / 2)} ${R(py - H / 2 + 0.12)}Z" style="${f}"/>`;
  if (s === 'bin') { const y0 = py - H / 2, y1 = py + H / 2, xa = L * 0.307, xc = L * 0.361, hx = L * 0.438, hy = py + H * 0.03;   // same outline as the 3D (front view)
    return `<g class="ev-pull"><path d="M${R(px - L / 2)} ${R(y0)}H${R(px + L / 2)}V${R(y1)}H${R(px + xc)}L${R(px + xa)} ${R(y0 + H * 0.62)}H${R(px - xa)}L${R(px - xc)} ${R(y1)}H${R(px - L / 2)}Z" style="${f}"/><circle cx="${R(px - hx)}" cy="${R(hy)}" r="0.09" fill="#fff"/><circle cx="${R(px + hx)}" cy="${R(hy)}" r="0.09" fill="#fff"/></g>`; }
  if (s === 'pipe') { const th = H, cc = C > 0 ? C : L * 0.72, pr = Math.max(0.55, H * 0.8); return vertical
      ? `<g class="ev-pull"><circle cx="${R(px)}" cy="${R(py - cc / 2)}" r="${R(pr)}" style="${f};opacity:0.7"/><circle cx="${R(px)}" cy="${R(py + cc / 2)}" r="${R(pr)}" style="${f};opacity:0.7"/><rect x="${R(px - th / 2)}" y="${R(py - L / 2)}" width="${R(th)}" height="${R(L)}" rx="${R(th / 2)}" style="${f}"/></g>`
      : `<g class="ev-pull"><circle cx="${R(px - cc / 2)}" cy="${R(py)}" r="${R(pr)}" style="${f};opacity:0.7"/><circle cx="${R(px + cc / 2)}" cy="${R(py)}" r="${R(pr)}" style="${f};opacity:0.7"/><rect x="${R(px - L / 2)}" y="${R(py - th / 2)}" width="${R(L)}" height="${R(th)}" rx="${R(th / 2)}" style="${f}"/></g>`; }
  if (s === 'bail') { const cc = C > 0 ? C : L * 0.75; return `<g class="ev-pull"><circle cx="${R(px - cc / 2)}" cy="${R(py)}" r="0.24" style="${f}"/><circle cx="${R(px + cc / 2)}" cy="${R(py)}" r="0.24" style="${f}"/><path d="M${R(px - cc / 2)} ${R(py)}C${R(px - cc / 2)} ${R(py + H * 1.3)} ${R(px + cc / 2)} ${R(py + H * 1.3)} ${R(px + cc / 2)} ${R(py)}" style="${sk}"/></g>`; }
  if (s === 'latch') { const w = vertical ? H : L, hh = vertical ? L : H; return `<g class="ev-pull"><rect x="${R(px - w / 2)}" y="${R(py - hh / 2)}" width="${R(w)}" height="${R(hh)}" rx="${R(Math.min(w, hh) * 0.18)}" style="${f};opacity:0.75"/><ellipse cx="${R(px)}" cy="${R(py)}" rx="${R((vertical ? 0.26 : 0.4) * Math.min(w, hh) * 1.3)}" ry="${R((vertical ? 0.4 : 0.26) * Math.min(w, hh) * 1.3)}" style="${f}"/></g>`; }
  const th = 0.4, cc = C > 0 ? C : L * 0.7;
  return vertical ? `<g class="ev-pull"><rect x="${R(px - th / 2)}" y="${R(py - L / 2)}" width="${th}" height="${R(L)}" rx="${th / 2}" style="${f}"/><circle cx="${R(px)}" cy="${R(py - cc / 2)}" r="0.26" style="${f}"/><circle cx="${R(px)}" cy="${R(py + cc / 2)}" r="0.26" style="${f}"/></g>`
    : `<g class="ev-pull"><rect x="${R(px - L / 2)}" y="${R(py - th / 2)}" width="${R(L)}" height="${th}" rx="${th / 2}" style="${f}"/><circle cx="${R(px - cc / 2)}" cy="${R(py)}" r="0.26" style="${f}"/><circle cx="${R(px + cc / 2)}" cy="${R(py)}" r="0.26" style="${f}"/></g>`;
}
if (typeof module !== 'undefined') module.exports = { pullShapeOf, pullDims, PULL_SHAPES };
