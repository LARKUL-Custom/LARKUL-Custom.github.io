// App: UI state, room shell, inspector, drag and drop, actions, keyboard and boot.
'use strict';
const ui = {
  tab: 'room', sel: null, placing: null, drawWalls: false, dock: '', dockOpen: false, railShut: false, ptab: { cab: 'size', wall: 'size' }, view: { x: -30, y: -40, w: 240, h: 160 },
  drawing: null, typed: '', mouse: null, ghost: null, ghostLib: null, drag: null, edrag: null, elevWall: 'w2', libSel: 'b-2d1dr',
  partSel: null, cutPick: null, cutPickOpen: false, exportFmt: 'cnc', exportUnits: 'in', px: 1, src: 'cabinets', viewMode: 'plan', render3d: false, hidden3d: false, wallOp: 1, cutaway: true, layers: {},
  hwKind: 'slide', dropCab: null, cutRoom: 'all', setRoom: null, dims: { cab: true, fronts: false },
  open: {}, des3d: false,
};
// Main toolbar, in Mozaik's order, then the libraries that sit behind the Libraries menu.
// Shop order, left to right: set up the job, draw it, dress it, then order, price and cut it.
const MAIN_TABS = [['job', 'Job'], ['settings', 'Settings'], ['room', 'Room'], ['countertops', 'Tops'], ['moldings', 'Molding'], ['pricing', 'Pricing'], ['cutlist', 'Cutlist'], ['carve', 'Carve']];
const LIB_TABS = [['library', 'Products'], ['materials', 'Materials'], ['doors', 'Doors'], ['hardware', 'Hardware'], ['inserts', 'Inserts'], ['drawers', 'Drawer boxes'], ['panels', 'Applied panels'], ['faceframes', 'Face frames'], ['parts', 'Part templates'], ['cnctools', 'CNC tools'], ['vcshapes', 'V-carve shapes'], ['rules', 'Rules'], ['prices', 'Prices']];
// The Designer opens from Products (and from a cabinet); it has no button of its own.
const HIDDEN_TABS = [['designer', 'Designer'], ['shop', 'Shop view'], ['export', 'Order']];
const TABS = [...MAIN_TABS, ...LIB_TABS, ...HIDDEN_TABS];
const TAB_ICONS = {
  job: '<rect x="3" y="7" width="14" height="10" rx="1.5"/><path d="M7.5 7V5h5v2M3 11h14"/>',
  settings: '<path d="M4 5h12M4 10h12M4 15h12"/><circle cx="8" cy="5" r="1.8"/><circle cx="13" cy="10" r="1.8"/><circle cx="6" cy="15" r="1.8"/>',
  room: '<path d="M3 17V3h14v9M3 9h5M12 17h5v-5"/>',
  library: '<rect x="4" y="3" width="12" height="14" rx="1"/><path d="M4 8h12M10 8v9M8 5.5h4M8.5 12v2M11.5 12v2"/>',
  designer: '<path d="M4 16l1-4 8-8 3 3-8 8zM11.5 5.5l3 3"/>',
  countertops: '<path d="M2 8h16v3H2zM4 11v6M16 11v6"/>',
  moldings: '<path d="M3 4h14v3c-3 0-4 2-4 4H3z"/><path d="M3 15h14"/>',
  cutlist: '<rect x="3" y="3" width="14" height="14" rx="1"/><path d="M3 9h14M9 3v14"/>',
  carve: '<path d="M4 4l6 12 6-12"/><path d="M7 4h6"/>',
  pricing: '<path d="M3 10.5V3.5h7l7 7-7 7z"/><circle cx="7" cy="7.5" r="1.3"/>',
  export: '<path d="M3 4h2l2 9h9l1.5-6H6"/><circle cx="8" cy="16" r="1.3"/><circle cx="14.5" cy="16" r="1.3"/>',
  libs: '<path d="M4 3v14M8 3v14M12 4l3.5 12.5"/>',
};
const TAB_TONES = { job: 'indigo', settings: 'slate', room: 'teal', library: 'amber', designer: 'violet', countertops: 'stone', moldings: 'rose', cutlist: 'green', carve: 'rose', pricing: 'teal', export: 'blue', libs: 'amber', materials: 'amber', doors: 'violet', hardware: 'slate', panels: 'stone', parts: 'green' };
const tabIcon = k => `<span class="tabic tone-${TAB_TONES[k] || 'slate'}"><svg viewBox="0 0 20 20" aria-hidden="true">${TAB_ICONS[k]}</svg></span>`;
const RENDER = () => ({ job: renderJob, settings: renderSettings, room: renderRoom, designer: renderDesigner, library: renderLibrary, materials: renderMaterials, doors: renderDoors, hardware: renderHardware, countertops: renderCountertops, moldings: renderMoldings, panels: renderPanels, faceframes: renderFaceFrames, inserts: renderInserts, drawers: renderDrawerBoxes, parts: renderPartTemplates, cnctools: renderCncTools, vcshapes: renderVcShapes, rules: renderRules, shop: renderShop, cutlist: renderCutlist, carve: renderCarve, pricing: renderPricing, prices: renderPriceLib, export: renderExport });
function fixSel() {
  if (ui.sel && ui.sel.type === 'cab' && !cab(ui.sel.id)) ui.sel = null;
  if (ui.sel && ui.sel.type === 'wall' && !wall(ui.sel.id)) ui.sel = null;
  if (ui.sel && ui.sel.type === 'shape' && !shapeById(ui.sel.id)) ui.sel = null;
  if (ui.sel && ui.sel.type === 'fixt' && !fixtById(ui.sel.id)) ui.sel = null;
  if (ui.sel && ui.sel.type === 'top' && !(typeof topRunByKey === 'function' && topRunByKey(ui.sel.id))) ui.sel = null;
  if (!wall(ui.elevWall)) { const c = S.cabinets[0]; ui.elevWall = c ? c.wall : S.walls[0] ? S.walls[0].id : null; }
  if (!libItem(ui.libSel) && !(String(ui.libSel || '').startsWith('shape:') && shapeLibItem(ui.libSel.slice(6)))) ui.libSel = S.library[0] && S.library[0].id;
  if (ui.placing && !libItem(ui.placing) && !shapeLibItem(String(ui.placing).replace(/^shape:/, '')) && !fixtPreset(String(ui.placing).replace(/^fixt:/, ''))) ui.placing = null;
}
function render() { return typeof nearWindow === 'function' ? nearWindow(renderNow) : renderNow(); }
function renderNow() {
  // Order lives on the Pricing page now (what to buy and the files to send).
  if (ui.tab === 'export') { ui.tab = 'pricing'; ui.priceView = 'order'; }
  LBL = labels(); fixSel();
  const libOn = LIB_TABS.some(([k]) => k === ui.tab) || ui.tab === 'designer';
  document.body.classList.toggle('room-on', ui.tab === 'room');
  setHTML($('#tabs'), MAIN_TABS.map(([k, l]) => `<button role="tab" data-act="tab" data-id="${k}" aria-selected="${ui.tab === k}">${tabIcon(k)}<span>${l}</span></button>`).join('')
    + `<button data-act="libmenu" id="libbtn" aria-haspopup="menu" aria-expanded="${!$('#libmenu').hidden}" aria-selected="${libOn}">${tabIcon('libs')}<span>${libOn ? [...LIB_TABS, ...HIDDEN_TABS].find(([k]) => k === ui.tab)[1] : 'Libraries'} ▾</span></button>`);
  setHTML($('#libmenu'), LIB_TABS.map(([k, l]) => `<button role="menuitem" data-act="tab" data-id="${k}" aria-current="${ui.tab === k}">${l}</button>`).join(''));
  const jn = $('#jobname'); if (document.activeElement !== jn) jn.value = S.job.name;
  setHTML($('#roomsel'), roomOptsHTML(true));
  TABS.forEach(([k]) => { $('#tab-' + k).hidden = ui.tab !== k; });
  if (ui.tab !== 'room') $('#quickedit').hidden = true;
  if (ui.tab !== 'room') $('#dock').innerHTML = '';
  $('#main').classList.toggle('is-room', ui.tab === 'room');
  renderLibNav(libOn);
  $('[data-act="undo"]').disabled = !undoStack.length;
  $('[data-act="redo"]').disabled = !redoStack.length;
  showSaveState();
  RENDER()[ui.tab]();
}
/* ---------- Library side list (Mozaik style): every library one click away, with how many items each holds ---------- */
const LIB_NAV = [
  ['Cabinets', [['library', 'stack', 'amber'], ['doors', 'door', 'violet'], ['faceframes', 'face', 'teal'], ['panels', 'ends', 'stone'], ['inserts', 'shelf', 'green'], ['drawers', 'box', 'blue']]],
  ['Materials and hardware', [['materials', 'palette', 'blue'], ['hardware', 'sliders', 'slate'], ['parts', 'list', 'teal']]],
  ['Shop', [['prices', 'tag', 'green'], ['cnctools', 'cube', 'indigo'], ['vcshapes', 'edit', 'rose'], ['rules', 'ruler', 'amber']]],
];
function libCount(k) {
  try {
    return { library: S.library.filter(x => x.cat !== 'Shape').length + (S.shapeLib || []).length, materials: S.materials.length, doors: S.doorStyles.length, hardware: S.hardware.length, inserts: INSERT_TYPES.length, drawers: S.matTemplates.drawer.length, panels: S.panels.length, faceframes: S.faceFrames.length, parts: S.partTemplates.length, cnctools: CNC_LIB.tools.length, vcshapes: VC_LIB.items.length, rules: RULES.length, prices: PRICES.length }[k];
  } catch (_) { return undefined; }
}
function renderLibNav(on) {
  const nav = $('#libnav'), main = $('#main');
  nav.hidden = !on; main.classList.toggle('lib-on', on);
  if (!on) return;
  const cur = ui.tab === 'designer' ? 'library' : ui.tab;
  const name = k => LIB_TABS.find(([x]) => x === k)[1];
  setHTML(nav, `<div class="ln-head"><span class="tabic tone-amber"><svg viewBox="0 0 20 20" aria-hidden="true">${TAB_ICONS.libs}</svg></span><b>Libraries</b></div>`
    + LIB_NAV.map(([g, items]) => `<div class="ln-group"><div class="ln-gh">${g}</div>${items.map(([k, ic, tone]) => {
      const n = libCount(k);
      return `<button class="ln-item tone-${tone}" data-act="tab" data-id="${k}" aria-current="${cur === k ? 'page' : 'false'}"><span class="ln-ic">${icon(ic)}</span><span class="ln-l">${name(k)}</span>${n == null ? '' : `<span class="ln-n">${n}</span>`}</button>`;
    }).join('')}</div>`).join(''));
  const it = LIB_NAV.flatMap(([, x]) => x).find(([k]) => k === cur);
  if (it) { main.style.setProperty('--libtone', `var(--t-${it[2]})`); main.style.setProperty('--libic', `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="#000" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[it[1]]}</svg>`)}")`); }
}
function select(sel, keepMulti) {
  ui.sel = sel; if (!keepMulti) { ui.multi = []; ui.multiW = []; }
  ui.sofPick = null; // soffits.js: picking anything else drops the picked soffit
  ui.beamPick = null; // beams.js: and the picked beam
  if (sel && sel.type === 'cab') { const c = cab(sel.id); if (c) ui.elevWall = c.wall; }
  renderRoom();
}
function goTab(id) { $('#libmenu').hidden = true; ui.tab = id; try { localStorage.setItem(KEY + '.tab', id); } catch (_) {} render(); if (id === 'room') requestAnimationFrame(roomAgain); 
  // Phones: the section tabs slide sideways; keep the one you're on in view.
  if (isPhone()) requestAnimationFrame(() => { const t = document.querySelector('#tabs [aria-selected="true"]'); if (t && t.scrollIntoView) t.scrollIntoView({ block: 'nearest', inline: 'center' }); });
}
// 0.64.642: coming back to the room tab drew the plan twice (once as the tab shows, again a frame later in case it was
// drawn before the tab had its size). The second time is now only when the plan's or elevation's size did change.
function roomAgain() { if (ui.tab === 'room' && (ui.viewMode === '3d' || viewSizeNew(ui.viewMode))) renderRoom(); }

