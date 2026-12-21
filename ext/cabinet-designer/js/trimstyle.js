/* ---------- Trim styles (0.64.570) ----------
   Ayden 2026-12-18: "find our styles of rooms for all moldings and trims and they can turn it on and stuff to have it
   match closer to some of white rivers houses. so like as fancy as possible but with options to turn like that fancy
   molding off or caps or whatever".

   ONE pick, Settings › Tops and molding › Trim style (the whole job; a room can have its own): one of White River's
   coordinated room collections (js/wrstyles.js: Mon Reale, Ornamentally Embossed, Traditional, Contemporary, Classical
   Orders), each a list of pieces per layer (crown, frieze, casing, backband, chair rail, base, panel moulding,
   accessories). A style starts on the fanciest piece of every layer with every piece on; each layer can take another
   piece of the style and each piece switches off on its own (S.job.trim / room.trim: { style, p_<layer>: sku,
   <piece>: true|false }; unset follows the style). Off (the start) changes nothing anywhere.

   On the cabinets (priced, built by the molding system like any molding): the built-up crown's cornice on the Cmold
   with its dentil or egg-and-dart band and the style's frieze under it (molding tiers c.moldTiers; a frieze, then the
   band, is left out where the ceiling leaves no room), a carved panel mould turned under the uppers as light rail
   (c.railMold, its own run, build.js), one on the bases as base molding (c.baseMold), and the door appliqué sets
   (decor.js, job.aplOn). Every piece is a real White River piece (SKU, size), priced a foot at 90% of White River's
   list (Ayden 2026-12-16 "out of respect", the website's listPct 90) until a price is typed on the sheet. The carving
   its name says (acanthus, rinceau, palmette, laurel, egg and dart, dentil, rope, pearls, flutes...) is drawn in 3D.
   trimSync, on every edit, puts the style's molding on the cabinets it fits and remembers what they had (c.trimC /
   c.trimB / c.trimR), so switching a piece or the style off gives back exactly what was there. A molding picked on a
   run by hand (c.moldPick) is left alone.

   On the walls (look only, like Room details; roomtrim.js): the built-up ceiling crown and frieze, baseboard, chair
   rail and picture-frame wainscot of the style's panel mould, casings with backband, header caps or rosette blocks,
   keystones, plinth blocks, window stool and apron. */

// White River cabinet mouldings: [sku, name, face height (their W), thickness (their D), list for one 8 ft maple piece,
// profile family, carving]. From the website's supplier list (extensions/website-controller, src wr), 2026-12-16.
const WR_TRIM = [
  ['MLD5868', 'Traditional Crown, 3 1/2 in', 3.5, 0.8125, 93.42, 'crown', ''],
  ['MLD5867', 'Traditional Crown, 4 1/2 in', 4.5, 0.8125, 117.59, 'crown', ''],
  ['MLD5864', 'Large Traditional Cove Crown', 3.5, 0.8125, 93.42, 'cove', ''],
  ['MLD5860', 'Medium Fluted Crown', 3.5, 0.8125, 282.91, 'crown', 'flute'],
  ['MLD5846', 'Medium Egg and Dart Crown', 3, 0.8125, 324.17, 'crown', 'eggdart'],
  ['MLD5848', 'Large Egg and Dart Crown', 4.75, 0.8125, 348.28, 'crown', 'eggdart'],
  ['MLD5842', 'Medium Acanthus Crown', 3.5, 0.8125, 335.92, 'crown', 'leaf'],
  ['MLD5840', 'Large Acanthus Crown', 4.75, 0.8125, 444.57, 'crown', 'leaf'],
  ['MLD5905', 'Large Acanthus Frieze', 4, 0.8125, 447.97, 'frieze', 'acanthus'],
  ['MLD5914', 'Acanthus Scrolls Frieze', 3.5, 0.8125, 384.27, 'frieze', 'acanthus'],
  ['MLD5920', 'Palmette Frieze', 3.5, 0.8125, 368.94, 'frieze', 'palmette'],
  ['MLD5916', 'Vineyard Frieze', 3.5, 0.8125, 360.19, 'frieze', 'vine'],
  ['MLD5926', 'Sunflowers Frieze', 3, 0.8125, 310.86, 'frieze', 'flower'],
  ['MLD5928', 'Laurel with Rosette, large', 3, 0.8125, 326.74, 'frieze', 'laurel'],
  ['MLD6006', 'Dentil, 7/8 in', 0.875, 0.75, 96.45, 'band', 'dentil'],
  ['MLD5982', 'Dentil, large', 2.375, 0.6875, 147, 'band', 'dentil'],
  ['MLD5979', 'Egg & Dart, medium', 1, 0.75, 187.62, 'band', 'eggdart'],
  ['MLD5978', 'Egg & Dart, large', 1.25, 0.8125, 211.84, 'band', 'eggdart'],
  ['MLD5870', 'Rope Half Round, 1 1/4 in', 1.25, 0.625, 147.13, 'band', 'rope'],
  ['MLD5802', 'Medium Rope Half Round Lineal', 1.5, 0.75, 160.51, 'band', 'rope'],
  ['MLD6026', 'Bead Moulding, 3/4 in', 0.75, 0.6875, 75.4, 'band', 'bead'],
  ['MLD5980', 'Lamb\'s Tongue, large', 1.25, 0.6875, 205.76, 'band', 'tongue'],
  ['MLD5966', 'Running Coin, wide', 2.125, 0.625, 218.06, 'band', 'coin'],
  ['MLD5974', 'Traditional Lipping Panel Mould, 1 1/2 in', 1.5, 0.75, 93.42, 'lip', ''],
  ['MLD5975', 'Traditional Lipping Panel Mould, 2 1/4 in', 2.25, 0.75, 105.56, 'lip', ''],
  ['MLD5968', 'Egg & Dart Lipping Panel Mould', 1.5, 0.75, 212.23, 'lip', 'eggdart'],
  ['MLD5669', 'Traditional Panel Mould, 3 in', 3, 1.25, 189.15, 'panel', ''],
];
const WR_LIST_PCT = 0.9, WR_STICK = 8;
// A piece by SKU: the room styles' list (js/wrstyles.js, priced a foot already) first, then the carved maple line above.
const wrPart = sku => (typeof WR_PARTS !== 'undefined' && sku && WR_PARTS[sku]) || null;
const wrRow = sku => { const p = wrPart(sku); return p ? [sku, p[0], p[1], p[2], p[3] * WR_STICK / WR_LIST_PCT, p[4], p[5]] : WR_TRIM.find(r => r[0] === sku); };
const trimMoldId = sku => 'wr-' + String(sku).toLowerCase();
// a panel mould turned under the uppers as light rail / run along the toe as base keeps its own record (outline, flags)
const trimRailId = sku => trimMoldId(sku) + '-lip', trimBaseId = sku => trimMoldId(sku) + '-panel';

