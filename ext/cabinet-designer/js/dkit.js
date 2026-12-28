/* ---------- Designer kit (0.64.654, Ayden 2026-12-22: "I want this to be better for designing for interior designers",
   "lets do all 4 for the designer view") ----------
   Four things for working with interior designers, in the app (Room tab › Designer) and in the designer file (Walk file
   menu › Send to designer, walkexport.js), which carries all four:
   1. Looks: whole looks saved on the job (S.job.looks: cabinet color, finish, door style, pulls, tops, walls, ceiling,
      floor, wall finish, light color). One click puts a look on the job (undo takes it back); Side by side shows two
      looks of the same view with their prices. The designer file carries every look ticked "In designer file" as its
      own 3D, so the designer swaps looks in their file too.
   2. Material board: one page per room with a swatch of every finish, door style, top, pull, wall paint, floor and light
      color, made from the job (Print item 'board', and Materials in the designer file). No prices.
   3. Inspiration: a photo or concept board in, its colors out, matched to the shop's paints (SW, BM, F&B), woods,
      melamines, tops, wall paints and floors; saved as a look in one click (in the file it goes in the designer's notes).
   4. Designer notes: in the designer file the designer clicks anything (a cabinet, a wall, a top, the floor), leaves a
      note and can pick a different color for it (seen on the doors at once), then sends a small .cdnotes file back.
      In the app, Walk file menu › Designer notes in… brings it in; each note can be shown, accepted (its color goes on
      the cabinet, the cabinets like it, the room's walls, tops or floor) or rejected. Saved as S.job.dnotes.
   Looks and notes change only the look of the job (texture picks and Settings picks the user could make by hand);
   nothing here changes how a cabinet is built. */
'use strict';

/* ===== 1. Looks ===== */
// The Settings picks a look carries, in the order they are put on (a finish moves the wood box and tops first, so a
// look's own top pick lands after it).
const DK_SET = ['finish', 'doorT', 'pull', 'countertop'];
// The texture picks a look carries: the cabinets' (with the Bases / Uppers / Talls picks), tops, molding, walls, ceiling, floor.
const dkTexKeys = () => [...texWithKinds(['doors', 'drawers', 'finished', 'toe', 'pulls', 'tops', 'molding']), 'walls', 'ceiling', 'floor'];
const dkLooks = () => (S.job && Array.isArray(S.job.looks) ? S.job.looks : []);
const dkLook = id => dkLooks().find(l => l.id === id) || null;
const dkOwn = (x, f) => !!x && Object.prototype.hasOwnProperty.call(x, f);
// The look of room r as it shows now.
function dkLookNow(r = curRoom()) {
  const set = {}; DK_SET.forEach(k => { const v = roomSet(k, r); if (v) set[k] = v; });
  const tex = {}; dkTexKeys().forEach(k => { const p = texGen(k, r); if (p) tex[k] = p; });
  return { set, doorSwap: S.job.doorSwap ? { ...S.job.doorSwap } : null, tex, wallFin: typeof wallFinOf === 'function' ? wallFinOf(r) : '', ceilTemp: (r && r.ceilTemp) || '', stripTemp: (r && r.stripTemp) || '' };
}
// The whole job's looks as they are now: the job's picks and each room's own (a room with picks of its own keeps them).
function dkJobNow() {
  const d = S.job.defaults || {}, keys = dkTexKeys(), job = { set: {}, tex: {}, doorSwap: S.job.doorSwap ? { ...S.job.doorSwap } : null, wallFin: S.job.wallFin || '' }, rooms = {};
  DK_SET.forEach(k => { if (d[k]) job.set[k] = d[k]; });
  keys.forEach(k => { const p = S.job.tex && S.job.tex[k]; if (p) job.tex[k] = p; });
  S.rooms.forEach(r => {
    const o = { set: {}, tex: {}, wallFin: r.wallFin || '', ceilTemp: r.ceilTemp || '', stripTemp: r.stripTemp || '' };
    DK_SET.forEach(k => { if (r.settings && r.settings[k]) o.set[k] = r.settings[k]; });
    keys.forEach(k => { if (r.tex && r.tex[k]) o.tex[k] = r.tex[k]; });
    rooms[r.id] = o;
  });
  return { job, rooms };
}
// A look as room r shows it (the job's picks with the room's own over them).
function dkFlat(L, r) {
  const a = (L && L.at) || {}; if (!a.job) return a;
  const o = (a.rooms || {})[r && r.id] || {};
  return { set: { ...a.job.set, ...(o.set || {}) }, tex: { ...a.job.tex, ...(o.tex || {}) }, doorSwap: a.job.doorSwap, wallFin: o.wallFin || a.job.wallFin, ceilTemp: o.ceilTemp || '', stripTemp: o.stripTemp || '' };
}
// A part of the room set to one pick everywhere (a photo's color, a designer's pick): on the job, off every room's own.
function dkAtPut(at, keys, p) { keys.forEach(k => { at.job.tex[k] = p; Object.values(at.rooms || {}).forEach(o => { if (o.tex) delete o.tex[k]; }); }); return at; }
// Puts look L on the job (or on its one room, L.room), noting in back how to put every pick back. Only picks that
// differ are touched, so a look the job already has changes nothing. A cabinet's own picks (its own finish, door
// template, colors) stay, as with a room or job pick by hand (0.64.618).
function dkLookPut(L, back) {
  const a = (L && L.at) || {}, keep = (x, f) => back.push([x, f, dkOwn(x, f), x[f]]), keys = dkTexKeys(), d = S.job.defaults;
  const rm = (L && L.room && S.rooms.find(r => r.id === L.room)) || null;
  let finMoved = false;
  // o's own picks become want's: texture keys in o.tex, Settings picks in o.settings ('' = follow the job).
  const texTo = (o, want) => {
    const t = { ...(o.tex || {}) }; let ch = false;
    keys.forEach(k => { const v = want[k] || ''; if ((t[k] || '') === v) return; ch = true; if (v) t[k] = v; else delete t[k]; });
    if (ch) { keep(o, 'tex'); o.tex = t; }
  };
  const setTo = (r, want) => {
    const t = { ...(r.settings || {}) }; let ch = false;
    DK_SET.forEach(k => { const v = want[k] || ''; if ((t[k] || '') === v) return; ch = true; if (k === 'finish') finMoved = true; if (v) t[k] = v; else delete t[k]; });
    if (ch) { keep(r, 'settings'); r.settings = t; }
  };
  const val = (o, f, v) => { if ((o[f] || '') !== (v || '')) { keep(o, f); o[f] = v || ''; } };
  if (rm) {
    // A look for one room: its picks become the room's own.
    setTo(rm, { ...(rm.settings || {}), ...(a.set || {}) });
    texTo(rm, a.tex || {});
    if (a.wallFin) val(rm, 'wallFin', a.wallFin);
    if (a.ceilTemp) val(rm, 'ceilTemp', a.ceilTemp);
    if (a.stripTemp) val(rm, 'stripTemp', a.stripTemp);
  } else {
    const J = a.job || { set: a.set || {}, tex: a.tex || {}, doorSwap: a.doorSwap, wallFin: a.wallFin };
    DK_SET.forEach(k => { const v = J.set && J.set[k]; if (v && d[k] !== v) { keep(d, k); d[k] = v; if (k === 'finish') finMoved = true; } });
    texTo(S.job, J.tex || {});
    if (J.wallFin) val(S.job, 'wallFin', J.wallFin);
    // A pick that goes is left empty, not taken off (taken off and put back, it came back in another place in the job).
    if ('doorSwap' in J && JSON.stringify(S.job.doorSwap || null) !== JSON.stringify(J.doorSwap || null)) { keep(S.job, 'doorSwap'); S.job.doorSwap = J.doorSwap ? { ...J.doorSwap } : undefined; }
    S.rooms.forEach(r => {
      const o = a.job ? (a.rooms || {})[r.id] || {} : { tex: {}, set: {} };
      setTo(r, o.set || {}); texTo(r, o.tex || {});
      val(r, 'wallFin', o.wallFin || '');
      if (a.job) { val(r, 'ceilTemp', o.ceilTemp || ''); val(r, 'stripTemp', o.stripTemp || ''); }
      else { if (a.ceilTemp) val(r, 'ceilTemp', a.ceilTemp); if (a.stripTemp) val(r, 'stripTemp', a.stripTemp); }
    });
  }
  // A new finish moves the wood boxes and veneer tops to its wood, as the Settings pick does (finBoxFollow).
  if (finMoved && typeof wiFinBoxFollow === 'function') wiFinBoxFollow(rm, back);
  // ...and a top the look picks lands after that.
  if (finMoved) { const ct = rm ? a.set && a.set.countertop : (a.job ? a.job.set : a.set || {}).countertop; if (ct) { if (rm) { const t = { ...(rm.settings || {}) }; if (t.countertop !== ct) { keep(rm, 'settings'); t.countertop = ct; rm.settings = t; } } else if (d.countertop !== ct) { keep(d, 'countertop'); d.countertop = ct; } } }
  if (typeof clearDoorLimits === 'function') clearDoorLimits();
  return back;
}
function dkLookBack(back) {
  for (let i = back.length - 1; i >= 0; i--) { const [o, k, ow, v] = back[i]; if (k === '.length') o.length = v; else if (ow) o[k] = v; else delete o[k]; }
  if (typeof clearDoorLimits === 'function') clearDoorLimits();
}
// Runs fn with look L on the job, then puts the job back exactly (like a What if, wiTry).
function dkLookTry(L, fn) {
  if (!L) return fn();
  const back = []; if (typeof WI_DEPTH === 'number') WI_DEPTH++;
  try { dkLookPut(L, back); return fn(); } finally { dkLookBack(back); if (typeof WI_DEPTH === 'number') WI_DEPTH--; }
}
function dkLookName() { const n = dkLooks().length + 1; let s = 'Look ' + n, i = n; while (dkLooks().some(l => l.name === s)) s = 'Look ' + ++i; return s; }
function dkLookSave(name, at, room) {
  const L = { id: 'lk' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: name || dkLookName(), at: at || (room ? dkLookNow(roomById(room) || curRoom()) : dkJobNow()), room: room || '', file: true };
  mutate(() => { S.job.looks = [...dkLooks(), L]; });
  return L;
}
function dkLookUse(id) {
  const L = dkLook(id); if (!L) return;
  mutate(() => { dkLookPut(L, []); });
  flash(`${L.name} is on ${L.room ? (roomById(L.room) || {}).name || 'its room' : 'every room'}. Undo takes it back.`);
}
// The job's price with look L on (null when it can't be priced).
function dkLookPrice(L) {
  const ps = typeof priceSheet === 'function' ? priceSheet() : null; if (!ps || typeof priceJob !== 'function') return null;
  try { return dkLookTry(L, () => priceJob(ps)).total; } catch (_) { return null; }
}
// One line naming what a look is: cabinet color, door style, top, walls.
function dkLookWords(L) {
  const a = L.room ? L.at || {} : dkFlat(L, curRoom()), T = a.tex || {}, w = [];
  const pk = p => (p ? dkPickName(p) : '');
  const fin = a.set && a.set.finish && finishList().find(f => f.id === a.set.finish);
  w.push(pk(T.doors) || (fin && fin.name) || '');
  const dt = a.set && a.set.doorT && doorTpl(a.set.doorT); if (dt) w.push(dt.name);
  if (T.tops) w.push(pk(T.tops) + ' tops'); else if (a.set && a.set.countertop) { const ct = countertop(a.set.countertop); if (ct) w.push(ct.name + ' tops'); }
  if (T.walls) w.push(pk(T.walls) + ' walls');
  return w.filter(Boolean).join(' · ');
}
// The name of a texture pick: a paint by its name (shop paints, then SW / BM / F&B), a photo by its library name.
function dkPickName(p) {
  if (!p) return '';
  if (p[0] === '#') {
    const h = p.toLowerCase(), list = [...(typeof TEX_PAINTS !== 'undefined' ? TEX_PAINTS : []), ...(typeof WALL_PAINTS !== 'undefined' ? WALL_PAINTS : []), ...dkMetals()];
    const own = list.find(x => x[0].toLowerCase() === h); if (own) return own[1];
    const P = typeof PAINTS !== 'undefined' && PAINTS ? PAINTS : {};
    for (const [b, l] of [['sw', 'SW '], ['bm', 'BM '], ['fb', 'F&B ']]) { const x = (P[b] || []).find(y => '#' + String(y[2]).toLowerCase() === h); if (x) return l + x[0] + ' ' + x[1]; }
    return 'Paint ' + h;
  }
  if (p.startsWith('fl:')) { const f = typeof floorOf === 'function' && floorOf(p.slice(3)); return f ? f.n : 'Floor'; }
  const s = skinOf(p, null); return (s && s.name) || p.split('/').pop().replace(/\.\w+$/, '');
}

