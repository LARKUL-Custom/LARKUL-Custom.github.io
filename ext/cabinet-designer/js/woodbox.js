/* ---------- Drawer wood (0.63.47, Ayden 2026-11-25): pick the wood for Solid wood drawer boxes without making a template ----------
   The Drawer wood tile (Settings › Drawers, shown when Drawer materials is a solid wood template) and the cabinet's Drawer
   wood box list the common species and any solid wood already in Libraries › Materials. Picking a species the job does not
   have yet adds it once (at the template's thickness, with its wood photo). "+ Other wood…" types in any wood. The pick
   follows down like the other Settings picks, and a Look pick on drawer boxes at that level is cleared so the new wood shows
   (the Look button can still change the texture only). The material core is in core.js (WOOD_SPECIES, woodMatFor, cabDrawerMatT). */
'use strict';
const WOOD_OTHER = '__wood-other';
// The thickness solid wood sides are made at for a template (its woodT, else the thickness of what it cuts the sides from).
const woodThick = t => +(t && t.woodT) > 0 ? +t.woodT : (mat(t && t.sides) || {}).thick || 0.625;
// The template a Drawer wood dropdown belongs to: a cabinet's, a room's or the job's.
function woodRefTpl(ref) {
  if (ref.startsWith('cab:')) { const c = cab(ref.slice(4)); return drawerMatT(cabSet(c, 'drawerMatT')); }
  if (ref.startsWith('rset:')) return drawerMatT(roomSet('drawerMatT', roomById(ref.slice(5))));
  return drawerMatT(S.job.defaults.drawerMatT);
}
// One option per species: the job's material when it has that wood at this thickness, else 'wood:<name>' (added when picked).
// Solid wood the shop added by hand (no species) is listed by its own name. Sorted A to Z.
function woodOpts(thick, cur) {
  const t = +thick || woodThick(drawerMatT(S.job.defaults.drawerMatT)), seen = new Set(), out = [];
  const own = S.materials.filter(m => (m.wood || m.kind === 'solid') && !m.beam);
  const names = [...WOOD_SPECIES.map(x => x.n), ...own.filter(m => m.wood).map(m => m.wood)];
  names.forEach(n => { const k = n.toLowerCase(); if (seen.has(k)) return; seen.add(k);
    const m = own.find(x => (x.wood || '').toLowerCase() === k && Math.abs(+x.thick - t) < 0.02);
    out.push({ v: m ? m.id : 'wood:' + n, l: n }); });
  own.filter(m => !m.wood).forEach(m => out.push({ v: m.id, l: m.name }));
  // The current pick stays in the list even at another thickness.
  if (cur && !out.some(o => o.v === cur)) { const m = mat(cur); if (m) out.push({ v: cur, l: m.wood ? `${m.wood} ${fmtThick(m.thick)}` : m.name }); }
  out.sort((a, b) => a.l.localeCompare(b.l));
  return out;
}
const woodOtherOpt = () => [{ v: WOOD_OTHER, l: '+ Other wood…' }];
// What the tile and cabinet box show for the template's own wood (blank pick).
const woodTplName = t => { const m = mat(t && t.sides); return m ? (m.wood || m.name) : 'none'; };

