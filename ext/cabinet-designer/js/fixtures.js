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
  // 0.64.462: sinks that are not in a countertop: a pedestal or utility sink stands on the floor and keeps cabinets out of
  // its space; a wall-mount sink hangs on the wall at its own height. Both take a faucet like a countertop sink.
  { k: 'basin', name: 'Free-standing sink', ab: 'SINK', basin: true },
  { k: 'wsink', name: 'Wall-mount sink', ab: 'SINK', wallHung: true, basin: true },
  // 0.62.6 (Ayden 2026-11-24: "the tall cabinet in the butler pantry is a double oven"): a wall oven sits in a tall
  // cabinet's opening, so like a loose model it keeps nothing out of its space.
  { k: 'oven', name: 'Wall oven', ab: 'OVEN', loose: true },
  // 0.64.228: a drawer microwave built into a base cabinet's top opening (fills the opening, flush with the box front).
  { k: 'mwdrawer', name: 'Drawer microwave', ab: 'MW', loose: true },
  // An imported model that is only there to look at (decor, lights, art): it keeps nothing out of its space.
  { k: 'model', name: '3D model', loose: true },
  // 0.64.107: stairs up to another room (stairs.js), and the opening in that room's floor they come up through.
  { k: 'stair', name: 'Stairs', ab: 'UP' },
  { k: 'stairhole', name: 'Stair opening', loose: true },
  // 0.64.210 (Ayden 2026-12-04, Covered Bridge scullery: "can you add window curtains?", "and the cupboard curtain?"):
  // a fabric curtain hung in front of a window or a cabinet opening. Drawn only: not cut, not priced, keeps nothing out.
  { k: 'curtain', name: 'Curtain or blind', loose: true },
  // 0.64.315 (Ayden 2026-12-09, Covered Bridge island "brass footrail"): a bought foot rail or bar rail on brackets
  // (footrail.js). Keeps nothing out; priced as hardware.
  { k: 'rail', name: 'Foot rail', loose: true },
  // 0.64.381: a bought corbel, mantel, leg or applique from the shop's suppliers (decor.js), drawn with its 3D model in the
  // finish of the cabinet it is on. Keeps nothing out; priced as a bought part.
  { k: 'decor', name: 'Decorative part', loose: true },
  // 0.64.463 (Ayden 2026-12-16, Covered Bridge: "i need models for all of these"): a wall sconce, picture light or vanity
  // light on the wall, drawn with its model and lit in Realistic, Walk, walk files and Photo (lights.js wallLights3d).
  // elev = its bottom off the floor. Keeps nothing out; not cut, not priced.
  { k: 'walllight', name: 'Wall light', loose: true },
  // 0.64.470 (Ayden 2026-12-16, Covered Bridge master bath: "can we add mirrors like they have in the bathroom?"): a
  // mirror or mirrored medicine cabinet on the wall (mirrors.js): recessed into the wall or hung on it, any size, square,
  // rounded, arched, round or oval, with or without a frame. elev = its bottom off the floor; d = how far it stands out
  // of the wall. Shows a real reflection of the room in Realistic, Walk and walk files. Keeps nothing out; not priced.
  { k: 'mirror', name: 'Mirror', loose: true },
  // 0.64.478 (Ayden 2026-12-16: "lets add it as an toggleable option ... add it to the room tab at the bottom"): a table,
  // chair, stool, sofa, bed, rug, lamp, plant or other staging piece, only there to make the room feel lived in
  // (furniture.js). Keeps nothing out, not cut, never priced, not on elevations or the appliance lists. Room tab ›
  // Furniture turns them all off in a room (fixtList leaves them out), e.g. before the client sees the job.
  { k: 'furniture', name: 'Furniture', loose: true },
  // 0.64.505 (Ayden 2026-12-16, Covered Bridge master bath ID-1.5: freestanding oval tub, Rohl floor tub filler, shower
  // heads and hand showers): a tub, toilet or bidet stands on the floor and keeps cabinets out of its space; shower and tub
  // trim (a floor tub filler, a shower head on its arm, a hand shower on a slide bar, a valve) is drawn only, at its own
  // height (elev), in a Metal finish. Owner's plumbing: not cut, not priced.
  { k: 'tub', name: 'Tub or toilet', ab: 'TUB' },
  { k: 'trim', name: 'Shower or tub trim', loose: true },
];
// Presets: names, folders and sizes from Mozaik's Appliances and Graphics library (inches). Doors, openings and
// windows are their outside size with the casing (2 1/2" each side, like Mozaik's); windows start with their top at 84".
const FX = (id, kind, folder, name, w, h, d, x = {}) => ({ id, kind, folder, name, w, h, d, elev: kind === 'window' ? 84 - h : 0, ...x });
const FIXT_LIB = [
  // Sinks: every sink in Mozaik's Plumbing & Fixtures (0.64.462, Ayden 2026-12-16: "go through all our mozaik sink models
  // and find our bathroom sinks, i also want more sink models as well"), kitchen, bathroom and utility, at Mozaik's sizes.
  FX('sk-um1', 'sink', 'Kitchen sinks', 'Undermount Single', 24, 8, 18),
  FX('sk-um2', 'sink', 'Kitchen sinks', 'Undermount Double', 34, 8, 18, { bowls: 2 }),
  FX('sk-um3070', 'sink', 'Kitchen sinks', 'Undermount Double 70-30', 33, 8, 18, { bowls: 2 }),
  FX('sk-um3', 'sink', 'Kitchen sinks', 'Undermount Triple', 42, 8, 18, { bowls: 3 }),
  FX('sk-zr1', 'sink', 'Kitchen sinks', 'Zero Radius Single', 24, 8, 18),
  FX('sk-zr2', 'sink', 'Kitchen sinks', 'Zero Radius Double', 34, 8, 18, { bowls: 2 }),
  FX('sk-di1', 'sink', 'Kitchen sinks', 'Drop In Single', 24, 8, 20),
  FX('sk-di2', 'sink', 'Kitchen sinks', 'Drop In Double', 34, 8, 20, { bowls: 2 }),
  FX('sk-di3070', 'sink', 'Kitchen sinks', 'Drop In Double 70-30', 34, 8, 20, { bowls: 2, moz: ['Double 70-30'] }),
  FX('sk-di3', 'sink', 'Kitchen sinks', 'Drop In Triple', 42, 8, 20, { bowls: 3, moz: ['Triple'] }),
  FX('sk-farm', 'sink', 'Kitchen sinks', 'Farm House Traditional', 36, 10, 22, { apron: true }),
  FX('sk-farmmod', 'sink', 'Kitchen sinks', 'Farm House Modern', 36, 10.125, 20, { apron: true }),
  FX('sk-apron', 'sink', 'Kitchen sinks', 'Stainless Apron Sink', 33, 9, 22.25, { apron: true }),
  FX('sk-apron2', 'sink', 'Kitchen sinks', 'Stainless Apron Double', 33, 9, 22.25, { apron: true, bowls: 2 }),
  FX('sk-comp18', 'sink', 'Kitchen sinks', 'Composite Apron Sink 18', 18, 10, 18, { apron: true, moz: ['Composite Sink Small'] }),
  FX('sk-comp24', 'sink', 'Kitchen sinks', 'Composite Apron Sink 24', 24, 10, 18, { apron: true, moz: ['Composite Sink Medium'] }),
  FX('sk-comp33', 'sink', 'Kitchen sinks', 'Composite Apron Sink 33', 33, 10, 18, { apron: true, moz: ['Composite Sink Large'] }),
  FX('sk-comp2', 'sink', 'Kitchen sinks', 'Composite Apron Double 33', 33, 10, 18, { apron: true, bowls: 2, moz: ['Composite Sink Double'] }),
  FX('sk-bar', 'sink', 'Kitchen sinks', 'Bar Undermount', 16, 8, 16),
  FX('sk-barrd', 'sink', 'Kitchen sinks', 'Bar Round Undermount', 16, 8, 16, { faucet: 'Faucet_Kitchen 5' }),
  FX('sk-zrbar', 'sink', 'Kitchen sinks', 'Zero Radius Bar', 16, 8, 16, { faucet: 'Faucet_Kitchen 5' }),
  FX('sk-dibar', 'sink', 'Kitchen sinks', 'Bar Drop In', 17, 8, 19, { faucet: 'Faucet_Kitchen 5', moz: ['Bar'] }),
  // Bathroom sinks: drop-in and undermount sit in the vanity top like a kitchen sink; a vessel stands on the top with
  // only its drain hole cut (mount 'vessel'); pedestal and wall-mount sinks stand alone (kinds basin and wsink).
  FX('sk-bath', 'sink', 'Bathroom sinks', 'Bath Drop In Oval', 22, 5, 15, { moz: ['Drop In Oval', 'Drop In Oval w Faucet', 'Bath Sink'] }),
  FX('sk-bsq', 'sink', 'Bathroom sinks', 'Bath Drop In Square', 22, 5, 15, { faucet: 'Faucet_Vanity 1', moz: ['Drop In Square'] }),
  FX('sk-bsq2', 'sink', 'Bathroom sinks', 'Bath Square', 21, 8, 14.5, { mount: 'drop', faucet: 'Faucet_Vanity 1' }),
  FX('sk-vum', 'sink', 'Bathroom sinks', 'Bath Undermount Oval', 20.25, 4.75, 14, { moz: ['Undermount Oval'] }),
  FX('sk-vumsq', 'sink', 'Bathroom sinks', 'Bath Undermount Square', 18.5, 5, 12.25, { faucet: 'Faucet_Vanity 1', moz: ['Undermount Square'] }),
  FX('sk-ves1', 'sink', 'Bathroom sinks', 'Vessel 1', 22, 3.5, 15, { mount: 'vessel', rimShape: 'rect', faucet: 'Faucet_Vessel 1' }),
  FX('sk-ves2', 'sink', 'Bathroom sinks', 'Vessel 2', 27, 3.5, 18, { mount: 'vessel', rimShape: 'rect', faucet: 'Faucet_Vessel 1' }),
  FX('sk-ves3', 'sink', 'Bathroom sinks', 'Vessel 3', 18, 5, 12, { mount: 'vessel', rimShape: 'oval', faucet: 'Faucet_Vessel 1' }),
  FX('sk-ves4', 'sink', 'Bathroom sinks', 'Vessel 4', 15, 5, 15, { mount: 'vessel', rimShape: 'oval', faucet: 'Faucet_Vessel 1' }),
  FX('sk-ves5', 'sink', 'Bathroom sinks', 'Vessel 5', 18, 5, 15, { mount: 'vessel', rimShape: 'rect', faucet: 'Faucet_Vessel 1' }),
  FX('sk-ves6', 'sink', 'Bathroom sinks', 'Vessel 6', 15, 6, 15, { mount: 'vessel', rimShape: 'oval', faucet: 'Faucet_Vessel 1' }),
  FX('sk-ves7', 'sink', 'Bathroom sinks', 'Vessel 7', 21, 8, 15, { mount: 'vessel', rimShape: 'oval', faucet: 'Faucet_Vessel 1' }),
  FX('sk-ves8', 'sink', 'Bathroom sinks', 'Vessel 8', 18, 7, 17, { mount: 'vessel', rimShape: 'oval', faucet: 'Faucet_Vessel 1' }),
  FX('sk-ves9', 'sink', 'Bathroom sinks', 'Vessel 9', 48, 3.5, 18, { mount: 'vessel', rimShape: 'rect', faucet: 'Faucet_Vessel 1' }),
  FX('sk-ves10', 'sink', 'Bathroom sinks', 'Vessel 10', 19.875, 5.5, 15.5625, { mount: 'vessel', rimShape: 'rect', faucet: 'Faucet_Vessel 1' }),
  FX('sk-ves11', 'sink', 'Bathroom sinks', 'Vessel 11', 26, 5.5, 15.5, { mount: 'vessel', rimShape: 'rect', faucet: 'Faucet_Vessel 1' }),
  FX('sk-ves12', 'sink', 'Bathroom sinks', 'Vessel 12', 23, 6.5, 15, { mount: 'vessel', rimShape: 'rect', faucet: 'Faucet_Vessel 1' }),
  FX('sk-ves13', 'sink', 'Bathroom sinks', 'Vessel 13', 27, 4.5, 18, { mount: 'vessel', rimShape: 'rect', faucet: 'Faucet_Vessel 1' }),
  FX('sk-ves14', 'sink', 'Bathroom sinks', 'Vessel 14', 18, 11.875, 18, { mount: 'vessel', rimShape: 'oval', faucet: 'none', recess: true }),
  FX('sk-ves15', 'sink', 'Bathroom sinks', 'Vessel 15', 23, 6.5, 15, { mount: 'vessel', rimShape: 'oval', faucet: 'Faucet_Vessel 1' }),
  FX('sk-ves16', 'sink', 'Bathroom sinks', 'Vessel 16', 48, 3.5, 15, { mount: 'vessel', rimShape: 'oval', faucet: 'Faucet_Vessel 1' }),
  FX('sk-ves17', 'sink', 'Bathroom sinks', 'Vessel 17', 24, 6.375, 17, { mount: 'vessel', rimShape: 'rect', faucet: 'Faucet_Vessel 1' }),
  FX('sk-ped', 'basin', 'Bathroom sinks', 'Pedestal Sink', 22, 34, 18, { faucet: 'Faucet_Vanity 1' }),
  FX('sk-wall', 'wsink', 'Bathroom sinks', 'Wall Mount Sink', 22, 10, 18, { elev: 24, faucet: 'Faucet_Vanity 1' }),
  // Utility sinks stand on the floor on their own legs, faucet in the model.
  FX('sk-util', 'basin', 'Utility sinks', 'Utility Sink', 24, 39, 24, { faucet: 'none' }),
  FX('sk-scul', 'basin', 'Utility sinks', 'Scullery Sink', 26.125, 43, 26.875, { faucet: 'none' }),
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
  FX('hd-chim30', 'hood', 'Range hoods', 'Chimney Hood 30', 30, 30, 20, { elev: HOOD_BOTTOM }),
  FX('hd-chim36', 'hood', 'Range hoods', 'Chimney Hood 36', 36, 30, 20, { elev: HOOD_BOTTOM }),
  FX('hd-glass36', 'hood', 'Range hoods', 'Glass Hood 36', 36, 30, 23.5, { elev: HOOD_BOTTOM }),
  FX('hd-cont36', 'hood', 'Range hoods', 'Contemporary Hood 36', 36, 30, 20, { elev: HOOD_BOTTOM }),
  FX('hd-taper48', 'hood', 'Range hoods', 'Metal Hood Tapered 48', 48, 33, 22.5, { elev: HOOD_BOTTOM }),
  FX('hd-pro48', 'hood', 'Range hoods', 'Pro Hood 48', 48, 30, 27, { elev: HOOD_BOTTOM }),
  FX('hd-under30', 'hood', 'Range hoods', 'Under Cabinet Hood 30', 30, 8, 18, { elev: HOOD_BOTTOM }),
  FX('hd-under36', 'hood', 'Range hoods', 'Under Cabinet Hood 36', 36, 8, 18, { elev: HOOD_BOTTOM }),
  FX('ov-s30', 'oven', 'Wall ovens', 'Wall Oven Single 30', 28.5, 28.75, 23.5, { ovens: 1, elev: 30 }),
  FX('ov-d30', 'oven', 'Wall ovens', 'Wall Oven Double 30', 28.5, 51.25, 23.5, { ovens: 2, elev: 18 }),
  FX('ov-s27', 'oven', 'Wall ovens', 'Wall Oven Single 27', 25.5, 28.75, 23.5, { ovens: 1, elev: 30 }),
  FX('ov-d27', 'oven', 'Wall ovens', 'Wall Oven Double 27', 25.5, 51.25, 23.5, { ovens: 2, elev: 18 }),
  FX('mw-otr', 'mw', 'Microwaves', 'Over the Range Microwave', 30, 16.25, 18, { elev: 54 }),
  FX('mw-ctr', 'model', 'Microwaves', 'Countertop Microwave', 21.25, 11.5, 17, { elev: 36 }),
  FX('mw-drw30', 'mwdrawer', 'Microwaves', 'Drawer Microwave 30', 30, 15.75, 24, { elev: 18 }),
  FX('mw-drw24', 'mwdrawer', 'Microwaves', 'Drawer Microwave 24', 24, 15.75, 24, { elev: 18 }),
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
  // 0.64.210: curtains (drawn only). A window pair hangs open at the sides from a rod over the window; a cupboard
  // curtain covers a cabinet opening in place of doors (set Out from the wall to the cabinet's front).
  // 0.64.249: each says what it is (move: how it opens) and whether it is drawn open; blinds added.
  FX('cu-pair', 'curtain', 'Curtains and blinds', 'Window curtains, pair', 60, 66, 1.5, { elev: 24, out: 4, split: 'pair', move: 'sides', drawn: 'open', pattern: 'plain', color: '#e9e2d3', color2: '#8a9a7b' }),
  FX('cu-one', 'curtain', 'Curtains and blinds', 'Curtain panel (one)', 36, 60, 1.5, { elev: 24, out: 4, split: 'one', move: 'left', drawn: 'shut', pattern: 'plain', color: '#e9e2d3', color2: '#8a9a7b' }),
  FX('cu-cupboard', 'curtain', 'Curtains and blinds', 'Cupboard curtain (in place of doors)', 24, 28, 1, { elev: 4.5, out: 24.875, split: 'one', move: 'sides', drawn: 'shut', pattern: 'stripe', color: '#f1ece0', color2: '#5d6f86', rod: false }),
  FX('bl-roller', 'curtain', 'Curtains and blinds', 'Roller blind', 36, 60, 0.5, { elev: 24, out: 1.5, split: 'one', move: 'roll', drawn: 'shut', pattern: 'plain', color: '#e8e3d8', color2: '#b9b2a4', rod: false }),
  FX('bl-roman', 'curtain', 'Curtains and blinds', 'Roman shade', 36, 60, 1, { elev: 24, out: 1.5, split: 'one', move: 'roman', drawn: 'shut', pattern: 'plain', color: '#e9e2d3', color2: '#8a9a7b', rod: false }),
  FX('bl-slats', 'curtain', 'Curtains and blinds', 'Slat blinds, 2"', 36, 60, 2.25, { elev: 24, out: 1.5, split: 'one', move: 'slats', drawn: 'shut', pattern: 'plain', color: '#f3f0e8', color2: '#b9b2a4', rod: false }),
  // 0.64.315: foot rails and bar rails (footrail.js): w = length, h = d = tube size, elev = bottom of the tube.
  FX('rl-foot2-brass', 'rail', 'Foot and bar rails', 'Foot rail 2", antique brass', 96, 2, 2, { elev: 7, out: 4, color: '#9a7b4f' }),
  FX('rl-foot2-black', 'rail', 'Foot and bar rails', 'Foot rail 2", matte black', 96, 2, 2, { elev: 7, out: 4, color: '#2b2b2b' }),
  FX('rl-foot2-steel', 'rail', 'Foot and bar rails', 'Foot rail 2", stainless', 96, 2, 2, { elev: 7, out: 4, color: '#b9bdc2' }),
  FX('rl-bar2-brass', 'rail', 'Foot and bar rails', 'Bar rail 2", antique brass (on the counter edge)', 96, 2, 2, { elev: 38, out: 4, color: '#9a7b4f' }),
  // 0.64.463: wall lights (models from Ayden's own library, STD_WALL_LIGHT_MODELS). Sizes are each model's own; elev = bottom.
  FX('wl-arm', 'walllight', 'Wall lights', 'Arm sconce with shade', 6.25, 17.92, 6.72, { elev: 57 }),
  FX('wl-bell', 'walllight', 'Wall lights', 'Glass bell sconce', 6.25, 11, 7.2, { elev: 60 }),
  FX('wl-tall', 'walllight', 'Wall lights', 'Tall reflector sconce', 4, 20, 3.5, { elev: 55 }),
  FX('wl-antique', 'walllight', 'Wall lights', 'Antique sconce', 4.93, 7.9, 7.25, { elev: 62 }),
  FX('wl-coastal1', 'walllight', 'Wall lights', 'Coastal sconce', 6.5, 10, 6.76, { elev: 60 }),
  FX('wl-coastal2', 'walllight', 'Wall lights', 'Coastal sconce, 2 lights', 13.25, 10, 6.76, { elev: 60 }),
  FX('wl-halfround', 'walllight', 'Wall lights', 'Half round sconce', 15.12, 7.52, 4.63, { elev: 66 }),
  FX('wl-swing', 'walllight', 'Wall lights', 'Swing arm sconce', 8, 13.44, 22.41, { elev: 54 }),
  FX('wl-rustic1', 'walllight', 'Wall lights', 'Rustic lamp sconce', 8, 9.13, 4.34, { elev: 62 }),
  FX('wl-rustic2', 'walllight', 'Wall lights', 'Rustic lamp sconce, 2 lights', 16, 9.13, 4.34, { elev: 62 }),
  FX('wl-shade1', 'walllight', 'Wall lights', 'Shade sconce', 5.35, 9.84, 7.36, { elev: 62 }),
  FX('wl-shade2', 'walllight', 'Wall lights', 'Shade sconce, 2 lights', 16, 9.84, 7.36, { elev: 62 }),
  FX('wl-cone', 'walllight', 'Wall lights', 'Cone sconce', 7, 12, 7, { elev: 60 }),
  FX('wl-lantern', 'walllight', 'Wall lights', 'Wall lantern', 6, 9.5, 6.75, { elev: 62 }),
  FX('wl-picture', 'walllight', 'Wall lights', 'Picture light', 8, 3.5, 8.25, { elev: 72 }),
  FX('wl-vanity4', 'walllight', 'Wall lights', 'Vanity bar, 4 lights', 30, 5, 5.5, { elev: 78 }),
  FX('wl-vanity4v', 'walllight', 'Wall lights', 'Vanity bar, 4 lights upright', 5, 30, 5.5, { elev: 50 }),
  // 0.64.470: mirrors and medicine cabinets (mirrors.js). mirShape rect/rounded/arch/round/oval, mirR corner radius,
  // mirFrame frame width (0 = frameless), color = frame finish, mirMount recess (in the wall, only the door stands out) or
  // wall (hung on it), mirMed = a medicine cabinet (the mirror is its door; hung on the wall its box shows behind it).
  // The Oliver is Covered Bridge's (ID-3.4 VANITY AREA: Rejuvenation Oliver Dual Mount Frameless Medicine Cabinet,
  // 20 x 30, stainless frame, iron cabinet; ID-1.5 shows it recessed with rounded corners).
  FX('mr-oliver', 'mirror', 'Mirrors', 'Medicine cabinet, recessed, rounded corners (Oliver)', 20, 30, 0.875, { elev: 47, mirShape: 'rounded', mirR: 3, mirFrame: 0.375, color: '#b9bdc2', mirMount: 'recess', mirMed: true }),
  FX('mr-med-recess', 'mirror', 'Mirrors', 'Medicine cabinet, recessed', 20, 26, 0.875, { elev: 48, mirShape: 'rect', mirFrame: 0.375, color: '#b9bdc2', mirMount: 'recess', mirMed: true }),
  FX('mr-med-wall', 'mirror', 'Mirrors', 'Medicine cabinet, on the wall', 24, 30, 5.25, { elev: 46, mirShape: 'rect', mirFrame: 0.375, color: '#b9bdc2', mirMount: 'wall', mirMed: true }),
  FX('mr-rect', 'mirror', 'Mirrors', 'Wall mirror', 24, 36, 1, { elev: 42, mirShape: 'rect', mirFrame: 0 }),
  FX('mr-rounded', 'mirror', 'Mirrors', 'Wall mirror, rounded corners, framed', 24, 36, 1, { elev: 42, mirShape: 'rounded', mirR: 4, mirFrame: 1, color: '#8f7148' }),
  FX('mr-arch', 'mirror', 'Mirrors', 'Arched mirror, framed', 24, 36, 1, { elev: 42, mirShape: 'arch', mirFrame: 1, color: '#3b3734' }),
  FX('mr-round', 'mirror', 'Mirrors', 'Round mirror, framed', 30, 30, 1, { elev: 44, mirShape: 'round', mirFrame: 1, color: '#b08d57' }),
  FX('mr-oval', 'mirror', 'Mirrors', 'Oval mirror, framed', 22, 32, 1, { elev: 44, mirShape: 'oval', mirFrame: 1, color: '#5a4632' }),
  FX('mr-full', 'mirror', 'Mirrors', 'Full length mirror', 22, 64, 1, { elev: 8, mirShape: 'rect', mirFrame: 1, color: '#1f1f1f' }),
  // 0.64.505: tubs and toilets (his Mozaik Plumbing & Fixtures) and shower/tub trim (tools/plumbing-models.py).
  FX('sk-apron-fc', 'sink', 'Kitchen sinks', 'Apron front, white fireclay', 30, 10, 20, { apron: true, mount: 'apron', sinkFin: 'fireclay', faucet: 'Faucet_Bridge 1' }),
  FX('tb-oval', 'tub', 'Tubs and toilets', 'Freestanding tub, oval', 67, 23, 31.5),
  FX('tb-free', 'tub', 'Tubs and toilets', 'Freestanding tub', 66, 23, 29.3),
  FX('tb-free1', 'tub', 'Tubs and toilets', 'Freestanding tub, slipper', 66.5, 30.7, 31.3),
  FX('tb-claw', 'tub', 'Tubs and toilets', 'Claw foot tub', 66, 30, 30),
  FX('tb-alcove', 'tub', 'Tubs and toilets', 'Alcove tub', 60, 20, 30),
  FX('tb-deck', 'tub', 'Tubs and toilets', 'Drop-in tub with deck', 72, 25.5, 42),
  FX('tl-1', 'tub', 'Tubs and toilets', 'Toilet, elongated', 14, 32.4, 28.1),
  FX('tl-2', 'tub', 'Tubs and toilets', 'Toilet, round', 17.9, 30.3, 27.2),
  FX('tl-3', 'tub', 'Tubs and toilets', 'Toilet, one piece', 20.3, 30.3, 29.9),
  FX('tl-5', 'tub', 'Tubs and toilets', 'Toilet, skirted', 16.5, 31.2, 29.2),
  FX('tl-bidet', 'tub', 'Tubs and toilets', 'Bidet', 14.1, 20.5, 21.6),
  FX('tr-filler', 'trim', 'Shower and tub trim', 'Floor mounted tub filler with hand shower', 7, 42.5, 15.5, { color: '#a7a49c' }),
  FX('tr-head', 'trim', 'Shower and tub trim', 'Shower head on a wall arm', 8, 4.5, 18.5, { elev: 80, color: '#a7a49c' }),
  FX('tr-hand', 'trim', 'Shower and tub trim', 'Hand shower on a slide bar', 3, 31, 4.5, { elev: 40, color: '#a7a49c' }),
  FX('tr-valve', 'trim', 'Shower and tub trim', 'Shower valve trim', 7.5, 7.2, 3, { elev: 44, color: '#a7a49c' }),
  FX('st-straight', 'stair', 'Stairs', 'Straight stairs', 130, 108, 36, { shape: 'straight' }),
  FX('st-l', 'stair', 'Stairs', 'L-shaped stairs', 96, 108, 96, { shape: 'L' }),
  FX('st-u', 'stair', 'Stairs', 'U-shaped stairs', 96, 108, 76, { shape: 'U' }),
];
// 0.64.463: metal finishes for wall lights (the Covered Bridge schedule's), '' = the model's own.
const LIGHT_METALS = [{ v: '', l: "The model's own" }, { v: '#b08d57', l: 'Aged brass' }, { v: '#8f7148', l: 'Antique brass' }, { v: '#c9a45c', l: 'Polished brass' },
  { v: '#5a4632', l: 'Bronze' }, { v: '#3b3734', l: 'Aged iron' }, { v: '#1f1f1f', l: 'Matte black' }, { v: '#b9bcbf', l: 'Polished nickel' },
  // 0.64.505 (Covered Bridge bath: Perrin & Rowe / Rohl in satin nickel, H4 champagne bronze): faucets and plumbing trim too.
  { v: '#a7a49c', l: 'Satin nickel' }, { v: '#b59b74', l: 'Champagne bronze' }, { v: '#c7cacd', l: 'Chrome' }];
