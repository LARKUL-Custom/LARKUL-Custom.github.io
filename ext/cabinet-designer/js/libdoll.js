/* ---------- Mini cabinets library: small cabinets for advertisements and mock kitchens ----------
   A separate product library (the library picker above the Products tree), like American Cabinets. History: 0.55.7 1:12
   dollhouse in 1/8" birch, 0.55.10 1:4 and 0.55.11 1:3 in 1/4" birch (CNC wants parts about 4" or bigger). 0.55.16
   (Ayden): cut from 3/4" melamine like real cabinets, and smaller: heights and depths at about 1:4 (base 8 5/8" x 6",
   uppers 9" x 4"), widths kept so the tops and bottoms stay 4" wide or more.
   They don't work like real cabinets:
   - one front panel per cabinet (p.onePieceFront): the doors and drawer fronts are V-grooved lines on one glued-on slab
     (no shaker recess: a pocket in melamine shows the core), so nothing small gets cut; no hinges, slides, pulls,
     Confirmats or dowels,
   - the box is glued: the back is 3/4" melamine set in between the sides, top and bottom, flush with their back edges
     (no nailers, no dado); the toe kick is a notch in the sides (no toe kick board; it would be 1" tall),
   - 1/4" dowel holes go through both sides at the same heights on every cabinet of a kind (the pantry has the base heights
     low and the upper heights high), so cabinets set side by side pin together, no glue, and the applied end panels have
     matching blind holes on their back so they pin onto an exposed side.
   Picking this library adds what it needs to the job once (ensureDollKit), using the job's own 3/4" melamine (white first). */
