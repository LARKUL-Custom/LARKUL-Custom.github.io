// Lay out pages by hand (Ayden 2026-12-22: "the print section is multiprint but ours doesnt give us any control and it
// should"). Like Mozaik's Multiprint: Print › Lay out pages opens a panel beside the pages where you can
//  - put the pages in your own order (drag them in the Pages list), add a blank page or a copy of a page,
//  - drag a plan, an elevation, a cabinet list, a 3D view, the room settings or the price onto any page,
//  - move, size or hide what is already on a page (its drawing, picture or list),
//  - draw on a page: text, lines, arrows, boxes, circles, pictures and the layout symbols.
// What you do is kept on the job for this preset (S.job.printEdits.lay[preset id]) and put back every time Print makes
// the pages, so it is printed and saved to PDF like the rest. A page is found by its key (mpKeyPages), so a change to
// the job does not move your notes to another page. Positions are in inches from the top left of the page's drawing area
// (inside the margins; the whole paper on a cover), snapped to 1/16".
'use strict';

const ML = { on: false, page: null, sel: null, tool: 'pick', drag: null, undo: [], redo: [], cache: {}, open: {}, lastPic: {} };
const mlR16 = v => Math.round(v * 16) / 16;
const mlId = () => uid('ml');

/* ----- What is kept on the job ----- */
function mlData(pr = mpPreset(), make) {
  const e = make ? mpEdits() : S.job.printEdits || {};
  if (make && !e.lay) e.lay = {};
  const lay = e.lay || {};
  if (make && !lay[pr.id]) lay[pr.id] = {};
  const d = lay[pr.id] || {};
  if (make) { d.order = d.order || []; d.add = d.add || []; d.pg = d.pg || {}; }
  return d;
}
const mlPg = (pk, make) => { const d = mlData(undefined, make); if (!d.pg) return null; if (make && !d.pg[pk]) d.pg[pk] = { it: [], mv: {} }; return d.pg[pk] || null; };
// Drops what is empty, so a job with no changes keeps no trace of them.
function mlTidy() {
  const e = S.job.printEdits; if (!e || !e.lay) return;
  Object.keys(e.lay).forEach(id => {
    const d = e.lay[id] || {};
    Object.keys(d.pg || {}).forEach(k => { const p = d.pg[k]; if (p && !(p.it || []).length) delete p.it; if (p && p.mv && !Object.keys(p.mv).length) delete p.mv; if (!p || !Object.keys(p).length) delete d.pg[k]; });
    ['order', 'add'].forEach(k => { if (d[k] && !d[k].length) delete d[k]; });
    if (d.pg && !Object.keys(d.pg).length) delete d.pg;
    if (!Object.keys(d).length) delete e.lay[id];
  });
  if (!Object.keys(e.lay).length) delete e.lay;
}
// Every change: a step to undo, then saved with the job.
function mlChange(fn) {
  ML.undo.push(JSON.stringify(mlData() || {})); if (ML.undo.length > 60) ML.undo.shift(); ML.redo.length = 0;
  fn(); mlTidy(); mpEditsSave();
}
function mlUndo(redo) {
  const from = redo ? ML.redo : ML.undo, to = redo ? ML.undo : ML.redo; if (!from.length) return;
  const now = mlData() || {}; to.push(JSON.stringify(now));
  const d = JSON.parse(from.pop()), e = mpEdits(), same = JSON.stringify([now.add || [], now.order || []]) === JSON.stringify([d.add || [], d.order || []]);
  e.lay = e.lay || {}; e.lay[mpPreset().id] = d; mlTidy(); mpEditsSave();
  ML.sel = null;
  // Only notes and positions changed: the pages are drawn again where they are; a page added or taken away makes them again.
  if (!same) { showMultiPrint(); return; }
  const root = $('#multiprint .mp-pages'); if (!root) return;
  mlPages().forEach(mlPaint); mlRefresh();
}

/* ----- The page's drawing area ----- */
const mlCover = p => p.classList.contains('mp-cover');
function mlDims(p) { const pg = mpPaper(); return mlCover(p) ? { w: pg.w, h: pg.h, m: 0 } : { w: pg.iw, h: pg.ih, m: MP_MARGIN }; }
const mlPages = () => [...document.querySelectorAll('#multiprint .mp-pages > .mp-page')];
const mlPageOf = pk => mlPages().find(p => p.dataset.pk === pk);
// What sits on a page that can be moved: its drawing, picture, lists and tables (not the title block or the buttons).
const ML_FIXED = 'header.mp-hd, footer.pl-block, .mp-esttag, .ml-layer, .ml-ui, .mp-rm, .mp-ph, .mp-own, .ml-spacer, i[hidden], style, button';
function mlBlocks(p) {
  if (!p._mlOrig) {
    p._mlOrig = [...p.children].filter(c => !c.matches(ML_FIXED) && !mlCover(p));
    p._mlOrig.forEach(b => { b._mlStyle = b.getAttribute('style'); b._mlMark = document.createComment('ml'); b.parentNode.insertBefore(b._mlMark, b); });
  }
  return p._mlOrig;
}
const mlSig = b => b.tagName.toLowerCase() + '.' + ((b.classList && b.classList[0]) || '');

/* ----- Pages: added, copied, put in order ----- */
// Before the pages taken out are taken out: the blank pages and copies you added go in after the page you added them to.
function mlPagesIn(root, pr) {
  const d = mlData(pr); if (!(d.add || []).length) return;
  const head = mpPages.head || ((room, what) => `<header class="mp-hd"><div><b>${esc(what)}</b></div></header>`);
  d.add.forEach(a => {
    let p;
    if (a.copy) { const src = [...root.querySelectorAll('.mp-page')].find(x => x.dataset.pk === a.copy); if (!src) return; p = src.cloneNode(true); p.querySelectorAll('.mp-rm').forEach(b => b.remove()); }
    else { const t = document.createElement('template'); t.innerHTML = `<section class="mp-page land mp-draw ml-blank">${head(a.room || S.job.name || '', a.name || 'Sheet')}</section>`; p = t.content.firstElementChild; p.querySelectorAll('.mp-pk').forEach(x => x.remove()); }
    p.dataset.pk = 'ml|' + a.id;
    const after = a.after && [...root.querySelectorAll('.mp-page')].find(x => x.dataset.pk === a.after);
    if (after) after.after(p); else root.appendChild(p);
  });
}
// After: your page order, then what you put on each page.
function mlApply(root, pr) {
  ML.cache = {};
  const d = mlData(pr);
  if ((d.order || []).length) {
    const pages = [...root.querySelectorAll(':scope > .mp-page')], at = new Map(d.order.map((k, i) => [k, i]));
    const known = pages.filter(p => at.has(p.dataset.pk)).sort((a, b) => at.get(a.dataset.pk) - at.get(b.dataset.pk));
    let i = 0; const seq = pages.map(p => at.has(p.dataset.pk) ? known[i++] : p);
    seq.forEach(p => root.appendChild(p));
  }
  root.querySelectorAll(':scope > .mp-page').forEach(p => { if (d.pg && d.pg[p.dataset.pk]) mlPaint(p); });
}

