/* ---------- Sample box (0.64.209, Ayden 2026-12-04) ----------
   A shop-made box that files 4" x 7" finish and door samples on edge, three of each style, like a card file. The samples
   stand in saw kerfs cut across white oak rails on the box bottom; each style is split from the next by a 3/4" white oak
   spacer with a name tab (tabs step left, middle, right like file folders). Two looks:
   - Stacking tray (style 'stack'): an open walnut tray with a 1-1/2" corner block in each corner. Tall 3/4" white oak
     dowels pull out of the blocks' top holes and hold the next tray up on its bottom holes, with a gap to reach in and pull
     a sample out. Finger slots in both ends. A flat cap sits on the top tray's dowels.
   - Presentation chest (style 'chest'): the same file inside a walnut chest on a recessed plinth, with a lid on brass
     hinges that opens back, a raised field on the lid, felt under the lid with a brass name plate, brass corner caps,
     a brass latch and leather end handles.
   Walls, bottom, lid and plinth are cut from the Finish material (walnut), rails, spacers and keys from the Accent wood
   (mp.accent, white oak). Mitered corners carry contrasting keys (splines). The samples themselves are drawn, not cut.
   Coordinates: x across the box, y up, z from the back (0) to the front. */
'use strict';
// Looks for the drawn samples (job-only, not materials): a painted color, or a wood photo.
const SAMPLE_LOOKS = [
  ['White Dove', '#efece3'], ['Rift White Oak', '#cfb790', 'textures/Wood/Oak/Rift Oak.jpg'], ['Sage', '#9ea58c'], ['Walnut', '#6f4f3a', 'textures/Wood/Walnut/Walnut.jpg'],
  ['Hale Navy', '#2f3b4c'], ['Natural Cherry', '#c98f5e', 'textures/Wood/Cherry/Cherry Natural.jpg'], ['Greige', '#c8bdab'], ['Aged Oak', '#9a7a55', 'textures/Wood/Oak/Aged Oak.jpg'],
  ['Tricorn Black', '#262626'], ['Clear Maple', '#e2c9a4', 'textures/Wood/Maple/Clear Maple.jpg'], ['Lichen', '#9c9f8a'], ['Tobacco Oak', '#6b4c30', 'textures/Wood/Oak/Tobacco Oak.jpg'],
  ['Opal', '#ebe5d8'], ['Hickory', '#b69566', 'textures/Wood/Hickory/Natural Hickory.jpg'], ['Iron Ore', '#45454a'], ['Walnut on Ash', '#8a6a4c', 'textures/Wood/Ash/Walnut on Ash.jpg'],
];
const sampleLook = i => { const s = SAMPLE_LOOKS[i % SAMPLE_LOOKS.length]; return { id: 'smp-' + (i % SAMPLE_LOOKS.length), name: s[0], color: s[1], texture: s[2] || null, procedural: null, texScale: 14 }; };
const BRASS = '#b48a4e', FELT = '#0b1711', LEATHER = '#1c1008', LABEL = '#f4f0e6';

// Through dovetails for a wall of height H: half pins top and bottom, tails 7/8"-ish wide at the face.
// tails: [from, to] up the wall (on the pin boards' faces); pins: [from, to, flaresDown, flaresUp] at the corner edge.
function dovetailLayout(H) {
  const n = Math.max(2, Math.round(H / 1.4)), hp = Math.min(0.35, H / 10), p = Math.min(0.375, H / 12), a = (H - 2 * hp - (n - 1) * p) / n;
  const tails = [], pins = [[0, hp, false, true]]; let y = hp;
  for (let i = 0; i < n; i++) { tails.push([y, y + a]); y += a; if (i < n - 1) { pins.push([y, y + p, true, true]); y += p; } }
  pins.push([H - hp, H, true, false]);
  return { n, tails, pins };
}
// Sizes from the settings, used by build and by the size sync.
function sampleBoxGeo(mp, fm, hm, bm) {
  const n = k => Math.max(0, +mp[k] || 0);
  const g = { chest: mp.style === 'chest', rows: Math.max(1, mp.rows | 0), styles: Math.max(1, mp.styles | 0), per: Math.max(1, mp.per | 0) };
  Object.assign(g, { sw: n('sw') || 7, sh: n('sh') || 4, st: n('st') || 0.125, slot: n('slot') || 0.1875, pitch: Math.max(n('pitch'), (n('slot') || 0.1875) + 0.125), spT: n('spT') || 0.75 });
  // The bottom rides in a groove 1/4" up from the bottom edge, like a drawer box.
  g.T = (fm && fm.thick) || 0.5; g.botT = (bm && bm.thick) || g.T; g.botUp = 0.25; g.railH = 0.75; g.railW = 0.75; g.kerf = 0.25; g.div = 0.5;
  g.rowW = r3(g.sw + 0.125);
  g.groupL = r3(g.per * g.pitch); g.runL = r3(g.styles * g.groupL + (g.styles + 1) * g.spT);
  g.block = g.chest ? 0 : 1.5; g.dove = mp.joint ? mp.joint === 'dovetail' : !g.chest; g.endM = g.chest ? 0.125 : g.block;
  g.Wi = r3(g.rows * g.rowW + (g.rows - 1) * g.div); g.W = r3(g.Wi + 2 * g.T);
  g.Di = r3(g.runL + 2 * g.endM); g.D = r3(g.Di + 2 * g.T);
  g.plinth = g.chest ? 1 : 0; g.y0 = g.plinth;
  g.yS = r3(g.y0 + g.botUp + g.botT + g.railH - g.kerf);           // sample bottom (in the kerf)
  g.tabTop = r3(g.yS + g.sh + 0.75);
  g.wallTop = r3(g.chest ? g.tabTop + 0.375 : g.yS + g.sh - 1);   // trays: samples stand 1" above the rim to grab
  g.wallH = r3(g.wallTop - g.y0);
  g.lidT = (hm && hm.thick) || 0.75; g.fieldT = g.T;
  g.postD = 0.75; g.postIn = 1.25; g.gap = Math.max(g.chest ? 0 : 4, n('gap') || 6);
  g.postL = r3(g.gap + 2 * g.postIn);
  g.H = r3(g.chest ? g.wallTop + g.lidT + g.fieldT : g.wallTop);
  return g;
}