/* ---------- Profiles ---------- */
// The outline of each family (x out from its back, y up from its bottom), and where the carving sits on it:
// orn = { k: kind, y0, y1 (share of the height), x (share of the depth: the face the carving stands on), dz (how far it
// stands off that face, share of the depth) }.
function wrProfile(fam, h, d) {
  const P = [], at = (x, y) => P.push({ x: r3(x), y: r3(y) });
  const arc = (cx, cy, rx, ry, a0, a1, n = 6) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; at(cx + rx * Math.cos(a), cy + ry * Math.sin(a)); } };
  if (fam === 'crown') {
    // a bead at the bottom, a flat field (the carving), an ogee rising out to the top lip
    at(0, 0); at(d * 0.42, 0); arc(d * 0.42, h * 0.06, d * 0.16, h * 0.06, -Math.PI / 2, Math.PI / 2, 5); at(d * 0.5, h * 0.12);
    at(d * 0.5, h * 0.56);
    for (let i = 1; i <= 8; i++) { const t = i / 8, s = t * t * (3 - 2 * t); at(d * (0.5 + 0.42 * s), h * (0.56 + 0.3 * t)); }
    at(d, h * 0.88); at(d, h); at(0, h);
  } else if (fam === 'cove') {
    at(0, 0); at(d * 0.4, 0); at(d * 0.4, h * 0.1);
    for (let i = 1; i <= 8; i++) { const a = Math.PI / 2 * i / 8; at(d * 0.4 + d * 0.55 * (1 - Math.cos(a)), h * 0.1 + h * 0.72 * Math.sin(a)); }
    at(d, h * 0.86); at(d, h); at(0, h);
  } else if (fam === 'frieze') {
    at(0, 0); at(d * 0.32, 0); at(d * 0.42, h * 0.03); at(d * 0.42, h * 0.97); at(d * 0.32, h); at(0, h);
  } else if (fam === 'band') {
    at(0, 0); at(d * 0.3, 0); at(d * 0.3, h); at(0, h);
  } else if (fam === 'lip') {
    // lipping panel mould turned under the cabinet as a light rail: a flat back, an ogee face down to a lip
    at(0, 0); at(d * 0.35, 0);
    for (let i = 1; i <= 8; i++) { const t = i / 8, s = t * t * (3 - 2 * t); at(d * (0.35 + 0.6 * s), h * 0.65 * t); }
    at(d, h * 0.72); at(d, h); at(0, h);
  } else { // 'panel': a base cap: a flat band up the face, a cove and a bead at the top
    at(0, 0); at(d * 0.55, 0); at(d * 0.55, h * 0.55);
    for (let i = 1; i <= 6; i++) { const a = Math.PI / 2 * i / 6; at(d * 0.55 + d * 0.3 * Math.sin(a), h * 0.55 + h * 0.2 * (1 - Math.cos(a))); }
    arc(d * 0.85, h * 0.85, d * 0.15, h * 0.1, -Math.PI / 2, Math.PI / 2, 5); at(d * 0.6, h); at(0, h);
  }
  return P;
}
const WR_ORN_AT = { crown: { y0: 0.14, y1: 0.54, x: 0.5, dz: 0.4 }, frieze: { y0: 0.05, y1: 0.95, x: 0.42, dz: 0.58 }, band: { y0: 0, y1: 1, x: 0.3, dz: 0.7 }, lip: { y0: 0.74, y1: 0.98, x: 1, dz: 0.3 }, cove: null, panel: { y0: 0.08, y1: 0.52, x: 0.55, dz: 0.4 } };
// The room styles' families drawn with the outlines above.
const WR_FAM = { crown: 'crown', cove: 'cove', frieze: 'frieze', band: 'band', board: 'frieze', block: 'band', panel: 'panel', base: 'panel', casing: 'frieze', chair: 'panel', backband: 'panel', lip: 'lip' };
// The molding record a White River piece becomes in the job's molding library.
function wrMolding(sku, as) {
  const r = wrRow(sku); if (!r) return null;
  const [, name, h, d, list, fam0, orn0] = r, fam = as || WR_FAM[fam0] || fam0, orn = typeof orn0 === 'string' ? orn0 : '', at = WR_ORN_AT[fam];
  const m = { id: trimMoldId(sku) + (as ? '-' + as : ''), name: `${name} (White River ${sku})`, profile: 'shape', h, d, fill: false, mat: 'm-mdf', pts: wrProfile(fam, h, d),
    wr: sku, ppf: Math.round(list * WR_LIST_PCT / WR_STICK * 100) / 100 };
  if (orn && at) m.orn = { k: orn, ...at };
  if (fam === 'lip') m.bottom = true;
  if (fam === 'panel') m.base = true;
  return m;
}
// Every White River molding a style uses, in the job's molding library (added once; kept after so prices stay put).
function trimEnsureMolds(skus) {
  let ch = false;
  skus.filter(x => x && (typeof x === 'string' || x[0])).forEach(x => {
    const m = typeof x === 'string' ? wrMolding(x) : wrMolding(x[0], x[1]); if (!m) return;
    const have = S.moldings.find(x => x.id === m.id);
    if (!have) { if (S.materials && !S.materials.some(x => x.id === m.mat)) m.mat = (S.moldings[0] || {}).mat || (S.materials[0] || {}).id; S.moldings.push(m); ch = true; }
    else if (!have.orn && m.orn && have.wr) { have.orn = m.orn; ch = true; }
  });
  return ch;
}