'use strict';
const DOLL_PARAMS = {
  baseType: 'notch', toeKickHeight: 1, toeKickSetback: 0.75, toeSkin: 'off', backInset: 0, dadoDepth: 0, nailers: 'none',
  shelfCount: 0, frontGap: 0.125, frontSideReveal: 0.03125, frontTopReveal: 0.03125, frontBottomReveal: 0.03125, frontStep: 0,
  pinHoles: 0.25, onePieceFront: 'auto', minFront: 4, miniTabs: 0.008, magnetD: 0.5, magnetT: 0.125,
};
function dollLibItems() {
  const R = (type, h, count = 1) => ({ type, h, count });
  // Dowel heights up from the cabinet bottom, the same on every cabinet of a kind so neighbours line up
  // (the pantry's top two match the uppers, whose tops line up with it).
  const PZ = { Base: [3, 6.75], Wall: [2.25, 6.75], Tall: [3, 6.75, 15.75, 20.25] };
  const mk = (id, name, cat, w, h, d, elev, rows) => ({
    id, name, cat, w, h, d, elev, rows, params: { ...DOLL_PARAMS, pinZ: PZ[cat] }, construction: { toeKick: cat !== 'Wall', top: 'full' }, folder: 'Mini cabinets',
    cabMatT: 'mini-mt', doorT: 'mini-door', finish: 'mini-fin', hinge: 'none', pull: 'none', partT: 'mini-pt', jointU: 'none', jointF: 'none',
    panelStyle: 'mini-panel', noTop: true, fillL: 'off', fillR: 'off', desc: 'Mini cabinet, 3/4 melamine',
  });
  return [
    mk('mini-b1', 'Mini Base 1 Door 1 Drawer', 'Base', 5.5, 8.625, 6, 0, [R('false', 1.5), { ...R('door', '*'), hinge: 'L' }]),
    mk('mini-b2', 'Mini Base 2 Door 1 Drawer', 'Base', 8, 8.625, 6, 0, [R('false', 1.5), R('door', '*', 2)]),
    mk('mini-b3dr', 'Mini Base 3 Drawer', 'Base', 5.5, 8.625, 6, 0, [R('false', 1.5), R('false', '*'), R('false', '*')]),
    mk('mini-sink', 'Mini Sink Base', 'Base', 9, 8.625, 6, 0, [R('false', 1.5), R('door', '*', 2)]),
    mk('mini-w1', 'Mini Wall 1 Door', 'Wall', 5.5, 9, 4, 13.5, [{ ...R('door', '*'), hinge: 'L' }]),
    mk('mini-w2', 'Mini Wall 2 Door', 'Wall', 8, 9, 4, 13.5, [R('door', '*', 2)]),
    mk('mini-pantry', 'Mini Tall Pantry', 'Tall', 6, 22.5, 6, 0, [R('door', 9, 2), R('door', '*', 2)]),
  ];
}
const DOLL_LIB = dollLibItems();
const MINI_MDF = { id: 'mini-mdf', name: '3/4 MDF', kind: 'sheet', thick: 0.75, sheetW: 49, sheetL: 97, grain: false, cost: 45, color: '#e9e4da', texture: null, procedural: null, texScale: 24 };
const MINI_MEL = { id: 'mini-mel', name: '3/4 White Melamine', kind: 'sheet', thick: 0.75, sheetW: 49, sheetL: 97, grain: false, cost: 60, color: '#f4f4f1', texture: null, procedural: null, texScale: 24 };
// What the mini products point at, added to a job once (anything Ayden changes or deletes after is his).
function ensureDollKit(s) {
  if (!s || !Array.isArray(s.materials)) return s;
  const add = (list, item) => { if (Array.isArray(list) && !list.some(x => x.id === item.id)) list.push(item); };
  // The job's own 3/4 melamine (white first), else ours.
  const own = s.materials.filter(x => (x.kind || 'sheet') === 'sheet' && /melamine/i.test(x.name || '') && Math.abs(+x.thick - 0.75) < 0.06);
  let mel = (own.find(x => /white/i.test(x.name)) || own[0] || {}).id;
  if (!mel) { add(s.materials, clone(s.matGrouped && typeof matGroupGuess === 'function' ? { ...MINI_MEL, group: matGroupGuess(MINI_MEL) } : MINI_MEL)); mel = MINI_MEL.id; }
  // 0.64.298 (Ayden 2026-12-08: "i want the doors to be mdf"): fronts from the job's own 3/4 MDF, else ours.
  const ownMdf = s.materials.filter(x => (x.kind || 'sheet') === 'sheet' && /\b(mdf|hdm)\b/i.test(x.name || '') && Math.abs(+x.thick - 0.75) < 0.06);
  let mdf = (ownMdf[0] || {}).id;
  if (!mdf) { add(s.materials, clone(s.matGrouped && typeof matGroupGuess === 'function' ? { ...MINI_MDF, group: matGroupGuess(MINI_MDF) } : MINI_MDF)); mdf = MINI_MDF.id; }
  if (s.matTemplates) add(s.matTemplates.cabinet, { id: 'mini-mt', name: 'Mini cabinets 3/4 melamine', carcass: mel, back: mel, shelf: mel, toeKick: mel });
  add(s.finishes, { id: 'mini-fin', name: 'Mini cabinets (MDF fronts)', front: mdf, panel: mel, sheet: mel, solid: mel });
  add(s.doorStyles, { id: 'mini-slab', name: 'Mini slab', type: 'slab', mat: mel, stile: 0, rail: 0, pocketDepth: 0, tenon: 0, panelMat: mel, source: 'make' });
  // Tiny Shaker: the panel pocketed 1/4" into the MDF with the 1/4" bit (its corners come out 1/8" round), 5/8" stiles
  // and rails (a real 2 1/2" one at about 1/4 size). A front too small for the frame (the 1 1/2" drawer fronts) is a slab.
  add(s.doorStyles, { id: 'mini-shaker', name: 'Mini Shaker', type: 'routed', mat: mdf, stile: 0.625, rail: 0.625, panelType: 'flat', design: 'none', pocketDepth: 0.25, minPanel: 1, tenon: 0, panelMat: mdf, source: 'make' });
  add(s.doorTemplates, { id: 'mini-door', name: 'Mini Shaker', door: 'mini-shaker', drawer: 'mini-shaker', falseFront: 'mini-shaker', minFrameHeight: 0, pull: 'none', drawerPull: 'none', pullFromEdge: 0, pullFromEnd: 0, drawerPullFromTop: 0 });
  add(s.panels, { id: 'mini-panel', name: 'Mini end panel (pins on)', type: 'flat', mat: mel, frontOverhang: 0.75, scribe: 0, toFloor: true, frame: 0, pocketDepth: 0 });
  add(s.partTemplates, { id: 'mini-pt', name: 'Mini cabinets: no edgebanding', rules: {} });
  // 0.55.16: jobs that opened an older set (1:12, 1:4, 1:3 in birch) get the melamine products; the mini templates move to
  // the melamine and the slab, so mini cabinets already drawn are cut from 3/4 melamine too. 1:12 products with a cabinet
  // drawn from them stay.
  if (s.miniKit !== 4 && s.miniKit !== 5) {
    const used = new Set((s.rooms || []).flatMap(r => (r.cabinets || []).map(c => c.libId)));
    const fresh = L => { const keep = L.filter(l => !(/^mini-/.test(l.id) || (/^doll-/.test(l.id) && !used.has(l.id)))); return keep.concat(clone(DOLL_LIB)); };
    if (s.libSet === 'doll' && Array.isArray(s.library)) s.library = fresh(s.library);
    else if (s.libSets && Array.isArray(s.libSets.doll)) s.libSets.doll = fresh(s.libSets.doll);
    const mt = s.matTemplates && (s.matTemplates.cabinet || []).find(t => t.id === 'mini-mt'); if (mt) Object.assign(mt, { name: 'Mini cabinets 3/4 melamine', carcass: mel, back: mel, shelf: mel, toeKick: mel });
    const fn = (s.finishes || []).find(f => f.id === 'mini-fin'); if (fn) Object.assign(fn, { name: 'Mini cabinets (MDF fronts)', front: mdf, panel: mel, sheet: mel, solid: mel });
    const sl = s.doorStyles.find(d => d.id === 'mini-slab'); if (sl) Object.assign(sl, { mat: mel, panelMat: mel });
    const dt = (s.doorTemplates || []).find(d => d.id === 'mini-door'); if (dt) Object.assign(dt, { name: 'Mini Shaker', door: 'mini-shaker', drawer: 'mini-shaker', falseFront: 'mini-shaker', minFrameHeight: 0 });
    const pn = (s.panels || []).find(p => p.id === 'mini-panel'); if (pn) Object.assign(pn, { mat: mel, frontOverhang: 0.75 });
    // Mini cabinets already drawn take the melamine-thickness settings (dowel size, toe) from the new products.
    (s.rooms || []).forEach(r => (r.cabinets || []).forEach(c => { const l = DOLL_LIB.find(x => x.id === c.libId); if (l) c.libParams = { ...(c.libParams || {}), ...clone(l.params) }; }));
    s.miniKit = 5;
  }
  // 0.64.298: Mini Shaker MDF fronts, tab and slot, magnets. Mini cabinets already drawn take the new settings.
  if (s.miniKit === 4) {
    const fn = (s.finishes || []).find(f => f.id === 'mini-fin'); if (fn) Object.assign(fn, { name: 'Mini cabinets (MDF fronts)', front: mdf });
    const dt = (s.doorTemplates || []).find(d => d.id === 'mini-door'); if (dt) Object.assign(dt, { name: 'Mini Shaker', door: 'mini-shaker', drawer: 'mini-shaker', falseFront: 'mini-shaker' });
    (s.rooms || []).forEach(r => (r.cabinets || []).forEach(c => { const l = DOLL_LIB.find(x => x.id === c.libId); if (l) c.libParams = { ...(c.libParams || {}), ...clone(l.params) }; }));
    if (s.libSet === 'doll' && Array.isArray(s.library)) s.library = s.library.filter(l => !/^mini-/.test(l.id)).concat(clone(DOLL_LIB));
    else if (s.libSets && Array.isArray(s.libSets.doll)) s.libSets.doll = s.libSets.doll.filter(l => !/^mini-/.test(l.id)).concat(clone(DOLL_LIB));
    s.miniKit = 5;
  }
  s.dollKit = 1;
  return s;
}

