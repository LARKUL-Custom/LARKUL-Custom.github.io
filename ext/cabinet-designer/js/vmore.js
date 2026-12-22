// Section V of the Mozaik list (things found in Mozaik's training pages): construction extras,
// CNC names and bit choice, edge band codes, drawing settings, QR codes on labels, and more.
'use strict';

/* ----- V25: the biggest straight bit that fits a pocket ----- */
function vAutoTool(pts, pocket) {
  const tools = peTools(); if (!pts || pts.length < 2) return peDefTool();
  const xs = pts.map(q => q.x), ys = pts.map(q => q.y), small = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  // A pocket needs room for the bit to move: at most 90% of its narrow side.
  const fit = tools.filter(t => t.dia <= (pocket ? small * 0.9 : small)).sort((a, b) => b.dia - a.dia);
  return (fit[0] || [...tools].sort((a, b) => a.dia - b.dia)[0] || { v: peDefTool() }).v;
}

/* ----- V23: file names from variables ----- */
function cncFileName(suffix) {
  const M = typeof CNC_LIB !== 'undefined' ? CNC_LIB.machine : {}, d = new Date();
  const v = { JOB: S.job.name || 'job', CUSTOMER: S.job.customer || '', DATE: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` };
  const n = (typeof fillVars === 'function' ? fillVars(M.fileName || '{JOB} parts', v) : `${v.JOB} parts`).replace(/[^\w &.()-]/g, '').replace(/\s+/g, ' ').trim() || 'parts';
  return suffix ? `${n} ${suffix}` : n;
}

/* ----- V1-V5: construction extras, run after the box is built ----- */
function vBuildExtras(c, parts, warn, p, x) {
  const mine = n => parts.filter(q => q.cabId === c.id && q.name === n);
  // V2: a rear line bore on wide cabinets, from the bottom to the top of the box on the shelf pin pitch.
  if (+p.backLBMinW > 0 && c.w > +p.backLBMinW && x.pin) {
    const pitch = x.pin.pitchMM * MM, y = x.inD - x.pin.pinSetbackMM * MM, thru = p.backLBThru === 'thru';
    ['Left side', 'Right side'].forEach(n => mine(n).forEach(sd => {
      const sh = c.h - sd.L;
      for (let z = x.zIn0 + (+p.pinZoneInset || 2.5); z <= x.zIn1 - (+p.pinZoneInset || 2.5) + 1e-6; z += pitch) {
        if (sd.ops.some(o => o.type === 'bore' && Math.abs(o.x - (z - sh)) < 0.2 && Math.abs(o.y - y) < 0.2)) continue;
        sd.ops.push({ type: 'bore', x: r3(z - sh), y: r3(y), dia: x.pin.pinDiaMM * MM, depth: thru ? x.t : x.pin.pinDepthMM * MM, through: thru, face: 'inside', why: 'back line bore' });
      }
    }));
  }
  // V3: toe skins longer than the stock come in equal pieces.
  const maxL = +p.toeSkinMaxL > 0 ? +p.toeSkinMaxL : 96;
  [...mine('Toe skin'), ...mine('Toe kick')].forEach(q => { if (q.L > maxL + 1e-6) { const n = Math.ceil(q.L / maxL); q.L = r3(q.L / n); q.qty *= n; q.note = (q.note ? q.note + '; ' : '') + `In ${n} pieces (stock ${fmtLen(maxL, 1)})`; } });
  // V4 dovetail boxes: the front and back run the full width and the sides fit between them, into the pins.
  // V5 no box front: the drawer face screws to the bottom, which runs to the front.
  const kind = p.drawerBox || 'butt';
  if (kind === 'butt') return;
  // A melamine box from the drawer material template has its own build (full back, notches), so it stays as it is cut.
  const bt0 = typeof cabDrawerMatT === 'function' && cabDrawerMatT(c);
  if (bt0 && DRAWER_BOX_TYPES.some(t => t.v && t.v === bt0.box)) { if (mine('Drawer side').length && !warn.some(w => w.startsWith('Melamine drawer boxes'))) warn.push(`Melamine drawer boxes keep their own build; the "${kind === 'dovetail' ? 'Dovetail' : 'No box front'}" drawer box joint is not used for them.`); return; }
  const sides = mine('Drawer side'), fronts = mine('Drawer box front'), backs = mine('Drawer box back'), bots = mine('Drawer bottom');
  sides.forEach((sd, i) => {
    const st = sd.T, fr = fronts[i], bk = backs[i], bt = bots[i];
    if (kind === 'dovetail') {
      const pin = Math.min(st, +p.dovetailPin > 0 ? +p.dovetailPin : st), cut = 2 * (st - pin);
      sd.L = r3(sd.L - cut); sd.ops.forEach(o => { if (o.type === 'groove') o.x2 = Math.min(o.x2, sd.L); if (o.type === 'hbore' && o.x > sd.L) o.x = sd.L; });
      // A plumbing drawer's back pieces (plumbNotch) dovetail into one side each; the inner parts butt.
      [fr, bk].forEach(q => { if (!q) return; q.L = r3(q.L + (q.uEnd ? 1 : 2) * st); q.ops.forEach(o => { if (o.type === 'groove') { o.x2 = q.L; } }); q.note = 'Dovetailed'; });
      sd.note = pin >= st - 1e-6 ? 'Through dovetailed' : `Dovetailed, ${fmtLen(pin, 1)} pins`;
    } else if (kind === 'nofront' && fr) {
      parts.splice(parts.indexOf(fr), 1);
      if (bt) { bt.L = r3(bt.L + st); bt.note = 'Runs to the drawer face'; }
      x.addB('Drawer face screw', 4);
    }
  });
  if (kind === 'dovetail') mine('Drawer box back, right').forEach(q => { q.L = r3(q.L + q.T); q.ops.forEach(o => { if (o.type === 'groove') o.x2 = q.L; }); q.note = 'Dovetailed'; });
  // Ayden's dovetailer (Cantek JDT-75, 2026-11-18): pieces 7.87" to 59" long, up to 16.93" wide (the box height), 10 to 30 mm thick.
  // 0.64.670 (Ayden 2026-12-22, Argyle double oven 21 1/2" box: "we can dove tail it, just a little more work"): a box only
  // taller than the dovetailer takes is still dovetailed, with more work; only a length or thickness it can't take is a stop.
  if (kind === 'dovetail') { const all = [...sides, ...fronts, ...backs].filter(Boolean), bad = all.filter(q => q.L < 7.87 || q.L > 59 || q.T < 0.39 || q.T > 1.18), tall = all.filter(q => !bad.includes(q) && q.W > 16.93);
    if (tall.length) warn.push(`Dovetail drawer boxes: ${[...new Set(tall.map(q => `${q.name.toLowerCase()} ${fmtLen(q.W, 1)} tall`))].join(', ')}: taller than the dovetailer takes (16 15/16"), so it takes more work to dovetail.`);
    if (bad.length) warn.push(`Dovetail drawer boxes: ${[...new Set(bad.map(q => `${q.name.toLowerCase()} ${fmtLen(q.L, 1)} x ${fmtLen(q.W, 1)}`))].join(', ')} won't fit the dovetailer (pieces 7 7/8" to 59" long, up to 16 15/16" tall, 3/8" to 1 3/16" thick). Use another drawer box joint on this cabinet.`); }
  if (kind === 'nofront' && sides.length) warn.push('Drawer boxes have no front: the drawer face screws to the bottom and the sides.');
}

/* ----- V14: short edge band codes ----- */
const bandCode = b => b ? (b.code || b.name) : '';

/* ----- V6: joint fasteners drawn in 3D (Layers › Fasteners) ----- */
function vFasteners3d(c, grp) {
  let parts; try { parts = buildParts(c).parts.filter(q => q.cabId === c.id); } catch (_) { return; }
  const red = vFasteners3d.m || (vFasteners3d.m = new THREE.MeshStandardMaterial({ color: 0xd9363e, roughness: 0.4 }));
  const D = c.d;
  [['Left side', 'L'], ['Right side', 'R']].forEach(([n, end]) => {
    const sd = parts.find(q => q.name === n); if (!sd) return;
    const sh = c.h - sd.L, t = sd.T;
    sd.ops.filter(o => o.type === 'bore' && / \(/.test(o.why || '')).forEach(o => {
      // A pin through the side and into the panel behind it, about as long as the fastener.
      const len = t + 1.25, m = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(o.dia / 2, 0.09), Math.max(o.dia / 2, 0.09), len, 10), red);
      m.rotation.z = Math.PI / 2; m.position.set(end === 'L' ? len / 2 : c.w - len / 2, o.x + sh, D - o.y);
      m.userData.layer = 'fasteners'; grp.add(m);
    });
  });
}

