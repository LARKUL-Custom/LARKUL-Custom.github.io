// Section L of the Mozaik list: door size rule use (L4), label layouts and multi-print presets (L5),
// recuts (L6), the paperless shop view (L7) and construction methods (L8).
'use strict';

// Shop-wide lists kept in Hub storage (or this browser outside the hub), like the CNC tools and rules.
function shopLoad(name, set) {
  (async () => { try { let v = typeof inHub === 'function' && inHub() ? await Hub.storage.get(name) : JSON.parse(localStorage.getItem(KEY + '.' + name) || 'null'); if (v && v.value !== undefined) v = v.value; if (v != null) set(v); } catch (_) {} })();
}
function shopSave(name, val, what) {
  try { localStorage.setItem(KEY + '.' + name, JSON.stringify(val)); } catch (_) {}
  if (typeof inHub === 'function' && inHub()) Hub.storage.set(name, val).catch(() => flash(`Could not save ${what || name}.`));
}

/* ----- L4: which fronts in the job a style's size rules swap ----- */
function sizeRuleUse(d) {
  let n = 0; const to = {};
  (typeof allCabs === 'function' ? allCabs() : S.cabinets).forEach(c => {
    let fr = []; try { fr = computeFronts(c); } catch (_) { return; }
    fr.forEach(f => {
      if (!['door', 'drawer', 'false'].includes(f.type)) return;
      let st; try { st = frontStyle(c, f); } catch (_) { return; }
      const base = frontBaseStyle(c, f);
      if (base && base.id === d.id && st.ds.id !== d.id) { n++; to[st.ds.name] = (to[st.ds.name] || 0) + 1; }
    });
  });
  return n ? `<div class="note l4-use"><b>In this job:</b> ${n} front${n > 1 ? 's' : ''} swapped to ${Object.entries(to).map(([k, v]) => `${esc(k)} (${v})`).join(', ')}.</div>` : '<div class="note l4-use">No fronts in this job are outside these sizes.</div>';
}

/* ----- L5: label layout with variables ----- */
let LABEL_TPL = { on: false, lines: ['Job {JOB}  ·  Cab# {CAB}', '{PART}  {SIZE}', 'MATERIAL {MAT} {GRAIN}', '{ROOM}  ·  Part# {N} {OF}', 'Banding {BAND}  ·  Ops {OPS}'] };
shopLoad('labelTpl', v => { if (v && Array.isArray(v.lines)) LABEL_TPL = v; });
const LABEL_VARS = [['JOB', 'Job name'], ['CUSTOMER', 'Customer'], ['ROOM', 'Room'], ['CAB', 'Cabinet number'], ['CABNAME', 'Cabinet name'], ['PART', 'Part name'], ['SIZE', 'Length × width'], ['L', 'Length'], ['W', 'Width'], ['T', 'Thickness'], ['MAT', 'Material'], ['GRAIN', 'Grain arrow'], ['QTY', 'Quantity'], ['N', 'Label number'], ['OF', '"2 of 4" for repeats'], ['OPS', 'Operation count'], ['BORES', 'Hole count'], ['BAND', 'Banded edges'], ['NOTES', 'Cabinet notes'], ['DATE', "Today's date"]];
function labelVars(p, i, n) {
  const c = p.cabId && typeof cab === 'function' ? cab(p.cabId) : null;
  const band = EDGE_KEYS.filter(k => p.band && p.band[k]).map(k => { const b = typeof bandOf === 'function' ? bandOf(p, k) : edgeband(p.band[k]); return b && b.code ? `${k} ${b.code}` : k; }).join(' ') || 'none';
  return {
    JOB: S.job.name || '', CUSTOMER: S.job.customer || '', ROOM: p.room || '', CAB: p.cab || '', CABNAME: c ? c.name || '' : '', PART: p.report || p.name,
    SIZE: `${fmtLen(p.L)} × ${fmtLen(p.W)}`, L: fmtLen(p.L), W: fmtLen(p.W), T: fmtLen(p.T), MAT: (mat(p.mat) || {}).name || '', GRAIN: p.grain ? 'grain ↔' : '',
    QTY: String(p.qty), N: String(n + 1), OF: p.qty > 1 ? `${i} of ${p.qty}` : '', OPS: String(p.ops.length), BORES: String(p.ops.filter(o => o.type === 'bore' || o.type === 'hbore').length),
    BAND: band, NOTES: c ? (c.notes || '').split('\n')[0] : '', DATE: new Date().toLocaleDateString(),
  };
}
// Fills {NAME} from a part's values, then job fields and variables (F8), and leaves unknown names as typed.
function fillVars(text, vars) {
  return String(text || '').replace(/\{([A-Za-z_][\w]*)\}/g, (m, k) => { const u = k.toUpperCase(); if (vars && u in vars) return vars[u]; const j = typeof jobText === 'function' ? jobText(k) : undefined; return j !== undefined ? j : m; });
}
function labelLinesHTML(p, i, n) {
  const v = labelVars(p, i, n);
  return LABEL_TPL.lines.filter(l => l.trim()).map((l, k) => `<div class="lz-line${k === 1 ? ' lz-big' : ''}">${esc(fillVars(l, v))}</div>`).join('');
}
function labelTplBox() {
  return `<details class="lt-tpl"${ui.lblTplOpen ? ' open' : ''}><summary class="btn sm">${icon('edit')}Label layout</summary><div class="lt-tpl-body">
    <label class="checkrow"><input type="checkbox" class="lt-on"${LABEL_TPL.on ? ' checked' : ''}> Use my layout</label>
    <label class="checkrow"><input type="checkbox" class="lt-qr"${LABEL_TPL.qr ? ' checked' : ''}> QR code with the job, room, cabinet and part (on small labels it takes the drawing's place)</label>
    ${LABEL_TPL.lines.map((l, k) => `<label class="f wide"><span>Line ${k + 1}</span><input type="text" class="lt-line" data-k="${k}" value="${esc(l)}" aria-label="Label line ${k + 1}"></label>`).join('')}
    <div class="note">Type a name in braces to fill it in: ${LABEL_VARS.map(([k, l]) => `<code title="${esc(l)}">{${k}}</code>`).join(' ')}. Job fields and variables work too, like {PO}.</div></div></details>`;
}
document.addEventListener('change', e => {
  const t = e.target; if (!t.closest) return;
  if (t.classList.contains('lt-on')) { LABEL_TPL.on = t.checked; shopSave('labelTpl', LABEL_TPL, 'the label layout'); ui.lblTplOpen = true; showLabels(); }
  else if (t.classList.contains('lt-qr')) { LABEL_TPL.qr = t.checked; shopSave('labelTpl', LABEL_TPL, 'the label layout'); ui.lblTplOpen = true; showLabels(); }
  else if (t.classList.contains('lt-line')) { LABEL_TPL.lines[+t.dataset.k] = t.value; shopSave('labelTpl', LABEL_TPL, 'the label layout'); ui.lblTplOpen = true; showLabels(); }
});

