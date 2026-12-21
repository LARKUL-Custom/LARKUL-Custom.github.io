/* ---------- Mirrors and medicine cabinets (0.64.470) ---------- */
// Ayden 2026-12-16 (Covered Bridge master bath: "can we add mirrors like they have in the bathroom?"; ID-1.5, ID-3.4,
// ID-6.16: two Rejuvenation Oliver Dual Mount Frameless Medicine Cabinets, 20 x 30, rounded corners, stainless frame,
// recessed between the L5 sconces). A fixture of kind 'mirror' on a wall, like a wall light: { wall, side, off, w, h,
// elev (its bottom off the floor), d (how far it stands out of the wall), mirShape (rect, rounded, arch, round, oval),
// mirR (corner radius, rounded), mirFrame (frame width, 0 = no frame), color (frame finish), mirMount (recess: the
// box is in the wall and only the door stands out; wall: hung on the wall), mirMed (a medicine cabinet: the mirror is
// its door; hung on the wall its box shows behind it) }. Added from the Appliances tab (Mirrors) and a picked wall
// (Add mirror); over a sink it centres on the sink. Drawn in plan, elevation and 3D; the glass reflects the room in
// Realistic, Walk and walk files (real3d.js mirOn3). Keeps nothing out, not on the cut list or the price.
'use strict';
const MIR_SHAPES = [{ v: 'rect', l: 'Square corners' }, { v: 'rounded', l: 'Rounded corners' }, { v: 'arch', l: 'Arched top' }, { v: 'round', l: 'Round' }, { v: 'oval', l: 'Oval' }];
const MIR_FINISHES = [{ v: '#b9bdc2', l: 'Stainless' }, { v: '#b9bcbf', l: 'Polished nickel' }, { v: '#b08d57', l: 'Aged brass' }, { v: '#8f7148', l: 'Antique brass' }, { v: '#c9a45c', l: 'Polished brass' },
  { v: '#5a4632', l: 'Bronze' }, { v: '#3b3734', l: 'Aged iron' }, { v: '#1f1f1f', l: 'Matte black' }, { v: '#f2f0ec', l: 'White' }, { v: '#8a6a48', l: 'Wood' }];
