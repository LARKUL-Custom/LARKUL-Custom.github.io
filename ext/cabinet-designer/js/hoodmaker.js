// Hood maker (0.64.131, Ayden 2026-12-01: "i need a great program for drawing hoods, for now add all my hoods from mozaik
// into this cabinet designer and make sure they work ... this will give you the bases to make something inside cabinet
// designer to draw hoods easier").
// A wood range hood is one of Ayden's Mozaik hoods (mozlib.js, built by mozprod.js from his own formulas, so its parts,
// kerf cuts and CNC operations are his). The Hood tab of the cabinet editor draws one the easy way:
//   1. Style: every hood in the library as a picture, grouped (tapered, curved, square, microwave, hood walls). Picking
//      one swaps the hood's build and keeps its size and place.
//   2. Size: width, height, depth and how high it hangs, with Center over the range, 30" over the range (the shop's insert
//      height) and Up to the ceiling.
//   3. Details: the hood's own Mozaik settings in plain words (band heights, taper, curve, trim, straps, chimney, insert
//      cutout...), only the ones that style has. All settings lists every one of them by its Mozaik name.
// A selected range or cooktop has Add a wood hood over it: the last style used (Charlie 2-Piece the first time), 6" wider
// than the range, centered, 30" over it, opened on this tab.
'use strict';

