/* ---------- Appliances and fixtures: sinks, doors, windows, fridges, dishwashers, ranges, washers and dryers ---------- */
// Like Mozaik's appliances and wall openings. Each room keeps a list (S.fixtures). A fixture sits on a wall like a cabinet:
// { id, kind, wall, side, off (low end along the wall), w, h, d, elev }. Doors and windows are holes in the wall and show
// from both sides; appliances stand on the floor and keep cabinets out of their space; a sink sits in the countertop.
// They never go on the cut list. Dishwashers and under-counter fridges get the countertop run over them.
'use strict';
// How each kind behaves and draws. Sizes come from the presets below.
const FIXT_KINDS = [
  { k: 'sink', name: 'Sink', top: true },
  { k: 'door', name: 'Door', wallHole: true },
  { k: 'opening', name: 'Opening', wallHole: true },
  { k: 'window', name: 'Window', wallHole: true },
  { k: 'fridge', name: 'Refrigerator', ab: 'REF' },
  { k: 'ucfridge', name: 'Under-counter fridge', under: true, ab: 'UC' },
  { k: 'dw', name: 'Dishwasher', under: true, ab: 'DW' },
  { k: 'range', name: 'Range', ab: 'RANGE' },
  { k: 'washer', name: 'Washer', ab: 'W' },
  { k: 'dryer', name: 'Dryer', ab: 'D' },
  // 0.62.0: on the wall above the range, off the floor (they keep wall cabinets out of their space, not base cabinets).
  { k: 'hood', name: 'Range hood', ab: 'HOOD', wallHung: true },
  { k: 'mw', name: 'Microwave', ab: 'MW', wallHung: true },
  // 0.62.6 (Ayden 2026-11-24: "the tall cabinet in the butler pantry is a double oven"): a wall oven sits in a tall
  // cabinet's opening, so like a loose model it keeps nothing out of its space.
  { k: 'oven', name: 'Wall oven', ab: 'OVEN', loose: true },
  // An imported model that is only there to look at (decor, lights, art): it keeps nothing out of its space.
  { k: 'model', name: '3D model', loose: true },
  // 0.64.107: stairs up to another room (stairs.js), and the opening in that room's floor they come up through.
  { k: 'stair', name: 'Stairs', ab: 'UP' },
  { k: 'stairhole', name: 'Stair opening', loose: true },
];
// Presets: names, folders and sizes from Mozaik's Appliances and Graphics library (inches). Doors, openings and
// windows are their outside size with the casing (2 1/2" each side, like Mozaik's); windows start with their top at 84".
const FX = (id, kind, folder, name, w, h, d, x = {}) => ({ id, kind, folder, name, w, h, d, elev: kind === 'window' ? 84 - h : 0, ...x });
const FIXT_LIB = [
  FX('sk-um1', 'sink', 'Kitchen sinks', 'Undermount Single', 24, 8, 18),
  FX('sk-um2', 'sink', 'Kitchen sinks', 'Undermount Double', 34, 8, 18, { bowls: 2 }),
  FX('sk-um3', 'sink', 'Kitchen sinks', 'Undermount Triple', 42, 8, 18, { bowls: 3 }),
  FX('sk-zr1', 'sink', 'Kitchen sinks', 'Zero Radius Single', 24, 8, 18),
  FX('sk-zr2', 'sink', 'Kitchen sinks', 'Zero Radius Double', 34, 8, 18, { bowls: 2 }),
  FX('sk-di1', 'sink', 'Kitchen sinks', 'Drop In Single', 24, 8, 20),
  FX('sk-di2', 'sink', 'Kitchen sinks', 'Drop In Double', 34, 8, 20, { bowls: 2 }),
  FX('sk-farm', 'sink', 'Kitchen sinks', 'Farm House Traditional', 36, 10, 22, { apron: true }),
  FX('sk-apron', 'sink', 'Kitchen sinks', 'Stainless Apron Sink', 33, 9, 22.25, { apron: true }),
  FX('sk-bar', 'sink', 'Kitchen sinks', 'Bar Undermount', 16, 8, 16),
  FX('sk-bath', 'sink', 'Kitchen sinks', 'Bath Drop In Oval', 22, 5, 15),
  FX('sk-vum', 'sink', 'Kitchen sinks', 'Bath Undermount Oval', 20.25, 4.75, 14),
  FX('sk-um3070', 'sink', 'Kitchen sinks', 'Undermount Double 70-30', 33, 8, 18, { bowls: 2 }),
  // 0.61.0: cooktops sit in the countertop like a drop-in sink (a cutout in the top), with no bowl or faucet.
  FX('ck-gas30', 'sink', 'Cooktops', 'Gas Cooktop 30', 30, 4, 21, { cooktop: true, mount: 'drop' }),
  FX('ck-gas36', 'sink', 'Cooktops', 'Gas Cooktop 36', 36, 4, 21, { cooktop: true, mount: 'drop' }),
  FX('ck-ind30', 'sink', 'Cooktops', 'Induction Cooktop 30', 30, 4, 21, { cooktop: true, mount: 'drop' }),
  FX('ck-ind36', 'sink', 'Cooktops', 'Induction Cooktop 36', 36, 4, 21, { cooktop: true, mount: 'drop' }),
  // 0.62.0: pro rangetops sit in a notch cut into the top's front edge (like an apron sink), so the knob panel shows.
  FX('ck-rt30', 'sink', 'Cooktops', 'Pro Rangetop 30', 30, 8.75, 24, { cooktop: true, mount: 'apron' }),
  FX('ck-rt36', 'sink', 'Cooktops', 'Pro Rangetop 36', 36, 8.75, 24, { cooktop: true, mount: 'apron' }),
  FX('ck-rt48', 'sink', 'Cooktops', 'Pro Rangetop 48', 48, 8.75, 24, { cooktop: true, mount: 'apron' }),
  FX('dw', 'dw', 'Dishwashers', 'Dishwasher', 24, 34.5, 26),
  FX('dw-pr', 'dw', 'Dishwashers', 'Dishwasher (PR)', 24, 34.5, 24, { pr: true }),
  FX('dw-pro', 'dw', 'Dishwashers', 'Pro Dishwasher', 24, 34.5, 25),
  FX('fr-std', 'fridge', 'Refrigerators', 'Standard Fridge', 30, 72, 33),
  FX('fr-fd', 'fridge', 'Refrigerators', 'French Door Fridge', 33, 72, 31),
  FX('fr-sbs', 'fridge', 'Refrigerators', 'Side by Side Fridge', 36, 72, 30),
  FX('fr-bf', 'fridge', 'Refrigerators', 'Bottom Freezer Fridge', 30, 72, 31),
  FX('fr-fdice', 'fridge', 'Refrigerators', 'French Door Fridge w Ice', 36, 72, 31),
  FX('fr-fd36', 'fridge', 'Refrigerators', '36in French Door (PR)', 36, 84, 24, { pr: true }),
  FX('fr-fd42', 'fridge', 'Refrigerators', '42in French Door (PR)', 42, 84, 24, { pr: true }),
  FX('fr-profd', 'fridge', 'Refrigerators', 'Pro French Door', 36, 84, 27),
  FX('fr-col36', 'fridge', 'Refrigerators', '36in Column (PR)', 36, 84, 24, { pr: true }),
  FX('fr-col30', 'fridge', 'Refrigerators', '30in Column (PR)', 30, 84, 24, { pr: true }),
  FX('fr-col24', 'fridge', 'Refrigerators', '24in Column (PR)', 24, 84, 24, { pr: true }),
  FX('uc-fr24', 'ucfridge', 'Under-counter fridges', '24in Fridge U-C (PR)', 24, 34.5, 24, { pr: true }),
  FX('uc-fr18', 'ucfridge', 'Under-counter fridges', '18in Fridge U-C (PR)', 18, 34.5, 24, { pr: true }),
  FX('uc-bev', 'ucfridge', 'Under-counter fridges', 'Beverage U-C', 24, 35, 27),
  FX('uc-wine', 'ucfridge', 'Under-counter fridges', 'Wine Cooler', 24, 35, 27),
  FX('rg-slide', 'range', 'Ranges', 'Range-Slide In', 30, 36.5, 28),
  FX('rg-free', 'range', 'Ranges', 'Range-Freestanding', 30, 48, 28, { guard: true }),
  FX('rg-pro30', 'range', 'Ranges', 'Pro Range 30', 30, 38.25, 30.75),
  FX('rg-pro36', 'range', 'Ranges', 'Pro Range 36', 36, 38.25, 30.75),
  FX('rg-pro48', 'range', 'Ranges', 'Pro Range 48', 48, 38.25, 30.75),
  FX('rg-pro60', 'range', 'Ranges', 'Pro Range 60', 60, 38.25, 30.75),
  // 0.62.0: hoods and microwaves hang on the wall. Bottom 30" over a 36" top (a microwave 18" over it).
  FX('hd-chim30', 'hood', 'Range hoods', 'Chimney Hood 30', 30, 30, 20, { elev: 66 }),
  FX('hd-chim36', 'hood', 'Range hoods', 'Chimney Hood 36', 36, 30, 20, { elev: 66 }),
  FX('hd-glass36', 'hood', 'Range hoods', 'Glass Hood 36', 36, 30, 23.5, { elev: 66 }),
  FX('hd-cont36', 'hood', 'Range hoods', 'Contemporary Hood 36', 36, 30, 20, { elev: 66 }),
  FX('hd-taper48', 'hood', 'Range hoods', 'Metal Hood Tapered 48', 48, 33, 22.5, { elev: 66 }),
  FX('hd-pro48', 'hood', 'Range hoods', 'Pro Hood 48', 48, 30, 27, { elev: 66 }),
  FX('hd-under30', 'hood', 'Range hoods', 'Under Cabinet Hood 30', 30, 8, 18, { elev: 66 }),
  FX('hd-under36', 'hood', 'Range hoods', 'Under Cabinet Hood 36', 36, 8, 18, { elev: 66 }),
  FX('ov-s30', 'oven', 'Wall ovens', 'Wall Oven Single 30', 28.5, 28.75, 23.5, { ovens: 1, elev: 30 }),
  FX('ov-d30', 'oven', 'Wall ovens', 'Wall Oven Double 30', 28.5, 51.25, 23.5, { ovens: 2, elev: 18 }),
  FX('ov-s27', 'oven', 'Wall ovens', 'Wall Oven Single 27', 25.5, 28.75, 23.5, { ovens: 1, elev: 30 }),
  FX('ov-d27', 'oven', 'Wall ovens', 'Wall Oven Double 27', 25.5, 51.25, 23.5, { ovens: 2, elev: 18 }),
  FX('mw-otr', 'mw', 'Microwaves', 'Over the Range Microwave', 30, 16.25, 18, { elev: 54 }),
  FX('mw-ctr', 'model', 'Microwaves', 'Countertop Microwave', 21.25, 11.5, 17, { elev: 36 }),
  FX('ld-fw', 'washer', 'Laundry', 'Front Load Washer', 27, 38.75, 31),
  FX('ld-fd', 'dryer', 'Laundry', 'Front Load Dryer', 27, 38.75, 31),
  FX('ld-tw', 'washer', 'Laundry', 'Washer (top load)', 27, 42, 27, { topLoad: true }),
  FX('ld-td', 'dryer', 'Laundry', 'Dryer (top load set)', 27, 42, 27),
  FX('ld-combo', 'washer', 'Laundry', 'Combo Washer + Dryer', 27, 78, 32, { stack: true }),
  FX('dr-int-l', 'door', 'Doors', 'Interior Door (LH)', 39, 84, 0, { swing: 'L' }),
  FX('dr-int-r', 'door', 'Doors', 'Interior Door (RH)', 39, 84, 0, { swing: 'R' }),
  FX('dr-ent-l', 'door', 'Doors', 'Entry Door (LH)', 43, 84, 0, { swing: 'L' }),
  FX('dr-ent-r', 'door', 'Doors', 'Entry Door (RH)', 43, 84, 0, { swing: 'R' }),
  FX('dr-dbl', 'door', 'Doors', 'Interior Double Door', 67, 84, 0, { swing: 'both' }),
  // 0.63.30: the other door types (any doorway's Door type can be changed after it is placed, roomdoors.js).
  FX('dr-french', 'door', 'Doors', 'French Doors', 67, 84, 0, { swing: 'both', dtype: 'french' }),
  FX('dr-pocket', 'door', 'Doors', 'Pocket Door', 37, 84, 0, { swing: 'L', dtype: 'pocket' }),
  FX('dr-barn', 'door', 'Doors', 'Barn Door', 41, 84, 0, { swing: 'L', dtype: 'barn' }),
  FX('dr-bypass', 'door', 'Doors', 'Sliding Doors (bypass)', 65, 84, 0, { swing: 'L', dtype: 'bypass' }),
  FX('dr-bifold', 'door', 'Doors', 'Bifold Closet Doors', 41, 84, 0, { swing: 'both', dtype: 'bifold' }),
  FX('op', 'opening', 'Doorways and openings', 'Opening', 30, 84, 0, { bare: true }),
  FX('op-cased', 'opening', 'Doorways and openings', 'Cased Opening', 42, 84, 0),
  FX('op-arch', 'opening', 'Doorways and openings', 'Arched Opening', 42, 90, 0, { dtype: 'arch' }),
  FX('op-pass', 'opening', 'Doorways and openings', 'Cased Pass Thru', 72, 48, 0, { elev: 36 }),
  FX('wn-1', 'window', 'Windows', 'Window 1', 30, 42, 0),
  FX('wn-2', 'window', 'Windows', 'Window 2', 48, 42, 0),
  FX('wn-3', 'window', 'Windows', 'Window 3', 72, 42, 0),
  FX('wn-4', 'window', 'Windows', 'Window 4', 90, 42, 0),
  FX('wn-sh1', 'window', 'Windows', 'Single Hung 1', 36, 48, 0, { hung: true }),
  FX('wn-sh2', 'window', 'Windows', 'Single Hung 2', 54, 48, 0, { hung: true }),
  FX('wn-pic', 'window', 'Windows', 'Picture Window', 90, 60, 0),
  // 0.63.44: more of Mozaik's windows, at their model sizes.
  FX('wn-shm', 'window', 'Windows', 'Single Hung w Top Mullions', 38.75, 60, 0, { hung: true }),
  FX('wn-picbar', 'window', 'Windows', 'Picture Window w Bars', 96, 60, 0),
  FX('wn-case1', 'window', 'Windows', 'Casement w Transom 1', 38.5, 72, 0),
  FX('wn-case2', 'window', 'Windows', 'Casement w Transom 2', 72, 72, 0),
  FX('wn-farm1', 'window', 'Windows', 'Farm House 1', 36, 55, 0),
  FX('wn-farm2', 'window', 'Windows', 'Farm House 2', 66.5, 55, 0),
  FX('wn-slide', 'window', 'Windows', 'Sliding Window', 72, 54, 0),
  // 0.64.107: stairs (stairs.js works out their size from the steps: 9' floor to floor, 36" wide, 10" treads).
  FX('st-straight', 'stair', 'Stairs', 'Straight stairs', 130, 108, 36, { shape: 'straight' }),
  FX('st-l', 'stair', 'Stairs', 'L-shaped stairs', 96, 108, 96, { shape: 'L' }),
  FX('st-u', 'stair', 'Stairs', 'U-shaped stairs', 96, 108, 76, { shape: 'U' }),
];
const FIXT_FOLDERS = ['Kitchen sinks', 'Cooktops', 'Dishwashers', 'Refrigerators', 'Under-counter fridges', 'Ranges', 'Range hoods', 'Microwaves', 'Laundry', 'Doors', 'Doorways and openings', 'Windows', 'Stairs'];
// 0.62.0: the SketchUp model (built in, models/) each preset draws with. Mozaik stretches a model to the product's
// size, and so do we.
const STD_OF = {
  'sk-um1': 'Undermount Single Sink', 'sk-um2': 'Undermount Double Sink', 'sk-um3': 'Undermount Triple Sink', 'sk-um3070': 'Undermount Double Sink',
  'sk-zr1': 'Undermount Zero Radius Single', 'sk-zr2': 'Undermount Zero Radius Double', 'sk-di1': 'Single Drop In Sink', 'sk-di2': 'Double Drop In Sink',
  'sk-farm': 'Farmhouse', 'sk-apron': 'Apron Stainless', 'sk-bar': 'Undermount Bar Sink', 'sk-bath': 'Drop In Vanity Oval', 'sk-vum': 'Undermount Vanity Oval',
  'ck-gas30': 'Gas Range', 'ck-gas36': 'Gas Range', 'ck-ind30': 'Cooktop', 'ck-ind36': 'Cooktop', 'ck-rt30': 'Pro Rangetop 30', 'ck-rt36': 'Pro Rangetop 36', 'ck-rt48': 'Pro Rangetop 48',
  'dw': 'Dishwasher', 'dw-pr': 'Dishwasher', 'dw-pro': 'Pro Dishwasher',
  'fr-std': 'Standard Fridge (L)', 'fr-fd': 'French Door Fridge', 'fr-sbs': 'Side by Side Fridge', 'fr-bf': 'Bottom Drawer Fridge (L)', 'fr-fdice': 'French Door Fridge w Ice',
  'fr-fd36': 'Pro French Door', 'fr-fd42': 'Pro Side By Side', 'fr-profd': 'Pro French Door', 'fr-col36': 'Pro Column (L)', 'fr-col30': 'Pro Column (L)', 'fr-col24': 'Pro Column (L)',
  'uc-fr24': 'Undercounter Glass Door (L)', 'uc-fr18': 'Undercounter Glass Door (L)', 'uc-bev': 'Undercounter Glass Door (L)', 'uc-wine': 'Wine Cooler (L)',
  'rg-slide': 'Slide In Range', 'rg-free': 'Floor Mount Range', 'rg-pro30': 'Pro Range 30', 'rg-pro36': 'Pro Range 36', 'rg-pro48': 'Pro Range 48', 'rg-pro60': 'Pro Range 60',
  'hd-chim30': 'Chimney Hood', 'hd-chim36': 'Chimney Hood', 'hd-glass36': 'Glass Hood', 'hd-cont36': 'Contemorary Hood', 'hd-taper48': 'Metal Hood_Taper 3s',
  'hd-pro48': 'Professional Hood w Full Extention', 'hd-under30': 'Standard Hood', 'hd-under36': 'Standard Hood',
  'mw-otr': 'Over the Range Microwave', 'mw-ctr': 'Microwave',
  'wn-1': 'Window_Basic 1', 'wn-2': 'Window_Basic 2', 'wn-3': 'Window_Basic 2', 'wn-4': 'Window_Basic 3', 'wn-sh1': 'Window_Single Hung 1',
  'wn-sh2': 'Window_Single Hung 2', 'wn-pic': 'Window_Picture', 'wn-shm': 'Window_Single Hung 1 (w Top Mullions)', 'wn-picbar': 'Window_Picture w Bars',
  'wn-case1': 'Window_Casement 1 (Transom)', 'wn-case2': 'Window_Casement 2 (Transom)', 'wn-farm1': 'Window_Farm House 1', 'wn-farm2': 'Window_Farm House 2',
  'wn-slide': 'Window_Sliding',
  'ld-fw': 'Front Load Washer', 'ld-fd': 'Front Load Dryer', 'ld-tw': 'Top Load Washer', 'ld-td': 'Top Load Dryer', 'ld-combo': 'Washer_Dryer_Combo',
};
const fixtStdOf = id => STD_OF[id] ? 'std:' + STD_OF[id] : null;
// Faucets for sinks (0.62.0), drawn at their own size behind the bowl. A sink can pick one or none.
const FAUCETS = [['Faucet_Kitchen 1', 'Pull-down'], ['Faucet_Kitchen 4', 'Gooseneck'], ['Faucet_Kitchen 7', 'Single handle'], ['Faucet_Kitchen 5', 'Bar'], ['Faucet_Pot Filler 1', 'Bridge'], ['Faucet_Vanity 1', 'Vanity'], ['Faucet_Vanity 5', 'Vanity widespread'], ['none', 'No faucet']];
const fixtFaucet = f => f.faucet || (/^sk-(bath|vum)$/.test(f.lib || '') ? 'Faucet_Vanity 1' : f.lib === 'sk-bar' ? 'Faucet_Kitchen 5' : 'Faucet_Kitchen 1');
const fixtPreset = id => FIXT_LIB.find(x => x.id === id) || (typeof modelItem === 'function' ? modelItem(id) : null);
// A built-in appliance already placed in a job draws with the imported Mozaik model of the same name, when that
// library is imported here. Names that differ in Mozaik's library are listed (with the folder they're in).
const FIXT_ALIAS = { 'sk-di1': ['Single', /drop in/i], 'sk-di2': ['Double', /drop in/i], 'sk-bath': ['Drop In Oval'], 'fr-std': ['Standard Fridge (L)'], 'uc-bev': ['Beverage U-C (L)'], 'ld-tw': ['Washer', /top load/i], 'ld-td': ['Dryer', /top load/i] };
function fixtModelOf(f) {
  if (f.model) return f;
  const d = FIXT_LIB.find(x => x.id === f.lib); if (!d) return null;
  if (typeof MODEL_LIB !== 'undefined' && MODEL_LIB.length) {
    const [n, fold] = FIXT_ALIAS[d.id] || [d.name], want = n.toLowerCase();
    const hit = MODEL_LIB.filter(x => x.name.toLowerCase() === want && (!fold || fold.test(x.path || x.folder || '')));
    const m = hit.find(x => x.lib === 'Appliances and Graphics') || hit[0];
    if (m) return { model: m.model, md: m.md };
  }
  // 0.62.0: else the built-in model.
  const k = fixtStdOf(d.id);
  return k ? { model: k } : null;
}
const CASE = 2.5;
// Appliances that can take panel fronts in the room's door style (0.61.3).
const PANEL_KINDS = ['fridge', 'ucfridge', 'dw'];
const fixtKind = k => FIXT_KINDS.find(x => x.k === k);
const fixtDef = f => fixtKind(f.kind) || FIXT_KINDS[0];
const fixtList = () => S.fixtures || [];
const fixtById = id => fixtList().find(f => f.id === id);
const fixtHole = f => !!fixtDef(f).wallHole;
const fixtSink = f => !!fixtDef(f).top;
// 0.63.49 (Ayden 2026-11-25: "i cant adjust sink elevations"): a sink follows its countertop, raised or lowered by its
// own lift (f.lift, inches; 0 = where the countertop puts it). sinkElev is its bottom off the floor, the Elevation box.
const sinkLift = f => +(f && f.lift) || 0;
function sinkRimZ(f, c) { c = c || fixtCounter(f); return sinkMount(f) === 'drop' ? c.top + 0.15 : c.top - c.thick; }
const sinkElev = f => r3(sinkRimZ(f) - (+f.h || 0) + sinkLift(f));
function sinkSetElev(f, v) { const l = r3(v - (sinkRimZ(f) - (+f.h || 0))); if (Math.abs(l) < 0.001) delete f.lift; else f.lift = l; }
const fixtFloor = f => !fixtHole(f) && !fixtSink(f);
const fixtLoose = f => !!fixtDef(f).loose;
const fixtUnder = f => !!fixtDef(f).under;
const fixtHung = f => !!fixtDef(f).wallHung;
const fixtName = f => f.name || (f.kind === 'stair' ? ({ L: 'L-shaped stairs', U: 'U-shaped stairs' })[f.shape] || 'Straight stairs' : fixtDef(f).name);
// The hole in the wall inside the casing: [a0, a1, z0, z1].
const fixtInner = f => { const c = f.bare ? 0 : CASE; return [f.off + c, f.off + f.w - c, f.kind === 'door' || f.kind === 'opening' && !f.elev ? f.elev : f.elev + c, f.elev + f.h - c]; };
const fixtSel = id => !!(ui.sel && ui.sel.type === 'fixt' && ui.sel.id === id);
// A sink sits at the top of the countertop under it (36" when there is none).
function fixtCounter(f, runs) {
  const mid = f.off + f.w / 2;
  const r = (runs || countertopRuns()).find(x => x.on && x.wall === f.wall && x.side === f.side && mid >= x.start - x.ovS && mid <= x.end + x.ovE);
  return r ? { top: r.top + r.thick, depth: r.depth, thick: r.thick, run: r } : { top: 36, depth: 25, thick: 1.5 };
}

