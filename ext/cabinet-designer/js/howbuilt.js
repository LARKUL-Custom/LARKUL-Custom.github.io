/* ---------- How it's built: the cuts a custom cabinet needs, and whether it can be built ----------
   0.64.713 (Ayden 2026-12-27: "I also want a understanding process for when I make custom cabinets so it can be built and
   certain details it will tell me like degree of cut since it might be specialty with tapered hoods and such").
   Reads the product as it is built (the same parts the cut list, the CNC file and the 3D use) and works out, part by part:
   - where two parts meet at anything but square: the angle between them, the blade tilt for a mitre (both edges) or a
     bevelled butt (one edge on the other's face), and when that edge also runs on a taper, the compound cut (mitre + bevel)
     a mitre saw is set to,
   - tapers and odd corners on a part's outline (the CNC cuts those; the bevel along them is a saw job after),
   - kerfed skins: how many kerfs, how deep, how far apart, and whether they bend as tight as the ribs ask before they close,
   then sorts what it finds into: can't be built (parts in the same space, a part nothing holds, a size that works out to
   nothing, a skin that can't bend that tight), needs a decision (bigger than any sheet of its material, a sliver the CNC
   can't hold, angled joints with nothing to fasten them) and specialty work (past 45° tilts, compound cuts, kerf bends).
   Nothing is changed. Shape tab and Hood tab › How it's built; the drawing helper's "Custom builds" rule lists the same
   problems for the room.
   Frame: the product's own (x across W, y back through D, z up through H), mm, like verify.js. */
