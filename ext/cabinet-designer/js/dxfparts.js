/* ---------- DXF parts (0.64.672): cut a customer's own DXF part files exactly as drawn ----------
   Ayden 2026-12-22 (Dayde's cabinet and shelf, 33 DXFs from a STEP model): "it needs to be accurate, like 100% no variations".
   Cut list tab › DXF parts › Import DXF parts takes .dxf files or a zip of them. Each file is one part: its outline, through
   cut-outs, pockets and holes come from the drawing at full precision (arcs kept as arcs until they are cut), and nothing is
   rounded, scaled or guessed. Each part is checked before it can be cut:
     - the outline is one closed shape, and its size matches the size in the file name (P05_28.995x17.754x0.497_in_qty1.dxf);
     - every cut sits inside the part, every loop closes, every layer is one we know how to cut;
     - the units are stated (the file's $INSUNITS, or _in_ / _mm_ in its name);
     - the picked material is as thick as the part was drawn.
   A part that fails a check is held back (listed in the CNC file's skipped list) and says why; it is never adjusted.
   0.64.723: except for thickness when it is placed in a DXF unit (dxfunit.js): then it is made for its material's thickness.
   Layers: OUTSIDE_PROFILE (or OUTLINE / PROFILE / BORDER) is the outline; THRU... cuts through; POCKET_0.166in_DEEP (or
   D0.166, _mm_ for millimetres) is a pocket or a blind hole that deep; GROOVE_W0.25 an open groove; DRILL / HOLE / BORE holes.
   The parts go into the CNC Cutlist parts file with the cabinets (cncPartFile, js/cnc.js), in mm to 0.001 mm.
   Bits: an inside corner can't be cut sharper than the bit, so each loop is cut with the biggest straight bit whose radius
   fits its smallest inside curve (the drawing's dog bones say which bit it was drawn for). Holes are routed when a bit fits
   them (exact size), else drilled at their own diameter.
   Data: S.job.dxfParts = [{ id, set, file, text, qty, mat }] (the DXF text is kept, so the job always cuts the file itself). */
'use strict';

const DXF_JOIN = 0.0005;   // inches: loose ends this close are one point
const DXF_CHORD = 0.0002;  // inches: an arc is cut as straight steps no more than this off the true curve
const DXF_NAME_TOL = 0.0006;
// inches: a dog bone drawn exactly the bit's radius only lets the bit in if its path is a hair less than a radius in
// (exactly a radius folds the dog bone to a point, which drops it). 0.0001" is far under what a router holds.
const DXF_REACH = 0.0001; // inches: a size in a file name has 3 decimals, so it can be up to 0.0005" off the drawing

/* ----- Reading the file ----- */
function dxfRead(text) {
  const raw = String(text || '').split(/\r?\n/), P = [];
  for (let i = 0; i + 1 < raw.length; i += 2) P.push([parseInt(raw[i].trim(), 10), raw[i + 1].trim()]);
  let units = 0, sec = '', cur = null, poly = null;
  const ents = [], other = {};
  const done = () => { if (cur && cur.t !== 'VERTEX' && cur.t !== 'SEQEND') ents.push(cur); cur = null; };
  for (let i = 0; i < P.length; i++) {
    const [k, v] = P[i];
    if (k === 0 && v === 'SECTION') { done(); sec = ''; continue; }
    if (k === 2 && !sec) { sec = v; continue; }
    if (k === 0 && v === 'ENDSEC') { done(); if (poly) { ents.push(poly); poly = null; } sec = ''; continue; }
    if (sec === 'HEADER') { if (k === 9 && v === '$INSUNITS' && P[i + 1] && P[i + 1][0] === 70) units = +P[i + 1][1]; continue; }
    if (sec !== 'ENTITIES') continue;
    if (k === 0) {
      done();
      if (v === 'VERTEX' && poly) { cur = { t: 'VERTEX' }; poly.v.push({ x: 0, y: 0, b: 0 }); continue; }
      if (v === 'SEQEND') { if (poly) ents.push(poly); poly = null; continue; }
      cur = { t: v, l: '', f: 0, v: [] }; if (v === 'POLYLINE') { poly = cur; cur = null; }
      continue;
    }
    const tgt = cur && cur.t === 'VERTEX' ? null : cur || poly;
    if (cur && cur.t === 'VERTEX') { const q = poly.v[poly.v.length - 1], f = parseFloat(v); if (k === 10) q.x = f; else if (k === 20) q.y = f; else if (k === 42) q.b = f; continue; }
    if (!tgt) continue;
    if (k === 8) { tgt.l = v; continue; }
    if (k === 70) { tgt.f = +v; continue; }
    const f = parseFloat(v);
    if (tgt.t === 'LWPOLYLINE') { if (k === 10) tgt.v.push({ x: f, y: 0, b: 0 }); else if (k === 20 && tgt.v.length) tgt.v[tgt.v.length - 1].y = f; else if (k === 42 && tgt.v.length) tgt.v[tgt.v.length - 1].b = f; continue; }
    if (tgt[k] === undefined) tgt[k] = f;
  }
  done();
  const known = /^(LINE|ARC|CIRCLE|LWPOLYLINE|POLYLINE)$/;
  ents.filter(e => !known.test(e.t)).forEach(e => { other[e.t] = (other[e.t] || 0) + 1; });
  return { units, ents: ents.filter(e => known.test(e.t)), other };
}

