// 0.64.651 (Ayden 2026-12-22, Tracy Argyle: "how can we have stairs like this without custom making each one?", "give me
// a way to add trim so i can save the preset, maybe like a face editor so i can save a preset style for flat landings and
// stair risings"): stair styles and stair presets.
// - A stair style is the look of a stair, apart from its shape: the newels, balusters, handrail, the stringer and the
//   trim along the flights (the rising part) and round the landings (the flat part), an optional band under the trim,
//   and the colors of every piece. Any stair picks one (f.sty); stairs.js stair3 draws from it alone. Edited in the
//   stair's panel with a side picture of the pieces: click a piece, set its sizes (like the cabinet face editor).
// - A stair preset is a whole stair saved under a name (its shape, steps, landings, width, under-stair wall, railing and
//   style). Room tab › Stairs places it again in any job, then it is changed like any stair.
// Both are shop library lists (shoplib.js SHOP_ARRS): saved once, in every job after. The two built-in styles are the
// old Railing style picks (f.rs '' and 'iron'), so stairs drawn before keep their look.
'use strict';
const STS_BASE = {
  bal: 'wood', balEvery: 4.5, bRail: false, wallEnd: 'post', newelW: 3.5, newelCap: false, newelUp: 4, hrW: 2.5, hrH: 2.25,
  str: 'under', fH: 7.25, fT: 1.5, fOver: 1, lH: 7.25, band: false, bandH: 1.5, bandT: 0.75,
  cTread: '#a8744a', cRiser: '#f1efe9', cTrim: '#f1efe9', cRail: '#5a3a24', cNewel: '#5a3a24', cBal: '#f4f2ee', cBand: '#f1efe9',
};
const STS_BUILT = [
  { id: 'sts-white', name: 'Wood rail, white balusters' },
  { id: 'sts-iron', name: 'Wood rail and newels, black iron balusters', bal: 'iron-s', newelW: 4.5, newelCap: true, newelUp: 8, hrW: 3, hrH: 2.75, cTrim: '#b07b4a', cRail: '#b07b4a', cNewel: '#b07b4a', cBal: '#1d1c1b' },
  // 0.64.669 (Ayden 2026-12-22, Tracy Argyle site photo): stained wood all through (treads, risers, trim, rail, newels),
  // black iron S balusters curving smoothly into a bottom rail.
  { id: 'sts-stained', name: 'Stained wood, curved iron balusters on a bottom rail', wood: 'knottyAlder', bal: 'iron-s', bRail: true, newelW: 4.5, newelCap: true, newelUp: 8, hrW: 3, hrH: 2.75, cTread: '#a68c68', cRiser: '#9e8462', cTrim: '#9e8462', cRail: '#9e8462', cNewel: '#9e8462', cBal: '#1d1c1b', cBand: '#9e8462' },
];
const STS_BALS = [['wood', 'Square wood'], ['wood-turned', 'Turned wood'], ['iron-s', 'Iron, S bend'], ['iron-straight', 'Iron, straight'], ['iron-knuckle', 'Iron, single knuckle'], ['iron-basket', 'Iron, single basket']];
const STS_STRS = [['under', 'Board under the steps (steps show past it)'], ['closed', 'Closed (board covers the step ends)'], ['open', 'Open (no board, step ends show)']];
const stsIron = st => /^iron/.test(st.bal);
// Every style: the built-in ones (as changed in this job, if they were) then the shop's own.
function stairStyles() {
  const own = Array.isArray(S.stairStyles) ? S.stairStyles : [];
  return [...STS_BUILT.map(b => own.find(x => x.id === b.id) || b), ...own.filter(x => !STS_BUILT.some(b => b.id === x.id))];
}
const stairStyleId = f => (f && f.sty && stairStyles().some(x => x.id === f.sty)) ? f.sty : f && f.rs === 'iron' ? 'sts-iron' : 'sts-white';
function stairStyleOf(f) {
  const id = stairStyleId(f), b = STS_BUILT.find(x => x.id === id) || {}, s = stairStyles().find(x => x.id === id) || {};
  return { ...STS_BASE, ...b, ...s };
}
// The style as the form edits it (a built-in one is copied into the job's list the first time it's changed).
function stairStyleRef(id) {
  const own = S.stairStyles = Array.isArray(S.stairStyles) ? S.stairStyles : [];
  let s = own.find(x => x.id === id); if (s) return s;
  const b = STS_BUILT.find(x => x.id === id); if (!b) return null;
  s = { ...STS_BASE, ...clone(b) }; own.push(s); return s;
}
// One material per color (metal for iron balusters), kept between builds.
const stsMats = new Map();
function stsMat(hex, metal) {
  const k = hex + (metal ? 'm' : ''); let m = stsMats.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: metal ? 0.45 : 0.6, metalness: metal ? 0.6 : 0 }); stsMats.set(k, m); }
  return m;
}
// The materials stair3 draws with, from the style (hot: the picked look, everything).
function stairStyleMats(st, hot) {
  if (hot) return { tread: hot, riser: hot, trim: hot, rail: hot, newel: hot, bal: hot, band: hot };
  const w = hex => stsWood(st.wood, hex);
  return { tread: w(st.cTread), riser: w(st.cRiser), trim: w(st.cTrim), rail: w(st.cRail), newel: w(st.cNewel), bal: stsMat(st.cBal, stsIron(st)), band: w(st.cBand) };
}
// 0.64.683 (Ayden 2026-12-23, Tracy Argyle: "can we match the texture as well as possible"): a style's wood (st.wood, a
// veneer key such as 'rusticOak') shows that scan stained to each piece's color (grain and knots), in place of a flat color.
// Look only: stairs are not priced by species.
function stsWood(k, hex) {
  if (!k || typeof VENEER === 'undefined' || !VENEER[k] || typeof veneerLook !== 'function') return stsMat(hex);
  const key = 'w|' + k + '|' + hex; let m = stsMats.get(key);
  if (!m) { m = veneerMat3(veneerLook(k, hex, false, null), {}); stsMats.set(key, m); }
  return m;
}

