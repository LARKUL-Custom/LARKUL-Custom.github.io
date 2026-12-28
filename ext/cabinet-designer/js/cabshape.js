/* ---------- Cabinet shapes: front, side and top outlines that change how the box is built ---------- */
// c.shape = { front, side, top }, each { pts, w, h } drawn in inches at the size w × h it was drawn for, and stretched with the cabinet.
// Front: x across from the left, y up from the floor. Side: x from the back (wall) to the front, y up. Top: x across, y out from the back.
const CAB_VIEWS = [['front', 'Front', 'Seen from the front: x across from the left, y up from the floor'], ['side', 'Side', 'Seen from the left end: x from the wall out to the front, y up'], ['top', 'Top', 'Seen from above: x across from the left, y out from the wall']];
const CAB_SHAPE_PRESETS = {
  front: [
    ['farmU', 'Farm sink U (top cut out between the sides)', (W, H) => [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: W - 3, y: H }, { x: W - 3, y: H - 10 }, { x: 3, y: H - 10 }, { x: 3, y: H }, { x: 0, y: H }]],
    ['valance', 'Arched bottom (valance)', (W, H) => [{ x: 0, y: 0, b: -Math.min(4, H / 6) }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }]],
  ],
  side: [
    ['farm', 'Farm sink notch (front top)', (D, H) => [{ x: 0, y: 0 }, { x: D, y: 0 }, { x: D, y: H - 10 }, { x: D - 3, y: H - 10 }, { x: D - 3, y: H }, { x: 0, y: H }]],
    ['slope', 'Sloped top (lower at the front)', (D, H) => [{ x: 0, y: 0 }, { x: D, y: 0 }, { x: D, y: H - 6 }, { x: 0, y: H }]],
    ['round', 'Rounded front top corner', (D, H) => [{ x: 0, y: 0 }, { x: D, y: 0 }, { x: D, y: H, r: Math.min(6, D / 3) }, { x: 0, y: H }]],
  ],
  top: [
    ['clipL', 'Angled left end', (W, D) => [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: D }, { x: Math.min(W / 2, D / 2), y: D }, { x: 0, y: D / 2 }]],
    ['clipR', 'Angled right end', (W, D) => [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: D / 2 }, { x: W - Math.min(W / 2, D / 2), y: D }, { x: 0, y: D }]],
    ['bow', 'Bow front', (W, D) => [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: D - 2, b: 2 }, { x: 0, y: D - 2 }]],
  ],
};
const cabShapeDims = (c, v) => v === 'front' ? [c.w, c.h] : v === 'side' ? [c.d, c.h] : [c.w, c.d];
const hasCabShape = c => angledCorner(c) || (!!c.shape && CAB_VIEWS.some(([v]) => ((c.shape[v] || {}).pts || []).length));
const cabShapeOf = (c, v) => v === 'top' ? cabTopShape(c) : (c.shape || {})[v];
// The drawn points stretched to the cabinet's size now.
function cabShapePts(c, v) {
  const s = cabShapeOf(c, v); if (!s || !(s.pts || []).length) return null;
  const [W, H] = cabShapeDims(c, v), kx = s.w > 0 ? W / s.w : 1, ky = s.h > 0 ? H / s.h : 1;
  return s.pts.map(p => ({ ...p, x: p.x * kx, y: p.y * ky }));
}
// The outline (rounds and bulges turned into points), or the plain rectangle.
function cabOutline(c, v) {
  const pts = cabShapePts(c, v), [W, H] = cabShapeDims(c, v);
  return pts ? shapeOutline(pts) : [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }];
}
// Where a polygon crosses the line x = v (axis 'x', giving y ranges) or y = v (axis 'y', giving x ranges), inside spans in order.
function polySpans(o, axis, v) {
  const hits = [];
  for (let i = 0; i < o.length; i++) {
    const a = o[i], b = o[(i + 1) % o.length], pa = axis === 'x' ? a.x : a.y, pb = axis === 'x' ? b.x : b.y, qa = axis === 'x' ? a.y : a.x, qb = axis === 'x' ? b.y : b.x;
    if ((pa <= v && pb > v) || (pb <= v && pa > v)) hits.push(qa + (v - pa) / (pb - pa) * (qb - qa));
  }
  hits.sort((a, b) => a - b);
  const out = []; for (let i = 0; i + 1 < hits.length; i += 2) if (hits[i + 1] - hits[i] > 1e-6) out.push([hits[i], hits[i + 1]]);
  return out;
}
const longest = spans => spans.reduce((m, s) => !m || s[1] - s[0] > m[1] - m[0] ? s : m, null);
// Overlap of span lists with one range.
const spansIn = (spans, a, b) => spans.map(([s0, s1]) => [Math.max(s0, a), Math.min(s1, b)]).filter(([s0, s1]) => s1 - s0 > 1e-6);
// Clip a polygon to a box (Sutherland–Hodgman; the box is convex, so any polygon clips cleanly).
function clipPoly(o, x0, x1, y0, y1) {
  const edge = (pts, inside, cut) => { const out = []; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], pi = inside(p), qi = inside(q); if (pi) out.push(p); if (pi !== qi) out.push(cut(p, q)); }); return out; };
  const lerpX = (p, q, x) => ({ x, y: p.y + (q.y - p.y) * (x - p.x) / (q.x - p.x) }), lerpY = (p, q, y) => ({ x: p.x + (q.x - p.x) * (y - p.y) / (q.y - p.y), y });
  let r = o;
  r = edge(r, p => p.x >= x0 - 1e-9, (p, q) => lerpX(p, q, x0)); if (!r.length) return r;
  r = edge(r, p => p.x <= x1 + 1e-9, (p, q) => lerpX(p, q, x1)); if (!r.length) return r;
  r = edge(r, p => p.y >= y0 - 1e-9, (p, q) => lerpY(p, q, y0)); if (!r.length) return r;
  r = edge(r, p => p.y <= y1 + 1e-9, (p, q) => lerpY(p, q, y1));
  return r.map(p => ({ x: r3(p.x), y: r3(p.y) })).filter((p, i, a) => { const q = a[(i + 1) % a.length]; return Math.abs(p.x - q.x) > 1e-4 || Math.abs(p.y - q.y) > 1e-4; });
}
const polyBox = o => { const xs = o.map(p => p.x), ys = o.map(p => p.y); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; };
const isRect = (o, b) => o.length === 4 && o.every(p => (Math.abs(p.x - b.x0) < 1e-3 || Math.abs(p.x - b.x1) < 1e-3) && (Math.abs(p.y - b.y0) < 1e-3 || Math.abs(p.y - b.y1) < 1e-3));
// The shaped box in cabinet coordinates (x across, y up, z from the back): each panel's outline, for the cut list and 3D.
// sides: [{ x0, poly in (z, y) }]; bottom, top, stretchers: [{ y0, poly in (x, z) }]; back: poly in (x, y).
function cabShapedBox(c, p, t, bt, tk, sideBottom, dd = 0) {
  const bottomY = tk;
  const W = c.w, H = c.h, D = c.d, fo = cabOutline(c, 'front'), so = cabOutline(c, 'side'), to = cabOutline(c, 'top'), sw = p.stretcherWidth, warn = [];
  // The bottom, top and stretchers stop at the inside of any panel standing on a typed edge (a corner's end panel),
  // so they don't run into it (found by the 2026-11-09 build check: they ran under it by its thickness).
  const toIn = cabTopInside(c, t, bt);
  const out = { sides: [], bottom: [], top: [], stretchers: [], back: null, warn };
  // Sides: the side outline, cut to how deep the top shape is at that end and how tall the front shape is there.
  [['L', 0], ['R', W - t]].forEach(([k, x0]) => {
    const xc = x0 + t / 2, dz = longest(polySpans(to, 'x', xc)), hy = longest(polySpans(fo, 'x', xc));
    if (!dz || !hy) { warn.push(`The ${k === 'L' ? 'left' : 'right'} side is cut away by the shape.`); return; }
    const poly = clipPoly(so, dz[0], dz[1], Math.max(sideBottom, hy[0]), hy[1]);
    if (poly.length >= 3) out.sides.push({ k, x0, poly });
  });
  // A panel lying flat at height y: across, where the front shape is solid there; deep, where the side shape is solid there; cut to the top shape.
  const flat = (y, list, zLim, full) => {
    const xs = full ? [[t, W - t]] : spansIn(polySpans(fo, 'y', y), t, W - t), zs = longest(polySpans(so, 'y', y)); if (!zs) return;
    const z0 = Math.max(zs[0], zLim ? zLim[0] : -1e9), z1 = Math.min(zs[1], zLim ? zLim[1] : 1e9); if (z1 - z0 < 0.5) return;
    xs.forEach(([a, b]) => { if (b - a < 3) return; const poly = clipPoly(toIn, a, b, z0, z1); if (poly.length >= 3) list.push({ y0: y - t / 2, poly }); });
  };
  flat(bottomY + t / 2, out.bottom);
  if ((c.construction || {}).top === 'stretchers') {
    // Front stretcher sits at the front of what is left at the top (behind a farm sink apron), and pieces under 3" are left out; the rear one stays at the back, full width.
    const zs = longest(polySpans(so, 'y', H - t / 2));
    if (zs) {
      // 2026-12-27 (shaped audit #3): the rear stretcher sits where the plain box puts it. When it runs out to the back
      // edge with the back in a groove in it (rearStretcherAt), it was still put in front of the back, so its groove
      // fell off it and the back ran into it.
      const ra = rearStretcherAt(p, D, D - p.backInset - bt, bt), rb = p.backInset + bt, rz = ra ? [0, sw] : [rb, rb + sw];
      // The front one never runs over the rear one (a sloped top left both on the same 1 1/2" at the back).
      const before = out.stretchers.length;
      flat(H - t / 2, out.stretchers, [Math.max(zs[0], zs[1] - sw, rz[1]), zs[1]]);
      out.stretchers.slice(before).forEach(s => { s.name = 'Front stretcher'; });
      const n0 = out.stretchers.length;
      flat(H - t / 2, out.stretchers, rz, true);
      out.stretchers.slice(n0).forEach(s => { s.name = 'Rear stretcher'; });
    }
  } else flat(H - t / 2, out.top);
  if (!out.bottom.length) warn.push('The shape leaves no room for a bottom.');
  // Back: the front shape inside the box.
  // The back runs only where the top shape reaches the wall (0.63.72: a corner's cut-off back corner has its own back).
  const onWall = (to || []).filter(q => Math.abs(q.y) < 0.01).map(q => q.x), bx0 = onWall.length && Math.min(...onWall) > 0.01 ? Math.min(...onWall) : t - dd, bx1 = onWall.length && Math.max(...onWall) < W - 0.01 ? Math.max(...onWall) : W - t + dd;
  const back = clipPoly(fo, bx0, bx1, bottomY + t - dd, H - t + dd); if (back.length >= 3) out.back = back;
  return out;
}

