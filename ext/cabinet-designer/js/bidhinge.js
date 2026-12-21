/* ---------- Single door hinge sides on a bid import (0.64.205) ---------- */
// Ayden 2026-12-04: "the bid reader getting the wrong hinge direction". Every single door from a bid came in hinged on
// the shop default (left), or the library product's own side, whatever the reader said: the reader writes "hinged
// right" in the notes but nothing turned that into the door's hinge. Now, for each single door of a bid box:
//   1. the notes say it ("hinge right", "hinged on the left", "left hinged") -> that side;
//   2. else the plan rule, read off the Covered Bridge elevations (Indigo Design): the hinge goes on the side where the
//      run stops (a wall or open end, a tall, an appliance, a panel or filler), so the door opens toward the run and
//      the counter; two single doors side by side open apart, like a pair;
//   3. a box with a stop (or a run) on both sides hinges away from the nearest sink, range, cooktop or hood on its
//      wall, else toward the nearer end of its wall.
// Doors set by hand (a row hinge, the cabinet's own Single door hinge side), door pairs, side-by-side sections and
// corner boxes keep what they had. Pure functions on the room data, so tests run them without the app.

// 'L', 'R' or '' from words like "hinge right", "hinged on the left", "left-hinged", "LH door".
function bidHingeSays(notes) {
  const t = String(notes || '').toLowerCase();
  if (/\bhinge[sd]?\s+(?:on\s+)?(?:the\s+)?(?:left|right)\s+and\s+(?:the\s+)?(?:left|right)\b/.test(t)) return '';
  const got = new Set();
  const re = [/\bhinge[sd]?\s+(?:(?:on|at|to)\s+)?(?:the\s+)?(left|right)\b/g, /\b(left|right)[- ](?:hand[- ])?hinged?\b/g, /\b(lh|rh)\s+(?:door|hinge)/g];
  re.forEach(r => { let m; r.lastIndex = 0; while ((m = r.exec(t))) got.add(/^l/.test(m[1]) ? 'L' : 'R'); });
  return got.size === 1 ? [...got][0] : '';
}

const BIDH_STOP = /dish\s*washer|\bdw\b|fridge|refrig|freezer|oven|microwave|\bpanel\b|filler|\bpost\b|\bleg\b|column|shel(f|ves|ving)|wine|beverage/i;
const BIDH_WORK = /sink|\blav\b|range|cook\s*top|rangetop|\bhood\b/i;

