/* ---------- Shaping a Mozaik hood: side profile, front and top outlines ---------- */
/* 0.64.284 (Ayden 2026-12-07: "cant edit the side profile of things specifically hoods, i wanted to make one tapered but i
   couldnt adjust the side profile shape", "allow me to change the shaping sides so i can shape top, sides, bottom", "front
   back"): any hood takes the cabinet shapes (c.shape side / front / top, drawn in the shape editor with points to drag or
   type). A plain box cabinet is cut to its shape; a hood is BENT to it instead: the hood's box is stretched to fill the drawn
   outline, so a front top point moved back leans the whole front back (a taper), a curved front edge bends it into a bell,
   a lower front top slopes the top down. Every Mozaik part keeps its own shape, slots, holes and CNC paths and is laid on
   the new shape: the side panels become the outline, the front panels lean with the front edge, the top and bottom follow
   the top and bottom edges. The cut list, CNC file, 3D, the elevation and the Shape tab's picture all use the bent parts.
   How: each view's outline is split at its four corners into bottom, right, top and left edges, and the plain rectangle is
   mapped onto it with a Coons patch (each straight box line goes to a blend of the edges across from it). The side view
   moves depth and height, the front view moves width (with height when there is no side shape), the top view moves width
   (and depth when there is no side shape). A flat part is laid flat again on the bent shape (its mid-plane at its centre).
   Plain rectangles give back exactly the Mozaik hood. */

// One view's edges, for the patch: the outline in that view's own inches (a across, b up / out), split at the corners.
function hoodPatch(c, v) {
  const s = (c.shape || {})[v]; if (!s || !(s.pts || []).length || typeof cabOutline !== 'function') return null;
  const [A, B] = cabShapeDims(c, v); if (!(A > 0 && B > 0)) return null;
  // The drawn outline stretched to the size now (the product's own top, like a corner filler's notch, is not this).
  if (v === 'top' && hoodTopOwn(c)) return null;
  const kx = s.w > 0 ? A / s.w : 1, ky = s.h > 0 ? B / s.h : 1;
  let o = shapeOutline(s.pts.map(p => ({ ...p, x: p.x * kx, y: p.y * ky }))).map(p => ({ x: +p.x, y: +p.y })); if (o.length < 3) return null;
  const area = o.reduce((a, p, i) => { const q = o[(i + 1) % o.length]; return a + p.x * q.y - q.x * p.y; }, 0);
  if (area < 0) o = o.reverse();
  // A plain rectangle the size of the box changes nothing.
  const bx = polyBox(o); if (isRect(o, bx) && Math.abs(bx.x0) < 1e-3 && Math.abs(bx.y0) < 1e-3 && Math.abs(bx.x1 - A) < 1e-3 && Math.abs(bx.y1 - B) < 1e-3) return null;
  const near = (x, y) => o.reduce((b, p, i) => Math.hypot(p.x - x, p.y - y) < Math.hypot(o[b].x - x, o[b].y - y) ? i : b, 0);
  const k = [near(0, 0), near(A, 0), near(A, B), near(0, B)], n = o.length;
  if (new Set(k).size < 4) return null;
  // The corners must come round in order (counter-clockwise from the bottom left).
  const off = i => (k[i] - k[0] + n) % n; if (!(off(1) < off(2) && off(2) < off(3))) return null;
  const run = (i, j) => { const out = []; for (let m = k[i]; ; m = (m + 1) % n) { out.push(o[m]); if (m === k[j]) break; } return out; };
  return { A, B, bot: hoodChain(run(0, 1)), right: hoodChain(run(1, 2)), top: hoodChain(run(2, 3).reverse()), left: hoodChain(run(3, 0).reverse()) };
}
// An edge as a function of 0..1 along its length (past either end it carries straight on).
function hoodChain(P) {
  const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y));
  const tot = L[L.length - 1] || 1;
  return s => {
    const d = s * tot;
    if (P.length < 2) return { ...P[0] };
    let i = 1; while (i < P.length - 1 && L[i] < d) i++;
    if (d < 0) i = 1;
    const a = P[i - 1], b = P[i], seg = (L[i] - L[i - 1]) || 1, t = (d - L[i - 1]) / seg;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  };
}
// The patch at (s, t), both 0..1 across the plain box.
function hoodCoons(p, s, t) {
  const L = p.left(t), R = p.right(t), Bm = p.bot(s), T = p.top(s), c00 = p.bot(0), c10 = p.bot(1), c01 = p.top(0), c11 = p.top(1);
  const f = k => (1 - s) * L[k] + s * R[k] + (1 - t) * Bm[k] + t * T[k] - ((1 - s) * (1 - t) * c00[k] + s * (1 - t) * c10[k] + (1 - s) * t * c01[k] + s * t * c11[k]);
  return { x: f('x'), y: f('y') };
}
// A Mozaik product whose own top is shaped (a corner filler's notch) keeps it: no Top view to bend.
const hoodTopOwn = c => !!(c && c.moz && typeof mozTopShape === 'function' && mozTopShape(c));
// The whole bend, in Mozaik's millimetres (x across, y back from the front, z up), or null for a plain hood.
function hoodWarp(c) {
  const side = hoodPatch(c, 'side'), front = hoodPatch(c, 'front'), top = hoodPatch(c, 'top');
  if (!side && !front && !top) return null;
  const W = c.w * 25.4, D = c.d * 25.4, H = c.h * 25.4;
  return (x, y, z) => {
    let X = x, Y = y, Z = z;
    // Side view: a = from the wall out to the front, b = up.
    if (side) { const q = hoodCoons(side, (D - y) / D, z / H); Y = D - q.x * 25.4; Z = q.y * 25.4; }
    if (front) { const q = hoodCoons(front, x / W, z / H); X = q.x * 25.4; if (!side) Z = q.y * 25.4; }
    // Top view: a = across, b = out from the wall.
    if (top) { const q = hoodCoons(top, X / W, (D - y) / D); X = q.x * 25.4; if (!side) Y = D - q.y * 25.4; }
    return { x: X, y: Y, z: Z };
  };
}
const hoodShapeKey = c => c.shape && ['side', 'front', 'top'].some(v => ((c.shape[v] || {}).pts || []).length) ? JSON.stringify([c.shape.side, c.shape.front, c.shape.top]) : '';

