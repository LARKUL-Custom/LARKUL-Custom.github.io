/* ---------- Office showpieces: Octopus Mantel and Tentacle Floating Shelf (0.64.439, Ayden 2026-12-15) ----------
   Ayden: "I want these made inside the cabinet designer using our real models and if we need the models still let me know".
   Two LARKUL office pieces that follow the office pantry (Design 2): forest green and cream painted 3/4" MDF cut on the CNC
   with the straight bit and the V-bit only (flutes, chamfers and waves are V-bit cuts, side parts sit in 1/4" dadoes or
   rabbets so the boxes square themselves), and gilded 3D-printed pieces glued on after the lacquer.

   Each is a shop-made piece (MADE in madeprod.js): its parts are cut parts with their CNC cuts, so they nest, cut and go on
   the cut list like everything else. What is printed or bought is drawn but not cut:
   - Printed parts are built from math the way the pantry pieces were (brief section 4): the medallion is the real LARKUL
     logo (js/larkul-logo.js, traced from build/logo-source.png, scaled only) raised on the medallion's oval at the sizes of
     larkul-logo-medallion.stl; tentacles are smooth tapered tubes (no suckers) that curl at the tip; shells are ribbed fans;
     the bolection frame is the pantry side-frame profile run round a rectangle; the rope is a twist of beads. One shape
     (printSpec) draws the 3D, the elevation and the print size, so they agree. A model packed by tools/printed-models.py
     (models/printed/<file>.cdb) replaces the math shape when there is one.
   - Bought parts (the shelf bracket) go on the hardware list at the price typed on the piece.
   Price (priceParts): each part's material by the square inch (with the sheet's waste), paint on the faces that show,
   printed parts at the price typed per print, bought parts at their price. Shop time is not in it.
   Coordinates as every made piece: x across from the left end, y up from the bottom, z out from the wall (back at 0). */
'use strict';

// The prints these pieces use. file = the model packed into models/printed/<file>.cdb; size [w, h, d] in inches as it is
// glued on. 'pcs' = how many pieces it prints in on the 10 x 10 x 10 printer.
const PRINTED = {
  // Ayden 2026-12-15: the octopus is its own print, apart from the ring round it, and the ring is just a ring (no base).
  ring: { name: 'LARKUL medallion ring', file: 'larkul-medallion-ring', note: '120 x 124 mm oval ring, 5 mm wide, 5 mm tall, open middle' },
  logo: { name: 'LARKUL octopus logo', file: 'larkul-octopus', note: 'the logo alone, 82 mm wide, 5.5 mm tall, glued inside the ring' },
  tentacle: { name: 'Frieze tentacle (smooth, no suckers)', file: 'frieze-tentacle', note: 'one per side; the right one is the left mirrored' },
  shell: { name: 'Capital shell', file: 'capital-shell', note: 'matches the pantry pilaster shells' },
  frame: { name: 'Bolection frame', file: 'bolection-frame', profile: true, note: 'pantry side frame profile, 1-1/4" wide x 1/2" tall, corners built in' },
  rope: { name: 'Rope trim', file: 'rope-trim', note: 'matches the pantry rope' },
  octopus: { name: 'Shelf octopus (body + 4 tentacles)', file: 'shelf-octopus', note: 'two tentacles along the fascia, two wrapping under the front edge' },
};
const PRINT_MAX = 9.5;   // longest piece the 10" printer takes, less a little
const GILD = { gold: ['Gilded (gold leaf)', '#cfa94a'], silver: ['Silver', '#c9cdd1'], cream: ['Painted cream', '#E9DCC2'], green: ['Painted green', '#132a1c'] };
const SHOW_GREEN = '#132a1c', SHOW_CREAM = '#E9DCC2';
// larkul-logo-medallion.stl: 120 x 124 mm oval, 3 mm base, 5 mm raised rim, logo 82 mm wide raised 5.5 mm.
const MED = { w: 120 / 25.4, h: 124 / 25.4, base: 3 / 25.4, rim: 5 / 25.4, rimW: 5 / 25.4, logoW: 82 / 25.4, logoUp: 5.5 / 25.4 };

// A painted look for a part: the color picked on the piece, on paint-grade MDF.
const showPaints = {};
function showPaint(hex) { const k = String(hex || SHOW_GREEN).toLowerCase(); return showPaints[k] || (showPaints[k] = { id: 'paint-' + k.slice(1), name: 'Paint ' + k, color: k, kind: 'sheet', texture: null, procedural: null, texScale: 24 }); }
// Paint-grade MDF from the library for the piece (mp.mat), else the Finish material; 1/4" stock for the step spacers.
const showMat = (mp, fm) => mat(mp.mat) || (S.materials || []).find(m => m.id === 'm-mdf') || fm;
const showThin = fm => (S.materials || []).find(m => m.id === 'm-bot') || (S.materials || []).find(m => (m.kind || 'sheet') === 'sheet' && Math.abs((+m.thick || 0) - 0.25) < 0.02) || fm;

/* ---------- CNC cuts (all in the part's own frame: x along its length L, y across its width W) ---------- */
const V_BIT = '90° V-bit';
// A straight V-bit groove (a flute): 90° bit, so it is twice as wide as it is deep.
const vGroove = (x1, y1, x2, y2, depth, face, why) => ({ type: 'groove', x1: r3(x1), y1: r3(y1), x2: r3(x2), y2: r3(y2), width: r3(2 * depth), depth: r3(depth), face, tool: V_BIT, why });
// A V-bit run along a line of points (waves, chamfers): the bit is centered on the line; on an edge it cuts a 45° chamfer as
// wide as it is deep.
const vPath = (pts, depth, face, why) => ({ type: 'path', pts: pts.map(([x, y]) => ({ x: r3(x), y: r3(y) })), closed: false, side: 'center', depth: r3(depth), tool: typeof CNC_TOOLS !== 'undefined' ? CNC_TOOLS.vbit : '90SHARP', engrave: true, face, why });
// A dado or rabbet for a 3/4" part (a groove with the straight bit). At an edge it is a rabbet.
const dado = (x1, y1, x2, y2, t, depth, face, why) => ({ type: 'groove', x1: r3(x1), y1: r3(y1), x2: r3(x2), y2: r3(y2), width: r3(t), depth: r3(depth), face, tool: 'flat bit', why });
// A shallow cleared pocket (a closed outline cleared in passes).
const shPocket = (pts, depth, face, why) => ({ type: 'path', pts: pts.map(([x, y]) => ({ x: r3(x), y: r3(y) })), closed: true, pocket: true, depth: r3(depth), face, why });
const circlePts = (cx, cy, r, n = 32) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(2 * Math.PI * i / n), cy + r * Math.sin(2 * Math.PI * i / n)]);
const ovalPts = (cx, cy, rx, ry, n = 24) => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos(2 * Math.PI * i / n), cy + ry * Math.sin(2 * Math.PI * i / n)]);
// A chamfer along the front edge (y = W) and, with ends, both ends of a board.
const chamferRun = (L, W, ends) => ends ? [[0, 0], [0, W], [L, W], [L, 0]] : [[0, W], [L, W]];