// What a layer means: { role: 'outline' | 'thru' | 'pocket' | 'groove' | 'drill' | '', depth (inches) or null, width }.
// Exported for the part editor's single-part DXF import too (js/partedit.js).
function dxfLayer(layer, k) {
  const l = String(layer || ''), sc = k || 1;
  const num = (m, unitAt) => { if (!m) return null; const u = (m[unitAt] || '').toLowerCase(); return +m[1] * (u === 'mm' ? 1 / 25.4 : u === 'in' || u === 'inch' ? 1 : sc); };
  const depth = num(l.match(/(\d*\.?\d+)\s*(in|inch|mm)?[_\s-]*DEEP/i), 2) ?? num(l.match(/(?:^|[^A-Z])D(\d*\.?\d+)\s*(in|mm)?/i), 2);
  const width = num(l.match(/(?:^|[^A-Z])W(\d*\.?\d+)\s*(in|mm)?/i), 2);
  if (/THRU|THROUGH/i.test(l)) return { role: 'thru', depth: null, width };
  if (/POCKET/i.test(l)) return { role: 'pocket', depth, width };
  if (/GROOVE|DADO/i.test(l)) return { role: 'groove', depth, width };
  if (/DRILL|HOLE|BORE/i.test(l)) return { role: 'drill', depth, width };
  if (/OUTSIDE|OUTLINE|PROFILE|BORDER/i.test(l)) return { role: 'outline', depth: null, width };
  return { role: '', depth, width };
}

// The file name's own size, units and count: P05_28.995x17.754x0.497_in_qty1.dxf.
function dxfNameInfo(file) {
  const b = String(file || '').split('/').pop().replace(/\.dxf$/i, '');
  const m = b.match(/^(.*?)[_\s-]+(\d*\.?\d+)\s*x\s*(\d*\.?\d+)(?:\s*x\s*(\d*\.?\d+))?(?:[_\s-]*(in|inch|mm))?(?:[_\s-]*qty\s*(\d+))?/i);
  if (!m) return { name: b, qty: 1 };
  const u = (m[5] || '').toLowerCase(), k = u === 'mm' ? 1 / 25.4 : 1;
  return { name: m[1] || b, L: +m[2] * k, W: +m[3] * k, T: m[4] ? +m[4] * k : null, units: u ? (u === 'mm' ? 'mm' : 'in') : '', qty: m[6] ? Math.max(1, +m[6]) : 1 };
}

