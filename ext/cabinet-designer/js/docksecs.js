/* ---------- Bottom panel parts, 0.64.661 ---------- */
// Ayden 2026-12-22: "our lower tabs are horrible they all have sliders that go down instead of fitting it", "look at the
// design theirs [Mozaik's] is so clean and simple ours gets a little messy", "did you see the tabs with sinks and windows,
// that would really clean up our library".
// One system for every tab of the panel under the drawing: a tab is split into parts (dockSecs), a slim row of part names
// sits at the top like Mozaik's Room sub-tabs, and only the open part is shown, laid out sideways in columns so it fits the
// panel's height instead of scrolling down. Help paragraphs become an (i) you can point at. Nothing a part does changed:
// each part is the same box it was, just shown on its own.
// The Room tab also takes the windows, doors, sinks, appliances, bath and laundry pieces that used to fill the Products
// library (Appliances and Fixtures): each has its own part with a picture of the picked one, its list, and an Add button,
// like Mozaik's Windows / Sinks / DishW / Fridge / Range / Hood / Door / Bath tabs. The Appliances tab is folded in here.
'use strict';
// Room tab item parts: [key, name, icon, test(preset)]. A preset is a FIXT_LIB entry or an imported Mozaik model.
const RFX_CAT = cats => d => cats.includes(applCatOf(d));
const ROOM_FX = [
  ['windows', 'Windows', 'window', d => d.kind === 'window'],
  ['doors', 'Doors', 'door', d => d.kind === 'door' || d.kind === 'opening'],
  ['sinks', 'Sinks', 'sink', RFX_CAT(['Kitchen sinks'])],
  ['dw', 'Dishwashers', 'dw', RFX_CAT(['Dishwashers'])],
  ['fridge', 'Fridges', 'fridge', RFX_CAT(['Refrigerators', 'Under-counter fridges'])],
  ['range', 'Ranges', 'range', RFX_CAT(['Ranges', 'Cooktops', 'Wall ovens', 'Microwaves'])],
  ['hood', 'Hoods', 'hood', RFX_CAT(['Range hoods'])],
  ['bath', 'Bath', 'tub', RFX_CAT(['Bathroom sinks', 'Tubs and toilets', 'Shower and tub trim', 'Mirrors'])],
  ['laundry', 'Laundry', 'washer', RFX_CAT(['Laundry', 'Utility sinks'])],
  ['curtains', 'Curtains', 'curtain', d => d.kind === 'curtain' || d.kind === 'rail'],
  ['stairs', 'Stairs', 'stair', d => d.kind === 'stair'],
];
// Wall lights are added from the Lights tab the same way.
const LIGHT_FX = ['walllights', 'Wall lights', 'walllight', RFX_CAT(['Wall lights'])];
const rfxDef = k => ROOM_FX.concat([LIGHT_FX]).find(x => x[0] === k);
const rfxAll = () => [...FIXT_LIB, ...(typeof MODEL_LIB !== 'undefined' ? MODEL_LIB : [])];
const rfxItems = k => { const t = rfxDef(k); return t ? rfxAll().filter(d => { try { return t[3](d); } catch (_) { return false; } }) : []; };
// The list's sub-heads: the preset's own folder (Ranges / Cooktops / Wall ovens / Microwaves ...).
const rfxGroup = d => d.folder || applCatOf(d) || '';
// Which part of the Room tab a placed item or a preset belongs to.
const rfxOf = d => { const p = d && d.lib !== undefined && !d.folder ? fixtPreset(d.lib) || d : d; const t = p && ROOM_FX.concat([LIGHT_FX]).find(x => { try { return x[3](p); } catch (_) { return false; } }); return t ? t[0] : null; };