// The library's hoods in groups. A hood not named here (a copy saved to the library) goes under Other.
const HOOD_GROUPS = [
  ['Tapered', ['charlie-2-piece-larkul', 'charlie-2-tone', 'charlie-solid-colors', 'cnc-taper-hood', 'quagmire-1-piece', 'quagmire-2-piece', 'wallaby']],
  ['Curved (kerfed skins)', ['range-hood-compound-curve-step', 'delta', 'delta-2-piece', 'dbl-taper-hood', 'cnc-front-angle-paint-grade', 'cnc-hood-1', 'curved-drop']],
  ['Square and box', ['tango', 'square-hood-new-style', 'square-custom-inset-doot', '21rhdxb4230']],
  ['Microwave hoods', ['microwave-hood', 'microwave-full-angle']],
  ['Counter hoods (sit on the countertop, shelves either side)', ['nelson-hood']],
  ['Older versions', ['range-hood-compound-curve-step-old']],
];
const HOOD_FIRST = 'moz-hood-charlie-2-piece-larkul';
// Mozaik setting names (lower case) in plain words. kind: len (inches), yes (on/off), n (a count).
const HOOD_PRM = {
  hoodapronh: ['Bottom band height', 'len'], hoodtopapronh: ['Top band height', 'len'], hoodsideh: ['Straight side height', 'len'],
  hoodtaperin: ['Front tapers in', 'len', 'How far the front comes back from the bottom band to the top'],
  hoodtaperbulge: ['Curve', 'len', 'How far the curve bows out'], hoodtaperstarttop: ['Taper starts down from the top', 'len'],
  sidetaperin: ['Sides taper in', 'len'], sidetaperbulge: ['Side curve', 'len'],
  toppenmold: ['Trim over the band', 'yes'], botpenmold: ['Trim under the band', 'yes'], toptrim: ['Top trim', 'yes'],
  penmoldth: ['Trim thickness', 'len'], penmoldh: ['Trim height', 'len'], penmoldw: ['Trim width', 'len'],
  hoodstrap: ['Straps', 'yes'], hoodstrapquty: ['How many straps', 'n'],
  hchimp: ['Chimney', 'yes'], hchimh: ['Chimney height', 'len'], vaulth: ['Vault height', 'len'],
  addfaceframe: ['Face frame', 'yes'], skinfe: ['Skinned finished ends', 'yes'], wtop: ['Top on', 'yes'],
  hoodbotrec: ['Bottom sits up inside the band', 'len'], hbotrec: ['Bottom sits up inside the band', 'len'], hoodbotrecess: ['Bottom sits up inside the band', 'len'],
  hoodbotelev: ['Bottom up from the hood bottom', 'len'], bottomh: ['Bottom height', 'len'],
  hoodcutw: ['Insert cutout width', 'len'], hoodcutd: ['Insert cutout front to back', 'len'], hoodcutin: ['Cutout in from the front', 'len'],
  blowerw: ['Insert cutout width', 'len'], blowerd: ['Insert cutout front to back', 'len'], blowercutin: ['Cutout in from the front', 'len'], blowerh: ['Insert height', 'len'],
  lowerdoorh: ['Lower panel height', 'len'], crownh: ['Crown height', 'len'], railw: ['Rail width', 'len'],
  microwaved: ['Microwave depth', 'len'], insidecabh: ['Side cabinet height', 'len'], insidecabd: ['Side cabinet depth', 'len'], hoodlegw: ['Leg width', 'len'],
  hoodpanels: ['Panels across', 'n', 'How many framed panels across the front, 1 to 6'], hoodstilew: ['Stile width', 'len', 'The upright frame pieces'],
  hoodrailw: ['Frame rail width', 'len', 'The frame pieces across the top and bottom'], hoodframegap: ['Frame stops under the top', 'len', 'Plain front left above the framed panels'],
  dropw: ['Lower part width', 'len', 'The part in the middle that comes down lower (the insert goes in its bottom)'], curveh: ['Side curve height', 'len', 'How tall the S curve is where the sides come in'],
  lowsideh: ['Straight side under the curve', 'len'], ribw: ['Rib width', 'len'], spicew: ['Spice rack width (0 = none)', 'len', 'A push-to-open, soft-down spice rack either side of the insert'], spiceh: ['Spice rack height', 'len'],
  inside_hoodrad: ['Arch corner radius', 'len'], insidehoodrad: ['Arch corner radius', 'len'], hoodboth: ['Arch top height', 'len'],
};
// One hood whose two Mozaik versions differ by one detail: a yes/no on the Hood tab switches between them (0.64.132,
// Ayden: "the nelson hood is the nelson bead with the bead groove but they can be the same hood").
const HOOD_VARIANT = { 'moz-hood-nelson-hood': { off: 'moz-hood-nielson-bead', label: 'Bead groove', help: 'The bead groove routed along the front' } };
const HOOD_VAR_OF = Object.fromEntries(Object.entries(HOOD_VARIANT).flatMap(([k, v]) => [[k, [k, true]], [v.off, [k, false]]]));
const HOOD_YES = new Set(Object.entries(HOOD_PRM).filter(([, v]) => v[1] !== 'len').map(([k]) => k));
const hoodKeyOf = id => String(id || '').replace(/^moz-hood-/, '');
const hoodLibs = () => S.library.filter(l => l.moz && l.group === 'hood' && mozDef(l.moz));
// A Mozaik setting's value on this hood: inches for a length, as Mozaik has it (1 = yes) for the rest.
function hoodPrm(c, k) {
  const d = mozDef(c.moz), o = (c.mozPrm || {})[k], yes = HOOD_YES.has(k.toLowerCase());
  const mm = o !== undefined ? +o * 25.4 : +(d.prm || {})[k] || 0;
  return yes ? Math.round(mm * 1000) / 1000 : mm / 25.4;
}
// The form's handle for one hood's settings (resolve 'hoodp:<cabinet id>' in forms.js): a length is kept in inches, an
// on/off or a count is kept so mozRun's inches-to-mm gives Mozaik's own number back (1 = yes).
function hoodPrmRef(id) {
  const c = cab(id); if (!isHood(c)) return null;
  return new Proxy({}, {
    get: (_, k) => typeof k === 'string' ? hoodPrm(c, k) : undefined,
    set: (_, k, v) => {
      const yes = HOOD_YES.has(String(k).toLowerCase()), d = mozDef(c.moz), p = { ...(c.mozPrm || {}) };
      let raw = yes ? (v === true ? 1 : v === false ? 0 : +v || 0) : +v;
      if (!isFinite(raw)) return true;
      // The rebuilt square hood has parts for 1 to 6 panels across (hoodrebuild.js).
      if (String(k).toLowerCase() === 'hoodpanels') raw = Math.max(1, Math.min(6, Math.round(raw)));
      const same = yes ? Math.abs(raw - (+(d.prm || {})[k] || 0)) < 1e-6 : Math.abs(raw * 25.4 - (+(d.prm || {})[k] || 0)) < 0.01;
      if (same) delete p[k]; else p[k] = yes ? raw / 25.4 : raw;
      c.mozPrm = p; if (typeof cabLog === 'function') cabLog(c, `${(HOOD_PRM[String(k).toLowerCase()] || [k])[0]}: ${yes ? raw : fmtLen(raw)}`);
      return true;
    },
  });
}

// Parts that Mozaik's own formulas would fold over themselves at this hood's settings (Delta's ribs with a Bottom band
// under 9"). mozRun trims the folded loop off (they stay inside the skin); the Hood tab says so.
function hoodBadParts(c) {
  const r = typeof mozRun === 'function' && mozRun(c); if (!r) return [];
  return [...new Set(r.parts.filter(q => q.uncrossed).map(q => q.name))];
}