/* ---------- Sink cutouts ---------- */
// How a sink goes in the top (0.59.0, Ayden 2026-11-19: better sink cutouts). Undermount: the rim is glued under the
// top and the cutout follows the bowl (1" in from the sink's outside all round). Drop-in: the rim sits on the top and
// the cutout is 1/2" inside it. Apron (farm house): the front shows, so the top is notched from its front edge back to
// 1" short of the sink's back. Each can be changed on the sink (mount, cutout size, corner radius, oval, from the front).
const SINK_MOUNTS = [['under', 'Undermount'], ['drop', 'Drop-in (rim on the top)'], ['apron', 'Apron front (farm house)']];
function sinkMount(f) {
  if (f.mount) return f.mount;
  if (f.apron) return 'apron';
  return /^sk-(di|bath)/.test(f.lib || '') || /drop.?in|top.?mount|self.?rim/i.test(f.name || '') ? 'drop' : 'under';
}
// The cutout in the top, in the wall's frame: x along the wall, y out from the wall face (the top's back edge is 0).
// Same numbers drive the plan, the 3D hole and the CNC tool path, so they always agree.
function sinkCut(f, ct) {
  const c = ct || fixtCounter(f), m = sinkMount(f), D = c.depth;
  const inset = m === 'drop' ? 0.5 : 1;
  const oval = m !== 'apron' && (f.cutShape ? f.cutShape === 'oval' : /oval|round/i.test(f.name || '') || f.lib === 'sk-bath');
  const w = Math.max(2, +f.cutW > 0 ? +f.cutW : f.w - 2 * inset), dRaw = m === 'apron' ? f.d - inset : f.d - 2 * inset, d = Math.max(2, +f.cutD > 0 ? +f.cutD : dRaw);
  const zero = /^sk-zr/.test(f.lib || '') || /zero.?radius/i.test(f.name || '');
  const rad = Math.max(0, Math.min(w / 2, d / 2, has(f, 'cutR') && f.cutR !== '' ? +f.cutR || 0 : m === 'apron' ? 1 : zero ? 0.375 : 1.5));
  const x0 = r3(f.off + (f.w - w) / 2), x1 = r3(x0 + w);
  if (m === 'apron') {
    // Open at the front edge; the sink's apron lines up with the top's front.
    return { mount: m, oval: false, w: r3(w), d: r3(d), r: rad, x0, x1, y0: r3(D - d), y1: D, front: 0, open: true, sy0: r3(D - f.d), sy1: D, depth: D, ct: c };
  }
  // From the front edge to the cutout: 3", the usual for kitchen tops (and on an island, from the edge you work at),
  // unless that leaves under 2" behind it for the faucet; then the cutout is centred on the top.
  const auto = D - 3 - d >= 2 ? 3 : Math.max(1, (D - d) / 2);
  const front = r3(+f.cutFront > 0 ? +f.cutFront : auto), y1 = r3(D - front), y0 = r3(y1 - d), my = (y0 + y1) / 2;
  return { mount: m, oval, w: r3(w), d: r3(d), r: oval ? 0 : rad, x0, x1, y0, y1, front, open: false, sy0: r3(my - f.d / 2), sy1: r3(my + f.d / 2), depth: D, ct: c };
}
// Outline points of a rounded rectangle (r corner radius) or an ellipse, counter-clockwise in x/y, seg points a corner.
function roundRectPts(x0, y0, x1, y1, r, oval, seg = 8) {
  const out = [];
  if (oval) { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, a = (x1 - x0) / 2, b = (y1 - y0) / 2; for (let i = 0; i < 48; i++) { const t = i / 48 * 2 * Math.PI; out.push({ x: cx + a * Math.cos(t), y: cy + b * Math.sin(t) }); } return out; }
  r = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  if (r < 0.01) return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]].forEach(([cx, cy, a0]) => {
    for (let i = 0; i <= seg; i++) { const a = (a0 + 90 * i / seg) * Math.PI / 180; out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }); }
  });
  return out;
}
// An apron sink's notch: open at y1 (the front edge), rounded at the two back corners.
function apronNotchPts(x0, y0, x1, y1, r, seg = 8) {
  r = Math.max(0, Math.min(r, (x1 - x0) / 2, y1 - y0));
  const out = [{ x: x1, y: y1 }];
  [[x1 - r, y0 + r, 0, -90], [x0 + r, y0 + r, -90, -180]].forEach(([cx, cy, a0, a1]) => { for (let i = 0; i <= seg; i++) { const a = (a0 + (a1 - a0) * i / seg) * Math.PI / 180; out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }); } });
  out.push({ x: x0, y: y1 });
  return out;
}
// The cutout outline for a sink, in its wall's frame.
function sinkCutPts(k) { return k.open ? apronNotchPts(k.x0, k.y0, k.x1, k.y1, k.r) : roundRectPts(k.x0, k.y0, k.x1, k.y1, k.r, k.oval); }
// Sinks cut into a countertop run (r from countertopRuns), with their cutouts.
function runSinks(r) {
  const a = r.start - r.ovS, b = r.end + r.ovE;
  return fixtList().filter(f => fixtSink(f) && f.wall === r.wall && f.side === r.side && f.off + f.w / 2 > a && f.off + f.w / 2 < b)
    .map(f => ({ f, k: sinkCut(f, { top: r.top + r.thick, depth: r.depth, thick: r.thick, run: r }) }));
}
// The cabinet an apron (farm house) sink sits on, if any.
function apronSinkOn(c) {
  if (c.cat !== 'Base') return null;
  return fixtList().find(f => fixtSink(f) && (f.apron || fixtDef(f).apron) && f.wall === c.wall && f.side === c.side && f.off + f.w / 2 > c.off && f.off + f.w / 2 < c.off + c.w) || null;
}
// A short sink base under an apron sink (Mozaik's Full Height Doors Sink is 24 1/4" tall): the sink fills the space
// above it, so its countertop stays at the height of the cabinets beside it instead of dropping onto the short cabinet.
function apronTop(c) {
  const f = apronSinkOn(c); if (!f) return null;
  const own = c.elev + c.h;
  const by = S.cabinets.filter(k => k !== c && k.cat === 'Base' && k.wall === c.wall && k.side === c.side && (Math.abs(k.off + k.w - c.off) < 0.5 || Math.abs(k.off - c.off - c.w) < 0.5))
    .map(k => k.elev + k.h).filter(t => t > own + 0.01 && t <= own + f.h + 3);
  return by.length ? Math.max(...by) : null;
}
// Footprint in plan. Doors and windows take the wall's thickness; a sink is its bowl.
function fixtPoly(f, o) {
  const w = wall(o ? o.wall : f.wall); if (!w) return null;
  const g = wg(w), s = o ? o.side : f.side, off = o ? o.off : f.off, h = w.thick / 2;
  if (fixtHole(f)) return [wallPt(w, g, s, off, -h), wallPt(w, g, s, off + f.w, -h), wallPt(w, g, s, off + f.w, h), wallPt(w, g, s, off, h)];
  let b0 = h, b1 = h + f.d;
  if (fixtSink(f)) { const k = sinkCut({ ...f, wall: w.id, side: s, off }); b0 = h + k.sy0; b1 = h + k.sy1; }
  return [wallPt(w, g, s, off, b0), wallPt(w, g, s, off + f.w, b0), wallPt(w, g, s, off + f.w, b1), wallPt(w, g, s, off, b1)];
}
function fixtHit(p) { return fixtList().filter(f => { const poly = fixtPoly(f); return poly && inPoly(p, poly); }).map(f => f.id); }

