// Curved Drop Hood (0.64.613, Ayden 2026-12-19: "i want a hood that has this look from the front", a sketch with a
// straight top, sides that come straight down and then curve in to a lower part in the middle, "similar", "symetrical";
// then two "hidden spice racks that can be pushed open and slowly descend, they can be pushed back up and lock" in that
// lower part, one either side, and "remember this still has to fit an insert as well", "i know this hood will be large").
// It is a Mozaik hood like the rest of the library (mozprod.js builds it from formulas in Mozaik's own language), so the
// Hood, Face and Shape tabs, the hood standard, Verify it scales, the cut list, CNC file, 3D, elevation and price all take
// it with no code of their own. Built like the shop's curved hoods: a front panel cut to the outline, a kerfed skin down
// each side bent over ribs cut to the side's curve (mozKerf bends it), a top, a finished bottom on the lower part with the
// insert cutout, and in the lower part either side of the insert a push-to-open, soft-down spice rack.
// The side curve is an S (ogee): straight down from the top, a rounded shoulder, a cove in to the lower part, straight
// down again; it goes in (W - DropW) / 2 on each side over CurveH, with LowSideH of straight side under it.
// Mozaik works + - * / strictly left to right: every product is in brackets.
'use strict';

const CDH_N = 12;                                   // straight steps along each curve
const CDH_T = 'fend.th';                            // the skins' thickness: the ribs and front stand in by it
const CDH_HX = '((w-dropw)/2)';                     // how far each side comes in
// The side's inner line (the skin bends round its outside), left side, as [up, across] formula pairs from the bottom up.
// s = 1 at the bottom of the curve, 0 at its top; across = in by HX * (1 - cos(180 s)) / 2.
function cdhSide() {
  const pts = [['0', `(${CDH_HX}+${CDH_T})`]];
  for (let i = 0; i <= CDH_N; i++) {
    const s = 1 - i / CDH_N, k = +((1 - Math.cos(Math.PI * s)) / 2).toFixed(6);
    pts.push([`(lowsideh+(curveh*${+(1 - s).toFixed(6)}))`, `(${CDH_T}+(${CDH_HX}*${k}))`]);
  }
  pts.push(['h', CDH_T]);
  return pts;
}
// The curve's length (the skin is cut this long): its straight steps added up.
function cdhCurveLen() {
  const seg = [];
  for (let i = 0; i < CDH_N; i++) {
    const a = (1 - Math.cos(Math.PI * (1 - i / CDH_N))) / 2, b = (1 - Math.cos(Math.PI * (1 - (i + 1) / CDH_N))) / 2, dk = +(a - b).toFixed(6), dz = +(1 / CDH_N).toFixed(6);
    seg.push(`(sqrt(((${CDH_HX}*${dk})*(${CDH_HX}*${dk}))+((curveh*${dz})*(curveh*${dz}))))`);
  }
  return `(${seg.join('+')})`;
}
const cdhMirror = x => `(w-${x})`;
const cdhPt = (x, y) => ({ x: [0, x], y: [0, y], k: 0, d: 0 });
// Shapes standing across the front (part x = up, part y = across): the whole outline, or a band along one side.
function cdhOutline() {
  const L = cdhSide(), R = L.map(([z, x]) => [z, cdhMirror(x)]);
  // Up the right side, back down the left: bottom left, bottom right, ..., top right, top left, ..., down to the start.
  return [...R.map(([z, x]) => cdhPt(z, x)), ...L.slice().reverse().map(([z, x]) => cdhPt(z, x))];
}
// A rib: a band ribW wide along one side's curve. It is cut as wide as the side comes in plus its band (the right one is
// the left turned over, set in from the hood's right side).
const CDH_RIB_W = `(${CDH_HX}+${CDH_T}+ribw)`;
function cdhRibBand(side) {
  const L = cdhSide(), m = side === 'R' ? (x => `(${CDH_RIB_W}-${x})`) : (x => x), inX = x => side === 'R' ? `(${CDH_RIB_W}-${x}-ribw)` : `(${x}+ribw)`;
  return [...L.map(([z, x]) => cdhPt(z, m(x))), ...L.slice().reverse().map(([z, x]) => cdhPt(z, inX(x)))];
}
const CDH_FRONT_A = [90, 270, 180];  // XYZ: length up, width across, thickness back
const cdhQ = cond => [0, `0 | If ${cond} Then Quan= 1`];
const CDH_SPICE = 'spicew > 0';
// The lower part's inside, front to back: behind the front and its ribs, in front of the back rib.
const CDH_IN_Y = `(${CDH_T}+partition.th)`, CDH_IN_D = `(d-${CDH_T}-(2*partition.th))`;
const CDH_RACK_Y = `(${CDH_IN_Y}+3.175)`, CDH_RACK_D = `(${CDH_IN_D}-6.35)`;
// Left edge of each rack (x, mm): against the skin's inside, 1/8" off it.
const cdhRackX = side => side === 'L' ? `(${CDH_HX}+${CDH_T}+3.175)` : `(w-${CDH_HX}-${CDH_T}-spicew+3.175)`;
function cdhRack(side) {
  const x0 = cdhRackX(side), sw = '(spicew-6.35)', q = cdhQ(CDH_SPICE), s = ` (${side})`;
  // drop: side = the rack's parts come down as one (mozMeshes, 0.64.629); the lift's case stays up in the hood.
  // The spine stands on the insert side; shelves reach from it to the outside, where the jars are taken from when it is down.
  const spineX = side === 'L' ? `(${x0}+${sw})` : `(${x0}+partition.th)`, shelfX = side === 'L' ? x0 : `(${x0}+partition.th)`;
  const shelf = (n, z) => ({ n: `Spice rack ${n}${s}`, t: 'FIXEDSHELF', lay: 3, q, drop: side, l: [0, `(${sw}-partition.th)`], w: [0, CDH_RACK_D], x: [0, shelfX], y: [0, CDH_RACK_Y], z: [0, z], a: [0, 0, 0], r: 'YZX', note: 'Pull-down spice rack', sh: { t: 1, p: [] }, ops: [] });
  return [
    // Its bottom is what shows: flush with the hood's bottom, pushed up to open, it comes down slowly and pushes back up to lock.
    { n: `Spice rack bottom${s}`, t: 'FINEXTERIOR', lay: 9, q, drop: side, l: [0, sw], w: [0, CDH_RACK_D], x: [0, x0], y: [0, CDH_RACK_Y], z: [0, '0'], a: [0, 0, 0], r: 'YZX', note: 'Pull-down spice rack, push to open', sh: { t: 1, p: [] }, ops: [] },
    { n: `Spice rack spine${s}`, t: 'PARTITION', lay: 3, q, drop: side, l: [0, '(spiceh-finexterior.th)'], w: [0, CDH_RACK_D], x: [0, spineX], y: [0, CDH_RACK_Y], z: [0, 'finexterior.th'], a: [-90, 0, 0], r: 'YZX', note: 'Pull-down spice rack', sh: { t: 1, p: [] }, ops: [] },
    shelf('shelf 1', '(finexterior.th+((spiceh-finexterior.th)/3))'), shelf('shelf 2', '(finexterior.th+(((spiceh-finexterior.th)*2)/3))'), shelf('top', '(spiceh-fixedshelf.th)'),
    { n: `Push-open soft-down lift${s}`, t: 'METAL', lay: 1, q, l: [0, '(spiceh-50.8)'], w: [0, '50.8'], x: [0, spineX], y: [0, `(${CDH_RACK_Y}+25.4)`], z: [0, '25.4'], a: [-90, 0, 0], r: 'YZX', note: 'Push to open, soft-down, push up to lock', sh: { t: 1, p: [] }, ops: [] },
  ];
}
// Each rack's divider: between it and the insert, from the bottom up past the rack.
const cdhDivider = side => ({ n: `Rack divider (${side})`, t: 'PARTITION', lay: 3, q: cdhQ(CDH_SPICE), l: [0, '(spiceh+50.8)'], w: [0, CDH_IN_D],
  x: [0, side === 'L' ? `(${CDH_HX}+${CDH_T}+spicew+partition.th)` : `(w-${CDH_HX}-${CDH_T}-spicew)`], y: [0, CDH_IN_Y], z: [0, '0'], a: [-90, 0, 0], r: 'YZX', note: 'Spice rack divider', sh: { t: 1, p: [] }, ops: [] });