/* ----- Drawing your pieces on a page ----- */
function mlPaint(p) {
  const pk = p.dataset.pk, pd = mlPg(pk) || {}, dm = mlDims(p);
  // What was moved goes back in its place first, then where you put it now.
  p.querySelectorAll(':scope > .ml-spacer').forEach(x => x.remove());
  if (p._mlOrig) p._mlOrig.forEach(b => { b.classList.remove('ml-hid', 'ml-moved', 'ml-picked'); if (b._mlStyle == null) b.removeAttribute('style'); else b.setAttribute('style', b._mlStyle); if (b._mlMark && b._mlMark.parentNode) b._mlMark.after(b); });
  // A note still being written is finished first (its blur draws the page again).
  const ty = p.querySelector('.ml-typing'); if (ty && document.activeElement === ty) ty.blur();
  const old = p.querySelector(':scope > .ml-layer'); if (old) old.remove();
  const mv = pd.mv || {}, its = pd.it || [];
  const sel = ML.sel && ML.sel.pk === pk ? ML.sel : null;
  if (!Object.keys(mv).length && !its.length && !(ML.on && sel)) return;
  const L = document.createElement('div'); L.className = 'ml-layer';
  L.style.cssText = `left:${dm.m}in;top:${dm.m}in;width:${dm.w}in;height:${dm.h}in`;
  p.appendChild(L);
  if (Object.keys(mv).length) { const bl = mlBlocks(p), k = L.getBoundingClientRect().width / dm.w || 96;
    // What is moved or hidden leaves its room behind, so the rest of the page stays where it was.
    const keep = bl.map(b => { const cs = getComputedStyle(b), g = parseFloat(cs.flexGrow) || 0; return { g, h: b.getBoundingClientRect().height / k, sh: cs.flexShrink }; });
    Object.entries(mv).forEach(([i, o]) => {
    const b = bl[+i]; if (!b || (o.c && mlSig(b) !== o.c)) return;
    const sp = document.createElement('div'), m = keep[+i]; sp.className = 'ml-spacer'; sp.style.cssText = `flex:${m.g} ${m.sh} ${m.g ? '0' : m.h.toFixed(3) + 'in'};min-height:0`; b.before(sp);
    if (o.off) { b.classList.add('ml-hid'); return; }
    const w = document.createElement('div'); w.className = 'ml-it ml-blk'; w.dataset.blk = i; mlBox(w, o); L.appendChild(w);
    b.classList.add('ml-moved'); w.appendChild(b); mlZoomEl(w, o);
  }); }
  its.forEach(it => { const n = mlItemEl(it, p); if (n) L.appendChild(n); });
  mlFitViews(L);
  if (ML.on && sel) mlSelBox(p);
  if (ML.on && ML.pan && sel) { const n = mlElOf(p, sel); if (n && mlSelKey(sel) === ML.pan) n.classList.add('ml-panning'); }
  if (ML.on && sel && sel.blk != null && !mv[sel.blk]) { const b = mlBlocks(p)[+sel.blk]; if (b) b.classList.add('ml-picked'); }
}
const mlBox = (n, o) => { n.style.left = o.x + 'in'; n.style.top = o.y + 'in'; n.style.width = Math.max(0.02, o.w) + 'in'; n.style.height = Math.max(0.02, o.h) + 'in'; };
function mlLineSVG(it) {
  const x0 = Math.min(it.x, it.x + it.w), y0 = Math.min(it.y, it.y + it.h), W = Math.max(Math.abs(it.w), 0.001), H = Math.max(Math.abs(it.h), 0.001);
  const sw = (it.sw || 1.5) / 72, c = it.sc || '#111111', x2 = it.x + it.w, y2 = it.y + it.h, len = Math.hypot(it.w, it.h) || 1, ux = it.w / len, uy = it.h / len;
  const head = (hx, hy, dx, dy) => { const a = Math.max(0.1, sw * 7), b = a * 0.45; return `<polygon points="${hx},${hy} ${hx - dx * a - dy * b},${hy - dy * a + dx * b} ${hx - dx * a + dy * b},${hy - dy * a - dx * b}" fill="${c}"/>`; };
  return `<svg viewBox="${x0} ${y0} ${W} ${H}" preserveAspectRatio="none" style="left:${x0}in;top:${y0}in;width:${W}in;height:${H}in"><line class="ml-hit" x1="${it.x}" y1="${it.y}" x2="${x2}" y2="${y2}"/><line x1="${it.x}" y1="${it.y}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${sw}" stroke-linecap="${it.k === 'arrow' ? 'butt' : 'round'}"${it.dash ? ` stroke-dasharray="${sw * 4} ${sw * 3}"` : ''}/>${it.k === 'arrow' ? head(x2, y2, ux, uy) + (it.both ? head(it.x, it.y, -ux, -uy) : '') : ''}</svg>`;
}
function mlItemEl(it, p) {
  const n = document.createElement('div'); n.className = 'ml-it ml-' + it.k; n.dataset.id = it.id;
  if (it.k === 'line' || it.k === 'arrow') { n.className += ' ml-ln'; n.innerHTML = mlLineSVG(it); return n; }
  mlBox(n, it);
  switch (it.k) {
    case 'text': n.style.cssText += `;font-size:${it.fs || 10}pt;font-weight:${it.b ? 700 : 400};text-align:${it.al || 'left'};color:${it.c || '#111111'}`; n.textContent = typeof fillVars === 'function' ? fillVars(it.t || '', plVars({})) : it.t || ''; break;
    case 'box': case 'ell': n.style.border = `${it.sw == null ? 1 : it.sw}pt solid ${it.sc || '#111111'}`; n.style.background = it.fill || 'transparent'; if (it.k === 'ell') n.style.borderRadius = '50%'; if (!it.sw && it.sw != null) n.style.borderStyle = 'none'; break;
    case 'pic': n.innerHTML = it.src ? `<img src="${esc(it.src)}" alt="">` : ''; break;
    case 'sym': { const els = it.els || [], bw = Math.max(0.1, ...els.map(e => e.x + e.w)), bh = Math.max(0.1, ...els.map(e => e.y + e.h)), z = Math.min(it.w / bw, it.h / bh);
      n.innerHTML = `<div class="pl-box" style="width:${bw}in;height:${bh}in;zoom:${z.toFixed(4)}">${plHTML({ els }, plVars({ ROOM: mlRoomOf(p), SHEET: mlSheetOf(p) }), plPic())}</div>`; break; }
    case 'view': { const v = mlView(it.src, it.part, it); n.classList.toggle('ml-frame', !!it.fr); n.innerHTML = v ? v.html : `<div class="ml-gone">${esc(it.lbl || 'This view is no longer in the job')}</div>`; if (v && v.kind) n.classList.add('ml-v' + v.kind); break; }
  }
  mlZoomEl(n, it);
  return n;
}
// Lists and tables dropped on a page shrink or grow as a whole to fill their box.
function mlFitViews(L) {
  // A drawing comes in trimmed to what is drawn (the plan's page-shaped margins left out), so it fills its box.
  L.querySelectorAll('.ml-vsvg > svg:not([data-ml-fit])').forEach(sv => { try {
    const bb = sv.getBBox(); sv.dataset.mlFit = '1'; if (!(bb.width > 0 && bb.height > 0)) return;
    const m = Math.max(bb.width, bb.height) * 0.02; sv.setAttribute('viewBox', `${bb.x - m} ${bb.y - m} ${bb.width + 2 * m} ${bb.height + 2 * m}`);
  } catch (_) { } });
  L.querySelectorAll('.ml-vall > .ml-viewin').forEach(inn => {
    const box = inn.parentNode; inn.style.zoom = '';
    const k = Math.min(box.clientWidth / Math.max(1, inn.scrollWidth), box.clientHeight / Math.max(1, inn.scrollHeight));
    inn.style.zoom = String(Math.max(0.1, Math.min(3, k)).toFixed(3));
  });
}
const mlSn = p => p.querySelector('.mp-sn');
const mlRoomOf = p => { const s = mlSn(p); return s ? s.dataset.n : ''; };
const mlSheetOf = p => { const s = mlSn(p); return s ? s.dataset.w : ''; };