/* ----- L5: multi-print presets: one print of the pages you pick ----- */
const MP_ITEMS = [['cover', 'Cover page'], ['bidcover', 'Commercial bid cover (submitted to, bid date, addenda, sheet index)'], ['bidsum', 'Bid summary (base bid by scope, schedule of values by unit type, alternates, allowances, signatures; a price page)'], ['units', 'Unit type schedule (each unit type, how many, what is in each; no prices)'], ['quals', 'Inclusions, exclusions and qualifications'], ['cabtypes', 'Cabinet types (each kind of cabinet drawn: front, doors off, section with shelves, drawer boxes and shelf holes, and what it is made of)'], ['roomsheet', 'Room sheets (each room\'s floor plan and all its wall elevations on one sheet, drawn to scale, like a bid drawing set)'], ['gallery', 'Pictures you add (Blender renders and other pictures, a big page each)'], ['notes', 'Notes sheet (job notes and lines to write on)'], ['3d', 'Realistic 3D views (saved views, or one per room)'], ['specs', 'Room settings (door style, materials, hardware, color)'], ['board', 'Material board (each room\'s cabinet colors, door style, tops, hardware, walls, floor and lights as swatches; no prices)'], ['scope', 'Scope of work'], ['price', 'Price sheet'], ['whatif', 'What if pictures (the job as drawn beside the job with each option, with the price)'], ['ghost', 'Ghost options before and after (each room without and with each ghost option, side by side, with the price; prints shown or hidden)'], ['elev', 'Wall elevations with cabinet numbers'], ['wall3d', '3D of each wall with cabinet numbers'], ['wallreal', 'Realistic 3D picture of each wall (like the elevations, as renders)'], ['photo', 'Photo render the realistic pictures (best look, about half a minute each)'], ['blender', 'Blender renders for the room 3D views (best shots when a room has no saved views; Render in Blender in the bar, used in place of the app\'s pictures)'], ['install', 'Install list (where each cabinet goes, heights, fillers, panels; no prices)'], ['insttops', 'Countertops on the install list (only when we make them)'], ['plan', 'Floor plan (one per room)'], ['tops', 'Countertop layout with sizes (for the countertop shop)'], ['cutlist', 'Cut list'], ['hardware', 'Hardware list'], ['cabinets', 'Cabinet sheets (one per cabinet)'], ['ops', 'Machining per part'], ['recuts', 'Recut list']];
// 0.64.628 (Ayden 2026-12-20: "a way to not show any pricing options at all in non pricing sheets ... like ghost or whatever ...
// i dont want them seeing it till the end"): Print › "Options only at the end", on unless unticked (pr.optsAll). While on,
// no What if / ghost option or its price shows on a page that isn't a price page (Scope of work estimate, bid cover), and the
// What if and Before and after pictures come after the price pages in every page order.
const mpOptsEnd = pr => !(pr && pr.optsAll);
const PP_BUILD = { id: 'pp-build', name: 'Builder drawings', title: '{JOB}', items: ['cover', 'notes', '3d', 'specs', 'scope', 'elev', 'plan'], v: 2 };
// The countertop shop's sheet: each room's tops with their sizes and sink cutouts drawn on (Tops tab › Print tops layout).
const PP_TOPS = { id: 'pp-tops', name: 'Countertop layout', title: '{JOB} countertops', items: ['tops'] };
// Installers (Ayden 2026-11-24): exactly what gets installed, room by room: 3D of the room, the plan, the install list,
// then each wall's elevation with a 3D picture of that wall. Room settings for hinges and pulls. Never prices.
const PP_INSTALL = { id: 'pp-install', name: 'Installer drawings', title: '{JOB}', items: ['cover', 'notes', '3d', 'specs', 'plan', 'install', 'elev', 'wall3d'] };
// Visual presentation (Ayden 2026-12-17, printvisual.js): a big sideways set like a builder's drawings, pictures first
// (his own renders, the realistic 3D views, the wall renders), then elevations, room settings and the price at the end.
const PP_VISUAL = { id: 'pp-visual', name: 'Visual presentation', title: '{JOB}', paper: 'tabloid', orient: 'land', order: 'visual', color: true, items: ['cover', 'gallery', '3d', 'wallreal', 'photo', 'blender', 'elev', 'specs', 'price'], priceStyle: 'total', v: 2 };
// Commercial bid (Ayden 2026-12-19, printbid.js): a general contractor's bid set on 11 × 17, mostly drawings: the bid cover
// with the sheet index, the bid summary (the only price page), unit types, qualifications, cabinet types, then each room's
// 3D view, elevations and plan.
const PP_BID = { id: 'pp-bid', name: 'Commercial bid', title: '{JOB}', paper: 'tabloid', orient: 'land', items: ['bidcover', 'bidsum', 'units', 'quals', 'roomsheet', 'cabtypes', 'blender'], v: 3 };
let PRINT_PRESETS = [PP_BUILD, PP_VISUAL, PP_BID, PP_INSTALL, PP_TOPS, { id: 'pp-shop', name: 'Shop packet', title: '{JOB}', items: ['cover', 'cutlist', 'hardware', 'cabinets'] }, { id: 'pp-cut', name: 'Cut list only', title: '{JOB} cut list', items: ['cutlist'] }];
// Saved preset lists from before drawings could print get the builder preset added at the top.
shopLoad('printPresets', v => { if (Array.isArray(v) && v.length) { PRINT_PRESETS = v.some(p => p.id === PP_BUILD.id) ? v : [{ ...PP_BUILD }, ...v]; if (!PRINT_PRESETS.some(p => p.id === PP_TOPS.id)) PRINT_PRESETS.splice(1, 0, { ...PP_TOPS });
    if (!PRINT_PRESETS.some(p => p.id === PP_INSTALL.id)) PRINT_PRESETS.splice(1, 0, { ...PP_INSTALL });
    if (!PRINT_PRESETS.some(p => p.id === PP_VISUAL.id)) PRINT_PRESETS.splice(1, 0, { ...PP_VISUAL, items: [...PP_VISUAL.items] });
    if (!PRINT_PRESETS.some(p => p.id === PP_BID.id)) PRINT_PRESETS.splice(2, 0, { ...PP_BID, items: [...PP_BID.items] }); }
  // 0.59.7: the saved Builder drawings preset gets the new Notes and Scope of work pages once.
  const b = PRINT_PRESETS.find(p => p.id === PP_BUILD.id); if (b && (b.v || 0) < 2) { b.v = 2; ['notes', 'scope'].forEach(k => { if (!b.items.includes(k)) b.items.push(k); }); }
  // 0.64.603: the Commercial bid draws each room as one sheet (plan and elevations) in place of separate 3D, elevation and plan pages.
  const bz = PRINT_PRESETS.find(p => p.id === PP_BID.id); if (bz && (bz.v || 0) < 2) { bz.v = 2; bz.items = bz.items.filter(k => !['3d', 'elev', 'plan'].includes(k)); if (!bz.items.includes('roomsheet')) bz.items.splice(Math.max(0, bz.items.indexOf('cabtypes')), 0, 'roomsheet'); }
  // 0.64.614 (Ayden 2026-12-19: "lets also add one blender render of the rooms"): each room sheet's picture is rendered in Blender
  if (bz && (bz.v || 0) < 3) { bz.v = 3; if (!bz.items.includes('blender')) bz.items.push('blender'); }
  // 0.64.535: the saved Visual presentation gets Blender renders once.
  const vz = PRINT_PRESETS.find(p => p.id === PP_VISUAL.id); if (vz && (vz.v || 0) < 2) { vz.v = 2; if (!vz.items.includes('blender')) vz.items.splice(Math.max(0, vz.items.indexOf('photo') + 1) || vz.items.length, 0, 'blender'); } });
