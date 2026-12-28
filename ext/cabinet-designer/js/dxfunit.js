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
  const p = dxfPart(rec); if (!p || !p.oPts || !p.oPts.length) return null;
  const holes = (p.feats || []).filter(f => f.thru && (f.kind === 'cutout' ? f.loop && f.loop.closed : f.kind === 'hole'))
    .map(f => f.loop ? dxfLoopPts(f.loop) : Array.from({ length: 24 }, (_, i) => ({ x: f.x + f.r * Math.cos(i * Math.PI / 12), y: f.y + f.r * Math.sin(i * Math.PI / 12) })));
  const m = mat(rec.mat), T = (p.info && p.info.T) || (m && m.thick) || 0.75;
  return { pts: p.oPts, holes, T };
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
      const P = [0, g.T].flatMap(w => g.pts.map(p => dxfUnitAt(o.m, p.x, p.y, w))), lo = [0, 1, 2].map(i => Math.min(...P.map(q => q[i]))), hi = [0, 1, 2].map(i => Math.max(...P.map(q => q[i])));
      const id = `${mp.set ? mp.set + ' ' : ''}${(dxfNameInfo(rec.file) || {}).name || rec.file.replace(/\.dxf$/i, '')}`;
      x.show({ name: id, mat: rec.mat || x.cm.id, dxf: { rec: rec.id, m: o.m.map(Number) }, pos: { x: r3(lo[0]), y: r3(lo[1]), z: r3(lo[2]), dx: r3(hi[0] - lo[0]), dy: r3(hi[1] - lo[1]), dz: r3(hi[2] - lo[2]) } });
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
