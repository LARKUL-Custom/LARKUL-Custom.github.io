// Shop-built pieces that aren't cabinet boxes (Ayden 2026-11-18, from Bid Reader's notes, 0.57.0): a desk, a slatted wall
// panel, a curved privacy panel and a wall-hung ADA vanity top on Rakks brackets. Each is placed like a cabinet
// (c.made = kind, its settings in c.mp) and builds its own parts here, so the cut list, CNC file, 3D and elevation all
// see real parts. Visible faces are cut from the Finish material and hidden ones from the cabinet material (Ayden's
// rule: materials never come from a style). Laminate on a core is listed as square feet of laminate on the hardware
// list; the core layers are the cut parts.
'use strict';

// Long core pieces split into this many equal lengths, each fitting the sheet.
// 0.64.335: as long as the material's longest sheet allows (Materials › Sizes available), less 1".
function splitLen(L, m) { const max = typeof sheetMaxLen === 'function' ? sheetMaxLen(m) : Math.max(12, ((m && m.sheetL) || 97) - 1); const n = Math.max(1, Math.ceil(L / max - 1e-9)); return { n, len: r3(L / n) }; }
// Points of a quarter circle from angle a0 to a1 (degrees) about cx, cy.
function arcPts(cx, cy, r, a0, a1, seg = 12) {
  const out = []; for (let i = 0; i <= seg; i++) { const a = (a0 + (a1 - a0) * i / seg) * Math.PI / 180; out.push({ x: r3(cx + r * Math.cos(a)), y: r3(cy + r * Math.sin(a)) }); }
  return out;
}
// A sink's cutout (sinkCut in fixtures.js) as the tool path the CNC follows, on a part whose x runs along the wall from
// ax and whose y runs back from its front edge (D deep). The bit stays inside the line, so round corners keep their
// radius (a corner tighter than the bit comes out at the bit's radius). An apron sink's notch is open at the front edge.
function sinkCutPath(k, ax, D, why, mirror, L) {
  const tool = typeof peDefTool === 'function' ? peDefTool() : '3_8COMP', dia = r3(typeof peToolDia === 'function' ? peToolDia(tool) || 0.375 : 0.375), t = dia / 2;
  const X = x => r3(mirror ? L - (x - ax) : x - ax), Y = y => r3(Math.max(0, D - y));
  const pts = k.open ? apronNotchPts(k.x0 + t, k.y0 + t, k.x1 - t, k.y1, Math.max(0, k.r - t)) : roundRectPts(k.x0 + t, k.y0 + t, k.x1 - t, k.y1 - t, Math.max(0, k.r - t), k.oval);
  return { type: 'path', pts: pts.map(q => ({ x: X(q.x), y: Y(q.y) })), closed: !k.open, side: 'center', depth: 0, through: true, tool, dia, face: 'top', why, sink: true };
}
const LAM_SQFT = 'Laminate (HPL), sq ft';
const lamBom = (bom, sqin) => { if (sqin > 0) bom[LAM_SQFT] = r3((bom[LAM_SQFT] || 0) + Math.ceil(sqin / 144 * 10) / 10); };

