/* Cabinet Designer: interior splits and picking interior parts, like Mozaik's interior editor (0.63.74).
 * Ayden 2026-11-25: "in mozaik i can select every part in the interior or split openings and add parts, when parts are
 * selected you can change them to other types or just remove them".
 *
 * An opening behind a door or open row can be split inside, apart from the face:
 *   row.inner = { dir: 'h' | 'v', parts: [{ s?, k?, inner? }, ...], types?: ['fixed' | 'adj', ...] }
 * 'h' stacks its parts top to bottom with a fixed shelf between each (types[j] 'adj' makes that one an adjustable shelf
 * at that height); 'v' puts them side by side, left to right, with a partition between each. s is a part's height or
 * width inside (blank = shares what is left), k its adjustable shelf count (blank = follows its height like a
 * side-by-side face section), inner a split inside it. Keys: "row/part/part..." ("2/0/1").
 * Interior parts are picked with keys: adj|<opening>|<j> (adjustable shelf j from the bottom), bd|<node>|<j> (the split
 * part under/right of part j), stop|<row> (fixed shelf or stretcher under a row), cs|<cell>|<j> (shelf in a face
 * section), ins|<k> (insert), div (vertical divider).
 */

/* ---------- Model ---------- */
const IN_SEP = '/';
// A row whose inside can be split: a plain door or open row (not side by side, not a microwave opening).
function inRowOK(c, r) {
  // 0.64.657: also the drawer row leading fronts that open with a waste bin or pull-out (the space behind them all).
  const lnk = !!r && r.type === 'drawer' && !!r.link && (c.inserts || []).some(it => it && it.link === r.link && LINK_INS.includes(it.type));
  return !!r && (r.type === 'door' || r.type === 'open' || lnk) && !rowCols(c, r) && !r.mw && !faceFrame(c) && !angledCorner(c) && !blindCorner(c) && !hasCabShape(c) && !(cabTopShape(c) || {}).edges;
}
// The node a key names (the row itself, or a part of a split), or null.
function inNode(c, key) {
  const [ri, ...path] = String(key).split(IN_SEP).map(Number); let n = (c.rows || [])[ri];
  for (const j of path) { n = n && n.inner && n.inner.parts[j]; if (!n) return null; }
  return n || null;
}
const inParentKey = key => String(key).split(IN_SEP).slice(0, -1).join(IN_SEP);
const inIsInner = key => String(key).includes(IN_SEP);
// The label of an inside opening: the face letter with the part numbers, "A1", "A1.2".
function inLabel(c, key, L) {
  L = L || faceLetters(c); const [ri, ...path] = String(key).split(IN_SEP);
  return (L[ri] || String(+ri + 1)) + (path.length ? path.map(j => +j + 1).join('.') : '');
}
// Sizes of n parts sharing total (t between each already taken off): set sizes kept, the rest share what is left.
function inSizes(parts, total) {
  const set = parts.map(q => +q.s > 0 ? +q.s : 0), free = parts.filter((q, j) => !set[j]).length, used = set.reduce((a, b) => a + b, 0);
  if (!free) return set.map(v => v * total / (used || 1));
  const each = Math.max(0.5, (total - used) / free);
  return set.map(v => v || each);
}
// The automatic shelf count of an inside opening (as a side-by-side face section: as many as keep the gaps at least the
// minimum shelf spacing, else one when it is taller than 20").
function inAutoK(p, t, h) { const gap = +p.shelfMinSep; return gap > 0 ? Math.max(0, Math.floor((h - gap) / (gap + t) + 1e-6)) : h > 20 ? 1 : 0; }

/* ---------- Layout (called by interiorLayout in build.js) ---------- */
// The split openings: leaf openings with their shelves, the fixed or adjustable shelves between stacked parts and the
// partitions between side-by-side parts, all in cabinet coordinates. Null when no opening is split.
function innerTree(c, p, lay, t) {
  const rows = c.rows || []; if (!rows.some(r => r.inner)) return null;
  // 0.64.446 (Ayden 2026-12-15, Covered Bridge pantry shelving "not adj shelves"): a fixed shelf between stacked parts is
  // as thick as the cabinet's own shelf material (2" W1 oak), the same as its cut list part and its adjustable shelves;
  // it was spaced and drawn at the box thickness, so 2" shelves overlapped the openings above them.
  const sT = inShelfT(c, t), out = { rows: [], zones: [], shelves: [], parts: [], sT };
  // 0.64.657: a split across can be a roll-out tray (types[j] 'tray', as tall as the tray, sp.th or 3") or just a line
  // between two openings ('open', no part); openings behind linked fronts get no automatic shelves.
  const gapOf = (sp, j) => { const ty = (sp.types || [])[j]; return ty === 'tray' ? (+sp.th > 0 ? +sp.th : 3) : ty === 'open' ? 0 : sT; };
  let lnkZ = false;
  const walk = (node, key, x0, x1, z0, z1, depth) => {
    const sp = node.inner, n = sp && Array.isArray(sp.parts) ? sp.parts.length : 0;
    if (n < 2 || depth > 6) { const h = z1 - z0, own = node.k !== undefined && node.k !== '', k = own ? Math.max(0, node.k | 0) : lnkZ ? 0 : inAutoK(p, t, h); out.zones.push(Object.assign([r3(z0), r3(z1)], { key, x0: r3(x0), x1: r3(x1), k, own })); return; }
    if (sp.dir === 'v') {
      const ws = inSizes(sp.parts, x1 - x0 - (n - 1) * t); let x = x0;
      sp.parts.forEach((q, j) => {
        walk(q, key + IN_SEP + j, x, x + ws[j], z0, z1, depth + 1); x += ws[j];
        if (j < n - 1) { out.parts.push({ key, j, x: r3(x), z0: r3(z0), z1: r3(z1) }); x += t; }
      });
    } else {
      const gs = sp.parts.slice(0, -1).map((q, j) => gapOf(sp, j)), hs = inSizes(sp.parts, z1 - z0 - gs.reduce((a, b) => a + b, 0)); let z = z1;
      sp.parts.forEach((q, j) => {
        walk(q, key + IN_SEP + j, x0, x1, z - hs[j], z, depth + 1); z -= hs[j];
        if (j < n - 1) { const ty = (sp.types || [])[j]; z -= gs[j]; out.shelves.push({ key, j, x0: r3(x0), x1: r3(x1), z: r3(z), t: gs[j], adj: ty === 'adj', tray: ty === 'tray', open: ty === 'open' }); }
      });
    }
  };
  [...lay.zones, ...(lay.linkZones || [])].forEach(z => {
    const r = rows[z.row]; if (z.row == null || !r || !r.inner || !inRowOK(c, r) || out.rows.includes(z.row)) return;
    lnkZ = !!z.link; out.rows.push(z.row); walk(r, String(z.row), lay.x0, lay.x0 + lay.inW, z[0], z[1], 0);
  });
  return out.rows.length ? out : null;
}
// A shelf's thickness in cabinet c: its own shelf material's (c.shelfMat), else the box thickness t.
function inShelfT(c, t) { const m = c && c.shelfMat && typeof mat === 'function' ? mat(c.shelfMat) : null; return (m && +m.thick > 0) ? +m.thick : t; }
// Adjustable shelf heights (bottom face) in an inside opening.
// Where an opening's adjustable shelves are wanted (even spread); with p, where they are drawn: resting on the pins
// drilled for them (pinRest in build.js, 0.64.19).
const inLeafShelves = (zn, p) => Array.from({ length: zn.k }, (_, i) => { const w = r3(zn[0] + (zn[1] - zn[0]) * (i + 1) / (zn.k + 1)); return p ? pinRest(p, zn[0], zn[1], w) : w; });

