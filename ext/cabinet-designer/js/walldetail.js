// Wall details and scribed walls (0.63.4, Ayden 2026-11-24: "give me a stone/panel option for walls, so i can add stone and
// depth based wall details to walls, i can select an option for things to be able to be scribed to the wall like fillers
// and panels, this would cost extra to scribe to those walls, like $50 each wall").
//
// w.detail = { kind: 'stone'|'shiplap'|'batten'|'wainscot', stone: tile|sand|ledge|field, h, depth, color } on a wall: real depth
// on the room side of the wall (3D, Realistic, Walk and the walk file, and drawn in the elevation). It stops round cabinets,
// appliances, doors and windows. Look only: cabinets keep their places, and nothing is cut or priced for it.
// w.scribe (with w.scribeX, the extra width, 1/2" to start): fillers against the wall and end panels backed by it are cut
// that much wider to scribe, and the quote adds the price sheet's Scribe charge for each scribed wall ($50 to start).
'use strict';
// Stone photos from Poly Haven (CC0): Rustic Stone Wall 02 (Amal Kumar) and Stone Wall (Charlotte Baglioni, Dario Barresi).
// The color picture has its ambient occlusion multiplied in; the depth picture is the height (white = stone face).
// size: inches one copy of the picture covers (1.5 m and 2 m in real life).
// Tiles and fireplace stone (0.63.6, Ayden 2026-11-24: "make it look more like tileing type of stone", "look for more
// backsplash tile and like fireplace stone"), all Poly Haven CC0: Stone tile = stone_tile_wall (Rob Tuytel, made grey so it
// takes a Color well), Sandstone tile = seaworn_sandstone_brick (Rob Tuytel), Subway = long_white_tiles (Jenelle van
// Heerden, Sergej Majboroda), Square mosaic = rounded_square_tiled_wall, Herringbone =
// herringbone_concrete_tile, White brick = whitewashed_brick (Charlotte Baglioni), Stacked stone = stacked_stone_wall,
// Stacked granite = granite_wall (Dimitrios Savva), Slate = castle_wall_slates, White sandstone = white_sandstone_bricks,
// Red brick = red_brick_03 (Rob Tuytel). g: the group in the Stone list; depth: starting depth off the wall (tile is thin).
// New stone details start on Stone tile; saved ones with no pick stay Ledgestone.
const WD_T = (name, f, size, color, g, depth) => ({ name, col: `textures/walls/${f}.jpg`, disp: `textures/walls/${f}-depth.jpg`, size, color, g, depth });
const WALL_STONES = {
  subway: WD_T('Stacked subway', 'subway', 90, '#c4beaf', 'Backsplash tile', 0.5),
  square: WD_T('Square mosaic', 'squaretile', 78.75, '#7a6c5c', 'Backsplash tile', 0.5),
  herring: WD_T('Herringbone', 'herringbone', 70.9, '#847d72', 'Backsplash tile', 0.5),
  tile: WD_T('Stone tile', 'stonetile', 78.75, '#aaaaaa', 'Backsplash tile', 0.75),
  sand: WD_T('Sandstone tile', 'sandstonetile', 66.5, '#7b6a56', 'Backsplash tile', 0.75),
  stacked: WD_T('Stacked stone', 'stacked', 78.75, '#58402c', 'Fireplace stone'),
  granite: WD_T('Stacked granite', 'granite', 74.8, '#6a5944', 'Fireplace stone'),
  slate: WD_T('Slate', 'slate', 98.4, '#564e3f', 'Fireplace stone'),
  whitesand: WD_T('White sandstone', 'whitesand', 78.75, '#837b6a', 'Fireplace stone'),
  ledge: { ...WD_T('Ledgestone', 'ledgestone', 59, '#a8977f', 'Fireplace stone') },
  field: { ...WD_T('Fieldstone', 'fieldstone', 78.75, '#b4a993', 'Fireplace stone'), jw: 1 },
  // 0.64.676 (Ayden 2026-12-23, Tracy Argyle: the client picked West Desert, photo of the sample pillar): laid from the
  // sample's own stones in a seamless wall by tools/west-desert-stone.py, light mortar joint about 1" pointed nearly flush
  // (jw: wide enough to take in the joints' meeting points, jd: joint depth, lightJoint: joints shaded only a little).
  westdesert: { ...WD_T('West Desert', 'westdesert', 96, '#a39886', 'Fireplace stone'), jw: 1.8, jd: 0.6, lightJoint: true, gain: 1.3 },
  whitebrick: WD_T('White brick', 'whitebrick', 78.75, '#978c80', 'Fireplace stone', 1),
  redbrick: WD_T('Red brick', 'redbrick', 39.4, '#5a463f', 'Fireplace stone', 1),
  // 0.64.505 (Covered Bridge T1, Zia Tile Casablanca 4x4 zellige): drawn by tools/zellige-tile.py, glazed (gloss: shiny
  // faces, matte grout).
  zellige: { ...WD_T('Zellige 4x4, handmade', 'zellige', 24, '#ebe6db', 'Backsplash tile', 0.375), jw: 0.3, gloss: true },
  // 0.64.508 (Covered Bridge wet room ID-6.14/6.15: microcement walls): trowelled cement plaster, no joints
  // (tools/microcement-wall.py), thin.
  microcement: { ...WD_T('Microcement', 'microcement', 72, '#d8d1c4', 'Plaster', 0.125), jw: 0.1 },
};
// Colors offered for stone and tile (any other from the color picker).
const WD_TINTS = [['#f2efe8', 'White'], ['#e6dccb', 'Cream'], ['#d4c6ad', 'Beige'], ['#c8c8c4', 'Light grey'], ['#9a9a96', 'Grey'], ['#5a5b5e', 'Charcoal'],
  ['#2a2a2c', 'Black'], ['#a3ad92', 'Sage'], ['#7f9aa6', 'Blue grey'], ['#2e3a4e', 'Navy'], ['#3f5a4a', 'Green'], ['#b5694a', 'Terracotta']];