/* ---------- The pieces ---------- */
const MADE = {
  // 4. A laminate desktop with an eased front edge, open knee space, and a support panel at each end that nothing holds up.
  desk: {
    name: 'Desk', cat: 'Base', w: 48, h: 30, d: 24, elev: 0, folder: 'Desks and Panels',
    mp: { layers: 1, ends: 'auto', apron: 0 }, price: { base: 150, perFt: 90 },
    fields: [['layers', 'Core layers under the laminate', 'int'], ['ends', 'Support panels', 'select', [['auto', 'Auto (where nothing holds it up)'], ['both', 'Both ends'], ['L', 'Left end'], ['R', 'Right end'], ['none', 'None (between cabinets)']]], ['apron', 'Modesty panel height (0 = none)', 'len']],
    build(c, mp, x) {
      const { part, cm, fm, bom, warn } = x, layers = Math.max(1, mp.layers | 0), topT = layers * cm.thick, H = c.h, D = c.d;
      const ends = madeEnds(c, mp.ends);
      // Ends with nothing beside them get a support panel; one against a wall gets a cleat.
      const panW = fm.thick, xs0 = ends.L === 'panel' ? panW : 0, xs1 = ends.R === 'panel' ? c.w - panW : c.w;
      for (let k = 0; k < layers; k++) {
        const s = splitLen(c.w, cm);
        const pt = part(`Desktop core${layers > 1 ? ' ' + (k + 1) : ''}`, cm, s.len, D, { kind: 'topbot', qty: s.n, ops: k === layers - 1 ? [{ type: 'edge', profile: 'eased', face: 'front', why: 'eased front edge' }] : [] });
        pt.pos = { x: 0, y: H - topT + k * cm.thick, z: 0, dx: c.w, dy: cm.thick, dz: D }; pt.look = 'finished';
        if (s.n > 1 && !k) warn.push(`The desktop is longer than a sheet, so its core comes in ${s.n} pieces. Stagger the seams.`);
      }
      lamBom(bom, c.w * D + c.w * topT + 2 * D * topT);
      ['L', 'R'].forEach(e => {
        const x0 = e === 'L' ? 0 : c.w - panW;
        if (ends[e] === 'panel') { const pt = part(`Support panel (${e})`, fm, r3(H - topT), r3(D - 1), { kind: 'applied' }); pt.pos = { x: x0, y: 0, z: 0, dx: panW, dy: H - topT, dz: D - 1 }; pt.fin = true; }
        if (ends[e] === 'wall') { const pt = part(`Wall cleat (${e})`, cm, r3(D - 2), 3, { kind: 'stretcher' }); pt.pos = { x: e === 'L' ? 0 : c.w - cm.thick, y: H - topT - 3, z: 0, dx: cm.thick, dy: 3, dz: D - 2 }; }
      });
      const bl = r3(xs1 - xs0), bs = splitLen(bl, cm), back = part('Back cleat', cm, bs.len, 3, { kind: 'stretcher', qty: bs.n }); back.pos = { x: xs0, y: H - topT - 3, z: 0, dx: bl, dy: 3, dz: cm.thick };
      if (+mp.apron > 0) { const pt = part('Modesty panel', fm, bl, r3(+mp.apron), { kind: 'applied' }); pt.pos = { x: xs0, y: H - topT - mp.apron, z: cm.thick, dx: bl, dy: +mp.apron, dz: fm.thick }; pt.fin = true; }
      const knee = H - topT - (+mp.apron || 0);
      if (knee < 27) warn.push(`Knee space is ${fmtLen(knee, 1)} high; ADA wants 27" at least.`);
    },
  },
  // 5. Slats wrapped in the finish (all four edges banded) on a finished backer, sized by width and height.
  slatwall: {
    name: 'Slat Wall Panel', cat: 'Wall', w: 48, h: 96, d: 1.5, elev: 0, folder: 'Desks and Panels',
    mp: { slatW: 3, gap: 1, dir: 'v', backer: 'on' }, price: { base: 0, perFt: 0, perSq: 28 },
    fields: [['style', 'Made as', 'select', [['slats', 'Separate slats'], ['one', 'One piece, V-grooves cut in']]], ['slatW', 'Slat width', 'len'], ['gap', 'Gap between slats', 'len'], ['dir', 'Slats run', 'select', [['v', 'Up and down'], ['h', 'Across']]], ['backer', 'Backer panel', 'select', [['on', 'Yes (finished, shows in the gaps)'], ['off', 'No (slats go on the wall)']]]],
    build(c, mp, x) {
      const { part, fm, warn } = x, sw = Math.max(0.5, +mp.slatW || 3), g0 = Math.max(0, +mp.gap || 0), vert = mp.dir !== 'h';
      const run = vert ? c.w : c.h, len = vert ? c.h : c.w;
      // 0.64.234 (Ayden 2026-12-04, Covered Bridge pantry: "the back panels are not exactly right, make it one piece"):
      // One piece is a single panel the full width and height with V-grooves cut in at the slat width (no gaps, no backer).
      if (mp.style === 'one') {
        const s1 = splitLen(len, fm), across = Math.max(1, Math.ceil(run / (((fm.sheetW || 49) < 49 ? fm.sheetW : 48)) - 1e-9)), pw = r3(run / across);
        const pt = part('Grooved panel', fm, s1.len, pw, { kind: 'applied', qty: across * s1.n }); pt.fin = true;
        pt.pos = { x: 0, y: 0, z: 0, dx: c.w, dy: c.h, dz: fm.thick };
        const ng = Math.max(0, Math.ceil(run / sw - 1e-9) - 1);
        pt.grooves = { every: sw, dir: vert ? 'v' : 'h', n: ng };
        if (across * s1.n > 1) warn.push(`The panel is bigger than a sheet: ${across * s1.n} pieces of ${fmtLen(pw, 1)} × ${fmtLen(s1.len, 1)}.`);
        x.note(`one piece, ${ng} V-grooves every ${fmtLen(sw, 1)}`);
        return;
      }
      const n = Math.max(1, Math.floor((run + g0) / (sw + g0) + 1e-9)), gap = n > 1 ? r3((run - n * sw) / (n - 1)) : 0;
      const bT = mp.backer === 'off' ? 0 : fm.thick;
      if (bT) {
        // A backer bigger than a sheet goes up in panels side by side.
        const across = Math.max(1, Math.ceil(c.w / (((fm.sheetW || 49) < 49 ? fm.sheetW : 48)) - 1e-9)), pw = r3(c.w / across), s = splitLen(c.h, fm);
        const pt = part('Slat wall backer', fm, s.len, pw, { kind: 'applied', qty: across * s.n }); pt.fin = true;
        pt.pos = { x: 0, y: 0, z: 0, dx: c.w, dy: c.h, dz: bT };
        if (across * s.n > 1) warn.push(`The backer is bigger than a sheet: ${across * s.n} panels of ${fmtLen(pw, 1)} × ${fmtLen(s.len, 1)}.`);
      }
      const s = splitLen(len, fm);
      if (s.n > 1) warn.push(`Slats are longer than a sheet, so each is in ${s.n} pieces.`);
      const band = (S.edgebands[0] || {}).id || '';
      const pt = part('Slat', fm, s.len, sw, { kind: 'filler', qty: n * s.n }); pt.fin = true;
      pt.band = { L1: band, L2: band, W1: band, W2: band }; pt.edges = edgeSummary('filler', pt.band);
      pt.pos3 = []; for (let i = 0; i < n; i++) { const a = r3(i * (sw + gap)); pt.pos3.push(vert ? { x: a, y: 0, z: bT, dx: sw, dy: c.h, dz: fm.thick } : { x: 0, y: a, z: bT, dx: c.w, dy: sw, dz: fm.thick }); }
      x.note(`${n} slats ${fmtLen(sw, 1)} wide, ${fmtLen(gap, 1)} apart`);
    },
  },
  // 6. A divider panel standing out from the wall with its top front corner rounded (12" in the Tech Center).
  privacy: {
    name: 'Curved Privacy Panel', cat: 'Base', w: 1, h: 18, d: 24, elev: 30, folder: 'Desks and Panels',
    mp: { radius: 12, corners: 'front' }, price: { base: 180, perFt: 0 },
    fields: [['radius', 'Corner radius', 'len'], ['corners', 'Rounded corners', 'select', [['front', 'Top front corner'], ['both', 'Both top corners (stands free)']]]],
    build(c, mp, x) {
      const { part, fm, warn } = x, L = c.d, W = c.h, r = Math.max(0, Math.min(+mp.radius || 0, L, W));
      if (r < (+mp.radius || 0) - 0.01) warn.push(`The radius is bigger than the panel; it is cut at ${fmtLen(r, 1)}.`);
      // Part outline: x along the panel from the wall end, y up from its bottom.
      let out = [{ x: 0, y: 0 }, { x: L, y: 0 }];
      out.push(...(r > 0 ? arcPts(L - r, W - r, r, 0, 90) : [{ x: L, y: W }]));
      if (mp.corners === 'both' && r > 0) out.push(...arcPts(r, W - r, r, 90, 180)); else out.push({ x: 0, y: W });
      out = out.filter((q, i) => !i || Math.hypot(q.x - out[i - 1].x, q.y - out[i - 1].y) > 1e-4);
      const pt = part('Privacy panel', fm, r3(L), r3(W), { kind: 'applied' }); pt.fin = true; pt.outline = out;
      pt.ext = { pts: out, thick: fm.thick };
    },
  },
  // 0.59.27 (Ayden 2026-11-19: "the bid reader keeps putting shelves without panels and keeps missing panels"): a finished panel
  // standing on its own, out from the wall, with no cabinet it belongs to. It holds up the open end of a stack of floating shelves
  // (a shelf gable), stands beside a fridge, or is any panel from a bid with no box beside it. Cut from the Finish material,
  // as wide as that sheet is thick. A panel beside a cabinet covers that cabinet's end, so the cabinet gets no automatic panel there.
  panel: {
    name: 'Support Panel', cat: 'Tall', w: 0.75, h: 84, d: 24.875, elev: 0, folder: 'Desks and Panels',
    mp: {}, price: { base: 0, perFt: 0 }, fields: [['build', 'Built as', 'select', [['', 'One panel (a sheet thick)'], ['wall', 'End wall, built up (Width = its thickness)']]]],
    build(c, mp, x) {
      // 0.64.594: an end wall is built up from two skins, edges and blocking (panelWallBuild).
      if (panelWallOf(c)) return panelWallBuild(c, x);
      // 0.61.3: an automatic end panel piece is cut and priced by its cabinet (panelPieces); here it is only drawn.
      // 0.63.22: drawn in the applied end panel door style (Settings › Cabinet and panels) on the face that shows.
      if (c.autoOf) { const o = allCabs().find(k => k.id === c.autoOf), pm = o && typeof panelFor === 'function' && mat(panelFor(o).mat); x.show({ name: 'End panel', mat: (pm || x.fm).id, fin: true, pos: { x: 0, y: 0, z: 0, dx: c.w, dy: c.h, dz: c.d }, look3: o && madePanelLook(o, c, [c.autoEnd], c.autoEnd) }); x.note('Cut and priced with its cabinet as an applied end panel. Move or resize it to make it your own'); return; }
      const look = madePanelLook(c, c, madePanelFaces(c));
      // 0.64.196 (Ayden 2026-12-03: "that scribe should be on every panel but it cant be seen ... or is pushed into the
      // wall"): a panel standing at the wall is cut with the panel fit's back scribe (1/2") on its back edge. It is not
      // drawn: the panel shows its own depth, the scribe is taken off on site against the wall.
      // 0.64.317: a panel along its wall has no back edge at the wall to scribe; its face is its width (panelFaceW).
      const along = madePanelAlong(c), fwP = panelFaceW(c);
      const sc = !along && (c.outset || 0) < 0.01 && typeof panelFor === 'function' ? Math.max(0, +panelFor(c).scribe || 0) : 0, cw = r3(fwP + sc);
      // 0.63.22: in a door style the shop doesn't make (not HDM, or a buyout style) the panel is ordered, not cut.
      const pds = typeof panelDoor === 'function' && panelDoor(c);
      if (pds && typeof panelBuys === 'function' && panelBuys(pds, x.fm.id)) {
        const ds = buyStyle(look ? look.ds : pds, c); x.buy({ cab: LBL[c.id] || c.name, cabId: c.id, name: 'Support panel', kind: 'applied', mat: x.fm.id, L: r3(c.h), W: cw, qty: 1, ds, buy: true });
        x.bom[`Support panel, ${ds.name} ${fmtLen(cw, 1)} × ${fmtLen(c.h, 1)} (buyout)`] = 1; x.note('Bought from the door maker in its door style');
        x.show({ name: 'Support panel', mat: x.fm.id, fin: true, pos: { x: 0, y: 0, z: 0, dx: c.w, dy: c.h, dz: c.d }, look3: look }); return;
      }
      // A routed style is cut into the panel's show face, like a cabinet's applied end panel (build.js).
      const ds = look && look.ds, fr = ds ? Math.max(+ds.stile || 0, +ds.rail || 0) : 0;
      // 0.63.35: with mid stiles or rails, one recess per panel field.
      const ops = look && fr > 0 ? look.faces.flatMap((e, i) => panelFieldPockets(ds, c.h, fwP, sc, +ds.pocketDepth || 0.25, i ? 'hidden' : 'show') || [{ type: 'pocket', x: fr, y: r3(fr + sc), w: r3(c.h - 2 * fr), h: r3(fwP - 2 * fr), depth: +ds.pocketDepth || 0.25, face: i ? 'hidden' : 'show', why: 'panel recess' }]) : [];
      const pt = x.part('Support panel', x.fm, r3(c.h), cw, { kind: 'applied', ops }); pt.fin = true;
      pt.pos = { x: 0, y: 0, z: 0, dx: c.w, dy: c.h, dz: c.d }; if (look) MADE_LOOK3.set(pt, look);
      const rl = shelfRailOf(c); if (rl) { const k = `Shelf gallery rail, ${rl[0].toLowerCase()} ${fmtLen(shelfRailGeo(c).len, 1)} with ${shelfRailGeo(c).xs.length} posts`; x.bom[k] = (x.bom[k] || 0) + 1; }
    },
  },
  // 0.61.0 (Ayden 2026-11-23: panel-ready fridge columns and dishwashers came in as cabinets): the panel fronts on a
  // panel-ready appliance, standing in front of it. mp.fr = the fronts [{ z (up from the bottom), h }], from Mozaik's
  // doors and drawer fronts on the product; none = one front the whole size. Cut from the Finish material and priced like
  // doors of the room's door style.
  apfront: {
    name: 'Appliance Panel Front', cat: 'Base', w: 24, h: 34.5, d: 0.75, elev: 0, folder: 'Desks and Panels',
    mp: { fr: [] }, price: { base: 0, perFt: 0 }, fields: [],
    build(c, mp, x) {
      const fr = apFronts(c, mp), fx = apFixt(c);
      fr.forEach((q, i) => {
        // 0.61.3 (Ayden 2026-11-23: "have them use the door styles"): each front is a door of the room's door style (shape
        // only); its material comes from the Finish, like every door (frontStyle applies withFinish).
        // 0.61.5: a front can be one of a pair (Mozaik's French-door fridge columns): x and w across the appliance.
        const fw = q.w, f = { type: 'door', x0: q.x, x1: q.x + fw, z0: q.z, z1: q.z + q.h, ...fMids(q) }, st = apStyle(c, f), ds = st.ds, dm = mat(ds.mat) || x.fm;
        const name = fr.length > 1 ? `Panel front ${i + 1}` : 'Panel front';
        if (ds.source === 'buyout') { x.bom[`${name}, ${ds.name} ${fmtLen(fw, 1)} × ${fmtLen(q.h, 1)} (buyout)`] = 1; x.note(`${name} is bought from the door maker`); }
        const ops = st.framed && cncFramed(ds) ? panelFieldPockets(ds, q.h, fw, 0, r3(+ds.pocketDepth || 0.25), 'front') || [{ type: 'pocket', x: r3(ds.rail), y: r3(ds.stile), w: r3(q.h - 2 * ds.rail), h: r3(fw - 2 * ds.stile), depth: r3(+ds.pocketDepth || 0.25), face: 'front', why: 'shaker field' }] : [];
        if (st.framed && !cncFramed(ds) && ds.source !== 'buyout') x.warn.push(`${name}: a ${ds.name} front is cut here as one panel; build it like the room's doors.`);
        if (ds.source !== 'buyout') { const pt = x.part(name, dm, r3(q.h), r3(fw), { kind: 'door', ops }); pt.fin = true; pt.front = true; pt.pos = { x: q.x, y: q.z, z: 0, dx: fw, dy: q.h, dz: c.d }; }
        const pull = apPull(c, fx, q, fr);
        if (pull) x.bom[pull.name] = (x.bom[pull.name] || 0) + 1;
        x.front({ f, ds, framed: st.framed, m: dm, pull });
      });
    },
  },
  // 0.61.7 (Ayden 2026-11-23, the Argil laundry: "the openings on the left and right are for the doors to slide in"):
  // pocket doors on their own, standing in front of an opening built from separate pieces (end panels, fillers, shelves).
  // The doors hinge at the outer edges; open, each swings to 90°, steps into the slot at its end (slotL / slotR wide,
  // measured in from that edge) and slides back (back = how deep the pocket is). Doors of the room's door style, cut from
  // the Finish like every door; a pocket door system per door and the room's pull on the hardware list.
  pocketdoors: {
    name: 'Pocket Doors', cat: 'Tall', w: 60, h: 96, d: 0.75, elev: 0, folder: 'Pocket Doors',
    mp: { n: 2, slotL: 4, slotR: 4, back: 30, front: 'auto' }, price: { base: 0, perFt: 0 },
    fields: [['front', 'Stands', 'select', [['auto', 'In front of what is behind it (auto)'], ['own', 'At the Outset I type']]], ['n', 'Doors', 'select', [[2, '2 (a pair)'], [1, '1 (hinged left)']]], ['slotL', 'Left pocket slot width', 'len'], ['slotR', 'Right pocket slot width', 'len'], ['back', 'Pocket depth (how far back they slide)', 'len'], ['sys', 'Pocket door system', 'select', Object.entries(POCKET_SYS).map(([k, v]) => [k, v.label])]],
    build(c, mp, x) {
      const n = +mp.n === 1 ? 1 : 2, g = 0.125, fw = r3((c.w - g * (n - 1)) / n), back = Math.max(1, +mp.back || 30);
      const pl = hwPick(cabSet(c, 'pull'), 'pull');
      for (let i = 0; i < n; i++) {
        const R = n === 2 && i === 1, x0 = R ? r3(c.w - fw) : 0, f = { type: 'door', x0, x1: r3(x0 + fw), z0: 0, z1: c.h, hinge: R ? 'R' : 'L' };
        const st = apStyle(c, f), ds = st.ds, dm = mat(ds.mat) || x.fm, name = n > 1 ? `Pocket door ${R ? 'right' : 'left'}` : 'Pocket door';
        if (ds.source === 'buyout') { x.bom[`${name}, ${ds.name} ${fmtLen(fw, 1)} × ${fmtLen(c.h, 1)} (buyout)`] = 1; x.note(`${name} is bought from the door maker`); }
        const ops = st.framed && cncFramed(ds) ? panelFieldPockets(ds, c.h, fw, 0, r3(+ds.pocketDepth || 0.25), 'front') || [{ type: 'pocket', x: r3(ds.rail), y: r3(ds.stile), w: r3(c.h - 2 * ds.rail), h: r3(fw - 2 * ds.stile), depth: r3(+ds.pocketDepth || 0.25), face: 'front', why: 'shaker field' }] : [];
        if (st.framed && !cncFramed(ds) && ds.source !== 'buyout') x.warn.push(`${name}: a ${ds.name} front is cut here as one panel; build it like the room's doors.`);
        if (ds.source !== 'buyout') { const pt = x.part(name, dm, r3(c.h), fw, { kind: 'door', ops }); pt.fin = true; pt.front = true; pt.pos = { x: x0, y: 0, z: 0, dx: fw, dy: c.h, dz: c.d }; }
        const sy = pocketSysOf(mp); if (!sy.perSet || !i) x.bom[sy.hw] = (x.bom[sy.hw] || 0) + 1;
        // The room's pull, upright near the edge the door opens from, at hand height.
        const len = pl ? Math.max(1, (pl.lengthMM || 128) * MM) : 5, zc = r3(Math.min(c.h - len / 2 - 2, Math.max(len / 2 + 2, 42 - c.elev)));
        const pull = pl ? { name: pl.name, vert: true, x: r3(R ? x0 + 2 : x0 + fw - 2), z: zc, len: r3(len), slim: true, hw: pl } : null;
        if (pull) x.bom[pull.name] = (x.bom[pull.name] || 0) + 1;
        // Where it goes open: its outside face (and pull) toward the end, its back riding by the inside of the slot.
        const slot = Math.max(fm0(dm) + 0.25, +(R ? mp.slotR : mp.slotL) || 4), ft = fm0(dm), cl = 0.0625, hx = R ? c.w : 0;
        const pocket = { dx: r3((R ? c.w - slot + cl + ft : slot - cl - ft) - hx), dz: -r3(Math.min(fw + ft + 0.25, back + ft)) };
        if (fw > back - 0.25) x.warn.push(`${name} is ${fmtLen(fw, 1)} wide but the pocket is ${fmtLen(back, 1)} deep, so it can't slide all the way in.`);
        x.front({ f, ds, framed: st.framed, m: dm, pull, pocket });
      }
      x.note(`${n} pocket door${n > 1 ? 's' : ''} ${fmtLen(fw, 1)} × ${fmtLen(c.h, 1)}, sliding ${fmtLen(back, 1)} back into ${n > 1 ? `slots ${fmtLen(+mp.slotL || 4, 1)} and ${fmtLen(+mp.slotR || 4, 1)} wide` : `a ${fmtLen(+mp.slotL || 4, 1)} slot`}`);
    },
  },
  // 3. A laminate top on 2 layers of 3/4" core with a front apron, hung on Rakks EHV brackets, no cabinet under it.
  // ADA: knee clearance under the apron 29" at least, the top 34" at most.
  adatop: {
    name: 'Wall-Hung ADA Vanity Top', cat: 'Base', w: 36, h: 4, d: 22, elev: 30, folder: 'Vanities',
    mp: { layers: 2, splash: 4, sink: 'sk-bath' }, price: { base: 120, perFt: 60 },
    fields: [['layers', 'Core layers under the laminate', 'int'], ['splash', 'Backsplash height (0 = none)', 'len'], ['sink', 'Sink cutout', 'select', () => [['', 'None'], ...FIXT_LIB.filter(f => f.kind === 'sink' && !f.apron).map(f => [f.id, `${f.name} (${fmtLen(f.w, 1)} × ${fmtLen(f.d, 1)})`])]]],
    build(c, mp, x) {
      const { part, cm, fm, bom, warn } = x, layers = Math.max(1, mp.layers | 0), topT = layers * cm.thick, D = c.d, H = c.h;
      const top = c.elev + H;
      if (top > 34.001) warn.push(`ADA: the top is at ${fmtLen(top, 1)}; it should be 34" at most.`);
      if (c.elev < 28.999) warn.push(`ADA: knee clearance under the apron is ${fmtLen(c.elev, 1)}; it should be 29" at least.`);
      const sk = mp.sink && fixtPreset(mp.sink);
      // The sink centred on the top, cut the same way as a sink placed on a countertop.
      const kk = sk ? sinkCut({ ...sk, lib: sk.id, off: (c.w - sk.w) / 2 }, { top: c.elev + H, depth: D, thick: topT }) : null;
      const cut = kk ? sinkCutPath(kk, 0, D, `${sk.name} cutout ${fmtLen(kk.w, 1)} × ${fmtLen(kk.d, 1)}${kk.oval ? ' oval' : kk.r ? ', ' + fmtLen(kk.r, 1) + ' corners' : ''} (check the sink template)`) : null;
      const cw = kk ? kk.w : 0, chh = kk ? kk.d : 0;
      if (cut && (cw > c.w - 4 || chh > D - 3)) warn.push('The sink cutout is too big for this top.');
      for (let k = 0; k < layers; k++) {
        const s = splitLen(c.w, cm);
        if (s.n > 1 && cut) warn.push('This top is longer than a sheet and has a sink; place the seam clear of the sink by hand.');
        const pt = part(`Top core${layers > 1 ? ' ' + (k + 1) : ''}`, cm, s.len, D, { kind: 'topbot', qty: s.n, ops: cut && s.n === 1 ? [{ ...cut }] : [] });
        pt.pos = { x: 0, y: H - topT + k * cm.thick, z: 0, dx: c.w, dy: cm.thick, dz: D }; pt.look = 'finished';
      }
      const apH = r3(H - topT);
      if (apH > 0.25) { const pt = part('Apron', cm, r3(c.w), apH, { kind: 'filler' }); pt.pos = { x: 0, y: 0, z: D - cm.thick, dx: c.w, dy: apH, dz: cm.thick }; pt.look = 'finished'; }
      const sp = +mp.splash || 0;
      if (sp > 0) { const pt = part('Backsplash core', cm, r3(c.w), r3(sp), { kind: 'filler' }); pt.pos = { x: 0, y: H, z: 0, dx: c.w, dy: sp, dz: cm.thick }; pt.look = 'finished'; }
      // Side splashes where the top meets a wall at the sink.
      const ends = madeEnds(c, 'auto');
      if (sp > 0 && sk) ['L', 'R'].forEach(e => { if (ends[e] !== 'wall') return; const pt = part(`Side splash (${e})`, cm, r3(D - cm.thick), r3(sp), { kind: 'filler' }); pt.pos = { x: e === 'L' ? 0 : c.w - cm.thick, y: H, z: cm.thick, dx: cm.thick, dy: sp, dz: D - cm.thick }; pt.look = 'finished'; });
      lamBom(bom, c.w * D + c.w * H + (sp > 0 ? c.w * (sp + cm.thick) : 0));
      // Rakks EHV vanity brackets, at most 32" apart (check Rakks' load table for the job).
      const n = Math.max(2, Math.ceil((c.w - 4) / 32 - 1e-9) + 1);
      bom[`Rakks EHV vanity bracket, ${fmtLen(Math.round(D - 1), 1)} deep`] = n;
      x.note(`${n} brackets, knee clearance ${fmtLen(c.elev, 1)}, top at ${fmtLen(top, 1)}`);
    },
  },
};
// 0.64.723 (Ayden 2026-12-28, Dayde's DXF units opened in an older Cabinet Designer as plain boxes with 16 box parts on
// the cut list): a piece whose kind this copy doesn't know (made in a newer Cabinet Designer) is never built as a plain
// cabinet. It cuts nothing, draws nothing and says to update.
const MADE_UNKNOWN = {
  name: 'Piece from a newer Cabinet Designer', cat: 'Base', w: 24, h: 34.5, d: 24, elev: 0, noLib: true, mp: {}, price: { base: 0, perFt: 0 }, fields: [],
  build(c, mp, x) { x.warn.push(`${c.name || 'This piece'} is a kind of piece ("${c.made}") this Cabinet Designer doesn't know: it was made in a newer version. Update Cabinet Designer to see it, cut it and price it. Nothing is drawn or cut for it here.`); },
};
const madeDef = c => (c && c.made && (Object.prototype.hasOwnProperty.call(MADE, c.made) ? MADE[c.made] : typeof c.made === 'string' ? MADE_UNKNOWN : null)) || null;
const madeMp = c => ({ ...(MADE[c.made] || {}).mp, ...(c.mp || {}) });
// What is at each end of a piece: another cabinet, a wall, or nothing. ends: 'auto' or the panel pick.
function madeEnds(c, pick) {
  const out = { L: 'panel', R: 'panel' };
  ['L', 'R'].forEach(e => {
    if (pick === 'none' || ((pick === 'L' || pick === 'R') && pick !== e)) { out[e] = 'none'; return; }
    if (pick !== 'auto') return;
    if (!c.wall || typeof nearestAt !== 'function') return;
    const n = inRoomOf(c, () => wall(c.wall) ? nearestAt(c, (e === 'L') === (c.side === 1) ? -1 : 1) : null);
    if (n && n.gap < 0.5) out[e] = n.kind === 'wall' ? 'wall' : 'none';
  });
  return out;
}
// 0.64.317 (Ayden 2026-12-09, Covered Bridge island back panel "sectioned with shaker panels ... the design and cost needs
// to reflect this"): a panel product can stand along its wall (an island's back or bar panel: long width, depth only its
// thickness) as well as out from it (an end panel: width = its thickness). One answer for which way it stands, used by the
// cut part, the style look (fields, mid stiles), the 3D, the elevation and the price, so a sectioned panel is drawn and
// priced by its real face whichever way it stands. A panel laid flat (a soffit: thin height) stays as it was.
function madePanelAlong(c) { return !!c && c.made === 'panel' && !c.autoOf && +c.d > 0 && +c.d <= 1.5 && +c.w > +c.d + 0.01 && +c.h > 1.5; }
function panelFaceW(c) { return madePanelAlong(c) ? +c.w : +c.d; }
// 0.64.594 (Ayden 2026-12-19: "make the island end walls, we call them walls since they are not just panels but are 3\"
// thick, make them have a shaker panel on the outward facing part that follows applied panel rules, these are common so make
// this a product"): a panel product can be built as an END WALL (mp.build 'wall'): its Width is its thickness (3" on the
// Island End Wall product), made of two skins cut from the Finish material, a front and back edge between them and blocking
// inside from the cabinet material. Each face that shows (madePanelFaces, the same answer a panel uses) is an applied panel
// of the job's end panel door style, so the split rules, the island mid stile, the 6" base bottom rail, shop-made vs
// bought (panelBuys) and its price all come from the applied panel rules; a face against a cabinet is a plain skin. Priced
// as built (panelWallPrice): each skin like a panel of its own, edges and blocking by their material, paint on both faces
// and both edges. A plain panel thicker than its sheet (Covered Bridge's 5" island posts) is still one sheet until it is
// switched to Built as: End wall.
function panelWallOf(c) { return !!c && c.made === 'panel' && !c.autoOf && (c.mp || {}).build === 'wall' && !madePanelAlong(c) && +c.w > 0 && +c.d > 0; }
const PANEL_WALL_T = 3, PANEL_WALL_BLOCK = 24;
function panelWallGeo(c, fm, cm) {
  const T = +c.w, t = Math.min(fm0(fm), T / 2), gap = r3(Math.max(0, T - 2 * t)), H = +c.h, D = +c.d;
  // Blocking at the top and bottom and at most 24" apart between, as deep as the inside between the edges.
  const n = gap >= 0.25 ? Math.max(2, Math.ceil(H / PANEL_WALL_BLOCK - 1e-9) + 1) : 0, bt = fm0(cm), bl = r3(Math.max(0, D - 2 * t));
  const ys = [...Array(n)].map((_, i) => r3(i * (H - bt) / (n - 1)));
  return { T, t, gap, H, D, n, bt, bl, ys };
}
function panelWallBuild(c, x) {
  const g = panelWallGeo(c, x.fm, x.cm), show = madePanelFaces(c).filter(e => e === 'L' || e === 'R');
  const w = c.wall && typeof wall === 'function' ? wall(c.wall) : null, isl = !!(w && (w.island || w.hidden));
  // The panel fit's back scribe, like a panel standing at a wall; an island end has no wall behind it.
  const sc = !isl && (c.outset || 0) < 0.01 && typeof panelFor === 'function' ? Math.max(0, +panelFor(c).scribe || 0) : 0, cw = r3(g.D + sc);
  const pds = typeof panelDoor === 'function' && panelDoor(c);
  ['L', 'R'].forEach(e => {
    const out = show.includes(e), look = out ? madePanelLook(c, c, [e]) : null, pos = { x: e === 'L' ? 0 : r3(g.T - g.t), y: 0, z: 0, dx: g.t, dy: g.H, dz: g.D };
    const name = out ? `End wall face (${e})` : `End wall inside skin (${e})`;
    if (out && pds && typeof panelBuys === 'function' && panelBuys(pds, x.fm.id)) {
      const ds = buyStyle(look ? look.ds : pds, c); x.buy({ cab: LBL[c.id] || c.name, cabId: c.id, name, kind: 'applied', mat: x.fm.id, L: r3(g.H), W: cw, qty: 1, ds, buy: true, wallFace: true });
      x.bom[`${name}, ${ds.name} ${fmtLen(cw, 1)} × ${fmtLen(g.H, 1)} (buyout)`] = 1;
      x.show({ name, mat: x.fm.id, fin: true, pos, look3: look }); return;
    }
    const ds = look && look.ds, fr = ds ? Math.max(+ds.stile || 0, +ds.rail || 0) : 0;
    const ops = look && fr > 0 ? panelFieldPockets(ds, g.H, g.D, sc, +ds.pocketDepth || 0.25, 'show') || [{ type: 'pocket', x: fr, y: r3(fr + sc), w: r3(g.H - 2 * fr), h: r3(g.D - 2 * fr), depth: +ds.pocketDepth || 0.25, face: 'show', why: 'panel recess' }] : [];
    const pt = x.part(name, x.fm, r3(g.H), cw, { kind: 'applied', ops }); pt.fin = true; pt.pos = pos; if (out) pt.wallFace = true; if (look) MADE_LOOK3.set(pt, look);
  });
  if (g.gap >= 0.25) {
    [['front', g.D - g.t], ['back', 0]].forEach(([k, z]) => { const pt = x.part(`End wall ${k} edge`, x.fm, r3(g.H), g.gap, { kind: 'filler' }); pt.fin = true; pt.pos = { x: g.t, y: 0, z: r3(z), dx: g.gap, dy: g.H, dz: g.t }; });
    if (g.bl > 0.25) { const pt = x.part('End wall blocking', x.cm, g.bl, g.gap, { kind: 'stretcher', qty: g.n }); pt.pos3 = g.ys.map(y => ({ x: g.t, y, z: g.t, dx: g.gap, dy: g.bt, dz: g.bl })); }
  } else if (g.T < 2 * g.t - 0.01) x.warn.push(`An end wall ${fmtLen(g.T, 1)} thick is thinner than its two skins; make it ${fmtLen(2 * g.t, 1)} or more.`);
  x.note(`End wall ${fmtLen(g.T, 1)} thick: two ${fmtLen(g.t, 1)} skins${g.gap >= 0.25 ? `, front and back edges and ${g.n} blocks inside` : ' glued face to face'}; applied panel face${show.length > 1 ? 's' : ''} (${pds ? pds.name : 'slab'}) on the ${show.map(e => e === 'L' ? 'left' : 'right').join(' and ')}`);
}
// The end wall's price as built (0.64.594): each skin priced like a panel of its own (a face in a framed style as a front of
// that style, a slab skin by its material plus the sheet's charge per panel), the edges and blocking by their material.
function panelWallPrice(c, ps) {
  const b = buildParts(c), cat = typeof panelCatOf === 'function' ? panelCatOf(c) : 'Base', dm = ps.doors && ps.doors.on ? gMark(ps, 'doors') : 0;
  let total = 0;
  b.parts.filter(q => q.cabId == null || q.cabId === c.id).forEach(q => {
    const m = mat(q.mat), lk = MADE_LOOK3.get(q);
    if (q.wallFace && lk && lk.framed && typeof priceFront === 'function') { total += priceFront(lk.ds, q.L * (+c.d || 0) / 144, ps, +c.d, q.L).total * dm; return; }
    if (m) total += q.L * q.W * (q.qty || 1) * matSqIn(m, ps, q.L, q.W);
    if (q.kind === 'applied') total += panelAdd(ps, cat);
  });
  (b.buyPanels || []).filter(q => q.wallFace).forEach(q => { total += priceFront(q.ds, q.L * (+c.d || 0) / 144, ps, +c.d, q.L).total * dm; });
  return r3(total);
}
// The painted area of an end wall: both faces and both edges, less a face bought finished.
function panelWallPaintSq(c) {
  const fm = mat(finishMat(c)) || mat(cabMatTOf(c).carcass), g = panelWallGeo(c, fm, fm), b = buildParts(c);
  const bought = (b.buyPanels || []).filter(q => q.wallFace).length;
  return { m: fm, sqIn: (2 - bought) * g.H * g.D + (g.gap >= 0.25 ? 2 * g.H * g.gap : 0) };
}
// The 3D look of a made part (kept off the part so cut lists and exports stay the same).
const MADE_LOOK3 = new WeakMap();
// 0.63.22: a panel product's look in the end panel door style: { ds, framed, faces } or null for a flat slab.
// src = whose setting it follows (an automatic piece follows its cabinet). faces = the ends that show ('L' = -x).
function madePanelLook(src, c, faces, end) {
  if (typeof panelLook !== 'function' || !faces || !faces.length) return null;
  const lk = panelLook(src, panelFaceW(c), c.h, null, end); return lk.framed ? { ...lk, faces } : null;
}
// A loose panel shows the face with nothing butted against it; the name says which end of a run it is (Mozaik's
// "Tall End Panel Left" faces left). Between two cabinets, or standing alone, both faces show.
function madePanelFaces(c) {
  // 0.64.317: a panel standing along its wall shows its front ('F'), or its back ('B') when cabinets stand against its front
  // (an island's back panel on the backs of the cabinets, seen from the seating side).
  if (madePanelAlong(c)) {
    const z1 = (+c.outset || 0) + (+c.d || 0), x0 = +c.off || 0, x1 = x0 + (+c.w || 0);
    const hid = (S.cabinets || []).some(k => k !== c && k.wall === c.wall && (k.side || 1) === (c.side || 1) && !k.autoOf && Math.abs((+k.outset || 0) - z1) < 0.3
      && Math.min(x1, (+k.off || 0) + (+k.w || 0)) - Math.max(x0, +k.off || 0) > 1 && (+k.elev || 0) < (+c.elev || 0) + (+c.h || 0));
    return [hid ? 'B' : 'F'];
  }
  const n = String(c.name || ''), named = /\bleft\b|\(l\)/i.test(n) ? ['L'] : /\bright\b|\(r\)/i.test(n) ? ['R'] : null;
  if (named) return named;
  let open = ['L', 'R'];
  try { if (c.wall && typeof nearestAt === 'function') open = inRoomOf(c, () => open.filter(e => { const b = nearestAt(c, e === 'L' ? -1 : 1); return !(b && b.gap < 0.05 && b.kind === 'cab'); })); } catch (_) {}
  return open.length ? open : ['L', 'R'];
}
function madeBuildParts(c) {
  const d = madeDef(c), mp = madeMp(c), lbl = LBL[c.id] || c.name, parts = [], bom = {}, warn = [], notes = [];
  const mt = cabMatTOf(c), cm = mat(mt.carcass) || S.materials[0], fm = mat(finishMat(c)) || cm, ptT = partTpl(cabSet(c, 'partT'));
  const part = (name, m, L, Wd, o = {}) => {
    const band = bandsFor(ptT, o.kind, m);
    const pt = { cab: lbl, cabId: c.id, name, kind: o.kind || '', mat: m.id, L: r3(L), W: r3(Wd), T: m.thick, qty: o.qty || 1, grain: !!m.grain, band, edges: edgeSummary(o.kind, band), ops: o.ops || [] };
    if (!(L > 0) || !(Wd > 0)) warn.push(`${name} has a zero or negative size. Check the sizes.`);
    parts.push(pt); return pt;
  };
  const panelFronts = [], show = [], buyPanels = [];
  const xo = { part, cm, fm, bom, warn, note: s => notes.push(s), front: o => panelFronts.push(o), show: o => show.push(o), buy: o => buyPanels.push(o) };
  d.build(c, mp, xo);
  if (c.addParts && c.addParts.length && typeof addedParts === 'function') addedParts(c, parts, warn, part, cm);
  // 0.64.287: bent to the Shape tab's outlines (hoodshape.js).
  if (c.shape && typeof madeShapeParts === 'function') madeShapeParts(c, parts);
  const removed = (c.partEdits && typeof applyPartEdits === 'function') ? applyPartEdits(c, parts, warn, ptT) : [];
  return { parts, bom, warn, fronts: [], panelFronts, show, buyPanels, inD: c.d, inW: c.w, removed, notes, hinge: xo.hinge || null, prints: xo.prints || [], buyPrice: xo.buyPrice || 0 };
}
// Sizes that follow the settings: a slat wall is as deep as its backer and slats, a privacy panel as wide as its board.
// A panel front's style: the room's door style for a door of that size (frontStyle: size rules, and the Finish material).
function apStyle(c, f) { return typeof frontStyle === 'function' ? frontStyle(c, f) : { ds: panelDoor(c), framed: false }; }
// 0.61.3: every appliance with Panel fronts on has one Appliance Panel Front standing in front of it, kept to its size and
// spot; one whose appliance is gone or has them off is taken out. Runs after every change (mutate).
function apFrontSync() {
  const lib = typeof libItem === 'function' && libItem('made-apfront');
  (S.rooms || []).forEach(r => {
    const fx = r.fixtures || [], keep = [];
    r.cabinets = r.cabinets.filter(c => {
      if (c.made !== 'apfront' || !c.fixt) return true;
      const f = fx.find(x => x.id === c.fixt); if (!f || !f.panels || keep.includes(f.id)) return false;
      keep.push(f.id); apFrontFit(c, f); return true;
    });
    if (!lib) return;
    fx.forEach(f => {
      if (!f.panels || !PANEL_KINDS.includes(f.kind) || keep.includes(f.id) || !f.wall) return;
      const c = newCab(S, lib, f.wall, f.side, f.off);
      Object.assign(c, { name: (f.name || 'Appliance') + ' panel front', fixt: f.id, mp: { fr: [], toe: f.kind === 'fridge' ? 0 : 4.5 } });
      apFrontFit(c, f); r.cabinets.push(c);
    });
  });
}
// 0.61.9 (Ayden 2026-11-23: "keeps saying there is no room for that here"): Pocket Doors stand in front of the pieces
// behind them (fillers, end panels, an open base): their outset follows the deepest piece they cover, along the wall and
// up and down. Runs after every change (mutate). Mode 'own' keeps the Outset typed in.
function pocketDoorsSync() {
  (S.cabinets || []).forEach(c => {
    if (c.made !== 'pocketdoors' || !c.wall || (c.mp || {}).front === 'own') return;
    let deep = null;
    S.cabinets.forEach(k => {
      if (k === c || k.made === 'pocketdoors' || k.wall !== c.wall || k.side !== c.side) return;
      if (Math.min(k.off + k.w, c.off + c.w) - Math.max(k.off, c.off) < 0.01 || !vOverlap(k, c)) return;
      const f = r3((k.outset || 0) + k.d); if (deep === null || f > deep) deep = f;
    });
    if (deep !== null && c.outset !== deep) c.outset = deep;
  });
}
function apFrontFit(c, f) {
  const toe = Math.max(0, +(c.mp || {}).toe || 0), fm = mat(typeof finishMat === 'function' ? finishMat(c) : '') || { thick: 0.75 };
  const want = { wall: f.wall, side: f.side, off: f.off, w: f.w, h: r3(Math.max(1, f.h - toe)), elev: r3((f.elev || 0) + toe), outset: r3((f.outset || 0) + f.d), d: r3(fm.thick) };
  // 0.64.196: beside frameless inset cabinets the panel stands back its own thickness, flush with their boxes.
  const ins = apInsetNb({ ...c, ...want }, c); if (ins.L || ins.R) want.outset = r3(want.outset - want.d);
  Object.keys(want).forEach(k => { if (c[k] !== want[k]) c[k] = want[k]; });
}
// 0.63.0 (Ayden 2026-11-24, Dishwasher (Double) panel: "cant actually edit the face"): once its face is edited in the
// cabinet editor (facesec.js) an Appliance Panel Front has rows like a cabinet, split into sections the same way; its
// panels are laid out from them edge to edge, 1/8" apart. Returns fronts like computeFronts'.
function apRowFronts(c) {
  const rows = c.rows || [], gap = 0.125, out = [], hs = secSizes(rows.map(r => r.h), c.h, gap);
  let z = c.h;
  rows.forEach((r, ri) => {
    const z1 = z, z0 = z - hs.sizes[ri]; z = z0 - gap;
    const cols = Array.isArray(r.cols) && r.cols.length > 1 ? r.cols : null;
    if (cols) return colFronts(c, { hingeSide: 'L' }, r, ri, cols, 0, c.w, z0, z1, gap, out);
    const type = r.type === 'drawer' ? 'drawer' : r.type === 'false' ? 'false' : 'door', n = type === 'door' ? Math.max(1, r.count | 0) : 1, fw = (c.w - gap * (n - 1)) / n;
    for (let i = 0; i < n; i++) out.push({ type, row: ri, idx: i, n, x0: i * (fw + gap), x1: i * (fw + gap) + fw, z0, z1, hinge: type === 'door' ? (n === 1 ? r.hinge || '' : i % 2 ? 'R' : 'L') : null, style: r.style || '', ...fMids(r) });
  });
  return out;
}
// The fronts of an Appliance Panel Front that fit on it, top first; none = one front the whole size.
// 0.63.27 (Ayden 2026-11-24, Argil fridge wall: "big gaps are on the outside of the fridge panels, we wouldnt do that,
// they would follow the regular 1/8 rule"): an appliance panel front's outside fronts reach toward the fronts beside it
// (over an end panel between them, up to 1 1/2") so the gap to them is the regular 1/8". Next to another panel front
// each takes half. Worked out on the fronts as drawn, so it follows whatever sits beside it.
function apFrontsRaw(c, mp = madeMp(c)) {
  if ((c.rows || []).length) return apRowFronts(c).map(f => ({ z: r3(f.z0), h: r3(f.z1 - f.z0), x: r3(f.x0), w: r3(f.x1 - f.x0), hinge: f.hinge || '', type: f.type === 'drawer' ? 'drawer' : 'door', ...(f.style ? { style: f.style } : {}), ...fMids(f) }));
  const fr = (Array.isArray(mp.fr) ? mp.fr : []).filter(q => +q.h > 0 && +q.z >= -0.01 && +q.z + +q.h <= c.h + 0.01);
  // 0.61.5: x and w across the front (a pair of doors); none = the whole width. hinge L/R when Mozaik says.
  // 0.62.4: jobs brought in before 0.61.5 have a pair as two fronts the same height with no x or w (both the whole
  // width, one over the other); they share the width side by side.
  const row = q => fr.filter(o => !(+o.w > 0) && Math.abs(+o.z - +q.z) < 0.5 && Math.abs(+o.h - +q.h) < 0.5);
  const one = q => {
    const mates = +q.w > 0 ? [] : row(q), k = mates.length > 1 ? mates.indexOf(q) : -1, ew = k >= 0 ? (c.w - 0.125 * (mates.length - 1)) / mates.length : 0;
    const x0 = k >= 0 ? k * (ew + 0.125) : Math.max(0, +q.x || 0), w = k >= 0 ? ew : +q.w > 0 ? Math.min(+q.w, c.w - x0) : c.w - x0;
    return { z: +q.z, h: +q.h, x: r3(x0), w: r3(w), hinge: q.hinge || '', type: q.type || 'door' };
  };
  // A single front with nothing saved has its hinge in mp.hinge (Rehinge, 0.62.4).
  return fr.length ? fr.map(one) : [{ z: 0, h: c.h, x: 0, w: c.w, hinge: mp.hinge || '', type: 'door' }];
}
function apFronts(c, mp = madeMp(c)) {
  const fr0 = apFrontsRaw(c, mp); if (!fr0.length || !c.wall || typeof S === 'undefined') return fr0;
  // 0.64.196: between frameless inset cabinets the panel sits inside the opening like their doors (apInsetFit).
  const ins = apInsetNb(c), fr = ins.L || ins.R ? apInsetFit(c, fr0, ins) : fr0;
  const ext = apEdgeExt(c, fr); if (ins.L) ext.L = 0; if (ins.R) ext.R = 0; if (!ext.L && !ext.R) return fr;
  const lo = Math.min(...fr.map(q => q.x)), hi = Math.max(...fr.map(q => q.x + q.w));
  return fr.map(q => {
    let x = q.x, w = q.w;
    if (ext.L && Math.abs(q.x - lo) < 0.01) { x = r3(x - ext.L); w = r3(w + ext.L); }
    if (ext.R && Math.abs(q.x + q.w - hi) < 0.01) w = r3(w + ext.R);
    return { ...q, x, w };
  });
}
// 0.64.196 (Ayden 2026-12-03, Covered Bridge: "need that frameless inset look and the around the dishwasher as well, not
// from the dishwasher but from the cabinet to the sides of it"): an appliance panel front with a frameless inset cabinet
// right beside it (viewer's left L / right R) is inset too: the cabinet's side is the frame, so the panel stops the inset
// reveal short of it, stops the reveal under the top, and stands back so its face is flush with the cabinets' boxes
// (apFrontFit). The panel itself has no frame of its own.
function apInsetNb(c, ref = c) {
  const out = { L: false, R: false }; if (!c || !c.wall || typeof insetOn !== 'function') return out;
  const r = (S.rooms || []).find(x => x.cabinets.includes(ref)), list = r ? r.cabinets : S.cabinets || [];
  const each = fn => r && typeof withRoom === 'function' ? withRoom(r, () => list.forEach(fn)) : list.forEach(fn);
  each(k => {
    if (k === c || k === ref || k.wall !== c.wall || k.side !== c.side || k.made || !vOverlap(k, c) || !insetOn(k)) return;
    const lo = Math.abs(k.off + k.w - c.off) < 0.06, hi = Math.abs(k.off - (c.off + c.w)) < 0.06;
    if (lo) out[c.side === -1 ? 'R' : 'L'] = true;
    if (hi) out[c.side === -1 ? 'L' : 'R'] = true;
  });
  return out;
}
function apInsetFit(c, fr, ins) {
  const rv = +((S.job && S.job.params) || {}).insetReveal || 0.09375, lo = Math.min(...fr.map(q => q.x)), hi = Math.max(...fr.map(q => q.x + q.w));
  const top = Math.max(...fr.map(q => q.z + q.h));
  return fr.map(q => {
    let { x, w, h } = q;
    if (ins.L && Math.abs(x - lo) < 0.01) { x = r3(x + rv); w = r3(w - rv); }
    if (ins.R && Math.abs(q.x + q.w - hi) < 0.01) w = r3(w - rv);
    if (Math.abs(q.z + q.h - top) < 0.01 && top > c.h - 0.01) h = r3(h - rv);
    return { ...q, x, w, h };
  });
}
// How far the outside fronts reach past their own reveal on the viewer's left (L) and right (R).
function apEdgeExt(c, fr) {
  const out = { L: 0, R: 0 }, G = 0.125, MAXR = 1.5, list = (S.cabinets || []).filter(k => k !== c && k.wall === c.wall && k.side === c.side && k.elev < c.elev + c.h - 1 && k.elev + k.h > c.elev + 1);
  // Viewer-left positions: along the wall on the front side, mirrored on the back.
  const vx = (k, x) => c.side === -1 ? -(k.off + k.w - x) : k.off + x;
  const lo = vx(c, Math.min(...fr.map(q => q.x))), hi = vx(c, Math.max(...fr.map(q => q.x + q.w)));
  const cL = c.side === -1 ? -(c.off + c.w) : c.off, cR = cL + c.w;
  const edges = k => {
    let f = [];
    try { f = k.made === 'apfront' ? apFrontsRaw(k).map(q => [q.x, q.x + q.w]) : (typeof computeFronts === 'function' ? computeFronts(k) : []).filter(q => q.type !== 'open').map(q => [q.x0, q.x1]); } catch (e) { f = []; }
    if (!f.length) return null;
    return [vx(k, Math.min(...f.map(q => q[0]))), vx(k, Math.max(...f.map(q => q[1])))];
  };
  // Nearest first on each side, so the closest thing that shows decides the gap.
  // 0.63.30: an end panel as deep as the doors (Mozaik's 24 7/8" tall end panels beside a fridge) is a neighbour like a
  // door, its own side the edge; only a panel set back behind the fronts is looked past.
  const flush = k => (+k.outset || 0) + k.d >= (+c.outset || 0) + 0.5;
  const done = { L: false, R: false };
  list.map(k => { const kL = k.side === -1 ? -(k.off + k.w) : k.off; return { k, kL, kR: kL + k.w }; })
    .sort((a, b) => Math.min(Math.abs(cL - a.kR), Math.abs(a.kL - cR)) - Math.min(Math.abs(cL - b.kR), Math.abs(b.kL - cR)))
    .forEach(({ k, kL, kR }) => {
      const thin = k.w < 1.01;
      if (thin && !flush(k)) return; // an end panel set back between: looked past
      const e = thin ? [kL, kR] : edges(k); if (!e) return;
      const half = k.made === 'apfront' ? 0.5 : 1;
      if (!done.L && kR <= cL + 0.01 && cL - kR <= MAXR) { done.L = true; const gap = lo - e[1]; if (gap > G + 0.01) out.L = r3((gap - G) * half); }
      if (!done.R && kL >= cR - 0.01 && kL - cR <= MAXR) { done.R = true; const gap = e[0] - hi; if (gap > G + 0.01) out.R = r3((gap - G) * half); }
    });
  return out;
}
const apFixt = c => c.fixt && typeof fixtList === 'function' ? fixtList().find(f => f.id === c.fixt) || (S.rooms || []).flatMap(r => r.fixtures || []).find(f => f.id === c.fixt) : null;
// 0.61.5 (Ayden 2026-11-23: "the fridge doors need tall handles in the center where you would pull the handle on a normal
// fridge"): a fridge's panel doors get an upright pull on the edge they open from: the meeting edges of a pair (French
// doors, in the middle), the side away from the hinge on a single door. A drawer front, a dishwasher or an under-counter
// fridge gets a pull across near its top. Returns { name, vert, x, z, len, hw } in the front's terms (x across from the
// appliance's left, z up), or null.
// 0.62.4 (Ayden 2026-11-24: "handles don't match on the fridge"): it is the room's own pull (the cabinets' door pull on
// a door, their drawer pull across a drawer front or dishwasher), drawn and placed like theirs, as Mozaik does. Only with
// no pull picked does it fall back to a plain appliance bar.
function apHw(c, drawer) {
  if (typeof hwPick !== 'function') return null;
  const dt = typeof doorTpl === 'function' ? doorTpl(cabSet(c, 'doorT')) : {};
  return hwPick(cabSet(c, 'pull') || (drawer ? dt.drawerPull : dt.pull), 'pull') || null;
}
function apPull(c, fx, q, fr) {
  const kind = fx ? fx.kind : 'fridge';
  if (kind === 'fridge' && q.type !== 'drawer' && q.h >= 20) {
    const hw = apHw(c, false), len = hw ? Math.max(hw.lengthMM * MM, 1) : q.h >= 48 ? 24 : q.h >= 30 ? 18 : 12;
    const dt = typeof doorTpl === 'function' ? doorTpl(cabSet(c, 'doorT')) : {}, inset = hw && +dt.pullFromEdge > 0 ? +dt.pullFromEdge : 2;
    const mate = fr.find(o => o !== q && Math.abs(o.z - q.z) < 0.5 && Math.abs(o.h - q.h) < 0.5);
    let side = q.hinge === 'R' ? 'L' : q.hinge === 'L' ? 'R' : '';
    if (mate) side = mate.x > q.x ? 'R' : 'L';
    if (!side) side = 'R';
    // 0.64.31: on a framed panel front the pull sits on the middle of its pull-side stile, like a cabinet door's.
    let edge = inset;
    try { const st = apStyle(c, { type: 'door', x0: q.x, x1: q.x + q.w, z0: q.z, z1: q.z + q.h, ...fMids(q) }), ds = st.ds; if (st.framed) { const sw = side === 'R' ? (+ds.sR > 0 ? +ds.sR : ds.stile) : (+ds.sL > 0 ? +ds.sL : ds.stile); if (sw > 0) edge = sw / 2; } } catch (_) {}
    const x = side === 'R' ? q.x + q.w - edge : q.x + edge;
    // The pull sits where a hand reaches it, 40" off the floor like a tall cabinet's: low on an upper door, high on a
    // lower one (as Mozaik draws them), at 40" on a full-height door.
    const mid = q.z + q.h / 2, reach = 40 - (c.elev || 0), zc = q.h > len + 6 ? Math.min(q.z + q.h - len / 2 - 3, Math.max(q.z + len / 2 + 3, reach)) : mid;
    return { name: hw ? hw.name : `Appliance pull ${len}" (fridge)`, vert: true, x: r3(x), z: r3(zc), len: r3(len), hw };
  }
  const hw = apHw(c, true), len = hw ? Math.max(hw.lengthMM * MM, 1) : q.w >= 24 ? 18 : 12;
  const dt = typeof doorTpl === 'function' ? doorTpl(cabSet(c, 'doorT')) : {}, dd = typeof drawerPullDown === 'function' ? drawerPullDown(c, null, dt) : +dt.drawerPullFromTop || 0, down = hw && dd > 0 ? dd : hw && q.h <= 12 ? q.h / 2 : Math.min(3, q.h / 4);
  // 0.64.192 (Ayden 2026-12-03, Covered Bridge: "handle in the center of the dishwasher"): a tall front with no pull height
  // set (a dishwasher panel) has its pull up top, 3" down, in line with the top drawer pulls beside it (a 6" top drawer),
  // not in the middle of the panel. Fronts 12" and under (drawer-like) keep it centred.
  return { name: hw ? hw.name : `Appliance pull ${len}"`, vert: false, x: r3(q.x + q.w / 2), z: r3(q.z + q.h - Math.min(down, q.h / 2)), len: r3(len), hw };
}
// A pull in 3D. The room's pull (p.hw) is drawn like the cabinets' pulls (pullColor, metal in the Realistic look);
// otherwise a plain bar on posts standing off the front face (at depth d).
function apPullMeshes(p, d, M, add, c) {
  if (p.hw) {
    const pm = pullMat3(typeof pullColor === 'function' ? pullColor(c, p.hw) : p.hw.finish || '#333333', p.hw), L = p.len, z = d + 0.55;
    add(pullMesh3(p.hw, !!p.vert, pm, p.x, p.z, z - 0.55));
    return;
  }
  const t = 0.75, off = 1.25, post = 0.5;
  if (p.vert) { add(box3(t, p.len, t, M, p.x, p.z, d + off + t / 2)); [-1, 1].forEach(s => add(box3(post, post, off, M, p.x, p.z + s * (p.len / 2 - 1), d + off / 2))); }
  else { add(box3(p.len, t, t, M, p.x, p.z, d + off + t / 2)); [-1, 1].forEach(s => add(box3(post, post, off, M, p.x + s * (p.len / 2 - 1), p.z, d + off / 2))); }
}
// The pull in the elevation, like a cabinet's (views2d.js).
function apPullSVG(p, ex, by) {
  const fill = p.hw ? esc(p.hw.finish || '#2f3236') : '#2f3236', px = ex + p.x, py = by - p.z;
  if (p.hw) return pullSVG(p.hw, px, py, !!p.vert, fill);
  const th = p.hw || p.slim ? 0.5 : 0.75;
  return p.vert ? `<rect class="ev-pull" style="fill:${fill}" x="${r3(px - th / 2)}" y="${r3(py - p.len / 2)}" width="${th}" height="${r3(p.len)}" rx="${th / 2}"/>`
    : `<rect class="ev-pull" style="fill:${fill}" x="${r3(px - p.len / 2)}" y="${r3(py - th / 2)}" width="${r3(p.len)}" height="${th}" rx="${th / 2}"/>`;
}
function madeSync(c) {
  const d = madeDef(c); if (!d) return;
  const mp = madeMp(c), cm = mat(cabMatTOf(c).carcass) || S.materials[0], fm = mat(finishMat(c)) || cm;
  if (c.made === 'slatwall') c.d = r3(mp.style === 'one' ? fm.thick : (mp.backer === 'off' ? 0 : fm.thick) + fm.thick);
  if (c.made === 'panel' && madePanelAlong(c)) c.d = r3(fm.thick);
  // 0.64.594: an end wall keeps its thickness (Width); switched to one from a plain panel it starts 3" thick.
  else if (c.made === 'panel' && mp.build === 'wall') { if (+c.w < 2 * fm.thick - 0.01) c.w = PANEL_WALL_T; }
  else if (c.made === 'privacy' || c.made === 'panel') c.w = r3(fm.thick);
  if (c.made === 'apfront') c.d = r3(fm.thick);
  // Pocket doors are as thick as the doors (the Finish).
  if (c.made === 'pocketdoors') c.d = r3(fm.thick);
  if (c.made === 'samplebox' && typeof sampleBoxSync === 'function') sampleBoxSync(c);
  if (c.made === 'samplestand' && typeof sampleStandSync === 'function') sampleStandSync(c);
  if (c.made === 'samplecarousel' && typeof sampleCarouselSync === 'function') sampleCarouselSync(c);
  if (c.made === 'samplecaddy' && typeof sampleCaddySync === 'function') sampleCaddySync(c);
}
const fm0 = m => (m && m.thick) || 0.75;
// Own price when the price sheet has none for the product: these aren't priced like cabinets.
// A support panel is priced like an applied slab end panel (0.59.21): its material by the square foot plus the sheet's charge
// per panel for its height (Edit prices › Shelves, drawers and parts › End panels).
function madePrice(c, ps) {
  const d = madeDef(c); if (!d) return null;
  // 0.64.439: a showpiece is priced from its own parts (showpieces.js).
  if (d.priceParts && ps && typeof showpiecePrice === 'function') return showpiecePrice(c, ps);
  if (c.made === 'apfront' && ps && typeof priceFront === 'function' && typeof panelDoor === 'function') {
    // 0.61.5: each front at its own width, plus its appliance pull at the price sheet's hardware price (if it has one).
    const fr = apFronts(c), fx = apFixt(c), hw = q => { const p = apPull(c, fx, q, fr); return p && ps.hardware && ps.hardware.on ? hwItemCost(ps, p.name) : 0; };
    // 0.64.114 (audit 2026-12-01): with the sheet's door markup and only when doors are priced, like every other door and panel.
    const dm = ps.doors && ps.doors.on ? gMark(ps, 'doors') : 0;
    return { own: true, base: r3(fr.reduce((t, q) => t + priceFront(apStyle(c, { type: 'door', x0: q.x, x1: q.x + q.w, z0: q.z, z1: q.z + q.h }).ds, q.w * q.h / 144, ps, q.w, q.h).total * dm + hw(q), 0)), perFt: 0 };
  }
  if (c.made === 'pocketdoors' && ps && typeof priceFront === 'function') {
    // 0.61.7: each door like a door of its style, plus the pocket systems and pulls at the sheet's hardware prices.
    const b = madeBuildParts(c), hwP = n => ps.hardware && ps.hardware.on ? hwItemCost(ps, n) : 0;
    const dm = ps.doors && ps.doors.on ? gMark(ps, 'doors') : 0;
    const doors = b.panelFronts.reduce((t, o) => { const w = o.f.x1 - o.f.x0, h = o.f.z1 - o.f.z0; return t + priceFront(o.ds, w * h / 144, ps, w, h).total * dm; }, 0);
    return { own: true, base: r3(doors + Object.entries(b.bom).reduce((t, [n, q]) => t + q * hwP(n), 0)), perFt: 0 };
  }
  if (c.made === 'panel' && c.autoOf) return { own: true, base: 0, perFt: 0 };
  if (c.made !== 'panel' || !ps || typeof matSqIn !== 'function') return { own: true, ...d.price };
  if (panelWallOf(c)) return { own: true, base: panelWallPrice(c, ps), perFt: 0 };
  // 0.63.22: in a framed end panel door style it is priced as a front of that style, like a cabinet's applied panel.
  const pds = typeof panelDoor === 'function' && panelDoor(c);
  if (pds && pds.type !== 'slab' && typeof priceFront === 'function') { const fwP = panelFaceW(c), sp = typeof panelLook === 'function' ? panelLook(c, fwP, c.h, pds).ds : pds, ds = panelBuys(pds, (mat(finishMat(c)) || {}).id) ? buyStyle(sp, c) : sp; return { own: true, base: r3(ps.doors && ps.doors.on ? priceFront(ds, c.h * fwP / 144, ps, fwP, c.h).total * gMark(ps, 'doors') : 0), perFt: 0 }; }
  const m = mat(finishMat(c)) || mat(cabMatTOf(c).carcass);
  // 0.64.179 (Ayden 2026-12-03: "dont lock prices i want them to work always"): a panel laid flat (a soffit or surround top:
  // long w, h only its thickness) was priced by its edge (h x d), so the job had to carry a typed balance line. The face is
  // the two biggest sizes of the three, whichever way the panel lies.
  // 0.64.390: one slab panel price for every hand-placed panel (slabPanelPrice, pricing.js).
  return { own: true, base: r3(slabPanelPrice(c, ps, m)), perFt: 0 };
}