/* ---------- Styles ---------- */
// The styles are White River's coordinated room collections (js/wrstyles.js, from the shop PC's list of whiteriver.com,
// 2026-12-18): each a list of pieces per layer, fanciest first. A style starts on its fanciest piece of every layer with
// every layer on (White River: "a fancy room turns every layer on"); each layer can take another piece of the style
// (trim.p_<layer>) and each piece can be switched off.
const TRIM_LAYERS = { crown: 'Crown', frieze: 'Frieze', casing: 'Casing', backband: 'Backband', chair: 'Chair rail', base: 'Base', panel: 'Panel moulding' };
const TRIM_PIECES = [
  ['cCrown', 'Crown on the cabinets', 'cab'], ['cFrieze', 'Carved frieze under it', 'cab'], ['cBand', 'Dentil / egg and dart band', 'cab'],
  ['cRail', 'Light rail under the uppers', 'cab'], ['cBase', 'Base molding on the bases', 'cab'], ['cApl', 'Door appliqués (whole job)', 'cab'],
  ['rCrown', 'Ceiling crown', 'room', 'crown'], ['rFrieze', 'Frieze under the ceiling crown', 'room', 'frieze'], ['rCase', 'Door and window casing', 'room', 'casing'],
  ['rBack', 'Backband round the casing', 'room', 'backband'], ['rCap', 'Header caps over doors and windows', 'room'], ['rRos', 'Rosette corner blocks (in place of the cap)', 'room'],
  ['rKey', 'Keystone over the opening', 'room'], ['rPlinth', 'Plinth blocks at the floor', 'room'], ['rStool', 'Window stool and apron', 'room'],
  ['rChair', 'Chair rail', 'room', 'chair'], ['rWains', 'Picture-frame wainscot', 'room', 'panel'], ['rBase', 'Baseboard', 'room', 'base'],
];
// What each style starts with off, so the styles read apart (Ayden 2026-12-18 "you sent all identical picks"): rosettes take
// the cap's place, so they start off where a style has caps; Contemporary keeps the casings plain.
const TRIM_OFF_DEFAULT = { '': ['rRos'], embossed: ['rCap'], contemporary: ['rRos', 'rCap', 'rKey', 'rPlinth', 'rFrieze', 'rWains', 'cFrieze'] };
const TRIM_STYLES = [{ id: 'off', name: 'Off', note: 'No trim style: every molding and trim is as drawn.', L: {} },
  ...(typeof WR_ROOM_STYLES !== 'undefined' ? WR_ROOM_STYLES : []).map(s => ({ id: s.id, name: s.name + ' (White River)', L: s.L }))];
