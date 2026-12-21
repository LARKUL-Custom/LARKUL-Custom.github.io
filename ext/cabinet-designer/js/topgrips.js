// 0.64.203 (Ayden 2026-12-03: "editing tops still feels like shit, i want it to be an easier system"): edit a countertop
// right on the plan, the way you would by hand, instead of through tables of numbers.
//  - A picked top stands out (solid outline) and gets a round handle on each edge you can move: its two ends, its front
//    edge, and (a top placed by hand, not on an island) its back edge. Drag a handle and only that edge moves. It snaps to
//    the ends of the cabinets under it, a normal overhang past them, the walls and the other tops; a label shows the
//    overhang and the length (or depth) as you go. Shift drags finer with no snapping.
//  - Each side carries a tag saying what it has now ("4" splash", "1" over", "waterfall", "against wall"). Click a tag to
//    change that side (the same choices as right-clicking it).
//  - Split: cut a top in two where you click (it snaps to the joints between the cabinets under it). Join: put two
//    tops that touch end to end back into one.
// Automatic tops keep following their cabinets as before. Splitting or joining one makes it a top placed by hand (it then
// keeps its own size), so later cabinet changes don't move the cut.
'use strict';

// The top whose handles show: the picked top, else the one lit in the Room's Tops panel.
function tgKey() {
  if (ui.printing || ui.drawWalls || ui.placing || ui.drawMold || ui.topEdit) return '';
  const k = typeof topSelKey === 'function' ? topSelKey() : '';
  if (k) return k;
  return typeof ctjTopsMode === 'function' && ctjTopsMode() && ui.topRun ? ui.topRun : '';
}
// The plan points for a top's edges in its wall's frame (along the wall, out from the wall's centre line).
function tgGeo(r) {
  const fr = ctjFrame(r), x0 = ctX0(r), x1 = ctX1(r), f = fr.f, d = r.depth;
  const ang0 = Math.atan2(fr.u.y, fr.u.x) * 180 / Math.PI, ang = ang0 > 90 || ang0 <= -90 ? ang0 + 180 : ang0;
  return { fr, x0, x1, f, d, ang, at: fr.at };
}
// Which edges of a top can be dragged. An end joined to another top at a corner is set by the corner (click its dot).
function tgParts(r) {
  const j = r.joints || {}, parts = ['front'];
  if (!j.S) parts.push('S'); if (!j.E) parts.push('E');
  if (r.generic && !r.backPanel) parts.push('back');
  return parts;
}
// What a side has on it now, in a few words for its tag.
function tgTagText(r, part) {
  if (part === 'back') return r.bs > 0 ? `${fmtLen(r3(r.bs), 1)} splash` : 'no splash';
  if (part === 'front') { const v = topOv(r, 'F'); return v === null ? `${fmtLen(r3(r.depth), 1)} deep` : `${fmtLen(r3(v), 1)} over`; }
  if (r['wf' + part]) return 'waterfall';
  if (r['ss' + part]) return 'side splash';
  const v = topOv(r, part);
  if (v === null) return 'open end';
  if (Math.abs(v) < 0.01 && r['block' + part]) return 'against wall';
  return `${fmtLen(r3(v), 1)} over`;
}
// SVG for the picked top: outline, handles, tags, the split line and the drag label. px: world units per screen pixel.
function topGripsSVG(px) {
  const key = tgKey(); if (!key) return '';
  const r = topRunByKey(key); if (!r || !r.on || !wall(r.wall)) return '';
  const G = tgGeo(r), { at, x0, x1, f, d } = G, q = r.poly || [at(x0, f), at(x1, f), at(x1, f + d), at(x0, f + d)];
  let s = `<g class="tg">`;
  s += `<polygon class="tg-out" points="${q.map(p => `${r3(p.x)},${r3(p.y)}`).join(' ')}" pointer-events="none"/>`;
  const fs = 11 * px, mid = (x0 + x1) / 2, n = fr => ({ x: G.fr.g.n.x * r.side * fr, y: G.fr.g.n.y * r.side * fr }), u = G.fr.u;
  // A label box (level, easy to read on any wall) set just off point p in direction dir, clear of the edge.
  const box = (cls, p, dir, txt, attrs = '', gap = 5) => {
    const w = (txt.length * 0.58 + 1.4) * fs, h = 1.7 * fs, k = Math.abs(dir.x) * w / 2 + Math.abs(dir.y) * h / 2 + gap * px;
    const cx = p.x + dir.x * k, cy = p.y + dir.y * k;
    return `<g class="${cls}"${attrs} transform="translate(${r3(cx)} ${r3(cy)})">`
      + `<rect x="${r3(-w / 2)}" y="${r3(-h / 2)}" width="${r3(w)}" height="${r3(h)}" rx="${r3(cls === 'tg-tag' ? h / 2 : 0.4 * fs)}"/>`
      + `<text x="0" y="0" font-size="${r3(fs)}" text-anchor="middle" dominant-baseline="central">${esc(txt)}</text></g>`;
  };
  const tag = (part, p, dir) => box('tg-tag', p, dir, tgTagText(r, part), ` data-tt="${esc(key + '|' + part)}"`, 10).replace('>', `><title>${esc(ctjSideName(r, part))}: click to change it</title>`);
  const grip = (part, p) => `<circle class="tg-grip" data-tg="${esc(key + '|' + part)}" cx="${r3(p.x)}" cy="${r3(p.y)}" r="${r3(6.5 * px)}"><title>Drag to move the ${esc(ctjSideName(r, part).toLowerCase())}</title></circle>`;
  const parts = tgParts(r), j = r.joints || {}, out = n(1), inn = n(-1), uS = { x: -u.x, y: -u.y };
  const endPt = e => at(e === 'S' ? x0 : x1, f + d / 2);
  // Tags: the front's just outside the front edge, the back's just inside the back edge, the ends' outside them (none
  // where a corner joins: its dot sets that).
  s += tag('front', at(mid, f + d), out);
  s += box('tg-tag', at(mid, f), out, tgTagText(r, 'back'), ` data-tt="${esc(key + '|back')}"`, 4).replace('>', `><title>Back edge: click to change it</title>`);
  ['S', 'E'].forEach(e => { if (!j[e]) s += tag(e, endPt(e), e === 'S' ? uS : u); });
  parts.forEach(p => { s += grip(p, p === 'front' ? at(mid, f + d) : p === 'back' ? at(mid, f) : endPt(p)); });
  // Corner dots for this top's corners, even with tops hidden in the plan (they hold its mitered / runs-through choice).
  if (!planTopsOn() && typeof ctjPlanSVG === 'function') s += ctjPlanSVG(px);
  // Split: the cut line under the mouse, and the two lengths.
  if (ui.topSplit === key && isFinite(ui.topSplitT)) {
    const a = at(ui.topSplitT, f - 3 * px), b = at(ui.topSplitT, f + d + 3 * px), L = tgLeftCut(r, ui.topSplitT);
    s += `<line class="tg-cut" x1="${r3(a.x)}" y1="${r3(a.y)}" x2="${r3(b.x)}" y2="${r3(b.y)}"/>`;
    s += box('tg-read', at(ui.topSplitT, f + d), out, `${fmtLen(r3(L), 1)}  |  ${fmtLen(r3(r.len - L), 1)}`, '', 34);
  }
  // While dragging: what the edge is now.
  const dr = tgDrag;
  if (dr && dr.live && dr.key === key && dr.read) {
    const pp = dr.part === 'front' ? [at(mid, f + d), out] : dr.part === 'back' ? [at(mid, f), out] : [endPt(dr.part), dr.part === 'S' ? uS : u];
    s += box('tg-read', pp[0], pp[1], dr.read, '', 38);
  }
  return s + '</g>';
}
// Length of the piece on the left (as you face the wall) when cut at t along the wall.
const tgLeftCut = (r, t) => r.side === 1 ? t - ctX0(r) : ctX1(r) - t;

