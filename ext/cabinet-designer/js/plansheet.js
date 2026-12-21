// Plan sheet beside the room (0.64.212, Ayden 2026-12-04: "side-by-side review. The plan sheet next to my render in one
// screen, so a wrong layout jumps out before a bid goes out").
//
// The Plan sheet button in the view bar splits the drawing area: the bid's sheet on the left (scroll to zoom, drag to
// move), the plan, elevation or 3D view on the right, still fully working. Bid Reader 0.53.0 and later saves each room's
// sheets as pictures (Bids/<job>/Takeoff/Sheets/) and lists them in the takeoff; the import keeps that list on the job
// (S.job.bidSheets: [{ label, path, rooms, w, h }]). Any job can also take a picture of a sheet from the computer (Add
// sheet), saved in the job's Plans & Job folder (own: true, path in Files › Cabinet Designer) or, outside the hub, in
// the job itself as a small JPEG (url).
'use strict';
const PS = { on: false, pick: {}, z: 1, x: 0, y: 0, fitFor: '', drag: null };
const psKey = n => String(n || '').trim().toLowerCase().replace(/\s*\((?:\d+(?:\s*of\s*\d+)?)\)\s*$/, '');
// The sheets for the room open now; when none name it, every sheet of the job.
function psSheets() {
  const all = (S && S.job && Array.isArray(S.job.bidSheets) ? S.job.bidSheets : []).filter(s => s && (s.path || s.url));
  const r = curRoom(), k = psKey(r && r.name);
  const mine = all.filter(s => !Array.isArray(s.rooms) || !s.rooms.length || s.rooms.some(n => psKey(n) === k));
  return mine.length ? mine : all;
}
const psUrl = s => s.url || (typeof Hub === 'undefined' || !Hub.files ? '' : s.own ? cdFiles.url(s.path) : Hub.files.url(s.path));
function psCur() {
  const list = psSheets(), r = curRoom(), id = PS.pick[r ? r.id : ''];
  return list.find(s => (s.path || s.url) === id) || list[0] || null;
}