function mpPreset() { return PRINT_PRESETS.find(p => p.id === ui.mpPreset) || PRINT_PRESETS[0]; }
// Paper sizes in inches (portrait width × height). Every preset prints on Letter, landscape, unless it is set otherwise.
const MP_PAPERS = [['letter', 'Letter 8.5 × 11', 8.5, 11], ['legal', 'Legal 8.5 × 14', 8.5, 14], ['tabloid', 'Tabloid 11 × 17', 11, 17], ['archc', 'ARCH C 18 × 24', 18, 24], ['archd', 'ARCH D 24 × 36', 24, 36], ['a4', 'A4 210 × 297 mm', 8.27, 11.69], ['a3', 'A3 297 × 420 mm', 11.69, 16.54]];
const MP_MARGIN = 0.35;
// The page the preset prints on: { w, h } in inches with the orientation applied, and the drawing area inside the margins.
function mpPaper(pr = mpPreset()) {
  const p = MP_PAPERS.find(x => x[0] === pr.paper) || MP_PAPERS[0], port = pr.orient === 'port';
  const w = port ? p[2] : p[3], h = port ? p[3] : p[2];
  return { id: p[0], w, h, port, iw: w - 2 * MP_MARGIN, ih: h - 2 * MP_MARGIN };
}
// The printer's page size goes in only while Print prints, so labels and quotes keep their own.
const mpAtPage = pg => `@page{size:${pg.w}in ${pg.h}in;margin:${MP_MARGIN}in}@page mpcover{size:${pg.w}in ${pg.h}in;margin:0}`;
// The page size for the screen and for the printer, written for the preset being shown.
function mpPageCSS(pg) {
  const m = MP_MARGIN, ph = Math.max(1, pg.h - 2 * m - 0.05);
  return `#multiprint .mp-page{width:${pg.w}in;height:${pg.h}in;padding:${m}in;box-sizing:border-box;flex:none;margin:0 auto;display:flex;flex-direction:column;gap:8px;overflow:hidden;border-radius:2px}
#multiprint .mp-page.mp-flow{display:block;height:auto;min-height:${pg.h}in;overflow:visible}
#multiprint .mp-page.mp-cover{padding:0;align-items:center;justify-content:center}
@media print{
  body.printing-multi #multiprint .mp-page{width:auto;height:${ph}in;padding:0;margin:0;page:auto}
  body.printing-multi #multiprint .mp-page.mp-flow{height:auto;min-height:0}
  body.printing-multi #multiprint .mp-page.mp-cover{page:mpcover;width:${pg.w}in;height:${pg.h - 0.05}in}
}`;
}
function mpPages(pr) {
  const sc = cutScope(), title = fillVars(pr.title || '{JOB}', {}), out = [];
  // Drawing pages carry a title strip like a drawing sheet: job and room on the left, customer, date and page on the right.
  // 0.64.421: every page carries a hidden key (room id + what the sheet is) so a page taken out stays out (mpKeyPages).
  const rid = n => (S.rooms.find(r => r.name === n || (typeof roomLabel === 'function' && roomLabel(r) === n)) || {}).id || n;
  // 0.64.600: and which sheet it is (room, kind) for the bid cover's sheet index (printbid.js cbdIndex).
  const head = (room, what, key) => `<i class="mp-pk" hidden data-k="${esc(rid(room) + '|' + (key || what))}"></i><i class="mp-sn" hidden data-n="${esc(room)}" data-w="${esc(String(key || what).split('|')[0])}" data-s="${esc(what)}"></i>` + (pr.estimate ? '<div class="mp-esttag">Estimate only · price can change</div>' : '') + ((typeof printBlock === 'function' && printBlock(pr, room, what)) || `<header class="mp-hd"><div><b>${esc(title)}</b> · ${esc(room)} · <b>${esc(what)}</b></div><div>${esc(S.job.customer || '')}${S.job.customer ? ' · ' : ''}${new Date().toLocaleDateString()} · %%PG%%</div></header>`);
  mpPages.head = head; // blank pages added by hand get the same title block (printlay.js)
  const tbl = (head, rows) => `<table class="t mp-t"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${head.length}">None</td></tr>`}</tbody></table>`;
  // 0.64.517: Pictures first (pr.order 'visual', the Visual presentation preset): the same pages in another order (mpVisualOrder).
  const vis = pr.order === 'visual';
  if (pr.items.includes('cover') && typeof printCover === 'function') out.push(printCover(pr, sc.rooms));
  else if (pr.items.includes('cover')) out.push(`<section class="mp-page mp-flow"><h1>${esc(title)}</h1><p><b>Customer</b> ${esc(S.job.customer || '')}</p>${(S.job.fields || []).map(f => `<p><b>${esc(f.k)}</b> ${esc(f.v ?? '')}</p>`).join('')}
    <p><b>Rooms</b> ${sc.rooms.map(r => esc(r.name)).join(', ')}</p><p><b>Cabinets</b> ${sc.cabs.length} · <b>Parts</b> ${sc.parts.reduce((a, p) => a + p.qty, 0)}</p>${typeof printNote === 'function' && printNote(S.job.notes) ? `<p><b>Notes</b> ${esc(printNote(S.job.notes))}</p>` : ''}<p class="muted">Printed ${new Date().toLocaleString()}</p></section>`);
  // Scope of work right after the cover, before the Notes (Ayden 2026-11-19).
  // 0.64.600: the commercial bid's cover and its pages (bid summary, unit types, qualifications, cabinet types) come first.
  if (pr.items.includes('bidcover') && typeof printBidCover === 'function') out.push(printBidCover(pr, sc.rooms));
  const bidOn = typeof bidPagesOn === 'function' && bidPagesOn(pr);
  if (bidOn) out.push(...printBidPages(pr, sc, head));
  if (bidOn) pr = { ...pr, items: pr.items.filter(k => k !== 'scope' && !(pr.items.includes('roomsheet') && (k === 'elev' || k === 'plan'))) };
  if (vis) out.push(...mpVisualOrder(pr, sc, head));
  else {
  if (pr.items.includes('gallery') && typeof printVisualPages === 'function') out.push(...printVisualPages(pr, sc.rooms, head));
  if (pr.items.includes('scope') && typeof printScopePage === 'function') out.push(printScopePage(pr, sc.rooms, head));
  if (pr.items.includes('notes') && typeof printNotesPage === 'function') out.push(printNotesPage(pr, sc.rooms, head));
  // Per room pricing: the whole job's price on its own page right after the Notes sheet (after the cover without Notes).
  const priceRoom = pr.items.includes('price') && pr.priceBy === 'room' && typeof printPricePages === 'function';
  if (priceRoom) out.push(...printPricePages(pr, sc.rooms, head, 'summary'));
  // Page order (Ayden 2026-11-19): cover, Notes, then room by room its realistic 3D, its settings sheet and its elevations
  // (then its plan and countertop layout); Scope of work and the price pages for the job come after the rooms.
  sc.rooms.forEach((room, i) => {
    if (typeof print3DFirst === 'function') out.push(...print3DFirst(pr, [room], head));
    if (pr.items.includes('specs') && typeof printSpecSheet === 'function') out.push(printSpecSheet(pr, [room], head, 1, i === 0));
    // 0.64.654: the room's material board (dkit.js).
    if (pr.items.includes('board') && typeof printBoardPage === 'function') out.push(printBoardPage(pr, room, head));
    if (typeof printDrawings === 'function') out.push(...printDrawings(pr, [room], head));
  });
  if (pr.items.includes('price') && typeof printPricePages === 'function') out.push(...printPricePages(pr, sc.rooms, head, priceRoom ? 'rooms' : undefined));
  // 0.64.400: What if pictures after the price pages (print.js printWhatIfPages).
  if (pr.items.includes('whatif') && typeof printWhatIfPages === 'function') out.push(...printWhatIfPages(pr, sc.rooms, head));
  if (pr.items.includes('ghost') && typeof printWhatIfPages === 'function') out.push(...printWhatIfPages(pr, sc.rooms, head, 'ghost'));
  }
  if (pr.items.includes('cutlist')) out.push(`<section class="mp-page mp-flow"><h2>Cut list · ${esc(title)}</h2>${tbl(['Room', 'Cab', 'Part', 'Qty', 'Length', 'Width', 'Thick', 'Material', 'Edges'], sc.parts.map(p => `<tr><td>${esc(p.room)}</td><td>${esc(p.cab)}</td><td>${esc(p.report || p.name)}</td><td>${p.qty}</td><td>${fmtLen(p.L)}</td><td>${fmtLen(p.W)}</td><td>${fmtLen(p.T)}</td><td>${esc((mat(p.mat) || {}).name || '')}</td><td>${esc(p.edges || '')}</td></tr>`))}</section>`);
  if (pr.items.includes('hardware')) { const bom = {}; sc.cabs.forEach(({ c, room }) => withRoom(room, () => Object.entries(buildParts(c).bom || {}).forEach(([k, q]) => bom[k] = (bom[k] || 0) + q))); out.push(`<section class="mp-page mp-flow"><h2>Hardware · ${esc(title)}</h2>${tbl(['Item', 'Qty'], Object.entries(bom).sort().map(([k, q]) => `<tr><td>${esc(k)}</td><td>${q}</td></tr>`))}</section>`); }
  if (pr.items.includes('cabinets')) sc.cabs.forEach(({ c, room }) => withRoom(room, () => { const ps = buildParts(c).parts.filter(p => p.cabId === c.id); out.push(`<section class="mp-page mp-flow">${typeof qrSVG === 'function' ? `<div class="mp-qr">${qrSVG([S.job.name, room.name, LBL[c.id] || '', c.name].join(' | '), '0.9in')}</div>` : ''}<h2>${esc(LBL[c.id] || '')} · ${esc(c.name)} <span class="muted">${esc(room.name)}</span></h2><p>${fmtLen(c.w)} W × ${fmtLen(c.h)} H × ${fmtLen(c.d)} D</p>${typeof printNote === 'function' && printNote(c.notes) ? `<p><b>Notes</b> ${esc(printNote(c.notes))}</p>` : ''}${tbl(['✓', 'Part', 'Qty', 'Size', 'Material'], ps.map(p => `<tr><td class="mp-box"></td><td>${esc(p.report || p.name)}</td><td>${p.qty}</td><td>${fmtLen(p.L)} × ${fmtLen(p.W)}</td><td>${esc((mat(p.mat) || {}).name || '')}</td></tr>`))}</section>`); }));
  if (pr.items.includes('ops')) out.push(`<section class="mp-page mp-flow"><h2>Machining · ${esc(title)}</h2>${tbl(['Cab', 'Part', 'Operations'], sc.parts.filter(p => p.ops.length).map(p => `<tr><td>${esc(p.cab)}</td><td>${esc(p.report || p.name)}</td><td>${p.ops.map(o => esc(opText(o))).join('<br>')}</td></tr>`))}</section>`);
  if (pr.items.includes('recuts')) out.push(`<section class="mp-page mp-flow"><h2>Recuts · ${esc(title)}</h2>${tbl(['Room', 'Cab', 'Part', 'Qty', 'Why'], (S.job.recuts || []).map(r => `<tr><td>${esc(r.room)}</td><td>${esc(r.cab)}</td><td>${esc(r.name)}</td><td>${r.qty}</td><td>${esc(r.why || '')}</td></tr>`))}</section>`);
  // Page numbers go in after mpPaginate has cut long pages into sheets (mpNumber).
  return out.join('');
}
// Pictures first (Ayden 2026-12-17: "it needs to just mainly have photos and renders i can import ... after the visuals you
// get elevations and specs and price at the very end"): the pictures he added, then every room's realistic 3D views and
// wall renders; then every room's drawings (elevations, plan, countertops), then the room settings, the Scope of work and
// Notes, the What if pictures, and the price pages last (per room price pages before the job's total page).
function mpVisualOrder(pr, sc, head) {
  const out = [], want = k => pr.items.includes(k), R = sc.rooms;
  if (want('gallery') && typeof printVisualPages === 'function') out.push(...printVisualPages(pr, R, head));
  R.forEach(room => {
    if (typeof print3DFirst === 'function') out.push(...print3DFirst(pr, [room], head));
    if (want('wallreal') && typeof printWall3DPage === 'function') printWallSides(room).forEach(ws => out.push(printWall3DPage(room, ws, head, true)));
  });
  const draw = { ...pr, items: pr.items.filter(k => k !== 'wallreal') };
  if (typeof printDrawings === 'function') R.forEach(room => out.push(...printDrawings(draw, [room], head)));
  if (want('specs') && typeof printSpecSheet === 'function') R.forEach((room, i) => out.push(printSpecSheet(pr, [room], head, 1, i === 0)));
  if (want('board') && typeof printBoardPage === 'function') R.forEach(room => out.push(printBoardPage(pr, room, head)));
  if (want('scope') && typeof printScopePage === 'function') out.push(printScopePage(pr, R, head));
  if (want('notes') && typeof printNotesPage === 'function') out.push(printNotesPage(pr, R, head));
  const opts = () => {
    if (want('whatif') && typeof printWhatIfPages === 'function') out.push(...printWhatIfPages(pr, R, head));
    if (want('ghost') && typeof printWhatIfPages === 'function') out.push(...printWhatIfPages(pr, R, head, 'ghost'));
  };
  if (!mpOptsEnd(pr)) opts();
  if (want('price') && typeof printPricePages === 'function') {
    if (pr.priceBy === 'room') out.push(...printPricePages(pr, R, head, 'rooms'), ...printPricePages(pr, R, head, 'summary'));
    else out.push(...printPricePages(pr, R, head));
  }
  if (mpOptsEnd(pr)) opts();
  return out.filter(Boolean);
}
// The file name for Save as PDF: the job name, then the preset (Ayden 2026-11-19).
const mpFileName = () => [S.job.name || 'Job', mpPreset().name].filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]+/g, ' ').trim();
// The pages on screen as one self-contained page for the hub to turn into a PDF: the app's CSS, the page size,
// and the pages as they stand (pages taken out stay out, long sheets already cut). Scripts don't run there.
function mpPrintHTML(texSvg = '') {
  const pgs = $('#multiprint .mp-pages'); if (!pgs) return '';
  // Sheets the page can read go in whole; the web fonts' sheet (another site) goes in as a link.
  const links = [], css = [...document.styleSheets].map(sh => { try { return [...sh.cssRules].map(r => r.cssText).join('\n'); } catch (_) { if (sh.href) links.push(`<link rel="stylesheet" href="${esc(sh.href)}">`); return ''; } }).join('\n');
  const box = pgs.cloneNode(true); box.style.zoom = ''; box.querySelectorAll('.mp-rm, .mp-ph, .mp-own, .ml-ui').forEach(b => b.remove());
  const de = document.documentElement, attrs = [...de.attributes].filter(a => a.name !== 'style').map(a => ` ${a.name}="${esc(a.value)}"`).join('');
  return `<!doctype html><html${attrs}><head><meta charset="utf-8"><base href="${esc(location.href)}"><title>${esc(mpFileName())}</title>${links.join('')}