// A turn as Mozaik keeps it, about X then Y then Z (degrees), from the turn's matrix.
function hoodEuler(M) {
  const d = 180 / Math.PI, sb = Math.max(-1, Math.min(1, -M[2][0]));
  const b = Math.asin(sb);
  if (Math.abs(Math.cos(b)) < 1e-7) return [Math.atan2(M[0][1] * sb, M[0][2] * sb) * d, b * d, 0];
  return [Math.atan2(M[2][1], M[2][2]) * d, b * d, Math.atan2(M[1][0], M[0][0]) * d];
}
const v3 = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};
// Lay every part of a Mozaik run on the bent shape (in place). Called by mozRun for hoods with a shape.
function hoodShapeRun(r, c) {
  const wp = hoodWarp(c); if (!wp || !r || !r.parts) return;
  const WP = a => { const q = wp(a[0], a[1], a[2]); return [q.x, q.y, q.z]; };
  // Every part, the hood's door-style front pieces too (hood.js): they lean and stretch with the front.
  r.parts.forEach((q, i) => {
    if (!(q.qty > 0) || !q.outline || q.outline.length < 3 || q.group === 'metal' || !q.pos) return;
    const m0 = r.mats && r.mats[i]; hoodBendPart(q, m0 ? m0.thick * 25.4 : (q.T || 19.05), WP);
  });
  r.shaped = true;
}
// One flat part (Mozaik's way: outline, ops, pos, turn, all mm) laid on the bent shape WP, flat again (in place).
function hoodBendPart(q, T, WP) {
  {
    const R = mozRot(q.ang, q.axes), P0 = [q.pos.x, q.pos.y, q.pos.z];
    const at = (x, y, z) => [R[0][0] * x + R[0][1] * y + R[0][2] * z + P0[0], R[1][0] * x + R[1][1] * y + R[1][2] * z + P0[1], R[2][0] * x + R[2][1] * y + R[2][2] * z + P0[2]];
    const eu = [R[0][0], R[1][0], R[2][0]], ev = [R[0][1], R[1][1], R[2][1]], h = T / 2;
    // The part's own outline, with long edges split so a curved bend shows (straight runs are joined again after).
    const dense = pts => { const out = []; pts.forEach((p, k) => { const nx = pts[(k + 1) % pts.length], L = Math.hypot(nx.x - p.x, nx.y - p.y), m = Math.max(1, Math.ceil(L / 25)); for (let j = 0; j < m; j++) out.push({ ...p, x: p.x + (nx.x - p.x) * j / m, y: p.y + (nx.y - p.y) * j / m }); }); return out; };
    const cx = q.outline.reduce((a, p) => a + p.x, 0) / q.outline.length, cy = q.outline.reduce((a, p) => a + p.y, 0) / q.outline.length;
    const C = at(cx, cy, h), C2 = WP(C), e = 1;
    const du = v3.mul(v3.sub(WP(v3.add(C, v3.mul(eu, e))), WP(v3.sub(C, v3.mul(eu, e)))), 1 / (2 * e)), dv = v3.mul(v3.sub(WP(v3.add(C, v3.mul(ev, e))), WP(v3.sub(C, v3.mul(ev, e)))), 1 / (2 * e));
    // The part's own length direction is kept wherever its plane allows (a side panel stays square to the floor).
    const n = v3.unit(v3.cross(du, dv)), pu = v3.sub(eu, v3.mul(n, v3.dot(eu, n))), u = v3.unit(Math.hypot(...pu) > 0.3 ? pu : v3.sub(du, v3.mul(n, v3.dot(du, n)))), v = v3.cross(n, u);
    const to = (x, y) => { const Q = v3.sub(WP(at(x, y, h)), C2); return { x: v3.dot(Q, u), y: v3.dot(Q, v) }; };
    const xs0 = q.outline.map(p => p.x), ys0 = q.outline.map(p => p.y), ox = Math.min(...xs0), oy = Math.min(...ys0), sx0 = Math.max(...xs0) - ox, sy0 = Math.max(...ys0) - oy;
    const onPts = pts => hoodSimplify(dense(pts).map(p => ({ ...p, ...to(p.x, p.y) })));
    let out = onPts(q.outline);
    const xs = out.map(p => p.x), ys = out.map(p => p.y), mx = Math.min(...xs), my = Math.min(...ys);
    const sh = p => ({ ...p, x: p.x - mx + ox, y: p.y - my + oy });
    out = out.map(sh);
    const mapPt = (x, y) => sh(to(x, y));
    if (q.outline0) q.outline0 = onPts(q.outline0).map(sh);
    q.ops = (q.ops || []).map(o => {
      if (o.type === 'bore') { const p = mapPt(o.x, o.y); return { ...o, x: p.x, y: p.y }; }
      if (o.type === 'groove') { const a = mapPt(o.x1, o.y1), b = mapPt(o.x2, o.y2); return { ...o, x1: a.x, y1: a.y, x2: b.x, y2: b.y }; }
      if (o.type === 'path' && o.pts) return { ...o, pts: o.pts.map(p => ({ ...p, ...mapPt(p.x, p.y) })) };
      return o;
    });
    const sx = Math.max(...out.map(p => p.x)) - ox, sy = Math.max(...out.map(p => p.y)) - oy;
    if (sx0 > 0) q.L = q.L * sx / sx0;
    if (sy0 > 0) q.W = q.W * sy / sy0;
    q.outline = out;
    const O = v3.sub(v3.add(C2, v3.add(v3.mul(u, mx - ox), v3.mul(v, my - oy))), v3.mul(n, h));
    q.pos = { x: O[0], y: O[1], z: O[2] };
    q.ang = hoodEuler([[u[0], v[0], n[0]], [u[1], v[1], n[1]], [u[2], v[2], n[2]]]); q.axes = 'XYZ';
    q.bent = true;
  }
}
// Points on a straight line between their neighbours go (0.05 mm).
function hoodSimplify(P) {
  let out = P.slice(), ch = true;
  while (ch && out.length > 3) {
    ch = false;
    for (let i = 0; i < out.length && out.length > 3; i++) {
      const a = out[(i - 1 + out.length) % out.length], b = out[i], c = out[(i + 1) % out.length], L = Math.hypot(c.x - a.x, c.y - a.y) || 1;
      if (Math.abs((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / L < 0.05 && !(b.r || b.b)) { out.splice(i, 1); ch = true; i--; }
    }
  }
  return out;
}

/* ---------- The hood's Shape tab ---------- */
// Hood shapes to start from, per view (the plain cabinet ones are for boxes cut to a shape).
const HOOD_SHAPE_PRESETS = {
  side: [
    ['taper', 'Tapered front (top leans back)', (D, H) => [{ x: 0, y: 0 }, { x: D, y: 0 }, { x: Math.max(D / 3, D - Math.min(6, D / 2.5)), y: H }, { x: 0, y: H }]],
    ['bell', 'Curved front (bell)', (D, H) => [{ x: 0, y: 0 }, { x: D, y: 0, b: -Math.min(2, D / 9) }, { x: Math.max(D / 3, D - Math.min(6, D / 2.5)), y: H }, { x: 0, y: H }]],
    ['slope', 'Sloped top (lower at the front)', (D, H) => [{ x: 0, y: 0 }, { x: D, y: 0 }, { x: D, y: H - Math.min(4, H / 6) }, { x: 0, y: H }]],
  ],
  front: [
    ['pyramid', 'Narrower at the top (sides lean in)', (W, H) => { const k = Math.min(4, W / 6); return [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W - k, y: H }, { x: k, y: H }]; }],
    ['arch', 'Arched bottom', (W, H) => [{ x: 0, y: 0, b: -Math.min(3, H / 8) }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }]],
  ],
  top: [
    ['narrowF', 'Narrower at the front (sides angle in)', (W, D) => { const k = Math.min(3, W / 8); return [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W - k, y: D }, { x: k, y: D }]; }],
    ['wideF', 'Wider at the front (sides angle out)', (W, D) => { const k = Math.min(3, W / 8); return [{ x: k, y: 0 }, { x: W - k, y: 0 }, { x: W, y: D }, { x: 0, y: D }]; }],
  ],
};
// Quick numbers on the tab: how far the front leans back at the top, how far each side comes in at the top.
// Typing one draws that simple shape in the view (any shape drawn there by hand is replaced).
function hoodQuickRef(id) {
  const c = cab(id); if (!c) return null;
  const four = v => { const s = (c.shape || {})[v]; return s && s.pts && s.pts.length === 4 && !s.pts.some(p => p.r || p.b) ? cabShapePts(c, v) : null; };
  return {
    get lean() { if (!(c.shape || {}).side) return 0; const p = four('side'); return p ? r3(c.d - p[2].x) : ''; },
    set lean(t) { t = Math.max(0, Math.min(c.d - 1, +t || 0)); c.shape = c.shape || {}; if (!t) { delete c.shape.side; return; } c.shape.side = { pts: [{ x: 0, y: 0 }, { x: c.d, y: 0 }, { x: r3(c.d - t), y: c.h }, { x: 0, y: c.h }], w: c.d, h: c.h, preset: 'taper' }; },
    get pinch() { if (!(c.shape || {}).front) return 0; const p = four('front'); return p ? r3(p[3].x) : ''; },
    set pinch(t) { t = Math.max(0, Math.min(c.w / 2 - 1, +t || 0)); c.shape = c.shape || {}; if (!t) { delete c.shape.front; return; } c.shape.front = { pts: [{ x: 0, y: 0 }, { x: c.w, y: 0 }, { x: r3(c.w - t), y: c.h }, { x: r3(t), y: c.h }], w: c.w, h: c.h, preset: 'pyramid' }; },
  };
}
function hoodPresetApply(id) {
  const [cid, v, k] = id.split(':'), c = cab(cid), pr = c && (HOOD_SHAPE_PRESETS[v] || []).find(x => x[0] === k); if (!pr) return;
  const [W, H] = cabShapeDims(c, v);
  mutate(() => { c.shape = c.shape || {}; c.shape[v] = { pts: pr[2](W, H).map(p => ({ ...p, x: r3(p.x), y: r3(p.y) })), w: W, h: H, preset: pr[0] }; });
  if (ui.quick && typeof renderQuick === 'function') renderQuick();
}
// The outline cards: Side, Front, Top, each with a drawing, Edit (the shape editor: drag or type points), and shapes to start from.
function hoodShapeViews(c) {
  const sh = c.shape || {}, v = ['side', 'front', ...(hoodTopOwn(c) ? [] : ['top'])].includes(ui.csView) ? ui.csView : 'side', [, l, hint] = CAB_VIEWS.find(([k]) => k === v), on = !!(sh[v] && (sh[v].pts || []).length);
  const R = 'hshq:' + c.id;
  const views = hoodTopOwn(c) ? [['side', 'Side profile'], ['front', 'Front']] : [['side', 'Side profile'], ['front', 'Front'], ['top', 'Top']];
  const quick = v === 'side' ? fld('Front leans back at the top', R, 'lean', hoodQuickRef(c.id).lean, 'len', { wide: true }) : v === 'front' ? fld('Each side comes in at the top', R, 'pinch', hoodQuickRef(c.id).pinch, 'len', { wide: true }) : '';
  return `<div class="psec box">${secHead('ruler', isHood(c) ? 'Hood shape' : 'Shape', 'teal')}<div class="cs-wrap"><div class="cs-tabs" role="tablist">${views.map(([k, n]) => `<button role="tab" data-act="cs-view" data-id="${k}" aria-selected="${v === k}">${n}${(sh[k] && (sh[k].pts || []).length) ? ' •' : ''}</button>`).join('')}</div>
    <div class="cs-main"><div class="cs-draw"><div class="cs-cap">${v === 'side' ? 'Side profile' : l} <span class="muted">${esc(hint)}</span></div>${cabShapeBig(c, v)}</div>
    <div class="cs-side"><div class="row-actions"><button class="btn primary" data-act="cab-shape-edit" data-id="${c.id}:${v}">${icon('ruler')}Edit the ${v === 'side' ? 'side profile' : l.toLowerCase() + ' shape'}</button></div>
      ${quick}
      <div class="eyebrow">Start from</div><div class="cs-presets"><button class="cs-pre${on ? '' : ' on'}" data-act="cab-shape-clear" data-id="${c.id}:${v}" title="As Mozaik built it"><svg viewBox="-1 -1 12 9" aria-hidden="true"><polygon points="0,0 10,0 10,7 0,7"/></svg><span>${isHood(c) ? 'As the hood comes' : 'As it comes'}</span></button>${HOOD_SHAPE_PRESETS[v].map(pr => `<button class="cs-pre${on && sh[v].preset === pr[0] ? ' on' : ''}" data-act="hood-preset" data-id="${c.id}:${v}:${pr[0]}" title="${esc(pr[1])}">${cabPresetPic(c, v, pr)}<span>${esc(pr[1])}</span></button>`).join('')}</div>
      <div class="note">The ${isHood(c) ? 'hood' : 'product'} bends to the outline: move the front top point back to taper it, curve the front edge for a bell, drop the top to slope it. Every part, slot and CNC path follows, in the cut list, 3D and the elevation.</div></div></div></div></div>`;
}