/* ---------- Cut list (called by buildParts in build.js) ---------- */
// A split part's name: the two openings it is between, "B1/B2".
const inBetween = (c, q, L) => `${inLabel(c, q.key + IN_SEP + q.j, L)}/${inLabel(c, q.key + IN_SEP + (q.j + 1), L)}`;
function innerParts(c, x) {
  const { part, p, t, cm, sm, inD, lay, leftOps, rightOps, pin, plateZones, addB } = x, inr = lay.inner, L = faceLetters(c);
  const xR = lay.x0 + lay.inW, out = { parts: [], shelves: [] };
  inr.parts.forEach(q => {
    const pt = part(`Partition (${inBetween(c, q, L)})`, cm, r3(q.z1 - q.z0), r3(inD - 0.0625), { kind: 'divider', ops: [] });
    Object.defineProperty(pt, 'inq', { value: { x: q.x, z0: q.z0 }, enumerable: false });
    out.parts.push({ ...q, pt });
  });
  inr.shelves.filter(q => !q.adj && !q.tray && !q.open).forEach(q => {
    const pt = part(`Fixed shelf (${inBetween(c, q, L)})`, sm, r3(q.x1 - q.x0), Math.max(1, r3(inD - 0.0625)), { kind: 'shelf' });
    Object.defineProperty(pt, 'inq', { value: { x0: q.x0, z: q.z }, enumerable: false });
    out.shelves.push({ ...q, pt });
  });
  // The upright each side of an opening: a cabinet side (its pins go with the side's), or a partition.
  const vert = (xx, right) => {
    if (!right && Math.abs(xx - lay.x0) < 0.01) return { ops: leftOps, face: 'inside' };
    if (right && Math.abs(xx - xR) < 0.01) return { ops: rightOps, face: 'inside' };
    const q = out.parts.find(v => right ? Math.abs(v.x - xx) < 0.01 : Math.abs(v.x + t - xx) < 0.01);
    return q ? { ops: q.pt.ops, face: right ? 'left' : 'right', z0: q.z0 } : null;
  };
  if (!pin) return out;
  const pitch = pin.pitchMM * MM, ys = [pin.pinSetbackMM * MM, inD - pin.pinSetbackMM * MM], n = Math.max(1, p.shelfHoles | 0), iT0 = typeof insetT === 'function' ? insetT(c) : 0;
  const drill = (zs, x0, x1) => {
    const sides = [vert(x0, false), vert(x1, true)].filter(Boolean);
    zs.forEach(z => ys.forEach(y0 => sides.forEach(sd => {
      // 0.64.185: an inset cabinet's sides are measured from the box front, iT ahead of the inside.
      const xx = sd.z0 !== undefined ? r3(z - sd.z0) : z, y = sd.z0 !== undefined || !iT0 ? y0 : r3(y0 + iT0);
      const clash = sd.ops.some(o => o.why !== 'shelf pin' && o.type === 'bore' && Math.hypot(o.x - xx, o.y - y) < 12 * MM) || plateZones.some(pz => pz.ops === sd.ops && xx > pz.z0 && xx < pz.z1 && y > pz.y0 && y < pz.y1);
      if (!clash) sd.ops.push({ type: 'bore', x: xx, y, dia: pin.pinDiaMM * MM, depth: sd.z0 !== undefined ? Math.min(pin.pinDepthMM * MM, t * 0.4) : pin.pinDepthMM * MM, face: sd.face, why: 'shelf pin' });
    })));
  };
  inr.zones.filter(zn => zn.k > 0).forEach(zn => {
    drill(pinHoleZs(p, pin, zn[0], zn[1], inLeafShelves(zn)), zn.x0, zn.x1);
    part(`Adjustable shelf (${inLabel(c, zn.key, L)})`, sm, r3(zn.x1 - zn.x0 - 0.0625), r3(inD - p.shelfFrontSetback), { qty: zn.k, kind: 'shelf', adj: true });
    addB(pin.name, 4 * zn.k);
  });
  // A split set to an adjustable shelf: the shelf rests on pins at that height.
  inr.shelves.filter(q => q.adj).forEach(q => {
    const g = []; for (let i = -Math.floor(n / 2); i < n - Math.floor(n / 2); i++) g.push(r3(q.z + i * pitch));
    drill(g, q.x0, q.x1);
    part(`Adjustable shelf (${inBetween(c, q, L)})`, sm, r3(q.x1 - q.x0 - 0.0625), r3(inD - p.shelfFrontSetback), { kind: 'shelf', adj: true });
    addB(pin.name, 4);
  });
  return out;
}
// Fastens the inside partitions into what is under and over them, and the fixed shelves into the sides or partitions
// each end, with the cabinet's unfinished joint (a dado joint gets screws, like a divider).
function innerJoints(c, b, x) {
  const { parts, J, jx, spots, joinSides, rails, t, zIn0, zIn1, backY, sw } = x;
  if (!J || J.kind !== 'joint') return;
  const mine = n => parts.find(z => z.cabId === c.id && z.name === n), e = 1e-3;
  // What a partition's bottom (atTop false) or top edge meets: [host part, x of the host's left end, depth, face].
  const hostH = (q, atTop) => {
    const z = atTop ? q.z1 : q.z0, mid = q.x + t / 2;
    const s = b.shelves.find(f => mid > f.x0 && mid < f.x1 && Math.abs((atTop ? f.z : f.z + (f.t || t)) - z) < e);
    if (s) return [s.pt, s.x0, s.pt.W, atTop ? 'bottom' : 'top'];
    const rs = rails.shelves.find(f => Math.abs(f.z + (atTop ? -t / 2 : t / 2) - z) < e), rp = rs && mine(`Fixed shelf ${rs.row + 1}`);
    if (rp) return [rp, t, rp.W, atTop ? 'bottom' : 'top'];
    const st = rails.stretchers.find(f => Math.abs(f.z + (atTop ? -t / 2 : t / 2) - z) < e);
    if (st && st.pt) return [st.pt, t, sw, atTop ? null : 'top'];
    if (!atTop && Math.abs(z - zIn0) < e) { const bt = mine('Bottom'); if (bt) return [bt, t, bt.W, null]; }
    if (atTop && Math.abs(z - zIn1) < e) { const tp = mine('Top') || mine('Front stretcher'); if (tp) return [tp, t, tp.name === 'Top' ? tp.W : sw, null]; }
    return null;
  };
  b.parts.forEach(q => [false, true].forEach(atTop => {
    const h = hostH(q, atTop); if (!h) return;
    const [host, hx0, depth, face] = h, pt = q.pt, fem = [];
    jx.a = 0; jx.b = depth; jx.type = 'divider'; jx.side = null; jx.off = 0; jx.zr = undefined;
    jtFasten(J, fem, pt, atTop ? r3(pt.L) : 0, atTop ? 'W2' : 'W1', jtSpots(J, 'divider', 0, Math.min(depth, pt.W), spots, t).map(y => ({ x: r3(q.x + t / 2 - hx0), y: r3(y), m: y })), `${J.name} (partition)`, jx);
    host.ops.push(...jtShift(host, face ? fem.map(o => ({ ...o, face })) : fem));
  }));
  // Fixed shelves: an end at a cabinet side joins like any fixed shelf; an end at a partition screws through it.
  b.shelves.forEach(s => ['L', 'R'].forEach(end => {
    const xx = end === 'L' ? s.x0 : s.x1, pq = b.parts.find(v => end === 'L' ? Math.abs(v.x + t - xx) < e : Math.abs(v.x - xx) < e);
    if (!pq) { if (Math.abs(xx - (end === 'L' ? t : c.w - t)) < e) joinSides('shelf', s.pt, r3(s.z + (s.t || t) / 2), null, typeof insetT === 'function' ? insetT(c) : 0, backY, end); return; }
    const fem = []; jx.a = 0; jx.b = s.pt.W; jx.type = 'divider'; jx.side = null; jx.off = 0; jx.zr = undefined;
    jtFasten(J, fem, s.pt, end === 'L' ? 0 : r3(s.pt.L), end === 'L' ? 'W1' : 'W2', jtSpots(J, 'divider', 0, s.pt.W, spots, t).map(y => ({ x: r3(s.z + (s.t || t) / 2 - pq.z0), y: r3(y), m: y })), `${J.name} (fixed shelf)`, jx);
    pq.pt.ops.push(...fem.map(o => ({ ...o, face: end === 'L' ? 'right' : 'left' })));
  }));
}