// The Plan sheet button, drawn with the rest of the view bar (renderRoom calls this).
function psSync() {
  const box = $('#sheetctl'); if (!box) return;
  const n = psSheets().length;
  setHTML(box, `<button data-act="sheet-toggle" aria-pressed="${PS.on}" title="Plan sheet: the bid's sheet beside this view, to check the layout against it before the bid goes out${n ? '' : ' (no sheets yet: Add sheet takes a picture of one)'}">${icon(PS.on ? 'check' : 'folder')}<span>${PS.on ? 'Close sheet' : 'Plan sheet'}${n && !PS.on ? ` (${n})` : ''}</span></button>`);
  const views = $('#views'); if (views) views.classList.toggle('withsheet', PS.on);
  const card = $('#sheet-card'); if (!card) return;
  card.hidden = !PS.on;
  if (PS.on) psDraw();
}
function psDraw() {
  const card = $('#sheet-card'); if (!card) return;
  const list = psSheets(), s = psCur(), r = curRoom();
  const head = `<div class="sheethead">
      ${list.length ? `<select id="sheetsel" aria-label="Plan sheet">${list.map(x => `<option value="${esc(x.path || x.url)}"${x === s ? ' selected' : ''}>${esc(x.label || 'Sheet')}</option>`).join('')}</select>` : `<span class="note">No plan sheet for ${esc((r && r.name) || 'this room')} yet.</span>`}
      <span class="sheetsp"></span>
      ${s ? `<button class="btn sm" data-act="sheet-zoom" data-id="out" title="Zoom out" aria-label="Zoom out">−</button><button class="btn sm" data-act="sheet-zoom" data-id="fit" title="Whole sheet">Fit</button><button class="btn sm" data-act="sheet-zoom" data-id="in" title="Zoom in" aria-label="Zoom in">+</button>` : ''}
      ${S.job && S.job.bidReview && S.job.bidReview.path && typeof Hub !== 'undefined' && Hub.files ? `<a class="btn sm" href="${esc(cdFiles.url(S.job.bidReview.path))}" target="_blank" rel="noopener" title="Bid Reader's review PDF: every sheet it used, with the suspected issues on each (in Plans &amp; Job)">Bid review PDF</a>` : ''}
      <label class="btn sm" title="Add a picture of a plan sheet (PNG or JPEG) from this computer to this room">Add sheet<input type="file" accept="image/*" id="sheetfile" hidden></label>
      ${s && (s.own || s.url) ? `<button class="btn sm ghost" data-act="sheet-remove" title="Take this sheet off the job">Remove</button>` : ''}
      <button class="btn sm ghost" data-act="sheet-toggle" title="Close the plan sheet" aria-label="Close">✕</button>
    </div>`;
  const id = s ? (s.path || s.url) : '';
  const vp = card.querySelector('.sheetvp');
  if (vp && card.dataset.sheet === id && card.dataset.head === head) return psPlace();
  card.dataset.sheet = id; card.dataset.head = head;
  card.innerHTML = head + (s ? `<div class="sheetvp"><img alt="${esc(s.label || 'Plan sheet')}" draggable="false"></div>`
    : `<div class="sheetvp empty"><p class="note">Bid Reader sends each room's plan sheets with the job (Send to Cabinet Designer). For this job, Add sheet takes a picture of one.</p></div>`);
  if (!s) return;
  const img = card.querySelector('img');
  img.onload = () => { PS.fitFor = ''; psPlace(); };
  img.onerror = () => { const v = card.querySelector('.sheetvp'); if (v) v.innerHTML = `<p class="note">Could not open ${esc(s.label || 'the sheet')}. It may have been moved or deleted from Files${s.path ? ' (' + esc(s.path) + ')' : ''}.</p>`; };
  img.src = psUrl(s);
}
// Fits the sheet the first time it shows (and on Fit), then keeps the zoom and spot.
function psPlace(fit) {
  const vp = document.querySelector('#sheet-card .sheetvp'), img = vp && vp.querySelector('img');
  if (!img || !img.naturalWidth) return;
  const key = img.src + '|' + vp.clientWidth + 'x' + vp.clientHeight;
  if (fit || PS.fitFor.split('|')[0] !== img.src) {
    PS.z = Math.min(vp.clientWidth / img.naturalWidth, vp.clientHeight / img.naturalHeight) || 1;
    PS.x = (vp.clientWidth - img.naturalWidth * PS.z) / 2; PS.y = (vp.clientHeight - img.naturalHeight * PS.z) / 2;
  }
  PS.fitFor = key;
  img.style.transform = `translate(${PS.x}px,${PS.y}px) scale(${PS.z})`;
}
function psZoom(f, cx, cy) {
  const vp = document.querySelector('#sheet-card .sheetvp'); if (!vp) return;
  if (cx == null) { cx = vp.clientWidth / 2; cy = vp.clientHeight / 2; }
  const z = Math.max(0.02, Math.min(8, PS.z * f));
  PS.x = cx - (cx - PS.x) * (z / PS.z); PS.y = cy - (cy - PS.y) * (z / PS.z); PS.z = z;
  psPlace();
}
// The view beside it gets narrower: redraw it at its new size.
function psRelayout() {
  requestAnimationFrame(() => {
    if (ui.viewMode === 'plan') fitView(); else if (ui.viewMode === 'elev') renderElev();
    else if (typeof roomViewer !== 'undefined' && roomViewer) { roomViewer.resize(); roomViewer.requestRender(); }
    PS.fitFor = ''; psPlace(true);
  });
}
async function psAdd(file) {
  if (!file || !/^image\//.test(file.type)) return flash('Pick a picture of the sheet (PNG or JPEG).');
  const r = curRoom();
  // As a JPEG no wider than 3200 px, so a phone photo or a big scan stays light.
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return flash('Could not read that picture.');
  const sc = Math.min(1, 3200 / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
  const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(bmp, 0, 0, cv.width, cv.height);
  const label = file.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Plan sheet';
  let entry;
  const dir = typeof jobOutDir === 'function' ? jobOutDir('plans') : null;
  if (dir) {
    const blob = await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.85));
    const name = safeName(label) + '.jpg';
    try { await saveToJob(new File([blob], name, { type: 'image/jpeg' }), 'plans'); } catch (e) { return flash('Could not save the sheet: ' + e.message); }
    entry = { label, path: dir + '/' + name, own: true, rooms: r ? [r.name] : [], w: cv.width, h: cv.height };
  } else {
    const small = Math.min(1, 2000 / Math.max(cv.width, cv.height)), c2 = document.createElement('canvas');
    c2.width = Math.round(cv.width * small); c2.height = Math.round(cv.height * small); c2.getContext('2d').drawImage(cv, 0, 0, c2.width, c2.height);
    entry = { label, url: c2.toDataURL('image/jpeg', 0.8), rooms: r ? [r.name] : [], w: c2.width, h: c2.height };
  }
  mutate(() => { S.job.bidSheets = [...(Array.isArray(S.job.bidSheets) ? S.job.bidSheets.filter(s => (s.path || s.url) !== (entry.path || entry.url)) : []), entry]; });
  if (r) PS.pick[r.id] = entry.path || entry.url;
  PS.on = true; psSync(); psRelayout();
  flash(`Added ${label} to ${(r && r.name) || 'this room'}`);
}