// The hinge side ('L' or 'R') the plan rule gives a box with single doors, in a room { walls, cabinets, fixtures }.
function bidHingeRule(rm, c) {
  const w = (rm.walls || []).find(x => x.id === c.wall); if (!w) return '';
  const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1), side = c.side === -1 ? -1 : 1;
  const z0 = +c.elev || 0, z1 = z0 + (+c.h || 0), a0 = +c.off || 0, a1 = a0 + (+c.w || 0);
  const vOver = (e, h) => Math.min(z1, e + h) - Math.max(z0, e) > 3;
  const same = o => o.wall === c.wall && (o.side === -1 ? -1 : 1) === side;
  const cabs = (rm.cabinets || []).filter(o => o !== c && same(o) && vOver(+o.elev || 0, +o.h || 0));
  const fx = (rm.fixtures || []).filter(f => same(f) && /^(dw|fridge|oven|model|range|cooktop)$/.test(f.kind) && vOver(+f.elev || 0, +f.h || 0));
  const tall = o => o.cat === 'Tall', isRun = o => !o.made && !o.moz && !o.corner && tall(o) === tall(c) && !BIDH_STOP.test(`${o.name || ''} ${o.libId || ''}`);
  // What is right beside the low end (lo) and the high end (hi) along the wall: 'run' or 'stop'.
  const at = end => {
    const near = o => end === 'lo' ? Math.abs((+o.off || 0) + (+o.w || 0) - a0) <= 1.5 : Math.abs((+o.off || 0) - a1) <= 1.5;
    const ks = cabs.filter(near);
    if (ks.some(isRun)) return { s: 'run', single: ks.some(o => isRun(o) && bidHingeRows(o).length) };
    return { s: 'stop' };
  };
  const lo = at('lo'), hi = at('hi');
  let pick = '';
  if (lo.s !== hi.s) pick = lo.s === 'stop' ? 'lo' : 'hi';
  else if (lo.s === 'run' && lo.single !== hi.single) pick = lo.single ? 'hi' : 'lo';   // open apart from a single-door neighbour
  if (!pick) {
    // Away from the nearest sink, range, cooktop or hood on this wall (within 6 ft).
    const mid = (a0 + a1) / 2;
    const work = [...(rm.cabinets || []).filter(o => o !== c && same(o) && BIDH_WORK.test(`${o.name || ''} ${o.libId || ''}`)),
      ...(rm.fixtures || []).filter(f => same(f) && (f.kind === 'sink' || f.kind === 'range' || f.kind === 'cooktop' || f.kind === 'hood' || BIDH_WORK.test(f.name || '')) && f.kind !== 'window' && f.kind !== 'door' && f.kind !== 'opening')]
      .map(o => ({ o, d: ((+o.off || 0) + (+o.w || 0) / 2) - mid })).filter(x => Math.abs(x.d) > 0.5 && Math.abs(x.d) < 72).sort((p, q) => Math.abs(p.d) - Math.abs(q.d))[0];
    if (work) pick = work.d > 0 ? 'lo' : 'hi';
    else pick = a0 <= L - a1 ? 'lo' : 'hi';
  }
  // On the wall's own side (1) the low end is the left as you face the door; on the far side (-1) it is the right.
  return (pick === 'lo') === (side === 1) ? 'L' : 'R';
}

// The box's single door rows that have no hinge side yet (side-by-side sections are left to their own rule).
function bidHingeRows(c) {
  return (Array.isArray(c.rows) ? c.rows : []).filter(r => r && (r.type || 'door') === 'door' && (r.count | 0) <= 1 && !Array.isArray(r.cols));
}

// Sets the hinge side on the single doors of every bid box. Returns { said, rule } counts.
function bidHinges(rooms, done) {
  const n = { said: 0, rule: 0 };
  for (const rm of rooms || []) for (const c of rm.cabinets || []) {
    if (!bidCabOf(c) || c.moz || c.made || c.corner || /blind|corner|susan/i.test(`${c.libId || ''} ${c.name || ''}`)) continue;
    if (c.params && (c.params.hingeSide === 'L' || c.params.hingeSide === 'R')) continue;
    const rows = bidHingeRows(c).filter(r => r.hinge !== 'L' && r.hinge !== 'R'); if (!rows.length) continue;
    // 0.64.317 (Ayden 2026-12-09, Covered Bridge appliance garage): a lift-up door hangs from its top (hinge 'T').
    if (/lift[- ]?up|flip[- ]?up|swing[s]?[- ]up|top[- ]hinged|\blift\b/i.test(c.notes || '')) { rows.forEach(r => { r.hinge = 'T'; }); n.lift = (n.lift || 0) + 1; continue; }
    if (/tambour|roll[- ]?up/i.test(c.notes || '')) continue;
    const said = bidHingeSays(c.notes), side = said || bidHingeRule(rm, c); if (!side) continue;
    rows.forEach(r => { r.hinge = side; });
    n[said ? 'said' : 'rule']++;
  }
  if (done && (n.said || n.rule)) (done.options = done.options || []).push(`hinge sides set on ${n.said + n.rule} single-door cabinet${n.said + n.rule === 1 ? '' : 's'} (${n.said} from the bid's notes, ${n.rule} by the plan rule)`);
  return n;
}

if (typeof module !== 'undefined') module.exports = { bidHingeSays, bidHingeRule, bidHingeRows, bidHinges };