/* ---------- Snapping ---------- */
// Places along the wall an end can snap to: cabinet ends on this wall and side, a normal overhang past the cabinets under
// the top, the walls' faces and the other tops' ends.
function tgEndSnaps(r) {
  const out = [], eo = topOver();
  S.cabinets.forEach(c => { if (c.wall === r.wall && c.side === r.side && !c.autoOf) out.push(c.off, c.off + c.w); });
  const u = r.generic ? topUnder(r) : { lo: r.start, hi: r.end };
  if (u) out.push(u.lo, u.hi, u.lo - eo, u.hi + eo, u.lo - 1, u.hi + 1);
  const { lo, hi } = wallFaces(r.wall, r.side); out.push(lo, hi);
  countertopRuns().forEach(q => { if (q.key !== r.key && q.on && q.wall === r.wall) out.push(ctX0(q), ctX1(q)); });
  return out.filter(isFinite);
}
// Depths (out from the wall line) the front edge can snap to: the cabinets' fronts, a normal overhang past them, 1" past.
function tgFrontSnaps(r, fr) {
  const out = [], base = fr.f - (r.back || 0);
  const u = r.generic ? topUnder(r) : { d: r.d };
  if (u) [0, topOver(), 1].forEach(v => out.push(base + u.d + v));
  countertopRuns().forEach(q => { if (q.key !== r.key && q.on && q.wall === r.wall && q.side === r.side) out.push(ctjFrame(q).f + q.depth); });
  return out;
}
function tgSnap(v, list, tol, fine) {
  if (!fine) { let best = null; list.forEach(c => { const dd = Math.abs(c - v); if (dd < tol && (!best || dd < best.dd)) best = { c, dd }; }); if (best) return r3(best.c); }
  const st = fine ? 16 : 8; return Math.round(v * st) / st;
}