/* ----- Geometry: segments (lines and true arcs), joined into loops ----- */
// A segment: { a, b } straight, or with arc { cx, cy, r, ccw } from a to b.
function dxfSegs(e, k) {
  const S = (x, y) => ({ x: x * k, y: y * k });
  if (e.t === 'LINE') return [{ a: S(e[10], e[20]), b: S(e[11], e[21]) }];
  if (e.t === 'ARC') {
    const r = e[40] * k, cx = e[10] * k, cy = e[20] * k, a0 = e[50] * Math.PI / 180, a1 = e[51] * Math.PI / 180;
    return [{ a: { x: cx + r * Math.cos(a0), y: cy + r * Math.sin(a0) }, b: { x: cx + r * Math.cos(a1), y: cy + r * Math.sin(a1) }, arc: { cx, cy, r, ccw: true } }];
  }
  if (e.t === 'LWPOLYLINE' || e.t === 'POLYLINE') {
    const V = e.v.map(p => ({ ...S(p.x, p.y), b: p.b || 0 })), closed = !!(e.f & 1), out = [];
    for (let i = 0; i < V.length - (closed ? 0 : 1); i++) {
      const a = V[i], b = V[(i + 1) % V.length];
      if (Math.hypot(b.x - a.x, b.y - a.y) < 1e-9) continue;
      out.push(a.b ? { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, arc: dxfBulgeArc(a, b, a.b) } : { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } });
    }
    return out;
  }
  return [];
}
// A DXF bulge (tan of a quarter of the sweep, + counterclockwise) as a circle.
function dxfBulgeArc(a, b, bulge) {
  const dx = b.x - a.x, dy = b.y - a.y, c = Math.hypot(dx, dy), s = Math.abs(bulge), r = c * (1 + s * s) / (4 * s);
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, h = r - c * s / 2, nx = -dy / c, ny = dx / c, sg = bulge > 0 ? 1 : -1;
  return { cx: mx + nx * h * sg, cy: my + ny * h * sg, r, ccw: bulge > 0 };
}
// The arc's sweep from a to b (radians, positive).
function dxfSweep(s) {
  const A = s.arc, t0 = Math.atan2(s.a.y - A.cy, s.a.x - A.cx), t1 = Math.atan2(s.b.y - A.cy, s.b.x - A.cx);
  let d = A.ccw ? t1 - t0 : t0 - t1; while (d <= 1e-12) d += 2 * Math.PI; return { t0, d };
}
// Points along a segment, after its start: an arc in steps no more than DXF_CHORD off the curve.
function dxfFlat(s) {
  if (!s.arc) return [s.b];
  const { t0, d } = dxfSweep(s), r = s.arc.r, step = r > DXF_CHORD ? 2 * Math.acos(1 - DXF_CHORD / r) : d, n = Math.max(2, Math.ceil(d / step)), out = [];
  for (let i = 1; i < n; i++) { const t = t0 + (s.arc.ccw ? 1 : -1) * d * i / n; out.push({ x: s.arc.cx + r * Math.cos(t), y: s.arc.cy + r * Math.sin(t) }); }
  out.push(s.b); return out;
}
// The true extremes of a segment (an arc's top, bottom, left and right where it passes them).
function dxfExtent(s) {
  const pts = [s.a, s.b]; if (!s.arc) return pts;
  const { t0, d } = dxfSweep(s), sg = s.arc.ccw ? 1 : -1;
  for (let q = 0; q < 4; q++) { const ang = q * Math.PI / 2; let rel = sg * (ang - t0); while (rel < 0) rel += 2 * Math.PI; while (rel >= 2 * Math.PI) rel -= 2 * Math.PI; if (rel <= d) pts.push({ x: s.arc.cx + s.arc.r * Math.cos(ang), y: s.arc.cy + s.arc.r * Math.sin(ang) }); }
  return pts;
}
const dxfRev = s => ({ a: s.b, b: s.a, ...(s.arc ? { arc: { ...s.arc, ccw: !s.arc.ccw } } : {}) });
// Joins one layer's segments end to end into loops (closed) and runs (open).
function dxfChain(segs) {
  const left = segs.slice(), out = [], near = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) <= DXF_JOIN;
  while (left.length) {
    const run = [left.shift()];
    let grew = true;
    while (grew && !near(run[run.length - 1].b, run[0].a)) {
      grew = false;
      const end = run[run.length - 1].b;
      for (let i = 0; i < left.length; i++) {
        if (near(left[i].a, end)) { run.push(left.splice(i, 1)[0]); grew = true; break; }
        if (near(left[i].b, end)) { run.push(dxfRev(left.splice(i, 1)[0])); grew = true; break; }
      }
      if (!grew) { const st = run[0].a; for (let i = 0; i < left.length; i++) { if (near(left[i].b, st)) { run.unshift(left.splice(i, 1)[0]); grew = true; break; } if (near(left[i].a, st)) { run.unshift(dxfRev(left.splice(i, 1)[0])); grew = true; break; } } }
    }
    out.push({ segs: run, closed: run.length > 1 && near(run[run.length - 1].b, run[0].a) || (run.length === 1 && !!run[0].full) });
  }
  return out;
}
const dxfLoopPts = lp => { const P = [lp.segs[0].a]; lp.segs.forEach(s => P.push(...dxfFlat(s))); if (lp.closed) P.pop(); return P; };
const dxfArea = P => P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p.x * q.y - q.x * p.y; }, 0) / 2;
function dxfInside(p, P) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; }
  return c;
}
// Distance from a point to a polygon's edge (to let a point lie on the edge).
function dxfEdgeDist(p, P) {
  let d = Infinity;
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0; d = Math.min(d, Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)); }
  return d;
}
// The smallest inside (concave) curve of a loop, seen from the side that is cut away: a bit bigger than it can't reach.
// For the outline the waste is outside, for a cut-out or pocket the waste is inside. Infinity when the loop has no curves;
// sharp: true when it has an inside corner with no curve at all.
function dxfInsideRadius(lp, wasteInside) {
  const P = dxfLoopPts(lp), ccw = dxfArea(P) > 0; let r = Infinity, sharp = false;
  lp.segs.forEach((s, i) => {
    if (s.arc) { const bend = s.arc.ccw === ccw; if (wasteInside ? bend : !bend) r = Math.min(r, s.arc.r); return; }
    const n = lp.segs[(i + 1) % lp.segs.length]; if (n.arc || !lp.closed) return;
    const ux = s.b.x - s.a.x, uy = s.b.y - s.a.y, vx = n.b.x - n.a.x, vy = n.b.y - n.a.y, L = Math.hypot(ux, uy) * Math.hypot(vx, vy); if (!L) return;
    const cr = (ux * vy - uy * vx) / L; if (Math.abs(cr) < 0.02) return;
    const left = cr > 0; // turns left
    if (wasteInside ? left === ccw : left !== ccw) sharp = true;
  });
  return { r, sharp };
}

