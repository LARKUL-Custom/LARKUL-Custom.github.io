/* ---------- Copy and paste ---------- */
// Ctrl+C copies the selected cabinet or shape, Ctrl+X cuts it, Ctrl+V pastes it (at the pointer in the plan, elevation or 3D,
// next to the original, or on the first wall with room in another room), Ctrl+D duplicates it.
let clip = null;
const clipName = () => !clip ? '' : clip.type === 'cab' ? 'the cabinet' : clip.type === 'cabs' ? `the ${clip.items.length} cabinets` : 'the shape';
function clipCopy(cut) {
  if (typeof qCopyMany === 'function' && qCopyMany(cut)) return true;
  const s = ui.sel; if (!s) return false;
  const o = s.type === 'cab' ? cab(s.id) : s.type === 'shape' ? shapeById(s.id) : null;
  if (!o) { if (s.type === 'wall') flash('Walls cannot be copied. Pick a cabinet or a shape.'); return false; }
  clip = { type: s.type, data: clone(o), room: S.roomId, lights: s.type === 'cab' ? cabStrips(o.id) : [] };
  if (cut) { ui.sel = null; mutate(() => { if (s.type === 'cab') S.cabinets = S.cabinets.filter(c => c.id !== s.id); else S.shapes = S.shapes.filter(x => x.id !== s.id); }); }
  flash(`${cut ? 'Cut' : 'Copied'} ${s.type === 'cab' ? (LBL[o.id] || o.name) : o.name}. Ctrl+V pastes it.`);
  return true;
}
// Where a pasted item goes: { p } a plan point, { wid, a, side } a spot on a wall, or nothing for next to the original.
function clipPaste(at) {
  if (!clip) { flash('Nothing copied yet. Select a cabinet or shape and press Ctrl+C.'); return; }
  if (!S.walls.length) { flash('Draw a wall first.'); return; }
  if (clip.type === 'cabs') return qPasteMany(at);
  return clip.type === 'cab' ? pasteCab(clip.data, at) : pasteShape(clip.data, at);
}
function pasteSpot(o, W, at, free) {
  if (at && at.p) {
    let best = null; S.walls.forEach(w => { const r = segDist(at.p, w); if (r.d < 80 && (!best || r.d < best.r.d)) best = { w, r }; });
    if (best) return free(best.w.id, best.r.side, best.r.t - W / 2);
  }
  if (at && at.wid) return free(at.wid, at.side, at.a - W / 2);
  // Next to the original when it is in this room, else the selected wall or the first wall with room.
  if (wall(o.wall)) { const g = free(o.wall, o.side, o.off + W); if (g) return g; }
  // The room side of a wall first, so a copy never lands on the back of a perimeter wall while there is room inside.
  for (const w of [wall(ui.elevWall), ...S.walls].filter(Boolean)) { const g = free(w.id, elevSide(w), 0); if (g) return g; }
  for (const w of [wall(ui.elevWall), ...S.walls].filter(Boolean)) { const g = free(w.id, -elevSide(w), 0); if (g) return g; }
  return null;
}
function pasteCab(src, at) {
  // 0.63.83: pasting at the pointer (plan or elevation) only goes into the open spot under it.
  const ex = pasteAtWall(at);
  let g;
  let shrunk = null;
  let moved = false;
  // 0.64.496: when the spot under the pointer is taken (or too narrow to shrink into), the nearest free spot in any
  // direction around the pointer: along the wall, and up or down for pieces hung on the wall (pasteNear).
  if (ex) { g = pasteGapFit(src, ex); if (!g) { g = pasteShrinkFit(src, ex); shrunk = g; } if (!g) { g = pasteNear(src, ex); moved = !!g; } if (!g) { flash(pasteNoFit(src, ex)); return; } }
  else g = pasteSpot(src, src.w, at, (wid, side, want) => pasteFit(src, wid, side, want));
  if (!g) { flash('There is no room for the copy there.'); return; }
  let nc; mutate(() => { nc = { ...clone(src), id: uid('c'), num: null, ...g }; S.cabinets.push(nc); ensureNums(); addCabStrips(nc.id, (clip && clip.lights) || []); });
  ui.sel = { type: 'cab', id: nc.id }; ui.elevWall = g.wall; renderRoom();
  if (moved) flash(`${LBL[nc.id] || nc.name} went to the nearest open spot (the spot under the pointer is taken).`);
  if (shrunk) flash(`${LBL[nc.id] || nc.name} made ${fmtLen(nc.w, 1)} wide to fit the open spot (the copy was ${fmtLen(src.w, 1)}).`);
}
/* 0.64.180 (Ayden 2026-12-02, Tracy Argyle laundry: "instead of reducing the cabinet to fit it just keeps saying it cant fit
   here"): when the copy is wider than the open spot under the pointer, it is made as wide as that spot (its height and depth
   stay) instead of being refused. A corner cabinet keeps its size, and a spot under 3" (or the pointer on a cabinet) still
   says why nothing was pasted. */