/* ---------- Dragging an edge ---------- */
let tgDrag = null;
// Moves edge `part` of the top to along-wall t / out-from-wall o (plan frame of the top's wall). No undo step here.
function tgSetEdge(d, t, o) {
  const r = topRunByKey(d.key); if (!r) return;
  const g = topGen(r);
  if (d.part === 'S' || d.part === 'E') {
    if (g) {
      const s0 = d.g0.off, e0 = d.g0.off + d.g0.len;
      if (d.part === 'S') { const ns = Math.min(e0 - 1, t); g.off = r3(ns); g.len = r3(e0 - ns); }
      else g.len = r3(Math.max(1, t - s0));
      topHand(g, d.part);
    } else {
      const o2 = S.ctRuns[r.key] = S.ctRuns[r.key] || {}, span = r.end - r.start;
      if (d.part === 'S') o2.ovS = r3(Math.max(-span + 1, r.start - t)); else o2.ovE = r3(Math.max(-span + 1, t - r.end));
    }
    return;
  }
  if (d.part === 'front') {
    if (g) { g.depth = r3(Math.max(1, o - d.f0)); topHand(g, 'F'); }
    else { const o2 = S.ctRuns[r.key] = S.ctRuns[r.key] || {}; o2.ovF = r3(Math.max(-r.d + 1, d.ovF0 + (o - d.front0))); }
    return;
  }
  if (d.part === 'back' && g) {
    // The front edge stays where it is; the back moves (off the wall, never into it).
    const out = Math.max(0, r3(o - d.wallF)), front = d.wallF + d.g0.out + d.g0.depth;
    if (out > 0) g.out = out; else delete g.out;
    g.depth = r3(Math.max(1, front - d.wallF - out)); topHand(g, 'F');
  }
}
// The label shown while dragging.
function tgReadout(d) {
  const r = topRunByKey(d.key); if (!r) return '';
  if (d.part === 'front') { const v = topOv(r, 'F'); return `${fmtLen(r3(r.depth), 1)} deep${v === null ? '' : ` · ${fmtLen(r3(v), 1)} over`}`; }
  if (d.part === 'back') return `${fmtLen(r3(Math.max(0, r.back || 0)), 1)} off the wall · ${fmtLen(r3(r.depth), 1)} deep`;
  const v = topOv(r, d.part); return `${v === null ? '' : `${fmtLen(r3(v), 1)} over · `}${fmtLen(r3(r.len), 1)} long`;
}
document.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !e.target.closest) return;
  const gEl = e.target.closest('#plan [data-tg]'), tEl = e.target.closest('#plan [data-tt]');
  if (tEl) {
    e.stopPropagation(); e.preventDefault();
    const id = tEl.dataset.tt; ui.suppressClick = true; setTimeout(() => { ui.suppressClick = false; }, 0);
    setTimeout(() => ctjEdgeCtx(id, e.clientX + 6, e.clientY + 6), 0); return;
  }
  if (!gEl) return;
  const [key, part] = gEl.dataset.tg.split('|'), r = topRunByKey(key); if (!r) return;
  e.stopPropagation(); e.preventDefault();
  const fr = ctjFrame(r), g = topGen(r), w = wall(r.wall);
  tgDrag = {
    key, part, x: e.clientX, y: e.clientY, live: false, snap: JSON.stringify(S),
    g0: g ? { off: +g.off || 0, len: +g.len || 0, depth: +g.depth || 0, out: Math.max(0, +g.out || 0) } : null,
    f0: fr.f, wallF: w.thick / 2, front0: fr.f + r.depth, ovF0: r.ovF || 0,
    ends: tgEndSnaps(r), fronts: tgFrontSnaps(r, fr)
  };
}, true);
document.addEventListener('pointermove', e => {
  const d = tgDrag;
  if (d) {
    if (!d.live && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) return;
    d.live = true;
    const r = topRunByKey(d.key); if (!r) return;
    const fr = ctjFrame(r), p = toWorld(e), tol = 8 * ui.px, fine = e.shiftKey;
    const t = tgSnap(fr.along(p), d.ends, tol, fine);
    let o = fr.out(p);
    if (d.part === 'front') o = tgSnap(o, d.fronts, tol, fine);
    else if (d.part === 'back') o = tgSnap(o, [d.wallF], tol, fine);
    tgSetEdge(d, t, o); d.read = tgReadout(d);
    renderPlan(); if (typeof renderElev === 'function' && ui.viewMode !== 'plan') renderElev();
    return;
  }
  // Split mode: the cut line follows the mouse over the top.
  if (ui.topSplit && e.target.closest && e.target.closest('#plan')) {
    const r = topRunByKey(ui.topSplit); if (!r) return;
    const t = tgSplitT(r, toWorld(e), e.shiftKey);
    if (t !== ui.topSplitT) { ui.topSplitT = t; renderPlan(); }
  }
});
document.addEventListener('pointerup', () => {
  const d = tgDrag; tgDrag = null; if (!d) return;
  if (d.live) { undoStack.push(d.snap); redoStack = []; save(); ui.suppressClick = true; render(); setTimeout(() => { ui.suppressClick = false; }, 0); }
});