const WALL_DETAILS = [['', 'None'], ['stone', 'Stone'], ['shiplap', 'Shiplap'], ['batten', 'Board and batten'], ['wainscot', 'Wainscot panels']];
// Starting height (0 = to the ceiling) and depth off the wall of each kind.
const WD_DEF = { stone: { h: 0, depth: 1.5 }, shiplap: { h: 0, depth: 0.75 }, batten: { h: 60, depth: 0.75 }, wainscot: { h: 36, depth: 0.75 } };
function wallDetail(w) {
  const d = w && !w.hidden && !w.island && w.detail; if (!d || !WD_DEF[d.kind]) return null;
  const def = WD_DEF[d.kind], H = +w.height || 96, h = +d.h > 0 ? Math.min(+d.h, H) : def.h > 0 ? Math.min(def.h, H) : H;
  const stone = WALL_STONES[d.stone] ? d.stone : 'ledge', dd = d.kind === 'stone' && WALL_STONES[stone].depth || def.depth;
  // 0.64.505 (Ayden 2026-12-16, Covered Bridge T1 zellige: tile from the counter to the ceiling over the sink run only):
  // a finish may cover part of the wall: from / to (inches from the left end of the wall as you face it, like the
  // elevation; to blank = the right end) and bot (its bottom off the floor, e.g. the counter top for a backsplash).
  const num = v => (v === '' || v == null || !isFinite(+v) ? null : Math.max(0, +v));
  const x0 = num(d.from) || 0, x1 = num(d.to), z0 = Math.min(num(d.bot) || 0, h - 0.5);
  // 0.64.678 (Ayden 2026-12-23, Tracy Argyle pantry + half bath stone all round): around = the cabinets go on the wall first
  // and the stone is laid round them (they keep their place); otherwise they stand out in front of it.
  return { around: !!d.around, kind: d.kind, stone, h, z0, x0, x1: x1 != null && x1 > x0 + 0.5 ? x1 : null, full: h >= H - 0.01, depth: +d.depth > 0 ? Math.min(+d.depth, 6) : dd, color: d.color || '#f4f2ec', tint: d.kind === 'stone' && /^#[0-9a-f]{6}$/i.test(d.tint || '') ? d.tint.toLowerCase() : '' };
}
// The stretch of wall a finish covers, in its own x (from the viewer's left inside face) and along the wall (a).
function wdSpan(w, side, d) {
  const F = wdFrame(w, side), x0 = Math.min(d.x0 || 0, F.len), x1 = d.x1 != null ? Math.min(d.x1, F.len) : F.len;
  const a = x => (side === 1 ? x + F.lo : F.hi - x);
  return { F, x0, x1, a0: Math.min(a(x0), a(x1)), a1: Math.max(a(x0), a(x1)) };
}
// Scribe: the extra width cut on fillers and panels that meet this wall.
const wallScribeX = w => (w && w.scribe && !w.hidden && !w.island ? (+w.scribeX >= 0 && w.scribeX !== '' && w.scribeX != null ? +w.scribeX : 0.5) : 0);
const scribedWalls = () => (S.walls || []).filter(w => w.scribe && !w.hidden && !w.island);

/* ---------- Real depth: the detail is part of the wall ---------- */
// 0.63.5 (Ayden 2026-11-24: "I would like for it to actually have depth"): the detail's face is the wall face for
// everything that stands against it. Cabinets on the wall stand out by its depth (c.wdOut, added to their Outset and kept
// in step by wdSync), cabinets, fillers and tops on the walls beside it stop at its face (a slab in obstacles), and tops
// in front of it start at its face (r.back). Walls with no detail are untouched.
const WD = { raw: 0 };
function wdRaw(fn) { WD.raw++; try { return fn(); } finally { WD.raw--; } }
// How far the detail on wall w stands off its face over heights z0..z1 on side `side` (0 where there is none).
// a0, a1 (optional): the stretch along the wall that is asked about; 0 where the finish doesn't reach it.
function wdDepthAt(w, side, z0, z1, a0, a1) {
  const d = wallDetail(w); if (!d || side !== elevSide(w) || z1 <= 0.01 || z1 <= d.z0 + 0.01) return 0;
  if ((d.x0 > 0 || d.x1 != null) && a0 != null && a1 != null) { const sp = wdSpan(w, side, d); if (Math.max(a0, a1) <= sp.a0 + 0.01 || Math.min(a0, a1) >= sp.a1 - 0.01) return 0; }
  const ledge = !d.full && d.kind !== 'shiplap', top = d.h + (ledge ? 1 : 0);
  if (z0 >= top - 0.01) return 0;
  return d.depth + (ledge && z1 > d.h + 0.01 ? 0.75 : 0);
}
// The detail on wall k as a plan outline, for what stands beside it at spec's heights; null for none.
function wdSlabPoly(k, spec) {
  if (WD.raw || !k || !k.detail || !k.detail.kind) return null;
  if (wallDetail(k)?.around) return null;   // 0.64.678: laid round the cabinets, so nothing beside it stops at its face
  const s = elevSide(k), z0 = +spec.elev || 0, D = wdDepthAt(k, s, z0, z0 + (+spec.h || 0)); if (!D) return null;
  const sp = wdSpan(k, s, wallDetail(k)), g = wg(k), t = k.thick / 2;
  return [wallPt(k, g, s, sp.a0, t), wallPt(k, g, s, sp.a1, t), wallPt(k, g, s, sp.a1, t + D), wallPt(k, g, s, sp.a0, t + D)];
}
// Cabinets stand out from a wall with a detail by its depth where they overlap it (Outset grows by it; taken back off
// when the detail goes). Run on every save.
function wdSync() {
  (S.rooms || []).forEach(r => { if (!(r.walls || []).some(w => w.detail && w.detail.kind) && !(r.cabinets || []).some(c => c.wdOut)) return;
    withRoom(r, () => (r.cabinets || []).forEach(c => {
      // 0.64.590 (Covered Bridge #134's end panel run up past the zellige): an automatic end panel piece follows its cabinet
      // (panelItemSync gives it the cabinet's outset); standing it out again here changed it behind panelItemSync's back,
      // so the next change took it for one moved by hand and cut it loose (its cabinet's end turned to Never).
      if (c.autoOf) return;
      const w = c.wall && wall(c.wall), ext = w && wdAlong(w, c), t = w && c.made !== 'pocketdoors' && !wallDetail(w)?.around ? wdDepthAt(w, c.side, +c.elev || 0, (+c.elev || 0) + (+c.h || 0), ext && ext[0], ext && ext[1]) : 0, was = +c.wdOut || 0;
      if (Math.abs(t - was) < 1e-6) return;
      c.outset = Math.round(((+c.outset || 0) - was + t) * 1000) / 1000; if (t) c.wdOut = t; else delete c.wdOut;
    }));
  });
}
// A cabinet's stretch along wall w [a0, a1] (from its plan outline; it may stand out from the wall), or null.
function wdAlong(w, c) {
  const p = typeof cabPoly === 'function' && cabPoly(c); if (!p || !p.length) return null;
  const fr = wallFrame(w, c.side || 1), as = p.map(q => fr(q).a); return [Math.min(...as), Math.max(...as)];
}
// Does a top's end at `at` (along its wall) stop against the detail of a wall beside it?
function wdEndAt(r, at) {
  const w = wall(r.wall); if (!w) return false;
  const fr = wallFrame(w, r.side), spec = { elev: r.bottom, h: r.top - r.bottom + 2 };
  return (S.walls || []).some(k => { if (k.id === w.id) return false; const p = wdSlabPoly(k, spec); if (!p) return false;
    const as = p.map(q => fr(q).a), bs = p.map(q => fr(q).b), a0 = Math.min(...as), a1 = Math.max(...as);
    return Math.max(...bs) > w.thick / 2 + 0.5 && Math.min(...bs) < w.thick / 2 + r.d && (Math.abs(a0 - at) < 0.5 || Math.abs(a1 - at) < 0.5); });
}

/* ---------- Where the detail goes ---------- */
// The wall's room-side span between the walls at its ends (the drywall faces, details left out), and a function from
// along-the-wall a to the detail's own x (from the viewer's left, like the elevation).
function wdFrame(w, side) {
  const f = wdRaw(() => wallFaces(w.id, side)), L = wg(w).L, lo = f.hi > f.lo ? f.lo : 0, hi = f.hi > f.lo ? f.hi : L;
  return { lo, hi, len: hi - lo, x: a => side === 1 ? a - lo : hi - a, ex0: side === 1 ? lo : L - hi };
}
// Rectangles [x0, x1, z0, z1] (detail x, height) the detail may cover: the wall up to top, less what stands against it.
function wdFree(w, side, top, depth, raw) {
  const F = wdFrame(w, side), fr = wallFrame(w, side), face = w.thick / 2, obs = [];
  const add = (a0, a1, z0, z1) => { const x0 = Math.max(0, Math.min(F.x(a0), F.x(a1))), x1 = Math.min(F.len, Math.max(F.x(a0), F.x(a1))); if (x1 - x0 > 0.01 && z1 > 0.01 && z0 < top - 0.01) obs.push([x0, x1, Math.max(0, z0), Math.min(top, z1)]); };
  // Anything standing within the detail's depth of the wall face: cabinets (on this wall or butting it from another), panels, appliances.
  const near = (poly, z0, z1) => {
    if (!poly) return; let al = Infinity, ah = -Infinity, bl = Infinity, bh = -Infinity;
    poly.forEach(p => { const q = fr(p); al = Math.min(al, q.a); ah = Math.max(ah, q.a); bl = Math.min(bl, q.b); bh = Math.max(bh, q.b); });
    if (bh > face + 0.01 && bl < face + depth - 0.01) add(al, ah, z0, z1);
  };
  (S.cabinets || []).forEach(c => { if (c.made === 'pocketdoors' || !c.wall) return; near(cabPoly(c), c.elev, c.elev + c.h); if (typeof panelPolys === 'function') panelPolys(c, true).forEach(pp => near(pp, c.elev, c.elev + c.h)); });
  if (typeof fixtList === 'function') fixtList().forEach(f => {
    if (!f.wall) return;
    if (fixtHole(f)) { if (f.wall === w.id) add(f.off, f.off + f.w, f.elev, f.elev + f.h); return; }
    if (typeof fixtSink === 'function' && fixtSink(f)) return;
    near(fixtPoly(f), +f.elev || 0, (+f.elev || 0) + (+f.h || 0));
  });
  // Split into upright strips at every obstacle edge; each strip is free between its obstacles.
  const xs = [...new Set([0, F.len, ...obs.flatMap(o => [o[0], o[1]])].map(v => Math.round(v * 1000) / 1000))].filter(v => v >= 0 && v <= F.len).sort((a, b) => a - b);
  let out = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const x0 = xs[i], x1 = xs[i + 1]; if (x1 - x0 < 0.01) continue;
    const m = (x0 + x1) / 2, bl = obs.filter(o => o[0] < m && o[1] > m).sort((a, b) => a[2] - b[2]);
    let z = 0; const zs = [];
    bl.forEach(o => { if (o[2] > z + 0.01) zs.push([z, o[2]]); z = Math.max(z, o[3]); });
    if (top > z + 0.01) zs.push([z, top]);
    zs.forEach(([z0, z1]) => {
      // Joins onto the strip to its left when it has the same height range.
      const prev = out.find(r => Math.abs(r[1] - x0) < 1e-6 && Math.abs(r[2] - z0) < 1e-6 && Math.abs(r[3] - z1) < 1e-6);
      if (prev) prev[1] = x1; else out.push([x0, x1, z0, z1]);
    });
  }
  // A finish over part of the wall: only its own stretch and from its bottom up.
  const d = wallDetail(w);
  if (!raw && d && (d.x0 > 0 || d.x1 != null || d.z0 > 0)) { const sp = wdSpan(w, side, d); out = out.map(r => wdClip(r, [sp.x0, sp.x1, d.z0, Infinity])).filter(Boolean).map(r => r.slice(0, 4)); }
  return { F, rects: out };
}
// The boards, battens, rails and caps of a panel detail as [x0, x1, z0, z1, depth off the wall], over len × h.
function wdPieces(d, len, h) {
  const D = d.depth, out = [], cap = !d.full;
  if (d.kind === 'shiplap') {
    out.push([0, len, 0, h, Math.min(0.25, D * 0.3)]);
    for (let z = 0; z < h - 0.01; z += 6) out.push([0, len, z + 0.125, Math.min(h, z + 6), D]);
  } else if (d.kind === 'batten') {
    out.push([0, len, 0, h, Math.min(0.5, D * 0.6)]);
    const n = Math.max(1, Math.round(len / 16)), s = len / n;
    for (let i = 0; i <= n; i++) { const c = i * s; out.push([Math.max(0, c - 1.25), Math.min(len, c + 1.25), 0, h - (cap ? 3.5 : 0), D]); }
    if (cap) out.push([0, len, h - 3.5, h, D]);
  } else if (d.kind === 'wainscot') {
    out.push([0, len, 0, h, Math.min(0.25, D * 0.3)]);
    const n = Math.max(1, Math.round((len - 3) / 27)), p = (len - 3 * (n + 1)) / n, top = h - (cap ? 4 : 0);
    out.push([0, len, 0, Math.min(6.5, h), D]);
    if (cap) out.push([0, len, top, h, D]);
    for (let i = 0; i <= n; i++) { const x = i * (p + 3); out.push([x, x + 3, 0, top, D]); }
  }
  // A chair rail ledge on top of a wainscot that stops below the ceiling.
  if (cap && d.kind !== 'shiplap') out.push([0, len, h, h + 1, D + 0.75]);
  return out;
}
// The pieces over the stretch the finish covers (from its own left end and bottom).
function wdPiecesOn(w, side, d) {
  const sp = wdSpan(w, side, d); return wdPieces(d, sp.x1 - sp.x0, d.h - d.z0).map(q => [q[0] + sp.x0, q[1] + sp.x0, q[2] + d.z0, q[3] + d.z0, q[4]]);
}
const wdClip = (p, r) => { const x0 = Math.max(p[0], r[0]), x1 = Math.min(p[1], r[1]), z0 = Math.max(p[2], r[2]), z1 = Math.min(p[3], r[3]); return x1 - x0 > 0.01 && z1 - z0 > 0.01 ? [x0, x1, z0, z1, p[4]] : null; };
// Every piece cut to the free rectangles, with side-by-side bits of one piece joined back (no seam in a rail).
function wdCut(pieces, rects) {
  const out = [];
  pieces.forEach(p => {
    const bits = rects.map(r => wdClip(p, r)).filter(Boolean).sort((a, b) => a[2] - b[2] || a[0] - b[0]);
    bits.forEach(q => { const k = out.find(o => o.p === p && Math.abs(o.q[1] - q[0]) < 1e-6 && Math.abs(o.q[2] - q[2]) < 1e-6 && Math.abs(o.q[3] - q[3]) < 1e-6); if (k) k.q[1] = q[1]; else out.push({ p, q }); });
  });
  return out.map(o => o.q);
}