<style>${css}</style><style>${mpAtPage(mpPaper())}</style></head>
<body class="${esc(document.body.className)} printing-multi">${texSvg}<div id="multiprint" class="labelsheet mpsheet">${box.outerHTML}</div></body></html>`;
}
// Save PDF (Ayden 2026-11-30: printing to "Adobe PDF" came out sideways in Acrobat). A printer driver gets upright
// paper and turns a sideways page a quarter turn onto it; the hub makes the PDF from the page's own CSS instead,
// so every sideways page is a real sideways page. It is saved to Files › Cabinet Designer and opened on this PC.
// Outside the desktop hub the print window opens: pick "Save as PDF" there (that one keeps pages sideways too).
// 0.64.163 (Ayden 2026-12-02: "when i save as pdf it removes the drawings in color option and starts showing adjustable
// shelves"): the wood and paint fills on the drawings are patterns kept in one hidden svg (#texpats, morph.js), outside the
// pages, so the PDF had none: doors and panels came out empty and the shelves behind them showed through. The patterns the
// pages use go in with them, their pictures as data so the PDF window doesn't have to fetch them.
const mpTexData = {};
async function mpTexSvg() {
  const box = document.getElementById('texpats'), pgs = $('#multiprint .mp-pages'); if (!box || !pgs) return '';
  const used = new Set([...pgs.innerHTML.matchAll(/url\(&quot;#([^&)]+)&quot;\)|url\(#([^)"']+)\)/g)].map(m => m[1] || m[2]));
  const keep = [...box.querySelectorAll('pattern')].filter(p => used.has(p.id)); if (!keep.length) return '';
  const copy = keep.map(p => p.cloneNode(true));
  const dataOf = async href => {
    if (!href || href.startsWith('data:')) return href;
    const abs = new URL(href, location.href).href;
    if (!(abs in mpTexData)) {
      mpTexData[abs] = await fetch(abs).then(r => (r.ok ? r.blob() : null)).then(b => !b ? abs : new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => res(abs); fr.readAsDataURL(b); })).catch(() => abs);
    }
    return mpTexData[abs];
  };
  for (const p of copy) for (const im of p.querySelectorAll('image')) { const h = im.getAttribute('href'); if (h) im.setAttribute('href', await dataOf(h)); }
  return `<svg aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden"><defs>${copy.map(p => p.outerHTML).join('')}</defs></svg>`;
}
async function mpSavePdf() {
  const name = mpFileName();
  if (typeof printPicsReady === 'function') { if (printQueueRun) flash('Finishing the 3D pictures…'); await printPicsReady(); }
  if (!(inHub() && Hub.print && Hub.print.pdf)) { flash('Pick "Save as PDF" as the printer (not Adobe PDF) so sideways pages stay sideways'); libs2Act('mp-print'); return; }
  flash('Making the PDF…');
  try {
    // 0.64.748 (Ayden 2026-12-29: QuickBooks takes 20 MB, Argyle's presentation was 686 MB): the PDF is made smaller
    // before it is saved (pdfshrink.js: pictures Skia stored as raw pixels go in as JPEG, each picture once). With a hub
    // that can open a saved file (Hub.files.open, hub 0.11.10) the small PDF saved in the job opens; an older hub opens
    // its own copy as before (the one saved in the job is the small one).
    const dir = jobOutDir('plans'), openSaved = !!(dir && Hub.files && typeof Hub.files.open === 'function');
    const made = await Hub.print.pdf({ html: mpPrintHTML(await mpTexSvg()), name, open: !openSaved });
    flash('Making the PDF smaller…');
    const sh = typeof pdfShrink === 'function' ? await pdfShrink(made) : { blob: made, before: made.size, after: made.size };
    const where = await saveToJob(new File([sh.blob], name + '.pdf', { type: 'application/pdf' }), 'plans');
    if (openSaved) Hub.files.open(toLib(dir) + '/' + name + '.pdf').catch(() => {});
    const mb = n => (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + ' MB';
    let msg = `PDF saved to ${where} › ${name}.pdf (${mb(sh.after)}${sh.after < sh.before ? ', was ' + mb(sh.before) : ''})`;
    // Still over what email and QuickBooks take (20 MB): a second, smaller copy beside it, "<name> - for email.pdf"
    // (pictures smaller, pdfshrink.js pdfEmailCopy). No pick for it: it is made only when the PDF needs it.
    if (sh.after > PDF_EMAIL_MAX && typeof pdfEmailCopy === 'function') {
      flash('Making a copy small enough for email…');
      const em = await pdfEmailCopy(made, PDF_EMAIL_MAX);
      if (em) { await saveToJob(new File([em.blob], name + ' - for email.pdf', { type: 'application/pdf' }), 'plans'); msg += ` and ${name} - for email.pdf (${mb(em.after)})`; }
    }
    flash(msg);
  } catch (e) {
    flash('Could not make the PDF: ' + e.message + '. Use Print and pick "Save as PDF" instead.');
  }
}
/* 0.64.421 (Ayden 2026-12-15: "when i remove or edit the print page and return to the job, after i go back to print it
   reset everything and all removed pages come back"). The pages are made fresh every time Print opens (and on every pick
   in Pages and options), and what was done on the pages themselves lived only on those pages (Remove page) or in memory
   (Use regular render), so each fresh build lost it. Those edits are now kept with the job, in S.job.printEdits:
   off[preset id] = keys of the pages taken out, photoSkip = pictures kept as regular renders. A page's key is what it
   is (room id + sheet, e.g. "rm-x|Floor plan"), not where it sits, so adding a wall or a room never brings back or takes
   out another page. Every fresh build takes the pages out again; Put back pages forgets them for this preset. */
function mpEdits() { if (!S.job.printEdits || typeof S.job.printEdits !== 'object') S.job.printEdits = {}; return S.job.printEdits; }
function mpEditsSave() {
  const e = S.job.printEdits;
  if (e) {
    if (e.off) { Object.keys(e.off).forEach(k => { if (!(e.off[k] || []).length) delete e.off[k]; }); if (!Object.keys(e.off).length) delete e.off; }
    if (e.photoSkip && !e.photoSkip.length) delete e.photoSkip;
    if (!Object.keys(e).length) delete S.job.printEdits;
  }
  save();
}
const mpOffList = pr => ((S.job.printEdits || {}).off || {})[pr.id] || [];
// The pictures kept as regular renders instead of Photo renders (print.js), on the job like the pages taken out.
const printPhotoSkip = {
  has: k => ((S.job.printEdits || {}).photoSkip || []).includes(k),
  add(k) { const e = mpEdits(); e.photoSkip = [...new Set([...(e.photoSkip || []), k])]; mpEditsSave(); },
  delete(k) { const e = mpEdits(); e.photoSkip = (e.photoSkip || []).filter(x => x !== k); mpEditsSave(); }
};
// Each page's key, from the hidden mark its title block left (mpPages head) or, for pages without one (cover, cut list,
// hardware, a cabinet's parts), from its heading. Two pages with the same key are told apart by their turn (~2, ~3).
function mpKeyPages(root) {
  const seen = {};
  root.querySelectorAll('.mp-page').forEach(p => {
    const m = p.querySelector('.mp-pk'), h = p.querySelector('h1,h2,h3');
    let k = m ? m.dataset.k : p.classList.contains('mp-cover') || p.querySelector('.pl-cover') ? 'cover' : 'h|' + (h ? h.textContent.replace(/\s+/g, ' ').trim() : 'page');
    p.querySelectorAll('.mp-pk').forEach(x => x.remove());
    seen[k] = (seen[k] || 0) + 1; if (seen[k] > 1) k += '~' + seen[k];
    p.dataset.pk = k;
  });
}
// Takes out the pages this job left out of this preset (at least one page stays) and says how many on Put back pages.
function mpApplyOff(root, pr) {
  const off = new Set(mpOffList(pr)); let n = 0;
  if (off.size) root.querySelectorAll('.mp-page').forEach(p => { if (off.has(p.dataset.pk) && root.querySelectorAll('.mp-page').length > 1) { p.remove(); n++; } });
  ui.mpRemoved = n; mpPutBackNote();
}
function mpPutBackNote() { const pb = $('#multiprint .mp-putback'); if (pb) { pb.hidden = !ui.mpRemoved; pb.lastChild.nodeValue = `Put back pages (${ui.mpRemoved})`; } }
function showMultiPrint() {
  // 0.64.563 (Ayden 2026-12-18: "print still freezes when starting it"): Print opens at once with a note, the job's What if
  // prices are worked out a piece at a time (whatif.js wiWarm, the page free in between), then the pages are made.
  if (!(typeof printOpen === 'function' && printOpen()) && typeof wiWarm === 'function' && !showMultiPrint.warming) {
    let el0 = $('#multiprint'); if (!el0) { el0 = document.createElement('div'); el0.id = 'multiprint'; el0.className = 'labelsheet mpsheet'; el0.setAttribute('role', 'dialog'); el0.setAttribute('aria-label', 'Print'); document.body.appendChild(el0); }
    el0.innerHTML = `<div class="lbbar mp-bar"><div class="mp-barrow"><button class="btn mp-back" data-act="mp-close" title="Close Print and go back to the job (Esc)">${icon('back')}Back to the job</button><b class="mp-bt">Print</b><span class="muted">Making the pages…</span></div></div>`;
    el0.hidden = false;
    if (typeof printSceneForget === 'function') printSceneForget();
    showMultiPrint.warming = true;
    const ps = typeof priceSheet === 'function' ? priceSheet() : null;
    // Two frames first, so the note is on screen before any work starts.
    new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))).then(() => wiWarm(ps)).catch(() => {}).finally(() => {
      showMultiPrint.warming = false; if (printOpen()) showMultiPrint();
    });
    return;
  }
  if (showMultiPrint.warming) return;
  ui.mpRemoved = 0;
  // 0.64.558: Print opened again builds its 3D afresh (lights, time of day and looks may have changed in between).
  if (!(typeof printOpen === 'function' && printOpen()) && typeof printSceneForget === 'function') printSceneForget();
  let el = $('#multiprint'); if (!el) { el = document.createElement('div'); el.id = 'multiprint'; el.className = 'labelsheet mpsheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Print'); document.body.appendChild(el); }
  const pr = mpPreset(), pg = mpPaper(pr);
  // The bar stays at the top while the pages scroll, so Back to the job and Print are always in reach.
  // 0.64.150 (Ayden 2026-12-01: "the top of this print, it takes up so much space almost half of the screen"): one row
  // with the preset, the rooms and the buttons; the page picks and settings fold into Pages and options, and the
  // warnings into one line, each opened with a click (remembered while the app is open), so the pages get the screen.
  const warnHTML = typeof overlapsNote === 'function' ? overlapsNote() : '';
  // One line: each box's heading in bold ("3 overlaps to fix…", "Drawing helper: 8 things to check"); Show lists them.
  const warnSum = (() => { if (!warnHTML) return ''; const t = document.createElement('div'); t.innerHTML = warnHTML; return [...t.querySelectorAll('.ovl-note')].map(n => { const h = n.querySelector('b'), ht = h ? h.textContent.trim() : '', rest = n.textContent.replace(/\s+/g, ' ').trim().slice(ht.length).trim(); return /\d/.test(ht) ? `<b>${esc(ht.replace(/:$/, ''))}</b>` : `<b>${esc(ht)}</b> ${esc(rest)}`; }).join(' <span class="mp-warnsep">·</span> '); })();
  const picked = MP_ITEMS.filter(([k]) => pr.items.includes(k)), optSum = `${picked.length} of ${MP_ITEMS.length} picked: ${picked.slice(0, 4).map(([, l]) => l.replace(/ \(.*\)$/, '')).join(', ')}${picked.length > 4 ? ', …' : ''} · ${(MP_PAPERS.find(([k]) => k === pg.id) || [, ''])[1]} ${pg.port ? 'upright' : 'sideways'}`;
  el.innerHTML = `<div class="lbbar mp-bar"><div class="mp-barrow"><button class="btn mp-back" data-act="mp-close" title="Close Print and go back to the job (Esc)">${icon('back')}Back to the job</button><b class="mp-bt">Print</b>
    <label class="f"><span>Preset</span><select class="mp-pick" aria-label="Print preset">${PRINT_PRESETS.map(p => `<option value="${p.id}"${p.id === pr.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    ${S.rooms.length > 1 ? `<label class="f"><span>Rooms</span><select class="mp-room" aria-label="Rooms to print"><option value="all">Whole job (${S.rooms.length} rooms)</option>${S.rooms.map(r => `<option value="${r.id}"${ui.cutRoom === r.id ? ' selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>` : ''}
    <button class="btn sm mp-optbtn" data-act="mp-opts" aria-expanded="${!!ui.mpOpts}" title="${esc(optSum)}">${icon('edit')}Pages and options <span class="mp-optsum">${esc(optSum)}</span></button>
    <div class="row-actions"><button class="btn sm" data-act="mp-new">${icon('plus')}New preset</button>${PRINT_PRESETS.length > 1 ? `<button class="btn sm" data-act="mp-del">${icon('trash')}Delete preset</button>` : ''}${typeof mlApply === 'function' ? `<button class="btn sm mp-laybtn" data-act="mp-lay" aria-pressed="${!!ui.mlOn}" title="Put the pages in your own order, drag plans, elevations, 3D views and lists onto pages, move and size what is on a page, and draw notes, lines, arrows and boxes">${icon('edit')}Lay out pages</button>` : ''}<button class="btn sm mp-putback" data-act="mp-putback" hidden title="Bring back the pages you took out">${icon('undo')}Put back pages</button><button class="btn" data-act="mp-pdf" title="Save these pages as a PDF that opens the right way up (sideways pages stay sideways) and open it, ready to print from Acrobat">${icon('download')}Save PDF</button><button class="btn primary" data-act="mp-print">${icon('print')}Print</button></div></div>
    ${warnHTML ? `<button type="button" class="mp-warnline" data-act="mp-warns" aria-expanded="${!!ui.mpWarns}"><span class="mp-warntxt">${warnSum}</span><span class="mp-warnshow">${ui.mpWarns ? 'Hide' : 'Show'}</span></button><div class="mp-warns"${ui.mpWarns ? '' : ' hidden'}>${warnHTML}</div>` : ''}
    <div class="mp-opts"${ui.mpOpts ? '' : ' hidden'}><div class="mp-barrow"><label class="f"><span>Preset name</span><input type="text" class="mp-name" value="${esc(pr.name)}" aria-label="Preset name"></label>
    <label class="f"><span>Title</span><input type="text" class="mp-title" value="${esc(pr.title || '')}" aria-label="Title (variables allowed)" placeholder="{JOB}"></label>
    <label class="f"><span>Paper</span><select class="mp-paper" aria-label="Paper size">${MP_PAPERS.map(([k, l]) => `<option value="${k}"${k === pg.id ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
    <div class="f"><span>Pages</span><div class="seg mp-orient" role="group" aria-label="Page direction"><button data-act="mp-orient" data-id="land" aria-pressed="${!pg.port}">Sideways</button><button data-act="mp-orient" data-id="port" aria-pressed="${pg.port}">Upright</button></div></div>
    <div class="f"><span>Page order</span><div class="seg mp-orient" role="group" aria-label="Page order"><button data-act="mp-order" data-id="room" aria-pressed="${pr.order !== 'visual'}" title="Room by room: each room's 3D, settings and drawings together">Room by room</button><button data-act="mp-order" data-id="visual" aria-pressed="${pr.order === 'visual'}" title="All the pictures first, then the elevations and drawings, the room settings, and the price at the end">Pictures first</button></div></div></div>
    <div class="mp-items">${MP_ITEMS.map(([k, l]) => `<label class="checkrow"><input type="checkbox" class="mp-item" value="${k}"${pr.items.includes(k) ? ' checked' : ''}> ${l}</label>${k === 'price' ? `<div class="seg mp-orient mp-priceby" role="group" aria-label="Price pages"><button data-act="mp-priceby" data-id="job" aria-pressed="${pr.priceBy !== 'room'}" title="One price page for the whole job">Whole job</button><button data-act="mp-priceby" data-id="room" aria-pressed="${pr.priceBy === 'room'}" title="A price page for each room, then a summary">Per room</button></div>${(() => { const st = typeof priceStyleOf === 'function' ? priceStyleOf(pr) : 'list'; return `<div class="seg mp-orient mp-priceby mp-pstyle" role="group" aria-label="Price sheet style">${[['total', 'Room totals', "Each room's total, then the job total, options and payments on one page"], ['list', 'Cabinet list', 'Every cabinet with its size and price, then the room totals']].map(([k, l, t]) => `<button data-act="mp-pstyle" data-id="${k}" aria-pressed="${st === k}" title="${t}">${l}</button>`).join('')}</div><label class="checkrow mp-pbreak" title="A page of its own: totals for cabinet boxes, doors and drawers, hardware, inserts, panels, molding, installation… with no cabinet prices, the charges and markup spread in"><input type="checkbox" class="mp-pbrk"${pr.priceBreak ? ' checked' : ''}> Price breakdown page</label>`; })()}` : ''}${k === 'whatif' && pr.items.includes('whatif') ? '<div class="mp-wipic note">Which options get pictures is set with each option, in Pricing › Quote › Options (Print pictures).</div>' : ''}${k === 'ghost' && pr.items.includes('ghost') ? '<div class="mp-wipic note">Which ghost options get before and after pages is set with each one, in the Room tab › Ghost options (Print pictures).</div>' : ''}${k === 'gallery' && pr.items.includes('gallery') && typeof visOptsHTML === 'function' ? visOptsHTML() : ''}`).join('')}<label class="checkrow mp-colorrow"><input type="checkbox" class="mp-color"${pr.color ? ' checked' : ''}> Drawings in color</label><label class="checkrow mp-colorrow" title="Marks every page as an estimate and puts the estimated price on the Scope of work, with a note that the price can vary or change"><input type="checkbox" class="mp-est"${pr.estimate ? ' checked' : ''}> Estimate</label><label class="checkrow mp-colorrow" title="What if and ghost options and their prices show only on the price pages and the What if / Before and after pictures, after the price pages at the very end. Untick to show options on the Scope of work estimate and the bid cover too."><input type="checkbox" class="mp-optend"${mpOptsEnd(pr) ? ' checked' : ''}> Options only at the end</label></div>
    ${pr.items.includes('scope') ? `<label class="f mp-scopef"><span>Scope of work notes (printed under the list; saved with the job)</span><textarea class="mp-scope" rows="2" placeholder="Anything else included or not included, e.g. Removal of old cabinets by others. Plumbing and electrical by others.">${esc(S.job.scope || '')}</textarea></label>` : ''}
    ${typeof cbdOptsHTML === 'function' ? cbdOptsHTML(pr) : ''}
    ${typeof PRINT_LAYOUTS !== 'undefined' ? `<div class="mp-lay"><label class="f"><span>Cover</span><select class="mp-lpick" data-k="cover" aria-label="Cover layout">${PRINT_LAYOUTS.filter(l => l.kind === 'cover').map(l => `<option value="${l.id}"${plFor(pr, 'cover') === l ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
      <label class="f"><span>Title block</span><select class="mp-lpick" data-k="block" aria-label="Title block layout"><option value="none"${pr.block === 'none' ? ' selected' : ''}>Plain strip</option>${PRINT_LAYOUTS.filter(l => l.kind === 'block').map(l => `<option value="${l.id}"${plFor(pr, 'block') === l ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
      <button class="btn sm" data-act="pl-open" data-id="${(plFor(pr, 'cover') || {}).id || ''}">${icon('edit')}Edit layouts</button></div>` : ''}</div></div>
    <style id="mp-pagecss">${mpPageCSS(pg)}</style>
    <div class="mp-pages${pr.color ? '' : ' mp-line'}${pg.port ? ' mp-port' : ''}">${mpPages(pr)}</div>`;
  el.hidden = false;
  // Pages are drawn at paper size; a narrow window shows them smaller.
  const pgs = el.querySelector('.mp-pages'); if (pgs) pgs.style.zoom = String(Math.min(1, (el.clientWidth - 40) / (pg.w * 96 + 32)));
  // 0.64.662: pages added, put in order and laid out by hand (printlay.js) go in before the numbers.
  const ml = typeof mlApply === 'function';
  if (pgs) { mpKeyPages(pgs); mpPaginate(pgs); if (ml) mlPagesIn(pgs, pr); mpApplyOff(pgs, pr); if (ml) mlApply(pgs, pr); mpNumber(pgs); mpRemoveButtons(pgs); if (typeof printPhotoButtons === 'function') printPhotoButtons(pgs); if (typeof printOwnPics === 'function') printOwnPics(pgs); }
  mpFitText(el);
  if (typeof printBarNote === 'function') printBarNote();
  if (pr.items.includes('gallery') && typeof visScan === 'function') visScan();
  if (typeof mlAfter === 'function') mlAfter();
}
// Long sheets with a title block (Notes, Scope of work, price pages) are cut into paper-size sheets, each with its own
// title block, so nothing runs off a page on screen or on paper (Ayden 2026-11-19: "Price goes off the page as well").
// Tables are split between rows; a table's header row repeats on the next sheet.
function mpPaginate(root) {
  root.querySelectorAll('.mp-page.mp-flow.mp-draw').forEach(src => {
    const heads = [...src.children].filter(c => c.matches('.mp-esttag, footer.pl-block, header.mp-hd'));
    const queue = [...src.children].filter(c => !heads.includes(c)), cls = src.className.replace(/\bmp-flow\b/, 'mp-split');
    let cur, n = 0;
    // A long sheet cut in several keeps its key on each piece (#2, #3…), so one of them can be taken out on its own.
    const fresh = () => { cur = document.createElement('section'); cur.className = cls; if (src.dataset.pk) cur.dataset.pk = src.dataset.pk + (n ? '#' + (n + 1) : ''); n++; heads.forEach(h => cur.appendChild(h.cloneNode(true))); src.parentNode.insertBefore(cur, src); };
    // A little spare room: the printer's sheet is a touch shorter than the one on screen.
    const over = () => { const pb = parseFloat(getComputedStyle(cur).paddingBottom) || 0, gap = parseFloat(getComputedStyle(cur).rowGap) || 0;
      // Everything stacked (title block included) must fit above the bottom padding.
      const used = [...cur.children].filter(c => getComputedStyle(c).position !== 'absolute').reduce((a, c) => a + c.offsetHeight + gap, 0);
      return used + (parseFloat(getComputedStyle(cur).paddingTop) || 0) + pb + 6 > cur.clientHeight; };
    const empty = () => cur.children.length === heads.length;
    // Moves the rows of table n (or of the one table inside n) that fit onto this sheet; the rest stay in n.
    const split = n => {
      // A table, or a block holding one table (with its heading before it: the heading goes with the first rows only).
      const t = n.tagName === 'TABLE' ? n : n.lastElementChild && n.lastElementChild.tagName === 'TABLE' && n.querySelectorAll(':scope > table').length === 1 ? n.lastElementChild : null;
      const tb = t && t.tBodies[0]; if (!tb || tb.rows.length < 2) return null;
      const t1 = t.cloneNode(false); if (t.tHead) t1.appendChild(t.tHead.cloneNode(true));
      const b1 = document.createElement('tbody'); t1.appendChild(b1);
      const part = t === n ? t1 : n.cloneNode(false);
      const heads = part === t1 ? [] : [...n.children].filter(x => x !== t);
      if (part !== t1) { heads.forEach(x => part.appendChild(x.cloneNode(true))); part.appendChild(t1); }
      cur.appendChild(part);
      while (tb.rows.length > 1) { const r = tb.rows[0]; b1.appendChild(r); if (over()) { tb.insertBefore(r, tb.firstChild); break; } }
      if (!b1.rows.length) { part.remove(); return null; }
      heads.forEach(x => x.remove()); // the rest of the table carries on under the header row alone
      if (t1.tFoot) t1.tFoot.remove();
      return part;
    };
    fresh();
    while (queue.length) {
      const n = queue.shift(); cur.appendChild(n);
      if (!over()) continue;
      n.remove();
      if (split(n)) { queue.unshift(n); fresh(); continue; }
      if (empty()) { cur.appendChild(n); if (queue.length) fresh(); continue; }
      queue.unshift(n); fresh();
    }
    src.remove();
  });
}
// Page numbers ("3 of 12"). Each page keeps its %%PG%% text, so the pages can be numbered again after one is taken out.
function mpNumber(root) {
  const pages = [...root.querySelectorAll('.mp-page')];
  pages.forEach((p, i) => {
    if (!p._pg) { p._pg = []; const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); while (w.nextNode()) if (w.currentNode.nodeValue.includes('%%PG%%')) p._pg.push([w.currentNode, w.currentNode.nodeValue]); }
    p._pg.forEach(([t, v]) => { t.nodeValue = v.split('%%PG%%').join(`${i + 1} of ${pages.length}`); });
  });
  if (typeof cbdIndex === 'function') cbdIndex(root, pages);
}
// Each page gets a Remove button on screen (Ayden 2026-11-30: "delete individual pages before printing"). A removed
// page is left out of the print and the rest are numbered again. 0.64.421: it stays out (kept on the job for this
// preset, mpApplyOff) until Put back pages.
function mpRemoveButtons(root) {
  root.querySelectorAll('.mp-page').forEach(p => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm mp-rm'; 
    b.title = 'Take this page out of the print'; b.setAttribute('aria-label', 'Remove this page'); b.innerHTML = icon('trash') + 'Remove page';
    p.appendChild(b);
  });
}
// Nothing runs off a page: title block and cover text that is too long for its box gets smaller until it fits, and a
// drawing page whose lists don't fit shrinks their type (the drawing gives up room first, as it is scaled to fit).
function mpFitText(el) {
  el.querySelectorAll('.mp-page .pl-text').forEach(t => {
    const base = parseFloat(t.style.fontSize) || 10; let f = base;
    while (f > base * 0.45 && (t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1)) { f *= 0.92; t.style.fontSize = f.toFixed(2) + 'pt'; }
  });
  // A sheet that must stay one sheet (the bid summary, .mp-fitbox) gets smaller as a whole until it fits its page (or the
  // drawing area of its set sheet), a little spare left for the printer (Ayden 2026-12-21: "dont allow it to go off the page").
  el.querySelectorAll('.mp-page .mp-fitbox').forEach(b => {
    const box = b.closest('.bp-in') || b.closest('.mp-page'); b.style.zoom = '';
    const over = () => box.scrollHeight > box.clientHeight + 1 || b.scrollHeight > b.clientHeight + 2;
    for (let i = 0, k = 1; i < 16 && over(); i++) { k *= 0.94; b.style.zoom = String(k); }
  });
  el.querySelectorAll('.mp-page.mp-draw').forEach(p => {
    const lists = [...p.querySelectorAll('.mp-cabs,.ctp-spec,.mp-specs,.mp-notes,.mp-note,.mp-hd')]; if (!lists.length) return;
    for (let i = 0, k = 1; i < 10 && p.scrollHeight > p.clientHeight + 1; i++) { k *= 0.9; lists.forEach(l => { l.style.zoom = String(k); }); }
  });
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('#multiprint .mp-rm'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const pg = b.closest('.mp-page'), root = pg && pg.parentNode; if (!root) return;
  if (root.querySelectorAll('.mp-page').length <= 1) { flash('Keep at least one page'); return; }
  const pr = mpPreset(), k = pg.dataset.pk;
  if (k) { const e = mpEdits(); e.off = e.off || {}; e.off[pr.id] = [...new Set([...(e.off[pr.id] || []), k])]; mpEditsSave(); }
  pg.remove(); mpNumber(root); ui.mpRemoved = (ui.mpRemoved || 0) + 1; mpPutBackNote();
}, true);
// Esc leaves Print (the layout editor, when open over it, closes first).
document.addEventListener('keydown', e => {
  const el = $('#multiprint'); if (e.key !== 'Escape' || !el || el.hidden) return;
  const ed = $('#pleditor'); if (ed && !ed.hidden) return;
  e.stopImmediatePropagation(); el.hidden = true; document.body.classList.remove('printing-multi');
}, true);
function mpSave() { shopSave('printPresets', PRINT_PRESETS, 'print presets'); }
document.addEventListener('change', e => {
  const t = e.target; if (!t.closest || !t.closest('#multiprint')) return;
  const pr = mpPreset();
  if (t.classList.contains('mp-room')) { ui.cutRoom = t.value; showMultiPrint(); return; }
  if (t.classList.contains('mp-pick')) ui.mpPreset = t.value;
  else if (t.classList.contains('mp-name')) pr.name = t.value || pr.name;
  else if (t.classList.contains('mp-title')) pr.title = t.value;
  else if (t.classList.contains('mp-color')) pr.color = t.checked;
  else if (t.classList.contains('mp-plist')) pr.priceList = t.checked;
  else if (t.classList.contains('mp-est')) pr.estimate = t.checked;
  else if (t.classList.contains('mp-optend')) { if (t.checked) delete pr.optsAll; else pr.optsAll = true; }
  else if (t.classList.contains('mp-pbrk')) { pr.priceBreak = t.checked; if (t.checked && !pr.items.includes('price')) pr.items.push('price'); }
  else if (t.classList.contains('mp-scope')) { mutate(() => { S.job.scope = t.value.trim(); }); showMultiPrint(); return; }
  else if (t.classList.contains('mp-paper')) { pr.paper = t.value; if (typeof printPicsClear === 'function') printPicsClear(); }
  else if (t.classList.contains('mp-lpick')) pr[t.dataset.k] = t.value;
  else if (t.classList.contains('mp-item')) pr.items = [...document.querySelectorAll('#multiprint .mp-item:checked')].map(x => x.value);
  else return;
  mpSave(); showMultiPrint();
});

/* ----- L6: recuts (broken or miscut parts to run again). Remnants are kept in CNC Cutlist. ----- */
// The recut file: the same CNC file with only the parts on the recut list, at the recut quantity.
function cncRecutFile() {
  const all = cncPartFile(), list = S.job.recuts || [];
  // Same cabinet, part name and size: a cabinet can have three drawer fronts of different heights.
  const size = p => { const xs = (p.outline || []).map(q => q.x ?? q[0]), ys = (p.outline || []).map(q => q.y ?? q[1]); return xs.length ? [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)].map(v => v / 25.4).sort((a, b) => b - a) : null; };
  const fits = (r, p) => { if (!(r.L > 0)) return true; const z = size(p); if (!z) return true; const w = [r.L, r.W].sort((a, b) => b - a); return Math.abs(z[0] - w[0]) < 0.05 && Math.abs(z[1] - w[1]) < 0.05; };
  const pick = list.map(r => { const p = all.file.parts.find(q => q.cabinet === r.cab && q.name === r.name && fits(r, q)); return p ? { ...p, id: p.id + '-R', quantity: r.qty, recut: true } : null; }).filter(Boolean);
  const mats = new Set(pick.map(p => p.material));
  return { ...all.file, job: { ...all.file.job, name: all.file.job.name + ' recuts' }, materials: all.file.materials.filter(m => mats.has(m.id)), parts: pick };
}
function recutCard() {
  const list = S.job.recuts || []; if (!list.length) return '';
  return `<div class="card recuts">${cardHead(`Recuts (${list.reduce((a, r) => a + r.qty, 0)})`, `<button class="btn sm primary" data-act="rc-send">${icon('upload')}Send recuts to CNC</button><button class="btn sm" data-act="rc-clear">Clear</button>`)}
    <div class="tscroll"><table class="t"><thead><tr><th>Room</th><th>Cab</th><th>Part</th><th>Qty</th><th>Why</th><th></th></tr></thead><tbody>${list.map((r, i) => `<tr><td>${esc(r.room)}</td><td>${esc(r.cab)}</td><td>${esc(r.name)}${r.L ? ` <span class="muted">${fmtLen(r.L)} × ${fmtLen(r.W)}</span>` : ''}</td>
      <td style="width:70px"><input type="text" class="rc-in num" data-i="${i}" data-k="qty" value="${r.qty}" aria-label="Recut quantity"></td><td><input type="text" class="rc-in" data-i="${i}" data-k="why" value="${esc(r.why || '')}" placeholder="Chipped edge" aria-label="Why"></td>
      <td style="width:40px"><button class="btn sm" data-act="rc-del" data-id="${i}" aria-label="Remove from recuts">×</button></td></tr>`).join('')}</tbody></table></div></div>`;
}
document.addEventListener('change', e => {
  const t = e.target; if (!t.classList || !t.classList.contains('rc-in')) return;
  mutate(() => { const r = (S.job.recuts || [])[+t.dataset.i]; if (!r) return; if (t.dataset.k === 'qty') r.qty = Math.max(1, parseInt(t.value, 10) || 1); else r.why = t.value; });
});

/* ----- L7: paperless shop view, one cabinet at a time, sized for a phone ----- */
function shopCabs() { const out = []; S.rooms.forEach(rm => withRoom(rm, () => S.cabinets.forEach(c => out.push({ c, room: rm, lbl: LBL[c.id] || c.name })))); return out; }
function renderShop() {
  const el = $('#tab-shop'); if (!el) return;
  const list = shopCabs(); if (!list.length) { el.innerHTML = '<div class="pagehead"><h2>Shop view</h2></div><div class="card cardbody muted">No cabinets yet.</div>'; return; }
  let i = list.findIndex(x => x.c.id === ui.shopCab); if (i < 0) i = 0;
  const { c, room, lbl } = list[i], done = (S.job.shopDone || {})[c.id] || {};
  const parts = withRoom(room, () => buildParts(c).parts.filter(p => p.cabId === c.id)), keyOf = (p, k) => `${p.name}#${k}`;
  const n = parts.length, got = parts.filter((p, k) => done[keyOf(p, k)]).length, pct = n ? Math.round(got / n * 100) : 0;
  const cabDone = x => { const d = (S.job.shopDone || {})[x.c.id] || {}; return Object.keys(d).length && Object.values(d).every(Boolean) ? ' ✓' : ''; };
  el.innerHTML = `<div class="shopview">
    <div class="sv-nav"><button class="btn" data-act="sv-go" data-id="${list[(i - 1 + list.length) % list.length].c.id}" aria-label="Previous cabinet">${icon('chevl')}</button>
      <select class="sv-pick" aria-label="Cabinet">${list.map(x => `<option value="${x.c.id}"${x.c.id === c.id ? ' selected' : ''}>${esc(x.lbl)} · ${esc(x.c.name)}${S.rooms.length > 1 ? ' · ' + esc(x.room.name) : ''}${cabDone(x)}</option>`).join('')}</select>
      <button class="btn" data-act="sv-go" data-id="${list[(i + 1) % list.length].c.id}" aria-label="Next cabinet">${icon('chevr')}</button></div>
    <div class="sv-head"><h2>${esc(lbl)} <span>${esc(c.name)}</span></h2><div class="muted">${esc(room.name)} · ${fmtLen(c.w)} W × ${fmtLen(c.h)} H × ${fmtLen(c.d)} D</div>
      <div class="sv-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div><div class="sv-count">${got} of ${n} parts done</div></div>
    ${c.notes ? `<div class="sv-notes">${esc(c.notes).replace(/\n/g, '<br>')}</div>` : ''}
    <ul class="sv-parts">${parts.map((p, k) => `<li><label class="${done[keyOf(p, k)] ? 'on' : ''}"><input type="checkbox" class="sv-chk" data-cab="${c.id}" data-k="${esc(keyOf(p, k))}"${done[keyOf(p, k)] ? ' checked' : ''}>
      <span class="sv-p"><b>${esc(p.report || p.name)}${p.qty > 1 ? ` ×${p.qty}` : ''}</b><span>${fmtLen(p.L)} × ${fmtLen(p.W)} · ${esc((mat(p.mat) || {}).name || '')}${p.ops.length ? ` · ${p.ops.length} ops` : ''}</span></span></label></li>`).join('')}</ul>
    <div class="row-actions"><button class="btn" data-act="sv-all" data-id="${c.id}">${icon('check')}All done</button><button class="btn" data-act="sv-none" data-id="${c.id}">Clear</button>${typeof qDrawings === 'function' && (c.drawings || []).length ? '' : ''}</div>
    ${(c.drawings || []).length && typeof qDrawings === 'function' ? qDrawings(c) : ''}</div>`;
}
document.addEventListener('change', e => {
  const t = e.target; if (!t.classList) return;
  if (t.classList.contains('sv-pick')) { ui.shopCab = t.value; renderShop(); }
  if (t.classList.contains('sv-chk')) mutate(() => { S.job.shopDone = S.job.shopDone || {}; const d = S.job.shopDone[t.dataset.cab] = S.job.shopDone[t.dataset.cab] || {}; if (t.checked) d[t.dataset.k] = true; else delete d[t.dataset.k]; });
});

/* ----- L8: construction methods: save the job's build settings by name and load them into another job ----- */
let METHODS = [];
shopLoad('methods', v => { if (Array.isArray(v)) METHODS = v; });
function methodsBox() {
  const cur = METHODS.find(m => m.id === ui.method) || METHODS[0];
  return `<div class="card methods">${cardHead('Construction methods', '<span class="note">A saved set of construction parameters and job picks (joints, slides, templates)</span>')}<div class="cardbody mt-row">
    ${METHODS.length ? `<label class="f"><span>Method</span><select class="mt-pick" aria-label="Construction method">${METHODS.map(m => `<option value="${m.id}"${cur && m.id === cur.id ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
      <button class="btn primary" data-act="mt-load">Use for this job</button><button class="btn" data-act="mt-update" title="Save this job's settings over the picked method">Update from job</button><button class="btn" data-act="mt-del">${icon('trash')}Delete</button><button class="btn" data-act="mt-exp">${icon('download')}Export</button>` : '<span class="muted">None saved yet.</span>'}
    <label class="f"><span>Save this job's settings as</span><input type="text" class="mt-name" placeholder="Frameless, 3/4 confirmat" aria-label="New method name"></label><button class="btn" data-act="mt-save">${icon('plus')}Save as method</button>
    <label class="btn">${icon('upload')}Import<input type="file" class="mt-imp" accept=".json,application/json" hidden></label></div></div>`;
}
function methodFromJob(name) { return { id: uid('cm'), name, params: JSON.parse(JSON.stringify(S.job.params || {})), defaults: JSON.parse(JSON.stringify(S.job.defaults || {})) }; }
function methodsSave() { shopSave('methods', METHODS, 'construction methods'); }
document.addEventListener('change', e => {
  const t = e.target; if (!t.classList) return;
  if (t.classList.contains('mt-pick')) { ui.method = t.value; render(); }
  if (t.classList.contains('mt-imp') && t.files[0]) {
    t.files[0].text().then(tx => { const d = JSON.parse(tx), l = (Array.isArray(d) ? d : d.methods || [d]).filter(m => m && m.params); if (!l.length) throw new Error('none'); l.forEach(m => METHODS.push({ ...m, id: uid('cm') })); methodsSave(); render(); flash(`Imported ${l.length}`); }).catch(() => flash('That file has no construction methods'));
    t.value = '';
  }
});

/* ----- Actions ----- */
function libs2Act(a, id) {
  switch (a) {
    case 'mp-open': if (typeof printPicsClear === 'function') printPicsClear(); if (typeof visScanAgain === 'function') visScanAgain(); showMultiPrint(); return true;
    case 'mp-order': { const pr = mpPreset(); if (id === 'visual') pr.order = 'visual'; else delete pr.order; mpSave(); showMultiPrint(); return true; }
    case 'mp-vismv': case 'mp-visdel': return typeof visAct === 'function' && visAct(a, id);
    // 0.64.296: price sheet style Cabinet list / Breakdown / Total only (replaces the Cabinet list tick).
    case 'mp-pstyle': { const pr = mpPreset(); pr.priceStyle = id === 'total' ? 'total' : 'list'; delete pr.priceList; if (!pr.items.includes('price')) pr.items.push('price'); mpSave(); showMultiPrint(); return true; }
    case 'mp-priceby': { const pr = mpPreset(); pr.priceBy = id === 'room' ? 'room' : 'job'; if (!pr.items.includes('price')) pr.items.push('price'); mpSave(); showMultiPrint(); return true; }
    case 'mp-orient': { const pr = mpPreset(); pr.orient = id === 'port' ? 'port' : 'land'; if (typeof printPicsClear === 'function') printPicsClear(); mpSave(); showMultiPrint(); return true; }
    case 'mp-putback': { const pr = mpPreset(), e = S.job.printEdits; if (e && e.off) { delete e.off[pr.id]; mpEditsSave(); } showMultiPrint(); return true; }
    // 0.64.150: open or fold Pages and options / the warnings without drawing the pages again.
    case 'mp-opts': case 'mp-warns': {
      const k = a === 'mp-opts' ? 'mpOpts' : 'mpWarns', box = $('#multiprint .' + a), btn = $(`#multiprint [data-act="${a}"]`); ui[k] = !ui[k];
      if (box) box.hidden = !ui[k]; if (btn) btn.setAttribute('aria-expanded', String(ui[k]));
      const sh = btn && btn.querySelector('.mp-warnshow'); if (sh) sh.textContent = ui[k] ? 'Hide' : 'Show';
      return true; }
    case 'mp-bidstd': if (typeof cbdFillStd === 'function') cbdFillStd(); return true;
    case 'mp-photo': if (typeof printPhotoRun === 'function') printPhotoRun(); return true;
    case 'mp-photostop': if (typeof printPhotoStop !== 'undefined') printPhotoStop = true; return true;
    case 'mp-blender': if (typeof printBlenderRun === 'function') printBlenderRun(); return true;
    case 'mp-blenderstop': if (typeof printBlenderStop === 'function') printBlenderStop(); return true;
    case 'mp-close': { const el = $('#multiprint'); if (el) el.hidden = true; if (typeof printSceneForget === 'function') printSceneForget(); document.body.classList.remove('printing-multi'); return true; }
    case 'mp-print': {
      // 0.64.402: the 3D pictures are drawn behind the pages; printing waits for the last one.
      if (typeof printQueueRun !== 'undefined' && printQueueRun) { flash('Finishing the 3D pictures, then printing…'); printPicsReady().then(() => libs2Act('mp-print')); return true; }
      const st = document.createElement('style'); st.id = 'mp-atpage'; st.textContent = mpAtPage(mpPaper()); document.head.appendChild(st);
      // Save as PDF names the file from the page title: start it with the job name (Ayden 2026-11-19), then the preset.
      // The hub shows the designer in a frame, so its title is set too when it can be, and both put back afterwards.
      const fname = mpFileName();
      const docs = [document]; try { if (window.parent !== window && window.parent.document) docs.push(window.parent.document); } catch (_) { }
      const was = docs.map(d => d.title); docs.forEach(d => { d.title = fname; });
      // 0.64.89: printed plans belong in the job's Plans & Job folder. The print window can't be told where to save, so
      // the full file path goes on the clipboard: paste it in the Save as PDF name box.
      if (typeof jobPdfPath === 'function') { const pdf = jobPdfPath(fname); if (pdf && navigator.clipboard) { navigator.clipboard.writeText(pdf).catch(() => {}); flash('Job folder path copied. To save the PDF in its Plans & Job folder, pick Save as PDF (or Microsoft Print to PDF) and paste with Ctrl+V in the file name box.'); } }
      document.body.classList.add('printing-multi'); setTimeout(() => { window.print(); document.body.classList.remove('printing-multi'); st.remove(); docs.forEach((d, i) => { d.title = was[i]; }); }, 50); return true;
    }
    case 'mp-pdf': mpSavePdf(); return true;
    case 'mp-new': { const p = { id: uid('pp'), name: 'New preset', title: '{JOB}', items: ['cutlist'] }; PRINT_PRESETS.push(p); ui.mpPreset = p.id; mpSave(); showMultiPrint(); return true; }
    case 'mp-del': { const pr = mpPreset(); PRINT_PRESETS = PRINT_PRESETS.filter(p => p !== pr); ui.mpPreset = PRINT_PRESETS[0].id; mpSave(); showMultiPrint(); return true; }
    case 'rc-add': {
      const sc = cutScope(), p = sc.parts.find((q, i) => q.cabId + '#' + i === id); if (!p) return true;
      mutate(() => { S.job.recuts = S.job.recuts || []; const ex = S.job.recuts.find(r => r.cab === p.cab && r.name === p.name && r.room === p.room && Math.abs((r.L || 0) - p.L) < 0.01 && Math.abs((r.W || 0) - p.W) < 0.01); if (ex) ex.qty++; else S.job.recuts.push({ room: p.room, cab: p.cab, name: p.name, L: p.L, W: p.W, qty: 1, why: '' }); });
      flash(`${p.name} added to recuts`); return true;
    }
    case 'rc-del': mutate(() => { (S.job.recuts || []).splice(+id, 1); }); return true;
    case 'rc-clear': mutate(() => { S.job.recuts = []; }); return true;
    case 'rc-send': {
      const f = cncRecutFile(); if (!f.parts.length) { flash('None of the recut parts are in the CNC file'); return true; }
      const job = S.job.name.replace(/[^\w -]/g, '').trim() || 'job', name = `${job} recuts.json`, text = JSON.stringify(f, null, 2);
      if (typeof inHub === 'function' && inHub() && Hub.files) hubSaveOver(new File([text], name), `CNC/${job}`).then(() => flash(`Saved to Files › CNC › ${job}`), err => flash('Could not save: ' + err.message));
      else libDownload(name, f);
      return true;
    }
    case 'sv-open': ui.shopCab = id || ui.shopCab; goTab('shop'); return true;
    case 'sv-go': ui.shopCab = id; renderShop(); return true;
    case 'sv-all': case 'sv-none': {
      const x = shopCabs().find(q => q.c.id === id); if (!x) return true;
      const parts = withRoom(x.room, () => buildParts(x.c).parts.filter(p => p.cabId === x.c.id));
      mutate(() => { S.job.shopDone = S.job.shopDone || {}; S.job.shopDone[id] = a === 'sv-all' ? Object.fromEntries(parts.map((p, k) => [`${p.name}#${k}`, true])) : {}; }); return true;
    }
    case 'mt-save': { const n = ($('.mt-name') || {}).value || ''; if (!n.trim()) { flash('Type a name for the method first'); return true; } const m = methodFromJob(n.trim()); METHODS.push(m); ui.method = m.id; methodsSave(); render(); flash(`Saved ${m.name}`); return true; }
    case 'mt-update': { const m = METHODS.find(x => x.id === ui.method) || METHODS[0]; if (!m) return true; const f = methodFromJob(m.name); m.params = f.params; m.defaults = f.defaults; methodsSave(); flash(`Updated ${m.name}`); return true; }
    case 'mt-del': { const m = METHODS.find(x => x.id === ui.method) || METHODS[0]; if (!m) return true; METHODS = METHODS.filter(x => x !== m); ui.method = null; methodsSave(); render(); return true; }
    case 'mt-exp': { const m = METHODS.find(x => x.id === ui.method) || METHODS[0]; if (m) libDownload(`${m.name.replace(/[^\w -]/g, '')}.json`, { format: 'cabinet-designer-methods', methods: [m] }); return true; }
    case 'mt-load': {
      const m = METHODS.find(x => x.id === ui.method) || METHODS[0]; if (!m) return true;
      // Picks that name something this job doesn't have (a joint or slide from another shop) are left as they are.
      const have = JSON.stringify({ ...S, job: null }), skip = [];
      mutate(() => {
        S.job.params = { ...JSON.parse(JSON.stringify(m.params)) };
        Object.entries(m.defaults || {}).forEach(([k, v]) => { if (typeof v !== 'string' || !v || have.includes(`"${v}"`)) S.job.defaults[k] = v; else skip.push(k); });
      });
      flash(`Using ${m.name}${skip.length ? ` (${skip.length} pick${skip.length > 1 ? 's' : ''} not in this job kept as they were)` : ''}`); return true;
    }
  }
  return false;
}
