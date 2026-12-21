// 0.63.80 (Ayden 2026-11-25: "cant adjust tops at all, i want to be able to move them around and actually set their
// positions and move them not just the generated ones, i cant even adjust the overhangs on the placed ones"):
// a countertop is an item you pick like a cabinet. Pick it in the plan (click it where no cabinet is under it, or click
// the cabinet's Top button, or click the top again once it is picked), in the elevation or in 3D, or from Select item.
// The bottom item bar then shows its place on the wall (From left wall, From right wall, a slider), its sizes, and its
// Left, Right and Front overhangs past the cabinets under it. Drag it in the plan or elevation to move it.
// A top placed by hand keeps its own spot and size (S.genTops: off, len, depth, z, thick, out); its overhangs are worked
// out from the cabinets under it, and setting one moves that edge of the top. An automatic top keeps its overhangs on
// S.ctRuns[key] (ovS, ovE, ovF), so moving it slides both end overhangs together. Never refused: a top moved into
// something shows there.
'use strict';

const topSelKey = () => ui.sel && ui.sel.type === 'top' ? ui.sel.id : '';
const topRunByKey = key => countertopRuns().find(r => r.key === key) || null;
const topGen = r => r && r.generic ? (S.genTops || []).find(g => g.id === r.generic) || null : null;
// The end on the left and the right as you face the wall.
const topEndL = r => r.side === 1 ? 'S' : 'E';
const topEndR = r => r.side === 1 ? 'E' : 'S';

