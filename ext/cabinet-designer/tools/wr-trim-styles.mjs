// Makes js/wrstyles.js: White River's coordinated room styles (crown, frieze, casing, backband, chair rail, base, panel
// mould, accessories), each layer's pieces with their size, price and carving, and every piece the built-up ("LCD")
// details are stacked from. CD's Trim style (js/trimstyle.js) is built on it.
//   node tools/wr-trim-styles.mjs <whiteriver_room_styles.json>
// The input is the shop PC's list (Picture3D\out\whiteriver_room_styles.json, 2026-12-18, read from whiteriver.com's
// public collections). Prices come from the website's supplier list (extensions/website-controller, src wrm: list for an
// 8 ft poplar piece) where it has the piece, else the style list's price a foot; a foot = list x 90% (listPct) / 8.
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = process.argv[2];
if (!src) { console.error('usage: node tools/wr-trim-styles.mjs <whiteriver_room_styles.json>'); process.exit(1); }
const D = JSON.parse(fs.readFileSync(src, 'utf8'));
const cat = (await import(pathToFileURL(path.join(here, '../../website-controller/site/netlify/private/supplier-items.mjs')))).default.items.filter(i => i.src === 'wrm');
const catBy = new Map(cat.map(i => [i.sku.toUpperCase(), i]));
const LIST_PCT = 0.9;

const frac = s => { s = String(s).trim(); let t = 0; for (const p of s.split(/\s+/)) { if (p.includes('/')) { const [a, b] = p.split('/'); t += +a / +b; } else t += +p; } return t; };
const NUM = String.raw`(\d+\s+\d+\s*/\s*\d+|\d+\s*/\s*\d+|\d+(?:\.\d+)?)`;
// the last "A x B" in a title: [face (W or H), thickness (D)]
function sizeOf(title) {
  title = String(title).replace(/(\d)\s+\/\s*(\d)/g, '$1/$2');
  const re = new RegExp(String.raw`(?<![A-Za-z\d/])` + NUM + String.raw`\s*(?:''|"|”|â€\S?|in)?\s*(h|w|d)?\s*x\s*` + NUM + String.raw`\s*(?:''|"|”|â€\S?|in)?\s*(h|w|d)?(?![A-Za-z\d])`, 'gi');
  let m, last = null; while ((m = re.exec(title))) last = m;
  if (!last) return null;
  let a = frac(last[1].replace(/\s*\/\s*/g, '/')), b = frac(last[3].replace(/\s*\/\s*/g, '/'));
  const l2 = (last[2] || '').toLowerCase(), l4 = (last[4] || '').toLowerCase();
  if (l2 === 'd' || l4 === 'w' || l4 === 'h') [a, b] = [b, a];
  return a > 0 && b > 0 ? [r3(a), r3(b)] : null;
}
const r3 = x => Math.round(x * 1000) / 1000, r2 = x => Math.round(x * 100) / 100;
// the carving a piece's name says it has (trimstyle.js TRIM_ORN kinds)
function ornOf(name) {
  const n = name.toLowerCase();
  const K = [['egg', 'eggdart'], ['dentil', 'dentil'], ['rope', 'rope'], ['pearl', 'bead'], ['bead', 'bead'], ['tongue', 'tongue'], ['coin', 'coin'], ['flut', 'flute'], ['reed', 'flute'],
    ['palmette', 'palmette'], ['anthemion', 'palmette'], ['rinceau', 'vine'], ['scroll', 'vine'], ['vine', 'vine'], ['grape', 'vine'], ['laurel', 'laurel'], ['bellflower', 'flower'],
    ['flower', 'flower'], ['rosette', 'flower'], ['acanthus', 'acanthus'], ['leaf', 'leaf'], ['leaves', 'laurel'], ['ribbon', 'rope'], ['doric', 'dentil'], ['guilloche', 'coin']];
  for (const [k, v] of K) if (n.includes(k)) return v;
  return '';
}
// the outline family (trimstyle.js wrProfile) a piece is drawn with
function famOf(sku, name, layer) {
  const s = sku.toUpperCase(), n = name.toLowerCase();
  if (/^C?DS\d/.test(s)) return 'board';
  if (/^MB|^CRV/.test(s) || n.includes('modillion')) return 'block';
  if (/^DE/.test(s) || n.includes('dentil') && !n.includes('crown')) return 'band';
  if (/^FR/.test(s)) return 'frieze';
  if (/^CO/.test(s)) return 'cove';
  if (/^BB/.test(s)) return 'backband';
  if (/^CA|^MM/.test(s)) return 'casing';
  if (/^CH/.test(s)) return 'chair';
  if (/^B\d|^BS|^BA/.test(s)) return 'base';
  if (/^PM|^CTY|^LM/.test(s)) return 'panel';
  if (/^CR\d|^CM/.test(s)) return 'crown';
  return ({ frieze: 'frieze', backband: 'backband', casing: 'casing', chair_rail: 'chair', base: 'base', panel_mould: 'panel' })[layer] || (n.includes('cove') ? 'cove' : 'crown');
}
// boards the built-ups use: nominal 1x2..1x12 (3/4" thick)
const BOARD = { 2: 1.5, 3: 2.5, 4: 3.5, 6: 5.5, 8: 7.25, 10: 9.25, 12: 11.25 };