// A top's outline in the plan with its sinks: apron sinks notch the front edge, the rest are holes.
// { outline, holes, sinks } in plan points; used by the 3D top and the Tops page.
function topWithSinks(r) {
  const w = wall(r.wall); if (!w) return null;
  const g = wg(w), f = w.thick / 2, P = q => wallPt(w, g, r.side, q.x, f + q.y);
  const loc = p => ({ x: (p.x - w.x1) * g.u.x + (p.y - w.y1) * g.u.y, y: ((p.x - w.x1) * g.n.x + (p.y - w.y1) * g.n.y) * r.side - f });
  let out = (r.poly || [wallPt(w, g, r.side, r.start - r.ovS, f), wallPt(w, g, r.side, r.end + r.ovE, f), wallPt(w, g, r.side, r.end + r.ovE, f + r.depth), wallPt(w, g, r.side, r.start - r.ovS, f + r.depth)]).map(loc);
  const sinks = runSinks(r), holes = [];
  sinks.forEach(({ k }) => {
    const pts = sinkCutPts(k);
    if (!k.open) { holes.push(pts.map(P)); return; }
    // Put the notch into the front edge it opens on, in the order that edge runs.
    const i = out.findIndex((a, j) => { const b = out[(j + 1) % out.length]; return Math.abs(a.y - k.y1) < 0.05 && Math.abs(b.y - k.y1) < 0.05 && Math.min(a.x, b.x) < k.x0 + 0.01 && Math.max(a.x, b.x) > k.x1 - 0.01; });
    if (i < 0) { holes.push(roundRectPts(k.x0, k.y0, k.x1, k.y1 - 0.25, k.r, false).map(P)); return; }
    const a = out[i], b = out[(i + 1) % out.length], ins = a.x < b.x ? [...pts].reverse() : pts;
    out = [...out.slice(0, i + 1), ...ins, ...out.slice(i + 1)];
  });
  return { outline: out.map(P), holes, sinks };
}

/* ---------- Where it can go ---------- */
// Spans along a wall side that a fixture (or a cabinet of this height and depth) runs into. Used by the cabinet layout too.
function fixtObstacles(wallId, side, spec, excludeId, add, out) {
  fixtList().forEach(f => {
    if (f.id === excludeId || fixtSink(f) || fixtLoose(f) || !vOverlap(f, spec)) return;
    if (fixtHole(f)) { if (f.wall === wallId) out.push({ a0: f.off, a1: f.off + f.w, kind: 'fx', id: f.id }); return; }
    const p = fixtPoly(f); if (p) add(p, 'fx', f.id);
  });
}
// The free spot nearest to want for a floor appliance, snapping to cabinet and appliance ends nearby.
function fixtFree(f, wallId, side, want, px) {
  const w = wall(wallId); if (!w) return null;
  const L = wg(w).L, hi = L - f.w, e = 0.005;
  if (hi < -e) return null;
  if (!fixtFloor(f) || fixtLoose(f)) return Math.max(0, Math.min(hi, want));
  const obs = obstacles(wallId, side, { ...f, outset: 0 }, f.id), bl = obs.map(o => [o.a0 - f.w, o.a1]);
  const reach = Math.max(lay().snapReach, 12 * (px || 0));
  bl.forEach(([x0, x1]) => { if (Math.abs(want - x0) < reach) want = x0; else if (Math.abs(want - x1) < reach) want = x1; });
  if (Math.abs(want) < reach) want = 0; if (Math.abs(want - hi) < reach) want = hi;
  const ok = v => v >= -e && v <= hi + e && !bl.some(([x0, x1]) => v > x0 + e && v < x1 - e);
  const cands = [Math.max(0, Math.min(hi, want)), 0, hi, ...bl.flatMap(b => b)].filter(ok);
  if (!cands.length) return null;
  return cands.reduce((b, v) => Math.abs(v - want) < Math.abs(b - want) ? v : b);
}
// Where a fixture lands for a plan point: the nearest wall (a sink centers on the base cabinet under it).
function fixtSpot(f, p, px) {
  if (fixtSink(f)) {
    const c = hitCabs(p).map(cab).find(k => k && k.cat !== 'Wall' && wall(k.wall));
    if (c) return { wall: c.wall, side: c.side, off: r3(c.off + (c.w - f.w) / 2) };
  }
  let best = null;
  S.walls.forEach(w => { const r = segDist(p, w), lim = w.thick / 2 + (f.d || 0) + 30; if (r.d < lim && (!best || r.d < best.r.d)) best = { w, r }; });
  if (!best) return null;
  const gr = lay().grid > 0 ? lay().grid : 1;
  let want = Math.round((best.r.t - f.w / 2) / gr) * gr;
  // 0.62.0: a hood or microwave dropped near a range or cooktop centres over it.
  if (fixtHung(f)) {
    const rg = fixtList().filter(o => o.wall === best.w.id && o.side === best.r.side && (o.kind === 'range' || o.cooktop))
      .find(o => Math.abs(o.off + o.w / 2 - best.r.t) < Math.max(o.w, f.w) / 2 + 6);
    if (rg) want = r3(rg.off + (rg.w - f.w) / 2);
  }
  const off = fixtFree(f, best.w.id, best.r.side, want, px);
  return off === null ? null : { wall: best.w.id, side: best.r.side, off: r3(off) };
}
// Where a fixture lands for a point on the elevation being shown (a sink centers on the base cabinet under it).
// Windows and loose items go where you let go up and down too; the rest keep their own height.
function fixtElevSpot(f, p, cabId) {
  const w = wall(ui.elevWall); if (!w || !p) return null;
  const L = wg(w).L, side = elevSide(w);
  if (fixtSink(f)) {
    const c = cab(cabId);
    if (c && c.cat !== 'Wall' && c.wall === w.id) return { wall: w.id, side: c.side, off: r3(c.off + (c.w - f.w) / 2) };
  }
  const gr = lay().grid > 0 ? lay().grid : 1, a = side === 1 ? p.x : L - p.x;
  const off = fixtFree(f, w.id, side, Math.round((a - f.w / 2) / gr) * gr, ui.elevPx);
  if (off === null) return null;
  const at = { wall: w.id, side, off: r3(off) };
  if (f.kind === 'window' || fixtLoose(f) || fixtHung(f)) at.elev = Math.max(0, Math.round((-p.y - f.h / 2) * 4) / 4);
  return at;
}
function fixtNew(pid) {
  const d = fixtPreset(pid); if (!d) return null;
  const f = { id: uid('fx'), kind: d.kind, lib: d.id, name: d.name, w: d.w, h: d.h, d: d.d, elev: d.elev };
  // 0.61.3: a panel-ready appliance gets its panel fronts when placed (Panel fronts in its item bar turns them off).
  if (d.pr && PANEL_KINDS.includes(d.kind)) f.panels = true;
  ['swing', 'dtype', 'bowls', 'apron', 'pr', 'guard', 'topLoad', 'stack', 'hung', 'bare', 'model', 'md', 'cooktop', 'mount', 'faucet', 'ovens', 'shape'].forEach(k => { if (d[k] !== undefined) f[k] = d[k]; });
  // 0.64.107: stairs climb as high as the room's walls plus a 12" floor (9' with 8' walls); the size follows the steps.
  if (d.kind === 'stair') { const wh = S.walls.length ? Math.max(...S.walls.map(w => +w.height || 96)) : 96; f.h = wh + 12; delete f.name; stairFit(f); }
  return f;
}
function fixtPlace(k, p) {
  const f = fixtNew(k); if (!f) return false;
  const at = fixtSpot(f, p, ui.px);
  if (!at) { flash(fixtFloor(f) ? 'There is no room for that there.' : 'Move closer to a wall.'); return false; }
  mutate(() => { S.fixtures = S.fixtures || []; S.fixtures.push(Object.assign(f, at)); if (typeof fridgePlaced === 'function') fridgePlaced(f); });
  ui.sel = { type: 'fixt', id: f.id }; ui.elevWall = f.wall; ui.fixtGhost = null;
  return true;
}

