/* ---------- The hood: one model for every hood ----------
   0.64.303 (Ayden 2026-12-08: "it sometimes doesnt feel like your making systems that make things work and just kind of
   winging it ... like the hoods and skirts"). Hoods had grown one fix at a time: five different "is this a hood?" tests
   (by Mozaik group, by "hood" in the name, by library group, by a flag nothing set), front sections and door-style fronts
   for one hood only (Square hood new style, by a list of its part names), the front drawn, cut and priced by its own code
   beside the hood's parts, the skirt kept in two places, and three different "is there a range under it" rules.
   Everything that asks about a hood now asks here:
     hoodKind(x)          what it is: 'moz' (a wood hood built from its parts, with the Hood, Face and Shape tabs),
                          'cab' (a product saved in the Hoods group: priced and kept like a hood), 'appl' (an
                          appliance hood), or '' (not a hood).
     hoodRangeFor(...)    the range or cooktop under it (or near where it is dropped).
     HOOD_BOTTOM          how high a hood hangs: 30" over a 36" cooking surface.
     hoodSkirtOf(c)       the skirt's settings, from one place.
     hoodFront(r, c)      where the hood's front is: found from its parts (the biggest flat face looking out to the
                          front, at any lean), not from a list of names, so every hood with a flat front can take front
                          sections and a door-style front. Its pieces go into the hood's own parts list (hoodFrontRun),
                          so the 3D, the elevation, the cut list, the CNC file and the price all draw them from there. */
'use strict';

/* ---------- What a hood is ---------- */
// x: a cabinet, a product library item, or an appliance (fixture or its library entry).
function hoodKind(x) {
  if (!x) return '';
  // An appliance: fixtures (and their library entries) carry a kind and no cabinet category.
  if (x.fixture || (x.kind && !x.cat)) return x.kind === 'hood' ? 'appl' : '';
  if (x.moz) { const d = typeof mozDef === 'function' && mozDef(x.moz); return d && d.group === 'hood' ? 'moz' : ''; }
  // A cabinet goes by its library product (a library item by itself): the Hoods group, or a wall product named a hood.
  const l = (x.libId && typeof libItem === 'function' && libItem(x.libId)) || x;
  return !x.appl && typeof libGroup === 'function' && libGroup(l) === 'hood' ? 'cab' : '';
}
// A wood hood built from its parts (the Hood, Face and Shape tabs, sections, skirt, bending).
const isHood = c => hoodKind(c) === 'moz';

/* ---------- Where a hood goes ---------- */
// The shop's insert height: the hood's bottom 30" over the cooking surface (36").
const COOK_TOP = 36, HOOD_OVER = 30, HOOD_BOTTOM = COOK_TOP + HOOD_OVER;
// A range, or a cooktop or rangetop set in the counter (those are sinks with cooktop set).
const isCookSurface = f => !!f && (f.kind === 'range' || !!f.cooktop);
// The range or cooktop a hood belongs over, on that wall and side. mid = the hood's middle along the wall, w its width.
// Under it (near false): any part of the range under the hood, the one most nearly centred. Near it (dropping or dragging
// a hood): a range within 6" of lining up with it.
function hoodRangeFor(wallId, side, mid, w, near) {
  if (typeof fixtList !== 'function') return null;
  const half = w / 2;
  return fixtList().filter(f => isCookSurface(f) && f.wall === wallId && (f.side || 0) === (side || 0))
    .filter(f => { const d = Math.abs(f.off + f.w / 2 - mid); return near ? d < Math.max(f.w, w) / 2 + 6 : d < (f.w / 2 + half); })
    .sort((a, b) => Math.abs(a.off + a.w / 2 - mid) - Math.abs(b.off + b.w / 2 - mid))[0] || null;
}

/* ---------- The skirt ---------- */
// A band across the bottom of the hood's front (hoodshape.js builds it). Its settings are kept in one place, c.hoodSkirt
// { kind: 'straight' | 'arched', h, drop, rise, wrap, sides }. When the front is split into sections and its bottom
// section is the skirt (hoodsecs.js), that section only says how tall it is. Jobs saved between 0.64.291 and 0.64.299 kept
// the skirt's settings on that section (leaf.sk): they are read from there until the skirt is next changed.
function hoodSkirtOf(c) {
  if (!c) return null;
  const L = typeof hsSkirtLeaf === 'function' ? hsSkirtLeaf(c) : null, own = c.hoodSkirt || {};
  if (!L && !own.kind) return null;
  const o = L ? { ...(L.sk || {}), ...own } : own;
  const drop = Math.max(0, +o.drop || 0), wrap = o.wrap !== false, sides = !!o.sides;
  return {
    kind: o.kind || 'straight',
    // On a section: the section's height, the gap under the front above it, and its drop below the hood.
    h: L ? r3((+L.s || 0) + HS_GAP + drop) : (o.h > 0 ? +o.h : 4),
    drop, rise: o.rise >= 0 && o.rise !== undefined && o.rise !== '' ? +o.rise : 1.5,
    wrap, sides, sideMode: sides ? 'skirted' : wrap ? 'wrap' : '', section: !!L,
  };
}