const FIXT_FOLDERS = ['Kitchen sinks', 'Bathroom sinks', 'Utility sinks', 'Cooktops', 'Dishwashers', 'Refrigerators', 'Under-counter fridges', 'Ranges', 'Range hoods', 'Microwaves', 'Laundry', 'Doors', 'Doorways and openings', 'Windows', 'Curtains and blinds', 'Wall lights', 'Mirrors', 'Tubs and toilets', 'Shower and tub trim', 'Stairs'];
// 0.62.0: the SketchUp model (built in, models/) each preset draws with. Mozaik stretches a model to the product's
// size, and so do we.
const STD_OF = {
  'sk-um1': 'Undermount Single Sink', 'sk-um2': 'Undermount Double Sink', 'sk-um3': 'Undermount Triple Sink', 'sk-um3070': 'Undermount Double Sink 70-30',
  'sk-zr1': 'Undermount Zero Radius Single', 'sk-zr2': 'Undermount Zero Radius Double', 'sk-di1': 'Single Drop In Sink', 'sk-di2': 'Double Drop In Sink',
  'sk-farm': 'Farmhouse', 'sk-bar': 'Undermount Bar Sink', 'sk-bath': 'Drop In Vanity Oval', 'sk-vum': 'Undermount Vanity Oval',
  // 0.64.462: the rest of Mozaik's sinks (tools/sink-models.py). The single stainless apron sink is "Apron Stainless 2" in
  // Mozaik ("Apron Stainless" is its double), so a placed single now draws with one bowl.
  'sk-apron': 'Apron Stainless 2', 'sk-apron-fc': 'Farm House Modern', 'sk-apron2': 'Apron Stainless', 'sk-farmmod': 'Farm House Modern', 'sk-di3070': 'Double Drop In Sink 70-30',
  'sk-di3': 'Triple Drop In Sink', 'sk-barrd': 'Undermount Bar Sink Round', 'sk-zrbar': 'Undermount Zero Radius Bar', 'sk-dibar': 'Bar Drop In Sink',
  'sk-comp18': 'Sink Composite Small', 'sk-comp24': 'Sink Composite Medium', 'sk-comp33': 'Sink Composite Large', 'sk-comp2': 'Sink Composite Double',
  'sk-bsq': 'Drop In Vanity Square', 'sk-bsq2': 'Vanity Sink', 'sk-vumsq': 'Undermount Vanity Square', 'sk-ped': 'Sink_Pedestal', 'sk-wall': 'Sink_Wall Mount',
  'sk-util': 'Utility Sink', 'sk-scul': 'Scullery Sink', ...Object.fromEntries(Array.from({ length: 17 }, (_, i) => ['sk-ves' + (i + 1), 'Sink_Vessel ' + (i + 1)])),
  'ck-gas30': 'Gas Range', 'ck-gas36': 'Gas Range', 'ck-ind30': 'Cooktop', 'ck-ind36': 'Cooktop', 'ck-rt30': 'Pro Rangetop 30', 'ck-rt36': 'Pro Rangetop 36', 'ck-rt48': 'Pro Rangetop 48',
  'dw': 'Dishwasher', 'dw-pr': 'Dishwasher', 'dw-pro': 'Pro Dishwasher',
  'fr-std': 'Standard Fridge (L)', 'fr-fd': 'French Door Fridge', 'fr-sbs': 'Side by Side Fridge', 'fr-bf': 'Bottom Drawer Fridge (L)', 'fr-fdice': 'French Door Fridge w Ice',
  'fr-fd36': 'Pro French Door', 'fr-fd42': 'Pro Side By Side', 'fr-profd': 'Pro French Door', 'fr-col36': 'Pro Column (L)', 'fr-col30': 'Pro Column (L)', 'fr-col24': 'Pro Column (L)',
  'uc-fr24': 'Undercounter Glass Door (L)', 'uc-fr18': 'Undercounter Glass Door (L)', 'uc-bev': 'Undercounter Glass Door (L)', 'uc-wine': 'Wine Cooler (L)',
  'rg-slide': 'Slide In Range', 'rg-free': 'Floor Mount Range', 'rg-pro30': 'Pro Range 30', 'rg-pro36': 'Pro Range 36', 'rg-pro48': 'Pro Range 48', 'rg-pro60': 'Pro Range 60',
  'hd-chim30': 'Chimney Hood', 'hd-chim36': 'Chimney Hood', 'hd-glass36': 'Glass Hood', 'hd-cont36': 'Contemorary Hood', 'hd-taper48': 'Metal Hood_Taper 3s',
  'hd-pro48': 'Professional Hood w Full Extention', 'hd-under30': 'Standard Hood', 'hd-under36': 'Standard Hood',
  'mw-otr': 'Over the Range Microwave', 'mw-ctr': 'Microwave',
  // 0.64.236 (Ayden 2026-12-04, Covered Bridge scullery: "use the actual microwave model from sketchup just allow the model
  // to scale to fit inside the cabinet", "scale to the opening"): a drawer microwave draws the SketchUp microwave sized to its opening.
  'mw-drw30': 'Microwave', 'mw-drw24': 'Microwave',
  'wn-1': 'Window_Basic 1', 'wn-2': 'Window_Basic 2', 'wn-3': 'Window_Basic 2', 'wn-4': 'Window_Basic 3', 'wn-sh1': 'Window_Single Hung 1',
  'wn-sh2': 'Window_Single Hung 2', 'wn-pic': 'Window_Picture', 'wn-shm': 'Window_Single Hung 1 (w Top Mullions)', 'wn-picbar': 'Window_Picture w Bars',
  'wn-case1': 'Window_Casement 1 (Transom)', 'wn-case2': 'Window_Casement 2 (Transom)', 'wn-farm1': 'Window_Farm House 1', 'wn-farm2': 'Window_Farm House 2',
  'wn-slide': 'Window_Sliding',
  'wl-arm': 'Lamp Sconce', 'wl-bell': 'Light_Wall_Sconce', 'wl-tall': 'Bullet Sconce', 'wl-antique': 'Antique Sconce', 'wl-coastal1': 'Coastal Sconce 1',
  'wl-coastal2': 'Coastal Sconce 2', 'wl-halfround': 'Half Round Sconce', 'wl-swing': 'Library Sconce', 'wl-rustic1': 'Rustic 1 Lamp Sconce',
  'wl-rustic2': 'Rustic 2 Lamp Sconce', 'wl-shade1': 'Sconce 1', 'wl-shade2': 'Sconce 2', 'wl-cone': 'Sconce_Brown', 'wl-lantern': 'Wall Mount Lantern',
  'tb-oval': 'Freestanding Tub Oval', 'tb-free': 'Freestanding Tub', 'tb-free1': 'Tubs_Freestanding 1', 'tb-claw': 'Freestanding Claw Foot Tub',
  'tb-alcove': 'Standard Tub', 'tb-deck': 'Tub w Deck', 'tl-1': 'Toilet_1', 'tl-2': 'Toilet_2', 'tl-3': 'Toilet_3', 'tl-5': 'Toilet_5', 'tl-bidet': 'Bidet',
  'tr-filler': 'Tub Filler Floor', 'tr-head': 'Shower Head Arm', 'tr-hand': 'Hand Shower Slide Bar', 'tr-valve': 'Shower Valve Trim',
  'wl-picture': 'library light', 'wl-vanity4': 'Light_Vanity 4 Bulb', 'wl-vanity4v': 'Light_Vanity 4 Bulb Vertical',
  'ld-fw': 'Front Load Washer', 'ld-fd': 'Front Load Dryer', 'ld-tw': 'Top Load Washer', 'ld-td': 'Top Load Dryer', 'ld-combo': 'Washer_Dryer_Combo',
};
const fixtStdOf = id => STD_OF[id] ? 'std:' + STD_OF[id] : null;
// Faucets for sinks (0.62.0), drawn at their own size behind the bowl. A sink can pick one or none.
// 0.64.462: every faucet in Mozaik's Plumbing & Fixtures › Faucets, by its folder there (kitchen, bathroom, vessel, wall
// mount). A wall-mount faucet comes out of the wall behind the sink, above the bowl (FAUCET_WALL).
const FAUCETS = [['Faucet_Kitchen 1', 'Kitchen: pull-down'], ['Faucet_Kitchen 4', 'Kitchen: gooseneck'], ['Faucet_Kitchen 7', 'Kitchen: single handle'],
  ['Faucet_Kitchen 2', 'Kitchen: deck plate'], ['Faucet_Kitchen 3', 'Kitchen: spring pull-down'], ['Faucet_Kitchen 6', 'Kitchen: side spray'],
  ['Faucet_Kitchen 8', 'Kitchen: square gooseneck'], ['Riobel Faucet', 'Kitchen: Riobel'], ['Faucet_Kitchen 5', 'Kitchen: bar'],
  ['Faucet_Bridge 1', 'Kitchen: bridge, two levers'], ['Faucet_Bridge 2', 'Kitchen: bridge, two levers, side spray'], ['Faucet_Pot Filler 1', 'Kitchen: deck pot filler'], ['Faucet_Pot Filler 2', 'Kitchen: deck pot filler on a post'], ['Faucet_Pot Filler 3', 'Kitchen: deck pot filler 2'],
  ['Faucet_Vanity 1', 'Bathroom: single lever'], ['Faucet_Vanity 5', 'Bathroom: centerset'], ['Faucet_Vanity 2', 'Bathroom: waterfall'],
  ['Faucet_Vanity 3', 'Bathroom: widespread'], ['Faucet_Vanity 4', 'Bathroom: widespread square'], ['Faucet_Vanity 6', 'Bathroom: gooseneck'],
  ['Faucet_Vanity 7', 'Bathroom: lever, round'], ['Faucet_Vanity 8', 'Bathroom: waterfall, square'],
  ['Faucet_Vessel 1', 'Vessel: tall single lever'], ['Faucet_Vessel 2', 'Vessel: tall, round'], ['Faucet_Vessel 3', 'Vessel: tall, flared'],
  ['Faucet_Wall Mount 1', 'Wall mount: 3 hole'], ['Faucet_Wall Mount 2', 'Wall mount: 3 hole, square'], ['Faucet_Wall Mount 3', 'Wall mount: cross handles'],
  ['Faucet_Wall Mount 4', 'Wall mount: plate'], ['none', 'No faucet']];
const FAUCET_WALL = k => /^Faucet_Wall Mount/.test(k);
// A sink's faucet: its own pick, else its preset's, else by its kind (vanity sinks a vanity faucet, bar sinks a bar faucet).
const fixtFaucet = f => f.faucet || (p => p && p.faucet)(FIXT_LIB.find(x => x.id === f.lib)) || (/^sk-(bath|vum)$/.test(f.lib || '') ? 'Faucet_Vanity 1' : f.lib === 'sk-bar' ? 'Faucet_Kitchen 5' : 'Faucet_Kitchen 1');
const fixtPreset = id => FIXT_LIB.find(x => x.id === id) || (typeof decorPresetOf === 'function' && decorPresetOf(id)) || (typeof modelItem === 'function' ? modelItem(id) : null);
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
// What the room shows: every fixture, less its furniture when the room's Furniture is turned off (Room tab, furniture.js).
// Everything that draws (plan, 3D, Walk, walk files, Photo, Blender, AR, print) reads this, so one switch covers them;
// changes to the stored list go through S.fixtures, which keeps the hidden furniture.
const fixtFurn = f => !!f && f.kind === 'furniture';
const fixtList = () => { const a = S.fixtures || []; return typeof furnHidden === 'function' && furnHidden() ? a.filter(f => !fixtFurn(f)) : a; };
const fixtById = id => fixtList().find(f => f.id === id);
const fixtHole = f => !!fixtDef(f).wallHole;
const fixtSink = f => !!fixtDef(f).top;
// 0.63.49 (Ayden 2026-11-25: "i cant adjust sink elevations"): a sink follows its countertop, raised or lowered by its
// own lift (f.lift, inches; 0 = where the countertop puts it). sinkElev is its bottom off the floor, the Elevation box.
// 0.64.348 (Ayden 2026-12-11, Argil reclaimed island: "sink seems low" under a 3" top): an apron sink under a thick top
// rises with it. 0.64.350 (Ayden: "i thought you wanted sinks to be flush with the countertops?"): under a top thicker
// than 1 1/4" (wood, reclaimed) its rim sits FLUSH with the top's surface, the top notched round it with no step (0.64.348
// left it 1 1/4" down in a recess). The cabinet front under the sink comes up to meet it (build.js reads sinkLift); stone
// tops 1 1/4" and under keep the rim under the top. A sink's own lift (Elevation box) adds on top.
const SINK_THICK_TOP = 1.25;
function sinkRecess(f, c) {
  if (!f || !fixtSink(f) || f.cooktop || sinkMount(f) !== 'apron') return 0;
  c = c || fixtCounter(f); return c && c.run && c.thick > SINK_THICK_TOP + 0.01 ? r3(c.thick) : 0;
}
const sinkLift = f => (+(f && f.lift) || 0) + sinkRecess(f);
function sinkRimZ(f, c) { c = c || fixtCounter(f); const m = sinkMount(f); return m === 'vessel' ? c.top + (+f.h || 0) : m === 'drop' ? c.top + 0.15 : c.top - c.thick; }
const sinkElev = f => r3(sinkRimZ(f) - (+f.h || 0) + sinkLift(f));
function sinkSetElev(f, v) { const l = r3(v - (sinkRimZ(f) - (+f.h || 0)) - sinkRecess(f)); if (Math.abs(l) < 0.001) delete f.lift; else f.lift = l; }
const fixtFloor = f => !fixtHole(f) && !fixtSink(f);
// 0.64.448 (Ayden 2026-12-15: "i dont have an outset to push it off the wall"): every placed model and appliance stands
// its back f.outset off the wall (item bar Outset; the same field cabinets and shapes use, and panel fronts already add).
// A decorative part's Outset is its own Out from the wall (f.out, decor.js); curtains and foot rails keep theirs (cloth /
// tube centre); holes, sinks and stairs have none.
const fixtHasOut = f => !!f && !fixtHole(f) && !fixtSink(f) && !(typeof isStair === 'function' && isStair(f)) && f.kind !== 'curtain' && f.kind !== 'rail';
const fixtOutKey = f => f.kind === 'decor' ? 'out' : 'outset';
// 0.64.478: furniture stands free, either side of the line it is placed on (island stools pushed in under the top past it).
// 0.64.645: a stair (and its opening upstairs) stands its own Out from the wall (stairOut, stairs.js), any amount.
const fixtShift = f => typeof isStair === 'function' && isStair(f) ? stairOut(f) : fixtHasOut(f) && f.kind !== 'decor' ? (fixtFurn(f) ? +f.outset || 0 : Math.max(0, +f.outset || 0)) : 0;
const fixtLoose = f => !!fixtDef(f).loose;
const fixtUnder = f => !!fixtDef(f).under;
const fixtHung = f => !!fixtDef(f).wallHung;
const fixtName = f => f.name || (f.kind === 'stair' ? ({ L: 'L-shaped stairs', U: 'U-shaped stairs', drawn: 'Stairs' })[f.shape] || 'Straight stairs' : fixtDef(f).name);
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
// 0.64.462: Vessel: the bowl stands on the top; only its drain hole is cut (1 3/4" round, centred under the bowl).
const SINK_MOUNTS = [['under', 'Undermount'], ['drop', 'Drop-in (rim on the top)'], ['apron', 'Apron front (farm house)'], ['vessel', 'Vessel (bowl on the top)']];
const VESSEL_DRAIN = 1.75;
function sinkMount(f) {
  if (f.mount) return f.mount;
  if (f.apron) return 'apron';
  // The preset's own mount (a vessel), also after "Back to the sink's sizes" clears the sink's.
  const p = f.lib && FIXT_LIB.find(x => x.id === f.lib); if (p && p.mount) return p.mount;
  return /^sk-(di|bath)/.test(f.lib || '') || /drop.?in|top.?mount|self.?rim/i.test(f.name || '') ? 'drop' : 'under';
}
// The cutout in the top, in the wall's frame: x along the wall, y out from the wall face (the top's back edge is 0).
// Same numbers drive the plan, the 3D hole and the CNC tool path, so they always agree.
function sinkCut(f, ct) {
  const c = ct || fixtCounter(f), m = sinkMount(f), D = c.depth;
  const inset = m === 'drop' ? 0.5 : 1;
  const oval = m !== 'apron' && (f.cutShape ? f.cutShape === 'oval' : /oval|round/i.test(f.name || '') || f.lib === 'sk-bath');
  // 0.64.234 (Ayden 2026-12-04, Covered Bridge scullery: "tops look to go slightly over the sink by maybe 1" or less on
  // each side"): an apron sink's notch is the sink's full width, so the top stops flush with its sides.
  // 0.64.452 (Ayden 2026-12-16, Argil island, 3" reclaimed top: "sink cutout is bad you can see the countertop peeking"): an
  // apron sink whose rim sits flush with the top's surface (sinkRecess, tops over 1 1/4") can't have the top over its back
  // rim: the notch runs the sink's full depth, so the top stops at the sink's back like it does at its sides. Under a thin
  // top the rim is under the top, and the top still laps 1" over the back rim.
  const flush = m === 'apron' && sinkRecess(f, c) > 0;
  const w = Math.max(2, +f.cutW > 0 ? +f.cutW : m === 'apron' ? f.w : f.w - 2 * inset), dRaw = m === 'apron' ? f.d - (flush ? 0 : inset) : f.d - 2 * inset, d = Math.max(2, +f.cutD > 0 ? +f.cutD : dRaw);
  const zero = /^sk-zr/.test(f.lib || '') || /zero.?radius/i.test(f.name || '');
  const rad = Math.max(0, Math.min(w / 2, d / 2, has(f, 'cutR') && f.cutR !== '' ? +f.cutR || 0 : m === 'apron' ? 1 : zero ? 0.375 : 1.5));
  const x0 = r3(f.off + (f.w - w) / 2), x1 = r3(x0 + w);
  // 0.64.462: a vessel stands on the top: its footprint (sy0..sy1) is the bowl's, 3" back from the front edge unless that
  // leaves under 3 1/2" behind it for the faucet; the cutout is its drain hole in the middle of it.
  if (m === 'vessel') {
    const roomB = D - f.d - 3.5, autoV = roomB >= 1 ? Math.min(3, roomB) : Math.max(0.5, (D - f.d) / 2);
    const front = r3(+f.cutFront > 0 ? +f.cutFront : autoV), sy1 = r3(D - front), sy0 = r3(sy1 - f.d), my = (sy0 + sy1) / 2;
    // A semi-recessed vessel (recess: its bowl drops into the top) needs a hole for the bowl: 1 1/2" in from its outside.
    const hw = Math.max(1, +f.cutW > 0 ? +f.cutW : f.recess ? f.w - 3 : VESSEL_DRAIN), hd = Math.max(1, +f.cutD > 0 ? +f.cutD : f.recess ? f.d - 3 : hw);
    const ro = f.rimShape ? f.rimShape === 'oval' : /oval|round|bowl/i.test(f.name || '');
    const hx0 = r3(f.off + (f.w - hw) / 2);
    return { mount: m, oval: true, w: r3(hw), d: r3(hd), r: 0, x0: hx0, x1: r3(hx0 + hw), y0: r3(my - hd / 2), y1: r3(my + hd / 2), front, open: false, sy0, sy1, depth: D, ct: c, rim: { oval: ro, r: ro ? 0 : Math.min(1.5, f.w / 4, f.d / 4) } };
  }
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
// 0.64.339: the sinks (not apron ones, not cooktops) in the top over a base cabinet, each as its span across the
// cabinet's face (x from the cabinet's left as you face it) and the height its bowl comes down to in the cabinet
// (the rim under the top at the cabinet's top, less the sink's height). computeFronts makes a drawer under one false.
function sinksOver(c) {
  if (c.cat !== 'Base') return [];
  return fixtList().filter(f => fixtSink(f) && !f.cooktop && sinkMount(f) !== 'apron' && sinkMount(f) !== 'vessel' && !(f.apron || fixtDef(f).apron) && f.wall === c.wall && f.side === c.side && f.off < c.off + c.w && f.off + f.w > c.off)
    .map(f => { const x0 = c.side === -1 ? c.off + c.w - (f.off + f.w) : f.off - c.off; return { f, x0, x1: x0 + f.w, z0: c.h - (+f.h || 0) + sinkLift(f) }; });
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
  let b0 = h + fixtShift(f), b1 = b0 + f.d;
  if (f.kind === 'curtain') { const o = Math.max(0, +f.out || 0); b0 = h + Math.max(0, o - f.d / 2); b1 = h + o + f.d / 2; }
  if (f.kind === 'rail') { const o = +f.out || 0, m = has(f, 'mount') ? +f.mount : o - RAIL_PROJ, r = railDia(f) / 2; b0 = h + Math.min(o - r, m); b1 = h + Math.max(o + r, m); }
  if (f.kind === 'decor') { const o = Math.max(0, +f.out || 0); b0 = h + o; b1 = h + o + f.d; }
  if (fixtSink(f)) { const k = sinkCut({ ...f, wall: w.id, side: s, off }); b0 = h + k.sy0; b1 = h + k.sy1; }
  return [wallPt(w, g, s, off, b0), wallPt(w, g, s, off + f.w, b0), wallPt(w, g, s, off + f.w, b1), wallPt(w, g, s, off, b1)];
}
// 0.64.251 (Ayden 2026-12-05: "its hard to click on the curtain without clicking on the window"): a curtain or blind
// is picked over the window behind it (and over a cabinet, see the plan's click), and 2" either side of its cloth counts.
function fixtHit(p) {
  const band = f => { const w = wall(f.wall); if (!w) return null; const g = wg(w), h = w.thick / 2, o = Math.max(0, +f.out || 0), d = Math.max(1, f.d || 1) / 2 + 2; return [wallPt(w, g, f.side, f.off, h + Math.max(0, o - d)), wallPt(w, g, f.side, f.off + f.w, h + Math.max(0, o - d)), wallPt(w, g, f.side, f.off + f.w, h + o + d), wallPt(w, g, f.side, f.off, h + o + d)]; };
  // 0.64.488: with Just cabinets on (planlean.js) the hidden extras and window coverings can't be clicked on the plan.
  const lean = typeof planLean === 'function' && planLean(), cov = f => !lean && winCover(f);
  const soft = f => f.kind === 'curtain' || !!cov(f);
  const polys = f => f.kind === 'rail' ? [fixtPoly(f)] : f.kind === 'curtain' ? [band(f)] : cov(f) ? [fixtPoly(f), band(winCover(f))] : [fixtPoly(f)];
  return fixtList().filter(f => !(lean && planExtra(f)) && polys(f).some(poly => poly && inPoly(p, poly))).sort((a, b) => soft(b) - soft(a)).map(f => f.id);
}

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
    const rg = hoodRangeFor(best.w.id, best.r.side, best.r.t, f.w, true);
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
  ['swing', 'dtype', 'bowls', 'apron', 'pr', 'guard', 'topLoad', 'stack', 'hung', 'bare', 'model', 'md', 'cooktop', 'mount', 'rimShape', 'recess', 'faucet', 'ovens', 'shape', 'out', 'split', 'move', 'drawn', 'pattern', 'color', 'color2', 'rod', 'decor', 'mirShape', 'mirR', 'mirFrame', 'mirMount', 'mirMed'].forEach(k => { if (d[k] !== undefined) f[k] = d[k]; });
  // 0.64.107: stairs climb as high as the room's walls plus a 12" floor (9' with 8' walls); the size follows the steps.
  if (d.kind === 'stair') { const wh = S.walls.length ? Math.max(...S.walls.map(w => +w.height || 96)) : 96; f.h = wh + 12; delete f.name; stairFit(f); }
  return f;
}
/* 0.64.362 (Ayden 2026-12-11: "when i click on a wall have an option on the wall to add windows and doors"): a picked
   wall offers its windows, doors and doorways (wall panel and right-click). The new one is centred on the spot the wall
   was clicked (the middle when there is none), on the room side, kept on the wall, and picked so its size, type and
   place can be set. Same presets and placing rule (fixtFree) as dropping one from the library. */