const trimStyleById = id => TRIM_STYLES.find(s => s.id === id) || TRIM_STYLES[0];
// What a style with these picks puts on the cabinets (White River SKUs, priced) and the walls (sizes, look only).
const TRIM_SPEC = {};
function trimSpec(st, pk) {
  const key = st.id + '|' + Object.keys(TRIM_LAYERS).map(pk).join(','); if (TRIM_SPEC[key]) return TRIM_SPEC[key];
  const P = k => wrPart(k), L = st.L || {}, lcd = k => (typeof WR_LCD !== 'undefined' && WR_LCD[k]) || null, parts = k => (k ? lcd(k) || [k] : []);
  const crown = pk('crown'), cp = parts(crown), fam = k => (P(k) || [])[4];
  const single = (list, lo, hi) => (list || []).filter(k => !lcd(k) && P(k) && P(k)[1] >= lo && P(k)[1] <= hi);
  // cabinets: the built-up crown's top crown (its cornice) on the Cmold, its dentil or egg-and-dart band under it, the
  // style's frieze; a carved panel mould 3/4-2 3/4" turned under the uppers as light rail; one up to 4 1/2" as base
  const crownish = cp.filter(k => fam(k) === 'crown' || fam(k) === 'cove');
  const cab = {
    crown: crownish[crownish.length - 1] || single(L.crown, 2, 6)[0] || 'MLD5868',
    band: cp.find(k => fam(k) === 'band') || null,
    frieze: pk('frieze') || cp.find(k => fam(k) === 'frieze') || null,
    rail: single(L.panel, 0.75, 2.75)[0] || 'MLD5968',
    // a carved piece low enough to go on the Cmold's face under the crown, for uppers too near the ceiling for the frieze
    face: [...(L.frieze || []), ...(L.panel || []), ...(L.chair || []), ...(L.backband || [])].find(k => !lcd(k) && P(k) && P(k)[5] && typeof P(k)[5] === 'string' && P(k)[1] >= 1.5 && P(k)[1] <= 3) || null,
    base: single([...(L.base || []), ...(L.panel || [])], 2, 4.5)[0] || 'MLD5669',
  };
  const sz = k => k && P(k) ? { sku: k, h: P(k)[1], d: P(k)[2], orn: lcd(k) ? (lcd(k).map(q => (P(q) || [])[5]).find(Boolean) || '') : P(k)[5] || '', parts: lcd(k) || null } : null;
  const acc = (L.acc || []).map(k => [k, P(k)]).filter(x => x[1]), accOf = f => (acc.find(x => x[1][4] === f) || [])[0] || null;
  const casing = sz(pk('casing'));
  const room = {
    crown: sz(crown), frieze: sz(pk('frieze')), casing: casing && { ...casing, w: casing.h, kind: casing.orn === 'flute' ? 'flute' : 'ogee' },
    backband: sz(pk('backband')) || (casing && casing.parts ? sz(casing.parts.find(q => fam(q) === 'backband')) : null),
    chair: (k => k && { ...k, z: 34 })(sz(pk('chair'))), base: (k => k && { ...k, cap: !!k.parts || k.h >= 5, shoe: !!(k.parts && k.parts.some(q => /^BS/.test(q))) || k.h >= 5 })(sz(pk('base'))),
    panel: sz(pk('panel')), ros: accOf('rosette'), plinth: accOf('plinth'), key: accOf('keystone'), stool: true,
  };
  return (TRIM_SPEC[key] = { cab, room });
}
// The style of a room (its own, else the job's), its picks, and whether a piece is on there.
function trimOf(r) {
  const rm = r || (typeof curRoom === 'function' ? curRoom() : null), j = (S.job && S.job.trim) || {}, o = (rm && rm.trim) || {};
  const st0 = trimStyleById(o.style || j.style || 'off'), sameSt = !o.style || o.style === j.style;
  // a pick follows the room, then the job when the room has the job's style; one the style no longer lists is dropped
  const pk = k => { const L = st0.L[k] || []; const v = o['p_' + k] || (sameSt ? j['p_' + k] : '') || ''; return L.includes(v) ? v : L[0] || null; };
  const sp = st0.id === 'off' ? { cab: {}, room: null } : trimSpec(st0, pk), st = { ...st0, cab: sp.cab, room: sp.room };
  const has = k => { const p = TRIM_PIECES.find(x => x[0] === k); if (!p || st0.id === 'off') return false; if (p[3]) return !!pk(p[3]);
    const R = sp.room || {}; return ({ cRail: true, cBase: true, cCrown: true, cBand: !!sp.cab.band, cFrieze: !!sp.cab.frieze, cApl: true, rCap: !!R.casing, rRos: !!R.casing, rKey: !!(R.casing && R.key), rPlinth: !!R.casing, rStool: !!R.casing })[k]; };
  const on = k => { if (!has(k)) return false; if (typeof o[k] === 'boolean') return o[k]; if (sameSt && typeof j[k] === 'boolean') return j[k]; return !(TRIM_OFF_DEFAULT[st0.id] || TRIM_OFF_DEFAULT['']).includes(k); };
  // colors (Ayden 2026-12-18 "make an option to recolor them as well as seperatly or together"): trim.color for every wall
  // piece (white when unset) and, with trim.cabToo, the cabinet pieces too (else they show their cabinet's finish);
  // trim.c_<piece> gives one piece its own color. A room's own colors win, then the job's.
  const gv = k => (o[k] !== undefined && o[k] !== '' ? o[k] : sameSt && j[k] !== undefined && j[k] !== '' ? j[k] : o[k] !== undefined ? o[k] : j[k]);
  const color = k => { const own = gv('c_' + k); if (own) return own; if (k && k[0] === 'c' && !gv('cabToo')) return null; return gv('color') || (k && k[0] === 'c' ? null : TRIM_WHITE); };
  return { st, on, has, pk, id: st0.id, color, all: gv('color') || TRIM_WHITE, cabToo: !!gv('cabToo') };
}
const TRIM_WHITE = '#f7f6f2';
// A painted trim look of one color (Realistic: paint; shared, so every piece of that color is one look).
const TRIM_MATS = {};
function trimMat3(hex) { if (!hex || typeof THREE === 'undefined') return null; return TRIM_MATS[hex] || (TRIM_MATS[hex] = typeof paint3 === 'function' ? paint3(hex, 'smooth') : new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: 0.6 })); }
// The color of a cabinet molding run when the Trim style colors it (view3d.js), else null (its cabinet's finish).
function trimRunColor(r) {
  if (!r || !r.cabs || !r.cabs.length || !trimAnyOn()) return null;
  const c = (S.cabinets || []).find(x => x.id === r.cabs[0] || x === r.cabs[0]); if (!c) return null;
  const t = trimOf(); if (t.id === 'off') return null;
  if (r.rail) return c.trimR ? t.color('cRail') : null;
  if (r.base) return c.trimB ? t.color('cBase') : null;
  if (!c.trimC || !r.m) return null;
  const cab = t.st.cab || {}, id = r.m.id;
  const k = id === trimMoldId(cab.band) ? 'cBand' : (id === trimMoldId(cab.frieze) || id === trimMoldId(cab.face)) ? 'cFrieze' : 'cCrown';
  return t.color(k);
}
const trimAnyOn = () => !!S.rooms && S.rooms.some(r => trimOf(r).id !== 'off');
// The door appliqués follow the job's style when the job's own switch is left alone (decor.js decorAplJob).
const trimAplWant = () => { const t = trimOf(jobScopeRoomForTrim()); return !!(S.job && (S.job.trim || {}).style && t.id !== 'off' && t.on('cApl')); };

// The crown build-up of a style as [bottom molding id, tiers]: the job's Cmold, then frieze, band and crown as each is on.
// room = inches between the cabinet top and the ceiling: a build-up that would run into the ceiling leaves out its frieze,
// then its band (the crown always stays, as Auto build molding puts it on).
function trimStack(t, room) {
  const full = trimStack0(t, t.on('cFrieze'), t.on('cBand'));
  if (!(room >= 0) || trimStackH(full) <= room + 0.25) return full;
  const nf = trimStack0(t, false, t.on('cBand')); if (trimStackH(nf) <= room + 0.25) return nf;
  // 0.64.576 (Ayden 2026-12-18, uppers 6" under the ceiling: "cabients dont have it"): no room for the frieze, so a
  // carved piece of the style goes on the Cmold's face and the crown laps only its top inch, the carving showing under it
  if (t.on('cFrieze')) { const fc = trimStackFace(t); if (fc && trimStackH(fc) <= Math.max(room, 6) + 0.25) return fc; }
  return trimStack0(t, false, false);
}
function trimStackFace(t) {
  const c = t.st.cab || {}, cm = typeof jobCmold === 'function' ? jobCmold() : null, f = c.face && wrRow(c.face), cr = c.crown && wrRow(c.crown);
  if (!cm || !f || !cr) return null;
  const ch = +cm.h || 3.5, fu = Math.max(0, (ch - 1 - f[2]) / 2), lap = 1;
  return { first: cm.id, tiers: [{ mold: trimMoldId(c.face), up: r3(fu), trim: 1 }, { mold: trimMoldId(c.crown), up: r3(ch - lap - fu), trim: 1 }] };
}
function trimStackH(k) {
  const m0 = molding(k.first); let z = 0, top = m0 ? +m0.h || 0 : 0;
  k.tiers.forEach(x => { const r = (S.moldings || []).find(q => q.id === x.mold) || wrMolding(String(x.mold).replace(/^wr-/, '').toUpperCase()); const h = r ? +r.h || 0 : 0; z += +x.up || 0; top = Math.max(top, z + h); });
  return top;
}
function trimStack0(t, fz, bd) {
  const c = t.st.cab || {}, L = [];
  if (fz && c.frieze) L.push({ sku: c.frieze, role: 'frieze' });
  if (bd && c.band) L.push({ sku: c.band, role: 'band' });
  if (c.crown) L.push({ sku: c.crown, role: 'crown' });
  const cm = typeof jobCmold === 'function' ? jobCmold() : null;
  const base = cm ? cm : null, out = [];
  let low = base ? { h: +base.h || 3.5 } : null;
  L.forEach((p, i) => {
    const r = wrRow(p.sku); if (!r) return; const h = r[2];
    if (!low) { low = { h, first: trimMoldId(p.sku) }; return; }
    // frieze: on the face of what is under it, from its bottom; a band straddles the top of what is under it; the crown
    // laps an inch (half a band) down over what is under it (Cmold: the shop's crown-on-Cmold height, Product rules)
    const up = p.role === 'frieze' ? 0 : p.role === 'band' ? Math.max(0, low.h - h * 0.6)
      : out.length === 0 && base ? (typeof crownCmoldUp === 'function' ? crownCmoldUp() : 0.5) : Math.max(0, low.h - Math.min(low.h * 0.5, 1));
    out.push({ mold: trimMoldId(p.sku), up: r3(up), trim: 1 }); low = { h };
  });
  return { first: base ? base.id : low && low.first, tiers: out };
}