/* ---------- A skirt on any hood ---------- */
/* 0.64.284 (Ayden 2026-12-07: "if i wanted to add a skirt to this hood i cant"): a band applied on the front of the hood
   at its bottom, straight or arched, as tall as set, and dropping below the hood's bottom if set. It wraps round the sides
   (returns on the outside of the ends back to the wall) unless turned off. Cut from the hood's finish material, it goes in
   the cut list, the CNC file, 3D and the elevation, and bends with the hood's shape. c.hoodSkirt = { kind: '' | 'straight'
   | 'arched', h, drop, rise, wrap } in inches. */
// 0.64.291 (Ayden 2026-12-08: "this is going to be very hard to work with"): on a hood whose front is split into sections
// (hoodsecs.js) the skirt is the front's bottom section, Type Skirt: its height is that section's (plus the gap under the
// front, plus any drop). 0.64.303: its settings are always c.hoodSkirt (hoodSkirtOf in hood.js reads them, one place).
const hoodSkirtOn = c => !!hoodSkirtOf(c);
// The Skirt box and the skirt section's rows (forms.js 'hskirt:<cabinet id>'): read from hoodSkirtOf, kept in c.hoodSkirt;
// the height of a skirt section is the section's own size.
function hoodSkirtRef(id) {
  const c = cab(id); if (!c) return null;
  return new Proxy({}, {
    get: (_, k) => { const s = hoodSkirtOf(c); return s ? s[k] : k === 'kind' ? '' : k === 'h' ? 4 : k === 'rise' ? 1.5 : k === 'wrap' ? true : k === 'sideMode' ? 'wrap' : k === 'drop' ? 0 : undefined; },
    set: (_, k, v) => {
      const L = typeof hsSkirtLeaf === 'function' ? hsSkirtLeaf(c) : null, was = hoodSkirtOf(c);
      // Settings kept on a skirt section by 0.64.291-0.64.299 move to the skirt's own place on the first change.
      const t = c.hoodSkirt = { ...(L && L.sk ? L.sk : {}), ...(c.hoodSkirt || {}) }; if (L) { delete L.sk; if (!t.kind) t.kind = was ? was.kind : 'straight'; }
      if (k === 'h') { if (L) { L.s = r3(Math.max(0.5, (+v || 4) - HS_GAP - (+t.drop || 0))); return true; } v = Math.max(0.5, Math.min(c.h, +v || 4)); }
      if (k === 'drop' || k === 'rise') v = Math.max(0, +v || 0);
      if (k === 'wrap') v = !!v;
      // 0.64.291: Sides pick: '' none, 'wrap' returns on the outside of the sides, 'skirted' the skirt IS the sides' lower part.
      if (k === 'sideMode') { t.wrap = v !== ''; if (v === 'skirted') t.sides = true; else delete t.sides; return true; }
      t[k] = v; return true;
    },
  });
}
function hoodSkirtRun(r, c) {
  const sk = hoodSkirtOf(c); if (!sk || !r || !r.parts) return;
  const W = c.w * 25.4, D = c.d * 25.4, h = sk.h * 25.4, z0 = -sk.drop * 25.4, sides = sk.sideMode === 'skirted', wrap = sk.wrap && !sides;
  const proto = { t: 'FINEXTERIOR', mt: 19.05 }, m = mozMatFor(c, proto), T = m ? m.thick * 25.4 : 19.05;
  // In front of everything on the front (Mozaik's frame, or a door-style front 3/4" proud).
  let yF = 0;
  r.parts.forEach((q, i) => { if (!(q.qty > 0) || !q.outline || q.outline.length < 3 || q.group === 'metal') return; const m0 = r.mats[i], Tq = m0 ? m0.thick * 25.4 : q.T, f = mozPlace(q, Tq);
    q.outline.forEach(p => [0, Tq].forEach(z => { const v = f(p.x, p.y, z); if (v.z * 25.4 < z0 + h + 1) yF = Math.min(yF, v.y * 25.4); })); });
  // Under a front that stops above it, the skirt sits flush with that front's face; else it goes on in front of it.
  // 0.64.303: only a front that stops on the skirt (its bottom at the skirt's top, give or take the gap): a front starting
  // higher up (over the hood's own bottom band) has the band under it, and the skirt goes on in front of that.
  const F = r.faceSolid || r.face || r.faceFrame;
  if (F && F.zb * 25.4 >= z0 + h - 1 && F.zb * 25.4 <= z0 + h + 6.35) yF = F.yb * 25.4 + T;
  else if (r.face) yF = Math.min(yF, r.face.yb * 25.4);
  const L = W + (wrap ? 2 * T : 0), x0 = wrap ? -T : 0, rise = Math.min(sk.rise * 25.4, h - 12.7), arch = sk.kind === 'arched' && rise > 0.5;
  const bottom = arch ? Array.from({ length: 25 }, (_, k) => { const s = k / 24, e = Math.max(0, Math.min(1, (s * L - (wrap ? T : 0)) / W)); return { x: s * L, y: rise * Math.sin(Math.PI * e) }; }) : [{ x: 0, y: 0 }, { x: L, y: 0 }];
  const add = (name, Lp, out, pos, ang) => { r.parts.push({ name, type: 'FINEXTERIOR', group: 'show', qty: 1, L: Lp, W: h, T, pos, ang, axes: 'XYZ', outline: out, ops: [], note: 'Skirt', skirt: true }); r.mats.push(m); };
  // Front: length across, height up, thickness out to the front.
  add('Skirt', L, [...bottom, { x: L, y: h }, { x: 0, y: h }], { x: x0, y: yF, z: z0 }, hoodEuler([[1, 0, 0], [0, 0, -1], [0, 1, 0]]));
  // 0.64.305 (Ayden 2026-12-08: "the arched skirt has a bottom rail the BR that is not arched as well"): the hood's own
  // upright parts just behind the skirt (Mozaik's bottom rail) showed straight through the arch: they are cut to the
  // same arch, in the cut list and CNC too.
  if (arch) hoodArchTrim(r, X => z0 + rise * Math.sin(Math.PI * Math.max(0, Math.min(1, X / W))), yF, z0 + rise);
  if (wrap) {
    const Lr = D - yF, out = [{ x: 0, y: 0 }, { x: Lr, y: 0 }, { x: Lr, y: h }, { x: 0, y: h }];
    // Returns: length back to the wall, height up, thickness out to the side.
    add('Skirt return (L)', Lr, out, { x: -T, y: yF, z: z0 }, hoodEuler([[0, 0, 1], [1, 0, 0], [0, 1, 0]]));
    add('Skirt return (R)', Lr, out, { x: W + T, y: yF, z: z0 }, hoodEuler([[0, 0, -1], [1, 0, 0], [0, 1, 0]]));
  }
  // 0.64.291 (Ayden 2026-12-08: "skirted sides where the skirt wraps around the same sides but counts as sides like on the
  // lower half"): the hood's sides stop on the skirt, and the skirt's returns stand in the sides' own plane under them,
  // flush, from the front skirt back to the wall: the lower part of each side is skirt.
  if (sides) {
    const zt = z0 + h, ends = [];
    r.parts.forEach((q, i) => {
      if (!(q.qty > 0) || q.skirt || !q.outline || q.outline.length < 3 || q.group === 'metal') return;
      const m0 = r.mats[i], Tq = m0 ? m0.thick * 25.4 : q.T, f = mozPlace(q, Tq), b = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
      q.outline.forEach(p => [0, Tq].forEach(z => { const v = f(p.x, p.y, z); b.x0 = Math.min(b.x0, v.x * 25.4); b.x1 = Math.max(b.x1, v.x * 25.4); b.z0 = Math.min(b.z0, v.z * 25.4); b.z1 = Math.max(b.z1, v.z * 25.4); }));
      // An end: as thin across as a panel, at the hood's left or right edge, from the bottom up past the skirt.
      const side = b.x1 - b.x0 <= Tq + 1 && (b.x0 < 1 || b.x1 > W - 1) ? (b.x0 < 1 ? 'L' : 'R') : '';
      if (!side || b.z0 > zt - 1 || b.z1 < zt + 25) return;
      ends.push(side);
      if (typeof hoodBendPart === 'function') hoodBendPart(q, Tq, a => [a[0], a[1], a[2] <= b.z0 ? zt + (a[2] - b.z0) : zt + (a[2] - b.z0) * (b.z1 - zt) / Math.max(1, b.z1 - b.z0)]);
      q.skirtCut = true;
    });
    const Lr = D - yF, out = [{ x: 0, y: 0 }, { x: Lr, y: 0 }, { x: Lr, y: h }, { x: 0, y: h }];
    add('Skirted side (L)', Lr, out, { x: 0, y: yF, z: z0 }, hoodEuler([[0, 0, 1], [1, 0, 0], [0, 1, 0]]));
    add('Skirted side (R)', Lr, out, { x: W, y: yF, z: z0 }, hoodEuler([[0, 0, -1], [1, 0, 0], [0, 1, 0]]));
    r.skirtSides = ends;
  }
}
// Cuts the bottom edge of each upright part that faces the front, stands within 4" behind the skirt's face (yF, mm) and
// reaches below the arch's top (zTop, mm), to the arch (zAt: across in mm -> height in mm). Only plain four-sided parts
// square to the front; their holes and grooves stay.
function hoodArchTrim(r, zAt, yF, zTop) {
  r.parts.forEach((q, i) => {
    if (!(q.qty > 0) || q.skirt || q.front || q.group === 'metal' || !q.outline || q.outline.length !== 4 || q.outline.some(p => p.r || p.b)) return;
    const m0 = r.mats[i], Tq = m0 ? m0.thick * 25.4 : q.T, f = mozPlace(q, Tq), a = f(0, 0, 0), ax = f(1, 0, 0), ay = f(0, 1, 0), az = f(0, 0, 1);
    const du = [ax.x - a.x, ax.y - a.y, ax.z - a.z], dv = [ay.x - a.x, ay.y - a.y, ay.z - a.z], dn = [az.x - a.x, az.y - a.y, az.z - a.z];
    // Facing the front: its thickness runs front to back, its face spans across (x) and up (z).
    if (Math.abs(dn[1]) < 0.999 * Math.hypot(...dn) || Math.abs(du[1]) > 1e-6 || Math.abs(dv[1]) > 1e-6) return;
    const W = q.outline.map(p => { const v = f(p.x, p.y, 0); return { x: v.x * 25.4, z: v.z * 25.4 }; });
    const yFront = Math.min(f(0, 0, 0).y, f(0, 0, Tq).y) * 25.4;
    if (yFront < yF - 1 || yFront > yF + 101.6) return;
    const x0 = Math.min(...W.map(p => p.x)), x1 = Math.max(...W.map(p => p.x)), zb = Math.min(...W.map(p => p.z)), zt = Math.max(...W.map(p => p.z));
    // Square to the front (a rectangle across and up), below the arch's top, at least 1/2" of it left over the arch.
    if (W.some(p => Math.min(Math.abs(p.x - x0), Math.abs(p.x - x1)) > 0.05 || Math.min(Math.abs(p.z - zb), Math.abs(p.z - zt)) > 0.05)) return;
    if (zb >= zTop - 0.1 || zt - zTop < 12.7) return;
    const N = 24, pts = [];
    for (let k = 0; k <= N; k++) { const X = x0 + (x1 - x0) * k / N; pts.push({ x: X, z: Math.max(zb, Math.min(zt - 12.7, zAt(X))) }); }
    if (pts.every(p => p.z <= zb + 0.05)) return;
    pts.push({ x: x1, z: zt }, { x: x0, z: zt });
    // Back to the part's own outline (mm): world inches = a + u * du + v * dv, solved across (x) and up (z).
    const det = du[0] * dv[2] - dv[0] * du[2]; if (Math.abs(det) < 1e-12) return;
    const back = p => { const X = p.x / 25.4 - a.x, Z = p.z / 25.4 - a.z; return { x: (X * dv[2] - dv[0] * Z) / det, y: (du[0] * Z - X * du[2]) / det }; };
    let out = pts.map(back);
    const area = out.reduce((s, p, k) => { const n = out[(k + 1) % out.length]; return s + p.x * n.y - n.x * p.y; }, 0);
    if (area < 0) out = out.reverse();
    q.outline = out; q.archCut = true;
  });
}
function hoodSkirtSection(c) {
  const R = 'hskirt:' + c.id, sk = hoodSkirtOf(c) || {}, on = !!hoodSkirtOf(c), q = hoodSkirtRef(c.id);
  const kind = `<label class="f"><span>Skirt</span>${ctl(R, 'kind', sk.kind || '', 'select', { options: [{ v: '', l: 'None' }, { v: 'straight', l: 'Straight band' }, { v: 'arched', l: 'Arched bottom' }], label: 'Skirt' })}</label>`;
  const more = on ? `${fld('Height', R, 'h', q.h, 'len')}${fld('Drops below the bottom', R, 'drop', q.drop, 'len')}${sk.kind === 'arched' ? fld('Arch rise', R, 'rise', q.rise, 'len') : ''}<label class="f wide"><span>Sides</span>${ctl(R, 'sideMode', q.sideMode, 'select', { options: [{ v: '', l: 'Front only' }, { v: 'wrap', l: 'Wraps round the sides' }, { v: 'skirted', l: 'Skirted sides (the lower part of the sides)' }], label: 'Skirt sides' })}</label>` : '';
  return `<div class="psec box">${secHead('face', 'Skirt', 'violet')}<div class="grid3">${kind}${more}</div><div class="note">${on ? (q.sideMode === 'skirted' ? 'Skirted sides: the hood\'s sides stop on top of the skirt and the skirt carries on round in their place, flush with them, back to the wall. ' : '') + 'In the hood\'s finish. It is cut with the hood and bends with the hood\'s shape.' : 'Add a band across the bottom of the front, straight or arched. It can drop below the hood and wrap round the sides.'}</div></div>`;
}