const WALL_FX = { window: 'wn-2', door: 'dr-int-l', opening: 'op-cased', mirror: 'mr-rect' };
const WALL_FX_FOLDERS = ['Windows', 'Doors', 'Doorways and openings', 'Mirrors'];
function fixtAddOnWall(pid, wid, a) {
  const w = wall(wid), f = fixtNew(pid); if (!w || !f) return false;
  const L = wg(w).L, at = fixtAimOnWall(f, w, isFinite(a) ? a : L / 2, isFinite(a)), gr = lay().grid > 0 ? lay().grid : 1;
  const want = at.exact ? r3(at.mid - f.w / 2) : Math.round((at.mid - f.w / 2) / gr) * gr;
  // Lined up over a range or on a cabinet: kept exactly there when it is open (no snapping to the ends nearby).
  const off = at.exact && want >= -0.005 && want <= L - f.w + 0.005 && !fixtHits({ ...f, wall: wid, side: at.side, off: want }).length ? want : fixtFree(f, wid, at.side, want, ui.px);
  if (off === null) { flash(fixtFloor(f) && f.w <= L ? `There is no open spot ${fmtLen(f.w, 1)} wide on ${wallName(w)}.` : `${fixtName(f)} is wider than ${wallName(w)}.`); return false; }
  mutate(() => { S.fixtures = S.fixtures || []; S.fixtures.push(Object.assign(f, { wall: wid, side: at.side, off: r3(off) })); if (typeof fridgePlaced === 'function') fridgePlaced(f); });
  ui.sel = { type: 'fixt', id: f.id }; ui.elevWall = wid; renderRoom();
  flash(`${fixtName(f)} added to ${wallName(w)}${at.why ? ' ' + at.why : ''}. Set its size and spot in its panel.`);
  return true;
}
/* 0.64.459 (Ayden 2026-12-16, Appliances tab): where a new appliance goes along a wall, the same rule as dropping one on
   the plan (fixtSpot): a hood or wall microwave centres over the range or cooktop on that wall; a sink or cooktop centres
   on a base cabinet (a sink base first); anything else goes at mid (the clicked spot or the middle) and fixtFree moves it
   to the nearest open spot. Returns { mid, side, exact, why }. */
function fixtAimOnWall(f, w, mid, clicked) {
  const side = elevSide(w), near = (xs, m) => xs.sort((p, q) => Math.abs(p.off + p.w / 2 - m) - Math.abs(q.off + q.w / 2 - m))[0];
  if (fixtHung(f)) {
    const rg = near(fixtList().filter(g => isCookSurface(g) && g.wall === w.id), mid);
    if (rg) return { mid: rg.off + rg.w / 2, side: rg.side, exact: true, why: `over the ${fixtName(rg).toLowerCase()}` };
  }
  // 0.64.470: a mirror centres over the sink nearest the spot (a vanity's bowl), at its own height.
  if (f.kind === 'mirror') {
    const sk = near(fixtList().filter(g => g.wall === w.id && (fixtSink(g) && !g.cooktop || fixtDef(g).basin || g.kind === 'wsink')), mid);
    if (sk && (!clicked || Math.abs(sk.off + sk.w / 2 - mid) < Math.max(18, sk.w))) return { mid: sk.off + sk.w / 2, side: sk.side, exact: true, why: `over the ${fixtName(sk).toLowerCase()}` };
  }
  if (fixtSink(f)) {
    const bases = S.cabinets.filter(c => c.wall === w.id && c.cat !== 'Wall' && !c.made && !c.autoOf && c.elev < 1 && c.w >= f.w - 0.01 && !(typeof isCorner === 'function' && isCorner(c)) && !/corner|blind/i.test(c.name || ''));
    const free = bases.filter(c => !fixtList().some(g => fixtSink(g) && g.wall === w.id && g.off < c.off + c.w && g.off + g.w > c.off));
    const pool = clicked ? free : free.filter(c => f.cooktop ? !/sink/i.test(c.name || '') : /sink/i.test(c.name || ''));
    const c = near(pool.length ? pool : free, mid);
    if (c) return { mid: c.off + c.w / 2, side: c.side, exact: true, why: `on ${LBL[c.id] ? LBL[c.id] + ' ' : ''}${c.name}` };
  }
  return { mid, side, exact: false, why: '' };
}

