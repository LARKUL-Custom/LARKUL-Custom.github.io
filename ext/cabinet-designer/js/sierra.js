/* ---------- Sierra stocking collection (0.64.690) ----------
   Ayden 2026-12-23: "i want to add a ton of textures from my sierra partners ... so i get the textures and material",
   "we can reorganize the material library", "I have a whole sample box", "all are 4x8".
   The 53 colors on the lid of his Sierra Forest Products sample box ("Sierra Decorative Panel Stocking Collection",
   tiers 1-4), each a 3/4 TFL sheet 49 x 97 (Sierra's 4x8) with its picture, and a finish to pick it by.
   - Pictures: Arauco Prism colors from Arauco's full 4x8 sheet pictures (true size, ~43.7 in tile); Uniboard
     colors from Uniboard's own full 4x8 sheet pictures (digitalbox.uniboard.com, 100 dpi, ~43.7 in tile; Sierra's
     pictures of them were most of a sheet shrunk, not 12 in, so 0.64.690 drew them ~4x too small); Stevenswood 592, 596, W51 and G86
     from Sierra's full 4x8 sheet pictures of them (2000 x ~1000 px, ~44 in tile), the other six Stevenswood from
     Stevenswood's own full-sheet pictures (stevens-wood.com product pages, 700 x 1440 px, ~42 in tile); SpecLam from Sierra's 12 x 12 in swatch pictures (2000 px = 12 in, checked against the Arauco WF467
     sheet), made seamless. WF467 Pelee Island Pear keeps the picture added in 0.64.332.
   - Prices: Sierra shows only price tiers (1 to 4 dots), no dollars, and dealers don't post TFL prices. Ayden: Pelee
     Island Pear (tier 1) "is like $80 a sheet", and "k24 dalia ... is 93 a sheet" (tier 3, the one real price, SIERRA_SAID).
     Tier 3 is $93, tier 2 $87 and tier 4 $100 (about $6.50 a tier from those two). Every one but K24 is marked
     costGuess, so the Materials page says "Set its cost" until a real price is typed.
   - They go into the shop library once (flag sierraStock1), so every job gets them like any saved item; deleting one
     keeps it gone. A material the shop already has under the same color code (or Pelee Island Pear, spelled either way)
     is skipped, so nothing is listed twice.
   - Library: group Melamine, line (m.sub) "Sierra · <maker>", so the Materials page folds them by maker under Melamine. */