// The picked preset of a part: kept per part, else the picked item's own preset, else the first.
function rfxPick(k, items) {
  const s = ui.sel, f = s && s.type === 'fixt' && fixtById(s.id);
  const own = f && rfxOf(f) === k && items.find(d => d.id === f.lib);
  ui.rfxPick = ui.rfxPick || {};
  return items.find(d => d.id === ui.rfxPick[k]) || own || items[0] || null;
}
function rfxPic(d) {
  const id = 'fixt:' + d.id, late = url => { const img = document.querySelector('.rfx-pic img[data-peek="' + id + '"]'); if (img) img.src = url; };
  const url = typeof fixtPeek3D === 'function' ? fixtPeek3D(d, late) : null;
  return url ? `<img src="${url}" data-peek="${esc(id)}" alt="">` : `<svg viewBox="0 0 20 20" aria-hidden="true">${FIXT_ICON[d.kind === 'sink' && d.bowls > 1 ? 'sink2' : d.kind] || FIXT_ICON.model}</svg>`;
}
// What Add says: the picked one's own kind ("Add cooktop", "Add wall oven", "Add sink").
const RFX_NOUN = { 'Kitchen sinks': 'sink', 'Bathroom sinks': 'sink', 'Utility sinks': 'sink', 'Tubs and toilets': 'it', 'Shower and tub trim': 'trim', 'Laundry': 'it', 'Curtains and blinds': 'it', 'Foot and bar rails': 'rail', 'Doorways and openings': 'doorway', 'Range hoods': 'hood', 'Stairs': 'stairs', 'Refrigerators': 'fridge', 'Under-counter fridges': 'fridge' };
const rfxNoun = (d, l) => { const g = rfxGroup(d) || l; return RFX_NOUN[g] || g.toLowerCase().replace(/ies$/, 'y').replace(/s$/, ''); };
// One item part: the picture of the picked one with Add (and Swap when an item of this kind is picked), then the list.
function rfxSec(k) {
  const t = rfxDef(k), items = rfxItems(k), d = rfxPick(k, items), w = applWall();
  if (!d) return `<div class="rfx"><span class="dsec-empty">None yet.</span></div>`;
  const s = ui.sel, f = s && s.type === 'fixt' && fixtById(s.id), mine = f && rfxOf(f) === k && f.lib !== d.id && !isStair(f) ? f : null;
  const noun = rfxNoun(d, t[1]);
  const walls = S.walls.map(x => `<option value="${x.id}"${w && w.id === x.id ? ' selected' : ''}>${esc(wallName(x))}</option>`).join('');
  const groups = [...new Set(items.map(rfxGroup))];
  const list = groups.map(g => (groups.length > 1 ? `<div class="rfx-g">${esc(g)}</div>` : '') + items.filter(x => rfxGroup(x) === g).map(x =>
    `<button class="rfx-it${x.id === d.id ? ' on' : ''}" data-act="rfx-pick" data-id="${esc(k + '|' + x.id)}" data-drag="fixt:${esc(x.id)}" aria-pressed="${x.id === d.id}" title="${esc(x.name)}: ${fmtLen(x.w)} × ${fmtLen(x.h)}${x.d ? ' × ' + fmtLen(x.d) : ''}. Double-click to add it, or drag it onto the drawing.">${esc(x.name)}</button>`).join('')).join('');
  return `<div class="rfx">
    <div class="rfx-pic" data-drag="fixt:${esc(d.id)}" title="Drag it onto the plan, elevation or 3D">${rfxPic(d)}</div>
    <div class="rfx-side"><b>${esc(d.name)}</b><span class="rfx-sz">${fmtLen(d.w, 1)} × ${fmtLen(d.h, 1)}${d.d ? ' × ' + fmtLen(d.d, 1) : ''}</span>
      <button class="btn primary" data-act="fixt-add" data-id="${esc(d.id)}"${w ? '' : ' disabled'}>${icon('plus')}Add ${esc(noun)}</button>
      <label class="rfx-wall"><span>on</span><select data-act-change="appl-wall" aria-label="Wall it goes on"${walls ? '' : ' disabled'}>${walls || '<option>No walls yet</option>'}</select></label>
      ${mine ? `<button class="btn sm" data-act="fixt-swap" data-id="${esc(mine.id + '|' + d.id)}" title="Put this one in place of the picked ${esc(fixtName(mine))} (it stays where it is)">${icon('regen')}Swap picked</button>` : ''}
      ${k === 'hood' ? rfxWoodHood() : ''}</div>
    <div class="rfx-list">${list}</div>${k === 'stairs' && typeof stairBox === 'function' ? `<div class="rfx-more">${stairBox()}</div>` : ''}</div>`;
}
// Hoods: a wood hood is a cabinet built over the range (Hood maker), offered here when the wall has a range or cooktop.
function rfxWoodHood() {
  if (typeof hoodAddOver !== 'function') return '';
  const w = applWall(), rg = fixtList().find(g => isCookSurface(g) && (!w || g.wall === w.id)) || fixtList().find(isCookSurface);
  return rg ? `<button class="btn sm" data-act="hood-add" data-id="${rg.id}" title="A wood hood cabinet over the ${esc(fixtName(rg).toLowerCase())}">${icon('plus')}Wood hood</button>` : '';
}

