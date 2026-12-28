/* ---------- DXF units: a customer's DXF parts drawn put together (0.64.720, Ayden 2026-12-28) ----------
   Ayden, on Dayde's DXF job: "dxf file failed, it didnt draw a wall for cabinets or the cabinets". The DXF parts card
   (dxfparts.js) cuts each file exactly as drawn, but a part file says nothing about where the part goes, so the job had
   no units to see. A DXF unit is a made piece (madeprod.js) that draws a set of those parts where each one goes, read from
   the customer's own assembly drawing (their STEP model, or its "where it goes" pictures).

   It is drawn only. The parts stay on Cut list > DXF parts and are cut from there once, with that card's checks and holds,
   so placing a unit never adds a second copy to the cut list or the CNC file. A part the card doesn't have any more is
   named on the unit's notes and left out of the drawing.

   c.mp.set   = the DXF set (the folder name on the DXF parts card).
   c.mp.place = [{ file, m: [a, b, c, x,  d, e, f, y,  g, h, i, z] }]: m takes a point of the part as drawn in its file
                (x, y on the drawing, w up from the face the CNC cuts) to the unit, in the made-piece frame: x across from
                the left end, y up from the floor, z out from the wall (back at 0). The 3 x 3 part is a turn, never a mirror,
                so the face cut on top of the sheet stays the face the drawing shows.
   c.mp.why   = how the places were found (said on the unit's notes). */
'use strict';