/* ---------- Plan ---------- */
function fixtPlanOne(f, ghost) {
  const w = wall(f.wall); if (!w) return '';
  const g = wg(w), poly = fixtPoly(f), px = ui.px || 0.1, sel = !ghost && fixtSel(f.id), id = ghost ? '' : ` data-fixt="${f.id}"`;
  const P = (a, b) => wallPt(w, g, f.side, a, b), h = w.thick / 2;
  const cls = `fixt fx-${f.kind}${sel ? ' sel' : ''}${ghost ? ' ghost' : ''}`;
  if (isStair(f)) return stairPlanSVG(f, cls, id);
  let s = '';
  if (fixtHole(f)) {
    const [a0, a1] = fixtInner(f), q = (x0, x1, b0, b1) => polyPts([P(x0, b0), P(x1, b0), P(x1, b1), P(x0, b1)]);
    s += `<polygon class="fx-gap nss" points="${q(a0, a1, -h - 0.05, h + 0.05)}"/>`;
    // Jambs across the wall, and the casing on both faces.
    s += `<path class="${cls} nss" d="M${polyPts([P(a0, -h), P(a0, h)]).replace(' ', 'L')}M${polyPts([P(a1, -h), P(a1, h)]).replace(' ', 'L')}"/>`;
    if (!f.bare) [[-h - 0.75, -h], [h, h + 0.75]].forEach(([b0, b1]) => { s += `<polygon class="${cls} fx-case nss" points="${q(f.off, a0, b0, b1)}"/><polygon class="${cls} fx-case nss" points="${q(a1, f.off + f.w, b0, b1)}"/>`; });
    if (f.kind === 'window') [-h / 3, h / 3].forEach(b => { const u = P(a0, b), z = P(a1, b); s += `<line class="${cls} nss" x1="${u.x}" y1="${u.y}" x2="${z.x}" y2="${z.y}"/>`; });
    if (doorHasLeaf(f)) s += doorPlanSVG(f, P, h, a0, a1, cls);
    s += `<polygon class="fx-hit" points="${q(f.off, f.off + f.w, -h - 2, h + 2)}"${id}/>`;
    return s;
  }
  const at = (a, b) => P(f.off + a, h + b), ang = (() => { let a = Math.atan2(g.u.y, g.u.x) * 180 / Math.PI; if (a > 90 || a <= -90) a += 180; return a; })();
  if (fixtSink(f)) {
    // The sink's outside (solid when its rim sits on the top, dashed when it hangs under it), the cutout in the top
    // with its real corners, and the bowls inside it.
    const k = sinkCut(f), Q = pts => polyPts(pts.map(q => P(q.x, h + q.y))), under = k.mount !== 'drop';
    const rim = roundRectPts(f.off, k.sy0, f.off + f.w, k.sy1, k.oval ? 0 : k.r + (k.mount === 'drop' ? 0.5 : 1), k.oval);
    s += `<polygon class="${cls}${under ? ' fx-under' : ''} nss" points="${Q(rim)}"${id}/>`;
    if (f.cooktop) { [[0.27, 0.3], [0.73, 0.3], [0.27, 0.7], [0.73, 0.7]].forEach(([u, v]) => { const c = at(f.w * u, k.sy0 + (k.sy1 - k.sy0) * v); s += `<circle class="fx-burner nss" cx="${c.x}" cy="${c.y}" r="${Math.min(f.w, f.d) * 0.12}"/>`; }); return s; }
    s += `<polygon class="fx-cut nss" points="${Q(sinkCutPts(k))}" pointer-events="none"/>`;
    const n = Math.max(1, Math.min(3, f.bowls | 0 || 1)), gap = 1.5;
    if (n > 1) { const bw = (k.w - gap * (n - 1)) / n; for (let i = 1; i < n; i++) { const x = k.x0 + i * bw + (i - 0.5) * gap, a = P(x, h + k.y0), b = P(x, h + k.y1); s += `<line class="fx-divide nss" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`; } }
    const fc = at(f.w / 2, k.sy0 - 1.25); s += `<circle class="fx-faucet nss" cx="${fc.x}" cy="${fc.y}" r="1.1"/>`;
    return s;
  }
  s += `<polygon class="${cls} nss" points="${polyPts(poly)}"${id}/>`;
  if (f.kind === 'range') [[0.27, 0.3], [0.73, 0.3], [0.27, 0.68], [0.73, 0.68]].forEach(([u, v]) => { const c = at(f.w * u, f.d * v); s += `<circle class="fx-burner nss" cx="${c.x}" cy="${c.y}" r="${Math.min(f.w, f.d) * 0.13}"/>`; });
  if (f.kind === 'washer' || f.kind === 'dryer') { const c = at(f.w / 2, f.d * 0.55); s += `<circle class="fx-burner nss" cx="${c.x}" cy="${c.y}" r="${Math.min(f.w, f.d) * 0.3}"/>`; }
  const fs = Math.min(13 * px, f.w * 0.3, f.d * 0.3), mid = at(f.w / 2, f.d / 2);
  s += `<text class="lbl fx-lbl" x="${mid.x}" y="${mid.y}" font-size="${fs}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${ang} ${mid.x} ${mid.y})" pointer-events="none">${esc(fixtDef(f).ab || '')}</text>`;
  return s;
}
// low: the appliances under the countertop, drawn before the tops so the top shows over them.
function fixtPlanSVG(low) {
  let s = fixtList().filter(f => !fixtSel(f.id) && fixtUnder(f) === !!low).map(f => fixtPlanOne(f)).join('');
  if (low) return s;
  const sel = ui.sel && ui.sel.type === 'fixt' && fixtById(ui.sel.id); if (sel) s += fixtPlanOne(sel);
  const gh = ui.fixtGhost; if (gh && wall(gh.wall)) s += fixtPlanOne(gh, true);
  return s;
}

