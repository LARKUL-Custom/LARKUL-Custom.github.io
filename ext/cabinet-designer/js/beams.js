// 0.64.437 Ceiling beams (Ayden 2026-12-15: "there is also wood beams across the kitchen ceiling, we would do the wood
// beams stained the same aged oak color"). A beam hangs from the ceiling along a plan line: room.beams [{ id, x1, y1, x2,
// y2, w, h, mat?, auto? }] (plan inches end to end, w wide, h down from the ceiling). Shop-built box beams: two sides and a
// bottom cut from the room's finish sheet (Aged Oak on a stained job, the same look as the cabinets) unless one is picked.
// - Room tab › Ceiling beams: Lay out beams (how many, which way, evenly spaced wall face to wall face; Lay out again
//   replaces those) or Draw a beam on the plan (two clicks, snaps like Measure, straight unless Shift).
// - Priced like a panel the shop makes (Ayden's rule for placed panels: material + $ + finish): each of its three faces is
//   a panel of the finish sheet at the panel charge (Wall) with its face finished (panelFinish), so a stained beam costs
//   its veneer, three panel charges and its finish. Lines add into Panels and fillers.
// - Plan (dashed, like the ceiling above), 3D/Realistic/Walk/photo, elevations (a beam that ends at the wall shows its end).
'use strict';