// How thick the panel on a typed edge is, and whether it stands inside the edge (a door is applied outside it).
function edgePanelThick(c, type, t, bt) {
  if (type === 'back') return bt;
  if (type === 'fin') return (mat(panelFor(c).mat) || { thick: t }).thick;
  return type === 'unfin' ? t : 0;
}
// The top shape with each typed edge moved in by its panel's thickness: what is left for the flat panels inside it.
function cabTopInside(c, t, bt) {
  const to = cabOutline(c, 'top'), E = cabTopEdges(c);
  if (!E.length || !E.some(e => e.type && edgePanelThick(c, e.type, t, bt) > 0) || E.some(e => e.curved)) return to;
  const n = E.length, line = E.map(e => { const d = e.type ? edgePanelThick(c, e.type, t, bt) : 0; return { n: e.n, c: e.a.x * e.n.x + e.a.y * e.n.y - d, a: e.a }; });
  // Each corner is where its two edges' lines cross; straight-on edges (no turn) keep the point moved in along the normal.
  return E.map((e, i) => {
    const A = line[(i + n - 1) % n], B = line[i], det = A.n.x * B.n.y - A.n.y * B.n.x;
    if (Math.abs(det) < 1e-9) return { x: e.a.x - B.n.x * (B.a.x * B.n.x + B.a.y * B.n.y - B.c), y: e.a.y - B.n.y * (B.a.x * B.n.x + B.a.y * B.n.y - B.c) };
    return { x: (A.c * B.n.y - B.c * A.n.y) / det, y: (A.n.x * B.c - B.n.x * A.c) / det };
  });
}
// Where a typed edge's panel runs: it stops at the inside of a box side it meets (the left or right side of the cabinet),
// so it butts against the side instead of running through it. a, b and L along the edge, as cut.
function edgePanelSpan(c, e, t) {
  const E = cabTopEdges(c), n = E.length, W = c.w, eq = (u, v) => Math.abs(u - v) < 0.05;
  const boxSide = q => !q.type && eq(q.a.x, q.b.x) && (eq(q.a.x, 0) || eq(q.a.x, W));
  const ux = (e.b.x - e.a.x) / (e.L || 1), uy = (e.b.y - e.a.y) / (e.L || 1);
  const cut = q => { if (!boxSide(q)) return 0; const s = Math.abs(ux); return s > 0.05 ? t / s : 0; };
  const da = cut(E[(e.i + n - 1) % n]), db = cut(E[(e.i + 1) % n]);
  return { a: { x: e.a.x + ux * da, y: e.a.y + uy * da }, b: { x: e.b.x - ux * db, y: e.b.y - uy * db }, L: r3(e.L - da - db) };
}
// Holes for an end panel on a typed edge (fin / unfin): the bottom and top join into its face like they join a side,
// with the template for that kind of end, and the box side it butts against is drilled into its edge.
function edgeJoin(c, parts, k) {
  const E0 = cabTopEdges(c), E = E0.filter(e => (e.type === 'fin' || e.type === 'unfin') && !e.curved); if (!E.length) return;
  const { t, sh, zIn0, zIn1, H, spots, jx, jFor, W } = k, mine = q => q.cabId === c.id;
  E.forEach(e => {
    const pt = parts.find(q => mine(q) && q.edgeType === e.type && q.edgeI === e.i); if (!pt) return;
    const J = hw(cabSet(c, e.type === 'fin' ? 'jointF' : 'jointU')); if (!J || J.kind !== 'joint') return;
    const plain = { ...J, fastener: ['tabslot', 'ledge', 'route'].includes(J.fastener) ? 'holes' : J.fastener }, fem = [], sp = edgePanelSpan(c, e, t);
    const keep = { a: jx.a, b: jx.b, type: jx.type, side: jx.side, off: jx.off };
    [['Bottom', 'bottom', zIn0 - t / 2], ['Top', 'top', zIn1 + t / 2]].forEach(([name, type, z]) => {
      // (a Top nailer is not a top: 2026-12-27, a stretcher base's end panel got dowels for a top it doesn't have)
      if (!parts.some(q => mine(q) && (q.name === name || new RegExp(`^${name} \\d+$`).test(q.name)))) return;
      jx.a = 0; jx.b = sp.L; jx.type = type; jx.side = null; jx.off = 0; jx.zr = undefined;
      jtFasten(plain, fem, null, 0, 'W1', jtSpots(plain, type, 0, sp.L, spots, t).map(y => ({ x: r3(z - sh), y: r3(y), m: y })), `${J.name} (${name.toLowerCase()})`, jx);
    });
    pt.ops.push(...fem);
    // The box side the panel butts against: holes through it into the panel's end, up its height.
    const En = E0.length, ends = [[sp.a, e.a, E0[(e.i + En - 1) % En]], [sp.b, e.b, E0[(e.i + 1) % En]]].filter(([s, o]) => Math.hypot(s.x - o.x, s.y - o.y) > 0.01);
    ends.forEach(([s, , q]) => {
      const name = s.x < W / 2 ? 'Left side' : 'Right side', side = parts.find(q => mine(q) && q.name === name), Js = jFor(name === 'Left side' ? 'L' : 'R'); if (!side || !Js) return;
      const Jp = { ...Js, fastener: ['tabslot', 'ledge', 'route'].includes(Js.fastener) ? 'holes' : Js.fastener }, f2 = [];
      // The side's y runs from its own front edge; the panel's middle is half its thickness in from the edge line.
      // 0.64.300 (cabinet build guard, 2026-12-08): the side's front edge is where the box side's edge of the top shape
      // ends at the front (never past the box front behind a face frame). Before, it was taken as the cabinet's depth less
      // how much shorter the side is, which only holds for a side cut short at the front: on 45° and 90° corners the side is
      // short at the BACK (the 6" angled back), so the return end's 6 dowel holes were drilled 5 1/4" off the side.
      const ff = typeof faceFrame === 'function' ? faceFrame(c) : null, boxFront = c.d - (ff ? ff.thick : 0);
      // 2026-12-27 (shaped audit #4): the side's front is where the shaped side really ends (cabShapedBox cuts it square at
      // its middle, so on an angled end it is past the corner of the top shape), and the dowels go in the middle of where
      // the panel's end and the side are both solid. The panel there runs from the edge line (s, where its span ends) in by
      // its thickness measured along the side (more on an angled edge). The middle of the edge only holds for a square
      // return; on the angled end of a clipped cabinet the 6 dowels went 5 5/8" in front of the side.
      const sp0 = k.box && k.box.of.get(side), front = Math.min(boxFront, sp0 ? polyBox(sp0.poly).x1 : q ? Math.max(q.a.y, q.b.y) : boxFront);
      const ny = Math.max(0.1, Math.abs(e.n.y)), lo = s.y - t / ny, hi = Math.min(s.y, front), inY = r3(front - (hi > lo ? (lo + hi) / 2 : s.y - t / 2 / ny));
      jx.a = undefined; jx.b = undefined; jx.type = 'divider'; jx.side = null; jx.off = 0; jx.zr = undefined;
      jtFasten(Jp, f2, null, 0, 'W1', jtSpots(Jp, 'divider', zIn0, zIn1, spots, t).map(z => ({ x: r3(z - sh), y: inY, m: z })), `${Js.name} (${pt.name.toLowerCase()})`, jx);
      side.ops.push(...f2);
    });
    Object.assign(jx, keep);
  });
}