document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-act^="sheet-"]'); if (!b) return;
  e.stopPropagation(); e.preventDefault();
  const act = b.dataset.act, id = b.dataset.id;
  if (act === 'sheet-toggle') { PS.on = !PS.on; psSync(); psRelayout(); }
  else if (act === 'sheet-zoom') { if (id === 'fit') psPlace(true); else psZoom(id === 'in' ? 1.4 : 1 / 1.4); }
  else if (act === 'sheet-remove') {
    const s = psCur(); if (!s) return;
    mutate(() => { S.job.bidSheets = (S.job.bidSheets || []).filter(x => x !== s); });
    psSync(); flash(`Took ${s.label || 'the sheet'} off the job${s.own ? ' (the picture stays in the job folder)' : ''}`);
  }
}, true);
document.addEventListener('change', e => {
  if (e.target.id === 'sheetsel') { const r = curRoom(); if (r) PS.pick[r.id] = e.target.value; psDraw(); }
  else if (e.target.id === 'sheetfile' && e.target.files && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; psAdd(f); }
});
document.addEventListener('wheel', e => {
  const vp = e.target.closest && e.target.closest('#sheet-card .sheetvp'); if (!vp) return;
  e.preventDefault();
  const r = vp.getBoundingClientRect();
  psZoom(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
}, { passive: false });
document.addEventListener('pointerdown', e => {
  const vp = e.target.closest && e.target.closest('#sheet-card .sheetvp'); if (!vp || e.button > 0) return;
  PS.drag = { x: e.clientX, y: e.clientY, ox: PS.x, oy: PS.y, id: e.pointerId };
  vp.setPointerCapture && vp.setPointerCapture(e.pointerId); vp.classList.add('dragging');
});
document.addEventListener('pointermove', e => {
  if (!PS.drag || e.pointerId !== PS.drag.id) return;
  PS.x = PS.drag.ox + e.clientX - PS.drag.x; PS.y = PS.drag.oy + e.clientY - PS.drag.y; psPlace();
});
document.addEventListener('pointerup', e => {
  if (!PS.drag || e.pointerId !== PS.drag.id) return;
  PS.drag = null; const vp = document.querySelector('#sheet-card .sheetvp'); if (vp) vp.classList.remove('dragging');
});
addEventListener('resize', () => { if (PS.on) { PS.fitFor = ''; psPlace(); } });