/* ---------- Elevation ---------- */
// 0.64.123 (Ayden 2026-12-01: "this shows the washer and dryer when it shouldnt the doors cover it"): an appliance with
// closed fronts standing in front of it (pocket doors, a cabinet or panel pulled out past it) over its whole face is not
// drawn in the elevation; it can still be picked there.
function fixtCovered(f) {
  if (fixtHole(f) || fixtSink(f)) return false;
  const fd = f.d || 0;
  return S.cabinets.some(c => c.wall === f.wall && c.side === f.side && (c.outset || 0) >= fd - 1 && c.h > 12 &&
    c.off <= f.off + 0.5 && c.off + c.w >= f.off + f.w - 0.5 && (c.elev || 0) <= (f.elev || 0) + 0.5 && (c.elev || 0) + c.h >= (f.elev || 0) + f.h - 0.5);
}
function fixtElevSVG(w, side, L, fs, holes) {
  const gh = ui.fixtGhost && ui.fixtGhost.wall === w.id && fixtHole(ui.fixtGhost) === !!holes && (holes || ui.fixtGhost.side === side) ? [ui.fixtGhost] : [];
  return fixtList().concat(gh).filter(f => f.wall === w.id && fixtHole(f) === !!holes && (holes || f.side === side) && f.kind !== 'stairhole').map(f => {
    const x = side === 1 ? f.off : L - f.off - f.w, ghost = f === ui.fixtGhost, sel = !ghost && fixtSel(f.id), cls = `fixt fx-${f.kind}${sel ? ' sel' : ''} nss`;
    let s = ghost ? '<g class="fx-ghost" pointer-events="none">' : `<g data-fixt="${f.id}">`;
    // 0.64.107: stairs show their steps, seen from the room (stairs.js).
    if (f.kind === 'stair') { s += stairElevSVG(f, x, cls); if (sel) s += `<rect class="ev-sel nss" x="${x}" y="${-f.h}" width="${f.w}" height="${f.h}"/>`; return s + '</g>'; }
    if (fixtSink(f)) {
      // Under the countertop: dashed bowl; above it the faucet.
      const t = fixtCounter(f).top + sinkLift(f), cx = x + f.w / 2;
      if (f.cooktop) { s += `<rect class="fixt fx-sink nss" x="${x}" y="${-t - 0.4}" width="${f.w}" height="0.4"/><rect class="fx-bowl ev nss" x="${x + 1}" y="${-t}" width="${f.w - 2}" height="${f.h}"/><rect class="ev-hit" x="${x}" y="${-t - 2}" width="${f.w}" height="${2 + f.h}"/>`; return s + '</g>'; }
      s += f.apron ? `<rect class="fixt fx-sink nss" x="${x}" y="${-t}" width="${f.w}" height="${f.h}"/>` : (k => `<rect class="fx-bowl ev nss" x="${x + (f.w - k.w) / 2}" y="${-t}" width="${k.w}" height="${f.h}" rx="${Math.min(k.r, 2)}"/>`)(sinkCut(f));
      s += `<path class="fx-faucet ev nss" d="M${cx - 1} ${-t}V${-t - 11}Q${cx - 1} ${-t - 14} ${cx + 2} ${-t - 14}Q${cx + 5} ${-t - 14} ${cx + 5} ${-t - 11}V${-t - 9.5}"/>`;
      s += `<rect class="ev-hit" x="${x}" y="${-t - 14}" width="${f.w}" height="${14 + f.h}"/>`;
    } else if ((f.panels || fixtCovered(f)) && !ghost) {
      // 0.61.3: the panel fronts stand in front of it and show instead; it can still be picked there.
      const y = -(f.elev + f.h);
      s += `<rect class="ev-hit" x="${x}" y="${y}" width="${f.w}" height="${f.h}"/>`;
      if (sel) s += `<rect class="ev-halo nss" x="${x}" y="${y}" width="${f.w}" height="${f.h}"/><rect class="ev-sel nss" x="${x}" y="${y}" width="${f.w}" height="${f.h}"/>`;
    } else {
      const y = -(f.elev + f.h), art = !fixtHole(f) ? fixtElevArt(f, x, y) : null;
      const ad = doorIsArch(f) && archElevD(f, a => side === 1 ? a : L - a);
      s += art && art.shape ? art.shape.replace(/CLS/g, cls) : ad ? `<path class="${cls}" d="${ad.outer}"/>` : `<rect class="${cls}" x="${x}" y="${y}" width="${f.w}" height="${f.h}"/>`;
      if (fixtHole(f)) {
        const [a0, a1, z0, z1] = fixtInner(f), ix = side === 1 ? a0 : L - a1, iw = a1 - a0, iy = -z1, ih = z1 - z0;
        s += ad ? `<path class="fx-hole nss" d="${ad.hole}"/>` : `<rect class="fx-hole nss" x="${ix}" y="${iy}" width="${iw}" height="${ih}"/>`;
        if (f.kind === 'window') s += `<rect class="fx-glass nss" x="${ix + 1}" y="${iy + 1}" width="${iw - 2}" height="${ih - 2}"/><path class="fx-line nss" d="${f.hung ? `M${ix} ${iy + ih / 2}H${ix + iw}` : iw > 40 ? `M${ix + iw / 2} ${iy}V${iy + ih}` : ''}"/>`;
        else if (doorHasLeaf(f)) s += doorElevSVG(f, a => side === 1 ? a : L - a, a0, a1, z0, z1, side);
      }
      // 0.63.92 (Ayden 2026-11-26: "something more detailed than what they were, like ... the range has a section of the
      // stove that has all like the knobs"): each appliance is a line drawing with its parts (fixtElevArt).
      else if (art) s += art.art;
      // On paper every appliance is named, so the builders can tell a fridge from an opening.
      if ((fixtDef(f).ab && !art) || (ui.printing && !fixtHole(f))) s += `<text class="lbl-m fx-lbl" x="${x + f.w / 2}" y="${y + f.h * 0.82}" font-size="${fs}" text-anchor="middle" pointer-events="none">${esc(fixtName(f))}</text>`;
      s += `<rect class="ev-hit" x="${x}" y="${y}" width="${f.w}" height="${f.h}"/>`;
      if (sel) s += `<rect class="ev-halo nss" x="${x}" y="${y}" width="${f.w}" height="${f.h}"/><rect class="ev-sel nss" x="${x}" y="${y}" width="${f.w}" height="${f.h}"/>`;
    }
    if (sel && fixtSink(f)) { const t = fixtCounter(f).top + sinkLift(f); s += `<rect class="ev-sel nss" x="${x}" y="${-t - 14}" width="${f.w}" height="${14 + f.h}"/>`; }
    return s + '</g>';
  }).join('');
}
// 0.63.92: an appliance in the elevation as a line drawing of its front (Ayden 2026-11-26: not the exact picture, but
// more detail than a box: the range's knob panel, handles, oven windows, the fridge's doors and drawer, a hood's chimney).
// Returns { art } drawn over its box, and { shape } (CLS = its classes) when its outline isn't a plain box (hoods).
// The parts are placed in inches from the box, so they stretch with any size.
function fixtElevArt(f, x, y) {
  const w = +f.w || 0, h = +f.h || 0; if (w < 4 || h < 3) return null;
  const n3 = v => Math.round(v * 1000) / 1000;
  const R = (a, b, rw, rh, c = 'fx-line', rx = 0) => rw > 0.05 && rh > 0.05 ? `<rect class="${c} nss" x="${n3(a)}" y="${n3(b)}" width="${n3(rw)}" height="${n3(rh)}"${rx ? ` rx="${n3(rx)}"` : ''}/>` : '';
  const P = d => `<path class="fx-line nss" d="${d}"/>`;
  const C = (cx, cy, r, c = 'fx-knb') => `<circle class="${c} nss" cx="${n3(cx)}" cy="${n3(cy)}" r="${n3(r)}"/>`;
  const H = (a, b, len) => R(a, b - 0.45, len, 0.9, 'fx-hdl', 0.45);         // a bar handle across
  const V = (a, b, len) => R(a - 0.45, b, 0.9, len, 'fx-hdl', 0.45);         // a bar handle up and down
  const grille = (b, gh) => { let g = R(x + 0.5, b, w - 1, gh); for (let i = 1, n = Math.max(3, Math.round(w / 2.5)); i < n; i++) { const gx = x + 0.5 + (w - 1) * i / n; g += P(`M${n3(gx)} ${n3(b + 0.6)}V${n3(b + gh - 0.6)}`); } return g; };
  const id = (f.lib || '') + ' ' + (f.name || '').toLowerCase();
  let a = '';
  if (f.kind === 'range') {
    const pro = /pro/.test(id), guard = !!f.guard, toe = pro ? 2.5 : 1.5;
    let top = y;
    if (guard) { const g = Math.min(7, h * 0.15); a += R(x, y, w, g); const kn = 4; for (let i = 0; i < kn; i++) a += C(x + w * (i < 2 ? 0.12 + i * 0.12 : 0.64 + (i - 2) * 0.12), y + g / 2, Math.min(1.1, g * 0.2)); a += R(x + w / 2 - 3, y + g / 2 - 1.1, 6, 2.2, 'fx-dark', 0.3); top = y + g; }
    a += P(`M${x} ${n3(top + 0.8)}H${x + w}`);                                        // the cooktop's edge
    if (!guard) a += R(x + 2, top - 0.9, w - 4, 0.9, 'fx-dark');                          // grates over the top
    const band = pro ? 6 : 4.5, bt = top + 0.8, kn = guard ? 0 : pro ? Math.max(4, Math.round(w / 6)) : (w >= 33 ? 6 : 5);
    a += P(`M${x} ${n3(bt + band)}H${x + w}`);
    for (let i = 0; i < kn; i++) {
      const cx = x + w * (i + 0.5) / kn, skip = !pro && kn >= 5 && i === Math.floor(kn / 2);
      if (skip) a += R(cx - 2.5, bt + band / 2 - 0.9, 5, 1.8, 'fx-dark', 0.3); else a += C(cx, bt + band / 2, pro ? 1.35 : 1);
      if (pro) a += P(`M${n3(cx)} ${n3(bt + band / 2 - 1.35)}V${n3(bt + band / 2 - 0.5)}`);
    }
    const dt = bt + band + 0.6, drw = pro ? 0 : Math.min(6, h * 0.15), db = y + h - toe - drw - (drw ? 0.4 : 0);
    const doors = pro && w >= 48 ? [[x, x + w * 0.6], [x + w * 0.6, x + w]] : [[x, x + w]];
    doors.forEach(([d0, d1]) => {
      a += R(d0 + 0.6, dt, d1 - d0 - 1.2, db - dt);
      a += H(d0 + 2.5, dt + 1.8, d1 - d0 - 5);
      a += R(d0 + 3.5, dt + 4.5, d1 - d0 - 7, Math.max(1, (db - dt) - 8), 'fx-glass', 0.6);
    });
    if (drw) { a += R(x + 0.6, db + 0.4, w - 1.2, drw); a += H(x + w * 0.3, db + 0.4 + drw * 0.35, w * 0.4); }
    a += P(`M${x} ${n3(y + h - toe)}H${x + w}`);
    return { art: a };
  }
  if (f.kind === 'fridge') {
    const toe = Math.min(4, h * 0.06), bot = y + h - toe, body = bot - y;
    a += grille(bot, toe);
    const column = /col/.test(id), sbs = /side/.test(id) || /sbs/.test(id), bfz = /bottom|fr-bf/.test(id), std = /fr-std|standard/.test(id) && !bfz;
    if (column) { a += R(x + 0.5, y + 0.5, w - 1, body - 1); a += V(x + w - 2.5, y + body * 0.1, body * 0.5); }
    else if (sbs) { const sx = x + w * 0.42; a += R(x + 0.5, y + 0.5, sx - x - 0.8, body - 1); a += R(sx + 0.3, y + 0.5, x + w - sx - 0.8, body - 1); a += V(sx - 2, y + body * 0.15, body * 0.6); a += V(sx + 2, y + body * 0.15, body * 0.6); a += R(x + w * 0.1, y + body * 0.28, w * 0.2, body * 0.2, 'fx-glass', 0.5); }
    else if (std) { const s1 = y + body * 0.3; a += R(x + 0.5, y + 0.5, w - 1, s1 - y - 0.8); a += R(x + 0.5, s1 + 0.3, w - 1, bot - s1 - 0.8); a += V(x + 2.5, y + body * 0.08, body * 0.16); a += V(x + 2.5, s1 + body * 0.05, body * 0.3); }
    else if (bfz) { const s1 = y + body * 0.64; a += R(x + 0.5, y + 0.5, w - 1, s1 - y - 0.8); a += R(x + 0.5, s1 + 0.3, w - 1, bot - s1 - 0.8); a += V(x + w - 2.5, y + body * 0.2, body * 0.38); a += H(x + w * 0.2, s1 + 2.5, w * 0.6); }
    else {
      // French doors over a freezer drawer.
      const s1 = y + body * 0.6, m = x + w / 2;
      a += R(x + 0.5, y + 0.5, m - x - 0.8, s1 - y - 0.8); a += R(m + 0.3, y + 0.5, x + w - m - 0.8, s1 - y - 0.8); a += R(x + 0.5, s1 + 0.3, w - 1, bot - s1 - 0.8);
      a += V(m - 1.8, y + body * 0.12, body * 0.38); a += V(m + 1.8, y + body * 0.12, body * 0.38); a += H(x + w * 0.2, s1 + 2.5, w * 0.6);
      if (/ice|fdice/.test(id)) a += R(x + w * 0.14, y + body * 0.24, w * 0.18, body * 0.17, 'fx-glass', 0.5);
    }
    return { art: a };
  }
  if (f.kind === 'dw') {
    const st = 4.5, toe = 4;
    a += P(`M${x} ${y + st}H${x + w}`) + H(x + 3, y + st + 1.6, w - 6) + P(`M${x} ${n3(y + h - toe)}H${x + w}`) + R(x + 1.5, y + h - toe + 0.8, w - 3, toe - 1.6);
    if (/pro/.test(id)) for (let i = 0; i < 4; i++) a += R(x + w - 8 + i * 1.6, y + st / 2 - 0.4, 1, 0.8, 'fx-dark');
    else a += R(x + w - 6, y + st / 2 - 0.5, 4, 1, 'fx-dark', 0.3);
    return { art: a };
  }
  if (f.kind === 'ucfridge') {
    const toe = 4, gb = y + h - toe;
    a += R(x + 1, y + 1, w - 2, gb - y - 1.5) + R(x + 3, y + 3, w - 8, gb - y - 5.5, 'fx-glass', 0.4) + V(x + w - 2.6, y + (gb - y) * 0.2, (gb - y) * 0.45) + grille(gb, toe);
    const step = /wine/.test(id) ? 3.5 : 7;
    for (let sy = y + 3 + step; sy < gb - 3; sy += step) a += P(`M${x + 3} ${n3(sy)}H${x + w - 5}`);
    return { art: a };
  }
  if (f.kind === 'mw') {
    const vent = 2.5, dw = w * 0.72;
    a += P(`M${x} ${y + vent}H${x + w}`);
    for (let i = 1, n = Math.round(w / 1.5); i < n; i++) a += P(`M${n3(x + w * i / n)} ${y + 0.7}V${y + vent - 0.7}`);
    a += P(`M${n3(x + dw)} ${y + vent}V${y + h}`) + R(x + 2, y + vent + 2, dw - 6, h - vent - 4.5, 'fx-glass', 0.5) + V(x + dw - 1.8, y + vent + 2, h - vent - 4.5);
    const kx = x + dw + 1.2, kw = w - dw - 2.4; a += R(kx, y + vent + 1.2, kw, 2, 'fx-dark', 0.3);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) a += R(kx + c * kw / 3 + 0.3, y + vent + 4.2 + r * 2, kw / 3 - 0.6, 1.3, 'fx-line', 0.2);
    return { art: a };
  }
  if (f.kind === 'hood') {
    const cx = x + w / 2, band = Math.min(3, h * 0.3);
    if (h <= 12 || /under/.test(id)) {
      a += P(`M${x} ${n3(y + h - band)}H${x + w}`); for (let i = 0; i < 3; i++) a += R(x + w - 9 + i * 2.2, y + h - band / 2 - 0.4, 1.4, 0.8, 'fx-dark', 0.2);
      a += R(x + 3, y + h - 0.5, w * 0.25, 0.5, 'fx-glass');
      return { art: a };
    }
    const glassH = /glass/.test(id), proH = /pro|taper|cont/.test(id);
    const can = Math.min(proH ? h * 0.55 : 11, h * 0.5), ct = y + h - band - can, cw = Math.min(12, w * 0.38), tw = proH ? w * 0.82 : w * 0.45;
    const shape = `<path class="CLS" d="M${n3(cx - cw / 2)} ${y}H${n3(cx + cw / 2)}V${n3(ct)}H${n3(cx + tw / 2)}L${x + w} ${n3(y + h - band)}V${y + h}H${x}V${n3(y + h - band)}L${n3(cx - tw / 2)} ${n3(ct)}H${n3(cx - cw / 2)}Z"/>`;
    if (glassH) a += `<path class="fx-glass nss" d="M${n3(cx - tw / 2)} ${n3(ct)}H${n3(cx + tw / 2)}L${x + w} ${n3(y + h - band)}H${x}Z"/>`;
    a += P(`M${x} ${n3(y + h - band)}H${x + w}M${n3(cx - cw / 2)} ${n3(ct)}H${n3(cx + cw / 2)}`);
    for (let i = 0; i < 4; i++) a += R(cx - 4 + i * 2.2, y + h - band / 2 - 0.4, 1.4, 0.8, 'fx-dark', 0.2);
    return { shape, art: a };
  }
  if (f.kind === 'washer' || f.kind === 'dryer') {
    const one = (yy, hh, dry) => {
      let o = '';
      if (f.topLoad && !f.stack) {
        const bk = Math.min(7, hh * 0.17);
        o += P(`M${x} ${n3(yy + bk)}H${x + w}`) + C(x + w * 0.78, yy + bk / 2, Math.min(2, bk * 0.3)) + R(x + w * 0.38, yy + bk / 2 - 1, w * 0.24, 2, 'fx-dark', 0.3) + C(x + w * 0.18, yy + bk / 2, Math.min(1.4, bk * 0.22));
        o += P(`M${x + 1} ${n3(yy + bk + 2)}H${x + w - 1}`) + P(`M${x} ${n3(yy + hh - 2)}H${x + w}`);
        return o;
      }
      const cp = Math.min(7, hh * 0.18), r = Math.min(w, hh - cp) * 0.34, cy = yy + cp + (hh - cp - 2) * 0.47;
      o += P(`M${x} ${n3(yy + cp)}H${x + w}`) + C(x + w * 0.78, yy + cp / 2, Math.min(2.2, cp * 0.32)) + R(x + w * 0.4, yy + cp / 2 - 1, w * 0.2, 2, 'fx-dark', 0.3);
      if (!dry) o += R(x + 1.5, yy + 1.2, w * 0.25, cp - 2.4, 'fx-line', 0.4);
      o += C(x + w / 2, cy, r, 'fx-line') + C(x + w / 2, cy, r * 0.72, 'fx-glass') + R(x + w / 2 + r - 0.2, cy - 2, 1, 4, 'fx-hdl', 0.4) + P(`M${x} ${n3(yy + hh - 2)}H${x + w}`);
      return o;
    };
    if (f.stack) { a += one(y, h / 2, true) + P(`M${x} ${n3(y + h / 2)}H${x + w}`) + one(y + h / 2, h / 2, false); }
    else a += one(y, h, f.kind === 'dryer');
    return { art: a };
  }
  if (f.kind === 'oven') {
    const n = Math.max(1, Math.min(2, f.ovens | 0 || (h > 40 ? 2 : 1))), st = Math.min(4, h * 0.12), dh = (h - st) / n;
    a += P(`M${x} ${n3(y + st)}H${x + w}`) + R(x + w / 2 - 3, y + st / 2 - 0.9, 6, 1.8, 'fx-dark', 0.3);
    [0.15, 0.27, 0.73, 0.85].forEach(k => { a += C(x + w * k, y + st / 2, Math.min(0.9, st * 0.22)); });
    for (let i = 0; i < n; i++) { const t = y + st + i * dh; if (i) a += P(`M${x} ${n3(t)}H${x + w}`); a += H(x + 2.5, t + 2, w - 5) + R(x + 3.5, t + 4.5, w - 7, Math.max(1, dh - 8), 'fx-glass', 0.6); }
    return { art: a };
  }
  return null;
}
// Elevation drag: along the wall, and up and down for windows.
function fixtElevMove(d, p) {
  const f = fixtById(d.fixt), w = f && wall(f.wall); if (!w) return;
  const dx = p.x - d.sx, dz = -(p.y - d.sy), side = elevSide(w);
  if (!d.live && Math.abs(dx) < 1 && Math.abs(dz) < 1) return;
  d.live = true;
  const off = fixtFree(f, f.wall, f.side, Math.round((d.off + (side === 1 ? dx : -dx)) * 4) / 4, ui.elevPx);
  if (off !== null) f.off = r3(off);
  if (f.kind === 'window' || fixtLoose(f) || fixtHung(f)) f.elev = Math.max(0, Math.round((d.elev + dz) * 4) / 4);
  renderElev(); renderPlan();
}