/* ----- Views you can drag onto a page ----- */
// Every room's plan, elevations (drawing and cabinet list), wall 3D, 3D views, settings and countertops, and the job's
// price, scope and notes. Each is made by the same code as its own page, so it prints the same.
function mlHeadStub(room, what, key) { return `<i class="ml-k" hidden data-k="${esc(key || what)}"></i>`; }
function mlRoomSrcs(room) {
  const out = [], rid = room.id;
  out.push({ key: `plan|${rid}`, lbl: 'Floor plan', ic: 'plan' });
  try { printWallSides(room).forEach(ws => {
    const k = `${rid}|${ws.w.id}|${ws.side}`;
    out.push({ key: `elev|${k}`, lbl: `${ws.name} elevation`, ic: 'elev' }, { key: `elist|${k}`, lbl: `${ws.name} cabinet list`, ic: 'list' }, { key: `w3d|${k}`, lbl: `${ws.name} 3D`, ic: 'cube' }, { key: `wreal|${k}`, lbl: `${ws.name} realistic`, ic: 'camera' });
  }); } catch (_) { }
  try { const PA = printArea('plan'); print3DViews(room, PA.w / PA.h).forEach(v => out.push({ key: `3d|${rid}|${v.id}`, lbl: v.name || '3D view', ic: 'camera' })); } catch (_) { }
  out.push({ key: `specs|${rid}`, lbl: 'Room settings', ic: 'list' });
  if (typeof printTopsPage === 'function') out.push({ key: `tops|${rid}`, lbl: 'Countertops', ic: 'ruler' });
  return out;
}
const ML_JOB_SRCS = [{ key: 'price', lbl: 'Price sheet', ic: 'tag' }, { key: 'scope', lbl: 'Scope of work', ic: 'list' }, { key: 'notes', lbl: 'Notes', ic: 'edit' }];
// The page a view comes from, made fresh once per Print.
function mlSrcPage(key) {
  if (key in ML.cache) return ML.cache[key];
  const pr = mpPreset(), [kind, rid, wid, side] = key.split('|'), room = S.rooms.find(r => r.id === rid);
  const ws = room && wid ? (printWallSides(room).find(x => x.w.id === wid && String(x.side) === side)) : null;
  const pick = (html, k) => { const t = document.createElement('template'); t.innerHTML = html || ''; const m = t.content.querySelector(`.ml-k[data-k="${CSS.escape(k)}"]`); return m ? m.closest('.mp-page') : t.content.querySelector('.mp-page'); };
  let html = '', page = null;
  try {
    switch (kind) {
      case 'plan': if (room) html = printPlanPage(room, mlHeadStub); break;
      case 'elev': case 'elist': if (ws) html = printElevPage(room, ws, mlHeadStub); break;
      case 'w3d': case 'wreal': if (ws) html = printWall3DPage(room, ws, mlHeadStub, kind === 'wreal'); break;
      case '3d': if (room) { page = pick(print3DPages(room, mlHeadStub), '3D view|' + wid); } break;
      case 'specs': if (room) html = printSpecSheet(pr, [room], mlHeadStub, 1, true); break;
      case 'tops': if (room && typeof printTopsPage === 'function') html = printTopsPage(room, mlHeadStub); break;
      case 'price': html = (printPricePages(pr, S.rooms, mlHeadStub) || [])[0] || ''; break;
      case 'scope': html = printScopePage(pr, S.rooms, mlHeadStub); break;
      case 'notes': html = printNotesPage(pr, S.rooms, mlHeadStub); break;
    }
  } catch (e) { console.warn('Lay out pages: could not make', key, e); }
  if (!page && html) page = pick(html, '');
  return (ML.cache[key] = page || null);
}
// part: draw = the drawing or picture alone, list = the cabinet list, all = the whole page below its title block.
function mlView(key, part, it) {
  const kind = key.split('|')[0];
  if (it && ['3d', 'w3d', 'wreal'].includes(kind)) { const pic = mlPic(key, it); if (pic) return pic; }
  const p = mlSrcPage(key); if (!p) return null;
  if (part === 'list' || kind === 'elist') { const l = p.querySelector('.mp-cabs'); return l ? { html: `<div class="ml-viewin" style="width:${mpPaper().iw}in">${l.outerHTML}</div>`, kind: 'all' } : null; }
  const d = ['plan', 'elev', 'w3d', 'wreal', '3d'].includes(kind) && p.querySelector('svg.mp-svg, .mp-pic img');
  if (d) return d.tagName === 'IMG' ? { html: d.outerHTML, kind: 'pic' } : { html: d.outerHTML, kind: 'svg' };
  const body = [...p.children].filter(c => !c.matches(ML_FIXED));
  return body.length ? { html: `<div class="ml-viewin" style="width:${mpPaper().iw}in">${body.map(c => c.outerHTML).join('')}</div>`, kind: 'all' } : null;
}
// 3D pictures placed on a page (Ayden 2026-12-22: "look at how far this pic is zoomed out you cant even see any cabinet
// details"). They were the room page's picture: drawn for the page's shape, from the saved view or the corner view of the
// whole room, walls and all, then shrunk into a box of another shape, so the cabinets came out small with empty space
// round them. Now each is drawn for its own box: the shape of the box, framed on the cabinets (a room view on its cabinets,
// a wall on that wall's cabinets), and bigger when you zoom into it (o.scale), so it stays sharp.
const mlScale = z => (z || 1) <= 1.3 ? 1 : (z || 1) <= 2.4 ? 2 : 2.6;
function mlPic(key, it) {
  if (typeof printPic !== 'function') return null;
  const [kind, rid, wid, side] = key.split('|'), room = S.rooms.find(r => r.id === rid); if (!room) return null;
  const aspect = Math.max(0.2, Math.min(5, (it.w || 1) / (it.h || 1))), sc = mlScale(it.z), real = kind !== 'w3d';
  let shot;
  if (kind === '3d') {
    const vw = print3DViews(room, aspect).find(v => String(v.id) === wid); if (!vw) return null;
    shot = x => print3DShot(room, vw, { aspect, real: true, fit: !vw.pos, focus: !!vw.pos, scale: sc, ...x });
  } else {
    const ws = printWallSides(room).find(x => x.w.id === wid && String(x.side) === side); if (!ws) return null;
    shot = x => print3DShot(room, { id: 'wall' }, { aspect, real, wall: ws, nums: !real, scale: sc, ...x });
  }
  const pk = `ml|${key}|${aspect.toFixed(2)}|${sc}`;
  let url = printPic(pk, shot, real, aspect);
  // While a sharper or reshaped picture is drawn, the last one of this view stays in its place (it is swapped when ready).
  if (url && url.startsWith('data:image/svg')) { const last = ML.lastPic[key]; if (last && printPics[last]) url = printPics[last]; }
  else if (url) ML.lastPic[key] = pk;
  return url ? { html: `<img src="${url}" alt="" data-pic="${esc(pk)}">`, kind: 'pic' } : null;
}
// A view's shape, for its first size on the page.
function mlAspect(key) {
  const v = mlView(key); if (!v) return 1.3;
  if (v.kind === 'svg') { const m = /viewBox="([^"]+)"/.exec(v.html); if (m) { const b = m[1].trim().split(/[\s,]+/).map(Number); if (b[2] > 0 && b[3] > 0) return b[2] / b[3]; } }
  if (v.kind === 'pic') { const PA = printArea('plan'); return PA.w / PA.h; }
  return 0.8;
}

