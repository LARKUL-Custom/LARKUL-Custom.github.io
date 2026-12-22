/* ---------- Decorative parts: corbels, mantels, legs, appliques from the shop's suppliers (0.64.381) ---------- */
// Ayden 2026-12-13: "lets start implenting these into the cabinet designer". The corbels and mantels the shop sells on
// larkul.com (Richelieu, Hardware Resources, Mantels Direct) were made into 3D models from the suppliers' photos (shop PC,
// tools/decor-models.py packs them into models/decor/). Each is a fixture { kind: 'decor', lib: 'dc-<id>', decor: <id>,
// model: 'decor:<id>', w, h, d, elev, out, wood, price }:
// - placed like any appliance (library tree › Decorative parts, drag or click), at its real size;
// - its back sits on what is behind it: the face of the cabinet it is put against (a corbel under an island top goes on the
//   island's face), else the wall (a mantel, an applique), until Out from the wall is typed;
// - 0.64.382 (Ayden 2026-12-13: "for the mantels and corbels they need to stay their respected material and cant change too
//   much"): it shows in what it is made of, never the cabinet's finish: the wood of the way it is sold (a White Oak corbel is
//   white oak, a Rubberwood one rubberwood), a mantel in the supplier finish picked (Unfinished, White, Golden Oak...), a cast
//   stone mantel in stone. Its size is only ever one the supplier sells: Size and Wood are picked from the supplier's list,
//   and any stretch (a typed size, a drag) goes back to that size (decorFit). The wood is picked once, when it is placed
//   (the cabinet's wood when the supplier sells it in that wood, else the lowest price), and stays when the cabinet changes;
//   the model's grain runs up and down;
// - priced at the supplier's list price for the wood picked (the shop's website price), or a price typed on it, on
//   Pricing › Quote as Decorative parts; cost kept for the profit numbers. Not on the cut list (bought, not made).
'use strict';
let DECOR_LIB = [];
// How each folder goes in: where its top sits when dropped (inches off the floor) and its icon. A corbel goes under a 1 1/2"
// countertop on a 34 1/2" cabinet; legs, feet and mantels stand on the floor.
const DECOR_CATS = {
  Corbels: { top: 34.5 }, Mantels: { floor: true }, 'Legs and posts': { floor: true }, Feet: { floor: true },
  'Appliques and onlays': { elev: 30 }, Capitals: { top: 34.5 }, 'Vent covers': { elev: 72 }, 'Shelf supports': { top: 54 },
};
const DECOR_GROUP = ['decor', 'Decorative parts'];
const decorItem = id => DECOR_LIB.find(x => x.id === id);
const decorOf = f => f && f.kind === 'decor' ? decorItem(f.decor || String(f.lib || '').replace(/^dc-/, '')) : null;
function decorElev(x) {
  const c = DECOR_CATS[x.cat] || {};
  if (c.floor) return 0;
  if (c.top) return r3(Math.max(0, c.top - x.h));
  return c.elev || 0;
}
// The list as appliance presets, so placing, the library picture and the item panel work as for any appliance.
function decorPreset(x) {
  return { id: 'dc-' + x.id, kind: 'decor', folder: x.cat + (x.src ? ' › ' + x.src : ''), name: x.name + (x.sku ? ' (' + x.sku + ')' : ''), w: x.w, h: x.h, d: x.d, elev: decorElev(x), model: 'decor:' + x.id, decor: x.id };
}
const decorPresetOf = id => { const x = typeof id === 'string' && id.startsWith('dc-') && decorItem(id.slice(3)); return x ? decorPreset(x) : null; };
function loadDecorLib() {
  if (loadDecorLib.p) return loadDecorLib.p;
  return loadDecorLib.p = fetch('models/decor/decor.json').then(r => r.ok ? r.json() : null).then(j => {
    DECOR_LIB = (j && Array.isArray(j.items)) ? j.items : [];
    if (DECOR_LIB.length && typeof renderSources === 'function') try { renderSources(); } catch (_) {}
  }).catch(() => { DECOR_LIB = []; });
}
const decorTreeItems = () => DECOR_LIB.filter(x => !x.perFt).map(x => { const d = decorPreset(x); return { key: 'fixt:' + d.id, g: 'decor', f: d.folder, name: d.name, html: fixtButton(d) }; });

