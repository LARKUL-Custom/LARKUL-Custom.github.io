// A hood's front split into sections like Mozaik's Face tab (0.64.290, Ayden 2026-12-08: "still cant edit this as good as
// mozaik", with pictures of Mozaik's product editor Face tab). Click a section on the drawing (it turns red), split it top to
// bottom, side by side or both (Split), set its Type (Door, Pair, Dwr Front, Panel, Open) and Hinge, and its size (Door Size:
// Width x Height, Lock Width / Lock Height). Every section stands on the front as its own applied piece in the hood's door
// style (or its own, Overrides), so a door can sit above an open strip or a panel where the skirt goes.
// c.hoodSecs = one node: a leaf { t, hg, ds, s } or { split: 'h' (stacked top to bottom) | 'v' (side by side), kids, s }.
// s = the node's own size along its parent's split (locked); with none it shares what is left. Keys: '' the whole front,
// '0', '0.1' ... the path of kid indexes.
'use strict';

const HS_TYPES = [['door', 'Door'], ['pair', 'Pair'], ['dwr', 'Dwr Front'], ['panel', 'Panel'], ['open', 'Open']];
// The bottom section can be the Skirt (hoodshape.js builds it from that section).
const HS_SKIRT = ['skirt', 'Skirt'];
const HS_HINGE = [['', 'None'], ['L', 'Left'], ['R', 'Right'], ['T', 'Top'], ['B', 'Bottom']];
const HS_GAP = 0.125;
const hsFix = n => n && n.s !== undefined && n.s !== '' && n.s !== '*' && isFinite(+n.s) && +n.s > 0;
const hsRoot = c => c.hoodSecs || { t: 'door' };
const hsKids = n => Array.isArray(n.kids) && n.kids.length ? n.kids : null;
// The skirt section: the bottom of a front split top to bottom, Type Skirt.
function hsSkirtLeaf(c) { const R = c && c.hoodSecs; if (!R || R.split !== 'h' || !hsKids(R)) return null; const L = R.kids[R.kids.length - 1]; return !hsKids(L) && L.t === 'skirt' ? L : null; }
const hsIsBottom = (c, key) => { const R = c.hoodSecs; return !!(R && R.split === 'h' && hsKids(R) && String(key) === String(R.kids.length - 1)); };
const hsLeafOf = o => { const x = { t: o.t === 'skirt' ? 'door' : o.t || 'door' }; if (o.hg) x.hg = o.hg; if (o.ds) x.ds = o.ds; return x; };

// Every node laid out in the box (inches: x across, z up): leaves in reading order, each with its letter.
function hsLayout(c, box) {
  const all = [], leaves = [];
  const lay = (n, b, key) => {
    const e = { key, node: n, ...b, leaf: !hsKids(n) }; all.push(e);
    if (e.leaf) { e.letter = String.fromCharCode(65 + (leaves.length % 26)); leaves.push(e); return; }
    const K = n.kids, v = n.split === 'v', along = v ? b.x1 - b.x0 : b.z1 - b.z0;
    const fixed = K.reduce((a, k) => a + (hsFix(k) ? +k.s : 0), 0), stars = K.filter(k => !hsFix(k)).length;
    const share = stars ? Math.max(0, (along - HS_GAP * (K.length - 1) - fixed) / stars) : 0;
    let p = v ? b.x0 : b.z1;
    K.forEach((k, i) => {
      let s = hsFix(k) ? +k.s : share;
      if (!stars && i === K.length - 1) s = Math.max(0, v ? b.x1 - p : p - b.z0);
      lay(k, v ? { x0: p, x1: p + s, z0: b.z0, z1: b.z1 } : { x0: b.x0, x1: b.x1, z0: p - s, z1: p }, key === '' ? String(i) : key + '.' + i);
      p = v ? p + s + HS_GAP : p - s - HS_GAP;
    });
  };
  lay(hsRoot(c), box, '');
  return { all, leaves };
}
// The nodes from the root down to key (make: start the hood's own sections if it has none).
function hsPath(c, key, make) {
  if (make && !c.hoodSecs) c.hoodSecs = { t: 'door' };
  let n = hsRoot(c); const out = [n];
  if (key === '' || key == null) return out;
  for (const i of String(key).split('.').map(Number)) { const K = hsKids(n); if (!K || !K[i]) return null; n = K[i]; out.push(n); }
  return out;
}
const hsNode = (c, key, make) => { const p = hsPath(c, key, make); return p ? p[p.length - 1] : null; };
// The node whose size is the leaf's width (dim 'w') or height ('h'): the nearest one standing in a split that way.
function hsOwner(c, key, dim) {
  const p = hsPath(c, key); if (!p) return null;
  const want = dim === 'w' ? 'v' : 'h';
  for (let i = p.length - 1; i >= 1; i--) if (p[i - 1].split === want) return { node: p[i], key: String(key).split('.').slice(0, i).join('.') };
  return null;
}
// The front's box (flat, before any lean) from the hood's run, or the whole hood.
function hsBox(c) { const r = mozRun(c), F = r && (r.face || r.face0 || r.faceFrame); return F ? { x0: F.x0, x1: F.x1, z0: F.z0, z1: F.z1 } : { x0: 0, x1: c.w, z0: 0, z1: c.h }; }