MADE.samplebox = {
  name: 'Sample Box', cat: 'Base', w: 15.75, h: 3.75, d: 20.5, elev: 36, folder: 'Shop Pieces',
  mp: { style: 'stack', rows: 2, styles: 7, per: 3, sw: 7, sh: 4, st: 0.125, slot: 0.1875, pitch: 0.5, spT: 0.75, gap: 6, posts: 'on', cap: 'off', samples: 'on', lidOpen: 100, accent: '', heavy: '', bottom: '', joint: '' },
  price: { base: 0, perFt: 0 },
  fields: [
    ['style', 'Look', 'select', [['stack', 'Stacking tray (dowel posts)'], ['chest', 'Presentation chest (lid)']]],
    ['joint', 'Corners', 'select', [['', 'Look default (tray dovetails, chest keyed miters)'], ['dovetail', 'Through dovetails'], ['miter', 'Miters with keys']]],
    ['rows', 'Rows side by side', 'int'], ['styles', 'Styles per row', 'int'], ['per', 'Samples per style', 'int'],
    ['sw', 'Sample width', 'len'], ['sh', 'Sample height', 'len'], ['st', 'Sample thickness', 'len'],
    ['slot', 'Kerf slot width', 'len'], ['pitch', 'Slot spacing (center to center)', 'len'], ['spT', 'Spacer thickness', 'len'],
    ['gap', 'Space between stacked trays', 'len'], ['posts', 'Dowel posts up top', 'select', [['on', 'Yes'], ['off', 'No (top tray)']]],
    ['cap', 'Cap on the posts', 'select', [['off', 'No'], ['on', 'Yes (top of the stack)']]],
    ['lidOpen', 'Lid opens to (degrees, chest; Open button)', 'int'], ['samples', 'Draw samples', 'select', [['on', 'Yes'], ['off', 'No']]],
    ['bottom', 'Bottom (in a groove like a drawer box)', 'select', () => [['', 'Same as the box'], ...S.materials.map(m => [m.id, m.name])]],
    ['heavy', 'Thick wood (lid, cap, plinth, corner blocks)', 'select', () => [['', 'Same as the box'], ...S.materials.filter(m => m.kind === 'solid' || m.wood).map(m => [m.id, m.name])]],
    ['accent', 'Accent wood (rails, spacers, keys, dowels)', 'select', () => [['', 'Same as the box'], ...S.materials.filter(m => m.kind === 'solid' || m.wood).map(m => [m.id, m.name])]],
  ],
  build(c, mp, x) {
    const { part, fm, bom, warn } = x, hm = mat(mp.heavy) || fm, bm = mat(mp.bottom) || fm, g = sampleBoxGeo(mp, fm, hm, bm), am = mat(mp.accent) || fm, T = g.T;
    const P = (name, m, L, W, o, pos) => { const pt = part(name, m, L, W, o); if (pos) pt[Array.isArray(pos) ? 'pos3' : 'pos'] = pos; pt.fin = true; return pt; };
    const show = (name, o) => x.show({ name, mat: fm.id, ...o });
    if (Math.abs(c.w - g.W) > 0.01 || Math.abs(c.d - g.D) > 0.01) warn.push(`The box size follows the samples: ${fmtLen(g.W, 1)} × ${fmtLen(g.D, 1)}.`);
    const { W, D, y0, wallH, wallTop } = g;
    // Walls: sides run front to back, ends across; all four mitered at the corners.
    const dv = g.dove ? dovetailLayout(wallH) : null;
    const jSide = dv ? { type: 'dovetail', why: `through dovetails both ends: ${dv.n} tails 1:6, ${fmtLen(T, 1)} long (tails on the sides)` } : { type: 'miter', why: '45° miter both ends' };
    const jEnd = dv ? { type: 'dovetail', why: `through dovetail pins both ends, half pins top and bottom (pins on the ends)` } : { type: 'miter', why: '45° miter both ends' };
    P('Side', fm, D, wallH, { kind: 'end', qty: 2, ops: [jSide] }, [{ x: 0, y: y0, z: 0, dx: T, dy: wallH, dz: D }, { x: W - T, y: y0, z: 0, dx: T, dy: wallH, dz: D }]);
    // Ends: the tray has a finger slot 4" x 1" in each, 3/4" down from the rim.
    const ends = [];
    [0, D - T].forEach(z => {
      if (g.chest) { ends.push({ x: T, y: y0, z, dx: W - 2 * T, dy: wallH, dz: T }); return; }
      const sw2 = Math.min(4, W - 6), ew = W - 2 * T;
      ends.push({ x: T, y: y0, z, dx: ew, dy: wallH, dz: T, hole: { x: r3((ew - sw2) / 2), y: r3(wallH - 1.75), w: sw2, h: 1 } });
    });
    P('End', fm, W, wallH, { kind: 'end', qty: 2, ops: [jEnd, ...(g.chest ? [] : [{ type: 'pocket', why: 'finger slot 4" × 1", 3/4" down from the top, round ends' }])] }, ends);
    if (dv) {
      // The end grain that shows at each corner: tails on the end boards' faces, pins (narrow at the corner) on the sides' faces.
      const tailR = [], pinP = [], eps = 0.004, sp = T / 6;
      [0, D].forEach(zf => [[0, T], [W - T, W]].forEach(([xa, xb]) => dv.tails.forEach(([a, b]) => tailR.push({ face: 'z', at: zf ? zf + eps : -eps, pts: [[xa, y0 + a], [xb, y0 + a], [xb, y0 + b], [xa, y0 + b]] }))));
      [0, W].forEach(xf => [[0, 1], [D, -1]].forEach(([ze, dir]) => dv.pins.forEach(([a, b, lo, hi]) => {
        const zi = ze + dir * T;
        pinP.push({ face: 'x', at: xf ? xf + eps : -eps, pts: [[ze, y0 + a], [ze, y0 + b], [zi, y0 + Math.min(wallH, b + (hi ? sp : 0))], [zi, y0 + Math.max(0, a - (lo ? sp : 0))]] });
      })));
      show('Dovetail end grain', { dim: 0.6, polys: [...tailR, ...pinP] });
    } else {
    // Keys across each mitered corner (3 per corner), in the accent wood.
      const keys = [], kn = 3, ks = 0.875;
      for (let i = 0; i < kn; i++) {
        const ky = r3(y0 + wallH * (i + 0.5) / kn - 0.0625);
        [[0, 0], [W - ks, 0], [0, D - ks], [W - ks, D - ks]].forEach(([kx, kz]) => keys.push({ x: kx - 0.004, y: ky, z: kz - 0.004, dx: ks + 0.008, dy: 0.125, dz: ks + 0.008 }));
      }
      const kp = P('Corner key (spline)', am, 1.25, 1.25, { kind: 'filler', qty: keys.length }, keys); kp.T = 0.125;
    }
    // Bottom in a groove all round (1/4" into the walls); trays notch it round the corner blocks.
    P('Bottom', bm, r3(g.Di + 0.5), r3(g.Wi + 0.5), { kind: 'topbot', ops: [{ type: 'note', why: `in a ${fmtLen(g.botT, 1)} groove 1/4" deep, 1/4" up from the bottom edge (same as a drawer box)` }, ...(g.chest ? [] : [{ type: 'drill', why: '4 holes 3/4" through, under the dowel holes in the corner blocks (drill after glue-up)' }])] }, { x: T, y: y0 + g.botUp, z: T, dx: g.Wi, dy: g.botT, dz: g.Di });
    // Rows: two rails each with kerfs for the samples and dados for the spacers; a divider between rows.
    const z0 = T + g.endM, rowX = r => r3(T + r * (g.rowW + g.div)), yR = y0 + g.botUp + g.botT;
    const cuts = []; let at = 0;   // along the run from the back: [from, to, kind]
    for (let k = 0; k <= g.styles; k++) { cuts.push([at, at + g.spT, 'sp', k]); at += g.spT; if (k < g.styles) { for (let i = 0; i < g.per; i++) { const m0 = at + (i + 0.5) * g.pitch; cuts.push([m0 - g.slot / 2, m0 + g.slot / 2, 'kerf', k, i]); } at += g.groupL; } }
    const rails = [];
    for (let r = 0; r < g.rows; r++) [rowX(r) + 0.75, rowX(r) + g.rowW - 0.75 - g.railW].forEach(rx => {
      let p = 0; const seg = (a, b, h) => { if (b - a > 1e-4) rails.push({ x: rx, y: yR, z: r3(z0 + a), dx: g.railW, dy: h, dz: r3(b - a) }); };
      cuts.forEach(([a, b]) => { seg(p, a, g.railH); seg(a, b, g.railH - g.kerf); p = b; }); seg(p, g.runL, g.railH);
    });
    P('Slotted rail', am, g.runL, g.railW, { kind: 'stretcher', qty: g.rows * 2, ops: [{ type: 'dado', why: `${g.styles * g.per} kerfs ${fmtLen(g.slot, 1)} wide × 1/4" deep at ${fmtLen(g.pitch, 1)}, ${g.styles + 1} spacer dados ${fmtLen(g.spT, 1)} × 1/4"` }] }, rails).T = g.railH;
    if (g.rows > 1) { const dv = []; for (let r = 1; r < g.rows; r++) dv.push({ x: rowX(r) - g.div, y: yR, z: T, dx: g.div, dy: r3(g.railH + 2), dz: g.Di }); P('Row divider', fm, g.Di, r3(g.railH + 2), { kind: 'divider', qty: g.rows - 1 }, dv); }
    // Spacers with name tabs; the tab on the spacer in front of each style steps left, middle, right.
    const spc = [], tabs = [], labels = [], frames = [], sh0 = r3(g.sh - 0.25);
    cuts.filter(q => q[2] === 'sp').forEach(([a, , , k]) => {
      for (let r = 0; r < g.rows; r++) {
        const sx = rowX(r) + 0.0625, sw = g.rowW - 0.125, z = r3(z0 + a);
        spc.push({ x: sx, y: g.yS, z, dx: sw, dy: sh0, dz: g.spT });
        if (k === 0) continue;   // the back spacer has no style behind it
        const tw = 2.25, slotN = (g.styles - k + r) % 3, tx = r3(sx + 0.25 + slotN * (sw - 0.5 - tw) / 2);
        tabs.push({ x: tx, y: g.yS + sh0, z, dx: tw, dy: r3(g.tabTop - g.yS - sh0), dz: g.spT });
        frames.push({ x: tx + 0.2, y: r3(g.tabTop - 0.78), z: r3(z + g.spT), dx: tw - 0.4, dy: 0.6, dz: 0.03 });
        labels.push({ x: tx + 0.32, y: r3(g.tabTop - 0.68), z: r3(z + g.spT + 0.03), dx: tw - 0.64, dy: 0.4, dz: 0.01 });
      }
    });
    // Cut in one piece with its tab: the tabbed ones from a taller blank with the shoulders cut away.
    const tabH = r3(g.tabTop - g.yS), plain = spc.length - tabs.length;
    if (tabs.length) P('Spacer with name tab', am, sw0(g), tabH, { kind: 'divider', qty: tabs.length, ops: [{ type: 'profile', why: `cut ${fmtLen(tabH - sh0, 1)} off the top except a 2-1/4" tab; tabs step left, middle, right` }] }, [...spc.filter((_, i) => i >= g.rows), ...tabs]);
    if (plain) P('Spacer (back)', am, sw0(g), sh0, { kind: 'divider', qty: plain }, spc.slice(0, g.rows));
    if (frames.length) { show('Label holder', { metal: BRASS, pos3: frames }); show('Name label', { col: LABEL, pos3: labels }); bom['Brass label holder 1-3/4" × 5/8"'] = frames.length; }
    // The samples: three of each style, the same look.
    if (mp.samples !== 'off') cuts.filter(q => q[2] === 'kerf').forEach(([a, b, , k, i]) => {
      for (let r = 0; r < g.rows; r++) {
        const si = (g.styles - 1 - k) + r * g.styles, zm = z0 + (a + b) / 2;
        show(`Sample ${si + 1} (${sampleLook(si).name})`, { smat: sampleLook(si), sample: si, pos: { x: rowX(r) + 0.0625, y: g.yS, z: r3(zm - g.st / 2), dx: g.sw, dy: g.sh, dz: g.st } });
      }
    });
    bom[`${fmtLen(g.sw, 1)} × ${fmtLen(g.sh, 1)} samples it holds`] = g.rows * g.styles * g.per;
    if (!g.chest) {
      // Corner blocks with a 3/4" hole 1-1/4" deep in the top and the bottom.
      const cb = [[T, T], [W - T - g.block, T], [T, D - T - g.block], [W - T - g.block, D - T - g.block]];
      const bH = r3(wallTop - yR);
      const bp = P('Corner block', hm, bH, g.block, { kind: 'stretcher', qty: 4, ops: [{ type: 'note', why: `${fmtLen(g.block, 1)} square: glue two ${fmtLen(hm.thick, 1)} strips or use 8/4` }, { type: 'drill', why: `glued on the bottom in each corner; 3/4" hole 1-1/4" deep in the top and up from below through the bottom, centered on the block` }] }, cb.map(([bx, bz]) => ({ x: bx, y: yR, z: bz, dx: g.block, dy: bH, dz: g.block })));
      bp.T = g.block;
      // Each dowel stands in the center of its corner block (Ayden 2026-12-04: "inside its own cube in the center").
      const ctr = cb.map(([bx, bz]) => [bx + g.block / 2, bz + g.block / 2]);
      if (mp.posts !== 'off') {
        bom[`3/4" ${(am.wood || 'hardwood').toLowerCase()} dowel post, ${fmtLen(g.postL, 1)} long, ends chamfered`] = 4;
        show('Dowel post', { mat: am.id, cyl: 'y', pos3: ctr.map(([px, pz]) => ({ x: px - g.postD / 2, y: wallTop - g.postIn, z: pz - g.postD / 2, dx: g.postD, dy: g.postL, dz: g.postD })) });
        if (mp.cap === 'on') {
          // The cap rests on the posts in 1/2" deep holes.
          const cy = r3(wallTop - g.postIn + g.postL - 0.5);
          P('Cap', hm, D, W, { kind: 'topbot', ops: [{ type: 'drill', why: `4 holes 3/4" × 1/2" deep underneath, ${fmtLen(T + g.block / 2, 1)} in from both edges at each corner; 1/8" chamfer round the top` }] }, { x: 0, y: cy, z: 0, dx: W, dy: hm.thick, dz: D });
        }
      }
      x.note(`${g.rows * g.styles} styles × ${g.per}, stacks on 3/4" dowels with ${fmtLen(g.gap, 1)} between trays`);
      return;
    }
    // ----- Presentation chest -----
    const pl = 0.5;
    const pm = [{ type: 'miter', why: 'mitered frame, 1/2" in from the box' }];
    P('Plinth front/back', hm, r3(W - 2 * pl), g.plinth, { kind: 'filler', qty: 2, ops: pm },
      [{ x: pl, y: 0, z: pl, dx: W - 2 * pl, dy: g.plinth, dz: hm.thick }, { x: pl, y: 0, z: D - pl - hm.thick, dx: W - 2 * pl, dy: g.plinth, dz: hm.thick }]);
    P('Plinth side', hm, r3(D - 2 * pl), g.plinth, { kind: 'filler', qty: 2, ops: pm },
      [{ x: pl, y: 0, z: pl, dx: hm.thick, dy: g.plinth, dz: D - 2 * pl }, { x: W - pl - hm.thick, y: 0, z: pl, dx: hm.thick, dy: g.plinth, dz: D - 2 * pl }]);
    const ly = wallTop, lid = (o) => ({ ...o, lid: true });
    x.hinge = { y: ly, z: -0.12, deg: Math.max(0, Math.min(110, mp.lidOpen === '' || mp.lidOpen == null ? 100 : +mp.lidOpen || 0)) };
    P('Lid', hm, D, W, { kind: 'topbot', ops: [{ type: 'edge', profile: 'eased', why: '1/8" chamfer round the top' }] }, { x: 0, y: ly, z: 0, dx: W, dy: g.lidT, dz: D }).lid = true;
    P('Lid field', fm, r3(D - 3), r3(W - 3), { kind: 'applied', ops: [{ type: 'edge', profile: 'bevel', why: 'raised field, beveled edges' }] }, { x: 1.5, y: ly + g.lidT, z: 1.5, dx: W - 3, dy: g.fieldT, dz: D - 3 }).lid = true;
    show('Felt lining', lid({ col: FELT, pos: { x: 0.75, y: ly - 0.06, z: 0.75, dx: W - 1.5, dy: 0.06, dz: D - 1.5 } }));
    show('Name plate', lid({ metal: BRASS, pos: { x: W / 2 - 2, y: ly - 0.1, z: D / 2 - 0.75, dx: 4, dy: 0.04, dz: 1.5 } }));
    bom['Felt, sq ft (lid lining)'] = Math.ceil((W - 1.5) * (D - 1.5) / 144 * 10) / 10;
    // Brass: two butt hinges at the back, a latch at the front, corner caps top and bottom; leather end handles.
    const hw = 2, hx = [W * 0.2 - hw / 2, W * 0.8 - hw / 2];
    hx.forEach(h => {
      show('Hinge leaf (box)', { metal: BRASS, pos: { x: h, y: ly - 1.1, z: -0.05, dx: hw, dy: 1.1, dz: 0.05 } });
      show('Hinge leaf (lid)', lid({ metal: BRASS, pos: { x: h, y: ly, z: -0.05, dx: hw, dy: g.lidT, dz: 0.05 } }));
      show('Hinge knuckle', { metal: BRASS, cyl: 'x', pos: { x: h, y: ly - 0.12, z: -0.24, dx: hw, dy: 0.24, dz: 0.24 } });
    });
    bom['Solid brass butt hinge 2" (pair)'] = 1; bom['Brass lid stay'] = 1;
    show('Latch plate', { metal: BRASS, pos: { x: W / 2 - 0.7, y: ly - 1.6, z: D, dx: 1.4, dy: 1.6, dz: 0.06 } });
    show('Latch catch', lid({ metal: BRASS, pos: { x: W / 2 - 0.5, y: ly + 0.1, z: D, dx: 1, dy: 0.55, dz: 0.06 } }));
    bom['Brass draw latch'] = 1;
    const cap = 1.1, ct = 0.05;
    [[0, 0], [W, 0], [0, D], [W, D]].forEach(([cx, cz]) => {
      const sx = cx ? cx - cap : cx, sz = cz ? cz - cap : cz, ox = cx ? cx : cx - ct, oz = cz ? cz : cz - ct;
      [[y0, false], [ly + g.lidT - cap, true]].forEach(([cy, onLid]) => {
        const a = { metal: BRASS, pos3: [{ x: sx, y: cy, z: oz, dx: cap, dy: cap, dz: ct }, { x: ox, y: cy, z: sz, dx: ct, dy: cap, dz: cap }] };
        show('Corner cap', onLid ? lid(a) : a);
      });
    });
    bom['Brass box corner'] = 8;
    [[-0.3, 0], [W, 1]].forEach(([hx2]) => {
      const hy = r3(y0 + wallH * 0.62), hl = 5, hz = D / 2 - hl / 2;
      show('Leather handle', { col: LEATHER, pos3: [{ x: hx2, y: hy, z: hz, dx: 0.3, dy: 0.9, dz: 1 }, { x: hx2, y: hy, z: hz + hl - 1, dx: 0.3, dy: 0.9, dz: 1 }, { x: hx2 + (hx2 < 0 ? -0.35 : 0.3), y: hy + 0.05, z: hz + 0.6, dx: 0.35, dy: 0.8, dz: hl - 1.2 }] });
      show('Handle rivets', { metal: BRASS, cyl: 'x', pos3: [hz + 0.5, hz + hl - 0.5].map(z => ({ x: hx2 + (hx2 < 0 ? -0.05 : 0.3), y: hy + 0.3, z: z - 0.15, dx: 0.06, dy: 0.3, dz: 0.3 })) });
    });
    bom['Leather strap handle 5" with brass rivets'] = 2;
    x.note(`${g.rows * g.styles} styles × ${g.per} in a walnut chest; lid opens to ${Math.round(+mp.lidOpen || 0)}° with the Open button`);
  },
};
const sw0 = g => r3(g.rowW - 0.125);
// The box takes its size from the samples it holds.
function sampleBoxSync(c) {
  if (c.made !== 'samplebox') return;
  const mp = madeMp(c), fm = mat(finishMat(c)), g = sampleBoxGeo(mp, fm, mat(mp.heavy) || fm, mat(mp.bottom) || fm);
  c.w = g.W; c.d = g.D; c.h = g.H;
}

