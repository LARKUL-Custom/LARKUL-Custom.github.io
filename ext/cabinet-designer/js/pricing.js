// Pricing: price sheets kept for the whole shop (not inside a job), and a quote for the drawn job from the one it uses.
'use strict';
let PRICES = [];
// 0.58.27: one number formatter kept, not a new one per number (toLocaleString with options builds one each call). Same text.
const NF0 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const NF2 = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), NF1 = new Intl.NumberFormat(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const money = v => '$' + NF2.format(Math.round(v * 100) / 100);
// Inserts, doors and fronts, and materials are priced in their own libraries; the sheet keeps labor adders only.
const PRICE_ADDERS = [['scribeWall', 'Each wall marked Scribe (fillers and panels scribed to it)'], ['perDrawer', 'Each drawer, extra (box and labor are in the box price below; slides are hardware)'], ['dbxUp', 'Solid wood drawer boxes, % markup on the supplier average'], ['dbxMin', 'Solid wood drawer boxes, at least $ over the supplier average'], ['perShelf', 'Each adjustable shelf'], ['perLamBottom', 'Each laminated wall cabinet bottom, labor'], ['lamSq', 'Laminate for laminated bottoms, $ per sq ft (waste added)'], ['perFiller', 'Each filler, on top of its material (cutting to fit)'], ['perPull', 'Each pull or knob (drilling and putting on)'], ['perBracket', 'Each concealed floating shelf bracket'], ['perBlocking', 'In-wall blocking, each floating shelf']];
// Each panel, by height: applied end panels on top of their door style's price, loose panels on top of their material.
const PANEL_CATS = [['Base', 'Base height panel'], ['Wall', 'Wall height panel'], ['Tall', 'Tall panel']];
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
const sqft = v => NF1.format(Math.round(v * 10) / 10);
function paintCab(c, ps, b, fr) {
  const po = paintOf(ps), sq = { fronts: 0, panels: 0, fillers: 0, toe: 0, interior: 0 }, eb = { fronts: 0, panels: 0, fillers: 0, toe: 0, interior: 0 }, area = pt => pt.L * pt.W * pt.qty / 144;
  // Each surface goes to paint, or to edgebanding when its material is prefinished.
  const add = (k, v, matId) => { (prefin(matId) ? eb : sq)[k] += v; };
  // Bought fronts (Bywater melamine) come finished and edged: no paint, no edgebanding.
  fr.forEach(f => { if (f.type === 'open') return; const { ds } = frontStyle(c, f); if (!ds.bought) add('fronts', (f.x1 - f.x0) * (f.z1 - f.z0) / 144 * (po.bothSides ? 2 : 1), ds.mat); });
  // Bought panels are finished like bought doors: Bywater melamine ones come done, the rest get painted.
  (b.buyPanels || []).forEach(pt => { if (!(pt.ds && pt.ds.bought)) add('panels', area(pt), pt.mat); });
  b.parts.forEach(pt => {
    if (pt.cabId !== c.id) return;
    if (pt.kind === 'applied') add('panels', area(pt), pt.mat);
    else if (pt.kind === 'filler' || pt.kind === 'faceFrame') add('fillers', area(pt), pt.mat);
    else if (pt.kind === 'toekick') add('toe', area(pt), pt.mat);
    // A Finished product's box is finished like an applied panel.
    else if (c.finished && ['side', 'topbot'].includes(pt.kind)) add('panels', area(pt), pt.mat);
    // A finished interior paints the inside face of the box, and both faces of shelves and dividers.
    else if (c.finInt && ['side', 'topbot'].includes(pt.kind) || pt.kind === 'back' && finBack(c)) add('interior', area(pt), pt.mat);
    else if (c.finInt && ['shelf', 'divider'].includes(pt.kind)) add('interior', 2 * area(pt), pt.mat);
  });
  PAINT_PARTS.forEach(([k]) => { if (!po[k]) sq[k] = eb[k] = 0; });
  sq.total = PAINT_PARTS.reduce((a, [k]) => a + sq[k], 0);
  sq.eb = PAINT_PARTS.reduce((a, [k]) => a + eb[k], 0);
  return sq;
}
const CAT_FT = [['Base', 'Base cabinets'], ['Wall', 'Wall cabinets'], ['Tall', 'Tall and pantry']];
// 0.60.6 (Ayden 2026-11-20): installers also charge Specialty by the foot (hoods, slat walls, benches, floating shelves,
// mantels, anything classified Specialty). An installer with no Specialty price installs them as Base/Wall/Tall, as before.
const INST_FT = [...CAT_FT, ['Specialty', 'Specialty items']];
const SPEC_GROUPS = ['special', 'hood', 'shelf', 'mantel'];
// 0.63.81: a standing panel stays on the Specialty install line it was on, now that the end panels sit under Base/Wall/Tall.
const isSpecialty = c => { const l = c && c.libId && typeof libItem === 'function' && libItem(c.libId); return !!l && (c.made === 'panel' && !c.autoOf || typeof libGroup === 'function' && SPEC_GROUPS.includes(libGroup(l))); };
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
const isHoodCab = c => { const l = c && c.libId && typeof libItem === 'function' && libItem(c.libId), md = c && c.moz && typeof mozDef === 'function' && mozDef(c.moz); return !!(c && (c.hood || (md && md.group === 'hood') || (l && typeof libGroup === 'function' && libGroup(l) === 'hood' && !c.appl))); };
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
  const hwPrice = n => own(n) ?? (/pocket door system/i.test(n) ? 300 : /slide/i.test(n) ? 32 : /plate/i.test(n) ? 1.5 : /hinge/i.test(n) ? 5.5 : /pin/i.test(n) ? 0.15 : /pull|knob/i.test(n) ? 7 : /\bleg\b/i.test(n) ? 2 : /clip/i.test(n) ? 0.5 : 2);
  const hardware = {};
  if (S) allCabs().forEach(c => inRoomOf(c, () => Object.keys(buildParts(c).bom).forEach(k => { if (!(k in hardware)) hardware[k] = hwPrice(k); })));
  return {
    id: uid('ps'), name, markup: 0, tax: 0, mzk: 1, rates1126: 1, rates1126b: 1, rates1126c: 1,
    // Set values from Ayden's Mozaik "Detailed Pricing" sheet.
    groupMarkup: { ...MZK.groupMarkup, doors: 10 }, payments: MZK.payments.map(x => ({ ...x })),
    cab: { ...JSON.parse(JSON.stringify(CAB_RATES)), Hood: { ...HOOD_RATE } },
    products: {},
    adders: { scribeWall: 50, perDrawer: 0, perShelf: 12, perFiller: 35, perPull: 3 },
    panelAdd: { Base: 25, Wall: 25, Tall: 25 },
    doors: { on: true },
    materials: { on: true, waste: 15 },
    hardware: { on: true, items: hardware },
    tops: Object.fromEntries((S ? S.countertops : []).map(t => [t.id, 55])), molds: Object.fromEntries((S ? S.moldings : []).map(m => [m.id, 9])),
    extras: MZK.extras.map(x => ({ ...x })),
    paint: { rate: MZK.paintRate, bothSides: true, fronts: true, panels: true, fillers: true, toe: true, interior: true },
  };
}
const priceSheet = () => PRICES.find(p => p.id === S.job.priceSheet) || PRICES[0];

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
function instCounts(cabs, own) {
  const n = Object.fromEntries(INST_COUNTS.map(([k]) => [k, 0]));
  const grp = c => { const l = c.libId && typeof libItem === 'function' && libItem(c.libId); return l && typeof libGroup === 'function' ? libGroup(l) : ''; };
  const pieces = (len, per) => Math.max(1, Math.ceil(len / per - 1e-9));
  const shelfN = c => pieces((c.w * c.d) / 144, 4);
  const isIsland = (name, wl) => /island/i.test(name || '') || !!(wl && (wl.island || wl.hidden));
  const wallOf = id => (id && typeof wall === 'function' ? wall(id) : null);
  const panelOne = (name, wl, h, len) => { if (isIsland(name, wl)) n.island += pieces(len, 48); else n[h > 48 ? 'panelTall' : 'panel']++; };
  cabs.filter(k => !k.c.noCount).forEach(({ c }) => {
    const g = grp(c);
    if (g === 'hood' || /\bhood/i.test(c.name || '')) n.hood++;
    else if (g === 'shelf' || g === 'mantel') n.shelf += shelfN(c);
    else if (g === 'filler') n.filler++;
    else if (c.cat === 'Tall') n.tall++; else if (c.cat === 'Wall') n[c.w > 42 || c.h > 42 ? 'wallBig' : 'wall']++; else n.base++;
  });
  cabs.forEach(({ c }) => {
    n.filler += (typeof fillersOf === 'function' ? fillersOf(c).length : 0);
    const b = buildParts(c); panelPartsOf(b, c).forEach(pt => { n[c.cat === 'Tall' ? 'panelTall' : 'panel'] += pt.qty || 1; });
    computeFronts(c).forEach(f => { if (f.type === 'door') n.door++; else if (f.type === 'drawer' || f.type === 'false') n.drawer++; if (pullPlacement(c, f)) n.pull++; });
  });
  own.forEach(({ c }) => {
    if (c.made === 'panel' && c.autoOf) return;
    if (c.made === 'panel') { panelOne(c.name, wallOf(c.wall), c.h, c.d); return; }
    const l = c.libId && typeof libItem === 'function' && libItem(c.libId);
    if (/floating|shelf|mantel/i.test(c.name || '') || (l && ['shelf', 'mantel'].includes(libGroup(l)))) n.shelf += shelfN(c);
  });
  // Panels drawn as shapes (an island back, Mozaik end panels): by their size, island ones by the 48" piece.
  (S.shapes || []).forEach(s => { if (s.plane && s.plane !== 'upright') return; const b = shapeBox(s.pts || []); panelOne(s.name, wallOf(s.wall), b.h, b.w); });
  const tops = countertopRuns().filter(t => t.on && t.priced), molds = moldingRuns();
  n.top8 = tops.reduce((a, t) => a + Math.ceil((t.area ?? t.len * t.depth) / 144 / 8 - 1e-9), 0);
  n.moldCut = molds.reduce((a, m) => a + 2 + 2 * ((m.retS ? 1 : 0) + (m.retE ? 1 : 0)), 0);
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
const defInstaller = () => INSTALLERS.find(i => i.def) || INSTALLERS[0] || null;
function jobInstaller(ps, job = S.job) {
  if (job.noInstall || job.installer === 'none') return null;
  return INSTALLERS.find(i => i.id === job.installer) || INSTALLERS.find(i => i.id === (ps && ps.instBy)) || defInstaller();
}
// 0.59.14 (Ayden 2026-11-19: "choose installers per room or % of job"): a room can have its own installer (Quote, room header),
// '' = the job's, 'none' = no installer in that room. Rooms with no pick price exactly as before.
function roomInstaller(ps, r) {
  const v = r && r.installer; if (!v) return jobInstaller(ps);
  return v === 'none' ? null : INSTALLERS.find(i => i.id === v) || jobInstaller(ps);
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
// 0.59.6 (Ayden 2026-11-19): every cabinet leg line is $2 each (he pays $1.60), once per sheet.
function legCost2(ps) {
  if (!ps || !ps.hardware || ps.legCost2) return false;
  const it = ps.hardware.items || (ps.hardware.items = {});
  (S ? S.hardware : []).filter(h => h.kind === 'leg').forEach(h => { it[h.name] = 2; });
  Object.keys(it).forEach(k => { if (/\bleg\b/i.test(k)) it[k] = 2; });
  ps.legCost2 = 1; return true;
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
  if (PRICES.map(rates1126b).some(Boolean)) changed = true;
  if (priceLevels()) changed = true;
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
const ownRule = (c, ps) => { const o = (ps.products || {})[c.libId]; return o && o.own ? o : (!o || !(priceTyped(o.base) || priceTyped(o.perFt))) && c.made && typeof madePrice === 'function' ? madePrice(c, ps) : null; };
function priceCab(c, ps) {
  ps = jobSheet(ps);
  const own = ownRule(c, ps);
  if (own) {
    const each = (+own.base || 0) + (+own.perFt || 0) * c.w / 12 + (+own.perSq || 0) * c.w * c.h / 144 + (typeof shelfExtrasPrice === 'function' ? shelfExtrasPrice(c, ps) : 0), custom = (+c.pxFt || 0) * c.w / 12 + (+c.pxSq || 0) * c.w * c.h / 144, upcharge = (each + custom) * (+c.pxUp || 0) / 100;
    const sq = { fronts: 0, panels: 0, fillers: 0, toe: 0, interior: 0, total: 0, eb: 0 };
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
    let cMat = 0; b.parts.forEach(pt => { if (pt.cabId != null && pt.cabId !== c.id) return; const m = mat(pt.mat); if (m) cMat += pt.L * pt.W * (pt.qty || 1) * matSqIn(m, ps); });
    return { box: 0, doors: 0, extras: 0, ends, hardware: 0, materials: 0, sq, paint: 0, banding: 0, custom, upcharge, total: base + upcharge, bom: b.bom, cost: { mat: cMat, doors: 0, hw: 0, ins: 0, lab: { parts: 1, area: {}, doors: 0, drawers: 0, panels: 0, fillers: 0 } } };
  }
  if (md && md.group === 'filler') {
    const b = buildParts(c), parts = b.parts.filter(pt => pt.cabId == null || pt.cabId === c.id);
    // Shown under Panels, fillers like a wall filler (material and charge together), whether or not Materials is on.
    const ends = parts.reduce((a, pt) => { const m = mat(pt.mat); return a + (m ? pt.L * pt.W * (pt.qty || 1) * matSqIn(m, ps) : 0); }, 0) + (+ps.adders.perFiller || 0), materials = 0, sq = paintCab(c, ps, b, []), paint = sq.total * (+paintOf(ps).rate || 0), banding = sq.eb * (+paintOf(ps).ebRate || 0);
    const custom = (+c.pxFt || 0) * c.w / 12 + (+c.pxSq || 0) * c.w * c.h / 144, base = materials + ends + paint + banding + custom, upcharge = base * (+c.pxUp || 0) / 100;
    let cMat = 0; parts.forEach(pt => { const m = mat(pt.mat); if (m) cMat += pt.L * pt.W * (pt.qty || 1) * matSqIn(m, ps) + bandCost(pt) * (pt.qty || 1); });
    const lab = { parts: parts.reduce((a, pt) => a + (pt.qty || 1), 0), area: {}, doors: 0, drawers: 0, panels: 0, fillers: 1 };
    parts.forEach(pt => { const m = mat(pt.mat); if (m && (m.kind || 'sheet') === 'sheet') lab.area[m.id] = (lab.area[m.id] || 0) + pt.L * pt.W * (pt.qty || 1); });
    return { box: 0, doors: 0, extras: 0, ends, hardware: 0, materials, sq, paint, banding, custom, upcharge, total: base + upcharge, bom: b.bom, cost: { mat: cMat, doors: 0, hw: 0, ins: 0, lab } };
  }
  ensureLibPrices(ps);
  const hood = isHoodCab(c);
  const b = buildParts(c), fr = computeFronts(c), rule = { ...(hood ? hoodRate(ps) : ps.cab[c.cat]), ...(ps.products[c.libId] || {}) };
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
  const ad = ps.adders, ins = c.inserts || [], p = effParams(c);
  const nDr = fr.filter(f => f.type === 'drawer').length;
  // Each insert has its own price in the insert library (a lazy susan is not a tray divider).
  // Pulls and knobs: what the hardware list counts of the job's pull hardware, at the sheet's drilling charge each.
  const pullNames = new Set(S.hardware.filter(h => h.kind === 'pull').map(h => h.name)), nPull = Object.entries(b.bom).reduce((a, [k, q]) => a + (pullNames.has(k) ? q : 0), 0);
  // 0.59.11: each drawer box has its own price by drawer material (Edit prices › Adders), on top of Each drawer.
  // 0.64.98: a solid wood box with no Price per box of its own is priced from its board footage (dbxWood), each box as built.
  const dmt = nDr ? cabDrawerMatT(c) : null, wb = dbxWoodOn(dmt) ? dbxWood(c, b, ps, dmt) : null;
  const boxEach = dmt ? dbxPrice(ps, dmt) : 0, boxAll = wb ? wb.total : nDr * boxEach;
  // 0.64.116: the parts of extras kept apart for the Quote's summary by category (display only, same total).
  const xb = { pulls: nPull * (+ad.perPull || 0), drawers: nDr * (+ad.perDrawer || 0), boxes: boxAll, inserts: ins.reduce((a, it) => a + insertPrice(it), 0), shelves: shelvesOf(c, b, p) * (+ad.perShelf || 0) + (typeof shelfExtrasPrice === 'function' ? shelfExtrasPrice(c, ps) : 0) };
  const extras = xb.pulls + xb.drawers + xb.boxes + xb.inserts + xb.shelves;
  // Applied end panels are priced as a front in their door style, plus the sheet's charge for a panel that tall.
  const pds = panelDoor(c), panelParts = panelPartsOf(b, c);
  // 0.59.21 (Ayden 2026-11-19): a flat slab end panel is its material by the sq ft plus the sheet's charge per panel ($25), like a
  // loose panel. A panel in a framed door style (shaker...) is priced as that door, as before.
  const slabP = pds.type === 'slab';
  const ends = panelParts.reduce((a, pt) => { const m = mat(pt.mat); return a + pt.qty * (pt.ds ? (ps.doors.on ? priceFront(pt.ds, pt.L * pt.W / 144, ps, pt.W, pt.L).total * gMark(ps, 'doors') : 0) : slabP ? (m ? pt.L * pt.W * matSqIn(m, ps) : 0) + panelAdd(ps, c.cat) : ps.doors.on ? priceFront(pt.pds || pds, pt.L * pt.W / 144, ps, pt.W, pt.L).total * gMark(ps, 'doors') : 0); }, 0) + fillerPrice(c, b, ps);
  let hardware = 0;
  if (ps.hardware.on) Object.entries(b.bom).forEach(([k, q]) => { hardware += q * (+ps.hardware.items[k] || 0); });
  hardware *= gMark(ps, 'hardware');
  // 0.59.35 Estimated profit (Pricing › Quote, never printed): what the cabinet costs the shop in sheet goods, banding and hardware.
  let cMat = 0, cHw = 0;
  b.parts.forEach(pt => { const m = mat(pt.mat); if (!m || FRONT_KINDS.includes(pt.kind)) return; cMat += pt.L * pt.W * pt.qty * matSqIn(m, ps) + bandCost(pt) * pt.qty; });
  Object.entries(b.bom).forEach(([k, q]) => { cHw += q * (+ps.hardware.items[k] || 0); });
  const cIns = ins.reduce((a, it) => a + insertPrice(it), 0);
  // 0.59.37: what the shop's labor estimate counts: parts, sheet area by material, doors, drawers, panels, fillers.
  const bought = frontBought(c), lab = { parts: 0, area: {}, doors: 0, drawers: 0, panels: 0, fillers: fillersOf(c).length };
  // 0.64.147: feet of banded edge, fronts the shop makes and drawer boxes it builds, for the shop time estimate (profit.js).
  lab.ebFt = 0; lab.madeFronts = 0; lab.boxes = 0;
  b.parts.forEach(pt => { if (pt.cabId != null && pt.cabId !== c.id) return; const q = pt.qty || 1; lab.parts += q; if (pt.kind === 'applied') lab.panels += q;
    if (!(FRONT_KINDS.includes(pt.kind) && bought)) lab.ebFt += EDGE_KEYS.reduce((a, k) => a + (pt.band && pt.band[k] ? (k[0] === 'L' ? pt.L : pt.W) : 0), 0) / 12 * q;
    const m = mat(pt.mat); if (m && (m.kind || 'sheet') === 'sheet' && !(FRONT_KINDS.includes(pt.kind) && bought)) lab.area[m.id] = (lab.area[m.id] || 0) + pt.L * pt.W * q; });
  fr.forEach(f => { if (f.type === 'door') lab.doors++; else if (f.type === 'drawer') lab.drawers++; if (f.type === 'door' || f.type === 'drawer') { const fd = frontStyle(c, f).ds; if (!(fd && (fd.bought || fd.source === 'buyout' || (typeof boughtFrame === 'function' && boughtFrame(fd))))) lab.madeFronts++; } });
  if (b.parts.some(pt => pt.kind === 'drawerBox')) lab.boxes = lab.drawers;
  let materials = 0;
  if (ps.materials.on && !hood) b.parts.forEach(pt => {
    // Door parts are paid for by the door's own material cost.
    const m = mat(pt.mat); if (!m || (ps.doors.on && (FRONT_KINDS.includes(pt.kind) || pt.kind === 'applied'))) return;
    // 0.64.11: a drawer box with its own price (Adders › drawer boxes) already pays for its sides and bottom.
    if (boxAll && (pt.kind === 'drawerBox' || pt.kind === 'drawerBottom')) return;
    // Edge banding, priced by the roll in Libraries › Edgebanding, rides with the materials.
    materials += pt.L * pt.W * pt.qty * matSqIn(m, ps) + bandCost(pt) * pt.qty;
  });
  materials *= gMark(ps, 'materials');
  const sq = paintCab(c, ps, b, fr), paint = sq.total * (+paintOf(ps).rate || 0), banding = sq.eb * (+paintOf(ps).ebRate || 0);
  // Per-cabinet extras from its Price tab: price per foot and per square foot of face, then an upcharge on the lot.
  const custom = (+c.pxFt || 0) * c.w / 12 + (+c.pxSq || 0) * c.w * c.h / 144, base = box + doors + extras + ends + hardware + materials + paint + banding + custom, upcharge = base * (+c.pxUp || 0) / 100;
  return { box, doors, extras, ends, hardware, materials, sq, paint, banding, custom, upcharge, total: base + upcharge, xb, bom: b.bom, cost: { mat: cMat, doors: cDoors, hw: cHw, ins: cIns, lab } };
}
// 0.64.9: the adjustable shelves a cabinet is charged for. A Mozaik product (hood, mantel, bracket shelf, filler) has no
// adjustable shelves, only the parts its Mozaik design cuts (an F.Shelf is a fixed part of it), but it carried the
// category's Shelves setting of 1 and was charged a shelf it doesn't have.
function shelvesOf(c, b, p) {
  if (c.moz) return b.parts.filter(pt => pt.cabId === c.id && pt.kind === 'shelf' && /adjustable/i.test(pt.name || '')).reduce((a, pt) => a + (pt.qty || 1), 0);
  return Math.max(0, p.shelfCount | 0);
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
      const m = mat(pt.mat), bot = m ? pt.L * pt.W * matSqIn(m, ps) : 0; n += q; bottom += q * bot;
      sell += q * dbxSell(boxW / q + bot + set.labor, ps); boxW = 0;
    }
  });
  const avg = wood + bottom + n * set.labor;
  return { avg, total: n ? sell : avg, n, ft, wood, bottom, labor: n * set.labor, sp };
}
// The same sum for one box of a given size (Drawer boxes page): sides at the depth, front and back at the width.
function dbxWoodBox(t, ps, w, d, h) {
  const set = dbxWoodSet(t), sp = dbxSpecies(mat(t.sides)), ft = (2 * d + 2 * w) / 12, wood = ft * dbxFtRate(h, set.lf) * sp * (1 + set.waste / 100);
  const bm = mat(t.botFit && typeof dbxBotFit === 'function' ? dbxBotFit(S, mat(t.sides), t.bottom, true) : t.bottom), bottom = bm ? w * d * matSqIn(bm, ps) : 0;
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
function fillerPrice(c, b, ps) {
  const n = fillersOf(c).length; if (!n) return 0;
  const parts = b.parts.filter(pt => pt.cabId === c.id && pt.kind === 'filler' && /^Filler \(/.test(pt.name || ''));
  const matAmt = parts.reduce((a, pt) => { const m = mat(pt.mat); return a + (m ? pt.L * pt.W * (pt.qty || 1) * matSqIn(m, ps) : 0); }, 0);
  return matAmt + n * (+ps.adders.perFiller || 0);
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
function doorWoodCost(ds, sq) {
  const table = doorWoodTable(ds); if (!table) return null;
  if (typeof jobOver === 'function' && ovTyped(jobOver('door', ds.id).rate)) return null;
  const wood = doorWoodKey(typeof mat === 'function' ? mat(ds.mat) : null), r = wood && DOOR_WOOD_COST[table][wood];
  if (!r) return null;
  const [each, rate, min, flatTo] = r, total = flatTo && sq <= flatTo ? min : Math.max(min, each + sq * rate);
  return { table, wood, each, rate, min, total: Math.round(total * 100) / 100 };
}
// Door style editor: the door maker's cost of a 15 x 30 door and a 24 x 6 drawer front in each wood, the job's finishes first.
function doorWoodNote(d) {
  const t = doorWoodTable({ ...d, source: 'buyout', _flat: 0 }); if (!t) return '';
  const st = doorWoodTable({ ...d, source: 'buyout', _flat: 1 }), cost = (tb, k, sq) => { const r = DOOR_WOOD_COST[tb][k]; if (!r) return null; const [e, rt, mn, ft] = r; return ft && sq <= ft ? mn : Math.max(mn, e + sq * rt); };
  const fins = new Map(); (S.finishes || []).forEach(f => { const k = doorWoodKey(mat(f.front)); if (k && !fins.has(k)) fins.set(k, f.name); });
  const rows = DOOR_WOODS.slice().sort((a, b) => (fins.has(b[0]) - fins.has(a[0]))).map(([k, l]) => {
    const r = DOOR_WOOD_COST[t][k]; if (!r) return '';
    const dr = t === st ? '' : cost(st, k, 1);
    return `<tr${fins.has(k) ? ' class="hl"' : ''}><td>${esc(l)}${fins.has(k) ? ` <span class="muted">(${esc(fins.get(k))})</span>` : ''}</td><td class="n">${money(r[0])}</td><td class="n">${money(r[1])}</td><td class="n">${money(r[2])}</td><td class="n">${money(cost(t, k, 15 * 30 / 144))}</td>${t === st ? '' : `<td class="n">${dr == null ? '' : money(dr)}</td>`}</tr>`;
  }).join('');
  const lbl = v => (DOOR_WOOD_TABLES.find(x => x.v === v) || {}).l || v;
  return `<div class="note">Bought fronts cost the door maker's price for the front's wood (the finish picked), before markup: per front + size × per sq ft, never under the minimum. Doors: ${esc(lbl(t))}${t === st ? '' : `; fronts too short for the frame: ${esc(lbl(st))}`}. Read from the door maker's order page 2026-12-01. Woods not listed, MDF and HDM use the prices above.</div>
    <div class="tscroll"><table class="t"><thead><tr><th>Wood</th><th class="r">Per front</th><th class="r">Per sq ft</th><th class="r">Minimum</th><th class="r">15 × 30 door</th>${t === st ? '' : '<th class="r">24 × 6 slab front</th>'}</tr></thead><tbody>${rows}</tbody></table></div>`;
}
function priceFront(ds, sq, ps, w, h) {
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
  const wc = doorWoodCost(ds, sq);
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
const doorMin = ds => +ds.min || 0;
const matCost = m => pick(jobOver('mat', m.id), 'cost', m.cost);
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
// Dollars per square inch of a material, with the sheet's waste.
const matSqIn = (m, ps) => matCost(m) / (((m.sheetW || 49) * (m.sheetL || 97)) || 1) * (1 + (+((ps || {}).materials || {}).waste || 0) / 100);
const insLib = type => (S.insertPrices || {})[type] || {};
function insertPrice(it) {
  const t = insertType(it.type), lib = insLib(t.id), o = jobOver('ins', t.id), n = t.fields.includes('n') ? Math.max(0, +it.n || 0) : 0;
  // A library product with its own price uses it in place of the insert's price.
  const x = it.item && typeof intItem === 'function' && intItem(it.item), own = x && x.price !== '' && x.price !== undefined && x.price !== null && !isNaN(+x.price);
  return (own ? +x.price : pick(o, 'each', lib.each)) + n * pick(o, 'per', lib.per);
}
const panelAdd = (ps, cat) => +((ps.panelAdd || {})[cat === 'Wall' || cat === 'Tall' ? cat : 'Base']) || 0;
// The door style applied end panels are made and priced as: the job or room pick, or else the cabinet's own door.
// 0.59.22 (Ayden 2026-11-19: "applied end panels are usually flat slabs but if they want their door style... i would change it"):
// with no pick a panel is a flat slab (the door template's slab false front, else the first slab); 'same' = the door style.
function panelSlabId(t) { const ff = t && S.doorStyles.find(d => d.id === t.falseFront && d.type === 'slab'); return (ff || S.doorStyles.find(d => d.type === 'slab') || {}).id; }
function panelDoorPick(id, t, cat) {
  if (id && id !== 'same' && S.doorStyles.some(d => d.id === id)) return id;
  const door = cat === 'Wall' && t.wallDoor ? t.wallDoor : t.door;
  return id === 'same' ? door : panelSlabId(t) || door;
}
function panelDoor(c) { return withFinish(doorStyle(panelDoorPick(cabSet(c, 'panelDoor'), doorTpl(cabSet(c, 'doorT')), c.cat)), c); }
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
function panelBuys(ds, matId) { return !!ds && ds.type !== 'slab' && (ds.source === 'buyout' || !shopMadeDoorMat(mat(matId))); }
// The style a bought panel is ordered and priced in.
// 0.64.114 (audit 2026-12-01): with the job's or room's Door joints pick (Traditional/Mitered), like every bought door (frontStyle),
// so bought end panels and leg faces are ordered and drawn the same way as the doors.
const buyStyle = (ds, c) => { const b = ds.source === 'buyout' ? ds : { ...ds, source: 'buyout' }; return b.type === 'slab' ? b : { ...b, joint: cabSet(c, 'doorJoint') === 'miter' ? 'miter' : 'cope' }; };
// A cabinet's applied panels, cut and bought: the parts (kind 'applied') plus the ones ordered (b.buyPanels).
const panelPartsOf = (b, c) => [...b.parts.filter(pt => pt.cabId === c.id && pt.kind === 'applied'), ...(b.buyPanels || [])];
// The panel library keeps the fit (overhang, scribe, to the floor); the look comes from the door style.
function panelFor(c) {
  const ps = panelStyle(cabSet(c, 'panelStyle')), ds = panelDoor(c), framed = ds.type !== 'slab';
  return { ...ps, mat: finishRole(c, 'sheet') || ds.mat, type: framed ? 'routed' : 'flat', frame: framed ? Math.max(+ds.stile || 0, +ds.rail || 0) : 0, pocketDepth: +ds.pocketDepth || 0.25, door: ds };
}
// Loose panels drawn as shapes in the room: their material plus the sheet's charge for a panel that tall.
function shapePanelCat(s) { const b = shapeBox(s.pts || []); return b.h > 48 ? 'Tall' : (+s.elev || 0) >= 30 ? 'Wall' : 'Base'; }
function priceShapes(ps) {
  return (S.shapes || []).map(s => {
    // 0.63.24: a miter-folded leg is four fronts of its door style (bought or made).
    const P = typeof shapePost === 'function' && shapePost(s);
    if (P) return { name: `Leg, ${s.name || 'shape'} (${fmtLen(P.W, 1)} × ${fmtLen(P.D, 1)} × ${fmtLen(P.H, 1)}, ${P.ds.name}${P.buy ? ', buyout' : ''})`, amount: ps.doors && ps.doors.on ? P.faces.reduce((t, f) => t + priceFront(f.ds || P.ds, f.w * f.h / 144, ps, f.w, f.h).total * gMark(ps, 'doors'), 0) : 0 };
    const m = shapeMat(s), b = shapeBox(s.pts || []), cat = shapePanelCat(s), o = shapeOutline(s.pts || []), area = o.length > 2 ? Math.abs(o.reduce((t, q, i) => { const r = o[(i + 1) % o.length]; return t + q.x * r.y - r.x * q.y; }, 0)) / 2 : b.w * b.h;
    const amount = (m ? area * matSqIn(m, ps) : 0) + panelAdd(ps, cat);
    return { name: `Panel, ${s.name || 'shape'} (${fmtLen(b.w, 1)} × ${fmtLen(b.h, 1)}, ${cat.toLowerCase()}${m ? ', ' + m.name : ''})`, amount };
  });
}
// Moves prices that used to live on the price sheet into the job's libraries, once. Later door styles start from their type.
const DOOR_RATE0 = { slab: 12, routed: 16, twopiece: 18, fivepiece: 22 };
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
  // 0.58.8 (Ayden 2026-11-19: countertops aren't his main thing): every top is one price per square foot, $70 to start.
  if (ps && !ps.topSq) { ps.topSq = { rate: 70 }; savePrices(); }
  if (hwCosts1119(ps)) savePrices();
  dbxToTpl(ps);
  // 0.64.9 gave the base blind corner its own $70/ft; 0.64.12 puts it back on the Base rates (rates1126b).
  if (legCost2(ps)) savePrices();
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
    tops: (R.tops || []).map(l => ({ ...timesN(l, n), n })), topsTotal: (R.topsTotal || 0) * n, topsAny: R.topsAny };
}
function priceJob(ps) {
  ps = jobSheet(ps);
  const rooms = S.rooms.map(r => roomTimes(withRoom(r, () => {
    // 0.61.3: automatic end panel pieces are priced with their cabinet, so they make no line or install footage of their own.
    const all = S.cabinets.filter(c => !c.autoOf).map(c => ({ c, label: LBL[c.id], ...priceCab(c, ps) })), cabs = all.filter(k => !k.own);
    // Products priced on their own go on the room as lines of their own, never in with the cabinets.
    const own = all.filter(k => k.own).map(k => ({ name: `${k.label} ${k.c.name} (${fmtLen(k.c.w, 1)} wide)`, amount: k.total, own: true }));
    // Tops and molding are one line each for the room, not one per wall (Ayden 2026-11-06). The kinds used go in brackets.
    const oneLine = (name, runs, kind, amt, top) => { if (!runs.length) return []; const kinds = [...new Set(runs.map(kind))]; return [{ name: `${name} (${kinds.join(', ')})`, amount: runs.reduce((a, x) => a + amt(x), 0), ...(top ? { top: true } : {}) }]; };
    // 0.64.135: a top at $0 (stone the customer buys elsewhere) is left off, so its kind isn't named on the bid.
    const topAmt = t => (t.area ?? t.len * t.depth) / 144 * topRateOf(ps, r, t);
    const topRuns = countertopRuns().filter(t => t.on && t.priced), paid = topRuns.filter(t => Math.abs(topAmt(t)) >= 0.005), tops = oneLine('Countertops', paid, t => t.tpl.name, topAmt, true);
    // 0.64.145 (Ayden 2026-12-01: "we need to charge like $60 i think for every sink cutout"): each sink cut into a top we sell
    // (Edit prices › Countertops and molding › Sink cutout, $60 to start). Tops at $0 (stone bought elsewhere) get none.
    const nSink = typeof runSinks === 'function' ? paid.reduce((a, t) => a + runSinks(t).length, 0) : 0, sinkR = sinkCutRate(ps);
    if (nSink && sinkR) tops.push({ name: `Sink cutouts (${nSink} × ${money(sinkR)})`, amount: nSink * sinkR, top: true });
    const molds = oneLine('Molding', moldingRuns(), m => m.m.name, m => m.len / 12 * (+ps.molds[m.m.id] || 0));
    const xs = ps.extras.filter(x => x.per === 'room').map(x => ({ name: x.name, amount: +x.amount || 0 }))
      .concat(ps.extras.filter(x => x.per === 'cabinet' && cabs.length).map(x => ({ name: `${x.name} (${cabs.length} × ${money(+x.amount || 0)})`, amount: (+x.amount || 0) * cabs.length })));
    // Installation by the foot of each type, at the job's installer's prices, like Mozaik's per-length install rows.
    // A job can have No installer (the customer installs, or it's a pickup).
    // An installer priced as a % of the job charges that % of the room (its cabinets and other lines) instead of per foot and price list.
    const who = roomInstaller(ps, r), pctI = who && +who.pct > 0 ? +who.pct : 0, specOn = !!who && +((who.rates || {}).Specialty) > 0;
    // With a Specialty price, specialty products (own-price ones too, like floating shelves) go on that line instead of their type's.
    const ftOf = cat => cat === 'Specialty' ? all.filter(k => !k.c.noCount && isSpecialty(k.c)) : cabs.filter(k => k.c.cat === cat && !k.c.noCount && !(specOn && isSpecialty(k.c)));
    const inst = !who || pctI ? [] : INST_FT.map(([cat, name]) => { const ft = (cat === 'Specialty' && !specOn ? [] : ftOf(cat)).reduce((a, k) => a + k.c.w, 0) / 12, r = +((who.rates || {})[cat]) || 0;
      return ft && r ? { name: `Installation, ${name.toLowerCase()} (${ftLen(ft)} ft × ${money(r)})`, amount: ft * r, inst: true } : null; }).filter(Boolean);
    // The installer's price list, by what this room has (a per-job line goes on the job, not each room).
    const topInst = [], list = who && !pctI && (who.items || []).filter(it => +it.amount && it.per !== 'job' && instCount(it.per));
    if (list && list.length) { const n = instCounts(cabs, all.filter(k => k.own)); list.forEach(it => { const q = n[it.per]; if (!q) return; const [, label, unit] = instCount(it.per);
      (it.per === 'top8' ? topInst : inst).push({ name: `Installation, ${(it.name || label).replace(/^./, ch => ch.toLowerCase())} (${INST_EST[it.per] ? 'est. ' : ''}${q} × ${money(+it.amount)}${['per 8 sq ft', 'per 4 sq ft', 'per 48"'].includes(unit) ? ' ' + unit : ''})`, amount: q * +it.amount, inst: true, ...(it.per === 'top8' ? { top: true } : {}) }); }); }
    const lb = cabs.map(k => lamBottomOf(k.c)).filter(Boolean), ad = ps.adders || {}, lbRate = (+ad.lamSq || 0) * (1 + (+((ps.materials || {}).waste) || 0) / 100);
    const lamB = lb.length ? [{ name: `Laminated wall cabinet bottoms (${lb.length} × ${money(+ad.perLamBottom || 0)} labor, ${sqft(lb.reduce((a, x) => a + x, 0))} sq ft laminate)`, amount: lb.length * (+ad.perLamBottom || 0) + lb.reduce((a, x) => a + x, 0) * lbRate, cost: lb.reduce((a, x) => a + x, 0) * lbRate }] : [];
    // 0.63.4: each wall in the room marked Scribe (Wall finish box on the wall).
    const scrN = typeof scribedWalls === 'function' ? scribedWalls().length : 0, scrR = +ad.scribeWall || 0;
    const scr = scrN && scrR ? [{ name: `Scribe to walls (${scrN} × ${money(scrR)})`, amount: scrN * scrR }] : [];
    // 0.64.116: each line says which group of the Quote's summary it adds into (display only).
    const tag = (ls, grp) => ls.map(l => ({ ...l, grp }));
    // 0.64.135 (Ayden 2026-12-01: "keep the countertop price completely separated from the rest of the bid"): the room's
    // countertops (and their installation) are not in the room's lines or total; they are the room's own tops list, priced at
    // their $/sq ft with no charges or markup, added to the job only at the end (before tax).
    const pre = [...tag(own, 'own'), ...tag(lamB, 'box'), ...tag(scr, 'other'), ...tag(molds, 'mold'), ...tag(priceShapes(ps), 'panels'), ...tag(typeof bidPriceLines === 'function' ? bidPriceLines(r) : [], 'other')];
    if (pctI) { const amt = (cabs.reduce((a, k) => a + k.total, 0) + pre.reduce((a, l) => a + l.amount, 0) + xs.reduce((a, l) => a + l.amount, 0)) * pctI / 100; if (amt) inst.push({ name: `Installation (${pctI}% of the room)`, amount: amt, inst: true }); }
    if (who) [...inst, ...topInst].forEach(l => { l.instId = who.id; });
    const topLs = [...tag(tops, 'tops'), ...topInst];
    const lines = [...pre, ...inst, ...xs];
    const hw = {}; cabs.forEach(k => Object.entries(k.bom || {}).forEach(([n, x]) => { hw[n] = (hw[n] || 0) + x; }));
    return { r, cabs, lines, hw, sq: addSq(cabs.map(k => k.sq)), total: cabs.reduce((a, k) => a + k.total, 0) + lines.reduce((a, k) => a + k.amount, 0), tops: topLs, topsTotal: topLs.reduce((a, l) => a + l.amount, 0), topsAny: topRuns.length > 0 };
  }), roomN(r)));
  const jobLines = ps.extras.filter(x => x.per === 'job').map(x => ({ name: x.name, amount: +x.amount || 0 })).concat(typeof jobLinePrices === 'function' ? jobLinePrices() : []);
  // The installer's flat per-job charge, then their minimum: installation is topped up to it. With installers picked per room,
  // each installer used gets their own per-job charge and minimum; with none picked it is the job's installer, as before.
  const jw = jobInstaller(ps), perRoom = S.rooms.some(r => r.installer);
  const used = !perRoom ? (jw ? [jw] : []) : [...new Set(rooms.map(R => roomInstaller(ps, R.r)).filter(Boolean))];
  used.forEach(who => {
    const tag = used.length > 1 ? `, ${who.name}` : '';
    (who.items || []).filter(it => it.per === 'job' && +it.amount).forEach(it => jobLines.push({ name: `Installation, ${(it.name || 'per job').replace(/^./, ch => ch.toLowerCase())}${tag}`, amount: +it.amount, inst: true, instId: who.id }));
    const did = rooms.reduce((a, R) => a + [...R.lines, ...R.tops].filter(l => l.inst && (!perRoom || l.instId === who.id)).reduce((b, l) => b + l.amount, 0), 0) + jobLines.filter(l => l.inst && (!perRoom || l.instId === who.id)).reduce((a, l) => a + l.amount, 0);
    if (+who.min > did) jobLines.push({ name: `Installation minimum${tag} (${money(+who.min)} per job)`, amount: +who.min - did, inst: true, instId: who.id });
  });
  // Percent charges (fuel and delivery, commission) are taken on everything above them, before markup and tax.
  const base = rooms.reduce((a, r) => a + r.total, 0) + jobLines.reduce((a, k) => a + k.amount, 0);
  const pct = ps.extras.map((x, xi) => ({ x, xi })).filter(({ x }) => x.per === 'pct' && +x.amount).map(({ x, xi }) => ({ name: `${x.name} ${+x.amount}%`, amount: base * +x.amount / 100, xi }));
  jobLines.push(...pct);
  const sub = base + pct.reduce((a, k) => a + k.amount, 0);
  // Countertops are added after the charges and markup, at their own price.
  // RULE (Ayden 2026-12-01: "i pay tax on materials so i dont charge the customer any tax"): no sales tax on any bid. A tax %
  // left on an old price sheet is ignored; q.tax stays 0 so no Tax line shows anywhere.
  const topsTotal = rooms.reduce((a, R) => a + R.topsTotal, 0);
  const markup = sub * (+ps.markup || 0) / 100, tax = 0;
  // Linear feet and cabinet total by type, for a price per foot. Cabinets only: tops, molding and charges are left out.
  const perFt = CAT_FT.map(([cat, name]) => { const ks = rooms.flatMap(R => R.cabs).filter(k => k.c.cat === cat && !k.c.noCount), ft = ks.reduce((a, k) => a + k.c.w * (k.n || 1), 0) / 12, total = ks.reduce((a, k) => a + k.total, 0); return { cat, name, n: ks.reduce((a, k) => a + (k.n || 1), 0), ft, total, rate: ft ? total / ft : 0 }; });
  const total = sub + markup + topsTotal + tax, payments = (ps.payments || []).map((x, pi) => ({ x, pi })).filter(({ x }) => +x.pct).map(({ x, pi }) => ({ name: x.name, pct: +x.pct, amount: total * x.pct / 100, pi }));
  return { rooms, jobLines, sub, markup, topsTotal, tax, total, payments, sq: addSq(rooms.map(R => R.sq)), perFt };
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
  if (q.markup) end(`Markup ${ps.markup}%`, m(q.markup));
  // 0.64.135: countertops after the cabinets' subtotal and markup, at their own price.
  q.rooms.forEach(R => (R.tops || []).forEach(l => rows.push([R.name, '', l.name, '', '', '', '', '', '', '', '', '', '', '', m(l.amount)])));
  if (topRooms(q).length) end('Countertops', m(q.topsTotal));
  if (q.tax) end(`Tax ${ps.tax}%`, m(q.tax));
  end('Total', m(q.total));
  q.payments.forEach(x => end(`${x.name} (${x.pct}%)`, m(x.amount)));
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
  const sheetPick = `<label class="prx-sheet"><span>Price sheet</span><select data-act-change="ps-pick" aria-label="Price sheet">${(() => { const fq = (ui.psFind || '').toLowerCase(), l = [...PRICES].sort((x, y) => String(x.name).localeCompare(String(y.name), undefined, { numeric: true })).filter(p => !fq || p === ps || String(p.name).toLowerCase().includes(fq)); return l.map(p => `<option value="${p.id}"${p.id === ps.id ? ' selected' : ''}>${esc(p.name)}</option>`).join(''); })()}</select></label>${PRICES.length > 5 ? `<input type="search" class="ps-find" value="${esc(ui.psFind || '')}" placeholder="Find a sheet" aria-label="Find a price sheet">` : ''}`;
  const tabs = `<div class="setx-tabs prx-tabs" role="tablist">${[['quote', 'Quote', 'list'], ['edit', 'Edit prices', 'sliders'], ['order', 'Order', 'download'], ...(typeof profitCard === 'function' ? [['profit', 'Profit', 'tag']] : [])].map(([k, l, ic]) => `<button role="tab" data-act="price-view" data-id="${k}" aria-selected="${view === k}">${icon(ic)}${l}</button>`).join('')}</div>`;
  const body = view === 'profit' && typeof profitCard === 'function' ? profitCard(eps, q) : view === 'edit' ? priceEditor(ps) : view === 'order' ? `<div class="prx-order">${buyList()}</div>${exportHTML(false)}` : priceQuote(eps, q);
  const b = (act, ic, l, x = '') => `<button class="btn${x}" data-act="${act}">${icon(ic)}${l}</button>`;
  const acts = `<div class="prx-acts">
    ${b('quote-print', 'print', 'Print or save quote', ' primary')}
    ${b('quote-copy', 'copy', 'Copy quote CSV')}${inHub() ? b('quote-save', 'folder', 'Save quote to Files') : ''}
    <span class="edx-sep"></span><div class="prx-acth">Price sheet</div>
    ${b('ps-new', 'plus', 'New sheet')}${b('ps-dup', 'copy', 'Copy this sheet')}${b('ps-export', 'download', 'Save sheet as file')}
    <label class="btn">${icon('upload')}Open sheet file<input type="file" accept=".json,application/json" data-ps-import hidden></label>
    <span class="ed-gap"></span>${PRICES.length > 1 ? `<button class="btn danger" data-act="ps-del">${icon('trash')}${ui.psConfirm ? 'Click again to delete' : 'Delete this sheet'}</button>` : ''}</div>`;
  $('#tab-pricing').innerHTML = `<div class="prx"><aside class="prx-side">${priceSide(ps, q, view)}</aside>
    <section class="prx-main"><div class="prx-top"><h2>Pricing</h2>${tabs}<div class="prx-r">${sheetPick}${installerPick(ps)}</div></div><div class="prx-body ${view}">${body}</div></section>${acts}</div>`;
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
const SUM_GROUPS = [['box', 'Cabinet boxes', 'box'], ['dd', 'Doors and drawers', 'door'], ['hw', 'Hardware', 'tag'], ['ins', 'Shelves and inserts', 'shelf'], ['panels', 'Panels and fillers', 'ends'],
  ['own', 'Products priced on their own', 'stack'], ['tops', 'Countertops', 'ruler'], ['mold', 'Molding', 'ruler'], ['inst', 'Installation', 'home'], ['other', 'Other charges', 'plus']];
function jobSummary(ps, q) {
  const ks = q.rooms.flatMap(R => R.cabs), xb = f => ks.reduce((a, k) => a + (+(k.xb || {})[f] || 0), 0);
  const ls = q.rooms.flatMap(R => R.lines).concat(q.jobLines.filter(l => l.xi == null));
  const grpOf = l => l.inst ? 'inst' : l.grp || (/^Molding \(/.test(l.name) ? 'mold' : l.top ? 'tops' : 'other');
  // Lines of one kind across rooms add into one row: "Installation, base cabinets" from every room is one number.
  const lineRows = g => { const m = new Map(); ls.filter(l => grpOf(l) === g).forEach(l => { const n = (g === 'own' ? String(l.name).replace(/^\S+ /, '').replace(/ \([^()]*\)$/, '') : String(l.name).replace(/ \((?:[^()]|\([^()]*\))*\)$/, '')).replace(/^(Panel|Installation), (.)/, (_, a, ch) => ch.toUpperCase()).replace(/, (left|right) side$|, (inner|outer) face$/, ''); m.set(n, (m.get(n) || 0) + l.amount); }); return [...m]; };
  // Hardware by kind, at the sheet's price each with the hardware markup, like each cabinet's Hardware.
  const hwT = sumK(ks, 'hardware'), hwOn = ps.hardware && ps.hardware.on, hwM = gMark(ps, 'hardware'), hwK = {};
  if (hwOn) ks.forEach(k => Object.entries(k.bom || {}).forEach(([n, x]) => { const g = hwKindOf(n), key = g === 'hinge' ? 'Hinges and plates' : g === 'slide' ? 'Drawer guides and locks' : g === 'pull' ? 'Pulls and knobs' : 'Other hardware'; hwK[key] = (hwK[key] || 0) + x * (+((ps.hardware.items || {})[n]) || 0) * hwM; }));
  const hwRows = Math.abs(Object.values(hwK).reduce((a, x) => a + x, 0) - hwT) < 0.005 ? ['Hinges and plates', 'Drawer guides and locks', 'Pulls and knobs', 'Other hardware'].filter(n => hwK[n]).map(n => [n, hwK[n]]) : [['Hardware', hwT]];
  const rows = {
    box: [['Cabinet charge', sumK(ks, 'box')], ['Materials and banding', sumK(ks, 'materials')], ['Paint', sumK(ks, 'paint')], ['Prefinished edgebanding', sumK(ks, 'banding')], ...lineRows('box'), ['Cabinet price boxes and upcharges', sumK(ks, 'custom') + sumK(ks, 'upcharge')]],
    dd: [['Doors and drawer fronts', sumK(ks, 'doors')], ['Drawer boxes', xb('boxes')], ['Charge per drawer', xb('drawers')]],
    hw: [...hwRows, ['Pull and knob drilling', xb('pulls')]],
    ins: [['Shelves', xb('shelves')], ['Inserts and accessories', xb('inserts')]],
    panels: [['End panels and fillers', sumK(ks, 'ends')], ...lineRows('panels')],
    own: lineRows('own'), tops: lineRows('tops'), mold: lineRows('mold'), inst: lineRows('inst'), other: lineRows('other')
  };
  const groups = SUM_GROUPS.map(([id, name, ic]) => { const r = rows[id].filter(x => Math.abs(x[1]) >= 0.005); return { id, name, ic, rows: r, total: r.reduce((a, x) => a + x[1], 0) }; }).filter(g => g.rows.length);
  const pct = q.jobLines.filter(l => l.xi != null), before = q.sub - pct.reduce((a, l) => a + l.amount, 0);
  return { groups, before, pct, sum: groups.reduce((a, g) => a + g.total, 0) };
}
// The card at the top of Pricing › Quote: each group with its total and what is in it, then the charges and the total.
function summaryCard(ps, q) {
  const sm = jobSummary(ps, q), apart = prxApart(), pctOf = v => q.total ? ` <em>${NF0.format(Math.round(v / q.total * 100))}%</em>` : '';
  // With the charges in, each group carries its share of them by its price, like the rooms do.
  const allIn = q.sub + q.markup, k = !apart && Math.abs(sm.before) > 1e-9 ? allIn / sm.before : 1, gT = apart ? sm.groups.map(g => g.total) : spreadCents(sm.groups.map(g => g.total), allIn);
  const charges = sm.pct.reduce((a, l) => a + l.amount, 0) + q.markup;
  const MAX = 6, grp = (g, gi) => { const r = g.rows.length > MAX + 1 ? [...g.rows.slice(0, MAX), [`${g.rows.length - MAX} more`, g.rows.slice(MAX).reduce((a, x) => a + x[1], 0)]] : g.rows;
    return `<div class="prx-sg"><div class="prx-sgh">${icon(g.ic)}<span>${esc(g.name)}</span></div><div class="prx-sgt">${money(gT[gi])}${pctOf(gT[gi])}</div>${g.rows.length > 1 || g.rows[0][0] !== g.name ? `<table><tbody>${r.map(([n, v]) => `<tr><td>${esc(n)}</td><td class="n">${money(v * k)}</td></tr>`).join('')}</tbody></table>` : ''}</div>`; };
  const topT = topRooms(q).length ? [['Countertops (separate)', q.topsTotal, 'b']] : [];
  const tail = apart ? [['Before charges', sm.before, 'b'], ...sm.pct.map(l => [l.name, l.amount]), ...(q.markup ? [[`Markup ${NF0.format(+ps.markup || 0)}%`, q.markup]] : []), ...topT, ...(q.tax ? [[`Tax ${+ps.tax || 0}%`, q.tax]] : [])]
    : [[topT.length ? 'Cabinets subtotal' : 'Subtotal', allIn, 'b'], ...topT, ...(q.tax ? [[`Tax ${+ps.tax || 0}%`, taxShown(q)]] : [])];
  const names = [...sm.pct.map(l => l.name.replace(/ [\d.]+%$/, '').toLowerCase()), ...(q.markup ? ['markup'] : [])];
  const note = !apart && Math.abs(charges) >= 0.005 ? `<div class="note prx-sumn">Every price here includes ${names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0] || 'the charges'} (${money(charges)}), spread over each group and room by its price.${topT.length ? ' Countertops are priced on their own, with no charges or markup.' : ''}</div>` : '';
  const btn = `<button class="btn sm prx-apart" data-act="prx-apart" title="${apart ? 'Put the charges and markup back inside each room and group price' : 'Show fuel, marketing, commission and markup on their own lines (for you, not the customer)'}">${icon(apart ? 'check' : 'list')}${apart ? 'Charges shown apart' : 'Show charges apart'}</button>`;
  return `<div class="psec box prx-sum" id="prx-room-sum">${secHead('list', 'Job summary', 'teal')}<div>
    <div class="prx-sgs">${sm.groups.map(grp).join('')}</div>
    <div class="prx-sumt"><div class="prx-sumc">${tail.map(([n, v, b]) => `<span${b ? ' class="b"' : ''}>${esc(n)} <b>${money(v)}</b></span>`).join('')}</div>${btn}<div class="prx-sumg"><span>Total</span><b>${money(q.total)}</b></div></div>${note}</div></div>`;
}
function priceSide(ps, q, view) {
  const nCab = q.rooms.reduce((a, R) => a + R.cabs.length * (R.n || 1), 0);
  const tone = { Base: 'amber', Wall: 'blue', Tall: 'violet' };
  const tiles = q.perFt.map(t => `<div class="prx-ft ${tone[t.cat] || 'teal'}"><span>${esc(t.name)}</span><b>${t.n ? money(t.rate) + '<em>/ft</em>' : '–'}</b><small>${t.n ? `${ftLen(t.ft)} ft · ${money(t.total)}` : 'None in this job'}</small></div>`).join('');
  // The percents are edited right here (Ayden 2026-11-18); they save to the price sheet like Edit prices does.
  const pin = (ref, f, v, label) => ref === 'psh:' + ps.id && ovTyped(jobOvVal('_', f)) ? `<span class="prx-pct pq-jobpct" title="This job's own (Edit prices › This job only)">${NF0.format(+jobOvVal('_', f))}% <span class="chip ok">this job</span></span>` : `<span class="prx-pct">${ctl(ref, f, v ?? 0, 'num', { label })}%</span>`, R = 'psh:' + ps.id, X = i => `pshp:${ps.id}:extras.${i}`;
  const pcts = ps.extras.map((x, i) => ({ x, i })).filter(({ x }) => x.per === 'pct').map(({ x, i }) => { const l = q.jobLines.find(k => k.xi === i);
    return `<tr><td>${esc(x.name)} ${pin(X(i), 'amount', x.amount, x.name + ' percent')}</td><td class="n">${money(l ? l.amount : 0)}</td></tr>`; }).join('');
  const topAmt = q.topsTotal;
  const topRow = topRooms(q).length || q.rooms.some(R => R.topsAny) || S.job.topSq != null ? `<tr class="prx-topsq"><td>Countertops <span class="prx-pct">$${ctl('job', 'topSq', topSqJob(ps), 'num', { label: 'Countertops dollars per square foot for the job', blank: true, ph: topSqRate(ps) })}/sq ft</span></td><td class="n">${money(topAmt)}</td></tr>` : '';
  // 0.64.116: one line per group of the Quote's Job summary (the summary card has what is in each).
  const sm = jobSummary(ps, q), subs = sm.groups.filter(g => g.id !== 'tops' || !topRow).map(g => `<tr class="sub"><td>${esc(g.name)}</td><td class="n">${money(g.total)}</td></tr>`).join('');
  const tot = `<table class="prx-tot"><tbody>${subs}<tr class="subt"><td>Before charges</td><td class="n">${money(sm.before)}</td></tr>${pcts}
    <tr><td>Subtotal</td><td class="n">${money(q.sub)}</td></tr><tr><td>Markup ${pin(R, 'markup', ps.markup, 'Markup percent')}</td><td class="n">${money(q.markup)}</td></tr>${topRow}
    <tr class="grand"><td>Total</td><td class="n">${money(q.total)}</td></tr>${(ps.payments || []).map((x, i) => { const p = q.payments.find(y => y.pi === i);
      return `<tr class="pay"><td>${esc(x.name)} ${pin(`pshp:${ps.id}:payments.${i}`, 'pct', x.pct, x.name + ' percent')}</td><td class="n">${money(p ? p.amount : 0)}</td></tr>`; }).join('')}</tbody></table>`;
  const jump = view === 'edit' ? ''
    : view === 'quote' ? `<nav class="prx-nav"><a href="#prx-room-sum" data-act="prx-jump" data-id="room-sum">${icon('list')}<span>Job summary</span></a><div class="prx-navh">Rooms</div>${(() => { const ai = prxApart() ? null : roomsAllIn(q); return q.rooms.map((R, i) => `<a href="#prx-room-${i}" data-act="prx-jump" data-id="room-${i}">${icon('home')}<span>${esc(R.name)}</span><b>${money(ai ? ai[i].price : R.total)}</b></a>`).join('')
      // 0.64.118 (Ayden 2026-12-01: room prices typed into QuickBooks came to $45 less than the total): the rooms' sum is shown
      // under them, with tax when there is any, and Copy room prices puts every room and its price on the clipboard to paste.
      + (topRooms(q).length ? `<a href="#prx-room-tops" data-act="prx-jump" data-id="room-tops">${icon('ruler')}<span>Countertops</span><b>${money(q.topsTotal)}</b></a>` : '')
      + (ai ? `<div class="prx-navsum"><span>${q.rooms.length} rooms add up to</span><b>${money(ai.reduce((a, x) => a + Math.round(x.price * 100), 0) / 100)}</b>${topRooms(q).length ? `<span>+ countertops ${money(q.topsTotal)}</span>` : ''}${q.tax ? `<span>+ tax ${money(taxShown(q))}</span>` : ''}<button class="btn sm" data-act="prx-copy-rooms" title="Every room and its price, one per line, to paste into QuickBooks or a spreadsheet">${icon('copy')}Copy room prices</button></div>` : ''); })()}<a href="#prx-room-hw" data-act="prx-jump" data-id="room-hw">${icon('tag')}<span>Hardware</span><b>${NF0.format(q.rooms.reduce((a, R) => a + Object.values(R.hw || {}).reduce((b, x) => b + x, 0), 0))} pcs</b></a><a href="#prx-room-paint" data-act="prx-jump" data-id="room-paint">${icon('palette')}<span>Paint</span><b>${sqft(q.sq.total)} sq ft</b></a></nav>` : '';
  return `<div class="prx-grand"><span>Total for ${esc(S.job.name)}</span><b>${money(q.total)}</b><small>${nCab} cabinets · ${sqft(q.sq.total)} sq ft paint</small></div>
    <div class="prx-fts">${tiles}</div>${tot}${jump}`;
}
const topSqRate = ps => { const v = ((ps || {}).topSq || {}).rate; return v !== '' && v != null && isFinite(+v) ? +v : 70; };
// Countertop $/sq ft: a room's own rate, else the job's (Pricing › Quote, left side), else the price sheet's (Ayden 2026-11-19).
const numOr = (v, d) => v !== '' && v != null && isFinite(+v) ? +v : d;
const topSqJob = ps => numOr(S.job.topSq, topSqRate(ps));
const topSqFor = (ps, r) => numOr(r && r.topSq, topSqJob(ps));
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
const topRateOf = (ps, room, t) => numOr(t && t.rate, t && woodTop(t.tpl) ? woodTopRate(ps) : topSqFor(ps, room));
// Quote's installer pick, down the right with the quote buttons.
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
  // Paint is inside each cabinet's price, so every room's total is what to quote for that room.
  const paintNote = R => R.sq.total ? `<span class="note">Includes ${sqft(R.sq.total)} sq ft paint${+paintOf(ps).rate ? `, ${money(R.cabs.reduce((a, k) => a + k.paint, 0))}` : ''}</span>` : '';
  // A room can fold to one line (name and total) so every room's price shows at a glance. Folding only hides the table.
  // 0.64.116: the cabinet columns add up to the cabinet's total (paint and custom prices have their own), each named like a
  // group of the Job summary, and a column that is $0 on every cabinet in the job is left out.
  const allK = q.rooms.flatMap(R => R.cabs), X = (k, f) => +(k.xb || {})[f] || 0;
  const COLS = [['Cabinet', k => k.box], ['Doors, fronts', k => k.doors], ['Drawers', k => X(k, 'boxes') + X(k, 'drawers')], ['Shelves, inserts', k => X(k, 'shelves') + X(k, 'inserts')],
    ['Panels, fillers', k => k.ends], ['Hardware', k => k.hardware + X(k, 'pulls')], ['Materials', k => k.materials], ['Paint', k => k.paint + (k.banding || 0)], ['Custom', k => (k.custom || 0) + (k.upcharge || 0)]]
    .filter(([, f]) => allK.some(k => Math.abs(f(k)) >= 0.005));
  const nC = COLS.length + 3;
  const cabRow = k => `<tr><td class="prx-cn"><span class="chip cab">${k.label}</span> <span title="${esc(k.c.name)}">${esc(k.c.name)}</span>${k.n > 1 ? ` <span class="prx-pct" title="${k.n} rooms the same, ${money(k.total / k.n)} each">× ${k.n}</span>` : ''}</td><td class="n">${fmtLen(k.c.w)} × ${fmtLen(k.c.h)} × ${fmtLen(k.c.d)}</td>${COLS.map(([h, f]) => { const v = f(k); return `<td class="n${Math.abs(v) < 0.005 ? ' z' : ''}"${h === 'Paint' && k.sq.total ? ` title="${sqft(k.sq.total)} sq ft"` : ''}>${Math.abs(v) < 0.005 ? '–' : money(v)}</td>`; }).join('')}<td class="n"><b>${money(k.total)}</b></td></tr>`;
  const subRow = ks => `<tr class="sub"><td colspan="2">Cabinets (${ks.length}${ks[0] && ks[0].n > 1 ? ` × ${ks[0].n}` : ''})</td>${COLS.map(([, f]) => `<td class="n">${money(ks.reduce((a, k) => a + f(k), 0))}</td>`).join('')}<td class="n">${money(sumK(ks, 'total'))}</td></tr>`;
  const ai = prxApart() ? null : roomsAllIn(q);
  const room = (R, i) => { const shut = roomShut(R.r), A = ai && ai[i], price = A ? A.price : R.total; return `<div class="psec box prx-room${shut ? ' shut' : ''}" id="prx-room-${i}"><button class="sechead teal prx-fold" data-act="prx-fold" data-id="${esc(R.r.id)}" aria-expanded="${!shut}" title="${shut ? 'Show' : 'Hide'} this room's cabinets">${icon('chevr', shut ? '' : 'rot90')}<span>${esc(R.name)}</span>${shut ? `<span class="prx-n">${R.cabs.length} ${R.cabs.length === 1 ? 'cabinet' : 'cabinets'}</span>` : ''}</button><div class="prx-roomh">${R.n > 1 ? `<span class="prx-pct prx-roomn" title="Drawn once, priced ${R.n} times. Change how many on the room's card (Job tab) or the Room details panel.">${R.n} the same, ${money(R.each)} each before charges</span>` : ''}${shut ? '' : paintNote(R)}${INSTALLERS.length ? `<span class="prx-pct prx-roominst">Installer ${ctl('room:' + R.r.id, 'installer', R.r.installer || '', 'select', { label: R.r.name + ' installer', options: [{ v: '', l: `Same as the job${jobInstaller(ps) ? ` (${jobInstaller(ps).name})` : ' (none)'}` }, ...INSTALLERS.map(i => ({ v: i.id, l: i.name })), { v: 'none', l: 'No installer' }] })}</span>` : ''}<b class="money"${A ? ` title="${money(R.total)} before the charges, plus ${money(A.share)}"` : ''}>${money(price)}</b></div>${shut ? '</div>' : `<div class="tscroll"><table class="t quote prx-qt">
    <thead><tr><th>Cabinet</th><th class="r">Size</th>${COLS.map(([h]) => `<th class="r">${h}</th>`).join('')}<th class="r">Total</th></tr></thead>
    <tbody>${R.cabs.map(cabRow).join('') || (R.lines.some(l => l.own) ? '' : `<tr><td colspan="${nC}" class="muted">No cabinets yet</td></tr>`)}${R.cabs.length ? subRow(R.cabs) : ''}
    ${R.lines.map(l => `<tr class="extra"><td colspan="${nC - 1}">${esc(l.name)}</td><td class="n">${money(l.amount)}</td></tr>`).join('')}${A && Math.abs(A.share) >= 0.005 ? `<tr class="rsub"><td colspan="${nC - 1}">Before charges</td><td class="n">${money(R.total)}</td></tr><tr class="extra"><td colspan="${nC - 1}">Share of charges and markup (by price)</td><td class="n">${money(A.share)}</td></tr><tr class="rtot"><td colspan="${nC - 1}">${esc(R.name)} price</td><td class="n">${money(price)}</td></tr>` : R.lines.length ? `<tr class="rtot"><td colspan="${nC - 1}">${esc(R.name)} total</td><td class="n">${money(R.total)}</td></tr>` : ''}</tbody></table></div></div>`}`; };
  const anyOpen = q.rooms.some(R => !roomShut(R.r));
  const fold = q.rooms.length > 1 ? `<button class="btn" data-act="prx-fold-all" data-id="${anyOpen ? 'shut' : 'open'}">${icon('chevr', anyOpen ? '' : 'rot90')}${anyOpen ? 'Collapse all rooms' : 'Expand all rooms'}</button>` : '';
  return `${summaryCard(ps, q)}<div class="prx-qh"><div class="note help">Per foot is each type's cabinet total over its width in feet. Tops, molding, installation and extra charges are not in it.</div>${fold}</div>${typeof whatIfCard === 'function' ? whatIfCard(ps, q) : ''}${q.rooms.map(room).join('')}${topsCard(ps, q)}${typeof bidQuoteCard === 'function' ? bidQuoteCard() : ''}${typeof jobLinesCard === 'function' ? jobLinesCard() : ''}${hardwareCard(ps, q)}${paintCard(ps, q)}`;
}
// 0.64.135 (Ayden 2026-12-01: "keep the countertop price completely separated from the rest of the bid"): every room's
// countertops in one card after the rooms, with their own total. Not in any room's price, and no charges or markup on them.
function topsCard(ps, q) {
  // Rooms whose tops are all $0 (stone bought elsewhere) get a row too, so their $/sq ft can still be set; not printed.
  const Rs = q.rooms.filter(R => (R.tops && R.tops.length) || R.topsAny); if (!Rs.length) return '';
  const rate = R => `<span class="prx-pct prx-roomtop">$${ctl('room:' + R.r.id, 'topSq', R.r.topSq ?? '', 'num', { label: R.r.name + ' countertops dollars per square foot', blank: true, ph: topSqJob(ps) })}/sq ft</span>`;
  return `<div class="psec box prx-room prx-tops" id="prx-room-tops">${secHead('ruler', 'Countertops (separate from the cabinets)', 'amber')}<div><div class="tscroll"><table class="t quote prx-qt">
    <thead><tr><th>Room</th><th>Countertops</th><th class="r">Price</th></tr></thead><tbody>
    ${Rs.map(R => !R.tops.length ? `<tr><td><b>${esc(R.name)}</b> ${rate(R)}</td><td class="muted">No charge (not on the bid)</td><td class="n">–</td></tr>` : R.tops.map((l, i) => `<tr><td>${i ? '' : `<b>${esc(R.r.name)}</b> ${rate(R)}`}</td><td>${esc(l.name)}</td><td class="n">${money(l.amount)}</td></tr>`).join('')).join('')}
    <tr class="rtot"><td colspan="2">Countertops total</td><td class="n">${money(q.topsTotal)}</td></tr></tbody></table></div>
    <div class="note">Priced at each top's $/sq ft (a room's own rate here, else the job's on the left). Not in the room prices above, and no fuel, marketing, commission or markup on them.${q.tax ? ' Tax is added on them.' : ''}</div></div></div>`;
}
// Which rooms are folded on Pricing › Quote, per job, kept on this computer. Only the view; prices are untouched.
const PRX_FOLD_KEY = () => KEY + '.prxfold';
function prxFold() { if (!ui.prxFold) { try { ui.prxFold = JSON.parse(localStorage.getItem(PRX_FOLD_KEY()) || '{}'); } catch (_) { ui.prxFold = {}; } } return ui.prxFold; }
const roomFoldKey = r => (S.job.id || S.job.name || '') + '/' + r.id;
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
    <tr class="grand"><td>Total</td>${q.rooms.length > 1 ? q.rooms.map(R => `<td class="n">${sqft(R.sq.total)}</td>`).join('') : ''}<td class="n">${sqft(q.sq.total)}</td></tr>
    ${+po.rate ? `<tr><td>Paint price, in the room totals</td>${q.rooms.length > 1 ? q.rooms.map(R => `<td class="n">${money(R.cabs.reduce((a, k) => a + k.paint, 0))}</td>`).join('') : ''}<td class="n">${money(q.rooms.reduce((a, R) => a + R.cabs.reduce((b, k) => b + k.paint, 0), 0))}</td></tr>` : ''}
    ${q.sq.eb ? `<tr><td>Prefinished, edgebanding only</td>${q.rooms.length > 1 ? q.rooms.map(R => `<td class="n">${sqft(R.sq.eb)}</td>`).join('') : ''}<td class="n">${sqft(q.sq.eb)}</td></tr>${+po.ebRate ? `<tr><td>Edgebanding price, in the room totals</td>${q.rooms.length > 1 ? q.rooms.map(R => `<td class="n">${money(R.cabs.reduce((a, k) => a + (k.banding || 0), 0))}</td>`).join('') : ''}<td class="n">${money(q.rooms.reduce((a, R) => a + R.cabs.reduce((b, k) => b + (k.banding || 0), 0), 0))}</td></tr>` : ''}` : ''}</tbody></table></div>
    <div class="note">Doors and fronts count their full size${po.bothSides ? ' on both faces' : ', one face'}. Panels, fillers and toe skins count their outside face. Finished interiors count the inside of the box and both faces of shelves. Surfaces cut from a prefinished material (set in Libraries › Materials) are not painted; they count as edgebanding at ${money(+po.ebRate || 0)} per sq ft.${+po.rate ? ` Priced at ${money(+po.rate)} per sq ft, already inside each cabinet's and each room's price.` : ' Set a price per sq ft on the price sheet to put paint into each room\'s price.'}</div></div></div>`;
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
const PRICE_SECS = [['cab', 'Cabinets', 'box', 'Cabinets'], ['prod', 'Products with own price', 'stack', 'Cabinets'], ['drawers', 'Shelves and drawers', 'shelf', 'Cabinets'], ['panels', 'Panels and fillers', 'ends', 'Cabinets'], ['addons', 'Other add-ons', 'plus', 'Cabinets'],
  ['doors', 'Doors and fronts', 'door', 'Materials and finish'], ['mats', 'Materials', 'palette', 'Materials and finish'], ['hw', 'Hardware', 'sliders', 'Materials and finish'], ['paint', 'Paint and edgebanding', 'palette', 'Materials and finish'], ['tops', 'Countertops and molding', 'ruler', 'Materials and finish'],
  ['labor', 'Labor and installers', 'home', 'Job'], ['markup', 'Markup and charges', 'tag', 'Job'], ['pay', 'Payment schedule', 'list', 'Job'], ['lib', 'Door styles, materials, inserts', 'tag', 'Job']];
// Plain names for the sheet's adders (a label PRICE_ADDERS has that isn't here is used as it is).
const PQ_ADD = { perShelf: ['Adjustable shelf', '$ each'], perDrawer: ['Drawer, extra charge', '$ each', 'On top of the drawer box price. Slides are hardware.'], dbxUp: ['Solid wood drawer boxes, % markup', '%', 'On the supplier average for that box.'], dbxMin: ['Solid wood drawer boxes, at least over the average', '$ each'],
  perPull: ['Pull or knob, drilling and putting on', '$ each'], perFiller: ['Filler, cutting to fit', '$ each', 'On top of its material.'], perLamBottom: ['Laminated wall cabinet bottom, labor', '$ each'],
  lamSq: ['Laminate for those bottoms', '$ per sq ft', 'Waste is added.'], perBracket: ['Concealed floating shelf bracket', '$ each'], perBlocking: ['In-wall blocking for a floating shelf', '$ each'], scribeWall: ['Scribe to a wall', '$ per wall', 'Each wall marked Scribe: fillers and panels are scribed to it.'] };
const pqHasAdder = k => PRICE_ADDERS.some(a => a[0] === k);
const pqFmt = (v, unit) => /^%/.test(unit || '') ? `${NF0.format(+v || 0)}%` : money(+v || 0);
// One price row. In the shop it edits the sheet; for this job it edits the job's own number, blank = the shop price.
function pqRow(cx, gp, k, label, shopVal, unit = '$', hint = '', x = {}) {
  const jv = jobOvVal(gp, k), on = ovTyped(jv);
  let input, mark = '';
  if (cx.job) {
    input = ctl('pjs:' + gp, k, on ? jv : '', 'num', { label: `${label}, this job`, blank: true, ph: String(+shopVal || 0) });
    mark = on ? `<button class="pq-back" data-act="pjo-reset" data-id="${esc(gp + '|' + k)}" title="Use the shop price again">${icon('undo')}Shop ${pqFmt(shopVal, unit)}</button>` : '<span class="pq-shop">shop</span>';
  } else {
    const ref = gp === '_' ? 'psh:' + cx.ps.id : `pshp:${cx.ps.id}:${gp}`;
    input = ctl(ref, k, shopVal ?? (x.blank ? '' : 0), 'num', { label, blank: !!x.blank, ph: x.ph || '' });
    if (on && !cx.lib) mark = `<span class="pq-jobnote" title="${esc(S.job.name)} has its own price for this (This job only)">This job ${pqFmt(jv, unit)}</span>`;
  }
  return `<div class="pq-row${on && cx.job ? ' jov' : ''}"><span class="pq-l"${hint ? ` title="${esc(hint)}"` : ''}>${label}${hint ? '<i class="pq-i" aria-hidden="true">i</i>' : ''}</span><span class="pq-in">${input}<em>${unit}</em></span><span class="pq-m">${mark}</span></div>`;
}
const pqAdd = (cx, k) => { if (!pqHasAdder(k)) return ''; const [l, u, h] = PQ_ADD[k] || [(PRICE_ADDERS.find(a => a[0] === k) || [])[1] || k, '$']; return pqRow(cx, 'adders', k, l, cx.ps.adders[k], u, h || ''); };
const pqSub = t => `<div class="pq-sub">${t}</div>`;
const pqGo = (tab, label) => `<button class="linkbtn pq-go" data-act="ps-go" data-id="${tab}">${label} ${icon('chevr')}</button>`;
const pqSec = (id, ic, title, tone, body, head = '') => `<div class="pq-sec" id="ps-${id}" data-cat="${id}"><div class="pq-sech">${icon(ic)}<h3>${title}</h3>${head ? `<div class="pq-secr">${head}</div>` : ''}</div><div class="pq-body">${body}</div></div>`;
// A switch that belongs to the price level (Added to cabinets): shown, not changed, on This job only.
const pqSwitch = (cx, act, on) => cx.job ? `<span class="pq-shop">${on ? 'Added to cabinets' : 'Not added'} (shop setting)</span>` : toggleBtn(act, on, on ? 'Added to cabinets' : 'Not added');
// Hardware lines by kind, like the hardware library.
function hwKindOf(n) { const h = S.hardware.find(x => n === x.name || n.startsWith(x.name + ' ') || n === x.bomExtra); return h ? h.kind : ''; }
function priceEditor(ps, lib = false) {
  const job = !lib && ui.psMode === 'job', cx = { ps, job, lib }, P = path => 'pshp:' + ps.id + ':' + path;
  const used = {}; allCabs().forEach(c => inRoomOf(c, () => Object.keys(buildParts(c).bom).forEach(k => { used[k] = 1; })));
  const priced = o => o && (o.own || o.base !== undefined || o.perFt !== undefined), showProd = !!ui.psProd;
  const prodOv = id => { const o = jobSheetOv()['products.' + id]; return !!o && Object.values(o).some(ovTyped); };
  const prods = S.library.filter(l => l.cat !== 'Shape' && (showProd || priced(ps.products[l.id]) || (job && prodOv(l.id)))).sort((a, b) => !!(ps.products[b.id] || {}).own - !!(ps.products[a.id] || {}).own);
  const hwNames = [...new Set([...Object.keys(used), ...Object.keys(ps.hardware.items)])].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const nOv = jobOvCount(), cnt = typeof COUNT_KINDS !== 'undefined' ? COUNT_KINDS : [];
  const drawLib = typeof LIB_TABS !== 'undefined' && LIB_TABS.some(([k]) => k === 'drawers') ? ['drawers', 'Libraries › Drawer boxes'] : ['materials', 'Libraries › Materials › Material templates'];
  // Which prices are being edited, said in words, with the switch between the shop's and this job's.
  const head = lib ? '' : `<div class="pq-mode${job ? ' job' : ''}"><div class="seg" role="group" aria-label="Which prices to edit">
      <button data-act="ps-mode" data-id="shop" aria-pressed="${!job}">${icon('tag')}Shop prices</button><button data-act="ps-mode" data-id="job" aria-pressed="${job}">${icon('edit')}This job only${nOv ? ` <span class="pq-n">${nOv}</span>` : ''}</button></div>
    <div class="pq-say">${job ? `Prices typed here count for <b>${esc(S.job.name)}</b> only and show in green. Blank uses the shop price (in grey).${nOv ? ` ${nOv} ${nOv === 1 ? 'price is' : 'prices are'} this job's own.` : ''}`
      : `You are editing the <b>${esc(ps.name)}</b> price level in the shop's price library. A change here reaches every job priced on ${esc(ps.name)}${PRICES.length > 1 ? '' : ''}. Also in Libraries › Prices.`}</div>
    ${job && nOv ? `<button class="btn" data-act="pov-clear">${icon('undo')}Reset this job to shop prices</button>` : ''}</div>`;

  // Cabinets: by type, a charge each and per foot of width, in one small table.
  hoodRate(ps);
  const cabRows = ['Base', 'Wall', 'Tall', 'Hood'].map(cat => `<tr><td><span class="catpill cat-${cat === 'Hood' ? 'Wall' : cat}">${cat === 'Hood' ? 'Wood hood' : cat}</span></td><td>${pqRow(cx, 'cab.' + cat, 'base', 'Each', ps.cab[cat].base, '$ each')}</td><td>${pqRow(cx, 'cab.' + cat, 'perFt', 'Per foot', ps.cab[cat].perFt, '$ per ft')}</td></tr>`).join('');
  const prodRows = prods.map(l => { const o = ps.products[l.id] || {}, phv = k => o[k] !== undefined && o[k] !== '' ? o[k] : o.own ? 0 : ps.cab[l.cat][k];
    const cell = k => job ? pqRow(cx, 'products.' + l.id, k, '', phv(k), k === 'base' ? '$ each' : '$ per ft') : `<span class="pq-in">${ctl(P('products.' + l.id), k, o[k] ?? '', 'num', { label: `${l.name} ${k === 'base' ? 'each' : 'per foot'}`, blank: true, ph: String(o.own ? 0 : ps.cab[l.cat][k]) })}<em>${k === 'base' ? '$ each' : '$ per ft'}</em></span>`;
    return `<tr class="pq-srow${o.own ? ' own' : ''}"><td>${esc(l.name)}</td><td><span class="catpill cat-${l.cat}">${l.cat}</span></td><td>${job ? (o.own ? 'Yes' : '<span class="muted">No</span>') : ctl(P('products.' + l.id), 'own', !!o.own, 'bool', { label: l.name + ' has its own price' })}</td><td>${cell('base')}</td><td>${cell('perFt')}</td></tr>`; }).join('');
  const secs = [];
  secs.push(pqSec('cab', 'box', 'Cabinets', 'amber', `<table class="t pq-cab"><thead><tr><th>Type</th><th>Each cabinet</th><th>Per foot of width</th></tr></thead><tbody>${cabRows}</tbody></table>
    <div class="pq-note">Doors, drawers, materials and hardware are added on top of these. A wood hood's row is the whole hood with its sheet goods; paint goes on top.</div>`));
  secs.push(pqSec('prod', 'stack', 'Products with own price', 'violet', `${prods.length ? `<table class="t pq-prod"><thead><tr><th>Product</th><th>Type</th><th title="Priced only by this row: not a cabinet, not in the cabinet count, no installation, doors, materials or hardware">Own price</th><th>Each</th><th>Per foot</th></tr></thead><tbody>${prodRows}</tbody></table>` : '<div class="pq-note">No product has its own price yet. Show all to set one.</div>'}
    <div class="pq-note">Blank uses its type's price. Tick Own price for things that are not cabinets (floating shelves, mantels): the row is their whole price.</div>`,
    `<button class="btn sm" data-act="ps-prod">${showProd ? 'Show priced only' : `Show all ${S.library.filter(l => l.cat !== 'Shape').length}`}</button>`));
  // 0.64.102 (Ayden 2026-12-01: "feels like 3 of these options are the same"): the solid wood box markup, its least-over and
  // this job's on/off are one row: supplier average + [%], at least $[ ] more, On/Off for this job.
  const pqCtl = (gp, k, v, label) => { const jv = jobOvVal(gp, k), on = ovTyped(jv);
    return { on, html: job ? ctl('pjs:' + gp, k, on ? jv : '', 'num', { label: label + ', this job', blank: true, ph: String(+v || 0) }) : ctl(`pshp:${ps.id}:${gp}`, k, v ?? 0, 'num', { label }) }; };
  const dbxRow = () => { if (!pqHasAdder('dbxUp')) return ''; const a = ps.adders, u = pqCtl('adders', 'dbxUp', a.dbxUp, 'Solid wood drawer box markup %'), m = pqCtl('adders', 'dbxMin', a.dbxMin ?? 15, 'Solid wood drawer box, at least $ over the average'), jo = u.on || m.on;
    const back = jo ? `<button class="pq-back" data-act="pjo-reset" data-id="adders|dbxUp" title="Use the shop markup again">${icon('undo')}Shop ${NF0.format(+a.dbxUp || 0)}%</button>${m.on ? `<button class="pq-back" data-act="pjo-reset" data-id="adders|dbxMin" title="Use the shop amount again">${icon('undo')}Shop ${money(+(a.dbxMin ?? 15))}</button>` : ''}` : '';
    const onOff = lib ? '' : ctl('job', 'dbxNoUp', S.job.dbxNoUp ? '1' : '', 'select', { label: 'Solid wood drawer box markup on this job', options: [{ v: '', l: 'On for this job' }, { v: '1', l: 'Off for this job' }] });
    return `<div class="pq-row pq-dbx${jo && job ? ' jov' : ''}"><span class="pq-l" title="What a solid wood box sells for: its supplier (Bywater/Lewis) average plus this markup, and never less than the $ amount over the average. Off for this job sells at the average.">Solid wood drawer boxes<i class="pq-i" aria-hidden="true">i</i></span>
      <span class="pq-in pq-multi"><em>average +</em>${u.html}<em>%, at least $</em>${m.html}<em>more</em>${onOff}</span><span class="pq-m">${back}</span></div>`; };
  secs.push(pqSec('drawers', 'shelf', 'Shelves and drawers', 'blue', `${pqAdd(cx, 'perShelf')}${pqAdd(cx, 'perDrawer')}${dbxRow()}
    <div class="pq-note">Price per drawer box: ${pqGo(drawLib[0], drawLib[1])} · Inserts (roll-outs, trays, lazy susans): ${pqGo('inserts', 'Libraries › Inserts › Insert prices')}</div>`));
  secs.push(pqSec('panels', 'ends', 'Panels and fillers', 'teal', `${PANEL_CATS.map(([k, l]) => pqRow(cx, 'panelAdd', k, `${k} end panel`, (ps.panelAdd || {})[k] ?? 0, '$ each', 'A flat slab end panel or loose panel is its material plus this. A panel in a framed door style is priced as that door instead.')).join('')}${pqAdd(cx, 'perFiller')}`));
  secs.push(pqSec('addons', 'plus', 'Other add-ons', 'rose', `${pqAdd(cx, 'perPull')}${pqAdd(cx, 'perLamBottom')}${pqAdd(cx, 'lamSq')}${pqAdd(cx, 'perBracket')}${pqAdd(cx, 'perBlocking')}
    ${cnt.length ? `${pqSub('Charges by count (each one in a room)')}${cnt.map(([k, l]) => pqRow(cx, 'counts', k, l, (ps.counts || {})[k] ?? '', '$ each', '', { blank: true, ph: '0' })).join('')}` : ''}`));
  const gm = (k, l) => pqRow(cx, 'groupMarkup', k, l, (ps.groupMarkup || {})[k] ?? 0, '%', 'Inside the cabinet prices.');
  secs.push(pqSec('doors', 'door', 'Doors and fronts', 'amber', `${gm('doors', 'Doors and fronts markup')}
    <div class="pq-note">Price per sq ft, per front and minimum are on each door style: ${pqGo('doors', 'Libraries › Doors')}${job ? ' · This job\'s own: Door styles, materials, inserts.' : ''}</div>`, pqSwitch(cx, 'ps-doors', ps.doors.on)));
  secs.push(pqSec('mats', 'palette', 'Materials', 'violet', `${pqRow(cx, 'materials', 'waste', 'Waste', ps.materials.waste, '%', 'Each cabinet pays for the part of a sheet it uses, plus this.')}${gm('materials', 'Materials markup')}
    <div class="pq-note">Price per sheet and edge banding per roll: ${pqGo('materials', 'Libraries › Materials')}</div>`, pqSwitch(cx, 'ps-mats', ps.materials.on)));
  const HWG = [['hinge', 'Hinges and plates'], ['slide', 'Drawer guides and locks'], ['pull', 'Pulls and knobs'], ['', 'Other hardware']], grpOf = n => { const k = hwKindOf(n); return HWG.some(([g]) => g === k) ? k : ''; };
  secs.push(pqSec('hw', 'sliders', 'Hardware', 'slate', `${gm('hardware', 'Hardware markup')}
    ${HWG.map(([g, l]) => { const ns = hwNames.filter(n => grpOf(n) === g); return ns.length ? pqSub(l) + ns.map(n => pqRow(cx, 'hardware.items', n, esc(n), ps.hardware.items[n] ?? 0, '$ each')).join('') : ''; }).join('') || '<div class="pq-note">No hardware on the cabinets yet.</div>'}`, pqSwitch(cx, 'ps-hw', ps.hardware.on)));
  secs.push(pqSec('paint', 'palette', 'Paint and edgebanding', 'blue', `${pqRow(cx, 'paint', 'rate', 'Paint', paintOf(ps).rate, '$ per sq ft', 'Painted surface. 0 shows the square feet only. Which surfaces count is picked on the Quote.')}
    ${pqRow(cx, 'paint', 'ebRate', 'Edgebanding, prefinished parts', paintOf(ps).ebRate, '$ per sq ft', 'Melamine and prefinished parts are not painted; they pay this instead.')}`));
  // Countertops: the job's own $/sq ft was already on the Quote (S.job.topSq); This job only edits that same number.
  const topJob = ovTyped(S.job.topSq), topHint = 'Stone and other bought tops, by the square foot of top. Wood tops have their own price below.';
  const topRow = job ? `<div class="pq-row${topJob ? ' jov' : ''}"><span class="pq-l" title="${topHint}">Countertops<i class="pq-i" aria-hidden="true">i</i></span><span class="pq-in">${ctl('job', 'topSq', topJob ? S.job.topSq : '', 'num', { label: 'Countertops, this job', blank: true, ph: String(topSqRate(ps)) })}<em>$ per sq ft</em></span><span class="pq-m">${topJob ? `<button class="pq-back" data-act="pjo-reset" data-id="@topSq" title="Use the shop price again">${icon('undo')}Shop ${money(topSqRate(ps))}</button>` : '<span class="pq-shop">Shop</span>'}</span></div>`
    : pqRow({ ...cx, lib: true }, 'topSq', 'rate', 'Countertops', topSqRate(ps), '$ per sq ft', topHint).replace('<span class="pq-m"></span>', topJob && !lib ? `<span class="pq-m"><span class="pq-jobnote">This job ${money(+S.job.topSq)}</span></span>` : '<span class="pq-m"></span>');
  const woodRow = pqRow(cx, 'topSq', 'wood', 'Wood tops', woodTopRate(ps), '$ per sq ft', 'Butcher block, endgrain, live edge and wood veneer tops the shop makes. Not changed by the job or room countertop price.');
  const sinkRow = pqRow(cx, 'topSq', 'sink', 'Sink cutout', sinkCutRate(ps), '$ each', 'Each sink cut into a countertop we sell. Shows on the Countertops section, not in the cabinet prices.');
  secs.push(pqSec('tops', 'ruler', 'Countertops and molding', 'stone', `${topRow}${woodRow}${sinkRow}${S.moldings.map(m => pqRow(cx, 'molds', m.id, `${esc(m.name)} molding`, ps.molds[m.id] ?? 0, '$ per ft')).join('')}`));
  const cur = jobInstaller(ps);
  secs.push(pqSec('labor', 'home', 'Labor and installers', 'teal', `${pqAdd(cx, 'scribeWall')}
    ${job ? `<div class="pq-note">Installed by <b>${cur ? esc(cur.name) : 'no installer'}</b> (pick at the top of Pricing). Installer prices are the same for every job: change them under Shop prices.</div>` : `<div class="pq-wide">${installersCard(ps)}</div>`}`));
  const ex = ps.extras.map((x, i) => job ? `<div class="pq-row"><span class="pq-l">${esc(x.name)}</span><span class="pq-in pq-ro">${pqFmt(x.amount, x.per === 'pct' ? '%' : '$')}</span><span class="pq-m pq-shop">${{ job: 'per job', room: 'per room', cabinet: 'per cabinet', pct: 'of the job' }[x.per] || ''}</span></div>`
    : `<div class="xrow pq-wide">${ctl(P('extras.' + i), 'name', x.name, 'text', { label: 'Charge name' })}${ctl(P('extras.' + i), 'amount', x.amount, 'num', { label: 'Amount' })}${ctl(P('extras.' + i), 'per', x.per, 'select', { label: 'Per', options: [{ v: 'job', l: 'Per job' }, { v: 'room', l: 'Per room' }, { v: 'cabinet', l: 'Per cabinet' }, { v: 'pct', l: '% of the job' }] })}<button class="btn sm danger" data-act="ps-x-del" data-id="${i}" aria-label="Remove charge">${icon('trash')}</button></div>`).join('') || '<div class="pq-note">None</div>';
  secs.push(pqSec('markup', 'tag', 'Markup and charges', 'teal', `${job ? '' : `<div class="pq-row"><span class="pq-l">Price level name</span><span class="pq-in pq-txt">${ctl('psh:' + ps.id, 'name', ps.name, 'text', { label: 'Price level name' })}</span><span class="pq-m"></span></div>`}
    ${pqRow(cx, '_', 'markup', 'Markup', ps.markup, '%', 'On the whole job, after the charges below.')}
    ${pqSub(`Extra charges${job ? ' (shop setting)' : ` <button class="btn sm" data-act="ps-x-add">${icon('plus')}Add charge</button>`}`)}${ex}
    ${!job && cnt.length ? `<label class="checkrow pq-wide">${ctl('psh:' + ps.id, 'hideZero', !!ps.hideZero, 'bool', { label: 'Hide lines that come to $0' })} Hide lines that come to $0 on the quote</label>` : ''}`));
  const payT = (ps.payments || []).reduce((a, x) => a + (+x.pct || 0), 0);
  secs.push(pqSec('pay', 'list', 'Payment schedule', 'rose', (ps.payments || []).map((x, i) => job ? `<div class="pq-row"><span class="pq-l">${esc(x.name)}</span><span class="pq-in pq-ro">${NF0.format(+x.pct || 0)}%</span><span class="pq-m"></span></div>`
    : `<div class="xrow pay pq-wide">${ctl(P('payments.' + i), 'name', x.name, 'text', { label: 'Payment' })}${ctl(P('payments.' + i), 'pct', x.pct, 'num', { label: 'Percent of total' })}<button class="btn sm danger" data-act="ps-pay-del" data-id="${i}" aria-label="Remove payment">${icon('trash')}</button></div>`).join('') || '<div class="pq-note">None</div>',
    `<span class="pq-shop"${payT !== 100 ? ' style="color:var(--danger,#c62828)"' : ''}>Adds up to ${payT}%</span>${job ? '' : `<button class="btn sm" data-act="ps-pay-add">${icon('plus')}Add payment</button>`}`));
  if (job) secs.push(pqSec('lib', 'tag', 'Door styles, materials, inserts', 'green', `<div class="pq-wide">${jobPriceCard(ps)}</div>`));
  // The list down the left: one category open at a time, each with how many prices it has (and this job's own).
  const ids = secs.map(h => /data-cat="(\w+)"/.exec(h)[1]), cat = ids.includes(ui.psCat) ? ui.psCat : ids[0];
  const nIn = h => (h.match(/class="pq-row|class="pq-srow/g) || []).length, nJob = h => (h.match(/class="pq-row[^"]*\bjov/g) || []).length;
  const groups = [...new Set(PRICE_SECS.map(x => x[3]))];
  const nav = `<nav class="pq-nav" aria-label="Price categories"><input type="search" class="pq-find" placeholder="Search prices" aria-label="Search prices" value="${esc(ui.psFindQ || '')}">${groups.map(g => `<div class="pq-navh">${g}</div>${PRICE_SECS.filter(x => x[3] === g && ids.includes(x[0])).map(([k, l, ic]) => { const h = secs[ids.indexOf(k)], n = nIn(h), j = nJob(h);
    return `<button class="pq-cat-b" data-act="ps-cat" data-id="${k}" aria-current="${k === cat}">${icon(ic)}<span>${l}</span>${j ? `<b class="pq-n">${j}</b>` : n ? `<em>${n}</em>` : ''}</button>`; }).join('')}`).join('')}</nav>`;
  return `${head}<div class="pq-layout">${nav}<div class="pq-pane">${secs.map((h, i) => h.replace('class="pq-sec"', `class="pq-sec${ids[i] === cat ? ' on' : ''}"`)).join('')}<div class="pq-none">No price matches that search.</div></div></div>`;
}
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
function jobPriceCard(ps) {
  ensureLibPrices(ps);
  const u = libUsage(ps), O = g => id => 'pov:' + g + ':' + id, ov = (ref, k, v, ph, label) => ctl(ref, k, v ?? '', 'num', { blank: true, ph: String(ph), label });
  const lib = tab => `<button class="linkbtn" data-act="tab" data-id="${tab}">Edit library</button>`;
  const rows = [];
  const dIds = Object.keys(u.doors).filter(id => S.doorStyles.some(d => d.id === id));
  if (dIds.length) rows.push(`<tr><td colspan="5" class="grouprow"><b>Door styles (doors, fronts and applied panels), $/sq ft</b> ${lib('doors')}</td></tr>`, ...dIds.map(id => { const d = doorStyle(id), x = u.doors[id]; return `<tr><td>${esc(d.name)}${d.source === 'buyout' ? ' <span class="muted">buyout</span>' : ''}</td><td class="n">${x.n} · ${sqft(x.sq)} sq ft</td><td class="n">${money(+d.rate || 0)}</td><td style="width:120px">${ov(O('door')(id), 'rate', jobOver('door', id).rate, +d.rate || 0, d.name + ' price for this job')}</td><td class="n">${ps.doors.on ? money(x.sq * doorRate(d)) : '<span class="muted">Not added</span>'}</td></tr>`; }));
  const iIds = Object.keys(u.ins);
  if (iIds.length) rows.push(`<tr><td colspan="5" class="grouprow"><b>Inserts, each</b> ${lib('inserts')}</td></tr>`, ...iIds.map(id => { const t = insertType(id), l = insLib(id), o = jobOver('ins', id), per = t.fields.includes('n'); return `<tr><td>${esc(t.name)}<div class="note help">${insOnNote(u.ins[id].on)}</div></td><td class="n">${u.ins[id].n}</td><td class="n">${money(+l.each || 0)}${per && +l.per ? ` + ${money(+l.per)} per piece` : ''}</td><td style="width:120px">${ov(O('ins')(id), 'each', o.each, +l.each || 0, t.name + ' price for this job')}${per ? ov(O('ins')(id), 'per', o.per, +l.per || 0, t.name + ' per piece for this job') : ''}</td><td class="n">${money(allCabs().reduce((a, c) => a + (c.inserts || []).filter(it => insertType(it.type).id === id).reduce((b, it) => b + insertPrice(it), 0), 0))}</td></tr>`; }));
  const mIds = Object.keys(u.mats).filter(id => mat(id));
  if (mIds.length) rows.push(`<tr><td colspan="5" class="grouprow"><b>Materials, $/sheet</b> ${lib('materials')}</td></tr>`, ...mIds.map(id => { const m = mat(id), x = u.mats[id]; return `<tr><td>${swatch(m, 16)} ${esc(m.name)}</td><td class="n">${x.n} parts · ${sqft(x.sq)} sq ft</td><td class="n">${money(+m.cost || 0)}</td><td style="width:120px">${ov(O('mat')(id), 'cost', jobOver('mat', id).cost, +m.cost || 0, m.name + ' price for this job')}</td><td class="n">${ps.materials.on ? money(x.sq * 144 * matSqIn(m, ps)) : '<span class="muted">Not added</span>'}</td></tr>`; }));
  const n = ['door', 'mat', 'ins'].reduce((a, g) => a + Object.values((S.job.priceOver || {})[g] || {}).filter(o => Object.values(o).some(v => v !== '' && v != null)).length, 0);
  return `<div class="psec box prx-sec wide" id="ps-lib">${secHead('tag', 'Door styles, materials and inserts on this job', 'green')}<div class="prx-h"><span class="note">${n ? `${n} changed for ${esc(S.job.name)} only` : 'Blank uses the library price'}</span></div>
    <div class="tscroll"><table class="t"><thead><tr><th>Item</th><th class="r">Used</th><th class="r">Library</th><th>This job</th><th class="r">Comes to</th></tr></thead><tbody>${rows.join('') || '<tr><td colspan="5" class="muted">Nothing from the libraries in this job yet</td></tr>'}</tbody></table></div></div>`;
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
  switch (a) {
    case 'ps-cat': ui.psCat = id; ui.psFindQ = ''; renderPricing(); return;
    case 'ps-mode': ui.psMode = id === 'job' ? 'job' : 'shop'; renderPricing(); return;
    case 'ps-lib': ui.libPs = id; ui.psConfirm = false; renderPricing(); return;
    case 'ps-go': if (id === 'inserts') ui.insView = 'prices'; goTab(id); return;
    case 'pjo-reset': {
      if (id === '@topSq') { mutate(() => { delete S.job.topSq; }); return; }
      const j = id.lastIndexOf('|'), gp = id.slice(0, j), k = id.slice(j + 1);
      mutate(() => { const sh = (S.job.priceOver || {}).sheet || {}; if (sh[gp]) { delete sh[gp][k]; if (!Object.keys(sh[gp]).length) delete sh[gp]; } });
      return;
    }
    case 'price-view': ui.priceView = id; break;
    case 'prx-fold': { const r = S.rooms.find(x => x.id === id); if (r) setRoomShut(r, !roomShut(r)); renderPricing(); return; }
    case 'prx-copy-rooms': { const q = priceJob(ps), ai = roomsAllIn(q), m2 = v => (Math.round(v * 100) / 100).toFixed(2);
      const t = [...ai.map(x => `${x.R.name}\t${m2(x.price)}`), ...(topRooms(q).length ? [`Countertops\t${m2(q.topsTotal)}`] : []), ...(q.tax ? [`Tax ${+ps.tax || 0}%\t${m2(taxShown(q))}`] : []), `Total\t${m2(q.total)}`].join('\n');
      try { navigator.clipboard.writeText(t).then(() => flash(`Copied ${ai.length} room prices`), () => flash('Could not copy')); } catch (_) { flash('Could not copy'); } return; }
    // 0.64.147: a finished job's actual shop hours against the estimate (before tuning), kept on the price sheet's profit settings.
    case 'ps-pfcal': { const sh = jobSheet(ps), act = +S.job.shopHours; if (!(act > 0)) return; const P = profitOf(sh, priceJob(ps)), pf = ps.profit || (ps.profit = {}), cal = pf.cal || (pf.cal = {});
      cal[S.job.id || S.job.name] = { name: S.job.name, est: Math.round((P.raw - P.save) * 10) / 10, act }; savePrices(); flash(`${S.job.name}: ${Math.round(act)} actual hours saved`); renderPricing(); return; }
    case 'ps-pfcal-del': { const cal = (ps.profit || {}).cal; if (cal) { delete cal[id]; savePrices(); } renderPricing(); return; }
    case 'prx-apart': ui.prxApart = !prxApart(); try { localStorage.setItem(PRX_APART_KEY(), ui.prxApart ? '1' : '0'); } catch (_) {} renderPricing(); return;
    case 'prx-fold-all': S.rooms.forEach(r => setRoomShut(r, id === 'shut')); renderPricing(); return;
    case 'prx-jump': { if (id.startsWith('room-') && id !== 'room-paint' && id !== 'room-hw' && id !== 'room-tops') { const R = S.rooms[+id.slice(5)]; if (R && roomShut(R)) { setRoomShut(R, false); renderPricing(); } } const el = document.querySelector(`#tab-${ui.tab === 'prices' ? 'prices' : 'pricing'} #${(id.startsWith('room-') ? 'prx-' : 'ps-') + id}`); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    case 'ps-new': { const n = defaultPriceSheet('New price sheet'); PRICES.push(n); showSheet(n); ui.priceView = 'edit'; break; }
    case 'ps-dup': { const n = { ...clone(ps), id: uid('ps'), name: ps.name + ' copy' }; PRICES.push(n); showSheet(n); break; }
    case 'ps-del': if (!ui.psConfirm) { ui.psConfirm = true; renderPricing(); return; } ui.psConfirm = false; PRICES = PRICES.filter(p => p !== ps);
      if (!onLib || S.job.priceSheet === ps.id || !PRICES.some(p => p.id === S.job.priceSheet)) { S.job.priceSheet = PRICES[0].id; save(); } if (onLib) ui.libPs = PRICES[0].id; break;
    case 'ps-doors': ps.doors.on = !ps.doors.on; break;
    case 'ps-mats': ps.materials.on = !ps.materials.on; break;
    case 'ps-hw': ps.hardware.on = !ps.hardware.on; break;
    case 'ps-prod': ui.psProd = !ui.psProd; renderPricing(); return;
    case 'ps-paint': { const po = paintOf(ps); po[id] = !po[id]; break; }
    case 'ps-export': saveFile(new Blob([JSON.stringify({ cabinetDesignerPriceSheet: 1, sheet: ps }, null, 2)], { type: 'application/json' }), `${fileSafe(ps.name)} price sheet.json`, 'Cabinet Designer/Price sheets'); return;
    case 'quote-print': showQuoteSheet(); return;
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
    case 'qs-save': saveFile(new Blob([quoteFile(ps)], { type: 'text/html' }), `${fileSafe(S.job.name) || 'job'} quote.html`, 'Cabinet Designer'); return;
    case 'qs-close': closeQuoteSheet(); return;
    case 'qs-detail': ui.qsDetail = !ui.qsDetail; showQuoteSheet(); return;
    case 'qs-paint': ui.qsPaint = ui.qsPaint === false; showQuoteSheet(); return;
    case 'pov-clear': mutate(() => { delete S.job.priceOver; delete S.job.topSq; }); flash('This job uses the shop prices again'); return;
    case 'ps-x-add': ps.extras.push({ name: 'New charge', amount: 0, per: 'job' }); break;
    case 'ps-x-del': ps.extras.splice(+id, 1); break;
    case 'ps-pay-add': (ps.payments = ps.payments || []).push({ name: 'Payment', pct: 0 }); break;
    case 'ps-pay-del': (ps.payments || []).splice(+id, 1); break;
    case 'quote-copy': { const t = quoteCSV(ps); try { navigator.clipboard.writeText(t).then(() => flash('Quote copied'), () => flash('Could not copy')); } catch (_) { flash('Could not copy'); } return; }
    case 'quote-save': hubSaveOver(new File([quoteCSV(ps)], `${S.job.name.replace(/[^\w -]/g, '') || 'job'} quote.csv`), 'Cabinet Designer').then(() => flash('Saved to Files › Cabinet Designer'), e => flash('Could not save: ' + e.message)); return;
  }
  if (a !== 'price-view' && a !== 'ps-del') ui.psConfirm = false;
  savePrices(); renderPricing();
}

/* ---------- Saving sheets and quotes as files ---------- */
const fileSafe = n => String(n || '').replace(/[^\w -]/g, '').trim();
// Saves to Files in the hub, or downloads outside it.
function saveFile(blob, name, folder) {
  if (inHub()) return hubSaveOver(new File([blob], name, { type: blob.type }), folder).then(() => flash(`Saved to Files › ${folder.replace('/', ' › ')}`), e => flash('Could not save: ' + e.message));
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000); flash('Downloaded ' + name);
}
// Opens a price sheet file as a new sheet, so it never overwrites one you already have.
function importPriceSheet(file) {
  file.text().then(t => {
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
.qp-side{width:4.2in;max-width:100%}
.qp-notes{margin-top:16px;white-space:pre-wrap;font-size:9.5pt}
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
  const f = detail ? 1 : base > 0 ? (q.sub + q.markup) / base : 1, mm = v => money(v * f);
  const paintOn = !detail && +po.rate > 0, paintOf_ = k => paintOn ? (+k.paint || 0) : 0;
  const cols = detail ? [['box', 'Cabinet'], ...(ps.doors.on ? [['doors', 'Fronts']] : []), ['extras', 'Inserts'], ['ends', 'Panels'], ...(ps.hardware.on ? [['hardware', 'Hardware']] : []), ...(ps.materials.on ? [['materials', 'Materials']] : [])] : [];
  const sqCol = detail && showPaint;
  const types = q.perFt.filter(t => t.n), span = 3 + cols.length + (sqCol ? 1 : 0);
  // 0.64.117: room totals are their all-in share in whole cents, so they add up to the subtotal exactly.
  const ai = new Map(roomsAllIn(q).map(x => [x.R, x.price]));
  const room = R => { const rp = R.cabs.reduce((a, k) => a + paintOf_(k), 0);
    // Customer copy: the rows are rounded together so they add up to the room's price (roomRowsCents).
    const rc = detail ? null : roomRowsCents([...R.cabs.map(k => (k.total - paintOf_(k)) * f), ...(rp ? [rp * f] : []), ...R.lines.map(l => l.amount * f)], ai.get(R));
    const rv = (i, v) => rc ? money(rc[i]) : mm(v), nC = R.cabs.length, nP = rp ? 1 : 0;
    return `<section><h2>${esc(R.name)}</h2>${R.n > 1 ? `<div class="qp-sub">${R.n} rooms the same. Prices below are for all ${R.n}.</div>` : ''}<table><thead><tr><th>#</th><th>Cabinet</th><th>Size (W × H × D)</th>${cols.map(([, l]) => `<th class="r">${l}</th>`).join('')}${sqCol ? '<th class="r">Paint sq ft</th>' : ''}<th class="r">Price</th></tr></thead><tbody>
    ${R.cabs.map((k, ki) => `<tr><td class="tag">${esc(k.label)}</td><td>${esc(k.c.name)}${k.n > 1 ? ` × ${k.n}` : ''}</td><td>${fmtLen(k.c.w)} × ${fmtLen(k.c.h)} × ${fmtLen(k.c.d)}</td>${cols.map(([c]) => `<td class="r">${money(k[c])}</td>`).join('')}${sqCol ? `<td class="r">${sqft(k.sq.total)}</td>` : ''}<td class="r">${rv(ki, k.total - paintOf_(k))}</td></tr>`).join('') || `<tr><td colspan="${span + 1}">No cabinets</td></tr>`}
    ${rp ? `<tr class="line"><td></td><td colspan="${span - 1}">Painting</td><td class="r">${rv(nC, rp)}</td></tr>` : ''}
    ${R.lines.map((l, li) => `<tr class="line"><td></td><td colspan="${span - 1}">${esc(detail ? l.name : lineName(l.name))}</td><td class="r">${rv(nC + nP + li, l.amount)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="${span}">${esc(R.name)} total${sqCol && R.sq.total ? ` (includes ${sqft(R.sq.total)} sq ft paint)` : ''}</td><td class="r">${detail ? money(R.total) : money(ai.get(R))}</td></tr></tfoot></table></section>`; };
  const paint = sqCol ? `<section class="qp-side"><h2>Paint</h2><table><tbody>${PAINT_PARTS.filter(([k]) => po[k]).map(([k, l]) => `<tr><td>${l}${k === 'fronts' && po.bothSides ? ' (both faces)' : ''}</td><td class="r">${sqft(q.sq[k])} sq ft</td></tr>`).join('')}</tbody>
    <tfoot><tr><td>Total painted surface</td><td class="r">${sqft(q.sq.total)} sq ft</td></tr></tfoot></table></section>` : '';
  // 0.64.135: countertops are their own section after the rooms, and their own line between the subtotal and the tax.
  const TR = topRooms(q), topsT = TR.length ? `<tr><td>Countertops</td><td class="r">${money(q.topsTotal)}</td></tr>` : '';
  const topsSec = TR.length ? `<section><h2>Countertops</h2><table><thead><tr><th>Room</th><th>Countertops</th><th class="r">Price</th></tr></thead><tbody>
    ${TR.map(R => R.tops.map((l, i) => `<tr><td>${i ? '' : esc(R.name)}</td><td>${esc(detail ? l.name : lineName(l.name))}</td><td class="r">${money(l.amount)}</td></tr>`).join('')).join('')}</tbody>
    <tfoot><tr><td colspan="2">Countertops total</td><td class="r">${money(q.topsTotal)}</td></tr></tfoot></table></section>` : '';
  const totals = detail ? `${q.jobLines.map(l => `<tr><td>${esc(l.name)}</td><td class="r">${money(l.amount)}</td></tr>`).join('')}
    <tr><td>Subtotal</td><td class="r">${money(q.sub)}</td></tr>${q.markup ? `<tr><td>Markup ${ps.markup}%</td><td class="r">${money(q.markup)}</td></tr>` : ''}${topsT}`
    : `<tr><td>${TR.length ? 'Cabinets subtotal' : 'Subtotal'}</td><td class="r">${money(q.sub + q.markup)}</td></tr>${topsT}`;
  return `<div class="qpage">
  <header class="qp-head"><div><h1>${detail ? 'Quote, shop copy' : 'Quote'}</h1><div class="qp-job">${esc(S.job.name)}</div>${S.job.customer ? `<div class="qp-sub">For ${esc(S.job.customer)}</div>` : ''}</div>
    <div class="qp-meta"><div>${date}</div><div>${q.rooms.reduce((a, R) => a + R.cabs.length * (R.n || 1), 0)} cabinets, ${q.rooms.reduce((a, R) => a + (R.n || 1), 0)} ${q.rooms.reduce((a, R) => a + (R.n || 1), 0) === 1 ? 'room' : 'rooms'}</div></div></header>
  ${q.rooms.map(room).join('')}${topsSec}
  <table class="qp-totals"><tbody>${totals}${q.tax ? `<tr><td>Tax ${ps.tax}%</td><td class="r">${money(detail ? q.tax : taxShown(q))}</td></tr>` : ''}
    <tr class="grand"><td>Total</td><td class="r">${money(q.total)}</td></tr></tbody></table>
  ${(() => { const W = typeof whatIfPrintRows === 'function' ? whatIfPrintRows(ps, q) : []; return W.length ? `<table class="qp-totals qp-wi"><thead><tr><th>Options</th><th class="r">Difference</th><th class="r">New total</th></tr></thead><tbody>${W.map(R => `<tr><td>${esc(R.name)}</td><td class="r">${wiSigned(R.diff)}</td><td class="r">${money(R.total)}</td></tr>`).join('')}</tbody></table>` : ''; })()}
  ${q.payments.length ? `<table class="qp-totals"><thead><tr><th>Payment schedule</th><th class="r">Amount</th></tr></thead><tbody>${q.payments.map(x => `<tr><td>${esc(x.name)} (${x.pct}%)</td><td class="r">${money(x.amount)}</td></tr>`).join('')}</tbody></table>` : ''}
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
    <div class="row-actions">${toggleBtn('qs-detail', detail, detail ? 'Shop copy, full breakdown' : 'Show the shop copy')}${detail ? toggleBtn('qs-paint', paint, 'Paint sq ft') : ''}<button class="btn primary" data-act="qs-print">${icon('print')}Print</button><button class="btn" data-act="qs-save">${icon('download')}Save quote file</button><button class="btn" data-act="qs-close">Close</button></div>${typeof overlapsNote === 'function' ? overlapsNote() : ''}</div>
  ${quoteDoc(priceSheet(), detail, paint)}`;
  el.hidden = false; document.body.classList.add('printing-quote');
}
// The quote's page size rules come off when it closes, so they don't change how labels print.
function closeQuoteSheet() { const st = $('#quotecss'); if (st) st.remove(); $('#quotesheet').hidden = true; document.body.classList.remove('printing-quote'); }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#quotesheet') && !$('#quotesheet').hidden) closeQuoteSheet(); });
document.addEventListener('change', e => {
  const inp = e.target.closest('input[data-ps-import]'); if (!inp || !inp.files[0]) return;
  importPriceSheet(inp.files[0]); inp.value = '';
});
document.addEventListener('click', e => {
  // The Sheets menu closes on any click outside it, and after any of its own buttons.
  document.querySelectorAll('.psmenu[open]').forEach(d => { if (!d.contains(e.target) || (e.target.closest('.menu button') && !e.target.closest('[data-act="ps-del"]'))) d.open = false; });
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act;
  if (a === 'price-view' || a === 'prx-jump' || a === 'prx-fold' || a === 'prx-fold-all' || a === 'prx-apart' || a === 'prx-copy-rooms' || a === 'pov-clear' || a === 'pjo-reset' || a.startsWith('ps-') || a.startsWith('quote-') || a.startsWith('qs-')) { e.stopPropagation(); if (a === 'prx-jump') e.preventDefault(); priceAction(a, el.dataset.id); }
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
  if (v === '__add') { const n = blankInstaller('New installer'); INSTALLERS.push(n); savePrices(); mutate(() => { delete S.job.noInstall; S.job.installer = n.id; }); ui.priceView = 'edit'; ui.psMode = 'shop'; renderPricing(); instFocus(n.id); return; }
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
  const b = (act, ic, l, x = '') => `<button class="btn${x}" data-act="${act}">${icon(ic)}${l}</button>`;
  $('#tab-prices').innerHTML = `<div class="pagehead"><div><h2>Prices</h2><p>The shop's price library. Each price level is a full set of prices; every job is priced on one of them (picked at the top of its Pricing page). A change here reaches every job on that level. To change a price for one job only, open the job's Pricing › Edit prices › This job only.</p></div>
    <div class="row-actions">${b('ps-new', 'plus', 'New level')}${b('ps-dup', 'copy', 'Copy this level')}${b('ps-export', 'download', 'Save as file')}${PRICES.length > 1 ? `<button class="btn danger" data-act="ps-del">${icon('trash')}${ui.psConfirm ? 'Click again to delete' : 'Delete this level'}</button>` : ''}</div></div>
    ${levels}<div class="prx prx-lib"><div class="prx-body edit">${priceEditor(ps, true)}</div></div>`;
  pqRefind('prices');
}

// 0.64.102: Search prices: shows every category's rows whose name matches, without drawing the page again (the cursor stays).
function pqFilter(box) {
  const q = (box.value || '').trim().toLowerCase(), pane = box.closest('.pq-layout') && box.closest('.pq-layout').querySelector('.pq-pane'); ui.psFindQ = box.value;
  if (!pane) return;
  pane.classList.toggle('searching', !!q); let any = false;
  pane.querySelectorAll('.pq-sec').forEach(sec => { let hit = 0;
    sec.querySelectorAll('.pq-row, .pq-srow, .pq-cab tbody tr').forEach(r => { const t = (r.textContent + ' ' + [...r.querySelectorAll('input[type=text]')].map(x => x.value).join(' ')).toLowerCase(), m = !q || t.includes(q) || sec.querySelector('h3').textContent.toLowerCase().includes(q); r.classList.toggle('pq-hide', !m); if (m) hit++; });
    sec.classList.toggle('pq-hit', !!q && hit > 0); if (q && hit) any = true; });
  pane.classList.toggle('nohit', !!q && !any);
}
document.addEventListener('input', e => { const b = e.target.closest && e.target.closest('.pq-find'); if (b) pqFilter(b); });
function pqRefind(tab) { const f = document.querySelector(`#tab-${tab} .pq-find`); if (f && f.value) pqFilter(f); }
