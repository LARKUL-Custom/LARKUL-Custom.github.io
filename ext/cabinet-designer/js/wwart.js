// Wave Wall art on a room's walls (0.64.43, Ayden 2026-11-29: "i need an option to add this design to cabinet designer,
// and a way to add it into the right job and room instead of making it a product").
//
// w.art = [{ id, name, x, y, design, finish }] on a wall: a Wave Wall slat design (the design itself, so the job keeps
// it), hung with its left end x from the left end of the wall as the elevation shows it and its bottom y off the floor.
// Drawn in 3D, Realistic, Walk and the walk file with every slat and rail at its real depth, on the plan as a band
// as deep as the slats, and on the elevation slat by slat. Look only: nothing is cut or priced from here (Wave Wall
// makes its own CNC parts). Needs the Wave Wall extension's engine.js and wwmesh.js (loaded by index.html); without
// them the art shows as a plain box.
// Added from Carve › Wave Wall: Wave Wall's "Add to this job" button sends the design here and asks for the room and
// the wall.
'use strict';
const WWA = { cache: new Map() };
const wwaOK = () => typeof WaveWall === 'object' && typeof WWMesh === 'object';
// The built wall (every slat, rail and part) for a design, kept while the design doesn't change.
function wwaBuilt(a) {
  if (!wwaOK() || !a || !a.design) return null;
  const key = JSON.stringify(a.design);
  if (WWA.cache.has(key)) return WWA.cache.get(key);
  let B = null; try { B = WaveWall.build(WaveWall.normalize(a.design)); } catch (e) { console.warn('Wave Wall art', e); }
  if (WWA.cache.size > 30) WWA.cache.clear();
  WWA.cache.set(key, B); return B;
}
// Width along the wall, height and depth off the wall.
function wwaSize(a) {
  const d = a.design || {}, B = wwaBuilt(a);
  return { W: B ? WWMesh.extent(B).x1 : +d.W || 48, H: +d.H || 96, D: B ? B.dMax : +d.dMax || 6 };
}
const wwaFinish = { oak: '#c8955a', walnut: '#6b4428', white: '#eeeae2', black: '#2b2b2e' };
const wwaArts = w => (w && !w.hidden && !w.island && Array.isArray(w.art) ? w.art.filter(a => a && a.design) : []);

/* ---------- 3D ---------- */
function wwaMats(fin) {
  const key = 'm' + fin; if (WWA[key]) return WWA[key];
  const c = new THREE.Color(wwaFinish[fin] || wwaFinish.oak); if (c.convertSRGBToLinear) c.convertSRGBToLinear();
  const r = new THREE.Color('#cda97d'); if (r.convertSRGBToLinear) r.convertSRGBToLinear();
  return (WWA[key] = { slat: new THREE.MeshStandardMaterial({ color: c, roughness: fin === 'white' || fin === 'black' ? 0.8 : 0.6 }), rail: new THREE.MeshStandardMaterial({ color: r, roughness: 0.65 }), back: new THREE.MeshStandardMaterial({ color: 0x8f7a62, roughness: 0.9 }) });
}
// The art on wall w, on its room side (side), as a group placed on the wall; null when there is none.
function wwaMeshes3(w, side) {
  const arts = wwaArts(w); if (!arts.length) return null;
  const L = wg(w).L, grp = wallGroup(w, side, side === 1 ? 0 : L);
  arts.forEach(a => {
    const B = wwaBuilt(a), fin = a.finish || 'oak';
    let g;
    if (B) g = WWMesh.build(THREE, B, wwaMats(fin));
    else { const z = wwaSize(a); g = new THREE.Group(); g.add(box3(z.W, z.H, z.D, wwaMats(fin).slat, z.W / 2, z.H / 2, z.D / 2)); }
    g.position.set(+a.x || 0, +a.y || 0, 0.01);
    g.traverse(o => { o.userData.wwArt = a.id; });
    grp.add(g);
  });
  grp.userData.wwArt = w.id;
  return grp;
}