/* ---------- Cabinets follow the style (on every edit) ---------- */
// What it changed on a cabinet is kept on it (trimC: molding + tiers it had, trimB: base, trimR: rail), so switching
// off puts back exactly that. Undo covers it like any edit.
let TRIM_SIG = null;
function trimSync() {
  if (!S.rooms) return false;
  const sig = JSON.stringify([(S.job || {}).trim || null, S.rooms.map(r => r.trim || null)]);
  const any = trimAnyOn() || S.rooms.some(r => (r.cabinets || []).some(c => c.trimC || c.trimB || c.trimR));
  if (!any) { TRIM_SIG = sig; return false; }
  let ch = false;
  // every room when the setting changed (the whole job swaps at once); the room being edited otherwise
  const rooms = sig !== TRIM_SIG ? S.rooms : [typeof curRoom === 'function' ? curRoom() : S.rooms[0]].filter(Boolean);
  TRIM_SIG = sig;
  rooms.forEach(r => { const f = () => { if (trimSyncRoom(r)) ch = true; }; if (typeof withRoom === 'function') withRoom(r, f); else f(); });
  return ch;
}
function trimSyncRoom(rm) {
  const t = trimOf(rm), c0 = t.st.cab || {}; let ch = false;
  if (t.id !== 'off') { if (trimEnsureMolds([c0.frieze, c0.band, c0.crown, c0.face, [c0.rail, 'lip'], [c0.base, 'panel']])) ch = true; }
  const crownOn = t.id !== 'off' && t.on('cCrown');
  const same = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);
  (S.cabinets || []).forEach(c => {
    if (!c || c.autoOf || !c.wall || !wall(c.wall)) return;
    // Crown: uppers and talls near the ceiling (Auto build's rule) and any cabinet that already had a top molding.
    const hadTop = c.trimC ? molding(c.trimC.molding) : molding(c.molding);
    const near = (c.cat === 'Wall' || c.cat === 'Tall') && typeof moldCeilGap === 'function' && moldCeilGap(c) <= 12 + 1e-6;
    const gap = typeof moldCeilGap === 'function' ? moldCeilGap(c) : Infinity, stk = crownOn ? trimStack(t, isFinite(gap) ? gap : Infinity) : null;
    const wantC = !!(stk && stk.first && !c.moldPick && (near || (hadTop && !hadTop.base && !hadTop.bottom)) && !(typeof stackedOver === 'function' && stackedOver(c)));
    if (wantC) {
      if (!c.trimC) { c.trimC = { molding: c.molding || null, moldTiers: Array.isArray(c.moldTiers) ? clone(c.moldTiers) : null }; ch = true; }
      if (c.molding !== stk.first) { c.molding = stk.first; ch = true; }
      if (!same(c.moldTiers, stk.tiers)) { c.moldTiers = clone(stk.tiers); ch = true; }
    } else if (c.trimC) {
      c.molding = c.trimC.molding || null; if (c.trimC.moldTiers) c.moldTiers = c.trimC.moldTiers; else delete c.moldTiers; delete c.trimC; ch = true;
    }
    // Base molding: bases and talls standing on the floor.
    const wantB = t.id !== 'off' && t.on('cBase') && c0.base && !c.moldPick && (c.cat === 'Base' || c.cat === 'Tall') && (+c.elev || 0) < 1 && !c.made;
    if (wantB) {
      if (!c.trimB) { c.trimB = { baseMold: c.baseMold || null }; ch = true; }
      if (c.baseMold !== trimBaseId(c0.base)) { c.baseMold = trimBaseId(c0.base); ch = true; }
    } else if (c.trimB) { c.baseMold = c.trimB.baseMold || null; delete c.trimB; ch = true; }
    // Light rail: under every upper that hangs on its own (not one standing on another cabinet).
    const under = (S.cabinets || []).some(k => k !== c && !k.autoOf && k.wall === c.wall && k.side === c.side && Math.abs((+k.elev || 0) + (+k.h || 0) - (+c.elev || 0)) < 0.6 && k.off < c.off + c.w - 0.5 && k.off + k.w > c.off + 0.5);
    const wantR = t.id !== 'off' && t.on('cRail') && c0.rail && c.cat === 'Wall' && (+c.elev || 0) >= 30 && (+c.elev || 0) <= 62 && !under && !c.made && !(typeof moldCornerCab === 'function' && moldCornerCab(c));
    if (wantR) { if (c.railMold !== trimRailId(c0.rail)) { c.railMold = trimRailId(c0.rail); c.trimR = 1; ch = true; } }
    else if (c.trimR) { delete c.railMold; delete c.trimR; ch = true; }
  });
  return ch;
}