/* ---------- 3D ---------- */
// The openings cut in a wall: its own doors and windows, and (0.64.111, Ayden 2026-12-01: "i have to have multiple
// seperate walls because of the stepped ceiling but windows only work on the active wall", "i need them to work on every
// wall") any door or window on another wall in line with it that runs onto this one. An opening that runs past the
// wall's end is cut to the end of the wall's thickness, so no sliver is left at the joint.
function fixtWallHoles(w, g, only = fixtHole) {
  const L = g.L, H = w.height, t = w.thick || 4, out = [];
  const add = (a0, a1, z0, z1) => { const o = { a0: a0 < 0.01 ? Math.max(-t / 2, a0) : a0, a1: a1 > L - 0.01 ? Math.min(L + t / 2, a1) : a1, z0: Math.max(0, z0), z1: Math.min(H, z1) };
    o.a0 = Math.max(-t / 2, o.a0); o.a1 = Math.min(L + t / 2, o.a1); if (o.a1 - o.a0 > 0.1 && o.z1 - o.z0 > 0.1) out.push(o); };
  fixtList().forEach(f => {
    if (!fixtHole(f) || !only(f)) return;
    const [a0, a1, z0, z1] = fixtInner(f);
    if (f.wall === w.id) { add(a0, a1, z0, z1); return; }
    const w2 = wall(f.wall); if (!w2 || w2.hidden) return;
    const g2 = wg(w2);
    // In line: parallel, and the other wall's line within half a thickness of this one's.
    if (Math.abs(g2.u.x * g.u.y - g2.u.y * g.u.x) > 0.01) return;
    if (Math.abs((w2.x1 - w.x1) * g.n.x + (w2.y1 - w.y1) * g.n.y) > Math.max(t, w2.thick || 4) / 2 + 0.5) return;
    const at = a => (w2.x1 + g2.u.x * a - w.x1) * g.u.x + (w2.y1 + g2.u.y * a - w.y1) * g.u.y;
    const b0 = Math.min(at(a0), at(a1)), b1 = Math.max(at(a0), at(a1));
    if (b1 <= 0.01 || b0 >= L - 0.01) return;
    add(b0, b1, z0, z1);
  });
  return out;
}

// The wall cut into pieces around its doors and windows (local x runs along the wall, centered on its middle).
function fixtWall3(w, g, wm, edges, only = fixtHole) {
  const L = g.L, H = w.height, t = w.thick;
  const holes = fixtWallHoles(w, g, only);
  // 0.63.53: where a joined room drawn earlier already has its wall on this line, that stretch is left to it (house.js).
  if (typeof houseCover === 'function') (houseCover(w) || []).forEach(c => holes.push({ a0: c.a0, a1: c.a1, z0: 0, z1: H }));
  holes.sort((a, b) => a.a0 - b.a0);
  if (!holes.length) return [box3(L + t, H, t, wm, 0, H / 2, 0, edges)];
  // 0.64.106 (Ayden 2026-11-30: "weird seams above doorways"): the pieces round a doorway meet with square edges (an eased
  // edge on each left a groove up the wall from each jamb) and their faces carry the wall's texture on from piece to
  // piece (each face's texture started at its own corner).
  const k = (wm.userData && wm.userData.texScale) || 24;
  // Every piece is also cut at the heights of every hole's top and bottom, so the pieces beside a doorway meet the ones
  // over it corner to corner (a piece edge running past another piece's corner leaves a hairline crack).
  const zs = [...new Set(holes.flatMap(o => [o.z0, o.z1]).filter(z => z > 0.01 && z < H - 0.01).map(z => Math.round(z * 1000) / 1000))].sort((a, b) => a - b);
  const out = [], piece = (a0, a1, z0, z1) => {
    if (!(a1 - a0 > 0.01 && z1 - z0 > 0.01)) return;
    const cut = zs.find(z => z > z0 + 0.01 && z < z1 - 0.01);
    if (cut !== undefined) { piece(a0, a1, z0, cut); piece(a0, a1, cut, z1); return; }
    rects.push({ a0, a1, z0, z1 });
  }, rects = [], mesh = ({ a0, a1, z0, z1 }) => {
    // A face against the next piece isn't drawn: at the shared corner it would show through as a bright line.
    const by = (fn) => rects.some(fn), ov = (p0, p1, q0, q1) => Math.min(p1, q1) - Math.max(p0, q0) > 0.001, eq = (p, q) => Math.abs(p - q) < 0.001;
    // Each piece is built at its own corners (not from a middle and a size), so two pieces meeting share exactly the same
    // numbers along that edge and no hairline shows between them; the faces' texture runs on from piece to piece.
    const X0 = a0 - L / 2, X1 = a1 - L / 2, Z = t / 2, pos = [], nor = [], uvs = [];
    const quad = (p, n, uv) => [0, 1, 2, 0, 2, 3].forEach(i => { pos.push(...p[i]); nor.push(...n); uvs.push(...uv[i]); });
    const fu = (x, y, s) => [s * x / k, y / k];
    quad([[X0, z0, Z], [X1, z0, Z], [X1, z1, Z], [X0, z1, Z]], [0, 0, 1], [fu(X0, z0, 1), fu(X1, z0, 1), fu(X1, z1, 1), fu(X0, z1, 1)]);
    quad([[X1, z0, -Z], [X0, z0, -Z], [X0, z1, -Z], [X1, z1, -Z]], [0, 0, -1], [fu(X1, z0, -1), fu(X0, z0, -1), fu(X0, z1, -1), fu(X1, z1, -1)]);
    if (!by(r => eq(r.z0, z1) && ov(r.a0, r.a1, a0, a1))) quad([[X0, z1, Z], [X1, z1, Z], [X1, z1, -Z], [X0, z1, -Z]], [0, 1, 0], [[X0 / k, Z / k], [X1 / k, Z / k], [X1 / k, -Z / k], [X0 / k, -Z / k]]);
    if (!by(r => eq(r.z1, z0) && ov(r.a0, r.a1, a0, a1))) quad([[X0, z0, -Z], [X1, z0, -Z], [X1, z0, Z], [X0, z0, Z]], [0, -1, 0], [[X0 / k, -Z / k], [X1 / k, -Z / k], [X1 / k, Z / k], [X0 / k, Z / k]]);
    if (!by(r => eq(r.a0, a1) && ov(r.z0, r.z1, z0, z1))) quad([[X1, z0, Z], [X1, z0, -Z], [X1, z1, -Z], [X1, z1, Z]], [1, 0, 0], [[Z / k, z0 / k], [-Z / k, z0 / k], [-Z / k, z1 / k], [Z / k, z1 / k]]);
    if (!by(r => eq(r.a1, a0) && ov(r.z0, r.z1, z0, z1))) quad([[X0, z0, -Z], [X0, z0, Z], [X0, z1, Z], [X0, z1, -Z]], [-1, 0, 0], [[-Z / k, z0 / k], [Z / k, z0 / k], [Z / k, z1 / k], [-Z / k, z1 / k]]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, wm);
    if (edges && !R3) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat3()));
    out.push(m);
  };
  let at = -t / 2;
  holes.forEach(o => {
    const a0 = Math.max(at, o.a0); if (o.a1 <= a0) return;
    piece(at, a0, 0, H); piece(a0, o.a1, 0, o.z0); piece(a0, o.a1, o.z1, H); at = o.a1;
  });
  piece(at, L + t / 2, 0, H);
  rects.forEach(mesh);
  // 0.63.30: an arched opening fills the wall back in above its curve.
  fixtList().filter(f => f.wall === w.id && fixtHole(f) && only(f) && doorIsArch(f) && !(typeof houseSkip === 'function' && houseSkip(f))).forEach(f => out.push(archSpandrel3(f, L, t, wm)));
  return out;
}
// A flat piece (outline pts, holes) in a wall group's x/z, top at y, t thick (extruded down).
function flatSlab3(pts, holes, y, t, material) {
  const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, p.y)));
  holes.forEach(h => sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p.x, p.y)))));
  const me = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.01, t), bevelEnabled: false, curveSegments: 1 }), material);
  me.rotation.x = Math.PI / 2; me.position.y = y;
  return me;
}
// A sink's faucet model at its own size: its base centred on the sink (0.64.5, not its box, which takes in the handle), its back 1/2" off the back of the top's cutout space
// (never past the wall), standing on the top. Null until the model is in.
function fixtFaucetMesh(f, k, c, selCol) {
  const key = 'std:' + fixtFaucet(f); modelLoad(key);
  const ms = modelSize(key); if (!ms) return null;
  const [mw, md, mh] = ms, mm = modelMesh(key, mw, mh, md, selCol); if (!mm) return null;
  const back = k.open ? Math.max(0.5, k.y0 - 3) : Math.max(0.5, Math.min(k.sy0, k.y0 - 0.5) - 2.25);
  const bx = modelBaseX(key);
  mm.position.set(f.w / 2 - (bx == null ? mw / 2 : bx), c.top, Math.max(0.5, back - 0.5));
  return mm;
}
// 0.63.48: Realistic glass for windows and glass doors is clear (a faint tint and a sharp reflection), so what is outside shows.
function fixtGlass3() { return fixtGlass3.m || (fixtGlass3.m = new THREE.MeshStandardMaterial({ color: 0x1b2328, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0, envMapIntensity: 0.6, depthWrite: false })); }
function fixt3d(v, selCol) {
  const metal = flat3('#c3c7cc'), white = flat3('#f3f3f1'), dark = flat3('#3b3f44'), glass = R3 ? fixtGlass3() : flat3('#a8cfe6', 0.35), wood = flat3('#d9c3a0'), trim = flat3('#ffffff');
  fixtList().forEach(f => {
    const w = wall(f.wall); if (!w) return;
    // A joined doorway's casing and door are drawn once, by the other half (house.js).
    if (typeof houseSkip === 'function' && houseSkip(f)) return;
    // 0.64.123: a printed room alone leaves out doorways in its open sides (a hidden wall holding them): nothing to see.
    if (v.oneRoom && w.hidden && fixtHole(f)) return;
    // 0.64.123: a doorway, window or door in a wall hides with that wall (cutaway, wallCut3 / printCutaway).
    const cut = fixtHole(f) && v.wallCuts && v.wallCuts[f.wall];
    const sel = fixtSel(f.id), hot = sel ? flat3(selCol) : null, tag = o => { o.traverse(m => { if (m.isMesh) m.userData.fixtId = f.id; }); if (cut) o.userData.cut = cut; return o; };
    if (isStair(f)) { tag(stair3(v, f, w, hot)); return; }
    if (fixtHole(f)) {
      // In the wall: glass for a window, a closed slab for a door, and a thin casing on both faces.
      const grp = wallGroup(w, 1, 0, -w.thick), T = w.thick, [a0, a1, z0, z1] = fixtInner(f), iw = a1 - a0, ih = z1 - z0, c = f.bare ? 0 : CASE;
      // An imported door or window model fills the opening, through the wall's thickness.
      const fm = fixtModelOf(f), md = fm && Math.max(fm.md || 0, T + 1), mm = md && modelMesh(fm.model, f.w, f.h, md, sel && selCol);
      // Walk can open a door: an opened (or opening) door draws as a plain leaf on its hinge instead of the model.
      const ajar = doorHasLeaf(f) && typeof doorAjar === 'function' && doorAjar(typeof doorKey === 'function' ? doorKey(f) : f.id) > 0;
      if (mm && !ajar && !f.dtype) { mm.position.set(f.off, f.elev, (T - md) / 2); grp.add(mm); v.root.add(tag(grp)); return; }
      if (f.kind === 'window') grp.add(box3(iw, ih, 0.25, hot ? flat3(selCol, 0.35) : glass, (a0 + a1) / 2, (z0 + z1) / 2, T / 2, false));
      if (doorHasLeaf(f)) doorLeaves3(f, grp, T, a0, a1, z0, z1, { wood, glass, dark, hot, selCol: sel && selCol });
      if (doorIsArch(f)) { archCasing3(f, grp, T, hot || trim); v.root.add(tag(grp)); return; }
      if (c) [-0.25, T + 0.25].forEach(zc => {
        grp.add(box3(c, f.h - (z0 - f.elev), 0.5, hot || trim, f.off + c / 2, z0 + (f.h - (z0 - f.elev)) / 2, zc));
        grp.add(box3(c, f.h - (z0 - f.elev), 0.5, hot || trim, f.off + f.w - c / 2, z0 + (f.h - (z0 - f.elev)) / 2, zc));
        grp.add(box3(iw, c, 0.5, hot || trim, (a0 + a1) / 2, z1 + c / 2, zc));
        if (z0 > f.elev) grp.add(box3(iw, c, 0.5, hot || trim, (a0 + a1) / 2, f.elev + c / 2, zc));
      });
      v.root.add(tag(grp)); return;
    }
    const grp = wallGroup(w, f.side, f.side === 1 ? f.off : f.off + f.w);
    if (fixtSink(f)) {
      const c = fixtCounter(f), k = sinkCut(f, c), under = k.mount !== 'drop';
      // Wall frame (x along, y out) to the group's x and z.
      const lx = x => f.side === 1 ? x - f.off : f.off + f.w - x, L2 = pts => pts.map(q => ({ x: lx(q.x), y: q.y }));
      // The faucet (0.62.0): a SketchUp model at its own size, standing on the top behind the bowl, spout to the front.
      const fau = !f.cooktop && fixtFaucet(f) !== 'none' && fixtFaucetMesh(f, k, c, sel && selCol);
      if (fau) grp.add(fau);
      // A sink model lined up with the cutout: an undermount's rim is glued under the top, a drop-in's lies on it.
      // A cooktop or rangetop keeps its own height (the model is the part above the top).
      const fm = fixtModelOf(f);
      if (fm && f.cooktop) {
        modelLoad(fm.model); const ms = modelSize(fm.model);
        const mh = ms ? ms[2] : 0, rt = mh > 4, mm = ms && modelMesh(fm.model, f.w, mh, rt ? f.d : k.sy1 - k.sy0, sel && selCol);
        // A rangetop's knob panel lines up with the top's front edge; its body sinks into the cabinet under it.
        if (mm) { mm.position.set(0, rt ? c.top + 1.25 - mh : c.top, rt ? Math.max(0, k.depth - f.d) : k.sy0); grp.add(mm); v.root.add(tag(grp)); return; }
      }
      const mm = fm && !f.cooktop && modelMesh(fm.model, f.w, f.h, k.sy1 - k.sy0, sel && selCol);
      if (mm) { mm.position.set(0, (under ? c.top - c.thick : c.top + 0.15) - f.h + sinkLift(f), k.sy0); grp.add(mm); v.root.add(tag(grp)); return; }
      // A cooktop: black glass on the top over its cutout, with its burner box hanging under it.
      if (f.cooktop) {
        grp.add(box3(f.w, 0.25, k.sy1 - k.sy0, hot || dark, f.w / 2, c.top + 0.125, (k.sy0 + k.sy1) / 2));
        grp.add(box3(k.w, Math.max(1, f.h - 0.5), k.y1 - k.y0, hot || metal, lx((k.x0 + k.x1) / 2), c.top - c.thick - Math.max(1, f.h - 0.5) / 2, (k.y0 + k.y1) / 2));
        v.root.add(tag(grp)); return;
      }
      const steel = hot || metal, wallT = 0.06, lift = sinkLift(f), bowlTop = (under ? c.top - c.thick : c.top) + lift;
      // The bowl under the cutout: its walls (a thin ring the shape of the cutout) and its bottom.
      const bowlPts = k.open ? roundRectPts(k.x0, k.y0, k.x1, k.y1 - 0.6, k.r, false) : sinkCutPts(k);
      const grow = (pts, e) => { const cx = (k.x0 + k.x1) / 2, cy = (k.y0 + k.y1) / 2, sx = (k.x1 - k.x0) / 2, sy = (k.y1 - k.y0) / 2; return pts.map(q => ({ x: cx + (q.x - cx) * (sx + e) / sx, y: cy + (q.y - cy) * (sy + e) / sy })); };
      const ap = k.mount === 'apron' && S.cabinets.find(q => apronSinkOn(q) === f);
      const deep = Math.max(3, f.h - 0.5), low = (ap ? Math.min(ap.elev + ap.h, c.top - deep) : c.top - deep) + lift;
      grp.add(flatSlab3(L2(grow(bowlPts, wallT)), [L2(bowlPts)], bowlTop, bowlTop - low, steel));
      grp.add(flatSlab3(L2(bowlPts), [], low + 0.1, 0.1, hot || dark));
      // Bowls split by low dividers.
      const n = Math.max(1, Math.min(3, f.bowls | 0 || 1)), gap = 1.5;
      if (n > 1) { const bw = (k.w - gap * (n - 1)) / n; for (let i = 1; i < n; i++) { const x = k.x0 + i * bw + (i - 0.5) * gap; grp.add(box3(0.12, deep - 2, k.y1 - k.y0 - 0.8, steel, lx(x), low + (deep - 2) / 2, (k.y0 + k.y1) / 2, false)); } }
      // A drop-in's rim lies on the top round the cutout.
      if (k.mount === 'drop') grp.add(flatSlab3(L2(roundRectPts(f.off, k.sy0, f.off + f.w, k.sy1, k.oval ? 0 : k.r + 0.5, k.oval)), [L2(sinkCutPts(k))], c.top + 0.15 + lift, 0.15, steel));
      // Apron sink: the front shows from the cabinet below up to the countertop, at the countertop's front edge.
      if (ap) { const bot = (lift ? c.top - c.thick - f.h : ap.elev + ap.h) + lift, ah = c.top + lift - bot; if (ah > 0.5) grp.add(box3(f.w, ah, 0.6, steel, f.w / 2, bot + ah / 2, k.y1 - 0.3)); }
      if (!fau && fixtFaucet(f) !== 'none') {
        const fy = Math.max(1.2, Math.min(k.sy0, k.y0 - 0.5) - 1.25);
        grp.add(box3(1.2, 13, 1.2, steel, f.w / 2, c.top + 6.5, fy));
        grp.add(box3(1, 1, 7, steel, f.w / 2, c.top + 13, fy + 3.25));
      }
      v.root.add(tag(grp)); return;
    }
    // 0.61.4 (Ayden 2026-11-23: "the fridge is peeking through when it should just be the false doors"): with panel fronts
    // on, the appliance's own model (doors, handles, grille) is not drawn; a plain box stands behind the panels, so only
    // the panel fronts show.
    if (f.panels && PANEL_KINDS.includes(f.kind)) { grp.add(box3(f.w - 0.1, f.h - 0.1, Math.max(0.5, f.d - 0.25), hot || metal, f.w / 2, f.elev + f.h / 2, Math.max(0.5, f.d - 0.25) / 2)); v.root.add(tag(grp)); return; }
    const fm = fixtModelOf(f), mm = fm && modelMesh(fm.model, f.w, f.h, f.d, sel && selCol);
    if (mm) { mm.position.set(0, f.elev, 0); grp.add(mm); v.root.add(tag(grp)); return; }
    // 0.62.6: a wall oven: stainless, a control strip on top, then one or two doors, each with a dark window and a bar.
    if (f.kind === 'oven') {
      const n = Math.max(1, Math.min(2, f.ovens | 0 || (f.h > 40 ? 2 : 1))), strip = Math.min(4, f.h * 0.12), dh = (f.h - strip) / n;
      grp.add(box3(f.w, f.h, f.d, hot || metal, f.w / 2, f.elev + f.h / 2, f.d / 2));
      grp.add(box3(f.w - 1, strip - 0.5, 0.2, dark, f.w / 2, f.elev + f.h - strip / 2, f.d + 0.1, false));
      for (let i = 0; i < n; i++) {
        const z0 = f.elev + i * dh;
        grp.add(box3(f.w - 6, dh * 0.5, 0.2, glass, f.w / 2, z0 + dh * 0.42, f.d + 0.1, false));
        grp.add(box3(f.w - 4, 0.9, 0.9, dark, f.w / 2, z0 + dh - 2.2, f.d + 1.6));
        [-1, 1].forEach(k => grp.add(box3(0.5, 0.5, 1.2, dark, f.w / 2 + k * (f.w / 2 - 3), z0 + dh - 2.2, f.d + 0.6)));
      }
      v.root.add(tag(grp)); return;
    }
    // A loose model not imported in this browser (or still loading) shows as a solid box.
    if (fixtLoose(f)) { grp.add(box3(f.w, f.h, f.d, hot || flat3('#d4d7db'), f.w / 2, f.elev + f.h / 2, f.d / 2)); v.root.add(tag(grp)); return; }
    const body = f.kind === 'washer' || f.kind === 'dryer' ? white : metal;
    grp.add(box3(f.w, f.h, f.d, hot || body, f.w / 2, f.elev + f.h / 2, f.d / 2));
    const z = f.d + 0.4;
    // A panel-ready appliance has its panel fronts in front of it: no handles of its own.
    if (f.panels) { v.root.add(tag(grp)); return; }
    // The fronts' details ride with the appliance when it stands off the floor (a washer on a pedestal).
    const dg = new THREE.Group(); dg.position.y = f.elev || 0; grp.add(dg);
    if (f.kind === 'fridge') { dg.add(box3(f.w, 0.3, 0.2, dark, f.w / 2, f.h * 0.68, f.d + 0.1, false)); dg.add(box3(0.3, f.h * 0.32, 0.2, dark, f.w / 2, f.h * 0.84, f.d + 0.1, false)); [-2, 2].forEach(dx => dg.add(box3(0.8, f.h * 0.2, 0.8, dark, f.w / 2 + dx, f.h * 0.84, z))); dg.add(box3(f.w - 6, 0.8, 0.8, dark, f.w / 2, f.h * 0.62, z)); }
    else if (f.kind === 'dw' || f.kind === 'ucfridge') dg.add(box3(f.w - 6, 0.8, 0.8, dark, f.w / 2, f.h - 5, z));
    else if (f.kind === 'range') { dg.add(box3(f.w, 0.6, f.d, dark, f.w / 2, f.h + 0.3, f.d / 2)); dg.add(box3(f.w - 6, f.h * 0.4, 0.2, dark, f.w / 2, f.h * 0.42, f.d + 0.1, false)); dg.add(box3(f.w, 5, 2, dark, f.w / 2, f.h + 2.5, 1)); }
    else if (f.kind === 'washer' || f.kind === 'dryer') { const r = Math.min(f.w, f.h) * 0.3, cy = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.6, 32), hot || (f.kind === 'washer' ? glass : dark)); cy.rotation.x = Math.PI / 2; cy.position.set(f.w / 2, (f.h - 6) * 0.52, f.d + 0.3); dg.add(cy); dg.add(box3(f.w, 6, 0.3, dark, f.w / 2, f.h - 3, f.d + 0.15, false)); }
    v.root.add(tag(grp));
  });
}