/* ---------- Every interior part with where it is drawn, for picking ---------- */
// [{ key, kind, name, x0, x1, z0, z1, open }] in cabinet coordinates; open is the opening key it belongs to.
function inPickParts(c) {
  const p = effParams(c), fr = computeFronts(c, p), lay = interiorLayout(c, p, fr), t = lay.t, out = [], L = faceLetters(c);
  const xa = lay.x0, xb = lay.x0 + lay.inW;
  // Adjustable shelves of plain openings, numbered from the bottom in each opening.
  const per = {};
  shelfHeights(lay, Math.max(0, p.shelfCount | 0)).forEach(z => {
    const zn = lay.shelfZones.find(q => z > q[0] - 0.01 && z < q[1] + 0.01); if (!zn) return;
    (per[zn.row] = per[zn.row] || []).push(z);
  });
  Object.entries(per).forEach(([ri, zs]) => zs.sort((a, b) => a - b).forEach((z, j) => out.push({ key: `adj|${ri}|${j}`, kind: 'adj', name: `Adjustable shelf, opening ${L[ri] || +ri + 1}`, x0: xa, x1: xb, z0: z, z1: z + t, open: String(ri) })));
  (lay.colZones || []).forEach(zn => colWants(zn).map(z => pinRest(p, zn[0], zn[1], z)).forEach((z, j) => out.push({ key: `cs|${zn.cell}|${j}`, kind: 'cs', name: `Adjustable shelf, section ${L[zn.cell] || ''}`, x0: zn.x0, x1: zn.x1, z0: z, z1: z + t, open: zn.cell })));
  if (lay.inner) {
    lay.inner.zones.forEach(zn => inLeafShelves(zn, p).forEach((z, j) => out.push({ key: `adj|${zn.key}|${j}`, kind: 'adj', name: `Adjustable shelf, opening ${inLabel(c, zn.key, L)}`, x0: zn.x0, x1: zn.x1, z0: z, z1: z + t, open: zn.key })));
    lay.inner.shelves.forEach(q => out.push({ key: `bd|${q.key}|${q.j}`, kind: q.tray ? 'bdtray' : q.open ? 'bdopen' : q.adj ? 'bdadj' : 'bdfix', name: `${q.tray ? 'Roll-out tray' : q.open ? 'Opening line' : q.adj ? 'Adjustable shelf' : 'Fixed shelf'} under ${inLabel(c, q.key + IN_SEP + q.j, L)}`, x0: q.x0, x1: q.x1, z0: q.open ? q.z - 0.3 : q.z, z1: q.open ? q.z + 0.3 : q.z + (q.t || t), open: q.key + IN_SEP + q.j }));
    lay.inner.parts.forEach(q => out.push({ key: `bd|${q.key}|${q.j}`, kind: 'bdpart', name: `Partition right of ${inLabel(c, q.key + IN_SEP + q.j, L)}`, x0: q.x, x1: q.x + t, z0: q.z0, z1: q.z1, open: q.key + IN_SEP + q.j }));
  }
  // Fixed shelves and stretchers between rows (automatic or set by hand). Microwave shelves and the ones that hold
  // side-by-side face sections stay: the face needs them.
  const rl = caseRails(c, p, fr, t);
  rl.shelves.filter(q => !q.mw && !q.cols).forEach(q => out.push({ key: `stop|${q.row}`, kind: 'stop', name: `Fixed shelf under opening ${L[q.row] || q.row + 1}`, x0: t, x1: c.w - t, z0: q.z - t / 2, z1: q.z + t / 2, open: String(q.row) }));
  rl.stretchers.forEach(q => out.push({ key: `stop|${q.row}`, kind: 'stop', name: `${q.door ? 'Door' : 'Drawer'} stretcher under ${L[q.row] || q.row + 1}`, x0: t, x1: c.w - t, z0: q.z - t / 2, z1: q.z + t / 2, open: String(q.row) }));
  const ins = c.inserts || [], nm = k => { const it = ins[k]; return it ? (typeof intItemOf === 'function' && (intItemOf(it) || {}).name) || it.name || (typeof intName === 'function' ? intName(it.type) : it.type) : ''; };
  // 0.64.657: an insert in a split opening (it.at) is picked there, at its own width; a tray split is picked as its split.
  const opn = k => { const it = ins[k] || {}; return String(it.at !== undefined && it.at !== '' ? it.at : it.row ?? ''); };
  lay.rollouts.filter(ro => ro.ins >= 0).forEach(ro => out.push({ key: `ins|${ro.ins}`, kind: 'ins', name: nm(ro.ins), x0: (ro.side ? ro.x0 : xa + lay.spacer) + 0.5, x1: (ro.side ? ro.x1 : xb - lay.spacer) - 0.5, z0: ro.z, z1: ro.z + ro.h, open: opn(ro.ins) }));
  [...lay.trays, ...lay.bins, ...lay.lazy, ...(lay.pulls || [])].forEach(q => { const a = q.side ? q.x0 : xa, w = q.side ? q.x1 - q.x0 : lay.inW; out.push({ key: `ins|${q.ins}`, kind: 'ins', name: nm(q.ins), x0: a + w * 0.2, x1: a + w * 0.8, z0: q.z0 + 1, z1: q.z1 - 1, open: opn(q.ins), fill: true }); });
  if (lay.divX !== null) out.push({ key: 'div', kind: 'div', name: 'Vertical divider', x0: lay.divX - t / 2, x1: lay.divX + t / 2, z0: lay.zIn0, z1: lay.zIn1, open: '' });
  return out;
}
// The picked parts of the open cabinet (cleared when another cabinet is opened).
function inSel() { const id = (qeCab() || {}).id; if (ui.inSelCab !== id) { ui.inSel = []; ui.inSelCab = id; } return ui.inSel || (ui.inSel = []); }