/* ===== 2. Material board ===== */
const DK_KIND = { Base: 'Bases', Wall: 'Uppers', Tall: 'Talls' };
// The board of room r: sections of swatches { t, items: [{ key, name, sub, col, img, svg, where }] }.
function dkBoard(r) {
  return withRoom(r, () => {
    const secs = [], sec = t => secs.find(s => s.t === t) || (secs.push({ t, items: [] }), secs[secs.length - 1]);
    const add = (t, it, where) => { const s = sec(t); let x = s.items.find(y => y.key === it.key); if (!x) s.items.push(x = { ...it, where: new Set() }); if (where) x.where.add(where); };
    const look = m => { if (!m) return { col: '#cccccc', img: '' }; const u = texURL(m); return { col: m.color || '#cccccc', img: u && !/^data:/.test(u) ? u : u || '' }; };
    const pickOr = (p, m) => (p ? dkPickName(p) : (m && m.name) || '');
    const cabs = (S.cabinets || []).filter(c => !c.gplan && !(typeof isFixtureCab === 'function' && isFixtureCab(c)));
    cabs.forEach(c => {
      if (c.autoOf) return;
      const where = DK_KIND[typeof cabKind === 'function' ? cabKind(c) : c.cat] || (c.cat ? c.cat + 's' : 'Cabinets');
      let fin = null; try { fin = finishList().find(f => f.id === cabSet(c, 'finish')) || finishList()[0]; } catch (_) {}
      const fm = fin && mat(fin.front), dl = texLook(fm, 'doors', c);
      if (dl) add('Cabinet colors and finishes', { key: 'f:' + dl.id, name: pickOr(texPickOf('doors', c), dl), sub: fin ? fin.name : '', ...look(dl) }, where);
      const dw = texLook(fm, 'drawers', c); if (dw && dl && dw.id !== dl.id) add('Cabinet colors and finishes', { key: 'f:' + dw.id, name: pickOr(texPickOf('drawers', c), dw), sub: 'Drawer fronts', ...look(dw) }, where);
      // The door style, drawn in the color it is painted or stained.
      try {
        const dt = doorTpl(cabSet(c, 'doorT')), ds = doorStyle(styleFor(c, 'door', '', (c.cat === 'Wall' && dt.wallDoor) || dt.door));
        if (ds && ds.id) { const m = dl && dl.id ? dl.id : ds.mat; add('Door style', { key: 'd:' + ds.id + '|' + m, name: ds.name, sub: typeof doorSpecs === 'function' ? [].concat(doorSpecs(ds)).join(' · ') : '', svg: doorRenderSVG({ ...ds, mat: m, panelMat: ds.panelMat && ds.panelMat !== ds.mat ? ds.panelMat : m }, 15, 24) }, where); }
      } catch (_) {}
      try {
        const cm = cabMatT(cabSet(c, 'cabMatT')), im = texLook(mat(cm && cm.carcass), 'inside', c);
        if (im) add('Cabinet inside', { key: 'i:' + im.id, name: pickOr(texPickOf('inside', c), im), sub: cm ? cm.name : '', ...look(im) }, where);
      } catch (_) {}
      try {
        const dt = doorTpl(cabSet(c, 'doorT')), p = hw(cabSet(c, 'pull') || (dt && dt.pull));
        if (p) { const pp = texPickOf('pulls', c); add('Hardware', { key: 'h:' + p.id + '|' + pp, name: p.name, sub: pp ? 'Finish: ' + dkPickName(pp) : 'Pulls and knobs', col: pp && pp[0] === '#' ? pp : '#9aa0a6', img: pp && pp[0] !== '#' ? look(skinOf(pp, null)).img : '' }, where); }
      } catch (_) {}
    });
    try {
      countertopRuns().filter(t => t.on).forEach(t => {
        const L = topLookOf(t); if (!L) return;
        add('Countertops', { key: 't:' + L.id, name: L.skin ? dkPickName(L.skin) : L.name, sub: t.tpl ? t.tpl.name : '', ...look(L) });
      });
    } catch (_) {}
    const room = curRoom(), paint = (k, t, sub) => { const p = texPickOf(k); if (p) { const s = skinOf(p, null); add('Walls, ceiling and floor', { key: k + ':' + p, name: dkPickName(p), sub, col: (s && s.color) || '#ddd', img: s ? look(s).img : '' }); } };
    const fins = typeof WALL_FINS !== 'undefined' ? WALL_FINS : [], wf = fins.find(x => x[0] === (typeof wallFinOf === 'function' ? wallFinOf(room) : ''));
    paint('walls', 'Walls', 'Walls' + (wf && wf[0] !== 'smooth' ? ', ' + wf[1].toLowerCase() : ''));
    paint('ceiling', 'Ceiling', 'Ceiling');
    if (texPickOf('floor')) paint('floor', 'Floor', 'Floor');
    else if (typeof FLOORS !== 'undefined' && FLOORS[0]) add('Walls, ceiling and floor', { key: 'floor:0', name: FLOORS[0].n, sub: 'Floor', col: FLOORS[0].col });
    // Lights: the room's light color, then each kind of light in it.
    const temps = typeof LIGHT_TEMPS !== 'undefined' ? LIGHT_TEMPS : [], tOf = v => temps.find(x => x.v === v) || (v && v[0] === '#' ? { l: 'Custom color', c: v } : null);
    const lights = (room && room.lights) || [];
    const ct = tOf((room && room.ceilTemp) || (typeof LIGHT_TEMP0 !== 'undefined' ? LIGHT_TEMP0 : 'neutral'));
    if (ct) add('Lights', { key: 'lt:' + ct.l, name: ct.l, sub: 'Light color', col: ct.c });
    const styles = typeof CEIL_STYLES !== 'undefined' ? CEIL_STYLES : [], cnt = {};
    lights.forEach(l => { const n = l.kind === 'strip' ? 'LED strip lights' : l.kind === 'ceiling' ? (l.style === 'model' ? String(l.model || 'Hanging light').replace(/^Light_/, '').replace(/_/g, ' ') : ((styles.find(s => s.v === (l.style || 'can')) || {}).l || 'Ceiling light')) : l.kind === 'wall' || l.wall ? 'Wall lights' : ''; if (n && !/fan/i.test(n)) cnt[n] = (cnt[n] || 0) + 1; });
    Object.entries(cnt).forEach(([n, k]) => add('Lights', { key: 'll:' + n, name: n, sub: k + (k === 1 ? ' light' : ' lights'), col: '#f4e6c8' }));
    // Appliances and plumbing fixtures by name.
    (S.fixtures || []).filter(f => /fridge|refrig|range|cook|oven|hood|dish|micro|sink|faucet|wine|freez|wash|dry|bev/i.test((f.kind || '') + ' ' + (f.type || '') + ' ' + (f.name || '')) && !/window|door/i.test(f.kind || ''))
      .forEach(f => add('Appliances and fixtures', { key: 'a:' + (f.name || f.kind) + (f.model || ''), name: f.name || String(f.kind || 'Appliance').replace(/^./, ch => ch.toUpperCase()), sub: f.model ? String(f.model).replace(/^std:/, '') : '', line: true }));
    return secs.filter(s => s.items.length);
  });
}
// The board as HTML: a grid of sections, each a row of swatch tiles.
function dkBoardHTML(r, secs) {
  secs = secs || dkBoard(r);
  if (!secs.length) return '<div class="dkb-empty">Nothing drawn in this room yet.</div>';
  const sw = it => it.svg ? `<div class="dkb-sw dkb-door">${it.svg}</div>` : it.img ? `<div class="dkb-sw"><img src="${esc(it.img)}" alt=""></div>`
    : `<div class="dkb-sw"><svg viewBox="0 0 10 10" preserveAspectRatio="none"><rect width="10" height="10" fill="${esc(it.col || '#ccc')}"/></svg></div>`;
  // Appliances and fixtures are a list of names (a grey box each said nothing).
  const line = it => `<li><b>${esc(it.name)}</b>${it.sub ? ` <span>${esc(it.sub)}</span>` : ''}</li>`;
  return `<div class="dkb">${secs.map(s => `<div class="dkb-sec"><h4>${esc(s.t)}</h4>${s.items.every(it => it.line) ? `<ul class="dkb-list">${s.items.map(line).join('')}</ul>` : `<div class="dkb-tiles">${s.items.map(it => `<div class="dkb-tile">${sw(it)}<b>${esc(it.name)}</b>${it.sub ? `<span>${esc(it.sub)}</span>` : ''}${it.where && it.where.size ? `<i>${esc([...it.where].join(', '))}</i>` : ''}</div>`).join('')}</div>`}</div>`).join('')}</div>`;
}
// Print item 'board': one page per room.
function printBoardPage(pr, room, head) {
  return `<section class="mp-page land mp-draw dkb-page">${head(room.name, 'Material board')}<h3 class="mp-nh">Material board · ${esc(typeof roomLabel === 'function' ? roomLabel(room) : room.name)}</h3>${dkBoardHTML(room)}</section>`;
}
const DK_CSS = `
.dkb{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px 18px;align-content:start}
.dkb-sec h4{margin:0 0 6px;font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#56647a;border-bottom:1px solid #d8dce3;padding-bottom:3px}
.dkb-tiles{display:flex;flex-wrap:wrap;gap:10px}
.dkb-tile{width:112px;display:flex;flex-direction:column;gap:2px;font-size:11px;line-height:1.25;break-inside:avoid}
.dkb-tile b{font-size:12px}.dkb-tile span{color:#56647a}.dkb-tile i{color:#8a94a6;font-style:normal;font-size:10px}
.dkb-sw{width:112px;height:84px;border-radius:6px;overflow:hidden;border:1px solid rgba(0,0,0,.15);background:#f4f3f0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.dkb-sw img,.dkb-sw>svg{width:100%;height:100%;object-fit:cover;display:block}
.dkb-door{display:flex;align-items:center;justify-content:center;padding:4px;background:#fff}.dkb-door svg{height:100%;width:auto}
.dkb-empty{color:#56647a;padding:20px}
.dkb-list{margin:0;padding-left:16px;font-size:12px;line-height:1.5}.dkb-list span{color:#56647a}
.dkb-page .dkb{margin-top:6px}
`;