/* ---------- Appliance categories and swapping (Appliances tab, 0.64.459) ---------- */
// Ayden 2026-12-16: "an appliance tab ... quickly add appliances to a wall and then when i select the appliance i can swap
// it to other appliances in that category". A category is the appliance's library folder (Mozaik's), or for an imported
// Mozaik model, the folder its kind belongs in.
const APPL_CATS = [['Ranges', 'Ranges', 'range'], ['Cooktops', 'Cooktops', 'range'], ['Range hoods', 'Hoods', 'hood'], ['Microwaves', 'Microwaves', 'mw'], ['Wall ovens', 'Wall ovens', 'range'], ['Refrigerators', 'Fridges', 'fridge'], ['Under-counter fridges', 'U-C fridges', 'ucfridge'], ['Dishwashers', 'Dishwashers', 'dw'], ['Kitchen sinks', 'Sinks', 'sink'], ['Bathroom sinks', 'Bath sinks', 'sink'], ['Utility sinks', 'Utility sinks', 'sink'], ['Laundry', 'Laundry', 'washer'], ['Wall lights', 'Wall lights', 'walllight'], ['Mirrors', 'Mirrors', 'mirror'], ['Tubs and toilets', 'Tubs', 'tub'], ['Shower and tub trim', 'Shower trim', 'trim']];
const APPL_OF_KIND = { range: 'Ranges', hood: 'Range hoods', mw: 'Microwaves', mwdrawer: 'Microwaves', oven: 'Wall ovens', fridge: 'Refrigerators', ucfridge: 'Under-counter fridges', dw: 'Dishwashers', washer: 'Laundry', dryer: 'Laundry', basin: 'Utility sinks', wsink: 'Bathroom sinks', walllight: 'Wall lights', mirror: 'Mirrors', tub: 'Tubs and toilets', trim: 'Shower and tub trim' };
// The category of a preset or a placed appliance (null: not an appliance, e.g. a door, window or curtain).
function applCatOf(d) {
  if (!d) return null;
  const pre = d.lib !== undefined && !d.folder ? fixtPreset(d.lib) : d, fd = pre && pre.folder;
  if (fd && APPL_CATS.some(([k]) => k === fd)) return fd;
  if (d.kind === 'sink') return d.cooktop ? 'Cooktops' : 'Kitchen sinks';
  if (APPL_OF_KIND[d.kind]) return APPL_OF_KIND[d.kind];
  // An imported model filed under a hood, microwave or cooktop folder (Mozaik keeps those as plain models).
  const p = String((pre && (pre.path || pre.folder)) || '').toLowerCase();
  return d.kind === 'model' && p ? (/hood/.test(p) ? 'Range hoods' : /microwave/.test(p) ? 'Microwaves' : /cooktop|rangetop/.test(p) ? 'Cooktops' : /oven/.test(p) ? 'Wall ovens' : null) : null;
}
// Every preset in a category: the built-in ones, then any imported Mozaik appliance models.
const applItems = cat => [...FIXT_LIB, ...(typeof MODEL_LIB !== 'undefined' ? MODEL_LIB : [])].filter(d => applCatOf(d) === cat);
// Swap a placed appliance for another preset in place: same id (its fridge panels, panel front and links stay with it),
// wall, side, outset and middle (a sink keeps its spot over its cabinet); a hood or microwave of the same kind keeps its
// height. Its size and look come from the new preset. It stays put even when the new one is bigger (only kept on the
// wall): what it now runs into is named, so the cabinets beside it can be resized or moved.
// What a floor or wall-hung appliance at its spot runs into along its wall (cabinets and other appliances).
const fixtHits = f => fixtFloor(f) && !fixtLoose(f) ? obstacles(f.wall, f.side, { ...f, outset: 0 }, f.id).filter(o => o.a0 < f.off + f.w - 0.01 && o.a1 > f.off + 0.01 && o.kind !== 'wall') : [];
function fixtSwap(id, pid) {
  const f = fixtById(id), n = fixtNew(pid), w = f && wall(f.wall); if (!f || !n || !w) return false;
  if (f.lib === pid) return true;
  const L = wg(w).L; if (n.w > L + 0.01) { flash(`${fixtName(n)} is wider than ${wallName(w)}.`); return false; }
  n.id = f.id; n.wall = f.wall; n.side = f.side;
  // 0.64.462: a faucet picked on the sink goes with it; one that was only the old sink's own (a kitchen faucet on a kitchen
  // sink) gives way to the new sink's (a vessel faucet on a vessel).
  const pOld = FIXT_LIB.find(x => x.id === f.lib), ownFau = f.faucet !== undefined && f.faucet !== ((pOld && pOld.faucet) || undefined);
  ['outset', 'flr', 'faucet'].forEach(k => { if (f[k] !== undefined && (k !== 'faucet' || (ownFau && ((fixtSink(n) && !n.cooktop) || fixtDef(n).basin)))) n[k] = f[k]; });
  if (n.kind === f.kind && (fixtHung(n) || fixtLoose(n))) n.elev = f.elev;
  n.off = r3(Math.max(0, Math.min(L - n.w, f.off + f.w / 2 - n.w / 2)));
  mutate(() => { const i = S.fixtures.indexOf(f); if (i >= 0) S.fixtures[i] = n; if (typeof fridgePlaced === 'function') fridgePlaced(n); });
  ui.sel = { type: 'fixt', id: n.id };
  const what = fixtHits(n).map(o => o.kind === 'cab' ? (k => k && `${LBL[k.id] ? LBL[k.id] + ' ' : ''}${k.name}`)(cab(o.id)) : (g => g && fixtName(g))(fixtById(o.id))).filter(Boolean);
  flash(what.length ? `Swapped to ${fixtName(n)}. It now runs into ${[...new Set(what)].slice(0, 2).join(' and ')}: resize or move ${what.length > 1 ? 'them' : 'it'} to make room.` : `Swapped to ${fixtName(n)}.`);
  return true;
}
// The wall panel's box: quick buttons and every window, door and doorway preset.
function wallFxBox(w) {
  const at = ui.wallPickAt && ui.wallPickAt.wid === w.id ? ui.wallPickAt.a : NaN, id = p => `${w.id}:${p}:${isFinite(at) ? at : ''}`;
  const L = wg(w).L, es = elevSide(w), from = isFinite(at) ? (es === 1 ? at : L - at) : NaN;
  const opts = WALL_FX_FOLDERS.map(fd => `<optgroup label="${esc(fd)}">${FIXT_LIB.filter(d => d.folder === fd).map(d => `<option value="${esc(d.id)}">${esc(d.name)} (${fmtLen(d.w, 1)})</option>`).join('')}</optgroup>`).join('');
  return `<div class="psec box">${secHead('door', 'Windows and doors', 'teal')}
    <div class="row-actions"><button class="btn" data-act="wall-fx" data-id="${id(WALL_FX.window)}">${icon('plus')}Add window</button><button class="btn" data-act="wall-fx" data-id="${id(WALL_FX.door)}">${icon('plus')}Add door</button><button class="btn" data-act="wall-fx" data-id="${id(WALL_FX.opening)}">${icon('plus')}Add doorway</button><button class="btn" data-act="wall-fx" data-id="${id(WALL_FX.mirror)}">${icon('plus')}Add mirror</button></div>
    <label class="f wide"><span>Or pick one</span><select data-act-change="wall-fx-pick" data-id="${id('')}" aria-label="Add a window, door, doorway or mirror to this wall"><option value="" selected>Choose a window, door, doorway or mirror…</option>${opts}</select></label>
    <div class="note">${isFinite(from) ? `Goes where you clicked the wall, ${fmtLen(Math.max(0, from), 1)} from the left.` : 'Goes in the middle of the wall.'} Then slide it or type its spot and size.</div></div>`;
}
document.addEventListener('change', e => {
  const el = e.target.closest && e.target.closest('[data-act-change="wall-fx-pick"]'); if (!el || !el.value) return;
  const [wid, , a] = el.dataset.id.split(':'); fixtAddOnWall(el.value, wid, a === '' ? NaN : +a);
});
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
  if (typeof isStair === 'function' && isStair(f)) return stairPlanSVG(f, cls, id);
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
    // 0.64.251: its covering, on the room side.
    const vc = !ghost && !(typeof planLean === 'function' && planLean()) && winCover(f); if (vc) s += curtainPlanSVG(vc, (a, b) => wallPt(w, g, vc.side, a, b), h, cls, id);
    return s;
  }
  if (f.kind === 'curtain') return curtainPlanSVG(f, P, h, cls, id);
  if (f.kind === 'rail') return railPlanSVG(f, P, h, cls, id);
  const at = (a, b) => P(f.off + a, h + fixtShift(f) + b), ang = (() => { let a = Math.atan2(g.u.y, g.u.x) * 180 / Math.PI; if (a > 90 || a <= -90) a += 180; return a; })();
  if (fixtSink(f)) {
    // The sink's outside (solid when its rim sits on the top, dashed when it hangs under it), the cutout in the top
    // with its real corners, and the bowls inside it.
    const k = sinkCut(f), Q = pts => polyPts(pts.map(q => P(q.x, h + q.y))), under = k.mount !== 'drop' && k.mount !== 'vessel';
    const rim = k.rim ? roundRectPts(f.off, k.sy0, f.off + f.w, k.sy1, k.rim.r, k.rim.oval) : roundRectPts(f.off, k.sy0, f.off + f.w, k.sy1, k.oval ? 0 : k.r + (k.mount === 'drop' ? 0.5 : 1), k.oval);
    s += `<polygon class="${cls}${under ? ' fx-under' : ''} nss" points="${Q(rim)}"${id}/>`;
    // A vessel's bowl inside its rim (1" in), so it reads as a bowl standing on the top.
    if (k.rim) s += `<polygon class="fx-cut nss" points="${Q(roundRectPts(f.off + 1, k.sy0 + 1, f.off + f.w - 1, k.sy1 - 1, Math.max(0, k.rim.r - 1), k.rim.oval))}" pointer-events="none" fill="none"/>`;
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
  // 0.64.462: a pedestal, wall-mount or utility sink shows its bowl and faucet from above.
  if (fixtDef(f).basin) { const Qb = pts => polyPts(pts.map(q => at(q.x, q.y))), bd = Math.min(2, f.w / 6, f.d / 6); s += `<polygon class="fx-cut nss" points="${Qb(roundRectPts(bd, bd + 2, f.w - bd, f.d - bd, Math.min(3, f.w / 4, f.d / 4), f.kind !== 'basin' || !/utility|scullery/i.test(f.name || f.lib || '')))}" pointer-events="none" fill="none"/>`; if (fixtFaucet(f) !== 'none') { const fc = at(f.w / 2, 1.5); s += `<circle class="fx-faucet nss" cx="${fc.x}" cy="${fc.y}" r="1.1"/>`; } }
  const fs = Math.min(13 * px, f.w * 0.3, f.d * 0.3), mid = at(f.w / 2, f.d / 2);
  s += `<text class="lbl fx-lbl" x="${mid.x}" y="${mid.y}" font-size="${fs}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${ang} ${mid.x} ${mid.y})" pointer-events="none">${esc(fixtFurn(f) ? furnPlanLabel(f) : fixtDef(f).ab || '')}</text>`;
  return s;
}
// low: the appliances under the countertop, drawn before the tops so the top shows over them.
// 0.64.280: floor appliances (ranges, fridges, dishwashers, washers) are drawn under the wall cabinets and hoods over
// them, like base cabinets, so an upper or hood over a range shows and reads as an upper. Doors, windows, sinks and hung
// pieces still draw on top.
const fixtPlanLow = f => fixtUnder(f) || (fixtFloor(f) && !fixtHung(f) && !(f.elev > 30));
function fixtPlanSVG(low) {
  // 0.64.488: Just cabinets (planlean.js) leaves the extras off the screen plan; a picked one still shows.
  const lean = typeof planLean === 'function' && planLean();
  let s = fixtList().filter(f => !fixtSel(f.id) && fixtPlanLow(f) === !!low && !(lean && planExtra(f))).map(f => fixtPlanOne(f)).join('');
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
// 0.64.562 (Ayden 2026-12-18, the scullery print: "really hard to see, remove curtains on window"): printed elevations
// are for the cabinets, so curtains and blinds (window coverings and the curtain fixtures) are left off them. A cupboard
// curtain stays: it hangs in place of the cabinet's doors. The screen elevation still shows them.
const printSkipSoft = f => !!(ui.printing && f && f.kind === 'curtain' && f.lib !== 'cu-cupboard');
function fixtElevSVG(w, side, L, fs, holes) {
  // 0.64.251: a window's covering hangs in front of the cabinets, on its room side.
  const covers = holes || ui.printing ? '' : fixtList().filter(f => f.wall === w.id && winCover(f) && winCover(f).side === side).map(f => {
    const vc = winCover(f), x = side === 1 ? vc.off : L - vc.off - vc.w, y = -(vc.elev + vc.h), sel = fixtSel(f.id), cls = `fixt fx-curtain${sel ? ' sel' : ''} nss`;
    const a = fixtElevArt(vc, x, y, side);
    return `<g data-fixt="${f.id}">${a.shape.replace(/CLS/g, cls)}${a.art}</g>`;
  }).join('');
  return fixtElevSVG0(w, side, L, fs, holes) + covers;
}
function fixtElevSVG0(w, side, L, fs, holes) {
  const gh = ui.fixtGhost && ui.fixtGhost.wall === w.id && fixtHole(ui.fixtGhost) === !!holes && (holes || ui.fixtGhost.side === side) ? [ui.fixtGhost] : [];
  return fixtList().concat(gh).filter(f => f.wall === w.id && fixtHole(f) === !!holes && (holes || f.side === side) && f.kind !== 'stairhole' && !fixtFurn(f) && !printSkipSoft(f)).map(f => {
    const x = side === 1 ? f.off : L - f.off - f.w, ghost = f === ui.fixtGhost, sel = !ghost && fixtSel(f.id), cls = `fixt fx-${f.kind}${sel ? ' sel' : ''} nss`;
    let s = ghost ? '<g class="fx-ghost" pointer-events="none">' : `<g data-fixt="${f.id}">`;
    // 0.64.107: stairs show their steps, seen from the room (stairs.js).
    if (f.kind === 'stair') { s += stairElevSVG(f, x, cls); if (sel) s += `<rect class="ev-sel nss" x="${x}" y="${-f.h}" width="${f.w}" height="${f.h}"/>`; return s + '</g>'; }
    if (fixtSink(f)) {
      // Under the countertop: dashed bowl; above it the faucet.
      const t = fixtCounter(f).top + sinkLift(f), cx = x + f.w / 2;
      if (f.cooktop) { s += `<rect class="fixt fx-sink nss" x="${x}" y="${-t - 0.4}" width="${f.w}" height="0.4"/><rect class="fx-bowl ev nss" x="${x + 1}" y="${-t}" width="${f.w - 2}" height="${f.h}"/><rect class="ev-hit" x="${x}" y="${-t - 2}" width="${f.w}" height="${2 + f.h}"/>`; return s + '</g>'; }
      // 0.64.462: a vessel stands on the top (solid, its faucet over its rim); the rest hang under it.
      const vk = sinkMount(f) === 'vessel', fH = vk ? Math.max(11, f.h + 7) - 3 : 11, fw = fixtFaucet(f);
      if (vk) s += `<rect class="fixt fx-sink nss" x="${x}" y="${-t - f.h}" width="${f.w}" height="${f.h}" rx="${Math.min(2, f.h / 2)}"/>`;
      else s += f.apron ? `<rect class="fixt fx-sink nss" x="${x}" y="${-t}" width="${f.w}" height="${f.h}"/>` : (k => `<rect class="fx-bowl ev nss" x="${x + (f.w - k.w) / 2}" y="${-t}" width="${k.w}" height="${f.h}" rx="${Math.min(k.r, 2)}"/>`)(sinkCut(f));
      // The faucet: on the top behind the bowl, or out of the wall over it (a wall-mount faucet).
      if (fw !== 'none') s += FAUCET_WALL(fw) ? `<path class="fx-faucet ev nss" d="M${cx - 3} ${-t - fH + 3}H${cx + 3}M${cx} ${-t - fH + 3}V${-t - fH + 6}"/>`
        : `<path class="fx-faucet ev nss" d="M${cx - 1} ${-t}V${-t - fH}Q${cx - 1} ${-t - fH - 3} ${cx + 2} ${-t - fH - 3}Q${cx + 5} ${-t - fH - 3} ${cx + 5} ${-t - fH}V${-t - fH + 1.5}"/>`;
      s += `<rect class="ev-hit" x="${x}" y="${-t - fH - 3}" width="${f.w}" height="${fH + 3 + (vk ? 0 : f.h)}"/>`;
    } else if ((f.panels || fixtCovered(f)) && !ghost) {
      // 0.61.3: the panel fronts stand in front of it and show instead; it can still be picked there.
      const y = -(f.elev + f.h);
      s += `<rect class="ev-hit" x="${x}" y="${y}" width="${f.w}" height="${f.h}"/>`;
      if (sel) s += `<rect class="ev-halo nss" x="${x}" y="${y}" width="${f.w}" height="${f.h}"/><rect class="ev-sel nss" x="${x}" y="${y}" width="${f.w}" height="${f.h}"/>`;
    } else {
      const y = -(f.elev + f.h), art = !fixtHole(f) ? fixtElevArt(f, x, y, side) : null;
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
      // A plain box (no line drawing) is named so a fridge reads apart from an opening. 0.64.161 (Ayden 2026-12-01: "get rid
      // of the appliance names in the elevation views of the print page"): on paper only that plain box gets a label, and
      // just its short tag (REF, DW); the drawings speak for themselves and the list under the elevation names them.
      if (fixtDef(f).ab && !art) s += `<text class="lbl-m fx-lbl" x="${x + f.w / 2}" y="${y + f.h * 0.82}" font-size="${fs}" text-anchor="middle" pointer-events="none">${esc(ui.printing ? fixtDef(f).ab : fixtName(f))}</text>`;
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
function fixtElevArt(f, x, y, side) {
  const w = +f.w || 0, h = +f.h || 0; if (w < 4 || h < 3) return null;
  const n3 = v => Math.round(v * 1000) / 1000;
  const R = (a, b, rw, rh, c = 'fx-line', rx = 0) => rw > 0.05 && rh > 0.05 ? `<rect class="${c} nss" x="${n3(a)}" y="${n3(b)}" width="${n3(rw)}" height="${n3(rh)}"${rx ? ` rx="${n3(rx)}"` : ''}/>` : '';
  const P = d => `<path class="fx-line nss" d="${d}"/>`;
  const C = (cx, cy, r, c = 'fx-knb') => `<circle class="${c} nss" cx="${n3(cx)}" cy="${n3(cy)}" r="${n3(r)}"/>`;
  const H = (a, b, len) => R(a, b - 0.45, len, 0.9, 'fx-hdl', 0.45);         // a bar handle across
  const V = (a, b, len) => R(a - 0.45, b, 0.9, len, 'fx-hdl', 0.45);         // a bar handle up and down
  const grille = (b, gh) => { let g = R(x + 0.5, b, w - 1, gh); for (let i = 1, n = Math.max(3, Math.round(w / 2.5)); i < n; i++) { const gx = x + 0.5 + (w - 1) * i / n; g += P(`M${n3(gx)} ${n3(b + 0.6)}V${n3(b + gh - 0.6)}`); } return g; };
  const id = (f.lib || '') + ' ' + (f.name || '').toLowerCase();
  if (f.kind === 'curtain') return curtainElevArt(f, x, y, R, P, side);
  if (f.kind === 'rail') return railElevArt(f, x, y, R, P, side);
  if (f.kind === 'mirror' && typeof mirElevArt === 'function') return mirElevArt(f, x, y, side);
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
function fixtWall3(w, g, wm, edges, only = fixtHole, opt = {}) {
  const L = g.L, H = w.height, t = w.thick;
  const holes = fixtWallHoles(w, g, only);
  // 0.63.53: where a joined room drawn earlier already has its wall on this line, that stretch is left to it (house.js).
  if (typeof houseCover === 'function') (houseCover(w) || []).forEach(c => holes.push({ a0: c.a0, a1: c.a1, z0: 0, z1: H }));
  holes.sort((a, b) => a.a0 - b.a0);
  // 0.64.698: where a joined room's wall stands back to back on this line, only this room's half of the thickness (house.js
  // houseHalf, keep: +1 the +z face's side) up to the lower wall's top.
  const halves = typeof houseHalf === 'function' ? (houseHalf(w) || []) : [];
  // 0.64.360: an end joined to another wall is mitered to meet it (wallEndCut, build.js); only square ends make a plain box.
  // 0.64.700 (Ayden 2026-12-23, Tracy Argyle: "there is a big seam, i really dont want seams in my wall at all", "try and
  // find a rule"): walls joined straight on (in line) read as one wall. Each stopped flat at the joint with an end face
  // of its own, so the two faces met edge to edge from two meshes and a hairline showed down the wall, and each wall's
  // texture started again from its own middle. Now at a straight joint the faces run a hair into the next wall (no crack),
  // no end face is drawn where the next wall is as thick or thicker, and the texture is laid by the place along the wall
  // line, so it runs on from one wall to the next.
  const straight = end => { const j = wallJoinAt(w, end), c = wallEndCut(w, end), aJ = end === 'S' ? 0 : L; return !!j && c.lo === aJ && c.hi === aJ && (+j.k.thick || 0) >= t - 0.01; };
  const stS = straight('S'), stE = straight('E'), HAIR = 0.02;
  const cs = stS ? { lo: -HAIR, hi: -HAIR } : wallEndCut(w, 'S'), ce = stE ? { lo: L + HAIR, hi: L + HAIR } : wallEndCut(w, 'E'), sq = cs.lo === -t / 2 && cs.hi === -t / 2 && ce.lo === L + t / 2 && ce.hi === L + t / 2;
  const A0 = Math.min(cs.lo, cs.hi), A1 = Math.max(ce.lo, ce.hi);
  if (!holes.length && !halves.length && sq) return [box3(L + t, H, t, wm, 0, H / 2, 0, edges)];
  // 0.64.106 (Ayden 2026-11-30: "weird seams above doorways"): the pieces round a doorway meet with square edges (an eased
  // edge on each left a groove up the wall from each jamb) and their faces carry the wall's texture on from piece to
  // piece (each face's texture started at its own corner).
  const k = (wm.userData && wm.userData.texScale) || 24;
  // 0.64.700: texture across the wall from the wall line's own zero (walls in line share it), not from this wall's middle.
  const UO = L / 2 + w.x1 * g.u.x + w.y1 * g.u.y;
  // Every piece is also cut at the heights of every hole's top and bottom, so the pieces beside a doorway meet the ones
  // over it corner to corner (a piece edge running past another piece's corner leaves a hairline crack).
  const zs = [...new Set([...holes.flatMap(o => [o.z0, o.z1]), ...halves.map(o => o.z1)].filter(z => z > 0.01 && z < H - 0.01).map(z => Math.round(z * 1000) / 1000))].sort((a, b) => a - b);
  // 0.64.646 (Ayden 2026-12-21, Tracy Argyle: "the walls have constant splits? they should be seamless"; the upper row of
  // a stacked window wall drawn solid): the wall is a grid cut at every hole's sides and heights, each cell left out where a
  // hole is. Before, holes were walked left to right one at a time, so a hole over another one (a transom over a window, two
  // rows of windows) was skipped and the wall stayed solid in front of it. All the cells are one mesh, so the plain 3D's
  // edge lines only trace the wall's outline and its holes, not a line round every piece.
  const out = [], rects = [];
  const as = [...new Set([A0, A1, ...holes.flatMap(o => [o.a0, o.a1]), ...halves.flatMap(o => [o.a0, o.a1])].map(a => Math.round(Math.max(A0, Math.min(A1, a)) * 1000) / 1000))].sort((a, b) => a - b);
  const hs = [0, ...zs, H], inHole = (a, z) => holes.some(o => a > o.a0 + 0.001 && a < o.a1 - 0.001 && z > o.z0 + 0.001 && z < o.z1 - 0.001);
  for (let i = 0; i < as.length - 1; i++) for (let j = 0; j < hs.length - 1; j++) {
    const a0 = as[i], a1 = as[i + 1], z0 = hs[j], z1 = hs[j + 1];
    if (!(a1 - a0 > 0.01 && z1 - z0 > 0.01) || inHole((a0 + a1) / 2, (z0 + z1) / 2)) continue;
    const hf = halves.find(o => (a0 + a1) / 2 > o.a0 && (a0 + a1) / 2 < o.a1 && (z0 + z1) / 2 < o.z1);
    rects.push({ a0, a1, z0, z1, zl: hf && hf.keep > 0 ? 0 : -t / 2, zh: hf && hf.keep < 0 ? 0 : t / 2 });
  }
  // 0.64.731 (Ayden 2026-12-28, Tracy Argyle: "texture overlapping and color difference"): the top of a doorway that is as
  // high as the ceiling on one side of its wall (the kitchen's 9' walkway in the great room's 19' wall) is one flat piece
  // with that ceiling. It was drawn as the underside of the wall over the doorway, in the wall paint and turned down, so
  // a darker brownish strip ran across the ceiling there, and the ceiling (which runs to the middle of the wall) lay in
  // the same plane over half of it, so the two flickered in stripes. Now such a head wears the ceiling's own look
  // (opt.ceil, the room's ceiling material) and sits a hair (HEAD_UP) over the ceiling, so where they overlap the ceiling
  // shows, and past it the head carries the same paint on: one clean piece. Every wall, every room, Walk and walk files.
  const HEAD_UP = 0.03, cAt = typeof ceilAt === 'function' ? ceilAt : null;
  const headAt = (z0, a0, a1) => {
    if (!opt.ceil || !cAt || !(z0 > 0.01) || z0 > H - 0.01) return false;
    const am = (a0 + a1) / 2 - L / 2, mx = (w.x1 + w.x2) / 2 + g.u.x * am, my = (w.y1 + w.y2) / 2 + g.u.y * am, d = t / 2 + 1;
    return [1, -1].some(s => Math.abs(cAt(mx + g.n.x * d * s, my + g.n.y * d * s) - z0) < 0.5);
  };
  const HP = [], HN = [], HU = [];
  const quadH = (p, n, uv) => [0, 1, 2, 0, 2, 3].forEach(i => { HP.push(p[i][0], p[i][1] + HEAD_UP, p[i][2]); HN.push(...n); HU.push(...uv[i]); });
  const P = [], N = [], U = [], mesh = ({ a0, a1, z0, z1, zl, zh }) => {
    // A face against the next piece isn't drawn: at the shared corner it would show through as a bright line.
    const by = (fn) => rects.some(r => r.zl <= zl + 0.001 && r.zh >= zh - 0.001 && fn(r)), ov = (p0, p1, q0, q1) => Math.min(p1, q1) - Math.max(p0, q0) > 0.001, eq = (p, q) => Math.abs(p - q) < 0.001;
    // Each piece is built at its own corners (not from a middle and a size), so two pieces meeting share exactly the same
    // numbers along that edge and no hairline shows between them; the faces' texture runs on from piece to piece.
    const X0 = a0 - L / 2, X1 = a1 - L / 2, Z = zh, Zb = -zl, pos = [], nor = [], uvs = [];
    const quad = (p, n, uv) => [0, 1, 2, 0, 2, 3].forEach(i => { pos.push(...p[i]); nor.push(...n); uvs.push(...uv[i]); });
    const fu = (x, y, s) => [s * (x + UO) / k, y / k];
    quad([[X0, z0, Z], [X1, z0, Z], [X1, z1, Z], [X0, z1, Z]], [0, 0, 1], [fu(X0, z0, 1), fu(X1, z0, 1), fu(X1, z1, 1), fu(X0, z1, 1)]);
    quad([[X1, z0, -Zb], [X0, z0, -Zb], [X0, z1, -Zb], [X1, z1, -Zb]], [0, 0, -1], [fu(X1, z0, -1), fu(X0, z0, -1), fu(X0, z1, -1), fu(X1, z1, -1)]);
    if (!by(r => eq(r.z0, z1) && ov(r.a0, r.a1, a0, a1))) quad([[X0, z1, Z], [X1, z1, Z], [X1, z1, -Zb], [X0, z1, -Zb]], [0, 1, 0], [[X0 / k, Z / k], [X1 / k, Z / k], [X1 / k, -Zb / k], [X0 / k, -Zb / k]]);
    // 0.64.731: the head of an opening flush with a ceiling beside it is drawn as part of that ceiling (wallHead3).
    if (!by(r => eq(r.z1, z0) && ov(r.a0, r.a1, a0, a1))) (headAt(z0, a0, a1) ? quadH : quad)([[X0, z0, -Zb], [X1, z0, -Zb], [X1, z0, Z], [X0, z0, Z]], [0, -1, 0], [[X0 / k, -Zb / k], [X1 / k, -Zb / k], [X1 / k, Z / k], [X0 / k, Z / k]]);
    if (!(stE && eq(a1, A1)) && !by(r => eq(r.a0, a1) && ov(r.z0, r.z1, z0, z1))) quad([[X1, z0, Z], [X1, z0, -Zb], [X1, z1, -Zb], [X1, z1, Z]], [1, 0, 0], [[Z / k, z0 / k], [-Zb / k, z0 / k], [-Zb / k, z1 / k], [Z / k, z1 / k]]);
    if (!(stS && eq(a0, A0)) && !by(r => eq(r.a1, a0) && ov(r.z0, r.z1, z0, z1))) quad([[X0, z0, -Zb], [X0, z0, Z], [X0, z1, Z], [X0, z1, -Zb]], [-1, 0, 0], [[-Zb / k, z0 / k], [Z / k, z0 / k], [Z / k, z1 / k], [-Zb / k, z1 / k]]);
    // 0.64.360: the wall's two ends take their miters: each face stops where wallEndCut says, the end face turns to match.
    if (!sq) {
      const XS = A0 - L / 2, XE = A1 - L / 2, nS = [-t, cs.hi - cs.lo], nE = [t, -(ce.hi - ce.lo)], un = v => { const m = Math.hypot(v[0], v[1]) || 1; return [v[0] / m, v[1] / m]; }, uS = un(nS), uE = un(nE);
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i], z = pos[i + 2];
        // 0.64.698: a half-thick piece's middle face (z 0) stops halfway between the two faces' ends.
        const f = (z + t / 2) / t;
        if (eq(x, XS)) { pos[i] = cs.lo + (cs.hi - cs.lo) * f - L / 2; if (nor[i] === -1) { nor[i] = uS[0]; nor[i + 2] = uS[1]; } }
        else if (eq(x, XE)) { pos[i] = ce.lo + (ce.hi - ce.lo) * f - L / 2; if (nor[i] === 1) { nor[i] = uE[0]; nor[i + 2] = uE[1]; } }
      }
    }
    P.push(...pos); N.push(...nor); U.push(...uvs);
  };
  rects.forEach(mesh);
  if (P.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, wm);
    // 0.64.665 (Ayden 2026-12-22, Tracy Argyle: "cant walk into the kitchen"): Walk bumps into a mesh's box, and one mesh
    // for the whole wall made its box fill every doorway. Walk takes the wall's own cells instead (walkSolids).
    m.userData.walkBoxes = rects.map(r => [r.a0 - L / 2, r.z0, r.zl, r.a1 - L / 2, r.z1, r.zh]);
    if (edges && !R3) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat3()));
    out.push(m);
  }
  if (HP.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(HP, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(HN, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(HU, 2));
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, opt.ceil); m.userData.noBounds = true; m.userData.wallHead = true; m.receiveShadow = true;
    out.push(m);
  }
  // 0.63.30: an arched opening fills the wall back in above its curve.
  fixtList().filter(f => f.wall === w.id && fixtHole(f) && only(f) && doorIsArch(f) && !(typeof houseSkip === 'function' && houseSkip(f))).forEach(f => out.push(archSpandrel3(f, L, t, wm)));
  return out;
}
// A flat piece (outline pts, holes) in a wall group's x/z, top at y, t thick (extruded down).
function flatSlab3(pts, holes, y, t, material) {
  const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, p.y)));
  holes.forEach(h => sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p.x, p.y)))));
  const me = new THREE.Mesh(extrudeUV3(new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.01, t), bevelEnabled: false, curveSegments: 1 }), material), material);
  me.rotation.x = Math.PI / 2; me.position.y = y;
  return me;
}
// A sink's faucet model at its own size: its base centred on the sink (0.64.5, not its box, which takes in the handle), its back 1/2" off the back of the top's cutout space
// (never past the wall), standing on the top. Null until the model is in.
// 0.64.462: a wall-mount faucet comes out of the wall behind the sink (its plate on the wall face), centred across the
// sink, its spout 2" over the rim (a vessel's) and at least 4" over the top. A free-standing or wall-mount sink (no
// countertop) has its faucet on its own back deck: k null, c { top } its rim.
function fixtFaucetMesh(f, k, c, selCol) {
  const fk = fixtFaucet(f), key = 'std:' + fk; modelLoad(key);
  const ms = modelSize(key); if (!ms) return null;
  const [mw, md, mh] = ms, mm = modelMesh(key, mw, mh, md, selCol); if (!mm) return null;
  // 0.64.505: the faucet's finish (f.fauColor, the metal finishes list), like a wall light's.
  if (f.fauColor && !selCol) modelTint(mm, f.fauColor, { metal: true });
  const bx = modelBaseX(key), x = f.w / 2 - (bx == null ? mw / 2 : bx);
  const vessel = k && k.mount === 'vessel', rimUp = vessel ? (+f.h || 0) + sinkLift(f) : 0;
  if (FAUCET_WALL(fk)) { mm.position.set(f.w / 2 - mw / 2, c.top + Math.max(4, rimUp + 2), 0.05); return mm; }
  if (!k) { mm.position.set(x, c.top, Math.max(0.25, Math.min(1.5, f.d * 0.08))); return mm; }
  // 0.64.527 (Ayden 2026-12-17, Covered Bridge scullery: "the faucet closer to the sink"): Faucet back from the sink
  // (f.fauBack) sets how far the middle of the faucet's base stands behind the sink's cutout; left blank it sits as before,
  // its back about 3" (2 3/4" past a top's cutout) behind the bowl, 1/2" off the wall at least.
  const bd = f.fauBack !== undefined && f.fauBack !== null && f.fauBack !== '' && isFinite(+f.fauBack) && typeof modelBaseD === 'function' ? modelBaseD(key) : null;
  if (bd) { const edge = k.open ? k.y0 : vessel ? k.sy0 : Math.min(k.sy0, k.y0 - 0.5); mm.position.set(x, c.top, Math.max(0.25, edge - Math.max(0, +f.fauBack) - (bd[0] + bd[1]) / 2)); return mm; }
  const back = k.open ? Math.max(0.5, k.y0 - 3) : vessel ? Math.max(0.5, k.sy0 - 2.25) : Math.max(0.5, Math.min(k.sy0, k.y0 - 0.5) - 2.25);
  mm.position.set(x, c.top, Math.max(0.5, back - 0.5));
  return mm;
}
// 0.63.48: Realistic glass for windows and glass doors is clear (a faint tint and a sharp reflection), so what is outside shows.
function fixtGlass3() { return fixtGlass3.m || (fixtGlass3.m = new THREE.MeshStandardMaterial({ color: 0x1b2328, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0, envMapIntensity: 0.6, depthWrite: false })); }
// 0.64.187 (Ayden 2026-12-03: "when im 3d viewing a kitchen i can see the connected rooms, just have that mostly be a
// walk file thing, maybe for 3d just black out the doorways"): the 3D view draws the open room alone (house.js houseOn),
// so a doorway into another room shows black past it, like an unlit hall, not the yard. Walk and walk files still draw
// the next room there. A plane just past the far face of the wall: the jambs and a shut door still show. Prints keep
// their own look (not the 3D view), and a doorway in an open side (hidden wall) has nothing round it to black out.
// 0.64.205 (Ayden 2026-12-04: "give me a way to make black hallways, like if you cant go through a door yet let me chose
// blacked opening"): Leads to (or Meets) › Blacked out (f.black) shows the doorway black everywhere it is drawn: the 3D
// view, Walk, walk files, prints, Photo render and Blender; Walk can't go through it (walk3d.js walkSolid).
const DOOR_BLACK = '__black';
function doorBlackSet(f, on) { if (on) { if (typeof doorLink === 'function') doorLink(f, ''); f.black = true; delete f.dead; } else delete f.black; }
function fixtBlackout3(v, f, w, grp, T, a0, a1, z0, z1) {
  if (w.hidden || walkStairF(f) || f.kind === 'window') return;
  if (!f.black && +f.dead > 0 && !(f.leadsTo && roomById(f.leadsTo))) { deadEnd3(f, w, grp, T, a0, a1, z0, z1); return; }
  if (!f.black) {
    if (typeof roomViewer === 'undefined' || v !== roomViewer || v.oneRoom) return;
    if (typeof WX === 'object' && WX.busy) return;
    // 0.64.487: Walk in the joined house goes on through to rooms not in it; a room shown alone keeps its doorways shut.
    if (typeof houseOn === 'function' && houseOn() && (v.walk || (typeof WALK === 'object' && (WALK.on || WALK.pending)))) return;
    if (!f.leadsTo || f.leadsTo === S.roomId || !roomById(f.leadsTo)) return;
    if (typeof HOUSE3 === 'object' && HOUSE3.M && HOUSE3.M[f.leadsTo]) return;
  }
  const r = roomById(S.roomId), d = r && doorWhere(r, f); if (!d) return;
  const m = fixtBlackout3.m || (fixtBlackout3.m = new THREE.MeshBasicMaterial({ color: 0x0a0a0a, side: THREE.DoubleSide }));
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(a1 - a0, z1 - z0), m);
  // The wall group's z runs through the wall from its -n face (0) to its +n face (T); the room is on the inn side.
  pl.position.set((a0 + a1) / 2, (z0 + z1) / 2, d.inn === 1 ? -0.05 : T + 0.05);
  pl.userData.doorBlack = f.id; pl.userData.noAO = true;
  grp.add(pl);
}
// 0.64.508 (Ayden 2026-12-17, Covered Bridge: the arched opening to the hall (ID-6.6) showed black, and the bath's open
// side to the next space (ID-2.6) ran into a grey backdrop: "nothing black through it"): Leads to › Dead-end hall
// (f.dead, how deep) draws a short closed hall past the opening, in the room's own wall paint, ceiling and floor: you
// see a hallway that carries on out of sight, not black or the yard. Its far wall stops Walk (doorBlack); everywhere the
// opening is drawn (3D view, Walk, walk files, Photo render) shows it. Same width and height as the opening.
const DOOR_DEAD = '__dead';
function deadEnd3(f, w, grp, T, a0, a1, z0, z1) {
  const r = roomById(S.roomId), d = r && doorWhere(r, f); if (!d) return;
  const L = Math.max(6, +f.dead), far = d.inn === 1 ? -1 : 1, zw = far > 0 ? T : 0, iw = a1 - a0, H = z1 - z0, b = 0.5;
  // 0.64.512: shadows from both faces (wallShadow3), and the side walls and ceiling run on over the far wall (L + b), so
  // no edge meets another edge to edge: a low sun came through those hairline cracks as a bright line in the hall.
  const sh = typeof wallShadow3 === 'function' ? wallShadow3 : m => m;
  const wl = sh(wallLook3(1, R3 ? realWall3(1) : flat3(cssVar('--wall3d')))), cl = sh(ceilLook3(R3 ? realCeil3() : flat3(cssVar('--wall3d')))), Lb = L + b;
  const fg = new THREE.PlaneGeometry(iw, L), fl = floorLook3(flat3('#b98d5f'), fg, iw, L);
  const add = (o, x, y, z) => { o.position.set(x, y, z); o.userData.noBounds = true; grp.add(o); return o; };
  // Side walls and the far wall (boards b thick just outside the opening), floor and ceiling.
  [a0 - b / 2, a1 + b / 2].forEach(x => add(box3(b, H + b, Lb, wl, 0, 0, 0), x, z0 + (H + b) / 2, zw + far * Lb / 2));
  add(box3(iw + 2 * b, H, b, wl, 0, 0, 0), (a0 + a1) / 2, z0 + H / 2, zw + far * (L + b / 2)).userData.doorBlack = f.id;
  const fm = new THREE.Mesh(fg, fl); fm.rotation.x = -Math.PI / 2; add(fm, (a0 + a1) / 2, z0 + 0.02, zw + far * L / 2);
  add(box3(iw + 2 * b, b, Lb, cl, 0, 0, 0), (a0 + a1) / 2, z1 + b / 2, zw + far * Lb / 2);
  // 0.64.673 (Ayden 2026-12-22, Tracy Argyle: "a slight hallway at the top of the stairs so it gives the illusion of
  // stuff up there"): Hall door (f.deadDoor 'L'/'R'): a closed door in that side wall near the hall's end, a room off it.
  // 0.64.677 (Ayden 2026-12-22, IMG_8565: "the door was right"): 'E' puts it in the far wall, facing the opening; Hall
  // door look (f.deadDoorLook 'stained') makes leaf and casing stained wood like the stairs (sts-stained); Hall light
  // (f.deadCan) a can in the hall's ceiling just inside the opening, as in the photo.
  const dk = f.deadDoor;
  if ((dk === 'L' || dk === 'R') && L >= 40 || dk === 'E' && iw >= 32) {
    // Stained: the room's stairs' wood and colors when it has stairs (0.64.683, grain and knots like them), else the stained style's.
    const sf = (S.fixtures || []).find(x => x.kind === 'stair'), st = typeof stairStyleOf === 'function' ? stairStyleOf(sf || { sty: 'sts-stained' }) : {};
    const wood = f.deadDoorLook === 'stained', ws = st.wood || 'knottyAlder', leaf = wood ? stsWood(ws, st.cTread || '#a68c68') : flat3('#f3f1ec'), cas = wood ? stsWood(ws, st.cTrim || '#9e8462') : flat3('#ffffff'), kn = flat3('#2b2b2b');
    const dh = Math.min(80, H - 2);
    if (dk === 'E') {
      const dw = Math.min(32, iw - 8), zf = zw + far * L, xc = (a0 + a1) / 2;   // leaf on the far wall's face, casing proud of it
      add(box3(dw, dh, 1.375, leaf, 0, 0, 0), xc, z0 + dh / 2, zf - far * 0.7);
      // Two raised panels (upper the taller), 4 1/2" stiles, rails 4 1/2" top and middle, 9" bottom; proud 3/8".
      const pw = dw - 9, ph = dh - 18, pu = ph * 0.58, pl = ph - pu, zp = zf - far * (0.7 + 0.69 + 0.19);
      add(box3(pw, pu, 0.375, leaf, 0, 0, 0), xc, z0 + dh - 4.5 - pu / 2, zp);
      add(box3(pw, pl, 0.375, leaf, 0, 0, 0), xc, z0 + 9 + pl / 2, zp);
      [-1, 1].forEach(e => add(box3(2.5, dh + 2.5, 0.75, cas, 0, 0, 0), xc + e * (dw / 2 + 1.25), z0 + (dh + 2.5) / 2, zf - far * 0.4));
      add(box3(dw + 5, 2.5, 0.75, cas, 0, 0, 0), xc, z0 + dh + 1.25, zf - far * 0.4);
      add(new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), kn), xc + dw / 2 - 3, z0 + 36, zf - far * 1.6);
    } else {
      const dw = Math.min(30, L - 10), x = dk === 'L' ? a0 : a1, s = dk === 'L' ? 1 : -1, zc = zw + far * (L - 6 - dw / 2);
      add(box3(1.375, dh, dw, leaf, 0, 0, 0), x + s * 0.7, z0 + dh / 2, zc);
      [-1, 1].forEach(e => add(box3(0.75, dh + 2.5, 2.5, cas, 0, 0, 0), x + s * 0.4, z0 + (dh + 2.5) / 2, zc + e * (dw / 2 + 1.25)));
      add(box3(0.75, 2.5, dw + 5, cas, 0, 0, 0), x + s * 0.4, z0 + dh + 1.25, zc);
      add(new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), kn), x + s * 1.6, z0 + 36, zc + far * (dw / 2 - 3));
    }
  }
  if (f.deadCan && L >= 12) {
    const m = deadEnd3.can || (deadEnd3.can = new THREE.MeshBasicMaterial({ color: 0xfffaf0 })), tr = deadEnd3.tr || (deadEnd3.tr = flat3('#ffffff'));
    const zc = zw + far * Math.min(18, L / 2), xc = (a0 + a1) / 2;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.3, 24), tr), lens = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.32, 24), m);
    add(ring, xc, z1 - 0.15, zc); add(lens, xc, z1 - 0.17, zc);
  }
}
// 0.64.505 (Ayden 2026-12-16, Covered Bridge scullery: "sink is wrong", ID-6.8 a white fireclay apron front sink): what a
// countertop sink is made of (f.sinkFin): stainless (the default), white or biscuit fireclay, black composite, copper.
const SINK_FINS = [{ v: '', l: 'Stainless' }, { v: 'fireclay', l: 'White fireclay', c: '#f4f3ee', r: 0.18 }, { v: 'biscuit', l: 'Biscuit fireclay', c: '#e9dfcc', r: 0.18 },
  { v: 'composite', l: 'Black composite', c: '#2b2b2d', r: 0.55 }, { v: 'copper', l: 'Copper', c: '#a8653e', r: 0.35, m: 0.8 }];