/* ---------- Edits ---------- */
// Split a section n ways: 'h' stacks them top to bottom, 'v' puts them side by side, 'g' makes a 2 x 2 grid.
function hsSplit(c, key, dir, n) {
  n = Math.max(2, Math.min(12, n | 0 || 2));
  const p = hsPath(c, key, true); if (!p) return;
  if (!c.hoodDoor) c.hoodDoor = 'same';
  const nd = p[p.length - 1], par = p[p.length - 2], L = hsLeafOf(nd);
  if (dir === 'g') { const s = nd.s; Object.keys(nd).forEach(k => delete nd[k]); Object.assign(nd, { split: 'h', kids: [0, 1].map(() => ({ split: 'v', kids: [{ ...L }, { ...L }] })) }); if (s !== undefined) nd.s = s; ui.hsSel = { cab: c.id, key: (key === '' ? '' : key + '.') + '0.0' }; return; }
  if (par && par.split === dir) {
    const i = +String(key).split('.').pop();
    delete nd.s; par.kids.splice(i + 1, 0, ...Array.from({ length: n - 1 }, () => ({ ...L })));
    return;
  }
  const s = nd.s; Object.keys(nd).forEach(k => delete nd[k]);
  Object.assign(nd, { split: dir, kids: Array.from({ length: n }, () => ({ ...L })) }); if (s !== undefined) nd.s = s;
  ui.hsSel = { cab: c.id, key: (key === '' ? '' : key + '.') + '0' };
}
// Take a section out: the ones beside it share its room.
function hsDelete(c, key) {
  const p = hsPath(c, key); if (!p || p.length < 2) return 'This is the only section. Change its type instead.';
  const par = p[p.length - 2], i = +String(key).split('.').pop();
  if (p[p.length - 1].t === 'skirt') delete c.hoodSkirt;
  par.kids.splice(i, 1);
  par.kids.forEach(k => { if (k === par.kids[Math.min(i, par.kids.length - 1)]) delete k.s; });
  if (par.kids.length === 1) { const one = par.kids[0], s = par.s; Object.keys(par).forEach(k => delete par[k]); Object.assign(par, one); if (s !== undefined) par.s = s; else delete par.s; }
  const pk = String(key).split('.').slice(0, -1).join('.');
  ui.hsSel = { cab: c.id, key: hsKids(par) ? (pk === '' ? '' : pk + '.') + Math.max(0, Math.min(i, par.kids.length - 1)) : pk };
  return '';
}
// A section's width or height typed: it keeps that size ('*' or blank lets it share again).
function hsSetDim(c, key, dim, v) {
  const o = hsOwner(c, key, dim); if (!o) return;
  if (v === '*' || v === '' || v == null || !(+v > 0)) delete o.node.s; else o.node.s = r3(+v);
}
function hsLock(c, key, dim, on) {
  const o = hsOwner(c, key, dim); if (!o) return;
  if (!on) { delete o.node.s; return; }
  const e = hsLayout(c, hsBox(c)).all.find(x => x.key === o.key); if (e) o.node.s = r3(dim === 'w' ? e.x1 - e.x0 : e.z1 - e.z0);
}
function hsEqual(c) { const go = n => { delete n.s; (hsKids(n) || []).forEach(go); }; if (c.hoodSecs) { go(c.hoodSecs); delete c.hoodSecs.s; } }
// The bottom of the front left open for the skirt (Mozaik: split the face, bottom section Open at the skirt's height).
function hsSkirtFit(c) {
  const old = c.hoodSkirt && c.hoodSkirt.kind ? c.hoodSkirt : null;
  const h = r3(Math.max(0.5, (old ? (+old.h || 4) - (+old.drop || 0) : 4) - HS_GAP));
  // The skirt's settings stay the skirt's (c.hoodSkirt, hood.js); the section only says how tall it is.
  c.hoodSkirt = old || { kind: 'straight' }; delete c.hoodSkirt.h;
  if (!c.hoodDoor) c.hoodDoor = 'same';
  const root = hsNode(c, '', true), leaf = { t: 'skirt', s: h };
  if (root.split === 'h' && hsKids(root)) { const last = root.kids[root.kids.length - 1]; if (hsKids(last) || !['open', 'skirt'].includes(last.t)) root.kids.push(leaf); else { Object.keys(last).forEach(k => delete last[k]); Object.assign(last, leaf); } }
  else { const top = { ...root }; delete top.s; Object.keys(root).forEach(k => delete root[k]); Object.assign(root, { split: 'h', kids: [top, leaf] }); }
  ui.hsSel = { cab: c.id, key: String(root.kids.length - 1) };
}
// hsec:<cabinet id>:<key> for the boxes and picks on the section panel (forms.js resolve).
function hsRef(id) {
  const i = id.indexOf(':'), c = cab(id.slice(0, i)), key = id.slice(i + 1); if (!c) return null;
  const nd = hsNode(c, key, true); if (!nd) return null;
  return new Proxy(nd, { set(o, f, v) {
    if (f === 'w' || f === 'h') hsSetDim(c, key, f, v);
    else if (f === 'lockW' || f === 'lockH') hsLock(c, key, f === 'lockW' ? 'w' : 'h', !!v);
    else if (f === 't') {
      if (v === 'skirt' && !hsIsBottom(c, key)) return true;
      const wasSkirt = o.t === 'skirt';
      o.t = v; if (v !== 'door') delete o.hg; if (!c.hoodDoor) c.hoodDoor = 'same';
      // A skirt keeps a height of its own (4" unless it has one), and takes over an old Skirt box's settings.
      // A skirt section is as tall as the skirt was (4" unless set); the skirt's settings stay its own (c.hoodSkirt).
      if (v === 'skirt') { const was = hoodSkirtOf(c); if (!hsFix(o)) o.s = r3(Math.max(0.5, (was && !was.section ? was.h - was.drop : 4) - HS_GAP)); c.hoodSkirt = { kind: 'straight', ...(c.hoodSkirt || {}) }; delete c.hoodSkirt.h; }
      // A skirt section turned into something else: no skirt.
      else if (wasSkirt) delete c.hoodSkirt;
    }
    else if (v === '' || v == null) delete o[f]; else o[f] = v;
    return true;
  } });
}