/* ---------- Library ---------- */
// 0.61.0 (Ayden 2026-11-23: "an option to put down base panels and wall panels that arent automatic so i can change it"):
// a Base End Panel and a Wall End Panel, the same finished panel as the Support Panel at base and upper sizes. Placed by
// hand like a cabinet, so they can be moved, resized or deleted; the cabinet beside one gets no automatic panel there.
// 0.63.81 (Ayden 2026-11-26: "add panels to each cabinet type, like bases have base panels, wall cabinets have wall panels,
// same thing for talls"): each one sits in its own category's End Panels folder (Base, Wall, Tall Cabinets), and a Tall End
// Panel joins them at the default tall cabinet size.
// 0.63.89 (Ayden 2026-11-26: panels line up with the doors, "depth plus 7/8"): each one is its cabinet type's depth plus
// 7/8" (24 7/8", 12 7/8"); placed against a cabinet it takes that cabinet's depth plus 7/8 (panelFlushDepth in layout.js).
const MADE_PANEL_SIZES = [
  { id: 'made-panel-base', name: 'Base End Panel', cat: 'Base', h: 34.5, d: 24.875, elev: 0, group: 'base', folder: 'End Panels' },
  { id: 'made-panel-wall', name: 'Wall End Panel', cat: 'Wall', h: 30, d: 12.875, elev: 54, group: 'wall', folder: 'End Panels' },
  { id: 'made-panel-tall', name: 'Tall End Panel', cat: 'Tall', h: 90, d: 24.875, elev: 0, group: 'tall', folder: 'End Panels' },
  // 0.64.594: the island end wall, 3" thick with the applied panel on the face that shows.
  { id: 'made-panel-iwall', name: 'Island End Wall', cat: 'Base', w: PANEL_WALL_T, h: 34.5, d: 24.875, elev: 0, group: 'base', folder: 'End Panels', mp: { build: 'wall' } },
];
// Their depths before 0.63.89, moved once to the new ones unless changed by hand.
const MADE_PANEL_OLD_D = { 'made-panel': 24, 'made-panel-base': 24.75, 'made-panel-wall': 12.75, 'made-panel-tall': 24.75 };
function madeLibItems() {
  const item = (k, d, o = {}) => ({ id: 'made-' + k, name: d.name, cat: d.cat, w: d.w, h: d.h, d: d.d, elev: d.elev, rows: [], params: {},
    construction: { toeKick: false, top: 'full' }, made: k, mp: clone(d.mp), noTop: true, folder: d.folder, group: 'made', ...o });
  // 0.64.720: a piece made for one job (a DXF unit) isn't a library product.
  return [...Object.entries(MADE).filter(([, d]) => !d.noLib).map(([k, d]) => item(k, d)), ...MADE_PANEL_SIZES.map(o => item('panel', MADE.panel, o))];
}
function ensureMadeLib(s, lib) {
  const had = new Set(s.madeLibKeys || []);
  madeLibItems().forEach(l => { if (had.has(l.id)) return; had.add(l.id); if (!lib.some(x => x.id === l.id)) lib.push(l); });
  // 0.63.81: Base and Wall End Panels already in a library move once from Specialty › Desks and Panels to their own
  // category's End Panels folder, unless the product was given another classification or folder by hand.
  if (!had.has('-epcat')) {
    had.add('-epcat');
    MADE_PANEL_SIZES.forEach(o => { const l = lib.find(x => x.id === o.id); if (l && l.group === 'made' && (!l.folder || l.folder === 'Desks and Panels')) Object.assign(l, { group: o.group, folder: o.folder }); });
  }
  if (!had.has('-ep78')) {
    had.add('-ep78');
    const now = Object.fromEntries(madeLibItems().map(l => [l.id, l.d]));
    lib.forEach(l => { const o = MADE_PANEL_OLD_D[l.id]; if (o !== undefined && Math.abs((+l.d || 0) - o) < 0.001) l.d = now[l.id]; });
  }
  s.madeLibKeys = [...had];
}