// 0.64.437: 5" wide like the Covered Bridge kitchen's beams (ID-5.1: 5" beams, 3'-0" apart).
const BEAM_W = 5, BEAM_H = 5, BEAM_LAY0 = () => ({ n: 4, gap: 36, dir: 'auto', w: BEAM_W, h: BEAM_H, from: 'lo' });
// Layout values may be one size or a list in order from the start end ("3'-0, 3'-0, 3'-2, 2'-10"); a short list repeats its last.
const beamVals = v => (Array.isArray(v) ? v : [v]).map(Number).filter(x => x > 0);
const beamNth = (v, i) => { const L = beamVals(v); return L.length ? L[Math.min(i, L.length - 1)] : 0; };
function beamListParse(str) { const L = String(str || '').split(/[,;]/).map(t => t.trim()).filter(Boolean).map(parseLen); return L.length && L.every(x => x > 0) ? (L.length === 1 ? L[0] : L) : null; }
const beamListFmt = v => beamVals(v).map(x => fmtLen(x)).join(', ');
// Which way laid-out beams run: picked, else across the room the short way (they span it, spaced along its length).
function beamDir(dir) { if (dir === 'v' || dir === 'h') return dir; const xs = S.walls.flatMap(q => [q.x1, q.x2]), ys = S.walls.flatMap(q => [q.y1, q.y2]); return Math.max(...xs) - Math.min(...xs) <= Math.max(...ys) - Math.min(...ys) ? 'h' : 'v'; }
const beamAll = () => S.beams || [];
// 0.64.508 (Ayden 2026-12-17 Covered Bridge "i feel like the beams are wrong"): a beam stops where it meets a wall. The
// 12" beam ran on through the wall added beside the tall pull-out (built, priced and drawn 1/2" proud of its face), and
// a wall drawn later never cut a beam laid out before. Now every beam is the pieces of its line OUTSIDE the walls that
// reach up past its bottom (beamPieces: plan, 3D, elevation, price all read beamList); a beam that runs inside a wall
// is gone there, one that crosses a wall is two. Pony walls, hidden walls and open sides under it don't cut it.
const beamRaw = () => beamAll().filter(b => b && Math.hypot(b.x2 - b.x1, b.y2 - b.y1) > 1 && +b.w > 0 && +b.h > 0);
const beamList = () => beamRaw().flatMap(beamPieces);
function beamPieces(b) {
  const top = beamTop(b), bot = top - Math.min(+b.h, top), L = beamLen(b), dx = b.x2 - b.x1, dy = b.y2 - b.y1;
  const cuts = [];
  for (const w of S.walls || []) {
    if (w.hidden || !(+w.thick > 0) || (+w.height || 96) < bot + 0.5 || typeof wallPoly !== 'function') continue;
    const P = wallPoly(w), ts = [0, 1];
    P.forEach((a, i) => { const c = P[(i + 1) % P.length], ex = c.x - a.x, ey = c.y - a.y, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) return;
      const t = ((a.x - b.x1) * ey - (a.y - b.y1) * ex) / den, u = ((a.x - b.x1) * dy - (a.y - b.y1) * dx) / den;
      if (t > 0 && t < 1 && u >= -1e-9 && u <= 1 + 1e-9) ts.push(t); });
    ts.sort((p, q) => p - q);
    for (let i = 0; i + 1 < ts.length; i++) { const m = (ts[i] + ts[i + 1]) / 2;
      if ((ts[i + 1] - ts[i]) * L > 0.05 && inPoly({ x: b.x1 + dx * m, y: b.y1 + dy * m }, P)) cuts.push([ts[i], ts[i + 1]]); }
  }
  if (!cuts.length) return [b];
  cuts.sort((p, q) => p[0] - q[0]);
  const out = []; let t0 = 0;
  for (const [a, c] of cuts) { if (a > t0) out.push([t0, a]); t0 = Math.max(t0, c); }
  if (t0 < 1) out.push([t0, 1]);
  return out.filter(([a, c]) => (c - a) * L > 1).map(([a, c], i) => ({ ...b, x1: r3(b.x1 + dx * a), y1: r3(b.y1 + dy * a), x2: r3(b.x1 + dx * c), y2: r3(b.y1 + dy * c), piece: i }));
}
const beamLen = b => Math.hypot(b.x2 - b.x1, b.y2 - b.y1);
function beamPoly(b) {
  const L = beamLen(b) || 1, ux = (b.x2 - b.x1) / L, uy = (b.y2 - b.y1) / L, nx = -uy * b.w / 2, ny = ux * b.w / 2;
  return [{ x: b.x1 + nx, y: b.y1 + ny }, { x: b.x2 + nx, y: b.y2 + ny }, { x: b.x2 - nx, y: b.y2 - ny }, { x: b.x1 - nx, y: b.y1 - ny }];
}
// The ceiling it hangs from (over its middle).
const beamTop = b => (typeof ceilAt === 'function' ? ceilAt((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2) : 96);
// Its material: its own pick, else the room's finish sheet (what the cabinets are finished in).
function beamMat(b) { const m = b.mat && mat(b.mat); return m || (typeof finishRole === 'function' ? mat(finishRole(null, 'sheet')) : null) || null; }
// 0.64.438 (Covered Bridge: Aged Oak beams in a P1 painted kitchen): how it looks. Its own Look pick (a stain or color, worn
// on its material like a cabinet's Textures pick, Ayden's rule: a stain is a look on the shop material, never its own
// material); else, with a material picked, that material's own look; else the cabinets' finished look (the room's or
// job's Textures pick). Before, every beam wore the cabinets' finished pick, so a stained beam in a painted room showed paint.
function beamLook(b) {
  const m = beamMat(b);
  if (b.tex && typeof skinOf === 'function') return skinOf(b.tex, m);
  if (b.mat) return m;
  return m && typeof texLook === 'function' ? texLook(m, 'finished', null) : m;
}
// Look picks offered on a beam: the stains, pictures and colors already used in this job (cabinets, rooms, job).
function beamLookOpts() {
  const seen = new Set(), add = p => { if (typeof p === 'string' && (p.startsWith('textures/') || p[0] === '#')) seen.add(p); };
  const fromTex = t => { if (t && typeof t === 'object') Object.values(t).forEach(add); };
  fromTex(S.job.tex); (S.rooms || []).forEach(r => { fromTex(r.tex); (r.cabinets || []).forEach(c => fromTex(c.tex)); (r.beams || []).forEach(b => add(b.tex)); });
  const name = p => { if (p[0] === '#') return 'Color ' + p; const t = (typeof TEXLIB !== 'undefined' && TEXLIB || []).find(x => 'textures/' + x.p === p); return t ? t.n : p.split('/').pop().replace(/\.[a-z]+$/i, ''); };
  return [...seen].sort((a, b) => (a[0] === '#') - (b[0] === '#') || name(a).localeCompare(name(b))).map(p => ({ v: p, l: name(p) }));
}

/* ---------- Price ---------- */
// 0.64.441 (Ayden 2026-12-15: panel pricing "thats not right the beams take s much more work"; "lets do material sqft cost
// plus like $70 sqft cost"): by the square foot that shows (both sides and the bottom): the beam material's own cost per
// sq ft (matSqIn, waste and markup like any part) plus the shop's rate, Libraries › Prices › Countertops and molding ›
// Ceiling beams ($70 to start; job override like every price line).
// 0.64.581 (Ayden 2026-12-18, his beam price list: "Wood $/sq ft + Labor = Total $/sq ft ... Formula: length x (width + 2 x
// drop) / 144 x total $/sq ft", add-ons finish $3/sq ft, wire-brushed $4/ft, rough-sawn $5/ft, hand-hewn $8/ft, closed end $25
// each, install $75 + $10/ft; then "lets add $2 to everything the celing beams"): a beam is its wood's rate (HDM $6, alder /
// red oak / maple $9, white oak $12, walnut $18 a sq ft) + labor $22 a sq ft, on the sq ft that shows (both sides and the
// bottom), + finish $3 a sq ft, + its texture per foot, + $25 per closed end, + install $75 + $10 a foot. Replaces the
// 0.64.441/0.64.444 $50 a sq ft + the material's sheet cost. Every number is on Libraries › Prices › Countertops and molding.
const BEAM_PX0 = { beamLab: 22, beamHdm: 6, beamStd: 9, beamWo: 12, beamWal: 18, beamFin: 3, beamWire: 4, beamRough: 5, beamHewn: 8, beamEnd: 25, beamInst: 75, beamInstFt: 10 };
const BEAM_PX_ROWS = [['beamLab', 'Ceiling beams, labor', '$ per sq ft'], ['beamHdm', 'Ceiling beam wood: HDM / MDF (paint)', '$ per sq ft'], ['beamStd', 'Ceiling beam wood: alder, red oak, maple', '$ per sq ft'], ['beamWo', 'Ceiling beam wood: white oak', '$ per sq ft'], ['beamWal', 'Ceiling beam wood: walnut', '$ per sq ft'],
  ['beamFin', 'Ceiling beam finish (stain, clear or paint)', '$ per sq ft'], ['beamWire', 'Ceiling beam wire-brushed texture', '$ per ft'], ['beamRough', 'Ceiling beam rough-sawn texture', '$ per ft'], ['beamHewn', 'Ceiling beam hand-hewn texture', '$ per ft'], ['beamEnd', 'Ceiling beam closed end', '$ each'], ['beamInst', 'Ceiling beam install, per beam', '$ each'], ['beamInstFt', 'Ceiling beam install, per foot', '$ per ft']];
const beamPx = (ps, k) => numOr(((ps || {}).topSq || {})[k], BEAM_PX0[k]);
const BEAM_TEX = [{ v: '', l: 'Smooth' }, { v: 'wire', l: 'Wire-brushed' }, { v: 'rough', l: 'Rough-sawn' }, { v: 'hewn', l: 'Hand-hewn' }];
// The wood rate a beam's material falls in, by its name (the room finish when none is picked).
function beamWood(m) {
  const n = String((m && (m.wood + ' ' + m.name)) || '').toLowerCase();
  if (/walnut/.test(n)) return ['beamWal', 'walnut'];
  if (/white\s*oak|rift|\bw\.?o\b/.test(n)) return ['beamWo', 'white oak'];
  if (/hdm|mdf|hdf|paint/.test(n)) return ['beamHdm', 'HDM'];
  return ['beamStd', 'alder / red oak / maple'];
}
const beamSqRate = ps => beamPx(ps, 'beamLab');
const beamSqFt = b => beamLen(b) * (2 * +b.h + +b.w) / 144;
// 0.64.492 (Ayden 2026-12-16, Job summary "so much going on"): beams are millwork, so they add into Specialty as one
// "Ceiling beams" row (each beam shows when the row is opened), not one row each under Panels and fillers.
function priceBeams(ps) {
  return beamList().map((b, i) => {
    const m = beamMat(b), L = beamLen(b), sf = beamSqFt(b), ft = L / 12;
    // 0.64.542 (Ayden 2026-12-17, Covered Bridge: "that middle taller ceiling beam we are not doing it is already installed, so
    // keep it on our plans but have that one have no cost"): a beam marked Already installed is drawn everywhere, priced $0.
    if (b.inPlace) return { name: `Ceiling beam ${i + 1} (${fmtLen(L, 1)} long, ${fmtLen(b.w)} × ${fmtLen(b.h)}, already installed: no charge)`, amount: 0, grp: 'own', sum: 'Ceiling beams' };
    const [wk, wn] = beamWood(m), rate = beamPx(ps, wk) + beamPx(ps, 'beamLab'), fin = beamPx(ps, 'beamFin');
    const tk = { wire: 'beamWire', rough: 'beamRough', hewn: 'beamHewn' }[b.texture], tex = tk ? ft * beamPx(ps, tk) : 0;
    const ends = Math.max(0, Math.min(2, Math.round(+b.ends || 0))), endAmt = ends * beamPx(ps, 'beamEnd');
    const inst = beamPx(ps, 'beamInst') + ft * beamPx(ps, 'beamInstFt');
    const amount = sf * (rate + fin) + tex + endAmt + inst;
    const bits = [`${+sf.toFixed(1)} sq ft ${wn} × ${money(rate)} + finish ${money(fin)}/sq ft`, tk ? `${BEAM_TEX.find(o => o.v === b.texture).l.toLowerCase()} ${money(tex)}` : '', ends ? `${ends} closed end${ends > 1 ? 's' : ''} ${money(endAmt)}` : '', `install ${money(inst)}`].filter(Boolean);
    return { name: `Ceiling beam ${i + 1} (${fmtLen(L, 1)} long, ${fmtLen(b.w)} × ${fmtLen(b.h)}, ${bits.join(', ')})`, amount, grp: 'own', sum: 'Ceiling beams' };
  });
}

/* ---------- Lay out (Room tab) ---------- */
// Where a line across the room at `at` (x for beams running top to bottom, y for left to right) is inside the room,
// wall face to wall face: the longest inside stretch.
function beamSpan(dir, at) {
  const loop = typeof roomLoop === 'function' ? roomLoop() : null, ws = S.walls.filter(w => !w.island && !w.hidden);
  const t = Math.max(4, ...ws.map(w => +w.thick || 4)) / 2, xs = S.walls.flatMap(w => [w.x1, w.x2]), ys = S.walls.flatMap(w => [w.y1, w.y2]);
  const vert = dir === 'v', lo0 = vert ? Math.min(...ys) : Math.min(...xs), hi0 = vert ? Math.max(...ys) : Math.max(...xs);
  if (!loop) return { a: lo0 + t, b: hi0 - t };
  const hits = [];
  loop.forEach((p, i) => { const q = loop[(i + 1) % loop.length], pa = vert ? p[0] : p[1], qa = vert ? q[0] : q[1];
    if ((pa - at) * (qa - at) > 0 || Math.abs(qa - pa) < 1e-9) return;
    const k = (at - pa) / (qa - pa), v = vert ? p[1] + (q[1] - p[1]) * k : p[0] + (q[0] - p[0]) * k; hits.push(v); });
  hits.sort((a, b) => a - b);
  let best = null; for (let i = 0; i + 1 < hits.length; i += 2) { const a = hits[i] + t, b = hits[i + 1] - t; if (b - a > 12 && (!best || b - a > best.b - best.a)) best = { a, b }; }
  return best || { a: lo0 + t, b: hi0 - t };
}
// n beams evenly spaced across the room, face to face, replacing the ones laid out before (drawn ones stay).
// 0.64.437: with a spacing (the clear space between beams, like "3'-0" typ." on a ceiling plan) they start that far
// from the start wall face and repeat until the last full space; the count then comes from the room. A list of spaces
// lays out exactly that many beams (uneven spacing off a ceiling plan); widths and depths may be lists too (beam by
// beam, e.g. a wider, deeper middle beam). from 'hi' measures from the other end (bottom/right of the plan).
// The room's inside faces the layout measures from (outer walls' lines less half the thickest wall): { x0, y0, x1, y1 }.
// 0.64.553: the beams list's From left / From top read from the same faces, so a laid-out beam's numbers match its spacing.
function beamRoomBox() {
  const xs = S.walls.flatMap(q => [q.x1, q.x2]), ys = S.walls.flatMap(q => [q.y1, q.y2]); if (!xs.length) return null;
  const t = Math.max(4, ...S.walls.map(q => +q.thick || 4)) / 2;
  return { x0: Math.min(...xs) + t, y0: Math.min(...ys) + t, x1: Math.max(...xs) - t, y1: Math.max(...ys) - t };
}
function beamLayout(n, dir, w, h, gap, from) {
  dir = beamDir(dir);
  const bx = beamRoomBox(); if (!bx) return 0;
  const vert = dir === 'v', back = from === 'hi';
  const a0 = vert ? bx.x0 : bx.y0, a1 = vert ? bx.x1 : bx.y1, out = [], L = a1 - a0;
  const gaps = beamVals(gap), list = gaps.length > 1, ats = [];
  if (gaps.length) { let x = 0; for (let i = 0; i < (list ? gaps.length : 60); i++) { const wi = beamNth(w, i) || BEAM_W, g = gaps[Math.min(i, gaps.length - 1)];
      if (!list && x + g + wi + g > L + 0.5) break; if (x + g + wi > L + 0.5) break; ats.push({ c: x + g + wi / 2, i }); x += g + wi; } }
  else for (let i = 0; i < n; i++) ats.push({ c: L * (i + 1) / (n + 1), i });
  for (const { c, i } of ats) {
    const at = r3(back ? a1 - c : a0 + c), sp = beamSpan(dir, at), bw = beamNth(w, i) || BEAM_W, bh = beamNth(h, i) || BEAM_H;
    out.push(vert ? { id: uid('bm'), x1: at, y1: r3(sp.a), x2: at, y2: r3(sp.b), w: bw, h: bh, auto: true } : { id: uid('bm'), x1: r3(sp.a), y1: at, x2: r3(sp.b), y2: at, w: bw, h: bh, auto: true });
  }
  const rm = curRoom(); rm.beams = [...beamAll().filter(b => !b.auto), ...out]; if (!rm.beams.length) delete rm.beams;
  return out.length;
}
// rbeam:<id> in forms.js.
function beamRef(id) {
  const b = beamAll().find(q => q.id === id); if (!b) return null;
  return {
    get w() { return b.w; }, set w(v) { if (v > 0) b.w = v; },
    get h() { return b.h; }, set h(v) { if (v > 0) b.h = v; },
    // Length grows or shrinks from its start.
    get len() { return r3(beamLen(b)); }, set len(v) { const L = beamLen(b); if (!(v > 1) || !L) return; b.x2 = r3(b.x1 + (b.x2 - b.x1) * v / L); b.y2 = r3(b.y1 + (b.y2 - b.y1) * v / L); },
    get mat() { return b.mat || ''; }, set mat(v) { if (v) b.mat = v; else delete b.mat; },
    get grain() { return b.grain || ''; }, set grain(v) { if (v === 'short') b.grain = 'short'; else delete b.grain; },
    get tex() { return b.tex || ''; }, set tex(v) { if (v) b.tex = v; else delete b.tex; },
    // 0.64.553: Already installed had no setter here, so the tick went onto this stand-in object and was lost on the redraw
    // (the beam was still priced). Every box in the list now has its setter.
    // 0.64.581: texture and closed ends, priced (priceBeams).
    get texture() { return b.texture || ''; }, set texture(v) { if (['wire', 'rough', 'hewn'].includes(v)) b.texture = v; else delete b.texture; },
    get ends() { return String(Math.round(+b.ends || 0)); }, set ends(v) { const n = Math.max(0, Math.min(2, Math.round(+v || 0))); if (n) b.ends = n; else delete b.ends; },
    get inPlace() { return !!b.inPlace; }, set inPlace(v) { if (v) b.inPlace = true; else delete b.inPlace; },
    // 0.64.553 (Ayden 2026-12-18: "if i wanted to like each individual left and right or up and down"): where it is on the
    // plan, its left / top edge from the room's left / top inside face (beamRoomBox); a new number slides the whole beam (moved by hand, Lay out again leaves it).
    get x() { return beamAt(b).x; }, set x(v) { if (isFinite(v)) { beamShift(b, v - beamAt(b).x, 0); delete b.auto; } },
    get y() { return beamAt(b).y; }, set y(v) { if (isFinite(v)) { beamShift(b, 0, v - beamAt(b).y); delete b.auto; } },
  };
}
function beamAt(b) { const bx = beamRoomBox() || { x0: 0, y0: 0 }, P = beamPoly(b); return { x: r3(Math.min(...P.map(p => p.x)) - bx.x0), y: r3(Math.min(...P.map(p => p.y)) - bx.y0) }; }
function beamShift(b, dx, dy) { b.x1 = r3(b.x1 + dx); b.x2 = r3(b.x2 + dx); b.y1 = r3(b.y1 + dy); b.y2 = r3(b.y2 + dy); }
function beamBox() {
  const A = beamRaw(), drawing = !!ui.beamDraw, lay = ui.beamLay || BEAM_LAY0();
  const sheets = [{ v: '', l: 'Room finish (like the cabinets)' }, ...(S.materials || []).filter(m => (m.kind || 'sheet') === 'sheet' || m.kind === 'solid').map(m => ({ v: m.id, l: m.name }))];
  // 0.64.553 (Ayden 2026-12-18: "there is so much scrolling in this"): one line per beam under one header row, not a
  // block of labelled boxes each (3 beams filled the panel). The picked beam's line is marked (plan/3D pick, beamPick).
  const look = b => [{ v: '', l: b.mat ? 'Material\'s own' : 'Like the cabinets' }, ...beamLookOpts().concat(b.tex && !beamLookOpts().some(o => o.v === b.tex) ? [{ v: b.tex, l: b.tex.split('/').pop() }] : [])];
  const head = A.length ? `<div class="beam-tr beam-th"><span>#</span><span>Width</span><span>Depth</span><span>Length</span><span title="Its left edge from the room's left wall face (plan)">From left</span><span title="Its top edge from the room's top wall face (plan)">From top</span><span title="Already in the house: drawn on the plans, no charge">Installed</span><span>Grain</span><span>Material</span><span title="A stain or color on the beam's material, like a cabinet's Textures pick (the job's stains and colors are listed)">Look</span><span title="Surface texture, priced per foot">Texture</span><span title="Ends that show (not into a wall or another beam), priced each">Closed ends</span><span></span></div>` : '';
  const rows = head + A.map((b, i) => { const R = 'rbeam:' + b.id, at = beamAt(b), n = `Beam ${i + 1}`; return `<div class="beam-tr${ui.beamPick === b.id ? ' on' : ''}" data-beamrow="${b.id}"><button class="btn sm ghost beam-n" data-act="v-beam-pick" data-id="${b.id}" title="Pick it: drag it on the plan, or move it with the arrow keys (Shift: 1/16&quot;)">${i + 1}</button>${fctl(R, 'w', b.w, 'len', { label: n + ' width' })}${fctl(R, 'h', b.h, 'len', { label: n + ' depth, down from the ceiling' })}${fctl(R, 'len', r3(beamLen(b)), 'len', { label: n + ' length' })}${fctl(R, 'x', at.x, 'len', { label: n + ' from the left wall' })}${fctl(R, 'y', at.y, 'len', { label: n + ' from the top wall' })}<span class="beam-ck">${ctl(R, 'inPlace', !!b.inPlace, 'bool', { label: n + ' already installed' })}</span>${ctl(R, 'grain', b.grain || '', 'select', { label: n + ' grain', options: [{ v: '', l: 'Long way' }, { v: 'short', l: 'Short way' }] })}${ctl(R, 'mat', b.mat || '', 'select', { label: n + ' material', options: sheets })}${ctl(R, 'tex', b.tex || '', 'select', { label: n + ' look', options: look(b) })}${ctl(R, 'texture', b.texture || '', 'select', { label: n + ' texture', options: BEAM_TEX })}${ctl(R, 'ends', String(Math.round(+b.ends || 0)), 'select', { label: n + ' closed ends', options: [{ v: '0', l: '0' }, { v: '1', l: '1' }, { v: '2', l: '2' }] })}<button class="btn sm ghost icon-only" data-act="v-beam-del" data-id="${b.id}" title="Remove this beam" aria-label="Remove beam ${i + 1}">${icon('trash')}</button></div>`; }).join('');
  return `<div class="psec box">${secHead('ruler', 'Ceiling beams', 'slate')}${A.length > 1 ? `<div class="tightgrid"><label class="f"><span>All beams' material</span><select class="beam-allmat" aria-label="Material for every beam in this room">${[{ v: '*', l: 'Pick to set every beam…' }, ...sheets].map(o => `<option value="${esc(o.v)}">${esc(o.l)}</option>`).join('')}</select></label></div>` : ''}${A.length ? `<div class="beam-tbl">${rows}</div>` : '<div class="note show">No beams in this room.</div>'}
    <div class="autogrid"><label class="f"><span>Space between</span><input class="beam-lay" data-k="gap" type="text" value="${beamListFmt(lay.gap)}" placeholder="Even" aria-label="Clear space between beams, one size or a list in order (blank: How many, evenly)"></label><label class="f"><span>How many</span><input class="beam-lay" data-k="n" type="number" min="1" max="30" value="${lay.n}"${beamVals(lay.gap).length ? ' disabled title="Set by the space between"' : ''} aria-label="How many beams"></label>
      <label class="f"><span>Running</span><select class="beam-lay" data-k="dir" aria-label="Which way the beams run"><option value="auto"${lay.dir !== 'v' && lay.dir !== 'h' ? ' selected' : ''}>Across the room the short way</option><option value="v"${lay.dir === 'v' ? ' selected' : ''}>Top to bottom of the plan</option><option value="h"${lay.dir === 'h' ? ' selected' : ''}>Left to right of the plan</option></select></label>
      <label class="f"><span>Start at</span><select class="beam-lay" data-k="from" aria-label="Which end the spaces are measured from"><option value="lo"${lay.from !== 'hi' ? ' selected' : ''}>Top / left of the plan</option><option value="hi"${lay.from === 'hi' ? ' selected' : ''}>Bottom / right of the plan</option></select></label>
      <label class="f"><span>Width</span><input class="beam-lay" data-k="w" type="text" value="${beamListFmt(lay.w)}" aria-label="Beam width, one size or a list beam by beam"></label><label class="f"><span>Depth</span><input class="beam-lay" data-k="h" type="text" value="${beamListFmt(lay.h)}" aria-label="Beam depth, one size or a list beam by beam"></label></div>
    <div class="row-actions"><button class="btn sm" data-act="v-beam-lay">${icon('plus')}${A.some(b => b.auto) ? 'Lay out again' : 'Lay out beams'}</button><button class="btn sm${drawing ? ' on' : ''}" data-act="v-beam-draw" aria-pressed="${drawing}">${icon('wall')}${drawing ? 'Drawing… (Esc to stop)' : 'Draw a beam'}</button></div>
    <div class="note show">Wood beams hung from the ceiling, laid out wall to wall (a set space between them from the start wall, or blank for How many spread evenly; Space between, Width and Depth also take a list in order, like 3'-0, 3'-0, 3'-2, 2'-10, for uneven spacing or one bigger beam), or drawn on the plan (click each end). They are the room's finish (the cabinets' stain) unless you pick a material, and each can wear its own Look (a stain or color used in the job); priced by the square foot that shows at the wood's rate + labor + finish, plus texture per foot, closed ends and install (Libraries › Prices › Countertops and molding).</div></div>`;
}
// 0.64.441: one pick sets every beam's material (Ayden's regular white oak for the Covered Bridge beams).
document.addEventListener('change', e => {
  const el = e.target.closest && e.target.closest('.beam-allmat'); if (!el || el.value === '*') return;
  const v = el.value; mutate(() => beamAll().forEach(b => { if (v) b.mat = v; else delete b.mat; })); flash('Every beam set to ' + (v ? (mat(v) || {}).name || v : 'the room finish'));
});
document.addEventListener('change', e => {
  const el = e.target.closest && e.target.closest('.beam-lay'); if (!el) return;
  const lay = ui.beamLay = ui.beamLay || BEAM_LAY0(), k = el.dataset.k;
  if (k === 'dir' || k === 'from') lay[k] = el.value; else if (k === 'n') lay.n = Math.max(1, Math.min(30, Math.round(+el.value) || 1)); else if (k === 'gap') { lay.gap = el.value.trim() === '' ? 0 : (beamListParse(el.value) || 0); if (typeof render === 'function') render(); } else { const v = beamListParse(el.value); if (v) lay[k] = v; }
});