/* ----- One part ----- */
const DXF_CACHE = new Map();
function dxfPart(rec) {
  const key = rec.id + '|' + (rec.text || '').length + '|' + rec.file;
  if (DXF_CACHE.has(key)) return DXF_CACHE.get(key);
  const out = dxfPartRead(rec); DXF_CACHE.set(key, out); return out;
}
function dxfPartRead(rec) {
  const info = dxfNameInfo(rec.file), problems = [], notes = [];
  let d; try { d = dxfRead(rec.text); } catch (err) { return { info, problems: ['The file could not be read: ' + err.message], notes, feats: [] }; }
  // Units: the file's own setting first (1 inches, 4 mm, 5 cm, 6 m); a file that doesn't say uses its name's _in_ / _mm_.
  const U = { 1: [1, 'inches'], 4: [1 / 25.4, 'mm'], 5: [1 / 2.54, 'cm'], 6: [1000 / 25.4, 'metres'] }[d.units];
  let k = U ? U[0] : info.units === 'mm' ? 1 / 25.4 : info.units === 'in' ? 1 : 0, unitName = U ? U[1] : info.units === 'mm' ? 'mm' : 'inches';
  if (!U && !info.units) { problems.push('The file does not say its units (inches or mm), and neither does its name. Nothing is guessed: export it again with units set.'); k = 1; }
  if (U && info.units && (info.units === 'mm') !== (d.units === 4)) problems.push(`The file says ${unitName} but its name says ${info.units}.`);
  Object.entries(d.other).forEach(([t, n]) => {
    if (/^(TEXT|MTEXT|DIMENSION|POINT|ATTRIB|ATTDEF|VIEWPORT|HATCH|LEADER|MLEADER)$/.test(t)) notes.push(`${n} ${t.toLowerCase()} item${n > 1 ? 's' : ''} in the file (notes, not cuts) left out.`);
    else problems.push(`${n} ${t} item${n > 1 ? 's' : ''} in the file can't be read yet (${t === 'INSERT' ? 'a block: explode it' : t === 'SPLINE' || t === 'ELLIPSE' ? 'a curve: save it as arcs and lines' : 'unknown'}).`);
  });
  // Group by layer.
  const byLayer = {}; d.ents.forEach(e => { (byLayer[e.l || '0'] = byLayer[e.l || '0'] || []).push(e); });
  let outline = null; const feats = [];
  Object.entries(byLayer).forEach(([layer, list]) => {
    const rule = dxfLayer(layer, k);
    const circles = list.filter(e => e.t === 'CIRCLE').map(e => ({ x: e[10] * k, y: e[20] * k, r: e[40] * k }));
    const loops = dxfChain(list.filter(e => e.t !== 'CIRCLE').flatMap(e => dxfSegs(e, k)));
    if (!rule.role) { problems.push(`Layer "${layer}" isn't one we know how to cut (${list.length} item${list.length > 1 ? 's' : ''}). Name it OUTSIDE_PROFILE, THRU_..., POCKET_0.25in_DEEP, GROOVE_W0.25_D0.25 or DRILL.`); return; }
    if (rule.role === 'outline') {
      const closed = loops.filter(l => l.closed), open = loops.filter(l => !l.closed);
      if (open.length) problems.push(`The outline (layer ${layer}) has ${open.length} open end${open.length > 1 ? 's' : ''}: it doesn't close.`);
      if (closed.length > 1) problems.push(`Layer ${layer} has ${closed.length} closed shapes; a part has one outline.`);
      if (closed[0]) outline = { layer, loop: closed[0] };
      circles.forEach(c => feats.push({ kind: 'hole', layer, thru: true, x: c.x, y: c.y, r: c.r }));
      return;
    }
    circles.forEach(c => feats.push({ kind: 'hole', layer, thru: rule.role === 'thru' || rule.depth === null, depth: rule.depth, x: c.x, y: c.y, r: c.r }));
    loops.forEach(lp => {
      if (rule.role === 'groove' && !lp.closed) { feats.push({ kind: 'groove', layer, depth: rule.depth, width: rule.width, loop: lp }); return; }
      if (!lp.closed) { problems.push(`A ${rule.role === 'thru' ? 'cut-out' : rule.role} on layer ${layer} doesn't close (its ends are ${fmtLen(Math.hypot(lp.segs[0].a.x - lp.segs[lp.segs.length - 1].b.x, lp.segs[0].a.y - lp.segs[lp.segs.length - 1].b.y), 1)} apart).`); return; }
      feats.push({ kind: rule.role === 'thru' ? 'cutout' : 'pocket', layer, thru: rule.role === 'thru', depth: rule.depth, loop: lp });
    });
    if (rule.role === 'pocket' && rule.depth === null) problems.push(`Layer ${layer} doesn't say how deep (like POCKET_0.25in_DEEP).`);
  });
  if (!outline) { problems.push('No closed outline (layer OUTSIDE_PROFILE).'); return { info, problems, notes, feats: [], unitName }; }
  // Size: the true extremes of the outline (arcs included), moved so the part starts at 0,0.
  const ext = outline.loop.segs.flatMap(dxfExtent), x0 = Math.min(...ext.map(p => p.x)), y0 = Math.min(...ext.map(p => p.y));
  const L = Math.max(...ext.map(p => p.x)) - x0, W = Math.max(...ext.map(p => p.y)) - y0;
  const mv = p => ({ x: p.x - x0, y: p.y - y0 }), mvSeg = s => ({ a: mv(s.a), b: mv(s.b), ...(s.arc ? { arc: { ...s.arc, cx: s.arc.cx - x0, cy: s.arc.cy - y0 } } : {}) });
  const oLoop = { segs: outline.loop.segs.map(mvSeg), closed: true }, oPts = dxfLoopPts(oLoop);
  feats.forEach(f => { if (f.loop) f.loop = { segs: f.loop.segs.map(mvSeg), closed: f.loop.closed }; if (f.x !== undefined) { f.x -= x0; f.y -= y0; } });
  if (info.L > 0) {
    const a = [L, W].sort((p, q) => q - p), b = [info.L, info.W].sort((p, q) => q - p);
    if (Math.abs(a[0] - b[0]) > DXF_NAME_TOL || Math.abs(a[1] - b[1]) > DXF_NAME_TOL) problems.push(`Drawn ${fmtIn4(L)} × ${fmtIn4(W)}, but the file name says ${fmtIn4(info.L)} × ${fmtIn4(info.W)}.`);
  } else notes.push('The file name has no size to check the drawing against.');
  // Every cut inside the part.
  const inPart = p => dxfInside(p, oPts) || dxfEdgeDist(p, oPts) <= DXF_JOIN;
  feats.forEach(f => {
    const pts = f.loop ? dxfLoopPts(f.loop) : [{ x: f.x, y: f.y }];
    if (!pts.every(inPart)) problems.push(`A ${f.kind} on layer ${f.layer} runs outside the part.`);
    if (f.depth !== null && f.depth !== undefined && !(f.depth > 0)) problems.push(`Layer ${f.layer}: depth ${f.depth} is not a depth.`);
  });
  const oIn = dxfInsideRadius(oLoop, false);
  return { info, L, W, outline: oLoop, oPts, oIn, feats, problems, notes, unitName };
}
const fmtIn4 = v => `${(+v).toFixed(4).replace(/0+$/, '').replace(/\.$/, '')}"`;