'use strict';
const HB_TOUCH = 2.0;      // mm: an edge this close to another part meets it
const HB_SQUARE = 0.5;     // degrees: closer to square than this is a square cut
const HB_SLIVER = 6.35;    // mm (1/4"): narrower than this the CNC can't hold the part
const HB_SAW_TILT = 45;    // most table, track and mitre saws tilt to 45°
const hbDeg = r => r * 180 / Math.PI;
const hbA = v => `${(Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '')}°`;
const hbIn = mm => fmtLen(Math.round(mm / 25.4 * 64) / 64, 1);
const hbDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const hbSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const hbNorm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const hbCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// A part Mozaik lists but never places: its position and turn are plain zeros, not formulas (21RHDXB4230's Lower and Upper
// SP, door panels cut for the doors and left at 0,0,0). It is cut, not assembled, so the joint and clash checks leave it out.
function mozLoose(r, i) {
  const q = r && r.parts[i], d = q && !q.lam && r.def && r.def.parts ? r.def.parts[i] : null; if (!d || !q.pos) return false;
  const z = v => v === 0 || v === '0';
  return [d.x, d.y, d.z].every(z) && Array.isArray(d.a) && d.a.every(z) && !q.pos.x && !q.pos.y && !q.pos.z;
}
// Each cut part of a Mozaik product placed in its frame: outline, thickness, which way it faces, world <-> part.
// none: parts that come out no size at all (Mozaik and the CNC file drop them); loose: parts it doesn't place (mozLoose).
function hbMozParts(c, r) {
  const Wmm = c.w * 25.4, out = [], skins = [], none = [], loose = [];
  r.parts.forEach((q, i) => {
    if (!(q.qty > 0) || q.group === 'metal') return;
    const bad = ![q.L, q.W, q.T, q.pos.x, q.pos.y, q.pos.z].every(isFinite) || (q.outline || []).some(p => !isFinite(p.x) || !isFinite(p.y));
    if (bad) { out.push({ i, name: q.name, bad: true }); return; }
    if (!(q.L > 0.5 && q.W > 0.5)) { none.push({ i, q }); return; }
    if (!q.outline || q.outline.length < 3) return;
    if (typeof mozSkin === 'function' && mozSkin(r, q, Wmm)) { skins.push({ i, q }); return; }
    if (mozLoose(r, i)) { loose.push({ i, q }); return; }
    const R = mozRot(q.ang, q.axes), P = [q.pos.x, q.pos.y, q.pos.z], T = q.T, poly = q.outline.map(p => [p.x, p.y]);
    const toW = (x, y, z) => [0, 1, 2].map(k => R[k][0] * x + R[k][1] * y + R[k][2] * z + P[k]);
    const toL = w => [0, 1, 2].map(j => R[0][j] * (w[0] - P[0]) + R[1][j] * (w[1] - P[1]) + R[2][j] * (w[2] - P[2]));
    const vec = (x, y) => [0, 1, 2].map(k => R[k][0] * x + R[k][1] * y);
    const n = [R[0][2], R[1][2], R[2][2]];
    let area = 0; poly.forEach((a, k) => { const b = poly[(k + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; });
    const pts = [];
    poly.forEach((a, k) => { const b = poly[(k + 1) % poly.length]; for (let s = 0; s < 6; s++) { const t = s / 6; [0, T / 2, T].forEach(z => pts.push(toW(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z))); } });
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; pts.forEach(p => p.forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }));
    out.push({ i, q, name: q.name, T, poly, ccw: area > 0, toW, toL, vec, n, pts, lo, hi, mat: r.mats && r.mats[i], ops: q.ops || [] });
  });
  hbNames(c, out);
  return { parts: out, skins, none, loose };
}
// Two different parts with one name (Charlie 2-tone's sloped front is "Fin End (R)", like its right end): each gets where it
// is (front, back, left, right, top, bottom, sloped...) or its size, so a line points at the right panel. The same part
// twice (a pair of partitions, the same size) keeps its name and is listed once, ×2.
function hbNames(c, parts) {
  const W = c.w * 25.4, D = c.d * 25.4, H = c.h * 25.4, by = new Map();
  parts.filter(p => !p.bad).forEach(p => { if (!by.has(p.name)) by.set(p.name, []); by.get(p.name).push(p); });
  const where = p => {
    const a = p.n.map(Math.abs), k = a.indexOf(Math.max(...a)), m = (p.lo[k] + p.hi[k]) / 2, sl = a[k] < 0.97 ? 'sloped ' : '';
    return k === 0 ? sl + (m < W / 2 ? 'left' : 'right') : k === 1 ? sl + (m < D / 2 ? 'front' : 'back') : sl ? 'sloped top' : m > H * 0.8 ? 'top' : m < H * 0.2 ? 'bottom' : `level at ${hbIn(m)}`;
  };
  by.forEach(ps => {
    if (ps.length < 2) return;
    const size = ps.map(p => `${hbIn(p.q.L)} × ${hbIn(p.q.W)}`); if (new Set(size).size === 1) return;
    const at = ps.map(where), uAt = new Set(at).size === ps.length, uSize = new Set(size).size === ps.length;
    ps.forEach((p, k) => { p.name = `${p.name} (${uAt ? at[k] : uSize ? size[k] : at[k] + ', ' + size[k]})`; });
  });
}
// How far a world point is outside a part (+) or inside it (-), mm, how far it is from the part's outline edge, and whether
// it is inside the outline (seen square to the part).
function hbSd(p, w) {
  const [x, y, z] = p.toL(w), poly = p.poly;
  let inside = false, d = 1e9;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    const dx = xj - xi, dy = yj - yi, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / l2)) : 0;
    d = Math.min(d, Math.hypot(x - xi - dx * t, y - yi - dy * t));
  }
  const dz = z < 0 ? -z : z > p.T ? z - p.T : -Math.min(z, p.T - z), d2 = inside ? -d : d;
  const sd = d2 <= 0 && dz <= 0 ? Math.max(d2, dz) : Math.hypot(Math.max(0, d2), Math.max(0, dz));
  return { sd, edge: d, inside, local: [x, y, z] };
}
// The direction into a part from a point on (or near) its outline, square to the joint line, in world terms.
function hbInto(p, wPt, lineDir) {
  const c = p.poly.reduce((a, q) => [a[0] + q[0] / p.poly.length, a[1] + q[1] / p.poly.length], [0, 0]);
  const L = p.toL(wPt), toC = p.vec(c[0] - L[0], c[1] - L[1]);
  const along = hbDot(toC, lineDir), d = hbSub(toC, lineDir.map(v => v * along));
  return hbNorm(d);
}
// Inward (into the part) square to outline edge k, in the part's own plane.
function hbIn2(p, k) {
  const a = p.poly[k], b = p.poly[(k + 1) % p.poly.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
  return p.ccw ? [-dy / l, dx / l] : [dy / l, -dx / l];
}
// How far a direction (the joint line) runs off the part's length or width: a taper the edge is cut on.
function hbTaperOf(p, dir) {
  const o = p.toL([0, 0, 0]), e = p.toL(dir), off = hbDeg(Math.atan2(Math.abs(e[1] - o[1]), Math.abs(e[0] - o[0])));
  const t = Math.min(off, 90 - off); return t > HB_SQUARE ? t : 0;
}

// Angles on a part's own outline: corners that aren't square, edges that run on a taper.
function hbOutlineAngles(poly) {
  const out = { corners: [], tapers: [] }, n = poly.length; if (n < 3) return out;
  let area = 0; poly.forEach((a, k) => { const b = poly[(k + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; });
  const sg = area > 0 ? 1 : -1;
  for (let k = 0; k < n; k++) {
    const a = poly[(k + n - 1) % n], b = poly[k], c = poly[(k + 1) % n];
    const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
    if (lu < 3 || lv < 3) continue; // curves are drawn as many short edges: the CNC cuts those, no angle to set
    let ang = hbDeg(Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / lu / lv))));
    if (sg * ((c[0] - b[0]) * (a[1] - b[1]) - (c[1] - b[1]) * (a[0] - b[0])) > 0) ang = 360 - ang; // inside corner (notch)
    // Past 160° it is one facet of a curve (arcs are saved as many short edges), and the CNC follows it.
    if (ang > 160 && ang < 200) { if (Math.abs(ang - 180) > HB_SQUARE) out.curve = true; continue; }
    if (Math.abs(ang - 90) > HB_SQUARE && Math.abs(ang - 270) > HB_SQUARE) out.corners.push(ang);
  }
  for (let k = 0; k < n; k++) {
    const a = poly[k], b = poly[(k + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < 75) continue; // shorter: a facet of a curve
    const off = hbDeg(Math.atan2(Math.abs(dy), Math.abs(dx))), t = Math.min(off, 90 - off);
    if (t > HB_SQUARE) out.tapers.push({ k, deg: t, len: l, rise: l * Math.sin(t * Math.PI / 180) });
  }
  return out;
}

function hbCornerLines(ang) {
  const odd = [...new Set(ang.corners.filter(a => a < 180).map(a => hbA(a)))], out = [];
  if (odd.length) out.push(`Corner${odd.length > 1 ? 's' : ''} of ${odd.slice(0, 4).join(', ')}${odd.length > 4 ? ' and more' : ''} on its outline (the CNC cuts ${odd.length > 1 ? 'them' : 'it'}).`);
  if (ang.curve) out.push('A curve on its outline (the CNC cuts it).');
  return out;
}
// Parts that come out the same (a pair of partitions) are one line: "Partition (×2)".
function hbGroupCuts(cuts) {
  const m = new Map();
  cuts.forEach(p => { const k = [p.part, p.size, p.mat, p.lines.join('|')].join('#'); const g = m.get(k); if (g) g.n++; else m.set(k, { ...p, n: 1 }); });
  return [...m.values()].map(p => ({ ...p, part: p.n > 1 ? `${p.part} (×${p.n})` : p.part }));
}
// How two parts meet where a's edge k touches b (best: the touch found for it):
// - overlap: Mozaik draws both full size and they share a T × T corner (Square Hood's front and sides): a mitre,
// - corner: edge meets edge both ways (b's edge is at a's edge, and each end sits on the other's end, not its face): a
//   mitre, or a butt with one end square,
// - face: one part's edge lands on the other's face (in a dado, between two sides, under a top): that edge is bevelled.
//   land says which: 'a' (a's edge on b's face) or 'b'.
function hbKind(a, k, b, M, best) {
  if (best.edgeD > Math.max(a.T, b.T) + HB_TOUCH) return { k: 'face', land: 'a' };
  const iA = hbIn2(a, k), La = a.toL(M);
  const deepA = hbSd(b, a.toW(La[0] + iA[0] * a.T / 2, La[1] + iA[1] * a.T / 2, a.T / 2)).sd;
  // b's outline edge nearest the joint, the point on it across from M, and in from it.
  const Lb = b.toL(M); let bk = 0, bt = 0, bd = 1e9;
  b.poly.forEach((q0, j) => {
    const q1 = b.poly[(j + 1) % b.poly.length], ex = q1[0] - q0[0], ey = q1[1] - q0[1], l2 = ex * ex + ey * ey || 1;
    const t = Math.max(0, Math.min(1, ((Lb[0] - q0[0]) * ex + (Lb[1] - q0[1]) * ey) / l2)), d = Math.hypot(Lb[0] - q0[0] - ex * t, Lb[1] - q0[1] - ey * t);
    if (d < bd) { bd = d; bk = j; bt = t; }
  });
  const q0 = b.poly[bk], q1 = b.poly[(bk + 1) % b.poly.length], E = [q0[0] + (q1[0] - q0[0]) * bt, q0[1] + (q1[1] - q0[1]) * bt], iB = hbIn2(b, bk);
  const deepB = hbSd(a, b.toW(E[0] + iB[0] * b.T / 2, E[1] + iB[1] * b.T / 2, b.T / 2)).sd;
  // (Near flat, square ends drawn edge to edge always overlap by a wedge: that is an edge-to-edge corner.)
  if (deepA < -HB_TOUCH && deepB < -HB_TOUCH) return { k: hbDeg(Math.acos(Math.min(1, Math.abs(hbDot(a.n, b.n))))) > 45 ? 'overlap' : 'corner' };
  // Which surface of the other part each edge's middle sits against: its face (nearer a face than its outline) or its end.
  const onFace = (p, w) => { const s = hbSd(p, w), z = s.local[2]; return s.inside && s.edge > Math.min(Math.abs(z), Math.abs(z - p.T)); };
  const aFace = onFace(b, M), bFace = onFace(a, b.toW(E[0], E[1], b.T / 2));
  // Both ends sit on ends: edge to edge (Mozaik draws the ends square, so they may overlap by a wedge there; that is the mitre).
  if (!aFace && !bFace) return { k: 'corner' };
  return { k: 'face', land: !aFace && bFace ? 'b' : 'a' };
}
// Every place two parts meet at an angle. A joint is listed once (the pair), read from the longest edge where they touch
// (a short end edge can touch the other part too, and mirror-image parts must read the same).
function hbJoints(parts) {
  const live = parts.filter(p => !p.bad), touched = new Set(), pick = new Map();
  live.forEach(a => {
    a.poly.forEach((p0, k) => {
      const p1 = a.poly[(k + 1) % a.poly.length], elen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); if (elen < 10) return;
      const samples = [0.2, 0.5, 0.8].map(t => [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]);
      let best = null;
      live.forEach(b => {
        if (b === a) return;
        const mid = a.toW(samples[1][0], samples[1][1], a.T / 2);
        if (mid.some((v, j) => v < b.lo[j] - a.T - 5 || v > b.hi[j] + a.T + 5)) return;
        let hit = 0, sum = 0, edgeD = 0, minSd = 1e9;
        samples.forEach(s => {
          const m = Math.min(...[0, a.T / 2, a.T].map(z => hbSd(b, a.toW(s[0], s[1], z)).sd));
          if (m <= HB_TOUCH) { hit++; sum += m; minSd = Math.min(minSd, m); edgeD += hbSd(b, a.toW(s[0], s[1], a.T / 2)).edge; }
        });
        if (hit < 2) return;
        if (!best || sum / hit < best.d) best = { b, d: sum / hit, edgeD: edgeD / hit, minSd };
      });
      if (!best) return;
      touched.add(a.i); touched.add(best.b.i);
      const b = best.b, key = [a.i, b.i].sort((x, y) => x - y).join('|'), was = pick.get(key);
      if (!was || elen > was.elen + 0.5) pick.set(key, { a, k, b, best, elen, wMid: a.toW(samples[1][0], samples[1][1], a.T / 2) });
    });
  });
  const joints = [];
  pick.forEach(({ a, k, b, best, elen, wMid }) => {
    const phi = hbDeg(Math.acos(Math.min(1, Math.abs(hbDot(a.n, b.n))))); // 0 = same plane, 90 = square
    if (phi < HB_SQUARE) return; // flat against it or edge to edge in one plane
    const kind = hbKind(a, k, b, wMid, best);
    if (Math.abs(phi - 90) < HB_SQUARE && kind.k !== 'overlap') return; // a square butt: nothing special
    const lineDir = hbNorm(hbCross(a.n, b.n)), dA = hbInto(a, wMid, lineDir), dB = hbInto(b, wMid, lineDir);
    const psi = hbDeg(Math.acos(Math.max(-1, Math.min(1, hbDot(dA, dB))))); // the angle inside the joint, between the two parts
    const land = kind.land === 'b' ? b : a, other = land === a ? b : a;
    const rec = { a: land.name, b: other.name, ai: land.i, bi: other.i, psi, phi, kind: kind.k, corner: kind.k !== 'face', edgeLen: elen,
      // The edge's taper on each part (a mitre cuts both edges; a face joint only the landing one).
      tapers: { [land.i]: hbTaperOf(land, lineDir), [other.i]: kind.k === 'face' ? 0 : hbTaperOf(other, lineDir) },
      tilt: kind.k === 'face' ? 90 - phi : 90 - psi / 2,        // face: the landing edge's bevel; mitre: each edge
      // Butting a corner instead: past 135° one end stays square and the other is bevelled to sit on it (180 - psi);
      // below that one part runs past and the other's edge lands on its face (|psi - 90|).
      buttTilt: psi > 135 ? 180 - psi : Math.abs(psi - 90), buttOn: psi > 135 ? 'end' : 'face',
      fastened: hbFastened(a, b, wMid, lineDir) };
    rec.taper = Math.max(...Object.values(rec.tapers)); joints.push(rec);
  });
  return { joints, touched };
}
// Anything holding a joint together: a hole, groove or dado on either part along the joint line.
function hbFastened(a, b, w, lineDir) {
  return [a, b].some(p => {
    const A = p.toL(w), B = p.toL([w[0] + lineDir[0] * 100, w[1] + lineDir[1] * 100, w[2] + lineDir[2] * 100]);
    const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1;
    const off = (x, y) => Math.abs((x - A[0]) * dy - (y - A[1]) * dx) / l, reach = Math.max(a.T, b.T) + 25;
    return (p.ops || []).some(o => o.type === 'bore' ? off(o.x, o.y) < reach
      : o.type === 'groove' ? off((o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2) < reach : false);
  });
}
const HB_SAW_LEN = 305; // mm (12"): longer edges are past a mitre saw; bevel them along the CNC-cut edge with a track saw
// What the shop does at a joint, said for one of its two parts (me: that part's index).
function hbJointLine(j, me) {
  const o = me === j.ai ? j.b : j.a, A = hbA;
  let s;
  if (j.kind === 'overlap') s = `Meets ${o} at ${A(j.psi)}: both are drawn full size and overlap at the corner, so it is a mitre: blade tilted ${A(j.tilt)} on both edges${j.buttTilt > HB_SQUARE ? ` (or cut one back by the other's thickness and butt it, bevelled ${A(j.buttTilt)})` : ' (or cut one back by the other\'s thickness and butt it square)'}.`;
  else if (j.kind === 'corner') s = `Meets ${o} edge to edge at ${A(j.psi)}: mitre both edges, blade tilted ${A(j.tilt)}; or butt them, ${j.buttOn === 'end' ? `one end square and the other bevelled ${A(j.buttTilt)} to sit on it` : `one running past and the other's edge bevelled ${A(j.buttTilt)} onto its face`}.`;
  else s = me === j.ai ? `Lands on the face of ${o} at ${A(j.psi)}: bevel this edge ${A(j.tilt)} (blade tilt) so it sits flat on ${o}.`
    : `${o}'s edge lands on this face at ${A(j.psi)} (that edge is bevelled ${A(j.tilt)}).`;
  const tp = (j.tapers || {})[me] || 0;
  if (tp) s += j.edgeLen > HB_SAW_LEN
    ? ` This edge runs on a ${A(tp)} taper and is ${hbIn(j.edgeLen)} long: let the CNC cut the outline, then bevel ${A(j.tilt)} along that edge with a track saw (too long for a mitre saw).`
    : ` This edge runs on a ${A(tp)} taper, so on a mitre saw it is a compound cut: mitre ${A(tp)}, bevel ${A(j.tilt)}.`;
  return s;
}
// 0.64.713 (other.md fix B): a closet part that reaches the cabinet's end, where the next cabinet on the wall (a Floor Mount
// Panel is its own product) holds it.
function hbHeldBeside(c, p) {
  if (typeof S === 'undefined' || !S.cabinets) return false;
  const W = c.w * 25.4, atL = p.lo[0] <= HB_TOUCH, atR = p.hi[0] >= W - HB_TOUCH; if (!atL && !atR) return false;
  const z0 = (c.elev || 0) + p.lo[2] / 25.4, z1 = (c.elev || 0) + p.hi[2] / 25.4;
  return S.cabinets.some(o => o !== c && o.wall === c.wall && (o.side || 1) === (c.side || 1) && Math.min(z1, (o.elev || 0) + o.h) - Math.max(z0, o.elev || 0) > -0.1
    && ((atL && Math.abs(o.off + o.w - c.off) < 0.5) || (atR && Math.abs(o.off - (c.off + c.w)) < 0.5)));
}

// Kerfed skins: kerf count, depth (as the CNC file cuts it), spacing, and how tight they bend before the kerfs close.
function hbSkins(c, r, skins) {
  const Wmm = c.w * 25.4, Dmm = c.d * 25.4;
  return skins.map(({ i, q }) => {
    const sk = mozSkin(r, q, Wmm), g = (q.ops || []).filter(o => o.type === 'groove');
    const across = g.filter(o => sk.dir === 'L' ? Math.abs(o.x2 - o.x1) < 1 : Math.abs(o.y2 - o.y1) < 1);
    const at = across.map(o => sk.dir === 'L' ? o.x1 : o.y1).sort((x, y) => x - y);
    const gaps = at.slice(1).map((v, k) => v - at[k]).filter(v => v > 0.5);
    const spacing = gaps.length ? Math.min(...gaps) : 0, width = across.length ? Math.max(...across.map(o => +o.width || 0)) : 0;
    // The CNC file (mozBuildParts) cuts a groove as deep as Mozaik's formula says, unless that is through the sheet: then
    // it cuts half the sheet. A kerf through the skin can't be bent, so that is said as it is.
    const T = r.mats && r.mats[i] ? r.mats[i].thick * 25.4 : q.T, raw = across.length ? Math.max(...across.map(o => +o.depth || 0)) : 0;
    const through = across.length > 0 && !(raw > 0 && raw < T - 0.0254), depth = through ? T / 2 : raw, left = T - depth;
    // Each kerf lets the skin turn by about its width over its depth before the inside face closes.
    const perKerf = depth > 0 ? width / depth : 0;
    // What the ribs ask for: the most the skin has to turn within any three kerfs' run, measured in the skin's own plane
    // (along the hood and up: where the side skins meet the front the slices drift across, which is not a bend), leaving
    // out the last kerf spacing at each end (the edge going round a rib's step at the very end is trimmed off).
    let needTurn = 0, needAt = 0;
    try {
      const k = typeof mozKerf === 'function' ? mozKerf(r, q, Wmm, Dmm) : null, F = k && k.side === 'F';
      const P = k ? k.slices.map(s => [F ? s[0].y : s[0].x, s[0].z]) : [];
      const dir = [], at = [0];
      for (let m = 1; m < P.length; m++) { const v = [P[m][0] - P[m - 1][0], P[m][1] - P[m - 1][1]], l = Math.hypot(...v); dir.push(l > 1e-6 ? v.map(x => x / l) : null); at.push(at[m - 1] + l); }
      const win = Math.max(spacing * 3, 1), end = at[at.length - 1] - spacing;
      for (let m = 0; m < dir.length; m++) {
        if (at[m] < spacing) continue;
        for (let n = m + 1; n < dir.length && at[n] - at[m + 1] <= win && at[n + 1] <= end; n++) {
          if (!dir[m] || !dir[n]) continue;
          const t = Math.acos(Math.max(-1, Math.min(1, dir[m][0] * dir[n][0] + dir[m][1] * dir[n][1]))); if (t > needTurn) { needTurn = t; needAt = at[m + 1]; }
        }
      }
    } catch (_) { /* no rib edge: nothing to bend over */ }
    const can = perKerf * 3; // three kerfs' worth
    return { name: q.name, side: sk.side, count: across.length, spacing, width, depth, raw, through, left, T, mat: r.mats && r.mats[i],
      needDeg: hbDeg(needTurn), canDeg: hbDeg(can), needAt, closes: can > 0 && needTurn > can * 1.05 };
  });
}

// Holes and grooves off a (build.js) part's outline: [{ kind, why, n, len }]. Frame: x along L, y down from L1 (ops), the
// outline is saved with y up from L2.
function hbOpsOff(pt) {
  const ol = pt.outline && pt.outline.length >= 3 ? pt.outline.map(q => [q.x, pt.W - q.y]) : [[0, 0], [pt.L, 0], [pt.L, pt.W], [0, pt.W]];
  const inP = (x, y) => { let c = false; for (let i = 0, j = ol.length - 1; i < ol.length; j = i++) { const [xi, yi] = ol[i], [xj, yj] = ol[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const near = (x, y, e) => ol.some((a, k) => { const b = ol[(k + 1) % ol.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) < e; });
  const off = (x, y, e) => !inP(x, y) && !near(x, y, e), out = new Map();
  const add = (kind, why, len) => { const k = kind + '|' + why, g = out.get(k) || { kind, why, n: 0, len: 0 }; g.n++; g.len = Math.max(g.len, len || 0); out.set(k, g); };
  (pt.ops || []).forEach(o => {
    if (o.type === 'bore' && isFinite(o.x) && isFinite(o.y) && off(o.x, o.y, 0.02)) add('hole', o.why || 'a', 0);
    else if (o.type === 'groove' && isFinite(o.x1) && pt.outline && pt.outline.length >= 3) {
      // Sampled along its length: how much of it runs outside the outline, more than 1" past it (a tab-and-slot part's
      // grooves cross the shallow notches beside its tabs: that is air the router passes, not a cut off the part).
      const n = 40, L = Math.hypot(o.x2 - o.x1, o.y2 - o.y1); let outN = 0;
      for (let s = 0; s <= n; s++) { const t = s / n; if (off(o.x1 + (o.x2 - o.x1) * t, o.y1 + (o.y2 - o.y1) * t, 1)) outN++; }
      if (outN) add('groove', o.why || 'a', L * outN / (n + 1));
    }
  });
  return [...out.values()];
}
// A build.js warning: can't be built (a part that can't be made), a decision, or a note on what the build already did.
// Notes on what the build did, and job-wide hardware or material settings (the drawer box sheet against the slide, an ADA
// toe kick's legs) that every cabinet with drawers or legs repeats: the cut list's warnings show those once for the job.
const HB_WARN_NOTE = /keep their own build|stays in|is not the same thickness|so they don't meet|it is cut at|skipped|not drawn for .* yet|not drilled by the CNC|expects .* sides|ADA toe kick/i;
const HB_WARN_CANT = /comes out zero or less|can'?t|cannot|no room|won'?t fit|doesn'?t fit|too small|cut away by the shape|no side to screw|none are drilled/i;
// A shaped or corner cabinet's top shape: where an angled edge's panel meets the box, the bevels on both parts, and angled
// edges nothing covers. build.js stands an edge's panel between the box sides (edgePanelSpan): its end butts the side's
// inside face, and the side's square front edge sticks past the angled face unless it is bevelled to it.
function hbTopShape(c, b, cuts, out) {
  if (typeof cabTopEdges !== 'function' || typeof cabTopShape !== 'function') return;
  const E = cabTopEdges(c); if (E.length < 3) return;
  const W = c.w, D = c.d, eq = (u, v) => Math.abs(u - v) < 0.05, n = E.length;
  const onBox = e => (eq(e.a.x, e.b.x) && (eq(e.a.x, 0) || eq(e.a.x, W))) || (eq(e.a.y, e.b.y) && (eq(e.a.y, 0) || eq(e.a.y, D)));
  const boxName = e => eq(e.a.x, e.b.x) ? (eq(e.a.x, 0) ? 'Left side' : 'Right side') : eq(e.a.y, 0) ? 'Back' : null;
  const faces = typeof angledCorner === 'function' && angledCorner(c) && typeof cornerFaceEdges === 'function' ? cornerFaceEdges(c) : [];
  const parts = b.parts.filter(q => q.cabId === c.id), plain = s => s.replace(/ \(finished inside\)$/, '');
  const partOn = e => parts.find(q => q.edgeType === e.type && q.edgeI === e.i) || (e.type === 'back' ? parts.find(q => /^angled back/i.test(q.name)) : null);
  const say = (name, line) => { const q = parts.find(z => plain(z.name) === name || z.name === name); const k = q ? q.name : name; (cuts.get(k) || cuts.set(k, { part: k, size: q ? `${fmtLen(q.L)} × ${fmtLen(q.W)} × ${fmtLen(q.T)}` : '', mat: q && mat(q.mat) ? mat(q.mat).name : '', lines: [] }).get(k)).lines.push(line); };
  // The angle inside the top shape at the corner where edge e ends (it turns into the next edge).
  const inner = (e, f) => { const u = [e.a.x - e.b.x, e.a.y - e.b.y], v = [f.b.x - f.a.x, f.b.y - f.a.y], a = hbDeg(Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1))))); return a; };
  E.forEach(e => {
    if (onBox(e) || e.curved || e.type === 'open' || e.type === 'door' || faces.includes(e.i)) return;
    const lbl = `Top shape edge ${e.i + 1}→${(e.i + 1) % n + 1} (${fmtLen(e.L, 1)})`;
    if (!e.type) { out.decide.push(`${lbl} is angled and nothing covers it: give it a panel, a door or a back (Shape tab › Edges), or leave it open on purpose.`); return; }
    const pt = partOn(e), me = pt ? pt.name : `the ${e.type === 'back' ? 'back' : 'end panel'} on ${lbl.toLowerCase()}`;
    if (pt && !(pt.ops || []).length) out.decide.push(`${pt.name} (on the angled edge) has no holes or grooves of its own: decide how it is held (a groove in the parts it meets, a cleat, or glue and brads).`);
    [[E[(e.i + n - 1) % n], 'start'], [E[(e.i + 1) % n], 'end']].forEach(([f, w]) => {
      const alpha = w === 'end' ? inner(e, f) : inner(f, e);
      if (Math.abs(alpha - 90) < HB_SQUARE || Math.abs(alpha - 180) < HB_SQUARE) return;
      const tilt = Math.abs(alpha - 90), dev = Math.abs(180 - alpha), past = t => t > HB_SAW_TILT + 0.05 ? ` (past 45°: stand it on edge, blade at ${hbA(90 - t)}, or a jig)` : '';
      if (!f.type && onBox(f) && boxName(f)) {
        const side = boxName(f);
        say(pt ? pt.name : me, `Its end butts the inside face of the ${side.toLowerCase()} at ${hbA(alpha)}: bevel the end ${hbA(tilt)}${past(tilt)}.`);
        const v = w === 'end' ? e.b : e.a, far = Math.abs(f.a.x - v.x) + Math.abs(f.a.y - v.y) < 1e-6 ? f.b : f.a, end = v.y < far.y ? 'back' : 'front';
        if (side !== 'Back') say(side, `Its ${end} edge meets ${pt ? pt.name : 'the angled panel'} at ${hbA(alpha)}: bevel it ${hbA(dev)}${past(dev)} so it doesn't stick out past the angled face.`);
        if (tilt > HB_SAW_TILT + 0.05 || dev > HB_SAW_TILT + 0.05) out.special.push(`${pt ? pt.name : me} to the ${side.toLowerCase()}: bevels of ${hbA(tilt)} and ${hbA(dev)} (past 45° on edge or a jig).`);
      } else if (f.type && f.type !== 'open' && f.type !== 'door') {
        const m = 90 - alpha / 2; if (w === 'end') say(pt ? pt.name : me, `Meets the next angled panel at ${hbA(alpha)}: mitre both ends ${hbA(m)}${past(m)}, or butt them (one bevelled ${hbA(alpha > 135 ? 180 - alpha : Math.abs(alpha - 90))}).`);
      }
    });
  });
}

// The whole read-out for one cabinet. { kind, sorted: { cant, decide, special }, cuts: [{ part, lines }], skins, joints }
function howBuilt(c) {
  const out = { cant: [], decide: [], special: [], cuts: [], skins: [], joints: [], parts: 0 };
  if (!c) return out;
  if (c.moz && typeof mozRun === 'function') {
    let r = null; try { r = mozRun(c); } catch (e) { out.cant.push(`It doesn't build at these sizes: ${e.message || e}.`); return out; }
    if (!r) { out.cant.push('This product is not in the library any more, so it has nothing to build.'); return out; }
    const { parts, skins, none } = hbMozParts(c, r); out.parts = parts.length + skins.length;
    parts.filter(p => p.bad).forEach(p => out.cant.push(`${p.name} works out to no size (one of its formulas gives no number).`));
    // Parts that come out no size here (Nielson Bead's legs below 78" tall): Mozaik and the CNC file leave them out.
    if (none.length) {
      let base = null; try { if (r.def && r.def.W) base = mozRun({ ...c, w: r.def.W / 25.4, h: r.def.H / 25.4, d: r.def.D / 25.4 }); } catch (_) { /* the library size is only for the note */ }
      none.forEach(({ i, q }) => {
        const b0 = base && base.parts[i], ok0 = b0 && b0.qty > 0 && b0.L > 0.5 && b0.W > 0.5;
        if (ok0 || q.L < -0.5 || q.W < -0.5) out.cant.push(`${q.name} works out to ${hbIn(Math.min(q.L, q.W))} at this size${ok0 ? ` (${hbIn(b0.L)} × ${hbIn(b0.W)} at the library size)` : ''}, so it is left out of the cut list and the CNC file. Make the product bigger, or check its formulas.`);
      });
    }
    // Closed cuts through a part that run past its edge (an insert cutout wider than the hood's bottom).
    try { if (typeof mozOffPart === 'function') mozOffPart(r).forEach(o => out.cant.push(`${o.name}: a cutout through it (the insert opening) runs ${hbIn(o.over)} past its edge, so the CNC would cut it in two. Pick a smaller insert or cutout, or make it bigger.`)); } catch (_) { /* extra */ }
    const { joints, touched } = hbJoints(parts); out.joints = joints;
    // Parts in each other's space (past a joint), from the drawing helper's 3D check.
    try { if (typeof helpPartClashes === 'function') Object.entries(helpPartClashes(r, c.w * 25.4, i => (parts.find(p => p.i === i) || r.parts[i]).name)).forEach(([k, d]) => { const [a, b] = k.split('|'); out.cant.push(`${a} and ${b} sit ${hbIn(d)} into each other: one has to be cut back or moved.`); }); } catch (_) { /* clash check is extra */ }
    // A part nothing holds (no other part, skin or metal within reach, and no cabinet beside it at that end).
    const live = parts.filter(p => !p.bad);
    if (live.length > 1 && !skins.length) live.forEach(p => {
      if (touched.has(p.i)) return;
      const near = live.some(o => o !== p && Math.min(...p.pts.filter((_, k) => k % 3 === 1).map(w => hbSd(o, w).sd)) <= HB_TOUCH + 1);
      if (!near && !hbHeldBeside(c, p)) out.cant.push(`${p.name} doesn't touch any other part, so nothing holds it.`);
    });
    // Per part: what the shop does past the CNC outline.
    live.forEach(p => {
      const lines = [], ang = hbOutlineAngles(p.poly), m = p.mat;
      const L = p.q.L, W = p.q.W;
      if (ang.tapers.length) ang.tapers.slice(0, 3).forEach(t => lines.push(`Taper: an edge runs ${hbA(t.deg)} off square (${hbIn(t.rise)} over ${hbIn(t.len)}). The CNC cuts it from the outline.`));
      lines.push(...hbCornerLines(ang));
      joints.filter(j => j.ai === p.i || j.bi === p.i).forEach(j => lines.push(hbJointLine(j, p.i)));
      // Sizes the shop has to plan for: past every sheet of its material, the automatic 4 x 10 included (core.js sheetBig).
      if (m && typeof matSheetsAll === 'function' && typeof sheetFits === 'function') {
        const sh = matSheetsAll(m), big = sh.reduce((a, s) => s.l * s.w > a.l * a.w ? s : a, sh[0] || { l: 97, w: 49 });
        if (big && !sh.some(s => sheetFits(s, L / 25.4, W / 25.4, !!m.grain))) out.decide.push(`${p.name} is ${hbIn(L)} × ${hbIn(W)}: bigger than any sheet of ${m.name} (${fmtLen(big.l)} × ${fmtLen(big.w)}). It needs a seam, or a bigger sheet added to the material.`);
      }
      const narrow = Math.min(L, W);
      if (narrow > 0.5 && narrow < HB_SLIVER) out.decide.push(`${p.name} is only ${hbIn(narrow)} wide: too narrow for the CNC to hold. Cut it on the saw from a wider strip, or leave it out.`);
      if (lines.length) out.cuts.push({ part: p.name, size: `${hbIn(L)} × ${hbIn(W)} × ${hbIn(p.T)}`, mat: m ? m.name : '', lines });
    });
    // Sort the angled joints.
    joints.forEach(j => {
      const what = j.kind === 'face' ? 'bevel' : 'mitre', butt = j.kind !== 'face' && j.buttTilt <= HB_SAW_TILT ? ` (or butt it: one edge ${j.buttOn === 'end' ? 'square' : 'running past'}, the other bevelled ${hbA(j.buttTilt)})` : '';
      if (j.tilt > HB_SAW_TILT + 0.05) out.special.push(`${j.a} to ${j.b}: the ${what} is ${hbA(j.tilt)}, past the 45° a saw tilts to. Stand the part on edge and set the blade to ${hbA(90 - j.tilt)}, or cut it on a jig${butt}.`);
      else if (j.taper) out.special.push(j.edgeLen > HB_SAW_LEN
        ? `${j.a} to ${j.b}: ${what} ${hbA(j.tilt)} along an edge on a ${hbA(j.taper)} taper, ${hbIn(j.edgeLen)} long: track saw, bevel along the CNC-cut edge.`
        : `${j.a} to ${j.b}: compound cut on a mitre saw, mitre ${hbA(j.taper)} and bevel ${hbA(j.tilt)}.`);
      // A square corner Mozaik draws overlapped (a 45° mitre, Square Hood's front and sides) is glued like any box corner.
      if (!j.fastened && !(j.kind === 'overlap' && Math.abs(j.phi - 90) < HB_SQUARE)) out.decide.push(`${j.a} meets ${j.b} at an angle with no dado, groove or holes: glue and pin it, pocket screws, a spline or a cleat (pick one; the CNC file has nothing for it).`);
    });
    // Skins.
    out.skins = hbSkins(c, r, skins);
    out.skins.forEach(s => {
      if (s.through) out.cant.push(`${s.name}: its kerfs work out ${hbIn(s.raw)} deep in a ${hbIn(s.T)} skin, right through it. The CNC file cuts them ${hbIn(s.depth)} deep instead: check the kerf depth before cutting.`);
      if (s.closes) out.cant.push(`${s.name}: the ribs turn it ${hbA(s.needDeg)} within three kerfs (${hbIn(s.needAt)} from its end), and three kerfs ${hbIn(s.width)} wide, ${hbIn(s.depth)} deep close at ${hbA(s.canDeg)}. It creases there: round that rib corner, put the kerfs closer there, or make it two pieces.`);
      else if (s.count) out.special.push(`${s.name}: kerf-bent, ${s.count} kerfs ${hbIn(s.width)} wide, ${hbIn(s.depth)} deep (leaves ${hbIn(s.left)}), ${hbIn(s.spacing)} apart; tightest bend ${hbA(s.needDeg)} over three kerfs (they take up to ${hbA(s.canDeg)}).`);
      if (s.left > 0 && s.left < 1.2) out.decide.push(`${s.name}: kerfs leave only ${hbIn(s.left)} of the skin: it may crack through on the bend.`);
    });
  } else {
    // Cabinets built by build.js: the CNC cuts every outline (a front or side shape's corners are outline corners, not joints);
    // where a top shape's angled edge meets the box the bevels are listed; the build's own warnings and the build check
    // (holes meeting holes, parts in each other's space) give what can't go together.
    let b = null; try { b = buildParts(c); } catch (e) { out.cant.push(`It doesn't build: ${e.message || e}.`); return out; }
    const parts = b.parts.filter(q => q.cabId === c.id); out.parts = parts.length;
    const cuts = new Map(), cutOf = pt => { const m = mat(pt.mat), k = pt.name; if (!cuts.has(k)) cuts.set(k, { part: k, size: `${fmtLen(pt.L)} × ${fmtLen(pt.W)} × ${fmtLen(pt.T)}`, mat: m ? m.name : '', lines: [] }); return cuts.get(k); };
    (b.warn || []).forEach(w => { if (HB_WARN_NOTE.test(w)) return; (HB_WARN_CANT.test(w) ? out.cant : out.decide).push(w); });
    parts.forEach(pt => {
      const lines = [];
      if (pt.outline && pt.outline.length >= 3) {
        const ang = hbOutlineAngles(pt.outline.map(q => [q.x * 25.4, q.y * 25.4]));
        ang.tapers.slice(0, 3).forEach(t => lines.push(`Taper: an edge runs ${hbA(t.deg)} off square (${hbIn(t.rise)} over ${hbIn(t.len)}). The CNC cuts it from the outline.`));
        lines.push(...hbCornerLines(ang));
      }
      if (!(pt.L > 0.001 && pt.W > 0.001)) out.cant.push(`${pt.name} works out to no size.`);
      else if (Math.min(pt.L, pt.W) < HB_SLIVER / 25.4) out.decide.push(`${pt.name} is only ${fmtLen(Math.min(pt.L, pt.W))} wide: too narrow for the CNC to hold. Cut it on the saw from a wider strip, or leave it out.`);
      const m = mat(pt.mat);
      if (m && typeof matSheetsAll === 'function' && typeof sheetFits === 'function' && (m.kind || 'sheet') === 'sheet' && !matSheetsAll(m).some(s => sheetFits(s, pt.L, pt.W, !!pt.grain))) out.decide.push(`${pt.name} is ${fmtLen(pt.L)} × ${fmtLen(pt.W)}: bigger than any sheet of ${m.name}. It needs a seam, or a bigger sheet added to the material.`);
      hbOpsOff(pt).forEach(o => o.kind === 'hole'
        ? out.cant.push(`${pt.name}: ${o.n > 1 ? o.n + ' ' : ''}${o.why} hole${o.n > 1 ? 's are' : ' is'} off the part${pt.outline ? "'s outline" : ''}, so ${o.n > 1 ? 'they drill' : 'it drills'} into nothing (the joint there has nothing to hold).`)
        : out.decide.push(`${pt.name}: the ${o.why} groove runs about ${fmtLen(Math.round(o.len * 16) / 16)} through where the part is cut away (the CNC cuts it to the rectangle): fine when parts are nested as rectangles, else it cuts into the next part.`));
      if (lines.length) cutOf(pt).lines.push(...lines);
    });
    hbTopShape(c, b, cuts, out);
    out.cuts = [...cuts.values()].filter(x => x.lines.length);
    try {
      if (typeof window.asmCab === 'function') {
        const a = window.asmCab(c), sq = (a.info || []).some(t => /placed as a square box/.test(t));
        // A corner or shaped cabinet is placed as a square box by the build check, so what it finds there is checked by hand.
        // A hole already listed as off its part (above, from the part's own outline) isn't listed twice.
        const offAlready = t => / is off the part$/.test(t) && out.cant.some(x => x.startsWith(t.split(':')[0] + ':') && /off the part/.test(x));
        (a.problems || []).filter(t => !offAlready(t)).slice(0, 8).forEach(t => sq ? out.decide.push(`Check by hand (the build check places a ${typeof isCorner === 'function' && isCorner(c) ? 'corner' : 'shaped'} cabinet as a square box): ${t}`) : out.cant.push(t));
      }
    } catch (_) { /* build check is extra */ }
  }
  out.cuts = hbGroupCuts(out.cuts);
  out.cant = [...new Set(out.cant)]; out.decide = [...new Set(out.decide)]; out.special = [...new Set(out.special)];
  return out;
}
const hbVerdict = h => h.cant.length ? 'cant' : h.decide.length ? 'decide' : h.special.length ? 'special' : 'ok';

// The card (Shape tab, Hood tab).
const hbKey = c => [c.moz || '', c.w, c.h, c.d, JSON.stringify(c.mozPrm || {}), JSON.stringify(c.shape || null), JSON.stringify(c)].join('|');
function howBuiltCard(c) {
  if (!c) return '';
  const v = (ui.howBuilt || {})[c.id], cur = v && v.key === hbKey(c) ? v.res : null;
  let body = '<div class="note">Works out how this is built in the shop: the angle and blade tilt where parts meet at anything but square, tapers, compound cuts and kerf bends, and anything that can\'t be built or needs your call. Nothing is changed.</div>';
  if (v && !cur) body += '<div class="note">Changed since the last read: read it again.</div>';
  if (cur) {
    const vd = hbVerdict(cur), head = {
      cant: `<div class="note warn"><b>Can't be built as drawn</b> (${cur.parts} parts read):</div>`,
      decide: `<div class="note warn"><b>Can be built once you decide ${cur.decide.length === 1 ? 'one thing' : cur.decide.length + ' things'}</b> (${cur.parts} parts read):</div>`,
      special: `<div class="note ok"><b>Can be built, with specialty cuts</b> (${cur.parts} parts read):</div>`,
      ok: `<div class="note ok"><b>Can be built: every cut is square or cut by the CNC</b> (${cur.parts} parts read).</div>` }[vd];
    const ul = (t, xs) => xs.length ? `<div class="eyebrow">${t}</div><ul class="vfy-list">${xs.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
    body += head + ul("Can't be built", cur.cant) + ul('Needs a decision', cur.decide) + ul('Specialty work', cur.special);
    if (cur.cuts.length) body += `<details class="vfy-ang"${vd === 'ok' ? '' : ' open'}><summary>Cuts part by part (${cur.cuts.length})</summary><ul class="vfy-list">${cur.cuts.map(p => `<li><b>${esc(p.part)}</b> <span class="note">${esc(p.size)}${p.mat ? ', ' + esc(p.mat) : ''}</span><ul>${p.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul></li>`).join('')}</ul></details>`;
  }
  return `<div class="psec box">${secHead('ruler', "How it's built", 'blue')}${body}<div class="row-actions"><button class="btn sm${cur ? '' : ' primary'}" data-act="howbuilt-run" data-id="${c.id}">${icon('ruler')}${cur ? 'Read it again' : "How it's built"}</button></div></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act="howbuilt-run"]'); if (!b) return;
  e.stopPropagation(); const c = cab(b.dataset.id); if (!c) return;
  b.disabled = true; b.textContent = 'Reading…';
  setTimeout(() => {
    let res; try { res = howBuilt(c); } catch (err) { res = { cant: ['The read failed: ' + (err.message || err)], decide: [], special: [], cuts: [], skins: [], joints: [], parts: 0 }; }
    ui.howBuilt = { ...(ui.howBuilt || {}), [c.id]: { key: hbKey(c), res } };
    render();
  }, 30);
}, true);
