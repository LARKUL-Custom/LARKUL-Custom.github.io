/* ---------- Knobs or pulls on a bid import (0.64.319) ---------- */
// Ayden 2026-12-09 (Covered Bridge): "it has an issue choosing between knobs and pulls", "a lot of these have knobs in the
// plans and handles on our drawing", "across the whole job as well". Every bid box came in with the door template's bar
// pull on every front, whatever the plans drew. On the plans a knob is a small circle, a bar pull a line, and the hardware
// legend names each (knob, cup/bin pull, bail pull, latch). The reader now writes what each box's fronts get in its notes
// (rules 4.13): "doors: knob", "drawers: 2 knobs", "drawers: cup pull", "knobs" (every front). Here that becomes each
// row's own pull or knob (hwPull, a hardware id) and how many on each front (pullN), so the drawing, the 3D, the drilling,
// the hardware list and the price all follow the plans. A bar pull leaves the template's pull unless that is a knob.
// Pure functions on the room data and the hardware list, so tests run them without the app.
const BID_PULL_KW = 'u[\\s-]?notch|finger\\s*notch|notch|knob|cup\\s*pull|bin\\s*pull|bail\\s*pull|bar\\s*pull|pull(?![\\s-]?outs?)|handle|latch';
const BID_PULL_N = { one: 1, two: 2, three: 3, pair: 2 };
const bidPullKind = w => /notch/.test(w) ? 'notch' : /knob/.test(w) ? 'knob' : /cup|bin/.test(w) ? 'cup' : /bail/.test(w) ? 'bail' : /latch/.test(w) ? 'latch' : 'bar';
// What the notes give a box's doors and its drawers: { door: { kind, n }, drawer: { kind, n } } (either may be missing).
function bidPullSays(notes) {
  const t = String(notes || '').toLowerCase().replace(/[‐-―]/g, '-'), out = {};
  const num = v => +v || BID_PULL_N[v] || 1;
  for (const [k, words] of [['door', 'doors?'], ['drawer', 'drawers?|drawer fronts?']]) {
    const a = t.match(new RegExp(`\\b(?:${words})\\s*[:=-]\\s*(?:(\\d|one|two|three|pair of)\\s+)?(${BID_PULL_KW})`));
    const b = t.match(new RegExp(`\\b(?:(\\d|one|two|three|pair of)\\s+)?(${BID_PULL_KW})(?:e?s)?\\s+(?:on|per|for)\\s+(?:the\\s+|each\\s+|every\\s+)?(?:${words})\\b`));
    const m = a || b; if (m) out[k] = { kind: bidPullKind(m[2]), n: num(String(m[1] || '').replace(/ of$/, '')) };
  }
  if (!out.door && !out.drawer) {
    // One word for every front ("knobs", "2 knobs", "bar pulls H3").
    const m = t.match(new RegExp(`\\b(?:(\\d|one|two|three)\\s+)?(${BID_PULL_KW})`));
    if (m) { const kind = bidPullKind(m[2]), n = num(m[1]); out.door = { kind, n: 1 }; out.drawer = { kind, n }; }
  }
  return out;
}
const BID_PULL_FIN = [[/brass|gold/, '#b08d4f', 'brass'], [/black/, '#232427', 'matte black'], [/nickel|chrome|stainless|silver/, '#c9c9c4', 'nickel'], [/bronze/, '#4a3b2c', 'bronze']];
const BID_PULL_NEW = {
  knob: { name: 'Round knob 32 mm', ccMM: 0, lengthMM: 32 },
  cup: { name: 'Cup pull 3" (76 mm)', ccMM: 76, lengthMM: 90 },
  bail: { name: 'Bail pull 3" (76 mm)', ccMM: 76, lengthMM: 90 },
  latch: { name: 'Cupboard latch', ccMM: 0, lengthMM: 45 },
  // 0.64.324: a U finger notch cut into the front (Covered Bridge pantry drawers); same as the shop's hw-notch.
  notch: { name: 'U finger notch 3" (cut in the front)', ccMM: 0, lengthMM: 76, notchMM: 44, holeDiaMM: 0, cost: 0, notch: true },
};
const bidPullIs = (h, kind) => !!h && h.kind === 'pull' && (kind === 'notch' ? !!h.notch : !h.notch) && (kind === 'notch' ? true : kind === 'knob' ? !+h.ccMM && !/latch/i.test(h.name || '')
  : kind === 'latch' ? /latch/i.test(h.name || '') : kind === 'cup' ? /cup|bin/i.test(h.name || '') : kind === 'bail' ? /bail/i.test(h.name || '')
    : +h.ccMM > 0 && !/cup|bin|bail/i.test(h.name || ''));