/* ---------- Drawing ---------- */
// 0.64.190 (Ayden 2026-12-03, Covered Bridge ID-6.5 "WOOD SHELVES W/ BRASS RAILING"): a floating shelf can carry a gallery
// rail along its front (c.shelfRail = brass / copper / nickel / black): a 1/2" rod 3" over the shelf on a post every 24" or
// less, 1" in from the front and the ends. Drawn in 3D and the elevation, on the hardware list, priced per foot.
const SHELF_RAILS = { brass: ['Brass', '#b08d57'], copper: ['Copper', '#b87333'], nickel: ['Nickel', '#c4c4c0'], black: ['Black', '#2b2b2b'] };
const shelfRailOf = c => c && c.shelfRail && SHELF_RAILS[c.shelfRail] && typeof isShelfPiece === 'function' && isShelfPiece(c) ? SHELF_RAILS[c.shelfRail] : null;
function shelfRailGeo(c) {
  const len = Math.max(1, c.w - 2), n = Math.max(2, Math.ceil(len / 24) + 1), xs = [...Array(n)].map((_, i) => 1 + i * len / (n - 1));
  return { x0: 1, len, xs, rodZ: c.h + 3, z: Math.max(0.5, c.d - 1) };
}
// Boxes for one part: its pos, or one per slat (pos3).
const madeBoxes = q => q.pos3 || (q.pos ? [q.pos] : []);
function madeLook(c, q) { if (q.paint && typeof showPaint === 'function') return showPaint(q.paint); const m = mat(q.mat); return typeof texLook === 'function' ? texLook(m, q.fin || q.look === 'finished' ? 'finished' : 'inside', c) : m; }
function madeMeshes(c, opts = {}) {
  const grp = new THREE.Group(), b = buildParts(c);
  // Panel fronts draw as doors of their style (frame and recessed field), not as flat boxes.
  const pullM = flat3('#2f3236');
  (b.panelFronts || []).forEach(o => {
    const M = mat3(typeof texLook === 'function' ? texLook(o.m, 'finished', c) : o.m, opts);
    // A pocket door (0.61.7) turns on its outside front corner and slides into its pocket (moveFront in view3d.js).
    let into = grp;
    if (o.pocket) {
      const hx = o.f.hinge === 'R' ? o.f.x1 : o.f.x0, pz = c.d, pivot = new THREE.Group(), fg = new THREE.Group();
      pivot.position.set(hx, 0, pz); fg.position.set(-hx, 0, -pz); pivot.add(fg); grp.add(pivot); into = fg;
      pivot.userData.open = { kind: 'pocket', sign: o.f.hinge === 'R' ? 1 : -1, f: o.f, base: { x: hx, z: pz }, dx: o.pocket.dx, dz: o.pocket.dz };
    }
    doorMeshes(o.ds, o.framed, o.f, c.d, M, M, 0, m => into.add(m));
    if (o.pull && o.pull.slim && !o.pull.hw) into.add(box3(0.45, o.pull.len, 0.45, pullM, o.pull.x, o.pull.z, c.d + 0.55));
    else if (o.pull) apPullMeshes(o.pull, c.d, pullM, m => into.add(m), c);
  });
  // 0.64.209: parts on a lid (q.lid) turn open about the hinge line (b.hinge: y, z, deg) - the sample box chest.
  let lidG = null;
  // The lid opens with the Open button like a door (userData.open kind 'lid', moveFront in view3d.js), up to b.hinge.deg.
  if (b.hinge) { lidG = new THREE.Group(); lidG.position.set(0, b.hinge.y, b.hinge.z); lidG.userData.open = { kind: 'lid', max: (+b.hinge.deg || 0) * Math.PI / 180 }; grp.add(lidG); }
  [...b.parts, ...(b.show || [])].forEach(q => {
    if (q.front) return;
    // 0.64.439: printed parts (their own print model, or an outline while it is missing) and V-bit grooves (showpieces.js).
    if (typeof madeShow3 === 'function' && madeShow3(c, q, grp, opts)) return;
    // 0.64.720: a customer's DXF part drawn where it goes in a DXF unit (dxfunit.js).
    if (q.dxf && typeof dxfShow3 === 'function' && dxfShow3(c, q, grp, opts)) return;
    // 0.64.209: drawn-only pieces can be brass (q.metal), a plain color (q.col: felt, leather, labels) or a sample's look (q.smat).
    const M = q.metal ? (typeof R3 !== 'undefined' && R3 ? metal3 : flat3)(q.metal) : q.col ? flat3(q.col) : q.smat ? mat3(q.smat, opts) : mat3(madeLook(c, q), opts);
    // 0.64.215: flat shapes laid on a face (dovetail end grain): polys [{ face: 'x' | 'z', at, pts: [[along, up]...] }].
    if (q.polys) {
      // Drawn on both sides, in the part's own wood a shade darker (q.dim) so end grain reads against the face grain.
      const DM = M.clone(); DM.side = THREE.DoubleSide; if (q.dim && DM.color) DM.color.multiplyScalar(q.dim);
      const k = (M.userData && M.userData.texScale) || 24;
      q.polys.forEach(o => { const sg = new THREE.ShapeGeometry(new THREE.Shape(o.pts.map(v => new THREE.Vector2(v[0], v[1])))), uv = sg.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / k, uv.getY(i) / k * 4);
        const m = new THREE.Mesh(sg, DM);
        if (o.face === 'x') { m.rotation.y = -Math.PI / 2; m.position.x = o.at; } else m.position.z = o.at;
        m.receiveShadow = true; m.userData.part = q.name; grp.add(m); });
      return;
    }
    // 0.64.234: a one-piece slat wall draws its V-grooves as dark lines cut a hair into the face.
    // 0.64.238: a tongue and groove look already shows its grooves in the picture, so none are drawn on it.
    if (q.grooves && q.grooves.n > 0 && !/tongue.?and.?groove|t&g/i.test(JSON.stringify(c.tex || {}))) {
      const GM = flat3('#2b1d12');
      madeBoxes(q).forEach(p => { const g = q.grooves, fz = p.z + p.dz;
        for (let i = 1; i <= g.n; i++) { const a = i * g.every;
          if (g.dir === 'v' && a < p.dx - 0.05) grp.add(box3(0.125, p.dy, 0.1, GM, p.x + a, p.y + p.dy / 2, fz - 0.04, false, false));
          if (g.dir === 'h' && a < p.dy - 0.05) grp.add(box3(p.dx, 0.125, 0.1, GM, p.x + p.dx / 2, p.y + a, fz - 0.04, false, false)); } });
    }
    // 0.64.220: shaped boards cut from a profile (q.ext3: [{ x, thick, pts: [[along the depth, up]...] }]), e.g. stand sides.
    if (q.ext3) {
      const k = (M.userData && M.userData.texScale) || 24;
      q.ext3.forEach(o => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(o.pts.map(v => new THREE.Vector2(v[0], v[1]))), { depth: o.thick, bevelEnabled: false, curveSegments: 8 }), uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / k, uv.getY(i) / k);
        const m = new THREE.Mesh(g, M); m.rotation.y = -Math.PI / 2; m.position.x = o.x + o.thick; m.castShadow = m.receiveShadow = true; m.userData.part = q.name; grp.add(m); });
      return;
    }
    if (q.cyl || (q.lid && lidG) || madeBoxes(q).some(p => p.hole || p.rx || p.ry)) {
      const into = q.lid && lidG ? lidG : grp, oy = into === lidG ? b.hinge.y : 0, oz = into === lidG ? b.hinge.z : 0;
      madeBoxes(q).forEach(p => {
        let m;
        if (q.cyl) { const len = q.cyl === 'x' ? p.dx : q.cyl === 'z' ? p.dz : p.dy, r = (q.cyl === 'y' ? p.dx : p.dy) / 2;
          m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 28), M); m.castShadow = m.receiveShadow = true;
          if (q.cyl === 'x') m.rotation.z = Math.PI / 2; if (q.cyl === 'z') m.rotation.x = Math.PI / 2;
          m.position.set(p.x + p.dx / 2, p.y + p.dy / 2 - oy, p.z + p.dz / 2 - oz);
        } else if (p.hole) {
          // A board facing the front with a round-ended slot through it (a finger pull): p.hole = { x, y, w, h } from its lower left.
          const h = p.hole, r = Math.min(h.h / 2, h.w / 2), sh = new THREE.Shape([[0, 0], [p.dx, 0], [p.dx, p.dy], [0, p.dy]].map(v => new THREE.Vector2(...v)));
          const hp = new THREE.Path(); hp.moveTo(h.x + r, h.y); hp.lineTo(h.x + h.w - r, h.y); hp.absarc(h.x + h.w - r, h.y + r, r, -Math.PI / 2, Math.PI / 2, false);
          hp.lineTo(h.x + r, h.y + h.h); hp.absarc(h.x + r, h.y + r, r, Math.PI / 2, Math.PI * 1.5, false); sh.holes.push(hp);
          const g = new THREE.ExtrudeGeometry(sh, { depth: p.dz, bevelEnabled: false, curveSegments: 12 }), k = (M.userData && M.userData.texScale) || 24, uv = g.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / k, uv.getY(i) / k);
          m = new THREE.Mesh(g, M); m.castShadow = m.receiveShadow = true; m.position.set(p.x, p.y - oy, p.z - oz);
        } else if (p.ry) {
          // 0.64.224: a box turned p.ry degrees about its own center, round the up axis (carousel samples and labels).
          m = box3(p.dx, p.dy, p.dz, M, p.x + p.dx / 2, p.y + p.dy / 2 - oy, p.z + p.dz / 2 - oz); m.rotation.y = p.ry * Math.PI / 180;
        } else if (p.rx) {
          // 0.64.220: a board leaned back p.rx degrees about its bottom front edge (stand backrests, leaning samples).
          const piv = new THREE.Group(); piv.position.set(0, p.y - oy, p.z + p.dz - oz); piv.rotation.x = -p.rx * Math.PI / 180;
          piv.add(box3(p.dx, p.dy, p.dz, M, p.x + p.dx / 2, p.dy / 2, -p.dz / 2)); m = piv;
        } else m = box3(p.dx, p.dy, p.dz, M, p.x + p.dx / 2, p.y + p.dy / 2 - oy, p.z + p.dz / 2 - oz);
        m.traverse(k => { k.userData.part = q.name; if (k.isMesh) k.castShadow = k.receiveShadow = true; }); into.add(m);
      });
      return;
    }
    if (q.ext) {
      // A shaped panel: its outline in the panel's own plane (along the depth, up), cut to its thickness across the width.
      const sh = new THREE.Shape(q.ext.pts.map(p => new THREE.Vector2(p.x, p.y)));
      const g = new THREE.ExtrudeGeometry(sh, { depth: q.ext.thick, bevelEnabled: false, curveSegments: 1 });
      const mesh = new THREE.Mesh(g, M); mesh.rotation.y = -Math.PI / 2; mesh.position.set(q.ext.thick, 0, 0);
      if (!R3) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), edgeMat3()));
      mesh.userData.part = q.name; grp.add(mesh); return;
    }
    // 0.63.22: a panel in a framed door style shows its frame and field on the face(s) that show.
    const lk = q.look3 || MADE_LOOK3.get(q); if (lk && q.pos && typeof endPanel3 === 'function') {
      const p = q.pos, add = o => { o.traverse(k => { k.userData.part = q.name; }); grp.add(o); };
      if (lk.faces[0] === 'F' || lk.faces[0] === 'B') endPanel3(add, lk, lk.faces[0], p.x, p.y, p.dy, p.z, p.dx, p.dz, M);
      else if (lk.faces.length > 1) { lk.faces.forEach(e => endPanel3(add, lk, e, p.x + p.dx / 2, p.y, p.dy, p.z, p.dz, p.dx / 2, M)); }
      else endPanel3(add, lk, lk.faces[0], lk.faces[0] === 'L' ? p.x + p.dx : p.x, p.y, p.dy, p.z, p.dz, p.dx, M);
      return;
    }
    // 0.64.441 RULE: a floating shelf's boards show their grain the long way (horizontal) unless the shelf is set the short way.
    const shelfG = typeof isShelfPiece === 'function' && isShelfPiece(c) && typeof grainLong3 === 'function' && !q.metal && !q.col;
    madeBoxes(q).forEach(p => { const m = box3(p.dx, p.dy, p.dz, shelfG ? grainLong3(M, p.dx, p.dz, c.grain === 'short') : M, p.x + p.dx / 2, p.y + p.dy / 2, p.z + p.dz / 2); m.userData.part = q.name; grp.add(m); });
  });
  const rl = shelfRailOf(c);
  if (rl) {
    const g = shelfRailGeo(c), RM = (typeof R3 !== 'undefined' && R3 ? metal3 : flat3)(rl[1]);
    const rod = box3(g.len, 0.5, 0.5, RM, g.x0 + g.len / 2, g.rodZ, g.z, false); rod.userData.part = 'Shelf rail'; grp.add(rod);
    g.xs.forEach(x => { const m = box3(0.375, 3, 0.375, RM, x, c.h + 1.5, g.z, false); m.userData.part = 'Shelf rail post'; grp.add(m); });
  }
  grp.traverse(o => { o.userData.cabId = c.id; });
  if ((c.made === 'pocketdoors' || lidG) && typeof applyOpen === 'function') applyOpen(grp, openT[c.id] || 0);
  return grp;
}
// Elevation: each part's face as seen from the front, back to front.
function madeFrontSVG(c, ex, by, opts = {}) {
  const b = buildParts(c), mats = [], faces = [];
  (b.panelFronts || []).forEach(o => {
    const m = typeof texLook === 'function' ? texLook(o.m, 'finished', c) : o.m, { f, ds } = o, fw = f.x1 - f.x0, fh = f.z1 - f.z0;
    let svg = `<rect ${fillFor(m, 'ev-box')} x="${r3(ex + f.x0)}" y="${r3(by - f.z1)}" width="${r3(fw)}" height="${r3(fh)}"/>`;
    // 0.64.190: one field per opening, so mid rails and stiles show (Covered Bridge fridge and pantry door pairs).
    if (o.framed) svg += (typeof doorLayout === 'function' ? doorLayout(ds, fw, fh, true).fields : [{ x0: ds.stile, z0: ds.rail, x1: fw - ds.stile, z1: fh - ds.rail }])
      .map(q => `<rect class="ev-inner nss" fill="none" x="${r3(ex + f.x0 + q.x0)}" y="${r3(by - f.z0 - q.z1)}" width="${r3(Math.max(0, q.x1 - q.x0))}" height="${r3(Math.max(0, q.z1 - q.z0))}"/>`).join('');
    // 0.64.75: a Shaker bevel panel shows its bevel inside the frame.
    if (o.framed && typeof bevelSVG === 'function') svg += bevelSVG(ds, ex + f.x0 + ds.stile, by - f.z1 + ds.rail, Math.max(0, fw - 2 * ds.stile), Math.max(0, fh - 2 * ds.rail));
    // 0.61.5: the appliance pull.
    const p = o.pull; if (p) svg += apPullSVG(p, ex, by);
    faces.push({ z: c.d + 1, m, svg });
  });
  [...b.parts, ...(b.show || [])].forEach(q => {
    if (q.front) return;
    if (typeof madeShowSVG === 'function' && madeShowSVG(c, q, ex, by, faces)) return;
    if (q.dxf && typeof dxfShowSVG === 'function' && dxfShowSVG(c, q, ex, by, faces)) return;
    const m = madeLook(c, q);
    // 0.64.317: a panel standing along its wall in a framed style shows its frame and fields (mid stiles too) face on.
    const lk = q.pos && (q.look3 || MADE_LOOK3.get(q));
    if (lk && lk.framed && lk.faces[0] === 'F') {
      const ds = lk.ds, p = q.pos, fw = p.dx, fh = p.dy, x0 = ex + p.x;
      let svg = `<rect ${fillFor(m, 'ev-box')} x="${r3(x0)}" y="${r3(by - p.y - fh)}" width="${r3(fw)}" height="${r3(fh)}"/>`;
      const lay = typeof doorLayout === 'function' ? doorLayout(ds, fw, fh, true) : null;
      (lay ? lay.fields : [{ x0: ds.stile, z0: ds.rail, x1: fw - ds.stile, z1: fh - ds.rail }]).forEach(f => {
        svg += `<rect class="ev-inner nss" fill="none" x="${r3(x0 + f.x0)}" y="${r3(by - p.y - f.z1)}" width="${r3(Math.max(0, f.x1 - f.x0))}" height="${r3(Math.max(0, f.z1 - f.z0))}"/>`;
        if (typeof bevelSVG === 'function') svg += bevelSVG(ds, x0 + f.x0, by - p.y - f.z1, Math.max(0, f.x1 - f.x0), Math.max(0, f.z1 - f.z0));
      });
      faces.push({ z: p.z + p.dz, m, svg }); return;
    }
    if (q.ext) { faces.push({ z: 0, m, svg: `<rect ${fillFor(m, 'ev-box')} x="${r3(ex)}" y="${r3(by - Math.max(...q.ext.pts.map(p => p.y)))}" width="${r3(q.ext.thick)}" height="${r3(Math.max(...q.ext.pts.map(p => p.y)))}"/>` }); return; }
    if (q.ext3) { q.ext3.forEach(o => { const ys = o.pts.map(v => v[1]), y1 = Math.max(...ys); faces.push({ z: 1e-3, m, svg: `<rect ${fillFor(m, 'ev-box')} x="${r3(ex + o.x)}" y="${r3(by - y1)}" width="${r3(o.thick)}" height="${r3(y1 - Math.min(...ys))}"/>` }); }); return; }
    if (q.metal || q.col || q.smat) { const col = q.metal || q.col || q.smat.color; madeBoxes(q).forEach(p => faces.push({ z: p.z + p.dz, m: null, svg: `<rect class="ev-box nss" style="fill:${col}" x="${r3(ex + p.x)}" y="${r3(by - p.y - p.dy)}" width="${r3(p.dx)}" height="${r3(p.dy)}"/>` })); return; }
    // 0.64.287: on the Face tab each part opens in the part editor; a bent product shows each piece's bent face.
    const pk = opts.pick ? [`<g data-act="pe-open-name" data-id="${esc(q.name)}" class="hood-pk"><title>${esc(q.name)}</title>`, '</g>'] : ['', ''];
    madeBoxes(q).forEach(p => { const bf = c.shape && typeof madeShapeFace === 'function' ? madeShapeFace(c, p) : null;
      faces.push({ z: p.z + p.dz, m, svg: pk[0] + (bf ? `<polygon ${fillFor(m, 'ev-box')} points="${bf.map(a => `${r3(ex + a[0])},${r3(by - a[1])}`).join(' ')}"/>` : `<rect ${fillFor(m, 'ev-box')} x="${r3(ex + p.x)}" y="${r3(by - p.y - p.dy)}" width="${r3(p.dx)}" height="${r3(p.dy)}"/>`) + pk[1] }); });
  });
  const rl = shelfRailOf(c);
  if (rl) { const g = shelfRailGeo(c), st = `style="fill:${rl[1]};stroke:#333;stroke-width:0.05"`; faces.push({ z: 1e3, m: null, svg: `<rect class="nss" ${st} x="${r3(ex + g.x0)}" y="${r3(by - g.rodZ - 0.25)}" width="${r3(g.len)}" height="0.5"/>` + g.xs.map(x => `<rect class="nss" ${st} x="${r3(ex + x - 0.19)}" y="${r3(by - c.h - 3)}" width="0.375" height="3"/>`).join('') }); }
  faces.sort((a, b2) => a.z - b2.z);
  const s = faces.map(f => { mats.push(f.m && f.m.id); return f.svg; }).join('');
  return opts.withDefs ? { svg: s, mats } : s;
}

