// Core: units, registries, the sample job, state, persistence and undo.
// Every script in this extension is a classic script, so top-level names are shared.
'use strict';
const MM = 1 / 25.4;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const uid = p => (p || 'x') + '-' + Math.random().toString(36).slice(2, 8);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r3 = v => Math.round(v * 1000) / 1000;
const clone = o => JSON.parse(JSON.stringify(o));
// 0.64.751 (Ayden 2026-12-30: "its not always defaulting to a 16th", a drawer front 23 27/32"): n automatic sizes sharing
// total, each on a 1/16". The odd 16ths go one each to the last ones (the bottom rows, the right sections) and any bit of
// total off the 1/16" grid to the very last, so they always add up to total and the 1/8" gaps never move.
// step is the library's frontStep (0 = exact equal shares: the mini cabinets, whose 1/32" reveals are off the grid).
function share16(total, n, step) {
  if (!(n > 0)) return [];
  const t = Math.max(0, +total || 0), st = step === undefined ? 0.0625 : +step || 0;
  if (!(st > 0)) return Array(n).fill(t / n);
  const k = Math.floor(t / st + 1e-6), base = Math.floor(k / n), extra = k - base * n;
  const out = Array.from({ length: n }, (_, i) => (base + (i >= n - extra ? 1 : 0)) * st);
  out[n - 1] += t - k * st;
  return out;
}
const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);