/* ---------- The style's side picture (like the face editor): click a piece to edit it ---------- */
const STS_PARTS = [['newel', 'Newel posts'], ['bal', 'Balusters'], ['hr', 'Handrail'], ['flight', 'Rising trim (stringer)'], ['land', 'Landing trim'], ['band', 'Band under the trim'], ['tread', 'Treads and risers']];
function stairStyleSVG(st, sel) {
  // Three steps up to a landing, seen from the side, 1" = 1 unit; y up is negative.
  const r = 7.5, run = 10, k = 3, L = 30, zL = (k + 1) * r, ov = st.str === 'under' ? st.fOver : 0, n = v => Math.round(v * 100) / 100;
  const cls = p => `sts-p${sel === p ? ' on' : ''}`, hit = p => `data-act="v-sts-part" data-id="${p}"`;
  let s = '';
  const trimBot = st.str === 'closed' ? 0 : st.fH;
  // Treads and risers.
  let d = 'M0 0';
  for (let i = 1; i <= k; i++) d += `V${n(-i * r)}H${n(i * run)}`;
  d += `L0 0Z`; // the steps above the line of the risers' feet (open under the flight)
  s += `<path class="${cls('tread')} sts-steps" ${hit('tread')} d="${d}" fill="${esc(st.cRiser)}"/>`;
  s += `<rect class="${cls('tread')}" ${hit('tread')} x="${n(k * run)}" y="${n(-zL)}" width="${n(L)}" height="${n(zL)}" fill="${esc(st.cRiser)}"/>`;
  for (let i = 1; i <= k; i++) s += `<rect class="${cls('tread')}" ${hit('tread')} x="${n((i - 1) * run - 1)}" y="${n(-i * r)}" width="${n(run + 1)}" height="1" fill="${esc(st.cTread)}"/>`;
  s += `<rect class="${cls('tread')}" ${hit('tread')} x="${n(k * run - 1)}" y="${n(-zL)}" width="${n(L + 1)}" height="1" fill="${esc(st.cTread)}"/>`;
  // The rising trim: a board along the flight (its top at the risers' feet, or above the nosings when closed).
  if (st.str !== 'open') {
    const up = st.str === 'closed' ? r + 2 : 0, x1 = k * run, y0 = -up, y1 = -(k * r + up);
    s += `<path class="${cls('flight')}" ${hit('flight')} d="M0 ${n(y0)}L${n(x1)} ${n(y1)}L${n(x1)} ${n(y1 + st.fH)}L0 ${n(Math.min(0, y0 + st.fH))}Z" fill="${esc(st.cTrim)}"/>`;
    if (st.band) s += `<path class="${cls('band')}" ${hit('band')} d="M0 ${n(y0 + st.fH)}L${n(x1)} ${n(y1 + st.fH)}L${n(x1)} ${n(y1 + st.fH + st.bandH)}L0 ${n(Math.min(0, y0 + st.fH + st.bandH))}Z" fill="${esc(st.cBand)}"/>`;
  }
  // The landing trim: level with the landing top, down lH.
  s += `<rect class="${cls('land')}" ${hit('land')} x="${n(k * run)}" y="${n(-zL)}" width="${n(L)}" height="${n(st.lH)}" fill="${esc(st.cTrim)}"/>`;
  if (st.band) s += `<rect class="${cls('band')}" ${hit('band')} x="${n(k * run)}" y="${n(-zL + st.lH)}" width="${n(L)}" height="${n(st.bandH)}" fill="${esc(st.cBand)}"/>`;
  // Handrail, balusters and the newels at the bottom and on the landing's corner.
  const hr = s0 => -(r + s0 * r / run + 34), xN0 = run / 2, xN1 = k * run + ov + st.newelW / 2, xN2 = k * run + L - ov - st.newelW / 2;
  for (let x = xN0 + st.balEvery; x < xN1 - st.newelW / 2 - 0.5; x += st.balEvery) {
    const i = Math.min(k, Math.floor(x / run) + 1);
    s += stsBal(st, x, -i * r - 1, hr(x) + st.hrH / 2, cls, hit, n);
  }
  for (let x = xN1 + st.balEvery; x < xN2 - st.newelW / 2 - 0.5; x += st.balEvery) s += stsBal(st, x, -zL - 1, -(zL + 36) + st.hrH / 2, cls, hit, n);
  s += `<path class="${cls('hr')}" ${hit('hr')} d="M${n(xN0)} ${n(hr(xN0) - st.hrH / 2)}L${n(xN1)} ${n(hr(xN1) - st.hrH / 2)}L${n(xN1)} ${n(hr(xN1) + st.hrH / 2)}L${n(xN0)} ${n(hr(xN0) + st.hrH / 2)}Z" fill="${esc(st.cRail)}"/>`;
  s += `<rect class="${cls('hr')}" ${hit('hr')} x="${n(xN1)}" y="${n(-(zL + 36) - st.hrH / 2)}" width="${n(xN2 - xN1)}" height="${n(st.hrH)}" fill="${esc(st.cRail)}"/>`;
  const post = (x, yb, yt) => `<rect class="${cls('newel')}" ${hit('newel')} x="${n(x - st.newelW / 2)}" y="${n(yt)}" width="${n(st.newelW)}" height="${n(yb - yt)}" fill="${esc(st.cNewel)}"/>${st.newelCap ? `<rect class="${cls('newel')}" ${hit('newel')} x="${n(x - st.newelW / 2 - 0.6)}" y="${n(yt - 1.25)}" width="${n(st.newelW + 1.2)}" height="1.25" fill="${esc(st.cNewel)}"/>` : ''}`;
  const foot = -zL + st.lH + (st.band ? st.bandH : 0);
  s += post(xN0, 0, hr(xN0) - st.newelUp) + post(xN1, foot, -(zL + 36) - st.newelUp) + post(xN2, foot, -(zL + 36) - st.newelUp);
  // The floor.
  s += `<line x1="-6" y1="0" x2="${n(k * run + L + 6)}" y2="0" class="sts-floor"/>`;
  const W = k * run + L + 12, H = zL + 36 + 16;
  return `<svg class="sts-svg" viewBox="-6 ${n(-(zL + 36 + 12))} ${n(W)} ${n(H)}" role="img" aria-label="Stair style: click a piece to edit it">${s}</svg>`;
}
function stsBal(st, x, yb, yt, cls, hit, n) {
  if (!stsIron(st)) return `<rect class="${cls('bal')}" ${hit('bal')} x="${n(x - 0.6)}" y="${n(yt)}" width="1.25" height="${n(yb - yt)}" fill="${esc(st.cBal)}"/>`;
  const m = (yb + yt) / 2, w = st.bal === 'iron-s' ? 1.2 : 0;
  let s = `<path class="${cls('bal')}" ${hit('bal')} d="M${n(x)} ${n(yb)}Q${n(x + w * 2)} ${n((yb + m) / 2)} ${n(x)} ${n(m)}T${n(x)} ${n(yt)}" fill="none" stroke="${esc(st.cBal)}" stroke-width="0.7"/>`;
  if (st.bal === 'iron-knuckle') s += `<ellipse class="${cls('bal')}" ${hit('bal')} cx="${n(x)}" cy="${n(m)}" rx="0.8" ry="1.6" fill="${esc(st.cBal)}"/>`;
  if (st.bal === 'iron-basket') s += `<ellipse class="${cls('bal')}" ${hit('bal')} cx="${n(x)}" cy="${n(m)}" rx="1.4" ry="3" fill="none" stroke="${esc(st.cBal)}" stroke-width="0.5"/>`;
  return s;
}
// The fields of one piece of the style. 0.64.686 (Ayden 2026-12-23, Tracy Argyle: "the railing needs to end at the wall with
// a post"): st.wallEnd 'post' (a newel tight against the wall, rails running into it) or 'plate' (0.64.673's round plate).
function stairStylePartFields(st, p) {
  const R = 'ststy:' + st.id, col = (l, k) => fld(l, R, k, st[k], 'color');
  if (p === 'newel') return fld('Post width', R, 'newelW', st.newelW, 'len') + fld('Above the handrail', R, 'newelUp', st.newelUp, 'len') + fld('Cap on top', R, 'newelCap', !!st.newelCap, 'bool') + fld('Where a rail ends at a wall', R, 'wallEnd', st.wallEnd || 'post', 'select', { options: [{ v: 'post', l: 'A post against the wall' }, { v: 'plate', l: 'A round plate on the wall' }], wide: true }) + col('Color', 'cNewel');
  if (p === 'bal') return fld('Baluster', R, 'bal', st.bal, 'select', { options: STS_BALS.map(([v, l]) => ({ v, l })), wide: true }) + fld('Spacing (on the landings)', R, 'balEvery', st.balEvery, 'len') + fld('Bottom rail', R, 'bRail', !!st.bRail, 'bool') + col('Color', 'cBal');
  if (p === 'hr') return fld('Handrail width', R, 'hrW', st.hrW, 'len') + fld('Handrail height', R, 'hrH', st.hrH, 'len') + col('Color', 'cRail');
  if (p === 'flight') return fld('Stringer', R, 'str', st.str, 'select', { options: STS_STRS.map(([v, l]) => ({ v, l })), wide: true }) + (st.str === 'open' ? '' : fld('Board height', R, 'fH', st.fH, 'len') + fld('Board thickness', R, 'fT', st.fT, 'len') + (st.str === 'under' ? fld('Steps stand out past it', R, 'fOver', st.fOver, 'len') : '')) + col('Trim color', 'cTrim');
  if (p === 'land') return fld('Landing trim height', R, 'lH', st.lH, 'len') + col('Trim color', 'cTrim') + '<div class="note show">Its top is level with the landing; where a flight comes up to the landing, the trim on that side drops one step so it meets the stringer.</div>';
  if (p === 'band') return fld('Band under the trim', R, 'band', !!st.band, 'bool') + (st.band ? fld('Band height', R, 'bandH', st.bandH, 'len') + fld('Band thickness', R, 'bandT', st.bandT, 'len') + col('Color', 'cBand') : '');
  if (p === 'tread') return fld('Wood grain (every wood piece)', R, 'wood', st.wood || '', 'select', { options: [{ v: '', l: 'None (flat color)' }, ...Object.keys(VENEER).map(k => ({ v: k, l: VENEER[k].n }))], wide: true }) + col('Treads', 'cTread') + col('Risers and the landing block', 'cRiser');
  return '';
}
// The stair panel's Style part: pick a style, edit it (the picture and the picked piece's sizes), save as a new style,
// save the whole stair as a preset.
function stairStyleBox(f) {
  const R = 'fixt:' + f.id, id = stairStyleId(f), st = stairStyleOf(f), on = ui.stsEdit === f.id, part = ui.stsPart || 'flight';
  const opts = stairStyles().map(x => ({ v: x.id, l: x.name || 'Stair style' }));
  return `<div class="psec box">${secHead('stack', 'Stair style', 'teal')}
    <div class="grid2">${fld('Style', R, 'sty', id, 'select', { options: opts, wide: true })}</div>
    <div class="row-actions"><button class="btn sm${on ? ' on' : ''}" data-act="v-sts-edit" data-id="${esc(f.id)}" aria-pressed="${on}">${icon('edit')}${on ? 'Done editing' : 'Edit style and trim'}</button>
      <button class="btn sm" data-act="v-sts-new" data-id="${esc(f.id)}">${icon('copy')}Save as a new style</button>
      <button class="btn sm" data-act="v-stp-save" data-id="${esc(f.id)}">${icon('plus')}Save stair as preset</button></div>
    ${on ? `<div class="sts-ed">${fld('Style name', 'ststy:' + id, 'name', st.name || '', 'text', { wide: true })}
      <div class="sts-pic">${stairStyleSVG(st, part)}</div>
      <div class="row-actions sts-parts">${STS_PARTS.map(([k, l]) => `<button class="btn sm${part === k ? ' on' : ''}" data-act="v-sts-part" data-id="${k}" aria-pressed="${part === k}">${l}</button>`).join('')}</div>
      <div class="grid2">${stairStylePartFields(st, part)}</div>
      <div class="note show">Click a piece in the picture to edit it. Changes are saved to this style for every stair that uses it, in every job.${STS_BUILT.some(b => b.id === id) ? '' : ` <button class="btn sm danger" data-act="v-sts-del" data-id="${esc(id)}">${icon('trash')}Delete this style</button>`}</div></div>` : ''}
  </div>`;
}