/* ===== 3. Inspiration: colors of a photo matched to the shop's library ===== */
// These few are carried whole into the designer file too (walkexport.js), so they use nothing from the app.
function dkLab(hex) {
  const v = parseInt(String(hex).replace('#', '').slice(0, 6), 16), c = [v >> 16 & 255, v >> 8 & 255, v & 255].map(x => { x /= 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
  const X = (c[0] * 0.4124 + c[1] * 0.3576 + c[2] * 0.1805) / 0.95047, Y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, Z = (c[0] * 0.0193 + c[1] * 0.1192 + c[2] * 0.9505) / 1.08883;
  const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
// The k main colors of a picture (an image or canvas), biggest share first: [{ hex, w }].
function dkPalette(img, k = 6) {
  const N = 72, cv = document.createElement('canvas'), w0 = img.naturalWidth || img.width, h0 = img.naturalHeight || img.height, s = N / Math.max(w0, h0);
  cv.width = Math.max(1, Math.round(w0 * s)); cv.height = Math.max(1, Math.round(h0 * s));
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0, cv.width, cv.height);
  const d = g.getImageData(0, 0, cv.width, cv.height).data, px = [];
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) px.push([d[i], d[i + 1], d[i + 2]]);
  if (!px.length) return [];
  // k-means from spread-out starts (the next start is the pixel farthest from the ones picked).
  const dist = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const cs = [px[Math.floor(px.length / 2)].slice()];
  while (cs.length < k) { let best = null, bd = -1; for (let i = 0; i < px.length; i += 3) { const dd = Math.min(...cs.map(c => dist(px[i], c))); if (dd > bd) { bd = dd; best = px[i]; } } if (!best || bd < 30) break; cs.push(best.slice()); }
  let n = new Array(cs.length).fill(0);
  for (let it = 0; it < 12; it++) {
    const sum = cs.map(() => [0, 0, 0]); n = new Array(cs.length).fill(0);
    px.forEach(p => { let bi = 0, bd = Infinity; cs.forEach((c, i) => { const dd = dist(p, c); if (dd < bd) { bd = dd; bi = i; } }); sum[bi][0] += p[0]; sum[bi][1] += p[1]; sum[bi][2] += p[2]; n[bi]++; });
    cs.forEach((c, i) => { if (n[i]) { c[0] = sum[i][0] / n[i]; c[1] = sum[i][1] / n[i]; c[2] = sum[i][2] / n[i]; } });
  }
  const hx = c => '#' + c.map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
  return cs.map((c, i) => ({ hex: hx(c), w: n[i] / px.length })).filter(x => x.w > 0.02).sort((a, b) => b.w - a.w);
}
// The n library picks ([pick, name, hex]) closest to color hex.
function dkNear(hex, list, n = 4) {
  const L = dkLab(hex), dE = h => { const q = dkLab(h); return Math.hypot(L[0] - q[0], L[1] - q[1], L[2] - q[2]); };
  return list.map(x => [x, dE(x[2])]).sort((a, b) => a[1] - b[1]).slice(0, n).map(x => x[0]);
}
// Which photo color each part of the room starts on: the cabinets the biggest color, the walls the lightest of the rest,
// the tops the next lightest, the floor the darkest. Each can be moved to another photo color.
function dkRoles(pal) {
  const Lof = p => dkLab(p.hex)[0], left = pal.slice(), take = p => { const i = left.indexOf(p); if (i >= 0) left.splice(i, 1); return pal.indexOf(p); };
  const out = {};
  out.fronts = take(left[0]);
  const byL = () => left.slice().sort((a, b) => Lof(b) - Lof(a));
  if (left.length) out.walls = take(byL()[0]); else out.walls = out.fronts;
  if (left.length) out.tops = take(byL()[0]); else out.tops = out.walls;
  if (left.length) out.floor = take(byL().pop()); else out.floor = out.fronts;
  return out;
}
const DK_ROLES = [['fronts', 'Cabinets'], ['pulls', 'Hardware'], ['tops', 'Countertops'], ['walls', 'Walls'], ['floor', 'Floor']];
// Metal finishes for pulls (the wall lights' and faucets' list): [pick, name, hex]. Realistic draws a pull's color as metal.
const dkMetals = () => (typeof LIGHT_METALS !== 'undefined' ? LIGHT_METALS.filter(m => m.v).map(m => [m.v, m.l, m.v]) : []);

// What a photo's colors can match, by part: [pick, name, hex]. Paints by brand code, woods and melamines, tops, floors.
async function dkCands() {
  try { if (typeof loadTexLib === 'function') await loadTexLib(); } catch (_) {}
  try { if (typeof loadPaints === 'function') await loadPaints(); } catch (_) {}
  const P = typeof PAINTS !== 'undefined' && PAINTS ? PAINTS : {}, lib = typeof TEXLIB !== 'undefined' && TEXLIB ? TEXLIB : [];
  const brand = [['sw', 'SW '], ['bm', 'BM '], ['fb', 'F&B ']].flatMap(([b, l]) => (P[b] || []).filter(x => x && x[2]).map(x => ['#' + String(x[2]).toLowerCase(), l + x[0] + ' ' + x[1], '#' + String(x[2]).toLowerCase()]));
  const own = list => (list || []).map(([h, n]) => [h, n, h]);
  const tex = cats => lib.filter(t => cats.includes(t.c) && t.col).map(t => ['textures/' + t.p, t.n, t.col]);
  return {
    fronts: [...own(typeof TEX_PAINTS !== 'undefined' ? TEX_PAINTS : []), ...tex(['Wood', 'Melamine']), ...brand],
    walls: [...own(typeof WALL_PAINTS !== 'undefined' ? WALL_PAINTS : []), ...brand],
    tops: tex(['Tops']),
    floor: (typeof FLOORS !== 'undefined' ? FLOORS : []).filter(f => f.col).map(f => ['fl:' + f.k, f.n, f.col]),
    pulls: dkMetals(),
  };
}
// The tex keys a part's pick goes on.
// Swarm 12-27: a finish schedule can name the bases and uppers apart (two-tone), and pulls cover the Bases / Uppers / Talls pulls too.
const dkRoleTex = role => (role === 'fronts' ? texWithKinds(TEX_ALL) : role === 'base' ? texTileKeys('kind:Base') : role === 'upper' ? texTileKeys('kind:Wall') : role === 'pulls' ? texWithKinds(['pulls']) : [role]);
// One part's row on the photo and finish-schedule screens: its name, what it was matched from (lead), and the picks to choose from.
const dkRoleRow = (k, l, lead, near, cur) => `<div class="dk-irole"><b>${esc(l)}</b>${lead}<span class="dk-imatch">${near.map(x => `<button class="dk-sw${cur && cur[0] === x[0] ? ' on' : ''}" data-im="${esc(k)}" data-v="${esc(x[0])}" title="${esc(x[1])}"><i style="background:${esc(x[2])}"></i>${esc(x[1])}</button>`).join('')}</span></div>`;
// Saves the picked parts ({ role: [pick, name, hex] }, in roles' order) as a look on the whole job.
function dkPicksSave(name, pick, roles) {
  const at = dkJobNow();
  roles.forEach(([k]) => { const p = pick[k]; if (p && p[0]) dkAtPut(at, dkRoleTex(k), p[0]); });
  const L = dkLookSave(name, at, '');
  dkModalClose(); flash(`Saved look ${L.name}. Use it or see it side by side in Room tab › Designer.`);
  return L;
}

/* ===== 4. Designer notes (brought in from a designer file) ===== */
const dkNotes = () => (S.job && Array.isArray(S.job.dnotes) ? S.job.dnotes : []);
async function dkNotesIn(files) {
  const add = [];
  for (const f of files || []) {
    let j = null; try { j = JSON.parse(await f.text()); } catch (_) {}
    if (!j || j.kind !== 'cdnotes' || !Array.isArray(j.notes)) { flash(`${f.name} is not a designer notes file`); continue; }
    j.notes.forEach(n => add.push({ ...n, by: n.by || j.by || 'Designer', got: new Date().toISOString().slice(0, 10), job: j.job || '', st: 'open' }));
  }
  if (!add.length) return;
  const have = new Set(dkNotes().map(n => n.id));
  const fresh = add.filter(n => !have.has(n.id));
  if (fresh.length) mutate(() => { S.job.dnotes = [...dkNotes(), ...fresh]; });
  flash(fresh.length ? `${fresh.length} designer note${fresh.length > 1 ? 's' : ''} brought in` : 'Those notes are already in this job');
  dkNotesOpen();
}
function dkNotesPick() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.cdnotes,.json,application/json'; inp.multiple = true;
  inp.onchange = () => dkNotesIn([...inp.files]); inp.click();
}
// What accepting a note does, in words ('' when it is a note to read only).
function dkNoteDoes(n) {
  if (n.kind === 'look') return 'Put look ' + (n.lookName || '') + ' on the job';
  if (n.kind === 'inspo') return 'Save its colors as a look';
  if (!n.pick) return '';
  const room = roomById(n.room), c = n.cab && room && (room.cabinets || []).find(x => x.id === n.cab);
  const what = n.surf === 'walls' ? 'the walls' : n.surf === 'ceiling' ? 'the ceiling' : n.surf === 'floor' ? 'the floor' : n.surf === 'tops' ? 'the countertops' : n.scope === 'room' ? 'every cabinet' : n.scope === 'kind' ? 'the ' + (DK_KIND[n.kind2] || 'cabinets like it').toLowerCase() : c ? 'cabinet ' + (n.label || '') : 'the cabinets';
  return `${n.pickName || dkPickName(n.pick)} on ${what}${room ? ' in ' + room.name : ''}`;
}
// Accept: the note's color goes where the designer meant it (as a texture pick, look only), or its look goes on.
function dkNoteAccept(id) {
  const n = dkNotes().find(x => x.id === id); if (!n) return;
  if (n.kind === 'look') { const L = dkLooks().find(l => l.id === n.lookId) || dkLooks().find(l => l.name === n.lookName); if (!L) { flash('That look is no longer in this job'); return; } mutate(() => { dkLookPut(L, []); n.st = 'ok'; }); flash(`${L.name} is on. Undo takes it back.`); return dkNotesOpen(); }
  if (n.kind === 'inspo') { const at = dkJobNow(); Object.entries(n.picks || {}).forEach(([role, p]) => { if (p && p[0]) dkAtPut(at, dkRoleTex(role), p[0]); }); const L = { id: 'lk' + Date.now().toString(36), name: `${n.by || 'Designer'}'s photo`, at, room: '', file: true }; mutate(() => { S.job.looks = [...dkLooks(), L]; n.st = 'ok'; }); flash(`Saved as look ${L.name}: Use it in Room tab › Designer.`); return dkNotesOpen(); }
  const room = roomById(n.room);
  mutate(() => {
    if (n.pick && room) {
      const put = (o, keys) => { o.tex = { ...(o.tex || {}) }; keys.forEach(k => { o.tex[k] = n.pick; }); };
      if (['walls', 'ceiling', 'floor', 'tops'].includes(n.surf)) put(room, [n.surf]);
      else if (n.scope === 'room') put(room, TEX_ALL);
      else if (n.scope === 'kind' && n.kind2) put(room, texTileKeys('kind:' + n.kind2));
      else { const c = (room.cabinets || []).find(x => x.id === n.cab); if (c) put(c, TEX_ALL); }
    }
    n.st = 'ok';
  });
  if (n.pick) flash('Done: ' + dkNoteDoes(n) + '. Undo takes it back.');
  dkNotesOpen();
}
function dkNoteSet(id, st) { const n = dkNotes().find(x => x.id === id); if (!n) return; mutate(() => { n.st = st; }); dkNotesOpen(); }
function dkNoteShow(id) {
  const n = dkNotes().find(x => x.id === id); if (!n) return;
  const room = roomById(n.room);
  if (!room) { flash('That room is no longer in this job'); return; }
  dkModalClose();
  if (ui.tab !== 'room') goTab('room');
  if (S.roomId !== room.id) switchRoom(room.id);
  const c = n.cab && (room.cabinets || []).find(x => x.id === n.cab);
  if (c) select({ type: 'cab', id: c.id });
  if (n.cam && n.camRoom === room.id) {
    if (ui.viewMode !== '3d') setView('3d');
    requestAnimationFrame(() => { ensureRoomViewer(); if (roomViewer) roomViewer.setView(n.cam); });
  }
}