/* ---------- Changes ---------- */
// Freezes every plain opening's shelf count before one changes (qeFreezeShelves in app.js).
const inFreeze = c => { if (typeof qeFreezeShelves === 'function') qeFreezeShelves(c); };
// The shelf count of an opening key (a plain row or an inside opening) right now.
function inShelfCount(c, key) {
  if (!inIsInner(key)) return qeRowShelves(c, +key);
  const p = effParams(c), lay = interiorLayout(c, p), zn = lay.inner && lay.inner.zones.find(z => z.key === key);
  return zn ? zn.k : 0;
}
// Splits opening key into n parts, across ('h', fixed shelves) or side by side ('v', partitions). '' or a message.
function inSplit(c, key, dir, n) {
  n = Math.max(2, Math.min(8, n | 0));
  const [ri] = String(key).split(IN_SEP).map(Number), row = (c.rows || [])[ri];
  if (!inRowOK(c, row)) return 'Only a door or open opening of a plain frameless cabinet can be split inside (not corners, face frames or shaped cabinets). Split side-by-side face sections on the Face tab.';
  const node = inNode(c, key); if (!node) return 'Pick an opening first.';
  if (node.inner) return 'This opening is split already. Pick one of its parts.';
  if (!inIsInner(key) && (c.inserts || []).some(it => it.row !== undefined && it.row !== '' && +it.row === ri && it.type !== 'rod' && it.type !== 'divider'))
    return 'Take the inserts out of this opening first; they fill the whole opening.';
  if (!inIsInner(key)) { inFreeze(c); delete row.shelves; } else delete node.k;
  node.inner = { dir: dir === 'v' ? 'v' : 'h', parts: Array.from({ length: n }, () => ({})) };
  if (!inIsInner(key) && (c.rows || []).some((r, i) => i !== ri && r.shelves !== undefined && r.shelves !== '')) row.shelves = 0;
  return '';
}
// Takes out split part j of node key (the fixed shelf, adjustable shelf or partition after part j): the two parts join.
function inJoin(c, key, j) {
  const node = inNode(c, key), sp = node && node.inner; if (!sp || !sp.parts[j + 1]) return;
  const A = sp.parts[j], B = sp.parts[j + 1], t = interiorLayout(c).t;
  const kOf = (q, k) => q.inner ? 0 : q.k !== undefined && q.k !== '' ? q.k | 0 : inShelfCount(c, key + IN_SEP + k);
  const m = A.inner ? { inner: A.inner } : B.inner ? { inner: B.inner } : { k: kOf(A, j) + kOf(B, j + 1) + ((sp.types || [])[j] === 'adj' ? 1 : 0) };
  if (+A.s > 0 && +B.s > 0) m.s = r3(+A.s + +B.s + t);
  sp.parts.splice(j, 2, m);
  if (sp.types) { sp.types.splice(j, 1); if (!sp.types.some(Boolean)) delete sp.types; }
  if (sp.parts.length > 1) return;
  // One part left: the opening is whole again.
  const only = sp.parts[0];
  if (only.inner) { node.inner = only.inner; return; }
  delete node.inner;
  if (!inIsInner(key)) { inFreeze(c); node.shelves = only.k | 0; } else node.k = only.k | 0;
}
// Shelves j (a set, numbered from the bottom) of opening key, of k there, become fixed: the opening splits at each.
function inShelvesToFixed(c, key, js) {
  const node = inNode(c, key); if (!node || node.inner) return;
  const k = inShelfCount(c, key); js = [...new Set(js)].filter(j => j >= 0 && j < k).sort((a, b) => a - b); if (!js.length) return;
  const p = effParams(c), lay = interiorLayout(c, p), t = inShelfT(c, lay.t);
  const zn = inIsInner(key) ? lay.inner.zones.find(z => z.key === key) : lay.zones.find(z => z.row === +key); if (!zn) return;
  // 0.64.19: each fixed shelf stays where the adjustable one was drawn (on its pins).
  const h = zn[1] - zn[0], at = j => pinRest(p, zn[0], zn[1], zn[0] + h * (j + 1) / (k + 1)) - zn[0];
  // Parts top to bottom; each keeps the shelves between its fixed shelves, sized so the fixed shelves stay put.
  const cuts = [...js].reverse(), parts = []; let top = h, prev = k;
  cuts.forEach(j => { parts.push({ k: prev - j - 1, s: r3(top - at(j) - t) }); top = at(j); prev = j; });
  parts.push({ k: prev });
  delete parts[0].s;
  if (!inIsInner(key)) { inFreeze(c); node.shelves = 0; } else delete node.k;
  node.inner = { dir: 'h', parts };
}
// Takes n adjustable shelves out of opening key.
function inShelvesLess(c, key, n) {
  const node = inNode(c, key); if (!node) return;
  const k = inShelfCount(c, key);
  if (!inIsInner(key)) inFreeze(c);
  if (inIsInner(key)) node.k = Math.max(0, k - n); else node.shelves = Math.max(0, k - n);
}
// The picked keys grouped by what they are: { adj: {key: [j]}, cs: {cell: n}, bd: [[key, j]], stop: [row], ins: [k], div }.
function inGroup(sel) {
  const g = { adj: {}, cs: {}, bd: [], stop: [], ins: [], div: false };
  sel.forEach(s => {
    const [k, a, b] = s.split('|');
    if (k === 'adj') (g.adj[a] = g.adj[a] || []).push(+b);
    else if (k === 'cs') g.cs[a] = (g.cs[a] || 0) + 1;
    else if (k === 'bd') g.bd.push([a, +b]);
    else if (k === 'stop') g.stop.push(+a);
    else if (k === 'ins') g.ins.push(+a);
    else if (k === 'div') g.div = true;
  });
  // Deepest splits first, then from the last part back, so the keys still left stay right.
  g.bd.sort((x, y) => y[0].split(IN_SEP).length - x[0].split(IN_SEP).length || y[1] - x[1]);
  g.ins.sort((x, y) => y - x);
  return g;
}
// Removes every picked part. Returns how many.
function inRemove(c, sel) {
  const g = inGroup(sel);
  Object.entries(g.adj).forEach(([key, js]) => inShelvesLess(c, key, js.length));
  Object.entries(g.cs).forEach(([cell, n]) => {
    const lf = colLeaf(c, cell); if (!lf) return;
    const p = effParams(c), zn = (interiorLayout(c, p).colZones || []).find(z => z.cell === cell);
    lf.shelves = Math.max(0, (zn ? zn.k : 0) - n);
  });
  g.stop.forEach(ri => { const r = c.rows[ri]; if (!r) return; delete r.fixShelf; r.noStop = true; });
  g.ins.forEach(k => { if (c.inserts && c.inserts[k]) c.inserts.splice(k, 1); });
  if (g.div) c.inserts = (c.inserts || []).filter(it => it.type !== 'divider');
  g.bd.forEach(([key, j]) => inJoin(c, key, j));
  return sel.length;
}
// What the picked parts can change to: [[value, label]]; only choices every picked part can take.
const IN_TO = {
  adj: [['fixed', 'Fixed shelf'], ['rollout', 'Roll-out shelf']],
  bdadj: [['fixed', 'Fixed shelf'], ['tray', 'Roll-out tray'], ['open', 'Nothing, just the opening line']],
  bdfix: [['adj', 'Adjustable shelf'], ['tray', 'Roll-out tray'], ['open', 'Nothing, just the opening line']],
  bdtray: [['fixed', 'Fixed shelf'], ['adj', 'Adjustable shelf'], ['open', 'Nothing, just the opening line']],
  bdopen: [['fixed', 'Fixed shelf'], ['adj', 'Adjustable shelf'], ['tray', 'Roll-out tray']],
  stop: [], cs: [], bdpart: [], div: [],
  ins: [['adj', 'Adjustable shelf'], ['rollout', 'Roll-out'], ['rotray', 'Roll-out tray'], ['roshelf', 'Roll-out shelf, lip only'], ['traydiv', 'Tray dividers'], ['trash', 'Waste bin pull-out'], ['pullout', 'Full-height pull-out']]
};
function inChoices(c, sel) {
  const kinds = [...new Set(sel.map(s => { const pp = inPickParts(c).find(q => q.key === s); return pp ? pp.kind : ''; }))];
  if (!kinds.length || kinds.some(k => !k)) return [];
  let out = IN_TO[kinds[0]] || [];
  kinds.slice(1).forEach(k => { const ok = (IN_TO[k] || []).map(o => o[0]); out = out.filter(o => ok.includes(o[0])); });
  // A roll-out goes in a whole door opening, not an inside one.
  if (sel.some(s => s.startsWith('adj|') && inIsInner(s.split('|')[1]))) out = out.filter(o => o[0] !== 'rollout');
  return out;
}
// Changes every picked part to type v. Returns a message, or ''.
function inChange(c, sel, v) {
  const g = inGroup(sel); let msg = '';
  g.bd.forEach(([key, j]) => {
    const sp = (inNode(c, key) || {}).inner; if (!sp || sp.dir !== 'h') return;
    sp.types = sp.types || []; while (sp.types.length < sp.parts.length - 1) sp.types.push('');
    sp.types[j] = ['adj', 'tray', 'open'].includes(v) ? v : ''; if (!sp.types.some(Boolean)) delete sp.types;
  });
  Object.entries(g.adj).forEach(([key, js]) => {
    if (v === 'fixed') inShelvesToFixed(c, key, js);
    else if (v === 'rollout' && !inIsInner(key)) { inShelvesLess(c, key, js.length); msg = intApply(c, +key, 'rollout') || msg; }
  });
  if (g.ins.length) {
    g.ins.forEach(k => {
      const it = (c.inserts || [])[k]; if (!it) return;
      const row = it.row !== undefined && it.row !== '' ? +it.row : c.rows.length - 1;
      c.inserts.splice(k, 1);
      if (v === 'adj') { inFreeze(c); const r = c.rows[row]; if (r) r.shelves = Math.min(12, (r.shelves | 0) + 1); }
      else msg = intApply(c, row, v) || msg;
    });
  }
  return msg;
}