/* ---------- Presets: a whole stair under a name ---------- */
const STP_KEYS = ['shape', 'sw', 'run', 'n', 'turn', 'h', 'up', 'rail', 'legs', 'under', 'sty', 'rs'];
function stairPresets() { return Array.isArray(S.stairPresets) ? S.stairPresets : []; }
function stairPresetSave(f) {
  const g = {}; STP_KEYS.forEach(k => { if (f[k] !== undefined) g[k] = clone(f[k]); });
  if (!g.sty) { g.sty = stairStyleId(f); delete g.rs; }
  const list = S.stairPresets = stairPresets(), base = fixtName(f) || 'Stairs';
  let name = base, i = 2; while (list.some(p => p.name === name)) name = `${base} ${i++}`;
  const p = { id: uid('stp'), name, g }; list.push(p); return p;
}
// Places preset p in the open room: on the picked wall, else the longest one, at its start, standing out from the face.
function stairPresetPlace(pid) {
  const p = stairPresets().find(x => x.id === pid); if (!p) return null;
  const sw = ui.sel && ui.sel.type === 'wall' ? wall(ui.sel.id) : null, ws = S.walls.filter(w => !w.hidden);
  const w = sw && !sw.hidden ? sw : ws.slice().sort((a, b) => wg(b).L - wg(a).L)[0]; if (!w) { flash('Draw the room\'s walls first'); return null; }
  const g = wg(w), m = typeof roomMid === 'function' ? roomMid(curRoom()) : null, side = m && ((m.x - w.x1) * g.n.x + (m.y - w.y1) * g.n.y) < 0 ? -1 : 1;
  const f = { id: uid('fx'), kind: 'stair', lib: 'st-straight', wall: w.id, side, off: 0, w: 1, d: 1, elev: 0, ...clone(p.g), name: p.name };
  S.fixtures.push(f); stairFit(f); return f;
}
// Room tab › Stairs: the presets, each with Place and Delete.
function stairPresetRows() {
  const L = stairPresets(); if (!L.length) return '<div class="note show">Save a stair as a preset from its panel (Stair style › Save stair as preset) to place it again in any job.</div>';
  return `<div class="eyebrow">Presets</div>${L.map(p => `<div class="row-actions stp-row">${fld('Name', 'stp:' + p.id, 'name', p.name, 'text')}<button class="btn sm" data-act="v-stp-place" data-id="${esc(p.id)}">${icon('plus')}Place</button><button class="btn sm danger" data-act="v-stp-del" data-id="${esc(p.id)}" aria-label="Delete preset">${icon('trash')}</button></div>`).join('')}`;
}