/* ----- The job's DXF parts ----- */
const dxfList = () => (S.job && S.job.dxfParts) || [];
// Problems that hold a part back, with the job's material: everything from the file plus the material checks.
function dxfCheck(rec) {
  // 0.64.723: a part in a DXF unit is cut for its material's thickness (dxfunit.js), not held for it.
  const ad = typeof dxfAdaptedFor === 'function' ? dxfAdaptedFor(rec) : null;
  const p = ad && ad.p ? ad.p : dxfPart(rec), problems = p.problems.slice(), notes = p.notes.slice(), m = mat(rec.mat);
  if (ad && ad.problem) problems.push(ad.problem);
  if (ad && ad.p) notes.unshift(ad.p.adapted.said);
  const T = p.info.T;
  if (!m) problems.push('Pick a material.');
  else if ((m.kind || 'sheet') !== 'sheet') problems.push(`${m.name} is not a sheet material.`);
  else if (T > 0 && Math.abs(m.thick - T) > 0.002 && !(ad && (ad.p || ad.problem))) problems.push(`Drawn for ${fmtIn4(T)} stock, but ${m.name} is ${fmtIn4(m.thick)}. The slots and tabs were sized for ${fmtIn4(T)}: measure the sheets, then set the material's thickness (or ask for files drawn for it).`);
  // A sharp inside corner in a pocket or cut-out: a round bit can't make it, so it's said, not hidden.
  const B = typeof cncBits === 'function' ? cncBits() : [], small = B.length ? B[B.length - 1][1] / 25.4 : 0;
  const sharp = (p.feats || []).filter(f => f.loop && f.loop.closed && dxfInsideRadius(f.loop, true).sharp);
  if (sharp.length && small) notes.push(`${sharp.length} ${sharp.length > 1 ? 'cuts have' : 'cut has'} sharp inside corners (${[...new Set(sharp.map(f => f.layer))].join(', ')}): the smallest bit leaves a ${fmtIn4(small / 2)} radius there.`);
  (p.feats || []).forEach(f => { if (m && f.depth > 0 && !f.thru && f.depth >= m.thick - 1e-6) problems.push(`Layer ${f.layer} is ${fmtIn4(f.depth)} deep, as deep as the part.`); });
  return { p, problems, notes, ok: !problems.length };
}
// The straight bits, biggest first, in inches: [id, dia].
const dxfBits = () => cncBits().map(([n, mm]) => [n, mm / 25.4]);
// The biggest bit that reaches every inside curve of a loop (radius) and fits its narrowest part.
function dxfBitFor(rad, narrow) {
  const B = dxfBits(); if (!B.length) return null;
  return B.find(([, dia]) => dia / 2 <= rad + 1e-4 && dia < narrow - 1e-4) || null;
}
const dxfNarrow = P => { const xs = P.map(p => p.x), ys = P.map(p => p.y); return Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); };