const mirShape = f => MIR_SHAPES.some(o => o.v === f.mirShape) ? f.mirShape : 'rect';
const mirFrameW = f => Math.max(0, Math.min(+f.mirFrame || 0, Math.min(+f.w || 0, +f.h || 0) / 4));
const mirColor = f => f.color || '#b9bdc2';
// The outline, inset by e, as [u, t] points: u along from its left, t up from its bottom (counter-clockwise).
function mirOutline(f, e = 0) {
  const W = Math.max(0.5, (+f.w || 0) - 2 * e), H = Math.max(0.5, (+f.h || 0) - 2 * e), sh = mirShape(f), pts = [], N = 12;
  const arc = (cx, cy, rx, ry, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([e + cx + rx * Math.cos(a), e + cy + ry * Math.sin(a)]); } };
  if (sh === 'round' || sh === 'oval') { arc(W / 2, H / 2, W / 2, H / 2, -Math.PI / 2, 1.5 * Math.PI - 2 * Math.PI / 64, 63); return pts; }
  if (sh === 'arch') {
    const r = W / 2, top = Math.max(0, H - r);
    pts.push([e, e], [e + W, e]); arc(r, top, r, Math.min(r, H), 0, Math.PI, 24); return pts;
  }
  const r = sh === 'rounded' ? Math.max(0, Math.min((has(f, 'mirR') ? +f.mirR : 3) - e, W / 2, H / 2)) : 0;
  if (r < 0.01) return [[e, e], [e + W, e], [e + W, e + H], [e, e + H]];
  arc(W - r, r, r, r, -Math.PI / 2, 0, N); arc(W - r, H - r, r, r, 0, Math.PI / 2, N); arc(r, H - r, r, r, Math.PI / 2, Math.PI, N); arc(r, r, r, r, Math.PI, 1.5 * Math.PI, N);
  return pts;
}
// 3D, in the wall group (x along from its left, y up from the floor, z out of the wall face).
function mirror3(f, grp, hot) {
  const w = +f.w || 0, h = +f.h || 0, el = +f.elev || 0, d = Math.max(0.25, +f.d || 0.75), fr = mirFrameW(f), med = !!f.mirMed, onWall = f.mirMount === 'wall';
  if (w < 1 || h < 1) return;
  const R = typeof R3 !== 'undefined' && R3, col = mirColor(f);
  const frameMat = hot || (R && typeof metal3 === 'function' && !/^#(f2f0ec|8a6a48)$/i.test(col) ? metal3(col) : flat3(col));
  const shape = (e, hole) => { const s = new THREE.Shape(mirOutline(f, e).map(([u, t]) => new THREE.Vector2(u, el + t))); if (hole) s.holes.push(new THREE.Path(mirOutline(f, hole).map(([u, t]) => new THREE.Vector2(u, el + t)))); return s; };
  const slab = (s, z0, z1, mat) => { const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.05, z1 - z0), bevelEnabled: false, curveSegments: 8 }); const m = new THREE.Mesh(g, mat); m.position.z = z0; grp.add(m); return m; };
  // A medicine cabinet hung on the wall: its box behind the mirror door (the door 3/4" thick in front).
  const door = med && onWall ? Math.min(0.75, d / 2) : d;
  if (med && onWall && d - door > 0.1) slab(shape(0.125), 0, d - door, hot || (R && typeof metal3 === 'function' ? metal3(col) : flat3(col)));
  // The frame round the glass, or the glass's own edge when it has none.
  if (fr > 0.01) slab(shape(0, fr), d - door, d, frameMat);
  else slab(shape(0), d - door, d - 0.02, hot || flat3('#9fb0b3'));
  // The glass: the reflection in Realistic (real3d.js), plain silver otherwise. mir = the room's box (its walls, floor to
  // the tallest wall) in the room's frame, which the reflection lines up with.
  const g = new THREE.ShapeGeometry(shape(fr), 24), glass = new THREE.Mesh(g, hot || (R && typeof mirBase3 === 'function' ? mirBase3() : flat3('#cdd7dc')));
  glass.position.z = d - (fr > 0.01 ? 0.12 : 0.01); grp.add(glass);
  if (!hot && R && typeof MIR3 !== 'undefined' && S.walls.length) {
    const xs = S.walls.flatMap(q => [q.x1, q.x2]), ys = S.walls.flatMap(q => [q.y1, q.y2]), top = Math.max(...S.walls.map(q => +q.height || +S.wallHeight || 96));
    glass.userData.mir = [Math.min(...xs), 0, Math.min(...ys), Math.max(...xs), top, Math.max(...ys)].map(r3);
    glass.userData.noAO = true; glass.castShadow = false; MIR3.add(glass);
  }
}
// Elevation: its outline, and the glass inside the frame with two glints.
function mirElevArt(f, x, y, side) {
  const n3 = v => Math.round(v * 1000) / 1000, h = +f.h || 0, fr = mirFrameW(f);
  const path = pts => 'M' + pts.map(([u, t]) => `${n3(x + (side === -1 ? (+f.w || 0) - u : u))} ${n3(y + h - t)}`).join('L') + 'Z';
  const shape = `<path class="CLS" d="${path(mirOutline(f))}"${fr > 0.01 ? ` style="fill:${esc(mirColor(f))}"` : ''}/>`;
  const gw = (+f.w || 0) - 2 * fr, gh = h - 2 * fr, gx = x + fr, gy = y + fr, k = Math.min(gw, gh);
  let art = `<path class="fx-glass nss" d="${path(mirOutline(f, fr))}"/>`;
  if (k > 6) art += `<path class="fx-line nss" d="M${n3(gx + gw * 0.22)} ${n3(gy + gh * 0.3)}l${n3(k * 0.18)} ${n3(-k * 0.18)}M${n3(gx + gw * 0.22)} ${n3(gy + gh * 0.3 + k * 0.12)}l${n3(k * 0.3)} ${n3(-k * 0.3)}"/>`;
  return { shape, art };
}
function mirrorProps(f, R) {
  const sh = mirShape(f), fin = MIR_FINISHES.some(o => o.v === mirColor(f)) ? MIR_FINISHES : [...MIR_FINISHES, { v: mirColor(f), l: 'Own color' }];
  return `<div class="grid2">${fld('Shape', R, 'mirShape', sh, 'select', { options: MIR_SHAPES })}${sh === 'rounded' ? fld('Corner radius', R, 'mirR', has(f, 'mirR') ? +f.mirR : 3, 'len') : ''}
    ${fld('Frame width', R, 'mirFrame', +f.mirFrame || 0, 'len')}${fld('Frame finish', R, 'color', mirColor(f), 'select', { options: fin })}
    ${fld('Mounted', R, 'mirMount', f.mirMount === 'wall' ? 'wall' : 'recess', 'select', { options: [{ v: 'recess', l: 'Recessed in the wall' }, { v: 'wall', l: 'Hung on the wall' }] })}${fld('Stands out of the wall', R, 'd', +f.d || 0, 'len')}
    ${fld('Medicine cabinet', R, 'mirMed', !!f.mirMed, 'bool')}${fld('Elevation (bottom)', R, 'elev', +f.elev || 0, 'len')}</div>
    <div class="note">Reflects the room in Realistic, Walk and walk files. Recessed: only the door stands out of the wall. Over a sink it centres on the sink when added. Not on the cut list or the price.</div>`;
}