/* ---------- Sample stand (0.64.220, Ayden 2026-12-04: "any other cool storage idea that might be easier or more open to
   being cut on the cnc", picked the tiered display stand) ----------
   A stepped stand that shows every sample's face: rows of samples lean back in a routed groove on each tread, against a
   backrest board leaned at the same angle that also holds up the next tread. Two side profiles, the treads, the backrests
   and a back are all flat 3/4" parts the CNC cuts with their dados and grooves, then it glues up like a cabinet. Each
   sample spot has its name on the tread's front edge (brass label holder or V-carved). Coordinates as the sample box. */
function sampleStandGeo(mp, fm) {
  const n = k => Math.max(0, +mp[k] || 0), g = { tiers: Math.max(1, mp.tiers | 0), cols: Math.max(1, mp.cols | 0), per: Math.max(1, mp.per | 0) };
  Object.assign(g, { sw: n('sw') || 7, sh: n('sh') || 4, st: n('st') || 0.125, gap: n('gap') || 0.75, lean: Math.min(30, Math.max(5, n('lean') || 15)) });
  g.T = (fm && fm.thick) || 0.75; g.tt = g.T; g.rt = g.T;
  g.gw = r3(g.per * g.st + 0.0625); g.gd = 0.25; g.gOff = 1;
  const tan = Math.tan(g.lean * Math.PI / 180), cos = Math.cos(g.lean * Math.PI / 180);
  g.tan = tan; g.cos = cos;
  // Each tread sits just above the tops of the samples in front of it, so the label edge shows between rows.
  g.rise = r3(g.sh * cos - g.gd + g.tt + 0.4); g.span = r3(g.rise - g.tt); g.spanTop = r3(g.sh * cos * 0.8);
  g.run = r3(g.gOff + g.gw / 2 + g.span * tan - 0.25);
  g.base = 1;
  g.Wi = r3(g.cols * g.sw + (g.cols + 1) * g.gap); g.W = r3(g.Wi + 2 * g.T);
  g.D = r3(g.T + g.rt / cos + g.spanTop * tan + g.gOff + g.gw / 2 + (g.tiers - 1) * g.run + 0.25);
  g.yT = i => r3(g.base + i * g.rise); g.zF = i => r3(g.D - i * g.run); g.zb = i => r3(g.zF(i) - g.gOff - g.gw / 2);
  g.H = r3(g.yT(g.tiers - 1) + g.tt + g.spanTop);
  return g;
}
MADE.samplestand = {
  name: 'Sample Stand (tiered)', cat: 'Base', w: 33.25, h: 18, d: 10, elev: 36, folder: 'Shop Pieces',
  mp: { tiers: 4, cols: 4, per: 3, sw: 7, sh: 4, st: 0.125, gap: 0.75, lean: 15, labels: 'brass', samples: 'on' },
  price: { base: 0, perFt: 0 },
  fields: [['tiers', 'Rows (steps)', 'int'], ['cols', 'Styles per row', 'int'], ['per', 'Samples per style (stacked in the groove)', 'int'],
    ['sw', 'Sample width', 'len'], ['sh', 'Sample height', 'len'], ['st', 'Sample thickness', 'len'], ['gap', 'Space between styles', 'len'],
    ['lean', 'Lean back (degrees)', 'int'], ['labels', 'Style names on the tread edge', 'select', [['brass', 'Brass label holders'], ['carve', 'V-carved'], ['none', 'None']]],
    ['samples', 'Draw samples', 'select', [['on', 'Yes'], ['off', 'No']]]],
  build(c, mp, x) {
    const { part, fm, bom } = x, g = sampleStandGeo(mp, fm), { T, W, D, Wi, tiers } = g, L = r3(Wi + 0.5);
    const P = (name, L0, W0, o, pos) => { const pt = part(name, fm, L0, W0, o); if (pos) pt[Array.isArray(pos) ? 'pos3' : 'pos'] = pos; pt.fin = true; return pt; };
    // Side profile (depth from the back, up): the front climbs each tread front and leans back up each backrest.
    const pts = [[0, 0], [D, 0]];
    for (let i = 0; i < tiers; i++) {
      const yb = g.yT(i), yt = r3(yb + g.tt), zf = g.zF(i), zb = g.zb(i), top = i === tiers - 1, sp = top ? g.spanTop : g.span;
      pts.push([zf, yb], [zf, yt], [zb, yt], [r3(zb - sp * g.tan), r3(yt + sp)]);
      if (!top) pts.push([g.zF(i + 1), r3(yt + sp)]);
    }
    pts.push([0, g.H]);
    const clean = pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-3);
    const side = P('Side (CNC profile)', D, g.H, { kind: 'end', qty: 2, ops: [{ type: 'profile', why: 'cut the stepped profile' }, { type: 'dado', why: `1/4" deep dados for ${tiers} treads, ${tiers} backrests (at ${g.lean}°) and the back, mirrored left and right` }] });
    side.ext3 = [{ x: 0, thick: T, pts: clean }, { x: W - T, thick: T, pts: clean }];
    // Treads with the sample groove, backrests leaned back, the back.
    const tr = [], rs = [];
    for (let i = 0; i < tiers; i++) {
      const yb = g.yT(i), zf = g.zF(i), zback = r3(g.zb(i) - g.rt / g.cos);
      tr.push({ x: T, y: yb, z: zback, dx: Wi, dy: g.tt, dz: r3(zf - zback) });
      const sp = i === tiers - 1 ? g.spanTop : g.span;
      rs.push({ x: T, y: r3(yb + g.tt), z: r3(g.zb(i) - g.rt), dx: Wi, dy: r3(sp / g.cos), dz: g.rt, rx: g.lean });
    }
    const td = r3(tr[0].dz);
    P('Tread', L, td, { kind: 'shelf', qty: tiers, ops: [{ type: 'groove', why: `${fmtLen(g.gw, 1)} × 1/4" deep groove full length, ${fmtLen(g.gOff, 1)} from the front edge (holds ${g.per} samples)` }, ...(mp.labels === 'carve' ? [{ type: 'vcarve', why: 'style names V-carved on the front edge' }] : [])] }, tr);
    const rl = r3(g.span / g.cos);
    P('Backrest', L, rl, { kind: 'back', qty: tiers - 1, ops: [{ type: 'bevel', why: `top and bottom edges beveled ${g.lean}°` }] }, rs.slice(0, -1));
    P('Backrest (top)', L, r3(g.spanTop / g.cos), { kind: 'back', ops: [{ type: 'bevel', why: `bottom edge beveled ${g.lean}°, top edge eased` }] }, rs.slice(-1));
    P('Back', L, r3(g.H - g.base), { kind: 'back', ops: [{ type: 'note', why: 'in the sides\' dados at the back edge; stiffens the stand' }] }, { x: T, y: g.base, z: 0, dx: Wi, dy: r3(g.H - g.base), dz: T });
    // Samples lean in the groove, front one first; labels on the tread edge under each spot.
    const frames = [], labels = [];
    for (let i = 0; i < tiers; i++) for (let j = 0; j < g.cols; j++) {
      const si = (tiers - 1 - i) * g.cols + j, sx = r3(T + g.gap + j * (g.sw + g.gap)), zg = g.zF(i) - g.gOff;
      if (mp.samples !== 'off') for (let k = 0; k < g.per; k++)
        x.show({ name: `Sample ${si + 1} (${sampleLook(si).name})`, mat: fm.id, smat: sampleLook(si), pos: { x: sx, y: r3(g.yT(i) + g.tt - g.gd), z: r3(zg + g.gw / 2 - (k + 1) * g.st - 0.02), dx: g.sw, dy: g.sh, dz: g.st, rx: g.lean } });
      if (mp.labels === 'brass') { frames.push({ x: sx + g.sw / 2 - 1, y: r3(g.yT(i) + 0.07), z: g.zF(i), dx: 2, dy: 0.6, dz: 0.03 }); labels.push({ x: sx + g.sw / 2 - 0.85, y: r3(g.yT(i) + 0.17), z: r3(g.zF(i) + 0.03), dx: 1.7, dy: 0.4, dz: 0.01 }); }
    }
    if (frames.length) { x.show({ name: 'Label holder', mat: fm.id, metal: BRASS, pos3: frames }); x.show({ name: 'Name label', mat: fm.id, col: LABEL, pos3: labels }); bom['Brass label holder 2" × 5/8"'] = frames.length; }
    bom['7" × 4" samples it holds'] = tiers * g.cols * g.per;
    x.note(`${tiers} rows × ${g.cols} styles × ${g.per}, leaning ${g.lean}°; ${fmtLen(W, 1)} wide × ${fmtLen(D, 1)} deep × ${fmtLen(g.H, 1)} tall`);
  },
};
function sampleStandSync(c) {
  if (c.made !== 'samplestand') return;
  const g = sampleStandGeo(madeMp(c), mat(finishMat(c)));
  c.w = g.W; c.d = g.D; c.h = g.H;
}