// CNC Cutlist parts for the job's DXF parts (mm, origin bottom left, y up, top face up). Held parts go in skipped.
function dxfJobParts() {
  const parts = [], skipped = [], mm = v => Math.round(v * 25.4 * 1000) / 1000;
  dxfList().forEach((rec, i) => {
    const where = `DXF parts · ${rec.set ? rec.set + ' · ' : ''}${dxfPart(rec).info.name}`, c = dxfCheck(rec);
    if (!c.ok) { c.problems.forEach(t => skipped.push(`${where}: ${t} Held back, not cut.`)); return; }
    const p = c.p, m = mat(rec.mat), T = m.thick, ops = [];
    const P = q => [mm(q.x), mm(q.y)], thruD = bit => mm(T) + ((cncTool(bit) || {}).thruExtra || 0.03);
    const route = (bit, path, depth) => cncRoutes(ops, { type: 'route', face: 'top', tool: bit, path: path.map(P) }, depth);
    // Holes: routed with the biggest bit that fits (cut to size), else drilled at their own size.
    p.feats.filter(f => f.kind === 'hole').forEach(f => {
      const bit = dxfBits().find(([, dia]) => dia * 1.6 <= 2 * f.r), depth = f.thru ? null : f.depth;
      if (bit) {
        const rr = f.r - bit[1] / 2, n = Math.max(12, Math.ceil(2 * Math.PI / (2 * Math.acos(Math.max(-1, 1 - DXF_CHORD / Math.max(rr, DXF_CHORD)))))), ring = [];
        for (let j = 0; j <= n; j++) { const t = 2 * Math.PI * j / n; ring.push({ x: f.x + rr * Math.cos(t), y: f.y + rr * Math.sin(t) }); }
        route(bit[0], ring, depth === null ? thruD(bit[0]) : mm(depth));
      } else ops.push({ type: 'drill', face: 'top', diameter: mm(2 * f.r), depth: depth === null ? mm(T) : mm(depth), points: [P(f)] });
    });
    // Cut-outs: the bit runs inside the line, its edge on the line; pockets are cleared to depth.
    p.feats.filter(f => f.kind === 'cutout' || f.kind === 'pocket').forEach(f => {
      // A loop with a sharp inside corner gets the smallest bit (the closest a round bit comes to a sharp corner).
      const pts = dxfLoopPts(f.loop), ins = dxfInsideRadius(f.loop, true), B = dxfBits(), bit = (ins.sharp ? B[B.length - 1] : dxfBitFor(ins.r, dxfNarrow(pts))) || B[B.length - 1];
      if (!bit || bit[1] >= dxfNarrow(pts)) { skipped.push(`${where}: a ${f.kind} on ${f.layer} is narrower than the smallest bit, held back`); return; }
      if (f.kind === 'pocket') {
        const ring = dxfPocket(pts, bit[1]);
        if (!ring.length) { skipped.push(`${where}: a pocket on ${f.layer} is smaller than the ${bit[0]} bit`); return; }
        ring.forEach(path => route(bit[0], path, mm(f.depth)));
        return;
      }
      const inner = dxfInset(pts, bit[1] / 2 - DXF_REACH);
      if (!inner.length) { skipped.push(`${where}: a cut-out on ${f.layer} is smaller than the ${bit[0]} bit`); return; }
      inner.forEach(r => route(bit[0], [...r, r[0]], thruD(bit[0])));
    });
    // Open grooves: as wide as the layer says, centred on the line.
    p.feats.filter(f => f.kind === 'groove').forEach(f => {
      const w = f.width || 0.25, bit = dxfBits().find(([, dia]) => dia <= w + 1e-4);
      if (!bit) { skipped.push(`${where}: a ${fmtIn4(w)} groove on ${f.layer} is narrower than the smallest bit`); return; }
      const line = [f.loop.segs[0].a, ...f.loop.segs.flatMap(dxfFlat)];
      if (w - bit[1] < 1e-4) route(bit[0], line, mm(f.depth || 0.25));
      else { const off = (w - bit[1]) / 2; [offsetPath(line, off, false), offsetPath(line, -off, false)].forEach(l => route(bit[0], l, mm(f.depth || 0.25))); }
    });
    // Inside corners of the outline: CNC Cutlist cuts the outline with its cutout bit, which must reach them.
    parts.push({
      id: `DXF-${i + 1}`, name: p.info.name, cabinet: rec.set || 'DXF parts', material: m.id, quantity: Math.max(1, Math.round(+rec.qty || 1)),
      outline: p.oPts.map(P), grain: m.grain ? 'x' : 'none', ops, comment: `From ${rec.file}`,
    });
  });
  return { parts, skipped };
}
// Rings that clear a pocket with a bit of diameter dia: the first one bit radius in from the edge, then one more every
// half a bit, until nothing is left. Each ring is at most a bit radius from the next, so no island of wood is left in
// between, and whatever is inside the last ring is narrower than the bit (Clipper keeps tight dog bones and narrow
// slots right, where a plain offset of many short arc steps could fold over).
function dxfPocket(pts, dia) {
  if (typeof ClipperLib === 'undefined' || typeof vcOffset !== 'function') return pocketPaths(pts, dia, { stepover: 50 });
  const out = []; let d = dia / 2 - DXF_REACH, last = 0;
  for (let n = 0; n < 2000; n++) { const R = dxfInset(pts, d); if (!R.length) break; R.forEach(r => out.push([...r, r[0]])); last = d; d += dia / 2; }
  // The middle: the deepest ring that still fits (found by halving), so the strip between the last ring and the middle is cut too.
  if (last) { let lo = last, hi = d; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (dxfInset(pts, m).length) lo = m; else hi = m; } if (lo - last > 1e-4) dxfInset(pts, lo).forEach(r => out.push([...r, r[0]])); }
  return out.reverse();   // inside out: the middle first, the edge pass last
}
// A closed loop moved in by d (the bit's center path for a cut-out), using Clipper so tight dog bones stay right.
function dxfInset(pts, d) {
  if (typeof ClipperLib === 'undefined' || typeof vcOffset !== 'function') { const sg = dxfArea(pts) > 0 ? 1 : -1, r = offsetPath(pts, d * sg, true); return Math.sign(dxfArea(r)) === sg ? [r] : []; }
  const ccw = dxfArea(pts) > 0, src = ccw ? pts : pts.slice().reverse();
  return vcOffset([src], -d, true).filter(r => r.length > 2 && dxfArea(r) > 0);
}