/* ---------- Building code check (the steps and the room) ---------- */
// IRC R311.7 (residential stairs): risers 7 3/4" at most, treads 10" at least, 36" wide, 6'8" headroom, handrail 34-38".
function stairCodeWarn(f) {
  if (!f || f.kind !== 'stair') return [];
  const d = stairDims(f), out = [];
  if (d.r > 7.75 + 0.01) out.push(`Each step goes up ${fmtLen(r3(d.r))}: code allows 7 3/4" at most. Add steps (${Math.ceil(d.h / 7.75)} or more).`);
  if (d.run < 10 - 0.01) out.push(`Treads are ${fmtLen(d.run)} deep: code wants 10" at least (plus the nosing).`);
  if (d.sw < 36 - 0.01) out.push(`The stair is ${fmtLen(d.sw)} wide: code wants 36" at least.`);
  return out;
}

/* ---------- Actions ---------- */
if (typeof vAct === 'function') {
  const vActSts = vAct;
  vAct = function (a, id) {
    if (a === 'v-sts-edit') { ui.stsEdit = ui.stsEdit === id ? null : id; render(); return true; }
    if (a === 'v-sts-part') { ui.stsPart = id; render(); return true; }
    if (a === 'v-sts-new') {
      const f = fixtById(id); if (!f) return true;
      const st = stairStyleOf(f), base = (st.name || 'Stair style').replace(/ \(copy( \d+)?\)$/, ''), names = stairStyles().map(x => x.name);
      let name = base + ' (copy)', i = 2; while (names.includes(name)) name = `${base} (copy ${i++})`;
      const nid = uid('sts');
      mutate(() => { (S.stairStyles = Array.isArray(S.stairStyles) ? S.stairStyles : []).push({ ...clone(st), id: nid, name }); f.sty = nid; delete f.rs; stairFit(f); });
      ui.stsEdit = f.id; flash(`Saved as "${name}". Rename it and change its trim here.`); return true;
    }
    if (a === 'v-sts-del') {
      const used = S.rooms.some(r => (r.fixtures || []).some(x => x.sty === id));
      mutate(() => { S.stairStyles = (S.stairStyles || []).filter(x => x.id !== id); S.rooms.forEach(r => (r.fixtures || []).forEach(x => { if (x.sty === id) delete x.sty; })); });
      flash(used ? 'Style deleted; its stairs went back to the plain style' : 'Style deleted'); return true;
    }
    if (a === 'v-stp-save') { const f = fixtById(id); if (!f) return true; let p; mutate(() => { p = stairPresetSave(f); }); flash(`Saved as preset "${p.name}". Place it from Room › Stairs in any job.`); return true; }
    if (a === 'v-stp-place') { let f; mutate(() => { f = stairPresetPlace(id); }); if (f) { ui.sel = { type: 'fixt', id: f.id }; render(); } return true; }
    if (a === 'v-stp-del') { mutate(() => { S.stairPresets = stairPresets().filter(x => x.id !== id); }); return true; }
    return vActSts(a, id);
  };
}