// Hinge mounting plates for a corner door that hinges on an end panel: each plate is measured back from the panel's end
// at the door. The panel is drawn seen from its inside face like a left side (y runs from front to back as you look at
// it), so y counts from whichever end that view puts first.
function edgePlates(c, parts, list, hg0, t, sh, warn) {
  const E = cabTopEdges(c).filter(e => (e.type === 'fin' || e.type === 'unfin') && !e.curved), mine = q => q.cabId === c.id;
  list.forEach(({ p, z, hg: h1 }) => { const hg = h1 || hg0;
    let best = null;
    E.forEach(e => {
      const sp = edgePanelSpan(c, e, t);
      [[sp.a, 0], [sp.b, sp.L]].forEach(([q, s0]) => { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < 1 && (!best || d < best.d)) best = { d, e, sp, s0 }; });
    });
    const pt = best && parts.find(q => mine(q) && q.edgeType === best.e.type && q.edgeI === best.e.i);
    if (!pt) { warn.push('A corner door hinges where there is no panel to take its mounting plates. Drill them by hand.'); return; }
    const { e, sp, s0 } = best, dx = (e.b.x - e.a.x) / (e.L || 1), dy = (e.b.y - e.a.y) / (e.L || 1);
    const rev = dy * -e.n.x - dx * -e.n.y > 0;
    hg.plateHoles.forEach(ph => {
      const s = s0 === 0 ? ph.y * MM : sp.L - ph.y * MM;
      pt.ops.push({ type: 'bore', x: r3(z - sh + ph.dz * MM), y: r3(rev ? sp.L - s : s), dia: ph.dia * MM, depth: ph.depth * MM, face: 'inside', why: 'hinge plate' });
    });
  });
}