/* ----- The panel beside the pages ----- */
const ML_TOOLS = [['pick', 'Pick and move', 'sel'], ['text', 'Text', 'edit'], ['line', 'Line', 'ruler'], ['arrow', 'Arrow', 'chevr'], ['box', 'Box', 'box'], ['ell', 'Circle', 'hint'], ['pic', 'Picture', 'upload']];
function mlPageName(p) {
  const s = mlSn(p), h = p.querySelector('h1,h2,h3');
  const n = mlCover(p) || p.querySelector('.pl-cover') ? 'Cover' : s ? [s.dataset.n, s.dataset.s || s.dataset.w].filter(Boolean).join(' · ') : h ? h.textContent.replace(/\s+/g, ' ').trim() : 'Page';
  const a = p.dataset.pk && p.dataset.pk.startsWith('ml|') ? (mlData().add || []).find(x => 'ml|' + x.id === p.dataset.pk) : null;
  return (a && !a.copy ? a.name || 'Blank page' : n).slice(0, 60) + (a && a.copy ? ' (copy)' : '') + (/#\d+$/.test(p.dataset.pk || '') ? ' (' + p.dataset.pk.split('#').pop() + ')' : '');
}
function mlPanel() {
  const el = $('#multiprint'); if (!el) return;
  let side = el.querySelector('.ml-side'); if (!ML.on) { if (side) side.remove(); el.classList.remove('ml-on'); return; }
  el.classList.add('ml-on');
  if (!side) { side = document.createElement('aside'); side.className = 'ml-side ml-ui'; side.setAttribute('aria-label', 'Lay out pages'); el.appendChild(side); }
  const bar = el.querySelector('.mp-bar'), top = () => { side.style.top = Math.max(16, Math.round(bar ? bar.getBoundingClientRect().bottom + 8 : 16)) + 'px'; };
  top(); requestAnimationFrame(top);
  const pages = mlPages(); if (!ML.page || !mlPageOf(ML.page)) ML.page = (pages[0] || {}).dataset ? pages[0].dataset.pk : null;
  const o = ML.sel && mlObj(ML.sel), cur = mlPageOf(ML.page);
  const num = (k, lab, v) => `<label class="ml-f"><span>${lab}</span><input type="text" class="ml-in num" data-k="${k}" value="${esc(String(v))}" aria-label="${lab}"></label>`;
  const col = (k, lab, v, none) => `<label class="ml-f ml-colf"><span>${lab}</span><input type="color" class="ml-in" data-k="${k}" value="${v && v !== 'transparent' ? esc(v) : '#ffffff'}" aria-label="${lab}">${none ? `<button class="ml-mini${!v || v === 'transparent' ? ' on' : ''}" data-ml="nocol" data-k="${k}" title="No ${lab.toLowerCase()}">None</button>` : ''}</label>`;
  let props = '';
  if (!o && ML.sel && ML.sel.blk != null) props = `<section class="ml-sec ml-props"><h4>Part of the page</h4><div class="ml-note">Drag it to move it; drag a corner after to size it.</div><div class="ml-acts"><button class="ml-mini" data-ml="hide">Hide it</button></div></section>`;
  else if (o) {
    const k = ML.sel.blk != null ? 'blk' : o.k;
    props = `<section class="ml-sec ml-props"><h4>${{ blk: 'Part of the page', text: 'Text', line: 'Line', arrow: 'Arrow', box: 'Box', ell: 'Circle', pic: 'Picture', sym: 'Symbol', view: 'View' }[k] || 'Selected'}</h4>
      ${k === 'text' ? `<textarea class="ml-in" data-k="t" rows="3" aria-label="Text">${esc(o.t || '')}</textarea><div class="ml-row">${num('fs', 'Size pt', o.fs || 10)}${col('c', 'Color', o.c || '#111111')}</div>
        <div class="ml-row"><div class="seg" role="group" aria-label="Align">${['left', 'center', 'right'].map(a => `<button data-ml="al" data-k="${a}" aria-pressed="${(o.al || 'left') === a}">${a[0].toUpperCase() + a.slice(1)}</button>`).join('')}</div><button class="ml-mini${o.b ? ' on' : ''}" data-ml="bold" aria-pressed="${!!o.b}"><b>B</b></button></div>` : ''}
      ${k === 'box' || k === 'ell' ? `<div class="ml-row">${col('sc', 'Line', o.sc || '#111111')}${num('sw', 'pt', o.sw == null ? 1 : o.sw)}</div><div class="ml-row">${col('fill', 'Fill', o.fill, true)}</div>` : ''}
      ${k === 'line' || k === 'arrow' ? `<div class="ml-row">${col('sc', 'Color', o.sc || '#111111')}${num('sw', 'pt', o.sw || 1.5)}</div><div class="ml-row"><button class="ml-mini${o.dash ? ' on' : ''}" data-ml="dash" aria-pressed="${!!o.dash}">Dashed</button>${k === 'arrow' ? `<button class="ml-mini${o.both ? ' on' : ''}" data-ml="both" aria-pressed="${!!o.both}">Both ends</button>` : ''}</div>` : ''}
      ${k === 'view' ? `<div class="ml-note">${esc(o.lbl || '')}</div><div class="ml-row"><button class="ml-mini${o.fr ? ' on' : ''}" data-ml="frame" aria-pressed="${!!o.fr}">Frame</button><button class="ml-mini" data-ml="fit">Fit its shape</button></div>` : ''}
      ${k === 'pic' ? `<label class="ml-mini">Change picture<input type="file" class="ml-picin" accept="image/*" hidden></label>` : ''}
      ${k === 'blk' ? `<div class="ml-note">Moved off its place on the page. Put back returns it.</div>` : ''}
      ${k === 'blk' || k === 'view' || k === 'pic' ? `<div class="ml-row ml-zoom"><span class="ml-f">Zoom</span><button class="ml-mini" data-ml="zout" aria-label="Zoom out"${(o.z || 1) <= 1.001 ? ' disabled' : ''}>−</button><b class="ml-zv">${Math.round((o.z || 1) * 100)}%</b><button class="ml-mini" data-ml="zin" aria-label="Zoom in">+</button><button class="ml-mini" data-ml="zfit"${(o.z || 1) <= 1.001 ? ' disabled' : ''}>Whole</button><button class="ml-mini${ML.pan === mlSelKey(ML.sel) ? ' on' : ''}" data-ml="pan" aria-pressed="${ML.pan === mlSelKey(ML.sel)}">Move inside</button></div><div class="ml-note">Scroll over it to zoom in where the pointer is. Double-click it to move the picture inside its box.</div>` : ''}
      <div class="ml-row">${num('x', 'Left', fmtLen(o.x))}${num('y', 'Top', fmtLen(o.y))}</div>${k !== 'line' && k !== 'arrow' ? `<div class="ml-row">${num('w', 'Width', fmtLen(o.w))}${num('h', 'Height', fmtLen(o.h))}</div>` : ''}
      <div class="ml-acts">${k === 'blk' ? `<button class="ml-mini" data-ml="putback">Put back</button><button class="ml-mini" data-ml="hide">Hide it</button>` : `<button class="ml-mini" data-ml="front">To front</button><button class="ml-mini" data-ml="back">To back</button><button class="ml-mini" data-ml="dup">Copy</button><button class="ml-mini ml-del" data-ml="del">Delete</button>`}</div></section>`;
  } else if (cur) {
    const a = (mlData().add || []).find(x => 'ml|' + x.id === ML.page), hid = Object.values((mlPg(ML.page) || {}).mv || {}).filter(m => m.off).length;
    props = `<section class="ml-sec ml-props"><h4>This page</h4><div class="ml-note">${esc(mlPageName(cur))}</div>
      ${a && !a.copy ? `<label class="ml-f ml-wide"><span>Sheet name</span><input type="text" class="ml-pname" value="${esc(a.name || '')}" placeholder="Sheet" aria-label="Sheet name"></label>` : ''}
      <div class="ml-acts"><button class="ml-mini" data-ml="blank">Blank page after</button><button class="ml-mini" data-ml="copy">Copy page</button>${hid ? `<button class="ml-mini" data-ml="unhide">Show hidden parts (${hid})</button>` : ''}${mlPg(ML.page) ? '<button class="ml-mini" data-ml="clear">Undo all changes on this page</button>' : ''}${a ? '<button class="ml-mini ml-del" data-ml="delpage">Delete page</button>' : ''}</div></section>`;
  }
  const rooms = S.rooms.map(r => {
    const open = !!ML.open[r.id];
    return `<details class="ml-room" data-rid="${r.id}"${open ? ' open' : ''}><summary>${esc(typeof roomLabel === 'function' ? roomLabel(r) : r.name)}</summary>${open ? `<div class="ml-srcs">${mlRoomSrcs(r).map(s => `<button class="ml-src" draggable="true" data-src="${esc(s.key)}" title="Drag onto a page, or click to put it on the page you are on">${icon(s.ic)}<span>${esc(s.lbl)}</span></button>`).join('')}</div>` : ''}</details>`;
  }).join('');
  side.innerHTML = `<div class="ml-hd"><b>Lay out pages</b><span class="ml-hdbtn"><button class="ml-ic" data-ml="undo" title="Undo (Ctrl+Z)" aria-label="Undo"${ML.undo.length ? '' : ' disabled'}>${icon('undo')}</button><button class="ml-ic" data-ml="redo" title="Redo (Ctrl+Y)" aria-label="Redo"${ML.redo.length ? '' : ' disabled'}>${icon('redo')}</button><button class="ml-ic" data-ml="close" title="Done" aria-label="Done laying out">${icon('close')}</button></span></div>
    <div class="ml-tools" role="toolbar" aria-label="Draw">${ML_TOOLS.map(([k, l, ic]) => k === 'pick' ? `<button class="ml-tool" data-ml="tool" data-k="pick" aria-pressed="${ML.tool === 'pick'}" title="${l}"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 3l14 8-6 1.5L10 19z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></button>` : k === 'pic' ? `<label class="ml-tool" title="${l}">${icon(ic)}<input type="file" class="ml-picadd" accept="image/*" hidden></label>` : `<button class="ml-tool" data-ml="tool" data-k="${k}" aria-pressed="${ML.tool === k}" title="${l}">${k === 'ell' ? '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>' : k === 'line' ? '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 19L19 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' : k === 'arrow' ? '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 19L18 6M10 6h8v8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' : k === 'text' ? '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6h12M12 6v13" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>' : icon(ic)}</button>`).join('')}<button class="ml-tool${ML.symOpen ? ' on' : ''}" data-ml="syms" aria-expanded="${!!ML.symOpen}" title="Symbols (title boxes, approval box, logo, labels)">${icon('tag')}</button></div>
    ${ML.symOpen ? `<div class="ml-syms">${PL_SYMBOLS.map(([n], i) => `<button class="ml-mini" data-ml="sym" data-k="s${i}">${esc(n)}</button>`).join('')}${MY_SYMBOLS.map((s, i) => `<button class="ml-mini" data-ml="sym" data-k="m${i}">${esc(s.name)}</button>`).join('')}</div>` : ''}
    ${props}
    <section class="ml-sec"><h4>Pages <span class="ml-cnt">${pages.length}</span></h4><ol class="ml-pages">${pages.map((p, i) => `<li class="ml-pg${p.dataset.pk === ML.page ? ' on' : ''}" draggable="true" data-pk="${esc(p.dataset.pk || '')}" title="Drag to change the order; click to go to it"><span class="ml-pn">${i + 1}</span><span class="ml-pt">${esc(mlPageName(p))}</span>${mlPg(p.dataset.pk) ? '<i class="ml-dot" title="Changed by hand"></i>' : ''}</li>`).join('')}</ol>
      <div class="ml-acts">${(mlData().order || []).length ? '<button class="ml-mini" data-ml="reorder">Back to the usual order</button>' : ''}</div></section>
    <section class="ml-sec"><h4>Drag onto a page</h4>${rooms}<div class="ml-srcs ml-jobsrcs">${ML_JOB_SRCS.map(s => `<button class="ml-src" draggable="true" data-src="${s.key}">${icon(s.ic)}<span>${s.lbl}</span></button>`).join('')}</div></section>`;
  mlZoom();
}
// The pages make room for the panel.
function mlZoom() {
  const el = $('#multiprint'), pgs = el && el.querySelector('.mp-pages'); if (!pgs) return;
  const pg = mpPaper(), side = ML.on ? 300 : 0;
  pgs.style.zoom = String(Math.min(1, (el.clientWidth - 40 - side) / (pg.w * 96 + 32)));
  el.querySelectorAll('.mp-pages > .mp-page > .ml-layer').forEach(mlFitViews);
}
function mlRefresh() { const p = ML.page && mlPageOf(ML.page); mlPages().forEach(x => x.classList.toggle('ml-cur', ML.on && x === p)); mlPanel(); }

/* ----- Zooming into what is in a box, and moving it inside the box ----- */
// o.z (1 = whole, up to 8) and o.ox/o.oy (0-1, the point it zooms on) on a view, picture or moved part of the page.
// Scroll over the picked one to zoom where the pointer is; double-click it (or Move inside) to drag it inside its box.
const mlClamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mlSelKey = s => s ? s.pk + '|' + (s.blk != null ? 'b' + s.blk : s.id) : '';
const mlElOf = (p, s) => s.blk != null ? p.querySelector(`.ml-blk[data-blk="${s.blk}"]`) : p.querySelector(`.ml-it[data-id="${s.id}"]`);
const mlZoomable = (s, o) => !!o && (s.blk != null || o.k === 'view' || o.k === 'pic');
function mlZoomEl(n, o) {
  const c = n && [...n.children].find(x => !x.classList.contains('ml-ui')); if (!c) return;
  const z = o.z || 1;
  if (z <= 1.001) { c.style.transform = ''; c.style.transformOrigin = ''; return; }
  c.style.transformOrigin = `${((o.ox ?? 0.5) * 100).toFixed(2)}% ${((o.oy ?? 0.5) * 100).toFixed(2)}%`; c.style.transform = `scale(${z})`;
}
// Zoom to z2 keeping the point at (bx, by) of the box (fractions) where it is.
function mlZoomAt(o, z2, bx = 0.5, by = 0.5) {
  const z = o.z || 1, ox = o.ox ?? 0.5, oy = o.oy ?? 0.5, cx = ox + (bx - ox) / z, cy = oy + (by - oy) / z;
  z2 = mlClamp(z2, 1, 8);
  if (z2 <= 1.001) { delete o.z; delete o.ox; delete o.oy; return; }
  const k = 1 - 1 / z2;
  o.z = Math.round(z2 * 100) / 100; o.ox = Math.round(mlClamp((cx - bx / z2) / k, 0, 1) * 1000) / 1000; o.oy = Math.round(mlClamp((cy - by / z2) / k, 0, 1) * 1000) / 1000;
}
document.addEventListener('wheel', e => {
  if (!ML.on || !ML.sel || !e.target.closest) return;
  const p = mlPageOf(ML.sel.pk), o = mlObj(ML.sel); if (!p || !mlZoomable(ML.sel, o)) return;
  const n = mlElOf(p, ML.sel); if (!n || !n.contains(e.target)) return;
  e.preventDefault();
  const r = n.getBoundingClientRect();
  if (!ML.wheel) ML.wheel = { before: JSON.stringify(mlData() || {}) };
  mlZoomAt(o, (o.z || 1) * Math.exp(-mlClamp(e.deltaY, -120, 120) * 0.0018), mlClamp((e.clientX - r.left) / r.width, 0, 1), mlClamp((e.clientY - r.top) / r.height, 0, 1));
  mlZoomEl(n, o);
  clearTimeout(ML.wheel.t);
  // Saved (one step to undo) once the scrolling stops; a 3D picture is then drawn sharper for the zoom.
  ML.wheel.t = setTimeout(() => { const w = ML.wheel; ML.wheel = null; ML.undo.push(w.before); ML.redo.length = 0; mlTidy(); mpEditsSave(); mlPaint(p); mlPanel(); }, 450);
}, { passive: false });

/* ----- Picking, moving and sizing ----- */
function mlObj(s) { const pd = mlPg(s.pk); if (!pd) return null; return s.blk != null ? (pd.mv || {})[s.blk] || null : (pd.it || []).find(x => x.id === s.id) || null; }
function mlSelBox(p) {
  p.querySelectorAll('.ml-selbox').forEach(x => x.remove());
  const o = ML.sel && ML.sel.pk === p.dataset.pk && mlObj(ML.sel); if (!o) return;
  const L = p.querySelector(':scope > .ml-layer'); if (!L) return;
  const b = document.createElement('div'); b.className = 'ml-selbox ml-ui';
  if (o.k === 'line' || o.k === 'arrow') { b.classList.add('ml-selln'); b.innerHTML = `<i class="ml-h" data-h="p1" style="left:${o.x}in;top:${o.y}in"></i><i class="ml-h" data-h="p2" style="left:${o.x + o.w}in;top:${o.y + o.h}in"></i>`; }
  else { mlBox(b, o); b.innerHTML = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(h => `<i class="ml-h ml-${h}" data-h="${h}"></i>`).join(''); }
  L.appendChild(b);
}
function mlSelect(s) {
  const was = ML.sel; ML.sel = s; if (mlSelKey(s) !== ML.pan) ML.pan = null; if (s) ML.page = s.pk;
  [was && was.pk, s && s.pk].filter(Boolean).forEach(pk => { const p = mlPageOf(pk); if (p) mlPaint(p); });
  mlRefresh();
}
// The point under the pointer, in inches on the page's drawing area (the layer is made if the page has none yet).
function mlAt(p, e) {
  let L = p.querySelector(':scope > .ml-layer');
  if (!L) { const dm = mlDims(p); L = document.createElement('div'); L.className = 'ml-layer'; L.style.cssText = `left:${dm.m}in;top:${dm.m}in;width:${dm.w}in;height:${dm.h}in`; p.appendChild(L); }
  const r = L.getBoundingClientRect(), dm = mlDims(p), k = r.width / dm.w;
  return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k, k, dm };
}
function mlNewItem(p, it, sel = true) {
  mlChange(() => { const pd = mlPg(p.dataset.pk, true); pd.it.push(it); });
  if (sel) mlSelect({ pk: p.dataset.pk, id: it.id }); else mlPaint(p);
}
document.addEventListener('pointerdown', e => {
  if (!ML.on || e.button !== 0 || !e.target.closest) return;
  const p = e.target.closest('#multiprint .mp-pages > .mp-page'); if (!p || e.target.closest('.mp-rm, .mp-ph, .mp-own, [contenteditable="true"]')) return;
  const pk = p.dataset.pk; if (!pk) return;
  e.preventDefault();
  const at = mlAt(p, e), snap = v => e.altKey ? v : mlR16(v);
  if (ML.page !== pk) { ML.page = pk; mlRefresh(); }
  // Drawing a new piece: press and drag out its size.
  if (ML.tool !== 'pick') {
    const t = ML.tool, it = { id: mlId(), k: t, x: snap(at.x), y: snap(at.y), w: 0, h: 0 };
    if (t === 'text') Object.assign(it, { t: 'Text', fs: 11, w: 2, h: 0.3 });
    mlChange(() => { mlPg(pk, true).it.push(it); });
    ML.sel = { pk, id: it.id }; mlPaint(p);
    ML.drag = { p, o: it, h: t === 'text' ? null : t === 'line' || t === 'arrow' ? 'p2' : 'se', sx: e.clientX, sy: e.clientY, k: at.k, s: { ...it }, moved: false, fresh: true };
    return;
  }
  const hd = e.target.closest('.ml-h'), itEl = e.target.closest('.ml-it');
  // Moving the picture inside its box.
  if (ML.pan && ML.sel && ML.sel.pk === pk && !hd) {
    const n = mlElOf(p, ML.sel), o = mlObj(ML.sel);
    if (n && o && n.contains(e.target)) { ML.drag = { p, pan: n, o, sx: e.clientX, sy: e.clientY, s: { ox: o.ox ?? 0.5, oy: o.oy ?? 0.5 }, moved: false, before: JSON.stringify(mlData() || {}) }; return; }
    ML.pan = null;
  }
  let s = null;
  if (hd && ML.sel && ML.sel.pk === pk) s = ML.sel;
  else if (itEl) s = itEl.dataset.blk != null ? { pk, blk: itEl.dataset.blk } : { pk, id: itEl.dataset.id };
  else if (!mlCover(p)) {
    // A drawing, picture or list already on the page: lifted off its place where it stands, then moved like the rest.
    const bl = mlBlocks(p), b = bl.find(x => x.contains(e.target) && !x.classList.contains('ml-moved'));
    // Picked on a click; it leaves its place only once it is dragged, so a click alone never moves the page around.
    if (b) {
      const i = String(bl.indexOf(b));
      mlSelect({ pk, blk: i });
      ML.drag = { p, lift: { b, i }, sx: e.clientX, sy: e.clientY, k: at.k, moved: false, before: JSON.stringify(mlData() || {}) };
      return;
    }
  }
  if (!s) { if (ML.sel) mlSelect(null); return; }
  if (!ML.sel || ML.sel.pk !== s.pk || ML.sel.id !== s.id || ML.sel.blk !== s.blk) mlSelect(s);
  const o = mlObj(s); if (!o) return;
  ML.drag = { p, o, h: hd ? hd.dataset.h : null, sx: e.clientX, sy: e.clientY, k: at.k, s: { ...o }, moved: false, before: JSON.stringify(mlData() || {}) };
}, true);
document.addEventListener('pointermove', e => {
  const d = ML.drag; if (!d) return;
  if (d.pan) {
    const r = d.pan.getBoundingClientRect(), z = d.o.z || 1; if (z <= 1.001) return; d.moved = true;
    const k = 1 - 1 / z;
    d.o.ox = Math.round(mlClamp(d.s.ox - (e.clientX - d.sx) / r.width / k, 0, 1) * 1000) / 1000; d.o.oy = Math.round(mlClamp(d.s.oy - (e.clientY - d.sy) / r.height / k, 0, 1) * 1000) / 1000;
    mlZoomEl(d.pan, d.o); return;
  }
  const dx = (e.clientX - d.sx) / d.k, dy = (e.clientY - d.sy) / d.k, snap = v => e.altKey ? v : mlR16(v);
  if (!d.moved && Math.abs(dx) + Math.abs(dy) < 0.03) return; d.moved = true;
  if (d.lift && !d.o) {
    const L0 = d.p.querySelector(':scope > .ml-layer') || mlAt(d.p, e) && d.p.querySelector(':scope > .ml-layer'), Lr = L0.getBoundingClientRect(), r = d.lift.b.getBoundingClientRect(), k = Lr.width / mlDims(d.p).w;
    const o = { c: mlSig(d.lift.b), x: mlR16((r.left - Lr.left) / k), y: mlR16((r.top - Lr.top) / k), w: mlR16(r.width / k), h: mlR16(r.height / k) };
    const pd = mlPg(d.p.dataset.pk, true); pd.mv = pd.mv || {}; pd.mv[d.lift.i] = o;
    d.o = o; d.s = { ...o }; mlPaint(d.p);
  }
  const o = d.o, s = d.s, ln = o.k === 'line' || o.k === 'arrow';
  if (!d.h) { o.x = snap(s.x + dx); o.y = snap(s.y + dy); }
  else if (d.h === 'p1') { o.x = snap(s.x + dx); o.y = snap(s.y + dy); o.w = s.x + s.w - o.x; o.h = s.y + s.h - o.y; }
  else if (d.h === 'p2') { let w = snap(s.x + s.w + dx) - s.x, h = snap(s.y + s.h + dy) - s.y; if (e.shiftKey) { if (Math.abs(w) > Math.abs(h) * 2) h = 0; else if (Math.abs(h) > Math.abs(w) * 2) w = 0; } o.w = w; o.h = h; }
  else {
    let x0 = s.x, y0 = s.y, x1 = s.x + s.w, y1 = s.y + s.h;
    if (d.h.includes('w')) x0 = snap(s.x + dx); if (d.h.includes('e')) x1 = snap(s.x + s.w + dx);
    if (d.h.includes('n')) y0 = snap(s.y + dy); if (d.h.includes('s')) y1 = snap(s.y + s.h + dy);
    // Pictures and views keep their shape from a corner (Shift to stretch).
    if (!ln && d.h.length === 2 && (o.k === 'view' || o.k === 'pic' || o.k === 'sym' || d.o.c) && !e.shiftKey && s.w > 0 && s.h > 0) { const ar = s.w / s.h, w = Math.abs(x1 - x0), h = Math.abs(y1 - y0); if (w / ar > h) { const nh = w / ar; if (d.h.includes('n')) y0 = y1 - nh; else y1 = y0 + nh; } else { const nw = h * ar; if (d.h.includes('w')) x0 = x1 - nw; else x1 = x0 + nw; } }
    o.x = Math.min(x0, x1); o.y = Math.min(y0, y1); o.w = Math.abs(x1 - x0); o.h = Math.abs(y1 - y0);
  }
  // Only the piece and its frame move while dragging; the page is drawn again when you let go.
  const L = d.p.querySelector(':scope > .ml-layer'); if (!L) return;
  const n = d.o.c ? L.querySelector(`.ml-blk[data-blk="${ML.sel.blk}"]`) : L.querySelector(`.ml-it[data-id="${o.id}"]`);
  if (n) { if (ln) n.innerHTML = mlLineSVG(o); else mlBox(n, o); }
  mlSelBox(d.p);
});
document.addEventListener('pointerup', () => {
  const d = ML.drag; if (!d) return; ML.drag = null;
  if (d.pan) { if (d.moved) { ML.undo.push(d.before); ML.redo.length = 0; mlTidy(); mpEditsSave(); } return; }
  if (d.fresh) {
    const o = d.o, ln = o.k === 'line' || o.k === 'arrow';
    // A click without a drag gives a piece of a usual size.
    if (!d.moved && o.k !== 'text') { if (ln) { o.w = 2; o.h = 0; } else { o.w = 1.5; o.h = o.k === 'ell' ? 1.5 : 1; } }
    if (ln && Math.hypot(o.w, o.h) < 0.05) o.w = 1;
    mlTidy(); mpEditsSave(); ML.tool = 'pick'; mlPaint(d.p); mlPanel();
    if (o.k === 'text') mlEditText(d.p, o);
    return;
  }
  if (!d.moved || !d.o) return;
  // The step to undo is the page as it was before the drag.
  ML.undo.push(d.before); ML.redo.length = 0; mlTidy(); mpEditsSave(); mlPaint(d.p); mlPanel();
});
// Double-click a text to write in it on the page.
function mlEditText(p, it) {
  const n = p.querySelector(`.ml-it[data-id="${it.id}"]`); if (!n) return;
  n.textContent = it.t || ''; n.contentEditable = 'true'; n.classList.add('ml-typing'); n.focus();
  const r = document.createRange(); r.selectNodeContents(n); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  n.addEventListener('blur', () => { n.contentEditable = 'false'; getSelection().removeAllRanges(); const t = n.innerText.replace(/\n$/, ''); if (t !== it.t) mlChange(() => { it.t = t; }); mlPaint(p); mlPanel(); }, { once: true });
}
document.addEventListener('dblclick', e => {
  if (!ML.on || !e.target.closest) return;
  const zn = e.target.closest('#multiprint .ml-view, #multiprint .ml-pic, #multiprint .ml-blk');
  if (zn && ML.sel && mlZoomable(ML.sel, mlObj(ML.sel))) { mlAct('pan'); return; }
  const n = e.target.closest('#multiprint .ml-it.ml-text'), p = n && n.closest('.mp-page'); if (!p) return;
  const it = ((mlPg(p.dataset.pk) || {}).it || []).find(x => x.id === n.dataset.id); if (it) mlEditText(p, it);
});

