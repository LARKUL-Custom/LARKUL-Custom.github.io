/* ---------- Room trim of a Trim style (0.64.570) ----------
   The walls' half of a Trim style (trimstyle.js): White River's built-up ceiling crown (its pieces stacked) and frieze,
   baseboard with cap and shoe, chair rail, picture-frame wainscot of the style's panel mould, and door and window
   casings with a backband, a header cap (its frieze board carved like the style's frieze), rosette corner blocks or
   plain miters, a keystone, plinth blocks at the floor and a stool and apron under windows; openings of a wall in line
   count too, and a wall finish (stone, shiplap...) takes the place of what it covers. Look only, like Room details:
   every 3D view (Realistic, Walk, walk files, Photo, Blender), painted trim white; nothing here is priced, cut or
   listed. Off draws nothing and leaves the plain casing as it was. */

const RT = { shoe: 0.75, cap: 1.25, capD: 0.875, baseT: 0.625, chairD: 1.125, wPanel: 0.75, wPanelD: 0.5, plinthH: 6.5, plinthOut: 0.375, block: 0.375, capCrown: 2, stoolT: 1, stoolOut: 1.25, need: 8 };
// A piece's look: its color from the style (trimOf().color), painted.
const rtMat3 = (t, k) => (t && typeof trimMat3 === 'function' && trimMat3(t.color(k))) || (typeof rdMats3 === 'function' ? rdMats3().trim : new THREE.MeshStandardMaterial({ color: new THREE.Color('#f7f6f2'), roughness: 0.6 }));
// A wall's trim style, when it has any wall piece on.
function rtOn() { if (typeof trimOf !== 'function') return null; const t = trimOf(); return t.id !== 'off' && t.st.room ? t : null; }