/* ---------- The front ---------- */
// Where the hood's front is, from its own parts (the run mozRun built, mm). The parts that face out to the front (the
// front can lean back, as on a tapered hood) are grouped by the face they show (outside faces within 1/4" of each other,
// on the same lean). The front is the biggest such group, the one furthest out when two are about as big; a front that is
// a bent kerfed skin is not flat, so it has none. Gives { idx (its parts), u, v, n (across, up the front, out of the
// hood: unit vectors), O (mm, where u and v start), out (mm, its outside face along n), x0, x1, z0, z1 (its box, inches
// along u and v), y0 / zb (inches: its outside face back from the hood's front, and its bottom, for a front standing
// upright) } or null.
function hoodFront(r, c) {
  if (!r || !r.parts || !(r.def && r.def.group === 'hood')) return null;
  const Wmm = c.w * 25.4, Dmm = c.d * 25.4, faces = [];
  r.parts.forEach((q, i) => {
    if (!(q.qty > 0) || !q.outline || q.outline.length < 3 || !q.pos || q.group === 'metal' || q.skirt || q.front) return;
    if (!['show', 'door'].includes(q.group) && !/^(DOOR|DOORFRAME|DOORPANEL|FRAME|FEND|PANELIZEDEND|FINSKIN|FINEXTERIOR)$/.test(q.type)) return;
    if (mozKerf(r, q, Wmm, Dmm)) return;
    const R = mozRot(q.ang, q.axes), n = [R[0][2], R[1][2], R[2][2]];
    // Looking out to the front (Mozaik's y runs back from the front): leaning back at most 60°.
    const fwd = -n[1]; if (Math.abs(fwd) < 0.5) return;
    const nOut = fwd > 0 ? n : [-n[0], -n[1], -n[2]];
    // Across the hood: the front spans the width.
    if (Math.abs(nOut[0]) > 0.2) return;
    faces.push({ i, q, R, nOut });
  });
  if (!faces.length) return null;
  // The face's own frame: u across (x), n out, v = n × u (up the front, leaning back with it).
  const frameOf = nOut => { const l = Math.hypot(nOut[1], nOut[2]) || 1, n = [0, nOut[1] / l, nOut[2] / l]; return { u: [1, 0, 0], n, v: [0, n[2], -n[1]] }; };
  const groups = [];
  faces.forEach(f => {
    const fr = frameOf(f.nOut);
    const T = r.mats[f.i] ? r.mats[f.i].thick * 25.4 : f.q.T, at = mozPlace(f.q, T), pts = [];
    f.q.outline.forEach(p => [0, T].forEach(z => { const w = at(p.x, p.y, z); pts.push([w.x * 25.4, w.y * 25.4, w.z * 25.4]); }));
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const us = pts.map(p => dot(p, fr.u)), vs = pts.map(p => dot(p, fr.v)), ns = pts.map(p => dot(p, fr.n));
    const e = { i: f.i, fr, u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs), out: Math.max(...ns), inn: Math.min(...ns) };
    const g = groups.find(G => Math.abs(G.fr.n[1] - fr.n[1]) < 0.035 && Math.abs(G.fr.n[2] - fr.n[2]) < 0.035 && Math.abs(G.out - e.out) < 6.35);
    if (g) { g.list.push(e); g.u0 = Math.min(g.u0, e.u0); g.u1 = Math.max(g.u1, e.u1); g.v0 = Math.min(g.v0, e.v0); g.v1 = Math.max(g.v1, e.v1); g.out = Math.max(g.out, e.out); }
    else groups.push({ fr, list: [e], u0: e.u0, u1: e.u1, v0: e.v0, v1: e.v1, out: e.out });
  });
  // A front is one face: its pieces cover most of its box. Where they don't (a hood wall's legs either side of the range
  // and the panel over them), its biggest piece is the front.
  const box = list => ({ u0: Math.min(...list.map(e => e.u0)), u1: Math.max(...list.map(e => e.u1)), v0: Math.min(...list.map(e => e.v0)), v1: Math.max(...list.map(e => e.v1)) });
  const ok = groups.map(g => {
    const cover = g.list.reduce((a, e) => a + (e.u1 - e.u0) * (e.v1 - e.v0), 0) / (((g.u1 - g.u0) * (g.v1 - g.v0)) || 1);
    if (cover < 0.8) { const e = g.list.slice().sort((a, b) => (b.u1 - b.u0) * (b.v1 - b.v0) - (a.u1 - a.u0) * (a.v1 - a.v0))[0]; g = { ...g, list: [e], ...box([e]), out: e.out }; }
    return { ...g, area: (g.u1 - g.u0) * (g.v1 - g.v0) };
  }), big = Math.max(0, ...ok.map(g => g.area));
  // And a front, not a band: over a third of the hood's face and 6" each way (a curved hood's front is its bent skin).
  const G = ok.filter(g => g.area >= big * 0.9).sort((a, b) => b.out - a.out)[0];
  if (!G || G.area < Wmm * c.h * 25.4 * 0.35 || G.u1 - G.u0 < 152 || G.v1 - G.v0 < 152) return null;
  const I = v => r3(v / 25.4), { u, v, n } = G.fr;
  const upright = Math.abs(n[2]) < 1e-6;
  return {
    idx: G.list.map(e => e.i), u, v, n, out: G.out,
    x0: I(G.u0), x1: I(G.u1), z0: I(G.v0), z1: I(G.v1),
    // For a front standing upright (v is z, n is -y): the outside face back from the hood's front, inches (as before).
    upright, y0: I(-G.out),
  };
}
// A point on the front's plane (u, v in inches along it, k mm out from its outside face) in Mozaik's mm.
const hoodFrontAt = (F, u, v, k) => { const U = u * 25.4, V = v * 25.4, N = F.out + (k || 0); return [F.u[0] * U + F.v[0] * V + F.n[0] * N, F.u[1] * U + F.v[1] * V + F.n[1] * N, F.u[2] * U + F.v[2] * V + F.n[2] * N]; };
// A hood front's u, v (inches along it) at a height z (inches) on its plane.
const hoodFrontVAt = (F, z) => F.v[2] > 1e-6 ? (z * 25.4 - F.n[2] * F.out) / F.v[2] / 25.4 : z;

/* ---------- The front's pieces, in the hood's own parts ---------- */
/* 0.64.263 (Ayden 2026-12-07: "with certain hoods i need to be able to adjust the face style", "that way i can edit stiles and
   rails or swap door styles on the front"): a hood's front can take one of the job's door styles instead of its own front.
   c.hoodDoor: '' = the hood's own front, 'same' = the cabinet's door style, else a door style id. The front's own parts come
   off (not cut, not drawn) and its pieces (one per section, hoodsecs.js; a Pair is two) stand where they were, applied ON
   the front ("its like a regular door kind of just applied on", 0.64.268): drawn, cut or ordered like an applied panel (made
   in the shop from HDM, else bought), stiles, rails and openings set on the Face tab like any panel (c.pSplit). The hood's
   price stays the hood price. 0.64.303: any hood with a flat front (hoodFront), at the front's own lean, and the pieces are
   parts of the hood's run like every other part: the bend, 3D, elevation, cut list and CNC file take them from there. */