const parts = {}; // sku -> [name, face, thick, $/ft, family, carving]
function addPart(sku, name, size, ppf, layer) {
  sku = sku.toUpperCase(); if (parts[sku]) return sku;
  const c = catBy.get(sku);
  if (c) {
    const sz = (/^LCD/.test(sku) && size) || sizeOf(c.size.replace(/(\d)-(\d)/g, '$1 $2')) || size, v8 = c.v.find(v => /x 8 LF/.test(v[v.length - 1])) || c.v[0];
    const list = v8[v8.length - 2];
    parts[sku] = [c.name, ...(sz || [0, 0]), r2(list * LIST_PCT / 8), famOf(sku, c.name, layer), ornOf(c.name)];
    return sku;
  }
  const b = /^C?DS1X(\d+)/i.exec(sku);
  if (b && BOARD[b[1]]) { parts[sku] = [`${sku.startsWith('C') ? 'Clear ' : ''}1x${b[1]} board`, BOARD[b[1]], 0.75, 0, 'board', '']; return sku; }
  if (!size) return null;
  parts[sku] = [name, size[0], size[1], r2((ppf || 0) * LIST_PCT), famOf(sku, name, layer), ornOf(name)];
  return sku;
}
// "LCD - A, B (jobsite modified), C, 7"w x 3 1/2"d" / "LCD8585 = A, B, ..." -> the pieces, bottom to top as listed
function lcdParts(title) {
  const m = /(?:LCD\d*\s*(?:=|-)|Crowns\s*-)\s*(.*)$/i.exec(title); if (!m) return null;
  const out = [];
  for (let p of m[1].split(',')) {
    p = p.replace(/\(.*?\)?/g, '').replace(/\)/g, '').trim();
    const k = /^([A-Z]{1,4}\d+[A-Z0-9-]*|C?DS\d+x\d+)\b/i.exec(p); if (!k) { if (/\d/.test(p) && /x/.test(p)) break; continue; }
    out.push(k[1].toUpperCase());
  }
  return out.length ? out : null;
}