/* ---------- Size tab ---------- */
function madeBox(c) {
  const d = madeDef(c); if (!d) return '';
  const mp = madeMp(c), R = 'cabmp:' + c.id, notes = (buildParts(c).notes || []);
  const f = ([k, label, type, op]) => type === 'select' ? fld(label, R, k, mp[k] ?? '', 'select', { options: (typeof op === 'function' ? op() : op).map(([v, l]) => ({ v, l })) }) : fld(label, R, k, mp[k] ?? '', type);
  // 0.64.594: a panel says what it is built as (one sheet or an end wall).
  const pnote = c.made !== 'panel' ? '' : panelWallOf(c) ? `<div class="note">An end wall built up from two skins of the Finish material, with edges and blocking inside. Width is its thickness, depth how far it comes out. The face that shows is an applied panel in the job's end panel door style.</div>` : `<div class="note">A finished panel standing on its own, cut from the Finish material. Size it on the Size tab: width is its thickness, depth how far it comes out from the wall.</div>`;
  return `<div class="psec box">${secHead('sliders', d.name, 'violet')}${d.fields.length ? `<div class="grid2">${d.fields.map(f).join('')}</div>${pnote}` : `<div class="note">A finished panel standing on its own, cut from the Finish material. Size it on the Size tab: width is its thickness, depth how far it comes out from the wall.</div>`}${notes.length ? `<div class="note">${esc(notes.join('. '))}.</div>` : ''}</div>`;
}