// The job's hardware for that kind (its finish when the notes name one), added to the list when there is none.
// hardware = S.hardware; notes = the box's notes. Returns the hardware id.
function bidPullHw(hardware, kind, notes) {
  const t = String(notes || '').toLowerCase(), fin = BID_PULL_FIN.find(([re]) => re.test(t));
  const all = hardware.filter(h => bidPullIs(h, kind));
  const pick = (fin && all.find(h => fin[0].test(String(h.name || '').toLowerCase()) || String(h.finish || '').toLowerCase() === fin[1])) || (!fin && all[0]);
  if (pick) return pick.id;
  const d = BID_PULL_NEW[kind] || BID_PULL_NEW.knob, id = `hw-bid-${kind}${fin ? '-' + fin[2].replace(/\W+/g, '') : ''}`;
  if (!hardware.some(h => h.id === id)) hardware.push(d.notch ? { id, kind: 'pull', cost: 0, name: d.name, ccMM: 0, lengthMM: d.lengthMM, notchMM: d.notchMM, holeDiaMM: 0, finish: '#34302b', notch: true, fromBid: true }
    : { id, kind: 'pull', cost: 5, name: `${d.name}${fin ? ', ' + fin[2] : ''}`, ccMM: d.ccMM, lengthMM: d.lengthMM, holeDiaMM: 5, finish: fin ? fin[1] : '#b08d4f', fromBid: true });
  return id;
}
// Every opening of a row: the row, or its side-by-side columns' leaves.
function bidPullLeaves(r) {
  if (!Array.isArray(r.cols)) return [r];
  return r.cols.flatMap(col => Array.isArray(col.rows) && col.rows.length > 1 ? col.rows : [col]);
}
// Sets each bid box's door and drawer pulls from its notes. dflt(c, 'door'|'drawer') = the hardware the box would get
// without a pick (the cabinet's or template's). Returns the number of boxes changed.
function bidPulls(rooms, hardware, dflt) {
  let n = 0;
  for (const rm of rooms || []) for (const c of rm.cabinets || []) {
    if (!bidCabOf(c) || !Array.isArray(c.rows) || !c.rows.length) continue;
    const say = bidPullSays(c.notes); if (!say.door && !say.drawer) continue;
    let hit = false;
    c.rows.forEach(r => bidPullLeaves(r).forEach(lf => {
      const type = lf.type || 'door', s = type === 'door' ? say.door : type === 'drawer' ? say.drawer : null; if (!s || lf.hwPull) return;
      const cur = dflt ? dflt(c, type) : null;
      // A bar pull: the box keeps its own pull when that already is one.
      if (!(s.kind === 'bar' && bidPullIs(cur, 'bar'))) lf.hwPull = bidPullHw(hardware, s.kind, c.notes);
      if (s.n > 1 && (type === 'drawer' || lf.hinge === 'T')) lf.pullN = Math.min(3, s.n);
      hit = true;
    }));
    if (hit) n++;
  }
  return n;
}
if (typeof module !== 'undefined') module.exports = { bidPullSays, bidPullHw, bidPulls, bidPullIs };