// Sets the pick on the job, a room or a cabinet, the same way the Settings rule does (0.55.28), and lets the new wood show.
function setDrawerWood(ref, v, own) {
  const o = resolve(ref); if (!o) return;
  const t = woodRefTpl(ref), room = ref.startsWith('rset:') ? roomById(ref.slice(5)) : null, isCab = ref.startsWith('cab:');
  let n = 0, looks = 0, name = '';
  mutate(() => {
    let id = v;
    if (v && v.startsWith('wood:')) id = woodMatFor(S, v.slice(5), woodThick(t));
    else if (own) id = woodMatFor(S, own.name, own.thick, own);
    o.drawerWood = id || '';
    if (!isCab) n = setFollowDown('drawerWood', room);
    // A look pick on the drawer boxes at this level (and under it) would hide the new wood.
    const holder = isCab ? o : room || S.job;
    if (holder.tex && holder.tex.drawerBox) { delete holder.tex.drawerBox; if (!Object.keys(holder.tex).length) delete holder.tex; looks++; }
    if (!isCab && typeof texClearBelow === 'function') { const had = (room ? [room] : S.rooms).reduce((a, r) => a + (r.cabinets || []).filter(c => c.tex && c.tex.drawerBox).length + (!room && r.tex && r.tex.drawerBox ? 1 : 0), 0); texClearBelow(room ? 'room' : 'job', holder, ['drawerBox']); looks += had; }
    const m = mat(id); name = m ? (m.wood || m.name) : woodTplName(t);
  });
  flash(`Drawer boxes in ${name} for ${isCab ? 'this cabinet' : room ? room.name : 'the whole job'}${n ? `. ${n} room or cabinet pick${n === 1 ? '' : 's'} now follow it` : ''}${looks ? '. The drawer box look now comes from the wood' : ''}. Undo puts it back.`);
}
// The dropdowns: every Drawer wood change goes through setDrawerWood (adds a species when needed).
document.addEventListener('change', e => {
  const el = e.target; if (!el.matches || !el.matches('select[data-obj][data-field="drawerWood"]')) return;
  e.stopImmediatePropagation();
  const ref = el.dataset.obj;
  if (el.value === WOOD_OTHER) { const o = resolve(ref); el.value = (o && o.drawerWood) || ''; if (el.selectedIndex < 0) el.selectedIndex = 0; openWoodOther(ref); return; }
  setDrawerWood(ref, el.value);
}, true);

/* ----- + Other wood…: any wood by name, with its thickness and cost per board foot ----- */
function woodTexGuess(name) {
  const k = String(name || '').toLowerCase(), sp = WOOD_SPECIES.find(x => k.includes(x.n.toLowerCase()) || x.n.toLowerCase().includes(k));
  if (sp) return { tex: 'textures/' + sp.tex, col: sp.col };
  const words = k.split(/[^a-z]+/).filter(w => w.length > 2 && !/wood|solid|rift|plain|sawn|quarter/.test(w));
  const hit = (TEXLIB || []).find(t => !t.h && t.c === 'Wood' && words.some(w => (t.n + ' ' + t.s).toLowerCase().includes(w)));
  return hit ? { tex: 'textures/' + hit.p, col: hit.col } : { tex: null, col: '#c9a77a' };
}
function openWoodOther(ref) {
  if (typeof loadTexLib === 'function') loadTexLib();
  ui.woodDlg = { ref, name: '', thick: woodThick(woodRefTpl(ref)), bf: 8, err: '' };
  renderWoodOther();
  requestAnimationFrame(() => { const f = $('#wd-name'); if (f) f.focus(); });
}
function closeWoodOther() { ui.woodDlg = null; renderWoodOther(); }
function renderWoodOther() {
  let el = $('#wooddlg');
  if (!el) { el = document.createElement('div'); el.id = 'wooddlg'; el.className = 'qe-back'; el.hidden = true; document.body.appendChild(el); }
  const q = ui.woodDlg;
  if (!q) { el.hidden = true; el.innerHTML = ''; return; }
  const row = (l, inp) => `<label class="f"><span>${l}</span>${inp}</label>`;
  el.hidden = false;
  el.innerHTML = `<div class="qe qm-dlg" role="dialog" aria-modal="true" aria-labelledby="wd-title">
    <div class="qe-head"><b id="wd-title">${icon('plus')}Other wood</b><button class="btn sm qe-x" data-act="wd-close" aria-label="Close">${icon('close')}</button></div>
    <div class="qm-body">
      ${row('Wood', `<input type="text" id="wd-name" value="${esc(q.name)}" placeholder="Like Quartersawn white oak" maxlength="50" autocomplete="off">`)}
      <div class="qm-grid">${row('Thickness', `<input type="text" id="wd-thick" value="${esc(fmtThick(q.thick))}" inputmode="decimal" class="num">`)}${row('Cost per board foot', `<input type="text" id="wd-bf" value="${esc(String(q.bf))}" inputmode="decimal" class="num">`)}</div>
      <div class="note show">Adds it to Libraries › Materials (Solid wood) and makes the drawer boxes from it. The wood photo is guessed from the name; the Look button changes it.</div>
      ${q.err ? `<div class="warnbox">${esc(q.err)}</div>` : ''}
    </div>
    <div class="qe-foot"><button class="btn" data-act="wd-close">Cancel</button><button class="btn primary" data-act="wd-save">${icon('check')}Use this wood</button></div></div>`;
}
function saveWoodOther() {
  const q = ui.woodDlg, v = id => ($('#' + id) || {}).value || '';
  q.name = v('wd-name').trim(); const th = parseLen(v('wd-thick')), bf = parseFloat(v('wd-bf').replace(/[$,]/g, ''));
  q.thick = isFinite(th) && th > 0 ? th : NaN; q.bf = isFinite(bf) && bf >= 0 ? bf : NaN;
  const bad = !q.name ? 'Type the wood, like Walnut.' : !(q.thick > 0 && q.thick < 2) ? 'Type a thickness, like 5/8.' : !(q.bf >= 0) ? 'Type a cost per board foot (0 is fine).' : '';
  if (bad) { q.err = bad; renderWoodOther(); return; }
  const g = woodTexGuess(q.name), ref = q.ref;
  ui.woodDlg = null; renderWoodOther();
  setDrawerWood(ref, '', { name: q.name, thick: q.thick, bf: q.bf, tex: g.tex, col: g.col });
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-act^="wd-"]');
  if (b) { e.preventDefault(); e.stopImmediatePropagation(); if (b.dataset.act === 'wd-save') saveWoodOther(); else closeWoodOther(); return; }
  if (e.target.id === 'wooddlg') closeWoodOther();
}, true);
document.addEventListener('keydown', e => {
  if (!ui.woodDlg) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); closeWoodOther(); }
  else if (e.key === 'Enter' && e.target.closest && e.target.closest('#wooddlg') && e.target.tagName === 'INPUT') { e.preventDefault(); e.stopImmediatePropagation(); saveWoodOther(); }
}, true);