/* ---------- Countertops built in the shop (13) ---------- */
// A countertop style with core layers (tpl.layers > 0) is laminate glued on that many layers of core (the cabinet
// material unless the style names one), so its layers, backsplash and side splashes are cut parts. Sinks on the run
// get a cutout through every layer. The edge profile goes on the top layer's front edge.
const TOP_EDGES = [['square', 'Square'], ['halfbull', 'Half bullnose'], ['bullnose', 'Full bullnose'], ['eased', 'Eased'], ['bevel', 'Bevel'], ['ogee', 'Ogee'], ['postform', 'Post-form'], ['live', 'Live edge']];
const shopTop = tpl => !!tpl && ((+tpl.layers | 0) > 0 || !!tpl.strips);
function topCoreParts() {
  const out = [], runs = countertopRuns().filter(r => r.on && shopTop(r.tpl) && (typeof topShopMade !== 'function' || topShopMade(r.tpl)));   // 0.64.588: only when the shop is its maker
  const room = curRoom(), cm0 = mat(cabMatT(roomSet('cabMatT')).carcass) || S.materials[0];
  runs.forEach((r, i) => {
    const t = r.tpl, cm = mat(t.core) || cm0, layers = t.layers | 0, lbl = `Top ${i + 1}`, ptT = partTpl(roomSet('partT'));
    const part = (name, L, W, o = {}) => { const band = partBands(ptT, o.kind || 'topbot'); const p = { cab: lbl, cabId: 'top:' + room.id + ':' + r.key, name, kind: o.kind || 'topbot', mat: cm.id, L: r3(L), W: r3(W), T: cm.thick, qty: o.qty || 1, grain: !!cm.grain, band, edges: edgeSummary(o.kind || 'topbot', band), ops: o.ops || [], top: true }; if (o.note) p.note = o.note; out.push(p); return p; };
    // Every sink on the run, cut like it shows in the plan and 3D (sinkCut). Pieces are laid out from the run's start
    // as seen from the front, so a top on the far side of its wall (side -1) runs the other way along the wall.
    const x0 = r.start - r.ovS, sinks = runSinks(r);
    const s = splitLen(r.len, cm), notes = [];
    if (r.pts || r.shape) notes.push('corner joint: cut the end to the plan');
    sinks.forEach(({ f, k }) => {
      if (k.y0 < 1.5) notes.push(`${fixtName(f)} cutout is ${fmtLen(Math.max(0, k.y0), 1)} from the back edge`);
      if (!k.open && k.front < 1.5) notes.push(`${fixtName(f)} cutout is ${fmtLen(k.front, 1)} from the front edge`);
    });
    // 0.64.69 (Ayden 2026-11-30: "we do wood tops out of veneer with a live edge on the front and whatever side can be seen,
    // underneath we do 3/4 strips so we can be 1.5" thick"): a style built on strips (t.strips) is one sheet of its core (the
    // veneer) with 3" strips of the same under it, round the edge and across every 24" or less, so the edge shows the full
    // thickness. The edge profile goes on the front and on each end that isn't against a wall, cabinet or corner.
    if (t.strips) {
      const sw = 3, seenS = !r.blockS && !(r.joints || {}).S, seenE = !r.blockE && !(r.joints || {}).E, ed = (TOP_EDGES.find(e => e[0] === t.edge) || [0, t.edge || 'square'])[1];
      for (let j = 0; j < s.n; j++) {
        const ops = [];
        sinks.forEach(({ f, k: kc }) => { const lo = r.side === 1 ? kc.x0 - x0 : x0 + r.len - kc.x1, hi = lo + kc.w, a = j * s.len; if (hi <= a || lo >= a + s.len) return; const ax = r.side === 1 ? x0 + a : x0 + r.len - a - s.len; ops.push(sinkCutPath(kc, ax, r.depth, `${fixtName(f)} cutout ${fmtLen(kc.w, 1)} × ${fmtLen(kc.d, 1)} (check the sink template)`, r.side !== 1, s.len)); });
        if (t.edge && t.edge !== 'square') { ops.push({ type: 'edge', profile: t.edge, face: 'front', why: ed + ' front edge' }); if (j === 0 && seenS) ops.push({ type: 'edge', profile: t.edge, face: 'left', why: ed + ' on the end that shows' }); if (j === s.n - 1 && seenE) ops.push({ type: 'edge', profile: t.edge, face: 'right', why: ed + ' on the end that shows' }); }
        part(`Countertop${s.n > 1 ? `, piece ${j + 1} of ${s.n}` : ''}`, s.len, r.depth, { ops });
      }
      const cross = Math.max(0, Math.ceil(r.len / 24) - 1), inner = r3(r.depth - 2 * sw);
      part('Strip under the top, front and back', r.len, sw, { kind: 'filler', qty: 2, note: `${ed} on the front strip${seenS || seenE ? ' and the strip ends that show' : ''}` });
      part('Strip under the top, ends', inner, sw, { kind: 'filler', qty: 2 });
      if (cross) part('Strip under the top, across', inner, sw, { kind: 'filler', qty: cross });
      if (r.bs > 0) part('Backsplash', r.len, r.bs, { kind: 'filler' });
      if (r.bsLedge) part('Backsplash ledge', r.len, r.bsLedge, { kind: 'filler' });
      if (notes.length) out.filter(p => p.cab === lbl).forEach(p => { p.note = [p.note, ...notes].filter(Boolean).join('; '); });
      return;
    }
    for (let k = 0; k < layers; k++) {
      for (let j = 0; j < s.n; j++) {
        const a = j * s.len, ops = [];
        sinks.forEach(({ f, k: kc }) => {
          // Along the run from its start (left end seen from the front).
          const lo = r.side === 1 ? kc.x0 - x0 : x0 + r.len - kc.x1, hi = lo + kc.w;
          if (hi <= a || lo >= a + s.len) return;
          if (lo < a || hi > a + s.len) { if (!notes.some(n => n.startsWith(fixtName(f) + ' crosses'))) notes.push(`${fixtName(f)} crosses a seam; move the seam`); return; }
          const ax = r.side === 1 ? x0 + a : x0 + r.len - a - s.len;
          ops.push(sinkCutPath(kc, ax, r.depth, `${fixtName(f)} cutout ${fmtLen(kc.w, 1)} × ${fmtLen(kc.d, 1)}${kc.oval ? ' oval' : kc.r ? ', ' + fmtLen(kc.r, 1) + ' corners' : ''} (check the sink template)`, r.side !== 1, s.len));
        });
        if (k === layers - 1 && t.edge && t.edge !== 'square') ops.push({ type: 'edge', profile: t.edge, face: 'front', why: (TOP_EDGES.find(e => e[0] === t.edge) || [0, t.edge])[1] + ' front edge' });
        part(`Countertop core${layers > 1 ? ', layer ' + (k + 1) : ''}${s.n > 1 ? `, piece ${j + 1} of ${s.n}` : ''}`, s.len, r.depth, { ops });
      }
    }
    if (r.bs > 0) (r.bsSegs && !(r.bsSegs.length === 1 && r.bsSegs[0][0] <= (has(r, 'bsLo') ? r.bsLo : r.start) + 0.01 && r.bsSegs[0][1] >= (has(r, 'bsHi') ? r.bsHi : r.end) - 0.01) ? r.bsSegs : [[0, r.len]]).forEach(([s0, s1]) => { const b = splitLen(r3(s1 - s0), cm); part('Backsplash core', b.len, r.bs, { kind: 'filler', qty: b.n }); });
    // Waterfall ends: a core panel per layer from the floor up under the top.
    ['S', 'E'].forEach(e => { if (r['wf' + e]) part(`Waterfall end (${e === 'S' ? 'start' : 'end'})${layers > 1 ? `, ${layers} layers` : ''}`, r.top, r.depth, { kind: 'filler', qty: layers }); });
    const sideAt = t.sideSplash === 'ends' || (t.sideSplash === 'sinks' && sinks.length);
    [['S', r.blockS], ['E', r.blockE]].forEach(([e, blocked]) => { if (r['ss' + e] || (r.bs > 0 && sideAt && blocked)) part(`Side splash (${e === 'S' ? 'start' : 'end'})`, r.depth - cm.thick, r.ssH || r.bs, { kind: 'filler' }); });
    if (notes.length) out.filter(p => p.cab === lbl).forEach(p => { p.note = notes.join('; '); });
  });
  return out;
}
// Top style box: how it is built and how it is priced.
function topBuildBox(t) {
  const R = 'top:' + t.id, mats = S.materials.filter(m => m.kind === 'sheet').map(m => ({ v: m.id, l: m.name }));
  return `<div class="psec box">${secHead('stack', 'Built in the shop', 'violet')}<div class="grid2">
    ${fld('Core layers (0 = bought in)', R, 'layers', t.layers || 0, 'int')}${fld('Core material', R, 'core', t.core || '', 'select', { options: [{ v: '', l: 'Cabinet material' }, ...mats] })}
    ${fld('Built on', R, 'strips', t.strips ? '1' : '', 'select', { options: [{ v: '', l: 'Full layers' }, { v: '1', l: 'One sheet on 3/4" strips (wood tops)' }] })}
    ${fld('Front edge', R, 'edge', t.edge || 'square', 'select', { options: TOP_EDGES.map(([v, l]) => ({ v, l })) })}${fld('Side splash', R, 'sideSplash', t.sideSplash || '', 'select', { options: [{ v: '', l: 'None' }, { v: 'sinks', l: 'Only at sinks' }, { v: 'ends', l: 'Every end against a wall' }] })}
</div>
    <div class="note help">With core layers, each run's layers, backsplash and side splashes are cut parts with the sink cutouts, and go to the CNC.</div></div>`;
}
// The shop's laminate top from the bids: laminate on 2 layers of 3/4" core, half bullnose, 4" splash, side splash at sinks, by the foot.
const LAM2_TOP = { id: 'top-lam2', name: 'Laminate on 2 layers 3/4" ply, half bullnose', mat: 'm-lam', thick: 1.5, frontOverhang: 1, endOverhang: 0.75, backsplash: 4, layers: 2, core: '', edge: 'halfbull', sideSplash: 'sinks' };
function ensureLamTop(s) {
  if (!s || s.lamTop2 || !Array.isArray(s.countertops)) return s;
  if (!s.countertops.some(t => t.id === LAM2_TOP.id)) s.countertops.push({ ...LAM2_TOP, mat: (s.materials || []).some(m => m.id === 'm-lam') ? 'm-lam' : (s.countertops[0] || {}).mat });
  s.lamTop2 = 1; return s;
}
// Ayden 2026-11-18: a flat crown called Cmold for crown runs, about $4/ft. Added once per job (s.cmold), so a deleted one stays deleted.
const CMOLD = { id: 'mo-cmold', name: 'Cmold', profile: 'flat', h: 3.5, d: 0.75, fill: false, mat: 'm-mdf' };
function ensureCmold(s) {
  if (!s || s.cmold || !Array.isArray(s.moldings)) return s;
  if (!s.moldings.some(m => m.id === CMOLD.id)) s.moldings.push({ ...CMOLD, mat: (s.materials || []).some(m => m.id === 'm-mdf') ? 'm-mdf' : (s.moldings[0] || {}).mat });
  s.cmold = 1; return s;
}
// Ayden 2026-11-23: an end grain butcher block top. The texture (textures/Tops/Endgrain Butcherblock.jpg) is drawn by
// tools/endgrain-texture.py, so it is the shop's own with no license strings. Added once per job (s.endgrain), so a
// deleted one stays deleted. The quote prices every top by the square foot, so the material cost only shows in Libraries.
const EG_MAT = { id: 'm-butcher-eg', name: 'Endgrain butcherblock', kind: 'top', thick: 1.75, sheetW: 25, sheetL: 120, grain: false, cost: 0, color: '#d7af7c', texture: 'textures/Tops/Endgrain Butcherblock.jpg', procedural: null, texScale: 24 };
const EG_TOP = { id: 'top-butcher-eg', name: 'Endgrain butcherblock', mat: EG_MAT.id, thick: 1.75, frontOverhang: 1.25, endOverhang: 1, backsplash: 0 };
function ensureEndgrainTop(s) {
  if (!s || s.endgrain || !Array.isArray(s.materials) || !Array.isArray(s.countertops)) return s;
  if (!s.materials.some(m => m.id === EG_MAT.id)) { const mb = s.materials.find(m => m.id === 'm-butcher'); s.materials.push({ ...EG_MAT, cost: mb ? mb.cost || 0 : 0 }); }
  if (!s.countertops.some(t => t.id === EG_TOP.id)) s.countertops.push({ ...EG_TOP });
  s.endgrain = 1; return s;
}
// 0.64.342 (Ayden 2026-12-11, Argil island: a rustic reclaimed plank top like the customer's photo, 3" x 5" boards the
// island's full length, and "reclaimed lumber beams" for legs, "just straight beams", "all vertical"): a reclaimed plank
// top (any top can take it: Tops tab, a top run's pick or a shape top) and reclaimed legs glued up from two of those boards
// (6" x 5", Shapes > Reclaimed beam leg). The pictures are textures/Veneer/Reclaimed Planks.jpg (8 boards, so picture size 40 =
// 5" boards) and Reclaimed Beam.jpg; Realistic, Walk, Photo and Blender show them with their surface detail (veneer.js).
// Priced by the board foot (pricing.js rcBf, rcBeamBf, rcMk). Added once per job (s.reclaimed): deleting them sticks.
const RC_TOP_MAT = { id: 'm-reclaim-top', name: 'Reclaimed wood planks 3"', kind: 'top', reclaimed: true, thick: 3, sheetW: 5, sheetL: 138, grain: true, cost: 0, color: '#7c6754', texture: 'textures/Veneer/Reclaimed Planks.jpg', procedural: null, texScale: 40, group: 'Countertops' };
// Legs are glued up from the same 3" x 5" boards (Ayden 2026-12-11: "we would need to join two peices together to make the
// 6\" legs"): two boards face to face = 6" x 5", ply = 3 draws the glue line between them.
const RC_BEAM_MAT = { id: 'm-reclaim-beam', name: 'Reclaimed leg (two 3x5 boards glued)', kind: 'solid', reclaimed: true, beam: true, ply: 3, thick: 5, sheetW: 6, sheetL: 138, grain: true, cost: 0, color: '#7c6655', texture: 'textures/Veneer/Reclaimed Beam.jpg', procedural: null, texScale: 19.7, group: 'Solid wood' };
const RC_TOP = { id: 'top-reclaim', name: 'Reclaimed wood planks, 3" thick', mat: RC_TOP_MAT.id, thick: 3, frontOverhang: 1.5, endOverhang: 1.5, backsplash: 0 };
function ensureReclaimed(s) {
  if (!s || s.reclaimed || !Array.isArray(s.materials) || !Array.isArray(s.countertops)) return s;
  [RC_TOP_MAT, RC_BEAM_MAT].forEach(m0 => { if (s.materials.some(m => m.id === m0.id)) return; const m = { ...m0 }; if (!s.matGrouped) delete m.group; s.materials.push(m); });
  if (!s.countertops.some(t => t.id === RC_TOP.id)) s.countertops.push({ ...RC_TOP });
  if (Array.isArray(s.shapeLib) && typeof BEAM_LEG_SHAPE === 'function' && !s.shapeLib.some(l => l.id === 'sh-beam-leg')) s.shapeLib.push(BEAM_LEG_SHAPE());
  s.reclaimed = 1; return s;
}
// The room's shop-built tops in the job export (and so the CNC parts file), as one entry after the cabinets.
function topExportCab(partEx) {
  const ps = topCoreParts(); if (!ps.length) return [];
  return [{ label: 'Tops', name: 'Countertops built in the shop', template: 'countertop', category: 'Top', countertop: true, parts: ps.map(partEx) }];
}