// Splits a box of html into parts by its top-level pieces: label(el) names a piece that starts a part (null joins the
// piece to the part before it).
function dsecSplit(html, label, sel) {
  const t = document.createElement('template'); t.innerHTML = html;
  const root = sel ? t.content.querySelector(sel) || t.content : t.content, out = [];
  [...root.children].forEach(el => {
    const l = label(el);
    if (l || !out.length) out.push([String(l || 'More').trim(), el.outerHTML]); else out[out.length - 1][1] += el.outerHTML;
  });
  return out.map(([l, h], i) => [String(i), l, h]);
}
const dsecHead = el => { const h = el.querySelector(':scope > .sechead span, :scope > .lt-head b, :scope > .cardhead b, :scope > .cardhead h3, :scope > .mg-head b, :scope > b'); return h ? h.textContent : null; };

// A tab's parts: [[key, name, html]], plus what sits at the left (lead) and right (tail) of the parts row.
function dockSecs(k) {
  const F = n => typeof window[n] === 'function';
  // Room: the room itself (walls, ceiling, floor), then the pieces that go in it, then what is shown.
  // Show: what the drawings show (just cabinets on the plan, furniture, ghost options); Designer: the designer view's looks, boards and notes.
  if (k === 'room') return { secs: [['walls', 'Walls & site', roomWallsBox], ['ceiling', 'Ceiling & floor', () => (F('ceilingBox') ? ceilingBox(curRoom()) : '') + (F('floorBox') ? floorBox() : '')],
    ...ROOM_FX.map(([kk, l]) => [kk, l, () => rfxSec(kk)]), ['show', 'Show', () => (F('planLeanBox') ? planLeanBox() : '') + (F('furnBox') ? furnBox() : '') + (F('gplRoomBox') ? gplRoomBox() : '')], ...(F('dkBox') ? [['designer', 'Designer', dkBox]] : [])] };
  if (k === 'tops') return { lead: roomCycleRow('dock-rooms') + (F('topOpRow') ? topOpRow() : ''), secs: [['auto', 'Automatic', autoTopsCard(countertopRuns(), opts(S.countertops))], ['hand', 'By hand', genTopsCard(opts(S.countertops))]], tail: `<button class="btn sm" data-act="tab" data-id="countertops">Countertop styles</button>` };
  if (k === 'molding') return { secs: [...(F('moldRunsCard') ? [['runs', 'Runs', moldRunsCard()]] : []), ['auto', 'Auto build', () => { const R = moldingRuns(), b = F('autoBaseBox') ? autoBaseBox(R) : ''; return `<div class="card cardbody">${autoMoldBox(R).replace(b, '')}</div>`; }], ...(F('autoBaseBox') ? [['base', 'Base molding', () => `<div class="card cardbody">${autoBaseBox(moldingRuns())}</div>`]] : []), ...(F('moldLookCard') ? [['look', 'Look', moldLookCard()]] : []), ['hand', 'By hand', genMoldsCard()], ...(F('soffitBox') ? [['soffits', 'Soffits', soffitBox()]] : []), ...(F('beamBox') ? [['beams', 'Ceiling beams', beamBox()]] : [])], tail: `<button class="btn sm" data-act="tab" data-id="moldings">Molding library and totals</button>` };
  if (k === 'lights') return { secs: [...dsecSplit(lightsCard(), dsecHead, '.lt-dock').map(([kk, l, h]) => [kk, l, `<div class="lt-dock">${h}</div>`]), ['walllights', 'Wall lights', () => rfxSec('walllights')]] };
  if (k === 'helper') {
    const t = document.createElement('template'); t.innerHTML = helperDock();
    const hl = t.content.querySelector('.hlp'); if (!hl) return null;
    const jc = hl.querySelector(':scope > .hlp-jobchk'), rules = hl.querySelector(':scope > details.hlp-rules');
    if (jc) jc.remove(); if (rules) rules.remove();
    const rs = rules ? [...rules.children].filter(x => x.tagName !== 'SUMMARY').map(x => x.outerHTML).join('') : '';
    return { secs: [['list', 'In this room', `<div class="hlp">${hl.innerHTML}</div>`], ...(jc ? [['job', 'Job check', `<div class="hlp">${jc.outerHTML}</div>`]] : []), ...(rs ? [['rules', 'What it watches for', `<div class="hlp hlp-rules">${rs}</div>`]] : [])] };
  }
  if (k === 'layout') return { secs: [['layout', 'Layout', () => dockBody('layout')]] };
  return null;
}
// The open part of tab k (kept per tab; a part that went away falls back to the first).
function dockSecOf(k, secs) { ui.dockSec = ui.dockSec || {}; const s = ui.dockSec[k]; return secs.some(x => x[0] === s) ? s : secs[0][0]; }
function dockSecsHTML(k) {
  const D = dockSecs(k); if (!D || !D.secs.length) return null;
  
  const cur = dockSecOf(k, D.secs), sec = D.secs.find(x => x[0] === cur), html = typeof sec[2] === 'function' ? sec[2]() : sec[2];
  if (D.secs.length === 1 && !D.lead && !D.tail) return `<div class="dsec dsec-${esc(k)}-${esc(cur)}">${html}</div>`;
  return `<div class="dsecbar">${D.lead ? `<div class="dsec-lead">${D.lead}</div>` : ''}<div class="dsec-tabs" role="tablist">${D.secs.map(([kk, l]) => `<button role="tab" data-act="dock-sec" data-id="${esc(k + '|' + kk)}" aria-selected="${kk === cur}">${esc(l)}</button>`).join('')}</div>${D.tail ? `<div class="dsec-tail">${D.tail}</div>` : ''}</div>
    <div class="dsec dsec-${esc(k)}-${esc(cur)}">${html}</div>`;
}
// Help paragraphs in the panel become a small (i): point at it to read it. Notes that say what is there (class show,
// warnings, counts) stay.
function dockNotesToTips(root) {
  // A part's first heading that only repeats the part's name goes.
  const on = root.querySelector('.dsec-tabs [aria-selected="true"]'), h = root.querySelector('.dsec .sechead span, .dsec .lt-head b');
  if (on && h && h.textContent.trim().toLowerCase() === on.textContent.trim().toLowerCase()) (h.closest('.sechead') || h).remove();
  root.querySelectorAll('.dsec .note:not(.show):not(.hlp-ok), .dsec .note.show').forEach(n => {
    const txt = n.textContent.replace(/\s+/g, ' ').trim();
    if (!txt) { n.remove(); return; }
    if (txt.length < 70 || n.querySelector('button, input, select, a')) return;
    const i = document.createElement('span'); i.className = 'dtip'; i.title = txt; i.setAttribute('aria-label', txt); i.textContent = 'i';
    // Beside what it explains: inside the row of buttons, field or heading just above it.
    const p = n.previousElementSibling;
    const into = !p ? null : p.matches('.row-actions, .sechead, .cardhead, .lt-head, .hlp-head, label.checkrow') ? p : p.matches('label.f') ? p.querySelector(':scope > span') : null;
    if (into) { into.appendChild(i); n.remove(); } else n.replaceWith(i);
  });
}
function dockSecAct(a, id) {
  if (a === 'dock-sec') { const [k, s] = id.split('|'); ui.dockSec = ui.dockSec || {}; ui.dockSec[k] = s; renderDock(); return true; }
  if (a === 'rfx-pick') { const [k, pid] = id.split('|'); ui.rfxPick = ui.rfxPick || {}; ui.rfxPick[k] = pid; renderDock(); return true; }
  return false;
}
// Double-click a name in an item list: add it.
document.addEventListener('dblclick', e => {
  const b = e.target.closest && e.target.closest('.rfx-it'); if (!b) return;
  const pid = b.dataset.id.split('|')[1], w = applWall(); if (!w) { flash('Draw a wall first.'); return; }
  fixtAddOnWall(pid, w.id, ui.wallPickAt && ui.wallPickAt.wid === w.id ? ui.wallPickAt.a : NaN);
});
// Open the Room tab on the part an item belongs to (the old Appliances tab and the tree's old Appliances and Fixtures
// group point here).
function dockShowItems(k) { ui.dockSec = ui.dockSec || {}; if (k === 'walllights') { ui.dockSec.lights = k; ui.dock = 'lights'; } else { ui.dockSec.room = k; ui.dock = 'room'; } ui.dockOpen = true; renderDock(); }
// After it is laid out: a box of buttons kept together that is taller than the part spreads into the columns too.
function dockSecFit() {
  // The part names stay on one row: tighter, then smaller, when the panel is narrow.
  const tb = document.querySelector('#dock .dsec-tabs');
  if (tb) { tb.classList.remove('tight', 'tighter', 'tightest'); const one = () => tb.scrollHeight < 34; if (!one()) tb.classList.add('tight'); if (!one()) tb.classList.add('tighter'); if (!one()) tb.classList.add('tightest'); }
  const d = document.querySelector('#dock .dsec'); if (!d) return;
  const H = d.clientHeight;
  d.querySelectorAll('.psec.box').forEach(b => { if (getComputedStyle(b).display === 'block' && b.scrollHeight > H + 1) b.classList.add('dflat'); });
  // Still wider than the panel (a narrow window, the side panel open): narrower fields, then smaller type, until it fits.
  d.classList.remove('dfit1', 'dfit2', 'dfit3');
  for (const c of ['dfit1', 'dfit2', 'dfit3']) { if (d.scrollWidth <= d.clientWidth + 1) break; d.classList.add(c); }
}