/* ---------- Editing a cabinet shape ---------- */
// Open the shape editor on one view of a cabinet; Save shape brings it back.
function editCabShape(c, v) {
  const [W, H] = cabShapeDims(c, v), pts = cabShapePts(c, v);
  ui.desMode = 'shape'; ui.shapeSel = null;
  S.shapeDesign = { sourceLib: null, editShape: null, forCab: { id: c.id, view: v }, name: `${LBL[c.id] || c.name} ${v}`, plane: v === 'top' ? 'flat' : 'upright', pts: clone(pts || [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }]), thick: 0.75, mat: S.materials[0].id };
}
// Small drawing of one view, with the cabinet's plain box dashed behind it.
function cabShapeSVG(c, v, size = 150) {
  const [W, H] = cabShapeDims(c, v), o = cabOutline(c, v), k = Math.max(W, H), pad = k * 0.06, flip = v !== 'top';
  const Y = y => flip ? H - y : y;
  return `<svg viewBox="${-pad} ${-pad} ${W + 2 * pad} ${H + 2 * pad}" style="max-height:${size}px;max-width:100%" aria-hidden="true"><rect class="cs-box nss" x="0" y="0" width="${W}" height="${H}"/><polygon class="cs-shape nss" points="${o.map(p => `${r3(p.x)},${r3(Y(p.y))}`).join(' ')}"/></svg>`;
}
// One view drawn big, like Mozaik's Shape tab: the wall behind it (top view), the plain box dashed, and every edge's length.
function cabShapeBig(c, v) {
  const [W, H] = cabShapeDims(c, v), o = cabOutline(c, v), k = Math.max(W, H), pad = k * 0.14, flip = v !== 'top', fs = k / 26;
  const Y = y => flip ? H - y : y, P = o.map(p => ({ x: p.x, y: Y(p.y) })), cx = P.reduce((a, p) => a + p.x, 0) / P.length, cy = P.reduce((a, p) => a + p.y, 0) / P.length;
  let dims = '';
  P.forEach((a, i) => { const b = P[(i + 1) % P.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.2 || (v === 'top' && Math.abs(a.y) < 0.01 && Math.abs(b.y) < 0.01)) return; let nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L; const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; if (nx * (mx - cx) + ny * (my - cy) < 0) { nx = -nx; ny = -ny; } dims += `<text class="cs-dim" x="${r3(mx + nx * fs * 1.1)}" y="${r3(my + ny * fs * 1.1)}" font-size="${r3(fs)}" text-anchor="middle" dominant-baseline="central">${fmtLen(L, 1)}</text>`; });
  const wall = v === 'top' ? `<rect class="cs-wall" x="${r3(-pad * 0.8)}" y="${r3(-pad * 0.75)}" width="${r3(W + pad * 1.6)}" height="${r3(pad * 0.75)}"/><text class="cs-wlbl" x="${r3(W / 2)}" y="${r3(-pad * 0.37)}" font-size="${r3(fs * 0.9)}" text-anchor="middle" dominant-baseline="central">Wall</text>`
    : v === 'side' ? `<rect class="cs-wall" x="${r3(-pad * 0.75)}" y="${r3(-pad * 0.4)}" width="${r3(pad * 0.75)}" height="${r3(H + pad * 0.8)}"/>` : '';
  const floor = v !== 'top' ? `<line class="cs-floor" x1="${r3(-pad)}" x2="${r3(W + pad)}" y1="${r3(H)}" y2="${r3(H)}"/>` : '';
  return `<svg class="cs-big" viewBox="${r3(-pad)} ${r3(-pad)} ${r3(W + 2 * pad)} ${r3(H + 2 * pad)}" preserveAspectRatio="xMidYMid meet" aria-label="${v} shape">${wall}${floor}<rect class="cs-box nss" x="0" y="0" width="${W}" height="${H}"/><polygon class="cs-shape big nss" points="${P.map(p => `${r3(p.x)},${r3(p.y)}`).join(' ')}"/>${dims}</svg>`;
}
// A preset as a small picture button.
function cabPresetPic(c, v, pr) {
  const [W, H] = cabShapeDims(c, v), pts = pr[2](W, H), k = Math.max(W, H), flip = v !== 'top';
  return `<svg viewBox="${-k * 0.05} ${-k * 0.05} ${W + k * 0.1} ${H + k * 0.1}" aria-hidden="true"><polygon points="${pts.map(p => `${r3(p.x)},${r3(flip ? H - p.y : p.y)}`).join(' ')}"/></svg>`;
}
function cabShapeTab(c) {
  const sh = c.shape || {}, v = CAB_VIEWS.some(([k]) => k === ui.csView) ? ui.csView : 'top', [, l, hint] = CAB_VIEWS.find(([k]) => k === v), on = !!(sh[v] && (sh[v].pts || []).length);
  return `<div class="cs-wrap"><div class="cs-tabs" role="tablist">${[['top', 'Top'], ['front', 'Front'], ['side', 'Side']].map(([k, n]) => `<button role="tab" data-act="cs-view" data-id="${k}" aria-selected="${v === k}">${n}${(sh[k] && (sh[k].pts || []).length) ? ' •' : ''}</button>`).join('')}</div>
    <div class="cs-main"><div class="cs-draw"><div class="cs-cap">${l} shape <span class="muted">${esc(hint)}</span></div>${cabShapeBig(c, v)}</div>
    <div class="cs-side"><div class="row-actions"><button class="btn primary" data-act="cab-shape-edit" data-id="${c.id}:${v}">${icon('ruler')}Edit ${l.toLowerCase()} shape</button>${v === 'top' ? `<button class="btn" data-act="te-start" data-id="${c.id}">Edit on the floor plan</button>` : ''}</div>
      <div class="eyebrow">Start from</div><div class="cs-presets"><button class="cs-pre${on ? '' : ' on'}" data-act="cab-shape-clear" data-id="${c.id}:${v}" title="Plain box"><svg viewBox="-1 -1 12 9" aria-hidden="true"><polygon points="0,0 10,0 10,7 0,7"/></svg><span>Plain box</span></button>${CAB_SHAPE_PRESETS[v].map(pr => `<button class="cs-pre${on && sh[v].preset === pr[0] ? ' on' : ''}" data-act="cs-preset" data-id="${c.id}:${v}:${pr[0]}" title="${esc(pr[1])}">${cabPresetPic(c, v, pr)}<span>${esc(pr[1])}</span></button>`).join('')}</div>
      ${v === 'top' && on ? cabEdgeTypes(c) : ''}
      <div class="note">The sides, bottom, top, stretchers and back are cut to the shape in the cut list, the CNC file and 3D.</div></div></div></div>`;
}
function cabPresetApply(id) {
  const [cid, v, k] = id.split(':'), c = cab(cid), pr = c && (CAB_SHAPE_PRESETS[v] || []).find(x => x[0] === k); if (!pr) return;
  const [W, H] = cabShapeDims(c, v);
  mutate(() => { c.shape = c.shape || {}; c.shape[v] = { pts: pr[2](W, H).map(p => ({ ...p, x: r3(p.x), y: r3(p.y) })), w: W, h: H, preset: pr[0] }; });
  if (ui.quick) renderQuick();
}

document.addEventListener('change', e => {
  const el = e.target.closest && e.target.closest('select.cs-preset'); if (!el || !el.value) return;
  const [id, v] = el.dataset.id.split(':'), c = cab(id), pr = c && (CAB_SHAPE_PRESETS[v] || []).find(x => x[0] === el.value); if (!pr) return;
  const [W, H] = cabShapeDims(c, v);
  mutate(() => { c.shape = c.shape || {}; c.shape[v] = { pts: pr[2](W, H).map(p => ({ ...p, x: r3(p.x), y: r3(p.y) })), w: W, h: H, preset: pr[0] }; });
  if (ui.quick) renderQuick();
});