/* ---------- Stone height ---------- */
// 0.64.182 (Ayden 2026-12-02: "the stone is making it a lot worse by not having real depth", "i would like better stone
// for my drawings as well"): fireplace stone and brick stand proud of deep mortar joints, with rounded shoulders.
// 0.64.361 (Ayden 2026-12-11: "STILL doesnt feel like the wall finishing stone has depth"): it didn't, because the depth
// pictures were read from their darkest and lightest single pixels. A few stray pixels sit far below the joints, so the
// joints only went back about a tenth of the stone's depth, the surface-detail map was eased to under half, and nothing
// shaded the joints from the room's overhead light. Now every stone, brick and tile goes through one surface (wdField):
// - joints are found as what sits below the stone faces around it (not by a fixed shade), and sink to the stone's own
//   joint depth (WD_JOINT: dry-stack stone nearly to the wall, brick to a mortar line, tile to a grout line);
// - each stone face is almost flat at the full depth (a little of the picture's own shape kept), shoulders rounded;
// - the relief is at full strength in the surface-detail map;
// - the joints and the underside of each stone are shaded (light in a room comes mostly from above), baked into the
//   stone's picture, so it reads in Realistic, Walk, the walk file, Photo and Blender alike;
// - the shape (mesh) takes the same heights: joints are real grooves, and edges at doorways, cabinets and wall ends show
//   each stone's thickness. Photo and Blender get a finer shape (wdFineGeo).
// The stone's depth off the wall (what cabinets stand out by) is unchanged.
// Joint depth: how far back toward the wall the joints go, as a share of the stone's depth (0 = to the wall, 1 = flush).
const WD_JOINT = { 'Fireplace stone': 0.07, 'Backsplash tile': 0.62, brick: 0.38 };
// 0.64.676: a stone can set its own (st.jd): West Desert's light mortar is pointed nearly flush, the stones only a little proud.
const wdJoint = (key, st) => (+st.jd >= 0 && st.jd !== undefined ? +st.jd : /brick/.test(key) ? WD_JOINT.brick : WD_JOINT[st.g] ?? 0.3);
function wdSurfOn(m, sm) {
  m.bumpMap = null; m.normalMap = sm.n; m.normalScale = new THREE.Vector2(1, 1); m.roughnessMap = sm.r; m.roughness = 1;
  const k = m.userData.wdTint ? 'g' : 'c'; if (sm[k]) m.map = sm[k];
  m.needsUpdate = true;
}
// Box blur (wrapping) of an N x N field, r pixels each way, separable.
function wdBlur(A, N, r) {
  if (r < 1) return A;
  const T = new Float32Array(N * N), O = new Float32Array(N * N), k = 1 / (2 * r + 1);
  for (let y = 0; y < N; y++) { let s = 0; for (let x = -r; x <= r; x++) s += A[y * N + ((x + N) % N)]; for (let x = 0; x < N; x++) { T[y * N + x] = s * k; s += A[y * N + ((x + r + 1) % N)] - A[y * N + ((x - r + N) % N)]; } }
  for (let x = 0; x < N; x++) { let s = 0; for (let y = -r; y <= r; y++) s += T[((y + N) % N) * N + x]; for (let y = 0; y < N; y++) { O[y * N + x] = s * k; s += T[((y + r + 1) % N) * N + x] - T[((y - r + N) % N) * N + x]; } }
  return O;
}
// Largest (or with mn, smallest) value within r pixels each way (a square, wrapping): rows then columns, each in one pass
// of running maxima over blocks of 2r+1 (van Herk), so a wide joint costs no more than a narrow one.
function wdMax(A, N, r, mn) {
  const w = 2 * r + 1, L = N + 2 * r, n = Math.ceil(L / w) * w, a = new Float32Array(n), g = new Float32Array(n), h = new Float32Array(n);
  const T = new Float32Array(N * N), O = new Float32Array(N * N), sg = mn ? -1 : 1;
  const line = (get, put) => {
    for (let i = 0; i < n; i++) a[i] = i < L ? sg * get((i - r + N * 2) % N) : -1e9;
    for (let i = 0; i < n; i++) g[i] = i % w ? Math.max(g[i - 1], a[i]) : a[i];
    for (let i = n - 1; i >= 0; i--) h[i] = i % w === w - 1 || i === n - 1 ? a[i] : Math.max(h[i + 1], a[i]);
    for (let x = 0; x < N; x++) put(x, sg * Math.max(h[x], g[x + 2 * r]));
  };
  for (let y = 0; y < N; y++) line(x => A[y * N + x], (x, v) => { T[y * N + x] = v; });
  for (let x = 0; x < N; x++) line(y => T[y * N + x], (y, v) => { O[y * N + x] = v; });
  return O;
}
// The stone's shape from its depth picture: heights 0-1 of its depth (N x N, wraps, row 0 = top of the picture).
function wdShapeField(raw, N, st, key) {
  // Read from the 2nd and 96th percentile, not the single darkest and lightest pixels.
  const hist = new Uint32Array(256); for (let i = 0; i < N * N; i++) hist[Math.min(255, raw[i] * 255 | 0)]++;
  const pct = q => { let s = 0; for (let i = 0; i < 256; i++) { s += hist[i]; if (s >= q * N * N) return i / 255; } return 1; };
  const lo = pct(0.02), hi = Math.max(lo + 0.05, pct(0.96)), h = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) h[i] = Math.max(0, Math.min(1, (raw[i] - lo) / (hi - lo)));
  // A joint is a narrow valley: what fills in when the stone faces either side are joined over it (closing: the highest
  // point within the joint's width, then the lowest of those). A broad low patch on a stone's face fills in no higher, so
  // it stays face. st.jw: the widest joint in inches (dry stack and tile about 1", fieldstone's mortar wider).
  const px = N / st.size, r = Math.max(2, Math.round((st.jw || 0.6) * px));
  const top = wdBlur(wdMax(wdMax(h, N, r), N, r, true), N, 1);
  const J = wdJoint(key, st), tile = st.g === 'Backsplash tile', out = new Float32Array(N * N), jt = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) { const t = Math.max(0, Math.min(1, (top[i] - h[i] - 0.06) / 0.22)); jt[i] = t * t * (3 - 2 * t); }
  // Joints run on between the stones; a pit or chip in a stone's face is a small patch on its own. Patches that span
  // under 3" either way stay face.
  const lab = new Int32Array(N * N), keep = new Float32Array(N * N), q = new Int32Array(N * N), span = 3 * px;
  for (let s0 = 0, id = 0; s0 < N * N; s0++) {
    if (lab[s0] || jt[s0] < 0.35) continue;
    let n = 0, e = 0, x0 = N, x1 = -1, y0 = N, y1 = -1; lab[s0] = ++id; q[n++] = s0;
    while (e < n) {
      const p = q[e++], x = p % N, y = p / N | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      let k = p - 1; if (x > 0 && !lab[k] && jt[k] >= 0.35) { lab[k] = id; q[n++] = k; }
      k = p + 1; if (x < N - 1 && !lab[k] && jt[k] >= 0.35) { lab[k] = id; q[n++] = k; }
      k = p - N; if (y > 0 && !lab[k] && jt[k] >= 0.35) { lab[k] = id; q[n++] = k; }
      k = p + N; if (y < N - 1 && !lab[k] && jt[k] >= 0.35) { lab[k] = id; q[n++] = k; }
    }
    if (x1 - x0 >= span || y1 - y0 >= span) for (let k = 0; k < n; k++) keep[q[k]] = 1;
  }
  const near = wdBlur(wdMax(keep, N, 2), N, 1);
  for (let i = 0; i < N * N; i++) {
    const j = jt[i] * Math.min(1, near[i]);
    // The face: nearly flat (stone keeps an eighth of its picture's shape, tile less), the joint at its own depth.
    const face = tile ? 0.94 + 0.06 * h[i] : 0.88 + 0.12 * h[i];
    out[i] = face + (J + 0.05 * h[i] - face) * j;
  }
  return wdBlur(out, N, 1);
}
// Shade from the stone itself: for each point, how much of the sky above it the stones round it hide (8 directions, up
// counted most since a room's light comes from the ceiling). 1 = open, lower = in a joint or under a stone's edge.
function wdShade(H, N, st, D) {
  const px = N / st.size, R = Math.max(4, Math.round(2.5 * px)), out = new Float32Array(N * N);
  const dirs = [[0, -1, 3], [1, -1, 2], [-1, -1, 2], [1, 0, 1], [-1, 0, 1], [1, 1, 0.5], [-1, 1, 0.5], [0, 1, 0.35]];
  const steps = []; for (let s = 1; s <= R; s = Math.max(s + 1, Math.round(s * 1.35))) steps.push(s);
  const W = dirs.reduce((a, d) => a + d[2], 0);
  // The field padded by R on every side (it wraps), so the march needs no wrapping.
  const P = N + 2 * R, Hp = new Float32Array(P * P);
  for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) Hp[y * P + x] = H[((y - R + N) % N) * N + ((x - R + N) % N)] * D;
  const marks = dirs.map(([dx, dy, w]) => ({ w, off: Int32Array.from(steps, s => dy * s * P + dx * s), inv: Float32Array.from(steps, s => 1 / (s * Math.hypot(dx, dy) / px)) }));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const c = (y + R) * P + x + R, h0 = Hp[c]; let occ = 0;
    for (const { w, off, inv } of marks) {
      let best = 0;
      for (let k = 0; k < off.length; k++) { const v = (Hp[c + off[k]] - h0) * inv[k]; if (v > best) best = v; }
      occ += w * best / Math.sqrt(1 + best * best);
    }
    out[y * N + x] = Math.max(0.08, 1 - 1.15 * occ / W);
  }
  return out;
}
// One surface per stone, made once from its depth and color pictures (1024 px): its shape (H, for the mesh), the
// surface-detail (normal) and shine (roughness) maps, and the color picture with the joints shaded (c, and g in greys
// for a Color). Until it is ready the stone draws from its plain pictures.
// The unshaded picture for traced light, by picture (texture copies share their source), never in userData (copied as JSON).
const WD_TRACED = new WeakMap();
function wdField(key) {
  const c = wdField.c || (wdField.c = {}); if (c[key]) return c[key];
  const st = WALL_STONES[key], mk = () => { const t = new THREE.Texture(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.userData.surf = true; return t; };
  const out = c[key] = { n: mk(), r: mk(), c: null, g: null, H: null, Hm: null, N: 0, ready: false, mats: [] };
  const dim = new Image(), cim = new Image(); let left = 2;
  const done = () => {
    if (--left) return;
    const N = Math.min(1024, dim.naturalWidth || dim.width || 0); if (!N) return;
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d', { willReadFrequently: true });
    let raw, L, col;
    try {
      g.drawImage(dim, 0, 0, N, N); const a = g.getImageData(0, 0, N, N).data; raw = new Float32Array(N * N);
      for (let i = 0; i < N * N; i++) raw[i] = a[i * 4] / 255;
      g.drawImage(cim, 0, 0, N, N); col = g.getImageData(0, 0, N, N); const b = col.data; L = new Float32Array(N * N);
      for (let i = 0; i < N * N; i++) L[i] = (0.2126 * b[i * 4] + 0.7152 * b[i * 4 + 1] + 0.0722 * b[i * 4 + 2]) / 255;
    } catch (_) { return; }
    const H = wdShapeField(raw, N, st, key), D = st.depth || WD_DEF.stone.depth, px = N / st.size;
    // The color's fine grain: the picture less a small blur of itself.
    const Lb = wdBlur(L, N, 3), F = new Float32Array(N * N); for (let i = 0; i < N * N; i++) F[i] = L[i] - Lb[i];
    // Shade worked out at half size (it is soft) and read back at full size.
    const n2 = N >> 1, H2 = new Float32Array(n2 * n2); for (let y = 0; y < n2; y++) for (let x = 0; x < n2; x++) H2[y * n2 + x] = H[(y * 2) * N + x * 2];
    const A2 = wdShade(H2, n2, st, D), srt = Float32Array.from(A2).sort(), open = srt[Math.floor(srt.length * 0.6)] || 1;
    // Open stone faces stay their own color (the picture has its own light): only what is shaded more than most darkens.
    for (let i = 0; i < A2.length; i++) A2[i] = Math.min(1, A2[i] / open);
    const sh = i => { const y = (i / N | 0) >> 1, x = (i % N) >> 1; return A2[Math.min(n2 - 1, y) * n2 + Math.min(n2 - 1, x)]; };
    const kS = D * px * 0.7, kF = 2.2, at = (A, x, y) => A[((y + N) % N) * N + ((x + N) % N)];
    const nc = document.createElement('canvas'); nc.width = nc.height = N; const nd = nc.getContext('2d').createImageData(N, N);
    const rc = document.createElement('canvas'); rc.width = rc.height = N; const rd = rc.getContext('2d').createImageData(N, N);
    const cc = document.createElement('canvas'); cc.width = cc.height = N; const cd = cc.getContext('2d').createImageData(N, N);
    const gc = document.createElement('canvas'); gc.width = gc.height = N; const gd = gc.getContext('2d').createImageData(N, N);
    let sum = 0; for (let i = 0; i < N * N; i++) sum += L[i]; const gk = 200 / 255 / Math.max(0.01, sum / (N * N));
    // 0.64.411 (Ayden 2026-12-14, Blender: the stone wall a "flat high-contrast picture"): Photo render and Blender trace
    // real light into the real grooves of the stone's shape, so the shade baked in here for the live view (and the black
    // the photo itself has in its joints) came out twice: pitch-black joints round flat stones. They get their own picture
    // (raw): no baked shade, and the joints the color of the stone's darker faces, so the grooves' own shadow does it.
    const faceM = [0, 0, 0]; let faceN = 0;
    for (let i = 0; i < N * N; i++) if (H[i] > 0.6) { for (let ch = 0; ch < 3; ch++) faceM[ch] += col.data[i * 4 + ch]; faceN++; }
    for (let ch = 0; ch < 3; ch++) faceM[ch] = faceN ? faceM[ch] / faceN * 0.62 : 70;
    const rc2 = document.createElement('canvas'); rc2.width = rc2.height = N; const rd2 = rc2.getContext('2d').createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      // Slope of the shape in inches per inch, at 0.7 of the real slope (the mesh carries the broad shape), grain on top.
      const dx = (at(H, x + 1, y) - at(H, x - 1, y)) * 0.5 * kS + (at(F, x + 1, y) - at(F, x - 1, y)) * 0.5 * kF;
      const dy = (at(H, x, y + 1) - at(H, x, y - 1)) * 0.5 * kS + (at(F, x, y + 1) - at(F, x, y - 1)) * 0.5 * kF;
      let nx = -dx, ny = dy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const i = y * N + x, q = i * 4, h = H[i];
      nd.data[q] = Math.round((nx * 0.5 + 0.5) * 255); nd.data[q + 1] = Math.round((ny * 0.5 + 0.5) * 255); nd.data[q + 2] = Math.round((nz * 0.5 + 0.5) * 255); nd.data[q + 3] = 255;
      // Joints fully matte, stone faces a touch smoother (worn), chips rougher.
      const r = st.gloss ? (h > 0.6 ? Math.min(0.5, 0.16 + Math.abs(F[i]) * 3) : 0.95) : Math.max(0.55, Math.min(1, 0.97 - 0.22 * h + Math.abs(F[i]) * 1.5));
      rd.data[q] = 0; rd.data[q + 1] = Math.round(r * 255); rd.data[q + 2] = 0; rd.data[q + 3] = 255;
      // The joints and the shadow under each stone darken the picture.
      // 0.64.505: glazed tile set with thin light grout (zellige, "minimize grout lines") keeps its grout light.
      // 0.64.676: so does stone in light, nearly flush mortar (st.lightJoint, West Desert): its joints are shaded only a little.
      const s = sh(i), k = st.gloss ? 0.8 + 0.2 * s * s : st.lightJoint ? 0.92 + 0.08 * s * s : 0.25 + 0.75 * s * s;
      // 0.64.678 (Ayden 2026-12-23, West Desert "doesnt look bright enough" next to the sample): st.gain lifts the live view's
      // picture only (Photo and Blender trace real light on the raw picture).
      // 0.64.682: the lift never clips one colour before the others (a cream mortar lifted past white lost its cream and
      // read grey in the room's light): it stops where the brightest of the three reaches white.
      const g0 = st.gain || 1, mx = Math.max(col.data[q], col.data[q + 1], col.data[q + 2]) * k, g = mx > 0 ? Math.min(g0, Math.max(1, 255 / mx)) : g0;
      for (let ch = 0; ch < 3; ch++) cd.data[q + ch] = Math.min(255, Math.round(col.data[q + ch] * k * g));
      const jw = Math.max(0, Math.min(1, (0.45 - h) / 0.35)), lift = Math.max(0, Math.min(1, (90 - L[i] * 255) / 60)) * 0.8;
      for (let ch = 0; ch < 3; ch++) { const c0 = col.data[q + ch], dark = c0 + (faceM[ch] - c0) * lift; rd2.data[q + ch] = Math.round(c0 + (Math.max(c0, dark) - c0) * Math.max(jw, lift)); }
      rd2.data[q + 3] = 255;
      cd.data[q + 3] = 255; gd.data[q] = gd.data[q + 1] = gd.data[q + 2] = Math.round(Math.min(255, L[i] * gk * 255) * k); gd.data[q + 3] = 255;
    }
    nc.getContext('2d').putImageData(nd, 0, 0); rc.getContext('2d').putImageData(rd, 0, 0); cc.getContext('2d').putImageData(cd, 0, 0); gc.getContext('2d').putImageData(gd, 0, 0);
    [[out.n, nc], [out.r, rc]].forEach(([t, cvs]) => { t.image = cvs; t.anisotropy = 8; t.needsUpdate = true; });
    const ct = cvs => { const t = new THREE.CanvasTexture(cvs); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if ('encoding' in t && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding; t.userData.src = st.col; return t; };
    out.c = ct(cc); out.g = ct(gc); rc2.getContext('2d').putImageData(rd2, 0, 0); WD_TRACED.set(out.c.source, rc2);
    // The shape for the mesh: softened by a quarter inch so a 1/2" grid catches every joint as a groove.
    out.H = H; out.N = N; out.Hm = wdBlur(H, N, Math.max(1, Math.round(0.2 * px)));
    out.ready = true; out.mats.forEach(m => wdSurfOn(m, out)); out.mats.length = 0;
    if (typeof viewers !== 'undefined') viewers.forEach(v => v.requestRender());
    if (typeof ui !== 'undefined' && (typeof room3dShown === 'function' ? room3dShown() : ui.viewMode === '3d')) { if (typeof rebuild3dSoon === 'function') rebuild3dSoon(); else if (typeof redrawView === 'function') redrawView(); }
  };
  dim.onload = cim.onload = done; dim.onerror = cim.onerror = () => { left = 99; };
  if (typeof imgTrack === 'function') { imgTrack(dim); imgTrack(cim); }
  dim.src = st.disp; cim.src = st.col;
  return out;
}
// The stone's shape as a function of (u, v) in copies of the picture, 0-1 of its depth; null while it loads.
// fine: the sharp shape (Photo, Blender), otherwise the softened one for the 1/2" grid.
function wdHeight(key, fine) {
  const f = wdField(key); if (!f.ready) return null;
  const N = f.N, h = fine ? f.H : f.Hm;
  return (u, v) => {
    const x = ((u % 1) + 1) % 1 * N, y = ((1 - v) % 1 + 1) % 1 * N, x0 = Math.floor(x) % N, y0 = Math.floor(y) % N, x1 = (x0 + 1) % N, y1 = (y0 + 1) % N, fx = x - Math.floor(x), fy = y - Math.floor(y);
    return (h[y0 * N + x0] * (1 - fx) + h[y0 * N + x1] * fx) * (1 - fy) + (h[y1 * N + x0] * (1 - fx) + h[y1 * N + x1] * fx) * fy;
  };
}
function wdTex(url, srgb) {
  const c = wdTex.c || (wdTex.c = {}); if (c[url]) return c[url];
  const t = new THREE.TextureLoader().load(url, () => { if (typeof viewers !== 'undefined') viewers.forEach(v => v.requestRender('tex')); }); t.userData.src = url;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb && 'encoding' in t && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
  return (c[url] = t);
}
// The color picture in greys (for a Color), made once per picture; drawn plain grey until the picture loads.
function wdGreyTex(url) {
  const c = wdGreyTex.c || (wdGreyTex.c = {}); if (c[url]) return c[url];
  // No picture until the grey copy is made: a texture sent to the card at one size can't take a bigger picture later (it
  // stayed a 4 px grey square, so a colored stone lost its picture and looked like plain clay).
  const t = new THREE.Texture(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if ('encoding' in t && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
  const im = new Image();
  im.onload = () => {
    const N = im.width, g = document.createElement('canvas'); g.width = g.height = N; const x = g.getContext('2d'); x.drawImage(im, 0, 0);
    const D = x.getImageData(0, 0, N, N), p = D.data; let sum = 0;
    for (let i = 0; i < p.length; i += 4) { const v = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; sum += v; }
    // Evened to a mid-light grey (average 200) so the Color comes out close to itself.
    const k = 200 / Math.max(1, sum / (p.length / 4));
    for (let i = 0; i < p.length; i += 4) { const v = Math.min(255, (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]) * k); p[i] = p[i + 1] = p[i + 2] = v; }
    x.putImageData(D, 0, 0); t.image = g; t.needsUpdate = true;
    if (typeof viewers !== 'undefined') viewers.forEach(v => v.requestRender('tex'));
  };
  if (typeof imgTrack === 'function') imgTrack(im);
  im.src = url;
  return (c[url] = t);
}
// Stone tile is grey already; a Color tints the stone (the color on the faces, the grout and shading kept).
function wdStoneMat(key, tint) {
  const k = key + (R3 ? '|r' : '') + (tint ? '|' + tint : ''), c = wdStoneMat.c || (wdStoneMat.c = {}); if (c[k]) return c[k];
  const st = WALL_STONES[key], m = new THREE.MeshStandardMaterial({ map: tint ? wdGreyTex(st.col) : wdTex(st.col, true), roughness: st.gloss ? 0.3 : 0.92, metalness: 0, envMapIntensity: st.gloss ? 0.9 : 0.25 });
  if (tint) { m.color.set(tint); m.userData.wdTint = 1; }
  // Fine detail past what the shape holds (the mortar edges, each stone's chips and grain) as a surface-detail (normal)
  // map, and a shine map (stone faces a little less matte than the mortar), both made from the depth and color pictures.
  if (R3) { const sm = wdField(key); m.userData.wdStone = key; if (sm.ready) wdSurfOn(m, sm); else { m.bumpMap = wdTex(st.disp, false); m.bumpScale = 0.6; sm.mats.push(m); } }
  return (c[k] = m);
}
// The stone over the free rectangles: one surface raised by the depth picture (stone faces at the full depth, the mortar back
// at a third of it), closed round its open edges down to the wall. The grid lines take in every rectangle edge, so it stops
// exactly at cabinets and casings, and neighbouring rectangles share their edge (no seam). UVs are inches over the stone's size.
// fine: a 1/4" grid on the sharp shape (Photo and Blender, wdFineGeo).
function wdStoneGeo(rects, d, fine) {
  const st = WALL_STONES[d.stone], hf = R3 || fine ? wdHeight(d.stone, fine) : null, S0 = st.size, D = d.depth;
  const step = !hf ? 0 : fine ? 0.25 : typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 1 : 0.5;
  const lines = (k0, k1) => {
    const lo = Math.min(...rects.map(r => r[k0])), hi = Math.max(...rects.map(r => r[k1])), v = rects.flatMap(r => [r[k0], r[k1]]);
    if (step) for (let x = Math.ceil(lo / step) * step; x < hi; x += step) v.push(x);
    const o = [...new Set(v.map(x => Math.round(x * 1000) / 1000))].sort((a, b) => a - b);
    return o.filter((x, i) => !i || x - o[i - 1] > 0.02 || x === hi);
  };
  const xs = lines(0, 1), zs = lines(2, 3), nx = xs.length - 1, nz = zs.length - 1;
  const inc = new Uint8Array(nx * nz), on = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && inc[j * nx + i] === 1;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const mx = (xs[i] + xs[i + 1]) / 2, mz = (zs[j] + zs[j + 1]) / 2; if (rects.some(r => mx > r[0] && mx < r[1] && mz > r[2] && mz < r[3])) inc[j * nx + i] = 1; }
  const pos = [], uv = [], idx = [], vid = new Int32Array((nx + 1) * (nz + 1)).fill(-1), at = (x, z) => hf ? D * hf(x / S0, z / S0) : D;
  const V = (i, j) => { const k = j * (nx + 1) + i; if (vid[k] < 0) { vid[k] = pos.length / 3; pos.push(xs[i], zs[j], at(xs[i], zs[j])); uv.push(xs[i] / S0, zs[j] / S0); } return vid[k]; };
  // One upright edge quad from grid point (i0, j0) to (i1, j1), going counterclockwise round the stone seen from the room.
  const skirt = (i0, j0, i1, j1) => {
    const P = [xs[i0], zs[j0]], Q = [xs[i1], zs[j1]], tp = at(P[0], P[1]), tq = at(Q[0], Q[1]), n = pos.length / 3, up = i0 === i1;
    pos.push(P[0], P[1], 0, Q[0], Q[1], 0, P[0], P[1], tp, Q[0], Q[1], tq);
    const s0 = (up ? P[1] : P[0]) / S0, s1 = (up ? Q[1] : Q[0]) / S0;
    uv.push(s0, 0, s1, 0, s0, tp / S0, s1, tq / S0);
    idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (!on(i, j)) continue;
    const a = V(i, j), b = V(i + 1, j), c = V(i, j + 1), e = V(i + 1, j + 1); idx.push(a, b, c, b, e, c);
    if (!on(i, j - 1)) skirt(i, j, i + 1, j);
    if (!on(i + 1, j)) skirt(i + 1, j, i + 1, j + 1);
    if (!on(i, j + 1)) skirt(i + 1, j + 1, i, j + 1);
    if (!on(i - 1, j)) skirt(i, j + 1, i, j);
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}
// The stone meshes' rectangles, so Photo and Blender can make each one again on a finer grid (wdFineGeo).
const WD_SRC = new WeakMap();
function wdFineGeo(mesh) { const q = WD_SRC.get(mesh); return q && wdField(q.d.stone).ready ? wdStoneGeo(q.rs, q.d, true) : null; }
const wdPaintMat = color => (R3 && typeof paint3 === 'function' ? paint3(color, 'smooth') : flat3(color));
// The wall's detail as a group on its room side (x from the viewer's left inside face, y up, z out from the face), or null.
function wdMeshes3(w, side) {
  const d = wallDetail(w); if (!d) return null;
  const top = d.h + (d.full || d.kind === 'shiplap' ? 0 : 1), { F, rects } = wdFree(w, side, top, d.depth + (d.full ? 0 : 0.75));
  if (!rects.length || F.len < 0.5) return null;
  const grp = wallGroup(w, side, side === 1 ? F.lo : F.hi);
  if (d.kind === 'stone') {
    const m = wdStoneMat(d.stone, d.tint);
    // Edges that stop at something (a cabinet, appliance, panel, casing) run 1/16" into it, so the stone's edge isn't in the
    // same plane as that thing's side (they flickered there as white lines, Ayden 2026-11-24). Wall ends and the top stay put.
    const E = 0.0625, rs = rects.map(r => [r[0] > 0.01 ? r[0] - E : r[0], r[1] < F.len - 0.01 ? r[1] + E : r[1], r[2] > 0.01 ? r[2] - E : r[2], Math.min(r[3], d.h) < d.h - 0.01 ? Math.min(r[3], d.h) + E : Math.min(r[3], d.h)]).filter(r => r[3] - r[2] > 0.01), g = rs.length && wdStoneGeo(rs, d);
    if (g) { const me = new THREE.Mesh(g, m); me.userData.wallDetail = w.id; WD_SRC.set(me, { rs, d }); grp.add(me); }
  } else {
    const m = wdPaintMat(d.color);
    wdCut(wdPiecesOn(w, side, d), rects).forEach(q => grp.add(box3(q[1] - q[0], q[3] - q[2], q[4], m, (q[0] + q[1]) / 2, (q[2] + q[3]) / 2, q[4] / 2)));
  }
  // Walk (walk3d.js) lets you pass these: the wall behind already stops you, and the stone's one mesh spans its doorways.
  grp.userData.wallDetail = w.id;
  return grp.children.length ? grp : null;
}

/* ---------- Room details (0.64.511) ----------
   Ayden 2026-12-17 (picked "room details and staging" for realistic Blender pictures, "optional"): a per-job switch (a
   room may have its own) in Job › Walls › Room details. On, every Realistic view (Walk, walk files, Photo, Blender) shows
   what a finished room has on its walls: outlets along the counters (one within 24" of each end of a stretch, never more
   than 48" apart, none behind a sink, range or hood), a light switch beside each doorway at 48", and painted baseboard
   along the bare wall at the floor. Look only: nothing here is priced, cut or listed. */
const ROOM_DETS = [['off', 'Off'], ['on', 'Outlets, switches and baseboard']];
function roomDetOf(r) { r = r || curRoom(); return (r && r.roomDet) || S.job.roomDet || 'off'; }
const RD = { base: 5.25, baseT: 0.5, plateW: 2.75, plateH: 4.5, plateT: 0.22, outletUp: 9.5, switchZ: 48, caseGap: 2 };
function rdMats3() {
  if (rdMats3.m) return rdMats3.m;
  return (rdMats3.m = {
    plate: new THREE.MeshStandardMaterial({ color: new THREE.Color('#f4f3ef'), roughness: 0.35, envMapIntensity: 0.5 }),
    slot: new THREE.MeshStandardMaterial({ color: new THREE.Color('#2b2b2b'), roughness: 0.6 }),
    trim: typeof paint3 === 'function' ? paint3('#f7f6f2', 'smooth') : new THREE.MeshStandardMaterial({ color: new THREE.Color('#f7f6f2'), roughness: 0.6 }),
  });
}
// One plate (outlet or switch), its back on the wall, centred on (x, z) of the group.
function rdPlate3(grp, x, z, out, kind) {
  const M = rdMats3(), W = RD.plateW, H = RD.plateH, T = RD.plateT;
  const p = box3(W, H, T, M.plate, x, z, out + T / 2); p.castShadow = false; grp.add(p);
  // Decora face: a raised rectangle; an outlet has two receptacles (slots and ground hole), a switch one rocker.
  const f = box3(1.3, 2.6, 0.12, M.plate, x, z, out + T + 0.06); f.castShadow = false; grp.add(f);
  if (kind === 'outlet') [-0.55, 0.55].forEach(dz => {
    [[-0.22, 0.14, 0.05, 0.28], [0.22, 0.14, 0.05, 0.36], [0, -0.22, 0.12, 0.12]].forEach(([dx, dy, sw, sh]) => {
      const sl = box3(sw, sh, 0.02, M.slot, x + dx, z + dz + dy, out + T + 0.125); sl.castShadow = false; grp.add(sl);
    });
  });
  else { const r = box3(1.1, 2.4, 0.08, M.plate, x, z + 0.05, out + T + 0.16); r.rotation.x = -0.06; r.castShadow = false; grp.add(r); }
}
function roomDetails3(w, side) {
  if (!R3 || roomDetOf() !== 'on' || !w || w.hidden || w.island) return null;
  const H = +w.height || 96, { F, rects } = wdFree(w, side, H, 1, true); if (!rects.length || F.len < 6) return null;
  const grp = wallGroup(w, side, side === 1 ? F.lo : F.hi), M = rdMats3();
  // A wall finish (stone, tile, panels) stands out from the wall: plates and baseboard go on its face.
  const d = wallDetail(w), sp = d && wdSpan(w, side, d);
  const outAt = (x, z) => d && x >= sp.x0 - 0.01 && x <= sp.x1 + 0.01 && z >= d.z0 - 0.01 && z <= d.h + 0.01 ? d.depth : 0;
  // What stands at the wall here (appliances, sinks, hoods): no outlet behind them.
  const fx = typeof fixtList === 'function' ? fixtList().filter(f => f.wall === w.id && !fixtHole(f)) : [];
  const busy = fx.map(f => { const a = F.x(f.off), b = F.x(f.off + f.w); return [Math.min(a, b) - 3, Math.max(a, b) + 3]; });
  // Outlets: the stretch over a base cabinet (its top 28-42" off the floor) with at least a foot of wall above it.
  rects.filter(r => r[2] >= 28 && r[2] <= 42 && r[3] - r[2] >= 12 && r[1] - r[0] >= 8).forEach(r => {
    let segs = [[r[0], r[1]]];
    busy.forEach(([a, b]) => { segs = segs.flatMap(([x0, x1]) => (b <= x0 || a >= x1 ? [[x0, x1]] : [[x0, Math.min(x1, a)], [Math.max(x0, b), x1]]).filter(q => q[1] - q[0] >= 8)); });
    segs.forEach(([x0, x1]) => {
      const L = x1 - x0, n = Math.max(1, Math.ceil(L / 48)), z = r[2] + RD.outletUp;
      if (z + RD.plateH / 2 > r[3] - 1) return;
      for (let i = 0; i < n; i++) { const x = x0 + L * (i + 0.5) / n; rdPlate3(grp, x, z, outAt(x, z), 'outlet'); }
    });
  });
  // A switch beside each doorway in this wall, on the side with bare wall at 48".
  const free = (x, z) => rects.some(r => x - RD.plateW / 2 >= r[0] - 0.01 && x + RD.plateW / 2 <= r[1] + 0.01 && z - RD.plateH / 2 >= r[2] - 0.01 && z + RD.plateH / 2 <= r[3] + 0.01);
  (typeof fixtList === 'function' ? fixtList() : []).filter(f => f.wall === w.id && fixtHole(f) && f.kind !== 'window' && !(+f.elev > 1)).forEach(f => {
    const a = F.x(f.off), b = F.x(f.off + f.w), lo = Math.min(a, b), hi = Math.max(a, b), g = RD.caseGap + RD.plateW / 2;
    const x = [hi + g, lo - g].find(q => free(q, RD.switchZ)); if (x != null) rdPlate3(grp, x, RD.switchZ, outAt(x, RD.switchZ), 'switch');
  });
  // Baseboard along bare wall at the floor (not where a tile or stone finish runs down to the floor).
  // 0.64.570: a Trim style's own baseboard (roomtrim.js) takes its place.
  const tb = typeof rtOn === 'function' && rtOn();
  if (!(tb && tb.on('rBase') && tb.st.room.base)) rects.filter(r => r[2] < 0.01 && r[1] - r[0] >= 1).forEach(r => {
    const h = Math.min(RD.base, r[3]); if (h < 2) return;
    let segs = [[r[0], r[1]]];
    if (d && d.z0 < RD.base) segs = segs.flatMap(([x0, x1]) => (sp.x1 <= x0 || sp.x0 >= x1 ? [[x0, x1]] : [[x0, Math.min(x1, sp.x0)], [Math.max(x0, sp.x1), x1]]).filter(q => q[1] - q[0] >= 1));
    segs.forEach(([x0, x1]) => {
      const b = box3(x1 - x0, h, RD.baseT, M.trim, (x0 + x1) / 2, h / 2, RD.baseT / 2); grp.add(b);
      // A small cap bead along the top, like a real profiled baseboard.
      grp.add(box3(x1 - x0, 0.375, RD.baseT + 0.125, M.trim, (x0 + x1) / 2, h - 0.1875, (RD.baseT + 0.125) / 2));
    });
  });
  grp.userData.roomDetails = w.id;
  return grp.children.length ? grp : null;
}

/* ---------- Elevation ---------- */
// The detail drawn on the elevation of wall w (side), in the elevation's x (from the left end of the drawing) and -z.
function wdElevSVG(w, side) {
  const d = wallDetail(w); if (!d) return '';
  const top = d.h + (d.full || d.kind === 'shiplap' ? 0 : 1), { F, rects } = wdFree(w, side, top, d.depth + (d.full ? 0 : 0.75)), X = x => F.ex0 + x;
  if (!rects.length) return '';
  let s = '<g class="ev-wdetail" pointer-events="none">';
  if (d.kind === 'stone') {
    const st = WALL_STONES[d.stone], id = 'wd-' + d.stone + (d.tint ? d.tint.slice(1) : ''), T = d.tint;
    const img = `<image href="${st.col}" width="${st.size}" height="${st.size}" preserveAspectRatio="none"${T ? ` filter="url(#${id}f)"` : ' opacity=".85"'}/>`;
    s += `<defs>${T ? `<filter id="${id}f" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="linear" slope="${(parseInt(T.slice(1, 3), 16) / 200).toFixed(3)}"/><feFuncG type="linear" slope="${(parseInt(T.slice(3, 5), 16) / 200).toFixed(3)}"/><feFuncB type="linear" slope="${(parseInt(T.slice(5, 7), 16) / 200).toFixed(3)}"/></feComponentTransfer></filter>` : ''}<pattern id="${id}" patternUnits="userSpaceOnUse" x="${F.ex0}" y="0" width="${st.size}" height="${st.size}">${img}</pattern></defs>`;
    rects.forEach(r => { const z1 = Math.min(r[3], d.h); if (z1 - r[2] > 0.01) s += `<rect x="${X(r[0])}" y="${-z1}" width="${r[1] - r[0]}" height="${z1 - r[2]}" fill="url(#${id})" stroke="#6d6458" stroke-width=".25"/>`; });
  } else {
    wdCut(wdPiecesOn(w, side, d), rects).forEach(q => { s += `<rect x="${X(q[0])}" y="${-q[3]}" width="${q[1] - q[0]}" height="${q[3] - q[2]}" fill="${esc(d.color)}" stroke="#8a8a86" stroke-width=".2"/>`; });
  }
  return s + '</g>';
}

/* ---------- Wall panel ---------- */
function wallDetailBox(w) {
  const d = w.detail || {}, k = WD_DEF[d.kind] ? d.kind : '', R = 'wdet:' + w.id, W = 'wall:' + w.id, def = { ...(WD_DEF[k] || {}) };
  const sk = WALL_STONES[d.stone] ? d.stone : 'ledge', st = WALL_STONES[sk], tint = wallDetail(w)?.tint || '';
  const pic = k === 'stone' ? `<div class="wd-pic"><b style="background-image:url('${st.col}')${tint ? ';filter:grayscale(1) brightness(1.25)' : ''}"></b>${tint ? `<i style="background:${tint}"></i>` : ''}</div>` : '';
  const tints = [{ v: '', l: 'Natural' }, ...WD_TINTS.map(([v, l]) => ({ v, l }))]; if (tint && !WD_TINTS.some(t => t[0] === tint)) tints.push({ v: tint, l: 'Custom' });
  const colorRow = `<label class="f"><span>Color</span><span class="wd-tint">${ctl(R, 'tint', tint, 'select', { options: tints, label: 'Color' })}${ctl(R, 'tint', tint || st.color, 'color', { label: 'Pick a color' })}</span></label>`;
  if (k === 'stone') def.depth = st.depth || def.depth;
  const body = !k ? '' : `${k === 'stone' ? fld('Stone', R, 'stone', sk, 'select', { options: Object.entries(WALL_STONES).map(([v, s]) => ({ v, l: s.name, g: s.g })) }) + colorRow + pic
      : fld('Paint', R, 'color', d.color || '#f4f2ec', 'select', { options: (typeof WALL_PAINTS !== 'undefined' ? WALL_PAINTS : [['#f4f2ec', 'White']]).map(([v, l]) => ({ v, l })) })}
    <div class="grid2">${fld('Height', R, 'h', d.h ?? '', 'len', { blank: true, ph: def.h ? fmtLen(def.h) : 'Ceiling' })}${fld('Depth', R, 'depth', d.depth ?? '', 'len', { blank: true, ph: fmtLen(def.depth) })}</div>
    <div class="grid2">${fld('From left', R, 'from', d.from ?? '', 'len', { blank: true, ph: 'Wall start' })}${fld('To', R, 'to', d.to ?? '', 'len', { blank: true, ph: 'Wall end' })}</div>
    ${fld('Bottom', R, 'bot', d.bot ?? '', 'len', { blank: true, ph: 'Floor' })}
    <label class="checkrow">${ctl(R, 'around', !!d.around, 'bool', { label: 'Laid round the cabinets' })} <b>Laid round the cabinets</b></label>`;
  const sx = wallScribeX(w);
  return `<div class="psec box">${secHead('wall', 'Wall finish', 'amber')}
    ${fld('Detail', R, 'kind', k, 'select', { options: WALL_DETAILS.map(([v, l]) => ({ v, l })) })}${body}
    <label class="checkrow">${ctl(W, 'scribe', !!w.scribe, 'bool', { label: 'Scribe to this wall' })} <b>Scribe to this wall</b></label>
    ${w.scribe ? fld('Scribe extra', W, 'scribeX', w.scribeX ?? '', 'len', { blank: true, ph: fmtLen(0.5) }) : ''}
    <div class="note">${k ? (d.around ? 'Real depth: laid round the cabinets, which stay on the wall. ' : 'Real depth: cabinets on this wall stand out by it, cabinets and tops beside it stop at its face. ') + 'Shows in 3D, Realistic, Walk, the plan and the elevation. ' : ''}Scribe cuts fillers and end panels against this wall ${sx ? fmtLen(sx) : '1/2"'} wider and adds the scribe charge to the quote (Pricing › Adders).</div></div>`;
}

/* ---------- Plan ---------- */
// The detail's depth on the plan, a band on the room side of each wall that has one.
function wdPlanSVG() {
  let s = '';
  (S.walls || []).forEach(w => { const d = wallDetail(w); if (!d) return; const side = elevSide(w), sp = wdSpan(w, side, d), g = wg(w), t = w.thick / 2;
    const p = [wallPt(w, g, side, sp.a0, t), wallPt(w, g, side, sp.a1, t), wallPt(w, g, side, sp.a1, t + d.depth), wallPt(w, g, side, sp.a0, t + d.depth)];
    s += `<polygon class="wdplan wd-${d.kind} nss" points="${p.map(q => q.x + ',' + q.y).join(' ')}"><title>${esc(d.kind === 'stone' ? WALL_STONES[d.stone].name : (WALL_DETAILS.find(x => x[0] === d.kind) || [])[1] || '')}, ${fmtLen(d.depth)} deep</title></polygon>`; });
  return s;
}