/* ---------- Clicking the hood's front picture ---------- */
// The part picked on the Face tab's picture (ui.hoodPick = { cab, i } (index into the run's parts) or { cab, front: true }).
// The hood's own on/off parts (pen molds, straps, trim, face frame, chimney...): a part that is off can't be clicked, so they
// are all listed here to turn on and off (Mozaik's Quan formulas read them).
function hoodToggles(c) {
  const d = mozDef(c.moz); if (!d || d.group !== 'hood') return '';
  const used = JSON.stringify((d.parts || []).map(p => p.q)), row = hoodPrmRow(c), shown = new Set();
  const ks = Object.keys(d.prm || {}).filter(k => { const P = HOOD_PRM[k.toLowerCase()]; return P && P[1] === 'yes' && new RegExp('\\b' + k + '\\b', 'i').test(used) && !shown.has(P[0]) && shown.add(P[0]); });
  // Its bands (the bottom one is Mozaik's apron: the hood's own skirt), sized here too.
  const bands = Object.keys(d.prm || {}).filter(k => ['hoodapronh', 'hoodtopapronh'].includes(k.toLowerCase()) && +d.prm[k] > 0);
  const all = [...bands, ...ks];
  return all.length ? `<div class="hood-tog"><b>Parts on this hood</b><div class="grid4">${all.map(k => row(k, HOOD_PRM[k.toLowerCase()][0], HOOD_PRM[k.toLowerCase()][2])).join('')}</div></div>` : '';
}
function hoodPickPanel(c) {
  const pk = ui.hoodPick && ui.hoodPick.cab === c.id ? ui.hoodPick : null;
  if (!pk) return `<div class="note">${isPhone() ? 'Tap' : 'Click'} a part on the picture to size it or open it in the part editor.</div>`;
  if (pk.front) return '';
  const r = mozRun(c), q = r && r.parts[pk.i]; if (!q) return '';
  const R = 'hoodp:' + c.id, d = mozDef(c.moz), has = k => d && d.prm && Object.keys(d.prm).some(x => x.toLowerCase() === k);
  const nm = q.name, rows = [];
  if (/stile|\bcs\b/i.test(nm) && has('hoodstilew')) rows.push(fld('Stile width', R, 'HoodStileW', hoodPrm(c, 'HoodStileW'), 'len'));
  if (/\b(br|tr)\b|rail/i.test(nm) && /^door/i.test(nm) && has('hoodrailw')) rows.push(fld('Frame rail width', R, 'HoodRailW', hoodPrm(c, 'HoodRailW'), 'len'));
  if (/panel/i.test(nm) && has('hoodpanels')) rows.push(fld('Panels across', R, 'HoodPanels', hoodPrm(c, 'HoodPanels'), 'num'));
  if (q.skirt) rows.push(`<div class="note">Size the skirt below.</div>`);
  // 0.64.291 (Ayden 2026-12-08: "in mozaik anything you cant change from the face tab you need to change by hand ... then set
  // it to turn on and off by parameters"): every one of the hood's own settings this part's Mozaik formulas use (its size,
  // where it sits, whether it is there at all), in plain words, so the part is changed from the picture.
  const dp = r.def && r.def.parts[pk.i];
  if (dp && !q.skirt) {
    const txt = JSON.stringify([dp.q, dp.l, dp.w, dp.x, dp.y, dp.z, dp.a, dp.sh]), row = hoodPrmRow(c), seen = new Set(rows.map(x => (x.match(/data-field="([^"]+)"/) || [])[1]).filter(Boolean).map(k => k.toLowerCase()));
    Object.keys(d.prm || {}).filter(k => k.trim() && HOOD_PRM[k.toLowerCase()] && !seen.has(k.toLowerCase()) && new RegExp('\\b' + k + '\\b', 'i').test(txt))
      .forEach(k => { const [l, , help] = HOOD_PRM[k.toLowerCase()]; if (seen.has('L:' + l)) return; seen.add('L:' + l); seen.add(k.toLowerCase()); rows.push(row(k, l, help)); });
  }
  const I = v => fmtLen(v / 25.4, 1);
  return `<div class="hood-pk-panel"><b>${esc(nm)}</b> <span class="muted">${I(q.L)} × ${I(q.W)}</span>${rows.length ? `<div class="grid3">${rows.join('')}</div>` : ''}
    <div class="row-actions">${q.skirt ? '' : `<button class="btn sm primary" data-act="pe-open-name" data-id="${esc(nm)}">Open in the part editor</button><button class="btn sm" data-act="pe-open-pos" data-id="${esc(nm)}">Move in 3D</button>`}${hoodFaceCan(c) && !c.hoodDoor ? `<span class="note">Or pick a door style above for the whole front.</span>` : ''}</div></div>`;
}

/* ---------- The Shape and Face tabs on every product ---------- */
/* 0.64.287 (Ayden 2026-12-07: "i want the shape tab in literally everything", "and face tab"): the hood's bend works on every
   product. A Mozaik product is bent part for part in mozRun (cut list, CNC, 3D, elevation); a shop-made product (desk,
   panel, shelf, stand...) has its flat parts laid on the bent shape for the cut list (each part's outline), the elevation and
   3D (every piece bent in place). A plain box cabinet keeps its own Shape tab (the box is cut to the outline). Every product's
   Face tab has its front picture: click a part to size it or open it in the part editor. Unshaped products build as before. */
function mozShapeTab(c) {
  return `${hoodShapeViews(c)}<div class="psec box">${secHead('ruler', 'Side as built', 'teal')}<div class="hood-view">${hoodSideSVG(c)}</div>${hoodSizeRow(c)}<div class="note">Seen from the left end, the wall on the left.</div></div>`;
}
function mozFaceTab(c) {
  const pk = ui.hoodPick && ui.hoodPick.cab === c.id ? ui.hoodPick : { i: -1 };
  const f = mozFrontSVG(c, 0, 0, { withDefs: true, pick: pk }), mats = (f.mats || []).filter(Boolean), m = Math.max(c.w, c.h) * 0.04, sd = (hoodSkirtOf(c) || {}).drop || 0;
  const pic = `<svg class="hood-pic" viewBox="${-m - 1} ${-c.h - m} ${c.w + 2 * m + 2} ${c.h + 2 * m + sd}"><defs>${typeof texDefs === 'function' ? texDefs(mats) : ''}</defs>${f.svg}</svg>`;
  return `<div class="psec box">${secHead('face', 'Front', 'violet')}<div class="hood-view">${pic}</div>${hoodPickPanel(c)}</div>${hoodSkirtSection(c)}`;
}
// A shop-made product's front picture, each part clickable (opens it in the part editor).
function madeFaceTab(c) {
  const f = madeFrontSVG(c, 0, 0, { withDefs: true, pick: true }), mats = (f.mats || []).filter(Boolean), m = Math.max(c.w, c.h) * 0.04;
  const pic = `<svg class="hood-pic" viewBox="${-m} ${-c.h - m} ${c.w + 2 * m} ${c.h + 2 * m}"><defs>${typeof texDefs === 'function' ? texDefs(mats) : ''}</defs>${f.svg}</svg>`;
  return `<div class="psec box">${secHead('face', 'Front', 'violet')}<div class="hood-view">${pic}</div><div class="note">${isPhone() ? 'Tap' : 'Click'} a part to open it in the part editor (shape, cuts, size). Its own settings are on the Size tab; add parts on the Parts tab.</div></div>`;
}
function madeShapeTab(c) {
  return hoodShapeViews(c);
}

/* Shop-made products bent to a shape. Their pieces are boxes (x across, y up, z out from the wall, inches). */
// The bend in made-product inches (x across, y up, z from the wall), or null.
function madeWarpIn(c) {
  const wp = hoodWarp(c); if (!wp) return null;
  const D = c.d;
  return (x, y, z) => { const q = wp(x * 25.4, (D - z) * 25.4, y * 25.4); return { x: q.x / 25.4, y: q.z / 25.4, z: D - q.y / 25.4 }; };
}
// The cut list: each flat single-box part gets the outline it is cut to on the bent shape.
function madeShapeParts(c, parts) {
  const wp = hoodWarp(c); if (!wp) return;
  const WP = a => { const q = wp(a[0], a[1], a[2]); return [q.x, q.y, q.z]; }, D = c.d * 25.4;
  parts.forEach(pt => {
    if (pt.front || pt.ext || pt.ext3 || pt.cyl || pt.polys || pt.pos3 || !pt.pos) return;
    const p = pt.pos; if (p.hole || p.rx || p.ry) return;
    const dims = [p.dx, p.dy, p.dz], t = dims.indexOf(Math.min(...dims)); if (!(dims[t] > 0)) return;
    const ax = [0, 1, 2].filter(k => k !== t);
    // Which plane axis is the part's length.
    const along = Math.abs(dims[ax[0]] - pt.L) <= Math.abs(dims[ax[1]] - pt.L) ? ax[0] : ax[1], across = ax[0] === along ? ax[1] : ax[0];
    // Made axes in product mm: x -> +x, y (up) -> +z, z (from the wall) -> -y (with y from the front = D - z).
    const dirP = k => k === 0 ? [1, 0, 0] : k === 1 ? [0, 0, 1] : [0, -1, 0];
    const u = dirP(along), v = dirP(across), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const lo = [p.x, p.y, p.z], toP = a => [a[0] * 25.4, D - a[2] * 25.4, a[1] * 25.4];
    // The corner the local origin sits on: the low end along each plane axis, and the side the thickness grows from.
    const o = lo.slice(); dims.forEach((d, k) => { const s = dirP(k); if ((k === along ? u : k === across ? v : n).some((x, j) => x * s[j] < 0)) o[k] += d; });
    const L = dims[along] * 25.4, Wd = dims[across] * 25.4, T = dims[t] * 25.4;
    const q = { outline: [{ x: 0, y: 0 }, { x: L, y: 0 }, { x: L, y: Wd }, { x: 0, y: Wd }], ops: [], L, W: Wd, pos: (P => ({ x: P[0], y: P[1], z: P[2] }))(toP(o)), ang: hoodEuler([[u[0], v[0], n[0]], [u[1], v[1], n[1]], [u[2], v[2], n[2]]]), axes: 'XYZ' };
    const was = JSON.stringify(q.outline);
    hoodBendPart(q, T, WP);
    const xs = q.outline.map(a => a.x), ys = q.outline.map(a => a.y), x0 = Math.min(...xs), y0 = Math.min(...ys);
    const out = q.outline.map(a => ({ x: r3((a.x - x0) / 25.4), y: r3((a.y - y0) / 25.4) }));
    if (JSON.stringify(out.map(a => [a.x, a.y])) === JSON.stringify(JSON.parse(was).map(a => [r3(a.x / 25.4), r3(a.y / 25.4)]))) return;
    pt.L = r3(Math.max(...out.map(a => a.x))); pt.W = r3(Math.max(...out.map(a => a.y)));
    if (!(out.length === 4 && out.every(a => (Math.abs(a.x) < 0.01 || Math.abs(a.x - pt.L) < 0.01) && (Math.abs(a.y) < 0.01 || Math.abs(a.y - pt.W) < 0.01)))) pt.outline = out;
    pt.bent = true;
  });
}
// 3D: every piece of the product bent in place (its corners moved with the shape; a box stays flat-faced on a taper).
function madeShape3d(grp, c) {
  const wp = madeWarpIn(c); if (!wp || !grp) return grp;
  grp.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(grp.matrixWorld).invert(), v = new THREE.Vector3();
  grp.traverse(o => {
    if (!o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
    const rel = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), back = new THREE.Matrix4().copy(rel).invert();
    const g = o.geometry = o.geometry.clone(), pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(rel); const q = wp(v.x, v.y, v.z); v.set(q.x, q.y, q.z).applyMatrix4(back); pa.setXYZ(i, v.x, v.y, v.z); }
    pa.needsUpdate = true; if (o.isMesh) g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
  });
  return grp;
}
// Elevation: a box piece's face as its bent outline seen from the front (the hull of its corners).
function madeShapeFace(c, p) {
  const wp = madeWarpIn(c); if (!wp) return null;
  const P = []; [0, 1].forEach(i => [0, 1].forEach(j => [0, 1].forEach(k => { const q = wp(p.x + i * p.dx, p.y + j * p.dy, p.z + k * p.dz); P.push([q.x, q.y]); })));
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], hi = [];
  P.forEach(q => { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); });
  P.slice().reverse().forEach(q => { while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); });
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}