/* ---------- Cut list and 3D ---------- */
// Replace the plain box panels with shaped ones: the sides, bottom, top or stretchers and back follow the outlines.
function applyCabShape(c, parts, k) {
  const { p, t, bt, tk, sh, D, dd, warn } = k, box = cabShapedBox(c, p, t, bt, tk, sh, dd), mine = q => q.cabId === c.id;
  // Each shaped part and the piece of the shaped box it was cut from, for the joints made after (cabShapeMeet, cabShapeTidy).
  box.of = new Map(); box.lost = []; box.backY = D - p.backInset - bt; box.bt = bt; box.t = t; box.D = D; box.W = c.w; box.sh = sh;
  warn.push(...box.warn);
  const take = name => { const i = parts.findIndex(q => mine(q) && q.name === name); return i < 0 ? null : parts.splice(i, 1)[0]; };
  const insert = (q, at) => parts.splice(at, 0, q);
  // A flat panel (bottom, top, stretcher) from its outline in (x across, z from the back); its ops are measured from the front edge.
  // The plain part's machining is measured from its own front edge: the cabinet front, except for a rear stretcher, which
  // starts back where the plain box puts it (2026-12-27: its back groove was moved by the whole depth and fell off).
  const backY = D - p.backInset - bt, rsa = rearStretcherAt(p, D, backY, bt), srcFront = name => name === 'Rear stretcher' ? (rsa ? rsa.y0 : backY - p.stretcherWidth) : 0;
  const flatPart = (src, pc, name) => {
    const b = polyBox(pc.poly), L = r3(b.x1 - b.x0), W = r3(b.y1 - b.y0), dy = D - b.y1 - srcFront(src.name), dx = b.x0 - t;
    const ops = src.ops.map(o => ({ ...o, ...(o.x1 !== undefined ? { x1: 0, x2: L } : {}), ...(o.y1 !== undefined ? { y1: r3(o.y1 - dy), y2: r3(o.y2 - dy) } : {}), ...(o.x !== undefined ? { x: r3(o.x - dx) } : {}), ...(o.y !== undefined && o.y1 === undefined ? { y: r3(o.y - dy) } : {}) }))
      .filter(o => (o.y1 === undefined || (o.y1 > 0 && o.y1 < W)) && (o.y === undefined || (o.y > 0 && o.y < W && o.x > 0 && o.x < L)));
    const q = { ...src, name, L, W, ops, outline: isRect(pc.poly, b) ? undefined : pc.poly.map(q => ({ x: r3(q.x - b.x0), y: r3(q.y - b.y0) })) };
    box.of.set(q, pc); return q;
  };
  // Sides: outline in (z from the back, y up); part length runs up from the bottom of the side, width across the depth.
  ['Left side', 'Right side'].forEach((name, i) => {
    const at = parts.findIndex(q => mine(q) && q.name === name), src = take(name); if (!src) return;
    const pc = box.sides.find(s => s.k === (i ? 'R' : 'L')); if (!pc) return;
    const b = polyBox(pc.poly), L = r3(b.y1 - b.y0), W = r3(b.x1 - b.x0), dx = b.y0 - sh, dy = D - b.x1;
    const inside = (x, y) => inPoly({ x: D - (y + dy), y: x + dx + sh }, pc.poly);
    const shaped = !isRect(pc.poly, b);
    if (shaped && src.ops.some(o => o.type === 'notch')) warn.push(`${name}: the toe kick notch is not cut on a shaped side. Use cabinet feet or cut it by hand.`);
    // A plain side that is shallower than the cabinet (the open end of a corner) keeps the holes drilled from the front
    // (shelf pins, hinge plates, runners) that far from its own front edge; the ones from the back move with the back.
    const fromFront = o => !shaped && dy > 0.01 && o.type === 'bore' && o.y !== undefined && o.y <= D / 2;
    const ops = src.ops.filter(o => !(shaped && o.type === 'notch')).map(o => ({ ...o, ...(o.x !== undefined ? { x: r3(o.x - dx) } : {}), ...(o.y !== undefined ? { y: fromFront(o) ? o.y : r3(o.y - dy) } : {}), ...(o.x1 !== undefined ? { x1: r3(Math.max(0, o.x1 - dx)), x2: r3(Math.min(L, o.x2 - dx)) } : {}), ...(o.y1 !== undefined ? { y1: r3(o.y1 - dy), y2: r3(o.y2 - dy) } : {}) }))
      .filter(o => o.x === undefined || o.y === undefined || inside(o.x, o.y))
      // The back's dado on a side that stops short of the back (a corner's side behind its angled back, or a clipped back
      // corner) is left off: no back goes there (2026-12-27: it was kept, 35" back on a 30 3/8" side).
      .filter(o => !(o.type === 'groove' && o.why === 'back dado' && (o.y1 < 0 || o.y1 > W)));
    const q = { ...src, L, W, ops, outline: shaped ? pc.poly.map(q => ({ x: r3(q.y - b.y0), y: r3(q.x - b.x0) })) : undefined };
    box.of.set(q, pc); insert(q, at);
  });
  // Bottom, top and stretchers: one part per piece the shape leaves.
  const flats = (names, list) => names.forEach(name => {
    const at = parts.findIndex(q => mine(q) && q.name === name), src = take(name); if (!src) return;
    const mine2 = list.filter(pc => !pc.name || pc.name === name);
    mine2.forEach((pc, j) => insert(flatPart(src, pc, mine2.length > 1 ? `${name} ${j + 1}` : name), at + j));
  });
  flats(['Bottom'], box.bottom); flats(['Top'], box.top); flats(['Front stretcher', 'Rear stretcher'], box.stretchers);
  // Back: outline in (x across, y up); length runs up, width across.
  const at = parts.findIndex(q => mine(q) && q.name === 'Back'), src = take('Back');
  if (src && box.back) {
    const b = polyBox(box.back);
    insert({ ...src, L: r3(b.y1 - b.y0), W: r3(b.x1 - b.x0), outline: isRect(box.back, b) ? undefined : box.back.map(q => ({ x: r3(q.y - b.y0), y: r3(q.x - b.x0) })) }, at);
  }
  return box;
}
// 2026-12-27 (shaped audit #2): where a panel really meets a box side on a shaped cabinet. The joints were laid out for
// the plain box after the shape had cut the parts, so a stretcher on an angled end was doweled 5 5/8" in front of a side
// that stops 12" back, and a wall's top into a sloped side above where the side ends. This gives joinSides the part of
// the joint where the panel's end (its own outline there) and the side (its outline at that height) are both solid:
// a and b from the box front, the side's own front (off) and the panel's own front (m0, where its edge holes count from),
// or a shorter zr for a panel standing up (a nailer). null: they don't meet, so that end gets no joint (cabShapeTidy says so).
// Everything is in z out from the wall, the frame cabShapedBox cuts in.
function cabShapeMeet(box, pt, sp, end, fx, zr, a, b, jy) {
  const { t, D, W } = box, side = box.of.get(sp), sideName = end === 'L' ? 'left' : 'right';
  if (!side) return { a, b, zr, m0: a, off: sp.outline ? 0 : Math.max(0, r3(D - sp.W)) };
  const sb = polyBox(side.poly), off = r3(D - sb.x1), lost = () => { box.lost.push(`${pt.name}: its ${sideName} end meets no side (or too little of one to fasten into), so it has no joint there`); return null; };
  // Of a list of spans, the one that overlaps lo..hi the most, cut to it.
  const best = (spans, lo, hi) => spans.map(([u, v]) => [Math.max(u, lo), Math.min(v, hi)]).reduce((m, s) => !m || s[1] - s[0] > m[1] - m[0] ? s : m, null);
  if (zr) {
    const z = D - jy, hs = best(polySpans(side.poly, 'x', z), zr[0], zr[1]);
    if (!hs || hs[1] - hs[0] < 0.5) return lost();
    return { a, b, off, m0: a, zr: Math.abs(hs[0] - zr[0]) < 1e-6 && Math.abs(hs[1] - zr[1]) < 1e-6 ? zr : [r3(hs[0]), r3(hs[1])] };
  }
  let z0 = D - b, z1 = D - a, m0 = a;
  const pc = box.of.get(pt);
  if (pc) {
    // A shaped flat panel: its own outline at this end (it may stop short of the side, at an angled face).
    const pb = polyBox(pc.poly), xe = end === 'L' ? pb.x0 : pb.x1; if (Math.abs(xe - (end === 'L' ? t : W - t)) > 0.02) return lost();
    const zs = longest(polySpans(pc.poly, 'x', end === 'L' ? xe + 0.01 : xe - 0.01)); if (!zs) return lost();
    // It runs where its piece runs (a front stretcher behind a farm sink notch has moved back), never into the back's groove.
    z0 = Math.max(D - box.backY, zs[0]); z1 = zs[1]; m0 = r3(D - pb.y1);
  }
  const zs = best(polySpans(side.poly, 'y', fx), z0, z1);
  if (!zs || zs[1] - zs[0] < 0.5) return lost();
  return { a: r3(D - zs[1]), b: r3(D - zs[0]), off, m0, zr };
}
// 2026-12-27 (shaped audit #2): the last word on a shaped cabinet's machining. A hole, edge hole or groove made for the
// plain box that the shape has cut away is left off (a groove is cut back to the part), and the build says how many and
// what they were for, so nothing is drilled in the air or routed into the next part on the sheet. The parts checked are
// the ones the shape cut (box.of) and any part with its own outline.
function cabShapeTidy(c, parts, box, warn, fronts) {
  cabShapeFits(c, parts, box, warn, fronts);
  const near = (poly, x, y, e) => { for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, u = l2 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)) : 0; if (Math.hypot(x - a.x - dx * u, y - a.y - dy * u) < e) return true; } return false; };
  const typed = cabTopEdges(c).some(e => e.type === 'fin' || e.type === 'unfin');
  [...new Set(box.lost)].forEach(s => warn.push(`${s}. Fasten it by hand${typed ? '' : ' or give that face a panel (Shape tab › Edges)'}.`));
  parts.forEach(q => {
    if (q.cabId !== c.id || !(box.of.has(q) || (q.outline && q.outline.length >= 3))) return;
    // The outline is drawn with y up from the back edge; machining counts y from the front edge.
    const poly = q.outline && q.outline.length >= 3 ? q.outline : [{ x: 0, y: 0 }, { x: q.L, y: 0 }, { x: q.L, y: q.W }, { x: 0, y: q.W }];
    const on = (x, y, e) => inPoly({ x, y: q.W - y }, poly) || near(poly, x, q.W - y, e);
    const gone = {}; let nH = 0, nG = 0;
    q.ops = q.ops.filter(o => {
      let keep = true;
      if (o.type === 'bore' && typeof o.x === 'number' && typeof o.y === 'number') keep = on(o.x, o.y, 0.01) && !(o.dia > 0.03 && near(poly, o.x, q.W - o.y, o.dia / 2 - 0.01));
      else if (o.type === 'hbore' && typeof o.x === 'number' && typeof o.y === 'number') keep = near(poly, o.x, q.W - o.y, 0.02);
      else if (o.type === 'groove' && typeof o.x1 === 'number' && typeof o.y1 === 'number') {
        // Cut back to the longest stretch of it on the part; left off when none is.
        const n = 64, ins = []; for (let i = 0; i <= n; i++) { const u = i / n; ins.push(on(o.x1 + (o.x2 - o.x1) * u, o.y1 + (o.y2 - o.y1) * u, 0.001)); }
        if (ins.every(Boolean)) return true;
        let bs = null; for (let i = 0; i <= n;) { if (!ins[i]) { i++; continue; } let j = i; while (j < n && ins[j + 1]) j++; if (!bs || j - i > bs[1] - bs[0]) bs = [i, j]; i = j + 1; }
        keep = !!bs && bs[1] > bs[0];
        if (keep) {
          // Run each cut end out to the outline (the groove runs out of the part there, like it did out of the rectangle).
          const L0 = Math.hypot(o.x2 - o.x1, o.y2 - o.y1) || 1, edge = (i, dir) => { let lo = i / n, hi = (i + dir) / n; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (on(o.x1 + (o.x2 - o.x1) * m, o.y1 + (o.y2 - o.y1) * m, 0.0005)) lo = m; else hi = m; } return lo; };
          const u0 = bs[0] === 0 ? 0 : edge(bs[0], -1), u1 = bs[1] === n ? 1 : edge(bs[1], 1), x1 = o.x1, y1 = o.y1, dx = o.x2 - x1, dy = o.y2 - y1;
          if ((u1 - u0) * L0 < 0.25) keep = false;
          else Object.assign(o, { x1: r3(x1 + dx * u0), y1: r3(y1 + dy * u0), x2: r3(x1 + dx * u1), y2: r3(y1 + dy * u1) });
        }
      }
      if (!keep) { const k = (o.why || o.type).replace(/ dowel$/, ''); gone[k] = (gone[k] || 0) + 1; nG += o.type === 'groove'; nH += o.type !== 'groove'; }
      return keep;
    });
    const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    if (nH + nG) warn.push(`${[nH ? pl(nH, 'hole') : '', nG ? pl(nG, 'groove') : ''].filter(Boolean).join(' and ')} fell off the shaped ${q.name} (${Object.entries(gone).map(([k, v]) => `${k} ×${v}`).join(', ')}): the shape cut away where they go. Check how it fastens there and drill by hand.`);
  });
}
// 2026-12-27 (shaped audit #1): what the shape leaves of the box, for the parts the shape does not cut (fronts, shelves,
// drawer boxes). The three outlines in cabinet inches: front (x across, y up), side (x out from the wall, y up), top
// (x across, y out from the wall). The fronts sit on the plane just inside the cabinet's front (zf).
function cabShapeEnvelope(c) {
  const fo = cabOutline(c, 'front'), so = cabOutline(c, 'side'), to = cabOutline(c, 'top'), zf = c.d - 0.25;
  // How much of a..b lies outside the spans.
  const outside = (spans, a, b) => Math.max(0, (b - a) - spans.reduce((s, [u, v]) => s + Math.max(0, Math.min(v, b) - Math.max(u, a)), 0));
  return {
    fo, so, to, zf,
    // Of a front x0..x1 (across) by z0..z1 (up): how wide it hangs past the box's front (top shape), and how tall it runs
    // past the front shape or past the side shape at the front.
    front(x0, x1, z0, z1) {
      const e = 0.05, across = outside(polySpans(to, 'y', zf), x0 + e, x1 - e);
      let up = 0; for (let i = 0; i <= 24; i++) { const x = x0 + e + (x1 - x0 - 2 * e) * i / 24; up = Math.max(up, outside(polySpans(fo, 'x', x), z0 + e, z1 - e)); }
      return { across, up, side: outside(polySpans(so, 'x', zf), z0 + e, z1 - e) };
    },
    // Is the box solid at (x across, h up, z out from the wall)?
    solid: (x, h, z) => inPoly({ x, y: h }, fo) && inPoly({ x: z, y: h }, so) && inPoly({ x, y: z }, to),
  };
}
// 2026-12-27 (shaped audit #1, #5): the parts the shape does not cut, checked against it. Each front that runs past the
// shape, each drawer box that runs through it and each face of the top shape left open gets a build warning; an
// adjustable shelf is cut to the top shape (like a corner's). Fronts are not reshaped: they are the designer's to change.
function cabShapeFits(c, parts, box, warn, fronts) {
  if (angledCorner(c)) return; // a 45° or 90° corner's fronts, shelves and faces follow its own layout (corner.js)
  const env = cabShapeEnvelope(c), { t } = box, W = c.w, mine = q => q.cabId === c.id, F = v => fmtLen(r3(v), 1);
  const kinds = { door: 'Door', drawer: 'Drawer front', false: 'False front' }, seen = {};
  const named = (fronts || []).map(f => { const k = kinds[f.type] || 'Front'; seen[k] = (seen[k] || 0) + 1; return { f, k, i: seen[k] }; });
  named.forEach(({ f, k, i }) => {
    if (f.face || !(f.x1 > f.x0) || !(f.z1 > f.z0)) return;
    const nm = seen[k] > 1 ? `${k} ${i}` : k, m = env.front(f.x0, f.x1, f.z0, f.z1), bits = [];
    if (m.across > 0.06) bits.push(`hangs ${F(m.across)} past the box's front (the top shape cuts it back there)`);
    if (m.up > 0.06) bits.push(`runs ${F(m.up)} past the front shape`);
    if (m.side > 0.06) bits.push(`runs ${F(m.side)} past the side shape at the front`);
    if (bits.length) warn.push(`${nm} ${bits.join(' and ')}: it is cut square, not to the shape. Resize it or change the shape.`);
    // The drawer box behind it: as deep as its sides, low in the opening.
    if (f.type === 'drawer') {
      const ds = parts.find(q => mine(q) && /^Drawer side/.test(q.name)); if (!ds) return;
      const dep = ds.L, z1 = env.zf - 0.75, z0 = z1 - dep, h0 = f.z0 + 0.75, h1 = Math.min(f.z1 - 0.5, f.z0 + 4);
      let bad = false;
      for (let a = 0; a <= 8 && !bad; a++) for (let b = 0; b <= 8 && !bad; b++) for (const h of [h0, h1]) {
        const x = t + 0.6 + (W - 2 * t - 1.2) * a / 8, z = z0 + (z1 - z0) * b / 8; if (!env.solid(x, h, z)) { bad = true; break; } }
      if (bad) warn.push(`The drawer box behind ${nm} (${F(dep)} deep) runs through where the shape cuts the box away. Make it shallower or narrower by hand.`);
    }
  });
  // Adjustable shelves: cut to the inside of the top shape.
  const to = cabShapePts(c, 'top') ? cabTopInside(c, t, box.bt) : null;
  if (to) parts.forEach(q => {
    if (!mine(q) || !/^Adjustable shelf/.test(q.name) || q.outline) return;
    const x0 = (W - q.L) / 2, zb = box.D - box.backY, poly = clipPoly(to, x0, x0 + q.L, zb, zb + q.W); if (poly.length < 3) return;
    const b = polyBox(poly); if (isRect(poly, b) && Math.abs(b.x1 - b.x0 - q.L) < 1e-3 && Math.abs(b.y1 - b.y0 - q.W) < 1e-3) return;
    q.L = r3(b.x1 - b.x0); q.W = r3(b.y1 - b.y0); if (!isRect(poly, b)) q.outline = poly.map(p => ({ x: r3(p.x - b.x0), y: r3(p.y - b.y0) }));
  });
  // Faces of the top shape off the box's own lines that nothing closes (not the front, where the fronts go).
  const E = cabTopEdges(c);
  E.forEach(e => {
    const id = `Edge ${e.i + 1}→${(e.i + 1) % E.length + 1}`;
    if (!e.type && !onBoxLine(c, e) && !(e.n.y > 0.9)) warn.push(`${id} of the top shape (${F(e.L)}) is open: nothing closes it. Give it a panel, a door or a back (Shape tab › Edges), or set it to Open if it is meant to be.`);
    if (e.type === 'door') warn.push(`The applied door on ${id} gets no hinge holes: it hangs at an angle to the box, where no side takes its mounting plates. Fit it with angle hinges by hand.`);
  });
}
// The shaped box in 3D: each outline pushed out to its panel's thickness.
function cabShape3d(c, p, t, bt, tk, sh, cmM, bmM, add) {
  const box = cabShapedBox(c, p, t, bt, tk, sh);
  const ext = (poly, depth, m) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(poly.map(q => new THREE.Vector2(q.x, q.y))), { depth, bevelEnabled: false, curveSegments: 6 }), me = new THREE.Mesh(extrudeUV3(g, m), m); if (!R3) me.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), edgeMat3())); return me; };
  // Sides: outline in (z, y), pushed across by t. Turned so the outline's x runs toward the front.
  box.sides.forEach(s => { const me = ext(s.poly, t, cmM); me.rotation.y = -Math.PI / 2; me.position.set(s.x0 + t, 0, 0); add(me); });
  // Flat panels: outline in (x, z), pushed up by t.
  [...box.bottom, ...box.top, ...box.stretchers].forEach(f => { const me = ext(f.poly, t, cmM); me.rotation.x = Math.PI / 2; me.position.set(0, f.y0 + t, 0); add(me); });
  if (box.back) { const me = ext(box.back, bt, bmM); me.position.set(0, 0, p.backInset); add(me); }
}

