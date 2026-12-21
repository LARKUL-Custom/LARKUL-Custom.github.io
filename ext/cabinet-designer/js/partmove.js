/* ---------- Moving and turning parts in 3D (0.64.270), like Mozaik's Part Properties › Part 3D Position ----------
   Ayden 2026-12-07: "i also need the ability to move parts around in the drawing, just like mozaik ... it would be better
   if i could adjust the part and actually see it move".
   The part editor's Position tab shows the whole product in 3D with the part lit up. Its place (X left/right, Y front/back,
   Z bottom/top) and three turns (each about the product's X, Y or Z axis, in order, like Mozaik's First/Second/Third)
   can be typed, nudged with the arrows or the arrow keys, or the part dragged in the 3D view; the 3D moves as you go.
   Kept on the cabinet in c.partEdits[part].mv = { x, y, z (inches the part is moved: y + goes toward the back),
   r1, r2, r3 (degrees), a1, a2, a3 ('X' | 'Y' | 'Z') }, so it stays through size changes and rebuilds of the
   cabinet, follows the product into the room, Walk, prints and exports (cabinetMeshes), and comes off with Reset
   position or the Parts tab's Rebuild. Moving a part does not change its size, so the cut list, CNC and price stay. */
'use strict';

const PM_AX = ['X', 'Y', 'Z'];
const PM_DEF_AX = ['Y', 'Z', 'X']; // Mozaik's First, Second, Third
// Moves keep 4 places so 1/16" steps add up exactly (3 places drifted 0.0625 to 0.063 per step).
const pmR = v => Math.round(v * 1e4) / 1e4;
const pmHas = m => !!m && ['x', 'y', 'z', 'r1', 'r2', 'r3'].some(k => +m[k]);
const pmAx = (m, i) => (m && PM_AX.includes(m['a' + i]) ? m['a' + i] : PM_DEF_AX[i - 1]);

// The cut list's names of this cabinet's parts, to the keys their edits are kept under (a renamed part keeps its key).
function pmKeyMap(c) {
  const map = new Map();
  try { (buildParts(c).parts || []).forEach(q => { if (q.cabId === c.id) map.set(q.name, q.editKey || peKey(q.name)); }); } catch (_) { /* drawn anyway */ }
  return map;
}
const pmKeyOfObj = (o, map) => o.userData.addedPart || (map && map.get(o.userData.part)) || peKey(o.userData.part);
// The objects that draw one part (not their children: they go with them).
function pmObjs(grp, key, map) {
  const out = [];
  grp.traverse(o => {
    if (!o.userData.part || pmKeyOfObj(o, map) !== key) return;
    for (let a = o.parent; a && a !== grp; a = a.parent) if (a.userData.part && pmKeyOfObj(a, map) === key) return;
    out.push(o);
  });
  return out;
}
// The box round some objects in the group's own frame (the group is built at the origin, unturned).
function pmBox(grp, objs) {
  grp.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(grp.matrixWorld).invert(), b = new THREE.Box3();
  objs.forEach(o => { const w = new THREE.Box3().setFromObject(o); if (!w.isEmpty()) b.union(w.applyMatrix4(inv)); });
  return b;
}
// Mozaik's axes in the 3D group's frame: X right, Y from the front to the back (-z here), Z up (+y here).
const PM_AXV = { X: [1, 0, 0], Y: [0, 0, -1], Z: [0, 1, 0] };
function pmMatrix(mv, center) {
  const R = new THREE.Matrix4();
  [1, 2, 3].forEach(i => { const a = +mv['r' + i] || 0; if (!a) return; const v = PM_AXV[pmAx(mv, i)]; R.premultiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...v), a * Math.PI / 180)); });
  const T0 = new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z);
  const T1 = new THREE.Matrix4().makeTranslation(center.x + (+mv.x || 0), center.y + (+mv.z || 0), center.z - (+mv.y || 0));
  return T1.multiply(R).multiply(T0);
}
// Applies one part's move to its objects, each in its own parent's frame.
function pmApply(grp, objs, mv, box) {
  if (!objs.length || box.isEmpty()) return;
  const M = pmMatrix(mv, box.getCenter(new THREE.Vector3()));
  grp.updateMatrixWorld(true);
  const ginv = new THREE.Matrix4().copy(grp.matrixWorld).invert();
  objs.forEach(o => {
    const P = new THREE.Matrix4().multiplyMatrices(ginv, o.parent.matrixWorld), Pi = new THREE.Matrix4().copy(P).invert();
    o.applyMatrix4(new THREE.Matrix4().multiplyMatrices(Pi, M).multiply(P));
    o.userData.pmMoved = true;
  });
  grp.updateMatrixWorld(true);
}
// Every moved part of a cabinet, after the cabinet is drawn (cabinetMeshes in view3d.js).
function partMoves3d(c, grp, only) {
  const E = c.partEdits || {}, keys = Object.keys(E).filter(k => pmHas(E[k].mv) && (!only || only[k] === undefined));
  const over = only ? Object.keys(only).filter(k => pmHas(only[k])) : [];
  if (!keys.length && !over.length) return;
  const map = pmKeyMap(c);
  keys.forEach(k => { const objs = pmObjs(grp, k, map); pmApply(grp, objs, E[k].mv, pmBox(grp, objs)); });
  over.forEach(k => { const objs = pmObjs(grp, k, map); pmApply(grp, objs, only[k], pmBox(grp, objs)); });
}

