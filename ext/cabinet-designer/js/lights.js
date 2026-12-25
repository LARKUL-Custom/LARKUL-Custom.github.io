/* ---------- Lights: LED strips on cabinets and ceiling lights, per room ---------- */
// A strip is { kind: 'strip', cab, where, temp } and runs the cabinet's width; a ceiling light is
// { kind: 'ceiling', x, y, style, temp } at a plan point, hung from the tallest wall height.
// 0.64.204: Soft white (3000K) and Daylight added, Kelvin shown; any other color is a '#rrggbb' (Custom color).
const LIGHT_TEMPS = [{ v: 'warm', l: 'Warm white (2700K)', c: '#ffc97a' }, { v: 'soft', l: 'Soft white (3000K)', c: '#ffdaa6' }, { v: 'neutral', l: 'Neutral white (3500K)', c: '#fff1dc' }, { v: 'cool', l: 'Cool white (4000K)', c: '#e8f1ff' }, { v: 'day', l: 'Daylight (5000K)', c: '#dbe8ff' }];
const STRIP_SPOTS = [{ v: 'under', l: 'Under the cabinet' }, { v: 'top', l: 'On top (up light)' }, { v: 'inside', l: 'Inside, under the top' }, { v: 'toe', l: 'Toe kick' }];
// 0.64.508 (Ayden 2026-12-17, Covered Bridge bath ID-4.3: "exhaust fan"): a ceiling exhaust fan, placed like a light (a
// white grille flush with the ceiling, on the plan a square with an X), but it gives no light.
const CEIL_STYLES = [{ v: 'can', l: 'Recessed can' }, { v: 'flush', l: 'Flush mount' }, { v: 'pendant', l: 'Pendant' }, { v: 'model', l: 'Hanging model' }, { v: 'fan', l: 'Exhaust fan (no light)' }];
const isFan = l => !!l && l.kind === 'ceiling' && l.style === 'fan';
// 0.64.461: a ceiling light drawn with a real model (a linear pendant, a chandelier): l.model (a name in STD_LIGHT_MODELS),
// l.w its length (the model stretches along it; blank = the model's own), l.rot turn in plan (degrees), l.drop ceiling to
// its bottom (blank = the model's own height). Shown at its spot in plan, 3D, Walk and print; it lights from its bottom.
const LIGHT_MODEL0 = 'Light_Pendant 1';
const lightModelOpts = () => (typeof STD_LIGHT_MODELS !== 'undefined' ? STD_LIGHT_MODELS : []).map(n => ({ v: n, l: n.replace(/^Light_/, '').replace(/_/g, ' ') }));
function lightModelBox(l) {
  const key = 'std:' + (l.model || LIGHT_MODEL0); if (typeof modelLoad === 'function') modelLoad(key);
  const sz = (typeof modelSize === 'function' && modelSize(key)) || [12, 12, 24];
  // 0.64.463: a round model (a globe, a chandelier) keeps round when its Length is set: its depth follows; a long one
  // (a linear pendant) only stretches along its length.
  const w = +l.w > 0 ? +l.w : sz[0], round = Math.abs(sz[0] - sz[1]) < 0.1 * Math.max(sz[0], sz[1]), d = round ? sz[1] * w / (sz[0] || 1) : sz[1], h = +l.drop > 0 ? +l.drop : sz[2];
  return { key, w, d, h };
}
/* 0.64.370 (Ayden 2026-12-12: "adjust the light to be 100% and go neutral light as a baseline"): the baseline is
   Strength 100% and Color Neutral white, for every view (Realistic, Walk, walk files, Photo render, Blender all read
   LIGHT_K0 / LIGHT_TEMP0 through lightK / lightTemp / lightTempOf). A light keeps a color of its own (l.temp) only when
   one was picked for it in List; otherwise it follows its room's Color (room.ceilTemp / stripTemp), and a room with no
   Color is at LIGHT_TEMP0. Lights made before this stored the old default 'warm' on every light: core.js (light100)
   moves those once, a room whose Color was set by hand keeps it. */
const LIGHT_TEMP0 = 'neutral';
const lightColor = t => /^#[0-9a-f]{6}$/i.test(t || '') ? t : (LIGHT_TEMPS.find(x => x.v === t) || LIGHT_TEMPS.find(x => x.v === LIGHT_TEMP0)).c;
/* Strength and color for the room's lights (0.64.204, Ayden 2026-12-04: "i think i need a light strength and color put
   into the lights tab"). Each box of the Lights tab (Ceiling lights, LED strips) has a Strength (percent of the usual,
   0 to 300) and a Color. Strength is the room's (room.ceilK, room.stripK), multiplies every lamp of that kind in
   Realistic, Walk, walk files, Photo render and Blender, and dims the glowing trims under 100%. Color sets every light
   of that kind in the room at once (each light's own Color in List still changes one) and is what new and automatic
   lights get (room.ceilTemp, room.stripTemp). */
const LT_KIND = { ceiling: { k: 'ceilK', t: 'ceilTemp' }, strip: { k: 'stripK', t: 'stripTemp' } };
// A room with no Strength set is at LIGHT_K0, and Reset lighting goes back to it. 0.64.216 made it 70% (Ayden
// 2026-12-04); 0.64.370 made it 100% (Ayden 2026-12-12). Rooms with their own Strength keep it.
const LIGHT_K0 = 1;
function lightK(kind) { const r = typeof curRoom === 'function' && curRoom(), v = r && r[LT_KIND[kind].k]; return v === undefined || v === null || v === '' || !isFinite(+v) ? LIGHT_K0 : Math.max(0, Math.min(3, +v)); }
function lightTemp(kind) { const r = typeof curRoom === 'function' && curRoom(); return (r && r[LT_KIND[kind].t]) || LIGHT_TEMP0; }
// The color one light shines: its own pick from List, else its room's Color.
function lightTempOf(l) { return (l && l.temp) || lightTemp(l && l.kind === 'strip' ? 'strip' : 'ceiling'); }
// The glowing trim or bulb: as bright as ever at the default Strength and over, greyer below it (off-looking at 0).
function glowCol(col, K) { K = K / LIGHT_K0; if (K >= 1) return col; return '#' + new THREE.Color(col).lerp(new THREE.Color(0xd8d6d0), 0.85 * (1 - K)).multiplyScalar(0.55 + 0.45 * K).getHexString(); }
function setLightK(kind, pct) {
  const r = curRoom(); if (!r || !LT_KIND[kind]) return; const v = Math.max(0, Math.min(300, Math.round(+pct || 0))) / 100;
  if (Math.abs(lightK(kind) - v) < 0.001) return;
  mutate(() => { if (Math.abs(v - LIGHT_K0) < 0.001) delete r[LT_KIND[kind].k]; else r[LT_KIND[kind].k] = v; });
}
function setLightTemp(kind, t) {
  const r = curRoom(); if (!r || !LT_KIND[kind] || !t) return;
  mutate(() => { r[LT_KIND[kind].t] = t; (S.lights || []).forEach(l => { if (l.kind === kind) delete l.temp; }); });
  const n = roomLights().filter(l => l.kind === kind).length;
  flash(`${kind === 'strip' ? 'LED strips' : 'Ceiling lights'}: ${(LIGHT_TEMPS.find(x => x.v === t) || { l: 'custom color ' + t }).l}${n ? ` (${n} changed)` : ''}`);
}
function lightCtl(kind) {
  const K = Math.round(lightK(kind) * 100), t = lightTemp(kind), custom = /^#/.test(t), what = kind === 'strip' ? 'LED strips' : 'ceiling lights';
  return `<div class="lt-row lt-adj" data-ltkind="${kind}"><label class="lt-k" title="How bright the ${what} in this room are (${Math.round(LIGHT_K0 * 100)}% is the default). Realistic, Walk, walk files, Photo render and Blender.">${icon('sun')}<span>Strength</span><input type="range" class="lt-kr" min="0" max="300" step="10" value="${K}" aria-label="Strength of the ${what}"><output>${K}%</output></label>`
    + `<label class="lt-c" title="Color of every one of the ${what} in this room (each one's own color is in List)."><span>Color</span><select class="lt-ts" aria-label="Color of the ${what}">${LIGHT_TEMPS.map(o => `<option value="${o.v}"${o.v === t ? ' selected' : ''}>${o.l}</option>`).join('')}<option value="custom"${custom ? ' selected' : ''}>Custom color…</option></select>`
    + `<input type="color" class="lt-tc" value="${lightColor(t)}" aria-label="Custom color of the ${what}"${custom ? '' : ' hidden'}></label></div>`;
}
document.addEventListener('input', e => {
  const r = e.target.closest && e.target.closest('.lt-adj .lt-kr'); if (!r) return;
  const o = r.parentElement.querySelector('output'); if (o) o.textContent = r.value + '%';
});
document.addEventListener('change', e => {
  const box = e.target.closest && e.target.closest('.lt-adj'); if (!box) return; const kind = box.dataset.ltkind;
  if (e.target.classList.contains('lt-kr')) setLightK(kind, e.target.value);
  else if (e.target.classList.contains('lt-ts')) { if (e.target.value === 'custom') { const c = box.querySelector('.lt-tc'); if (c) { c.hidden = false; c.click(); } } else setLightTemp(kind, e.target.value); }
  else if (e.target.classList.contains('lt-tc')) setLightTemp(kind, e.target.value.toLowerCase());
});
const roomLights = () => S.lights || [];
const stripCab = l => l.kind === 'strip' && S.cabinets.find(c => c.id === l.cab);
const stripLen = c => Math.max(0, c.w - 2);
function ceilHeight() { return S.walls.length ? Math.max(...S.walls.map(w => w.height || 96)) : 96; }

/* ---------- Light groups: switches (0.64.464) ----------
   Ayden 2026-12-16: "would be cool if we could group lights into light groups so we can turn things on and off like
   real lights". Every light in a room is on one switch. With nothing picked a light is on its kind's switch: Cans
   (recessed cans, the automatic ones too), Ceiling lights (flush mounts), Pendants (pendants and hanging models), Wall
   lights (walllight fixtures, f.grp),
   Under-cabinet, Above cabinets, Inside cabinets and Toe kicks (LED strips by where they go). A switch can be renamed
   (e.g. Pendants -> Island pendant), new switches made, and any light moved onto another one (Lights tab > Switches,
   and the Switch column in List). Each switch is on or off per room (room.ltOff), saved with the job, so Realistic,
   Walk, walk files, Photo render and Blender all show the same; the job's Lights off still turns every light off.
   room.lightGroups = [{ id, name }]: made switches (id 'lg...') and renamed kind switches (id = the kind's key);
   light.grp = the switch a light was moved onto (none = its kind's).
   Switching never rebuilds the room: in 3D every lamp keeps its place (intensity 0, walkLights), so no look (shader)
   is built again (lightRig3). Lamps and glows carry userData.lg = '<room id>:<switch id>' and lgName. */
const LG_KINDS = [
  { k: 'cans', n: 'Cans', of: l => l.kind === 'ceiling' && (!l.style || l.style === 'can') },
  { k: 'flush', n: 'Ceiling lights', of: l => l.kind === 'ceiling' && l.style === 'flush' },
  { k: 'pendants', n: 'Pendants', of: l => l.kind === 'ceiling' && (l.style === 'pendant' || l.style === 'model') },
  // Wall lights (sconces, picture lights, vanity bars) are fixtures of kind walllight (0.64.463), not room lights: lightGroupOfFix.
  { k: 'walls', n: 'Wall lights', of: () => false },
  { k: 'under', n: 'Under-cabinet', of: l => l.kind === 'strip' && (l.where || 'under') === 'under' },
  { k: 'above', n: 'Above cabinets', of: l => l.kind === 'strip' && l.where === 'top' },
  { k: 'inside', n: 'Inside cabinets', of: l => l.kind === 'strip' && l.where === 'inside' },
  { k: 'toe', n: 'Toe kicks', of: l => l.kind === 'strip' && l.where === 'toe' },
];
const lgKindOf = l => (LG_KINDS.find(x => x.of(l)) || LG_KINDS[0]).k;
const lgRoom = r => r || (typeof curRoom === 'function' && curRoom()) || null;
// The switch a light is on: the one it was moved onto (while that switch is still there), else its kind's.
function lightGroupOf(l, r) {
  r = lgRoom(r); const g = l && l.grp;
  if (g && (LG_KINDS.some(x => x.k === g) || ((r && r.lightGroups) || []).some(x => x.id === g))) return g;
  return lgKindOf(l || {});
}
function lightGroupName(id, r) {
  r = lgRoom(r); const own = ((r && r.lightGroups) || []).find(x => x.id === id);
  return (own && own.name) || (LG_KINDS.find(x => x.k === id) || {}).n || 'Lights';
}
// A wall light's switch (fixture f.grp, picked in its item panel), else Wall lights.
function lightGroupOfFix(f, r) {
  r = lgRoom(r); const g = f && f.grp;
  if (g && (LG_KINDS.some(x => x.k === g) || ((r && r.lightGroups) || []).some(x => x.id === g))) return g;
  return 'walls';
}
const lightGroupIsOff = (id, r) => { r = lgRoom(r); return !!(r && r.ltOff && r.ltOff[id]); };
// The room's switches: the kinds it has lights of (Cans with only automatic cans too), then the ones made by hand.
function lightGroups(r) {
  r = lgRoom(r); if (!r) return [];
  const L = r === (typeof curRoom === 'function' && curRoom()) ? roomLights() : (r.lights || []);
  const n = {}; L.forEach(l => { const g = lightGroupOf(l, r); n[g] = (n[g] || 0) + 1; });
  const F = r === curRoom() && typeof fixtList === 'function' ? fixtList() : (r.fixtures || []);
  F.forEach(f => { if (f.kind === 'walllight') { const g = lightGroupOfFix(f, r); n[g] = (n[g] || 0) + 1; } });
  const pucks = r === curRoom() && !L.some(l => l.kind === 'ceiling') ? autoPucks().length : 0;
  if (pucks) n.cans = (n.cans || 0) + pucks;
  const out = LG_KINDS.filter(x => n[x.k]).map(x => ({ id: x.k, kind: true }));
  ((r.lightGroups) || []).forEach(x => { if (!LG_KINDS.some(k => k.k === x.id)) out.push({ id: x.id }); });
  return out.map(g => ({ ...g, name: lightGroupName(g.id, r), n: n[g.id] || 0, off: lightGroupIsOff(g.id, r), auto: g.id === 'cans' && pucks > 0 && !(n.cans - pucks) }));
}
// What the 3D lamps of a light are tagged with (in addLights3d).
function lgTag(o, gid) { const r = lgRoom(); if (!r || !o) return o; o.userData.lg = r.id + ':' + gid; o.userData.lgName = lightGroupName(gid, r); return o; }
// Every room's switched-off groups, for the 3D view (WALK.lgOff, read by walkLights in walk3d.js and walk files).
function lightGroupsSync() {
  if (typeof WALK !== 'object') return {};
  const off = {}; ((S && S.rooms) || []).forEach(r => Object.keys(r.ltOff || {}).forEach(k => { if (r.ltOff[k]) off[r.id + ':' + k] = true; }));
  WALK.lgOff = off; WALK.lgAway = lightAwaySync(); return off;
}
/* 0.64.477 (Ayden 2026-12-16, Covered Bridge: "lighting coming from other rooms in a joined house when they probably
   shouldnt be on unless i turn those on, allow me control over those lights in the light tab"): in a house of joined
   rooms, a room's lights are on while you're in it (the open room, or the room you walk into) and off seen from the
   other rooms, unless they're turned on from there (Lights tab > Other rooms: room.ltOn, saved with the job). Its own
   switches still say which of its lights those are. WALK.lgAway = { roomId: true } for every room left dark from
   elsewhere; walkLgIsOff (walk3d.js) turns its lamps and glows off while another room is the open one. No rebuild: the
   lamps stay in the scene at 0 (same as a switch), so moving from room to room builds no look again.
   0.64.708: in Walk a room you can see into is lit as its switches say (walk3d.js walkLgIsOff); this rule is the 3D view's. */