/* ----- Importing ----- */
async function dxfImportFiles(files) {
  const got = [];
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      const set = f.name.replace(/\.zip$/i, '').replace(/-\d{8}T\d{6}Z-\d+-\d+$/, '');
      let list; try { list = await unzipTexts(await f.arrayBuffer()); } catch (err) { flash(`${f.name}: ${err.message}`); continue; }
      const dec = new TextDecoder();
      list.filter(x => /\.dxf$/i.test(x.name) && !/(^|\/)(__MACOSX|\._)/.test(x.name)).forEach(x => {
        const parts = x.name.split('/'), inner = parts.length > 1 ? parts[parts.length - 2] : '';
        got.push({ set: inner || set, file: parts.pop(), text: dec.decode(x.data) });
      });
    } else if (/\.dxf$/i.test(f.name)) got.push({ set: (f.webkitRelativePath || '').split('/').slice(-2, -1)[0] || 'DXF parts', file: f.name, text: await f.text() });
  }
  if (!got.length) { flash('No DXF files in that.'); return; }
  got.sort((a, b) => (a.set + '/' + a.file).localeCompare(b.set + '/' + b.file, undefined, { numeric: true }));
  mutate(() => {
    const L = S.job.dxfParts = S.job.dxfParts || [];
    got.forEach(g => {
      const ex = L.find(r => r.set === g.set && r.file === g.file), info = dxfNameInfo(g.file);
      const rec = ex || { id: uid('dx'), set: g.set, file: g.file, qty: info.qty || 1, mat: '' };
      rec.text = g.text; if (!rec.mat) rec.mat = dxfAutoMat(info.T); if (!ex) L.push(rec);
    });
  });
  DXF_CACHE.clear();
  const bad = got.length - dxfList().filter(r => got.some(g => g.set === r.set && g.file === r.file) && dxfCheck(r).ok).length;
  flash(`Brought in ${got.length} DXF part${got.length > 1 ? 's' : ''}${bad ? `; ${bad} held back, see DXF parts` : ', all checked'}`);
}
// DXF part files that came with a Bid Reader takeoff (tk.dxfParts: [{ set, file, text }], Bid Reader 0.66.0) go into
// the new job s as they are, each with the sheet material drawn for it when there is exactly one. Returns the job note.
function dxfFromTakeoff(list, s) {
  const prev = S; S = s;
  try {
    s.job.dxfParts = list.map(x => { const info = dxfNameInfo(x.file); return { id: uid('dx'), set: String(x.set || 'DXF parts').slice(0, 80), file: String(x.file).split('/').pop(), text: x.text, qty: info.qty || 1, mat: dxfAutoMat(info.T) }; });
    DXF_CACHE.clear();
    const held = s.job.dxfParts.filter(r => !dxfCheck(r).ok).length, sets = [...new Set(s.job.dxfParts.map(r => r.set))];
    return `DXF parts from Bid Reader (Cut list › DXF parts): ${s.job.dxfParts.length} part${s.job.dxfParts.length === 1 ? '' : 's'} in ${sets.join(', ')}, cut exactly as drawn.` +
      (held ? ` ${held} held back until fixed (most often: pick the material, or its thickness doesn't match the drawing).` : ' All checked.') +
      // 0.64.720: a part file says nothing about where the part goes, so nothing is drawn put together from it alone.
      ' The part files don\'t say where each part goes, so no units are drawn: a DXF unit needs the maker\'s assembly (a STEP file or drawings that show where each part goes).';
  } finally { S = prev; }
}
// The sheet material as thick as the part was drawn (within 0.002"), if there is exactly one; else none (the card asks).
function dxfAutoMat(T) {
  if (!(T > 0)) return '';
  const hit = S.materials.filter(m => (m.kind || 'sheet') === 'sheet' && Math.abs(m.thick - T) <= 0.002);
  return hit.length === 1 ? hit[0].id : '';
}