/* ---------- Split and join ---------- */
// Where a split at plan point p cuts: along the wall, snapped to a joint between the cabinets under the top.
function tgSplitT(r, p, fine) {
  const fr = ctjFrame(r), [x0, x1] = tgCutRange(r), t = Math.max(x0, Math.min(x1, fr.along(p)));
  const joints = [];
  S.cabinets.forEach(c => { if (c.wall === r.wall && c.side === r.side && c.cat !== 'Wall' && !c.autoOf) joints.push(c.off, c.off + c.w); });
  return Math.max(x0, Math.min(x1, tgSnap(t, joints.filter(v => v >= x0 && v <= x1), 12 * ui.px, fine)));
}
// Where a top can be cut: not inside a corner's miter or joint (that piece has to stay whole), 1" in from each end.
function tgCutRange(r) {
  const fr = ctjFrame(r), q = r.poly, j = r.joints || {};
  let lo = ctX0(r), hi = ctX1(r);
  if (q && q.length >= 4) {
    if (j.S) lo = Math.max(fr.along(q[0]), fr.along(q[q.length - 1]));
    if (j.E) hi = Math.min(fr.along(q[1]), fr.along(q[2]));
  }
  return [lo + 1, hi - 1];
}
// Turns an automatic top into a top placed by hand with the same size and sides (the automatic one is deleted, so
// Rebuild tops leaves it off). Returns the new placed top, or the top itself if it was placed already. No mutate.
function tgToPlaced(r) {
  const g0 = topGen(r); if (g0) return g0;
  const o = S.ctRuns[r.key] || {}, s = ctX0(r), j = r.joints || {};
  // A corner can move the slab's end past the run's own (a miter); the placed top starts at the run's own ends so the
  // corner finds it and shapes it the same way again.
  const a0 = j.S ? r.start - r.ovS : s, a1 = j.E ? r.end + r.ovE : ctX1(r);
  const g = { id: uid('gt'), name: 'Top on ' + wallName(wall(r.wall)), wall: r.wall, side: r.side, off: r3(a0), len: r3(a1 - a0), z: r3(r.top) };
  if (r.backPanel) { g.depth = r3(r.d + r.ovF); if (has(o, 'ovB')) g.ovB = o.ovB; }
  else { g.depth = r3(r.depth); if ((r.back || 0) > 0) g.out = r3(r.back); }
  if (r.thick !== r.tpl.thick) g.thick = r.thick;
  ['top', 'bs', 'price', 'rate', 'jS', 'jE', 'ssS', 'ssE', 'wfS', 'wfE'].forEach(k => { if (has(o, k)) g[k] = o[k]; });
  if (!has(o, 'top')) g.top = r.tpl.id;
  // Edges set by hand on the automatic top stay set; the rest keep following the overhang rule.
  ['S', 'E', 'F'].forEach(k => { if (has(o, 'ov' + k)) topHand(g, k); });
  S.genTops = S.genTops || []; S.genTops.push(g);
  const keep = S.ctRuns[r.key] = S.ctRuns[r.key] || {}; keep.del = true; keep.cabs = r.cabs.slice(); delete keep.off;
  return g;
}
// The end of a placed top at the low (S) or high (E) along-wall end: its own settings for that end.
const TG_END = e => ['j' + e, 'ss' + e, 'wf' + e];
function topSplitAt(key, t) {
  const r = topRunByKey(key); if (!r) return null;
  const [lo, hi] = tgCutRange(r);
  if (!(t >= lo - 0.01 && t <= hi + 0.01)) { flash(hi > lo ? 'Cut inside the top, clear of its corners.' : 'This top is too short to cut.'); return null; }
  let made = null;
  mutate(() => {
    const g = tgToPlaced(r), s = +g.off || 0, e = s + (+g.len || 0);
    const cut = Math.max(s + 0.5, Math.min(e - 0.5, t));
    const g2 = { ...clone(g), id: uid('gt'), name: (g.name || 'Top') + ' 2', off: r3(cut), len: r3(e - cut) };
    g.len = r3(cut - s);
    TG_END('E').forEach(k => delete g[k]); TG_END('S').forEach(k => delete g2[k]);
    // The cut ends stay where they were cut; the outer ends keep what they had (g2 is a copy of g, so its far end was g's).
    const h0 = g.hand || {}; g2.hand = h0.E ? { E: 1 } : {}; g.hand = h0.S ? { S: 1 } : {}; if (h0.F) { g.hand.F = 1; g2.hand.F = 1; }
    topHand(g, 'E'); topHand(g2, 'S');
    S.genTops.push(g2); made = [g, g2];
  });
  ui.topSplit = ''; ui.topSplitT = NaN;
  if (made) { topSelect('gen:' + made[0].id); flash(`Top cut in two: ${fmtLen(r3(made[0].len), 1)} and ${fmtLen(r3(made[1].len), 1)}. Ctrl+Z puts it back.`); }
  return made;
}
// The top that touches this one end to end (same wall and side, same height), and which of its ends: { r, mine, theirs }.
function topJoinable(r) {
  if (!r) return null;
  const x0 = ctX0(r), x1 = ctX1(r);
  for (const q of countertopRuns()) {
    if (q.key === r.key || !q.on || q.wall !== r.wall || q.side !== r.side || Math.abs(q.top - r.top) > 0.5) continue;
    const q0 = ctX0(q), q1 = ctX1(q);
    if (Math.abs(q0 - x1) < 0.6) return { r: q, mine: 'E' };
    if (Math.abs(q1 - x0) < 0.6) return { r: q, mine: 'S' };
  }
  return null;
}
function topJoin(key) {
  const r = topRunByKey(key), n = topJoinable(r);
  if (!n) { flash('No top touches this one end to end on the same wall.'); return false; }
  const nKey = n.r.key;
  let id = '';
  mutate(() => {
    const a = tgToPlaced(r), b = tgToPlaced(n.r);
    const as = +a.off || 0, ae = as + (+a.len || 0), bs = +b.off || 0, be = bs + (+b.len || 0);
    const s = Math.min(as, bs), e = Math.max(ae, be);
    // The far end's settings come from the other top.
    TG_END(n.mine).forEach(k => { if (has(b, k)) a[k] = b[k]; else delete a[k]; });
    // 0.64.431: the far end's hand setting comes from the other top too.
    { const ha = { ...(a.hand || {}) }; if ((b.hand || {})[n.mine]) ha[n.mine] = 1; else delete ha[n.mine]; if ((b.hand || {}).F) ha.F = 1; a.hand = ha; }
    a.off = r3(s); a.len = r3(e - s); a.depth = Math.max(+a.depth || 0, +b.depth || 0);
    S.genTops = S.genTops.filter(x => x.id !== b.id); id = a.id;
  });
  topSelect('gen:' + id); flash(`Joined into one top, ${fmtLen(r3(topRunByKey("gen:" + id).len), 1)} long. Ctrl+Z splits it again.`);
  void nKey; return true;
}
function topSplitStart(key) {
  const r = topRunByKey(key); if (!r) return;
  if (typeof setView === 'function' && ui.viewMode !== 'plan') setView('plan');
  ui.topSplit = key; ui.topSplitT = NaN; renderPlan();
  flash('Click on the top where it should be cut. It snaps to the joints between cabinets (Shift for anywhere). Esc cancels.');
}
// Split mode: a click on the top cuts it; anywhere else cancels.
document.addEventListener('pointerdown', e => {
  if (!ui.topSplit || e.button !== 0 || !e.target.closest || !e.target.closest('#plan')) return;
  e.stopPropagation(); e.preventDefault();
  const r = topRunByKey(ui.topSplit); if (!r) { ui.topSplit = ''; return; }
  const p = toWorld(e), hit = ctjSideAt(p, 24 * ui.px, [r]);
  if (!hit || hit.r.key !== r.key) { ui.topSplit = ''; ui.topSplitT = NaN; renderPlan(); flash('Split cancelled.'); return; }
  topSplitAt(r.key, tgSplitT(r, p, e.shiftKey));
}, true);
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !ui.topSplit) return;
  e.stopImmediatePropagation(); ui.topSplit = ''; ui.topSplitT = NaN; renderPlan(); flash('Split cancelled.');
}, true);
function topGripAct(a, id) {
  switch (a) {
    case 'tsel-split': topSplitStart(id); return true;
    case 'tsel-join': topJoin(id); return true;
    case 'tsel-sink': {
      // Ayden 2026-12-03 ("list to pick from"): the sinks and cooktops, by folder; pick one, then click where it goes.
      const b = document.querySelector('[data-act="tsel-sink"]'), rc = b ? b.getBoundingClientRect() : { left: 200, top: 200 };
      const m = $('#ctxmenu'), list = FIXT_LIB.filter(x => x.kind === 'sink'), folders = [...new Set(list.map(x => x.folder))];
      m.innerHTML = `<div class="ctxhead">Put in this top</div>` + folders.map(f => `<div class="ctx-note">${esc(f)}</div>` + list.filter(x => x.folder === f)
        .map(x => `<button role="menuitem" data-act="tsel-sinkpick" data-id="${esc(x.id)}">${esc(x.name)} <span class="muted">${fmtLen(x.w, 1)}</span></button>`).join('')).join('');
      m.hidden = false; m.style.maxHeight = (innerHeight - 16) + 'px'; m.style.overflowY = 'auto';
      const r2 = m.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(rc.left, innerWidth - r2.width - 8)) + 'px'; m.style.top = Math.max(8, Math.min(rc.top - r2.height - 6, innerHeight - r2.height - 8)) + 'px';
      return true;
    }
    case 'tsel-sinkpick': {
      hideCtx(); if (!FIXT_LIB.some(x => x.id === id)) return true;
      ui.placing = 'fixt:' + id; if (typeof setView === 'function' && ui.viewMode !== 'plan') setView('plan');
      renderRoom(); flash('Click on the top where it goes. It cuts its hole in the top. Pick it after to change it or its cutout.');
      return true;
    }
  }
  return false;
}