function lightAwaySync() {
  const away = {}; ((S && S.rooms) || []).forEach(r => { if (!r.ltOn) away[r.id] = true; });
  return away;
}
// The rooms joined to the open one that have lights (Lights tab > Other rooms), with their switches.
function lightOtherRooms() {
  if (typeof houseOf !== 'function') return [];
  return houseOf(S.roomId).filter(h => h.r.id !== S.roomId && !h.see).map(h => ({ r: h.r, on: !!h.r.ltOn, G: lightGroups(h.r) })).filter(x => x.G.length);
}
// Lights of another room on (or off) seen from this one. Undo brings it back.
function lightRoomOn(rid, on) {
  const r = (S.rooms || []).find(x => x.id === rid); if (!r) return;
  on = on === undefined ? !r.ltOn : !!on;
  if (typeof renderRoom === 'function') renderRoom.keep3d = true;
  mutate(() => { if (on) r.ltOn = true; else delete r.ltOn; });
  if (typeof roomViewer !== 'undefined') lightsApply3(roomViewer);
  flash(`${r.name || 'Room'} lights ${on ? 'on' : 'off'} from the other rooms`);
}
// The room's lights as switched, in the 3D view as it stands (no rebuild).
function lightsApply3(v) {
  lightGroupsSync();
  if (!v || !v.ok || !v.real || typeof walkLights !== 'function') return;
  const walking = typeof WALK === 'object' && WALK.on;
  if (!walking && v.steady) return;
  walkLights(v, walking ? !!WALK.dark : lightsOffNow()); v.requestRender();
}
// Flip one switch (key '<room id>:<switch id>', as the Walk bar has it, or a switch of the open room). Undo brings it back.
function lightGroupToggle(key, on) {
  const i = String(key).indexOf(':'), rid = i > 0 ? key.slice(0, i) : (curRoom() || {}).id, gid = i > 0 ? key.slice(i + 1) : key;
  const r = (S.rooms || []).find(x => x.id === rid) || curRoom(); if (!r) return;
  const off = on === undefined ? !lightGroupIsOff(gid, r) : !on;
  if (typeof renderRoom === 'function') renderRoom.keep3d = true;
  mutate(() => { const o = { ...(r.ltOff || {}) }; if (off) o[gid] = true; else delete o[gid]; if (Object.keys(o).length) r.ltOff = o; else delete r.ltOff; });
  if (typeof roomViewer !== 'undefined') lightsApply3(roomViewer);
  if (typeof walkGroupBtns === 'function') walkGroupBtns();
  flash(`${lightGroupName(gid, r)} ${off ? 'off' : 'on'}`);
}
function lightGroupsAll(on) {
  const r = curRoom(); if (!r) return; const G = lightGroups(r);
  if (typeof renderRoom === 'function') renderRoom.keep3d = true;
  mutate(() => { if (on) delete r.ltOff; else r.ltOff = Object.fromEntries(G.map(g => [g.id, true])); });
  if (typeof roomViewer !== 'undefined') lightsApply3(roomViewer);
  if (typeof walkGroupBtns === 'function') walkGroupBtns();
}
function lightGroupAdd() {
  const r = curRoom(); if (!r) return; const id = uid('lg'), n = (r.lightGroups || []).filter(x => !LG_KINDS.some(k => k.k === x.id)).length + 1;
  mutate(() => { r.lightGroups = [...(r.lightGroups || []), { id, name: 'Switch ' + n }]; });
  ui.lgEdit = true; render();
}
function lightGroupDel(id) {
  const r = curRoom(); if (!r) return;
  mutate(() => {
    r.lightGroups = (r.lightGroups || []).filter(x => x.id !== id); if (!r.lightGroups.length) delete r.lightGroups;
    if (r.ltOff) { delete r.ltOff[id]; if (!Object.keys(r.ltOff).length) delete r.ltOff; }
    (S.lights || []).forEach(l => { if (l.grp === id) delete l.grp; });
  });
}
// forms.js refs: lgrp:<switch id> (its name), lgpick:<light id> (the switch a light is on).
function lightGroupRef(id) {
  const r = curRoom(); if (!r) return null;
  return {
    get name() { return lightGroupName(id, r); },
    set name(v) {
      v = String(v || '').trim(); const L = [...(r.lightGroups || [])], i = L.findIndex(x => x.id === id), kind = LG_KINDS.find(x => x.k === id);
      if (kind && (!v || v === kind.n)) { if (i >= 0) L.splice(i, 1); } else if (v) { if (i >= 0) L[i] = { ...L[i], name: v }; else L.push({ id, name: v }); }
      if (L.length) r.lightGroups = L; else delete r.lightGroups;
    },
  };
}
function lightFixPickRef(id) {
  const f = (typeof fixtList === 'function' ? fixtList() : S.fixtures || []).find(x => x.id === id); if (!f) return null;
  return { get grp() { return lightGroupOfFix(f); }, set grp(v) { if (!v || v === 'walls') delete f.grp; else f.grp = v; } };
}
function lightPickRef(id) {
  const l = (S.lights || []).find(x => x.id === id); if (!l) return null;
  return { get grp() { return lightGroupOf(l); }, set grp(v) { if (!v || v === lgKindOf(l)) delete l.grp; else l.grp = v; } };
}
// Switch picks for a light: every kind switch and every made one.
function lightGroupOpts(r) {
  r = lgRoom(r);
  return [...LG_KINDS.map(x => ({ v: x.k, l: lightGroupName(x.k, r) })), ...((r && r.lightGroups) || []).filter(x => !LG_KINDS.some(k => k.k === x.id)).map(x => ({ v: x.id, l: x.name || 'Switch' }))];
}
// The Switches box of the Lights tab: one button per switch (lit = on), All on / All off, Edit to rename and make new.
function lightGroupsBox() {
  const r = curRoom(), G = lightGroups(r); if (!r) return '';
  const sw = G.map(g => `<button class="btn sm lt-sw${g.off ? '' : ' on'}" data-act="lg-toggle" data-id="${esc(g.id)}" aria-pressed="${!g.off}" title="${esc(g.name)}: ${g.off ? 'off, click to turn on' : 'on, click to turn off'} (${g.n} light${g.n === 1 ? '' : 's'}${g.auto ? ', automatic cans' : ''})">${icon('bulb')}${esc(g.name)}<span class="muted">${g.n}</span></button>`).join('');
  const edit = ui.lgEdit ? `<div class="tscroll lt-list"><table class="t gentab"><thead><tr><th>Switch</th><th class="r">Lights</th><th></th></tr></thead><tbody>${G.map(g => `<tr><td>${ctl('lgrp:' + g.id, 'name', g.name, 'text', { label: 'Switch name' })}</td><td class="n">${g.n}</td><td>${g.kind ? '' : `<button class="btn sm danger" data-act="lg-del" data-id="${esc(g.id)}" aria-label="Delete switch ${esc(g.name)}" title="Delete this switch (its lights go back on their kind's switch)">${icon('trash')}</button>`}</td></tr>`).join('')}</tbody></table><p class="muted lt-note">Move a light onto a switch with the Switch column in List.</p></div>` : '';
  const anyOff = G.some(g => g.off);
  return `<div class="lt-box lt-sws"><div class="lt-head"><b>Switches</b><span class="muted">${G.length ? 'turn groups of lights on and off' : 'no lights yet'}</span>`
    + (G.length > 1 ? `<button class="btn sm" data-act="lg-all" data-id="${anyOff ? 'on' : 'off'}" title="${anyOff ? 'Turn every switch in this room on' : 'Turn every switch in this room off'}">${icon('bulb')}${anyOff ? 'All on' : 'All off'}</button>` : '')
    + `<button class="btn sm" data-act="lg-add" title="A new switch: then pick it for lights in the Switch column of List">${icon('plus')}New switch</button>`
    + `<button class="btn sm${ui.lgEdit ? ' on' : ''}" data-act="lg-edit" aria-pressed="${!!ui.lgEdit}" title="Rename switches">${icon('edit')}Edit</button></div>`
    + (G.length ? `<div class="lt-row lt-swrow">${sw}</div>` : '') + edit + `</div>` + lightOtherBox();
}
// Other rooms (0.64.477): each room joined to this one, its lights off from here unless turned on; on, its switches show
// and flip that room's own switches (the same ones its Switches box has).
function lightOtherBox() {
  const O = lightOtherRooms(); if (!O.length) return '';
  const row = x => {
    const nm = esc(x.r.name || 'Room'), n = x.G.reduce((a, g) => a + g.n, 0);
    const main = `<button class="btn sm lt-sw lt-room${x.on ? ' on' : ''}" data-act="lg-room" data-id="${esc(x.r.id)}" aria-pressed="${x.on}" title="${nm}: ${x.on ? 'its lights are on while you are in this room, click to turn them off' : 'its lights are off while you are in this room (they come on when you go into it), click to turn them on'} (${n} light${n === 1 ? '' : 's'})">${icon('bulb')}${nm}</button>`;
    const sws = x.on && x.G.length > 1 ? x.G.map(g => `<button class="btn sm lt-sw${g.off ? '' : ' on'}" data-act="lg-toggle" data-id="${esc(x.r.id + ':' + g.id)}" aria-pressed="${!g.off}" title="${nm}, ${esc(g.name)}: ${g.off ? 'off, click to turn on' : 'on, click to turn off'}">${esc(g.name)}<span class="muted">${g.n}</span></button>`).join('') : '';
    return main + sws;
  };
  return `<div class="lt-box lt-sws lt-others"><div class="lt-head"><b>Other rooms</b><span class="muted">off from here unless turned on; a room's lights come on when you go into it, and in Walk when you can see into it</span></div><div class="lt-row lt-swrow">${O.map(row).join('')}</div></div>`;
}

/* The Lights tab under the room view. Kept small (Ayden 2026-11-24: it took up most of the screen): LED strips and
   ceiling lights side by side, one row of buttons each, and the list of every light only when List is pressed. */
