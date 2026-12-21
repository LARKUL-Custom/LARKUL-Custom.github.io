// Mozaik hoods rebuilt so they resize (0.64.261, Ayden 2026-12-07: "I really need the mozaik hoods to be rebuilt in our
// program like identical to how they are, i cant adjust them right now"). Six of Ayden's Mozaik hoods were saved with
// parts at one size: no formula on their place, length or angle. Made wider, taller or deeper they broke: Square hood new
// style's face frame ran past the hood with its stiles on top of each other, the three Charlies' taper front stayed put
// while the sides grew, and the microwave hoods' fronts stood off the sides. Their own settings (bottom band height,
// how far the front tapers in) changed nothing either, because those parts never read them.
// Each of those parts gets formulas here, written in Mozaik's own formula language so mozprod.js works them out like any
// other Mozaik part. At the library size every part comes out where Mozaik had it (checked to 0.01 mm), so the hoods look
// and cut the same; at any other size or setting the parts follow. Square hood new style also gets a face you can lay
// out (Face tab): how many panels across, stile and rail widths.
// Mozaik works + - * / strictly left to right, so every product here is in brackets.
'use strict';

// 'expr' or [saved, 'expr']: a part's field. a: [a1, a2, a3] (null = keep). sh: { point: [x, y] }. ops: { op: { field } }.
// clear: drop the part's operations (non-machined outline guides that only fit the saved size).
const HOOD_TAPER_ANG = '(atan(hoodtaperin/(h-hoodapronh)))';
const HOOD_TAPER_LEN = '(sqrt((hoodtaperin*hoodtaperin)+((h-hoodapronh)*(h-hoodapronh))))';
// Square hood new style's face: n panels between stiles sw wide, rails rw high, the frame stopping fg under the top.
const SQ_OPEN = '((w-((hoodpanels+1)*hoodstilew))/hoodpanels)';
const sqCS = i => ({ q: `0 | If hoodpanels > ${i} Then Quan= 1`, l: 'h-hoodframegap-(2*hoodrailw)', w: 'hoodstilew', x: `hoodstilew+(${i}*${SQ_OPEN})+(${i}*hoodstilew)`, z: 'hoodrailw', clear: true });
const sqPanel = i => ({ q: `0 | If hoodpanels > ${i} Then Quan= 1`, l: 'h-hoodframegap-(2*hoodrailw)+3.6677', w: `${SQ_OPEN}+3.6675`, x: `hoodstilew+(${i + 1}*${SQ_OPEN})+(${i}*hoodstilew)+1.8339`, z: 'hoodrailw-1.83388' });
const HOOD_REBUILD = {
  'moz-hood-square-hood-new-style': {
    prm: { HoodPanels: 3, HoodStileW: 69.85, HoodRailW: 69.85, HoodFrameGap: 25.5 },
    parts: {
      0: sqCS(1), 1: sqCS(2),
      2: { l: 'h-hoodframegap', w: 'hoodstilew', x: 'hoodstilew', clear: true },
      3: { l: 'h-hoodframegap', w: 'hoodstilew', x: 'w', clear: true },
      4: { l: 'w-(2*hoodstilew)', w: 'hoodrailw', x: 'hoodstilew', clear: true },
      5: { l: 'w-(2*hoodstilew)', w: 'hoodrailw', x: 'hoodstilew', z: 'h-hoodframegap-hoodrailw', clear: true },
      6: sqPanel(2), 7: sqPanel(0), 8: sqPanel(1),
      9: { l: 'w-37.9982', x: 'w-18.9991' }, 10: { l: 'w-37.9982', x: 'w-18.9991', z: 'h-76.2' },
      11: { l: 'w-37.9982', x: 'w-18.9991', z: 'h+0.05' }, 12: { l: 'w-37.9982', x: 'w-18.9991', y: 'd-101.6', z: 'h+0.05' },
      13: { l: 'w-37.998', x: 'w-18.9991', z: 'h-19.05' }, 14: { l: 'w-37.998', x: 'w-18.999' },
      15: { l: 'w-25.2982' },
      16: { l: 'h', w: 'd', y: 'd' }, 17: { l: 'h', w: 'd', x: 'w' },
    },
    // Up to 6 panels across: center stiles 3 to 5 and panels 4 to 6 (none at the library's 3).
    add: [[0, sqCS(3)], [0, sqCS(4)], [0, sqCS(5)], [7, sqPanel(3)], [7, sqPanel(4)], [7, sqPanel(5)]],
  },
  'moz-hood-charlie-2-piece-larkul': {
    parts: {
      6: { l: 'h', w: 'd', y: 'd', sh: { 1: ['partl', null], 2: ['partl', 'partw-hoodtaperin'], 3: ['hoodapronh', 'partw'], 4: [null, 'partw'] } },
      13: { l: 'h', w: 'd', x: 'w', sh: { 1: ['hoodapronh', null], 2: ['partl', 'hoodtaperin'], 3: ['partl', 'partw'], 4: [null, 'partw'] } },
      7: { l: 'hoodapronh', w: 'w', x: 'w' },
      8: { l: HOOD_TAPER_LEN, w: 'w', x: 'w', y: `partth*(cos${HOOD_TAPER_ANG})`, z: `hoodapronh-(partth*(sin${HOOD_TAPER_ANG}))`, a: [null, null, `360-${HOOD_TAPER_ANG}`] },
      9: { l: 'w-63.3982', x: 'w-31.699', y: 'hoodtaperin+25.4', w: 'd-hoodtaperin-25.4', z: 'h' },
      10: { ops: { 1: { len: 'd-hoodtaperin-25.4' } } },
      11: { ops: { 1: { y: 'hoodtaperin+25.4-door.th-3', len: 'd-hoodtaperin-25.4' } } },
      12: { w: 'd-18.9992' },
      14: { w: 'w-63.3982', x: 'w-31.6992' },
    },
  },
  'moz-hood-charlie-2-tone': {
    parts: {
      16: { l: 'w-25.2984', x: 'w-12.6491', y: 'hoodtaperin+12.7531' },
      17: { l: 'w-25.2984', x: 'w-12.6491', y: 'd-101.6' },
      18: { l: 'w-25.2984' },
      19: { w: 'd', y: 'd', sh: { 1: ['partl', null], 2: ['partl', 'partw-hoodtaperin'], 3: [null, 'partw'] }, ops: { 2: { y: 'partw-hoodtaperin-12.7531' } } },
      20: { w: 'd', x: 'w', sh: { 1: ['partl', 'hoodtaperin'], 2: ['partl', 'partw'], 3: [null, 'partw'] }, ops: { 1: { y: 'partw-9.3725' }, 2: { y: 'hoodtaperin+12.7544' }, 3: { y: 'partw-101.6' } } },
      21: { w: 'w-25.2983', x: 'w-12.6491' },
      22: { l: `${HOOD_TAPER_LEN}`, w: 'w', a: [null, null, `360-${HOOD_TAPER_ANG}`], clear: true },
    },
  },
  'moz-hood-charlie-solid-colors': {
    parts: {
      6: { l: 'w-24.2316', x: 'w-12.1158', y: 'hoodtaperin+14.9182' },
      7: { l: 'w-24.2316', x: 'w-12.1158', y: 'd-101.6' },
      8: { l: 'w-24.2316', ops: { 1: { x: 'partl', y: 'partw-9.3726', len: 'partl' } } },
      9: { l: 'h', w: 'd', y: 'd', sh: { 2: ['h', null], 3: [null, 'partw'], 4: [null, 'partw'] }, ops: { 3: { y: 'partw-hoodtaperin-14.917' } } },
      10: { l: 'h', w: 'd', x: 'w', sh: { 2: ['h', null], 3: [null, 'partw'], 4: [null, 'partw'] }, ops: { 0: { y: 'partw-9.4392' }, 3: { y: 'hoodtaperin+14.92' }, 4: { y: 'partw-101.6' } } },
      11: { w: 'w-24.2316', x: 'w-12.1158' },
      12: { l: `${HOOD_TAPER_LEN}`, w: 'w', z: 'hoodapronh', a: [null, null, `360-${HOOD_TAPER_ANG}`] },
      13: { l: 'hoodapronh', w: 'w+0.1', x: 'w+0.1' },
    },
  },
  // The front stands at the angle from the bottom band up to where the taper starts under the top panel.
  'moz-hood-microwave-hood': {
    parts: {
      1: { a: ['270+(atan((d-hoodtopd+22.225)/(h-hoodtaperstarttop-hoodapronh)))+0.1235', null, null] },
      4: { y: 'd-101.6' },
      7: { l: 'h', w: 'd', y: 'd', sh: { 5: [null, 'partw'], 6: [null, 'partw'] }, ops: { 3: { y: 'hoodtopd-18.97' } } },
      8: { l: 'h', w: 'd', x: 'w', sh: { 5: ['h', 'partw'], 6: [null, 'partw'] }, ops: { 1: { y: 'partw-microwaved' }, 2: { y: 'partw-9.3726' }, 3: { y: 'partw-hoodtopd+18.9738' }, 4: { y: 'partw-101.6' } } },
    },
  },
  'moz-hood-microwave-full-angle': {
    parts: {
      0: { y: '(d-hoodtopd)-3.175', z: 'h-6.35', a: ['270+(atan((d-hoodtopd)/h))+0.1904', null, null] },
      1: { y: '(d-hoodtopd)-3.175-((h-(19.375*TOMM)-3.175)*(0.12503*(((d-hoodtopd)/h)/0.1194)))', a: ['270+(atan((d-hoodtopd)/h))+0.1904', null, null] },
      5: { l: 'h', w: 'd', y: 'd', sh: { 3: ['h', null], 5: [null, 'partw'], 6: [null, 'partw'] } },
      6: { l: 'h', w: 'd', x: 'w', sh: { 3: ['h', 'partw-(13.5*TOMM)'], 4: [null, 'partw-(13.5*TOMM)'], 5: [null, 'partw'], 6: [null, 'partw'] }, ops: { 0: { y: 'partw-microwaved' }, 1: { y: 'partw-9.3726' } } },
    },
  },
};
// A field gets its formula; the saved number stays as what is used if the formula cannot be worked out.
const hrbF = (v, e) => (e === null || e === undefined ? v : [Array.isArray(v) ? v[0] : v, e]);
function hoodRebuildDef(d) {
  const R = HOOD_REBUILD[d && d.key]; if (!R || d.rebuilt) return d;
  const patch = (q, o) => {
    ['l', 'w', 'x', 'y', 'z', 'q'].forEach(k => { if (o[k] !== undefined) q[k] = hrbF(q[k], o[k]); });
    if (o.a) q.a = q.a.map((v, i) => hrbF(v, o.a[i]));
    if (o.sh) Object.entries(o.sh).forEach(([j, [x, y]]) => { const s = q.sh.p[+j]; if (!s) return; s.x = hrbF(s.x, x); s.y = hrbF(s.y, y); });
    if (o.clear) q.ops = [];
    if (o.ops) Object.entries(o.ops).forEach(([j, f]) => { const op = q.ops[+j]; if (op) Object.entries(f).forEach(([k, e]) => { op[k] = hrbF(op[k], e); }); });
  };
  // New parts are copies of a part (its type, turn, material), set with their own formulas, added at the end.
  const add = (R.add || []).map(([from, o]) => { const q = JSON.parse(JSON.stringify(d.parts[from])); patch(q, o); return q; });
  Object.entries(R.parts || {}).forEach(([i, o]) => { const q = d.parts[+i]; if (q) patch(q, o); });
  d.parts.push(...add);
  if (R.prm) d.prm = { ...d.prm, ...R.prm };
  d.rebuilt = true; return d;
}
if (typeof MOZ_LIB !== 'undefined') MOZ_LIB.items.forEach(hoodRebuildDef);