// The skin: cut flat this long, kerfed across where it bends.
function cdhSkin(side) {
  const len = `(h-curveh+${cdhCurveLen()})`, K = 24, ops = [];
  for (let k = 1; k <= K; k++) ops.push({ t: 'groove', x: [0, `(lowsideh+((${cdhCurveLen()}*${k})/${K + 1}))`], y: [0, '0'], dp: [0, '(partth-3.175)'], hide: 0, w: [0, 'kerfwidth'], len: [0, 'partw'], ang: 90 });
  return { n: `Kerfed Skin (${side === 'L' ? 'Left' : 'Right'})`, t: 'FEND', lay: 2, q: 1, l: [0, len], w: [0, 'd'], x: [0, side === 'L' ? '0' : 'w'], y: [0, side === 'L' ? 'd' : '0'], z: [0, '0'],
    a: side === 'L' ? [-90, 180, 0] : [-90, 0, 0], r: 'YZX', note: 'Finished end, kerfed to bend over the ribs', sh: { t: 1, p: [] }, ops };
}
const CDH_BOT_X = `(${CDH_HX}+${CDH_T}) | If ${CDH_SPICE} Then X Pos= (${CDH_HX}+${CDH_T}+spicew+partition.th)`;
const CDH_BOT_L = `(dropw-(2*${CDH_T})) | If ${CDH_SPICE} Then Length= (dropw-(2*${CDH_T})-(2*spicew)-(2*partition.th))`;
const CURVED_DROP_HOOD = {
  key: 'moz-hood-curved-drop', name: 'Curved Drop Hood', group: 'hood', folder: 'Traditional Hood', n: 'Curved Drop Hood', lib: 'Hoods',
  desc: 'Straight top, sides that curve in to a lower part in the middle (insert in its bottom), push-to-open spice racks either side',
  W: 1828.8, H: 1066.8, D: 609.6, elev: 1676.4, sub: 2, ss: 1,
  prm: { DropW: 1219.2, CurveH: 406.4, LowSideH: 152.4, RibW: 101.6, SpiceW: 101.6, SpiceH: 355.6, BlowerW: 869.95, BlowerD: 298.45, BlowerCutIn: 0, KerfWidth: 3.175 },
  top: [[0, 0], [1828.8, 0], [1828.8, 609.6], [0, 609.6]],
  th: { FEND: 19.05, PARTITION: 19.05, BOTTOM: 19.05, TOP: 19.05, FIXEDSHELF: 19.05, FINEXTERIOR: 19.05 },
  parts: [
    { n: 'Front Panel', t: 'FEND', lay: 1, q: 1, l: [0, 'h'], w: [0, 'w'], x: 0, y: 0, z: 0, a: CDH_FRONT_A, r: 'XYZ', note: 'Front, cut to the hood\'s outline', sh: { t: 0, p: cdhOutline() }, ops: [] },
    cdhSkin('L'), cdhSkin('R'),
    { n: 'Rib (L)', t: 'PARTITION', lay: 3, q: 1, l: [0, 'h'], w: [0, CDH_RIB_W], x: 0, y: [0, CDH_T], z: 0, a: CDH_FRONT_A, r: 'XYZ', note: 'Front rib the skin bends over', sh: { t: 0, p: cdhRibBand('L') }, ops: [] },
    { n: 'Rib (R)', t: 'PARTITION', lay: 3, q: 1, l: [0, 'h'], w: [0, CDH_RIB_W], x: [0, `(w-${CDH_RIB_W})`], y: [0, CDH_T], z: 0, a: CDH_FRONT_A, r: 'XYZ', note: 'Front rib the skin bends over', sh: { t: 0, p: cdhRibBand('R') }, ops: [] },
    { n: 'Back rib', t: 'PARTITION', lay: 7, q: 1, l: [0, 'h'], w: [0, 'w'], x: 0, y: [0, '(d-partition.th)'], z: 0, a: CDH_FRONT_A, r: 'XYZ', note: 'Back, cut to the outline: hangs the hood on the wall', sh: { t: 0, p: cdhOutline() }, ops: [] },
    { n: 'Top', t: 'TOP', lay: 8, q: 1, l: [0, `(w-(2*${CDH_T}))`], w: [0, CDH_IN_D], x: [0, `(w-${CDH_T})`], y: [0, CDH_IN_Y], z: [0, 'h'], a: [180, 0, 0], r: 'YZX', note: 'Top of the hood', sh: { t: 1, p: [] }, ops: [] },
    { n: 'Bottom', t: 'BOTTOM', lay: 9, q: 1, l: [0, CDH_BOT_L], w: [0, CDH_IN_D], x: [0, CDH_BOT_X], y: [0, CDH_IN_Y], z: [0, '0'], a: [0, 0, 0], r: 'YZX', note: 'Bottom of the lower part, insert cutout',
      sh: { t: 1, p: [] }, ops: [{ t: 'path', x: 0, y: 0, dp: [0, 'partth'], hide: 0, closed: 1, tool: 198, pts: [
        cdhPt('((partl/2)-(blowerw/2))', '(((partw/2)-(blowerd/2))+blowercutin)'), cdhPt('((partl/2)+(blowerw/2))', '(((partw/2)-(blowerd/2))+blowercutin)'),
        cdhPt('((partl/2)+(blowerw/2))', '(((partw/2)+(blowerd/2))+blowercutin)'), cdhPt('((partl/2)-(blowerw/2))', '(((partw/2)+(blowerd/2))+blowercutin)')] }] },
    cdhDivider('L'), cdhDivider('R'), ...cdhRack('L'), ...cdhRack('R'),
  ],
};
if (typeof MOZ_LIB !== 'undefined' && !MOZ_LIB.items.some(d => d.key === CURVED_DROP_HOOD.key)) MOZ_LIB.items.push(CURVED_DROP_HOOD);
