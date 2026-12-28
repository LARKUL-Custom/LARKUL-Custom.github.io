// Job dashboard (rooms) and Settings (job-wide and per-room templates, styles, hardware and parameters).
'use strict';

/* ---------- Rooms ---------- */
function switchRoom(id) {
  if (!roomById(id) || id === S.roomId) return;
  S.roomId = id; save();
  ui.sel = null; ui.drawing = null; ui.ghost = null; fixSel();
  if (roomViewer) roomViewer.fitted = false;
  render();
  // 0.64.436: the plan is fitted to the new room once it is laid out; the 3D view was built by render() just above, and
  // building it a second time here doubled the wait for every room change.
  if (ui.tab === 'room') requestAnimationFrame(() => { fitView(); if (ui.viewMode !== '3d') renderRoom(); });
}
function addRoom() {
  const r = newRoom(uid('r'), 'Room ' + (S.rooms.length + 1), []);
  r.wallThick = S.job.wallThick; r.wallHeight = S.job.wallHeight;
  mutate(() => { S.rooms.push(r); S.roomId = r.id; });
  return r;
}
// Copy of a room with fresh wall and cabinet ids, so the two never share anything.
function duplicateRoom(src) {
  const r = clone(src), ids = {};
  r.id = uid('r'); r.name = src.name + ' copy';
  r.walls.forEach(w => { ids[w.id] = uid('w'); w.id = ids[w.id]; });
  r.walls.forEach(w => { if (Array.isArray(w.apart)) w.apart = w.apart.map(id => ids[id] || id); }); // 0.64.648 disconnected walls
  r.cabinets.forEach(c => { ids[c.id] = uid('c'); c.id = ids[c.id]; c.wall = ids[c.wall] || c.wall; });
  (r.shapes = r.shapes || []).forEach(s => { s.id = uid('s'); s.wall = ids[s.wall] || s.wall; });
  (r.fixtures = r.fixtures || []).forEach(f => { f.id = uid('fx'); f.wall = ids[f.wall] || f.wall; });
  r.ctRuns = Object.fromEntries(Object.entries(r.ctRuns || {}).map(([k, v]) => [k.split(':').map(p => ids[p] || p).join(':'), v]));
  // 0.64.253: molding run edits are keyed by the run's first cabinet (c.<id>, b.<id>, a split piece <key>><cut>).
  (r.genMolds || []).forEach(g => { g.wall = ids[g.wall] || g.wall; });
  (r.soffits || []).forEach(s => { s.wall = ids[s.wall] || s.wall; }); // 0.64.430
  r.moldRuns = Object.fromEntries(Object.entries(r.moldRuns || {}).map(([k, v]) => [k.replace(/^([cb])\.([^>]+)/, (m, t, id) => t + '.' + (ids[id] || id)), v]));
  return r;
}
function roomThumb(r) {
  return withRoom(r, () => {
    const pts = [];
    S.walls.forEach(w => pts.push([w.x1, w.y1], [w.x2, w.y2]));
    if (!pts.length) return '<div class="thumb empty">No walls yet</div>';
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), pad = 30;
    const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, w = Math.max(...xs) - x0 + pad, h = Math.max(...ys) - y0 + pad;
    let s = '';
    [...S.cabinets].sort((a, b) => (a.cat === 'Wall') - (b.cat === 'Wall')).forEach(c => { const p = cabPoly(c); if (p) s += `<polygon class="${c.cat === 'Wall' ? 'c-wall' : c.cat === 'Tall' ? 'c-tall' : 'c-base'} nss" points="${polyPts(p)}"/>`; });
    S.walls.forEach(wl => { s += `<line class="thumbwall" x1="${wl.x1}" y1="${wl.y1}" x2="${wl.x2}" y2="${wl.y2}" stroke-width="${wl.thick}"/>`; });
    return `<svg class="thumb" viewBox="${x0} ${y0} ${w} ${h}" aria-hidden="true">${s}</svg>`;
  });
}

/* ---------- Job dashboard ---------- */
// 2026-12-27 (swarm): the part and operation counts are kept while nothing they come from changes (kept like the job's price,
// PJ_MEMO in ghostplans.js: the job, prices, shop settings and libraries, every save, and the very same room and cabinet
// objects). Every visit to the Job tab built every cabinet again just to count them (7th & Main 0.4-0.7 s).
const JOB_PO = { k: null, refs: null, v: null };
function renderJob() {
  const j = S.job;
  let parts = 0, ops = 0;
  const keep = typeof pjKey === 'function' && typeof pjRefs === 'function' && !(typeof pjTrying === 'function' && pjTrying());
  const refs = keep ? pjRefs() : null, k = keep ? pjKey(null) : null;
  const was = k && JOB_PO.k === k && JOB_PO.refs.length === refs.length && JOB_PO.refs.every((x, i) => x === refs[i]) ? JOB_PO.v : null;
  const per = S.rooms.map(r => withRoom(r, () => {
    const n = {}; S.cabinets.forEach(c => { n[c.cat] = (n[c.cat] || 0) + 1; if (was) return; const b = buildParts(c); b.parts.forEach(p => { parts += p.qty * roomN(r); ops += p.ops.length * p.qty * roomN(r); }); });
    return n;
  }));
  if (was) ({ parts, ops } = was);
  else if (k) { const k2 = pjKey(null); if (k2) { JOB_PO.k = k2; JOB_PO.refs = refs; JOB_PO.v = { parts, ops }; } }
  $('#tab-job').innerHTML = `<div class="pagehead"><div><h2>Job</h2><p>Each room has its own walls, cabinets and settings. Open a room to draw in it, or set what every room uses on the Settings tab.</p></div>
    <div class="row-actions"><button class="btn" data-act="jobs">${icon('folder')}Job manager</button>${inHub() ? `<button class="btn" data-act="jobs-reveal" title="Open this job's folder: Plans & Job, Renderings, Walk Files">${icon('folder')}Job folder</button>` : ''}<button class="btn" data-act="tab" data-id="settings">Job and room settings</button><button class="btn primary" data-act="room-add">Add room</button></div></div>
  <div class="split2">
    <div class="card cardbody"><h3>Job details</h3>
      ${fld('Job name', 'job', 'name', j.name, 'text', { wide: true })}
      ${fld('Customer', 'job', 'customer', j.customer || '', 'text', { wide: true })}
      <label class="f wide"><span>Customer address</span><textarea data-obj="job" data-field="address" data-type="text" rows="2" aria-label="Customer address" placeholder="Street, town, state, zip">${esc(j.address || '')}</textarea></label>
      ${fld('Cabinet labels', 'job', 'labelStyle', j.labelStyle || 'num', 'select', { options: [{ v: 'num', l: 'Job numbers (#101, #102 … room 2 is #201)' }, { v: 'type', l: 'Type letters (B1, W1, T1)' }], wide: true })}
      <label class="f wide"><span>Notes</span><textarea data-obj="job" data-field="notes" data-type="text" rows="3" aria-label="Notes">${esc(j.notes || '')}</textarea></label>
    </div>
    <div class="card stats"><div class="stat"><span class="eyebrow">Rooms</span><b>${S.rooms.reduce((a, r) => a + roomN(r), 0)}</b></div><div class="stat"><span class="eyebrow">Cabinets</span><b>${S.rooms.reduce((a, r) => a + r.cabinets.length * roomN(r), 0)}</b></div><div class="stat"><span class="eyebrow">Parts</span><b>${parts}</b></div><div class="stat"><span class="eyebrow">Machining ops</span><b>${ops}</b></div>${saveNote ? `<div class="warnbox">${esc(saveNote)}</div>` : ''}</div>
  </div>
  ${typeof gplCard === 'function' ? `<div class="card cardbody">${gplCard()}</div>` : ''}
  ${(() => { const G = sameRoomGroups(); return G.length ? `<div class="card cardbody samerooms"><h3>${icon('copy')}Rooms drawn the same</h3><div class="note">These rooms are exact copies. Make each set one room with a count: it is drawn and edited once, and priced, cut and ordered that many times.</div>
    ${G.map(g => `<div class="samerow"><span><b>${esc(g[0].name)}</b> and ${g.length - 1} more: ${esc(g.slice(1).map(x => x.name).join(', '))}</span><button class="btn sm primary" data-act="room-join-same" data-id="${g[0].id}">Make one room ×${g.reduce((a, x) => a + roomN(x), 0)}</button></div>`).join('')}</div>` : ''; })()}
  ${(() => { // 0.64.156: show the bid's rooms, the additions, or all; additions can be moved after the bid's rooms.
    const nA = S.rooms.filter(r => r.add).length, sh = ui.roomShow || 'all';
    if (!nA && sh === 'all') return `<div class="roomshow"><span class="note">Mark a room as an Addition (box on its card) to price it apart from the bid.</span></div>`;
    const b = (k, l) => `<button role="tab" data-act="rooms-show" data-id="${k}" aria-selected="${sh === k}">${l}</button>`;
    const outOfOrder = S.rooms.some((r, i) => r.add && S.rooms.slice(i + 1).some(x => !x.add));
    return `<div class="roomshow"><div class="subtabs" role="tablist">${b('all', `All rooms (${S.rooms.length})`)}${b('bid', `Bid (${S.rooms.length - nA})`)}${b('add', `Additions (${nA})`)}</div>${outOfOrder ? `<button class="btn sm" data-act="rooms-adds-last">${icon('list')}Put additions last</button>` : ''}</div>`; })()}
  <div class="roomcards">${S.rooms.map((r, i) => {
    const sh = ui.roomShow || 'all'; if ((sh === 'bid' && r.add) || (sh === 'add' && !r.add)) return '';
    const n = per[i], on = r.id === S.roomId, own = Object.keys(r.settings || {}).filter(k => r.settings[k]).length + Object.keys(r.params || {}).length;
    const dt = doorTpl(roomSet('doorT', r)), mt = cabMatT(roomSet('cabMatT', r));
    return `<div class="card roomcard${on ? ' on' : ''}${r.add ? ' addroom-on' : ''}">
      <button class="thumbbtn" data-act="room-open" data-id="${r.id}" aria-label="Open ${esc(r.name)}">${roomThumb(r)}</button>
      <div class="cardbody">
        <div class="pshead">${ctl('room:' + r.id, 'name', r.name, 'text', { label: 'Room name' })}<label class="roomn" title="How many of this room: drawn once, priced and cut this many times">×${ctl('room:' + r.id, 'count', roomN(r), 'int', { label: 'How many of ' + r.name })}</label>${on ? '<span class="chip cab">Open</span>' : ''}</div>
        <label class="checkrow roomadd" title="Priced on its own, after the bid's rooms, and not in the bid total">${ctl('room:' + r.id, 'add', !!r.add, 'bool', { label: 'Addition: ' + r.name })} <span>Addition</span>${(() => { const k = r.add ? 0 : withRoom(r, () => S.cabinets.filter(c => c.add && !c.autoOf).length); return k ? `<span class="note">${k} item${k === 1 ? '' : 's'} marked addition</span>` : ''; })()}</label>
        <div class="note">${r.walls.length} walls · ${n.Base || 0} base · ${n.Wall || 0} wall · ${n.Tall || 0} tall</div>
        <div class="roomsum">${swatch(mat(doorStyle(dt.door).mat), 16)}<span>${esc(dt.name)}</span></div>
        <div class="roomsum">${swatch(mat(mt.carcass), 16)}<span>${esc(mt.name)}</span></div>
        <div class="note">${own ? `${own} setting${own === 1 ? '' : 's'} different from the job` : 'Uses the job settings'}</div>
        <div class="row-actions"><button class="btn sm primary" data-act="room-open" data-id="${r.id}">Open room</button><button class="btn sm" data-act="room-settings" data-id="${r.id}">Settings</button><button class="btn sm" data-act="room-dup" data-id="${r.id}" title="Duplicate room">${icon('copy')}Copy</button><button class="btn sm danger" data-act="room-del" data-id="${r.id}" title="Delete room" aria-label="Delete room"${S.rooms.length < 2 ? ' disabled' : ''}>${icon('trash')}</button></div>
      </div></div>`;
  }).join('')}<button class="card addroom" data-act="room-add"><span>+</span>Add room</button></div>`;
}