/* ---------- Sample carousel (0.64.224, Ayden 2026-12-04 picked "Spinning carousel tower") ----------
   Round CNC-cut tiers on a lazy susan. Each tier is a disc with straight 7/16" grooves routed round its edge (one side of a
   polygon per style), and the samples stand in them facing out, so the client spins it to see every style. Four radial
   fins with tabs stand on each disc and hold the next one (tab and slot, glued), so every part is flat stock the CNC cuts:
   discs, fins and a smaller base disc under the bearing. Coordinates: x across, y up, z from the back; the tower's
   center is the middle of its footprint. */
function sampleCarouselGeo(mp, fm) {
  const n = k => Math.max(0, +mp[k] || 0), g = { tiers: Math.max(1, mp.tiers | 0), sides: Math.max(5, mp.sides | 0), per: Math.max(1, mp.per | 0) };
  Object.assign(g, { sw: n('sw') || 7, sh: n('sh') || 4, st: n('st') || 0.125, gapS: n('gapS') || 0.75 });
  g.T = (fm && fm.thick) || 0.75; g.gw = r3(g.per * g.st + 0.0625); g.gd = 0.25;
  const half = Math.PI / g.sides;
  g.side = g.sw + g.gapS; g.apo = r3(g.side / (2 * Math.tan(half)));           // groove center line distance from the middle
  g.R = r3(g.side / (2 * Math.sin(half)) + 0.75);                                  // disc radius: past the polygon corners
  g.Rb = r3(Math.max(6, g.R * 0.7)); g.brg = 0.3125; g.bearing = g.R > 10 ? 12 : 9;
  g.finH = r3(g.sh - g.gd + 1); g.fin0 = 1.5; g.fin1 = r3(g.apo - g.gw / 2 - 1.25);
  g.W = r3(2 * g.R);
  g.y0 = r3(g.T + g.brg);                                                           // first tier disc bottom
  g.yD = i => r3(g.y0 + i * (g.T + g.finH));
  g.H = r3(g.yD(g.tiers) + g.T);
  return g;
}
MADE.samplecarousel = {
  name: 'Sample Carousel (spinning)', cat: 'Base', w: 22, h: 18, d: 22, elev: 36, folder: 'Shop Pieces',
  mp: { tiers: 3, sides: 8, per: 3, sw: 7, sh: 4, st: 0.125, gapS: 0.75, labels: 'brass', samples: 'on', turn: 0 },
  price: { base: 0, perFt: 0 },
  fields: [['tiers', 'Tiers', 'int'], ['sides', 'Styles per tier', 'int'], ['per', 'Samples per style (stacked in the groove)', 'int'],
    ['sw', 'Sample width', 'len'], ['sh', 'Sample height', 'len'], ['st', 'Sample thickness', 'len'], ['gapS', 'Space between styles', 'len'],
    ['labels', 'Style names on the disc edge', 'select', [['brass', 'Brass label holders'], ['carve', 'V-carved'], ['none', 'None']]],
    ['turn', 'Turned (degrees, for the picture)', 'int'], ['samples', 'Draw samples', 'select', [['on', 'Yes'], ['off', 'No']]]],
  build(c, mp, x) {
    const { part, fm, bom } = x, g = sampleCarouselGeo(mp, fm), { T, W, R, tiers, sides } = g, cx = W / 2, cz = W / 2;
    const disc = (r, y) => ({ x: cx - r, y, z: cz - r, dx: 2 * r, dy: T, dz: 2 * r });
    const P = (name, L0, W0, o, pos) => { const pt = part(name, fm, L0, W0, o); if (pos) pt[Array.isArray(pos) ? 'pos3' : 'pos'] = pos; pt.fin = true; return pt; };
    P('Base disc', 2 * g.Rb, 2 * g.Rb, { kind: 'topbot', ops: [{ type: 'profile', why: `${fmtLen(2 * g.Rb, 1)} circle, edge eased; ${g.bearing}" lazy susan bearing centered on top, 4 felt or rubber feet under` }] }, disc(g.Rb, 0)).cyl = 'y';
    x.show({ name: 'Lazy susan bearing', mat: fm.id, metal: '#9a9ea3', cyl: 'y', pos: { x: cx - g.bearing / 2, y: T, z: cz - g.bearing / 2, dx: g.bearing, dy: g.brg, dz: g.bearing } });
    bom[`${g.bearing}" lazy susan bearing (5/16" thick)`] = 1;
    const discs = []; for (let i = 0; i <= tiers; i++) discs.push(disc(R, g.yD(i)));
    P('Tier disc', 2 * R, 2 * R, { kind: 'topbot', qty: tiers, ops: [{ type: 'profile', why: `${fmtLen(2 * R, 1)} circle, edge eased` }, { type: 'groove', why: `${sides} straight grooves ${fmtLen(g.gw, 1)} × 1/4" deep, ${fmtLen(g.side - 0.25, 1)} long, centered ${fmtLen(g.apo, 1)} from the middle (one per style, a ${sides}-sided ring)` }, { type: 'mortise', why: '4 through slots 2" × 3/4" for the fin tabs (the 3/8" tabs of the fins above and below meet in the middle); bearing screw holes on the bottom one' }, ...(mp.labels === 'carve' ? [{ type: 'vcarve', why: 'style names V-carved on the edge in front of each groove' }] : [])] }, discs.slice(0, tiers)).cyl = 'y';
    P('Top disc', 2 * R, 2 * R, { kind: 'topbot', ops: [{ type: 'profile', why: `${fmtLen(2 * R, 1)} circle, edge eased` }, { type: 'mortise', why: '4 blind slots 3/8" deep underneath for the fin tabs' }] }, discs[tiers]).cyl = 'y';
    // Fins: 4 per tier, radial at 0/90/180/270 degrees, between the discs.
    const fins = [], f0 = g.fin0, f1 = g.fin1, fl = r3(f1 - f0);
    for (let i = 0; i < tiers; i++) {
      const y = r3(g.yD(i) + T);
      fins.push({ x: cx + f0, y, z: cz - T / 2, dx: fl, dy: g.finH, dz: T }, { x: cx - f1, y, z: cz - T / 2, dx: fl, dy: g.finH, dz: T },
        { x: cx - T / 2, y, z: cz + f0, dx: T, dy: g.finH, dz: fl }, { x: cx - T / 2, y, z: cz - f1, dx: T, dy: g.finH, dz: fl });
    }
    P('Fin', fl, r3(g.finH + 0.75), { kind: 'divider', qty: fins.length, ops: [{ type: 'profile', why: `${fmtLen(g.finH, 1)} between the discs plus two 2" × 3/8" tabs, top and bottom edges, into the disc slots` }] }, fins);
    // Samples: three stacked in each groove, facing out; labels on the disc edge in front.
    const turn = (+mp.turn || 0) * Math.PI / 180, frames = [], labels = [];
    for (let i = 0; i < tiers; i++) for (let k = 0; k < sides; k++) {
      const a = turn + k * 2 * Math.PI / sides, ux = Math.sin(a), uz = Math.cos(a), si = i * sides + k, deg = r3(a * 180 / Math.PI);
      const box = (r, w, h, t, y) => ({ x: r3(cx + ux * r - w / 2), y, z: r3(cz + uz * r - t / 2), dx: w, dy: h, dz: t, ry: deg });
      if (mp.samples !== 'off') for (let s = 0; s < g.per; s++)
        x.show({ name: `Sample ${si + 1} (${sampleLook(si).name})`, mat: fm.id, smat: sampleLook(si), pos: box(g.apo + g.gw / 2 - (s + 0.5) * g.st - 0.02, g.sw, g.sh, g.st, r3(g.yD(i) + T - g.gd)) });
      if (mp.labels === 'brass') { frames.push(box(R + 0.015, 2, 0.55, 0.03, r3(g.yD(i) + 0.1))); labels.push(box(R + 0.035, 1.7, 0.36, 0.01, r3(g.yD(i) + 0.195))); }
    }
    if (frames.length) { x.show({ name: 'Label holder', mat: fm.id, metal: BRASS, pos3: frames }); x.show({ name: 'Name label', mat: fm.id, col: LABEL, pos3: labels }); bom['Brass label holder 2" × 5/8" (bend to the disc edge)'] = frames.length; }
    bom['7" × 4" samples it holds'] = tiers * sides * g.per;
    x.note(`${tiers} tiers × ${sides} styles × ${g.per}; ${fmtLen(W, 1)} across × ${fmtLen(g.H, 1)} tall, spins on a ${g.bearing}" bearing`);
  },
};
function sampleCarouselSync(c) {
  if (c.made !== 'samplecarousel') return;
  const g = sampleCarouselGeo(madeMp(c), mat(finishMat(c)));
  c.w = g.W; c.d = g.W; c.h = g.H;
}