/* ----- Dragging views onto pages and pages into order ----- */
document.addEventListener('dragstart', e => {
  const s = e.target.closest && e.target.closest('#multiprint .ml-src, #multiprint .ml-pg'); if (!s) return;
  e.dataTransfer.effectAllowed = 'copyMove';
  e.dataTransfer.setData('text/plain', s.dataset.src ? 'mlsrc:' + s.dataset.src : 'mlpg:' + s.dataset.pk);
  ML.dragKind = s.dataset.src ? 'src' : 'pg';
});
document.addEventListener('dragend', () => { ML.dragKind = null; document.querySelectorAll('#multiprint .ml-drop, #multiprint .ml-before, #multiprint .ml-after').forEach(x => x.classList.remove('ml-drop', 'ml-before', 'ml-after')); });
document.addEventListener('dragover', e => {
  if (!ML.on || !ML.dragKind || !e.target.closest) return;
  if (ML.dragKind === 'src') { const p = e.target.closest('#multiprint .mp-pages > .mp-page'); if (!p) return; e.preventDefault(); document.querySelectorAll('#multiprint .ml-drop').forEach(x => x !== p && x.classList.remove('ml-drop')); p.classList.add('ml-drop'); return; }
  const li = e.target.closest('#multiprint .ml-pg'); if (!li) return; e.preventDefault();
  const r = li.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
  document.querySelectorAll('#multiprint .ml-before, #multiprint .ml-after').forEach(x => x.classList.remove('ml-before', 'ml-after'));
  li.classList.add(after ? 'ml-after' : 'ml-before');
});
document.addEventListener('drop', e => {
  if (!ML.on || !e.target.closest) return;
  const v = e.dataTransfer.getData('text/plain') || '';
  if (v.startsWith('mlsrc:')) { const p = e.target.closest('#multiprint .mp-pages > .mp-page'); if (!p) return; e.preventDefault(); p.classList.remove('ml-drop'); mlAddView(p, v.slice(6), mlAt(p, e)); return; }
  if (v.startsWith('mlpg:')) {
    const li = e.target.closest('#multiprint .ml-pg'); if (!li) return; e.preventDefault();
    const from = v.slice(5), r = li.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
    if (from === li.dataset.pk) return;
    const keys = mlPages().map(p => p.dataset.pk).filter(k => k !== from); let at = keys.indexOf(li.dataset.pk); if (after) at++;
    keys.splice(at, 0, from);
    mlChange(() => { mlData(undefined, true).order = keys; });
    mlReorder(keys);
  }
});
// The pages put in the new order on screen, numbered again.
function mlReorder(keys) {
  const root = $('#multiprint .mp-pages'); if (!root) return;
  const at = new Map(keys.map((k, i) => [k, i]));
  mlPages().sort((a, b) => (at.has(a.dataset.pk) ? at.get(a.dataset.pk) : 1e9) - (at.has(b.dataset.pk) ? at.get(b.dataset.pk) : 1e9)).forEach(p => root.appendChild(p));
  mpNumber(root); mlRefresh();
}
function mlAddView(p, key, at) {
  const all = S.rooms.flatMap(r => (ML.open[r.id] ? mlRoomSrcs(r) : [])).concat(ML_JOB_SRCS), src = all.find(s => s.key === key);
  const room = S.rooms.find(r => r.id === key.split('|')[1]);
  const dm = mlDims(p), ar = mlAspect(key);
  let w = dm.w * 0.48, h = w / ar; if (h > dm.h * 0.7) { h = dm.h * 0.7; w = h * ar; }
  const c = at || { x: dm.w / 2, y: dm.h / 2 };
  const x = mlR16(Math.max(0, Math.min(dm.w - w, c.x - w / 2))), y = mlR16(Math.max(0, Math.min(dm.h - h, c.y - h / 2)));
  mlNewItem(p, { id: mlId(), k: 'view', src: key, x, y, w: mlR16(w), h: mlR16(h), lbl: [room && room.name, src && src.lbl].filter(Boolean).join(' · ') });
}