const PASTE_MIN_W = 3;
function pasteShrinkFit(src, ex) {
  if (src.corner || (typeof angledCorner === 'function' && angledCorner(src))) return null;
  const h = +src.h || 0, y = ex.y, vd = e => !isFinite(y) ? 0 : y < e ? e - y : y > e + h ? y - e - h : 0, e0 = 0.01;
  const els = pasteHeights(src, ex).map((e, i) => ({ e, i })).sort((a, b) => vd(a.e) - vd(b.e) || a.i - b.i);
  for (const { e } of els) {
    const probe = { ...src, elev: e, w: e0 }, iv = pasteFreeOffs(probe, ex.wid, ex.side).find(([a, b]) => ex.t >= a - 0.005 && ex.t <= b + e0 + 0.005);
    if (!iv) continue;
    // Rounded down to a 1/16" so it never pokes into what is beside it.
    const w = Math.floor((iv[1] - iv[0] + e0) * 16 + 1e-6) / 16;
    if (w < Math.min(PASTE_MIN_W, src.w) || w >= src.w) continue;
    return { wall: ex.wid, side: ex.side, off: r3(iv[0]), elev: e, w };
  }
  return null;
}
/* 0.63.83 (Ayden 2026-11-26): "paste where the cursor is so it can fit into spots, make size matter so it can only
   copy paste where its size can fit". A paste at the pointer goes into the open stretch of wall under the pointer
   (between cabinets, walls, doors and windows at the copy's height), lands as close to the pointer as it can there
   and butts up to a neighbour inside the snap reach. When the copy is wider than that spot, nothing is pasted and it
   says how wide the spot is. In the elevation the pointer height picks which normal height an upper settles at. */
function pasteAtWall(at) {
  if (!at) return null;
  if (at.wid && wall(at.wid)) return { wid: at.wid, side: at.side, t: +at.a, y: isFinite(at.y) ? +at.y : NaN };
  if (!at.p) return null;
  let best = null; S.walls.forEach(w => { const r = segDist(at.p, w); if (r.d < 80 && (!best || r.d < best.r.d)) best = { w, r }; });
  return best ? { wid: best.w.id, side: best.r.side, t: best.r.t, y: NaN } : null;
}
// The open offsets for c on that wall side, as [lo, hi] stretches of where its left end may go.
function pasteFreeOffs(c, wid, side) {
  const L = wg(wall(wid)).L, e = 0.005; let iv = L - c.w >= -e ? [[0, Math.max(0, L - c.w)]] : [];
  blockedOffs(c, wid, side, null).forEach(([x0, x1]) => {
    iv = iv.flatMap(([a, b]) => x1 <= a + e || x0 >= b - e ? [[a, b]] : [[a, Math.min(b, x0)], [Math.max(a, x1), b]].filter(([p, q]) => q >= p - e));
  });
  return iv;
}
// The spot in the open stretch under pointer spot t, or null when the copy is too big for it.
function pasteGapOff(c, wid, side, t) {
  const e = 0.005, g = pasteFreeOffs(c, wid, side).find(([a, b]) => t >= a - e && t <= b + c.w + e);
  if (!g) return null;
  const clamp = v => Math.max(g[0], Math.min(g[1], v)), want = clamp(t - c.w / 2);
  let off = clamp(snapOff(c, wid, side, want, null, 0));
  const reach = lay().snapReach; if (off - g[0] < reach) off = g[0]; else if (g[1] - off < reach) off = g[1];
  return r3(off);
}
function pasteGapFit(src, ex) {
  const h = +src.h || 0, y = ex.y, vd = e => !isFinite(y) ? 0 : y < e ? e - y : y > e + h ? y - e - h : 0;
  const els = pasteHeights(src, ex).map((e, i) => ({ e, i }));
  els.sort((a, b) => vd(a.e) - vd(b.e) || a.i - b.i);
  for (const { e } of els) { const off = pasteGapOff({ ...src, elev: e }, ex.wid, ex.side, ex.t); if (off !== null) return { wall: ex.wid, side: ex.side, off, elev: e }; }
  return null;
}
/* 0.64.496 (Ayden 2026-12-16: "when i go to paste i kind of want things to be placed where the cursor is, like for example
   when i copy a shelf at 61 elevation and try to paste it i cant because there isnt enough room on the sides, but there is
   enough below it"). Root cause: a paste only ever tried the copy's own height (or an upper's settle heights) and only
   slid along the wall, so a floating shelf, or anything hung on the wall that is not an upper, could not go where the
   pointer was in height, and when the spot was taken it was refused even with open wall right under it.
   Now the pointer's height counts (elevation and 3D) for everything hung on the wall, and a taken spot goes to the nearest
   open spot around the pointer in any direction. Bases and talls stay on the floor; uppers still settle at their normal
   heights first (0.59.29). Every single-cabinet paste (Ctrl+V, right-click Paste here, in plan, elevation and 3D) comes
   through pasteCab, so every kind gets it. */