/* ---------- Plan ---------- */
function beamPlanSVG(fs) {
  const A = beamList(); if (!A.length) return '';
  return `<g class="p-beams" pointer-events="none">${A.map(b => {
    const P = beamPoly(b), mx = (b.x1 + b.x2) / 2, my = (b.y1 + b.y2) / 2, t = `Beam ${fmtLen(b.w)}×${fmtLen(b.h)}`;
    let ang = Math.atan2(b.y2 - b.y1, b.x2 - b.x1) * 180 / Math.PI; if (ang > 90 || ang <= -90) ang += 180;
    return `<polygon class="p-beam nss${ui.beamPick === b.id ? ' sel' : ''}" points="${P.map(p => `${p.x},${p.y}`).join(' ')}"><title>${t}, ${fmtLen(beamLen(b), 1)} long</title></polygon>`
      + (beamLen(b) > t.length * fs * 0.5 ? `<text class="p-beam-t" x="${mx}" y="${my}" font-size="${fs * 0.7}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${ang} ${mx} ${my}) translate(0 ${-(+b.w / 2 + fs * 0.6)})">${t}</text>` : '');
  }).join('')}</g>`;
}

/* ---------- Draw tool (plan): click one end, then the other ---------- */
function beamSnap(svg, e, from) {
  let p = typeof mdSnap === 'function' ? mdSnap(svg, e.clientX, e.clientY) : null; p = p ? { x: p.x, y: p.y } : toWorld(e);
  // Straight across unless Shift: within 8° of the plan's axes it locks.
  if (from && !e.shiftKey) { const dx = p.x - from.x, dy = p.y - from.y, a = Math.abs(Math.atan2(dy, dx) * 180 / Math.PI) % 90; if (a < 8 || a > 82) { if (Math.abs(dx) > Math.abs(dy)) p.y = from.y; else p.x = from.x; } }
  return { x: r3(p.x), y: r3(p.y) };
}
function beamHint() {
  const msg = !ui.beamDraw || ui.viewMode !== 'plan' ? '' : ui.beamDraw.a ? 'Click the other end of the beam (straight unless <b>Shift</b>). <b>Right-click</b> or <b>Esc</b> drops the first end.'
    : 'Click one end of the beam. It snaps to walls and corners. <b>Esc</b> or <button class="btn sm" data-act="v-beam-draw">Done</button>';
  let h = document.getElementById('beamhint'); const card = document.getElementById('plan-card');
  if (!msg) { if (h) h.hidden = true; return; }
  if (!h) { h = document.createElement('div'); h.id = 'beamhint'; h.className = 'mdimhint'; }
  if (card && h.parentNode !== card) card.appendChild(h);
  if (h._m !== msg) { h.innerHTML = msg; h._m = msg; }
  h.hidden = false;
}
function beamStart() {
  if (typeof WALK !== 'undefined' && WALK.on) return;
  if (typeof stopDrawing === 'function') stopDrawing();
  if (ui.mdim && typeof mdStop === 'function') mdStop();
  if (ui.flrDraw && typeof flrStop === 'function') flrStop();
  if (ui.sofDraw && typeof sofStop === 'function') sofStop();
  if (ui.stDraw && typeof stdStop === 'function') stdStop();
  if (ui.stBox && typeof stbStop === 'function') stbStop();
  ui.beamDraw = { a: null, at: null };
  if (ui.tab !== 'room') ui.tab = 'room'; // started from the Molding page
  if (ui.viewMode !== 'plan') setView('plan');
  render(); beamHint();
}
function beamStop() { ui.beamDraw = null; render(); beamHint(); }
function beamLive() {
  const svg = document.getElementById('plan'); if (!svg || !ui.beamDraw) return;
  let g = svg.querySelector(':scope > g.guide.beam-live');
  if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'guide beam-live'); g.setAttribute('pointer-events', 'none'); svg.appendChild(g); }
  const { a, at } = ui.beamDraw, px = ui.px || 1, lay = ui.beamLay || {}; let s = '';
  if (at) s += `<circle class="md-snap nss" cx="${at.x}" cy="${at.y}" r="${5 * px}"/>`;
  if (a && at) { const P = beamPoly({ x1: a.x, y1: a.y, x2: at.x, y2: at.y, w: lay.w || BEAM_W }); s += `<polygon class="p-beam live nss" points="${P.map(p => `${p.x},${p.y}`).join(' ')}"/><text class="p-beam-t" x="${(a.x + at.x) / 2}" y="${(a.y + at.y) / 2}" font-size="${11 * px}" text-anchor="middle" dominant-baseline="middle">${fmtLen(Math.hypot(at.x - a.x, at.y - a.y), 1)}</text>`; }
  g.innerHTML = s;
}
function beamDown(e) {
  if (!ui.beamDraw || ui.viewMode !== 'plan' || e.button === 1) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (e.button === 2) { if (ui.beamDraw.a) { ui.beamDraw.a = null; beamLive(); beamHint(); } else beamStop(); return; }
  if (e.button !== 0) return;
  const p = beamSnap(e.currentTarget, e, ui.beamDraw.a);
  if (!ui.beamDraw.a) { ui.beamDraw.a = p; ui.beamDraw.at = p; beamLive(); beamHint(); return; }
  const a = ui.beamDraw.a, lay = ui.beamLay || {}; ui.beamDraw = { a: null, at: null }; beamHint();
  if (Math.hypot(p.x - a.x, p.y - a.y) < 12) { flash('A beam needs to be at least 12" long'); render(); return; }
  mutate(() => { const rm = curRoom(); rm.beams = rm.beams || []; rm.beams.push({ id: uid('bm'), x1: a.x, y1: a.y, x2: p.x, y2: p.y, w: lay.w || BEAM_W, h: lay.h || BEAM_H }); });
  flash('Beam added. Click the next one, or Esc when done.');
}
function beamMove(e) { if (!ui.beamDraw || ui.viewMode !== 'plan') return; ui.beamDraw.at = beamSnap(e.currentTarget, e, ui.beamDraw.a); beamLive(); }
(function beamInit() {
  const hook = () => {
    const svg = document.getElementById('plan'); if (!svg || svg._beam) return; svg._beam = true;
    svg.addEventListener('pointerdown', beamDown, true);
    svg.addEventListener('pointermove', beamMove);
    svg.addEventListener('contextmenu', e => { if (ui.beamDraw) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
  window.addEventListener('keydown', e => {
    if (typeof ui === 'undefined' || !ui.beamDraw || e.key !== 'Escape') return;
    e.stopImmediatePropagation(); if (ui.beamDraw.a) { ui.beamDraw.a = null; beamLive(); beamHint(); } else beamStop();
  }, true);
})();
if (typeof vAct === 'function') {
  const vActBeam = vAct;
  vAct = function (a, id) {
    if (a === 'v-beam-draw') { if (ui.beamDraw) beamStop(); else beamStart(); return true; }
    if (a === 'v-beam-lay') { const lay = ui.beamLay || BEAM_LAY0(); let n = 0; mutate(() => { n = beamLayout(lay.n, lay.dir, lay.w, lay.h, lay.gap, lay.from); }); flash(n ? `${n} beam${n > 1 ? 's' : ''} laid out` : 'Draw the walls first'); return true; }
    if (a === 'v-beam-pick') { if (ui.beamPick === id) beamUnpick(); else beamPick(id); return true; }
    if (a === 'v-beam-del') { mutate(() => { const rm = curRoom(); rm.beams = beamAll().filter(q => q.id !== id); if (!rm.beams.length) delete rm.beams; }); return true; }
    return vActBeam(a, id);
  };
}

/* ---------- Pick and move one beam (plan drag, arrow keys, 3D click) ---------- */
// 0.64.553 (Ayden 2026-12-18: "i cant adjust the beams" / "each individual left and right or up and down"): beams could only be
// typed. Now, like a soffit (sofPick): a click on a beam on the plan where nothing else is (or in 3D, in front of everything)
// picks it and opens its line in the bottom panel's Molding tab; a picked beam drags on the plan even over cabinets, and the
// arrow keys move it 1" (Shift 1/16"). Moving keeps its length and way; walls still cut it where it meets them (beamPieces).
function beamPick(id) {
  if (!beamAll().some(q => q.id === id)) return;
  ui.sel = null; ui.multi = []; ui.multiW = []; ui.sofPick = null; ui.beamPick = id;
  if (ui.tab === 'room') { ui.dock = 'molding'; ui.dockOpen = true; if (ui.dockMin) ui.dockMin = false; }
  render();
  requestAnimationFrame(() => { const el = document.querySelector(`[data-beamrow="${CSS.escape(id)}"]`); if (el) el.scrollIntoView({ block: 'nearest' }); });
}
function beamUnpick() { if (!ui.beamPick) return; ui.beamPick = null; render(); }
// The beam under a plan point (as drawn, before walls cut it), the picked one first.
function beamHitPlan(p) {
  const A = beamRaw().slice().reverse().sort((a, b) => (b.id === ui.beamPick) - (a.id === ui.beamPick));
  return A.find(b => inPoly(p, beamPoly(b))) || null;
}
// Plan drag (views2d.js mode 'beam'): the whole beam follows the pointer, snapped to the plan grid like a wall drag.
function beamDragStart(b, p) { return { mode: 'beam', id: b.id, p0: p, b0: { x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2 }, live: false }; }
function beamDragTo(d, p) {
  const b = beamAll().find(q => q.id === d.id); if (!b) return;
  const gr = typeof lay === 'function' && lay().grid > 0 ? lay().grid : 1, dx = Math.round((p.x - d.p0.x) / gr) * gr, dy = Math.round((p.y - d.p0.y) / gr) * gr;
  Object.assign(b, d.b0); beamShift(b, dx, dy);
  const at = beamAt(b); flash(`Beam ${fmtLen(at.x)} from the left, ${fmtLen(at.y)} from the top`);
}
function beamDragEnd(d) {
  const b = beamAll().find(q => q.id === d.id); if (!b) return;
  if (d.live) { const now = { x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2 }; Object.assign(b, d.b0); mutate(() => { Object.assign(b, now); delete b.auto; }); } // moved by hand: Lay out again leaves it
  beamPick(b.id);
}
window.addEventListener('keydown', e => {
  if (typeof ui === 'undefined' || !ui.beamPick || ui.tab !== 'room' || e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); beamUnpick(); return; }
  const k = e.shiftKey ? 1 / 16 : 1, v = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, -k], ArrowDown: [0, k] }[e.key]; if (!v) return;
  const b = beamAll().find(q => q.id === ui.beamPick); if (!b) return;
  e.preventDefault(); e.stopImmediatePropagation();
  mutate(() => { beamShift(b, v[0], v[1]); delete b.auto; });
}, true);
// 3D: the beam under the cursor when it is in front of everything else (view3d.js, next to the soffit pick).
function beamHit3(v, cx, cy) {
  if (!v || !v.renderer || !beamAll().length) return null;
  const r = v.renderer.domElement.getBoundingClientRect(), m = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  const rc = new THREE.Raycaster(); rc.setFromCamera(m, v.cam);
  const shown = o => { for (let x = o; x; x = x.parent) if (x.visible === false) return false; return true; };
  const h = rc.intersectObjects(v.root.children, true).find(h => h.object.isMesh && shown(h.object) && !(h.object.material && h.object.material.transparent && h.object.material.opacity < 0.5) && !h.object.userData.noBounds);
  if (!h) return null;
  for (let o = h.object; o; o = o.parent) if (o.userData && o.userData.beam) return o.userData.beam;
  return null;
}