/* ----- The app's windows ----- */
function dkModal(title, body, wide) {
  dkModalClose();
  const box = document.createElement('div'); box.className = 'photo-modal dk-modal'; box.id = 'dkmodal';
  box.innerHTML = `<div class="photo-card dk-card${wide ? ' wide' : ''}"><div class="photo-head"><b>${esc(title)}</b><span class="grow"></span><button class="btn" data-dk="close">${icon('close')}Close</button></div><div class="dk-body">${body}</div></div>`;
  box.addEventListener('click', e => { if (e.target === box || e.target.closest('[data-dk=close]')) dkModalClose(); });
  document.body.appendChild(box);
  const k = e => { if (e.key === 'Escape') { dkModalClose(); removeEventListener('keydown', k, true); } }; addEventListener('keydown', k, true);
  return box;
}
function dkModalClose() { const b = document.getElementById('dkmodal'); if (b) b.remove(); }
function dkNotesOpen() {
  const list = dkNotes(), open = list.filter(n => n.st === 'open');
  const card = n => {
    const room = roomById(n.room), does = dkNoteDoes(n), st = n.st === 'ok' ? 'Accepted' : n.st === 'no' ? 'Rejected' : '';
    return `<div class="dkn${n.st !== 'open' ? ' done' : ''}">${n.shot || n.photo ? `<img class="dkn-pic" src="${esc(n.photo || n.shot)}" alt="">` : ''}<div class="dkn-txt">
      <div class="dkn-head"><b>${esc(n.by || 'Designer')}</b><span>${esc([room ? room.name : n.roomName, n.label ? 'Cabinet ' + n.label : n.what].filter(Boolean).join(' · '))}</span>${st ? `<em>${st}</em>` : ''}</div>
      ${n.text ? `<p>${esc(n.text)}</p>` : ''}
      ${n.pick ? `<div class="dkn-pick"><i style="background:${esc(n.pickHex || '#ccc')}"></i>${esc(n.pickName || dkPickName(n.pick))}${n.surf === 'fronts' || !n.surf ? ` <span class="muted">(${n.scope === 'room' ? 'every cabinet in the room' : n.scope === 'kind' ? 'all ' + (DK_KIND[n.kind2] || 'like it').toLowerCase() : 'this cabinet'})</span>` : ''}</div>` : ''}
      ${n.kind === 'inspo' ? `<div class="dkn-pick">${DK_ROLES.map(([k, l]) => n.picks && n.picks[k] ? `<i style="background:${esc(n.picks[k][2])}" title="${esc(l + ': ' + n.picks[k][1])}"></i>${esc(l)}: ${esc(n.picks[k][1])}` : '').filter(Boolean).join(' ')}</div>` : ''}
      ${n.kind === 'look' ? `<div class="dkn-pick">Picked look <b>${esc(n.lookName || '')}</b></div>` : ''}
      <div class="row-actions"><button class="btn sm" data-act="dk-note-show" data-id="${esc(n.id)}"${room ? '' : ' disabled'}>${icon('eye')}Show</button>
      ${n.st === 'open' ? `<button class="btn sm primary" data-act="dk-note-ok" data-id="${esc(n.id)}" title="${esc(does || 'Mark it done')}">${icon('check')}${does ? 'Accept' : 'Done'}</button><button class="btn sm" data-act="dk-note-no" data-id="${esc(n.id)}">${icon('close')}Reject</button>` : `<button class="btn sm" data-act="dk-note-re" data-id="${esc(n.id)}">Open again</button>`}
      ${does && n.st === 'open' ? `<span class="muted dkn-does">${esc(does)}</span>` : ''}</div></div></div>`;
  };
  const body = list.length ? `<div class="note">${open.length} open of ${list.length}. Accept puts the color on (look only: texture picks, never the build or price) or the look on; undo takes it back.</div><div class="dkn-list">${[...open, ...list.filter(n => n.st !== 'open')].map(card).join('')}</div>`
    : '<div class="note">No designer notes in this job yet. The designer leaves notes in their designer file (Send to designer) and sends back a .cdnotes file.</div>';
  dkModal('Designer notes', body + `<div class="row-actions"><button class="btn" data-act="dk-notes-in">${icon('upload')}Bring in a notes file</button></div>`, true);
}
// Side by side: two looks (or the job as drawn) of the same view, with their prices.
async function dkSideBySide(a = '', b) {
  const looks = dkLooks(); if (!looks.length) { flash('Save a look first (Room tab › Designer › Save this look)'); return; }
  if (b === undefined) b = looks[0].id;
  const opt = sel => `<option value="">As drawn now</option>${looks.map(l => `<option value="${esc(l.id)}"${l.id === sel ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}`;
  const box = dkModal('Side by side', `<div class="dk-sbs">${[a, b].map((id, i) => `<div class="dk-sbs-col"><select data-dk-sbs="${i}">${opt(id)}</select><div class="dk-sbs-pic"><span class="muted">Making the picture…</span></div><div class="dk-sbs-p muted"></div></div>`).join('')}</div>`, true);
  const room = curRoom(), vw = ui.viewMode === '3d' && roomViewer && roomViewer.ok ? roomViewer.getView() : {};
  const base = dkLookPrice(null);
  const run = async () => {
    const ids = [...box.querySelectorAll('[data-dk-sbs]')].map(s => s.value);
    for (let i = 0; i < 2; i++) {
      const L = dkLook(ids[i]), col = box.querySelectorAll('.dk-sbs-col')[i];
      col.querySelector('.dk-sbs-pic').innerHTML = '<span class="muted">Making the picture…</span>';
      let url = null; try { url = await dkShotOf(L, room, vw); } catch (e) { console.warn('side by side', e); }
      if (!box.isConnected) return;
      col.querySelector('.dk-sbs-pic').innerHTML = url ? `<img src="${url}" alt="">` : '<span class="muted">No picture (3D is not available)</span>';
      const p = L ? dkLookPrice(L) : base;
      col.querySelector('.dk-sbs-p').innerHTML = (L ? esc(dkLookWords(L)) + '<br>' : '') + (p != null ? `<b>${money(p)}</b>${L && base != null ? ` (${p - base >= 0 ? '+' : ''}${money(p - base)})` : ''}` : '');
    }
  };
  box.addEventListener('change', e => { if (e.target.matches('[data-dk-sbs]')) run(); });
  run();
}
async function dkShotOf(L, room, vw) {
  if (typeof print3DShot !== 'function') return null;
  const o = { real: true, tryKey: L ? 'look:' + L.id + ':' + JSON.stringify(L.at) : '' };
  const go = x => (L ? dkLookTry(L, () => print3DShot(room, vw, { ...o, ...x })) : print3DShot(room, vw, { ...o, ...x }));
  for (let i = 0; i < 60; i++) { const n = go({ probe: true }); if (!n) break; await new Promise(r => setTimeout(r, 250)); }
  return go({});
}
// Inspiration in the app: a photo in, a look out.
function dkInspoOpen() {
  const box = dkModal('Start from a photo', `<div class="dk-inspo"><label class="dk-drop">${icon('camera')}<span>Drop a photo or concept board here, paste one (Ctrl+V), or pick a file</span><input type="file" accept="image/*" hidden></label><div class="dk-ires"></div></div>`, true);
  const res = box.querySelector('.dk-ires'), inp = box.querySelector('input');
  const take = f => { if (!f || !/^image\//.test(f.type)) return; const im = new Image(); im.onload = () => dkInspoShow(res, im); im.src = URL.createObjectURL(f); };
  inp.onchange = () => take(inp.files[0]);
  box.addEventListener('dragover', e => e.preventDefault());
  box.addEventListener('drop', e => { e.preventDefault(); take(e.dataTransfer.files[0]); });
  const paste = e => { if (!box.isConnected) { removeEventListener('paste', paste); return; } const f = [...(e.clipboardData || {}).files || []][0]; if (f) take(f); };
  addEventListener('paste', paste);
}
async function dkInspoShow(res, im) {
  const pal = dkPalette(im), C = await dkCands(); if (!pal.length) { res.innerHTML = '<div class="note">No colors found in that picture.</div>'; return; }
  const roles = dkRoles(pal), pick = {};
  // Hardware starts on the photo color closest to a metal finish.
  { const M = (C.pulls || []).map(x => dkLab(x[2])); let b = 0, bd = Infinity; pal.forEach((p, i) => { const q = dkLab(p.hex); M.forEach(m => { const d = Math.hypot(m[0] - q[0], m[1] - q[1], m[2] - q[2]); if (d < bd) { bd = d; b = i; } }); }); roles.pulls = b; }
  const draw = () => {
    res.innerHTML = `<div class="dk-irow"><img class="dk-iphoto" src="${esc(im.src)}" alt=""><div class="dk-ipal">${pal.map(p => `<i style="background:${p.hex};flex:${Math.max(0.4, p.w * 10)}" title="${p.hex}"></i>`).join('')}</div></div>
      ${DK_ROLES.map(([k, l]) => { const near = dkNear(pal[roles[k]].hex, C[k] || [], 5); if (!pick[k] || !near.some(x => x[0] === pick[k][0])) pick[k] = near[0]; return dkRoleRow(k, l, `<span class="dk-ichips">${pal.map((p, i) => `<button class="dk-chip${i === roles[k] ? ' on' : ''}" style="background:${p.hex}" data-ir="${k}:${i}" title="Match ${l.toLowerCase()} to this color"></button>`).join('')}</span>`, near, pick[k]); }).join('')}
      <div class="row-actions"><input class="dk-iname" value="${esc(dkLookName())}" aria-label="Look name"><button class="btn primary" data-act="dk-inspo-save">${icon('plus')}Save as a look</button><span class="muted">Starts from the job's look, with these colors on the cabinets, pulls, tops, walls and floor of every room.</span></div>`;
  };
  draw();
  res.onclick = e => {
    const r = e.target.closest('[data-ir]'); if (r) { const [k, i] = r.dataset.ir.split(':'); roles[k] = +i; pick[k] = null; draw(); return; }
    const m = e.target.closest('[data-im]'); if (m) { pick[m.dataset.im] = (C[m.dataset.im] || []).find(x => x[0] === m.dataset.v) || pick[m.dataset.im]; draw(); return; }
    if (e.target.closest('[data-act=dk-inspo-save]')) {
      e.stopPropagation();
      dkPicksSave((res.querySelector('.dk-iname') || {}).value, pick, DK_ROLES);
    }
  };
}

/* Swarm 12-27 (designer): a finish schedule in, a look out. Each line ("Perimeter: SW 7008 Alabaster", "Hardware: Champagne
   bronze", "Countertop: Calacatta quartz") goes to a part by its words and is matched to a paint (SW / BM / F&B), a wood or
   melamine photo, a top, a metal finish or a floor, with close alternatives to pick from. Look only, like the photo screen. */
