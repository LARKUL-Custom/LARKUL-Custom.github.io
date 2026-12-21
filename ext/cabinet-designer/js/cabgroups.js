/* ----- 0.64.294 (Ayden 2026-12-08: "an easier way to select cabinets in 3d and group them so i can change all the textures
   at once"). Picking several cabinets in 3D works like the plan: Shift or Ctrl click adds or takes off one, Shift-drag on
   empty space draws a box (quick.js), and every picked cabinet is outlined in 3D. Right-click picks whole sets (all uppers,
   all bases, all talls, everything on this wall, the same kind as this one). A set can be saved as a named group on the room
   (room.cabGroups = [{ id, name, ids }]) and picked again in one click. The Textures tab gets a "These N picked" level that
   puts a pick on every picked cabinet at once (c.tex, the same picks a single cabinet gets): look only, the cut list,
   CNC and price never change, and colors stay Textures picks on the shop finish, never new finishes. ----- */
'use strict';
const CG_KINDS = { Wall: 'uppers', Base: 'bases', Tall: 'talls' };
// Cabinets of the open room that count for "all uppers" etc.: no automatic end panel pieces (they follow their cabinet's look).
const cgCabs = () => S.cabinets.filter(c => !c.autoOf);
function cgPickSet(kind, id) {
  const c0 = id && cab(id);
  let ids = [];
  if (CG_KINDS[kind]) ids = cgCabs().filter(c => cabKind(c) === kind).map(c => c.id);
  else if (kind === 'wall' && c0) ids = cgCabs().filter(c => c.wall === c0.wall && c.side === c0.side).map(c => c.id);
  else if (kind === 'same' && c0) ids = cgCabs().filter(c => cabKind(c) === cabKind(c0) && c.wall === c0.wall).map(c => c.id);
  else if (kind === 'all') ids = cgCabs().map(c => c.id);
  if (!ids.length) { flash('Nothing like that in this room'); return; }
  setMulti(ids, c0 && ids.includes(c0.id) ? c0.id : null);
  flash(`${ids.length} cabinets picked`);
}

/* Saved groups (per room). */
function cgList(r) {
  r = r || curRoom(); if (!r) return [];
  const have = new Set((r.cabinets || []).map(c => c.id));
  return (r.cabGroups || []).map(g => ({ ...g, ids: (g.ids || []).filter(id => have.has(id)) })).filter(g => g.ids.length);
}
const cgSame = (a, b) => a.length === b.length && a.every(x => b.includes(x));
// The saved group that is exactly what is picked now, if any.
const cgActive = () => { const m = multiIds(); return m.length > 1 ? cgList().find(g => cgSame(g.ids, m)) : null; };
function cgSave() {
  const ids = multiIds(); if (ids.length < 2) { flash('Pick two or more cabinets first'); return; }
  const r = curRoom(), have = cgActive(); if (have) { ui.cgEdit = have.id; renderDock(); return; }
  const n = (r.cabGroups || []).length + 1, id = 'cg' + Date.now().toString(36);
  mutate(() => { r.cabGroups = [...(r.cabGroups || []), { id, name: `Group ${n}`, ids: [...ids] }]; });
  ui.cgEdit = id; ui.dock = 'tex'; ui.texScope = 'sel'; renderDock();
  requestAnimationFrame(() => { const el = document.getElementById('cg-name'); if (el) { el.focus(); el.select(); } });
  flash(`Saved ${ids.length} cabinets as a group. Type a name for it.`);
}
function cgPick(gid) {
  const g = cgList().find(x => x.id === gid); if (!g) return;
  setMulti(g.ids); ui.texScope = 'sel';
  flash(`${g.name}: ${g.ids.length} cabinets picked`);
}
function cgRename(gid, name) {
  const r = curRoom(), g = (r.cabGroups || []).find(x => x.id === gid), n = String(name || '').trim(); if (!g || !n || g.name === n) return;
  mutate(() => { g.name = n; });
}
function cgDelete(gid) {
  const r = curRoom(); if (!(r.cabGroups || []).some(x => x.id === gid)) return;
  mutate(() => { r.cabGroups = r.cabGroups.filter(x => x.id !== gid); if (!r.cabGroups.length) delete r.cabGroups; });
  ui.cgEdit = null; flash('Group removed (the cabinets stay)');
}
// Update a group to what is picked now.
function cgUpdate(gid) {
  const r = curRoom(), g = (r.cabGroups || []).find(x => x.id === gid), ids = multiIds(); if (!g || ids.length < 2) return;
  mutate(() => { g.ids = [...ids]; }); flash(`${g.name} now holds these ${ids.length}`);
}