function sinkFinOf(f) { const v = f.sinkFin != null ? f.sinkFin : ((FIXT_LIB.find(x => x.id === f.lib) || {}).sinkFin || ''); return (v && SINK_FINS.find(x => x.v === v)) || null; }
function sinkFin3(f) {
  const d = sinkFinOf(f); if (!d || !d.c) return null;
  const c = sinkFin3.c || (sinkFin3.c = {}), k = d.v + (typeof R3 !== 'undefined' && R3 ? '|r' : '');
  if (!c[k]) { c[k] = flat3(d.c); if ('roughness' in c[k]) { c[k] = c[k].clone(); c[k].roughness = d.r; c[k].metalness = d.m || 0; } }
  return c[k];
}
// 0.64.528: only (a Set of fixture ids) draws just those, for a ghost option (view3d.js roomItems3); null = all of them.
function fixt3d(v, selCol, only) {
  const metal = flat3('#c3c7cc'), white = flat3('#f3f3f1'), dark = flat3('#3b3f44'), glass = R3 ? fixtGlass3() : flat3('#a8cfe6', 0.35), wood = flat3('#d9c3a0'), trim = flat3('#ffffff');
  fixtList().forEach(f => {
    if (only && !only.has(f.id)) return;
    const w = wall(f.wall); if (!w) return;
    // A joined doorway's casing and door are drawn once, by the other half (house.js).
    if (typeof houseSkip === 'function' && houseSkip(f)) return;
    // 0.64.123: a printed room alone leaves out doorways in its open sides (a hidden wall holding them): nothing to see.
    if (v.oneRoom && w.hidden && fixtHole(f)) return;
    // 0.64.123: a doorway, window or door in a wall hides with that wall (cutaway, wallCut3 / printCutaway).
    const cut = fixtHole(f) && v.wallCuts && v.wallCuts[f.wall];
    const sel = fixtSel(f.id), hot = sel ? flat3(selCol) : null, tag = o => { o.traverse(m => { if (m.isMesh) m.userData.fixtId = f.id; }); if (cut) o.userData.cut = cut; return o; };
    if (isStair(f)) { tag(stair3(v, f, w, hot)); return; }
    // 0.64.251: a window's covering, picked as the window, opened with it.
    const vc = winCover(f);
    if (vc && !(v.oneRoom && w.hidden)) { const cg = wallGroup(w, vc.side, vc.side === 1 ? vc.off : vc.off + vc.w); curtain3(vc, cg, hot); v.root.add(tag(cg)); }
    if (fixtHole(f)) {
      // In the wall: glass for a window, a closed slab for a door, and a thin casing on both faces.
      // 0.64.669: a doorway in an open side that a stair's closed wall stands in sits in that wall (stairDoorPlane).
      const sp = w.hidden && typeof stairDoorPlane === 'function' ? stairDoorPlane(f, w) : null;
      const grp = sp ? wallGroup(w, 1, 0, sp.dc - sp.T / 2 - w.thick / 2) : wallGroup(w, 1, 0, -w.thick), T = sp ? sp.T : w.thick, [a0, a1, z0, z1] = fixtInner(f), iw = a1 - a0, ih = z1 - z0, c = f.bare ? 0 : CASE;
      fixtBlackout3(v, f, w, grp, T, a0, a1, z0, z1);
      // 0.64.570: a Trim style's casing (ogee or fluted, header cap, rosettes, plinths, stool and apron; roomtrim.js), round
      // a model window or door too; it takes the place of the thin casing below.
      const tc = c && !doorIsArch(f) && typeof trimCasing3 === 'function' && trimCasing3(f, grp, T, a0, a1, z0, z1, hot);
      // An imported door or window model fills the opening, through the wall's thickness.
      const fm = fixtModelOf(f), md = fm && Math.max(fm.md || 0, T + 1), mm = md && modelMesh(fm.model, f.w, f.h, md, sel && selCol);
      // Walk can open a door: an opened (or opening) door draws as a plain leaf on its hinge instead of the model.
      const ajar = doorHasLeaf(f) && typeof doorAjar === 'function' && doorAjar(typeof doorKey === 'function' ? doorKey(f) : f.id) > 0;
      if (mm && !ajar && !f.dtype) { mm.position.set(f.off, f.elev, (T - md) / 2); grp.add(mm); v.root.add(tag(grp)); return; }
      if (f.kind === 'window') grp.add(box3(iw, ih, 0.25, hot ? flat3(selCol, 0.35) : glass, (a0 + a1) / 2, (z0 + z1) / 2, T / 2, false));
      if (doorHasLeaf(f)) doorLeaves3(f, grp, T, a0, a1, z0, z1, { wood, glass, dark, hot, selCol: sel && selCol, cab: roomDoorStyle(f) === 'cabinet' ? (nearCabDoorMat3(f) || flat3((typeof pickColor === 'function' && pickColor(texPickOf('doors'))) || '#e8e4da')) : null });
      if (doorIsArch(f)) { archCasing3(f, grp, T, hot || trim); v.root.add(tag(grp)); return; }
      if (tc) { v.root.add(tag(grp)); return; }
      if (c) [-0.25, T + 0.25].forEach(zc => {
        grp.add(box3(c, f.h - (z0 - f.elev), 0.5, hot || trim, f.off + c / 2, z0 + (f.h - (z0 - f.elev)) / 2, zc));
        grp.add(box3(c, f.h - (z0 - f.elev), 0.5, hot || trim, f.off + f.w - c / 2, z0 + (f.h - (z0 - f.elev)) / 2, zc));
        grp.add(box3(iw, c, 0.5, hot || trim, (a0 + a1) / 2, z1 + c / 2, zc));
        if (z0 > f.elev) grp.add(box3(iw, c, 0.5, hot || trim, (a0 + a1) / 2, f.elev + c / 2, zc));
      });
      v.root.add(tag(grp)); return;
    }
    const grp = wallGroup(w, f.side, f.side === 1 ? f.off : f.off + f.w, fixtShift(f));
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
      // 0.64.462: a vessel stands on the top. Its SketchUp origin is the top's surface, so a bowl set partly down into the
      // top (Vessel 14) keeps that much of it under the surface.
      if (mm && k.mount === 'vessel') {
        const g = modelGeo[fm.model], b = g && g.box, sink = b && b[2] < 0 && b[5] > b[2] ? -b[2] / (b[5] - b[2]) * f.h : 0;
        mm.position.set(0, c.top - sink + sinkLift(f), k.sy0); grp.add(mm); v.root.add(tag(grp)); return;
      }
      if (k.mount === 'vessel') { grp.add(flatSlab3(L2(roundRectPts(f.off, k.sy0, f.off + f.w, k.sy1, k.rim.r, k.rim.oval)), [], c.top + f.h + sinkLift(f), f.h, hot || white)); v.root.add(tag(grp)); return; }
      if (mm) {
        // 0.64.505 (Ayden 2026-12-16, Covered Bridge scullery "sink is wrong"): a sink model takes the sink's finish
        // (Sink made of: white fireclay ...), not the stainless of its SketchUp file.
        const fin = !sel && sinkFinOf(f); if (fin && fin.c) modelTint(mm, fin.c, { glaze: true, rough: fin.r });
        mm.position.set(0, (under ? c.top - c.thick : c.top + 0.15) - f.h + sinkLift(f), k.sy0); grp.add(mm);
        // 0.64.339 (Ayden 2026-12-11, Argil kitchen: "tops arent right near the sink"): an apron sink's notch is the sink's
        // full width (0.64.234), but a model's rim can be narrower than its apron (the built-in Farmhouse narrows 1.6"
        // each side toward the back, its side walls open on top), which left a strip of the cabinet showing down each
        // side. The rim is drawn as a ledge round the notch (2 1/2" on the sides, 1" back and front), just under the
        // model's own rim, so the top always meets the sink.
        if (k.open) { const rim = 1, rimS = Math.min(2.5, k.w / 8), rt = c.top - c.thick + sinkLift(f) - 0.02, mat = hot || white;
          grp.add(flatSlab3(L2(apronNotchPts(k.x0 - 0.1, k.y0 - 0.1, k.x1 + 0.1, k.y1, k.r + 0.1)), [L2(roundRectPts(k.x0 + rimS, k.y0 + rim, k.x1 - rimS, k.y1 - rim, Math.max(0, k.r - rim * 0.5), false))], rt, 0.5, mat)); }
        v.root.add(tag(grp)); return;
      }
      // A cooktop: black glass on the top over its cutout, with its burner box hanging under it.
      if (f.cooktop) {
        grp.add(box3(f.w, 0.25, k.sy1 - k.sy0, hot || dark, f.w / 2, c.top + 0.125, (k.sy0 + k.sy1) / 2));
        grp.add(box3(k.w, Math.max(1, f.h - 0.5), k.y1 - k.y0, hot || metal, lx((k.x0 + k.x1) / 2), c.top - c.thick - Math.max(1, f.h - 0.5) / 2, (k.y0 + k.y1) / 2));
        v.root.add(tag(grp)); return;
      }
      const steel = hot || sinkFin3(f) || metal, wallT = 0.06, lift = sinkLift(f), bowlTop = (under ? c.top - c.thick : c.top) + lift;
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
    // 0.64.196: a panel set back between frameless inset cabinets (apFrontFit) has the box stop behind it.
    if (f.panels && PANEL_KINDS.includes(f.kind)) { const pc = typeof fixtPanelCab === 'function' && fixtPanelCab(f), bd = pc && pc.outset < (f.outset || 0) + f.d - 0.01 ? Math.max(0.5, pc.outset - (f.outset || 0) - 0.05) : Math.max(0.5, f.d - 0.25); grp.add(box3(f.w - 0.1, f.h - 0.1, bd, hot || metal, f.w / 2, f.elev + f.h / 2, bd / 2)); v.root.add(tag(grp)); return; }
    // 0.64.381: a decorative part in the finish of the cabinet it is on (decor.js); a plain box until its model is in.
    if (f.kind === 'mirror' && typeof mirror3 === 'function') { mirror3(f, grp, hot); v.root.add(tag(grp)); return; }
    if (f.kind === 'decor') { if (!(typeof decor3 === 'function' && decor3(f, grp, hot))) grp.add(box3(f.w, f.h, f.d, hot || flat3('#c8a77e'), f.w / 2, f.elev + f.h / 2, Math.max(0, +f.out || 0) + f.d / 2)); v.root.add(tag(grp)); return; }
    const fm = fixtModelOf(f), mm = fm && modelMesh(fm.model, f.w, f.h, f.d, sel && selCol);
    if (mm && (f.kind === 'walllight' || f.kind === 'trim') && f.color && !sel) modelTint(mm, f.color, f.kind === 'trim' ? { metal: true } : undefined);
    // 0.64.505: a tub's model (grey in its SketchUp file) is glazed white porcelain, or the tub's own color.
    if (mm && f.kind === 'tub' && !sel) modelTint(mm, f.color || '#f4f3ee', { glaze: true, rough: 0.18 });
    // 0.64.477: a wall light's bulbs glow in Realistic (lights.js wallBulbs3), on its switch.
    if (mm && f.kind === 'walllight' && !sel && typeof R3 !== 'undefined' && R3 && typeof wallBulbs3 === 'function') wallBulbs3(mm, f);
    // 0.64.487: a wall light's own body casts no shadow (its lamp sits in it and would be shut in); it still takes the room's.
    if (mm && f.kind === 'walllight') mm.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    if (mm && fixtFurn(f) && !sel && !+f.turn && typeof furnFinish === 'function') furnFinish(mm, f, f.w, f.d);
    // 0.64.462: a pedestal or wall-mount sink carries its faucet on its back deck (or on the wall over it).
    const bfau = fixtDef(f).basin && fixtFaucet(f) !== 'none' && fixtFaucetMesh(f, null, { top: (+f.elev || 0) + f.h }, sel && selCol);
    if (bfau) grp.add(bfau);
    if (mm && fixtFurn(f) && +f.turn) { grp.add(furnTurn3(f, fm, sel && selCol)); v.root.add(tag(grp)); return; }
    if (mm) { mm.position.set(0, f.elev, 0); grp.add(mm); v.root.add(tag(grp)); return; }
    // 0.62.6: a wall oven: stainless, a control strip on top, then one or two doors, each with a dark window and a bar.
    // 0.64.228 (Ayden 2026-12-04, Covered Bridge scullery: "we need a double stack oven appliance cause ours isnt good
    // enough"): a real built-in look: brushed stainless trim round the opening, a black glass control panel with a
    // display, and each door black glass with a stainless band on top carrying a round bar handle on two posts.
    if (f.kind === 'oven') { oven3(f, grp, hot); v.root.add(tag(grp)); return; }
    if (f.kind === 'mwdrawer') { mwDrawer3(f, grp, hot); v.root.add(tag(grp)); return; }
    if (f.kind === 'curtain') { curtain3(f, grp, hot); v.root.add(tag(grp)); return; }
    if (f.kind === 'rail') { rail3(f, grp, hot); v.root.add(tag(grp)); return; }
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
  basin: '<path d="M4 7h12l-2 4H6z"/><path d="M9 11v6h2v-6M10 7V3.5h3"/>',
  wsink: '<path d="M3 3v14M5 7h11l-2 4H7z"/><path d="M10 7V4h2"/>',
  door: '<path d="M4 17V3h9v14"/><circle cx="11" cy="10.5" r=".8"/><path d="M2.5 17h15"/>',
  opening: '<path d="M4 17V3h12v14M2.5 17h3M14.5 17h3"/>',
  window: '<rect x="3.5" y="3.5" width="13" height="13"/><path d="M10 3.5v13M3.5 10h13"/>',
  fridge: '<rect x="5" y="2" width="10" height="16" rx="1"/><path d="M5 8h10M7 4v2.5M7 10v4"/>',
  ucfridge: '<rect x="4" y="6" width="12" height="12" rx="1"/><rect x="6" y="8.5" width="8" height="7"/><path d="M2.5 6h15"/>',
  dw: '<rect x="4" y="6" width="12" height="12" rx="1"/><path d="M4 9h12M7 11h6M2.5 6h15"/>',
  range: '<rect x="4" y="5" width="12" height="13" rx="1"/><path d="M4 8h12"/><rect x="6" y="10" width="8" height="5"/>',
  washer: '<rect x="4" y="3" width="12" height="15" rx="1"/><path d="M4 6h12"/><circle cx="10" cy="11.5" r="3.6"/>',
  mirror: '<rect x="5" y="2.5" width="10" height="15" rx="3"/><path d="M8 7.5l3-3M8 11l5.5-5.5"/>',
  walllight: '<rect x="3" y="5" width="2.5" height="10" rx="1"/><path d="M5.5 10h3.5"/><path d="M9 6.5h6l-1.5 6h-3z"/>',
  tub: '<path d="M2.5 9h15v2a5 5 0 0 1-5 5h-5a5 5 0 0 1-5-5z"/><path d="M5 9V5a2 2 0 0 1 4 0"/><path d="M6 16l-1 2M14 16l1 2"/>',
  trim: '<path d="M4 3h5v5"/><path d="M6 8h6l-1 2H7z"/><path d="M7.5 12v1M9.5 12v2M11 12v1"/><path d="M14 4v13"/>',
  model: '<path d="M10 2.5l6.5 3.7v7.6L10 17.5l-6.5-3.7V6.2z"/><path d="M3.5 6.2L10 10l6.5-3.8M10 10v7.5"/>',
  hood: '<path d="M8 2.5h4v6l5 5v2H3v-2l5-5z"/><path d="M3 15.5h14"/>',
  mw: '<rect x="2.5" y="5" width="15" height="10" rx="1"/><rect x="4.5" y="7" width="8.5" height="6"/><path d="M15.2 7.5v5"/>',
  stair: '<path d="M2.5 17.5h4v-4h4v-4h4v-4h3"/><path d="M2.5 17.5V13"/>',
  curtain: '<path d="M2.5 3.5h15"/><path d="M4 3.5v13c1-.8 2-.8 3 0V3.5M13 3.5v13c1-.8 2-.8 3 0V3.5"/>',
  decor: '<path d="M5 3h10v3.5c0 1.6-1.5 2-3 2.6-2.2.9-3.2 2.6-3.2 4.9V17H5z"/><path d="M15 6.5v2"/>',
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
    ${isCookSurface(f) && typeof hoodAddOver === 'function' ? `<div class="row-actions"><button class="btn primary" data-act="hood-add" data-id="${id}">${icon('plus')}Add a wood hood over it</button></div>` : ''}
    <div class="row-actions">${fixtSink(f) ? '' : `<button class="btn" data-act="fixt-flip" data-id="${id}">${icon('flip')}${doorHasLeaf(f) && !['pocket', 'bypass'].includes(doorType(f)) ? (doorType(f) === 'barn' ? 'Hang on the other side' : 'Swing to the other side') : fixtHole(f) ? 'Other side' : 'Flip'}</button>`}${PANEL_KINDS.includes(f.kind) ? `<button class="btn${f.panels ? ' on' : ''}" data-act="fixt-panels" data-id="${id}" aria-pressed="${!!f.panels}" title="Panel fronts in the room's door style, cut from the Finish">${icon('door')}Panel fronts${f.panels ? ' on' : ''}</button>` : ''}<button class="btn" data-act="fixt-dup" data-id="${id}">${icon('copy')}Duplicate</button><button class="btn danger" data-act="fixt-del" data-id="${id}">${icon('trash')}Delete</button></div>${f.model && modelItem(f.lib) ? `<div class="row-actions"><button class="btn sm" data-act="fixt-unlib" data-id="${id}" title="Takes this model out of the Imported models list. Ones already in jobs stay.">${icon('trash')}Remove from Imported models</button></div>` : ''}
    <div class="sizeline">${fixtHole(f) && !f.bare ? 'With casing: ' : ''}${fmtLen(f.w, 1)} wide × ${fmtLen(f.h, 1)} high${f.d ? ` × ${fmtLen(f.d, 1)} deep` : ''}</div>
    <div class="note">${w ? esc(wallName(w)) : ''}${fixtSink(f) ? ' · sits in the countertop' : fixtUnder(f) ? ' · the countertop runs over it' : fixtHole(f) ? ' · cabinets stay out of it where they would overlap' : fixtFurn(f) ? ' · furniture, just to look at: not priced, not on elevations; Room tab › Furniture turns it off' : fixtLoose(f) ? ' · just to look at, cabinets can go over it' : fixtHung(f) ? ' · on the wall, wall cabinets stay out of its space' : ' · cabinets stay out of its space'}. Not on the cut list.</div></div>
  ${f.kind === 'window' ? winCoverProps(f) : ''}
  <div class="psec box">${secHead('ruler', 'Size and position', 'teal')}
    <div class="grid2">${f.kind === 'decor' ? '' : fld('Width', R, 'w', f.w, 'len')}${f.kind === 'decor' ? '' : fixtSink(f) ? fld('Front to back', R, 'd', f.d, 'len') : fld('Height', R, 'h', f.h, 'len')}${fixtSink(f) && !f.cooktop ? fld('Height', R, 'h', f.h, 'len') + fld('Elevation', R, 'selev', sinkElev(f), 'len') : ''}${fixtFloor(f) && f.kind !== 'decor' ? fld('Depth', R, 'd', f.d, 'len') : ''}${fixtLoose(f) || fixtHung(f) ? fld('Elevation', R, 'elev', f.elev || 0, 'len') : ''}${fixtHole(f) ? fld(f.kind === 'window' ? 'Bottom of casing' : 'Elevation', R, 'elev', f.elev, 'len') : ''}${fixtHasOut(f) && f.kind !== 'decor' ? fld('Outset', R, 'outset', +f.outset || 0, 'len') : ''}${fixtFurn(f) && typeof FURN_TURNS !== 'undefined' ? fld('Faces', R, 'turn', +f.turn || 0, 'selnum', { options: FURN_TURNS.some(o => o.v === (+f.turn || 0)) ? FURN_TURNS : [...FURN_TURNS, { v: +f.turn, l: `Turned ${+f.turn}°` }] }) + fld('Turn (degrees)', R, 'turn', +f.turn || 0, 'num') + fld('Wood', R, 'tex', f.tex || '', 'select', { options: (o => o.some(x => x.v === (f.tex || '')) ? o : [...o, { v: f.tex, l: furnWoodName(f.tex) }])(FURN_WOODS()) }) + fld(f.tex ? 'Stain' : 'Color', R, 'color', f.color || '', 'select', { options: FURN_COLORS }) : ''}${fld(from, R, 'off', f.off, 'len')}${w ? fld('To the wall end', R, 'toEnd', r3(L - f.off - f.w), 'len') : ''}</div>
    ${doorType(f) ? `<div class="grid2">${fld('Door type', R, 'dtype', doorType(f), 'select', { options: ROOM_DOOR_TYPES.map(({ v, l }) => ({ v, l })) })}${(o => o ? fld(o.label, R, 'swing', doorSideVal(f), 'select', { options: o.options }) : '')(doorSideOpts(f))}${doorIsArch(f) ? fld('Arch rise', R, 'rise', r3(archRise(f)), 'len') : ''}${roomDoorStyleOpts(f).length ? fld('Door style', R, 'dstyle', roomDoorStyle(f), 'select', { options: roomDoorStyleOpts(f) }) : ''}${roomDoorStyle(f) === 'cabinet' ? (mc => fld('Faces like', R, 'likeCab', f.likeCab || '', 'select', { options: [{ v: '', l: `Nearest cabinet${mc && !f.likeCab ? ` (${LBL[mc.id] || ''} ${mc.name})` : ''}` }, ...S.cabinets.filter(c => !c.autoOf && !c.made && (computeFronts(c) || []).some(x => x.type === 'door')).map(c => ({ v: c.id, l: `${LBL[c.id] || ''} ${c.name}` }))] }))(typeof doorMatchCab === 'function' ? doorMatchCab(f) : null) + fld('Panels (all doors)', R, 'pnl', f.pnl || '', 'select', { options: [{ v: '', l: 'Same as the cabinet' }, ...PANEL_SWAPS.filter(p => p.v && p.v !== 'solid').map(p => ({ v: p.v, l: p.l }))] }) : ''}${['single', 'double', 'french'].includes(doorType(f)) && doorHasLeaf(f) ? fld('Leaves out from the wall', R, 'leafOut', +f.leafOut || 0, 'len') : ''}</div>${roomDoorStyle(f) === 'cabinet' && ['single', 'double'].includes(doorType(f)) && typeof wtLeafProps === 'function' ? wtLeafProps(f) : ''}` : ''}
    ${(f.kind === 'door' || f.kind === 'opening') ? `<div title="Blacked out: a hallway you can't go through yet. The opening shows black past the wall in the 3D view, Walk and walk files, and Walk stops there.">${fld('Leads to', R, 'leadsTo', f.black ? DOOR_BLACK : roomById(f.leadsTo) ? f.leadsTo : +f.dead > 0 ? DOOR_DEAD : '', 'select', { options: [{ v: '', l: 'Nowhere (open to outside)' }, { v: DOOR_BLACK, l: "Blacked out (can't go through yet)" }, { v: DOOR_DEAD, l: 'Dead-end hall (a short hallway past it)' }, ...S.rooms.filter(r => r.id !== S.roomId).map(r => ({ v: r.id, l: r.name }))], wide: true })}${+f.dead > 0 && !f.black && !roomById(f.leadsTo) ? fld('Hall depth', R, 'dead', f.dead, 'len') + fld('Hall door', R, 'deadDoor', f.deadDoor || '', 'select', { options: [{ v: '', l: 'None' }, { v: 'L', l: 'Left side' }, { v: 'R', l: 'Right side' }, { v: 'E', l: 'At the end' }] }) + (f.deadDoor ? fld('Hall door look', R, 'deadDoorLook', f.deadDoorLook || '', 'select', { options: [{ v: '', l: 'Painted white' }, { v: 'stained', l: 'Stained wood' }] }) : '') + fld('Hall light', R, 'deadCan', f.deadCan ? '1' : '', 'select', { options: [{ v: '', l: 'None' }, { v: '1', l: 'Can in the ceiling' }] }) : ''}</div>` : ''}
    ${(f.kind === 'door' || f.kind === 'opening') && roomById(f.leadsTo) && typeof doorMeetOpts === 'function' ? `<div title="Which doorway of ${esc(roomById(f.leadsTo).name)} this one is: the two rooms are put together there. Pick a new one to add a doorway like this one in the middle of that wall (slide it to the right spot in that room).">${fld('Meets', R, 'leadsDoor', f.leadsDoor && (roomById(f.leadsTo).fixtures || []).some(g => g.id === f.leadsDoor) ? f.leadsDoor : '', 'select', { options: doorMeetOpts(f), wide: true })}</div>` : ''}
    ${(f.kind === 'door' || f.kind === 'opening') && roomById(f.leadsTo) && f.leadsDoor ? `<div title="Joined: the rooms stand side by side here as one house (shared wall, Walk goes straight through). Hallway: one house with a hallway between the two doorways, so the rooms never stand in each other (use it when the rooms weren't drawn exactly together). See through: the doorways line up and you see into the next room through the opening, but the rooms stay apart (their own walls and floors, nothing else of the other room shows; Walk steps you through). Apart: rooms that aren't really next to each other (Walk jumps).">${fld('The rooms', R, 'join', f.join === 'see' || f.join === 'hall' ? f.join : f.join === false ? 'off' : 'join', 'select', { options: [{ v: 'join', l: 'Joined: one house' }, { v: 'hall', l: 'Hallway between them' }, { v: 'see', l: 'See through the doorway only' }, { v: 'off', l: 'Apart (Walk jumps)' }], wide: true })}</div>${typeof hallProps === 'function' ? hallProps(f, R) : ''}` : ''}
    ${f.kind === 'curtain' ? curtainProps(f, R) : ''}${f.kind === 'rail' ? railProps(f, R) : ''}${f.kind === 'mirror' && typeof mirrorProps === 'function' ? mirrorProps(f, R) : ''}${f.kind === 'trim' ? `<div class="grid2">${fld('Metal finish', R, 'color', f.color || '', 'select', { options: LIGHT_METALS })}${fld('Height off floor', R, 'elev', f.elev || 0, 'len')}</div>` : ''}${f.kind === 'walllight' ? `<div class="grid2">${fld('Metal finish', R, 'color', f.color || '', 'select', { options: LIGHT_METALS })}${typeof lightGroupOpts === 'function' ? fld('Switch', 'lgfix:' + f.id, 'grp', lightGroupOfFix(f), 'select', { options: lightGroupOpts() }) : ''}</div><div class="note">Lit in Realistic, Walk, walk files and Photo at the room's ceiling light Strength and Color.</div>` : ''}${f.kind === 'decor' && typeof decorProps === 'function' ? decorProps(f, R) : ''}
    ${fixtSink(f) ? fld('Bowls', R, 'bowls', f.bowls || 1, 'selnum', { options: [{ v: 1, l: 'Single bowl' }, { v: 2, l: 'Double bowl' }, { v: 3, l: 'Triple bowl' }] }) : ''}
    ${fixtSink(f) && !f.cooktop ? fld('Sink made of', R, 'sinkFin', f.sinkFin || '', 'select', { options: SINK_FINS.map(({ v, l }) => ({ v, l })) }) : ''}
    ${(fixtSink(f) && !f.cooktop) || fixtDef(f).basin ? fld('Faucet', R, 'faucet', fixtFaucet(f), 'select', { options: FAUCETS.map(([v, l]) => ({ v, l })), wide: true }) + (fixtFaucet(f) !== 'none' ? fld('Faucet finish', R, 'fauColor', f.fauColor || '', 'select', { options: LIGHT_METALS }) + (fixtSink(f) && !FAUCET_WALL(fixtFaucet(f)) ? fld('Faucet back from the sink', R, 'fauBack', f.fauBack ?? '', 'len', { blank: true, ph: 'auto' }) : '') : '') : ''}
    ${fixtSink(f) ? `<div class="row-actions"><button class="btn sm" data-act="fixt-center" data-id="${id}">${icon('ends')}Center on the cabinet under it</button>${!f.cooktop && windowNear(f.wall, f.off + f.w / 2) ? `<button class="btn sm" data-act="fixt-win" data-id="${id}" title="Move the sink's cabinet so it is centered on the window, and the sink in it">${icon('window')}On the window, with its cabinet</button><button class="btn sm" data-act="fixt-winsink" data-id="${id}" title="Center only the sink on the window, inside its cabinet">${icon('window')}On the window, sink only</button>` : ''}</div>` : ''}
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
    <div class="note">${k.mount === 'under' ? 'Rim glued under the top; the cutout follows the bowl.' : k.mount === 'drop' ? 'Rim sits on the top; the cutout is inside the rim.' : k.mount === 'vessel' ? 'The bowl stands on the top; only its drain hole is cut.' : 'The apron shows at the front; the top is notched for it.'} Always check the sink's own template.</div>
    ${own ? `<div class="row-actions"><button class="btn sm" data-act="fixt-cutreset" data-id="${f.id}">${icon('undo')}Back to the sink's sizes</button></div>` : ''}</div>`;
}
function fixtAct(a, id) {
  const f = fixtById(id);
  switch (a) {
    case 'fixt-pick': ui.libOpen = false; placeMode(ui.placing === 'fixt:' + id ? null : 'fixt:' + id); return true;
    case 'fixt-unlib': if (f && f.lib) removeModels([f.lib]); return true;
    // 0.64.459 Appliances tab: add a preset to the tab's wall, or swap the picked appliance for another in its category.
    case 'fixt-add': { const w = typeof applWall === 'function' && applWall(); if (!w) { flash('Draw a wall first.'); return true; } fixtAddOnWall(id, w.id, ui.wallPickAt && ui.wallPickAt.wid === w.id ? ui.wallPickAt.a : NaN); return true; }
    case 'fixt-swap': { const [fid, pid] = id.split('|'); fixtSwap(fid, pid); return true; }
    case 'fixt-del': ui.sel = null; mutate(() => { if (isStair(f)) stairDel(f); S.fixtures = (S.fixtures || []).filter(x => x.id !== id); }); return true;
    case 'fixt-flip': if (f) mutate(() => { f.side = -f.side; }); return true;
    // 0.64.249: a curtain or blind opens and closes like a cabinet's doors (the job stays as drawn).
    case 'fixt-open': if (f) fixtToggle(f); return true;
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
      const c = sinkCabOf(f);
      if (!c) { flash('There is no base cabinet under the sink.'); return true; }
      mutate(() => { f.off = r3(c.off + (c.w - f.w) / 2); }); return true;
    }
    // 0.64.721: center the sink on the window over it, with its cabinet (fixt-win) or by itself in its cabinet (fixt-winsink).
    case 'fixt-win': case 'fixt-winsink': { if (!f) return true; let msg = ''; mutate(() => { msg = sinkToWindow(f, a === 'fixt-win'); }); if (msg) flash(msg); return true; }
  }
  return false;
}
/* 0.64.721 (Ayden 2026-12-28, his dad: "center in window options on sinks"): a sink, and the cabinet it sits in,
   centered on the window over it in one click, as a sink run is laid out from the window. Offered on the sink (item
   bar Window / Sink only, its panel) and on its cabinet (the window button by Center). Off along the wall is the same for
   a window and a sink, whatever side each is on. */
// The base cabinet sink f sits in (its middle over the cabinet), or null.
function sinkCabOf(f) {
  const m = f.off + f.w / 2;
  return S.cabinets.find(k => k.wall === f.wall && k.side === f.side && k.cat !== 'Wall' && !k.autoOf && m >= k.off - 0.01 && m <= k.off + k.w + 0.01) || null;
}
// The sinks standing in cabinet c.
const sinksOfCab = c => fixtList().filter(f => fixtSink(f) && !f.cooktop && sinkCabOf(f) === c);
// The window to center on, for a spot `mid` along wall wid: the one over it, else the nearest within 4' of it, or null.
function windowNear(wid, mid) {
  const ws = fixtList().filter(f => f.kind === 'window' && f.wall === wid && f.w > 0); if (!ws.length) return null;
  const over = ws.find(f => mid >= f.off - 0.01 && mid <= f.off + f.w + 0.01); if (over) return over;
  const d = f => Math.min(Math.abs(mid - f.off), Math.abs(mid - f.off - f.w)), best = ws.reduce((a, b) => d(b) < d(a) ? b : a);
  return d(best) <= 48 ? best : null;
}
// Centers sink f on its window: with its cabinet (and anything picked with it) or, sinkOnly, the sink alone inside its
// cabinet (as far as the cabinet lets it go). '' or what to tell.
function sinkToWindow(f, withCab) {
  const win = windowNear(f.wall, f.off + f.w / 2); if (!win) return 'There is no window on this wall near the sink.';
  const mid = win.off + win.w / 2, c = sinkCabOf(f);
  if (withCab && c) {
    const sinks = sinksOfCab(c), rel = sinks.map(s => s.off - c.off), was = c.off;
    // The cabinet's middle goes under the window's (a two-bowl sink is centered in it), then the sink is centered in it.
    const r = moveSetBy(c, mid - (c.off + c.w / 2)), moved = c.off - was;
    sinks.forEach((s, i) => { s.off = r3(c.off + rel[i]); });
    f.off = r3(c.off + (c.w - f.w) / 2);
    if (Math.abs(c.off + c.w / 2 - mid) > 0.01) {
      // Blocked part way: the sink goes the rest of the way inside the cabinet, as far as it fits.
      f.off = r3(Math.max(c.off, Math.min(c.off + c.w - f.w, mid - f.w / 2)));
      return r.free ? `Another cabinet is in the way: the cabinet moved ${fmtLen(Math.abs(moved), 1)}" and the sink went the rest of the way it could.` : moveNote(c, r);
    }
    return '';
  }
  const lo = c ? c.off : -Infinity, hi = c ? c.off + c.w - f.w : Infinity, to = r3(Math.max(lo, Math.min(hi, mid - f.w / 2)));
  f.off = to;
  return Math.abs(to + f.w / 2 - mid) > 0.01 ? `The sink is as near the window's middle as its cabinet lets it go; use Window to move the cabinet too.` : '';
}
// Countertop runs bridge over dishwashers and under-counter fridges.
const fixtUnderList = () => fixtList().filter(fixtUnder).map(f => ({ id: f.id, wall: f.wall, side: f.side, off: f.off, w: f.w, d: f.d, bridge: true }));
// A countertop run stops flush against a fridge, range or washer.
const fixtBlocksEnd = (r, at, dir) => fixtList().some(f => fixtFloor(f) && !fixtUnder(f) && !fixtLoose(f) && f.wall === r.wall && f.side === r.side && f.elev < r.top - 0.01 && f.elev + f.h > r.bottom + 0.01 && Math.abs((dir < 0 ? f.off + f.w : f.off) - at) < 0.5);