/* ---------- Sample caddy (0.64.229, Ayden 2026-12-04: "i want something simple that i can make today") ----------
   An open box of 3/8" scrap veneer ply, through-dovetailed corners (or butt joints, glue and brads). The samples stand facing the front in
   saw kerfs cut straight across the bottom, side by side in rows, so the client flips through them front to back like a
   recipe box. The kerfs run the full width of the bottom (table saw or CNC), and the sides cover their ends.
   Coordinates: x across, y up, z from the back. */
// Ayden 2026-12-04: all pieces 3/8" thick; kerfs at most half the bottom deep.
function sampleCaddyGeo(mp, fm) {
  const n = k => Math.max(0, +mp[k] || 0), g = { rows: Math.max(1, mp.rows | 0), styles: Math.max(1, mp.styles | 0), per: Math.max(1, mp.per | 0) };
  Object.assign(g, { sw: n('sw') || 7, sh: n('sh') || 4, st: n('st') || 0.125, slot: n('slot') || 0.1875, pitch: n('pitch') || 0.5, gap: n('gap') || 0.75, wallH: n('wallH') || 3.25 });
  g.T = n('thick') || 0.375; g.kd = r3(Math.min(0.25, g.T / 2)); g.play = 0.25; g.edge = 1;
  g.Wi = r3(g.rows * (g.sw + g.play) + g.play);                                   // inside, across
  g.span = r3((g.per - 1) * g.pitch + g.slot);                                      // one style's kerfs
  g.Li = r3(2 * g.edge + g.styles * g.span + (g.styles - 1) * g.gap);               // inside, front to back
  g.W = r3(g.Wi + 2 * g.T); g.D = r3(g.Li + 2 * g.T); g.H = g.wallH;
  g.kz = (s, k) => r3(g.T + g.edge + s * (g.span + g.gap) + k * g.pitch);          // back edge of kerf k of style s (from the back)
  return g;
}
MADE.samplecaddy = {
  name: 'Sample Caddy (simple)', cat: 'Base', w: 15.5, h: 3.25, d: 21.375, elev: 36, folder: 'Shop Pieces',
  mp: { rows: 2, styles: 10, per: 3, sw: 7, sh: 4, st: 0.125, slot: 0.1875, pitch: 0.5, gap: 0.75, wallH: 3.25, thick: 0.375, joint: 'dovetail', hand: 'on', samples: 'on' },
  price: { base: 0, perFt: 0 },
  fields: [['rows', 'Samples side by side', 'int'], ['styles', 'Styles front to back', 'int'], ['per', 'Samples per style (one per kerf)', 'int'],
    ['sw', 'Sample width', 'len'], ['sh', 'Sample height', 'len'], ['st', 'Sample thickness', 'len'], ['slot', 'Kerf width', 'len'], ['pitch', 'Kerf spacing', 'len'],
    ['gap', 'Space between styles', 'len'], ['wallH', 'Wall height', 'len'], ['thick', 'Stock thickness', 'len'], ['joint', 'Corners', 'select', [['dovetail', 'Through dovetails'], ['butt', 'Butt joints (glue and brads)']]], ['hand', 'Hand holes in the front and back', 'select', [['on', 'Yes'], ['off', 'No']]],
    ['samples', 'Draw samples', 'select', [['on', 'Yes'], ['off', 'No']]]],
  build(c, mp, x) {
    const { part, fm, bom } = x, g = sampleCaddyGeo(mp, fm), { T, W, D, Wi, Li, H } = g;
    const P = (name, L0, W0, o, pos) => { const pt = part(name, fm, L0, W0, o); if (pos) pt[Array.isArray(pos) ? 'pos3' : 'pos'] = pos; pt.fin = true; pt.T = T; return pt; };
    const kerfs = g.styles * g.per;
    P('Bottom', Wi, Li, { kind: 'topbot', ops: [{ type: 'kerf', why: `${kerfs} kerfs ${fmtLen(g.slot, 1)} wide × ${fmtLen(g.kd, 1)} deep, straight across the full width: ${g.styles} groups of ${g.per} at ${fmtLen(g.pitch, 1)} centers, ${fmtLen(g.gap, 1)} between groups, first kerf ${fmtLen(g.edge, 1)} from the back edge` }] },
      { x: T, y: 0, z: T, dx: Wi, dy: T, dz: Li });
    const dv = mp.joint !== 'butt' ? dovetailLayout(H) : null;
    P('Side', D, H, { kind: 'end', qty: 2, ops: [dv ? { type: 'dovetail', why: `through dovetails both ends: ${dv.n} tails, ${fmtLen(T, 1)} long (tails on the sides); glue and brad the bottom in` } : { type: 'note', why: 'full length; glue and brad into the bottom and the front and back' }] },
      [{ x: 0, y: 0, z: 0, dx: T, dy: H, dz: D }, { x: W - T, y: 0, z: 0, dx: T, dy: H, dz: D }]);
    const hw = 4, hh = 1.125, hole = mp.hand !== 'off' ? { x: r3((Wi - hw) / 2), y: r3(H - hh - 0.75), w: hw, h: hh } : null;
    const fb = z => Object.assign({ x: T, y: 0, z, dx: Wi, dy: H, dz: T }, hole ? { hole } : {});
    P('Front and back', dv ? W : Wi, H, { kind: 'back', qty: 2, ops: dv || hole ? [...(dv ? [{ type: 'dovetail', why: 'through dovetail pins both ends, half pins top and bottom (pins on the front and back)' }] : []), ...(hole ? [{ type: 'pocket', why: `hand hole ${hw}" × ${fmtLen(hh, 1)}, round ends, 3/4" down from the top (CNC, or two holes and a jigsaw)` }] : [])] : [] }, [fb(0), fb(D - T)]);
    if (dv) {
      // End grain at each corner: tails on the front and back faces, pins (narrow at the corner) on the sides.
      const tailR = [], pinP = [], eps = 0.004, sp = T / 6;
      [0, D].forEach(zf => [[0, T], [W - T, W]].forEach(([xa, xb]) => dv.tails.forEach(([a, b]) => tailR.push({ face: 'z', at: zf ? zf + eps : -eps, pts: [[xa, a], [xb, a], [xb, b], [xa, b]] }))));
      [0, W].forEach(xf => [[0, 1], [D, -1]].forEach(([ze, dir]) => dv.pins.forEach(([a, b, lo, hi]) => {
        const zi = ze + dir * T;
        pinP.push({ face: 'x', at: xf ? xf + eps : -eps, pts: [[ze, a], [ze, b], [zi, Math.min(H, b + (hi ? sp : 0))], [zi, Math.max(0, a - (lo ? sp : 0))]] });
      })));
      x.show({ name: 'Dovetail end grain', mat: fm.id, dim: 0.6, polys: [...tailR, ...pinP] });
    }
    // Kerf lines drawn on the bottom, and the samples standing in them facing the front.
    const lines = [];
    for (let s = 0; s < g.styles; s++) for (let k = 0; k < g.per; k++) {
      const z = g.kz(s, k); lines.push({ x: T, y: T, z, dx: Wi, dy: 0.01, dz: g.slot });
      if (mp.samples !== 'off') for (let r = 0; r < g.rows; r++) {
        const si = s * g.rows + r;
        x.show({ name: `Sample ${si + 1} (${sampleLook(si).name})`, mat: fm.id, smat: sampleLook(si), pos: { x: r3(T + g.play + r * (g.sw + g.play)), y: r3(T - g.kd), z: r3(z + (g.slot - g.st) / 2), dx: g.sw, dy: g.sh, dz: g.st } });
      }
    }
    x.show({ name: 'Kerf', mat: fm.id, col: '#2a2018', pos3: lines });
    bom['7" × 4" samples it holds'] = g.rows * g.styles * g.per;
    x.note(`${g.styles * g.rows} styles × ${g.per} (${g.rows} side by side, ${g.styles} front to back); ${fmtLen(W, 1)} wide × ${fmtLen(D, 1)} deep × ${fmtLen(H, 1)} tall`);
  },
};
function sampleCaddySync(c) {
  if (c.made !== 'samplecaddy') return;
  const g = sampleCaddyGeo(madeMp(c), mat(finishMat(c)));
  c.w = g.W; c.d = g.D; c.h = g.H;
}