'use strict';
/* Prices Ayden gave for one color (the rest are tier estimates). */
const SIERRA_SAID = { K24: 93 };
const SIERRA_STOCK = [ // [code, color, texture, maker, tier, est. $/sheet, color, picture, picture inches, grain, Sierra item]
  ["SF233", "Fossil", "Velvet", "Arauco Prism", 1, 80, "#747064", "textures/Melamine/Sierra/Arauco Prism/SF233 Fossil.jpg", 43.7, 0, "SF233VEARA"],
  ["SF255", "Willow", "Velvet", "Arauco Prism", 1, 80, "#ece5d5", "textures/Melamine/Sierra/Arauco Prism/SF255 Willow.jpg", 43.7, 0, "SF255VEARA"],
  ["WF375", "Diva", "Madera", "Arauco Prism", 1, 80, "#d7dac8", "textures/Melamine/Sierra/Arauco Prism/WF375 Diva.jpg", 43.7, 1, "WF375MAARA"],
  ["WF447", "Toasted Oak", "Boreal", "Arauco Prism", 1, 80, "#978c78", "textures/Melamine/Sierra/Arauco Prism/WF447 Toasted Oak.jpg", 43.7, 1, "WF447BOARA"],
  ["WF452", "Karuna Ash", "Velvet", "Arauco Prism", 1, 80, "#91754a", "textures/Melamine/Sierra/Arauco Prism/WF452 Karuna Ash.jpg", 43.7, 0, "WF452VEARA"],
  ["WF467", "Pelee Island Pear", "Boreal", "Arauco Prism", 1, 80, "#ae8d69", "textures/Melamine/Laminate/Pelee Island Pear.jpg", 43.4, 1, "WF467BOARA"],
  ["K21", "Canvas", "Calico", "Uniboard", 1, 80, "#dbe0d9", "textures/Melamine/Sierra/Uniboard/K21 Canvas.jpg", 43.7, 0, "K21CAUNI"],
  ["K99", "Otter Grey", "Calico", "Uniboard", 1, 80, "#66685b", "textures/Melamine/Sierra/Uniboard/K99 Otter Grey.jpg", 43.7, 0, "K99CAUNI"],
  ["S411", "Oxford White", "Timberline", "SpecLam", 1, 80, "#fefcf7", "textures/Melamine/Sierra/SpecLam/S411 Oxford White.jpg", 11.0, 1, "S411TISPE"],
  ["S405", "Black", "Timberline", "SpecLam", 1, 80, "#191512", "textures/Melamine/Sierra/SpecLam/S405 Black.jpg", 11.0, 1, "S405TISPE"],
  ["WF397", "Stromboli", "Boreal", "Arauco Prism", 2, 87, "#776c57", "textures/Melamine/Sierra/Arauco Prism/WF397 Stromboli.jpg", 43.7, 1, "WF397BOARA"],
  ["SF252", "Quarry", "Velvet", "Arauco Prism", 2, 87, "#cbc6c0", "textures/Melamine/Sierra/Arauco Prism/SF252 Quarry.jpg", 43.7, 0, "SF252VEARA"],
  ["WF442", "Chique", "Velvet", "Arauco Prism", 2, 87, "#796444", "textures/Melamine/Sierra/Arauco Prism/WF442 Chique.jpg", 43.7, 0, "WF442VEARA"],
  ["WF448", "Seared Oak", "Boreal", "Arauco Prism", 2, 87, "#413a2e", "textures/Melamine/Sierra/Arauco Prism/WF448 Seared Oak.jpg", 43.7, 1, "WF448BOARA"],
  ["WF449", "Sarek Ash", "Velvet", "Arauco Prism", 2, 87, "#afaf8f", "textures/Melamine/Sierra/Arauco Prism/WF449 Sarek Ash.jpg", 43.7, 0, "WF449VEARA"],
  ["WF451", "Narvik Ash", "Velvet", "Arauco Prism", 2, 87, "#dfcfa4", "textures/Melamine/Sierra/Arauco Prism/WF451 Narvik Ash.jpg", 43.7, 0, "WF451VEARA"],
  ["WF456", "Enigma", "Boreal", "Arauco Prism", 2, 87, "#8c8e88", "textures/Melamine/Sierra/Arauco Prism/WF456 Enigma.jpg", 43.7, 1, "WF456BOARA"],
  ["WF458", "Presten Ash", "Velvet", "Arauco Prism", 2, 87, "#8b8372", "textures/Melamine/Sierra/Arauco Prism/WF458 Presten Ash.jpg", 43.7, 0, "WF458VEARA"],
  ["WF464", "Urban", "Boreal", "Arauco Prism", 2, 87, "#d5ccc2", "textures/Melamine/Sierra/Arauco Prism/WF464 Urban.jpg", 43.7, 1, "WF464BOARA"],
  ["K89", "Cosmos", "Omnia", "Uniboard", 2, 87, "#a09273", "textures/Melamine/Sierra/Uniboard/K89 Cosmos.jpg", 43.7, 1, "K89OMUNI"],
  ["K91", "Chicory", "Omnia", "Uniboard", 2, 87, "#968662", "textures/Melamine/Sierra/Uniboard/K91 Chicory.jpg", 43.7, 1, "K91OMUNI"],
  ["K93", "Anise", "Omnia", "Uniboard", 2, 87, "#3a3830", "textures/Melamine/Sierra/Uniboard/K93 Anise.jpg", 43.7, 1, "K93OMUNI"],
  ["L05", "Natura", "Omnia", "Uniboard", 2, 87, "#b69d6f", "textures/Melamine/Sierra/Uniboard/L05 Natura.jpg", 43.7, 1, "L05OMUNI"],
  ["L10", "Flux", "Omnia", "Uniboard", 2, 87, "#887d63", "textures/Melamine/Sierra/Uniboard/L10 Flux.jpg", 43.7, 1, "L10OMUNI"],
  ["L14", "Sepia", "Omnia", "Uniboard", 2, 87, "#67533c", "textures/Melamine/Sierra/Uniboard/L14 Sepia.jpg", 43.7, 1, "L14OMUNI"],
  ["L15", "Obscura", "Omnia", "Uniboard", 2, 87, "#514534", "textures/Melamine/Sierra/Uniboard/L15 Obscura.jpg", 43.7, 1, "L15OMUNI"],
  ["L12", "Legend", "Omnia", "Uniboard", 2, 87, "#c2b591", "textures/Melamine/Sierra/Uniboard/L12 Legend.jpg", 43.7, 1, "L12OMUNI"],
  ["L22", "Enchanted", "Omnia", "Uniboard", 2, 87, "#8c7b59", "textures/Melamine/Sierra/Uniboard/L22 Enchanted.jpg", 43.7, 1, "L22OMUNI"],
  ["H56", "Chill", "Aura", "Uniboard", 2, 87, "#d6d7cb", "textures/Melamine/Sierra/Uniboard/H56 Chill.jpg", 43.7, 1, "H56AUUNI"],
  ["G20", "Sheer Linen", "Calico", "Uniboard", 2, 87, "#bbbbaf", "textures/Melamine/Sierra/Uniboard/G20 Sheer Linen.jpg", 43.7, 0, "G20CAUNI"],
  ["K17", "Cassis", "Riviera Oak", "Uniboard", 3, 93, "#595548", "textures/Melamine/Sierra/Uniboard/K17 Cassis.jpg", 43.7, 1, "K17ROUNI"],
  ["K18", "Monaco", "Riviera Oak", "Uniboard", 3, 93, "#574d3f", "textures/Melamine/Sierra/Uniboard/K18 Monaco.jpg", 43.7, 1, "K18ROUNI"],
  ["K24", "Dalia", "Sequoia", "Uniboard", 3, 93, "#746044", "textures/Melamine/Sierra/Uniboard/K24 Dalia.jpg", 43.7, 1, "K24SEUNI"],
  ["888", "Nova Black", "Riviera Oak", "Uniboard", 3, 93, "#191813", "textures/Melamine/Sierra/Uniboard/888 Nova Black.jpg", 43.7, 1, "888ROUNI"],
  ["H58", "Storm", "Aura", "Uniboard", 3, 93, "#363630", "textures/Melamine/Sierra/Uniboard/H58 Storm.jpg", 43.7, 1, "H58AUUNI"],
  ["SP500", "Tybee Oak Natural", "Tundra", "SpecLam", 3, 93, "#d4b898", "textures/Melamine/Sierra/SpecLam/SP500 Tybee Oak Natural.jpg", 11.0, 1, "SP500TUSPE"],
  ["SP501", "Mystique", "SuperMatte", "SpecLam", 3, 93, "#4d565f", "textures/Melamine/Sierra/SpecLam/SP501 Mystique.jpg", 11.0, 0, "SP501SUSPE"],
  ["SP502", "Jade", "SuperMatte", "SpecLam", 3, 93, "#7e887f", "textures/Melamine/Sierra/SpecLam/SP502 Jade.jpg", 11.0, 0, "SP502SUSPE"],
  ["592", "Battle Creek Oak", "Timber", "Stevenswood", 3, 93, "#c8b89b", "textures/Melamine/Sierra/Stevenswood/592 Battle Creek Oak.jpg", 42.5, 1, "592VESTE"],
  ["596", "Morning Fog", "Artika", "Stevenswood", 3, 93, "#d5d4d0", "textures/Melamine/Sierra/Stevenswood/596 Morning Fog.jpg", 44.2, 1, "596ARSTE"],
  ["603", "Door Country Oak", "Timber", "Stevenswood", 3, 93, "#ac9872", "textures/Melamine/Sierra/Stevenswood/603 Door Country Oak.jpg", 42.5, 1, "603VESTE"],
  ["W51", "Richmond Cherry", "Artika", "Stevenswood", 3, 93, "#978269", "textures/Melamine/Sierra/Stevenswood/W51 Richmond Cherry.jpg", 43.8, 1, "W51ARSTE"],
  ["W66", "Dark Walnut", "Timber", "Stevenswood", 3, 93, "#7a5d4e", "textures/Melamine/Sierra/Stevenswood/W66 Dark Walnut.jpg", 43.7, 1, "W66VESTE"],
  ["W64", "Dahat Teak", "Artika", "Stevenswood", 3, 93, "#312b21", "textures/Melamine/Sierra/Stevenswood/W64 Dahat Teak.jpg", 42.5, 1, "W64ARSTE"],
  ["G86", "Grigio Notte", "Artika", "Stevenswood", 3, 93, "#393a3b", "textures/Melamine/Sierra/Stevenswood/G86 Grigio Notte.jpg", 43.7, 1, "G86ARSTE"],
  ["G88", "Natural Rustik", "Artika", "Stevenswood", 3, 93, "#c5b296", "textures/Melamine/Sierra/Stevenswood/G88 Natural Rustik.jpg", 42.5, 1, "G88ARSTE"],
  ["G92", "Drift Loud", "Artika", "Stevenswood", 3, 93, "#4d443c", "textures/Melamine/Sierra/Stevenswood/G92 Drift Loud.jpg", 42.5, 1, "G92ARSTE"],
  ["WC4", "Straight Noce", "Timber", "Stevenswood", 3, 93, "#8d6b4e", "textures/Melamine/Sierra/Stevenswood/WC4 Straight Noce.jpg", 42.5, 1, "WC4VESTE"],
  ["K61", "Silk", "Nobella", "Uniboard", 4, 100, "#9f9386", "textures/Melamine/Sierra/Uniboard/K61 Silk.jpg", 43.7, 1, "K61NOUNI"],
  ["K67", "Rumour", "Nobella", "Uniboard", 4, 100, "#9e8363", "textures/Melamine/Sierra/Uniboard/K67 Rumour.jpg", 43.7, 1, "K67NOUNI"],
  ["K62", "Feather White", "Nobella", "Uniboard", 4, 100, "#c5c1bd", "textures/Melamine/Sierra/Uniboard/K62 Feather White.jpg", 43.7, 1, "K62NOUNI"],
  ["K66", "Whisper", "Nobella", "Uniboard", 4, 100, "#ccbca5", "textures/Melamine/Sierra/Uniboard/K66 Whisper.jpg", 43.7, 1, "K66NOUNI"],
  ["K60", "Chiffon", "Nobella", "Uniboard", 4, 100, "#877864", "textures/Melamine/Sierra/Uniboard/K60 Chiffon.jpg", 43.7, 1, "K60NOUNI"]
];
const SIERRA_URL = 'https://www.sierrafp.com/catalog/products/decorative-panels';
function sierraMat(r) {
  const [code, name, tex, mk, tier, cost, color, pic, inch, grain, item] = r;
  return { id: 'm-sfp-' + code.toLowerCase(), name: `${code} ${name} (${tex}) 3/4 TFL`, kind: 'sheet', thick: 0.75, sheetW: 49, sheetL: 97,
    grain: !!grain, cost, costGuess: SIERRA_SAID[code] ? 0 : 1, color, texture: pic, procedural: null, texScale: inch, fin: 'pre', group: 'Melamine', sub: 'Sierra · ' + mk,
    supplier: 'Sierra', tier, item, note: `Sierra stocking collection tier ${tier}. Price is an estimate until you type yours.` };
}
// The ids of materials the library already has for a Sierra color (same code as a word, or Pelee/Peele Island Pear).
function sierraHave(mats, r) {
  const re = new RegExp('(^|[^a-z0-9])' + r[0].toLowerCase() + '($|[^a-z0-9])');
  return (mats || []).find(m => m && (m.id === 'm-sfp-' + r[0].toLowerCase() || re.test(String(m.name || '').toLowerCase())
    || r[0] === 'WF467' && /pee?le+ island pear/i.test(m.name || '')));
}
// Adds the collection to a job-shaped library once. Returns true when it added anything.
function sierraSeed(s) {
  if (!s || s.sierraStock1 || !Array.isArray(s.materials)) return false;
  s.sierraStock1 = 1;
  if (!Array.isArray(s.finishes)) s.finishes = [];
  let n = 0;
  SIERRA_STOCK.forEach(r => {
    let m = sierraHave(s.materials, r);
    if (!m) { m = sierraMat(r); s.materials.push(m); n++; }
    if (!s.finishes.some(f => f && (f.front === m.id || f.id === 'fin-sfp-' + r[0].toLowerCase())))
      { s.finishes.push({ id: 'fin-sfp-' + r[0].toLowerCase(), name: `${r[1]} ${r[0]} (Sierra ${r[3]})`, group: 'Melamine and laminate', front: m.id, panel: m.id, sheet: m.id, solid: m.id }); n++; }
  });
  if (Array.isArray(s.matGroupOrder) && !s.matGroupOrder.includes('Melamine')) s.matGroupOrder.push('Melamine');
  return n > 0;
}