const dxfUnitRec = (c, o) => { const mp = madeMp(c); return dxfList().find(r => r.file === o.file && (!mp.set || r.set === mp.set)) || null; };
// The part as it is drawn: its outline, its cut-outs (through cuts and through holes) and the thickness it was drawn for.
function dxfUnitShape(rec) {
  // 0.64.723: as it is cut (made for its material's thickness when that isn't what it was drawn for).
  const ad = typeof dxfAdaptedFor === 'function' ? dxfAdaptedFor(rec) : null;
  const p = ad && ad.p ? ad.p : dxfPart(rec); if (!p || !p.oPts || !p.oPts.length) return null;
  const holes = (p.feats || []).filter(f => f.thru && (f.kind === 'cutout' ? f.loop && f.loop.closed : f.kind === 'hole'))
    .map(f => f.loop ? dxfLoopPts(f.loop) : Array.from({ length: 24 }, (_, i) => ({ x: f.x + f.r * Math.cos(i * Math.PI / 12), y: f.y + f.r * Math.sin(i * Math.PI / 12) })));
  const m = mat(rec.mat), T = ad && ad.p ? ad.T : (p.info && p.info.T) || (m && m.thick) || 0.75;
  return { pts: p.oPts, holes, T, m: ad && ad.p ? ad.m : null };
}
const dxfUnitAt = (m, x, y, w) => [m[0] * x + m[1] * y + m[2] * w + m[3], m[4] * x + m[5] * y + m[6] * w + m[7], m[8] * x + m[9] * y + m[10] * w + m[11]];
// A placing is a turn (no stretch, no mirror), so the drawing in 3D is the part itself.
function dxfUnitTurnOK(m) {
  if (!Array.isArray(m) || m.length !== 12 || !m.every(v => isFinite(+v))) return false;
  const R = [[m[0], m[1], m[2]], [m[4], m[5], m[6]], [m[8], m[9], m[10]]], col = j => R.map(r => r[j]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (Math.abs(dot(col(i), col(j)) - (i === j ? 1 : 0)) > 0.002) return false;
  const det = R[0][0] * (R[1][1] * R[2][2] - R[1][2] * R[2][1]) - R[0][1] * (R[1][0] * R[2][2] - R[1][2] * R[2][0]) + R[0][2] * (R[1][0] * R[2][1] - R[1][1] * R[2][0]);
  return det > 0;
}

MADE.dxfunit = {
  name: 'DXF unit', cat: 'Base', w: 24, h: 34.5, d: 24, elev: 0, folder: 'DXF units', noLib: true,
  mp: { set: '', place: [], why: '' }, price: { base: 0, perFt: 0 }, fields: [],
  build(c, mp, x) {
    const list = Array.isArray(mp.place) ? mp.place : [];
    if (!list.length) x.warn.push('This DXF unit has no parts placed.');
    let n = 0;
    list.forEach(o => {
      const rec = dxfUnitRec(c, o);
      if (!rec) { x.warn.push(`${o.file}: not on Cut list › DXF parts${mp.set ? ` (${mp.set})` : ''}, so it isn't drawn.`); return; }
      if (!dxfUnitTurnOK(o.m)) { x.warn.push(`${o.file}: its place isn't a plain turn, so it isn't drawn.`); return; }
      const g = dxfUnitShape(rec); if (!g) { x.warn.push(`${o.file}: the file has no outline to draw.`); return; }
      const om = g.m || o.m.map(Number), P = [0, g.T].flatMap(w => g.pts.map(p => dxfUnitAt(om, p.x, p.y, w))), lo = [0, 1, 2].map(i => Math.min(...P.map(q => q[i]))), hi = [0, 1, 2].map(i => Math.max(...P.map(q => q[i])));
      const id = `${mp.set ? mp.set + ' ' : ''}${(dxfNameInfo(rec.file) || {}).name || rec.file.replace(/\.dxf$/i, '')}`;
      x.show({ name: id, mat: rec.mat || x.cm.id, dxf: { rec: rec.id, m: om }, pos: { x: r3(lo[0]), y: r3(lo[1]), z: r3(lo[2]), dx: r3(hi[0] - lo[0]), dy: r3(hi[1] - lo[1]), dz: r3(hi[2] - lo[2]) } });
      n++;
    });
    x.note(`${n} DXF part${n === 1 ? '' : 's'} drawn where ${n === 1 ? 'it goes' : 'they go'}. Drawn only: they are cut once, from Cut list › DXF parts.`);
    if (mp.why) x.note(mp.why);
  },
};

// 3D: the part's real outline and cut-outs, as thick as it was drawn, turned into its place.
function dxfShow3(c, q, grp, opts) {
  if (!q.dxf) return false;
  const rec = dxfList().find(r => r.id === q.dxf.rec), g = rec && dxfUnitShape(rec); if (!g) return true;
  const V = p => new THREE.Vector2(p.x, p.y), sh = new THREE.Shape(g.pts.map(V));
  g.holes.forEach(h => sh.holes.push(new THREE.Path(h.map(V))));
  const geo = new THREE.ExtrudeGeometry(sh, { depth: g.T, bevelEnabled: false, curveSegments: 1 }), k = 24, uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / k, uv.getY(i) / k);
  const M = mat3(madeLook(c, q), opts), me = new THREE.Mesh(geo, M), m = q.dxf.m;
  me.matrixAutoUpdate = false; me.matrix.set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11], 0, 0, 0, 1);
  if (typeof R3 === 'undefined' || !R3) me.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edgeMat3()));
  me.castShadow = me.receiveShadow = true; me.userData.part = q.name; grp.add(me);
  return true;
}
// Elevation: a part facing the front shows its outline and cut-outs; one edge on shows the shape its edges make.
function dxfShowSVG(c, q, ex, by, faces) {
  if (!q.dxf) return false;
  const rec = dxfList().find(r => r.id === q.dxf.rec), g = rec && dxfUnitShape(rec); if (!g) return true;
  const m = q.dxf.m, mm = madeLook(c, q), at = (p, w) => dxfUnitAt(m, p.x, p.y, w), pt = a => `${r3(ex + a[0])},${r3(by - a[1])}`;
  const front = Math.abs(m[10]) > 0.9, z = Math.max(...[0, g.T].flatMap(w => g.pts.map(p => at(p, w)[2])));
  let svg;
  if (front) {
    const w = m[10] > 0 ? g.T : 0, ring = P => 'M' + P.map(p => pt(at(p, w))).join(' L') + ' Z';
    svg = `<path ${fillFor(mm, 'ev-box')} fill-rule="evenodd" d="${[g.pts, ...g.holes].map(ring).join(' ')}"/>`;
  } else {
    // Seen edge on: the outline of both faces, wrapped.
    const P = [0, g.T].flatMap(w => g.pts.map(p => at(p, w))).map(a => [a[0], a[1]]);
    P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], hi = [];
    P.forEach(p => { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); });
    P.slice().reverse().forEach(p => { while (hi.length > 1 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); });
    svg = `<polygon ${fillFor(mm, 'ev-box')} points="${[...lo.slice(0, -1), ...hi.slice(0, -1)].map(pt).join(' ')}"/>`;
  }
  faces.push({ z, m: mm, svg: `<g><title>${esc(q.name)}</title>${svg}</g>` });
  return true;
}