/* ---------- Room shell ---------- */
const SOURCES = [['cabinets', 'Products'], ['faces', 'Faces'], ['doors', 'Doors'], ['materials', 'Materials'], ['hardware', 'Hardware'], ['moldings', 'Moldings']];
// The library rail can fold away to a slim tab, so the plan and elevation get the room.
// On a phone the library is a sheet that slides up over the drawing instead, and starts closed.
const phoneQuery = matchMedia('(max-width: 760px)');
const isPhone = () => phoneQuery.matches;
const railShut = () => isPhone() ? !ui.libOpen : ui.railShut;
function renderRail() {
  const shut = railShut(), phone = isPhone();
  $('#tab-room').classList.toggle('rail-shut', shut);
  const t = $('#railtab');
  t.innerHTML = phone ? (shut ? `${icon('plus')}<span>Add</span>` : `${icon('close')}<span>Close library</span>`)
    : shut ? `${icon('chevr')}<span>Library</span>` : `${icon('chevl')}<span>Hide library</span>`;
  t.title = shut ? 'Show the library' : 'Hide the library';
  t.setAttribute('aria-expanded', String(!shut));
}
phoneQuery.addEventListener('change', () => { ui.libOpen = false; if (ui.tab === 'room') renderRoom(); });
// Products tree, like Mozaik's: top groups, then folders inside each. Shapes live here too.
const LIB_GROUPS = [['base', 'Base Cabinets'], ['wall', 'Wall Cabinets'], ['tall', 'Tall Cabinets'], ['filler', 'Fillers and Trim'], ['counter', 'Countertop Cabinets'], ['hood', 'Hoods'], ['shelf', 'Floating Shelves'], ['mantel', 'Fireplace Mantels'], ['special', 'Specialty']];
// 0.60.6 (Ayden 2026-11-20): one Classification pick for a product (Base, Wall, Tall, Fillers, ..., Specialty).
// Base, Wall and Tall also set how it is built (cat). Any other class asks once more which way it is built.
const CLASS_CAT = { base: 'Base', wall: 'Wall', tall: 'Tall' };
function classFields(ref, o) {
  const g = libGroup(o), own = CLASS_CAT[g];
  return fld('Classification', ref, 'group', g, 'select', { options: LIB_GROUPS.map(([v, l]) => ({ v, l: l.replace(/ Cabinets$/, ' cabinet') })) })
    + (own ? '' : fld('Built as', ref, 'cat', o.cat, 'select', { options: [{ v: 'Base', l: 'Base cabinet' }, { v: 'Wall', l: 'Wall cabinet' }, { v: 'Tall', l: 'Tall cabinet' }] }));
}
function libGroup(l) {
  // Shop-made products (desk, slat wall, privacy panel…) were saved as 'made', a group the lists never showed: they are Specialty.
  if (l.group) return l.group === 'made' ? 'special' : l.group;
  // 0.64.303 (Ayden 2026-12-08, the Wall Hood Cabinet: "thats just a cabinet, i would remove it from hoods"): a hood is a hood
  // product (Mozaik hood or group 'hood'), never a wall cabinet guessed from its name.
  if (l.cat === 'Wall') return 'wall';
  return l.cat === 'Tall' ? 'tall' : 'base';
}
function libFolder(l) {
  if (l.folder) return l.folder;
  const n = l.name || '';
  if (/sink/i.test(n)) return 'Sink Bases';
  if (/corner|lazy|blind/i.test(n)) return 'Corner';
  if (/oven|micro|fridge|refrig|dishw|appliance/i.test(n)) return 'Appliance';
  if (/pantry|broom|utility/i.test(n)) return 'Pantries';
  if (l.cat === 'Base' && /drawer/i.test(n) && !/door/i.test(n)) return 'Base Drawers';
  return 'Standard';
}
const shapeGroup = l => l.group || (/shelf/i.test(l.name) ? 'shelf' : 'special');
const shapeFolder = l => l.folder || (l.plane === 'flat' ? 'Tops' : 'Panels');
function loadFavs() { try { return JSON.parse(localStorage.getItem(KEY + '.favs') || '[]'); } catch (_) { return []; } }
function shapeButton(l) {
  const b = shapeBox(l.pts), o = shapeLocal(l).out, k = Math.max(b.w, b.h), on = ui.placing === 'shape:' + l.id, m = mat(l.mat);
  return `<button class="srcitem libbtn${on ? ' on' : ''}" data-act="shape-pick" data-id="${l.id}" data-drag="shape:${l.id}" title="${esc(l.name)}"><svg class="shpico" viewBox="${-k * 0.08} ${-k * 0.08} ${k * 1.16} ${k * 1.16}" aria-hidden="true"><polygon style="fill:${esc((m && m.color) || '#d6b07c')}" points="${o.map(p => `${r3(p.x)},${r3(l.plane === 'flat' ? p.y : b.h - p.y)}`).join(' ')}"/></svg><span><span class="nm">${esc(l.name)}</span><span class="ab">${esc(l.name)}</span><span class="dm">${fmtLen(b.w)} × ${fmtLen(b.h)} · ${l.plane === 'flat' ? 'flat' : 'upright'}</span></span></button>`;
}
// The Products tree from the main screen design: a search box, then category heads that open to folders and products.
// Search keeps matching products with their categories opened, and everything under a matching category or folder.
function productTree() {
  const favs = ui.favs || (ui.favs = loadFavs()), q = (ui.libFind || '').trim().toLowerCase(), fold = ui.libFold || (ui.libFold = {});
  // An imported model library (like Mozaik's Appliances and Graphics) is its own library on the switch, never mixed in.
  if (ui.libView && !modelLibs().includes(ui.libView)) ui.libView = null;
  const mv = ui.libView;
  const all = mv ? modelTreeItems(mv) : S.library.filter(l => l.cat !== 'Shape').map(l => ({ key: l.id, g: libGroup(l), f: libFolder(l), name: l.name, html: libButton(l, 'lib-pick', ui.placing === l.id) }))
    .concat((S.shapeLib || []).map(l => ({ key: 'shape:' + l.id, g: shapeGroup(l), f: shapeFolder(l), name: l.name, html: shapeButton(l) })))
    // 0.64.661 (Ayden 2026-12-22 "that would really clean up our library"): windows, doors, sinks and appliances are
    // added from the Room tab's parts now, so they leave the tree. A search still finds them, and favorites stay.
    .concat(fixtTreeItems().filter(x => q || favs.includes(x.key))).concat(typeof decorTreeItems === 'function' ? decorTreeItems() : []);
  const wrap = x => `<div class="lw">${x.html}<button class="favbtn${favs.includes(x.key) ? ' on' : ''}" data-act="lib-fav" data-id="${esc(x.key)}" title="${favs.includes(x.key) ? 'Remove from Favorites' : 'Add to Favorites'}" aria-label="Favorite ${esc(x.name)}">★</button></div>`;
  const groups = mv ? modelGroups(mv) : [...LIB_GROUPS, ...(q ? [FIXT_GROUP] : []), ...(typeof DECOR_GROUP !== 'undefined' && DECOR_LIB.length ? [DECOR_GROUP] : [])], gname = g => (groups.find(([k]) => k === g) || [])[1] || '';
  const hit = x => !q || x.name.toLowerCase().includes(q) || gname(x.g).toLowerCase().includes(q) || x.f.toLowerCase().includes(q);
  const list = all.filter(hit);
  const head = (k, label, n, shut, cls) => `<button class="${cls}" data-act="lib-fold" data-id="${esc(k)}" aria-expanded="${!shut}"><span class="arr" aria-hidden="true">${shut ? '▸' : '▾'}</span><span>${label}</span>${n ? `<span class="ct">${n}</span>` : ''}</button>`;
  const fav = list.filter(x => favs.includes(x.key)), favShut = !q && fold.fav;
  const favGrp = fav.length ? `<div class="lgrp lg-fav">${head('fav', '★ Favorites', fav.length, favShut, 'lgrp-h')}${favShut ? '' : `<div class="grp">${fav.map(wrap).join('')}</div>`}</div>` : '';
  const body = groups.map(([g, gl]) => {
    const items = list.filter(x => x.g === g); if (q && !items.length) return '';
    const shut = !q && fold[g], folders = [...new Set(items.map(x => x.f))];
    const inner = !items.length ? '<div class="note show">Nothing here yet.</div>' : folders.length === 1 ? `<div class="grp">${items.map(wrap).join('')}</div>`
      : folders.map(f => { const fk = g + '/' + f, fs = !q && (fk in fold ? fold[fk] : g.startsWith('mdl') || g === 'decor'), fi = items.filter(x => x.f === f); return `<div class="lfold">${head(fk, esc(f), fi.length, fs, 'lfold-h')}${fs ? '' : `<div class="grp">${fi.map(wrap).join('')}</div>`}</div>`; }).join('');
    return `<div class="lgrp lg-${g}">${head(g, gl, items.length, shut, 'lgrp-h')}${shut ? '' : inner}</div>`;
  }).join('');
  // libtop: the picture, library switch and search stay put at the top while the tree under them scrolls.
  return `<div class="libtop"><div class="libpeek" id="libpeek">${libPeekHTML(ui.libPeek || ui.placing)}</div>`
    + `<select id="libset" aria-label="Product library" title="Which product library to draw from">${PRODUCT_LIBS.map(x => `<option value="${x.id}"${!mv && (S.libSet || 'main') === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}${modelLibs().map(l => `<option value="mdl:${esc(l)}"${mv === l ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`
    + `<input id="libfind" type="search" placeholder="Search…" value="${esc(ui.libFind || '')}" aria-label="Search products"></div>`
    + `<div class="ptree">${favGrp}${body || '<div class="note show">No products match.</div>'}</div>`
    + `<div class="row-actions libnew"><button class="btn sm" data-act="designer-new" title="Make a new cabinet for the library">${icon('plus')}Cabinet</button><button class="btn sm" data-act="shape-new" title="Make a new shape for the library">${icon('plus')}Shape</button><button class="btn sm" data-act="models-import" title="Import models: bring in a whole folder of SketchUp models, after the SketchUp export has run on it">${icon('upload')}Import</button></div><div class="note show" id="mdlprog" hidden></div>`;
}
// Picture of the product under the mouse (or the one being placed) above the tree, like Mozaik's preview.
// With nothing to show it says how to start: drag a product onto the drawing.
function libPeekHTML(id) {
  // Appliances, fixtures and shapes get their picture and size too, not just cabinets.
  if (typeof id === 'string' && id.startsWith('fixt:')) {
    const d = fixtPreset(id.slice(5)), late = url => { const img = document.querySelector('#libpeek img[data-peek="' + id + '"]'); if (img) img.src = url; };
    const url = d && typeof fixtPeek3D === 'function' ? fixtPeek3D(d, late) : null;
    if (d) return `<div class="lp-pic lp-fx">${url ? `<img src="${url}" data-peek="${esc(id)}" alt="">` : `<svg viewBox="0 0 20 20" aria-hidden="true">${FIXT_ICON[d.kind === 'sink' && d.bowls > 1 ? 'sink2' : d.kind] || ''}</svg>`}</div><div class="lp-name">${esc(d.name)}</div><div class="lp-dim">${fmtLen(d.w)} × ${fmtLen(d.h)}${d.d ? ' × ' + fmtLen(d.d) : ''}</div>`;
  }
  if (typeof id === 'string' && id.startsWith('shape:')) {
    const l = shapeLibItem(id.slice(6)); if (l) { const b = shapeBox(l.pts); return `<div class="lp-pic lp-shp">${seThumb(l.pts, l.plane !== 'flat')}</div><div class="lp-name">${esc(l.name)}</div><div class="lp-dim">${fmtLen(b.w)} × ${fmtLen(b.h)} × ${fmtLen(l.thick)}</div>`; }
  }
  const l = id && typeof id === 'string' && !id.includes(':') && libItem(id);
  if (!l || l.cat === 'Shape') return `<div class="lp-empty"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1"/><path d="M14 7h7m-3-3 3 3-3 3M7 14v7m-3-3 3 3 3-3"/></svg><span>Drag a product onto the drawing</span></div>`;
  let pic = '';
  const late = url => { const img = document.querySelector('#libpeek img[data-peek="' + l.id + '"]'); if (img) img.src = url; };
  const url = typeof libPeek3D === 'function' ? libPeek3D(l, late) : null;
  if (url) pic = `<img src="${url}" data-peek="${esc(l.id)}" alt="">`;
  else try { const c = newCab(S, l, null, 1, 0); c.id = '_peek'; pic = frontPreviewSVG(c, 150); } catch (_) { pic = miniFront(l); }
  return `<div class="lp-pic">${pic}</div><div class="lp-name">${esc(l.name)}</div><div class="lp-dim">${fmtLen(l.w)} × ${fmtLen(l.h)} × ${fmtLen(l.d)}</div>`;
}
document.addEventListener('mouseover', e => {
  const b = e.target.closest && e.target.closest('.ptree .libitem[data-id], .ptree .fixtbtn[data-id], .ptree [data-act="shape-pick"][data-id]'); if (!b) return;
  const k = b.classList.contains('fixtbtn') ? 'fixt:' + b.dataset.id : b.dataset.act === 'shape-pick' ? 'shape:' + b.dataset.id : b.dataset.id;
  const el = document.getElementById('libpeek'); if (!el || ui.libPeek === k) return;
  ui.libPeek = k; el.innerHTML = libPeekHTML(ui.libPeek);
});
function renderSources() {
  renderRail();
  const SRC_IC = { cabinets: 'box', faces: 'face', doors: 'door', materials: 'palette', hardware: 'sliders', moldings: 'stack' };
  setHTML($('#srctabs'), SOURCES.map(([k, l]) => `<button data-act="src" data-id="${k}" aria-pressed="${ui.src === k}" title="${l}">${icon(SRC_IC[k])}<span>${l}</span></button>`).join(''));
  const item = (drag, inner, title) => `<button class="srcitem" data-act="src-apply" data-drag="${drag}" title="${esc(title || '')}">${inner}</button>`;
  let h = '';
  if (ui.src === 'shapes') ui.src = 'cabinets';
  if (ui.src === 'cabinets') h = productTree();
  else if (ui.src === 'faces') h = `<div class="faces col">${FACE_PRESETS.map(fp => item('face:' + fp.id, `${faceIcon(fp.rows)}<span>${esc(fp.name)}</span>`, 'Drag onto a cabinet, or click to apply to the selected one')).join('')}</div>`;
  else if (ui.src === 'doors') h = doorPickList(S.doorTemplates).map(d => { const ds = doorStyle(d.door); return item('doorT:' + d.id, `${swatch(mat(ds.mat), 26)}<span><span class="nm">${esc(d.name)}</span><span class="dm">${esc(ds.name)}</span></span>`); }).join('') + `<button class="btn sm" data-act="tab" data-id="doors">Edit door templates</button>`;
  else if (ui.src === 'materials') h = `<div class="eyebrow">Cabinet materials</div>${S.matTemplates.cabinet.map(t => item('cabMatT:' + t.id, `${swatch(mat(t.carcass), 26)}<span><span class="nm">${esc(t.name)}</span></span>`)).join('')}<div class="eyebrow">Drawer materials</div>${S.matTemplates.drawer.map(t => item('drawerMatT:' + t.id, `${swatch(mat(t.sides), 26)}<span><span class="nm">${esc(t.name)}</span></span>`)).join('')}<button class="btn sm" data-act="tab" data-id="materials">Edit materials</button>`;
  else if (ui.src === 'hardware') h = HW_KINDS.filter(([k]) => ['slide', 'hinge', 'pull'].includes(k)).map(([k, l]) => `<div class="eyebrow">${l}</div>${hwOf(k).map(x => item('hw:' + x.id, `<span class="hwdot ${k}"${k === 'pull' ? ` style="background:${esc(x.finish)}"` : ''}></span><span><span class="nm">${esc(x.name)}</span></span>`)).join('')}`).join('') + `<button class="btn sm" data-act="tab" data-id="hardware">Edit hardware</button>`;
  else if (ui.src === 'moldings') h = S.moldings.map(m => item('mold:' + m.id, `${swatch(mat(m.mat), 26)}<span><span class="nm">${esc(m.name)}</span><span class="dm">${fmtLen(m.h)} × ${fmtLen(m.d)}</span></span>`)).join('') + item('mold:', '<span class="sw none"></span><span><span class="nm">No molding</span></span>') + `<button class="btn sm" data-act="tab" data-id="moldings">Quick molding</button>`;
  setHTML($('#srclist'), `<div class="note">${ui.src === 'cabinets' ? (isPhone() ? 'Tap one, then tap near a wall.' : 'Drag onto a wall, or click and then click a wall.') : 'Drag onto a cabinet in any view, or click to apply to the selected cabinet.'}</div>` + h);
  { const ls = document.getElementById('libset'); if (ls) ls.value = ui.libView ? 'mdl:' + ui.libView : (S.libSet || 'main'); }
}
// Room viewer: the same live 3D view on the whole screen with a list of views down the side, like Mozaik's.
// Clicking and double-clicking cabinets still works in it.
// The 3D Layers menu: what to show, how see-through the walls are, and the cutaway.
function renderLayers3d() {
  const el = $('#layerpop'); if (!el) return;
  const L = layers3d(), pct = Math.round((ui.wallOp ?? 1) * 100), off = LAYERS3D.filter(([k]) => !L[k]).length;
  $('#layers3d summary').innerHTML = `${icon('stack')}Layers${off ? ` <span class="ct">${off} off</span>` : ''}`;
  setHTML(el, `<div class="eyebrow">Show</div>${LAYERS3D.map(([k, l]) => `<label class="chk"><input type="checkbox" data-layer="${k}"${L[k] ? ' checked' : ''}>${l}</label>`).join('')}
    <div class="eyebrow">Walls</div><label class="wallop">Opacity <input type="range" id="wallop" min="0" max="100" step="5" value="${pct}" aria-label="Wall opacity"><b id="wallopv">${pct}%</b></label>
    <label class="chk"><input type="checkbox" data-layer="_cutaway"${ui.cutaway ? ' checked' : ''}>Hide walls in front of the camera (as you orbit)</label>
    <div class="row-actions"><button class="btn sm" data-act="layers-all">Show everything</button><button class="btn sm" data-act="layers-faces">Faces only</button><button class="btn sm" data-act="layers-inside">Inside only</button></div>`);
}
function saveLayers3d() { try { localStorage.setItem(KEY + '.layers', JSON.stringify({ layers: ui.layers, wallOp: ui.wallOp, cutaway: ui.cutaway, hideWalls: ui.cutaway })); } catch (_) {} if (roomViewer) buildRoom3D(); renderLayers3d(); }
document.addEventListener('change', e => {
  const k = e.target.dataset && e.target.dataset.layer; if (!k) return;
  if (k === '_cutaway') ui.cutaway = e.target.checked; else ui.layers = { ...ui.layers, [k]: e.target.checked };
  saveLayers3d();
  if (k === 'glass') render();
});
document.addEventListener('input', e => {
  if (e.target.id !== 'wallop') return;
  ui.wallOp = +e.target.value / 100; $('#wallopv').textContent = e.target.value + '%';
  if (!saveLayers3d.q) saveLayers3d.q = requestAnimationFrame(() => { saveLayers3d.q = 0; if (roomViewer) buildRoom3D(); });
});
document.addEventListener('change', e => { if (e.target.id === 'wallop') saveLayers3d(); });
function renderFull3d() {
  const on = !!ui.full3d && ui.viewMode === '3d', side = $('#fullside'), b = $('#full3d');
  $('#tab-room').classList.toggle('full3d', on); document.body.classList.toggle('full3d-on', on);
  b.innerHTML = on ? `${icon('close')}Exit full screen` : `${icon('expand')}Full screen`; b.setAttribute('aria-pressed', String(on));
  side.hidden = !on; if (!on) { side.innerHTML = ''; return; }
  const vs = curRoom().views || [], c = ui.sel && ui.sel.type === 'cab' && cab(ui.sel.id);
  const it = (id, label, on) => `<button class="fv${on ? ' on' : ''}" data-act="fv" data-id="${esc(id)}">${label}</button>`;
  side.innerHTML = `<div class="fullhead"><h2 class="ph2">${icon('cube')}${esc(curRoom().name)}</h2></div>
    <div class="eyebrow">Views</div>${it('persp', 'Perspective')}${it('iso', 'Isometric')}${it('top', 'Top down')}${it('close', 'Close up')}${it('fit', 'Whole room')}
    ${S.walls.length ? `<div class="eyebrow">Walls</div>${S.walls.map(w => it('wall:' + w.id, `Facing ${wallName(w)}`)).join('')}` : ''}
    <div class="eyebrow">Saved views</div>${vs.map(v => it('saved:' + v.id, esc(v.name), v.id === ui.view3d)).join('') || '<div class="note show">None yet. Use Save view at the top.</div>'}
    ${c ? `<div class="eyebrow">Selected</div><div class="fvsel">${esc(c.name)} ${esc(LBL[c.id] || '')}</div>${it('sel', 'Zoom to it')}<button class="fv" data-act="ed-open" data-id="${c.id}">Cabinet editor</button>` : ''}
    <div class="fullfoot"><button class="btn primary" data-act="full3d">${icon('close')}Exit full screen</button></div>`;
}
function fullView(id) {
  ensureRoomViewer(); const v = roomViewer;
  if (id.startsWith('wall:')) { ui.elevWall = id.slice(5); view3dPreset(v, 'front'); }
  else if (id.startsWith('saved:')) { const vw = (curRoom().views || []).find(x => x.id === id.slice(6)); if (vw) { ui.view3d = vw.id; v.setView(vw); renderViews3d(); } }
  else view3dPreset(v, id);
  renderFull3d();
}
function toggleFull3d(on = !ui.full3d) {
  ui.full3d = on; if (on && ui.viewMode !== '3d') { setView('3d'); return; }
  renderRoom(); requestAnimationFrame(() => { if (roomViewer) { roomViewer.resize(); roomViewer.requestRender(); } });
}
// The Open all / Open Cabinet / Open Door button (what is open and what is picked).
function renderOpenCtl() {
  const anyOpen = S.cabinets.some(c => ui.open[c.id]);
  const oc = ui.sel && ui.sel.type === 'cab' && cab(ui.sel.id), ocOn = oc && openable(oc);
  // 0.64.249: a picked curtain or blind opens with the same button.
  const of0 = ui.sel && ui.sel.type === 'fixt' && typeof softMoves === 'function' && fixtById(ui.sel.id), of = of0 && (of0.kind === 'window' ? winCover(of0) : of0), ofOn = of && softMoves(of);
  // 0.64.514: a picked room door (the walk-through cabinet doors too) opens with it as well (fixtToggle).
  const odOn = !ofOn && of0 && typeof fixtDoorKey === 'function' && fixtDoorKey(of0), odNow = odOn && fixtOpenNow(of0);
  setHTML($('#openctl'), `<button data-act="open-all" aria-pressed="${anyOpen}" title="Open or close every door and drawer in this room">${vic('Open all')}<span>${anyOpen ? 'Close All' : 'Open All'}</span></button>`
    + (ofOn ? `<button data-act="fixt-open" data-id="${of0.id}" aria-pressed="${softOpenNow(of)}" title="Open or close the selected ${softUp(softMoveOf(of)) ? 'blind' : 'curtain'} (O, or double-click it)">${vic('Open all')}<span>${softUp(softMoveOf(of)) ? (softOpenNow(of) ? 'Lower Blind' : 'Raise Blind') : (softOpenNow(of) ? 'Close Curtain' : 'Open Curtain')}</span></button>`
    : odOn ? `<button data-act="fixt-open" data-id="${of0.id}" aria-pressed="${odNow}" title="Open or close the selected door (O, or double-click it in 3D)">${vic('Open all')}<span>${odNow ? 'Close Door' : 'Open Door'}</span></button>`
    : `<button data-act="open-toggle" data-id="${ocOn ? oc.id : ''}" aria-pressed="${!!(ocOn && ui.open[oc.id])}"${ocOn ? '' : ' disabled'} title="${ocOn ? 'Open or close the doors and drawers of the selected cabinet (O)' : 'Select a cabinet with doors or drawers, or a curtain or blind, to open it'}">${vic('Open all')}<span>${ocOn && ui.open[oc.id] ? 'Close Cabinet' : 'Open Cabinet'}</span></button>`));
}
// 0.64.585 (Ayden 2026-12-18: "fix the walk, when opening doors it freezes again and stutters"): opening or shutting a
// door or drawer redrew the whole room screen (renderRoom): the side panel, the item list and the bottom panel, whose
// Molding tab works out every molding run of the room (Covered Bridge kitchen 220 ms on his PC), Tops 20 ms, Helper
// 30 ms. Nothing there shows what is open, so every tap on a front in Walk (and in the 3D view) froze the picture for
// that long before the door began to move. Only what shows what is open is drawn again now: the Open buttons, the plan
// or elevation on screen (open doors drawn) and the cabinet editor's front picture.
function renderOpenState() {
  if (ui.tab !== 'room') return;
  renderOpenCtl();
  if (ui.viewMode === 'plan') renderPlan();
  if (ui.viewMode === 'elev') renderElev();
  if (ui.quick) renderQuick();
}
function renderRoom() {
  // Opening or closing fronts (setOpen) changes nothing that is built: the shut fronts and the 3D room stay as they are.
  const keep = renderRoom.keep3d; renderRoom.keep3d = false;
  if (!keep) clearDoorLimits();
  if (ui.tab !== 'room') return;
  LBL = labels();
  renderSources();
  if (typeof gplBar === 'function') gplBar(); // 0.64.528: drawing into a ghost option
  if (typeof smRender === 'function') smRender(); // 0.64.643: Site measure with a digital tape (tape.js)
  // View bar pills, from the main screen design: views, Draw, dimensions, open all.
  setHTML($('#viewmode'), [['plan', 'Plan view (1)', 'Plan'], ['elev', 'Elevation view (2)', 'Elevation'], ['3d', '3D view (3)', '3D']].map(([k, l, ic]) => `<button data-act="viewmode" data-id="${k}" aria-pressed="${ui.viewMode === k}" title="${l}" aria-label="${l}">${vic(ic)}</button>`).join('')
    // 0.64.469: the 3D in a window of its own, to watch on the second screen while working in plan or elevation (pop3d.js).
    + (typeof pop3Open === 'function' && !isPhone() ? `<button data-act="pop3d" class="pop3btn" aria-pressed="${pop3On()}" title="${pop3On() ? '3D is in its own window. Click to put it back here.' : '3D in its own window: drag it to your other screen and watch the 3D build as you work in the plan or elevation'}" aria-label="3D in its own window">${vic('Pop out')}</button>` : ''));
  setHTML($('#dimctl'), `<span class="seglbl" title="Dimensions">${vic('Dimensions')}</span>` + [['cab', 'Cabinet', 'Show cabinet sizes'], ['fronts', 'Door', 'Show door and drawer front sizes']].map(([k, l, t]) => `<button data-act="dims" data-id="${k}" aria-pressed="${!!ui.dims[k]}" title="${t}">${l}</button>`).join('') + (typeof vChainBtn === 'function' ? vChainBtn() : '') + (typeof mdBtn === 'function' ? mdBtn() : ''));
  const dm = ui.drawMold;
  const drawBtn = (act, on, ic, l, t) => `<button data-act="${act}" aria-pressed="${on}" title="${t}" class="drawbtn">${on ? icon('check') : vic(ic)}<span>${on ? 'Done' : l}</span></button>`;
  setHTML($('#drawctl'), `<span class="seglbl">Draw</span>${drawBtn('walls-draw', !!ui.drawWalls, 'Walls', 'Walls', 'Draw walls (W). Right-click or Esc stops.')}${drawBtn(dm === true ? 'gmold-stop' : 'gmold-draw', dm === true, 'Molding', 'Molding', 'Draw molding runs along the walls. Right-click or Esc ends a run; again stops drawing.')}${drawBtn(dm === 'top' ? 'gmold-stop' : 'gtop-draw', dm === 'top', 'Tops', 'Tops', 'Draw countertops along the walls. Right-click or Esc ends a top; again stops drawing.')}`);
  renderOpenCtl();
  // Every cabinet and shape in the room by name and number, grouped by wall, to select without clicking it.
  const cur = ui.sel && (ui.sel.type === 'cab' ? ui.sel.id : ui.sel.type === 'shape' ? 'shape:' + ui.sel.id : ui.sel.type === 'fixt' ? 'fixt:' + ui.sel.id : ui.sel.type === 'top' ? 'top:' + ui.sel.id : '');
  const topsN = countertopRuns().filter(r => r.on);
  const byWall = w => [...S.cabinets.filter(c => c.wall === w.id).sort((a, b) => a.off - b.off).map(c => [c.id, `${c.name} ${LBL[c.id]}`]), ...(S.shapes || []).filter(x => x.wall === w.id).map(x => ['shape:' + x.id, x.name || 'Shape']), ...(S.fixtures || []).filter(x => x.wall === w.id).map(x => ['fixt:' + x.id, fixtName(x)]), ...topsN.filter(r => r.wall === w.id).map(r => ['top:' + r.key, `Countertop: ${r.generic ? r.name || 'Top' : 'Top ' + (topsN.indexOf(r) + 1)}`])];
  setHTML($('#itemsel'), `<option value="">Select item…</option>` + S.walls.map(w => { const it = byWall(w); return it.length ? `<optgroup label="${wallName(w)}">${it.map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`).join('')}</optgroup>` : ''; }).join(''));
  $('#views').dataset.mode = ui.viewMode;
  if (typeof psSync === 'function') psSync();
  // 0.64.514: Zoom to selected doubles as Close up (the middle of the room) when no cabinet is picked: no new button.
  { const b = $('#v3sel'), on = !!(ui.sel && ui.sel.type === 'cab'); b.disabled = false; b.dataset.id = 'close'; b.textContent = on ? 'Zoom to selected' : 'Close up'; b.title = on ? 'Zoom in on the picked cabinet' : 'Back to the middle of this room, close up (Fit shows everything)'; }
  const wi = S.walls.findIndex(w => w.id === ui.elevWall), nb = d => S.walls.length > 1 && wi >= 0 ? S.walls[((wi + d) % S.walls.length + S.walls.length) % S.walls.length] : null;
  [[-1, '#elevprev'], [1, '#elevnext']].forEach(([d, sel]) => { const b = $(sel), w = nb(d); b.hidden = !w; if (w) { b.title = (d < 0 ? 'Previous: ' : 'Next: ') + wallName(w); b.querySelector('span').textContent = wallName(w); } });
  renderLayers3d();
  renderViews3d();
  $('#render3d').innerHTML = `${icon('sun')}Realistic`; $('#render3d').setAttribute('aria-pressed', String(!!ui.render3d && !ui.hidden3d));
  { const st = typeof steadyNow === 'function' && steadyNow(), sb = $('#steady3d'); if (sb) { sb.innerHTML = `${icon(st ? 'check' : 'sun')}Steady light`; sb.hidden = !(ui.render3d && !ui.hidden3d); sb.classList.toggle('on', st); sb.setAttribute('aria-pressed', String(st)); } }
  { const sp = $('#sunpick'), real = !!ui.render3d && !ui.hidden3d && !(typeof steadyNow === 'function' && steadyNow()); if (sp) { sp.hidden = !real; const r = $('#sunhour'); if (r && typeof SUN !== 'undefined' && +r.value !== SUN.hour) r.value = SUN.hour; const l = $('#sunlbl'); if (l && typeof sunLabel === 'function') l.textContent = sunLabel(SUN.hour); } }
  { const b = $('#lightsoff3d'); if (b) { const off = typeof lightsOffNow === 'function' && lightsOffNow(); b.innerHTML = `${icon('bulb')}${off ? 'Lights on' : 'Lights off'}`; b.hidden = !(ui.render3d && !ui.hidden3d) || (typeof steadyNow === 'function' && steadyNow()); b.classList.toggle('on', off); b.setAttribute('aria-pressed', String(off)); } }
  if (typeof renderRoomWalkBtn === 'function') renderRoomWalkBtn();
  { const b = $('#photo3d'); if (b) { b.innerHTML = `${icon('camera')}Photo render`; b.hidden = !(ui.render3d && !ui.hidden3d); } }
  { const b = $('#blender3d'); if (b) { b.innerHTML = `${icon('download')}Blender`; b.hidden = !(ui.render3d && !ui.hidden3d); } }
  $('#hidden3d').innerHTML = `${icon('cube')}Hidden line`; $('#hidden3d').setAttribute('aria-pressed', String(!!ui.hidden3d));
  $('[data-act=snap3d]').innerHTML = `${icon('camera')}Save image`;
  { const b = $('[data-act=walkexp]'); if (b) b.innerHTML = `${icon('walk')}Walk file`; }
  $('[data-act=co-open]').innerHTML = `${icon('print')}Cutout card`;
  renderFull3d();
  const sel = $('#elevwall');
  setHTML(sel, S.walls.map(w => `<option value="${w.id}"${w.id === ui.elevWall ? ' selected' : ''}>${wallName(w)} · ${fmtLen(wg(w).L, 1)}</option>`).join('') || '<option>No walls yet</option>');
  // 0.64.642 (Ayden 2026-12-21: "the actual program runs bad on the iPad"): the panels first. The item panel under the
  // drawing changes height as a cabinet is picked or let go (a thin strip with nothing picked), and it took that height
  // a frame later, so every pick drew the plan two or three times (at the old height, at the panel's default height, then
  // at its own) and a touch screen waited for all of them. Now the panel is sized first and the plan drawn once.
  renderProps(); renderDock(); renderQuick();
  if (ui.viewMode === 'plan') renderPlan();
  if (ui.viewMode === 'elev') renderElev();
  if (ui.viewMode === '3d' && !(keep && roomViewer)) { ensureRoomViewer(); buildRoom3D(); }
  else if (typeof pop3On === 'function' && pop3On()) { if (!keep) pop3Soon(); pop3Bar(); }
  if (ui.viewMode !== 'plan') renderHint();
  // 0.64.506: the Realistic 3D of this room (floor plan, elevation) and the other rooms got ready in spare moments.
  if (typeof roomsWarmSoon === 'function') roomsWarmSoon();
}
function ensureRoomViewer() {
  if (roomViewer) return;
  roomViewer = new Viewer3D($('#room3d'), id => { if (id && String(id).startsWith('top:')) { topSelect(id.slice(4)); return; } if (id) select({ type: shapeById(id) ? 'shape' : fixtById(id) ? 'fixt' : 'cab', id }); else if (ui.sel) select(null); });
  // 0.64.365: the 3D view keeps its shadows while only the camera moves, and skips hardware hidden in shut cabinets (view3d.js).
  if (roomViewer.ok) { roomViewer.shKeep = true; roomViewer.hwKeep = true; }
  // 0.64.639: on a phone or tablet its Realistic look draws within a pixel budget and steps down while turning (real3d.js touchPR3).
  if (roomViewer.ok) { roomViewer.prBudget = true; roomViewer.resize(); }
  // 0.64.668: Light 3D mode (lite3d.js) is for this view only.
  if (roomViewer.ok) roomViewer.liteOk = true;
  roomViewer.onDouble = id => shapeById(id) ? editShape(id) : fixtById(id) ? (typeof fixtToggle === 'function' && fixtToggle(fixtById(id)), null) : openQuick(id);
  viewers.push(roomViewer);
}

// Saves the 3D view as a PNG: to Files › Cabinet Designer in the hub, or as a download outside it.
function saveRoomImage() {
  ensureRoomViewer();
  const url = roomImage(); if (!url) return flash('3D is not available in this browser');
  const bin = atob(url.split(',')[1]), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: 'image/png' }), clean = t => String(t || '').replace(/[^\w -]/g, '').trim();
  const name = `${clean(S.job.name) || 'job'} ${clean((curRoom() || {}).name) || 'room'} render.png`;
  // 0.64.89: into the job's Renderings folder.
  if (inHub()) return saveToJob(new File([blob], name, { type: 'image/png' }), 'render').then(w => flash('Picture saved to ' + w), e => flash('Could not save: ' + e.message));
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000); flash('Picture downloaded');
}

/* ---------- Inspector (right) and details dock (below the views) ---------- */
// The side panel, with a small switch at the bottom for its gray help text (same as Look and feel).
// It can fold to a thin strip so the plan gets the width. Walls and shapes open it, since their only editor is here.
const wideQuery = matchMedia('(max-width: 960px)');
const propsShut = () => !!ui.propsShut && !wideQuery.matches && !(ui.sel && (ui.sel.type === 'wall' || ui.sel.type === 'shape' || ui.sel.type === 'fixt'));
function renderProps() {
  const el = $('#props'), room = $('#tab-room'), shut = propsShut();
  if (room && room.classList.contains('props-shut') !== shut) { room.classList.toggle('props-shut', shut); requestAnimationFrame(relayoutView); }
  if (shut) { setHTML(el, `<button class="railtab pstrip" data-act="props-toggle" title="Show the side panel" aria-expanded="false">${icon('chevl')}<span>${ui.sel && ui.sel.type === 'cab' ? 'Cabinet' : 'Room'} details</span></button>`); return; }
  // Built off screen, then only the changes go into the panel, so it does not flash or lose its scroll.
  const tmp = el.cloneNode(false); tmp.removeAttribute('id');
  renderPropsBody(tmp);
  if (!tmp.innerHTML) return setHTML(el, '');
  const hid = look.help !== 'show';
  tmp.insertAdjacentHTML('beforeend', `<div class="notesw"><button class="linkbtn" data-act="look" data-id="help:${hid ? 'show' : 'hide'}">${icon('eye')}${hid ? 'Show help text' : 'Hide help text'}</button>${wideQuery.matches ? '' : `<button class="linkbtn" data-act="props-toggle" title="Fold this panel to give the drawing more room">${icon('chevr')}Hide panel</button>`}</div>`);
  setHTML(el, tmp);
}
function renderPropsBody(el = $('#props')) {
  if (multiIds().length > 1) { el.innerHTML = multiProps(); return; }
  if (multiWIds().length > 1) { el.innerHTML = multiWallProps(); return; }
  if (ui.sel && ui.sel.type === 'cab') { const c = cab(ui.sel.id); if (c) { el.innerHTML = cabProps(c); return; } }
  if (ui.sel && ui.sel.type === 'wall') { const w = wall(ui.sel.id); if (w) { el.innerHTML = wallProps(w); return; } }
  if (ui.sel && ui.sel.type === 'shape') { const s = shapeById(ui.sel.id); if (s) { el.innerHTML = shapeProps(s); return; } }
  if (ui.sel && ui.sel.type === 'fixt') { const f = fixtById(ui.sel.id); if (f) { el.innerHTML = fixtProps(f); return; } }
  const j = S.job, rm = curRoom(), n = {}; S.cabinets.forEach(c => n[c.cat] = (n[c.cat] || 0) + 1);
  el.innerHTML = `<div class="psec"><div class="pshead"><h2 class="ph2">${icon('home')}${esc(rm.name)}</h2><button class="btn" data-act="tab" data-id="job">All rooms</button></div>
    <div class="stats3"><div class="t-wall"><b>${S.walls.length}</b><span>walls</span></div><div class="t-base"><b>${n.Base || 0}</b><span>base</span></div><div class="t-upper"><b>${n.Wall || 0}</b><span>wall</span></div><div class="t-tall"><b>${n.Tall || 0}</b><span>tall</span></div></div>
    ${saveNote ? `<div class="warnbox">${esc(saveNote)}</div>` : ''}</div>
  <div class="psec">${fld('Room name', 'room:' + rm.id, 'name', rm.name, 'text')}
    <label class="checkrow">${ctl('room:' + rm.id, 'add', !!rm.add, 'bool', { label: 'Addition' })} <span>Addition: priced on its own, apart from the bid total</span></label>
    ${fld('How many of this room', 'room:' + rm.id, 'count', roomN(rm), 'int')}<div class="note">${roomN(rm) > 1 ? `Drawn once, counted ${roomN(rm)} times in pricing, the Quote, cut lists, the CNC file and orders. Changes here are in every one.` : 'For identical rooms (like 13 units the same): draw it once and put how many here. It is priced and cut that many times.'}</div>
    <div class="note">Click a cabinet or a wall to edit it. Room settings are on the Settings tab, under Job dashboard.</div><button class="btn" data-act="set-dash">${icon('home')}Job dashboard</button>${typeof smOpen === 'function' ? `<button class="btn" data-act="sm-open" title="Measure the room on site, box by box: ceiling, each wall, each window and door. Takes a Reekon T1 or T1M digital tape in keyboard mode.">${icon('ruler')}Site measure</button>` : ''}
    ${S.job.labelStyle !== 'type' ? `<div class="note">Cabinets here are numbered #${rm.block || ''}01 and up. They keep their numbers as you edit; renumber to put them back in wall order.</div><button class="btn" data-act="renumber">${icon('list')}Renumber cabinets</button>` : ''}</div>
  <div class="psec how">${secHead('hint', 'How to', 'blue')}
    <p><b>Walls:</b> press <kbd>W</kbd> or Draw walls, click each corner, click the first corner to close the room.</p>
    <p><b>Cabinets:</b> drag one from the left onto a wall, or click it in the list and click a wall.</p>
    <p><b>Keys:</b> <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> plan, elevation, 3D · <kbd>W</kbd> draw walls · <kbd>F</kbd> full screen 3D · <kbd>D</kbd> measure · <kbd>Shift</kbd>-click keeps placing the same cabinet.</p>
    <p><b>Picked cabinet:</b> <kbd>Enter</kbd> editor · <kbd>O</kbd> open or close · <kbd>H</kbd> rehinge (no hinged cabinet picked: helper on or off) · <kbd>M</kbd> move by a distance · arrows nudge along the wall (plan) · <kbd>Del</kbd> remove.</p>
    <p><b>Ctrl</b> (Cmd): <kbd>Z</kbd> undo · <kbd>C</kbd> <kbd>X</kbd> <kbd>V</kbd> copy, cut, paste · <kbd>D</kbd> duplicate · <kbd>A</kbd> pick every cabinet.</p>
    <p>Lengths take 30 1/2, 30.5, 2' 6 1/2", 775mm or 77.5 cm, typed or from a digital tape (Site measure).</p></div>`;
}
function wallProps(w) {
  const g = wg(w), cs = S.cabinets.filter(c => c.wall === w.id);
  return `<div class="psec"><div class="pshead"><h2 class="ph2">${icon('wall')}${wallName(w)}</h2><div class="row-actions"><button class="btn danger" data-act="wall-del" data-id="${w.id}">${icon('trash')}Delete wall</button>${ui.drawWalls ? '<button class="btn primary" data-act="walls-stop">Stop drawing</button>' : ''}</div></div>
    <div class="note">${nCab(cs.length)} on this wall${cs.length ? '. Deleting the wall removes them.' : ''}</div>${typeof smOpen === 'function' && !ui.smOn ? `<div class="row-actions"><button class="btn sm" data-act="sm-open" title="Measure the room on site, box by box: ceiling, each wall, each window and door. Takes a Reekon T1 or T1M digital tape in keyboard mode.">${icon('ruler')}Site measure this room</button></div>` : ''}</div>
  ${typeof islandBox === 'function' ? islandBox(islandOf(w)) : ''}
  ${typeof wallFxBox === 'function' ? wallFxBox(w) : ''}
  ${typeof soffitWallBox === 'function' ? soffitWallBox(w) : ''}
  ${ptabs('wall', [['size', 'Wall settings', 'ruler']])}
  <div class="psec box">${secHead('ruler', 'Size and angle', 'teal')}${fld('Inside length', 'wall:' + w.id, 'len', insideLen(w), 'len')}${fld('Thickness', 'wall:' + w.id, 'thick', w.thick, 'len')}${fld('Ceiling height', 'wall:' + w.id, 'height', w.height, 'len')}
    ${fld('Angle (degrees)', 'wall:' + w.id, 'angle', wallAngle(w), 'num')}${angleDial(w)}
    <div class="note">Inside length is the room side, face to face between the walls at its ends. A new length moves the far end (the start, when only the far end meets another wall), and a new angle turns the wall around the corner it shares with another wall. Walls joined at the end that moves follow it. 0° points right, 90° points up the plan.</div></div>
  ${typeof wallDetailBox === 'function' && !w.hidden && !w.island ? wallDetailBox(w) : ''}
  ${typeof wwaBox === 'function' ? wwaBox(w) : ''}
  <div class="psec box">${secHead('wall', 'End caps', 'slate')}<div class="note">A short return off this wall. Cabinets and countertops stop against it like a wall. Left and right are as you face the cabinets. Right-click the wall to put one anywhere along it.</div>${capRows(w)}</div>`;
}
// Wall direction in degrees, counterclockwise from pointing right on the plan (plan y grows downward).
const wallAngle = w => { const a = Math.atan2(-(w.y2 - w.y1), w.x2 - w.x1) * 180 / Math.PI; return Math.round(((a % 360) + 360) % 360 * 10) / 10; };
// Turns the wall to deg. It pivots on the end that meets other walls, so the room stays put and the free end swings.
function setWallAngle(w, deg) {
  const g = wg(w), r = deg * Math.PI / 180, ux = Math.cos(r), uy = -Math.sin(r);
  if (wallEndJoined(w, 'E') && !wallEndJoined(w, 'S')) moveWallEnd(w, 1, { x: w.x2 - ux * g.L - w.x1, y: w.y2 - uy * g.L - w.y1 });
  else moveWallEnd(w, 2, { x: w.x1 + ux * g.L - w.x2, y: w.y1 + uy * g.L - w.y2 });
}
// A small compass that shows the wall's direction, with quick buttons for the common angles.
function angleDial(w) {
  const a = wallAngle(w) * Math.PI / 180, x = 20 + Math.cos(a) * 15, y = 20 - Math.sin(a) * 15;
  return `<div class="angledial"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/><path d="M20 3v4M37 20h-4M20 37v-4M3 20h4"/><line x1="20" y1="20" x2="${x}" y2="${y}"/><circle class="tip" cx="${x}" cy="${y}" r="2.6"/></svg>
    <div class="anglebtns">${[0, 45, 90, 135, 180, 225, 270, 315].map(d => `<button class="btn sm${Math.abs(wallAngle(w) - d) < 0.05 ? ' on' : ''}" data-act="wall-angle" data-id="${w.id}:${d}">${d}°</button>`).join('')}</div></div>`;
}
// Small tab bar inside the right-hand panel, so only one group of inputs shows at a time.
function ptabs(kind, tabs) {
  if (!tabs.some(([k]) => k === ui.ptab[kind])) ui.ptab[kind] = tabs[0][0];
  return `<div class="ptabs" role="tablist">${tabs.map(([k, l, ic]) => `<button role="tab" data-act="ptab" data-id="${kind}:${k}" aria-selected="${ui.ptab[kind] === k}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>`;
}
function capRows(w) {
  const es = elevSide(w), sides = [{ v: es, l: 'Toward the cabinets' }, { v: -es, l: 'Other side' }];
  const ends = es === 1 ? [['S', 'Left'], ['E', 'Right']] : [['E', 'Left'], ['S', 'Right']];
  return ends.map(([end, label]) => {
    const cp = { ...capDefaults(w), side: es, ...(w['cap' + end] || {}) }, R = 'wcap:' + w.id + ':' + end;
    if (!capEndFree(w, end, cp.side)) return `<div class="capbox"><b>${label} end</b> <span class="muted">another wall joins it on that side, so it can't have an end cap</span></div>`;
    return `<div class="capbox${cp.on ? ' on' : ''}"><label class="checkrow">${ctl(R, 'on', cp.on, 'bool', { label: label + ' end cap' })} <b>${label} end cap</b></label>
      ${cp.on ? `<div class="grid2">${fld('Length', R, 'len', cp.len, 'len')}${fld('Thickness', R, 'thick', cp.thick, 'len')}${fld('Height', R, 'height', cp.height, 'len')}</div>${fld('Sticks out', R, 'side', cp.side, 'selnum', { options: sides })}` : ''}</div>`;
  }).join('') + (w.caps || []).map((cp, i) => {
    const R = 'wcapx:' + w.id + ':' + cp.id, k = capsOf(w).find(x => x.id === cp.id);
    return `<div class="capbox on"><div class="capx"><b>Custom end cap ${i + 1}</b><button class="btn sm danger" data-act="capx-del" data-id="${w.id}:${cp.id}" aria-label="Remove custom end cap ${i + 1}">${icon('trash')}</button></div>
      <div class="grid2">${fld('From left', R, 'from', capFromLeft(w, k), 'len')}${fld('Length', R, 'len', cp.len, 'len')}${fld('Thickness', R, 'thick', k.t, 'len')}${fld('Height', R, 'height', k.height, 'len')}</div>${fld('Sticks out', R, 'side', cp.side, 'selnum', { options: sides })}</div>`;
  }).join('') + `<div class="row-actions"><button class="btn sm" data-act="capx-add" data-id="${w.id}:">${icon('plus')}Add custom end cap</button></div>`;
}
// Custom cap position as the distance from the left end of the wall, looking at the cabinet side.
const capFromLeft = (w, k) => elevSide(w) === 1 ? k.a0 : wg(w).L - k.a1;
// Adds a custom end cap; a is an along-wall position (the middle of the wall when left out).
function addCustomCap(wid, a) {
  const w = wall(wid); if (!w) return;
  const t = w.thick, L = wg(w).L, at = isFinite(a) ? a - t / 2 : L / 2 - t / 2;
  mutate(() => { (w.caps = w.caps || []).push({ id: uid('cap'), a: r3(Math.max(0, Math.min(L - t, at))), len: CAP_LEN, thick: t, height: w.height, side: elevSide(w) }); settleWall(w); });
  select({ type: 'wall', id: wid }); flash('End cap added. Set its exact spot in the wall details.');
}
// After a cap moves, slide any cabinet it now overlaps to the nearest free spot.
function settleWall(w) { S.cabinets.filter(c => c.wall === w.id).forEach(c => settle(c)); }
const PANEL_MODES = [{ v: '', l: 'Automatic' }, { v: 'on', l: 'Always' }, { v: 'off', l: 'Never' }];
const FILL_MODES = [{ v: '', l: 'Automatic' }, { v: 'on', l: 'Fill any gap' }, { v: 'off', l: 'Never' }];
function endsNote(c) {
  const fl = fillersOf(c), say = end => { const f = fl.find(x => x.end === end); return f ? `filler ${fmtLen(f.gap)}` : hasPanel(c, end) ? 'end panel' : 'nothing'; };
  return `Left end: ${say('L')}. Right end: ${say('R')}.`;
}
// What sits at each end of a cabinet, with one row of buttons to change it: Auto, Filler, Panel or None.
const END_CHOICES = [['auto', 'Auto', '', ''], ['filler', 'Filler', 'on', 'off'], ['panel', 'Panel', 'off', 'on'], ['none', 'None', 'off', 'off']];
function endChoice(c, end) { const f = c['fill' + end] || '', pm = c['panel' + end] || ''; const m = END_CHOICES.find(x => x[2] === f && x[3] === pm); return m ? m[0] : ''; }
// 0.64.737 (Ayden 2026-12-28): how this end's filler or end panel meets the floor beside a toe kick (endToFloor, layout.js):
// it stops at the toe and the toe kick runs on under it, or it runs down to the floor. Shown on a base or tall with a toe.
function floorRow(c, end, f) {
  const pan = hasPanel(c, end); if ((!f && !pan) || c.cat === 'Wall' || !hasToe(c)) return '';
  const fl = endToFloor(c, end, f ? 'filler' : 'panel'), what = f && pan ? 'The filler and end panel' : f ? 'The filler' : 'The end panel';
  return `<div class="seg" role="group" aria-label="${end === 'L' ? 'Left' : 'Right'} end at the floor"><button data-act="cab-floor" data-id="${c.id}:${end}:toe" aria-pressed="${!fl}" title="${what} stop${f && pan ? '' : 's'} at the toe kick, and the toe kick runs on under ${f && pan ? 'them' : 'it'}">Toe runs under</button><button data-act="cab-floor" data-id="${c.id}:${end}:floor" aria-pressed="${fl}" title="${what} run${f && pan ? '' : 's'} down to the floor, and the toe kick stops at ${f && pan ? 'them' : 'it'}">To the floor</button></div>`;
}
function endRows(c) {
  if (typeof noAutoEnds === 'function' && noAutoEnds(c)) return '<div class="note">A panel or filler never gets automatic end panels or fillers of its own.</div>';
  const fl = fillersOf(c);
  return ['L', 'R'].map(end => {
    const f = fl.find(x => x.end === end), pick = endChoice(c, end);
    // 0.64.529: a filler or end panel shared with the cabinets stacked on or under this one (one piece up the stack).
    const carried = (f && f.carried) || (!f && !hasPanel(c, end) && typeof panelCarried === 'function' && panelCarried(c, end) && 'panel');
    const placedJoin = S.cabinets.some(P => P.pjAuto && P.pj0 && P.wall === c.wall && (P.side || 1) === (c.side || 1) && (((end === 'L') === ((c.side || 1) === 1)) ? Math.abs(P.off + P.w - c.off) < 0.05 : Math.abs(c.off + c.w - P.off) < 0.05) && P.elev < c.elev + c.h - 0.5 && P.elev + P.h > c.elev + 0.5);
    const now = f ? (f.carried ? `Filler ${fmtLen(f.gap)}, one piece with ${LBL[f.carried] || 'the cabinet'} below` : f.h > c.h + 0.01 ? `Filler ${fmtLen(f.gap)}, one piece ${fmtLen(f.h)} tall up the stack` : `Filler ${fmtLen(f.gap)}`)
      : hasPanel(c, end) ? 'End panel' : carried ? 'End panel of the cabinet below runs up it' : placedJoin ? 'Placed end panel, one piece up the stack' : 'Nothing';
    const stacked = typeof stackAt === 'function' && (stackAt(c, end, true, true) || stackAt(c, end, false, true)), apart = typeof joinOff === 'function' && joinOff(c, end);
    // Offered only where a piece is shared up the stack now, or the end was set apart.
    const shared = apart || (f && (f.carried || f.h > c.h + 0.01)) || carried || (panelPieces(c, end) || []).some(pc => pc.z1 > c.h + 0.01) || placedJoin;
    const joinBtn = stacked && shared ? `<button class="endjoin" data-act="cab-apart" data-id="${c.id}:${end}" aria-pressed="${!apart}" title="${apart ? 'Kept apart: this end has its own filler and end panel. Join to run one piece up the cabinets stacked on and under it' : 'One filler and one end panel run up the cabinets stacked on and under it at this end. Split to give this cabinet its own'}">${apart ? 'Join up the stack' : 'Split at the stack'}</button>` : '';
    return `<div class="endrow"><div class="endhead"><b title="Now: ${now}">${end === 'L' ? 'Left' : 'Right'}<span class="endw"> end</span></b><span class="note">${now}</span></div>
      <div class="seg" role="group" aria-label="${end === 'L' ? 'Left' : 'Right'} end">${END_CHOICES.map(([k, l]) => `<button data-act="cab-end" data-id="${c.id}:${end}:${k}" aria-pressed="${pick === k}">${l}</button>`).join('')}</div>
      ${f ? fld('Filler width', 'cabpos:' + c.id, end, r3(f.gap), 'len') : ''}${joinBtn}${floorRow(c, end, f)}
      ${!f && hasPanel(c, end) && c.cat === 'Base' ? `<div class="seg"><button data-act="cab-panelup" data-id="${c.id}:${end}" aria-pressed="${!!(c.panelUp && c.panelUp[end])}" title="The panel runs on up through the countertop to the cabinet standing on it (a hutch), and the top stops against it">Panel runs up past the top</button></div>` : ''}</div>`;
  }).join('');
}
function cabProps(c) {
  const lib = libItem(c.libId), id = c.id, R = 'cab:' + id;
  const b = buildParts(c);
  return `<div class="psec"><div class="pshead"><div class="cabtitle"><span class="chip cab">${LBL[id]}</span> <b>${esc(c.name)}</b></div></div>
    <div class="note">${lib ? esc(lib.name) : 'Custom'} · ${wallName(wall(c.wall))}, ${fmtLen(c.off, 1)} from its start</div>
    ${b.warn.map(w => `<div class="warnbox">${esc(w)}</div>`).join('')}${conflicts(c) ? '<div class="warnbox">This cabinet runs into a wall or another cabinet. Drag it, or change its width, to clear it.</div>' : ''}
  </div>
  ${typeof islandBox === 'function' ? islandBox(islandOfCab(c)) : ''}
  <div class="psec"><div class="note">Size, position, Edit, Open, Duplicate, Flip and Delete are in the panel under the drawing.</div></div>`;
}
/* ---------- Quick edit (double-click a cabinet) ---------- */
// Opens a room shape in the shape editor; Apply sends the edits back.
function editShape(id) {
  const s = shapeById(id); if (!s) return;
  ui.desMode = 'shape'; ui.shapeSel = null;
  mutate(() => { S.shapeDesign = { sourceLib: s.libId || null, editShape: s.id, name: s.name, plane: s.plane, pts: clone(s.pts), thick: s.thick, mat: s.mat }; });
  goTab('designer');
}
// Double-click opens the cabinet editor (it replaced the small quick edit popup).
function openQuick(id) { openEditor(id); }
function closeQuick() { ui.quick = null; ui.qeBig = false; renderQuick(); }
// The features people change most, on one screen next to a live front view. Every field saves as soon as it changes.
/* ---------- Quick edit: openings and interior ---------- */
const QE_TYPES = [['door', 'Door'], ['drawer', 'Drawer'], ['false', 'False front'], ['open', 'Open']];
// The front view with every opening clickable; the opening being edited is outlined.
function qeFaceSVG(c, qr, maxH = 340, inside = false) {
  const svg = frontPreviewSVG(c, maxH, Math.max(c.w, c.h) / 22, ui.open[c.id], inside), fr = computeFronts(c);
  if (inside) {
    // Inside view: each opening is the space behind its fronts, side to side, numbered, and clicked on its own.
    const lay = interiorLayout(c, effParams(c), fr), x0 = lay.t, w = c.w - 2 * lay.t, r = Math.max(1.4, Math.max(c.w, c.h) / 34);
    // Fillers, shelves and other Mozaik parts have no openings to click (no row, or too small to draw).
    const zh = lay.zones.filter(z => z.row != null && w > 0.6 && z[1] - z[0] > 0.6).map(z => `<g class="qe-zone${z.row === qr ? ' on' : ''}"><rect class="qe-hit in" data-act="qe-row" data-id="${z.row}" x="${x0 + 0.3}" y="${-z[1] + 0.3}" width="${w - 0.6}" height="${z[1] - z[0] - 0.6}"><title>Opening ${z.row + 1}</title></rect><circle class="qe-num" cx="${x0 + r + 0.6}" cy="${-z[1] + r + 0.6}" r="${r}"/><text class="qe-numt" x="${x0 + r + 0.6}" y="${-z[1] + r + 0.6}" font-size="${r * 1.2}">${z.row + 1}</text></g>`).join('');
    return svg.replace(/<\/svg>$/, zh + '</svg>');
  }
  const hits = fr.map(f => { const [a, b] = frontEX(f); return b - a < 0.25 ? '' : `<rect class="qe-hit${f.row === qr ? ' on' : ''}" data-act="qe-row" data-id="${f.row}" x="${a}" y="${-f.z1}" width="${b - a}" height="${f.z1 - f.z0}"><title>Opening ${f.row + 1}</title></rect>`; }).join('');
  return svg.replace(/<\/svg>$/, hits + '</svg>');
}
// Shelves an opening gets: its own count, or its share of the cabinet's shelf count.
function qeRowShelves(c, i) {
  const row = (c.rows || [])[i]; if (!row) return 0;
  if (row.shelves !== undefined && row.shelves !== '') return row.shelves | 0;
  const p = effParams(c), zs = interiorLayout(c, p, computeFronts(c, p)).shelfZones || [], n = Math.max(0, p.shelfCount | 0), k = zs.findIndex(z => z.row === i);
  return k < 0 ? 0 : Math.floor(n / zs.length) + (k < n % zs.length ? 1 : 0);
}
// Before one opening's shelves change, every opening keeps what it has now.
function qeFreezeShelves(c) {
  if ((c.rows || []).some(r => r.shelves !== undefined && r.shelves !== '')) return;
  const v = c.rows.map((r, i) => qeRowShelves(c, i)); c.rows.forEach((r, i) => { r.shelves = v[i]; });
}
// One opening (a row of the face). Splitting, joining and moving it are the tools above the drawing.
// part 'face' shows what the front is; 'inside' shows its shelves and fittings; anything else shows both.
function qeOpening(c, i, part) {
  const rows = c.rows || [], row = rows[i]; if (!row) return '';
  const R = 'sub:rows|cab:' + c.id, fr = computeFronts(c), f = fr.find(x => x.row === i), n = Math.max(1, row.count | 0);
  const kind = row.type === 'drawer' ? 'drawer' : row.type === 'false' ? 'falseFront' : 'door', dt = doorTpl(cabSet(c, 'doorT'));
  const styleOpts = [{ v: '', l: `Door template · ${(doorStyle(dt[kind]) || {}).name || ''}` }, ...doorStyleOpts(row.style)];
  const seg = (k, list, cur) => `<div class="seg" role="group">${list.map(([v, l]) => `<button data-act="qe-rowset" data-id="${i}:${k}:${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</div>`;
  const inside = row.type === 'door' || row.type === 'open', sh = qeRowShelves(c, i), own = rows.some(r => r.shelves !== undefined && r.shelves !== '');
  const ins = (c.inserts || []).map((it, k) => ({ it, k })).filter(({ it }) => it.row !== undefined && it.row !== '' && +it.row === i);
  const face = part !== 'inside', inner = part !== 'face' && inside;
  // Mozaik-style: every choice for the opening is one dropdown in a short list of label / value rows.
  const pick = (label, key, opts, cur) => `<label class="qe-pick"><span>${label}</span><select data-qepick="${i}:${key}" aria-label="${label}">${opts.map(([v, l]) => `<option value="${esc(String(v))}"${String(cur) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const typeNow = row.type === 'door' ? (n === 1 ? 'door1' : n === 2 ? 'door2' : 'doorN') : row.type;
  const typeOpts = [['door1', 'Door'], ['door2', 'Pair of doors'], ...(n > 2 && row.type === 'door' ? [['doorN', `${n} doors`]] : []), ['drawer', n > 1 ? `${n} drawers side by side` : 'Drawer'], ['false', 'False front'], ['open', 'Open']];
  return `<div class="psec box qe-open">${secHead('face', `Opening ${i + 1} of ${rows.length}`, 'violet')}
    <div class="note">${f ? `${fmtLen(f.x1 - f.x0, 1)} wide × ${fmtLen(f.z1 - f.z0, 1)} high${n > 1 ? `, ${n} side by side` : ''}` : ''}${fr.overfull ? ' · The openings add up to more than the cabinet. Make one shorter or use * on one.' : ''}</div>
    <div class="qe-picks">
    ${face ? `${pick('Type', 'type', typeOpts, typeNow)}
      ${row.type === 'door' && n === 1 ? pick('Hinge', 'hinge', [['', 'Default'], ['L', 'Left'], ['R', 'Right'], ['T', 'Top (lifts up)']], row.hinge || '') : ''}
      ${row.type === 'drawer' ? `<label class="qe-pick" title="Lower the front's top by this much so you see into the drawer over it (the box stays full height)"><span>Front drop</span>${fctl(R, i + '.drop', row.drop === undefined || row.drop === null ? '' : row.drop, 'len', { ph: String(rowDrop(c, { ...row, drop: '' })), blank: true, label: 'Front drop' })}</label>` : ''}
      ${row.type === 'drawer' ? `<label class="qe-pick" title="A plumbing (U-shaped) drawer: a notch this wide out of the back of the box for the sink drain. Blank = a plain box."><span>Plumbing notch</span>${fctl(R, i + '.plumbW', row.plumbW || '', 'len', { ph: 'none', blank: true, label: 'Plumbing notch width' })}</label>
        ${+row.plumbW > 0 ? `<label class="qe-pick" title="How far the notch reaches forward from the back of the box"><span>Notch depth</span>${fctl(R, i + '.plumbD', row.plumbD || '', 'len', { ph: '12', blank: true, label: 'Notch depth' })}</label>
        <label class="qe-pick" title="Moves the notch right of the drawer's centre (negative = left)"><span>Notch off centre</span>${fctl(R, i + '.plumbX', row.plumbX || '', 'len', { ph: '0', blank: true, label: 'Notch off centre' })}</label>` : ''}` : ''}
      ${row.type === 'false' ? pick('Pull', 'pull', [['', 'None'], ['1', 'Drawer pull']], (f ? f.pull : row.pull) ? '1' : '') : ''}
      ${row.type === 'open' ? '' : `<label class="qe-pick"><span>Style</span>${fctl(R, i + '.style', row.style || '', 'select', { options: styleOpts, label: 'Style' })}</label>`}
      ${row.type === 'open' ? '' : pick('Panel', 'pnl', [['', row.type === 'door' && c.pnl ? `Cabinet · ${(PANEL_SWAPS.find(p => p.v === c.pnl) || {}).l || ''}` : 'As the style'], ...PANEL_SWAPS.slice(1).map(p => [p.v, p.l])], row.pnl || '')}
      ${row.type === 'open' ? '' : pick('Opening shape', 'pshape', [['', 'As the style'], ...CUT_SHAPES.filter(p => p.v !== 'custom').map(p => [p.v || 'square', p.l])], row.pshape || '')}
      ${typeof mwSpot === 'function' && mwSpot(c, i) ? `<label class="qe-pick"><span>Microwave opening</span>${fctl('cab:' + c.id, 'mwH', mwClear(c), 'len', { label: 'Microwave opening height' })}</label>`
        : `<label class="qe-pick"><span>Height</span>${fctl(R, i + '.h', row.h, 'rowh', { ph: '*', label: 'Height' })}</label>`}` : ''}
    ${inner ? intContents(c, i) : ''}
    </div>
    ${part === 'inside' && !inside ? '<div class="note">Drawers and false fronts have nothing inside to set. Pick a door or open opening.</div>' : ''}
  </div>`;
}
// Dropdowns in the opening panel save as soon as they change.
document.addEventListener('change', e => {
  const el = e.target; if (!el.matches || !el.matches('select[data-qepick]')) return;
  const c = qeCab(), [si, key] = el.dataset.qepick.split(':'), i = +si, row = c && c.rows && c.rows[i], v = el.value; if (!row) return;
  mutate(() => {
    if (key === 'type') {
      if (v === 'door1' || v === 'door2') { row.type = 'door'; row.count = v === 'door2' ? 2 : 1; if (v === 'door2') delete row.hinge; }
      else if (v !== 'doorN') { if (row.type === 'door' && (row.count | 0) > 1 && v !== 'drawer') row.count = 1; row.type = v; }
    } else if (key === 'hinge') { if (v) row.hinge = v; else delete row.hinge; }
    else if (key === 'pnl' || key === 'pshape') { if (v) row[key] = v; else delete row[key]; }
    else if (key === 'pull') row.pull = !!v; // 0.64.3: false = no pull (a sink base's top false front has one unless told)
  });
});
// The whole-box fittings: a full height divider and a finished interior. Shelves are set opening by opening.
function qeInside(c) {
  const div = (c.inserts || []).map((it, k) => ({ it, k })).find(({ it }) => it.type === 'divider'), any = (c.inserts || []).length || c.finInt || qeRowsShelved(c);
  const tog = (on, l, act, title) => `<button class="btn sm${on ? ' primary' : ''}" ${act} aria-pressed="${!!on}" title="${title}">${icon(on ? 'check' : 'plus')}${l}</button>`;
  return `<div class="psec box qe-inside">${secHead('shelf', 'Whole cabinet', 'teal')}
    <div class="qe-addrow">${tog(div, 'Vertical divider', div ? `data-act="ins-del" data-ref="cab:${c.id}" data-i="${div.k}"` : `data-act="qe-divider" data-id="${c.id}"`, 'A full height divider down the middle')}${tog(c.finInt, 'Finished interior', `data-act="${c.finInt ? 'qe-finint-off' : 'qe-finint-on'}" data-id="${c.id}"`, 'For open shelving and glass doors')}
      ${any ? `<button class="btn sm danger" data-act="qe-clear-all" data-id="${c.id}">${icon('trash')}Empty the cabinet</button>` : ''}</div>
  </div>`;
}
const qeRowsShelved = c => (c.rows || []).some((r, i) => qeRowShelves(c, i));
// Every part this cabinet makes, as the cut list will have it.
function qeParts(c) {
  const ps = buildParts(c).parts, n = ps.reduce((a, p) => a + p.qty, 0);
  return `<div class="psec box">${secHead('list', `${n} parts`, 'teal')}<div class="tscroll"><table class="t qe-parts"><thead><tr><th>Part</th><th class="r">Qty</th><th class="r">Length</th><th class="r">Width</th><th>Material</th><th>Banding</th></tr></thead><tbody>
    ${ps.map(p => `<tr><td>${esc(p.name)}</td><td class="n">${p.qty}</td><td class="n">${fmtLen(p.L)}</td><td class="n">${fmtLen(p.W)}</td><td>${esc((mat(p.mat) || {}).name || '')}</td><td>${EDGE_KEYS.filter(k => p.band && p.band[k]).join(' ') || '<span class="muted">none</span>'}</td></tr>`).join('')}</tbody></table></div></div>`;
}
// Where the cabinet is and what it adds up to.
function qeInfo(c) {
  const w = wall(c.wall), fr = computeFronts(c), cnt = t => fr.filter(f => f.type === t).length, b = buildParts(c);
  const ps = typeof priceSheet === 'function' && priceSheet(), pr = ps ? priceCab(c, ps) : null;
  const sheets = {}; b.parts.forEach(p => { const m = mat(p.mat); if (m && m.kind === 'sheet') sheets[m.name] = (sheets[m.name] || 0) + p.L * p.W * p.qty / 144; });
  const row = (k, v) => `<tr><th>${k}</th><td>${v}</td></tr>`;
  return `<div class="psec box">${secHead('hint', 'Info', 'teal')}<table class="t qe-info"><tbody>
    ${row('Number', esc(LBL[c.id] || ''))}${row('Room', esc(curRoom().name))}${row('Wall', w ? `${wallName(w)}, ${fmtLen(c.off, 1)} from the left` : 'Not on a wall')}
    ${row('Type', esc(c.cat))}${row('Size', `${fmtLen(c.w, 1)} wide × ${fmtLen(c.h, 1)} high × ${fmtLen(c.d, 1)} deep, ${fmtLen(c.elev || 0, 1)} off the floor`)}
    ${row('Fronts', [[cnt('door'), 'door'], [cnt('drawer'), 'drawer front'], [cnt('false'), 'false front']].filter(([n]) => n).map(([n, l]) => `${n} ${l}${n > 1 ? 's' : ''}`).join(', ') || 'Open')}
    ${row('Grain match', { v: 'Vertical', h: 'Horizontal' }[c.grainMatch] || 'Off')}
    ${row('Parts', `${b.parts.reduce((a, p) => a + p.qty, 0)} parts`)}
    ${Object.entries(sheets).map(([n, sq]) => row(esc(n), `${sq.toFixed(1)} sq ft`)).join('')}
    ${pr ? row('Price', `${money(pr.total)} <span class="muted">before markup and tax, ${esc(ps.name)}</span>`) : ''}
  </tbody></table></div>`;
}
// The cabinet the face and interior tools act on: the editor's, or the Designer's when no editor is open.
const qeCab = () => ui.quick ? cab(ui.quick) : ui.tab === 'designer' && ui.desMode !== 'shape' ? cab('_designer') : null;
function renderQuick() {
  if (!ui.quick && ui.tab === 'designer') return renderDesigner();
  const el = $('#quickedit'), c = ui.quick && ui.tab === 'room' && qeCab();
  if (!c) { if (ui.quick && !qeCab()) ui.quick = null; el.hidden = true; el.innerHTML = ''; return; }
  ui.qeBig = true; return renderEditor(el, c);
}

// Tabs of the details dock: what each one shows depends on what is selected.
function dockTabs() {
  // A picked item's ends (Auto, Filler, Panel, None) are in its item bar, so there is no Ends tab (Ayden 2026-11-24).
  return [['item', 'Item', 'ruler'], ['tops', 'Tops', 'stack'], ['molding', 'Molding', 'stack'], ['tex', 'Textures', 'palette'], ['room', 'Room', 'home'], ['lights', 'Lights', 'sun'], ['layout', 'Layout', 'magnet'], ...(typeof helperDock === 'function' ? [['helper', helperTabLabel(), 'hint']] : [])];
}
function renderDock() {
  const el = $('#dock'); if (!el) return;
  const tabs = dockTabs(), sc = ui.sel && ui.sel.type === 'cab' && multiIds().length < 2 ? ui.sel.id : ui.sel && ui.sel.type === 'top' && ui.dock !== 'tops' ? 'top:' + ui.sel.id : null;
  // Picking a cabinet opens the panel on its Size tab; letting go of it puts the panel back as it was.
  if (sc !== ui.dockCab) {
    const was = ui.dockOpen;
    if (sc) { if (!ui.dockCab) ui.dockWas = ui.dockOpen; ui.dock = 'item'; ui.dockOpen = true; }
    else if (ui.dockCab && ui.dockWas !== undefined) { ui.dockOpen = ui.dockWas; ui.dockWas = undefined; }
    ui.dockCab = sc;
    if (was !== ui.dockOpen) requestAnimationFrame(relayoutView);
  }
  // 0.64.661: the Appliances tab is part of the Room tab now (its own parts: Sinks, Fridges, Ranges ...).
  if (ui.dock === 'appl' && typeof dockShowItems === 'function') { ui.dockSec = ui.dockSec || {}; ui.dockSec.room = ui.dockSec.room || 'range'; ui.dock = 'room'; }
  if (!tabs.some(([k]) => k === ui.dock)) ui.dock = tabs[0][0];
  // 0.64.242: the plan shows tops only with the Tops panel open, so it redraws when that opens or shuts.
  if (typeof planTopsOn === 'function') { const tm = planTopsOn(); if (ui.planTopsWas !== undefined && tm !== ui.planTopsWas) requestAnimationFrame(() => { const pl = $('#plan'); if (ui.tab === 'room' && pl && pl.getBoundingClientRect().width) renderPlan(); }); ui.planTopsWas = tm; }
  // Hidden panel (desktop, Ayden 2026-11-24 "a collapsible option for when you just want to view the program"):
  // a thin strip with the tab names and Show panel; clicking any of them opens it again. Remembered on this computer.
  if (ui.dockMin === undefined) { try { ui.dockMin = localStorage.getItem(KEY + '.dockmin') === '1'; } catch (_) { ui.dockMin = false; } }
  const mini = deskUI() && ui.dockMin;
  el.classList.toggle('dmin', !!mini);
  if (mini) {
    const tmp = el.cloneNode(false); tmp.removeAttribute('id');
    tmp.innerHTML = `<div class="dockmini">${tabs.map(([k, l, ic]) => `<button data-act="dock" data-id="${k}" title="Show the ${l} tab">${icon(ic)}${l}</button>`).join('')}<button class="dm-show" data-act="dock-min" title="Show the panel under the drawing">${icon('chevu')}Show panel</button></div>`;
    if (typeof dockExtras === 'function') dockExtras(tmp, el);
    setHTML(el, tmp);
    return;
  }
  const head = `<div class="dockhead"><div class="docktabs" role="tablist">${tabs.map(([k, l, ic]) => `<button role="tab" data-act="dock" data-id="${k}" aria-selected="${ui.dock === k}">${icon(ic)}${l}</button>`).join('')}${deskUI() ? `<button class="dm-hide" data-act="dock-min" title="Hide this panel to see more of the drawing">${icon('chevd')}Hide</button>` : ''}</div>
    <button class="btn" data-act="dock-toggle" aria-expanded="${ui.dockOpen}">${icon(ui.dockOpen ? 'close' : 'eye')}${ui.dockOpen ? 'Hide' : 'Show'}</button></div>`;
  // On the desktop main screen the panel under the drawing is always open.
  const open = ui.dockOpen || deskUI();
  el.classList.toggle('shut', !open);
  // Built off screen and laid out the same way, then only the changes go into the panel (no flash, scroll kept).
  const tmp = el.cloneNode(false); tmp.removeAttribute('id');
  // 0.64.661: tabs with parts show one part at a time (docksecs.js), so they fit the panel.
  const secs = open && typeof dockSecsHTML === 'function' ? dockSecsHTML(ui.dock) : null;
  tmp.innerHTML = head + (open ? `<div class="dockbody dock-${ui.dock}${secs ? ' dsecs' : ''}">${secs || dockBody(ui.dock)}</div>` : '');
  if (secs) dockNotesToTips(tmp);
  if (typeof dockExtras === 'function') dockExtras(tmp, el);
  setHTML(el, tmp);
  // 0.64.642: the panel takes its height now (it used to a frame later), so the plan or elevation drawn after it is drawn
  // once at its final size (renderRoom).
  if (typeof fitDock === 'function') fitDock(el);
  if (secs && typeof dockSecFit === 'function') requestAnimationFrame(dockSecFit);
}
function dockBody(k) {
  const rm = curRoom(), c = ui.sel && ui.sel.type === 'cab' && cab(ui.sel.id);
  if (k === 'tops') return `${roomCycleRow('dock-rooms')}${typeof topOpRow === 'function' ? topOpRow() : ''}${autoTopsCard(countertopRuns(), opts(S.countertops))}${genTopsCard(opts(S.countertops))}<div class="row-actions"><button class="btn sm" data-act="tab" data-id="countertops">Countertop styles</button></div>`;
  if (k === 'lights') return lightsCard();
  if (k === 'helper') return helperDock();
  if (k === 'appl') return applDock();
  if (k === 'tex') return texDock();
  if (k === 'molding') return `${typeof moldRunsCard === 'function' ? moldRunsCard() : ''}<div class="card cardbody">${autoMoldBox(moldingRuns())}</div>${typeof moldLookCard === 'function' ? moldLookCard() : ''}${genMoldsCard()}${typeof soffitBox === 'function' ? `<div class="card cardbody">${soffitBox()}</div>` : ''}${typeof beamBox === 'function' ? `<div class="card cardbody">${beamBox()}</div>` : ''}<div class="row-actions"><button class="btn sm" data-act="tab" data-id="moldings">Molding library and totals</button></div>`;
  if (k === 'room') return roomDockBody();
  if (k === 'item') { const x = multiIds().length < 2 && typeof xItem === 'function' && xItem(); return x ? itemBarX(x) : multiIds().length > 1 ? multiBar() : itemBar(c); }
  if (k === 'layout') {
    const L = lay();
    // Automatic fillers and panels are switched on the Item tab.
    return `<div class="dockgrid">${LAYOUT_FIELDS.filter(f => !['autoFillers', 'autoPanels', 'autoLights', 'winOnly'].includes(f.k)).map(f => `<div class="dockfld">${f.type === 'bool'
      ? `<label class="checkrow">${ctl('layout', f.k, L[f.k], 'bool', { label: f.label })} <b>${f.label}</b></label>`
      : fld(f.label, 'layout', f.k, L[f.k], f.type, { options: f.options })}${f.note ? `<div class="note">${f.note}</div>` : ''}</div>`).join('')}</div>
      <div class="row-actions"><button class="btn sm" data-act="refit-fillers">Fit fillers to cabinets at walls now</button><span class="note">These apply to the whole job.</span></div>`;
  }
  if (!c) return '';
  const id = c.id, R = 'cab:' + id;
  if (k === 'ends') return `<div class="dock-ends">${endRows(c)}</div>`;
  if (k === 'cab-tpl') return `<div class="dockgrid">
    ${fld('Cabinet materials', R, 'cabMatT', c.cabMatT || '', 'select', { options: setOpts('cabMatT', opts(S.matTemplates.cabinet), 'cab') })}
    ${fld('Drawer materials', R, 'drawerMatT', c.drawerMatT || '', 'select', { options: setOpts('drawerMatT', opts(S.matTemplates.drawer), 'cab') })}
    ${woodTpl(drawerMatT(cabSet(c, 'drawerMatT'))) ? fld('Drawer wood', R, 'drawerWood', c.drawerWood || '', 'select', { options: [...setOpts('drawerWood', woodOpts(woodThick(drawerMatT(cabSet(c, 'drawerMatT'))), c.drawerWood), 'cab'), ...woodOtherOpt()] }) : ''}
    ${fld('Door template', R, 'doorT', c.doorT || '', 'select', { options: setOpts('doorT', doorTplOpts(), 'cab') })}
    ${fld('Door panels', R, 'pnl', c.pnl || '', 'select', { options: PANEL_SWAPS })}
    ${fld('Door opening shape', R, 'pshape', c.pshape || '', 'select', { options: [{ v: '', l: 'As the style' }, ...CUT_SHAPES.filter(p => p.v !== 'custom').map(p => ({ v: p.v || 'square', l: p.l }))] })}
    ${fld('Pulls', R, 'pull', c.pull || '', 'select', { options: setOpts('pull', opts(hwOf('pull')), 'cab') })}
    ${fld('Drawer slide', R, 'slide', c.slide || '', 'select', { options: setOpts('slide', opts(hwOf('slide')), 'cab') })}
    ${fld('Hinge', R, 'hinge', c.hinge || '', 'select', { options: setOpts('hinge', opts(hwOf('hinge')), 'cab') })}
    ${fld('Part template', R, 'partT', c.partT || '', 'select', { options: setOpts('partT', opts(S.partTemplates), 'cab') })}
    ${fld('Applied panel fit', R, 'panelStyle', c.panelStyle || '', 'select', { options: setOpts('panelStyle', opts(S.panels), 'cab') })}
    ${fld('Top molding', R, 'molding', c.molding || '', 'select', { options: [{ v: '', l: 'None' }, ...opts(S.moldings)] })}
    ${fld('Base molding', R, 'baseMold', c.baseMold || '', 'select', { options: [{ v: '', l: 'None' }, ...opts(S.moldings)] })}
    <div class="checkrow"><label>${ctl('cabc:' + id, 'toeKick', toeOn(c), 'bool', { label: 'Raised base (feet or toe kick)' })} Feet / toe kick</label>${ctl('cabc:' + id, 'top', (c.construction || {}).top || 'full', 'select', { options: [{ v: 'full', l: 'Full top' }, { v: 'stretchers', l: 'Stretchers' }], label: 'Top' })}</div>
    </div>${SETTING_FIELDS.some(f => c[f]) ? `<div class="row-actions"><button class="btn sm" data-act="cab-follow" data-id="${id}">Use room settings for all of these</button></div>` : ''}`;
  if (k === 'cab-int') return interiorSection(R, c, 'cabp:' + id, c);
  if (k === 'cab-par') return `<div class="note">Changes here apply to this cabinet only.</div>${paramRows('cabp:' + id, effParams(c), c.params, c.libParams, c.cat, 'This cabinet', rm.params)}`;
  if (k === 'cab-cus') return `<div class="row-actions"><button class="btn sm" data-act="cust-add" data-ref="${R}">Add field</button><span class="note">Extra values that go out with the export.</span></div>${customRows(R, c.custom)}`;
  if (k === 'cab-out') {
    const b = buildParts(c), nParts = b.parts.reduce((a, p) => a + p.qty, 0);
    return `<div class="row-actions"><button class="btn sm primary" data-act="show-parts" data-id="${id}">Open parts</button><button class="btn sm" data-act="cab-to-lib" data-id="${id}">Save as library template</button><button class="btn sm" data-act="cab-to-designer" data-id="${id}">Open in Designer</button>
      <span class="note">${nParts} parts, ${b.parts.reduce((a, p) => a + p.ops.length * p.qty, 0)} machining operations</span></div>
      <table class="t bomt"><tbody>${Object.entries(b.bom).map(([n, q]) => `<tr><td>${esc(n)}</td><td class="n">${q}</td></tr>`).join('')}</tbody></table>`;
  }
  return '';
}

/* ---------- Placing and applying ---------- */
// 0.64.280 (Ayden 2026-12-07: placing uppers): a new wall cabinet hangs with its top lined up with the nearest upper on
// that wall side (like paste, clip.js pasteElevs), kept under the ceiling line; hoods and anything else keep their own.
function placeElev(l, g) {
  const e0 = +l.elev || 0;
  if (!l || l.cat !== 'Wall' || !g || !wall(g.wall) || hoodKind(l) || typeof pasteElevs !== 'function') return e0;
  const e = pasteElevs({ ...l, w: g.w || l.w, elev: e0 }, g.wall, g.side, g.off)[0];
  return isFinite(e) ? e : e0;
}
function placeCabinet(libId, g) {
  const l = libItem(libId); if (!l || !g) return;
  let nc; mutate(() => { nc = newCab(S, l, g.wall, g.side, g.off); if (g.w) nc.w = g.w; { const e = placeElev(l, g); if (Math.abs(e - (nc.elev || 0)) > 0.01 && Math.abs((findFree({ ...nc, elev: e }, nc.wall, nc.side, nc.off, nc.id) ?? -1e9) - nc.off) < 0.01) nc.elev = e; } if (g.cside && nc.corner) nc.corner = { ...nc.corner, side: g.cside }; S.cabinets.push(nc); fillerSettle(nc); { const pd = typeof panelFlushDepth === 'function' && panelFlushDepth(nc); if (pd) nc.d = pd; } if (l.lights && l.lights.length) addCabStrips(nc.id, l.lights); if (l.sinkOn && nc.wall && typeof sinkOnCab === 'function') sinkOnCab(nc, l.sinkOn); });
  ui.sel = { type: 'cab', id: nc.id }; ui.elevWall = g.wall; renderRoom();
}
function applyPayload(cabId, kind, val) {
  const c = cab(cabId); if (!c) return false;
  mutate(() => {
    if (kind === 'face') { const fp = FACE_PRESETS.find(f => f.id === val); if (fp) c.rows = clone(fp.rows); }
    else if (kind === 'doorT') c.doorT = val;
    else if (kind === 'cabMatT') c.cabMatT = val;
    else if (kind === 'drawerMatT') c.drawerMatT = val;
    else if (kind === 'mold') { if (val && (molding(val) || {}).base) c.baseMold = val; else c.molding = val || null; }
    else if (kind === 'hw') { const h = hw(val); if (h && h.kind === 'slide') c.slide = val; else if (h && h.kind === 'hinge') c.hinge = val; else if (h && h.kind === 'pull') c.pull = val; }
  });
  return true;
}

/* ---------- Drag and drop ---------- */
let dnd = null, dndPending = null;
function dndTarget(e) {
  const el = document.elementFromPoint(e.clientX, e.clientY);
  if (!el) return {};
  if (el.closest('#plan')) { const p = toWorld(e); return { where: 'plan', p, cab: hitCabs(p)[0] }; }
  if (el.closest('#elev')) { const ev = el.closest('#elev [data-cab]'); return { where: 'elev', cab: ev ? ev.dataset.cab : null, ep: elevPoint(e) }; }
  if (el.closest('#room3d') && roomViewer && roomViewer.ok) return { where: '3d', p: roomViewer.floorPoint(e.clientX, e.clientY), cab: roomViewer.pick(e.clientX, e.clientY) };
  return {};
}
document.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  const el = e.target.closest('#tab-room [data-drag]'); if (!el) return;
  if (e.target.closest('input,select,textarea')) return;
  dndPending = { x: e.clientX, y: e.clientY, el, payload: el.dataset.drag };
});
document.addEventListener('pointermove', e => {
  if (dndPending && !dnd && Math.hypot(e.clientX - dndPending.x, e.clientY - dndPending.y) > 6) {
    const [kind, ...rest] = dndPending.payload.split(':');
    const chip = document.createElement('div'); chip.className = 'dndchip';
    chip.innerHTML = dndPending.el.innerHTML; document.body.appendChild(chip);
    dnd = { kind, val: rest.join(':'), chip }; dndPending = null;
    document.body.classList.add('dragging');
  }
  if (!dnd) return;
  e.preventDefault();
  dnd.chip.style.transform = `translate(${e.clientX + 12}px, ${e.clientY + 12}px)`;
  const t = dndTarget(e);
  // 0.64.280: in 3D the product goes on the wall face under the cursor (place3d.js), shown as a see-through box.
  const in3 = t.where === '3d' && typeof p3CabSpot === 'function';
  if (!in3 && roomViewer && roomViewer.p3g) p3GhostOff(roomViewer);
  if (dnd.kind === 'fixt') {
    const f = fixtNew(dnd.val), at = !f ? null : t.where === 'elev' ? fixtElevSpot(f, t.ep, t.cab) : in3 ? p3FixtSpot(roomViewer, e.clientX, e.clientY, f) : t.p && (t.where === 'plan' || t.where === '3d') ? fixtSpot(f, t.p, ui.px) : null;
    ui.fixtGhost = at ? Object.assign(f, at) : null; dnd.over = t.where;
    if (in3) p3GhostFixt(roomViewer, ui.fixtGhost);
    if (ui.viewMode === 'plan') renderPlan(); else if (ui.viewMode === 'elev') renderElev();
  } else if (dnd.kind === 'shape') {
    ui.shapeGhost = t.where === 'elev' ? shapeElevSpot(dnd.val, t.ep) : null; dnd.over = t.where; dnd.p = t.p;
    if (ui.viewMode === 'elev') renderElev();
  } else if (dnd.kind === 'lib') {
    const l = libItem(dnd.val);
    ui.ghost = !l ? null : t.where === 'elev' ? elevGhost(l, t.ep) : in3 ? p3CabSpot(roomViewer, e.clientX, e.clientY, l, null, 0) : t.p && (t.where === 'plan' || t.where === '3d') ? snapToWall(t.p, l, null, 0, ui.px) : null;
    ui.ghostLib = dnd.val; dnd.over = t.where;
    if (in3 && l) p3GhostCab(roomViewer, l, ui.ghost);
    if (ui.viewMode === 'plan') renderPlan(); else if (ui.viewMode === 'elev') renderElev();
  } else {
    const nd = t.cab || null;
    if (nd !== ui.dropCab) { ui.dropCab = nd; redrawView(); }
  }
}, { passive: false });
// A finger drag the browser takes over (a scroll) ends without a pointerup: drop the drag there too.
document.addEventListener('pointercancel', () => {
  dndPending = null; if (!dnd) return;
  if (roomViewer && roomViewer.p3g) p3GhostOff(roomViewer);
  dnd.chip.remove(); dnd = null; document.body.classList.remove('dragging'); ui.ghost = null; ui.ghostLib = null; ui.fixtGhost = null; ui.shapeGhost = null; ui.dropCab = null; redrawView();
});
document.addEventListener('pointerup', dndDrop);
// A finger whose lift was lost drops what it carried where it was last seen.
onAllFingersUp(() => { dndPending = null; if (dnd) dndDrop(); });
function dndDrop() {
  dndPending = null;
  if (!dnd) return;
  const d = dnd; dnd = null; d.chip.remove(); document.body.classList.remove('dragging');
  if (roomViewer && roomViewer.p3g) p3GhostOff(roomViewer);
  ui.suppressClick = true; setTimeout(() => { ui.suppressClick = false; }, 0);
  // Let go over a drawing with nowhere for it to go: say so instead of dropping it without a word.
  const noRoom = () => { if (d.over) flash('There is no room for that there.'); };
  if (d.kind === 'fixt') { const g = ui.fixtGhost; ui.fixtGhost = null; if (g) { mutate(() => { S.fixtures = S.fixtures || []; S.fixtures.push(g); if (typeof fridgePlaced === 'function') fridgePlaced(g); }); ui.sel = { type: 'fixt', id: g.id }; ui.elevWall = g.wall; } else noRoom(); renderRoom(); return; }
  if (d.kind === 'lib') { const g = ui.ghost; ui.ghost = null; ui.ghostLib = null; if (g) placeCabinet(d.val, g); else { noRoom(); renderRoom(); } return; }
  if (d.kind === 'shape') { const g = ui.shapeGhost; ui.shapeGhost = null; if (g) placeShape(d.val, null, g); else if (d.over === 'plan' || d.over === '3d') { if (!(d.p && placeShape(d.val, d.p))) renderRoom(); } else { noRoom(); renderRoom(); } return; }
  const target = ui.dropCab; ui.dropCab = null;
  if (target) { applyPayload(target, d.kind, d.val); ui.sel = { type: 'cab', id: target }; renderRoom(); flash(`Applied to ${LBL[target]}`); }
  else renderRoom();
}

// Doors and drawers: true opens, false closes, undefined flips each one.
const openable = c => c.made === 'pocketdoors' || (c.made === 'samplebox' && madeMp(c).style === 'chest') || computeFronts(c).some(f => f.type === 'door' || f.type === 'drawer') || (!!c.moz && typeof mozDrawers === 'function' && mozDrawers(c).length > 0) || (typeof mozDropsOf === 'function' && mozDropsOf(c));
// 0.63.31: the 3D room is not built again: the doors and drawers already in it swing and slide (animateOpen), so a
// cabinet opens smoothly even in a big room and in Walk. Only which fronts are open is worked out again.
// Each open cabinet remembers when it was opened (a number, counting up): what was open first keeps its room (openSolve).
let openTurn = 0;
function setOpen(ids, v) {
  if (ui.tab === 'room') clearOpenSolve(); else clearDoorLimits();
  const turn = ++openTurn;
  ids.forEach(id => { const was = !!ui.open[id]; if (v === undefined ? !ui.open[id] : v) ui.open[id] = ui.open[id] || turn; else delete ui.open[id];
    if (typeof frontPartReset === 'function') frontPartReset(id, was);
    if (was !== !!ui.open[id] && typeof forgetOpen === 'function') forgetOpen(id); });
  animateOpen();
  if (ui.tab === 'designer') renderDesigner();
  else if (ui.tab === 'room') renderOpenState();
}

/* ---------- Right-click menu on a cabinet ---------- */
let ctxDown = null;
function cabAt(e) {
  const el = document.elementFromPoint(e.clientX, e.clientY); if (!el) return null;
  if (el.closest('#plan')) { const h = hitCabs(toWorld(e)); return ui.sel && h.includes(ui.sel.id) ? ui.sel.id : h[0] || null; }
  if (el.closest('#elev')) { const g = el.closest('[data-cab]'); return g ? g.dataset.cab : null; }
  if (el.closest('#room3d') && roomViewer && roomViewer.ok) return roomViewer.pick(e.clientX, e.clientY);
  return null;
}
// The shape under a right-click in the plan or elevation.
function shapeAtPt(e) {
  const el = document.elementFromPoint(e.clientX, e.clientY); if (!el) return null;
  if (el.closest('#plan') && typeof hitShapes === 'function') return hitShapes(toWorld(e))[0] || null;
  const g = el.closest('#elev') && el.closest('[data-shape]'); if (g) return g.dataset.shape;
  // While a picked shape is held for dragging its outline lets clicks through, so find it by where the click is.
  const svg = el.closest('#elev'), w = wall(ui.elevWall); if (!svg || !w || !svg.getScreenCTM()) return null;
  const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()), L = wg(w).L, side = elevSide(w);
  const s = (S.shapes || []).find(s => { if (s.wall !== w.id || s.side !== side) return false;
    const b = shapeBox(s.pts), x0 = side === 1 ? s.off : L - s.off - b.w, h = s.plane === 'flat' ? shapeT(s) : b.h;
    return q.x >= x0 - 0.5 && q.x <= x0 + b.w + 0.5 && -q.y >= (s.elev || 0) - 0.5 && -q.y <= (s.elev || 0) + h + 0.5; });
  return s ? s.id : null;
}
// 0.64.598: "More…" in a right-click menu opens the rest of it. 2026-12-27: as a column beside the menu (left of it at the
// screen's right edge), so the menu itself stays put and nothing in the list is cut off. Tap or click; tap again shuts it.
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('#ctxmenu .ctxmore-btn'); if (!b) return;
  e.stopPropagation(); const m = $('#ctxmenu'), box = m.querySelector('.ctxmore'); if (!box) return;
  if (!box.hidden) { box.hidden = true; b.setAttribute('aria-expanded', 'false'); b.focus({ preventScroll: true }); return; }
  box.hidden = false; b.setAttribute('aria-expanded', 'true');
  const r = m.getBoundingClientRect(), br = b.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight;
  box.style.left = (r.right + 4 + w <= innerWidth - 8 ? r.right + 4 : Math.max(8, r.left - w - 4)) + 'px';
  box.style.top = Math.max(8, Math.min(br.top - 4, innerHeight - h - 8)) + 'px';
  const f = box.querySelector('[role=menuitem]'); if (f) f.focus({ preventScroll: true });
}, true);
function hideCtx() { const m = $('#ctxmenu'); if (m && !m.hidden) { m.hidden = true; m.classList.remove('splmenu'); } }
function showCtx(id, x, y) {
  ui.ctxClient = { clientX: x, clientY: y };
  // 0.63.79: a leg or other shape (the 3D view picks those too) has its own menu.
  if (!cab(id) && typeof showShapeCtx === 'function' && (S.shapes || []).some(s => s.id === id)) { showShapeCtx(id, x, y); return; }
  const c = cab(id); if (!c) return;
  if (inMulti(id)) { showMultiCtx(x, y); return; }
  select({ type: 'cab', id });
  const m = $('#ctxmenu'), item = (act, label, extra = '') => `<button role="menuitem" data-act="${act}" data-id="${id}"${extra}>${label}</button>`;
  // 0.64.598 (Ayden 2026-12-19: "so many options way too many"): the menu shows only what's used most (editor, open,
  // the top that was clicked, copy/cut/paste/duplicate, delete). Everything else sits under "More", which opens in place.
  const topHere = ui.ctxTop && typeof ctjSideName === 'function' ? (() => { const [k, p] = ui.ctxTop.split('|'), r = countertopRuns().find(q => q.key === k); return r ? `<button role="menuitem" data-act="tsel-pick" data-id="${esc(k)}">Move or size the countertop</button>` + `<button role="menuitem" data-act="ctj-side" data-id="${esc(ui.ctxTop)}">Countertop: ${ctjSideName(r, p).toLowerCase()}</button>` : ''; })() : '';
  // 2026-12-27: More's items in small groups, so a long list reads at a glance (a group with nothing in it is left out).
  const grp = (h, html) => html ? `<div class="ctxgrp">${h}</div>${html}` : '';
  const more = grp('Fronts', (hasFace(c) ? item('multi-faces', 'Faces…') + item('multi-doors', 'Door style…') + item('multi-panels', 'Door panels (glass…)…') + (typeof showDinsMenu === 'function' ? item('multi-dins', 'Door grills…') : '') : '')
      + (typeof splitTargets === 'function' && splitTargets(c, null).some(t => t.info) ? item('spl-open', 'Split vertical or horizontal…') : ''))
    + grp('Lights', item('light-draw-one', cabStrips(id).some(x => x.where === stripWhereFor(c)) ? 'Remove LED strip' : 'Add LED strip', ` data-kb="${esc((STRIP_SPOTS.find(x => x.v === stripWhereFor(c)) || {}).l || '')}"`) + (cabStrips(id).length ? item('light-copy', 'Copy its lights') : '') + (lightClip && lightClip.length ? item('light-paste', `Paste lights (${lightClip.length})`) : ''))
    + grp('Bid and price', (curRoom().add ? '' : item('add-toggle', c.add ? 'Put back in the bid' : 'Mark as addition'))
      + item('noprice-toggle', c.noPrice ? 'Put back in the price' : 'Not in the price (drawn only)')
      + (typeof gplCtxItems === 'function' ? gplCtxItems([id]) : ''))
    + grp('Pick, copy, go to', (toeSkinable(c) ? item('toe-toggle', toeSkinIsOn(c) ? 'Toe skin off' : 'Add toe skin') : '')
      + item('te-start', 'Edit top shape here')
      + item('q-copyset', 'Copy settings') + (typeof setClip !== 'undefined' && setClip ? item('q-pasteset', 'Paste settings') : '')
      + (typeof cgCtxItems === 'function' ? cgCtxItems(id) : '')
      + item('cab-zoom3d', 'Zoom to it in 3D') + item('cab-to-designer', 'Open in Designer'));
  m.innerHTML = `<div class="ctxhead">${esc(LBL[id] || '')} · ${esc(c.name)}</div>`
    + item('ed-open', 'Cabinet editor', ' data-kb="Double-click"') + (typeof isHood === 'function' && isHood(c) ? item('hood-open', 'Hood maker…') : '')
    + (openable(c) && ui.ctxHit && ui.ctxHit.id === id && ui.ctxHit.keys ? item('open-front', ui.open[id] && frontPartOn(id, ui.ctxHit.keys[0]) ? 'Close this front' : 'Open this front', ` data-keys="${esc(ui.ctxHit.keys.join(' '))}" data-all="${esc((ui.ctxHit.all || []).join(' '))}"`) : '')
    + (openable(c) ? item('open-toggle', ui.open[id] ? 'Close doors and drawers' : 'Open doors and drawers', ' data-kb="O"') : '')
    + topHere
    + item('clip-copy', 'Copy', ' data-kb="Ctrl+C"') + item('clip-cut', 'Cut', ' data-kb="Ctrl+X"') + (clip ? item('clip-paste-here', `Paste ${clipName()} here`, ' data-kb="Ctrl+V"') : '') + item('cab-dup', 'Duplicate', ' data-kb="Ctrl+D"')
    + `<button role="menuitem" class="ctxmore-btn" aria-expanded="false">More…</button><div class="ctxmore" hidden>${more}</div>`
    + item('cab-del', 'Delete', ' class="danger"');
  m.hidden = false; m.classList.remove('splmenu'); m.dataset.ctxAt = `${x},${y}`;
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  const first = m.querySelector('[role=menuitem]'); if (first) first.focus({ preventScroll: true });
}
// Right-click on a wall: end caps at its ends or right where you clicked.
function showWallCtx(wid, a, x, y) {
  const w = wall(wid); if (!w) return;
  if (inMultiW(wid)) { showMultiWallCtx(x, y); return; }
  ui.ctxClient = { clientX: x, clientY: y };
  const es = elevSide(w), L = wg(w).L, from = es === 1 ? a : L - a, m = $('#ctxmenu');
  const item = (act, id, label) => `<button role="menuitem" data-act="${act}" data-id="${id}">${label}</button>`;
  const end = side => (es === 1) === (side === 'L') ? 'S' : 'E', on = side => (w['cap' + end(side)] || {}).on || !capEndFree(w, end(side), capSideOf(w, end(side)));
  m.innerHTML = `<div class="ctxhead">${esc(wallName(w))}</div>` + item('capx-add', `${wid}:${r3(a)}`, `Add end cap here (${fmtLen(Math.max(0, from), 1)} from left)`)
    + (on('L') ? '' : item('cap-end', `${wid}:${end('L')}`, 'Add left end cap')) + (on('R') ? '' : item('cap-end', `${wid}:${end('R')}`, 'Add right end cap'))
    + (typeof WALL_FX === 'object' ? item('wall-fx', `${wid}:${WALL_FX.window}:${r3(a)}`, 'Add window here') + item('wall-fx', `${wid}:${WALL_FX.door}:${r3(a)}`, 'Add door here') + item('wall-fx', `${wid}:${WALL_FX.opening}:${r3(a)}`, 'Add doorway here') + (WALL_FX.mirror ? item('wall-fx', `${wid}:${WALL_FX.mirror}:${r3(a)}`, 'Add mirror here') : '') : '')
    + (clip ? item('clip-paste-at', `${wid}:${r3(a)}`, `Paste ${clipName()} here`) : '') + wallCutItems(w, a, item) + item('wall-sel', wid, 'Wall details');
  m.hidden = false;
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  const first = m.querySelector('[role=menuitem]'); if (first) first.focus({ preventScroll: true });
}
// 0.64.648 (Ayden 2026-12-22): split the wall where you clicked, and disconnect or reconnect its ends (layout.js).
function wallCutItems(w, a, item) {
  if (w.hidden || w.island || typeof splitWall !== 'function') return '';
  const es = elevSide(w), L = wg(w).L, endOf = sd => (es === 1) === (sd === 'L') ? 'S' : 'E';
  const joined = sd => wallsAtEnd(w, endOf(sd)).some(k => !wallsApart(w, k)), apart = ['S', 'E'].some(e => wallsAtEnd(w, e).some(k => wallsApart(w, k)));
  return (a > 0.5 && a < L - 0.5 ? item('wall-split', `${w.id}:${r3(a)}`, `Split wall here (${fmtLen(es === 1 ? a : L - a, 1)} from left)`) : '')
    + (joined('L') ? item('wall-apart', `${w.id}:${endOf('L')}`, 'Disconnect left end') : '') + (joined('R') ? item('wall-apart', `${w.id}:${endOf('R')}`, 'Disconnect right end') : '')
    + (apart ? item('wall-rejoin', w.id, 'Reconnect ends') : '');
}
function showPasteCtx(x, y) {
  const m = $('#ctxmenu');
  m.innerHTML = `<button role="menuitem" data-act="clip-paste-pt" data-kb="Ctrl+V">Paste ${clipName()} here</button>`;
  m.hidden = false; m.style.left = Math.min(x, innerWidth - 220) + 'px'; m.style.top = Math.min(y, innerHeight - 60) + 'px';
}
// The wall under a right-click and the along-wall spot clicked, in plan, elevation or 3D: { wid, a, side, y }
// (side: the face clicked; y: the height clicked, NaN in the plan). 0.64.496: 3D too (the wall face under the pointer).
function wallAt(e) {
  const el = document.elementFromPoint(e.clientX, e.clientY); if (!el) return null;
  if (el.closest('#plan')) { const p = toWorld(e), wid = hitWall(p); if (!wid) return null; const r = segDist(p, wall(wid)); return { wid, a: Math.max(0, Math.min(r.g.L, r.t)), side: r.side, y: NaN }; }
  const svg = el.closest('#elev'), w = wall(ui.elevWall);
  if (svg && w && svg.getScreenCTM()) {
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()), L = wg(w).L;
    if (q.x < 0 || q.x > L) return null;
    return { wid: w.id, a: elevSide(w) === 1 ? q.x : L - q.x, side: elevSide(w), y: -q.y };
  }
  if (el.closest('#room3d') && typeof p3WallHit === 'function' && roomViewer && roomViewer.ok) {
    const h = p3WallHit(roomViewer, e.clientX, e.clientY); if (!h) return null;
    return { wid: h.w.id, a: h.t, side: h.side, y: h.y };
  }
  return null;
}
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('#ctxmenu')) hideCtx();
  // 0.63.60 (Ayden 2026-11-25): no right-click menu (or picking) on the 3D while walking.
  const walking = typeof walkOwns === 'function' && walkOwns(e);
  // 0.64.309: no menu while a drawing tool is on (drawing molding or tops, placing lights too): right-click belongs to
  // the tool there (it ends the run), and the cabinet menu it used to open covered the plan and ate the next click.
  // 0.64.645: the plan's own drawing tools too (stairs, floor areas, soffits, beams, measuring: planToolOn), where
  // right-click ends or steps back the drawing.
  ctxDown = e.button === 2 && !walking && !planToolOn() && e.target.closest('#plan,#elev,#room3d') ? { x: e.clientX, y: e.clientY } : null;
  // 0.63.79: the shape under the press (picking it can redraw the view before the button comes up).
  if (ctxDown && !e.target.closest('#room3d')) ctxDown.shape = shapeAtPt(e);
}, true);
document.addEventListener('pointerup', e => {
  const d = ctxDown; ctxDown = null;
  if (!d || e.button !== 2 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return;
  if (ui.topEdit && ui.teCtxAt && Date.now() - ui.teCtxAt < 1500) return;
  // A countertop corner in the plan: Mitered or which top runs through.
  const cj = e.target.closest && e.target.closest('[data-ctj]'); if (cj && typeof ctjShowCtx === 'function') { ctjShowCtx(cj.dataset.ctj, e.clientX, e.clientY); return; }
  // 0.63.12: a countertop's side (its edge in the plan, the top in elevation or 3D): backsplash, splash, waterfall, overhang.
  const tp = typeof ctjTopAt === 'function' && !ui.topEdit ? ctjTopAt(e) : null;
  if (tp && tp.direct) { ctjEdgeCtx(tp.id, e.clientX, e.clientY); return; }
  ui.ctxTop = tp ? tp.id : null;
  const id = cabAt(e); ui.ctxTop = id ? ui.ctxTop : null;
  // 0.63.79: which front or end panel was clicked, for Split vertical or horizontal.
  ui.ctxHit = id && typeof splitHitAt === 'function' ? splitHitAt(e, id) : null;
  if (id) { showCtx(id, e.clientX, e.clientY); ui.ctxTop = null; return; }
  // A leg, column or other shape in the plan or elevation.
  const sh = typeof showShapeCtx === 'function' ? d.shape || shapeAtPt(e) : null; if (sh) { showShapeCtx(sh, e.clientX, e.clientY); return; }
  ui.ctxPt = e.target.closest && e.target.closest('#plan') ? toWorld(e) : null;
  const wa = wallAt(e); if (wa) showWallCtx(wa.wid, wa.a, e.clientX, e.clientY);
  else if (clip && (ui.ctxPt || (e.target.closest && e.target.closest('#room3d')))) { ui.ctxClient = { clientX: e.clientX, clientY: e.clientY }; showPasteCtx(e.clientX, e.clientY); }
}, true);
document.addEventListener('contextmenu', e => { if (e.target.closest('#plan,#elev,#room3d,#ctxmenu')) e.preventDefault(); });
// Tops tab: right-click (or click) a corner of the tops for its joint; right-click anywhere on a top for its nearest side.
document.addEventListener('contextmenu', e => {
  const cj = e.target.closest && e.target.closest('.ctp-svg [data-ctj]'), ce = !cj && e.target.closest && e.target.closest('.ctp-svg [data-ctedge]');
  if (cj) { e.preventDefault(); ctjShowCtx(cj.dataset.ctj, e.clientX, e.clientY); return; }
  if (ce) { e.preventDefault(); ctjEdgeCtx(ce.dataset.ctedge, e.clientX, e.clientY); return; }
  const tp = e.target.closest && e.target.closest('.ctp-svg:not(.ctp-print)') && ctjTopAt(e);
  if (tp) { e.preventDefault(); ctjEdgeCtx(tp.id, e.clientX, e.clientY); }
});
document.addEventListener('click', e => { const cj = e.target.closest && e.target.closest('.ctp-svg [data-ctj]'); if (!cj) return; e.stopPropagation(); ctjShowCtx(cj.dataset.ctj, e.clientX, e.clientY); }, true);
window.addEventListener('blur', hideCtx);
// Touch screens: press and hold on a cabinet or wall for the same menu a right-click opens.
let hold = null;
const dropHold = () => { if (hold) { clearTimeout(hold.t); hold = null; } };
document.addEventListener('pointerdown', e => {
  dropHold();
  if (e.pointerType !== 'touch' || !e.isPrimary || drawToolOn() || !e.target.closest('#plan,#elev,#room3d') || (typeof walkOwns === 'function' && walkOwns(e))) return;
  const at = { clientX: e.clientX, clientY: e.clientY };
  hold = { x: e.clientX, y: e.clientY, t: setTimeout(() => {
    hold = null;
    const tp = typeof ctjTopAt === 'function' && !ui.topEdit ? ctjTopAt(at) : null;
    if (tp && tp.direct) { ui.drag = null; if (navigator.vibrate) navigator.vibrate(12); ctjEdgeCtx(tp.id, at.clientX, at.clientY); return; }
    const id = cabAt(at), wa = !id && wallAt(at);
    if (!id && !wa) return;
    ui.drag = null; if (navigator.vibrate) navigator.vibrate(12);
    ui.ctxTop = id && tp ? tp.id : null;
    if (id) showCtx(id, at.clientX, at.clientY); else showWallCtx(wa.wid, wa.a, at.clientX, at.clientY);
    ui.ctxTop = null;
  }, 550) };
}, true);
document.addEventListener('pointermove', e => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) dropHold(); }, true);
document.addEventListener('pointerup', dropHold, true);
document.addEventListener('pointercancel', dropHold, true);
// Tapping outside the phone library sheet closes it.
document.addEventListener('pointerdown', e => {
  if (ui.libOpen && isPhone() && ui.tab === 'room' && !e.target.closest('.rail')) { ui.libOpen = false; renderRail(); }
});