/* ---------- Carving in 3D ---------- */
// A height field over one repeat of the carving: s along (0..1 of the pitch), u up the band (0 bottom .. 1 top), 0..1.
const tClamp = x => Math.max(0, Math.min(1, x));
const tEll = (dx, dy) => { const q = 1 - dx * dx - dy * dy; return q > 0 ? Math.sqrt(q) : 0; };
// a leaf: an ellipse along angle a, lobed at its edge, with a groove down its middle
function tLeaf(X, Y, cx, cy, L, W, a, lobes) {
  const c = Math.cos(a), s = Math.sin(a), px = (X - cx) * c + (Y - cy) * s, py = -(X - cx) * s + (Y - cy) * c;
  if (Math.abs(px) > L * 1.05 || Math.abs(py) > W * 1.5) return 0;
  const w = W * (1 - Math.pow(Math.abs(px) / L, 2)) * (0.82 + 0.18 * Math.cos((px / L) * Math.PI * (lobes || 4)));
  if (w <= 0) return 0;
  const q = Math.abs(py) / w; if (q >= 1) return 0;
  return Math.sqrt(1 - q * q) * (0.78 + 0.22 * Math.min(1, Math.abs(py) / (w * 0.18)));
}
// a spiral scroll round (cx, cy)
function tScroll(X, Y, cx, cy, R, turns) {
  const dx = X - cx, dy = Y - cy, r = Math.hypot(dx, dy); if (r > R) return 0;
  const th = Math.atan2(dy, dx), f = ((th / (2 * Math.PI)) - r / (R / turns)) % 1, g = f < 0 ? f + 1 : f;
  const ridge = tClamp(1 - Math.abs(g - 0.5) / 0.3);
  return Math.max(ridge * (0.55 + 0.45 * (1 - r / R)), r < R * 0.16 ? 0.95 * tEll(r / (R * 0.16), 0) : 0);
}
const TRIM_ORN = {
  // pitch (share of the band height), rows, columns, height(s, u, A) with A = pitch / height (to keep circles round)
  eggdart: { p: 0.95, nu: 12, ns: 14, h: (s, u, A) => {
    const X = (s - 0.5) * A, Y = u - 0.53, egg = 0.95 * tEll(X / 0.3, Y / 0.33), r = Math.hypot(X / 0.37, Y / 0.42);
    const rim = r > 0.98 && r < 1.28 ? 0.62 * (1 - Math.abs(r - 1.13) / 0.15) : 0, ds = Math.min(s, 1 - s) * A;
    const dart = ds < 0.07 && u > 0.18 && u < 0.86 ? 0.7 * (1 - ds / 0.07) * tClamp((u - 0.18) / 0.25) : 0;
    return Math.max(egg, rim, dart, u < 0.1 || u > 0.92 ? 0.45 : 0); } },
  dentil: { p: 0.9, us: [0, 0.08, 0.081, 0.999, 1], ss: [0, 0.2, 0.201, 0.799, 0.8, 1], h: (s, u) => (s > 0.2 && s < 0.8 && u > 0.08 && u < 1 ? 1 : u <= 0.08 && u > 0 ? 0.35 : 0) },
  rope: { p: 1.1, nu: 12, ns: 12, h: (s, u) => { const v = 2 * u - 1, ar = Math.sqrt(Math.max(0, 1 - v * v)); let ph = (s - Math.asin(Math.max(-1, Math.min(1, v))) / Math.PI * 0.55) % 1; if (ph < 0) ph += 1;
    return ar * (0.62 + 0.38 * Math.pow(Math.abs(Math.sin(Math.PI * ph)), 0.6)); } },
  bead: { p: 1.5, nu: 10, ns: 16, h: (s, u, A) => Math.max(tEll((s - 0.4) / 0.3, (u - 0.5) / 0.46), 0.75 * tEll((s - 0.81) / 0.04, (u - 0.5) / 0.34), 0.75 * tEll((s - 0.93) / 0.04, (u - 0.5) / 0.34)) },
  tongue: { p: 0.8, nu: 12, ns: 12, h: (s, u) => Math.max(u > 0.12 ? tEll((s - 0.5) / 0.34, (u - 0.62) / 0.5) : 0, u > 0.88 ? 0.5 : 0) },
  coin: { p: 1, nu: 12, ns: 12, h: (s, u) => Math.max(Math.min(0.85, 1.2 * tEll((s - 0.5) / 0.42, (u - 0.5) / 0.42)), u < 0.06 || u > 0.94 ? 0.4 : 0) },
  flute: { p: 0.42, us: [0, 0.001, 0.12, 0.2, 0.8, 0.88, 0.999, 1], ns: 8, h: (s, u) => { if (u <= 0 || u >= 1) return 0; const m = Math.min(1, (u - 0.04) / 0.12, (0.96 - u) / 0.12); const v = (s - 0.5) / 0.38; return 1 - 0.85 * (Math.abs(v) < 1 ? Math.sqrt(1 - v * v) : 0) * tClamp(m); } },
  leaf: { p: 1.1, nu: 12, ns: 12, h: (s, u, A) => { const X = s * A, Y = u; return Math.max(tLeaf(X, Y, A * 0.5, 0.45, 0.5, 0.26, Math.PI / 2, 3), 0.7 * tLeaf(X, Y, A * 0.05, 0.4, 0.42, 0.14, Math.PI / 2 - 0.5, 2), 0.7 * tLeaf(X, Y, A * 0.95, 0.4, 0.42, 0.14, Math.PI / 2 + 0.5, 2), u > 0.9 ? 0.4 : 0); } },
  acanthus: { p: 1.8, nu: 22, ns: 32, h: (s, u, A) => {
    const X = s * A, Y = u, vine = 0.5 + 0.26 * Math.sin(2 * Math.PI * s), stem = 0.5 * tClamp(1 - Math.abs(Y - vine) / 0.06);
    const sc1 = tScroll(X, Y, A * 0.25, 0.4, 0.24, 2.2), sc2 = tScroll(X, Y, A * 0.75, 0.6, 0.24, 2.2);
    const lv = Math.max(tLeaf(X, Y, A * 0.08, 0.66, 0.24, 0.1, 0.9, 4), tLeaf(X, Y, A * 0.42, 0.72, 0.24, 0.1, -0.7, 4), tLeaf(X, Y, A * 0.58, 0.28, 0.24, 0.1, -0.7, 4), tLeaf(X, Y, A * 0.92, 0.34, 0.24, 0.1, 0.9, 4));
    return Math.max(stem, 0.85 * sc1, 0.85 * sc2, 0.8 * lv, u < 0.05 || u > 0.95 ? 0.35 : 0); } },
  palmette: { p: 1.3, nu: 22, ns: 26, h: (s, u, A) => {
    const X = s * A, Y = u; let v = 0;
    for (let i = -3; i <= 3; i++) { const a = Math.PI / 2 + i * 0.36; v = Math.max(v, tLeaf(X, Y, A * 0.5 + Math.cos(a) * 0.34, 0.14 + Math.sin(a) * 0.34, 0.34, 0.075, a, 2)); }
    const base = 0.9 * tEll((X - A * 0.5) / 0.14, (Y - 0.12) / 0.1);
    const cs = Math.max(tScroll(X, Y, 0.12, 0.3, 0.13, 1.6), tScroll(X, Y, A - 0.12, 0.3, 0.13, 1.6));
    return Math.max(v * 0.85, base, cs * 0.8, u < 0.05 ? 0.35 : 0); } },
  vine: { p: 2, nu: 22, ns: 36, h: (s, u, A) => {
    const X = s * A, Y = u, vine = 0.55 + 0.2 * Math.sin(2 * Math.PI * s), stem = 0.45 * tClamp(1 - Math.abs(Y - vine) / 0.05);
    let g = 0; [[0, 0], [-1, 0], [1, 0], [-0.5, -0.85], [0.5, -0.85], [0, -1.7], [-1, -1.7]].forEach(([i, j]) => { g = Math.max(g, tEll((X - A * 0.3 - i * 0.075) / 0.07, (Y - 0.56 - j * 0.075) / 0.07)); });
    const lf = Math.max(tLeaf(X, Y, A * 0.72, 0.52, 0.28, 0.2, 0.3, 5), tLeaf(X, Y, A * 0.05, 0.7, 0.2, 0.12, -0.4, 4));
    return Math.max(stem, g * 0.9, lf * 0.8, u < 0.05 || u > 0.95 ? 0.35 : 0); } },
  flower: { p: 1.3, nu: 20, ns: 24, h: (s, u, A) => {
    const X = s * A - A * 0.5, Y = u - 0.5, r = Math.hypot(X, Y), th = Math.atan2(Y, X);
    const pet = r < 0.42 ? (0.75 + 0.25 * Math.cos(th * 12)) * tClamp((0.42 - r) / 0.12) * 0.75 : 0, ctr = tEll(r / 0.16, 0);
    return Math.max(pet, ctr, u < 0.05 || u > 0.95 ? 0.35 : 0, 0.5 * tLeaf(s * A, u, 0, 0.5, 0.18, 0.08, 0, 2)); } },
  laurel: { p: 1.2, nu: 18, ns: 22, h: (s, u, A) => {
    const X = s * A, Y = u; let v = 0;
    for (let i = 0; i < 3; i++) { const x0 = A * (i + 0.5) / 3; v = Math.max(v, tLeaf(X, Y, x0, 0.62, 0.22, 0.08, 0.55, 1), tLeaf(X, Y, x0, 0.38, 0.22, 0.08, -0.55, 1)); }
    return Math.max(v * 0.85, 0.4 * tClamp(1 - Math.abs(Y - 0.5) / 0.04), u < 0.05 || u > 0.95 ? 0.35 : 0); } },
};
// One repeat's grid: [{ s, u }] samples and their heights, made once per kind.
const trimCellCache = {};
function trimCell(k, A) {
  const o = TRIM_ORN[k], key = k + '|' + Math.round(A * 100); if (trimCellCache[key]) return trimCellCache[key];
  const lin = n => Array.from({ length: n + 1 }, (_, i) => i / n);
  const us = o.us || [0, ...lin(o.nu || 12).slice(1, -1).map(v => v), 1], ss = o.ss || lin(o.ns || 12);
  const H = us.map(u => ss.map(s => (u <= 0 || u >= 1) && !o.us ? 0 : tClamp(o.h(s, u, A))));
  return (trimCellCache[key] = { us, ss, H });
}
// The carving on a straight piece len long (along z, 0..len), in the piece's own outline frame (x out, y up). m0/m1 the
// miters at its ends (1 outside, -1 inside, as the molding piece). One mesh, made of whole repeats centred on the piece.
// 0.64.575 (Ayden 2026-12-18 "its hard to see"): carving stands out half as far again as its share of the piece's depth,
// so it reads in white paint across a room.
const TRIM_RELIEF = 1.5;
const trimOrnGeo = {};
function trimOrn3(m, h, len, m0, m1, mat, ins) {
  if (!m || !m.orn || !TRIM_ORN[m.orn.k] || !(len > 0.5) || typeof THREE === 'undefined') return null;
  const o = m.orn, d = m.d || 0.75, bh = h * (o.y1 - o.y0), y0 = h * o.y0, x0 = d * o.x - (ins || 0), dz = d * o.dz * TRIM_RELIEF, spec = TRIM_ORN[o.k];
  if (!(bh > 0.1)) return null;
  const P = bh * spec.p, A = spec.p, t0 = -(m0 || 0) * x0 + Math.max(0, m0 || 0) * dz, t1 = len + (m1 || 0) * x0 - Math.max(0, m1 || 0) * dz;
  const n = Math.floor((t1 - t0) / P + 1e-6); if (n < 1) return null;
  const start = t0 + (t1 - t0 - n * P) / 2, key = [m.id, o.k, r3(h), r3(len), m0 || 0, m1 || 0, r3(ins || 0)].join('|');
  let g = trimOrnGeo[key];
  if (!g) {
    const cell = trimCell(o.k, A), { us, ss, H } = cell, ns = ss.length, nu = us.length, pos = [], idx = [];
    for (let c = 0; c < n; c++) {
      const b = pos.length / 3;
      for (let j = 0; j < ns; j++) for (let i = 0; i < nu; i++) pos.push(x0 + dz * H[i][j], y0 + us[i] * bh, start + (c + ss[j]) * P);
      for (let j = 0; j + 1 < ns; j++) for (let i = 0; i + 1 < nu; i++) { const a = b + j * nu + i, q = a + nu; idx.push(a, a + 1, q, a + 1, q + 1, q); }
    }
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const uv = []; for (let q = 0; q < pos.length; q += 3) uv.push(pos[q + 1] / 24, pos[q + 2] / 24); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const keys = Object.keys(trimOrnGeo); if (keys.length > 400) keys.slice(0, 100).forEach(k => { trimOrnGeo[k].dispose(); delete trimOrnGeo[k]; });
    trimOrnGeo[key] = g;
  }
  const me = new THREE.Mesh(g, mat); me.castShadow = me.receiveShadow = true; me.userData.trimOrn = 1;
  return me;
}