/* ---------- Settings ---------- */
const SETTINGS = [
  { k: 'cabMatT', label: 'Cabinet materials', list: () => opts(S.matTemplates.cabinet), tab: 'materials' },
  { k: 'drawerMatT', label: 'Drawer materials', list: () => opts(S.matTemplates.drawer), tab: 'materials' },
  // 0.63.47: only shown when Drawer materials is a solid wood template (woodbox.js).
  { k: 'drawerWood', label: 'Drawer wood', list: r => woodOpts(woodThick(drawerMatT(r ? roomSet('drawerMatT', r) : S.job.defaults.drawerMatT)), r ? (r.settings || {}).drawerWood : S.job.defaults.drawerWood), tab: 'materials', blank: 'Same as template' },
  { k: 'doorT', label: 'Door template', list: () => doorTplOpts(), tab: 'doors' },
  { k: 'doorJoint', label: 'Door joints', list: () => DOOR_JOINTS, tab: 'doors' },
  { k: 'grainDir', label: 'Grain', list: () => GRAIN_DIRS, tab: 'materials' },
  { k: 'pull', label: 'Pulls and knobs', list: () => opts(hwOf('pull')), tab: 'hardware', blank: 'From door template' },
  { k: 'slide', label: 'Drawer slides', list: () => opts(hwOf('slide')), tab: 'hardware' },
  { k: 'hinge', label: 'Hinges', list: () => opts(hwOf('hinge')), tab: 'hardware' },
  { k: 'shelfpin', label: 'Shelf pins', list: () => opts(hwOf('shelfpin')), tab: 'hardware' },
  { k: 'rod', label: 'Closet rods', list: () => opts(hwOf('rod')), tab: 'hardware' },
  { k: 'jointU', label: 'Joints, unfinished ends', list: () => opts(hwOf('joint')), tab: 'hardware' },
  { k: 'jointF', label: 'Joints, finished ends', list: () => opts(hwOf('joint')), tab: 'hardware' },
  { k: 'leg', label: 'Legs', list: () => opts(hwOf('leg')), tab: 'hardware' },
  { k: 'finish', label: 'Finish material', list: () => finOpts(), tab: 'materials' },
  { k: 'panelDoor', label: 'Applied end panel door style', list: () => [{ v: 'same', l: 'Same as the doors' }, ...doorStyleOpts()], tab: 'doors', blank: 'Flat slab' },
  { k: 'panelStyle', label: 'Applied end panel fit', list: () => opts(S.panels), tab: 'panels' },
  { k: 'faceFrame', label: 'Construction', list: () => ffOpts(), tab: 'faceframes' },
  { k: 'partT', label: 'Part template (edgebanding)', list: () => opts(S.partTemplates), tab: 'parts' },
  { k: 'countertop', label: 'Countertop', list: () => opts(S.countertops), tab: 'countertops' },
  { k: 'molding', label: 'Quick molding', list: () => opts(S.moldings), tab: 'moldings' },
];
// Clears the picks under a Settings page pick so it reaches every cabinet: room ones too when it is the whole job's.
// Mini cabinets keep the mini picks their library gives them (3/4 melamine kit, no hinges or joints).
function setFollowDown(k, room) {
  let n = 0;
  (room ? [room] : S.rooms).forEach(r => {
    if (!room && r.settings && r.settings[k]) { delete r.settings[k]; n++; }
    if (SETTING_FIELDS.includes(k)) (r.cabinets || []).forEach(c => { if (c[k] && !/^mini-/.test(c.libId || '')) { c[k] = ''; n++; } });
  });
  // 0.64.97: wood boxes (cut from a finish's wood) follow a new wood finish.
  setFollowDown.wood = k === 'finish' && typeof finBoxFollow === 'function' ? finBoxFollow(S, room || null, false) : 0;
  return n;
}
function settingPreview(k, id) {
  if (k === 'doorT') { const t = doorTpl(id); return swatch(mat(doorStyle(t.door).mat), 16); }
  if (k === 'cabMatT') return swatch(mat(cabMatT(id).carcass), 16);
  if (k === 'drawerMatT') return swatch(mat(drawerMatT(id).sides), 16);
  if (k === 'drawerWood') return id && mat(id) ? swatch(mat(id), 16) : '';
  if (k === 'countertop') return swatch(mat(countertop(id).mat), 16);
  if (k === 'panelDoor') return id && id !== 'same' ? swatch(mat(doorStyle(id).mat), 16) : '';
  if (k === 'finish') { const f = finishList().find(x => x.id === id) || finishList()[0]; return f ? swatch(mat(f.front), 16) : ''; }
  return '';
}
/* ---------- Material template: door, cabinet and drawer materials for the whole job in one pick ---------- */
const matSetNow = () => matSets().find(t => MAT_SET_KEYS.every(k => t[k] === S.job.defaults[k]));
// Picking a template sets the job and clears room and cabinet picks of those three, so every cabinet changes. Undo puts them back.
function applyMatSet(id) {
  const t = matSets().find(x => x.id === id); if (!t) return;
  let own = 0;
  mutate(() => MAT_SET_KEYS.forEach(k => {
    if (typeof lookFollowsPick === 'function') lookFollowsPick(k, null);
    S.job.defaults[k] = t[k];
    S.rooms.forEach(r => { if (r.settings && r.settings[k]) { delete r.settings[k]; own++; } r.cabinets.forEach(c => { if (c[k]) { c[k] = ''; own++; } }); });
  }));
  flash(`Every cabinet now uses ${t.name}${own ? `. ${own} room or cabinet pick${own === 1 ? ' was' : 's were'} reset; Undo puts ${own === 1 ? 'it' : 'them'} back` : ''}.`);
}
function saveMatSet() {
  const d = S.job.defaults, t = { id: uid('ms'), name: `${doorTpl(d.doorT).name}, ${(finishList().find(f => f.id === d.finish) || {}).name || cabMatT(d.cabMatT).name}`, doorT: d.doorT, finish: d.finish, cabMatT: d.cabMatT, drawerMatT: d.drawerMatT };
  mutate(() => matSets().push(t)); flash(`Saved as “${t.name}”. Rename it under Libraries › Materials.`);
}
function matSetPick() {
  const now = matSetNow();
  return `<label class="setx-tpl"><span>Template</span><select data-act-change="mat-set" aria-label="Material template for the whole job">${now ? '' : '<option value="" selected>Own picks</option>'}${matSets().map(t => `<option value="${t.id}"${now && now.id === t.id ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
    ${now ? '' : '<button class="btn" data-act="mat-set-save">Save as template</button>'}<button class="btn" data-act="tab" data-id="materials" title="Edit templates">${icon('edit')}</button>`;
}
/* ---------- Templates and hardware: picture tiles by category, like Mozaik ---------- */
const TPL_CATS = [
  ['fronts', 'Doors and fronts', ['doorLib', 'doorT', 'doorJoint', 'grainDir', 'dt.door', 'dt.wallDoor', 'dt.drawerTop', 'dt.drawer', 'dt.drawerBot', 'dt.falseFront', 'pull', 'hinge', 'apl']],
  ['drawers', 'Drawers', ['drawerMatT', 'drawerWood', 'slide']],
  ['box', 'Cabinet and panels', ['faceFrame', 'cabMatT', 'finish', 'panelDoor', 'panelStyle', 'shelfpin', 'rod', 'jointU', 'jointF', 'leg', 'partT']],
  ['tops', 'Tops and molding', ['countertop', 'molding', 'moldStack', 'trimStyle']],
  ['walls', 'Walls', ['wallPaint', 'wallFin', 'roomDet', 'ceilPaint', 'wallThick', 'wallHeight']],
];
// Look-only wall tiles (0.62.5): paint colors are Textures picks (walls, ceiling), the drywall finish is job.wallFin / room.wallFin.
const TPL_PAINT = { wallPaint: ['Wall paint', 'walls'], ceilPaint: ['Ceiling paint', 'ceiling'] };
const TPL_WALL = { wallThick: 'New wall thickness', wallHeight: 'Ceiling height' };
// Styles inside the picked door template, shown as their own tiles like Mozaik's base door, wall door and drawer fronts.
const TPL_DT = { door: ['Base door'], wallDoor: ['Wall door', 'Same as base door'], drawerTop: ['Top drawer front', 'Same as mid drawer fronts'], drawer: ['Mid drawer fronts'], drawerBot: ['Bottom drawer front', 'Same as mid drawer fronts'], falseFront: ['False front'] };
const dtKeys = ks => ks.filter(k => k !== 'apl' && !k.startsWith('dt.') && !TPL_PAINT[k] && k !== 'wallFin' && k !== 'roomDet' && k !== 'moldStack' && k !== 'trimStyle');
function stylePic(id, drawer, lc) {
  const ds = id && typeof id === 'object' ? id : doorStyle(id), c = lc || (mat(ds.mat) || {}).color || '#d8d2c4';
  return `<svg viewBox="0 0 120 90" aria-hidden="true">${drawer ? frontPic(ds, c, 14, 26, 92, 38, 24, 9.5) : frontPic(ds, c, 33, 5, 54, 80, 15, 22)}</svg>`;
}
// One front drawn with its depth: the field of a shaker sits low (shadow under the top rail and left stile, a light
// edge along the bottom and right), a raised panel shows its four slopes light and dark, glass is pale blue. Light comes
// from the upper left, like the 3D preview. Laid out from the style's own stiles, rails and mid rails at about wd x ht inches.
function frontPic(ds, c, x, y, w, h, wd, ht) {
  const framed = ds.type !== 'slab', lay = doorLayout(ds, wd, ht, framed), kx = w / wd, ky = h / ht;
  const X = v => +(x + v * kx).toFixed(2), Y = v => +(y + h - v * ky).toFixed(2), poly = (pts, f) => `<path d="M${pts.map(p => p.join(' ')).join(' L')} Z" fill="${f}"/>`;
  let o = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="${c}"/>`;
  lay.fields.forEach(fl => {
    const a = X(fl.x0), b = X(fl.x1), t = Y(fl.z1), u = Y(fl.z0), e = framed ? 1.6 : 0;
    if (framed) {
      // 0.64.280: glass of any kind, mesh, cane or open, in the opening's shape.
      if (seeThruPt(fl.pt) && typeof inlaySVG === 'function') { o += inlaySVG(fl.pt, (fl.out || [[fl.x0, fl.z0], [fl.x1, fl.z0], [fl.x1, fl.z1], [fl.x0, fl.z1]]).map(([p, q]) => [X(p), Y(q)]), 0.6); if (fl.out) return; }
      // Sunk field: the frame shades its top and left inside edge, the bottom and right edges catch the light.
      o += poly([[a, t], [b, t], [b - e, t + e], [a + e, t + e], [a + e, u - e], [a, u]], 'rgba(0,0,0,.30)') + poly([[b, t], [b, u], [a, u], [a + e, u - e], [b - e, u - e], [b - e, t + e]], 'rgba(255,255,255,.75)');
      if (fl.pt === 'raised') {
        const r = Math.min((ds.raiseW || 1.75), (fl.x1 - fl.x0) / 2 - 0.5, (fl.z1 - fl.z0) / 2 - 0.5);
        if (r > 0.2) { const A = a + e, B = b - e, T = t + e, U = u - e, ra = A + r * kx, rb = B - r * kx, rt = T + r * ky, ru = U - r * ky;
          o += poly([[A, T], [B, T], [rb, rt], [ra, rt]], 'rgba(255,255,255,.55)') + poly([[A, T], [ra, rt], [ra, ru], [A, U]], 'rgba(255,255,255,.3)')
            + poly([[A, U], [ra, ru], [rb, ru], [B, U]], 'rgba(0,0,0,.24)') + poly([[B, T], [B, U], [rb, ru], [rb, rt]], 'rgba(0,0,0,.14)')
            + `<rect x="${ra}" y="${rt}" width="${+(rb - ra).toFixed(2)}" height="${+(ru - rt).toFixed(2)}" fill="none" stroke="#555" stroke-opacity=".35" stroke-width=".6"/>`; }
      }
    }
    if (ds.design && ds.design !== 'none' && !seeThruPt(fl.pt) && typeof designLines === 'function')
      designLines(ds, fl).forEach(l => { o += `<path d="M${X(l.x1)} ${Y(l.z1)} L${X(l.x2)} ${Y(l.z2)}" stroke="rgba(0,0,0,.35)" stroke-width=".9"/><path d="M${X(l.x1) + 0.9} ${Y(l.z1)} L${X(l.x2) + 0.9} ${Y(l.z2)}" stroke="rgba(255,255,255,.7)" stroke-width=".6"/>`; });
  });
  // The door's own edge: light along the top and left, a little shade along the bottom and right.
  o += `<path d="M${x + 0.6} ${y + h - 0.6} V${y + 0.6} H${x + w - 0.6}" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.2"/><path d="M${x + w - 0.6} ${y + 0.6} V${y + h - 0.6} H${x + 0.6}" fill="none" stroke="#000" stroke-opacity=".18" stroke-width="1.2"/>`;
  return o + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="none" stroke="#555"/>`;
}
// A door template with a bought framed door, wall door or drawer front (the ones Door joints applies to).
function buyFramedT(id) {
  const t = doorTpl(id); if (!t) return false;
  return ['door', 'wallDoor', 'drawerTop', 'drawer', 'drawerBot', 'falseFront'].some(k => {
    if (!t[k]) return false; const ds = doorStyle(t[k]);
    return ds.type !== 'slab' && (ds.source === 'buyout' || ds.bwBuy || (typeof makerFor === 'function' && makerFor(withFinish(ds, null)).kind !== 'shop'));
  });
}
// A small drawing for each tile, in the colors of what is picked.
function tplPic(k, id, lc) {
  const col = m => lc || (m && m.color) || '#d8d2c4', svg = b => `<svg viewBox="0 0 120 90" aria-hidden="true">${b}</svg>`;
  if (k === 'grainDir') {
    // Two doors with their grain lines up and down, or across.
    const h = id === 'horiz', ln = (x0, y0, w, hh) => Array.from({ length: 6 }, (_, i) => h ? `<path d="M${x0 + 3} ${y0 + 6 + i * (hh - 12) / 5} h${w - 6}" stroke="#8a5a2b" stroke-opacity=".45"/>` : `<path d="M${x0 + 4 + i * (w - 8) / 5} ${y0 + 4} v${hh - 8}" stroke="#8a5a2b" stroke-opacity=".45"/>`).join('');
    return svg(`<rect x="22" y="8" width="36" height="74" fill="#d8b98a" stroke="#555"/><rect x="62" y="8" width="36" height="74" fill="#d8b98a" stroke="#555"/>${ln(22, 8, 36, 74)}${ln(62, 8, 36, 74)}`);
  }
  if (k === 'doorJoint') {
    // A door corner: square-cut stile and rail, or a 45° miter.
    const mi = id === 'miter', c = '#d8b98a';
    return svg(`<rect x="20" y="8" width="80" height="74" fill="${c}" stroke="#555"/><rect x="40" y="28" width="60" height="54" fill="#c9a676" stroke="#555"/>${mi ? '<path d="M20 8 L40 28" stroke="#555" stroke-width="1.4"/>' : '<path d="M40 8 V28" stroke="#555" stroke-width="1.4"/>'}`);
  }
  if (k === 'doorT') {
    const t = doorTpl(id), ds = doorStyle(doorSwapId(t.door)), c = col(mat(ds.mat)), p = hw(t.pull);
    return svg(`${frontPic(ds, c, 33, 5, 54, 80, 15, 22)}<rect x="78" y="34" width="3" height="22" rx="1.5" fill="${(typeof txqColor === 'function' && texPickOf('pulls') && pickColor(texPickOf('pulls'))) || (p && p.finish) || '#333'}"/>`);
  }
  if (k === 'drawerWood') { const c = col(mat(id));
    // A drawer box corner with its dovetails, in the wood.
    return svg(`<path d="M22 40 L58 28 L100 38 L100 62 L64 74 L22 64 Z" fill="${c}" stroke="#555"/><path d="M22 40 L64 50 L100 38 M64 50 L64 74" fill="none" stroke="#555"/><path d="M64 54 l5 -1.5 v5 l-5 1.5 M64 62 l5 -1.5 v5 l-5 1.5" fill="none" stroke="#555" stroke-opacity=".7"/><path d="M28 44 L60 52 L96 42" fill="none" stroke="#555" stroke-opacity=".4"/>`); }
  if (k === 'cabMatT' || k === 'drawerMatT') {
    const t = k === 'cabMatT' ? cabMatT(id) : drawerMatT(id), c = col(mat(k === 'cabMatT' ? t.carcass : t.sides));
    return k === 'cabMatT'
      ? svg(`<path d="M30 24 L60 12 L94 22 L94 74 L64 86 L30 76 Z" fill="${c}" stroke="#555"/><path d="M30 24 L64 34 L94 22 M64 34 L64 86" fill="none" stroke="#555"/><path d="M36 30 L60 37 L60 78 L36 71 Z" fill="#000" fill-opacity=".12"/>`)
      : svg(`<path d="M22 40 L58 28 L100 38 L100 62 L64 74 L22 64 Z" fill="${c}" stroke="#555"/><path d="M22 40 L64 50 L100 38 M64 50 L64 74" fill="none" stroke="#555"/><path d="M28 44 L60 52 L96 42" fill="none" stroke="#555" stroke-opacity=".4"/>`);
  }
  if (k === 'panelDoor') { const ds = doorStyle(panelDoorPick(id, doorTpl(S.job.defaults.doorT), 'Base')), c = col(mat(ds.mat)); return svg(frontPic(ds, c, 44, 4, 32, 82, 12, 30)); }
  if (k === 'finish') { const f = finishList().find(x => x.id === id) || finishList()[0], m = f && mat(f.front); return svg(`<rect x="20" y="10" width="38" height="72" rx="1.5" fill="${col(m)}" stroke="#555"/><rect x="62" y="10" width="38" height="72" rx="1.5" fill="${col(m)}" stroke="#555"/><rect x="28" y="20" width="22" height="52" fill="none" stroke="#555" stroke-opacity=".45"/><rect x="70" y="20" width="22" height="52" fill="none" stroke="#555" stroke-opacity=".45"/>`); }
  if (k === 'panelStyle') return svg('<rect x="44" y="4" width="32" height="82" fill="#e8e1d2" stroke="#555"/><path d="M76 10 h14 M76 80 h14" stroke="var(--accent)" stroke-width="2"/>');
  if (k === 'faceFrame' && id === INSET_ID) return svg('<rect x="36" y="6" width="48" height="78" fill="#e8e1d2" stroke="#555"/><rect x="40" y="10" width="40" height="70" fill="#f6f2ea" stroke="#555"/><rect x="46" y="16" width="28" height="58" fill="none" stroke="#555" stroke-opacity=".4"/>');
  if (k === 'faceFrame') { const t = (S.faceFrames || []).find(f => f.id === id); return t ? ffPic(t) : svg('<rect x="38" y="8" width="44" height="74" fill="#e8e1d2" stroke="#555"/><rect x="40" y="10" width="40" height="70" fill="none" stroke="#555" stroke-opacity=".4"/>'); }
  if (k === 'partT') return svg('<rect x="20" y="30" width="80" height="30" fill="#e8e1d2" stroke="#555"/><rect x="20" y="56" width="80" height="4" fill="var(--accent)"/><text x="60" y="80" text-anchor="middle" font-size="10" fill="currentColor">banded edge</text>');
  if (k === 'countertop') { const t = countertop(id), c = col(mat(t.mat)); return svg(`<path d="M10 40 L40 26 L112 26 L82 40 Z" fill="${c}" stroke="#555"/><path d="M10 40 L82 40 L82 48 L10 48 Z" fill="${c}" stroke="#555"/><path d="M82 40 L112 26 L112 34 L82 48 Z" fill="#000" fill-opacity=".15" stroke="#555"/>`); }
  if (k === 'molding') {
    // The picked molding's own side profile on the corner of a cabinet top, scaled to fill the tile.
    const m = S.moldings.find(x => x.id === id); if (!m) return svg('<text x="60" y="50" text-anchor="middle" font-size="11" fill="currentColor">None</text>');
    const h = Math.max(0.25, +m.h || 0), d = Math.max(0.25, +m.d || 0), sc = Math.min(70 / h, 62 / d), x0 = 60 - (d * sc) / 2 + 6, y0 = m.bottom ? 10 : 80;
    // A light rail hangs under the cabinet bottom, so it is drawn upside down below it.
    return svg(`<rect x="${x0 - 46}" y="${m.bottom ? 1 : y0}" width="46" height="9" fill="#e8e1d2" stroke="#555"/><g transform="translate(${x0} ${y0}) scale(${r3(sc)} ${r3(m.bottom ? -sc : sc)})">${moldProfileShape(m, col(mat(m.mat)), r3(1.2 / sc))}</g>`);
  }
  if (k === 'pull') { const p = id ? hw(id) : null, f = lc || (p && p.finish) || '#555'; return svg(`<rect x="26" y="40" width="68" height="7" rx="3.5" fill="${f}"/><rect x="34" y="46" width="5" height="10" fill="${f}"/><rect x="81" y="46" width="5" height="10" fill="${f}"/>${p ? '' : '<text x="60" y="76" text-anchor="middle" font-size="10" fill="currentColor">from door template</text>'}`); }
  if (k === 'slide') return svg('<rect x="12" y="34" width="96" height="9" rx="2" fill="#b7bcc4" stroke="#666"/><rect x="22" y="46" width="86" height="8" rx="2" fill="#d4d8de" stroke="#666"/><rect x="8" y="56" width="16" height="10" rx="2" fill="#e05252"/>');
  if (k === 'hinge') return svg('<circle cx="36" cy="46" r="15" fill="#c9ced6" stroke="#666"/><circle cx="36" cy="46" r="9" fill="#9aa1ab"/><rect x="48" y="40" width="44" height="12" rx="3" fill="#b7bcc4" stroke="#666"/><rect x="84" y="30" width="18" height="32" rx="2" fill="#d4d8de" stroke="#666"/>');
  if (k === 'rod') { const r = hw(id) || hwOf('rod')[0] || {}, f = /metal/i.test(r.name || '') ? '#b7bcc4' : '#c8a46e'; return svg(`<rect x="10" y="20" width="8" height="56" fill="#e8e1d2" stroke="#555"/><rect x="102" y="20" width="8" height="56" fill="#e8e1d2" stroke="#555"/><rect x="18" y="38" width="84" height="10" rx="5" fill="${f}" stroke="#666"/>`); }
  if (k === 'shelfpin') return svg('<rect x="28" y="20" width="10" height="56" fill="#e8e1d2" stroke="#555"/><circle cx="33" cy="32" r="2" fill="#555"/><circle cx="33" cy="44" r="2" fill="#555"/><circle cx="33" cy="56" r="2" fill="#555"/><circle cx="33" cy="68" r="2" fill="#555"/><rect x="38" y="36" width="62" height="6" fill="#e8e1d2" stroke="#555"/><rect x="38" y="42" width="14" height="5" rx="2" fill="#9aa1ab"/>');
  if (k === 'jointU' || k === 'jointF') { const h = hw(id) || {}, dowel = /dowel/i.test(h.name || '');
    return svg(`<rect x="14" y="10" width="16" height="72" fill="#e8e1d2" stroke="#555"/><rect x="30" y="56" width="80" height="16" fill="#e8e1d2" stroke="#555"/>${dowel ? '<rect x="22" y="61" width="22" height="6" rx="3" fill="#c9a77a" stroke="#7a5c33"/>' : '<rect x="6" y="61" width="6" height="6" fill="#666"/><path d="M12 64 H58" stroke="#666" stroke-width="3" stroke-dasharray="3 2"/>'}${k === 'jointF' ? '<path d="M8 16 L14 10" stroke="#2563eb" stroke-width="3"/>' : ''}`); }
  if (k === 'leg') return svg('<rect x="14" y="20" width="92" height="14" fill="#e8e1d2" stroke="#555"/><rect x="26" y="34" width="12" height="40" rx="2" fill="#3a3f47"/><rect x="82" y="34" width="12" height="40" rx="2" fill="#3a3f47"/><rect x="21" y="72" width="22" height="6" rx="2" fill="#3a3f47"/><rect x="77" y="72" width="22" height="6" rx="2" fill="#3a3f47"/>');
  if (k === 'wallPaint') return svg(`<rect x="8" y="6" width="104" height="70" fill="${lc}" stroke="#555"/><rect x="8" y="76" width="104" height="10" fill="#c9b08e" stroke="#555"/><rect x="30" y="50" width="60" height="26" fill="#fff" fill-opacity=".55" stroke="#555"/>`);
  if (k === 'ceilPaint') return svg(`<path d="M8 6 H112 L92 30 H28 Z" fill="${lc}" stroke="#555"/><rect x="28" y="30" width="64" height="56" fill="#eceae5" stroke="#555"/><circle cx="60" cy="18" r="4" fill="#fff8e0" stroke="#999"/>`);
  if (k === 'wallFin') {
    const dots = id === 'knock' ? [[24, 22, 9], [58, 30, 12], [92, 20, 8], [36, 58, 11], [80, 62, 10], [104, 46, 6], [14, 74, 6]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.7}" fill="#d8d5ce" stroke="#b9b5ac"/>`).join('')
      : id === 'orange' ? Array.from({ length: 90 }, (_, i) => `<circle cx="${(i * 37) % 104 + 8}" cy="${(i * 53) % 76 + 7}" r="1.4" fill="#bdb9b0"/>`).join('')
      // 0.64.510: plaster, soft overlapping trowel sweeps.
      : id === 'plaster' ? [[14, 20, 30], [52, 14, 26], [86, 24, 30], [24, 52, 28], [62, 46, 32], [98, 60, 24], [40, 78, 26], [80, 80, 28]].map(([x, y, r], i) => `<path d="M${x} ${y} q${r / 2} ${i % 2 ? -8 : 8} ${r} 0" fill="none" stroke="#d3cfc6" stroke-width="5" stroke-linecap="round" opacity=".8"/>`).join('') : '';
    return svg(`<rect x="8" y="6" width="104" height="80" fill="#eceae5" stroke="#555"/>${dots}`);
  }
  // 0.64.511: Room details: an outlet over the counter, a switch by the door, baseboard.
  if (k === 'roomDet') { const on = id === 'on';
    return svg(`<rect x="8" y="6" width="104" height="80" fill="#eceae5" stroke="#555"/><rect x="62" y="20" width="22" height="66" fill="#fff" stroke="#555"/><rect x="8" y="52" width="46" height="34" fill="#c9b08e" stroke="#555"/>${on ? '<rect x="24" y="38" width="8" height="11" rx="1" fill="#fff" stroke="#777"/><rect x="88" y="40" width="8" height="11" rx="1" fill="#fff" stroke="#777"/><rect x="84" y="80" width="28" height="6" fill="#fff" stroke="#777"/>' : ''}`); }
  if (k === 'wallThick') return svg('<rect x="44" y="8" width="32" height="76" fill="#3a4250"/><path d="M40 92 L80 92" stroke="currentColor"/>');
  if (k === 'wallHeight') return svg('<rect x="30" y="8" width="60" height="76" fill="#d9dcd8" stroke="#555"/><path d="M100 8 L100 84 M96 8 L104 8 M96 84 L104 84" stroke="currentColor"/>');
  return svg('');
}
// The sample cabinet in the settings preview, built with the picks being edited (a room's, or the whole job's).
let tplSampleArgs = null, tplViewer = null;
function tplSample(prevId) {
  const c = sampleCab(), l = libItem(prevId);
  if (l) Object.assign(c, newCab(S, l, null, 1, 0), { id: '_sample' });
  return c;
}
// Light for the settings preview: a low light from the upper left rakes across the fronts, so the frame of a
// shaker throws a thin shadow into its panel and a raised panel's slopes turn light and dark. Look only.
function tplLight(v, c) {
  const r = v.renderer, sun = v.sun, sh = sun.shadow, R = Math.max(c.w, c.h, c.d) * 0.75 + 4;
  if (!r.shadowMap.enabled) { r.shadowMap.enabled = true; [plain3, metal3, matCache3].forEach(m => Object.values(m).forEach(x => { if (x && x.isMaterial) x.needsUpdate = true; })); }
  sun.castShadow = true; sun.intensity = 1.15; v.hemi.intensity = 0.5; v.hemi.groundColor.set(0x6f6a60); v.fill.intensity = 0.12;
  sh.bias = -0.0004; sh.normalBias = 0.02; sh.radius = 1.5;
  const ctr = new THREE.Vector3(0, c.h / 2, c.d / 2);
  sun.target.position.copy(ctr); sun.position.copy(ctr).add(new THREE.Vector3(-0.72, 0.58, 0.38).normalize().multiplyScalar(R * 2));
  const cam = sh.camera; cam.left = -R; cam.right = R; cam.top = R; cam.bottom = -R; cam.near = 1; cam.far = R * 4; cam.updateProjectionMatrix();
  v.root.traverse(o => { if (o.isMesh && !o.material.transparent) { o.castShadow = !o.userData.noBounds; o.receiveShadow = true; } });
}
function mountTpl3D(keep) {
  const slot = $('#tpl3d-slot'); if (!slot) return;
  if (keep) slot.replaceWith(keep); else slot.id = 'tpl3d';
  const host = $('#tpl3d');
  if (!tplViewer) { tplViewer = new Viewer3D(host); viewers.push(tplViewer); }
  else if (tplViewer.host !== host && tplViewer.ok) { host.appendChild(tplViewer.renderer.domElement); tplViewer.host = host; new ResizeObserver(() => tplViewer.resize()).observe(host); }
  const v = tplViewer; if (!v.ok || !tplSampleArgs) return;
  const [r0, prevId] = tplSampleArgs;
  v.setBackground(cssVar('--paper')); v.clear();
  withRoom(r0, () => { const c = tplSample(prevId), m = cabinetMeshes(c); m.position.x = -c.w / 2; v.root.add(m);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(c.w + 40, c.d + 40), flat3(cssVar('--floor3d'))); fl.rotation.x = -Math.PI / 2; fl.position.set(0, -0.02, c.d / 2); fl.userData.noBounds = true; v.root.add(fl);
    tplLight(v, c);
    v.resize();
    // Frame it again when the cabinet or the size of the preview changes (the preview column is tall and narrow).
    const sz = host.clientWidth + 'x' + host.clientHeight;
    if (v.fittedFor !== prevId || v.fittedSz !== sz) { v.fittedFor = prevId; v.fittedSz = sz; v.look({ x: -0.8, y: 0.55, z: 1.4 }); if (v.cam.isPerspectiveCamera) { v.cam.position.lerp(v.controls.target, 0.28); v.controls.update(); } } });
  v.requestRender();
}
function renderTplTab() {
  // Like Mozaik, settings open on the room you are working in; Whole job sets what every room starts from.
  const scope = ui.tplScope === undefined || ui.tplScope === null ? curRoom() : ui.tplScope && roomById(ui.tplScope) ? roomById(ui.tplScope) : null, cat = TPL_CATS.find(c => c[0] === ui.tplCat) || TPL_CATS[0], d = S.job.defaults;
  // The preview is built with the picks being edited: this room's, or the job's alone (no room's own picks on top).
  const r0 = scope || jobScopeRoom();
  const tile = k => {
    // 0.64.552: the job's appliques on doors and panels (decor.js decorAplTile).
    if (k === 'apl') return typeof decorAplTile === 'function' ? decorAplTile() : '';
    // 0.64.288: the job's door library. Picking one swaps every door style to that library's closest (doorSwapMap): styles only.
    if (k === 'doorLib') {
      const cur = jobDoorLib(), n = l => S.doorStyles.filter(x => doorLibOf(x) === l).length, sw = Object.keys(S.job.doorSwap || {}).length;
      const dt = doorTpl(scope ? roomSet('doorT', scope) : d.doorT);
      return `<div class="tpltile"><div class="tt-h">Door library</div><div class="tt-pic">${stylePic(doorSwapId(dt.door), false, typeof txqColor === 'function' ? txqColor('doorT', scope ? scope.id : '') : '')}</div>
        <select data-act-change="door-lib-swap" aria-label="Door library for this job"><option value=""${cur ? '' : ' selected'}>All libraries (no swap)</option>${doorLibs().map(l => `<option value="${esc(l)}"${l === cur ? ' selected' : ''}>${esc(l)} (${n(l)} styles)</option>`).join('')}</select>
        <div class="tt-f"><span class="tt-in">${sw ? `${sw} style${sw === 1 ? '' : 's'} swapped to ${esc(cur)}, whole job` : 'Swaps door styles only, whole job'}</span><button class="linkbtn" data-act="tab" data-id="doors">Door designer</button></div></div>`;
    }
    if (k.startsWith('dt.')) {
      const f = k.slice(3), [label, blank0] = TPL_DT[f], dt = doorTpl(scope ? roomSet('doorT', scope) : d.doorT), v = dt[f] || '';
      const eff = v || (f === 'wallDoor' ? dt.door : dt.drawer);
      /* 0.64.379 (Ayden 2026-12-13, Argil (2): "I swapped it to 5 piece shaker and it still shows slabs on the top drawer
         fronts"): a slot with no style of its own (Wall door "Same as base door", Top drawer front, Bottom drawer front) is
         shown as what it really gets, and a pick on it gives the SLOT its own style. Before, with a job Door style pick on,
         the tile took the style it falls back to (the mid drawer fronts' Routed shaker, swapped to 5-piece shaker), showed
         that, and a pick swapped that style for the whole job: the shop's slab top drawer rule (slabTopDrawer) still made the
         top drawers slabs while the tile said 5-piece shaker. A blank Top drawer front means the shop rule: a slab when
         Settings › Shop has it on, else the mid drawer fronts. */
      // 0.64.380 ("just what i select"): no shop slab top drawer any more, so a blank Top drawer front is the mid drawer fronts.
      const shopSlab = false, blank = blank0, picDs = doorSwapId(eff);
      // 0.64.288: with a door library swap on, the tile shows and picks the swapped style (S.job.doorSwap), not the template's.
      const lib = jobDoorLib(), sw = (S.job.doorSwap || {})[eff] ? doorSwapId(eff) : '';
      const slabOf = x => ({ ...DOOR_DEFAULTS, ...x }).type === 'slab';
      if (v && sw || (v && lib && lib !== DOOR_MAIN_LIB && eff && doorLibOf(doorStyle(eff)) !== lib && S.doorStyles.some(x => doorLibOf(x) === lib && slabOf(x) === slabOf(doorStyle(eff))))) {
        const opts = S.doorStyles.filter(x => doorLibOf(x) === lib || x.id === eff);
        return `<div class="tpltile own"><div class="tt-h">${label}</div><div class="tt-pic">${stylePic(sw || eff, /drawer|false/i.test(f), typeof txqColor === 'function' ? txqColor('doorT', scope ? scope.id : '') : '')}</div><select data-act-change="door-swap-slot" data-from="${esc(eff)}" aria-label="${esc(label)}">${opts.map(x => `<option value="${esc(x.id)}"${x.id === (sw || eff) ? ' selected' : ''}>${esc(x.id === eff ? x.name + ' (no swap)' : x.name)}</option>`).join('')}</select>
          <div class="tt-f"><span class="tt-own">${esc(lib)} swap</span><span class="tt-in">for ${esc(doorStyle(eff).name)}, whole job</span></div></div>`;
      }
      return `<div class="tpltile"><div class="tt-h">${label}</div><div class="tt-pic">${stylePic(picDs, /drawer|false/i.test(f), typeof txqColor === 'function' ? txqColor('doorT', scope ? scope.id : '') : '')}</div>${ctl('dtpl:' + dt.id, f, v, 'select', { options: [...(blank ? [{ v: '', l: blank }] : []), ...doorStyleOpts()], label })}
        <div class="tt-f"><span class="tt-in">in ${esc(dt.name)}${!v && doorSwapId(eff) !== eff && !shopSlab ? ', ' + esc(doorStyle(doorSwapId(eff)).name) + ' (job swap)' : ''}</span><button class="linkbtn" data-act="tab" data-id="doors">Door designer</button></div></div>`;
    }
    if (TPL_PAINT[k]) {
      const [label, surf] = TPL_PAINT[k], col = (typeof txqColor === 'function' && txqColor(k, scope ? scope.id : '')) || (surf === 'ceiling' ? '#f2f0ec' : '#eceae5');
      const own = scope && (scope.tex || {})[surf];
      return `<div class="tpltile${own ? ' own' : ''}"><div class="tt-h">${label}</div><div class="tt-pic">${tplPic(k, '', col)}</div>${txqBtn(k, scope ? scope.id : '')}
        <div class="tt-f">${own ? '<span class="tt-own">This room</span>' : ''}<span class="tt-in">Look only</span></div></div>`;
    }
    if (k === 'wallFin') {
      const own = scope && scope.wallFin;
      const sel = scope ? ctl('room:' + scope.id, 'wallFin', scope.wallFin || '', 'select', { options: [{ v: '', l: 'Same as job (' + WALL_FINS.find(f => f[0] === (S.job.wallFin || 'smooth'))[1] + ')' }, ...WALL_FINS.map(([v, l]) => ({ v, l }))], label: 'Drywall finish for ' + scope.name })
        : ctl('job', 'wallFin', S.job.wallFin || 'smooth', 'select', { options: WALL_FINS.map(([v, l]) => ({ v, l })), label: 'Drywall finish' });
      return `<div class="tpltile${own ? ' own' : ''}"><div class="tt-h">Drywall finish</div><div class="tt-pic">${tplPic(k, wallFinOf(scope || null))}</div>${sel}
        <div class="tt-f">${own ? '<span class="tt-own">This room</span>' : ''}<span class="tt-in">Shows in Realistic 3D</span></div></div>`;
    }
    if (k === 'roomDet') {
      const own = scope && scope.roomDet, lbl = v => (ROOM_DETS.find(f => f[0] === v) || ROOM_DETS[0])[1];
      const sel = scope ? ctl('room:' + scope.id, 'roomDet', scope.roomDet || '', 'select', { options: [{ v: '', l: 'Same as job (' + lbl(S.job.roomDet || 'off') + ')' }, ...ROOM_DETS.map(([v, l]) => ({ v, l }))], label: 'Room details for ' + scope.name })
        : ctl('job', 'roomDet', S.job.roomDet || 'off', 'select', { options: ROOM_DETS.map(([v, l]) => ({ v, l })), label: 'Room details' });
      return `<div class="tpltile${own ? ' own' : ''}"><div class="tt-h">Room details</div><div class="tt-pic">${tplPic(k, roomDetOf(scope || null))}</div>${sel}
        <div class="tt-f">${own ? '<span class="tt-own">This room</span>' : ''}<span class="tt-in">Realistic 3D and Blender, not priced</span></div></div>`;
    }
    if (TPL_WALL[k]) {
      const own = scope && scope[k] !== undefined && scope[k] !== S.job[k];
      return `<div class="tpltile${own ? ' own' : ''}"><div class="tt-h">${TPL_WALL[k]}</div><div class="tt-pic">${tplPic(k)}</div>${scope ? ctl('room:' + scope.id, k, scope[k] ?? S.job[k], 'len', { label: TPL_WALL[k] }) : ctl('job', k, S.job[k], 'len', { label: TPL_WALL[k] })}${own ? '<span class="tt-own">This room</span>' : ''}</div>`;
    }
    // 0.64.346 (Ayden 2026-12-11: "put it in tops and molding as well so i can access it and change it for the whole
    // job"): the molding stack, the same tier list a run's editor shows (moldgrips.js mgTsHTML), for the job or this room.
    if (k === 'trimStyle') return typeof trimTile === 'function' ? trimTile(scope) : '';
    if (k === 'moldStack') {
      if (typeof mgTsHTML !== 'function') return '';
      const sc = scope ? 'room:' + scope.id : 'job', T = mgTs(sc), own = !!(scope && T && (T.own || moldStack(scope).ownUp));
      const nOwn = (scope ? [scope] : S.rooms).reduce((n, r) => n + r.cabinets.filter(c => Array.isArray(c.moldTiers)).length, 0);
      return `<div class="tpltile tt-wide${own ? ' own' : ''}"><div class="tt-h">Molding tiers <span class="muted">moldings stacked one on the other, bottom to top</span></div>${mgTsHTML(sc)}
        <div class="tt-f">${own ? '<span class="tt-own">This room</span>' : ''}<span class="tt-in">${nOwn ? `${nOwn} cabinet${nOwn === 1 ? ' has its' : 's have their'} own tiers from a molding run; a change here makes ${nOwn === 1 ? 'it' : 'them'} follow ${scope ? 'the room' : 'the job'}.` : `Every crown run ${scope ? 'in ' + esc(scope.name) : 'in the job'} stacks these. A run's own Tiers list (Molding panel) changes just that run.`}</span><button class="linkbtn" data-act="tab" data-id="moldings">Edit library</button></div></div>`;
    }
    // Drawer wood only matters (and only shows) when the drawer boxes are a solid wood template.
    if (k === 'drawerWood' && !woodTpl(drawerMatT(scope ? roomSet('drawerMatT', scope) : d.drawerMatT))) return '';
    // Door joints only show when the doors are bought (buyout) and have a frame.
    if (k === 'doorJoint' && !buyFramedT(scope ? roomSet('doorT', scope) : d.doorT)) return '';
    // 0.64.292 (Ayden 2026-12-08: "the template should just have the door styles that way i can just swap them"): the Door
    // template tile is a list of door styles (the job's door library, or all). One pick is the style of EVERY front in the job,
    // doors, drawer fronts and false fronts, slab or framed alike, so a slab template can't sit under a shaker pick. Only the style
    // swaps (S.job.doorSwap, doorSwapAll): pulls, materials, finish and looks stay; prices follow the style picked.
    if (k === 'doorT') {
      const dt = doorTpl(scope ? roomSet('doorT', scope) : d.doorT), lib = jobDoorLib(), slots = doorTplSlotIds();
      const tos = new Set(slots.map(doorSwapId)), cur = tos.size === 1 ? [...tos][0] : '';
      const pool = lib && lib !== DOOR_MAIN_LIB && S.doorStyles.some(x => doorLibOf(x) === lib) ? S.doorStyles.filter(x => doorLibOf(x) === lib || x.id === cur) : doorPickList(S.doorStyles, cur ? [cur] : []);
      const lc = typeof txqColor === 'function' ? txqColor('doorT', scope ? scope.id : '') : '';
      return `<div class="tpltile${S.job.doorSwap ? ' own' : ''}"><div class="tt-h">Door style</div><div class="tt-pic">${stylePic(cur || doorSwapId(dt.door), false, lc)}</div>
        <select data-act-change="door-swap-all" aria-label="Door style for every front"><option value=""${cur ? '' : ' selected'}>${cur ? 'Each front its own (' + esc(dt.name) + ')' : 'Mixed: ' + esc(dt.name)}</option>${pool.map(x => `<option value="${esc(x.id)}"${x.id === cur ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>${typeof txqBtn === 'function' ? txqBtn(k, scope ? scope.id : '') : ''}
        <div class="tt-f"><span class="tt-in">Every door and drawer front, whole job</span><button class="linkbtn" data-act="tab" data-id="doors">Door designer</button></div></div>`;
    }
    const sd = SETTINGS.find(x => x.k === k), list = sd.list(scope);
    const v = scope ? (scope.settings || {})[k] || '' : d[k] || '', eff0 = scope ? roomSet(k, scope) : d[k] || '';
    const eff = k === 'drawerWood' && !eff0 ? drawerMatT(scope ? roomSet('drawerMatT', scope) : d.drawerMatT).sides : eff0;
    const lc = typeof txqColor === 'function' ? txqColor(k, scope ? scope.id : '') : '';
    const pic = k === 'pull' && !eff ? tplPic('pull', doorTpl(scope ? roomSet('doorT', scope) : d.doorT).pull, lc) : tplPic(k, eff, lc);
    const qa = k === 'drawerWood' ? woodOtherOpt() : typeof qmOpt === 'function' ? qmOpt(k) : [];
    const sel = scope ? ctl('rset:' + scope.id, k, v, 'select', { options: [...setOpts(k, list), ...qa], label: sd.label + ' for ' + scope.name })
      : ctl('jobd', k, v, 'select', { options: [...(sd.blank ? [{ v: '', l: sd.blank }, ...list] : list), ...qa], label: sd.label });
    return `<div class="tpltile${scope && v ? ' own' : ''}"><div class="tt-h">${sd.label.replace(' (edgebanding)', '')}</div><div class="tt-pic">${pic}</div>${sel}${typeof txqBtn === 'function' ? txqBtn(k, scope ? scope.id : '') : ''}
      <div class="tt-f">${scope && v ? '<span class="tt-own">This room</span>' : ''}<button class="linkbtn" data-act="tab" data-id="${sd.tab}">Edit library</button></div></div>`;
  };
  const lib = S.library.filter(l => l.cat !== 'Shape'), prevId = lib.some(l => l.id === ui.tplPrev) ? ui.tplPrev : (libItem('b-1d1dr') ? 'b-1d1dr' : (lib[0] || {}).id);
  const is3d = ui.tpl3d !== false;
  tplSampleArgs = [r0, prevId];
  const preview = is3d ? '<div id="tpl3d-slot"></div>' : withRoom(r0, () => frontPreviewSVG(tplSample(prevId), 360, 0, false));
  const own = scope ? Object.values(scope.settings || {}).filter(Boolean).length : 0;
  const cabOwn = scope ? scope.cabinets.reduce((n, c) => n + SETTING_FIELDS.filter(k => c[k]).length, 0) : 0;
  const foot = `<div class="tplfoot${(scope ? own || cabOwn : S.rooms.some(r => Object.values(r.settings || {}).some(Boolean))) ? '' : ' helponly'}">${scope ? `${own ? `${own} pick${own === 1 ? '' : 's'} in ${esc(scope.name)} differ from the job. <button class="linkbtn" data-act="set-room-job" data-id="${scope.id}">Use the job picks</button>` : `${esc(scope.name)} uses the job picks. Change a tile to give this room its own.`}${cabOwn ? ` · ${cabOwn} pick${cabOwn === 1 ? '' : 's'} on single cabinets. <button class="linkbtn" data-act="set-room-follow" data-id="${scope.id}">Make cabinets follow the room</button>` : ''}`
        : `These picks are for every room. Pick a room above to give it its own.${S.rooms.some(r => Object.values(r.settings || {}).some(Boolean)) ? ' <button class="linkbtn" data-act="set-job-all">Make every room follow the job</button>' : ''}`}</div>`;
  // The parts of the Settings screen that belong to these picks: the sample cabinet on the left, who the picks are for, and the tiles.
  return {
    prev: `<aside class="setx-prev"><div class="setx-pic${is3d ? ' is3d' : ''}">${preview}</div>
      <div class="setx-prevbar"><select data-act-change="tpl-prev" aria-label="Preview cabinet">${lib.map(l => `<option value="${l.id}"${l.id === prevId ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select>
      <div class="seg" role="group" aria-label="Preview">${[['3d', '3D'], ['2d', 'Front']].map(([k, l]) => `<button data-act="tpl-3d" data-id="${k}" aria-pressed="${(k === '3d') === is3d}">${l}</button>`).join('')}</div></div>
      <div class="note">Shown with ${scope ? esc(scope.name) + "'s" : 'the job'} picks.</div></aside>`,
    scope: `<label class="setx-for"><span>Settings for</span><select data-act-change="tpl-scope" aria-label="Settings for">${[['', 'Whole job'], ...S.rooms.map(r => [r.id, r.name])].map(([id, l]) => `<option value="${id}"${(scope ? scope.id : '') === id ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      ${scope ? `<button class="btn${ui.roomNotes ? ' primary' : ''}" data-act="room-notes">${icon('list')}Room notes</button>` : ''}`,
    notes: scope && ui.roomNotes ? `<label class="f wide roomnotes"><span>Notes for ${esc(scope.name)}</span><textarea data-obj="room:${scope.id}" data-field="notes" data-type="text" rows="3" aria-label="Room notes">${esc(scope.notes || '')}</textarea></label>` : '',
    body: `<div class="tplgrid">${cat[2].map(tile).join('')}</div>${cat[0] === 'fronts' ? `<div class="note tplnote">Base door, wall door and drawer front tiles change the door template itself, so every room using it changes too.</div>` : ''}${foot}`,
  };
}
// Job dashboard: one row per room, a tab per group of settings, like Mozaik's. Picks left on "Job" follow the whole job.
function renderDash() {
  const cat = TPL_CATS.find(c => c[0] === ui.dashCat) || TPL_CATS[0], n = S.rooms.length;
  const cell = (r, k) => {
    if (TPL_WALL[k]) return ctl('room:' + r.id, k, r[k] ?? S.job[k], 'len', { label: TPL_WALL[k] + ' for ' + r.name });
    const sd = SETTINGS.find(x => x.k === k), v = (r.settings || {})[k] || '';
    return `<div class="setcell${v ? ' own' : ''}">${settingPreview(k, roomSet(k, r))}${ctl('rset:' + r.id, k, v, 'select', { options: [...setOpts(k, sd.list(r)), ...(k === 'drawerWood' ? woodOtherOpt() : typeof qmOpt === 'function' ? qmOpt(k) : [])], label: sd.label + ' for ' + r.name })}</div>`;
  };
  const label = k => TPL_WALL[k] || SETTINGS.find(x => x.k === k).label.replace(' (edgebanding)', '');
  // Only room-level picks get a column: the Door library tile (doorLib) is whole-job, not a SETTINGS row.
  const keys = dtKeys(cat[2]).filter(k => TPL_WALL[k] || SETTINGS.some(x => x.k === k));
  return `<div class="card dashcard"><div class="cardhead"><h3>${icon('home')}Rooms in this job</h3><div class="row-actions"><button class="btn" data-act="dash-csv">${icon('download')}Export</button><button class="btn primary" data-act="room-add">${icon('plus')}Add room</button></div></div>
    <div class="subtabs dashcats" role="tablist">${TPL_CATS.map(([id, l]) => `<button role="tab" data-act="dash-cat" data-id="${id}" aria-selected="${cat[0] === id}">${l}</button>`).join('')}</div>
    <div class="tscroll"><table class="t dashtable"><thead><tr><th></th><th>Room</th><th class="r" title="How many of this room: drawn once, priced and cut this many times">How many</th><th title="Priced on its own, apart from the bid total">Addition</th><th class="r">Cabinets</th>${keys.map(k => `<th>${label(k)}</th>`).join('')}<th></th></tr></thead><tbody>
    ${S.rooms.map((r, i) => `<tr class="${r.id === S.roomId ? 'on' : ''}"><td class="mv"><button class="btn sm iconbtn" data-act="room-move" data-id="${r.id}:-1" title="Move up" aria-label="Move ${esc(r.name)} up"${i ? '' : ' disabled'}>↑</button><button class="btn sm iconbtn" data-act="room-move" data-id="${r.id}:1" title="Move down" aria-label="Move ${esc(r.name)} down"${i < n - 1 ? '' : ' disabled'}>↓</button></td>
      <td style="min-width:150px">${ctl('room:' + r.id, 'name', r.name, 'text', { label: 'Room name' })}</td><td style="width:70px">${ctl('room:' + r.id, 'count', roomN(r), 'int', { label: 'How many of ' + r.name })}</td><td style="text-align:center">${ctl('room:' + r.id, 'add', !!r.add, 'bool', { label: 'Addition: ' + r.name })}</td><td class="n">${r.cabinets.length}</td>
      ${keys.map(k => `<td style="min-width:${TPL_WALL[k] ? 100 : 190}px">${cell(r, k)}</td>`).join('')}
      <td><div class="row-actions nowrap"><button class="btn sm primary" data-act="room-open" data-id="${r.id}">Open</button><button class="btn sm" data-act="room-dup" data-id="${r.id}" title="Duplicate room">${icon('copy')}Copy</button><button class="btn sm danger" data-act="room-del" data-id="${r.id}" title="Delete room" aria-label="Delete room"${n < 2 ? ' disabled' : ''}>${icon('trash')}</button></div></td></tr>`).join('')}
    </tbody></table></div><div class="cardbody"><div class="note">Outlined picks are the room's own. "Job ·" picks follow Templates and hardware.</div></div></div>`;
}
// Every room's picks, by name, for a spreadsheet.
function dashCSV() {
  const ks = dtKeys(TPL_CATS.flatMap(c => c[2])).filter(k => TPL_WALL[k] || SETTINGS.some(x => x.k === k));
  const name = (k, r) => { if (TPL_WALL[k]) return fmtLen(r[k] ?? S.job[k]); const sd = SETTINGS.find(x => x.k === k), id = roomSet(k, r); return ((sd.list(r).find(o => o.v === id) || {}).l) || (k === 'pull' ? 'From door template' : sd.blank || ''); };
  const rows = [['Room', 'Addition', 'Cabinets', ...ks.map(k => TPL_WALL[k] || SETTINGS.find(x => x.k === k).label)], ...S.rooms.map(r => [r.name, r.add ? 'Yes' : '', r.cabinets.length, ...ks.map(k => name(k, r))])];
  return rows.map(r => r.map(csvq).join(',')).join('\n');
}
function renderSettings() {
  const rooms = S.rooms;
  if (ui.setRoom && !roomById(ui.setRoom)) ui.setRoom = null;
  const head = `<tr><th>Setting</th><th class="jobcol">Whole job</th>${rooms.map(r => `<th class="${r.id === ui.setRoom ? 'hl' : ''}">${esc(r.name)}${r.id === S.roomId ? ' <span class="chip cab">Open</span>' : ''}</th>`).join('')}</tr>`;
  const pRow = pd => {
    const jv = S.job.params[pd.k];
    const shown = v => pd.type === 'len' ? fmtLen(v) : v;
    return `<tr><td>${pd.label}</td><td class="jobcol">${pd.type === 'select' ? ctl('jobp', pd.k, jv, 'select', { options: pd.options, label: pd.label }) : ctl('jobp', pd.k, jv, pd.type, { label: pd.label })}</td>
      ${rooms.map(r => { const own = has(r.params, pd.k); return `<td class="${own ? 'own' : ''}${r.id === ui.setRoom ? ' hl' : ''}">${pd.type === 'select'
        ? ctl('roomp:' + r.id, pd.k, own ? r.params[pd.k] : '', 'select', { options: [{ v: '', l: 'Job: ' + ((pd.options.find(o => (o.v ?? o) === (jv ?? '')) || {}).l || jv) }, ...pd.options.filter(o => (o.v ?? o) !== '')], label: pd.label + ' for ' + r.name })
        : ctl('roomp:' + r.id, pd.k, own ? r.params[pd.k] : '', pd.type, { label: pd.label + ' for ' + r.name, ph: 'Job ' + shown(jv), blank: true })}</td>`; }).join('')}</tr>`;
  };
  const pRows = paramGroups(PARAM_DEFS).map(([g, gl, ds]) => pgroupRow(g, gl, rooms.length + 2, ds.length) + (paramShut(g) ? '' : ds.map(pRow).join(''))).join('');
  // One row of tabs like Mozaik's settings: the picture-tile groups first, then the rest.
  const tabsS = [...TPL_CATS.map(([k, l]) => ['cat:' + k, l]), ['params', 'Construction'], ['rooms', 'Rooms'], ['vars', 'Variables'], ['look', 'Look and feel'], ['company', 'Company'], ...(typeof shopSetHtml === 'function' ? [['shop', 'Product rules']] : [])];
  if (!ui.setTab || ui.setTab === 'templates') ui.setTab = 'templates';
  const st = ui.setTab, cur = st === 'templates' ? 'cat:' + ((TPL_CATS.find(c => c[0] === ui.tplCat) || TPL_CATS[0])[0]) : st;
  const tp = st === 'templates' || st === 'params' ? renderTplTab() : null;
  const body = st === 'rooms' ? renderDash()
    : st === 'templates' ? tp.body
    : st === 'vars' ? renderVars() + (typeof fxVarsExtra === 'function' ? fxVarsExtra() : '')
    : st === 'look' ? renderLook()
    : st === 'company' && typeof companyCard === 'function' ? companyCard()
    : st === 'shop' && typeof shopSetHtml === 'function' ? shopSetHtml()
    : (typeof methodsBox === 'function' ? methodsBox() : '') + `<div class="card"><div class="cardhead"><h3>${icon('sliders')}Construction parameters</h3><span class="note">Leave a room cell blank to use the job value. Library templates and single cabinets can still override.</span></div>
    <div class="tscroll"><table class="t settable"><thead>${head}</thead><tbody>${pRows}</tbody></table></div></div>`;
  const keep3d = $('#tpl3d');
  $('#tab-settings').innerHTML = `<div class="setx${tp ? '' : ' noprev'}">
    ${tp ? tp.prev : ''}
    <section class="setx-main">
      <div class="setx-top">${st === 'templates' ? tp.scope : '<h2>Settings</h2>'}<div class="setx-r">${matSetPick()}</div></div>
      ${st === 'templates' ? tp.notes : ''}
      <div class="setx-tabs" role="tablist">${tabsS.map(([k, l]) => `<button role="tab" data-act="${k.startsWith('cat:') ? 'set-cat' : 'set-tab'}" data-id="${k.replace('cat:', '')}" aria-selected="${cur === k}">${l}</button>`).join('')}</div>
      <div class="setx-body">${body}</div>
    </section></div>`;
  if (tp && ui.tpl3d !== false) requestAnimationFrame(() => mountTpl3D(keep3d));
}
// 0.64.288: pick the job's door library and swap its door styles to it (doorSwapMap in core.js). Undo puts them back.
function applyDoorLib(v) {
  let n = 0;
  mutate(() => { if (v) S.job.doorLib = v; else delete S.job.doorLib;
    const m = doorSwapMap(v); n = Object.keys(m).length; if (n) S.job.doorSwap = m; else delete S.job.doorSwap; });
  flash(!v ? 'Every door library shows; door styles are the templates\' own.' : n ? `Door styles swapped to the ${v} library's closest (${n}). Materials, finishes and pulls stay. Undo puts them back.` : `This job now uses the ${v} door library.`);
}
// Every door style the job's door templates use (doors, wall doors, drawer fronts, false fronts).
function doorTplSlotIds() {
  const ids = new Set(); S.doorTemplates.forEach(t => ['door', 'wallDoor', 'drawerTop', 'drawer', 'drawerBot', 'falseFront'].forEach(f => t[f] && S.doorStyles.some(x => x.id === t[f]) && ids.add(t[f])));
  return [...ids];
}
// 0.64.292: one door style for every front in the job (blank = each front back to its template's own). Undo puts it back.
function doorSwapAll(to) {
  mutate(() => { const m = {}; if (to) doorTplSlotIds().forEach(id => { if (id !== to) m[id] = to; });
    if (Object.keys(m).length) S.job.doorSwap = m; else delete S.job.doorSwap; });
  flash(to ? `Every door and drawer front is now ${doorStyle(to).name}. Pulls, materials and finish stay. Undo puts them back.` : 'Every front is back to its door template\'s own style.');
}
document.addEventListener('change', e => {
  const ms = e.target.closest('[data-act-change="mat-set"]'); if (ms) { applyMatSet(ms.value); return; }
  const dl = e.target.closest('[data-act-change="door-lib-swap"]'); if (dl) { applyDoorLib(dl.value); return; }
  const ds = e.target.closest('[data-act-change="door-swap-slot"]');
  if (ds) { const from = ds.dataset.from, to = ds.value; mutate(() => { const m = { ...(S.job.doorSwap || {}) }; if (!to || to === from) delete m[from]; else m[from] = to; if (Object.keys(m).length) S.job.doorSwap = m; else delete S.job.doorSwap; }); return; }
  const da = e.target.closest('[data-act-change="door-swap-all"]'); if (da) { doorSwapAll(da.value); return; }
  const sc = e.target.closest('[data-act-change="tpl-scope"]'); if (sc) { ui.tplScope = sc.value || ''; renderSettings(); return; }
  const el = e.target.closest('[data-act-change="tpl-prev"]'); if (!el) return;
  ui.tplPrev = el.value; renderSettings();
});