// Pieces hung on the wall: they may move up or down to fit. Floor pieces (bases, talls) keep their settle heights.
const pasteHung = src => src.cat === 'Wall' || (typeof isFloatShelf === 'function' && isFloatShelf(src)) || (!PASTE_SETTLE[src.cat] && (+src.elev || 0) > 0.5);
// The highest a copy's bottom may go on that wall spot.
function pasteTop(src, ex) { const m = ceilMax({ ...src, wall: ex.wid, side: ex.side, off: ex.t - src.w / 2 }), h = +src.h || 0, H = +(wall(ex.wid) || {}).height || 96; return Math.max(0, (isFinite(m) ? m : H) - h); }
// The height the pointer asks for: the copy centred on it, rounded to 1/4", pulled onto a nearby hung piece's height
// (or the copy's own) within 1 1/2" so copies line up. NaN when the pointer gives no height (plan view).
function pasteCursorElev(src, ex) {
  if (!isFinite(ex.y) || !pasteHung(src)) return NaN;
  const h = +src.h || 0, top = pasteTop(src, ex);
  let e = Math.max(0, Math.min(top, Math.round((ex.y - h / 2) * 4) / 4)), best = 1.5;
  const lines = [+src.elev || 0];
  S.cabinets.forEach(k => { if (k.wall === ex.wid && k.side === ex.side && pasteHung(k)) lines.push(+k.elev || 0); });
  const pick = e; lines.forEach(v => { const d = Math.abs(v - pick); if (d < best && v <= top + 0.01) { best = d; e = v; } });
  return r3(e);
}
// The heights to try at the pointer: for a hung piece other than an upper the pointer's height first; then the settle heights.
function pasteHeights(src, ex) {
  const els = pasteElevs(src, ex.wid, ex.side, ex.t - src.w / 2), ce = pasteCursorElev(src, ex);
  if (!isFinite(ce)) return els;
  if (src.cat === 'Wall') return els.some(e => Math.abs(e - ce) < 0.01) ? els : [...els, ce];
  return [ce, ...els.filter(e => Math.abs(e - ce) >= 0.01)];
}
// How far from the pointer a taken spot may send the copy (past that it is refused, 0.63.83: never far away).
const PASTE_NEAR = 48;
function pasteNear(src, ex) {
  const w = wall(ex.wid); if (!w) return null;
  const h = +src.h || 0, W = +src.w || 0, L = wg(w).L, hung = pasteHung(src), top = pasteTop(src, ex);
  const base = pasteHeights(src, ex), ce = pasteCursorElev(src, ex);
  // The point the copy should sit around: the pointer, at its height or else the height it would settle at.
  const ty = isFinite(ex.y) ? ex.y : (isFinite(ce) ? ce : base[0]) + h / 2;
  const els = base.slice();
  if (hung) {
    // Lined up with what is above and below on this wall side (just under it or sitting on it), and every 1" near the pointer.
    S.cabinets.forEach(k => { if (k.wall === ex.wid && k.side === ex.side) els.push((+k.elev || 0) - h, (+k.elev || 0) + (+k.h || 0)); });
    for (let d = 0; d <= PASTE_NEAR; d += 1) els.push(ty - h / 2 - d, ty - h / 2 + d);
  }
  const seen = [], opts = els.map(e => r3(Math.max(0, Math.min(top, e)))).filter(e => { if (seen.some(x => Math.abs(x - e) < 0.01)) return false; seen.push(e); return true; });
  let best = null;
  for (const e of opts) {
    // Up or down only counts for hung pieces, from the pointer to the copy's nearest edge (0 when the pointer is in its height).
    const dy = !hung ? 0 : ty < e ? e - ty : ty > e + h ? ty - e - h : 0; if (dy > PASTE_NEAR) continue;
    const c = { ...src, elev: e };
    for (const [a, b] of pasteFreeOffs(c, ex.wid, ex.side)) {
      if (b < a - 0.005 || W > L + 0.005) continue;
      // Along the wall from the pointer to the copy's nearest end; the centres break a tie (pointer inside both).
      const off = r3(Math.max(a, Math.min(b, ex.t - W / 2))), dx = Math.max(0, off - ex.t, ex.t - off - W), s = Math.hypot(dx, dy);
      const tie = Math.hypot(off + W / 2 - ex.t, hung ? e + h / 2 - ty : 0);
      if (s <= PASTE_NEAR && (!best || s < best.s - 1e-6 || (Math.abs(s - best.s) <= 1e-6 && tie < best.tie))) best = { s, tie, off, e };
    }
  }
  return best && { wall: ex.wid, side: ex.side, off: best.off, elev: best.e };
}
// Why it did not go in: the pointer is on something, or the open spot there is narrower than the copy.
function pasteNoFit(src, ex) {
  const el = pasteElevs(src, ex.wid, ex.side, ex.t - src.w / 2)[0], spec = { ...src, elev: el };
  const L = wg(wall(ex.wid)).L, obs = obstacles(ex.wid, ex.side, spec, null), t = ex.t;
  const name = LBL[src.id] || src.name || 'the cabinet';
  if (obs.some(o => t > o.a0 + 0.01 && t < o.a1 - 0.01)) return `That spot is taken. Point at open wall to paste ${name}.`;
  const eLo = ex.side === 1 ? 'L' : 'R', eHi = ex.side === 1 ? 'R' : 'L', pad = (o, e) => o.kind === 'wall' ? wallPad(src, e) : 0;
  const lo = obs.filter(o => o.a1 <= t + 0.01).reduce((m, o) => Math.max(m, o.a1 + pad(o, eLo)), 0);
  const hi = obs.filter(o => o.a0 >= t - 0.01).reduce((m, o) => Math.min(m, o.a0 - pad(o, eHi)), L);
  return `${name} is ${fmtLen(src.w, 1)} wide and the open spot there is only ${fmtLen(Math.max(0, hi - lo), 1)}. Nothing was pasted.`;
}
/* 0.59.29 (Ayden 2026-11-20): a pasted cabinet goes where it fits and settles at its normal height, not the
   copy's odd one; he moves it up or down himself after. Bases and talls go to the floor (their library height),
   uppers line their top up with the nearest upper on that wall (else the library height), and an upper with no
   room there goes up to the ceiling line or back down to the standard height, whichever lands nearest. */