// Parts tab (0.64.723, Ayden 2026-12-28: a DXF unit's Parts tab said "0 parts"): the unit's own DXF parts, each with its
// drawn size, material and check, as on Cut list › DXF parts. Listed only: they are counted and cut once, from that card.
function dxfUnitPartsTab(c) {
  const mp = madeMp(c), list = Array.isArray(mp.place) ? mp.place : [];
  const rows = list.map(o => {
    const rec = dxfUnitRec(c, o); if (!rec) return { o, rec: null };
    const ck = dxfCheck(rec); return { o, rec, ck };
  });
  const found = rows.filter(r => r.rec), held = found.filter(r => !r.ck.ok).length, n = found.reduce((a, r) => a + (+r.rec.qty || 1), 0);
  const tr = r => {
    if (!r.rec) return `<tr><td>${esc(r.o.file)}</td><td colspan="4" class="warn">Not on Cut list › DXF parts, so it isn't drawn or cut.</td></tr>`;
    const p = r.ck.p, m = mat(r.rec.mat), T = p.info && p.info.T;
    const chk = r.ck.ok ? '<span class="ok">Checked</span>' : `<b class="warn">Held back</b><br><span class="muted">${esc(r.ck.problems[0] || '')}</span>`;
    return `<tr><td><b>${esc((dxfNameInfo(r.rec.file) || {}).name || r.rec.file)}</b><br><span class="muted">${esc(r.rec.file)}</span></td><td class="n">${r.rec.qty || 1}</td><td class="n">${p.L ? `${fmtIn4(p.L)} × ${fmtIn4(p.W)}` : ''}${p.adapted ? `<br><span class="muted">made for ${fmtIn4(p.adapted.to)} (drawn ${fmtIn4(p.adapted.from)})</span>` : T ? `<br><span class="muted">drawn ${fmtIn4(T)} thick</span>` : ''}</td><td>${esc(m ? m.name : 'No material')}</td><td>${chk}</td></tr>`;
  };
  return `<div class="psec box">${secHead('list', `${n} DXF part${n === 1 ? '' : 's'}`, 'teal')}
    <div class="note">These are ${esc(mp.set || 'the DXF set')}'s parts, each drawn where it goes. They are made for their material's thickness (the unit keeps its outside size) and cut once, from Cut list › DXF parts (change the material or quantity there).${held ? ` <b>${held} held back</b> until fixed.` : ' All checked.'}</div>
    <div class="tscroll"><table class="t"><thead><tr><th>Part</th><th class="r">Qty</th><th class="r">Size</th><th>Material</th><th>Check</th></tr></thead><tbody>${rows.map(tr).join('')}</tbody></table></div>
    <div class="row-actions"><button class="btn sm" data-act="dxfunit-cutlist">Open Cut list › DXF parts</button></div></div>`;
}

/* ----- Our thickness (0.64.723, Ayden 2026-12-28: "they just need to scale with our thickness", "like all material in
   the program does") -----
   A part placed in a DXF unit is cut for its material's thickness, not the thickness it was drawn for, the way every
   cabinet follows its material. The unit keeps its outside size, as a cabinet does. Along each of the unit's three
   directions the unit is a row of spans: through the thickness of a board (every board standing across that direction)
   and open space between boards. Each board's span becomes its material's thickness; the open spans share what that
   gains or loses, in proportion to their length, so the outside stays the same and a 1/2" slide gap stays a hair from
   1/2". Every point of every part moves with the span it is in, so what fits together still fits together: a slot
   becomes as wide as the board that goes in it (plus the same clearance), a tab as long as the board it goes through,
   a part running between two sides as long as the new space between them, and a pocket as deep for the same share of
   its board. Round corners (dog bones) and holes move whole and keep their size, since a bit makes them.
   Dayde's files are never changed: this is worked out from them each time, and each part says what changed.
   A board that doesn't stand square to the unit (Dayde's sloped top) follows along its square direction only and keeps its
   sloped length. When the spans can't be worked out (two boards of different thickness through the same span, or no open
   space left to give), its parts are held back as before. */
