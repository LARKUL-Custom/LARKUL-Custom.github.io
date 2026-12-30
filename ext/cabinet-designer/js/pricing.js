// Pricing: price sheets kept for the whole shop (not inside a job), and a quote for the drawn job from the one it uses.
'use strict';
let PRICES = [];
// 0.58.27: one number formatter kept, not a new one per number (toLocaleString with options builds one each call). Same text.
const NF0 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const NF2 = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), NF1 = new Intl.NumberFormat(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
// 0.64.399 (Ayden 2026-12-14, Quote Custom showed "$-4.04"): a negative amount puts its minus before the dollar sign.
const money = v => { const r = Math.round(v * 100) / 100; return (r < 0 ? '-$' : '$') + NF2.format(Math.abs(r)); };
// Inserts, doors and fronts, and materials are priced in their own libraries; the sheet keeps labor adders only.
const PRICE_ADDERS = [['scribeWall', 'Each wall marked Scribe (fillers and panels scribed to it)'], ['perDrawer', 'Each drawer, extra (box and labor are in the box price below; slides are hardware)'], ['dbxUp', 'Solid wood drawer boxes, % markup on the supplier average'], ['dbxMin', 'Solid wood drawer boxes, at least $ over the supplier average'], ['perShelf', 'Each adjustable shelf'], ['perLamBottom', 'Each laminated wall cabinet bottom, labor'], ['lamSq', 'Laminate for laminated bottoms, $ per sq ft (waste added)'], ['perFiller', 'Each filler, on top of its material (cutting to fit)'], ['perPull', 'Each pull or knob (drilling and putting on)'], ['perFinShelf', 'Finished shelf (top cap, loose finished board), $ per foot on top of its material'], ['perBracket', 'Each concealed floating shelf bracket'], ['perBlocking', 'In-wall blocking, each floating shelf'], ['ledFt', 'LED groove + aluminum channel, $ per foot of LED strip drawn'], ['pianoFt', 'Piano hinge on a lift-up lid, $ per foot'], ['lidEach', 'Each lift-up lid: two lid stays and fitting']];
// Each panel, by height: applied end panels on top of their door style's price, loose panels on top of their material.
const PANEL_CATS = [['Base', 'Base height panel'], ['Wall', 'Wall height panel'], ['Tall', 'Tall panel'], ['Island', 'Island panel']];
// Paint: square feet of painted surface, counting only the surfaces the sheet turns on.
const PAINT_PARTS = [['fronts', 'Doors and drawer fronts'], ['panels', 'Applied end panels'], ['fillers', 'Fillers and face frames'], ['toe', 'Toe skins'], ['interior', 'Finished interiors']];
const paintOf = ps => (ps.paint = { rate: 0, ebRate: EB_RATE, bothSides: true, fronts: true, panels: true, fillers: true, toe: true, interior: true, ...(ps.paint || {}) });
// 0.56.7 (Ayden 2026-11-18): a material is painted/stained or prefinished (Libraries › Materials › Finishing). Surfaces cut from a
// prefinished material (melamine, prefinished ply) are not painted: they count as edgebanding at the sheet's much lower
// Edgebanding rate. A material with no pick is guessed from its name, the same way every time.
const EB_RATE = 1;
const PREFIN_RX = /melamine|\btfl\b|\btfm\b|\blpl\b|\bhpl\b|thermofused|thermofoil|laminate|formica|pre-?finished|\bpf\b|uv[- ]?coated/i;
const matFinGuess = m => !m || m.kind === 'top' ? 'paint' : PREFIN_RX.test(m.name || '') ? 'pre' : 'paint';
const matFin = m => m && (m.fin === 'pre' || m.fin === 'paint') ? m.fin : matFinGuess(m);
const prefin = id => { const m = mat(id); return !!m && matFin(m) === 'pre'; };
// A sheet that is painted to be seen (paint grade): MDF, HDM, or a sheet named paint grade / painted. Stain grade veneers are not.
const PAINT_BOX_RX = /paint[- ]?grade|\bmdf\b|\bhdm\b|\bpainted\b/i;
const paintBoxMat = id => { const m = mat(id); return !!m && (m.kind || 'sheet') === 'sheet' && matFin(m) === 'paint' && PAINT_BOX_RX.test(m.name || ''); };
const sqft = v => NF1.format(Math.round(v * 10) / 10);
function paintCab(c, ps, b, fr, sides = 1) {
  // 0.64.401: sides = how many faces of a filler are painted (paintSides); a part with its own paint legend (pt.paint) is
  // painted the way the legend says, in place of the rules below.
  const po = paintOf(ps), sq = { fronts: 0, panels: 0, fillers: 0, toe: 0, interior: 0 }, eb = { fronts: 0, panels: 0, fillers: 0, toe: 0, interior: 0 }, area = pt => pt.L * pt.W * pt.qty / 144 * sides;
  // Each surface goes to paint, or to edgebanding when its material is prefinished.
  const add = (k, v, matId) => { (prefin(matId) ? eb : sq)[k] += v; };
  const mt = typeof cabMatTOf === 'function' ? cabMatTOf(c) : null, boxMats = new Set(mt ? [mt.carcass, mt.back, mt.shelf, c.shelfMat].filter(Boolean) : []);
  const boxPaint = pt => boxMats.has(pt.mat) && paintBoxMat(pt.mat);
  // Bought fronts (Bywater melamine) come finished and edged: no paint, no edgebanding.
  fr.forEach(f => { if (f.type === 'open') return; const { ds } = frontStyle(c, f); if (!ds.bought) add('fronts', (f.x1 - f.x0) * (f.z1 - f.z0) / 144 * (po.bothSides ? 2 : 1), ds.mat); });
  // Bought panels are finished like bought doors: Bywater melamine ones come done, the rest get painted.
  (b.buyPanels || []).forEach(pt => { if (!(pt.ds && pt.ds.bought)) add('panels', area(pt), pt.mat); });
  b.parts.forEach(pt => {
    if (pt.cabId !== c.id || wiOutBackPart(c, pt)) return;
    if (pt.paint) { const a = paintLegendSq(pt); if (a) add(paintLegendGroup(pt), a, pt.mat); return; }
    if (pt.kind === 'applied') add('panels', area(pt), pt.mat);
    else if (pt.kind === 'filler' || pt.kind === 'faceFrame') add('fillers', area(pt), pt.mat);
    else if (pt.kind === 'toekick') add('toe', area(pt), pt.mat);
    // A Finished product's box is finished like an applied panel.
    else if (c.finished && ['side', 'topbot'].includes(pt.kind)) add('panels', area(pt), pt.mat);
    // A finished interior paints the inside face of the box, and both faces of shelves and dividers.
    // A hood's bottom (always finished, hood.js hoodBottomFin) is painted on the face you look up at.
    else if (pt.finIn) add('interior', area(pt), pt.mat);
    else if (c.finInt && ['side', 'topbot'].includes(pt.kind) || pt.kind === 'back' && finBack(c)) add('interior', area(pt), pt.mat);
    else if (c.finInt && ['shelf', 'divider'].includes(pt.kind)) add('interior', 2 * area(pt), pt.mat);
    // 0.64.398 (Ayden 2026-12-14: "painting finished interiors is expensive"): a box cut from a paint grade sheet (MDF, HDM,
    // paint grade ply) is raw until it is painted, so its inside is painted like a finished interior: the inside face of the
    // sides, top, bottom and back, both faces of shelves and dividers. A box of prefinished sheet (melamine, laminate,
    // prefinished ply) or stain grade veneer is not. This is what a paint grade box costs anywhere it is priced, a What if
    // that moves the box to MDF included.
    // Only parts cut from the box's own sheets count (a finished end cut from the door MDF on a ply box does not).
    else if (boxPaint(pt) && ['side', 'topbot', 'back'].includes(pt.kind)) add('interior', area(pt), pt.mat);
    else if (boxPaint(pt) && ['shelf', 'divider'].includes(pt.kind)) add('interior', 2 * area(pt), pt.mat);
  });
  PAINT_PARTS.forEach(([k]) => { if (!po[k]) sq[k] = eb[k] = 0; });
  sq.total = PAINT_PARTS.reduce((a, [k]) => a + sq[k], 0);
  sq.eb = PAINT_PARTS.reduce((a, [k]) => a + eb[k], 0);
  return sq;
}
// 0.64.401 (Ayden 2026-12-14: "lets add a paint legend section to the product screen so like edgebanding i can define what
// needs to be finished and even set like widths of what side need to be finished"): a part can carry its own finish, set
// in the part editor's Paint tab like its banding (partEdits[part].paint, copied into pt.paint by applyPartEdits; a library
// product's edits come with every one placed): each face ('' not finished, 'all' the whole face, 'strip' only a strip f1w /
// f2w wide along its length) and each edge (L1, L2, W1, W2). Its sq ft replaces the product's paint rules for that part.
function paintLegendSq(pt) {
  const p = pt.paint || {}, L = +pt.L || 0, W = +pt.W || 0, T = +pt.T || 0.75;
  const face = k => p[k] === 'all' ? L * W : p[k] === 'strip' ? Math.min(Math.max(0, +p[k + 'w'] || 0), W) * L : 0;
  const edge = k => (p.edges || {})[k] ? (k[0] === 'L' ? L : W) * T : 0;
  return (face('f1') + face('f2') + EDGE_KEYS.reduce((a, k) => a + edge(k), 0)) * (pt.qty || 1) / 144;
}
const paintLegendGroup = pt => pt.kind === 'filler' || pt.kind === 'faceFrame' ? 'fillers' : pt.kind === 'toekick' ? 'toe' : ['shelf', 'divider', 'back'].includes(pt.kind) ? 'interior' : 'panels';
const CAT_FT = [['Base', 'Base cabinets'], ['Wall', 'Wall cabinets'], ['Tall', 'Tall and pantry']];
// 0.60.6 (Ayden 2026-11-20): installers also charge Specialty by the foot (hoods, slat walls, benches, floating shelves,
// mantels, anything classified Specialty). An installer with no Specialty price installs them as Base/Wall/Tall, as before.
const INST_FT = [...CAT_FT, ['Specialty', 'Specialty items']];
const SPEC_GROUPS = ['special', 'hood', 'shelf', 'mantel'];
// 0.63.81: a standing panel stays on the Specialty install line it was on, now that the end panels sit under Base/Wall/Tall.
const isSpecialty = c => { const l = c && c.libId && typeof libItem === 'function' && libItem(c.libId); return !!l && (c.made === 'panel' && !c.autoOf || mozPanelFiller(c) || typeof libGroup === 'function' && SPEC_GROUPS.includes(libGroup(l))); };
// 0.64.473 (Ayden 2026-12-16: "when i went to put this floating shelf up it needs to be part of the specialty category where
// special millwork goes like hoods and things and they aren't counted in the regular base wall or tall pricing and are their
// own pricing"): ONE test for what is Specialty in the price, used by every place that prices or counts by type (the cabinet
// charge, the Base/Wall/Tall per foot, per-cabinet charges, the Quote's room tables, the Job summary, Edit prices):
//   hoods (wood hoods and hood cabinets), floating and bracket shelves (Sheppard, mitre fold, drawn floating shelves),
//   mantels, and the shop-built specialty pieces (Specialty classification: pocket doors, slat walls, desks...), and any
//   product priced on its own that isn't a panel.
// Panels and fillers are never Specialty: they stay in the cabinet table under Panels (0.64.325 RULE).
// A specialty piece built from parts (a Sheppard shelf, a mantel) is charged its kind's Specialty rate (Edit prices ›
// Specialty) in place of its type's Base/Wall/Tall rate; a blank Specialty rate uses its type's, so nothing moves until a
// rate is typed. Installation is unchanged: an installer's Specialty price, else its type's (0.60.6).
const SPEC_KINDS = [['hood', 'Hoods'], ['shelf', 'Floating and bracket shelves'], ['mantel', 'Mantels'], ['other', 'Other specialty millwork']];
const SPEC_LIB = { hood: 'hood', shelf: 'shelf', mantel: 'mantel', special: 'other' };
/* 0.64.621 (Ayden 2026-12-19: "i was told the shelfs count as uppers is that true?", "they are specialty"): floating shelves
   and mantels are Specialty, not uppers. The price already said so (specKind); in the drawing they kept the Wall kind their
   library product is filed under, so settings meant for the uppers reached them (the Uppers color tile, Auto build molding,
   Pick all uppers, the "too close to the countertop" check). ONE test for the kind a cabinet counts as: 'Specialty' for
   these, else its Base / Wall / Tall. Where they hang and how they draw still follow c.cat. */
const cabKind = c => !c ? '' : ['shelf', 'mantel'].includes(specKind(c)) ? 'Specialty' : c.cat;
function specKind(c) {
  if (!c || c.autoOf || isPanelPiece(c) || isMozFiller(c) || mozPanelFiller(c)) return '';
  if (isHoodCab(c)) return 'hood';
  if (isShelfPiece(c)) return 'shelf';
  const l = c.libId && typeof libItem === 'function' && libItem(c.libId), g = l && typeof libGroup === 'function' ? libGroup(l) : '';
  return SPEC_LIB[g] || (/\bmantel\b/i.test(c.name || '') ? 'mantel' : '');
}
// The Specialty kind of a priced row: a piece priced on its own that isn't a panel is Specialty even when its library
// product isn't classified so.
const specOfRow = k => !k || k.panelPiece ? '' : specKind(k.c) || (k.own ? 'other' : '');
const specName = kind => (SPEC_KINDS.find(x => x[0] === kind) || [])[1] || 'Specialty';
// A Specialty kind's charge: each and per foot of width. Blank on the level = the piece's type (Base/Wall/Tall) rate.
function specRate(ps, kind, cat) {
  if (kind === 'hood') return hoodRate(ps);
  const s = ((ps.spec || {})[kind]) || {}, b = (ps.cab || {})[cat] || {}, v = (x, d) => priceTyped(x) && isFinite(+x) ? +x : +d || 0;
  return { base: v(s.base, b.base), perFt: v(s.perFt, b.perFt) };
}
const ftLen = v => (Math.round(v * 100) / 100).toLocaleString(undefined, { maximumFractionDigits: 2 });
const addSq = list => PAINT_PARTS.concat([['total'], ['eb']]).reduce((o, [k]) => (o[k] = list.reduce((a, x) => a + x[k], 0), o), {});
// Set values copied from Ayden's Mozaik pricing sheet (Detailed Pricing.mzkprice), turned from metric to feet:
// finishing $53.82/sq m = $5/sq ft, install $131.23/m = $40/ft (base, wall) and $328.08/m = $100/ft (tall).
const MZK = {
  groupMarkup: { doors: 15, materials: 10, hardware: 0 },
  install: { Base: 40, Wall: 40, Tall: 100 },
  paintRate: 5,
  extras: [{ name: 'Fuel and delivery', amount: 1.5, per: 'pct' }, { name: 'Marketing', amount: 0.5, per: 'pct' }, { name: 'Designer commission', amount: 1, per: 'pct' }],
  payments: [{ name: 'Due at design confirmation', pct: 60 }, { name: 'Due at delivery', pct: 30 }, { name: 'Due at job completion', pct: 10 }],
};
const GROUP_MARKUPS = [['doors', 'Doors and fronts'], ['materials', 'Materials'], ['hardware', 'Hardware']];
// Sheets made before the Mozaik values get the ones they are missing, once. Prices already set are kept.
function ensureMzk(ps) {
  if (ps.mzk) return false;
  if (!ps.groupMarkup) ps.groupMarkup = { ...MZK.groupMarkup };
  if (!ps.install) ps.install = { ...MZK.install };
  if (!ps.payments) ps.payments = MZK.payments.map(x => ({ ...x }));
  const po = paintOf(ps); if (!+po.rate) po.rate = MZK.paintRate;
  // Install is now by the foot and delivery is a percent, so an empty "Delivery and install" charge goes.
  ps.extras = (ps.extras || []).filter(x => !(x.name === 'Delivery and install' && !+x.amount));
  MZK.extras.forEach(x => { if (!ps.extras.some(y => String(y.name).toLowerCase() === x.name.toLowerCase())) ps.extras.push({ ...x }); });
  ps.mzk = 1; return true;
}
// Dollars of edge banding on one part: each banded edge's length at its roll's price per foot.
function bandCost(pt) {
  return EDGE_KEYS.reduce((a, k) => { const b = pt.band && pt.band[k] && edgeband(pt.band[k]); if (!b) return a;
    const per = (+(b.rollCost ?? EB_ROLL.cost) || 0) / (+(b.rollFt ?? EB_ROLL.ft) || 1); return a + (k[0] === 'L' ? pt.L : pt.W) / 12 * per; }, 0);
}
const gMark = (ps, g) => 1 + (+((ps.groupMarkup || {})[g]) || 0) / 100;
// 0.64.571 (Ayden 2026-12-18: "it kinda bugs me that the markup hits literally everything", "like install of handles, and
// just stuff that doesnt really need a markup, materials and doors and items i buy need it to cover shifts in pricing"):
// ONE rule for what the job's Markup % goes on. Every dollar of the quote is one of these kinds (a cabinet's amounts by
// cabMark, every room and job line by lineMark), and the Markup is taken only on the kinds switched on (Edit prices ›
// Markup and charges › Markup goes on; a job can switch one for itself). On to start: what the shop buys (doors, materials,
// hardware and bought parts, drawer boxes and inserts, molding) and job lines (0.64.583, Ayden 2026-12-18: "also markup on job lines?").
// Off to start: the shop's own work and charges (installation: "i kind of like the install one that was a good idea"). The percent
// charges (fuel, marketing, commission) never take it. A level saved before this (a locked job's copy too) has no markOn and
// keeps the markup on everything, so a locked price never moves.
const MARK_KINDS = [
  ['doors', 'Doors and fronts', 1, 'Every door and drawer front, bought or made, and end panels in a door style.'],
  ['materials', 'Materials', 1, 'Sheet goods and banding a cabinet is cut from, panel and filler stock, laminate, shelf material, ceiling beam material.'],
  ['hardware', 'Hardware and bought parts', 1, 'Hinges, slides, pulls, shelf brackets, foot rails, bought corbels, mantels and appliques.'],
  ['boxes', 'Drawer boxes and inserts', 1, 'Drawer boxes and inserts (roll-outs, lazy susans, trash pull-outs, dividers).'],
  ['molding', 'Molding', 1, 'Crown, base and C mold by the foot.'],
  ['cabinet', 'Cabinet charge', 0, 'Each cabinet\'s charge and per foot (the shop\'s labor), hoods, and a cabinet\'s own per foot, per sq ft or typed price.'],
  ['labor', 'Shop labor charges', 0, 'Pull and knob drilling, per drawer, per shelf, panel and filler charges, laminating bottoms, scribing, LED grooves, ceiling beam labor, charges by count.'],
  ['paint', 'Paint and finishing', 0, 'Paint and finishing by the sq ft, prefinished banding.'],
  ['own', 'Pieces priced on their own', 0, 'Floating shelf and finished shelf labor, products priced on their own and typed Price each.'],
  ['wtops', 'Wood tops we make', 0, 'Butcher block and reclaimed tops and legs: already priced at the wood\'s cost times their own markup.'],
  ['install', 'Installation', 0, 'Every installation line, per job charge and minimum.'],
  ['other', 'Job lines and other charges', 1, 'Job lines, the level\'s own lines, bid lines and the Specialty client discount.'],
];
const INST_SCHED0 = 5;
// 0.64.616 (Ayden 2026-12-19, Refuge ~331 cabinets: "with this job they are getting so many cabinets and im already charging
// for material i should be able to slightly lower the cost based on the amount of cabinets"; he picked the gentle steps): a
// volume step-down on the shop's own cabinet work only, never on materials, doors, hardware, bought items or tops. Each level
// has up to 3 steps (ps.volume fromN / pctN, Edit prices › Markup and charges › Volume discount; a job can put its own numbers
// on them, 0 % = none). The steps work like tax brackets: the cabinets from one step's count up to the next take its %, so
// one more cabinet never lowers the price. RULE (Ayden 2026-12-19: "do not give them a discount on specality or like the slat
// wall nothing like that literally just the cabinet cost"): it comes off each counted cabinet's Cabinet charge (k.box, the
// level's each + per foot) and nothing else: no per drawer, per shelf or drilling charges, upcharges, specialty pieces, panels,
// fillers, job lines or installation. Cabinets counted like the per-foot tiles (no specialty, fillers, panels or
// No count pieces), a repeat room's cabinets times its count, additions left out.
const VOL_TIERS0 = { from1: 51, pct1: 10, from2: 151, pct2: 15, from3: 301, pct3: 20 };
function volTiers(ps) {
  const v = ps && ps.volume; if (!v || typeof v !== 'object') return [];
  return [1, 2, 3].map(i => ({ from: Math.max(1, Math.round(+v['from' + i] || 0)), pct: Math.min(100, Math.max(0, +v['pct' + i] || 0)), i }))
    .filter(t => +v['from' + t.i] > 0 && t.pct > 0).sort((a, b) => a.from - b.from);
}
// The discount % over n cabinets: each step's % on the cabinets that fall in it, averaged over all n.
function volPct(tiers, n) {
  if (!(n > 0) || !tiers.length) return 0;
  const s = tiers.reduce((a, t, i) => { const hi = i + 1 < tiers.length ? tiers[i + 1].from - 1 : Infinity; return a + Math.max(0, Math.min(n, hi) - t.from + 1) * t.pct; }, 0);
  return s / n;
}
const volPctTxt = p => String(Math.round(p * 10) / 10);
const volCab = k => !k.spec && !k.c.noCount && !notCabinet(k);
const markDefaults = () => Object.fromEntries(MARK_KINDS.map(([k, , d]) => [k, d]));
// Is the Markup on this kind? No markOn on the level (saved before 0.64.571, or a locked job's copy) = on everything.
function markOn(ps, kind) {
  const o = ps && ps.markOn;
  if (!o || typeof o !== 'object') return true;
  if (ovTyped(o[kind])) return !!+o[kind];
  return !!((MARK_KINDS.find(x => x[0] === kind) || [])[2]);
}
const markAll = ps => !ps || !ps.markOn || typeof ps.markOn !== 'object';
// The kind of each amount of a priced cabinet; a mixed amount (end panels and fillers, a shelf priced on its own) carries
// its own split in k.mkf, worked out with the price and kept in proportion when the amount is typed over.
const MK_FIELD = [['box', 'cabinet'], ['doors', 'doors'], ['xb.pulls', 'labor'], ['xb.drawers', 'labor'], ['xb.shelves', 'labor'], ['xb.boxes', 'boxes'], ['xb.inserts', 'boxes'], ['xb.work', 'labor'],
  ['ends', 'materials'], ['hardware', 'hardware'], ['materials', 'materials'], ['paint', 'paint'], ['banding', 'paint'], ['custom', 'cabinet'], ['each', 'own']];
const mkAdd = (o, kind, v) => { if (v && isFinite(v)) o[kind] = (o[kind] || 0) + v; return o; };
function mkSpread(o, amt, split, def) {
  const t = split ? Object.values(split).reduce((a, x) => a + x, 0) : 0;
  if (split && Math.abs(t) > 1e-9) Object.entries(split).forEach(([kd, x]) => mkAdd(o, kd, amt * x / t)); else mkAdd(o, def, amt);
  return o;
}
// A priced cabinet row's dollars by kind, adding up to its total (its upcharge spread over the rest by amount).
function cabMark(k) {
  const o = {}, sp = k.mkf || {};
  MK_FIELD.forEach(([f, def]) => { if (f === 'each' && !k.own) return; const v = f.startsWith('xb.') ? +((k.xb || {})[f.slice(3)] || 0) : +(k[f] || 0); if (v) mkSpread(o, v, sp[f], def); });
  const up = +k.upcharge || 0, base = Object.values(o).reduce((a, x) => a + x, 0);
  if (up) { if (Math.abs(base) > 1e-9) Object.keys(o).forEach(kd => { o[kd] += up * o[kd] / base; }); else mkAdd(o, 'cabinet', up); }
  return o;
}
// A room or job line's dollars by kind: its own split (mko, kept in proportion when its price is typed) or its one kind.
function lineMark(l) {
  const o = {};
  return l.mko ? mkSpread(o, +l.amount || 0, l.mko, l.mk || 'other') : mkAdd(o, l.mk || 'other', +l.amount || 0);
}
// What the Markup is taken on: the marked kinds' dollars, of rows (cabinets) and lines.
function markBase(ps, ks, ls) {
  const o = {}; ks.forEach(k => Object.entries(cabMark(k)).forEach(([kd, v]) => mkAdd(o, kd, v))); ls.forEach(l => Object.entries(lineMark(l)).forEach(([kd, v]) => mkAdd(o, kd, v)));
  return { by: o, on: Object.entries(o).reduce((a, [kd, v]) => a + (markOn(ps, kd) ? v : 0), 0) };
}
// A starting sheet: rough shop numbers to edit, with doors, hardware and materials priced from this job's libraries.
// 0.64.11 (Ayden 2026-11-26: "the prices seem very high", "base blind corners should almost follow regular rules, like 70ft +
// panel + materials + hardware + doors", "just price it as the best you can for utah county"): the cabinet charge is labor by
// the foot with no flat charge per cabinet (the old $150 made a 9" base $240 before anything was on it), and the materials
// are charged by what the cabinet is cut from. Base $70/ft, Wall $60/ft, Tall $140/ft.
const CAB_RATES1126 = { Base: { base: 0, perFt: 70 }, Wall: { base: 0, perFt: 60 }, Tall: { base: 0, perFt: 140 } };
// 0.64.12 (Ayden 2026-11-26: "i still like the flat number per base plus per ft, that way even if its small the cost is always
// covered, and that would be $50 and $20 ft, and same for uppers but talls are like $100 $30ft"): a flat charge per cabinet
// plus a price per foot. Materials stay on, so the per-foot is labor; doors, panels, hardware and paint go on top as before.
// 0.64.14 (Ayden 2026-11-26: "lets change the cabinet cost to $65 plus $25 per ft, uppers will have $45 and $30 per ft, talls
// will have $115 $25 per ft").
const CAB_RATES = { Base: { base: 65, perFt: 25 }, Wall: { base: 45, perFt: 30 }, Tall: { base: 115, perFt: 25 } };
// 0.64.131 (Ayden 2026-12-01, "add all my hoods from mozaik ... make sure they work"): a wood range hood was priced as
// a Wall cabinet of its size plus its sheet goods (a 36" hood about $250). It has its own row now, from the shop's own
// hood prices on larkul.com (raw: 30" $983, 36" $1,083, 48" $1,283, which is $483 + $200 a foot). That row is the whole
// hood (labor and sheet goods); paint and a cabinet's own Price tab extras still go on top. Edit it on Edit prices › Cabinets.
const HOOD_RATE = { base: 483, perFt: 200 };
const hoodRate = ps => { if (!ps.cab.Hood) ps.cab.Hood = { ...HOOD_RATE }; return ps.cab.Hood; };
const isHoodCab = c => { const k = hoodKind(c); return k === 'moz' || k === 'cab'; };
const CAB_RATES_0412 = { Base: { base: 50, perFt: 20 }, Wall: { base: 50, perFt: 20 }, Tall: { base: 100, perFt: 30 } };
const CAB_RATES_OLD = { Base: { base: 150, perFt: 120 }, Wall: { base: 100, perFt: 90 }, Tall: { base: 250, perFt: 220 } };
// A sheet on the old starting rates or on 0.64.11's moves to these once; one whose rates were changed by hand stays.
// The base blind corner's own $70/ft row from 0.64.9 is taken off, so it follows the Base rates like any cabinet.
const sameCab = (a, b) => ['Base', 'Wall', 'Tall'].every(k => +((a || {})[k] || {}).base === b[k].base && +((a || {})[k] || {}).perFt === b[k].perFt);
function rates1126b(ps) {
  if (!ps || ps.rates1126c) return false;
  if (sameCab(ps.cab, CAB_RATES_OLD) || sameCab(ps.cab, CAB_RATES1126) || sameCab(ps.cab, CAB_RATES_0412)) {
    ps.cab = JSON.parse(JSON.stringify(CAB_RATES)); ps.materials = { waste: 15, ...(ps.materials || {}), on: true };
    if (ps.groupMarkup && +ps.groupMarkup.doors === 15) ps.groupMarkup.doors = 10;
  }
  const o = (ps.products || {})['b-blind'];
  if (o && !o.own && +o.base === 0 && +o.perFt === 70) { delete o.base; delete o.perFt; if (!Object.keys(o).length) delete ps.products['b-blind']; }
  ps.rates1126 = 1; ps.blind70 = 1; ps.rates1126b = 1; ps.rates1126c = 1; return true;
}
// 0.64.17 (Ayden 2026-11-26: insurance work for Servpro "needs to stay on the relatively cheaper side", "yes add it to pricing
// as an option to pick from"): three price levels, each a price sheet the job picks with the Price sheet box on Pricing.
// Insurance = the shop's first sheet (renamed from Standard), Retail = cabinet rates about 30% higher, High-end = Retail's
// rates plus 50% (a starting point; Ayden hasn't set them). Each is a full copy of the first sheet, so everything else
// (doors, hardware, paint, adders) starts the same and is edited on its own sheet. Added once; deleting one keeps it gone.
const LEVEL_RATES = {
  Retail: { Base: { base: 85, perFt: 33 }, Wall: { base: 60, perFt: 39 }, Tall: { base: 150, perFt: 33 } },
  'High-end': { Base: { base: 128, perFt: 50 }, Wall: { base: 90, perFt: 59 }, Tall: { base: 225, perFt: 50 } },
};
function priceLevels() {
  if (!PRICES.length || PRICES.some(p => p.levels1126)) return false;
  const ins = PRICES[0];
  if (/^standard( pricing)?$/i.test((ins.name || '').trim())) ins.name = 'Insurance';
  ins.levels1126 = 1;
  Object.entries(LEVEL_RATES).forEach(([name, cab]) => {
    if (PRICES.some(p => (p.name || '').trim().toLowerCase() === name.toLowerCase())) return;
    PRICES.push({ ...JSON.parse(JSON.stringify(ins)), id: uid('ps'), name, cab: JSON.parse(JSON.stringify(cab)), levels1126: 1 });
  });
  return true;
}
function defaultPriceSheet(name = 'Standard pricing') {
  // Hardware with its own price (Ayden's Mozaik prices) starts there; the rest get rough shop numbers.
  const own = n => { for (const h of (S ? S.hardware : [])) {
    if (h.prices && n.startsWith(h.name + ' ')) { const L = parseFloat(n.slice(h.name.length + 1)); if (h.prices[L] != null) return +h.prices[L]; }
    if (h.cost != null && n === h.name) return +h.cost;
    if (h.plateCost != null && n === h.name + ' mounting plate') return +h.plateCost;
  } return null; };
  const hwPrice = n => own(n) ?? (Object.values(POCKET_SYS).find(v => v.hw === n) || {}).cost ?? (/pocket door system/i.test(n) ? 300 : /lift-up door stay/i.test(n) ? 45 : /slide/i.test(n) ? 32 : /plate/i.test(n) ? 1.5 : /hinge/i.test(n) ? 5.5 : /pin/i.test(n) ? 0.15 : /pull|knob/i.test(n) ? 7 : /\bleg\b/i.test(n) ? 2 : /clip/i.test(n) ? 0.5 : 2);
  const hardware = {};
  if (S) allCabs().forEach(c => inRoomOf(c, () => Object.keys(buildParts(c).bom).forEach(k => { if (!(k in hardware)) hardware[k] = hwPrice(k); })));
  return {
    id: uid('ps'), name, markup: 0, tax: 0, mzk: 1, rates1126: 1, rates1126b: 1, rates1126c: 1, markOn: markDefaults(), instSched: INST_SCHED0, instSched1218: 1, volume: { ...VOL_TIERS0 }, vol1219: 1,
    // Set values from Ayden's Mozaik "Detailed Pricing" sheet.
    groupMarkup: { ...MZK.groupMarkup, doors: 10 }, payments: MZK.payments.map(x => ({ ...x })),
    cab: { ...JSON.parse(JSON.stringify(CAB_RATES)), Hood: { ...HOOD_RATE } },
    products: {},
    adders: { scribeWall: 50, perDrawer: 0, perShelf: 12, perFiller: 15, perPull: 3 },
    panelAdd: { Base: 10, Wall: 10, Tall: 35, Island: 10 },
    fillerAdd: { Base: 15, Wall: 15, Tall: TALL_FILLER0 }, filler1217: 1,
    doors: { on: true },
    materials: { on: true, waste: 15 },
    hardware: { on: true, items: hardware },
    tops: Object.fromEntries((S ? S.countertops : []).map(t => [t.id, 55])), molds: Object.fromEntries((S ? S.moldings : []).map(m => [m.id, 9])),
    extras: MZK.extras.map(x => ({ ...x })),
    paint: { rate: MZK.paintRate, bothSides: true, fronts: true, panels: true, fillers: true, toe: true, interior: true },
  };
}
// 0.64.181 (Ayden 2026-12-03: "give me the ability to lock job pricing so that job can never change"): a locked job is priced
// from the copy of its price level (with its own prices in) and of the installers taken when it was locked, never the shop's.
const priceLock = () => (S && S.job && S.job.priceLock && S.job.priceLock.ps) ? S.job.priceLock : null;
const priceSheet = () => { const L = priceLock(); return L ? L.ps : PRICES.find(p => p.id === S.job.priceSheet) || PRICES[0]; };
const instAll = () => { const L = priceLock(); return L && Array.isArray(L.inst) ? L.inst : INSTALLERS; };

/* ---------- Installers ---------- */
// 0.58.4 (Ayden 2026-11-18): installation is no longer on the price sheet. The shop keeps a list of installers, each with
// their own price per foot by cabinet type, and each job picks one (or No installer) on its Quote. The install prices the
// sheets had became the installer "Richard", the default, so every saved job prices exactly as before.
// A job with no pick uses the installer its sheet's install prices moved to (ps.instBy), then the default.
let INSTALLERS = [];
const blankInstaller = (name, rates = { Base: 0, Wall: 0, Tall: 0 }) => ({ id: uid('inst'), name, rates: { ...rates } });
// 0.58.18 (Ayden 2026-11-19, Saw Struck's sheet): an installer's price list, priced by what the job has. Each line is
// a price for one thing the program can count; a minimum per job tops the installation up to it. Charges it can't count
// (scribing, cuts of molding, caulking, per-quote work) stay in the installer's notes.
const INST_COUNTS = [
  ['base', 'Base cabinets', 'each'], ['wall', 'Wall cabinets up to 42 x 42', 'each'], ['wallBig', 'Wall cabinets over 42 x 42', 'each'],
  ['tall', 'Tall cabinets', 'each'], ['hood', 'Hoods', 'each'], ['filler', 'Fillers', 'each'], ['panel', 'Base and wall end panels', 'each'],
  ['panelTall', 'Tall end panels', 'each'], ['door', 'Doors (with hinges)', 'each'], ['drawer', 'Drawer fronts', 'each'],
  ['pull', 'Pulls and knobs', 'each'], ['shelf', 'Floating shelves', 'per 4 sq ft'], ['top8', 'Countertops', 'per 8 sq ft'], ['job', 'Per job', 'flat'],
  // 0.59.36: island panels (island ends, island backs) by the 48" piece, like Saw Struck's sheet.
  ['island', 'Island panels', 'per 48"'],
  // 0.58.20 (Ayden 2026-11-19: "guesstimate the caulking and everything else"): rough counts from the drawing, marked est. on the quote.
  ['moldCut', 'Molding cuts (estimate)', 'per cut'], ['caulk', 'Caulking runs (estimate)', 'per cut'], ['scribe', 'Filler and panel scribing (estimate)', 'per edge'],
  ['scribeTall', 'Tall end panel scribing (estimate)', 'per panel'], ['topScribe', 'Countertop scribing (estimate)', 'per 48" of edge'],
  ['islandScribe', 'Island panel scribing (estimate)', 'per 48"'],
];
// How the estimates are counted (shown on Edit prices): each is a guess from what is drawn, to be checked on the job.
const INST_EST = { moldCut: 'Each molding run: 2 cuts for the front piece and 2 for each return.', caulk: 'One per molding run (along the ceiling) and one per countertop run (along the wall).',
  scribe: 'One edge per filler and per base or wall end panel.', scribeTall: 'One per tall end panel.', topScribe: 'Each countertop run: its length along the wall in 48" pieces.',
  islandScribe: 'Each island panel, in 48" pieces (same as the island panel count).' };
const instCount = k => INST_COUNTS.find(x => x[0] === k);
// What one room has, counted for the installer's price list. cabs are the room's priced cabinets, own its own-price products.
// 0.59.36 (Ayden 2026-11-20, Saw Struck's sheet checked line by line): shelves (floating, Sheppard bracket, mantels) and
// Mozaik filler products are no longer counted as cabinet boxes; panels that are products (Island End Panel, applied
// doors) or drawn as shapes (island back) are counted; shelves go by 4 sq ft pieces; false fronts are drawer fronts.
// wide false (0.64.156, items marked as additions in a room): only the cabinets and products given are counted, not the room's
// drawn panels, tops and molding, which stay with the room's bid.
function instCounts(cabs, own, wide = true) {
  const n = Object.fromEntries(INST_COUNTS.map(([k]) => [k, 0]));
  const grp = c => { const l = c.libId && typeof libItem === 'function' && libItem(c.libId); return l && typeof libGroup === 'function' ? libGroup(l) : ''; };
  const pieces = (len, per) => Math.max(1, Math.ceil(len / per - 1e-9));
  const shelfN = c => pieces((c.w * c.d) / 144, 4);
  const isIsland = (name, wl) => /island/i.test(name || '') || !!(wl && (wl.island || wl.hidden));
  const wallOf = id => (id && typeof wall === 'function' ? wall(id) : null);
  const panelOne = (name, wl, h, len) => { if (isIsland(name, wl)) n.island += pieces(len, 48); else n[h > 48 ? 'panelTall' : 'panel']++; };
  cabs.filter(k => !k.c.noCount).forEach(({ c }) => {
    const g = grp(c);
    if (hoodKind(c)) n.hood++;
    else if (g === 'shelf' || g === 'mantel') n.shelf += shelfN(c);
    else if (g === 'filler') n.filler++;
    else if (c.cat === 'Tall') n.tall++; else if (c.cat === 'Wall') n[c.w > 42 || c.h > 42 ? 'wallBig' : 'wall']++; else n.base++;
  });
  cabs.forEach(({ c }) => {
    n.filler += (typeof fillersMade === 'function' ? fillersMade(c).length : 0);
    const b = buildParts(c); panelPartsOf(b, c).forEach(pt => { n[c.cat === 'Tall' ? 'panelTall' : 'panel'] += pt.qty || 1; });
    computeFronts(c).forEach(f => { if (f.type === 'door') n.door++; else if (f.type === 'drawer' || f.type === 'false') n.drawer++; n.pull += pullSpots(pullPlacement(c, f)).length; });
  });
  own.forEach(k => { const c = k.c;
    if (isMozFiller(c)) { if (!c.noCount) n.filler++; return; }
    if (c.made === 'panel' && c.autoOf) return;
    if (c.made === 'panel') { panelOne(c.name, wallOf(c.wall), c.h, typeof panelFaceW === 'function' ? panelFaceW(c) : c.d); return; }
    if (mozPanelFiller(c)) { panelOne(c.name, wallOf(c.wall), c.h, c.d); return; }
    const l = c.libId && typeof libItem === 'function' && libItem(c.libId);
    if (/floating|shelf|mantel/i.test(c.name || '') || (l && ['shelf', 'mantel'].includes(libGroup(l)))) n.shelf += shelfN(c);
  });
  // Panels drawn as shapes (an island back, Mozaik end panels): by their size, island ones by the 48" piece.
  if (!wide) { n.scribe = n.filler + n.panel; n.scribeTall = n.panelTall; n.islandScribe = n.island; return n; }
  (S.shapes || []).forEach(s => { if ((s.plane && s.plane !== 'upright') || topTryLeg(s)) return; const b = shapeBox(s.pts || []); panelOne(s.name, wallOf(s.wall), b.h, b.w); });
  const tops = countertopRuns().filter(topPriced), molds = moldingRuns();
  n.top8 = tops.reduce((a, t) => a + Math.ceil((t.area ?? t.len * t.depth) / 144 / 8 - 1e-9), 0);
  n.moldCut = molds.reduce((a, m) => a + (m.cuts != null ? m.cuts : 2 + 2 * ((m.retS ? 1 : 0) + (m.retE ? 1 : 0))), 0); // 0.64.481: a wrapped post counts its own
  n.caulk = molds.length + tops.length;
  n.scribe = n.filler + n.panel; n.scribeTall = n.panelTall; n.islandScribe = n.island;
  n.topScribe = tops.reduce((a, t) => a + Math.ceil(t.len / 48 - 1e-9), 0);
  return n;
}
// Installers read from a pricing guide by Ask Claude: only the known fields are kept, as numbers.
function instAddItems(list) {
  const nums = o => Object.fromEntries(INST_FT.map(([k]) => [k, Math.max(0, +((o || {})[k]) || 0)]));
  const added = list.map(x => { const i = blankInstaller(String(x.name || 'New installer').trim() || 'New installer', nums(x.rates));
    const items = (Array.isArray(x.items) ? x.items : []).filter(it => it && instCount(it.per) && +it.amount > 0)
      .map(it => ({ per: it.per, amount: +it.amount, ...(it.name ? { name: String(it.name).trim() } : {}) }));
    if (items.length) i.items = items; if (+x.min > 0) i.min = +x.min;
    if (x.notes) i.notes = String(x.notes).trim(); return i; });
  INSTALLERS.push(...added); savePrices(); if (typeof renderPricing === 'function') renderPricing(); return added.length;
}
const SAW_EST = [['moldCut', 25, 'Moldings, per cut'], ['caulk', 5, 'Caulking, per cut'], ['scribe', 15, 'Scribing fillers and panels, per edge'],
  ['scribeTall', 25, 'Scribing tall end panels'], ['topScribe', 25, 'Scribing counter tops, per edge']];
// 0.59.36: the island panel lines from his sheet, which the first import left in the notes.
const SAW_ISLAND = [['island', 25, 'Island panels (48" increments)'], ['islandScribe', 25, 'Scribing island panels (48" increments)']];
// Saw Struck (Curtis Perrin), from the pricing sheet Ayden sent 2026-11-19. Added once; after that it is the shop's to change.
const SAW_STRUCK = { name: 'Saw Struck (Curtis Perrin)', rates: { Base: 0, Wall: 0, Tall: 0 }, min: 250,
  items: [['base', 50, 'Bases, per box with toe skin'], ['wall', 50, 'Uppers, per box up to 42 x 42'], ['wallBig', 75, 'Large uppers, per box'], ['hood', 75, 'Hoods, per box'],
    ['tall', 75, 'Tall cabinets, per box'], ['filler', 10, 'Fillers'], ['panel', 10, 'Base and wall panels'], ['panelTall', 25, 'Tall end panels'],
    ['door', 4, 'Door and hinge install'], ['drawer', 8, 'Drawer front install'], ['pull', 5, 'Handles/knobs (standard)'], ['shelf', 50, 'Floating shelves, per 0-4 sq ft'], ['top8', 25, 'Counter tops, per 0-8 sq ft'], ...SAW_ISLAND, ...SAW_EST]
    .map(([per, amount, name]) => ({ per, amount, name })),
  notes: `Estimated from the drawing (check on the job): molding cuts $25, caulking $5 per cut, scribing fillers and panels $15 per edge, tall end panels $25, countertops $25 per edge (48").
Not priced, add by hand when the job has them: island build/bracing per quote; valance $25 per item (48") plus $25 scribing; scribe molding $10 per piece; columns $25 per column (48") plus $25 per edge scribing; cupped or specialty pulls per quote.
Tall cabinets are not on the sheet: priced at $75 like large uppers. Check with Curtis.
Phone (801) 319-8839, sawstruckcarpentry@gmail.com.` };
function ensureSawStruck() {
  const had = INSTALLERS.find(i => i.seedSaw);
  if (had) {
    let ch = false; had.items = had.items || [];
    const addAll = list => list.forEach(([per, amount, name]) => { if (!had.items.some(it => it.per === per)) had.items.push({ per, amount, name }); });
    // 0.58.20: Saw Struck's scribing, molding cuts and caulking go on his price list as estimates, once.
    if (!had.sawEst) { addAll(SAW_EST); had.sawEst = 1; ch = true; }
    // 0.59.36: island panels and their scribing go on the list, shelves say per 0-4 sq ft, and the notes lose the island line.
    if (!had.sawFix36) {
      addAll(SAW_ISLAND);
      had.items.forEach(it => { if (it.per === 'shelf' && it.name === 'Floating shelves (0-4 sq ft)') it.name = 'Floating shelves, per 0-4 sq ft'; });
      if (had.notes) had.notes = had.notes.replace(' island panels $25 per panel (48" increments) plus $25 scribing;', '');
      had.sawFix36 = 1; ch = true;
    }
    return ch;
  }
  const i = blankInstaller(SAW_STRUCK.name, SAW_STRUCK.rates); Object.assign(i, { items: SAW_STRUCK.items.map(x => ({ ...x })), min: SAW_STRUCK.min, notes: SAW_STRUCK.notes, seedSaw: 1, sawEst: 1, sawFix36: 1 });
  INSTALLERS.push(i); return true;
}
const sameRates = (a, b) => CAT_FT.every(([k]) => (+(a || {})[k] || 0) === (+(b || {})[k] || 0));
const defInstaller = () => instAll().find(i => i.def) || instAll()[0] || null;
function jobInstaller(ps, job = S.job) {
  if (job.noInstall || job.installer === 'none') return null;
  return instAll().find(i => i.id === job.installer) || instAll().find(i => i.id === (ps && ps.instBy)) || defInstaller();
}
// 0.59.14 (Ayden 2026-11-19: "choose installers per room or % of job"): a room can have its own installer (Quote, room header),
// '' = the job's, 'none' = no installer in that room. Rooms with no pick price exactly as before.
function roomInstaller(ps, r) {
  const v = r && r.installer; if (!v) return jobInstaller(ps);
  return v === 'none' ? null : instAll().find(i => i.id === v) || jobInstaller(ps);
}
const anyInstaller = ps => S.rooms.some(r => roomInstaller(ps, r));
// Moves a sheet's old install prices to an installer with the same prices, or a new one, and takes them off the sheet.
function takeInstall(ps) {
  if (!ps.install) return false;
  let ins = INSTALLERS.find(i => sameRates(i.rates, ps.install));
  if (!ins) { ins = blankInstaller(INSTALLERS.length ? `Richard (${ps.name})` : 'Richard', ps.install); if (!INSTALLERS.length) ins.def = true; INSTALLERS.push(ins); }
  ps.instBy = ins.id; delete ps.install; return true;
}
// 0.59.4 (Ayden 2026-11-19): hardware lines saved under an old name (see hwKeyNow in core.js) go into the line with the
// name it has now. Where both were there the current line's price stands (in the shop's sheets both had the same price).
function mergeHwKeys(ps) {
  const it = ps && ps.hardware && ps.hardware.items; if (!it || typeof hwKeyNow !== 'function') return false;
  let moved = false;
  Object.keys(it).forEach(k => { const n = hwKeyNow(k); if (n === k) return; if (!(n in it)) it[n] = it[k]; delete it[k]; moved = true; });
  return moved;
}
// Ayden's real hardware costs (2026-11-19), set once on each sheet: Blum hinge $3.50 and plate $1 each, 563H guides
// 15" $25, 18" $23, 21" $22 a pair, T51.1901 locks $5 a pair, pulls and knobs $5 each plus $3 each to drill and put on.
function hwCosts1119(ps) {
  if (!ps || !ps.hardware || ps.hwCost1119) return false;
  const it = ps.hardware.items || (ps.hardware.items = {}), T = TANDEM_563H, H = CLIPTOP_MOZAIK.name;
  it[H] = 3.5; it[H + ' mounting plate'] = 1; if (H + ' face frame mounting plate' in it) it[H + ' face frame mounting plate'] = 1;
  [[15, 25], [18, 23], [21, 22]].forEach(([L, v]) => { it[slideBomName(T, L)] = v; });
  it[T.bomExtra] = 5;
  (S ? S.hardware : []).filter(h => h.kind === 'pull').forEach(h => { it[h.name] = 5; });
  if (ps.adders && ps.adders.perPull === undefined) ps.adders.perPull = 3;
  ps.hwCost1119 = 1; return true;
}
// 0.64.172 (Ayden 2026-12-02): HR MAX 303FU side mounts are his only side mount, $7.04 a pair (the 20"; every length
// starts there until he gives the rest). Each length gets its line once per sheet, so any drawer depth is priced.
function hrmaxCost(ps) {
  if (!ps || !ps.hardware || ps.hrmax1202 || typeof HRMAX_303FU === 'undefined') return false;
  const it = ps.hardware.items || (ps.hardware.items = {});
  HRMAX_303FU.lengths.forEach(L => { it[slideBomName(HRMAX_303FU, L)] = HRMAX_303FU.prices[L]; });
  ps.hrmax1202 = 1; return true;
}
// 0.64.202: the Blum 563H 9" gets its line once per sheet at the 12"'s price (Ayden hasn't given it yet).
function blum9Cost(ps) {
  if (!ps || !ps.hardware || ps.blum9 || typeof TANDEM_563H === 'undefined') return false;
  const it = ps.hardware.items || (ps.hardware.items = {}), k9 = slideBomName(TANDEM_563H, 9), k12 = slideBomName(TANDEM_563H, 12);
  if (it[k9] == null) it[k9] = it[k12] != null ? it[k12] : TANDEM_563H.prices[9];
  ps.blum9 = 1; return true;
}
// 0.64.385 (Ayden 2026-12-14, Covered Bridge's 12" 563H at $0: "shouldve been priced with the other wurth slides, its like
// $25 a pair"): the 12" gets its line once per sheet ($25).
function blum12Cost(ps) {
  if (!ps || !ps.hardware || ps.blum12 || typeof TANDEM_563H === 'undefined') return false;
  const it = ps.hardware.items || (ps.hardware.items = {}), k12 = slideBomName(TANDEM_563H, 12);
  if (!(+it[k12] > 0)) it[k12] = 25;
  ps.blum12 = 1; return true;
}
// 0.64.385: the root of that $0. Sheet lines were seeded one slide length at a time, so a length the shop never priced (the
// 12" 563H) cost nothing. A hardware line the sheet has no price for now costs what the hardware library says: a slide's
// price for that length, a pull's or other piece's own cost. A price on the sheet (Edit prices) always wins.
function hwLibCost(k) {
  for (const h of (typeof S !== 'undefined' && S.hardware) || []) {
    if (h.kind === 'joint') continue; // screws and dowels are in the box price, not hardware lines
    if (h.name === k && +h.cost > 0) return +h.cost;
    if (h.kind === 'slide' && h.prices && Array.isArray(h.lengths)) { const L = h.lengths.find(n => slideBomName(h, n) === k); if (L != null && +h.prices[L] > 0) return +h.prices[L]; }
    // 0.64.473: a piece priced by size (the Sheppard bracket): "<name> 34\"" at that size's price.
    // 0.64.493: ", 4\" rods" on the line picks that rod's price list (h.rodPrices[rod]), else h.prices.
    if (h.kind !== 'slide' && h.prices && Array.isArray(h.sizes) && k.startsWith(h.name + ' ')) { const L = parseFloat(k.slice(h.name.length + 1)), rod = (k.match(/, ([\d.]+)" rods$/) || [])[1], P = (rod && h.rodPrices && h.rodPrices[rod]) || h.prices; if (+P[L] > 0) return +P[L]; }
    if (h.kind === 'rod' && +h.perFt > 0) { const L = rodBomLen(h, k); if (L) return Math.round(+h.perFt * L / 12 * 100) / 100; }   // 0.64.395: a closet rod by the foot
    // 0.64.718 (pricing check: lines no library item named came to $0): a hinge's plate lines (its plateCost; face frame plates
    // the Blum center-mount plate unless the hinge has its own ffPlateCost), a slide's locking devices (extraCost), and a
    // pair of a piece sold one at a time ("<name> (pair)", the closet rod flanges) at twice its cost.
    if (h.kind === 'hinge' && k === h.name + ' mounting plate' && +h.plateCost > 0) return +h.plateCost;
    if (h.kind === 'hinge' && k === h.name + ' face frame mounting plate') { const fp = (S.hardware || []).find(x => x.id === 'hw-blum-ffplate'), v = +h.ffPlateCost > 0 ? +h.ffPlateCost : fp ? +fp.cost : 0; if (v > 0) return v; }
    if (h.kind === 'slide' && h.bomExtra === k && +h.extraCost > 0) return +h.extraCost;
    if (k === h.name + ' (pair)' && +h.cost > 0) return Math.round(+h.cost * 2 * 100) / 100;
  }
  return 0;
}
// 0.64.492 (Covered Bridge price check: owner's Rejuvenation pulls listed as "Hardware with no cost", owner's foot rail priced
// $456): hardware the owner supplies (h.ownerFurnished, "Owner supplies it" in Libraries › Hardware) costs the job nothing,
// whatever the price sheet says; it is still drilled and installed. hwOwned(name) is the one test (sized/lengths names too).
const hwOwned = k => ((typeof S !== 'undefined' && S.hardware) || []).some(h => h.ownerFurnished && (h.name === k || ((h.sizes || h.lengths) && String(k).startsWith(h.name + ' '))));
const hwItemCost = (ps, k) => { if (hwOwned(k)) return 0; const v = ((ps && ps.hardware && ps.hardware.items) || {})[k]; return priceTyped(v) && isFinite(+v) ? +v : hwLibCost(k); };
// 0.59.6 (Ayden 2026-11-19): every cabinet leg line is $2 each (he pays $1.60), once per sheet.
function legCost2(ps) {
  if (!ps || !ps.hardware || ps.legCost2) return false;
  const it = ps.hardware.items || (ps.hardware.items = {});
  (S ? S.hardware : []).filter(h => h.kind === 'leg').forEach(h => { it[h.name] = 2; });
  Object.keys(it).forEach(k => { if (/\bleg\b/i.test(k)) it[k] = 2; });
  ps.legCost2 = 1; return true;
}
// 0.64.495 (CB priced at the old $75 on Ayden's PC): the floating shelf rates move on the saved levels as soon as they load
// (loadPrices), not on the first cabinet priced, so a job-only copy of a level (jobSheet) is never made from the old rates.
function fshelfMigrate() {
  let ch = false;
  PRICES.forEach(x => {
    if (!x.fshelf || x.fshelf.rail == null) { x.fshelf = { ...FSHELF0, ...(x.fshelf || {}) }; ch = true; }
    // 0.64.492: levels still on the old placeholder rates (75 wood / 65 laminate) move to Ayden's; typed rates stay. Once.
    if (!x.fshelf1216) { x.fshelf1216 = 1; if (+x.fshelf.rate === 75) x.fshelf.rate = FSHELF0.rate; if (+x.fshelf.lam === 65) x.fshelf.lam = FSHELF0.lam; ch = true; }
    // 0.64.495: levels on 0.64.492's 40 / 45 move to 35 / 40 once; typed rates stay.
    if (!x.fshelf1216b) { x.fshelf1216b = 1; if (+x.fshelf.rate === 40) x.fshelf.rate = FSHELF0.rate; if (+x.fshelf.lam === 45) x.fshelf.lam = FSHELF0.lam; ch = true; }
  });
  if (ch) savePrices();
  return ch;
}
// 0.64.507: each level's Base/Wall/Tall filler charges start from its one Filler charge, once. The 0.64.401 move of the
// Filler and panel charges (pxMigrate1214) runs here first: it ran only from ensureLibPrices, in the middle of the first
// cabinet priced, so fillers priced before it (a Mozaik filler returns before ensureLibPrices) and the first quote's
// sheet clone still used the old $35 Filler charge.
function fillerMigrate() {
  let ch = false;
  PRICES.forEach(x => {
    if (x && x.adders && !x.px1214) { pxMigrate1214(x); ch = true; }
    if (x && !x.filler1217) { const f = +((x.adders || {}).perFiller) || 0, o = x.fillerAdd || (x.fillerAdd = {}); FILLER_CATS.forEach(([k]) => { if (!priceTyped(o[k])) o[k] = k === 'Tall' ? TALL_FILLER0 : f; }); x.filler1217 = 1; ch = true; }
  });
  if (ch) savePrices();
  return ch;
}
async function loadPrices() {
  try { PRICES = inHub() ? ((await Hub.storage.get('priceSheets')) || []) : JSON.parse(localStorage.getItem(KEY + '.prices') || '[]'); } catch (_) { PRICES = []; }
  if (PRICES.value) PRICES = PRICES.value;
  if (!Array.isArray(PRICES)) PRICES = [];
  try { INSTALLERS = inHub() ? ((await Hub.storage.get('installers')) || []) : JSON.parse(localStorage.getItem(KEY + '.installers') || '[]'); } catch (_) { INSTALLERS = []; }
  if (INSTALLERS && INSTALLERS.value) INSTALLERS = INSTALLERS.value;
  if (!Array.isArray(INSTALLERS)) INSTALLERS = [];
  let changed = false;
  if (!PRICES.length) { PRICES.push(defaultPriceSheet()); changed = true; }
  else if (PRICES.map(ensureMzk).some(Boolean)) changed = true;
  if (PRICES.map(takeInstall).some(Boolean)) changed = true;
  if (PRICES.map(mergeHwKeys).some(Boolean)) changed = true;
  if (PRICES.map(hrmaxCost).some(Boolean)) changed = true;
  if (PRICES.map(blum9Cost).some(Boolean)) changed = true;
  if (PRICES.map(blum12Cost).some(Boolean)) changed = true;
  if (PRICES.map(rates1126b).some(Boolean)) changed = true;
  if (priceLevels()) changed = true;
  // 0.64.571: what the Markup goes on, once per level: the bought kinds on, the shop's own work off (MARK_KINDS).
  PRICES.forEach(x => { if (x && !x.markOn) { x.markOn = markDefaults(); changed = true; } });
  // 0.64.583: Install scheduling % (Ayden: "like 5%"), once per level; a level's own number stays.
  PRICES.forEach(x => { if (x && !x.instSched1218) { if (!priceTyped(x.instSched)) x.instSched = INST_SCHED0; x.instSched1218 = 1; changed = true; } });
  // 0.64.616: the volume discount steps (Ayden picked the gentle ones), once per level; a level's own numbers stay.
  PRICES.forEach(x => { if (x && !x.vol1219) { if (!x.volume || typeof x.volume !== 'object') x.volume = { ...VOL_TIERS0 }; x.vol1219 = 1; changed = true; } });
  fshelfMigrate();
  fillerMigrate();
  if (!INSTALLERS.length) { const r = blankInstaller('Richard', MZK.install); r.def = true; INSTALLERS.push(r); changed = true; }
  if (ensureSawStruck()) changed = true;
  // 0.60.6 (Ayden 2026-11-20): Richard installs specialty items at $50 per foot. Set once; after that it is the shop's to change.
  INSTALLERS.filter(i => /^Richard\b/.test(i.name || '') && !i.specFt).forEach(i => { i.rates = i.rates || {}; if (!(+i.rates.Specialty > 0)) i.rates.Specialty = 50; i.specFt = 1; changed = true; });
  // 0.64.16 (Ayden 2026-11-26: "raise richards install cost per ft by $15 in every category", then "reduce them all by $5"):
  // Base, Wall, Tall and Specialty each go up $10 a foot from what they are, once.
  INSTALLERS.filter(i => /^Richard\b/.test(i.name || '') && !i.up10).forEach(i => { i.rates = i.rates || {}; INST_FT.forEach(([k]) => { i.rates[k] = (+i.rates[k] || 0) + 10; }); i.up10 = 1; changed = true; });
  if (changed) savePrices();
}
let priceTimer = null;
function savePrices() {
  if (typeof DATA_STAMP !== 'undefined') DATA_STAMP++;
  clearTimeout(priceTimer);
  priceTimer = setTimeout(() => {
    try { localStorage.setItem(KEY + '.prices', JSON.stringify(PRICES)); localStorage.setItem(KEY + '.installers', JSON.stringify(INSTALLERS)); } catch (_) {}
    if (inHub()) { Hub.storage.set('priceSheets', PRICES).catch(() => flash('Could not save the price sheets.')); Hub.storage.set('installers', INSTALLERS).catch(() => flash('Could not save the installers.')); }
  }, 300);
}

/* ---------- Pricing the drawn job ---------- */
// Price of one cabinet, split into lines so the quote can show where it comes from.
// A product priced on its own (a floating shelf, a mantel): its row on the sheet's Products card is its whole price.
// It isn't a cabinet: no doors, materials, hardware or paint, no installation, and it's left out of the cabinet counts.
// Desks, slat walls and the other shop-built pieces (madeprod.js) are priced on their own from the start.
// 0.64.64 (Ayden 2026-11-30: ticked "Price every Pocket Doors on its own", then unticked it, and the pocket doors became a
// $260 Tall cabinet): unticking leaves an empty row on the sheet ({ own: false }). A shop piece goes back to its own price
// unless that row has a base or per-foot number typed in.
const priceTyped = v => v !== '' && v != null;
const LED_FT0 = 20; // 0.64.542: LED groove + aluminum channel, $ a foot, when the price level has none typed
// 0.64.595: lift-up lids (a bench seat on a piano hinge, build.js r.lid), when the price level has none typed: the hinge
// by the foot (a 1 1/2" steel piano hinge cut to the lid) and each lid's pair of soft-close lid stays plus fitting it.
const PIANO_FT0 = 5, LID_EACH0 = 40;
function liftLidLines(ps) {
  const lids = countertopRuns().filter(t => t.on !== false && t.lid); if (!lids.length) return [];
  const ad = ps.adders || {}, ft = priceTyped(ad.pianoFt) ? +ad.pianoFt || 0 : PIANO_FT0, each = priceTyped(ad.lidEach) ? +ad.lidEach || 0 : LID_EACH0;
  const len = lids.reduce((a, t) => a + t.len, 0) / 12, amt = len * ft + lids.length * each;
  return amt ? [{ name: `Lift-up lids on piano hinges (${lids.length} lid${lids.length > 1 ? 's' : ''}: ${ftLen(len)} ft of piano hinge × ${money(ft)} + ${lids.length} × ${money(each)} lid stays and fitting)`, amount: amt, mk: 'hardware' }] : [];
}
// 0.64.345 (Ayden 2026-12-11, Argil Laundry "Molding (TCR 507 crown, 5\" flat)" at $0.00): a molding with no price on the
// sheet (one the Mozaik import or a hand edit added to the job) was priced at $0 a foot. It takes the sheet's price for the
// job's molding of the same shape (crown, cove, flat, base...; light rail and base only from their own kind) until a price
// is typed for it in Edit prices.
function moldRate(ps, m) {
  const o = (ps && ps.molds) || {}; if (!m) return 0;
  if (priceTyped(o[m.id])) return +o[m.id] || 0;
  // 0.64.570: a White River molding a Trim style added carries its own price a foot (90% of White River's list, trimstyle.js).
  if (+m.ppf > 0) return +m.ppf;
  const like = q => q.id !== m.id && q.profile === m.profile && !!q.base === !!m.base && !!q.bottom === !!m.bottom && priceTyped(o[q.id]) && +o[q.id] > 0;
  const hit = S.moldings.find(q => like(q) && !!q.fill === !!m.fill) || S.moldings.find(like);
  return hit ? +o[hit.id] || 0 : 0;
}
const ownRule = (c, ps) => { const o = (ps.products || {})[c.libId]; if (o && o.own) return o; if (o && (priceTyped(o.base) || priceTyped(o.perFt))) return null;
  if (c.made && typeof madePrice === 'function') return madePrice(c, ps);
  return mozPanelFiller(c) ? { own: true, base: Math.round(slabPanelPrice(c, ps, panelMatOfFiller(c)) * 1000) / 1000, perFt: 0 } : null; };
// What kind of end panel a hand-placed panel is, by its size: Tall from 60" up, Wall when it starts 30" or more off the
// floor, else Base. Its price sheet charge (End panels) and its install count go by it.
const panelCatOf = c => (+c.h || 0) >= 60 ? 'Tall' : (+c.elev || 0) >= 30 ? 'Wall' : onIsland(c) ? 'Island' : 'Base';
// A flat slab end panel placed by hand: its face (the two biggest of its sizes, whichever way it lies) in its material by
// the sq ft, on the sheet that face is cut from (a 100" panel from a 4 x 10, sheetFor), plus the sheet's charge for an end
// panel of its kind (panelAdd). The Tall/Base/Wall End Panel products and Mozaik fillers drawn as panels are priced by it.
// 0.64.401 RULE (Ayden 2026-12-14: "for fillers lets do material + $15 and paint. Panels lets material, plus $10, paint"):
// a panel priced on its own (an end panel placed by hand, a Mozaik filler drawn as a panel, a panel drawn as a shape) is
// finished on the face that shows, the same as a cabinet's applied end panel (paintCab 'panels'): that face in sq ft at the
// sheet's paint rate, or at the edgebanding rate when its material is prefinished; nothing when the sheet doesn't paint panels.
function panelFinish(ps, m, sqIn) {
  // A panel of solid wood or a top material (a butcher block drawn as a panel shape) is finished as that, not painted.
  const po = paintOf(ps), a = Math.max(0, +sqIn || 0) / 144, pre = !!(m && prefin(m.id)), on = !!po.panels && !(m && (m.kind || 'sheet') !== 'sheet');
  const sq = on && !pre ? a : 0, eb = on && pre ? a : 0;
  return { sq, eb, paint: sq * (+po.rate || 0), banding: eb * (+po.ebRate || 0) };
}
// 0.64.401 (Ayden 2026-12-14: "we need a way to classify if something is one sided or two sided to reduce paint cost"):
// how many faces of a panel or filler are painted. Picked on the piece (c.paintSides / s.paintSides: 1 one side, 2 both
// sides, blank automatic). Automatic: a panel standing out from its wall (an end panel, thinner along the wall than it is
// deep) shows both faces only when nothing stands within 1" on either side of it (no cabinet, wall or appliance); one
// against a cabinet or lying flat on its wall (a back panel) shows one. A filler always sits against something: one side.
const PAINT_SIDE_GAP = 1;
function paintSidesAuto(c) {
  if (!c || !c.wall || !c.made || !(+c.w < +c.d) || typeof nearestAt !== 'function') return 1;
  const run = () => { const free = dir => { const n = nearestAt(c, dir); return !n || n.gap > PAINT_SIDE_GAP; }; return free(-1) && free(1) ? 2 : 1; };
  return typeof inRoomOf === 'function' ? inRoomOf(c, run) : run();
}
const paintSides = c => +((c || {}).paintSides) === 2 ? 2 : +((c || {}).paintSides) === 1 ? 1 : paintSidesAuto(c);
// The face that shows on a panel priced on its own, and its material: a slab's two biggest sizes; a panel in a framed door
// style its door face (made the shop's way; one bought finished from Bywater/Lewis is not painted, like a bought door).
function ownPanelFace(c) {
  if (!c || c.autoOf) return null;
  // A paint legend on the panel's part (Paint tab of the part editor) says what is finished.
  if ((mozPanelFiller(c) || c.made === 'panel') && Object.values(c.partEdits || {}).some(e => e && e.paint)) {
    const b = buildParts(c), own = b.parts.filter(pt => pt.cabId == null || pt.cabId === c.id), big = own.slice().sort((p, q) => q.L * q.W - p.L * p.W)[0];
    return { m: big ? mat(big.mat) : null, sqIn: own.reduce((a, pt) => a + (pt.paint ? paintLegendSq(pt) : 0), 0) * 144 };
  }
  // 0.64.594: an end wall is painted on both faces and both edges (a face bought finished is not).
  if (typeof panelWallOf === 'function' && panelWallOf(c)) return panelWallPaintSq(c);
  const fd = [c.w, c.h, c.d].map(v => +v || 0).sort((a, b) => b - a), n = paintSides(c), slab = m => ({ m, sqIn: fd[0] * fd[1] * n });
  if (mozPanelFiller(c)) return slab(panelMatOfFiller(c));
  if (c.made !== 'panel') return null;
  const m = mat(finishMat(c)) || mat(cabMatTOf(c).carcass), pds = typeof panelDoor === 'function' && panelDoor(c);
  if (pds && pds.type !== 'slab') { if (typeof panelBuys === 'function' && panelBuys(pds, (mat(finishMat(c)) || {}).id)) return null; const fw = typeof panelFaceW === 'function' ? panelFaceW(c) : fd[1]; return { m, sqIn: c.h * fw * n }; }
  return slab(m);
}
function slabPanelPrice(c, ps, m) {
  const fd = [c.w, c.h, c.d].map(v => +v || 0).sort((a, b) => b - a), face = fd[0] * fd[1];
  return (m ? face * matSqIn(m, ps, fd[0], fd[1]) : 0) + panelAdd(ps, panelCatOf(c));
}
// 0.64.390 (Ayden 2026-12-14, Argil (2) laundry #201/#207 "BTH Left/Right" 1 x 100 x 36: "its classified as the wrong thing,
// its a tall panel"): a Mozaik filler product (BTH, BTF, TTH, TTF, Wall) drawn tall (60"+) with a return as deep as a cabinet
// (12"+) is a tall end panel, not a filler. It was priced as a filler (both parts' material + the $35 cut-to-fit
// charge + paint on 25 sq ft as a filler). It is priced like the Tall End Panel it is (slabPanelPrice), shown under Panels, and counted
// as a panel for install. A filler with an ordinary return (4"), or a BTH at base height, stays a filler.
// Ayden 2026-12-14: "BTH are base toe height panels, thats a tall panel and its different": a filler piece 60" or taller
// with a return 12" or deeper is a tall panel (fillerTallPanel, also what the Mozaik import places it as, mozimport.js).
const MOZ_PANEL_D = 12, MOZ_PANEL_H = 60;
const fillerTallPanel = o => !!o && (+o.h || 0) >= MOZ_PANEL_H && (+o.d || 0) >= MOZ_PANEL_D;
function mozPanelFiller(c) {
  if (!c || c.autoOf || !c.moz || !fillerTallPanel(c) || /ceiling|corner/i.test(c.moz)) return false;
  const md = typeof mozDef === 'function' && mozDef(c.moz); return !!md && md.group === 'filler';
}
// The sheet such a panel is cut from: its biggest part's material (the return), else the cabinet's finish.
function panelMatOfFiller(c) {
  const b = buildParts(c), big = b.parts.filter(pt => pt.cabId == null || pt.cabId === c.id).sort((p, q) => q.L * q.W - p.L * p.W)[0];
  return (big && mat(big.mat)) || mat(finishMat(c)) || null;
}
// 0.64.186 (Ayden 2026-12-03: "take the sqft of the length and depth of the shelf, then add in a pricing modifier for height,
// and material", "maybe a little more than $50 a sqft", "my dad likes to be at $100 a foot but i think we can be slightly
// less", "material sqft cost including finished side cost because that uses more material, it uses exactly the same number
// as height"): a floating shelf (a library product or drawn board with "floating" in its name) is priced as
//   labor: length x depth in sq ft x the level's rate ($75), times the height modifier (each step thicker or thinner than the
//          standard 1-1/2", +/- 10%), plus
//   material: every face it is made of (top, bottom, front = length x height, both finished ends = depth x height) in sq ft
//          at its finish material's own cost per sq ft (sheet price / sheet size, plus the waste %).
// Brackets and blocking go on top. Numbers in Libraries › Prices › Shelves and drawers. Other shelf products (Sheppard bracket,
// mitre fold, KV bracket shelves) keep their own pricing.
// "for laminate ones we cant miterfold them the same way so we can make laminate ones cheaper": laminate, HPL, TFM and
// melamine shelves take their own labor rate ($65; "like $65 a foot plus material sqft").
// Finished shelf charge per foot (top caps and loose finished boards, priceCabCalc): blank on the sheet = FIN_SHELF_FT0.
const FIN_SHELF_FT0 = 10;
const finShelfFt = ps => { const v = ((ps && ps.adders) || {}).perFinShelf; return priceTyped(v) && isFinite(+v) ? +v : FIN_SHELF_FT0; };
// The one flat board a product is (its own parts are a single board up to 1 1/2" thick, nothing else: no fronts, no
// hardware), or null.
function finShelfBoard(c) {
  if (!c || Math.min(+c.w || 0, +c.h || 0, +c.d || 0) > 1.5) return null;
  const b = buildParts(c), parts = b.parts.filter(pt => pt.cabId == null || pt.cabId === c.id);
  if (parts.length !== 1 || (parts[0].qty || 1) !== 1 || FRONT_KINDS.includes(parts[0].kind) || Object.keys(b.bom || {}).length || (computeFronts(c) || []).length) return null;
  return { b, parts };
}
// 0.64.492 (Ayden 2026-12-16: "my dad liked to be closer to $100 a sqft so a 12x36 came out to be 360", "laminate are way
// harder to make", "thats not my prices" for 75/65; his dad's flat $ per foot "didnt move right with materials", "cause it
// definently cost more to make a oak shelf than a maple one", "no i want to do sqft", "i personally want to be lower than
// his", "40x26 piece i miterfold", "when people change depth or height it will scale correctly"): $40 per sq ft of the
// folded blank for wood, $45 for laminate, plus the blank's material at its own sheet cost (oak above maple). A 36x12x2
// white oak shelf (40x26 blank, 7.2 sq ft) = about $328 (his dad ~$360); 48x12x1 3/4 $418, 60" $515, 90" $759, each under
// Custom Floating Shelves' rift oak ($460 / $543 / $1,049). 0.64.495 ("the 327 for a 27" seems like too much"): $35 / $40,
// blank material only: 27x12x3 white oak $250, 36x12x2 $292, 60x12x1 3/4 $458 before the bracket.
// 0.64.579 (Ayden 2026-12-18, Covered Bridge pantry 2" shelves: "they are built like floating shelves but are actually made
// with the cab", "reduce the cost slightly since they arent floating they are just shelves", "remove bracket"): a thick
// shelf made with its cabinet takes the floating shelf labor less inCab % (his 12-11 "floating minus 10-20%"), no bracket.
const FSHELF0 = { rate: 35, lam: 40, std: 1.5, step: 0.5, pct: 10, rail: 50, inCab: 20 };
const lamMat = m => !!m && (/^(laminate|melamine)$/i.test(m.group || '') || /lam|hpl|tfm|melamine|formica|wilsonart|fenix/i.test(m.name || ''));
const fshelfOf = ps => ({ ...FSHELF0, ...((ps && ps.fshelf) || {}) });
// 0.64.492 (Ayden 2026-12-16: "we had a sqft cost i thought"): a Sheppard bracket shelf IS a floating shelf, whatever it is
// called, so it takes the floating shelf price by the sq ft too. Before, only pieces with "float" in their name did, so
// "Sheppard Bracket shelf" was charged as a built cabinet. Drawn boards (made panels) still need "floating" in the name.
const isShelfPiece = c => !!c && !c.autoOf && ((typeof isFloatShelf === 'function' && isFloatShelf(c)) || (c.made === 'panel' && /float/i.test(c.name || '')));
// 0.64.492 (Ayden 2026-12-16: "a regular 36x12x2 finished both sides, shelf will actually be 40x26 piece i miterfold"):
// the material is the one CNC blank the shelf is folded from, (length + 2 x thickness) x (2 x depth + thickness), not its
// face area. "that way when people change depth or height it will scale correctly": the labor rate is per sq ft of that
// same blank too, so a deeper or thicker shelf costs more by itself (no separate thickness step any more, hMul 1).
const THICK_SHELF = 1.5;
function thickShelfLabor(pt, ps) {
  const f = fshelfOf(ps), [L, D] = [+pt.L || 0, +pt.W || 0].sort((x, y) => y - x), H = +pt.T || 0, m = mat(pt.mat);
  const off = priceTyped(f.inCab) && isFinite(+f.inCab) ? +f.inCab : FSHELF0.inCab;
  return (L + 2 * H) * (2 * D + H) / 144 * (lamMat(m) ? +f.lam || 0 : +f.rate || 0) * Math.max(0, 1 - off / 100);
}
// 0.64.579 (Ayden 2026-12-18: "built like floating shelves", "for wood make it cheaper than that"): its wood is the one
// blank it is folded from, like a floating shelf, (length + 2 x thickness) x (2 x depth + thickness), cut from the
// cabinet's finish sheet (W1 white oak veneer on Covered Bridge), not solid stock by its face area. Null for other parts.
function thickShelfFold(pt, c) {
  if (!c || pt.kind !== 'shelf' || !(+pt.T >= THICK_SHELF)) return null;
  const fm = typeof finishMat === 'function' ? mat(finishMat(c)) : null, pm = mat(pt.mat);
  const m = fm && (fm.kind || 'sheet') === 'sheet' ? fm : pm && (pm.kind || 'sheet') === 'sheet' ? pm : fm || pm;
  if (!m) return null;
  const [L, D] = [+pt.L || 0, +pt.W || 0].sort((x, y) => y - x), H = +pt.T || 0;
  return { m, sqIn: (L + 2 * H) * (2 * D + H) * (pt.qty || 1) };
}
function fshelfPrice(c, ps) {
  const f = fshelfOf(ps), [L, D, H] = [c.w, c.h, c.d].map(v => +v || 0).sort((a, b) => b - a);
  // 0.64.548 (Ayden 2026-12-18: laminate shelves "arent all miterfolded, the top and bottom are cut out flat"): a laminate
  // fold product is cut as its flat pieces (mozLamBox), so its blank is what those pieces add up to, not the folded blank.
  const lr = c.moz && typeof mozRun === 'function' && isMoz(c) ? mozRun(c) : null, lamSq = lr && lr.lam ? lr.lam.sq : 0;
  const matSq = lamSq || (L + 2 * H) * (2 * D + H) / 144, sq = matSq, hMul = 1;
  const m = (typeof finishMat === 'function' && mat(finishMat(c))) || null, lam = lamMat(m) || !!lamSq, rate = lam ? +f.lam || 0 : +f.rate || 0, labor = sq * rate;
  // 0.64.495 (Ayden 2026-12-16: "the 327 for a 27" seems like too much", "i can fit it onto another job"): the blank's
  // material by its sq ft with waste, never a whole sheet; the 0.64.492 one-sheet rule is gone (the rest goes on the next job).
  const one = null, material = !m ? 0 : matSq * 144 * matSqIn(m, ps);
  // 0.64.190: a gallery rail along the front, per foot of shelf (allowance until Ayden sets it).
  const railFt = c.shelfRail && typeof shelfRailOf === 'function' && shelfRailOf(c) ? L / 12 : 0, rail = railFt * (+f.rail || 0);
  return { each: labor + material + rail, labor, material, matSq, ...(lamSq ? { flat: true } : {}), mName: m ? m.name : '', sq, hMul, rate, lam, L, D, H, rail, railFt, oneSheet: !!one };
}
// 0.64.325 (Ayden 2026-12-10: "allow me to adjust every amount per cabinet just cause i want to"): any amount of one
// cabinet's price can be typed over in the cabinet editor › Price › Change any amount (c.pxSet), one box for each column of
// the Quote's cabinet table. A typed amount replaces what was worked out (kept as calc, shown beside it); the cabinet's
// price per foot, per sq ft and upcharge go on top as before. Nothing typed = the same price.
const PX_SET = [['box', 'Cabinet', ['box']], ['doors', 'Doors, fronts', ['doors']], ['drawers', 'Drawers (boxes and charge)', ['xb.boxes', 'xb.drawers']], ['shelves', 'Shelves, inserts', ['xb.shelves', 'xb.inserts']], ['work', 'Extra work (cutting, banding, building extra pieces)', ['xb.work']],
  ['ends', 'Panels, fillers', ['ends']], ['hardware', 'Hardware (with pull drilling)', ['hardware', 'xb.pulls']], ['materials', 'Materials', ['materials']], ['paint', 'Paint (with prefinished banding)', ['paint', 'banding']]];
const pxGet = (k, path) => path.startsWith('xb.') ? +((k.xb || {})[path.slice(3)] || 0) : +(k[path] || 0);
function pxSetCalc(k) { const o = {}; PX_SET.forEach(([id, , paths]) => { o[id] = paths.reduce((a, pth) => a + pxGet(k, pth), 0); }); return o; }
// 0.64.325 (Ayden 2026-12-10: "i want the change price section to be able to change every cabinets individual price, so if
// i wanted to go into job smith and change cabinet 13 to $50 total i can"): c.pxTotal is the cabinet's whole price, typed on
// its Price tab or right in its row on Pricing > Quote. The parts stay as worked out; the difference shows under Custom, so
// the row still adds up. Nothing typed = the worked-out price.
function priceCab(c, ps) {
  const k = priceCabAmounts(c, ps);
  if (!c || !priceTyped(c.pxTotal) || !isFinite(+c.pxTotal)) return k;
  const T = +c.pxTotal, before = k.total - (k.custom || 0) - (k.upcharge || 0);
  return { ...k, custom: T - before, upcharge: 0, total: T, totalTyped: true, calcTotal: k.total };
}
function priceCabAmounts(c, ps) {
  const k = priceCabCalc(c, ps), o = c && c.pxSet;
  // A piece priced on its own has one amount, its Price each (c.pxEach).
  if (!o || typeof o !== 'object' || k.own) return k;
  const set = PX_SET.filter(([id]) => priceTyped(o[id]) && isFinite(+o[id])); if (!set.length) return k;
  const r = { ...k, xb: { ...(k.xb || {}) }, calc: pxSetCalc(k), typed: set.map(([id]) => id) };
  set.forEach(([id, , paths]) => paths.forEach((pth, i) => { const v = i ? 0 : +o[id]; if (pth.startsWith('xb.')) r.xb[pth.slice(3)] = v; else r[pth] = v; }));
  const xbSum = x => ['pulls', 'drawers', 'boxes', 'inserts', 'shelves', 'work'].reduce((a, n) => a + (+(x || {})[n] || 0), 0);
  r.extras = (+k.extras || 0) - xbSum(k.xb) + xbSum(r.xb);
  const base = r.box + r.doors + r.extras + r.ends + r.hardware + r.materials + r.paint + (r.banding || 0) + (r.custom || 0);
  r.upcharge = base * (+c.pxUp || 0) / 100; r.total = base + r.upcharge;
  return r;
}
function priceCabCalc(c, ps) {
  ps = jobSheet(ps);
  const pRow = (ps.products || {})[c.libId];
  if (isShelfPiece(c) && !(pRow && pRow.own && (priceTyped(pRow.base) || priceTyped(pRow.perFt)))) {
    const fp = fshelfPrice(c, ps), each = priceTyped(c.pxEach) && isFinite(+c.pxEach) ? +c.pxEach : fp.each + (typeof shelfExtrasPrice === 'function' ? shelfExtrasPrice(c, ps) : 0);
    const custom = (+c.pxFt || 0) * c.w / 12 + (+c.pxSq || 0) * c.w * c.h / 144, upcharge = (each + custom) * (+c.pxUp || 0) / 100;
    // 0.64.571: its blank's labor is the shop's, its material, rail and holder are bought (cabMark).
    const mkf = priceTyped(c.pxEach) && isFinite(+c.pxEach) ? {} : { each: { own: fp.labor || 0, materials: fp.material || 0, hardware: (fp.rail || 0) + (each - fp.each) } };
    return { own: true, shelf: fp, each, box: 0, doors: 0, extras: 0, ends: 0, hardware: 0, materials: 0, sq: { fronts: 0, panels: 0, fillers: 0, toe: 0, interior: 0, total: 0, eb: 0 }, paint: 0, banding: 0, custom, upcharge, total: each + custom + upcharge, mkf };
  }
  const own = ownRule(c, ps);
  if (own) {
    // 0.64.184 (Ayden 2026-12-03, Covered Bridge: "33 for a floating shelf?"): a piece priced on its own can carry its own
    // whole price (This cabinet only › Price each), in place of what its material and the sheet's charge come to. Drawn
    // boards, panels and doors priced by hand no longer need a job line that the drawn piece then counted again.
    const each = priceTyped(c.pxEach) && isFinite(+c.pxEach) ? +c.pxEach : (+own.base || 0) + (+own.perFt || 0) * c.w / 12 + (+own.perSq || 0) * c.w * c.h / 144 + (typeof shelfExtrasPrice === 'function' ? shelfExtrasPrice(c, ps) : 0), custom = (+c.pxFt || 0) * c.w / 12 + (+c.pxSq || 0) * c.w * c.h / 144, upcharge = (each + custom) * (+c.pxUp || 0) / 100;
    const sq = { fronts: 0, panels: 0, fillers: 0, toe: 0, interior: 0, total: 0, eb: 0 };
    // 0.64.401: a panel priced on its own is painted on the face that shows (panelFinish); a typed Price each is its whole price.
    const pf = !priceTyped(c.pxEach) && ownPanelFace(c), fin = pf ? panelFinish(ps, pf.m, pf.sqIn) : null;
    if (fin) { sq.panels = sq.total = fin.sq; sq.eb = fin.eb; const pb = fin.paint + fin.banding, up = pb * (+c.pxUp || 0) / 100;
      return { own: true, each, box: 0, doors: 0, extras: 0, ends: 0, hardware: 0, materials: 0, sq, paint: fin.paint, banding: fin.banding, custom, upcharge: upcharge + up, total: each + custom + upcharge + pb + up }; }
    return { own: true, each, box: 0, doors: 0, extras: 0, ends: 0, hardware: 0, materials: 0, sq, paint: 0, banding: 0, custom, upcharge, total: each + custom + upcharge };
  }
  // 0.63.98 (Ayden 2026-11-26: "its over $180 for one filler?"): a Mozaik filler product (BTH, BTF, TTH, TTF, Wall, Corner
  // Filler) was priced as a cabinet of its category (the Base charge, its shelves). It is priced like any filler: its
  // material by the sq ft plus the sheet's charge per filler (0.59.22), plus paint on its faces.
  const md = c.moz && typeof mozDef === 'function' && mozDef(c.moz);
  // 0.64.9 (Ayden 2026-11-26: "the prices seem very high"): the Mozaik Ceiling trim is the C mold strip along the ceiling,
  // but it was priced as a Wall cabinet as long as it is ($820 for 8 ft). It is priced like the C mold molding run it is:
  // its length in feet at the sheet's Cmold price per foot (Tops and molding), nothing else.
  if (md && md.group === 'filler' && /ceiling/.test(c.moz)) {
    const b = buildParts(c), rate = +((ps.molds || {})['mo-cmold']) || 0, ends = c.w / 12 * rate;
    const custom = (+c.pxFt || 0) * c.w / 12 + (+c.pxSq || 0) * c.w * c.h / 144, base = ends + custom, upcharge = base * (+c.pxUp || 0) / 100;
    const sq = { fronts: 0, panels: 0, fillers: 0, toe: 0, interior: 0, total: 0, eb: 0 };
    let cMat = 0; b.parts.forEach(pt => { if (pt.cabId != null && pt.cabId !== c.id) return; const m = mat(pt.mat); if (m) cMat += pt.L * pt.W * (pt.qty || 1) * matSqIn(m, ps, pt.L, pt.W); });
    return { box: 0, doors: 0, extras: 0, ends, hardware: 0, materials: 0, sq, paint: 0, banding: 0, custom, upcharge, total: base + upcharge, mkf: { ends: { molding: 1 } }, bom: b.bom, cost: { mat: cMat, doors: 0, hw: 0, ins: 0, lab: { parts: 1, area: {}, doors: 0, drawers: 0, panels: 0, fillers: 0 } } };
  }
  // 0.64.385 (Ayden 2026-12-14, Argil closet "Top Cap": one 86" board charged as a Wall cabinet, $250): a Mozaik product
  // that is only one flat board (a top cap, a loose shelf), with no box and no fronts, is a finished shelf: its material
  // and finish like any panel, plus the sheet's Finished shelf charge per foot ("as a finished shelf and it needs to cost
  // more than a regular shelf"). Shown under Panels and fillers.
  const fb = md && md.group !== 'filler' ? finShelfBoard(c) : null;
  if (fb) {
    const { b, parts } = fb, rate = finShelfFt(ps), labor = rate * c.w / 12;
    const mAmt = parts.reduce((a, pt) => { const m = mat(pt.mat); return a + (m ? pt.L * pt.W * (pt.qty || 1) * matSqIn(m, ps, pt.L, pt.W) : 0); }, 0), ends = mAmt + labor;
    const sq = paintCab(c, ps, b, []), paint = sq.total * (+paintOf(ps).rate || 0), banding = sq.eb * (+paintOf(ps).ebRate || 0);
    const custom = (+c.pxFt || 0) * c.w / 12 + (+c.pxSq || 0) * c.w * c.h / 144, base = ends + paint + banding + custom, upcharge = base * (+c.pxUp || 0) / 100;
    let cMat = 0; parts.forEach(pt => { const m = mat(pt.mat); if (m) cMat += pt.L * pt.W * (pt.qty || 1) * matSqIn(m, ps, pt.L, pt.W) + bandCost(pt) * (pt.qty || 1); });
    const lab = { parts: 1, area: {}, doors: 0, drawers: 0, panels: 1, fillers: 0 };
    parts.forEach(pt => { const m = mat(pt.mat); if (m && (m.kind || 'sheet') === 'sheet') { const k = sheetAreaKey(m, pt.L, pt.W); lab.area[k] = (lab.area[k] || 0) + pt.L * pt.W * (pt.qty || 1); } });
    return { finShelf: { rate, labor, material: mAmt }, mkf: { ends: { materials: mAmt, own: labor } }, box: 0, doors: 0, extras: 0, ends, hardware: 0, materials: 0, sq, paint, banding, custom, upcharge, total: base + upcharge, bom: b.bom, cost: { mat: cMat, doors: 0, hw: 0, ins: 0, lab } };
  }
  if (md && md.group === 'filler') {
    const b = buildParts(c), parts = b.parts.filter(pt => pt.cabId == null || pt.cabId === c.id);
    // Shown under Panels, fillers like a wall filler (material and charge together), whether or not Materials is on.
    const fStock = fillerStockAmt(parts, ps), fChg = fillerCharge(parts, ps, fillerCatOf(c)), ends = fStock + fChg, materials = 0, sq = paintCab(c, ps, b, [], paintSides(c)), paint = sq.total * (+paintOf(ps).rate || 0), banding = sq.eb * (+paintOf(ps).ebRate || 0);
    const custom = (+c.pxFt || 0) * c.w / 12 + (+c.pxSq || 0) * c.w * c.h / 144, base = materials + ends + paint + banding + custom, upcharge = base * (+c.pxUp || 0) / 100;
    let cMat = 0; parts.forEach(pt => { const m = mat(pt.mat); if (m) cMat += pt.L * pt.W * (pt.qty || 1) * matSqIn(m, ps, pt.L, pt.W) + bandCost(pt) * (pt.qty || 1); });
    const lab = { parts: parts.reduce((a, pt) => a + (pt.qty || 1), 0), area: {}, doors: 0, drawers: 0, panels: 0, fillers: 1 };
    parts.forEach(pt => { const m = mat(pt.mat); if (m && (m.kind || 'sheet') === 'sheet') { const k = sheetAreaKey(m, pt.L, pt.W); lab.area[k] = (lab.area[k] || 0) + pt.L * pt.W * (pt.qty || 1); } });
    return { box: 0, doors: 0, extras: 0, ends, fill: ends, fillCat: fillerCatOf(c), hardware: 0, materials, sq, paint, banding, custom, upcharge, total: base + upcharge, mkf: { ends: { materials: fStock, labor: fChg } }, bom: b.bom, cost: { mat: cMat, doors: 0, hw: 0, ins: 0, lab } };
  }
  ensureLibPrices(ps);
  const hood = isHoodCab(c), sk = hood ? 'hood' : specKind(c);
  const b = buildParts(c), fr = computeFronts(c), rule = { ...(sk ? specRate(ps, sk, c.cat) : ps.cab[c.cat]), ...(ps.products[c.libId] || {}) };
  const box = (+rule.base || 0) + (+rule.perFt || 0) * c.w / 12;
  let doors = 0, cDoors = 0;
  if (ps.doors.on) fr.forEach(f => {
    if (f.type === 'open') return;
    const { ds } = frontStyle(c, f);
    const pf = priceFront(ds, (f.x1 - f.x0) * (f.z1 - f.z0) / 144, ps, f.x1 - f.x0, f.z1 - f.z0); doors += pf.total;
    // Estimated profit: a bought front costs what the door maker charges; a shop-made one its material.
    cDoors += ds.bought || pf.bought ? pf.total : pf.material;
  });
  doors *= gMark(ps, 'doors');
  const ad = ps.adders, ins = (c.inserts || []).map(insRes), p = effParams(c);
  const nDr = fr.filter(f => f.type === 'drawer' && f.insIdx === undefined).length;   // fronts on a bin's frame have no box
  // Each insert has its own price in the insert library (a lazy susan is not a tray divider).
  // Pulls and knobs: what the hardware list counts of the job's pull hardware, at the sheet's drilling charge each.
  const pullNames = new Set(S.hardware.filter(h => h.kind === 'pull').map(h => h.name)), nPull = Object.entries(b.bom).reduce((a, [k, q]) => a + (pullNames.has(k) ? q : 0), 0);
  // 0.59.11: each drawer box has its own price by drawer material (Edit prices › Adders), on top of Each drawer.
  // 0.64.98: a solid wood box with no Price per box of its own is priced from its board footage (dbxWood), each box as built.
  // 0.64.389: while a part material What if is priced (partTry), the boxes keep the price they have in the job (template and
  // parts as built without it); what the swapped parts change is added with the materials below, one way for every part.
  const b0 = partTry && partTry.length && !/^mini-/.test(c.libId || '') ? partTryOff(() => buildParts(c)) : null;
  const dmt = nDr ? (b0 ? partTryOff(() => cabDrawerMatT(c)) : cabDrawerMatT(c)) : null, wb = dbxWoodOn(dmt) ? dbxWood(c, b0 || b, ps, dmt) : null;
  const boxEach = dmt ? dbxPrice(ps, dmt) : 0, boxAll = wb ? wb.total : nDr * boxEach;
  // 0.64.116: the parts of extras kept apart for the Quote's summary by category (display only, same total).
  // 0.64.492 (Ayden 2026-12-16, Covered Bridge 2" pantry shelves: "yes they should no bracket"): a thick shelf in any cabinet
  // (THICK_SHELF and up, like a floating shelf) is made like a floating shelf, so its labor is the floating shelf price of
  // its blank, with no bracket, instead of the adjustable shelf charge. Its material stays the cabinet's (what it is cut from).
  const thick = b.parts.filter(pt => (pt.cabId == null || pt.cabId === c.id) && pt.kind === 'shelf' && +pt.T >= THICK_SHELF), nThickAdj = thick.filter(pt => pt.adj).reduce((a, pt) => a + (pt.qty || 1), 0);
  const thickLab = thick.reduce((a, pt) => a + (pt.qty || 1) * thickShelfLabor(pt, ps), 0);
  // 0.64.670: the shop work on the cabinet's extra pieces (xworkCab), when the level prices it; then a tray divider's own
  // per-piece charge is not added too (it stood in for that work).
  const xw = xworkCab(c, b, ps);
  const xb = { pulls: nPull * (+ad.perPull || 0), drawers: nDr * (+ad.perDrawer || 0), boxes: boxAll, inserts: ins.reduce((a, it) => a + insertPrice(it, !!xw), 0), shelves: Math.max(0, shelvesOf(c, b, p) - nThickAdj) * (+ad.perShelf || 0) + thickLab + (typeof shelfExtrasPrice === 'function' ? shelfExtrasPrice(c, ps) : 0), ...(xw ? { work: xw.amt } : {}) };
  const extras = xb.pulls + xb.drawers + xb.boxes + xb.inserts + xb.shelves + (xb.work || 0);
  // Applied end panels are priced as a front in their door style, plus the sheet's charge for a panel that tall.
  const pds = panelDoor(c), panelParts = panelPartsOf(b, c);
  // 0.59.21 (Ayden 2026-11-19): a flat slab end panel is its material by the sq ft plus the sheet's charge per panel ($25), like a
  // loose panel. A panel in a framed door style (shaker...) is priced as that door, as before.
  const slabP = pds.type === 'slab';
  let fill = 0;
  // 0.64.571: each amount by its kind for the Markup (cabMark): a panel in a door style is a front, a slab panel its
  // material plus the shop's panel charge, a filler its stock plus the filler charge.
  const endsMk = {};
  const ends = panelParts.reduce((a, pt) => { const m = mat(pt.mat);
    if (pt.ds) { const v = ps.doors.on ? priceFront(pt.ds, pt.L * pt.W / 144, ps, pt.W, pt.L).total * gMark(ps, 'doors') : 0; mkAdd(endsMk, 'doors', pt.qty * v); return a + pt.qty * v; }
    if (slabP) { const mv = m ? pt.L * pt.W * matSqIn(m, ps, pt.L, pt.W) : 0, lv = panelAdd(ps, c.cat === 'Base' && onIsland(c) ? 'Island' : c.cat); mkAdd(endsMk, 'materials', pt.qty * mv); mkAdd(endsMk, 'labor', pt.qty * lv); return a + pt.qty * (mv + lv); }
    const v = ps.doors.on ? priceFront(pt.pds || pds, pt.L * pt.W / 144, ps, pt.W, pt.L).total * gMark(ps, 'doors') : 0; mkAdd(endsMk, 'doors', pt.qty * v); return a + pt.qty * v; }, 0) + (fill = fillerPrice(c, b, ps));
  if (fill) { const fs = fillerStockAmt(b.parts.filter(pt => pt.cabId === c.id && pt.kind === 'filler' && /^Filler (return )?\(/.test(pt.name || '')), ps); mkAdd(endsMk, 'materials', fs); mkAdd(endsMk, 'labor', fill - fs); }
  let hardware = 0;
  if (ps.hardware.on) Object.entries(b.bom).forEach(([k, q]) => { hardware += q * hwItemCost(ps, k); });
  hardware *= gMark(ps, 'hardware');
  // 0.59.35 Estimated profit (Pricing › Quote, never printed): what the cabinet costs the shop in sheet goods, banding and hardware.
  let cMat = 0, cHw = 0;
  b.parts.forEach(pt => { const m = mat(pt.mat); if (!m || FRONT_KINDS.includes(pt.kind)) return; const fold = thickShelfFold(pt, c), bc = fold ? null : boardCost(pt, m, ps, c); cMat += fold ? fold.sqIn * matSqIn(fold.m, ps) : (bc != null ? bc : pt.L * pt.W * pt.qty * matSqIn(m, ps, pt.L, pt.W)) + bandCost(pt) * pt.qty; });
  Object.entries(b.bom).forEach(([k, q]) => { cHw += q * hwItemCost(ps, k); });
  const cIns = ins.reduce((a, it) => a + insertPrice(it), 0);
  // 0.59.37: what the shop's labor estimate counts: parts, sheet area by material, doors, drawers, panels, fillers.
  const bought = frontBought(c), lab = { parts: 0, area: {}, doors: 0, drawers: 0, panels: 0, fillers: fillersMade(c).length };
  // 0.64.147: feet of banded edge, fronts the shop makes and drawer boxes it builds, for the shop time estimate (profit.js).
  lab.ebFt = 0; lab.madeFronts = 0; lab.boxes = 0;
  b.parts.forEach(pt => { if (pt.cabId != null && pt.cabId !== c.id) return; const q = pt.qty || 1; lab.parts += q; if (pt.kind === 'applied') lab.panels += q;
    if (!(FRONT_KINDS.includes(pt.kind) && bought)) lab.ebFt += EDGE_KEYS.reduce((a, k) => a + (pt.band && pt.band[k] ? (k[0] === 'L' ? pt.L : pt.W) : 0), 0) / 12 * q;
    const m = mat(pt.mat); if (m && (m.kind || 'sheet') === 'sheet' && !(FRONT_KINDS.includes(pt.kind) && bought)) { const k = sheetAreaKey(m, pt.L, pt.W); lab.area[k] = (lab.area[k] || 0) + pt.L * pt.W * q; } });
  fr.forEach(f => { if (f.type === 'door') lab.doors++; else if (f.type === 'drawer') lab.drawers++; if (f.type === 'door' || f.type === 'drawer') { const fd = frontStyle(c, f).ds; if (!(fd && (fd.bought || fd.source === 'buyout' || (typeof boughtFrame === 'function' && boughtFrame(fd))))) lab.madeFronts++; } });
  if (b.parts.some(pt => pt.kind === 'drawerBox')) lab.boxes = lab.drawers;
  // 0.64.327 (Ayden 2026-12-10, T&G back: "it doesnt need the materials markup because thats our cost for it"): a sheet
  // marked No materials markup (m.noMark, Libraries › Materials › Price and CNC) is added at its cost plus waste only.
  let materials = 0, flat = 0;
  if (ps.materials.on && !hood) b.parts.forEach(pt => {
    // Door parts are paid for by the door's own material cost.
    const m = mat(pt.mat); if (!m || (ps.doors.on && (FRONT_KINDS.includes(pt.kind) || pt.kind === 'applied'))) return;
    // 0.64.11: a drawer box with its own price (Adders › drawer boxes) already pays for its sides and bottom.
    if (boxAll && (pt.kind === 'drawerBox' || pt.kind === 'drawerBottom')) return;
    // Edge banding, priced by the roll in Libraries › Edgebanding, rides with the materials.
    const x = partMatPx(pt, m, ps, c); materials += x.mat; flat += x.flat;
  });
  materials = materials * gMark(ps, 'materials') + flat;
  // 0.64.389: a part material What if (partTry, whatif.js) costs what the parts it moves to another material cost more or
  // less than before: their sheet goods (or solid stock) by the sq ft with waste, banding and the materials markup, the same
  // sum as above. Parts the Materials line already pays for follow by themselves; the rest (a box priced by the foot, a
  // drawer box at its Price per box or priced from its wood, a hood) get the difference here, so drawer bottoms in melamine
  // show what the bottoms save on any box.
  if (b0) {
    const paid = pt => FRONT_KINDS.includes(pt.kind) || pt.kind === 'applied' || (ps.materials.on && !hood && !(boxAll && (pt.kind === 'drawerBox' || pt.kind === 'drawerBottom')));
    const sum = bb => bb.parts.reduce((a, pt) => { const m = mat(pt.mat); if (!m || paid(pt) || (pt.cabId != null && pt.cabId !== c.id)) return a;
      const x = partMatPx(pt, m, ps, c); return a + x.mat * gMark(ps, 'materials') + x.flat; }, 0);
    materials += sum(b) - sum(b0);
  }
  const sq = paintCab(c, ps, b, fr), paint = sq.total * (+paintOf(ps).rate || 0), banding = sq.eb * (+paintOf(ps).ebRate || 0);
  // Per-cabinet extras from its Price tab: price per foot and per square foot of face, then an upcharge on the lot.
  const custom = (+c.pxFt || 0) * c.w / 12 + (+c.pxSq || 0) * c.w * c.h / 144, base = box + doors + extras + ends + hardware + materials + paint + banding + custom, upcharge = base * (+c.pxUp || 0) / 100;
  return { box, doors, extras, ends, fill, fillCat: fillerCatOf(c), hardware, materials, sq, paint, banding, custom, upcharge, total: base + upcharge, xb, ...(xw ? { xwork: xw } : {}), mkf: { ends: endsMk }, bom: b.bom, cost: { mat: cMat, doors: cDoors, hw: cHw, ins: cIns, lab } };
}
// 0.64.670 (Ayden 2026-12-22, Argyle double oven: "we cant just charge that as a regular one since the drawer has trays and
// the trays above and the extra work for those parts not only to build but to cut and edgeband"; "I would prefer if it was
// automatic"): a cabinet's extra pieces, the ones its inserts make that no other price pays for (tray dividers in the
// cabinet and in a drawer, XWORK_PARTS), are charged for the shop work they take, worked out from the drawing: cutting by
// their share of the sheets they come from (minutes per sheet, 10: "the cnc cuts out a ton of parts on one sheet in 7-10
// minutes"), edge banding by the foot of banded edge (the Profit tab's hours per foot; a 1/4 piece has none), plus building
// and fitting each piece ("maybe 1minute per part"; Edit prices › Shelves, drawers and inserts › Extra pieces), all at the
// level's Extra work rate per shop hour (blank = the Profit tab's shop rate). Their material
// and finish are already in Materials and Paint. Off until the level has a build time (xwork.min); a job's price lock keeps
// its own sheet, so locked jobs don't move.
const XWORK_PARTS = /^(Tray divider|Drawer tray divider)$/, XWORK_CUT0 = 10;
function xworkOf(ps) {
  const x = (ps && ps.xwork) || {}; if (!priceTyped(x.min) || !isFinite(+x.min) || +x.min < 0) return null;
  const P = (ps && ps.profit) || {}, rate = priceTyped(x.rate) && isFinite(+x.rate) ? +x.rate : numOr(P.rate, LAB_RATE);
  // Ayden 2026-12-22: "the cnc cuts out a ton of parts on one sheet in 7-10 minutes": cutting is minutes per sheet (10).
  return { min: +x.min, rate, cnc: numOr(x.cut, XWORK_CUT0) / 60, eb: labH(P, 'eb') };
}
function xworkCab(c, b, ps) {
  const w = xworkOf(ps); if (!w) return null;
  const waste = 1 + (+((ps.materials || {}).waste) || 0) / 100;
  let n = 0, ebFt = 0, sheets = 0;
  b.parts.forEach(pt => { if ((pt.cabId != null && pt.cabId !== c.id) || !XWORK_PARTS.test(pt.name || '')) return; const q = pt.qty || 1, m = mat(pt.mat);
    n += q; ebFt += EDGE_KEYS.reduce((a, k) => a + (pt.band && pt.band[k] ? (k[0] === 'L' ? pt.L : pt.W) : 0), 0) / 12 * q;
    if (m && (m.kind || 'sheet') === 'sheet') { const { s } = sheetOfKey(sheetAreaKey(m, pt.L, pt.W)); sheets += pt.L * pt.W * q * waste / (s && s.i ? s.w * s.l : (+m.sheetW || 49) * (+m.sheetL || 97)); } });
  if (!n) return null;
  const hCut = sheets * w.cnc, hBand = ebFt * w.eb, hBuild = n * w.min / 60, hours = hCut + hBand + hBuild;
  return { n, ebFt, sheets, hCut, hBand, hBuild, hours, rate: w.rate, min: w.min, amt: hours * w.rate };
}
// 0.64.9: the adjustable shelves a cabinet is charged for. A Mozaik product (hood, mantel, bracket shelf, filler) has no
// adjustable shelves, only the parts its Mozaik design cuts (an F.Shelf is a fixed part of it), but it carried the
// category's Shelves setting of 1 and was charged a shelf it doesn't have.
// 0.64.670 (Ayden 2026-12-22, Argyle double oven #302 charged 4 shelves with 1 built: "fixed shelves should probably be
// included in the cabinet cost since fixed are usually needed"): every cabinet is charged for the adjustable shelves it
// actually builds (the pantry's Shelves setting of 4 stayed on a cabinet whose rows hold one). Fixed shelves are part of the
// cabinet charge; their sheet and banding stay in Materials.
function shelvesOf(c, b, p) {
  if (c.moz) return b.parts.filter(pt => pt.cabId === c.id && pt.kind === 'shelf' && /adjustable/i.test(pt.name || '')).reduce((a, pt) => a + (pt.qty || 1), 0);
  return b.parts.filter(pt => (pt.cabId == null || pt.cabId === c.id) && pt.kind === 'shelf' && pt.adj).reduce((a, pt) => a + (pt.qty || 1), 0);
}
// Drawer box prices, each (Ayden 2026-11-19): 3/4 melamine about $25-30, 5/8 Baltic birch ply about $70, solid wood about $110.
// Picked by the drawer material's name unless the price sheet has its own number for it (Edit prices › Adders).
const DBX_PRICES = [[/melamine/i, 28], [/solid|hardwood/i, 110], [/birch|ply/i, 70]];
const dbxDefault = t => { const n = (t && t.name) || '', hit = DBX_PRICES.find(([re]) => re.test(n)); return hit ? hit[1] : 0; };
// 0.64.18 (Ayden 2026-11-26: "i want to change the cost in like the library with the drawer box templates so i can adjust it
// when i need too"): each drawer material template carries its own Price per box (Libraries › Materials › Material templates).
// Blank uses the shop price for that kind of box. The sheet's old per-material boxes (Adders) were moved onto the templates
// once (dbxToTpl) and are no longer read, so there is one place to set it, the same on every price level.
const dbxPrice = (ps, t) => { if (!t) return 0; const v = t.price; return v !== '' && v != null && isFinite(+v) ? +v : dbxDefault(t); };
// 0.64.98 (Ayden 2026-11-30: "the solid wood drawer cost is not right ... our cost for an 8" wide ft cost for rustic oak is
// $8.81 ft, 6" is $6.32, 4" is $4.44, and most shops would charge around 120 each box"; "we can be more around the $100 when
// its for us, if we are bidding it out we can be different"): a solid wood box is priced from what it is cut from. Its sides,
// front and back are board stock by the linear foot, at the cheapest board (or boards glued up) as wide as the box is tall
// (a 10" box is 6" + 4"), plus waste, times the wood's cost against oak (Drawer wood pick, by its $/bd ft), plus the
// bottom by the sq ft, plus labor each. 21" deep x 15" wide x 6" tall white oak: 6 ft x $6.32 x 1.15 = $43.61 + oak bottom ~$4.80
// + $25 = ~$74, the Bywater/Lewis average. Each box then sells for that plus the sheet's markup (dbxSell): ~$92 on Insurance.
// Labor $25 (Ayden 2026-11-30: "match the average price between bywater and lewis"): 15x21 maple boxes, Bywater (unfinished) and
// Lewis (pre-finished, the cheapest they make) average $54.51 / $61.53 / $73.44 at 4 / 6 / 8" tall; $25 labor gives $52.60 /
// $62.50 / $76.10. White oak (Bywater only, Lewis has no oak) $67.47 / $71.67 / $86.72; this gives $60 / $73 / $90.
const DBX_WOOD = { lf: { 4: 4.44, 6: 6.32, 8: 8.81 }, labor: 25, waste: 15 };
const DBX_WIDTHS = [4, 6, 8];
const dbxNum = (v, d) => v !== '' && v != null && isFinite(+v) ? +v : d;
const dbxWoodSet = t => ({ lf: Object.fromEntries(DBX_WIDTHS.map(w => [w, dbxNum(t && t['lf' + w], DBX_WOOD.lf[w])])), labor: dbxNum(t && t.labor, DBX_WOOD.labor), waste: dbxNum(t && t.waste, DBX_WOOD.waste) });
// Solid wood, and no Price per box typed in: priced from the board footage.
const dbxWoodOn = t => !!(t && typeof woodTpl === 'function' && woodTpl(t) && !(t.price !== '' && t.price != null && isFinite(+t.price)));
// The boards a box this tall is cut from: the cheapest set (up to 3 glued edge to edge) as wide as the box is tall. Up to 8"
// that is one board (4", 6" or 8"); an 11" box is 6" + 6", which costs less than 8" + 4".
function dbxBoardSet(h, lf) {
  const ws = DBX_WIDTHS, need = (+h || 0) - 0.01; let best = null;
  const tryS = set => { const w = set.reduce((a, x) => a + x, 0); if (w < need) return; const c = set.reduce((a, x) => a + lf[x], 0); if (!best || c < best.c - 1e-9 || (Math.abs(c - best.c) < 1e-9 && set.length < best.set.length)) best = { set, c }; };
  ws.forEach(a => { tryS([a]); ws.forEach(b => { if (b > a) return; tryS([a, b]); ws.forEach(d => { if (d <= b) tryS([a, b, d]); }); }); });
  return best || { set: [8, 8, 8], c: 3 * lf[8] };
}
const dbxFtRate = (h, lf) => dbxBoardSet(h, lf).c;
const dbxBoards = (h, lf) => dbxBoardSet(h, lf || DBX_WOOD.lf).set;
// The wood's cost against the oak the board prices are for. From Bywater's own dovetail box prices (2026-11-30, the wood part of a
// 15x21x6 box after the bottom and labor): walnut 1.3, alder 0.8, beech 0.7, rift white oak 1.55; maple 0.75, between Bywater and Lewis. Any other wood on
// the species list goes by its $/bd ft against white oak's $9; a wood not on it (Rustic oak...) is taken at the oak price.
const DBX_SPECIES = { 'white oak': 1, 'rift white oak': 1.55, walnut: 1.3, 'black walnut': 1.3, alder: 0.8, 'hard maple': 0.75, maple: 0.75, beech: 0.7 };
function dbxSpecies(m) {
  const k = String((m && (m.wood || m.name)) || '').toLowerCase(), own = Object.keys(DBX_SPECIES).sort((a, b) => b.length - a.length).find(x => k.includes(x));
  if (own) return DBX_SPECIES[own];
  const sp = typeof WOOD_SPECIES !== 'undefined' && WOOD_SPECIES.find(x => k.includes(x.n.toLowerCase()));
  return sp ? sp.bf / 9 : 1;
}
// One cabinet's solid wood boxes from its built parts: { total, n, ft, wood, bottom, labor, sp }.
function dbxWood(c, b, ps, t) {
  const set = dbxWoodSet(t), sp = dbxSpecies(mat(t.sides)), k = sp * (1 + set.waste / 100), mine = pt => pt.cabId == null || pt.cabId === c.id;
  let ft = 0, wood = 0, bottom = 0, n = 0, sell = 0, boxW = 0;
  // A box's parts come in order (sides, front, back, then its bottom), so each bottom closes one box and it is sold on its own.
  b.parts.forEach(pt => {
    if (!mine(pt)) return; const q = pt.qty || 1;
    if (pt.kind === 'drawerBox' && /^Drawer (side|box front|box back)/.test(pt.name || '')) { const w = q * pt.L / 12 * dbxFtRate(pt.W, set.lf) * k; ft += q * pt.L / 12; wood += w; boxW += w; }
    else if (pt.kind === 'drawerBottom' && /^Drawer bottom/.test(pt.name || '')) {
      const m = mat(pt.mat), bot = m ? pt.L * pt.W * matSqIn(m, ps, pt.L, pt.W) : 0; n += q; bottom += q * bot;
      sell += q * dbxSell(boxW / q + bot + set.labor, ps); boxW = 0;
    }
  });
  const avg = wood + bottom + n * set.labor;
  return { avg, total: n ? sell : avg, n, ft, wood, bottom, labor: n * set.labor, sp };
}
// The same sum for one box of a given size (Drawer boxes page): sides at the depth, front and back at the width.
function dbxWoodBox(t, ps, w, d, h) {
  const set = dbxWoodSet(t), sp = dbxSpecies(mat(t.sides)), ft = (2 * d + 2 * w) / 12, wood = ft * dbxFtRate(h, set.lf) * sp * (1 + set.waste / 100);
  const bm = mat(t.botFit && typeof dbxBotFit === 'function' ? dbxBotFit(S, mat(t.sides), t.bottom, true) : t.bottom), bottom = bm ? w * d * matSqIn(bm, ps, d, w) : 0;
  return { ft, wood, bottom, labor: set.labor, sp, total: wood + bottom + set.labor };
}
// % a price sheet puts on drawer boxes (bid work).
// 0.64.98 (Ayden 2026-11-30: "I want even more of a markup for customers, and just incase i do sell dovetail boxes to other
// people give me a way to turn it off and i will use the average of the two companies"): the % goes on solid wood boxes only
// (melamine and ply boxes keep their Price per box), and a job set to No markup (Pricing › Adders, S.job.dbxNoUp) sells them
// at the Bywater/Lewis average.
// 0.64.114 (audit 2026-12-01): a sheet that hasn't been through ensureLibPrices yet (a job's own copy, This job only) takes the
// level's starting % (Insurance 25, Retail and High-end 30), not 0.
const dbxUpDef = ps => /^(retail|high-end)$/i.test(String((ps && ps.name) || '').trim()) ? 30 : 25;
const dbxUp = ps => S && S.job && S.job.dbxNoUp ? 1 : 1 + dbxNum(((ps && ps.adders) || {}).dbxUp, dbxUpDef(ps)) / 100;
// 0.64.98 (Ayden 2026-11-30: "i charged customers 120 for solid boxes on average, so less than that but not by much and still
// have it go off sqft cost so it never becomes outrageous cause that 120 was absolute max, we need to be more expensive than
// bywater and lewis though by probably 15$ at least unless i turn off that markup"): what one solid wood box sells for, from
// its supplier-average price: the sheet's % markup, but at least $15 over the average (Adders › at least $ over). A job
// with the markup off sells at the average. Ayden 2026-12-01: "dont cap drawer cost": there is no most per box.
function dbxSell(avg, ps) {
  if (S && S.job && S.job.dbxNoUp) return avg;
  const a = (ps && ps.adders) || {}, lo = avg + dbxNum(a.dbxMin, 15);
  return Math.max(lo, avg * dbxUp(ps));
}
function dbxToTpl(ps) {
  if (!S || !S.matTemplates || !Array.isArray(S.matTemplates.drawer) || S.dbxTpl) return false;
  const src = ps && ps.drawerBox || {};
  S.matTemplates.drawer.forEach(t => { const v = src[t.id]; if ((t.price === '' || t.price == null) && v !== '' && v != null && isFinite(+v)) t.price = +v; });
  S.dbxTpl = 1; return true;
}
// 0.59.22 (Ayden 2026-11-19: fillers "need to be closer to 40 because we have to cut them to fit"): each wall filler is its
// material by the sq ft plus the sheet's charge per filler ($35 by default), so about $37-40.
// 0.64.507: a filler's material is its parts as cut: a cabinet's filler is now its Mozaik filler product (face 3" at least
// + 3 9/16" return, mozFillerParts), so the price follows the cut list exactly.
const fillerStockAmt = (parts, ps) => parts.reduce((a, pt) => { const m = mat(pt.mat); return a + (m ? pt.L * pt.W * (pt.qty || 1) * matSqIn(m, ps, pt.L, pt.W) : 0); }, 0);
function fillerPrice(c, b, ps) {
  const fl = fillersMade(c); if (!fl.length) return 0;
  const parts = b.parts.filter(pt => pt.cabId === c.id && pt.kind === 'filler' && /^Filler (return )?\(/.test(pt.name || ''));
  const matAmt = fillerStockAmt(parts, ps);
  // 0.64.529: each filler by its own kind: one running up a stack 60" or more is a Tall filler.
  return matAmt + fl.reduce((a, f) => a + fillerAdd(ps, fillerCatOf({ ...c, h: f.h || c.h })), 0);
}
// 0.59.34 (Ayden 2026-11-20: "finished bottoms on the uppers... laminate the bottoms during the process... charge for the laminate
// paper cost plus labor"): a wall cabinet set to Laminated bottom (Settings › Construction, or the cabinet) pays the laminate
// for its bottom by the sq ft, with the sheet's waste, plus labor each. The bottom is still cut from the cabinet material.
// A cabinet with a finished exterior already has its bottom cut from the Finish material, so it is not charged again.
function lamBottomOf(c) {
  if (c.cat !== 'Wall' || c.moz || c.made || effParams(c).lamBottom !== 'on' || (typeof finExterior === 'function' && finExterior(c))) return 0;
  const b = buildParts(c).parts.find(pt => pt.cabId === c.id && pt.name === 'Bottom'); return b ? b.L * b.W * (b.qty || 1) / 144 : 0;
}
const FRONT_KINDS = ['door', 'drawerFront', 'frame'];
// A cabinet whose door template's doors are bought (Bywater...): its front parts are not cut in the shop.
const frontBought = c => { const f0 = computeFronts(c).find(f => f.type !== 'open'), ds = f0 && frontStyle(c, f0).ds; return !!(ds && (ds.bought || ds.source === 'buyout')); };
// One door or front: its size times the style's price per sq ft (from the door library, or this job's own) plus material.
// 0.55.34 (Ayden 2026-11-11): the style's Minimum per front ($20 by default) is a floor under that whole price, so a tiny
// front that would cost next to nothing costs the minimum. Before, the minimum replaced the labor and material went on top.
/* ---------- Buyout doors priced by wood (0.64.108, Ayden 2026-12-01: "the wood type changes costs dramatically",
   "we can sync it with our finish so we know what type of wood to test the prices for"). What the door maker charges
   for one front in each wood, read from Bywater's and Lewis's order pages on 2026-12-01 (unsaved orders, never sent):
   Bywater Engineered Panel 3/4 with a 1/4 veneer panel (P4 flat), 2 1/2 stiles and rails, SR3 Square (shaker) or SR4 Bevel
   (shaker bevel), no edge, no boring; Bywater Hardwood Slab (horizontal grain, no edge); Lewis solid wood Door
   (118) Double flat top arch or (114) Square with a (P 1) Dropped scoop panel and (C) Square sticking; Lewis Drawer Front - Slab
   (E 4) Square. Each wood is [per front, per sq ft, minimum] fitted to 9 door sizes (15x30 up to 24x60; Bywater within 3%,
   Lewis within 7%) or 13 slab sizes; a fourth number means fronts up to that many sq ft cost the minimum (Lewis slabs).
   The wood is the front's material, which is the finish picked for the job, room or cabinet. Markup (Insurance, Retail,
   High-end) goes on top as for every door. ---------- */
const DOOR_WOODS = [['red oak', 'Red oak'], ['rift red oak', 'Rift red oak'], ['white oak', 'White oak'], ['rift white oak', 'Rift white oak'], ['rustic white oak', 'Rustic white oak'],
  ['maple', 'Maple'], ['paint grade maple', 'Maple (paint grade)'], ['alder', 'Alder'], ['rustic alder', 'Rustic alder'], ['walnut', 'Walnut'], ['cherry', 'Cherry'], ['hickory', 'Hickory']];
const DOOR_WOOD_COST = {
  'bw-shaker': { 'red oak': [12.53, 9.72, 42.74], 'white oak': [27.28, 11.44, 63.54], 'rift white oak': [49.44, 12.43, 89.5], 'rustic white oak': [13.17, 10.13, 44.75], 'maple': [16.18, 10.44, 48.86], 'paint grade maple': [13.54, 7.87, 37.64], 'alder': [16.59, 10.78, 50.4], 'rustic alder': [7.89, 9.22, 36.31], 'walnut': [46.15, 11.59, 83.36], 'cherry': [14.04, 10.1, 45.53], 'hickory': [13.25, 10.39, 45.67], 'rift red oak': [21.04, 11.94, 58.79] },
  'bw-bevel': { 'red oak': [13.03, 9.72, 43.24], 'white oak': [27.78, 11.44, 64.04], 'rift white oak': [49.94, 12.43, 90], 'rustic white oak': [13.67, 10.13, 45.25], 'maple': [16.68, 10.44, 49.36], 'paint grade maple': [14.04, 7.87, 38.14], 'alder': [17.09, 10.78, 50.9], 'rustic alder': [8.39, 9.22, 36.81], 'walnut': [46.65, 11.59, 83.86], 'cherry': [14.54, 10.1, 46.03], 'hickory': [13.75, 10.39, 46.17], 'rift red oak': [21.54, 11.94, 59.29] },
  'bw-slab': { 'red oak': [5.19, 12.94, 19.72], 'white oak': [16.85, 8.8, 28.11], 'rift white oak': [30.88, 11.09, 46.08], 'rustic white oak': [4.08, 12.77, 18.31], 'maple': [5.75, 13.04, 20.45], 'paint grade maple': [4.69, 12.87, 19.09], 'alder': [12.35, 5.04, 19.08], 'rustic alder': [0.9, 12.25, 14.23], 'walnut': [25.98, 5.46, 34.58], 'cherry': [5.23, 12.95, 19.78], 'hickory': [6.42, 8.31, 16.07], 'rift red oak': [11.96, 8, 21.85] },
  'lw-arch': { 'red oak': [24.84, 15.2, 70.6], 'white oak': [21.69, 22.31, 90.33], 'rift white oak': [37.27, 34.32, 144.59], 'rustic white oak': [22.67, 14.82, 67.21], 'maple': [23.41, 17.47, 76.46], 'paint grade maple': [17.71, 12.94, 56.17], 'alder': [21.35, 14.2, 63.88], 'rustic alder': [23.28, 11.05, 55.68], 'walnut': [20.88, 26.77, 103.9], 'cherry': [22.28, 15.33, 68.44], 'hickory': [21.47, 13.57, 61.97], 'rift red oak': [18, 16.08, 66.59] },
  'lw-square': { 'red oak': [17.44, 15.2, 63.2], 'white oak': [14.3, 22.31, 82.93], 'rift white oak': [29.88, 34.32, 137.19], 'rustic white oak': [15.27, 14.82, 59.81], 'maple': [16, 17.47, 69.06], 'paint grade maple': [10.31, 12.94, 48.77], 'alder': [13.96, 14.2, 56.48], 'rustic alder': [15.88, 11.05, 48.28], 'walnut': [13.48, 26.77, 96.5], 'cherry': [14.88, 15.33, 61.04], 'hickory': [14.07, 13.57, 54.57], 'rift red oak': [10.6, 16.08, 59.19] },
  'lw-slab': { 'red oak': [19.12, 11.37, 20.04, 2], 'white oak': [33.13, 11.37, 26.76, 2], 'rift white oak': [57.95, 11.37, 44.09, 2], 'rustic white oak': [16.73, 11.37, 18.19, 2], 'maple': [23.42, 11.37, 20.96, 2], 'paint grade maple': [10.29, 11.38, 15.6, 2], 'alder': [13.49, 11.37, 18.07, 2], 'rustic alder': [10.04, 11.37, 15.97, 2], 'walnut': [37.1, 11.37, 30.83, 2], 'cherry': [17.8, 11.38, 18.81, 2], 'hickory': [13.49, 11.37, 16.65, 2], 'rift red oak': [16.53, 11.37, 19.42, 2] },
};
const DOOR_WOOD_TABLES = [{ v: 'bw-shaker', l: 'Bywater shaker (SR3 Square)' }, { v: 'bw-bevel', l: 'Bywater shaker bevel (SR4 Bevel)' }, { v: 'bw-slab', l: 'Bywater hardwood slab' },
  { v: 'lw-arch', l: 'Lewis (118) double flat top arch' }, { v: 'lw-square', l: 'Lewis (114) square' }, { v: 'lw-slab', l: 'Lewis slab drawer front' }];
// The wood of a material, by its name (or its wood for solid stock): '' for MDF, HDM, melamine and anything not on the list.
function doorWoodKey(m) {
  if (!m) return '';
  const n = `${m.wood || ''} ${m.name || ''}`.toLowerCase();
  // Melamine and laminates with a wood name ("Battle Creek Oak TFM") are not that wood.
  if (/\b(mdf|hdf|hdm|melamine|laminate|thermofoil|tfm|tfl|lpl|hpl|plam|thermo-?fused)\b/.test(n) || /melamine|laminate/i.test(m.group || '')) return '';
  // 0.64.718 (Ayden 2026-12-28 "yes": Covered Bridge's "Ash Veneer 3/4 (W2 vanity, stained walnut on ash)" was priced as walnut):
  // a stain's name is a colour, not the wood ("stained walnut", "walnut stain"), so it is taken out first; ash has no door
  // maker list, so an ash front keeps its style's own price.
  // "stained walnut on ash" = ash; "walnut stain" = a colour; "stained maple" stays maple.
  const w = n.replace(/\bstain(?:ed)?\s+[a-z ]+?\s+on\s+([a-z]+)/g, ' $1').replace(/\b[a-z]+\s+stain\b/g, ' ');
  if (/\bash\b/.test(w)) return '';
  return doorWoodOf(w);
}
function doorWoodOf(n) {
  if (/walnut/.test(n)) return 'walnut';
  if (/cherry/.test(n)) return 'cherry';
  if (/hickory/.test(n)) return 'hickory';
  if (/alder/.test(n)) return /rustic|knotty/.test(n) ? 'rustic alder' : 'alder';
  if (/maple/.test(n)) return /paint|soft/.test(n) ? 'paint grade maple' : 'maple';
  if (/oak/.test(n)) return /white/.test(n) ? (/rustic/.test(n) ? 'rustic white oak' : /rift|qtr|quarter/.test(n) ? 'rift white oak' : 'white oak') : /rift/.test(n) ? 'rift red oak' : 'red oak';
  return '';
}
// Which door maker price list a front uses. Style field woodCost: '' (Auto) | 'off' (the style's own price) | a list above.
// Auto: bought fronts only (not Bywater melamine, which has its own price). Lewis styles (vendor Lewis) use Lewis, else Bywater;
// a slab, or a front too small for its frame (ds._flat, from frontStyle), is a slab; bevel sticking uses the bevel list.
function doorWoodTable(ds) {
  if (!ds || ds.woodCost === 'off' || ds.bought) return '';
  const own = DOOR_WOOD_COST[ds.woodCost] ? ds.woodCost : '';
  if (!own && ds.source !== 'buyout') return '';
  const lewis = own ? own.startsWith('lw') : /lewis/i.test(ds.vendor || ''), flat = ds.type === 'slab' || !!ds._flat;
  if (flat) return lewis ? 'lw-slab' : 'bw-slab';
  if (own) return own;
  if (lewis) return ds.arch ? 'lw-arch' : 'lw-square';
  return ds.insideProfile === 'bevel' || /bevel/i.test(ds.bwSR || '') ? 'bw-bevel' : 'bw-shaker';
}
// One front's cost from its door maker in its wood, or null (no list, a wood not on it, or the job's own price on this style).
function doorWoodCost(ds, sq, w, h) {
  const table = doorWoodTable(ds); if (!table) return null;
  if (typeof jobOver === 'function' && ovTyped(jobOver('door', ds.id).rate)) return null;
  const wood = doorWoodKey(typeof mat === 'function' ? mat(ds.mat) : null), r = wood && DOOR_WOOD_COST[table][wood];
  if (!r) return null;
  // 0.64.286: every opening see-through = the door maker's frame cut for glass (glassPrepCost), not their panel door.
  const gp = w > 0 && h > 0 ? glassPrepCost(table, wood, ds, w, h) : null; if (gp) return gp;
  const [each, rate, min, flatTo] = r, total = flatTo && sq <= flatTo ? min : Math.max(min, each + sq * rate);
  return { table, wood, each, rate, min, total: Math.round(total * 100) / 100 };
}
/* 0.64.286 (Ayden 2026-12-07: "have it read bywater to add all the shapes and prices and cutouts for glass, same thing for lewis").
   Read from their order pages 2026-12-07 (prices replayed on unsaved orders, nothing saved). Neither sells the glass: they send
   the frame cut for glass (a rabbet behind each opening) and the glass is bought here at the Glass and inserts rates.
   Bywater "Glass Ready" (product 167): each + sq ft x rate, never under the minimum, by wood; SR4 bevel +$0.50 like their shaker;
   "Glass Ready - Mullions" (178, 3/4" or 1" square mullions, any number of lites) +$21. No shaped tops on their glass doors.
   Lewis "Door - Glass Prepped" (454): every wood is the same price curve moved up or down: base + $0.296 per inch of width + height
   up to 3 1/3 sq ft, then $11.53 + $0.345 per inch; door style (114) Square, (112) Cathedral, (115) Roman, (117) Flat top arch
   +$3.70, (113) Double cathedral, (116) Double Roman, (118) Double flat top arch +$7.40 (top and bottom). "Door - Mullion - Glass
   Prepped" (788, square 3/4" mullions): +$27.46, then +$1.23 for each lite past 4; profiled mullions +$6.17, X pattern +$51.80. */
const GLASS_PREP = {
  bw: { l: 'Bywater Glass Ready', mullion: 21, bevel: 0.5,
    woods: { 'red oak': [20.78, 6.99, 41.72], 'rift red oak': [32.03, 6.99, 52.97], 'white oak': [38.32, 6.99, 59.26], 'rift white oak': [63.2, 6.99, 84.14], 'rustic white oak': [21.85, 6.99, 42.79], 'maple': [25.39, 6.99, 46.33], 'paint grade maple': [20.16, 6.99, 41.09], 'alder': [26.15, 6.99, 47.08], 'rustic alder': [15.29, 6.99, 36.23], 'walnut': [58.86, 6.99, 79.8], 'cherry': [22.76, 6.99, 43.7], 'hickory': [22.17, 6.99, 43.11] } },
  lw: { l: 'Lewis Door - Glass Prepped', small: 0.296, bigFrom: 3.5, bigAdd: 11.53, big: 0.345, top: 3.7, both: 7.4, mullion: 27.46, perLite: 1.23, litesIn: 4,
    woods: { 'red oak': 41.11, 'rift red oak': 37.1, 'white oak': 60.84, 'rift white oak': 115.1, 'rustic white oak': 37.72, 'maple': 46.97, 'paint grade maple': 26.68, 'alder': 34.39, 'rustic alder': 26.19, 'walnut': 74.41, 'cherry': 38.95, 'hickory': 32.48 } },
};
// Lewis's glass door shapes (their door styles) for an opening shape or rail arch: '' square, 1 = shaped top, 2 = top and bottom.
const LEWIS_GLASS_SHAPES = { '': '(114) Square', cathedral: '(112) Cathedral', arch: '(115) Roman', flattop: '(117) Flat top arch', flattop2: '(118) Double flat top arch' };
// A framed front whose every opening is see-through (glass, mesh, cane, open): the door maker sends it cut for glass.
// { lites, wide, high, shape ('' | arch | cathedral | flattop | flattop2), ends (0, 1 or 2 shaped rails) } or null.
function glassPrepOf(ds, w, h) {
  if (!ds || ds.type === 'slab' || ds._flat || !(w > 0 && h > 0) || typeof doorLayout !== 'function') return null;
  let lay; try { lay = doorLayout(ds, w, h, true); } catch (_) { return null; }
  if (!lay.fields.length || !lay.fields.every(fl => seeThruPt(fl.pt))) return null;
  const ra = typeof railArchOf === 'function' ? railArchOf(ds) : '', cs = ds.cutShape === 'arch' || ds.cutShape === 'cathedral' ? ds.cutShape : '';
  const m = typeof doorMids === 'function' ? doorMids(ds, w, h) : { nR: 0, nS: 0 };
  return { lites: lay.fields.length, wide: m.nS + 1, high: m.nR + 1, shape: ra || cs, ends: ra === 'flattop2' ? 2 : ra || cs ? 1 : 0, odd: !!ds.cutShape && !cs };
}
// The door maker's price of a bought front cut for glass, in its wood (table = the front's solid list), or null.
function glassPrepCost(table, wood, ds, w, h, g0) {
  const g = g0 || glassPrepOf(ds, w, h); if (!g) return null;
  const sq = w * h / 144;
  if (/^bw-(shaker|bevel)$/.test(table)) {
    const P = GLASS_PREP.bw, r = P.woods[wood]; if (!r) return null;
    const [each, rate, min] = r, total = Math.max(min, each + sq * rate) + (table === 'bw-bevel' ? P.bevel : 0) + (g.lites > 1 ? P.mullion : 0);
    return { table: 'bw-glass', wood, each, rate, min, total: Math.round(total * 100) / 100, glass: g, shapeIn: false };
  }
  if (/^lw-(arch|square)$/.test(table)) {
    const P = GLASS_PREP.lw, base = P.woods[wood]; if (base == null) return null;
    const wh = w + h, size = sq < P.bigFrom ? wh * P.small : P.bigAdd + wh * P.big;
    const total = base + size + (g.ends === 2 ? P.both : g.ends ? P.top : 0) + (g.lites > 1 ? P.mullion + P.perLite * Math.max(0, g.lites - P.litesIn) : 0);
    return { table: 'lw-glass', wood, each: base, rate: 0, min: 0, total: Math.round(total * 100) / 100, glass: g, shapeIn: !!g.shape };
  }
  return null;
}
// Door style editor: the door maker's cost of a 15 x 30 door and a 24 x 6 drawer front in each wood, the job's finishes first.
function doorWoodNote(d) {
  const t = doorWoodTable({ ...d, source: 'buyout', _flat: 0 }); if (!t) return '';
  const st = doorWoodTable({ ...d, source: 'buyout', _flat: 1 }), cost = (tb, k, sq) => { const r = DOOR_WOOD_COST[tb][k]; if (!r) return null; const [e, rt, mn, ft] = r; return ft && sq <= ft ? mn : Math.max(mn, e + sq * rt); };
  const fins = new Map(); (S.finishes || []).forEach(f => { const k = doorWoodKey(mat(f.front)); if (k && !fins.has(k)) fins.set(k, f.name); });
  const rows = DOOR_WOODS.slice().sort((a, b) => (fins.has(b[0]) - fins.has(a[0]))).map(([k, l]) => {
    const r = DOOR_WOOD_COST[t][k]; if (!r) return '';
    const dr = t === st ? '' : cost(st, k, 1);
    const gl = glassPrepCost(t, k, d, 15, 30, { lites: 1, ends: t === 'lw-arch' ? (d.arch === 'flattop' ? 1 : 2) : 0 });
    return `<tr${fins.has(k) ? ' class="hl"' : ''}><td>${esc(l)}${fins.has(k) ? ` <span class="muted">(${esc(fins.get(k))})</span>` : ''}</td><td class="n">${money(r[0])}</td><td class="n">${money(r[1])}</td><td class="n">${money(r[2])}</td><td class="n">${money(cost(t, k, 15 * 30 / 144))}</td>${t === st ? '' : `<td class="n">${dr == null ? '' : money(dr)}</td>`}<td class="n">${gl ? money(gl.total) : ''}</td></tr>`;
  }).join('');
  const lbl = v => (DOOR_WOOD_TABLES.find(x => x.v === v) || {}).l || v;
  return `<div class="note">Bought fronts cost the door maker's price for the front's wood (the finish picked), before markup: per front + size × per sq ft, never under the minimum. Doors: ${esc(lbl(t))}${t === st ? '' : `; fronts too short for the frame: ${esc(lbl(st))}`}. Read from the door maker's order page 2026-12-01. Woods not listed, MDF and HDM use the prices above. A front with glass (or mesh, cane, nothing) in every opening is the door maker's frame cut for glass instead (${t.startsWith('lw') ? 'Lewis Door - Glass Prepped, read 2026-12-07: cathedral, Roman and arch tops +$3.70, top and bottom +$7.40, mullions +$27.46 and $1.23 a lite past 4' : 'Bywater Glass Ready, read 2026-12-07: mullions +$21, no shaped tops'}); the glass is added at the Glass and inserts rates.</div>
    <div class="tscroll"><table class="t"><thead><tr><th>Wood</th><th class="r">Per front</th><th class="r">Per sq ft</th><th class="r">Minimum</th><th class="r">15 × 30 door</th>${t === st ? '' : '<th class="r">24 × 6 slab front</th>'}<th class="r">15 × 30 cut for glass</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
/* 0.64.280: what fills a front's see-through openings (glass, mesh, cane) is bought per sq ft of the opening, and each shaped
   opening (arch, circle, your own points...) adds a cutting charge. From Settings › Shop › Glass and inserts. It goes into the
   front's material (bought), so the shop's markup works on it like the door's. */
function inlayCost(ds, w, h, shapeIn) {
  if (!ds || ds.type === 'slab' || ds._flat || !(w > 0 && h > 0) || typeof doorLayout !== 'function') return 0;
  let lay; try { lay = doorLayout(ds, w, h, true); } catch (_) { return 0; }
  const sv = k => typeof shopVal === 'function' ? shopVal(k) : undefined;
  return lay.fields.reduce((t, fl) => {
    const a = (fl.x1 - fl.x0) * (fl.z1 - fl.z0) / 144, rate = INLAYS[fl.pt] ? +(sv('inlay_' + fl.pt) ?? INLAYS[fl.pt].rate) || 0 : 0;
    // A shape the door maker cuts in their price (Lewis's cathedral, Roman and arch tops) has no shop cutting charge.
    return t + a * rate + (fl.out && !fl.arch && !shapeIn ? +(sv('cutShapeEach') ?? 15) || 0 : 0);
  }, 0);
}
function priceFront(ds, sq, ps, w, h) {
  if (!(w > 0 && h > 0)) w = h = Math.sqrt(sq * 144);
  const p = priceFront0(ds, sq, ps, w, h), add = inlayCost(ds, w, h, !!(p.wood && p.wood.shapeIn));
  return add ? { ...p, material: p.material + add, total: p.total + add, inlay: add } : p;
}
function priceFront0(ds, sq, ps, w, h) {
  // A front bought in its material (Bywater 5 Piece Melamine): a price per piece, per sq ft and per foot around the edge,
  // plus each panel past the first. Without the size, the front is taken as square.
  // The Bywater 5 piece melamine shaker style carries its own numbers (bwEach, bwSq, bwFt, bwPanelAdd, bwSheetSq).
  const bm = ds.bought === 'style' ? { doorEach: ds.bwEach, doorSq: ds.bwSq, doorFt: ds.bwFt, doorPanel: ds.bwPanelAdd, sheetSq: ds.bwSheetSq } : ds.bought && boughtMat(ds.bought);
  if (bm) {
    if (!(w > 0 && h > 0)) w = h = Math.sqrt(sq * 144);
    const fr = typeof doorMids === 'function' && ds.type !== 'slab' ? doorMids(ds, w, h) : { nR: 0, nS: 0 }, extra = (fr.nR + 1) * (fr.nS + 1) - 1;
    const labor = (+bm.doorEach || 0) + sq * (+bm.doorSq || 0) + 2 * (w + h) / 12 * (+bm.doorFt || 0) + Math.max(0, extra) * (+bm.doorPanel || 0);
    // Special order colors: Bywater adds the full sheets of that color, so the sheet's cost per sq ft (with waste) goes on top.
    const material = bm.sheetSq != null ? sq * (+bm.sheetSq || 0) * (1 + (+((ps || {}).materials || {}).waste || 0) / 100) : bm.doorSpecial ? sq * matSqIn(bm, ps) * 144 : 0;
    return { labor, material, total: labor + material };
  }
  // 0.64.108: a bought wood front costs what its door maker charges for that wood (doorWoodCost), all of it bought cost.
  const wc = doorWoodCost(ds, sq, w, h);
  if (wc) { const total = wc.total + (ds._extraMids | 0) * (+ds.midAdd || 0); return { labor: 0, material: total, total, bought: true, wood: wc }; }
  // 0.63.35: each mid stile or rail added past the style's own (split rules or the Face tab) adds the style's Each extra mid.
  // 0.64.52 (Ayden 2026-11-30: "try to get an accurate sqft cost" from Lewis): a style can also carry a charge per front
  // (Per front), like a door maker's price: each + size x rate + material, never under the minimum.
  const material = sq * doorMatRate(ds, ps), total = Math.max(doorMin(ds), (+ds.each || 0) + sq * doorRate(ds) + material) + (ds._extraMids | 0) * (+ds.midAdd || 0);
  return { labor: total - material, material, total };
}
// Material cost per square foot of door: the style's own number (what a buyout door costs you, say),
// or else its material's sheet price spread over the sheet, plus waste.
function doorMatRate(ds, ps) {
  if (ds.matCost !== '' && ds.matCost != null && isFinite(+ds.matCost)) return +ds.matCost;
  const m = mat(ds.mat); if (!m) return 0;
  return matSqIn(m, ps) * 144;
}

/* ---------- Prices kept in the libraries, with this job's own where it has one ---------- */
// S.job.priceOver = { door: { <style id>: { rate } }, mat: { <material id>: { cost } }, ins: { <insert type>: { each, per } } }
const jobOver = (g, id) => ((S.job.priceOver || {})[g] || {})[id] || {};
const pick = (o, k, v) => o[k] !== '' && o[k] != null && isFinite(+o[k]) ? +o[k] : +v || 0;
const doorRate = ds => pick(jobOver('door', ds.id), 'rate', ds.rate);
// 0.64.380 (Ayden 2026-12-13: "the $20 minimum per front ... set in the door setting as a minimum cost if they want it, a
// turn on option"): a shop style's Minimum per front counts only with its switch on (minOn). A bought front's minimum is
// the door maker's own price, so it always counts.
const doorMin = ds => ds.minOn || ds.source === 'buyout' ? +ds.min || 0 : 0;
const matCost = m => { const q = quarterGuess(m, matCost); return pick(jobOver('mat', m.id), 'cost', q != null ? q : m.cost); };
// 0.64.98 (Ayden 2026-11-30: "i need a library option where i can edit that and have it change all jobs, i should also be
// able to change it per job as well"): the price sheets (Insurance, Retail, High-end) are the shop's price library
// (Libraries › Prices, or Pricing › Edit prices › Shop prices). A job can put its own number on any price of its sheet
// (Pricing › Edit prices › This job only), kept on the job as S.job.priceOver.sheet = { '<path in the sheet>': { <field>: n } }
// ('_' is the sheet itself: markup, tax). Blank = the shop price. jobSheet(ps) is the sheet with this job's numbers on it;
// a job with none is priced from the sheet itself, exactly as before.
const ovTyped = v => v !== '' && v != null && isFinite(+v);
const jobSheetOv = () => (S && S.job && (S.job.priceOver || {}).sheet) || {};
const jobOvVal = (gp, k) => (jobSheetOv()[gp] || {})[k];
function jobSheet(ps) {
  if (!ps || ps._job) return ps;
  const ent = Object.entries(jobSheetOv()).filter(([, o]) => o && Object.values(o).some(ovTyped));
  if (!ent.length) return ps;
  const e = JSON.parse(JSON.stringify(ps));
  ent.forEach(([gp, o]) => {
    const t = gp === '_' ? e : gp.split('.').reduce((a, k) => (a[k] = a[k] && typeof a[k] === 'object' ? a[k] : {}), e);
    Object.entries(o).forEach(([k, v]) => { if (ovTyped(v)) t[k] = +v; });
  });
  Object.defineProperty(e, '_job', { value: ps });
  return e;
}
// How many prices this job has of its own: sheet prices, door styles, materials, inserts and its countertop $/sq ft.
function jobOvCount() {
  const po = S.job.priceOver || {}, n = o => Object.values(o || {}).filter(x => x && Object.values(x).some(ovTyped)).length;
  const sheet = Object.values(po.sheet || {}).reduce((a, o) => a + Object.values(o || {}).filter(ovTyped).length, 0);
  return sheet + n(po.door) + n(po.mat) + n(po.ins) + (ovTyped(S.job.topSq) ? 1 : 0);
}
// 0.64.181 (Ayden 2026-12-03: "when i change the price on a job it changes it for all jobs and screws up my pricing, thats why
// i wanted the price library to be seperate"): inside a job every price box (Quote's percents, Edit prices, Profit, the cabinet
// editor's own price, paint surfaces) is that job's own number, S.job.priceOver.sheet. Only Libraries › Prices changes a level.
// ref: psh:<sheet> or pshp:<sheet>:<path>, as the boxes are drawn; v: the number (or '' to go back to the level's).
function jobPriceSet(ref, field, v) {
  if (priceLock()) { flash('This job\'s prices are locked. Unlock them on Pricing to change them.'); renderPricing(); return; }
  const k = ref.split(':')[0], gp = k === 'psh' ? '_' : ref.split(':').slice(2).join(':');
  if (k === 'inst' || k === 'instp') { flash('Installer prices change for every job: edit them in Libraries › Prices.'); renderPricing(); return; }
  if (typeof v === 'boolean') v = v ? 1 : 0;
  if (v !== '' && !ovTyped(v)) { flash('Names change for every job: edit them in Libraries › Prices.'); renderPricing(); return; }
  mutate(() => {
    const o = (S.job.priceOver = S.job.priceOver || {}), sh = (o.sheet = o.sheet || {});
    if (v === '') { if (sh[gp]) { delete sh[gp][field]; if (!Object.keys(sh[gp]).length) delete sh[gp]; } }
    else (sh[gp] = sh[gp] || {})[field] = +v;
  });
}
// Lock: a copy of the job's price level with its own prices in, the installers, and the total it came to.
/* 0.64.611 (Ayden 2026-12-19: "argyle got more expensive again, i already sent the estimate off at like 69 something", after
   "i locked her price"): a lock kept the price level and installers, but price rules in the code still moved a locked job.
   0.64.615 (Ayden 2026-12-19: "if the price is locked the price is locked and can not be changed at all it will not show any
   difference what so ever unless it is unlocked"): a locked job shows its locked total, whatever changes: the drawing, the
   code's price rules, settings. Whatever the job would come to now, the difference is taken into the subtotal (q.lockAdj), so
   the total, room prices, the quote and print pages all add up to the locked price, and no other number is shown. Only
   Unlock lets it change. What if options and ghost plans keep their own differences: they get the same amount added, worked
   out on the job without them (LOCK_HOLD, WI_DEPTH in wiTry). */
let LOCK_HOLD = null, WI_DEPTH = 0;
function lockHoldAdj(raw) {
  const L = priceLock(); if (!L || !(typeof L.total === 'number')) { LOCK_HOLD = null; return 0; }
  const trying = WI_DEPTH > 0 || (typeof topTry !== 'undefined' && topTry) || (typeof gplTry !== 'undefined' && gplTry);
  if (!trying || !LOCK_HOLD) LOCK_HOLD = { d: Math.round((L.total - raw) * 100) / 100 };
  return LOCK_HOLD.d;
}
function lockJobPrices() {
  if (priceLock()) return;
  const ps = priceSheet(), sh = JSON.parse(JSON.stringify(jobSheet(ps))), q = priceJob(ps);
  mutate(() => { S.job.priceLock = { at: new Date().toISOString(), name: ps.name, ps: sh, inst: JSON.parse(JSON.stringify(INSTALLERS)), total: Math.round(q.total * 100) / 100, withAdds: Math.round((q.withAdds ?? q.total) * 100) / 100 }; });
  flash(`Prices locked at ${money(q.total)}. Library changes no longer reach this job.`);
}
function unlockJobPrices() {
  const L = priceLock(); if (!L) return;
  if (ui.unlockAsk !== true) { ui.unlockAsk = true; renderPricing(); return; }
  ui.unlockAsk = false;
  mutate(() => { delete S.job.priceLock; });
  flash(`Unlocked: priced on the ${PRICES.some(p => p.id === S.job.priceSheet) ? (PRICES.find(p => p.id === S.job.priceSheet).name) : 'shop'} level again`);
}
// The bar over Pricing: locked or not, and what the job came to when it was locked.
function lockBar(q) {
  const L = priceLock();
  if (!L) return `<div class="prx-lock"><span>${icon('tag')}Prices follow the <b>${esc(priceSheet().name)}</b> level in Libraries › Prices, with this job's own prices on top.</span><button class="btn sm" data-act="ps-lock" title="Copy this job's prices into the job so nothing in the libraries can change them">${icon('lock')}Lock job pricing</button></div>`;
  const when = new Date(L.at), drift = '';   // 0.64.615: a locked price shows no other number (lockHoldAdj)
  return `<div class="prx-lock on"><span>${icon('lock')}<b>Prices locked</b> ${isNaN(when) ? '' : when.toLocaleDateString()} at ${money(L.total)} (${esc(L.name || 'price level')}). Nothing changes this price until you unlock it.${drift}</span><button class="btn sm${ui.unlockAsk ? ' danger' : ''}" data-act="ps-unlock">${icon('undo')}${ui.unlockAsk ? 'Click again to unlock' : 'Unlock'}</button></div>`;
}
// 0.64.542: this part is a cabinet's picked back that a Leave out What if being tried takes off the job (whatif.js).
const wiOutBackPart = (c, pt) => !!(c && c.wiOutBack && c.backMat && pt && pt.mat === c.backMat && pt.kind === 'back' && typeof wiOutTry !== 'undefined' && wiOutTry && wiOutTry.has(c.wiOutBack));
// One part's material price, for the cabinet's Materials: { mat (gets the materials markup), flat (added as is) }.
// 0.64.327/328: a sheet with No materials markup (m.noMark) goes in flat; its Extra per sq ft (m.addSq) is on the part's face.
// 0.64.494 (Ayden 2026-12-16, T&G backs: "i want to make money from those", "it needs a cost to actually supply and install it,
// there is a chance i dont supply it and just install"): m.addSq is the sheet's labor per sq ft to supply and install it,
// m.instSq its labor per sq ft to install it only. A cabinet whose picked back the owner supplies (c.backOwner) pays no
// material for that back, only the install-only labor.
// 0.64.580 (Ayden 2026-12-18, T&G "priced at linear foot", "4\" strips"): a material bought as boards (m.lfCost $ per
// linear foot, m.boardW wide) costs the boards the part takes: rows across its width, rounded up, each its full length, plus
// the material's waste. Null for a material priced by the sheet.
function boardFt(pt, m) {
  const lf = +(m && m.lfCost) || 0, bw = +(m && m.boardW) || 0; if (!(lf > 0 && bw > 0)) return null;
  const rows = Math.ceil(((+pt.W || 0) - 0.01) / bw), ft = rows * (+pt.L || 0) / 12 * (pt.qty || 1);
  return { rows, ft, cost: ft * lf };
}
// 0.64.580 (Ayden 2026-12-18, Covered Bridge pantry: "it does only run between the top and bottom oak boards"): a board-priced
// back (T&G) runs only between the pieces added flat across its face (Part editor › Added parts laid on the front, at least
// 90% of the back's width, like the 4" oak boards at the top and bottom of #514/#518), so their height comes off the length
// of every board. The back as cut and drawn is unchanged.
function backCovered(pt, c) {
  if (!c || pt.kind !== 'back' || !Array.isArray(c.addParts)) return 0;
  const vx = x => { const r = typeof peNum === 'function' ? peNum(x, {}) : +x; return isFinite(r) ? r : +x || 0; };
  return c.addParts.reduce((a, q) => q && q.pos && q.pos.face === 'front' && q.mat !== pt.mat && vx(q.L) >= 0.9 * (+pt.W || 0) ? a + vx(q.W) * (+q.qty || 1) : a, 0);
}
const boardCost = (pt, m, ps, c) => {
  const cov = boardFt(pt, m) ? backCovered(pt, c) : 0, b = boardFt(cov ? { ...pt, L: Math.max(0, (+pt.L || 0) - cov) } : pt, m);
  return b ? b.cost * (1 + matWaste(m, ps) / 100) : null;
};
function partMatPx(pt, m, ps, c) {
  const sf = pt.L * pt.W * (pt.qty || 1) / 144;
  // 0.64.542: a back left out by a What if being tried (Leave out, whatif.js): by others, nothing on this job.
  if (wiOutBackPart(c, pt)) return { mat: 0, flat: 0 };
  if (c && c.backOwner && c.backMat && pt.mat === c.backMat && pt.kind === 'back') return { mat: 0, flat: sf * (+m.instSq || 0) };
  const fold = thickShelfFold(pt, c);
  if (fold) return { mat: fold.sqIn * matSqIn(fold.m, ps), flat: 0 };
  const bc = boardCost(pt, m, ps, c), v = (bc != null ? bc : pt.L * pt.W * (pt.qty || 1) * matSqIn(m, ps, pt.L, pt.W)) + bandCost(pt) * (pt.qty || 1);
  const sfA = bc != null ? Math.max(0, (+pt.L || 0) - backCovered(pt, c)) * pt.W * (pt.qty || 1) / 144 : sf;
  return { mat: m.noMark ? 0 : v, flat: (m.noMark ? v : 0) + sfA * (+m.addSq || 0) };
}
// Dollars per square inch of a material, with the sheet's waste.
// 0.64.327 (Ayden 2026-12-10, T&G back: "15% waste seems heavy"): a sheet can have its own Waste % (m.waste,
// Libraries › Materials › Price and CNC); blank = the price sheet's Waste.
const matWaste = (m, ps) => m && m.waste !== '' && m.waste != null && isFinite(+m.waste) ? +m.waste : +((ps || {}).materials || {}).waste || 0;
// 0.64.335: given the part's size (L x W), a material with more than one sheet size is priced on the sheet the part is cut
// from (sheetFor, core.js); without it, or with one size, on the material's own sheet as before.
const matSqIn = (m, ps, L, W) => {
  // 0.64.390: a part longer than every listed sheet is priced on the 4 x 10 it is cut from (sheetBig, core.js).
  const s = L != null && typeof sheetFor === 'function' ? sheetFor(m, L, W) : null;
  return (s && s.i ? sheetCost(m, s, matCost(m)) / (s.w * s.l) : matCost(m) / (((m.sheetW || 49) * (m.sheetL || 97)) || 1)) * (1 + matWaste(m, ps) / 100);
};
const insLib = type => (S.insertPrices || {})[type] || {};
// 0.64.395: an insert as it is priced (insResolve, intlib.js): a Mozaik name saved as an Accessory is its library insert.
const insRes = it => typeof insResolve === 'function' ? insResolve(it) : it;
function insertPrice(it, xw) {
  it = insRes(it);
  if (it && it.type === 'other' && isApplianceName(it.name)) return 0;   // 0.64.386: the client's appliance (isApplianceName, core.js)
  const t = insertType(it.type), lib = insLib(t.id), o = jobOver('ins', t.id), n = t.fields.includes('n') ? Math.max(0, +it.n || 0) : 0;
  // A library product with its own price uses it in place of the insert's price.
  const x = (it.item && typeof intItem === 'function' && intItem(it.item)) || (it.type === 'other' && typeof intByName === 'function' && intByName(it.name)), own = x && x.price !== '' && x.price !== undefined && x.price !== null && !isNaN(+x.price);
  // 0.64.670: with Extra work on, a tray divider's pieces are priced by their shop work (xworkCab), not per piece.
  return (own ? +x.price : pick(o, 'each', lib.each)) + (xw && t.id === 'traydiv' ? 0 : n * pick(o, 'per', lib.per));
}
// 0.64.401 (Ayden 2026-12-14: "fillers that go above 100 as well go into a similar category where they need to be cut from
// 4x10 shets"): a filler with a part longer than its material's own sheet (cut from a 4 x 10, sheetFor) is charged like a
// tall panel (the Tall panel charge), not the Filler charge.
function fillerCharge(parts, ps, cat) {
  const big = parts.some(pt => { const m = mat(pt.mat), sh = m && sheetFor(m, pt.L, pt.W); return !!(sh && sh.i && sh.l > (+m.sheetL || 97) + 0.5); });
  return big ? Math.max(panelAdd(ps, 'Tall'), fillerAdd(ps, 'Tall')) : fillerAdd(ps, cat);
}
// 0.64.507 (Ayden 2026-12-17, Covered Bridge 2" tall filler at $150.99: "why is it priced as a panel ... just make it a
// category of pricing, so like base tall and wall ... a filler category sub category tall filler"): fillers are their own
// price category with a charge for each kind, Base filler, Wall filler and Tall filler (ps.fillerAdd, Edit prices › Fillers),
// on top of the filler's material and paint. It replaces the one Filler charge (adders.perFiller), which each level's three
// start from (fillerMigrate) and which a job's own typed Filler charge still beats a level's kind.
// Ayden 2026-12-17: "Tall fillers prob need to cost around 70": a typical tall filler (2" x 92" face, 3 1/2" return, MDF,
// painted one side) is about $31 in material and paint, so the Tall filler charge starts at $39 (about $70 in all).
// A filler longer than its sheet (cut from a 4 x 10) takes the larger of this and the Tall end panel charge.
const TALL_FILLER0 = 39;
const FILLER_CATS = [['Base', 'Base filler'], ['Wall', 'Wall filler'], ['Tall', 'Tall filler']];
// What kind of filler a piece is, by its size like panelCatOf: Tall from 60" up, Wall when it starts 30" or more off the
// floor or belongs to a wall cabinet, else Base. A filler inside a cabinet (fillersOf) is its cabinet's kind.
const fillerCatOf = c => (+(c || {}).h || 0) >= MOZ_PANEL_H || (c || {}).cat === 'Tall' ? 'Tall' : (+(c || {}).elev || 0) >= 30 || (c || {}).cat === 'Wall' ? 'Wall' : 'Base';
function fillerAdd(ps, cat) {
  const v = (ps.fillerAdd || {})[cat], jobOwn = typeof jobOvVal === 'function' && ps._job;
  // A job's own Filler charge typed before 0.64.507 stays its price for every kind until the job types a kind's own.
  if (jobOwn && !ovTyped(jobOvVal('fillerAdd', cat)) && ovTyped(jobOvVal('adders', 'perFiller'))) return +jobOvVal('adders', 'perFiller');
  return priceTyped(v) ? +v : +((ps.adders || {}).perFiller) || 0;
}
// 0.64.401 (Ayden 2026-12-14: "just talls get the 35"): an end panel's charge by its kind, Island panels their own (a sheet
// with no Island price yet charges them as Base).
const panelAdd = (ps, cat) => { const pa = ps.panelAdd || {}; return +(cat === 'Island' ? pa.Island ?? pa.Base : pa[cat === 'Wall' || cat === 'Tall' ? cat : 'Base']) || 0; };
// A piece standing on an island or peninsula line (an island wall, or a hidden wall drawn for it).
const onIsland = c => { const w = c && c.wall && typeof wall === 'function' && wall(c.wall); return !!(w && (w.island || w.hidden)); };
// The door style applied end panels are made and priced as: the job or room pick, or else the cabinet's own door.
// 0.59.22 (Ayden 2026-11-19: "applied end panels are usually flat slabs but if they want their door style... i would change it"):
// with no pick a panel is a flat slab (the door template's slab false front, else the first slab); 'same' = the door style.
function panelSlabId(t) { const ff = t && S.doorStyles.find(d => d.id === t.falseFront && d.type === 'slab'); return (ff || S.doorStyles.find(d => d.type === 'slab') || {}).id; }
// 0.64.376 (Ayden 2026-12-12, Argil (2); 0.64.374 did the Door style pick part): a panel or leg in the door style ('same') is in the style the doors really show, through
// styleFor (build.js) like every front: a What if on the doors and the job's Door style pick reach it. It was left on the
// template's own door, so Argil's white oak shaker job drew and ordered its end panels and island applied doors as painted
// MDF routed shaker, and a What if on the doors left those panels out of its price. A plain slab panel (no pick) stays a slab
// and a style picked by hand stays as picked (0.64.396: the Door style pick no longer swaps it). c: the cabinet,
// or none for a leg drawn in the room.
function panelDoorPick(id, t, cat, c) {
  const door = cat === 'Wall' && t.wallDoor ? t.wallDoor : t.door, sw = x => typeof styleFor === 'function' ? styleFor(c || null, 'door', '', x) : x;
  // 0.64.396 (Ayden 2026-12-14, Argil (2) #103: "i set it to slab and it didnt change the face"): a style picked for a panel
  // (on the panel, its room or the job) is the style it gets. The job's Door style pick (S.job.doorSwap) swaps the styles the
  // door templates give; it mapped the picked Slab to 5-piece shaker, so the panel drew, priced and ordered as shaker. Like the
  // plain slab panel with no pick, a picked style is not swapped.
  if (id && id !== 'same' && S.doorStyles.some(d => d.id === id)) return id;
  return id === 'same' ? sw(door) : panelSlabId(t) || sw(door);
}
function panelDoor(c) { return withFinish(doorStyle(panelDoorPick(cabSet(c, 'panelDoor'), doorTpl(cabSet(c, 'doorT')), c.cat, c)), c); }
// 0.63.22 (Ayden 2026-11-24: "when i change the applied panels to the door style panels arent changing"): how an end panel
// w deep and h tall looks in that style. framed = a frame and field wide and tall enough to show (else it draws as a slab).
// 0.63.35: end = which end of cabinet c the panel is on (its own mid stiles and rails, and island or not); a made panel
// product passes no end and keeps its own on itself. The style's split rules and those counts are worked in (splitDs).
const BASE_END_BOT_RAIL = 6;
function panelLook(c, w, h, ds, end) {
  ds = ds || panelDoor(c);
  const framed = ds.type !== 'slab' && w >= 2 * (+ds.stile || 0) + 2 && h >= 2 * (+ds.rail || 0) + 2;
  if (framed && typeof splitDs === 'function') { const k = panelSplitOf(c, end); ds = splitDs(ds, w, h, k.kind, k.man); }
  // 0.64.69 (Ayden 2026-11-30: "all my base end panels when they have a style other than slab have a 6\" bottom rail"):
  // a base end panel in a framed style gets a 6" bottom rail, unless the panel's own bottom rail is set by hand. A panel
  // product standing on the floor no taller than a base (an island end's applied door) counts as a base end.
  if (framed && c && (c.cat === 'Base' || (c.made && !(+c.elev > 1) && +c.h <= 42))) { const k = panelSplitOf(c, end); if (k.kind !== 'leg' && !(k.man && +k.man.rB > 0) && h >= BASE_END_BOT_RAIL + (+ds.rT || +ds.rail || 0) + 2) ds = { ...ds, rB: BASE_END_BOT_RAIL, botRail: BASE_END_BOT_RAIL }; }
  if (c && grainH(c)) ds = { ...ds, grainH: true };
  return { ds, framed };
}
// 0.63.35 (Ayden 2026-11-24: "this is on the island end panel so i cant add vertical stiles or extra rails"): a panel's own
// mid stiles and rails { S, R } and its kind for the split rules ('island' or 'panel'). A cabinet keeps them per end
// (c.pSplit.L / .R); a Base or Wall End Panel or Support Panel on itself (c.pSplit), and its Island end panel pick (c.islandP:
// true, false, or unset = on an island wall or named island).
function panelSplitOf(c, end) {
  if (!c) return { kind: 'panel', man: null };
  const w = c.wall && typeof wall === 'function' ? wall(c.wall) : null, onIsland = !!(w && (w.island || w.hidden));
  if (end === 'L' || end === 'R') return { kind: onIsland ? 'island' : 'panel', man: (c.pSplit || {})[end] || null };
  // 0.63.50: a panel product that is a leg (Mozaik's leg columns come in as panels) takes the leg rules.
  if (/\b(leg|column|post)s?\b/i.test(c.name || '')) return { kind: 'leg', man: c.pSplit || null };
  const ip = c.islandP, isl = ip === true || ip === '1' ? true : ip === false || ip === '0' ? false : onIsland || /island/i.test(c.name || '');
  // 0.64.70 (Ayden 2026-11-30: "cant adjust the bottom of base panels when there are no stiles, i can input a size but nothing
  // changes"): the panel's own stile, rail and opening sizes count too, not only a mid stile or rail count.
  return { kind: isl ? 'island' : 'panel', man: c.pSplit && Object.keys(c.pSplit).length ? c.pSplit : null };
}
// 0.63.22 (Ayden 2026-11-24: "if the panels have door styles and the materials not hdm they need to be buyout doors",
// "we only make hdm doors in house"): an end panel in a framed door style is made in the shop only from HDM. In any other
// material (maple, alder...), or in a buyout style, it is ordered from the door maker: not cut, on the door order, priced
// as a front of that style. A flat slab panel is always cut in the shop.
// HDM and MDF are the same sheet here (the shop's library calls it "3/4 MDF (paint grade)").
const shopMadeDoorMat = m => /\b(hdm|mdf)\b/i.test((m && m.name) || '');
/* 0.64.380 (Ayden 2026-12-13: "lets add a paint grade manufacter and a hardwood manufacteror in the door, that way i can add
   manufacterors and set them for the doors"): who makes a front is two picks on its door style, no hidden rule. The job's
   door makers (S.doorMakers: the shop, Bywater, Lewis, any added) are a list; a style picks one for paint grade fronts
   (HDM/MDF, makerPaint) and one for hardwood (any other finish, makerHard). The shop's fronts go on the cut list and CNC;
   a bought one goes on the door order, priced from Bywater's or Lewis's list by wood, or a maker's own price. Replaces
   0.63.22 (non-HDM framed always bought) and 0.64.376 (hardwood slabs bought on jobs with hardwood shaker). A style with
   no pick keeps what it did: bought styles their door maker; shop styles the shop for paint grade, and for hardwood the
   shop on slabs, Bywater on framed. */
const DOOR_MAKERS0 = [{ id: 'shop', name: 'Shop (we make it)', kind: 'shop' }, { id: 'bywater', name: 'Bywater', kind: 'buy', list: 'bywater' }, { id: 'lewis', name: 'Lewis', kind: 'buy', list: 'lewis' }];
// The job's list (S.doorMakers, written the first time it is edited), else the three every job starts with.
const doorMakers = () => Array.isArray(S.doorMakers) && S.doorMakers.length ? S.doorMakers : DOOR_MAKERS0;
const doorMaker = id => doorMakers().find(m => m.id === id) || null;
const makerHardOf = (ds, matId) => !shopMadeDoorMat(mat(matId || ds.mat));
const makerDefault = (ds, hard) => ds.source === 'buyout' ? (/lewis/i.test(ds.vendor || '') ? 'lewis' : 'bywater') : hard && ds.type !== 'slab' ? 'bywater' : 'shop';
function makerFor(ds, matId) {
  const hard = makerHardOf(ds, matId), k = hard ? 'makerHard' : 'makerPaint';
  return doorMaker(ds[k]) || doorMaker(makerDefault(ds, hard)) || doorMakers()[0];
}
// The style as its maker makes it: source, the door maker's name (order, Lewis price list) and a maker's own price.
function applyMaker(ds, matId) {
  if (!ds || ds.bought) return ds;
  const mk = makerFor(ds, matId);
  if (mk.kind === 'shop') return ds.source === 'make' ? ds : { ...ds, source: 'make' };
  const o = { ...ds, source: 'buyout', maker: mk.id, vendor: mk.list === 'lewis' ? 'Lewis' : mk.list === 'bywater' ? 'Bywater' : mk.name };
  if (mk.list !== 'lewis' && mk.list !== 'bywater') Object.assign(o, { woodCost: 'off', each: +mk.each || 0, rate: +mk.rate || 0, min: +mk.min || 0, matCost: 0 });
  else if (mk.list === 'bywater' && DOOR_WOOD_COST[o.woodCost] && o.woodCost.startsWith('lw')) o.woodCost = '';
  else if (mk.list === 'lewis' && DOOR_WOOD_COST[o.woodCost] && o.woodCost.startsWith('bw')) o.woodCost = '';
  return o;
}
// A flat slab panel is still cut in the shop from the sheet; a framed one is bought when its maker isn't the shop.
function panelBuys(ds, matId) { return !!ds && ds.type !== 'slab' && (!!ds.bought || makerFor(ds, matId).kind !== 'shop'); }
// The style a bought panel is ordered and priced in.
// 0.64.114 (audit 2026-12-01): with the job's or room's Door joints pick (Traditional/Mitered), like every bought door (frontStyle),
// so bought end panels and leg faces are ordered and drawn the same way as the doors.
const buyStyle = (ds, c) => { const a = applyMaker(ds), b = a.source === 'buyout' ? a : { ...a, source: 'buyout' }; return b.type === 'slab' ? b : { ...b, joint: cabSet(c, 'doorJoint') === 'miter' ? 'miter' : 'cope' }; };
// A cabinet's applied panels, cut and bought: the parts (kind 'applied') plus the ones ordered (b.buyPanels).
const panelPartsOf = (b, c) => [...b.parts.filter(pt => pt.cabId === c.id && pt.kind === 'applied'), ...(b.buyPanels || [])];
// The panel library keeps the fit (overhang, scribe, to the floor); the look comes from the door style.
function panelFor(c) {
  const ps = panelStyle(cabSet(c, 'panelStyle')), ds = panelDoor(c), framed = ds.type !== 'slab';
  // 0.64.196 (Ayden 2026-12-03: "since its on framless inset all the panels go to far now ... make the panels as deep as
  // the side"): on a frameless inset cabinet the doors are flush with the box, so its panels stop flush with the side too.
  const inset = typeof insetOn === 'function' && insetOn(c);
  return { ...ps, ...(inset ? { frontOverhang: 0 } : {}), mat: finishRole(c, 'sheet') || ds.mat, type: framed ? 'routed' : 'flat', frame: framed ? Math.max(+ds.stile || 0, +ds.rail || 0) : 0, pocketDepth: +ds.pocketDepth || 0.25, door: ds };
}
// Loose panels drawn as shapes in the room: their material plus the sheet's charge for a panel that tall.
function shapePanelCat(s) { const b = shapeBox(s.pts || []); return b.h > 48 ? 'Tall' : (+s.elev || 0) >= 30 ? 'Wall' : 'Base'; }
function priceShapes(ps) {
  return (S.shapes || []).filter(s => !topTryLeg(s)).map(s => {
    // 0.63.24: a miter-folded leg is four fronts of its door style (bought or made).
    const P = typeof shapePost === 'function' && shapePost(s);
    // 0.64.342: a solid beam leg (reclaimed beam) is its board feet at the reclaimed cost x markup.
    // 0.64.417 (Ayden 2026-12-15, Argil island: Wood tops we make "supposed to be at least 9614.06" = top 8951 + two legs
    // 331.53): beam legs are cut from the same reclaimed boards the shop makes the top from, so they add into Wood tops we
    // make (Job summary, Breakdown, print), not Panels and fillers. Each shape line says its own group (grp).
    if (typeof shapeBeam === 'function' && shapeBeam(s)) { const b = shapeBox(s.pts || []), D = shapeT(s), bf = b.w * D * b.h / 144, m = shapeMat(s);
      return { name: `Leg, ${s.name || 'beam'} (${fmtLen(b.w, 1)} × ${fmtLen(D, 1)} × ${fmtLen(b.h, 1)}, ${m ? m.name : 'beam'}, ${+bf.toFixed(2)} bd ft)`, amount: Math.round(bf * rcBeamBf(ps) * rcMk(ps) * 100) / 100, grp: 'wtops', sum: 'Reclaimed wood legs', mk: 'wtops' }; }
    if (P) return { mk: 'doors', name: `Leg, ${s.name || 'shape'} (${fmtLen(P.W, 1)} × ${fmtLen(P.D, 1)} × ${fmtLen(P.H, 1)}, ${P.ds.name}${P.buy ? ', buyout' : ''})`, amount: ps.doors && ps.doors.on ? P.faces.reduce((t, f) => t + priceFront(f.ds || P.ds, f.w * f.h / 144, ps, f.w, f.h).total * gMark(ps, 'doors'), 0) : 0 };
    const m = shapeMat(s), b = shapeBox(s.pts || []), cat = shapePanelCat(s), o = shapeOutline(s.pts || []), area = o.length > 2 ? Math.abs(o.reduce((t, q, i) => { const r = o[(i + 1) % o.length]; return t + q.x * r.y - r.x * q.y; }, 0)) / 2 : b.w * b.h;
    const fin = panelFinish(ps, m, area * (+s.paintSides === 2 ? 2 : 1)), mv = m ? area * matSqIn(m, ps, Math.max(b.w, b.h), Math.min(b.w, b.h)) : 0, amount = mv + panelAdd(ps, cat) + fin.paint + fin.banding;   // 0.64.401: + its face painted
    return { name: `Panel, ${s.name || 'shape'} (${fmtLen(b.w, 1)} × ${fmtLen(b.h, 1)}, ${cat.toLowerCase()}${m ? ', ' + m.name : ''})`, amount, mko: { materials: mv, labor: panelAdd(ps, cat), paint: fin.paint + fin.banding } };
  });
}
// Moves prices that used to live on the price sheet into the job's libraries, once. Later door styles start from their type.
const DOOR_RATE0 = { slab: 12, routed: 16, twopiece: 18, fivepiece: 22 };
// 0.64.401, once per price sheet (every sheet, not only the one open): see ensureLibPrices.
function pxMigrate1214(ps) {
  if (!ps || !ps.adders || ps.px1214) return; if (+ps.adders.perFiller === 35) ps.adders.perFiller = 15; const pa = ps.panelAdd || (ps.panelAdd = {}); ['Base', 'Wall', 'Tall'].forEach(k => { if (+pa[k] === 25) pa[k] = k === 'Tall' ? 35 : 10; }); if (pa.Island === undefined) pa.Island = +pa.Base || 0; ps.px1214 = 1; if (typeof savePrices === 'function') savePrices();
}
function ensureLibPrices(ps) {
  if (!S) return;
  ps = ps || priceSheet(); const old = ps || {}, od = old.doors || {}, om = old.materials || {}, oa = old.adders || {};
  let moved = false;
  S.doorStyles.forEach(d => {
    if (d.rate !== undefined) return;
    const cf = d.costFactor === '' || d.costFactor == null || !isFinite(+d.costFactor) ? 1 : +d.costFactor, r = (od.rates || {})[d.id];
    d.rate = Math.round((r != null ? +r : DOOR_RATE0[doorStyle(d.id).type] || 14) * cf * 100) / 100;
    d.min = od.min != null ? +od.min || 0 : 20; delete d.costFactor; moved = true;
  });
  if (!S.insertPrices) {
    const ro = oa.perRollout ?? 85, other = oa.perOtherInsert ?? 60;
    S.insertPrices = Object.fromEntries(INSERT_TYPES.map(t => [t.id, { each: /^(rollout|rotray|roshelf)$/.test(t.id) ? ro : other, per: 0 }]));
    if (om.sheets) S.materials.forEach(m => { const v = om.sheets[m.id]; if (v != null && isFinite(+v)) m.cost = +v; });
    moved = true;
  }
  // 0.64.718: a price list missing some insert types (a job opened with the shop library's list, which has no drawer inserts)
  // priced those types at $0. Each missing type gets the same start price a new job's list has.
  if (S.insertPrices) { const ro = oa.perRollout ?? 85, other = oa.perOtherInsert ?? 60; INSERT_TYPES.forEach(t => { if (!S.insertPrices[t.id]) { S.insertPrices[t.id] = { each: /^(rollout|rotray|roshelf)$/.test(t.id) ? ro : other, per: 0 }; moved = true; } }); }
  // 0.64.718 (Ayden 2026-12-28 "yes" to dropping the $60): a Closet rod insert is its rod by the foot and its flanges (hardware
  // lines), no insert price on top. Once per job; a price typed for this job (Edit prices) still counts.
  if (S.insertPrices && !S.rodPx1228) { const t = S.insertPrices.rod || (S.insertPrices.rod = { each: 0, per: 0 }); t.each = 0; S.rodPx1228 = 1; moved = true; }
  // 0.64.387 (Ayden 2026-12-14: "wood tray dividers we like using either 1/4 or 1/2 and charge material cost plus like $5"):
  // tray dividers are their wood (the cut parts, in Materials) plus $5 a divider, not the $60 Accessory price. Once per job;
  // a per-divider price already typed stays.
  if (S.insertPrices && !S.trayPx1214) { const t = S.insertPrices.traydiv || (S.insertPrices.traydiv = { each: 0, per: 0 }); if (!(+t.per > 0)) { t.each = 0; t.per = 5; } S.trayPx1214 = 1; moved = true; }
  // 0.58.8 (Ayden 2026-11-19: countertops aren't his main thing): every top is one price per square foot, $70 to start.
  if (ps && !ps.topSq) { ps.topSq = { rate: 70 }; savePrices(); }
  if (hwCosts1119(ps)) savePrices();
  dbxToTpl(ps);
  // 0.64.9 gave the base blind corner its own $70/ft; 0.64.12 puts it back on the Base rates (rates1126b).
  if (legCost2(ps)) savePrices();
  if (hrmaxCost(ps)) savePrices();
  if (blum9Cost(ps)) savePrices();
  if (blum12Cost(ps)) savePrices();
  // 0.64.317: the lift-up door stay starts at $45 each (a GUESS, Blum AVENTOS HK-XS runs about that) once per sheet.
  if (ps && ps.hardware && !ps.liftStay && typeof LIFT_STAY !== 'undefined') { const it = ps.hardware.items || (ps.hardware.items = {}); if (it[LIFT_STAY] == null) it[LIFT_STAY] = 45; ps.liftStay = 1; savePrices(); }
  // 0.64.339/0.64.343: each new pocket door system (POCKET_SYS) starts at its own price once per sheet (Hawa $1,900 an opening; the 0.64.339 per-door line goes); REVEGO keeps what the sheet has.
  if (ps && ps.hardware && !ps.pocketSys2 && typeof POCKET_SYS !== 'undefined') { const it = ps.hardware.items || (ps.hardware.items = {}); delete it[POCKET_HAWA_OLD]; Object.values(POCKET_SYS).forEach(v => { if (v.hw !== POCKET_HW && it[v.hw] == null) it[v.hw] = v.cost; }); ps.pocketSys2 = 1; savePrices(); }
  // 0.58.3: Cmold (flat crown) starts at $4/ft, once per price sheet; after that the sheet's own price stands.
  if (ps && ps.molds && !ps.cmold4 && S.moldings.some(m => m.id === 'mo-cmold')) { ps.molds['mo-cmold'] = 4; ps.cmold4 = 1; savePrices(); }
  // 0.63.46: the new base molding starts at the same $9/ft as the other moldings.
  if (ps && ps.molds && !ps.base9 && S.moldings.some(m => m.id === 'mo-base')) { if (!(ps.molds['mo-base'] > 0)) ps.molds['mo-base'] = 9; ps.base9 = 1; savePrices(); }
  // 0.57.0: concealed floating shelf brackets and in-wall blocking start at rough shop prices.
  // 0.59.15 (Ayden 2026-11-19): the drawer box price already has the box and its labor, and slides are hardware, so the old
  // $35 Each drawer charge would count the labor twice. Sheets still on $35 go to $0 once; a different number is kept.
  // 0.64.98: solid wood drawer boxes: Insurance 25% (Ayden: "instead of 15% lets do 25%"; a ~$74 6" oak box sells for ~$92),
  // Retail and High-end 30% (~$96),
  // at least $15 over the supplier average, no cap (dbxSell).
  // A solid wood template still on the old flat $110 goes back to blank once, so it is priced from its board footage.
  if (PRICES.some(x => x.adders && !x.dbx1130)) { PRICES.forEach(x => { if (!x.adders || x.dbx1130) return; if (x.adders.dbxUp === undefined) x.adders.dbxUp = /^(retail|high-end)$/i.test((x.name || '').trim()) ? 30 : 25; if (x.adders.dbxMin === undefined) x.adders.dbxMin = 15;  x.dbx1130 = 1; }); savePrices(); }
  if (S && !S.dbxWood1130 && S.matTemplates && Array.isArray(S.matTemplates.drawer)) { S.matTemplates.drawer.forEach(t => { if (woodTpl(t) && +t.price === 110) t.price = ''; }); S.dbxWood1130 = 1; }
  fshelfMigrate();
  if (ps && ps.adders && !ps.dbxLabor) { if (+ps.adders.perDrawer === 35) ps.adders.perDrawer = 0; ps.dbxLabor = 1; savePrices(); }
  // 0.59.34: laminated wall cabinet bottoms start at $25 labor each and the Wilsonart average, $5.33 a sq ft.
  if (ps && ps.adders && ps.adders.perLamBottom === undefined) { ps.adders.perLamBottom = 25; if (ps.adders.lamSq === undefined) ps.adders.lamSq = 5.33; savePrices(); }
  if (ps && ps.adders && (ps.adders.perBracket === undefined || ps.adders.perBlocking === undefined)) { if (ps.adders.perBracket === undefined) ps.adders.perBracket = 15; if (ps.adders.perBlocking === undefined) ps.adders.perBlocking = 35; savePrices(); }
  if (ps && !ps.panelAdd) {
    const was = +((ps.counts || {}).panels) || 0; ps.panelAdd = { Base: was, Wall: was, Tall: was };
    if (ps.counts) { if (+ps.counts.fillers) ps.adders.perFiller = (+ps.adders.perFiller || 0) + +ps.counts.fillers; delete ps.counts.panels; delete ps.counts.fillers; }
    savePrices();
  }
  // 0.59.22: fillers are material plus a charge each; sheets still on the old $25 go to $35 once.
  // 0.63.4: scribing to a wall marked Scribe starts at $50 a wall, once per sheet.
  if (ps && ps.adders && ps.adders.scribeWall === undefined) { ps.adders.scribeWall = 50; savePrices(); }
  if (ps && ps.adders && !ps.fillMat) { if (+ps.adders.perFiller === 25) ps.adders.perFiller = 35; ps.fillMat = 1; savePrices(); }
  // 0.59.21: panels are priced by material plus a charge each; sheets with no charge yet get $25 once.
  // 0.64.401 (Ayden 2026-12-14: "for fillers lets do material + $15 and paint. Panels lets material, plus $10, paint"): sheets
  // still on the old charges ($35 a filler, $25 an end panel) go to $15 and $10 once; a charge typed to anything else stays.
  [...(typeof PRICES !== 'undefined' ? PRICES : []), ps && ps._job, ps].forEach(pxMigrate1214);
  if (ps && !ps.panelMat) { const pa = ps.panelAdd || (ps.panelAdd = { Base: 0, Wall: 0, Tall: 0 }); if (['Base', 'Wall', 'Tall'].every(k => !+pa[k])) Object.assign(pa, { Base: 25, Wall: 25, Tall: 25 }); ps.panelMat = 1; savePrices(); }
  if (moved) save();
}
// 0.64.138: a room that stands for n identical rooms (roomN in core.js) is priced once and every amount, count and square foot
// in it is multiplied by n, so everything that adds rooms up (summary, hardware, paint, profit, print) counts all of them.
// The cabinet (c), labels and names stay as they are; R.n and k.n say how many, R.each is one room's total.
function timesN(o, n) {
  if (typeof o === 'number') return o * n;
  if (Array.isArray(o)) return o.map(x => timesN(x, n));
  if (!o || typeof o !== 'object') return o;
  const out = {}; Object.entries(o).forEach(([k, v]) => { out[k] = k === 'c' || k === 'r' || k === 'label' || k === 'name' || k === 'xi' || k === 'instId' ? v : timesN(v, n); }); return out;
}
function roomTimes(R, n) {
  if (n <= 1) return { ...R, n: 1, each: R.total, name: R.r.name };
  return { r: R.r, n, each: R.total, name: roomLabel(R.r), cabs: R.cabs.map(k => ({ ...timesN(k, n), n })), lines: R.lines.map(l => ({ ...timesN(l, n), n })), hw: timesN(R.hw, n), sq: timesN(R.sq, n), total: R.total * n,
    tops: (R.tops || []).map(l => ({ ...timesN(l, n), n })), topsTotal: (R.topsTotal || 0) * n, topsAny: R.topsAny, topsOff: R.topsOff };
}
// 0.64.156 (Ayden 2026-12-01: "mark rooms as additions ... mark certain things as additions for it to be seperated on the
// estimate list"): a room marked Addition (r.add), or cabinets and products marked Addition (c.add) in a room of the bid, are
// priced on their own and kept out of the bid's total. Each one is its own addition, with the same percent charges and markup
// as the bid (spread into its price like the rooms), and its countertops apart at their own price.
const isAddRoom = r => !!(r && r.add);
const isAddItem = c => !!(c && c.add);
// One room's price. only: null every cabinet, false the ones not marked Addition, true only those. wide: the room's own
// lines (tops, molding, drawn panels, scribing, per-room charges) are in it; the addition items of a bid room leave them out.
// A piece priced on its own that is an end panel or filler (named panel or filler, not a shelf) goes in the cabinet table:
// its whole price under Panels (ends), so the Quote, print and Breakdown show it with the cabinets (0.64.325).
// 0.64.345 (Ayden 2026-12-11, Argil #116/#122 "Applied Door": "the applied doors are panels and should still be in the top
// section, they arent really added on"): a made panel (Panel product, Mozaik end panels and applied doors) is a panel
// whatever it is named; before, only a name with "panel" or "filler" in it counted, so Applied Door fell to the add-on lines.
// 0.64.420 (Ayden 2026-12-15: "the base fillers arent cabinets and i have a feeling they are being marked as base cabinet
// install cost"): a Mozaik filler product (BTH, BTF, TTH, TTF, Wall, Corner filler, Ceiling trim) is priced as a filler
// (isMozFiller), but it still counted as a cabinet of its category: its width went into the Base/Wall/
// Tall installation feet (Argil (2) Laundry's 68" ceiling trim as 5.7 ft of wall cabinets), the Specialty feet, the per
// cabinet charges, the price per foot and the cabinet counts. ONE test for "not a cabinet": a hand-placed panel or filler
// (k.panelPiece) or a Mozaik filler (isMozFiller). It is counted like the panels are: by the installer's price list (Filler),
// never by the foot.
// A Mozaik filler drawn tall with a deep return is a tall end panel (mozPanelFiller, 0.64.390), counted as a panel, not here.
const isMozFiller = c => { const md = c && c.moz && typeof mozDef === 'function' && mozDef(c.moz); return !!md && md.group === 'filler' && !mozPanelFiller(c); };
const notCabinet = k => !!(k && (k.panelPiece || isMozFiller(k.c)));
const isPanelPiece = c => !!c && (c.made === 'panel' || mozPanelFiller(c) || /\b(panel|filler)s?\b/i.test(c.name || '')) && !/\bshel(f|ves)\b/i.test(c.name || '') && !isShelfPiece(c);
// 0.64.345 (Ayden 2026-12-11: "i cant change the price of any of the add ons"): every line under a room's cabinets (tops,
// molding, installation, scribing, extra charges, wood tops) and every countertop line takes a typed price for this job
// only, kept as S.job.priceOver.line['<room id>|<line name without its sizes>']. A piece priced on its own types its whole
// price on the cabinet (c.pxTotal), like a cabinet row. Blank = worked out; the worked-out amount stays as l.calc.
const lineKeyName = n => String(n || '').replace(/ \((?:[^()]|\([^()]*\))*\)$/, '').trim();
const lineOvs = () => (S && S.job && (S.job.priceOver || {}).line) || {};
// 0.64.736: a top's typed price follows it between the room's Wood tops we make and the Countertops section (its maker's
// "Priced" pick moves it): a top line with nothing typed under its own key takes the one typed under the other (alt) scope,
// and its price box edits that one.
function lineTyped(scope, ls, alt) {
  const ov = lineOvs(), seen = {};
  ls.forEach(l => { if (l.cid) return; const nm = lineKeyName(l.name), b = scope + '|' + nm, i = seen[b] = (seen[b] || 0) + 1; l.key = i > 1 ? `${b} #${i}` : b;
    let v = ov[l.key]; if (!priceTyped(v) && alt && (l.grp === 'tops' || l.grp === 'wtops')) { const k2 = alt + '|' + nm + (i > 1 ? ` #${i}` : ''); if (priceTyped(ov[k2])) { v = ov[k2]; l.key = k2; } }
    if (priceTyped(v) && isFinite(+v)) { l.calc = l.amount; l.amount = +v; l.typed = true; } });
  return ls;
}
function panelRow(k) {
  if (!k.own || k.shelf || !isPanelPiece(k.c)) return k;
  const sq = k.sq || { fronts: 0, panels: 0, fillers: 0, toe: 0, interior: 0, total: 0, eb: 0 };
  return { ...k, own: false, panelPiece: true, mkf: { ends: (k.mkf || {}).each }, box: 0, doors: 0, extras: 0, ends: k.each, hardware: 0, materials: 0, paint: k.paint || 0, banding: k.banding || 0, sq, xb: { pulls: 0, drawers: 0, boxes: 0, inserts: 0, shelves: 0 }, bom: {} };
}
// 0.64.384 (Ayden 2026-12-14: "i want ways for people to make their own pricing template"): a price level's own lines
// (ps.extras) can be charged by what the room's cabinets have, for every cabinet or one type (x.to Base/Wall/Tall):
// each cabinet, each foot of cabinet width, each sq ft of doors and fronts, each front, each drawer, each adjustable shelf.
// Counted like priceCab counts them (fronts from computeFronts, drawers with a box, shelves from shelvesOf).
const frontsQ = c => { try { return computeFronts(c).filter(f => f.type !== 'open'); } catch (_) { return []; } };
const EXTRA_QTY = {
  cabinet: [() => 1, 'cabinet', 'cabinets'],
  ft: [k => k.c.w / 12, 'ft', 'ft'],
  doorsq: [k => frontsQ(k.c).reduce((a, f) => a + (f.x1 - f.x0) * (f.z1 - f.z0) / 144, 0), 'sq ft of fronts', 'sq ft of fronts'],
  front: [k => frontsQ(k.c).length, 'front', 'fronts'],
  drawer: [k => frontsQ(k.c).filter(f => f.type === 'drawer' && f.insIdx === undefined).length, 'drawer', 'drawers'],
  shelf: [k => { try { return shelvesOf(k.c, buildParts(k.c), effParams(k.c)); } catch (_) { return 0; } }, 'shelf', 'shelves'],
};
function extraLine(x, ks) {
  const [qf, one, many] = EXTRA_QTY[x.per], n = Math.round(ks.reduce((a, k) => a + (qf(k) || 0), 0) * 1000) / 1000, amt = +x.amount || 0;
  if (!n) return null;
  return { name: `${x.name} (${['ft', 'doorsq'].includes(x.per) ? ftLen(n) : n} ${n === 1 ? one : many} × ${money(amt)})`, amount: n * amt };
}
function roomPart(r, ps, only = null, wide = true) {
    // 0.61.3: automatic end panel pieces are priced with their cabinet, so they make no line or install footage of their own.
    // 0.64.174 (Ayden 2026-12-02, R&L Jason tops-only job: "autoadd cabinets but not charge for them"): a cabinet marked
    // Not in the price (c.noPrice) is drawn for looks only, under tops the shop sells on their own. No line, no install.
    const all = S.cabinets.filter(c => !c.autoOf && !c.noPrice && (only == null || isAddItem(c) === only)).map(c => ({ c, label: LBL[c.id], ...priceCab(c, ps) })).map(panelRow).map(k => ({ ...k, spec: specOfRow(k) }));
    // 0.64.325 (Ayden 2026-12-10, Covered Bridge: "it marked some base panels as extra", "if its a panel it gets put into the
    // regular pricing"): a hand-placed end panel or filler is a row of the room's cabinet table, its price under Panels.
    // It still counts like a piece of its own for installation and the cabinet counts (panelRow, k.panelPiece).
    // 0.64.473: Specialty pieces (specKind) are not cabinets of a type: per-cabinet and per-foot charges of the level skip
    // them (a line set to Specialty only counts them). Installation still counts them as before (inst0).
    const cabs = all.filter(k => !k.own), owned = all.filter(k => k.own || notCabinet(k)), inst0 = cabs.filter(k => !notCabinet(k)), counted = inst0.filter(k => !k.spec), specAll = all.filter(k => k.spec);
    // Products priced on their own go on the room as lines of their own, never in with the cabinets.
    // 0.64.297 (Ayden 2026-12-08: "products priced on their own those 3 are panels", "not sure why they are priced on their
    // own"): a hand-placed end panel or filler piece (named panel or filler, like Mozaik's Tall End Panel; not shelves) is priced as its own piece
    // (auto panels are priced in with their cabinet), but in the Job summary and Breakdown it counts with Panels and fillers.
    // 0.64.495 (Ayden 2026-12-16: "it needs to mention the wood ladder on the pricing sheet"): a shelf's holder is named on its
    // line ("on wood ladder bracket", "on Sheppard metal bracket 34", 9" rods") with its price, so the quote, print and Job summary say it.
    const holdOf = c => { const h = typeof shelfHoldLine === 'function' ? shelfHoldLine(c) : ''; return h ? { h, px: hwItemCost(ps, h) } : null; };
    const own = all.filter(k => k.own).map(k => ({ spec: k.spec, name: `${k.label} ${k.c.name}${holdOf(k.c) ? `, on ${holdOf(k.c).h.replace(/^W/, 'w')}` : ''} (${k.shelf && !priceTyped(k.c.pxEach) ? `${fmtLen(k.shelf.L, 1)} × ${fmtLen(k.shelf.D, 1)} × ${fmtLen(k.shelf.H, 1)}: ${k.shelf.flat ? 'flat laminate pieces' : `${fmtLen(k.shelf.L + 2 * k.shelf.H, 1)} × ${fmtLen(2 * k.shelf.D + k.shelf.H, 1)} blank`}, ${ftLen(k.shelf.sq)} sq ft × ${money(k.shelf.rate)}${k.shelf.lam ? ' laminate' : ''} + ${k.shelf.mName || 'material'} ${money(k.shelf.material)}${k.shelf.rail ? ` + ${ftLen(k.shelf.railFt)} ft rail ${money(k.shelf.rail)}` : ''}${holdOf(k.c) ? ` + ${holdOf(k.c).h.replace(/^W/, 'w')} ${money(holdOf(k.c).px)}` : ''}` : `${fmtLen(k.c.w, 1)} wide`})`, amount: k.total, mk: 'own', mko: cabMark(k), own: true, cid: k.c.id, typed: !!k.totalTyped, calc: k.totalTyped ? k.calcTotal : undefined, panel: !k.shelf && isPanelPiece(k.c) }));
    // Tops and molding are one line each for the room, not one per wall (Ayden 2026-11-06). The kinds used go in brackets.
    const oneLine = (name, runs, kind, amt, top) => { if (!runs.length) return []; const kinds = [...new Set(runs.map(kind))]; return [{ name: `${name} (${kinds.join(', ')})`, amount: runs.reduce((a, x) => a + amt(x), 0), ...(top ? { top: true } : {}) }]; };
    // 0.64.135: a top at $0 (stone the customer buys elsewhere) is left off, so its kind isn't named on the bid.
    // 0.64.588: a shop maker that counts the top's material: that material (whole sheets/blanks or the sq ft used) + labor per sq ft.
    // One line per style in the room, its runs' material counted together (topMatTake).
    const topMatOf = t => !priceTyped(t.rate) && !!topMatCount(t.tpl);
    const topAmt = t => (t.area ?? t.len * t.depth) / 144 * topRateOf(ps, r, t) * (1 + topMarkPct(topMakerFor(t.tpl)) / 100);
    // 0.64.756 (Ayden 2026-12-30: "i dont have countertop options anymore in pricing"): Pricing's Countertops line (job and room
    // $/sq ft) showed only while a top was priced, so a job whose tops are all off the bid (by others, Priced unticked) lost it.
    // It now shows whenever the room has a top drawn (topsAny), priced or not; only priced tops are added to the bid.
    const topAll = wide ? countertopRuns() : [], topRuns = topAll.filter(topPriced), paid = topRuns.filter(t => topMatOf(t) || Math.abs(topAmt(t)) >= 0.005);
    // 0.64.183 (Ayden 2026-12-03: "butcherblocks should since we actually make those", "that should be a rule"): wood tops the
    // shop makes (butcher block, endgrain, live edge, wood veneer) are priced in with the cabinets, so fuel, marketing,
    // commission and markup go on them. Bought tops (stone, laminate) stay apart with no charges (0.64.135).
    // 0.64.343: reclaimed tops (no rate typed on the run) are priced by the whole boards they take (rcBoards), one line per wood.
    // 0.64.588: with the cabinets or apart is the top's maker's (topWithCabs); a top whose style picked its maker is named
    // with that maker, one line per maker; one with no pick keeps its old line. Counted material goes on its own line.
    const rcRun = t => rcTop(t.tpl) && !priceTyped(t.rate) && !topMatCount(t.tpl) && !priceTyped(topMakerFor(t.tpl).rate), woodPaid = paid.filter(t => topWithCabs(t.tpl));
    const byMk = (runs, name0, top) => { const g = new Map(); runs.forEach(t => { const k = t.tpl.maker && topMaker(t.tpl.maker) ? t.tpl.maker : ''; g.set(k, [...(g.get(k) || []), t]); });
      return [...g].flatMap(([k, rs]) => { const mk = topMaker(k), plain = rs.filter(t => !topMatOf(t)), out = oneLine(mk ? `Countertops, ${mk.name}` : name0, plain, t => t.tpl.name, topAmt, top);
        const bt = new Map(); rs.filter(topMatOf).forEach(t => bt.set(t.tpl.id, [...(bt.get(t.tpl.id) || []), t]));
        bt.forEach(g => { const q = topMatTake(ps, g, topMatCount(g[0].tpl)); if (!q) return; const sq = g.reduce((a, t) => a + (t.area ?? t.len * t.depth), 0) / 144, lab = topLabRate(topMakerFor(g[0].tpl));
          out.push({ name: `${g[0].tpl.name}${mk ? `, ${mk.name}` : ''} (${q.txt} = ${money(q.cost)} + ${ftLen(sq)} sq ft × ${money(lab)} labor)`, amount: Math.round((q.cost + sq * lab) * 100) / 100, cost: q.cost, ...(top ? { top: true } : {}) }); });
        return out; }); };
    // 0.64.736 (Ayden 2026-12-28: "make argyles wood countertop part of the countertops section"): a reclaimed top is priced by
    // its whole boards (rcBy below) wherever it goes; set apart it was also priced by the sq ft here, so it showed twice.
    const tops = byMk(paid.filter(t => !topWithCabs(t.tpl) && !rcRun(t)), 'Countertops', true);
    const woodTops = byMk(woodPaid.filter(t => !rcRun(t)), 'Wood tops we make');
    const rcBy = {}; topRuns.filter(rcRun).forEach(t => { const k = (t.tpl.mat || t.tpl.id) + '|' + topWithCabs(t.tpl); (rcBy[k] = rcBy[k] || []).push(t); });
    Object.values(rcBy).forEach(runs => { const q = rcBoards(ps, runs), pr = rcBoard(ps), mk = rcMk(ps); if (!q.boards) return;
      (topWithCabs(runs[0].tpl) ? woodTops : tops).push({ ...(topWithCabs(runs[0].tpl) ? {} : { top: true }), name: `${runs[0].tpl.name} (${ftLen(q.sq)} sq ft: ${q.n} boards ${fmtLen(q.b.T, 1)} × ${fmtLen(q.b.W, 1)} × ${fmtLen(q.b.L, 1)}${q.spare ? ` + ${q.spare} spare` : ''} = ${q.boards} × ${money(pr)} × ${+mk.toFixed(2)})`, amount: Math.round(q.boards * pr * mk * 100) / 100 }); });
    // 0.64.145 (Ayden 2026-12-01: "we need to charge like $60 i think for every sink cutout"): each sink cut into a top we sell
    // (Edit prices › Countertops and molding › Sink cutout, $60 to start). Tops at $0 (stone bought elsewhere) get none.
    const nSink = typeof runSinks === 'function' ? paid.reduce((a, t) => a + runSinks(t).length, 0) : 0, sinkR = sinkCutRate(ps);
    if (nSink && sinkR) tops.push({ name: `Sink cutouts (${nSink} × ${money(sinkR)})`, amount: nSink * sinkR, top: true });
    const molds = oneLine('Molding', wide ? moldingRuns() : [], m => m.m.name, m => m.len / 12 * moldRate(ps, m.m));
    const xs = ps.extras.filter(x => x.per === 'room' && wide).map(x => ({ name: x.name, amount: +x.amount || 0 }))
      .concat(ps.extras.filter(x => x.per === 'cabinet' && !x.to && counted.length).map(x => ({ name: `${x.name} (${counted.length} × ${money(+x.amount || 0)})`, amount: (+x.amount || 0) * counted.length })))
      .concat(ps.extras.filter(x => EXTRA_QTY[x.per] && (x.per !== 'cabinet' || x.to)).map(x => extraLine(x, x.to === 'Specialty' ? specAll : counted.filter(k => !x.to || k.c.cat === x.to))).filter(Boolean));
    // Installation by the foot of each type, at the job's installer's prices, like Mozaik's per-length install rows.
    // A job can have No installer (the customer installs, or it's a pickup).
    // An installer priced as a % of the job charges that % of the room (its cabinets and other lines) instead of per foot and price list.
    const who = roomInstaller(ps, r), pctI = who && +who.pct > 0 ? +who.pct : 0, specOn = !!who && +((who.rates || {}).Specialty) > 0;
    // With a Specialty price, specialty products (own-price ones too, like floating shelves) go on that line instead of their type's.
    const ftOf = cat => cat === 'Specialty' ? all.filter(k => !k.c.noCount && !isMozFiller(k.c) && isSpecialty(k.c)) : inst0.filter(k => k.c.cat === cat && !k.c.noCount && !(specOn && isSpecialty(k.c)));
    const inst = !who || pctI ? [] : INST_FT.map(([cat, name]) => { const ft = (cat === 'Specialty' && !specOn ? [] : ftOf(cat)).reduce((a, k) => a + k.c.w, 0) / 12, r = +((who.rates || {})[cat]) || 0;
      return ft && r ? { name: `Installation, ${name.toLowerCase()} (${ftLen(ft)} ft × ${money(r)})`, amount: ft * r, inst: true } : null; }).filter(Boolean);
    // The installer's price list, by what this room has (a per-job line goes on the job, not each room).
    const topInst = [], list = who && !pctI && (who.items || []).filter(it => +it.amount && it.per !== 'job' && instCount(it.per));
    if (list && list.length) { const n = instCounts(inst0, owned, wide); list.forEach(it => { const q = n[it.per]; if (!q) return; const [, label, unit] = instCount(it.per);
      (it.per === 'top8' ? topInst : inst).push({ name: `Installation, ${(it.name || label).replace(/^./, ch => ch.toLowerCase())} (${INST_EST[it.per] ? 'est. ' : ''}${q} × ${money(+it.amount)}${['per 8 sq ft', 'per 4 sq ft', 'per 48"'].includes(unit) ? ' ' + unit : ''})`, amount: q * +it.amount, inst: true, ...(it.per === 'top8' ? { top: true } : {}) }); }); }
    // 0.64.688: door grills and screens (doorins.js): their install each in Installation, a bought one's cost as hardware.
    const dns = wide && typeof dinsPrices === 'function' ? dinsPrices(only) : { lines: [], inst: [], hw: {} };
    inst.push(...dns.inst);
    const lb = inst0.map(k => lamBottomOf(k.c)).filter(Boolean), ad = ps.adders || {}, lbRate = (+ad.lamSq || 0) * (1 + (+((ps.materials || {}).waste) || 0) / 100);
    const lamB = lb.length ? [{ name: `Laminated wall cabinet bottoms (${lb.length} × ${money(+ad.perLamBottom || 0)} labor, ${sqft(lb.reduce((a, x) => a + x, 0))} sq ft laminate)`, amount: lb.length * (+ad.perLamBottom || 0) + lb.reduce((a, x) => a + x, 0) * lbRate, cost: lb.reduce((a, x) => a + x, 0) * lbRate, mko: { labor: lb.length * (+ad.perLamBottom || 0), materials: lb.reduce((a, x) => a + x, 0) * lbRate } }] : [];
    // 0.63.4: each wall in the room marked Scribe (Wall finish box on the wall).
    const scrN = wide && typeof scribedWalls === 'function' ? scribedWalls().length : 0, scrR = +ad.scribeWall || 0;
    const scr = scrN && scrR ? [{ name: `Scribe to walls (${scrN} × ${money(scrR)})`, amount: scrN * scrR, mk: 'labor' }] : [];
    // 0.64.116: each line says which group of the Quote's summary it adds into (display only).
    const tag = (ls, grp) => ls.map(l => ({ ...l, grp }));
    // 0.64.135 (Ayden 2026-12-01: "keep the countertop price completely separated from the rest of the bid"): the room's
    // countertops (and their installation) are not in the room's lines or total; they are the room's own tops list, priced at
    // their $/sq ft with no charges or markup, added to the job only at the end (before tax).
    // 0.64.542 (Ayden 2026-12-17: "how are we charging for LEDs in uppers", "we would only provide the groove charge like
    // 20ft", "groove and aluminum they get their own lights"): each LED strip drawn on a cabinet (Lights tab) is the shop's
    // groove cut + aluminum channel, priced per foot of strip (stripLen, the length the Lights tab shows) at the price
    // level's LED groove rate (Edit prices › Adders, $20 a foot when blank). Tape, driver and wiring are the client's.
    const ledRate = priceTyped((ps.adders || {}).ledFt) ? +ps.adders.ledFt || 0 : LED_FT0, ledOn = new Map(cabs.map(k => [k.c.id, k.c]));
    const ledStrips = wide && typeof stripLen === 'function' ? (r.lights || []).filter(l => l && l.kind === 'strip' && ledOn.has(l.cab)) : [];
    const ledIn = ledStrips.reduce((a, l) => a + stripLen(ledOn.get(l.cab)), 0);
    const lidLs = wide ? liftLidLines(ps) : [];
    const led = ledIn > 0 && ledRate ? [{ name: `LED grooves + aluminum channel (${ledStrips.length} strip${ledStrips.length > 1 ? 's' : ''}, ${ftLen(ledIn / 12)} ft × ${money(ledRate)}; LED tape and driver by others)`, amount: ledIn / 12 * ledRate, mk: 'labor' }] : [];
    // 0.64.571: each line says what kind of dollars it is for the Markup (mk, or its split mko; MARK_KINDS).
    const kd = (ls, mk) => ls.map(l => l.mk || l.mko ? l : { ...l, mk });
    const pre = [...kd(tag(woodTops, 'wtops'), 'wtops'), ...own.map(l => ({ ...l, grp: l.panel ? 'panels' : 'own' })), ...tag(lamB, 'box'), ...tag(scr, 'other'), ...tag(led, 'other'), ...tag(lidLs, 'other'), ...kd(tag(molds, 'mold'), 'molding'), ...kd((wide ? priceShapes(ps) : []).map(l => ({ ...l, grp: l.grp || 'panels' })), 'materials'), ...kd(wide && typeof priceBeams === 'function' ? priceBeams(ps) : [], 'materials'), ...kd(wide && typeof priceSoffits === 'function' ? priceSoffits(ps) : [], 'materials'), ...kd(tag(wide && typeof bidPriceLines === 'function' ? bidPriceLines(r) : [], 'other'), 'other')];
    if (pctI) { const amt = (cabs.reduce((a, k) => a + k.total, 0) + pre.reduce((a, l) => a + l.amount, 0) + xs.reduce((a, l) => a + l.amount, 0)) * pctI / 100; if (amt) inst.push({ name: `Installation (${pctI}% of the room)`, amount: amt, inst: true }); }
    inst.forEach(l => { l.mk = 'install'; }); topInst.forEach(l => { l.mk = 'install'; });
    if (who) [...inst, ...topInst].forEach(l => { l.instId = who.id; });
    const topLs = lineTyped(r.id + '|top', [...tag(tops, 'tops'), ...topInst], r.id);
    // 0.64.315: bought foot/bar rails (footrail.js) as hardware lines, and on the hardware counts.
    const rails = wide && typeof railPrices === 'function' ? railPrices() : { lines: [], hw: {} };
    // 0.64.381: bought corbels, mantels, legs and appliques (decor.js) at their supplier price, like the rails.
    const decs = wide && typeof decorPrices === 'function' ? decorPrices(ps) : { lines: [], hw: {} };
    // 0.64.718: Charges by count (vCountLines, vmore.js) are the room's own lines, so they are in the room before the
    // percent charges, the markup, a repeated room's count and the price lock (they were added after priceJob: a locked job
    // moved by them, repeated rooms and additions missed them, fuel/marketing/commission were not taken on them).
    const cnt = typeof vCountLines === 'function' ? vCountLines(ps, cabs).map(l => ({ ...l, mk: 'labor' })) : [];
    const lines = lineTyped(r.id + (only ? '|add' : ''), [...pre, ...kd(rails.lines, 'hardware'), ...kd(decs.lines, 'hardware'), ...kd(dns.lines, 'hardware'), ...inst, ...kd(xs, 'other'), ...cnt], only ? '' : r.id + '|top').filter(l => !ps.hideZero || Math.abs(l.amount) > 0.004);
    const hw = {}; cabs.forEach(k => Object.entries(k.bom || {}).forEach(([n, x]) => { hw[n] = (hw[n] || 0) + x; }));
    Object.entries(rails.hw).forEach(([n, x]) => { hw[n] = r3((hw[n] || 0) + x); });
    Object.entries(decs.hw).forEach(([n, x]) => { hw[n] = (hw[n] || 0) + x; });
    Object.entries(dns.hw).forEach(([n, x]) => { hw[n] = (hw[n] || 0) + x; });
    return { r, cabs, lines, hw, sq: addSq(cabs.map(k => k.sq)), total: cabs.reduce((a, k) => a + k.total, 0) + lines.reduce((a, k) => a + k.amount, 0), tops: topLs, topsTotal: topLs.reduce((a, l) => a + l.amount, 0), topsAny: topAll.length > 0, topsOff: topAll.filter(t => !topPriced(t)).map(t => t.name || t.tpl.name) };
}
function priceJob(ps) {
  ps = jobSheet(ps);
  // The bid's rooms (their items marked Addition left out), and the additions: whole rooms, then each bid room's marked items.
  const rooms = [], addR = [];
  S.rooms.forEach(r => withRoom(r, () => {
    const n = roomN(r);
    if (isAddRoom(r)) { addR.push({ ...roomTimes(roomPart(r, ps, null, true), n), whole: true }); return; }
    const mixed = S.cabinets.some(c => !c.autoOf && isAddItem(c));
    rooms.push(roomTimes(roomPart(r, ps, mixed ? false : null, true), n));
    if (mixed) { const A = roomTimes(roomPart(r, ps, true, false), n); addR.push({ ...A, whole: false, name: `${A.name} additions` }); }
  }));
  const jobLines = ps.extras.filter(x => x.per === 'job').map(x => ({ name: x.name, amount: +x.amount || 0, mk: 'other' })).concat(typeof jobLinePrices === 'function' ? jobLinePrices().map(l => ({ mk: l.grp === 'inst' ? 'install' : 'other', ...l })) : []);   // 0.64.583: a job line that Adds into Installation is installation (no markup)
  // The installer's flat per-job charge, then their minimum: installation is topped up to it. With installers picked per room,
  // each installer used gets their own per-job charge and minimum; with none picked it is the job's installer, as before.
  const jw = jobInstaller(ps), perRoom = S.rooms.some(r => r.installer);
  const used = !perRoom ? (jw ? [jw] : []) : [...new Set(rooms.map(R => roomInstaller(ps, R.r)).filter(Boolean))];
  used.forEach(who => {
    const tag = used.length > 1 ? `, ${who.name}` : '';
    (who.items || []).filter(it => it.per === 'job' && +it.amount).forEach(it => jobLines.push({ name: `Installation, ${(it.name || 'per job').replace(/^./, ch => ch.toLowerCase())}${tag}`, amount: +it.amount, inst: true, instId: who.id, mk: 'install' }));
    const did = rooms.reduce((a, R) => a + [...R.lines, ...R.tops].filter(l => l.inst && (!perRoom || l.instId === who.id)).reduce((b, l) => b + l.amount, 0), 0) + jobLines.filter(l => l.inst && (!perRoom || l.instId === who.id)).reduce((a, l) => a + l.amount, 0);
    if (+who.min > did) jobLines.push({ name: `Installation minimum${tag} (${money(+who.min)} per job)`, amount: +who.min - did, inst: true, instId: who.id, mk: 'install' });
  });
  // 0.64.583 (Ayden 2026-12-18, on the markup: install "have a completely separate scheduling cost, thats a % of the install
  // cost, like 5%"): installation takes no Markup; the level's Install scheduling % (ps.instSched, Edit prices › Labor and
  // installers, 5 to start) of the job's installation is its own line, with the installation (inst). Countertop
  // installation is priced apart from the bid (0.64.135), so it is not in it.
  const schP = +ps.instSched || 0, instAmt = rooms.reduce((a, R) => a + R.lines.filter(l => l.inst).reduce((b, l) => b + l.amount, 0), 0) + jobLines.filter(l => l.inst).reduce((a, l) => a + l.amount, 0);
  if (schP > 0 && Math.abs(instAmt) >= 0.005) jobLines.push({ name: `Install scheduling (${+schP}% of ${money(instAmt)} installation)`, amount: instAmt * schP / 100, inst: true, sched: true, mk: 'install' });
  // 0.64.495 (Ayden 2026-12-16: "a client discount for speacilty items that i can choose for would be nice"): this job's
  // discount on its Specialty pieces and lines (S.job.specDisc %, Edit prices › Specialty), one line in Specialty, taken
  // before the percent charges and markup so the client's price shows it.
  const sdP = +((S.job || {}).specDisc) || 0;
  if (sdP > 0) { const sT = rooms.reduce((a, R) => a + R.cabs.filter(k => k.spec).reduce((b, k) => b + k.total, 0) + R.lines.filter(l => l.spec || l.grp === 'own').reduce((b, l) => b + l.amount, 0), 0);
    if (sT > 0) jobLines.push({ name: `Specialty client discount ${NF0.format(sdP)}%`, amount: -sT * sdP / 100, grp: 'own', sum: `Client discount ${NF0.format(sdP)}%`, mk: 'other' }); }
  // 0.64.616: the level's volume discount (volTiers), one line taken before the percent charges and markup.
  const vT = volTiers(ps);
  if (vT.length) { const vk = rooms.flatMap(R => R.cabs).filter(volCab), n = vk.reduce((a, k) => a + (k.n || 1), 0), vp = volPct(vT, n);
    const amt = vk.reduce((a, k) => a + (+k.box || 0), 0);
    if (vp > 0 && amt > 0.005) jobLines.push({ name: `Volume discount (${NF0.format(n)} cabinets, ${volPctTxt(vp)}% off ${money(amt)} cabinet charges)`, amount: -amt * vp / 100, grp: 'box', sum: 'Volume discount', vol: { n, pct: vp, on: amt }, mk: 'cabinet' }); }
  // Percent charges (fuel and delivery, commission) are taken on everything above them, before markup and tax.
  const base = rooms.reduce((a, r) => a + r.total, 0) + jobLines.reduce((a, k) => a + k.amount, 0);
  const pct = ps.extras.map((x, xi) => ({ x, xi })).filter(({ x }) => x.per === 'pct' && +x.amount).map(({ x, xi }) => ({ name: `${x.name} ${+x.amount}%`, amount: base * +x.amount / 100, xi }));
  jobLines.push(...pct);
  let sub = base + pct.reduce((a, k) => a + k.amount, 0);
  // Countertops are added after the charges and markup, at their own price.
  // RULE (Ayden 2026-12-01: "i pay tax on materials so i dont charge the customer any tax"): no sales tax on any bid. A tax %
  // left on an old price sheet is ignored; q.tax stays 0 so no Tax line shows anywhere.
  const topsTotal = rooms.reduce((a, R) => a + R.topsTotal, 0);
  // 0.64.571: the Markup on the kinds it goes on (markOn), not on everything; a level from before keeps it on all of sub.
  const mkB = markAll(ps) ? { on: sub, by: null } : markBase(ps, rooms.flatMap(R => R.cabs), [...rooms.flatMap(R => R.lines), ...jobLines.filter(l => !pct.includes(l))]);
  const markup = mkB.on * (+ps.markup || 0) / 100, tax = 0;
  // Linear feet and cabinet total by type, for a price per foot. Cabinets only: tops, molding and charges are left out.
  const perFt = CAT_FT.map(([cat, name]) => { const ks = rooms.flatMap(R => R.cabs).filter(k => k.c.cat === cat && !k.c.noCount && !notCabinet(k) && !k.spec), ft = ks.reduce((a, k) => a + k.c.w * (k.n || 1), 0) / 12, total = ks.reduce((a, k) => a + k.total, 0); return { cat, name, n: ks.reduce((a, k) => a + (k.n || 1), 0), ft, total, rate: ft ? total / ft : 0 }; });
  // 0.64.473: Specialty on its own (hoods, shelves, mantels, specialty millwork): how many and what they come to.
  const spKs = rooms.flatMap(R => R.cabs).filter(k => k.spec), spLs = rooms.flatMap(R => R.lines).filter(l => l.spec);
  const spec = { n: spKs.reduce((a, k) => a + (k.n || 1), 0) + spLs.reduce((a, l) => a + (l.n || 1), 0), total: spKs.reduce((a, k) => a + k.total, 0) + spLs.reduce((a, l) => a + l.amount, 0) };
  // 0.64.615: a locked job shows exactly its locked total (lockHoldAdj).
  const lockAdj = lockHoldAdj(sub + markup + topsTotal + tax); sub += lockAdj;
  const total = sub + markup + topsTotal + tax, payments = (ps.payments || []).map((x, pi) => ({ x, pi })).filter(({ x }) => +x.pct).map(({ x, pi }) => ({ name: x.name, pct: +x.pct, amount: total * x.pct / 100, pi }));
  // 0.64.718: the payments in whole cents adding up to exactly their share of the total (each row rounded alone missed by 1¢).
  if (payments.length) { const pS = payments.reduce((a, x) => a + x.pct, 0); spreadCents(payments.map(x => x.pct), total * pS / 100).forEach((v, i) => { payments[i].amount = v; }); }
  // Additions: each with the bid's percent charges and markup on it, rounded to the cent and spread into its price.
  const pctAll = ps.extras.filter(x => x.per === 'pct' && +x.amount).reduce((a, x) => a + +x.amount, 0) / 100, mk = (+ps.markup || 0) / 100;
  // 0.64.718: an addition's installation takes the same Install scheduling % as the bid's (it had none: moving a room into
  // an addition took its scheduling off).
  const addSched = A => { const ia = schP > 0 ? A.lines.filter(l => l.inst).reduce((a, l) => a + l.amount, 0) : 0; if (Math.abs(ia) < 0.005) return A;
    const l = { name: `Install scheduling (${+schP}% of ${money(ia)} installation)`, amount: ia * schP / 100, inst: true, sched: true, mk: 'install' }; return { ...A, lines: [...A.lines, l], total: A.total + l.amount }; };
  const adds = addR.map(addSched).map(A => { const aOn = markAll(ps) ? A.total * (1 + pctAll) : markBase(ps, A.cabs, A.lines).on, price = Math.round((A.total * (1 + pctAll) + aOn * mk) * 100) / 100, topsT = Math.round((A.topsTotal || 0) * 100) / 100;
    return { ...A, add: true, price, share: price - A.total, factor: markAll(ps) || !(Math.abs(A.total) > 1e-9) ? (1 + pctAll) * (1 + mk) : price / A.total, grand: price + topsT }; });
  const addsTotal = adds.reduce((a, A) => a + A.grand, 0);
  if (ps.hideZero) for (let i = jobLines.length - 1; i >= 0; i--) if (!(Math.abs(jobLines[i].amount) > 0.004)) jobLines.splice(i, 1);
  return { rooms, jobLines, sub, markup, markOnAmt: mkB.on, markBy: mkB.by, topsTotal, tax, total, lockAdj, payments, sq: addSq(rooms.map(R => R.sq)), perFt, spec, adds, addsTotal, withAdds: total + addsTotal };
}
function quoteCSV(ps) {
  ps = jobSheet(ps);
  const q = priceJob(ps), rows = [['Room', 'Cabinet', 'Name', 'Size', 'Cabinet', 'Doors and fronts', 'Drawers, shelves, inserts', 'Panels and fillers', 'Hardware', 'Materials', 'Paint', 'Paint sq ft', 'Edgebanding', 'Edgebanding sq ft', 'Total']], m = v => (Math.round(v * 100) / 100).toFixed(2);
  q.rooms.forEach(R => {
    R.cabs.forEach(k => rows.push([R.name, k.label, k.c.name, `${fmtLen(k.c.w)} x ${fmtLen(k.c.h)} x ${fmtLen(k.c.d)}`, m(k.box), m(k.doors), m(k.extras), m(k.ends), m(k.hardware), m(k.materials), m(k.paint), k.sq.total.toFixed(1), m(k.banding || 0), (k.sq.eb || 0).toFixed(1), m(k.total)]));
    R.lines.forEach(l => rows.push([R.name, '', l.name, '', '', '', '', '', '', '', '', '', '', '', m(l.amount)]));
  });
  const end = (name, v, sq = '') => rows.push(['', '', name, '', '', '', '', '', '', '', '', sq, '', '', v]);
  q.jobLines.forEach(l => rows.push(['Job', '', l.name, '', '', '', '', '', '', '', '', '', '', '', m(l.amount)]));
  end('Subtotal', m(q.sub), q.sq.total.toFixed(1));
  if (q.markup) end(`Markup ${ps.markup}%${q.markBy ? ` on ${m(q.markOnAmt)}` : ''}`, m(q.markup));
  // 0.64.135: countertops after the cabinets' subtotal and markup, at their own price.
  q.rooms.forEach(R => (R.tops || []).forEach(l => rows.push([R.name, '', l.name, '', '', '', '', '', '', '', '', '', '', '', m(l.amount)])));
  if (topRooms(q).length) end('Countertops', m(q.topsTotal));
  if (q.tax) end(`Tax ${ps.tax}%`, m(q.tax));
  end(q.adds.length ? 'Bid total' : 'Total', m(q.total));
  q.payments.forEach(x => end(`${x.name} (${x.pct}%)`, m(x.amount)));
  // 0.64.156: additions after the bid's total, each with its own rows and price (charges and markup in), not in the total.
  if (q.adds.length) {
    rows.push([]); end('Additions (not in the bid total)', '');
    q.adds.forEach(A => {
      A.cabs.forEach(k => rows.push([`${A.name} (addition)`, k.label, k.c.name, `${fmtLen(k.c.w)} x ${fmtLen(k.c.h)} x ${fmtLen(k.c.d)}`, m(k.box), m(k.doors), m(k.extras), m(k.ends), m(k.hardware), m(k.materials), m(k.paint), k.sq.total.toFixed(1), m(k.banding || 0), (k.sq.eb || 0).toFixed(1), m(k.total)]));
      A.lines.forEach(l => rows.push([`${A.name} (addition)`, '', l.name, '', '', '', '', '', '', '', '', '', '', '', m(l.amount)]));
      if (Math.abs(A.share) >= 0.005) rows.push([`${A.name} (addition)`, '', 'Charges and markup', '', '', '', '', '', '', '', '', '', '', '', m(A.share)]);
      (A.tops || []).forEach(l => rows.push([`${A.name} (addition)`, '', l.name, '', '', '', '', '', '', '', '', '', '', '', m(l.amount)]));
      end(`${A.name} addition total`, m(A.grand));
    });
    end('Additions total', m(q.addsTotal)); end('Bid with additions', m(q.withAdds));
  }
  q.perFt.filter(t => t.n).forEach(t => rows.push(['', '', `${t.name}: ${ftLen(t.ft)} ft, ${m(t.rate)} per ft`, '', '', '', '', '', '', '', '', '', m(t.total)]));
  return rows.map(r => r.map(csvq).join(',')).join('\n');
}

/* ---------- Pricing tab ---------- */
// Laid out like the cabinet editor and Settings: the job's numbers down the left, the work in the middle
// under one row of tabs, and every button down the right.
function renderPricing() {
  if (ui.tab === 'prices') return renderPriceLib();
  if ($('#tab-prices')) $('#tab-prices').innerHTML = '';
  const ps = priceSheet(), eps = jobSheet(ps), view = ui.priceView || 'quote', q = priceJob(ps);
  // 0.64.186 (Ayden 2026-12-03, Covered Bridge: priced on Insurance because no level was ever picked; the WTC jobs pointed at a
  // deleted level): a job with no level, or one that no longer exists, says so and asks for a pick.
  const noLevel = !priceLock() && !PRICES.some(p => p.id === S.job.priceSheet);
  const sheetPick = `<label class="prx-sheet${noLevel ? ' warn' : ''}"><span>Price level</span><select data-act-change="ps-pick" aria-label="Price sheet">${noLevel ? `<option value="" selected disabled>Pick a level (priced on ${esc(ps.name)} until then)</option>` : ''}${(() => { const fq = (ui.psFind || '').toLowerCase(), l = [...PRICES].sort((x, y) => String(x.name).localeCompare(String(y.name), undefined, { numeric: true })).filter(p => !fq || p === ps || String(p.name).toLowerCase().includes(fq)); return l.map(p => `<option value="${p.id}"${p.id === ps.id && !noLevel ? ' selected' : ''}>${esc(p.name)}</option>`).join(''); })()}</select></label>${noLevel ? `<span class="prx-pct prx-nolevel" title="No price level was picked for this job${S.job.priceSheet ? ' (its level was deleted)' : ''}, so it is priced on ${esc(ps.name)}. Pick Insurance, Retail or High-end.">${icon('hint')} No price level picked</span>` : ''}${PRICES.length > 5 ? `<input type="search" class="ps-find" value="${esc(ui.psFind || '')}" placeholder="Find a sheet" aria-label="Find a price sheet">` : ''}`;
  const tabs = `<div class="setx-tabs prx-tabs" role="tablist">${[['quote', 'Quote', 'list'], ['edit', 'Edit prices', 'sliders'], ['order', 'Order', 'download'], ...(typeof profitCard === 'function' ? [['profit', 'Profit', 'tag']] : [])].map(([k, l, ic]) => `<button role="tab" data-act="price-view" data-id="${k}" aria-selected="${view === k}">${icon(ic)}${l}</button>`).join('')}</div>`;
  const body = view === 'profit' && typeof profitCard === 'function' ? profitCard(eps, q) : view === 'edit' ? priceEditor(ps) : view === 'order' ? `<div class="prx-order">${buyList()}</div>${exportHTML(false)}` : priceQuote(eps, q);
  // 0.64.473 (Ayden 2026-12-16: "the overall pricing page needs to be reworked to be easier to read and navigate, easier to
  // change prices, easier to remove install from the job"): the column of quote and sheet buttons on the right is gone, so
  // the rooms get the width. What is set for the whole job (price level, installation, lock) is one strip under the tabs;
  // printing is one button, and the rest of the quote and price sheet buttons are in two small menus beside it.
  const mb = (act, ic, l) => `<button data-act="${act}">${icon(ic)}${l}</button>`;
  const quoteMenu = `<details class="psmenu prx-menu"><summary class="btn" title="Copy, save or open a quote">${icon('list')}Quote ${icon('chevd')}</summary><div class="menu">
    ${mb('quote-copy', 'copy', 'Copy quote CSV')}${inHub() ? mb('quote-save', 'folder', 'Save quote to ' + saveWhere()) : ''}
    <label title="A quote saved or copied from here (CSV): compare it with today's prices and set them back">${icon('upload')}Open a saved quote<input type="file" accept=".csv,text/csv" data-quote-open hidden></label></div></details>`;
  const sheetMenu = `<details class="psmenu prx-menu"><summary class="btn" title="Price levels and price sheet files">${icon('tag')}Price levels ${icon('chevd')}</summary><div class="menu">
    ${mb('ps-golib', 'tag', 'Edit levels in Libraries › Prices')}${mb('ps-new', 'plus', 'New level')}${mb('ps-dup', 'copy', 'Copy this level')}${mb('ps-export', 'download', 'Save level as a file')}
    <label>${icon('upload')}Open a level file<input type="file" accept=".json,application/json,.csv,text/csv" data-ps-import hidden></label></div></details>`;
  const L = priceLock(), lockBtn = L ? '' : `<button class="btn sm" data-act="ps-lock" title="Lock job pricing: copy this job's prices into the job so nothing in the libraries can change them" aria-label="Lock job pricing">${icon('lock')}Lock</button>`;
  const strip = `<div class="prx-strip">${sheetPick}${instControl(ps, q)}<span class="ed-gap"></span>${lockBtn}</div>`;
  // 0.64.660 (Ayden 2026-12-22: "the pricing page is still very hard to read", "having the rooms on the left side just puts
  // everything lower than it should be"; then "having the left side with the total price and adjustments was right just not
  // having rooms there", "if i get too many rooms this wont work"): the left column keeps the job total and the charges
  // only. The rooms are one pick over the page (a list that takes any number of rooms, with back/next), and Whole job opens
  // with every room in one table. Only the layout: prices are untouched.
  $('#tab-pricing').innerHTML = `<div class="prx prx2 prx3${L ? ' prx-locked' : ''}"><aside class="prx-side">${prxLeft(ps, q)}</aside>
    <section class="prx-main"><div class="prx-top"><div class="prx-top1"><h2>Pricing</h2>${tabs}<span class="ed-gap"></span><div class="prx-r"><button class="btn primary" data-act="quote-print" title="Print or save the quote">${icon('print')}Print</button>${quoteMenu}${sheetMenu}</div></div>${strip}</div><div class="prx-body ${view}${L ? ' locked' : ''}">${L ? lockBar(q) : ''}${body}</div></section></div>`;
  pqRefind('pricing');
}
// The left column: the job total, price per foot by type, the totals with markup, tax and payments, and where to jump.
// 0.64.13 (Ayden 2026-11-26: "give me subtotals in pricing"): each room's cabinets add up column by column under the
// cabinets, and the totals card shows the job by group (cabinets, doors, drawers and inserts, panels, hardware, materials,
// paint, then tops, molding, installation and other lines) before the percent charges. Display only: no price changes.
const sumK = (ks, f) => ks.reduce((a, k) => a + (+k[f] || 0), 0);
// 0.64.117 (Ayden 2026-12-01: "its hard to explain the charges and the marketing and the designer and the markup", "so split
// it between every room and add it in"): the percent charges (fuel and delivery, marketing, designer commission), the job's own
// lines and the markup are spread over the rooms by each room's price, so a room's price is all-in and the rooms add up to the
// subtotal before tax to the cent. Display only: the job's total is the same.
// Whole cents in proportion to parts, adding up to exactly goal (the leftover cents go to the largest remainders).
function spreadCents(parts, goal) {
  const base = parts.reduce((a, x) => a + x, 0), G = Math.round(goal * 100);
  if (!(Math.abs(base) > 1e-9)) return parts.map((x, i) => i === 0 ? G / 100 : 0);
  const raw = parts.map(x => x / base * G), out = raw.map(Math.floor); let left = G - out.reduce((a, x) => a + x, 0);
  raw.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
  return out.map(c => c / 100);
}
// Each room's all-in price (before tax), and what the charges add to it. The rooms of the job add up to sub + markup.
function roomsAllIn(q) {
  const all = spreadCents(q.rooms.map(R => R.total), q.sub + q.markup);
  return q.rooms.map((R, i) => ({ R, price: all[i], share: all[i] - R.total }));
}
// 0.64.130 (check 2026-12-01): the customer's rows in a room (each cabinet and line with its share of the charges) are rounded
// together, so they add up to the room's printed price to the cent (they could be a few cents off, 8 on Refuge's vanities).
// parts: each row's amount with the charges in; returns each row in whole cents, adding up to price.
function roomRowsCents(parts, price) { return Math.abs(parts.reduce((a, x) => a + x, 0)) > 1e-9 ? spreadCents(parts, price) : parts.map(x => Math.round(x * 100) / 100); }
// The tax as shown beside all-in rooms: what is left of the total, so subtotal + tax is the total to the cent.
// 0.64.135: countertops are their own amount between the subtotal and the tax.
const taxShown = q => Math.round(q.total * 100) / 100 - Math.round((q.sub + q.markup) * 100) / 100 - Math.round((q.topsTotal || 0) * 100) / 100;
// The rooms with countertops, for the separate Countertops section (Quote, printed quote, Print price pages, CSV).
const topRooms = q => q.rooms.filter(R => R.tops && R.tops.length);
// Pricing › Quote shows the charges in the rooms unless Ayden asks to see them apart (kept on this computer).
const PRX_APART_KEY = () => KEY + '.prxapart';
function prxApart() { if (ui.prxApart == null) { try { ui.prxApart = localStorage.getItem(PRX_APART_KEY()) === '1'; } catch (_) { ui.prxApart = false; } } return ui.prxApart; }
// 0.64.116 (Ayden 2026-12-01: "I want the pricing tab to be easier to read with totals for certain things like hardware and
// doors/drawers"): the whole job by what the money is for. Every dollar of every cabinet and every line lands in exactly one
// group, so the groups add up to the total before the percent charges. Display only: no price changes.
// What kind of panel money a cabinet row's Panels amount (ends less its fillers) is: a hand-placed panel or a Mozaik filler
// drawn as a tall panel by its size (panelCatOf), a cabinet's applied end panels by the cabinet (Island on an island line),
// a finished board or the ceiling trim apart.
const PANEL_ROW = { Base: 'Base end panels', Wall: 'Wall end panels', Tall: 'Tall end panels', Island: 'Island panels', board: 'Finished boards', trim: 'Ceiling trim', other: 'Other panels' };
function panelKindOf(k) {
  const c = k && k.c; if (!c) return 'other';
  if (k.finShelf) return 'board';
  if (c.moz && /ceiling/.test(c.moz)) return 'trim';
  if (k.panelPiece) return panelCatOf(c);
  return c.cat === 'Base' && onIsland(c) ? 'Island' : ['Base', 'Wall', 'Tall'].includes(c.cat) ? c.cat : 'other';
}
const SUM_GROUPS = [['box', 'Cabinet boxes', 'box'], ['dd', 'Doors and drawers', 'door'], ['hw', 'Hardware', 'tag'], ['decor', 'Decorative parts', 'tag'], ['ins', 'Shelves and inserts', 'shelf'], ['panels', 'Panels', 'ends'], ['fill', 'Fillers', 'ends'],
  ['own', 'Specialty', 'stack'], ['wtops', 'Wood tops we make', 'ruler'], ['tops', 'Countertops', 'ruler'], ['mold', 'Molding', 'ruler'], ['inst', 'Installation', 'home'], ['other', 'Other charges', 'plus']];
function jobSummary(ps, q) {
  // 0.64.473: a Specialty piece (hood, bracket shelf, mantel...) is one row of Specialty with its whole price, not split into
  // boxes, doors and hardware: it is priced on its own, apart from the Base/Wall/Tall cabinets.
  // 0.64.492 (Ayden 2026-12-16: "i cant click on any of thos heads to see where whats charged and the cost"): every row
  // carries what makes it up as its 3rd element, items [what, where, amount]: the cabinets (by label and size), the
  // hardware (count x each) or the price lines, so the Job summary opens each row to show where its money comes from.
  const allK = q.rooms.flatMap(R => R.cabs.map(k => ({ ...k, rm: R.name }))), ks = allK.filter(k => !k.spec), spK = allK.filter(k => k.spec);
  const cabWhat = k => [k.label, k.c && k.c.name].filter(Boolean).join(' '), cabWhere = k => [k.rm, k.c && [k.c.w, k.c.h, k.c.d].every(v => +v > 0) ? `${fmtLen(k.c.w, 1)} × ${fmtLen(k.c.h, 1)} × ${fmtLen(k.c.d, 1)}` : ''].filter(Boolean).join(' · ');
  const per = (f, how) => ks.map(k => { const v = f(k), h = how && how(k, v); return [cabWhat(k), [cabWhere(k), h].filter(Boolean).join(' · '), v]; }).filter(x => Math.abs(x[2]) >= 0.005);
  const row = (n, f, how) => { const it = per(f, how); return [n, it.reduce((a, x) => a + x[2], 0), it]; };
  const perFtOf = (k, v) => k.c && +k.c.w > 0 ? `${money(v / (k.n || 1) / (k.c.w / 12))}/ft` : '';
  const xbRow = (n, f) => row(n, k => +(k.xb || {})[f] || 0), kRow = (n, f, how) => row(n, k => +k[f] || 0, how);
  const ls = q.rooms.flatMap(R => R.lines.map(l => ({ ...l, rm: R.name }))).concat(q.jobLines.filter(l => l.xi == null).map(l => ({ ...l, rm: 'Whole job' })));
  const grpOf = l => l.inst ? 'inst' : l.grp || (/^Molding \(/.test(l.name) ? 'mold' : l.top ? 'tops' : 'other');
  // Lines of one kind across rooms add into one row: "Installation, base cabinets" from every room is one number.
  const lineRows = g => { const m = new Map(); ls.filter(l => grpOf(l) === g).forEach(l => { const n = l.sum || (g === 'own' && !l.grpTyped && /^\S*\d\S* /.test(l.name) || /^#\S+ /.test(l.name) ? String(l.name).replace(/^\S+ /, '').replace(/ \((?:[^()]|\([^()]*\))*\)$/, '') : String(l.name).replace(/ \((?:[^()]|\([^()]*\))*\)$/, '')).replace(/^(Panel|Installation), (.)/, (_, a, ch) => ch.toUpperCase()).replace(/, (left|right) side$|, (inner|outer) face$/, ''); const r = m.get(n) || [n, 0, []]; r[1] += l.amount; r[2].push([String(l.name), l.rm, l.amount]); m.set(n, r); }); return [...m.values()]; };
  // Hardware by kind, at the sheet's price each with the hardware markup, like each cabinet's Hardware.
  // Each kind opens to its pieces: how many in the job x the price each (with the hardware markup).
  const hwT = sumK(ks, 'hardware'), hwOn = ps.hardware && ps.hardware.on, hwM = gMark(ps, 'hardware'), hwK = {}, hwN = {};
  if (hwOn) ks.forEach(k => Object.entries(k.bom || {}).forEach(([n, x]) => { const g = hwKindOf(n), key = g === 'hinge' ? 'Hinges and plates' : g === 'slide' ? 'Drawer guides and locks' : g === 'pull' ? 'Pulls and knobs' : 'Other hardware'; hwK[key] = (hwK[key] || 0) + x * hwItemCost(ps, n) * hwM; ((hwN[key] = hwN[key] || {})[n] = (hwN[key][n] || 0) + x); }));
  const hwIt = key => Object.entries(hwN[key] || {}).map(([n, x]) => [n, `${+x.toFixed(2)} × ${money(hwItemCost(ps, n) * hwM)}`, x * hwItemCost(ps, n) * hwM]).filter(x => Math.abs(x[2]) >= 0.005).sort((a, b) => b[2] - a[2]);
  const hwRows = Math.abs(Object.values(hwK).reduce((a, x) => a + x, 0) - hwT) < 0.005 ? ['Hinges and plates', 'Drawer guides and locks', 'Pulls and knobs', 'Other hardware'].filter(n => hwK[n]).map(n => [n, hwK[n], hwIt(n)]) : [kRow('Hardware', 'hardware')];
  // 0.64.297 (Ayden 2026-12-08: "put paint into the doors section and panels, use the sqft cost"): each cabinet's paint is
  // split by its painted sq ft at the paint price: fronts go with Doors and drawers, end panels, fillers and toe skins with
  // Panels and fillers. Only paint inside the cabinet stays with Cabinet boxes. Same total, only the group changes.
  const pK = (k, f) => { const q2 = k.sq || {}, t = +q2.total || 0; return t > 1e-9 ? (+k.paint || 0) * f(q2) / t : 0; };
  const fFr = x => +x.fronts || 0, fPn = x => (+x.panels || 0) + (+x.toe || 0), fFl = x => +x.fillers || 0;
  // 0.64.507 (Ayden 2026-12-17: fillers "a category of pricing, so like base tall and wall", "same idea for panels"): Panels
  // and Fillers are two groups, each by kind (panelKindOf / fillerCatOf), the same kinds as their charges in Edit prices.
  const pnRows = () => { const by = new Map(); ks.forEach(k => { const v = (+k.ends || 0) - (+k.fill || 0); if (Math.abs(v) < 0.005) return; const n = PANEL_ROW[panelKindOf(k)] || PANEL_ROW.other;
    const r = by.get(n) || [n, 0, []]; r[1] += v; r[2].push([cabWhat(k), cabWhere(k), v]); by.set(n, r); }); return [...Object.values(PANEL_ROW)].map(n => by.get(n)).filter(Boolean); };
  const flRows = () => FILLER_CATS.map(([cat, l]) => row(l + 's', k => k.fillCat === cat ? +k.fill || 0 : 0));
  const rows = {
    box: [kRow('Cabinet charge', 'box', perFtOf), kRow('Materials and banding', 'materials'), row('Paint inside cabinets', k => (+k.paint || 0) - pK(k, fFr) - pK(k, fPn) - pK(k, fFl)), kRow('Prefinished edgebanding', 'banding'), ...lineRows('box'), row('Cabinet price boxes and upcharges', k => (+k.custom || 0) + (+k.upcharge || 0))],
    dd: [kRow('Doors and drawer fronts', 'doors'), row('Paint, doors and drawer fronts', k => pK(k, fFr)), xbRow('Drawer boxes', 'boxes'), xbRow('Charge per drawer', 'drawers')],
    hw: [...hwRows, xbRow('Pull and knob drilling', 'pulls'), ...lineRows('hw')],
    decor: lineRows('decor'),
    ins: [xbRow('Shelves', 'shelves'), xbRow('Inserts and accessories', 'inserts'), xbRow('Extra work (cutting, banding, building extra pieces)', 'work')],
    panels: [...pnRows(), row('Paint, panels and toe skins', k => pK(k, fPn)), ...lineRows('panels')],
    fill: [...flRows(), row('Paint, fillers', k => pK(k, fFl))],
    own: [...(() => { const m = new Map(); spK.forEach(k => { const n = k.c.name || specName(k.spec), r = m.get(n) || [n, 0, []]; r[1] += k.total; r[2].push([cabWhat(k), cabWhere(k), k.total]); m.set(n, r); }); return [...m.values()]; })(), ...lineRows('own')], wtops: lineRows('wtops'), tops: lineRows('tops'), mold: lineRows('mold'), inst: lineRows('inst'), other: lineRows('other')
  };
  const groups = SUM_GROUPS.map(([id, name, ic]) => { const r = rows[id].filter(x => Math.abs(x[1]) >= 0.005); return { id, name, ic, rows: r, total: r.reduce((a, x) => a + x[1], 0) }; }).filter(g => g.rows.length);
  const pct = q.jobLines.filter(l => l.xi != null), before = q.sub - pct.reduce((a, l) => a + l.amount, 0);
  return { groups, before, pct, sum: groups.reduce((a, g) => a + g.total, 0) };
}
document.addEventListener('toggle', e => { const d = e.target; if (!d.closest || !d.closest('.prx-sum') || !d.dataset || !d.dataset.k) return; ui.prxOpen = ui.prxOpen || {}; if (d.open) ui.prxOpen[d.dataset.k] = 1; else delete ui.prxOpen[d.dataset.k]; }, true);
// 0.64.296 (Ayden 2026-12-08: "i dont want to show the exact prices for cabinets i think it scares clients", "he wants a
// breakdown style, so show insert cost total, hardware cost total, cabinet box total ... a breakdown that doesnt reveal my
// prices"): the customer's price by what the money is for (the Job summary groups), every charge and the markup spread in,
// adding up to goal to the cent. No cabinet prices, no per foot prices, no markup or charge lines: each group shows what
// is in it by name only. rooms: the rooms on the page (the job's own lines come in only when every room is printed).
const BD_WHAT = { 'Cabinet charge': 'Construction', 'Materials and banding': 'Materials and edgebanding', 'Prefinished edgebanding': 'Edgebanding',
  'Cabinet price boxes and upcharges': 'Options', 'Charge per drawer': '', 'Pull and knob drilling': 'Drilling for pulls and knobs', 'Paint inside cabinets': 'Paint inside', 'Paint, doors and drawer fronts': 'Paint', 'Paint, panels and toe skins': 'Paint', 'Paint, fillers': 'Paint', 'Inserts and accessories': 'Inserts and accessories' };
function priceBreakdown(ps, q, rooms, goal) {
  const whole = rooms.length === q.rooms.length && rooms.every(R => q.rooms.includes(R));
  const sm = jobSummary(ps, { ...q, rooms, jobLines: whole ? q.jobLines : [] });
  const amt = spreadCents(sm.groups.map(g => g.total), goal);
  return sm.groups.map((g, i) => { const w = [...new Set(g.rows.map(([n]) => BD_WHAT[n] ?? n).filter(Boolean))].filter(n => n !== g.name);
    return { id: g.id, name: g.id === 'other' ? 'Other items' : g.name, what: w.length > 6 ? [...w.slice(0, 5), `${w.length - 5} more`] : w, total: amt[i] }; })
    .filter(g => Math.abs(g.total) >= 0.005);
}
// The breakdown as a table (Print price sheet and the customer's quote). cls: the table's class, foot: the total row's name ('' for none, when the totals follow).
function breakdownTable(B, cls, foot) {
  return `<table class="${cls}"><thead><tr><th>What it is for</th><th class="r">Price</th></tr></thead><tbody>${B.map(g => `<tr><td><b>${esc(g.name)}</b>${g.what.length ? `<div class="bd-what">${esc(g.what.join(', '))}</div>` : ''}</td><td class="r">${money(g.total)}</td></tr>`).join('')}</tbody>
    ${foot === '' ? '' : `<tfoot><tr><td><b>${esc(foot || 'Total')}</b></td><td class="r"><b>${money(B.reduce((a, g) => a + g.total, 0))}</b></td></tr></tfoot>`}</table>`;
}
// The card at the top of Pricing › Quote: each group with its total and what is in it, then the charges and the total.
function summaryCard(ps, q) {
  const sm = jobSummary(ps, q), apart = prxApart(), pctOf = v => q.total ? ` <em>${NF0.format(Math.round(v / q.total * 100))}%</em>` : '';
  // With the charges in, each group carries its share of them by its price, like the rooms do.
  const allIn = q.sub + q.markup, k = !apart && Math.abs(sm.before) > 1e-9 ? allIn / sm.before : 1, gT = apart ? sm.groups.map(g => g.total) : spreadCents(sm.groups.map(g => g.total), allIn);
  const charges = sm.pct.reduce((a, l) => a + l.amount, 0) + q.markup;
  // 0.64.492 (Ayden 2026-12-16: "there is so much going on in the screen at once", "i cant click on any of thos heads to see
  // where whats charged and the cost"): one line per group with its share and total, nothing else until it is clicked.
  // A group opens to its rows; a row opens to what makes it up (cabinets with size and $/ft, hardware count x each, the
  // price lines with their rate). Open/closed is kept across redraws (ui.prxOpen) by a data-k key.
  const isOpen = key => !!(ui.prxOpen && ui.prxOpen[key]);
  const items = (it, kk) => `<div class="prx-siw"><table class="prx-sit"><tbody>${it.slice().sort((a, b) => b[2] - a[2]).map(([w, h, v]) => `<tr><td>${esc(w)}${h ? `<small>${esc(h)}</small>` : ''}</td><td class="n">${money(v * kk)}</td></tr>`).join('')}</tbody></table></div>`;
  const grp = (g, gi) => { const kk = gT[gi] && g.total ? gT[gi] / g.total : k, key = 'g:' + g.id, only = g.rows.length === 1 && g.rows[0][0] === g.name;
    const rowsH = (only ? [] : g.rows).map(([n, v, it]) => { const rk = key + ':' + n, sub = it && (it.length > 1 || (it[0] && it[0][0] !== n));
      return sub ? `<details class="prx-sr" data-k="${esc(rk)}"${isOpen(rk) ? ' open' : ''}><summary><span>${esc(n)}</span>${it.length > 1 ? `<em>${it.length}</em>` : ''}<b>${money(v * kk)}</b></summary>${items(it, kk)}</details>`
        : `<div class="prx-sr"><div class="prx-srl"><span>${esc(n)}</span><b>${money(v * kk)}</b></div></div>`; }).join('');
    const body = only && g.rows[0][2] && g.rows[0][2].length ? items(g.rows[0][2], kk) : rowsH;
    return `<details class="prx-sg" data-k="${key}"${isOpen(key) ? ' open' : ''}><summary>${icon(g.ic)}<span>${esc(g.name)}</span><i style="--w:${q.total ? Math.max(1, Math.min(100, gT[gi] / q.total * 100)).toFixed(1) : 0}%"></i>${pctOf(gT[gi])}<b>${money(gT[gi])}</b></summary><div class="prx-sgb">${body || '<div class="note">Nothing more to show.</div>'}</div></details>`; };
  const topT = topRooms(q).length ? [['Countertops (separate)', q.topsTotal, 'b']] : [];
  const tail = apart ? [['Before charges', sm.before, 'b'], ...sm.pct.map(l => [l.name, l.amount]), ...(q.markup ? [[`Markup ${NF0.format(+ps.markup || 0)}%`, q.markup]] : []), ...topT, ...(q.tax ? [[`Tax ${+ps.tax || 0}%`, q.tax]] : [])]
    : [[topT.length ? 'Cabinets subtotal' : 'Subtotal', allIn, 'b'], ...topT, ...(q.tax ? [[`Tax ${+ps.tax || 0}%`, taxShown(q)]] : [])];
  const names = [...sm.pct.map(l => l.name.replace(/ [\d.]+%$/, '').toLowerCase()), ...(q.markup ? ['markup'] : [])];
  const note = !apart && Math.abs(charges) >= 0.005 ? `<div class="note prx-sumn" title="${esc(`Every price here includes ${names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0] || 'the charges'}, spread over each group and room by its price.${topT.length ? ' Countertops are priced on their own, with no charges or markup.' : ''}`)}">Prices include ${money(charges)} of charges and markup. Click a line to see what is in it.</div>` : '<div class="note prx-sumn">Click a line to see what is in it.</div>';
  const btn = `<button class="btn sm prx-apart" data-act="prx-apart" title="${apart ? 'Put the charges and markup back inside each room and group price' : 'Show fuel, marketing, commission and markup on their own lines (for you, not the customer)'}">${icon(apart ? 'check' : 'list')}${apart ? 'Charges shown apart' : 'Show charges apart'}</button>`;
  return `<div class="psec box prx-sum" id="prx-room-sum">${secHead('list', 'Job summary', 'teal')}<div>
    <div class="prx-sgs">${sm.groups.map(grp).join('')}</div>
    <div class="prx-sumt"><div class="prx-sumc">${tail.map(([n, v, b]) => `<span${b ? ' class="b"' : ''}>${esc(n)} <b>${money(v)}</b></span>`).join('')}</div>${btn}<div class="prx-sumg"><span>${q.adds.length ? 'Bid total' : 'Total'}</span><b>${money(q.total)}</b></div></div>${q.adds.length ? `<div class="prx-sumt prx-suma"><div class="prx-sumc">${q.adds.map(A => `<span>${esc(A.name)} <b>${money(A.grand)}</b></span>`).join('')}<span class="b">Additions (not in the bid) <b>${money(q.addsTotal)}</b></span></div><div class="prx-sumg"><span>With all additions</span><b>${money(q.withAdds)}</b></div></div>` : ''}${note}</div></div>`;
}
// 0.64.473: Base, Wall and Tall by the foot, and Specialty (hoods, shelves, mantels, millwork) on its own beside them.
// 0.64.545: shown on Pricing › Quote › Whole job.
function prxTiles(q) {
  const tone = { Base: 'amber', Wall: 'blue', Tall: 'violet' };
  return q.perFt.map(t => `<div class="prx-ft ${tone[t.cat] || 'teal'}"><span>${esc(t.name.replace(/ cabinets$/, ''))}</span><b>${t.n ? money(t.rate) + '<em>/ft</em>' : '–'}</b><small>${t.n ? `${ftLen(t.ft)} ft · ${money(t.total)}` : 'None'}</small></div>`).join('')
    + `<div class="prx-ft rose"><span>Specialty</span><b>${q.spec && q.spec.n ? money(q.spec.total) : '–'}</b><small>${q.spec && q.spec.n ? `${q.spec.n} piece${q.spec.n === 1 ? '' : 's'}, own prices` : 'None'}</small></div>`;
}
// 0.64.660: the left column: the job total (with the Quote check), then the job's totals and charges.
function prxLeft(ps, q) {
  const nCab = q.rooms.reduce((a, R) => a + R.cabs.length * (R.n || 1), 0);
  const qc = typeof quoteCheckCount === 'function' ? quoteCheckCount(jobSheet(ps)) : 0;
  return `<div class="prx-grand"><span>${q.adds.length ? 'Bid total' : 'Total'}</span><b>${money(q.total)}</b><small>${q.rooms.length} room${q.rooms.length === 1 ? '' : 's'} · ${nCab} cabinets · ${sqft(q.sq.total)} sq ft paint${q.adds.length ? ` · + ${money(q.addsTotal)} in ${q.adds.length} addition${q.adds.length === 1 ? '' : 's'}` : ''}</small>${qc ? `<button class="prx-qcchip" data-act="prx-jump" data-id="job" title="See the Quote check on Whole job">${icon('hint')}Quote check: ${qc} thing${qc === 1 ? '' : 's'}</button>` : ''}</div>${priceTotals(ps, q)}`;
}
// The job's totals and charges (markup, percents, countertops $/sq ft, payments), on Pricing › Quote › Whole job.
function priceTotals(ps, q) {
  // The percents are edited right here (Ayden 2026-11-18); they save to the price sheet like Edit prices does.
  // 0.64.181: they are this job's own numbers (Libraries › Prices changes the level); green when the job has its own.
  const pin = (ref, f, v, label) => { const gp = ref === R ? '_' : ref.split(':').slice(2).join(':'), jv = jobOvVal(gp, f), on = ovTyped(jv);
    return `<span class="prx-pct${on ? ' pq-jobpct' : ''}"${on ? ` title="This job's own. The ${esc(ps.name)} level has ${NF0.format(+v || 0)}%"` : ''}>${ctl(ref, f, on ? jv : (v ?? 0), 'num', { label })}%</span>`; }, R = 'psh:' + ps.id, X = i => `pshp:${ps.id}:extras.${i}`;
  const pcts = ps.extras.map((x, i) => ({ x, i })).filter(({ x }) => x.per === 'pct').map(({ x, i }) => { const l = q.jobLines.find(k => k.xi === i);
    return `<tr><td>${esc(x.name)} ${pin(X(i), 'amount', x.amount, x.name + ' percent')}</td><td class="n">${money(l ? l.amount : 0)}</td></tr>`; }).join('');
  const topAmt = q.topsTotal;
  // 0.64.183 (Ayden 2026-12-02, Jason tops: "i adjust the price but it doesnt move"): tops or bid rooms with their own
  // $/sq ft don't follow this box, so say how many and offer to put them back on it.
  const own = topOwnPrices(), nOwn = own.tops + own.rooms.length;
  const ownTxt = [own.tops ? `${own.tops} ${own.tops === 1 ? 'top has its' : 'tops have their'} own price (Tops tab)` : '', own.rooms.length ? `${own.rooms.map(esc).join(', ')} ${own.rooms.length === 1 ? 'has its' : 'have their'} own room price` : ''].filter(Boolean).join('; ');
  // 0.64.660: one short line (the rooms by name on hover), it listed 28 rooms down the left on 7th & Main.
  const ownShort = [own.tops ? `${own.tops} top${own.tops === 1 ? '' : 's'}` : '', own.rooms.length ? `${own.rooms.length} room${own.rooms.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ');
  const ownNote = nOwn ? `<div class="note prx-topown" title="${esc(ownTxt)}">${ownShort} ${nOwn === 1 ? 'has its' : 'have their'} own price. <button class="linkbtn" data-act="quote-top-own">Use this price for all</button></div>` : '';
  const topRow = topRooms(q).length || q.rooms.some(R => R.topsAny) || S.job.topSq != null ? `<tr class="prx-topsq"><td>Countertops <span class="prx-pct">$${ctl('job', 'topSq', topSqJob(ps), 'num', { label: 'Countertops dollars per square foot for the job', blank: true, ph: topSqRate(ps) })}/sq ft</span>${ownNote}</td><td class="n">${money(topAmt)}</td></tr>` : '';
  // 0.64.116: one line per group of the Quote's Job summary (the summary card has what is in each).
  // 0.64.473: the job by what it is (cabinets, specialty, tops, molding, installation, other), not the Job summary's ten
  // groups again (they are on the Quote). Same dollars: every group lands in one line here.
  const sm = jobSummary(ps, q), gt = ids => sm.groups.filter(g => ids.includes(g.id)).reduce((a, g) => a + g.total, 0);
  const CATS = [['Cabinets', ['box', 'dd', 'hw', 'decor', 'ins', 'panels', 'fill'], 'Boxes, doors and drawers, hardware, shelves and inserts, panels and fillers'], ['Specialty', ['own'], 'Hoods, floating and bracket shelves, mantels and other specialty pieces, each at its own price'], ['Wood tops we make', ['wtops']], ['Countertop lines', topRow ? [] : ['tops']], ['Molding', ['mold']], ['Installation', ['inst']], ['Other charges', ['other']]];
  const instOn = anyInstaller(ps);
  // 0.64.616: the volume discount on its own line under Cabinets (Cabinets shown before it), same dollars.
  const vol = q.jobLines.find(l => l.vol), volAmt = vol ? vol.amount : 0;
  const subs = CATS.map(([n, ids, tip]) => { const v = gt(ids) - (n === 'Cabinets' ? volAmt : 0), inst = n === 'Installation'; if (Math.abs(v) < 0.005 && !inst) return '';
    if (n === 'Cabinets' && vol) return `<tr class="sub"><td${tip ? ` title="${tip}"` : ''}>${n}</td><td class="n">${money(v)}</td></tr><tr class="sub prx-vol"><td title="${esc(vol.name + '. Change the steps in Edit prices › Markup and charges › Volume discount.')}">Volume discount <span class="prx-pct">${NF0.format(vol.vol.n)} cabinets, ${volPctTxt(vol.vol.pct)}%</span></td><td class="n">${money(vol.amount)}</td></tr>`;
    return `<tr class="sub${inst && !instOn ? ' off' : ''}"><td${tip ? ` title="${tip}"` : ''}>${n}${inst ? ` <button class="linkbtn prx-instx" data-act="${instOn ? 'quote-inst-off' : 'quote-inst-on'}">${instOn ? 'Remove' : 'Add'}</button>` : ''}</td><td class="n">${inst && !instOn ? 'None' : money(v)}</td></tr>`; }).join('');
  // 0.64.7xx (Ayden 2026-12-28, the bottom bar's face on Pricing): the same rows in three labelled cards (what it is for,
  // the charges, the total and payments) so each part reads on its own. Same rows, same numbers; screen only.
  const card = (cls, lab) => `</tbody></table></div><div class="prx-lcard ${cls}"><div class="prx-lcap">${lab}</div><table class="prx-tot"><tbody>`;
  const tot = `<div class="prx-lcard for"><div class="prx-lcap">What it is for</div><table class="prx-tot"><tbody>${subs}<tr class="subt"><td>Before charges</td><td class="n">${money(sm.before)}</td></tr>${card('chg', 'Charges and markup')}${pcts}
    <tr><td>Subtotal</td><td class="n">${money(q.sub)}</td></tr><tr><td title="${esc(markOnSay(ps, q))}">Markup ${pin(R, 'markup', ps.markup, 'Markup percent')}${q.markBy ? `<div class="note">on ${money(q.markOnAmt)}</div>` : ''}</td><td class="n">${money(q.markup)}</td></tr>${topRow}${card('pay', 'Total and payments')}
    <tr class="grand"><td>${q.adds.length ? 'Bid total' : 'Total'}</td><td class="n">${money(q.total)}</td></tr>${(ps.payments || []).map((x, i) => { const p = q.payments.find(y => y.pi === i);
      return `<tr class="pay"><td>${esc(x.name)} ${pin(`pshp:${ps.id}:payments.${i}`, 'pct', x.pct, x.name + ' percent')}</td><td class="n">${money(p ? p.amount : 0)}</td></tr>`; }).join('')}${q.adds.length ? `<tr class="addt"><td>Additions (${q.adds.length})</td><td class="n">${money(q.addsTotal)}</td></tr><tr class="addt b"><td>With additions</td><td class="n">${money(q.withAdds)}</td></tr>` : ''}</tbody></table></div>`;
  // 0.64.545 (Ayden 2026-12-17, Pricing "messy and hard to see and adjust", "hard to see every room"): the left column is the
  // job total, then every part of the quote as one list (Whole job, each room with its price, additions, job lines,
  // countertops, hardware and paint): a click shows that part alone. Then the job's totals and charges. The per-foot tiles
  // moved to Whole job.
  return tot;
}
// 0.64.660: the key the open lines of Pricing › Quote are kept under, one per job.
const PRX_SEC_KEY = () => KEY + '.prxsec:' + (S.job.id || S.job.name || '');
// 0.64.660: a room's table shows each cabinet's price only; "Show price parts" adds the box, doors, drawers... columns (kept
// on this computer). Clicking a line still shows its parts on the right.
// A price line's name, with what it is worked out from (the last bracket) small and grey after it.
function prxLineName(n) { const m = /^(.*?) \(((?:[^()]|\([^()]*\))*)\)$/.exec(String(n)); return m ? `${esc(m[1])} <span class="prx-ld" title="${esc(m[2])}">${esc(m[2])}</span>` : esc(n); }
function prxParts() { if (ui.prxParts == null) { try { ui.prxParts = localStorage.getItem(KEY + '.prxparts') === '1'; } catch (_) { ui.prxParts = false; } } return ui.prxParts; }
const topSqRate = ps => { const v = ((ps || {}).topSq || {}).rate; return v !== '' && v != null && isFinite(+v) ? +v : 70; };
// Countertop $/sq ft: a room's own rate, else the job's (Pricing › Quote, left side), else the price sheet's (Ayden 2026-11-19).
const numOr = (v, d) => v !== '' && v != null && isFinite(+v) ? +v : d;
const topSqJob = ps => numOr(S.job.topSq, topSqRate(ps));
/* 0.64.372 (Ayden 2026-12-12, Argil (2): "i want to add a what if to remove the countertop that is reclaimed wood"): while a What if
   option is priced (wiTry in whatif.js), topTry.off takes a countertop style ('*' = every top) out of the price, the top layer
   of whether a top is priced: over the run's own In price box and its own $/sq ft, so its lines, sink cutouts and the install
   counts that come from tops all go. Only wiTry sets it, and puts it back to null before anything is drawn or saved. */
let topTry = null;
const topTryOff = t => !!(topTry && topTry.off && (topTry.off === '*' || (t.tpl && t.tpl.id === topTry.off)));
const topPriced = t => !!t.on && !!t.priced && !topTryOff(t) && !topByOthers(t.tpl);   // 0.64.588: a top by others is off the bid
// 0.64.373 (Ayden 2026-12-12, Argil (2): "it didnt remove the legs as well"): a top taken out takes the legs that hold it up.
// A leg holds up a top when it stands on the same wall line and side, inside the top's length (with its overhangs), and
// reaches up to the top's underside (within 1"), like the Argil island's reclaimed beam legs under the plank top.
function topTryLeg(s) {
  if (!topTry || !topTry.off || typeof shapeLeg !== 'function' || !shapeLeg(s)) return false;
  const b = shapeBox(s.pts || []), x0 = +s.off || 0, x1 = x0 + b.w, z1 = (+s.elev || 0) + b.h;
  return countertopRuns().some(t => t.on && t.priced && topTryOff(t) && t.wall === s.wall && (+t.side || 1) === (+s.side || 1)
    && x0 >= t.start - (t.ovS || 0) - 0.5 && x1 <= t.end + (t.ovE || 0) + 0.5 && Math.abs(z1 - (+t.top || 0)) <= 1);
}
const topSqFor = (ps, r) => numOr(r && r.topSq, topSqJob(ps));
// Tops and bid rooms (not Additions, which keep their own) with their own countertop $/sq ft: { tops, rooms: [names] }.
const ownRate = v => v !== '' && v != null && isFinite(+v);
function topOwnPrices() {
  const out = { tops: 0, rooms: [] };
  (S.rooms || []).forEach(rm => { if (isAddRoom(rm)) return; if (ownRate(rm.topSq)) out.rooms.push(rm.name);
    withRoom(rm, () => { out.tops += countertopRuns().filter(t => t.on && t.priced && ownRate(t.rate)).length; }); });
  return out;
}
// Puts those tops and rooms back on the job's countertop price.
function topOwnClear() {
  mutate(() => (S.rooms || []).forEach(rm => { if (isAddRoom(rm)) return; delete rm.topSq;
    (rm.genTops || []).forEach(g => { delete g.rate; }); Object.values(rm.ctRuns || {}).forEach(o => { if (o) delete o.rate; }); }));
}
// One top's own $/sq ft (Tops tab, a custom butcher block), else its room's.
// 0.64.110 (Ayden 2026-12-01: "we charge like $70sqft for wood tops", "its like countertop pricing"): wood tops the shop
// makes (butcher block, endgrain, live edge, wood veneer tops) have their own $/sq ft on the price sheet, $70 to start.
// The job's and room's countertop $/sq ft are for stone the customer may buy elsewhere (often $0), so they don't touch
// wood tops; This job only can still set a job's own wood top price. A top's own price (Tops tab) still wins.
const WOOD_TOP_RE = /butcher|end ?grain|wood|oak|maple|walnut|cherry|alder|hickory|birch|ash|veneer|live edge/i, STONE_TOP_RE = /quartz|granite|marble|stone|laminate|solid surface|corian|porcelain|concrete|soapstone/i;
function woodTop(tpl) {
  if (!tpl) return false;
  const m = typeof mat === 'function' && tpl.mat ? mat(tpl.mat) : null, txt = `${tpl.name || ''} ${m ? m.name || '' : ''} ${tpl.mat || ''}`;
  return !STONE_TOP_RE.test(txt) && (tpl.edge === 'live' || WOOD_TOP_RE.test(txt));
}
const sinkCutRate = ps => numOr(((ps || {}).topSq || {}).sink, 60);
const woodTopRate = ps => numOr(((ps || {}).topSq || {}).wood, 70);
// 0.64.240 (Ayden 2026-12-04: "i want to price out butcherblock and use sqft pricing", picked "Price = cost x markup"):
// butcher block comes from Floor & Decor (Manor House, 1-1/2", 25" deep). Each wood has its cost per sq ft (their 8 ft
// price over 16.67 sq ft, Salt Lake City store 2026-12-04) and the top's price is that cost times the butcher block markup
// (3x to start, 3.25x under $60/sq ft: Ayden 2026-12-04 "lets do a flat 3 but tops under $60 get 3.25"; earlier Ayden 2026-12-04 "we still need to cut and install it so it needs to be priced probably 3-3.25 times"). Both are on Edit prices › Countertops and molding. Endgrain, live edge and wood veneer tops, and butcher
// block of a wood not on the list, keep the flat wood top price. A top's own $/sq ft still wins.
const BB_WOODS = [['walnut', 'Walnut', 29.94], ['maple', 'Maple', 20.94], ['cherry', 'Cherry', 20.94], ['hickory', 'Hickory', 22.14], ['whiteoak', 'White oak', 22.14], ['redoak', 'Red oak', 15.54], ['acacia', 'Acacia', 16.74], ['beech', 'Beech', 11.94], ['hevea', 'Hevea (rubberwood)', 11.94]];
function bbWood(tpl) {
  if (!tpl || tpl.edge === 'live') return null;
  const m = typeof mat === 'function' && tpl.mat ? mat(tpl.mat) : null;
  return bbWoodName(`${tpl.name || ''} ${m ? m.name || '' : ''}`);
}
// The butcher block wood a name says (BB_WOODS key), or null: not butcher block, end grain or live edge. Also picks the
// butcher block picture a top shows (topLookOf, textures.js).
function bbWoodName(txt) {
  txt = String(txt || '').toLowerCase();
  if (!/butcher|\bblock\b/.test(txt) || /end ?grain|live edge/.test(txt)) return null;
  return /walnut/.test(txt) ? 'walnut' : /maple/.test(txt) ? 'maple' : /cherry/.test(txt) ? 'cherry' : /hickory/.test(txt) ? 'hickory'
    : /red oak/.test(txt) ? 'redoak' : /oak/.test(txt) ? 'whiteoak' : /acacia/.test(txt) ? 'acacia' : /beech/.test(txt) ? 'beech' : /hevea|rubber/.test(txt) ? 'hevea' : null;
}
const bbCost = (ps, k) => numOr((((ps || {}).topSq || {}).bb || {})[k], (BB_WOODS.find(w => w[0] === k) || [])[2] || 0);
const bbMarkup = ps => numOr(((ps || {}).topSq || {}).bbMk, 3);
// Ayden 2026-12-04 "maybe more for tops under 60", "under $60 sqft totals": a cheap wood whose price (cost x markup) comes
// out under $60 per sq ft takes the same cutting and install, so it gets the low price markup instead (3.25x to start).
// The $60 and the markup are both on Edit prices.
const bbLowAt = ps => numOr(((ps || {}).topSq || {}).bbLow, 60);
const bbLowMk = ps => numOr(((ps || {}).topSq || {}).bbLowMk, 3.25);
const bbMkOf = (ps, k) => bbCost(ps, k) * bbMarkup(ps) < bbLowAt(ps) ? bbLowMk(ps) : bbMarkup(ps);
const bbRate = (ps, k) => Math.round(bbCost(ps, k) * bbMkOf(ps, k) * 100) / 100;
// A wood top's $/sq ft before its own price: butcher block = its wood's cost x markup, else the flat wood top price.
// 0.64.342 (Ayden 2026-12-11, Argil island: reclaimed plank top + reclaimed beam legs; "each unit is 265.22" for a 3" x 5" x
// 11.5' board, "find a sqft cost from that info"): reclaimed wood is bought by the board, so it costs by the board foot
// (inches thick x sq ft): $265.22 / (3 x 5 x 138 / 144 = 14.375 bd ft) = $18.45 per board foot. A reclaimed top's price
// per sq ft = that x its thickness x the reclaimed markup (3x like butcher block: we still cut, flatten, finish and
// install it); a 3" top costs $55.35 and sells for $166.05 per sq ft. Reclaimed beam legs are priced the same way by their
// board feet (width x depth x height / 144). Both numbers are on Edit prices > Countertops and molding.
// 0.64.343 (Ayden 2026-12-11: "that doesnt give us our qouted price so its wrong", "i ordered 15 the 15th is an extra one",
// "i dont want to do 3x lets do like 2.5 for now"): by the sq ft only counted the wood left in the top, not the whole
// boards bought. A reclaimed top is now priced by the boards it takes: all the room's reclaimed top area (x layers when
// the top is thicker than a board) over one board's face (5" x 138"), rounded up to whole boards, plus the spare boards
// (1), at the board price (Edit prices > Reclaimed wood: Board price $265.22, Spare boards 1, markup 2.5). Argil island
// 69" x 134" = 14 boards + 1 spare = 15. The board foot cost (legs, the per sq ft guide) comes from the board price.
const RC_BOARD0 = 265.22;
const rcMat = m => !!m && (!!m.reclaimed || /reclaim|barn ?wood/i.test(m.name || ''));
const rcTop = tpl => !!tpl && (rcMat(typeof mat === 'function' && tpl.mat ? mat(tpl.mat) : null) || /reclaim|barn ?wood/i.test(tpl.name || ''));
// The board a reclaimed top is made of: its material's thickness x width x length (3 x 5 x 138 to start).
const rcBoardOf = tpl => { const m = typeof mat === 'function' && tpl && tpl.mat ? mat(tpl.mat) : null;
  return { T: +(m && m.thick) || 3, W: +(m && m.sheetW) || 5, L: +(m && m.sheetL) || 138 }; };
const rcBoard = ps => numOr(((ps || {}).topSq || {}).rcBoard, RC_BOARD0);
const rcSpare = ps => Math.max(0, Math.round(numOr(((ps || {}).topSq || {}).rcSpare, 1)));
const rcBf = ps => numOr(((ps || {}).topSq || {}).rcBf, rcBoard(ps) / (3 * 5 * 138 / 144));
const rcMk = ps => numOr(((ps || {}).topSq || {}).rcMk, 2.5);
// Whole boards for a room's reclaimed tops (runs of one material): area x layers / board face, rounded up, + spares.
function rcBoards(ps, runs) {
  const b = rcBoardOf(runs[0] && runs[0].tpl), face = b.W * b.L;
  const used = runs.reduce((a, t) => a + (t.area ?? t.len * t.depth) * Math.max(1, Math.ceil(rcTopThick(t.tpl) / b.T - 0.01)), 0);
  const n = Math.ceil(used / face - 0.001), spare = n ? rcSpare(ps) : 0;
  return { b, n, spare, boards: n + spare, sq: runs.reduce((a, t) => a + (t.area ?? t.len * t.depth), 0) / 144 };
}
// Legs: glued up from the same boards (Ayden 2026-12-11: "join two peices together to make the 6\" legs"), so their
// $ per board foot is the board price unless a leg cost is typed.
const rcBeamBf = ps => numOr(((ps || {}).topSq || {}).rcBeamBf, rcBf(ps));
const rcTopThick = tpl => { const m = typeof mat === 'function' && tpl && tpl.mat ? mat(tpl.mat) : null; return +(tpl && tpl.thick) || +(m && m.thick) || 3; };
const rcTopRate = (ps, tpl) => Math.round(rcBf(ps) * rcTopThick(tpl) * rcMk(ps) * 100) / 100;
const woodTopRateOf = (ps, tpl) => { if (rcTop(tpl)) return rcTopRate(ps, tpl); const k = bbWood(tpl); return k ? bbRate(ps, k) : woodTopRate(ps); };
const topRateOf = (ps, room, t) => numOr(t && t.rate, numOr(t && t.tpl && topMakerFor(t.tpl).rate, t && woodTop(t.tpl) ? woodTopRateOf(ps, t.tpl) : topSqFor(ps, room)));
/* 0.64.588 (Ayden 2026-12-19: "a different way to price countertops and keep it seperate from the rest of the bid for the most
   part, probably the same system we have on doors with who builds it our shop or others and what materials get counted"):
   who makes a top is a pick on its countertop style, from the job's countertop makers (S.topMakers: the shop, the countertop
   company, by others, any added), like the door makers (0.64.380). The maker says:
   - kind: 'shop' (we make it: its core layers go on the cut list and CNC, its material can be counted), 'buy' (a countertop
     company: nothing of it is cut or counted, priced by the sq ft), 'others' (the customer or GC: drawn, off the bid at $0).
   - rate: its own $ per sq ft (blank = the price sheet's: the job's or room's countertop price, or a wood top's own price).
   - count (shop): which material is charged: '' = none, the price per sq ft covers it; 'whole' = every whole sheet or blank
     it takes (the smallest listed size that fits, Libraries › Materials › Sizes available); 'used' = only the sq ft in the
     top. With either, the top is that material at cost (with its waste) plus labor per sq ft (lab, $35 to start).
   - apart: 'apart' = the bid's own Countertops section, no charges or markup (0.64.135); 'with' = with the cabinets, so fuel,
     marketing, commission and markup go on it (0.64.183). Blank = as before: wood tops with the cabinets, the rest apart.
   A style with no pick keeps what it did: wood tops and tops with core layers are the shop's, the rest the countertop company's. */
const TOP_MAKERS0 = [{ id: 'shop', name: 'Shop (we make it)', kind: 'shop' }, { id: 'fab', name: 'Countertop company', kind: 'buy' }, { id: 'others', name: 'By others (not on the bid)', kind: 'others' }];
const topMakers = () => Array.isArray(S.topMakers) && S.topMakers.length ? S.topMakers : TOP_MAKERS0;
const topMaker = id => topMakers().find(m => m.id === id) || null;
const topMakerDefault = tpl => woodTop(tpl) || (typeof shopTop === 'function' && shopTop(tpl)) ? 'shop' : 'fab';
const topMakerFor = tpl => (tpl && topMaker(tpl.maker)) || topMaker(topMakerDefault(tpl)) || topMakers()[0];
// The shop makes it: its core layers are cut parts (madeprod.js topCoreParts) and its material can be counted.
const topShopMade = tpl => !!tpl && topMakerFor(tpl).kind === 'shop';
const topByOthers = tpl => !!tpl && topMakerFor(tpl).kind === 'others';
// Priced with the cabinets (charges and markup on it) or apart in the Countertops section.
function topWithCabs(tpl) {
  const mk = topMakerFor(tpl);
  if (mk.apart === 'with') return true; if (mk.apart === 'apart') return false;
  return woodTop(tpl);
}
const topLabRate = mk => numOr(mk && mk.lab, 35);
// 0.64.597 (Ayden 2026-12-19: "quarts should have a 15% markup", "but thats since another shop did it, and we never do any rock
// countertops so that will always be the case"): a top we buy from a countertop company is its $ per sq ft (the price sheet's,
// the maker's or the run's own) plus the maker's markup, 15% when blank. Shop tops get the bid's own charges instead.
const TOP_BUY_MARK = 15;
// 0.64.608 (Ayden 2026-12-19: "dont change argyle", "i locked her price"): 0.64.605 made a blank Markup 0 on jobs saved
// before 0.64.597, which took Argil off its locked price. Every job gets the 15% again; a job whose rate already had it
// (Refuge) types 0 on its maker, which wins. A price lock keeps the price sheet, not this rule, so it can't hold it.
const topMarkDef = () => TOP_BUY_MARK;
const topMarkPct = mk => !mk || mk.kind !== 'buy' ? 0 : numOr(mk.mark, topMarkDef());
const topMatCount = tpl => { const mk = topMakerFor(tpl); return mk.kind === 'shop' && (mk.count === 'whole' || mk.count === 'used') ? mk.count : ''; };
// The material a room's runs of one top style take: { m, n: pieces, sq: sq ft, cost, txt }. Layers = the run's thickness
// over the material's (a top built up from thinner blanks). Whole: each run in equal pieces no longer than the longest size
// the material comes in, as many full-width rows as its depth holds; what is left of the depth is a strip, and strips
// (every run's, every layer's) are cut side by side from as few blanks as they fit. Each piece on the smallest listed size
// that fits it (sheetFor). Used: only the sq ft in the tops, at the material's $ per sq in with its waste.
function topMatTake(ps, runs, how) {
  const t0 = runs[0], m = typeof mat === 'function' && t0 && t0.tpl ? mat(t0.tpl.mat) : null; if (!m) return null;
  const lay = t => Math.max(1, Math.ceil((+t.thick || +t.tpl.thick || +m.thick || 1) / (+m.thick || +t.tpl.thick || 1) - 0.01));
  const area = runs.reduce((a, t) => a + (t.area ?? t.len * t.depth) * lay(t), 0);
  if (how === 'used') { const c = area * matSqIn(m, ps); return { m, n: 0, sq: area / 144, cost: c, txt: `${ftLen(area / 144)} sq ft ${m.name}` }; }
  const sizes = typeof matSheets === 'function' ? matSheets(m) : [], maxL = Math.max(+m.sheetL || 97, ...sizes.map(s => +s.l || 0)), maxW = Math.max(+m.sheetW || 49, ...sizes.map(s => +s.w || 0));
  const pcs = [], strips = [];
  runs.forEach(t => { const len = +t.len || 0, dep = +t.depth || 0, L = lay(t), nL = Math.max(1, Math.ceil(len / maxL - 1e-6)), pL = len / nL, rows = Math.floor(dep / maxW + 1e-6), rest = dep - rows * maxW;
    for (let k = 0; k < nL * L; k++) { for (let q = 0; q < rows; q++) pcs.push([pL, maxW]); if (rest > 0.01) strips.push([pL, rest]); } });
  if (strips.length) { const w = Math.max(...strips.map(x => x[1])), l = Math.max(...strips.map(x => x[0])), per = Math.max(1, Math.floor(maxW / w + 1e-6));
    for (let k = 0; k < Math.ceil(strips.length / per); k++) pcs.push([l, Math.min(maxW, w * Math.min(per, strips.length))]); }
  const by = new Map(); pcs.forEach(([L, W]) => { const s = typeof sheetFor === 'function' ? sheetFor(m, L, W) : null, k = s ? `${fmtLen(s.w, 1)} × ${fmtLen(s.l, 1)}` : 'sheet', one = s ? sheetCost(m, s, matCost(m)) : matCost(m), x = by.get(k) || { n: 0, one }; x.n++; by.set(k, x); });
  const n = pcs.length, cost = [...by.values()].reduce((a, x) => a + x.n * x.one, 0);
  return { m, n, sq: area / 144, cost, txt: `${[...by].map(([k, x]) => `${x.n} × ${k} at ${money(x.one)}`).join(' + ')} ${m.name}` };
}
// Quote's installer pick, down the right with the quote buttons.
// 0.64.473 (Ayden 2026-12-16: "easier to remove install from the job"): installation for the whole job in one place: who
// installs it, what it comes to, and one button that takes it off the job (every room) or puts back what it was.
const instTotal = q => [...q.rooms.flatMap(R => [...R.lines, ...(R.tops || [])]), ...q.jobLines].filter(l => l.inst).reduce((a, l) => a + l.amount, 0);
function instControl(ps, q) {
  const on = anyInstaller(ps), own = S.rooms.filter(r => r.installer).length, t = instTotal(q);
  const say = on ? `${money(t)}${own ? ` <span class="muted">(${own} room${own === 1 ? '' : 's'} with their own installer)</span>` : ''}` : 'Not included';
  return `<div class="prx-instc${on ? '' : ' off'}">${installerPick(ps)}<span class="prx-instamt" title="Installation on this job, before the charges and markup">${say}</span>
    <button class="btn sm${on ? '' : ' primary'}" data-act="${on ? 'quote-inst-off' : 'quote-inst-on'}" title="${on ? 'Take installation off every room of this job (the customer installs, or it is a pickup)' : 'Put back the installers this job had'}">${icon(on ? 'close' : 'plus')}${on ? 'Remove' : 'Add'}</button></div>`;
}
// Off: the job and every room set to No installer, what they were kept on the job (S.job.instWas) to put back with On.
function setJobInstall(on) {
  mutate(() => {
    const j = S.job;
    if (!on) { j.instWas = { installer: j.installer || '', noInstall: !!j.noInstall, rooms: Object.fromEntries(S.rooms.filter(r => r.installer).map(r => [r.id, r.installer])) }; delete j.noInstall; j.installer = 'none'; S.rooms.forEach(r => { delete r.installer; }); return; }
    const w = j.instWas || {}; delete j.noInstall; delete j.instWas;
    if (w.installer && w.installer !== 'none' && INSTALLERS.some(i => i.id === w.installer)) j.installer = w.installer;
    else if (w.installer === '' && !w.noInstall) delete j.installer; else j.installer = (defInstaller() || {}).id || '';
    S.rooms.forEach(r => { const v = (w.rooms || {})[r.id]; if (v && v !== 'none') r.installer = v; });
  });
  flash(on ? 'Installation is back on this job' : 'Installation taken off this job');
}
function installerPick(ps) {
  const cur = jobInstaller(ps), opt = (v, l) => `<option value="${esc(v)}"${(cur ? cur.id : 'none') === v ? ' selected' : ''}>${esc(l)}</option>`;
  return `<label class="prx-inst"><span>Installer</span><select data-act-change="quote-inst" aria-label="Installer for this job">${INSTALLERS.map(i => opt(i.id, i.name)).join('')}${opt('none', 'No installer')}<optgroup label="──────────"><option value="__add">+ Add installer…</option><option value="__import">Import pricing guide…</option></optgroup></select></label>`;
}
// Scrolls to an installer's row on Edit prices and puts the cursor in its name.
function instFocus(id) { setTimeout(() => { const n = document.querySelector(`[data-obj="inst:${id}"][data-field="name"]`); if (n) { n.scrollIntoView({ block: 'center' }); n.focus(); n.select(); } }, 60); }
// Edit prices › Installers: every installer with their price per foot. Shared by all price sheets.
function installersCard(ps) {
  const cur = jobInstaller(ps), one = INSTALLERS.length < 2;
  const rows = INSTALLERS.map(i => { const R = 'inst:' + i.id, P = 'instp:' + i.id + ':rates';
    const open = ui.instOpen === i.id, nl = (i.items || []).length;
    const list = !open ? '' : `<tr class="inst-list"><td colspan="8"><div class="inst-lb">
      <table class="t"><thead><tr><th>Charge for</th><th>Name on the quote</th><th class="r">Price</th><th></th></tr></thead><tbody>${(i.items || []).map((it, j) => { const L = `instp:${i.id}:items.${j}`;
        return `<tr><td>${ctl(L, 'per', it.per, 'select', { label: 'Charge for', options: INST_COUNTS.map(([v, l, u]) => ({ v, l: `${l}, ${u}` })) })}</td><td>${ctl(L, 'name', it.name || '', 'text', { label: 'Name on the quote' })}</td><td style="width:96px">${ctl(L, 'amount', it.amount ?? 0, 'num', { label: 'Price' })}</td><td><button class="btn sm" data-act="ps-inst-idel" data-id="${esc(i.id)}:${j}" aria-label="Remove">×</button></td></tr>`; }).join('') || '<tr><td colspan="4" class="muted">No price list. Per-foot prices only.</td></tr>'}</tbody></table>
      ${(i.items || []).some(it => INST_EST[it.per]) ? `<div class="note">Estimates, counted from the drawing: ${(i.items || []).filter(it => INST_EST[it.per]).map(it => `<b>${esc(instCount(it.per)[1].replace(' (estimate)', ''))}</b>: ${INST_EST[it.per]}`).join(' ')}</div>` : ''}
      <div class="row-actions"><button class="btn sm" data-act="ps-inst-iadd" data-id="${esc(i.id)}">${icon('plus')}Add a price</button><label class="f inst-min"><span>Minimum per job ($)</span>${ctl(R, 'min', i.min ?? 0, 'num', { label: 'Minimum per job' })}</label></div>
      <label class="f wide"><span>Notes (charges the program can't count)</span><textarea rows="5" data-obj="${esc(R)}" data-field="notes" data-type="text" aria-label="${esc(i.name)} notes">${esc(i.notes || '')}</textarea></label></div></td></tr>`;
    return `<tr><td>${ctl(R, 'name', i.name, 'text', { label: 'Installer name' })}</td>${INST_FT.map(([k, l]) => `<td style="width:84px">${ctl(P, k, (i.rates || {})[k] ?? 0, 'num', { label: `${i.name} ${l} $/ft` })}</td>`).join('')}
      <td style="width:84px">${ctl(R, 'pct', i.pct ?? '', 'num', { label: `${i.name} percent of the job`, blank: true, ph: '' })}</td>
      <td><button class="btn sm" data-act="ps-inst-open" data-id="${esc(i.id)}" aria-expanded="${open}">${icon('chevr', open ? 'rot90' : '')}${nl ? `Price list (${nl})` : 'Price list'}</button></td>
      <td>${i === defInstaller() ? '<span class="chip">Default</span>' : `<button class="btn sm" data-act="ps-inst-def" data-id="${esc(i.id)}">Make default</button>`}</td>
      <td>${one ? '' : `<button class="btn sm${ui.instConfirm === i.id ? ' danger' : ''}" data-act="ps-inst-del" data-id="${esc(i.id)}" aria-label="Delete ${esc(i.name)}">${ui.instConfirm === i.id ? 'Click again' : '×'}</button>`}</td></tr>${list}`; }).join('');
  return `<div class="psec box prx-sec wide" id="ps-install">${secHead('home', 'Installers', 'blue')}<div class="prx-h"><span class="note">Each installer's price per foot of cabinet width, and a price list for what the job has (boxes, doors, panels…). Shared by every price sheet. ${esc(S.job.name)} uses ${cur ? esc(cur.name) : 'no installer'}; pick on its Quote.</span><button class="btn sm" data-act="ps-inst-add">${icon('plus')}Add installer</button><button class="btn sm" data-act="ai-open" data-id="inst" title="Claude reads an installer's pricing guide (picture, PDF, link or text) and adds them">${icon('upload')}Import pricing guide</button></div>
    <div class="tscroll"><table class="t"><thead><tr><th>Installer</th>${INST_FT.map(([k]) => `<th class="r">${k} $/ft</th>`).join('')}<th class="r" title="Installation as a percent of each room's price, instead of per foot and the price list">% of job</th><th></th><th></th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="note">A job that never picked an installer uses the default. Fill in % of job to charge installation as that percent of each room's price instead of per foot and the price list (the minimum still applies). Each room can have its own installer, picked in its header on the Quote.</div></div>`;
}
function toggleBtn(act, on, label, id) { return `<button class="btn toggle${on ? ' on' : ''}" data-act="${act}"${id ? ` data-id="${id}"` : ''} aria-pressed="${!!on}">${icon(on ? 'check' : 'plus')}${label}</button>`; }
function priceQuote(ps, q = priceJob(ps)) {
  const pickId = ui.prxPick;
  // Paint is inside each cabinet's price, so every room's total is what to quote for that room.
  const paintNote = R => R.sq.total ? `<span class="note">Includes ${sqft(R.sq.total)} sq ft paint${+paintOf(ps).rate ? `, ${money(R.cabs.reduce((a, k) => a + k.paint, 0))}` : ''}</span>` : '';
  // A room can fold to one line (name and total) so every room's price shows at a glance. Folding only hides the table.
  // 0.64.116: the cabinet columns add up to the cabinet's total (paint and custom prices have their own), each named like a
  // group of the Job summary, and a column that is $0 on every cabinet in the job is left out.
  const allK = [...q.rooms, ...q.adds].flatMap(R => R.cabs), X = (k, f) => +(k.xb || {})[f] || 0;
  const COLS = [['Cabinet', k => k.box], ['Doors, fronts', k => k.doors], ['Drawers', k => X(k, 'boxes') + X(k, 'drawers')], ['Shelves, inserts', k => X(k, 'shelves') + X(k, 'inserts')], ['Extra work', k => X(k, 'work')],
    ['Panels, fillers', k => k.ends], ['Hardware', k => k.hardware + X(k, 'pulls')], ['Materials', k => k.materials], ['Paint', k => k.paint + (k.banding || 0)], ['Custom', k => (k.custom || 0) + (k.upcharge || 0)]]
    .filter(([, f]) => allK.some(k => Math.abs(f(k)) >= 0.005));
  // 0.64.399 (Ayden 2026-12-14: "i really dislike how it doesnt all fit"): each room's table leaves out the columns that are
  // "–" on every cabinet of that room, headers are short (full name on hover), and amounts are written one way, plain
  // numbers like the boxes ("−4.04", no $), so the whole row fits beside the Total, which stays pinned on the right.
  const COL_SHORT = { 'Doors, fronts': 'Doors', 'Shelves, inserts': 'Shelves', 'Panels, fillers': 'Panels' };
  const colsOf = ks => COLS.filter(([, f]) => ks.some(k => Math.abs(f(k)) >= 0.005));
  const amt = v => { const r = Math.round(v * 100) / 100; return (r < 0 ? '−' : '') + NF2.format(Math.abs(r)); };
  // 0.64.326 (Ayden 2026-12-10: "every section total per cabinet ... it just override that number for that job and that
  // cabinet only"): each amount column is a box on the cabinet's row, the same c.pxSet amounts as Cabinet editor › Price ›
  // Change any amount. Blank = worked out. Own-priced pieces and repeated rooms show plain numbers.
  const COL_PX = { 'Cabinet': 'box', 'Doors, fronts': 'doors', 'Drawers': 'drawers', 'Shelves, inserts': 'shelves', 'Extra work': 'work', 'Panels, fillers': 'ends', 'Hardware': 'hardware', 'Materials': 'materials', 'Paint': 'paint' };
  const colCell = (k, h, v) => { const id = COL_PX[h], set = k.c.pxSet || {};
    if (!id || k.own || k.panelPiece || k.n > 1) return `<td class="n${Math.abs(v) < 0.005 ? ' z' : ''}"${h === 'Paint' && k.sq.total ? ` title="${sqft(k.sq.total)} sq ft"` : ''}>${Math.abs(v) < 0.005 ? '–' : amt(v)}</td>`;
    const typed = priceTyped(set[id]);
    return `<td class="n prx-in${typed ? ' typed' : ''}"${typed && k.calc ? ` title="Typed for this cabinet. Worked out it is ${money(k.calc[id])}. Clear the box to go back."` : ''}>${ctl('cabxpx:' + k.c.id, id, typed ? set[id] : '', 'num', { blank: true, ph: Math.abs(v) < 0.005 ? '–' : amt(v).replace(/,/g, ''), label: `${k.label} ${h}` })}</td>`; };
  const cabRow = (k, COLS) => `<tr class="prx-pickr${pickId === k.c.id ? ' on' : ''}" data-act="prx-pick" data-id="${esc(k.c.id)}" title="Click to see and change this cabinet's price"><td class="prx-cn" title="${esc(k.c.name)}"><span class="chip cab">${k.label}</span> <span>${esc(k.c.name)}</span>${k.typed ? ` <span class="prx-pct" title="Amounts typed in for this cabinet (cabinet editor › Price): ${esc(k.typed.map(id => (PX_SET.find(x => x[0] === id) || [])[1]).join(', '))}. Worked out it would be ${money(PX_SET.reduce((a, [id]) => a + k.calc[id], 0))} before its own extras.">typed</span>` : ''}${k.n > 1 ? ` <span class="prx-pct" title="${k.n} rooms the same, ${money(k.total / k.n)} each">× ${k.n}</span>` : ''}</td><td class="n prx-sz">${[k.c.w, k.c.h, k.c.d].map(v => String(fmtLen(v)).replace(/ /g, '\u00a0')).join(' × ')}</td>${COLS.map(([h, f]) => colPlain(k, h, f(k))).join('')}<td class="n prx-tc"><b>${amt(k.total)}</b>${k.totalTyped ? `<div class="prx-pct" title="Typed price. Worked out it is ${money(k.calcTotal)}.">typed, was ${money(k.calcTotal)}</div>` : ''}</td></tr>`;
  // 0.64.545: the table shows plain amounts (a typed one is marked); the boxes to change them are in the picked line panel.
  const colPlain = (k, h, v) => { const id = COL_PX[h], typed = id && priceTyped((k.c.pxSet || {})[id]); return `<td class="n${Math.abs(v) < 0.005 ? ' z' : ''}${typed ? ' typed' : ''}"${typed ? ' title="Typed for this cabinet"' : h === 'Paint' && k.sq.total ? ` title="${sqft(k.sq.total)} sq ft"` : ''}>${Math.abs(v) < 0.005 ? '–' : amt(v)}</td>`; };
  // The picked line: each amount with its box (the same c.pxSet amounts as Cabinet editor › Price › Change any amount),
  // the whole price box (c.pxTotal), and a button to find it on the drawing.
  const pickPanel = (k, COLS, R) => { if (!k) return `<aside class="prx-pick empty"><div class="muted">${icon('hint')}Click a cabinet line to see what its price is made of and change it.</div></aside>`;
    const fixed = k.own || k.panelPiece || k.n > 1, rows = COLS.map(([h, f]) => { const v = f(k), id = COL_PX[h];
      return `<div class="prx-pk-row"><span>${esc(h)}</span>${!id || fixed ? `<b>${Math.abs(v) < 0.005 ? '–' : amt(v)}</b>` : colCell(k, h, v).replace(/^<td class="([^"]*)"([^>]*)>/, '<span class="$1"$2>').replace(/<\/td>$/, '</span>')}</div>`; }).join('');
    return `<aside class="prx-pick"><button class="btn sm prx-pkx" data-act="prx-pick" data-id="${esc(k.c.id)}" aria-label="Close" title="Close">×</button><div class="muted">${esc(R.name)} · picked line</div><h3><span class="chip cab">${k.label}</span> ${esc(k.c.name)}</h3><div class="muted">${[k.c.w, k.c.h, k.c.d].map(v => fmtLen(v)).join(' × ')}</div>
      <div class="prx-pk">${rows}<div class="prx-pk-row t"><span>Price</span><b>${money(k.total)}</b></div></div>
      ${k.n > 1 ? `<div class="note">${k.n} rooms the same, ${money(k.total / k.n)} each.</div>` : `<label class="f"><span>Type a whole price for this cabinet</span>${ctl('cabx:' + k.c.id, 'pxTotal', priceTyped(k.c.pxTotal) ? k.c.pxTotal : '', 'num', { blank: true, ph: (Math.round(k.total * 100) / 100).toFixed(2).replace('-', '−'), label: `${k.label} price` })}</label>${k.totalTyped ? `<div class="note">Typed. Worked out it is ${money(k.calcTotal)}. Clear the box to go back.</div>` : ''}${fixed ? '' : '<div class="note">Or change one amount above. Blank = worked out.</div>'}`}
      <button class="btn sm" data-act="help-show" data-id="cab:${esc(R.r.id)}:${esc(k.c.id)}">${icon('eye')}Show it on the drawing</button></aside>`; };
  const subRow = (ks, COLS) => `<tr class="sub"><td colspan="2">Cabinets (${ks.length}${ks[0] && ks[0].n > 1 ? ` × ${ks[0].n}` : ''})</td>${COLS.map(([, f]) => `<td class="n">${money(ks.reduce((a, k) => a + f(k), 0))}</td>`).join('')}<td class="n">${money(sumK(ks, 'total'))}</td></tr>`;
  const ai = prxApart() ? null : roomsAllIn(q);
  // 0.64.345 (Ayden 2026-12-11: "share of charges and markup ... still shows it being 2000 when i removed the markup"): what the
  // share is made of, job-wide, before it is spread over the rooms by their price: the job's own lines, the percent charges
  // and the markup.
  const jlT = q.jobLines.filter(l => l.xi == null), pcT = q.jobLines.filter(l => l.xi != null), sm = ls => ls.reduce((a, l) => a + l.amount, 0);
  const shareWhy = `<div class="prx-pct">Whole job ${money(sm(jlT) + sm(pcT) + q.markup)}, spread over the rooms by price: ${[jlT.length ? `job lines ${money(sm(jlT))} (${jlT.length}, Job lines below)` : '', ...pcT.map(l => `${l.name} ${money(l.amount)}`), `markup ${money(q.markup)}`].filter(Boolean).join(', ')}</div>`;
  // 0.64.156: an addition is shown like a room (violet, its own price with the charges in), after the bid's rooms.
  const room = (R, i) => { const COLS = prxParts() ? colsOf(R.cabs) : [], nC = COLS.length + 3, fk = addFoldId(R), shut = !R.add && roomShut({ id: fk }) && false, A = R.add ? (prxApart() ? null : R) : ai && ai[i], price = A ? A.price : R.total; return `<div class="psec box prx-room${R.add ? ' prx-add' : ''}${shut ? ' shut' : ''}" id="prx-${R.add ? 'add' : 'room'}-${i}"><div class="sechead ${R.add ? 'violet' : 'teal'} prx-rname"><span>${esc(R.name)}</span><span class="prx-n">${R.cabs.length} ${R.cabs.length === 1 ? 'cabinet' : 'cabinets'}</span></div><div class="prx-roomh">${R.n > 1 ? `<span class="prx-pct prx-roomn" title="Drawn once, priced ${R.n} times. Change how many on the room's card (Job tab) or the Room details panel.">${R.n} the same, ${money(price / R.n)} each</span>` : ''}${R.add ? `<span class="chip add" title="${R.whole ? 'This room is marked Addition (Job tab or Room details)' : 'Cabinets and products marked Addition in this room (right-click or the cabinet editor › Price)'}">Addition</span>` : ''}${INSTALLERS.length && (!R.add || R.whole) ? `<span class="prx-pct prx-roominst">Installer ${ctl('room:' + R.r.id, 'installer', R.r.installer || '', 'select', { label: R.r.name + ' installer', options: [{ v: '', l: `Same as the job${jobInstaller(ps) ? ` (${jobInstaller(ps).name})` : ' (none)'}` }, ...INSTALLERS.map(i => ({ v: i.id, l: i.name })), { v: 'none', l: 'No installer' }] })}</span>` : ''}<button class="btn sm prx-partsb${prxParts() ? ' on' : ''}" data-act="prx-parts" title="${prxParts() ? 'Show each cabinet\'s price only' : 'Show what each cabinet\'s price is made of (box, doors, drawers, hardware, paint...)'}">${icon(prxParts() ? 'check' : 'list')}Price parts</button><b class="money" title="${esc([A ? `${money(R.total)} before the charges, plus ${money(A.share)}` : '', R.sq.total ? `Includes ${sqft(R.sq.total)} sq ft paint` : ''].filter(Boolean).join('. '))}">${money(price)}</b></div>${shut ? '</div>' : `<div class="tscroll"><table class="t quote prx-qt">
    <thead><tr><th>Cabinet</th><th class="r prx-sz">Size</th>${COLS.map(([h]) => `<th class="r"${COL_SHORT[h] ? ` title="${h}"` : ''}>${h === 'Cabinet' ? `<span title="The cabinet box">Box</span>` : COL_SHORT[h] || h}</th>`).join('')}<th class="r prx-tc">Total</th></tr></thead>
    <tbody>${(() => { const cs = R.cabs.filter(k => !k.spec), sk = R.cabs.filter(k => k.spec), sl = R.lines.filter(l => l.spec), nSp = sk.reduce((a, k) => a + 1, 0) + sl.length;
      // 0.64.473: the room's Specialty pieces under their own heading and subtotal, apart from its cabinets.
      return (prxGroups(cs).map(([g, ks]) => `${g ? `<tr class="prx-grp"><td colspan="${nC}">${g}</td></tr>` : ''}${ks.map(k => cabRow(k, COLS)).join('')}`).join('') || (nSp || R.lines.some(l => l.own) ? '' : `<tr><td colspan="${nC}" class="muted">No cabinets yet</td></tr>`)) + (cs.length ? subRow(cs, COLS) : '')
        + (nSp ? `<tr class="prx-grp prx-spech" title="Priced on its own, not in the cabinets' price per foot"><td colspan="${nC}">Specialty</td></tr>${sk.map(k => cabRow(k, COLS)).join('')}${sl.map(l => `<tr class="extra prx-spl"><td colspan="${nC - 1}">${prxLineName(l.name)}</td>${lineCell(l)}</tr>`).join('')}<tr class="sub prx-spsub"><td colspan="${nC - 1}">Specialty (${nSp})</td><td class="n">${money(sumK(sk, 'total') + sl.reduce((a, l) => a + l.amount, 0))}</td></tr>` : ''); })()}
    ${R.lines.some(l => !l.spec) ? `<tr class="prx-grp"><td colspan="${nC}">Other lines</td></tr>` : ''}${R.lines.filter(l => !l.spec).map(l => `<tr class="extra${l.inst ? ' prx-instl' : ''}"><td colspan="${nC - 1}">${prxLineName(l.name)}</td>${lineCell(l)}</tr>`).join('')}${A && Math.abs(A.share) >= 0.005 ? `<tr class="rsub"><td colspan="${nC - 1}">Before charges</td><td class="n">${money(R.total)}</td></tr><tr class="extra prx-share"><td colspan="${nC - 1}"${R.add ? '' : ` title="${esc(shareWhy.replace(/<[^>]*>/g, ''))}"`}>Share of charges and markup${R.add ? '' : ` ${icon('hint')}`}</td><td class="n">${money(A.share)}</td></tr><tr class="rtot"><td colspan="${nC - 1}">${esc(R.name)} price</td><td class="n">${money(price)}</td></tr>` : R.lines.length ? `<tr class="rtot"><td colspan="${nC - 1}">${esc(R.name)} total</td><td class="n">${money(R.total)}</td></tr>` : ''}${R.add && R.tops && R.tops.length ? R.tops.map(l => `<tr class="extra"><td colspan="${nC - 1}">${esc(l.name)} (own price, no charges)</td><td class="n">${money(l.amount)}</td></tr>`).join('') + `<tr class="rtot"><td colspan="${nC - 1}">${esc(R.name)} with countertops</td><td class="n">${money(price + R.topsTotal)}</td></tr>` : ''}</tbody></table></div></div>`}`; };
  const all = [...q.rooms, ...q.adds], pickK = all.flatMap(R => R.cabs.map(k => [k, R])).find(([k]) => k.c.id === pickId);
  // 0.64.660 (Ayden 2026-12-22: "this is horrible"; what makes it hard to read: the cluttered look and too many numbers):
  // the page is one plain list. The job total on top, then one line per room with its price, then one line each for the
  // rest (what the money is for, job lines, countertops, hardware and paint, options, the Quote check). A line opens in
  // place to show what is in it; nothing else shows until it is opened. Open lines are kept while the job is open.
  const open = prxAccOpen();
  const row = (key, name, val, body, sub = '', cls = '') => { const on = !!open[key];
    return `<div class="prx-acc${on ? ' open' : ''}${cls ? ' ' + cls : ''}" id="prx-acc-${esc(key)}"><button type="button" class="prx-acch" data-act="prx-acc" data-id="${esc(key)}" aria-expanded="${on}">${icon(on ? 'chevd' : 'chevr')}<span class="prx-accn">${name}</span>${sub ? `<small>${sub}</small>` : ''}<b>${val}</b></button>${on ? `<div class="prx-accb">${body()}</div>` : ''}</div>`; };
  const pickFor = R => { const k = pickK && pickK[1] === R ? pickK[0] : null; return k ? pickPanel(k, colsOf(R.cabs), R) : ''; };
  const roomBody = (R, i) => { const html = room(R, i), pk = pickFor(R); return pk ? `<div class="prx-split"><div class="prx-splitm">${html}</div>${pk}</div>` : html; };
  const jlSum = jlT.reduce((x, l) => x + l.amount, 0);
  const nHw = NF0.format(q.rooms.reduce((x, R) => x + Object.values(R.hw || {}).reduce((y, v) => y + v, 0), 0));
  const qc = typeof quoteCheckCount === 'function' ? quoteCheckCount(ps) : 0;
  // 0.64.660 (Ayden 2026-12-22: "rooms that have quantity should be combined into one price total and price per room"):
  // rooms that are the same (same name apart from their number/level, same cabinets, same price to the cent) are one line:
  // how many, the price each and the total. A room priced N times (How many) shows the same way.
  const rp = i => ai ? ai[i].price : q.rooms[i].total, stem = n => String(n).replace(/\s*#\s*\d+\b/g, '').replace(/\s*-?\s*Level\s+\d+\b/gi, '').replace(/\s{2,}/g, ' ').trim();
  const grps = []; q.rooms.forEach((R, i) => { const key = `${stem(R.name)}|${R.cabs.length}|${Math.round(rp(i) * 100)}|${R.n || 1}`, g = grps.find(x => x.key === key);
    if (g) g.ix.push(i); else grps.push({ key, ix: [i] }); });
  const grpRow = g => { const i = g.ix[0], R = q.rooms[i], cnt = g.ix.length * (R.n || 1), each = rp(i) / (R.n || 1), tot = g.ix.reduce((x, j) => x + rp(j), 0);
    if (cnt === 1) return row('room-' + i, esc(R.name), money(rp(i)), () => roomBody(R, i), `${R.cabs.length} cabinet${R.cabs.length === 1 ? '' : 's'}`);
    const names = g.ix.map(j => q.rooms[j].name);
    return row('room-' + i, `${esc(g.ix.length > 1 ? stem(R.name) : R.name)} <span class="prx-qty">× ${cnt}</span>`, money(tot), () => `<div class="note prx-same" title="${esc(names.join(', '))}">${g.ix.length > 1 ? `The same in ${g.ix.length} rooms: ${esc(names.slice(0, 4).join(', '))}${names.length > 4 ? `, and ${names.length - 4} more` : ''}.` : `Priced ${cnt} times.`} One of them:</div>${roomBody(R, i)}`, `${money(each)} each · ${R.cabs.length} cabinets`); };
  const rooms = q.rooms.length ? `<div class="prx-list"><div class="prx-listh"><span>Rooms (${q.rooms.length})</span>${q.rooms.length > 1 ? `<button class="linkbtn" data-act="prx-copy-rooms" title="Every room and its price, one per line, to paste into QuickBooks or a spreadsheet">${icon('copy')}Copy room prices</button>` : ''}</div>${grps.map(grpRow).join('')}
    ${q.adds.map((R, i) => row('add-' + i, esc(R.name), money(prxApart() ? R.total : R.price), () => roomBody(R, i), 'Addition, not in the total', 'prx-acc-add')).join('')}</div>` : '';
  const more = `<div class="prx-list"><div class="prx-listh"><span>The whole job</span><span></span></div>
    ${row('sum', 'What the money is for', '', () => `<div class="prx-fts prx-ftrow">${prxTiles(q)}</div>${summaryCard(ps, q)}`, 'boxes, doors, hardware, panels, specialty...')}
    ${(() => { // 0.64.660 (Ayden: "and what about specialty items"): every specialty piece of the job in one place, by room.
      const it = q.rooms.flatMap(R => [...R.cabs.filter(k => k.spec).map(k => ({ R, k })), ...R.lines.filter(l => l.spec).map(l => ({ R, l }))]); if (!it.length) return '';
      const tot = it.reduce((x, o) => x + (o.k ? o.k.total : o.l.amount), 0);
      return row('spec', 'Specialty', money(tot), () => `<table class="t quote prx-qt prx-spect"><thead><tr><th>Room</th><th>Piece</th><th class="r prx-tc">Price</th></tr></thead><tbody>${it.map(o => `<tr${o.k ? ` class="prx-pickr" data-act="prx-pick" data-id="${esc(o.k.c.id)}"` : ''}><td class="muted">${esc(o.R.name)}</td><td>${o.k ? `${esc(o.k.label)} ${esc(o.k.c.name)}` : prxLineName(o.l.name)}</td>${o.k ? `<td class="n prx-tc">${amt(o.k.total)}</td>` : lineCell(o.l)}</tr>`).join('')}</tbody></table><div class="note">Hoods, shelves, mantels and other pieces priced on their own. Rates are in Edit prices › Specialty; a piece's own price can be typed on its line in the room.</div>`, `${it.length} piece${it.length === 1 ? '' : 's'}: hoods, shelves, mantels...`); })()}
    ${jlT.length || (typeof bidQuoteCard === 'function' && bidQuoteCard()) ? row('lines', 'Job lines', jlSum ? money(jlSum) : '', () => `${typeof jobLinesCard === 'function' ? jobLinesCard() : ''}${typeof bidQuoteCard === 'function' ? bidQuoteCard() : ''}`, `${jlT.length} line${jlT.length === 1 ? '' : 's'} for the whole job`) : ''}
    ${topRooms(q).length || q.rooms.some(R => R.topsAny) ? row('tops', 'Countertops', money(q.topsTotal), () => topsCard(ps, q), 'priced apart, no charges') : ''}
    ${row('hw', 'Hardware and paint', '', () => `${hardwareCard(ps, q)}${paintCard(ps, q)}`, `${nHw} pieces of hardware · ${sqft(q.sq.total)} sq ft paint`)}
    ${typeof whatIfCard === 'function' ? row('whatif', 'Options (what if)', '', () => `${typeof gplCard === 'function' && gplNames().length ? gplCard() : ''}${whatIfCard(ps, q)}`, 'price a change without making it') : ''}
    ${typeof quoteCheckCard === 'function' ? row('check', 'Quote check', qc ? `${qc} thing${qc === 1 ? '' : 's'} to look at` : 'Nothing found', () => quoteCheckCard(ps), '', qc ? 'prx-acc-warn' : '') : ''}
    ${typeof bidResultCard === 'function' ? row('bid', 'Bid result', '', () => bidResultCard(ps, q), 'won or lost') : ''}</div>`;
  return `${typeof quoteImpCard === 'function' ? quoteImpCard() : ''}<div class="prx-clean">${rooms}${more}</div>`;
}
// 0.64.660: which lines of Pricing › Quote are open, per job, while the app is open.
function prxAccOpen() { const k = PRX_SEC_KEY(); ui.prxAcc = ui.prxAcc || {}; return ui.prxAcc[k] = ui.prxAcc[k] || {}; }
// 0.64.345: a Quote line's price cell: a box for this job's own price (blank = worked out), or the plain amount on a repeated
// room. A piece priced on its own types its whole price on the cabinet (c.pxTotal), the same box as on a cabinet row.
function lineCell(l) {
  if ((l.n || 1) > 1 || (!l.key && !l.cid)) return `<td class="n">${money(l.amount)}</td>`;
  const v = l.cid ? (S.rooms.flatMap(r => r.cabinets || []).find(c => c.id === l.cid) || {}).pxTotal : lineOvs()[l.key], on = priceTyped(v);
  return `<td class="n prx-tc prx-in${on ? ' typed' : ''}">${ctl(l.cid ? 'cabx:' + l.cid : 'pxline', l.cid ? 'pxTotal' : l.key, on ? v : '', 'num', { blank: true, ph: (Math.round(l.amount * 100) / 100).toFixed(2), label: lineKeyName(l.name) + ' price' })}${l.typed && l.calc != null ? `<div class="prx-pct" title="Typed for this job. Clear the box to go back.">typed, was ${money(l.calc)}</div>` : ''}</td>`;
}
// 0.64.135 (Ayden 2026-12-01: "keep the countertop price completely separated from the rest of the bid"): every room's
// countertops in one card after the rooms, with their own total. Not in any room's price, and no charges or markup on them.
function topsCard(ps, q) {
  // Rooms whose tops are all $0 (stone bought elsewhere) get a row too, so their $/sq ft can still be set; not printed.
  const Rs = q.rooms.filter(R => (R.tops && R.tops.length) || R.topsAny); if (!Rs.length) return '';
  const rate = R => `<span class="prx-pct prx-roomtop">$${ctl('room:' + R.r.id, 'topSq', R.r.topSq ?? '', 'num', { label: R.r.name + ' countertops dollars per square foot', blank: true, ph: topSqJob(ps) })}/sq ft</span>`;
  return `<div class="psec box prx-room prx-tops" id="prx-room-tops">${secHead('ruler', 'Countertops (separate from the cabinets)', 'amber')}<div><div class="tscroll"><table class="t quote prx-qt">
    <thead><tr><th>Room</th><th>Countertops</th><th class="r">Price</th></tr></thead><tbody>
    ${Rs.map(R => !R.tops.length ? `<tr><td><b>${esc(R.name)}</b> ${rate(R)}</td><td class="muted">${R.topsOff && R.topsOff.length ? `Not on the bid (In price is off on the Tops tab): ${esc(R.topsOff.join(', '))}` : 'No charge (not on the bid)'}</td><td class="n">–</td></tr>` : R.tops.map((l, i) => `<tr><td>${i ? '' : `<b>${esc(R.r.name)}</b> ${rate(R)}`}</td><td>${esc(l.name)}</td>${lineCell(l)}</tr>`).join('')).join('')}
    <tr class="rtot"><td colspan="2">Countertops total</td><td class="n">${money(q.topsTotal)}</td></tr></tbody></table></div>
    <div class="note">Priced at each top's $/sq ft (a room's own rate here, else the job's on the left). Not in the room prices above, and no fuel, marketing, commission or markup on them.${q.tax ? ' Tax is added on them.' : ''}</div></div></div>`;
}
// Which rooms are folded on Pricing › Quote, per job, kept on this computer. Only the view; prices are untouched.
const PRX_FOLD_KEY = () => KEY + '.prxfold';
function prxFold() { if (!ui.prxFold) { try { ui.prxFold = JSON.parse(localStorage.getItem(PRX_FOLD_KEY()) || '{}'); } catch (_) { ui.prxFold = {}; } } return ui.prxFold; }
const roomFoldKey = r => (S.job.id || S.job.name || '') + '/' + r.id;
// An addition made of a bid room's marked items folds on its own, apart from the room.
const addFoldId = R => R.add && !R.whole ? R.r.id + ':add' : R.r.id;
// 0.64.156: the additions after the bid's rooms and countertops, each with its price, then their total and the bid with them.
// 0.64.545: a room's cabinets grouped on the Quote (Base, Wall, Tall, then fillers and panels), each group in drawing order.
function prxGroups(ks) {
  const g = k => k.panelPiece || k.finShelf || (k.fill > 0 && Math.abs(k.fill - k.ends) < 0.005 && !k.box) ? 'Fillers and panels' : ['Base', 'Wall', 'Tall'].includes(k.c.cat) ? k.c.cat : 'Other';
  const by = new Map(['Base', 'Wall', 'Tall', 'Fillers and panels', 'Other'].map(n => [n, []])); ks.forEach(k => by.get(g(k)).push(k));
  const out = [...by].filter(([, l]) => l.length); return out.length > 1 ? out : out.map(([, l]) => ['', l]);
}
function addsCard(ps, q, room) {
  if (!q.adds.length) return '';
  return `<div class="prx-addh" id="prx-adds">${secHead('plus', `Additions (${q.adds.length}), not in the bid total`, 'violet')}<div class="note">Rooms and items marked Addition. Each has the bid's charges and markup in its price; countertops at their own price.</div></div>
    ${q.adds.map(room).join('')}
    <div class="psec box prx-addt"><div class="prx-sumc"><span class="b">Bid total <b>${money(q.total)}</b></span>${q.adds.map(A => `<span>+ ${esc(A.name)} <b>${money(A.grand)}</b></span>`).join('')}<span class="b">Additions total <b>${money(q.addsTotal)}</b></span></div><div class="prx-sumg"><span>Bid with all additions</span><b>${money(q.withAdds)}</b></div></div>`;
}
function roomShut(r) { return !!prxFold()[roomFoldKey(r)]; }
function setRoomShut(r, on) { const f = prxFold(), k = roomFoldKey(r); if (on) f[k] = 1; else delete f[k]; try { localStorage.setItem(PRX_FOLD_KEY(), JSON.stringify(f)); } catch (_) {} }
// Paint total for the job, with switches for which surfaces count.
// 0.59.4 (Ayden 2026-11-19): how many hinges, guides and every other piece of hardware, per room and for the whole job,
// with the sheet's price each. Grouped like the hardware library (hinges, drawer guides, pulls, the rest).
function hardwareCard(ps, q) {
  const tot = {}; q.rooms.forEach(R => Object.entries(R.hw || {}).forEach(([n, x]) => { tot[n] = (tot[n] || 0) + x; }));
  const names = Object.keys(tot); if (!names.length) return '';
  const kindOf = n => { const h = S.hardware.find(x => n === x.name || n.startsWith(x.name + ' ') || n === x.bomExtra); return h ? h.kind : ''; };
  const ORDER = [['hinge', 'Hinges and plates'], ['slide', 'Drawer guides and locks'], ['pull', 'Pulls and knobs'], ['', 'Other hardware']];
  const grp = n => { const k = kindOf(n); return ORDER.findIndex(([g]) => g === k) >= 0 ? k : ''; };
  const many = q.rooms.length > 1, each = n => +((ps.hardware || {}).items || {})[n] || 0, on = ps.hardware && ps.hardware.on;
  const cnt = v => v ? NF0.format(Math.round(v * 100) / 100) : '–';
  const head = `<tr><th>Hardware</th>${many ? q.rooms.map(R => `<th class="r">${esc(R.name)}</th>`).join('') : ''}<th class="r">Job total</th>${on ? '<th class="r">Each</th><th class="r">Cost</th>' : ''}</tr>`;
  const body = ORDER.map(([g, label]) => { const ns = names.filter(n => grp(n) === g).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })); if (!ns.length) return '';
    // A group's heading has its cost only: hinges and plates (or guides and locks) added together is not a useful count.
    return `<tr class="prx-hwg"><td><b>${label}</b></td>${many ? q.rooms.map(() => '<td></td>').join('') : ''}<td></td>${on ? `<td></td><td class="n"><b>${money(ns.reduce((a, n) => a + tot[n] * each(n), 0))}</b></td>` : ''}</tr>`
      + ns.map(n => `<tr><td>${esc(n)}</td>${many ? q.rooms.map(R => `<td class="n">${cnt((R.hw || {})[n])}</td>`).join('') : ''}<td class="n">${cnt(tot[n])}</td>${on ? `<td class="n">${money(each(n))}</td><td class="n">${money(tot[n] * each(n))}</td>` : ''}</tr>`).join(''); }).join('');
  return `<div class="psec box hwcard" id="prx-room-hw">${secHead('tag', 'Hardware', 'teal')}<div><div class="tscroll"><table class="t">
    <thead>${head}</thead><tbody>${body}</tbody></table></div>
    <div class="note">Counted from every cabinet's hardware list. Cost is before the hardware markup; prices each are set in Edit prices › Hardware.</div></div></div>`;
}
function paintCard(ps, q) {
  const po = paintOf(ps);
  return `<div class="psec box paintcard" id="prx-room-paint">${secHead('palette', `Paint · ${sqft(q.sq.total)} sq ft`, 'violet')}<div>
    <div class="row-actions">${PAINT_PARTS.map(([k, l]) => toggleBtn('ps-paint', po[k], l, k)).join('')}${toggleBtn('ps-paint', po.bothSides, 'Both sides of doors and fronts', 'bothSides')}</div>
    <div class="tscroll"><table class="t"><thead><tr><th>Surface</th>${q.rooms.length > 1 ? q.rooms.map(R => `<th class="r">${esc(R.name)}</th>`).join('') : ''}<th class="r">Sq ft</th></tr></thead><tbody>
    ${PAINT_PARTS.filter(([k]) => po[k]).map(([k, l]) => `<tr><td>${l}</td>${q.rooms.length > 1 ? q.rooms.map(R => `<td class="n">${sqft(R.sq[k])}</td>`).join('') : ''}<td class="n">${sqft(q.sq[k])}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">No surfaces counted</td></tr>'}
    <tr class="grand"><td>Total</td>${q.rooms.length > 1 ? q.rooms.map(R => `<td class="n">${sqft(R.sq.total)} sq ft</td>`).join('') : ''}<td class="n">${sqft(q.sq.total)} sq ft</td></tr>
    ${+po.rate ? `<tr><td>Paint price, in the room totals</td>${q.rooms.length > 1 ? q.rooms.map(R => `<td class="n">${money(R.cabs.reduce((a, k) => a + k.paint, 0))}</td>`).join('') : ''}<td class="n">${money(q.rooms.reduce((a, R) => a + R.cabs.reduce((b, k) => b + k.paint, 0), 0))}</td></tr>` : ''}
    ${q.sq.eb ? `<tr><td>Prefinished, edgebanding only</td>${q.rooms.length > 1 ? q.rooms.map(R => `<td class="n">${sqft(R.sq.eb)} sq ft</td>`).join('') : ''}<td class="n">${sqft(q.sq.eb)} sq ft</td></tr>${+po.ebRate ? `<tr><td>Edgebanding price, in the room totals</td>${q.rooms.length > 1 ? q.rooms.map(R => `<td class="n">${money(R.cabs.reduce((a, k) => a + (k.banding || 0), 0))}</td>`).join('') : ''}<td class="n">${money(q.rooms.reduce((a, R) => a + R.cabs.reduce((b, k) => b + (k.banding || 0), 0), 0))}</td></tr>` : ''}` : ''}</tbody></table></div>
    <div class="note">Doors and fronts count their full size${po.bothSides ? ' on both faces' : ', one face'}. Panels, fillers and toe skins count their outside face (a panel or filler set to Both sides, or an end panel that stands free, both faces; a part with its own Paint legend, what the legend says). Finished interiors count the inside of the box and both faces of shelves. Surfaces cut from a prefinished material (set in Libraries › Materials) are not painted; they count as edgebanding at ${money(+po.ebRate || 0)} per sq ft.${+po.rate ? ` Priced at ${money(+po.rate)} per sq ft, already inside each cabinet's and each room's price.` : ' Set a price per sq ft on the price sheet to put paint into each room\'s price.'}</div></div></div>`;
}
// 0.64.98 (Ayden 2026-11-30: "where do i change price of certain things like shelves", "the edit prices page needs to be
// clearer and more organized"): Edit prices is laid out by what a price is for, in plain words, one price per row:
// cabinet charges, shelves and drawers and other parts, doors, materials, hardware, paint, tops and molding, labor and
// installers, markup and tax, payments. The same page is the shop's price library (Libraries › Prices, or Shop prices
// here: every job on that price level) and, with This job only, the job's own prices on top of it, each marked with a
// button back to the shop price.
// 0.64.102 (Ayden 2026-12-01: "edit prices still doesnt feel clean or categorized", "lots of open and empty space and way taller
// than it should be"): one category at a time, picked from a list down the left (grouped), with a search box over every price.
// Rows are one line each (the explanation is on the ⓘ), two or three to a line on a wide screen.
const PRICE_SECS = [['cab', 'Cabinets', 'box', 'Cabinets'], ['spec', 'Specialty', 'stack', 'Cabinets'], ['prod', 'Products with own price', 'stack', 'Cabinets'], ['drawers', 'Shelves, drawers and inserts', 'shelf', 'Cabinets'], ['panels', 'Panels', 'ends', 'Cabinets'], ['fillers', 'Fillers', 'ends', 'Cabinets'], ['addons', 'Other add-ons', 'plus', 'Cabinets'],
  ['doors', 'Doors and fronts', 'door', 'Materials and finish'], ['mats', 'Materials', 'palette', 'Materials and finish'], ['hw', 'Hardware', 'sliders', 'Materials and finish'], ['paint', 'Paint and edgebanding', 'palette', 'Materials and finish'], ['tops', 'Countertops and molding', 'ruler', 'Materials and finish'],
  ['labor', 'Labor and installers', 'home', 'Job'], ['markup', 'Markup and charges', 'tag', 'Job'], ['pay', 'Payment schedule', 'list', 'Job']];
// Plain names for the sheet's adders (a label PRICE_ADDERS has that isn't here is used as it is).
const PQ_ADD = { perShelf: ['Adjustable shelf', '$ each'], perDrawer: ['Drawer, extra charge', '$ each', 'On top of the drawer box price. Slides are hardware.'], dbxUp: ['Solid wood drawer boxes, % markup', '%', 'On the supplier average for that box.'], dbxMin: ['Solid wood drawer boxes, at least over the average', '$ each'],
  perPull: ['Pull or knob, drilling and putting on', '$ each'], perFiller: ['Filler, cutting to fit', '$ each', 'On top of its material.'], perLamBottom: ['Laminated wall cabinet bottom, labor', '$ each'],
  lamSq: ['Laminate for those bottoms', '$ per sq ft', 'Waste is added.'], perFinShelf: ['Finished shelf (top cap, loose board)', '$ per foot', `On top of its material and finish, so it costs more than an adjustable shelf. Blank = $${FIN_SHELF_FT0}.`], perBracket: ['Concealed floating shelf bracket', '$ each'], perBlocking: ['In-wall blocking for a floating shelf', '$ each'], pianoFt: ['Piano hinge on a lift-up lid', '$ per foot', `A placed top made a lift-up lid (right-click the top): the hinge the length of the lid. Blank = $${PIANO_FT0}.`], lidEach: ['Lift-up lid, stays and fitting', '$ each', `Each lift-up lid: a pair of lid stays and fitting the lid. Blank = $${LID_EACH0}.`], ledFt: ['LED groove + aluminum channel', '$ per foot', `Per foot of each LED strip drawn on a cabinet (Lights tab): the groove we cut and the aluminum channel. LED tape, driver and wiring are by others. Blank = $${LED_FT0}.`], scribeWall: ['Scribe to a wall', '$ per wall', 'Each wall marked Scribe: fillers and panels are scribed to it.'] };
const pqHasAdder = k => PRICE_ADDERS.some(a => a[0] === k);
const pqFmt = (v, unit) => /^%/.test(unit || '') ? `${NF0.format(+v || 0)}%` : /^×/.test(unit || '') ? `${+(+v || 0).toFixed(2)}×` : /^(in|boards|cabinets|minutes each)$/.test(unit || '') ? NF0.format(+v || 0) : money(+v || 0);
// 0.64.384 (Ayden 2026-12-14: "the pricing system works fine but is just visually hard to read and adjust prices"): every price
// is one row of the same columns. On a job: what it is, the level's price, this job's own box (blank = the level's), what it is
// priced per, how much of it this job uses and what that adds to the job. In Libraries › Prices: what it is and the level's box.
function pqLine(cx, o) {
  const adds = o.adds == null || o.adds === '' ? '' : typeof o.adds === 'number' ? money(o.adds) : o.adds;
  return `<div class="pq-row${o.jov ? ' jov' : ''}${o.cls ? ' ' + o.cls : ''}"><span class="pq-l"${o.hint ? ` title="${esc(o.hint)}"` : ''}>${o.label}${o.hint ? '<i class="pq-i" aria-hidden="true">i</i>' : ''}</span>${cx.job ? `<span class="pq-lv">${o.lv ?? ''}</span>` : ''}<span class="pq-in">${o.input}${o.unit ? `<em>${o.unit}</em>` : ''}</span>${cx.job ? `<span class="pq-u">${o.used ?? ''}</span><span class="pq-a">${adds}</span>` : ''}<span class="pq-m">${o.mark || ''}</span></div>`;
}
const pqHead = cx => `<div class="pq-hd"><span>Item</span>${cx.job ? `<span>${esc(cx.ps.name)}</span><span>This job</span><span>Used here</span><span class="r">Adds to job</span>` : '<span>Price</span>'}<span></span></div>`;
// One price of the sheet. In Libraries › Prices it edits the level; on a job it edits the job's own number, blank = the level's.
function pqRow(cx, gp, k, label, shopVal, unit = '$', hint = '', x = {}) {
  const jv = jobOvVal(gp, k), on = ovTyped(jv);
  let input, mark = '';
  if (cx.job) {
    input = ctl('pjs:' + gp, k, on ? jv : '', 'num', { label: `${label}, this job`, blank: true, ph: x.ph != null && !priceTyped(shopVal) ? x.ph : String(+shopVal || 0) });
    if (on) mark = `<button class="pq-back" data-act="pjo-reset" data-id="${esc(gp + '|' + k)}" title="Use the ${esc(cx.ps.name)} price again">${icon('undo')}</button>`;
  } else {
    const ref = gp === '_' ? 'psh:' + cx.ps.id : `pshp:${cx.ps.id}:${gp}`;
    input = ctl(ref, k, shopVal ?? (x.blank ? '' : 0), 'num', { label, blank: !!x.blank, ph: x.ph || '' });
  }
  return pqLine(cx, { label, hint, lv: x.lvText != null && !priceTyped(shopVal) ? x.lvText : pqFmt(shopVal, unit), input, unit, used: x.used, adds: x.adds, mark, jov: on && cx.job });
}
// A price kept in a library (door style $/sq ft, sheet price, insert each): the library's number in Libraries › Prices,
// this job's own (S.job.priceOver) on a job.
function pqLibRow(cx, o) {
  const v = o.over[o.k], on = ovTyped(v);
  const input = cx.job ? ctl(o.jref, o.k, on ? v : '', 'num', { blank: true, ph: String(+o.lib || 0), label: `${o.name}, this job` }) : ctl(o.lref, o.k, o.lib ?? '', 'num', { label: o.name });
  return pqLine(cx, { label: o.label, hint: o.hint, lv: money(+o.lib || 0), input, unit: o.unit, used: o.used, adds: o.adds, jov: on && cx.job,
    mark: on && cx.job ? `<button class="pq-back" data-act="pjo-lib" data-id="${esc(o.jref.slice(4) + '|' + o.k)}" title="Use the library price again">${icon('undo')}</button>` : '' });
}
const pqAdd = (cx, k, x) => { if (!pqHasAdder(k)) return ''; const [l, u, h] = PQ_ADD[k] || [(PRICE_ADDERS.find(a => a[0] === k) || [])[1] || k, '$']; return pqRow(cx, 'adders', k, l, cx.ps.adders[k], u, h || '', x); };
const pqSub = t => `<div class="pq-sub">${t}</div>`;
// 0.64.670: Extra work on extra pieces (xworkCab): the build time each turns it on; the rate is blank = the Profit shop rate.
function xworkRows(cx) {
  const x = cx.ps.xwork || {}, P = cx.ps.profit || {}, r0 = numOr(P.rate, LAB_RATE);
  return pqSub('Extra pieces (tray dividers in a cabinet or a drawer)')
    + pqRow(cx, 'xwork', 'min', 'Build and fit each extra piece', x.min, 'minutes each', `Each tray divider: sanding, fitting in its dados, putting in. Its edge banding (${labH(P, 'eb')} h per foot, the Profit tab's; none on 1/4) is added from the drawing. Blank = off: a tray divider is its insert's price per piece.`, { blank: true, ph: 'off', lvText: 'off' })
    + pqRow(cx, 'xwork', 'cut', 'Cutting extra pieces, per sheet', x.cut, 'minutes each', `CNC time for a whole sheet; each piece takes its share of the sheet it is cut from. Blank = ${XWORK_CUT0} minutes.`, { blank: true, ph: String(XWORK_CUT0), lvText: String(XWORK_CUT0) })
    + pqRow(cx, 'xwork', 'rate', 'Extra work, charged per shop hour', x.rate, '$ per hour', `Blank = the Profit tab's shop rate, $${r0}.`, { blank: true, ph: String(r0), lvText: `$${r0}` });
}
const pqGo = (tab, label) => `<button class="linkbtn pq-go" data-act="ps-go" data-id="${tab}">${label} ${icon('chevr')}</button>`;
const pqSec = (id, ic, title, tone, body, head = '', tot = null) => `<section class="pq-sec" id="ps-${id}" data-cat="${id}" data-tone="${tone || ''}"><div class="pq-sech">${icon(ic)}<h3>${title}</h3>${head ? `<div class="pq-secr">${head}</div>` : ''}${tot != null ? `<b class="pq-tot" title="What the rows below add to this job">${money(tot)}</b>` : ''}</div><div class="pq-body">${body}</div></section>`;
// A switch that belongs to the price level (Added to cabinets): shown, not changed, on a job.
const pqSwitch = (cx, act, on) => cx.job ? `<span class="pq-shop">${on ? 'Added to cabinets' : 'Not added'} (${esc(cx.ps.name)} setting)</span>` : toggleBtn(act, on, on ? 'Added to cabinets' : 'Not added');
// Hardware lines by kind, like the hardware library.
function hwKindOf(n) { const h = S.hardware.find(x => n === x.name || n.startsWith(x.name + ' ') || n === x.bomExtra); return h ? h.kind : ''; }
// What this job uses of each price, and what it comes to at this job's prices: the editor's Used here and Adds to job.
// Counted the way priceCab and priceJob count (rooms that stand for N count N times, additions too).
function pqUsage(ps) {
  // The same sheet priceCabCalc prices with (its library prices brought up to date), so every "adds" here is the Quote's.
  const eps = jobSheet(ps); ensureLibPrices(eps);
  const q = priceJob(ps), Rs = [...q.rooms, ...q.adds], u = { q, eps, cab: {}, hw: {}, doors: {}, ins: {} };
  Rs.forEach(R => {
    R.cabs.forEach(k => { if (k.own || k.panelPiece) return; const c = k.c, n = k.n || 1, sk = specKind(c), cat = sk === 'hood' ? 'Hood' : sk ? 'spec.' + sk : c.cat;
      const rule = { ...(sk ? specRate(eps, sk, c.cat) : eps.cab[cat] || {}), ...(eps.products[c.libId] || {}) }, x = u.cab[cat] = u.cab[cat] || { n: 0, ft: 0, each: 0, perFt: 0 };
      // Only cabinets the type's rates price (fillers, trim and typed-in amounts are priced their own way).
      const each = (+rule.base || 0) * n, perFt = (+rule.perFt || 0) * c.w / 12 * n;
      if (Math.abs(each + perFt - (+k.box || 0)) > 0.01) return;
      x.n += n; x.ft += c.w / 12 * n; x.each += each; x.perFt += perFt; });
    // Hardware as the cabinets are priced (k.bom); foot rail tube and brackets have their own line.
    R.cabs.forEach(k => Object.entries(k.bom || {}).forEach(([nm, v]) => { u.hw[nm] = (u.hw[nm] || 0) + v; }));
  });
  // Doors and fronts by style, each front priced as priceCab prices it (bought ones at their maker's price).
  S.rooms.forEach(r => withRoom(r, () => { const N = roomN(r);
    S.cabinets.forEach(c => { if (c.autoOf || c.noPrice) return;
      let fr = []; try { fr = computeFronts(c); } catch (_) { return; }
      fr.forEach(f => { if (f.type === 'open') return; const ds = frontStyle(c, f).ds, w = f.x1 - f.x0, h = f.z1 - f.z0, sq = w * h / 144;
        const pf = eps.doors.on ? priceFront(ds, sq, eps, w, h) : { total: 0 }, id = String(ds.id || '').replace(/[~@].*$/, ''), x = u.doors[id] = u.doors[id] || { n: 0, sq: 0, amt: 0, bought: 0 };
        x.n += N; x.sq += sq * N; x.amt += pf.total * gMark(eps, 'doors') * N; if (pf.bought || ds.source === 'buyout' || ds.bought) x.bought += N; });
      (c.inserts || []).map(insRes).forEach(it => { const id = insertType(it.type).id, x = u.ins[id] = u.ins[id] || { n: 0, amt: 0, on: [] }; x.n += N; x.amt += insertPrice(it) * N;
        const y = it.item && typeof intItem === 'function' && intItem(it.item); x.on.push({ lbl: (typeof LBL !== 'undefined' && LBL[c.id]) || c.name || '', nm: (y && y.name) || it.name || insertType(it.type).name }); });
    });
  }));
  u.mats = libUsage(ps).mats;
  return u;
}
// 0.64.473: what holds a Sheppard shelf up, on Edit prices › Specialty: the wood ladder, and the Sheppard bracket by size
// (the sizes this job uses; every size on Libraries › Prices). The same hardware prices as Edit prices › Hardware.
function shelfHoldRows(cx, U) {
  if (typeof SHEPPARD_HW === 'undefined') return '';
  const sizes = cx.job ? Object.keys(U.hw).filter(n => n.startsWith(SHEPPARD_HW + ' ')) : ((S.hardware.find(h => h.name === SHEPPARD_HW) || {}).sizes || []).map(z => `${SHEPPARD_HW} ${z}"`);
  const row = (n, l, h) => pqRow(cx, 'hardware.items', n, l, hwItemCost(cx.ps, n), '$ each', h, { used: U && U.hw[n] ? NF0.format(U.hw[n]) : '', adds: U && U.hw[n] && U.eps.hardware.on ? U.hw[n] * hwItemCost(U.eps, n) * gMark(U.eps, 'hardware') : '' });
  return row(LADDER_HW, 'Wood ladder (in place of the metal bracket)', 'Picked on the shelf (cabinet editor › Size or Price › Bracket). Hardware, so the hardware markup goes on it.')
    + sizes.map(n => row(n, n, 'One per Sheppard shelf, the size its Bracket picks. Hardware, so the hardware markup goes on it.')).join('');
}
// 0.64.571: Markup goes on: one switch per kind of dollar (MARK_KINDS). On a job it is that job's own (pjs markOn), with
// what the job has of each kind beside it.
// What the Markup is on, in words (the Quote's Markup line).
const markOnSay = (ps, q) => q && q.markBy ? `Markup on ${MARK_KINDS.filter(([k]) => markOn(jobSheet(ps), k)).map(([, l]) => l.toLowerCase()).join(', ') || 'nothing'}: ${money(q.markOnAmt)}. Change what it goes on in Edit prices › Markup and charges.` : 'Markup on the whole job.';
function markOnRow(cx, U) {
  const ps = cx.job ? jobSheet(cx.ps) : cx.ps, by = U && U.q && U.q.markBy, own = cx.job ? jobSheetOv().markOn || {} : {};
  const btn = ([k, l, , why]) => { const on = markOn(ps, k), amt = by ? by[k] || 0 : 0, jv = ovTyped(own[k]);
    return `<button class="btn toggle${on ? ' on' : ''}${jv ? ' jov' : ''}" data-act="ps-mark" data-id="${k}" aria-pressed="${on}" title="${esc(why + (jv ? ' This job\'s own pick.' : ''))}">${icon(on ? 'check' : 'plus')}${l}${by && Math.abs(amt) >= 0.005 ? ` <em>${money(amt)}</em>` : ''}</button>`; };
  const legacy = markAll(ps) ? '<div class="pq-note">This price is locked from before the switches, so the markup is on everything.</div>' : '';
  return `<div class="pq-row pq-wide pq-markon"><span class="pq-l" title="The Markup % is taken only on the kinds switched on. The percent charges never take it.">Markup goes on<i class="pq-i" aria-hidden="true">i</i></span></div>
    <div class="row-actions pq-wide pq-markon">${MARK_KINDS.map(btn).join('')}</div>${legacy}${by && !markAll(ps) ? `<div class="pq-note">Markup is taken on ${money(U.q.markOnAmt || 0)} of this job.</div>` : ''}`;
}
// 0.64.616: the volume discount steps (volTiers): each step's cabinet count and %, the shop's on a level, this job's own on a job.
function volRows(cx, U) {
  const v = cx.ps.volume || {}, l = U && U.q && U.q.jobLines.find(x => x.vol), w = ['First', 'Second', 'Third'];
  const rows = [1, 2, 3].map(i => pqRow(cx, 'volume', 'from' + i, `${w[i - 1]} step starts at`, v['from' + i], 'cabinets', i === 1 ? 'The cabinet count where this step starts. Cabinets below the first step pay the full charge.' : '', { ph: '' })
    + pqRow(cx, 'volume', 'pct' + i, `${w[i - 1]} step, off the cabinet charges`, v['pct' + i], '%', '', { adds: i === 1 && l ? l.amount : '' })).join('');
  return `${pqSub('Volume discount on big jobs')}${rows}
    <div class="pq-note">Comes off each cabinet's Cabinet charge only (its each + per foot): never drawer, shelf or drilling charges, materials, doors, hardware, specialty pieces, panels, fillers, installation or countertops. Like tax brackets: the cabinets from one step's count up to the next take its %, so one more cabinet never lowers the price. Cabinets are counted like the per-foot prices (no specialty pieces, fillers or panels), a repeat room's cabinets times how many. ${cx.job ? 'Type 0 % here to give this job none.' : 'Set a step\'s % to 0 to turn it off.'}${l ? ` This job: ${esc(l.name.replace(/^Volume discount \((.*)\)$/, '$1'))}.` : ''}</div>`;
}
function priceEditor(ps, lib = false) {
  ensureLibPrices(ps);   // the prices shown are the ones the cabinets are priced with
  const job = !lib, cx = { ps, job, lib }, P = path => 'pshp:' + ps.id + ':' + path;
  const U = job ? pqUsage(ps) : null, eps = job ? U.eps : ps, onlyUsed = job && ui.psUsed !== false;
  const usedBom = {}; if (U) Object.keys(U.hw).forEach(k => { usedBom[k] = 1; }); else allCabs().forEach(c => inRoomOf(c, () => Object.keys(buildParts(c).bom).forEach(k => { usedBom[k] = 1; })));
  const priced = o => o && (o.own || o.base !== undefined || o.perFt !== undefined), showProd = !!ui.psProd;
  const prodOv = id => { const o = jobSheetOv()['products.' + id]; return !!o && Object.values(o).some(ovTyped); };
  const prods = S.library.filter(l => l.cat !== 'Shape' && (showProd || priced(ps.products[l.id]) || (job && prodOv(l.id)))).sort((a, b) => !!(ps.products[b.id] || {}).own - !!(ps.products[a.id] || {}).own);
  const hwAll = [...new Set([...Object.keys(usedBom), ...Object.keys(ps.hardware.items)])].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const hwNames = onlyUsed ? hwAll.filter(n => U.hw[n]) : hwAll;
  const nOv = jobOvCount(), cnt = typeof COUNT_KINDS !== 'undefined' ? COUNT_KINDS : [];
  const drawLib = typeof LIB_TABS !== 'undefined' && LIB_TABS.some(([k]) => k === 'drawers') ? ['drawers', 'Libraries › Drawer boxes'] : ['materials', 'Libraries › Materials › Material templates'];
  const ct = v => NF0.format(Math.round(v * 100) / 100), sum = a => a.reduce((s, v) => s + (+v || 0), 0);
  // One line over the list: whose prices these are. Inside a job they are the job's own; the level is changed in Libraries › Prices (0.64.181).
  const head = lib ? '' : `<div class="pq-bar"><span class="pq-bl">Changing prices for</span><div class="pq-seg" role="group" aria-label="Whose prices"><button class="on" aria-pressed="true">${esc(S.job.name)} only</button><button data-act="ps-golib" data-id="${esc(ps.id)}" title="Opens Libraries › Prices: changes there reach every job on ${esc(ps.name)}">Every ${esc(ps.name)} job ${icon('chevr')}</button></div>
    <span class="pq-say">${nOv ? `<b class="pq-n">${nOv}</b> ${nOv === 1 ? 'price is' : 'prices are'} this job's own (green). <button class="linkbtn" data-act="pov-clear">Use the ${esc(ps.name)} prices again</button>` : `Blank boxes use the ${esc(ps.name)} price.`}</span>
    ${toggleBtn('ps-used', onlyUsed, 'Only what this job uses')}</div>`;
  const secs = [];
  // Cabinets: by type, a charge each and per foot of width.
  hoodRate(ps);
  const cu = cat => (U && U.cab[cat]) || { n: 0, ft: 0, each: 0, perFt: 0 };
  const cabRows = ['Base', 'Wall', 'Tall'].filter(cat => !onlyUsed || cu(cat).n).map(cat => { const nm = cat, x = cu(cat);
    return pqRow(cx, 'cab.' + cat, 'base', `${nm}, each`, ps.cab[cat].base, '$ each', '', { used: x.n ? `${ct(x.n)} ${cat === 'Hood' ? 'hood' : 'cabinet'}${x.n === 1 ? '' : 's'}` : '', adds: x.n ? x.each : '' })
      + pqRow(cx, 'cab.' + cat, 'perFt', `${nm}, per foot of width`, ps.cab[cat].perFt, '$ per ft', '', { used: x.ft ? `${ftLen(x.ft)} ft` : '', adds: x.ft ? x.perFt : '' }); }).join('');
  secs.push(pqSec('cab', 'box', 'Cabinets', 'amber', `${pqHead(cx)}${cabRows || '<div class="pq-note">No cabinets in this job yet.</div>'}
    <div class="pq-note">Doors, drawers, materials and hardware are added on top of these. Hoods, shelves, mantels and other specialty pieces are not cabinets here: they have their own prices under Specialty. A product with its own rates (Products with own price) uses those instead.</div>`, '', job ? sum(['Base', 'Wall', 'Tall'].map(c => cu(c).each + cu(c).perFt)) : null));
  // 0.64.473: Specialty, priced apart from Base/Wall/Tall: hoods, floating and bracket shelves, mantels, other millwork.
  const spRows = SPEC_KINDS.map(([kind, nm]) => { const key = kind === 'hood' ? 'Hood' : 'spec.' + kind, x = cu(key);
    if (onlyUsed && !x.n && !(kind === 'shelf')) return '';
    const gp = kind === 'hood' ? 'cab.Hood' : 'spec.' + kind, o = kind === 'hood' ? ps.cab.Hood : ((ps.spec || {})[kind] || {}), one = kind === 'hood' ? 'hood' : 'piece';
    const bl = kind === 'hood' ? {} : { blank: true, ph: 'type\'s', lvText: 'Its type\'s' }, hint = kind === 'hood' ? 'A wood hood built from parts: the whole hood with its sheet goods; paint goes on top.' : `Built ${nm.toLowerCase()} (a Sheppard bracket shelf, a Mozaik mantel...): this charge in place of a Base/Wall/Tall cabinet charge, then its materials, hardware and paint. Blank = the charge of its type (Base, Wall or Tall), as before.`;
    return (kind === 'shelf' ? '' : pqSub(nm)) + (kind === 'shelf' ? pqSub('Bracket shelves (Sheppard, mitre fold)') : '')
      + pqRow(cx, gp, 'base', `${kind === 'shelf' ? 'Bracket shelf' : nm.replace(/s$/, '')}, each`, o.base, '$ each', hint, { ...bl, used: x.n ? `${ct(x.n)} ${one}${x.n === 1 ? '' : 's'}` : '', adds: x.n ? x.each : '' })
      + pqRow(cx, gp, 'perFt', `${kind === 'shelf' ? 'Bracket shelf' : nm.replace(/s$/, '')}, per foot of width`, o.perFt, '$ per ft', hint, { ...bl, used: x.ft ? `${ftLen(x.ft)} ft` : '', adds: x.ft ? x.perFt : '' }); });
  const fsRows = (() => { const f = fshelfOf(ps), r = (k, l, u, h) => pqRow(cx, 'fshelf', k, l, f[k], u, h || ''); return r('rate', 'Floating shelf labor, wood', '$ per sq ft', 'Per sq ft of the one blank the shelf is mitre folded from, (length + 2 × thickness) × (2 × depth + thickness): a 36 × 12 × 2 shelf is a 40 × 26 blank. Deeper or thicker shelves cost more by themselves. The blank\'s material is added on top at its cost per sq ft. Brackets and blocking are added too.') + r('lam', 'Floating shelf labor, laminate', '$ per sq ft', 'Laminate, HPL, TFM and melamine shelves (no mitre fold): per sq ft of the flat pieces they are cut from, top and bottom (length × depth), the front between them and each finished end.') + r('inCab', 'Thick shelves made with a cabinet', '% off floating labor', 'Fixed shelves 1 1/2" and thicker built inside a cabinet (made like a floating shelf, folded from the cabinet\'s finish sheet, no bracket): the floating shelf labor of their blank less this %. Their wood is that same blank.') + r('rail', 'Gallery rail on the front', '$ per ft', 'A brass, copper, nickel or black rail along the shelf front (Railing on the shelf), per foot of shelf, rod and posts installed.'); })();
  secs.push(pqSec('spec', 'stack', 'Specialty', 'violet', `${pqHead(cx)}${spRows[0]}${pqSub('Floating shelves')}${fsRows}${spRows[1]}${pqAdd(cx, 'perBracket')}${pqAdd(cx, 'perBlocking')}${typeof shelfHoldRows === 'function' ? shelfHoldRows(cx, U) : ''}${spRows[2]}${spRows[3]}
    <div class="pq-row"><label class="f"><span>Client discount on Specialty, this job</span><span class="prx-pct">${ctl('job', 'specDisc', S.job.specDisc ?? '', 'num', { label: 'Client discount on Specialty for this job, percent', blank: true, ph: '0' })}%</span></label></div>
    <div class="pq-note">Specialty pieces are priced on their own: never in the Base, Wall or Tall price per foot or the per-cabinet charges, and shown apart in each room on the Quote.</div>`, '', job ? sum(SPEC_KINDS.map(([k]) => { const x = cu(k === 'hood' ? 'Hood' : 'spec.' + k); return x.each + x.perFt; })) || null : null));
  const prodCell = (l, k, phv) => { const unit = k === 'base' ? '$ each' : '$ per ft';
    if (!job) return `<span class="pq-in">${ctl(P('products.' + l.id), k, (ps.products[l.id] || {})[k] ?? '', 'num', { label: `${l.name} ${k === 'base' ? 'each' : 'per foot'}`, blank: true, ph: String(phv) })}<em>${unit}</em></span>`;
    const jv = jobOvVal('products.' + l.id, k), on = ovTyped(jv);
    return `<span class="pq-in${on ? ' jov' : ''}">${ctl('pjs:products.' + l.id, k, on ? jv : '', 'num', { label: `${l.name} ${k === 'base' ? 'each' : 'per foot'}, this job`, blank: true, ph: String(phv) })}<em>${unit}</em>${on ? `<button class="pq-back" data-act="pjo-reset" data-id="${esc('products.' + l.id + '|' + k)}" title="Use the ${esc(ps.name)} price again">${icon('undo')}</button>` : ''}</span>`; };
  const prodRows = prods.map(l => { const o = ps.products[l.id] || {}, phv = k => o[k] !== undefined && o[k] !== '' ? o[k] : o.own ? 0 : (ps.cab[l.cat] || {})[k] || 0;
    return `<tr class="pq-srow${o.own ? ' own' : ''}"><td>${esc(l.name)}</td><td><span class="catpill cat-${l.cat}">${l.cat}</span></td><td>${job ? (o.own ? 'Yes' : '<span class="muted">No</span>') : ctl(P('products.' + l.id), 'own', !!o.own, 'bool', { label: l.name + ' has its own price' })}</td><td>${prodCell(l, 'base', phv('base'))}</td><td>${prodCell(l, 'perFt', phv('perFt'))}</td></tr>`; }).join('');
  secs.push(pqSec('prod', 'stack', 'Products with own price', 'violet', `${prods.length ? `<div class="tscroll pq-wide"><table class="t pq-prod"><thead><tr><th>Product</th><th>Type</th><th title="Priced only by this row: not a cabinet, not in the cabinet count, no installation, doors, materials or hardware">Own price</th><th>Each</th><th>Per foot</th></tr></thead><tbody>${prodRows}</tbody></table></div>` : '<div class="pq-note">No product has its own price yet. Show all to set one.</div>'}
    <div class="pq-note">Blank uses its type's price. Tick Own price for things that are not cabinets (floating shelves, mantels): the row is their whole price.</div>`,
    `<button class="btn sm" data-act="ps-prod">${showProd ? 'Show priced only' : `Show all ${S.library.filter(l => l.cat !== 'Shape').length}`}</button>`));
  // 0.64.102: the solid wood box markup, its least-over and this job's on/off are one row.
  const pqCtl = (gp, k, v, label) => { const jv = jobOvVal(gp, k), on = ovTyped(jv);
    return { on, html: job ? ctl('pjs:' + gp, k, on ? jv : '', 'num', { label: label + ', this job', blank: true, ph: String(+v || 0) }) : ctl(`pshp:${ps.id}:${gp}`, k, v ?? 0, 'num', { label }) }; };
  const dbxRow = () => { if (!pqHasAdder('dbxUp')) return ''; const a = ps.adders, u = pqCtl('adders', 'dbxUp', a.dbxUp, 'Solid wood drawer box markup %'), m = pqCtl('adders', 'dbxMin', a.dbxMin ?? 15, 'Solid wood drawer box, at least $ over the average'), jo = u.on || m.on;
    const back = jo ? `<button class="pq-back" data-act="pjo-reset" data-id="adders|dbxUp" title="Use the level's markup again">${icon('undo')}${NF0.format(+a.dbxUp || 0)}%</button>${m.on ? `<button class="pq-back" data-act="pjo-reset" data-id="adders|dbxMin" title="Use the level's amount again">${icon('undo')}${money(+(a.dbxMin ?? 15))}</button>` : ''}` : '';
    const onOff = lib ? '' : ctl('job', 'dbxNoUp', S.job.dbxNoUp ? '1' : '', 'select', { label: 'Solid wood drawer box markup on this job', options: [{ v: '', l: 'On for this job' }, { v: '1', l: 'Off for this job' }] });
    return `<div class="pq-row pq-dbx${jo && job ? ' jov' : ''}"><span class="pq-l" title="What a solid wood box sells for: its supplier (Bywater/Lewis) average plus this markup, and never less than the $ amount over the average. Off for this job sells at the average.">Solid wood drawer boxes<i class="pq-i" aria-hidden="true">i</i></span>
      <span class="pq-in pq-multi"><em>average +</em>${u.html}<em>%, at least $</em>${m.html}<em>more</em>${onOff}</span><span class="pq-m">${back}</span></div>`; };
  // Inserts (roll-outs, trays, lazy susans), each at its library price, this job's own on a job.
  const insIds = INSERT_TYPES.map(t => t.id).filter(id => !onlyUsed || (U.ins[id] || {}).n);
  const insRows = insIds.map(id => { const t = insertType(id), l = insLib(id), x = (U && U.ins[id]) || null, per = t.fields.includes('n');
    return pqLibRow(cx, { label: esc(t.name), name: t.name, hint: x ? insOnNote(x.on).replace(/<[^>]+>/g, '') : '', k: 'each', lib: +l.each || 0, over: jobOver('ins', id), jref: 'pov:ins:' + id, lref: 'insp:' + id, unit: '$ each', used: x ? ct(x.n) : '', adds: x ? x.amt : '' })
      + (per ? pqLibRow(cx, { label: `${esc(t.name)}, each piece`, name: t.name + ' per piece', k: 'per', lib: +l.per || 0, over: jobOver('ins', id), jref: 'pov:ins:' + id, lref: 'insp:' + id, unit: '$ per piece' }) : ''); }).join('');
  secs.push(pqSec('drawers', 'shelf', 'Shelves, drawers and inserts', 'blue', `${pqHead(cx)}${pqSub('Shelves and drawers')}${pqAdd(cx, 'perShelf')}${pqAdd(cx, 'perFinShelf')}${pqAdd(cx, 'perDrawer')}${dbxRow()}
    ${insRows ? pqSub(`Inserts ${pqGo('inserts', 'Libraries › Inserts')}`) + insRows : ''}
    ${xworkRows(cx)}
    <div class="pq-note">Price per drawer box: ${pqGo(drawLib[0], drawLib[1])}</div>`, '', job ? sum(insIds.map(id => (U.ins[id] || {}).amt)) || null : null));
  secs.push(pqSec('panels', 'ends', 'Panels', 'teal', `${pqHead(cx)}${PANEL_CATS.map(([k]) => pqRow(cx, 'panelAdd', k, `${k} end panel`, (ps.panelAdd || {})[k] ?? 0, '$ each', 'A flat slab end panel or loose panel is its material plus this. A panel in a framed door style is priced as that door instead.')).join('')}`));
  secs.push(pqSec('fillers', 'ends', 'Fillers', 'teal', `${pqHead(cx)}${FILLER_CATS.map(([k, l]) => pqRow(cx, 'fillerAdd', k, l, (ps.fillerAdd || {})[k] ?? ((ps.adders || {}).perFiller || 0), '$ each', `Cutting and scribing to fit, on top of the filler's material and paint. ${k === 'Tall' ? 'From 60" tall.' : k === 'Wall' ? 'Starts 30" or more off the floor, or in a wall cabinet.' : 'Under 60" on the floor.'} A filler longer than its sheet (cut from a 4 x 10) takes the Tall end panel charge.`)).join('')}`));
  secs.push(pqSec('addons', 'plus', 'Other add-ons', 'rose', `${pqHead(cx)}${pqAdd(cx, 'perPull')}${pqAdd(cx, 'perLamBottom')}${pqAdd(cx, 'lamSq')}${pqAdd(cx, 'pianoFt')}${pqAdd(cx, 'lidEach')}
    ${cnt.length ? `${pqSub('Charges by count (each one in a room)')}${cnt.map(([k, l]) => pqRow(cx, 'counts', k, l, (ps.counts || {})[k] ?? '', '$ each', '', { blank: true, ph: '0' })).join('')}` : ''}`));
  const gm = (k, l) => pqRow(cx, 'groupMarkup', k, l, (ps.groupMarkup || {})[k] ?? 0, '%', 'Inside the cabinet prices.');
  // Doors and fronts: the markup, then every door style with its price per sq ft (kept on the style in Libraries › Doors).
  const dIds = S.doorStyles.filter(d => !onlyUsed || (U.doors[d.id] || {}).n).map(d => d.id);
  const doorRows = dIds.map(id => { const d = doorStyle(id), x = U && U.doors[id];
    const how = x && x.bought ? (x.bought === x.n ? 'bought, at the maker\'s price' : `${ct(x.bought)} bought at the maker's price`) : '';
    return pqLibRow(cx, { label: `${esc(d.name)}${how ? ` <span class="pq-how">${how}</span>` : ''}`, name: d.name, hint: how ? 'Bought fronts are priced by their door maker (Bywater, Lewis or the maker\'s own rate), not by this $/sq ft.' : '', k: 'rate', lib: +d.rate || 0, over: jobOver('door', id), jref: 'pov:door:' + id, lref: 'door:' + id, unit: '$ per sq ft', used: x ? `${ct(x.n)} · ${sqft(x.sq)} sq ft` : '', adds: x ? x.amt : '' }); }).join('');
  secs.push(pqSec('doors', 'door', 'Doors and fronts', 'amber', `${pqHead(cx)}${gm('doors', 'Doors and fronts markup')}${doorRows ? pqSub(`Door styles ${pqGo('doors', 'Libraries › Doors')}`) + doorRows : ''}
    <div class="pq-note">Per front, minimum and the door makers are on each door style in Libraries › Doors. Applied end panels in a door style are under Panels in the Quote.</div>`, pqSwitch(cx, 'ps-doors', ps.doors.on), job ? sum(dIds.map(id => (U.doors[id] || {}).amt)) : null));
  // Materials: waste and markup, then every sheet with its price (kept on the material in Libraries › Materials).
  const mIds = S.materials.filter(m => (m.kind || 'sheet') === 'sheet' && (!onlyUsed || (U.mats[m.id] || {}).n)).map(m => m.id);
  const matRows = mIds.map(id => { const m = mat(id), x = U && U.mats[id];
    return pqLibRow(cx, { label: `${swatch(m, 14)} ${esc(m.name)}`, name: m.name, k: 'cost', lib: matLibCost(m), over: jobOver('mat', id), jref: 'pov:mat:' + id, lref: 'mat:' + id, unit: '$ per sheet', used: x ? `${ct(x.n)} parts · ${sqft(x.sq)} sq ft` : '', adds: x && eps.materials.on ? `about ${money(x.sq * 144 * matSqIn(m, eps) * (m.noMark ? 1 : gMark(eps, 'materials')))}` : '' }); }).join('');
  secs.push(pqSec('mats', 'palette', 'Materials', 'violet', `${pqHead(cx)}${pqRow(cx, 'materials', 'waste', 'Waste', ps.materials.waste, '%', 'Each cabinet pays for the part of a sheet it uses, plus this.')}${gm('materials', 'Materials markup')}${matRows ? pqSub(`Sheets ${pqGo('materials', 'Libraries › Materials')}`) + matRows : ''}
    <div class="pq-note">"About" is the sheet price times the area cut from it, with waste and markup; drawer boxes with their own price and door parts are paid for elsewhere. Edge banding is priced per roll in Libraries › Edgebanding.</div>`, pqSwitch(cx, 'ps-mats', ps.materials.on)));
  const HWG = [['hinge', 'Hinges and plates'], ['slide', 'Drawer guides and locks'], ['pull', 'Pulls and knobs'], ['', 'Other hardware']], grpOf = n => { const k = hwKindOf(n); return HWG.some(([g]) => g === k) ? k : ''; };
  const hwAdd = n => U && U.hw[n] && eps.hardware.on ? U.hw[n] * hwItemCost(eps, n) * gMark(eps, 'hardware') : '';
  const hwHidden = onlyUsed ? hwAll.length - hwNames.length : 0;
  secs.push(pqSec('hw', 'sliders', 'Hardware', 'slate', `${pqHead(cx)}${gm('hardware', 'Hardware markup')}
    ${HWG.map(([g, l]) => { const ns = hwNames.filter(n => grpOf(n) === g); return ns.length ? pqSub(l) + ns.map(n => pqRow(cx, 'hardware.items', n, esc(n), hwItemCost(ps, n), '$ each', '', { used: U && U.hw[n] ? ct(U.hw[n]) : '', adds: hwAdd(n) })).join('') : ''; }).join('') || '<div class="pq-note">No hardware on the cabinets yet.</div>'}
    ${hwHidden ? `<div class="pq-note">${hwHidden} more hardware price${hwHidden === 1 ? '' : 's'} this job does not use. <button class="linkbtn" data-act="ps-used">Show everything</button></div>` : ''}`, pqSwitch(cx, 'ps-hw', ps.hardware.on), job ? sum(hwNames.map(n => +hwAdd(n) || 0)) : null));
  secs.push(pqSec('paint', 'palette', 'Paint and edgebanding', 'blue', `${pqHead(cx)}${pqRow(cx, 'paint', 'rate', 'Paint', paintOf(ps).rate, '$ per sq ft', 'Painted surface. 0 shows the square feet only. Which surfaces count is picked on the Quote.', { used: U && U.q.sq.total ? `${sqft(U.q.sq.total)} sq ft` : '', adds: U && U.q.sq.total ? U.q.sq.total * (+paintOf(eps).rate || 0) : '' })}
    ${pqRow(cx, 'paint', 'ebRate', 'Edgebanding, prefinished parts', paintOf(ps).ebRate, '$ per sq ft', 'Melamine and prefinished parts are not painted; they pay this instead.', { used: U && U.q.sq.eb ? `${sqft(U.q.sq.eb)} sq ft` : '', adds: U && U.q.sq.eb ? U.q.sq.eb * (+paintOf(eps).ebRate || 0) : '' })}`));
  // Countertops: the job's own $/sq ft is S.job.topSq (also on the Quote); This job only edits that same number.
  const topJob = ovTyped(S.job.topSq), topHint = 'Stone and other bought tops, by the square foot of top. Wood tops have their own price below.';
  const topRow = job ? pqLine(cx, { label: 'Countertops', hint: topHint, lv: money(topSqRate(ps)), input: ctl('job', 'topSq', topJob ? S.job.topSq : '', 'num', { label: 'Countertops, this job', blank: true, ph: String(topSqRate(ps)) }), unit: '$ per sq ft', jov: topJob, adds: U.q.topsTotal || '',
    mark: topJob ? `<button class="pq-back" data-act="pjo-reset" data-id="@topSq" title="Use the ${esc(ps.name)} price again">${icon('undo')}</button>` : '' })
    : pqRow(cx, 'topSq', 'rate', 'Countertops', topSqRate(ps), '$ per sq ft', topHint);
  const woodRow = pqRow(cx, 'topSq', 'wood', 'Wood tops', woodTopRate(ps), '$ per sq ft', 'Endgrain, live edge and wood veneer tops the shop makes, and butcher block of a wood not listed below. Not changed by the job or room countertop price.')
    + pqSub('Butcher block (Floor &amp; Decor)') + pqRow(cx, 'topSq', 'bbMk', 'Butcher block markup', bbMarkup(ps), '× cost', 'A butcher block top is priced at its wood\'s cost per sq ft times this. 3 = three times what it costs (we still cut and install it).')
    + pqRow(cx, 'topSq', 'bbLowMk', 'Low price markup', bbLowMk(ps), '× cost', 'A wood whose price at the markup above comes out under the amount below gets this markup instead: the same cutting and install for cheaper wood.')
    + pqRow(cx, 'topSq', 'bbLow', 'Low price is under', bbLowAt(ps), '$ per sq ft', 'Woods that come out under this per sq ft at the normal markup get the low price markup.')
    + BB_WOODS.map(([k, l]) => pqRow(cx, 'topSq.bb', k, `${l} cost`, bbCost(ps, k), '$ per sq ft', `What ${l.toLowerCase()} butcher block costs us per sq ft. Sells for ${money(bbRate(ps, k))} per sq ft (${+bbMkOf(ps, k).toFixed(2)}×).`)).join('')
    + pqSub('Reclaimed wood (tops and beam legs)') + pqRow(cx, 'topSq', 'rcBoard', 'Reclaimed board price', rcBoard(ps), '$ per board', `What one reclaimed board costs us (3" x 5" x 11 1/2', $265.22). A reclaimed top is priced by the whole boards it takes: its area over one board's face, rounded up, plus the spare boards below. That is ${money(rcBf(ps))} per board foot.`)
    + pqRow(cx, 'topSq', 'rcSpare', 'Spare boards', rcSpare(ps), 'boards', 'Extra boards ordered with each room\'s reclaimed top (1 to start: a spare in case one is bad).')
    + pqRow(cx, 'topSq', 'rcBeamBf', 'Reclaimed leg cost', rcBeamBf(ps), '$ per board ft', `What reclaimed leg stock costs us per board foot; the board price above unless typed (legs are two 3x5 boards glued). A 6 x 5 x 34 1/2" leg is ${+(6 * 5 * 34.5 / 144).toFixed(2)} board ft: costs ${money(rcBeamBf(ps) * 6 * 5 * 34.5 / 144)}, sells for ${money(rcBeamBf(ps) * 6 * 5 * 34.5 / 144 * rcMk(ps))}.`)
    + pqRow(cx, 'topSq', 'rcMk', 'Reclaimed wood markup', rcMk(ps), '× cost', 'Reclaimed tops (their boards) and legs (their board feet) are priced at their cost times this. 2.5 to start.');
  const sinkRow = pqRow(cx, 'topSq', 'sink', 'Sink cutout', sinkCutRate(ps), '$ each', 'Each sink cut into a countertop we sell. Shows on the Countertops section, not in the cabinet prices.');
  secs.push(pqSec('tops', 'ruler', 'Countertops and molding', 'stone', `${pqHead(cx)}${topRow}${sinkRow}${woodRow}${typeof BEAM_PX_ROWS !== 'undefined' ? pqSub('Ceiling beams') + BEAM_PX_ROWS.map(([k, l, u], i) => pqRow(cx, 'topSq', k, l, beamPx(ps, k), u, i ? '' : 'Shop-built ceiling beams by the sq ft that shows, length × (width + 2 × drop) ÷ 144: the wood\'s rate + labor + finish per sq ft, then texture per foot, closed ends and install.', !i && U && typeof beamList === 'function' && beamList().length ? { used: `${+beamList().reduce((t, b) => t + beamSqFt(b), 0).toFixed(1)} sq ft` } : {})).join('') : ''}${typeof SOF_PX_ROWS !== 'undefined' ? pqSub('Soffits') + SOF_PX_ROWS.map(([k, l, u], i) => pqRow(cx, 'topSq', k, l, sofPx(ps, k), u, i ? '' : 'Soffit boxes by the sq ft that shows (face + bottom + open ends): HDM + paint + labor per sq ft, then install per foot.', !i && U && typeof sofList === 'function' && sofList().length ? { used: `${+sofList().reduce((t, x) => t + sofSqFt(x).sf, 0).toFixed(1)} sq ft` } : {})).join('') : ''}${pqSub('Molding')}${S.moldings.map(m => pqRow(cx, 'molds', m.id, `${esc(m.name)} molding`, priceTyped((ps.molds || {})[m.id]) ? ps.molds[m.id] : moldRate(ps, m), '$ per ft', priceTyped((ps.molds || {})[m.id]) ? '' : 'No price of its own on this sheet: priced like the sheet\'s molding of the same shape until one is typed.')).join('')}`));
  const cur = jobInstaller(ps);
  const schAmt = U ? (U.q.jobLines.find(l => l.sched) || {}).amount || '' : '';
  secs.push(pqSec('labor', 'home', 'Labor and installers', 'teal', `${pqHead(cx)}${pqAdd(cx, 'scribeWall')}${pqRow(cx, '_', 'instSched', 'Install scheduling', ps.instSched, '%', 'A line of its own: this % of the job\'s installation (not countertop installation). No markup goes on installation.', { adds: schAmt })}
    ${job ? `<div class="pq-note">Installed by <b>${cur ? esc(cur.name) : 'no installer'}</b> (pick at the top of Pricing). Installer prices are the same for every job: change them in Libraries › Prices.</div>` : `<div class="pq-wide">${installersCard(ps)}</div>`}`));
  // Markup and charges, and the level's own price lines (0.64.384: anything charged per cabinet, foot, door sq ft, front,
  // drawer, shelf, room or job, or a % of the job, for one type of cabinet or all of them).
  const xAmt = i => { if (!U) return ''; const l = U.q.jobLines.find(k => k.xi === i); return l ? l.amount : ''; };
  const ex = ps.extras.map((x, i) => job ? pqRow(cx, 'extras.' + i, 'amount', `${esc(x.name)}${x.to ? ` <span class="pq-how">${esc(x.to)} only</span>` : ''}`, x.amount, extraUnit(x), '', { adds: xAmt(i) })
    : `<div class="xrow pq-wide pq-xrow">${ctl(P('extras.' + i), 'name', x.name, 'text', { label: 'Line name' })}${ctl(P('extras.' + i), 'amount', x.amount, 'num', { label: 'Amount' })}${ctl(P('extras.' + i), 'per', x.per, 'select', { label: 'Charged', options: EXTRA_PER.map(([v, l]) => ({ v, l })) })}${ctl(P('extras.' + i), 'to', x.to || '', 'select', { label: 'Applies to', options: [{ v: '', l: 'Every cabinet (not specialty)' }, { v: 'Base', l: 'Base cabinets' }, { v: 'Wall', l: 'Wall cabinets' }, { v: 'Tall', l: 'Tall cabinets' }, { v: 'Specialty', l: 'Specialty pieces' }] })}<button class="btn sm danger" data-act="ps-x-del" data-id="${i}" aria-label="Remove line">${icon('trash')}</button></div>`).join('') || '<div class="pq-note">None</div>';
  secs.push(pqSec('markup', 'tag', 'Markup and charges', 'teal', `${pqHead(cx)}${job ? '' : `<div class="pq-row pq-namerow"><span class="pq-l">Price level name</span><span class="pq-in pq-txt">${ctl('psh:' + ps.id, 'name', ps.name, 'text', { label: 'Price level name' })}</span><span class="pq-m"></span></div>`}
    ${pqRow(cx, '_', 'markup', 'Markup', ps.markup, '%', 'On what the switches below take it on (what the shop buys), after the charges below.', { adds: U ? U.q.markup || '' : '' })}
    ${markOnRow(cx, U)}
    ${volRows(cx, U)}
    ${pqSub(`Your own price lines${job ? '' : ` <button class="btn sm" data-act="ps-x-add">${icon('plus')}Add a price line</button>`}`)}${ex}
    ${job ? '' : '<div class="pq-note">A line can be charged per cabinet, per foot of cabinet, per sq ft of doors and fronts, per front, per drawer, per adjustable shelf, per room, per job or as a % of the job, for every cabinet or one type. Per-room and per-cabinet lines show on each room; per-job and % lines on the job.</div>'}
    ${!job && cnt.length ? `<label class="checkrow pq-wide">${ctl('psh:' + ps.id, 'hideZero', !!ps.hideZero, 'bool', { label: 'Hide lines that come to $0' })} Hide lines that come to $0 on the quote</label>` : ''}`));
  const payT = (ps.payments || []).reduce((a, x) => a + (+x.pct || 0), 0);
  secs.push(pqSec('pay', 'list', 'Payment schedule', 'rose', (ps.payments || []).map((x, i) => job ? pqRow(cx, 'payments.' + i, 'pct', esc(x.name), x.pct, '%')
    : `<div class="xrow pay pq-wide">${ctl(P('payments.' + i), 'name', x.name, 'text', { label: 'Payment' })}${ctl(P('payments.' + i), 'pct', x.pct, 'num', { label: 'Percent of total' })}<button class="btn sm danger" data-act="ps-pay-del" data-id="${i}" aria-label="Remove payment">${icon('trash')}</button></div>`).join('') || '<div class="pq-note">None</div>',
    `<span class="pq-shop"${payT !== 100 ? ' style="color:var(--danger,#c62828)"' : ''}>Adds up to ${payT}%</span>${job ? '' : `<button class="btn sm" data-act="ps-pay-add">${icon('plus')}Add payment</button>`}`));
  // The list down the left jumps to each part of the one long list, with how many prices it has (and this job's own).
  const ids = secs.map(h => /data-cat="(\w+)"/.exec(h)[1]);
  const nIn = h => (h.match(/class="pq-row(?! pq-hd)|class="pq-srow|class="xrow/g) || []).length, nJob = h => (h.match(/class="pq-row[^"]*\bjov|class="pq-in jov/g) || []).length;
  const groups = [...new Set(PRICE_SECS.map(x => x[3]))];
  const nav = `<nav class="pq-nav" aria-label="Price categories"><input type="search" class="pq-find" placeholder="Find a price" aria-label="Find a price" value="${esc(ui.psFindQ || '')}">${groups.map(g => `<div class="pq-navh">${g}</div>${PRICE_SECS.filter(x => x[3] === g && ids.includes(x[0])).map(([k, l, ic]) => { const h = secs[ids.indexOf(k)], n = nIn(h), j = nJob(h);
    return `<button class="pq-cat-b" data-act="ps-cat" data-id="${k}">${icon(ic)}<span>${l}</span>${j ? `<b class="pq-n" title="This job's own prices">${j}</b>` : n ? `<em>${n}</em>` : ''}</button>`; }).join('')}`).join('')}</nav>`;
  return `${head}<div class="pq-layout ${job ? 'pq-job' : 'pq-lib'}">${nav}<div class="pq-pane">${secs.join('')}<div class="pq-none">No price matches that search.</div></div></div>`;
}
// How a price line is charged (ps.extras[].per), and its unit on Edit prices.
const EXTRA_PER = [['cabinet', 'Per cabinet'], ['ft', 'Per foot of cabinet'], ['doorsq', 'Per sq ft of doors and fronts'], ['front', 'Per door or drawer front'], ['drawer', 'Per drawer'], ['shelf', 'Per adjustable shelf'], ['room', 'Per room'], ['job', 'Per job'], ['pct', '% of the job']];
const extraUnit = x => x.per === 'pct' ? '% of the job' : ({ job: '$ per job', room: '$ per room', cabinet: '$ per cabinet', ft: '$ per ft', doorsq: '$ per sq ft of fronts', front: '$ per front', drawer: '$ per drawer', shelf: '$ per shelf' })[x.per] || '$';
// What this job uses from the door, insert and material libraries, at the library's price, with a box to change it for this job.
function libUsage(ps) {
  let N = 1; // 0.64.138: a room standing for N the same uses N times as much
  const doors = {}, ins = {}, mats = {}, add = (o, id, sq, n = 1) => { const u = o[id] = o[id] || { n: 0, sq: 0 }; u.n += n * N; u.sq += sq * N; };
  S.rooms.forEach(r => withRoom(r, () => { N = roomN(r);
    S.cabinets.forEach(c => {
      try { computeFronts(c).forEach(f => { if (f.type !== 'open') add(doors, frontStyle(c, f).ds.id, (f.x1 - f.x0) * (f.z1 - f.z0) / 144); }); } catch (_) {}
      const b = buildParts(c);
      (b.buyPanels || []).forEach(pt => add(doors, pt.ds.id, pt.L * pt.W * pt.qty / 144, pt.qty));
      b.parts.forEach(pt => { if (pt.cabId !== c.id) return; if (pt.kind === 'applied') add(doors, panelDoor(c).id, pt.L * pt.W * pt.qty / 144, pt.qty); if (pt.mat && !(ps.doors.on && (FRONT_KINDS.includes(pt.kind) || pt.kind === 'applied'))) add(mats, pt.mat, pt.L * pt.W * pt.qty / 144, pt.qty); });
      // 0.64.95 (Ayden 2026-11-30): each insert line says which cabinets it is on (#104) and which product it is.
      (c.inserts || []).forEach(it => { const id = insertType(it.type).id; add(ins, id, 0); const x = it.item && typeof intItem === 'function' && intItem(it.item), nm = (x && x.name) || it.name || insertType(it.type).name; (ins[id].on = ins[id].on || []).push({ lbl: (typeof LBL !== 'undefined' && LBL[c.id]) || c.name || '', nm }); });
    });
    (S.shapes || []).forEach(s => { const bx = shapeBox(s.pts || []); const sm = shapeMatId(s); if (sm) add(mats, sm, bx.w * bx.h / 144); });
  }));
  return { doors, ins, mats };
}
// "Corbel on #104, #105 · Utensil on #107": the products of one insert kind and the cabinets they are on.
function insOnNote(on) {
  const by = new Map(); (on || []).forEach(o => { const a = by.get(o.nm) || []; if (o.lbl && !a.includes(o.lbl)) a.push(o.lbl); by.set(o.nm, a); });
  return [...by].map(([nm, l]) => `${esc(nm)}${l.length ? ' on ' + esc(l.join(', ')) : ''}`).join(' · ');
}
// Resolves a price sheet ref: psh:<id> is the sheet, pshp:<id>:<a.b.c> an object inside it (made if missing).
function priceRef(ref) {
  const [k, id, path] = ref.split(':');
  // inst:<id> is an installer, instp:<id>:rates its prices.
  if (k === 'inst' || k === 'instp') { const i = INSTALLERS.find(x => x.id === id); if (!i) return null; return k === 'inst' ? i : path.split('.').reduce((o, key) => o && (o[key] = o[key] || {}), i); }
  const ps = PRICES.find(p => p.id === id); if (!ps) return null;
  if (k === 'psh') return ps;
  return path.split('.').reduce((o, key) => o && (o[key] = o[key] || {}), ps);
}
function priceAction(a, id) {
  const onLib = ui.tab === 'prices', ps = onLib ? libSheet() : priceSheet();
  // On Libraries › Prices a new or copied level is the one shown there; the job keeps its own pick.
  const showSheet = n => { if (onLib) ui.libPs = n.id; else { S.job.priceSheet = n.id; save(); } };
  // 0.64.181: what changes a level for every job is only done in Libraries › Prices; on a job it is the job's own.
  if (!onLib && ['ps-del', 'ps-doors', 'ps-mats', 'ps-hw', 'ps-x-add', 'ps-x-del', 'ps-pay-add', 'ps-pay-del', 'ps-inst-iadd', 'ps-inst-idel', 'ps-inst-def', 'ps-inst-del'].includes(a)) { flash('That changes every job: do it in Libraries › Prices.'); return; }
  if (!onLib && a === 'ps-mark') { const nw = !markOn(jobSheet(ps), id); jobPriceSet('pshp:' + ps.id + ':markOn', id, nw === markOn(ps, id) ? '' : nw ? 1 : 0); return; }
  if (!onLib && a === 'ps-paint') { const cur = !!paintOf(jobSheet(ps))[id]; jobPriceSet('pshp:' + ps.id + ':paint', id, cur ? 0 : 1); return; }
  if (!onLib && priceLock() && ['pjo-reset', 'pjo-lib', 'pov-clear'].includes(a)) { flash('This job\'s prices are locked. Unlock them first.'); return; }
  switch (a) {
    case 'ps-lock': lockJobPrices(); return;
    case 'ps-unlock': unlockJobPrices(); return;
    case 'ps-golib': ui.libPs = id; goTab('prices'); return;
    // 0.64.384: every category is on the one list; the list down the left jumps to it.
    case 'ps-cat': { const el = document.querySelector(`#tab-${onLib ? 'prices' : 'pricing'} #ps-${id}`); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    case 'ps-used': ui.psUsed = ui.psUsed === false; renderPricing(); return;
    // This job's own price for a library item (door style, sheet, insert) back to the library's: pov:<g>:<id> field.
    case 'pjo-lib': { const j = id.lastIndexOf('|'), [g, iid] = id.slice(0, j).split(':'), k = id.slice(j + 1);
      mutate(() => { const o = ((S.job.priceOver || {})[g] || {})[iid]; if (o) { delete o[k]; if (!Object.keys(o).length) delete S.job.priceOver[g][iid]; } }); return; }
    case 'ps-lib': ui.libPs = id; ui.psConfirm = false; renderPricing(); return;
    case 'ps-go': if (id === 'inserts') ui.insView = 'prices'; goTab(id); return;
    case 'quote-top-own': topOwnClear(); flash('Every top uses the job countertop price'); return;
    case 'pjo-reset': {
      if (id === '@topSq') { mutate(() => { delete S.job.topSq; }); return; }
      const j = id.lastIndexOf('|'), gp = id.slice(0, j), k = id.slice(j + 1);
      mutate(() => { const sh = (S.job.priceOver || {}).sheet || {}; if (sh[gp]) { delete sh[gp][k]; if (!Object.keys(sh[gp]).length) delete sh[gp]; } });
      return;
    }
    case 'price-view': ui.priceView = id; break;
    case 'prx-fold': { const r = { id }; setRoomShut(r, !roomShut(r)); renderPricing(); return; }
    case 'prx-copy-rooms': { const q = priceJob(ps), ai = roomsAllIn(q), m2 = v => (Math.round(v * 100) / 100).toFixed(2);
      const t = [...ai.map(x => `${x.R.name}\t${m2(x.price)}`), ...(topRooms(q).length ? [`Countertops\t${m2(q.topsTotal)}`] : []), ...(q.tax ? [`Tax ${+ps.tax || 0}%\t${m2(taxShown(q))}`] : []), `${q.adds.length ? 'Bid total' : 'Total'}\t${m2(q.total)}`, ...(q.adds.length ? ['', 'Additions (not in the bid total)', ...q.adds.map(A => `${A.name}\t${m2(A.price)}`), ...q.adds.filter(A => A.tops && A.tops.length).map(A => `${A.name} countertops\t${m2(A.topsTotal)}`), `Additions total\t${m2(q.addsTotal)}`, `Bid with additions\t${m2(q.withAdds)}`] : [])].join('\n');
      try { navigator.clipboard.writeText(t).then(() => flash(`Copied ${ai.length} room prices${q.adds.length ? ` and ${q.adds.length} addition${q.adds.length === 1 ? '' : 's'}` : ''}`), () => flash('Could not copy')); } catch (_) { flash('Could not copy'); } return; }
    // 0.64.147: a finished job's actual shop hours against the estimate (before tuning), kept on the price sheet's profit settings.
    case 'ps-pfcal': { const sh = jobSheet(ps), act = +S.job.shopHours; if (!(act > 0)) return; const P = profitOf(sh, priceJob(ps)), pf = ps.profit || (ps.profit = {}), cal = pf.cal || (pf.cal = {});
      cal[S.job.id || S.job.name] = { name: S.job.name, est: Math.round((P.raw - P.save) * 10) / 10, act }; savePrices(); flash(`${S.job.name}: ${Math.round(act)} actual hours saved`); renderPricing(); return; }
    case 'ps-pfcal-del': { const cal = (ps.profit || {}).cal; if (cal) { delete cal[id]; savePrices(); } renderPricing(); return; }
    case 'prx-parts': ui.prxParts = !prxParts(); try { localStorage.setItem(KEY + '.prxparts', ui.prxParts ? '1' : '0'); } catch (_) {} renderPricing(); return;
    case 'prx-apart': ui.prxApart = !prxApart(); try { localStorage.setItem(PRX_APART_KEY(), ui.prxApart ? '1' : '0'); } catch (_) {} renderPricing(); return;
    case 'prx-fold-all': S.rooms.forEach(r => { setRoomShut(r, id === 'shut'); setRoomShut({ id: r.id + ':add' }, id === 'shut'); }); renderPricing(); return;
    // 0.64.545: the left list picks which part of the quote shows; a cabinet line picks the line for the panel on the right.
    case 'prx-pick': ui.prxPick = ui.prxPick === id ? null : id; renderPricing(); return;
    case 'prx-acc': { const o = prxAccOpen(); if (o[id]) delete o[id]; else o[id] = 1; renderPricing(); return; }
    case 'prx-jump': { const k = { job: 'check', 'room-sum': 'sum', 'room-tops': 'tops', 'room-hw': 'hw', 'room-paint': 'hw' }[id] || id; prxAccOpen()[k] = 1; ui.priceView = 'quote'; renderPricing(); const el = document.getElementById('prx-acc-' + k); if (el) el.scrollIntoView({ block: 'start' }); return; }
    case 'ps-new-pick': ui.psNew = !ui.psNew; renderPricing(); return;
    case 'ps-new-x': ui.psNew = false; renderPricing(); return;
    case 'ps-new': { ui.psNew = false;
      // One price per foot starts at what this job comes to per foot of each type on its own level (everything in).
      const ft = id === 'ft' ? Object.fromEntries(priceJob(priceSheet()).perFt.filter(x => x.ft > 0).map(x => [x.cat, x.rate])) : null;
      const n = id === 'blank' || id === 'ft' ? blankLevel(id === 'ft' ? 'Price per foot' : 'My prices', ft) : defaultPriceSheet('New price sheet');
      PRICES.push(n); showSheet(n); ui.priceView = 'edit'; break; }
    case 'ps-dup': { ui.psNew = false; const n = { ...clone(ps), id: uid('ps'), name: ps.name + ' copy' }; PRICES.push(n); showSheet(n); break; }
    case 'ps-del': if (!ui.psConfirm) { ui.psConfirm = true; renderPricing(); return; } ui.psConfirm = false; PRICES = PRICES.filter(p => p !== ps);
      if (!onLib || S.job.priceSheet === ps.id || !PRICES.some(p => p.id === S.job.priceSheet)) { S.job.priceSheet = PRICES[0].id; save(); } if (onLib) ui.libPs = PRICES[0].id; break;
    case 'ps-doors': ps.doors.on = !ps.doors.on; break;
    case 'ps-mats': ps.materials.on = !ps.materials.on; break;
    case 'ps-hw': ps.hardware.on = !ps.hardware.on; break;
    case 'ps-prod': ui.psProd = !ui.psProd; renderPricing(); return;
    case 'ps-paint': { const po = paintOf(ps); po[id] = !po[id]; break; }
    case 'ps-mark': { const on = markOn(ps, id); ps.markOn = ps.markOn && typeof ps.markOn === 'object' ? ps.markOn : markDefaults(); ps.markOn[id] = on ? 0 : 1; break; }
    case 'ps-export': saveFile(new Blob([JSON.stringify({ cabinetDesignerPriceSheet: 1, sheet: ps }, null, 2)], { type: 'application/json' }), `${fileSafe(ps.name)} price sheet.json`, 'Cabinet Designer/Price sheets'); return;
    case 'quote-print': showQuoteSheet(); return;
    case 'quote-inst-off': setJobInstall(false); return;
    case 'quote-inst-on': setJobInstall(true); return;
    case 'ps-inst-open': ui.instOpen = ui.instOpen === id ? null : id; renderPricing(); return;
    case 'ps-inst-iadd': { const i = INSTALLERS.find(x => x.id === id); if (i) (i.items = i.items || []).push({ per: 'base', amount: 0 }); break; }
    case 'ps-inst-idel': { const [iid, j] = id.split(':'), i = INSTALLERS.find(x => x.id === iid); if (i && i.items) i.items.splice(+j, 1); break; }
    case 'ps-inst-add': { const n = blankInstaller('New installer'); INSTALLERS.push(n); ui.instConfirm = null; savePrices(); renderPricing(); instFocus(n.id); return; }
    // The default is what every job with no pick uses, so sheets stop pointing at the installer their old prices went to.
    case 'ps-inst-def': INSTALLERS.forEach(i => { if (i.id === id) i.def = true; else delete i.def; }); PRICES.forEach(p => { delete p.instBy; }); ui.instConfirm = null; break;
    case 'ps-inst-del': {
      if (INSTALLERS.length < 2) return;
      if (ui.instConfirm !== id) { ui.instConfirm = id; renderPricing(); return; }
      ui.instConfirm = null; const was = INSTALLERS.find(i => i.id === id); INSTALLERS = INSTALLERS.filter(i => i.id !== id);
      if (was && was.def) INSTALLERS[0].def = true;
      PRICES.forEach(p => { if (p.instBy === id) delete p.instBy; });
      if (S.job.installer === id) mutate(() => { delete S.job.installer; });
      flash(`Deleted ${was ? was.name : 'installer'}`); break;
    }
    case 'qs-print': window.print(); return;
    case 'qs-save': saveFile(new Blob([quoteFile(ps)], { type: 'text/html' }), `${fileSafe(S.job.name) || 'job'} quote.html`, 'Cabinet Designer', 'plans'); return;
    case 'qs-close': closeQuoteSheet(); return;
    case 'qs-detail': ui.qsDetail = !ui.qsDetail; showQuoteSheet(); return;
    case 'qs-break': ui.qsBreak = !ui.qsBreak; showQuoteSheet(); return;
    case 'qs-paint': ui.qsPaint = ui.qsPaint === false; showQuoteSheet(); return;
    case 'pov-clear': mutate(() => { delete S.job.priceOver; delete S.job.topSq; }); flash('This job uses the shop prices again'); return;
    case 'ps-x-add': ps.extras.push({ name: 'New price line', amount: 0, per: 'job' }); break;
    case 'ps-x-del': ps.extras.splice(+id, 1); break;
    case 'ps-pay-add': (ps.payments = ps.payments || []).push({ name: 'Payment', pct: 0 }); break;
    case 'ps-pay-del': (ps.payments || []).splice(+id, 1); break;
    case 'quote-copy': { const t = quoteCSV(ps); try { navigator.clipboard.writeText(t).then(() => flash('Quote copied'), () => flash('Could not copy')); } catch (_) { flash('Could not copy'); } return; }
    case 'quote-save': saveFile(new Blob([quoteCSV(ps)], { type: 'text/csv' }), `${S.job.name.replace(/[^\w -]/g, '') || 'job'} quote.csv`, 'Cabinet Designer', 'plans'); return;
  }
  if (a !== 'price-view' && a !== 'ps-del') ui.psConfirm = false;
  savePrices(); renderPricing();
}

/* ---------- Saving sheets and quotes as files ---------- */
const fileSafe = n => String(n || '').replace(/[^\w -]/g, '').trim();
// Saves to Files in the hub, or downloads outside it. With a kind ('plans', 'render', 'files') and a job open, the file
// goes in the job's own folder (saveToJob, 0.64.167); without a kind (shop files like price sheets) it goes to folder.
function saveFile(blob, name, folder, kind) {
  if (inHub()) {
    const f = new File([blob], name, { type: blob.type });
    return (kind && typeof saveToJob === 'function' ? saveToJob(f, kind, folder) : hubSaveOver(f, folder).then(() => `Files › ${folder.split('/').join(' › ')}`))
      .then(w => flash(`Saved to ${w}`), e => flash('Could not save: ' + e.message));
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000); flash('Downloaded ' + name);
}
// Opens a price sheet file as a new sheet, so it never overwrites one you already have.
// 0.64.391: a quote CSV opened here (it is the Quote, not a price level) opens as a saved quote (openQuoteFile, quoteimp.js).
function importPriceSheet(file) {
  file.text().then(t => {
    if (typeof isQuoteCsv === 'function' && isQuoteCsv(t)) return openQuoteFile(file);
    const d = JSON.parse(t), sh = d && (d.sheet || d);
    if (!sh || typeof sh !== 'object' || !sh.cab || !sh.doors) throw new Error('not a Cabinet Designer price sheet');
    const base = defaultPriceSheet(), n = { ...base, ...sh, id: uid('ps'), name: String(sh.name || 'Price sheet') + (PRICES.some(p => p.name === sh.name) ? ' (opened)' : '') };
    ['cab', 'adders', 'doors', 'materials', 'hardware', 'paint'].forEach(k => { n[k] = { ...base[k], ...(sh[k] || {}) }; });
    if (!sh.mzk) { delete n.mzk; ['groupMarkup', 'install', 'payments'].forEach(k => { if (!(k in sh)) delete n[k]; }); n.extras = sh.extras || []; ensureMzk(n); }
    // A sheet file from before installers: its install prices go to the installer that has them (or a new one).
    if (n.instBy && !INSTALLERS.some(i => i.id === n.instBy)) delete n.instBy;
    takeInstall(n);
    PRICES.push(n); S.job.priceSheet = n.id; save(); savePrices(); renderPricing(); flash(`Opened ${n.name}`);
  }).catch(e => flash('Could not open that file: ' + e.message));
}

/* ---------- Printable quote ---------- */
// Black on white, letter size. The same page is printed, and saved as a file you can open and print later.
const QUOTE_CSS = `
.qpage{background:#fff;color:#000;font:10.5pt/1.35 "Helvetica Neue",Arial,sans-serif;width:8.5in;max-width:100%;margin:0 auto;padding:.5in;box-sizing:border-box}
.qpage *{color:#000}
.qp-head{display:flex;justify-content:space-between;gap:24px;border-bottom:2pt solid #000;padding-bottom:10px;margin-bottom:14px}
.qp-head h1{font-size:22pt;margin:0 0 2px;letter-spacing:.02em}
.qp-job{font-size:13pt;font-weight:700}
.qp-meta{text-align:right;font-size:9.5pt}
.qp-meta div,.qp-head .qp-sub{margin-top:2px}
.qpage h2{font-size:12pt;margin:16px 0 4px;padding-bottom:2px;border-bottom:1pt solid #000}
.qpage table{width:100%;border-collapse:collapse;margin:0 0 4px}
.qpage th{font-size:8.5pt;text-transform:uppercase;letter-spacing:.04em;text-align:left;border-bottom:1pt solid #000;padding:3px 5px}
.qpage td{padding:3px 5px;border-bottom:.5pt solid #999;vertical-align:top}
.qpage .r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.qpage .tag{font-weight:700;white-space:nowrap}
.qpage tr.line td{font-style:italic}
.qpage tfoot td{border-bottom:0;border-top:1pt solid #000;font-weight:700}
.qp-totals{width:3.6in;margin:14px 0 0 auto}
.qp-totals td{border-bottom:.5pt solid #999}
.qp-totals tr.grand td{font-size:13pt;font-weight:700;border-top:2pt solid #000;border-bottom:0;padding-top:6px}
.qp-totals.wi-pgrp{width:100%;margin-top:18px;border:2pt solid #000}.wi-pgrp th{font-size:10pt;padding:5px 8px}.wi-pgrp td{padding:6px 8px;vertical-align:middle}
.wi-pgn{font-size:12.5pt}.wi-pgs{font-size:8.5pt;color:#444;margin-top:1px}.wi-pgt{font-size:13pt}.qp-totals.wi-pone{width:4.6in;font-size:9.5pt;margin:12px 0 0 auto}
.qp-totals .bd-what{font-size:8.5pt;color:#444;font-weight:400}.qp-totals tr.qp-sub td{border-bottom:1pt solid #000;padding:0}
.qp-side{width:4.2in;max-width:100%}
.qp-notes{margin-top:16px;white-space:pre-wrap;font-size:9.5pt}
.qp-addh{margin-top:22px;border-top:2pt solid #000;padding-top:4px}.qp-addh h2{font-size:15pt;border:0;margin:4px 0 0}
.bd-what{font-size:8.5pt;color:#444;margin-top:1px}.qp-bd tfoot td{border-top:1pt solid #000}
.qp-foot{margin-top:24px;font-size:8.5pt;border-top:.5pt solid #999;padding-top:6px}
.qpage tr,.qp-totals,.qp-side{page-break-inside:avoid;break-inside:avoid}
.qpage thead{display:table-header-group}
@page{size:letter;margin:.5in}
@media screen and (max-width:760px){.qpage{padding:16px;font-size:9.5pt}.qp-head{flex-direction:column;gap:6px}.qp-meta{text-align:left}.qp-totals,.qp-side{width:100%}}
@media print{.qpage{width:auto;padding:0;margin:0}}`;
// Two copies. The customer copy (the default) shows what each cabinet costs and what the painting costs, and nothing
// that gives away how the price is built: no per foot prices, no markup, no percentage charges, no sheet name.
// Markup and the percentage charges are spread into every price so the lines still add up to the total.
// The shop copy (Shop copy on) shows the full breakdown.
// The customer copy drops a line's working, like "(16.25 ft × $40.00)", and keeps what it is.
const lineName = n => String(n).replace(/\s*\([^()]*×[^()]*\)/g, '');
function quoteDoc(ps, detail, showPaint) {
  ps = jobSheet(ps);
  const q = priceJob(ps), po = paintOf(ps), date = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  const jl = q.jobLines.reduce((a, l) => a + (+l.amount || 0), 0), base = q.sub - jl;
  const f0 = detail ? 1 : base > 0 ? (q.sub + q.markup) / base : 1;
  const paintOn = !detail && +po.rate > 0, paintOf_ = k => paintOn ? (+k.paint || 0) : 0;
  const cols = detail ? [['box', 'Cabinet'], ...(ps.doors.on ? [['doors', 'Fronts']] : []), ['extras', 'Inserts'], ['ends', 'Panels'], ...(ps.hardware.on ? [['hardware', 'Hardware']] : []), ...(ps.materials.on ? [['materials', 'Materials']] : [])] : [];
  const sqCol = detail && showPaint;
  const types = q.perFt.filter(t => t.n), span = 3 + cols.length + (sqCol ? 1 : 0);
  // 0.64.117: room totals are their all-in share in whole cents, so they add up to the subtotal exactly.
  const ai = new Map(roomsAllIn(q).map(x => [x.R, x.price]));
  // 0.64.156: an addition is priced like a room, with its own factor (the bid's charges and markup) and price.
  const room = R => { const rp = R.cabs.reduce((a, k) => a + paintOf_(k), 0), f = R.add ? (detail ? 1 : R.factor) : f0, mm = v => money(v * f);
    // Customer copy: the rows are rounded together so they add up to the room's price (roomRowsCents).
    const rc = detail ? null : roomRowsCents([...R.cabs.map(k => (k.total - paintOf_(k)) * f), ...(rp ? [rp * f] : []), ...R.lines.map(l => l.amount * f)], R.add ? R.price : ai.get(R));
    const rv = (i, v) => rc ? money(rc[i]) : mm(v), nC = R.cabs.length, nP = rp ? 1 : 0;
    return `<section><h2>${esc(R.name)}</h2>${R.n > 1 ? `<div class="qp-sub">${R.n} rooms the same. Prices below are for all ${R.n}.</div>` : ''}<table><thead><tr><th>#</th><th>Cabinet</th><th>Size (W × H × D)</th>${cols.map(([, l]) => `<th class="r">${l}</th>`).join('')}${sqCol ? '<th class="r">Paint sq ft</th>' : ''}<th class="r">Price</th></tr></thead><tbody>
    ${R.cabs.map((k, ki) => `<tr><td class="tag">${esc(k.label)}</td><td>${esc(k.c.name)}${k.n > 1 ? ` × ${k.n}` : ''}</td><td>${fmtLen(k.c.w)} × ${fmtLen(k.c.h)} × ${fmtLen(k.c.d)}</td>${cols.map(([c]) => `<td class="r">${money(k[c])}</td>`).join('')}${sqCol ? `<td class="r">${sqft(k.sq.total)}</td>` : ''}<td class="r">${rv(ki, k.total - paintOf_(k))}</td></tr>`).join('') || `<tr><td colspan="${span + 1}">No cabinets</td></tr>`}
    ${rp ? `<tr class="line"><td></td><td colspan="${span - 1}">Painting</td><td class="r">${rv(nC, rp)}</td></tr>` : ''}
    ${R.lines.map((l, li) => `<tr class="line"><td></td><td colspan="${span - 1}">${esc(detail ? l.name : lineName(l.name))}</td><td class="r">${rv(nC + nP + li, l.amount)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="${span}">${esc(R.name)} total${sqCol && R.sq.total ? ` (includes ${sqft(R.sq.total)} sq ft paint)` : ''}</td><td class="r">${detail ? money(R.total) : money(R.add ? R.price : ai.get(R))}</td></tr>${R.add && detail && Math.abs(R.share) >= 0.005 ? `<tr><td colspan="${span}">Charges and markup</td><td class="r">${money(R.share)}</td></tr><tr><td colspan="${span}">${esc(R.name)} price</td><td class="r">${money(R.price)}</td></tr>` : ''}${R.add && R.tops && R.tops.length ? `${R.tops.map(l => `<tr><td colspan="${span}">${esc(detail ? l.name : lineName(l.name))}</td><td class="r">${money(l.amount)}</td></tr>`).join('')}<tr><td colspan="${span}">${esc(R.name)} with countertops</td><td class="r">${money(R.grand)}</td></tr>` : ''}</tfoot></table></section>`; };
  const paint = sqCol ? `<section class="qp-side"><h2>Paint</h2><table><tbody>${PAINT_PARTS.filter(([k]) => po[k]).map(([k, l]) => `<tr><td>${l}${k === 'fronts' && po.bothSides ? ' (both faces)' : ''}</td><td class="r">${sqft(q.sq[k])} sq ft</td></tr>`).join('')}</tbody>
    <tfoot><tr><td>Total painted surface</td><td class="r">${sqft(q.sq.total)} sq ft</td></tr></tfoot></table></section>` : '';
  // 0.64.135: countertops are their own section after the rooms, and their own line between the subtotal and the tax.
  // 0.64.419 (Ayden 2026-12-15: "i dont like the countertops"): no Countertops section; the one line says what they are.
  // The shop copy keeps the section with each line's working.
  const TR = topRooms(q), topsWhat = TR.map(R => `${R.name}: ${R.tops.map(l => lineName(l.name)).join(', ')}`).join('; ');
  const topsT = TR.length ? `<tr><td>Countertops${!detail && topsWhat ? `<div class="bd-what">${esc(topsWhat)}</div>` : ''}</td><td class="r">${money(q.topsTotal)}</td></tr>` : '';
  const topsSec = TR.length && detail ? `<section><h2>Countertops</h2><table><thead><tr><th>Room</th><th>Countertops</th><th class="r">Price</th></tr></thead><tbody>
    ${TR.map(R => R.tops.map((l, i) => `<tr><td>${i ? '' : esc(R.name)}</td><td>${esc(l.name)}</td><td class="r">${money(l.amount)}</td></tr>`).join('')).join('')}</tbody>
    <tfoot><tr><td colspan="2">Countertops total</td><td class="r">${money(q.topsTotal)}</td></tr></tfoot></table></section>` : '';
  // 0.64.296: Breakdown (customer copy only): no cabinet prices, the job by what the money is for, charges spread in.
  const bdOn = !detail && !!ui.qsBreak, bdSec = bdOn ? `${q.rooms.length > 1 ? `<section><h2>Rooms</h2><table><thead><tr><th>Room</th><th class="r">Price</th></tr></thead><tbody>${q.rooms.map(R => `<tr><td>${esc(R.name)}${R.n > 1 ? ` (${R.n} the same, ${money(ai.get(R) / R.n)} each)` : ''}</td><td class="r">${money(ai.get(R))}</td></tr>`).join('')}</tbody></table></section>` : ''}<section><h2>Price breakdown</h2>${breakdownTable(priceBreakdown(ps, q, q.rooms, q.sub + q.markup), 'qp-bd', '')}</section>` : '';
  const totals = detail ? `${q.jobLines.map(l => `<tr><td>${esc(l.name)}</td><td class="r">${money(l.amount)}</td></tr>`).join('')}
    <tr><td>Subtotal</td><td class="r">${money(q.sub)}</td></tr>${q.markup ? `<tr><td>Markup ${ps.markup}%</td><td class="r">${money(q.markup)}</td></tr>` : ''}${topsT}`
    : `${!bdOn && q.rooms.length > 1 ? `${q.rooms.map(R => `<tr><td>${esc(R.name)}${R.n > 1 ? ` (${R.n} the same, ${money(ai.get(R) / R.n)} each)` : ''}</td><td class="r">${money(ai.get(R))}</td></tr>`).join('')}<tr class="qp-sub"><td colspan="2"></td></tr>` : ''}<tr><td>${TR.length ? 'Cabinets subtotal' : 'Subtotal'}</td><td class="r">${money(q.sub + q.markup)}</td></tr>${topsT}`;
  return `<div class="qpage">
  <header class="qp-head"><div><h1>${detail ? 'Quote, shop copy' : 'Quote'}</h1><div class="qp-job">${esc(S.job.name)}</div>${S.job.customer ? `<div class="qp-sub">For ${esc(S.job.customer)}</div>` : ''}</div>
    <div class="qp-meta"><div>${date}</div><div>${q.rooms.reduce((a, R) => a + R.cabs.length * (R.n || 1), 0)} cabinets, ${q.rooms.reduce((a, R) => a + (R.n || 1), 0)} ${q.rooms.reduce((a, R) => a + (R.n || 1), 0) === 1 ? 'room' : 'rooms'}</div></div></header>
  ${bdOn ? bdSec : q.rooms.map(room).join('')}${topsSec}
  <table class="qp-totals"><tbody>${totals}${q.tax ? `<tr><td>Tax ${ps.tax}%</td><td class="r">${money(detail ? q.tax : taxShown(q))}</td></tr>` : ''}
    <tr class="grand"><td>${q.adds.length ? 'Bid total' : 'Total'}</td><td class="r">${money(q.total)}</td></tr></tbody></table>
  ${typeof whatIfPrintTables === 'function' ? whatIfPrintTables(ps, q, 'qp-totals qp-wi') : ''}
  ${q.payments.length ? `<table class="qp-totals"><thead><tr><th>Payment schedule</th><th class="r">Amount</th></tr></thead><tbody>${q.payments.map(x => `<tr><td>${esc(x.name)} (${x.pct}%)</td><td class="r">${money(x.amount)}</td></tr>`).join('')}</tbody></table>` : ''}
  ${q.adds.length ? `<div class="qp-addh"><h2>Additions</h2><div class="qp-sub">Optional work, priced on its own and not included in the total above.</div></div>${bdOn ? '' : q.adds.map(room).join('')}
  <table class="qp-totals"><thead><tr><th>Additions</th><th class="r">Price</th></tr></thead><tbody>${q.adds.map(A => `<tr><td>${esc(A.name)}</td><td class="r">${money(A.grand)}</td></tr>`).join('')}
    <tr><td>Additions total</td><td class="r">${money(q.addsTotal)}</td></tr><tr class="grand"><td>Total with all additions</td><td class="r">${money(q.withAdds)}</td></tr></tbody></table>` : ''}
  ${detail && types.length ? `<section class="qp-side"><h2>Price per foot</h2><table><thead><tr><th>Type</th><th class="r">Linear ft</th><th class="r">Total</th><th class="r">Per ft</th></tr></thead><tbody>
    ${types.map(t => `<tr><td>${t.name}</td><td class="r">${ftLen(t.ft)}</td><td class="r">${money(t.total)}</td><td class="r">${money(t.rate)}</td></tr>`).join('')}</tbody></table></section>` : ''}
  ${paint}
  ${S.job.notes ? `<div class="qp-notes"><b>Notes</b>\n${esc(S.job.notes)}</div>` : ''}
  <div class="qp-foot">${detail ? `Shop copy, not for the customer. Prices from ${esc(ps.name)}. ` : ''}Sizes are width × height × depth in inches.</div></div>`;
}
const quoteOpts = () => [!!ui.qsDetail, ui.qsPaint !== false];
function quoteFile(ps) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(S.job.name)} quote</title><style>body{margin:0;background:#fff}${QUOTE_CSS}</style></head><body>${quoteDoc(ps, ...quoteOpts())}</body></html>`;
}
function showQuoteSheet() {
  let st = $('#quotecss'); if (!st) { st = document.createElement('style'); st.id = 'quotecss'; st.textContent = QUOTE_CSS; document.head.appendChild(st); }
  const [detail, paint] = quoteOpts(), el = $('#quotesheet');
  el.innerHTML = `<div class="lbbar"><b>Quote for ${esc(S.job.name)}</b><span class="note">Letter size, black on white. Print it, or pick Save as PDF in the print window.</span>
    <div class="row-actions">${toggleBtn('qs-detail', detail, detail ? 'Shop copy, full breakdown' : 'Show the shop copy')}${detail ? toggleBtn('qs-paint', paint, 'Paint sq ft') : toggleBtn('qs-break', !!ui.qsBreak, 'Breakdown, no cabinet prices')}<button class="btn primary" data-act="qs-print">${icon('print')}Print</button><button class="btn" data-act="qs-save">${icon('download')}Save quote file</button><button class="btn" data-act="qs-close">Close</button></div>${typeof overlapsNote === 'function' ? overlapsNote() : ''}</div>
  ${quoteDoc(priceSheet(), detail, paint)}`;
  el.hidden = false; document.body.classList.add('printing-quote');
}
// The quote's page size rules come off when it closes, so they don't change how labels print.
function closeQuoteSheet() { const st = $('#quotecss'); if (st) st.remove(); $('#quotesheet').hidden = true; document.body.classList.remove('printing-quote'); }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#quotesheet') && !$('#quotesheet').hidden) closeQuoteSheet(); });
document.addEventListener('change', e => {
  const inp = e.target.closest('input[data-ps-import]'); if (!inp || !inp.files[0]) return;
  ui.psNew = false; importPriceSheet(inp.files[0]); inp.value = '';
});
document.addEventListener('click', e => {
  // The Sheets menu closes on any click outside it, and after any of its own buttons.
  document.querySelectorAll('.psmenu[open]').forEach(d => { if (!d.contains(e.target) || (e.target.closest('.menu button') && !e.target.closest('[data-act="ps-del"]'))) d.open = false; });
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act;
  if (a === 'price-view' || a === 'prx-jump' || a === 'prx-pick' || a === 'prx-fold' || a === 'prx-fold-all' || a === 'prx-apart' || a === 'prx-parts' || a === 'prx-acc' || a === 'prx-copy-rooms' || a === 'pov-clear' || a === 'pjo-reset' || a.startsWith('ps-') || a.startsWith('quote-') || a.startsWith('qs-')) { e.stopPropagation(); if (a === 'prx-jump') e.preventDefault(); priceAction(a, el.dataset.id); }
}, true);
document.addEventListener('change', e => {
  const el = e.target.closest('[data-act-change="ps-pick"]'); if (!el) return;
  S.job.priceSheet = el.value; ui.psConfirm = false; save(); renderPricing();
});
// The job's installer: one pick, No installer included. Saved on the job, so it is in undo.
document.addEventListener('change', e => {
  const el = e.target.closest('[data-act-change="quote-inst"]'); if (!el) return;
  const v = el.value;
  // The two last options make an installer: a blank one to fill in, or one Claude reads from a pricing guide.
  if (v === '__add') { const n = blankInstaller('New installer'); INSTALLERS.push(n); savePrices(); mutate(() => { delete S.job.noInstall; S.job.installer = n.id; }); ui.libPs = priceSheet().id; ui.psCat = 'labor'; goTab('prices'); instFocus(n.id); return; }
  if (v === '__import') { renderPricing(); if (typeof openAsk === 'function') openAsk('inst'); return; }
  mutate(() => { delete S.job.noInstall; S.job.installer = v; });
  const w = INSTALLERS.find(i => i.id === v); flash(w ? `${w.name} installs this job` : 'No installer on this job');
});

// L1: type to narrow the price sheet list.
document.addEventListener('input', e => { const f = e.target.closest && e.target.closest('.ps-find'); if (!f) return; ui.psFind = f.value; renderPricing(); const n = document.querySelector('.ps-find'); if (n) { n.focus(); try { n.setSelectionRange(n.value.length, n.value.length); } catch (_) {} } });

/* ---------- Libraries › Inserts: each insert has its own price ---------- */
function renderInserts() {
  ensureLibPrices();
  const n = {}, on = {}; S.rooms.forEach(r => r.cabinets.forEach(c => (c.inserts || []).forEach(it => { const id = insertType(it.type).id, x = it.item && typeof intItem === 'function' && intItem(it.item); n[id] = (n[id] || 0) + 1; (on[id] = on[id] || []).push({ lbl: (typeof LBL !== 'undefined' && LBL[c.id]) || c.name || '', nm: (x && x.name) || it.name || insertType(it.type).name }); })));
  const rows = INSERT_TYPES.map(t => {
    const R = 'insp:' + t.id, l = insLib(t.id), per = t.fields.includes('n');
    return `<tr><td><b>${esc(t.name)}</b>${t.hint ? `<div class="note help">${esc(t.hint)}</div>` : ''}${on[t.id] ? `<div class="note help">${insOnNote(on[t.id])}</div>` : ''}</td><td class="n">${n[t.id] || 0}</td>
      <td style="width:120px">${ctl(R, 'each', l.each ?? 0, 'num', { label: t.name + ' price each' })}</td>
      <td style="width:120px">${per ? ctl(R, 'per', l.per ?? 0, 'num', { label: t.name + ' price per piece' }) : '<span class="muted">–</span>'}</td></tr>`;
  }).join('');
  ensureInteriorLib(S);
  const view = ['prices', 'mozaik'].includes(ui.insView) ? ui.insView : 'products';
  const tabRow = `<div class="mlx-tabs" role="tablist">${[['products', 'Your products', (S.interiorLib || []).length, 'shelf'], ['mozaik', 'Mozaik libraries', typeof MOZ_INS === 'undefined' ? 0 : MOZ_INS.length, 'download'], ['prices', 'Insert prices', INSERT_TYPES.length, 'tag']].map(([k, l, c, ic]) => `<button role="tab" data-act="ins-view" data-id="${k}" aria-selected="${view === k}">${icon(ic)}<span>${l}</span><span class="ct">${c}</span></button>`).join('')}</div>`;
  $('#tab-inserts').innerHTML = `<div class="pagehead"><div><h2>Inserts</h2><p>Your products are what the cabinet editor's Interior tab offers. Mozaik libraries holds every insert from your Mozaik insert libraries, ready to add. Insert prices are what each kind adds when a product has no price of its own.</p></div><div class="row-actions">${view === 'products' ? `<button class="btn primary" data-act="ilib-add">${icon('plus')}Add a product</button>` : ''}</div></div>
  ${tabRow}${view === 'products' ? intProductsView() : view === 'mozaik' ? mozCatalogView() : `<div class="card">${cardHead('Insert prices', '<span class="note">Used counts every cabinet in this job</span>')}<div class="tscroll"><table class="t"><thead><tr><th>Insert</th><th class="r">Used</th><th>Price each</th><th>Plus per piece</th></tr></thead><tbody>${rows}</tbody></table></div></div>`}`;
}

/* ---------- Libraries › Prices: the shop's price library ---------- */
// 0.64.98 (Ayden 2026-11-30): "i need a library option where i can edit that and have it change all jobs". Every price
// level (Insurance, Retail, High-end...) with the same sections as Pricing › Edit prices. A change here reaches every job
// on that level; a job's own prices (Pricing › Edit prices › This job only) stay on top of it.
const libSheet = () => PRICES.find(p => p.id === ui.libPs) || priceSheet();
function renderPriceLib() {
  if ($('#tab-pricing')) $('#tab-pricing').innerHTML = '';
  ensureLibPrices();
  const ps = libSheet(), mine = priceSheet();
  const levels = `<div class="mlx-tabs" role="tablist" aria-label="Price levels">${PRICES.map(p => `<button role="tab" data-act="ps-lib" data-id="${esc(p.id)}" aria-selected="${p === ps}">${icon('tag')}<span>${esc(p.name)}</span>${p === mine ? '<span class="ct">this job</span>' : ''}</button>`).join('')}</div>`;
  const b = (act, ic, l, x = '', id = '') => `<button class="btn${x}" data-act="${act}"${id ? ` data-id="${id}"` : ''}>${icon(ic)}${l}</button>`;
  // 0.64.384 (Ayden 2026-12-14: "i want ways for people to make their own pricing template"): a new level starts from a blank
  // sheet, one price per foot, a copy of a level, or a level saved as a file by someone else.
  const starts = ui.psNew ? `<div class="pq-new"><div class="pq-newh"><b>Start the new price level from</b><button class="btn sm" data-act="ps-new-x">Cancel</button></div><div class="pq-newg">
    <button class="pq-newb" data-act="ps-new" data-id="blank"><b>Blank</b><span>Cabinet prices at $0, doors, materials and hardware not added, no charges: add your own price lines.</span></button>
    <button class="pq-newb" data-act="ps-new" data-id="ft"><b>One price per foot</b><span>Base, wall and tall by the foot, nothing added on top${mine ? `; starts at what ${esc(mine.name)} comes to per foot on ${esc(S.job.name)}` : ''}.</span></button>
    <button class="pq-newb" data-act="ps-dup"><b>A copy of ${esc(ps.name)}</b><span>Every price and setting of ${esc(ps.name)}, to change.</span></button>
    <label class="pq-newb"><b>A price file</b><span>A level someone saved with Save as file.</span><input type="file" accept=".json,application/json" data-ps-import hidden></label></div></div>` : '';
  $('#tab-prices').innerHTML = `<div class="pagehead"><div><h2>Prices</h2><p>Each price level is a full set of prices; every job is priced on one of them (picked at the top of its Pricing page). A change here reaches every job on that level. A job's own prices are set in its Pricing › Edit prices. A job with Lock job pricing on never changes.</p></div>
    <div class="row-actions">${b('ps-new-pick', 'plus', 'New price level')}${b('ps-export', 'download', 'Save as file')}${PRICES.length > 1 ? `<button class="btn danger" data-act="ps-del">${icon('trash')}${ui.psConfirm ? 'Click again to delete' : 'Delete this level'}</button>` : ''}</div></div>
    ${starts}${levels}<div class="pq-libwrap"><div class="prx prx-lib"><div class="prx-body edit">${priceEditor(ps, true)}</div></div>${priceTry(ps)}</div>`;
  pqRefind('prices');
}
// "Try it on a cabinet": one library product priced on the level shown, split like the Quote splits a cabinet, so a level
// being built can be checked as its prices are typed.
function priceTry(ps) {
  const libs = S.library.filter(l => l.cat !== 'Shape' && !(ps.products[l.id] || {}).own && libGroup(l) !== 'hood'), id = libs.some(l => l.id === ui.psTry) ? ui.psTry : (libs.find(l => l.id === 'b-2d1dr') || libs.find(l => l.cat === 'Base') || libs[0] || {}).id;
  if (!id) return '';
  let k = null, c = null; try { c = { ...newCab(S, libItem(id), null, 1, 0), id: '_try' }; k = priceCab(c, ps); } catch (_) { return ''; }
  const fr = (() => { try { return computeFronts(c).filter(f => f.type !== 'open'); } catch (_) { return []; } })();
  const rows = [['Cabinet', k.box], ['Doors and fronts', k.doors], ['Drawers, shelves and inserts', k.extras], ['Panels and fillers', k.ends], ['Hardware', k.hardware], ['Materials', k.materials], ['Paint and edgebanding', (k.paint || 0) + (k.banding || 0)]].filter(([, v]) => Math.abs(v || 0) >= 0.005);
  // The level's own price lines charged by what a cabinet has (each, per foot, per front...) come on the room, so they are shown here too.
  const own = (ps.extras || []).filter(x => EXTRA_QTY[x.per] && (specKind(c) ? x.to === 'Specialty' : !x.to || x.to === c.cat)).map(x => extraLine(x, [{ c }])).filter(Boolean);
  const all = k.total + own.reduce((a, l) => a + l.amount, 0), pct = (ps.extras || []).filter(x => x.per === 'pct').reduce((a, x) => a + (+x.amount || 0), 0), mk = +ps.markup || 0;
  return `<aside class="pq-try card"><div class="pq-tryh"><b>Try it on a cabinet</b></div>
    <select data-act-change="ps-try" aria-label="Cabinet to price">${libs.map(l => `<option value="${esc(l.id)}"${l.id === id ? ' selected' : ''}>${esc(l.name)}, ${fmtLen(l.w)}"</option>`).join('')}</select>
    <div class="pq-trym">${fr.length} front${fr.length === 1 ? '' : 's'} · ${ftLen(c.w / 12)} ft wide</div>
    <div class="plg-split">${rows.map(([n, v]) => `<div><span>${n}</span><b>${money(v)}</b></div>`).join('')}${own.map(l => `<div><span>${esc(l.name)}</span><b>${money(l.amount)}</b></div>`).join('')}
    <div class="tot"><span>Price on ${esc(ps.name)}</span><b>${money(all)}</b></div></div>
    ${pct || mk ? `<div class="pq-trym">Then ${pct ? `${NF0.format(pct)}% in charges` : ''}${pct && mk ? ' and ' : ''}${mk ? `${NF0.format(mk)}% markup` : ''} on the whole job: about ${money(all * (1 + pct / 100) * (1 + mk / 100))}.</div>` : ''}</aside>`;
}
document.addEventListener('change', e => { const el = e.target.closest('[data-act-change="ps-try"]'); if (!el) return; ui.psTry = el.value; renderPricing(); });
// A level to build your own prices on: every cabinet price at 0, doors, materials and hardware not added and no charges.
// Countertops, molding, installers and payments start as they are on the level it was made beside.
function blankLevel(name, perFt) {
  const n = defaultPriceSheet(name); ensureLibPrices(n);
  n.cab = { Base: { base: 0, perFt: 0 }, Wall: { base: 0, perFt: 0 }, Tall: { base: 0, perFt: 0 }, Hood: { base: 0, perFt: 0 } };
  if (perFt) Object.entries(perFt).forEach(([cat, v]) => { if (n.cab[cat]) n.cab[cat].perFt = Math.round(v); });
  n.products = {}; Object.keys(n.adders || {}).forEach(k => { n.adders[k] = 0; });
  n.panelAdd = { Base: 0, Wall: 0, Tall: 0 }; n.groupMarkup = { doors: 0, materials: 0, hardware: 0 }; n.markup = 0; n.counts = {};
  n.doors.on = false; n.materials.on = false; n.hardware.on = false; n.extras = [];
  const po = paintOf(n); po.rate = 0; po.ebRate = 0;
  n.fshelf = { ...(n.fshelf || FSHELF0), rate: 0, lam: 0, rail: 0 };
  return n;
}
// 0.64.102: Search prices: shows every category's rows whose name matches, without drawing the page again (the cursor stays).
function pqFilter(box) {
  const q = (box.value || '').trim().toLowerCase(), pane = box.closest('.pq-layout') && box.closest('.pq-layout').querySelector('.pq-pane'); ui.psFindQ = box.value;
  if (!pane) return;
  pane.classList.toggle('searching', !!q); let any = false;
  pane.querySelectorAll('.pq-sec').forEach(sec => { let hit = 0;
    sec.querySelectorAll('.pq-row, .pq-srow, .xrow').forEach(r => { const t = (r.textContent + ' ' + [...r.querySelectorAll('input[type=text]')].map(x => x.value).join(' ')).toLowerCase(), m = !q || t.includes(q) || sec.querySelector('h3').textContent.toLowerCase().includes(q); r.classList.toggle('pq-hide', !m); if (m) hit++; });
    sec.classList.toggle('pq-hit', !!q && hit > 0); if (q && hit) any = true; });
  pane.classList.toggle('nohit', !!q && !any);
}
document.addEventListener('input', e => { const b = e.target.closest && e.target.closest('.pq-find'); if (b) pqFilter(b); });
function pqRefind(tab) { const f = document.querySelector(`#tab-${tab} .pq-find`); if (f && f.value) pqFilter(f); }