/* ---------- Curtains and blinds (0.64.210; open and close 0.64.249) ---------- */
// Ayden 2026-12-04 (Covered Bridge scullery, ID-6.8): a floral linen curtain at the window and a striped curtain panel
// under the apron sink in place of doors. { kind: 'curtain', w, h, elev, out (face from the wall), split ('pair' hangs
// open at the sides, 'one' covers the width), pw (each panel of a pair), pattern, color, color2, rod }. Look only.
// 0.64.249 (Ayden 2026-12-05: "it would be cool if i could open and close other items like the curtains, blinds, those
// curtains on the sink, we can make the movement system definable so i can just tell something what it is and it will
// gather where it starts and where it should end when opened"): each one is told what it is (f.move), and that says
// where it goes when it opens: a curtain gathers to its sides, a roller blind rolls up, a Roman shade folds up, slat
// blinds tilt open and stack at the top. f.drawn ('open' / 'shut') is how it is when the job opens; Open / Close (its
// item bar, O, a click in Walk) moves it like a cabinet door without changing the job, and the plan, elevation and
// print show it as it is now. The moving parts carry userData.open { kind: 'soft', ... } and userData.openId (the fixture), and softMove
// puts them at an open amount, in the app and in walk files.
const CURTAIN_PATTERNS = [{ v: 'plain', l: 'Plain linen' }, { v: 'stripe', l: 'Stripes' }, { v: 'ticking', l: 'Ticking stripe (thin)' }, { v: 'floral', l: 'Floral print' }, { v: 'check', l: 'Check' }];
const SOFT_MOVES = [
  { v: 'sides', l: 'Curtain pair: gathers to both sides' },
  { v: 'left', l: 'Curtain: gathers to the left' },
  { v: 'right', l: 'Curtain: gathers to the right' },
  { v: 'roll', l: 'Roller blind: rolls up into the top' },
  { v: 'roman', l: 'Roman shade: folds up to the top' },
  { v: 'slats', l: 'Slat blinds: tilt open and stack at the top' },
  { v: 'none', l: 'Stays put (does not open)' }];