/* ---------- Drawing: hits over the inside picture (fsFaceSVG in facesec.js) ---------- */
function inPickSVG(c) {
  const sel = inSel(), fs = Math.max(0.35, Math.min(c.w, c.h) / 90), up = q => q.kind === 'bdpart' || q.kind === 'div';
  // Fillers under, then uprights, then shelves on top, so a thin shelf where it meets a partition still takes the click.
  const ord = q => q.fill ? 0 : up(q) ? 1 : 2;
  return inPickParts(c).sort((a, b) => ord(a) - ord(b)).map(q => {
    const on = sel.includes(q.key), px = !q.fill && up(q) ? 0.35 : 0, pz = !q.fill && !up(q) ? 0.35 : 0;
    const w = Math.max(q.x1 - q.x0, 0.6) + 2 * px, h = Math.max(q.z1 - q.z0, 0.6) + 2 * pz;
    return `<rect class="in-part${q.fill ? ' fill' : ''}${on ? ' on' : ''}" data-act="isp-pick" data-id="${esc(q.key)}" x="${r3((q.x0 + q.x1) / 2 - w / 2)}" y="${r3(-(q.z0 + q.z1) / 2 - h / 2)}" width="${r3(w)}" height="${r3(h)}" stroke-width="${fs}"><title>${esc(q.name)}${on ? ' (picked)' : ''}</title></rect>`;
  }).join('');
}