const DXF_ADAPT = new Map();
const dxfUnitOf = rec => allCabs().find(c => c.made === 'dxfunit' && (madeMp(c).place || []).some(o => o.file === rec.file && (!madeMp(c).set || madeMp(c).set === rec.set))) || null;
const dxfAxis = (R, k) => { for (let a = 0; a < 3; a++) if (Math.abs(R[a][k]) > 0.999) return a; return -1; };
function dxfAdaptUnit(c) {
  const mp = madeMp(c), list = (Array.isArray(mp.place) ? mp.place : []).map(o => ({ o, rec: dxfUnitRec(c, o) })).filter(x => x.rec && dxfUnitTurnOK(x.o.m));
  const key = c.id + '|' + JSON.stringify(list.map(x => [x.o.file, x.o.m, x.rec.id, (x.rec.text || '').length, (mat(x.rec.mat) || {}).thick]));
  if (DXF_ADAPT.has(key)) return DXF_ADAPT.get(key);
  const problems = [], P = [];
  list.forEach(({ o, rec }) => {
    const g = dxfPart(rec); if (!g || !g.oPts || !g.oPts.length) return;
    const m = mat(rec.mat), Td = (g.info && g.info.T) || (m && m.thick) || 0, Tn = m && m.thick > 0 ? m.thick : Td;
    const M = o.m.map(Number), R = [[M[0], M[1], M[2]], [M[4], M[5], M[6]], [M[8], M[9], M[10]]], t = [M[3], M[7], M[11]];
    P.push({ o, rec, g, Td, Tn, R, t, ax: dxfAxis(R, 2), au: dxfAxis(R, 0), av: dxfAxis(R, 1) });
  });
  // Each board as placed: its box in the unit, and the span of its thickness (lo to hi) across the way it faces.
  const W = (p, x, y, w) => [0, 1, 2].map(a => p.R[a][0] * x + p.R[a][1] * y + p.R[a][2] * w + p.t[a]);
  P.forEach(p => {
    const pts = [0, p.Td].flatMap(w => p.g.oPts.map(q => W(p, q.x, q.y, w)));
    p.lo = [0, 1, 2].map(a => Math.min(...pts.map(v => v[a]))); p.hi = [0, 1, 2].map(a => Math.max(...pts.map(v => v[a])));
  });
  // Parts that go into each other (a tab in a slot, an edge in a groove); parts that only touch aren't joined.
  const meet = (p, q) => p !== q && [0, 1, 2].every(a => Math.min(p.hi[a], q.hi[a]) - Math.max(p.lo[a], q.lo[a]) > 0.02);
  P.forEach(p => {
    p.mates = P.filter(q => meet(p, q)); p.d = [0, 0];
    if (p.ax < 0) return;
    const a = p.ax, D = p.Tn - p.Td; let plus = 0, minus = 0;
    p.mates.forEach(q => { plus += Math.max(0, q.hi[a] - p.hi[a]); minus += Math.max(0, p.lo[a] - q.lo[a]); });
    // The face away from the parts it holds stays put (a side's outside, a drawer back's back, a front's face), as a
    // cabinet keeps its outside; a board with parts on both sides (a shelf between cubbies) grows or shrinks from its middle.
    p.d = plus > 2 * minus ? [0, D] : minus > 2 * plus ? [-D, 0] : [-D / 2, D / 2];
  });
  // How a point of part p moves across direction a: with the faces of the boards it meets that face that way (straight
  // between them).
  const mover = (p, a) => {
    const K = [];
    p.mates.filter(q => q.ax === a).forEach(q => { K.push([q.lo[a], q.d[0]], [q.hi[a], q.d[1]]); });
    K.sort((x, y) => x[0] - y[0]);
    const U = []; K.forEach(k => { const l = U[U.length - 1]; if (l && Math.abs(l[0] - k[0]) < 1e-6) { if (Math.abs(l[1] - k[1]) > 1e-6) problems.push(`${(dxfNameInfo(p.rec.file) || {}).name} meets two boards at the same place that change differently, so it can't be worked out.`); } else U.push(k); });
    // Past the last board it meets, the change fades to nothing at the part's own end, so its outside size stays.
    if (U.length && p.lo[a] < U[0][0] - 1e-6) U.unshift([p.lo[a], 0]);
    if (U.length && p.hi[a] > U[U.length - 1][0] + 1e-6) U.push([p.hi[a], 0]);
    return v => { if (!U.length) return v; if (v <= U[0][0]) return v + U[0][1]; for (let i = 1; i < U.length; i++) if (v <= U[i][0]) { const [x0, d0] = U[i - 1], [x1, d1] = U[i]; return v + d0 + (d1 - d0) * (v - x0) / Math.max(1e-12, x1 - x0); } return v + U[U.length - 1][1]; };
  };
  const out = { problems: [...new Set(problems)], parts: new Map() };
  P.forEach(p => {
    const f = [0, 1, 2].map(a => mover(p, a)), wm = p.Td / 2, k = p.Tn / (p.Td || 1);
    const t2 = [0, 1, 2].map(a => a === p.ax ? p.t[a] + (p.R[a][2] > 0 ? p.d[0] : p.d[1]) : f[a](p.t[a]));
    // A point of the part (x, y on its drawing) where its board now is.
    const mv = q => { const w = W(p, q.x, q.y, wm), r = { x: q.x, y: q.y }; [[p.au, 0, 'x'], [p.av, 1, 'y']].forEach(([a, j, n]) => { if (a >= 0) r[n] = Math.sign(p.R[a][j]) * (f[a](w[a]) - t2[a]); }); return r; };
    const shift = q => { const r = mv(q); return { dx: r.x - q.x, dy: r.y - q.y }; };
    const loop = lp => {
      // Arcs (dog bones, round ends) move whole; a corner they share with a line moves with them.
      const d = lp.segs.map(s => s.arc ? shift({ x: s.arc.cx, y: s.arc.cy }) : null), n = lp.segs.length;
      const pt = (q, i, end) => { const own = d[i], nb = end ? d[(i + 1) % n] : d[(i - 1 + n) % n], use = own || (lp.closed || (end ? i < n - 1 : i > 0) ? nb : null); return use ? { x: q.x + use.dx, y: q.y + use.dy } : mv(q); };
      return { ...lp, segs: lp.segs.map((s, i) => ({ a: pt(s.a, i, false), b: pt(s.b, i, true), ...(s.arc ? { arc: { ...s.arc, cx: s.arc.cx + d[i].dx, cy: s.arc.cy + d[i].dy } } : {}) })) };
    };
    const g = p.g, ol = loop(g.outline), oPts = dxfLoopPts(ol);
    const feats = (g.feats || []).map(x => {
      const y = { ...x };
      if (x.loop) y.loop = loop(x.loop);
      if (x.x !== undefined) { const s = shift(x); y.x = x.x + s.dx; y.y = x.y + s.dy; }
      if (x.depth > 0 && !x.thru) y.depth = x.depth * k;
      return y;
    });
    const ext = ol.segs.flatMap(dxfExtent), x0 = Math.min(...ext.map(q => q.x)), y0 = Math.min(...ext.map(q => q.y));
    const L = Math.max(...ext.map(q => q.x)) - x0, Wd = Math.max(...ext.map(q => q.y)) - y0;
    const m2 = p.o.m.map(Number).slice(); [0, 1, 2].forEach(a => { m2[a * 4 + 3] = t2[a]; });
    const said = [`Made for ${fmtIn4(p.Tn)} stock (drawn for ${fmtIn4(p.Td)}): ${Math.abs(L - g.L) > 1e-4 || Math.abs(Wd - g.W) > 1e-4 ? `${fmtIn4(g.L)} × ${fmtIn4(g.W)} is now ${fmtIn4(L)} × ${fmtIn4(Wd)}` : 'same size'}; its slots, tabs and pockets follow the boards they meet.${p.ax < 0 ? ' It stands at a slope, so it keeps its sloped length.' : ''}`];
    out.parts.set(p.rec.id, { p: { ...g, outline: ol, oPts, oIn: dxfInsideRadius(ol, false), feats, L, W: Wd, problems: [], notes: g.notes.slice(), adapted: { from: p.Td, to: p.Tn, said: said[0] } }, m: m2, T: p.Tn });
  });
  DXF_ADAPT.set(key, out); if (DXF_ADAPT.size > 50) DXF_ADAPT.delete(DXF_ADAPT.keys().next().value);
  return out;
}
// The part as it is cut, when its unit makes it for another thickness: { p, m, T }, or { problem }, or null (cut as drawn).
function dxfAdaptedFor(rec) {
  const m = mat(rec.mat), g = dxfPart(rec), Td = g && g.info && g.info.T;
  if (!m || !(Td > 0) || Math.abs(m.thick - Td) <= 0.002 || (g.problems || []).length) return null;
  const c = dxfUnitOf(rec); if (!c) return null;
  const A = dxfAdaptUnit(c), r = A.parts.get(rec.id);
  if (A.problems.length) return { problem: `${A.problems[0]} Held back: cut it as drawn (set the material to ${fmtIn4(Td)}) or ask for files drawn for it.` };
  return r || null;
}