/* ---------- Edge types on a top shape (Mozaik's shaped-cabinet edges) ----------
   Each edge of the top shape (edge i runs from point i to point i+1) can say what closes it: a finished or unfinished
   panel, an applied door, a back, or nothing. Automatic keeps the plain box's own sides, back and fronts. */
const EDGE_TYPES = [['', 'Automatic (the box\'s own parts)'], ['fin', 'Finished end panel'], ['unfin', 'Unfinished end panel'], ['door', 'Applied door'], ['back', 'Back panel'], ['open', 'Open (nothing)']];
const edgeTypeName = v => (EDGE_TYPES.find(x => x[0] === (v || '')) || EDGE_TYPES[0])[1];
// The top shape's edges at the cabinet's size now: from, to, length and the outward normal (x across, y out from the wall).
function cabTopEdges(c) {
  const pts = cabShapePts(c, 'top'); if (!pts) return [];
  const ccw = shapeArea2(pts) > 0, types = ((cabTopShape(c) || {}).edges) || [];
  return pts.map((a, i) => { const b = pts[(i + 1) % pts.length], L = Math.hypot(b.x - a.x, b.y - a.y), n = edgeOut(a, b, ccw); return { i, a, b, L, n, type: types[i] || '', curved: !!a.b }; });
}
// Edges the plain box does not already close: off the box lines, or cutting across it.
const onBoxLine = (c, e) => { const W = c.w, D = c.d, eq = (u, v) => Math.abs(u - v) < 0.05; return (eq(e.a.x, e.b.x) && (eq(e.a.x, 0) || eq(e.a.x, W))) || (eq(e.a.y, e.b.y) && (eq(e.a.y, 0) || eq(e.a.y, D))); };
function cabEdgeTypes(c) {
  const E = cabTopEdges(c);
  return `<div class="eyebrow">Edges</div><table class="t cs-edges"><tbody>${E.map(e => `<tr${!onBoxLine(c, e) && !e.type ? ' class="warnrow"' : ''}><td>Edge ${e.i + 1}→${(e.i + 1) % E.length + 1}</td><td class="n">${fmtLen(e.L, 1)}</td><td><select class="cs-edge" data-id="${c.id}:${e.i}" aria-label="Edge ${e.i + 1} type">${EDGE_TYPES.map(([v, l]) => `<option value="${v}"${e.type === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>
    ${E.some(e => !onBoxLine(c, e) && !e.type) ? '<div class="note">Highlighted edges are open now. Give them a panel, a door or a back.</div>' : ''}`;
}
function setEdgeType(c, i, v) {
  mutate(() => { const t = c.shape.top; t.edges = t.edges || []; while (t.edges.length < t.pts.length) t.edges.push(''); t.edges[i] = v || ''; if (t.edges.every(x => !x)) delete t.edges; });
}
document.addEventListener('change', e => {
  const el = e.target.closest && e.target.closest('select.cs-edge'); if (!el) return;
  const [id, i] = el.dataset.id.split(':'), c = cab(id); if (!c || !(c.shape || {}).top) return;
  setEdgeType(c, +i, el.value); if (ui.quick) renderQuick();
});
// Panels along typed edges, for the cut list. They stand from the bottom of the sides to the top of the cabinet.
function edgeParts(c, parts, k, part, cm) {
  const E = cabTopEdges(c).filter(e => e.type && e.type !== 'open'); if (!E.length) return;
  const { t, bt, sh, warn } = k, Hs = r3(c.h - sh), mt = cabMatTOf(c), bm = mat(mt.back) || cm;
  const fin = mat(panelFor(c).mat) || cm, door = parts.find(q => q.cabId === c.id && /^Door/.test(q.name)), dm = door ? mat(door.mat) || cm : fin;
  E.forEach(e => {
    if (e.curved) warn.push(`Edge ${e.i + 1} is curved; its ${edgeTypeName(e.type).toLowerCase()} is listed flat at the straight length.`);
    const L = (e.type === 'fin' || e.type === 'unfin') ? edgePanelSpan(c, e, t).L : r3(e.L), nm = `Edge ${e.i + 1} `;
    if (e.type === 'door') { const q = part(nm + 'door', dm, r3(Hs - 0.125), r3(L - 0.125), { kind: 'door' }); q.edgeType = 'door'; }
    else if (e.type === 'back') { const q = part(nm + 'back', bm, Hs, L, { kind: 'back' }); q.edgeType = 'back'; }
    else { const q = part(nm + (e.type === 'fin' ? 'finished panel' : 'panel'), e.type === 'fin' ? fin : cm, Hs, L, { kind: 'side' }); q.edgeType = e.type; q.edgeI = e.i; }
  });
}
// The same panels in 3D: each stands just inside its edge.
function edgeParts3d(c, add, t, sh, mats) {
  cabTopEdges(c).filter(e => e.type && e.type !== 'open').forEach(e => {
    const th = e.type === 'door' ? 0.75 : e.type === 'back' ? 0.25 : t, h = c.h - sh, m = e.type === 'door' ? mats.door : e.type === 'back' ? mats.back : mats.box;
    const sp = e.type === 'fin' || e.type === 'unfin' ? edgePanelSpan(c, e, t) : e;
    const inset = e.type === 'door' ? -th / 2 : th / 2, mx = (sp.a.x + sp.b.x) / 2 - e.n.x * inset, mz = (sp.a.y + sp.b.y) / 2 - e.n.y * inset;
    const me = box3(sp.L, h, th, m, mx, sh + h / 2, mz); me.rotation.y = -Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x); if (e.type === 'door') me.userData.layer = 'fronts'; add(me);
  });
}

/* ---------- Editing the top shape right on the floor plan ---------- */
// Points in the cabinet's frame (x across from its left, y out from the wall) at its size now.
function topEditStart(c) {
  const pts = cabShapePts(c, 'top') || [{ x: 0, y: 0 }, { x: c.w, y: 0 }, { x: c.w, y: c.d }, { x: 0, y: c.d }];
  const edges = ((c.shape || {}).top || {}).edges;
  mutate(() => { c.shape = c.shape || {}; c.shape.top = { pts: pts.map(p => ({ ...p, x: r3(p.x), y: r3(p.y) })), w: c.w, h: c.d, ...(edges ? { edges } : {}) }; });
  ui.topEdit = c.id; select({ type: 'cab', id: c.id });
}
const tePlan = (c, p) => cabPt(c, c.side === 1 ? p.x : c.w - p.x, p.y);
function teLocal(c, p) {
  const w = wall(c.wall), g = wg(w), a = (p.x - w.x1) * g.u.x + (p.y - w.y1) * g.u.y - c.off;
  const b = ((p.x - w.x1) * g.n.x + (p.y - w.y1) * g.n.y) * c.side - w.thick / 2 - (c.outset || 0);
  return { x: c.side === 1 ? a : c.w - a, y: b };
}
function topEditSVG() {
  const c = ui.topEdit && cab(ui.topEdit); if (!c || !(c.shape || {}).top) return '';
  const pts = c.shape.top.pts, k = ui.px, r = rzR() * k * 0.7, P = pts.map(p => tePlan(c, p)), types = c.shape.top.edges || [];
  let s = '';
  P.forEach((a, i) => { const b = P[(i + 1) % P.length]; s += `<line class="te-edge nss${types[i] ? ' typed' : ''}" data-te="e${i}" x1="${r3(a.x)}" y1="${r3(a.y)}" x2="${r3(b.x)}" y2="${r3(b.y)}"><title>Edge ${i + 1}: ${esc(edgeTypeName(types[i]))}. Right-click for more.</title></line>`; });
  P.forEach((a, i) => { const b = P[(i + 1) % P.length], m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; s += `<g class="te-add" data-te="m${i}"><title>Add a point here</title><circle cx="${r3(m.x)}" cy="${r3(m.y)}" r="${r3(r * 0.75)}"/><path class="nss" d="M${r3(m.x - r * 0.45)} ${r3(m.y)}H${r3(m.x + r * 0.45)}M${r3(m.x)} ${r3(m.y - r * 0.45)}V${r3(m.y + r * 0.45)}"/></g>`; });
  P.forEach((a, i) => { s += `<g class="te-node" data-te="n${i}"><title>Point ${i + 1}: drag to move, right-click for more</title><circle class="nss" cx="${r3(a.x)}" cy="${r3(a.y)}" r="${r3(r)}"/><text x="${r3(a.x)}" y="${r3(a.y + r * 0.4)}" font-size="${r3(r * 1.1)}" text-anchor="middle">${i + 1}</text></g>`; });
  return s;
}
function teSplit(c, i, at) {
  const t = c.shape.top, a = t.pts[i], b = t.pts[(i + 1) % t.pts.length], p = at || { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  // The new point sits on the edge, under the click.
  const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1, u = Math.max(0.05, Math.min(0.95, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
  mutate(() => { t.pts.splice(i + 1, 0, { x: r3(a.x + dx * u), y: r3(a.y + dy * u) }); if (a.b) { delete a.b; } if (t.edges) t.edges.splice(i + 1, 0, t.edges[i] || ''); });
}
function topEditDown(key, e, p) {
  const c = cab(ui.topEdit); if (!c) return false; const kind = key[0], i = +key.slice(1);
  if (e.button === 2) { showTopCtx(c, kind, i, e.clientX, e.clientY, teLocal(c, p)); return true; }
  if (e.button !== 0) return false;
  if (kind === 'n') { ui.drag = { mode: 'topnode', id: c.id, i, snap: JSON.stringify(S), live: false }; return true; }
  if (kind === 'm') { teSplit(c, i); return true; }
  return true;
}
function topEditMove(d, p, fine) {
  const c = cab(d.id); if (!c) return; const t = c.shape.top, q = teLocal(c, p), step = fine ? 0.0625 : 0.5;
  // Snaps to the box lines and to the other points' lines when close.
  const near = 6 * ui.px, xs = [0, c.w, ...t.pts.filter((_, j) => j !== d.i).map(z => z.x)], ys = [0, c.d, ...t.pts.filter((_, j) => j !== d.i).map(z => z.y)];
  const sn = (v, list) => { const hit = list.find(x => Math.abs(x - v) < near); return hit !== undefined ? hit : Math.round(v / step) * step; };
  t.pts[d.i].x = r3(sn(q.x, xs)); t.pts[d.i].y = r3(sn(q.y, ys));
}
function showTopCtx(c, kind, i, x, y, at) {
  const m = $('#ctxmenu'), t = c.shape.top, n = t.pts.length, b = (act, label, id = i, extra = '') => `<button role="menuitem" data-act="${act}" data-id="${id}"${extra}>${label}</button>`;
  let h = `<div class="ctxhead">${esc(LBL[c.id] || '')} top shape · ${kind === 'n' ? `point ${i + 1}` : `edge ${i + 1}→${(i + 1) % n + 1}`}</div>`;
  if (kind === 'n') h += b('te-del', 'Delete this point', i, n <= 3 ? ' disabled' : '');
  else {
    ui.teAt = at;
    h += b('te-split', 'Split the edge here') + `<div class="ctxrow"><label>Extend edge out by <input class="te-ext" data-id="${i}" value="1" aria-label="Extend the edge out by"></label>${b('te-ext', 'Apply')}</div>`;
    h += `<div class="ctxhead">Edge type</div>` + EDGE_TYPES.map(([v, l]) => b('te-type', ((t.edges || [])[i] || '') === v ? '✓ ' + esc(l) : esc(l), `${i}:${v}`)).join('');
  }
  h += b('te-done', 'Done editing the top');
  m.innerHTML = h; m.hidden = false; ui.teCtxAt = Date.now();
  const r = m.getBoundingClientRect(); m.style.left = Math.min(x, innerWidth - r.width - 8) + 'px'; m.style.top = Math.min(y, innerHeight - r.height - 8) + 'px';
}
function topEditAct(a, id) {
  if (a === 'te-start') { const c = cab(id || (ui.sel && ui.sel.id)); if (!c) return true; if (ui.quick && typeof closeQuick === 'function') closeQuick(); if (typeof setView === 'function' && ui.view3dOnly) setView('plan'); topEditStart(c); render(); return true; }
  const c = cab(ui.topEdit); if (!c && a !== 'te-done') return true;
  switch (a) {
    case 'te-done': ui.topEdit = null; hideCtx(); render(); return true;
    case 'te-del': mutate(() => { const t = c.shape.top; if (t.pts.length > 3) { t.pts.splice(+id, 1); if (t.edges) t.edges.splice(+id, 1); } }); return true;
    case 'te-split': teSplit(c, +id, ui.teAt); return true;
    case 'te-ext': {
      const el = document.querySelector('#ctxmenu .te-ext'), v = el ? parseLen(el.value) : NaN; hideCtx(); if (!isFinite(v) || !v) return true;
      // The edge moves straight out by the amount; the edges beside it stretch to meet it.
      // Each end slides along the edge next to it, so those edges keep their direction (a wall-side edge stays on the wall).
      mutate(() => {
        const t = c.shape.top, n2 = t.pts.length, i = +id, E = cabTopEdges(c)[i], A = t.pts[i], B = t.pts[(i + 1) % n2], Pv = t.pts[(i - 1 + n2) % n2], Nx = t.pts[(i + 2) % n2];
        const slide = (P, from) => { const dx = P.x - from.x, dy = P.y - from.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, k = ux * E.n.x + uy * E.n.y; return Math.abs(k) > 0.05 ? { x: P.x + ux * v / k, y: P.y + uy * v / k } : { x: P.x + E.n.x * v, y: P.y + E.n.y * v }; };
        const A2 = slide(A, Pv), B2 = slide(B, Nx); A.x = r3(A2.x); A.y = r3(A2.y); B.x = r3(B2.x); B.y = r3(B2.y);
      });
      return true;
    }
    case 'te-type': { const [i, v] = id.split(':'); setEdgeType(c, +i, v); hideCtx(); return true; }
  }
  return false;
}
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('te-ext')) { e.preventDefault(); topEditAct('te-ext', e.target.dataset.id); } });