/* ---------- The pieces on the front ---------- */
// Each section's applied piece(s): where (in the front's flat box), its style and material. A Pair is two doors.
function hsPieces(c, F, ds0) {
  const { leaves } = hsLayout(c, F), out = [];
  // One solid section (the rest Open): it is the hood's front and keeps the hood's own panels across (c.pSplit, as before).
  const solid = leaves.filter(L => !['open', 'skirt'].includes(L.node.t || 'door')), single = solid.length === 1;
  const d = mozDef(c.moz), np = d && d.prm && d.prm.HoodPanels !== undefined ? Math.max(1, Math.round(hoodPrm(c, 'HoodPanels'))) : 1;
  const dt = doorTpl(cabSet(c, 'doorT'));
  leaves.forEach(L => {
    const t = L.node.t || 'door'; if (t === 'open' || t === 'skirt') return;
    const mid = (L.x0 + L.x1) / 2, rects = t === 'pair' ? [[L.x0, mid - HS_GAP / 2, 'L'], [mid + HS_GAP / 2, L.x1, 'R']] : [[L.x0, L.x1, t === 'door' ? L.node.hg || '' : '']];
    // 0.64.376: a section's style through styleFor (build.js) like every front: What if, its own pick, the door template's
    // drawer front (a drawer section) or the hood's front, then the job's Door style pick (hood sections missed that one).
    const own = L.node.ds && S.doorStyles.some(x => x.id === L.node.ds) ? L.node.ds : '';
    const id = t === 'dwr' ? styleFor(c, 'drawer', own, dt.drawer && S.doorStyles.some(x => x.id === dt.drawer) ? dt.drawer : ds0.id) : own || (frontTry && (t === 'door' || t === 'pair')) ? styleFor(c, 'door', own, ds0.id) : '';
    const pick = id && id !== ds0.id ? withFinish(doorStyle(id), c) : ds0;
    rects.forEach(([x0, x1, hg], k) => {
      const fw = r3(x1 - x0), fh = r3(L.z1 - L.z0); if (!(fw > 0.25 && fh > 0.25)) return;
      const ref = single && t !== 'pair' ? `pspl:${c.id}` : `pspl:${c.id}:k${L.key || 'A'}${rects.length > 1 ? k : ''}`;
      const own = single && t !== 'pair' ? (c.pSplit || {}) : ((c.pSplit || {})[ref.split(':')[2]] || {});
      const framed = pick.type !== 'slab' && fw >= 2 * (+pick.stile || 0) + 2 && fh >= 2 * (+pick.rail || 0) + 2;
      let ds = framed ? splitDs(pick, fw, fh, 'panel', single && t !== 'pair' ? { ...own, S: splitNum(own.S) ? own.S : np - 1 } : own) : pick;
      if (grainH(c)) ds = { ...ds, grainH: true };
      const m = mat(ds.mat) || mat(finishMat(c)) || S.materials[0];
      out.push({ key: L.key, letter: L.letter + (rects.length > 1 ? k + 1 : ''), t, hinge: hg, ref, own, f: { type: 'door', x0, x1, z0: L.z0, z1: L.z1 }, fw, fh, ds, framed, m, ft: m.thick, buy: ds.source === 'buyout' || panelBuys(ds, m.id) });
    });
  });
  return out;
}
// The front that stays solid (not Open), for the skirt to sit under (mozRun, before the hood is bent).
function hsSolid(c, F) {
  const ls = hsLayout(c, F).leaves.filter(L => !['open', 'skirt'].includes(L.node.t || 'door')); if (!ls.length) return null;
  return { ...F, x0: Math.min(...ls.map(L => L.x0)), x1: Math.max(...ls.map(L => L.x1)), z0: Math.min(...ls.map(L => L.z0)), z1: Math.max(...ls.map(L => L.z1)) };
}