/* ---------- Drawer boxes library page (0.64.98, Ayden 2026-11-30: "drawers need their own category") ----------
   The drawer box templates moved here from Materials › Material templates: what each box is cut from, how it is built and
   what it costs. A solid wood template with no Price per box of its own is priced from its board footage (dbxWood in
   pricing.js); its board prices, labor and waste are set here, with a table of what common boxes come to on each price sheet. */
const DBX_SAMPLES = [[15, 21, 4], [15, 21, 6], [15, 21, 8], [15, 21, 10], [30, 21, 8], [12, 18, 4]];
function dbxSampleTable(t) {
  const ps = priceSheet(), sheets = PRICES.length ? PRICES : [ps];
  const rows = DBX_SAMPLES.map(([w, d, h]) => {
    const x = dbxWoodBox(t, ps, w, d, h), boards = dbxBoards(h, dbxWoodSet(t).lf).map(b => b + '"').join(' + ');
    return `<tr><td style="white-space:nowrap">${w}" × ${d}" × ${h}" tall</td><td>${boards}</td><td class="n">${r3(x.ft)} ft</td><td class="n">${money(x.wood)}</td><td class="n">${money(x.bottom)}</td><td class="n">${money(x.labor)}</td><td class="n">${money(x.total)}</td>${sheets.map(p => `<td class="n"><b>${money(dbxSell(x.total, p))}</b></td>`).join('')}</tr>`;
  }).join('');
  const sp = dbxSpecies(mat(t.sides)), wn = (mat(t.sides) || {}).wood || (mat(t.sides) || {}).name || 'oak';
  return `<div class="note help">How a box is priced: sides (2 × depth) plus front and back (2 × width) in linear feet, at the board as wide as the box is tall, plus ${dbxWoodSet(t).waste}% waste${Math.abs(sp - 1) > 0.001 ? `, × ${r3(sp)} for ${esc(wn)} against oak` : ''}; then the bottom by the sq ft and labor each. The labor is set so this matches the Bywater/Lewis average. Each price sheet then sells a box at its % markup, at least $15 over the average, with no cap (Pricing › Edit prices › Shelves, drawers and parts), unless the job turns the markup off. Cabinets on the job use their real box sizes.</div>
    <div style="overflow-x:auto"><table class="t"><thead><tr><th>Box (wide × deep)</th><th>Boards</th><th class="n">Feet</th><th class="n">Wood</th><th class="n">Bottom</th><th class="n">Labor</th><th class="n">Supplier average</th>${sheets.map(p => `<th class="n">${esc(p.name || 'Price')}${S.job.dbxNoUp ? ' (markup off)' : +((p.adders || {}).dbxUp) ? ` (+${+p.adders.dbxUp}%)` : ''}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
}
function renderDrawerBoxes() {
  ensureLibPrices();
  const md = S.matTemplates.drawer, usedBy = fn => allCabs().filter(fn).length, nCab = n => n ? `${n} cabinet${n === 1 ? '' : 's'}` : 'not used';
  const card = t => {
    const R = 'mtd:' + t.id, wood = woodTpl(t), set = dbxWoodSet(t), own = t.price !== '' && t.price != null;
    return `<div class="card"${wood ? ' style="grid-column:1/-1"' : ''}>${cardHead(esc(t.name), `<span class="note">${nCab(usedBy(c => cabSet(c, 'drawerMatT') === t.id))}</span>${delBtn('mtd-del', t.id, md.length < 2, '×')}`)}<div class="cardbody tplrow" data-drag="drawerMatT:${t.id}">
      <div class="tplhead">${swatch(mat(t.sides), 22)}${ctl(R, 'name', t.name, 'text', { label: 'Template name' })}</div>
      <div class="autogrid">${fld(wood ? 'Wood when no Drawer wood is picked' : 'Sides, front, back', R, 'sides', t.sides, 'select', { options: wood ? azOpts(S.materials, m => (m.kind || 'sheet') !== 'top') : matOpts('sheet') })}${fld('Bottom matches the box', R, 'botFit', t.botFit ? '1' : '', 'select', { options: [{ v: '1', l: 'Yes, 1/4 of the same' }, { v: '', l: 'No, use Bottom' }] })}${fld(t.botFit ? 'Bottom when nothing matches' : 'Bottom', R, 'bottom', t.bottom, 'select', { options: matOpts('sheet') })}${fld('Box build', R, 'box', t.box || '', 'select', { options: DRAWER_BOX_TYPES })}${fld('Price per box ($)', R, 'price', t.price ?? '', 'num', { blank: true, ph: wood ? 'by board' : String(dbxDefault(t)) })}${t.box === 'slide12' ? `${fld('Side trim below the bottom', R, 'trim', t.trim ?? 0.125, 'len')}${fld('Back notch width', R, 'notchW', t.notchW ?? 35 / 25.4, 'len')}` : ''}</div>
      ${t.box === 'slide12' ? '<div class="note help">The back gets a notch at each bottom corner as tall as the runner\'s bottom recess. The inside of the sides (not the box front, where the locking devices go) is cut back by the trim below the bottom, and the bottom groove goes that much deeper.</div>' : ''}
      ${wood ? `<div class="note help">Solid wood: the sides, front and back are the Drawer wood picked in Settings › Drawers (or on a room or cabinet).${own ? ' This template has its own Price per box, so the board prices below are not used. Clear it to price from the boards.' : ''}</div>
      <div class="autogrid">${DBX_WIDTHS.map(w => fld(`${w}" board, $ per ft`, R, 'lf' + w, t['lf' + w] ?? '', 'num', { blank: true, ph: String(DBX_WOOD.lf[w]) })).join('')}${fld('Labor each box ($)', R, 'labor', t.labor ?? '', 'num', { blank: true, ph: String(DBX_WOOD.labor) })}${fld('Waste (%)', R, 'waste', t.waste ?? '', 'num', { blank: true, ph: String(DBX_WOOD.waste) })}</div>
      ${own ? '' : dbxSampleTable(t)}` : ''}
    </div></div>`;
  };
  $('#tab-drawers').innerHTML = `<div class="pagehead"><div><h2>Drawer boxes</h2><p>Each drawer box template says what the box is cut from, how it is built and what it costs. Pick one for the job in Settings › Drawers (or on a material template, room or cabinet).</p></div><div class="row-actions"><button class="btn primary" data-act="mtd-add">${icon('plus')}New drawer box</button></div></div>
  <div class="cards">${md.map(card).join('')}</div>`;
}