const softUp = mv => mv === 'roll' || mv === 'roman' || mv === 'slats';
// What it is: picked, else from before 0.64.249: a window pair gathers to the sides, so does a cupboard curtain (a sink
// skirt), one panel gathers to the left.
function softMoveOf(f) { if (SOFT_MOVES.some(m => m.v === f.move)) return f.move; return f.split === 'pair' || f.lib === 'cu-cupboard' ? 'sides' : 'left'; }
const softMoves = f => f.kind === 'curtain' && softMoveOf(f) !== 'none';
// Drawn open or shut. Before 0.64.249 a window pair was drawn open at the sides and everything else shut.
const softStartsOpen = f => f.drawn ? f.drawn === 'open' : f.split === 'pair';
// How it is now: Open / Close since the job opened, else how it starts.
// 0.64.251 (Ayden 2026-12-05: "doesnt seem to change on elevation view"): the open state was only set up when the 3D
// view was built, so with the plan or elevation open Open it toggled from the wrong state and the drawing kept its
// start. softSeed sets it up wherever the curtain is first used (and again when When the job opens changes).
const softSeen = {};
function softSeed(f) {
  if (typeof ui !== 'object' || !ui.open || !softMoves(f)) return;
  const st = softStartsOpen(f) ? 1 : 0; if (softSeen[f.id] === st) return;
  softSeen[f.id] = st; if (st) ui.open[f.id] = ui.open[f.id] || 1; else delete ui.open[f.id];
  if (typeof openT === 'object') openT[f.id] = st;
}
const softOpenNow = f => { if (!softMoves(f) || typeof ui !== 'object' || !ui.open) return softStartsOpen(f); softSeed(f); return !!ui.open[f.id]; };
// Open it / Close it (item panel, view bar, O, a double-click on it in the plan, elevation or 3D, a click in Walk).
// A window opens or closes its covering.
function softToggle(f) { if (f && f.kind === 'window') f = winCover(f); if (!f || !softMoves(f)) return false; softSeed(f); setOpen([f.id]); return true; }
// 0.64.514 (Ayden 2026-12-17, Covered Bridge: "walkthrough cab will not open with the open cabinet button"): a door in a
// doorway (any room door with a leaf, the cabinet-faced walk-through too) opened only by a tap in Walk; the Open button,
// O and a double-click in 3D knew cabinets and curtains only. One open for every picked fixture: curtains and blinds
// (softToggle), else the door's leaves (doorToggle, walk3d.js; the 3D view's open animation swings them outside Walk).
const fixtDoorKey = f => f && (f.kind === 'door' || f.kind === 'opening') && typeof fixtLeafKey === 'function' ? fixtLeafKey(f) : null;
function fixtOpenNow(f) { const k = fixtDoorKey(f); return k ? !!DOORS.goal[k] : softOpenNow(f && f.kind === 'window' ? winCover(f) : f); }
function fixtToggle(f) {
  if (softToggle(f)) return true;
  const k = fixtDoorKey(f); if (!k) return false;
  doorToggle(k); if (ui.tab === 'room' && typeof renderOpenState === 'function') renderOpenState();
  return true;
}
// 0.64.251 (Ayden 2026-12-05: "i think you should make it an option on the window itself", "so its easy to click easy
// to add"): a window's Covering (f.cover = what it is, as SOFT_MOVES; coverDrawn, coverPattern, coverColor, coverColor2,
// coverRod) hangs curtains over it or a blind on it. It is drawn, picked and opened as part of the window: this is the
// curtain it stands for (id <window>-cover, the open state's key), sized from the window: curtains 4" past the casing
// each side and above, 4" below the sill; blinds over the casing.
let winCoverMemo = null; // set while a room's door limits are worked out (openSolve, build.js): one answer per window
function winCover(f) {
  if (winCoverMemo && f && winCoverMemo.has(f)) return winCoverMemo.get(f);
  const vc = winCoverOf(f); if (winCoverMemo && f) winCoverMemo.set(f, vc); return vc;
}
function winCoverOf(f) {
  if (!f || f.kind !== 'window' || !f.cover || f.cover === 'none' || !SOFT_MOVES.some(m => m.v === f.cover)) return null;
  const up = softUp(f.cover), mv = f.cover;
  const base = { id: f.id + '-cover', kind: 'curtain', winId: f.id, wall: f.wall, side: f.coverSide || f.side || 1, move: mv, drawn: f.coverDrawn || (up ? 'shut' : 'open'), pattern: f.coverPattern || 'plain',
    color: f.coverColor || (mv === 'slats' ? '#f3f0e8' : '#e9e2d3'), color2: f.coverColor2 || '#8a9a7b', rod: f.coverRod === 'off' ? 'off' : 'on', split: mv === 'sides' ? 'pair' : 'one' };
  if (up) return { ...base, off: f.off, w: f.w, elev: f.elev, h: f.h + 1.5, d: mv === 'slats' ? 2.25 : mv === 'roman' ? 1 : 0.5, out: mv === 'slats' ? 1.75 : 1.25 };
  // 0.64.520 (Ayden 2026-12-17, Covered Bridge scullery: "push them towards the far wall just a little"): how wide each
  // panel gathers open, the window's Covering › Gathered width (f.coverPw, curtainGw's pw), so the cloth can stand clear of
  // a faucet and hang down to the counter.
  const top = (+f.elev || 0) + f.h + 4, bot = Math.max(0, (+f.elev || 0) - 4);
  const vc = softClear({ ...base, off: f.off - 4, w: f.w + 8, elev: bot, h: top - bot, d: 1.5, out: winCoverOut(f), ...(+f.coverPw > 0 ? { pw: +f.coverPw } : {}) }, f);
  // 0.64.505 (Ayden 2026-12-16, Covered Bridge scullery: "the curtain goes through the sink head"): the cloth hangs down
  // to 1/2" over whatever stands under it in front of the wall: a countertop (and its backsplash), and a sink's faucet.
  const fl = softFloor(vc);
  if (fl > vc.elev) { const e = Math.min(fl, top - 6); return { ...vc, elev: e, h: top - e }; }
  return vc;
}
// The highest thing a curtain on a wall would hang onto: tops on that wall under the cloth (with their backsplash) and
// faucets of sinks under it, plus 1/2" clear; 0 when nothing is under it.
// 0.64.527 (Ayden 2026-12-17: "i wanted the curtain either closer to the wall or the faucet closer to the sink, maybe
// both"): how far a window's curtains hang off the wall (the rod line), Covering › Out from the wall (f.coverOut), 3" unless set.
const winCoverOut = f => f && f.coverOut !== undefined && f.coverOut !== '' && isFinite(+f.coverOut) ? Math.max(0.75, +f.coverOut) : 3;
function softFloor(vc) {
  const a0 = vc.off, a1 = vc.off + vc.w, s = vc.side || 1, under = (x0, x1) => Math.min(x1, a1) - Math.max(x0, a0) > 0.01;
  let z = 0;
  const runs = typeof countertopRuns === 'function' ? countertopRuns() : [];
  runs.forEach(r => { if (r.on && r.wall === vc.wall && r.side === s && under(r.start - (r.ovS || 0), r.end + (r.ovE || 0))) z = Math.max(z, r.top + r.thick + (r.bs > 0 ? r.bs + (r.bsLedge ? Math.min(r.thick, 1.5) : 0) : 0)); });
  // 0.64.520 (Ayden 2026-12-17, Covered Bridge scullery: "curtains dont go far down enough to matter", "thye have to go
  // the bottom"): a faucet holds the cloth up only where the cloth hangs open, gathered at the sides (curtainPanels at 1),
  // and only across the faucet itself (its model's width on the sink's middle), not the whole sink. Drawn shut across a
  // faucet the cloth is soft and may touch it (0.64.482 rule); before, any faucet under the window lifted the whole pair.
  const open = softUp(softMoveOf(vc)) ? [[0, +vc.w || 0]] : curtainPanels(vc, 1);
  fixtList().forEach(f => {
    if (f.wall !== vc.wall || (f.side || 1) !== s || !fixtSink(f) || f.cooktop || !under(f.off, f.off + f.w)) return;
    const fk = fixtFaucet(f); if (fk === 'none') return;
    if (typeof modelLoad === 'function') modelLoad('std:' + fk);
    const ms = typeof modelSize === 'function' && modelSize('std:' + fk), c = fixtCounter(f, runs);
    const fw = ms ? ms[0] : 10, fm = f.off + f.w / 2 - vc.off;
    if (!open.some(([a, b]) => Math.min(b, fm + fw / 2) - Math.max(a, fm - fw / 2) > 0.01)) return;
    z = Math.max(z, c.top + (ms ? ms[2] : 14) + (FAUCET_WALL(fk) ? 4 : 0));
  });
  return z ? z + ROD_CLEAR : 0;
}
/* 0.64.482 (Ayden 2026-12-16, Covered Bridge scullery window: "the curtain rod goes through the crown and stops the door
   from opening"): a window's curtains hung 4" past the casing each side and their rod 2" past that, whatever stood
   beside the window, so with uppers close by the rod ran through their crown and the cloth into their doors, and the
   rod (hard, in fixtBlocks) stopped the doors short. Curtains hang the way an installer hangs them: the rod and cloth
   stop 1/2" short of anything in front of the wall at their heights (wallReach: cabinets on this wall or the one
   beside the window, their doors and end panels, the crown with its returns and tiers, drawn molding runs). The cloth still covers the window itself, and the rod's ends
   (rodA at the wall's start, rodB at its end, normally 2") shrink to fit when there is no room. */