/* ---------- Panel ---------- */
// The right panel while parts are picked: what they are, Change to, Remove.
function inSelPanel(c) {
  const sel = inSel(), all = inPickParts(c), picked = sel.map(k => all.find(q => q.key === k)).filter(Boolean);
  if (!picked.length) return '';
  const ch = inChoices(c, sel), names = {};
  picked.forEach(q => { names[q.name] = (names[q.name] || 0) + 1; });
  return `<aside class="fs-panel in-selp"><div class="fs-head"><b>${picked.length === 1 ? 'Picked part' : `${picked.length} parts picked`}</b><button class="btn sm" data-act="isp-none" data-id="" title="Unpick (Esc)">Unpick</button></div>
    <ul class="in-names">${Object.entries(names).map(([n, k]) => `<li>${k > 1 ? `${k} × ` : ''}${esc(n)}</li>`).join('')}</ul>
    ${ch.length ? `<label class="fs-row"><span>Change to</span><select data-ispchange="1" aria-label="Change the picked parts to"><option value="">Pick a type…</option>${ch.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></label>` : ''}
    <button class="btn sm danger" data-act="isp-remove" data-id="">${icon('trash')}Remove ${picked.length > 1 ? `all ${picked.length}` : 'it'}</button>
    <div class="note show">${isPhone() ? 'Tap' : 'Shift-click or Ctrl-click'} more parts to pick several. Delete removes, Esc unpicks.</div></aside>`;
}
// 0.64.658 (Ayden 2026-12-22: "the interior editor should be like mozaik's where i can just split and separate and change
// what's there, the size of it"): the opening panel works like Mozaik's: Split buttons (across, side by side, grid) that
// open a Section split box and split live, and an Opening size box (Width × Height, Lock opening) on every opening.
// The node whose size (s) sets an opening's width (dim 'w') or height ('h'): the opening itself when its parent splits that
// way, else the nearest split part above it that does. Null when nothing inside sets it (the cabinet or face does).
function inDimKey(c, key, dim) {
  const want = dim === 'w' ? 'v' : 'h'; let k = String(key);
  while (inIsInner(k)) { const pk = inParentKey(k), par = inNode(c, pk); if (par && par.inner && par.inner.dir === want) return k; k = pk; }
  return null;
}
// Splits opening key into n equal openings: across ('h', with sep 'fixed' or 'adj' shelves between) or side by side ('v',
// with partitions). '' or a message.
function inSplitAs(c, key, dir, n, sep) {
  const msg = inSplit(c, key, dir, n); if (msg) return msg;
  // 0.64.721 (Ayden 2026-12-28, his dad: "when split opening add tray, between them allow a nothing option"): a stacked
  // split can have roll-out trays, or nothing (just the opening line, no part), between its openings too.
  const sp = inNode(c, key).inner; if (['adj', 'tray', 'open'].includes(sep) && sp.dir === 'h') sp.types = sp.parts.slice(1).map(() => sep);
  return '';
}
// Applies the open Section split box to its opening. Picking again first takes back the box's last split (the undo step it
// made), so the whole box is one undo step, like the Face tab's (fsSplitLive).
function inSplitLive() {
  const o = ui.inSplit; if (!o) return;
  if (o.depth !== undefined && undoStack.length === o.depth && o.after === JSON.stringify(S)) S = attachRoom(JSON.parse(undoStack.pop()));
  const c = cab(o.cab); if (!c) { ui.inSplit = null; renderQuick(); return; }
  let msg = '';
  mutate(() => { msg = inSplitAs(c, o.key, o.dir, o.n, o.sep); });
  o.depth = undoStack.length; o.after = JSON.stringify(S);
  if (msg) { flash(msg); ui.inSplit = null; renderQuick(); return; }
  ui.fsSel = o.key + IN_SEP + '0'; ui.fsSelCab = c.id; ui.inSel = []; renderQuick();
}
// What can go between the openings of a stacked split (row.inner.types: '' fixed, 'adj', 'tray', 'open').
const IN_SEPS = [['fixed', 'Fixed shelf'], ['adj', 'Adjustable shelf'], ['tray', 'Roll-out tray'], ['open', 'Nothing (just the opening line)']];
// Can opening key be split here (a plain door or open row, or an inside opening not split yet)?
function inCanSplit(c, key) {
  const row = (c.rows || [])[+String(key).split(IN_SEP)[0]];
  if (String(key).includes('.') || !inRowOK(c, row)) return false;
  const node = inNode(c, key); return !!node && (!node.inner || !!(ui.inSplit && ui.inSplit.key === String(key) && ui.inSplit.cab === c.id));
}
// The Split buttons, like Mozaik's: the first splits the opening top and bottom once, the second side by side once, the third
// opens the Section split box (direction, how many equal sections, what goes between them), which splits live.
function inSplitBox(c, key) {
  if (!inCanSplit(c, key)) return '';
  const o = ui.inSplit && ui.inSplit.cab === c.id ? ui.inSplit : null, b = (d, ic, t) => `<button class="btn sm icon-only${d === 'g' && o && o.key === String(key) ? ' on' : ''}" data-act="isp-box" data-id="${esc(key)}|${d}" title="${t}">${icon(ic)}</button>`;
  const head = `<div class="fs-split"><span>Split</span>${b('h', 'hsplit', 'Split this opening once, top and bottom (a fixed shelf between)')}${b('v', 'vsplit', 'Split this opening once, side by side (a partition between)')}${b('g', 'gridsplit', 'Section split: pick the direction, how many equal sections and what goes between them')}</div>`;
  if (!o) return head;
  return `${head}<div class="fs-dlg" role="dialog" aria-label="Section split">
    <div class="fs-dlgh">Section split<button class="btn sm icon-only fs-dlgx" data-act="isp-box-close" data-id="" title="Close the split box (Undo takes the split back)">${icon('close')}</button></div>
    <div class="seg" role="group">${[['h', 'hsplit', 'Stacked'], ['v', 'vsplit', 'Side by side']].map(([d, ic, l]) => `<button data-act="isp-boxset" data-id="dir:${d}" aria-pressed="${o.dir === d}">${icon(ic)}${l}</button>`).join('')}</div>
    <label class="fs-row"><span># Equal sections</span><input type="number" min="2" max="8" step="1" value="${o.n}" data-inspl="n" aria-label="Number of equal sections"></label>
    ${o.dir === 'h' ? `<label class="fs-row"><span>Between them</span><select data-inspl="sep" aria-label="What goes between the openings">${IN_SEPS.map(([v, l]) => `<option value="${v}"${(IN_SEPS.some(q => q[0] === o.sep) ? o.sep : 'fixed') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}</div>`;
}
// The Opening size box: Width × Height of an opening, each typed where something inside sets it, and Lock opening (the
// sizes stay as typed when the cabinet or the openings beside it change; unlocked, the opening shares what is left).
function inSizeBox(c, key, w, h) {
  const kw = inDimKey(c, key, 'w'), kh = inDimKey(c, key, 'h'), set = k => { const n = k && inNode(c, k); return !!n && +n.s > 0; };
  const box = (dim, k, v) => k ? `<input type="text" class="num" inputmode="decimal" data-ispdim="${esc(key)}|${dim}" value="${esc(fmtLen(v, 1))}" aria-label="${dim === 'w' ? 'Width' : 'Height'} inside">`
    : `<input type="text" class="num" value="${esc(fmtLen(v, 1))}" disabled aria-label="${dim === 'w' ? 'Width' : 'Height'} inside" title="${dim === 'w' ? 'As wide as the cabinet inside' : 'Set by the face: change it on the Face tab'}">`;
  const ks = [kw, kh].filter(Boolean), locked = ks.length && ks.every(set);
  return `<fieldset class="fs-size"><legend>Opening size</legend>
    <div class="fs-wh"><label><span>Width</span>${box('w', kw, w)}</label><i>×</i><label><span>Height</span>${box('h', kh, h)}</label></div>
    ${ks.length ? `<div class="fs-locks"><label><input type="checkbox" data-isplock="${esc(key)}"${locked ? ' checked' : ''}> Lock opening</label></div>` : ''}</fieldset>`;
}
// The panel for an inside opening (a part of a split opening).
function inLeafPanel(c, key, zn, L) {
  const node = inNode(c, key), k = zn.k, own = node && node.k !== undefined && node.k !== '';
  const pk = inParentKey(key), par = inNode(c, pk), dir = par && par.inner ? par.inner.dir : 'h', j = +String(key).split(IN_SEP).pop();
  return `<aside class="fs-panel"><div class="fs-head"><b>Opening ${esc(inLabel(c, key, L))}</b><span class="muted">${fmtLen(zn.x1 - zn.x0, 1)} × ${fmtLen(zn[1] - zn[0], 1)} inside</span></div>
    ${inSplitBox(c, key)}
    ${inSizeBox(c, key, zn.x1 - zn.x0, zn[1] - zn[0])}
    <div class="fs-row"><span>Adjustable shelves</span><div class="fs-step"><button class="btn sm icon-only" data-act="isp-k" data-id="${esc(key)}|-1" aria-label="One shelf less"${k ? '' : ' disabled'}>−</button><b>${k}</b><button class="btn sm icon-only" data-act="isp-k" data-id="${esc(key)}|1" aria-label="One shelf more">+</button></div></div>
    ${own ? `<button class="btn sm" data-act="isp-k" data-id="${esc(key)}|auto" title="Let the shelf count follow the opening's height">Auto count</button>` : ''}
    ${inLeafIns(c, key)}
    <button class="btn sm" data-act="isp-join" data-id="${esc(pk)}|${j}" title="Take out the ${dir === 'v' ? 'partition' : 'fixed shelf'} ${j < par.inner.parts.length - 1 ? 'after' : 'before'} this opening and join it to the next one">Join with the next opening</button>
</aside>`;
}

// 0.64.657: what is in an inside opening (inserts with it.at = its key), each with an ×, and what can be put in it:
// a roll-out tray, roll-out or tray dividers, or one of the cabinet's waste bins or pull-outs moved into it.
const IN_PUT = [['rotray', 'Roll-out tray'], ['rollout', 'Roll-out'], ['traydiv', 'Tray dividers']];
function inLeafIns(c, key) {
  const ins = c.inserts || [], nm = it => (typeof intItemOf === 'function' && (intItemOf(it) || {}).name) || it.name || insertType(it.type).name;
  const here = ins.map((it, k) => [it, k]).filter(([it]) => it && String(it.at) === key);
  const mov = ins.map((it, k) => [it, k]).filter(([it]) => it && LINK_INS.includes(it.type) && String(it.at) !== key);
  return `<div class="in-leafins"><span class="eyebrow">In this opening</span>
    ${here.length ? here.map(([it, k]) => `<div class="fs-row"><span>${esc(nm(it))}</span><button class="btn sm" data-act="isp-unput" data-id="${k}" aria-label="Take ${esc(nm(it))} out of this opening">×</button></div>`).join('') : '<div class="note show">Nothing yet.</div>'}
    <div class="fs-adds">${typeof intEmptyBtn === 'function' ? intEmptyBtn(c, key) : ''}${IN_PUT.map(([t, l]) => `<button class="btn sm fs-add" data-act="isp-put" data-id="${esc(key)}|${t}" title="Add a ${l.toLowerCase()} to this opening">${typeof intPic === 'function' ? intPic(t) : ''}${l}</button>`).join('')}
    ${mov.map(([it, k]) => `<button class="btn sm fs-add" data-act="isp-put" data-id="${esc(key)}|ins:${k}" title="Move it into this opening; it keeps opening with its fronts">Put ${esc(nm(it))} here</button>`).join('')}</div>${typeof intPickSelect === 'function' ? intPickSelect(c, key) : ''}</div>`;
}
function inPut(c, key, what) {
  const ri = +String(key).split(IN_SEP)[0];
  if (what.startsWith('ins:')) { const it = (c.inserts || [])[+what.slice(4)]; if (it) it.at = key; return; }
  const T = insertType(what); if (!T) return;
  (c.inserts = c.inserts || []).push({ type: what, ...clone(T.def), ...(what === 'traydiv' ? {} : { n: 1 }), row: ri, at: key });
}
/* ---------- Actions ---------- */
function inPickOpen(c, q) { if (q && q.open) { ui.fsSel = q.open; ui.fsSelCab = c.id; const ri = +String(q.open).split(/[./]/)[0]; if (Number.isFinite(ri)) ui.qeRow = ri; } }
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-act^="isp-"]'); if (!b || b.disabled) return;
  const a = b.dataset.act, id = b.dataset.id || '', c = qeCab(); if (!c) return;
  e.stopPropagation(); e.preventDefault();
  if (a === 'isp-pick') {
    const s = inSel(), many = e.shiftKey || e.ctrlKey || e.metaKey || ui.inMany;
    ui.inSel = many ? (s.includes(id) ? s.filter(x => x !== id) : [...s, id]) : (s.length === 1 && s[0] === id ? [] : [id]);
    if (!many) inPickOpen(c, inPickParts(c).find(q => q.key === id));
    renderQuick(); return;
  }
  if (a === 'isp-none') { ui.inSel = []; renderQuick(); return; }
  if (a === 'isp-remove') { inRemoveSel(); return; }
  // Like Mozaik: a Split button splits the opening in two right away and opens the Section split box, whose picks redo it live.
  if (a === 'isp-box') {
    const j = id.lastIndexOf('|'), key = id.slice(0, j), dir = id.slice(j + 1);
    if (dir === 'g') {
      if (ui.inSplit && ui.inSplit.cab === c.id && ui.inSplit.key === key) { ui.inSplit = null; renderQuick(); return; }
      ui.inSplit = { cab: c.id, key, dir: 'h', n: 2, sep: 'fixed' }; inSplitLive(); return;
    }
    ui.inSplit = null; let msg = '';
    mutate(() => { msg = inSplitAs(c, key, dir, 2, 'fixed'); });
    if (msg) flash(msg); else { ui.fsSel = key + IN_SEP + '0'; ui.fsSelCab = c.id; ui.inSel = []; renderQuick(); }
    return;
  }
  if (a === 'isp-put') { const j = id.indexOf('|'); mutate(() => inPut(c, id.slice(0, j), id.slice(j + 1))); return; }
  if (a === 'isp-unput') { mutate(() => { const k = +id, it = (c.inserts || [])[k]; if (!it) return; if (LINK_INS.includes(it.type)) delete it.at; else c.inserts.splice(k, 1); }); return; }
  if (a === 'isp-boxset') { const [k, v] = id.split(':'); if (ui.inSplit) { ui.inSplit[k] = v; inSplitLive(); } return; }
  if (a === 'isp-box-close') { const o = ui.inSplit; ui.inSplit = null; if (o) { ui.fsSel = o.key + IN_SEP + '0'; ui.fsSelCab = o.cab; } renderQuick(); return; }
  if (a === 'isp-join') { const j = id.lastIndexOf('|'), key = id.slice(0, j); let k = +id.slice(j + 1); const par = inNode(c, key); if (par && par.inner && k >= par.inner.parts.length - 1) k--; mutate(() => inJoin(c, key, k)); ui.fsSel = key; ui.inSel = []; renderQuick(); return; }
  if (a === 'isp-k') {
    const j = id.lastIndexOf('|'), key = id.slice(0, j), v = id.slice(j + 1);
    mutate(() => { const n = inNode(c, key); if (!n) return; if (v === 'auto') delete n.k; else n.k = Math.max(0, Math.min(12, inShelfCount(c, key) + +v)); });
    return;
  }
}, true);
function inRemoveSel() {
  const c = qeCab(), sel = inSel(); if (!c || !sel.length) return;
  let n = 0; mutate(() => { n = inRemove(c, sel); });
  ui.inSel = []; flash(`Removed ${n} part${n > 1 ? 's' : ''}. Undo brings ${n > 1 ? 'them' : 'it'} back.`); renderQuick();
}
document.addEventListener('change', e => {
  const el = e.target; if (!el || !el.dataset) return;
  if (el.dataset.ispchange && el.value) {
    const c = qeCab(), sel = inSel(); if (!c || !sel.length) return; let msg = '';
    mutate(() => { msg = inChange(c, sel, el.value); });
    ui.inSel = []; if (msg) flash(msg); renderQuick(); return;
  }
  if (el.dataset.inspl !== undefined) {
    const o = ui.inSplit, k = el.dataset.inspl; if (!o) return;
    const v = k === 'sep' ? el.value : Math.max(2, Math.min(8, +el.value | 0)); if (k !== 'sep' && !el.value) return;
    if (o[k] === v) return; o[k] = v; inSplitLive(); return;
  }
  // Opening size: the typed width or height goes on the part that sets it and stays (locked); blank or * shares again.
  if (el.dataset.ispdim !== undefined) {
    const c = qeCab(), [key, dim] = el.dataset.ispdim.split('|'), nk = c && inDimKey(c, key, dim); if (!nk) return;
    const v = String(el.value).trim(), len = v === '' || v === '*' ? null : parseLen(v);
    if (len !== null && !(len > 0)) { flash('That is not a size.'); renderQuick(); return; }
    mutate(() => { const n = inNode(c, nk); if (!n) return; if (len === null) delete n.s; else n.s = r3(len); });
    return;
  }
  // Lock opening: its width and height keep their sizes now; unlocked they share what is left with the openings beside.
  if (el.dataset.isplock !== undefined) {
    const c = qeCab(), key = el.dataset.isplock; if (!c) return;
    const zn = (interiorLayout(c).inner || { zones: [] }).zones.find(z => z.key === key); if (!zn) return;
    mutate(() => [['w', zn.x1 - zn.x0], ['h', zn[1] - zn[0]]].forEach(([dim, v]) => {
      const nk = inDimKey(c, key, dim), n = nk && inNode(c, nk); if (!n) return;
      if (el.checked) n.s = r3(v); else delete n.s;
    }));
  }
}, true);
// Delete removes the picked parts; Escape unpicks them (Interior tab only).
document.addEventListener('keydown', e => {
  if (!ui.quick || ui.edTab !== 'interior' || !(ui.inSel || []).length) return;
  const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); inRemoveSel(); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); ui.inSel = []; renderQuick(); }
}, true);