function redrawView() { if (ui.viewMode === 'plan') renderPlan(); else if (ui.viewMode === 'elev') renderElev(); else buildRoom3D(); }
// The drawing got a new size (panel opened, shut or grew): the plan and elevation draw again to fit; the 3D view sizes
// itself (its own ResizeObserver), so its room isn't built again. 0.63.31: that rebuild came along with opening a
// cabinet (the panel refits) and made Walk stutter on big jobs.
// 0.64.569 (Ayden 2026-12-18: "it doesnt startup nice"): opening a job asked for the plan ten times in its first seconds
// (the job check opening the Helper panel, the panel fitting its height, the plan's own size watcher, each a full
// redraw of the house: about a second on Covered Bridge). The plan and elevation now draw again only when their size
// really is new; a size watcher that fires with the same size, or a second ask for the same new size, draws nothing.
const viewDrawnAt = { plan: '', elev: '' };
function viewSizeNew(kind) { const el = $('#' + kind); if (!el) return true; const r = el.getBoundingClientRect(); return r.width + 'x' + r.height !== viewDrawnAt[kind]; }
function relayoutView() { if (ui.viewMode !== '3d' && viewSizeNew(ui.viewMode)) redrawView(); }
function flash(text) {
  if (inHub()) { Hub.notify(text); return; }
  const t = $('#toast'); t.textContent = text; t.hidden = false; clearTimeout(flash.tm); flash.tm = setTimeout(() => { t.hidden = true; }, 1800);
}