function lightsCard() {
  const L = roomLights(), strips = L.filter(stripCab), ceil = L.filter(l => l.kind === 'ceiling'), nAuto = ceil.filter(l => l.auto).length;
  const feet = strips.reduce((a, l) => a + stripLen(stripCab(l)), 0) / 12;
  const cabOpts = S.cabinets.map(c => ({ v: c.id, l: `${LBL[c.id] || ''} ${c.name}` }));
  const temp = (R, l) => ctl(R, 'temp', lightTempOf(l), 'select', { options: /^#/.test(l.temp || '') ? [...LIGHT_TEMPS, { v: l.temp, l: 'Custom ' + l.temp }] : LIGHT_TEMPS, label: 'Light color' });
  const listBtn = (k, n) => n ? `<button class="btn sm${ui.lightList === k ? ' on' : ''}" data-act="light-list" data-id="${k}" aria-pressed="${ui.lightList === k}">${icon('list')}List</button>` : '';
  const swOpts = lightGroupOpts(), sw = l => ctl('lgpick:' + l.id, 'grp', lightGroupOf(l), 'select', { options: swOpts, label: 'Switch' });
  const del = (id, what) => `<button class="btn sm danger" data-act="light-del" data-id="${id}" aria-label="Delete ${what}">${icon('trash')}</button>`;
  const drawing = ui.placeLight === 'strip', placing = ui.placeLight === true;
  const stripList = ui.lightList === 'strip' && strips.length ? `<div class="tscroll lt-list"><table class="t gentab"><thead><tr><th>Cabinet</th><th>Where</th><th>Color</th><th>Switch</th><th class="r">Length</th><th></th></tr></thead><tbody>${strips.map(l => { const R = 'light:' + l.id; return `<tr><td>${ctl(R, 'cab', l.cab, 'select', { options: cabOpts, label: 'Cabinet' })}</td><td>${ctl(R, 'where', l.where, 'select', { options: STRIP_SPOTS, label: 'Where' })}</td><td>${temp(R, l)}</td><td>${sw(l)}</td><td class="n">${fmtLen(stripLen(stripCab(l)))}</td><td>${del(l.id, 'strip')}</td></tr>`; }).join('')}</tbody></table></div>` : '';
  const ceilList = ui.lightList === 'ceiling' && ceil.length ? `<div class="tscroll lt-list"><table class="t gentab"><thead><tr><th>Light</th><th>Across (X)</th><th>Down (Y)</th><th>Color</th><th>Switch</th><th>Drop</th><th></th></tr></thead><tbody>${ceil.map(l => { const R = 'light:' + l.id; return `<tr><td>${ctl(R, 'style', l.style || 'can', 'select', { options: CEIL_STYLES, label: 'Light style' })}${l.auto ? '<span class="lt-auto" title="Made by Regenerate ceiling lights. Regenerate replaces these and keeps the ones you placed.">auto</span>' : ''}</td><td>${ctl(R, 'x', l.x, 'len', { label: 'X' })}</td><td>${ctl(R, 'y', l.y, 'len', { label: 'Y' })}</td><td>${temp(R, l)}</td><td>${sw(l)}</td><td>${l.style === 'pendant' ? ctl(R, 'drop', l.drop || 30, 'len', { label: 'Drop' }) : l.style === 'model' ? `${ctl(R, 'model', l.model || LIGHT_MODEL0, 'select', { options: lightModelOpts(), label: 'Model' })}${ctl(R, 'w', l.w || '', 'len', { label: 'Length' })}${ctl(R, 'rot', l.rot || 0, 'num', { label: 'Turn (degrees)' })}${ctl(R, 'drop', l.drop || '', 'len', { label: 'Drop' })}${typeof LIGHT_METALS !== 'undefined' ? ctl(R, 'color', l.color || '', 'select', { options: LIGHT_METALS, label: 'Metal finish' }) : ''}` : ''}</td><td>${del(l.id, 'light')}</td></tr>`; }).join('')}</tbody></table></div>` : '';
  const ap = !ceil.length ? autoPucks().length : 0, wo = !!lay().winOnly;
  return `<div class="lt-dock">
  <div class="lt-box"><div class="lt-head"><b>LED strips</b><span class="muted">${strips.length} · ${feet.toFixed(1)} ft</span>${listBtn('strip', strips.length)}</div>
    <div class="lt-row"><button class="btn sm${drawing ? ' on' : ''}" data-act="${drawing ? 'light-place-stop' : 'light-draw'}" aria-pressed="${drawing}" title="Then click each cabinet. Click again to take it off.">${icon(drawing ? 'check' : 'edit')}${drawing ? 'Done' : 'Draw'}</button><select class="strip-where" aria-label="Where the strip goes" title="Where the strip goes"><option value="auto"${(ui.stripWhere || 'auto') === 'auto' ? ' selected' : ''}>Auto spot</option>${STRIP_SPOTS.map(o => `<option value="${o.v}"${ui.stripWhere === o.v ? ' selected' : ''}>${o.l}</option>`).join('')}</select><button class="btn sm" data-act="light-strips" data-id="under" title="A strip under every wall cabinet">${icon('plus')}Under uppers</button><button class="btn sm" data-act="light-strips" data-id="top" title="A strip on top of every wall cabinet">${icon('plus')}On uppers</button><button class="btn sm" data-act="light-strips" data-id="toe" title="A strip in the toe kick of every base">${icon('plus')}Toe kicks</button>${strips.length ? `<button class="btn sm danger" data-act="light-clear" data-id="strip" title="Remove all strips">${icon('trash')}All</button>` : ''}</div>${lightCtl('strip')}${stripList}</div>
  <div class="lt-box"><div class="lt-head"><b>Ceiling lights</b><span class="muted">${ceil.length ? ceil.length + (nAuto ? ` (${nAuto} auto)` : '') : ap ? ap + ' automatic' : 'none'}</span><button class="btn sm" data-act="light-reset" title="Back to the best-looking lighting: 3 PM daylight, Strength 100% and Neutral white for every light, Only through windows off, automatic ceiling cans at the usual spacing (the cans Regenerate laid out and a typed spacing are cleared). Lights you placed stay. Undo brings it back.">${icon('regen')}Reset lighting</button><button class="btn sm${wo ? ' on' : ''}" data-act="light-winonly" aria-pressed="${wo}" title="Realistic only: no daylight or fill from outside the drawing except what comes in through the windows (following the time of day). Ceiling lights and LED strips stay on (Lights off in Walk turns them off).">${icon(wo ? 'check' : 'sun')}Only through windows</button>${listBtn('ceiling', ceil.length)}</div>
    <div class="lt-row"><button class="btn sm${placing ? ' on' : ''}" data-act="${placing ? 'light-place-stop' : 'light-place'}" aria-pressed="${placing}" title="Click in the plan to place a light">${icon(placing ? 'check' : 'plus')}${placing ? 'Done' : 'Place'}</button><button class="btn sm" data-act="light-regen" title="Lays out recessed cans over the room again. Replaces the automatic ones, keeps lights you placed.">${icon('regen')}Regenerate ceiling lights</button><label class="lt-sp" title="Spacing between cans">${icon('gridsplit')}${ctl('layout', 'lightGrid', (S.job.layout || {}).lightGrid || canSpacing(), 'len', { label: 'Spacing between cans' })}</label>${ceil.length ? `<button class="btn sm danger" data-act="light-clear" data-id="ceiling" title="Remove all ceiling lights">${icon('trash')}All</button>` : ''}</div>${lightCtl('ceiling')}${ceilList}</div>
  ${lightGroupsBox()}
</div>`;
}
/* Drawing strips one cabinet at a time: Draw LED strip, then click each cabinet (plan or elevation).
   Clicking a cabinet that already has a strip in that spot takes it off. Lights copy and paste with cabinets,
   and Copy its lights / Paste lights (right-click) puts the same strips on other cabinets. */
let lightClip = null;
const cabStrips = id => roomLights().filter(l => l.kind === 'strip' && l.cab === id).map(l => ({ where: l.where, temp: l.temp }));
function addCabStrips(id, list) {
  S.lights = S.lights || [];
  list.forEach(x => { if (!S.lights.some(l => l.kind === 'strip' && l.cab === id && l.where === x.where)) S.lights.push({ id: uid('lt'), kind: 'strip', cab: id, where: x.where, ...(x.temp ? { temp: x.temp } : {}) }); });
}
const stripWhereFor = c => { const w = ui.stripWhere || 'auto'; return w !== 'auto' ? w : c.cat === 'Wall' ? 'under' : c.cat === 'Tall' ? 'inside' : 'toe'; };
function startStripDraw() { stopWalls(); if (ui.drawMold) stopMoldDraw(); ui.placing = null; ui.placeLight = 'strip'; ui.dock = 'lights'; ui.dockOpen = true; render(); }
function toggleStrip(id) {
  const c = cab(id); if (!c) return;
  const where = stripWhereFor(c), have = roomLights().find(l => l.kind === 'strip' && l.cab === id && l.where === where);
  mutate(() => { if (have) S.lights = S.lights.filter(l => l !== have); else addCabStrips(id, [{ where, temp: ui.stripTemp }]); });
  flash(`${have ? 'Took the strip off' : 'Added a strip to'} ${LBL[id] || c.name} (${(STRIP_SPOTS.find(x => x.v === where) || {}).l.toLowerCase()})`);
}
function pasteLights(ids) {
  if (!lightClip || !lightClip.length) return;
  mutate(() => ids.forEach(id => addCabStrips(id, lightClip)));
  flash(`Pasted lights on ${ids.length} cabinet${ids.length === 1 ? '' : 's'}`);
}
function addStrips(where) {
  const want = c => where === 'toe' ? c.cat !== 'Wall' && c.cat !== 'Tall' : c.cat === 'Wall';
  const have = new Set(roomLights().filter(l => l.kind === 'strip' && l.where === where).map(l => l.cab));
  const add = S.cabinets.filter(c => want(c) && !have.has(c.id));
  if (!add.length) { flash(have.size ? 'Those cabinets already have strips.' : 'No cabinets for that here.'); return; }
  mutate(() => add.forEach(c => S.lights.push({ id: uid('lt'), kind: 'strip', cab: c.id, where })));
}
/* Regenerate ceiling lights (Ayden 2026-11-24, for when the automatic ones don't show or land badly): the same
   layout as the automatic pucks, at the Spacing set beside the button, but forced (any walls, even an open room)
   and saved as real recessed cans marked auto. Pressing it again replaces the auto ones and keeps every light
   placed by hand, leaving out any spot within a foot and a half of one. Replaces the old plain Lay out cans grid. */
function regenCeilLights() {
  if (!S.walls.length) { flash('Draw the walls first.'); return; }
  const sp = +(S.job.layout || {}).lightGrid > 0 ? Math.max(12, +S.job.layout.lightGrid) : canSpacing();
  const mine = roomLights().filter(l => l.kind === 'ceiling' && !l.auto);
  const P = puckSpots(true, sp, 60).filter(p => !mine.some(m => Math.hypot((+m.x || 0) - p.x, (+m.y || 0) - p.y) < 18));
  if (!P.length && !mine.length) { flash('No room for ceiling lights here: the walls and cabinets cover less than 4 ft each way.'); return; }
  mutate(() => {
    S.lights = S.lights.filter(l => !(l.kind === 'ceiling' && l.auto));
    P.forEach(p => S.lights.push({ id: uid('lt'), kind: 'ceiling', style: 'can', x: Math.round(p.x), y: Math.round(p.y), auto: true }));
  });
  flash(`${P.length} ceiling light${P.length === 1 ? '' : 's'} laid out${mine.length ? `, kept the ${mine.length} you placed` : ''}.`);
}
/* Reset lighting (Ayden 2026-11-25: "a baseline reset lighting button so it looks as visually appealing as possible
   without me messing with it"). One click, one undo: Only through windows off, Automatic ceiling lights on, the 3D view's Light back to Daylight + lights, the cans
   Regenerate laid out and any typed can spacing cleared (so the cans come back on their own, at the spacing from the
   ceiling height), 3 PM daylight, and in Walk the room's lights back on. Lights placed by hand stay. */
function resetLighting() {
  mutate(() => {
    const L = { ...(S.job.layout || {}) }; delete L.winOnly; delete L.noDay; delete L.lightsOff; delete L.lightGrid; L.autoLights = true; S.job.layout = L;
    S.lights = (S.lights || []).filter(l => !(l.kind === 'ceiling' && l.auto));
    // Strength and Color back to the baseline (LIGHT_K0, LIGHT_TEMP0): the room's and each light's own color cleared.
    const r = curRoom(); if (r) { delete r.ceilK; delete r.stripK; delete r.ceilTemp; delete r.stripTemp; }
    (S.lights || []).forEach(l => { delete l.temp; });
  });
  if (typeof sunSet === 'function') sunSet(15);
  if (typeof WALK === 'object' && WALK.on && typeof walkLights === 'function' && typeof roomViewer !== 'undefined' && roomViewer) {
    WALK.dark = false; walkLights(roomViewer, false); if (typeof walkLightsBtn === 'function') walkLightsBtn(); if (typeof walkBarBtns === 'function') walkBarBtns();
    if (typeof walkSunSet === 'function') walkSunSet(roomViewer, 15);
    const r = WALK.ui && WALK.ui.querySelector('.walksun input'); if (r) { r.value = 15; const t = WALK.ui.querySelector('.walksun .wst'); if (t) t.textContent = sunLabel(15); }
  }
  const mine = roomLights().filter(l => l.kind === 'ceiling').length, auto = autoPucks().length;
  flash(`Lighting reset: 3 PM daylight${auto ? `, ${auto} ceiling cans` : ''}${mine ? `, your ${mine} ceiling light${mine === 1 ? '' : 's'} kept` : ''}.`);
}
function startLightPlace() { stopWalls(); if (ui.drawMold) stopMoldDraw(); ui.placing = null; ui.placeLight = true; ui.dock = 'lights'; ui.dockOpen = true; if (ui.viewMode !== 'plan') setView('plan'); else render(); }
function stopLightPlace() { ui.placeLight = false; render(); }
function placeLightAt(p) { mutate(() => S.lights.push({ id: uid('lt'), kind: 'ceiling', style: 'can', x: Math.round(p.x), y: Math.round(p.y) })); }

/* Plan symbols: a ceiling light is a circle with a cross, a strip a dashed line along the cabinet front. */
function lightsPlanSVG(px) {
  let s = '';
  roomLights().forEach(l => {
    if (l.kind === 'ceiling') {
      if (l.style === 'model') { const b = lightModelBox(l); s += `<g class="lightsym" transform="translate(${l.x} ${l.y}) rotate(${-(+l.rot || 0)})"><rect class="nss" x="${r3(-b.w / 2)}" y="${r3(-b.d / 2)}" width="${r3(b.w)}" height="${r3(b.d)}" rx="2"/><circle class="nss" cx="0" cy="0" r="3"/><title>${esc((l.model || LIGHT_MODEL0).replace(/^Light_/, ''))}</title></g>`; return; }
      if (isFan(l)) { s += `<g class="lightsym"><rect class="nss" x="${l.x - 5}" y="${l.y - 5}" width="10" height="10"/><path class="nss" d="M${l.x - 5} ${l.y - 5}L${l.x + 5} ${l.y + 5}M${l.x + 5} ${l.y - 5}L${l.x - 5} ${l.y + 5}"/><title>Exhaust fan</title></g>`; return; }
      const r = l.style === 'pendant' ? 5 : 4, k = r * 0.7;
      s += `<g class="lightsym"><circle class="nss" cx="${l.x}" cy="${l.y}" r="${r}"/><path class="nss" d="M${l.x - k} ${l.y - k}L${l.x + k} ${l.y + k}M${l.x + k} ${l.y - k}L${l.x - k} ${l.y + k}"/></g>`;
      return;
    }
    const c = stripCab(l), p = c && cabPoly(c); if (!p) return;
    const t = l.where === 'top' ? 0.55 : l.where === 'toe' ? 0.8 : 0.92, a = { x: p[0].x + (p[3].x - p[0].x) * t, y: p[0].y + (p[3].y - p[0].y) * t }, b = { x: p[1].x + (p[2].x - p[1].x) * t, y: p[1].y + (p[2].y - p[1].y) * t };
    s += `<line class="ledsym nss" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
  });
  // The automatic pucks, dashed: they are not saved and go away once a ceiling light is placed.
  autoPucks().forEach(p => { s += `<circle class="lightsym ghost auto nss" cx="${r3(p.x)}" cy="${r3(p.y)}" r="3"><title>Automatic ceiling light (Realistic). Switch off with Ceiling lights in the bottom bar.</title></circle>`; });
  if (ui.placeLight === true && ui.mouse) s += `<circle class="lightsym ghost nss" cx="${ui.mouse.x}" cy="${ui.mouse.y}" r="4"/>`;
  return s;
}

/* 3D: glowing strips and fixtures; in Realistic each also casts light (a limited number, for speed). */
const MAX_LAMPS = 24;
// 0.63.53: with joined rooms drawn together (house.js) each room gets a share of the lamps and shadows, and only the
// first room's bounce light (it lights the whole scene).
// 0.64.471: shadows per kind (sh lamps, shS cans) so every view has the same set at most (4 + 4, as one room has),
// and a house never trades lamp shadows for can shadows from room to room (lightRig3 in view3d.js counts on it).
const LAMPS3 = { cap: Infinity, sh: Infinity, shS: Infinity, amb: true };
/* 0.64.477 (Ayden 2026-12-16, Covered Bridge: "wall lights dont give off enough"): the lamps a room's lights want, so a
   house shares its lamps out by what each room needs (house.js houseBuild3). The house gave every room the same share
   (36 / rooms: 9 each on Covered Bridge), so the kitchen's 2 hanging lights and its cans used all 9 and its 6 sconces
   got no light of their own (only their glow on the wall), while the dining room used 1 of its 9. A hanging light, a wall
   light and a strip (2 when long) want one each; cans want one each up to 4, then one for every two (each of those lamps
   lights for the cans round it). */
/* 0.64.534 (Ayden 2026-12-17: "after swapping to the joined house i cant control the kitchen lights as good as i could
   before, since its the biggest room with the most cabinets i feel it should take priority"): full = what the room's
   lights get when it is drawn alone (every can its own lamp up to CAN_LAMPS, at most MAX_LAMPS). The house's first rooms
   (house.js houseBuild3: the room you're in and the house's main room) want that, so their lights work as they do
   alone; Covered Bridge's kitchen had 9 lamps for its 18 cans joined (each lamp standing for two cans) and 16 alone. */
function roomLampNeed(full) {
  const L = roomLights(); let n = 0, cans = 0;
  L.forEach(l => {
    if (l.kind === 'strip') { const c = stripCab(l); if (c && wall(c.wall)) n += stripLen(c) > 30 ? 2 : 1; }
    else if (l.kind === 'ceiling' && !isFan(l)) { if ((l.style || 'can') === 'can') cans++; else n++; }
  });
  if (typeof fixtList === 'function') n += fixtList().filter(f => f.kind === 'walllight' && wall(f.wall)).length;
  if (!cans) cans = autoPucks().length;
  if (full) return Math.min(MAX_LAMPS, n + Math.min(CAN_LAMPS, cans));
  return n + Math.min(CAN_LAMPS, cans <= 4 ? cans : Math.max(4, Math.ceil(cans / 2)));
}
// Shares a house's lamps (total) out: the rooms in first (0.64.534: the room you're in and the main room) get what they
// need first; then every other room gets what it needs when they fit; if not, the rooms needing least are filled first
// and the rest split what's left evenly.
function lampShares(need, total, first) {
  const out = need.map(() => 0), lead = [...new Set(first || [])].filter(i => i >= 0 && i < need.length);
  let left = total;
  lead.forEach(i => { out[i] = Math.max(1, Math.min(need[i], left - (need.length - lead.length))); left -= out[i]; });
  const idx = need.map((_, i) => i).filter(i => !lead.includes(i)).sort((a, b) => need[a] - need[b]);
  idx.forEach((i, k) => { const fair = Math.floor(left / (idx.length - k)); out[i] = Math.max(1, Math.min(need[i], fair)); left -= out[i]; });
  return out;
}
// 0.64.534: the house's main room: the one with the most cabinets (the kitchen, in a house drawn round it). Its lights
// come first with the room you're in (houseBuild3), wherever you are.
function houseMainIdx(list) {
  let best = -1, most = 0;
  list.forEach((h, i) => { if (h.see) return; const n = (h.r.cabinets || []).length; if (n > most) { most = n; best = i; } });
  return best;
}
const glow3 = {};
let shade3 = null;
const shadeMat = () => shade3 || (shade3 = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.35, metalness: 0.8, side: THREE.DoubleSide }));
function glowMat(col) { return glow3[col] || (glow3[col] = new THREE.MeshBasicMaterial({ color: new THREE.Color(col), toneMapped: false })); }
// Both faces glowing: a model's bulb is often a flat disc inside its shade (seen from below or above).
function glowMat2(col) { const k = col + '|2'; return glow3[k] || (glow3[k] = new THREE.MeshBasicMaterial({ color: new THREE.Color(col), toneMapped: false, side: THREE.DoubleSide })); }
/* 0.64.477 (Ayden 2026-12-16): the bulbs of a light model glow like a lit bulb. Mozaik draws every bulb (pendants,
   chandeliers, sconces, vanity bars) in its own pale yellow (models.js marks those parts userData.bulb); they were shaded
   like any other part, so a lit pendant showed a flat grey disc in its shade. Here (Realistic, Walk, walk files) each is a
   glow in the light's color at its Strength; with the light off (Lights off, its switch, another room) walkLights shows
   it unlit, like the cans' trims. Gives the bulbs (B) and where they are in top's space (at: their middle), or null when
   the model has none. */
function modelBulbs3(grp, col, K, top) {
  if (!grp) return null; const B = []; grp.traverse(o => { if (o.isMesh && o.userData.bulb) B.push(o); }); if (!B.length) return null;
  const mat = glowMat2(glowCol(col, K));
  B.forEach(o => { o.material = mat; o.userData.layer = 'lights'; o.userData.noBounds = true; o.castShadow = o.receiveShadow = false; });
  top = top || grp; top.updateMatrixWorld(true);
  const box = new THREE.Box3(); B.forEach(o => box.expandByObject(o));
  return { B, at: box.getCenter(new THREE.Vector3()).applyMatrix4(new THREE.Matrix4().copy(top.matrixWorld).invert()) };
}
// A hanging light's flat bulbs (Mozaik draws many as a flat disc at the top of each shade, the light's own spot): each
// disc gets a glowing bulb hung under it, so a lit pendant shows a bulb in every shade from below and from the side.
// Discs are found by the faces they share (one model part may hold several). top: the light's group (its space).
// 0.64.526 (Ayden 2026-12-17, the dining candle chandelier: "also is this right?", a bulb hanging under every candle
// sleeve): a candle light's disc is at the foot of its sleeve, with the cup and ring under it, not at the top of an open
// shade. A disc with the model's own parts right under it (mdl: the light's model) is a candle: its bulb stands on top
// of the sleeve, a candle-flame bulb pointing up, as on a real candle chandelier.
function bulbBalls3(B, top, col, K, mdl) {
  const inv = new THREE.Matrix4().copy(top.matrixWorld).invert(), v = new THREE.Vector3(), mat = glowMat(glowCol(col, K));
  ballGeo3 = ballGeo3 || new THREE.SphereGeometry(1, 14, 10);
  // The model's other parts, as points in top's space (once a light), for the candle test.
  let V = null;
  const parts = () => {
    if (V) return V; V = [];
    if (mdl) mdl.traverse(x => {
      if (!x.isMesh || x.userData.bulb || !x.geometry.attributes.position) return;
      const p = x.geometry.attributes.position; if (p.count > 120000) return;
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(x.matrixWorld).applyMatrix4(inv); V.push(v.x, v.y, v.z); }
    });
    return V;
  };
  const candleTop = (c, r) => {
    const P = parts(); let under = 0, hi = -Infinity;
    for (let i = 0; i < P.length; i += 3) {
      const d = Math.hypot(P[i] - c.x, P[i + 2] - c.z), y = P[i + 1];
      if (d <= r * 0.9 && y < c.y - 0.3 && y > c.y - 4) under++;
      if (d <= r * 1.3 && y >= c.y && y <= c.y + 14 && y > hi) hi = y;
    }
    return under >= 20 && hi > c.y + 1 ? hi : null;
  };
  const up = []; let hung = 0;
  B.forEach(o => {
    const pos = o.geometry.attributes.position; if (!pos || pos.count > 2400) return;
    const P = []; for (let i = 0; i < pos.count; i++) P.push(v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv).clone());
    const ys = P.map(p => p.y); if (Math.max(...ys) - Math.min(...ys) > 0.4) return; // a bulb with a shape of its own
    // Corners that are the same point join their triangles into one disc.
    const par = P.map((_, i) => i), find = i => par[i] === i ? i : (par[i] = find(par[i])), key = new Map();
    P.forEach((p, i) => { const k = Math.round(p.x * 50) + ',' + Math.round(p.z * 50); if (key.has(k)) par[find(i)] = find(key.get(k)); else key.set(k, i); });
    for (let i = 0; i + 2 < P.length; i += 3) { par[find(i + 1)] = find(i); par[find(i + 2)] = find(i); }
    const D = new Map(); P.forEach((p, i) => { const r = find(i); if (!D.has(r)) D.set(r, new THREE.Box3()); D.get(r).expandByPoint(p); });
    D.forEach(b => {
      const c = b.getCenter(new THREE.Vector3()), r = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2; if (!(r > 0.3)) return;
      const m = new THREE.Mesh(ballGeo3, mat), ct = candleTop(c, r);
      if (ct != null) {
        // A candelabra bulb: about as wide as the sleeve's mouth, twice as tall, standing on it.
        const bw = Math.min(0.75, Math.max(0.4, r * 0.55));
        m.scale.set(bw, bw * 2, bw); m.position.set(c.x, ct + bw * 2 - 0.1, c.z); up.push(m.position.y);
      } else {
        hung++;
        const br = Math.min(1.6, Math.max(0.8, r * 0.3));
        m.scale.set(br, br * 1.25, br); m.position.set(c.x, c.y - br * 1.25 - 0.6, c.z);
      }
      m.userData.noBounds = true; top.add(m);
    });
  });
  // Where a candle light's bulbs burn (the light comes from there), or null.
  return up.length && !hung ? up.reduce((a, b) => a + b, 0) / up.length : null;
}
let ballGeo3 = null;
/* 0.64.502 (Ayden 2026-12-16, Covered Bridge pantry L6 "this is the style of light they wanted" and island L3): a light's
   fabric shade or frosted diffuser (models.js userData.shade: 1 shade, 2 diffuser; tools/light-shapes.py) glows from
   the bulb inside it, like a real lit lampshade: its own color with a soft glow in the light's color, the diffuser
   brighter, at the room's Strength. Neither casts a shadow (the lamp sits inside the shade). With the light off (Lights
   off, its switch, another room) walkLights puts the shade's own unlit look back (userData.shadeGlow). */
const shade3m = new Map();
function modelShades3(grp, col, K) {
  if (!grp) return 0; let n = 0; const kk = Math.min(1.5, K / LIGHT_K0);
  grp.traverse(o => {
    const s = o.isMesh && o.userData.shade; if (!s || Array.isArray(o.material)) return;
    const k = o.material.uuid + '|' + col + '|' + kk.toFixed(2); let m = shade3m.get(k);
    if (!m) {
      m = o.material.clone(); m.emissive = new THREE.Color(glowCol(col, K)); m.emissiveIntensity = (s === 2 ? 1.5 : 0.7) * kk;
      m.roughness = 0.92; m.metalness = 0; m.envMapIntensity = 0.3;
      // 0.64.516: Photo/Blender know it for a lamp shade (Blender makes it glow, photo.js cd_kind).
      m.userData = Object.assign({}, m.userData, { surfKind: s === 2 ? 'diffuser' : 'shade' }); shade3m.set(k, m);
    }
    o.material = m; o.userData.shadeGlow = true; o.castShadow = false; n++;
  });
  return n;
}
// A wall light's model (fixtures.js): its bulbs glow at the room's ceiling Strength and Color, on its switch.
function wallBulbs3(mm, f) {
  const K = lightK('ceiling'); if (!(K > 0.001)) return;
  // A glass sconce drawn with no bulb of its own (the glass bell): its white glass is what lights up.
  let has = false; mm.traverse(o => { if (o.userData.bulb) has = true; });
  if (!has && wallBeam(f) === 'glass') { const hsl = {}; mm.traverse(o => { const m = o.isMesh && o.material; if (!m || Array.isArray(m) || m.map) return; m.color.getHSL(hsl); if (hsl.l > 0.9) o.userData.bulb = true; }); }
  const q = modelBulbs3(mm, lightColor(lightTemp('ceiling')), K);
  if (q) q.B.forEach(o => lgTag(o, lightGroupOfFix(f)));
}
const wash3 = {};
// Additive gradient, brightest at the strip and fading away from it.
function washMat(col, up) {
  const key = col + up; if (wash3[key]) return wash3[key];
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
  const g = cv.getContext('2d'), gr = g.createLinearGradient(0, up ? 128 : 0, 0, up ? 0 : 128);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.35)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
  // Soften the ends.
  g.globalCompositeOperation = 'destination-in';
  const gx = g.createLinearGradient(0, 0, 64, 0); gx.addColorStop(0, 'rgba(0,0,0,0)'); gx.addColorStop(0.12, 'rgba(0,0,0,1)'); gx.addColorStop(0.88, 'rgba(0,0,0,1)'); gx.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gx; g.fillRect(0, 0, 64, 128);
  return (wash3[key] = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), color: new THREE.Color(col), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.3 }));
}
/* Realistic only: a room that is mostly closed in by walls and has a ceiling but no ceiling lights drawn gets a few
   recessed pucks so it isn't dark. Placing any ceiling light turns these off. Look only, never saved. */
const AUTO_CEIL = { n: 0 };
const CAN_LAMPS = 16;
// 0.64.463: a wall light's strength (a sconce bulb is about half a ceiling light's 1.3).
const WALL_LAMP_K = 0.6;
const CAN_K = { k: 1.8 }; // 0.64.63: 1.8 -> 2.2 for the narrower cone; 0.64.308: back to 1.8 with the real can beam (CAN_BEAM), same light as before 0.64.63
// The soft glow on the ceiling round a can's trim (a down-facing disc of added light that fades out by 9 inches).
let haloGeo3_ = null; const halo3 = {};
function haloGeo3() { return haloGeo3_ || (haloGeo3_ = new THREE.CircleGeometry(9, 32).rotateX(Math.PI / 2)); }
// How each wall light preset throws its light (see addLights3d): updown (drum shade open both ends), down (shade or cone
// open below), up (bowl or shade open above), glass (all round), bar (vanity bar, reflector: forward along its length),
// picture (picture light: down onto the wall). A wall light from no preset is glass.
const WALL_BEAMS = { 'wl-arm': 'updown', 'wl-rustic1': 'updown', 'wl-rustic2': 'updown', 'wl-shade1': 'down', 'wl-shade2': 'down', 'wl-cone': 'down', 'wl-swing': 'down',
  'wl-antique': 'up', 'wl-halfround': 'up', 'wl-bell': 'glass', 'wl-lantern': 'glass', 'wl-coastal1': 'glass', 'wl-coastal2': 'glass',
  'wl-tall': 'bar', 'wl-vanity4': 'bar', 'wl-vanity4v': 'bar', 'wl-picture': 'picture' };
function wallBeam(f) { return WALL_BEAMS[f && f.lib] || 'glass'; }
// The fan of light a shade throws on the wall: brightest at the shade, widening and fading away from it.
const fan3 = {};
function fanMat3(col, up) {
  const key = col + up; if (fan3[key]) return fan3[key];
  const W = 64, H = 128, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), im = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = up ? 1 - y / (H - 1) : y / (H - 1), half = 0.16 + 0.32 * Math.sqrt(t), dx = Math.abs((x + 0.5) / W - 0.5);
    const side = Math.max(0, Math.min(1, (half - dx) / 0.14)), a = Math.pow(1 - t, 2) * side * 0.5, i = (y * W + x) * 4;
    im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * a);
  }
  g.putImageData(im, 0, 0);
  return (fan3[key] = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), color: new THREE.Color(col), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
}
let wallHaloGeo3_ = null, wallPlaneGeo3_ = null;
function wallPlaneGeo3() { return wallPlaneGeo3_ || (wallPlaneGeo3_ = new THREE.PlaneGeometry(1, 1)); }
// 0.64.487: a 1 x 1 plane showing the part of the fan (fanMat3) from the light out to fraction q of its length.
const fanGeo3 = {};
function wallFanGeo3(q, up) {
  q = Math.max(0.05, Math.round(q * 20) / 20); if (q >= 1) return wallPlaneGeo3();
  const key = q + (up ? 'u' : 'd'); if (fanGeo3[key]) return fanGeo3[key];
  const g = new THREE.PlaneGeometry(1, 1), uv = g.attributes.uv;
  // The plane's v runs 1 at its top to 0 at its bottom; the fan starts at the light (the texture's top for a down fan,
  // its bottom for an up one).
  for (let i = 0; i < uv.count; i++) { const v = uv.getY(i); uv.setY(i, up ? v * q : 1 - (1 - v) * q); }
  return (fanGeo3[key] = g);
}
// 0.64.487: how far a wall light's light reaches down and up the wall before something on the wall stops it (a shelf,
// a cabinet, a hood, an appliance on the same face of the wall, across the light's width and a little more). Inches.
function wallLightGap(f) {
  const bot = +f.elev || 0, top = bot + f.h, a0 = f.off - f.w, a1 = f.off + 2 * f.w; let below = 999, above = 999;
  const take = (off, w, e, h) => {
    if (off + w <= a0 || off >= a1) return;
    if (e + h <= bot + 0.5) below = Math.min(below, bot - (e + h)); else if (e >= top - 0.5) above = Math.min(above, e - top);
  };
  (S.cabinets || []).forEach(c => { if (c.wall === f.wall && (c.side || 1) === (f.side || 1)) take(c.off, c.w, +c.elev || 0, c.h); });
  (typeof fixtList === 'function' ? fixtList() : []).forEach(o => { if (o !== f && o.wall === f.wall && (o.side || 1) === (f.side || 1) && o.kind !== 'walllight' && (+o.d || 0) > 1) take(o.off, o.w, +o.elev || 0, o.h); });
  return { below: Math.max(0, below), above: Math.max(0, above) };
}
function wallHaloGeo3() { return wallHaloGeo3_ || (wallHaloGeo3_ = new THREE.CircleGeometry(1, 32)); }
function haloMat3(col) {
  if (halo3[col]) return halo3[col];
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), r = g.createRadialGradient(32, 32, 6, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,0.55)'); r.addColorStop(0.35, 'rgba(255,255,255,0.18)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return (halo3[col] = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), color: new THREE.Color(col), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
}
function autoPucks() {
  // 0.58.30: Automatic ceiling lights switch in the bottom bar (on by default).
  if (lay().autoLights === false || S.walls.length < 3 || roomLights().some(l => l.kind === 'ceiling')) return [];
  return puckSpots(false, 0, 16);
}
/* Where recessed cans go (0.63.42, Ayden 2026-11-25: "have them be more spread out than this, more realistic"). Even
   rows and columns like a real can layout, no nudges. Spacing 120" (canSpacing, 0.64.151); the outer cans half a spacing in from the walls (24" to 36"), so they sit over the
   counter's front edge, not over the wall cabinets. sp > 0 sets the spacing (Regenerate ceiling lights).
   force: any walls, open rooms too. max = most cans. */
// Can spacing: 120" (0.64.151, Ayden 2026-12-01: "change the light distance to 120 i think it looks better"; was 3/4 of
// the ceiling height, 72" under a 96" ceiling). The Spacing box in the Lights tab still sets it per job. H is kept so
// callers don't change.
const CAN_SPACING = 120;
function canSpacing(H) { return CAN_SPACING; }
function puckSpots(force, sp, max) {
  const ws = S.walls; if (!ws.length) return [];
  const xs = ws.flatMap(w => [w.x1, w.x2]), ys = ws.flatMap(w => [w.y1, w.y2]);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  // 0.64.155 (Ayden 2026-12-01: Regenerate said "too small" on a room drawn as one wall, like a bath vanity wall): when
  // forced, a room with its walls in one line (or under 4 ft deep) reaches out on the cabinet side to the cabinets plus
  // a 42" aisle, at least 8 ft, so it still gets cans over the floor in front of the run.
  let fixX = null, fixY = null;
  if (force && (x1 - x0 < 48 || y1 - y0 < 48)) {
    const cabs = (S.cabinets || []).filter(c => typeof cabPoly === 'function' && cabPoly(c));
    const cp = cabs.flatMap(c => cabPoly(c));
    // Which way is into the room: off the wall on the side the cabinets stand (the longest run's wall), else side 1.
    const byWall = {}; cabs.forEach(c => { byWall[c.wall + ':' + (c.side || 1)] = (byWall[c.wall + ':' + (c.side || 1)] || 0) + c.w; });
    const top = Object.entries(byWall).sort((a, b) => b[1] - a[1])[0];
    const w0 = top ? ws.find(w => w.id === top[0].split(':')[0]) : ws.filter(w => !w.hidden).sort((a, b) => Math.hypot(b.x2 - b.x1, b.y2 - b.y1) - Math.hypot(a.x2 - a.x1, a.y2 - a.y1))[0] || ws[0];
    const sd = top ? +top[0].split(":")[1] || 1 : 1, n = w0 ? wg(w0).n : { x: 0, y: 1 }, into = { x: n.x * sd, y: n.y * sd };
    const grow = (lo, hi, vals, dir) => {
      const all = [lo, hi, ...vals], a = Math.min(...all), b = Math.max(...all), want = Math.max(96, b - a + 42);
      return dir > 0 ? [a, Math.max(b, a + want)] : [Math.min(a, b - want), b];
    };
    // 0.64.168 (Ayden 2026-12-02, WTC kitchenette niches: "bad lights", "why dont they actually work on the cabinets"): a
    // shallow niche, walls on both ends (stub walls 12"+ deep), keeps its cans inside the walls, one row just in front of
    // the cabinet faces. Reaching out past the stubs put them outside the room, where the room's light seal (the shell
    // that keeps the sun out) blocked them: the floor outside was lit and the cabinets stayed dark.
    const deep = (a, b) => b - a >= 12 && b - a < 48;
    const line = (lo, hi, vals, dir) => { const f = vals.length ? (dir > 0 ? Math.max(...vals) + 4 : Math.min(...vals) - 4) : (lo + hi) / 2; return Math.max(lo + 2, Math.min(hi - 2, f)); };
    if (x1 - x0 < 48) { if (deep(x0, x1) && y1 - y0 >= 48) fixX = line(x0, x1, cp.map(q => q.x), into.x >= 0 ? 1 : -1); else [x0, x1] = grow(x0, x1, cp.map(q => q.x), into.x >= 0 ? 1 : -1); }
    if (y1 - y0 < 48) { if (deep(y0, y1) && x1 - x0 >= 48 && fixX == null) fixY = line(y0, y1, cp.map(q => q.y), into.y >= 0 ? 1 : -1); else [y0, y1] = grow(y0, y1, cp.map(q => q.y), into.y >= 0 ? 1 : -1); }
  }
  const W = fixX != null ? 48 : x1 - x0, D = fixY != null ? 48 : y1 - y0;
  if (W < 48 || D < 48) return [];
  const loop = typeof roomLoop === 'function' ? roomLoop() : null;
  const wallLen = ws.reduce((a, w) => a + Math.hypot(w.x2 - w.x1, w.y2 - w.y1), 0);
  if (!force && !loop && wallLen < 0.75 * 2 * (W + D)) return []; // open on more than a quarter: daylight is enough
  const cl = typeof roomCeiling === 'function' ? roomCeiling() : {}, H = +cl.h > 0 ? +cl.h : ceilHeight();
  const slope = cl.slope && cl.slope !== 'none' ? cl.slope : null, run = +cl.run > 0 ? +cl.run : 60;
  const s0 = sp > 0 ? sp : canSpacing(H);
  // Cans along a side: as many as fit at the spacing, spread evenly between the end ones.
  const fit = L => { const ins = Math.min(36, Math.max(24, s0 / 2), L / 4); return { n: Math.max(1, Math.round((L - 2 * ins) / s0) + 1), ins }; };
  const fx = fixX != null ? { n: 1 } : fit(W), fy = fixY != null ? { n: 1 } : fit(D);
  while (fx.n * fy.n > max) { if (fx.n >= fy.n) fx.n--; else fy.n--; }
  const at = (a, L, f, i) => f.n === 1 ? a + L / 2 : a + f.ins + (L - 2 * f.ins) * i / (f.n - 1);
  const cols = Array.from({ length: fx.n }, (_, i) => fixX != null ? fixX : at(x0, W, fx, i)), rows = Array.from({ length: fy.n }, (_, j) => fixY != null ? fixY : at(y0, D, fy, j));
  const lone = canClear(cols, rows);
  const out = [];
  for (let i = 0; i < fx.n; i++) for (let j = 0; j < fy.n; j++) {
    const k = lone[i + ',' + j] || { x: 0, y: 0 }, x = cols[i] + k.x, y = rows[j] + k.y;
    if (loop && !vInPoly(x, y, loop)) continue;
    if (slope) { const d = slope === 'N' ? y - y0 : slope === 'S' ? y1 - y : slope === 'W' ? x - x0 : x1 - x; if (d < run) continue; }
    out.push({ x, y, h: typeof ceilLowAt === 'function' && !slope ? ceilLowAt(x, y) : typeof ceilAt === 'function' && !slope ? ceilAt(x, y) : H });
  }
  return out;
}
/* Cans stand clear of tall cabinets (0.64.411, Ayden 2026-12-14, Argil kitchen: "the lights arent far enough from the
   pantrys"). The grid puts the outer cans 24" to 36" off the walls: over the counter edge in front of 12" uppers, but
   with 24" deep pantries, hutches or wall cabinets that deep that is only 0" to 12" in front of their doors, so each can
   scalloped a hot cone down the doors and lit the crown from right above. Now every can keeps CAN_CLEAR (18") in
   front of the face of any cabinet reaching above the counter (top 54" or more off the floor), measured on the plan,
   uppers included (12" uppers are already 12" to 24" clear at the usual 36" inset). The whole row (or column) of cans
   moves out together so the grid stays straight; a can in front of an angled cabinet moves out on its own. One rule
   for the automatic cans, Regenerate ceiling lights and cans a bid lays out (all from puckSpots). */
const CAN_CLEAR = 18, CAN_CLEAR_TOP = 54;
function canClear(cols, rows) {
  const lone = {}, colK = cols.map(() => 0), rowK = rows.map(() => 0);
  const tall = (S.cabinets || []).filter(c => (+c.elev || 0) + (+c.h || 0) >= CAN_CLEAR_TOP && typeof cabPoly === 'function');
  tall.forEach(c => {
    const w = typeof wall === 'function' && wall(c.wall), poly = w && cabPoly(c); if (!poly || poly.length < 3) return;
    const g = wg(w), mx = poly.reduce((a, q) => a + q.x, 0) / poly.length, my = poly.reduce((a, q) => a + q.y, 0) / poly.length;
    // Out of the cabinet's front: the wall's side the cabinet stands on.
    const sd = (mx - w.x1) * g.n.x + (my - w.y1) * g.n.y >= 0 ? 1 : -1, n = { x: g.n.x * sd, y: g.n.y * sd };
    const face = Math.max(...poly.map(q => q.x * n.x + q.y * n.y)), along = poly.map(q => q.x * g.u.x + q.y * g.u.y);
    const a0 = Math.min(...along) - 6, a1 = Math.max(...along) + 6, back = Math.min(...poly.map(q => q.x * n.x + q.y * n.y)) - 6;
    cols.forEach((x, i) => rows.forEach((y, j) => {
      const a = x * g.u.x + y * g.u.y, d = x * n.x + y * n.y; if (a < a0 || a > a1 || d < back) return;
      const need = face + CAN_CLEAR - d; if (!(need > 0.5)) return;
      if (Math.abs(n.x) > 0.97) colK[i] = Math.abs(colK[i]) >= need ? colK[i] : need * Math.sign(n.x);
      else if (Math.abs(n.y) > 0.97) rowK[j] = Math.abs(rowK[j]) >= need ? rowK[j] : need * Math.sign(n.y);
      else { const k = lone[i + ',' + j] || { x: 0, y: 0 }; if (need > Math.hypot(k.x, k.y)) lone[i + ',' + j] = { x: n.x * need, y: n.y * need }; }
    }));
  });
  cols.forEach((_, i) => rows.forEach((_, j) => { const k = lone[i + ',' + j] || { x: 0, y: 0 }; lone[i + ',' + j] = { x: k.x + colK[i], y: k.y + rowK[j] }; }));
  return lone;
}
let puckGeo3 = null;
/* Only through windows (Ayden 2026-11-24: "the simulation light to literally only pass through the windows, there
   should be no other lights unless it is ceiling or LED strips or whatever we build"). realLight (real3d.js) turns off
   the sky fill, the overhead fill and reflections of the made-up surroundings. The sun is kept out of the room by
   an invisible shadow-only shell (winSeal3): every wall again with only its windows cut out (so walls cut away for the
   view, faded walls and doorways still block it), the open sides of the room and a roof. Each window also gets a soft
   sky light just inside it, aimed into the room, that follows the time of day. Lights placed in the drawing stay on. */
// 0.64.170 (Ayden 2026-12-02, WTC kitchenettes: "lights are a big issue"): the seal is on its own layer, which only the sun's
// shadow camera sees, so it keeps the sun out but no longer stops the room's own lights (cans lit only the strip of floor
// inside an open-fronted niche and nothing past it).
const SEAL_LAYER = 5;
const SEAL3 = (() => { let m = null; return () => m || (m = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })); })();
function winSeal3(v) {
  const ws = S.walls.filter(w => !w.hidden && !w.island); if (!ws.length) return;
  const g0 = new THREE.Group(), mat = SEAL3(), add = (o, grp = g0) => { o.castShadow = true; o.receiveShadow = false; o.layers.set(SEAL_LAYER); o.userData.noBounds = true; o.userData.layer = 'lights'; o.userData.seal = true; grp.add(o); };
  const cl = typeof roomCeiling === 'function' ? roomCeiling() : {}, H = Math.max(+cl.h || 0, ...ws.map(w => w.height || 96));
  const T = Math.max(...ws.map(w => w.thick || 4)), isWin = f => f.kind === 'window';
  // Only walls on the room's outline are raised to the ceiling (a low wall inside the room, like a half wall, isn't).
  const bx = ws.flatMap(w => [w.x1, w.x2]), by = ws.flatMap(w => [w.y1, w.y2]), bx0 = Math.min(...bx), bx1 = Math.max(...bx), by0 = Math.min(...by), by1 = Math.max(...by);
  const edge = (x, y) => Math.min(Math.abs(x - bx0), Math.abs(x - bx1), Math.abs(y - by0), Math.abs(y - by1)) <= T + 6, outer = w => edge(w.x1, w.y1) && edge(w.x2, w.y2);
  ws.forEach(w => {
    const g = wg(w), grp = new THREE.Group(); grp.position.set((w.x1 + w.x2) / 2, 0, (w.y1 + w.y2) / 2); grp.rotation.y = Math.atan2(-g.u.y, g.u.x);
    fixtWall3(w, g, mat, false, isWin).forEach(m => add(m, grp));
    // Up to the ceiling where the wall is lower than it.
    const wh = w.height || 96; if (H - wh > 0.5 && outer(w)) add(new THREE.Mesh(new THREE.BoxGeometry(g.L + w.thick, H - wh + 1, w.thick), mat).translateY(wh + (H - wh + 1) / 2), grp);
    g0.add(grp);
  });
  // Open sides: stretches of the room's outline with no wall along them get a wall, a little outside the room.
  const xs = ws.flatMap(w => [w.x1, w.x2]), ys = ws.flatMap(w => [w.y1, w.y2]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), o = T + 1;
  const near = (x, y) => ws.some(w => { const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - w.x1) * dx + (y - w.y1) * dy) / L2)); return Math.hypot(w.x1 + t * dx - x, w.y1 + t * dy - y) <= (w.thick || 4) + 6; });
  [[x0, y0, x1, y0, 0, -o], [x0, y1, x1, y1, 0, o], [x0, y0, x0, y1, -o, 0], [x1, y0, x1, y1, o, 0]].forEach(([ax, ay, bx, by, ox, oy]) => {
    const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / 3)); let run = null;
    const flush = (k) => { if (!run) return; const a = (run - 0.5) / n, b = Math.min(1, (k + 0.5) / n), len = (b - a) * L + 2 * o, cx = ax + (bx - ax) * (a + b) / 2 + ox, cy = ay + (by - ay) * (a + b) / 2 + oy;
      add(new THREE.Mesh(ox ? new THREE.BoxGeometry(2, H + 2, len) : new THREE.BoxGeometry(len, H + 2, 2), mat).translateX(cx).translateY((H + 2) / 2).translateZ(cy)); run = null; };
    for (let i = 0; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t; if (!near(x, y)) { if (run === null) run = Math.max(0.5, i); } else flush(i - 1); }
    flush(n);
  });
  // A roof over everything.
  add(new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 2 * o + 4, 2, y1 - y0 + 2 * o + 4), mat).translateX((x0 + x1) / 2).translateY(H + 1.5).translateZ((y0 + y1) / 2));
  g0.userData.noBounds = true; g0.userData.layer = 'lights'; v.root.add(g0);
}
// 0.64.7 (Ayden 2026-11-26: "the only through windows lighting doesnt work at all anymore"): one setting again (the
// Lights tab's); the Walk bar's Only through windows button turns the same setting on and off. 0.64.2 gave Walk its own
// copy that started off, so a job set to windows-only in the Lights tab walked in full daylight.
function winOnlyNow() { return !!lay().winOnly; }
const winOnly3 = R3 => !!(R3 && winOnlyNow());
/* 0.64.247 (Ayden 2026-12-05: "i dont need any of these settings"): the 3D view's Light pick (0.64.191-0.64.218) is
   gone. Only through windows stays in the Lights tab and the Walk bar, Lights off in Walk. A job saved with the pick's
   Lights off or Lights only (layout lightsOff, noDay) is ignored now, so it never stays dark with no way to undo it.
   Lights only (layout noDay) is ignored now, so a job is never stuck dark with no way to undo it.
   0.64.247 ("but give me on option on the top to turn lights off"): one Lights off / Lights on button on the 3D bar
   (Realistic) instead. It is the job's layout.lightsOff, so Walk starts with it and Photo render, Blender and walk
   files follow it, as before. */
function noDayNow() { return false; }
function lightsOffNow() { return !!lay().lightsOff; }
function toggleLightsOff() {
  const off = !lightsOffNow();
  mutate(() => { const L = { ...(S.job.layout || {}) }; delete L.noDay; if (off) L.lightsOff = true; else delete L.lightsOff; S.job.layout = L; });
  flash(off ? 'Room lights off' : 'Room lights on');
}
function lightMode() { return winOnlyNow() ? 'win' : 'day'; }
const WIN_SKY = { max: 6 };
function windowSky3(v) {
  const ws = S.walls; if (!ws.length || typeof fixtList !== 'function') return;
  const xs = ws.flatMap(w => [w.x1, w.x2]), ys = ws.flatMap(w => [w.y1, w.y2]);
  const mid = new THREE.Vector3((Math.min(...xs) + Math.max(...xs)) / 2, 0, (Math.min(...ys) + Math.max(...ys)) / 2);
  let n = 0;
  fixtList().filter(f => f.kind === 'window').forEach(f => {
    const w = wall(f.wall); if (!w || n >= WIN_SKY.max) return;
    const [a0, a1, z0, z1] = fixtInner(f), T = w.thick, g = wallGroup(w, 1, 0, -w.thick);
    g.updateMatrixWorld(true);
    const P = new THREE.Vector3((a0 + a1) / 2, (z0 + z1) / 2, T / 2).applyMatrix4(g.matrixWorld);
    const N = new THREE.Vector3(0, 0, 1).transformDirection(g.matrixWorld); N.y = 0; N.normalize();
    const flat = new THREE.Vector3(P.x, 0, P.z);
    if (flat.clone().add(N).distanceTo(mid) > flat.clone().sub(N).distanceTo(mid)) N.negate();
    const area = Math.max(1, (a1 - a0) * (z1 - z0)) / 1440; // a 30x48 window is 1
    const sl = new THREE.SpotLight(0xdfe8ff, 0, 360, 1.25, 1, 1.6);
    sl.position.copy(P).addScaledVector(N, T / 2 + 1);
    sl.target.position.copy(P).addScaledVector(N, 80).add(new THREE.Vector3(0, -40, 0));
    sl.userData.winSky = Math.min(2.5, Math.sqrt(area)); sl.userData.winId = f.id; sl.userData.noBounds = true; sl.target.userData.noBounds = true;
    v.root.add(sl); v.root.add(sl.target); n++;
    // 0.63.45 (Ayden 2026-11-25: "global lighting comes through ceiling even when only through windows is selected"):
    // the daylight bouncing round the room used to be an even fill everywhere, ceiling included. Now it starts at the
    // window: a soft light 3 ft into the room at the window's middle height, fading with distance, so the room is
    // brightest by the window and dark far from it. realLight sets it by the hour.
    const b = new THREE.PointLight(0xf4efe6, 0, Math.max(240, 2.2 * Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))), 1.6);
    b.position.copy(P).addScaledVector(N, 36); b.userData.winBounce = Math.min(1.6, 0.8 * Math.sqrt(area)); b.userData.winId = f.id; b.userData.noBounds = true; v.root.add(b);
  });
}
// 0.64.8 (Ayden 2026-11-26: "all the weird lines in the door"): a ceiling light shining straight down grazes a door
// front, and its small shadow picture (512 px over the whole room below it) shaded the door in stripes. The shadow test
// now starts this far (inches) off each surface, more than one shadow picture pixel there.
const SHADOW_NB = 1.6;
// 0.64.63 (Ayden 2026-11-30: "the lights make this top section weird", a bright band with a hard line across the top of
// base doors): a can's shadow picture covered only the middle of its light (focus 0.7 of a 160° cone), and three.js
// lights everything outside the shadow picture as if nothing were in the way. A can across the room lit the top of the
// sink doors straight through the island, and its shadow started at a level line partway down. Now the light itself
// ends where its shadow picture ends (CAN_ANGLE, focus 1), in a finer 2048 px picture, so nothing it reaches can be lit
// through something in front of it.
const CAN_FOCUS = 1;
// 0.64.308 (Ayden 2026-12-08, Hood Ideas: "the shadows seem very tall", "shadows on the hood as well", "shadows where i
// dont think it would be true"): ONE can beam for every view (Realistic, Walk, Photo render, Blender). A real can throws
// its light out wide, fading about like the cosine of the angle off straight down, from a trim about 4 1/2" across.
// The old beam stopped at 69° (1.2) and lost most of its light past 45°, so the top of a hood or an upper beside a can,
// and the wall beside it, went dark from the ceiling down: dark wedges that read as tall shadows where nothing stands
// in the way. Photo render also capped it at 69° and shone from a point, so its shadows were hard-edged.
// angle 1.4 (80°) with penumbra 1 follows a real can's cosine fade; r = trim radius (inches): the glow disc, the
// Photo render's soft shadows (SpotLight.radius) and Blender's shadow size all use it. The shadow picture still covers
// the whole beam (focus 1), so nothing can be lit through something in front of it (0.64.63).
const CAN_BEAM = { angle: 1.4, penumbra: 1, r: 2.2 };
const CAN_ANGLE = CAN_BEAM.angle;
// 0.64.170 (Ayden 2026-12-02: "lights are a big issue"): a real room with cans on is lit as much by the light bouncing off
// the floor, counters and walls as by the cans, so cabinet fronts (which a can only grazes) aren't dark. The bounce is
// a warm sky-and-ground fill (stronger than the old flat 0.16 per can), and can shadows have soft edges, so a soffit or
// a faucet doesn't cut a hard line or wedge across the backsplash.
// 0.64.308: the wider beam spreads the shadow picture over more room, so the blur is 4 pixels (was 8) for the same
// soft edge in inches, in finer steps.
const CAN_BOUNCE = { k: 0.28, max: 0.7, ground: 0xb08a64 }, CAN_SOFT = 4;
const CAN_SHADOW_PX = 2048;
/* Which way the sun comes from (0.64.8, Ayden 2026-11-26: "the window doesnt actually cast shadows and i think thats
   because the side of the house the window is on but for an example i kind of need it, i can specify for future jobs if
   i really want to"). Room setting 'sun': Through the windows (default) turns the sun round so it always shines in
   through the room's biggest window, whatever the hour (it still rises, sets and changes colour with the time of day);
   or the real compass: which way the top of the plan faces. Look only. */
const SUN_FACES = [{ v: '', l: 'Through the windows' }, { v: 'N', l: 'Plan top faces North' }, { v: 'E', l: 'Plan top faces East' }, { v: 'S', l: 'Plan top faces South' }, { v: 'W', l: 'Plan top faces West' }];
// 0.64.466: with the house's north set (compass.js), a room's default follows it; 'win' keeps a room through its windows.
// Plan top faces N/E/S/W = north at 0/270/180/90 degrees on the plan.
const SUN_FACE_DEG = { N: 0, E: 270, S: 180, W: 90 };
function sunFaceOpts() {
  if (!(typeof compassOf === 'function' && compassOf())) return (curRoom() || {}).sun === 'win' ? [SUN_FACES[0], { v: 'win', l: 'Through the windows (kept)' }, ...SUN_FACES.slice(1)] : SUN_FACES;
  return [{ v: '', l: 'Follow the house' }, { v: 'win', l: 'Through the windows' }, ...SUN_FACES.slice(1)];
}
// For realLight, in the 3D scene: { x, z } the way out through the main window, or { m } turning compass (east, south)
// into the scene's (x, z). Null: plan top is north, as before.
function sunFacing() {
  const rm = typeof curRoom === 'function' ? curRoom() : null; if (!rm) return null;
  const M = (typeof HOUSE3 === 'object' && HOUSE3.M && HOUSE3.M[rm.id]) || { c: 1, s: 0, x: 0, y: 0 };
  const dir = (x, y) => ({ x: M.c * x - M.s * y, z: M.s * x + M.c * y });
  const k = rm.sun || '';
  // North on the plan (degrees clockwise from the top): the room's own pick, else the house's north (compass.js).
  // East is north turned a quarter clockwise on the plan, south the other way from north; both into the scene.
  const toM = (ex, ey, sx, sy) => { const e = dir(ex, ey), so = dir(sx, sy); return { m: [e.x, so.x, e.z, so.z] }; };
  if (SUN_FACE_DEG[k] !== undefined) { const t = SUN_FACE_DEG[k] * Math.PI / 180; return toM(Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t)); }
  if (k !== 'win' && typeof northScene === 'function') {
    const n = northScene(rm);
    // Already in the scene's turn: east and south straight into (x, z).
    if (n !== null) { const t = n * Math.PI / 180, ex = Math.cos(t), ez = Math.sin(t), sx = -Math.sin(t), sz = Math.cos(t); return { m: [ex, sx, ez, sz] }; }
  }
  const ws = (rm.walls || []).filter(w => !w.hidden); if (!ws.length || typeof fixtInner !== 'function') return null;
  const xs = ws.flatMap(w => [w.x1, w.x2]), ys = ws.flatMap(w => [w.y1, w.y2]), mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
  let best = null, bestA = 0;
  (rm.fixtures || []).forEach(f => {
    if (f.kind !== 'window') return; const w = ws.find(x => x.id === f.wall); if (!w) return;
    const [a0, a1, z0, z1] = fixtInner(f), A = (a1 - a0) * (z1 - z0); if (!(A > bestA)) return;
    const g = wg(w), a = (a0 + a1) / 2, cx = w.x1 + g.u.x * a, cy = w.y1 + g.u.y * a, out = (cx - mx) * g.n.x + (cy - my) * g.n.y >= 0 ? 1 : -1;
    bestA = A; best = dir(g.n.x * out, g.n.y * out);
  });
  return best;
}
// The sun's direction (x east, y up, z south) turned to the room's facing F.
function sunTurn(d, F) {
  if (!F) return d;
  if (F.m) { const [a, b, c, e] = F.m; return new THREE.Vector3(a * d.x + b * d.z, d.y, c * d.x + e * d.z).normalize(); }
  // Straight through the window would light only a narrow strip; a little to the side, the way the hour leans.
  const h = Math.hypot(d.x, d.z) || 0.01, side = Math.max(-0.5, Math.min(0.5, d.x)), px = -F.z, pz = F.x;
  return new THREE.Vector3((F.x + px * side) * h, d.y, (F.z + pz * side) * h).normalize();
}
function addLights3d(v, R3, layerOn, ceilOn) {
  // 0.64.487: wall lights that cast a shadow (a picture light over a shelf; at most 2) take theirs from the cans' 4 spot
  // shadows (LAMPS3.shS), so a view never has more shadows than lightRig3 (view3d.js) sets every look up for.
  let wallSh = 0;
  if (R3) AUTO_CEIL.n = 0;
  if (winOnly3(R3)) { windowSky3(v); winSeal3(v); }
  if (!layerOn) return;
  // 0.64.35 (Ayden 2026-11-28: "i want the lights to be on unless i turn it off"): every ceiling light, automatic and
  // regenerated cans too, stays on with Only through windows; Walk's Lights off turns them off.
  let lamps = 0, canN = 0;
  const pts = [];
  // aim: [x, y, z, cone half angle] makes it a spot light shining at that point (same cost as a point light).
  const lamp = (grp, col, x, y, z, k, dist, ceiling, aim) => {
    if (!R3 || lamps >= Math.min(MAX_LAMPS, LAMPS3.cap)) return null;
    const pl = aim ? new THREE.SpotLight(new THREE.Color(col), k, dist, aim[3], 0.7, 2) : new THREE.PointLight(new THREE.Color(col), k, dist, 2); pl.position.set(x, y, z); grp.add(pl); lamps++;
    if (aim) { pl.target.position.set(aim[0], aim[1], aim[2]); grp.add(pl.target); }
    if (ceiling) pts.push(pl);
    return pl;
  };
  // The first few ceiling lights cast soft shadows (under wall cabinets, beside tall ones), so a room lit by its
  // ceiling lights looks different from one lit by a window. Phones and tablets skip this for speed.
  // 0.64.467 (Ayden 2026-12-16, Covered Bridge at night: "lights directly above but the shadows are still here", "its
  // runnin so bad in walk now"): the first four hanging fixtures (pendants, chandeliers, flush lights) took the shadows
  // before the cans: a bare bulb shining all round, so each drew six shadow pictures every redraw (point light) and threw
  // long bands of the island and counters across the floor that the cans overhead couldn't light away. A real pendant
  // has a shade and the cans light the floor, so the cans now take the shadows (one picture each, straight down) and
  // hanging fixtures cast them only in a room with no cans.
  // 0.64.522: every lamp that could cast a shadow is set up for it and marked (shKind), whether or not the house's share
  // reached it, so Walk can hand the shadows to the lamps round the walker (walk3d.js walkShadowPlan).
  const ptShadows = () => { let n = 0; if (typeof aoCoarse === 'function' && aoCoarse()) return;
    pts.forEach(pl => {
      pl.shadow.mapSize.set(512, 512); pl.shadow.bias = -0.002; pl.shadow.normalBias = SHADOW_NB; pl.shadow.radius = 3; pl.shadow.camera.near = 1; pl.shadow.camera.far = pl.distance; pl.userData.shKind = 'P';
      if (n >= 4 || !(LAMPS3.sh > 0)) return;
      pl.castShadow = true; n++; LAMPS3.sh--; }); };
  const KS = lightK('strip'), KC = lightK('ceiling');
  // 0.64.465 (Ayden 2026-12-16, Covered Bridge: "none of the sconces are on"): a 3D view holds only so many lights
  // (MAX_LAMPS, and fewer per room when joined rooms are drawn as one house: LAMPS3.cap). They went first come, first
  // served, so LED strips and wall lights (drawn first) used them up and the cans after them got none. Now hanging
  // fixtures and cans take theirs first; strips and wall lights take what's left (later), and each always shows lit
  // (its glow and the wash of light on the wall) even without a light of its own.
  const later = [];
  roomLights().forEach(l => {
    if (l.kind !== 'strip') return;
    const c = stripCab(l), w = c && wall(c.wall); if (!w) return;
    const grp = wallGroup(w, c.side, c.side === 1 ? c.off : c.off + c.w, c.outset || 0), D = c.d, len = stripLen(c), col = lightColor(lightTempOf(l));
    const spot = { under: [-0.2, D - 2.5, -3], top: [c.h + 0.2, D - 3, 6], inside: [c.h - 1.2, D - 2, -4], toe: [1.2, D - 4, 2] }[l.where] || [-0.2, D - 2.5, -3];
    const [y, z, ly] = spot, m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.3, 0.6), glowMat(glowCol(col, KS)));
    m.position.set(c.w / 2, c.elev + y, z); m.userData.noBounds = true; m.userData.layer = 'lights'; grp.add(m);
    // A soft wash on the wall below (or above) the strip, so the light shows even on white cabinets in daylight.
    if ((l.where === 'under' || l.where === 'top') && KS > 0.05) {
      const wh = l.where === 'under' ? Math.min(20, Math.max(8, c.elev - 36)) : 14;
      const wash = new THREE.Mesh(new THREE.PlaneGeometry(len + 4, wh), washMat(col, l.where === 'top'));
      wash.position.set(c.w / 2, l.where === 'under' ? c.elev - wh / 2 : c.elev + c.h + wh / 2, 0.15); wash.userData.noBounds = true; wash.userData.layer = 'lights'; wash.renderOrder = 2; grp.add(wash);
    }
    const n = len > 30 ? 2 : 1;
    for (let i = 0; i < n; i++) later.push(() => lamp(grp, col, c.w * (i + 1) / (n + 1), c.elev + y + ly, z + 2, (l.where === 'top' ? 1.2 : 1.8) * KS, 40));
    grp.userData.noBounds = true; lgTag(grp, lightGroupOf(l)); v.root.add(grp);
  });
  const hgt0 = ceilHeight();
  // Regenerated cans light the room like the automatic pucks (a few real lights for many glowing discs), so the
  // look stays the same and a big room doesn't add a light per can.
  // 0.64.463 (Ayden 2026-12-16, Covered Bridge: "all very bright"): every recessed can lights the same way, placed or
  // regenerated. Before, only regenerated (auto) cans shone the can beam; a can placed by hand (or from the plans) got
  // a bare point light shining all round at full strength, so 14 placed cans lit the ceiling and walls like 14 bulbs.
  const isPuck = l => R3 && l.kind === 'ceiling' && (l.style || 'can') === 'can';
  roomLights().forEach(l => {
    if (l.kind !== 'ceiling' || isPuck(l)) return;
    // 0.64.105: hung from the ceiling over its spot (a stepped ceiling has more than one height).
    const hgt = typeof ceilLowAt === 'function' ? ceilLowAt(+l.x || 0, +l.y || 0) : typeof ceilAt === 'function' ? ceilAt(+l.x || 0, +l.y || 0) : hgt0; // 0.64.430: under a soffit, its bottom
    const col = lightColor(lightTempOf(l)), g = new THREE.Group(); g.position.set(+l.x || 0, 0, +l.y || 0); g.userData.noBounds = true;
    if (l.style === 'model') {
      const b = lightModelBox(l), m = typeof modelMesh === 'function' ? modelMesh(b.key, b.w, b.h, b.d) : null, bottom = hgt - b.h;
      if (m && l.color && typeof modelTint === 'function') modelTint(m, l.color);
      let at = null;
      if (m) {
        const t = new THREE.Group(); m.position.set(-b.w / 2, bottom, -b.d / 2); t.add(m); t.rotation.y = (+l.rot || 0) * Math.PI / 180; g.add(t);
        // 0.64.477 (Ayden 2026-12-16: "i kinda wish the pendant lighting would look like real lights inside those"): the
        // model's bulbs (modelBulbs3) glow, and its light comes from them, so the inside of each shade is lit.
        const q = R3 && KC > 0.001 && modelBulbs3(m, col, KC, g); if (q) { at = q.at; const cy = bulbBalls3(q.B, g, col, KC, m); if (cy != null) at.y = cy; }
        if (R3 && KC > 0.001) modelShades3(m, col, KC);
      }
      if (at) lamp(g, col, at.x, at.y, at.z, 1.3 * KC, 200, true);
      else lamp(g, col, 0, bottom - 1, 0, 1.3 * KC, 200, true);
    } else if (l.style === 'pendant') {
      const drop = Math.max(6, +l.drop || 30), bottom = hgt - drop;
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, drop - 5, 6), flat3('#2b2b2b')); cord.position.y = bottom + 5 + (drop - 5) / 2; g.add(cord);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(5, 5, 24, 1, true), shadeMat()); shade.position.y = bottom + 2.5; g.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8), glowMat(glowCol(col, KC))); bulb.position.y = bottom + 0.8; g.add(bulb);
      lamp(g, col, 0, bottom - 1, 0, 1.3 * KC, 200, true);
    } else if (isFan(l)) {
      // A 10" white grille with slots, flush with the ceiling; no lamp.
      const gm = flat3('#f1f0ec'), sm = flat3('#3b3b3b');
      const plate = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.35, 10.5), gm); plate.position.y = hgt - 0.18; g.add(plate);
      for (let i = -3; i <= 3; i++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(8, 0.05, 0.45), sm); sl.position.set(0, hgt - 0.37, i * 1.1); g.add(sl); }
    } else {
      const r = l.style === 'flush' ? 6 : 2.6;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l.style === 'flush' ? 1.6 : 0.3, 24), glowMat(glowCol(col, KC))); disc.position.y = hgt - (l.style === 'flush' ? 0.8 : 0.16); g.add(disc);
      lamp(g, col, 0, hgt - 4, 0, 1.3 * KC, 220, true);
    }
    g.traverse(o => { o.userData.layer = 'lights'; o.userData.noBounds = true; });
    lgTag(g, lightGroupOf(l)); v.root.add(g);
  });
  // 0.64.463: wall lights (sconces, picture lights, vanity bars; fixtures of kind walllight): each lights from just in
  // front of its middle, softer than a ceiling light, at the room's ceiling Strength and Color.
  if (R3 && KC > 0.001 && typeof fixtList === 'function') fixtList().forEach(f => {
    const w = f.kind === 'walllight' && wall(f.wall); if (!w) return;
    const grp = wallGroup(w, f.side, f.side === 1 ? f.off : f.off + f.w, typeof fixtShift === 'function' ? fixtShift(f) : f.outset || 0);
    // 0.64.468 (Ayden 2026-12-16: "im not sure the wall lights give off light in the right direction or even in the right
    // way"): each kind of wall light throws its light the way the real one does (WALL_BEAMS by preset, wallBeam):
    // a drum shade up and down, a shade or cone down, a bowl up, glass all round, a vanity bar or reflector forward
    // along its length, a picture light down onto the wall under it. One light each (a spot light where it shines one
    // way), and the shape it lights on the wall drawn as a wash, so it reads right even when the room has no light left.
    const col = lightColor(lightTemp('ceiling')), B = wallBeam(f), E = +f.elev || 0, mid = E + f.h / 2, x = f.w / 2, k = WALL_LAMP_K * KC;
    const top = E + f.h, bot = E, out = Math.max(2, f.d * 0.6);
    // 0.64.487 (Ayden 2026-12-16, tea wall picture lights over the floating shelves: "lighting goes through shelves and is
    // not wide enough the light feels very focused"): what stands on the wall under (or over) a wall light stops its
    // light: the wash drawn on the wall ends at the first shelf or cabinet under it (wallLightGap), and a lamp shining
    // one way with something in its reach casts a shadow, so the shelf is lit on top and the wall under it isn't.
    // A picture light's beam opens wide (about 100°, was 70°) like a real one, washing the wall wider than the light.
    const gap = wallLightGap(f), oneWay = ((B === 'down' || B === 'picture') && gap.below < 60) || (B === 'up' && gap.above < 60);
    const can = oneWay && !(typeof aoCoarse === 'function' && aoCoarse()), mine = can && wallSh < 2 && LAMPS3.shS > wallSh; if (mine) wallSh++;
    const sh = pl => {
      if (!pl || !can) return;
      pl.shadow.mapSize.set(512, 512); pl.shadow.bias = -0.002; pl.shadow.normalBias = SHADOW_NB; pl.shadow.radius = 3; pl.shadow.camera.near = 0.5; pl.shadow.camera.far = pl.distance; pl.userData.shKind = 'S'; pl.userData.shWall = true;
      if (mine && LAMPS3.shS > 0) { pl.castShadow = true; LAMPS3.shS--; }
    };
    if (B === 'updown') later.push(() => lamp(grp, col, x, mid, out, k, 120, false));
    else if (B === 'down') later.push(() => { const pl = lamp(grp, col, x, bot + 0.5, out, k * 1.4, 120, false, [x, 0, out + 10, 1.0]); if (gap.below < 60) sh(pl); });
    else if (B === 'up') later.push(() => { const pl = lamp(grp, col, x, top - 0.5, Math.max(1.5, f.d * 0.5), k * 1.4, 120, false, [x, top + 60, 4, 1.0]); if (gap.above < 60) sh(pl); });
    else if (B === 'picture') later.push(() => { const pl = lamp(grp, col, x, bot, f.d, k * 1.2, 80, false, [x, bot - 24, 0, 0.9]); if (gap.below < 60) sh(pl); });
    else if (B === 'bar') later.push(() => lamp(grp, col, x, mid, f.d + 3, k * 1.2, 120, false));
    else later.push(() => lamp(grp, col, x, mid, f.d + 2, k, 120, false));
    if (KC > 0.05) {
      // A wash cut short by a shelf keeps its shape: only the part of the fan down to the shelf is drawn (wallFanGeo3).
      const gc = glowCol(col, KC), wsh = (w, h, cx, cy, up, full) => { const m = new THREE.Mesh(wallFanGeo3(Math.min(1, h / (full || h)), up), fanMat3(gc, up)); m.scale.set(w, h, 1); m.position.set(cx, cy, 0.2); m.renderOrder = 2; grp.add(m); };
      const fw = Math.max(12, f.w * 3.1); // the fan starts as wide as the shade (a third of it) and flares out
      const hu = Math.min(24, gap.above), hd = Math.min(30, gap.below);
      if ((B === 'updown' || B === 'up') && hu > 1) wsh(fw, hu, x, top + hu / 2, true, 24);
      if ((B === 'updown' || B === 'down') && hd > 1) wsh(fw, hd, x, bot - hd / 2, false, 30);
      if (B === 'picture' && hd > 1) wsh(Math.max(16, f.w * 3), hd, x, bot - hd / 2, false, 30);
      if (B === 'bar') { const hl = new THREE.Mesh(wallHaloGeo3(), haloMat3(gc)); hl.scale.set(f.w / 2 + 8, f.h / 2 + 8, 1); hl.position.set(x, mid, 0.2); hl.renderOrder = 2; grp.add(hl); }
      if (B === 'glass') { const r = Math.max(8, Math.max(f.w, f.h) * 1.1), hl = new THREE.Mesh(wallHaloGeo3(), haloMat3(gc)); hl.scale.set(r, r, 1); hl.position.set(x, mid, 0.2); hl.renderOrder = 2; grp.add(hl); }
    }
    grp.userData.noBounds = true; grp.traverse(o => { o.userData.layer = 'lights'; o.userData.noBounds = true; }); lgTag(grp, lightGroupOfFix(f)); v.root.add(grp);
  });
  // Recessed cans, automatic or regenerated (0.63.42, Ayden 2026-11-25: "lights dont line up or work... they work but
  // not all of them"). Before, at most 6 cans carried a light, hung 4" under the ceiling, so bright spots on the
  // ceiling sat between cans and the rest stayed dark. Now each can (up to CAN_LAMPS) shines a spot light straight
  // down from its trim, so the light falls under it, and every can gets a soft glow on the ceiling round it.
  cans3();
  if (!canN) ptShadows();
  later.forEach(f => f());
  function cans3() {
  if (!R3) return;
  const saved = roomLights().filter(isPuck), H = (() => { const cl = typeof roomCeiling === 'function' ? roomCeiling() : {}; return +cl.h > 0 ? +cl.h : hgt0; })();
  const hAt = l => typeof ceilLowAt === 'function' ? ceilLowAt(+l.x || 0, +l.y || 0) : typeof ceilAt === 'function' ? ceilAt(+l.x || 0, +l.y || 0) : H;
  const P = saved.length ? saved.map(l => ({ x: +l.x || 0, y: +l.y || 0, h: hAt(l), col: lightColor(lightTempOf(l)), g: lightGroupOf(l) })) : ceilOn ? autoPucks().map(p => ({ ...p, g: 'cans' })) : [];
  if (!P.length) return;
  AUTO_CEIL.n = canN = P.length;
  const col = lightColor(lightTemp('ceiling'));
  // A disc facing down only, so looking in from above the room shows no floating dots.
  puckGeo3 = puckGeo3 || new THREE.CircleGeometry(CAN_BEAM.r, 20).rotateX(Math.PI / 2);
  // 0.64.477: the lamps the strips and wall lights will take (later) are kept for them: cans stand for each other (one
  // lamp lights for the cans round it, that much brighter), a sconce has no one else to light for it.
  const coarse = typeof aoCoarse === 'function' && aoCoarse(), room = Math.max(0, Math.min(MAX_LAMPS, LAMPS3.cap) - lamps);
  const budget = Math.min(coarse ? 8 : CAN_LAMPS, Math.max(Math.min(2, room), room - later.length));
  // 0.64.464: cans on different switches light apart (each switch its own lamps, its share of the lamps and of the
  // bounce), so turning one switch off darkens only its cans. All on one switch (the usual): exactly as before.
  const sets = new Map(); P.forEach(p => { if (!sets.has(p.g)) sets.set(p.g, []); sets.get(p.g).push(p); });
  const bounce = Math.min(CAN_BOUNCE.max, CAN_BOUNCE.k * Math.sqrt(P.length)) * KC;
  let left = budget, sh = 0;
  [...sets].forEach(([gid, Q], si) => {
    const g = new THREE.Group(); g.userData.noBounds = true;
    Q.forEach(p => {
      const m = new THREE.Mesh(puckGeo3, glowMat(glowCol(p.col || col, KC))); m.position.set(p.x, p.h - 0.05, p.y); g.add(m);
      if (KC > 0.05) { const hl = new THREE.Mesh(haloGeo3(), haloMat3(p.col || col)); hl.position.set(p.x, p.h - 0.1, p.y); hl.renderOrder = 2; g.add(hl); }
    });
    const share = si === sets.size - 1 ? left : Math.max(budget > 0 ? 1 : 0, Math.round(budget * Q.length / P.length));
    const lit = Math.min(Q.length, Math.max(0, Math.min(left, share))), step = Q.length / Math.max(1, lit); left -= lit;
    // More cans than lamps (very big rooms): each lamp stands for the cans round it and is that much brighter.
    const k = CAN_K.k * (Q.length / Math.max(1, lit)) * KC;
    for (let i = 0; i < lit; i++) {
      const p = Q[Math.floor(i * step + step / 2)], dist = p.h * 3;
      const sl = new THREE.SpotLight(new THREE.Color(p.col || col), k, dist, CAN_BEAM.angle, CAN_BEAM.penumbra, 1.2);
      sl.position.set(p.x, p.h - 0.6, p.y); sl.target.position.set(p.x, 0, p.y); sl.userData.puck = true;
      // A few cast shadows (under wall cabinets, beside talls).
      // 0.64.639 (Ayden 2026-12-21, iPad: "the lighting is rough"): phones and tablets skipped it, so the cans lit the
      // counters under the uppers and left bright spots on the tops. They now get two (the PC four), at half the size.
      // 0.64.22 (Ayden 2026-11-26: lines across the island end panel): the can's cone is 160° wide, so its 512 px shadow
      // picture was over an inch a pixel at the cabinets and striped flat faces it grazes. The shadow now covers the
      // middle of the cone (focus) in a 1024 px picture, about six times finer; past it the light fades out anyway.
      {
        sl.shadow.mapSize.set(coarse ? CAN_SHADOW_PX / 2 : CAN_SHADOW_PX, coarse ? CAN_SHADOW_PX / 2 : CAN_SHADOW_PX); sl.shadow.focus = CAN_FOCUS; sl.shadow.bias = -0.0015; sl.shadow.normalBias = SHADOW_NB; sl.shadow.radius = CAN_SOFT; sl.shadow.camera.near = 1; sl.shadow.camera.far = dist; sl.userData.shKind = 'S';
        if (sh < (coarse ? 2 : 4) - wallSh && LAMPS3.shS > wallSh) { sl.castShadow = true; sh++; LAMPS3.shS--; }
      }
      sl.userData.k0 = k; g.add(sl); g.add(sl.target); lamps++;
    }
    // Light from the cans bouncing off the floor and counters lights the ceiling and upper walls a little (a real room
    // with cans on isn't dark above them). Warm, even, and off with the cans (Walk's Lights off, their switch).
    const bo = new THREE.HemisphereLight(new THREE.Color(col), new THREE.Color(CAN_BOUNCE.ground), bounce * Q.length / P.length); bo.userData.puck = true; bo.userData.k0 = bo.intensity;
    // 0.64.522: every room keeps its own, but only one lights the scene: the first room's (the one the house is built
    // round); Walk shows the room's you stand in instead (walk3d.js walkCullRooms).
    bo.userData.bounceRoom = LAMPS3.amb ? 'first' : true; if (!LAMPS3.amb) bo.visible = false; g.add(bo);
    g.traverse(o => { o.userData.layer = 'lights'; o.userData.noBounds = true; });
    lgTag(g, gid); v.root.add(g);
  });
  }
}

document.addEventListener('change', e => { const s = e.target.closest && e.target.closest('.strip-where'); if (s) { ui.stripWhere = s.value; render(); } });