// Pictures of each style, drawn once each (one a moment, so the tab opens at once).
const HOOD_PICS = {}; let hoodPicQ = [];
function hoodPic(l) {
  const k = l.id + '|' + l.w + 'x' + l.h + 'x' + l.d;
  if (HOOD_PICS[k]) return HOOD_PICS[k];
  if (!hoodPicQ.includes(l.id)) hoodPicQ.push(l.id);
  if (hoodPicQ.length === 1) setTimeout(hoodPicNext, 30);
  return '';
}
function hoodPicNext() {
  const id = hoodPicQ[0]; if (!id) return;
  const l = libItem(id);
  if (l && typeof libPeek3D === 'function') {
    const k = l.id + '|' + l.w + 'x' + l.h + 'x' + l.d, put = url => { if (!url) return; HOOD_PICS[k] = url; document.querySelectorAll(`img[data-hoodpic="${CSS.escape(id)}"]`).forEach(im => { im.src = url; im.hidden = false; }); };
    try { put(libPeek3D(l, put)); } catch (_) { /* no 3D here */ }
  }
  hoodPicQ.shift(); if (hoodPicQ.length) setTimeout(hoodPicNext, 30);
}

// The range or cooktop a hood hangs over: on its wall and side, under any part of it (hood.js; cooktops set in the counter
// were missed here before 0.64.300: they are sinks with cooktop set, never kind 'cooktop').
const hoodRange = c => hoodRangeFor(c.wall, c.side, c.off + c.w / 2, c.w, false);
// The highest the hood's top may go: the room's ceiling line (the ceiling less the room's "off the ceiling" gap, Room tab ›
// Ceiling), the same line every cabinet is kept under.
const hoodCeil = c => { if (typeof ceilMax === 'function') { const m = ceilMax(c); if (isFinite(m)) return m; } const w = wall(c.wall); return (w && w.height) || 96; };