const DK_SCHED = [['fronts', 'Cabinets'], ['base', 'Base cabinets'], ['upper', 'Upper cabinets'], ['pulls', 'Hardware'], ['tops', 'Countertops'], ['walls', 'Walls'], ['ceiling', 'Ceiling'], ['floor', 'Floor']];
// The part a schedule line is about ('' = none we can show: islands, backsplash, appliances...).
function dkSchedRole(label) {
  const t = ' ' + String(label || '').toLowerCase() + ' ';
  if (/island|backsplash|splash|appliance|plumbing|faucet|sink|light|tile/.test(t)) return '';
  if (/pull|hardware|knob|handle/.test(t)) return 'pulls';
  if (/counter|\btops?\b|worktop/.test(t)) return 'tops';
  if (/ceiling/.test(t)) return 'ceiling';
  if (/floor/.test(t)) return 'floor';
  if (/upper|wall cab/.test(t)) return 'upper';
  if (/\bbase|lower/.test(t)) return 'base';
  if (/\bwalls?\b|paint color/.test(t)) return 'walls';
  if (/perimeter|cabinet|casework|millwork|\bfinish|door|vanit/.test(t)) return 'fronts';
  return '';
}
// The candidates [pick, name, hex] whose names hold the words of text, best first: more words, the whole phrase, a real scan.
function dkWordMatch(text, list) {
  const t = String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), ws = t.split(' ').filter(w => w.length > 2 && !['the', 'and', 'with', 'finish', 'stain', 'stained', 'paint', 'painted'].includes(w));
  if (!ws.length) return [];
  return list.map(x => {
    const n = String(x[1]).toLowerCase(), nw = n.replace(/[^a-z0-9]+/g, ' ').trim(), hit = ws.filter(w => n.includes(w)).length;
    return [x, hit ? hit + hit / Math.max(1, nw.split(' ').length) + ((' ' + nw + ' ').includes(' ' + t + ' ') ? 1 : 0) + (/real scan/.test(n) ? 0.5 : 0) : 0];
  }).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map(x => x[0]);
}
// A line's value matched for part k: [best, ...alternatives] (each [pick, name, hex]).
function dkSchedMatch(k, v, C) {
  const pool = k === 'base' || k === 'upper' ? C.fronts : k === 'ceiling' ? C.walls : C[k] || [], out = [];
  const add = x => { if (x && x[0] && !out.some(y => y[0] === x[0])) out.push(x); };
  const ph = k === 'pulls' || k === 'tops' || k === 'floor' ? '' : (typeof paintLookup === 'function' ? paintLookup(v) : paintHex(v));
  // "White oak" on cabinets is the wood, not a paint called that (a paint code still wins).
  const wood = /\b(oak|maple|walnut|cherry|alder|hickory|birch|ash|pine|teak|veneer|melamine|laminate)\b/i.test(v) && !/\b(sw|bm|f\s*&\s*b)\b|\d{3,4}|\b[a-z]{2,3}-\d/i.test(v), wm = dkWordMatch(v, pool).slice(0, 5);
  if (wood) wm.forEach(add);
  if (ph) add([ph, (typeof paintName === 'function' && paintName(ph)) || dkPickName(ph), ph]);
  wm.forEach(add);
  if (!out.length && k !== 'pulls' && k !== 'tops' && k !== 'floor' && typeof bidFinishPick === 'function') { const b = bidFinishPick(v); if (b) { const x = pool.find(y => y[0] === b); add(x || [b, dkPickName(b), pickColor(b) || '#ccc']); } }
  if (out.length) dkNear(out[0][2], pool, 6).forEach(add);
  return out.slice(0, 6);
}
function dkSchedOpen() {
  const box = dkModal('Start from a finish schedule', `<div class="dk-sched"><textarea class="dk-stext" rows="7" spellcheck="false" aria-label="Finish schedule" placeholder="Paste the designer's finish schedule, one finish a line:
Perimeter: SW 7008 Alabaster
Hardware: Champagne bronze
Countertop: Calacatta quartz
Walls: BM Chantilly Lace
Floor: white oak"></textarea><div class="dk-sres"></div></div>`, true);
  const ta = box.querySelector('textarea'), res = box.querySelector('.dk-sres'); let C = null, pick = {}, rows = [], name = dkLookName();
  const draw = () => {
    if (!rows.length) { res.innerHTML = ta.value.trim() ? '<div class="note">No line names cabinets, hardware, tops, walls, ceiling or floor yet. Start a line with what it is for: "Perimeter: …", "Hardware: …".</div>' : ''; return; }
    const by = {}; rows.forEach(r => { by[r.k] = r; });
    const R = DK_SCHED.filter(([k]) => by[k]);
    res.innerHTML = R.map(([k, l]) => { const r = by[k]; if (!pick[k] || !r.m.some(x => x[0] === pick[k][0])) pick[k] = r.m[0] || null;
      return dkRoleRow(k, l, `<span class="dk-sline muted" title="${esc(r.line)}">${esc(r.v)}</span>`, r.m, pick[k]); }).join('')
      + (rows.skip ? `<div class="note">Not used: ${esc(rows.skip.join(' · '))}</div>` : '')
      + `<div class="row-actions"><input class="dk-iname" value="${esc(name)}" aria-label="Look name"><button class="btn primary" data-act="dk-sched-save">${icon('plus')}Save as a look</button><span class="muted">Starts from the job's look, with these on every room. Look only: the build and price don't change.</span></div>`;
  };
  const read = async () => {
    C = C || await dkCands();
    rows = []; const skip = [];
    ta.value.split(/\r?\n/).forEach(line => {
      const s = line.replace(/^[\s\-•*\d.)]+/, '').trim(); if (!s) return;
      const at = s.search(/[:\t]|\s[-–—]\s/), lab = at > 0 ? s.slice(0, at) : s, v = (at > 0 ? s.slice(at).replace(/^[:\t\s\-–—]+/, '') : s).trim();
      const k = dkSchedRole(lab); if (!k || !v) { skip.push(s); return; }
      const m = dkSchedMatch(k, v, C); if (!m.length) { skip.push(s); return; }
      rows = rows.filter(r => r.k !== k); rows.push({ k, v, line: s, m });
    });
    if (skip.length) rows.skip = skip;
    draw();
  };
  let tm = 0; ta.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(read, 250); });
  res.addEventListener('input', e => { if (e.target.matches('.dk-iname')) name = e.target.value; });
  res.onclick = e => {
    const m = e.target.closest('[data-im]'); if (m) { const r = rows.find(x => x.k === m.dataset.im); pick[m.dataset.im] = (r && r.m.find(x => x[0] === m.dataset.v)) || pick[m.dataset.im]; draw(); return; }
    if (e.target.closest('[data-act=dk-sched-save]')) { e.stopPropagation(); dkPicksSave(name, pick, DK_SCHED); }
  };
  ta.focus();
}

/* ----- Room tab › Designer ----- */
function dkBox() {
  const looks = dkLooks(), notes = dkNotes(), open = notes.filter(n => n.st === 'open').length, r = curRoom(), many = S.rooms.length > 1;
  const rows = looks.map(L => `<div class="dk-look" data-dk-look="${esc(L.id)}"><input data-dk-name="${esc(L.id)}" value="${esc(L.name)}" aria-label="Look name"><span class="muted dk-lw">${esc(dkLookWords(L))}${L.room ? ' · ' + esc((roomById(L.room) || {}).name || 'one room') + ' only' : ''}</span>
    <span class="row-actions"><button class="btn sm primary" data-act="dk-look-use" data-id="${esc(L.id)}" title="Put this look on ${L.room ? 'its room' : 'every room'} (undo takes it back)">Use</button><button class="btn sm" data-act="dk-sbs" data-id="${esc(L.id)}" title="This look beside the job as drawn now, same view, with prices">Side by side</button><button class="btn sm" data-act="dk-look-upd" data-id="${esc(L.id)}" title="Save the job's look as it shows now into this look">Update</button><button class="btn sm${L.file !== false ? ' on' : ''}" data-act="dk-look-file" data-id="${esc(L.id)}" aria-pressed="${L.file !== false}" title="Goes in the designer file so the designer can swap to it (each look adds to the file's size)">In designer file</button><button class="btn sm" data-act="dk-look-del" data-id="${esc(L.id)}" title="Delete this look" aria-label="Delete">${icon('trash')}</button></span></div>`).join('');
  return `<div class="psec box dk-box">${secHead('palette', 'Designer', 'teal')}
    <div class="dk-h">Looks</div>${rows || '<div class="note show">Save the look this room has now (cabinet color, finish, door style, pulls, tops, walls, floor, light color), change it, and save another. Swap between them in one click or see two side by side.</div>'}
    <div class="row-actions"><button class="btn sm" data-act="dk-look-save" data-id="">${icon('plus')}Save this look${many ? ' (whole job)' : ''}</button>${many ? `<button class="btn sm" data-act="dk-look-save" data-id="${esc(r ? r.id : '')}">${icon('plus')}For this room only</button>` : ''}<button class="btn sm" data-act="dk-inspo">${icon('camera')}From a photo…</button><button class="btn sm" data-act="dk-sched" title="Paste a designer's finish schedule (Perimeter: SW 7008 Alabaster, Hardware: Champagne bronze…) and save it as a look">${icon('edit')}From a finish schedule…</button>${looks.length ? `<button class="btn sm" data-act="dk-sbs" data-id="">${icon('vsplit')}Side by side</button>` : ''}</div>
    <div class="dk-h">Material board</div><div class="row-actions"><button class="btn sm" data-act="dk-board">${icon('stack')}See this room's board</button><span class="muted">Print: tick Material board.</span></div>
    <div class="dk-h">Designer notes</div><div class="row-actions"><button class="btn sm${open ? ' primary' : ''}" data-act="dk-notes">${icon('edit')}${notes.length ? `${open} open of ${notes.length}` : 'Notes'}</button><button class="btn sm" data-act="dk-notes-in">${icon('upload')}Bring in a notes file</button></div>
    <div class="note show">Walk file › Send to designer carries the looks${looks.length ? ' ticked In designer file' : ''}, each room's material board and inspiration matching; the designer leaves notes and color picks and sends back a .cdnotes file.</div></div>`;
}
function dkAct(a, id) {
  switch (a) {
    case 'dk-look-save': { const L = dkLookSave('', null, id || ''); flash(`Saved ${L.name}. Change the colors and save another to compare.`); return true; }
    case 'dk-look-use': dkLookUse(id); return true;
    case 'dk-look-upd': { const L = dkLook(id); if (L) { mutate(() => { L.at = L.room ? dkLookNow(roomById(L.room) || curRoom()) : dkJobNow(); }); flash(`${L.name} saved from the job as it shows now`); } return true; }
    case 'dk-look-del': { const L = dkLook(id); if (L) { mutate(() => { S.job.looks = dkLooks().filter(x => x.id !== id); if (!S.job.looks.length) delete S.job.looks; }); flash(`Deleted look ${L.name}. Undo brings it back.`); } return true; }
    case 'dk-look-file': { const L = dkLook(id); if (L) mutate(() => { L.file = L.file === false; }); return true; }
    case 'dk-sbs': dkSideBySide('', id || undefined); return true;
    case 'dk-inspo': dkInspoOpen(); return true;
    case 'dk-sched': dkSchedOpen(); return true;
    case 'dk-board': { const r = curRoom(); if (r) dkModal('Material board · ' + r.name, dkBoardHTML(r), true); return true; }
    case 'dk-notes': dkNotesOpen(); return true;
    case 'dk-notes-in': dkNotesPick(); return true;
    case 'dk-note-ok': dkNoteAccept(id); return true;
    case 'dk-note-no': dkNoteSet(id, 'no'); return true;
    case 'dk-note-re': dkNoteSet(id, 'open'); return true;
    case 'dk-note-show': dkNoteShow(id); return true;
  }
  return false;
}
if (typeof document !== 'undefined') document.addEventListener('change', e => {
  const el = e.target; if (!el || !el.dataset || el.dataset.dkName === undefined) return;
  const L = dkLook(el.dataset.dkName), v = el.value.trim(); if (L && v && v !== L.name) mutate(() => { L.name = v; });
});