/* ---------- Sweeps ---------- */
// A profile (pts: x across its width from its inner edge, y out from the wall) run len long; cut0/cut1 = 1 for a 45° miter
// at that end (the outer edge longer), 0 square. Placed with basis (across, out, along) at origin o.
function rtStrip(pts, len, cut0, cut1, mat, o, ax, ay, az) {
  if (!(len > 0.05)) return null;
  // keep the basis right-handed (a mirrored one turns the faces inside out): run it from the other end instead
  const cx = ax.y * ay.z - ax.z * ay.y, cy = ax.z * ay.x - ax.x * ay.z, cz = ax.x * ay.y - ax.y * ay.x;
  if (cx * az.x + cy * az.y + cz * az.z < 0) { o = { x: o.x + az.x * len, y: o.y + az.y * len, z: o.z + az.z * len }; az = { x: -az.x, y: -az.y, z: -az.z }; const k = cut0; cut0 = cut1; cut1 = k; }
  const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, p.y))), g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false, curveSegments: 4 });
  if (cut0 || cut1) {
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), z = pa.getZ(i); if (z < 1e-4) pa.setZ(i, z - cut0 * x); else if (z > len - 1e-4) pa.setZ(i, z + cut1 * x); }
    pa.needsUpdate = true; g.computeVertexNormals();
  }
  if (typeof extrudeUV3 === 'function') extrudeUV3(g, mat, true);
  const me = new THREE.Mesh(g, mat), M = new THREE.Matrix4();
  M.makeBasis(new THREE.Vector3(ax.x, ax.y, ax.z), new THREE.Vector3(ay.x, ay.y, ay.z), new THREE.Vector3(az.x, az.y, az.z)); M.setPosition(o.x, o.y, o.z);
  me.matrixAutoUpdate = false; me.matrix.copy(M); me.castShadow = me.receiveShadow = true;
  return me;
}
// A run along a wall group's x (x0..x1) of an outline (x out from the wall, y up), standing at height z.
function rtRun(pts, x0, x1, z, mat) {
  if (!(x1 - x0 > 0.05)) return null;
  const P = pts.map(p => ({ x: p.y, y: p.x })); // across = up, out = out
  return rtStrip(P, x1 - x0, 0, 0, mat, { x: x0, y: z, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }, { x: 1, y: 0, z: 0 });
}
const rtRect = (w, t) => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: t }, { x: 0, y: t }];
// Outlines (x out, y up from the bottom).
function rtBasePts(h, t, cap) {
  const P = [{ x: 0, y: 0 }, { x: t, y: 0 }, { x: t, y: h - (cap ? 0.6 : 0.4) }];
  // a small ogee or round-over at the top of the board
  for (let i = 1; i <= 6; i++) { const a = Math.PI / 2 * i / 6; P.push({ x: t - 0.3 * Math.sin(a) * (cap ? 0.6 : 1), y: h - (cap ? 0.6 : 0.4) + (cap ? 0.6 : 0.4) * Math.sin(a) }); }
  P.push({ x: 0, y: h });
  return P;
}
function rtCapPts(h, d) { // base cap / small bed mould: a cove up to a bead
  const P = [{ x: 0, y: 0 }, { x: d * 0.3, y: 0 }];
  for (let i = 1; i <= 6; i++) { const a = Math.PI / 2 * i / 6; P.push({ x: d * 0.3 + d * 0.45 * (1 - Math.cos(a)), y: h * 0.62 * Math.sin(a) }); }
  for (let i = 1; i <= 6; i++) { const a = -Math.PI / 2 + Math.PI * i / 6; P.push({ x: d * 0.75 + d * 0.25 * Math.cos(a), y: h * 0.81 + h * 0.19 * Math.sin(a) }); }
  P.push({ x: 0, y: h }); return P;
}
function rtShoePts(r) { const P = [{ x: 0, y: 0 }]; for (let i = 0; i <= 6; i++) { const a = Math.PI / 2 * i / 6; P.push({ x: r * Math.cos(a), y: r * Math.sin(a) }); } return P; }
function rtChairPts(h, d) {
  const P = [{ x: 0, y: 0 }, { x: d * 0.55, y: 0 }];
  for (let i = 1; i <= 8; i++) { const a = -Math.PI / 2 + Math.PI * i / 8; P.push({ x: d * 0.55 + d * 0.45 * Math.cos(a), y: h * 0.32 + h * 0.32 * Math.sin(a) }); }
  P.push({ x: d * 0.6, y: h * 0.7 });
  for (let i = 1; i <= 6; i++) { const a = Math.PI * i / 6; P.push({ x: d * 0.6 - d * 0.25 * Math.sin(a) * 0.6, y: h * 0.7 + h * 0.3 * (1 - Math.cos(a)) / 2 }); }
  P.push({ x: 0, y: h }); return P;
}
// A casing: x across its width (0 at the opening edge), y out from the wall.
function rtCasingPts(w, kind) {
  const P = [{ x: 0, y: 0 }, { x: 0, y: 0.5 }];
  if (kind === 'flute') {
    // a flat face with five flutes between two beads, thicker at its outer edge
    P.push({ x: 0.25, y: 0.75 });
    const n = 5, a = 0.45, b = w - 0.55, p = (b - a) / n;
    for (let i = 0; i < n; i++) { const x0 = a + i * p; P.push({ x: x0 + p * 0.12, y: 0.75 }); for (let k = 1; k < 6; k++) { const t = k / 6; P.push({ x: x0 + p * (0.12 + 0.76 * t), y: 0.75 - 0.2 * Math.sin(Math.PI * t) }); } P.push({ x: x0 + p * 0.88, y: 0.75 }); }
    P.push({ x: w - 0.35, y: 0.75 }, { x: w - 0.2, y: 0.875 }, { x: w, y: 0.875 }, { x: w, y: 0 });
  } else {
    for (let i = 1; i <= 8; i++) { const t = i / 8, s = t * t * (3 - 2 * t); P.push({ x: w * 0.65 * t, y: 0.5 + 0.2 * s }); }
    P.push({ x: w * 0.72, y: 0.72 }, { x: w * 0.8, y: 0.875 }, { x: w, y: 0.875 }, { x: w, y: 0 });
  }
  return P;
}