const PASTE_SETTLE = { Base: 1, Wall: 1, Tall: 1 };
function pasteElevs(src, wid, side, want) {
  const cur = +src.elev || 0;
  if (!PASTE_SETTLE[src.cat] || (typeof isFloatShelf === 'function' && isFloatShelf(src))) return [cur];
  const l = src.libId ? libItem(src.libId) : null, libE = l && l.cat === src.cat && isFinite(+l.elev) ? +l.elev : null;
  // 0.64.180: a base or tall hung up off the floor (the laundry's 18" up pair-door talls) also tries its own height.
  if (src.cat !== 'Wall') { const e = libE !== null ? libE : 0; return Math.abs(cur - e) > 0.01 ? [e, cur] : [e]; }
  const h = +src.h || 0, probe = { ...src, wall: wid, side, off: want }, max = ceilMax(probe), top = isFinite(max) ? max : Infinity;
  const fit = e => r3(Math.max(0, Math.min(e, top - h)));
  // The nearest upper on this wall side: its top is the line the copy hangs from.
  let near = null, nd = Infinity;
  S.cabinets.forEach(k => {
    if (k.wall !== wid || k.side !== side || k.cat !== 'Wall' || (typeof isFloatShelf === 'function' && isFloatShelf(k))) return;
    const d = Math.max(0, k.off - (want + src.w), want - (k.off + k.w)); if (d < nd) { nd = d; near = k; }
  });
  const out = [];
  if (near) out.push(fit(near.elev + near.h - h));
  out.push(fit(libE !== null ? libE : cur));
  if (isFinite(top)) out.push(fit(top - h));
  return out.filter((e, i) => out.findIndex(x => Math.abs(x - e) < 0.01) === i);
}
// The spot nearest want along the wall at one of those heights. The first height is the normal one; another
// only wins when it lands more than a foot closer.
function pasteFit(src, wid, side, want) {
  let best = null;
  pasteElevs(src, wid, side, want).forEach((e, i) => {
    const off = findFree({ ...src, elev: e }, wid, side, want, null); if (off === null) return;
    const s = Math.abs(off - want) + (i ? 12 : 0); if (!best || s < best.s - 1e-9) best = { s, off, e };
  });
  return best && { wall: wid, side, off: r3(best.off), elev: best.e };
}
function pasteShape(src, at) {
  const W = shapeBox(src.pts).w;
  const free = (wid, side, want) => { const L = wg(wall(wid)).L; return { wall: wid, side, off: r3(Math.max(0, Math.min(Math.max(0, L - W), want))) }; };
  const g = pasteSpot(src, W, at, free);
  let ns; mutate(() => { ns = { ...clone(src), id: uid('s'), ...g }; S.shapes.push(ns); });
  ui.sel = { type: 'shape', id: ns.id }; ui.elevWall = g.wall; renderRoom();
}
// 0.64.496: where the pointer is, for a paste there: a plan point, or a wall face spot with its height in the elevation
// and 3D (wallAt in app.js), or in 3D off the walls the floor point under it. null when it is over none of the views.
let clipPtr = null;
document.addEventListener('pointermove', e => { clipPtr = e.target.closest && e.target.closest('#plan,#elev,#room3d') ? { clientX: e.clientX, clientY: e.clientY } : null; }, true);
function clipAtClient(pt) {
  const el = pt && document.elementFromPoint(pt.clientX, pt.clientY); if (!el) return null;
  if (el.closest('#plan')) return { p: toWorld(pt) };
  const wa = typeof wallAt === 'function' ? wallAt(pt) : null;
  if (wa) return { wid: wa.wid, a: wa.a, side: wa.side, y: wa.y };
  if (el.closest('#room3d') && roomViewer && roomViewer.ok) { const p = roomViewer.floorPoint(pt.clientX, pt.clientY); return p ? { p } : null; }
  return null;
}
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || jobs.shown || ui.tab !== 'room' || ui.quick) return;
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || String(getSelection() || '')) return;
  const k = e.key.toLowerCase();
  if (k === 'c' || k === 'x') { if (clipCopy(k === 'x')) e.preventDefault(); }
  else if (k === 'v') { e.preventDefault(); clipPaste(clipAtClient(clipPtr)); }
  // Ctrl+A (Cmd+A) picks every cabinet in the room, like Pick all in the Pick sets (cabgroups.js), not the page's text.
  else if (k === 'a' && !e.target.isContentEditable && typeof cgPickSet === 'function') { e.preventDefault(); cgPickSet('all'); }
  else if (k === 'd' && ui.sel && (ui.sel.type === 'cab' || ui.sel.type === 'shape')) { e.preventDefault(); const keep = clip; clip = { type: ui.sel.type, data: clone(ui.sel.type === 'cab' ? cab(ui.sel.id) : shapeById(ui.sel.id)) }; clipPaste(null); clip = keep; }
});