// The Groups row at the top of the Textures tab (and the pick buttons), so a group is one click away.
function cgRow() {
  const gs = cgList(), m = multiIds(), act = cgActive(), ed = ui.cgEdit && gs.find(g => g.id === ui.cgEdit);
  const pickBtn = (k, l) => `<button class="btn sm" data-act="cg-set" data-id="${k}" title="Pick every ${l.toLowerCase()} cabinet in this room">${l}</button>`;
  return `<div class="cg-row"><span class="tx-src">Pick</span>${pickBtn('Wall', 'Uppers')}${pickBtn('Base', 'Bases')}${pickBtn('Tall', 'Talls')}${pickBtn('all', 'All')}
    <span class="cg-sep"></span><span class="tx-src">Groups</span>
    ${gs.map(g => `<button class="cg-chip${act && act.id === g.id ? ' on' : ''}" data-act="cg-pick" data-id="${esc(g.id)}" aria-pressed="${!!(act && act.id === g.id)}" title="Pick the ${g.ids.length} cabinets in ${esc(g.name)}">${esc(g.name)} <span class="muted">${g.ids.length}</span></button>`).join('') || '<span class="muted">None yet</span>'}
    ${m.length > 1 && !act ? `<button class="btn sm" data-act="cg-save" title="Keep these ${m.length} as a named group you can pick again">${icon('plus')}Save these ${m.length} as a group</button>` : ''}
    ${ed ? `<span class="cg-ed"><input type="text" id="cg-name" value="${esc(ed.name)}" aria-label="Group name" data-id="${esc(ed.id)}">${act && act.id !== ed.id && m.length > 1 ? `<button class="btn sm" data-act="cg-upd" data-id="${esc(ed.id)}">Use what is picked</button>` : ''}<button class="btn sm danger" data-act="cg-del" data-id="${esc(ed.id)}">${icon('trash')}Remove group</button><button class="btn sm" data-act="cg-done">Done</button></span>`
      : act ? `<button class="btn sm" data-act="cg-edit" data-id="${esc(act.id)}" title="Rename or remove this group">${icon('edit')}Rename</button>` : ''}
    <span class="note help">Shift or Ctrl click cabinets in 3D or the plan to pick more; Shift-drag draws a box.</span></div>`;
}
function cgAct(a, id) {
  switch (a) {
    case 'cg-set': cgPickSet(id, ui.sel && ui.sel.type === 'cab' ? ui.sel.id : null); return true;
    case 'cg-like': { const [k, cid] = String(id).split('|'); cgPickSet(k, cid); return true; }
    case 'cg-save': cgSave(); return true;
    case 'cg-pick': cgPick(id); return true;
    case 'cg-edit': ui.cgEdit = id; renderDock(); return true;
    case 'cg-done': ui.cgEdit = null; renderDock(); return true;
    case 'cg-del': cgDelete(id); return true;
    case 'cg-upd': cgUpdate(id); return true;
    case 'cg-tex': ui.dock = 'tex'; ui.texScope = 'sel'; ui.dockOpen = true; if (ui.dockMin) { ui.dockMin = false; try { localStorage.setItem(KEY + '.dockmin', '0'); } catch (_) {} } renderDock(); requestAnimationFrame(relayoutView); return true;
  }
  return false;
}
document.addEventListener('change', e => { if (e.target.id === 'cg-name') cgRename(e.target.dataset.id, e.target.value); });
document.addEventListener('keydown', e => { if (e.target.id === 'cg-name' && e.key === 'Enter') { cgRename(e.target.dataset.id, e.target.value); ui.cgEdit = null; renderDock(); } });
// Menu lines for right-click: pick sets like this cabinet, and the saved groups.
function cgCtxItems(id) {
  const c = id && cab(id), gs = cgList(), it = (act, d, l) => `<button role="menuitem" data-act="${act}" data-id="${esc(d)}">${l}</button>`;
  const kind = c && CG_KINDS[cabKind(c)];
  return (c ? it('cg-like', 'wall|' + id, 'Pick everything on this wall') : '') + (kind ? it('cg-like', `${cabKind(c)}|${id}`, `Pick all ${kind} in this room`) : '')
    + gs.map(g => it('cg-pick', g.id, `Pick group: ${esc(g.name)} (${g.ids.length})`)).join('');
}
// The cabinet under the last right-click (for the group menu), else the picked one.
function ctxCabAt() {
  let id = null; try { id = cabAt({ clientX: ctxAt.x, clientY: ctxAt.y }); } catch (_) { id = null; }
  return id && cab(id) ? id : ui.sel && ui.sel.type === 'cab' ? ui.sel.id : null;
}