/* ----- V16: ceiling height and a sloped ceiling, cut to the shape of the room ----- */
function roomCeiling(rm) { return (rm || curRoom()).ceiling || {}; }
function ceilingBox(rm) {
  const cl = roomCeiling(rm), slope = cl.slope && cl.slope !== 'none';
  const mixed = new Set(S.walls.filter(w => !w.hidden && !w.island && (+w.height || 96) >= CEIL_WALL_MIN).map(w => Math.round((+w.height || 96) * 8))).size > 1;
  return `<div class="psec box">${secHead('home', 'Ceiling', 'slate')}
    <div class="autogrid">${fld('Height', 'rceil', 'h', cl.h || '', 'len', { blank: true, ph: mixed && cl.steps !== 'flat' && !slope ? 'Walls' : 'Tallest wall' })}
    ${mixed && !slope && !(+cl.h > 0) ? `<label class="f"><span>Mixed wall heights</span>${ctl('rceil', 'steps', cl.steps === 'flat' ? 'flat' : 'steps', 'select', { label: 'Ceiling over walls of different heights', options: [{ v: 'steps', l: 'Ceiling steps' }, { v: 'flat', l: 'Flat at the tallest' }] })}</label>` : ''}
    <label class="f"><span>Sloped</span>${ctl('rceil', 'slope', cl.slope || 'none', 'select', { label: 'Sloped ceiling', options: [{ v: 'none', l: 'Flat' }, { v: 'N', l: 'Low side at the top of the plan' }, { v: 'S', l: 'Low side at the bottom' }, { v: 'W', l: 'Low side at the left' }, { v: 'E', l: 'Low side at the right' }] })}</label>
    ${slope ? fld('Height at the low side', 'rceil', 'low', cl.low ?? 48, 'len') + fld('Slope runs this far in', 'rceil', 'run', cl.run ?? 60, 'len') : ''}
    ${fld('Cabinets off the ceiling', 'rceil', 'gap', cl.gap ?? 3, 'len')}
    ${fld('Tongue and groove boards', 'rceil', 'tg', cl.tg || '', 'len', { blank: true, ph: 'None (smooth)', title: 'Painted tongue and groove ceiling: the face width of one board (blank: a smooth ceiling)' })}
    ${+cl.tg > 0 ? `<label class="f"><span>Boards run</span>${ctl('rceil', 'tgDir', cl.tgDir === 'y' ? 'y' : 'x', 'select', { label: 'Which way the ceiling boards run', options: [{ v: 'x', l: 'Left to right of the plan' }, { v: 'y', l: 'Top to bottom of the plan' }] })}</label>` : ''}</div>
    ${ceilAreasHtml(cl)}
    <div class="note show">Uppers and talls always stay at least this far below the ceiling, also under a slope (room for crown molding). Shift up (the up arrow next to Off ceiling under a cabinet) moves a cabinet up to this line.</div>
    <div class="note">Shows in the 3D view (Layers › Ceiling).</div></div>`;
}
// The sides that can make up the room's outline (see roomLoop): [{ w, a: [x, y], b: [x, y] }], each wall's ends snapped
// to the corner they meet.
// 0.64.509 (Ayden 2026-12-17, Covered Bridge: "joined walls dont dissapear"): the kitchen had no outline, so its floor
// and ceiling were the box round every wall and the 3D view's "is the camera in a room" test (camInRooms3) went wrong,
// and walls never hid from the yard. Two causes, both now part of how an outline is found:
// - ends that miss each other by up to half a wall's thickness are one corner (the kitchen's back wall stopped at the
//   side wall's face, 2 1/4" short of its centre line); the corner is where the two walls' lines meet.
// - two walls with the same two ends (a hidden open side left under a real wall, like the dining's when it became part
//   of the kitchen) are one side: the shown one is kept.
function roomOutlineWalls(open) {
  const tol = Math.max(0.25, ...S.walls.map(w => (+w.thick || 4) / 2)) + 0.05, ends = [];
  const at = (x, y, w) => {
    let e = ends.find(q => q.w !== w && Math.hypot(q.x - x, q.y - y) <= tol);
    if (!e) { e = { x, y, w, id: ends.length }; ends.push(e); }
    return e;
  };
  const seen = new Map();
  S.walls.slice().sort((p, q) => !!p.hidden - !!q.hidden).forEach(w => {
    const a = at(w.x1, w.y1, w), b = at(w.x2, w.y2, w); if (a === b) return;
    const e = [a.id, b.id].sort().join('|'); if (!seen.has(e)) seen.set(e, { w, a, b });
  });
  let ws = [...seen.values()];
  // 0.64.475 (Ayden 2026-12-16, Covered Bridge master bath: shower pony walls inside the room): a wall with an end that
  // meets no other wall's end (a partition, a pony wall or a T into the middle of another wall) isn't part of the
  // outline; it is left out, again and again, so the room's own closed outline is found with walls inside it too.
  // Before, any such wall made the whole room "no outline" (floor drawn as the box round every wall, ceiling everywhere).
  // 0.64.521 (open: Ayden 2026-12-17, Argil kitchen in the joined house: walls and ceiling gone from inside): a room with
  // an open side (no wall across it) has no closed outline, and pruning took every wall away, so the 3D view read the
  // camera as outside the room. open keeps every wall and closes the gaps instead: the loose ends are joined in pairs,
  // nearest first (a wall standing alone, like an island line, is closed on itself and so changes nothing).
  if (!open) for (let cut = true; cut && ws.length;) {
    const n = new Map(); ws.forEach(s => [s.a, s.b].forEach(e => n.set(e, (n.get(e) || 0) + 1)));
    const keep = ws.filter(s => n.get(s.a) > 1 && n.get(s.b) > 1); cut = keep.length < ws.length; ws = keep;
  }
  // A corner whose walls miss each other sits where their lines cross.
  const lines = new Map(); ws.forEach(s => [s.a, s.b].forEach(e => (lines.get(e) || lines.set(e, []).get(e)).push(s.w)));
  const pt = e => {
    const L = lines.get(e) || [];
    if (L.length === 2) {
      const [p, q] = L, d1x = p.x2 - p.x1, d1y = p.y2 - p.y1, d2x = q.x2 - q.x1, d2y = q.y2 - q.y1, den = d1x * d2y - d1y * d2x;
      if (Math.abs(den) > 1e-6) { const t = ((q.x1 - p.x1) * d2y - (q.y1 - p.y1) * d2x) / den, x = p.x1 + d1x * t, y = p.y1 + d1y * t; const d = Math.hypot(x - e.x, y - e.y); if (d > 0.01 && d <= tol * 2) return [x, y]; }
    }
    return [e.x, e.y];
  };
  const P = new Map(), out = ws.map(s => ({ w: s.w, a: P.get(s.a) || P.set(s.a, pt(s.a)).get(s.a), b: P.get(s.b) || P.set(s.b, pt(s.b)).get(s.b) }));
  if (open) {
    const n = new Map(); ws.forEach(s => [s.a, s.b].forEach(e => n.set(e, (n.get(e) || 0) + 1)));
    const loose = [...n.keys()].filter(e => n.get(e) === 1), pairs = [];
    loose.forEach((e, i) => loose.slice(i + 1).forEach(f => pairs.push([Math.hypot(e.x - f.x, e.y - f.y), e, f])));
    const done = new Set(); pairs.sort((x, y) => x[0] - y[0]).forEach(([, e, f]) => { if (done.has(e) || done.has(f)) return; done.add(e); done.add(f); out.push({ w: null, a: P.get(e), b: P.get(f) }); });
  }
  return out;
}
// The room outline when its walls close into a loop, else null.
function roomLoop() {
  const ws = roomOutlineWalls();
  if (ws.length < 3) return null;
  const pts = [ws[0].a, ws[0].b], used = new Set([0]);
  while (used.size < ws.length) {
    const end = pts[pts.length - 1], i = ws.findIndex((s, j) => !used.has(j) && (s.a === end || s.b === end));
    if (i < 0) return null; used.add(i); const s = ws[i]; pts.push(s.a === end ? s.b : s.a);
  }
  if (pts[0] !== pts[pts.length - 1]) return null;
  const loop = pts.slice(0, -1).map(p => [p[0], p[1]]);
  // 0.64.671 (Ayden 2026-12-22, Tracy Argyle: no ceiling over the nook once its wall lined up with the kitchen's): a
  // closed loop of only some walls (the great room alone, the kitchen and nook joined to it at a T) is not the room's
  // outline when one of the room's walls stands wholly outside it; then there is no outline, as for any open room.
  const out = S.walls.some(w => { if (w.hidden || w.island) return false;
    const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2, L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1, o = (+w.thick || 4) / 2 + 1, ox = -(w.y2 - w.y1) / L * o, oy = (w.x2 - w.x1) / L * o;
    return !vInPoly(mx + ox, my + oy, loop) && !vInPoly(mx - ox, my - oy, loop); });
  return out ? null : loop;
}
function vInPoly(x, y, P) { let a = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) a = !a; } return a; }
/* ----- 0.64.105: stepped ceiling (Ayden 2026-12-01: "when i raised the ceiling height on some portions but not others it
   didnt do the drop down idea i was imagining", "the upper walls are that tall but there is a dropdown to go into the
   kitchen"). With no ceiling Height typed and walls of different heights, the ceiling steps with the walls: the room is
   cut into areas along the wall lines, each area is as high as the lowest wall round it (an area with no wall takes
   its neighbours' height), and where two areas meet at different heights a drop face closes the step.
   Half walls and island backs (under 78", or marked island) don't set a ceiling. Room tab › Ceiling lists the areas
   and each one's height can be changed there (kept as a spot in cl.zones, so it stays with that area as walls move).
   Ceiling › Steps: Flat puts one ceiling at the tallest wall, like before. ----- */