/* ---------- Plan and elevation ---------- */
function wwaPlanSVG() {
  let s = '';
  (S.walls || []).forEach(w => {
    const arts = wwaArts(w); if (!arts.length) return;
    const side = elevSide(w), g = wg(w), t = w.thick / 2, along = x => (side === 1 ? x : g.L - x);
    arts.forEach(a => { const z = wwaSize(a), x0 = +a.x || 0, x1 = x0 + z.W;
      const p = [wallPt(w, g, side, along(x0), t), wallPt(w, g, side, along(x1), t), wallPt(w, g, side, along(x1), t + z.D), wallPt(w, g, side, along(x0), t + z.D)];
      s += `<polygon class="wwaplan nss" points="${p.map(q => q.x + ',' + q.y).join(' ')}"><title>${esc(a.name || 'Wave Wall')}, ${fmtLen(z.W)} × ${fmtLen(z.H)}, ${fmtLen(z.D)} deep</title></polygon>`; });
  });
  return s;
}
function wwaElevSVG(w) {
  const arts = wwaArts(w); if (!arts.length) return '';
  let s = '<g class="ev-wwart" pointer-events="none">';
  arts.forEach(a => {
    const B = wwaBuilt(a), z = wwaSize(a), x0 = +a.x || 0, y0 = +a.y || 0, fill = wwaFinish[a.finish] || wwaFinish.oak;
    s += `<rect x="${x0}" y="${-(y0 + z.H)}" width="${z.W}" height="${z.H}" fill="none" stroke="#6d5a44" stroke-width=".4" stroke-dasharray="2 1"/>`;
    if (B) B.slats.filter(sl => sl.wall === 0).forEach(sl => { s += `<rect x="${x0 + sl.lx}" y="${-(y0 + (B.y0 || 0) + sl.h)}" width="${B.d.t}" height="${sl.h}" fill="${fill}" fill-opacity=".85"/>`; });
    s += `<text x="${x0 + z.W / 2}" y="${-(y0 + z.H) - 2}" text-anchor="middle" font-size="5" fill="#6d5a44">${esc(a.name || 'Wave Wall')}</text>`;
  });
  return s + '</g>';
}

/* ---------- Wall panel ---------- */
function wwaBox(w) {
  const arts = wwaArts(w); if (!arts.length) return '';
  const rows = arts.map(a => { const R = `wwart:${w.id}:${a.id}`, z = wwaSize(a);
    return `<div class="wwa-row"><div class="wwa-name"><b>${esc(a.name || 'Wave Wall')}</b><small>${fmtLen(z.W)} wide × ${fmtLen(z.H)} tall, ${fmtLen(z.D)} deep</small></div>
      <div class="grid2">${fld('From left', R, 'x', +a.x || 0, 'len')}${fld('Up from floor', R, 'y', +a.y || 0, 'len')}</div>
      ${fld('Color', R, 'finish', a.finish || 'oak', 'select', { options: [['oak', 'Oak'], ['walnut', 'Walnut'], ['white', 'White'], ['black', 'Black']].map(([v, l]) => ({ v, l })) })}
      <button class="btn sm danger" data-act="vc-art-del" data-id="${w.id}:${a.id}">${icon('trash')}Take off this wall</button></div>`; }).join('');
  return `<div class="psec box">${secHead('wall', 'Wave Wall', 'amber')}${rows}
    <div class="note">${wwaOK() ? 'Shows in 3D, Realistic, Walk, the plan and the elevation. Change the design itself in Carve › Wave Wall and add it again.' : 'Wave Wall isn\'t installed in the hub, so this shows as a plain box. Carve › Wave Wall installs it.'}</div></div>`;
}