// The cabinets a top sits on: same wall and side, their top at the top's underside, in a row touching each other (a
// run, like an automatic top's), any run the top overlaps. Overhangs are measured past the ends of that run, so moving
// an end over the next cabinet in the row doesn't change what the overhang is measured from.
// { lo, hi, d } (the run's ends along the wall and its depth with outset), or null.
function topUnder(r) {
  const cs = S.cabinets.filter(c => c.wall === r.wall && c.side === r.side && c.cat !== 'Wall' && !c.autoOf
    && Math.abs(((typeof apronTop === 'function' && apronTop(c)) || (c.elev || 0) + c.h) - r.top) < 1.01).sort((a, b) => a.off - b.off);
  // Depth along its own wall, like an automatic top's (runsBy): a 45°/90° corner by its leg, a corner filler by its own side.
  const dOf = c => (typeof angledCorner === 'function' && angledCorner(c) ? cornerLeg(c) : (typeof cfLeg === 'function' && cfLeg(c, true)) || c.d) + (c.outset || 0);
  // 0.64.431: the overhang is measured past the cabinet boxes, so a panel, filler, post or leg standing out flush with the
  // doors doesn't set the depth (only when nothing else is under the top).
  const trim = c => (typeof trimPiece === 'function' && trimPiece(c)) || /\bposts?\b|\bcolumns?\b/i.test(String(c.name || ''));
  // A corner cabinet's return leg from the other wall (cornerBridges) carries the top too, like an automatic top's run.
  const br = typeof cornerBridges === 'function' ? cornerBridges().filter(b => b.wall === r.wall && b.side === r.side) : [];
  cs.push(...br.map(b => ({ ...b, id: '', elev: 0, h: 0 }))); cs.sort((a, b) => a.off - b.off);
  const groups = []; let g = null;
  // A cabinet's own fillers (fillersOf) are part of the run, like an automatic top's.
  cs.forEach(c => {
    const fl = !c.bridge && typeof fillersOf === 'function' ? fillersOf(c) : [], s0 = Math.min(c.off, ...fl.map(x => x.a0)), s1 = Math.max(c.off + c.w, ...fl.map(x => x.a1));
    const d = c.bridge ? c.d : dOf(c), bd = c.bridge || !trim(c) ? d : 0;
    if (g && s0 <= g.hi + 0.25) { g.hi = Math.max(g.hi, s1); g.dAll = Math.max(g.dAll, d); g.d = Math.max(g.d, bd); if (!c.bridge) { g.n++; g.ids.push(c.id); } }
    else groups.push(g = { lo: s0, hi: s1, d: bd, dAll: d, n: c.bridge ? 0 : 1, ids: c.bridge ? [] : [c.id] });
  });
  const on = groups.filter(q => q.n && q.lo < r.end - 0.01 && q.hi > r.start + 0.01); if (!on.length) return null;
  const dBox = Math.max(...on.map(q => q.d)), ids = on.flatMap(q => q.ids);
  // 0.64.520: the highest box top under it (cabinets only, no posts/panels), where the top sits (genTopFit).
  const zs = cs.filter(c => !c.bridge && ids.includes(c.id) && !trim(c)).map(c => (typeof apronTop === 'function' && apronTop(c)) || (c.elev || 0) + c.h);
  return { lo: Math.min(...on.map(q => q.lo)), hi: Math.max(...on.map(q => q.hi)), d: dBox > 0 ? dBox : Math.max(...on.map(q => q.dAll)), n: on.reduce((a, q) => a + q.n, 0), ids, z: zs.length ? Math.max(...zs) : null };
}
// 0.64.431: an edge of a placed top that was set by hand (dragged, typed, moved, cut) stays where it was put; the others
// follow the overhang rule (genTopFit in build.js). k: 'S' | 'E' | 'F'.
function topHand(g, ...ks) { if (!g) return; g.hand = { ...(g.hand || {}) }; ks.forEach(k => { g.hand[k] = 1; }); }
// A top's overhang at an end ('S'|'E') or the front ('F'): null when a placed top has no cabinet under it.
function topOv(r, k) {
  if (!r.generic) return k === 'F' ? r.ovF : r['ov' + k] || 0;
  const u = topUnder(r); if (!u) return null;
  return r3(k === 'F' ? (r.back || 0) + r.depth - u.d : k === 'S' ? u.lo - r.start : r.end - u.hi);
}
// Distance from the inside face of the wall on the left (or right) to the top's end, as you face the wall.
function topFrom(r, end) {
  const { lo, hi } = wallFaces(r.wall, r.side), x0 = ctX0(r), x1 = ctX1(r);
  return r3((r.side === 1) === (end === 'L') ? x0 - lo : hi - x1);
}
// Slides a top da along its wall (+ toward the wall's end). No mutate: callers wrap it.
function topShift(r, da) {
  const g = topGen(r);
  if (g) { g.off = r3((+g.off || 0) + da); topHand(g, 'S', 'E'); return; }
  const o = S.ctRuns[r.key] = S.ctRuns[r.key] || {};
  o.ovS = r3((r.ovS || 0) - da); o.ovE = r3((r.ovE || 0) + da);
}
// The boxes on the item bar read and write through this (forms.js 'tsel:<key>').
function topSelRef(key) {
  const run = () => topRunByKey(key);
  const along = (r, end, v) => { const d = v - topFrom(r, end); return (r.side === 1) === (end === 'L') ? d : -d; };
  return {
    get L() { const r = run(); return r ? topFrom(r, 'L') : 0; },
    set L(v) { const r = run(); if (r && isFinite(v)) topShift(r, along(r, 'L', v)); },
    get R() { const r = run(); return r ? topFrom(r, 'R') : 0; },
    set R(v) { const r = run(); if (r && isFinite(v)) topShift(r, along(r, 'R', v)); },
    set len(v) {
      const r = run(); if (!r || !(v > 0)) return; const g = topGen(r), dl = v - r.len;
      // A placed top grows to the right as you face the wall (its left end stays).
      if (g) { g.len = r3(Math.max(0.25, (+g.len || 0) + dl)); if (r.side !== 1) g.off = r3((+g.off || 0) - dl); topHand(g, r.side === 1 ? 'E' : 'S'); return; }
      const j = r.joints || {}, open = e => !j[e] && !r['block' + e], e = open(topEndR(r)) ? topEndR(r) : open(topEndL(r)) ? topEndL(r) : topEndR(r);
      const o = S.ctRuns[r.key] = S.ctRuns[r.key] || {}; o['ov' + e] = Math.max(-(r.end - r.start) + 1, r3((r['ov' + e] || 0) + dl));
    },
    set depth(v) {
      const r = run(); if (!r || !(v > 0)) return; const g = topGen(r);
      if (g) { g.depth = r3(Math.max(1, (+g.depth || 0) + v - r.depth)); topHand(g, 'F'); return; }
      const o = S.ctRuns[r.key] = S.ctRuns[r.key] || {}; o.ovF = r3(Math.max(-r.d + 1, r.ovF + v - r.depth));
    },
    set z(v) { const g = topGen(run()); if (g && isFinite(v)) { g.z = r3(Math.max(0, v)); topHand(g, 'Z'); } },
    set thick(v) { const g = topGen(run()); if (g && v > 0) g.thick = r3(v); },
    set out(v) { const g = topGen(run()); if (g && isFinite(v)) { if (v > 0) g.out = r3(v); else delete g.out; } },
    set ovL(v) { topSetOv(run(), topEndL(run() || { side: 1 }), v); },
    set ovR(v) { topSetOv(run(), topEndR(run() || { side: 1 }), v); },
    set ovF(v) { topSetOv(run(), 'F', v); },
    set top(v) { const r = run(); if (!r) return; const st = topGen(r) || (S.ctRuns[r.key] = S.ctRuns[r.key] || {}); if (v) st.top = v; else delete st.top; if (typeof topLookOff === 'function') topLookOff(st); },
    set bs(v) { const r = run(); if (!r || !isFinite(v)) return; const st = topGen(r) || (S.ctRuns[r.key] = S.ctRuns[r.key] || {}); st.bs = Math.max(0, r3(v)); },
  };
}
// Sets an overhang. Auto top: kept as that overhang. Placed top: moves that edge so it hangs v past the cabinets.
function topSetOv(r, k, v) {
  if (!r || !isFinite(v)) return;
  const g = topGen(r);
  if (!g) { const o = S.ctRuns[r.key] = S.ctRuns[r.key] || {}; o['ov' + k] = k === 'F' ? Math.max(-r.d + 1, r3(v)) : Math.max(-(r.end - r.start) + 1, r3(v)); return; }
  const u = topUnder(r); if (!u) { flash('No cabinet is under this top, so it has no overhang. Set its Length, Depth or position instead.'); return; }
  topHand(g, k);
  if (k === 'F') { g.depth = r3(Math.max(1, u.d + v - (+g.out || 0))); return; }
  const s = +g.off || 0, e = s + (+g.len || 0);
  if (k === 'S') { const ns = Math.min(e - 0.25, u.lo - v); g.off = r3(ns); g.len = r3(e - ns); }
  else g.len = r3(Math.max(0.25, u.hi + v - s));
}