/* ===== For the designer file (walkexport.js) ===== */
// The looks that go in the designer file, each with what the file needs to know about it.
const dkFileLooks = () => dkLooks().filter(L => L.file !== false);
// Data the designer file carries besides its 3D: the looks' names, each cabinet's number and kind (for notes), each
// room's material board per look (pictures as data), and what a color can be matched to. No prices.
async function dkFileData(rooms, looks) {
  const C = await dkCands();
  const cabs = {};
  rooms.forEach(r => withRoom(r, () => (r.cabinets || []).forEach(c => { if (c.autoOf || c.gplan) return; cabs[c.id] = { n: (typeof LBL === 'object' && LBL[c.id]) || '', name: c.name || '', kind: c.cat || '', room: r.id }; })));
  const boards = [null, ...looks].map(L => { const out = {}; dkLookTry(L, () => rooms.forEach(r => { try { out[r.id] = dkBoardHTML(r); } catch (e) { console.warn('board', e); } })); return out; });
  // Pictures in the boards go in as small pictures of their own.
  const urls = new Set(); boards.forEach(b => Object.values(b).forEach(h => { for (const m of h.matchAll(/(?:src|href)="(textures\/[^"]+)"/g)) urls.add(m[1]); }));
  const data = {};
  await Promise.all([...urls].map(async u => {
    try {
      const im = new Image(); im.crossOrigin = 'anonymous'; im.src = u.replace(/&amp;/g, '&'); await im.decode();
      const k = Math.min(1, 256 / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(im.naturalWidth * k)); cv.height = Math.max(1, Math.round(im.naturalHeight * k));
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); data[u] = cv.toDataURL('image/jpeg', 0.82);
    } catch (_) {}
  }));
  const fix = h => h.replace(/(src|href)="(textures\/[^"]+)"/g, (m, a, u) => (data[u] ? `${a}="${data[u]}"` : m));
  // A door style's wood patterns are kept in the app's hidden pattern box (texDefs): the ones the boards use go in too.
  const pats = (() => { const box = document.getElementById('texpats'); if (!box) return ''; const used = new Set(); boards.forEach(b => Object.values(b).forEach(h => { for (const m of h.matchAll(/url\(#([^)"']+)\)/g)) used.add(m[1]); })); return [...box.querySelectorAll('pattern')].filter(p => used.has(p.id)).map(p => fix(p.outerHTML)).join(''); })();
  return {
    looks: looks.map(L => ({ id: L.id, name: L.name, words: dkLookWords(L) })),
    cabs, board: { css: DK_CSS, pats, looks: boards.map(b => Object.fromEntries(Object.entries(b).map(([k, h]) => [k, fix(h)]))) },
    pal: C,
  };
}

const DK_APP_CSS = `
.dk-box .dk-h{font-weight:700;font-size:12px;margin:8px 0 4px;color:var(--t-n)}
.dk-look{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;padding:4px 0;border-bottom:1px solid var(--line)}
.dk-look input{width:130px;font-weight:600}.dk-look .dk-lw{flex:1;min-width:120px;font-size:12px}
.dk-card.wide{width:min(96vw,1200px)}.dk-body{overflow:auto;min-height:0;display:flex;flex-direction:column;gap:10px}
.dk-sbs{display:grid;grid-template-columns:1fr 1fr;gap:12px}.dk-sbs-col{display:flex;flex-direction:column;gap:6px;min-width:0}
.dk-sbs-pic{aspect-ratio:3/2;background:#e4e1db;border-radius:8px;display:flex;align-items:center;justify-content:center;overflow:hidden}.dk-sbs-pic img{width:100%;height:100%;object-fit:cover}
.dkn-list{display:flex;flex-direction:column;gap:8px}.dkn{display:flex;gap:10px;border:1px solid var(--line);border-radius:10px;padding:8px}.dkn.done{opacity:.65}
.dkn-pic{width:180px;height:120px;object-fit:cover;border-radius:6px;flex:none}.dkn-txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.dkn-head{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}.dkn-head span{color:var(--t-n);font-size:12px}.dkn-head em{font-style:normal;font-size:11px;background:var(--line);border-radius:6px;padding:1px 6px}
.dkn p{margin:0;white-space:pre-wrap}.dkn-pick{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px}.dkn-pick i{width:18px;height:18px;border-radius:4px;border:1px solid rgba(0,0,0,.2);display:inline-block}
.dkn-does{font-size:12px}
.dk-drop{display:flex;align-items:center;gap:8px;justify-content:center;border:2px dashed var(--line);border-radius:10px;padding:18px;cursor:pointer;color:var(--t-n)}
.dk-irow{display:flex;gap:10px;align-items:stretch}.dk-iphoto{max-width:260px;max-height:180px;border-radius:8px;object-fit:cover}.dk-ipal{flex:1;display:flex;border-radius:8px;overflow:hidden;min-height:60px}
.dk-irole{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:6px 0;border-bottom:1px solid var(--line)}.dk-irole>b{width:96px}
.dk-ichips{display:flex;gap:4px}.dk-chip{width:22px;height:22px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px var(--line);cursor:pointer;padding:0}.dk-chip.on{box-shadow:0 0 0 2px var(--accent)}
.dk-imatch{display:flex;gap:6px;flex-wrap:wrap}.dk-sw{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--panel);border-radius:8px;padding:4px 8px;font:inherit;font-size:12px;cursor:pointer;color:inherit}
.dk-sw i{width:20px;height:20px;border-radius:4px;border:1px solid rgba(0,0,0,.15);display:inline-block}.dk-sw.on{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.dk-iname{width:160px}
`;

(function dkStyle() { if (typeof document === 'undefined' || document.getElementById('dkcss')) return; const st = document.createElement('style'); st.id = 'dkcss'; st.textContent = DK_CSS + DK_APP_CSS; document.head.appendChild(st); })();

/* ===== In the designer file: everything below runs in the designer's browser, not in Cabinet Designer ===== */
// wxdKit(v, bar) adds the Designer panel to the designer file's bar: Notes (click anything to leave a note or pick a
// color, Send back), Looks (swap, side by side), Materials (each room's board) and Inspiration (a photo's colors matched
// to the shop's library). It uses only what the file carries (walkexport.js WX_SHIM / WXD_SHIM, walk3d.js, dkLab,
// dkPalette, dkNear, dkRoles), so everything it needs is made inside it.
function wxdKit(v, bar) {
  const D = WXDATA.data, K = D.dk || {}, looks = K.looks || [], cabs = K.cabs || {}, pal = K.pal || {};
  const escH = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEY = 'cdview-notes:' + D.name + '|' + D.made;
  const st = { notes: [], by: '', mark: false, look: 0, prev: true, panel: null, tab: 'notes', pins: null };
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j) { st.notes = j.notes || []; st.by = j.by || ''; } } catch (_) {}
  try { if (!st.by) st.by = localStorage.getItem('cdview-by') || ''; } catch (_) {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ notes: st.notes, by: st.by })); localStorage.setItem('cdview-by', st.by); } catch (_) {} };
  const nid = () => 'dn' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const roomName = id => ((S.rooms.find(r => r.id === id) || {}).name || '');
  // The room whose frame the scene on show is in (the joined room at no offset).
  const frameRoom = () => { const r = curRoom(); const base = S.rooms.find(x => x.scene === r.scene && x.M && x.M.c === 1 && !x.M.s && !x.M.x && !x.M.y); return (base || r).id; };
  const kindWord = { Base: 'bases', Wall: 'uppers', Tall: 'talls' };
  const shot = () => { try { v.renderer.shadowMap.needsUpdate = true; v.draw(); const c = v.renderer.domElement, k = Math.min(1, 480 / c.width), cv = document.createElement('canvas'); cv.width = Math.round(c.width * k); cv.height = Math.round(c.height * k); cv.getContext('2d').drawImage(c, 0, 0, cv.width, cv.height); return cv.toDataURL('image/jpeg', 0.78); } catch (_) { return ''; } };
  const camNow = () => { const c = v.cam, d = new THREE.Vector3(); c.getWorldDirection(d); const P = q => [q.x, q.y, q.z].map(n => Math.round(n * 100) / 100); return { mode: 'persp', pos: P(c.position), target: P(c.position.clone().addScaledVector(d, 48)) }; };

  /* The bar button and the panel */
  const btn = document.createElement('button'); btn.className = 'btn'; btn.dataset.wxd = 'kit'; btn.title = 'Leave notes and color picks, swap looks, see the materials, match a photo';
  btn.innerHTML = icon('palette') + 'Designer';
  const tools = bar.querySelector('.wxd-tools') || bar; tools.appendChild(btn);
  btn.addEventListener('click', e => { e.stopPropagation(); btn.blur(); panel(!st.panel); });
  // And in the Walk bar, before Stop walking.
  const wu0 = walkUI;
  walkUI = function (v2, on) {
    wu0(v2, on);
    const stp = on && WALK.ui && WALK.ui.querySelector('[data-walk=stop]'); if (!stp) return;
    const b = document.createElement('button'); b.className = 'btn sm'; b.dataset.wxd = 'kit'; b.title = btn.title; b.innerHTML = icon('palette') + 'Designer';
    stp.before(b);
    b.addEventListener('pointerdown', e => e.stopPropagation());
    b.addEventListener('click', e => { e.stopPropagation(); b.blur(); if (WALK.full && typeof walkFull === 'function') walkFull(false); panel(!st.panel); });
  };
  const flashT = t => { if (typeof flash === 'function') flash(t); };
  function panel(on, tab) {
    if (tab) st.tab = tab;
    if (!on) { if (st.panel) st.panel.remove(); st.panel = null; markMode(false); return; }
    if (!st.panel) {
      const p = document.createElement('div'); p.className = 'wxk'; st.panel = p; document.body.appendChild(p);
      ['pointerdown', 'wheel', 'keydown'].forEach(t => p.addEventListener(t, e => e.stopPropagation()));
      p.addEventListener('click', onClick); p.addEventListener('input', onInput); p.addEventListener('change', onInput);
    }
    draw();
  }
  const tabs = [['notes', 'Notes'], ...(looks.length ? [['looks', 'Looks']] : []), ['board', 'Materials'], ['inspo', 'Inspiration']];
  function draw() {
    const p = st.panel; if (!p) return;
    const head = `<div class="wxk-head"><span class="wxk-tabs">${tabs.map(([k, l]) => `<button class="btn sm" data-k-tab="${k}" aria-pressed="${st.tab === k}">${l}${k === 'notes' && st.notes.length ? ' (' + st.notes.length + ')' : ''}</button>`).join('')}</span><button class="btn sm" data-k="close" aria-label="Close">${icon('close')}</button></div>`;
    p.innerHTML = head + '<div class="wxk-body">' + (st.tab === 'looks' ? looksHTML() : st.tab === 'board' ? boardHTML() : st.tab === 'inspo' ? inspoHTML() : notesHTML()) + '</div>';
    if (st.tab === 'board') boardFix();
  }
  function notesHTML() {
    const list = st.notes.map(n => `<div class="wxk-note" data-n="${escH(n.id)}">${n.shot || n.photo ? `<img src="${escH(n.photo || n.shot)}" alt="">` : ''}<div><b>${escH(n.label ? 'Cabinet ' + n.label : n.what || 'Note')}</b> <span class="wxk-m">${escH(roomName(n.room))}</span>
      ${n.text ? `<p>${escH(n.text)}</p>` : ''}${n.pick ? `<p class="wxk-pk"><i style="background:${escH(n.pickHex)}"></i>${escH(n.pickName)}</p>` : ''}${n.kind === 'look' ? `<p>Look: <b>${escH(n.lookName)}</b></p>` : ''}${n.kind === 'inspo' ? `<p class="wxk-pk">${Object.values(n.picks || {}).map(x => `<i style="background:${escH(x[2])}" title="${escH(x[1])}"></i>`).join('')} from a photo</p>` : ''}
      <span class="wxk-row">${n.room ? `<button class="btn sm" data-k="go" data-id="${escH(n.id)}">Go there</button>` : ''}${n.kind === 'mark' ? `<button class="btn sm" data-k="edit" data-id="${escH(n.id)}">Change</button>` : ''}<button class="btn sm" data-k="del" data-id="${escH(n.id)}">Delete</button></span></div></div>`).join('');
    return `<label class="wxk-f">Your name <input data-k-by value="${escH(st.by)}" placeholder="So LARKUL knows who it’s from"></label>
      <div class="wxk-row"><button class="btn${st.mark ? ' primary' : ''}" data-k="mark" aria-pressed="${st.mark}">${icon('edit')}${st.mark ? 'Click anything in the room…' : 'Add a note'}</button><label class="wxk-m"><input type="checkbox" data-k-prev${st.prev ? ' checked' : ''}> Show my color picks</label></div>
      <div class="wxk-m">${st.mark ? 'Click a cabinet, a wall, a countertop or the floor to leave a note there or pick a different color for it. Esc stops.' : 'Notes stay in this browser until you send them.'}</div>
      <div class="wxk-list">${list || '<div class="wxk-m">No notes yet.</div>'}</div>
      <div class="wxk-row"><button class="btn primary" data-k="send"${st.notes.length ? '' : ' disabled'}>${icon('download')}Send back to LARKUL</button></div>
      <div class="wxk-m">Send back saves a small notes file. Attach it to an email to LARKUL Custom; they bring it into the job and accept or reject each note.</div>`;
  }
  function looksHTML() {
    const all = [{ name: 'As drawn', words: 'The job as LARKUL drew it' }, ...looks];
    return `<div class="wxk-m">Swap the whole job to another look, or see two side by side from where you stand.</div>
      <div class="wxk-list">${all.map((L, i) => `<label class="wxk-look"><input type="radio" name="wxkl" value="${i}"${i === st.look ? ' checked' : ''}><span><b>${escH(L.name)}</b><span class="wxk-m">${escH(L.words || '')}</span></span></label>`).join('')}</div>
      <div class="wxk-row"><select data-k-a>${all.map((L, i) => `<option value="${i}"${i === st.look ? ' selected' : ''}>${escH(L.name)}</option>`).join('')}</select><span>beside</span><select data-k-b>${all.map((L, i) => `<option value="${i}"${i === (st.look ? 0 : 1) ? ' selected' : ''}>${escH(L.name)}</option>`).join('')}</select><button class="btn sm" data-k="sbs">Side by side</button></div>
      <div class="wxk-sbs"></div>
      <div class="wxk-row"><button class="btn" data-k="like">${icon('check')}I like this look</button><span class="wxk-m">Adds it to your notes.</span></div>`;
  }
  function boardHTML() {
    const B = K.board || {}, b = (B.looks || [])[st.look] || (B.looks || [])[0] || {}, h = b[S.roomId];
    return `<div class="wxk-m">${escH(roomName(S.roomId))}${st.look ? ' · ' + escH(looks[st.look - 1].name) : ''}</div><div class="wxk-board">${h || '<div class="wxk-m">No materials for this room.</div>'}</div>`;
  }
  function boardFix() {
    const B = K.board || {};
    if (!document.getElementById('wxkcss')) { const s = document.createElement('style'); s.id = 'wxkcss'; s.textContent = B.css || ''; document.head.appendChild(s); }
    if (B.pats && !document.getElementById('texpats')) { const d = document.createElement('div'); d.id = 'texpats'; d.innerHTML = `<svg width="0" height="0" style="position:absolute"><defs>${B.pats}</defs></svg>`; document.body.appendChild(d); }
  }
  function inspoHTML() {
    return `<div class="wxk-m">A photo or concept board you like: its colors matched to LARKUL’s paints, woods, tops and floors.</div>
      <label class="btn">${icon('camera')}Pick a photo<input type="file" accept="image/*" data-k-photo hidden></label><div class="wxk-ires"></div>`;
  }

  /* Notes: click to mark */
  let down = null;
  const host = v.renderer.domElement;
  function markMode(on) {
    st.mark = !!on; document.body.classList.toggle('wxk-marking', st.mark);
    if (st.panel && st.tab === 'notes') draw();
  }
  host.addEventListener('pointerdown', e => { if (st.mark) down = { x: e.clientX, y: e.clientY }; }, true);
  host.addEventListener('pointerup', e => {
    if (!st.mark || !down) return; const d = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
    if (d > 6) return;
    e.stopPropagation(); e.preventDefault();
    const hit = hitAt(e.clientX, e.clientY); if (hit) noteCard(hit);
  }, true);
  // Taps while marking don't open doors or walk (walk3d.js listens on the same canvas).
  host.addEventListener('click', e => { if (st.mark) { e.stopPropagation(); e.preventDefault(); } }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && st.mark) { markMode(false); } }, true);
  function hitAt(cx, cy) {
    const r = host.getBoundingClientRect(), rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), v.cam);
    rc.layers.enable(1);
    const h = rc.intersectObjects(v.root.children, true).find(q => q.object.isMesh && !q.object.isSprite && !q.object.userData.batch && (q.object.visible || q.object.layers.mask & 2) && !(q.object.material && q.object.material.transparent && q.object.material.opacity < 0.4));
    if (!h) return null;
    let cabId = null, fixtId = null, wall = null, layer = null, ceil = false;
    for (let p = h.object; p; p = p.parent) { const u = p.userData || {}; cabId = cabId || u.cabId || null; fixtId = fixtId || u.fixtId || null; wall = wall || u.wall || null; layer = layer || u.layer || null; ceil = ceil || !!u.isCeil; }
    const mt = [].concat(h.object.material || [])[0];
    if (mt && mt.userData && mt.userData.ceil) ceil = true;
    const c = cabId && cabs[cabId];
    const top = /top|counter/i.test(String(layer || '')) || /countertop|^top/i.test(String(h.object.name || ''));
    const surf = c ? 'fronts' : top ? 'tops' : ceil ? 'ceiling' : wall ? 'walls' : h.point.y < 1.5 ? 'floor' : null;
    const what = c ? (c.name || 'Cabinet') : surf === 'tops' ? 'Countertop' : surf === 'walls' ? 'Wall' : surf === 'ceiling' ? 'Ceiling' : surf === 'floor' ? 'Floor' : fixtId ? 'Appliance or fixture' : 'Here';
    return { cab: c ? cabId : '', label: c ? c.n : '', kind2: c ? c.kind : '', what, surf, pt: [h.point.x, h.point.y, h.point.z].map(n => Math.round(n * 10) / 10), room: (c && c.room) || S.roomId };
  }
  // The card for a new note or one being changed.
  function noteCard(hit, n0) {
    const old = document.querySelector('.wxk-card'); if (old) old.remove();
    const n = n0 ? { ...n0 } : { id: nid(), kind: 'mark', ...hit, text: '', pick: '', pickName: '', pickHex: '', scope: 'cab' };
    const listKey = n.surf === 'walls' || n.surf === 'ceiling' ? 'walls' : n.surf === 'tops' ? 'tops' : n.surf === 'floor' ? 'floor' : 'fronts';
    const list = pal[listKey] || [];
    const quick = list.slice(0, listKey === 'fronts' ? 14 : listKey === 'walls' ? 14 : 40);
    const card = document.createElement('div'); card.className = 'wxk-card';
    const sw = x => `<button class="wxk-sw${n.pick === x[0] ? ' on' : ''}" data-p="${escH(x[0])}" title="${escH(x[1])}"><i style="background:${escH(x[2])}"></i><span>${escH(x[1])}</span></button>`;
    const body = () => `<div class="wxk-head"><b>${escH(n.label ? 'Cabinet ' + n.label + ' · ' : '')}${escH(n.what)}</b><span class="wxk-m">${escH(roomName(n.room))}</span><button class="btn sm" data-c="x" aria-label="Close">${icon('close')}</button></div>
      <textarea data-c-t rows="3" placeholder="Your note (what you’d like changed, a question…)">${escH(n.text)}</textarea>
      ${n.surf ? `<div class="wxk-m">Different ${n.surf === 'fronts' ? 'color for the cabinet' : n.surf === 'tops' ? 'countertop' : n.surf === 'floor' ? 'floor' : 'paint'}${n.pick ? `: <b>${escH(n.pickName)}</b> <button class="btn sm" data-c="nopick">No change</button>` : ' (optional)'}</div>
      <input data-c-q placeholder="Search ${listKey === 'tops' ? 'tops' : listKey === 'floor' ? 'floors' : 'paints (SW, BM, F&B) and woods'}…" aria-label="Search colors"><div class="wxk-sws">${quick.map(sw).join('')}</div>` : ''}
      ${n.surf === 'fronts' && n.cab ? `<div class="wxk-row wxk-m">Color on: <label><input type="radio" name="wxks" value="cab"${n.scope === 'cab' ? ' checked' : ''}> this cabinet</label>${n.kind2 && kindWord[n.kind2] ? `<label><input type="radio" name="wxks" value="kind"${n.scope === 'kind' ? ' checked' : ''}> all ${kindWord[n.kind2]}</label>` : ''}<label><input type="radio" name="wxks" value="room"${n.scope === 'room' ? ' checked' : ''}> every cabinet in the room</label></div>` : ''}
      <div class="wxk-row"><button class="btn primary" data-c="save">${n0 ? 'Save' : 'Add note'}</button><button class="btn" data-c="x">Cancel</button></div>`;
    card.innerHTML = body(); document.body.appendChild(card);
    ['pointerdown', 'wheel', 'keydown'].forEach(t => card.addEventListener(t, e => e.stopPropagation()));
    const swBox = () => card.querySelector('.wxk-sws');
    const prevOn = () => { preview(n); };
    card.addEventListener('input', e => {
      if (e.target.matches('[data-c-t]')) n.text = e.target.value;
      if (e.target.matches('[data-c-q]')) { const q = e.target.value.trim().toLowerCase(), b = swBox(); if (b) b.innerHTML = (q ? list.filter(x => x[1].toLowerCase().includes(q)).slice(0, 60) : quick).map(sw).join(''); }
    });
    card.addEventListener('change', e => { if (e.target.name === 'wxks') { n.scope = e.target.value; prevOn(); } });
    card.addEventListener('click', e => {
      const p = e.target.closest('[data-p]');
      if (p) { const x = list.find(y => y[0] === p.dataset.p); if (x) { n.pick = x[0]; n.pickName = x[1]; n.pickHex = x[2]; } const t = n.text, q = (card.querySelector('[data-c-q]') || {}).value || ''; card.innerHTML = body(); const ta = card.querySelector('[data-c-t]'); if (ta) ta.value = t; const qi = card.querySelector('[data-c-q]'); if (qi && q) { qi.value = q; qi.dispatchEvent(new Event('input', { bubbles: true })); } prevOn(); return; }
      const b = e.target.closest('[data-c]'); if (!b) return;
      if (b.dataset.c === 'nopick') { n.pick = n.pickName = n.pickHex = ''; const t = n.text; card.innerHTML = body(); const ta = card.querySelector('[data-c-t]'); if (ta) ta.value = t; prevOn(); return; }
      if (b.dataset.c === 'x') { card.remove(); preview(null); return; }
      if (b.dataset.c === 'save') {
        if (!n.text.trim() && !n.pick) { flashT('Write a note or pick a color'); return; }
        card.remove();
        if (!n0) { n.shot = shot(); n.cam = camNow(); n.camRoom = frameRoom(); }
        const i = st.notes.findIndex(x => x.id === n.id); if (i >= 0) st.notes[i] = n; else st.notes.push(n);
        keep(); preview(null); if (st.panel) draw(); flashT('Note saved. Send back when you’re done.');
      }
    });
    const ta = card.querySelector('[data-c-t]'); if (ta) ta.focus();
  }

  /* Color picks seen on the doors and drawer fronts (the moving fronts carry their cabinet's id) */
  const orig = new Map();
  function preview(extra) {
    orig.forEach((m, o) => { o.material = m; }); orig.clear();
    const list = [...(st.prev ? st.notes.filter(n => n.pick && n.surf === 'fronts') : []), ...(extra && extra.pick && extra.surf === 'fronts' ? [extra] : [])];
    if (list.length) {
      const want = new Map();
      list.forEach(n => Object.keys(cabs).forEach(id => { const c = cabs[id], m = cabs[n.cab] || {}; if ((n.scope === 'room' && c.room === n.room) || (n.scope === 'kind' && c.room === n.room && c.kind === n.kind2) || id === n.cab) want.set(id, n.pickHex); }));
      const mats = new Map();
      v.root.traverse(o => {
        if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
        let id = null, front = false; for (let p = o; p; p = p.parent) { if (p.userData.open) front = true; if (!id && p.userData.cabId) id = p.userData.cabId; }
        if (!front || !want.has(id) || o.userData.hw || o.userData.layer === 'hardware' || o.userData.layer === 'glass') return;
        const m0 = o.material; if (!m0.isMeshStandardMaterial && !m0.isMeshLambertMaterial) return;
        const key = m0.uuid + want.get(id); let m = mats.get(key);
        if (!m) { m = m0.clone(); m.map = null; m.color = new THREE.Color(want.get(id)); m.needsUpdate = true; mats.set(key, m); }
        orig.set(o, m0); o.material = m;
      });
    }
    v.renderer.shadowMap.needsUpdate = true; v.requestRender();
  }

  /* Pins over the notes in the room on show */
  const pinBox = document.createElement('div'); pinBox.className = 'wxk-pins'; document.body.appendChild(pinBox);
  const P = new THREE.Vector3();
  (function pins() {
    requestAnimationFrame(pins);
    const here = st.notes.filter(n => n.pt && n.camRoom && S.rooms.find(r => r.id === n.camRoom && r.scene === (curRoom() || {}).scene));
    const sig = here.map(n => n.id).join();
    if (pinBox.dataset.sig !== sig) { pinBox.dataset.sig = sig; pinBox.innerHTML = here.map((n, i) => `<button class="wxk-pin" data-id="${escH(n.id)}" title="${escH(n.text || n.pickName || '')}">${st.notes.indexOf(n) + 1}</button>`).join(''); }
    const r = host.getBoundingClientRect();
    here.forEach(n => {
      const el = pinBox.querySelector(`[data-id="${n.id}"]`); if (!el) return;
      P.set(n.pt[0], n.pt[1], n.pt[2]).project(v.cam);
      const ok = P.z < 1 && Math.abs(P.x) < 1.05 && Math.abs(P.y) < 1.05;
      el.style.display = ok ? '' : 'none'; if (ok) el.style.transform = `translate(${r.left + (P.x + 1) / 2 * r.width - 11}px,${r.top + (1 - P.y) / 2 * r.height - 11}px)`;
    });
  })();
  pinBox.addEventListener('click', e => { const b = e.target.closest('.wxk-pin'); if (!b) return; const n = st.notes.find(x => x.id === b.dataset.id); if (n && n.kind === 'mark') noteCard(null, n); });

  /* Looks */
  function swapLook(i) {
    if (i === st.look || !looks.length) return;
    st.look = i;
    const walking = typeof WALK === 'object' && WALK.on, w = walking ? { x: WALK.x, z: WALK.z, yaw: WALK.yaw, pitch: WALK.pitch } : null, cam = walking ? null : v.getView();
    if (walking) walkStop();
    orig.forEach((m, o) => { o.material = m; }); orig.clear();
    S.rooms.forEach(r => { if (Array.isArray(r.looks)) r.scene = r.looks[i] != null ? r.looks[i] : r.looks[0]; });
    WXP.shown = null; wxShow(S.roomId);
    if (cam) v.setView(cam);
    if (w) { walkStart(); Object.assign(WALK, w); if (typeof walkCam === 'function') walkCam(v); }
    preview(null);
    flashT(i ? looks[i - 1].name : 'As drawn');
  }
  // A picture of the view from here in look i (the room's pieces for that look swapped in for one frame).
  function lookShot(i) {
    const r = curRoom(), k = Array.isArray(r.looks) ? (r.looks[i] != null ? r.looks[i] : r.looks[0]) : r.scene;
    const now = v.root.children.slice();
    try {
      if (k !== r.scene) { now.forEach(o => v.root.remove(o)); (WXP.scenes[k] || []).forEach(o => { if (o.userData.winOnly) o.visible = !!WXP.winOnly; v.root.add(o); }); }
      return shot();
    } finally {
      if (k !== r.scene) { v.root.children.slice().forEach(o => v.root.remove(o)); now.forEach(o => v.root.add(o)); }
      v.renderer.shadowMap.needsUpdate = true; v.requestRender();
    }
  }

  /* Inspiration */
  function inspo(img) {
    const out = st.panel && st.panel.querySelector('.wxk-ires'); if (!out) return;
    const colors = dkPalette(img); if (!colors.length) { out.innerHTML = '<div class="wxk-m">No colors found in that picture.</div>'; return; }
    const roles = dkRoles(colors), pick = {}, R = [['fronts', 'Cabinets'], ['tops', 'Countertops'], ['walls', 'Walls'], ['floor', 'Floor']];
    const k0 = Math.min(1, 480 / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height)), cv = document.createElement('canvas');
    cv.width = Math.round((img.naturalWidth || img.width) * k0); cv.height = Math.round((img.naturalHeight || img.height) * k0); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    const photo = cv.toDataURL('image/jpeg', 0.8);
    const paint = () => {
      out.innerHTML = `<img class="wxk-photo" src="${photo}" alt=""><div class="wxk-pal">${colors.map(c => `<i style="background:${c.hex};flex:${Math.max(0.4, c.w * 10)}"></i>`).join('')}</div>
        ${R.map(([k, l]) => { const near = dkNear(colors[roles[k]].hex, pal[k] || [], 4); if (!pick[k] || !near.some(x => x[0] === pick[k][0])) pick[k] = near[0]; return `<div class="wxk-irole"><b>${l}</b><span class="wxk-chips">${colors.map((c, i) => `<button class="wxk-chip${i === roles[k] ? ' on' : ''}" style="background:${c.hex}" data-ir="${k}:${i}"></button>`).join('')}</span><span class="wxk-sws">${near.map(x => `<button class="wxk-sw${pick[k] && pick[k][0] === x[0] ? ' on' : ''}" data-im="${k}" data-v="${escH(x[0])}" title="${escH(x[1])}"><i style="background:${escH(x[2])}"></i><span>${escH(x[1])}</span></button>`).join('')}</span></div>`; }).join('')}
        <div class="wxk-row"><button class="btn primary" data-k="inspo-add">${icon('plus')}Add to my notes</button></div>`;
    };
    paint();
    out.onclick = e => {
      e.stopPropagation();
      const r = e.target.closest('[data-ir]'); if (r) { const [k, i] = r.dataset.ir.split(':'); roles[k] = +i; pick[k] = null; paint(); return; }
      const m = e.target.closest('[data-im]'); if (m) { pick[m.dataset.im] = (pal[m.dataset.im] || []).find(x => x[0] === m.dataset.v) || pick[m.dataset.im]; paint(); return; }
      if (e.target.closest('[data-k=inspo-add]')) { st.notes.push({ id: nid(), kind: 'inspo', room: S.roomId, what: 'Inspiration photo', photo, picks: { ...pick }, text: '' }); keep(); st.tab = 'notes'; draw(); flashT('Added to your notes'); }
    };
  }

  /* The panel's buttons */
  function onInput(e) {
    const t = e.target;
    if (t.matches('[data-k-by]')) { st.by = t.value.trim(); keep(); }
    if (t.matches('[data-k-prev]')) { st.prev = t.checked; preview(null); }
    if (t.name === 'wxkl' && e.type === 'change') { swapLook(+t.value); draw(); }
    if (t.matches('[data-k-photo]') && e.type === 'change' && t.files[0]) { const im = new Image(); im.onload = () => inspo(im); im.src = URL.createObjectURL(t.files[0]); }
  }
  function onClick(e) {
    const tb = e.target.closest('[data-k-tab]'); if (tb) { st.tab = tb.dataset.kTab; if (st.tab !== 'notes') markMode(false); draw(); return; }
    const b = e.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k, n = b.dataset.id && st.notes.find(x => x.id === b.dataset.id);
    if (k === 'close') panel(false);
    else if (k === 'mark') { if (typeof WALK === 'object' && WALK.on && WALK.full && typeof walkFull === 'function') walkFull(false); markMode(!st.mark); }
    else if (k === 'del' && n) { st.notes = st.notes.filter(x => x !== n); keep(); preview(null); draw(); }
    else if (k === 'edit' && n) noteCard(null, n);
    else if (k === 'go' && n) {
      if (n.camRoom && S.rooms.find(r => r.id === n.camRoom)) {
        if (typeof WALK === 'object' && WALK.on) walkStop();
        if (S.roomId !== n.camRoom && typeof wxGoRoom === 'function') wxGoRoom(n.camRoom);
        if (n.cam) v.setView(n.cam);
      }
    } else if (k === 'send') send();
    else if (k === 'sbs') {
      const a = +st.panel.querySelector('[data-k-a]').value, bb = +st.panel.querySelector('[data-k-b]').value, box = st.panel.querySelector('.wxk-sbs'), all = [{ name: 'As drawn' }, ...looks];
      box.innerHTML = [a, bb].map(i => `<figure><img src="${lookShot(i)}" alt=""><figcaption>${escH(all[i].name)}</figcaption></figure>`).join('');
    } else if (k === 'like') {
      if (!st.look) { flashT('Pick a look first'); return; }
      const L = looks[st.look - 1]; st.notes = st.notes.filter(x => x.kind !== 'look');
      st.notes.push({ id: nid(), kind: 'look', lookId: L.id, lookName: L.name, room: S.roomId, what: 'Look', shot: shot(), text: '' }); keep(); flashT('Added to your notes: ' + L.name);
    }
  }
  function send() {
    if (!st.by) { flashT('Type your name first'); const i = st.panel && st.panel.querySelector('[data-k-by]'); if (i) i.focus(); return; }
    const out = { kind: 'cdnotes', v: 1, job: D.name, made: D.made, by: st.by, at: new Date().toISOString(), notes: st.notes.map(n => ({ ...n, by: st.by, roomName: roomName(n.room) })) };
    const blob = new Blob([JSON.stringify(out)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${String(D.name || 'Job').replace(/[^\w -]/g, '').trim() || 'Job'} designer notes.cdnotes`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    flashT('Notes saved. Attach the file to an email to LARKUL Custom.');
  }
  // The guard (guard/cabinets/walkfile.js) and LARKUL can reach the kit from the page.
  window.wxdKitApi = { st, panel, hitAt, noteCard, swapLook, lookShot, inspo, send, preview, draw };
}
const WXK_CSS = `
.wxk{position:fixed;right:max(10px,env(safe-area-inset-right));top:70px;bottom:80px;width:min(380px,calc(100vw - 20px));z-index:30;background:var(--panel);border:1px solid var(--line);border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.18);display:flex;flex-direction:column}
.wxk-head{display:flex;align-items:center;gap:6px;padding:8px;border-bottom:1px solid var(--line)}.wxk-tabs{display:flex;gap:4px;flex:1;flex-wrap:wrap}
.wxk-tabs .btn[aria-pressed=true]{background:var(--ink);color:#fff;border-color:var(--ink)}
.wxk-body{overflow:auto;padding:10px;display:flex;flex-direction:column;gap:8px;min-height:0;flex:1}
.wxk-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.wxk-m{color:var(--t-n);font-size:12px}.wxk-f{display:flex;flex-direction:column;gap:2px;font-size:12px;color:var(--t-n)}
.wxk input:not([type]),.wxk select,.wxk-card textarea,.wxk-card input{font:inherit;border:1px solid var(--line);border-radius:8px;padding:6px 8px;background:#fff;color:var(--ink)}
.wxk-list{display:flex;flex-direction:column;gap:8px}.wxk-note{display:flex;gap:8px;border:1px solid var(--line);border-radius:10px;padding:6px}.wxk-note img{width:96px;height:64px;object-fit:cover;border-radius:6px;flex:none}.wxk-note p{margin:2px 0;font-size:13px}
.wxk-pk{display:flex;align-items:center;gap:4px}.wxk-pk i,.wxk-sw i{width:18px;height:18px;border-radius:4px;border:1px solid rgba(0,0,0,.15);display:inline-block;flex:none}
.wxk-look{display:flex;gap:8px;align-items:flex-start;border:1px solid var(--line);border-radius:10px;padding:8px;cursor:pointer}.wxk-look span{display:flex;flex-direction:column}
.wxk-sbs{display:grid;grid-template-columns:1fr 1fr;gap:6px}.wxk-sbs figure{margin:0}.wxk-sbs img{width:100%;border-radius:6px}.wxk-sbs figcaption{font-size:12px;text-align:center}
.wxk-board{background:#fff;border-radius:8px}.wxk-board .dkb{grid-template-columns:1fr}.wxk-board .dkb-tile,.wxk-board .dkb-sw{width:96px}.wxk-board .dkb-sw{height:72px}
.wxk-card{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:40;width:min(440px,calc(100vw - 20px));max-height:calc(100vh - 40px);overflow:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.3);padding:10px;display:flex;flex-direction:column;gap:8px}
.wxk-card .wxk-head{padding:0 0 6px}.wxk-card .wxk-head b{flex:1}
.wxk-sws{display:flex;flex-wrap:wrap;gap:4px;max-height:180px;overflow:auto}.wxk-sw{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--line);background:#fff;border-radius:8px;padding:3px 6px;font:inherit;font-size:11px;cursor:pointer;color:var(--ink);max-width:170px}.wxk-sw span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.wxk-sw.on{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.wxk-pins{position:fixed;left:0;top:0;z-index:7;pointer-events:none}.wxk-pin{position:absolute;left:0;top:0;width:22px;height:22px;border-radius:50%;background:var(--accent);color:#fff;border:2px solid #fff;font:700 11px/1 system-ui;pointer-events:auto;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,.3)}
body.wxk-marking .wx-host canvas{cursor:crosshair}
.wxk-photo{max-width:100%;max-height:180px;border-radius:8px;align-self:flex-start}.wxk-pal{display:flex;height:22px;border-radius:6px;overflow:hidden}
.wxk-irole{display:flex;flex-direction:column;gap:4px;border-bottom:1px solid var(--line);padding:4px 0}.wxk-chips{display:flex;gap:4px}.wxk-chip{width:20px;height:20px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px var(--line);padding:0;cursor:pointer}.wxk-chip.on{box-shadow:0 0 0 2px var(--accent)}
`;