/* ---------- Products tree, side panel and actions ---------- */
const FIXT_ICON = {
  sink: '<rect x="3" y="7" width="14" height="7" rx="1.5"/><path d="M10 7V3.5h3"/>',
  sink2: '<rect x="2.5" y="7" width="7" height="7" rx="1.2"/><rect x="10.5" y="7" width="7" height="7" rx="1.2"/><path d="M10 7V3.5h3"/>',
  door: '<path d="M4 17V3h9v14"/><circle cx="11" cy="10.5" r=".8"/><path d="M2.5 17h15"/>',
  opening: '<path d="M4 17V3h12v14M2.5 17h3M14.5 17h3"/>',
  window: '<rect x="3.5" y="3.5" width="13" height="13"/><path d="M10 3.5v13M3.5 10h13"/>',
  fridge: '<rect x="5" y="2" width="10" height="16" rx="1"/><path d="M5 8h10M7 4v2.5M7 10v4"/>',
  ucfridge: '<rect x="4" y="6" width="12" height="12" rx="1"/><rect x="6" y="8.5" width="8" height="7"/><path d="M2.5 6h15"/>',
  dw: '<rect x="4" y="6" width="12" height="12" rx="1"/><path d="M4 9h12M7 11h6M2.5 6h15"/>',
  range: '<rect x="4" y="5" width="12" height="13" rx="1"/><path d="M4 8h12"/><rect x="6" y="10" width="8" height="5"/>',
  washer: '<rect x="4" y="3" width="12" height="15" rx="1"/><path d="M4 6h12"/><circle cx="10" cy="11.5" r="3.6"/>',
  model: '<path d="M10 2.5l6.5 3.7v7.6L10 17.5l-6.5-3.7V6.2z"/><path d="M3.5 6.2L10 10l6.5-3.8M10 10v7.5"/>',
  hood: '<path d="M8 2.5h4v6l5 5v2H3v-2l5-5z"/><path d="M3 15.5h14"/>',
  mw: '<rect x="2.5" y="5" width="15" height="10" rx="1"/><rect x="4.5" y="7" width="8.5" height="6"/><path d="M15.2 7.5v5"/>',
  stair: '<path d="M2.5 17.5h4v-4h4v-4h4v-4h3"/><path d="M2.5 17.5V13"/>',
  dryer: '<rect x="4" y="3" width="12" height="15" rx="1"/><path d="M4 6h12"/><circle cx="10" cy="11.5" r="3.6"/><path d="M8.2 11.5h3.6"/>',
};
function fixtButton(d) {
  const on = ui.placing === 'fixt:' + d.id, ic = FIXT_ICON[d.kind === 'sink' && d.bowls > 1 ? 'sink2' : d.kind] || '';
  return `<button class="srcitem libbtn fixtbtn${on ? ' on' : ''}" data-act="fixt-pick" data-id="${d.id}" data-drag="fixt:${d.id}" title="${esc(d.name)}"><svg class="shpico fx-ico" viewBox="0 0 20 20" aria-hidden="true">${ic}</svg><span><span class="nm">${esc(d.name)}</span><span class="ab">${esc(d.name)}</span><span class="dm">${fmtLen(d.w)} × ${fmtLen(d.h)}${d.d ? ' × ' + fmtLen(d.d) : ''}</span></span></button>`;
}
// Entries for the Products tree, in their own group at the bottom, foldered like Mozaik's library.
const FIXT_GROUP = ['fixt', 'Appliances and Fixtures'];
// 0.62.0: they draw with the SketchUp models now, so they stay in the tree when a library is imported too (the
// imported library is its own entry on the library switch).
const fixtTreeItems = () => FIXT_LIB.map(d => ({ key: 'fixt:' + d.id, g: 'fixt', f: d.folder, name: d.name, html: fixtButton(d) }));
function fixtProps(f) {
  const id = f.id, R = 'fixt:' + id, d = fixtDef(f), pre = fixtPreset(f.lib) || {}, w = wall(f.wall), L = w ? wg(w).L : 0;
  // 0.64.107: stairs and their opening upstairs have their own boxes (stairs.js).
  if (isStair(f)) return `<div class="psec"><div class="pshead"><div class="cabtitle"><span class="chip shape">Stairs</span> <b>${esc(fixtName(f))}</b></div></div>
    <div class="row-actions"><button class="btn" data-act="fixt-flip" data-id="${id}">${icon('flip')}Other side of the wall</button>${f.kind === 'stair' ? `<button class="btn" data-act="fixt-dup" data-id="${id}">${icon('copy')}Duplicate</button>` : ''}<button class="btn danger" data-act="fixt-del" data-id="${id}">${icon('trash')}Delete</button></div>
    <div class="note">${w ? esc(wallName(w)) : ''}${f.kind === 'stair' ? ' · cabinets stay out of its space' : ' · an opening in this floor'}. Not on the cut list or the price.</div></div>
    ${stairProps(f)}<div class="psec box">${fld('Name', R, 'name', f.name || '', 'text', { ph: d.name, wide: true })}</div>`;
  const from = fixtHole(f) ? 'From the wall start' : 'Along the wall';
  return `<div class="psec"><div class="pshead"><div class="cabtitle"><span class="chip shape">${esc(String(pre.folder || d.name).split(' › ').pop())}</span> <b>${esc(fixtName(f))}</b></div></div>
    ${(f.kind === 'range' || f.kind === 'cooktop') && typeof hoodAddOver === 'function' ? `<div class="row-actions"><button class="btn primary" data-act="hood-add" data-id="${id}">${icon('plus')}Add a wood hood over it</button></div>` : ''}
    <div class="row-actions">${fixtSink(f) ? '' : `<button class="btn" data-act="fixt-flip" data-id="${id}">${icon('flip')}${doorHasLeaf(f) && !['pocket', 'bypass'].includes(doorType(f)) ? (doorType(f) === 'barn' ? 'Hang on the other side' : 'Swing to the other side') : fixtHole(f) ? 'Other side' : 'Flip'}</button>`}${PANEL_KINDS.includes(f.kind) ? `<button class="btn${f.panels ? ' on' : ''}" data-act="fixt-panels" data-id="${id}" aria-pressed="${!!f.panels}" title="Panel fronts in the room's door style, cut from the Finish">${icon('door')}Panel fronts${f.panels ? ' on' : ''}</button>` : ''}<button class="btn" data-act="fixt-dup" data-id="${id}">${icon('copy')}Duplicate</button><button class="btn danger" data-act="fixt-del" data-id="${id}">${icon('trash')}Delete</button></div>${f.model && modelItem(f.lib) ? `<div class="row-actions"><button class="btn sm" data-act="fixt-unlib" data-id="${id}" title="Takes this model out of the Imported models list. Ones already in jobs stay.">${icon('trash')}Remove from Imported models</button></div>` : ''}
    <div class="sizeline">${fixtHole(f) && !f.bare ? 'With casing: ' : ''}${fmtLen(f.w, 1)} wide × ${fmtLen(f.h, 1)} high${f.d ? ` × ${fmtLen(f.d, 1)} deep` : ''}</div>
    <div class="note">${w ? esc(wallName(w)) : ''}${fixtSink(f) ? ' · sits in the countertop' : fixtUnder(f) ? ' · the countertop runs over it' : fixtHole(f) ? ' · cabinets stay out of it where they would overlap' : fixtLoose(f) ? ' · just to look at, cabinets can go over it' : fixtHung(f) ? ' · on the wall, wall cabinets stay out of its space' : ' · cabinets stay out of its space'}. Not on the cut list.</div></div>
  <div class="psec box">${secHead('ruler', 'Size and position', 'teal')}
    <div class="grid2">${fld('Width', R, 'w', f.w, 'len')}${fixtSink(f) ? fld('Front to back', R, 'd', f.d, 'len') : fld('Height', R, 'h', f.h, 'len')}${fixtSink(f) && !f.cooktop ? fld('Height', R, 'h', f.h, 'len') + fld('Elevation', R, 'selev', sinkElev(f), 'len') : ''}${fixtFloor(f) ? fld('Depth', R, 'd', f.d, 'len') : ''}${fixtLoose(f) || fixtHung(f) ? fld(fixtHung(f) ? 'Bottom off the floor' : 'Off the floor', R, 'elev', f.elev || 0, 'len') : ''}${fixtHole(f) ? fld(f.kind === 'window' ? 'Bottom of casing' : 'Off the floor', R, 'elev', f.elev, 'len') : ''}${fld(from, R, 'off', f.off, 'len')}${w ? `<label class="f"><span>To the wall end</span><input type="text" class="num" disabled value="${esc(fmtLen(r3(L - f.off - f.w)))}"></label>` : ''}</div>
    ${doorType(f) ? `<div class="grid2">${fld('Door type', R, 'dtype', doorType(f), 'select', { options: ROOM_DOOR_TYPES.map(({ v, l }) => ({ v, l })) })}${(o => o ? fld(o.label, R, 'swing', doorSideVal(f), 'select', { options: o.options }) : '')(doorSideOpts(f))}${doorIsArch(f) ? fld('Arch rise', R, 'rise', r3(archRise(f)), 'len') : ''}${roomDoorStyleOpts(f).length ? fld('Door style', R, 'dstyle', roomDoorStyle(f), 'select', { options: roomDoorStyleOpts(f) }) : ''}</div>` : ''}
    ${(f.kind === 'door' || f.kind === 'opening') && S.rooms.length > 1 ? fld('Leads to', R, 'leadsTo', roomById(f.leadsTo) ? f.leadsTo : '', 'select', { options: [{ v: '', l: 'Nowhere' }, ...S.rooms.filter(r => r.id !== S.roomId).map(r => ({ v: r.id, l: r.name }))], wide: true }) : ''}
    ${(f.kind === 'door' || f.kind === 'opening') && roomById(f.leadsTo) && typeof doorMeetOpts === 'function' ? `<div title="Which doorway of ${esc(roomById(f.leadsTo).name)} this one is: the two rooms are put together there. Pick a new one to add a doorway like this one in the middle of that wall (slide it to the right spot in that room).">${fld('Meets', R, 'leadsDoor', f.leadsDoor && (roomById(f.leadsTo).fixtures || []).some(g => g.id === f.leadsDoor) ? f.leadsDoor : '', 'select', { options: doorMeetOpts(f), wide: true })}</div>` : ''}
    ${(f.kind === 'door' || f.kind === 'opening') && roomById(f.leadsTo) && f.leadsDoor ? `<div title="Joined: the rooms stand side by side here as one house (shared wall, Walk goes straight through). See through: the doorways line up and you see into the next room through the opening, but the rooms stay apart (their own walls and floors, nothing else of the other room shows; Walk steps you through). Apart: rooms that aren't really next to each other (Walk jumps).">${fld('The rooms', R, 'join', f.join === 'see' ? 'see' : f.join === false ? 'off' : 'join', 'select', { options: [{ v: 'join', l: 'Joined: one house' }, { v: 'see', l: 'See through the doorway only' }, { v: 'off', l: 'Apart (Walk jumps)' }], wide: true })}</div>` : ''}
    ${fixtSink(f) ? fld('Bowls', R, 'bowls', f.bowls || 1, 'selnum', { options: [{ v: 1, l: 'Single bowl' }, { v: 2, l: 'Double bowl' }, { v: 3, l: 'Triple bowl' }] }) : ''}
    ${fixtSink(f) && !f.cooktop ? fld('Faucet', R, 'faucet', fixtFaucet(f), 'select', { options: FAUCETS.map(([v, l]) => ({ v, l })), wide: true }) : ''}
    ${fixtSink(f) ? `<div class="row-actions"><button class="btn sm" data-act="fixt-center" data-id="${id}">${icon('ends')}Center on the cabinet under it</button></div>` : ''}
    ${fld('Name', R, 'name', f.name || '', 'text', { ph: d.name, wide: true })}</div>${fixtSink(f) ? sinkCutBox(f) : ''}`;
}
// The sink's cutout in the countertop: how it mounts and the hole's size, corners and place. The numbers shown are what
// gets cut (plan, 3D and the CNC); typing one keeps it, Back to the sink's sizes clears them.
function sinkCutBox(f) {
  const R = 'fixt:' + f.id, k = sinkCut(f), own = ['mount', 'cutW', 'cutD', 'cutR', 'cutFront', 'cutShape'].some(x => has(f, x));
  return `<div class="psec box">${secHead('plan', 'Countertop cutout', 'violet')}
    ${fld('Mount', R, 'mount', k.mount, 'select', { options: SINK_MOUNTS.map(([v, l]) => ({ v, l })), wide: true })}
    <div class="grid2">${fld('Cutout width', R, 'cutW', k.w, 'len')}${fld(k.open ? 'Back from the front edge' : 'Cutout front to back', R, 'cutD', k.d, 'len')}
    ${k.open ? '' : fld('Shape', R, 'cutShape', k.oval ? 'oval' : 'round', 'select', { options: [{ v: 'round', l: 'Rounded corners' }, { v: 'oval', l: 'Oval' }] })}${k.oval ? '' : fld('Corner radius', R, 'cutR', k.r, 'len')}
    ${k.open ? '' : fld('From the front edge', R, 'cutFront', k.front, 'len')}</div>
    <div class="note">${k.mount === 'under' ? 'Rim glued under the top; the cutout follows the bowl.' : k.mount === 'drop' ? 'Rim sits on the top; the cutout is inside the rim.' : 'The apron shows at the front; the top is notched for it.'} Always check the sink's own template.</div>
    ${own ? `<div class="row-actions"><button class="btn sm" data-act="fixt-cutreset" data-id="${f.id}">${icon('undo')}Back to the sink's sizes</button></div>` : ''}</div>`;
}
function fixtAct(a, id) {
  const f = fixtById(id);
  switch (a) {
    case 'fixt-pick': ui.libOpen = false; placeMode(ui.placing === 'fixt:' + id ? null : 'fixt:' + id); return true;
    case 'fixt-unlib': if (f && f.lib) removeModels([f.lib]); return true;
    case 'fixt-del': ui.sel = null; mutate(() => { if (isStair(f)) stairDel(f); S.fixtures = fixtList().filter(x => x.id !== id); }); return true;
    case 'fixt-flip': if (f) mutate(() => { f.side = -f.side; }); return true;
    case 'fixt-panels': if (f) mutate(() => { f.panels = !f.panels; if (f.panels) f.pr = true; }); return true;
    case 'fixt-dup': {
      if (!f) return true;
      const n = { ...clone(f), id: uid('fx') }, off = fixtFree(n, f.wall, f.side, f.off + f.w, 0);
      if (isStair(n)) { delete n.leadsTo; delete n.leadsDoor; }
      if (off === null || (fixtFloor(f) && Math.abs(off - f.off) < 0.01)) { flash('There is no room for another one on this wall.'); return true; }
      n.off = r3(off); mutate(() => { S.fixtures.push(n); }); ui.sel = { type: 'fixt', id: n.id }; renderRoom(); return true;
    }
    case 'fixt-cutreset': if (f) mutate(() => { ['mount', 'cutW', 'cutD', 'cutR', 'cutFront', 'cutShape'].forEach(x => { delete f[x]; }); const p = fixtPreset(f.lib); if (p) f.apron = p.apron; else delete f.apron; if (f.apron === undefined) delete f.apron; }); return true;
    case 'fixt-center': {
      if (!f) return true;
      const c = S.cabinets.filter(k => k.wall === f.wall && k.side === f.side && k.cat !== 'Wall').find(k => f.off + f.w / 2 >= k.off && f.off + f.w / 2 <= k.off + k.w);
      if (!c) { flash('There is no base cabinet under the sink.'); return true; }
      mutate(() => { f.off = r3(c.off + (c.w - f.w) / 2); }); return true;
    }
  }
  return false;
}
// Countertop runs bridge over dishwashers and under-counter fridges.
const fixtUnderList = () => fixtList().filter(fixtUnder).map(f => ({ id: f.id, wall: f.wall, side: f.side, off: f.off, w: f.w, d: f.d, bridge: true }));
// A countertop run stops flush against a fridge, range or washer.
const fixtBlocksEnd = (r, at, dir) => fixtList().some(f => fixtFloor(f) && !fixtUnder(f) && !fixtLoose(f) && f.wall === r.wall && f.side === r.side && f.elev < r.top - 0.01 && f.elev + f.h > r.bottom + 0.01 && Math.abs((dir < 0 ? f.off + f.w : f.off) - at) < 0.5);