/* ---------- Adding one from Wave Wall ---------- */
// Wave Wall (in Carve) posts { wwAdd: { name, design, finish } }. Only frames inside the Carve tab are listened to.
window.addEventListener('message', e => {
  const m = e.data; if (!m || typeof m !== 'object' || !m.wwAdd || !m.wwAdd.design) return;
  const fromCarve = [...document.querySelectorAll('#tab-carve iframe')].some(f => f.contentWindow === e.source);
  if (!fromCarve) return;
  const a = m.wwAdd, r = curRoom(), walls = (r.walls || []).filter(w => !w.hidden && !w.island);
  const sel = ui.sel && ui.sel.type === 'wall' && walls.find(w => w.id === ui.sel.id);
  const w0 = sel || walls.slice().sort((p, q) => wg(q).L - wg(p).L)[0];
  ui.wwa = { name: String(a.name || 'Wave Wall').slice(0, 60), design: a.design, finish: wwaFinish[a.finish] ? a.finish : 'oak', room: r.id, wall: w0 ? w0.id : '', x: '', y: '' };
  wwaDialog();
});
function wwaDialog() {
  let el = $('#wwadlg');
  if (!el) { el = document.createElement('div'); el.id = 'wwadlg'; el.className = 'qe-back'; el.hidden = true; document.body.appendChild(el); }
  const q = ui.wwa; if (!q) { el.hidden = true; el.innerHTML = ''; return; }
  const r = roomById(q.room) || curRoom(), walls = (r.walls || []).filter(w => !w.hidden && !w.island);
  if (!walls.some(w => w.id === q.wall)) q.wall = walls[0] ? walls[0].id : '';
  const W = +(q.design.W) || 48, H = +(q.design.H) || 96, w = walls.find(x => x.id === q.wall);
  const defX = w ? Math.max(0, (wg(w).L - W) / 2) : 0, defY = H >= 86 ? 0 : Math.max(0, 60 - H / 2);
  el.hidden = false;
  el.innerHTML = `<div class="qe qm-dlg" role="dialog" aria-modal="true" aria-labelledby="wwa-title">
    <div class="qe-head"><b id="wwa-title">${icon('plus')}Add “${esc(q.name)}” to this job</b><button class="btn sm qe-x" data-act="vc-art-close" aria-label="Close">${icon('close')}</button></div>
    <div class="qm-body">
      <label class="f"><span>Room</span><select id="wwa-room">${S.rooms.map(x => `<option value="${esc(x.id)}"${x.id === r.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <label class="f"><span>Wall</span><select id="wwa-wall">${walls.map((x, i) => `<option value="${esc(x.id)}"${x.id === q.wall ? ' selected' : ''}>Wall ${i + 1} · ${fmtLen(wg(x).L)} long</option>`).join('') || '<option value="">This room has no walls</option>'}</select></label>
      <div class="qm-grid"><label class="f"><span>From left</span><input type="text" id="wwa-x" class="num" inputmode="decimal" value="${esc(q.x === '' ? fmtLen(defX) : q.x)}"></label><label class="f"><span>Up from floor</span><input type="text" id="wwa-y" class="num" inputmode="decimal" value="${esc(q.y === '' ? fmtLen(defY) : q.y)}"></label></div>
      <div class="note show">${fmtLen(W)} wide × ${fmtLen(H)} tall. It goes on the wall as Wave Wall made it, in 3D, Realistic, Walk, the plan and the elevation. Move it later in the wall's panel.</div>
      ${q.err ? `<div class="warnbox">${esc(q.err)}</div>` : ''}
    </div>
    <div class="qe-foot"><button class="btn" data-act="vc-art-close">Cancel</button><button class="btn primary" data-act="vc-art-save">${icon('check')}Add to the wall</button></div></div>`;
}
document.addEventListener('change', e => {
  if (!ui.wwa || !e.target.closest || !e.target.closest('#wwadlg')) return;
  if (e.target.id === 'wwa-room') { ui.wwa.room = e.target.value; ui.wwa.wall = ''; ui.wwa.x = ''; wwaDialog(); }
  else if (e.target.id === 'wwa-wall') { ui.wwa.wall = e.target.value; ui.wwa.x = ''; wwaDialog(); }
});
function wwaAct(a, id) {
  if (a === 'vc-art-close') { ui.wwa = null; wwaDialog(); return true; }
  if (a === 'vc-art-save') {
    const q = ui.wwa; if (!q) return true;
    q.x = ($('#wwa-x') || {}).value || ''; q.y = ($('#wwa-y') || {}).value || '';
    const x = parseLen(q.x), y = parseLen(q.y), r = roomById(q.room), w = r && (r.walls || []).find(v => v.id === q.wall);
    if (!w) { q.err = 'Pick a wall.'; wwaDialog(); return true; }
    if (!isFinite(x) || !isFinite(y)) { q.err = 'Type the sizes like 24, 2\' or 1 1/2.'; wwaDialog(); return true; }
    const art = { id: uid('wa'), name: q.name, x: Math.max(0, x), y: Math.max(0, y), design: q.design, finish: q.finish };
    mutate(() => { (w.art = w.art || []).push(art); });
    ui.wwa = null; wwaDialog();
    if (S.roomId !== r.id) switchRoom(r.id);
    select({ type: 'wall', id: w.id }); ui.elevWall = w.id; goTab('room');
    flash(`Added “${art.name}” to ${r.name}`);
    return true;
  }
  if (a === 'vc-art-del') {
    const [wid, aid] = String(id).split(':'), w = wall(wid);
    if (w && Array.isArray(w.art)) mutate(() => { w.art = w.art.filter(x => x.id !== aid); if (!w.art.length) delete w.art; });
    return true;
  }
  return false;
}