const hoodFaceCan = c => isHood(c) && !!(mozRun(c) || {}).front;
const hoodFaceOn = c => !!c.hoodDoor && hoodFaceCan(c);
function hoodFaceDs(c) {
  if (!c.hoodDoor) return null;
  const t = doorTpl(cabSet(c, 'doorT'));
  // 0.64.305 (Ayden 2026-12-08, Hood Ideas: "its not shaker on the front"): the job's door library swap shows on the hood's
  // front like on every door, so "Same as the doors" is the style the doors show. 0.64.376: through styleFor (build.js).
  const id = styleFor(c, 'door', c.hoodDoor === 'same' ? '' : c.hoodDoor, c.cat === 'Wall' && t.wallDoor ? t.wallDoor : t.door);
  return S.doorStyles.some(d => d.id === id) ? withFinish(doorStyle(id), c) : null;
}
// How far each edge of the front comes in (inches, c.faceBox { l, r, b, t }), keeping at least 4" of front each way.
function hoodFaceBoxOf(c, b) {
  const f = c.faceBox || {}, n = k => Math.max(0, +f[k] || 0), W = (b.x1 - b.x0), H = (b.z1 - b.z0);
  let l = n('l'), r = n('r'), bt = n('b'), t = n('t');
  if (W - l - r < 4) { const k = Math.max(0, W - 4) / Math.max(1e-6, l + r); l *= k; r *= k; }
  if (H - bt - t < 4) { const k = Math.max(0, H - 4) / Math.max(1e-6, bt + t); bt *= k; t *= k; }
  return { l, r, b: bt, t };
}
// Everything the hood's front, skirt and bend are made from, for mozRun's cache: the door styles by content, so editing a
// style redraws the front.
function hoodLayerKey(c) {
  const shape = typeof hoodShapeKey === 'function' ? hoodShapeKey(c) : '', sk = hoodSkirtOf(c);
  // 0.64.380: the Hoods product rule (hood bottom finished) changes the parts too.
  const bot = typeof ruleOn === 'function' && !ruleOn('hoodBottom') ? '|nobot' : '';
  if (!c.hoodDoor && !sk && !c.faceBox && !c.hoodSecs && !shape) return bot;
  let door = '';
  if (c.hoodDoor) {
    const t = doorTpl(cabSet(c, 'doorT')), ids = new Set([c.hoodDoor, t.door, t.wallDoor, t.drawer]);
    const walk = n => { if (!n) return; if (n.ds) ids.add(n.ds); (n.kids || []).forEach(walk); }; walk(c.hoodSecs);
    if (typeof doorSwapId === 'function') [...ids].forEach(id => ids.add(doorSwapId(id)));
    // 0.64.376: a What if being priced (frontTry) is part of it too, or the hood kept the front it had before the option.
    door = JSON.stringify([[...ids].map(id => S.doorStyles.find(d => d.id === id) || id || ''), c.pSplit || {}, typeof finishMat === 'function' ? finishMat(c) : '', typeof grainH === 'function' && grainH(c) ? 1 : 0, typeof frontTry !== 'undefined' && frontTry && !/^mini-/.test(c.libId || '') ? frontTry : 0]);
  }
  return JSON.stringify([shape, sk, c.faceBox || null, c.hoodSecs || null, c.hoodDoor || '']) + door + bot;
}
// The hood's front, skirt and bend on a Mozaik run (mozRun calls it last; any Mozaik product can have a skirt and a shape).
function hoodLayer(r, c) {
  if (r.def && r.def.group === 'hood') hoodFrontRun(r, c);
  hoodSkirtRun(r, c);
  if (r.def && r.def.group === 'hood') hoodFrontPieces(r, c);
  hoodShapeRun(r, c);
  // What was worked out from the parts before they were moved (which part is a kerfed skin and how it bends over the ribs,
  // asked while finding the front) is worked out again from where they are now.
  delete r._skin; delete r._virt; Object.keys(r).filter(k => k.startsWith('_kerf')).forEach(k => delete r[k]);
  if (r.def && r.def.group === 'hood') { hoodSkinFit(r, c); hoodBottomFin(r, c); }
}
// RULE (Ayden 2026-12-08: "hoods ... need to pretty much always be finished interior", "only thing that might not be is the
// back, or nailers, or anything inside thats not the bottom really", "bottom has to be finished always"): a hood's bottom,
// what you look up at from the range, is always finished, on every hood, with no switch. Mozaik saved most hood bottoms as
// box parts (melamine). The bottom is found by where it is, not by its name: a flat (level) part with nothing under it in
// the hood. A level part with another one under it (a mount board over a finished skin, a shelf in a side cabinet) is
// inside and stays as it is, and so do backs, nailers and ribs. The bottom is cut from the finish material and its face
// you look up at is painted like a finished interior (q.finBottom; mozBuildParts and the price read it). Parts already finished stay.
// 0.64.380: a rule on Settings › Product rules › Hoods (hoodBottom, on), for the shop or one job.
function hoodBottomFin(r, c) {
  if (typeof ruleOn === 'function' && !ruleOn('hoodBottom')) return;
  const live = r.parts.filter(q => q.qty > 0 && q.outline && q.outline.length >= 3 && q.group !== 'metal' && !q.front && !q.virt);
  const lay = q => {
    const R = mozRot(q.ang, q.axes); if (Math.abs(R[2][2]) < 0.9) return null;
    const P = q.outline.map(p => ({ x: R[0][0] * p.x + R[0][1] * p.y + q.pos.x, y: R[1][0] * p.x + R[1][1] * p.y + q.pos.y }));
    const zs = [q.pos.z, q.pos.z + R[2][2] * (q.T || 0)];
    return { q, P, lo: Math.min(...zs), hi: Math.max(...zs), cx: P.reduce((a, p) => a + p.x, 0) / P.length, cy: P.reduce((a, p) => a + p.y, 0) / P.length };
  };
  const inPoly = (P, x, y) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) k = !k; } return k; };
  // Kerfed skins are saved flat but bent over the ribs (mozKerf): they are not level parts.
  const flat = live.filter(q => !mozSkin(r, q, c.w * 25.4)).map(lay).filter(Boolean);
  flat.forEach(f => {
    const q = f.q, i = r.parts.indexOf(q);
    if (mozGroup(q.type) !== 'box') return;
    // As big as a bottom (a quarter of the hood's footprint: not a stretcher or a side cabinet's bottom), and mostly open
    // under it (points across it with no level part of the hood below).
    const xs = f.P.map(p => p.x), ys = f.P.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if ((x1 - x0) * (y1 - y0) < 0.25 * c.w * c.d * 645.16) return;
    const under = flat.filter(g => g !== f && g.hi <= f.lo + 0.5);
    let n = 0, hid = 0;
    for (let a = 1; a < 6; a++) for (let b = 1; b < 6; b++) {
      const x = x0 + (x1 - x0) * a / 6, y = y0 + (y1 - y0) * b / 6; if (!inPoly(f.P, x, y)) continue;
      n++; if (under.some(g => inPoly(g.P, x, y))) hid++;
    }
    if (!n || hid > n / 2) return;
    q.finBottom = true;
    const m = mozMatFor(c, { t: 'FININTERIOR', mt: q.T });
    if (m) r.mats[i] = m;
  });
}
// The length along the ribs' outside edge (mm) that a bent skin on that side can cover, top to bottom.
// null when the edge found leaves the hood's own box (a part that is not a rib of that side was taken for one).
function hoodRibLen(r, side, Wmm, Dmm) {
  const E = mozRibEdge(r, side, Wmm); if (!E) return null;
  const top = side === 'F' ? Dmm : Wmm;
  let len = 0, prev = null;
  for (let z = E.z1 - 0.01; z >= E.z0 + 0.01; z -= 1) {
    const u = E.at(z); if (u === null) continue;
    if (u < -12.7 || u > top + 12.7) return null;
    if (prev) len += Math.hypot(u - prev.u, z - prev.z); prev = { u, z };
  }
  return len;
}
// Ribs and skins from the hood's real outline. A kerfed skin is bent over the ribs from their top down; Mozaik sizes it
// with a formula (often the hood's height less a band) that only matches the ribs' curve at the hood's own library size,
// so a hood made taller, shorter or bent left the skin short of the band under it, or running past it. The skin now
// covers what it covers at library size: the ribs' curve as it is now, less the same length left below it (the band,
// with the same settings, at the library size). At library size nothing changes. The skin is stretched along its bend
// with its kerfs and cuts. A skin longer than the whole curve at library size does not run along the ribs: left alone.
function hoodSkinFit(r, c) {
  const def = r.def, W = def.W, H = def.H, D = def.D;
  if (Math.abs(c.w * 25.4 - W) < 0.5 && Math.abs(c.h * 25.4 - H) < 0.5 && Math.abs(c.d * 25.4 - D) < 0.5 && !(typeof hoodShapeKey === 'function' && hoodShapeKey(c))) return;
  const skins = r.parts.map((q, i) => [q, i]).filter(([q]) => q.qty > 0 && !q.virt && mozSkin(r, q, c.w * 25.4));
  if (!skins.length) return;
  const r0 = mozRun({ ...c, w: W / 25.4, h: H / 25.4, d: D / 25.4, shape: undefined }); if (!r0) return;
  const now = {}, was = {};
  skins.forEach(([q, i]) => {
    const q0 = r0.parts[i], sk = mozSkin(r, q, c.w * 25.4), sk0 = q0 && q0.name === q.name && mozSkin(r0, q0, W); if (!sk0 || sk0.side !== sk.side) return;
    if (!(sk.side in now)) { now[sk.side] = hoodRibLen(r, sk.side, c.w * 25.4, c.d * 25.4); was[sk.side] = hoodRibLen(r0, sk.side, W, D); }
    if (now[sk.side] == null || was[sk.side] == null) return;
    const below = was[sk.side] - sk0.len; if (below < 0) return;
    const want = now[sk.side] - below; if (!(want > 25.4) || Math.abs(want - sk.len) < 25.4 / 16) return;
    const s = want / sk.len, L = sk.dir === 'L';
    const st = (x, y) => L ? { x: x * s, y } : { x, y: y * s };
    q.outline = q.outline.map(p => ({ ...p, ...st(p.x, p.y) }));
    if (q.outline0) q.outline0 = q.outline0.map(p => ({ ...p, ...st(p.x, p.y) }));
    q.ops = (q.ops || []).map(o => {
      const k = o.type === 'groove' ? { ...o, ...(L ? { x1: o.x1 * s, x2: o.x2 * s } : { y1: o.y1 * s, y2: o.y2 * s }) }
        : 'x' in o && 'y' in o ? { ...o, ...st(o.x, o.y) } : { ...o };
      if (o.pts) k.pts = o.pts.map(p => ({ ...p, ...st(p.x, p.y) }));
      return k;
    });
    if (L) q.L = want; else q.W = want;
    q.skinFit = r3((want - sk.len) / 25.4);
  });
  delete r._skin; Object.keys(r).filter(k => k.startsWith('_kerf')).forEach(k => delete r[k]);
}
// A box on the front (inches along it) with where its bottom stands (outside face): yb back from the hood's front, zb up.
function hoodFaceBox(F, b) {
  const p = hoodFrontAt(F, (b.x0 + b.x1) / 2, b.z0, 0);
  return { ...b, yb: r3(p[1] / 25.4), zb: r3(p[2] / 25.4), y0: r3(p[1] / 25.4) };
}
// The front on the run: r.front (where it is), r.face0 (its whole box), and with a door-style front r.face (the box its
// sections fill) and r.faceSolid (the part not left open); else r.faceFrame (the hood's own front, moved in).
function hoodFrontRun(r, c) {
  const F = hoodFront(r, c); if (!F) return;
  r.front = F;
  const on = !!c.hoodDoor, b = { x0: F.x0, x1: F.x1, z0: F.z0, z1: F.z1 }, fb = hoodFaceBoxOf(c, b);
  r.face0 = hoodFaceBox(F, b);
  // 0.64.291 (Ayden 2026-12-08: "the front skirt is pushed out"): with a skirt on, the front stops on top of it so the skirt
  // sits flush with the front's face under it (it was put on in front of a front that ran down behind it).
  const sk = hoodSkirtOf(c), st = sk ? hoodFrontVAt(F, Math.max(0, sk.h - sk.drop)) : 0;
  const box = () => hoodFaceBox(F, { x0: r3(b.x0 + fb.l), x1: r3(b.x1 - fb.r), z0: r3(b.z0 + fb.b), z1: r3(b.z1 - fb.t) });
  const mine = F.idx.map(i => r.parts[i]);
  if (on) {
    mine.forEach(q => { q.qty = 0; q.faceOff = true; });
    r.face = box(); r.faceSolid = typeof hsSolid === 'function' ? hsSolid(c, r.face) : r.face;
    if (sk && r.faceSolid && r.faceSolid.z0 < st - 0.01 && r.faceSolid.z1 - st > 4) { fb.b += st - r.faceSolid.z0; r.face = box(); r.faceSolid = typeof hsSolid === 'function' ? hsSolid(c, r.face) : r.face; }
    if (r.faceSolid) r.faceSolid = hoodFaceBox(F, r.faceSolid);
    return;
  }
  // 0.64.287 (Ayden 2026-12-07: "i wanted to adjust the cabinet for the size of skirt i was going to make, the door overtakes
  // the skirt"): the hood's own front keeps its stile and rail widths and its panels take up the difference (9-slice).
  if (sk && b.z0 + fb.b < st - 0.01 && b.z1 - fb.t - st > 4) fb.b = st - b.z0;
  r.faceFrame = box();
  if (!(fb.l || fb.r || fb.b || fb.t)) return;
  const sw = (hoodPrm(c, 'HoodStileW') || 2.75) * 25.4, rw = (hoodPrm(c, 'HoodRailW') || 2.75) * 25.4, I = 25.4;
  const slice = (v, a0, a1, s, d0, d1) => v <= a0 + s ? v + d0 : v >= a1 - s ? v - d1 : (a0 + s + d0) + (v - a0 - s) / Math.max(1e-6, a1 - a0 - 2 * s) * ((a1 - s - d1) - (a0 + s + d0));
  const dot = (a, e) => a[0] * e[0] + a[1] * e[1] + a[2] * e[2];
  // In the front's own frame (u across, v up it), then back.
  const WP = a => { const U = dot(a, F.u), V = dot(a, F.v), N = dot(a, F.n), u2 = slice(U, b.x0 * I, b.x1 * I, sw, fb.l * I, fb.r * I), v2 = slice(V, b.z0 * I, b.z1 * I, rw, fb.b * I, fb.t * I);
    return [F.u[0] * u2 + F.v[0] * v2 + F.n[0] * N, F.u[1] * u2 + F.v[1] * v2 + F.n[1] * N, F.u[2] * u2 + F.v[2] * v2 + F.n[2] * N]; };
  F.idx.forEach(i => { const q = r.parts[i], m0 = r.mats[i]; hoodBendPart(q, m0 ? m0.thick * 25.4 : q.T, WP); });
}
// The door-style front's pieces as parts of the run (before the bend, so they lean and stretch with the hood).
function hoodFrontPieces(r, c) {
  const F = r.front; if (!F || !r.face || typeof hsPieces !== 'function') return;
  const ds0 = hoodFaceDs(c); if (!ds0) return;
  const pcs = hsPieces(c, r.face, ds0), ang = hoodEuler([[F.u[0], F.v[0], F.n[0]], [F.u[1], F.v[1], F.n[1]], [F.u[2], F.v[2], F.n[2]]]);
  pcs.forEach(p => {
    const L = p.fw * 25.4, W = p.fh * 25.4, T = p.ft * 25.4, P = hoodFrontAt(F, p.f.x0, p.f.z0, -T);
    r.parts.push({ name: pcs.length > 1 ? `Hood front ${p.letter}` : 'Hood front', type: 'DOOR', group: 'show', qty: 1, L, W, T, pos: { x: P[0], y: P[1], z: P[2] }, ang, axes: 'XYZ',
      outline: [{ x: 0, y: 0 }, { x: L, y: 0 }, { x: L, y: W }, { x: 0, y: W }], ops: [], front: p });
    r.mats.push(p.m);
  });
}
// The front's pieces as they are built (after any bend): each section's style, size (inches) and how it is made or bought.
function hoodFaces(c) {
  const r = mozRun(c); if (!r) return [];
  return r.parts.filter(q => q.qty > 0 && q.front).map(q => ({ ...q.front, fw: r3(q.L / 25.4), fh: r3(q.W / 25.4) }));
}
// Where a point of the front (u, v inches along its box) shows on the elevation (x across, z up, inches), bend and all.
function hoodFrontView(c) {
  const r = mozRun(c), F = r && r.front; if (!F) return null;
  const wp = r.shaped && typeof hoodWarp === 'function' ? hoodWarp(c) : null;
  return (u, v) => { const p = hoodFrontAt(F, u, v, 0), q = wp ? wp(p[0], p[1], p[2]) : { x: p[0], z: p[2] }; return { x: q.x / 25.4, z: q.z / 25.4 }; };
}
// A front piece in the cut list (mozBuildParts), as the room's applied panels: made in the shop (its fields pocketed on a
// CNC-routed style) or bought (on the door order).
function hoodFrontPart(q, m, lbl, c, n, bom, warn) {
  const h = q.front, fw = r3(q.L / 25.4), fh = r3(q.W / 25.4), ds = h.ds, name = q.name;
  if (h.buy) { const k = `${name}, ${ds.name} ${fmtLen(fw, 1)} × ${fmtLen(fh, 1)} (buyout)`; bom[k] = (bom[k] || 0) + 1; return null; }
  const ops = h.framed && cncFramed(ds) ? panelFieldPockets(ds, fh, fw, 0, r3(+ds.pocketDepth || 0.25), 'front') || [] : [];
  if (h.framed && !cncFramed(ds)) warn.push(`${name}: a ${ds.name} front is cut here as one panel; build it like the room's doors.`);
  const band = { L1: '', L2: '', W1: '', W2: '' };
  return { cab: lbl, cabId: c.id, name, kind: 'door', mat: m.id, L: fh, W: fw, T: m.thick, qty: 1, grain: !!m.grain, band, edges: edgeSummary('door', band), ops, fin: true };
}
// A front piece in 3D: the door drawn flat in the part's own frame (x along, y up it, z out), laid where the part is.
function hoodFrontMesh(q, c, D, opts) {
  const h = q.front, M = mat3(typeof texLook === 'function' ? texLook(h.m, 'finished', c) : h.m, opts), fw = q.L / 25.4, fh = q.W / 25.4;
  const inner = new THREE.Group(), outer = new THREE.Group();
  doorMeshes(h.ds, h.framed, { type: 'door', x0: 0, x1: fw, z0: 0, z1: fh }, h.ft, M, M, 0, o => { o.userData.part = q.name; inner.add(o); });
  inner.scale.set(25.4, 25.4, 25.4); outer.add(inner);
  outer.applyMatrix4(mozMtx(mozRot(q.ang, q.axes), q.pos, D));
  return outer;
}
// A front piece on the elevation: the door drawn flat (fields, bevel), turned onto where its face shows.
function hoodFrontSVG(q, c, T, ex, by) {
  const h = q.front, m = typeof texLook === 'function' ? texLook(h.m, 'finished', c) : h.m, ds = h.ds, fw = q.L / 25.4, fh = q.W / 25.4, f = mozPlace(q, T);
  const o = f(0, 0, T), ax = f(25.4, 0, T), ay = f(0, 25.4, T);
  const a = ax.x - o.x, b = -(ax.z - o.z), cc = -(ay.x - o.x), d = ay.z - o.z;
  let s = `<rect ${fillFor(m, 'ev-box')} x="0" y="${r3(-fh)}" width="${r3(fw)}" height="${r3(fh)}"/>`;
  if (h.framed) s += doorLayout(ds, fw, fh, true).fields.map(fl => `<rect class="ev-inner nss" fill="none" x="${r3(fl.x0)}" y="${r3(-fl.z1)}" width="${r3(Math.max(0, fl.x1 - fl.x0))}" height="${r3(Math.max(0, fl.z1 - fl.z0))}"/>`).join('');
  if (h.framed && typeof bevelSVG === 'function') s += bevelSVG(ds, ds.stile, -fh + ds.rail, Math.max(0, fw - 2 * ds.stile), Math.max(0, fh - 2 * ds.rail));
  return { svg: `<g transform="matrix(${[a, b, cc, d, ex + o.x, by - o.z].map(v => +v.toFixed(4)).join(' ')})">${s}</g>`, m: m && m.id };
}