// The item bar for a picked top (in place of a cabinet's).
function topItemBar(r) {
  const key = r.key, R = 'tsel:' + key, g = topGen(r), i = countertopRuns().findIndex(q => q.key === key);
  const box = (label, f, val, t) => `<label class="ib-f"${t ? ` title="${esc(t)}"` : ''}><span>${label}</span>${ctl(R, f, r3(val), 'len', { label })}</label>`;
  const off = (label, t) => `<label class="ib-f" title="${esc(t)}"><span>${label}</span><input type="text" disabled value="—" aria-label="${label}"></label>`;
  const ov = (label, f, k) => { const v = topOv(r, k); return v === null ? off(label, 'No cabinet is under this top, so it has no overhang') : box(label, f, v, `How far the top hangs past the cabinets under it`); };
  const { lo, hi } = wallFaces(r.wall, r.side), span = Math.max(0, r3(hi - lo - (ctX1(r) - ctX0(r))));
  const name = g ? g.name || 'Top' : `Top ${i + 1}`;
  const sb = (act, ic, l, t, cls = '') => `<button class="${cls}" data-act="${act}" data-id="${esc(key)}" title="${t}">${icon(ic)}${l}</button>`;
  return `<div class="itembar xbar topbar">
    <div class="ib-pos">${box('From left wall', 'L', topFrom(r, 'L'))}<span class="ib-ctrs"><button class="ib-ctr" data-act="tsel-center" data-id="${esc(key)}" title="Center it on the cabinets under it (or the wall)" aria-label="Center it"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 3v14M18 3v14M5 10h10m-7-3-3 3 3 3m4-6 3 3-3 3"/></svg></button></span>${box('From right wall', 'R', topFrom(r, 'R'))}
      <div class="ib-slidewrap"><input type="range" class="ib-slide" data-tslide="${esc(key)}" min="0" max="${span}" step="0.125" value="${Math.max(0, Math.min(span, topFrom(r, 'L')))}" aria-label="Slide the top along the wall" title="Slide it along the wall"></div></div>
    <div class="ib-size">${box('Length', 'len', r.len)}${box('Depth', 'depth', r.depth)}${g ? box('Bottom height', 'z', r.top) + box('Thickness', 'thick', r.thick) : ''}
      ${ov('Left overhang', 'ovL', topEndL(r))}${ov('Right overhang', 'ovR', topEndR(r))}${ov('Front overhang', 'ovF', 'F')}${g ? box('Off the wall', 'out', Math.max(0, r.back || 0), 'Gap between the wall and the back of the top') : ''}
      <label class="ib-f ib-wide"><span>Style</span>${ctl(R, 'top', r.tpl.id, 'select', { options: opts(S.countertops), label: 'Countertop style' })}</label>${typeof txqBtn === 'function' ? txqBtn('top', key) : ''}${box('Backsplash', 'bs', r.bs, 'Backsplash height (0 for none)')}</div>
    <div class="ib-acts"><div class="ib-name"><span class="chip shape">${g ? 'Placed top' : 'Auto top'}</span> <b>${esc(name)}</b> · ${esc(wallName(wall(r.wall)))}</div>
      <div class="ib-hint">Drag the round handles in the plan · click a tag to change that side</div>
      <div class="ib-small">${sb('tsel-split', 'vsplit', 'Split', 'Cut this top in two where you click on it')}${typeof topJoinable === 'function' && topJoinable(r) ? sb('tsel-join', 'join', 'Join', 'Put it together with the top touching its end') : ''}${sb('tsel-sink', 'plus', 'Sink', 'Pick a sink or cooktop, then click where it goes on this top; it cuts its hole')}${sb('tsel-sides', 'edit', 'Sides…', 'Backsplash, side splashes, waterfalls and corner joints for each side')}${g ? sb('tsel-dup', 'copy', 'Copy', 'Duplicate this top') + (g.hand && Object.keys(g.hand).length ? sb('tsel-reset', 'undo', 'Normal', 'Edges you moved by hand go back to the normal overhang past the cabinets') : '') + sb('tsel-del', 'trash', 'Delete', 'Delete this top') : sb('tsel-reset', 'undo', 'Normal', 'Put its overhangs back to the normal overhang') + sb('tsel-del', 'trash', 'Delete', 'Delete this top (Delete key). Rebuild tops leaves it off; Leave off in the Tops tab puts it back')}</div></div>
  </div>`;
}