/* ---------- Cmold cut parts (0.64.485) ---------- */
// RULE (Ayden 2026-12-16: "cmold since its identical to our fillers that i had you grab from mozaik, get cutout, but
// actual designed crown is bought"): every Cmold run (an L, moldIsCmold) is cut in the shop from the Mozaik C Mold
// (Ceiling Trim) product of the Frost CNC Notched Fillers library, the same filler + return with the same tongue and
// dado grooves as the fillers, at each piece's length: the face board along the run and one more L at each end that
// returns back. Nothing to scribe to a ceiling (ScribeCeiling 0: crown sits on it). Pieces past the sheet split.
// The crown stays bought, by the foot. The Cmold price stays per foot too (pricing.js); this is the cut list and CNC.
const CMOLD_MOZ = 'moz-frost-ceiling-trim';
function cmoldParts() {
  const out = []; if (typeof mozBuildParts !== 'function' || !mozDef(CMOLD_MOZ)) return out;
  const room = curRoom();
  moldingRuns().filter(r => r.lret > 0 && moldIsCmold(r.m)).forEach((r, i) => {
    const src = (r.cabs || []).map(cab).find(Boolean) || {}, md = r.m.d, ins = r.inset || 0;
    const segs = r.corner ? [['Cmold around the corner', r.len, 'corner: cut the ends to the plan']] : [
      ['Cmold front', r.front, ''],
      ...(r.retS ? [['Cmold end back to the wall (start)', Math.max(0, r.fz - r.backS) + md - ins, '']] : []),
      ...(r.retE ? [['Cmold end back to the wall (end)', Math.max(0, r.fz - r.backE) + md - ins, '']] : [])];
    const id = 'cmold:' + room.id + ':' + r.key, lbl = `Cmold ${i + 1}`;
    segs.forEach(([nm, L, note]) => {
      if (!(L > 0.25)) return;
      const v0 = { id, name: lbl, moz: CMOLD_MOZ, w: L, h: r.h, d: r.lret + md, mozPrm: { ScribeCeiling: 0 }, cabMatT: src.cabMatT, finish: src.finish };
      const m0 = mozMatFor(v0, { t: 'PANELIZEDEND', mt: 18.9992 }), s = splitLen(L, m0);
      const ps = mozBuildParts({ ...v0, w: s.len }).parts;
      ps.forEach(p => out.push({ ...p, cab: lbl, cabId: id, name: `${nm}, ${/return/i.test(p.name) ? 'return' : 'filler'}${s.n > 1 ? `, piece of ${s.n}` : ''}`, qty: p.qty * s.n, cmold: true, ...(note || s.n > 1 ? { note: [p.note, note, s.n > 1 ? 'pieces butt end to end' : ''].filter(Boolean).join('; ') } : {}) }));
    });
  });
  return out;
}
function cmoldExportCab(partEx) {
  const ps = cmoldParts(); if (!ps.length) return [];
  return [{ label: 'Cmold', name: 'Cmold (C mold filler + return)', template: 'cmold', category: 'Molding', molding: true, parts: ps.map(partEx) }];
}