/* ---------- Actions ---------- */
const LIST_DEFAULTS = {
  cabHoles: { ref: 'front', y: 37, z: 7, dia: 5, depth: 12 }, boxOps: { part: 'side', type: 'bore', edge: '', x: 37, y: 20, inset: 0, dia: 5, depth: 10 },
  cupExtra: { dx: 0, dy: 10, dia: 8, depth: 11 }, plateHoles: { dz: 0, y: 37, dia: 5, depth: 12 },
};
function removeFrom(listName, id, fallbackFields) {
  // Removes a library entry and points anything that used it at the first remaining one.
  S[listName] = S[listName].filter(x => x.id !== id);
  const f = S[listName][0] && S[listName][0].id;
  fallbackFields.forEach(([arr, key]) => arr().forEach(o => { if (o[key] === id) o[key] = f; }));
}
// 0.64.532 (Ayden 2026-12-17: "i spam clicked walk off" and a Photo render started, then stopping it froze the screen):
// clicks made while the screen was held (a room being built, Walk stopping) wait in line and land after it, on whatever
// is under the mouse by then (the Walk bar had gone, so the 3D bar's Photo render button). A click on the views (the
// view bar, the 3D, the Walk bar) that waited more than STALE_CLICK ms to arrive was made on a screen that wasn't
// answering, so it is dropped: the button does what the screen showed when it was clicked, or nothing.
const STALE_CLICK = 400;
function clickStale(e) { return !!(e && e.isTrusted && e.timeStamp > 0 && performance.now() - e.timeStamp > STALE_CLICK); }
document.addEventListener('click', e => {
  if (!clickStale(e) || !e.target || !e.target.closest || !e.target.closest('#views')) return;
  e.stopPropagation(); e.preventDefault();
}, true);
document.addEventListener('click', e => {
  if (ui.suppressClick) return;
  const el = e.target.closest('[data-act]'); if (!el) return;
  if (el.closest('#ctxmenu')) hideCtx();
  const a = el.dataset.act, id = el.dataset.id, ref = el.dataset.ref;
  const selCab = () => ui.sel && ui.sel.type === 'cab' ? ui.sel.id : null;
  if (/^multi-|^light-paste-multi$/.test(a) && multiAct(a)) return;
  if (/^cg-/.test(a) && typeof cgAct === 'function' && cgAct(a, id)) return;
  if (/^gpl-/.test(a) && typeof gplAct === 'function' && gplAct(a, id)) return;
  if (/^dk-/.test(a) && typeof dkAct === 'function' && dkAct(a, id)) return;   // 0.64.654 Designer kit (dkit.js)
  if (/^sm-/.test(a) && typeof smAct === 'function' && smAct(a, id)) return;
  if (/^cut-pk-/.test(a) && cutPickAct(a)) return;
  if (/^pe-/.test(a) && typeof partsTabAct === 'function' && partsTabAct(a, id)) return;
  if (/^ct-/.test(a) && typeof cncToolsAct === 'function' && cncToolsAct(a, id)) return;
  if (/^vc-/.test(a) && typeof vcAct === 'function' && vcAct(a, id)) return;
  if (/^dxf-/.test(a) && typeof dxfAct === 'function' && dxfAct(a, id)) return;   // 0.64.672 DXF parts (dxfparts.js)
  if (/^tx-/.test(a) && typeof texAct === 'function' && texAct(a, id)) return;
  if (/^q-/.test(a) && typeof quickAct === 'function' && quickAct(a, id, el)) return;
  if (/^jt-/.test(a) && typeof jtAct === 'function' && jtAct(a, id, el)) return;
  if (/^(mp|rem|rc|sv|mt)-/.test(a) && typeof libs2Act === 'function' && libs2Act(a, id)) return;
  if (/^pl-/.test(a) && typeof plAct === 'function' && plAct(a, id)) return;
  if (/^(ds|dt|v)-/.test(a) && typeof vAct === 'function' && vAct(a, id)) return;
  if (/^lp-/.test(a) && typeof libAct === 'function' && libAct(a, id)) return;
  if (/^(rl|rvar|jfield|fx)-/.test(a) && typeof fxAct === 'function' && fxAct(a, id, el)) return;
  if (/^te-/.test(a) && typeof topEditAct === 'function' && topEditAct(a, id)) return;
  if (/^fixt-/.test(a) && typeof fixtAct === 'function' && fixtAct(a, id)) return;
  if (/^appl-/.test(a) && typeof applAct === 'function' && applAct(a, id)) return;
  if ((a === 'dock-sec' || a === 'rfx-pick') && typeof dockSecAct === 'function' && dockSecAct(a, id)) return;
  if (/^hood-/.test(a) && typeof hoodAct === 'function' && hoodAct(a, id)) return;
  if (/^help-/.test(a) && typeof helpAct === 'function' && helpAct(a, id, el)) return;
  if (/^ctj-/.test(a) && typeof ctjAct === 'function' && ctjAct(a, id)) return;
  if (/^(spl|psd)-/.test(a) && typeof splitCtxAct === 'function' && splitCtxAct(a, id, el)) return;
  if (/^tsel-/.test(a) && typeof topGripAct === 'function' && topGripAct(a, id)) return;
  if (/^mg-/.test(a) && typeof moldGripAct === 'function' && moldGripAct(a, id, el)) return;
  if (/^tsel-/.test(a) && typeof topSelAct === 'function' && topSelAct(a, id)) return;
  switch (a) {
    case 'tab': goTab(id); break;
    case 'walls-draw': if (ui.drawWalls) stopWalls(); else startWalls(); break;
    case 'walls-stop': stopWalls(); break;
    case 'ptab': { const [kind, k] = id.split(':'); ui.ptab[kind] = k; try { localStorage.setItem(KEY + '.ptab', JSON.stringify(ui.ptab)); } catch (_) {} render(); break; }
    case 'wall-angle': { const [wid, d] = id.split(':'), w = wall(wid); if (w) mutate(() => setWallAngle(w, +d)); break; }
    case 'dock': ui.dock = id; ui.dockOpen = true; if (ui.dockMin) { ui.dockMin = false; try { localStorage.setItem(KEY + '.dockmin', '0'); } catch (_) {} } renderDock(); break;
    case 'dock-min': ui.dockMin = !ui.dockMin; try { localStorage.setItem(KEY + '.dockmin', ui.dockMin ? '1' : '0'); } catch (_) {} renderDock(); requestAnimationFrame(() => { if (typeof dockRefit === 'function') dockRefit(); }); break;
    case 'dock-open': ui.dock = id; ui.dockOpen = true; renderDock(); $('#dock').scrollIntoView({ block: 'nearest' }); break;
    case 'dock-toggle': ui.dockOpen = !ui.dockOpen; ui.dockWas = undefined; try { localStorage.setItem(KEY + '.dock', ui.dockOpen ? '1' : '0'); } catch (_) {} renderDock(); requestAnimationFrame(relayoutView); break;
    case 'rail-toggle': if (isPhone()) { ui.libOpen = !ui.libOpen; renderRail(); break; } ui.railShut = !ui.railShut; try { localStorage.setItem(KEY + '.rail', ui.railShut ? '1' : '0'); } catch (_) {} renderRail(); requestAnimationFrame(relayoutView); break;
    case 'refit-fillers': { const was = { ...lay(), autoFillers: false }; let n = 0; mutate(() => { n = refitFillers(was, lay()); }); flash(n ? `Fillers fitted on ${nCab(n)}` : 'No cabinets needed moving'); break; }
    case 'undo': undoRedo(-1); break;
    case 'redo': undoRedo(1); break;
    case 'fit': fitView(); break;
    case 'zoom-in': zoomAt(1 / 1.3); break;
    case 'zoom-out': zoomAt(1.3); break;
    case 'elev-zoom': elevZoomStep(id === 'in' ? 1.3 : id === 'out' ? 1 / 1.3 : 0); break;
    case 'src': ui.src = id; renderSources(); break;
    case 'props-toggle': ui.propsShut = !propsShut(); if (ui.sel && /wall|shape/.test(ui.sel.type) && ui.propsShut) ui.sel = null; try { localStorage.setItem(KEY + '.side', ui.propsShut ? '1' : '0'); } catch (_) {} renderProps(); break;
    case 'lib-view': ui.libFavs = id === 'favs'; renderSources(); break;
    case 'lib-fold': { const lf = ui.libFold || (ui.libFold = {}); lf[id] = !(id in lf ? lf[id] : id.startsWith('mdl') && id.includes('/')); } try { localStorage.setItem(KEY + '.fold', JSON.stringify(ui.libFold)); } catch (_) {} renderSources(); break;
    case 'lib-fav': { const f = ui.favs || (ui.favs = loadFavs()), i = f.indexOf(id); if (i < 0) f.push(id); else f.splice(i, 1); try { localStorage.setItem(KEY + '.favs', JSON.stringify(f)); } catch (_) {} renderSources(); break; }
    case 'src-apply': {
      const [kind, ...rest] = el.dataset.drag.split(':');
      if (!selCab()) { flash('Select a cabinet first, or drag this onto one.'); break; }
      applyPayload(selCab(), kind, rest.join(':')); break;
    }
    case 'trim-col-all': if (typeof trimColorsAll === 'function') { trimColorsAll(id); render(); } break; // 0.64.574 Trim style colors
    case 'viewmode': setView(id); break;
    case 'dims': ui.dims[id] = !ui.dims[id]; try { localStorage.setItem(KEY + '.dims', JSON.stringify(ui.dims)); } catch (_) {} renderRoom(); break;
    case 'v3': ensureRoomViewer(); view3dPreset(roomViewer, id); break;
    case 'libmenu': {
      const m = $('#libmenu'), b = el.getBoundingClientRect();
      m.hidden = !m.hidden; el.setAttribute('aria-expanded', String(!m.hidden));
      if (!m.hidden) { m.style.left = Math.min(b.left, innerWidth - 200) + 'px'; m.style.top = b.bottom + 4 + 'px'; }
      break;
    }
    case 'room-open': switchRoom(id); goTab('room'); requestAnimationFrame(fitView); break;
    case 'room-step': roomStep(+id); break;
    case 'room-settings': ui.setRoom = id; ui.setTab = 'templates'; goTab('settings'); break;
    case 'set-dash': ui.setTab = 'rooms'; goTab('settings'); break;
    case 'set-tab': ui.setTab = id; renderSettings(); break;
    case 'room-add': { addRoom(); ui.sel = null; if (roomViewer) roomViewer.fitted = false; goTab('room'); startWalls(); flash('New room. Click in the plan to start drawing walls.'); break; }
    case 'room-join-same': { const r = roomById(id); if (!r) break; let n = 0, name = r.name; mutate(() => { n = joinSameRooms(r); }); if (n) flash(`${n} room${n === 1 ? '' : 's'} drawn the same joined into ${name}, now ×${roomN(roomById(id))}. Undo splits them back.`); break; }
    case 'room-dup': { const r = duplicateRoom(roomById(id)); mutate(() => { S.rooms.splice(S.rooms.indexOf(roomById(id)) + 1, 0, r); }); break; }
    case 'room-del': {
      if (S.rooms.length < 2) break;
      mutate(() => { S.rooms = S.rooms.filter(r => r.id !== id); if (!roomById(S.roomId)) S.roomId = S.rooms[0].id; });
      ui.sel = null; if (roomViewer) roomViewer.fitted = false; flash('Room deleted. Undo brings it back.'); break;
    }
    case 'dash-cat': ui.dashCat = id; renderSettings(); break;
    case 'dash-csv': saveFile(new Blob([dashCSV()], { type: 'text/csv' }), `${fileSafe(S.job.name) || 'job'} rooms.csv`, 'Cabinet Designer', 'plans'); break;
    case 'room-move': { const [rid, dir] = id.split(':'), i = S.rooms.findIndex(r => r.id === rid), j = i + +dir; if (i < 0 || j < 0 || j >= S.rooms.length) break; mutate(() => { const [r] = S.rooms.splice(i, 1); S.rooms.splice(j, 0, r); }); break; }
    case 'renumber': mutate(() => renumberRoom(curRoom())); flash('Cabinets renumbered in wall order'); break;
    // Rebuild clears Leave off but keeps deleted tops (o.del) deleted.
    case 'tops-auto': mutate(() => { curRoom().autoTops = true; Object.values(S.ctRuns).forEach(o => { if (o.off === true) delete o.off; }); }); flash(`Countertops built on ${countertopRuns().filter(r => !r.generic && r.on).length} runs`); break;
    case 'tops-print': ui.mpPreset = 'pp-tops'; ui.cutRoom = 'all'; if (typeof printPicsClear === 'function') printPicsClear(); showMultiPrint(); break;
    case 'tops-auto-off': mutate(() => { curRoom().autoTops = false; }); flash('Automatic tops are off in this room'); break;
    case 'gtop-add': { const w = wall(ui.elevWall) || S.walls[0]; if (!w) { flash('Draw a wall first.'); break; } mutate(() => S.genTops.push({ id: uid('gt'), name: 'Top ' + (S.genTops.length + 1), wall: w.id, side: elevSide(w), off: 0, len: 36, depth: 25.5, z: 34.5 })); break; }
    case 'gtop-del': mutate(() => { S.genTops = S.genTops.filter(g => g.id !== id); }); break;
    case 'gmold-add': { const w = wall(ui.elevWall) || S.walls[0]; if (!w) { flash('Draw a wall first.'); break; } const sd = elevSide(w); mutate(() => S.genMolds.push({ id: uid('gm'), wall: w.id, side: sd, off: 0, len: r3(wg(w).L), ...moldDefaults(w, sd) })); break; }
    case 'gmold-del': mutate(() => { S.genMolds = S.genMolds.filter(g => g.id !== id); }); break;
    case 'gmold-draw': startMoldDraw(); break;
    case 'gtop-draw': startMoldDraw('top'); break;
    case 'light-strips': addStrips(id); break;
    case 'light-strip-sel': { const c = ui.sel && cab(ui.sel.id); if (c) mutate(() => S.lights.push({ id: uid('lt'), kind: 'strip', cab: c.id, where: c.cat === 'Wall' ? 'under' : 'toe' })); break; }
    case 'light-del': mutate(() => { S.lights = S.lights.filter(l => l.id !== id); }); break;
    case 'light-clear': mutate(() => { S.lights = S.lights.filter(l => l.kind !== id); }); break;
    case 'light-grid': case 'light-regen': regenCeilLights(); break;
    case 'light-reset': resetLighting(); break;
    case 'lights-off3d': toggleLightsOff(); break;
    case 'steady3d': toggleSteady(); break;
    case 'light-winonly': mutate(() => { const L = { ...(S.job.layout || {}) }; L.winOnly = !winOnlyNow(); delete L.noDay; S.job.layout = L; }); break;
    case 'lg-toggle': lightGroupToggle(id); break;
    case 'lg-all': lightGroupsAll(id === 'on'); break;
    case 'lg-room': lightRoomOn(id); break;
    case 'lg-add': lightGroupAdd(); break;
    case 'lg-del': lightGroupDel(id); break;
    case 'lg-edit': ui.lgEdit = !ui.lgEdit; render(); break;
    case 'light-list': ui.lightList = ui.lightList === id ? null : id; render(); break;
    case 'light-place': startLightPlace(); break;
    case 'light-draw': startStripDraw(); break;
    case 'light-draw-one': toggleStrip(id); break;
    case 'light-copy': lightClip = cabStrips(id); flash(`Copied ${lightClip.length} light${lightClip.length === 1 ? '' : 's'}. Right-click another cabinet for Paste lights.`); break;
    case 'light-paste': pasteLights(inMulti(id) ? multiIds() : [id]); break;
    case 'light-place-stop': stopLightPlace(); break;
    case 'gmold-stop': stopMoldDraw(); break;
    case 'tpl-scope': ui.tplScope = id || ''; renderSettings(); break;
    case 'tpl-3d': ui.tpl3d = id === '3d'; renderSettings(); break;
    case 'room-notes': ui.roomNotes = !ui.roomNotes; renderSettings(); break;
    case 'tpl-cat': case 'set-cat': ui.tplCat = id; ui.setTab = 'templates'; renderSettings(); break;
    case 'set-room-job': { const r = roomById(id); mutate(() => { r.settings = {}; }); flash(`${r.name} now follows the job picks`); break; }
    case 'set-job-all': mutate(() => S.rooms.forEach(r => { r.settings = {}; })); flash('Every room now follows the job settings'); break;
    case 'set-room-follow': { const r = roomById(id); mutate(() => r.cabinets.forEach(c => SETTING_FIELDS.forEach(k => { c[k] = ''; }))); flash(`Cabinets in ${r.name} now follow the room`); break; }
    case 'cab-follow': { const c = cab(id); mutate(() => SETTING_FIELDS.forEach(k => { c[k] = ''; })); break; }
    case 'view3d-save': ui.viewNaming = true; renderViews3d(); requestAnimationFrame(() => { const i = $('#view3d-name'); if (i) { i.focus(); i.select(); } }); break;
    case 'view3d-cancel': ui.viewNaming = false; renderViews3d(); break;
    case 'view3d-ok': saveView3d(); break;
    case 'view3d-del': { const r = curRoom(), vw = (r.views || []).find(x => x.id === ui.view3d); if (!vw) break; ui.view3d = ''; mutate(() => { r.views = r.views.filter(x => x !== vw); }); flash(`View "${vw.name}" deleted. Undo brings it back.`); break; }
    case 'render3d': ui.render3d = ui.hidden3d ? true : !ui.render3d; ui.hidden3d = false; try { localStorage.setItem(KEY + '.render', ui.render3d ? '1' : '0'); localStorage.setItem(KEY + '.hidden', '0'); } catch (_) {} renderRoom(); break;
    // Hidden line and Realistic are two looks of the same view: turning one on turns the other off.
    case 'hidden3d': ui.hidden3d = !ui.hidden3d; if (ui.hidden3d) ui.render3d = false; try { localStorage.setItem(KEY + '.hidden', ui.hidden3d ? '1' : '0'); localStorage.setItem(KEY + '.render', ui.render3d ? '1' : '0'); } catch (_) {} renderRoom(); break;
    case 'snap3d': saveRoomImage(); break;
    case 'photo3d': photoOpen(); break;
    case 'blender3d': blenderExport(); break;
    // 0.64.38 (Ayden 2026-11-27: "when i click walk file ask me if its for mobile or pc"): PC is the full detail file,
    // Phone the light one.
    case 'walkexp': {
      const m = $('#ctxmenu'), b = $('[data-act=walkexp]'), r = b ? b.getBoundingClientRect() : { left: 200, bottom: 120 };
      m.innerHTML = `<div class="ctxhead">Walk file for…</div><button role="menuitem" data-act="walkexp-pc" title="Best detail, needs a good computer">${icon('monitor')}Computer (full detail)</button><button role="menuitem" data-act="walkexp-phone" title="For phones and tablets">${icon('phone')}Phone (light)</button><button role="menuitem" data-act="walkexp-fast" title="Fastest: any phone, iPad or slow computer">${icon('sparkle')}Best performance (fastest)</button>`
        // 0.64.500 (Ayden 2026-12-16): the file for interior designers. View only: look around, walk, lights, time of day,
        // Photo render and Blender, in LARKUL Viewer (the web link or the Windows app). No prices, parts or settings.
        + `<div class="ctxhead">Interior designer</div><button role="menuitem" data-act="walkexp-designer" title="A .cdview file they open in LARKUL Viewer (${esc(VIEWER_URL)} or the Windows app): look around, walk, lights, time of day, Photo render and Blender. View only: no prices, parts or settings go in.">${icon('user')}Send to designer (view only)</button><button role="menuitem" data-act="dk-notes-in" title="Bring in the .cdnotes file a designer sent back from their designer file: their notes and color picks, each to show, accept or reject (Room tab › Designer)">${icon('upload')}Designer notes in…</button>`
        // 0.64.358 (Ayden 2026-12-11: "an ar file could be very cool" … "that top bar is getting pretty full"): the iPhone AR
        // file is made from this menu too (arexport.js), no new button on the 3D bar.
        + `<div class="ctxhead">iPhone AR (in their own kitchen)</div>` + arScopes().map(s => `<button role="menuitem" data-act="arexp" data-id="${esc(s.id)}" title="A .usdz file: on an iPhone or iPad, tap it in Mail, Messages or Files and pick AR to stand it on their floor at its real size">${icon('cube')}${esc(s.label)}</button>`).join('');
      placeCtx(m, r.left, r.bottom + 4); break;
    }
    case 'walkexp-pc': walkExport({ phone: false }); break;
    case 'walkexp-phone': walkExport({ phone: true }); break;
    // 0.64.641 (Ayden 2026-12-21: "add a walk file that is the best performance"): the quickest file, see walkexport.js.
    case 'walkexp-fast': walkExport({ fast: true }); break;
    case 'walkexp-designer': walkExport({ designer: true }); break;
    case 'arexp': arExport(id || 'room'); break;
    case 'walk3d': walkToggle(); break;
    case 'full3d': toggleFull3d(); break;
    case 'pop3d': if (pop3On()) setView('3d'); else pop3Open(); break;
    case 'layers-all': ui.layers = {}; ui.wallOp = 1; saveLayers3d(); break;
    case 'layers-faces': ui.layers = { box: false, drawerBox: false, tops: false, molding: false, ceiling: false }; saveLayers3d(); break;
    case 'layers-inside': ui.layers = { fronts: false, pulls: false, ceiling: false, tops: false }; saveLayers3d(); break;
    case 'fv': fullView(id); break;
    case 'des3d': view3dPreset(designerViewer, id); break;
    case 'wall-dir': wallByLength(+id); break;
    case 'place-stop': stopDrawing(); break;
    case 'sel-del': deleteSelected(); break;
    case 'sel-none': select(null); break;
    case 'lib-pick': ui.libOpen = false; placeMode(ui.placing === id ? null : id); break;
    case 'elev-step': stepElev(+id); break;
    case 'elev-flip': { const w = wall(ui.elevWall); if (w) mutate(() => { w.viewSide = -elevSide(w); }); break; }
    case 'open-toggle': setOpen([id]); break;
    // 0.64.349: one front (and what is linked to it), from the right-click menu on a front in 3D.
    case 'open-front': { const k = (el.dataset.keys || '').split(' ').filter(Boolean); if (k.length) frontToggle(id, k, (el.dataset.all || '').split(' ').filter(Boolean)); break; }
    case 'toe-toggle': { const c = cab(id); if (c) setToeSkin([id], !toeSkinIsOn(c)); break; }
    case 'add-toggle': { const c = cab(id); if (c) setAddition([id], !c.add); break; }
    // 0.64.174: drawn for looks only, $0 on the bid (pricing.js roomPart).
    case 'noprice-toggle': { const c = cab(id); if (c) { const on = !c.noPrice; mutate(() => { if (on) c.noPrice = true; else delete c.noPrice; }); flash(on ? 'Not in the price: drawn only' : 'Back in the price'); } break; }
    case 'rooms-adds-last': { const b = S.rooms.filter(r => !r.add), a = S.rooms.filter(r => r.add); if (!a.length) break; mutate(() => { S.rooms.splice(0, S.rooms.length, ...b, ...a); }); flash(`${a.length} addition${a.length === 1 ? '' : 's'} moved after the bid's rooms`); break; }
    case 'rooms-show': ui.roomShow = id; render(); break;
    case 'open-all': { const ids = S.cabinets.filter(openable).map(c => c.id); setOpen(ids, !ids.some(k => ui.open[k])); break; }
    case 'cab-zoom3d': select({ type: 'cab', id }); setView('3d'); requestAnimationFrame(() => requestAnimationFrame(() => { if (roomViewer) view3dPreset(roomViewer, 'sel'); })); break;
    case 'shelf-step': { const o = resolve(ref); if (o) mutate(() => { o.shelfCount = Math.max(0, Math.min(12, (+el.dataset.v || 0) + (+id))); }); break; }
    case 'ins-add': {
      const o = resolve(ref), t = el.parentElement.querySelector('select.instype').value;
      if (!o) break;
      if (t === 'divider' && (o.inserts || []).some(k => k.type === 'divider')) { flash('This cabinet already has a divider.'); break; }
      mutate(() => { (o.inserts = o.inserts || []).push({ type: t, ...clone(insertType(t).def), ...(el.dataset.row !== undefined ? { row: +el.dataset.row } : {}) }); }); break;
    }
    case 'qe-row': ui.qeRow = +id; if (ui.qeBig && ui.edTab !== 'interior') ui.edTab = 'face'; renderQuick(); break;
    case 'qe-rowset': {
      const c = qeCab(), [i, k, v] = id.split(':'), row = c && c.rows && c.rows[+i]; if (!row) break;
      mutate(() => {
        if (k === 'type') row.type = v;
        else if (k === 'count') row.count = +v;
        else if (k === 'hinge') { if (v) row.hinge = v; else delete row.hinge; }
        else if (k === 'shelves') { if (v === 'auto') c.rows.forEach(r => { delete r.shelves; }); else { qeFreezeShelves(c); row.shelves = Math.max(0, Math.min(12, (row.shelves | 0) + (+v))); } }
      }); break;
    }
    case 'qe-finint-on': case 'qe-finint-off': { const c = cab(id); if (c) mutate(() => { c.finInt = a === 'qe-finint-on'; }); break; }
    case 'qe-clear-shelves': { const c = cab(id); if (c) mutate(() => { c.params = c.params || {}; c.params.shelfCount = 0; (c.rows || []).forEach(r => { delete r.shelves; }); }); flash('Adjustable shelves removed'); break; }
    case 'qe-clear-all': { const c = cab(id); if (c) mutate(() => { c.params = c.params || {}; c.params.shelfCount = 0; (c.rows || []).forEach(r => { delete r.shelves; delete r.fixShelf; delete r.inner; }); c.inserts = []; c.finInt = false; }); flash('Interior cleared. Doors and drawers stay. Undo brings it back.'); break; }
    case 'qe-clear-row': {
      const c = qeCab(), i = +id; if (!c || !c.rows[i]) break;
      mutate(() => {
        // Openings that follow the cabinet's shelf count keep the shelves they have now, so only this one empties.
        if (!c.rows.some(r => r.shelves !== undefined && r.shelves !== '')) {
          const p = effParams(c), lay = interiorLayout(c, p, computeFronts(c, p)), n = Math.max(0, p.shelfCount | 0), zs = lay.shelfZones;
          zs.forEach((z, k) => { const r = c.rows[z.row]; if (r) r.shelves = Math.floor(n / zs.length) + (k < n % zs.length ? 1 : 0); });
        }
        c.rows[i].shelves = 0; delete c.rows[i].fixShelf; delete c.rows[i].inner;
        c.inserts = (c.inserts || []).filter(it => !(it.row !== undefined && it.row !== '' && +it.row === i));
      }); flash(`Opening ${i + 1} cleared`); break;
    }
    case 'qe-rowequal': { const c = cab(id); if (c) mutate(() => c.rows.forEach(r => { r.h = '*'; })); break; }
    case 'qe-tab': ui.qeTab = id; renderQuick(); break;
    case 'qe-rowadd': { const c = qeCab(), i = +id; if (!c) break; mutate(() => { c.rows.splice(i + 1, 0, { type: c.rows[i].type, h: '*', count: 1 }); (c.inserts || []).forEach(it => { if (it.row !== undefined && it.row !== '' && +it.row > i) it.row = +it.row + 1; }); }); ui.qeRow = i + 1; renderQuick(); break; }
    case 'qe-rowdel': {
      const c = qeCab(), i = +id; if (!c || c.rows.length < 2) break;
      mutate(() => { c.rows.splice(i, 1); (c.inserts || []).forEach(it => { if (it.row !== undefined && it.row !== '') { if (+it.row === i) delete it.row; else if (+it.row > i) it.row = +it.row - 1; } }); });
      ui.qeRow = Math.max(0, i - 1); renderQuick(); break;
    }
    case 'qe-rowmove': {
      const c = qeCab(), [a, d] = id.split(':').map(Number), b = a + d; if (!c || b < 0 || b >= c.rows.length) break;
      mutate(() => { [c.rows[a], c.rows[b]] = [c.rows[b], c.rows[a]]; (c.inserts || []).forEach(it => { if (it.row === a) it.row = b; else if (it.row === b) it.row = a; }); });
      ui.qeRow = b; renderQuick(); break;
    }
    case 'int-add': case 'int-libput': case 'int-del': case 'int-fav': case 'int-fold': case 'int-sel': case 'int-delsel': intAct(a, id); break;
    case 'qe-divider': { const c = cab(id); if (c) mutate(() => { (c.inserts = c.inserts || []).push({ type: 'divider', ...clone(insertType('divider').def) }); }); break; }
    case 'ins-del': { const o = resolve(ref); if (o) mutate(() => o.inserts.splice(+el.dataset.i, 1)); break; }
    case 'des-tab': ui.desTab = id; ui.edPart = null; renderDesigner(); break;
    case 'des-view': ui.des3d = id === '3d'; renderDesigner(); break;
    case 'pt-add': mutate(() => S.partTemplates.push({ id: uid('pt'), name: 'New part template', rules: clone(partTpl(S.job.defaults.partT).rules || {}) })); break;
    case 'pt-dup': { const t = partTpl(id); mutate(() => S.partTemplates.push({ ...clone(t), id: uid('pt'), name: t.name + ' copy' })); break; }
    case 'pt-del': mutate(() => { S.partTemplates = S.partTemplates.filter(x => x.id !== id); unsetPick('partT', id, S.partTemplates[0].id); }); break;
    case 'pt-kind': { const [tid, kind] = id.split(':'), v = el.dataset.v; mutate(() => { const t = partTpl(tid); t.rules = t.rules || {}; t.rules[kind] = v ? { L1: v, L2: v, W1: v, W2: v } : {}; }); break; }
    case 'eb-add': foldOpen('eb/'); mutate(() => S.edgebands.push({ id: uid('eb'), name: 'New edgeband', thickMM: 0.5, width: 0.875, color: '#d8c49a', rollCost: EB_ROLL.cost, rollFt: EB_ROLL.ft })); break;
    // 0.64.250: the Matching band is the shop standard and comes back on every load, so it can't be deleted.
    case 'eb-del': if (id === EB_MATCH || id === EB_WHITE) { flash(`The ${id === EB_MATCH ? 'Matching' : 'White'} band is the shop standard. Pick another band in a part template instead.`); break; } mutate(() => {
      S.edgebands = S.edgebands.filter(x => x.id !== id);
      S.partTemplates.forEach(t => Object.values(t.rules || {}).forEach(r => EDGE_KEYS.forEach(k => { if (r[k] === id) r[k] = ''; })));
    }); break;
    case 'labels': showLabels(); break;
    case 'cut-mat': ui.cutMat = id || ''; ui.partSel = null; renderCutlist(); break;
    case 'cut-view': ui.cutView = id; renderCutlist(); break;
    case 'labels-print': window.print(); break;
    case 'labels-close': closeLabels(); break;
    case 'cab-del': if (ui.quick === id) ui.quick = null; mutate(() => { S.cabinets = S.cabinets.filter(c => c.id !== id); }); ui.sel = null; render(); break;
    case 'qe-open': openQuick(id); break;
    case 'des-mode': ui.desMode = id; ui.shapeSel = null; renderDesigner(); break;
    case 'shape-new': ui.desMode = 'shape'; mutate(() => { S.shapeDesign = blankShapeDesign(); }); goTab('designer'); break;
    case 'shape-pick': ui.libOpen = false; placeMode(ui.placing === 'shape:' + id ? null : 'shape:' + id); break;
    case 'x-center': { const [k, xid] = id.split(':'), o = k === 'fixt' ? fixtById(xid) : shapeById(xid); if (!o) break; mutate(() => { const px = xProxy(o), { lo, hi } = runLimits(px); o.off = r3(lo + Math.max(0, hi - lo - px.w) / 2); }); flash('Centered on the wall'); break; }
    case 'shape-edit': editShape(id); break;
    case 'shape-lib-edit': { const l = shapeLibItem(id); if (!l) break; ui.desMode = 'shape'; ui.shapeSel = null; mutate(() => { S.shapeDesign = { ...clone(l), sourceLib: l.id, editShape: null }; delete S.shapeDesign.id; }); goTab('designer'); break; }
    case 'shape-lib-del': mutate(() => { S.shapeLib = S.shapeLib.filter(x => x.id !== id); }); ui.libSel = null; break;
    case 'shape-del': mutate(() => { S.shapes = S.shapes.filter(x => x.id !== id); }); ui.sel = null; render(); break;
    case 'shape-dup': { const s = shapeById(id); let ns; mutate(() => { ns = { ...clone(s), id: uid('s'), off: r3(s.off + shapeBox(s.pts).w) }; S.shapes.push(ns); }); ui.sel = { type: 'shape', id: ns.id }; render(); break; }
    case 'shape-flip': { const s = shapeById(id); mutate(() => { s.side = -s.side; }); break; }
    case 'shape-to-lib': { const s = shapeById(id), nid = uid('sl'); mutate(() => { S.shapeLib.push(shapeToLib(s, nid)); s.libId = nid; }); flash('Saved to the shape library'); break; }
    case 'hw-help': ui.hwHelp = !ui.hwHelp; render(); break;
    case 'se-undo': case 'se-redo': undoRedo(a === 'se-undo' ? -1 : 1); break;
    case 'se-pre': {
      const [k, pid] = id.split(':'), d = S.shapeDesign; ui.shapeSel = null;
      if (k === 'cab') { const fc = d.forCab, c = fc && cab(fc.id), pr = c && (CAB_SHAPE_PRESETS[fc.view] || []).find(x => x[0] === pid); if (!pr) break; const [W, H] = cabShapeDims(c, fc.view); mutate(() => { d.pts = pr[2](W, H).map(p => ({ ...p, x: r3(p.x), y: r3(p.y) })); }); break; }
      mutate(() => { if (k === 'pre') S.shapeDesign = blankShapeDesign(pid); else { const l = shapeLibItem(pid); if (!l) return; S.shapeDesign = { ...clone(l), sourceLib: l.id, editShape: null }; delete S.shapeDesign.id; } });
      break;
    }
    case 'se-nudge': {
      const sel = ui.shapeSel, d = S.shapeDesign; if (!sel || !d.pts[sel.i]) break;
      const [dx, dy] = id.split(',').map(Number), st = ui.seStep > 0 ? ui.seStep : 0.25, n = d.pts.length;
      mutate(() => { (sel.kind === 'edge' ? [d.pts[sel.i], d.pts[(sel.i + 1) % n]] : [d.pts[sel.i]]).forEach(p => { p.x = r3(p.x + dx * st); p.y = r3(p.y + dy * st * (d.plane !== 'flat' ? 1 : -1)); }); });
      break;
    }
    case 'se-sel': { const [k, i] = id.split(':'); ui.shapeSel = { kind: k, i: +i }; renderShapeDesigner(); break; }
    case 'se-del': { const i = +id; if (S.shapeDesign.pts.length > 3) { ui.shapeSel = null; mutate(() => S.shapeDesign.pts.splice(i, 1)); } break; }
    case 'se-round': { const [i, r] = id.split(':'); mutate(() => { S.shapeDesign.pts[+i].r = +r; }); break; }
    case 'se-bulge': {
      const [i, k] = id.split(':'), d = S.shapeDesign, L = edgeLen(d.pts, +i);
      mutate(() => { d.pts[+i].b = k === 'out' ? r3(L / 12) : k === 'in' ? -r3(L / 12) : k === 'half' ? r3(L / 2) : 0; }); break;
    }
    case 'se-split': { const i = +id; mutate(() => splitEdge(S.shapeDesign, i)); ui.shapeSel = { kind: 'pt', i: i + 1 }; renderShapeDesigner(); break; }
    case 'se-save': { const nid = uid('sl'); mutate(() => { S.shapeLib.push(shapeToLib(S.shapeDesign, nid)); S.shapeDesign.sourceLib = nid; }); flash('Saved to the shape library. Find it under Shapes on the left of the room.'); break; }
    case 'se-mold': {
      // Save the drawn profile into the molding it came from.
      const d = S.shapeDesign, m = d && molding(d.forMold); if (!m) { goTab('moldings'); break; }
      mutate(() => { m.profile = 'shape'; m.pts = clone(d.pts); moldFitShape(m); S.shapeDesign = blankShapeDesign(); });
      flash(`Saved the profile for ${m.name}`); goTab('moldings'); break;
    }
    case 'se-cab-save': {
      const d = S.shapeDesign, fc = d && d.forCab, c = fc && cab(fc.id); if (!c) { goTab('room'); break; }
      const [W, H] = cabShapeDims(c, fc.view), b = shapeBox(d.pts), plain = d.pts.length === 4 && !d.pts.some(p => p.r || p.b) && Math.abs(b.x0) < 1e-3 && Math.abs(b.y0) < 1e-3 && Math.abs(b.w - W) < 1e-3 && Math.abs(b.h - H) < 1e-3;
      // 0.63.65: a 45° or 90° corner's top comes from its size and legs, so the drawing is read back into those.
      if (fc.view === 'top' && angledCorner(c)) {
        const t = clone(c); if (!cornerFromTop(t, d.pts)) { flash(`A ${CORNER_KINDS[c.corner.type]} keeps its corner shape. Move the corner points to change the legs, width or depth.`); break; }
        mutate(() => { cornerFromTop(c, d.pts); if (c.shape) delete c.shape.top; S.shapeDesign = blankShapeDesign(); });
        goTab('room'); openEditor(c.id, 'shape'); break;
      }
      mutate(() => { c.shape = c.shape || {}; if (plain) delete c.shape[fc.view]; else c.shape[fc.view] = { pts: clone(d.pts), w: W, h: H }; S.shapeDesign = blankShapeDesign(); });
      goTab('room'); openEditor(c.id, 'shape'); break;
    }
    case 'se-cab-cancel': { const fc = S.shapeDesign && S.shapeDesign.forCab; mutate(() => { S.shapeDesign = blankShapeDesign(); }); goTab('room'); if (fc && cab(fc.id)) openEditor(fc.id, 'shape'); break; }
    case 'se-cab-reset': { const fc = S.shapeDesign.forCab, c = fc && cab(fc.id); if (!c) break; const [W, H] = cabShapeDims(c, fc.view); mutate(() => { S.shapeDesign.pts = [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }]; }); break; }
    case 'cab-shape-edit': { const [cid, v] = id.split(':'), c = cab(cid); if (!c) break; closeQuick(); mutate(() => editCabShape(c, v)); goTab('designer'); break; }
    case 'cab-shape-clear': { const [cid, v] = id.split(':'), c = cab(cid); if (!c) break; mutate(() => { if (c.shape) delete c.shape[v]; }); if (ui.quick) renderQuick(); break; }
    case 'se-mold-cancel': mutate(() => { S.shapeDesign = blankShapeDesign(); }); goTab('moldings'); break;
    case 'se-mold-reset': mutate(() => { S.shapeDesign.pts = moldStartPts(); }); break;
    case 'mold-draw': { const m = molding(id); if (!m) break; mutate(() => editMoldProfile(m)); goTab('designer'); break; }
    case 'mold-add-shape': { const mid = uid('mo'); mutate(() => { S.moldings.push({ id: mid, name: 'New molding', profile: 'shape', pts: moldStartPts(), h: 3.5, d: 2.25, fill: false, mat: S.materials[0].id }); moldFitShape(molding(mid)); editMoldProfile(molding(mid)); }); goTab('designer'); break; }
    case 'se-update': { const l = shapeLibItem(S.shapeDesign.sourceLib); if (l) mutate(() => Object.assign(l, shapeToLib(S.shapeDesign, l.id))); flash('Shape updated'); break; }
    case 'se-apply': {
      const d = S.shapeDesign, rm = S.rooms.find(r => (r.shapes || []).some(x => x.id === d.editShape));
      if (rm) { mutate(() => { const s = rm.shapes.find(x => x.id === d.editShape); Object.assign(s, { name: d.name, plane: d.plane, pts: clone(d.pts), thick: d.thick, mat: d.mat }); }); S.roomId = rm.id; ui.sel = { type: 'shape', id: d.editShape }; goTab('room'); }
      break;
    }
    case 'se-place': {
      const d = S.shapeDesign; let nid = d.sourceLib && shapeLibItem(d.sourceLib) ? d.sourceLib : null;
      mutate(() => { if (nid) Object.assign(shapeLibItem(nid), shapeToLib(d, nid)); else { nid = uid('sl'); S.shapeLib.push(shapeToLib(d, nid)); d.sourceLib = nid; } });
      ui.src = 'cabinets'; placeMode('shape:' + nid); break;
    }
    case 'calc': e.preventDefault(); if (calcFor && calcFor.id === id) closeCalc(); else openCalc(id); break;
    case 'calc-close': closeCalc(); break;
    case 'calc-apply': calcApply(); break;
    case 'calc-clear': { const t = document.getElementById(calcFor.id); closeCalc(); if (t) { t.value = t.dataset.shown || t.value.replace(/^=.*/, '') || '0'; delete t.dataset.shown; mutate(() => setFormula(t.dataset.obj, t.dataset.field, null)); } break; }
    case 'calc-ins': case 'calc-key': {
      const inp = $('#calc-in'); if (!inp) break;
      const a0 = inp.selectionStart ?? inp.value.length, a1 = inp.selectionEnd ?? a0;
      if (id === '⌫') { const b = a0 === a1 ? Math.max(0, a0 - 1) : a0; inp.value = inp.value.slice(0, b) + inp.value.slice(a1); inp.setSelectionRange(b, b); }
      else { const t = a === 'calc-ins' && /[\w)]$/.test(inp.value.slice(0, a0).trim()) ? ' + ' + id : id; inp.value = inp.value.slice(0, a0) + t + inp.value.slice(a1); inp.setSelectionRange(a0 + t.length, a0 + t.length); }
      inp.focus(); calcPreview(); break;
    }
    case 'look': { const i = id.indexOf(':'); setLook(id.slice(0, i), id.slice(i + 1)); if (ui.tab === 'settings') renderSettings(); else if (ui.tab === 'room') { renderSources(); renderProps(); } break; }
    case 'help-flip': setLook('help', look.help === 'show' ? 'hide' : 'show'); if (ui.tab === 'settings') renderSettings(); else if (ui.tab === 'room') { renderSources(); renderProps(); } break;
    case 'theme-flip': flipTheme(); if (ui.tab === 'settings' && typeof renderSettings === 'function') renderSettings(); break;
    case 'look-reset': look = { ...LOOK_DEFAULTS }; setLook('theme', ''); renderSettings(); break;
    case 'var-add': mutate(() => { const n = (S.job.vars || []).length + 1; (S.job.vars = S.job.vars || []).push({ id: uid('v'), k: 'VAR' + n, v: 0 }); }); break;
    case 'cvar-add': { const c = cab(id); if (c) mutate(() => { c.vars = c.vars || []; c.vars.push({ id: uid('cv'), k: 'P' + (c.vars.length + 1), v: 0 }); }); break; }
    case 'cvar-del': { const [cid, vid] = id.split(':'), c = cab(cid); if (c) mutate(() => { c.vars = (c.vars || []).filter(v => v.id !== vid); }); break; }
    case 'var-del': mutate(() => { S.job.vars = S.job.vars.filter(v => v.id !== id); }); break;
    case 'qe-close': closeQuick(); break;
    case 'qe-more': case 'ed-open': openEditor(id || ui.quick); break;
    case 'ed-quick': ui.qeBig = false; renderQuick(); break;
    case 'cs-view': ui.csView = id; renderQuick(); break;
    case 'cs-preset': cabPresetApply(id); break;
    case 'ed-undo': case 'ed-redo': undoRedo(a === 'ed-undo' ? -1 : 1); if (ui.quick) renderQuick(); break;
    case 'ed-tab': {
      ui.edTab = id; ui.edPv = ''; if (id === 'interior') ui.ed3d = false;
      if (ui.ed3Big) { ui.ed3Big = false; ui.ed3Fresh = true; if (typeof edViewer !== 'undefined' && edViewer && edViewer.ok) edViewer.setMode('persp'); }
      // Interior opens on the first opening that has an inside (a door or open space), not a drawer.
      const c = qeCab(), rows = (c && c.rows) || [], r = rows[ui.qeRow | 0];
      if (id === 'interior' && r && !['door', 'open'].includes(r.type)) { const i = rows.findIndex(x => ['door', 'open'].includes(x.type)); if (i >= 0) ui.qeRow = i; }
      renderQuick(); break;
    }
    case 'ed-part': { if (e.target.closest('.pe-build')) break; const now = Date.now(), dbl = ui.edPartClick && ui.edPartClick.i === id && now - ui.edPartClick.t < 450; ui.edPartClick = { i: id, t: now }; ui.edPart = id; if (dbl && cab(peHost())) { openPartEdit(peHost(), id); break; } renderQuick(); break; }
    case 'ed-step': edStep(+id); break;
    // The editor's own preview turns into a 3D view of the cabinet (wide tabs have no preview, so Size opens).
    case 'ed-3d': ui.ed3d = !ui.ed3d; if (ui.ed3d && ED_WIDE.includes(ui.edTab)) ui.edTab = 'size'; renderQuick(); break;
    // The picture on the left: the front, the inside with the fronts off, or 3D.
    case 'ed-pv': ui.ed3d = id === '3d'; ui.edPv = id === '3d' ? '' : id; renderQuick(); break;
    // 0.63.28: the big 3D view with looks and cameras (ed3dview.js).
    case 'ed-big3d': case 'ed3-look': case 'ed3-cam': case 'ed3-show': ed3Act(a, id); break;
    case 'ed-3d-fit': if (typeof edView3DFit === 'function') edView3DFit(); break;
    case 'ed-split': { const c = qeCab(), [i, n] = id.split(':').map(Number); if (c) mutate(() => edSplitRows(c, i, n)); break; }
    case 'ed-hsplit': { const c = qeCab(); if (c && c.rows[+id]) mutate(() => edSplitRows(c, +id, 2)); break; }
    case 'ed-join': {
      // Side by side fronts become one; otherwise the opening takes in the one below it.
      const c = qeCab(), i = +id, row = c && c.rows[i]; if (!row) break;
      if ((row.count | 0) > 1) { mutate(() => { row.count = 1; }); break; }
      const nx = c.rows[i + 1]; if (!nx) break;
      mutate(() => {
        const num = v => v !== '*' && v !== '' && v !== undefined && isFinite(+v);
        row.h = num(row.h) && num(nx.h) ? +row.h + +nx.h : '*';
        c.rows.splice(i + 1, 1);
        (c.inserts || []).forEach(it => { if (it.row !== undefined && it.row !== '' && +it.row > i) it.row = +it.row - 1; });
      }); break;
    }
    case 'ed-vsplit': { const c = qeCab(), row = c && c.rows[+id]; if (row) mutate(() => { row.count = Math.min(6, (row.count || 1) * 2); if (row.count > 1) delete row.hinge; }); break; }
    case 'ed-grid': ui.edGrid = !ui.edGrid; renderQuick(); break;
    case 'ed-gridset': { const [k, v] = id.split(':'); ui['edGrid' + k] = v; renderQuick(); break; }
    case 'ed-grid-apply': { const c = qeCab(); if (c && c.rows[+id]) { mutate(() => edGridSplit(c, +id)); ui.edGrid = false; renderQuick(); } break; }
    case 'clip-copy': case 'clip-cut': ui.sel = { type: 'cab', id }; hideCtx(); clipCopy(a === 'clip-cut'); break;
    case 'clip-paste-pt': hideCtx(); clipPaste(ui.ctxPt ? { p: ui.ctxPt } : ui.ctxClient ? clipAtClient(ui.ctxClient) : null); break;
    // 0.64.496: right-click Paste here on a cabinet: at the pointer, so a taken spot goes to the nearest open one.
    case 'clip-paste-here': hideCtx(); clipPaste(ui.ctxClient ? clipAtClient(ui.ctxClient) : null); break;
    case 'clip-paste-at': {
      // On a wall: the face and height clicked (plan, elevation or 3D, wallAt).
      const [wid, at] = id.split(':'), w = wall(wid); hideCtx(); if (!w) break;
      const wa = ui.ctxClient ? wallAt(ui.ctxClient) : null, ok = wa && wa.wid === wid;
      clipPaste({ wid, a: +at, side: ok ? wa.side : elevSide(w), y: ok ? wa.y : NaN }); break;
    }
    case 'cab-dup': {
      const c = cab(id), off = findFree(c, c.wall, c.side, c.off + c.w, null);
      if (off === null) { flash('There is no room on this wall for a copy.'); break; }
      let nc; mutate(() => { nc = clone(c); nc.id = uid('c'); nc.off = r3(off); S.cabinets.push(nc); addCabStrips(nc.id, cabStrips(c.id)); });
      ui.sel = { type: 'cab', id: nc.id }; render(); break;
    }
    case 'cab-center': case 'cab-center-open': {
      // 0.64.429: one cabinet, or the picked group it is in as one block (groupmove.js).
      const c = cab(id); if (!c) break; const was = c.off, many = isGroupMove(c);
      mutate(() => { const r = centerSet(c, a === 'cab-center-open'); if (!r.free) shiftSet(moveAll(moveSet(c)), -r.got); });
      flash(Math.abs(c.off - was) > 0.001 ? (a === 'cab-center' ? 'Centered on the wall' : 'Centered in the opening') : `${many ? 'They are' : 'It is'} already there, or there is no room to move ${many ? 'them' : 'it'}`); break;
    }
    case 'cab-center-win': {
      // 0.64.721: a sink cabinet centered on the window over it, with its sink (fixtures.js sinkToWindow).
      const c = cab(id), s = c && sinksOfCab(c)[0]; if (!s) break; let msg = '';
      mutate(() => { msg = sinkToWindow(s, true); }); flash(msg || 'Centered on the window'); break;
    }
    case 'cab-autofill': {
      // One click fills the empty space on this wall, at this cabinet's height, with cabinets like it.
      const c = cab(id); if (!c || !c.wall) break;
      if (c.corner) { flash('Pick a straight cabinet to autofill with, not a corner.'); break; }
      let made = []; mutate(() => { made = autofillWall(c); });
      flash(made.length ? `Added ${nCab(made.length)} like ${LBL[c.id] || 'this one'}` : 'No open space on this wall wide enough to fill');
      break;
    }
    case 'cab-shift-up': {
      // Up to the ceiling line. Something above it in the way (an upper over a base): it stays where it was.
      const ids = id ? [id] : multiIds(); let moved = 0, blocked = 0;
      mutate(() => ids.forEach(cid => { const c = cab(cid); if (!c) return; const was = c.elev || 0, off = c.off; if (!shiftUp(c)) return; if (!settle(c) || Math.abs(c.off - off) > 0.001) { c.elev = was; c.off = off; blocked++; } else moved++; }));
      flash(moved ? `Up to ${fmtLen(ceilGap())}" off the ceiling` + (blocked ? ` (${blocked} blocked by a cabinet above)` : '') : blocked ? 'A cabinet above is in the way' : 'It is already up at the ceiling line'); break;
    }
    case 'cab-push-L': case 'cab-push-R': {
      // Slide it until it touches its neighbour (or the wall) on that side, like Mozaik's clearance arrows.
      const c = cab(id); if (!c) break; const was = c.off, end = a.slice(-1);
      mutate(() => { const r = moveSetGap(c, end, 0); if (!r.free) shiftSet(moveAll(moveSet(c)), -r.got); });
      if (Math.abs(c.off - was) < 0.001) flash(`${isGroupMove(c) ? 'They are' : 'It is'} already against that side`); break;
    }
    case 'cab-pocket': { const c = cab(id); if (!c) break; const on = c.pocket !== 'on'; mutate(() => { if (on) c.pocket = 'on'; else delete c.pocket; }); flash(on ? 'Pocket doors on' : 'Pocket doors off'); break; }
    case 'cab-false': { const c = cab(id); if (!c) break; const on = c.falseFront !== 'on'; mutate(() => { if (on) c.falseFront = 'on'; else delete c.falseFront; }); flash(on ? 'False fronts on: every front is glued on, no hinges, slides, drawer boxes, shelves or inserts' : 'False fronts off'); break; }
    case 'cab-pxset-clear': { const c = cab(id); if (c) mutate(() => { delete c.pxSet; }); flash('Every amount is worked out again'); break; }
    case 'cab-finint': { const c = cab(id); if (!c) break; const on = !c.finInt; mutate(() => { if (on) c.finInt = true; else delete c.finInt; }); flash(on ? 'Finished interior on' : 'Finished interior off'); break; }
    case 'cab-flip': {
      if ((cab(id) || {}).noMirror) { flash('Flip is turned off for this cabinet (Info tab).'); break; }
      const c = cab(id), off = findFree(c, c.wall, -c.side, c.off, c.id);
      if (off === null) { flash('There is no room on the other side of this wall.'); break; }
      mutate(() => { c.side = -c.side; c.off = r3(off); }); break;
    }
    case 'cab-to-lib': {
      const c = cab(id), nid = uid('l');
      mutate(() => { const li = designToLib({ ...designCabFrom(c), name: c.name + ' (custom)' }, nid), lt = cabStrips(c.id); if (lt.length) li.lights = lt; S.library.push(li); c.libId = nid; });
      flash('Saved to the library'); break;
    }
    case 'cab-to-designer': { const c = cab(id); mutate(() => { S.designer = { ...designCabFrom(c), sourceLib: null, name: c.name + ' (custom)' }; }); goTab('designer'); break; }
    case 'capx-add': { const [wid, a] = id.split(':'); addCustomCap(wid, a === '' ? NaN : +a); break; }
    case 'capx-del': { const [wid, cid] = id.split(':'), w = wall(wid); if (w) mutate(() => { w.caps = (w.caps || []).filter(x => x.id !== cid); }); break; }
    case 'cab-panelup': { const [cid, end] = id.split(':'), c = cab(cid); if (c) mutate(() => { const u = { ...(c.panelUp || {}) }; if (u[end]) delete u[end]; else u[end] = 1; if (Object.keys(u).length) c.panelUp = u; else delete c.panelUp; }); break; }
    // 0.64.529: keep this end apart from the cabinets stacked on or under it (own filler and end panel), or join it again.
    case 'cab-apart': { const [cid, end] = id.split(':'), c = cab(cid); if (c) mutate(() => {
      const on = !joinOff(c, end), ap = k => { k.endApart = { ...(k.endApart || {}) }; if (on) k.endApart[end] = 1; else delete k.endApart[end]; if (!Object.keys(k.endApart).length) delete k.endApart; };
      ap(c); if (!on) [stackAt(c, end, true, true), stackAt(c, end, false, true)].forEach(k => { if (k) ap(k); });
    }); break; }
    case 'cab-floor': { const [cid, end, k] = id.split(':'), c = cab(cid); if (c && (k === 'toe' || k === 'floor')) mutate(() => { c.endFloor = { ...(c.endFloor || {}), [end]: k }; }); break; }
    case 'cab-end': { const [cid, end, k] = id.split(':'), c = cab(cid), ch = END_CHOICES.find(x => x[0] === k); if (c && ch) mutate(() => { c.endHand = { ...(c.endHand || {}), [end]: 1 }; c['fill' + end] = ch[2]; c['panel' + end] = ch[3]; }); break; }
    case 'cap-end': { const [wid, end] = id.split(':'), w = wall(wid); if (w && capEndFree(w, end, capSideOf(w, end))) { mutate(() => { w['cap' + end] = { ...capDefaults(w), side: elevSide(w), ...(w['cap' + end] || {}), on: true }; settleWall(w); }); select({ type: 'wall', id: wid }); } break; }
    case 'wall-split': { const [wid, a] = id.split(':'), w = wall(wid); if (!w) break; let w2 = null; const blk = wallSplitBlock(w, +a); if (blk) { flash(`${blk[0].toUpperCase() + blk.slice(1)} stands right there. Split the wall where nothing is on it, past the cabinets, windows and doors.`); break; } mutate(() => { w2 = splitWall(w, +a); }); if (w2) { select({ type: 'wall', id: w.id }); flash(`Split into ${wallName(w)} and ${wallName(w2)}. Pick either piece to move or delete it.`); } break; }
    case 'wall-apart': { const [wid, end] = id.split(':'), w = wall(wid); if (!w) break; let n = 0; mutate(() => { n = disconnectWallEnd(w, end); }); flash(n ? 'Disconnected: that end no longer pulls the wall it meets along when either one moves.' : 'Nothing is joined to that end.'); break; }
    case 'wall-rejoin': { const w = wall(id); if (!w) break; let n = 0; mutate(() => { n = reconnectWall(w); }); flash(n ? 'Reconnected.' : 'No wall touches its ends to reconnect.'); break; }
    case 'wall-fx': { const [wid, pid, a] = id.split(':'); fixtAddOnWall(pid, wid, a === '' ? NaN : +a); break; }
    case 'wall-sel': select({ type: 'wall', id }); ui.elevWall = id; renderRoom(); break;
    case 'wall-del': deleteWalls([id]); break;
    case 'face': { const o = resolve(ref), fp = FACE_PRESETS.find(f => f.id === id); if (o && fp) mutate(() => { o.rows = clone(fp.rows); }); break; }
    case 'row-add': { const o = resolve(ref); if (o) { ui.rowsOpen = true; mutate(() => o.rows.push({ type: 'door', h: '*', count: 1 })); } break; }
    case 'row-del': { const o = resolve(ref); if (o) { ui.rowsOpen = true; mutate(() => o.rows.splice(+el.dataset.i, 1)); } break; }
    case 'param-reset': { const o = resolve(ref); if (o) mutate(() => { delete o[el.dataset.k]; }); break; }
    case 'cust-add': { const o = resolve(ref); if (o) mutate(() => { (o.custom = o.custom || []).push({ k: '', v: '' }); }); break; }
    case 'cust-del': { const o = resolve(ref); if (o) mutate(() => o.custom.splice(+el.dataset.i, 1)); break; }
    case 'list-add': { const o = resolve(ref), p = el.dataset.prop; if (o) mutate(() => { (o[p] = o[p] || []).push({ ...LIST_DEFAULTS[p] }); }); break; }
    case 'list-del': { const o = resolve(ref), p = el.dataset.prop; if (o) mutate(() => o[p].splice(+el.dataset.i, 1)); break; }
    case 'show-parts': cutPickOnly([id]); break;
    case 'dxfunit-cutlist': closeQuick(); goTab('cutlist'); break;
    case 'part': { const now = Date.now(), dbl = ui.cutClick && ui.cutClick.i === id && now - ui.cutClick.t < 450; ui.cutClick = { i: id, t: now }; ui.partSel = id; renderCutlist(); if (dbl) { const p = cutScope().parts.find((q, i) => q.cabId + '#' + i === id); if (p && cab(p.cabId)) openPartEdit(p.cabId, peKeyOf(p)); } break; }
    case 'cut-edit-part': { const [cid, ...k] = id.split('|'); openPartEdit(cid, k.join('|')); break; }
    case 'lib-sel': ui.libSel = id; renderLibrary(); break;
    case 'lib-grp': ui.libGrp = id; pickState().pickQ.prod = ''; renderLibrary(); break;
    case 'lib-prices': ui.libPs = priceSheet().id; goTab('prices'); break;
    case 'pg-fold': foldToggle(id); render(); break;
    case 'lib-dup': { const l = libItem(id), nl = { ...clone(l), id: uid('l'), name: l.name + ' copy' }; mutate(() => S.library.push(nl)); ui.libSel = nl.id; render(); break; }
    case 'lib-del': mutate(() => { S.library = S.library.filter(x => x.id !== id); }); break;
    case 'lib-place': ui.tab = 'room'; placeMode(id); break;
    case 'models-import': pickModelFolder(); break;
    case 'designer-new': mutate(() => { S.designer = blankDesign(); }); if (designerViewer) designerViewer.fitted = false; goTab('designer'); break;
    case 'designer-load': mutate(() => { S.designer = designFromLib(libItem(id)); }); if (designerViewer) designerViewer.fitted = false; goTab('designer'); break;
    case 'des-save': case 'des-place': case 'des-update': {
      const d = S.designer; let lid = d.sourceLib;
      mutate(() => {
        if (a === 'des-save' || !lid || !libItem(lid)) { lid = uid('l'); S.library.push(designToLib(d, lid)); d.sourceLib = lid; }
        else S.library[S.library.findIndex(l => l.id === lid)] = designToLib(d, lid);
      });
      if (a === 'des-place') { ui.libSel = lid; ui.tab = 'room'; ui.src = 'cabinets'; placeMode(lid); }
      else flash(a === 'des-update' ? 'Library template updated' : 'Saved to the library');
      break;
    }
    case 'mat-sel': ui.matSel = id; renderMaterials(); break;
    case 'door-view': ui.doorView = id; renderDoors(); break;
    case 'dtpl-sel': pickState().pick.doorT = id; renderDoors(); break;
    case 'dtpl-pv': ui.dtplPv = id; renderDoors(); break;
    case 'gaps-settings': ui.setTab = 'params'; goTab('settings'); break;
    case 'mat-sort': mutate(() => { S.materials.sort((a, b) => (b.thick || 0) - (a.thick || 0) || String(a.name).localeCompare(String(b.name), undefined, { numeric: true })); }); flash('Sorted thickest first in each group'); break;
    case 'mat-fold-all': { const f = pageFold(); [...new Set(S.materials.flatMap(m => ['mat/' + (m.group || ''), ...(m.sub ? ['mat/' + (m.group || '') + '/' + m.sub] : [])]))].forEach(k => { if (id === 'open') f[k] = 1; else delete f[k]; }); try { localStorage.setItem(KEY + '.pfold', JSON.stringify(f)); } catch (_) {} renderMaterials(); break; }
    case 'mat-view': ui.matView = id; renderMaterials(); break;
    case 'mat-add': foldOpen('mat/'); mutate(() => { ui.matSel = uid('m'); S.materials.push({ id: ui.matSel, name: 'New material', kind: 'sheet', thick: 0.75, sheetW: 49, sheetL: 97, grain: false, cost: 0, color: '#d8cfc0', texture: null, procedural: null, texScale: 24 }); }); break;
    case 'mat-del': {
      const inUse = JSON.stringify({ t: S.matTemplates, d: S.doorStyles, p: S.panels, c: S.countertops, m: S.moldings }).includes('"' + id + '"');
      if (inUse) { el.textContent = 'In use'; el.disabled = true; break; }
      // 0.64.335: its other thicknesses stay, on their own.
      mutate(() => { S.materials = S.materials.filter(m => m.id !== id); S.materials.forEach(m => { if (m.sizeOf === id) delete m.sizeOf; }); }); break;
    }
    // 0.64.335: Materials › Size › Sizes available (matsizes.js).
    case 'mat-size-add': mutate(() => matSizeAdd(mat(id))); break;
    case 'mat-size-del': { const j = id.lastIndexOf(':'), m = mat(id.slice(0, j)); if (m && Array.isArray(m.sizes)) mutate(() => { m.sizes.splice(+id.slice(j + 1), 1); if (!m.sizes.length) delete m.sizes; }); break; }
    case 'mat-thick-off': { const m = mat(id); if (m) mutate(() => { delete m.sizeOf; }); break; }
    case 'tex-clear': mutate(() => { mat(id).texture = null; }); renderTexPick(); break;
    case 'tex-lib': openTexPick(id); break;
    case 'tex-close': closeTexPick(); break;
    case 'tex-cat': ui.texPick.cat = id; ui.texPick.sub = ''; ui.texPick.q = ''; renderTexPick(); break;
    case 'tex-sub': ui.texPick.sub = id; renderTexPick(); break;
    case 'tex-pick': pickTexture(+id); break;
    case 'mtc-add': mutate(() => S.matTemplates.cabinet.push({ ...clone(S.matTemplates.cabinet[0]), id: uid('mt'), name: 'New cabinet materials' })); break;
    case 'fin-add': { const f0 = finishList()[0] || {}; mutate(() => finishList().push({ id: uid('fin'), name: 'New finish', front: f0.front || '', panel: f0.panel || '', sheet: f0.sheet || '', solid: f0.solid || '' })); break; }
    case 'fin-del': mutate(() => { S.finishes = finishList().filter(f => f.id !== id); unsetPick('finish', id, S.finishes[0].id); matSets().forEach(t => { if (t.finish === id) t.finish = S.finishes[0].id; }); }); break;
    case 'mat-set-save': saveMatSet(); break;
    case 'mset-add': { const d = S.job.defaults; mutate(() => matSets().push({ id: uid('ms'), name: 'New material template', doorT: d.doorT, finish: d.finish, cabMatT: d.cabMatT, drawerMatT: d.drawerMatT })); break; }
    case 'mset-del': mutate(() => { S.matTemplates.job = matSets().filter(t => t.id !== id); }); break;
    case 'mtd-add': mutate(() => S.matTemplates.drawer.push({ ...clone(S.matTemplates.drawer[0]), id: uid('dt'), name: 'New drawer materials' })); break;
    case 'mtc-del': mutate(() => { S.matTemplates.cabinet = S.matTemplates.cabinet.filter(t => t.id !== id); unsetPick('cabMatT', id, S.matTemplates.cabinet[0].id); }); break;
    case 'mtd-del': mutate(() => { S.matTemplates.drawer = S.matTemplates.drawer.filter(t => t.id !== id); unsetPick('drawerMatT', id, S.matTemplates.drawer[0].id); }); break;
    case 'door-add': {
      const pr = DOOR_PRESETS.find(x => x.id === ($('#doorpreset') || {}).value) || DOOR_PRESETS[0], nid = uid('d'), { id: _, name, ...rest } = pr;
      const m = (S.doorStyles.find(x => x.id === ui.doorSel) || S.doorStyles[0] || {}).mat || S.materials[0].id;
      mutate(() => S.doorStyles.push({ ...DOOR_DEFAULTS, id: nid, name: 'New ' + name.toLowerCase() + ' door', mat: m, panelMat: m, ...rest, ...(rest.panelMat && !mat(rest.panelMat) ? { panelMat: m } : {}), ...(jobDoorLib() ? { lib: jobDoorLib() } : {}) }));
      ui.doorSel = nid; render(); break;
    }
    case 'door-dup': { const t = S.doorStyles.find(x => x.id === id), nid = uid('d'); mutate(() => S.doorStyles.push({ ...clone(t), id: nid, name: t.name + ' copy', ...(jobDoorLib() ? { lib: jobDoorLib() } : {}) })); ui.doorSel = nid; render(); break; }
    case 'door-sel': ui.doorSel = id; ui.doorPick = null; renderDoors(); break;
    case 'door-pick': { const [k, i] = id.split(':'); ui.doorPick = !k || (ui.doorPick && ui.doorPick.k === k && ui.doorPick.i === +i) ? null : { k, i: +i }; renderDoors(); break; }
    case 'door-split': { const [dir, ri, ci] = id.split(':'), d = S.doorStyles.find(x => x.id === ui.doorSel); if (!d) break; mutate(() => doorSplit(d, dir, +ri, +ci)); ui.doorPick = { k: 'mid' + dir, i: dir === 'rail' ? +ri : +ci }; renderDoors(); break; }
    case 'door-join': { const [dir, i] = id.split(':'), d = S.doorStyles.find(x => x.id === ui.doorSel); if (!d) break; mutate(() => doorJoin(d, dir, +i)); ui.doorPick = null; renderDoors(); break; }
    case 'door-prev': ui.doorPrev = id; if (id === 'custom' && !ui.doorCW) { ui.doorCW = 15; ui.doorCH = 30; } renderDoors(); break;
    case 'param-fold': ui.paramFold = { ...(ui.paramFold || {}), [id]: el.getAttribute('aria-expanded') === 'true' }; try { localStorage.setItem(KEY + '.paramFold', JSON.stringify(ui.paramFold)); } catch (_) {} render(); if (ui.quick) renderQuick(); break;
    case 'door-fold': ui.doorFold = { ...(ui.doorFold || {}), [id]: !doorSecShut(id) }; try { localStorage.setItem(KEY + '.doorFold', JSON.stringify(ui.doorFold)); } catch (_) {} renderDoors(); break;
    case 'door-cat': ui.doorShut = { ...(ui.doorShut || {}), [id]: !(ui.doorShut || {})[id] }; renderDoors(); break;
    case 'door-3d': ui.door3d = !ui.door3d; renderDoors(); break;
    case 'door3d-view': ui.door3dView = id; if (doorViewer) doorViewer.fitted = null; buildDoor3D(); break;
    case 'tmk-add': mutate(() => { if (!Array.isArray(S.topMakers) || !S.topMakers.length) S.topMakers = TOP_MAKERS0.map(x => ({ ...x })); S.topMakers.push({ id: uid('tmk'), name: 'New countertop maker', kind: 'buy' }); }); render(); break;
    case 'tmk-del': mutate(() => { S.topMakers = (S.topMakers || TOP_MAKERS0.map(x => ({ ...x }))).filter(x => x.id !== id || ['shop', 'fab', 'others'].includes(x.id)); S.countertops.forEach(t => { if (t.maker === id) delete t.maker; }); }); render(); break;
    case 'dmk-add': mutate(() => { if (!Array.isArray(S.doorMakers) || !S.doorMakers.length) S.doorMakers = DOOR_MAKERS0.map(x => ({ ...x })); S.doorMakers.push({ id: uid('dmk'), name: 'New door maker', kind: 'buy', list: '', each: 0, rate: 0, min: 0 }); }); renderDoors(); break;
    case 'dmk-del': mutate(() => { S.doorMakers = (S.doorMakers || DOOR_MAKERS0.map(x => ({ ...x }))).filter(x => x.id !== id || x.id === 'shop'); S.doorStyles.forEach(d => { if (d.makerPaint === id) delete d.makerPaint; if (d.makerHard === id) delete d.makerHard; }); }); renderDoors(); break;
    case 'door-del': mutate(() => removeFrom('doorStyles', id, [[() => S.doorTemplates, 'door'], [() => S.doorTemplates, 'drawer'], [() => S.doorTemplates, 'falseFront']])); break;
    case 'dtpl-add': { const t0 = S.doorTemplates.find(inJobDoorLib) || S.doorTemplates[0], nt = { ...clone(t0), id: uid('door'), name: 'New door template' }; if (jobDoorLib()) nt.lib = jobDoorLib(); else delete nt.lib; mutate(() => S.doorTemplates.push(nt)); pickState().pick.doorT = nt.id; render(); break; }
    case 'dtpl-dup': { const t = S.doorTemplates.find(x => x.id === id), nt = { ...clone(t), id: uid('door'), name: t.name + ' copy', ...(jobDoorLib() ? { lib: jobDoorLib() } : {}) }; mutate(() => S.doorTemplates.push(nt)); pickState().pick.doorT = nt.id; render(); break; }
    // 0.64.77: door libraries (doorLibBar in tabs.js).
    case 'dlib-new': ui.dlibNaming = 'new'; renderDoors(); setTimeout(() => { const f = $('#dlib-name'); if (f) f.focus(); }, 0); break;
    case 'dlib-rename': ui.dlibNaming = 'rename'; renderDoors(); setTimeout(() => { const f = $('#dlib-name'); if (f) { f.focus(); f.select(); } }, 0); break;
    case 'dlib-cancel': ui.dlibNaming = null; renderDoors(); break;
    case 'dlib-ok': doorLibName(); break;
    case 'dlib-del': {
      const l = jobDoorLib(); if (!l || l === DOOR_MAIN_LIB) break;
      const n = [...S.doorStyles, ...S.doorTemplates].filter(x => doorLibOf(x) === l).length;
      mutate(() => { [...S.doorStyles, ...S.doorTemplates].forEach(x => { if (doorLibOf(x) === l) delete x.lib; }); S.doorLibs = (S.doorLibs || []).filter(x => x !== l); delete S.job.doorLib; delete S.job.doorSwap; });
      flash(`Deleted the ${l} library.${n ? ` Its ${n} style${n === 1 ? '' : 's'} and template${n === 1 ? '' : 's'} moved to Main.` : ''}`); break;
    }
    case 'dtpl-del': mutate(() => { S.doorTemplates = S.doorTemplates.filter(x => x.id !== id); unsetPick('doorT', id, S.doorTemplates[0].id); }); break;
    case 'panel-add': { const nid = uid('p'); mutate(() => S.panels.push({ id: nid, name: 'New panel fit', frontOverhang: 0.875, scribe: 0.5, toFloor: true })); pickState().pick.panel = nid; render(); break; }
    case 'lp-pick': render(); break;
    case 'pt-view': ui.ptView = id; render(); break;
    case 'pt-part': ui.ptKind = id; render(); break;
    case 'panel-del': mutate(() => { S.panels = S.panels.filter(x => x.id !== id); unsetPick('panelStyle', id, S.panels[0].id); }); break;
    case 'hw-kind': ui.hwKind = id; ui.hwPv = 0; renderHardware(); break;
    case 'hw-pv': ui.hwPv = +id; renderHardware(); break;
    case 'ins-view': ui.insView = id; renderInserts(); break;
    case 'hw-sel': { const h = hw(id); if (h) { pickState().pick['hw-' + h.kind] = id; pickState().pick['hw-all'] = id; } renderHardware(); break; }
    case 'hw-group': ui.hwGroup = id; renderHardware(); break;
    case 'hw-sweep': if (typeof hwSweepJobs === 'function') { flash('Reading every saved job…'); hwSweepJobs(true).then(r => { if (!r) flash('The shop library is only kept in the Extension Hub.'); }); } break;
    case 'hw-add': {
      const base = hwOf(id)[0];
      const blank = { slide: hwOf('slide')[0], hinge: hwOf('hinge')[0], pull: hwOf('pull')[0], shelfpin: hwOf('shelfpin')[0], joint: defaultJoints()[0], leg: { kind: 'leg', feet: true, ...LEG_DEF }, rod: { kind: 'rod', perFt: '' }, grill: { kind: 'grill', shape: 'speakeasy', w: 5.75, h: 7, d: 0.75, finish: '#7a3f22', cost: '', install: '', hwCat: 'Screens and grills' } }[id];
      mutate(() => { S.hardware.push(base || blank ? { ...clone(base || blank), id: uid('hw'), name: 'New ' + ({ slide: 'drawer slide', hinge: 'hinge', pull: 'pull', shelfpin: 'shelf pin', joint: 'joint template', leg: 'leg', rod: 'closet rod', grill: 'door grill' }[id] || 'hardware') } : { id: uid('hw'), kind: 'other', name: 'New hardware', perCabinet: 1, cats: ['Base', 'Wall', 'Tall'] }); const nh = S.hardware[S.hardware.length - 1]; pickState().pick['hw-' + nh.kind] = nh.id; });
      break;
    }
    case 'hw-dup': { const h = hw(id), nid = uid('hw'); mutate(() => S.hardware.push({ ...clone(h), id: nid, name: h.name + ' copy' })); pickState().pick['hw-' + h.kind] = nid; pickState().pick['hw-all'] = nid; break; }
    case 'hw-del': mutate(() => {
      const k = hw(id).kind; S.hardware = S.hardware.filter(h => h.id !== id); const f = hwOf(k)[0];
      if (['slide', 'hinge', 'pull', 'shelfpin', 'leg', 'rod'].includes(k)) unsetPick(k, id, k === 'pull' ? '' : f && f.id);
      if (k === 'joint') ['jointU', 'jointF'].forEach(j => unsetPick(j, id, f && f.id));
      if (k === 'pull') S.doorTemplates.forEach(t => { if (t.pull === id) t.pull = f && f.id; if (t.drawerPull === id) t.drawerPull = f && f.id; });
    }); break;
    case 'pin-use': mutate(() => { S.job.defaults.shelfpin = id; }); break;
    case 'leg-use': mutate(() => { S.job.defaults.leg = id; }); break;
    case 'top-add': { const nid = uid('top'); mutate(() => S.countertops.push({ ...clone(S.countertops[0]), id: nid, name: 'New countertop' })); pickState().pick.top = nid; ui.topView = 'styles'; render(); break; }
    case 'top-pick': pickState().pick.top = id; ui.topView = 'styles'; renderCountertops(); break;
    case 'top-view': ui.topView = id; renderCountertops(); break;
    case 'top-run': ui.topRun = ui.topRun === id ? '' : id; renderCountertops(); break;
    case 'top-del': mutate(() => { S.countertops = S.countertops.filter(t => t.id !== id); unsetPick('countertop', id, S.countertops[0].id); S.rooms.forEach(r => Object.values(r.ctRuns || {}).forEach(o => { if (o.top === id) delete o.top; })); }); break;
    case 'mold-add': { const nid = uid('mo'); mutate(() => S.moldings.push({ id: nid, name: 'New molding', profile: 'crown', h: 3, d: 2, fill: false, mat: S.materials[0].id })); pickState().pick.mold = nid; ui.moldView = 'styles'; render(); break; }
    case 'mold-pick': pickState().pick.mold = id; ui.moldView = 'styles'; renderMoldings(); break;
    case 'mold-view': ui.moldView = id; renderMoldings(); break;
    case 'mold-run': ui.moldRun = ui.moldRun === +id ? -1 : +id; renderMoldings(); break;
    case 'mold-del': mutate(() => { S.moldings = S.moldings.filter(m => m.id !== id); allCabs().forEach(c => { if (c.molding === id) c.molding = null; if (c.baseMold === id) c.baseMold = null; }); unsetPick('molding', id, S.moldings[0].id); }); break;
    case 'mold-quick': {
      const box = el.closest('.qm-box'), q = k => box.querySelector('.qm-' + k);
      // Blank distance: every upper gets it (a crown run along the tops of the uppers, wherever the ceiling is).
      const mid = q('mold').value, gt = q('gap').value.trim(), gap = gt === '' ? Infinity : parseLen(gt), tall = q('tall').checked;
      if (gt !== '' && !isFinite(gap)) { q('note').textContent = 'Enter a distance, like 12 or 6 1/2.'; break; }
      ui.qmGap = isFinite(gap) ? gap : ''; ui.qmTall = tall; let n = 0;
      // 0.64.346: the cabinets it builds on follow the room's tiers (Settings › Tops and molding, the list above).
      mutate(() => { curRoom().settings.molding = mid === S.job.defaults.molding ? '' : mid; S.cabinets.forEach(c => { if (!wall(c.wall) || c.autoOf) return; if (c.moldPick && molding(c.molding)) return; if (!isFinite(moldCeilGap(c)) && molding(c.molding) && !c.moldPick) { c.molding = null; delete c.moldTiers; return; } if ((cabKind(c) === 'Wall' || (tall && cabKind(c) === 'Tall')) && moldCeilGap(c) <= gap + 1e-6 && isFinite(moldCeilGap(c))) { c.molding = mid; delete c.moldTiers; n++; } }); });
      flash(n ? `Molding added to ${nCab(n)}` : 'No upper cabinets are that close to the ceiling'); break;
    }
    case 'mold-clear': mutate(() => S.cabinets.forEach(c => { c.molding = null; delete c.moldTiers; delete c.moldPick; })); break;
    case 'bmold-quick': {
      // 0.63.46: every base (and tall) cabinet standing on the floor gets the base molding; islands too unless unticked.
      const box = el.closest('.bm-box'), q = k => box.querySelector('.bm-' + k), mid = q('mold').value, tall = q('tall').checked, isl = q('isl').checked;
      ui.bmMold = mid; ui.bmTall = tall; ui.bmIsl = isl; let n = 0;
      const onFloor = c => (c.cat === 'Base' || (tall && c.cat === 'Tall')) && (+c.elev || 0) < 1 && !c.autoOf;
      const island = c => { const w = wall(c.wall); return !!(w && (w.island || w.hidden)); };
      // 0.64.481: island posts (a thick made panel, filed Tall) and legs on the floor get it too: it wraps round them (postMoldRuns).
      const post = c => typeof moldPostCab === 'function' && moldPostCab(c) && (+c.elev || 0) < 1;
      mutate(() => {
        S.cabinets.forEach(c => { if (!wall(c.wall) || !(onFloor(c) || post(c)) || (!isl && island(c)) || (c.moldPick && molding(c.baseMold))) return; c.baseMold = mid; n++; });
        (S.shapes || []).forEach(s => { if (typeof moldPostShape !== 'function' || !moldPostShape(s) || !wall(s.wall) || (+s.elev || 0) >= 1 || (!isl && island(s))) return; s.baseMold = mid; n++; });
      });
      flash(n ? `Base molding added to ${nCab(n)}` : 'No base cabinets on the floor in this room'); break;
    }
    case 'bmold-clear': mutate(() => { S.cabinets.forEach(c => { c.baseMold = null; delete c.moldPick; }); (S.shapes || []).forEach(s => { delete s.baseMold; }); }); break;
    case 'exp-fmt': ui.exportFmt = id; renderExport(); break;
    case 'exp-units': ui.exportUnits = id; renderExport(); break;
    // 0.64.288: Mozaik door list pasted a section at a time, read into Bywater's CSV (mozBywaterRead in tabs.js).
    case 'mozbw-read': {
      const v = ($('#mozpaste') || {}).value || '', g = id => (($('#' + id) || {}).value || '');
      ui.mozPick = { style: g('mozpk-style'), wood: g('mozpk-wood'), grain: g('mozpk-grain') };
      if (v.trim()) ui.mozPaste = (ui.mozPaste ? ui.mozPaste + '\n' : '') + '@pick ' + JSON.stringify(ui.mozPick) + '\n' + v;
      renderExport(); break; }
    case 'mozbw-clear': ui.mozPaste = ''; renderExport(); break;
    case 'door-export': mutate(() => { S.doorExport = id; }); flash(`Buyout doors export for ${(DOOR_EXPORTS.find(x => x.v === id) || {}).l}`); break;
    case 'exp-download': {
      const name = exportFileName(), ln = document.createElement('a'), u = URL.createObjectURL(new Blob([expFull || $('#exptext').value], { type: /\.csv$/.test(name) ? 'text/csv' : 'application/json' }));
      ln.href = u; ln.download = name; document.body.appendChild(ln); ln.click(); ln.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); break;
    }
    case 'copy': {
      const ta = $('#exptext'), note = $('#copynote');
      const full = expFull || ta.value, fallback = () => { if (ta.value !== full) ta.value = full; ta.focus(); ta.select(); note.textContent = 'Selected. Press Ctrl+C (Cmd+C) to copy.'; };
      try { navigator.clipboard.writeText(full).then(() => { note.textContent = 'Copied'; }, fallback); } catch (_) { fallback(); }
      break;
    }
    case 'save-files': {
      const job = S.job.name.replace(/[^\w -]/g, '').trim() || 'job', name = exportFileName();
      // The parts file goes next to the CIX files CNC Cutlist writes for the job.
      // Everything else goes in the job's own Exports folder (0.64.167).
      const f = new File([expFull || $('#exptext').value], name);
      (ui.exportFmt === 'cnc' ? hubSaveOver(f, `CNC/${job}`).then(() => `Files › CNC › ${job}`) : saveToJob(f, 'files'))
        .then(w => flash(`Saved to ${w}`), err => flash('Could not save: ' + err.message));
      break;
    }
    case 'cnc-save': case 'cnc-download': {
      const job = S.job.name.replace(/[^\w -]/g, '').trim() || 'job', name = `${typeof cncFileName === 'function' ? cncFileName() : job + ' parts'}.json`, cf = cncPartFile(true).file, text = JSON.stringify(cf, null, 2);
      if (!cf.parts.length) { flash('Nothing to send. Pick something to cut first.'); break; }
      if (a === 'cnc-download') { const u = URL.createObjectURL(new Blob([text], { type: 'application/json' })), ln = document.createElement('a'); ln.href = u; ln.download = name; document.body.appendChild(ln); ln.click(); ln.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); break; }
      hubSaveOver(new File([text], name), `CNC/${job}`).then(() => flash(`Saved to Files › CNC › ${job}. Open CNC Cutlist to nest it.`), err => flash('Could not save: ' + err.message));
      break;
    }
    case 'send-schedule': {
      const name = `${S.job.name.replace(/[^\w &-]/g, '').trim() || 'job'}.json`;
      hubSaveOver(new File([JSON.stringify(scheduleSummary(), null, 1)], name, { type: 'application/json' }), SCHED_FOLDER)
        .then(() => flash('Sent to Scheduler. Open Scheduler and add it from the Jobs tab.'), err => flash('Could not send: ' + err.message));
      break;
    }
    case 'backup': $('#imptext').value = JSON.stringify(S); break;
    case 'import': {
      let d; try { d = JSON.parse($('#imptext').value); } catch (_) { $('#impnote').textContent = 'That is not valid JSON.'; break; }
      d = migrate(d);
      if (!d) { $('#impnote').textContent = 'This is not a Cabinet Designer backup. Use "Show full job backup" to make one.'; break; }
      mutate(() => { if (typeof shopLibSync === 'function') { shopLibSync(); shopLibOpen(d); } S = d; }); ui.sel = null; goTab('room'); requestAnimationFrame(fitView); break;
    }
    case 'reset-sample': { const fresh = seed(); mutate(() => { if (typeof shopLibSync === 'function') { shopLibSync(); shopLibOpen(fresh); } S = fresh; }); ui.sel = null; goTab('room'); requestAnimationFrame(fitView); break; }
    case 'clear-room': mutate(() => { S.walls = []; S.cabinets = []; S.ctRuns = {}; }); ui.sel = null; goTab('room'); startWalls(); break;
  }
});
// A library entry was deleted: anything that picked it goes back to following the level above.
function unsetPick(k, id, fallback) {
  allCabs().concat(S.library, S.designer ? [S.designer] : []).forEach(o => { if (o[k] === id) o[k] = ''; });
  S.rooms.forEach(r => { if (r.settings && r.settings[k] === id) delete r.settings[k]; });
  if (S.job.defaults[k] === id) S.job.defaults[k] = fallback;
}
// Next or previous wall in the elevation, wrapping around the room.
function stepElev(dir) {
  // Short stubs with nothing on them (end caps drawn as walls) don't get an elevation of their own.
  const list = S.walls.filter(w => w.id === ui.elevWall || wg(w).L >= 12 || S.cabinets.some(c => c.wall === w.id)), n = list.length; if (!n) return;
  const i = list.findIndex(w => w.id === ui.elevWall);
  ui.elevWall = list[((i < 0 ? 0 : i + dir) % n + n) % n].id;
  if (ui.sel && ui.sel.type === 'cab') { const c = cab(ui.sel.id); if (c && c.wall !== ui.elevWall) ui.sel = null; }
  renderRoom();
}
function setView(id) {
  // 0.64.469: the 3D comes back from its own window (pop3d.js), and is built again only if something changed while it was out.
  const back = id === '3d' && typeof pop3Back === 'function' && pop3Back(false, true), same = back && pop3Key() === POP3.key;
  if (id !== '3d') ui.view2d = id;
  ui.viewMode = id; if (id !== '3d') ui.full3d = false; if (same) renderRoom.keep3d = true; renderRoom();
  // 0.64.506: renderRoom just above built the 3D already; it was built a second time here on every switch to 3D. Only a
  // build made before its box had a size (fitted to the wrong shape) is made again.
  requestAnimationFrame(() => { if (id === 'plan') fitView(); else if (id === 'elev') renderElev(); else if (roomViewer) { roomViewer.resize(); if (!same && (roomViewer.builtBlind || !roomViewer.root.children.length)) buildRoom3D(); } });
}
document.addEventListener('pointerdown', e => { const m = $('#libmenu'); if (!m.hidden && !e.target.closest('#libmenu,#libbtn')) { m.hidden = true; const b = $('#libbtn'); if (b) b.setAttribute('aria-expanded', 'false'); } });
function designCabFrom(c) {
  return { sourceLib: c.libId, name: c.name, cat: c.cat, w: c.w, h: c.h, d: c.d, elev: c.elev, rows: clone(c.rows), params: { ...(c.libParams || {}), ...(c.params || {}) },
    construction: clone(c.construction || defaultConstruction(c.cat)), cabMatT: c.cabMatT, drawerMatT: c.drawerMatT, doorT: c.doorT, slide: c.slide, hinge: c.hinge, partT: c.partT || '', appliedL: panelMode(c, 'L') === 'on', appliedR: panelMode(c, 'R') === 'on', custom: clone(c.custom || []), inserts: clone(c.inserts || []), ...(c.corner ? { corner: clone(c.corner) } : {}), ...desKeep(c, true) };
}
document.addEventListener('toggle', e => { if (e.target.id === 'rowsdetails') ui.rowsOpen = e.target.open; if (e.target.id === 'qelayouts') ui.qeLayouts = e.target.open; }, true);
document.addEventListener('change', e => {
  const inp = e.target.closest('input[data-tex]'); if (!inp || !inp.files[0]) return;
  readTexture(inp.files[0]).then(url => mutate(() => { const m = mat(inp.dataset.tex); m.texture = url; }), err => flash(err.message));
});
// Door designer: any preview size, and finding a style in a long gallery.
document.addEventListener('change', e => {
  if (e.target.id !== 'doorcw' && e.target.id !== 'doorch') return;
  const v = parseLen(e.target.value); if (!(v > 0)) { flash('Type a size, like 15 or 15 1/2.'); renderDoors(); return; }
  const [, , w, h] = doorPreviewSize();
  ui.doorCW = w; ui.doorCH = h; ui[e.target.id === 'doorcw' ? 'doorCW' : 'doorCH'] = Math.min(120, Math.max(4, v)); ui.doorPrev = 'custom'; renderDoors();
});
document.addEventListener('input', e => {
  if (e.target.id === 'libfind') {
    ui.libFind = e.target.value; renderSources();
    const f = $('#libfind'); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
    return;
  }
  if (e.target.id !== 'doorfind') return;
  ui.doorFind = e.target.value; renderDoors();
  const f = $('#doorfind'); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
});
document.addEventListener('change', e => {
  if (e.target.id !== 'libset') return;
  const v = e.target.value;
  // An imported model library is only a view of the tree; the job's cabinet library stays as it is.
  const keep = x => { try { localStorage.setItem(KEY + '.libView', x || ''); } catch (_) {} };
  if (v.startsWith('mdl:')) { ui.libView = v.slice(4); keep(ui.libView); renderSources(); return; }
  const was = ui.libView; ui.libView = null; keep(''); if (v === (S.libSet || 'main')) { if (was) renderSources(); } else swapLibrary(v);
});
// 0.64.77: the job's door library, and naming a new one.
document.addEventListener('change', e => {
  if (e.target.id !== 'dlib-pick') return;
  applyDoorLib(e.target.value);
});
document.addEventListener('keydown', e => {
  if (e.target.id !== 'dlib-name') return;
  if (e.key === 'Enter') { e.preventDefault(); doorLibName(); } else if (e.key === 'Escape') { e.stopPropagation(); ui.dlibNaming = null; renderDoors(); }
}, true);
function doorLibName() {
  const f = $('#dlib-name'), name = ((f && f.value) || '').trim().replace(/\s+/g, ' ').slice(0, 40), old = jobDoorLib(), rename = ui.dlibNaming === 'rename';
  if (!name) { flash('Type a name for the library.'); return; }
  const clash = doorLibs().find(l => l.toLowerCase() === name.toLowerCase());
  if (clash && !(rename && clash === old)) { flash(`There is already a library called ${clash}.`); return; }
  ui.dlibNaming = null;
  mutate(() => {
    const libs = (S.doorLibs || []).filter(l => l !== DOOR_MAIN_LIB);
    if (rename && old && old !== DOOR_MAIN_LIB) {
      [...S.doorStyles, ...S.doorTemplates].forEach(x => { if (doorLibOf(x) === old) x.lib = name; });
      const i = libs.indexOf(old); if (i >= 0) libs[i] = name; else libs.push(name);
    } else if (!libs.includes(name)) libs.push(name);
    S.doorLibs = libs; S.job.doorLib = name;
  });
  flash(rename ? `Renamed the library to ${name}.` : `Made the ${name} door library. This job uses it now; new door styles and templates go into it.`);
}
document.addEventListener('change', e => {
  if (e.target.id !== 'lblsize') return;
  try { localStorage.setItem(KEY + '.lblsize', e.target.value); } catch (_) {}
  showLabels();
});
/* ---------- Saved 3D views: a named camera angle kept with the room ---------- */
function renderViews3d() {
  const el = $('#views3d'); if (!el) return;
  const vs = curRoom().views || [];
  if (!vs.some(v => v.id === ui.view3d)) ui.view3d = '';
  el.innerHTML = ui.viewNaming
    ? `<input type="text" id="view3d-name" value="${esc('View ' + (vs.length + 1))}" aria-label="Name for this view" maxlength="40"><button class="btn sm primary" data-act="view3d-ok">Save</button><button class="btn sm" data-act="view3d-cancel">Cancel</button>`
    : `<select id="view3d-pick" aria-label="Saved views"><option value="">${vs.length ? 'Views…' : 'No saved views'}</option>${vs.map(v => `<option value="${v.id}"${v.id === ui.view3d ? ' selected' : ''}>${esc(v.name)}</option>`).join('')}<option value="best:make">${vs.some(v => v.best) ? 'Make best shots again' : 'Make best shots (best angle + close ups)'}</option></select>
      <button class="btn sm" data-act="view3d-save" title="Save this camera angle with the room">${icon('eye')}Save view</button>${ui.view3d ? `<button class="btn sm" data-act="view3d-del" title="Delete this saved view">${icon('trash')}</button>` : ''}`;
}
function saveView3d() {
  const v = roomViewer; if (!v || !v.ok) return;
  const r = curRoom(), name = ($('#view3d-name').value || '').trim().slice(0, 40) || 'View ' + ((r.views || []).length + 1);
  const old = (r.views || []).find(x => x.name.toLowerCase() === name.toLowerCase()), cam = v.getView();
  ui.viewNaming = false;
  // Saving under a name you already have moves that view to the new angle.
  mutate(() => {
    r.views = r.views || [];
    if (old) Object.assign(old, cam); else { const id = uid('v'); r.views.push({ id, name, ...cam }); ui.view3d = id; }
  });
  if (old) ui.view3d = old.id;
  renderViews3d(); flash(old ? `View "${name}" updated` : `Saved view "${name}"`);
}
document.addEventListener('change', e => {
  if (e.target.id !== 'view3d-pick') return;
  // 0.64.535: the room's best shots (bestshots.js), saved as views.
  if (e.target.value === 'best:make') { e.target.value = ui.view3d || ''; if (typeof bestShotsSave === 'function') bestShotsSave(); return; }
  ui.view3d = e.target.value; const vw = (curRoom().views || []).find(x => x.id === ui.view3d);
  if (vw && roomViewer) roomViewer.setView(vw);
  renderViews3d();
});
document.addEventListener('keydown', e => {
  if (e.target.id !== 'view3d-name') return;
  if (e.key === 'Enter') { e.preventDefault(); saveView3d(); } else if (e.key === 'Escape') { e.stopPropagation(); ui.viewNaming = false; renderViews3d(); }
}, true);
// Click a library cabinet, then click a wall: one placement (Shift keeps placing). null stops.
function placeMode(id) {
  ui.placing = id; ui.drawWalls = false; ui.drawing = null; ui.typed = ''; ui.ghost = null; ui.fixtGhost = null; ui.shapeGhost = null; ui.ghostBlocked = false;
  // 0.64.280: the 3D view places products too (click the wall face, place3d.js); the plan, elevation and 3D all stay put.
  if (!id && roomViewer && roomViewer.p3g) p3GhostOff(roomViewer);
  if (ui.tab !== 'room') { ui.tab = 'room'; render(); requestAnimationFrame(roomAgain); } else renderRoom();
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && ui.quick) { e.stopImmediatePropagation(); if (ui.ed3Big) ed3Act('ed-big3d'); else closeQuick(); } }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#labelsheet').hidden) closeLabels(); });
document.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
  if (jobs.shown) return;
  if ((e.ctrlKey || e.metaKey) && !typing) {
    if (e.key.toLowerCase() === 'z') { e.preventDefault(); undoRedo(e.shiftKey ? 1 : -1); return; }
    if (e.key.toLowerCase() === 'y') { e.preventDefault(); undoRedo(1); return; }
  }
  // 0.64.89 (Ayden 2026-11-30): a top picked on the Countertops page or in the Room's Tops panel (ui.topRun) deletes with
  // Delete or Backspace, same as one picked in plan, elevation or 3D (ui.sel type top).
  if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && !ui.quick && (e.key === 'Delete' || e.key === 'Backspace') && ui.topRun
    && (ui.tab === 'countertops' || (ui.tab === 'room' && ((ui.sel && ui.sel.type === 'top') || (!ui.sel && typeof ctjTopsMode === 'function' && ctjTopsMode())) && !ui.drawWalls))
    && typeof topDelete === 'function' && $('#ctxmenu').hidden) {
    e.preventDefault(); topDelete(ui.sel && ui.sel.type === 'top' ? ui.sel.id : ui.topRun); return;
  }
  if (typing || ui.tab !== 'room' || e.ctrlKey || e.metaKey || e.altKey || ui.quick) return;
  if (e.key === 'Enter' && ui.sel && ui.sel.type === 'cab' && !ui.drawWalls) { e.preventDefault(); openEditor(ui.sel.id); return; }
  if (ui.drawWalls && ui.drawing) {
    if (/^[0-9./\- ]$/.test(e.key) || (e.key === 'm' && ui.typed)) { e.preventDefault(); ui.typed += e.key; renderPlan(); return; }
    if (e.key === 'Backspace') { e.preventDefault(); ui.typed = ui.typed.slice(0, -1); renderPlan(); return; }
    if (e.key === 'Enter') { e.preventDefault(); if (ui.typed) commitWallSegment(); else stopWalls(); return; }
    if (e.key === 'Escape') { if (ui.typed) { ui.typed = ''; renderPlan(); } else stopWalls(); return; }
  }
  if (e.key === 'Escape' && !$('#ctxmenu').hidden) { hideCtx(); return; }
  if (e.key === 'Escape' && ui.topEdit) { ui.topEdit = null; renderPlan(); return; }
  if (e.key === 'Escape' && ui.drawMold) { moldDrawBack(); return; }
  if (e.key === 'Escape' && ui.placeLight) { stopLightPlace(); return; }
  if (e.key === 'Escape') { if (ui.drawWalls) stopWalls(); else if (ui.placing) placeMode(null); else if (ui.full3d && ui.viewMode === '3d' && !ui.sel) toggleFull3d(false); else { ui.measure = null; select(null); } return; }
  if (e.key === 'w' || e.key === 'W') { if (ui.drawWalls) stopWalls(); else startWalls(); }
  else if (e.key === 'f' || e.key === 'F') toggleFull3d();
  else if ((e.key === 'o' || e.key === 'O') && ui.sel && ui.sel.type === 'cab') { const c = cab(ui.sel.id); if (c && openable(c)) setOpen([c.id]); }
  else if ((e.key === 'o' || e.key === 'O') && ui.sel && ui.sel.type === 'fixt') { const f = fixtById(ui.sel.id); if (f && typeof fixtToggle === 'function') fixtToggle(f); }
  else if (/^Arrow/.test(e.key) && typeof islNudgeKey === 'function' && islNudgeKey(e)) { /* 0.64.721: moved the picked island */ }
  else if (/^Arrow/.test(e.key) && typeof nudgeKey === 'function' && nudgeKey(e)) { /* 0.64.429: moved the picked cabinet or group */ }
  else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && ui.viewMode === 'elev') { e.preventDefault(); stepElev(e.key === 'ArrowLeft' ? -1 : 1); }
  else if (e.key === '1' || e.key === '2' || e.key === '3') setView(['plan', 'elev', '3d'][+e.key - 1]);
  else if ((e.key === 'Delete' || e.key === 'Backspace') && ui.sel) { e.preventDefault(); deleteSelected(); }
});
// Delete key and the touch bar's Delete: the picked cabinets, shape or wall (a wall takes what is on it).
function deleteSelected() {
  const many = typeof multiIds === 'function' ? multiIds() : [];
  if (many.length > 1) { mutate(() => { S.cabinets = S.cabinets.filter(c => !many.includes(c.id)); }); ui.multi = []; ui.sel = null; render(); flash(`Deleted ${many.length} cabinets`); return; }
  const mw = typeof multiWIds === 'function' ? multiWIds() : [];
  if (mw.length > 1) { deleteWalls(mw); return; }
  const s = ui.sel; if (!s) return; ui.sel = null;
  if (s.type === 'cab') mutate(() => { S.cabinets = S.cabinets.filter(c => c.id !== s.id); });
  else if (s.type === 'shape') mutate(() => { S.shapes = S.shapes.filter(x => x.id !== s.id); });
  else if (s.type === 'fixt') mutate(() => { S.fixtures = (S.fixtures || []).filter(x => x.id !== s.id); });
  else if (s.type === 'top') { ui.sel = s; topDelete(s.id); return; }
  else if (s.type === 'wall') { deleteWalls([s.id]); return; }
  render();
}
// Ends whatever drawing or placing is going on (walls, a cabinet being placed, molding or tops, lights, a top's shape).
// A drawing tool that takes the plan's clicks and right-clicks (walls, a cabinet being placed, molding or tops, lights).
function drawToolOn() { return !!(ui.drawWalls || ui.placing || ui.drawMold || ui.placeLight); }
// 0.64.553 (Ayden 2026-12-18: "while im trying to draw a beam it keeps selecting the molding im trying to run into"): every
// tool that takes the plan's clicks for itself (the ones above, plus drawing beams, soffits, floor areas and Measure). Pickers
// that listen on the whole page (molding run grips, moldgrips.js) stand back while one is on; before, only the tools above
// were known there, so a beam end clicked on a molding run picked the run instead.
const planToolOn = () => drawToolOn() || !!(ui.beamDraw || ui.sofDraw || ui.flrDraw || ui.stDraw || ui.stBox || ui.mdim);
const drawingNow = () => drawToolOn() || !!ui.topEdit;
function stopDrawing() {
  if (ui.drawWalls) stopWalls();
  if (ui.placing) placeMode(null);
  if (ui.drawMold) stopMoldDraw();
  if (ui.placeLight) stopLightPlace();
  if (ui.topEdit) { ui.topEdit = null; hideCtx(); render(); }
}
// Tapping or clicking anywhere outside the drawing (menus, panels, the library) ends drawing, as Esc does.
document.addEventListener('pointerdown', e => {
  if (!drawingNow() || ui.tab !== 'room' || !e.isPrimary || e.button > 0) return;
  const t = e.target; if (!t.closest) return;
  if (t.closest('#plan,#elev,#room3d,#hint,#drawctl,.viewctl,.zoomctl,#ctxmenu,.menu,.qe,dialog,#flash,.toast')) return;
  // Picking a cabinet in the library while placing switches to it; dragging one in works as before.
  if (ui.placing && t.closest('.rail')) return;
  stopDrawing();
}, true);
window.addEventListener('resize', () => { if (ui.tab === 'room') { if (ui.viewMode === 'plan') renderPlan(); if (ui.viewMode === 'elev') renderElev(); } });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (ui.tab === 'room' && roomViewer) buildRoom3D(); });