/* ---------- Walls ---------- */
// The stretches [x0, x1] where everything between z0 and z1 is bare wall.
function rtSpans(rects, z0, z1) {
  const xs = rects.filter(r => r[2] <= z0 + 0.01 && r[3] >= z1 - 0.01).map(r => [r[0], r[1]]).sort((a, b) => a[0] - b[0]), out = [];
  xs.forEach(([a, b]) => { const l = out[out.length - 1]; if (l && a <= l[1] + 0.01) l[1] = Math.max(l[1], b); else out.push([a, b]); });
  return out;
}
// Stretches less the openings in this wall widened by how far the style's casing and plinths stand past them.
function rtLessOpenings(segs, holes) {
  let out = segs.map(s => s.slice());
  holes.forEach(([a, b]) => { out = out.flatMap(([x0, x1]) => (b <= x0 || a >= x1 ? [[x0, x1]] : [[x0, Math.min(x1, a)], [Math.max(x0, b), x1]]).filter(q => q[1] - q[0] >= 0.5)); });
  return out;
}
// Openings on this wall, and on a wall in line with it (a window set past a wall's end runs on into the next one, like
// Tracy Argyle's kitchen window): [from, to, fixture] along this wall's face, widened by the casing.
function rtHoles(w, F, ext) {
  const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1, ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
  const along = (h, o) => { const Lh = Math.hypot(h.x2 - h.x1, h.y2 - h.y1) || 1, px = h.x1 + (h.x2 - h.x1) / Lh * o, py = h.y1 + (h.y2 - h.y1) / Lh * o; return (px - w.x1) * ux + (py - w.y1) * uy; };
  const inLine = h => { if (h === w) return true; const Lh = Math.hypot(h.x2 - h.x1, h.y2 - h.y1) || 1, cr = Math.abs(((h.x2 - h.x1) / Lh) * uy - ((h.y2 - h.y1) / Lh) * ux);
    return cr < 0.01 && Math.abs((h.x1 - w.x1) * uy - (h.y1 - w.y1) * ux) < 1; };
  return (typeof fixtList === 'function' ? fixtList() : []).filter(f => fixtHole(f)).flatMap(f => { const h = (S.walls || []).find(x => x.id === f.wall); if (!h || !inLine(h)) return [];
    const a = F.x(along(h, f.off)), b = F.x(along(h, f.off + f.w)); return [[Math.min(a, b) - ext, Math.max(a, b) + ext, f]]; });
}
function roomTrim3(w, side) {
  const t = rtOn(); if (!t || !w || w.hidden || w.island || typeof wdFree !== 'function') return null;
  const R = t.st.room, H = +w.height || 96, Mk = k => rtMat3(t, k), { F, rects } = wdFree(w, side, H, 1, true);
  if (!rects.length || F.len < 6) return null;
  const grp = wallGroup(w, side, side === 1 ? F.lo : F.hi), add = o => { if (o) grp.add(o); };
  const cw = R.casing && t.on('rCase') ? rtCaseW(t) : CASE, ext = Math.max(0, cw - CASE) + (R.casing && t.on('rCase') && t.on('rPlinth') ? RT.plinthOut : 0);
  const holes = rtHoles(w, F, ext);
  // a wall finish (stone, shiplap, board and batten, wainscot: walldetail.js) takes the place of the trim it covers
  const dh = w.detail && typeof WD_DEF !== 'undefined' && WD_DEF[w.detail.kind] ? (+w.detail.h > 0 ? Math.min(+w.detail.h, H) : H) : 0;
  // Ceiling crown (a White River built-up: its pieces stacked as listed, bottom to top) and the style's frieze under it:
  // where the wall is bare from their bottom (and room for a cabinet's crown under it where cabinets stand) to the ceiling.
  const CR = R.crown && t.on('rCrown') ? R.crown : null, FR = R.frieze && t.on('rFrieze') ? R.frieze : null;
  // It runs round the whole room (Ayden 2026-12-18 "the style doesnt even follow the room"): over cabinets it steps down to
  // what fits between their crown and the ceiling: the whole build-up, the crown alone, its top piece, or nothing where
  // the cabinets' crown meets the ceiling.
  if ((CR || FR) && dh < H - 2) {
    const P = k => (typeof wrPart === 'function' && wrPart(k)) || null, top = CR && (CR.parts || []).slice().reverse().find(k => P(k) && /crown|cove/.test(P(k)[4]));
    const cabUp = t.on('cCrown') ? 6 : 1, ch = CR ? CR.h : 0, fh = FR ? FR.h : 0;
    const modes = [['full', ch + fh], ['crown', ch], ['top', top ? P(top)[1] : 0]].filter(m => m[1] > 0);
    // the room under the ceiling: the cabinets' own crown is drawn above their tops (not a blocker in rects), so over a
    // cabinet the crown keeps clear of it; over a window or door head it runs right down to it
    const tops = (S.cabinets || []).filter(c => c.wall === w.id && !c.autoOf).map(c => { const a = F.x(+c.off || 0), b = F.x((+c.off || 0) + (+c.w || 0)); return [Math.min(a, b), Math.max(a, b), (+c.elev || 0) + (+c.h || 0)]; });
    const overCab = r => tops.some(([a, b, z]) => a < r[1] - 0.25 && b > r[0] + 0.25 && Math.abs(z - r[2]) < 1.5);
    const at = r => { if (!(r[3] >= H - 0.01) || r[2] < dh) return null; const room = r[2] < 0.01 ? Infinity : H - r[2] - (overCab(r) ? cabUp : 0.25); const m = modes.find(q => q[1] <= room); return m ? m[0] : null; };
    modes.forEach(([mode, mh]) => rtSpans(rects.filter(r => at(r) === mode).map(r => [r[0], r[1], H - mh, H]), H - mh, H).forEach(([x0, x1]) => {
      if (mode === 'top') { add(rtPiece(top, x0, x1, H - mh, 0, Mk('rCrown'))); return; }
      if (CR) add(rtCrownStack(CR, x0, x1, H - ch, Mk('rCrown')));
      if (FR && mode === 'full') add(rtPiece(FR.sku, x0, x1, H - ch - fh, 0, Mk('rFrieze')));
    }));
  }
  // Baseboard (cap, shoe) along bare wall at the floor, stopping at the casings and plinths; a built-up base carries the
  // carving of its fanciest piece along its cap.
  const B = R.base && t.on('rBase') && !dh ? R.base : null;
  const MB = Mk('rBase'), MC = Mk('rChair'), MW = Mk('rWains');
  if (B) rtLessOpenings(rtSpans(rects, 0, B.h), holes.map(q => q.slice(0, 2))).forEach(([x0, x1]) => {
    const bh = B.cap ? B.h - RT.cap + 0.25 : B.h, bt = Math.max(0.5, Math.min(B.d, 1.5) - (B.cap ? 0.375 : 0));
    add(rtRun(rtBasePts(bh, bt, B.cap), x0, x1, 0, MB));
    if (B.cap) { add(rtRun(rtCapPts(RT.cap, bt + 0.375), x0, x1, bh - 0.25, MB)); if (B.orn) add(rtOrnRun({ id: 'rt-b-' + B.orn, d: 0.4, orn: { k: B.orn, y0: 0, y1: 1, x: 0, dz: 1 } }, 0.75, x0, x1, bh - 0.9, bt + 0.05, MB)); }
    if (B.shoe) add(rtRun(rtShoePts(RT.shoe).map(p => ({ x: p.x + bt, y: p.y })), x0, x1, 0, MB));
  });
  // Chair rail, and picture frames of the style's panel moulding under it.
  const C = R.chair && t.on('rChair') && dh < 30 ? R.chair : null, W = R.panel && t.on('rWains') && dh < 30 ? R.panel : null, cz = R.chair ? R.chair.z : 34, chH = C ? C.h : 0;
  if (C || W) {
    const baseTop = B ? B.h : 0;
    const segs = rtLessOpenings(rtSpans(rects, W ? 0 : cz, cz + chH), holes.map(q => q.slice(0, 2)));
    segs.forEach(([x0, x1]) => {
      if (C) { add(rtRun(rtChairPts(C.h, Math.min(C.d, 1.75)), x0, x1, cz, MC)); if (C.orn) add(rtOrnRun({ id: 'rt-c-' + C.orn, d: 0.4, orn: { k: C.orn, y0: 0, y1: 1, x: 0, dz: 1 } }, Math.min(1.25, C.h * 0.3), x0, x1, cz + C.h * 0.05, Math.min(C.d, 1.75) * 0.55, MC)); }
      if (W) {
        const fwid = Math.min(W.h, 2.75), z0 = baseTop + 3, z1 = cz - 3, L = x1 - x0, gap = 4; if (z1 - z0 < 5 + 2 * fwid || L < 14) return;
        const n = Math.max(1, Math.round((L - gap) / (30 + gap))), fw = (L - gap * (n + 1)) / n;
        if (fw < 8 + 2 * fwid) return;
        for (let i = 0; i < n; i++) rtFrame(grp, x0 + gap + i * (fw + gap), z0, fw, z1 - z0, MW, fwid, Math.min(W.d, 1.25));
      }
    });
  }
  grp.userData.roomTrim = w.id;
  return grp.children.length ? grp : null;
}
// One White River piece (trimstyle.js wrMolding: its outline and carving) run along the wall, standing off it by off.
function rtPiece(sku, x0, x1, z, off, M) {
  const m = typeof wrMolding === 'function' && wrMolding(sku); if (!m || !(x1 - x0 > 0.5)) return null;
  const g = new THREE.Group(), r = rtRun(m.pts.map(p => ({ x: p.x + off, y: p.y })), x0, x1, z, M); if (r) g.add(r);
  const om = m.orn && trimOrn3(m, m.h, x1 - x0, 0, 0, M, -off);
  if (om) { om.rotation.y = -Math.PI / 2; om.position.set(x1, z, 0); g.add(om); }
  return g;
}
// A built-up crown (White River LCD): its pieces bottom to top, faces scaled to the detail's height; boards step out a
// board's thickness each, a molding stands on the face of what is under it and the next one sits on its top lip.
function rtCrownStack(CR, x0, x1, z, M) {
  const P = k => (typeof wrPart === 'function' && wrPart(k)) || null, list = (CR.parts || [CR.sku]).filter(k => P(k) && P(k)[4] !== 'block');
  if (!list.length) return null;
  const sum = list.reduce((a, k) => a + P(k)[1], 0), sc = Math.min(1, CR.h / sum), g = new THREE.Group();
  let zz = z + Math.max(0, CR.h - sum * sc), off = 0, boards = 0;
  list.forEach(k => {
    const p = P(k), h = p[1] * sc, fam = p[4];
    if (fam === 'board') { const b = rtRun(rtRect(0.75, h).map(q => ({ x: q.x + off, y: q.y })), x0, x1, zz, M); if (b) g.add(b); if (boards++) off += 0.75; }
    else { const pc = rtPiece(k, x0, x1, zz, off, M); if (pc) g.add(pc); if (fam === 'crown' || fam === 'cove') off += p[2] * 0.85; }
    zz += h;
  });
  return g;
}
// A carved band (trimstyle.js trimOrn3) run along the wall, on a thin backer.
function rtOrnRun(m, h, x0, x1, z, back, M) {
  const len = x1 - x0; if (!(len > 1) || typeof trimOrn3 !== 'function') return null;
  const g = new THREE.Group();
  const b = rtRun(rtRect(back * 0.4, h), x0, x1, z, M); if (b) g.add(b);
  const om = trimOrn3({ ...m, d: back }, h, len, 0, 0, M, -back * 0.4);
  if (om) { om.rotation.y = -Math.PI / 2; om.position.set(x1, z, 0); g.add(om); }
  return g;
}
// A rectangle of panel moulding (a bead) on the wall, mitered at its corners.
function rtFrame(grp, x, z, w, h, M, pw, pd) {
  pw = pw || RT.wPanel; pd = pd || RT.wPanelD;
  // a panel mould: a bead at its inner edge, an ogee out to a lip at its outer edge
  const P = [{ x: 0, y: 0 }]; for (let i = 0; i <= 6; i++) { const a = Math.PI * i / 6; P.push({ x: pw * 0.15 - Math.cos(a) * pw * 0.15, y: pd * (0.55 + 0.25 * Math.sin(a)) }); }
  for (let i = 1; i <= 8; i++) { const t = i / 8, s = t * t * (3 - 2 * t); P.push({ x: pw * (0.3 + 0.6 * t), y: pd * (0.55 + 0.45 * Math.sin(Math.PI * s)) }); }
  P.push({ x: pw, y: pd * 0.35 }, { x: pw, y: 0 });
  const out = { x: 0, y: 0, z: 1 };
  [[{ x, y: z, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, w], // bottom: across up, along +x
    [{ x, y: z + h, z: 0 }, { x: 0, y: -1, z: 0 }, { x: 1, y: 0, z: 0 }, w], // top
    [{ x, y: z, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, h], // left
    [{ x: x + w, y: z, z: 0 }, { x: -1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, h]].forEach(([o, ax, az, len]) => {
    // the outline's x runs from the frame's outer edge inward
    const me = rtStrip(P, len, -1, -1, M, o, ax, out, az); if (me) grp.add(me);
  });
}

/* ---------- Casings ---------- */
// The casing of an opening (fixtures.js fixt3d, a door, window or cased opening in the wall), drawn on both faces of the
// wall instead of the plain flat casing. grp is the wall's group (x along the wall, y up, z through it 0..T).
// Returns false when the style draws none here (the plain casing is drawn).
// How wide the casing stands round an opening (casing and its backband).
function rtCaseW(t) { const R = t.st.room, bb = R.backband && t.on('rBack') ? R.backband : null; return Math.min(R.casing.w, 7) + (bb ? Math.min(bb.h, 3) - 0.25 : 0); }
function rtBackPts(w, d) { // a backband: x across from where it laps the casing, y out from the wall
  const P = [{ x: 0, y: 0 }, { x: 0, y: 1.125 }, { x: w * 0.2, y: d * 0.95 }];
  for (let i = 1; i <= 8; i++) { const t = i / 8, s = t * t * (3 - 2 * t); P.push({ x: w * (0.2 + 0.7 * t), y: d * (0.95 - 0.4 * s) }); }
  P.push({ x: w, y: d * 0.5 }, { x: w, y: 0 }); return P;
}
function trimCasing3(f, grp, T, a0, a1, z0, z1, hot) {
  const t = rtOn(); if (!t || f.bare || !t.on('rCase') || !t.st.room.casing) return false;
  const R = t.st.room, cw = Math.min(R.casing.w, 7), Mk = k => hot || rtMat3(t, k), M = Mk('rCase'), MB = Mk('rBack'), door = f.kind === 'door' || f.kind === 'opening' && !f.elev, floor = door ? (+f.elev || 0) : null;
  const bb = R.backband && t.on('rBack') ? { w: Math.min(R.backband.h, 3), d: Math.max(1.25, Math.min(R.backband.d, 2.5)) } : null, ew = rtCaseW(t);
  const P = k => (typeof wrPart === 'function' && k && wrPart(k)) || null, plH = P(R.plinth) && +P(R.plinth)[5] > 0 ? +P(R.plinth)[5] : RT.plinthH;
  const prof = rtCasingPts(cw, R.casing.kind), plinth = door && t.on('rPlinth'), ros = t.on('rRos'), cap = !ros && t.on('rCap');
  const mid = (a0 + a1) / 2, iw = a1 - a0, w = typeof wall === 'function' ? wall(f.wall) : null, H = (w && +w.height) || 96;
  // Room beside the opening on each face (Ayden 2026-12-18, uppers right beside the sink window: "its not right on the
  // walls either"): a cabinet beside it cuts the casing, cap and stool back to it, the legs go where there is no room
  // for them, and a header cap is drawn only where it fits under the ceiling crown.
  const room = (sd, zA, zB) => { let g = Infinity; (S.cabinets || []).forEach(c => { if (c.wall !== f.wall || c.autoOf) return; // either face: a cabinet on the other face is rare, and harmless to keep clear of
    const e0 = +c.elev || 0, e1 = e0 + (+c.h || 0); if (e1 <= zA + 0.01 || e0 >= zB - 0.01) return; const c0 = +c.off || 0, c1 = c0 + (+c.w || 0);
    if (c1 <= a0 + 0.5) g = Math.min(g, a0 - c1); if (c0 >= a1 - 0.5) g = Math.min(g, c0 - a1); }); return g; };
  const crownH = R.crown && t.on('rCrown') ? R.crown.h + (R.frieze && t.on('rFrieze') ? R.frieze.h : 0) : 0;
  const capFits = H - z1 - crownH >= Math.min(cw, 6) + RT.capCrown + 1;
  [[T, false], [0, true]].forEach(([face, flip]) => {
    const g = new THREE.Group(); g.position.set(mid, 0, face); if (flip) g.rotation.y = Math.PI; grp.add(g);
    const add = o => { if (o) g.add(o); }, out = { x: 0, y: 0, z: 1 }, L = -iw / 2, Rr = iw / 2;
    const legBot = plinth ? floor + plH : door ? floor : z0, headZ = z1;
    const gH = room(0, headZ - 1, H), gS = room(0, z0 - 6, z0 + 1), legOk = room(0, legBot, headZ) >= Math.min(cw, 3), capF = cap && capFits && gH >= 1.5, rosF = ros && gH >= ew + 0.25;
    // how far the head and the stool may reach past the opening's edge (the same both sides, kept even)
    const reachH = Math.min(ew + 0.75, gH), reachS = Math.min(ew + 0.75, gS);
    const blk = ros ? ew + 0.25 : 0;
    // legs: across from the opening edge outward; mitered into the head unless blocks or a cap stop them square
    const miter = legOk && !rosF && !capF ? 1 : 0, legLen = headZ - legBot;
    if (legOk) {
      add(rtStrip(prof, legLen, 0, miter, M, { x: L, y: legBot, z: 0 }, { x: -1, y: 0, z: 0 }, out, { x: 0, y: 1, z: 0 }));
      add(rtStrip(prof, legLen, 0, miter, M, { x: Rr, y: legBot, z: 0 }, { x: 1, y: 0, z: 0 }, out, { x: 0, y: 1, z: 0 }));
    }
    if (bb && legOk && gH >= ew) {
      // the backband round the outer edge, lapping the casing 1/4"; mitered over the head with plain miters
      const bp = rtBackPts(bb.w, bb.d), bl = legLen + (miter ? cw - 0.25 : 0);
      add(rtStrip(bp, bl, 0, miter, MB, { x: L - cw + 0.25, y: legBot, z: 0 }, { x: -1, y: 0, z: 0 }, out, { x: 0, y: 1, z: 0 }));
      add(rtStrip(bp, bl, 0, miter, MB, { x: Rr + cw - 0.25, y: legBot, z: 0 }, { x: 1, y: 0, z: 0 }, out, { x: 0, y: 1, z: 0 }));
      if (miter) add(rtStrip(bp, iw + 2 * cw - 0.5, 1, 1, MB, { x: L - cw + 0.25, y: headZ + cw - 0.25, z: 0 }, { x: 0, y: 1, z: 0 }, out, { x: 1, y: 0, z: 0 }));
    }
    if (rosF) {
      // corner blocks with a rosette, the head between them
      [L - ew - 0.125, Rr - 0.125].forEach(x => {
        add(rtStrip(rtRect(blk, 1.125), blk, 0, 0, Mk('rRos'), { x, y: headZ, z: 0 }, { x: 1, y: 0, z: 0 }, out, { x: 0, y: 1, z: 0 }));
        add(rtRosette(x + blk / 2, headZ + blk / 2, blk * 0.36, 1.125, Mk('rRos')));
      });
      add(rtStrip(prof, iw, 0, 0, M, { x: L, y: headZ, z: 0 }, { x: 0, y: 1, z: 0 }, out, { x: 1, y: 0, z: 0 }));
    } else if (capF) {
      // a header: a frieze board as tall as the casing is wide (carved with the style's frieze when it has one), a bead
      // under it, a crown cap on top, 1/2" past the legs (less where a cabinet stands beside it)
      const x0 = L - reachH + 0.25, wd = iw + 2 * reachH - 0.5, fh = Math.min(cw, 6), fr = R.frieze && t.on('rFrieze') ? R.frieze : null;
      add(rtStrip(rtRect(fh, 0.875), wd - 0.5, 0, 0, Mk('rCap'), { x: x0 + 0.25, y: headZ, z: 0 }, { x: 0, y: 1, z: 0 }, out, { x: 1, y: 0, z: 0 }));
      const fm = fr && typeof wrMolding === 'function' ? wrMolding(fr.sku) : null;
      if (fm && fm.orn) { const om = trimOrn3({ ...fm, d: 0.6, orn: { ...fm.orn, y0: 0.1, y1: 0.9, x: 0, dz: 1 } }, fh, wd - 1.5, 0, 0, Mk('rCap'), -0.875);
        if (om) { om.rotation.y = Math.PI / 2; om.position.set(x0 + 0.75, headZ, 0); g.add(om); } }
      const cp = rtCapPts(RT.capCrown, 1.75).map(p => ({ x: p.y, y: p.x }));
      add(rtStrip(cp, wd, 0, 0, Mk('rCap'), { x: x0, y: headZ + fh, z: 0 }, { x: 0, y: 1, z: 0 }, out, { x: 1, y: 0, z: 0 }));
      add(rtStrip(rtRect(0.875, 1.875), wd + 0.5, 0, 0, Mk('rCap'), { x: x0 - 0.25, y: headZ + fh + RT.capCrown, z: 0 }, { x: 0, y: 1, z: 0 }, out, { x: 1, y: 0, z: 0 }));
    } else {
      add(rtStrip(prof, iw, miter, miter, M, { x: L, y: headZ, z: 0 }, { x: 0, y: 1, z: 0 }, out, { x: 1, y: 0, z: 0 }));
    }
    // a keystone in the middle of the head
    const kp = t.on('rKey') && P(R.key);
    if (kp) { const kh = Math.min(kp[1], cw + 2), kw = Math.min(kh * 0.8, iw * 0.3), kd = Math.max(1.125, Math.min(kp[2], 2)) + 0.25;
      const sh = new THREE.Shape([new THREE.Vector2(-kw * 0.36, 0), new THREE.Vector2(kw * 0.36, 0), new THREE.Vector2(kw / 2, kh), new THREE.Vector2(-kw / 2, kh)]);
      const me = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: kd, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 }), Mk('rKey'));
      me.position.set(0, headZ - kh * 0.25, 0); me.castShadow = true; g.add(me); }
    if (plinth && legOk) [L - ew - RT.plinthOut / 2, Rr - RT.plinthOut / 2].forEach(x => add(rtStrip(rtRect(ew + RT.plinthOut, Math.max(1.125, bb ? bb.d + 0.125 : 1.125)), plH, 0, 0, Mk('rPlinth'), { x, y: floor, z: 0 }, { x: 1, y: 0, z: 0 }, out, { x: 0, y: 1, z: 0 })));
    if (!door) {
      if (t.on('rStool') && R.stool) {
        // the stool (sill) the casing stands on and the apron under it
        const ra = Math.max(0, Math.min(reachS, ew) - 0.5);
        add(rtStrip(rtRect(RT.stoolT, RT.stoolOut + (bb ? bb.d : 0.875)), iw + 2 * reachS, 0, 0, Mk('rStool'), { x: L - reachS, y: z0 - RT.stoolT, z: 0 }, { x: 0, y: 1, z: 0 }, out, { x: 1, y: 0, z: 0 }));
        add(rtStrip(rtCasingPts(Math.min(cw, 4.5), R.casing.kind), iw + 2 * ra, 0, 0, Mk('rStool'), { x: L - ra, y: z0 - RT.stoolT, z: 0 }, { x: 0, y: -1, z: 0 }, out, { x: 1, y: 0, z: 0 }));
      } else add(rtStrip(prof, iw, miter, miter, M, { x: L, y: z0, z: 0 }, { x: 0, y: -1, z: 0 }, out, { x: 1, y: 0, z: 0 }));
    }
  });
  return true;
}
// A turned rosette on a corner block: a bead ring round a dome.
function rtRosette(cx, cy, r, z, M) {
  const P = [[0.001, 0.42], [0.2, 0.4], [0.36, 0.3], [0.42, 0.14], [0.5, 0.12], [0.6, 0.2], [0.72, 0.26], [0.84, 0.2], [0.9, 0.08], [1, 0.04], [1, 0]];
  const lg = new THREE.LatheGeometry(P.slice().reverse().map(([a, h]) => new THREE.Vector2(a * r, h * r * 0.9)), 28), me = new THREE.Mesh(lg, M);
  me.rotation.x = Math.PI / 2; me.position.set(cx, cy, z); me.castShadow = true;
  return me;
}