/* ---------- Dragging a shelf or partition between split openings ---------- */
// 0.64.658 (Mozaik: "Drag divider to reposition"): a fixed or adjustable shelf or a partition between two split openings
// drags; the openings each side take the new sizes (both kept, so the others don't move). Snaps to 1/16".
// The extent of split part j of node key along its split ([lo, hi]: z bottom/top for 'h', x left/right for 'v').
function inPartSpan(lay, key, j, dir) {
  const pre = key + IN_SEP + j, zs = lay.inner.zones.filter(z => z.key === pre || z.key.startsWith(pre + IN_SEP));
  if (!zs.length) return null;
  return dir === 'v' ? [Math.min(...zs.map(z => z.x0)), Math.max(...zs.map(z => z.x1))] : [Math.min(...zs.map(z => z[0])), Math.max(...zs.map(z => z[1]))];
}
// Moves divider j of node key by d inches (right for 'v', down for 'h'): part j grows by d, part j+1 shrinks by d.
function inDragDivider(c, key, j, d) {
  const sp = (inNode(c, key) || {}).inner; if (!sp || !sp.parts[j + 1]) return;
  const lay = interiorLayout(c), A = inPartSpan(lay, key, j, sp.dir), B = inPartSpan(lay, key, j + 1, sp.dir); if (!A || !B) return;
  const a = A[1] - A[0], b = B[1] - B[0], dd = Math.max(1 - a, Math.min(b - 1, d));
  // A part that shares what is left keeps sharing when the other one can take the change.
  const P = sp.parts[j], Q = sp.parts[j + 1], set = q => +q.s > 0;
  if (set(P) || !set(Q)) P.s = r3(Math.round((a + dd) * 16) / 16);
  if (set(Q) || !set(P)) Q.s = r3(Math.round((b - dd) * 16) / 16);
}
let inDrag = null;
document.addEventListener('pointerdown', e => {
  const el = e.target.closest && e.target.closest('rect.in-part[data-id^="bd|"]'); if (!el || e.button !== 0) return;
  const c = qeCab(), [, key, j] = el.dataset.id.split('|'), sp = c && (inNode(c, key) || {}).inner; if (!sp) return;
  const svg = el.ownerSVGElement, m = svg && svg.getScreenCTM(); if (!m) return;
  inDrag = { c, key, j: +j, dir: sp.dir, el, svg, x: e.clientX, y: e.clientY, k: 1 / m.a, d: 0, moved: false };
}, true);
document.addEventListener('pointermove', e => {
  const g = inDrag; if (!g) return;
  const px = g.dir === 'v' ? e.clientX - g.x : e.clientY - g.y;
  if (!g.moved && Math.abs(px) < 4) return;
  g.moved = true; g.d = Math.round(px * g.k * 16) / 16;
  g.el.setAttribute('transform', g.dir === 'v' ? `translate(${g.d} 0)` : `translate(0 ${g.d})`); g.el.classList.add('on');
}, true);
document.addEventListener('pointerup', () => {
  const g = inDrag; inDrag = null; if (!g || !g.moved) return;
  // The click that follows the drag must not pick the part again.
  const stop = ev => { ev.stopPropagation(); ev.preventDefault(); }; document.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => document.removeEventListener('click', stop, true), 50);
  if (g.d) mutate(() => inDragDivider(g.c, g.key, g.j, g.d)); else renderQuick();
}, true);

/* ---------- 3D and elevation ---------- */
// The inside parts as boxes: [{ x0, x1, z0, z1, kind: 'part' | 'fixed' | 'adj' }] (z0 = bottom face).
function inDrawParts(lay) {
  const inr = lay.inner, t = lay.t; if (!inr) return [];
  return [...inr.parts.map(q => ({ x0: q.x, x1: q.x + t, z0: q.z0, z1: q.z1, kind: 'part' })),
    ...inr.shelves.filter(q => !q.tray && !q.open).map(q => ({ x0: q.x0, x1: q.x1, z0: q.z, z1: q.z + (q.t || t), kind: q.adj ? 'adj' : 'fixed' })),
    ...inr.zones.flatMap(zn => inLeafShelves(zn, lay.p).map(z => ({ x0: zn.x0, x1: zn.x1, z0: z, z1: z + (inr.sT || t), kind: 'adj' })))];
}