/* ---------- Boot ---------- */
(async function boot() {
  S = await loadState();
  if (typeof keepJobOffCeiling === 'function') keepJobOffCeiling();
  if (typeof helpOnOpen === 'function') helpOnOpen();
  if (typeof missEnsureBase === 'function') try { missEnsureBase(); } catch (_) {}
  await loadPrices();
  try { const t = localStorage.getItem(KEY + '.tab'); if (t && TABS.some(x => x[0] === t)) ui.tab = t; } catch (_) {}
  try { const d = JSON.parse(localStorage.getItem(KEY + '.dims')); if (d) ui.dims = { ...ui.dims, ...d }; } catch (_) {}
  try { const t = JSON.parse(localStorage.getItem(KEY + '.ptab')); if (t) ui.ptab = { ...ui.ptab, ...t }; } catch (_) {}
  try { const t = JSON.parse(localStorage.getItem(KEY + '.paramFold')); if (t && typeof t === 'object') ui.paramFold = t; } catch (_) {}
  try { const t = JSON.parse(localStorage.getItem(KEY + '.doorFold')); if (t && typeof t === 'object') ui.doorFold = t; } catch (_) {}
  try { ui.dockOpen = localStorage.getItem(KEY + '.dock') === '1'; } catch (_) {}
  // The Products tree opens with every group closed; folders inside keep how they were left.
  ui.libFold = Object.fromEntries([...LIB_GROUPS, FIXT_GROUP].map(([g]) => [g, true]).concat(FIXT_FOLDERS.map(f => ['fixt/' + f, true])));
  try { const rs = localStorage.getItem(KEY + '.rail'); ui.railShut = rs === null ? matchMedia('(pointer: coarse) and (max-width: 960px)').matches : rs === '1'; ui.libFold = JSON.parse(localStorage.getItem(KEY + '.fold') || '{}'); [...LIB_GROUPS, FIXT_GROUP, ['decor']].forEach(([g]) => ui.libFold[g] = true); FIXT_FOLDERS.forEach(f => { if (!(('fixt/' + f) in ui.libFold)) ui.libFold['fixt/' + f] = true; }); ui.propsShut = localStorage.getItem(KEY + '.side') !== '0'; const ly = JSON.parse(localStorage.getItem(KEY + '.layers') || 'null'); if (ly) { ui.layers = ly.layers || {}; ui.wallOp = ly.wallOp ?? 1; ui.cutaway = ly.hideWalls ?? true; } } catch (_) {}
  try { ui.render3d = localStorage.getItem(KEY + '.render') === '1'; ui.hidden3d = localStorage.getItem(KEY + '.hidden') === '1'; ui.house3d = localStorage.getItem(KEY + '.house3d') === '1'; } catch (_) {}
  initPlan(); initElev();
  $('#quickedit').addEventListener('pointerdown', e => { if (e.target.id === 'quickedit') closeQuick(); });
  $('#roomsel').addEventListener('change', e => {
    const v = e.target.value;
    if (v === '__add') { addRoom(); ui.sel = null; if (roomViewer) roomViewer.fitted = false; goTab('room'); startWalls(); flash('New room. Click in the plan to start drawing walls.'); }
    else roomMenuPick(v);
  });
  new ResizeObserver(() => { if (ui.tab === 'room' && ui.viewMode === 'plan' && viewSizeNew('plan')) renderPlan(); }).observe($('#plan'));
  new ResizeObserver(() => { if (ui.tab === 'room' && ui.viewMode === 'elev' && viewSizeNew('elev')) renderElev(); }).observe($('#elev'));
  render();
  requestAnimationFrame(() => { if (ui.tab === 'room') fitView(); });
})();
document.addEventListener('change', e => {
  if (e.target.id !== 'itemsel' || !e.target.value) return;
  if (e.target.value.startsWith('top:')) { if (typeof topSelect === 'function') topSelect(e.target.value.slice(4)); ui.measure = null; renderRoom(); return; }
  const v = e.target.value, sh = v.startsWith('shape:') ? shapeById(v.slice(6)) : null, fx = v.startsWith('fixt:') ? fixtById(v.slice(5)) : null, c = sh || fx ? null : cab(v);
  if (fx) { select({ type: 'fixt', id: fx.id }); ui.elevWall = fx.wall; } else if (sh) { select({ type: 'shape', id: sh.id }); ui.elevWall = sh.wall; } else if (c) { select({ type: 'cab', id: c.id }); ui.elevWall = c.wall; }
  ui.measure = null; renderRoom();
});
document.addEventListener('change', e => { if (e.target.id === 'edgridstyle') ui.edGridStyle = e.target.value; });
document.addEventListener('pointerdown', e => { const d = $('#layers3d'); if (d && d.open && !e.target.closest('#layers3d')) d.open = false; });

// Hardware fold sections remember whether they are open across re-renders.
document.addEventListener('toggle', e => { const d = e.target; if (!d.classList || !d.classList.contains('hwx-fold')) return; ui.hwOpen = ui.hwOpen || {}; ui.hwOpen[d.querySelector('summary').textContent.trim()] = d.open; }, true);