const LAYER_TYPES = {
  crown: /Cornice|Cove|LCD Crown|LCD Classical/i, frieze: /Frieze/i, casing: /^Casings|LCD Casings/i, backband: /Backband/i,
  chair_rail: /Chairrail/i, base: /Base Mouldings|LCD Base/i, panel_mould: /^Panel Mouldings/i, accessories: /Accessories/i,
};
const STYLE_IDS = { 'Mon Reale': 'monreale', 'Ornamentally Embossed': 'embossed', Traditional: 'traditional', Contemporary: 'contemporary', 'Classical Orders': 'classical' };
const PER = 14; // pieces kept a layer (priciest first), so the pick list stays short
const styles = [], lcd = {};
// which styles list each piece: a piece only one style lists is that style's own
const owners = {};
for (const [name] of Object.entries(STYLE_IDS)) for (const v of Object.values(D.styles[name] || {})) for (const it of v.items) {
  const k = it.sku.replace(/-[A-Za-z ]+$/, '').toUpperCase(); (owners[k] = owners[k] || new Set()).add(name); }
for (const [name, id] of Object.entries(STYLE_IDS)) {
  const L = D.styles[name]; if (!L) continue;
  const items = Object.entries(L).flatMap(([layer, v]) => v.items.map(it => ({ ...it, layer })));
  const out = { id, name, L: {} };
  for (const [layer, re] of Object.entries(LAYER_TYPES)) {
    const pick = items.filter(it => re.test(it.type) && (it.layer === layer || it.layer === 'all' || layer === 'crown' && it.layer === 'casing' && /LCD Crown/.test(it.type)))
      .filter(it => !/Corinthian|Ionic|Doric|Tuscan/i.test(it.title) || layer === 'crown');
    const seen = new Set(), list = [];
    for (const it of pick.sort((a, b) => (b.price || 0) - (a.price || 0))) {
      const sku = it.sku.replace(/-(POPLAR|MAPLE|OAK|RED OAK|CHERRY|BEECH|LINDENWOOD|Beech)$/i, '').toUpperCase(); if (seen.has(sku)) continue;
      const size = sizeOf(it.title);
      if (layer === 'accessories') { if (!size || !/Rosette|Plynth|Plinth|Keystone|Crown Block/i.test(it.title)) continue;
        const sz = /(\d[\d /]*)"?\s*h/i.exec(it.title); parts[sku] = parts[sku] || [it.title.split(',')[0].trim(), size[0], size[1], r2((it.price || 0) * LIST_PCT), /Rosette/i.test(it.title) ? 'rosette' : /Keystone/i.test(it.title) ? 'keystone' : /Crown Block/i.test(it.title) ? 'cblock' : 'plinth', sz ? r3(frac(sz[1])) : ''];
        seen.add(sku); list.push(sku); continue; }
      const comp = /^LCD|Crowns -/i.test(it.title) || /^LCD/.test(sku) ? lcdParts(it.title) : null;
      if (comp) { const ok = comp.map(c => addPart(c, c, null, 0, layer)).filter(Boolean); if (ok.length) lcd[sku] = ok; }
      let sz2 = size;
      if (comp && lcd[sku] && (!size || size[0] < 2)) { const ps = lcd[sku].map(k => parts[k]); sz2 = [r3(ps.reduce((a, p) => a + (p[4] === 'block' ? 0 : p[1]), 0) * 0.8), r3(Math.max(...ps.map(p => p[2] + (p[4] === 'crown' || p[4] === 'cove' ? p[1] * 0.7 : 0))))]; }
      if (!addPart(sku, it.title.split(/,\s*\d/)[0].replace(/^LCD\s*(-|=)?\s*/i, 'Built-up ').trim(), sz2, it.price, layer)) continue;
      if (/^LCD/.test(sku) && parts[sku]) parts[sku][0] = (comp ? 'Built-up ' : '') + (/Corinthian|Ionic|Doric|Classical/i.test(it.title) ? it.title.split(',')[0] : ({ crown: 'crown', casing: 'casing', chair_rail: 'chair rail', base: 'base' })[layer] || layer) + ` (${sku})`;
      seen.add(sku); list.push(sku);
    }
    if (list.length) out.L[layer === 'chair_rail' ? 'chair' : layer === 'panel_mould' ? 'panel' : layer === 'accessories' ? 'acc' : layer] = list;
  }
  styles.push(out);
}
// Each style's own look first (Ayden 2026-12-18: "you sent all identical picks pretty much"): White River's lists share
// most built-ups between collections, so the pieces are ordered by how much they are the style's own: listed by this
// style alone, carved (Mon Reale, Ornamentally Embossed) or plain (Traditional, Contemporary) as the style is, named
// for it; then the priciest. And no two styles start on the same piece in a layer.
const CARVE = { monreale: 1, embossed: 1, traditional: -1, contemporary: -1, classical: 0 }, NAMED = { traditional: /traditional/i, contemporary: /contemporary|fretted|modern|square/i, embossed: /embossed|bead and barrel|coin/i };
const ornIn = k => !!(parts[k] && (parts[k][5] && typeof parts[k][5] === 'string' || (lcd[k] || []).some(q => parts[q] && typeof parts[q][5] === 'string' && parts[q][5])));
const taken = {};
for (const st of styles) {
  const name = Object.keys(STYLE_IDS).find(n => STYLE_IDS[n] === st.id);
  for (const [layer, list] of Object.entries(st.L)) {
    const price = k => (parts[k] || [])[3] || 0;
    const score = k => ((owners[k] || new Set()).size === 1 && owners[k].has(name) ? 4 : 0) + (CARVE[st.id] === 1 && ornIn(k) || CARVE[st.id] === -1 && !ornIn(k) ? 2 : 0) + (NAMED[st.id] && parts[k] && NAMED[st.id].test(parts[k][0]) ? 1 : 0)
      - (st.id === 'contemporary' && parts[k] && /traditional/i.test(parts[k][0]) ? 2 : 0) + (layer === 'crown' && st.id !== 'contemporary' && lcd[k] ? 5 : 0)
      - (parts[k] && (parts[k][4] === 'board' || parts[k][4] === 'block' || /pediment|mantel|header|top cap/i.test(parts[k][0]) && layer !== 'crown') ? 20 : 0)
      - (layer === 'crown' && parts[k] && parts[k][1] > 14 ? (st.id === 'classical' ? 2 : 6) : 0) + (st.id === 'classical' && parts[k] && /9' Ceiling/i.test(parts[k][0]) ? 3 : 0);
    list.sort((a, b) => score(b) - score(a) || price(b) - price(a));
    const t = (taken[layer] = taken[layer] || new Set()), i = list.findIndex(k => !t.has(k));
    if (i > 0) list.unshift(list.splice(i, 1)[0]);
    if (list[0]) t.add(list[0]);
    st.L[layer] = list.slice(0, PER);
  }
}
// pieces with no size can't be drawn: left out, and the built-ups keep only pieces that are known
for (const [k, p] of Object.entries(parts)) if (!(p[1] > 0)) delete parts[k];
for (const st of styles) for (const k of Object.keys(st.L)) st.L[k] = st.L[k].filter(s => parts[s]);
for (const [k, v] of Object.entries(lcd)) lcd[k] = v.filter(s => parts[s]);
const js = `/* White River room styles (0.64.570), made by tools/wr-trim-styles.mjs from the shop PC's list of whiteriver.com's
   coordinated collections (2026-12-18). Don't edit by hand: run the tool again.
   WR_PARTS: sku -> [name, face height (their W), thickness (their D), price a foot (90% of list), outline family, carving].
   WR_ROOM_STYLES: each style's layers, priciest (fanciest) first. WR_LCD: a built-up detail -> its pieces, bottom to top. */
const WR_PARTS = ${JSON.stringify(parts)};
const WR_LCD = ${JSON.stringify(lcd)};
const WR_ROOM_STYLES = ${JSON.stringify(styles)};
`;
fs.writeFileSync(path.join(here, '../js/wrstyles.js'), js);
console.log(`wrote js/wrstyles.js: ${styles.length} styles, ${Object.keys(parts).length} pieces, ${Object.keys(lcd).length} built-ups, ${(js.length / 1024).toFixed(1)} KB`);
