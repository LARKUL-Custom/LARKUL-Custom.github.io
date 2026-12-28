/* ---------- Texture library: the shop's photos in textures/, picked by category ---------- */
// textures/index.json lists every photo: p path, c category, s subfolder, n name, col average color, and for a picture cut to
// tile from a real sheet, in = the inches one picture covers (0.64.332).
// brd = how many boards stand side by side across a picture of boards (tongue and groove, 0.64.476), see texBoards.
let TEXLIB = null, texLibLoading = null;
function loadTexLib() {
  return texLibLoading || (texLibLoading = fetch('textures/index.json').then(r => (r.ok ? r.json() : [])).catch(() => []).then(l => (TEXLIB = Array.isArray(l) ? l : [])));
}
// 0.64.252: the list is read as the app starts, so a texture look has its name (matching edgeband names on the cut list,
// CNC file and labels) from the first export, not "Photo" until a 3D or texture screen asked for it.
if (typeof fetch === 'function' && typeof document !== 'undefined') setTimeout(() => { try { loadTexLib(); } catch (_) {} }, 0);
// 0.64.255 (Ayden 2026-12-07): Sherwin-Williams and Benjamin Moore colors by code and name (textures/paint-colors.json, the
// same list as the website's designer), so a bid's "SW 0032 Needlepoint Navy" shows that color on the shop finish.
let PAINTS = null, paintsLoading = null;
function loadPaints() {
  return paintsLoading || (paintsLoading = fetch('textures/paint-colors.json').then(r => (r.ok ? r.json() : {})).catch(() => ({})).then(d => (PAINTS = d && typeof d === 'object' ? d : {})));
}
if (typeof fetch === 'function' && typeof document !== 'undefined') setTimeout(() => { try { loadPaints(); } catch (_) {} }, 0);
// '#rrggbb' for the paint color the words name (a code like SW 7008 / HC-154 first, then a full color name), or ''.
function paintHex(text) {
  const t = String(text || ''); if (!t.trim() || !PAINTS) return '';
  const sw = PAINTS.sw || [], bm = PAINTS.bm || [], hex = x => '#' + x[2].toLowerCase();
  const swc = /\bSW\s*-?\s*(\d{4})\b/i.exec(t); if (swc) { const x = sw.find(y => y[0] === swc[1]); if (x) return hex(x); }
  const bmc = /\b((?:HC|OC|AF|CSP|CC|2\d{3})-\d{1,3})\b/i.exec(t); if (bmc) { const x = bm.find(y => y[0].toUpperCase() === bmc[1].toUpperCase()); if (x) return hex(x); }
  const low = ' ' + t.toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ';
  // 0.64.336 (Covered Bridge): Farrow & Ball when the text names it ("F&B 19 Lichen", "Farrow & Ball French Gray No. 18"):
  // one-word names count here (Lichen), and the number picks the color when no name does.
  if (/\bf\s*&\s*b\b|farrow/i.test(t) && (PAINTS.fb || []).length) {
    const fb = PAINTS.fb; let hit = null;
    // The first color the words name ("P1 19 Lichen, P4 51 Sudbury Yellow" is Lichen), the longer name on the same spot.
    fb.forEach(x => { const n = ' ' + x[1].toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ', at = low.indexOf(n); if (at >= 0 && (!hit || at < hit[0] || (at === hit[0] && n.length > hit[1]))) hit = [at, n.length, x]; });
    if (hit) return hex(hit[2]);
    const no = /(?:no\.?|#|\bf\s*&\s*b|ball)\s*(cb\s*\d{1,2}|\d{1,4})\b/i.exec(t);
    if (no) { const x = fb.find(y => y[0].toUpperCase() === no[1].replace(/\s+/g, '').toUpperCase()); if (x) return hex(x); }
  }
  let best = null;
  [...(/\bbm\b|benjamin/i.test(t) ? [] : sw), ...bm].forEach(x => { const n = ' ' + x[1].toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' '; if (n.trim().includes(' ') && low.includes(n) && (!best || n.length > best[0])) best = [n.length, x]; });
  return best ? hex(best[1]) : '';
}
// Swarm 12-27 (designer): paints by name the other way round. paintName('#edeae0') is 'SW 7008 Alabaster' (exact color only,
// '' when no brand paint has it); paintFind('alabaster') lists up to n paints whose code or name has the words:
// [hex, 'SW 7008 Alabaster']. Look only: they become texture picks, never the build or price.
let paintRev = null;
function paintName(hex) {
  if (!PAINTS) return '';
  if (!paintRev) { paintRev = {}; [['fb', 'F&B '], ['bm', 'BM '], ['sw', 'SW ']].forEach(([b, l]) => (PAINTS[b] || []).forEach(x => { if (x && x[2]) paintRev['#' + String(x[2]).toLowerCase()] = l + x[0] + ' ' + x[1]; })); }
  return paintRev[String(hex || '').toLowerCase()] || '';
}
function paintFind(q, n = 60) {
  const P = PAINTS || {}, out = [], words = String(q || '').toLowerCase().replace(/[^a-z0-9&]+/g, ' ').trim().split(' ').filter(Boolean);
  if (!words.length) return out;
  for (const [b, l] of [['sw', 'SW '], ['bm', 'BM '], ['fb', 'F&B ']]) {
    for (const x of P[b] || []) {
      if (!x || !x[2]) continue;
      const name = l + x[0] + ' ' + x[1], hay = (name + ' ' + l.trim() + x[0]).toLowerCase();
      if (words.every(w => hay.includes(w))) { out.push(['#' + String(x[2]).toLowerCase(), name]); if (out.length >= n) return out; }
    }
  }
  return out;
}
// The paint the words name: paintHex first, then a one-word name said alone ("Alabaster", "Lichen"), SW before BM and F&B.
function paintLookup(text) {
  const h = paintHex(text); if (h || !PAINTS) return h;
  const t = String(text || '').toLowerCase().replace(/^(sw|bm|f\s*&\s*b|sherwin[- ]williams|benjamin moore|farrow (?:&|and) ball)\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim(); if (!t) return '';
  for (const b of ['sw', 'bm', 'fb']) { const x = (PAINTS[b] || []).find(y => y && y[2] && String(y[1]).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() === t); if (x) return '#' + String(x[2]).toLowerCase(); }
  // A brand named ("BM Chantilly Lace"): its longest color name said as whole words (BM's list has "Chantilly").
  const br = /^\s*(sw|sherwin)/i.test(text) ? 'sw' : /^\s*(bm|benjamin)/i.test(text) ? 'bm' : /^\s*(f\s*&\s*b|farrow)/i.test(text) ? 'fb' : '';
  if (!br) return '';
  let best = null; const low = ' ' + t + ' ';
  (PAINTS[br] || []).forEach(x => { const n = ' ' + String(x[1]).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' '; if (x[2] && n.trim().length > 3 && low.includes(n) && (!best || n.length > best[0])) best = [n.length, x]; });
  return best ? '#' + String(best[1][2]).toLowerCase() : '';
}
// 0.58.21: sorted by tools/sort-textures.py (wood by species, paint by color family, melamine and metal on their own).
const TEX_CATS = [['Wood', 'Wood'], ['Paint', 'Paint and colors'], ['Melamine', 'Melamine'], ['Tops', 'Countertops'], ['Backsplash', 'Backsplash'], ['Metal', 'Metal and glass']];
const TEX_SHOW = 240;
// A library path to a URL the page can load; names keep their spaces on disk.
const texLibURL = p => 'textures/' + p.split('/').map(encodeURIComponent).join('/');
const isLibTex = t => typeof t === 'string' && t.startsWith('textures/');
function texGuessCat(m) {
  if (!m) return 'Wood';
  const n = (m.name || '').toLowerCase();
  if (m.kind === 'top') return 'Tops';
  if (/melamine|laminate|colourpyne/.test(n)) return 'Melamine';
  if (m.procedural || /oak|maple|birch|walnut|cherry|alder|hickory|\bash\b|ply|veneer|wood/.test(n)) return 'Wood';
  return /paint|mdf|melamine|white|black|grey|gray/.test(n) ? 'Paint' : 'Wood';
}
function texMatches(t, tp) {
  if (t.h) return false; // an exact repeat of another photo
  if (tp.q) { const q = tp.q.toLowerCase(); return (t.n + ' ' + t.s + ' ' + t.c).toLowerCase().includes(q); }
  return t.c === tp.cat && (!tp.sub || t.s === tp.sub);
}
function openTexPick(matId) {
  const m = matId ? mat(matId) : null;
  const cur = m && isLibTex(m.texture) ? (TEXLIB || []).find(t => 'textures/' + t.p === m.texture) : null;
  ui.texPick = { mat: matId || null, cat: cur ? cur.c : texGuessCat(m), sub: cur ? cur.s : '', q: '' };
  renderTexPick();
}
function closeTexPick() { ui.texPick = null; renderTexPick(); }
function renderTexPick() {
  const el = $('#texpick'); if (!el) return;
  const tp = ui.texPick;
  if (!tp) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  if (!TEXLIB) { el.innerHTML = `<div class="qe texlib" role="dialog" aria-modal="true"><div class="qe-head"><b>Texture library</b></div><div class="tx-empty muted">Loading textures…</div></div>`; loadTexLib().then(renderTexPick); return; }
  const m = tp.mat ? mat(tp.mat) : null;
  const subs = [...new Set(TEXLIB.filter(t => t.c === tp.cat && !t.h).map(t => t.s).filter(Boolean))].sort((a, b) => /^other/i.test(a) - /^other/i.test(b) || a.localeCompare(b));
  const hits = TEXLIB.map((t, i) => [t, i]).filter(([t]) => texMatches(t, tp));
  const cur = m && m.texture;
  const tiles = hits.slice(0, TEX_SHOW).map(([t, i]) => `<button class="tx-tile${cur === 'textures/' + t.p ? ' on' : ''}" data-act="tex-pick" data-id="${i}" title="${esc(t.n)}${t.s ? ' · ' + esc(t.s) : ''}">
      <span class="tx-img" style="background-color:${esc(t.col || '#ccc')}"><img loading="lazy" decoding="async" alt="" src="${texLibURL(t.p)}"></span><span class="tx-name">${esc(t.n)}</span></button>`).join('');
  // Swarm 12-27: for a surface, the search finds SW / BM / F&B paints by name or code too ("alabaster", "SW 7008").
  let paintRow = '', paintN = 0;
  if ((tp.surf || tp.quick) && tp.q && tp.q.length >= 3) {
    if (!PAINTS) loadPaints().then(() => { if (ui.texPick === tp) renderTexPick(); });
    const ps = paintFind(tp.q, 60); paintN = ps.length;
    if (ps.length) paintRow = `<div class="tx-paints"><span class="tx-src">Paint colors</span>${ps.map(([h, n]) => `<button class="accsw" data-act="tx-paintpick" data-id="${esc(h)}" title="${esc(n)}" aria-label="${esc(n)}" style="--c:${esc(h)}"></button>`).join('')}${ps.length >= 60 ? '<span class="note">First 60. Type more to narrow it.</span>' : ''}</div>`;
  }
  const keep = el.querySelector('.tx-grid'), top = keep ? keep.scrollTop : 0;
  const focusQ = document.activeElement && document.activeElement.id === 'texq';
  el.innerHTML = `<div class="qe texlib" role="dialog" aria-modal="true" aria-labelledby="tx-title">
    <div class="qe-head"><b id="tx-title">Texture library</b><span class="muted">${tp.surf ? 'for ' + esc(tp.surf === 'all' ? 'all fronts and ends' : ((TEX_SURF.find(([k]) => k === tp.surf) || [])[1] || '').toLowerCase()) : m ? 'for ' + esc(m.name) : 'pick one to add a new material'}</span>
      <button class="btn sm qe-x" data-act="tex-close" aria-label="Close the texture library">${icon('close')}</button></div>
    <div class="tx-bar">
      <div class="seg" role="group" aria-label="Texture category">${TEX_CATS.map(([k, l]) => `<button data-act="tex-cat" data-id="${k}" aria-pressed="${!tp.q && tp.cat === k}">${l}<span class="tx-n">${TEXLIB.filter(t => t.c === k && !t.h).length}</span></button>`).join('')}</div>
      <input id="texq" type="search" placeholder="Find a texture" value="${esc(tp.q)}" aria-label="Find a texture">
    </div>
    ${subs.length && !tp.q ? `<div class="tx-subs"><button data-act="tex-sub" data-id="" aria-pressed="${!tp.sub}">All</button>${subs.map(s => `<button data-act="tex-sub" data-id="${esc(s)}" aria-pressed="${tp.sub === s}">${esc(s)}</button>`).join('')}</div>` : ''}
    ${paintRow}<div class="tx-grid">${tiles || (paintRow ? '' : '<div class="tx-empty muted">No textures match.</div>')}</div>
    <div class="qe-foot"><span class="note">${hits.length > TEX_SHOW ? `Showing ${TEX_SHOW} of ${hits.length}. Search or pick a folder to narrow it.` : `${hits.length} texture${hits.length === 1 ? '' : 's'}${paintN ? ` and ${paintN >= 60 ? '60+' : paintN} paint color${paintN === 1 ? '' : 's'}` : ''}`}</span>
      ${m && m.texture ? `<button class="btn" data-act="tex-clear" data-id="${m.id}">Remove texture</button>` : ''}<button class="btn primary" data-act="tex-close">Done</button></div></div>`;
  const g = el.querySelector('.tx-grid'); if (g) g.scrollTop = top;
  if (focusQ) { const q = $('#texq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
}
// Apply a library photo to the material, or make a new material from it.
function pickTexture(i) {
  const t = TEXLIB && TEXLIB[i], tp = ui.texPick; if (!t || !tp) return;
  const path = 'textures/' + t.p;
  // From the Textures tab: the photo becomes that surface's look, no material is added.
  if (tp.quick) { const [k, rid] = txqSplit(tp.quick); closeTexPick(); txqSet(k, rid, path); return; }
  if (tp.surf) { closeTexPick(); texSet(path); return; }
  if (tp.mat) {
    mutate(() => { const m = mat(tp.mat); m.texture = path; if (t.col) m.color = t.col; if (typeof GRAIN_CATS !== 'undefined' && m.kind !== 'top') m.grain = GRAIN_CATS.includes(t.c) || t.s === 'Woodgrain'; if (t.in > 0) m.texScale = t.in; else if (t.c === 'Tops' && (m.texScale || 24) < 36) m.texScale = 48; });
    renderTexPick(); return;
  }
  const top = t.c === 'Tops', wood = t.c === 'Wood' || t.s === 'Woodgrain';
  const m = { id: uid('m'), name: t.n, kind: top ? 'top' : 'sheet', thick: top ? 1.1875 : 0.75, sheetW: top ? 63 : 49, sheetL: top ? 120 : 97, grain: wood, cost: 0, color: t.col || '#d8cfc0', texture: path, procedural: null, texScale: t.in > 0 ? t.in : top ? 48 : 24 };
  mutate(() => S.materials.push(m));
  closeTexPick(); flash(`Added ${t.n} to the material library`);
}
document.addEventListener('input', e => {
  if (e.target.id !== 'texq' || !ui.texPick) return;
  ui.texPick.q = e.target.value.trim(); renderTexPick();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && ui.texPick) { e.stopImmediatePropagation(); closeTexPick(); } }, true);
document.addEventListener('click', e => { if (e.target.id === 'texpick') closeTexPick(); });
