/* ---------- Interior library (cabinet editor, Interior tab) ----------
   Like the main Products library: picture tiles you drag onto an opening in the drawing, or click to put in the
   picked opening. Each drop adds one (one more shelf, one more roll-out, one more tray divider). What is in the
   opening is listed under it, and the × on a line takes one out. Inserts that fill an opening top to bottom
   (SHELF_BLOCKERS) never share it with adjustable shelves. */
// Kinds of interior item. Each library item is one of these, so the build knows how to make it.
const INT_KINDS = [['shelf', 'Adjustable shelf'], ['fixed', 'Fixed shelf'], ['rollout', 'Roll-out shelf'], ['rotray', 'Roll-out tray'], ['roshelf', 'Roll-out shelf, lip only'], ['trash', 'Waste bin pull-out'], ['traydiv', 'Tray divider'], ['lazy', 'Lazy susan'], ['rod', 'Closet rod'], ['separator', 'Separator'], ['pullout', 'Full-height pull-out'], ['other', 'Accessory (hardware list only)'], ['drawerins', 'Drawer insert (in a drawer box)'], ['divider', 'Vertical divider'], ['finint', 'Finished interior']];
const INT_FOLDERS = ['Wood inserts', 'Shelves', 'Pull-outs', 'Blum inner drawers', 'Waste bins', 'Lazy susans', 'Organizers', 'Closet', 'Corbels and brackets', 'Whole cabinet', 'Accessories'];
// 0.64.95 (Ayden 2026-11-30): no folder called just "Other". A product with no folder, or one left in "Other", shows under
// the folder its kind and name say (intFolderOf).
function intFolderOf(x) {
  const f = (x.folder || '').trim(); if (f && f.toLowerCase() !== 'other') return f;
  const n = (x.name || '').toLowerCase();
  if (/corbel|bracket/.test(n)) return 'Corbels and brackets';
  if (/utensil|organi[sz]er|tray div|trey div/.test(n)) return 'Organizers';
  if (/spice|paper towel|pull ?-?out/.test(n)) return 'Pull-outs';
  if (/trash|waste|recycl/.test(n)) return 'Waste bins';
  if (/susan/.test(n)) return 'Lazy susans';
  return { shelf: 'Shelves', fixed: 'Shelves', rollout: 'Pull-outs', rotray: 'Pull-outs', roshelf: 'Pull-outs', pullout: 'Pull-outs', trash: 'Waste bins', lazy: 'Lazy susans', traydiv: 'Organizers', drawerins: 'Organizers', separator: 'Organizers', rod: 'Closet', divider: 'Whole cabinet', finint: 'Whole cabinet' }[x.kind] || 'Accessories';
}
// Ayden's Mozaik insert library (2026 Larkul) and Mozaik's Blum inner drawers, with Mozaik's names so imported jobs
// match, its prices (CostEach), and the fixed sizes it gives as the smallest opening each one needs.
const MOZ_INT_LIB = [{"id":"mz-lazy-susan-round","name":"Lazy Susan Round","kind":"lazy","folder":"Lazy susans","part":"","price":195.0,"minW":"","minH":"","minD":"","src":"Mozaik"},
  {"id":"mz-lazy-susan-pie","name":"Lazy Susan Pie","kind":"lazy","folder":"Lazy susans","part":"","price":"","minW":32.0,"minH":"","minD":32.0,"src":"Mozaik"},
  {"id":"mz-tiered-drawer","name":"Tiered Drawer","kind":"rollout","folder":"Pull-outs","part":"","price":"","minW":"","minH":"","minD":21.0,"h":10,"src":"Mozaik"},
  {"id":"mz-hidden-side-db","name":"Hidden Side DB","kind":"rollout","folder":"Pull-outs","part":"","price":"","minW":"","minH":"","minD":"","h":4,"src":"Mozaik"},
  {"id":"mz-utensil","name":"Utensil","kind":"other","folder":"Organizers","part":"","price":"","minW":"","minH":"","minD":"","src":"Mozaik"},
  {"id":"mz-upper-trey-dividers","name":"Upper Trey Dividers","kind":"traydiv","folder":"Organizers","part":"","price":"","minW":"","minH":"","minD":"","src":"Mozaik"},
  {"id":"mz-base-tray-dividers","name":"Base Tray Dividers","kind":"traydiv","folder":"Organizers","part":"","price":"","minW":"","minH":"","minD":"","src":"Mozaik"},
  {"id":"mz-pac-spice-563h-narrow","name":"_PAC Spice 563H Narrow","kind":"pullout","folder":"Pull-outs","part":"","price":450.0,"minW":"","minH":"","minD":"","note":"Under 7 inches wide must use 563H and 5/8\" material or thinner www.PhillAnton.com","src":"Mozaik"},
  {"id":"mz-pac-spice-563h-wide","name":"_PAC Spice 563H Wide","kind":"pullout","folder":"Pull-outs","part":"","price":425.0,"minW":"","minH":"","minD":"","note":"Opening over 7 inches wide must use 563H and 5/8\" material or thinner","src":"Mozaik"},
  {"id":"mz-pac-spice-563h-wide-ball-bearing","name":"_PAC Spice 563H Wide_Ball Bearing","kind":"pullout","folder":"Pull-outs","part":"","price":425.0,"minW":"","minH":"","minD":"","note":"Opening over 7 inches wide must use 563H and 5/8\" material or thinner","src":"Mozaik"},
  {"id":"mz-trash-blum-563-double-563","name":"Trash Blum 563 (Double)563","kind":"trash","folder":"Waste bins","part":"","price":275.0,"minW":"","minH":18.875,"minD":21.25,"src":"Mozaik"},
  {"id":"mz-trash-pull-out-single-563","name":"Trash Pull Out (Single)563","kind":"trash","folder":"Waste bins","part":"","price":150.0,"minW":"","minH":18.875,"minD":21.25,"src":"Mozaik"},
  {"id":"mz-trash-pullout-double","name":"Trash Pullout (Double)","kind":"trash","folder":"Waste bins","part":"","price":"","minW":"","minH":"","minD":"","src":"Mozaik"},
  {"id":"mz-trash-pullout-single","name":"Trash Pullout (Single)","kind":"trash","folder":"Waste bins","part":"","price":"","minW":"","minH":"","minD":"","src":"Mozaik"},
  {"id":"mz-base-cabinet-organizer","name":"Base Cabinet Organizer","kind":"pullout","folder":"Pull-outs","part":"","price":"","minW":"","minH":"","minD":"","src":"Mozaik"},
  {"id":"mz-utensil-base-organizer","name":"Utensil Base Organizer","kind":"pullout","folder":"Pull-outs","part":"","price":"","minW":"","minH":"","minD":"","src":"Mozaik"},
  {"id":"mz-paper-towel-pullout","name":"Paper Towel Pullout","kind":"pullout","folder":"Pull-outs","part":"","price":"","minW":"","minH":"","minD":"","src":"Mozaik"},
  {"id":"mz-pac-spice-563h-narrow-new","name":"_PAC Spice 563H Narrow-New","kind":"pullout","folder":"Pull-outs","part":"","price":450.0,"minW":"","minH":"","minD":"","note":"Under 7 inches wide must use 563H and 5/8\" material or thinner www.PhillAnton.com","src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-m-500mm","name":"Blum Antaro Inner Drawer M 500mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":20.5,"h":3.9375,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-d-gallery-500mm","name":"Blum Antaro Inner Drawer D Gallery 500mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":20.5,"h":8.5625,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-m-450mm","name":"Blum Antaro Inner Drawer M 450mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":18.5,"h":3.9375,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-m-400mm","name":"Blum Antaro Inner Drawer M 400mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":16.5625,"h":3.9375,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-m-350mm","name":"Blum Antaro Inner Drawer M 350mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":14.5625,"h":3.9375,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-m-270mm","name":"Blum Antaro Inner Drawer M 270mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":11.4375,"h":3.9375,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-m-550mm","name":"Blum Antaro Inner Drawer M 550mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":22.4375,"h":3.9375,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-m-650mm","name":"Blum Antaro Inner Drawer M 650mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":26.375,"h":3.9375,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-d-gallery-450mm","name":"Blum Antaro Inner Drawer D Gallery 450mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":18.5,"h":8.5625,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-d-gallery-400mm","name":"Blum Antaro Inner Drawer D Gallery 400mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":16.5625,"h":8.5625,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-d-gallery-350mm","name":"Blum Antaro Inner Drawer D Gallery 350mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":14.5625,"h":8.5625,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-d-gallery-270mm","name":"Blum Antaro Inner Drawer D Gallery 270mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":11.4375,"h":8.5625,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-d-gallery-550mm","name":"Blum Antaro Inner Drawer D Gallery 550mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":22.4375,"h":8.5625,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-d-gallery-650mm","name":"Blum Antaro Inner Drawer D Gallery 650mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":26.375,"h":8.5625,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-c-gallery-500mm","name":"Blum Antaro Inner Drawer C Gallery 500mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":20.5,"h":7.3125,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-c-gallery-450mm","name":"Blum Antaro Inner Drawer C Gallery 450mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":18.5,"h":7.3125,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-c-gallery-400mm","name":"Blum Antaro Inner Drawer C Gallery 400mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":16.5625,"h":7.3125,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-c-gallery-350mm","name":"Blum Antaro Inner Drawer C Gallery 350mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":14.5625,"h":7.3125,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-c-gallery-270mm","name":"Blum Antaro Inner Drawer C Gallery 270mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":11.4375,"h":7.3125,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-c-gallery-550mm","name":"Blum Antaro Inner Drawer C Gallery 550mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":22.4375,"h":7.3125,"src":"Mozaik"},
  {"id":"mz-blum-antaro-inner-drawer-c-gallery-650mm","name":"Blum Antaro Inner Drawer C Gallery 650mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":26.375,"h":7.3125,"src":"Mozaik"},
  {"id":"mz-blum-legrabox-inner-drawer-m-500mm","name":"Blum Legrabox Inner Drawer M 500mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":20.5,"h":4.0,"src":"Mozaik"},
  {"id":"mz-blum-legrabox-inner-drawer-m-450mm","name":"Blum Legrabox Inner Drawer M 450mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":18.5,"h":4.0,"src":"Mozaik"},
  {"id":"mz-blum-legrabox-inner-drawer-m-400mm","name":"Blum Legrabox Inner Drawer M 400mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":16.5625,"h":4.0,"src":"Mozaik"},
  {"id":"mz-blum-legrabox-inner-drawer-m-350mm","name":"Blum Legrabox Inner Drawer M 350mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":14.5625,"h":4.0,"src":"Mozaik"},
  {"id":"mz-blum-legrabox-inner-drawer-m-270mm","name":"Blum Legrabox Inner Drawer M 270mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":11.4375,"h":4.0,"src":"Mozaik"},
  {"id":"mz-blum-legrabox-inner-drawer-m-550mm","name":"Blum Legrabox Inner Drawer M 550mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":22.4375,"h":4.0,"src":"Mozaik"},
  {"id":"mz-blum-legrabox-inner-drawer-m-600mm","name":"Blum Legrabox Inner Drawer M 600mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":24.4375,"h":4.0,"src":"Mozaik"},
  {"id":"mz-blum-legrabox-inner-drawer-pure-c-500mm","name":"Blum Legrabox Inner Drawer Pure C 500mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":20.5,"h":7.375,"src":"Mozaik"},
  {"id":"mz-blum-legrabox-inner-drawer-pure-c-450mm","name":"Blum Legrabox Inner Drawer Pure C 450mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":18.5,"h":7.375,"src":"Mozaik"},
  {"id":"mz-blum-legrabox-inner-drawer-pure-c-400mm","name":"Blum Legrabox Inner Drawer Pure C 400mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":16.5625,"h":7.375,"src":"Mozaik"},
  {"id":"mz-blum-legrabox-inner-drawer-pure-c-350mm","name":"Blum Legrabox Inner Drawer Pure C 350mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":14.5625,"h":7.375,"src":"Mozaik"},
  {"id":"mz-blum-legrabox-inner-drawer-pure-c-270mm","name":"Blum Legrabox Inner Drawer Pure C 270mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":11.4375,"h":7.375,"src":"Mozaik"},
  {"id":"mz-blum-legrabox-inner-drawer-pure-c-550mm","name":"Blum Legrabox Inner Drawer Pure C 550mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":22.4375,"h":7.375,"src":"Mozaik"},
  {"id":"mz-blum-legrabox-inner-drawer-pure-c-600mm","name":"Blum Legrabox Inner Drawer Pure C 600mm","kind":"rollout","folder":"Blum inner drawers","part":"","price":"","minW":"","minH":"","minD":24.4375,"h":7.375,"src":"Mozaik"}];
// The library starts with one plain item of each kind. The shop adds the real products it buys (brand, part number,
// price and the opening it needs), and those sit in folders with search and favorites, like the Products tree.
// 0.64.387 (Ayden 2026-12-14: "charge like $40 foe every shoe fence"): the shoe fence is a closet accessory at $40 each.
const SHOE_FENCE = { id: 'il-shoefence', name: 'Shoe fence', price: 40 };
// An Accessory insert with no product picked (a Mozaik "Shoe Fence 18") is the library Accessory whose name words it has
// ("Shoe fence"), sizes and numbers aside, so its price and folder come from the library. The longest such name wins.
const intWords = n => String(n || '').toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2);
function intByName(name, kinds = ['other']) {
  const have = new Set(intWords(name)); if (!have.size) return null;
  let best = null;
  (S.interiorLib || []).forEach(x => { if (kinds && !kinds.includes(x.kind)) return; const w = intWords(x.name); if (w.length && w.every(v => have.has(v)) && (!best || w.length > intWords(best.name).length)) best = x; });
  return best;
}
// 0.64.395 (Ayden 2026-12-14, Argil (2) Butlers Pantry #302: "the upper tray dividers are the same cost"): the library
// insert a Mozaik insert name stands for. The import and the price read it the same way, so an Accessory saved before
// the import knew the name (five "Upper Trey Dividers-2@1_4 mat" at $60 each) is priced as the library's Upper Trey
// Dividers, a tray divider ($5 each), like one imported today. It is not built or drawn as one: Mozaik's job file does not
// say which opening it is in (re-add it as Tray dividers in its opening to cut it). Shelves, dividers and finished
// interiors are never matched by name. A product picked by hand, or a name no library insert has, stays what it is.
const INS_BY_NAME_NOT = ['divider', 'finint', 'shelf', 'fixed'];
function insLibByName(name) {
  const libs = S.interiorLib || [], ok = x => !INS_BY_NAME_NOT.includes(x.kind), n = String(name || '').trim().toLowerCase();
  return (n && libs.find(x => x.name.trim().toLowerCase() === n && ok(x))) || intByName(name, INT_KINDS.map(k => k[0]).filter(k => ok({ kind: k })));
}
function insFromLib(lib) {
  const t = INSERT_TYPES.find(y => y.id === lib.kind) || INSERT_TYPES[INSERT_TYPES.length - 1], o = { type: t.id, ...clone(t.def || {}), item: lib.id };
  if (t.fields.includes('name')) o.name = lib.name; if (+lib.h > 0 && t.fields.includes('h')) o.h = +lib.h;
  if (t.id === 'traydiv') o.n = 1;   // Mozaik places each tray divider as its own insert
  return o;
}
function insResolve(it) {
  if (!it || it.type !== 'other' || it.item) return it;
  const lib = insLibByName(it.name);
  return lib && lib.kind !== 'other' ? { ...insFromLib(lib), ...(it.row !== undefined ? { row: it.row } : {}), ...(it.link ? { link: it.link } : {}) } : it;
}
function defaultInteriorLib() {
  const it = (id, name, kind, folder, x = {}) => ({ id, name, kind, folder, part: '', price: '', minW: '', minH: '', minD: '', ...x });
  return [
    it('il-shelf', 'Adjustable shelf', 'shelf', 'Shelves'), it('il-fixed', 'Fixed shelf', 'fixed', 'Shelves'),
    it('il-rollout', 'Roll-out shelf', 'rollout', 'Pull-outs', { h: 4 }), it('il-rotray', 'Roll-out tray', 'rotray', 'Pull-outs', { h: 2.5 }), it('il-roshelf', 'Roll-out shelf, lip only', 'roshelf', 'Pull-outs', { h: 1.5 }),
    it('il-trash', 'Double 35 qt pull-out waste bin', 'trash', 'Waste bins', { minW: 15 }),
    it('il-lazy', 'Lazy susan, 2 shelf', 'lazy', 'Lazy susans'),
    it('il-traydiv', 'Tray divider', 'traydiv', 'Organizers'), it('il-separator', 'Separator', 'separator', 'Organizers'),
    it('il-rod', 'Closet rod', 'rod', 'Closet'), it(SHOE_FENCE.id, SHOE_FENCE.name, 'other', 'Closet', { price: SHOE_FENCE.price }),
    it('il-divider', 'Vertical divider', 'divider', 'Whole cabinet'), it('il-finint', 'Finished interior', 'finint', 'Whole cabinet'),
    ...clone(MOZ_INT_LIB),
  ];
}
function ensureInteriorLib(s) {
  if (!s) return s;
  if (!Array.isArray(s.interiorLib) || !s.interiorLib.length) s.interiorLib = defaultInteriorLib();
  // A library made before the Mozaik products came in gets them once (deleting one later keeps it deleted).
  else if (!s.interiorLibMz) { const have = new Set(s.interiorLib.map(x => x.id)); s.interiorLib.push(...clone(MOZ_INT_LIB.filter(x => !have.has(x.id)))); }
  // Mozaik products get the parts and settings from Ayden's Mozaik insert library once (the insert designer).
  if (!s.interiorLibParts && typeof MOZ_INS !== 'undefined') {
    s.interiorLib.forEach(x => { const m = x.src === 'Mozaik' && !x.parts && MOZ_INS.find(y => y.id === x.id); if (m && m.parts) { x.parts = clone(m.parts); if (m.params) x.params = clone(m.params); } });
    s.interiorLibParts = 1;
  }
  // 0.64.422 (Ayden 2026-12-14): the Hardware Resources and Rev-A-Shelf wood inserts (woodins.js) come in once.
  if (!s.intWood1214 && typeof WOOD_INT_LIB !== 'undefined') { const have = new Set(s.interiorLib.map(x => x.id)); s.interiorLib.push(...clone(WOOD_INT_LIB.filter(x => !have.has(x.id)))); s.intWood1214 = 1; }
  // 0.64.590: wood inserts added since (the peg board filler pull-out) join every job's library once.
  if (!s.intWood1219 && typeof WOOD_INT_LIB !== 'undefined') { const have = new Set(s.interiorLib.map(x => x.id)); s.interiorLib.push(...clone(WOOD_INT_LIB.filter(x => x.id === 'hrw-bfposs-6' && !have.has(x.id)))); s.intWood1219 = 1; }
  // 0.64.655: tray dividers in a drawer (woodins.js), once per job and the shop library.
  if (!s.intWood1222 && typeof WOOD_INT_LIB !== 'undefined') { const have = new Set(s.interiorLib.map(x => x.id)); s.interiorLib.push(...clone(WOOD_INT_LIB.filter(x => x.id === 'shop-drw-traydiv' && !have.has(x.id)))); s.intWood1222 = 1; }
  // 0.64.95: products saved in the old "Other" folder move to a real one (Corbel to Corbels and brackets, Utensil to Organizers).
  if (!s.intFold1130) { s.interiorLib.forEach(x => { if (!x.folder || x.folder.trim().toLowerCase() === 'other') x.folder = intFolderOf(x); }); s.intFold1130 = 1; }
  // 0.64.387: libraries made before get the shoe fence once (deleting it later keeps it deleted).
  if (!s.intShoe1214) { if (!s.interiorLib.some(x => x.id === SHOE_FENCE.id)) s.interiorLib.push({ id: SHOE_FENCE.id, name: SHOE_FENCE.name, kind: 'other', folder: 'Closet', part: '', price: SHOE_FENCE.price, minW: '', minH: '', minD: '' }); s.intShoe1214 = 1; }
  s.interiorLibMz = 1; return s;
}
const intItem = id => (S.interiorLib || []).find(x => x.id === id);
const intItemOf = it => (it && it.item && intItem(it.item)) || (S.interiorLib || []).find(x => x.kind === (it && it.type));
const INT_PIC = {
  empty: '<rect x="6" y="6" width="28" height="28" class="ip-box"/>',
  shelf: '<rect x="6" y="6" width="28" height="28" class="ip-box"/><path d="M8 19h24" class="ip-wood"/><path d="M7 20.8h3.6M29.4 20.8h3.6" class="ip-pin"/>',
  fixed: '<rect x="6" y="6" width="28" height="28" class="ip-box"/><path d="M6 20h28" class="ip-wood thick"/>',
  rollout: '<rect x="6" y="6" width="28" height="28" class="ip-box"/><path d="M9 24h22v6H9z" class="ip-fill"/><path d="M9 14h22v6H9z" class="ip-fill"/>',
  rotray: '<rect x="6" y="6" width="28" height="28" class="ip-box"/><path d="M9 26h22v4H9z" class="ip-fill"/>',
  roshelf: '<rect x="6" y="6" width="28" height="28" class="ip-box"/><path d="M9 28h22M9 26v2M31 26v2" class="ip-wood"/>',
  trash: '<rect x="6" y="6" width="28" height="28" class="ip-box"/><path d="M12 13h16l-2 17H14z" class="ip-fill"/><path d="M11 13h18" class="ip-wood"/>',
  traydiv: '<rect x="6" y="6" width="28" height="28" class="ip-box"/><path d="M14 9v22M20 9v22M26 9v22" class="ip-wood"/>',
  lazy: '<rect x="6" y="6" width="28" height="28" class="ip-box"/><ellipse cx="20" cy="15" rx="11" ry="3" class="ip-fill"/><ellipse cx="20" cy="26" rx="11" ry="3" class="ip-fill"/><path d="M20 15v11" class="ip-wood"/>',
  rod: '<rect x="6" y="6" width="28" height="28" class="ip-box"/><path d="M8 13h24" class="ip-rod"/><path d="M14 13l-3 7h6zM26 13l-3 7h6z" class="ip-hang"/>',
  separator: '<rect x="6" y="6" width="28" height="28" class="ip-box"/><path d="M20 20v14" class="ip-wood"/><path d="M6 20h28" class="ip-wood"/>',
  drawerins: '<rect x="6" y="14" width="28" height="16" class="ip-box"/><path d="M9 17h22v10H9z" class="ip-fill"/><path d="M15 17v10M21 17v10M27 17v10" class="ip-wood"/>',
  pullout: '<rect x="6" y="6" width="28" height="28" class="ip-box"/><path d="M15 9h10v22H15z" class="ip-fill"/><path d="M15 16h10M15 23h10" class="ip-wood"/>',
  divider: '<rect x="6" y="6" width="28" height="28" class="ip-box"/><path d="M20 6v28" class="ip-wood thick"/>',
  finint: '<rect x="6" y="6" width="28" height="28" class="ip-box fin"/><path d="M12 24l5 5 11-12" class="ip-check"/>',
};
const intPic = k => `<svg class="ip" viewBox="0 0 40 40" aria-hidden="true">${INT_PIC[k] || INT_PIC.shelf}</svg>`;
// The product's picture: its own, else the Mozaik one with the same id or name (pulled out of the Mozaik model),
// else a stock picture for its kind, else the line drawing.
let MZ_IMG = null;
const mzNorm = n => String(n || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const KIND_IMG = { lazy: 'Lazy Susan Round', trash: 'Trash Pullout (2 Can)', pullout: '_PAC Spice 563H Wide', rollout: 'Pull Out Shelf 24' };
function intImg(x) {
  if (!x) return '';
  if (x.img) return x.img;
  if (typeof MOZ_INS === 'undefined') return '';
  if (!MZ_IMG) { MZ_IMG = {}; MOZ_INS.forEach(m => { if (!m.img) return; MZ_IMG[m.id] = MZ_IMG[m.id] || m.img; const k = 'n:' + mzNorm(m.name); MZ_IMG[k] = MZ_IMG[k] || m.img; }); }
  return MZ_IMG[x.id] || MZ_IMG['n:' + mzNorm(x.name)] || (KIND_IMG[x.kind] && MZ_IMG['n:' + mzNorm(KIND_IMG[x.kind])]) || '';
}
const intThumb = (x, k) => { const u = intImg(x); return u ? `<img class="ip ipimg" src="${esc(u)}" alt="" loading="lazy" draggable="false">` : intPic(k || (x && x.kind)); };
const intName = k => (INT_KINDS.find(x => x[0] === k) || [k, k])[1];
const rowInserts = (c, i) => (c.inserts || []).filter(it => it.row !== undefined && it.row !== '' && +it.row === i);

function loadIntFavs() { try { return JSON.parse(localStorage.getItem(KEY + '.intfavs') || '[]'); } catch (_) { return []; } }
// 0.64.721 (Ayden 2026-12-28, his dad: "add insert library"): the Interior tab shows this library beside the drawing from
// the start (it was behind an Inserts button at the bottom, shut, and refused split openings). `to` is the picked opening:
// a row index, or a split opening's key ("0/1"), where the inserts that fit a split opening can go (INT_LEAF_KINDS).
function intLibrary(c, to) {
  ensureInteriorLib(S);
  const leaf = String(to).includes('/'), qr = +String(to).split(/[./]/)[0];
  const row = (c.rows || [])[qr], ok = row && (row.type === 'door' || row.type === 'open' || row.type === 'drawer');
  const any = (c.inserts || []).length || c.finInt || qeRowsShelved(c) || (c.rows || []).some(r => r.fixShelf);
  const favs = ui.intFavs || (ui.intFavs = loadIntFavs()), q = (ui.intFind || '').trim().toLowerCase(), fold = ui.intFold || (ui.intFold = Object.fromEntries(INT_FOLDERS.map(f => [f, true])));
  const whyNot = x => leaf ? (INT_LEAF_KINDS.includes(x.kind) ? '' : `A ${intName(x.kind).toLowerCase()} goes in a whole opening, not a split one`) : intFitWhy(c, qr, x);
  const fits = x => !whyNot(x);
  const hit = x => !q || (x.name + ' ' + (x.part || '') + ' ' + (x.folder || '')).toLowerCase().includes(q);
  const item = x => `<div class="il-row"><button class="il-item${ok && !fits(x) ? ' nofit' : ''}" draggable="true" data-act="int-libput" data-id="${esc(String(to))}|${esc(x.id)}" data-intdrag="${esc(x.id)}" title="${esc(x.name)}${x.part ? ' · ' + esc(x.part) : ''}${x.note ? ' · ' + esc(x.note) : ''}${ok && !fits(x) ? ' · ' + esc(whyNot(x)) : ''}">${intThumb(x)}<span><b>${esc(x.name)}</b>${x.part || x.minW ? `<small>${[x.part, x.minW ? 'needs ' + fmtLen(+x.minW) + ' wide' : ''].filter(Boolean).map(esc).join(' · ')}</small>` : ''}</span></button><button class="favbtn${favs.includes(x.id) ? ' on' : ''}" data-act="int-fav" data-id="${esc(x.id)}" aria-label="Favorite ${esc(x.name)}">★</button></div>`;
  const list = (S.interiorLib || []).filter(hit);
  const folders = [...new Set([...INT_FOLDERS, ...list.map(intFolderOf)])].filter(f => list.some(x => intFolderOf(x) === f));
  const head = (k, label, n, shut) => `<button class="lfold-h" data-act="int-fold" data-id="${esc(k)}" aria-expanded="${!shut}"><span class="arr" aria-hidden="true">${shut ? '▸' : '▾'}</span><span>${esc(label)}</span><span class="ct">${n}</span></button>`;
  const fav = list.filter(x => favs.includes(x.id));
  return `<div class="psec box intlib"><div class="il-head">${secHead('shelf', 'Interior library', 'teal')}<button class="btn sm danger" data-act="qe-clear-all" data-id="${c.id}" title="Take out every shelf, insert and divider. Doors, drawers and their boxes stay."${any ? '' : ' disabled'}>${icon('trash')}Clear interior</button></div>
    <div class="note show">${ok ? `Drag onto an opening in the drawing, or click to add to opening ${typeof inLabel === 'function' ? esc(inLabel(c, String(to))) : qr + 1}.` : 'Pick a door or open opening in the drawing first.'}</div>
    <input type="search" id="intfind" class="il-find" placeholder="Search…" value="${esc(ui.intFind || '')}" aria-label="Search the interior library">
    <div class="il-tree">${fav.length ? `<div class="lfold">${head('★', '★ Favorites', fav.length, !q && fold['★'])}${!q && fold['★'] ? '' : fav.map(item).join('')}</div>` : ''}
    ${folders.map(f => { const fi = list.filter(x => intFolderOf(x) === f), shut = !q && fold[f]; return `<div class="lfold">${head(f, f, fi.length, shut)}${shut ? '' : fi.map(item).join('')}</div>`; }).join('') || '<div class="note show">Nothing matches.</div>'}</div>
    <button class="linkbtn" data-act="tab" data-id="inserts">Add your own products in Libraries › Inserts</button>
  </div>`;
}
// The opening's inside size, for the fit check: width between the sides, height of the opening, depth to the back.
function intOpening(c, i) {
  const p = effParams(c), lay = interiorLayout(c, p, computeFronts(c, p)), z = lay.zones.find(zz => zz.row === i);
  // Depth like Mozaik's: from the front of the box to the back face of the back panel (so "d - uback.th" is the room in front of it).
  return z ? { w: lay.inW, h: z[1] - z[0], d: c.d - (faceFrame(c) ? ffThick(c) : 0) - p.backInset } : null;
}
// 0.64.503: the opening insert k (c.inserts[k]) is built in. A waste bin or pull-out linked to fronts (linkFronts) slides out
// with them, so its opening is the space behind them all (interiorLayout's bin or pull-out zone), not a door opening: before
// this, a Mozaik bin behind drawer or door-look fronts found no door opening and its parts were never cut.
function intOpeningIns(c, k, i) {
  const it = (c.inserts || [])[k], p = effParams(c), lay = interiorLayout(c, p, computeFronts(c, p));
  const q = it && [...lay.bins, ...lay.pulls].find(b => b.ins === k && b.rideF !== undefined);
  // 0.64.657: one on one side of the divider gets that side's width.
  return q ? { w: q.side ? q.x1 - q.x0 : lay.inW, h: q.z1 - q.z0, d: c.d - (faceFrame(c) ? ffThick(c) : 0) - p.backInset } : intOpening(c, i);
}
// Why item x does not fit opening i, or '' when it fits (blank minimums always fit).
function intFitWhy(c, i, x) {
  if (!x || ['divider', 'finint'].includes(x.kind)) return '';
  // A drawer insert goes in a drawer (its minW is the smallest cabinet width); nothing else does.
  const r = (c.rows || [])[i];
  if (x.kind === 'drawerins') return r && r.type !== 'drawer' ? 'goes in a drawer' : +x.minW > 0 && c.w + 0.01 < +x.minW ? `needs a ${fmtLen(+x.minW)} wide cabinet, this one is ${fmtLen(c.w, 1)}` : '';
  if (r && r.type === 'drawer') return 'needs a door or open opening';
  const o = intOpening(c, i); if (!o) return '';
  const need = [['minW', 'w', 'wide'], ['minH', 'h', 'tall'], ['minD', 'd', 'deep']].find(([k, f]) => +x[k] > 0 && o[f] + 0.01 < +x[k]);
  return need ? `needs ${fmtLen(+x[need[0]])} ${need[2]}, the opening is ${fmtLen(o[need[1]], 1)}` : '';
}
// What is in opening i, one line per kind, each with an × that takes one out.
function intContents(c, i) {
  const row = c.rows[i], lines = [], sh = qeRowShelves(c, i);
  if (sh) lines.push(['shelf', `${sh} adjustable shelf${sh > 1 ? 'ves' : ''}`, 'shelf']);
  if (row.fixShelf && i < c.rows.length - 1) lines.push(['fixed', 'Fixed shelf under it', 'fixed']);
  (c.inserts || []).forEach((it, k) => {
    if (!(it.row !== undefined && it.row !== '' && +it.row === i) || it.type === 'divider') return;
    const t = insertType(it.type), n = t.fields.includes('n') ? Math.max(1, it.n | 0) : 0;
    const nm = (intItemOf(it) || {}).name || intName(it.type), label = n ? `${n} × ${nm}` : (it.name || nm);
    const hf = t.fields.includes('h') ? `<label class="il-h"><span>Box height</span>${fctl('sub:inserts|cab:' + c.id, k + '.h', it.h, 'len', { label: 'Box height' })}</label>` : '';
    lines.push([it.type, label, 'ins:' + k, hf, intItemOf(it)]);
  });
  return `<div class="il-in"><div class="il-head"><span class="eyebrow">In opening ${i + 1}</span>${intSelBtn()}${lines.length ? `<button class="btn sm" data-act="qe-clear-row" data-id="${i}" title="Take everything out of this opening">${icon('trash')}Clear</button>` : ''}</div>${lines.length ? lines.map(([k, l, ref, extra, x]) => intLine(i, k, l, ref, extra, x)).join('') + `<div class="note">Click lines to pick them, then Delete selected or press Delete.</div>` : '<div class="note show">Empty. Nothing goes in this opening.</div>'}</div>`;
}
// One line of what is inside. Clicking the name picks it (click more to pick several); × takes one out.
function intSelSet() {
  const id = (qeCab() || {}).id; if (ui.intSelCab !== id) { ui.intSel = []; ui.intSelCab = id; }
  return ui.intSel || (ui.intSel = []);
}
function intLine(i, k, l, ref, extra, x) {
  const key = i + ':' + ref, on = intSelSet().includes(key);
  return `<div class="il-line${on ? ' sel' : ''}"><button class="il-pick" data-act="int-sel" data-id="${esc(key)}" aria-pressed="${on}" title="${on ? 'Picked. Click again to unpick.' : 'Click to pick'}">${x ? intThumb(x, k) : intPic(k)}<b>${esc(l)}</b></button>${extra || ''}<button class="btn sm" data-act="int-del" data-id="${esc(key)}" title="Take one out" aria-label="Take one out">×</button></div>`;
}
function intSelBtn() { const n = intSelSet().length; return n ? `<button class="btn sm danger" data-act="int-delsel" data-id="" title="Delete the picked lines (Delete key)">${icon('trash')}Delete selected (${n})</button>` : ''; }
function intWhole(c) {
  const div = (c.inserts || []).findIndex(it => it.type === 'divider'), lines = [];
  if (div >= 0) lines.push(['divider', 'Vertical divider', 'ins:' + div]);
  if (c.finInt) lines.push(['finint', 'Finished interior', 'finint']);
  return `<div class="il-in"><div class="eyebrow">Whole cabinet</div>${lines.map(([k, l, ref]) => intLine(-1, k, l, ref)).join('')}
    ${lines.length ? '' : '<div class="note show">Nothing for the whole box.</div>'}</div>`;
}

// Puts one of library item id (or a bare kind) into opening i. Returns a message when it can't go there.
function intApply(c, i, id) {
  const x = intItem(id) || (S.interiorLib || []).find(y => y.kind === id), k = x ? x.kind : id, row = c.rows[i];
  if (k === 'divider') { if ((c.inserts || []).some(it => it.type === 'divider')) return 'This cabinet already has a divider.'; (c.inserts = c.inserts || []).push({ type: 'divider', ...clone(insertType('divider').def) }); return ''; }
  if (k === 'finint') { if (c.finInt) return 'The interior is already finished.'; c.finInt = true; return ''; }
  if (k === 'drawerins') {
    if (!row || row.type !== 'drawer') return 'A drawer insert goes in a drawer. Pick a drawer in the drawing.';
    const why = intFitWhy(c, i, x); if (why) return `${x.name} doesn't fit: it ${why}.`;
    const old = rowInserts(c, i).filter(it => it.type === 'drawerins' && (it.item || '') === ((x && x.id) || ''));
    if (old.length) return `Drawer ${i + 1} already has this insert.`;
    (c.inserts = c.inserts || []).push({ type: 'drawerins', name: x ? x.name : 'Drawer insert', row: i, ...(x ? { item: x.id } : {}) }); return '';
  }
  if (!row || !(row.type === 'door' || row.type === 'open')) return 'Drawers and false fronts have no inside. Use a door or open opening.';
  const why = intFitWhy(c, i, x); if (why) return `${x.name} doesn't fit: it ${why}.`;
  const here = rowInserts(c, i), blocker = here.find(it => SHELF_BLOCKERS.includes(it.type));
  if (k === 'shelf') {
    if (blocker) return `The ${(intItemOf(blocker) || {}).name || intName(blocker.type).toLowerCase()} fills this opening, so a shelf can't go in too.`;
    qeFreezeShelves(c); row.shelves = Math.min(12, (row.shelves | 0) + 1); return '';
  }
  if (k === 'fixed') { if (i >= c.rows.length - 1) return 'The bottom opening sits on the cabinet bottom already.'; if (row.fixShelf) return 'It already has a fixed shelf under it.'; row.fixShelf = true; return ''; }
  const t = insertType(k), same = here.find(it => it.type === k && (it.item || '') === ((x && x.id) || ''));
  if (same) { if (!t.fields.includes('n')) return `Opening ${i + 1} already has this ${intName(k).toLowerCase()}.`; same.n = Math.max(1, same.n | 0) + 1; return ''; }
  let note = '';
  // A different item of a kind that only goes in once (another lazy susan, another rod) swaps in for it.
  const swap = here.filter(it => it.type === k && !t.fields.includes('n'));
  if (swap.length) { c.inserts = c.inserts.filter(it => !swap.includes(it)); note = (intItemOf(swap[0]) || {}).name || intName(k); }
  if (SHELF_BLOCKERS.includes(k)) {
    // It fills the opening: adjustable shelves and any other filling insert come out.
    if (qeRowShelves(c, i)) { qeFreezeShelves(c); row.shelves = 0; note = note || 'shelves'; }
    const out = rowInserts(c, i).filter(it => SHELF_BLOCKERS.includes(it.type));
    if (out.length) { c.inserts = c.inserts.filter(it => !out.includes(it)); note = note || (intItemOf(out[0]) || {}).name || intName(out[0].type).toLowerCase(); }
  }
  const add = { type: k, ...clone(t.def), ...(t.fields.includes('n') ? { n: 1 } : {}), row: i };
  if (x) { add.item = x.id; if (t.fields.includes('name')) add.name = x.name; if (+x.h > 0 && t.fields.includes('h')) add.h = +x.h; }
  (c.inserts = c.inserts || []).push(add);
  binRide(c, add);
  return note ? `Took out the ${note}: the ${(x && x.name) || intName(k).toLowerCase()} goes there now.` : '';
}
// 0.64.524 (Ayden 2026-12-17, Saratoga: the trash "put it in the cabinet but it doesnt pull out as it should"): a waste bin
// or full-height pull-out behind ONE door is a pull-out: the door is fastened to the bin's frame and slides out with it
// (linkFronts in build.js), the way Mozaik builds its trash base. A pair of doors keeps the bin behind them. it.row is the
// opening (unset: the bottom one). Returns true when it linked them.
function binRide(c, it) {
  if (!c || !it || it.link || typeof LINK_INS === 'undefined' || !LINK_INS.includes(it.type)) return false;
  const rows = c.rows || [], i = it.row !== undefined && it.row !== '' ? +it.row : rows.length - 1, r = rows[i];
  if (!r || r.type !== 'door' || Math.max(1, +r.count || 1) !== 1 || r.link) return false;
  const tag = 'L' + (1 + rows.reduce((m, q) => Math.max(m, +String(q.link || '').replace(/\D/g, '') || 0), 0));
  r.link = tag; it.link = tag; if (it.row === undefined || it.row === '') it.row = i;
  return true;
}
function intRemove(c, i, ref) {
  const row = c.rows[i];
  if (ref === 'shelf') { qeFreezeShelves(c); row.shelves = Math.max(0, (row.shelves | 0) - 1); }
  else if (ref === 'fixed') delete row.fixShelf;
  else if (ref === 'finint') c.finInt = false;
  else if (ref.startsWith('ins:')) {
    const k = +ref.slice(4), it = c.inserts[k]; if (!it) return;
    if (insertType(it.type).fields.includes('n') && (it.n | 0) > 1) it.n = (it.n | 0) - 1; else c.inserts.splice(k, 1);
  }
}
// Takes the whole line out: every shelf on a shelf line, the whole insert on an insert line.
function intRemoveAll(c, i, ref) {
  const row = c.rows[i];
  if (ref === 'shelf') { if (row) { qeFreezeShelves(c); row.shelves = 0; } }
  else if (ref === 'fixed') { if (row) delete row.fixShelf; }
  else if (ref === 'finint') c.finInt = false;
  else if (ref.startsWith('ins:')) c.inserts.splice(+ref.slice(4), 1);
}
function intDeleteSel() {
  const c = qeCab(), sel = intSelSet(); if (!c || !sel.length) return;
  // Inserts go from the highest index down so the others keep their place.
  const parts = sel.map(key => { const [si, ...r] = key.split(':'); return [+si, r.join(':')]; }).sort((a, b) => (b[1].startsWith('ins:') ? +b[1].slice(4) : -1) - (a[1].startsWith('ins:') ? +a[1].slice(4) : -1));
  mutate(() => parts.forEach(([i, ref]) => intRemoveAll(c, i, ref)));
  flash(`Deleted ${parts.length} picked item${parts.length > 1 ? 's' : ''}. Undo brings ${parts.length > 1 ? 'them' : 'it'} back.`);
  ui.intSel = []; renderQuick();
}
function intAct(a, id) {
  if (a === 'int-sel') { const s = intSelSet(); ui.intSel = s.includes(id) ? s.filter(x => x !== id) : [...s, id]; renderQuick(); return; }
  if (a === 'int-delsel') { intDeleteSel(); return; }
  if (a === 'int-fold') { ui.intFold[id] = !ui.intFold[id]; renderQuick(); return; }
  if (a === 'int-fav') { const f = ui.intFavs || (ui.intFavs = loadIntFavs()); ui.intFavs = f.includes(id) ? f.filter(x => x !== id) : [...f, id]; try { localStorage.setItem(KEY + '.intfavs', JSON.stringify(ui.intFavs)); } catch (_) {} renderQuick(); return; }
  const c = qeCab(); if (!c) return;
  ui.intSel = [];
  if (a === 'int-add') { let msg = ''; mutate(() => { msg = intApply(c, ui.qeRow | 0, id); }); if (msg) flash(msg); return; }
  // 0.64.721: a library tile puts its product in the opening it was shown for (a row, or a split opening's key).
  if (a === 'int-libput') { const j = id.indexOf('|'); let msg = ''; mutate(() => { msg = intPutAt(c, id.slice(0, j), id.slice(j + 1)); }); if (msg) flash(msg); return; }
  const [si, ...rest] = id.split(':'), ref = rest.join(':');
  mutate(() => intRemove(c, +si, ref));
}
// Delete or Backspace deletes the picked lines while the Interior tab is open.
document.addEventListener('keydown', e => {
  if (!(e.key === 'Delete' || e.key === 'Backspace') || !ui.quick || ui.edTab !== 'interior' || !(ui.intSel || []).length) return;
  const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
  e.preventDefault(); e.stopImmediatePropagation(); intDeleteSel();
}, true);
// Drag a tile onto an opening in the drawing.
document.addEventListener('dragstart', e => { const t = e.target.closest && e.target.closest('[data-intdrag]'); if (t) { e.dataTransfer.setData('text/x-int', t.dataset.intdrag); e.dataTransfer.effectAllowed = 'copy'; } });
// Library product id into opening `to` (a row index, or a split opening's key). '' or a message.
function intPutAt(c, to, id) {
  const s = String(to);
  if (s.includes('.')) return 'Inserts go in a full-width opening, or in a part of a split opening, not beside another section.';
  return s.includes('/') ? inPutLib(c, s, id) : intApply(c, +s, id);
}
// 0.64.721: the Interior tab's openings (fs-hit) take a drop too, split openings included.
const intDropHit = e => e.target.closest && (e.target.closest('.qe-hit') || e.target.closest('.fs-sec.in .fs-hit'));
document.addEventListener('dragover', e => { if (intDropHit(e) && [...e.dataTransfer.types].includes('text/x-int')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
document.addEventListener('drop', e => {
  const hit = intDropHit(e), k = e.dataTransfer.getData('text/x-int'); if (!hit || !k) return;
  e.preventDefault(); const c = qeCab(); if (!c) return;
  const to = hit.classList.contains('fs-hit') ? hit.dataset.id : String(+hit.dataset.id);
  if (typeof fsPick === 'function' && hit.classList.contains('fs-hit')) fsPick(c, to); else ui.qeRow = +to;
  let msg = ''; mutate(() => { msg = intPutAt(c, to, k); }); if (msg) flash(msg);
});

document.addEventListener('input', e => {
  if (e.target.id !== 'intfind') return;
  ui.intFind = e.target.value; renderQuick();
  const n = document.getElementById('intfind'); if (n) { n.focus(); try { n.setSelectionRange(n.value.length, n.value.length); } catch (_) {} }
});

/* ----- Libraries › Inserts: the interior products the shop buys ----- */
// Inserts › Interior products, like the Materials page: products grouped by folder on the left,
// the picked one drawn inside a sample cabinet in the middle, its boxes on the right.
function intProductsView() {
  const lib = S.interiorLib || [];
  if (!lib.some(x => x.id === ui.ilibSel)) ui.ilibSel = (lib[0] || {}).id;
  const x = lib.find(y => y.id === ui.ilibSel), used = id => allCabs().reduce((a, c) => a + (c.inserts || []).filter(it => it.item === id).length, 0);
  const q = ((ui.pickQ || {}).ilib || '').toLowerCase(), shown = lib.filter(y => !q || y.name.toLowerCase().includes(q) || String(y.folder || '').toLowerCase().includes(q));
  const folders = [...new Set(lib.map(y => y.folder || ''))];
  const list = folders.map(f => { const items = shown.filter(y => (y.folder || '') === f); if (!items.length) return ''; const fk = 'ilib/' + f, shut = !q && foldShut(fk) && !items.some(y => y.id === ui.ilibSel);
    return `<div class="lgrp mg">${foldHead(fk, esc(f || 'No folder'), items.length, shut, 'lgrp-h')}</div>${shut ? '' : items.map(y => { const n = used(y.id); return `<button class="mli illi${y.id === ui.ilibSel ? ' on' : ''}" data-act="ilib-sel" data-id="${esc(y.id)}"><span class="ilpic">${intThumb(y)}</span><span><b>${esc(y.name)}</b><small>${y.price !== '' && y.price != null ? money(+y.price) : 'Kind price'}${n ? ` · ${n} in this job` : ''}</small></span></button>`; }).join('')}`; }).join('');
  const listCard = `<div class="card plx-list"><div class="cardbody libtree"><label class="f pick-findf"><span>Find</span><input type="search" class="pick-find" data-key="ilib" value="${esc((ui.pickQ || {}).ilib || '')}" placeholder="Find a product" aria-label="Find interior products"></label>${list || '<div class="note show">No products match.</div>'}</div></div>`;
  if (!x) return `<div class="plx mlx">${listCard}<div class="card cardbody note show">No interior products yet.</div></div>`;
  const R = 'ilib:' + x.id, n = used(x.id), kindName = (INT_KINDS.find(([v]) => v === x.kind) || [, ''])[1];
  const img = intImg(x), pv = ui.ilibPv === 'des' ? 'des' : img && ui.ilibPv !== 'cab' ? 'pic' : 'cab';
  let pic = '';
  if (pv === 'des') pic = `<div class="ilx-des">${dpCard(x)}</div>`;
  else if (pv === 'pic') pic = `<img class="ilx-img" src="${esc(img)}" alt="${esc(x.name)}">`;
  else try {
    const tall = x.kind === 'rod' || +x.minH > 30, c = sampleCab({ w: Math.max(24, Math.ceil(+x.minW || 0)), d: Math.max(24, Math.ceil(+x.minD || 0)), ...(tall ? { cat: 'Tall', h: 84 } : {}), rows: [{ type: 'door', h: '*', count: 1 }], inserts: [], libParams: { shelfCount: 0 } });
    const why = intApply(c, 0, x.id); pic = why ? `<div class="note show">${esc(why)}</div>` : edDimmed(c, qeFaceSVG(c, 0, 620, true));
  } catch (e) { pic = `<div class="ilbig">${intPic(x.kind)}</div>`; }
  const t = (tone, ic, v, lb) => `<div class="edx-stat ${tone}">${icon(ic)}<b>${esc(String(v))}</b><span>${lb}</span></div>`;
  const need = ['minW', 'minH', 'minD'].map(k => +x[k] > 0 ? fmtLen(+x[k]) : 'any').join(' × ');
  return `<div class="plx mlx ilx">${listCard}<div class="plx-main mlx-main">
    <div class="card plx-pic">${cardHead(esc(x.name), `<button class="btn sm danger" data-act="ilib-del" data-id="${esc(x.id)}">${icon('trash')}Delete</button>`)}
      <div class="plx-pv ilx-pv${pv === 'des' ? ' des' : ''}">${`<div class="seg ilx-seg">${[...(img ? [['pic', 'Product']] : []), ['cab', 'In a cabinet'], ['des', `Designer${(x.parts || []).length ? ` (${x.parts.length})` : ''}`]].map(([k, l]) => `<button data-act="ilib-pv" data-id="${k}" aria-pressed="${pv === k}">${l}</button>`).join('')}</div>`}${pic}</div>
      <div class="edx-stats plx-stats mlx-stats">${t('violet', 'shelf', kindName, 'Builds as')}${t('green', 'tag', x.price !== '' && x.price != null ? money(+x.price) : 'Kind price', 'Price')}${t('amber', 'ruler', need, 'Needs W × H × D')}${t('blue', 'home', n, 'In this job')}</div></div>
    <div class="card plx-props mlx-props">
      ${cardHead('Product', '')}<div class="cardbody">${fld('Name', R, 'name', x.name, 'text', { wide: true })}${fld('Folder', R, 'folder', x.folder || '', 'text')}${fld('Builds as', R, 'kind', x.kind, 'select', { options: INT_KINDS.map(([v, l]) => ({ v, l })) })}${fld('Part number', R, 'part', x.part || '', 'text', { ph: 'optional' })}</div>
      ${cardHead('Price', '')}<div class="cardbody">${fld('Price', R, 'price', x.price ?? '', 'num', { ph: 'Kind price', blank: true })}<div class="note show">Blank uses the ${esc(kindName.toLowerCase())} price under Insert prices.</div></div>
      ${cardHead('Smallest opening it fits', '')}<div class="cardbody">${fld('Width', R, 'minW', x.minW ?? '', 'len', { blank: true, ph: 'any' })}${fld('Height', R, 'minH', x.minH ?? '', 'len', { blank: true, ph: 'any' })}${fld('Depth', R, 'minD', x.minD ?? '', 'len', { blank: true, ph: 'any' })}</div>
    </div></div></div>`;
}
// The parts Mozaik makes for an insert, with the formulas it sizes them by.
function mzPartsCard(x) {
  const f = v => `<code>${esc(String(v ?? ''))}</code>`;
  return `${cardHead(`Parts <span class="ct">${x.parts.length}</span>`, '')}<div class="cardbody"><div class="tscroll"><table class="t mzparts"><thead><tr><th>Part</th><th>Kind</th><th>Qty</th><th>Width</th><th>Length</th></tr></thead><tbody>${x.parts.map(p => `<tr><td><b>${esc(p.n)}</b></td><td>${esc(p.t || '')}</td><td>${f(p.q || 1)}</td><td>${f(p.w)}</td><td>${f(p.l)}</td></tr>`).join('')}</tbody></table></div></div>`;
}
// Inserts › Mozaik libraries: every insert from Ayden's Mozaik insert libraries, by library. Add one to your
// products with a click; it keeps its picture, price, size and parts.
function mozCatalogView() {
  if (typeof MOZ_INS === 'undefined') return '<div class="card cardbody note show">The Mozaik libraries did not load.</div>';
  const mine = new Set((S.interiorLib || []).map(y => y.src === 'Mozaik' ? y.id : '').filter(Boolean));
  if (!MOZ_INS.some(m => m.id === ui.mzcSel)) ui.mzcSel = MOZ_INS[0].id;
  const x = MOZ_INS.find(m => m.id === ui.mzcSel), q = ((ui.pickQ || {}).mzc || '').toLowerCase();
  const shown = MOZ_INS.filter(m => !q || (m.name + ' ' + m.lib).toLowerCase().includes(q));
  const list = MOZ_INS_LIBS.map(L => { const items = shown.filter(m => m.lib === L); if (!items.length) return ''; const fk = 'mzc/' + L, shut = !q && foldShut(fk) && !items.some(m => m.id === ui.mzcSel);
    return `<div class="lgrp mg">${foldHead(fk, esc(L), items.length, shut, 'lgrp-h')}</div>${shut ? '' : items.map(m => `<button class="mli illi${m.id === ui.mzcSel ? ' on' : ''}" data-act="mzc-sel" data-id="${esc(m.id)}"><span class="ilpic">${intThumb(m)}</span><span><b>${esc(m.name)}</b><small>${m.price !== '' ? money(+m.price) : intName(m.kind)}${mine.has(m.id) ? ' · in your products' : ''}</small></span></button>`).join('')}`; }).join('');
  const listCard = `<div class="card plx-list"><div class="cardbody libtree"><label class="f pick-findf"><span>Find</span><input type="search" class="pick-find" data-key="mzc" value="${esc((ui.pickQ || {}).mzc || '')}" placeholder="Find a Mozaik insert" aria-label="Find Mozaik inserts"></label>${list || '<div class="note show">Nothing matches.</div>'}</div></div>`;
  const t = (tone, ic, v, lb) => `<div class="edx-stat ${tone}">${icon(ic)}<b>${esc(String(v))}</b><span>${lb}</span></div>`;
  const img = intImg(x), have = mine.has(x.id);
  const size = ['minW', 'minH', 'minD'].map(k => +x[k] > 0 ? fmtLen(+x[k]) : 'opening').join(' × ');
  const fills = (x.fill || '').split('').map(c => ({ w: 'width', h: 'height', d: 'depth' })[c]).filter(Boolean);
  const at = (x.at || '').split(',').map(a => ({ WCenter: 'centered across', WRight: 'to the right side', HCenter: 'centered up and down', HTop: 'at the top', DBack: 'at the back' })[a]).filter(Boolean);
  const row = (l, v) => v ? `<div class="mzrow"><span>${l}</span><b>${esc(v)}</b></div>` : '';
  return `<div class="plx mlx ilx">${listCard}<div class="plx-main mlx-main">
    <div class="card plx-pic">${cardHead(esc(x.name), have ? `<button class="btn sm" data-act="mzc-open" data-id="${esc(x.id)}">${icon('shelf')}Open in your products</button>` : `<button class="btn sm primary" data-act="mzc-add" data-id="${esc(x.id)}">${icon('plus')}Add to your products</button>`)}
      <div class="plx-pv ilx-pv">${img ? `<img class="ilx-img" src="${esc(img)}" alt="${esc(x.name)}">` : `<div class="ilbig">${intPic(x.kind)}</div>`}</div>
      <div class="edx-stats plx-stats mlx-stats">${t('violet', 'shelf', intName(x.kind), 'Builds as')}${t('green', 'tag', x.price !== '' ? money(+x.price) : 'Kind price', 'Price')}${t('amber', 'ruler', size, 'Size W × H × D')}${t('blue', 'list', (x.parts || []).length || 'Model', (x.parts || []).length ? 'Parts' : 'Made from')}</div></div>
    <div class="card plx-props mlx-props">
      ${cardHead('From Mozaik', '')}<div class="cardbody mzinfo">${row('Library', x.lib)}${row('Model', x.model)}${row('Stretches to the opening', fills.join(', '))}${row('Sits', at.join(', '))}${row('Set in from the front', x.inset ? fmtLen(x.inset) : '')}${row('Note', x.note)}${x.graphic ? row('Shows only', 'Drawing only, not built') : ''}</div>
      ${(x.parts || []).length ? mzPartsCard(x) : ''}
    </div></div></div>`;
}
function mzcToProduct(m) {
  return { id: m.id, name: m.name, kind: m.kind, folder: m.lib === '2026 Larkul' ? intFolderOf({ name: m.name, kind: m.kind }) : m.lib, part: '', price: m.price, minW: m.minW, minH: m.minH, minD: m.minD, img: m.img || '', model: m.model || '', ...(m.parts ? { parts: clone(m.parts) } : {}), ...(m.params ? { params: clone(m.params) } : {}), ...(m.note ? { note: m.note } : {}), src: 'Mozaik' };
}
function interiorLibCard() {
  ensureInteriorLib(S);
  const used = id => allCabs().reduce((a, c) => a + (c.inserts || []).filter(it => it.item === id).length, 0);
  const rows = (S.interiorLib || []).map(x => { const R = 'ilib:' + x.id; return `<tr><td>${intPic(x.kind)}</td>
    <td>${ctl(R, 'name', x.name, 'text', { label: 'Name' })}</td>
    <td>${ctl(R, 'folder', x.folder || '', 'text', { label: 'Folder' })}</td>
    <td>${ctl(R, 'kind', x.kind, 'select', { label: 'Builds as', options: INT_KINDS.map(([v, l]) => ({ v, l })) })}</td>
    <td>${ctl(R, 'part', x.part || '', 'text', { label: 'Part number', ph: 'optional' })}</td>
    <td style="width:90px">${ctl(R, 'price', x.price ?? '', 'num', { label: 'Price', ph: 'auto', blank: true })}</td>
    <td style="width:80px">${ctl(R, 'minW', x.minW ?? '', 'len', { label: 'Needs width', blank: true, ph: 'any' })}</td>
    <td style="width:80px">${ctl(R, 'minH', x.minH ?? '', 'len', { label: 'Needs height', blank: true, ph: 'any' })}</td>
    <td style="width:80px">${ctl(R, 'minD', x.minD ?? '', 'len', { label: 'Needs depth', blank: true, ph: 'any' })}</td>
    <td class="n">${used(x.id)}</td><td><button class="btn sm danger" data-act="ilib-del" data-id="${esc(x.id)}" aria-label="Delete ${esc(x.name)}">×</button></td></tr>`; }).join('');
  return `<div class="card">${cardHead('Interior library', `<button class="btn sm primary" data-act="ilib-add">${icon('plus')}Add a product</button>`)}
    <div class="cardbody"><div class="note help">The products in the cabinet editor's Interior library. Give each real product you buy its own line, like each lazy susan size you stock: its name, the folder it shows in, how it builds, part number, price (blank uses the insert price below), and the smallest opening it fits (blank fits any).</div></div>
    <div class="tscroll"><table class="t ilibt"><thead><tr><th></th><th>Name</th><th>Folder</th><th>Builds as</th><th>Part number</th><th>Price</th><th>Width</th><th>Height</th><th>Depth</th><th class="r">Used</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-act^="ilib-"],[data-act^="mzc-"]'); if (!b) return;
  if (b.dataset.act === 'mzc-sel') { e.stopPropagation(); ui.mzcSel = b.dataset.id; renderInserts(); return; }
  if (b.dataset.act === 'mzc-open' || b.dataset.act === 'mzc-add') {
    e.stopPropagation(); const m = MOZ_INS.find(y => y.id === b.dataset.id); if (!m) return;
    const go = () => { const x = intItem(m.id); ui.insView = 'products'; ui.ilibSel = m.id; if (x) foldOpen('ilib/' + (x.folder || '')); };
    if (b.dataset.act === 'mzc-add') { if (!intItem(m.id)) { const p = mzcToProduct(m); foldOpen('ilib/' + p.folder); ui.insView = 'products'; ui.ilibSel = m.id; mutate(() => S.interiorLib.push(p)); flash(`Added ${m.name} to your products.`); } else { go(); renderInserts(); } }
    else { go(); renderInserts(); }
    return;
  }
  e.stopPropagation();
  if (b.dataset.act === 'ilib-sel') { ui.ilibSel = b.dataset.id; renderInserts(); return; }
  if (b.dataset.act === 'ilib-pv') { ui.ilibPv = b.dataset.id; renderInserts(); return; }
  if (b.dataset.act === 'ilib-add') { const id = uid('il'), x = S.interiorLib.find(y => y.id === ui.ilibSel); ui.ilibSel = id; foldOpen('ilib/' + ((x && x.folder) || 'Lazy susans')); mutate(() => S.interiorLib.push({ id, name: 'New product', kind: (x && x.kind) || 'lazy', folder: (x && x.folder) || 'Lazy susans', part: '', price: '', minW: '', minH: '', minD: '' })); }
  else if (b.dataset.act === 'ilib-del') mutate(() => { S.interiorLib = S.interiorLib.filter(x => x.id !== b.dataset.id); });
}, true);

/* ----- 0.64.714 (Ayden 2026-12-28: "theres no way to add inserts in the interior tab like i asked", "i need a way to have
   nothing in a section for the interior so it doesnt auto load with shelves") -----
   Root cause: the Interior tab's right panel only offered five built-in kinds (shelf, roll-out, tray dividers, rod,
   separator); the shop's insert products (waste bins, lazy susans, organizers, Blum, closet...) were only in a library
   behind an "Inserts" toggle at the very bottom of the tab, below the drawing and off screen, and it refused every split
   opening. Now the picked opening's panel has an Insert pick of every product in Libraries › Inserts, for a whole
   opening and for a split one, and an Empty button that leaves the opening with nothing: no shelves, no inserts, and
   the automatic shelf count no longer fills it (row.shelves 0, split node k 0, side-by-side leaf shelves 0). */
// Kinds a split opening can hold (build.js interiorLayout places these at the split opening's width and height).
const INT_LEAF_KINDS = ['rollout', 'rotray', 'roshelf', 'traydiv', 'trash', 'pullout', 'other'];
// Kinds with their own control elsewhere (a drawer's insert, the whole-cabinet divider, Finished interior).
const INT_PICK_SKIP = ['drawerins', 'divider', 'finint'];
// The Insert pick for opening `to`: a row index, or a split opening's key (has '/').
function intPickSelect(c, to) {
  ensureInteriorLib(S);
  const leaf = String(to).includes('/'), i = +String(to).split(/[./]/)[0];
  const list = (S.interiorLib || []).filter(x => !INT_PICK_SKIP.includes(x.kind) && (!leaf || INT_LEAF_KINDS.includes(x.kind)));
  if (!list.length) return '';
  const folders = [...new Set([...INT_FOLDERS, ...list.map(intFolderOf)])].filter(f => list.some(x => intFolderOf(x) === f));
  const opt = x => { const why = leaf ? '' : intFitWhy(c, i, x); return `<option value="${esc(x.id)}"${why ? ' disabled' : ''}>${esc(x.name)}${why ? ' (' + esc(why) + ')' : ''}</option>`; };
  return `<label class="fs-row fs-inspick"><span>Insert</span><select data-intpick="${esc(c.id)}|${esc(String(to))}" aria-label="Add an insert from Libraries › Inserts to this opening">
    <option value="">Pick an insert…</option>${folders.map(f => `<optgroup label="${esc(f)}">${list.filter(x => intFolderOf(x) === f).map(opt).join('')}</optgroup>`).join('')}</select></label>`;
}
// Puts library product id into split opening key. Returns a message when it can't.
function inPutLib(c, key, id) {
  const x = intItem(id); if (!x) return 'That insert is not in Libraries › Inserts.';
  if (!INT_LEAF_KINDS.includes(x.kind)) return `A ${intName(x.kind).toLowerCase()} goes in a whole opening, not a split one.`;
  const T = insertType(x.kind), ri = +String(key).split('/')[0];
  let note = '';
  if (SHELF_BLOCKERS.includes(x.kind)) {
    // It fills the opening: another filling insert there comes out (a bin or pull-out moved here goes back to its fronts).
    (c.inserts || []).slice().forEach(it => { if (it && String(it.at) === key && SHELF_BLOCKERS.includes(it.type)) { note = (intItemOf(it) || {}).name || intName(it.type).toLowerCase(); if (LINK_INS.includes(it.type)) delete it.at; else c.inserts.splice(c.inserts.indexOf(it), 1); } });
  }
  const add = { type: x.kind, ...clone(T.def), ...(T.fields.includes('n') ? { n: 1 } : {}), row: ri, at: key, item: x.id };
  if (T.fields.includes('name')) add.name = x.name;
  if (+x.h > 0 && T.fields.includes('h')) add.h = +x.h;
  (c.inserts = c.inserts || []).push(add);
  return note ? `Took out the ${note}: the ${x.name} goes there now.` : '';
}
// Is opening `to` empty: no shelves and no inserts in it?
function intIsEmpty(c, to) {
  const s = String(to), ins = c.inserts || [];
  if (s.includes('/')) { const p = effParams(c), z = ((interiorLayout(c, p, computeFronts(c, p)).inner || {}).zones || []).find(q => q.key === s); return !!z && !(z.k | 0) && !ins.some(it => it && String(it.at) === s); }
  if (s.includes('.')) { const p = effParams(c), z = (interiorLayout(c, p, computeFronts(c, p)).colZones || []).find(q => q.cell === s); return !!z && !(z.k | 0); }
  const i = +s;
  return !qeRowShelves(c, i) && !ins.some(it => it && it.type !== 'divider' && (it.at === undefined || it.at === '') && it.row !== undefined && it.row !== '' && +it.row === i);
}
// Leaves opening `to` with nothing in it, and keeps it that way (the automatic shelf count no longer fills it).
function intEmpty(c, to) {
  const s = String(to), ins = c.inserts || [];
  if (s.includes('/')) {
    const n = typeof inNode === 'function' && inNode(c, s); if (n) n.k = 0;
    ins.slice().forEach(it => { if (it && String(it.at) === s) { if (LINK_INS.includes(it.type)) delete it.at; else ins.splice(ins.indexOf(it), 1); } });
    return;
  }
  if (s.includes('.')) { const lf = typeof fsLeaf === 'function' && fsLeaf(c, s); if (lf) lf.shelves = 0; return; }
  const i = +s, row = (c.rows || [])[i]; if (!row) return;
  qeFreezeShelves(c); row.shelves = 0;
  // Its inserts come out (the same as × on each of them).
  ins.slice().forEach(it => { if (it && it.type !== 'divider' && (it.at === undefined || it.at === '') && it.row !== undefined && it.row !== '' && +it.row === i) ins.splice(ins.indexOf(it), 1); });
}
function intEmptyBtn(c, to) {
  const on = intIsEmpty(c, to);
  return `<button class="btn sm fs-add${on ? ' on' : ''}" data-act="int-empty" data-id="${esc(String(to))}" aria-pressed="${on}" title="Nothing in this opening: no shelves and no inserts, and the automatic shelves leave it empty">${intPic('empty')}Empty</button>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-act="int-empty"]'); if (!b || b.disabled) return;
  const c = qeCab(); if (!c) return;
  e.stopPropagation(); e.preventDefault();
  mutate(() => intEmpty(c, b.dataset.id));
}, true);
document.addEventListener('change', e => {
  const el = e.target; if (!el.matches || !el.matches('select[data-intpick]')) return;
  const v = el.value; if (!v) return;
  const s = el.dataset.intpick, j = s.indexOf('|'), c = cab(s.slice(0, j)), to = s.slice(j + 1); if (!c) return;
  let msg = '';
  mutate(() => { msg = to.includes('/') ? inPutLib(c, to, v) : intApply(c, +to, v); });
  if (msg) flash(msg);
}, true);