/* ---------- Face tab ---------- */
function hsSel(c, lay) {
  const k = ui.hsSel && ui.hsSel.cab === c.id ? ui.hsSel.key : null;
  return lay.leaves.find(L => L.key === k) || lay.leaves[0];
}
// The sections drawn over the hood's front picture: lettered, sized, the picked one red.
function hsOverlay(c, lay, sel, F) {
  // Each section's corners where they show on the front (its lean and any bend, hood.js), drawn as the box round them.
  const view = hoodFrontView(c) || ((u, v) => ({ x: u, z: v }));
  const fs = Math.max(0.9, Math.min(2, Math.max(c.w, c.h) / 26));
  return lay.leaves.map(L => {
    const P = [[L.x0, L.z0], [L.x1, L.z0], [L.x1, L.z1], [L.x0, L.z1]].map(([u, v]) => view(u, v));
    const x0 = Math.min(...P.map(p => p.x)), x1 = Math.max(...P.map(p => p.x)), z0 = Math.min(...P.map(p => p.z)), z1 = Math.max(...P.map(p => p.z));
    const w = x1 - x0, h = z1 - z0, on = sel && sel.key === L.key, t = L.node.t || 'door', sz = Math.max(0.6, Math.min(fs, w / 6, h / 3));
    const hg = t === 'door' ? L.node.hg : '', dot = (x, y) => `<circle class="hs-hg" cx="${r3(x)}" cy="${r3(y)}" r="${r3(sz * 0.35)}"/>`;
    const dots = t === 'pair' ? dot(x0 + w / 2 - sz * 0.8, -z1 + sz * 0.9) + dot(x0 + w / 2 + sz * 0.8, -z1 + sz * 0.9)
      : hg === 'L' ? dot(x0 + sz * 0.9, -z1 + sz * 0.9) : hg === 'R' ? dot(x1 - sz * 0.9, -z1 + sz * 0.9) : hg === 'T' ? dot(x0 + w / 2, -z1 + sz * 0.9) : hg === 'B' ? dot(x0 + w / 2, -z0 - sz * 0.9) : '';
    const lw = L.x1 - L.x0;
    return `<g class="fs-sec hs-sec${on ? ' on' : ''}${t === 'open' ? ' open' : ''}"><rect class="fs-hit hs-hit" data-act="hood-hs-pick" data-id="${c.id}|${L.key}" x="${r3(x0)}" y="${r3(-z1)}" width="${r3(w)}" height="${r3(h)}"><title>${t === 'skirt' ? 'Skirt' : 'Section ' + L.letter}</title></rect>${dots}
      <text class="fs-let" x="${r3(x1 - sz * 0.6)}" y="${r3(-z1 + sz * 1.3)}" font-size="${sz}" text-anchor="end">${L.letter}</text>
      ${w > sz * 5 ? `<text class="fs-dim" x="${r3(x0 + w / 2)}" y="${r3(-z0 - sz * 0.6)}" font-size="${sz}" text-anchor="middle">${fmtLen(t === 'pair' ? (lw - HS_GAP) / 2 : lw, 1)}</text>` : ''}
      ${h > sz * 4 ? `<text class="fs-dim" x="${r3(x0 + sz * 0.9)}" y="${r3(-z0 - h / 2)}" font-size="${sz}" text-anchor="middle" transform="rotate(-90 ${r3(x0 + sz * 0.9)} ${r3(-z0 - h / 2)})">${fmtLen(L.z1 - L.z0, 1)}</text>` : ''}</g>`;
  }).join('');
}
// The panel right of the drawing, as Mozaik's: Split, Type, Hinge, Door Size with its Locks, Overrides, Delete.
function hsPanel(c, lay, sel) {
  if (!sel) return '';
  const key = sel.key, R = `hsec:${c.id}:${key}`, nd = sel.node, t = nd.t || 'door', frame = !c.hoodDoor;
  const oW = hsOwner(c, key, 'w'), oH = hsOwner(c, key, 'h'), w = sel.x1 - sel.x0, h = sel.z1 - sel.z0;
  const btn = (dir, ico, label) => `<button class="btn sm icon-only hs-split" data-act="hood-hs-split" data-id="${c.id}|${key}|${dir}" title="${label}" aria-label="${label}">${ico}</button>`;
  const I = { h: '<svg viewBox="0 0 16 16" width="16" height="16"><rect x="1.5" y="1.5" width="13" height="13" fill="none" stroke="currentColor"/><path d="M1.5 8h13" stroke="currentColor"/></svg>', v: '<svg viewBox="0 0 16 16" width="16" height="16"><rect x="1.5" y="1.5" width="13" height="13" fill="none" stroke="currentColor"/><path d="M8 1.5v13" stroke="currentColor"/></svg>', g: '<svg viewBox="0 0 16 16" width="16" height="16"><rect x="1.5" y="1.5" width="13" height="13" fill="none" stroke="currentColor"/><path d="M1.5 8h13M8 1.5v13" stroke="currentColor"/></svg>' };
  const size = (dim, o, v) => o ? ctl(R, dim, hsFix(o.node) ? +o.node.s : r3(v), 'rowh', { label: dim === 'w' ? 'Width' : 'Height' }) : `<input type="text" class="num" value="${esc(fmtLen(v, 1))}" disabled aria-label="${dim === 'w' ? 'Width' : 'Height'}" title="Split the front ${dim === 'w' ? 'side by side' : 'top to bottom'} to size this">`;
  const lock = (dim, o, label) => `<label class="fs-chk"${o ? '' : ' title="Nothing beside it to share with"'}>${o ? ctl(R, dim === 'w' ? 'lockW' : 'lockH', hsFix(o.node), 'bool', { label }) : '<input type="checkbox" disabled>'}<span>${label}</span></label>`;
  const style = `<label class="fs-row"><span>Style</span>${ctl(R, 'ds', nd.ds || '', 'select', { options: [{ v: '', l: t === 'dwr' ? 'Drawer front style' : 'Front style' }, ...doorStyleOpts(nd.ds)], label: 'Section style' })}</label>`;
  return `<aside class="fs-panel hs-panel" aria-label="Section ${sel.letter}">
    <div class="fs-head"><b>Section ${sel.letter}</b><span class="muted">${fmtLen(w, 1)} × ${fmtLen(h, 1)}</span></div>
    <div class="fs-row"><span>Split</span><div class="hs-splits">${btn('h', I.h, 'Split top and bottom')}${btn('v', I.v, 'Split side by side')}${btn('g', I.g, 'Split in four')}</div></div>
    <label class="fs-row"><span>Type</span>${ctl(R, 't', t, 'select', { options: [...HS_TYPES, ...(hsIsBottom(c, key) ? [HS_SKIRT] : [])].map(([v, l]) => ({ v, l })), label: 'Type' })}</label>
    ${t === 'door' ? `<label class="fs-row"><span>Hinge</span>${ctl(R, 'hg', nd.hg || '', 'select', { options: HS_HINGE.map(([v, l]) => ({ v, l })), label: 'Hinge' })}</label>` : ''}
    ${t === 'skirt' ? hsSkirtRows(c) : ''}
    <fieldset class="fs-size"><legend>${t === 'dwr' ? 'Drawer size' : t === 'open' ? 'Opening size' : t === 'skirt' ? 'Skirt size' : 'Door size'}</legend>
      ${lock('h', oH, 'Lock height')}${lock('w', oW, 'Lock width')}
      <div class="fs-wh"><label><span>Width</span>${size('w', oW, w)}</label><i>×</i><label><span>Height</span>${size('h', oH, h)}</label></div></fieldset>
    ${t === 'open' || t === 'skirt' ? '' : style}
    <div class="hs-btns"><button class="btn sm" data-act="hood-hs-del" data-id="${c.id}|${key}"${key === '' ? ' disabled' : ''}>Delete section</button></div>
    ${frame ? `<div class="note show">The hood has Mozaik's own frame on its front. Split it or change a type and the front becomes sections in the job's door style (Face style below).</div>` : ''}
  </aside>`;
}
// The skirt section's own settings: straight or arched, how far it drops below the hood, and its sides.
function hsSkirtRows(c) {
  const R = 'hskirt:' + c.id, q = hoodSkirtRef(c.id);
  const row = (label, inner) => `<label class="fs-row"><span>${label}</span>${inner}</label>`;
  return row('Bottom', ctl(R, 'kind', q.kind, 'select', { options: [{ v: 'straight', l: 'Straight' }, { v: 'arched', l: 'Arched' }], label: 'Skirt bottom' }))
    + (q.kind === 'arched' ? row('Arch rise', ctl(R, 'rise', q.rise, 'len', { label: 'Arch rise' })) : '')
    + row('Drops below', ctl(R, 'drop', q.drop, 'len', { label: 'Drops below the hood' }))
    + row('Sides', ctl(R, 'sideMode', q.sideMode, 'select', { options: [{ v: '', l: 'Front only' }, { v: 'wrap', l: 'Wraps round the sides' }, { v: 'skirted', l: 'Skirted sides' }], label: 'Skirt sides' }))
    + `<div class="note show">The skirt is the front's bottom section, in the hood's finish: the front above stops on it.${q.sideMode === 'skirted' ? ' Skirted sides: the hood\'s sides stop on it and it carries on round in their place, flush.' : ''}</div>`;
}
// Adjust: the picked section's stiles, rails and openings (its door drawn on its own, each piece clickable).
function hsAdjust(c, sel) {
  if (!sel || typeof hoodFaces !== 'function') return '';
  const pcs = hoodFaces(c).filter(p => p.key === sel.key); if (!pcs.length) return '';
  return pcs.map(h => {
    const P = { src: c, end: null, ref: h.ref, own: h.own, w: h.fw, h: h.fh }, pk = ui.pnPick && ui.pnPick.ref === P.ref ? ui.pnPick : null;
    const svg = typeof doorRenderSVG === 'function' ? doorRenderSVG(h.ds, h.fw, h.fh, { dims: true, ...(h.framed ? { pick: pk || { k: '', i: -1 }, pickAct: 'fs-pnpick', pickRef: P.ref } : {}) }) : '';
    const mids = h.framed ? fsMidRows(P.ref, P.own, { ds: h.ds, fw: h.fw, fh: h.fh, kind: 'panel' }) : `<div class="note show">${h.ds.type !== 'slab' ? 'Too small for this style\'s frame.' : 'A flat slab. Pick a framed style to get stiles and rails.'}</div>`;
    return `<div class="psec box">${secHead('door', `Adjust ${h.letter}: stiles and rails`, 'violet')}<div class="fs-work"><div class="fs-draw fs-pdraw">${svg}</div>
      <aside class="fs-panel"><div class="fs-head"><b>${esc(h.ds.name || 'Front')}</b><span class="muted">${fmtLen(h.fw, 1)} × ${fmtLen(h.fh, 1)}</span></div>${mids}${h.framed ? fsPanelPick(P, h.ds, pk) : ''}
      <div class="note show">${h.buy ? 'Bought from the door maker in this style: it is on the door order.' : 'Made in the shop and cut with the hood.'}</div></aside></div></div>`;
  }).join('');
}
function hsAct(a, id) {
  const [cid, key = '', x] = id.split('|'), c = cab(cid); if (!c) return false;
  if (a === 'hood-hs-pick') { ui.hsSel = { cab: cid, key }; ui.pnPick = null; ui.hoodPick = null; renderQuick(); return true; }
  if (a === 'hood-hs-split') { mutate(() => hsSplit(c, key, x, 2)); renderQuick(); return true; }
  if (a === 'hood-hs-del') { let msg = ''; mutate(() => { msg = hsDelete(c, key); }); if (msg) flash(msg); renderQuick(); return true; }
  if (a === 'hood-hs-equal') { mutate(() => hsEqual(c)); renderQuick(); return true; }
  if (a === 'hood-hs-clear') { mutate(() => { delete c.hoodSecs; delete c.faceBox; Object.keys(c.pSplit || {}).filter(k => /^k/.test(k)).forEach(k => delete c.pSplit[k]); }); ui.hsSel = null; renderQuick(); return true; }
  if (a === 'hood-hs-skirt') { mutate(() => hsSkirtFit(c)); renderQuick(); return true; }
  return false;
}