/* ---------- Settings › Trim style ---------- */
function trimTile(scope) {
  const ref = scope ? 'trim:' + scope.id : 'trim', o = scope ? (scope.trim || {}) : ((S.job && S.job.trim) || {}), t = trimOf(scope || jobScopeRoomForTrim());
  const jt = trimStyleById(((S.job || {}).trim || {}).style || 'off');
  const styles = [...(scope ? [{ v: '', l: `Same as job (${jt.name})` }] : []), ...TRIM_STYLES.map(s => ({ v: s.id === 'off' ? (scope ? 'off' : '') : s.id, l: s.name }))];
  const sel = ctl(ref, 'style', scope ? (o.style || '') : (o.style === 'off' ? '' : o.style || ''), 'select', { options: styles, label: 'Trim style' + (scope ? ' for ' + scope.name : '') });
  const c = t.st.cab || {}, R = t.st.room || {};
  const nm = k => { const p = wrPart(k) || (wrRow(k) || []).slice(1); return p && p[0] ? `${p[0]}${/\(/.test(p[0]) ? '' : ` (${k})`}` : k; };
  const ft = k => { const r = wrRow(k); return r ? ` ${money(r[4] * WR_LIST_PCT / WR_STICK)}/ft` : ''; }, inch = v => fmtLen(v, 1);
  const what = { cCrown: c.crown && nm(c.crown) + ft(c.crown) + ', on the Cmold', cFrieze: c.frieze && nm(c.frieze) + ft(c.frieze), cBand: c.band && nm(c.band) + ft(c.band),
    cRail: c.rail && nm(c.rail) + ft(c.rail), cBase: c.base && nm(c.base) + ft(c.base), cApl: 'Settings › Doors and fronts › Appliqués',
    rCap: 'frieze board, bead and crown cap', rRos: R.ros ? nm(R.ros) : 'square blocks with a rosette', rKey: R.key ? nm(R.key) : '', rPlinth: R.plinth ? nm(R.plinth) : 'at the bottom of door casings', rStool: 'under each window' };
  // a layer's own piece: a pick of the style's list, fanciest first
  const pick = (k, layer) => { const L = t.st.L[layer] || []; if (L.length < 2) return `<span class="muted">${esc(nm(L[0]))}</span>`;
    return ctl(ref, 'p_' + layer, t.pk(layer), 'select', { options: L.map(q => { const p = wrPart(q) || []; return { v: q, l: `${nm(q)}, ${inch(p[1])} x ${inch(p[2])}` }; }), label: TRIM_LAYERS[layer] + ' piece' }); };
  // each piece's color: its own, else the all-trim color (cabinet pieces: their cabinet's finish unless "Cabinet trim too")
  const sw = k => { if (k === 'cApl') return '<span></span>'; const cc = t.color(k), own = !!o['c_' + k];
    return `<span class="tt-col${own ? ' own' : ''}" title="${own ? 'Its own color' : cc ? 'The trim color' : 'Its cabinet\'s finish'}">${ctl(ref, 'c_' + k, cc || '#d9d2c3', 'color', { label: 'Color of ' + k })}</span>`; };
  const row = ([k, l, , layer]) => { if (!t.has(k) || (scope && k === 'cApl')) return ''; const own = typeof o[k] === 'boolean';
    return `<div class="checkrow${own ? ' own' : ''}"><label>${ctl(ref, k, t.on(k), 'bool', { label: l })} ${esc(l)}</label>${sw(k)} ${layer ? pick(k, layer) : what[k] ? `<span class="muted">${esc(what[k])}</span>` : ''}</div>`; };
  const anyOwn = Object.keys(o).some(k => /^c_/.test(k) && o[k]);
  const colors = `<div class="tt-trim-col"><label>Trim color ${ctl(ref, 'color', t.all, 'color', { label: 'Trim color' })}</label>
    <label>${ctl(ref, 'cabToo', t.cabToo, 'bool', { label: 'Cabinet trim too' })} Cabinet trim too <span class="muted">(else it shows its cabinet's finish)</span></label>
    ${anyOwn ? `<button class="linkbtn" data-act="trim-col-all" data-id="${scope ? esc(scope.id) : ''}">Same color for every piece</button>` : '<span class="muted">Each piece\'s swatch gives it its own color.</span>'}</div>`;
  const grp = (g, h) => { const rows = TRIM_PIECES.filter(p => p[2] === g).map(row).join(''); return rows ? `<div class="tt-trim-g"><div class="tt-sub">${h}</div>${rows}</div>` : ''; };
  const own = !!(scope && o.style);
  const note = t.id === 'off' ? TRIM_STYLES[0].note : 'White River\'s ' + esc(t.st.name.replace(/ \(White River\)$/, '')) + ' collection: every layer starts on its fanciest piece. Pick another piece of the style for any layer, or turn a piece off.';
  return `<div class="tpltile tt-wide${own ? ' own' : ''}"><div class="tt-h">Trim style <span class="muted">every molding and trim in one pick, each piece on or off</span></div>${sel}
    <div class="note">${note}</div>
    ${t.id === 'off' ? '' : colors + grp('cab', 'On the cabinets (White River, priced)') + grp('room', 'On the walls (look only, not priced)')}
    <div class="tt-f">${own ? '<span class="tt-own">This room</span>' : ''}<span class="tt-in">${scope ? 'This room' : 'Whole job; a room can have its own'}. Turning a piece off gives back what the cabinets had.</span><button class="linkbtn" data-act="tab" data-id="moldings">Moldings</button></div></div>`;
}
const jobScopeRoomForTrim = () => ({ trim: {} });
// "Same color for every piece": drop every piece's own color (job, or a room).
function trimColorsAll(roomId) { const o = roomId ? (roomById(roomId) || {}).trim : (S.job || {}).trim; if (!o) return; mutate(() => { Object.keys(o).forEach(k => { if (/^c_/.test(k)) delete o[k]; }); }); }