/* ---------- Metal bands around the hood (0.64.590) ----------
   Ayden 2026-12-18 (Covered Bridge #110): "add two rings of brass trim around that hood cabinet at like the bottom and top
   of skirt". A band is a flat metal strap wrapped around the hood's front and both sides at a height: c.hoodBands =
   [{ z: up from the hood's bottom, h: how tall, color: the metal (LIGHT_METALS) }]. It sits 1/8" proud of the hood's face,
   which comes back with the front taper above the straight sides. Look only (3D, Realistic, Walk, walk files, photo,
   Blender): bought trim, priced on its own if wanted. */
const HOOD_BAND = { h: 1, t: 0.125, color: '#b08d57' };
const hoodBandsOf = c => (c && Array.isArray(c.hoodBands) ? c.hoodBands : []).filter(b => b && +b.h > 0);
// The hood's face depth at height z up from its bottom: full depth on the straight sides, then in with the front taper.
function hoodFaceD(c, z) {
  const P = k => (typeof hoodPrm === 'function' ? +hoodPrm(c, k) || 0 : 0);
  const side = P('HoodSideH'), tin = P('HoodTaperIn'), top = c.h - P('HChimH');
  if (!(tin > 0) || z <= side || !(top > side)) return c.d;
  return c.d - tin * Math.min(1, (z - side) / (top - side));
}
// 0.64.623 (Ayden 2026-12-19, Curved Drop Hood "a version with brass involved"): where the hood's sides are at a height
// (inches from its left, outside faces). A side that is a kerfed skin bent over ribs comes in and out with its curve
// (the Curved Drop Hood's S, a double taper's sides), so a band there wraps the hood as it is; flat sides are 0 and W.
function hoodSidesAt(c, z) {
  const out = { x0: 0, x1: c.w }, r = c.moz && typeof mozRun === 'function' ? mozRun(c) : null;
  if (!r || !r.parts || typeof mozKerf !== 'function') return out;
  const Wmm = c.w * 25.4, Dmm = c.d * 25.4, Z = z * 25.4;
  r.parts.forEach(q => {
    if (!(q.qty > 0)) return;
    const kf = mozKerf(r, q, Wmm, Dmm); if (!kf || (kf.side !== 'L' && kf.side !== 'R')) return;
    // Each slice's outside edge (corner 1) up the skin; the x where it crosses the height.
    const P = kf.slices.map(s => s[1]);
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i]; if ((a.z - Z) * (b.z - Z) > 0 || a.z === b.z) continue;
      const x = (a.x + (b.x - a.x) * (Z - a.z) / (b.z - a.z)) / 25.4;
      if (kf.side === 'L') out.x0 = Math.max(out.x0, x); else out.x1 = Math.min(out.x1, x);
      break;
    }
  });
  return out;
}
function hoodBands3d(c, g) {
  const L = hoodBandsOf(c); if (!L.length || typeof THREE === 'undefined') return;
  L.forEach(b => {
    const h = +b.h || HOOD_BAND.h, z0 = Math.max(0, +b.z || 0), t = HOOD_BAND.t, d = hoodFaceD(c, z0 + h / 2), m = metal3(b.color || HOOD_BAND.color), y = z0 + h / 2;
    const { x0, x1 } = hoodSidesAt(c, y), W = x1 - x0;
    const add = o => { o.userData.layer = 'fronts'; o.userData.trim = true; o.castShadow = o.receiveShadow = true; g.add(o); };
    add(box3(W + 2 * t, h, t, m, x0 + W / 2, y, d + t / 2, false));
    add(box3(t, h, d, m, x0 - t / 2, y, d / 2, false)); add(box3(t, h, d, m, x1 + t / 2, y, d / 2, false));
  });
}
// 0.64.623 (Ayden 2026-12-19: "is there like soft brass that can go with curves", "what about a corner piece"): a round
// metal bead down each front corner of the hood, following the side's curve (a kerfed side's front edge, as bent), else
// straight down the box's corners. c.hoodCorner = { d: bead size (inches), color }. Look only, like the bands.
function hoodCornerPath(c, side, g) {
  const r = c.moz && typeof mozRun === 'function' ? mozRun(c) : null, D = c.d, sg = side === 'L' ? 1 : -1;
  // 0.64.627: the trim is looked at on the hood's own 3D (g) straight on, across its width, at each point of its line;
  // the front-most face there is where it lies (a sloped or bell front, a skirt or molding standing out, a front skin
  // lapping over the sides' edges). Metal trim already drawn is skipped.
  const tw = Math.max(0.5, +((c.hoodCorner || {}).flat) || 0.5), us = [0.06, tw / 2, tw];
  const front = g ? hoodFront3d(g, D) : null, at = (x, y) => {
    if (!front) return null;
    const z = us.map(u => front(x + sg * u, y)).filter(v => v != null); return z.length ? Math.max(...z) : null;
  };
  if (r && r.parts && typeof mozKerf === 'function') {
    const Wmm = c.w * 25.4, Dmm = c.d * 25.4;
    for (const q of r.parts) {
      if (!(q.qty > 0)) continue;
      const kf = mozKerf(r, q, Wmm, Dmm); if (!kf || kf.side !== side) continue;
      // Corner 1 of each slice: the skin's outside face at its front end; in front of it, whatever laps over it.
      return kf.slices.map(s => {
        const p = new THREE.Vector3(s[1].x / 25.4, s[1].z / 25.4, D - s[1].y / 25.4), z = at(p.x, p.y);
        if (z != null && z > p.z) p.z = z; return p;
      });
    }
  }
  // Any other hood: straight up each corner, at its front as built (with no 3D to look at, the front from hoodFaceD).
  const x = side === 'L' ? 0 : c.w, P = [], N = 32;
  for (let i = 0; i <= N; i++) {
    const y = Math.min(c.h - 0.03, Math.max(0.03, c.h * (1 - i / N))), z = front ? at(x, y) : hoodFaceD(c, y);
    if (z != null) P.push(new THREE.Vector3(x, y, z));
  }
  return P.length > 1 ? P : [new THREE.Vector3(x, c.h, D), new THREE.Vector3(x, 0, D)];
}
// The front-most face of a cabinet's 3D group at (x, y): a ray from in front, straight back.
function hoodFront3d(g, D) {
  const meshes = []; g.updateMatrixWorld(true);
  g.traverse(o => { if (o.isMesh && o.visible !== false && !o.userData.trim) meshes.push(o); });
  if (!meshes.length) return null;
  const rc = new THREE.Raycaster(), dir = new THREE.Vector3(0, 0, -1).transformDirection(g.matrixWorld);
  return (x, y) => {
    rc.set(g.localToWorld(new THREE.Vector3(x, y, D + 24)), dir);
    const h = rc.intersectObjects(meshes, false)[0];
    return h ? g.worldToLocal(h.point.clone()).z : null;
  };
}
function hoodCorner3d(c, g) {
  const k = c && c.hoodCorner; if (!k || typeof THREE === 'undefined') return;
  const rad = Math.max(0.0625, (+k.d || 0.375) / 2), m0 = metal3(k.color || HOOD_BAND.color);
  // The flat strip's faces wind whichever way its corner line runs: drawn from both sides.
  const m = k.flat ? (hoodCorner3d[m0.uuid] || (hoodCorner3d[m0.uuid] = Object.assign(m0.clone(), { side: THREE.DoubleSide }))) : m0;
  ['L', 'R'].forEach(side => {
    const P = hoodCornerPath(c, side, g).filter((p, i, a) => !i || p.distanceTo(a[i - 1]) > 0.05); if (P.length < 2) return;
    const curve = P.length > 2 ? new THREE.CatmullRomCurve3(P, false, 'centripetal') : new THREE.LineCurve3(P[0], P[1]);
    const o = new THREE.Mesh(k.flat ? hoodStripGeo(c, curve.getPoints(Math.max(16, P.length * 4)), side, +k.flat || 0.5, HOOD_BAND.t, hoodFront3d(g, c.d)) : new THREE.TubeGeometry(curve, Math.max(8, P.length * 3), rad, 12, false), m);
    o.userData.layer = 'fronts'; o.userData.trim = true; o.castShadow = o.receiveShadow = true; g.add(o);
  });
}
// 0.64.627 (Ayden 2026-12-19, hood ideas: "they both need to be front flat strips"): a flat metal strip on the hood's
// front face along its corner, w wide, t thick, following the corner's line in the face (the Curved Drop Hood's S). The
// strip lies flat on the front, so a curve in the face is cut from sheet to shape, never bent on edge. Inner edge = the
// corner line moved in along the face, square to the line, toward the hood's middle.
function hoodStripGeo(c, P, side, w, t, zAt) {
  const toMid = side === 'L' ? 1 : -1, O = [], I = [];
  P.forEach((p, i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    let nx = -(b.y - a.y), ny = b.x - a.x; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    if (nx * toMid < 0) { nx = -nx; ny = -ny; }
    // The inner edge lies on the face there too (a bell front curves back across the strip's width).
    const ix = p.x + nx * w, iy = p.y + ny * w, iz = zAt ? zAt(ix - (side === 'L' ? 0.03 : -0.03), iy) : null;
    O.push([p.x, p.y, p.z]); I.push([ix, iy, iz != null && Math.abs(iz - p.z) < w ? iz : p.z]);
  });
  const pos = [], idx = [], v = (q, dz) => (pos.push(q[0], q[1], q[2] + dz), pos.length / 3 - 1);
  for (let i = 0; i < P.length - 1; i++) {
    // Front face, back face, outer edge, inner edge.
    [[O, I, t], [I, O, 0], [O, O, null], [I, I, null]].forEach(([A, B, dz]) => {
      const q = dz === null ? [v(A[i], 0), v(A[i + 1], 0), v(B[i + 1], t), v(B[i], t)] : [v(A[i], dz), v(A[i + 1], dz), v(B[i + 1], dz), v(B[i], dz)];
      idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  // Flat faces with sharp edges: each face its own corners.
  const n = g.toNonIndexed(); n.computeVertexNormals(); return n;
}
function hoodCornerRef(id) {
  const c = cab(id); if (!c) return null;
  return new Proxy({}, {
    get: (_, k) => k === 'on' ? (c.hoodCorner ? (c.hoodCorner.color || HOOD_BAND.color) : '') : k === 'd' ? (c.hoodCorner ? +c.hoodCorner.d || 0.375 : 0.375)
      : k === 'kind' ? (c.hoodCorner && c.hoodCorner.flat ? 'flat' : 'bead') : k === 'fw' ? (c.hoodCorner && +c.hoodCorner.flat || 0.5) : undefined,
    set: (_, k, v) => {
      if (k === 'on') { if (!v) delete c.hoodCorner; else c.hoodCorner = { d: 0.375, ...(c.hoodCorner || {}), color: v }; return true; }
      if (k === 'd' && c.hoodCorner) c.hoodCorner.d = Math.max(0.125, Math.min(1, +v || 0.375));
      if (k === 'kind' && c.hoodCorner) { if (v === 'flat') c.hoodCorner.flat = +c.hoodCorner.flat || 0.5; else delete c.hoodCorner.flat; }
      if (k === 'fw' && c.hoodCorner && c.hoodCorner.flat) c.hoodCorner.flat = Math.max(0.25, Math.min(3, +v || 0.5));
      return true;
    },
  });
}
/* ---------- Boards across a hood (0.64.657) ----------
   Ayden 2026-12-22 (Covered Bridge #110, the designer's picture: a tapered oak hood clad in level boards; then "needs to
   look like veneer not this" about a picture of boards): the hood keeps its own wood (the real veneer scan, grain run level
   with the Grain pick) and shows a thin seam between boards every c.hoodBoards.w inches up from c.hoodBoards.from (its bottom when blank), across the
   front and down both sides, lying on the hood as built (a sloped, bent or bell front, a skirt standing out). Look only,
   like the bands: the cut list keeps the hood's own parts. */
const HOOD_SEAM = { h: 0.0625, out: 0.012, color: 0x2b2016 };
function hoodSeamMat() { return hoodSeamMat.m || (hoodSeamMat.m = new THREE.MeshStandardMaterial({ color: HOOD_SEAM.color, roughness: 0.95, metalness: 0, side: THREE.DoubleSide })); }
// The outermost face of the hood's 3D along a ray from outside at (x, y, z) in direction dir (cabinet group's own axes).
function hoodHit3d(g, meshes) {
  const rc = new THREE.Raycaster();
  return (o, dir) => { rc.set(g.localToWorld(o.clone()), dir.clone().transformDirection(g.matrixWorld)); const h = rc.intersectObjects(meshes, false)[0]; return h ? g.worldToLocal(h.point.clone()) : null; };
}
function hoodBoards3d(c, g) {
  const bw = +((c.hoodBoards || {}).w) || 0; if (!(bw >= 2) || typeof THREE === 'undefined') return;
  const meshes = []; g.updateMatrixWorld(true);
  g.traverse(o => { if (o.isMesh && o.visible !== false && !o.userData.trim) meshes.push(o); });
  if (!meshes.length) return;
  const hit = hoodHit3d(g, meshes), W = c.w, D = c.d, half = HOOD_SEAM.h / 2, step = 0.5, pos = [];
  // One thin ribbon through points P (each a Vector3 on the face) pushed out along n (front +z, sides -x / +x).
  const ribbon = (P, n) => { for (let i = 1; i < P.length; i++) { const a = P[i - 1].clone().addScaledVector(n, HOOD_SEAM.out), b = P[i].clone().addScaledVector(n, HOOD_SEAM.out);
    if (a.distanceTo(b) > step * 3) continue;   // a gap in the face (past its edge): no seam across it
    pos.push(a.x, a.y - half, a.z, b.x, b.y - half, b.z, b.x, b.y + half, b.z, a.x, a.y - half, a.z, b.x, b.y + half, b.z, a.x, a.y + half, a.z); } };
  // The first board starts at c.hoodBoards.from (the top of a skirt band, say), else at the hood's bottom.
  const y0 = Math.max(0, +c.hoodBoards.from || 0);
  for (let y = y0 > 0.25 ? y0 : bw; y < c.h - 0.25; y += bw) {
    const F = [];
    for (let x = 0.02; x <= W - 0.02 + 1e-6; x += step) { const p = hit(new THREE.Vector3(x, y, D + 24), new THREE.Vector3(0, 0, -1)); if (p) F.push(p); }
    ribbon(F, new THREE.Vector3(0, 0, 1));
    [[-1, -24], [1, W + 24]].forEach(([s, x0]) => {
      const L = [];
      for (let z = D - 0.02; z >= 0.25; z -= step) { const p = hit(new THREE.Vector3(x0, y, z), new THREE.Vector3(-s, 0, 0)); if (p) L.push(p); }
      ribbon(L, new THREE.Vector3(s, 0, 0));
    });
  }
  if (!pos.length) return;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
  const o = new THREE.Mesh(geo, hoodSeamMat()); o.userData.layer = 'fronts'; o.userData.trim = true; o.receiveShadow = true; g.add(o);
}
function hoodBoardsRef(id) {
  const c = cab(id); if (!c) return null;
  return new Proxy({}, {
    get: (_, k) => k === 'w' ? (c.hoodBoards ? +c.hoodBoards.w || 0 : 0) : k === 'from' ? (c.hoodBoards ? +c.hoodBoards.from || 0 : 0) : undefined,
    set: (_, k, v) => {
      if (k === 'w') { const w = +v || 0; if (w >= 2) c.hoodBoards = { ...(c.hoodBoards || {}), w: Math.min(24, w) }; else delete c.hoodBoards; }
      if (k === 'from' && c.hoodBoards) { const f = Math.max(0, Math.min(c.h, +v || 0)); if (f) c.hoodBoards.from = f; else delete c.hoodBoards.from; }
      return true;
    },
  });
}
// The Hood tab's box: one row per band, and Add a band.
function hoodBandBox(c) {
  const L = Array.isArray(c.hoodBands) ? c.hoodBands : [], mets = (typeof LIGHT_METALS !== 'undefined' ? LIGHT_METALS.filter(x => x.v) : [{ v: HOOD_BAND.color, l: 'Aged brass' }]);
  return `<div class="psec box">${secHead('ruler', 'Metal bands', 'amber')}
    ${L.map((b, i) => `<div class="tightgrid">${fld('Up from bottom', 'hband:' + c.id + ':' + i, 'z', b.z, 'len')}${fld('Tall', 'hband:' + c.id + ':' + i, 'h', b.h, 'len')}${fld('Metal', 'hband:' + c.id + ':' + i, 'color', b.color || HOOD_BAND.color, 'select', { options: mets })}<button class="btn sm ghost icon-only" data-act="hood-band-del" data-id="${c.id}|${i}" title="Remove this band" aria-label="Remove band ${i + 1}">${icon('trash')}</button></div>`).join('')}
    <div class="row-actions"><button class="btn sm" data-act="hood-band-add" data-id="${c.id}">${icon('plus')}Add a band</button></div>
    <div class="tightgrid">${fld('Corner bead', 'hcorner:' + c.id, 'on', hoodCornerRef(c.id).on, 'select', { options: [{ v: '', l: 'None' }, ...mets] })}${c.hoodCorner ? fld('Corner trim', 'hcorner:' + c.id, 'kind', hoodCornerRef(c.id).kind, 'select', { options: [{ v: 'bead', l: 'Round bead' }, { v: 'flat', l: 'Flat strip on the front' }] }) : ''}${c.hoodCorner ? (c.hoodCorner.flat ? fld('Strip width', 'hcorner:' + c.id, 'fw', hoodCornerRef(c.id).fw, 'len') : fld('Bead size', 'hcorner:' + c.id, 'd', hoodCornerRef(c.id).d, 'len')) : ''}</div>
    <div class="tightgrid">${fld('Boards across, every', 'hboards:' + c.id, 'w', hoodBoardsRef(c.id).w || '', 'len', { blank: true, ph: 'none' })}${c.hoodBoards ? fld('First board starts up', 'hboards:' + c.id, 'from', hoodBoardsRef(c.id).from || '', 'len', { blank: true, ph: 'at the bottom' }) : ''}</div>
    <div class="note">A metal strap around the front and both sides (brass trim), 1/8" proud of the face, in and out with curved sides. Boards across draws a seam between level boards (set the hood's Grain to Horizontal too). Corner trim runs down both front corners, following their curve: a round bead, or a flat strip on the front face (cut from sheet to the curve, no bending). Look only: not priced.</div></div>`;
}
function hoodBandRef(id) { const [cid, i] = String(id).split(':'), c = cab(cid); return c && Array.isArray(c.hoodBands) ? c.hoodBands[+i] || null : null; }
function hoodBandAct(a, id) {
  const [cid, i] = String(id).split('|'), c = cab(cid); if (!c) return false;
  if (a === 'hood-band-add') {
    // The first two at the skirt: one at the bottom, one at the top of the straight sides.
    const L = c.hoodBands || [], side = typeof hoodPrm === 'function' ? +hoodPrm(c, 'HoodSideH') || 0 : 0;
    const z = !L.length ? 0 : L.length === 1 && side > HOOD_BAND.h ? r3(side - HOOD_BAND.h) : r3(Math.min(c.h - HOOD_BAND.h, (+L[L.length - 1].z || 0) + 4));
    mutate(() => { c.hoodBands = [...L, { z, h: HOOD_BAND.h, color: (L[L.length - 1] || {}).color || HOOD_BAND.color }]; }); renderQuick(); return true;
  }
  if (a === 'hood-band-del') { mutate(() => { c.hoodBands = (c.hoodBands || []).filter((_, k) => k !== +i); if (!c.hoodBands.length) delete c.hoodBands; }); renderQuick(); return true; }
  return false;
}