/* ---------- Units: inches inside, fractions on screen ---------- */
function fmtLen(x, q) {
  if (x === '' || x === undefined || x === null || !isFinite(x)) return '';
  const neg = x < 0; const n = Math.round(Math.abs(x) * 32);
  const whole = Math.floor(n / 32); let f = n % 32, d = 32;
  while (f && f % 2 === 0) { f /= 2; d /= 2; }
  const s = f ? (whole ? whole + ' ' : '') + f + '/' + d : String(whole);
  return (neg ? '-' : '') + s + (q ? '"' : '');
}
// A sheet's thickness as measured (.725, .76): a 1/32 fraction when it is one, otherwise the decimal as typed.
function fmtThick(x) {
  if (x === '' || x === undefined || x === null || !isFinite(x)) return '';
  return Math.abs(x * 32 - Math.round(x * 32)) > 1e-6 ? String(Math.round(x * 10000) / 10000).replace(/^0\./, '.') : fmtLen(x);
}
// 0.64.643 (Ayden 2026-12-21, Reekon T1M tape in keyboard mode): a size typed by a digital tape or copied from its list reads
// the way the tape writes it, in every size box: unit words (in, inch, ft, feet, cm, m), '' or ″ for inches, ½ ¼ ⅛ style
// fractions, a decimal comma (91,5 cm) and the tape's end key (; or ,) left on the end. Anything that read before reads the same.
const LEN_VULGAR = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };
function parseLen(str) {
  if (typeof str === 'number') return str;
  str = String(str).trim().toLowerCase().replace(/[;,]+$/, '').replace(/[″“]|''/g, '"').replace(/[′‘]/g, "'").replace(/⁄/g, '/')
    .replace(/(\d)?\s*([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/g, (_, d, f) => (d ? d + ' ' : '') + LEN_VULGAR[f])
    .replace(/(\d)\s*(?:feet|foot|ft)\.?(?=[\s\d-]|$)/g, "$1'").replace(/(\d)\s*(?:inches|inch|in)\.?(?=\s|$)/g, '$1"')
    .replace(/["”]/g, '').trim();
  if (!str) return NaN;
  // Metric from a tape set to cm or m (a decimal comma too); mm as before.
  if (/^\d+(?:[.,]\d+)?\s*(?:cm|m)$/.test(str)) { const n = parseFloat(str.replace(',', '.')); return (/cm$/.test(str) ? n * 10 : n * 1000) * MM; }
  if (/^\d+,\d+\s*mm$/.test(str)) str = str.replace(',', '.');
  let mm = false;
  if (/mm$/.test(str)) { mm = true; str = str.replace(/mm$/, '').trim(); }
  let m, v;
  // 0.64.437: feet and inches the way drawings write them (3'-2", 2' 10 1/2, 1'), before this NaN.
  if (!mm && (m = str.match(/^(\d+(?:\.\d+)?)\s*['’]\s*-?\s*(.*)$/))) { const r = m[2].trim(), i = r ? parseLen(r) : 0; return i >= 0 ? +m[1] * 12 + i : NaN; }
  if ((m = str.match(/^(-?\d+)[\s-]+(\d+)\/(\d+)$/))) v = (+m[1] < 0 ? -1 : 1) * (Math.abs(+m[1]) + m[2] / m[3]);
  else if ((m = str.match(/^(\d+)\/(\d+)$/))) v = m[1] / m[2];
  else if (/^-?\d*\.?\d+$/.test(str)) v = parseFloat(str);
  else v = NaN;
  return mm ? v * MM : v;
}

/* ---------- Registries ---------- */
const PARAM_DEFS = [
  // 2026-11-09 Ayden: legs (shop default), a built-in toe like RTA cabinets, none (plain box to the floor, no leg holes),
  // or a ladder base box built under the cabinet (the cabinet stays the same as on legs).
  { k: 'baseType', g: 'base', label: 'Cabinet base', type: 'select', cats: ['Base', 'Tall'], options: [{ v: 'feet', l: 'Legs (cabinet feet)' }, { v: 'notch', l: 'Built-in toe kick (notched sides, RTA)' }, { v: 'ladder', l: 'Ladder base box under the cabinet' }, { v: 'none', l: 'None (plain cabinet, no legs or toe)' }] },
  { k: 'ladderMat', g: 'base', label: 'Ladder base material', type: 'select', cats: ['Base', 'Tall'], get options() { return [{ v: '', l: 'Same as the cabinet' }, ...S.materials.filter(m => m.kind === 'sheet').map(m => ({ v: m.id, l: m.name }))]; } },
  { k: 'ladderGap', g: 'base', label: 'Ladder base rungs, at most this apart (blank = 24")', type: 'len', cats: ['Base', 'Tall'] },
  { k: 'toeSkin', g: 'base', label: 'Toe skin', type: 'select', cats: ['Base', 'Tall'], options: [{ v: 'on', l: 'Add automatically (3/4, finish material)' }, { v: 'off', l: 'Leave off' }] },
  { k: 'toeKickHeight', g: 'base', label: 'Toe kick / feet height', type: 'len', cats: ['Base', 'Tall'] },
  { k: 'toeKickSetback', g: 'base', label: 'Toe kick / toe skin setback', type: 'len', cats: ['Base', 'Tall'] },
  { k: 'toeFlush', g: 'base', label: 'Toe skin flush with the fronts (furniture plinth, on legs)', type: 'select', cats: ['Base', 'Tall'], options: [{ v: '', l: 'Set back' }, { v: 'on', l: 'Flush with the fronts' }] },
  { k: 'toeArch', g: 'base', label: 'Arched toe skin: rise (blank = straight, on legs)', type: 'len', cats: ['Base', 'Tall'] },
  { k: 'toeFootW', g: 'base', label: 'Arched toe skin: foot width at each end', type: 'len', cats: ['Base', 'Tall'] },
  { k: 'toeSkinMaxL', g: 'base', label: 'Toe skin stock length (longer ones split)', type: 'len', cats: ['Base', 'Tall'] },
  // 0.57.0 (bids): an ADA toe kick is 9" high and at least 6" deep (adaParams in bidprod.js).
  { k: 'ada', g: 'base', label: 'ADA toe kick (9" high, 6" deep)', type: 'select', cats: ['Base', 'Tall'], options: [{ v: '', l: 'Off' }, { v: 'on', l: 'On' }] },
  { k: 'feetCount', g: 'base', label: 'Feet per cabinet (0 = automatic)', type: 'int', cats: ['Base', 'Tall'] },
  { k: 'stretcherWidth', g: 'box', label: 'Top stretcher width', type: 'len', cats: ['Base'] },
  { k: 'sinkApron', g: 'box', label: 'Sink cabinets: apron behind the false front this tall (0 = flat stretcher)', type: 'len', cats: ['Base'] },
  // 0.55.44, from Ayden's Mozaik library: a stretcher under the top drawer of a stack, a fixed shelf over a stack with a door above.
  { k: 'drawerRails', g: 'box', label: 'Stretchers and fixed shelves at face splits (drawer stacks and door stops)', type: 'select', options: [{ v: 'on', l: 'Add automatically (like Mozaik)' }, { v: 'off', l: 'Leave off' }] },
  // 0.55.15 (Ayden 2026-11-09): every cabinet gets top and bottom nailers unless its back or construction says otherwise.
  // 0.57.0 (bids): laminate outside, melamine inside. Exposed ends are cut from the Finish material, no applied panel, and a
  // wall cabinet's bottom is finished. Blank keeps applied end panels. Not in SHOP_PARAMS, so old jobs export the same.
  { k: 'exterior', g: 'box', label: 'Exposed ends and wall cabinet bottoms', type: 'select', options: [{ v: '', l: 'Applied end panels' }, { v: 'finish', l: 'Finished (Finish material outside, cabinet material inside)' }] },
  // 0.59.34 (Ayden 2026-11-20): the shop laminates a wall cabinet's bottom by hand; the cut stays the cabinet material. Priced only.
  { k: 'lamBottom', g: 'box', label: 'Laminated bottom (laminate put on in the shop)', type: 'select', cats: ['Wall'], options: [{ v: '', l: 'No' }, { v: 'on', l: 'Laminate the bottom' }] },
  { k: 'abovePanel', g: 'box', label: 'Panel above tall cabinets less than 18" below the ceiling', type: 'select', cats: ['Tall'], options: [{ v: '', l: 'Leave off' }, { v: 'on', l: 'Add (Finish material)' }] },
  { k: 'nailers', g: 'box', label: 'Nailers (hanging strips at the back)', type: 'select', options: [{ v: 'both', l: 'Top and bottom' }, { v: 'top', l: 'Top only' }, { v: 'bottom', l: 'Bottom only' }, { v: 'none', l: 'None' }] },
  { k: 'nailerWidth', g: 'box', label: 'Nailer width', type: 'len' },
  { k: 'backInset', g: 'box', label: 'Back inset from rear', type: 'len' },
  { k: 'dadoDepth', g: 'box', label: 'Back dado depth', type: 'len' },
  { k: 'grooveClear', g: 'box', label: 'Groove and dado room (wider than the panel, and the panel stops this short of the bottom)', type: 'len' },
  { k: 'shelfCount', g: 'shelves', label: 'Adjustable shelves', type: 'int' },
  { k: 'shelfMinSep', g: 'shelves', label: 'Fill with shelves, at least this apart (0 = use the count)', type: 'len' },
  { k: 'backLBMinW', g: 'shelves', label: 'Rear line bore on cabinets wider than (0 = off)', type: 'len' },
  { k: 'backLBThru', g: 'shelves', label: 'Rear line bore holes', type: 'select', options: [{ v: 'blind', l: 'Blind (pin depth)' }, { v: 'thru', l: 'Through the side' }] },
  { k: 'shelfFrontSetback', g: 'shelves', label: 'Shelf front setback', type: 'len' },
  { k: 'pinZoneInset', g: 'shelves', label: 'Shelf pin zone inset', type: 'len' },
  { k: 'shelfDrill', g: 'shelves', label: 'Adjustable shelf holes', type: 'select', options: [{ v: 'set', l: 'A set of holes at each shelf' }, { v: 'line', l: 'Line bore the whole opening' }] },
  { k: 'shelfHoles', g: 'shelves', label: 'Holes per set (each row)', type: 'int' },
  { k: 'frontGap', g: 'fronts', label: 'Gap between fronts', type: 'len' },
  { k: 'doorOff', g: 'fronts', label: 'Gap behind fronts (door off the cabinet)', type: 'len' },
  { k: 'frontSideReveal', g: 'fronts', label: 'Front side reveal', type: 'len' },
  { k: 'frontTopReveal', g: 'fronts', label: 'Front top reveal', type: 'len' },
  { k: 'frontBottomReveal', g: 'fronts', label: 'Front bottom reveal', type: 'len' },
  { k: 'frontStep', g: 'fronts', label: 'Automatic front sizes round to (0 = exact)', type: 'len' },
  { k: 'insetReveal', g: 'fronts', label: 'Inset reveal (frameless inset, all round and between fronts)', type: 'len' },
  // 0.64.196 (Ayden 2026-12-03): drawer pulls centred or near the top (drawerPullDown in build.js). Not in SHOP_PARAMS, so a
  // blank pick follows the door template (Drawer from top) and old jobs stay the same.
  { k: 'drawerPullAt', g: 'fronts', label: 'Drawer pulls', type: 'select', options: [{ v: '', l: 'From door template' }, { v: 'center', l: 'Centered on the front' }, { v: 'top', l: 'Near the top of the front' }] },
  { k: 'drawerPullTop', g: 'fronts', label: 'Drawer pull down from the top (near the top; blank = middle of the top rail, 2" on slabs)', type: 'len' },
  { k: 'hingeSide', g: 'fronts', label: 'Single door hinge side', type: 'select', options: ['L', 'R'] },
  { k: 'hingeInset', g: 'fronts', label: 'Hinge from top of door', type: 'len' },
  { k: 'hingeInsetB', g: 'fronts', label: 'Hinge from bottom of door', type: 'len' },
  { k: 'pocketGap', g: 'fronts', label: 'Pocket door slot width (side to pocket panel)', type: 'len' },
  { k: 'drawerBox', g: 'drawers', label: 'Drawer box joints', type: 'select', options: [{ v: 'butt', l: 'Sides overlap the front and back' }, { v: 'dovetail', l: 'Dovetail (sides between front and back)' }, { v: 'nofront', l: 'No box front (face screws to the bottom)' }] },
  { k: 'dovetailPin', g: 'drawers', label: 'Dovetail pin depth (0 = through dovetails)', type: 'len' },
  { k: 'drawerBottomDado', g: 'drawers', label: 'Drawer bottom dado', type: 'len' },
];
// Parameter groups, by what they are for.
const PARAM_GROUPS = [['base', 'Legs and toe kick'], ['box', 'Cabinet construction'], ['shelves', 'Shelves'], ['fronts', 'Doors and drawer fronts'], ['drawers', 'Drawer boxes']];
const SHOP_PARAMS = {
  baseType: 'feet', toeSkin: 'on', feetCount: 0, toeKickHeight: 4, toeKickSetback: 3, stretcherWidth: 4, nailers: 'both', nailerWidth: 4, backInset: 0.8125, dadoDepth: 0.25, sinkApron: 7, grooveClear: 0.03125,
  shelfCount: 1, shelfFrontSetback: 0.0625, pinZoneInset: 2.5, shelfDrill: 'set', shelfHoles: 5, frontGap: 0.125, doorOff: 0.125, frontSideReveal: 0.0625, frontStep: 0.0625,
  frontTopReveal: 0.125, frontBottomReveal: 0.125, hingeSide: 'L', hingeInset: 4, hingeInsetB: 4, pocketGap: 2, drawerBottomDado: 0.25, toeSkinMaxL: 96, shelfMinSep: 0, backLBMinW: 0, backLBThru: 'blind', drawerBox: 'dovetail', dovetailPin: 0, drawerRails: 'on',
};
const R = (type, h, count = 1) => ({ type, h, count });
const FACE_PRESETS = [
  { id: '1door', name: '1 Door', rows: [R('door', '*')] },
  { id: '2door', name: '2 Door', rows: [R('door', '*', 2)] },
  { id: '1dr1d', name: '1 Drawer, 1 Door', rows: [R('drawer', 6), R('door', '*')] },
  { id: '1dr2d', name: '1 Drawer, 2 Door', rows: [R('drawer', 6), R('door', '*', 2)] },
  { id: '2drw', name: '2 Drawer', rows: [R('drawer', '*'), R('drawer', '*')] },
  { id: '3drw', name: '3 Drawer', rows: [R('drawer', 6), R('drawer', '*'), R('drawer', '*')] },
  { id: '4drw', name: '4 Drawer', rows: [R('drawer', 5), R('drawer', 6), R('drawer', '*'), R('drawer', '*')] },
  { id: 'sink', name: 'False front, 2 Door', rows: [R('false', 6), R('door', '*', 2)] },
  { id: 'open', name: 'Open (no fronts)', rows: [R('open', '*')] },
  { id: '2over2', name: '2 Door over 2 Door', rows: [R('door', 36, 2), R('door', '*', 2)] },
  { id: 'door3dr', name: '2 Door over 3 Drawer', rows: [R('door', '*', 2), R('drawer', 10), R('drawer', 10), R('drawer', 10)] },
];
// Interior inserts a cabinet can hold. Roll-outs, dividers and tray dividers make parts; the rest go on the hardware list.
const INSERT_TYPES = [
  { id: 'rollout', name: 'Roll-out shelves', fields: ['n', 'h', 'z'], def: { n: 2, h: 4 }, hint: 'Drawer boxes on slides behind the doors, spaced evenly in the bottom door opening. Up from bottom places one at its own height (a hidden drawer at the top over a waste bin: the bin stops under it).' },
  { id: 'divider', name: 'Vertical divider', fields: ['x'], def: { x: '*' }, hint: 'Full-height partition. Adjustable shelves are split in two.' },
  { id: 'traydiv', name: 'Tray dividers', fields: ['n', 'thick', 'dado'], def: { n: 3, thick: 0.25, dado: 'on' }, hint: 'Upright slats for baking sheets and trays, spaced evenly across the opening. Dadoed: they sit in grooves cut in the cabinet bottom and top, as wide as the divider is thick.' },
  { id: 'trash', name: 'Pull-out waste bin', fields: ['name', 'canH'], def: { name: 'Double 35 qt pull-out waste bin' }, hint: 'Can height: the cans it holds (taller cans, a taller frame); empty = as tall as the bin frame.' },
  { id: 'lazy', name: 'Lazy susan', fields: ['name'], def: { name: 'Lazy susan, 2 shelf' } },
  { id: 'rotray', name: 'Roll-out trays', fields: ['n', 'h'], def: { n: 1, h: 2.5 }, hint: 'Low-sided roll-outs on slides behind the doors.' },
  { id: 'roshelf', name: 'Roll-out shelves (lip only)', fields: ['n', 'h'], def: { n: 1, h: 1.5 }, hint: 'A shelf on slides with a small lip all round.' },
  { id: 'rod', name: 'Closet rod', fields: ['name'], def: { name: 'Closet rod' }, hint: 'A rod across the opening, with a pair of flanges. Goes on the hardware list with its length.' },
  { id: 'separator', name: 'Separator', fields: ['x'], def: { x: '*' }, hint: 'An upright panel splitting this one opening.' },
  { id: 'pullout', name: 'Full-height pull-out', fields: ['name'], def: { name: 'Pull-out' }, hint: 'A pull-out that fills its opening, like a spice, paper towel or organizer pull-out. Goes on the hardware list.' },
  { id: 'drawerins', name: 'Drawer insert', fields: ['name'], def: { name: 'Drawer insert' }, hint: 'Sits in a drawer box: spice tray, cutlery or utility tray, knife block, peg board (woodins.js). Drop it on a drawer. Goes on the hardware list and shows in the drawer in 3D.' },
  { id: 'other', name: 'Accessory (hardware list only)', fields: ['name'], def: { name: 'Accessory' }, hint: 'Corbels, utensil organizers and other bought pieces that build nothing. Goes on the hardware list with its name.' },
];
// Part kinds for edgebanding. Edges follow the part's machining coordinates:
// L1 runs along the length at y = 0, L2 along the length at y = width, W1 across the width at x = 0, W2 at x = length.
const EDGE_KEYS = ['L1', 'L2', 'W1', 'W2'];
const PART_KINDS = [
  { id: 'side', name: 'Cabinet sides', edges: { L1: 'Front', L2: 'Back', W1: 'Bottom', W2: 'Top' } },
  { id: 'topbot', name: 'Top and bottom', edges: { L1: 'Front', L2: 'Back', W1: 'Left end', W2: 'Right end' } },
  { id: 'stretcher', name: 'Front stretcher', edges: { L1: 'Front', L2: 'Back', W1: 'Left end', W2: 'Right end' } },
  { id: 'rearStretcher', name: 'Rear stretcher', edges: { L1: 'Front', L2: 'Back', W1: 'Left end', W2: 'Right end' } },
  { id: 'back', name: 'Back', edges: { L1: 'Left', L2: 'Right', W1: 'Bottom', W2: 'Top' } },
  { id: 'toekick', name: 'Toe kick', edges: { L1: 'Bottom', L2: 'Top', W1: 'Left end', W2: 'Right end' } },
  { id: 'ladder', name: 'Ladder base rails and rungs', edges: { L1: 'Bottom', L2: 'Top', W1: 'End 1', W2: 'End 2' } },
  { id: 'shelf', name: 'Fixed shelves', edges: { L1: 'Front', L2: 'Back', W1: 'Left end', W2: 'Right end' } },
  { id: 'adjShelf', name: 'Adjustable shelves', edges: { L1: 'Front', L2: 'Back', W1: 'Left end', W2: 'Right end' } },
  { id: 'divider', name: 'Dividers', edges: { L1: 'Front', L2: 'Back', W1: 'Bottom', W2: 'Top' } },
  { id: 'door', name: 'Doors and false fronts', edges: { L1: 'Left', L2: 'Right', W1: 'Bottom', W2: 'Top' } },
  { id: 'drawerFront', name: 'Drawer fronts', edges: { L1: 'Left', L2: 'Right', W1: 'Bottom', W2: 'Top' } },
  { id: 'frame', name: '5-piece stiles, rails and panels', edges: { L1: 'Long edge 1', L2: 'Long edge 2', W1: 'End 1', W2: 'End 2' } },
  { id: 'drawerBox', name: 'Drawer and roll-out box sides, fronts, backs', edges: { L1: 'Bottom', L2: 'Top', W1: 'Front end', W2: 'Back end' } },
  { id: 'drawerBottom', name: 'Drawer bottoms', edges: { L1: 'Long edge 1', L2: 'Long edge 2', W1: 'End 1', W2: 'End 2' } },
  { id: 'spacer', name: 'Roll-out spacers', edges: { L1: 'Bottom', L2: 'Top', W1: 'Front end', W2: 'Back end' } },
  { id: 'applied', name: 'Applied end panels', edges: { L1: 'Long edge 1', L2: 'Long edge 2', W1: 'Bottom', W2: 'Top' } },
  { id: 'filler', name: 'Fillers', edges: { L1: 'Long edge 1', L2: 'Long edge 2', W1: 'Bottom', W2: 'Top' } },
  { id: 'faceFrame', name: 'Face frame stiles and rails', edges: { L1: 'Inside edge', L2: 'Outside edge', W1: 'End 1', W2: 'End 2' } },
];
const partKind = id => PART_KINDS.find(k => k.id === id) || PART_KINDS[0];
const EB_ROLL = { cost: 25, ft: 600 };
// 0.64.250 RULE (Ayden 2026-12-05: "as a standard we do matching edgebanding to the color or stain to look better"): the
// Matching band takes the color or stain of what it is on (ebMatchLook), so one band stands for every finish color.
const EB_MATCH = 'eb-match';
const ebMatchBand = () => ({ id: EB_MATCH, name: 'Matching (finish color or stain)', match: true, thickMM: 1, width: 0.875, color: '#9c9f8a' });
// 0.64.443: adjustable shelves have their own band rule (part kind adjShelf). The White band stays in the library to pick.
// 0.64.453 RULE (Ayden 2026-12-16: "the inside shelves should follow material color, like white melamine is white and this
// pelee island would have pelee island"): shelves are banded Matching, and Matching on a shelf is the shelf's own material
// as it shows inside the box (ebMatchLook), so the 0.64.443 white rule and its painted exception are one rule now.
const EB_WHITE = 'eb-white';
const ebWhiteBand = () => ({ id: EB_WHITE, name: 'White 1 mm', thickMM: 1, width: 0.875, color: '#f4f4f1' });
function defaultEdgebands() {
  return [
    ebMatchBand(),
    ebWhiteBand(),
    { id: 'eb-maple', name: 'Maple veneer 0.5 mm', thickMM: 0.5, width: 0.875, color: '#e2c896' },
    { id: 'eb-oak', name: 'White oak veneer 0.5 mm', thickMM: 0.5, width: 0.875, color: '#c9a77a' },
    { id: 'eb-pvc', name: 'PVC 1 mm, match fronts', thickMM: 1, width: 0.875, color: '#f1f0ec' },
    { id: 'eb-birch', name: 'Birch veneer 0.5 mm', thickMM: 0.5, width: 0.75, color: '#e6d3ad' },
  ];
}
function defaultPartTemplates() {
  const e = (L1 = '', L2 = '', W1 = '', W2 = '') => ({ L1, L2, W1, W2 }), all = b => e(b, b, b, b);
  return [
    { id: 'pt-std', name: 'Standard: front edges', rules: {
      side: e(EB_MATCH), topbot: e(EB_MATCH), stretcher: e(EB_MATCH), shelf: e(EB_MATCH), adjShelf: e(EB_MATCH), divider: e(EB_MATCH), spacer: e('', '', 'eb-maple'),
      door: all(EB_MATCH), drawerFront: all(EB_MATCH), applied: all(EB_MATCH), drawerBox: e('', 'eb-birch') } },
    { id: 'pt-exposed', name: 'Exposed: fronts plus top and bottom ends', rules: {
      side: e(EB_MATCH, '', EB_MATCH, EB_MATCH), topbot: e(EB_MATCH), stretcher: e(EB_MATCH), shelf: e(EB_MATCH), adjShelf: e(EB_MATCH), divider: e(EB_MATCH, '', '', EB_MATCH), spacer: e('', '', 'eb-maple'),
      door: all(EB_MATCH), drawerFront: all(EB_MATCH), applied: all(EB_MATCH), drawerBox: e('', 'eb-birch'), toekick: e('', '', EB_MATCH, EB_MATCH) } },
    { id: 'pt-none', name: 'No edgebanding', rules: {} },
  ];
}
// Older saves get the edgebanding library and a job default.
function ensureEdgeLibs(s) {
  if (!Array.isArray(s.edgebands)) s.edgebands = defaultEdgebands();
  // Each band is priced by the roll: Ayden's white banding is $25 for a 600 ft roll.
  s.edgebands.forEach(b => { if (b.rollCost == null) b.rollCost = EB_ROLL.cost; if (b.rollFt == null) b.rollFt = EB_ROLL.ft; });
  if (!Array.isArray(s.partTemplates) || !s.partTemplates.length) s.partTemplates = defaultPartTemplates();
  if (s.job && s.job.defaults && !s.job.defaults.partT) s.job.defaults.partT = s.partTemplates[0].id;
  // 0.64.250: matching banding is the shop standard. Every saved job gets the Matching band once, and its part templates
  // band the cabinet's own show edges with it (box front edges, shelves, dividers, fronts, panels, fillers, toe kicks).
  // Drawer boxes, roll-out spacers, backs and ladder bases keep their own band. A band picked after this stays.
  if (!s.edgebands.some(b => b.id === EB_MATCH)) { const mp = s.edgebands.find(b => b.id === 'eb-maple') || {}; s.edgebands.unshift({ ...ebMatchBand(), rollCost: mp.rollCost ?? EB_ROLL.cost, rollFt: mp.rollFt ?? EB_ROLL.ft }); }
  if (!s.ebMatch) {
    s.ebMatch = 1;
    (s.partTemplates || []).forEach(t => Object.entries(t.rules || {}).forEach(([k, r]) => { if (!EB_MATCH_KINDS.includes(k) || !r) return; EDGE_KEYS.forEach(e => { if (r[e]) r[e] = EB_MATCH; }); }));
  }
  // 0.64.443: the White band is the shop standard for adjustable shelves. Until now one "shelf" rule banded fixed and
  // adjustable shelves alike; each saved part template gets an adjustable shelf rule once, white on the edges its shelf
  // rule banded. A band picked for adjustable shelves after this stays.
  if (!s.edgebands.some(b => b.id === EB_WHITE)) { const mp = s.edgebands.find(b => b.id === 'eb-maple') || {}; const i = s.edgebands.findIndex(b => b.id === EB_MATCH); s.edgebands.splice(i + 1, 0, { ...ebWhiteBand(), rollCost: mp.rollCost ?? EB_ROLL.cost, rollFt: mp.rollFt ?? EB_ROLL.ft }); }
  if (!s.ebAdjWhite) {
    s.ebAdjWhite = 1;
    (s.partTemplates || []).forEach(t => { if (!t.rules || t.rules.adjShelf) return; const r = t.rules.shelf || {}; t.rules.adjShelf = Object.fromEntries(EDGE_KEYS.map(e => [e, r[e] ? EB_WHITE : ''])); });
  }
  // 0.64.453: shelves band in their own material color (Matching). The white the 0.64.443 step put on adjustable shelves
  // becomes Matching once per job; a band picked after this stays.
  if (!s.ebShelfMatch) {
    s.ebShelfMatch = 1;
    (s.partTemplates || []).forEach(t => { const r = t.rules && t.rules.adjShelf; if (r) EDGE_KEYS.forEach(e => { if (r[e] === EB_WHITE) r[e] = EB_MATCH; }); });
  }
  return s;
}
// The part kinds whose banding matches the cabinet (the rest are inside the drawers or behind the box).
const EB_MATCH_KINDS = ['side', 'topbot', 'stretcher', 'shelf', 'divider', 'door', 'drawerFront', 'frame', 'applied', 'filler', 'toekick', 'faceFrame'];
// Door designer: frame, panel and panel design options. Older door styles get these defaults.
const DOOR_DEFAULTS = {
  stile: 2.25, rail: 2.25, midRails: 0, midRailW: 0, midStiles: 0, midStileW: 0, pocketDepth: 0.25, tenon: 0.375,
  panelType: 'flat', raiseW: 1.5, design: 'none', grooveSpacing: 3, grooveW: 0.25, grooveDepth: 0.125, edgeProfile: 'square', insideProfile: 'square',
  // Made in the shop (cut list and CNC) or bought from a door maker (door order only).
  source: 'make', vHinge: 'none',
  // Split doors: opening sizes top to bottom (splitH) and left to right (splitW); a number, a formula of W and H, or blank to share.
  splitH: [], splitW: [], fieldPanels: [], cat: '', rate: 14, min: 20, matCost: '',
  // Size rules: a front outside these (blank = no limit) takes the swap style instead, e.g. a short shaker drawer front becomes a slab.
  minW: '', maxW: '', minH: '', maxH: '', swap: '',
  // Two-piece doors: the rabbet the panel drops into from the back, and the play around the panel.
  recessW: 0.375, recessD: 0.375, panelGap: 0.0625,
  // 0.64.45: a bead line routed around the face (Provincial bead / Bead line border): how far in from the edge, and the
  // radius of the curved notch at the top and bottom corners (Provincial only).
  beadInset: 1.5, beadTopR: 2.5, beadBotR: 1,
  // 0.64.75: a Bevel inside edge (Shaker bevel): how far the bevel runs in from the frame, falling to the panel.
  bevelW: 0.25,
};
// Gallery groups in the door designer. A style with no category is placed by its shape.
const DOOR_CATS = [{ v: 'slab', l: 'Slab' }, { v: 'shaker', l: 'Shaker styles' }, { v: 'specialty', l: 'Specialty styles' }, { v: 'split', l: 'Split styles' }];
function doorCat(d) {
  if (d.cat && DOOR_CATS.some(c => c.v === d.cat)) return d.cat;
  if (d.type !== 'slab' && (d.midRails || d.midStiles || d.midRailsF || d.midStilesF)) return 'split';
  if (d.type === 'slab') return d.design === 'none' ? 'slab' : 'specialty';
  return d.panelType === 'flat' && d.design === 'none' && d.insideProfile === 'square' ? 'shaker' : 'specialty';
}
// 0.64.45 (Ayden 2026-11-30: "our doors need two options when selecting some customers like mitered doors vs the traditional
// doors ... default being traditional, only have these as an option when doors are marked as buyout"). Settings › Door joints,
// per job or room; only buyout doors with a frame take it (the shop's own doors are made one way).
const DOOR_JOINTS = [{ v: 'cope', l: 'Traditional (cope and stick)' }, { v: 'miter', l: 'Mitered' }];
// 0.64.47 (Ayden 2026-11-30: "i also need a way of swapping grain on everything to horizontal"): Settings › Grain, per job or
// room. Horizontal turns the grain across on every door, drawer front, false front and applied panel (slabs: the whole face;
// framed: the panels), in the drawings and on the bought door orders (Bywater Face, order form Panel face).
const GRAIN_DIRS = [{ v: 'vert', l: 'Vertical (up and down)' }, { v: 'horiz', l: 'Horizontal (across)' }];
const grainH = c => cabSet(c, 'grainDir') === 'horiz';
const DOOR_SOURCES = [{ v: 'make', l: 'Made in shop (cut list and CNC)' }, { v: 'buyout', l: 'Buyout (ordered from a door maker)' }];
const VENDOR_HINGE = [{ v: 'none', l: 'None' }, { v: 'bored', l: 'Door maker bores the cups' }];
// How buyout doors are exported (S.doorExport): Bywater's CSV import, or the door maker order form layout.
const DOOR_EXPORTS = [{ v: 'bywater', l: 'Bywater' }, { v: 'form', l: 'Order form' }];
const doorExportOf = s => DOOR_EXPORTS.some(x => x.v === s.doorExport) ? s.doorExport : 'bywater';
// Bywater's dropdown values, letter for letter (their import fails on anything else). First of each list is the shop standard.
const BYWATER = {
  // 0.64.286: glass doors (every opening see-through) go on as Bywater's Glass Ready products, panel profile cut for glass.
  product: ['Engineered Panel', 'Hardwood Slab', '5 Piece Melamine', 'Glass Ready', 'Glass Ready - Mullions'],
  folder: ['Left'],
  wood: ['Oak White', 'Oak White (Rift)', 'Oak White (Qtr Sawn)', 'Oak White (Rustic)', 'Oak Red', 'Oak Red (Rift)', 'Maple', 'Maple Soft (Paint Grade)', 'Alder', 'Alder (Rustic)', 'Black Walnut', 'Cherry', 'Hickory Calico', 'Poplar', 'Sapele',
    // Bywater's melamine colors (5 Piece Melamine), letter for letter from their order page 2026-11-18.
    'Pearl White 043', 'Polar White', 'White', 'Drift Loud G92', 'Gregio Notte G86', 'Gregio Pine W29', 'Morning Fog 596', 'Natural Elm 574', 'Natural Rustik G88', 'Takase Teak 529', 'Midnight Run L39', 'Natural Halifax Oak H1180 ST37', 'Vicenza Oak', 'Fog Grey KMD722', 'Natural Maple KMD748', 'Willow Velvet', 'Non Stocked Color (Additional charges will be added)'],
  face: ['Vertical Grain', 'Horizontal Grain', 'V-Groove 2" Apart', '1/8" Square Groove 2" Apart'],
  profile: ['P4- 1/4" Flat Panel', 'P3- 3/8" Flat Panel', 'P2- 4 Step', 'P5- Scoop', 'P27- Ogee', 'Cut for Glass', 'Glass Mullions', 'P14- 1-1/4" Step Bevel'],
  panel: ['1/4" Oak White Veneer', '1/4" MDF No Veneer', '3/8" MDF No Veneer', '3/4" HDM No Veneer', '1/4" Oak White (Rift) Veneer', '1/4" Maple Veneer',
    // 0.64.108: a veneer panel to match each wood, letter for letter from Bywater's Engineered Panel form 2026-12-01.
    '1/4" Oak White (Rustic) Veneer', '1/4" Oak White (Qtr Sawn) Veneer', '1/4" Oak Red Veneer', '1/4" Oak Red (Rift) Veneer', '1/4" Alder Veneer', '1/4" Alder (Rustic) Veneer',
    '1/4" Black Walnut Veneer', '1/4" Cherry Veneer', '1/4" Hickory Calico Veneer', '1/4" Sapele Veneer'],
  sr: ['SR3- Square', 'SR1- 1/4" Bead', 'SR4- Bevel', 'SR6- Centered Square', 'SR22- Inverted Square', 'SR24- Step Bevel', 'SR25- 3/4" Drop Bevel', 'SR26- Bevel Deep'],
  edge: ['E2- None', 'E4- Eased Top', 'E5- 1/4" Bevel', 'E7- 1/4" Round', 'E18- 1/8" Radius'],
};
const DOOR_TYPES = [{ v: 'slab', l: 'Slab (one flat piece)' }, { v: 'routed', l: 'One-piece routed (CNC carves the frame look)' }, { v: 'twopiece', l: 'Two-piece (CNC cuts the 3/4 frame, separate recessed panel)' }, { v: 'fivepiece', l: 'Stiles and rails with a separate panel' }];
// Doors whose frame is cut from one sheet on the CNC.
const cncFramed = ds => ds.type === 'routed' || ds.type === 'twopiece';
/* 0.64.280 (Ayden 2026-12-07: "allow me to change the panels if i wanted to, to like cut through and glass and whatever i want";
   "i want to be able to swap doors to glass when i want or whatever i want"). What can fill an opening: a panel, nothing
   (cut through and open), or an inlay: a bought piece set into a rabbet from the back (glass of every kind, metal mesh, cane).
   Inlays are priced per sq ft of the opening (Settings › Shop › Glass and inserts; these are only the starting numbers) and go
   on the hardware list by size. fill/line = the 2D drawing, c3/op/rough = the 3D look. */
const INLAYS = {
  glass: { l: 'Clear glass', bom: 'Glass', rate: 12, fill: '#cfe3ec', c3: 0xbcd9e8, op: 0.3, rough: 0.05 },
  frosted: { l: 'Frosted glass', bom: 'Frosted glass', rate: 16, fill: '#e6eef1', c3: 0xeef4f6, op: 0.82, rough: 0.6 },
  seeded: { l: 'Seeded glass (bubbles)', bom: 'Seeded glass', rate: 24, fill: '#d6e6e4', c3: 0xcfe2df, op: 0.38, rough: 0.12, dots: 1 },
  reeded: { l: 'Reeded (fluted) glass', bom: 'Reeded glass', rate: 28, fill: '#dbe8ee', c3: 0xdde9ee, op: 0.62, rough: 0.3, flutes: 1 },
  mesh: { l: 'Metal mesh (grille)', bom: 'Metal mesh', rate: 30, fill: '#8d8f8c', c3: 0x7b7d7a, op: 0.75, rough: 0.45, metal: 1, grid: 1 },
  cane: { l: 'Cane webbing', bom: 'Cane webbing', rate: 14, fill: '#d8bf8a', c3: 0xc9ab70, op: 0.9, rough: 0.8, grid: 1 },
};
const isInlay = pt => !!INLAYS[pt];
const isGlassPt = pt => pt === 'glass' || pt === 'frosted' || pt === 'seeded' || pt === 'reeded';
// Cut through the door: nothing solid in the opening (an inlay or nothing at all).
const seeThruPt = pt => isInlay(pt) || pt === 'open';
// A style (after any swap) with an inlay in any opening: you see into the cabinet through it.
const dsHasInlay = ds => !!ds && ds.type !== 'slab' && (isInlay(ds.panelType) || (ds.fieldPanels || []).some(isInlay));
const PANEL_TYPES = [{ v: 'flat', l: 'Flat panel' }, { v: 'raised', l: 'Raised panel' }, { v: 'insert', l: 'Separate panel (set in from the back)' },
  ...Object.entries(INLAYS).map(([v, o]) => ({ v, l: o.l })), { v: 'open', l: 'Open (cut through, nothing in it)' }];
// The shape of an opening: square (the opening itself) or a shape cut inside it (the frame fills the rest).
// 'custom' = the style's own points (cutPts), in % of the opening across and up from its bottom left corner.
const CUT_SHAPES = [{ v: '', l: 'Square (the whole opening)' }, { v: 'arch', l: 'Arch top' }, { v: 'cathedral', l: 'Cathedral (pointed top)' }, { v: 'round', l: 'Circle' },
  { v: 'oval', l: 'Oval' }, { v: 'diamond', l: 'Diamond' }, { v: 'octagon', l: 'Octagon' }, { v: 'custom', l: 'My own shape (points)' }];
// The quick swap on one door, an opening or a whole cabinet's doors (Panel pick): keep the style's panels, a solid panel,
// or any see-through fill. A style is a shape; this only changes what is in its openings, so no extra styles get made.
const PANEL_SWAPS = [{ v: '', l: 'As the style' }, { v: 'solid', l: 'Solid panel' }, ...PANEL_TYPES.filter(p => seeThruPt(p.v))];
const PANEL_DESIGNS = [{ v: 'none', l: 'Plain' }, { v: 'vgroove', l: 'Vertical V-grooves' }, { v: 'hgroove', l: 'Horizontal V-grooves' }, { v: 'beadboard', l: 'Beadboard' }, { v: 'xbrace', l: 'X brace (farmhouse)' },
  { v: 'provincial', l: 'French Provincial bead (curved corners)' }, { v: 'beadline', l: 'Bead line border' }];
const EDGE_PROFILES = [{ v: 'square', l: 'Square' }, { v: 'eased', l: 'Eased' }, { v: 'bevel', l: 'Bevel' }, { v: 'roundover', l: 'Roundover' }, { v: 'ogee', l: 'Ogee' }];
const DOOR_PRESETS = [
  { id: 'shaker', name: 'Shaker', type: 'routed', stile: 2.25, rail: 2.25, panelType: 'flat', design: 'none' },
  { id: 'raised', name: 'Raised panel', type: 'fivepiece', stile: 2.5, rail: 2.5, panelType: 'raised', raiseW: 1.75, insideProfile: 'ogee', edgeProfile: 'roundover' },
  { id: 'glass', name: 'Glass shaker', type: 'fivepiece', stile: 2.25, rail: 2.25, panelType: 'glass' },
  { id: 'vslab', name: 'V-groove slab', type: 'slab', design: 'vgroove', grooveSpacing: 3 },
  { id: 'bead', name: 'Beadboard shaker', type: 'routed', stile: 2.5, rail: 2.5, panelType: 'flat', design: 'beadboard', grooveSpacing: 1.5 },
  { id: 'twopanel', name: 'Two-panel shaker', type: 'routed', stile: 2.25, rail: 2.25, midRails: 1, panelType: 'flat' },
  { id: 'threepanel', name: 'Three-panel shaker', type: 'routed', stile: 2.25, rail: 2.25, midRails: 2, panelType: 'flat' },
  { id: 'toplite', name: 'Short top panel shaker', type: 'routed', stile: 2.25, rail: 2.25, midRails: 1, panelType: 'flat', splitH: ['H/4', ''] },
  { id: 'twopc', name: 'Two-piece shaker (3/8 HDF panel)', type: 'twopiece', stile: 2.25, rail: 2.25, panelType: 'flat', panelMat: 'm-hdf38' },
  { id: 'shbevel', name: 'Shaker bevel', type: 'twopiece', stile: 2.5, rail: 2.5, panelType: 'flat', design: 'none', insideProfile: 'bevel', bevelW: 0.25, panelMat: 'm-hdf38', recessW: 0.8125, recessD: 0.375, cncGroup: '60' },
  { id: 'pair', name: 'Two-wide shaker', type: 'routed', stile: 2.25, rail: 2.25, midStiles: 1, panelType: 'flat' },
  { id: 'farm', name: 'Farmhouse X', type: 'fivepiece', stile: 3, rail: 3, panelType: 'flat', design: 'xbrace', grooveW: 2 },
  { id: 'prov', name: 'French Provincial', type: 'slab', design: 'provincial', beadInset: 1.5, beadTopR: 2.5, beadBotR: 1, grooveW: 0.1875, grooveDepth: 0.125, edgeProfile: 'eased' },
  { id: 'beadline', name: 'Bead line drawer front', type: 'slab', design: 'beadline', beadInset: 1, grooveW: 0.1875, grooveDepth: 0.125, edgeProfile: 'eased' },
];
// Inserts that fill a door opening, so it can't also have adjustable shelves.
const SHELF_BLOCKERS = ['rollout', 'rotray', 'roshelf', 'traydiv', 'trash', 'lazy', 'pullout'];
const insertType = id => INSERT_TYPES.find(t => t.id === id) || INSERT_TYPES[INSERT_TYPES.length - 1];
// 0.64.386 (Ayden 2026-12-14, Argil (2) Butlers Pantry: two Wolf warming drawers charged $60 each as Mozaik "other"
// inserts: "then remove the 120"): an accessory named for an appliance (a maker like Wolf, Sub-Zero, Miele, or a kind
// like warming drawer, microwave, wine cooler) is the client's appliance in the opening, not something the shop sells.
// It stays on the hardware list by name, at $0, and the Quote check does not ask for its cost.
const APPLIANCE_RE = /\b(wolf|sub-?zero|miele|thermador|bosch|viking|monogram|kitchenaid|jenn-?air|frigidaire|samsung|lg|fisher\s*(&|and)?\s*paykel|dacor|bertazzoni|u-line|zline|sharp|whirlpool|electrolux|speed\s*queen|ge\s+(profile|cafe|café|appliances)|caf[eé]\s+appliances|true\s+residential|perlick|marvel|scotsman|asko|gaggenau|la\s*cornue|bluestar|smeg)\b|warming\s+drawer|microwave|\boven\b|refrigerat|\bfridge\b|\bfreezer\b|dish\s*washer|ice\s*maker|wine\s*(cooler|fridge|column)|beverage\s*(center|cooler|fridge)|coffee\s*(system|maker|machine)|\bwasher\b|\bdryer\b|cook\s*top|\brange\b|hood\s*(insert|liner|blower)/i;
const isApplianceName = n => APPLIANCE_RE.test(String(n || ''));
const HW_KINDS = [['slide', 'Drawer slides'], ['hinge', 'Hinges'], ['pull', 'Pulls and knobs'], ['shelfpin', 'Shelf pins'], ['joint', 'Joint templates'], ['leg', 'Legs'], ['rod', 'Closet rods'], ['grill', 'Door grills and screens'], ['other', 'Other hardware']];
// 0.64.395 (Ayden 2026-12-12/14, Argil (2) Master Closet: "plain wood rods, any wood, $4 a ft"; Hardware Resources sells only
// metal ones): closet rods are hardware priced by the foot (perFt). The job's or room's Closet rods pick (Settings ›
// Templates and hardware › Cabinet and panels) is the rod every closet rod in it is: a Closet rod insert and a Mozaik
// closet product's metal ClosetRod alike, each listed with its length (rodBomName) and priced length x perFt (hwLibCost).
const CLOSET_RODS = [
  { id: 'hw-rod-wood', kind: 'rod', name: 'Wood closet rod', perFt: 4, flange: 'hw-flange-round' },
  { id: 'hw-rod-metal', kind: 'rod', name: 'Metal closet rod (Hardware Resources)', perFt: '', flange: 'hw-flange-oval' },
];
// 0.64.473 (Ayden 2026-12-16): what holds a Sheppard bracket shelf up (mozprod.js shelfHold): its Sheppard metal bracket,
// priced by backplate length (prices by size, none given yet), or a wood ladder at $30.
// 0.64.493: Sheppard 1 1/2" Hollow Shelf Floating Bracket list prices by width, read 2026-12-16 on sheppardbrackets.com, with the
// support rods by the shelf's depth (mozprod.js sheppardRod): 9" rods (same price as 6") and 4" rods. Their widest is 70", so
// 82" has no price.
const SHEPPARD_PRICES = { 10: 41, 16: 50, 22: 55, 28: 64, 34: 68, 40: 95, 46: 101, 58: 122, 70: 143 };
const SHEPPARD_PRICES4 = { 10: 34, 16: 43, 22: 50, 28: 58, 34: 62, 40: 88, 46: 95, 58: 116, 70: 135 };
// 0.64.595 (Ayden 2026-12-19, Covered Bridge bench: secret drawers "like push to open but dont look obvious"): push to open
// in place of a pull. Picked like any pull (cabinet, door template, or one opening on the Face tab): nothing is drawn or
// drilled on the front, and the front's one push latch goes on the hardware list at its price (an estimate to start:
// Blum TIP-ON for TANDEM, which runs on TANDEM slides without soft close; change it in Edit prices › Hardware).
const PUSH_OPEN = { id: 'hw-push', kind: 'pull', cost: 15, name: 'Push to open, no pull (Blum TIP-ON)', ccMM: 0, lengthMM: 0, holeDiaMM: 0, finish: '#2b2b2b', push: true };
const SHELF_HOLDERS = [
  { id: 'hw-sheppard', kind: 'other', name: 'Sheppard metal bracket', sizes: [10, 16, 22, 28, 34, 40, 46, 58, 70, 82], prices: { ...SHEPPARD_PRICES }, rodPrices: { 4: { ...SHEPPARD_PRICES4 }, 9: { ...SHEPPARD_PRICES } } },
  { id: 'hw-ladder', kind: 'other', name: 'Wood ladder bracket', cost: 30 },
];
const rodBomName = (h, L) => `${h.name}, ${fmtLen(L)}"`;
// The length back out of a rod line (inches), or null when the line is not this rod's.
function rodBomLen(h, k) { const pre = h.name + ', '; if (!k.startsWith(pre) || !k.endsWith('"')) return null; const v = parseLen(k.slice(pre.length, -1)); return isFinite(v) && v > 0 ? v : null; }
// Joint templates: how the box is fastened together. Female holes go in the face of the side (or the panel a divider lands on),
// male holes in the end of the panel that butts into it. A depth of 0 drills through. Sizes are inches.
const JOINT_LOC = { front: 2, back: 2, maxGap: 8 };
// 0.55.17 (Ayden 2026-11-09): sides into the bottom take 3 confirmats, front, middle and back, not 4 or 5. Spaced up to
// 12" apart, so a 24" deep base gets 3, a 12" wall cabinet keeps 2 and only a bottom over 28" between the end holes gets 4.
const JT_BOTTOM3 = { mode: 'gap', front: 2, back: 2, maxGap: 12, none: false };
const JT_SCREW = { id: 'jt-screw', kind: 'joint', name: 'Screws', cost: 0.03, applies: { Base: true, Wall: true, Tall: true, fin: false, unfin: true }, fastener: 'screw',
  female: { dia: 0.1969, depth: 0 }, male: { dia: 0, depth: 0 }, breakDado: 0,
  ends: { ...JOINT_LOC }, dividers: { ...JOINT_LOC }, stretchers: { n: 2 }, types: { bottom: { ...JT_BOTTOM3 } } };
function defaultJoints() {
  return [
    { id: 'jt-confirmat', kind: 'joint', name: 'Confirmat', cost: 0.03, applies: { Base: true, Wall: true, Tall: true, fin: false, unfin: true },
      female: { dia: 0.1969, depth: 0 }, male: { dia: 0.1969, depth: 1.75, center: true }, breakDado: 0,
      ends: { ...JOINT_LOC }, dividers: { ...JOINT_LOC }, stretchers: { n: 2 }, types: { bottom: { ...JT_BOTTOM3 } } },
    // 0.55.21 (Ayden 2026-11-09): screws laid out like the confirmats, with the 5 mm hole through the side as the guide hole
    // and no edge hole (his CNC has no edge drilling); a pilot can be set on the template.
    { ...clone(JT_SCREW) },
    { id: 'jt-dowel', kind: 'joint', name: 'Dowels', cost: 0, applies: { Base: true, Wall: true, Tall: true, fin: true, unfin: false },
      female: { dia: 0.315, depth: 0.5003 }, male: { dia: 0.315, depth: 1, center: true }, breakDado: 1,
      ends: { front: 2, back: 2, maxGap: 6 }, dividers: { front: 2, back: 2, maxGap: 6 }, stretchers: { n: 2 } },
  ];
}
// Easy assembly joint templates (0.55.8) for the "Easy assembly (test)" product library. Unfinished ends: tab and slot
// (joints2.js), only outline cuts and cuts through the sheet so cutting depth can't change the fit; the bottom with its feet
// runs under the side and the stretchers over it. Finished ends: dowels, the side runs past the bottom so nothing shows.
function easyJoints() {
  return [
    { id: 'jt-easy-u', kind: 'joint', name: 'Easy assembly: tab and slot', cost: 0.03, applies: { Base: true, Wall: true, Tall: true, fin: false, unfin: true }, fastener: 'tabslot', breakDado: 0,
      female: { dia: 0.1969, depth: 0 }, male: { dia: 0.1969, depth: 1.75, center: true }, ends: { ...JOINT_LOC }, dividers: { ...JOINT_LOC }, stretchers: { n: 2 } },
    // Finished ends get the same tabs and notches (0.55.23, Ayden: one side came out with no cuts), but blind dowel holes
    // instead of confirmats, so nothing shows on the finished face. A wall cabinet's bottom still only gets dowels.
    { id: 'jt-easy-f', kind: 'joint', name: 'Easy assembly: tab and slot (finished ends)', cost: 0, applies: { Base: true, Wall: true, Tall: true, fin: true, unfin: false }, fastener: 'tabslot', breakDado: 1,
      female: { dia: 0.315, depth: 0.5003 }, male: { dia: 0.315, depth: 1, center: true }, ends: { front: 2, back: 2, maxGap: 6 }, dividers: { front: 2, back: 2, maxGap: 6 }, stretchers: { n: 2 } },
  ];
}
// Jobs that opened the 0.55.7 test library have the rabbet versions; those are swapped for these.
function ensureEasyJoints(s) {
  if (!Array.isArray(s.hardware)) return;
  easyJoints().forEach(j => { const i = s.hardware.findIndex(h => h.id === j.id), o = s.hardware[i];
    // Older versions: the 0.55.7 rabbet ones, and the dowels-only finished end template from before 0.55.23.
    if (i < 0) s.hardware.push(j); else if (o.fastener === 'ledge' || (j.id === 'jt-easy-f' && !o.fastener && o.name === 'Easy assembly: dowels (finished ends)')) s.hardware[i] = j; });
}
// The test library is a copy of My library whose products use the easy assembly joints. My library is not changed.
function easyLibItems() {
  const main = (S.libSet || 'main') === 'main' ? S.library : ((S.libSets || {}).main || []);
  return clone(main).map(l => ({ ...l, id: 'ea-' + l.id, jointU: 'jt-easy-u', jointF: 'jt-easy-f' }));
}
// Leg layout like Mozaik's Legs tab. Insets are from the outside of the cabinet: toe (front), finished end, unfinished end, back.
const LEG_DEF = { inToe: 3.9685, inFin: 2.1969, inUnfin: 1.4094, inBack: 3.9685, maxSep: 0, noBack: false, holeDia: 0.3937, holeDepth: 0.4724, width: 2.2441, depth: 2.5827 };
// Ayden's shop hardware, copied from his Mozaik exports (2026-11-02): Blum CLIP top BLUMOTION with the old plate, 71B35xx
// full overlay, drilling two 8 mm dowels beside the cup; hinges 4" from the door ends, at most 36" apart.
const CLIPTOP_MOZAIK = { kind: 'hinge', name: 'Blum CLIP top BLUMOTION 110° full overlay', cupDiaMM: 35, cupDepthMM: 13, cupEdgeMM: 3,
  cupExtra: [{ dx: -22.5, dy: 9.5, dia: 8, depth: 13 }, { dx: 22.5, dy: 9.5, dia: 8, depth: 13 }],
  plateHoles: [{ dz: -16, y: 37, dia: 5, depth: 12.7 }, { dz: 16, y: 37, dia: 5, depth: 12.7 }], max2: 42, max3: 80, cost: 3.5, plateCost: 1 };
// 0.64.718 (Ayden 2026-12-28, the pricing check's $0 hardware): his real costs, Würth Louis item numbers. The hinges drill like
// his CLIP top (same 35 mm cup and plate holes); the diagonal soft-close is the one corner cabinets list (corner.js
// cornerHinge). Plates, the 170° soft-close add-on and the closet rod flanges are Other hardware at their cost; a face frame
// hinge's plate line costs the center-mount plate (hwLibCost), a closet rod's flanges the rod's own pick (rod.flange).
const HINGE_DRILL = () => { const { cupDiaMM, cupDepthMM, cupEdgeMM, cupExtra, plateHoles, max2, max3 } = clone(CLIPTOP_MOZAIK); return { cupDiaMM, cupDepthMM, cupEdgeMM, cupExtra, plateHoles, max2, max3 }; };
const HW_1228 = () => [
  { id: 'hw-blum-diag45', kind: 'hinge', name: 'Blum CLIP top BLUMOTION 110° diagonal 45°', partNo: 'B79B3598', cost: 8.26, plateCost: 1.05, maker: 'Blum', seller: 'Würth Louis', notes: '+45° diagonal corner hinge, soft-close. Plate B175H710.', ...HINGE_DRILL() },
  { id: 'hw-blum-diag45t', kind: 'hinge', name: 'Blum CLIP top diagonal 45°, self-closing', partNo: 'B79T558', cost: 5.10, plateCost: 1.05, maker: 'Blum', seller: 'Würth Louis', notes: '+45° diagonal corner hinge, self-closing. $5.00 for 50+. Plate B175H710.', ...HINGE_DRILL() },
  { id: 'hw-blum-170', kind: 'hinge', name: 'Blum CLIP top 170°, screw-on', partNo: 'B71T655', cost: 4.34, plateCost: 1.05, addOn: 'hw-blum-170sc', maker: 'Blum', seller: 'Würth Louis', notes: '$4.28 for 25+. Soft-close add-on B973A6000 $4.08 (its own line). Plate B175H710.', ...HINGE_DRILL() },
  { id: 'hw-blum-155', kind: 'hinge', name: 'Blum CLIP top BLUMOTION 155°', partNo: 'B71B755', cost: 8.46, plateCost: 1.05, maker: 'Blum', seller: 'Würth Louis', notes: 'Soft-close built in. Plate B175H710.', ...HINGE_DRILL() },
  { id: 'hw-blum-170sc', kind: 'other', name: 'Blum soft-close add-on for the 170° hinge', partNo: 'B973A6000', cost: 4.08, maker: 'Blum', seller: 'Würth Louis' },
  { id: 'hw-blum-plate0', kind: 'other', name: 'Blum hinge plate, frameless, 0mm', partNo: 'B175H710', cost: 1.05, maker: 'Blum', seller: 'Würth Louis', notes: '$1.02 for 100+.' },
  { id: 'hw-blum-ffplate', kind: 'other', name: 'Blum face frame plate, center-mount, 3mm', partNo: 'B175L6030.21', cost: 0.70, maker: 'Blum', seller: 'Würth Louis' },
  { id: 'hw-blum-ffcam', kind: 'other', name: 'Blum face frame plate, cam-adjustable, 0mm', partNo: 'B175H6000', cost: 0.99, maker: 'Blum', seller: 'Würth Louis' },
  { id: 'hw-flange-oval', kind: 'other', name: 'Closet rod flange, oval, chrome', partNo: 'FUTOVS-CH', cost: 0.38, seller: 'Würth Louis' },
  { id: 'hw-flange-round', kind: 'other', name: 'Closet rod flange, round 1-5/16", chrome', partNo: 'YYFLANGE-5C-CH', cost: 2.75, seller: 'Würth Louis' },
];
// 0.64.185: the inset version for Frameless inset cabinets (faceframe.js). Same cup and dowels; the plate holes are 37 mm
// back from the door's inside face, so on the cabinet side they land 37 mm + the door's thickness from the front edge.
const CLIPTOP_INSET = { ...CLIPTOP_MOZAIK, name: 'Blum CLIP top BLUMOTION 110° inset (71B3750)', inset: true };
// Hafele Axilo 78 square screw-in leg: centre 39.5 mm in from the toe skin, ends and back; four 5 mm marks per leg on
// a 64 mm square, offset 13 mm toward the cabinet's middle; at most 34" apart; $2 each (Ayden 2026-11-19: pays $1.60, rounded up).
const AXILO78_MOZAIK = { kind: 'leg', name: 'Hafele Axilo 78 square screw-in', feet: true, inToe: 5.3151, inFin: 2.3151, inUnfin: 2.3051, inBack: 4, maxSep: 34,
  noBack: false, holeDia: 0.1969, holeDepth: 0.0394, width: 4.1339, depth: 3.1102, holesMM: [{ x: -19, y: 32 }, { x: 45, y: 32 }, { x: 45, y: -32 }, { x: -19, y: -32 }], cost: 2 };
// Older saves get the joint templates, real legs and the job's picks.
function ensureJoinery(s) {
  if (!Array.isArray(s.hardware)) return s;
  if (!s.hardware.some(h => h.kind === 'joint')) s.hardware.push(...defaultJoints());
  s.hardware.forEach(h => { if (h.feet && h.kind !== 'leg') { h.kind = 'leg'; } if (h.kind === 'leg') { h.feet = true; Object.entries(LEG_DEF).forEach(([k, v]) => { if (!(k in h)) h[k] = v; }); } });
  if (!s.hardware.some(h => h.kind === 'leg')) s.hardware.push({ id: 'hw-leg', kind: 'leg', feet: true, name: 'Adjustable cabinet leg', ...LEG_DEF });
  const d = s.job && s.job.defaults; if (d) {
    const js = s.hardware.filter(h => h.kind === 'joint');
    if (!d.jointU) d.jointU = (js.find(h => h.applies && h.applies.unfin) || js[0]).id;
    if (!d.jointF) d.jointF = (js.find(h => h.applies && h.applies.fin) || js[0]).id;
    if (!d.leg) d.leg = s.hardware.find(h => h.kind === 'leg').id;
  }
  return s;
}

/* ---------- Sample job ---------- */
// A straight cut from (x1, y1) to (x2, y2) cut back to the part's rectangle 0..L by 0..W (Liang-Barsky), or null when none
// of it is on the part. A groove can't run past the end of its part: the bit would go on into the part next to it on the sheet.
function clipSegRect(x1, y1, x2, y2, L, W) {
  let a = 0, b = 1; const dx = x2 - x1, dy = y2 - y1;
  for (const [p, q] of [[-dx, x1], [dx, L - x1], [-dy, y1], [dy, W - y1]]) {
    if (Math.abs(p) < 1e-12) { if (q < -1e-9) return null; continue; }
    const r = q / p; if (p < 0) { if (r > b) return null; if (r > a) a = r; } else { if (r < a) return null; if (r < b) b = r; }
  }
  if (b - a < 1e-9) return null;
  return [x1 + dx * a, y1 + dy * a, x1 + dx * b, y1 + dy * b];
}
// 0.63.46: base molding along the floor at the bottom of base and tall cabinets (c.baseMold).
const BASE_MOLD_DEF = { id: 'mo-base', name: '4" base molding', profile: 'base', h: 4, d: 0.75, fill: false, mat: 'm-mdf', base: true };
function seed() {
  const lib = (id, name, cat, w, h, d, elev, rows, params, construction) => ({ id, name, cat, w, h, d, elev, rows, params, construction: construction || defaultConstruction(cat) });
  const S = {
    v: 3,
    job: {
      name: 'Sample house', customer: '', notes: '', wallThick: 4.5, wallHeight: 96,
      params: { ...SHOP_PARAMS },
      defaults: { cabMatT: 'mt-maple', drawerMatT: 'dt-bb58', doorT: 'door-shaker', pull: '', slide: 'hw-563h', hinge: 'hw-cliptop', shelfpin: 'hw-pin5', panelStyle: 'p-routed', countertop: 'top-quartz', molding: 'mo-crown', partT: 'pt-std' },
    },
    materials: [
      { id: 'm-ply', name: 'Ply 3/4 (prefinished)', kind: 'sheet', thick: 0.71875, sheetW: 49, sheetL: 97, grain: true, cost: 118, color: '#e6d3b3', texture: null, procedural: 'maple', texScale: 24 },
      { id: 'm-back', name: 'Ply 1/4 (prefinished)', kind: 'sheet', thick: 0.25, sheetW: 49, sheetL: 97, grain: true, cost: 52, color: '#e9d8bb', texture: null, procedural: 'maple', texScale: 24 },
      { id: 'm-bb', name: '5/8 Baltic Birch', kind: 'sheet', thick: 0.625, sheetW: 49, sheetL: 96, grain: false, cost: 74, color: '#eadcc0', texture: null, procedural: 'birch', texScale: 18 },
      { id: 'm-bb12', name: '1/2 Baltic Birch', kind: 'sheet', thick: 0.5, sheetW: 49, sheetL: 96, grain: false, cost: 62, color: '#eadcc0', texture: null, procedural: 'birch', texScale: 18 },
      { id: 'm-bot', name: '1/4 Baltic Birch', kind: 'sheet', thick: 0.25, sheetW: 49, sheetL: 96, grain: false, cost: 36, color: '#eadcc0', texture: null, procedural: 'birch', texScale: 18 },
      { id: 'm-mdf', name: '3/4 MDF (paint grade)', kind: 'sheet', thick: 0.75, sheetW: 49, sheetL: 97, grain: false, cost: 46, color: '#f1f0ec', texture: null, procedural: null, texScale: 24 },
      { id: 'm-hdf38', name: '3/8 HDF (door panels)', kind: 'sheet', thick: 0.375, sheetW: 49, sheetL: 97, grain: false, cost: 38, color: '#b89a74', texture: null, procedural: null, texScale: 24 },
      { id: 'm-mdf-sage', name: '3/4 MDF painted sage', kind: 'sheet', thick: 0.75, sheetW: 49, sheetL: 97, grain: false, cost: 46, color: '#8f9f86', texture: null, procedural: null, texScale: 24 },
      { id: 'm-wo', name: 'Rift White Oak Veneer 3/4', kind: 'sheet', thick: 0.75, sheetW: 49, sheetL: 97, grain: true, cost: 168, color: '#c9a77a', texture: null, procedural: 'oak', texScale: 30 },
      { id: 'm-quartz', name: '3 cm Quartz, white', kind: 'top', thick: 1.1875, sheetW: 63, sheetL: 120, grain: false, cost: 1400, color: '#f2f1ee', texture: null, procedural: 'stone', texScale: 40 },
      { id: 'm-lam', name: 'Laminate top', kind: 'top', thick: 1.5, sheetW: 25.5, sheetL: 144, grain: false, cost: 190, color: '#7c7468', texture: null, procedural: null, texScale: 24 },
      { id: 'm-butcher', name: 'Maple butcher block', kind: 'top', thick: 1.5, sheetW: 25, sheetL: 120, grain: true, cost: 420, color: '#d6b07c', texture: null, procedural: 'maple', texScale: 24 },
    ],
    matTemplates: {
      cabinet: [
        { id: 'mt-maple', name: 'Prefinished ply cabinet', carcass: 'm-ply', back: 'm-back', shelf: 'm-ply', toeKick: 'm-ply' },
        { id: 'mt-oak', name: 'White oak cabinet (furniture grade)', carcass: 'm-wo', back: 'm-back', shelf: 'm-wo', toeKick: 'm-wo' },
      ],
      drawer: [
        { id: 'dt-bb58', name: '5/8 Baltic birch boxes', sides: 'm-bb', bottom: 'm-bot' },
        { id: 'dt-bb12', name: '1/2 Baltic birch boxes', sides: 'm-bb12', bottom: 'm-bot' },
      ],
    },
    doorStyles: [
      { id: 'd-slab-wo', name: 'Slab, white oak', type: 'slab', mat: 'm-wo', stile: 0, rail: 0, pocketDepth: 0, tenon: 0, panelMat: 'm-back' },
      { id: 'd-rshaker', name: 'Routed shaker (one-piece MDF)', type: 'routed', mat: 'm-mdf', stile: 2.25, rail: 2.25, pocketDepth: 0.25, tenon: 0, panelMat: 'm-back' },
      { id: 'd-5pc', name: '5-piece shaker, white oak', type: 'fivepiece', mat: 'm-wo', stile: 2.25, rail: 2.25, pocketDepth: 0, tenon: 0.375, panelMat: 'm-back' },
      { id: 'd-raised', name: 'Raised panel, white oak', type: 'fivepiece', mat: 'm-wo', stile: 2.5, rail: 2.5, pocketDepth: 0, tenon: 0.375, panelMat: 'm-wo', panelType: 'raised', raiseW: 1.75, insideProfile: 'ogee', edgeProfile: 'roundover' },
      { id: 'd-vslab', name: 'V-groove slab, paint grade', type: 'slab', mat: 'm-mdf', stile: 0, rail: 0, pocketDepth: 0, tenon: 0, panelMat: 'm-back', design: 'vgroove', grooveSpacing: 3, grooveW: 0.25, grooveDepth: 0.125 },
    ],
    doorTemplates: [
      { id: 'door-shaker', name: 'Shaker, paint grade', door: 'd-rshaker', drawer: 'd-rshaker', falseFront: 'd-slab-wo', minFrameHeight: 7, pull: 'hw-pull128', drawerPull: 'hw-pull128', pullFromEdge: 2, pullFromEnd: 3, drawerPullFromTop: 0 },
      { id: 'door-oak', name: 'Rift oak slab', door: 'd-slab-wo', drawer: 'd-slab-wo', falseFront: 'd-slab-wo', minFrameHeight: 99, pull: 'hw-pull96', drawerPull: 'hw-pull96', pullFromEdge: 2, pullFromEnd: 3, drawerPullFromTop: 2 },
      { id: 'door-5pc', name: '5-piece oak, slab drawers', door: 'd-5pc', drawer: 'd-slab-wo', falseFront: 'd-slab-wo', minFrameHeight: 99, pull: 'hw-knob', drawerPull: 'hw-pull128', pullFromEdge: 2, pullFromEnd: 3, drawerPullFromTop: 0 },
    ],
    panels: [
      { id: 'p-flat', name: 'Flat end panel, oak', type: 'flat', mat: 'm-wo', frontOverhang: 0.875, scribe: 0.5, toFloor: true, frame: 0, pocketDepth: 0 },
      { id: 'p-routed', name: 'Routed shaker end', type: 'routed', mat: 'm-mdf', frontOverhang: 0.875, scribe: 0.5, toFloor: true, frame: 3, pocketDepth: 0.25 },
    ],
    hardware: [
      { id: 'hw-563h', ...clone(TANDEM_563H) },
      { id: 'hw-optima', ...clone(WURTH_OPTIMA) },
      { id: 'hw-ball', ...clone(HRMAX_303FU) },
      { id: 'hw-cliptop', ...clone(CLIPTOP_MOZAIK) },
      { id: 'hw-cliptop-inset', ...clone(CLIPTOP_INSET) },
      { id: 'hw-inserta', kind: 'hinge', name: 'Blum Clip Top Inserta 110° (press-in dowels)', cupDiaMM: 35, cupDepthMM: 13, cupEdgeMM: 5,
        cupExtra: [{ dx: -22.5, dy: 9.5, dia: 8, depth: 11.5 }, { dx: 22.5, dy: 9.5, dia: 8, depth: 11.5 }], plateHoles: [{ dz: -16, y: 37, dia: 5, depth: 12 }, { dz: 16, y: 37, dia: 5, depth: 12 }], max2: 40, max3: 60 },
      { id: 'hw-pull128', kind: 'pull', cost: 5, name: 'Bar pull 128 mm, matte black', ccMM: 128, lengthMM: 168, holeDiaMM: 5, finish: '#2b2b2b' },
      { id: 'hw-pull96', kind: 'pull', cost: 5, name: 'Bar pull 96 mm, brass', ccMM: 96, lengthMM: 136, holeDiaMM: 5, finish: '#b08d4f' },
      { id: 'hw-knob', kind: 'pull', cost: 5, name: 'Round knob 32 mm', ccMM: 0, lengthMM: 32, holeDiaMM: 5, finish: '#b08d4f' },
      { id: 'hw-notch', kind: 'pull', cost: 0, name: 'U finger notch 3" (cut in the front)', ccMM: 0, lengthMM: 76, notchMM: 44, holeDiaMM: 0, finish: '#34302b', notch: true },
      clone(PUSH_OPEN),
      { id: 'hw-pin5', kind: 'shelfpin', name: '5 mm shelf pin, System 32', pinDiaMM: 5, pinDepthMM: 10, pinSetbackMM: 37, pitchMM: 32 },
      { id: 'hw-leg', ...clone(AXILO78_MOZAIK) },
      ...CLOSET_RODS.map(clone),
      ...SHELF_HOLDERS.map(clone),
      ...HW_1228(),
      ...defaultJoints(),
    ],
    countertops: [
      { id: 'top-quartz', name: '3 cm quartz', mat: 'm-quartz', thick: 1.1875, frontOverhang: 1.5, endOverhang: 1, backsplash: 4 },
      { id: 'top-lam', name: 'Post-form laminate', mat: 'm-lam', thick: 1.5, frontOverhang: 1, endOverhang: 0.75, backsplash: 0 },
      { id: 'top-butcher', name: 'Maple butcher block', mat: 'm-butcher', thick: 1.5, frontOverhang: 1.25, endOverhang: 1, backsplash: 0 },
    ],
    moldings: [
      { id: 'mo-crown', name: '3 1/2" crown', profile: 'crown', h: 3.5, d: 2.25, fill: false, mat: 'm-mdf' },
      { id: 'mo-cove', name: '2" cove', profile: 'cove', h: 2, d: 1.25, fill: false, mat: 'm-mdf' },
      { id: 'mo-fill', name: 'Flat batten to ceiling', profile: 'flat', h: 6, d: 0.75, fill: true, mat: 'm-mdf' },
      { id: 'mo-light', name: 'Light rail 1 1/2"', profile: 'flat', h: 1.5, d: 0.75, fill: false, mat: 'm-mdf', bottom: true },
      clone(BASE_MOLD_DEF),
    ],
    library: [
      lib('b-1d1dr', 'Base 1 Door 1 Drawer', 'Base', 18, 34.5, 24, 0, FACE_PRESETS[2].rows, { shelfCount: 1 }),
      lib('b-2d1dr', 'Base 2 Door 1 Drawer', 'Base', 30, 34.5, 24, 0, FACE_PRESETS[3].rows, { shelfCount: 1 }),
      lib('b-3dr', 'Base 3 Drawer', 'Base', 18, 34.5, 24, 0, FACE_PRESETS[5].rows, { shelfCount: 0 }),
      lib('b-sink', 'Sink Base', 'Base', 36, 34.5, 24, 0, FACE_PRESETS[7].rows, { shelfCount: 0 }),
      lib('w-1d', 'Wall 1 Door', 'Wall', 18, 36, 12, 54, FACE_PRESETS[0].rows, { shelfCount: 2 }),
      lib('w-2d', 'Wall 2 Door', 'Wall', 30, 36, 12, 54, FACE_PRESETS[1].rows, { shelfCount: 2 }),
      lib('w-hood', 'Wall Hood Cabinet', 'Wall', 30, 18, 24, 66, FACE_PRESETS[1].rows, { shelfCount: 0 }),
      lib('t-pantry', 'Tall Pantry', 'Tall', 24, 90, 24, 0, FACE_PRESETS[9].rows, { shelfCount: 4 }),
      ...cornerLibItems(),
    ],
    rooms: [
      newRoom('r1', 'Kitchen', [
        { id: 'w1', x1: 0, y1: 96, x2: 0, y2: 0, thick: 4.5, height: 96 },
        { id: 'w2', x1: 0, y1: 0, x2: 150, y2: 0, thick: 4.5, height: 96 },
        { id: 'w3', x1: 150, y1: 0, x2: 150, y2: 120, thick: 4.5, height: 96 },
      ]),
      newRoom('r2', 'Laundry', [
        { id: 'w4', x1: 0, y1: 72, x2: 0, y2: 0, thick: 4.5, height: 96 },
        { id: 'w5', x1: 0, y1: 0, x2: 96, y2: 0, thick: 4.5, height: 96 },
      ], { doorT: 'door-shaker', finish: 'fin-mdf-sage', countertop: 'top-butcher' }),
    ],
    roomId: 'r1',
    designer: null,
  };
  // The sample shows its tops already built.
  S.rooms.forEach(r => { r.autoTops = true; });
  ensureEdgeLibs(S); ensureJoinery(S); ensureFaceFrames(S); if (typeof ensureInteriorLib === 'function') ensureInteriorLib(S); if (typeof ensureMozLib === 'function') ensureMozLib(S); if (typeof ensureBidLib === 'function') ensureBidLib(S); attachRoom(S);
  S.shapeLib = defaultShapeLib(S); S.formulas = {}; S.job.vars = [];
  const put = (libId, wall, off, o = {}) => S.cabinets.push(Object.assign(newCab(S, S.library.find(l => l.id === libId), wall, 1, off), o));
  // Runs start a filler's width off the wall (see LAYOUT_DEFAULTS); open ends get panels automatically.
  put('b-3dr', 'w2', 3.75);
  put('b-1d1dr', 'w2', 21.75, { w: 21 });
  put('b-sink', 'w2', 42.75);
  put('b-2d1dr', 'w2', 78.75);
  put('b-2d1dr', 'w2', 108.75, { w: 36 });
  put('w-1d', 'w2', 3.75, { molding: 'mo-crown' });
  put('w-1d', 'w2', 21.75, { w: 21, params: { hingeSide: 'R' }, molding: 'mo-crown' });
  put('w-2d', 'w2', 78.75, { molding: 'mo-crown' });
  put('w-2d', 'w2', 108.75, { w: 36, molding: 'mo-crown' });
  put('b-2d1dr', 'w3', 26.25);
  put('b-3dr', 'w3', 56.25, { w: 24 });
  put('t-pantry', 'w3', 93.75, { molding: 'mo-crown' });
  S.roomId = 'r2';
  put('b-sink', 'w5', 3.75, { w: 30 });
  put('b-3dr', 'w5', 33.75, { w: 24 });
  put('w-2d', 'w5', 3.75, { w: 30, h: 30, elev: 60 });
  put('w-1d', 'w5', 33.75, { w: 24, h: 30, elev: 60 });
  S.roomId = 'r1';
  return S;
}
// New rooms start with no countertops; Auto build countertops on the Tops tab lays them. Rooms saved before that keep theirs.
function newRoom(id, name, walls, settings) {
  return { id, name, walls: walls || [], cabinets: [], shapes: [], ctRuns: {}, genTops: [], genMolds: [], moldRuns: {}, lights: [], fixtures: [], autoTops: false, settings: settings || {}, params: {}, wallThick: 4.5, wallHeight: 96 };
}
function defaultConstruction(cat) { return { toeKick: cat !== 'Wall', top: cat === 'Base' ? 'stretchers' : 'full' }; }
function newCab(S, lib, wallId, side, off) {
  // Blank template and hardware fields follow the room's settings (see cabSet()).
  const c = {
    id: uid('c'), libId: lib.id, name: lib.name, cat: lib.cat, w: lib.w, h: lib.h, d: lib.d, elev: lib.elev,
    wall: wallId, side, off,
    cabMatT: lib.cabMatT || '', drawerMatT: lib.drawerMatT || '', doorT: lib.doorT || '',
    slide: lib.slide || '', hinge: lib.hinge || '', pull: lib.pull || '', panelStyle: lib.panelStyle || '', partT: lib.partT || '',
    panelL: lib.appliedL ? 'on' : '', panelR: lib.appliedR ? 'on' : '', molding: null,
    // Products that bring their own finish, joints, filler rule or no countertop (the dollhouse set) keep them.
    ...['finish', 'jointU', 'jointF', 'fillL', 'fillR', 'noTop', 'finished', 'finInt', 'wrap', 'appl', 'made', 'pocket', 'falseFront'].reduce((o, k) => (lib[k] && (o[k] = lib[k]), o), {}),
    construction: clone(lib.construction || defaultConstruction(lib.cat)),
    rows: clone(lib.rows), libParams: { ...(lib.params || {}) }, params: {}, custom: clone(lib.custom || []), vars: clone(lib.vars || []), inserts: clone(lib.inserts || []),
    ...(lib.corner ? { corner: clone(lib.corner) } : {}), ...(lib.moz ? { moz: lib.moz } : {}),
    // Parts and operations changed on the product in the library come with every copy placed.
    ...['partEdits', 'addParts', 'shape', 'mozPrm', 'mp'].reduce((o, k) => (lib[k] !== undefined && (o[k] = clone(lib[k])), o), {}),
  };
  // 0.64.472: a new hood starts on the hood standard (hoodstd.js), over what its product sets.
  if (typeof hoodStdFor === 'function' && hoodStdFor(c, lib)) hoodStdApply(c);
  return c;
}

/* ---------- State, persistence, undo ---------- */
const KEY = 'cabinet-designer.v2';
const inHub = () => !!(window.Hub && window.Hub.id);
// Saves a file to the hub's Files and replaces one with the same name, so saving again never
// leaves "name (1)" copies. The new file is uploaded first and only then swapped in, so a failed
// save keeps the last good copy. api is Hub.files (shared Files) or Hub.myFiles.
async function hubSaveOver(file, folder, api = Hub.files) {
  const got = await api.upload(file, folder), up = Array.isArray(got) ? got[0] : got;
  if (!up || !up.path || !up.name || up.name === file.name) return got;
  const want = up.path.slice(0, up.path.length - up.name.length) + file.name;
  await api.delete(want).catch(() => {});
  await api.rename(up.path, want);
  return got;
}
let S = null;
let undoStack = [], redoStack = [];
let saveTimer = null, saveNote = '';
// Walls, cabinets and countertop overrides live in each room; S.walls and friends point at the open room.
const ROOM_KEYS = ['walls', 'cabinets', 'shapes', 'ctRuns', 'genTops', 'genMolds', 'lights', 'fixtures', 'floors', 'soffits', 'beams'];
function attachRoom(st) {
  ROOM_KEYS.forEach(k => {
    if ((Object.getOwnPropertyDescriptor(st, k) || {}).get) return;
    const r = () => st.rooms.find(x => x.id === st.roomId) || st.rooms[0];
    Object.defineProperty(st, k, { get: () => r()[k], set: v => { r()[k] = v; }, enumerable: false, configurable: true });
  });
  return st;
}
const SETTING_FIELDS = ['cabMatT', 'drawerMatT', 'drawerWood', 'doorT', 'finish', 'pull', 'slide', 'hinge', 'panelStyle', 'panelDoor', 'partT', 'jointU', 'jointF', 'faceFrame'];
// Older saves had one room and stored the job default on every cabinet. Blank those so cabinets follow room settings.
// Blum TANDEM plus BLUMOTION 563H, frameless, from Blum's 563H/563 installation sheet (2016).
// Runner screws: top row 37 mm above the runner bottom (the opening bottom), the box sits 14 mm above it, so 23 mm above the box bottom.
const TANDEM_563H = {
  kind: 'slide', name: 'Blum TANDEM plus BLUMOTION 563H',
  notes: 'Full extension concealed runners, soft close, for 16 mm (5/8") drawer sides. Drawer width = opening - 10 mm; inside drawer width must be opening - 42 mm. Max drawer height = opening - 20 mm. Locking devices: T51.1901 R/L (side-to-side adjust), T51.1801 R/L (no side-to-side), T51.1901.PS (depth adjust). Screws 606N/606P or 662.1150.HG system screws. Drill rear hooks and locking device pilots with template T65.1600.01.',
  // 0.64.202 (Ayden 2026-12-04 "dont use the wurht optima slides, we can use smaller blums"): the 9" (563H2290B10) for
  // shallow drawers (a 12" deep box): runner 259 mm, 266 mm inside depth, cabinet screws at 37 and 229 mm (Blum's
  // 563H sheet, frameless B = 229 like the 12"'s 261). Price not given yet: the 12"'s.
  lengths: [9, 12, 15, 18, 21],
  partNos: { 9: '563H2290B10', 12: '563H3050B', 15: '563H3810B', 18: '563H4570B', 21: '563H5330B' },
  runnerMM: { 9: 259, 12: 319, 15: 395, 18: 471, 21: 548 },
  minDepthMM: { 9: 266, 12: 328, 15: 404, 18: 480, 21: 557 },
  // Rear screw holes and prices from Ayden's Mozaik guide (Blum TANDEM 563H, 1/2" slides = 3/4 material), 0.42.2.
  holeSets: { 9: [37, 229], 12: [37, 261], 15: [37, 261], 18: [37, 69, 261], 21: [37, 69, 261] },
  // 0.59.4: Ayden's real costs per pair (2026-11-19): 15" $25, 18" $23, 21" $22. 0.64.385 (2026-12-14): 12" "like $25 a pair".
  prices: { 9: 24, 12: 25, 15: 25, 18: 23, 21: 22 },
  sideThickMM: 16, widthDeductMM: 10, bottomRecessMM: 13, bottomClearMM: 14, topClearMM: 6, rearClearMM: 23,
  cabHoles: [{ ref: 'set', i: 1, y: 0, z: 24, dia: 5, depth: 12.7 }, { ref: 'set', i: 2, y: 0, z: 24, dia: 5, depth: 12.7 }, { ref: 'set', i: 3, y: 0, z: 24, dia: 5, depth: 12.7 }],
  boxOps: [{ part: 'side', type: 'hbore', edge: 'rear', x: 0, y: 11, inset: 7, dia: 6, depth: 10 }],
  bomExtra: 'Blum TANDEM locking devices T51.1901R + T51.1901L (pair)',
};
// Würth Optima synchronized undermount, soft close, full extension, 100 lb, for 1/2"-5/8" drawer sides (Würth Louis items WROPTIMA-09..21), 0.55.3.
// Lengths, item numbers, prices and locking devices from Würth's Optima listing. Würth has no Optima install sheet, so the sizes and drilling come from
// Würth's sheet for its PRO 560 synchronized undermount ("PRO 560 Undermount Slide Specifications", same 12.5/16 mm 3D locking devices, full-length
// cabinet member): drawer length = nominal, inside drawer width = opening - 42 mm, min inside depth 339/416/494/568 mm for 305/381/457/533 mm,
// screw holes 37, 69, 165, 261, 357, 453, 517 mm from the cabinet front (as far as each runner reaches), rear hook 6 mm x 10 deep, 11 mm up, 7 mm in,
// bottom recess max 12 mm. The 9" (not on that sheet) is worked out the same way. Check against an Optima slide before cutting.
const WURTH_OPTIMA = {
  kind: 'slide', name: 'Würth Optima synchronized undermount',
  notes: 'Full extension, soft close, synchronized, 100 lb, zinc. For 1/2" to 5/8" drawer sides (5/8" standard). Frameless or face frame (face frame needs rear brackets WROPTIMA-RB or WROPTIMA-NRB). Locking devices: WROPTIMA16F-RL 3D 6-way flanged set for 16 mm sides ($2.59/pair, $2.45 for 6+), WROPTIMA12F-RL for 12.5 mm sides. Würth has no Optima install sheet: sizes and drilling are from Würth\'s PRO 560 synchronized slide sheet. Check against an Optima slide before cutting.',
  lengths: [9, 12, 15, 18, 21],
  partNos: { 9: 'WROPTIMA-09', 12: 'WROPTIMA-12', 15: 'WROPTIMA-15', 18: 'WROPTIMA-18', 21: 'WROPTIMA-21' },
  runnerMM: { 9: 229, 12: 305, 15: 381, 18: 457, 21: 533 },
  minDepthMM: { 9: 263, 12: 339, 15: 416, 18: 494, 21: 568 },
  // Screws in the front, middle and last hole of the full-length cabinet member (PRO 560 sheet pattern). Prices per pair from Würth Louis, 2026-11-09.
  holeSets: { 9: [37, 165], 12: [37, 165, 261], 15: [37, 165, 357], 18: [37, 261, 453], 21: [37, 261, 517] },
  prices: { 9: 14.29, 12: 12.42, 15: 13.30, 18: 13.41, 21: 14.62 },
  sideThickMM: 16, widthDeductMM: 10, bottomRecessMM: 12, bottomClearMM: 14, topClearMM: 7, rearClearMM: 35,
  cabHoles: [{ ref: 'set', i: 1, y: 0, z: 24, dia: 5, depth: 12.7 }, { ref: 'set', i: 2, y: 0, z: 24, dia: 5, depth: 12.7 }, { ref: 'set', i: 3, y: 0, z: 24, dia: 5, depth: 12.7 }],
  boxOps: [{ part: 'side', type: 'hbore', edge: 'rear', x: 0, y: 11, inset: 7, dia: 6, depth: 10 }],
  bomExtra: 'Würth Optima 3D locking devices WROPTIMA16F-RL (pair)', extraCost: 2.59,   // 0.64.718 (Ayden 2026-12-28): $2.59 a pair ($2.45 for 6+)
};
// 0.64.172 (Ayden 2026-12-02: "these are the only sidemounts i use"): HR MAX heavy duty 100 lb full extension side mount
// ball bearing slides, part 303FU<length> (303FU20 = 20"), 8" to 28" in 2" steps, zinc or black. Ayden's price $7.04 a pair
// for every length ("20"s are majority so it should be fine"). It takes the place of the old "Full-ext ball bearing
// side mount" (same id hw-ball, so cabinets already on it follow). 1/2" clearance each side; fits any drawer side
// thickness (sideThickMM 0). Length from the drawer's inside depth like any runner (nominalFor). Holes kept from hw-ball.
const HRMAX_LENGTHS = [8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28];
const HRMAX_303FU = {
  kind: 'slide', name: 'HR MAX 303FU side mount',
  notes: 'HR MAX heavy duty 100 lb full extension side mount ball bearing slides, zinc or black (part 303FU + length, black ends in B). 1/2" clearance per side, any drawer side thickness. $7.04 a pair, every length.',
  lengths: HRMAX_LENGTHS.slice(),
  partNos: Object.fromEntries(HRMAX_LENGTHS.map(l => [l, '303FU' + l])),
  prices: Object.fromEntries(HRMAX_LENGTHS.map(l => [l, 7.04])),
  sideThickMM: 0, widthDeductMM: 25.4, bottomRecessMM: 6.35, bottomClearMM: 6, topClearMM: 20, rearClearMM: 10,
  cabHoles: [{ ref: 'front', y: 37, z: 22, dia: 5, depth: 12 }, { ref: 'rear32', y: 0, z: 22, dia: 5, depth: 12 }],
  boxOps: [{ part: 'side', type: 'bore', edge: '', x: 37, y: 22, inset: 0, dia: 5, depth: 8 }], bomExtra: '',
};
// Drawer box builds, picked on a drawer material template (Libraries › Materials). 0.55.13, from Ayden's Mozaik box styles.
// ''      : the original box: front, back and sides the same height, the back sits on the bottom (no notch, no trim).
// 'full'  : 3/4 melamine box ("Melamine Drawer Box"): back as tall as the sides, the bottom in a groove in all four parts.
// 'slide12': 3/4 melamine on undermount runners made for thinner sides ("Blum 563 (3/4) Material 1/2 Slides"): as 'full', plus the
//   inside of the sides (not the box front: the locking devices go there) is trimmed (rabbet trim deep) below the bottom so the runner sees a thinner side, the back
//   has a notch (notchW wide, as tall as the runner's bottom recess) at each bottom corner, and the bottom groove goes trim deeper.
const DRAWER_BOX_TYPES = [
  { v: '', l: 'Standard (back sits on the bottom)' },
  { v: 'full', l: '3/4 melamine (full back, bottom in a groove all round)' },
  { v: 'slide12', l: '3/4 melamine for 1/2" slides (notched back, trimmed sides)' },
];
// Bottom panel: inside size plus both groove depths, less 1 mm so it drops in (Ayden's Mozaik melamine boxes).
const DRAWER_BOTTOM_CLEAR = 1 / 25.4;
const MEL_BOX_MATS = [
  { id: 'm-dbx-mel34', name: '3/4 White Melamine', kind: 'sheet', thick: 0.75, sheetW: 49, sheetL: 97, grain: false, cost: 0, color: '#f4f4f2', texture: null, procedural: null, texScale: 24 },
  { id: 'm-dbx-mel14', name: '1/4 White Melamine', kind: 'sheet', thick: 0.25, sheetW: 49, sheetL: 97, grain: false, cost: 30, color: '#f4f4f2', texture: null, procedural: null, texScale: 24 },
];
const MEL_BOX_TPLS = [
  { id: 'dt-mel34', name: '3/4 melamine boxes', sides: 'm-dbx-mel34', bottom: 'm-dbx-mel14', box: 'full' },
  { id: 'dt-mel34s', name: '3/4 melamine boxes for 1/2" slides', sides: 'm-dbx-mel34', bottom: 'm-dbx-mel14', box: 'slide12', trim: 0.125, notchW: 35 / 25.4 },
];
// Added to a job once (anything Ayden changes or deletes after is his). Nothing already picked changes.
function ensureMelBoxes(s) {
  if (!s || s.melBox || !Array.isArray(s.materials) || !s.matTemplates || !Array.isArray(s.matTemplates.drawer)) return s;
  // A melamine the job already has (3/4 for the box, 1/4 for the bottom, white first) is used; else ours is added.
  const pick = m => { const own = s.materials.filter(x => (x.kind || 'sheet') === 'sheet' && /melamine/i.test(x.name || '') && Math.abs(+x.thick - m.thick) < 0.04);
    const hit = own.find(x => /white/i.test(x.name)) || own[0]; if (hit) return hit.id;
    if (!s.materials.some(x => x.id === m.id)) s.materials.push(clone(s.matGrouped ? { ...m, group: matGroupGuess(m) } : m)); return m.id; };
  const sides = pick(MEL_BOX_MATS[0]), bottom = pick(MEL_BOX_MATS[1]);
  MEL_BOX_TPLS.forEach(t => { if (!s.matTemplates.drawer.some(x => x.id === t.id)) s.matTemplates.drawer.push({ ...clone(t), sides, bottom }); });
  s.melBox = 1; return s;
}
// 0.58.10 (Ayden 2026-11-19): the shop's cabinet material is 3/4 Melamine, about $40 a sheet. Every job gets the material and a
// "Melamine cabinet" material template once; new jobs start on it (blankJob). Saved jobs keep the cabinet material they had.
const MEL_CAB_MAT = { id: 'm-mel34', name: '3/4 Melamine', kind: 'sheet', thick: 0.75, sheetW: 49, sheetL: 97, grain: false, cost: 40, color: '#f4f4f2', texture: null, procedural: null, texScale: 24, fin: 'pre' };
// 0.64.87 (Ayden 2026-11-30: "all the backs in tracy argiles kitchen are maple 1/4 instead of white melamine 1/4", "white
// melamine 1/4 is the default"): melamine cabinets get 1/4 White Melamine backs. The template had pointed at the shop's
// Maple Veneer 1/4 backs sheet since 0.58.10. 0.64.98: every template's back fits its box (backFit below).
const MEL_BACK_MAT = { id: 'm-mel14', name: '1/4 White Melamine', kind: 'sheet', thick: 0.25, sheetW: 49, sheetL: 97, grain: false, cost: 30, color: '#f4f4f2', texture: null, procedural: null, texScale: 24, fin: 'pre' };
const MEL_CAB_TPL = { id: 'mt-mel', name: 'Melamine cabinet', carcass: 'm-mel34', back: 'm-mel14', shelf: 'm-mel34', toeKick: 'm-mel34' };
function ensureMelCab(s) {
  if (!s || !Array.isArray(s.materials) || !s.matTemplates || !Array.isArray(s.matTemplates.cabinet)) return s;
  const addMat = m => { if (!s.materials.some(x => x.id === m.id)) s.materials.push(clone(s.matGrouped ? { ...m, group: matGroupGuess(m) } : m)); };
  if (!s.melCab) {
    addMat(MEL_CAB_MAT); addMat(MEL_BACK_MAT);
    // At the end: the first template is the fallback for a blank pick, so saved jobs must not change.
    if (!s.matTemplates.cabinet.some(x => x.id === MEL_CAB_TPL.id)) s.matTemplates.cabinet.push(clone(MEL_CAB_TPL));
    s.melCab = 1; s.melBack = 1;
  }
  // Saved jobs: once, the Melamine cabinet template's back moves from the maple backs sheet to 1/4 White Melamine.
  if (!s.melBack) {
    const t = s.matTemplates.cabinet.find(x => x.id === MEL_CAB_TPL.id);
    if (t && (!t.back || t.back === 'm-back' || !s.materials.some(x => x.id === t.back))) { addMat(MEL_BACK_MAT); t.back = MEL_BACK_MAT.id; }
    s.melBack = 1;
  }
  return s;
}
// 0.64.98 (Ayden 2026-11-30: "they all get what backs fit them best, so if its a finished white oak cabinet it gets a white oak
// back 1/4, same thing for all other wood types, plywood gets a prefinished 1/4 back as well"). The back of a cabinet
// material template is the 1/4 sheet of what its box is cut from:
//   - Melamine box: 1/4 White Melamine (backs).
//   - Ply 3/4 (prefinished) or any other plain ply box: Ply 1/4 (prefinished), the shop's old backs sheet m-back (it was
//     "1/4 Maple Ply (backs)" before the 0.64.51 veneer names called it Maple Veneer 1/4).
//   - "<Wood> Veneer 3/4": that wood's 1/4 sheet (a 1/4 sheet whose name starts "<Wood> Veneer 1/4", like Alder Veneer 1/4
//     (door panels)); none in the job -> "<Wood> Veneer 1/4" is added, priced at 65% of the 3/4 sheet (QTR_SHARE, Ayden
//     2026-12-14; was 47%), so the price can be checked in Materials.
//   - Anything else (MDF, HDM, laminate, a sheet already 1/4 or thinner): the back the template has.
// Returns a material id, adding the sheet to s.materials when it has to (dry: adds nothing, '' when it would).
const PLY_BACK_NAME = 'Ply 1/4 (prefinished)';
function backFit(s, cm, cur, dry) {
  if (!s || !cm || (cm.kind || 'sheet') !== 'sheet' || cm.doorBuy || !(+cm.thick > 0.4)) return cur;
  // 0.64.335: the 1/4 listed as a size of this material (Materials › Sizes available) comes first.
  { const fam = typeof famThick === 'function' && famThick(cm, 0.25, s.materials); if (fam) return fam.id; }
  const n = String(cm.name || ''), sheets = s.materials.filter(x => (x.kind || 'sheet') === 'sheet' && !x.doorBuy && Math.abs(+x.thick - 0.25) < 0.04);
  const add = m => { if (dry) return ''; s.materials.push(s.matGrouped ? { ...m, group: matGroupGuess(m) } : m); return m.id; };
  if (/melamine|\btfl\b/i.test(n) && !/\bhpl\b|plam|laminate/i.test(n)) {
    const own = sheets.filter(x => /melamine/i.test(x.name || '')), hit = own.find(x => x.id === MEL_BACK_MAT.id) || own.find(x => /white/i.test(x.name) && /back/i.test(x.name)) || own.find(x => /white/i.test(x.name) && !/drawer/i.test(x.name));
    return hit ? hit.id : add(clone(MEL_BACK_MAT));
  }
  // "Rift White Oak Veneer 3/4", or an older "3/4 Maple Ply (paint grade)" (a plain "Ply 3/4" names no wood).
  const vm = /^\s*(.+?)\s+Veneer\s+(3\/4|0?\.75)\b/i.exec(n) || ((x) => x && [x[0], x[2]])(/^\s*(3\/4|0?\.75)\s+(.+?)\s+(ply|plywood)\b/i.exec(n));
  if (vm) {
    const wood = vm[1].trim(), lw = wood.toLowerCase(), own = sheets.filter(x => String(x.name || '').toLowerCase().startsWith(lw + ' veneer 1/4'));
    // A paint grade sheet only backs a paint grade box.
    const hit = own.find(x => !/paint/i.test(x.name) === !/paint/i.test(n)) || (!/paint/i.test(n) ? null : own[0]);
    if (hit) return hit.id;
    // 0.64.114: the 1/4 of the same wood under another name (the drawer bottoms' "Rustic Oak Veneer 1/4" for a Rustic White
    // Oak box), the way drawer bottoms find theirs, so the job never orders the same 1/4 twice.
    const tw = typeof sheetTwin === 'function' && sheetTwin(sheets.filter(x => !/paint/i.test(x.name) === !/paint/i.test(n)), sheetKey(n));
    if (tw) return tw.id;
    return add({ ...clone(cm), id: uid('m'), name: `${wood} Veneer 1/4`, thick: 0.25, cost: Math.round((+cm.cost || 0) * QTR_SHARE), fin: cm.fin, costGuess: 1 });
  }
  if (/^\s*(ply|plywood)\b|prefinished/i.test(n) || cm.id === 'm-ply') {
    const hit = sheets.find(x => x.id === 'm-back') || sheets.find(x => /^\s*ply\s+1\/4\b/i.test(x.name || ''));
    if (hit) return hit.id;
    return add({ id: 'm-back', name: PLY_BACK_NAME, kind: 'sheet', thick: 0.25, sheetW: 49, sheetL: 97, grain: true, cost: 52, color: '#e9d8bb', texture: null, procedural: 'maple', texScale: 24 });
  }
  return cur;
}
// Once per job (flag backFit): the backs sheet takes its shop name and each cabinet material template gets the back that
// fits its box. Only templates still on the generic backs sheet (or none) move; a back picked by hand stays.
function ensureBackFit(s) {
  if (!s || s.backFit || !Array.isArray(s.materials) || !s.matTemplates || !Array.isArray(s.matTemplates.cabinet)) return s;
  const mb = s.materials.find(x => x.id === 'm-back');
  if (mb && /^(maple veneer 1\/4|1\/4 maple ply) \(backs\)$/i.test(String(mb.name || '').trim())) mb.name = PLY_BACK_NAME;
  s.matTemplates.cabinet.forEach(t => {
    if (!t || (t.back && t.back !== 'm-back' && t.back !== MEL_BACK_MAT.id && s.materials.some(x => x.id === t.back))) return;
    const cm = s.materials.find(x => x.id === t.carcass); if (!cm) return;
    const id = backFit(s, cm, t.back); if (id) t.back = id;
  });
  s.backFit = 1; return s;
}
// 0.59.4 (Ayden 2026-11-19: "2 sets of the same thing with a slightly different name"). Jobs saved before the Mozaik hardware
// (0.43) still call the shop hinge and drawer guide by their old names, so the price sheet got each line twice. Same items
// (same ids), so they take the Mozaik names, the guide its part numbers and locking devices line. Drilling is not touched.
const HW_OLD_NAMES = { 'hw-cliptop': ['Blum Clip Top Blumotion 110° full overlay', () => CLIPTOP_MOZAIK.name], 'hw-563h': ['Blum Tandem 563H', () => TANDEM_563H.name] };
const HW_OLD_BOM = { 'Blum locking device T51.1901 (pair)': () => TANDEM_563H.bomExtra };
// An old hardware list name -> the name it has now (price sheet keys). Anything else comes back as it was.
function hwKeyNow(k) {
  const [cOld, cNew] = HW_OLD_NAMES['hw-cliptop'];
  if (k === cOld || k.startsWith(cOld + ' ')) return cNew() + k.slice(cOld.length);
  const m = /^Blum Tandem 563H (\d+)" \(pair\)$/.exec(k);
  if (m) return slideBomName(TANDEM_563H, +m[1]);
  // 0.64.172: the old ball bearing side mount lines are the HR MAX 303FU now.
  const b = /^Full-ext ball bearing side mount (\d+)" \(pair\)$/.exec(k);
  if (b) return slideBomName(HRMAX_303FU, +b[1]);
  return HW_OLD_BOM[k] ? HW_OLD_BOM[k]() : k;
}
function ensureHwNames(s) {
  if (!s || !Array.isArray(s.hardware)) return s;
  s.hardware.forEach(h => {
    const o = HW_OLD_NAMES[h.id]; if (o && String(h.name || '').toLowerCase() === o[0].toLowerCase()) h.name = o[1]();
    if (h.bomExtra && HW_OLD_BOM[h.bomExtra]) h.bomExtra = HW_OLD_BOM[h.bomExtra]();
    if (h.id === 'hw-563h' && h.name === TANDEM_563H.name && !h.partNos) h.partNos = { ...TANDEM_563H.partNos };
  });
  // Ayden's real costs (2026-11-19), once per job, only where the old starting price is still there.
  if (!s.hwCost1119) {
    s.hardware.forEach(h => {
      if (h.id === 'hw-cliptop' && h.name === CLIPTOP_MOZAIK.name) { if (h.cost == null || +h.cost === 5) h.cost = 3.5; if (h.plateCost == null || +h.plateCost === 0) h.plateCost = 1; }
      if (h.id === 'hw-563h' && h.prices && +h.prices[18] === 26 && +h.prices[21] === 27) { h.prices[18] = 23; h.prices[21] = 22; }
      if (h.kind === 'pull' && h.cost == null) h.cost = 5;
    });
    (s.materials || []).forEach(m => { if (m.id === 'm-dbx-mel14' && !+m.cost) m.cost = 30; });
    s.hwCost1119 = 1;
  }
  // 0.64.172 (Ayden 2026-12-02): HR MAX 303FU is the only side mount. The old ball bearing side mount (hw-ball) becomes
  // it, once per job; any other side mount slide in the job's hardware goes too, its cabinets moving to the HR MAX.
  if (!s.hrmax) {
    const isSide = h => h && h.kind === 'slide' && /side\s*-?\s*mount|ball\s*bearing/i.test((h.name || '') + ' ' + (h.notes || '')) && !/undermount|tandem|563|optima|movento/i.test(h.name || '');
    let hb = s.hardware.find(h => h.id === 'hw-ball');
    if (hb) Object.assign(hb, clone(HRMAX_303FU)); else { hb = { id: 'hw-ball', ...clone(HRMAX_303FU) }; const i = s.hardware.findIndex(h => h.kind === 'slide'); s.hardware.splice(i < 0 ? s.hardware.length : i + 1, 0, hb); }
    const gone = new Set(s.hardware.filter(h => h !== hb && isSide(h)).map(h => h.id));
    if (gone.size) {
      s.hardware = s.hardware.filter(h => !gone.has(h.id));
      const fix = o => { if (o && gone.has(o.slide)) o.slide = 'hw-ball'; };
      fix(s.job && s.job.defaults); fix(s.designer); (s.library || []).forEach(fix);
      (s.rooms || []).forEach(r => { fix(r.settings); (r.cabinets || []).forEach(fix); });
    }
    s.hrmax = 1;
  }
  // 0.59.6: cabinet legs are $2 each (Ayden pays $1.60), once per job where the old $4.50 starting price is still there.
  // 0.64.494: the T&G back sheet once per job: markup on, no waste, the labor rates (a typed Extra other than the old $7 stays).
  if (!s.tg1216) { (s.materials || []).forEach(m => { if (m.id !== 'm-tg34') return; delete m.noMark; if (m.waste === '' || m.waste == null) m.waste = 0; if (m.addSq == null || m.addSq === '' || +m.addSq === 7) m.addSq = TG_LAB_EST[0]; if (m.instSq == null || m.instSq === '') m.instSq = TG_LAB_EST[1]; }); s.tg1216 = 1; }
  // 0.64.580: the T&G back once per job: priced by the linear foot of 4" board (a typed Cost per linear foot stays).
  if (!s.tg1218) { (s.materials || []).forEach(m => { if (m.id !== 'm-tg34') return; if (m.lfCost == null || m.lfCost === '') m.lfCost = TG_LF.lfCost; if (m.boardW == null || m.boardW === '') m.boardW = TG_LF.boardW; }); s.tg1218 = 1; }
  if (!s.legCost2) { s.hardware.forEach(h => { if (h.kind === 'leg' && (h.cost == null || +h.cost === 4.5)) h.cost = 2; }); s.legCost2 = 1; }
  // 0.64.395: the closet rods, once per job (a job's own rod edits and deletes stay).
  if (!s.rods1214) { CLOSET_RODS.forEach(r => { if (!s.hardware.some(h => h.id === r.id)) s.hardware.push(clone(r)); }); s.rods1214 = 1; }
  // 0.64.473: the Sheppard bracket and wood ladder, once per job.
  // 0.64.493: the Sheppard bracket gets its list prices once, only for sizes with no price typed.
  if (!s.sheppard1216) { const h = s.hardware.find(x => x.id === 'hw-sheppard'); if (h) { h.prices = h.prices || {}; Object.entries(SHEPPARD_PRICES).forEach(([k, v]) => { if (!(+h.prices[k] > 0)) h.prices[k] = v; }); h.rodPrices = h.rodPrices || { 4: { ...SHEPPARD_PRICES4 }, 9: { ...h.prices } }; } s.sheppard1216 = 1; }
  // 0.64.595: push to open, once per job.
  if (!s.push1219) { if (!s.hardware.some(h => h.id === PUSH_OPEN.id)) s.hardware.push(clone(PUSH_OPEN)); s.push1219 = 1; }
  if (!s.holders1216) { SHELF_HOLDERS.forEach(r => { if (!s.hardware.some(h => h.id === r.id)) s.hardware.push(clone(r)); }); s.holders1216 = 1; }
  // 0.64.718: Ayden's 12-28 hardware costs, once per job (a job's own edits and deletes stay): the new items, the closet rods'
  // flanges, the Optima locking devices' cost.
  if (!s.hw1228 && Array.isArray(s.hardware)) {
    HW_1228().forEach(r => { if (!s.hardware.some(h => h.id === r.id)) s.hardware.push(r); });
    CLOSET_RODS.forEach(r => { const h = s.hardware.find(x => x.id === r.id); if (h && !h.flange) h.flange = r.flange; });
    s.hardware.forEach(h => { if (h.id === 'hw-optima' && !(+h.extraCost > 0)) h.extraCost = WURTH_OPTIMA.extraCost; });
    s.hw1228 = 1;
  }
  // 0.64.720: the 170° hinge lists its soft-close add-on (90° corner doors use it, corner.js cornerHinge).
  if (!s.hw170sc && Array.isArray(s.hardware)) { const h = s.hardware.find(x => x.id === 'hw-blum-170'); if (h && h.addOn === undefined) h.addOn = 'hw-blum-170sc'; s.hw170sc = 1; }
  return s;
}
function migrate(s) {
  if (!s || typeof s !== 'object') return null;
  // 0.64.380 (Ayden 2026-12-13: "auto panels and fillers both turned off and can be turned on per job"): both start off now
  // (LAYOUT_DEFAULTS, blankJob). A job saved before, which never set them, had them on: it keeps them on, so it doesn't change.
  if (s.job && (!s.job.layout || s.job.layout.autoPanels === undefined || s.job.layout.autoFillers === undefined) && !s.job.autoOffV) {
    const L = s.job.layout = { ...(s.job.layout || {}) }; if (L.autoPanels === undefined) L.autoPanels = true; if (L.autoFillers === undefined) L.autoFillers = true;
  }
  if (s.job) s.job.autoOffV = 1;
  if (s.v === 2 && Array.isArray(s.cabinets)) {
    const d = s.job.defaults, strip = o => SETTING_FIELDS.forEach(k => { if (o && o[k] === d[k]) o[k] = ''; });
    s.cabinets.forEach(strip); (s.library || []).forEach(strip); strip(s.designer);
    d.pull = d.pull || '';
    s.rooms = [{ ...newRoom('r1', 'Room 1', s.walls), cabinets: s.cabinets, ctRuns: s.ctRuns || {}, wallThick: s.job.wallThick || 4.5, wallHeight: s.job.wallHeight || 96 }];
    s.roomId = 'r1'; delete s.walls; delete s.cabinets; delete s.ctRuns; s.v = 3;
  }
  if (s.v !== 3 || !Array.isArray(s.rooms) || !s.rooms.length) return null;
  // Applied panels were yes or no; now each end is automatic, always or never.
  s.rooms.forEach(r => r.cabinets.forEach(c => {
    // 0.63.16: Mozaik's "TEP-Left" brought in as a standing panel reads "Tall End Panel Left" (Ayden 2026-11-24).
    if (c.libId === 'made-panel' && c.fromMozaik !== false && typeof epName === 'function') c.name = epName(c.name);
    // 0.64.160 (Ayden 2026-12-01: "that damn bid reader keeps saying support panel"): a Support Panel that came in from a bid
    // (its notes say what it is, like "island end panel 3/4in (drawn)") and doesn't hold anything up is named the end panel
    // of its size. Name only: it stays the same product, so the price doesn't move. Ones placed by hand have no notes.
    if (c.libId === 'made-panel' && c.name === 'Support Panel' && String(c.notes || '').trim() && typeof bidSupportSaid === 'function'
      && !bidSupportSaid({ notes: c.notes })) c.name = (+c.h || 0) >= 60 ? 'Tall End Panel' : (+c.elev || 0) >= 30 ? 'Wall End Panel' : 'Base End Panel';
    ['L', 'R'].forEach(e => { if (!('panel' + e in c)) c['panel' + e] = c['applied' + e] ? 'on' : ''; delete c['applied' + e]; });
  }));
  // Feet and toe skin came later: older jobs pick up the shop defaults.
  (s.hardware || []).forEach(h => { if (h.id === 'hw-leg' && !('feet' in h)) { h.feet = true; delete h.perCabinet; } });
  // The 563H runner had placeholder sizes until 0.32.0; jobs pick up the real ones from Blum's sheet.
  (s.hardware || []).forEach(h => { if (h.id === 'hw-563h' && !h.holeSets) Object.assign(h, clone(TANDEM_563H)); });
  // 0.42.2: the shop's Mozaik hinge, 563H holes and Axilo 78 leg replace the starting values, unless a job already changed them.
  if (!s.hwMozaik) {
    (s.hardware || []).forEach(h => {
      if (h.id === 'hw-cliptop' && !(h.cupExtra || []).length && h.max2 === 40) Object.assign(h, clone(CLIPTOP_MOZAIK));
      if (h.id === 'hw-563h' && h.holeSets && JSON.stringify(h.holeSets[18]) === '[37,261,453]') { h.holeSets = clone(TANDEM_563H.holeSets); h.prices = clone(TANDEM_563H.prices); h.cabHoles = clone(TANDEM_563H.cabHoles); }
      if (h.id === 'hw-leg' && /axilo 48|adjustable cabinet leg/i.test(h.name || '') && Math.abs((+h.inToe || 0) - LEG_DEF.inToe) < 0.01) Object.assign(h, clone(AXILO78_MOZAIK));
    });
    if (s.job && s.job.params && s.job.params.hingeInset === 3.5) s.job.params.hingeInset = 4;
    s.hwMozaik = 1;
  }
  // 0.55.1: Ayden's shop bores the hinge cup 3 mm from the door edge (cup centre 20.5 mm, like his Mozaik hinge file), not 5 mm.
  // 0.55.3: the Würth Optima slide joins older jobs' hardware (added only; nothing already picked changes).
  if (!s.optima) { if (Array.isArray(s.hardware) && !s.hardware.some(h => h.id === 'hw-optima')) { const i = s.hardware.findIndex(h => h.id === 'hw-563h'); s.hardware.splice(i + 1, 0, { id: 'hw-optima', ...clone(WURTH_OPTIMA) }); } s.optima = 1; }
  // 0.64.202: the Blum 563H 9" joins older jobs' 563H (added only).
  if (!s.blum9) { (s.hardware || []).forEach(h => { if (h.id !== 'hw-563h' || !Array.isArray(h.lengths) || h.lengths.includes(9)) return; h.lengths = [9, ...h.lengths]; ['partNos', 'runnerMM', 'minDepthMM', 'holeSets', 'prices'].forEach(k => { if (h[k] && h[k][9] == null) h[k] = { 9: clone(TANDEM_563H[k][9]), ...h[k] }; }); if (h.prices && h.prices[12] != null) h.prices[9] = h.prices[12]; }); s.blum9 = 1; }
  // 0.55.50: ball bearing slide drawer-side holes 3 mm -> 5 mm; the shop CNC has no 3 mm drill (Ayden 2026-11-18).
  if (!s.ball5) { (s.hardware || []).forEach(h => { if (h.id === 'hw-ball') (h.boxOps || []).forEach(o => { if (o.type === 'bore' && +o.dia === 3) o.dia = 5; }); }); s.ball5 = 1; }
  // 0.55.17: the Confirmat template's bottom joint goes to 3 screws, unless the job already set the bottom on its own.
  if (!s.conf3) { (s.hardware || []).forEach(h => { if (h.id === 'jt-confirmat' && !(h.fastener && h.fastener !== 'holes')) { const o = (h.types || {}).bottom; if (!o || o.same) h.types = { ...(h.types || {}), bottom: { ...JT_BOTTOM3 } }; } }); s.conf3 = 1; }
  // 0.55.21: the Screws template joins older jobs' joint templates, right after the Confirmat one (added only; nothing picked changes).
  if (!s.screw1) { if (Array.isArray(s.hardware) && s.hardware.some(h => h.kind === 'joint') && !s.hardware.some(h => h.id === 'jt-screw')) { const i = s.hardware.findIndex(h => h.id === 'jt-confirmat'); s.hardware.splice(i < 0 ? s.hardware.length : i + 1, 0, clone(JT_SCREW)); } s.screw1 = 1; }
  // 0.55.22: no edge pilot (Ayden's CNC has no edge drilling); a Screws template still on the 0.55.21 1/8" x 1" pilot loses it.
  if (!s.screw2) { (s.hardware || []).forEach(h => { if (h.id === 'jt-screw' && h.male && +h.male.dia === 0.125 && +h.male.depth === 1) h.male = { dia: 0, depth: 0 }; }); s.screw2 = 1; }
  if (!s.cup3) { (s.hardware || []).forEach(h => { if (h.id === 'hw-cliptop' && +h.cupEdgeMM === 5) h.cupEdgeMM = 3; }); s.cup3 = 1; }
  // 0.55.15: nailers on all cabinets (Ayden 2026-11-09). Jobs from before had 'none' only because it was the default,
  // so they switch to top and bottom, 4" wide like his Mozaik library. A room or cabinet set to None keeps it.
  // 0.58.11 (Ayden 2026-11-18): back dados are 1/4" deep, not 3/8". Saved jobs on the old 3/8" default move to 1/4" once.
  // 0.63.89 (Ayden 2026-11-26: "our panels always line up with the doors... depth plus 7/8"): panel fits still on the old
  // 3/4" front overhang move to 7/8" once; one set to anything else by hand keeps it.
  if (!s.pan78) { (s.panels || []).forEach(p => { if (p.id !== 'mini-panel' && Math.abs((+p.frontOverhang || 0) - 0.75) < 0.001) p.frontOverhang = 0.875; }); s.pan78 = 1; }
  if (!s.dado14) { if (s.job && s.job.params && +s.job.params.dadoDepth === 0.375) s.job.params.dadoDepth = 0.25; s.dado14 = 1; }
  // 0.64.302 (Ayden 2026-12-08, "yes" to matching Mozaik): shelves stop 1/16" back from the front, not 1/4". Saved jobs on
  // the old 1/4" default move once; one set to anything else by hand keeps it.
  // 0.64.370 (Ayden 2026-12-12): lights' baseline is 100% and Neutral white (lights.js LIGHT_K0 / LIGHT_TEMP0). Strength
  // needs nothing (a room on the old default stored none). Color: lights used to store the old default 'warm' each;
  // in a room whose Color was never set, those now follow the room (Neutral). A room with a Color set keeps every color.
  if (!s.light100) { (s.rooms || []).forEach(r => { (r.lights || []).forEach(l => { if (l && l.temp === 'warm' && !r[l.kind === 'strip' ? 'stripTemp' : 'ceilTemp']) delete l.temp; }); }); s.light100 = 1; }
  if (!s.shelf116) { if (s.job && s.job.params && +s.job.params.shelfFrontSetback === 0.25) s.job.params.shelfFrontSetback = 0.0625; s.shelf116 = 1; }
  if (!s.nailers2) { if (s.job && s.job.params && (s.job.params.nailers || 'none') === 'none') { s.job.params.nailers = 'both'; if (+s.job.params.nailerWidth === 3.5 || !(+s.job.params.nailerWidth > 0)) s.job.params.nailerWidth = 4; } s.nailers2 = 1; }
  if (s.job && s.job.params) Object.entries(SHOP_PARAMS).forEach(([k, v]) => { if (!(k in s.job.params)) s.job.params[k] = v; });
  // Formulas and job variables came later.
  s.formulas = s.formulas || {}; if (s.job) s.job.vars = s.job.vars || [];
  // Hand-placed tops and molding runs came with 0.13.1.
  s.rooms.forEach(r => { r.shapes = r.shapes || []; r.genTops = r.genTops || []; r.genMolds = r.genMolds || []; if (!r.moldRuns || typeof r.moldRuns !== 'object') r.moldRuns = {}; r.lights = r.lights || []; r.fixtures = r.fixtures || []; });
  if (!s.shapeLib) s.shapeLib = defaultShapeLib(s);
  // Molding profiles live on the molding (0.21.2); 3/8 HDF for two-piece door panels came with 0.21.0.
  // 0.63.46: older jobs get the base molding once (deleting it afterwards sticks).
  if (Array.isArray(s.moldings) && !s.baseMoldAdded) { if (!s.moldings.some(m => m.base || m.id === BASE_MOLD_DEF.id)) s.moldings.push(clone(BASE_MOLD_DEF)); s.baseMoldAdded = 1; }
  (s.moldings || []).forEach(m => { if (m.profile === 'shape' && !(m.pts || []).length) { const l = s.shapeLib.find(x => x.id === m.shape); m.pts = l ? clone(l.pts) : moldStartPts(); } delete m.shape; });
  s.shapeLib = s.shapeLib.filter(l => l.id !== 'sh-crown');
  if (typeof LEG_SHAPE === 'function' && !s.shapeLib.some(l => l.id === 'sh-leg')) s.shapeLib.push(LEG_SHAPE());
  if (s.materials && !s.materials.some(m => m.id === 'm-hdf38')) s.materials.push({ id: 'm-hdf38', name: '3/8 HDF (door panels)', kind: 'sheet', thick: 0.375, sheetW: 49, sheetL: 97, grain: false, cost: 38, color: '#b89a74', texture: null, procedural: null, texScale: 24 });
  if (typeof ensureInteriorLib === 'function') ensureInteriorLib(s);
  if (typeof ensureMozLib === 'function') ensureMozLib(s);
  if (typeof ensureBidLib === 'function') ensureBidLib(s);
  if (s.dollKit && typeof ensureDollKit === 'function') ensureDollKit(s);
  ensureMelBoxes(s);
  ensureWoodBox(s);
  ensureDbxBotFit(s);
  ensureMelCab(s);
  ensureHwNames(s);
  // 0.58.25 (Ayden 2026-11-19): island back panels from a Mozaik import were cut from the first sheet material (plywood);
  // they are cut from the finish material now. Once per job.
  if (!s.finBack) { s.rooms.forEach(r => (r.shapes || []).forEach(x => { if (x.fromMozaik && /island back panel|panel back|back panel/i.test(x.name || '')) x.mat = 'finish'; })); s.finBack = 1; }
  // Jobs that already use the easy assembly test library get its current joint templates.
  if (Array.isArray(s.hardware) && s.hardware.some(h => h.id === 'jt-easy-u' || h.id === 'jt-easy-f')) ensureEasyJoints(s);
  // 0.55.7: the 0.55.4 Mini Display Cabinet left My library for the Dollhouse set; jobs that got it lose it unless one is drawn.
  if (!s.miniGone) { const used = s.rooms.some(r => (r.cabinets || []).some(c => c.libId === 'mini-ad')), L = !s.libSet || s.libSet === 'main' ? s.library : (s.libSets || {}).main;
    if (!used && Array.isArray(L)) { const i = L.findIndex(l => l.id === 'mini-ad'); if (i >= 0) L.splice(i, 1); } s.miniGone = 1; }
  const out = attachRoom(ensureStrayDoorways(ensureFinishSheets(ensureOneSheet(ensureBackFit(ensureAwaDoors(ensureShapeNames(ensureFinBox(ensureMatSets(ensureRusticOakFinish(ensureWhiteOak(ensureRusticWhiteOak(ensureMatGroups(ensureVeneerNames(ensureShakerBevel(ensureLewisDoors(ensureGoldenOak(ensureStainMaple(ensurePaintedMaple(ensureBoughtDoors(ensureFinishes(ensureFaceFrames(ensureCornerClip(ensureCornerLib(ensureJoinery(ensureEdgeLibs(s))))))))))))))))))))))))));
  // 0.64.380 (Ayden 2026-12-13, "there must be an easier way to have it understand that we want just the textures and to
  // not add any doors"): nothing folds door styles, templates or finishes on open any more (0.64.230 / 0.64.255 did, every
  // time, because imports kept making their own). Imports can't make them now (importShopOnly in mozimport.js); jobs folded
  // before stay as they were.
  // 0.64.255: Mozaik ranges drawn stretched to 45" (8" over the tops) and 36" fridges on the 30" model, once.
  if (!out.rangeFit1 && typeof mozRangeFit === 'function') { (out.rooms || []).forEach(r => (r.fixtures || []).forEach(f => { if (f.fromMozaik) mozRangeFit(f); })); out.rangeFit1 = 1; }
  // 0.64.56: seen panels left on the box sheet follow the finish; material words come off finish panels' names.
  if (!out.finShapes && typeof ensureFinishShapes === 'function') ensureFinishShapes(out);
  // 0.64.251: window curtains drawn as their own item become the window's Covering (fixtures.js).
  if (!out.winCover1 && typeof curtainsToWindows === 'function') { try { curtainsToWindows(out); } catch (_) {} out.winCover1 = 1; }
  // 0.57.3: bid shelves and products were placed from the wall's centerline end, half the corner wall's thickness inside it.
  if (!out.bidFace && typeof bidFaceFix === 'function') { const keep = S; S = out; try { bidFaceFix(out); } catch (_) {} finally { S = keep; } out.bidFace = 1; }
  // 0.59.27 (Ayden 2026-11-19: "fix what he did"): jobs imported from a bid before this get the support panels at the open ends
  // of their floating shelf stacks, once (Refuge Shelter: 14).
  if (!out.bidSupp && typeof bidShelfSupports === 'function') { const keep = S; S = out; const rid = out.roomId; try { out.rooms.forEach(r => { if ((r.cabinets || []).some(c => c.fromBid)) bidShelfSupports(r, true); }); } catch (_) {} finally { out.roomId = rid; S = keep; } out.bidSupp = 1; }
  // 0.59.32 (Ayden 2026-11-20: full-height fridge panels "on by default for most jobs"): bid jobs get theirs once. Other saved
  // jobs keep what they have; a fridge placed from now on brings its panels.
  if (!out.fridgeP && typeof addFridgePanels === 'function') { const keep = S; S = out; const rid = out.roomId; try { if (lay().fridgePanels) out.rooms.forEach(r => { if ((r.cabinets || []).some(c => c.fromBid)) addFridgePanels(r); }); } catch (_) {} finally { out.roomId = rid; S = keep; } out.fridgeP = 1; }
  // 0.64.22: end panel products at an island end run back over the island's back panel (islandBackCover in layout.js).
  if (typeof islandBackCover === 'function') try { islandBackCover(out); } catch (_) {}
  return out;
}
function loadLocal() { try { return migrate(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return null; } }
// The open job lives in its own file (see jobs.js); browser storage keeps a working copy too.
// The shop library (shoplib.js) loads first, so the job that opens gets the items saved in other jobs.
const loadState = async () => { if (typeof shopSetLoad === 'function') await shopSetLoad(); if (typeof hoodStdLoad === 'function') await hoodStdLoad(); if (typeof shopLibLoad === 'function') await shopLibLoad(); const s = await bootJobs(); return typeof shopLibOpen === 'function' ? shopLibOpen(s) : s; };
// 0.64.384: goes up on every save of the job or the price sheets, so things worked out from them (Products grid prices) know to redo.
var DATA_STAMP = 0;
function save() {
  if (typeof gplCowStep === 'function') gplCowStep(); // 0.64.623: drags that keep their own undo step
  DATA_STAMP++;
  if (typeof pop3Soon === 'function') pop3Soon(); // 0.64.469: the 3D in its own window builds the change (pop3d.js)
  if (typeof wdSync === 'function') wdSync(); // 0.63.5: cabinets stand out from a wall's stone or panels
  if (typeof keepAllOffCeiling === 'function') keepAllOffCeiling();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* the job file is the real copy */ }
  }, 400);
  saveJobSoon();
  if (typeof shopLibSoon === 'function') shopLibSoon(); // library items added, changed or deleted go to the shop library
}
// 0.64.558: jobRev counts every change to the job (an edit, undo, redo, a job opened), so anything kept from the job as
// it was (Print's built 3D scene, print.js printSceneKeep) knows when it is out of date.
let jobRev = 0;
function snapshot() { jobRev++; undoStack.push(JSON.stringify(S)); if (undoStack.length > 80) undoStack.shift(); redoStack = []; }
function mutate(fn, defer) {
  // 0.64.528: ghost options (ghostplans.js) are kept with the job, so a change made while they are set aside (a price, a
  // drawing) is made with them back in, and the undo step keeps them.
  if (typeof gplFull === 'function' && GPL.out) return gplFull(() => mutate(fn, defer));
  ui.intSel = []; // picked interior lines point at places that may move
  const gNew = typeof gplNewIds === 'function' ? gplNewIds() : null;
  snapshot(); fn(); attachRoom(S); if (gNew) gplTagNew(gNew);
  if (typeof gplCowStep === 'function') gplCowStep(true); // 0.64.623 ghost mode: a change to the job while drawing into an option is the option's
  // 0.64.528: what follows the cabinets beside it (end panels, fillers, corner depths, island backs...) follows the job as
  // drawn: a ghost option never changes a cabinet of the job. Formulas see every item (they drop any they can't find).
  // Raised floors and soffits are the room's, not the cabinets beside it: every item follows them.
  if (typeof floorSync === 'function') floorSync(); if (typeof soffitSync === 'function') soffitSync();
  const sync = () => { if (typeof topSitSync === 'function') topSitSync(); if (typeof apFrontSync === 'function') apFrontSync(); if (typeof pocketDoorsSync === 'function') pocketDoorsSync(); if (typeof fillerFrontSync === 'function') fillerFrontSync(); if (typeof panelDepthSync === 'function') panelDepthSync(); if (typeof panelStackSync === 'function') panelStackSync(); if (typeof cornerDepthSync === 'function') cornerDepthSync(); if (typeof panelRoomSync === 'function') panelRoomSync(); if (typeof panelItemSync === 'function') panelItemSync(); if (typeof islandBackCover === 'function') islandBackCover(S); if (typeof railFitAll === 'function') railFitAll(); if (typeof trimSync === 'function') trimSync(); if (typeof decorAplSync === 'function') decorAplSync(); if (typeof decorFitAll === 'function') decorFitAll(); };
  const asDrawn = fn2 => (typeof gplOnly === 'function' ? gplOnly(null, fn2) : fn2());
  asDrawn(sync); if (typeof recalcFormulas === 'function') recalcFormulas(); if (typeof helperSync === 'function') asDrawn(helperSync); save();
  if (defer) setTimeout(() => { const id = document.activeElement && document.activeElement.id; render(); if (id) { const el = document.getElementById(id); if (el) el.focus({ preventScroll: true }); } }, 0);
  else render();
}
function undoRedo(dir) {
  const from = dir < 0 ? undoStack : redoStack, to = dir < 0 ? redoStack : undoStack;
  if (!from.length) return;
  ui.intSel = [];
  const keepRoom = S.roomId;
  jobRev++; to.push(JSON.stringify(S)); S = attachRoom(JSON.parse(from.pop()));
  if (typeof gplCowSeen === 'function') gplCowSeen();
  if (S.rooms.some(r => r.id === keepRoom)) S.roomId = keepRoom;
  if (typeof wallChainFit === 'function') wallChainFit();
  fixSel(); save(); render();
}

/* ---------- Lookups ---------- */
// '_designer' is the cabinet open in the Designer, so the cabinet editor's face and interior tools work there too.
const cab = id => id === '_designer' ? desCabLive() : S.cabinets.find(c => c.id === id);
const wall = id => S.walls.find(w => w.id === id);
// SKINS: look-only stand-ins made by the Textures tab (textures.js), so drawings can find them by id too.
const SKINS = {};
const mat = id => S.materials.find(m => m.id === id) || (id && SKINS[id]) || undefined;
// Product libraries: the job's own, plus backup sets (like American Cabinets) to swap to when a job wants them.
// The set not in use waits in S.libSets, so its edits are kept, and cabinets placed from it still find their product.
const PRODUCT_LIBS = [{ id: 'main', name: 'My library' }, { id: 'american', name: 'American Cabinets', items: () => typeof AMERICAN_LIB !== 'undefined' ? AMERICAN_LIB : [] },
  { id: 'easy', name: 'Easy assembly (test)', items: easyLibItems },
  { id: 'doll', name: 'Mini cabinets', items: () => typeof DOLL_LIB !== 'undefined' ? DOLL_LIB : [], kit: s => typeof ensureDollKit === 'function' && ensureDollKit(s) }];
const libItem = id => S.library.find(l => l.id === id) || Object.values(S.libSets || {}).reduce((a, L) => a || (L || []).find(l => l.id === id), null);
function swapLibrary(id) {
  const cur = S.libSet || 'main', def = PRODUCT_LIBS.find(x => x.id === id); if (!def || id === cur) return;
  ui.placing = null; ui.libPeek = null;
  mutate(() => {
    if (id === 'easy') ensureEasyJoints(S);
    S.libSets = S.libSets || {}; S.libSets[cur] = S.library;
    if (def.kit) def.kit(S); // materials, templates and styles the set's products point at
    S.library = S.libSets[id] || (typeof shopLibSet === 'function' && shopLibSet(id, def.items ? def.items() : [])) || clone(def.items ? def.items() : []);
    delete S.libSets[id]; S.libSet = id;
    ui.libSel = S.library[0] && S.library[0].id;
  });
  flash('Products now come from ' + def.name + '. Cabinets already drawn stay as they are.');
}
const doorStyle = id => withFinish({ ...DOOR_DEFAULTS, ...(S.doorStyles.find(d => d.id === id) || S.doorStyles[0]) }, null);
const doorTpl = id => S.doorTemplates.find(d => d.id === id) || S.doorTemplates[0];
/* ---------- Door libraries (0.64.77, Ayden 2026-11-30: "i need to be able to enter different door libraries just in case
   im matching a lot of doors for one client it doesnt get messy and stays organized" + "a simple way to swap door libraries
   per job"). Every door style and door template sits in one library by name (x.lib; none = Main). S.doorLibs keeps the
   library names in order (empty ones too) and goes to the shop library. The job picks which library it uses
   (S.job.doorLib, blank = all of them): the Doors page shows that library, and every door style and door template picker
   in the job lists only its styles, plus any the job already uses so no pick ever goes missing. */
const DOOR_MAIN_LIB = 'Main';
const doorLibOf = x => (x && String(x.lib || '').trim()) || DOOR_MAIN_LIB;
function doorLibs() {
  const used = [...(S.doorStyles || []), ...(S.doorTemplates || [])].map(doorLibOf);
  return [...new Set([DOOR_MAIN_LIB, ...(S.doorLibs || []).filter(Boolean), ...used])];
}
// The job's door library, or '' for all of them (also when its library was renamed or deleted in another job).
const jobDoorLib = () => { const l = (S.job && S.job.doorLib) || ''; return l && doorLibs().includes(l) ? l : ''; };
const inJobDoorLib = x => { const l = jobDoorLib(); return !l || doorLibOf(x) === l; };
// Ids of door styles and templates this job points at (job, rooms, cabinets, faces, other templates), worked out once per redraw.
let doorUsedMemo = null;
function doorUsedIds() {
  if (doorUsedMemo) return doorUsedMemo;
  const txt = JSON.stringify([S.job && S.job.defaults, S.rooms, S.shapes, S.matTemplates && S.matTemplates.job]), set = new Set();
  [...(S.doorStyles || []), ...(S.doorTemplates || [])].forEach(x => { if (txt.includes('"' + x.id + '"')) set.add(x.id); });
  (S.doorTemplates || []).filter(t => set.has(t.id)).forEach(t => ['door', 'wallDoor', 'drawer', 'drawerTop', 'drawerBot', 'falseFront'].forEach(k => t[k] && set.add(t[k])));
  doorUsedMemo = set; Promise.resolve().then(() => { doorUsedMemo = null; });
  return set;
}
// The styles or templates a picker lists: the job's library, plus anything in use or named in keep.
function doorPickList(list, keep) {
  const l = jobDoorLib(); if (!l) return list || [];
  const k = new Set([].concat(keep || []).filter(Boolean)), used = doorUsedIds();
  return (list || []).filter(x => doorLibOf(x) === l || k.has(x.id) || used.has(x.id));
}
const doorStyleOpts = keep => opts(doorPickList(S.doorStyles, keep));
const doorTplOpts = keep => opts(doorPickList(S.doorTemplates, keep));
const cabMatT = id => S.matTemplates.cabinet.find(t => t.id === id) || S.matTemplates.cabinet[0];
// 0.64.325 (Ayden 2026-12-10, Covered Bridge pantry: "its a tounge and groove panel in those cabinets, i guess they would
// need to be panel backs", "we need to charge over $28.03 per sqft thats what it costs us"): a cabinet can have its own back
// material (c.backMat), like its own shelf material (c.shelfMat). Every place that builds, draws, drills or prices the
// cabinet reads its materials through cabMatTOf, so the back is cut, dadoed, drawn and priced at that material's
// thickness and cost. Nothing set = the template's back.
function cabMatTOf(c) {
  const t = cabMatT(cabSet(c, 'cabMatT'));
  return partTryOn(c && c.backMat && typeof mat === 'function' && mat(c.backMat) ? { ...t, back: c.backMat } : t, 'cab', c, t.id);
}
/* ---------- Part material What ifs (0.64.389, Ayden 2026-12-14: "for the what ifs i want a section to swap specific
   materials in a template, for example, swapping the bottoms of the drawer box only and not the sides") ----------
   A material template names the material of each kind of part it makes: a cabinet template its box (carcass), backs and
   shelves; a drawer box template its sides (with front and back) and bottoms. A part material What if swaps one of those
   for another material, in every template the job uses or in one, while the job is priced. partTry is the TOP layer of
   that resolution (like frontTry for fronts): cabMatTOf and cabDrawerMatT, which every builder, drawing and price reads
   materials through, put it on last, over a cabinet's own back (c.backMat) or shelf (c.shelfMat) pick and a drawer
   template's Bottom matches the box. Mini cabinets keep theirs. Only set by wiTry (whatif.js), so it is never saved. */
const PART_MATS = [
  { k: 'carcass', of: 'cab', label: 'Cabinet box (sides, top, bottom)' },
  { k: 'back', of: 'cab', label: 'Cabinet backs' },
  { k: 'shelf', of: 'cab', label: 'Shelves' },
  { k: 'sides', of: 'dbx', label: 'Drawer box sides, fronts and backs' },
  { k: 'bottom', of: 'dbx', label: 'Drawer box bottoms' },
];
let partTry = null;   // [{ part: 'dbx.bottom', mat, tpl }]: tpl '' = every template
function partTryOff(fn) { const was = partTry; try { partTry = null; return fn(); } finally { partTry = was; } }
function partTryOn(t, of, c, tplId) {
  if (!partTry || !partTry.length || !t || (c && /^mini-/.test(c.libId || '')) || /^mini-/.test(tplId || '')) return t;
  let o = t;
  partTry.forEach(x => {
    const [w, k] = String(x.part || '').split('.');
    if (w !== of || !k || !x.mat || (x.tpl && x.tpl !== tplId) || typeof mat !== 'function' || !mat(x.mat)) return;
    o = { ...o, [k]: x.mat, ...(k === 'shelf' ? { shelfTry: 1 } : {}) };
  });
  return o;
}
// The shop's tongue and groove back panel (3/4, $28.03 a sq ft = $896.96 a 4x8), added to a job the first time it is picked.
// 0.64.494 (Ayden 2026-12-16: "dont do the tongue and groove at my cost, i want to make money from those", "that one doesnt
// really need waste", "it needs a cost to actually supply and install it, there is a chance i dont supply it and just install",
// "not sure take a good estimated guess"): materials markup on (no longer noMark), no waste, labor per sq ft $10 to supply
// and install (addSq) or $6 to install only (instSq, when the owner supplies it: c.backOwner). The two labor rates are
// ESTIMATES (plain plank walls run $2-4/sq ft labor; these backs are fitted and finished in the shop) until Ayden types his.
const TG_LAB_EST = [10, 6];
// 0.64.580 (Ayden 2026-12-18: "since we have to buy tongue and groove our cost is 28.03 per linear foot", "4\" strips",
// "no tounge and groove is priced at linear foot"): T&G is bought as 4" boards at $28.03 a linear foot (about $84 a sq ft),
// not a $28.03 a sq ft sheet. A material with a Cost per linear foot (m.lfCost) and a Board width (m.boardW) is priced by the
// boards a part takes: rows across its width (rounded up) x its length (pricing.js boardFt).
const TG_LF = { lfCost: 28.03, boardW: 4 };
const TG_BACK_MAT = { id: 'm-tg34', name: 'Tongue and groove panel 3/4 (W1 white oak)', kind: 'sheet', thick: 0.75, sheetW: 48, sheetL: 96, grain: true, cost: 896.96, color: '#b89a72', texture: 'textures/Wood/Oak/Aged Oak Tongue and Groove.jpg', procedural: null, texScale: 24, waste: 0, addSq: TG_LAB_EST[0], instSq: TG_LAB_EST[1], ...TG_LF };
function ensureTGBack() { if (!S.materials.some(m => m.id === TG_BACK_MAT.id)) S.materials.push({ ...TG_BACK_MAT }); return TG_BACK_MAT.id; }

const drawerMatT = id => S.matTemplates.drawer.find(t => t.id === id) || S.matTemplates.drawer[0];
/* ---------- Solid wood drawer boxes (0.63.47, Ayden 2026-11-25: "Solid Wood drawers with a way to easily change materials
   without changing the template, so i can do solid oak drawers or any wood i want, and the texture changeable as well").
   A drawer material template with wood:1 (Solid wood boxes) takes its sides, front and back from the Drawer wood pick
   (setting 'drawerWood', job / room / cabinet like the other picks). The pick is a real material in Libraries › Materials,
   so the cut list, CNC Cutlist and price follow it; picking a species from the list adds it once at the template's thickness
   (woodT, 5/8 by default) with its wood photo. The bottom stays the template's (1/4 ply). ---------- */
// $ per board foot is a starting cost only (Ayden can change the material's cost); the photo is from the texture library.
const WOOD_SPECIES = [
  { n: 'White oak', tex: 'Wood/Oak/Oak Rift Sawn.jpg', col: '#ceb389', bf: 9 },
  { n: 'Red oak', tex: 'Wood/Oak/Oak-Red.jpg', col: '#d58f5c', bf: 6 },
  { n: 'Hard maple', tex: 'Wood/Maple/Clear Maple.jpg', col: '#e0c3a1', bf: 7 },
  { n: 'Walnut', tex: 'Wood/Walnut/Walnut.jpg', col: '#7b5941', bf: 14 },
  { n: 'Cherry', tex: 'Wood/Cherry/Cherry Natural.jpg', col: '#e4bf89', bf: 10 },
  { n: 'Alder', tex: 'Wood/Alder/Alder.jpg', col: '#d29e6d', bf: 6 },
  { n: 'Hickory', tex: 'Wood/Hickory/Natural Hickory.jpg', col: '#b69566', bf: 7 },
  { n: 'Ash', tex: 'Wood/Misc/Ash.jpg', col: '#d9c1a9', bf: 7 },
  { n: 'Birch', tex: 'Wood/Misc/Birch.jpg', col: '#e5c29f', bf: 6 },
  { n: 'Beech', tex: 'Wood/Misc/Beech.jpg', col: '#bf895d', bf: 7 },
  { n: 'Poplar', tex: 'Wood/Misc/Whitewood.jpg', col: '#d1d2cc', bf: 4 },
  { n: 'Pine', tex: 'Wood/Misc/Pine Clear.jpg', col: '#ddc094', bf: 4 },
  { n: 'Mahogany', tex: 'Wood/Misc/Mahogany.jpg', col: '#9b4624', bf: 12 },
];
// Glued-up blanks 12 wide by 8 ft, so a cost per board foot is 8 bd ft a "sheet" (4/4 stock milled down).
const WOOD_BLANK = { w: 12, l: 96 };
const WOOD_BOX_TPL = { id: 'dt-solid', name: 'Solid wood boxes', sides: '', bottom: 'm-bot', wood: 1, woodT: 0.625 };
const woodTpl = t => !!(t && t.wood);
// The material for a species at a thickness: the job's own when it has one (same species and thickness), else a new one.
// Only call inside mutate (it may add to S.materials).
function woodMatFor(s, name, thick, own) {
  const nm = String(name || '').trim(); if (!nm) return '';
  const key = nm.toLowerCase(), hit = s.materials.find(m => (m.wood || '').toLowerCase() === key && Math.abs(+m.thick - thick) < 0.02);
  if (hit) return hit.id;
  const sp = WOOD_SPECIES.find(x => x.n.toLowerCase() === key) || {}, o = own || {};
  const tex = o.tex || (sp.tex ? 'textures/' + sp.tex : null), bf = o.bf != null ? +o.bf : sp.bf != null ? sp.bf : 8;
  const m = { id: uid('m'), name: `${fmtThick(thick)} ${nm}`, kind: 'solid', wood: nm, thick, sheetW: WOOD_BLANK.w, sheetL: WOOD_BLANK.l, grain: true,
    cost: Math.round(bf * WOOD_BLANK.w * WOOD_BLANK.l / 144 * 100) / 100, color: o.col || sp.col || '#c9a77a', texture: tex, procedural: tex ? null : 'oak', texScale: 24 };
  if (s.matGrouped) m.group = 'Solid wood';
  s.materials.push(m);
  // 0.64.98: and its 1/4 bottom sheet, for drawer boxes whose bottom matches the box.
  if (typeof dbxBotFit === 'function') dbxBotFit(s, m, '', false);
  return m.id;
}
// Every job gets the Solid wood boxes template once, in 5/8 white oak, with a 1/4 bottom the job already has.
function ensureWoodBox(s) {
  if (!s || s.woodBox || !Array.isArray(s.materials) || !s.matTemplates || !Array.isArray(s.matTemplates.drawer)) return s;
  if (!s.matTemplates.drawer.some(t => t.wood)) {
    const t = clone(WOOD_BOX_TPL), d0 = s.matTemplates.drawer.find(x => s.materials.some(m => m.id === x.bottom && Math.abs(+m.thick - 0.25) < 0.04)) || s.matTemplates.drawer[0] || {};
    if (!s.materials.some(m => m.id === t.bottom)) t.bottom = d0.bottom || '';
    t.sides = woodMatFor(s, 'White oak', t.woodT);
    if (s.matTemplates.drawer.some(x => x.id === t.id)) t.id = uid('dt');
    s.matTemplates.drawer.push(t);
  }
  s.woodBox = 1; return s;
}
// The wood a cabinet's (or a room's) drawer boxes are made of: the Drawer wood pick, when its drawer template is solid wood.
const drawerWoodOf = (c, r) => { const id = c ? cabSet(c, 'drawerWood') : roomSet('drawerWood', r), m = id && mat(id); return m && (m.kind || 'sheet') !== 'top' ? m : null; };
// The drawer material template a cabinet builds with: its pick, with the sides swapped for the Drawer wood when solid wood.
function cabDrawerMatT(c, r) {
  let t = drawerMatT(c ? cabSet(c, 'drawerMatT') : roomSet('drawerMatT', r));
  if (woodTpl(t)) { const m = drawerWoodOf(c, r); if (m && m.id !== t.sides) t = { ...t, sides: m.id, name: `${t.name}, ${m.wood || m.name}` }; }
  // 0.64.98: a template set to Bottom matches the box cuts its bottom from the 1/4 sheet of what its sides are.
  if (t && t.botFit) { const b = dbxBotFit(S, mat(t.sides), t.bottom, true); if (b && b !== t.bottom) t = { ...t, bottom: b }; }
  // 0.64.389: a part material What if goes on last, over everything above.
  return partTryOn(t, 'dbx', c, t && t.id);
}
// 0.64.98 (Ayden 2026-11-30: "have all drawer boxes match their bottoms same way we did the backs"): a drawer box's 1/4
// bottom is the sheet of what its sides are cut from.
//   - Melamine sides: 1/4 White Melamine (drawer bottoms).
//   - Solid wood sides (Drawer wood pick, or White oak by default): "<Wood> Veneer 1/4 (drawer bottoms)", added to the job
//     when a wood is first used, priced from the species against oak ($65 a sheet for white oak).
//   - Any other sides (5/8 Baltic Birch...): the 1/4 sheet of the same name (1/4 Baltic Birch).
//   - Nothing fits: the template's own Bottom.
// Each drawer box template has "Bottom matches the box" (Libraries › Drawer boxes, on to start); off uses its own Bottom.
// dry: adds nothing (build time), returns cur when the sheet isn't in the job yet.
const DBX_BOT_OAK = 65;
function dbxBotFit(s, sm, cur, dry) {
  if (!s || !sm || !Array.isArray(s.materials)) return cur;
  const sheets = s.materials.filter(x => (x.kind || 'sheet') === 'sheet' && !x.doorBuy && Math.abs(+x.thick - 0.25) < 0.04), n = String(sm.name || '');
  // 0.64.335: the 1/4 listed as a size of the sides' material comes first.
  { const fam = typeof famThick === 'function' && famThick(sm, 0.25, s.materials); if (fam) return fam.id; }
  if (/melamine|\btfl\b/i.test(n)) {
    const hit = sheets.find(x => x.id === 'm-mel14') || sheets.find(x => x.id === 'm-dbx-mel14') || sheets.find(x => /white/i.test(x.name || '') && /melamine/i.test(x.name || ''));
    return hit ? hit.id : cur;
  }
  // 0.64.112: the 1/4 of the same material, the sheet the backs use too (Rustic Oak sides -> Rustic White Oak Veneer 1/4).
  const k = sheetKey(sm.wood || n), hit = sheetTwin(sheets, k);
  if (hit) return hit.id;
  const wood = sm.wood || ((sm.kind || 'sheet') === 'solid' ? [...k].join(' ') : '');
  if (!wood || dry) return cur;
  const lw = String(wood).toLowerCase(), sp = (typeof WOOD_SPECIES !== 'undefined' && WOOD_SPECIES.find(x => x.n.toLowerCase() === lw)) || {}, nm = String(wood).trim().replace(/\b\w/g, ch => ch.toUpperCase());
  // No 1/4 of this wood in the materials yet: the new sheet takes its sheet size from the same wood's other sheets (3/4 veneer).
  // 0.64.115 (Ayden 2026-12-01: "I'll type each price myself"): its starting cost is 65% (QTR_SHARE) of that wood's 3/4 sheet, like a back's
  // 1/4 (backFit), else $65 for white oak scaled by the wood's $/bd ft, and it is flagged (costGuess) until a cost is typed.
  const big = s.materials.find(x => (x.kind || 'sheet') === 'sheet' && !x.doorBuy && sheetTwin([x], k) && +x.sheetW && +x.sheetL) || {};
  const m = { id: uid('m'), name: `${nm} Veneer 1/4`, kind: 'sheet', thick: 0.25, sheetW: +big.sheetW || 49, sheetL: +big.sheetL || 97, grain: true, cost: +big.cost > 0 && +big.thick > 0.5 ? Math.round(+big.cost * QTR_SHARE) : Math.round(DBX_BOT_OAK * (sp.bf || 9) / 9), color: sm.color || sp.col || '#c9a77a', texture: sm.texture || null, procedural: sm.texture ? null : (sm.procedural || 'oak'), texScale: 24, costGuess: 1 };
  s.materials.push(s.matGrouped && typeof matGroupGuess === 'function' ? { ...m, group: matGroupGuess(m) } : m); return m.id;
}
// 0.64.112 (Ayden 2026-11-30: "the drawer bottoms out of rustic oak and rustic oak 1/4 are the same, that applies to
// everything, its not a specific material for drawer bottoms just the 1/4 of the same material", "same thing with the backs",
// "its so when i optimize there is only one of the same material, and it makes it easier to order"): a material is named by
// what it is, never by what it's used for. sheetKey: the words that say what a sheet is (wood, grade, color), without its
// thickness, "Veneer"/"Ply" and a use in brackets ("(backs)", "(drawer bottoms)", "(drawer boxes)"). "(prefinished)",
// "(paint grade)" stay: they are a different sheet.
// A material's name without what it's used for: "(backs)", "(drawer bottoms)", "(backs, bottoms)", "(door panels)", "(panels)"
// come off; "(paint grade door panels)" keeps "(paint grade)".
const SHEET_USE_RE = /\b(drawer\s+)?(backs?|bottoms?|boxes|door\s+panels?|panels?)\b/gi;
const sheetClean = n => String(n || '').replace(/\(([^)]*)\)/g, (all, inner) => { const t = inner.replace(SHEET_USE_RE, ' ').replace(/\s*(,|&|\band\b)\s*/gi, ',').split(',').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean).join(', '); return t ? `(${t})` : ''; }).replace(/\s+/g, ' ').trim();
const sheetUse = n => sheetClean(n) !== String(n || '').replace(/\s+/g, ' ').trim();
function sheetKey(name) {
  return new Set(sheetClean(name).toLowerCase().replace(/[(),]/g, ' ').replace(/(^|\s)(\d+\s*\/\s*\d+|\d*\.\d+|\d+)("|in|mm)?(?=\s|$)/g, ' ')
    .split(/\s+/).filter(w => w && !['veneer', 'ply', 'plywood', 'sheet', 'solid'].includes(w)));
}
// The 1/4 sheet that is the same material: the same words, or the same plus "white" (Rustic Oak = Rustic White Oak).
function sheetTwin(sheets, k, skip) {
  if (!k.size) return null;
  // 0.64.114: either way round ("Rustic White Oak" finds "Rustic Oak Veneer 1/4" too), so one wood never gets two 1/4 sheets.
  const same = x => { const o = sheetKey(x.name), miss = [...k].filter(w => !o.has(w)), extra = [...o].filter(w => !k.has(w)); return [...miss, ...extra].every(w => w === 'white') ? miss.length + extra.length : -1; };
  let best = null, bs = 9;
  sheets.forEach(x => { if (x === skip) return; const v = same(x); if (v >= 0 && (v < bs || (v === bs && !sheetUse(x.name)))) { best = x; bs = v; } });
  return best;
}
// 0.64.385 (Ayden 2026-12-14: "for the 1/4 assume like 65% of the 3/4 cost if i dont assign a price"): a 1/4 sheet whose
// cost the program guessed (costGuess: nobody typed one) costs 65% of its 3/4 sheet, and follows it when the 3/4 price
// changes. Its 3/4 = the 3/4 listed with it (Materials › Sizes available), else the 3/4 of the same material by name
// (sheetTwin: "Rustic Oak Veneer 1/4" -> "Rustic White Oak Veneer 3/4"). Every price reads it through matLibCost (the
// library price) or matCost (the job's price), so the quote, Edit prices, Materials and the order list agree.
const QTR_SHARE = 0.65;
function quarterBig(m, mats) {
  if (!m || !m.costGuess || (m.kind || 'sheet') !== 'sheet' || m.doorBuy || Math.abs((+m.thick || 0) - 0.25) > 0.04) return null;
  const fam = famThick(m, 0.75, mats); if (fam) return fam;
  const all = mats || (typeof S !== 'undefined' && S.materials) || [];
  const big = all.filter(x => x !== m && (x.kind || 'sheet') === 'sheet' && !x.doorBuy && Math.abs((+x.thick || 0) - 0.75) < 0.04);
  return sheetTwin(big, sheetKey(m.name));
}
// The cost of m from its 3/4 (costOf reads the 3/4's cost), or null when m is not a guessed 1/4 or its 3/4 has no cost.
function quarterGuess(m, costOf, mats) {
  const big = quarterBig(m, mats), c = big ? +costOf(big) || 0 : 0;
  return c > 0 ? Math.round(c * QTR_SHARE * 100) / 100 : null;
}
// A material's library cost per sheet (Materials, before any job's own price).
const matLibCost = (m, mats) => { if (!m) return 0; const q = quarterGuess(m, x => matLibCost(x, mats), mats); return q != null ? q : +m.cost || 0; };
/* ---------- Sheet sizes and thicknesses of one material (0.64.335) ---------- */
// Ayden 2026-12-11: "an option ... to list the size of materials available so the cabinets can autoselect what they need";
// "3/4 melamine 1/4 would be part of the same material but i can say it has both".
// Sheet sizes: the material's own sheet (sheetW x sheetL at cost) is its first size; m.sizes [{ w, l, cost }] are the other
// sheets sold in the same thickness (49 x 121...). Every part goes on the smallest sheet it fits (1" clear, along the grain
// when the material has grain). The cut list, CNC file, sheet counts, shop hours and price all ask sheetFor, and the longest
// sheet sets how long a panel can be before it is cut in two. A material with no other sizes works exactly as before.
// Thicknesses: another material (its own thickness, sheets and cost, so the cut list and orders still have one material per
// sheet) is a size of this one when m2.sizeOf = this id. Backs and drawer bottoms take the 1/4 from that list first
// (backFit, dbxBotFit) and only then go by name.
const SHEET_CLEAR = 1;
function matSheets(m) {
  if (!m) return [];
  const main = { w: +m.sheetW || 49, l: +m.sheetL || 97, cost: matLibCost(m), i: 0 };
  const more = (m.kind || 'sheet') === 'sheet' && Array.isArray(m.sizes) ? m.sizes.map((s, j) => ({ w: +(s && s.w) || 0, l: +(s && s.l) || 0, cost: +(s && s.cost) || 0, i: j + 1 })).filter(s => s.w > 0 && s.l > 0) : [];
  return [main, ...more];
}
const matHasSizes = m => matSheets(m).length > 1;
const sheetFits = (s, L, W, grain) => { const a = s.l - SHEET_CLEAR + 1e-6, b = s.w - SHEET_CLEAR + 1e-6; return (L <= a && W <= b) || (!grain && L <= b && W <= a); };
// 0.64.390 (Ayden 2026-12-14, Argil (2) laundry 100" tall panels: "it cant be this size without a larger sheet that cost
// more, a 4x10"): a part longer than every sheet listed for its material is cut from a 4 x 10. When the material
// lists no 4 x 10 of its own (Libraries > Materials > Sizes available), one is added for it: its own sheet's width, 2 ft longer,
// costing BIG_SHEET_SHARE times its own sheet (a 4 x 10 costs more than a 4 x 8 by the sq ft as well). Price, cut list sheet
// counts, shop hours and the CNC file (its own "49 x 121" sheet) all get it through sheetFor. Parts that fit a listed sheet
// work exactly as before, and how long a piece can be before it is cut in two (sheetMaxLen) still goes by the listed sheets.
// It is 2 ft longer than the material's own sheet (48 x 96 -> 48 x 120, 49 x 97 -> 49 x 121).
const BIG_SHEET_ADD = 24, BIG_SHEET_SHARE = 1.5, BIG_SHEET_I = 99;
function sheetBig(m) {
  if (!m || (m.kind || 'sheet') !== 'sheet' || m.doorBuy) return null;
  const l = (+m.sheetL || 97) + BIG_SHEET_ADD, all = matSheets(m); if (all.some(s => s.l >= l - 1)) return null;
  const w = +m.sheetW || 49;
  return { w, l, cost: Math.round(matLibCost(m) * BIG_SHEET_SHARE * 100) / 100, i: BIG_SHEET_I, auto: true };
}
// Every sheet a part of m can be cut from: the listed ones, then the automatic 4 x 10 when there is one.
const matSheetsAll = m => { const b = sheetBig(m); return b ? [...matSheets(m), b] : matSheets(m); };
// The sheet a part L x W is cut from: the smallest that fits, else the biggest. Its i is 0 for the material's own sheet.
// With no L, or for a material with one size whose sheet the part fits, the material's own sheet as before.
function sheetFor(m, L, W) {
  const own = matSheets(m), grain = !!(m && m.grain), big = L == null ? null : sheetBig(m);
  // The automatic 4 x 10 only for a part it fits; one too big for any sheet stays where it was.
  const all = big && sheetFits(big, +L || 0, +W || 0, grain) ? [...own, big] : own;
  if (all.length < 2) return all[0] || null;
  const fit = all.filter(s => sheetFits(s, +L || 0, +W || 0, grain)).sort((p, q) => p.w * p.l - q.w * q.l || p.i - q.i);
  return fit[0] || all.slice().sort((p, q) => q.l - p.l || q.w * q.l - p.w * p.l)[0];
}
// True when a part of m is cut from a sheet other than the material's own (another listed size or the automatic 4 x 10).
const sheetOther = (m, L, W) => { const s = m ? sheetFor(m, L, W) : null; return !!(s && s.i); };
// One sheet's cost. A job's own price for the material (Edit prices) moves its other sizes by the same share.
function sheetCost(m, s, cost0) {
  const c0 = cost0 == null ? matLibCost(m) : +cost0 || 0;
  if (!s || !s.i) return c0;
  if (!(s.cost > 0)) return c0 / ((+m.sheetW || 49) * (+m.sheetL || 97)) * s.w * s.l;
  return matLibCost(m) > 0 ? s.cost * c0 / matLibCost(m) : s.cost;
}
// How long a part of this material can be: the longest sheet less 1".
const sheetMaxLen = m => Math.max(12, (matHasSizes(m) ? Math.max(...matSheets(m).map(s => s.l)) : ((m && m.sheetL) || 97)) - SHEET_CLEAR);
// A key for areas kept by sheet: the material id, plus "@i" for its other sheet sizes (shop hours, sheet counts).
const sheetAreaKey = (m, L, W) => { const s = m ? sheetFor(m, L, W) : null; return s && s.i ? m.id + '@' + s.i : m.id; };
// The material and sheet of such a key.
function sheetOfKey(k) { const [id, i] = String(k).split('@'), m = typeof mat === 'function' ? mat(id) : null; return { m, s: m ? (matSheetsAll(m).find(x => x.i === (+i || 0)) || matSheets(m)[0]) : null }; }
const sheetName = s => `${fmtLen(s.w)} × ${fmtLen(s.l)}`;
// Sheets to buy for areas by sheet ({ i: square inches }), 15% waste: { n, cost, list: [{ s, n }] }.
function sheetsToBuy(m, byI) {
  const list = matSheetsAll(m).map(s => ({ s, n: Math.ceil(((byI || {})[s.i] || 0) * 1.15 / (s.w * s.l) - 1e-9) })).filter(x => x.n > 0);
  return { n: list.reduce((a, x) => a + x.n, 0), cost: list.reduce((a, x) => a + x.n * sheetCost(m, x.s), 0), list };
}
// The materials that are sizes of one material: its root first.
function matFamily(m, mats) {
  const all = mats || (typeof S !== 'undefined' && S.materials) || []; if (!m) return [];
  const root = (m.sizeOf && all.find(x => x.id === m.sizeOf)) || m;
  return [root, ...all.filter(x => x !== root && x.sizeOf === root.id)];
}
// The size of m's material in thickness t (a sheet, not bought doors), or null.
function famThick(m, t, mats) {
  return matFamily(m, mats).find(x => x !== m && (x.kind || 'sheet') === 'sheet' && !x.doorBuy && Math.abs((+x.thick || 0) - t) < 0.04) || null;
}
// Every job load: 1/4 sheets named for a use ("(backs)", "(drawer bottoms)") join the sheet of the same material, or, with no
// twin, lose the use from their name. Every place that pointed at the old one (templates, cabinets, rooms, parts) points at
// the one kept, so the cut list, the optimizer and the order list show the material once.
function ensureOneSheet(s) {
  if (!s || !Array.isArray(s.materials)) return s;
  const quarter = () => s.materials.filter(x => (x.kind || 'sheet') === 'sheet' && !x.doorBuy && Math.abs(+x.thick - 0.25) < 0.04);
  const map = {};
  // Two sheets (or two solid woods) with the same name and thickness (White Oak Veneer 1/4 added twice) are one. 0.64.113 (Ayden
  // 2026-12-01: "it needs to use the cost and sheet size from the material template"): the library material stays, the one named by
  // what it is, never a "(drawer bottoms)"/"(backs)" copy, so its cost and sheet size are what the cut list, optimizer and price use.
  const seen = new Map(), byId = id => s.materials.find(y => y.id === id);
  s.materials.forEach(x => { if (!['sheet', 'solid'].includes(x.kind || 'sheet') || x.doorBuy) return; const k = (x.kind || 'sheet') + '|' + ((x.kind || 'sheet') === 'sheet' ? sheetClean(x.name) : String(x.name || '')).toLowerCase() + '|' + (Math.round((+x.thick || 0) * 64));
    if (!seen.has(k)) { seen.set(k, x.id); return; }
    const was = byId(seen.get(k));
    if ((x.kind || 'sheet') === 'sheet' && sheetUse(was.name) && !sheetUse(x.name)) { map[was.id] = x.id; Object.keys(map).forEach(a => { if (map[a] === was.id) map[a] = x.id; }); seen.set(k, x.id); }
    else map[x.id] = was.id; });
  // The melamine backs sheet and the melamine drawer bottoms sheet are one.
  if (s.materials.some(x => x.id === 'm-mel14') && s.materials.some(x => x.id === 'm-dbx-mel14')) { map['m-dbx-mel14'] = 'm-mel14'; delete map['m-mel14']; }
  // 0.64.114 (audit 2026-12-01): the same for the 3/4. The melamine drawer boxes were added before the cabinet melamine, so every
  // job had "3/4 White Melamine" at $0 for the box sides and "3/4 Melamine" at $40 for the boxes: one sheet, listed twice in the
  // cut list, optimizer and orders. The boxes use the cabinet's 3/4 Melamine (its cost and sheet size).
  { const a = byId('m-mel34'), b = byId('m-dbx-mel34');
    if (a && b && (a.kind || 'sheet') === 'sheet' && (b.kind || 'sheet') === 'sheet' && Math.abs(+a.thick - +b.thick) < 0.04 && /melamine/i.test(a.name || '') && /melamine/i.test(b.name || '')
      && String(a.color || '').toLowerCase() === String(b.color || '').toLowerCase() && !a.texture && !b.texture) { map['m-dbx-mel34'] = 'm-mel34'; delete map['m-mel34']; } }
  quarter().forEach(x => {
    if (map[x.id] || !sheetUse(x.name)) return;
    const tw = sheetTwin(quarter().filter(y => !map[y.id]), sheetKey(x.name), x);
    if (tw && !sheetUse(tw.name)) map[x.id] = tw.id;
  });
  if (Object.keys(map).length) {
    const walk = o => { if (Array.isArray(o)) { o.forEach((v, i) => { if (typeof v === 'string' && map[v]) o[i] = map[v]; else if (v && typeof v === 'object') walk(v); }); return; }
      Object.keys(o).forEach(k => { const v = o[k]; if (typeof v === 'string' && map[v]) o[k] = map[v]; else if (v && typeof v === 'object') walk(v); }); };
    s.materials = s.materials.filter(x => !map[x.id]);
    Object.keys(s).forEach(k => { if (k !== 'materials' && s[k] && typeof s[k] === 'object') walk(s[k]); });
  }
  s.materials.forEach(x => { const nm = String(x.name || ''); if ((x.kind || 'sheet') === 'sheet' && sheetUse(nm)) x.name = sheetClean(nm); });
  // 0.64.114: solid wood is named by what it is too ("5/8 White oak", not "5/8 White oak (drawer boxes)"); it is found by its wood.
  s.materials.forEach(x => { const nm = String(x.name || ''); if (x.kind === 'solid' && x.wood && /\(\s*drawer\s+boxes?\s*\)/i.test(nm)) x.name = nm.replace(/\s*\(\s*drawer\s+boxes?\s*\)/i, '').trim(); });
  // 0.64.114: a sheet renamed since it was grouped ("Maple Veneer 1/4 (backs)" is now "Ply 1/4 (prefinished)") moves to the group
  // its name says, so a job lists it where a new job does.
  s.materials.forEach(x => { if (x.group === 'Veneers' && (x.kind || 'sheet') === 'sheet' && !/veneer/i.test(x.name || '') && typeof matGroupGuess === 'function') { const g = matGroupGuess(x); if (g && g !== 'Other') x.group = g; } });
  // 0.64.114: a wood finish whose door panel sheet is its own 3/4 (Rift White Oak, Rustic White Oak) uses the 1/4 of that wood
  // when the job has one, like Alder and Red Oak: bought door panels are ordered in it and seen backs are cut from it. Once.
  if (!s.finPanel14 && Array.isArray(s.finishes)) {
    const q = s.materials.filter(x => (x.kind || 'sheet') === 'sheet' && !x.doorBuy && Math.abs(+x.thick - 0.25) < 0.04);
    s.finishes.forEach(f => { const m = f && f.panel && f.panel === f.front && byId(f.panel); if (!m || !(+m.thick > 0.5) || !/veneer|ply/i.test(m.name || '')) return;
      const tw = sheetTwin(q, sheetKey(m.name)); if (tw && !/paint/i.test(tw.name) === !/paint/i.test(m.name)) f.panel = tw.id; });
    s.finPanel14 = 1;
  }
  // The Maple (paint grade) finish was "Painted Maple" in jobs from before 0.64.54: a finish is named by its material.
  (s.finishes || []).forEach(f => { if (f && f.id === 'fin-pmaple' && String(f.name || '').trim() === 'Painted Maple') f.name = 'Maple (paint grade)'; });
  return s;
}
// 0.64.115 (Ayden 2026-12-01: 7th & Main's "Battle Creek Oak TFM" finish "is laminate so it would get its own sheet cost"):
// a finish is its material. A finish named for its own product (a color, a laminate, a stain line) that was pointed at a sheet
// another finish or the cabinet boxes also use (the plain 3/4 Melamine) gets its own sheet, named after the finish, so the cut
// list, optimizer and orders say what is really cut and it can carry its own cost. The new sheet starts at the old sheet's cost
// (nothing is priced differently until its cost is set). Words that only say how a sheet is finished don't count. Once per job.
const LAM_SHEET_GUESS = [225, 130];
const FIN_PLAIN = new Set(['laminate', 'melamine', 'paint', 'painted', 'grade', 'finish', 'natural', 'stain', 'stained', 'white', 'clear', 'prefinished', 'and', 'the', 'hdm']);
// The first Meets picker (0.64.100) put a plain copy of the other room's doorway, centred on the wall picked, and kept no
// note that it had done so; trying a few walls left those copies behind, drawn over cabinets (Ayden 2026-12-01, Butlers
// Pantry: "there is a doorway that doesnt exist", "two doorways"). Such a copy leads nowhere, sits exactly centred on its
// wall, is the same doorway (kind, style, size, Mozaik mark) as one in another room that leads into this room, and is not
// that room's own linked doorway. Those are dropped. Once per job.
function ensureStrayDoorways(s) {
  if (!s || s.strayDoor1201 || !Array.isArray(s.rooms)) return s;
  s.strayDoor1201 = 1;
  s.rooms.forEach(r => {
    const into = s.rooms.filter(o => o !== r).flatMap(o => (o.fixtures || []).filter(f => f.leadsTo === r.id));
    if (!into.length) return;
    r.fixtures = (r.fixtures || []).filter(g => {
      if (!/^(door|opening)$/.test(g.kind) || g.leadsTo || g.leadsDoor || g.meetFor) return true;
      const w = (r.walls || []).find(x => x.id === g.wall); if (!w) return true;
      const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
      if (Math.abs(+g.off - Math.max(0, (L - g.w) / 2)) > 0.01) return true;
      const twin = into.some(f => f.kind === g.kind && f.lib === g.lib && Math.abs(f.w - g.w) < 0.01 && Math.abs(f.h - g.h) < 0.01 && !!f.fromMozaik === !!g.fromMozaik && f.leadsDoor !== g.id);
      return !twin;
    });
  });
  return s;
}
function ensureFinishSheets(s) {
  if (!s || s.finOwn1 || !Array.isArray(s.finishes) || !Array.isArray(s.materials)) return s;
  s.finOwn1 = 1;
  const M = id => s.materials.find(x => x.id === id), ROLES = ['front', 'panel', 'sheet', 'solid'];
  const boxes = new Set(((s.matTemplates || {}).cabinet || []).flatMap(t => [t.carcass, t.shelf, t.toeKick]));
  s.finishes.forEach((f, i) => {
    const m = f && M(f.front || f.sheet); if (!m || (m.kind || 'sheet') !== 'sheet' || m.doorBuy) return;
    const shared = boxes.has(m.id) || s.finishes.some((g, j) => j !== i && g && ROLES.some(r => g[r] === m.id));
    if (!shared) return;
    const mk = sheetKey(m.name), own = [...sheetKey(f.name)].filter(w => !FIN_PLAIN.has(w) && !mk.has(w) && !/^\d+$/.test(w));
    if (!own.length) return;
    const nm = `${fmtThick(+m.thick || 0.75)} ${String(f.name).trim()}`;
    let n = s.materials.find(x => String(x.name || '').trim().toLowerCase() === nm.toLowerCase() && Math.abs(+x.thick - +m.thick) < 0.02);
    if (!n) {
      n = { ...clone(m), id: uid('m'), name: nm, costGuess: 1 };
      if (/\btfm\b|\btfl\b|melamine|laminate|\bhpl\b|\bplam\b/i.test(nm) || /melamine/i.test(m.name || '')) n.fin = 'pre';
      if (typeof matGroupGuess === 'function' && (m.group || s.matGrouped)) n.group = matGroupGuess(n);
      // Ayden 2026-12-01: "until i get the cost just assume like $225 per sheet of 3/4 laminate and $130 per 1/4".
      if (/\btfm\b|\btfl\b|laminate|\bhpl\b|\bplam\b/i.test(nm) || matSheetGroup(nm) === 'Laminate') n.cost = +n.thick > 0.5 ? LAM_SHEET_GUESS[0] : LAM_SHEET_GUESS[1];
      if (typeof bidFinishPick === 'function') { const t = bidFinishPick(f.name); if (t && !t.startsWith('#')) { n.texture = t; n.procedural = null; } else if (t) n.color = t; }
      s.materials.push(n);
    }
    ROLES.forEach(r => { if (f[r] === m.id) f[r] = n.id; });
  });
  return s;
}
// Once per job (flag dbxBotFit): every drawer box template starts with Bottom matches the box on, and each solid wood the job
// already uses for drawer sides gets its 1/4 bottom sheet. Later woods add theirs when picked (woodMatFor).
function ensureDbxBotFit(s) {
  if (!s || !Array.isArray(s.materials) || !s.matTemplates || !Array.isArray(s.matTemplates.drawer)) return s;
  if (!s.dbxBotFit) { s.matTemplates.drawer.forEach(t => { if (t && t.botFit === undefined) t.botFit = 1; }); s.dbxBotFit = 1; }
  s.materials.filter(m => m.kind === 'solid' && m.wood).forEach(m => dbxBotFit(s, m, '', false));
  return s;
}
// Material templates (0.48.2): one pick for the job that sets its door template, cabinet materials and drawer materials together, like Mozaik's.
const MAT_SET_KEYS = ['doorT', 'finish', 'cabMatT', 'drawerMatT'];
// The finish a door template's base door was made in before finishes existed.
function finFromTpl(s, id) {
  const t = (s.doorTemplates || []).find(x => x.id === id) || (s.doorTemplates || [])[0], d = t && (s.doorStyles || []).find(x => x.id === t.door);
  const f = d && (s.finishes || []).find(x => x.front === d.mat); return f ? f.id : ((s.job || {}).defaults || {}).finish || '';
}
function ensureMatSets(s) {
  const mt = s.matTemplates; if (!mt) return s;
  if (Array.isArray(mt.job)) { mt.job.forEach(t => { if (!t.finish) t.finish = finFromTpl(s, t.doorT); }); return s; }
  const has = (list, id) => (list || []).some(x => x.id === id), ok = t => has(s.doorTemplates, t.doorT) && has(mt.cabinet, t.cabMatT) && has(mt.drawer, t.drawerMatT);
  const list = [
    { id: 'ms-paint', name: 'Paint grade shaker, maple cabinet', doorT: 'door-shaker', cabMatT: 'mt-maple', drawerMatT: 'dt-bb58' },
    { id: 'ms-sage', name: 'Sage shaker, maple cabinet', doorT: 'door-shaker', fin: 'fin-mdf-sage', cabMatT: 'mt-maple', drawerMatT: 'dt-bb58' },
    { id: 'ms-oak', name: 'Rift oak slab, white oak cabinet', doorT: 'door-oak', cabMatT: 'mt-oak', drawerMatT: 'dt-bb12' },
  ].filter(ok);
  list.forEach(t => { t.finish = t.fin && (s.finishes || []).some(f => f.id === t.fin) ? t.fin : finFromTpl(s, t.doorT); delete t.fin; });
  // The job's own picks become a template too, so nothing is lost when another one is picked.
  const d = (s.job && s.job.defaults) || {}, cur = { doorT: d.doorT, finish: d.finish, cabMatT: d.cabMatT, drawerMatT: d.drawerMatT };
  if (ok(cur) && !list.some(t => MAT_SET_KEYS.every(k => t[k] === cur[k]))) {
    const nm = (l, id) => (l.find(x => x.id === id) || {}).name || '';
    list.unshift({ id: 'ms-job', name: `${nm(s.doorTemplates, cur.doorT)}, ${nm(mt.cabinet, cur.cabMatT)}`, ...cur });
  }
  list.forEach(t => { if (!t.finish) t.finish = finFromTpl(s, t.doorT); });
  mt.job = list;
  return s;
}
// Older jobs: one finish per material their door styles used, and the job, rooms and cabinets pick the finish their doors were in,
// so nothing they cut changes. The 0.48.3 finish pick held a material id; it becomes that material's finish.
// Material groups (Libraries › Materials folds by them, like Mozaik). A job made before groups gets each material
// sorted once by its kind and name; Ayden can change any group after.
function matGroupGuess(m) {
  const n = String(m.name || '').toLowerCase();
  if (m.kind === 'top') return 'Countertops';
  if (m.kind === 'solid') return 'Solid wood';
  return matSheetGroup(n) || 'Other';
}
/* 0.64.68 (Ayden 2026-11-30: "having two categorys for hdf and mdf are stupid", then "we have plywoods, and melaminem, and
   laminate, and veneers and hdm"). Sheet goods fold into five groups:
   - HDM: every HDF, HDM and MDF sheet (was HDF and MDF).
   - Plywood: plain ply (the box sheet "Ply 3/4 (prefinished)", "3/4 Maple Ply (paint grade)") and Baltic birch.
   - Veneers: wood veneer sheets, named "<Wood> Veneer <thick>" (see veneerName).
   - Melamine, and Laminate (HPL / PLAM sheets).
   Groups only: no material's id, price or cut list changes. */
const MAT_SHEET_GROUPS = ['Plywood', 'Veneers', 'HDM', 'Melamine', 'Laminate'];
function matSheetGroup(n) {
  n = String(n || '').toLowerCase();
  if (/\bhpl\b|\bplam\b|laminate|\btfm\b/.test(n)) return 'Laminate';
  if (/melamine|\btfl\b|\blpl\b|thermofused/.test(n)) return 'Melamine';
  if (/\b(hdf|mdf|hdm)\b|hardboard/.test(n)) return 'HDM';
  if (/\bveneer\b/.test(n)) return 'Veneers';
  if (/baltic|\bply\b|plywood/.test(n)) return 'Plywood';
  return '';
}
// Old group names: HDF/MDF/HDM -> HDM, Baltic birch -> Plywood; the old Plywood group splits by name into Veneers and Plywood,
// and HPL/PLAM sheets in Melamine move to Laminate. A group Ayden made himself stays as it is.
function matGroupFold(g, m) {
  const k = String(g || '').trim().toLowerCase(), n = (m && m.name) || '';
  if (/^(hdf|mdf|hdm|hdf ?\/ ?mdf|mdf ?\/ ?hdf)$/.test(k)) return 'HDM';
  if (/^baltic birch$/.test(k)) return 'Plywood';
  if (/^(plywood|ply|veneers?|plywoods)$/.test(k)) return matSheetGroup(n) === 'Veneers' ? 'Veneers' : 'Plywood';
  if (k === 'melamine' && matSheetGroup(n) === 'Laminate') return 'Laminate';
  return g;
}
function ensureMatGroups(s) {
  if (!s || !Array.isArray(s.materials)) return s;
  if (!s.matGrouped) {
    if (!s.materials.some(m => m.group)) s.materials.forEach(m => { m.group = matGroupGuess(m); });
    s.matGrouped = 1;
  }
  if (s.matGroups2) return s;
  s.materials.forEach(m => { if (m && m.group) m.group = matGroupFold(m.group, m); });
  if (Array.isArray(s.matGroupOrder)) {
    const o = [];
    s.matGroupOrder.forEach(g => { const k = String(g || '').trim().toLowerCase();
      const to = /^(plywood|ply|veneers?|plywoods|baltic birch)$/.test(k) ? ['Plywood', 'Veneers'] : k === 'melamine' ? ['Melamine', 'Laminate'] : [matGroupFold(g)];
      to.forEach(x => { if (!o.includes(x)) o.push(x); }); });
    MAT_SHEET_GROUPS.forEach(x => { if (!o.includes(x)) o.push(x); });
    s.matGroupOrder = o;
  }
  s.matGroups2 = 1; return s;
}
// 0.64.68 (Ayden 2026-11-30: "also add a rustic white oak i think it cost me like $100 per sheet 48x96"). Added once
// (s.rwOak), so deleting it keeps it gone.
const RWOAK_MAT = { id: 'm-rwoak', name: 'Rustic White Oak Veneer 3/4', kind: 'sheet', thick: 0.75, sheetW: 48, sheetL: 96, grain: true, cost: 125, color: '#caaf90', texture: 'textures/Wood/Oak/Oak Natural.jpg', procedural: null, texScale: 36, group: 'Veneers' };
/* 0.64.71 (Ayden 2026-11-30: "there is no rustic white oak finish, also lets categorize finish so like Oak and then have all the
   oak and things like that"). A Rustic White Oak finish (finish = material: fronts, panels and finished sheets are the Rustic
   White Oak Veneer 3/4, like the Rift White Oak finish; there is no 1/4 rustic sheet yet), and finishes listed under
   their wood (Oak, Maple, Walnut...), painted and melamine/laminate finishes in their own groups. f.group overrides the guess. */
const FIN_WOODS = [['Oak', /\boak\b/], ['Maple', /\bmaple\b/], ['Walnut', /walnut/], ['Cherry', /cherry/], ['Alder', /alder/], ['Hickory', /hickory/],
  ['Birch', /birch/], ['Ash', /\bash\b/], ['Poplar', /poplar/], ['Sapele', /sapele|mahogany/], ['Rubberwood', /rubberwood/], ['Pine', /\bpine\b/]];
const FIN_LAST = ['Painted', 'Melamine and laminate', 'Other'];
function finishGroup(f) {
  if (!f) return 'Other';
  if (f.group) return f.group;
  const m = (S && Array.isArray(S.materials) ? S.materials : []).find(x => x.id === f.front) || {};
  const n = `${f.name || ''} ${m.name || ''}`.toLowerCase();
  if (/paint|\bmdf\b|\bhdf\b|\bhdm\b|primed/.test(n) || m.fin === 'paint' && !/oak|walnut|cherry|alder|hickory/.test(String(f.name || '').toLowerCase())) return 'Painted';
  if (/melamine|laminate|\bhpl\b|\bplam\b|\btfl\b|thermofused/.test(n)) return 'Melamine and laminate';
  const w = FIN_WOODS.find(([, re]) => re.test(n)); return w ? w[0] : 'Other';
}
// Finish pick options: wood groups A to Z, then Painted, Melamine and laminate, Other; names A to Z inside each.
function finOpts() {
  const rank = g => { const i = FIN_LAST.indexOf(g); return i < 0 ? 0 : i + 1; };
  return finishList().map(f => ({ v: f.id, l: f.name, g: finishGroup(f) }))
    .sort((p, q) => rank(p.g) - rank(q.g) || p.g.localeCompare(q.g) || String(p.l).localeCompare(String(q.l), undefined, { numeric: true }));
}
const RWOAK_FIN = { id: 'fin-rwoak', name: 'Rustic White Oak', front: 'm-rwoak', panel: 'm-rwoak', sheet: 'm-rwoak', solid: 'm-rwoak' };
function ensureRusticOakFinish(s) {
  if (!s || s.rwOakFin || !Array.isArray(s.finishes) || !Array.isArray(s.materials)) return s;
  s.rwOakFin = 1;
  if (!s.materials.some(m => m.id === 'm-rwoak') || s.finishes.some(f => f.id === RWOAK_FIN.id || f.front === 'm-rwoak')) return s;
  s.finishes.push(clone(RWOAK_FIN)); return s;
}
/* 0.64.97 (Ayden 2026-11-30: "when i changed the finish to rustic white oak some rooms and part didnt change for example in
   argile the closet and the laundry room certain parts didnt change, i shouldnt have any rift white oak"). A box cut from a
   finish's wood (White oak cabinet (furniture grade): Rift White Oak Veneer 3/4 sides, shelves, nailers, toe kick) is a
   finished box, so it follows the finish. Picking another wood veneer finish for the job or a room moves the box template
   to one cut from the new finish's sheet: one the job has, or one made once as "<Wood> cabinet ..." (its back from backFit
   when there is one). Melamine, ply and painted boxes never change, and a painted or melamine finish leaves a wood box as
   it is. Saved jobs, once (flag finBox): a box cut from the same wood as its finish in another cut (Rift White Oak box under
   a Rustic White Oak finish) follows the finish, which is what the finish change should have done. */
const finWood = m => !!m && (m.kind || 'sheet') === 'sheet' && !m.doorBuy && +m.thick > 0.4 && /\bveneer\b/i.test(m.name || '') && !/paint/i.test(m.name || '');
const woodKind = m => String((m && m.name) || '').toLowerCase().replace(/\bveneer\b.*$/, '').replace(/\b(rift|rustic|quarter(ed)?|qtr|sawn|plain|flat|select|character|knotty)\b/g, ' ').replace(/\s+/g, ' ').trim();
const FIN_BOX_KEYS = ['carcass', 'shelf', 'toeKick'];
// The box template that box template t becomes under finish f, or null when it stays. same: only the same wood in another cut.
function finBoxTpl(s, t, f, same) {
  const M = id => s.materials.find(x => x.id === id), to = f && (f.sheet || f.front), tm = M(to);
  if (!t || !finWood(tm)) return null;
  const woods = new Set(s.finishes.map(x => x.sheet || x.front).filter(id => id && id !== to && finWood(M(id)) && (!same || woodKind(M(id)) === woodKind(tm))));
  if (!woods.has(t.carcass)) return null;
  const want = {}; FIN_BOX_KEYS.forEach(k => { want[k] = woods.has(t[k]) ? to : t[k]; });
  const cab = s.matTemplates.cabinet;
  let hit = cab.find(x => FIN_BOX_KEYS.every(k => x[k] === want[k]));
  if (hit) return hit;
  const wood = String(tm.name).replace(/\s+veneer\b.*$/i, '').trim(), sfx = (/\bcabinets?\b(.*)$/i.exec(t.name || '') || [])[1] || '';
  hit = { ...clone(t), ...want, id: uid('mt'), name: `${wood} cabinet${sfx}` };
  if (typeof backFit === 'function') hit.back = backFit(s, tm, t.back) || t.back;
  cab.push(hit); return hit;
}
// A wood veneer countertop is the same: a top whose core is a finish's wood (White oak veneer top, live edge: Rift White Oak
// core, Rift White Oak top 1 1/2 face) moves to a copy on the new wood, its face sheet copied once with the wood's name,
// look and price per sheet scaled like the 3/4 sheets.
function finTopTpl(s, ct, f, same) {
  const M = id => s.materials.find(x => x.id === id), to = f && (f.sheet || f.front), tm = M(to), old = ct && M(ct.core);
  if (!ct || !finWood(tm) || !old || old.id === to || !finWood(old) || (same && woodKind(old) !== woodKind(tm))) return null;
  if (!s.finishes.some(x => (x.sheet || x.front) === old.id)) return null;
  const wn = m => String(m.name).replace(/\s+veneer\b.*$/i, '').trim(), ow = wn(old), nw = wn(tm);
  const swapName = n => { const re = new RegExp(ow.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); return re.test(n) ? n.replace(re, nw) : null; };
  let face = ct.mat;
  const fm = M(ct.mat);
  if (fm && fm.id !== old.id) {
    const nn = swapName(fm.name || '');
    if (nn) {
      let hit = s.materials.find(x => x.name === nn);
      if (!hit) { hit = { ...clone(fm), id: uid('m'), name: nn, color: tm.color, texture: tm.texture, procedural: tm.procedural, texScale: tm.texScale, cost: +old.cost > 0 ? Math.round((+fm.cost || 0) * (+tm.cost || 0) / +old.cost) : fm.cost }; s.materials.push(hit); }
      face = hit.id;
    }
  } else if (fm) face = to;
  const tops = s.countertops || [];
  let hit = tops.find(x => x.core === to && x.mat === face && ['thick', 'edge', 'strips', 'layers', 'frontOverhang', 'endOverhang', 'backsplash'].every(k => x[k] === ct[k]));
  if (hit) return hit;
  const nm = /veneer top/i.test(ct.name || '') ? String(ct.name).replace(/^.*?(?=veneer top)/i, nw + ' ') : `${ct.name} (${nw})`;
  hit = { ...clone(ct), id: uid('top'), name: nm, core: to, mat: face }; tops.push(hit); return hit;
}
// Moves the wood boxes and wood veneer tops under the job (room null) or one room to their finish's wood. Returns how many
// picks changed.
function finBoxFollow(s, room, same) {
  if (!s || !Array.isArray(s.finishes) || !s.finishes.length || !s.matTemplates || !Array.isArray(s.matTemplates.cabinet) || !s.matTemplates.cabinet.length) return 0;
  const d = (s.job && s.job.defaults) || {}, cab = s.matTemplates.cabinet, fin = id => s.finishes.find(f => f.id === id) || s.finishes[0];
  const tpl = id => cab.find(x => x.id === id) || cab[0];
  let n = 0;
  const to = (curId, f) => { const t = tpl(curId), nt = finBoxTpl(s, t, f, same); return nt && nt.id !== t.id ? nt.id : ''; };
  const tops = s.countertops || [], top = id => tops.find(x => x.id === id) || tops[0];
  const toTop = (curId, f) => { const t = top(curId), nt = t && finTopTpl(s, t, f, same); return nt && nt.id !== t.id ? nt.id : ''; };
  if (!room && s.job && s.job.defaults) {
    const id = to(d.cabMatT, fin(d.finish)); if (id) { d.cabMatT = id; n++; }
    const ti = d.countertop && toTop(d.countertop, fin(d.finish)); if (ti) { d.countertop = ti; n++; }
  }
  (room ? [room] : s.rooms || []).forEach(r => {
    const rs = r.settings || {}, rf = fin(rs.finish || d.finish);
    // A room on the job's box with a finish of its own gets a box of its own.
    if (rs.cabMatT || (rs.finish && rs.finish !== d.finish)) { const id = to(rs.cabMatT || d.cabMatT, rf); if (id) { r.settings = { ...rs, cabMatT: id }; n++; } }
    (r.cabinets || []).forEach(c => { if (!c.cabMatT) return; const id = to(c.cabMatT, c.finish ? fin(c.finish) : rf); if (id) { c.cabMatT = id; n++; } });
    if (tops.length) {
      if (rs.countertop || (rs.finish && rs.finish !== d.finish && d.countertop)) { const id = toTop(rs.countertop || d.countertop, rf); if (id) { r.settings = { ...(r.settings || {}), countertop: id }; n++; } }
      (r.genTops || []).forEach(g => { if (!g || !g.top) return; const id = toTop(g.top, rf); if (id) { g.top = id; n++; } });
      Object.values(r.ctRuns || {}).forEach(o => { if (!o || !o.top) return; const id = toTop(o.top, rf); if (id) { o.top = id; n++; } });
    }
  });
  return n;
}
function ensureFinBox(s) {
  if (!s || s.finBox || !Array.isArray(s.finishes) || !s.matTemplates) return s;
  s.finBox = 1; finBoxFollow(s, null, true); return s;
}
function ensureRusticWhiteOak(s) {
  if (!s || s.rwOak || !Array.isArray(s.materials)) return s;
  s.rwOak = 1;
  if (!s.materials.some(x => x.id === RWOAK_MAT.id)) {
    const m = clone(RWOAK_MAT); if (!s.matGrouped) delete m.group;
    const at = s.materials.findIndex(x => x.id === 'm-wo'); at >= 0 ? s.materials.splice(at + 1, 0, m) : s.materials.push(m);
  }
  return s;
}
// 0.64.441 (Ayden 2026-12-15: "rift white is a specialty", "regular white oak is like 150 a sheet"): plain white oak veneer
// sheet beside the rift and rustic ones. Added once (s.wOak), so deleting it keeps it gone.
const WOAK_MAT = { id: 'm-woak', name: 'White Oak Veneer 3/4', kind: 'sheet', thick: 0.75, sheetW: 48, sheetL: 96, grain: true, cost: 150, color: '#c9ab83', texture: 'textures/Wood/Oak/Oak Natural.jpg', procedural: null, texScale: 36, group: 'Veneers' };
function ensureWhiteOak(s) {
  if (!s || s.wOak || !Array.isArray(s.materials)) return s;
  s.wOak = 1;
  if (!s.materials.some(x => x.id === WOAK_MAT.id)) {
    const m = clone(WOAK_MAT); if (!s.matGrouped) delete m.group;
    const at = s.materials.findIndex(x => x.id === 'm-wo'); at >= 0 ? s.materials.splice(at, 0, m) : s.materials.push(m);
  }
  return s;
}
// 0.63.22 (Ayden 2026-11-24: "Ill make a painted Maple door style or you can"): a Painted Maple finish. The shop makes only
// HDM/MDF doors, so framed doors and door-style end panels in it are bought (Buyout); slabs, boxes and fillers are cut here.
// Added once (s.pMaple), so deleting it keeps it gone.
const PMAPLE_MATS = [
  { id: 'm-pmaple', name: '3/4 Maple Ply (paint grade)', kind: 'sheet', thick: 0.75, sheetW: 49, sheetL: 97, grain: false, cost: 120, color: '#f1f0ec', texture: null, procedural: null, texScale: 24, fin: 'paint' },
  { id: 'm-pmaple14', name: 'Maple Veneer 1/4 (paint grade door panels)', kind: 'sheet', thick: 0.25, sheetW: 49, sheetL: 97, grain: false, cost: 60, color: '#f1f0ec', texture: null, procedural: null, texScale: 24, fin: 'paint' },
];
function ensurePaintedMaple(s) {
  if (!s || s.pMaple || !Array.isArray(s.materials) || !Array.isArray(s.finishes)) return s;
  s.pMaple = 1;
  if (s.finishes.some(f => /painted maple/i.test(f.name || ''))) return s;
  PMAPLE_MATS.forEach(m => { if (!s.materials.some(x => x.id === m.id)) s.materials.push(clone(s.matGrouped && typeof matGroupGuess === 'function' ? { ...m, group: matGroupGuess(m) } : m)); });
  s.finishes.push({ id: 'fin-pmaple', name: 'Maple (paint grade)', front: 'm-pmaple', panel: 'm-pmaple14', sheet: 'm-pmaple', solid: 'm-pmaple' });
  return s;
}
// 0.64.273 (Ayden 2026-12-07: "we need a maple thats not paint grade in the finish section"): a stain grade Maple finish, his
// rotary-cut maple veneer (the stained and clear looks, Toffee and the rest, go on it as Textures picks, never as finishes of
// their own). Added once (s.sMaple), so deleting it keeps it gone. Costs are a guess until set in Libraries › Prices.
const SMAPLE_MATS = [
  { id: 'm-smaple', name: 'Maple Veneer 3/4 (stain grade)', kind: 'sheet', thick: 0.75, sheetW: 49, sheetL: 97, grain: true, cost: 135, color: '#e3cba3', texture: 'textures/Veneer/Maple.jpg', procedural: null, texScale: 48, fin: 'paint', costGuess: 1 },
  { id: 'm-smaple14', name: 'Maple Veneer 1/4 (stain grade panels)', kind: 'sheet', thick: 0.25, sheetW: 49, sheetL: 97, grain: true, cost: 65, color: '#e3cba3', texture: 'textures/Veneer/Maple.jpg', procedural: null, texScale: 48, fin: 'paint', costGuess: 1 },
];
function ensureStainMaple(s) {
  if (!s || s.sMaple || !Array.isArray(s.materials) || !Array.isArray(s.finishes)) return s;
  s.sMaple = 1;
  if (s.finishes.some(f => f.id === 'fin-smaple' || /maple/i.test(f.name || '') && /stain/i.test(f.name || ''))) return s;
  SMAPLE_MATS.forEach(m => { if (!s.materials.some(x => x.id === m.id)) s.materials.push(clone(s.matGrouped && typeof matGroupGuess === 'function' ? { ...m, group: matGroupGuess(m) } : m)); });
  s.finishes.push({ id: 'fin-smaple', name: 'Maple (stain grade)', group: 'Maple', front: 'm-smaple', panel: 'm-smaple14', sheet: 'm-smaple', solid: 'm-smaple' });
  return s;
}
/* 0.64.45 (Ayden 2026-11-30, the Johnson kitchen photos: "copy the look, thats oak with some kind of yellowish stain, and
   new door styles to match that have the same profile"; "both things to end up in the library for materials and color and
   door style"). A Golden Oak finish (red oak ply in a golden honey stain, its own texture in the Wood › Oak photos), and two
   slab styles with a routed bead line: Provincial bead (doors, curved notches at the corners) and Bead line drawer front
   (plain rectangle), plus a door template that uses them. Every job and the shop library get them once. */
// 0.64.55: arched rails on five-piece doors (archGeom in build.js).
const DOOR_ARCHES = [{ v: '', l: 'None (square)' }, { v: 'flattop', l: 'Flat top arch (top rail)' }, { v: 'flattop2', l: 'Double flat top arch (top and bottom rails)' }];
const GOAK_TEX = 'textures/Wood/Oak/Oak Golden Stain.jpg', ROAK_TEX = 'textures/Wood/Oak/Oak-Red.jpg';
/* 0.64.54 (Ayden 2026-11-30: "the finishes should just be material type then the textures are just what people see"). A finish
   names only what the fronts are cut from and priced as: Golden Oak is now Red Oak (Red Oak Veneer 3/4 and 1/4, plain red oak
   photo) and Painted Maple is Maple (paint grade). The golden stain is a Look (Wood › Oak › Oak Golden Stain); a job that used
   the Golden Oak finish gets that Look on its doors, drawer fronts and finished ends once, so it looks the same (gOak 5). */
function goakSplit(s) {
  const F = s.finishes || [], M = s.materials || [];
  const fg = F.find(f => f.id === 'fin-goak'); if (fg && fg.name === 'Golden Oak') fg.name = 'Red Oak';
  const fp = F.find(f => f.id === 'fin-pmaple'); if (fp && fp.name === 'Painted Maple') fp.name = 'Maple (paint grade)';
  M.forEach(m => {
    if (m.id === 'm-goak' && /^(3\/4 Red Oak Ply|Red Oak Veneer 3\/4) \(golden oak stain\)$/.test(m.name || '')) m.name = 'Red Oak Veneer 3/4';
    if (m.id === 'm-goak14' && /^(1\/4 Red Oak Ply|Red Oak Veneer 1\/4) \(golden oak stain panels\)$/.test(m.name || '')) m.name = 'Red Oak Veneer 1/4 (panels)';
    if ((m.id === 'm-goak' || m.id === 'm-goak14') && m.texture === GOAK_TEX) { m.texture = ROAK_TEX; m.color = '#d58f5c'; }
  });
  // A job on the old Golden Oak finish keeps its golden look as a Look pick.
  const rooms = Array.isArray(s.rooms) ? s.rooms : [], job = s.job;
  if (!job) return;
  const uses = o => o && (o.finish === 'fin-goak' || (o.settings && o.settings.finish === 'fin-goak') || (o.defaults && o.defaults.finish === 'fin-goak'));
  if (!(uses(job) || rooms.some(r => uses(r) || (r.cabinets || []).some(uses)))) return;
  job.tex = job.tex || {}; ['doors', 'drawers', 'finished'].forEach(k => { if (!job.tex[k]) job.tex[k] = GOAK_TEX; });
}
const GOAK_MATS = [
  { id: 'm-goak', name: 'Red Oak Veneer 3/4', kind: 'sheet', thick: 0.75, sheetW: 48.5, sheetL: 96.5, grain: true, cost: 125, color: '#d58f5c', texture: ROAK_TEX, procedural: null, texScale: 36, fin: 'paint' },
  { id: 'm-goak14', name: 'Red Oak Veneer 1/4 (panels)', kind: 'sheet', thick: 0.25, sheetW: 48.5, sheetL: 96.5, grain: true, cost: 62, color: '#d58f5c', texture: ROAK_TEX, procedural: null, texScale: 36, fin: 'paint' },
];
const GOAK_FIN = { id: 'fin-goak', name: 'Red Oak', front: 'm-goak', panel: 'm-goak14', sheet: 'm-goak', solid: 'm-goak' };
const PROV_STYLES = [
  { id: 'd-prov', name: 'French Provincial', type: 'slab', mat: 'm-goak', stile: 0, rail: 0, pocketDepth: 0, tenon: 0, panelMat: 'm-goak14', cat: 'specialty', source: 'make', each: 23, rate: 11, min: 70,
    design: 'provincial', beadInset: 1.5, beadTopR: 2.5, beadBotR: 1, grooveW: 0.1875, grooveDepth: 0.125, edgeProfile: 'eased' },
  { id: 'd-prov-dr', name: 'Bead line drawer front', type: 'slab', mat: 'm-goak', stile: 0, rail: 0, pocketDepth: 0, tenon: 0, panelMat: 'm-goak14', cat: 'specialty', source: 'make', each: 8, rate: 11, min: 21,
    design: 'beadline', beadInset: 1, grooveW: 0.1875, grooveDepth: 0.125, edgeProfile: 'eased' },
];
/* 0.64.55 (Ayden 2026-11-30: "since these are the doors were getting through lewis they have an interior panel and show depth").
   The Johnson doors are bought from Lewis Cabinet Specialties: (118) Double flat top arch, red oak, 2 1/2" stiles and rails,
   (P 1) dropped panel, (C) square stile and rail, no edge. Buyout, priced like Lewis (2026-11-30 prices, see goakLewis): $23 a
   door + $15.30/sq ft, $70 least; drawer fronts are Lewis's red oak slab drawer front, $11 + $14.90/sq ft, $21 least. The red
   oak is in Lewis's price, so the style's own material cost is 0 (matCost). The template keeps the knob and bar pull. */
const LEWIS_STYLES = [
  { id: 'd-l118', name: 'Lewis (118) Double flat top arch', type: 'fivepiece', mat: 'm-goak', stile: 2.5, rail: 2.5, pocketDepth: 0, tenon: 0.375, panelMat: 'm-goak14', panelType: 'flat', cat: 'specialty', source: 'buyout', arch: 'flattop2', archRise: 1, each: 23, rate: 15.3, min: 70, matCost: 0, design: 'none', insideProfile: 'square', edgeProfile: 'square', vendor: 'Lewis', vStyle: '(118) Double flat top arch', vPanel: '(P 1) Dropped scoop', vProfile: '(C) Square', vEdge: 'None' },
  { id: 'd-lslab-dr', name: 'Lewis slab drawer front', type: 'slab', mat: 'm-goak', stile: 0, rail: 0, pocketDepth: 0, tenon: 0, panelMat: 'm-goak14', cat: 'slab', source: 'buyout', each: 11, rate: 14.9, min: 21, matCost: 0, design: 'none', edgeProfile: 'square', vendor: 'Lewis', vStyle: 'Drawer Front - Slab', vEdge: 'None' },
];
const LEWIS_TPL = { id: 'door-l118', name: 'Lewis (118) double arch, slab drawer fronts', door: 'd-l118', drawer: 'd-lslab-dr', falseFront: 'd-lslab-dr', minFrameHeight: 0, pull: 'hw-knob', drawerPull: 'hw-pull96', pullFromEdge: 2, pullFromEnd: 3, drawerPullFromTop: 0 };
function ensureLewisDoors(s) {
  if (!s || s.lewis118 || !Array.isArray(s.doorStyles) || !Array.isArray(s.doorTemplates)) return s;
  LEWIS_STYLES.forEach(d => { if (!s.doorStyles.some(x => x.id === d.id)) s.doorStyles.push({ ...DOOR_DEFAULTS, ...clone(d) }); });
  if (!s.doorTemplates.some(t => t.id === LEWIS_TPL.id)) {
    const t = clone(LEWIS_TPL), t0 = s.doorTemplates[0] || {}, hasHw = id => (s.hardware || []).some(h => h.id === id);
    if (!hasHw(t.pull)) t.pull = t0.pull || ''; if (!hasHw(t.drawerPull)) t.drawerPull = t0.drawerPull || t.pull;
    s.doorTemplates.push(t);
  }
  s.lewis118 = 1; return s;
}
/* 0.64.75 (Ayden 2026-11-30: "we also need a shaker bevel style, same rules so if its hdm we cut if not then its a buyout door").
   Shaker bevel = a shaker with a bevelled inside edge on the frame (insideProfile 'bevel', bevelW how far the bevel runs in).
   Same rules as the Routed shaker: in HDM/MDF the shop cuts it (cut list, CNC, the Routed shaker's price per sq ft); in any
   other finish frontStyle makes it a buyout (door order, no cut parts). It is cut the way Ayden's Mozaik 60° bevel door test
   was (CNC Cutlist's built-in "60 panel" tool group, id '60'): a 60° V-bit bevel on a line 2 1/2" in, the center freed, a
   3/8 deep rabbet 13/16 wide on the back, and a 3/8 HDF panel dropped in from the back. So it is a two-piece style: 2 1/2"
   stiles and rails, recess 13/16 x 3/8, panel = opening + 1 5/8 - 1/16. Bought, it orders as Bywater SR4- Bevel / "Bevel". */
const BEVEL_STYLES = [
  { id: 'd-shbevel', name: 'Shaker bevel', type: 'twopiece', mat: 'm-mdf', stile: 2.5, rail: 2.5, pocketDepth: 0.25, tenon: 0, panelMat: 'm-hdf38', panelType: 'flat', design: 'none', cat: 'shaker', insideProfile: 'bevel', bevelW: 0.25, edgeProfile: 'square', source: 'make',
    recessW: 0.8125, recessD: 0.375, panelGap: 0.0625, cncGroup: '60' },
];
const BEVEL_TPL = { id: 'door-shbevel', name: 'Shaker bevel', door: 'd-shbevel', drawer: 'd-shbevel', falseFront: 'd-slab-wo', minFrameHeight: 7, pull: 'hw-pull128', drawerPull: 'hw-pull128', pullFromEdge: 2, pullFromEnd: 3, drawerPullFromTop: 0 };
// Once per job and the shop library, so a deleted Shaker bevel stays gone. Priced like the Routed shaker it is copied from.
function ensureShakerBevel(s) {
  if (!s || !Array.isArray(s.doorStyles) || !Array.isArray(s.doorTemplates)) return s;
  // 0.64.85 (Ayden 2026-11-30: "i just want shaker bevel, dont specify paint grade"): made or bought comes from the finish, so
  // the template is just "Shaker bevel". Jobs that got the old name are renamed once (it is picked by id, so nothing else moves).
  if (s.shBevel === 1) { const t = s.doorTemplates.find(x => x.id === BEVEL_TPL.id); if (t && t.name === 'Shaker bevel, paint grade') t.name = BEVEL_TPL.name; s.shBevel = 2; }
  if (s.shBevel) return s;
  const rs = s.doorStyles.find(x => x.id === 'd-rshaker') || {};
  BEVEL_STYLES.forEach(d => { if (s.doorStyles.some(x => x.id === d.id)) return;
    const n = { ...DOOR_DEFAULTS, ...clone(d) }; ['rate', 'min', 'each', 'matCost', 'midAdd'].forEach(k => { if (rs[k] !== undefined) n[k] = rs[k]; });
    // A Routed shaker not priced yet starts at the routed $16/sq ft (not the two-piece $18), so the two price the same.
    if (rs.rate === undefined) n.rate = 16;
    s.doorStyles.push(n); });
  if (!s.doorTemplates.some(t => t.id === BEVEL_TPL.id)) {
    const t = clone(BEVEL_TPL), t0 = s.doorTemplates.find(x => x.id === 'door-shaker') || s.doorTemplates[0] || {}, hasHw = id => (s.hardware || []).some(h => h.id === id);
    if (!hasHw(t.pull)) t.pull = t0.pull || ''; if (!hasHw(t.drawerPull)) t.drawerPull = t0.drawerPull || t.pull;
    if (!(s.doorStyles.some(x => x.id === t.falseFront))) t.falseFront = t0.falseFront || t.door;
    s.doorTemplates.push(t);
  }
  s.shBevel = 2; return s;
}
/* 0.64.288 (Ayden 2026-12-07: "in bywater ... you can see all the client door styles with their numbers, we can use that to make
   the first door library called AWA"; "the comment on every door is the number associated with the style"; "i want the door style
   library to only swap door styles not materials or anything"). Read from Bywater order 22928 "Client Sample Doors" (Feb 2026, 11 x 16
   samples, HDM except #22S in maple). Each is a shape only (the finish picks the material, made or bought as usual); the number is in
   the name and goes on the order as the style name (vName). #23S and #57S were the same door, so they are one style.
   Bywater sample prices at 11 x 16 (their old Cope & Stick product): #59S $37.43, #44S $35.15, #6S $36.59, #22S $56.35 (maple),
   #5BS-#5CC $33.44, #23S/#57S $35.63, #9S $35.15, #41S $34.55, #SHAW-S $34.06. */
const AWA_LIB = 'AWA';
const AWA_STYLES = [
  { id: 'awa-59s', name: '#59S Bevel, 3"', from: 'd-shbevel', stile: 3, rail: 3, bevelW: 0.25, vName: '#59S', bwSR: 'SR4- Bevel', bwProfile: 'P3- 3/8" Flat Panel' },
  { id: 'awa-44s', name: '#44S Drop bevel, 2 3/4"', from: 'd-shbevel', stile: 2.75, rail: 2.75, bevelW: 0.75, panelMat: '', vName: '#44S', bwSR: 'SR25- 3/4" Drop Bevel', bwProfile: 'P4- 1/4" Flat Panel' },
  { id: 'awa-6s', name: '#6S Shaker, 2 7/8"', from: 'd-rshaker', stile: 2.875, rail: 2.875, vName: '#6S', bwSR: 'SR3- Square', bwProfile: 'P3- 3/8" Flat Panel' },
  { id: 'awa-22s', name: '#22S Step bevel, raised panel', from: 'd-shbevel', type: 'fivepiece', tenon: 0.375, pocketDepth: 0, stile: 3, rail: 3, panelType: 'raised', raiseW: 1.25, bevelW: 0.375, panelMat: '', vName: '#22S', bwSR: 'SR24- Step Bevel', bwProfile: 'P14- 1-1/4" Step Bevel' },
  { id: 'awa-5bs', name: '#5BS-#5CC Picture frame', from: 'd-rshaker', stile: 0.75, rail: 0.75, vName: '#5BS-#5CC', bwSR: 'SR22- Inverted Square', bwProfile: 'P4- 1/4" Flat Panel' },
  { id: 'awa-23s', name: '#23S / #57S Step bevel, 3"', from: 'd-shbevel', stile: 3, rail: 3, bevelW: 0.375, panelMat: '', vName: '#23S', bwSR: 'SR24- Step Bevel', bwProfile: 'P4- 1/4" Flat Panel' },
  { id: 'awa-9s', name: '#9S Deep bevel, 2 3/4"', from: 'd-shbevel', stile: 2.75, rail: 2.75, bevelW: 0.5, panelMat: '', vName: '#9S', bwSR: 'SR26- Bevel Deep', bwProfile: 'P4- 1/4" Flat Panel' },
  { id: 'awa-41s', name: '#41S Bead, 2 3/4"', from: 'd-rshaker', stile: 2.75, rail: 2.75, insideProfile: 'roundover', vName: '#41S', bwSR: 'SR1- 1/4" Bead', bwProfile: 'P4- 1/4" Flat Panel' },
  { id: 'awa-shaw', name: '#SHAW-S Shaker, 2 1/8"', from: 'd-rshaker', stile: 2.125, rail: 2.125, vName: '#SHAW-S', bwSR: 'SR3- Square', bwProfile: 'P4- 1/4" Flat Panel' },
];
// Once per job and the shop library (s.awaDoors), so deleted ones stay gone. Each copies the built-in style of the same build
// (Shaker bevel or Routed shaker: make or buy, price) and changes the shape. Not the 2 1/2" "60 panel" CNC group: other widths.
function ensureAwaDoors(s) {
  if (!s || s.awaDoors || !Array.isArray(s.doorStyles)) return s;
  AWA_STYLES.forEach(a => { if (s.doorStyles.some(x => x.id === a.id)) return;
    const base = s.doorStyles.find(x => x.id === a.from) || {}, { from, ...o } = clone(a);
    const n = { ...DOOR_DEFAULTS, ...clone(base), ...o, lib: AWA_LIB, cat: o.panelType === 'raised' ? 'specialty' : 'shaker' };
    if (n.cncGroup && (n.stile !== 2.5 || n.type !== 'twopiece')) n.cncGroup = '';
    if (!n.insideProfile || from === 'd-shbevel') n.insideProfile = o.insideProfile || (from === 'd-shbevel' ? 'bevel' : 'square');
    if (n.panelMat === '') delete n.panelMat;
    s.doorStyles.push(n); });
  s.doorLibs = [...new Set([...(s.doorLibs || []), AWA_LIB])];
  s.awaDoors = 1; return s;
}
/* Swapping the job's door library (Settings › Doors and fronts › Door library): every door style the job's templates use that is not
   in the library is shown as the closest style in it (same slab or framed, inside edge, bevel, stile width). Only the style changes:
   the templates, pulls, materials, finishes and looks stay, and nothing is copied, so other jobs and the shop library don't change.
   Kept as S.job.doorSwap { <style id>: <style id> }; the Main library (or All) clears it. */
function doorSwapMap(lib) {
  if (!lib || lib === DOOR_MAIN_LIB) return {};
  const pool = S.doorStyles.filter(x => doorLibOf(x) === lib), out = {};
  const sc = (a, b) => { a = { ...DOOR_DEFAULTS, ...a }; b = { ...DOOR_DEFAULTS, ...b };
    if ((a.type === 'slab') !== (b.type === 'slab')) return Infinity;
    return (a.insideProfile === b.insideProfile ? 0 : 2) + (a.insideProfile === 'bevel' && b.insideProfile === 'bevel' ? Math.abs((+a.bevelW || 0.25) - (+b.bevelW || 0.25)) * 4 : 0)
      + Math.abs((+a.stile || 0) - (+b.stile || 0)) + ((a.panelType || 'flat') === (b.panelType || 'flat') ? 0 : 1.5) + (a.design === b.design ? 0 : 1); };
  const ids = new Set(); S.doorTemplates.forEach(t => ['door', 'wallDoor', 'drawerTop', 'drawer', 'drawerBot', 'falseFront'].forEach(k => t[k] && ids.add(t[k])));
  ids.forEach(id => { const d = S.doorStyles.find(x => x.id === id); if (!d || doorLibOf(d) === lib) return;
    let best = null, bs = Infinity; pool.forEach(p => { const v = sc(d, p); if (v < bs) { bs = v; best = p; } });
    if (best) out[id] = best.id; });
  return out;
}
const doorSwapId = id => { const m = (S.job && S.job.doorSwap) || {}, to = m[id]; return to && S.doorStyles.some(d => d.id === to) ? to : id; };
const PROV_TPL = { id: 'door-prov', name: 'French Provincial, bead line drawers', door: 'd-prov', drawer: 'd-prov-dr', falseFront: 'd-prov-dr', minFrameHeight: 0, pull: 'hw-knob', drawerPull: 'hw-pull96', pullFromEdge: 2, pullFromEnd: 3, drawerPullFromTop: 0 };
/* 0.64.47 (Ayden 2026-11-30: "red oak is over 120 a sheet, 48.5x96.5", "we need to charge appropriately for the door", "we would
   be making them", "and drawers"). The French Provincial doors and Bead line drawer fronts are MADE in the shop: a red oak
   veneer slab with the bead routed on the CNC (an exception Ayden made to "only HDM/MDF framed doors are made in shop", which
   is about framed doors; these are slabs). Priced like the routed shaker, $16 per sq ft labor plus the red oak sheet with
   waste, $20 minimum; staining is priced with the paint/finish square feet. Red oak sheet 48 1/2 x 96 1/2 at $125.
   0.64.52 (Ayden 2026-11-30: price it like Lewis, "try to get an accurate sqft cost"). Lewis Cabinet Specialties prices,
   red oak, no edge, 2026-11-30: (118) double flat top arch 5-piece door 12x15 $70.50, 10x30 $73.58, 15x30 $73.68,
   18x30 $80.25, 15x42 $89.20, 24x30 $97.31, 24x40 $120.21, 30x42 $160.07 (about $23 a door + $15.30/sq ft, $70 least);
   slab drawer front 24x6 $20.66, 24x8 $21.14, 30x10 $42.85, 24x12 $43.71, 15x30 $57.30, 24x30 $85.21 (about $11 + $14.90/sq ft,
   $21 least). With the red oak at about $4.40/sq ft: French Provincial $23 per door + $11/sq ft, $70 minimum; Bead line
   drawer front $8 + $11/sq ft, $21 minimum. 0.64.53: gOak 4 (0.64.52 had briefly set $19/sq ft, gOak 3). */
function goakPrices(s) {
  (s.materials || []).forEach(m => { if ((m.id === 'm-goak' || m.id === 'm-goak14') && m.sheetW === 49 && m.sheetL === 97) { m.sheetW = 48.5; m.sheetL = 96.5; if (m.id === 'm-goak' && m.cost === 135) m.cost = 125; } });
  (s.doorStyles || []).forEach(d => { if (d.id !== 'd-prov' && d.id !== 'd-prov-dr') return; if (!d.source) d.source = 'make'; if (d.rate == null) d.rate = 16; if (d.min == null) d.min = 20; });
}
const goakLewis = s => (s.doorStyles || []).forEach(d => {
  const dr = d.id === 'd-prov-dr'; if ((d.id !== 'd-prov' && !dr) || ![12, 16, 19].includes(+d.rate) || +d.min !== 20 || d.each) return;
  d.each = dr ? 8 : 23; d.rate = 11; d.min = dr ? 21 : 70; });
function ensureGoldenOak(s) {
  if (!s || !Array.isArray(s.materials) || !Array.isArray(s.finishes) || !Array.isArray(s.doorStyles) || !Array.isArray(s.doorTemplates)) return s;
  if (s.gOak === 1) { goakPrices(s); s.gOak = 2; }
  if (s.gOak === 2 || s.gOak === 3) { goakLewis(s); s.gOak = 4; }
  // 0.64.54: a job that priced before the styles had a rate got the slab default $12 (ensureLibPrices), which gOak 4 missed.
  if (s.gOak === 4) { goakLewis(s); goakSplit(s); s.gOak = 5; }
  if (s.gOak) return s;
  s.gOak = 5;
  GOAK_MATS.forEach(m => { if (!s.materials.some(x => x.id === m.id)) s.materials.push(clone(s.matGrouped && typeof matGroupGuess === 'function' ? { ...m, group: matGroupGuess(m) } : m)); });
  if (!s.finishes.some(f => f.id === GOAK_FIN.id)) s.finishes.push(clone(GOAK_FIN));
  PROV_STYLES.forEach(d => { if (!s.doorStyles.some(x => x.id === d.id)) s.doorStyles.push(clone(d)); });
  if (!s.doorTemplates.some(t => t.id === PROV_TPL.id)) {
    const t = clone(PROV_TPL), t0 = s.doorTemplates[0] || {}, hasHw = id => (s.hardware || []).some(h => h.id === id);
    if (!hasHw(t.pull)) t.pull = t0.pull || ''; if (!hasHw(t.drawerPull)) t.drawerPull = t0.drawerPull || t.pull;
    s.doorTemplates.push(t);
  }
  return s;
}
/* 0.64.51 (Ayden 2026-11-30: "change all materials that are ply and just call them by their name and thickness like Maple
   Veneer 3/4, the only exception would be maple ply 3/4"). "3/4 Red Oak Ply (golden oak stain)" is "Red Oak Veneer 3/4
   (golden oak stain)"; 3/4 maple ply keeps the word Ply: the paint grade one keeps its name, and the shop's cabinet box sheet is just
   "Ply 3/4 (prefinished)" (Ayden: "call the maple ply for cabinets ... just ply"). Names only:
   everything points at a material by id, so cut lists, prices and picks stay the same. Once per job and the shop copy,
   so a name changed back by hand stays. */
function veneerName(name) {
  const n = String(name || ''); if (!/\b(ply|plywood)\b/i.test(n)) return n;
  if (/^\s*(ply|plywood)\b/i.test(n)) return n; // no wood named: "Ply 3/4 (prefinished)", the box sheet
  const m = /^\s*([\d\/.]+(?:\s*(?:mm|cm|"|in))?)\s+(.*?)\s*\b(?:ply|plywood)\b\s*(.*)$/i.exec(n);
  if (!m) return n.replace(/\s*\b(ply|plywood)\b/i, ' Veneer').replace(/\s+/g, ' ').trim();
  const [, th, wood, rest] = m;
  if (/maple/i.test(wood) && /^(3\/4|0?\.75|0?\.71875)$/.test(th.trim())) return n;
  if (!wood.trim()) return n;
  return `${wood.trim()} Veneer ${th.trim()}${rest.trim() ? ' ' + rest.trim() : ''}`;
}
function ensureVeneerNames(s) {
  if (!s || s.veneerNames || !Array.isArray(s.materials)) return s;
  // The cabinet box sheet (Ayden: "call the maple ply for cabinets ... just ply") is "Ply 3/4 (prefinished)".
  const box = s.materials.find(m => m && m.id === 'm-ply' && /^\s*3\/4\s+prefinished\s+maple\s+ply\s*$/i.test(m.name || ''));
  if (box) box.name = 'Ply 3/4 (prefinished)';
  const bt = ((s.matTemplates || {}).cabinet || []).find(t => t && t.id === 'mt-maple' && /^prefinished maple cabinet$/i.test(t.name || ''));
  if (bt) bt.name = 'Prefinished ply cabinet';
  s.materials.forEach(m => { if (m && (m.kind || 'sheet') === 'sheet' && m.name) m.name = veneerName(m.name); });
  s.veneerNames = 1; return s;
}
function ensureFinishes(s) {
  if (!s || !Array.isArray(s.materials) || !Array.isArray(s.doorStyles)) return s;
  if (Array.isArray(s.finishes)) return s;
  const mats = s.materials, byId = id => mats.find(m => m.id === id), list = [];
  const nameOf = m => (m.name || 'Finish').replace(/^\s*[\d\/.]+\s*(mm|cm|"|in)?\s+/i, '').replace(/\s+(ply|plywood|veneer)\b/i, '').replace(/\s+[\d\/.]+\s*(mm|cm|"|in)?(?=\s*(\(|$))/i, '').replace(/\s*\((doors?|backs?|door panels)\)/i, '').trim() || m.name;
  const add = (front, panel, name) => {
    let f = list.find(x => x.front === front); if (f) return f;
    const m = byId(front); if (!m) return null;
    f = { id: 'fin-' + front.replace(/^m-/, ''), name: name || nameOf(m), front, panel: panel && byId(panel) ? panel : front, sheet: front, solid: front };
    list.push(f); return f;
  };
  s.doorStyles.forEach(d => add(d.mat, d.type === 'fivepiece' || d.type === 'twopiece' ? d.panelMat : ''));
  add('m-mdf-sage', '', 'Sage (painted)');
  if (!list.length && mats[0]) add(mats[0].id);
  // An Alder finish to start from, using the shop's alder materials when the library has them.
  if (!list.some(f => /alder/i.test(f.name))) {
    const al = mats.filter(m => /alder/i.test(m.name || '') && (m.kind || 'sheet') === 'sheet');
    if (!al.length) {
      al.push({ id: 'm-alder', name: 'Alder Veneer 3/4', kind: 'sheet', thick: 0.75, sheetW: 49, sheetL: 97, grain: true, cost: 150, color: '#c98f63', texture: null, procedural: 'oak', texScale: 26 },
        { id: 'm-alder14', name: 'Alder Veneer 1/4 (door panels)', kind: 'sheet', thick: 0.25, sheetW: 49, sheetL: 97, grain: true, cost: 70, color: '#cb9468', texture: null, procedural: 'oak', texScale: 26 });
      mats.push(...al);
    }
    const thick = al.slice().sort((a, b) => (b.thick || 0) - (a.thick || 0)), thin = al.find(m => (m.thick || 1) < 0.4);
    list.push({ id: 'fin-alder', name: 'Alder', front: thick[0].id, panel: (thin || thick[0]).id, sheet: thick[0].id, solid: thick[0].id });
  }
  s.finishes = list;
  // Picks: the finish each door template's base door was in, unless a 0.48.3 finish material was set.
  const tplFin = id => { const t = (s.doorTemplates || []).find(x => x.id === id) || (s.doorTemplates || [])[0]; const d = t && s.doorStyles.find(x => x.id === t.door); return d ? (add(d.mat) || {}).id || '' : ''; };
  const fromMat = id => id && byId(id) ? (add(id) || {}).id || '' : id && list.some(f => f.id === id) ? id : '';
  const d = s.job && s.job.defaults; if (!d) return s;
  const jobFin = fromMat(d.finish) || tplFin(d.doorT) || list[0].id; d.finish = jobFin;
  (s.rooms || []).forEach(r => {
    r.settings = r.settings || {};
    const own = fromMat(r.settings.finish) || (r.settings.doorT ? tplFin(r.settings.doorT) : '');
    if (own && own !== jobFin) r.settings.finish = own; else delete r.settings.finish;
    const roomFin = r.settings.finish || jobFin;
    (r.cabinets || []).forEach(c => { const own2 = fromMat(c.finish) || (c.doorT ? tplFin(c.doorT) : ''); if (own2 && own2 !== roomFin) c.finish = own2; else delete c.finish; });
  });
  return s;
}
// Door names say the shape only, since the finish gives the material (0.48.4): "Slab, white oak" is "Slab".
const MAT_WORDS = ['paint grade', 'stain grade', 'painted', 'paint', 'prefinished', 'plywood', 'ply', 'veneer', 'melamine', 'thermofoil', 'laminate',
  'rift sawn', 'rift', 'quartersawn', 'quarter sawn', 'flat sawn', 'plain sawn', 'white oak', 'red oak', 'oak', 'alder', 'knotty', 'maple', 'cherry', 'walnut', 'hickory',
  'birch', 'poplar', 'ash', 'pine', 'mahogany', 'sapele', 'beech', 'teak', 'cedar', 'mdf', 'hdf', 'sage',
  // 0.64.134 (Ayden 2026-12-01: "i didnt want material listed in the door menu"): HDM, golden (stain), plastic laminate.
  'hdm', 'golden', 'plam', 'hpl', 'tfl'];
function shapeName(n, extra) {
  const words = [...(extra || []), ...MAT_WORDS].sort((a, b) => b.length - a.length).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  let t = String(n || '').replace(new RegExp(`\\b(${words.join('|')})\\b`, 'gi'), ' ');
  // "5 piece" and "5-piece" are one name.
  t = t.replace(/\b(\d)\s+piece\b/gi, '$1-piece');
  t = t.replace(/\(\s*[-,\s]*\)/g, '').replace(/\(\s*([^()]*?)[-\s,]*\)/g, (m, a) => a.trim() ? `(${a.trim()})` : '').replace(/\s+([,)])/g, '$1').replace(/,\s*,/g, ',')
    .replace(/\s{2,}/g, ' ').replace(/^[\s,\-–]+|[\s,\-–]+$/g, '').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : String(n || '');
}
// Renames door styles and door templates once; styles or templates that end up the same are merged and every pick moves to the one kept.
function ensureShapeNames(s) {
  if (!s || s.shapeNames >= 2 || !Array.isArray(s.doorStyles)) return s;
  // 0.64.134 (Ayden 2026-12-01: "if i put on a shaker door with like alder it will know the price from the bywater search and
  // i dont need a door style for every piece of material"): runs again (shapeNames 2) for the styles and templates added
  // since 0.48.4 with a material in the name ("5 piece melamine shaker", "Painted HDM shaker", "White oak shaker (Argil)").
  // The melamine 5-piece is the plain 5-piece shaker now: a framed front in a melamine finish is ordered and priced from
  // Bywater's 5 Piece Melamine by itself (withFinish), so its own style and template go.
  const bw = s.doorStyles.find(d => d.id === BW_STYLE.id), p5 = s.doorStyles.find(d => d.id === 'd-5pc' && d.type === 'fivepiece');
  if (bw && p5) s.doorStyles[s.doorStyles.indexOf(bw)] = { ...clone(p5), id: bw.id, name: bw.name, mat: bw.mat, panelMat: bw.panelMat };
  else if (bw) { BW_KEYS.forEach(k => delete bw[k]); delete bw.libNote; delete bw.source; }
  const extra = (s.finishes || []).flatMap(f => String(f.name || '').toLowerCase().split(/[\s,()]+/)).filter(w => w.length > 2 && !/^(grade|the|and|finish|new)$/.test(w));
  const remap = {}, strip = (o, drop) => JSON.stringify(Object.keys(o).filter(k => !drop.includes(k) && !/^v[A-Z]/.test(k)).sort().map(k => [k, o[k]]));
  const ROLE = [['falseFront', 'false fronts'], ['drawer', 'drawer fronts'], ['door', 'doors'], ['wallDoor', 'wall doors']];
  const merge = (list, drop, tpl) => {
    const kept = [];
    list.forEach(o => {
      o.name = shapeName(o.name, extra);
      // The same shape (and price) is one style, whatever it was called; templates must also match by name.
      const twin = kept.find(k => strip(k, drop) === strip(o, drop) && (!tpl || k.name.toLowerCase() === o.name.toLowerCase()));
      if (twin) { remap[o.id] = twin.id; return; }
      const clash = kept.find(k => k.name.toLowerCase() === o.name.toLowerCase());
      if (clash && tpl) { const r = ROLE.find(([k]) => o[k] && o[k] !== clash[k]), ds = r && s.doorStyles.find(d => d.id === o[r[0]]); if (ds) o.name += `, ${ds.name.toLowerCase()} ${r[1]}`; }
      let n = 2; const base = o.name; while (kept.some(k => k.name.toLowerCase() === o.name.toLowerCase())) o.name = `${base} ${n++}`;
      kept.push(o);
    });
    return kept;
  };
  s.doorStyles = merge(s.doorStyles, ['id', 'name', 'mat', 'panelMat', 'group']);
  const walk = (o, skip) => { if (!o || typeof o !== 'object' || o === skip) return; Object.keys(o).forEach(k => { const v = o[k]; if (typeof v === 'string' && remap[v]) o[k] = remap[v]; else walk(v, skip); }); };
  (s.doorTemplates || []).forEach(t => walk(t));
  if (Array.isArray(s.doorTemplates)) s.doorTemplates = merge(s.doorTemplates, ['id', 'name', 'group'], true);
  Object.keys(s).forEach(k => { if (k !== 'doorStyles') walk(s[k]); });
  s.shapeNames = 2;
  return s;
}
/* 0.64.208 (Ayden 2026-12-04: "the bid reader keeps making new door templates instead of using what we have ... look at
   how many he made"). Templates made on bid jobs went into the shop library and from there into every job, some twice
   ("Shaker, routed shaker (one-piece) false fronts" and the same with "2"). Once per job and in the shop copy:
   - templates exactly alike but for the name are one: every pick moves to the one kept (a built-in first);
   - a template nothing in the job uses, with the same door, drawer and false front styles as another kept one (it only
     differs by pulls or the like: "owner hardware", "Shaker (Argil)"), goes;
   - a name left ending in " 2" loses the number when nothing else has that name.
   The built-in templates always stay. Templates a job uses stay, so no job changes its look or price. */
const DT_BUILT = ['door-shaker', 'door-oak', 'door-5pc', 'door-bw-mel', 'door-prov', 'door-l118', 'door-shbevel'];
// 0.64.380: not run on open any more (imports can't add templates: importShopOnly); kept for reference only.
function ensureDoorTplTidy(s) {
  if (!s || s.dtTidy || !Array.isArray(s.doorTemplates)) return s;
  const list = s.doorTemplates, built = t => DT_BUILT.includes(t.id);
  const body = t => JSON.stringify(Object.keys(t).filter(k => !['id', 'name', 'group', 'lib'].includes(k)).sort().map(k => [k, t[k]]));
  const styles = t => ['door', 'drawer', 'falseFront', 'wallDoor'].map(k => t[k] || '').join('|');
  const remap = {}, kept = [];
  [...list.filter(built), ...list.filter(t => !built(t))].forEach(t => {
    const twin = kept.find(k => body(k) === body(t));
    if (twin) remap[t.id] = twin.id; else kept.push(t);
  });
  const walk = o => { if (!o || typeof o !== 'object') return; Object.keys(o).forEach(k => { const v = o[k]; if (typeof v === 'string' && remap[v]) o[k] = remap[v]; else walk(v); }); };
  if (Object.keys(remap).length) Object.keys(s).forEach(k => { if (k !== 'doorTemplates') walk(s[k]); });
  // What the job uses: any text in it (rooms, cabinets, job picks, material sets, products) that is a template id.
  const used = new Set(), look = o => { if (!o || typeof o !== 'object') return; Object.values(o).forEach(v => { if (typeof v === 'string') used.add(v); else look(v); }); };
  Object.keys(s).forEach(k => { if (k !== 'doorTemplates' && k !== 'doorStyles') look(s[k]); });
  const out = list.filter(t => kept.includes(t)).filter(t => built(t) || used.has(t.id) || !kept.some(k => k !== t && styles(k) === styles(t) && (built(k) || kept.indexOf(k) < kept.indexOf(t))));
  out.forEach(t => { const m = /^(.*\S)\s+\d+$/.exec(t.name || ''); if (m && !out.some(k => k !== t && String(k.name || '').toLowerCase() === m[1].toLowerCase())) t.name = m[1]; });
  s.doorTemplates = out;
  s.dtTidy = 1;
  return s;
}
/* 0.64.230 RULE (Ayden 2026-12-04: "look at all the extra doors, we dont need extra door styles they need to use the
   existing styles and swap the textures"). Door styles and templates were made per job for a color, stain, laminate or
   pulls ("Slab PLAM Black Velvet", "5-piece shaker, ash (W2 stain)", "Painted shaker (routed MDF), owner hardware") and
   spread through the shop library. A style is a shape only: what it is cut from and how it looks come from the finish
   and the Textures picks (withFinish), so a style that is an existing one in another material is that one. Once per job
   and in the shop library:
   - a door style or template listed twice under the same id is listed once;
   - a door style with an existing (built-in) style's shape and price, whatever its material, color or stile and rail
     widths, becomes that style: every template and pick moves to it;
   - a template with a built-in template's door, drawer and false front styles becomes that template (its own pulls go:
     pulls are the hardware picks);
   - templates and styles made for one job that nothing uses any more go (ones made by hand in the app stay).
   The material, finish and look of every cabinet stay as they were. */
const DS_BUILT = ['awa-59s', 'awa-44s', 'awa-6s', 'awa-22s', 'awa-5bs', 'awa-23s', 'awa-9s', 'awa-41s', 'awa-shaw', 'd-shbevel', 'd-rshaker', 'd-5pc', 'd-slab-wo', 'd-vslab', 'd-raised', 'd-bw-mel', 'd-prov', 'd-prov-dr', 'd-l118', 'd-lslab-dr'];
const DT_ORDER = ['door-shbevel', 'door-shaker', 'door-bw-mel', 'door-oak', 'door-5pc', 'door-prov', 'door-l118'];
const handMade = id => /^(d|ds|door)-[a-z0-9]{6}$/.test(String(id || ''));
// 0.64.380: not run on open any more (imports can't add styles: importShopOnly); kept for reference only.
function ensureDoorStyleFold(s) {
  if (!s || s.dsFold >= 2 || !Array.isArray(s.doorStyles) || !Array.isArray(s.doorTemplates)) return s;
  const once = list => { const seen = new Set(); return list.filter(x => x && x.id && !seen.has(x.id) && seen.add(x.id)); };
  s.doorStyles = once(s.doorStyles); s.doorTemplates = once(s.doorTemplates);
  const remap = {}, walk = (o, skip) => { if (!o || typeof o !== 'object') return; Object.keys(o).forEach(k => { const v = o[k]; if (typeof v === 'string' && remap[v]) o[k] = remap[v]; else if (v !== skip) walk(v, skip); }); };
  // 0.64.231 (Ayden 2026-12-04 "yes"): the shop's own color twins go too. "Slab, paint grade" is Slab, "Routed shaker, sage" is
  // Routed shaker and the "Shaker, sage" template is "Shaker, paint grade": paint grade and sage are finishes (the sage paint
  // stays as the "Sage (painted)" finish). Picks already carry their finish, so only the shape pick moves.
  [['d-slab-mdf', 'd-slab-wo', 'doorStyles'], ['d-rshaker-sage', 'd-rshaker', 'doorStyles'], ['door-sage', 'door-shaker', 'doorTemplates']].forEach(([from, to, list]) => {
    if (s[list].some(x => x.id === from) && s[list].some(x => x.id === to)) remap[from] = to; });
  if (Object.keys(remap).length) {
    s.doorStyles = s.doorStyles.filter(d => !remap[d.id]); s.doorTemplates = s.doorTemplates.filter(t => !remap[t.id]);
    Object.keys(s).forEach(k => { if (k !== 'doorStyles') walk(s[k]); });
    Object.keys(remap).forEach(k => delete remap[k]);
  }
  // Styles: the shape and price, without material, names or stile/rail widths ("flat" panel = no panel type).
  const LOOK = ['id', 'name', 'mat', 'panelMat', 'group', 'lib', 'libNote', 'stile', 'rail', 'panelType'];
  const shape = d0 => { const d = { ...(typeof DOOR_DEFAULTS === 'object' ? DOOR_DEFAULTS : {}), ...d0 }; return JSON.stringify([d.panelType && d.panelType !== 'flat' ? d.panelType : '', ...Object.keys(d).filter(k => !LOOK.includes(k) && !/^v[A-Z]/.test(k) && d[k] !== undefined && d[k] !== null && d[k] !== '').sort().map(k => [k, d[k]])]); };
  const builtS = DS_BUILT.map(id => s.doorStyles.find(d => d.id === id)).filter(Boolean);
  s.doorStyles.forEach(d => { if (DS_BUILT.includes(d.id)) return; const to = builtS.find(b => shape(b) === shape(d)); if (to) remap[d.id] = to.id; });
  if (Object.keys(remap).length) { s.doorStyles = s.doorStyles.filter(d => !remap[d.id]); Object.keys(s).forEach(k => { if (k !== 'doorStyles') walk(s[k]); }); }
  // Templates: the same door, drawer and false front styles as a built-in template.
  Object.keys(remap).forEach(k => delete remap[k]);
  const key = t => ['door', 'drawer', 'falseFront', 'wallDoor'].map(k => t[k] || '').join('|');
  const builtT = DT_ORDER.map(id => s.doorTemplates.find(t => t.id === id)).filter(Boolean);
  s.doorTemplates.forEach(t => { if (DT_ORDER.includes(t.id)) return; const to = builtT.find(b => key(b) === key(t)); if (to) remap[t.id] = to.id; });
  if (Object.keys(remap).length) { s.doorTemplates = s.doorTemplates.filter(t => !remap[t.id]); Object.keys(s).forEach(k => { if (k !== 'doorTemplates') walk(s[k]); }); }
  // Made for one job and used by nothing: templates first, then the styles only they used.
  const usedIn = (skip) => { const u = new Set(), look = o => { if (!o || typeof o !== 'object') return; Object.values(o).forEach(v => { if (typeof v === 'string') u.add(v); else look(v); }); }; Object.keys(s).forEach(k => { if (!skip.includes(k)) look(s[k]); }); return u; };
  let used = usedIn(['doorTemplates', 'doorStyles']);
  s.doorTemplates = s.doorTemplates.filter(t => DT_ORDER.includes(t.id) || DT_BUILT.includes(t.id) || handMade(t.id) || used.has(t.id));
  used = usedIn(['doorStyles']);
  s.doorStyles = s.doorStyles.filter(d => DS_BUILT.includes(d.id) || handMade(d.id) || used.has(d.id));
  // Templates that only differed by their styles' material are twins now ("WC-1 PLAM slab" and "Black Velvet PLAM slab"): one.
  delete s.dtTidy; ensureDoorTplTidy(s);
  s.dsFold = 2;
  return s;
}
const matSets = () => { if (!Array.isArray(S.matTemplates.job)) ensureMatSets(S); return S.matTemplates.job; };
const panelStyle = id => S.panels.find(p => p.id === id) || S.panels[0];
const hw = id => S.hardware.find(h => h.id === id);
const hwOf = kind => S.hardware.filter(h => h.kind === kind);
// 'none' means on purpose there is none (the dollhouse set's glued fronts: no hinge, no pull).
const hwPick = (id, kind) => { if (id === 'none') return null; const h = hw(id); return h && h.kind === kind ? h : hwOf(kind)[0]; };
const closetRod = c => hwPick(cabSet(c, 'rod'), 'rod');
const countertop = id => S.countertops.find(t => t.id === id) || S.countertops[0];
const molding = id => S.moldings.find(m => m.id === id);
const partTpl = id => S.partTemplates.find(t => t.id === id) || S.partTemplates[0];
const edgeband = id => S.edgebands.find(b => b.id === id);
/* 0.64.250 Matching edgebanding (RULE, Ayden 2026-12-05): the band on an edge is the color or stain of the cabinet it is
   on. A part cut from the box material (white melamine, prefinished ply) is seen beside the doors, so its band is the
   finish: the finish's look in this room (the paint color or stain picked on the Textures tab), the same look the fronts
   and finished panels show. A part cut from its own show material (fronts, finished panels, an oak shelf) matches itself.
   c is the cabinet (null for parts with no cabinet, such as shop-made tops); m is the part's material. */
function ebMatchLook(c, m, kind) {
  // 0.64.453 RULE (Ayden 2026-12-16): a shelf's band is the shelf's own material as it shows inside the box (white melamine
  // white, Pelee Island Pear Pelee Island, a finished interior or an Inside pick that look), not the finish on the fronts.
  if (kind === 'shelf' && c && m) return inLook(m, 'inside', c);
  const mt = c && typeof cabMatT === 'function' ? cabMatTOf(c) : null;
  if (c && (!m || (mt && (m.id === mt.carcass || m.id === mt.back)))) {
    const fm = mat(finishRole(c, 'solid')) || mat(finishRole(c, 'front')) || m;
    return fm ? texLook(fm, 'finished', c) : null;
  }
  if (!m) return null;
  if (!c) return m;
  const key = kind === 'drawerFront' ? 'drawers' : kind === 'door' || kind === 'frame' ? 'doors' : kind === 'toekick' ? 'toe' : 'finished';
  return texLook(m, key, c);
}
// The color a look shows, by name: a paint pick is its color code, a picture or sheet pick its name.
// 0.64.252: a picture look read before the texture list is in was named "Photo" (skinOf), so the cut list, CNC file and labels
// said "Matching: Rift White Oak, Photo" right after opening a job and "..., Aged Oak" a moment later. The list now loads
// as the app starts (texlib.js); until it is in, the picture's file name stands in.
const ebLookName = lk => !lk ? '' : lk.skin ? (lk.skin[0] === '#' ? lk.skin
  : lk.name === 'Photo' && typeof isLibTex === 'function' && isLibTex(lk.skin) ? lk.skin.replace(/^.*\//, '').replace(/\.[a-z0-9]+$/i, '') : lk.name) : lk.name;
// The band on edge k of part p as it is ordered: a Matching band comes back named and colored for this part
// ("Matching: Painted MDF (Farrow & Ball satin), #abaa96"), so the cut list, labels, CNC file and banding totals say
// which color to band. Any other band comes back as it is.
function bandOf(p, k) {
  const b = p && p.band && edgeband(p.band[k]); if (!b || !b.match) return b;
  const c = p.cabId && typeof cab === 'function' ? cab(p.cabId) : null, m = mat(p.mat), lk = ebMatchLook(c, m, p.kind);
  // Box parts and parts cut from the finish's own sheets are named by the finish, so one color orders as one band.
  const mt = c ? cabMatTOf(c) : null, fin = c ? finishOf(c) : null;
  const byFin = !!(c && m && fin && p.kind !== 'shelf' && ((mt && (m.id === mt.carcass || m.id === mt.back)) || ['front', 'panel', 'sheet', 'solid'].some(r => fin[r] === m.id)));
  const base = byFin ? fin.name : (m || {}).name || '', look = ebLookName(lk);
  const what = [base, look && look !== base ? look : ''].filter(Boolean).join(', ');
  return { ...b, name: 'Matching' + (what ? ': ' + what : ''), code: b.code ? b.code + (what ? ' ' + (look || base) : '') : '', color: (lk && lk.color) || b.color };
}
// Base and tall cabinets sit on feet with a separate toe skin, or have a toe kick notched into the sides.
// onFeet: the box sits up off the floor (legs or a ladder base under it). onLegs: legs (holes in the bottom). Base 'none'
// builds a plain box down to the floor, like a cabinet with no raised base.
const onFeet = (c, p) => hasToe(c) && !['notch', 'none'].includes((p || effParams(c)).baseType);
const onLegs = (c, p) => onFeet(c, p) && (p || effParams(c)).baseType !== 'ladder';
const onLadder = (c, p) => onFeet(c, p) && (p || effParams(c)).baseType === 'ladder';
const feetCount = (c, p) => { const n = (p || effParams(c)).feetCount | 0; return n > 0 ? n : c.w > 36 ? 6 : 4; };
// toeOn: the cabinet's raised-base switch. hasToe: it really has one (the base is not set to None).
const toeOn = c => c.construction ? !!c.construction.toeKick : (c.cat === 'Base' || c.cat === 'Tall');
const hasToe = c => toeOn(c) && effParams(c).baseType !== 'none';
// 0.64.83: cabinets whose toe skin can be turned on or off from the right-click menu (not Mozaik or made products).
const toeSkinable = c => !!c && !c.moz && !c.made && (c.cat === 'Base' || c.cat === 'Tall') && hasToe(c) && !!effParams(c).toeKickHeight;
const toeSkinIsOn = c => effParams(c).toeSkin !== 'off';
// Turn the toe skin on or off on these cabinets. The cabinet keeps its own pick only when it differs from what it would get anyway.
// 0.64.156: cabinets and products marked Addition are priced on their own, apart from the bid (pricing.js priceJob).
function setAddition(ids, on) {
  const cs = ids.map(cab).filter(Boolean); if (!cs.length) return 0;
  mutate(() => cs.forEach(c => { if (on) c.add = true; else delete c.add; }));
  flash(on ? `${cs.length === 1 ? 'Marked' : cs.length + ' marked'} as an addition: priced apart on the quote, not in the bid total` : `${cs.length === 1 ? 'Back' : cs.length + ' back'} in the bid`);
  return cs.length;
}
// The room picker groups the bid's rooms and the additions.
function roomOptsHTML(withAdd) {
  // 0.64.487: a Joined house entry for each house of joined rooms, above room 1 (house.js houseOn); picked = ui.house3d.
  const HS = typeof houseList === 'function' ? houseList() : [], hSel = h => ui.house3d && h.rooms.some(r => r.id === S.roomId);
  const house = HS.map(h => `<option value="__house:${esc(h.id)}"${hSel(h) ? ' selected' : ''}>Joined house${HS.length > 1 ? ': ' + esc(h.rooms.map(r => roomLabel(r)).join(' + ')) : ` (${h.rooms.length} rooms)`}</option>`).join('');
  const onH = HS.some(hSel);
  const one = (r, i) => `<option value="${esc(r.id)}"${r.id === S.roomId && !onH ? ' selected' : ''}>${i + 1}. ${esc(roomLabel(r))}${r.add ? ' (addition)' : ''}</option>`;
  const all = S.rooms.map((r, i) => [r, i]), adds = all.filter(([r]) => r.add);
  const body = adds.length ? `<optgroup label="Bid">${all.filter(([r]) => !r.add).map(([r, i]) => one(r, i)).join('')}</optgroup><optgroup label="Additions">${adds.map(([r, i]) => one(r, i)).join('')}</optgroup>` : all.map(([r, i]) => one(r, i)).join('');
  return house + body + (withAdd ? '<option value="__add">+ Add room</option>' : '');
}
function setToeSkin(ids, on) {
  const cs = ids.map(cab).filter(toeSkinable); if (!cs.length) return 0;
  mutate(() => cs.forEach(c => {
    const p = c.params = { ...(c.params || {}) }; delete p.toeSkin;
    if ((effParams(c).toeSkin !== 'off') !== on) p.toeSkin = on ? 'on' : 'off';
    if (!Object.keys(p).length) delete c.params;
  }));
  flash(`Toe skin ${on ? 'on' : 'off'} on ${cs.length === 1 ? (LBL[cs[0].id] || cs[0].name) : cs.length + ' cabinets'}. Settings › Legs and toe kick › Toe skin turns it off for the whole job.`);
  return cs.length;
}
// 0.63.91 (Ayden 2026-11-26, yes to moving the doors 1/8" off the cabinet like Mozaik): doors and drawer fronts stand
// 1/8" in front of the cabinet (the bumper gap), so their faces are at depth + 7/8 and line up with the panels. Drawing
// only (3D, plan, what sticks out); cut parts, drilling and prices don't change. A face frame cabinet's doors sit on its frame.
const jobFrontOff = () => { const v = +((S && S.job && S.job.params && S.job.params.doorOff) ?? SHOP_PARAMS.doorOff); return isFinite(v) && v >= 0 ? v : 0.125; };
function frontOff(c) {
  // 0.64.185: an inset front sits inside the box, its face flush with the box front.
  try { if (typeof insetOn === 'function' && insetOn(c)) return -insetT(c); if (typeof faceFrame === 'function' && faceFrame(c)) return 0; const v = +effParams(c).doorOff; return isFinite(v) && v >= 0 ? v : 0.125; } catch (_) { return 0.125; }
}
const effParams = c => { const o = Object.assign({}, SHOP_PARAMS, S.job.params, curRoom().params || {}, c.libParams || c.params0 || {}, c.params || {}); return o.ada === 'on' && typeof adaParams === 'function' ? adaParams(o) : o; };
/* ---------- Rooms and settings ---------- */
let ROOM_STANDIN = null; // see withRoom
const curRoom = () => (ROOM_STANDIN && ROOM_STANDIN.id === S.roomId && ROOM_STANDIN) || S.rooms.find(r => r.id === S.roomId) || S.rooms[0];
const roomById = id => S.rooms.find(r => r.id === id);
// 0.64.138 (Ayden 2026-12-01: "13 of the same room ... in the room navigator i only have one option, it would say like room(6)"):
// a room drawn once can stand for several identical rooms (r.count). Pricing, the Quote, cut lists, parts files, orders and the
// buy lists count it that many times; it is drawn, edited and listed once, named "Unit A (13)".
const roomN = r => { const n = Math.round(+((r || {}).count)); return n > 1 ? Math.min(n, 999) : 1; };
const roomLabel = r => (r ? r.name : '') + (roomN(r) > 1 ? ` (${roomN(r)})` : '');
// What a room is built from, with its own ids swapped for their order and its name, numbers and doorway links left out, so
// two rooms drawn the same (Copy, or the Bid Reader's units) give the same text.
function roomSig(r) {
  const ids = new Map(); let k = 0;
  const body = { walls: r.walls, cabinets: r.cabinets, shapes: r.shapes, fixtures: r.fixtures, ctRuns: r.ctRuns, genTops: r.genTops, genMolds: r.genMolds, moldRuns: r.moldRuns, settings: r.settings, params: r.params,
    wallThick: r.wallThick, wallHeight: r.wallHeight, topSq: r.topSq, installer: r.installer, autoTops: r.autoTops, bidItems: r.bidItems, dynMat: r.dynMat, wallFin: r.wallFin, roomDet: r.roomDet };
  const coll = o => { if (Array.isArray(o)) o.forEach(coll); else if (o && typeof o === 'object') { if (typeof o.id === 'string' && !ids.has(o.id)) ids.set(o.id, '#' + k++); Object.values(o).forEach(coll); } };
  coll(body);
  const skip = new Set(['num', 'leadsTo', 'leadsDoor', 'join']);
  return JSON.stringify(body, (key, v) => {
    if (skip.has(key)) return undefined;
    if (typeof v === 'string' && ids.has(v)) return ids.get(v);
    if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).some(x => ids.has(x))) return Object.fromEntries(Object.entries(v).map(([x, y]) => [ids.has(x) ? ids.get(x) : x, y]));
    return v;
  });
}
// Rooms of the job drawn exactly the same, in groups of two or more (first room first).
function sameRoomGroups() {
  const g = new Map(); S.rooms.forEach(r => { let s; try { s = roomSig(r); } catch (_) { return; } g.set(s, [...(g.get(s) || []), r]); });
  return [...g.values()].filter(x => x.length > 1);
}
// Fold the rooms drawn the same as r into r: r counts them all (its count plus theirs) and they are removed. Undo brings them back.
function joinSameRooms(r) {
  const grp = sameRoomGroups().find(x => x[0] === r); if (!grp) return 0;
  const gone = new Set(grp.slice(1).map(x => x.id));
  r.count = grp.reduce((a, x) => a + roomN(x), 0);
  S.rooms = S.rooms.filter(x => !gone.has(x.id));
  // Doorways that led to a removed room now lead nowhere.
  S.rooms.forEach(x => (x.fixtures || []).forEach(f => { if (gone.has(f.leadsTo)) { delete f.leadsTo; delete f.leadsDoor; } }));
  if (gone.has(S.roomId)) S.roomId = r.id;
  return gone.size;
}
// Job setting, overridden by the room, overridden by the cabinet. A blank value means "follow the level above".
const roomSet = (k, r = curRoom()) => ((r && r.settings) || {})[k] || S.job.defaults[k] || '';
const cabSet = (c, k) => (c && c[k]) || roomSet(k);
/* ---------- Finishes (0.48.4): the material is picked by finish name, never by door style ----------
   Each finish (Alder, Paint grade…) says what every finished part is cut from: fronts (doors and drawer fronts), door panels,
   finished sheet parts (finished ends, finished interiors, applied end panels, fillers) and solid parts (face frames).
   The job picks one, a room or a cabinet can pick another. Unfinished parts use the cabinet material template. */
const FINISH_ROLES = [['front', 'Doors and drawer fronts'], ['panel', 'Door panels'], ['sheet', 'Finished panels and ends'], ['solid', 'Face frames']];
/* ---------- Made-up color finishes fold into the shop's (0.64.255) ---------- */
// RULE (Ayden 2026-12-07: "the bidreader is still making his own finishes instead of just using our materials and adjusting
// the texture"): a bid's paint color or stain is the shop finish (MDF paint grade, Rift White Oak...) wearing that color,
// never a new finish with its own copy of the sheet ("Painted HDM, SW 0032 Needlepoint Navy" on "3/4 MDF paint grade - SW
// 0032 Needlepoint Navy"). On every open: a finish whose sheets are color copies of another finish's sheets (same kind,
// thickness, sheet size and cost, its name the shop sheet's name plus color words) folds into that finish; every pick of it
// moves there and the color goes on the Textures picks (doors, drawers, finished) of whoever picked it (job, room or
// cabinet). The copies go when nothing uses them. Cut list, CNC and price stay the same apart from the sheet names.
const FIN_ROLES = ['front', 'panel', 'sheet', 'solid'], FIN_TEX = ['doors', 'drawers', 'finished'];
const matWords = n => new Set(String(n || '').toLowerCase().replace(/\([^)]*\)/g, m => ' ' + m.slice(1, -1) + ' ').split(/[^a-z0-9\/]+/).filter(w => w && !/^(grade|the|and|of|in)$/.test(w)));
function colorCopyOf(m, b) {
  if (!m || !b || m.id === b.id || (m.kind || 'sheet') !== (b.kind || 'sheet')) return false;
  if (Math.abs((+m.thick || 0) - (+b.thick || 0)) > 0.001 || (+m.cost || 0) !== (+b.cost || 0)) return false;
  if ((+m.sheetW || 0) !== (+b.sheetW || 0) || (+m.sheetL || 0) !== (+b.sheetL || 0) || !!m.grain !== !!b.grain) return false;
  const mw = matWords(m.name), bw = matWords(b.name);
  return bw.size > 0 && [...bw].every(w => mw.has(w)) && mw.size > bw.size;
}
// 0.64.380: no longer run on every open; importShopOnly (mozimport.js) runs it on a new import only.
function ensureFinishFold(s) {
  if (!s || !Array.isArray(s.finishes) || !Array.isArray(s.materials)) return s;
  const byId = id => s.materials.find(m => m.id === id), fins = s.finishes, fold = {}, mremap = {};
  fins.forEach(f => {
    const fm = byId(f.front); if (!fm) return;
    const to = fins.find(g => g !== f && !fold[g.id] && FIN_ROLES.every(r => { const a = f[r] || f.front, b = g[r] || g.front; return a === b || colorCopyOf(byId(a), byId(b)); })
      && colorCopyOf(fm, byId(g.front)));
    if (!to) return;
    fold[f.id] = { to: to.id, look: fm.texture && /^textures\//.test(fm.texture) ? fm.texture : (fm.color || '') };
    FIN_ROLES.forEach(r => { const a = f[r] || f.front, b = to[r] || to.front; if (a !== b) mremap[a] = b; });
  });
  const ids = Object.keys(fold); if (!ids.length) return s;
  const job = s.job || {}, d = job.defaults || {}, rooms = s.rooms || [];
  const setLook = (o, look, force) => { if (!look) return; o.tex = o.tex || {}; FIN_TEX.forEach(k => { if (force || !o.tex[k]) o.tex[k] = look; }); };
  const finOf = id => fins.find(f => f.id === id);
  const keepLook = (o, finId) => { const f = finOf(finId), m = f && byId(f.front); if (m && !fold[finId]) setLook(o, 'm:' + m.id); };
  const jobF = d.finish, jobFold = fold[jobF];
  rooms.forEach(r => {
    r.settings = r.settings || {};
    const rOwn = r.settings.finish, roomF = rOwn || jobF, rf = fold[roomF];
    if (rf) {
      // A folded job pick goes on each room that follows it; a room's own folded pick on that room.
      setLook(r, rf.look);
      if (rOwn) r.settings.finish = rf.to;
    }
    (r.cabinets || []).forEach(c => {
      const cf = c.finish && fold[c.finish];
      if (cf) { setLook(c, cf.look); c.finish = cf.to; }
      else if (rf && c.finish && c.finish !== roomF) keepLook(c, c.finish);
    });
  });
  if (jobFold) d.finish = jobFold.to;
  // Material sets (Settings › templates) that named a folded finish.
  const walkF = o => { if (!o || typeof o !== 'object') return; Object.keys(o).forEach(k => { const v = o[k]; if (k === 'finish' && typeof v === 'string' && fold[v]) o[k] = fold[v].to; else walkF(v); }); };
  walkF(s.matTemplates);
  s.finishes = fins.filter(f => !fold[f.id]);
  // Sheets picked anywhere else (a shape cut from the navy copy, a part edit) move to the shop sheet; unused copies go.
  const walk = o => { if (!o || typeof o !== 'object') return; Object.keys(o).forEach(k => { const v = o[k]; if (typeof v === 'string' && mremap[v]) o[k] = mremap[v]; else if (v && typeof v === 'object') walk(v); }); };
  Object.keys(s).forEach(k => { if (k !== 'materials') walk(s[k]); });
  // A look pick 'm:<copy>' keeps showing the copy's color: it stays a plain color.
  const lookOf = m => m.texture && /^textures\//.test(m.texture) ? m.texture : m.color;
  const walkTex = o => { if (!o || typeof o !== 'object') return; Object.keys(o).forEach(k => { const v = o[k]; if (typeof v === 'string' && v.startsWith('m:') && mremap[v.slice(2)]) { const m = byId(v.slice(2)); o[k] = m ? lookOf(m) : 'm:' + mremap[v.slice(2)]; } else if (v && typeof v === 'object') walkTex(v); }); };
  walkTex(s.job); rooms.forEach(walkTex);
  const used = new Set(), look = o => { if (!o || typeof o !== 'object') return; Object.values(o).forEach(v => { if (typeof v === 'string') { used.add(v); if (v.startsWith('m:')) used.add(v.slice(2)); } else look(v); }); };
  Object.keys(s).forEach(k => { if (k !== 'materials') look(s[k]); });
  s.materials = s.materials.filter(m => !mremap[m.id] || used.has(m.id));
  return s;
}
const finishList = () => { if (!Array.isArray(S.finishes)) ensureFinishes(S); return S.finishes; };
function finishOf(c) { const l = finishList(), id = cabSet(c, 'finish'); return l.find(f => f.id === id) || l[0] || null; }
const finishRole = (c, role) => { const f = finishOf(c); return f ? f[role] || f.front || f.sheet : ''; };
// A door style is shape only: its material comes from the finish of the cabinet (or the open room when there is none).
function withFinish(ds, c) {
  const f = S && Array.isArray(S.finishes) ? finishOf(c) : null; if (!f) return ds;
  const front = f.front || f.sheet, fp = f.panel || front, th = id => (mat(id) || {}).thick || 0;
  // 0.64.75: a two-piece door (Shaker bevel) drops its panel into a rabbet on the back, so a finish with no thin panel sheet
  // (MDF: its panel is the 3/4 front sheet) keeps the style's own thin panel (3/8 HDF) instead of a 3/4 one.
  const panel = ds.panelType === 'raised' ? front : ds.type === 'twopiece' && mat(ds.panelMat) && th(fp) >= th(front) && th(ds.panelMat) < th(front) ? ds.panelMat : fp;
  // 0.64.134: a framed front in a melamine finish is Bywater's 5 Piece Melamine (ordered, priced per piece, sq ft and edge),
  // the same as the old "5 piece melamine shaker" style, so no style per material is needed.
  if (ds.type !== 'slab' && !ds.bwBuy && melFront(mat(front))) return boughtFronts({ ...ds, ...BW_MEL_FIELDS, mat: front, panelMat: panel });
  return boughtFronts({ ...ds, mat: front, panelMat: panel });
}
// Melamine (or a laminate finish cut from melamine), not a bought-door material and not HDM/MDF.
// TFM/TFL (thermally fused) are melamine too, so a "Battle Creek Oak TFM" is melamine, not oak (7th & Main).
const MEL_WORDS = /\b(melamine|tfm|tfl|lpl|laminate|thermo-?fused)\b/i;
const melFront = m => !!m && !m.doorBuy && (MEL_WORDS.test(m.name || '') || /melamine|laminate/i.test(m.group || '')) && !/\b(hdm|mdf|hpl|plam)\b/i.test(m.name || '');
/* ---------- Bought fronts (0.58.7, Ayden 2026-11-18): a material whose doors come from the door maker ----------
   Bywater 5 Piece Melamine: the shape comes from the door style as always, but a front in this material is ordered (Buyout:
   no cut parts, on the Bywater CSV) and priced the way Bywater prices it, not by the style's labor rate. They come finished,
   so they get no paint or edgebanding charge either. */
const boughtMat = id => { const m = mat(id); return m && m.doorBuy ? m : null; };
function boughtFronts(ds) {
  // 0.59.17: Bywater 5 piece melamine shaker is a door STYLE (Ayden 2026-11-19), priced by the style's own Bywater numbers.
  if (ds.bwBuy) return { ...ds, source: 'buyout', bought: 'style' };
  const m = boughtMat(ds.mat); if (!m) return ds;
  const bw = (k, v) => String(m[k] || '').trim() || v;
  return { ...ds, source: 'buyout', bought: m.id, bwProduct: bw('bwProduct', BW_MEL.bwProduct), bwWood: bw('bwColor', ''), bwFace: bw('bwFace', 'Vertical Grain'), bwEdge: bw('bwEdge', ds.bwEdge) };
}
// Bywater's 5 Piece Melamine price, read from their order page (1/4" vertical grain melamine panel, 3" stiles and rails, 1 panel),
// exact to the cent on 6-7 sizes from 12x6 to 36x36:
//   Special order (Non Stocked Color), Ayden's pick 2026-11-19: $20.17 a piece + $8.718 per sq ft + $1.775 per foot of edge,
//     plus Bywater bills the full sheets and banding of that color on top. That is the material's Cost per sheet, spread
//     over each front's square feet with the sheet waste.
//   Stocked colors (Pearl White 043 and the rest), 2026-11-18: $19.969 + $11.267/sq ft + $3.827/ft, nothing on top.
// Each extra panel (2 wide or 2 high) about $23.93. Glass panels cost more.
const BW_MEL_STOCK = { doorEach: 19.969, doorSq: 11.267, doorFt: 3.827 };
// The special order sheet Bywater bills (0.58.24, Ayden 2026-11-19: "the average cost of wilsonart laminate sheet per sqft"):
// 8 Wilsonart 4x8 sheets on cabinetparts.com, 2026-11-19 (sale prices, countertop and vertical grade): 253.80, 175.78, 163.29,
// 184.57, 141.27, 148.33, 148.33, 148.33. Average $170.46 a 4x8 sheet = $5.33 per sq ft.
const BW_SHEET = 170.46;
const BW_MEL = { id: 'm-bw-mel', name: '3/4 Bywater Melamine (bought doors)', kind: 'sheet', thick: 0.75, sheetW: 48, sheetL: 96, grain: false, cost: BW_SHEET, color: '#f4f4f2', texture: null, procedural: null, texScale: 24, fin: 'pre',
  doorBuy: true, doorSpecial: true, doorEach: 20.17, doorSq: 8.718, doorFt: 1.775, doorPanel: 23.93, bwProduct: '5 Piece Melamine', bwColor: 'Non Stocked Color (Additional charges will be added)' };
/* 0.59.17 (Ayden 2026-11-19: "we put bywater melamine as a finish instead of a door and drawer style, its 5 piece melamine
   shaker that we would buy through bywater"). The Bywater melamine is a door and drawer front style now, with a door
   template that uses it for doors, drawer fronts and false fronts. The 0.58.7 finish "Bywater Melamine" and its material
   are taken out: wherever a job, room or cabinet picked that finish, it picks the Bywater door template instead and a
   plain "Melamine" finish (3/4 Melamine) for its finished panels, once. */
const BW_STYLE = { id: 'd-bw-mel', name: '5 piece melamine shaker', type: 'fivepiece', mat: 'm-mel34', stile: 3, rail: 3, pocketDepth: 0, tenon: 0.375, panelMat: 'm-mel34', panelType: 'flat',
  source: 'buyout', bwBuy: true, bwEach: 20.17, bwSq: 8.718, bwFt: 1.775, bwPanelAdd: 23.93, bwSheetSq: +(BW_SHEET / 32).toFixed(3),
  bwProduct: '5 Piece Melamine', bwWood: 'Non Stocked Color (Additional charges will be added)', bwFace: 'Vertical Grain',
  libNote: 'Bywater melamine doors' };
// The Bywater 5 Piece Melamine fields a front gets when its finish is melamine (withFinish), whatever its style.
const BW_KEYS = ['bwBuy', 'bwEach', 'bwSq', 'bwFt', 'bwPanelAdd', 'bwSheetSq', 'bwProduct', 'bwWood', 'bwFace'];
const BW_MEL_FIELDS = Object.fromEntries(BW_KEYS.map(k => [k, BW_STYLE[k]]));
const BW_TPL = { id: 'door-bw-mel', name: '5 piece melamine shaker', door: 'd-bw-mel', drawer: 'd-bw-mel', falseFront: 'd-bw-mel', minFrameHeight: 0, pull: 'hw-pull128', drawerPull: 'hw-pull128', pullFromEdge: 2, pullFromEnd: 3, drawerPullFromTop: 0 };
function ensureBoughtDoors(s) {
  if (!s || !Array.isArray(s.materials) || !Array.isArray(s.finishes) || !Array.isArray(s.doorStyles) || !Array.isArray(s.doorTemplates)) return s;
  // 0.59.20 (Ayden 2026-11-19): the customer sees "5 piece melamine shaker", never "Bywater". Old names are renamed once.
  s.doorStyles.forEach(d => { if (d.id === BW_STYLE.id && d.name === 'Bywater 5 piece melamine shaker') { d.name = BW_STYLE.name; if (!d.libNote) d.libNote = BW_STYLE.libNote; } });
  s.doorTemplates.forEach(t => { if (t.id === BW_TPL.id && t.name === 'Bywater melamine shaker (buyout)') t.name = BW_TPL.name; });
  if (s.bwStyle) return s;
  s.bwStyle = 1;
  if (!s.doorStyles.some(d => d.id === BW_STYLE.id)) s.doorStyles.push(clone(BW_STYLE));
  if (!s.doorTemplates.some(t => t.id === BW_TPL.id)) {
    const t = clone(BW_TPL), t0 = s.doorTemplates[0] || {};
    // Pulls the job has: the first template's, when the shop's 128 mm pull isn't in this job.
    const hasHw = id => (s.hardware || []).some(h => h.id === id);
    if (!hasHw(t.pull)) t.pull = t0.pull || ''; if (!hasHw(t.drawerPull)) t.drawerPull = t0.drawerPull || t.pull;
    s.doorTemplates.push(t);
  }
  // The finish that goes with it is called Laminate (Ayden 2026-11-19); finished parts are cut from the 3/4 melamine.
  let melId = (s.materials.find(m => m.id === 'm-mel34') || s.materials.find(m => !m.doorBuy && (m.kind || 'sheet') === 'sheet' && /melamine/i.test(m.name || '') && Math.abs(+m.thick - 0.75) < 0.04) || {}).id;
  if (!melId) { s.materials.push(clone(MEL_CAB_MAT)); melId = MEL_CAB_MAT.id; }
  let fin = s.finishes.find(f => f.id === 'fin-lam');
  if (!fin) { fin = { id: 'fin-lam', name: 'Laminate', front: melId, panel: melId, sheet: melId, solid: melId }; s.finishes.push(fin); }
  const bad = s.finishes.find(f => f.id === 'fin-bw-mel');
  if (bad) {
    const fix = o => { if (o && o.finish === bad.id) { o.finish = fin.id; o.doorT = BW_TPL.id; } };
    fix((s.job || {}).defaults); (s.rooms || []).forEach(r => { fix(r.settings); (r.cabinets || []).forEach(fix); });
    s.finishes.splice(s.finishes.indexOf(bad), 1);
    // The bought-door material goes too, unless something is still cut from it.
    const used = JSON.stringify(s.rooms || []).includes('"m-bw-mel"') || (s.finishes || []).some(f => Object.values(f).includes('m-bw-mel'));
    const i = s.materials.findIndex(m => m.id === 'm-bw-mel'); if (i >= 0 && !used) s.materials.splice(i, 1);
  }
  return s;
}
// Runs fn with another room open, so S.walls and S.cabinets point at it.
/* 0.64.377 (Ayden 2026-12-13: "the preview shows the room cabinets even when i go to the whole job section"): a stand-in room
   for the whole job. It is the open room with none of its own picks (settings, looks, construction values), so anything
   built inside withRoom(jobScopeRoom(), ...) takes the job's picks, the way a room that follows the job does. withRoom
   lets curRoom() answer with it while fn runs; real rooms work as before. */
function jobScopeRoom(r) { const b = r || curRoom(); return { ...b, id: '_jobscope', settings: {}, tex: undefined, params: undefined, cabinets: [] }; }
function withRoom(r, fn) {
  const prev = S.roomId, prevT = ROOM_STANDIN; ROOM_STANDIN = S.rooms.includes(r) ? null : r; S.roomId = r.id;
  try { return fn(); } finally { S.roomId = prev; ROOM_STANDIN = prevT; }
}
const allCabs = () => S.rooms.flatMap(r => r.cabinets);
const wallName = w => w ? 'Wall ' + (S.walls.indexOf(w) + 1) : 'No wall';
let LBL = {};
// Cabinet labels: job numbers by default (room 6 is #601, #602 ...), or type letters (B1, W1) if the job asks for them.
function labels() {
  const out = {}, nums = S.job.labelStyle !== 'type';
  if (nums) ensureNums();
  S.rooms.forEach(r => { const n = {}; r.cabinets.forEach(c => { if (c.autoOf) return; n[c.cat] = (n[c.cat] || 0) + 1; out[c.id] = nums ? '#' + c.num : c.cat[0] + n[c.cat]; }); });
  // 0.61.3: an automatic end panel piece takes its cabinet's label and end, not a number of its own.
  S.rooms.forEach(r => r.cabinets.forEach(c => { if (c.autoOf) out[c.id] = (out[c.autoOf] || '') + ' ' + (c.autoEnd === 'L' ? 'left' : 'right') + ' panel'; }));
  return out;
}
// Each room owns a block of 100 numbers. A cabinet keeps its number once it has one, so numbers sent out stay put;
// new cabinets take the next free one. Copies of rooms or cabinets get fresh numbers.
const wallOrder = (r, c) => { const i = r.walls.findIndex(w => w.id === c.wall); return i < 0 ? 999 : i; };
function numOrder(r) { return r.cabinets.slice().sort((a, b) => wallOrder(r, a) - wallOrder(r, b) || (a.cat === 'Wall') - (b.cat === 'Wall') || a.off - b.off); }
function ensureNums() {
  const all = S.rooms.map(r => r.block), seen = new Set();
  S.rooms.forEach((r, i) => {
    if (!(r.block > 0) || seen.has(r.block)) {
      const had = r.block > 0; let b = 1; while (seen.has(b) || all.includes(b)) b++;
      r.block = all[i] = b; if (had) r.cabinets.forEach(c => { c.num = null; });
    }
    seen.add(r.block);
    const used = new Set(), base = r.block * 100;
    r.cabinets.forEach(c => { if (!c.autoOf && c.num > base && c.num < base + 100 && !used.has(c.num)) used.add(c.num); else c.num = null; });
    numOrder(r).forEach(c => { if (c.num || c.autoOf) return; let n = base + 1; while (used.has(n)) n++; c.num = n; used.add(n); });
  });
}
// Numbers in wall order, left to right, bases before uppers.
function renumberRoom(r) { r.cabinets.forEach(c => { c.num = null; }); ensureNums(); }