// 0.64.447 (Ayden 2026-12-15, Covered Bridge pantry shelving: "remove the bottom"): a part left out in the part editor
// (Parts to Build unticked, or quantity 0) came off the cut list and price but was still drawn, so the room, Walk and
// prints showed a part the shop never cuts. Its 3D objects come out here, the one place every view's cabinet goes through.
function partsOff3d(c, grp) {
  const E = c.partEdits || {}, keys = Object.keys(E).filter(k => E[k] && (E[k].off || E[k].qty === 0 || E[k].qty === '0'));
  if (!keys.length) return;
  const map = pmKeyMap(c);
  keys.forEach(k => pmObjs(grp, k, map).forEach(o => { if (o.parent) o.parent.remove(o); }));
}

/* ----- The Position tab ----- */
let pmViewer = null, pmKey = '', pmFit = '';
const pmStep = () => (typeof ui.pmStep === 'number' && ui.pmStep > 0 ? ui.pmStep : 0.0625);
const pmMv = (c, key) => ((c.partEdits || {})[key] || {}).mv || {};
// Where the part is before it is moved: its box when the product is drawn as built.
function pmBase(c, key) {
  const k = JSON.stringify([c.id, c.w, c.h, c.d, c.rows, c.params, c.libParams, c.moz, c.mp, c.mozPrm, c.addParts, c.construction, c.inserts, key, Object.fromEntries(Object.entries(c.partEdits || {}).map(([n, e]) => [n, { ...e, mv: undefined }]))]);
  if (pmBase.k === k) return pmBase.v;
  let v = null;
  try { const g = cabinetMeshes0(c, {}), objs = pmObjs(g, key, pmKeyMap(c)); if (objs.length) { const b = pmBox(g, objs); if (!b.isEmpty()) v = { min: b.min.clone(), max: b.max.clone() }; } g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } catch (_) { v = null; }
  pmBase.k = k; pmBase.v = v; return v;
}
// What the boxes show: the part's left, front and bottom, measured from the cabinet's left, front and bottom.
function pmShown(c, base, mv) {
  return { x: r3(base.min.x + (+mv.x || 0)), y: r3(c.d - base.max.z + (+mv.y || 0)), z: r3(base.min.y + (+mv.z || 0)) };
}
const pmLen = v => (peMM() ? String(+(v * 25.4).toFixed(2)) : fmtLen(v, 1));
function pmPanel(c, q, e, s) {
  const base = pmBase(c, s.key), mv = e.mv || {};
  if (!base) return `<div class="note">This part is not drawn on its own in 3D, so it can't be moved here yet. It is still cut and priced as before.</div>`;
  const P = pmShown(c, base, mv), row = (k, l, sub) => `<div class="pm-row"><span class="pm-l">${l} <span class="muted">(${sub})</span></span>
    <button class="btn sm pm-nb" data-act="pm-nudge" data-id="${k},-1" title="Move ${pmLen(pmStep())} ${k === 'x' ? 'left' : k === 'y' ? 'to the front' : 'down'}" aria-label="${l} less">−</button>
    <input class="pm-in" data-k="${k}" value="${esc(pmLen(P[k]))}" aria-label="${l}">
    <button class="btn sm pm-nb" data-act="pm-nudge" data-id="${k},1" title="Move ${pmLen(pmStep())} ${k === 'x' ? 'right' : k === 'y' ? 'to the back' : 'up'}" aria-label="${l} more">+</button></div>`;
  const rot = (i, l) => `<div class="pm-row"><span class="pm-l">${l}</span>
    <button class="btn sm pm-nb" data-act="pm-turn" data-id="${i},-90" title="Turn back 90°">−90</button>
    <input class="pm-in pm-ang" type="number" step="1" data-k="r${i}" value="${+mv['r' + i] || 0}" aria-label="${l} turn, degrees">
    <button class="btn sm pm-nb" data-act="pm-turn" data-id="${i},90" title="Turn 90°">+90</button>
    <select class="pm-in pm-axis" data-k="a${i}" aria-label="${l} turn axis">${PM_AX.map(a => `<option${pmAx(mv, i) === a ? ' selected' : ''}>${a}</option>`).join('')}</select></div>`;
  const steps = [[1 / 16, '1/16"'], [1 / 8, '1/8"'], [1 / 4, '1/4"'], [1 / 2, '1/2"'], [1, '1"'], [32 / 25.4, '32 mm']];
  const moved = pmHas(mv);
  return `<div class="eyebrow">Part 3D position <span class="muted">from the cabinet's left, front and bottom</span></div>
    <div class="pm-box">${row('x', 'X', 'Left/Right')}${row('y', 'Y', 'Front/Back')}${row('z', 'Z', 'Bottom/Top')}
      <div class="pm-row"><span class="pm-l">Step</span><select class="pm-step" aria-label="Nudge step">${steps.map(([v, l]) => `<option value="${v}"${Math.abs(v - pmStep()) < 1e-6 ? ' selected' : ''}>${l}</option>`).join('')}</select></div></div>
    <div class="eyebrow">Rotation <span class="muted">about the part's middle, first then second then third</span></div>
    <div class="pm-box">${rot(1, 'First')}${rot(2, 'Second')}${rot(3, 'Third')}</div>
    <div class="note">${moved ? `Moved ${['x', 'y', 'z'].filter(k => +mv[k]).map(k => `${k.toUpperCase()} ${+mv[k] > 0 ? '+' : ''}${pmLen(+mv[k])}`).join(', ') || 'in place'}${[1, 2, 3].filter(i => +mv['r' + i]).map(i => `, turned ${+mv['r' + i]}° about ${pmAx(mv, i)}`).join('')} from where the cabinet puts it.` : 'Where the cabinet puts it.'}
      Drag the lit part in the 3D view to slide it (it snaps to the other parts' faces), or use the arrow keys: ← → for X, ↑ ↓ for Z, Page Up / Page Down for Y. Click another part to move that one.</div>
    <div class="row-actions"><button class="btn sm" data-act="pm-fronts" aria-pressed="${!!ui.pmFronts}">${ui.pmFronts ? 'Hide fronts' : 'Show fronts'}</button><button class="btn sm" data-act="pm-see" aria-pressed="${!!ui.pmSee}">See through</button>${moved ? '<button class="btn sm danger" data-act="pm-reset">Reset position</button>' : ''}</div>
    <div class="note muted">Only where it is drawn changes (3D, room, Walk, prints and exports). Its size, cut list, CNC and price stay the same, and holes in the parts round it don't follow.</div>`;
}
function pmLeft() {
  return `<div class="pe-view"><span class="muted">${esc('Drag the lit part to move it · drag anywhere else to turn the view · scroll to zoom')}</span><span class="grow"></span><button class="btn sm" data-act="pm-fit">${icon('fit')}Fit</button></div><div id="pe3d" class="pe3d"></div>`;
}
// Draws the product in the Position tab's 3D view, with the part lit up. preview: a move to show without saving it.
function pmView3D(preview) {
  const s = ui.partEdit, c = s && cab(s.cab), host = document.getElementById('pe3d'); if (!c || !host || !has3D()) return;
  if (!pmViewer) { pmViewer = new Viewer3D(host); if (!pmViewer.ok) return; pmViewer.even = true; viewers.push(pmViewer); pmHook(pmViewer); }
  if (!pmViewer.ok) return;
  pmViewer.moveTo(host);
  const fronts = !!ui.pmFronts || /door|drawer front|false front|face/i.test(s.key);
  const key = JSON.stringify(c) + '|' + s.key + '|' + fronts + '|' + !!ui.pmSee + '|' + JSON.stringify(preview || null);
  if (key === pmKey && host.contains(pmViewer.renderer.domElement)) return pmViewer.requestRender();
  pmKey = key;
  pmViewer.setReal(false); pmViewer.setBackground(cssVar('--sunk'));
  pmViewer.clear();
  const layers = fronts ? null : { fronts: false, pulls: false, glass: false };
  const g = cabinetMeshes0(c, layers ? { layers } : {});
  partMoves3d(c, g, preview ? { [s.key]: preview } : undefined);
  g.position.x = -c.w / 2; pmViewer.root.add(g);
  pmLight(g, s.key, c);
  const fit = [c.id, s.key].join('|');
  if (pmFit !== fit) { pmFit = fit; pmViewer.resize(); pmViewer.look({ x: -0.8, y: 0.5, z: 1.4 });
    // The window is laid out by the next frame: frame it again at its real size.
    requestAnimationFrame(() => { if (pmViewer && pmViewer.ok && pmFit === fit) { pmViewer.resize(); pmViewer.look({ x: -0.8, y: 0.5, z: 1.4 }); } }); }
  pmViewer.requestRender();
}
// The part being moved wears a blue glow; with See through on, everything else is faint.
const PM_LIT = {};
function pmLight(g, key, c) {
  const map = pmKeyMap(c), mine = new Set(pmObjs(g, key, map));
  g.traverse(o => {
    let on = false; for (let a = o; a && a !== g; a = a.parent) if (mine.has(a)) { on = true; break; }
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    if (on) { const m = o.material.clone(); if (m.emissive) { m.emissive = new THREE.Color(0x1f6feb); m.emissiveIntensity = 0.7; if (m.color) m.color.lerp(new THREE.Color(0x9cc2ff), 0.35); } else if (m.color) m.color.lerp(new THREE.Color(0x4a8cff), 0.5); o.material = m; o.userData.pmLit = true; }
    else if (ui.pmSee) { const m = PM_LIT[o.material.uuid] || (PM_LIT[o.material.uuid] = Object.assign(o.material.clone(), { transparent: true, opacity: 0.18, depthWrite: false })); o.material = m; }
  });
}
// Dragging the lit part, and clicking another part to move that one instead.
function pmHook(v) {
  const el = v.renderer.domElement;
  const ray = e => { const r = el.getBoundingClientRect(), rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), v.cam); return rc; };
  const hitOf = e => ray(e).intersectObjects(v.root.children, true).find(h => h.object.isMesh && h.object.visible && !(h.object.material && h.object.material.opacity < 0.5 && !h.object.userData.pmLit));
  let down = null;
  el.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !ui.partEdit || ui.partEdit.tab !== 'pos') return;
    down = { x: e.clientX, y: e.clientY };
    // The lit part is grabbed wherever it is along the ray, even behind a side, so a shelf inside can be moved.
    const isLit = o => { for (let a = o; a; a = a.parent) if (a.userData.pmLit) return true; return false; };
    const h = ray(e).intersectObjects(v.root.children, true).find(x => x.object.isMesh && x.object.visible && isLit(x.object));
    if (h) pmDrag(v, e, h);
  }, true);
  el.addEventListener('pointerup', e => {
    const d = down; down = null; const s = ui.partEdit; if (!d || !s || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) return;
    const h = hitOf(e); if (!h) return;
    let o = h.object; while (o && !o.userData.part) o = o.parent; if (!o) return;
    const c = cab(s.cab); if (!c) return; const k = pmKeyOfObj(o, pmKeyMap(c));
    if (k && k !== s.key) { s.key = k; s.sel = ''; s.pt = -1; ui.edPart = k; renderPartEdit(); }
  });
}
function pmDrag(v, e, hit) {
  const s = ui.partEdit, c = s && cab(s.cab); if (!c) return;
  e.stopPropagation(); e.preventDefault();
  const grp = v.root.children[0]; if (!grp) return; grp.updateMatrixWorld(true);
  const map = pmKeyMap(c), objs = pmObjs(grp, s.key, map); if (!objs.length) return;
  const inv = new THREE.Matrix4().copy(grp.matrixWorld).invert(), ld = v.cam.getWorldDirection(new THREE.Vector3()).transformDirection(inv);
  const ax = ['x', 'y', 'z'].reduce((b, k) => Math.abs(ld[k]) > Math.abs(ld[b]) ? k : b, 'x'), nl = new THREE.Vector3(); nl[ax] = 1;
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(nl.clone().transformDirection(grp.matrixWorld), hit.point);
  const mine = new Set(); objs.forEach(o => o.traverse(k => mine.add(k)));
  const boxes = []; grp.traverse(x => { if (x.isMesh && x.visible && !mine.has(x) && !x.userData.hw) { const b = pmBox(grp, [x]); if (!b.isEmpty()) boxes.push(b); } });
  const ob = pmBox(grp, objs), start = grp.worldToLocal(hit.point.clone()), pos0 = objs.map(o => o.position.clone());
  const mv0 = { ...pmMv(c, s.key) }; let dl = new THREE.Vector3(), moved = false;
  v.controls.enabled = false; el3(v).style.cursor = 'grabbing';
  const rc = new THREE.Raycaster();
  const move = ev => {
    const R = el3(v).getBoundingClientRect(); rc.setFromCamera(new THREE.Vector2(((ev.clientX - R.left) / R.width) * 2 - 1, -((ev.clientY - R.top) / R.height) * 2 + 1), v.cam);
    const p = rc.ray.intersectPlane(plane, new THREE.Vector3()); if (!p) return;
    const d = grp.worldToLocal(p).sub(start); d[ax] = 0;
    // Snap: a face within 3/4" of another part's face lands on it; otherwise the move is whole steps.
    ['x', 'y', 'z'].forEach(k => {
      if (k === ax) return;
      const lo = ob.min[k] + d[k], hi = ob.max[k] + d[k]; let best = 0.75, shift = null;
      boxes.forEach(b => [b.min[k], b.max[k]].forEach(t => [lo, hi].forEach(edge => { const g = Math.abs(edge - t); if (g < best) { best = g; shift = t - edge; } })));
      d[k] = shift !== null ? d[k] + shift : Math.round(d[k] / pmStep()) * pmStep();
    });
    dl = d; moved = true;
    // The move is in the cabinet's frame; each object moves in its own parent's (a drawer's group, say).
    objs.forEach((o, i) => { const Pi = new THREE.Matrix4().copy(o.parent.matrixWorld).invert().multiply(grp.matrixWorld); o.position.copy(pos0[i]).add(d.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(Pi))); });
    pmFields(c, { ...mv0, x: pmR((+mv0.x || 0) + d.x), z: pmR((+mv0.z || 0) + d.y), y: pmR((+mv0.y || 0) - d.z) });
    v.requestRender();
  };
  const up = () => {
    W.removeEventListener('pointermove', move); W.removeEventListener('pointerup', up); W.removeEventListener('pointercancel', up); if (unhook) unhook();
    v.controls.enabled = true; el3(v).style.cursor = '';
    if (!moved || !dl.length()) return;
    pmSet(c, s.key, { x: pmR((+mv0.x || 0) + dl.x), z: pmR((+mv0.z || 0) + dl.y), y: pmR((+mv0.y || 0) - dl.z) });
  };
  const W = win3(v); W.addEventListener('pointermove', move); W.addEventListener('pointerup', up); W.addEventListener('pointercancel', up);
  const unhook = typeof onAllFingersUp === 'function' ? onAllFingersUp(up) : null;
}
const el3 = v => v.renderer.domElement;
// Shows a move in the boxes while it is dragged, without drawing the panel again.
function pmFields(c, mv) {
  const s = ui.partEdit, base = s && pmBase(c, s.key); if (!base) return;
  const P = pmShown(c, base, mv);
  ['x', 'y', 'z'].forEach(k => { const i = document.querySelector(`#partedit .pm-in[data-k="${k}"]`); if (i && document.activeElement !== i) i.value = pmLen(P[k]); });
}
// Saves a change to the part's move (undoable), dropping it when the part is back where the cabinet puts it.
function pmSet(c, key, patch) {
  mutate(() => {
    const e = peEdit(c, key), mv = { ...(e.mv || {}), ...patch };
    Object.keys(mv).forEach(k => { if (mv[k] === undefined || mv[k] === '' || (/^[xyzr]/.test(k) && !+mv[k])) delete mv[k]; });
    [1, 2, 3].forEach(i => { if (!+mv['r' + i] && mv['a' + i] === PM_DEF_AX[i - 1]) delete mv['a' + i]; });
    if (pmHas(mv) || ['a1', 'a2', 'a3'].some(k => mv[k])) e.mv = mv; else delete e.mv;
    if (!Object.keys(e).length) delete c.partEdits[key];
  });
  renderPartEdit();
}
// The move the boxes now say (typed, not yet saved), for the live 3D.
function pmFromFields(c, key) {
  const base = pmBase(c, key); if (!base) return null;
  const mv = { ...pmMv(c, key) }, P = pmShown(c, base, mv);
  document.querySelectorAll('#partedit .pm-in').forEach(i => {
    const k = i.dataset.k;
    // Only the boxes changed count: the others show rounded values, and reading them back would nudge the part.
    if (i.tagName === 'INPUT' && i.value === i.defaultValue) return;
    if (/^[xyz]$/.test(k)) { const v = peValue(i.value); if (typeof v === 'number' && isFinite(v)) mv[k] = pmR((+mv[k] || 0) + (k === 'y' ? v - P.y : v - P[k])); }
    else if (/^r\d$/.test(k)) { const v = +i.value; if (isFinite(v)) mv[k] = v; }
    else if (/^a\d$/.test(k)) mv[k] = i.value;
  });
  return mv;
}
function pmAct(a, id) {
  const s = ui.partEdit, c = s && cab(s.cab); if (!c) return false;
  const mv = pmMv(c, s.key);
  switch (a) {
    case 'pm-nudge': { const [k, d] = id.split(','); pmSet(c, s.key, { [k]: pmR((+mv[k] || 0) + (+d) * pmStep()) }); return true; }
    case 'pm-turn': { const [i, d] = id.split(','); let v = ((+mv['r' + i] || 0) + (+d)) % 360; if (v > 180) v -= 360; if (v <= -180) v += 360; pmSet(c, s.key, { ['r' + i]: v }); return true; }
    case 'pm-reset': pmSet(c, s.key, { x: 0, y: 0, z: 0, r1: 0, r2: 0, r3: 0, a1: undefined, a2: undefined, a3: undefined }); return true;
    case 'pm-fronts': ui.pmFronts = !ui.pmFronts; renderPartEdit(); return true;
    case 'pm-see': ui.pmSee = !ui.pmSee; renderPartEdit(); return true;
    case 'pm-fit': if (pmViewer && pmViewer.ok) pmViewer.look({ x: -0.8, y: 0.5, z: 1.4 }); return true;
  }
  return false;
}
// Typing moves the 3D at once; Enter or leaving the box saves it.
document.addEventListener('input', ev => {
  const t = ev.target, s = ui.partEdit; if (!s || !t.classList || !t.classList.contains('pm-in')) return;
  const c = cab(s.cab); if (!c) return; const mv = pmFromFields(c, s.key); if (mv) pmView3D(mv);
});
document.addEventListener('change', ev => {
  const t = ev.target, s = ui.partEdit; if (!s || !t.classList) return;
  if (t.classList.contains('pm-step')) { ui.pmStep = +t.value; renderPartEdit(); return; }
  if (!t.classList.contains('pm-in')) return;
  const c = cab(s.cab); if (!c) return; const mv = pmFromFields(c, s.key); if (mv) pmSet(c, s.key, mv);
});
document.addEventListener('keydown', ev => {
  const s = ui.partEdit; if (!s || s.tab !== 'pos' || !$('#partedit')) return;
  if (ev.key === 'Enter' && ev.target.classList && ev.target.classList.contains('pm-in')) { ev.target.blur(); return; }
  if (ev.target && /^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName)) return;
  const K = { ArrowLeft: 'x,-1', ArrowRight: 'x,1', ArrowUp: 'z,1', ArrowDown: 'z,-1', PageUp: 'y,1', PageDown: 'y,-1' }[ev.key]; if (!K) return;
  ev.preventDefault(); ev.stopPropagation(); pmAct('pm-nudge', K);
}, true);
// Double-click a part in the cabinet editor's 3D view to open it at its Position tab.
document.addEventListener('dblclick', ev => {
  const host = ev.target.closest && ev.target.closest('#ed3d'); if (!host || typeof edViewer === 'undefined' || !edViewer || !edViewer.ok) return;
  const c = cab(peHost()); if (!c) return;
  const r = el3(edViewer).getBoundingClientRect(), rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), edViewer.cam);
  const h = rc.intersectObjects(edViewer.root.children, true).find(x => x.object.isMesh && x.object.visible); if (!h) return;
  let o = h.object; while (o && !o.userData.part) o = o.parent; if (!o) return;
  ev.stopPropagation(); ui.edPart = pmKeyOfObj(o, pmKeyMap(c)); openPartEdit(c.id, ui.edPart, 'pos');
}, true);