// One hood setting as a form field (Hood, Face and Shape tabs).
function hoodPrmRow(c) {
  const d = mozDef(c.moz), id = c.id, H = 'hoodp:' + id;
  return (k, label, help) => { const kind = (HOOD_PRM[k.toLowerCase()] || [])[1] || 'len', v = hoodPrm(c, k), own = (c.mozPrm || {})[k] !== undefined;
    const ctlH = kind === 'yes' ? ctl(H, k, v > 0, 'bool', { label }) : kind === 'n' ? ctl(H, k, v, 'num', { label }) : ctl(H, k, v, 'len', { label });
    return `<label class="f${kind === 'yes' ? ' hood-yes' : ''}${own ? ' own' : ''}" title="${esc((help ? help + '. ' : '') + 'Mozaik: ' + k)}"><span>${esc(label)}${own ? ` <button class="lnk" data-act="hood-prm-reset" data-id="${id}|${esc(k)}" title="Back to the style's ${kind === 'len' ? fmtLen(+(d.prm[k] || 0) / 25.4, 1) : d.prm[k]}">reset</button>` : ''}</span>${ctlH}</label>`; };
}
// The style's own settings in plain words (each label once), only those in 'only' when given.
function hoodPrmRows(c, only) {
  const d = mozDef(c.moz), row = hoodPrmRow(c), shown = new Set();
  return Object.keys(d.prm || {}).filter(k => k.trim() && HOOD_PRM[k.toLowerCase()] && (!only || only.includes(k.toLowerCase())))
    .filter(k => { const l = HOOD_PRM[k.toLowerCase()][0]; if (shown.has(l)) return false; shown.add(l); return true; })
    .map(k => row(k, ...HOOD_PRM[k.toLowerCase()].filter((_, i) => i !== 1))).join('');
}
function hoodTab(c) {
  const d = mozDef(c.moz), id = c.id, R = 'cab:' + id, H = 'hoodp:' + id;
  const libs = hoodLibs(), seen = new Set(), cur = c.libId;
  const vb = (HOOD_VAR_OF[c.moz] || [])[0], isOn = l => l.id === cur || l.moz === c.moz || (!!vb && l.moz === vb);
  const card = l => { seen.add(l.id); const pic = hoodPic(l); return `<button class="hood-card${isOn(l) ? ' on' : ''}" data-act="hood-style" data-id="${id}|${esc(l.id)}" aria-pressed="${isOn(l)}" title="${esc(l.name)} · ${fmtLen(l.w, 1)} × ${fmtLen(l.h, 1)} × ${fmtLen(l.d, 1)}">
      <img data-hoodpic="${esc(l.id)}" alt=""${pic ? ` src="${pic}"` : ' hidden'}><span>${esc(l.name)}</span></button>`; };
  const groups = HOOD_GROUPS.map(([g, keys]) => { const ls = keys.map(k => libs.find(l => hoodKeyOf(l.moz) === k && !seen.has(l.id))).filter(Boolean); return ls.length ? `<div class="hood-g"><div class="hood-gh">${esc(g)}</div><div class="hood-cards">${ls.map(card).join('')}</div></div>` : ''; }).join('');
  const rest = libs.filter(l => !seen.has(l.id));
  const other = rest.length ? `<div class="hood-g"><div class="hood-gh">Other</div><div class="hood-cards">${rest.map(card).join('')}</div></div>` : '';
  const rg = hoodRange(c), top = r3(c.elev + c.h), ceil = hoodCeil(c);
  const fit = [];
  if (rg) fit.push(`Over ${esc(fixtName(rg))}: ${fmtLen(c.elev - COOK_TOP, 1)} above the cooking surface${Math.abs(c.off + c.w / 2 - rg.off - rg.w / 2) > 0.05 ? `, ${fmtLen(Math.abs(c.off + c.w / 2 - rg.off - rg.w / 2), 1)} off center` : ', centered'}.`);
  else fit.push('No range or cooktop under it on this wall.');
  if (top > ceil + 0.01) fit.push(`<b>The top is ${fmtLen(top - ceil, 1)} above the ceiling line (${fmtLen(ceil, 1)}).</b> Make it shorter or use Up to the ceiling.`);
  // The style's own settings in plain words, then all of them by their Mozaik names.
  const keys = Object.keys(d.prm || {}).filter(k => k.trim());
  const row = hoodPrmRow(c), nice = hoodPrmRows(c);
  const all = keys.map(k => row(k, k)).join('');
  const vr = HOOD_VAR_OF[c.moz], vd = vr && HOOD_VARIANT[vr[0]];
  const varRow = vd ? `<label class="f hood-yes" title="${esc(vd.help)}"><span>${esc(vd.label)}</span><input type="checkbox" data-act="hood-variant" data-id="${id}"${vr[1] ? ' checked' : ''}></label>` : '';
  const price = (() => { try { const p = priceCab(c, priceSheet()); return money(p.total); } catch (_) { return ''; } })();
  return `<div class="psec box hood-styles">${secHead('cube', 'Hood style', 'violet')}<div class="note">Your Mozaik hoods. Picking one keeps this hood's size and place.</div>${groups}${other}</div>
    <div class="psec box">${secHead('ruler', 'Size and place', 'teal')}
      <div class="grid4">${fld('Width', R, 'w', c.w, 'len')}${fld('Height', R, 'h', c.h, 'len')}${fld('Depth', R, 'd', c.d, 'len')}${fld('Bottom off the floor', R, 'elev', c.elev, 'len')}</div>
      <div class="row-actions">${rg ? `<button class="btn sm" data-act="hood-center" data-id="${id}">${icon('ends')}Center over the range</button><button class="btn sm" data-act="hood-over" data-id="${id}">${icon('ruler')}${HOOD_OVER}" over the range</button>` : ''}<button class="btn sm" data-act="hood-ceil" data-id="${id}">${icon('ruler')}Up to the ceiling</button></div>
      <div class="note">${fit.join(' ')} Top at ${fmtLen(top, 1)}; the ceiling line is ${fmtLen(ceil, 1)}.</div></div>
    <div class="psec box">${secHead('sliders', 'Details', 'amber')}${nice || varRow ? `<div class="grid3 hood-prm">${varRow}${nice}</div>` : '<div class="note">This style has no settings of its own.</div>'}
      ${all ? `<details class="hood-all"><summary>All settings (${keys.length}, by their Mozaik names)</summary><div class="grid3 hood-prm">${all}</div></details>` : ''}
      ${(o => o.length ? `<div class="note warn"><b>The ${esc(hoodCutKey(c) ? 'insert cutout' : 'cut')} runs ${fmtLen(Math.max(...o.map(x => x.over)) / 25.4, 1)} past the edge of the ${esc(o[0].name)}</b>, so the CNC would cut it in two. Use a narrower insert or a wider hood.${hoodCutKey(c) ? ` <button class="btn sm" data-act="hood-fitcut" data-id="${id}">Fit the cutout (1" from each edge)</button>` : ''}</div>` : '')(mozOffPart(mozRun(c)))}
      ${(b => b.length ? `<div class="note warn">At these settings Mozaik's ${esc(b.slice(0, 3).join(', '))}${b.length > 3 ? '…' : ''} would fold over ${b.length > 1 ? 'themselves' : 'itself'} and poke out of the hood, so ${b.length > 1 ? 'they are' : 'it is'} trimmed to stay inside (also on the cut list). Check the shape on the Parts tab before cutting.</div>` : '')(hoodBadParts(c))}
      <div class="note">Settings come from the Mozaik hood: its parts, kerf cuts and CNC work follow them, like in Mozaik.${price ? ` Price now <b>${price}</b> (Edit prices › Cabinets › Wood hood).` : ''}</div></div>
    ${typeof hoodBandBox === 'function' ? hoodBandBox(c) : ''}${typeof hoodStdCard === 'function' ? hoodStdCard(c) : ''}${typeof verifyCard === 'function' ? verifyCard(c) : ''}${typeof howBuiltCard === 'function' ? howBuiltCard(c) : ''}`;
}

// Swap a hood's style: its build follows the new one, its size and place stay (a hood wall with shelves, or going back from
// one, takes the new style's own size, since a 36" hood wall or an 81" plain hood is neither).
function hoodSetStyle(c, l) {
  const d0 = mozDef(c.moz), d1 = mozDef(l.moz); if (!d1) return;
  const wall0 = d0 && d0.H / 25.4 > 60, wall1 = d1.H / 25.4 > 60;
  // 0.64.472: the hood keeps its build settings and the hood standard fills in the rest (hoodstd.js hoodRestyle).
  const swap = () => { c.moz = l.moz; c.libId = l.id; c.name = l.name; delete c.mozPrm; delete c.mozFinR; if (l.mozPrm) c.mozPrm = clone(l.mozPrm); };
  if (typeof hoodRestyle === 'function') hoodRestyle(c, swap); else swap();
  if (wall0 !== wall1) { c.w = l.w; c.h = l.h; c.d = l.d; c.elev = l.elev; }
  ui.hoodLast = l.id; try { localStorage.setItem(KEY + '.hoodLast', l.id); } catch (_) {}
  if (typeof cabLog === 'function') cabLog(c, 'Hood style: ' + l.name);
}
// The hood's insert cutout width setting (Delta's HoodCutW, the hood walls' BlowerW), if it has one.
const hoodCutKey = c => Object.keys((mozDef(c.moz) || {}).prm || {}).find(k => /^(hoodcutw|blowerw)$/i.test(k)) || null;
// Narrows the insert cutout until it is 1" inside the part it is cut from.
function hoodFitCut(c) {
  const k = hoodCutKey(c); if (!k) return;
  for (let n = 0; n < 4; n++) { const o = mozOffPart(mozRun(c)); if (!o.length) break;
    const w = hoodPrm(c, k) - 2 * (Math.max(...o.map(x => x.over)) / 25.4 + 1); if (!(w > 6)) break; hoodPrmRef(c.id)[k] = Math.floor(w * 8) / 8; }
}
function hoodCenter(c) { const rg = hoodRange(c); if (rg) c.off = r3(rg.off + rg.w / 2 - c.w / 2); }
function hoodOver(c) {
  const ceil = hoodCeil(c); c.elev = HOOD_BOTTOM;
  // Taller than the room lets it be at 30" over: it comes down to fit under the ceiling (never under 24" tall).
  if (c.elev + c.h > ceil) c.h = r3(Math.max(24, ceil - c.elev));
}
function hoodCeil2(c) { const ceil = hoodCeil(c); c.h = r3(Math.max(12, ceil - c.elev)); }

// A new wood hood over a range or cooktop (its props panel button).
function hoodAddOver(f) {
  const w = wall(f.wall); if (!w) return;
  let lastId = ui.hoodLast; try { lastId = lastId || localStorage.getItem(KEY + '.hoodLast'); } catch (_) {}
  const libs = hoodLibs(), l = libs.find(x => x.id === lastId) || libs.find(x => x.id === HOOD_FIRST || x.moz === HOOD_FIRST) || libs[0];
  if (!l) { flash('There are no hoods in the product library'); return; }
  let id = null; const gone = [];
  mutate(() => {
    // The wood hood takes the place of the upper and the stock hood over the range (Undo brings them back).
    const lo = f.off, hi = f.off + f.w, over = o => o.wall === f.wall && (o.side || 0) === (f.side || 0) && o.off < hi - 1 && o.off + o.w > lo + 1;
    S.cabinets = S.cabinets.filter(o => { if (!(over(o) && o.cat === 'Wall' && !isHood(o))) return true; gone.push(`the ${fmtLen(o.w, 1)} upper`); return false; });
    S.fixtures = S.fixtures.filter(o => { if (!(over(o) && o.kind === 'hood')) return true; gone.push(fixtName(o)); return false; });
    const c = newCab(S, l, f.wall, f.side, 0), mid = f.off + f.w / 2;
    if (!(l.h > 60)) {
      // As wide as the range and 3" past it each side, but no wider than the space between the uppers either side.
      let room = Infinity;
      S.cabinets.forEach(o => { if (o.wall !== f.wall || (o.side || 0) !== (f.side || 0) || o.cat !== 'Wall' || isHood(o)) return;
        if (o.off + o.w <= mid) room = Math.min(room, mid - (o.off + o.w)); else if (o.off >= mid) room = Math.min(room, o.off - mid); });
      c.w = r3(Math.max(24, Math.min(f.w + 6, room * 2)));
    }
    c.off = r3(mid - c.w / 2);
    if (!(l.h > 60)) hoodOver(c);
    S.cabinets.push(c); id = c.id;
  });
  if (id) { LBL = labels(); ui.edPv = ''; ui.ed3d = true; openEditor(id, 'hood'); flash(`Wood hood added over ${fixtName(f)}${gone.length ? ` in place of ${gone.join(' and ')} (Undo brings ${gone.length > 1 ? 'them' : 'it'} back)` : ''}${cab(id).w < f.w - 0.01 ? `, ${fmtLen(cab(id).w, 1)} wide to fit between the uppers` : ''}. Pick its style on the Hood tab.`); }
}

function hoodAct(a, id) {
  if (a === 'hood-add') { const f = fixtById(id); if (f) hoodAddOver(f); return true; }
  if (a === 'hood-open') { ui.ed3d = true; ui.edPv = ''; openEditor(id, 'hood'); return true; }
  // 0.64.284 (hoodshape.js): a hood shape to start from; a part clicked on the Face tab's picture.
  if (a === 'hood-preset') { hoodPresetApply(id); return true; }
  if (/^hood-hs-/.test(a) && typeof hsAct === 'function') return hsAct(a, id);
  if (/^hood-band-/.test(a) && typeof hoodBandAct === 'function') return hoodBandAct(a, id);
  if (a === 'hood-pick') { const j = id.indexOf(':'), cid = id.slice(0, j), k = id.slice(j + 1), was = ui.hoodPick; ui.hoodPick = k === 'front' ? { cab: cid, front: true } : { cab: cid, i: +k }; if (was && was.cab === cid && (was.front ? k === 'front' : was.i === +k)) ui.hoodPick = null; renderQuick(); return true; }
  const [cid, arg] = String(id).split('|'), c = cab(cid); if (!c) return true;
  switch (a) {
    case 'hood-style': { const l = libItem(arg); if (l) mutate(() => hoodSetStyle(c, l)); return true; }
    case 'hood-center': mutate(() => hoodCenter(c)); return true;
    case 'hood-over': mutate(() => hoodOver(c)); return true;
    case 'hood-ceil': mutate(() => hoodCeil2(c)); return true;
    case 'hood-variant': { const v = HOOD_VAR_OF[c.moz]; if (!v) return true; const to = v[1] ? HOOD_VARIANT[v[0]].off : v[0], d1 = mozDef(to); if (!d1) return true;
      mutate(() => { const swap = () => { c.moz = to; delete c.mozPrm; }; if (typeof hoodRestyle === 'function') hoodRestyle(c, swap); else swap(); if (typeof cabLog === 'function') cabLog(c, `${HOOD_VARIANT[v[0]].label}: ${v[1] ? 'no' : 'yes'}`); }); return true; }
    case 'hood-fitcut': mutate(() => hoodFitCut(c)); return true;
    case 'hood-std-set': hoodStdFrom(c); return true;
    case 'hood-std-put': hoodStdToHood(c); return true;
    case 'hood-prm-reset': mutate(() => { const p = { ...(c.mozPrm || {}) }; delete p[arg]; c.mozPrm = p; }); return true;
  }
  return false;
}

// Face and Shape tabs for a hood (0.64.261, Ayden 2026-12-07: the Mozaik hoods rebuilt so every tab edits them). The
// hood keeps Mozaik's parts and cuts; these tabs show its front and side and hold the settings that change each.
const HOOD_FACE_KEYS = ['hoodpanels', 'hoodstilew', 'hoodrailw', 'hoodframegap', 'hoodapronh', 'hoodtopapronh', 'toppenmold', 'botpenmold', 'toptrim',
  'penmoldth', 'penmoldh', 'penmoldw', 'hoodstrap', 'hoodstrapquty', 'addfaceframe', 'lowerdoorh', 'railw', 'crownh',
  'hoodcutw', 'hoodcutd', 'hoodcutin', 'blowerw', 'blowerd', 'blowercutin', 'blowerh'];
const HOOD_SHAPE_KEYS = ['hoodtaperin', 'hoodtaperbulge', 'hoodtaperstarttop', 'hoodsideh', 'sidetaperin', 'sidetaperbulge', 'hoodtopd', 'microwaved',
  'hchimp', 'hchimh', 'vaulth', 'inside_hoodrad', 'insidehoodrad', 'hoodboth', 'insidecabh', 'insidecabd', 'hoodlegw',
  'hoodbotrec', 'hbotrec', 'hoodbotrecess', 'hoodbotelev', 'bottomh'];
HOOD_PRM.hoodtopd = HOOD_PRM.hoodtopd || ['Top depth', 'len', 'How deep the top is, front to back'];

function hoodSizeRow(c) {
  const R = 'cab:' + c.id;
  return `<div class="grid4">${fld('Width', R, 'w', c.w, 'len')}${fld('Height', R, 'h', c.h, 'len')}${fld('Depth', R, 'd', c.d, 'len')}${fld('Bottom off the floor', R, 'elev', c.elev, 'len')}</div>`;
}
function hoodFaceTab(c) {
  // 0.64.290 (Ayden 2026-12-08: "still cant edit this as good as mozaik"): laid out like Mozaik's Face tab. The front is
  // split into sections (hoodsecs.js): click one on the drawing, split it, set its type, hinge and size on the right.
  const pk = ui.hoodPick && ui.hoodPick.cab === c.id ? ui.hoodPick : { i: -1 };
  const f = mozFrontSVG(c, 0, 0, { withDefs: true, pick: pk }), mats = (f.mats || []).filter(Boolean), m = Math.max(c.w, c.h) * 0.04, sd = (hoodSkirtOf(c) || {}).drop || 0;
  // 0.64.291 (Ayden 2026-12-08: "top section is always red even when i select the skirt"): a picked part (the skirt, a side...)
  // is the one shown picked; no section is red until a section is clicked again.
  const can = hoodFaceCan(c), F = can ? hsBox(c) : null, lay = can ? hsLayout(c, F) : null, part = pk.i >= 0, sel = can && !part ? hsSel(c, lay) : null;
  const pic = `<svg class="hood-pic hood-fe" data-cab="${c.id}" viewBox="${-m - 1} ${-c.h - m} ${c.w + 2 * m + 2} ${c.h + 2 * m + sd}"><defs>${typeof texDefs === 'function' ? texDefs(mats) : ''}</defs>${f.svg}${can ? hsOverlay(c, lay, sel, F) : ''}</svg>`;
  const skirt = typeof hoodSkirtSection === 'function' ? hoodSkirtSection(c) : '';
  if (!can) return `<div class="psec box">${secHead('face', 'Front', 'violet')}<div class="hood-view">${pic}</div>${typeof hoodPickPanel === 'function' ? hoodPickPanel(c) : ''}${typeof hoodToggles === 'function' ? hoodToggles(c) : ''}</div>${skirt}`;
  const R = 'cab:' + c.id, sk = hoodSkirtOn(c);
  const bottom = `<div class="fs-bottom">
      <label class="fs-b"><span>Face style</span>${ctl(R, 'hoodDoor', c.hoodDoor || '', 'select', { options: [{ v: '', l: 'Mozaik frame (as the hood comes)' }, { v: 'same', l: 'Same as the doors' }, ...doorStyleOpts(c.hoodDoor)], label: 'Face style' })}</label>
      <span class="fs-gap"></span>
      ${typeof hsSkirtLeaf === 'function' && hsSkirtLeaf(c) ? '' : `<button class="btn sm" data-act="hood-hs-skirt" data-id="${c.id}" title="Add a skirt as the front's bottom section; the front above stops on it">Add skirt</button>`}
      <button class="btn sm" data-act="hood-hs-equal" data-id="${c.id}" title="Every section the same size: Lock off on every width and height">Equal sizes</button>
      <button class="btn sm" data-act="hood-hs-clear" data-id="${c.id}" title="Back to one front the whole face. Undo brings it back.">Clear</button></div>`;
  return `<div class="hs-tab">
    <div class="fs-work"><div class="fs-draw hood-view">${pic}</div>${part ? `<aside class="fs-panel hs-panel">${hoodPickPanel(c)}<div class="note show">${isPhone() ? 'Tap' : 'Click'} a section of the front to split or size it.</div></aside>` : hsPanel(c, lay, sel)}</div>
    ${bottom}
    <div class="fs-status">${isPhone() ? 'Tap' : 'Click'} a section to pick it. Split it with the buttons on the right; Lock keeps a width or height when the others change.</div>
    </div>
    ${hoodFaceOn(c) ? hsAdjust(c, sel) : ''}${hoodSkirtOf(c) && !hsSkirtLeaf(c) ? skirt : ''}`;
}
// The hood seen from its left end (as the shape editor's side view: the wall on the left, the front on the right): each
// part on the left half drawn flat, back to front.
function hoodSideSVG(c) {
  const r = mozRun(c); if (!r) return '';
  const polys = [];
  r.parts.forEach((q, i) => {
    if (!(q.qty > 0) || q.outline.length < 3 || q.group === 'metal') return;
    const m0 = r.mats[i], T = m0 ? m0.thick * 25.4 : q.T, f = mozPlace(q, T);
    if (mozKerf(r, q, c.w * 25.4, c.d * 25.4)) return;
    [0, T].forEach(z => { const pts = q.outline.map(p => f(p.x, p.y, z)); const mx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
      if (mx > c.w / 2 + 0.5) return; polys.push({ mx, pts, end: /end|side/i.test(q.name) }); });
  });
  polys.sort((a, b) => b.mx - a.mx);
  const m = Math.max(c.d, c.h) * 0.08, sw = Math.max(c.d, c.h) / 400;
  const body = polys.map(p => `<polygon points="${p.pts.map(t => `${(c.d - t.y).toFixed(3)},${(-t.z).toFixed(3)}`).join(' ')}" fill="${p.end ? '#efe9de' : '#f7f4ee'}" stroke="#6b6458" stroke-width="${sw}" stroke-linejoin="round"/>`).join('');
  const fs = Math.max(c.d, c.h) / 30;
  const dims = `<text x="${c.d / 2}" y="${m * 0.7}" font-size="${fs}" text-anchor="middle" fill="#555">${esc(fmtLen(c.d, 1))} deep</text>
    <text x="${c.d + m * 0.3}" y="${-c.h / 2}" font-size="${fs}" fill="#555" dominant-baseline="middle">${esc(fmtLen(c.h, 1))}</text>
    <text x="0" y="${-c.h - m * 0.3}" font-size="${fs * 0.8}" fill="#888">Wall</text><text x="${c.d}" y="${-c.h - m * 0.3}" font-size="${fs * 0.8}" fill="#888" text-anchor="end">Front</text>`;
  return `<svg class="hood-pic" viewBox="${-m} ${-c.h - m} ${c.d + 2.6 * m} ${c.h + 2 * m}">${body}${dims}</svg>`;
}
function hoodShapeTab(c) {
  const rows = hoodPrmRows(c, HOOD_SHAPE_KEYS);
  // 0.64.284: any hood can be shaped (side profile, front, top) on top of its own Mozaik settings (hoodshape.js).
  return `${typeof hoodShapeViews === 'function' ? hoodShapeViews(c) : ''}<div class="psec box">${secHead('ruler', 'Side as built', 'teal')}<div class="hood-view">${hoodSideSVG(c)}</div>${hoodSizeRow(c)}
      ${rows ? `<div class="grid3 hood-prm">${rows}</div>` : '<div class="note">This style has no side settings of its own in Mozaik. Shape it above.</div>'}
      <div class="note">${rows ? 'These are Mozaik\'s own formulas for this hood: change the taper, curve or bands and every part, kerf cut and CNC path follows. ' : ''}Seen from the left end, the wall on the left.</div></div>`;
}

// The hood's front (door-style front, sections, Mozaik frame moved in) is in hood.js.