/* ----- Panel buttons ----- */
function mlCurPage() { return (ML.page && mlPageOf(ML.page)) || mlPages()[0]; }
function mlAct(a, k, btn) {
  const s = ML.sel, o = s && mlObj(s), p = s ? mlPageOf(s.pk) : mlCurPage(), pk = p && p.dataset.pk;
  const edit = fn => { mlChange(fn); if (p) mlPaint(p); mlPanel(); };
  switch (a) {
    case 'close': mlSetOn(false); return;
    case 'undo': mlUndo(false); return;
    case 'redo': mlUndo(true); return;
    case 'tool': ML.tool = k; if (ML.sel) mlSelect(null); else mlPanel(); return;
    case 'syms': ML.symOpen = !ML.symOpen; mlPanel(); return;
    case 'sym': { if (!p) return; const els = k[0] === 'm' ? (MY_SYMBOLS[+k.slice(1)] || {}).els : (PL_SYMBOLS[+k.slice(1)] || [])[1]; if (!els) return;
      const bw = Math.max(0.1, ...els.map(e => e.x + e.w)), bh = Math.max(0.1, ...els.map(e => e.y + e.h)), dm = mlDims(p);
      mlNewItem(p, { id: mlId(), k: 'sym', els: JSON.parse(JSON.stringify(els)), x: mlR16((dm.w - bw) / 2), y: mlR16((dm.h - bh) / 2), w: bw, h: bh }); return; }
    case 'src': if (p) mlAddView(p, k); return;
    case 'go': { ML.page = k; const pg = mlPageOf(k); if (pg) pg.scrollIntoView({ block: 'start', behavior: 'smooth' }); mlRefresh(); return; }
    case 'zin': case 'zout': case 'zfit': if (o) edit(() => { if (a === 'zfit') mlZoomAt(o, 1); else mlZoomAt(o, (o.z || 1) * (a === 'zin' ? 1.4 : 1 / 1.4)); }); return;
    case 'pan': if (o) { const key = mlSelKey(s); ML.pan = ML.pan === key ? null : key; if (ML.pan && (o.z || 1) <= 1.001) { edit(() => mlZoomAt(o, 1.6)); return; } mlPaint(p); mlPanel(); } return;
    case 'al': if (o) edit(() => { o.al = k; }); return;
    case 'bold': if (o) edit(() => { o.b = !o.b; }); return;
    case 'dash': if (o) edit(() => { o.dash = !o.dash; }); return;
    case 'both': if (o) edit(() => { o.both = !o.both; }); return;
    case 'frame': if (o) edit(() => { o.fr = !o.fr; }); return;
    case 'nocol': if (o) edit(() => { o[k] = ''; }); return;
    case 'fit': if (o) edit(() => { const ar = mlAspect(o.src); o.h = mlR16(o.w / ar); }); return;
    case 'front': case 'back': if (o) edit(() => { const pd = mlPg(pk); pd.it = pd.it.filter(x => x !== o); if (a === 'front') pd.it.push(o); else pd.it.unshift(o); }); return;
    case 'dup': if (o) { const n = { ...JSON.parse(JSON.stringify(o)), id: mlId(), x: o.x + 0.25, y: o.y + 0.25 }; mlNewItem(p, n); } return;
    case 'del': if (o) { mlChange(() => { const pd = mlPg(pk); pd.it = pd.it.filter(x => x !== o); }); ML.sel = null; mlPaint(p); mlPanel(); } return;
    case 'putback': if (s && s.blk != null) { mlChange(() => { delete mlPg(pk).mv[s.blk]; }); ML.sel = null; mlPaint(p); mlPanel(); } return;
    case 'hide': if (s && s.blk != null) { const b = mlBlocks(p)[+s.blk]; mlChange(() => { const pd = mlPg(pk, true); pd.mv = pd.mv || {}; pd.mv[s.blk] = { c: b ? mlSig(b) : '', off: 1 }; }); ML.sel = null; mlPaint(p); mlPanel(); } return;
    case 'unhide': edit(() => { const pd = mlPg(pk); Object.keys(pd.mv || {}).forEach(i => { if (pd.mv[i].off) delete pd.mv[i]; }); }); return;
    case 'clear': mlChange(() => { delete mlData().pg[pk]; }); ML.sel = null; if (p) mlPaint(p); mlPanel(); return;
    case 'blank': case 'copy': { if (!pk) return; const id = mlId();
      mlChange(() => { const d = mlData(undefined, true); d.add.push(a === 'copy' ? { id, copy: pk, after: pk } : { id, after: pk, name: 'Sheet' });
        const keys = mlPages().map(x => x.dataset.pk), i = keys.indexOf(pk); keys.splice(i + 1, 0, 'ml|' + id); if (d.order.length) d.order = keys; });
      ML.page = 'ml|' + id; ML.sel = null; showMultiPrint(); setTimeout(() => { const n = mlPageOf(ML.page); if (n) n.scrollIntoView({ block: 'start' }); }, 50); return; }
    case 'delpage': { const id = pk.slice(3); mlChange(() => { const d = mlData(undefined, true); d.add = d.add.filter(x => x.id !== id && x.copy !== pk); d.order = d.order.filter(x => x !== pk); delete d.pg[pk]; }); ML.page = null; ML.sel = null; showMultiPrint(); return; }
    case 'reorder': mlChange(() => { delete mlData().order; }); showMultiPrint(); return;
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('#multiprint .ml-side [data-ml], #multiprint .ml-side .ml-src, #multiprint .ml-side .ml-pg');
  if (b) { e.preventDefault(); e.stopPropagation(); if (b.classList.contains('ml-src')) mlAct('src', b.dataset.src); else if (b.classList.contains('ml-pg')) mlAct('go', b.dataset.pk); else mlAct(b.dataset.ml, b.dataset.k, b); return; }
  const lay = e.target.closest && e.target.closest('#multiprint [data-act="mp-lay"]');
  if (lay) { e.preventDefault(); e.stopPropagation(); mlSetOn(!ML.on); }
}, true);
document.addEventListener('toggle', e => {
  const d = e.target; if (!d.classList || !d.classList.contains('ml-room')) return;
  if (ML.open[d.dataset.rid] === d.open) return; ML.open[d.dataset.rid] = d.open; mlPanel();
}, true);
// Downsized to 2000 px (JPEG) so the job file stays small.
function mlPicData(f) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onerror = rej; r.onload = () => { const im = new Image(); im.onerror = () => res(r.result); im.onload = () => {
    const k = Math.min(1, 2000 / Math.max(im.width, im.height)); if (k >= 1 && f.size < 900000) { res({ url: r.result, ar: im.width / im.height }); return; }
    const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    res({ url: c.toDataURL('image/jpeg', 0.88), ar: im.width / im.height }); }; im.src = r.result; }; r.readAsDataURL(f); });
}
document.addEventListener('change', e => {
  const t = e.target; if (!t.closest || !t.closest('#multiprint .ml-side')) return;
  e.stopPropagation();
  const s = ML.sel, o = s && mlObj(s), p = s ? mlPageOf(s.pk) : mlCurPage();
  if (t.classList.contains('ml-picadd') || t.classList.contains('ml-picin')) {
    const f = (t.files || [])[0]; t.value = ''; if (!f || !p) return;
    mlPicData(f).then(r => { const url = r.url || r, ar = r.ar || 1.5;
      if (t.classList.contains('ml-picin') && o) { mlChange(() => { o.src = url; }); mlPaint(p); return; }
      const dm = mlDims(p); let w = dm.w * 0.4, h = w / ar; if (h > dm.h * 0.6) { h = dm.h * 0.6; w = h * ar; }
      mlNewItem(p, { id: mlId(), k: 'pic', src: url, x: mlR16((dm.w - w) / 2), y: mlR16((dm.h - h) / 2), w: mlR16(w), h: mlR16(h) }); ML.tool = 'pick'; });
    return;
  }
  if (t.classList.contains('ml-pname')) { const a = (mlData().add || []).find(x => 'ml|' + x.id === ML.page); if (a) { mlChange(() => { a.name = t.value.trim(); }); showMultiPrint(); } return; }
  if (!t.classList.contains('ml-in') || !o || !p) return;
  const k = t.dataset.k;
  mlChange(() => {
    if (['x', 'y', 'w', 'h'].includes(k)) { const v = parseLen(t.value); if (isFinite(v) && (k === 'x' || k === 'y' || v > 0)) o[k] = v; }
    else if (k === 'fs' || k === 'sw') { const v = parseFloat(t.value); if (v >= 0 && v < 200) o[k] = v; }
    else o[k] = t.value;
  });
  mlPaint(p); mlPanel();
}, true);
// Keys while laying out: Delete, arrows to nudge (Shift 1/4"), Ctrl+Z / Ctrl+Y, Ctrl+D copy, Esc lets go of the piece.
window.addEventListener('keydown', e => {
  const el = $('#multiprint'), ed = $('#pleditor'); if (!ML.on || !el || el.hidden || (ed && !ed.hidden)) return;
  // Writing in a note: the keys are the note's, never the job's shortcuts behind Print.
  if (document.activeElement && document.activeElement.isContentEditable) { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); document.activeElement.blur(); } return; }
  if (/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) { if (e.key === 'Escape') document.activeElement.blur(); return; }
  // Delete and the arrows act on the pages here, never on a cabinet picked in the job behind Print.
  if (['Delete', 'Backspace', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) e.stopPropagation();
  const c = e.ctrlKey || e.metaKey;
  if (c && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); e.stopImmediatePropagation(); mlUndo(e.shiftKey); return; }
  if (c && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); e.stopImmediatePropagation(); mlUndo(true); return; }
  if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (ML.pan) { ML.pan = null; const p = ML.sel && mlPageOf(ML.sel.pk); if (p) mlPaint(p); mlPanel(); } else if (ML.tool !== 'pick') { ML.tool = 'pick'; mlPanel(); } else if (ML.sel) mlSelect(null); else mlAct('close'); return; }
  const o = ML.sel && mlObj(ML.sel); if (!o && !(ML.sel && ML.sel.blk != null)) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); mlAct(ML.sel.blk != null ? 'hide' : 'del'); return; }
  if (c && (e.key === 'd' || e.key === 'D') && ML.sel.blk == null) { e.preventDefault(); e.stopImmediatePropagation(); mlAct('dup'); return; }
  const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (mv && o) { e.preventDefault(); e.stopImmediatePropagation(); const st = e.shiftKey ? 0.25 : 1 / 16, p = mlPageOf(ML.sel.pk); mlChange(() => { o.x = mlR16(o.x + mv[0] * st); o.y = mlR16(o.y + mv[1] * st); }); if (p) mlPaint(p); mlPanel(); }
}, true);
window.addEventListener('resize', () => { if (ML.on && $('#multiprint') && !$('#multiprint').hidden) mlZoom(); });
function mlSetOn(on) {
  const was = ML.sel; ML.on = on; ui.mlOn = on; ML.sel = null; ML.tool = 'pick';
  const b = $('#multiprint [data-act="mp-lay"]'); if (b) b.setAttribute('aria-pressed', String(on));
  if (was) { const p = mlPageOf(was.pk); if (p) mlPaint(p); }
  mlRefresh(); if (!on) mlZoom();
}
// Called by showMultiPrint once the pages are made: the panel again if it was open.
function mlAfter() { ML.on = !!ui.mlOn; if (ML.sel && !mlObj(ML.sel)) ML.sel = null; if (ML.on) { mlRefresh(); if (ML.sel) { const p = mlPageOf(ML.sel.pk); if (p) mlPaint(p); } } }