/* ---------- 0.64.298 (Ayden 2026-12-08): mini cabinets go together like a puzzle ----------
   "more like a puzzle and pop or lock into place rather than nailing and screwing"; glue and clamps if anything.
   Through tab and slot (p.miniTabs = room on each side of a tab, snug 0.008" so a box holds together dry):
   - the bottom, top and back sit between the sides and have tabs that go right through the sides, their ends just under
     flush with the outside (where the next cabinet or a pin-on end panel covers them),
   - the bottom's tabs go through closed slots (cut on a tool path with dog-bone corners), the top's drop into notches
     open at the side's top edge, the back's slide into notches open at its back edge (a wall cabinet's bottom sits at
     the side's bottom edge, so its notches open there),
   - every cut is right through the sheet or the outline, so the table's cut depth never changes the fit (Ayden's table
     isn't level: nothing may depend on depth).
   Only the two sides can still come straight apart; a snug fit holds them for a display, glue and two clamps for keeps. */
const MINI_TAB_W = 1.25, MINI_TAB_END = 1;
// Tab spans along a joint from a to b: one in the middle of a short joint, else one 1" in from each end (and a middle
// one over 12").
function miniTabSpans(a, b) {
  const L = b - a, w = MINI_TAB_W;
  if (L < 2 * w + 2 * MINI_TAB_END + 0.5) { const m = (a + b) / 2, h = Math.min(w, L / 2) / 2; return [[r3(m - h), r3(m + h)]]; }
  const out = [[a + MINI_TAB_END, a + MINI_TAB_END + w], [b - MINI_TAB_END - w, b - MINI_TAB_END]];
  if (L > 12) out.splice(1, 0, [(a + b - w) / 2, (a + b + w) / 2]);
  return out.map(([p, q]) => [r3(p), r3(q)]);
}
// A closed slot cut through the part on the outline bit's centre line, with a dog-bone at each corner so a square tab
// seats all the way. x0..x1 and y0..y1 are the slot's finished size in the part's own drawing.
function miniSlotPath(x0, x1, y0, y1, r, why) {
  const d = r3(r / Math.SQRT2), a = r3(x0 + r), b = r3(x1 - r), c = r3(y0 + r), e = r3(y1 - r);
  const pts = [[a, c], [x0 + d, y0 + d], [a, c], [b, c], [x1 - d, y0 + d], [b, c], [b, e], [x1 - d, y1 - d], [b, e], [a, e], [x0 + d, y1 - d], [a, e]]
    .map(([x, y]) => ({ x: r3(x), y: r3(y) }));
  return { type: 'path', pts, closed: true, pocket: false, through: true, depth: 0, bitR: r3(r), tool: typeof CNC_TOOLS !== 'undefined' ? CNC_TOOLS.cutter : '', face: 'inside', why };
}
// A round hole: cut through, or a pocket that deep, by whatever bit the CNC uses (the path is the hole's edge, bit inside).
function miniRoundHole(x, y, dia, depth, face, why) {
  const n = 24, R = dia / 2, pts = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push({ x: r3(x + R * Math.cos(a)), y: r3(y + R * Math.sin(a)) }); }
  return depth > 0 ? { type: 'path', pts, closed: true, pocket: true, depth: r3(depth), face, why, dia } : { type: 'path', pts, closed: true, pocket: false, side: 'right', through: true, depth: 0, face, why, dia };
}
// The reliefs round tab roots (2 bit radii past each tab), merged where two run into each other: [{ a, b, tabs }].
function miniReliefGroups(spans, r) {
  const G = [];
  spans.slice().sort((p, q) => p[0] - q[0]).forEach(([y0, y1]) => { const a = r3(y0 - 2 * r), b = r3(y1 + 2 * r), g = G[G.length - 1];
    if (g && a <= g.b + 0.05) { g.b = b; g.tabs.push([y0, y1]); } else G.push({ a, b, tabs: [[y0, y1]] }); });
  return G;
}
// Runs after the box is built. x: { t, tk, sh, D, H, backY, zIn0, zIn1, inW }.
function dollTabSlot(c, parts, x) {
  const p = x.p, clr = Math.max(0, +p.miniTabs || 0); if (!(+p.miniTabs > 0)) return;
  const mine = n => parts.find(q => q.cabId === c.id && q.name === n);
  const L = mine('Left side'), R = mine('Right side'), bot = mine('Bottom'), top = mine('Top'), back = mine('Back');
  if (!L || !R || L.outline || R.outline) return;
  const t = x.t, rr = typeof jtCutterR === 'function' ? jtCutterR() : 0.1975, rb = rr - 0.01;
  const tabLen = r3(L.T - 0.03125); // 1/32" under the outside face, so nothing stands proud of a side
  const sL = L.L, sW = L.W; // the side: x up from its bottom edge, y back from its front edge
  const z0 = x.sh || 0; // side x = cabinet height - z0
  const backY = x.backY;
  const panels = [];
  // Bottom and top: tabs along the depth in front of the back.
  const ySpan = miniTabSpans(0, backY);
  const slots = [], notchUp = [], notchDn = [], notchBack = [];
  if (bot) {
    const bz0 = x.zIn0 - t - z0, bz1 = x.zIn0 - z0;
    if (bz0 < 0.3) notchDn.push(...ySpan.map(s => ({ s, h: bz1 }))); // a wall cabinet's bottom is at the side's edge
    else ySpan.forEach(([y0, y1]) => slots.push(miniSlotPath(r3(bz0 - clr), r3(bz1 + clr), r3(y0 - clr), r3(y1 + clr), rb, 'tab slot (bottom)')));
    panels.push({ pt: bot, spans: ySpan });
  }
  // Fixed shelves (the pantry's): tabs through closed slots like the bottom.
  parts.filter(q => q.cabId === c.id && /^Fixed shelf \d+$/.test(q.name) && typeof q.jx === 'number' && !q.outline).forEach(q => {
    const sp = miniTabSpans(0, q.W), qz0 = q.jx - q.T / 2 - z0, qz1 = q.jx + q.T / 2 - z0;
    sp.forEach(([y0, y1]) => slots.push(miniSlotPath(r3(qz0 - clr), r3(qz1 + clr), r3(y0 - clr), r3(y1 + clr), rb, 'tab slot (shelf)')));
    panels.push({ pt: q, spans: sp });
  });
  if (top) { const tz0 = x.zIn1 - z0; notchUp.push(...ySpan.map(s => ({ s, h: r3(sL - tz0) }))); panels.push({ pt: top, spans: ySpan }); }
  // Back: tabs up its height into notches open at the sides' back edge.
  const zSpan = back ? miniTabSpans(x.zIn0 - z0, x.zIn1 - z0) : [];
  if (back) notchBack.push(...zSpan.map(s => ({ s, d: r3(sW - backY) })));
  // The sides' outline (designer points: x up the side, y from the front; tags name the edge each segment starts).
  const toe = (L.ops || []).find(o => o.type === 'notch' && o.why === 'toe kick');
  const P = [];
  if (toe) P.push([toe.w, 0, 'L1']); else P.push([0, 0, 'L1']);
  P.push([sL, 0, 'W2']);
  // Top notches, front to back: the notch's closed end bears on the top (exact), reliefs sideways for the round corners.
  notchUp.sort((a, b) => a.s[0] - b.s[0]).forEach(({ s: [y0, y1], h }) => { const Y0 = r3(y0 - clr), Y1 = r3(y1 + clr), X = r3(sL - h), Rx = r3(X + 2 * rr);
    P.push([sL, Y0, null], [Rx, Y0, null], [Rx, r3(Y0 - rr), null], [X, r3(Y0 - rr), null], [X, r3(Y1 + rr), null], [Rx, r3(Y1 + rr), null], [Rx, Y1, null], [sL, Y1, 'W2']); });
  P.push([sL, sW, 'L2']);
  // Back notches, top to bottom.
  notchBack.sort((a, b) => b.s[0] - a.s[0]).forEach(({ s: [z0b, z1b], d }) => { const X0 = r3(z0b - clr), X1 = r3(z1b + clr), Y = r3(sW - d), Ry = r3(Y + 2 * rr);
    P.push([X1, sW, null], [X1, Ry, null], [r3(X1 + rr), Ry, null], [r3(X1 + rr), Y, null], [r3(X0 - rr), Y, null], [r3(X0 - rr), Ry, null], [X0, Ry, null], [X0, sW, 'L2']); });
  P.push([0, sW, 'W1']);
  // Wall cabinet bottom notches, back to front.
  notchDn.sort((a, b) => b.s[0] - a.s[0]).forEach(({ s: [y0, y1], h }) => { const Y0 = r3(y0 - clr), Y1 = r3(y1 + clr), Rx = r3(h - 2 * rr);
    P.push([0, Y1, null], [Rx, Y1, null], [Rx, r3(Y1 + rr), null], [h, r3(Y1 + rr), null], [h, r3(Y0 - rr), null], [Rx, r3(Y0 - rr), null], [Rx, Y0, null], [0, Y0, 'W1']); });
  if (toe) P.push([0, toe.h, null], [toe.w, toe.h, 'L1']);
  [L, R].forEach(sp => {
    if (typeof jtSetOutline === 'function') jtSetOutline(sp, P.map(q => q.slice()));
    sp.ops = sp.ops.filter(o => !(o.type === 'notch' && o.why === 'toe kick')).concat(slots.map(o => ({ ...o, pts: o.pts.map(q => ({ ...q })) })));
    sp.note = [sp.note, 'Tab and slot: cut through, no depth'].filter(Boolean).join('. ');
  });
  // Bottom and top: tabs out of both ends (x along the width, y from the front). Back: tabs out of both long edges.
  const rootR = rr;
  panels.forEach(({ pt, spans }) => {
    const body = pt.L, Lw = r3(body + 2 * tabLen), W = pt.W, a = tabLen, b = r3(tabLen + body);
    pt.ops.forEach(o => ['x', 'x1', 'x2'].forEach(k => { if (typeof o[k] === 'number') o[k] = r3(o[k] + a); }));
    const G = miniReliefGroups(spans, rootR), Q = [[a, 0, 'L1'], [b, 0, 'W2']];
    G.forEach(g => { Q.push([b, g.a, null], [r3(b - rootR), g.a, null]); g.tabs.forEach(([y0, y1]) => Q.push([r3(b - rootR), y0, null], [Lw, y0, null], [Lw, y1, null], [r3(b - rootR), y1, null])); Q.push([r3(b - rootR), g.b, null], [b, g.b, 'W2']); });
    Q.push([b, W, 'L2'], [a, W, 'W1']);
    G.slice().reverse().forEach(g => { Q.push([a, g.b, null], [r3(a + rootR), g.b, null]); g.tabs.slice().reverse().forEach(([y0, y1]) => Q.push([r3(a + rootR), y1, null], [0, y1, null], [0, y0, null], [r3(a + rootR), y0, null])); Q.push([r3(a + rootR), g.a, null], [a, g.a, 'W1']); });
    pt.L = Lw; if (typeof jtSetOutline === 'function') jtSetOutline(pt, Q);
    pt.note = [pt.note, 'Length includes the tabs'].filter(Boolean).join('. ');
  });
  if (back) {
    // The back's x runs up from its bottom edge (at zIn0), y across its width from the left side.
    const body = back.W, Ww = r3(body + 2 * tabLen), Lb = back.L, a = tabLen, b = r3(tabLen + body);
    back.ops.forEach(o => ['y', 'y1', 'y2'].forEach(k => { if (typeof o[k] === 'number') o[k] = r3(o[k] + a); }));
    const sp = zSpan.map(([p, q]) => [r3(p - (x.zIn0 - z0)), r3(q - (x.zIn0 - z0))]);
    const G = miniReliefGroups(sp, rootR), Q = [[0, a, null]];
    G.forEach(g => { Q.push([g.a, a, null], [g.a, r3(a + rootR), null]); g.tabs.forEach(([x0, x1]) => Q.push([x0, r3(a + rootR), null], [x0, 0, null], [x1, 0, null], [x1, r3(a + rootR), null])); Q.push([g.b, r3(a + rootR), null], [g.b, a, null]); });
    Q.push([Lb, a, null], [Lb, b, null]);
    G.slice().reverse().forEach(g => { Q.push([g.b, b, null], [g.b, r3(b - rootR), null]); g.tabs.slice().reverse().forEach(([x0, x1]) => Q.push([x1, r3(b - rootR), null], [x1, Ww, null], [x0, Ww, null], [x0, r3(b - rootR), null])); Q.push([g.a, r3(b - rootR), null], [g.a, b, null]); });
    Q.push([0, b, null]);
    back.W = Ww; if (typeof jtSetOutline === 'function') jtSetOutline(back, Q);
    back.note = [back.note, 'Width includes the tabs'].filter(Boolean).join('. ');
  }
}
// Mini Shaker recesses: cut as pockets cleared by the 1/4" bit (Ayden 2026-12-08: "just have the 3/8s or the 1/4 bit
// shaker the inside"), so the CNC file has them (a plain recess is only cut by a door style's tool group).
const MINI_POCKET_BIT = '1_4SPDN';
function dollPockets(c, parts) {
  parts.filter(q => q.cabId === c.id && q.kind === 'door').forEach(q => {
    q.ops = q.ops.map(o => o.type !== 'pocket' || !(o.w > 0 && o.h > 0) ? o : { type: 'path', closed: true, pocket: true, depth: o.depth, face: o.face, tool: MINI_POCKET_BIT, why: o.why || 'panel recess',
      pts: [[o.x, o.y], [o.x + o.w, o.y], [o.x + o.w, o.y + o.h], [o.x, o.y + o.h]].map(([x, y]) => ({ x: r3(x), y: r3(y) })) });
  });
}