/* ---------- 3D ---------- */
function beams3(v) {
  beamList().forEach(b => {
    const look = beamLook(b), L = beamLen(b), top = beamTop(b), h = Math.min(+b.h, top);
    const grp = new THREE.Group(); grp.position.set((b.x1 + b.x2) / 2, 0, (b.y1 + b.y2) / 2); grp.rotation.y = Math.atan2(-(b.y2 - b.y1), b.x2 - b.x1);
    // Grain runs along the beam (box3's x is its length), the short way when picked (0.64.441 rule, grainLong3).
    const mesh = box3(L, h, +b.w, grainLong3(mat3(look), L, +b.w, b.grain === 'short'), 0, top - h / 2, 0); mesh.castShadow = true; mesh.receiveShadow = true;
    grp.add(mesh); grp.userData.noBounds = true; grp.userData.beam = b.id; v.root.add(grp);
  });
}

/* ---------- Elevation ---------- */
// A beam that comes to this wall's face shows its end (or its side where it runs along the wall).
function beamElevSVG(w, side, L) {
  const A = beamList(); if (!A.length) return '';
  const g = wg(w), t = (w.thick || 4) / 2;
  return A.map(b => {
    const P = beamPoly(b).map(p => { const dx = p.x - w.x1, dy = p.y - w.y1; return { u: dx * g.u.x + dy * g.u.y, n: (dx * g.n.x + dy * g.n.y) * side - t }; });
    const n0 = Math.min(...P.map(p => p.n)), n1 = Math.max(...P.map(p => p.n)); if (n1 < 0.5 || n0 > 3) return '';
    const a0 = Math.max(0, Math.min(...P.map(p => p.u))), a1 = Math.min(L, Math.max(...P.map(p => p.u))); if (a1 - a0 < 0.5) return '';
    const x = side === 1 ? a0 : L - a1, top = beamTop(b);
    return `<rect class="ev-beam nss" x="${x}" y="${-top}" width="${a1 - a0}" height="${b.h}"><title>Ceiling beam ${fmtLen(b.w)} × ${fmtLen(b.h)}</title></rect>`;
  }).join('');
}