/* ---------- Price ---------- */
// The ways it is sold, each [label ("Mission, White Oak"), list price, item number, cost, size text], from the supplier list.
const decorVars = x => (x && Array.isArray(x.v) ? x.v : []).filter(v => +v[1] > 0);
// "4-1/2" W x 3" D x 10" H" -> { w, d, h } in inches (any of them may be missing).
function decorSizeOf(t) {
  const num = s => s.trim().split(/[\s-]+/).reduce((a, q) => { const m = q.match(/^(\d+)\/(\d+)$/); return a + (m ? +m[1] / +m[2] : +q || 0); }, 0), out = {};
  String(t || '').replace(/″/g, '"').replace(/([\d\s\/.-]+)"?\s*([WDHL])\b/gi, (_, n, k) => { const v = num(n); if (v > 0) out[{ w: 'w', l: 'w', d: 'd', h: 'h' }[k.toLowerCase()]] = v; return ''; });
  return out;
}
// The wood a way of selling it is in: "3" W x 6" D x 8" H, Hard Maple" -> "Hard Maple"; "Cherry" -> "Cherry".
const decorWoodOf = v => { const t = String((v && v[0]) || '').split(', ').pop().trim(); return decorSizeOf(t).h || decorSizeOf(t).w ? '' : t; };
// The size text of a way of selling it ('' when the supplier lists none).
const decorSizeTx = v => String((v && v[4]) || '').trim();
// The way it is sold on the part: its own pick (f.vi), else the size nearest its height in the wood the room's finish names
// (white oak, maple...), else the lowest price. decorFit keeps the first answer on the part (f.vi), so it never changes after.
function decorVar(f, x) {
  const vs = decorVars(x); if (!vs.length) return null;
  if (f.vi != null && vs[+f.vi]) return vs[+f.vi];
  const fm = typeof finishMat === 'function' ? mat(finishMat(decorCab(f) || null)) : null, nm = String((fm && fm.name) || '').toLowerCase();
  const woodOk = v => { const w = decorWoodOf(v).toLowerCase().replace(/^hard\s+/, ''); return !!nm && !!w && nm.includes(w.split(' ').pop()); };
  const hOf = v => decorSizeOf(v[4]).h, near = vs.some(hOf) ? vs.filter(v => { const best = Math.min(...vs.filter(hOf).map(q => Math.abs(hOf(q) - (+f.h || 0)))); return hOf(v) && Math.abs(hOf(v) - (+f.h || 0)) <= best + 0.01; }) : vs;
  // No wood like the finish: the lowest price (paint grade or the plainest wood), so the quote isn't padded by a guess.
  return near.find(woodOk) || near.slice().sort((a, b) => a[1] - b[1])[0];
}
// 0.64.551 (Ayden 2026-12-18: "since appliques are a pain, maybe like 30% plus paint, plus placement fee", "they can be stain
// sometimes", "i liked your fee amounts"): an applique or onlay is priced as the supplier's COST + 30%, + its finish (the
// shop paints or stains it: its front face in sq ft at the price sheet's paint price), + a placement fee by the kind of piece:
// small $15, long (10" wide or more) $25, a left/right pair $40 ($20 each piece), a valance $50. A price sheet may carry its
// own numbers (ps.decorApl). No cost on the supplier list: the list price stands in for cost + markup.
const DECOR_APL = { markup: 30, small: 15, long: 25, pair: 40, valance: 50 };
const decorIsApl = x => !!x && x.cat === 'Appliques and onlays';
function decorAplFee(x, w, A) {
  if (/valance/i.test(x.name || '')) return { kind: 'valance', fee: +A.valance || 0 };
  if (/-(l|r)(rw)?$/i.test(x.id || '') || /^(left|right)\b/i.test(x.name || '')) return { kind: 'pair', fee: (+A.pair || 0) / 2 };
  return (+w || +x.w || 0) >= 10 ? { kind: 'long', fee: +A.long || 0 } : { kind: 'small', fee: +A.small || 0 };
}
// { base (cost + markup, or list), fin (finish), fee, kind, total } for an applique; null for anything else.
// 0.64.557: panel moulding (the thin strips of a picture-frame set) is sold by the foot: cost per foot + 30% for its length
// and 10% waste, + its finish (face width x length), + the set's fee, which the placed set carries on one strip (f.aplFee).
function decorAplPx(f, ps) {
  const x = decorOf(f), mould = !!(x && x.perFt); if (!decorIsApl(x) && !mould) return null;
  const v = decorVar(f, x), sh = ps || (typeof priceSheet === 'function' ? priceSheet() : null) || {}, A = { ...DECOR_APL, ...(sh.decorApl || {}) };
  const len = Math.max(+f.w || 0, +f.h || 0), face = Math.min(+f.w || 0, +f.h || 0), ft = mould ? len / 12 * 1.1 : 1;
  const cost = v && v[3] != null ? +v[3] * ft : null, base = cost != null ? cost * (1 + (+A.markup || 0) / 100) : v ? (+v[1] || 0) * ft : 0;
  const rate = typeof paintOf === 'function' ? +paintOf(sh).rate || 0 : 0, fin = decorUnfin(f, x) ? rate * (+f.w || 0) * (+f.h || 0) / 144 : 0;
  // A piece of a placed set: the set's fee on one of its pieces (aplFee), none on the rest.
  const own = f.aplFee != null && f.aplFee !== '' ? { kind: 'set', fee: +f.aplFee || 0 } : mould ? { kind: 'set', fee: 0 } : decorAplFee(x, f.w, A);
  const { kind, fee } = own;
  return { base, fin, fee, kind, markup: +A.markup || 0, cost, ft: mould ? ft : null, total: Math.round((base + fin + fee) * 100) / 100 };
}
const decorPrice = (f, ps) => { const v = decorVar(f, decorOf(f)); if (has(f, 'price') && f.price !== '') return +f.price || 0; const a = decorAplPx(f, ps); return a ? a.total : v ? +v[1] || 0 : 0; };
// 0.64.383 (Ayden 2026-12-13: "mantel cost is their price since we buy them and they manufacter them"): a supplier that gives
// Mantels Direct lists no cost: a mantel costs the shop its listed price. (Other suppliers' rows without a cost stay unknown.)
const decorCost = f => { const x = decorOf(f), v = decorVar(f, x); return has(f, 'price') && f.price !== '' ? null : v && v[3] != null ? +v[3] : v && x && x.src === 'Mantels Direct' ? +v[1] || 0 : null; };
// The part's size from the way it is sold: the supplier's W, D and H, any of them missing taken from the model's own
// proportions; no size listed = the model's size (its website size when it has one).
function decorSizeFor(x, v) {
  const sz = decorSizeOf(decorSizeTx(v)), w0 = +x.w || 1, h0 = +x.h || 1, d0 = +x.d || 1;
  if (!(sz.h > 0 || sz.w > 0)) return { w: w0, h: h0, d: d0 };
  const k = sz.h > 0 ? sz.h / h0 : sz.w / w0;
  return { w: r3(sz.w > 0 ? sz.w : w0 * k), h: r3(sz.h > 0 ? sz.h : h0 * k), d: r3(sz.d > 0 ? sz.d : d0 * k) };
}
// Picking a way it is sold (Size and Wood on the part) sets the part to it; a corbel's top stays under the countertop.
function decorPick(f, vi) {
  const x = decorOf(f), v = decorVars(x)[+vi]; if (!v) return;
  const top = (+f.elev || 0) + (+f.h || 0); f.vi = +vi; Object.assign(f, decorSizeFor(x, v));
  const c = DECOR_CATS[x.cat] || {}; if (c.top) f.elev = r3(Math.max(0, top - f.h));
}
// Size or Wood picked on its own: the way it is sold in that size and the wood it has (else the nearest wood, else the
// first wood that size comes in).
function decorChoose(f, field, val) {
  const x = decorOf(f), vs = decorVars(x), cur = decorVar(f, x); if (!cur) return;
  const sz = field === 'dsize' ? val : decorSizeTx(cur), wd = field === 'dwood' ? val : decorWoodOf(cur);
  let i = vs.findIndex(v => decorSizeTx(v) === sz && decorWoodOf(v) === wd);
  if (i < 0) i = field === 'dsize' ? vs.findIndex(v => decorSizeTx(v) === sz) : vs.findIndex(v => decorWoodOf(v) === wd);
  if (i >= 0) decorPick(f, i);
}
// The room's decorative parts as bought items: { lines (Decorative parts on the Quote), hw (counts for the hardware list) }.
function decorPrices(ps) {
  const lines = [], hw = {}, by = {};
  (S.fixtures || []).filter(f => f.kind === 'decor').forEach(f => {
    const x = decorOf(f), v = decorVar(f, x), fin = decorFin(f, x), sh = decorShop(f, x).fin, nm = `${x ? x.name : fixtName(f)} ${v && v[2] ? v[2] : x && x.sku ? x.sku : ''}${v && v[0] ? ' (' + v[0] + ')' : ''}${fin ? ' (' + fin + ')' : ''}${sh ? ' (shop ' + sh.name + ')' : ''}`.replace(/\s+/g, ' ').trim(), p = decorPrice(f, ps), c = decorCost(f);
    // Panel moulding: one line per moulding, its strips' feet added up (the strips differ in length, so not "n x price").
    const ft = x && x.perFt ? Math.max(+f.w || 0, +f.h || 0) / 12 : 0, k = ft ? nm + '|ft' : nm + '|' + p;
    hw[nm] = (hw[nm] || 0) + 1;
    const b = by[k] || (by[k] = { nm, p, c, n: 0, ft: 0, amt: 0, cost: 0, perFt: !!ft });
    b.n++; b.ft += ft; b.amt += p; if (c != null) b.cost += ft ? c * ft * 1.1 : c; else b.noCost = true;
  });
  Object.values(by).forEach(({ nm, p, c, n, ft, amt, cost, noCost, perFt }) => {
    if (!(amt > 0)) return;
    const name = perFt ? `${nm} (${n} strips, ${Math.round(ft * 10) / 10} ft)` : `${nm} (${n} × ${money(p)})`;
    lines.push({ name, amount: Math.round(amt * 100) / 100, ...(!noCost ? { cost: Math.round(cost * 100) / 100 } : {}), grp: 'decor' });
  });
  return { lines, hw };
}

/* ---------- Where it goes ---------- */
// The cabinet it is put against: on the same wall line and side, across from it, and up and down where it is.
function decorCab(f) {
  const sd = k => +k.side || 1, top = (+f.elev || 0) + (+f.h || 0);
  const near = (S.cabinets || []).filter(k => !k.autoOf && k.wall === f.wall && sd(k) === sd(f) && k.off < f.off + f.w - 0.25 && f.off < k.off + k.w - 0.25 && (+k.elev || 0) < top - 0.25 && (+f.elev || 0) < (+k.elev || 0) + (+k.h || 0) + 2);
  return near.sort((a, b) => ((+b.outset || 0) + (+b.d || 0)) - ((+a.outset || 0) + (+a.d || 0)))[0] || null;
}
// Keeps a part what the supplier sells: the way it is sold kept on it (f.vi, picked once), its size that way's size (a
// stretch goes back), and its back on the front of the cabinet it is against (doors included), or on the wall. A typed
// Out from the wall stays (f.outSet).
function decorFit(f) {
  if (!f || f.kind !== 'decor') return false;
  const x = decorOf(f); let ch = false;
  if (x && !x.perFt) {
    const vs = decorVars(x), v = decorVar(f, x);
    if (v && f.vi == null) { f.vi = vs.indexOf(v); ch = true; }
    const sz = decorSizeFor(x, v);
    if (['w', 'h', 'd'].some(k => Math.abs((+f[k] || 0) - sz[k]) > 0.01)) { Object.assign(f, sz); ch = true; } // where it sits stays
  }
  if (f.outSet) return ch;
  // a piece placed on a front (aplOf) sits on that front's own cabinet, not the deepest one it overlaps (an island back panel
  // stands in front of the island's base cabinets)
  const own = f.aplOf && typeof cab === 'function' ? cab(String(f.aplOf).split('|')[0]) : null, k = own || decorCab(f), out = own && f.back ? r3(+own.outset || 0) : k ? r3((+k.outset || 0) + (+k.d || 0) + (k.made !== 'panel' && (k.cat === 'Base' || k.cat === 'Tall' || k.cat === 'Wall') ? 0.75 : 0)) : 0;
  if (Math.abs((+f.out || 0) - out) < 0.01) return ch;
  f.out = out; return true;
}
function decorFitAll() { let n = 0; (S.fixtures || []).forEach(f => { if (decorFit(f)) n++; }); return n; }

/* ---------- Appliques on doors, drawer fronts and panels (0.64.552; picture-frame sets 0.64.557) ---------- */
// 0.64.557 (Ayden 2026-12-18: "full systems ... where they have rails", his door photos): the styles below are replaced by
// Picture frame (panel moulding + 4 corners + optional center), Four corners, One center piece; see decorAplPieces.
// Ayden 2026-12-18: "I want to add an option to add it onto doors and panels since we can do those automatically", "look at
// online styles and see common placement rules", "there should be an option to turn it on and swap the overall style of it".
// The common ways cabinet makers' accent guides (MasterBrand, Houzz designer details) place them, as the job's Applique style
// (Settings › Doors and fronts, job.apl): one piece in the middle of the panel; one piece across the top of the panel, just
// under the top rail; a left and right corner piece in the panel's two top corners; a left and right scroll meeting in the top
// middle. Where: doors and panels, doors only, or doors, drawer fronts and panels. Off by default; switching it on or
// changing the style or pieces swaps every front at once. A face section's own Appliqué pick (leaf.apl: None, or one piece
// in the middle) overrides the job on its fronts, even with the job's switch off; a panel product that runs along the wall
// has the same pick (c.apl). Each is a real decor part (aplOf = where it came from), so it draws in 3D, is priced as an
// applique (decorAplPx: cost + 30% + finish + placement fee) and the front under it gets its CNC mark (decorMarks).
// decorAplSync, on every edit, keeps each one where its style puts it on the front's panel field (the whole front on a slab,
// 1/2" in from the frame, 1 1/2" in from a slab's edge), at the biggest supplier size that fits (the wood the cabinet's finish
// names, else the lowest price; a size picked on the part stays while it fits), shop-finished the same as the cabinet. Fronts on
// an angled corner face and end panels standing sideways take none yet.
// 0.64.557 (Ayden 2026-12-18, his photos: "on the doors they have four corner appliques and rails in the centers"; the first
// four guesses "aren't right at all"): the picture frame (panel moulding round the panel with a corner applique on each
// corner, and a center medallion if picked), the four corners alone, or one center piece.
const APL_STYLES = [['frame', 'Picture frame: panel moulding, 4 corners, center piece'], ['corners', 'Four corners'], ['center', 'One center piece']];
const APL_WHERE = [['dp', 'Doors and panels'], ['d', 'Doors only'], ['all', 'Doors, drawer fronts and panels']];
const APL_IN = { slab: 1.5, field: 0.5 };
// A corner piece may take up to this share of the frame each way (0.42: White River's 4" corners fit a 17 3/4" pair door).
const APL_CORNER = 0.42;
const decorAplItems = () => DECOR_LIB.filter(decorIsApl).slice().sort((a, b) => (a.name || '').localeCompare(b.name || '') || (a.sku || '').localeCompare(b.sku || ''));
const decorAplLabel = x => `${x.name}${x.sku ? ' ' + x.sku : ''}`;
// A left-hand piece's right-hand twin (APL-10-L -> APL-10-R, PAPL-10-LRW -> PAPL-10-RRW), or null.
const decorAplTwin = id => { const m = String(id || '').match(/^(.*-)l(rw)?$/i); return m ? decorItem(m[1] + 'r' + (m[2] || '')) || null : null; };
// either hand's twin: APL-12-L <-> APL-12-R
const decorAplTwinAny = id => decorAplTwin(id) || (() => { const m = String(id || '').match(/^(.*-)r(rw)?$/i); return m ? decorItem(m[1] + 'l' + (m[2] || '')) || null : null; })();
const decorAplPairs = () => decorAplItems().filter(x => decorAplTwin(x.id));
// The corner pieces: any applique or onlay named a corner (the left one of a left/right pair, or a symmetric one).
const decorAplCorners = () => decorAplItems().filter(x => /corner/i.test(x.name) && !/-r(rw)?$/i.test(x.id) && !/^right\b/i.test(x.name));
const decorMoulds = () => DECOR_LIB.filter(x => x.perFt && x.cat === 'Panel moulding');
// A panel moulding pick 'id|size' -> { x, vs (its ways in that size), fw (face width), d }.
function decorMouldPick(k) {
  const [id, sz] = String(k || '').split('|'), x = decorItem(id); if (!x) return null;
  const vs = decorVars(x).filter(v => !sz || decorSizeTx(v) === sz); if (!vs.length) return null;
  const t = decorSizeTx(vs[0]).match(/^(.+?)" D x (.+?)" H/), num = q => q.split('-').reduce((a, b) => a + (b.includes('/') ? b.split('/')[0] / b.split('/')[1] : +b), 0);
  return { x, vs, d: t ? num(t[1]) : x.d, fw: t ? num(t[2]) : x.h };
}
// The job's setting, filled in: { on, style, item, corner, mould, inset, where }. item / corner / mould = '' for none.
// 0.64.663 (Ayden 2026-12-22: "what if they dont want a picture frame or dont want something else, we cant just turn that
// one setting off"): the moulding, the corners and the center piece are each picked on their own, None included, in the
// picture picker (decorAplPicker). 'none' saved = none. Left unpicked, each follows the job's old Style pick (aplStyle):
// Picture frame = moulding + corners, Four corners = corners + the shell APL-08, One center piece = the shell alone.
function decorAplJob() {
  const j = S.job || {}, items = decorAplItems();
  const style0 = APL_STYLES.some(s => s[0] === j.aplStyle) ? j.aplStyle : 'frame';
  // Unpicked: the shell APL-08 in the middle (center style; the frame has none unless picked); corners and moulding below
  // on the corners, the tight-twist rope 3/16" x 1/2" round the panel.
  const item = j.aplItem === 'none' ? '' : decorItem(j.aplItem) && decorIsApl(decorItem(j.aplItem)) ? j.aplItem : style0 === 'frame' ? '' : ((decorItem('hr-apl-08') || items[0] || {}).id);
  // 0.64.560 (Ayden 2026-12-18 "White River only"): unpicked, White River's Small Plume Corner CRV5075 (4") with its 1/2"
  // rope MLD5874, the pairing by size his researcher found (White River sells no ready-made frame sets).
  const corner = j.aplPair === 'none' ? '' : decorAplCorners().some(x => x.id === j.aplPair) ? j.aplPair : style0 === 'center' ? '' : ((decorItem('wr-crv5075') || decorItem('hr-apl-12-l') || decorAplCorners()[0] || {}).id);
  const ms = decorMoulds(), mk = String(j.aplMould || ''), mid = mk.split('|')[0];
  const mould = mk === 'none' ? '' : ms.some(x => x.id === mid) ? mk : style0 !== 'frame' ? '' : decorItem('wr-mould-mld5874') ? 'wr-mould-mld5874|1/4" D x 1/2" H' : 'hr-mould-rmht|3/16" D x 1/2" H';
  // what it adds up to, for the words on the tile and a Face tab's "Job" pick
  const style = mould ? 'frame' : corner ? 'corners' : 'center';
  // 0.64.570: left Off, the job's Trim style (trimstyle.js) may switch them on ('off' = off whatever the style).
  return { on: j.aplOn === 'on' || (j.aplOn !== 'off' && typeof trimAplWant === 'function' && trimAplWant()), style, item, pair: corner, corner, mould, inset: +j.aplInset > 0 ? +j.aplInset : 1,
    where: APL_WHERE.some(w => w[0] === j.aplWhere) ? j.aplWhere : 'dp' };
}
// In words: "Rope Half Round moulding, Small Plume Corner corners, no center piece".
function decorAplWords(J) {
  const m = J.mould && decorMouldPick(J.mould), k = J.corner && decorItem(J.corner), c = J.item && decorItem(J.item);
  if (!m && !k && !c) return 'Nothing picked';
  return [m ? `${m.x.name} moulding` : 'no moulding', k ? `${k.name.replace(/^Left /, '')} corners` : 'no corners', c ? `${c.name} in the middle` : 'no center piece'].join(', ');
}
// The panel fields of a front fw x fh in front-local inches: every opening of its door style, 1/2" in (a panel or door
// split by mid stiles or rails has one per opening); a slab, the whole front 1 1/2" in.
// 0.64.663 (Ayden 2026-12-22, Argyle island back: "only 2 out the 6 or so got it"): it took only the biggest opening, so
// a split panel got one set; every opening gets its own now.
function decorAplFields(ds, framed, fw, fh) {
  let fls = [];
  try { if (ds && framed) fls = doorLayout(ds, fw, fh, true).fields.filter(f => f.x1 - f.x0 > 2 && f.z1 - f.z0 > 2).slice().sort((p, q) => q.z1 - p.z1 || p.x0 - q.x0); } catch (_) {}
  if (!fls.length) return [{ x0: APL_IN.slab, x1: fw - APL_IN.slab, z0: APL_IN.slab, z1: fh - APL_IN.slab }];
  const m = APL_IN.field;
  return fls.map(f0 => ({ x0: f0.x0 + m, x1: f0.x1 - m, z0: f0.z0 + m, z1: f0.z1 - m }));
}
// The way it is sold that fits in mw x mh: the biggest such size, in the finish's wood (decorVar); keep = its own pick when it fits.
function decorAplFit(x, mw, mh, cab, keep) {
  const vs = decorVars(x); if (!vs.length) return -1;
  const ok = v => { const z = decorSizeFor(x, v); return z.w <= mw + 0.01 && z.h <= mh + 0.01; };
  if (keep != null && vs[keep] && ok(vs[keep])) return keep;
  const fits = vs.filter(ok); if (!fits.length) return -1;
  const ar = v => { const z = decorSizeFor(x, v); return z.w * z.h; }, big = Math.max(...fits.map(ar)), best = fits.filter(v => ar(v) >= big - 0.01);
  const probe = { kind: 'decor', decor: x.id, h: decorSizeFor(x, best[0]).h, wall: cab.wall, side: cab.side, off: cab.off, w: cab.w, elev: cab.elev };
  return vs.indexOf(decorVar(probe, { ...x, v: best }) || best[0]);
}
// The pieces a field gets: [{ id, mw, mh, at(z) -> { cx, cz } }] (box w x h -> its centre), by style.
// What a panel field gets, placed: [{ id, vi, w, h, d, cx, cz (centre in field coords), flipH, flipV, fee } or a moulding strip
// { mould: true, id, vi, w, h, d, cx, cz, fee }]. fee = its placement fee when it is part of a set (one set fee per front).
// lim = { W, H }: the smallest field of the fronts that go with this one (decorAplRoom: a pair, a row side by side); the
// sizes are picked for that, so a pair of doors a hair different in width never gets corners on one and none on the other.
function decorAplPieces(st, fl, c, keepVi, lim) {
  const W = fl.x1 - fl.x0, H = fl.z1 - fl.z0, cx = (fl.x0 + fl.x1) / 2, cz = (fl.z0 + fl.z1) / 2, out = [];
  const LW = Math.min(W, (lim && lim.W) || W), LH = Math.min(H, (lim && lim.H) || H);
  const fit = (id, mw, mh, n) => { const x = decorItem(id); if (!decorIsApl(x)) return null; const vi = decorAplFit(x, mw, mh, c, keepVi(n)); return vi < 0 ? null : { x, vi, z: decorSizeFor(x, decorVars(x)[vi]) }; };
  if (!st.corner && !st.mould) { const p = st.item && fit(st.item, LW, LH, 0); if (p) out.push({ id: p.x.id, vi: p.vi, ...p.z, cx, cz }); return out; }
  // The frame (or the corners alone) 1" in from the panel field by default (Settings: Inset).
  const ins = st.mould ? Math.min(st.inset, W / 4, H / 4) : 0, R = { x0: fl.x0 + ins, x1: fl.x1 - ins, z0: fl.z0 + ins, z1: fl.z1 - ins };
  const RW = R.x1 - R.x0, RH = R.z1 - R.z0; if (RW < 4 || RH < 4) return out;
  const SW = Math.min(RW, LW - 2 * ins), SH = Math.min(RH, LH - 2 * ins);
  // 0.64.561 (Ayden 2026-12-18 "they look kinda odd"): which top corner a piece fits as made and where its arms end come
  // from its own shape (decor.json corner, tools/decor-applique.py corner_meta): HR's APL-12-L is a top-RIGHT piece, and an
  // acanthus corner's side arm ends in a curl well below its top, so the moulding runs into the arms, not along the edge.
  const cb = decorItem(st.corner), tw = cb && decorAplTwinAny(cb.id), k = fit(cb && cb.id, SW * APL_CORNER, SH * APL_CORNER, 0);
  // 0.64.575 (Ayden 2026-12-18, Trim style on: "its not on the doors"): a front too narrow for the corner pieces at their
  // real size (CRV5075 4" needs a field about 11" wide: most wall and pair doors) still gets the picture frame, its
  // moulding alone round the field; Four corners has nothing without its corners.
  if (!k && !st.mould) return out;
  const kw = k ? k.z.w : 0, kh = k ? k.z.h : 0;
  const cm = ((k && k.x.corner) || { fit: 'tl', vx: 0, vw: 0, hz: 0, hw: 0 }), nat = cm.fit === 'tr' ? 'tr' : 'tl';
  const set = st.mould ? (DECOR_APL.pair + DECOR_APL.pair) / 2 : null;   // a railed set: $40 a front
  // Each top corner: the piece made for it (as made, or its twin when the supplier sells one), else the other mirrored;
  // the bottom two are the top two turned over.
  const twOk = k && tw && decorVars(tw)[k.vi] ? tw : null;
  const pick = side => side === nat ? { x: k.x, flipH: false } : twOk ? { x: twOk, flipH: false } : { x: k.x, flipH: true };
  if (k) [[R.x0, R.z1, 'tl', false], [R.x1, R.z1, 'tr', false], [R.x0, R.z0, 'tl', true], [R.x1, R.z0, 'tr', true]].forEach(([px, pz, sd, v], i) => {
    const q = pick(sd), h = sd === 'tr';
    out.push({ id: q.x.id, vi: k.vi, ...k.z, cx: h ? px - k.z.w / 2 : px + k.z.w / 2, cz: v ? pz + k.z.h / 2 : pz - k.z.h / 2, flipH: q.flipH, flipV: v, fee: set != null ? 0 : null, n: i });
  });
  if (st.mould) {
    const m = decorMouldPick(st.mould);
    if (m) {
      const vm = m.vs.indexOf(decorVar({ kind: 'decor', decor: m.x.id, h: m.fw, wall: c.wall, side: c.side, off: c.off, w: c.w, elev: c.elev }, { ...m.x, v: m.vs }) || m.vs[0]);
      const vi = decorVars(m.x).indexOf(m.vs[Math.max(0, vm)]), lap = 0.125, fw = m.fw;
      // the strips' middles on the arms' ends (never past the frame's edge), running from one arm's end to the next
      const ox = Math.max(fw / 2, (cm.vx || 0) * kw), oz = Math.max(fw / 2, (cm.hz || 0) * kh);
      // with no corners the top and bottom run the field's width and the sides fit between them
      const hL = k ? RW - 2 * (kw - lap) : RW, vL = k ? RH - 2 * (kh - lap) : RH - 2 * fw + 2 * lap;
      if (hL > 0.5) [R.z1 - oz, R.z0 + oz].forEach((z, i) => out.push({ mould: true, id: m.x.id, vi, w: r3(hL), h: fw, d: m.d, cx, cz: z, fee: i === 0 ? set : 0 }));
      if (vL > 0.5) [R.x0 + ox, R.x1 - ox].forEach(x => out.push({ mould: true, id: m.x.id, vi, w: fw, h: r3(vL), d: m.d, cx: x, cz, fee: 0 }));
    }
  }
  // the center piece in the middle, between the corners (Picture frame and Four corners alike)
  if (st.item) { const p = fit(st.item, (SW - 2 * kw) * 0.9, (SH - 2 * kh) * 0.9, 9); if (p) out.push({ id: p.x.id, vi: p.vi, ...p.z, cx, cz, fee: set != null ? 0 : null }); }
  return out;
}
// Every front that gets one: [{ key, c, fr (x across the cabinet from its left as seen from the front, z up from its bottom),
// ds, framed, style, item, pair }].
function decorAplFronts() {
  const J = decorAplJob(), out = [];
  const jobFor = kind => J.on && (kind === 'door' || kind === 'panel' && J.where !== 'd' || kind === 'drawer' && J.where === 'all');
  const want = (own, kind) => own === 'none' ? null : own && decorItem(own) ? { st: { style: 'center', item: own, corner: '', mould: '' } } : !own && jobFor(kind) ? { st: J } : null;
  (S.cabinets || []).forEach(c => {
    if (!c || c.autoOf || !c.wall) return;
    if (c.made === 'panel') {
      const w = want(c.apl, 'panel'); if (!w || typeof madePanelAlong !== 'function' || !madePanelAlong(c)) return;
      let lk = null; try { lk = typeof panelLook === 'function' ? panelLook(c, +c.w, +c.h) : null; } catch (_) {}
      const back = typeof madePanelFaces === 'function' && madePanelFaces(c)[0] === 'B';
      out.push({ key: c.id + '|panel', c, fr: { x0: 0, x1: +c.w, z0: 0, z1: +c.h }, ds: lk && lk.ds, framed: !!(lk && lk.framed), back, ...w }); return;
    }
    if (typeof fsSecs !== 'function' || (c.made && !(typeof fsApFront === 'function' && fsApFront(c)))) return;
    let secs = []; try { secs = fsSecs(c); } catch (_) { return; }
    // An appliance panel front's sections are laid out edge to edge (apRowFronts); its panels are drawn where apFronts
    // puts them (1/8" in, reaching toward the fronts beside it). The applique goes on the panel as drawn.
    let drawn = null; if (typeof fsApFront === 'function' && fsApFront(c) && typeof apFronts === 'function') try { drawn = apFronts(c).map(q => ({ x0: q.x, x1: q.x + q.w, z0: q.z, z1: q.z + q.h })); } catch (_) {}
    const onDrawn = fr => {
      if (!drawn || !drawn.length) return fr;
      const mx = (fr.x0 + fr.x1) / 2, mz = (fr.z0 + fr.z1) / 2, q = drawn.find(d => mx > d.x0 && mx < d.x1 && mz > d.z0 && mz < d.z1);
      return q ? { ...fr, ...q } : fr;
    };
    secs.forEach(sc => sc.fronts.map(onDrawn).forEach((fr, i) => {
      if (fr.face || fr.type === 'open' || fr.ride !== undefined) return;
      const kind = fr.type === 'drawer' ? 'drawer' : fr.type === 'door' ? 'door' : ''; if (!kind && !(sc.leaf && sc.leaf.apl)) return;
      const w = want(sc.leaf && sc.leaf.apl, kind); if (!w) return;
      let st = null; try { st = frontStyle(c, fr); } catch (_) {}
      out.push({ key: `${c.id}|${sc.key}|${i}`, c, fr, ds: st && st.ds, framed: !!(st && st.framed), ...w });
    }));
  });
  return out;
}
// On every edit: this room; every room when the job's setting changed (APL_SIG), so the whole job swaps at once.
let APL_SIG = null;
function decorAplSync() {
  if (!DECOR_LIB.length || !S.rooms) return false;
  const j = S.job || {}, sig = [j.aplOn, j.aplStyle, j.aplItem, j.aplPair, j.aplMould, j.aplInset, j.aplWhere, typeof trimAplWant === 'function' && trimAplWant()].join('|');
  if (sig === APL_SIG) return decorAplRoom();
  APL_SIG = sig; let ch = false;
  S.rooms.forEach(r => { if (typeof withRoom === 'function') { if (withRoom(r, decorAplRoom)) ch = true; } });
  return ch;
}
function decorAplRoom() {
  if (!S.fixtures) return false;
  // Nothing asks for one and none are there: nothing to look at (keeps big jobs' edits quick).
  if (!decorAplJob().on && !S.fixtures.some(f => f.aplOf) && !(S.cabinets || []).some(c => c.apl || (c.rows || []).some(r => r.apl || (r.cols || []).some(q => q.apl || (q.rows || []).some(z => z.apl))))) return false;
  const keys = new Set(); let ch = false;
  // 0.64.663 (Ayden 2026-12-22, Argyle: "the right side door on both fridges" didn't follow the style, "the picture frames
  // are different" on the island back): each front sized its own pieces, so of a pair of fridge doors the one 1/16" wider
  // took corners and the other didn't. Now (1) the fronts side by side at the same height on one cabinet (a pair, a row)
  // are sized for the smallest of them, so they always match; (2) across the room, every front that gets the same kinds of
  // pieces gets them in the same size (sized for the smallest of those). A front too small for a piece goes without it.
  // Each opening of a front is its own entry (the first keeps the front's key, so pieces already placed stay put).
  const all = decorAplFronts().flatMap(q => decorAplFields(q.ds, q.framed, q.fr.x1 - q.fr.x0, q.fr.z1 - q.fr.z0).map((fl, fi) => ({ ...q, key: fi ? q.key + '#' + fi : q.key, fl })))
    .filter(q => q.fl.x1 - q.fl.x0 > 1 && q.fl.z1 - q.fl.z0 > 1);
  const setOf = st => [st.style, st.item, st.corner, st.mould, st.inset].join('|'), fw = q => q.fl.x1 - q.fl.x0, fh = q => q.fl.z1 - q.fl.z0;
  const minOf = (l, q) => ({ W: Math.min(...l.map(b => b.lim ? b.lim.W : fw(b)), fw(q)), H: Math.min(...l.map(b => b.lim ? b.lim.H : fh(b)), fh(q)) });
  all.forEach(q => { q.lim = minOf(all.filter(b => b.c === q.c && setOf(b.st) === setOf(q.st) && Math.abs(b.fr.z0 + b.fl.z0 - q.fr.z0 - q.fl.z0) < 0.5 && Math.abs(b.fr.z0 + b.fl.z1 - q.fr.z0 - q.fl.z1) < 0.5), q); });
  const kinds = q => { try { return decorAplPieces(q.st, q.fl, q.c, () => null, q.lim).map(p => p.mould ? 'm' : p.id === q.st.item && Math.abs(p.cx - (q.fl.x0 + q.fl.x1) / 2) < 0.01 && Math.abs(p.cz - (q.fl.z0 + q.fl.z1) / 2) < 0.01 ? 'i' : 'k').sort().join(''); } catch (_) { return ''; } };
  all.forEach(q => { q.kd = setOf(q.st) + '|' + kinds(q); });
  const room = {}; all.forEach(q => { const l = room[q.kd] || (room[q.kd] = { W: 1e9, H: 1e9 }); l.W = Math.min(l.W, q.lim.W); l.H = Math.min(l.H, q.lim.H); });
  all.forEach(({ key: k0, c, fr, st, back, fl, kd }) => {
    const lim = room[kd];
    const old = n => { const q = S.fixtures.find(f => f.kind === 'decor' && f.aplOf === k0 + '|' + n); return q && q.vi != null ? +q.vi : null; };
    decorAplPieces(st, fl, c, old, lim).forEach((pc, n) => {
      const x = decorItem(pc.id), key = k0 + '|' + n; if (!x) return;
      let f = S.fixtures.find(q => q.kind === 'decor' && q.aplOf === key);
      if (f && f.decor !== x.id) { S.fixtures.splice(S.fixtures.indexOf(f), 1); f = null; ch = true; }
      // seen from the back of a panel, its left is the wall line's right
      const sgn = (c.side === -1 ? -1 : 1) * (back ? -1 : 1), mid = fr.x0 + pc.cx, a = sgn === 1 ? (+c.off || 0) + mid : (+c.off || 0) + (+c.w || 0) - mid;
      const pos = { wall: c.wall, side: c.side, off: r3(a - pc.w / 2), elev: r3((+c.elev || 0) + fr.z0 + pc.cz - pc.h / 2), w: r3(pc.w), h: r3(pc.h), d: r3(pc.d), vi: pc.vi,
        flipH: !!pc.flipH, flipV: !!pc.flipV, back: !!back, aplFee: pc.fee == null ? null : pc.fee };
      if (!f) { f = { id: uid('fx'), kind: 'decor', lib: 'dc-' + x.id, decor: x.id, model: 'decor:' + x.id, name: decorAplLabel(x), aplOf: key, sfin: 'cab', ...pos }; S.fixtures.push(f); ch = true; }
      else if (Object.keys(pos).some(q => String(f[q]) !== String(pos[q]))) { Object.assign(f, pos); ch = true; }
      // out from the wall now, in this room (mutate's decorFitAll only fits the room on screen)
      if (decorFit(f)) ch = true;
      keys.add(key);
    });
  });
  for (let i = S.fixtures.length - 1; i >= 0; i--) { const q = S.fixtures[i]; if (q.kind === 'decor' && q.aplOf && !keys.has(q.aplOf)) { S.fixtures.splice(i, 1); ch = true; } }
  return ch;
}
// A Face tab's own pick: the job's setting, None, or one piece in the middle.
function decorAplOpts() {
  const J = decorAplJob(), jl = J.on ? `Job · ${decorAplWords(J)}` : 'Job · off';
  return [['', jl], ['none', 'None'], ...decorAplItems().map(x => [x.id, decorAplLabel(x) + ', in the middle'])];
}
// 0.64.663: the pieces' pictures (tools/decor-thumbs.cjs draws them from the same 3D models).
const decorThumb = id => 'models/decor/thumbs/' + encodeURIComponent(id) + '.jpg';
const decorAplCenters = () => decorAplItems().filter(x => !/corner/i.test(x.name));
const decorMouldOpts = () => decorMoulds().flatMap(x => [...new Set(decorVars(x).map(decorSizeTx))].map(z => ({ id: x.id + '|' + z, x, z })));
// A sample door (18" x 30", 2 1/2" frame) with the job's pieces on it, drawn as they are placed on every front.
function decorAplPreviewSVG(J) {
  const W = 18, H = 30, F = 2.5, fl = { x0: F + APL_IN.field, x1: W - F - APL_IN.field, z0: F + APL_IN.field, z1: H - F - APL_IN.field };
  let ps = []; try { ps = decorAplPieces(J, fl, { w: W, h: H }, () => null); } catch (_) {}
  const y = z => r3(H - z);
  const body = ps.map(p => {
    const x0 = r3(p.cx - p.w / 2), y0 = y(p.cz + p.h / 2);
    if (p.mould) return `<rect x="${x0}" y="${y0}" width="${r3(p.w)}" height="${r3(p.h)}" rx="${r3(Math.min(p.w, p.h) / 2)}" fill="#d6bc8f" stroke="#8a6a3e" stroke-width="0.06"/>`;
    const sx = p.flipH ? -1 : 1, sy = p.flipV ? -1 : 1, tx = p.flipH ? 2 * p.cx : 0, ty = p.flipV ? 2 * y(p.cz) : 0;
    return `<image href="${esc(decorThumb(p.id))}" x="${r3(p.cx - p.w / 2 * 1.12)}" y="${r3(y(p.cz) - p.h / 2 * 1.12)}" width="${r3(p.w * 1.12)}" height="${r3(p.h * 1.12)}" preserveAspectRatio="xMidYMid meet" style="mix-blend-mode:multiply" transform="translate(${r3(tx)} ${r3(ty)}) scale(${sx} ${sy})"/>`;
  }).join('');
  return `<svg class="apl-pv" viewBox="-0.6 -0.6 ${W + 1.2} ${H + 1.2}" role="img" aria-label="A door with these appliques">
    <rect x="0" y="0" width="${W}" height="${H}" fill="#f6f1e7" stroke="#6b5a44" stroke-width="0.08"/>
    <rect x="${F}" y="${F}" width="${W - 2 * F}" height="${H - 2 * F}" fill="#efe7d8" stroke="#6b5a44" stroke-width="0.06"/>${body}</svg>
    <div class="apl-pv-cap">${esc(decorAplWords(J))}</div>`;
}
// The picture picker for the job's appliques (picpick.js): Moulding, Corners and Center piece, each with None.
function decorAplPicker(tab) {
  if (typeof openPicPick !== 'function') return;
  const set = (k, v) => mutate(() => {
    // every piece written down as it is now, so a pick never changes the others (the old Style pick no longer counts)
    const J = decorAplJob(), j = S.job;
    j.aplMould = J.mould || 'none'; j.aplPair = J.corner || 'none'; j.aplItem = J.item || 'none'; delete j.aplStyle;
    j[k] = v; if (j.aplOn !== 'on' && !J.on) j.aplOn = 'on';
  });
  const field = { mould: 'aplMould', corner: 'aplPair', item: 'aplItem' };
  openPicPick({
    title: 'Appliqués on doors and panels', tab: tab || 'corner',
    tabs: [{ key: 'mould', label: 'Panel moulding' }, { key: 'corner', label: 'Corners' }, { key: 'item', label: 'Center piece' }],
    none: k => ({ mould: 'No moulding', corner: 'No corners', item: 'No center piece' })[k],
    cur: k => decorAplJob()[k] || 'none',
    items: k => k === 'mould' ? decorMouldOpts().map(o => ({ id: o.id, name: o.x.name, sub: [o.x.sku, o.z].filter(Boolean).join(' · '), img: decorThumb(o.x.id) }))
      : (k === 'corner' ? decorAplCorners() : decorAplCenters()).map(x => ({ id: x.id, name: x.name.replace(/^Left /, ''), sub: [x.sku, decorSizeTx(decorVars(x)[0]) || x.size, k === 'corner' && decorAplTwin(x.id) ? 'left and right' : ''].filter(Boolean).join(' · '), img: decorThumb(x.id) })),
    onPick: (k, id) => set(field[k], id),
    preview: () => decorAplPreviewSVG(decorAplJob()),
    foot: () => 'Every front gets the same pieces, at the biggest size the supplier sells that fits the smallest front in the room.',
  });
}
document.addEventListener('click', e => { const b = e.target.closest('[data-apl-pick]'); if (b) decorAplPicker(b.dataset.aplPick); });
// The Settings › Doors and fronts tile: the switch, the pieces (picked on the picture screen) and where.
function decorAplTile() {
  const J = decorAplJob(), n = (S.fixtures || []).filter(f => f.kind === 'decor' && f.aplOf).length;
  const sel = (f, cur, list, label) => `<select data-obj="job" data-field="${f}" data-type="select" aria-label="${label}">${list.map(([v, l]) => `<option value="${esc(v)}"${String(cur) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const m = J.mould && decorMouldPick(J.mould);
  const chip = (k, id, name, none) => `<button class="apl-chip" data-apl-pick="${k}" title="${esc(id ? name : none)}">${id ? `<img alt="" src="${esc(decorThumb(id))}" onerror="this.remove()">` : '<span class="pp-none" aria-hidden="true"></span>'}<span>${esc(id ? name : none)}</span></button>`;
  return `<div class="tpltile"><div class="tt-h">Appliqués</div>
    ${sel('aplOn', (S.job || {}).aplOn || '', [['', typeof trimAplWant === 'function' && trimAplWant() ? 'On (Trim style)' : 'Off'], ['on', 'On'], ...(typeof trimAplWant === 'function' && trimAplWant() ? [['off', 'Off']] : [])], 'Appliqués on doors and panels')}
    <div class="apl-chips">${chip('mould', m && m.x.id, m && m.x.name, 'No moulding')}${chip('corner', J.corner, J.corner && decorItem(J.corner).name.replace(/^Left /, ''), 'No corners')}${chip('item', J.item, J.item && decorItem(J.item).name, 'No center piece')}</div>
    <button class="btn sm" data-apl-pick="corner">Pick appliqués…</button>
    ${J.mould ? `<label class="tt-in">In from the panel <input data-obj="job" data-field="aplInset" data-type="len" value="${esc(fmtLen(J.inset, 1))}" size="4" aria-label="Frame inset"></label>` : ''}
    ${sel('aplWhere', J.where, APL_WHERE, 'Which fronts')}
    <div class="tt-f"><span class="tt-in">${J.on ? `${n} on this room's fronts, whole job` : 'Whole job; a section can have its own on the Face tab'}</span></div></div>`;
}

/* ---------- CNC locating mark (0.64.543) ---------- */
// Ayden 2026-12-17: "how can we mark on the CNC where the center of the appliqué should be?" -> yes to a mark the CNC cuts.
// Wherever an applique or onlay sits on a shop-made front, the front gets a small crosshair at the applique's centre: two
// V-bit lines 1/16" wide and 1/32" deep, each arm at most 3/4" and well inside the piece (30% of its width/height), so
// the glued applique hides it. It is part of the front's own operations, so the CNC file, the part drawings and the cut
// list all carry it. Bought fronts (Bywater...) are not cut here, so they get none.
const DECOR_MARK = { arm: 0.75, width: 0.0625, depth: 0.03125, share: 0.3 };
const decorMarked = x => !!x && x.cat === 'Appliques and onlays';
// The marks on cabinet c's front f (f.x0..x1 across the cabinet from its left as seen from the front, f.z0..z1 up from its
// bottom), in the front part's own coordinates (part x = up the front from its bottom, part y = across from its left),
// the same frame as its pull holes.
function decorMarks(c, f) {
  if (!c || !c.wall || !f) return [];
  const s = c.side === -1 ? -1 : 1, out = [];
  (S.fixtures || []).forEach(fx => {
    if (fx.kind !== 'decor' || !decorMarked(decorOf(fx)) || decorCab(fx) !== c) return;
    const a = (+fx.off || 0) + (+fx.w || 0) / 2, x = s === 1 ? a - (+c.off || 0) : (+c.off || 0) + (+c.w || 0) - a;
    const z = (+fx.elev || 0) + (+fx.h || 0) / 2 - (+c.elev || 0);
    if (x <= f.x0 || x >= f.x1 || z <= f.z0 || z >= f.z1) return;
    const half = Math.min(DECOR_MARK.arm, (+fx.w || 0) * DECOR_MARK.share, (+fx.h || 0) * DECOR_MARK.share), px = z - f.z0, py = x - f.x0;
    if (!(half > 0.05)) return;
    [[px - half, py, px + half, py], [px, py - half, px, py + half]].forEach(([x1, y1, x2, y2]) => out.push({ type: 'groove',
      x1: r3(x1), y1: r3(y1), x2: r3(x2), y2: r3(y2), width: DECOR_MARK.width, depth: DECOR_MARK.depth, face: 'front', tool: '90° V-bit', why: 'applique mark' }));
  });
  return out;
}

/* ---------- 3D ---------- */
// What it is made of, as a material the 3D views draw: each wood the suppliers sell as the scanned veneer of that wood (veneer.js),
// woods with no scan as the nearest scan toned to the wood's color (rubberwood and poplar on maple, mahogany on cherry).
const DECOR_WOODS = [[/white oak|^oak$/i, 'whiteOak'], [/red oak/i, 'redOak'], [/cherry/i, 'cherry'], [/walnut/i, 'walnut'], [/maple/i, 'maple'],
  [/alder/i, 'alder'], [/birch/i, 'birch'], [/hickory|pecan/i, 'hickory'], [/\bash\b/i, 'ash'], [/mahogany/i, 'cherry', '#9a5a3c'],
  [/rubber/i, 'maple', '#d8bf96'], [/poplar/i, 'maple', '#d9cba0'], [/cashew/i, 'alder', '#c9a274'], [/pine/i, 'maple', '#dcc08a'], [/aspen/i, 'maple', '#e2d3b0']];
// A mantel's supplier finishes: paints, stains (on the mantel's wood) and the clear ones that show the bare wood.
const DECOR_FINS = { White: ['paint', '#f1eee7'], 'Vintage White': ['paint', '#ebe4d3'], Primed: ['paint', '#e7e5df'], Black: ['paint', '#2b2a28'],
  Whitewash: ['stain', '#e3d9c6'], Blonde: ['stain', '#d9be92'], Beachwood: ['stain', '#c9a77d'], 'Golden Oak': ['stain', '#b07a3e'], Ginger: ['stain', '#b8743a'],
  Fruitwood: ['stain', '#a5683c'], 'Vintage Oak': ['stain', '#9a7650'], Provincial: ['stain', '#7a5232'], 'Vintage Cherry': ['stain', '#8a4a32'],
  'Red Mahogany': ['stain', '#6e2e20'], Umber: ['stain', '#5a4030'], 'Burnished Walnut': ['stain', '#5c3f2c'], Chocolate: ['stain', '#4a3226'], Sable: ['stain', '#3e2c22'],
  Cream: ['stone', '#e4d9c1'], Natural: ['stone', '#cfc5b1'] };
// The finish a part is in: its pick (f.fin), else the supplier's bare one (Unfinished, Natural stone), else the first.
const decorFin = (f, x) => { const l = (x && x.fins) || []; return l.includes(f.fin) ? f.fin : l.find(q => /^(unfinished|natural)$/i.test(q)) || l[0] || ''; };
// 0.64.403 (Ayden 2026-12-14: "we can only custom stain/paint the unfinished ones, like we can only paint unfinished poplar or
// mdf, we can stain the rest ... the variants that arent unfinished have locked textures"). ONE rule for the shop's own finish
// on a bought part (decorShop):
// - bought finished (White, Golden Oak... any supplier finish but Unfinished/Primed): locked to the supplier's finish, no pick;
// - bought Unfinished or Primed: the shop may finish it (f.sfin): a paint ('p:#rrggbb'), a stain ('s:<stain>') or the same
//   look as the cabinet it is on ('cab'). Poplar, MDF, paint grade and Primed take paint only (the shop doesn't stain poplar);
//   other woods take paint or stain. A wood the supplier doesn't name counts as stainable only when the supplier itself sells
//   it in a stain. A pick the part can't take (a stain on poplar) shows bare, with a warning on the part.
const decorUnfin = (f, x) => /^(unfinished|primed)$/i.test(decorFin(f, x)) || !((x && x.fins) || []).length;
function decorStainable(f, x) {
  const v = decorVar(f, x), wood = decorWoodOf(v), nm = `${wood} ${(x && x.name) || ''}`;
  if (/poplar|\bmdf\b|\bhdf\b|paint.?grade|primed/i.test(nm) || /^primed$/i.test(decorFin(f, x))) return false;
  if (/stone|metal|resin|polyurethane|plaster/i.test(`${(x && x.mat) || ''} ${nm}`)) return false;
  if (wood) return true;
  return ((x && x.fins) || []).some(q => (DECOR_FINS[q] || [])[0] === 'stain');
}
// The shop finish on the part: null (bare / the supplier's finish), or { kind: 'paint'|'stain', color, name }, plus why a pick
// was refused (bad).
function decorShop(f, x) {
  const p = String(f.sfin || ''); if (!p || !x || !decorUnfin(f, x)) return { fin: null, bad: '' };
  const stainOk = decorStainable(f, x);
  let fin = null;
  if (p === 'cab') {
    const c = decorCab(f), q = c && typeof texPickOf === 'function' ? texPickOf('doors', c) : '';
    const fm = c && typeof finishMat === 'function' ? mat(finishMat(c)) : null;
    if (q && q[0] === '#') fin = { kind: 'paint', color: q, name: 'cabinet paint' };
    else if (q) { const sk = typeof skinOf === 'function' ? skinOf(q, fm) : null; fin = { kind: 'stain', color: (sk && sk.color) || (fm && fm.color) || '#b07a3e', name: 'cabinet stain' }; }
    else if (fm) fin = { kind: /paint|\bmdf\b|\bhdm\b|primed/i.test(fm.name || '') || fm.fin === 'paint' && !fm.grain ? 'paint' : 'stain', color: fm.color || '#ffffff', name: 'cabinet finish' };
    if (!c) return { fin: null, bad: 'It is not on a cabinet, so Same as the cabinet has nothing to follow.' };
  } else if (p.startsWith('p:')) { const t = (typeof TEX_PAINTS !== 'undefined' && TEX_PAINTS.find(([c]) => c === p.slice(2))) || []; fin = { kind: 'paint', color: p.slice(2), name: (t[1] ? t[1] + ' ' : '') + 'paint' }; }
  else if (p.startsWith('s:')) { const d = DECOR_FINS[p.slice(2)]; fin = d ? { kind: 'stain', color: d[1], name: p.slice(2) + ' stain' } : null; }
  if (fin && fin.kind === 'stain' && !stainOk) return { fin: null, bad: `This one can only be painted (${decorWoodOf(decorVar(f, x)) || decorFin(f, x) || 'paint grade'}), so the stain isn't shown.` };
  return { fin, bad: '' };
}
const decorMats = {};
function decorLook(f) {
  const x = decorOf(f), v = decorVar(f, x), stone = /stone/i.test((x && x.mat) || '') || /cast stone/i.test((x && x.name) || '');
  const fin = decorFin(f, x), fd = DECOR_FINS[fin], wood = decorWoodOf(v) || (stone ? '' : 'Hardwood');
  const w = DECOR_WOODS.find(([re]) => re.test(wood)) || [null, 'maple', '#dcc7a0'], k = w[1], ref = (typeof VENEER !== 'undefined' && VENEER[k] && VENEER[k].ref) || '#d8bf96';
  const sh = stone ? null : decorShop(f, x).fin;
  let m;
  if (stone) m = { name: 'Cast stone', color: fd && fd[0] === 'stone' ? fd[1] : '#cfc5b1', kind: 'sheet' };
  else if (sh && sh.kind === 'paint') m = { name: 'Shop ' + sh.name, color: sh.color, kind: 'sheet' };
  else if (sh) m = { name: (typeof VENEER !== 'undefined' && VENEER[k] ? VENEER[k].n : 'Maple') + ' veneer, ' + sh.name, color: sh.color, kind: 'sheet', procedural: true };
  else if (fd && fd[0] === 'paint') m = { name: fin + ' paint', color: fd[1], kind: 'sheet' };
  else m = { name: (typeof VENEER !== 'undefined' && VENEER[k] ? VENEER[k].n : 'Maple') + ' veneer', color: fd && fd[0] === 'stain' ? fd[1] : w[2] || ref, kind: 'sheet', procedural: true };
  m.id = 'decor-' + m.name.toLowerCase().replace(/\W+/g, '-') + m.color.slice(1);
  return decorMats[m.id] || (decorMats[m.id] = m);
}
// The model's faces with picture coordinates in inches (each face takes the two directions it is most square to, so the
// wood runs up the part), one copy per size and picture scale. Normals smoothed across curves (creaseNormals).
const decorGeo = {};
function decorGeometry(key, w, h, d, k) {
  const ck = key + '|' + [w, h, d, k].map(v => Math.round(v * 100)).join('x');
  if (decorGeo[ck]) return decorGeo[ck];
  const g = modelGeo[key]; if (!g || g.then || g.missing) return null;
  const [x0, y0, z0, x1, y1, z1] = g.box, sx = w / Math.max(x1 - x0, 1e-6), sy = d / Math.max(y1 - y0, 1e-6), sz = h / Math.max(z1 - z0, 1e-6);
  const m = g.mats[0], p = m.p, idx = m.i, raw = new Float32Array(idx.length * 3);
  // In the room's axes and inches: x along the wall, y up, z out from the wall.
  for (let n = 0; n < idx.length; n++) { const j = idx[n] * 3; raw[n * 3] = (p[j] - x0) * sx; raw[n * 3 + 1] = (p[j + 2] - z0) * sz; raw[n * 3 + 2] = (y1 - p[j + 1]) * sy; }
  const nm = creaseNormals(raw), uv = new Float32Array(idx.length * 2);
  for (let t = 0; t < idx.length; t += 3) {
    const a = t * 3, ux = raw[a + 3] - raw[a], uy = raw[a + 4] - raw[a + 1], uz = raw[a + 5] - raw[a + 2], vx = raw[a + 6] - raw[a], vy = raw[a + 7] - raw[a + 1], vz = raw[a + 8] - raw[a + 2];
    const nx = Math.abs(uy * vz - uz * vy), ny = Math.abs(uz * vx - ux * vz), nz = Math.abs(ux * vy - uy * vx);
    for (let c = 0; c < 3; c++) {
      const q = a + c * 3, o = (t + c) * 2;
      // Grain up the part on the front and sides; along the width on the top and bottom.
      if (ny >= nx && ny >= nz) { uv[o] = raw[q] / k; uv[o + 1] = raw[q + 2] / k; }
      else if (nx >= nz) { uv[o] = raw[q + 2] / k; uv[o + 1] = raw[q + 1] / k; }
      else { uv[o] = raw[q] / k; uv[o + 1] = raw[q + 1] / k; }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(raw, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nm, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const keys = Object.keys(decorGeo); if (keys.length > 400) keys.slice(0, 100).forEach(x => { decorGeo[x].dispose(); delete decorGeo[x]; });
  return decorGeo[ck] = geo;
}
// Draws the part into grp (the fixture's wall group), or returns false until its model has loaded.
function decor3(f, grp, hot) {
  const x0 = decorOf(f);
  if (x0 && x0.perFt) return decorMould3(f, x0, grp, hot);
  const key = f.model || 'decor:' + (f.decor || ''); modelLoad(key);
  const mm = hot || mat3(decorLook(f)), k = (mm.userData && mm.userData.texScale) || 24;
  const geo = decorGeometry(key, Math.max(+f.w || 0, 0.1), Math.max(+f.h || 0, 0.1), Math.max(+f.d || 0, 0.1), k); if (!geo) return false;
  const me = new THREE.Mesh(geo, mm); me.position.set(0, +f.elev || 0, Math.max(0, +f.out || 0)); me.castShadow = me.receiveShadow = true;
  decorOrient(me, f); grp.add(me); return true;
}
// 0.64.557: a piece turned upside down (the bottom corners of a panel frame are the top ones flipped), mirrored (a top right
// corner from a left-hand one, when the supplier sells no right-hand twin), and 0.64.560 turned round onto the back face of
// a panel whose back is the side that shows (an island's back panel, seen from the seats: madePanelFaces 'B'); its out is
// then the panel's back face and the piece stands out toward the wall line.
function decorOrient(me, f) {
  if (f.flipV) { me.scale.y = -1; me.position.y = (+f.elev || 0) + (+f.h || 0); }
  const sx = (f.flipH ? -1 : 1) * (f.back ? -1 : 1);
  if (sx < 0) { me.scale.x = -1; me.position.x = +f.w || 0; }
  if (f.back) { me.scale.z = -1; me.position.z = Math.max(0, +f.out || 0); }
}
// 0.64.557: a strip of panel moulding drawn from its profile to its length: along the wall when it is wider than high,
// else up and down. Rope twists (pitch = a share of its face width); beaded rope has a bead each side; bead and beauty
// mouldings are plain round-overs (beauty with a step at its edge). Its back sits on the panel, nothing behind it shows.
const decorMouldGeo = {};
function decorMould3(f, x, grp, hot) {
  const W = Math.max(+f.w || 0, 0.05), H = Math.max(+f.h || 0, 0.05), D = Math.max(+f.d || 0, 0.05), along = W >= H;
  const L = along ? W : H, fw = along ? H : W, m = x.mould || {}, ck = [x.id, ...[L, fw, D].map(v => Math.round(v * 100))].join('|');
  let geo = decorMouldGeo[ck];
  if (!geo) {
    const pitch = (m.pitch || 0) * fw, nA = 14, nL = Math.min(1600, Math.max(2, Math.ceil(L / (pitch ? pitch / 8 : 6)))), pos = [], idx = [];
    // the profile: u from -1 (one edge) to 1 (the other) across the face, height 0..1 off the panel
    const prof = (u, t) => {
      const a = Math.sqrt(Math.max(0, 1 - u * u));
      if (m.profile === 'rope' || m.profile === 'beadrope') {
        const core = m.profile === 'beadrope' ? 0.62 : 1, ub = m.profile === 'beadrope' ? u / core : u;
        if (m.profile === 'beadrope' && Math.abs(u) > core) { const b = (Math.abs(u) - core) / (1 - core) * 2 - 1; return 0.32 * Math.sqrt(Math.max(0, 1 - b * b)); }
        const ar = Math.sqrt(Math.max(0, 1 - ub * ub)), ph = ((t / pitch) - Math.asin(Math.max(-1, Math.min(1, ub))) / Math.PI) % 1;
        return ar * (0.78 + 0.22 * Math.abs(Math.sin(Math.PI * ph))) * (m.profile === 'beadrope' ? 1 : 1);
      }
      if (m.profile === 'reeded') { const k = ((u + 1) / 2 * 3) % 1 * 2 - 1; return (0.55 + 0.45 * a) * Math.sqrt(Math.max(0, 1 - k * k)) * 0.9 + 0.1 * a; }
      if (m.profile === 'beauty') return u < -0.55 ? 0.35 : 0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - ((u + 0.55) / 1.55 * 2 - 1) ** 2));
      return a;
    };
    for (let i = 0; i <= nL; i++) {
      const t = L * i / nL;
      for (let j = 0; j <= nA; j++) {
        const u = -1 + 2 * j / nA, z = D * prof(u, t), c = fw / 2 * (1 + u);
        if (along) pos.push(t, c, z); else pos.push(c, t, z);
      }
    }
    for (let i = 0; i < nL; i++) for (let j = 0; j < nA; j++) {
      const a = i * (nA + 1) + j, b = a + nA + 1;
      if (along) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    // the two cut ends, closed
    const end = (i0, rev) => { const c0 = pos.length / 3; for (let j = 0; j <= nA; j++) { const q = (i0 * (nA + 1) + j) * 3; pos.push(pos[q], pos[q + 1], 0); }
      for (let j = 0; j < nA; j++) { const a = i0 * (nA + 1) + j, b = c0 + j; if (along === rev) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b); } };
    end(0, true); end(nL, false);
    geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const uv = []; for (let q = 0; q < pos.length; q += 3) uv.push((along ? pos[q] : pos[q + 1]) / 24, (along ? pos[q + 1] : pos[q]) / 24); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const keys = Object.keys(decorMouldGeo); if (keys.length > 300) keys.slice(0, 80).forEach(k => { decorMouldGeo[k].dispose(); delete decorMouldGeo[k]; });
    decorMouldGeo[ck] = geo;
  }
  const mm = hot || mat3(decorLook(f)), me = new THREE.Mesh(geo, mm);
  me.position.set(0, +f.elev || 0, Math.max(0, +f.out || 0)); me.castShadow = me.receiveShadow = true; decorOrient(me, f); grp.add(me); return true;
}

/* ---------- Item panel ---------- */
function decorProps(f, R) {
  const x = decorOf(f), vs = decorVars(x), v = decorVar(f, x), vi = v ? vs.indexOf(v) : -1, cab = decorCab(f), p = decorPrice(f), apx = decorAplPx(f);
  const flags = x && x.flags && x.flags.length ? x.flags.join(', ') : '';
  // Size and Wood from the supplier's list only (each with the price it would be); a mantel's finish from the supplier's finishes.
  const sizes = [...new Set(vs.map(decorSizeTx))].filter(Boolean), woods = [...new Set(vs.filter(q => !sizes.length || decorSizeTx(q) === decorSizeTx(v)).map(decorWoodOf))].filter(Boolean);
  const pr = (fn) => { const q = vs.find(fn); return q ? ` (${money(+q[1])})` : ''; };
  const sizeF = sizes.length > 1 ? fld('Size', R, 'dsize', decorSizeTx(v), 'select', { options: sizes.map(t => ({ v: t, l: t + pr(q => decorSizeTx(q) === t && decorWoodOf(q) === decorWoodOf(v)) })), wide: true }) : '';
  const woodF = woods.length > 1 ? fld('Wood', R, 'dwood', decorWoodOf(v), 'select', { options: woods.map(t => ({ v: t, l: t + pr(q => decorWoodOf(q) === t && decorSizeTx(q) === decorSizeTx(v)) })) }) : '';
  const finF = x && x.fins && x.fins.length > 1 ? fld('Finish', R, 'fin', decorFin(f, x), 'select', { options: x.fins.map(t => ({ v: t, l: t })) }) : '';
  // Shop finish (0.64.403): only on a part bought unfinished or primed; paint only on poplar, MDF and primed.
  const stone = /stone/i.test((x && x.mat) || '') || /cast stone/i.test((x && x.name) || ''), unf = !!x && !stone && decorUnfin(f, x), sok = unf && decorStainable(f, x);
  const shop = unf ? decorShop(f, x) : { fin: null, bad: '' }, cur = String(f.sfin || '');
  const sOpts = !unf ? [] : [{ v: '', l: 'None (as bought)' }, { v: 'cab', l: sok ? 'Same as the cabinet' : 'Same as the cabinet (paint only)' },
    ...(typeof TEX_PAINTS !== 'undefined' ? TEX_PAINTS : []).map(([c, n]) => ({ v: 'p:' + c, l: n + ' paint' })),
    ...(sok ? Object.keys(DECOR_FINS).filter(q => DECOR_FINS[q][0] === 'stain').map(q => ({ v: 's:' + q, l: q + ' stain' })) : [])];
  if (unf && cur && !sOpts.some(o => o.v === cur)) sOpts.push({ v: cur, l: cur.replace(/^s:/, '') + ' stain (can\'t: paint only)' });
  const shopF = unf ? fld('Shop finish', R, 'sfin', cur, 'select', { options: sOpts }) : '';
  const lockN = x && !stone && !unf && x.fins && x.fins.length ? `<div class="note">Bought finished (${esc(decorFin(f, x))}): the supplier's finish, locked. Only Unfinished${x.fins.some(q => /^primed$/i.test(q)) ? ' or Primed' : ''} can be finished by the shop.</div>` : '';
  const made = x && x.mat ? x.mat.toLowerCase() : decorWoodOf(v) ? decorWoodOf(v).toLowerCase() : 'wood';
  return `${sizeF}<div class="grid2">${woodF}${finF}${shopF}
    ${fld('Price each', R, 'price', has(f, 'price') ? f.price : '', 'num', { ph: String(p || (v ? +v[1] : 0)) })}
    ${fld('Out from the wall (its back)', R, 'out', +f.out || 0, 'len')}</div>
    <div class="note">${x ? `${esc(x.src || 'Supplier')} ${esc(v && v[2] ? v[2] : x.sku || '')}${x.size ? ', listed ' + esc(x.size) : ''}. ` : ''}Bought, not made: ${money(p)} each on Pricing › Quote under Decorative parts${v && !has(f, 'price') ? (apx ? ` (${apx.cost != null ? `supplier cost ${money(apx.cost)} + ${apx.markup}%` : 'supplier list price'}${apx.fin ? ` + finish ${money(apx.fin)}` : ''} + ${apx.kind === 'pair' ? 'half the left/right pair' : apx.kind} placement fee ${money(apx.fee)})` : ' (supplier list price)') : ''}. ${fmtLen(f.w, 1)} wide × ${fmtLen(f.h, 1)} high × ${fmtLen(f.d, 1)} deep, the supplier's size, in ${esc(made)}${decorFin(f, x) ? ', ' + esc(decorFin(f, x).toLowerCase()) : ''} (its own material, not the cabinet's finish). ${cab ? `Its back is on ${esc(LBL[cab.id] || '')} ${esc(cab.name)}.` : 'Its back is on the wall.'} Out from the wall follows the cabinet it is on until you type it.${x && x.url ? ` <a href="${esc(x.url)}" target="_blank" rel="noopener">Supplier page</a>` : ''}</div>
    ${lockN}${unf ? `<div class="note">${sok ? 'Bought unfinished: the shop can paint or stain it.' : 'Bought unfinished in a paint grade (poplar, MDF or primed): the shop paints it, never stains it.'}</div>` : ''}${shop.bad ? `<div class="note warn">${esc(shop.bad)}</div>` : ''}
    ${x && x.note ? `<div class="note">${esc(x.note)}</div>` : ''}${flags ? `<div class="note warn">Made from the supplier's photo (${esc(flags)}): check the shape before showing it to a client.</div>` : ''}`;
}

loadDecorLib();