// Picks a top (and its wall for the elevation).
function topSelect(key) {
  const r = topRunByKey(key); if (!r) return false;
  ui.elevWall = r.wall; ui.topRun = key; select({ type: 'top', id: key }); return true;
}
// Plan press: a top is picked where no cabinet is under the point, or when it is already the picked one (so it can be
// dragged). Returns true when it took the press.
function topPlanDown(p, hits) {
  const hit = ctjSideAt(p, 3 * ui.px); if (!hit) return false;
  const was = topSelKey() === hit.r.key;
  if (hits.length && !was) return false;
  if (!was && !planTopsOn()) return false; // 0.64.242: hidden tops never take a click in the plan
  if (!was) topSelect(hit.r.key);
  ui.drag = ctjDragStart(p, 3 * ui.px);
  if (ui.drag && ui.drag.key !== hit.r.key) ui.drag = null;
  return true;
}
function topSelAct(a, id) {
  const r = topRunByKey(id);
  switch (a) {
    case 'tsel-pick': if (!topSelect(id)) flash('That top is gone.'); return true;
    // 0.64.591 (Ayden 2026-12-19: "an easy way to swap top texture"): right-click a top › Look… opens its look where the menu was.
    case 'tsel-look': { if (!r) return true; const m = $('#ctxmenu'), at = ((m && m.dataset.ctxAt) || '200,200').split(',').map(Number); if (typeof hideCtx === 'function') hideCtx(); ui.txq = { id: 'top:' + id, at }; renderTxq(); return true; }
    case 'tsel-sides': { if (!r) return true; const b = document.querySelector(`[data-act="tsel-sides"]`), rc = b ? b.getBoundingClientRect() : { left: 200, top: 200 }; ctjEdgeCtx(id + '|front', rc.left, rc.top - 10); return true; }
    case 'tsel-center': {
      if (!r) return true; const u = topUnder(r), { lo, hi } = wallFaces(r.wall, r.side), x0 = ctX0(r), x1 = ctX1(r);
      const mid = u ? (u.lo + u.hi) / 2 : (lo + hi) / 2;
      mutate(() => topShift(r, r3(mid - (x0 + x1) / 2))); return true;
    }
    case 'tsel-dup': {
      const g = topGen(r); if (!g) return true; let ng;
      mutate(() => { ng = { ...clone(g), id: uid('gt'), name: (g.name || 'Top') + ' copy', off: r3((+g.off || 0) + (+g.len || 0)) }; S.genTops.push(ng); });
      topSelect('gen:' + ng.id); flash('Copied. The copy sits next to it; move it where it goes.'); return true;
    }
    case 'tsel-del': if (!topDelete(id)) flash('That top is gone.'); return true;
    case 'tsel-off': if (!r) return true; ui.sel = null; ui.topRun = ''; mutate(() => { (S.ctRuns[id] = S.ctRuns[id] || {}).off = true; }); render(); flash('Top left off. Turn it back on in the Tops tab (Leave off).'); return true;
    case 'tsel-reset': if (!r) return true; mutate(() => { const g = topGen(r); if (g) { delete g.hand; return; } const o = S.ctRuns[id] || {}; delete o.ovS; delete o.ovE; delete o.ovF; }); return true;
  }
  return false;
}
// 0.64.65 (Ayden 2026-11-30, "just let me click then and press delete to remove them"): deletes a top by its run key, one
// undo step. A top placed by hand is removed; an automatic one is marked deleted with the cabinets under it (see
// countertopRunsAll), so Rebuild tops does not bring it back.
function topDelete(key) {
  const r = topRunByKey(key); if (!r) return false;
  const g = topGen(r), name = g ? (g.name || 'Top') : 'Top on ' + wallName(wall(r.wall));
  if (ui.sel && ui.sel.type === 'top') ui.sel = null;
  ui.topRun = '';
  mutate(() => {
    if (g) S.genTops = S.genTops.filter(x => x.id !== g.id);
    else { const o = (S.ctRuns[key] = S.ctRuns[key] || {}); o.del = true; o.cabs = r.cabs.slice(); delete o.off; }
  });
  flash(`${name} deleted. Ctrl+Z brings it back.`); return true;
}
// The cabinet item bar's Top button: the top over this cabinet.
function topOverCab(c) {
  if (!c || c.cat === 'Wall') return null;
  const runs = countertopRuns().filter(r => r.on);
  return runs.find(r => !r.generic && r.cabs.includes(c.id)) || runs.find(r => r.generic && r.wall === c.wall && r.side === c.side && c.off < r.end && c.off + c.w > r.start && Math.abs((c.elev || 0) + c.h - r.top) < 1.01) || null;
}
const topBtn = c => { const r = topOverCab(c); return r ? `<button data-act="tsel-pick" data-id="${esc(r.key)}" title="Pick the countertop on it to move it or set its overhangs">${icon('stack')}Top</button>` : ''; };