/* ----- The card on the Cut list tab ----- */
function dxfCard() {
  const L = dxfList();
  const pick = `<label class="btn sm${L.length ? '' : ' primary'}">${icon('upload')}Import DXF parts<input type="file" class="dxf-in" accept=".dxf,.zip,application/zip,application/dxf" multiple hidden></label>`;
  if (!L.length) return `<div class="card dxfparts">${cardHead('DXF parts', pick)}<div class="note">Cut a customer's own part files exactly as drawn: pick .dxf files or a zip of them (one part per file). Each part is checked against the size in its file name, and anything that doesn't check out is held back, never adjusted.</div></div>`;
  const sheets = S.materials.filter(m => (m.kind || 'sheet') === 'sheet');
  const sets = [...new Set(L.map(r => r.set))];
  const cutBit = (CNC_LIB.tools.find(t => t.type === 'cutout') || {}), cutR = cutBit.dia ? cutBit.dia / 25.4 / 2 : 0;
  const rows = sets.map(set => {
    const list = L.filter(r => r.set === set), checks = list.map(dxfCheck), held = checks.filter(c => !c.ok).length;
    const setMat = [...new Set(list.map(r => r.mat))].length === 1 ? list[0].mat : '';
    const matSel = (cls, id, v) => `<select class="${cls}" data-id="${esc(id)}" aria-label="Material"><option value="">Pick a material…</option>${sheets.map(m => `<option value="${esc(m.id)}"${m.id === v ? ' selected' : ''}>${esc(m.name)} · ${fmtIn4(m.thick)}</option>`).join('')}</select>`;
    const body = list.map((r, j) => {
      const c = checks[j], p = c.p, f = p.feats || [], cnt = k => f.filter(x => x.kind === k).length;
      const depths = [...new Set(f.filter(x => !x.thru && x.depth > 0).map(x => fmtIn4(x.depth)))];
      const what = [cnt('cutout') && `${cnt('cutout')} cut-out${cnt('cutout') > 1 ? 's' : ''}`, cnt('pocket') && `${cnt('pocket')} pocket${cnt('pocket') > 1 ? 's' : ''}`, cnt('groove') && `${cnt('groove')} groove${cnt('groove') > 1 ? 's' : ''}`, cnt('hole') && `${cnt('hole')} hole${cnt('hole') > 1 ? 's' : ''}`].filter(Boolean).join(', ') + (depths.length ? ` (${depths.join(', ')} deep)` : '');
      // Tight curves on the outline are said once above the table; a sharp inside corner (no dog bone) is said on its part.
      const corner = p.oIn && p.oIn.sharp ? 'The outline has sharp inside corners (no dog bones): a round bit leaves them rounded.' : '';
      return `<tr class="${c.ok ? '' : 'dxf-bad'}"><td><b>${esc(p.info.name)}</b><div class="muted sm">${esc(r.file)}</div></td>
        <td class="n">${p.L ? `${fmtIn4(p.L)} × ${fmtIn4(p.W)}` : '—'}${p.adapted ? `<div class="muted sm">made for ${fmtIn4(p.adapted.to)} (drawn ${fmtIn4(p.adapted.from)})</div>` : p.info.T ? `<div class="muted sm">drawn ${fmtIn4(p.info.T)} thick</div>` : ''}</td>
        <td style="width:60px"><input type="text" class="dxf-qty num" data-id="${esc(r.id)}" value="${r.qty || 1}" aria-label="Quantity"></td>
        <td>${matSel('dxf-mat', r.id, r.mat)}</td><td class="muted">${esc(what || 'outline only')}</td>
        <td>${c.ok ? `<span class="ok">✓ Checked</span>` : `<b class="bad">Held back</b>`}${[...c.problems, ...(corner ? [corner] : []), ...c.notes].map(t => `<div class="sm${c.problems.includes(t) || t === corner ? ' bad' : ' muted'}">${esc(t)}</div>`).join('')}</td>
        <td style="width:40px"><button class="btn sm" data-act="dxf-del" data-id="${esc(r.id)}" aria-label="Remove ${esc(p.info.name)}">×</button></td></tr>`;
    }).join('');
    return `<tr class="dxf-set"><th colspan="3">${esc(set)} · ${list.length} part${list.length > 1 ? 's' : ''}${held ? ` · <span class="bad">${held} held back</span>` : ' · all checked'}</th><th colspan="3">All parts: ${matSel('dxf-setmat', set, setMat)}</th><th><button class="btn sm" data-act="dxf-delset" data-id="${esc(set)}" aria-label="Remove ${esc(set)}">×</button></th></tr>${body}`;
  }).join('');
  const smallest = Math.min(...L.map(r => { const p = dxfPart(r); return p.oIn ? p.oIn.r : Infinity; }));
  const bitNote = cutR && smallest < cutR - 1e-4 ? `<div class="note bad">These outlines have ${fmtIn4(smallest)} inside curves (drawn for a ${fmtIn4(smallest * 2)} bit). CNC Cutlist cuts outlines with its cutout bit (${esc(cutBit.id)}, ${fmtIn4(cutR * 2)}), which leaves those corners rounded and the joints won't close. Cut these sheets with a ${fmtIn4(smallest * 2)} cutout bit.</div>` : '';
  return `<div class="card dxfparts">${cardHead(`DXF parts (${L.length})`, pick)}${bitNote}
    <div class="tscroll"><table class="t"><thead><tr><th>Part</th><th class="r">Size</th><th>Qty</th><th>Material</th><th>Cuts</th><th>Check</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="note">Sizes come straight from each drawing (a part placed in a DXF unit is made for its material's thickness, and says what changed). They go to the CNC with the cabinets (Save CNC parts); a part held back is left off and listed there.</div></div>`;
}
function dxfAct(a, id) {
  switch (a) {
    case 'dxf-del': mutate(() => { S.job.dxfParts = dxfList().filter(r => r.id !== id); }); return true;
    case 'dxf-delset': if (typeof confirmDel === 'function' && !confirmDel(id)) return true; mutate(() => { S.job.dxfParts = dxfList().filter(r => r.set !== id); }); return true;
  }
  return false;
}
document.addEventListener('change', e => {
  const t = e.target; if (!t.classList) return;
  if (t.classList.contains('dxf-in')) { const fs = [...(t.files || [])]; t.value = ''; if (fs.length) dxfImportFiles(fs); return; }
  if (t.classList.contains('dxf-qty')) { mutate(() => { const r = dxfList().find(x => x.id === t.dataset.id); if (r) r.qty = Math.max(1, parseInt(t.value, 10) || 1); }); return; }
  if (t.classList.contains('dxf-mat')) { mutate(() => { const r = dxfList().find(x => x.id === t.dataset.id); if (r) r.mat = t.value; }); return; }
  if (t.classList.contains('dxf-setmat')) { mutate(() => { dxfList().filter(x => x.set === t.dataset.id).forEach(r => { r.mat = t.value; }); }); }
});