/* ---------- Job lines (14): window sills and other runs priced by the foot, with no wall needed ---------- */
// S.job.lines: { id, name, qty, len (inches, for per-foot lines), unit 'ft' | 'each', rate, material }.
const JOB_LINE_PRESETS = [{ name: 'Window sill, solid surface', unit: 'ft', material: 'Solid surface' }, { name: 'Window sill, laminate', unit: 'ft', material: 'Laminate' }, { name: 'Other line', unit: 'each' }];
const jobLineList = () => (S.job.lines = Array.isArray(S.job.lines) ? S.job.lines : []);
const jobLineAmt = l => (+l.qty || 0) * (+l.rate || 0) * (l.unit === 'ft' ? (+l.len || 0) / 12 : 1);
function jobLineRef(id) { return (S.job.lines || []).find(l => l.id === id) || null; }
function addJobLine(o) { const l = { id: uid('jl'), name: 'Line', qty: 1, len: 0, unit: 'each', rate: '', material: '', ...o }; jobLineList().push(l); return l; }
// For priceJob: priced lines only. 0.64.492: a line says which Job summary group it adds into (l.grp; blank = Other
// charges), so a typed "install the foot rail" can sit in Specialty and a typed drawer charge in Doors and drawers.
const jobLineGrp = l => l.grp && typeof SUM_GROUPS !== 'undefined' && SUM_GROUPS.some(([id]) => id === l.grp) ? l.grp : undefined;
function jobLinePrices() {
  return (S.job.lines || []).filter(l => jobLineAmt(l) > 0).map(l => ({ grp: jobLineGrp(l), grpTyped: true, name: `${l.name}${l.material ? ', ' + l.material : ''} (${l.unit === 'ft' ? `${l.qty} × ${fmtLen(+l.len || 0, 1)}, ${money(+l.rate)}/ft` : `${l.qty} × ${money(+l.rate)}`})`, amount: jobLineAmt(l) }));
}
function jobLinesCard() {
  const ls = S.job.lines || [], R = l => 'jline:' + l.id;
  const row = l => `<tr><td>${ctl(R(l), 'name', l.name, 'text', { label: 'Line' })}</td><td>${ctl(R(l), 'material', l.material || '', 'text', { label: 'Material' })}</td>
    <td style="width:70px">${ctl(R(l), 'qty', l.qty, 'num', { label: 'How many' })}</td><td style="width:90px">${l.unit === 'ft' ? ctl(R(l), 'len', l.len, 'len', { label: 'Length each' }) : '<span class="muted">–</span>'}</td>
    <td style="width:110px">${ctl(R(l), 'unit', l.unit, 'select', { options: [{ v: 'ft', l: 'Per foot' }, { v: 'each', l: 'Each' }], label: 'Priced' })}</td><td style="width:90px">${ctl(R(l), 'rate', l.rate, 'num', { label: 'Price', ph: '0.00' })}</td>
    <td style="width:150px">${ctl(R(l), 'grp', jobLineGrp(l) || '', 'select', { label: 'Adds into', options: [{ v: '', l: 'Other charges' }, ...SUM_GROUPS.filter(([id]) => id !== 'other' && id !== 'tops').map(([v, l2]) => ({ v, l: l2 }))] })}</td>
    <td class="n">${jobLineAmt(l) ? money(jobLineAmt(l)) : '–'}</td><td><button class="btn sm" data-act="jline-del" data-id="${l.id}" title="Take this line off the job">${icon('trash')}</button></td></tr>`;
  return `<div class="psec box prx-room" id="prx-jobl">${secHead('list', 'Job lines', 'teal')}<div class="prx-roomh"><span class="note">Things priced on their own that aren't drawn on a wall, like window sills by the foot.</span></div>
    ${ls.length ? `<div class="tscroll"><table class="t quote"><thead><tr><th>Line</th><th>Material</th><th class="r">Qty</th><th>Length each</th><th>Priced</th><th>Price</th><th>Adds into</th><th class="r">Comes to</th><th></th></tr></thead><tbody>${ls.map(row).join('')}</tbody></table></div>` : ''}
    <div class="row-actions">${JOB_LINE_PRESETS.map((p, i) => `<button class="btn sm" data-act="jline-add" data-id="${i}">${icon('plus')}${esc(p.name)}</button>`).join('')}</div></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-act="jline-add"],[data-act="jline-del"]'); if (!b) return;
  if (b.dataset.act === 'jline-add') mutate(() => { addJobLine({ ...JOB_LINE_PRESETS[+b.dataset.id] }); });
  else mutate(() => { S.job.lines = jobLineList().filter(l => l.id !== b.dataset.id); });
});

/* ---------- Fridge panels (0.59.32) ---------- */
// Ayden 2026-11-20: full-height panels on both sides of a fridge look better, so they go in by default (Layout › Automatic
// fridge panels, per job). A fridge is a Refrigerator appliance on a wall, or (bid jobs) a deep upper with no floor cabinet
// under it. Each side that has no wall, tall cabinet or panel beside it gets a Fridge Panel from the floor to the top of the
// cabinet over the fridge. Cabinets butted against the opening slide out the panel's thickness. They are ordinary Support
// Panels after that: delete one to leave that side bare, and turning the switch off takes them all out.
function fridgeOpenings() {
  const out = [], floorAt = (wl, sd, a0, a1) => S.cabinets.some(k => k.wall === wl && k.side === sd && k.elev < 1 && !k.made && !isFloatShelf(k) && k.off < a1 - 0.5 && k.off + k.w > a0 + 0.5);
  const overs = (wl, sd, a0, a1) => S.cabinets.filter(k => k.wall === wl && k.side === sd && k.cat === 'Wall' && !k.moz && !k.made && !isFloatShelf(k) && k.elev >= 55 && k.off < a1 - 0.5 && k.off + k.w > a0 + 0.5);
  const fxs = (typeof fixtList === 'function' ? fixtList() : S.fixtures || []).filter(f => f.wall && wall(f.wall));
  fxs.filter(f => f.kind === 'fridge').forEach(f => {
    const up = overs(f.wall, f.side, f.off, f.off + f.w);
    const a0 = Math.min(f.off, ...up.map(k => k.off)), a1 = Math.max(f.off + f.w, ...up.map(k => k.off + k.w));
    out.push({ wall: f.wall, side: f.side, a0, a1, up, fx: f });
  });
  // Bid jobs draw no fridge: the opening is the deep upper (20" or more) over open floor.
  S.cabinets.filter(k => k.cat === 'Wall' && !k.moz && !k.made && !isFloatShelf(k) && k.d >= 20 && k.elev >= 55 && k.w >= 24 && k.w <= 48 && !hoodKind(k) && !/micro/i.test(k.name || '')).forEach(k => {
    const a0 = k.off, a1 = k.off + k.w;
    if (floorAt(k.wall, k.side, a0, a1) || out.some(o => o.wall === k.wall && o.side === k.side && o.a0 < a1 - 0.5 && o.a1 > a0 + 0.5)) return;
    if (fxs.some(f => f.wall === k.wall && f.off < a1 - 0.5 && f.off + f.w > a0 + 0.5 && f.kind !== 'fridge')) return;
    out.push({ wall: k.wall, side: k.side, a0, a1, up: overs(k.wall, k.side, a0, a1) });
  });
  return out;
}
// Adds the fridge panels for one room (all its fridges, or only fx). Returns { added, skipped }.
function addFridgePanels(rm, fx) {
  const lib = typeof libItem === 'function' && libItem('made-panel'); if (!lib) return { added: 0, skipped: 0 };
  return withRoom(rm, () => {
    let added = 0, skipped = 0;
    fridgeOpenings().filter(o => !fx || o.fx === fx).forEach(o => {
      const tops = o.up.map(k => k.elev + k.h), uppers = S.cabinets.filter(k => k.wall === o.wall && k.side === o.side && k.cat === 'Wall' && !isFloatShelf(k)).map(k => k.elev + k.h);
      const top = tops.length ? Math.max(...tops) : Math.max(84, o.fx ? o.fx.h : 0, ...uppers);
      [-1, 1].forEach(dir => {
        const edge = dir < 0 ? o.a0 : o.a1;
        const c = newCab(S, lib, o.wall, o.side, edge);
        Object.assign(c, { name: 'Fridge Panel', h: r3(top), elev: 0, autoFridge: true, notes: `Fridge panel, ${dir < 0 ? 'left' : 'right'} side` });
        if (rm.cabinets.some(k => k.fromBid) && !o.fx) c.fromBid = true;
        madeSync(c);
        const t = c.w; c.off = r3(dir < 0 ? edge - t : edge);
        // Depth: the cabinet over the fridge, or the floor cabinet beside it, plus 7/8" so it lines up with the doors (0.63.89).
        const side = S.cabinets.filter(k => k.wall === o.wall && k.side === o.side && k.elev < 1 && !k.made && (dir < 0 ? Math.abs(k.off + k.w - o.a0) < 1.5 : Math.abs(k.off - o.a1) < 1.5));
        c.d = r3(Math.max(...o.up.map(k => panelFlushOut(k)), ...side.map(k => panelFlushOut(k)), 24.875));
        const L = wg(wall(o.wall)).L; if (c.off < -0.01 || c.off + c.w > L + 0.01) return;
        // What stands past this side, nearest first (gap from the opening's edge).
        const near = obstacles(o.wall, o.side, c, c.id).map(b => ({ ...b, gap: dir < 0 ? edge - b.a1 : b.a0 - edge })).filter(b => b.gap > -0.01 && !(o.fx && b.id === o.fx.id));
        // A wall, a tall cabinet or a panel already there: that side is covered.
        if (near.some(b => b.gap <= 1.01 && (b.kind === 'wall' || (b.kind === 'cab' && (k => k && (k.made === 'panel' || k.made === 'privacy' || (k.h >= 70 && k.elev < 1)))(cab(b.id)))))) return;
        const tight = near.filter(b => b.gap < t - 0.01);
        if (tight.some(b => b.kind !== 'cab')) { skipped++; return; }
        // Slide the cabinets in the way out by what the panel needs; put everything back if any of them can't go.
        const was = S.cabinets.map(k => [k, k.off]);
        const ok = [...new Set(tight.map(b => b.id))].every(id => { const k = cab(id); if (!k) return false; const gap = dir < 0 ? edge - (k.off + k.w) : k.off - edge; return gap >= t - 0.01 || shiftRun(k, dir * r3(t - gap)); });
        S.cabinets.push(c);
        if (!ok || conflictsStrict(c)) {
          S.cabinets.pop(); was.forEach(([k, v]) => { k.off = v; });
          // No room that way (a wall or filler past the run): slide the cabinet over the fridge the other way instead.
          const free = r3(dir < 0 ? Math.max(...tight.map(b => b.a1)) : Math.min(...tight.map(b => b.a0)));
          const move = r3(dir < 0 ? free + t - edge : edge - (free - t));
          const ok2 = o.up.length && move > 0 && o.up.every(k => shiftRun(k, -dir * move));
          c.off = r3(dir < 0 ? free : free - t); S.cabinets.push(c);
          if (!ok2 || conflictsStrict(c)) { S.cabinets.pop(); was.forEach(([k, v]) => { k.off = v; }); skipped++; return; }
          o.a0 = r3(o.a0 - dir * move); o.a1 = r3(o.a1 - dir * move);
        }
        added++;
      });
    });
    return { added, skipped };
  });
}
function removeFridgePanels() {
  let n = 0;
  (S.rooms || []).forEach(r => { const was = (r.cabinets || []).length; r.cabinets = (r.cabinets || []).filter(c => !c.autoFridge); n += was - r.cabinets.length; });
  return n;
}
// A fridge just placed gets its panels when the job has them on.
function fridgePlaced(f) {
  if (!f || f.kind !== 'fridge' || !lay().fridgePanels) return;
  const x = addFridgePanels(curRoom(), f);
  if (x.added && typeof flash === 'function') setTimeout(() => flash(`Added ${x.added} fridge panel${x.added === 1 ? '' : 's'}. Turn them off in the item bar (Fridge panels).`), 0);
}