/* ---------- Printed and bought parts ---------- */
// Adds one printed part to the piece: drawn (x.show) and listed (x.bom); pieces = how many prints it takes.
function showPrint(x, key, pos, o = {}) {
  const P = PRINTED[key], pcs = Math.max(1, o.pcs || 1), gild = o.gild || 'gold';
  x.show({ name: P.name, print: key, model: 'printed:' + P.file, gild, pos, mirror: !!o.mirror, profile: o.profile || null, spec: o.spec || null, field: o.field || null });
  const k = `Printed (PLA, ${GILD[gild] ? GILD[gild][0].toLowerCase() : gild}): ${P.name}${pcs > 1 ? `, ${pcs} pieces` : ''}`;
  x.bom[k] = (x.bom[k] || 0) + 1;
  (x.prints || (x.prints = [])).push({ key, pcs });
}
// How many prints a straight run takes on the printer.
const printPcs = len => Math.max(1, Math.ceil(len / PRINT_MAX - 1e-9));
// Printed models are looked up once (modelLoad 'printed:<file>' in models.js); none = drawn as "model needed".
const printReady = key => typeof modelReady === 'function' && modelReady(key);
const printMissing = key => { const g = typeof modelGeo !== 'undefined' && modelGeo[key]; return !!(g && g.missing); };
/* ---------- The Octopus Mantel ---------- */
// The overall box is the shelf: c.w its length, c.d its depth, c.h to its top. The body (legs + frieze) is c.w less the
// shelf's end overhang each side, legs mp.legD deep.
function mantelGeo(c, mp, T) {
  const n = k => Math.max(0, +mp[k] || 0);
  const g = { T, dado: n('dado') || 0.25, over: n('over'), legW: n('legW') || 8, legD: n('legD') || 6, fH: n('friezeH') || 8, sT: 2 * T };
  g.BW = r3(c.w - 2 * g.over); g.x0 = g.over; g.yS = r3(c.h - g.sT); g.yF = r3(g.yS - g.fH); g.legH = g.yF;
  g.legX = [g.x0, r3(g.x0 + g.BW - g.legW)];
  // Stepped plinth (bottom up) and capital (top down): each layer a 3-piece wrap round the leg, 1/4" further out each side
  // than the one above it (plinth) or below it (capital), on 1/4" spacers so the steps show front and sides.
  g.plinth = [n('plinth1') || 6, n('plinth2') || 1, n('plinth3') || 1];
  g.capital = [n('cap1') || 3, n('cap2') || 1, n('cap3') || 1];
  g.step = 0.25;
  g.plinthH = g.plinth.reduce((a, b) => a + b, 0); g.capH = g.capital.reduce((a, b) => a + b, 0);
  return g;
}
MADE.octomantel = {
  name: 'Octopus Mantel', cat: 'Tall', w: 64, h: 52, d: 9, elev: 0, folder: 'Office Showpieces', priceParts: true,
  mp: { mat: 'm-mdf', body: SHOW_GREEN, trim: SHOW_CREAM, over: 2, legW: 8, legD: 6, friezeH: 8, dado: 0.25, flutes: 5, fluteStop: 3, fluteD: 0.1875, chamfer: 0.25,
    plinth1: 6, plinth2: 1, plinth3: 1, cap1: 3, cap2: 1, cap3: 1, tentL: 11.25, frameW: 0, frameH: 0, gild: 'gold', rope: 'off', insert: 0, insertH: 0, printEach: 0 },
  price: { base: 0, perFt: 0 },
  fields: [
    ['mat', 'Board (3/4" paint grade)', 'select', () => S.materials.filter(m => (m.kind || 'sheet') === 'sheet').map(m => [m.id, m.name])],
    ['body', 'Body color (legs)', 'color'], ['trim', 'Trim color (frieze, shelf, plinths, capitals, brackets)', 'color'],
    ['over', 'Shelf past the body at each end', 'len'], ['legW', 'Leg width', 'len'], ['legD', 'Leg depth (from the wall)', 'len'], ['friezeH', 'Frieze height', 'len'],
    ['flutes', 'Flutes per leg (V-bit)', 'int'], ['fluteStop', 'Flutes stop short of the plinth and capital by', 'len'], ['fluteD', 'Flute depth', 'len'],
    ['chamfer', 'Shelf chamfer (V-bit)', 'len'], ['tentL', 'Tentacle reach (each side of the medallion)', 'len'],
    ['frameW', 'Frieze frame width (outside, 0 = fit the frieze)', 'len'], ['frameH', 'Frieze frame height (outside, 0 = fit the frieze)', 'len'],
    ['gild', 'Printed parts', 'select', [['gold', 'Gilded (gold leaf)'], ['silver', 'Silver'], ['cream', 'Painted cream']]],
    ['rope', 'Rope under the shelf front', 'select', [['off', 'No'], ['on', 'Yes (silver)']]],
    ['insert', 'Fireplace insert opening width (0 = decorative only)', 'len'], ['insertH', 'Fireplace insert opening height', 'len'],
    ['printEach', 'Price per printed piece (PLA + gilding)', 'num'],
  ],
  build(c, mp, x) {
    const { warn } = x, M = showMat(mp, x.fm), T = M.thick || 0.75, sp = showThin(x.fm), g = mantelGeo(c, mp, T), body = mp.body || SHOW_GREEN, trim = mp.trim || SHOW_CREAM;
    const P = (name, m, L, W, o, pos, paint) => { const pt = x.part(name, m, L, W, o); pt[Array.isArray(pos) ? 'pos3' : 'pos'] = pos; pt.fin = true; pt.paint = paint; return pt; };
    if (g.BW < 2 * g.legW + 6) { warn.push(`The body is ${fmtLen(g.BW, 1)} wide: too narrow for two ${fmtLen(g.legW, 1)} legs.`); return; }
    const { dado: dd, legW, legD, legH, legX, yS, yF, fH, BW, x0 } = g;
    // ---- Legs: a fluted front with the two sides in rabbets on its back (3-sided box, open to the wall).
    const n = Math.max(0, mp.flutes | 0), stop = +mp.fluteStop || 0, fd = +mp.fluteD || 0.1875;
    const fx1 = r3(g.plinthH + stop), fx2 = r3(legH - g.capH - stop);
    const flutes = [];
    if (n && fx2 - fx1 > 2) for (let i = 1; i <= n; i++) { const y = legW * i / (n + 1); flutes.push(vGroove(fx1, y, fx2, y, fd, 'front', 'flute')); }
    else if (n) warn.push('The legs are too short for flutes between the plinth and the capital.');
    const legOps = [...flutes, dado(0, T / 2, legH, T / 2, T, dd, 'back', 'rabbet for the leg side'), dado(0, legW - T / 2, legH, legW - T / 2, T, dd, 'back', 'rabbet for the leg side')];
    const front = P('Leg front', M, legH, legW, { kind: 'applied', qty: 2, ops: legOps }, legX.map(lx => ({ x: lx, y: 0, z: legD - T, dx: legW, dy: legH, dz: T })), body);
    front.grooves3 = legX.map(lx => flutes.map(o => ({ a: [lx + o.y1, o.x1, legD], b: [lx + o.y1, o.x2, legD], w: o.width }))).flat();
    const sideW = r3(legD - T + dd);
    P('Leg side', M, legH, sideW, { kind: 'end', qty: 4 }, legX.flatMap(lx => [{ x: lx, y: 0, z: 0, dx: T, dy: legH, dz: sideW }, { x: lx + legW - T, y: 0, z: 0, dx: T, dy: legH, dz: sideW }]), body);
    if (fx2 - fx1 > 2) x.note(`${n} V-bit flutes per leg, ${fmtLen(fx1, 1)} to ${fmtLen(fx2, 1)} up`);
    // ---- Plinths (bottom up) and capitals (top down): wraps getting smaller toward the leg's middle.
    const wraps = (hs, fromTop, label) => {
      let y = fromTop ? legH : 0; const L = hs.length;
      hs.forEach((h, i) => {
        const k = L - 1 - i, out = k * g.step, Wr = r3(legW + 2 * T + 2 * out), y0 = fromTop ? y - h : y;
        const fronts = [], sides = [], spF = [], spS = [];
        legX.forEach(lx => {
          fronts.push({ x: lx - T - out, y: y0, z: legD + out, dx: Wr, dy: h, dz: T });
          sides.push({ x: lx - T - out, y: y0, z: 0, dx: T, dy: h, dz: r3(legD + out + T) }, { x: lx + legW + out, y: y0, z: 0, dx: T, dy: h, dz: r3(legD + out + T) });
          // k layers of 1/4" behind the front and beside each side fill the step out from the leg.
          for (let j = 0; j < k; j++) {
            spF.push({ x: lx - out, y: y0, z: r3(legD + j * g.step), dx: r3(legW + 2 * out), dy: h, dz: g.step });
            spS.push({ x: r3(lx - (j + 1) * g.step), y: y0, z: 0, dx: g.step, dy: h, dz: legD }, { x: r3(lx + legW + j * g.step), y: y0, z: 0, dx: g.step, dy: h, dz: legD });
          }
        });
        // A V-bit chamfer on the edge that faces the leg's middle (the plinth's top, the capital's bottom): the molded look.
        const ce = fromTop ? 0 : h, ch = Math.min(0.125, h / 4), sL = r3(legD + out + T);
        P(`${label} ${i + 1} front`, M, Wr, h, { kind: 'applied', qty: 2, ops: [vPath([[0, ce], [Wr, ce]], ch, 'front', 'chamfer')] }, fronts, trim);
        P(`${label} ${i + 1} side`, M, sL, h, { kind: 'applied', qty: 4, ops: [vPath([[0, ce], [sL, ce]], ch, 'front', 'chamfer')] }, sides, trim);
        if (k) {
          P(`${label} ${i + 1} spacer, front`, sp, r3(legW + 2 * out), h, { kind: 'filler', qty: 2 * k }, spF, trim).fin = false;
          P(`${label} ${i + 1} spacer, side`, sp, legD, h, { kind: 'filler', qty: 4 * k }, spS, trim).fin = false;
        }
        y = fromTop ? y - h : y + h;
      });
    };
    wraps(g.plinth, false, 'Plinth');
    wraps(g.capital, true, 'Capital');
    // ---- Frieze box: front with rabbets on its back for the ends, the soffit (between the leg tops) and the top nailer.
    const fD = legD, fW = BW, endW = r3(fD - T + dd);
    const fOps = [dado(T / 2, 0, T / 2, fH, T, dd, 'back', 'rabbet for the frieze end'), dado(fW - T / 2, 0, fW - T / 2, fH, T, dd, 'back', 'rabbet for the frieze end'),
      dado(legW, fH - T / 2, fW - legW, fH - T / 2, T, dd, 'back', 'rabbet for the soffit'), dado(T, T / 2, fW - T, T / 2, T, dd, 'back', 'rabbet for the top nailer')];
    P('Frieze front', M, fW, fH, { kind: 'applied', ops: fOps }, { x: x0, y: yF, z: fD - T, dx: fW, dy: fH, dz: T }, trim);
    P('Frieze end', M, fH, endW, { kind: 'end', qty: 2 }, [{ x: x0, y: yF, z: 0, dx: T, dy: fH, dz: endW }, { x: x0 + fW - T, y: yF, z: 0, dx: T, dy: fH, dz: endW }], trim);
    P('Frieze soffit', M, r3(fW - 2 * legW), endW, { kind: 'topbot' }, { x: x0 + legW, y: yF, z: 0, dx: r3(fW - 2 * legW), dy: T, dz: endW }, trim);
    P('Frieze top nailer', M, r3(fW - 2 * T), endW, { kind: 'topbot' }, { x: x0 + T, y: yS - T, z: 0, dx: r3(fW - 2 * T), dy: T, dz: endW }, trim).fin = false;
    // ---- Hung on a French cleat pair across the frieze (the wall one screwed to the studs).
    const clL = r3(fW - 2 * T - 0.25), clY = r3(yS - T - 3.25);
    const cl = P('French cleat (on the mantel)', M, clL, 3, { kind: 'stretcher', ops: [{ type: 'note', why: '45° bevel on one long edge: table saw (the V-bit only reaches 1/4" deep)' }] }, { x: x0 + T + 0.125, y: clY, z: 0, dx: clL, dy: 3, dz: T }, trim); cl.fin = false;
    const cw = x.part('French cleat (on the wall)', M, clL, 3, { kind: 'stretcher', ops: [{ type: 'note', why: '45° bevel on one long edge: table saw; screw to the studs' }] }); cw.fin = false;
    // ---- Shelf: two layers glued (1-1/2"), V-bit chamfer on the front and ends, the top layer's top edge and the bottom layer's bottom edge.
    const ch = Math.max(0, +mp.chamfer || 0), run = chamferRun(c.w, c.d, true);
    P('Shelf, top layer', M, c.w, c.d, { kind: 'topbot', ops: ch ? [vPath(run, ch, 'top', 'chamfer front and ends')] : [] }, { x: 0, y: yS + T, z: 0, dx: c.w, dy: T, dz: c.d }, trim);
    P('Shelf, bottom layer', M, c.w, c.d, { kind: 'topbot', ops: ch ? [vPath(run, ch, 'bottom', 'chamfer front and ends')] : [] }, { x: 0, y: yS, z: 0, dx: c.w, dy: T, dz: c.d }, trim);
    if (c.w > (M.sheetL || 97) - 1) warn.push(`The shelf (${fmtLen(c.w, 1)}) is longer than a ${fmtLen(M.sheetL || 97, 1)} sheet.`);
    // ---- Scroll brackets under the shelf ends, against the frieze ends: one profile cut twice and glued (1-1/2").
    const bH = 7, bD = 5, bz = r3(c.d - 0.25 - bD), prof = scrollPts(bD, bH);
    if (g.over >= 2 * T) {
      const outline = prof.map(([u, v]) => ({ x: r3(v), y: r3(u) }));
      const br = x.part('Scroll bracket layer', M, bH, bD, { kind: 'applied', qty: 4 }); br.outline = outline; br.fin = true; br.paint = trim;
      br.ext3 = [x0 - 2 * T, x0 - T, x0 + fW, x0 + fW + T].map(bx => ({ x: bx, thick: T, pts: prof.map(([u, v]) => [bz + u, yS - bH + v]) }));
    } else warn.push(`The shelf only passes the body by ${fmtLen(g.over, 1)}: no room for the 1-1/2" scroll brackets.`);
    // ---- Fireplace insert: the opening between the legs and under the frieze.
    const iw = +mp.insert || 0, ih = +mp.insertH || 0;
    if (iw > 0) { const ow = BW - 2 * legW, oh = yF; if (iw > ow - 1 || ih > oh - 1) warn.push(`The insert (${fmtLen(iw, 1)} × ${fmtLen(ih, 1)}) needs more than the ${fmtLen(ow, 1)} × ${fmtLen(oh, 1)} opening.`); else x.note(`opening ${fmtLen(ow, 1)} × ${fmtLen(oh, 1)} around a ${fmtLen(iw, 1)} × ${fmtLen(ih, 1)} insert`); }
    // ---- Printed and gilded: the frame round the frieze, the medallion in its middle with two smooth tentacles curling out
    // each side (the pantry frieze 1-1/2x as long), a shell on each capital, the rope under the shelf front.
    const gild = mp.gild || 'gold', fz = fD, cy = yF + fH / 2, cxm = x0 + fW / 2, tl = Math.max(0, +mp.tentL || 0);
    const frW = Math.min(+mp.frameW || fW - 1, fW - 0.5), frH = Math.min(+mp.frameH || fH - 0.4, fH - 0.2), frIn = BOLECTION[BOLECTION.length - 1][0];
    if (frW > 0 && frH > 0) {
      showPrint(x, 'frame', { x: cxm - frW / 2, y: cy - frH / 2, z: fz, dx: frW, dy: frH, dz: 0.5 }, { gild, pcs: 4 + 2 * printPcs(Math.max(0, frW - 2 * 4)) + 2 * printPcs(Math.max(0, frH - 2 * 4)) - 4, profile: BOLECTION });
      if (frH - 2 * frIn < MED.h + 0.1) warn.push(`The medallion (${fmtLen(MED.h, 1)} tall) does not fit inside a ${fmtLen(frH, 1)} frame.`);
    }
    showPrint(x, 'ring', { x: cxm - MED.w / 2, y: cy - MED.h / 2, z: fz, dx: MED.w, dy: MED.h, dz: MED.rim }, { gild, spec: { medallion: { cx: cxm, cy, z: fz, part: 'ring' } } });
    showPrint(x, 'logo', medLogoBox(cxm, cy, fz), { gild, spec: { medallion: { cx: cxm, cy, z: fz, part: 'logo' } } });
    if (tl > 0) [-1, 1].forEach(s => {
      const tubes = friezeTentacles(cxm + s * (MED.w / 2 + 0.05), cy, fz, s, tl, (frH > 0 ? frH / 2 - frIn : fH / 2) - 0.1);
      const bb = specBox({ tubes });
      showPrint(x, 'tentacle', bb, { gild, mirror: s > 0, pcs: printPcs(bb.dx), spec: { tubes } });
    });
    const capTopH = g.capital[0], capOut = (g.capital.length - 1) * g.step, capZ = r3(legD + capOut + T), shR = Math.min(1.5, (capTopH - 0.5) / 1.1);
    legX.forEach(lx => { const sp = { shells: [{ c: [lx + legW / 2, legH - capTopH + 0.3, capZ], R: shR }] }; showPrint(x, 'shell', specBox(sp), { gild, spec: sp }); });
    if (mp.rope === 'on') { const sp = { rope: { x0: 0.25, x1: c.w - 0.25, y: yS - 0.3, z: c.d - 0.35, r: 0.3 } }; showPrint(x, 'rope', specBox(sp), { gild: 'silver', pcs: printPcs(c.w), spec: sp }); }
  },
};
// The bolection profile of the pantry side frames (Design 2): [in from the frame's outer edge, up off the face], inches.
const BOLECTION = [[0, 0], [0, 0.2], [0.2, 0.4], [0.45, 0.5], [0.75, 0.42], [0.95, 0.25], [1.1, 0.1], [1.2, 0]];
// The scroll bracket's outline: u = depth out from its back (0..D), v = up (0..H). Square to the shelf on top and to the
// frieze end at the back, an S curve down the front ending in a small curl.
function scrollPts(D, H) {
  const pts = [[0, H], [D, H], [D, H - 0.75]];
  const bz = (p0, p1, p2, p3, t) => { const s = 1 - t; return [s * s * s * p0[0] + 3 * s * s * t * p1[0] + 3 * s * t * t * p2[0] + t * t * t * p3[0], s * s * s * p0[1] + 3 * s * s * t * p1[1] + 3 * s * t * t * p2[1] + t * t * t * p3[1]]; };
  const a = [D, H - 0.75], e = [D * 0.32, H * 0.16];
  for (let i = 1; i <= 16; i++) pts.push(bz(a, [D, H * 0.42], [D * 0.3, H * 0.6], e, i / 16));
  const r = D * 0.12, cx = e[0] - r, cyy = e[1];
  for (let i = 1; i <= 10; i++) { const t = -Math.PI * i / 10; pts.push([cx + r * Math.cos(t), cyy + r * Math.sin(t)]); }
  pts.push([0, cyy]);
  return pts.map(([u, v]) => [r3(u), r3(v)]);
}

