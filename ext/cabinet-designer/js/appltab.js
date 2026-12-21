/* ---------- Appliances tab (bottom panel), 0.64.459 ---------- */
// Ayden 2026-12-16: "i kind of want an appliance tab here, so that way i can just quickly add appliances to a wall and then
// when i select the appliance i can swap it to other appliances in that category".
// Nothing new is built here: the tiles are the same presets as the Products tree (FIXT_LIB, plus imported Mozaik
// appliance models), clicking one adds it with fixtAddOnWall (the wall panel's add), dragging one places it like a tree
// item, and Swap uses fixtSwap. Categories come from applCatOf (fixtures.js).
'use strict';
// The wall new appliances go on: a picked wall, else the one picked here, else the picked item's wall, else the wall the
// elevation shows, else the first wall.
function applWall() {
  const s = ui.sel, own = s && s.type === 'wall' ? s.id : null;
  const item = s && s.type === 'fixt' ? (fixtById(s.id) || {}).wall : s && s.type === 'cab' ? (cab(s.id) || {}).wall : null;
  const mine = ui.applWall && ui.applWallFor === applSelKey() ? ui.applWall : null;
  return [own, mine, item, ui.applWall, ui.elevWall].map(id => id && wall(id)).find(Boolean) || S.walls[0] || null;
}
const applSelKey = () => ui.sel ? ui.sel.type + ':' + ui.sel.id : '';
const applTile = (d, act, id, on) => {
  const ic = FIXT_ICON[d.kind === 'sink' && d.bowls > 1 ? 'sink2' : d.kind === 'mwdrawer' || /microwave/i.test(d.folder || '') ? 'mw' : d.kind] || FIXT_ICON.model;
  return `<button class="appl-tile${on ? ' on' : ''}" data-act="${act}" data-id="${esc(id)}"${act === 'fixt-add' ? ` data-drag="fixt:${esc(d.id)}"` : ''} aria-pressed="${!!on}" title="${esc(d.name)}${act === 'fixt-add' ? ' (click to add, or drag it onto the drawing)' : ''}"><svg class="fx-ico" viewBox="0 0 20 20" aria-hidden="true">${ic}</svg><span><b>${esc(d.name)}</b><small>${fmtLen(d.w)} × ${fmtLen(d.h)}${d.d ? ' × ' + fmtLen(d.d) : ''}</small></span></button>`;
};
// The picked appliance's category, with Swap tiles (the item bar has the same swap as a drop-down).
function applSwapCard(f) {
  const cat = applCatOf(f); if (!cat) return '';
  const items = applItems(cat), lab = (APPL_CATS.find(([k]) => k === cat) || [])[1] || cat;
  return `<div class="card appl-swap"><div class="appl-head"><b>Swap ${esc(fixtName(f))}</b><span class="note">for another of the ${esc(lab.toLowerCase())}. It stays where it is${fixtSink(f) ? ' on its cabinet' : ''}.</span></div>
    <div class="appl-chips">${items.map(d => `<button class="appl-chip${f.lib === d.id ? ' on' : ''}" data-act="fixt-swap" data-id="${esc(f.id + '|' + d.id)}" aria-pressed="${f.lib === d.id}" title="${esc(d.name)}: ${fmtLen(d.w)} × ${fmtLen(d.h)}${d.d ? ' × ' + fmtLen(d.d) : ''}">${esc(d.name)} <small>${fmtLen(d.w, 1)}</small></button>`).join('')}</div></div>`;
}
function applDock() {
  const s = ui.sel, f = s && s.type === 'fixt' && fixtById(s.id), w = applWall();
  if (!ui.applCat || !APPL_CATS.some(([k]) => k === ui.applCat)) ui.applCat = (f && applCatOf(f)) || APPL_CATS[0][0];
  const cat = ui.applCat, at = w && ui.wallPickAt && ui.wallPickAt.wid === w.id ? ui.wallPickAt.a : NaN;
  const walls = S.walls.map(x => ({ v: x.id, l: `${wallName(x)} (${fmtLen(wg(x).L, 1)})` }));
  return `${f ? applSwapCard(f) : ''}
    <div class="appl-bar"><label class="appl-wall"><span>Add to</span><select data-act-change="appl-wall" aria-label="Wall the appliance goes on"${walls.length ? '' : ' disabled'}>${walls.length ? walls.map(o => `<option value="${o.v}"${w && w.id === o.v ? ' selected' : ''}>${esc(o.l)}</option>`).join('') : '<option>No walls yet</option>'}</select></label>
      <div class="appl-cats" role="tablist">${APPL_CATS.map(([k, l, ic]) => `<button role="tab" data-act="appl-cat" data-id="${esc(k)}" aria-selected="${k === cat}"><svg class="fx-ico" viewBox="0 0 20 20" aria-hidden="true">${FIXT_ICON[ic] || ''}</svg>${esc(l)}</button>`).join('')}</div></div>
    <div class="appl-tiles">${applItems(cat).map(d => applTile(d, 'fixt-add', d.id)).join('') || '<span class="note">None in this category yet.</span>'}</div>
    <div class="note">${w ? `Click one to add it to ${esc(wallName(w))}${isFinite(at) ? ' where you clicked the wall' : ''}: ${cat === 'Range hoods' || cat === 'Microwaves' ? 'over the range when there is one, ' : /sinks$/.test(cat) && cat !== 'Utility sinks' || cat === 'Cooktops' ? 'centred on a base cabinet, ' : ''}in the nearest open spot. Or drag it onto the plan, elevation or 3D.` : 'Draw a wall first.'} Pick an appliance to swap it for another in its category.</div>`;
}
function applAct(a, id) {
  if (a === 'appl-cat') { ui.applCat = id; renderDock(); return true; }
  return false;
}
document.addEventListener('change', e => {
  const el = e.target; if (!el.closest) return;
  // A picked wall: pick the new one instead (it shows on the drawing); otherwise the pick stays and the choice is kept for it.
  if (el.closest('[data-act-change="appl-wall"]')) { ui.applWall = el.value; ui.elevWall = el.value; if (ui.sel && ui.sel.type === 'wall') select({ type: 'wall', id: el.value }); ui.applWallFor = applSelKey(); renderRoom(); return; }
  const sw = el.closest('[data-act-change="appl-swap"]');
  if (sw && el.value) fixtSwap(sw.dataset.id, el.value);
});
// 0.64.459: in the item bar the picked appliance's name is a drop-down of its category: pick another to swap (fixtSwap).
function applSwapSelect(f) {
  const cat = applCatOf(f); if (!cat) return '';
  const items = applItems(cat); if (items.length < 2) return '';
  const own = items.some(d => d.id === f.lib) && !f.name ? '' : `<option value="" selected>${esc(fixtName(f))}</option>`;
  return `<select class="ib-swap" data-act-change="appl-swap" data-id="${f.id}" aria-label="Swap for another appliance in this category" title="Swap it for another of the ${esc(((APPL_CATS.find(([k]) => k === cat) || [])[1] || cat).toLowerCase())} (it stays where it is)">${own}${items.map(d => `<option value="${esc(d.id)}"${!own && f.lib === d.id ? ' selected' : ''}>${esc(d.name)} (${fmtLen(d.w, 1)})</option>`).join('')}</select>`;
}