const ROD_END = 2, ROD_CLEAR = 0.5;
const rodEnds = f => [f.rodA !== undefined ? f.rodA : ROD_END, f.rodB !== undefined ? f.rodB : ROD_END];
// The rod in the curtain's own frame (x from 0 at its left as seen facing it to w): the 3D group and the elevation.
const rodLocal = f => { const [A, B] = rodEnds(f), w = +f.w || 0; return (f.side || 1) === 1 ? [-A, w + B] : [-B, w + A]; };
// What stands in front of a curtain's wall face out to its depth (vc.out, its cloth and rod) between heights z0 and z1,
// as spans [a, b] along that wall: cabinets on any wall (an upper on the wall beside a corner window too) with 1" for
// their doors and end panels, and every molding run (crown with its returns and tiers, drawn runs) where it really is.
function wallReach(vc, z0, z1) {
  const w = wall(vc.wall); if (!w) return [];
  const g = wg(w), t = w.thick / 2, s = vc.side || 1, deep = Math.max(0, +vc.out || 0) + 2, out = [], over = (a, b) => a < z1 - 0.01 && b > z0 + 0.01;
  const add = (poly, pad) => {
    if (!poly || !poly.length) return;
    let a0 = Infinity, a1 = -Infinity, d0 = Infinity, d1 = -Infinity;
    poly.forEach(p => { const dx = p.x - w.x1, dy = p.y - w.y1, a = dx * g.u.x + dy * g.u.y, d = (dx * g.n.x + dy * g.n.y) * s - t; a0 = Math.min(a0, a); a1 = Math.max(a1, a); d0 = Math.min(d0, d); d1 = Math.max(d1, d); });
    if (d1 > -0.5 && d0 < deep) out.push([a0 - pad, a1 + pad]);
  };
  (S.cabinets || []).forEach(c => { const e0 = +c.elev || 0; if (over(e0, e0 + (+c.h || 0))) add(cabPlanPoly(c), 1); });
  if (typeof moldingRuns === 'function') moldingRuns().forEach(r => { if (!r.base && over(r.z, r.z + r.h)) add(moldPlanPts(r), 0); });
  return out;
}
// A window's curtains (vc, from winCover) cut back to stand clear of what is beside the window (win).
function softClear(vc, win) {
  const z0 = vc.elev, z1 = vc.elev + vc.h + 1.2, mid = win.off + win.w / 2;
  let lo = -Infinity, hi = Infinity;
  wallReach(vc, z0, z1).forEach(([a, b]) => { if (b <= mid) lo = Math.max(lo, b + ROD_CLEAR); else if (a >= mid) hi = Math.min(hi, a - ROD_CLEAR); });
  const o0 = Math.min(win.off, Math.max(vc.off, lo + ROD_END)), o1 = Math.max(win.off + win.w, Math.min(vc.off + vc.w, hi - ROD_END));
  const rodA = Math.max(0, Math.min(ROD_END, o0 - lo)), rodB = Math.max(0, Math.min(ROD_END, hi - o1));
  return { ...vc, off: o0, w: o1 - o0, rodA, rodB };
}
// A plan point right on the cloth (within 1 1/4"): there a curtain or covering is picked over the cabinet under it.
function softNear(f, p) { const vc = f.kind === 'window' ? winCover(f) : f.kind === 'curtain' ? f : null, w = vc && wall(vc.wall); if (!w) return false; const r = segDist(p, w); return r.side === vc.side && r.t >= vc.off - 1 && r.t <= vc.off + vc.w + 1 && Math.abs(r.d - w.thick / 2 - (+vc.out || 0)) <= 1.25; }
// 0.64.251: once per job, a window curtain or blind drawn as its own item in front of a window (Covered Bridge
// scullery) becomes that window's Covering, with its look and how it opens; cupboard curtains stay their own item.
function curtainsToWindows(s) {
  (s.rooms || []).forEach(r => {
    const fx = r.fixtures || [], drop = new Set();
    fx.filter(c => c.kind === 'curtain' && c.lib !== 'cu-cupboard').forEach(c => {
      const win = fx.find(f => f.kind === 'window' && !f.cover && f.wall === c.wall && Math.min(c.off + c.w, f.off + f.w) - Math.max(c.off, f.off) >= 0.6 * f.w && (+c.elev || 0) < (+f.elev || 0) + f.h && (+c.elev || 0) + c.h > (+f.elev || 0));
      if (!win) return;
      const mv = softMoveOf(c); if (mv === 'none') return;
      Object.assign(win, { cover: mv, coverDrawn: softStartsOpen(c) ? 'open' : 'shut', coverPattern: c.pattern || 'plain', coverColor: c.color || '#e9e2d3', coverColor2: c.color2 || '#8a9a7b' });
      if (c.side && c.side !== (win.side || 1)) win.coverSide = c.side; if (c.rod === false || c.rod === 'off') win.coverRod = 'off';
      drop.add(c.id);
    });
    if (drop.size) r.fixtures = fx.filter(f => !drop.has(f.id));
  });
  return s;
}
// The curtain or blind with this open-state id: a curtain fixture, or a window's covering.
function softById(id) { const f = fixtById(id); if (f) return f.kind === 'window' ? winCover(f) : f; const m = /^(.*)-cover$/.exec(String(id)); return m ? winCover(fixtById(m[1])) : null; }
const WIN_COVERS = [{ v: '', l: 'None' }, ...SOFT_MOVES.filter(m => m.v !== 'none')];
function winCoverProps(f) {
  const R = 'fixt:' + f.id, vc = winCover(f);
  if (!vc) return `<div class="psec box">${secHead('door', 'Covering', 'teal')}${fld('Curtains or blinds', R, 'cover', '', 'select', { options: WIN_COVERS, wide: true })}<div class="note">Hang curtains or a blind on this window. Open or close them with a double-click on the window.</div></div>`;
  const mv = vc.move, up = softUp(mv), now = softOpenNow(vc);
  return `<div class="psec box">${secHead('door', 'Covering', 'teal')}
    <div class="row-actions"><button class="btn${now ? ' on' : ''}" data-act="fixt-open" data-id="${f.id}" aria-pressed="${now}" title="Open or close it (O, or double-click the window). Walk: click it.">${icon('door')}${now ? (up ? 'Lower it' : 'Close it') : (up ? 'Raise it' : 'Open it')}</button></div>
    ${fld('Type', R, 'cover', mv, 'select', { options: WIN_COVERS, wide: true })}
    <div class="grid2">${fld('When the job opens', R, 'coverDrawn', softStartsOpen(vc) ? 'open' : 'shut', 'select', { options: [{ v: 'shut', l: up ? 'Down (shut)' : 'Shut (across)' }, { v: 'open', l: up ? 'Up (open)' : 'Open (gathered)' }] })}
    ${mv === 'slats' ? '' : fld('Pattern', R, 'coverPattern', vc.pattern, 'select', { options: CURTAIN_PATTERNS })}
    ${fld(mv === 'slats' ? 'Slat color' : 'Fabric color', R, 'coverColor', vc.color, 'color')}${mv === 'slats' ? '' : fld('Pattern color', R, 'coverColor2', vc.color2, 'color')}
    ${up ? '' : fld('Rod', R, 'coverRod', vc.rod === 'off' ? 'off' : 'on', 'select', { options: [{ v: 'on', l: 'Rod over it' }, { v: 'off', l: 'No rod (hidden)' }] })}
    ${up ? '' : fld('Gathered width', R, 'coverPw', curtainGw(vc), 'len')}
    ${up ? '' : fld('Out from the wall', R, 'coverOut', winCoverOut(f), 'len')}</div>
    <div class="note">Shut, curtains keep out most of the sun and blinds some of it. Drawn only: not on the cut list or the price.</div></div>`;
}
const curtainRod = f => f.rod !== false && f.rod !== 'off' && !softUp(softMoveOf(f));
// Each panel's width gathered open.
function curtainGw(f) { const w = +f.w || 0, two = softMoveOf(f) === 'sides' || (softMoveOf(f) === 'none' && f.split === 'pair'); return two ? Math.min(w / 2, Math.max(4, +f.pw || Math.round(w * 0.28))) : Math.min(w, Math.max(4, +f.pw || Math.round(w * 0.3))); }
// The panels [from, to] along the width, at open amount e (0 shut, 1 open; left out: as drawn).
function curtainPanels(f, e) {
  const w = +f.w || 0, mv = softMoveOf(f), gw = curtainGw(f); if (e === undefined) e = softOpenNow(f) ? 1 : 0;
  if (mv === 'none') return f.split === 'pair' ? [[0, gw], [w - gw, w]] : [[0, w]];
  if (softUp(mv)) return [[0, w]];
  if (mv === 'sides') { const p = w / 2 + (gw - w / 2) * e; return [[0, p], [w - p, w]]; }
  const p = w + (gw - w) * e; return mv === 'right' ? [[w - p, w]] : [[0, p]];
}
// 0.64.457 (Ayden 2026-12-16, Covered Bridge scullery: "door goes through the curtain"): what a fixture puts in the way of
// a cabinet door or drawer opening (fixedObstacles, build.js), as plan outlines with the heights they stand between:
// [{ poly, z0, z1 }]. Everything standing in the room blocks: appliances, hoods, ovens, microwaves, models, rails,
// decorative parts, stairs, cupboard curtains, and a window's curtains or blind. A hole in a wall (door, window, opening)
// is the wall's, and a sink is in the top. A curtain or blind blocks only where its cloth is now (curtainPanels,
// blindSpan): a pair gathered open stands at the window's sides, a blind rolled up only at the top, so opening or
// closing it changes how far the fronts by it open. Its rod blocks across the top.
function fixtBlocks(f) {
  if (!f || fixtSink(f) || !wall(f.wall)) return [];
  if (fixtHole(f)) { const vc = winCover(f); return vc ? softBlocks(vc) : []; }
  if (f.kind === 'curtain') return softBlocks(f);
  const poly = fixtPoly(f), z0 = +f.elev || 0;
  if (poly && poly.length === 4 && fixtTable(f)) return tableBlocks(f, poly, z0, z0 + (+f.h || 30));
  return poly ? [{ poly, z0, z1: z0 + (+f.h || 34.5) }] : [];
}
// 0.64.606 (Ayden 2026-12-19, Covered Bridge banquette: the secret drawers under the table "dont work"): a table is in
// the way only where it is: its top (the upper 2"), and under it a pedestal (round or pedestal tables, a third of the
// top) or four 3" legs at the corners. A drawer or door slides or swings under the top. Was the whole box to the floor.
const fixtTable = f => f.kind === 'furniture' && /\btables?\b|table_/i.test((f.name || '') + ' ' + (f.model || '')) && !/side|night|end table|console/i.test(f.name || '');
function tableBlocks(f, q, z0, z1) {
  const [A, B, , D] = q, mix = (p, r, k) => ({ x: p.x + (r.x - p.x) * k, y: p.y + (r.y - p.y) * k });
  const top = { poly: q, z0: Math.max(z0, z1 - 2), z1 };
  const lAB = Math.hypot(B.x - A.x, B.y - A.y) || 1, lAD = Math.hypot(D.x - A.x, D.y - A.y) || 1;
  // A point a share along each side from corner A: (u along AB, v along AD).
  const at = (u, v) => ({ x: A.x + (B.x - A.x) * u + (D.x - A.x) * v, y: A.y + (B.y - A.y) * u + (D.y - A.y) * v });
  const sq = (u0, v0, u1, v1) => ({ poly: [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], z0, z1: top.z0 });
  if (/round|pedestal|oval/i.test((f.name || '') + ' ' + (f.model || ''))) return [top, sq(1 / 3, 1 / 3, 2 / 3, 2 / 3)];
  const iu = Math.min(0.45, 1 / lAB), iv = Math.min(0.45, 1 / lAD), lu = Math.min(0.2, 3 / lAB), lv = Math.min(0.2, 3 / lAD);
  return [top, sq(iu, iv, iu + lu, iv + lv), sq(1 - iu - lu, iv, 1 - iu, iv + lv), sq(1 - iu - lu, 1 - iv - lv, 1 - iu, 1 - iv), sq(iu, 1 - iv - lv, iu + lu, 1 - iv)];
}
function softBlocks(f) {
  const w = wall(f.wall); if (!w) return [];
  const g = wg(w), t = w.thick / 2, s = f.side || 1, out = Math.max(0, +f.out || 0), z0 = +f.elev || 0, h = +f.h || 0, mv = softMoveOf(f);
  // The cloth stands deeper as it gathers (its folds, softMove), up to about 1 1/2" either side of the rod line.
  const half = Math.max((+f.d || 1) / 2, softUp(mv) ? 0 : softOpenNow(f) ? 1.5 : 0.75);
  const band = (a, b, d0, d1, lo, hi) => ({ poly: [wallPt(w, g, s, f.off + a, t + d0), wallPt(w, g, s, f.off + b, t + d0), wallPt(w, g, s, f.off + b, t + d1), wallPt(w, g, s, f.off + a, t + d1)], z0: lo, z1: hi });
  const bl = [];
  // 0.64.482 (Ayden 2026-12-16: "the handle can go into the curtain cause thats realistic", "its ok if it clips"): the
  // cloth is soft (it gives way to a front, fixedObstacles); the rod is hard and still stops one.
  const soft = b => { b.soft = true; return b; };
  if (softUp(mv)) { const [b0, b1] = blindSpan(f); bl.push(soft(band(0, +f.w || 0, Math.max(0, out - half), out + half, z0 + b0, z0 + b1))); }
  else curtainPanels(f).forEach(([a, b]) => { if (b - a > 0.01) bl.push(soft(band(a, b, Math.max(0, out - half), out + half, z0, z0 + h))); });
  if (curtainRod(f)) { const [A, B] = rodEnds(f); bl.push(band(-A, (+f.w || 0) + B, Math.max(0, out - 0.5), out + 0.5, z0 + h, z0 + h + 1.2)); }
  return bl;
}
// Blinds: how tall the rolled or stacked part is at the top, the slats' spacing and count.
const SLAT_PITCH = 1.75, SLAT_STACK = 0.3, BLIND_HEAD = 1.5;
const slatCount = f => Math.max(2, Math.floor(((+f.h || 0) - BLIND_HEAD - 0.5) / SLAT_PITCH));
function blindStack(f) { const mv = softMoveOf(f), h = +f.h || 0; return mv === 'roll' ? 3 : mv === 'roman' ? Math.min(h, Math.max(6, h * 0.15)) : BLIND_HEAD + slatCount(f) * SLAT_STACK + 0.5; }
// The height a blind covers [bottom, top] above its elevation at open amount e (as drawn when left out).
function blindSpan(f, e) { const h = +f.h || 0; if (e === undefined) e = softOpenNow(f) ? 1 : 0; return [e * (h - blindStack(f)), h]; }
// The fabric as a 12" square picture (the pattern repeats every foot).
function curtainCanvas(f) {
  const key = [f.pattern, f.color, f.color2].join('|'), C = curtainCanvas.c || (curtainCanvas.c = {}); if (C[key]) return C[key];
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), u = N / 12;
  const c1 = f.color || '#e9e2d3', c2 = f.color2 || '#8a9a7b', pat = f.pattern || 'plain';
  g.fillStyle = c1; g.fillRect(0, 0, N, N);
  if (pat === 'stripe') { g.fillStyle = c2; for (let x = 0; x < N; x += 3 * u) g.fillRect(x + u * 0.5, 0, u * 1.1, N); }
  else if (pat === 'ticking') { g.fillStyle = c2; for (let x = 0; x < N; x += 2 * u) { g.fillRect(x + u * 0.3, 0, u * 0.18, N); g.fillRect(x + u * 0.62, 0, u * 0.18, N); } }
  // 0.64.498 (Ayden 2026-12-16, Covered Bridge bay seat fabric): soft even stripes, 1" bands every 2" with soft edges (an awning or ticking
  // stripe woven in two close tones), for cushions and curtains.
  else if (pat === 'band') { const sg = g.createLinearGradient(0, 0, 2 * u, 0); sg.addColorStop(0, c1); sg.addColorStop(0.18, c1); sg.addColorStop(0.28, c2); sg.addColorStop(0.72, c2); sg.addColorStop(0.82, c1); sg.addColorStop(1, c1); g.fillStyle = sg; for (let x = 0; x < N; x += 2 * u) { g.save(); g.translate(x, 0); g.fillRect(0, 0, 2 * u, N); g.restore(); } }
  else if (pat === 'check') { g.globalAlpha = 0.45; g.fillStyle = c2; for (let x = 0; x < N; x += 2 * u) { g.fillRect(x, 0, u, N); g.fillRect(0, x, N, u); } g.globalAlpha = 1; }
  else if (pat === 'floral') {
    let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) {
      const cx = rnd() * N, cy = rnd() * N, r = u * (0.25 + rnd() * 0.3);
      for (const [dx, dy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) {
        g.fillStyle = '#7f9268'; g.beginPath(); g.ellipse(cx + dx + r * 1.2, cy + dy + r * 0.9, r * 0.9, r * 0.35, 0.6, 0, 7); g.fill();
        g.fillStyle = i % 3 ? c2 : '#c98f8b'; for (let k = 0; k < 5; k++) { const a = k * 1.2566; g.beginPath(); g.arc(cx + dx + Math.cos(a) * r * 0.6, cy + dy + Math.sin(a) * r * 0.6, r * 0.5, 0, 7); g.fill(); }
        g.fillStyle = '#e2c26a'; g.beginPath(); g.arc(cx + dx, cy + dy, r * 0.3, 0, 7); g.fill();
      }
    }
  }
  // Linen weave: faint threads both ways.
  g.globalAlpha = 0.08; for (let i = 0; i < N; i += 2) { g.fillStyle = (i / 2) % 2 ? '#000' : '#fff'; g.fillRect(i, 0, 1, N); g.fillRect(0, i, N, 1); } g.globalAlpha = 1;
  return (C[key] = cv);
}
// Puts a curtain's or blind's moving part at open amount t (0 shut .. 1 open), eased. Only THREE and the part's own
// notes (userData.open, plain numbers): the walk file carries this function as it is.
// cloth: a gathered sheet whose panel runs a..b shut and ga..gb open; its folds (every fold inches of cloth) close up
// and stand deeper as it gathers. roll: a flat sheet that rises into the roller at the top. roman: a flat sheet that
// lifts from the bottom, folding out into pleats. lift: a bottom bar; slat: a slat that rises from y0 to y1 and tilts
// from tilt (shut) to flat.
function softMove(o, t) {
  const op = o.userData.open, e = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t), L = (a, b) => a + (b - a) * e;
  if (op.mv === 'lift' || op.mv === 'slat') { o.position.set(op.x, L(op.y0, op.y1), op.z); if (op.mv === 'slat') o.rotation.x = op.tilt * (1 - e); return; }
  const g = o.geometry, p = g.attributes.position, sx = op.sx, sy = op.sy || 1, h = op.h;
  for (let i = 0; i < p.count; i++) {
    const u = (i % (sx + 1)) / sx, v = 1 - Math.floor(i / (sx + 1)) / sy; let X, Y = v * h, Z = 0;
    if (op.mv === 'cloth') {
      const l = L(op.a, op.ga), r = L(op.b, op.gb), x0 = op.a + u * (op.b - op.a), s = Math.max(0.05, (r - l) / (op.b - op.a));
      X = l + u * (r - l); Z = Math.sin(x0 / op.fold * Math.PI * 2) * op.amp / 2 * Math.min(3, Math.pow(1 / s, 0.7));
      // 0.64.527: folds flatten against the wall behind the rod line (op.room, its depth from the rod line to the wall face
      // less 1/8"), so curtains hung close to the wall never fold through it.
      if (op.room !== undefined && Z < -op.room) Z = -op.room;
    } else if (op.mv === 'roll') { X = u * op.w; Y = Math.min(Y + e * op.lift, h - op.r); }
    else { X = u * op.w; const s = 1 - e * op.lift / h, dn = h - Y; Y = h - dn * s; Z = (1 - Math.cos(dn / op.pleat * Math.PI * 2)) / 2 * op.pleat * 0.45 * (1 - s); }
    p.setXYZ(i, X, Y, Z);
  }
  p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
}
// 3D: each panel a gathered sheet (folds every 4"), on a rod across the top unless rod is off; a blind is a flat sheet
// under a roller or head rail, or slats on a head rail. Moving parts open with Open / Close (softMove).
function curtain3(f, grp, hot) {
  const out = Math.max(0, +f.out || 0), z0 = +f.elev || 0, h = +f.h || 0, w = +f.w || 0, mv = softMoveOf(f), key = 'cu|' + [f.pattern, f.color, f.color2].join('|');
  const C = curtain3.m || (curtain3.m = {});
  let mat = hot;
  if (!mat) {
    if (!C[key]) { const t = new THREE.CanvasTexture(curtainCanvas(f)); t.wrapS = t.wrapT = THREE.RepeatWrapping; if ('encoding' in t && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding; C[key] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }); }
    mat = C[key];
  }
  const solid = c => hot || C['s|' + c] || (C['s|' + c] = new THREE.MeshStandardMaterial({ color: new THREE.Color(c), roughness: 0.6, metalness: 0 }));
  // Where it is now: a fixture seen for the first time (or drawn the other way since) starts as drawn.
  const st = softStartsOpen(f) ? 1 : 0; softSeed(f);
  const t = softMoves(f) && typeof openT === 'object' && f.id in openT ? openT[f.id] : softMoves(f) ? st : 0;
  const part = (o, op) => { o.userData.open = Object.assign({ kind: 'soft', start: st }, op); if (softMoves(f)) o.userData.openId = f.id; grp.add(o); softMove(o, t); return o; };
  // 0.64.251 (Ayden 2026-12-05: "do the curtains and things block light? they should", "not all the way but mostly, like
  // curtains block it, blinds semi block it", "but only when they are closed"): in the sun's shadow a curtain lets about
  // a sixth of the light through and a roller or Roman blind about two fifths (a fine sieve the soft shadow blurs into a
  // dimmer patch); slat blinds let light between their slats. Gathered or rolled up they only shade where they are.
  const sieve = (o, pass) => { o.customDepthMaterial = softSieve(pass); return o; };
  const sheet = (sx, sy, uvW) => {
    const geo = new THREE.PlaneGeometry(1, 1, sx, sy), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (i % (sx + 1)) / sx * uvW / 12, (1 - Math.floor(i / (sx + 1)) / sy) * h / 12);
    const m = new THREE.Mesh(geo, mat); m.position.set(0, z0, out); return m;
  };
  if (h < 0.5 || w < 0.5) return;
  if (mv === 'slats') {
    grp.add(box3(w, BLIND_HEAD, 2.25, solid(f.color || '#e9e2d3'), w / 2, z0 + h - BLIND_HEAD / 2, out));
    const n = slatCount(f), sg = new THREE.BoxGeometry(w - 0.25, 0.08, 2), bg = new THREE.BoxGeometry(w - 0.25, 0.4, 2), sm = solid(f.color || '#e9e2d3');
    for (let i = 0; i < n; i++) {
      const y0 = z0 + h - BLIND_HEAD - (i + 1) * SLAT_PITCH, y1 = z0 + h - BLIND_HEAD - 0.3 - i * SLAT_STACK, last = i === n - 1;
      part(new THREE.Mesh(last ? bg : sg, sm), { mv: 'slat', x: w / 2, y0, y1, z: out, tilt: last ? 0 : 0.95 });
    }
    return;
  }
  if (softUp(mv)) {
    const roll = mv === 'roll', sy = roll ? 30 : Math.max(24, Math.round(h * 1.5)), lift = h - blindStack(f);
    sieve(part(sheet(1, sy, w), roll ? { mv: 'roll', w, h, sx: 1, sy, lift, r: 1.25 } : { mv: 'roman', w, h, sx: 1, sy, lift, pleat: 8 }), 0.4);
    if (roll) { const tube = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, w, 20), mat); tube.rotation.z = Math.PI / 2; tube.position.set(w / 2, z0 + h - 1.25, out - 1.25); grp.add(tube); }
    else grp.add(box3(w, 1.5, 1.5, mat, w / 2, z0 + h - 0.75, out - 0.5));
    part(new THREE.Mesh(new THREE.BoxGeometry(w, 0.75, 0.5), roll ? solid(f.color2 || '#8a9a7b') : mat), { mv: 'lift', x: w / 2, y0: z0 + 0.375, y1: z0 + 0.375 + lift, z: out + (roll ? 0 : 0.2) });
    return;
  }
  const shut = curtainPanels(f, 0), open = curtainPanels(f, 1), fold = 4, amp = Math.min(0.9, f.d || 1);
  shut.forEach(([a, b], i) => {
    const sx = Math.max(8, Math.round((b - a) / 0.5));
    sieve(part(sheet(sx, 1, (b - a) * 1.6), { mv: 'cloth', a, b, ga: open[i][0], gb: open[i][1], h, sx, sy: 1, fold, amp, room: Math.max(0, out - 0.125) }), 0.16);
  });
  if (curtainRod(f)) {
    const [r0, r1] = rodLocal(f), rod = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, r1 - r0, 12), hot || flat3('#3a3430'));
    rod.rotation.z = Math.PI / 2; rod.position.set((r0 + r1) / 2, z0 + h + 0.6, out); grp.add(rod);
  }
}
// The shadow picture of cloth that lets pass of the light through: a fine 4 x 4 sieve (holes a third of an inch apart).
function softSieve(pass) {
  const C = softSieve.c || (softSieve.c = {}), k = Math.round(pass * 16); if (C[k]) return C[k];
  const order = [0, 10, 2, 8, 5, 15, 7, 13, 1, 11, 3, 9, 4, 14, 6, 12], d = new Uint8Array(64);
  for (let i = 0; i < 16; i++) { const v = order.indexOf(i) < k ? 0 : 255; d.set([v, v, v, 255], i * 4); }
  const t = new THREE.DataTexture(d, 4, 4, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 9); t.needsUpdate = true;
  return (C[k] = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: t, alphaTest: 0.5, side: THREE.DoubleSide }));
}
// 0.64.251: a window's own sky light (Only through windows) dims behind its shut covering: to a fifth behind curtains,
// half behind blinds, all of it when open (and in between while it moves).
function winCoverDim(winId) {
  const vc = winCover(fixtById(winId)); if (!vc) return 1;
  const t = typeof openT === 'object' && vc.id in openT ? openT[vc.id] : softOpenNow(vc) ? 1 : 0, pass = softUp(vc.move) ? 0.5 : 0.2;
  return pass + (1 - pass) * t;
}
function curtainPlanSVG(f, P, h, cls, id) {
  const out = Math.max(0, +f.out || 0), n3 = v => Math.round(v * 1000) / 1000, up = softUp(softMoveOf(f)); let s = '';
  curtainPanels(f).forEach(([a, b]) => {
    const pts = []; for (let x = a; x <= b + 0.01; x += 1) { const q = P(f.off + Math.min(x, b), h + out + (up ? 0 : Math.sin(x / 4 * Math.PI * 2) * 0.6)); pts.push(n3(q.x) + ',' + n3(q.y)); }
    // 0.64.251 (Ayden 2026-12-05: curtains don't "appear on floor plan"): a thick line in the fabric's pattern color
    // over a wider one in its fabric color, so it shows over cabinets, walls and windows.
    s += `<polyline class="fx-cloth nss" points="${pts.join(' ')}" style="fill:none;stroke:${esc(f.color || '#e9e2d3')};stroke-width:6;stroke-linecap:round"${id}/>`;
    s += `<polyline class="${cls} fx-cloth nss" points="${pts.join(' ')}" style="fill:none;stroke:${esc(f.color2 || '#8a9a7b')};stroke-width:3;stroke-linecap:round"${id}/>`;
  });
  if (fixtSel(f.id)) s += `<polygon class="fixt sel nss" points="${polyPts(fixtPoly(f))}" style="fill:none"/>`;
  return s + `<polygon class="fx-hit" points="${polyPts(fixtPoly(f))}"${id}/>`;
}
function curtainElevArt(f, x, y, R, P, side) {
  const h = +f.h || 0, w = +f.w || 0, c1 = esc(f.color || '#e9e2d3'), c2 = esc(f.color2 || '#8a9a7b'), n3 = v => Math.round(v * 1000) / 1000, mv = softMoveOf(f);
  let shape = '', art = '';
  if (softUp(mv)) {
    // y is the top; a blind covers from its top down to the bottom of its span.
    const [b0] = blindSpan(f), ch = h - b0;
    shape += `<rect class="CLS" x="${n3(x)}" y="${n3(y)}" width="${n3(w)}" height="${n3(ch)}" style="fill:${c1}"/>`;
    if (mv === 'slats') for (let s = BLIND_HEAD + (softOpenNow(f) ? SLAT_STACK : SLAT_PITCH); s < ch - 0.2; s += softOpenNow(f) ? SLAT_STACK * 2 : SLAT_PITCH) art += P(`M${n3(x)} ${n3(y + s)}H${n3(x + w)}`);
    else if (mv === 'roman') for (let s = 8; s < ch - 1; s += softOpenNow(f) ? 1.5 : 8) art += P(`M${n3(x)} ${n3(y + s)}H${n3(x + w)}`);
    art += R(x, y, w, mv === 'roll' ? 2.5 : BLIND_HEAD, 'fx-hdl', 0.3) + R(x, y + ch - 0.75, w, 0.75, 'fx-hdl', 0.2);
    return { shape, art };
  }
  // Seen from the other side of the wall the panels run the other way (a curtain gathering left shows at the right).
  const w0 = +f.w || 0;
  curtainPanels(f).map(([a, b]) => side === -1 ? [w0 - b, w0 - a] : [a, b]).forEach(([a, b]) => {
    shape += `<rect class="CLS" x="${n3(x + a)}" y="${n3(y)}" width="${n3(b - a)}" height="${n3(h)}" style="fill:${c1}"/>`;
    if (f.pattern === 'stripe' || f.pattern === 'ticking') for (let s = a + 0.5; s < b - 0.5; s += f.pattern === 'stripe' ? 2 : 1.25) art += `<rect x="${n3(x + s)}" y="${n3(y)}" width="${f.pattern === 'stripe' ? 0.7 : 0.15}" height="${n3(h)}" style="fill:${c2}" class="nss"/>`;
    if (f.pattern === 'floral') for (let s = a + 2; s < b - 1; s += 4) for (let t = 3; t < h - 1; t += 5) art += `<circle cx="${n3(x + s + ((t / 5) % 2) * 2)}" cy="${n3(y + t)}" r="0.7" style="fill:${c2}" class="nss"/>`;
    for (let s = a + 2; s < b - 0.5; s += 2) art += P(`M${n3(x + s)} ${n3(y + 0.5)}V${n3(y + h)}`);
  });
  if (curtainRod(f)) { const [r0, r1] = rodLocal(f); art += R(x + r0, y - 1.2, r1 - r0, 0.8, 'fx-hdl', 0.4); }
  return { shape, art };
}
function curtainProps(f, R) {
  const mv = softMoveOf(f), up = softUp(mv), on = softMoves(f), now = on && softOpenNow(f);
  return `${on ? `<div class="row-actions"><button class="btn${now ? ' on' : ''}" data-act="fixt-open" data-id="${f.id}" aria-pressed="${now}" title="Open or close it in the 3D view (O). Walk: click it.">${icon('door')}${now ? 'Close it' : 'Open it'}</button></div>` : ''}
    ${fld('What it is', R, 'move', mv, 'select', { options: SOFT_MOVES, wide: true })}
    <div class="grid2">${on ? fld('When the job opens', R, 'drawn', softStartsOpen(f) ? 'open' : 'shut', 'select', { options: [{ v: 'shut', l: up ? 'Down (shut)' : 'Shut (across)' }, { v: 'open', l: up ? 'Up (open)' : 'Open (gathered)' }] }) : ''}
    ${!up && (mv === 'none' ? f.split === 'pair' : true) ? fld(mv === 'sides' || (mv === 'none' && f.split === 'pair') ? 'Each panel open' : 'Gathered width', R, 'pw', r3(curtainGw(f)), 'len') : ''}
    ${mv === 'none' ? fld('Hangs', R, 'split', f.split === 'pair' ? 'pair' : 'one', 'select', { options: [{ v: 'pair', l: 'Pair, open at the sides' }, { v: 'one', l: 'One panel across' }] }) : ''}
    ${fld('Out from the wall', R, 'out', +f.out || 0, 'len')}${mv === 'slats' ? '' : fld('Pattern', R, 'pattern', f.pattern || 'plain', 'select', { options: CURTAIN_PATTERNS })}
    ${fld(mv === 'slats' ? 'Slat color' : 'Fabric color', R, 'color', f.color || '#e9e2d3', 'color')}${mv === 'slats' ? '' : fld(mv === 'roll' ? 'Pattern and bottom bar color' : 'Pattern color', R, 'color2', f.color2 || '#8a9a7b', 'color')}
    ${up ? '' : fld('Rod', R, 'rod', curtainRod(f) ? 'on' : 'off', 'select', { options: [{ v: 'on', l: 'Rod over it' }, { v: 'off', l: 'No rod (hidden)' }] })}</div><div class="note">Drawn only: curtains and blinds are not on the cut list or the price.${on ? ' Open it moves it (and a click on it in Walk); the job opens as set in When the job opens.' : ''}</div>`;
}
// Shared appliance finishes for the built-in models: brushed stainless, black glass, a dark tinted window, the cavity.
function applMats3(hot) {
  const R = typeof R3 !== 'undefined' && R3;
  return {
    steel: hot || (R ? metal3('#a9adb1') : flat3('#b9bdc2')),
    black: R ? (applMats3.bg || (applMats3.bg = new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.08, metalness: 0.2 }))) : flat3('#1c1f22'),
    win: R ? (applMats3.w || (applMats3.w = new THREE.MeshStandardMaterial({ color: 0x2a2f33, roughness: 0.05, metalness: 0.1 }))) : flat3('#3a4248'),
    cav: flat3('#1a1a1a'), disp: flat3('#9fd3ff'), key: flat3('#5a6067')
  };
}
function bar3(len, r, m) { const g = new THREE.CylinderGeometry(r, r, len, 20); g.rotateZ(Math.PI / 2); return new THREE.Mesh(g, m); }
function oven3(f, grp, hot) {
  const M = applMats3(hot), w = f.w, h = f.h, y0 = f.elev || 0, D = f.d, n = Math.max(1, Math.min(2, f.ovens | 0 || (h > 40 ? 2 : 1)));
  const add = (o, x, y, z) => { o.position.set(x, y, z); grp.add(o); return o; };
  // Body in the cabinet, then the trim frame (1" round the doors) at the front.
  add(box3(w - 1, h - 1, D - 1, M.cav), w / 2, y0 + h / 2, (D - 1) / 2);
  const tr = 0.75, tT = 0.25;
  add(box3(w, tr, tT, M.steel), w / 2, y0 + tr / 2, D - tT / 2);
  add(box3(w, tr, tT, M.steel), w / 2, y0 + h - tr / 2, D - tT / 2);
  [tr / 2, w - tr / 2].forEach(x => add(box3(tr, h, tT, M.steel), x, y0 + h / 2, D - tT / 2));
  const cp = Math.min(4.5, h * 0.09), gap = 0.125, iw = w - 2 * tr, x0 = tr;
  // Control panel: black glass, a display in the middle and a row of touch keys either side.
  const cz = y0 + h - tr - cp / 2;
  add(box3(iw, cp - gap, 0.5, M.black), w / 2, cz, D + 0.25);
  add(box3(4.5, 1.1, 0.06, M.disp), w / 2, cz + 0.2, D + 0.53);
  for (let k = 0; k < 6; k++) [-1, 1].forEach(sd => add(box3(0.6, 0.35, 0.05, M.key), w / 2 + sd * (4.2 + k * 1.35), cz, D + 0.53));
  const dh = (h - 2 * tr - cp) / n;
  for (let i = 0; i < n; i++) {
    const zb = y0 + tr + i * dh, ht = dh - gap, band = Math.min(3.25, ht * 0.14), dT = 1;
    // Door: black glass with the stainless band across its top.
    add(box3(iw, ht - band, dT, M.black), x0 + iw / 2, zb + (ht - band) / 2, D + dT / 2);
    add(box3(iw, band, dT, M.steel), x0 + iw / 2, zb + ht - band / 2, D + dT / 2);
    // Window: a dark tinted pane in the glass.
    const ww = iw - 6, wh = (ht - band) * 0.62;
    add(box3(ww, wh, 0.04, M.win), x0 + iw / 2, zb + (ht - band) * 0.47, D + dT + 0.02);
    // Handle: a round bar on two posts out from the band.
    const hz = zb + ht - band / 2, hl = iw - 4, out = 2;
    add(bar3(hl, 0.45, M.steel), w / 2, hz, D + dT + out);
    [-1, 1].forEach(sd => { const pg = new THREE.CylinderGeometry(0.35, 0.35, out, 14); pg.rotateX(Math.PI / 2); add(new THREE.Mesh(pg, M.steel), w / 2 + sd * (hl / 2 - 1), hz, D + dT + out / 2); });
  }
}
function mwDrawer3(f, grp, hot) {
  const M = applMats3(hot), w = f.w, h = f.h, y0 = f.elev || 0, D = f.d;
  const add = (o, x, y, z) => { o.position.set(x, y, z); grp.add(o); return o; };
  add(box3(w - 0.5, h - 0.5, D - 1, M.cav), w / 2, y0 + h / 2, (D - 1) / 2);
  // A stainless face filling the opening: black glass control strip across the top, then the drawer front.
  const cp = Math.min(2.5, h * 0.17), gap = 0.125;
  add(box3(w, cp, 0.6, M.black), w / 2, y0 + h - cp / 2, D - 0.3);
  add(box3(1.2, 0.5, 0.05, M.disp), w * 0.3, y0 + h - cp / 2, D + 0.03);
  for (let k = 0; k < 8; k++) add(box3(0.55, 0.3, 0.05, M.key), w * 0.42 + k * 1.1, y0 + h - cp / 2, D + 0.03);
  add(box3(w, h - cp - gap, 0.6, M.steel), w / 2, y0 + (h - cp - gap) / 2, D - 0.3);
  // The drawer opens from the panel, no handle: a thin shadow line where its top meets the strip.
  add(box3(w - 1, 0.08, 0.05, M.cav), w / 2, y0 + h - cp - gap / 2, D + 0.01);
}

// 0.64.234 (Ayden 2026-12-04, Covered Bridge: "color differences between the surrounding cabinets and the walkthrough
// cabinet"): a cabinet-faced doorway's leaves wear the same door material and texture as the nearest cabinet door on
// its wall (any cabinet door in the room if none), so the paint and its look match; a plain color only with no doors.
function nearCabDoorMat3(f) {
  if (typeof computeFronts !== 'function' || typeof mat3 !== 'function') return null;
  const mid = (+f.off || 0) + (+f.w || 0) / 2, door = c => { try { return (computeFronts(c) || []).find(x => x.type === 'door') || null; } catch (e) { return null; } };
  const cabs = (S.cabinets || []).filter(c => !c.autoOf && c.cat !== 'Panel');
  const near = cabs.filter(c => c.wall === f.wall && (c.side || 1) === (f.side || 1)).sort((a, b) => Math.abs(a.off + a.w / 2 - mid) - Math.abs(b.off + b.w / 2 - mid));
  for (const c of [...near, ...cabs]) {
    const fr = door(c); if (!fr) continue;
    const mt = cabMatTOf(c), cm = mat(mt.carcass) || S.materials[0], { ds } = frontStyle(c, fr), fm = mat(ds.mat) || cm;
    return mat3(texLook(fm, frontKey(fr), c));
  }
  return null;
}