/* ---------- Printed shapes (inches, the piece's own coordinates) ----------
   A spec is what a print looks like: tubes (tapered tentacles, thick end first), blobs (ellipsoids: the octopus head and
   eyes), shells (ribbed fans standing up from c), a rope, a medallion. printSpec3 builds it in 3D, printSpecSVG draws its
   front, specBox gives the size it prints at. */
// The pantry frieze tentacle (Design 2), stretched to reach `reach` out from the medallion's edge at (x0, cy) and kept
// within `half` above and below cy: a smooth main tentacle that rises and curls at its tip, and a smaller one under it.
function friezeTentacles(x0, cy, z, s, reach, half) {
  const kx = reach / 7.5, ky = Math.min(kx, half / 2.25), main = [], low = [];
  for (let i = 0; i <= 50; i++) {
    const t = i / 50, curl = Math.max(0, (t - 0.65) / 0.35); let px = t * 7.5, py = -0.6 * Math.sin(t * Math.PI);
    if (curl > 0) { const cx = 0.65 * 7.5, R = 1.2 * (1 - curl * 0.5), an = curl * Math.PI * 1.6; px = cx + R * Math.sin(an) + (t * 7.5 - cx) * 0.15; py = 0.9 - R * Math.cos(an); }
    main.push([x0 + s * px * kx, cy + py * ky, z]);
    low.push([x0 + s * (px * kx * 0.8 + 0.3), cy - py * ky * 0.7 - 0.9 * ky, z]);
  }
  const r = Math.min(0.45, 0.3 * ky + 0.12);
  return [{ pts: main, r0: r, r1: 0.08 }, { pts: low, r0: r * 0.78, r1: 0.07 }];
}
// The octopus that holds the shelf: head on the fascia, off center; two tentacles run along the fascia and curl, two curl
// round the bottom front edge and back under the shelf, their tips in the 1/8" pockets in the bottom.
function shelfOctopus(ox, H, D) {
  const hy = H * 0.62, z = D, tubes = [];
  [-1, 1].forEach(s => {
    const along = [];
    for (let i = 0; i <= 40; i++) { const t = i / 40, curl = Math.max(0, (t - 0.7) / 0.3);
      let px = 0.8 + t * 4.6, py = hy - 1.25 - 0.35 * Math.sin(t * Math.PI);
      if (curl > 0) { const an = curl * Math.PI * 1.5, R = 0.55 * (1 - curl * 0.5); px = 0.8 + 0.7 * 4.6 + R * Math.sin(an) + (t - 0.7) * 4.6 * 0.15; py = hy - 1.25 - 0.35 * Math.sin(0.7 * Math.PI) + R * (1 - Math.cos(an)); }
      along.push([ox + s * px, py, z + 0.22]); }
    tubes.push({ pts: along, r0: 0.3, r1: 0.07 });
    const under = [[0.55, hy - 1.0, z + 0.45], [0.95, hy - 1.7, z + 0.42], [1.4, 0.15, z + 0.3], [1.75, -0.22, z + 0.05], [2.0, -0.24, z - 0.5], [2.25, -0.16, z - 1.25], [2.15, -0.12, z - 1.75]];
    tubes.push({ pts: under.map(([a, b, c]) => [ox + s * a, b, c]), r0: 0.3, r1: 0.08 });
  });
  return { tubes, blobs: [{ c: [ox, hy, z + 0.55], r: [1.05, 1.3, 0.6] }, { c: [ox - 0.4, hy - 0.3, z + 1.1], r: [0.14, 0.14, 0.09] }, { c: [ox + 0.4, hy - 0.3, z + 1.1], r: [0.14, 0.14, 0.09] }] };
}
// The box a spec prints in (x, y, z + size), for the parts list and the item's outline.
function specBox(sp) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], add = (v, r) => v.forEach((a, i) => { lo[i] = Math.min(lo[i], a - (r[i] ?? r)); hi[i] = Math.max(hi[i], a + (r[i] ?? r)); });
  (sp.tubes || []).forEach(t => t.pts.forEach(v => add(v, t.r0)));
  (sp.blobs || []).forEach(b => add(b.c, b.r));
  (sp.shells || []).forEach(h => { add([h.c[0], h.c[1] + h.R * 0.55, h.c[2] + h.R * 0.2], [h.R, h.R * 0.55, h.R * 0.2]); });
  if (sp.rope) { add([sp.rope.x0, sp.rope.y, sp.rope.z], sp.rope.r); add([sp.rope.x1, sp.rope.y, sp.rope.z], sp.rope.r); }
  if (sp.medallion) { const m = sp.medallion;
    if (m.part === 'logo') { const b = medLogoBox(m.cx, m.cy, m.z); add([b.x + b.dx / 2, b.y + b.dy / 2, b.z + b.dz / 2], [b.dx / 2, b.dy / 2, b.dz / 2]); }
    else add([m.cx, m.cy, m.z + MED.rim / 2], [MED.w / 2, MED.h / 2, MED.rim / 2]); }
  return { x: r3(lo[0]), y: r3(lo[1]), z: r3(lo[2]), dx: r3(hi[0] - lo[0]), dy: r3(hi[1] - lo[1]), dz: r3(hi[2] - lo[2]) };
}
// A smooth tapered tube along points (thick end first), ends closed with small caps.
function taperTube3(pts, r0, r1, radial = 12) {
  const curve = new THREE.CatmullRomCurve3(pts.map(v => new THREE.Vector3(...v))), n = Math.max(24, pts.length * 3), fr = curve.computeFrenetFrames(n, false), pos = [], idx = [];
  for (let i = 0; i <= n; i++) { const t = i / n, p = curve.getPointAt(t), r = r0 + (r1 - r0) * Math.pow(t, 0.9);
    for (let j = 0; j <= radial; j++) { const a = j / radial * Math.PI * 2, v = fr.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a)); pos.push(p.x + v.x * r, p.y + v.y * r, p.z + v.z * r); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  [[0, r0, -1], [n, r1, 1]].forEach(([i, r, sgn]) => { const p = curve.getPointAt(i / n), c = pos.length / 3; pos.push(p.x, p.y, p.z); const ring = i * (radial + 1);
    for (let j = 0; j < radial; j++) sgn < 0 ? idx.push(c, ring + j + 1, ring + j) : idx.push(c, ring + j, ring + j + 1); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// A ribbed shell fan (the pantry's shellGeo) standing up from its base, plus the knob at the hinge.
function shellGeo3(R) {
  const seg = 40, rad = 12, depth = R * 0.38, ribs = 13, pos = [], idx = [];
  for (let i = 0; i <= rad; i++) { const r = R * i / rad; for (let j = 0; j <= seg; j++) { const a = Math.PI * j / seg, rib = 0.7 + 0.3 * Math.pow(Math.abs(Math.cos(ribs * a / 2)), 0.6);
    pos.push(r * Math.cos(a), r * Math.sin(a) * 1.05, depth * Math.sqrt(Math.max(0, 1 - (r / R) ** 2)) * rib * (0.55 + 0.45 * (1 - r / R))); } }
  for (let i = 0; i < rad; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// The LARKUL logo as flat shapes, w wide, centered on 0,0.
let logoShapes = null;
function logoShapes3(w) {
  if (typeof LARKUL_LOGO === 'undefined') return [];
  if (!logoShapes) logoShapes = LARKUL_LOGO.shapes.map(sh => { const S = new THREE.Shape(sh.outer.map(([a, b]) => new THREE.Vector2(a - 0.5, b - LARKUL_LOGO.aspect / 2)));
    sh.holes.forEach(hl => S.holes.push(new THREE.Path(hl.map(([a, b]) => new THREE.Vector2(a - 0.5, b - LARKUL_LOGO.aspect / 2))))); return S; });
  return logoShapes;
}
const ovalShape = (rx, ry, n = 64) => new THREE.Shape(Array.from({ length: n }, (_, i) => new THREE.Vector2(rx * Math.cos(2 * Math.PI * i / n), ry * Math.sin(2 * Math.PI * i / n))));
// The logo's own box: 82 mm wide, as tall as the traced art, centred in the ring, standing logoUp off the frieze.
function medLogoBox(cx, cy, z) {
  const a = typeof LARKUL_LOGO !== 'undefined' ? LARKUL_LOGO.aspect : 1, w = MED.logoW, h = w * a;
  return { x: r3(cx - w / 2), y: r3(cy - h / 2), z, dx: r3(w), dy: r3(h), dz: r3(MED.logoUp) };
}
// The medallion's two prints: the gilded ring (open middle, the frieze shows through) and the octopus logo glued inside it.
const medGeo = {};
function medallion3(m, gold) {
  const grp = new THREE.Group();
  if (!medGeo.rim) {
    const ring = ovalShape(MED.w / 2, MED.h / 2); ring.holes.push(new THREE.Path(ovalShape(MED.w / 2 - MED.rimW, MED.h / 2 - MED.rimW).getPoints().reverse()));
    medGeo.rim = new THREE.ExtrudeGeometry(ring, { depth: MED.rim, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 8 });
    medGeo.logo = new THREE.ExtrudeGeometry(logoShapes3(), { depth: MED.logoUp, bevelEnabled: false, curveSegments: 4 });
    medGeo.logo.scale(MED.logoW, MED.logoW, 1);
  }
  (m.part === 'logo' ? [[medGeo.logo, gold]] : m.part === 'ring' ? [[medGeo.rim, gold]] : [[medGeo.rim, gold], [medGeo.logo, gold]]).forEach(([g, M]) => { const me = new THREE.Mesh(g, M); me.position.set(m.cx, m.cy, m.z); me.castShadow = me.receiveShadow = true; grp.add(me); });
  return grp;
}
function printSpec3(sp, M, field) {
  const grp = new THREE.Group(), mesh = g => { const me = new THREE.Mesh(g, M); me.castShadow = me.receiveShadow = true; grp.add(me); return me; };
  (sp.tubes || []).forEach(t => mesh(taperTube3(t.pts, t.r0, t.r1)));
  (sp.blobs || []).forEach(b => { const me = mesh(new THREE.SphereGeometry(1, 24, 16)); me.scale.set(...b.r); me.position.set(...b.c); });
  (sp.shells || []).forEach(h => { const me = mesh(shellGeo3(h.R)); me.position.set(...h.c); const k = mesh(new THREE.SphereGeometry(h.R * 0.2, 12, 8)); k.scale.set(1.3, 0.8, 0.6); k.position.set(...h.c); });
  if (sp.rope) { const { x0, x1, y, z, r } = sp.rope, g = new THREE.CapsuleGeometry(r * 0.9, r * 1.6, 4, 8); g.rotateZ(Math.PI / 4.2);
    const n = Math.max(1, Math.floor((x1 - x0) / (r * 1.5))), I = new THREE.InstancedMesh(g, M, n), m4 = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { m4.makeTranslation(x0 + r + i * (x1 - x0 - 2 * r) / Math.max(1, n - 1), y, z); I.setMatrixAt(i, m4); } I.castShadow = true; grp.add(I); }
  if (sp.medallion) grp.add(medallion3(sp.medallion, M));
  return grp;
}
// Elevation (front view): tentacles as round-capped strokes as thick as the tube, blobs as ellipses, shells as fans, the
// medallion as its oval, rim and logo.
function printSpecSVG(sp, ex, by, col, field) {
  const X = v => r3(ex + v), Y = v => r3(by - v), st = `stroke:#7a5f22;stroke-width:0.04`;
  let out = '';
  (sp.tubes || []).forEach(t => { const n = t.pts.length, seg = Math.max(1, Math.floor(n / 6));
    for (let i = 0; i < n - 1; i += seg) { const j = Math.min(n - 1, i + seg), w = t.r0 + (t.r1 - t.r0) * ((i + j) / 2 / (n - 1));
      out += `<polyline class="nss" style="fill:none;stroke:${col};stroke-width:${r3(2 * w)};stroke-linecap:round;stroke-linejoin:round" points="${t.pts.slice(i, j + 1).map(v => X(v[0]) + ',' + Y(v[1])).join(' ')}"/>`; } });
  (sp.blobs || []).forEach(b => out += `<ellipse class="nss" style="fill:${col};${st}" cx="${X(b.c[0])}" cy="${Y(b.c[1])}" rx="${r3(b.r[0])}" ry="${r3(b.r[1])}"/>`);
  (sp.shells || []).forEach(h => { let d = `M${X(h.c[0] - h.R)},${Y(h.c[1])}`; for (let j = 1; j <= 26; j++) { const a = Math.PI - Math.PI * j / 26, rr = h.R * (j % 2 ? 0.93 : 1); d += ` L${X(h.c[0] + rr * Math.cos(a))},${Y(h.c[1] + rr * Math.sin(a) * 1.05)}`; }
    out += `<path class="nss" style="fill:${col};${st}" d="${d} Z"/>`; });
  if (sp.rope) out += `<rect class="nss" style="fill:${col};${st}" x="${X(sp.rope.x0)}" y="${Y(sp.rope.y + sp.rope.r)}" width="${r3(sp.rope.x1 - sp.rope.x0)}" height="${r3(2 * sp.rope.r)}" rx="${r3(sp.rope.r)}"/>`;
  if (sp.medallion) { const m = sp.medallion;
    if (m.part !== 'logo') out += `<ellipse class="nss" style="fill:none;stroke:${col};stroke-width:${r3(MED.rimW)}" cx="${X(m.cx)}" cy="${Y(m.cy)}" rx="${r3(MED.w / 2 - MED.rimW / 2)}" ry="${r3(MED.h / 2 - MED.rimW / 2)}"/>`;
    if (m.part !== 'ring' && typeof LARKUL_LOGO !== 'undefined') { const L = MED.logoW, P = pts => 'M' + pts.map(([a, b]) => `${X(m.cx + (a - 0.5) * L)},${Y(m.cy + (b - LARKUL_LOGO.aspect / 2) * L)}`).join(' L') + ' Z';
      out += `<path class="nss" style="fill:${col};fill-rule:evenodd;stroke:none" d="${LARKUL_LOGO.shapes.map(sh => P(sh.outer) + sh.holes.map(P).join(' ')).join(' ')}"/>`; } }
  return out;
}

/* ---------- The Tentacle Floating Shelf ---------- */
MADE.tentshelf = {
  name: 'Tentacle Floating Shelf', cat: 'Wall', w: 42, h: 3.5, d: 10, elev: 48, folder: 'Office Showpieces', priceParts: true,
  mp: { mat: 'm-mdf', body: SHOW_GREEN, trim: SHOW_CREAM, dado: 0.25, rods: 3, studs: 16, rod: 0.375, rodL: 8, chamfer: 0.125, waves: 4, waveD: 0.125, octoAt: 0.68,
    gild: 'gold', bracket: 'Floating shelf bracket for 3-1/2" shelves, 3/8" rods (brand to confirm)', bracketPrice: 35, printEach: 0 },
  price: { base: 0, perFt: 0 },
  fields: [
    ['mat', 'Board (3/4" paint grade)', 'select', () => S.materials.filter(m => (m.kind || 'sheet') === 'sheet').map(m => [m.id, m.name])],
    ['body', 'Body color', 'color'], ['trim', 'Top color', 'color'],
    ['rods', 'Bracket rods', 'int'], ['studs', 'Rod spacing (studs)', 'len'], ['rod', 'Rod size', 'len'], ['rodL', 'Rod length', 'len'],
    ['chamfer', 'Top and bottom front chamfer (V-bit)', 'len'], ['waves', 'Wave grooves on the fascia (V-bit)', 'int'], ['waveD', 'Wave groove depth', 'len'],
    ['octoAt', 'Octopus center (part of the width from the left)', 'num'],
    ['gild', 'Octopus', 'select', [['gold', 'Gilded (gold leaf)'], ['silver', 'Silver'], ['cream', 'Painted cream']]],
    ['bracket', 'Bracket (bought)', 'text'], ['bracketPrice', 'Bracket price', 'num'], ['printEach', 'Price per printed piece (PLA + gilding)', 'num'],
  ],
  build(c, mp, x) {
    const { warn } = x, M = showMat(mp, x.fm), T = M.thick || 0.75, W = c.w, D = c.d, H = c.h, dd = +mp.dado || 0.25, body = mp.body || SHOW_GREEN, trim = mp.trim || SHOW_CREAM;
    const P = (name, m, L, Wd, o, pos, paint) => { const pt = x.part(name, m, L, Wd, o); pt[Array.isArray(pos) ? 'pos3' : 'pos'] = pos; pt.fin = true; pt.paint = paint; return pt; };
    const inH = r3(H - 2 * T); if (inH < 1) { warn.push('The shelf is too thin for a hollow box.'); return; }
    const rodN = Math.max(1, mp.rods | 0), st = +mp.studs || 16, rd = +mp.rod || 0.375, octX = W * Math.min(0.9, Math.max(0.1, +mp.octoAt || 0.68));
    const rodX = Array.from({ length: rodN }, (_, i) => r3(W / 2 + (i - (rodN - 1) / 2) * st)).filter(v => v > T + 1 && v < W - T - 1);
    if (rodX.length < rodN) warn.push(`Only ${rodX.length} of ${rodN} rods fit at ${fmtLen(st, 1)} spacing in a ${fmtLen(W, 1)} shelf.`);
    const ch = Math.max(0, +mp.chamfer || 0);
    // Top and bottom: V-bit chamfer on the front edge; the bottom has small pockets under the octopus for the tentacle tips.
    P('Top', M, W, D, { kind: 'topbot', ops: ch ? [vPath(chamferRun(W, D, false), ch, 'top', 'chamfer front edge')] : [] }, { x: 0, y: H - T, z: 0, dx: W, dy: T, dz: D }, trim);
    const tips = [-2.25, 2.25].map(o => shPocket(ovalPts(octX + o, D - 1.25, 1.25, 0.625), 0.125, 'bottom', 'pocket for a tentacle tip'));
    P('Bottom', M, W, D, { kind: 'topbot', ops: [...(ch ? [vPath(chamferRun(W, D, false), ch, 'bottom', 'chamfer front edge')] : []), ...tips] }, { x: 0, y: 0, z: 0, dx: W, dy: T, dz: D }, body);
    // Fascia: V-bit waves on the side away from the octopus (water behind it), dadoes on its back for the ribs.
    const ribX = rodX.map(v => r3(v + rd / 2 + 0.0625));
    const wn = Math.max(0, mp.waves | 0), wd = +mp.waveD || 0.125, wx0 = 1, wx1 = octX - 4.5, waves = [], g3 = [];
    if (wn && wx1 - wx0 > 4) for (let k = 0; k < wn; k++) {
      const yb = inH * (k + 1) / (wn + 1), amp = Math.min(0.18, inH / (wn + 1) / 2.6), lam = 6 + k * 0.7, ph = k * 1.3, pts = [];
      for (let xx = wx0; xx <= wx1 + 1e-6; xx += 0.5) pts.push([xx, yb + amp * Math.sin(2 * Math.PI * xx / lam + ph)]);
      waves.push(vPath(pts, wd, 'front', 'wave groove'));
      g3.push({ pts: pts.map(([a, b]) => [a, H - T - b, D]), w: 2 * wd });
    }
    const fas = P('Fascia', M, W, inH, { kind: 'applied', ops: [...waves, ...ribX.map(v => dado(v + T / 2, 0, v + T / 2, inH, T, dd, 'back', 'dado for a rib'))] }, { x: 0, y: T, z: D - T, dx: W, dy: inH, dz: T }, body);
    fas.grooves3 = g3;
    P('End cap', M, r3(D - T), inH, { kind: 'end', qty: 2 }, [{ x: 0, y: T, z: 0, dx: T, dy: inH, dz: r3(D - T) }, { x: W - T, y: T, z: 0, dx: T, dy: inH, dz: r3(D - T) }], body);
    // Back rail: a hole for each rod (drilled on the CNC to the bracket's rod spacing).
    const railL = r3(W - 2 * T);
    P('Back rail', M, railL, inH, { kind: 'stretcher', ops: rodX.map(v => ({ type: 'bore', x: r3(v - T), y: r3(inH / 2), dia: r3(rd + 0.03125), depth: T, face: 'front', through: true, why: 'bracket rod' })) }, { x: T, y: T, z: 0, dx: railL, dy: inH, dz: T }, body).fin = false;
    // Ribs from the back rail into the fascia dadoes, each beside a rod so the rod rides along its face.
    const ribL = r3(D - 2 * T + dd);
    if (ribX.length) { const rb = P('Rib', M, ribL, inH, { kind: 'stretcher', qty: ribX.length }, ribX.map(v => ({ x: v, y: T, z: T, dx: T, dy: inH, dz: ribL })), body); rb.fin = false; }
    x.note(`${rodX.length} rods at ${rodX.map(v => fmtLen(v, 1)).join(', ')} from the left end`);
    // The bracket's rods (bought, hidden in the box).
    x.show({ name: 'Bracket rod', metal: '#3b3e42', cyl: 'z', pos3: rodX.map(v => ({ x: r3(v - rd / 2), y: r3(H / 2 - rd / 2), z: 0, dx: rd, dy: rd, dz: Math.min(+mp.rodL || 8, D - T - 0.25) })) });
    x.bom[mp.bracket || 'Floating shelf bracket'] = 1;
    x.buyPrice = (x.buyPrice || 0) + (+mp.bracketPrice || 0);
    // The printed octopus sits on the fascia, off center, with tentacles wrapping under the front edge into the pockets.
    const oc = shelfOctopus(octX, H, D);
    showPrint(x, 'octopus', specBox(oc), { gild: mp.gild || 'gold', pcs: 3, spec: oc });
  },
};

/* ---------- Price ---------- */
// A piece priced from its parts (MADE[k].priceParts): material by the square inch with the sheet's waste, paint on the
// faces that show (one face per painted part), printed pieces and bought parts at the prices typed on the piece.
function showpiecePrice(c, ps) {
  const b = madeBuildParts(c), mp = madeMp(c);
  let total = 0;
  b.parts.forEach(q => { const m = mat(q.mat); if (!m) return; const a = q.L * q.W * (q.qty || 1); total += a * matSqIn(m, ps, q.L, q.W);
    if (q.paint && q.fin && typeof panelFinish === 'function') total += panelFinish(ps, m, a).paint; });
  const pcs = (b.prints || []).reduce((a, p) => a + p.pcs, 0);
  total += pcs * (+mp.printEach || 0) + (+b.buyPrice || 0);
  return { own: true, base: r3(total), perFt: 0 };
}

/* ---------- Drawing (called from madeMeshes / madeFrontSVG for a part they don't draw themselves) ---------- */
function showGild3(g) { const col = (GILD[g] || GILD.gold)[1]; return g === 'cream' || g === 'green' ? mat3(showPaint(col)) : (typeof R3 !== 'undefined' && R3 ? metal3 : flat3)(col); }
// A frame of profile prof ([in, up]) run round the rectangle p (in the x-y plane at z = p.z, profile standing out in +z).
function sweepFrame3(p, prof, M) {
  const corners = [[p.x, p.y], [p.x + p.dx, p.y], [p.x + p.dx, p.y + p.dy], [p.x, p.y + p.dy]], pos = [], idx = [], n = prof.length;
  // At each corner the profile's "in" runs along the bisector toward the middle (a miter).
  const rings = corners.map(([cx, cy]) => { const ix = cx === p.x ? 1 : -1, iy = cy === p.y ? 1 : -1; return prof.map(([o, h]) => [cx + ix * o, cy + iy * o, p.z + h]); });
  for (let s = 0; s < 4; s++) { const base = pos.length / 3; [rings[s], rings[(s + 1) % 4]].forEach(r => r.forEach(v => pos.push(...v)));
    for (let k = 0; k < n - 1; k++) { const a = base + k, b = a + 1, cc = base + n + k, d = cc + 1; idx.push(a, b, cc, b, d, cc); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, M); m.material.side = THREE.DoubleSide; m.castShadow = m.receiveShadow = true; return m;
}
// Draws a made part that is printed (q.print) or carries V-bit grooves (q.grooves3). True when the part needs nothing else.
function madeShow3(c, q, grp, opts) {
  if (q.grooves3 && q.grooves3.length) {
    const GM = flat3(shadeHex(q.paint || '#888888', 0.55));
    q.grooves3.forEach(gv => {
      const pts = (gv.pts || [gv.a, gv.b]).map(v => new THREE.Vector3(v[0], v[1], v[2] - gv.w * 0.18)), path = new THREE.CurvePath();
      for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(path, Math.max(2, pts.length * 2), gv.w * 0.32, 6, false), GM); tube.scale.z = 1; tube.userData.part = q.name; grp.add(tube);
    });
  }
  if (!q.print) return false;
  const p = q.pos, M = showGild3(q.gild);
  if (q.profile) { const m = sweepFrame3(p, q.profile, M); m.userData.part = q.name; grp.add(m); return true; }
  // A real print model packed for it (tools/printed-models.py) wins; else the math shape.
  if (typeof modelLoad === 'function') modelLoad(q.model);
  if (printReady(q.model) && typeof decorGeometry === 'function') {
    const geo = decorGeometry(q.model, p.dx, p.dy, p.dz, 24);
    if (geo) { const me = new THREE.Mesh(geo, M); me.position.set(q.mirror ? p.x + p.dx : p.x, p.y, p.z); if (q.mirror) { me.scale.x = -1; me.material = M.clone(); me.material.side = THREE.DoubleSide; } me.castShadow = me.receiveShadow = true; me.userData.part = q.name; grp.add(me); return true; }
  }
  if (q.spec) { const g = printSpec3(q.spec, M, mat3(showPaint(q.field || SHOW_CREAM))); g.traverse(o => { if (o.isMesh) o.userData.part = q.name; }); grp.add(g); }
  return true;
}
const shadeHex = (hex, k) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); };
// Elevation: a print drawn in its finish: the frame as its two rectangles, the rest from its shape.
function madeShowSVG(c, q, ex, by, faces) {
  if (!q.print) return false;
  const p = q.pos, col = (GILD[q.gild] || GILD.gold)[1];
  let svg = '';
  if (q.profile) { const t = q.profile[q.profile.length - 1][0], R = (x0, y0, w, h) => `M${r3(ex + x0)},${r3(by - y0)} h${r3(w)} v${r3(-h)} h${r3(-w)} Z`;
    svg = `<path class="nss" style="fill:${col};fill-rule:evenodd;stroke:#7a5f22;stroke-width:0.04" d="${R(p.x, p.y, p.dx, p.dy)} ${R(p.x + t, p.y + t, p.dx - 2 * t, p.dy - 2 * t)}"/>`; }
  else if (q.spec) svg = printSpecSVG(q.spec, ex, by, col, q.field);
  faces.push({ z: p.z + p.dz + 0.01, m: null, svg: `<g><title>${esc(q.name)}</title>${svg}</g>` });
  return true;
}
