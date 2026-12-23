/* ---------- Hardware sorted by category and by who sells it (0.64.681) ----------
   Ayden 2026-12-23: "we probably need to sort everything by category and who sells it", and "i want to save all hardware
   in our personal hardware library".
   - Every hardware item has a category inside its kind (h.hwCat: Bar pulls, Knobs, Bin pulls, Screens and grills, Shelf
     brackets...), who we buy it from (h.seller) and its brand (h.maker). Left empty, each one is read from the name, so
     old items sort without anyone typing them in; typing one in wins.
   - The Hardware page has an All tab with every item, and its list is grouped by category or by seller.
   - All hardware goes to the shop library: opening a job adds its hardware the shop doesn't have yet (shoplib.js
     shopLibOpen), and once, every saved job is read and its hardware added (hwSweepJobs, also a button on the page).
     An item is the same one when its kind and name match, so a pull saved in ten jobs is in the shop once. Items deleted
     from the shop library on purpose stay out. Nothing in any job changes: its cabinets keep their own hardware. */
'use strict';

// Brands read from a hardware name: [pattern, name].
const HW_BRANDS = [
  [/\bblum\b|tandem|movento|clip ?top|tip-?on|inserta|aventos|legrabox|servo-?drive/i, 'Blum'],
  [/w[üu]rth|optima/i, 'Würth'],
  [/\bhr max\b|hardware resources|jeffrey alexander|elements by hardware/i, 'Hardware Resources'],
  [/sheppard/i, 'Sheppard'],
  [/\ba29\b/i, 'A29'],
  [/richelieu/i, 'Richelieu'],
  [/hafele|häfele|axilo/i, 'Häfele'],
  [/top knobs/i, 'Top Knobs'], [/amerock/i, 'Amerock'], [/emtek/i, 'Emtek'], [/rejuvenation/i, 'Rejuvenation'],
  [/schoolhouse/i, 'Schoolhouse'], [/belwith|keeler/i, 'Belwith-Keeler'], [/rev-?a-?shelf/i, 'Rev-A-Shelf'],
[/grass\b/i, 'Grass'], [/salice/i, 'Salice'], [/accuride/i, 'Accuride'],
  [/knape|kv\b/i, 'Knape & Vogt'], [/sugatsune/i, 'Sugatsune'], [/kessebohmer|kesseböhmer/i, 'Kesseböhmer'],
  [/amazon/i, 'Amazon'], [/etsy/i, 'Etsy'], [/home depot/i, 'Home Depot'], [/lowe'?s/i, "Lowe's"],
];
const hwName = h => String((h && h.name) || '');
// The brand: typed in, or read from the name.
function hwMaker(h) {
  if (h && String(h.maker || '').trim()) return String(h.maker).trim();
  const n = hwName(h) + ' ' + String((h && h.notes) || ''), b = HW_BRANDS.find(([re]) => re.test(n));
  return b ? b[1] : '';
}
// Who sells it: typed in, or the brand when none is typed (most of ours come from the maker or its dealer).
const hwSeller = h => (h && String(h.seller || '').trim()) || hwMaker(h);
// Known categories by kind, in the order they list. Anything typed in that isn't here lists after them.
const HW_CATS = {
  slide: ['Undermount slides', 'Side mount slides'],
  hinge: ['Overlay hinges', 'Inset hinges', 'Press-in hinges'],
  pull: ['Bar pulls', 'Knobs', 'Bin pulls', 'Pipe handles', 'Appliance pulls', 'Edge pulls', 'Ring and bail pulls', 'Screens and grills', 'Finger notches', 'Push to open'],
  grill: ['Screens and grills'], shelfpin: ['Shelf pins'], joint: ['Joint templates'], leg: ['Legs'], rod: ['Closet rods'],
  other: ['Screens and grills', 'Shelf brackets', 'Locks and catches', 'Lighting', 'Other'],
};
const HW_GRILL_RE = /screen|grill|grille|speakeasy|\bvent\b|mesh panel/i;
function hwCatOf(h) {
  if (h && String(h.hwCat || '').trim()) return String(h.hwCat).trim();
  const n = hwName(h), k = (h && h.kind) || 'other';
  switch (k) {
    case 'slide': return /side ?mount|ball|303fu|hr max/i.test(n) ? 'Side mount slides' : 'Undermount slides';
    case 'hinge': return /inset/i.test(n) ? 'Inset hinges' : /inserta|press/i.test(n) ? 'Press-in hinges' : 'Overlay hinges';
    case 'pull':
      if (h.notch) return 'Finger notches';
      if (h.push) return 'Push to open';
      if (HW_GRILL_RE.test(n)) return 'Screens and grills';
      if (/\bbin\b|\bcup\b/i.test(n)) return 'Bin pulls';
      if (/pipe/i.test(n)) return 'Pipe handles';
      if (/appliance/i.test(n)) return 'Appliance pulls';
      if (/\bedge\b|finger ?pull|\btab\b/i.test(n)) return 'Edge pulls';
      if (/\bring\b|\bdrop\b|\bbail\b/i.test(n)) return 'Ring and bail pulls';
      return !(+h.ccMM > 0) || /knob/i.test(n) ? 'Knobs' : 'Bar pulls';
    case 'other':
      if (HW_GRILL_RE.test(n)) return 'Screens and grills';
      if (/bracket|ladder|sheppard|corbel|shelf hold/i.test(n)) return 'Shelf brackets';
      if (/lock|latch|catch|magnet/i.test(n)) return 'Locks and catches';
      if (/light|\bled\b/i.test(n)) return 'Lighting';
      return 'Other';
    default: return (HW_CATS[k] || ['Other'])[0];
  }
}
const hwKindName = k => (HW_KINDS.find(x => x[0] === k) || [k, 'Other hardware'])[1];
// Groups for the list: [title, items], in category order (known first) or sellers A to Z, the empty one last.
function hwGroups(items, by, all) {
  const key = h => by === 'size' ? (hwSizeMissing(h).length ? 'Sizes missing' : 'Sizes saved') : by === 'seller' ? (hwSeller(h) || 'Seller not set') : (all ? hwKindName(h.kind || 'other') + ' · ' : '') + hwCatOf(h);
  const m = new Map(); items.forEach(h => { const g = key(h); if (!m.has(g)) m.set(g, []); m.get(g).push(h); });
  const kOrd = k => { const i = HW_KINDS.findIndex(x => x[0] === k); return i < 0 ? 99 : i; };
  const rank = g => {
    if (by === 'size') return [g === 'Sizes saved' ? 1 : 0, 0, g];
    if (by === 'seller') return [g === 'Seller not set' ? 1 : 0, 0, g];
    const h = m.get(g)[0], k = h.kind || 'other', cs = HW_CATS[k] || [], i = cs.indexOf(hwCatOf(h));
    return [all ? kOrd(k) : 0, i < 0 ? 50 : i, g];
  };
  const cmp = (a, b) => { const x = rank(a), y = rank(b); return x[0] - y[0] || x[1] - y[1] || x[2].localeCompare(y[2], undefined, { sensitivity: 'base' }); };
  return [...m.keys()].sort(cmp).map(g => [g, m.get(g).slice().sort((a, b) => hwName(a).localeCompare(hwName(b), undefined, { numeric: true, sensitivity: 'base' }))]);
}
// Every category and seller in the library, for the fields' drop-down suggestions.
function hwDatalists(k) {
  const cats = [...new Set([...(HW_CATS[k] || []), ...S.hardware.filter(h => (h.kind || 'other') === k).map(hwCatOf)])];
  const sell = [...new Set(S.hardware.map(hwSeller).concat(HW_BRANDS.map(b => b[1])).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const o = a => a.map(v => `<option value="${esc(v)}">`).join('');
  return `<datalist id="hw-dl-cat-${esc(k)}">${o(cats)}</datalist><datalist id="hw-dl-seller">${o(sell)}</datalist>`;
}
// The Category / Sold by / Maker fields on every hardware item.
function hwSortFields(R, h) {
  const k = h.kind || 'other';
  return `<div class="autogrid">${fld('Category', R, 'hwCat', h.hwCat || '', 'text', { ph: hwCatOf({ ...h, hwCat: '' }), list: 'hw-dl-cat-' + k })}${fld('Sold by', R, 'seller', h.seller || '', 'text', { ph: hwMaker(h) || 'Who we buy it from', list: 'hw-dl-seller' })}${fld('Maker', R, 'maker', h.maker || '', 'text', { ph: hwMaker({ ...h, maker: '' }) || 'Brand', list: 'hw-dl-seller' })}</div>${hwDatalists(k)}`;
}

/* ----- Sizes (0.64.685, Ayden 2026-12-23: "we need to save all hardware sizes in the hardware library") -----
   Every item keeps its real sizes in the fields the app already reads, one size and not two: pulls lengthMM (overall
   width, knob Ø), hMM, projMM, ccMM (pullshape.js draws from them, build.js drills ccMM); slides lengths + sideThickMM;
   hinges cupDiaMM/cupDepthMM; shelf pins pinDiaMM/pinDepthMM; legs width/depth (in); closet rods dia (in); door grills
   (doorins.js) and brackets and other hardware w, h, d in inches (d = how far it stands out). The page shows every size
   in inches whatever unit it is kept in (hwSizeLine). A size nobody typed is never guessed into the library: the 3D still draws a
   stand-in, and the item is marked "Sizes missing" (list, All tab count, Settings) until the real one is typed. */
const HW_BODY_G = [['w', 'Width'], ['h', 'Height'], ['d', 'Stands out']];
const HW_SIZE_NEED = {
  slide: [['lengths', 'Lengths'], ['sideThickMM', 'Drawer side thickness']],
  hinge: [['cupDiaMM', 'Cup Ø'], ['cupDepthMM', 'Cup depth']],
  shelfpin: [['pinDiaMM', 'Hole Ø'], ['pinDepthMM', 'Hole depth']],
  leg: [['width', 'Leg width'], ['depth', 'Leg depth']],
  rod: [['dia', 'Rod Ø']],
  grill: HW_BODY_G,
  joint: [],
};
const HW_BODY = [['w', 'Width'], ['h', 'Height'], ['d', 'Stands out']];
const HW_INCH = new Set(['w', 'h', 'd', 'dia', 'width', 'depth', 'holeW', 'holeH', 'vdW', 'vdH', 'vdDoorW', 'vdDoorH', 'vdProj']);
const hwHas = v => Array.isArray(v) ? v.length > 0 : +v > 0;
// The sizes an item needs: [field, label].
function hwSizeFields(h) {
  const k = (h && h.kind) || 'other';
  // A side mount slide takes any drawer side: its size is the room it needs beside the box.
  if (k === 'slide' && !(+h.sideThickMM > 0) && +h.widthDeductMM > 0) return [['lengths', 'Lengths'], ['widthDeductMM', 'Box width deduction']];
  if (k === 'pull') {
    if (h.push) return [];
    if (h.notch) return [['lengthMM', 'Notch width'], ['notchMM', 'Notch depth']];
    const sh = typeof pullShapeOf === 'function' ? pullShapeOf(h) : 'bar';
    const f = [['lengthMM', sh === 'knob' || sh === 'ring' ? 'Diameter' : 'Overall width'], ['hMM', 'Height'], ['projMM', 'Stands out']];
    if (['bar', 'cup', 'bail'].includes(sh)) f.push(['ccMM', 'Center to center']);
    return f;
  }
  // Sold in a list of widths (Sheppard brackets): the widths are its width.
  if (k === 'other' && hwHas(h.sizes)) return HW_BODY.filter(([f]) => f !== 'w');
  return HW_SIZE_NEED[k] || HW_BODY;
}
// The size fields kept for an item: what it needs, plus the extra ones its kind has.
const hwSizeKeys = h => [...hwSizeFields(h).map(([f]) => f), ...({ pull: ['holeDiaMM'], grill: ['holeW', 'holeH', 'vdW', 'vdH', 'vdDoorW', 'vdDoorH', 'vdProj'], slide: ['runnerMM'], other: ['sizes'] }[(h && h.kind) || 'other'] || [])];
// Every size it has, in inches: "6 5/8 wide × 1 1/4 high × 1 1/8 out, 5 c-c".
function hwSizeLine(h) {
  const inch = (f, v) => HW_INCH.has(f) ? +v : +v / 25.4, L = v => fmtLen(Math.round(v * 64) / 64) + '"';
  const word = { lengthMM: 'wide', w: 'wide', width: 'wide', hMM: 'high', h: 'high', projMM: 'out', d: (h.kind === 'leg' ? 'deep' : 'out'), depth: 'deep', ccMM: 'c-c', notchMM: 'deep', dia: 'Ø', cupDiaMM: 'cup', pinDiaMM: 'Ø', sideThickMM: 'sides', holeDiaMM: 'hole' };
  if ((h.kind || '') === 'slide') return hwHas(h.lengths) ? h.lengths.join(', ') + '" long' : '';
  const widths = (h.kind || 'other') === 'other' && hwHas(h.sizes) ? [h.sizes.join(', ') + '" wide'] : [];
  return widths.concat(hwSizeKeys(h).filter(f => word[f] && hwHas(h[f]) && !Array.isArray(h[f])).map(f => `${L(inch(f, h[f]))} ${word[f]}`)).join(' × ');
}
// The labels of the sizes it still lacks.
const hwSizeMissing = h => hwSizeFields(h).filter(([f]) => !hwHas(h[f])).map(([, l]) => l);
// Size boxes for kinds whose own settings don't show them (grills, brackets, other hardware, closet rods).
function hwSizeBoxes(R, h) {
  const k = h.kind || 'other', miss = hwSizeMissing(h);
  const num = (f, l) => `<label class="f"><span>${l} <span class="muted">(in)</span></span>${ctl(R, f, hwHas(h[f]) ? h[f] : '', 'len', { label: l, ph: 'not given' })}</label>`;
  // Grills edit theirs in the door grill settings (doorins.js); pulls, slides, hinges, pins and legs in their own boxes.
  const own = k === 'rod' ? [['dia', 'Rod Ø']] : (HW_SIZE_NEED[k] || k === 'pull') ? [] : HW_BODY;
  const boxes = own.length ? `<div class="autogrid">${own.map(([f, l]) => num(f, l)).join('')}</div>` : '';
  const note = miss.length ? `<div class="hw-miss-note">${icon('ruler')}<span><b>Sizes missing:</b> ${esc(miss.join(', '))}. Type them from the maker's spec sheet; until then it's drawn at a stand-in size.</span></div>` : '';
  const line = hwSizeLine(h);
  return boxes + (line ? `<div class="hw-size-line">${icon('ruler')}<span><b>Sizes:</b> ${esc(line)}</span></div>` : '') + note;
}

/* ----- All hardware into the shop library ----- */
const hwSame = (a, b) => (a.kind || 'other') === (b.kind || 'other') && hwName(a).trim().toLowerCase() === hwName(b).trim().toLowerCase();
// Adds the hardware in `list` that the shop library hasn't got (by id, or by kind and name) and didn't delete. Returns how many.
function hwToShop(list) {
  if (typeof shopLib === 'undefined' || !shopLib || !shopLib.lib) return 0;
  const L = shopLib.lib; L.hardware = Array.isArray(L.hardware) ? L.hardware : [];
  const gone = new Set(shopLib.gone || []); let n = 0;
  (list || []).forEach(h => {
    if (!h || h.id == null || !h.kind) return;
    if (gone.has(shopKey('hardware', h.id))) return;
    const have = L.hardware.find(x => x.id === h.id || hwSame(x, h));
    // Already there: the sizes it lacks come from this copy, so every size typed in any job is kept (0.64.685).
    if (have) { hwSizeKeys(h).forEach(f => { if (!hwHas(have[f]) && hwHas(h[f])) { have[f] = JSON.parse(JSON.stringify(h[f])); n++; } }); return; }
    L.hardware.push(JSON.parse(JSON.stringify(h))); n++;
  });
  return n;
}
// The open job gets the shop's hardware it's missing, the way opening a job does, without counting as an edit.
function hwShopToOpenJob() {
  if (!S || !Array.isArray(S.hardware) || typeof shopLib === 'undefined' || !shopLib) return 0;
  if (typeof shopLibSync === 'function') shopLibSync();
  let n = 0;
  (shopLib.lib.hardware || []).forEach(h => { if (!S.hardware.some(x => x.id === h.id || hwSame(x, h))) { S.hardware.push(JSON.parse(JSON.stringify(h))); n++; } });
  if (n && typeof shopLibRebase === 'function') shopLibRebase();
  return n;
}
// Reads every saved job and puts its hardware in the shop library.
let hwSweepBusy = false;
async function hwSweepJobs(say) {
  if (hwSweepBusy || typeof jobStore !== 'function' || typeof shopLib === 'undefined' || !shopLib) return null;
  hwSweepBusy = true;
  let added = 0, read = 0, bad = 0;
  try {
    if (typeof shopLibSync === 'function') shopLibSync();
    added += hwToShop(S && S.hardware);
    const r = await jobStore().list();
    for (const f of r.files || []) {
      try { const s = await jobStore().read(f.path); if (s && Array.isArray(s.hardware)) { added += hwToShop(s.hardware); read++; } } catch (_) { bad++; }
    }
    shopLib.hwAll1223 = 1;
    await shopWrite();
    const inJob = hwShopToOpenJob();
    if (inJob && typeof saveJobSoon === 'function') saveJobSoon();
    if (say) flash(`Read ${read} job${read === 1 ? '' : 's'}: ${added ? `${added} hardware item${added === 1 ? '' : 's'} added to the shop library` : 'the shop library already had all their hardware'}.${bad ? ` ${bad} could not be read.` : ''}`);
    if (typeof ui === 'object' && ui.tab === 'hardware' && typeof renderHardware === 'function') renderHardware();
    return { added, read, bad };
  } finally { hwSweepBusy = false; }
}
// Once, after the app has started in the hub: every saved job's hardware goes to the shop library.
(function hwSweepOnce() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  let tries = 0;
  const go = () => {
    tries++;
    const ready = typeof inHub === 'function' && inHub() && typeof S !== 'undefined' && S && typeof shopLib !== 'undefined' && shopLib;
    if (typeof inHub === 'function' && !inHub()) return; // outside the hub (a test page, the guard): nothing to read
    if (!ready) { if (tries < 30) setTimeout(go, 2000); return; }
    if (shopLib.hwAll1223) return;
    hwSweepJobs(false).catch(() => {});
  };
  setTimeout(go, 6000);
})();