const CEIL_WALL_MIN = 78;
const CEIL_GRID = { key: null, val: null };
function ceilTallest() { return S.walls.length ? Math.max(...S.walls.map(w => +w.height || 96)) : 96; }
function ceilStepsOn(cl) { cl = cl || roomCeiling(); return !(+cl.h > 0) && cl.steps !== 'flat' && !(cl.slope && cl.slope !== 'none'); }
function ceilGrid() {
  const cl = roomCeiling(), rm = curRoom() || {};
  const key = JSON.stringify([rm.id, S.walls.map(w => [w.x1, w.y1, w.x2, w.y2, w.height, w.thick, w.hidden, w.island]), cl.h, cl.steps, cl.slope, cl.zones]);
  if (CEIL_GRID.key === key) return CEIL_GRID.val;
  CEIL_GRID.key = key; CEIL_GRID.val = null;
  if (!S.walls.length || !ceilStepsOn(cl)) return null;
  const ws = S.walls.filter(w => !w.hidden && !w.island && (+w.height || 96) >= CEIL_WALL_MIN);
  if (new Set(ws.map(w => Math.round((+w.height || 96) * 8))).size < 2) return null;
  const all = S.walls.flatMap(w => [[w.x1, w.y1], [w.x2, w.y2]]);
  // Area lines: the room's edges and every ceiling wall's ends, lines closer than 6" taken as one.
  const lines = (vals, a0, a1) => { const out = [a0];
    [...new Set(vals)].filter(v => v > a0 && v < a1).sort((p, q) => p - q).forEach(v => { if (v - out[out.length - 1] >= 6) out.push(v); });
    if (a1 - out[out.length - 1] < 6 && out.length > 1) out[out.length - 1] = a1; else out.push(a1); return out; };
  const X0 = Math.min(...all.map(p => p[0])), X1 = Math.max(...all.map(p => p[0])), Y0 = Math.min(...all.map(p => p[1])), Y1 = Math.max(...all.map(p => p[1]));
  if (X1 - X0 < 12 || Y1 - Y0 < 12) return null;
  const xs = lines(ws.flatMap(w => [w.x1, w.x2]), X0, X1), ys = lines(ws.flatMap(w => [w.y1, w.y2]), Y0, Y1), nx = xs.length - 1, ny = ys.length - 1;
  const loop = roomLoop();
  const inside = (i, j) => { if (!loop) return true; const x0 = xs[i], x1 = xs[i + 1], y0 = ys[j], y1 = ys[j + 1];
    // Inside if any of a few spots in the area is in the room (an angled wall can cut an area).
    return [[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]].some(([a, b]) => vInPoly(x0 + (x1 - x0) * a, y0 + (y1 - y0) * b, loop)); };
  const H = [], acc = [];
  for (let i = 0; i < nx; i++) { H.push([]); acc.push([]); for (let j = 0; j < ny; j++) { H[i].push(inside(i, j) ? 0 : null); acc[i].push({}); } }
  // Each wall's length along an area's sides, by wall height. Points past an area's corners don't count, so a wall
  // that only touches a corner gives that area nothing.
  ws.forEach(w => {
    const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1); if (L < 1) return;
    const n = Math.max(1, Math.ceil(L / 2)), e = (+w.thick || 4) + 1, h = +w.height || 96;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, px = w.x1 + (w.x2 - w.x1) * t, py = w.y1 + (w.y2 - w.y1) * t;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        if (H[i][j] === null) continue;
        const x0 = xs[i], x1 = xs[i + 1], y0 = ys[j], y1 = ys[j + 1];
        const on = (px >= x0 - e && px <= x1 + e && py > y0 + 1 && py < y1 - 1) || (py >= y0 - e && py <= y1 + e && px > x0 + 1 && px < x1 - 1);
        if (on) acc[i][j][h] = (acc[i][j][h] || 0) + L / n;
      }
    }
  });
  // 0.64.665 (Ayden 2026-12-22, Tracy Argyle: "this ceiling is way to tall", "it should have been the same height as
  // this"): the room's walls also cut it into parts closed off from each other (a kitchen behind a tall header wall with
  // a wide walkway in it, an office). Each wall's length along each side of each area, by height, says which sides are
  // closed by a wall.
  const side = [], sideD = []; for (let i = 0; i < nx; i++) { side.push([]); sideD.push([]); for (let j = 0; j < ny; j++) { side[i].push([{}, {}, {}, {}]); sideD[i].push([{}, {}, {}, {}]); } }   // left, right, bottom, top; sideD: drawn (not hidden) walls only
  ws.forEach(w => {
    const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1); if (L < 1) return;
    const n = Math.max(1, Math.ceil(L / 2)), e = (+w.thick || 4) / 2 + 1, h = +w.height || 96;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, px = w.x1 + (w.x2 - w.x1) * t, py = w.y1 + (w.y2 - w.y1) * t;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        if (H[i][j] === null) continue;
        const x0 = xs[i], x1 = xs[i + 1], y0 = ys[j], y1 = ys[j + 1], add = s => { side[i][j][s][h] = (side[i][j][s][h] || 0) + L / n; if (!w.hidden) sideD[i][j][s][h] = (sideD[i][j][s][h] || 0) + L / n; };
        if (py > y0 && py < y1) { if (Math.abs(px - x0) <= e) add(0); if (Math.abs(px - x1) <= e) add(1); }
        if (px > x0 && px < x1) { if (Math.abs(py - y0) <= e) add(2); if (Math.abs(py - y1) <= e) add(3); }
      }
    }
  });
  const best = o => { let b = 0, bw = 0; Object.keys(o).forEach(k => { const v = o[k], h = +k; if (v > bw + 0.01 || (Math.abs(v - bw) <= 0.01 && h > b)) { b = h; bw = v; } }); return b; };
  // An area is as high as its lowest wall (at least 6" of it along a side), so the ceiling always closes on its walls:
  // a taller wall just carries on up past a lower ceiling, a lower wall would leave a gap over it.
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (H[i][j] !== null) { const hs = Object.keys(acc[i][j]).filter(k => acc[i][j][k] >= 6).map(Number); H[i][j] = hs.length ? Math.min(...hs) : 0; }
  // Areas with no wall take the height their neighbours share the most edge with.
  for (let pass = 0; pass < nx + ny + 2; pass++) {
    let changed = false; const next = H.map(r => r.slice());
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      if (H[i][j] !== 0) continue; const o = {};
      [[i - 1, j, ys[j + 1] - ys[j]], [i + 1, j, ys[j + 1] - ys[j]], [i, j - 1, xs[i + 1] - xs[i]], [i, j + 1, xs[i + 1] - xs[i]]].forEach(([a, b, len]) => {
        const h = H[a] && H[a][b]; if (h) o[h] = (o[h] || 0) + len; });
      const h = best(o); if (h) { next[i][j] = h; changed = true; }
    }
    for (let i = 0; i < nx; i++) H[i] = next[i];
    if (!changed) break;
  }
  const Hmax = ceilTallest();
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (H[i][j] === 0) H[i][j] = Hmax;
  // 0.64.665: where the walls close the room into two or more parts, each part is one height: the lowest height that
  // at least a quarter of the walls round it have (by length), so a tall wall shared with the next part doesn't lift it,
  // and a short piece of low wall doesn't drop it. Before, an area by a tall wall took that wall's height even
  // when the rest of its part was lower (the kitchen beside a 14' header with its walkway went up to 14').
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0), shut = (i, j, s, len) => sum(side[i][j][s]) >= len / 2;
  const part = H.map(r => r.map(() => -1)), parts = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    if (H[i][j] === null || part[i][j] >= 0) continue;
    const tally = {}, st = [[i, j]], cells = []; part[i][j] = parts.length;
    while (st.length) {
      const [p, q] = st.pop(); cells.push([p, q]);
      const dy = ys[q + 1] - ys[q], dx = xs[p + 1] - xs[p];
      [[p - 1, q, 0, dy], [p + 1, q, 1, dy], [p, q - 1, 2, dx], [p, q + 1, 3, dx]].forEach(([u, v, s, len]) => {
        const out = u < 0 || v < 0 || u >= nx || v >= ny || H[u][v] === null;
        if (out || shut(p, q, s, len)) { Object.keys(side[p][q][s]).forEach(h => { tally[h] = (tally[h] || 0) + side[p][q][s][h]; }); return; }
        if (part[u][v] < 0) { part[u][v] = parts.length; st.push([u, v]); }
      });
    }
    const all = sum(tally), hs = Object.keys(tally).map(Number).filter(k => tally[k] >= all / 4);
    parts.push({ cells, h: hs.length ? Math.min(...hs) : 0 });
  }
  if (parts.length > 1) parts.forEach(pt => { if (pt.h) pt.cells.forEach(([i, j]) => { H[i][j] = pt.h; }); });
  // 0.64.665 (Ayden 2026-12-22, Tracy Argyle: "bay side pops up through window"): a room whose walls make more than one
  // loop (a whole floor drawn as one room) has no single outline, so every area of the box round its walls was taken as
  // inside, and a ceiling was drawn out in the yard (seen through the upper windows). Without an outline, the areas
  // reached from the box's edge without crossing a wall (shown or open side) are outside.
  let inRoom = loop ? (x, y) => vInPoly(x, y, loop) : null;
  if (!loop) {
    // A 3" raster of the box: wall squares are closed (every wall, open sides too, so doorways and gaps between wall
    // ends up to half a wall's thickness don't let the outside in), flooded from the box's edge.
    const R = 3, gw = Math.ceil((X1 - X0) / R) + 1, gh = Math.ceil((Y1 - Y0) / R) + 1, cell = new Uint8Array(gw * gh);   // 1 wall, 2 outside
    S.walls.filter(w => !w.island).forEach(w => {
      const r = (+w.thick || 4) / 2 + 1.6, dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy || 1;
      const a0 = Math.max(0, Math.floor((Math.min(w.x1, w.x2) - r - X0) / R)), a1 = Math.min(gw - 1, Math.ceil((Math.max(w.x1, w.x2) + r - X0) / R));
      const b0 = Math.max(0, Math.floor((Math.min(w.y1, w.y2) - r - Y0) / R)), b1 = Math.min(gh - 1, Math.ceil((Math.max(w.y1, w.y2) + r - Y0) / R));
      for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) {
        const x = X0 + (a + 0.5) * R, y = Y0 + (b + 0.5) * R, t = Math.max(0, Math.min(1, ((x - w.x1) * dx + (y - w.y1) * dy) / L2));
        if (Math.hypot(w.x1 + t * dx - x, w.y1 + t * dy - y) <= r) cell[b * gw + a] = 1;
      }
    });
    const st = [];
    for (let a = 0; a < gw; a++) for (let b = 0; b < gh; b++) if ((a === 0 || b === 0 || a === gw - 1 || b === gh - 1) && !cell[b * gw + a]) { cell[b * gw + a] = 2; st.push(b * gw + a); }
    while (st.length) {
      const k = st.pop(), a = k % gw, b = (k - a) / gw;
      [[a - 1, b], [a + 1, b], [a, b - 1], [a, b + 1]].forEach(([u, v]) => { if (u >= 0 && v >= 0 && u < gw && v < gh && !cell[v * gw + u]) { cell[v * gw + u] = 2; st.push(v * gw + u); } });
    }
    const out = (x, y) => { const a = Math.min(gw - 1, Math.max(0, Math.floor((x - X0) / R))), b = Math.min(gh - 1, Math.max(0, Math.floor((y - Y0) / R))); return cell[b * gw + a]; };
    // An area is outside when none of a few spots in it is in the room (an angled wall can cut an area).
    const outA = (i, j) => { const x0 = xs[i], x1 = xs[i + 1], y0 = ys[j], y1 = ys[j + 1];
      return ![[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]].some(([p, q]) => out(x0 + (x1 - x0) * p, y0 + (y1 - y0) * q) === 0); };
    const gone = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (H[i][j] !== null && outA(i, j)) gone.push([i, j]);
    // A room with an open side (the outside reaches everywhere) is left as it was.
    if (gone.length && H.some((r, i) => r.some((h, j) => h !== null && !gone.some(g => g[0] === i && g[1] === j)))) { gone.forEach(([i, j]) => { H[i][j] = null; }); inRoom = (x, y) => out(x, y) !== 2; }
  }
  // Areas: the joined spots of one height. A height typed for an area (cl.zones, a plan spot) changes all of it.
  const areaOf = H.map(r => r.map(() => -1)), areas = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    if (H[i][j] === null || areaOf[i][j] >= 0) continue;
    const a = { h: H[i][j], auto: H[i][j], cells: [] }, st = [[i, j]]; areaOf[i][j] = areas.length;
    while (st.length) { const [p, q] = st.pop(); a.cells.push([p, q]);
      [[p - 1, q], [p + 1, q], [p, q - 1], [p, q + 1]].forEach(([u, v]) => { if (u >= 0 && v >= 0 && u < nx && v < ny && areaOf[u][v] < 0 && H[u][v] === a.h) { areaOf[u][v] = areas.length; st.push([u, v]); } }); }
    // The area's spot: the middle of its biggest part.
    const big = a.cells.reduce((m, c) => { const s = (xs[c[0] + 1] - xs[c[0]]) * (ys[c[1] + 1] - ys[c[1]]); return s > m.s ? { s, c } : m; }, { s: -1, c: null }).c;
    a.x = (xs[big[0]] + xs[big[0] + 1]) / 2; a.y = (ys[big[1]] + ys[big[1] + 1]) / 2;
    a.bx = (Math.min(...a.cells.map(c => xs[c[0]])) + Math.max(...a.cells.map(c => xs[c[0] + 1]))) / 2;
    a.by = (Math.min(...a.cells.map(c => ys[c[1]])) + Math.max(...a.cells.map(c => ys[c[1] + 1]))) / 2;
    a.area = a.cells.reduce((s, c) => s + (xs[c[0] + 1] - xs[c[0]]) * (ys[c[1] + 1] - ys[c[1]]), 0);
    areas.push(a);
  }
  const cellAt = (x, y) => { let i = xs.findIndex((v, k) => k < nx && x <= xs[k + 1]); if (i < 0) i = nx - 1; let j = ys.findIndex((v, k) => k < ny && y <= ys[k + 1]); if (j < 0) j = ny - 1; return [i, j]; };
  (cl.zones || []).forEach(z => { if (!(+z.h > 0)) return; const [i, j] = cellAt(+z.x, +z.y), k = areaOf[i] && areaOf[i][j]; if (k >= 0) { areas[k].h = +z.h; areas[k].zone = z; } });
  areas.forEach(a => a.cells.forEach(([i, j]) => { H[i][j] = a.h; }));
  // 0.64.669 (Ayden 2026-12-22, Tracy Argyle: a gap at the top corner showed outside): the lowest wall along each side of
  // each area (6" of it at least), so a ceiling higher than a wall on the room's edge closes down to it (vCeilSteps3d).
  const sideLo = side.map(r => r.map(c => c.map(o => { const hs = Object.keys(o).filter(k => o[k] >= 6).map(Number); return hs.length ? Math.min(...hs) : null; })));
  CEIL_GRID.val = { xs, ys, nx, ny, H, areas, areaOf, cellAt, loop, inRoom, sideLo, sideD };
  return CEIL_GRID.val;
}
// The ceiling height over a plan spot: the typed Height, else the stepped ceiling's area there, else the tallest wall.
function ceilAt(x, y) {
  const cl = roomCeiling(); if (+cl.h > 0) return +cl.h;
  const g = ceilGrid(); if (!g) return ceilTallest();
  const [i, j] = g.cellAt(x, y), h = g.H[i][j]; return h > 0 ? h : ceilTallest();
}
// Ceiling areas for the Room tab: biggest first, with a name from where they sit in the plan.
function ceilAreas() {
  const g = ceilGrid(); if (!g) return [];
  const X0 = g.xs[0], X1 = g.xs[g.nx], Y0 = g.ys[0], Y1 = g.ys[g.ny];
  const where = a => { const fx = (a.bx - X0) / (X1 - X0 || 1), fy = (a.by - Y0) / (Y1 - Y0 || 1);
    const v = fy < 0.34 ? 'top' : fy > 0.66 ? 'bottom' : '', hz = fx < 0.34 ? 'left' : fx > 0.66 ? 'right' : '';
    return v && hz ? `${v} ${hz}` : v || hz || 'middle'; };
  return g.areas.map((a, k) => ({ ...a, k, name: where(a) }));
}
function ceilAreasHtml(cl) {
  const A = ceilAreas(); if (A.length < 2) return '';
  return `<div class="eyebrow">Ceiling areas</div><div class="autogrid">${A.map(a => fld(`At the ${a.name} (${Math.round(a.area / 144)} sq ft)${a.zone ? ', yours' : ''}`, 'rczone:' + a.k, 'h', a.h, 'len')).join('')}</div>
    <div class="note show">The ceiling steps with the walls: each area is as high as the walls round it, with a drop where two areas meet. Change an area's height here.${(cl.zones || []).length ? ' <button class="btn sm" data-act="v-ceil-zones-reset">Follow the walls again</button>' : ''}</div>`;
}
// rczone:<area number> in forms.js: the area's height, typed in, kept as a spot inside that area.
function ceilZoneRef(id) {
  return { get h() { const a = ceilAreas()[+id]; return a ? a.h : ''; },
    set h(v) { const a = ceilAreas()[+id], cl = roomCeiling(), r = curRoom(); if (!a || !r) return; r.ceiling = cl;
      cl.zones = (cl.zones || []).filter(z => { const g = ceilGrid(), [i, j] = g.cellAt(+z.x, +z.y); return g.areaOf[i][j] !== a.k; });
      if (v > 0 && Math.abs(v - a.auto) > 0.01) cl.zones.push({ x: Math.round(a.x * 100) / 100, y: Math.round(a.y * 100) / 100, h: v });
      if (!cl.zones.length) delete cl.zones; } };
}
// The stepped ceiling in 3D: each area's ceiling facing down, and a drop face where a higher area meets a lower one,
// facing the higher side (from the tall part of the room you see the drop down to the low ceiling).
function vCeilSteps3d(g, material) {
  // 0.64.125 (Ayden 2026-12-01: "3d view doesnt remove the stepped walls"): the drops are their own mesh, so the
  // cutaway can hide them when you look down into the room from above (view3d.js wallCut3).
  const pos = [], dpos = [], top = { v: 0 }, tri = (a, b, c, n, out = pos) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * n[0] + cy * n[1] + cz * n[2] < 0) [b, c] = [c, b];
    out.push(...a, ...b, ...c);
  };
  const quad = (a, b, c, d, n, out) => { tri(a, b, c, n, out); tri(a, c, d, n, out); };
  const { xs, ys, nx, ny, H, inRoom } = g;
  // 0.64.107: stairs' openings are left out of the ceiling here too.
  const holes = typeof stairHoles === 'function' ? stairHoles('stair').map(h => h.map(p => [p.x, p.y])) : [];
  const inHole = (x, y) => holes.some(h => vInPoly(x, y, h));
  const cuts = (a, b, k) => [a, ...[...new Set(holes.flat().map(p => p[k]).filter(v => v > a + 0.01 && v < b - 0.01))].sort((p, q) => p - q), b];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const h = H[i][j]; if (!(h > 0)) continue;
    const x0 = xs[i], x1 = xs[i + 1], y0 = ys[j], y1 = ys[j + 1];
    // An area an angled wall cuts is filled in small squares inside the room only.
    const cut = inRoom && ![[x0, y0], [x1, y0], [x0, y1], [x1, y1]].every(([x, y]) => inRoom(x + (x < (x0 + x1) / 2 ? 0.5 : -0.5), y + (y < (y0 + y1) / 2 ? 0.5 : -0.5)));
    const m = cut ? Math.max(1, Math.min(24, Math.ceil(Math.max(x1 - x0, y1 - y0) / 6))) : 1;
    const gx = cut ? Array.from({ length: m + 1 }, (_, k) => x0 + (x1 - x0) * k / m) : cuts(x0, x1, 0), gy = cut ? Array.from({ length: m + 1 }, (_, k) => y0 + (y1 - y0) * k / m) : cuts(y0, y1, 1);
    for (let a = 0; a < gx.length - 1; a++) for (let b = 0; b < gy.length - 1; b++) {
      const ax = gx[a], bx = gx[a + 1], ay = gy[b], by = gy[b + 1];
      if (cut && !inRoom((ax + bx) / 2, (ay + by) / 2)) continue;
      if (holes.length && inHole((ax + bx) / 2, (ay + by) / 2)) continue;
      quad([ax, h, ay], [bx, h, ay], [bx, h, by], [ax, h, by], [0, -1, 0]);
    }
    // 0.64.669: on the room's edge (nothing past it), a wall lower than this ceiling: the ceiling's edge comes down to it.
    if (g.sideLo) [[i - 1, j, 0], [i + 1, j, 1], [i, j - 1, 2], [i, j + 1, 3]].forEach(([u, w, sd]) => {
      const lo = g.sideLo[i][j][sd]; if (!(lo > 0) || lo > h - 0.5) return;
      if (u >= 0 && w >= 0 && u < nx && w < ny && H[u][w] > 0) return;
      const n = sd === 0 ? [1, 0, 0] : sd === 1 ? [-1, 0, 0] : sd === 2 ? [0, 0, 1] : [0, 0, -1];
      if (sd < 2) { const x = sd === 0 ? x0 : x1; quad([x, lo, y0], [x, lo, y1], [x, h, y1], [x, h, y0], n, dpos); }
      else { const y = sd === 2 ? y0 : y1; quad([x0, lo, y], [x1, lo, y], [x1, h, y], [x0, h, y], n, dpos); }
      top.v = Math.max(top.v, h);
    });
    // Drops on the right and bottom sides (each shared side once).
    // 0.64.669 (Tracy Argyle: an opening up on the wall between the stairs and the office showed the drop, not black): a
    // drawn wall as tall as the higher ceiling along that side already closes it; the drop would stand inside the wall.
    const walled = (sd, hi, len) => g.sideD && Object.keys(g.sideD[i][j][sd]).filter(k => +k >= hi - 0.5).reduce((a, k) => a + g.sideD[i][j][sd][k], 0) >= len - 2;
    const r = i + 1 < nx && !walled(1, Math.max(h, H[i + 1][j] || 0), y1 - y0) ? H[i + 1][j] : null, d = j + 1 < ny && !walled(3, Math.max(h, H[i][j + 1] || 0), x1 - x0) ? H[i][j + 1] : null;
    if (r > 0 && Math.abs(r - h) > 0.01) { const lo = Math.min(h, r), hi = Math.max(h, r); quad([x1, lo, y0], [x1, lo, y1], [x1, hi, y1], [x1, hi, y0], [h > r ? -1 : 1, 0, 0], dpos); top.v = Math.max(top.v, hi); }
    if (d > 0 && Math.abs(d - h) > 0.01) { const lo = Math.min(h, d), hi = Math.max(h, d); quad([x0, lo, y1], [x1, lo, y1], [x1, hi, y1], [x0, hi, y1], [0, 0, h > d ? -1 : 1], dpos); top.v = Math.max(top.v, hi); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material); mesh.userData.noBounds = true; mesh.userData.wall = true; mesh.userData.ceilSteps = true;
  if (dpos.length) {
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dpos, 3)); dg.computeVertexNormals();
    const dm = new THREE.Mesh(dg, material); dm.userData.noBounds = true; dm.userData.wall = true; dm.userData.ceilDrop = top.v; mesh.add(dm);
  }
  return mesh;
}
// The plan's ceiling drop lines: each side where two areas meet at different heights, labelled "120 | 96" across it.
function ceilDropsSVG(fs) {
  const g = ceilGrid(); if (!g) return '';
  const { xs, ys, nx, ny, H } = g, segs = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const h = H[i][j]; if (!(h > 0)) continue;
    const r = i + 1 < nx ? H[i + 1][j] : null, d = j + 1 < ny ? H[i][j + 1] : null;
    if (r > 0 && Math.abs(r - h) > 0.01) segs.push({ x0: xs[i + 1], y0: ys[j], x1: xs[i + 1], y1: ys[j + 1], a: h, b: r, v: 1 });
    if (d > 0 && Math.abs(d - h) > 0.01) segs.push({ x0: xs[i], y0: ys[j + 1], x1: xs[i + 1], y1: ys[j + 1], a: h, b: d, v: 0 });
  }
  // Skip the part of a drop that runs along a wall (the wall already shows there).
  const onWall = (x, y) => S.walls.some(w => { const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy || 1, t = ((x - w.x1) * dx + (y - w.y1) * dy) / L2; return t >= -0.01 && t <= 1.01 && Math.hypot(w.x1 + t * dx - x, w.y1 + t * dy - y) <= (w.thick || 4) / 2 + 1.5; });
  let out = '';
  segs.forEach(sg => {
    const L = Math.hypot(sg.x1 - sg.x0, sg.y1 - sg.y0), n = Math.max(1, Math.ceil(L / 2)); let run = null; const parts = [];
    for (let k = 0; k <= n; k++) { const t = k / n, x = sg.x0 + (sg.x1 - sg.x0) * t, y = sg.y0 + (sg.y1 - sg.y0) * t, free = k < n && !onWall(x + (sg.x1 - sg.x0) / n / 2, y + (sg.y1 - sg.y0) / n / 2);
      if (free && run === null) run = t; if (!free && run !== null) { parts.push([run, t]); run = null; } }
    parts.forEach(([a, b]) => {
      const ax = sg.x0 + (sg.x1 - sg.x0) * a, ay = sg.y0 + (sg.y1 - sg.y0) * a, bx = sg.x0 + (sg.x1 - sg.x0) * b, by = sg.y0 + (sg.y1 - sg.y0) * b;
      out += `<line class="p-ceildrop nss" x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}"><title>Ceiling drop: ${fmtLen(Math.max(sg.a, sg.b))} to ${fmtLen(Math.min(sg.a, sg.b))}</title></line>`;
      if (Math.hypot(bx - ax, by - ay) > 18) { const mx = (ax + bx) / 2, my = (ay + by) / 2, o = fs * 0.9;
        out += sg.v ? `<text class="p-ceildrop-t" x="${mx - o}" y="${my}" font-size="${fs * 0.75}" text-anchor="end" dominant-baseline="middle">${fmtLen(sg.a)}</text><text class="p-ceildrop-t" x="${mx + o}" y="${my}" font-size="${fs * 0.75}" dominant-baseline="middle">${fmtLen(sg.b)}</text>`
          : `<text class="p-ceildrop-t" x="${mx}" y="${my - o}" font-size="${fs * 0.75}" text-anchor="middle">${fmtLen(sg.a)}</text><text class="p-ceildrop-t" x="${mx}" y="${my + o}" font-size="${fs * 0.75}" text-anchor="middle" dominant-baseline="hanging">${fmtLen(sg.b)}</text>`; }
    });
  });
  return out ? `<g class="p-ceildrops" pointer-events="none">${out}</g>` : '';
}
function vCeiling3d(v, material) {
  const pts = []; S.walls.forEach(w => pts.push([w.x1, w.y1], [w.x2, w.y2])); if (!pts.length) return null;
  const sg = ceilGrid(); if (sg) return vCeilSteps3d(sg, material);
  const cl = roomCeiling(), H = +cl.h > 0 ? +cl.h : Math.max(...S.walls.map(w => w.height || 96));
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const loop = roomLoop(), slope = cl.slope && cl.slope !== 'none' ? cl.slope : null, low = +cl.low > 0 ? +cl.low : 48, run = +cl.run > 0 ? +cl.run : 60;
  const hAt = (x, y) => { if (!slope) return H; const d = slope === 'N' ? y - y0 : slope === 'S' ? y1 - y : slope === 'W' ? x - x0 : x1 - x; return d >= run ? H : low + (H - low) * Math.max(0, d) / run; };
  // 0.64.107: the openings stairs go up through are left out (the grid also runs along their edges, so they're clean).
  const holes = typeof stairHoles === 'function' ? stairHoles('stair').map(h => h.map(p => [p.x, p.y])) : [];
  const n = slope || loop || holes.length ? 40 : 1, pos = [];
  const lines = (a, b, k) => [...new Set([...Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), ...holes.flat().map(p => p[k]).filter(v => v > a && v < b)].map(v => Math.round(v * 1000) / 1000))].sort((p, q) => p - q);
  const gx = lines(x0, x1, 0), gy = lines(y0, y1, 1);
  for (let i = 0; i < gx.length - 1; i++) for (let j = 0; j < gy.length - 1; j++) {
    const ax = gx[i], bx = gx[i + 1], ay = gy[j], by = gy[j + 1];
    if (bx - ax < 0.001 || by - ay < 0.001) continue;
    if (holes.some(h => vInPoly((ax + bx) / 2, (ay + by) / 2, h))) continue;
    // 0.64.512: a cell the outline crosses is cut to the outline (ceilCut), not kept or dropped whole by its centre.
    const cell = loop ? ceilCut(loop, ax, ay, bx, by) : [[[ax, ay], [bx, ay], [ax, by]], [[bx, ay], [bx, by], [ax, by]]];
    // Triangles facing down, so the ceiling shows from inside the room.
    cell.forEach(t => t.forEach(([x, y]) => pos.push(x, hAt(x, y), y)));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  // 0.64.508: tongue and groove boards (ceilTG): one picture per 8 boards, the boards running the way picked.
  const tg = +cl.tg > 0 ? +cl.tg : 0;
  if (tg) { const rep = tg * 8, along = cl.tgDir === 'y', uv = []; for (let i = 0; i < pos.length; i += 3) uv.push((along ? pos[i + 2] : pos[i]) / rep, (along ? pos[i] : pos[i + 2]) / rep); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
  const m = new THREE.Mesh(g, tg ? ceilTG3(material) : material); m.userData.noBounds = true; m.userData.wall = true; return m;
}
/* 0.64.512 (Ayden 2026-12-17, Covered Bridge dining: "lighting affects these corners and all seams in the dining room"):
   the ceiling is a grid of cells over the room's box (so a sloped ceiling can bend), and a cell was kept whole when its
   centre was in the outline and dropped whole when not. Along a wall off the grid lines (any wall not on the box's edge,
   every angled wall) that left a saw-tooth gap of up to half a cell (about 4") between the ceiling and the wall top, and
   the low sun came through it: bright streaks along the top of the walls and down the seams, and stacked triangles where
   the teeth were. Seen only since 0.64.509 gave the joined kitchen + dining a real outline (before, its ceiling was the
   whole box). Now a cell the outline crosses is cut to it exactly (the cell is clipped to the outline: Sutherland-Hodgman
   against the cell's four sides, then triangulated), so the ceiling meets every wall's centre line, under its top, in
   every room, every view (3D, Realistic, Walk, walk file, Photo and Blender take this mesh). Returns triangles. */
function ceilCut(loop, ax, ay, bx, by) {
  const full = [[[ax, ay], [bx, ay], [ax, by]], [[bx, ay], [bx, by], [ax, by]]];
  const inCell = ([x, y]) => x > ax && x < bx && y > ay && y < by;
  const corners = [[ax, ay], [bx, ay], [bx, by], [ax, by]].map(([x, y]) => vInPoly(x, y, loop));
  // Whole cell in (all four corners in, no outline corner inside it, no outline edge across it) or whole cell out.
  const crosses = loop.some((p, i) => { const q = loop[(i + 1) % loop.length];
    return inCell(p) || [[ax, ay, bx, ay], [bx, ay, bx, by], [bx, by, ax, by], [ax, by, ax, ay]].some(([x1, y1, x2, y2]) => {
      const d = (q[0] - p[0]) * (y2 - y1) - (q[1] - p[1]) * (x2 - x1); if (Math.abs(d) < 1e-9) return false;
      const t = ((x1 - p[0]) * (y2 - y1) - (y1 - p[1]) * (x2 - x1)) / d, u = ((x1 - p[0]) * (q[1] - p[1]) - (y1 - p[1]) * (q[0] - p[0])) / d;
      return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6; }); });
  if (!crosses) return corners.every(Boolean) || vInPoly((ax + bx) / 2, (ay + by) / 2, loop) ? full : [];
  let P = loop.map(p => [p[0], p[1]]);
  const clip = (inside, cut) => { const out = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ia = inside(a), ib = inside(b);
    if (ia) out.push(a); if (ia !== ib) out.push(cut(a, b)); } P = out; };
  const lerpX = (a, b, x) => [x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])], lerpY = (a, b, y) => [a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]), y];
  clip(p => p[0] >= ax, (a, b) => lerpX(a, b, ax)); if (P.length) clip(p => p[0] <= bx, (a, b) => lerpX(a, b, bx));
  if (P.length) clip(p => p[1] >= ay, (a, b) => lerpY(a, b, ay)); if (P.length) clip(p => p[1] <= by, (a, b) => lerpY(a, b, by));
  P = P.filter((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
  if (P.length < 3) return [];
  const tris = THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p[0], p[1])), []);
  // Same winding as the whole cells (facing down).
  const sgn = (ax2, ay2, bx2, by2, cx, cy) => (bx2 - ax2) * (cy - ay2) - (by2 - ay2) * (cx - ax2);
  return tris.map(([i, j, k]) => { const a = P[i], b = P[j], c = P[k]; return sgn(...a, ...b, ...c) > 0 ? [a, b, c] : [a, c, b]; });
}
// 0.64.508 (Ayden 2026-12-17, Covered Bridge ID-5.1 "tongue/groove between beams", painted P2): a ceiling of painted
// tongue and groove boards (Room tab › Ceiling › Tongue and groove, the board's face width; Boards run). The ceiling's
// own paint with a V groove between boards and a little board to board variation, in 3D, Realistic, Walk and walk files
// (a picture made here, like the painted floors). Flat ceilings; a stepped or areas ceiling stays plain.
function ceilTG3(base) {
  const c = ceilTG3.c || (ceilTG3.c = new Map()); if (c.has(base)) return c.get(base);
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d');
  const bw = N / 8;
  for (let b = 0; b < 8; b++) { const k = 236 + ((b * 37) % 7) - 3; x.fillStyle = `rgb(${k},${k},${k})`; x.fillRect(0, b * bw, N, bw); }
  for (let b = 0; b < 8; b++) { const y = b * bw; x.fillStyle = 'rgb(120,120,120)'; x.fillRect(0, y, N, 2); x.fillStyle = 'rgb(180,180,180)'; x.fillRect(0, y + 2, N, 2); x.fillStyle = 'rgb(255,255,255)'; x.fillRect(0, y - 2, N, 2); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  // Same color objects as the ceiling look, so the Realistic light's changes to its glow (real3d.js) reach it too.
  const m = base.clone(); m.map = t; if (base.color) m.color = base.color; if (base.emissive) { m.emissive = base.emissive; m.emissiveMap = t; } m.needsUpdate = true;
  c.set(base, m); return m;
}

/* ----- V18: glass hidden (Layers › Glass) shows the shelves behind glass doors in elevation ----- */
function vGlassInside(c, f, ds, x, y, w, h) {
  if (typeof layers3d !== 'function' || layers3d().glass !== false || f.type !== 'door') return '';
  if (!dsHasInlay(ds)) return '';
  let zs = []; try { const p = effParams(c), lay = interiorLayout(c, p); zs = shelfHeights(lay, Math.max(0, p.shelfCount | 0)); } catch (_) { return ''; }
  return zs.filter(z => z > f.z0 + 0.5 && z < f.z1 - 0.5).map(z => `<rect class="ev-shelf nss" x="${x + 1}" y="${y + (f.z1 - z) - 0.75}" width="${w - 2}" height="0.75"/>`).join('');
}

/* ----- V19 + V15: line styles per drawing layer, and drawing templates that save them with the dimension and layer picks ----- */
const DRAW_LAYERS = [['walls', 'Walls', '.ev-wall,.wallpoly'], ['fronts', 'Doors and fronts', '.ev-front,.p-front'], ['boxes', 'Cabinet boxes', '.ev-box'], ['swings', 'Door swings', '.ev-swing,.p-swing'], ['dims', 'Dimensions', '.dimln'], ['inside', 'Inside lines', '.ev-inner'], ['tops', 'Countertops', '.ev-top'], ['molding', 'Molding', '.ev-mold']];
const DASHES = { solid: 'none', dashed: '6 4', dotted: '1.5 3', long: '12 5' };
let DRAW_STYLE = {}; try { DRAW_STYLE = JSON.parse(localStorage.getItem(KEY + '.drawStyle') || '{}') || {}; } catch (_) {}
let DRAW_TPLS = []; shopLoad('drawTpls', v => { if (Array.isArray(v)) DRAW_TPLS = v; });
function applyDrawStyle() {
  let st = document.getElementById('drawstyle'); if (!st) { st = document.createElement('style'); st.id = 'drawstyle'; document.head.appendChild(st); }
  st.textContent = DRAW_LAYERS.map(([k, , sel]) => { const d = DRAW_STYLE[k]; if (!d) return ''; const r = [];
    if (d.color) r.push(`stroke:${d.color}`); if (+d.w > 0) r.push(`stroke-width:${+d.w}px`); if (d.dash && DASHES[d.dash]) r.push(`stroke-dasharray:${DASHES[d.dash]}`);
    return r.length ? `${sel.split(',').map(s => `svg ${s}`).join(',')}{${r.map(x => x + '!important').join(';')}}` : ''; }).join('\n');
}
function drawStyleCard() {
  const cur = DRAW_TPLS.find(t => t.id === ui.drawTpl);
  return `<div class="card"><div class="cardhead"><h3>${icon('ruler')}Drawing styles</h3><button class="btn" data-act="ds-reset">Reset</button></div><div class="cardbody stack">
    <div class="note">Line color, weight and style for each kind of line in the plan and elevation. Saved on this computer.</div>
    <table class="t dstab"><thead><tr><th>Lines</th><th>Color</th><th>Weight (px)</th><th>Style</th></tr></thead><tbody>${DRAW_LAYERS.map(([k, l]) => { const d = DRAW_STYLE[k] || {};
      return `<tr><td>${l}</td><td><input type="color" class="ds-in" data-k="${k}" data-f="color" value="${esc(d.color || '#333333')}" aria-label="${l} color">${d.color ? ` <button class="btn sm" data-act="ds-nocolor" data-id="${k}" aria-label="Default color">×</button>` : ''}</td>
        <td><input type="number" step="0.25" min="0" class="ds-in" data-k="${k}" data-f="w" value="${esc(String(d.w ?? ''))}" placeholder="Default" aria-label="${l} weight"></td>
        <td><select class="ds-in" data-k="${k}" data-f="dash" aria-label="${l} style"><option value="">Default</option>${Object.keys(DASHES).map(s => `<option value="${s}"${d.dash === s ? ' selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select></td></tr>`; }).join('')}</tbody></table>
    <div class="eyebrow">Drawing templates</div><div class="note">Save these line styles with the dimension and 3D layer picks, and load them on any job.</div>
    <div class="mt-row">${DRAW_TPLS.length ? `<label class="f"><span>Template</span><select class="dt-pick" aria-label="Drawing template">${DRAW_TPLS.map(t => `<option value="${t.id}"${cur && cur.id === t.id ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label><button class="btn primary" data-act="dt-load">Use it</button><button class="btn" data-act="dt-del">${icon('trash')}Delete</button>` : ''}
      <label class="f"><span>Save as</span><input type="text" class="dt-name" placeholder="Shop drawings" aria-label="Template name"></label><button class="btn" data-act="dt-save">${icon('plus')}Save template</button></div></div></div>`;
}
document.addEventListener('change', e => {
  const t = e.target; if (!t.classList) return;
  if (t.classList.contains('ds-in')) { const d = DRAW_STYLE[t.dataset.k] = DRAW_STYLE[t.dataset.k] || {}; d[t.dataset.f] = t.value; try { localStorage.setItem(KEY + '.drawStyle', JSON.stringify(DRAW_STYLE)); } catch (_) {} applyDrawStyle(); render(); }
  if (t.classList.contains('dt-pick')) { ui.drawTpl = t.value; }
});
// Look and feel gets the drawing styles card.
if (typeof renderLook === 'function') { const lookBase = renderLook; renderLook = function () { return lookBase() + drawStyleCard(); }; }
applyDrawStyle();

let vAct = function (a, id) {
  switch (a) {
    case 'v-ceil-zones-reset': mutate(() => { delete roomCeiling().zones; }); return true;
    case 'ds-reset': DRAW_STYLE = {}; try { localStorage.removeItem(KEY + '.drawStyle'); } catch (_) {} applyDrawStyle(); render(); return true;
    case 'ds-nocolor': if (DRAW_STYLE[id]) delete DRAW_STYLE[id].color; try { localStorage.setItem(KEY + '.drawStyle', JSON.stringify(DRAW_STYLE)); } catch (_) {} applyDrawStyle(); render(); return true;
    case 'dt-save': { const n = (($('.dt-name') || {}).value || '').trim(); if (!n) { flash('Type a name first'); return true; } const tp = { id: uid('dt'), name: n, style: JSON.parse(JSON.stringify(DRAW_STYLE)), dims: JSON.parse(JSON.stringify(ui.dims || {})), layers: JSON.parse(JSON.stringify(ui.layers || {})) }; DRAW_TPLS.push(tp); ui.drawTpl = tp.id; shopSave('drawTpls', DRAW_TPLS, 'drawing templates'); render(); flash(`Saved ${n}`); return true; }
    case 'dt-del': { const tp = DRAW_TPLS.find(t => t.id === ui.drawTpl) || DRAW_TPLS[0]; DRAW_TPLS = DRAW_TPLS.filter(t => t !== tp); shopSave('drawTpls', DRAW_TPLS, 'drawing templates'); render(); return true; }
    case 'dt-load': {
      const tp = DRAW_TPLS.find(t => t.id === ui.drawTpl) || DRAW_TPLS[0]; if (!tp) return true;
      DRAW_STYLE = JSON.parse(JSON.stringify(tp.style || {})); try { localStorage.setItem(KEY + '.drawStyle', JSON.stringify(DRAW_STYLE)); } catch (_) {}
      if (tp.dims) ui.dims = { ...ui.dims, ...tp.dims }; if (tp.layers) { ui.layers = { ...tp.layers }; if (typeof saveLayers3d === 'function') saveLayers3d(); }
      applyDrawStyle(); render(); flash(`Using ${tp.name}`); return true;
    }
  }
  return false;
};

/* ----- V10: price sheet charges by count, and hiding zero lines ----- */
const COUNT_KINDS = [['buyout', 'Buyout doors and fronts', 'each'], ['made', 'Shop-made doors and fronts', 'each'], ['shaped', 'Shaped cabinets (front, side or top shape)', 'each'], ['cnc', 'CNC parts', 'each']];
function vCounts(cabs) {
  const n = { buyout: 0, made: 0, shaped: 0, fillers: 0, panels: 0, cnc: 0 };
  cabs.forEach(({ c }) => {
    if (c.noCount) return;
    try { computeFronts(c).forEach(f => { if (f.type === 'open') return; const { ds } = frontStyle(c, f); n[ds.source === 'buyout' ? 'buyout' : 'made']++; }); } catch (_) {}
    if (typeof hasCabShape === 'function' && hasCabShape(c)) n.shaped++;
    try { n.fillers += fillersMade(c).length; } catch (_) {}
    n.panels += ['L', 'R'].filter(sd => hasPanel(c, sd)).length;
    try { n.cnc += buildParts(c).parts.filter(p => p.cabId === c.id && p.ops.length).reduce((a, p) => a + p.qty, 0); } catch (_) {}
  });
  return n;
}
function vCountLines(ps, cabs) {
  const rates = ps.counts || {}; if (!COUNT_KINDS.some(([k]) => +rates[k])) return [];
  const n = vCounts(cabs);
  return COUNT_KINDS.filter(([k]) => +rates[k]).map(([k, l]) => ({ name: `${l} (${n[k]} × ${money(+rates[k])})`, amount: n[k] * +rates[k], zero: !n[k] }));
}
function vCountCard(ps) {
  const R = `pshp:${ps.id}:counts`, c = ps.counts || {};
  return `<div class="card"><div class="cardhead"><h3>${icon('tag')}Charges by count</h3><span class="note">Added to each room, per item counted</span></div><div class="cardbody">
    <div class="autogrid">${COUNT_KINDS.map(([k, l]) => fld(l, R, k, c[k] ?? '', 'num', { blank: true, ph: '0' })).join('')}</div>
    <label class="checkrow">${ctl('psh:' + ps.id, 'hideZero', !!ps.hideZero, 'bool', { label: 'Hide lines that come to $0' })} Hide lines that come to $0 on the quote</label></div></div>`;
}
// 0.64.98: the count charges are rows of Edit prices › Shelves, drawers and parts now (priceEditor), not a card after it.
if (typeof priceJob === 'function') {
  const pjBase = priceJob;
  priceJob = function (ps) {
    ps = typeof jobSheet === 'function' ? jobSheet(ps) : ps;
    const q = pjBase(ps);
    // Count charges go into each room, then the totals are worked out again.
    let added = 0;
    q.rooms.forEach(R => { const ls = withRoom(R.r, () => vCountLines(ps, R.cabs)); ls.forEach(l => { l.mk = 'labor'; R.lines.push(l); R.total += l.amount; added += l.amount; }); if (ps.hideZero) R.lines = R.lines.filter(l => Math.abs(l.amount) > 0.004); });
    if (ps.hideZero) q.jobLines = q.jobLines.filter(l => Math.abs(l.amount) > 0.004);
    // 0.64.571: charges by count are the shop's labor: the Markup goes on them only where Shop labor charges takes it (markOn).
    if (added) { q.sub += added; if (typeof markAll !== 'function' || markAll(ps)) q.markup = q.sub * (+ps.markup || 0) / 100; else { if (q.markBy) q.markBy.labor = (q.markBy.labor || 0) + added; if (markOn(ps, 'labor')) { q.markOnAmt += added; q.markup = q.markOnAmt * (+ps.markup || 0) / 100; } } q.tax = 0; q.total = q.sub + q.markup + (q.topsTotal || 0); q.payments.forEach(x => { x.amount = q.total * x.pct / 100; }); }
    return q;
  };
}

/* ----- V11: QR codes on labels and cabinet sheets ----- */
function qrSVG(text, size) {
  if (typeof qrcode !== 'function') return '';
  try { const q = qrcode(0, 'L'); q.addData(String(text).slice(0, 300)); q.make(); return q.createSvgTag({ cellSize: 2, margin: 0, scalable: true }).replace('<svg ', `<svg class="qr" style="width:${size};height:${size}" `); } catch (_) { return ''; }
}
// Short, so the code stays coarse enough to print on a small label: job, room, cabinet, part.
const qrText = p => [S.job.name, p.room || '', p.cab, p.report || p.name].join(' | ');

/* ----- V12: dynamic materials take the look of the material picked for the room ----- */
function dynLook(m) {
  if (!m || !m.dynamic) return m;
  const rm = typeof curRoom === 'function' ? curRoom() : null, id = (rm && rm.dynMat) || S.job.dynMat || finishRole(null, 'front'), src = id && id !== m.id ? mat(id) : null;
  return src ? { ...m, texture: src.texture, procedural: src.procedural, color: src.color, texScale: src.texScale } : m;
}
if (typeof texURL === 'function') { const txBase = texURL; texURL = function (m) { return txBase(dynLook(m)); }; }
function dynBox(rm) {
  if (!S.materials.some(m => m.dynamic)) return '';
  return `<div class="psec box">${secHead('palette', 'Dynamic finish', 'amber')}${fld('Dynamic materials look like', 'room:' + rm.id, 'dynMat', rm.dynMat || '', 'select', { options: [{ v: '', l: 'Their own look' }, ...azOpts(S.materials, m => !m.dynamic)], wide: true })}
    <div class="note">Materials marked Dynamic (${S.materials.filter(m => m.dynamic).map(m => esc(m.name)).join(', ')}) take this material's texture and color in this room.</div></div>`;
}

/* ----- V13: texture groups that have grain ----- */
let GRAIN_CATS = ['Wood'];
shopLoad('grainCats', v => { if (Array.isArray(v)) GRAIN_CATS = v; });
function grainForTex(path) { const t = (typeof TEXLIB !== 'undefined' && TEXLIB || []).find(x => 'textures/' + x.p === path); return t ? GRAIN_CATS.includes(t.c) : null; }

/* ----- V8: chained dimensions along one line in elevation ----- */
function vChainBtn() { return ui.viewMode === 'elev' ? `<button data-act="v-chain" aria-pressed="${!!ui.chainDim}" title="Click points along one line to chain dimensions; click Done or press Esc to finish">${ui.chainDim ? 'Done' : 'Chain'}</button>` : ''; }
function vChainSnap(x, w, side) {
  const L = wg(w).L, xs = [0, L]; S.cabinets.filter(c => c.wall === w.id && c.side === side).forEach(c => { const a = elevX(c, L); xs.push(a, a + c.w); });
  const best = xs.reduce((m, v) => Math.abs(v - x) < Math.abs(m - x) ? v : m, x); return Math.abs(best - x) < 1.5 ? best : Math.round(x * 16) / 16;
}
function vChainClick(e, w, side) {
  if (!ui.chainDim || e.button !== 0) return false;
  const p = elevPoint(e), x = vChainSnap(p.x, w, side);
  mutate(() => {
    w.chains = w.chains || []; let ch = w.chains.find(k => k.id === ui.chainDim);
    if (!ch) { ch = { id: ui.chainDim, side, z: Math.round(-p.y * 4) / 4, xs: [] }; w.chains.push(ch); }
    if (!ch.xs.some(v => Math.abs(v - x) < 0.01)) ch.xs.push(r3(x)); ch.xs.sort((a, b) => a - b);
  });
  return true;
}
function vChainSVG(w, side, fs, px) {
  return (w.chains || []).filter(k => k.side === side && k.xs.length > 1).map(k => {
    const y = -k.z, t = 3 * px;
    return `<g class="ev-chain"><path class="dimln nss" d="M${k.xs[0]} ${y}H${k.xs[k.xs.length - 1]}${k.xs.map(x => `M${x} ${y - t}V${y + t}`).join('')}"/>${k.xs.slice(1).map((x, i) => `<text class="lbl-m" x="${(x + k.xs[i]) / 2}" y="${y - t}" font-size="${fs}" text-anchor="middle">${fmtLen(x - k.xs[i])}</text>`).join('')}</g>`;
  }).join('');
}

/* ----- V17: fill a drawn shape with a cabinet that takes its size and outline ----- */
function vFitBox(s) {
  const libs = azOpts(S.library || []);
  if (!libs.length) return '';
  return `<div class="psec box">${secHead('box', 'Fill with a cabinet', 'violet')}<label class="f wide"><span>Product</span><select class="v-fitlib" aria-label="Product to fit">${libs.map(o => `<option value="${esc(o.v)}">${esc(o.l)}</option>`).join('')}</select></label>
    <button class="btn" data-act="v-fit" data-id="${s.id}">${icon('plus')}Place it in this shape</button><div class="note">The cabinet takes the shape's size and position, and its outline as the cabinet's ${s.plane === 'flat' ? 'top' : 'front'} shape.</div></div>`;
}
function vFit(id) {
  const s = shapeById(id), lib = (S.library || []).find(l => l.id === ($('.v-fitlib') || {}).value); if (!s || !lib) return;
  const o = shapeOutline(s.pts), b = shapeBox(s.pts), rect = o.length === 4 && o.every(q => (Math.abs(q.x - b.x0) < 0.01 || Math.abs(q.x - b.x1) < 0.01) && (Math.abs(q.y - b.y0) < 0.01 || Math.abs(q.y - b.y1) < 0.01));
  let nc; mutate(() => {
    nc = newCab(S, lib, s.wall, s.side, s.off); nc.w = r3(b.w);
    const pts = s.pts.map(q => ({ ...q, x: r3(q.x - b.x0), y: r3(q.y - b.y0) }));
    if (s.plane === 'flat') { nc.d = r3(b.h); if (!rect) nc.shape = { top: { pts, w: nc.w, h: nc.d } }; }
    else { nc.h = r3(b.h); nc.elev = s.elev || 0; if (!rect) nc.shape = { front: { pts, w: nc.w, h: nc.h } }; }
    S.cabinets.push(nc);
  });
  ui.sel = { type: 'cab', id: nc.id }; render(); flash(`Placed ${lib.name} in the shape. Delete the shape if you no longer need it.`);
}

const vActBase = vAct;
vAct = function (a, id) {
  if (a === 'v-chain') { ui.chainDim = ui.chainDim ? null : uid('ch'); render(); return true; }
  if (a === 'v-chain-clear') { const w = wall(ui.elevWall); if (w) mutate(() => { w.chains = []; }); return true; }
  if (a === 'v-fit') { vFit(id); return true; }
  return vActBase(a, id);
};
document.addEventListener('keydown', e => { if (e.key === 'Escape' && typeof ui !== 'undefined' && ui.chainDim) { ui.chainDim = null; render(); } });