// Sliding a top: it follows live, and one undo step is saved when it is let go.
let topSlideWas = null;
document.addEventListener('input', e => {
  const el = e.target; if (!el.matches || !el.matches('.ib-slide[data-tslide]')) return;
  const key = el.dataset.tslide;
  if (!topSlideWas || topSlideWas.key !== key) topSlideWas = { key, snap: JSON.stringify(S) };
  const r = topRunByKey(key); if (!r) return;
  topSelRef(key).L = +el.value;
  if (ui.viewMode === 'plan') renderPlan(); else if (ui.viewMode === 'elev') renderElev();
});
document.addEventListener('change', e => {
  const el = e.target; if (!el.matches || !el.matches('.ib-slide[data-tslide]')) return;
  const w = topSlideWas; topSlideWas = null; if (!w) return;
  undoStack.push(w.snap); redoStack = []; save(); render();
});

// Elevation: press on a top to pick it; drag to slide it along the wall (and, for a placed top, up or down).
let topElevDrag = null;
document.addEventListener('pointerdown', e => {
  if (e.button !== 0 || ui.placing || ui.printing) return;
  const el = e.target.closest && e.target.closest('#elev [data-cttop]'); if (!el) return;
  const ctm = el.getScreenCTM(); if (!ctm) return;
  const key = el.dataset.cttop, r = topRunByKey(key); if (!r) return;
  e.stopPropagation(); e.preventDefault();
  topSelect(key);
  const g = topGen(r);
  topElevDrag = { key, x: e.clientX, y: e.clientY, ctm, live: false, snap: JSON.stringify(S), off: g ? +g.off || 0 : 0, z: g ? +g.z || 0 : 0, ovS: r.ovS || 0, ovE: r.ovE || 0, gen: !!g, side: r.side };
}, true);
document.addEventListener('pointermove', e => {
  const d = topElevDrag; if (!d) return;
  if (!d.live && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
  d.live = true; ui.suppressClick = true;
  const inv = d.ctm.inverse(), a = new DOMPoint(d.x, d.y).matrixTransform(inv), b = new DOMPoint(e.clientX, e.clientY).matrixTransform(inv);
  const st = e.shiftKey ? 16 : 8, dx = Math.round((b.x - a.x) * st) / st, dz = Math.round(-(b.y - a.y) * st) / st, da = d.side === 1 ? dx : -dx;
  const r = topRunByKey(d.key); if (!r) return;
  if (d.gen) { const g = topGen(r); g.off = r3(d.off + da); if (Math.abs(dz) >= 0.5) { g.z = r3(Math.max(0, d.z + dz)); topHand(g, 'Z'); } else g.z = d.z; }
  else { const o = S.ctRuns[d.key] = S.ctRuns[d.key] || {}; o.ovS = r3(d.ovS - da); o.ovE = r3(d.ovE + da); }
  renderElev(); if (typeof renderDock === 'function') renderDock();
});
document.addEventListener('pointerup', () => {
  const d = topElevDrag; topElevDrag = null; if (!d) return;
  if (d.live) { undoStack.push(d.snap); redoStack = []; save(); render(); setTimeout(() => { ui.suppressClick = false; }, 0); }
});

// 0.64.65 (Ayden 2026-11-30, "just let me click then and press delete"): clicking a row in a tops table (Countertops page or
// the Room's Tops panel) picks that top, lit in the plan and the row; Delete then removes it. Clicks in its boxes still edit.
document.addEventListener('click', e => {
  const t = e.target; if (!t.closest) return;
  const row = t.closest('tr[data-ctrow]'); if (!row || t.closest('input,select,textarea,button,label,a')) return;
  const key = row.dataset.ctrow; if (!topRunByKey(key)) return;
  ui.topRun = ui.topRun === key ? '' : key;
  if (ui.tab === 'countertops') renderCountertops();
  else { if (ui.sel && ui.sel.type === 'top') ui.sel = null; renderPlan(); if (typeof renderDock === 'function') renderDock(); }
  if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur();
});
// 0.64.556 (Ayden 2026-12-18, Covered Bridge range hutches: "the cabinets are floating just above the countertop"): a
// cabinet (or a panel placed by hand) standing on a countertop sits on its surface. Root cause: a hutch's height off the
// floor was typed for the top it was drawn with (36" = 34 1/2" boxes + a 1 1/2" top) and stayed there when the top under
// it changed (0.64.520 dropped the placed CB tops 5/16" onto their boxes; a 3 cm stone is 1 3/16", not 1 1/2"). Now
// anything above the boxes whose bottom is within 1" of the surface of a top it stands on (same wall and side, its width
// at least half its width over the top's length, no deeper than the top) moves onto that surface, and whatever is stacked
// on it (sitting on its top) moves with it; a flat panel fitted between the top and the uppers over it reaches down instead. Run on every edit (mutate) and as a job opens; auto end panels follow their cabinet (layout.js).
const TOP_SIT_REACH = 1;
function topSitSync() {
  (S.rooms || []).forEach(rm => withRoom(rm, () => {
    if (!rm.cabinets.some(c => c.cat !== 'Base' && (+c.elev || 0) > 20)) return;
    const runs = countertopRuns().filter(r => r.on !== false && +r.thick > 0);
    if (!runs.length) return;
    const moves = [];
    rm.cabinets.forEach(c => {
      if (c.autoOf || c.cat === 'Base' || !(+c.h > 0) || !(+c.w > 0)) return;
      const el = +c.elev || 0;
      let z = null;
      runs.forEach(r => {
        if (r.wall !== c.wall || (+r.side || 1) !== (+c.side || 1)) return;
        const lo = r.start - (r.generic ? 0 : r.ovS || 0), hi = r.end + (r.generic ? 0 : r.ovE || 0);
        if (Math.min(hi, c.off + c.w) - Math.max(lo, c.off) < c.w / 2) return; // stands on it: at least half its width
        if ((+c.d || 0) > (+r.back || 0) + (+r.depth || 0) + 0.01) return;
        const s = r3((+r.top || 0) + +r.thick);
        if (Math.abs(el - s) <= TOP_SIT_REACH && (z === null || Math.abs(el - s) < Math.abs(el - z))) z = s;
      });
      if (z !== null && Math.abs(el - z) > 0.001) moves.push([c, r3(z - el)]);
    });
    moves.forEach(([c, dz]) => {
      const top0 = (+c.elev || 0) + c.h, stack = [];
      const above = k => k !== c && !k.autoOf && k.cat !== 'Base' && k.wall === c.wall && (+k.side || 1) === (+c.side || 1) &&
        Math.min(k.off + k.w, c.off + c.w) - Math.max(k.off, c.off) > 0.5;
      let lvl = rm.cabinets.filter(k => above(k) && Math.abs((+k.elev || 0) - top0) < 0.01);
      while (lvl.length) { stack.push(...lvl); const tops = lvl.map(k => (+k.elev || 0) + k.h);
        lvl = rm.cabinets.filter(k => above(k) && !stack.includes(k) && tops.some(t => Math.abs((+k.elev || 0) - t) < 0.01)); }
      // A flat panel between the top and what hangs over it (a grooved back under uppers) reaches down instead: the
      // uppers it fits under stay where they are.
      if (stack.length && +c.d <= 1) { c.h = r3(c.h - dz); c.elev = r3((+c.elev || 0) + dz); return; }
      c.elev = r3((+c.elev || 0) + dz); stack.forEach(k => { k.elev = r3((+k.elev || 0) + dz); });
    });
  }));
}
