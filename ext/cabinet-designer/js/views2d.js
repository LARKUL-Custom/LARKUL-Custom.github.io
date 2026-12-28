// Plan and elevation views.
'use strict';

/* ---------- Plan ---------- */
function planSize() { const r = $('#plan').getBoundingClientRect(); return { w: r.width, h: r.height, left: r.left, top: r.top }; }
function toWorld(e) { const sz = planSize(); return { x: ui.view.x + (e.clientX - sz.left) / sz.w * ui.view.w, y: ui.view.y + (e.clientY - sz.top) / sz.h * ui.view.h }; }
const polyPts = poly => poly.map(p => r3(p.x) + ',' + r3(p.y)).join(' ');
// pr (printing, print.js): { view, w, h } draws that window of the room for a page of w × h pixels and returns { vb, html }.
function renderPlan(pr) {
  const svg = pr ? null : $('#plan'); const sz = pr || planSize(); if (!sz.w || !sz.h) return;
  if (!pr && typeof viewDrawnAt === 'object') viewDrawnAt.plan = sz.w + 'x' + sz.h; // 0.64.569: the size it was drawn at (relayoutView, app.js)
  const v = pr ? pr.view : ui.view; v.h = v.w * sz.h / sz.w; ui.px = v.w / sz.w; const px = ui.px;
  const vb = `${v.x} ${v.y} ${v.w} ${v.h}`;
  if (svg) svg.setAttribute('viewBox', vb);
  let s = `<defs><pattern id="gmin" width="1" height="1" patternUnits="userSpaceOnUse"><path class="g-minor nss" d="M1 0H0V1"/></pattern><pattern id="gmaj" width="12" height="12" patternUnits="userSpaceOnUse"><path class="g-major nss" d="M12 0H0V12"/></pattern></defs>`;
  // Plain white paper like Mozaik: the grid only shows while drawing walls, where its snaps help.
  if (ui.drawWalls) {
    if (px < 0.12) s += `<rect class="pgrid" x="${v.x}" y="${v.y}" width="${v.w}" height="${v.h}" fill="url(#gmin)"/>`;
    s += `<rect class="pgrid" x="${v.x}" y="${v.y}" width="${v.w}" height="${v.h}" fill="url(#gmaj)"/>`;
  }
  const fs = (pr ? 9 : 13) * px;
  // 0.63.53: the rooms joined to this one at its doorways, round it (house.js). 0.64.530: drawn like this one.
  if (!pr && typeof housePlanSVG === 'function') s += housePlanSVG(fs);
  // 0.64.530: the room's own drawing is planRoomSVG, the same for every joined room round it.
  const tMode = !pr && planTopsOn();
  s += planRoomSVG(pr, fs, px);
  // ghost (placing from the library, or drag and drop)
  const gl = ui.ghost && libItem(ui.ghostLib || ui.placing);
  if (gl) { const poly = cabPoly({ ...gl, w: ui.ghost.w || gl.w, ...(ui.ghost.cside && gl.corner ? { corner: { ...gl.corner, side: ui.ghost.cside } } : {}) }, ui.ghost); if (poly) s += ghostDefs(px) + `<polygon class="ghost ghatch nss${ui.ghost.bad ? ' bad' : ''}" points="${polyPts(poly)}"/>`; }
  if (ui.ghostBlocked && ui.mouse) s += `<text class="lbl dimtxt warntxt" x="${ui.mouse.x}" y="${ui.mouse.y - 14 * px}" font-size="${fs}" text-anchor="middle">No room here</text>`;
  // 0.64.253: with the Molding panel open the runs light up; the picked run gets end handles and tags (moldgrips.js).
  if (!pr && typeof moldGripsSVG === 'function') s += moldGripsSVG(px);
  // Countertop corners: click the joint to miter it or pick which top runs through.
  if (tMode && typeof ctjPlanSVG === 'function' && !ui.drawWalls && !ui.placing && !ui.printing) s += ctjPlanSVG(px);
  // 0.64.203: the picked top's edge handles, side tags and split line (topgrips.js).
  if (typeof topGripsSVG === 'function') s += topGripsSVG(px);
  // 0.64.721: the picked island's move handle (islandmove.js).
  if (!pr && typeof islGripSVG === 'function') s += islGripSVG(px);
  if (ui.drawWalls) s += wallDrawSVG(fs, px);
  if (ui.drawMold && ui.mouse) {
    const to = moldSnap(ui.mouse);
    if (to) s += `<circle class="handle nss" cx="${to.pt.x}" cy="${to.pt.y}" r="${5 * px}"/>`;
    if (ui.moldFrom && to && to.wall === ui.moldFrom.wall && to.side === ui.moldFrom.side) s += `<line class="mold-draw nss" x1="${ui.moldFrom.pt.x}" y1="${ui.moldFrom.pt.y}" x2="${to.pt.x}" y2="${to.pt.y}"/><text class="lbl dimtxt" x="${(ui.moldFrom.pt.x + to.pt.x) / 2}" y="${(ui.moldFrom.pt.y + to.pt.y) / 2 - 10 * px}" font-size="${fs}" text-anchor="middle">${fmtLen(Math.abs(to.a - ui.moldFrom.a))}</text>`;
  }
  if (ui.guides) ui.guides.forEach(gd => { s += `<line class="guide nss" x1="${gd.x1}" y1="${gd.y1}" x2="${gd.x2}" y2="${gd.y2}"/>`; });
  s += resizeHandlesPlan();
  if (typeof topEditSVG === 'function') s += topEditSVG();
  s += boxSVG();
  // 0.63.85: dimensions added with the Measure tool (dimtool.js).
  if (typeof mdimSVG === 'function') s += mdimSVG('plan', px);
  if (pr) return { vb, html: s };
  viewSettleClear('plan');
  setHTML(svg, s);
  if (typeof mdimAfter === 'function') mdimAfter(svg);
  // 0.64.466: the house's north arrow (compass.js), over the plan's corner.
  if (typeof compassDraw === 'function') compassDraw();
  renderHint();
}
// 0.64.530 (Ayden 2026-12-17: "when you were in the joined house mode all the plans were as visible as the kitchen"):
// one room's drawing in the plan: walls with names and lengths, cabinets with numbers, appliances, doors, windows, tops,
// soffits, beams, shapes, lights and molding. renderPlan draws the open room with it, and housePlanSVG draws every joined
// room with it too (nb = a room round the open one: nothing in it shows as picked).
function planRoomSVG(pr, fs, px, nb) {
  let s = '';
  // 0.64.105: where a stepped ceiling drops (vmore.js ceilGrid), a dashed line with both heights.
  if (typeof ceilDropsSVG === 'function') s += ceilDropsSVG(fs);
  // 0.64.359: raised floor areas (floors.js), under the cabinets.
  if (typeof floorPlanSVG === 'function') s += floorPlanSVG(fs);
  // Base and tall first, uppers over them; the selected cabinet last so its outline is never hidden.
  const hot = c => !nb && ((ui.sel && ui.sel.id === c.id) || ui.dropCab === c.id);
  const order = [...S.cabinets].sort((a, b) => ((a.cat === 'Wall') - (b.cat === 'Wall')) || (hot(a) - hot(b)));
  planLabelBuf = [];
  order.filter(c => c.cat !== 'Wall' && !hot(c)).forEach(c => { s += cabPlanSVG(c); });
  s += fixtPlanSVG(true);
  // Countertops: solid, in their own color, over the base cabinets, so you can see which tops there are and where.
  // 0.64.242 (Ayden 2026-12-04: "hard to see cabinets and adjust them when i can also interact with the tops"): on screen
  // the tops only show (and only take clicks) with the Room's Tops panel open; anywhere else just a top you picked shows.
  // Printed plans still follow Tops in the plan.
  const tSel = !pr && !nb && typeof topSelKey === 'function' ? topSelKey() : '', tMode = !pr && planTopsOn();
  if (pr ? topOp() > 0 : tMode || tSel) countertopRuns().filter(r => r.on && (pr || tMode || r.key === tSel)).forEach(r => {
    const w = wall(r.wall), g = wg(w), f = w.thick / 2;
    const poly = r.poly || [wallPt(w, g, r.side, r.start - r.ovS, f), wallPt(w, g, r.side, r.end + r.ovE, f), wallPt(w, g, r.side, r.end + r.ovE, f + r.depth), wallPt(w, g, r.side, r.start - r.ovS, f + r.depth)];
    const mx = poly.reduce((a, p) => a + p.x, 0) / 4, my = poly.reduce((a, p) => a + p.y, 0) / 4;
    let ang = Math.atan2(g.u.y, g.u.x) * 180 / Math.PI; if (ang > 90 || ang <= -90) ang += 180;
    const hot = typeof ctjTopsMode === 'function' && ctjTopsMode() && !pr && !nb;
    // 0.63.67 (Ayden 2026-11-25: "make the wood tops a different color from both", "only in top down"): on screen tops are purple, drawn as a light
    // purple hatch with a purple edge, so the cabinets under them keep their own color (tan bases) instead of mixing.
    if (pr) { s += `<polygon class="ct-solid nss" style="fill-opacity:${topOp()}" points="${polyPts(poly)}"/>`; } else {
    if (!s.includes('id="ctHatch"')) s += `<defs><pattern id="ctHatch" patternUnits="userSpaceOnUse" width="${r3(7 * px)}" height="${r3(7 * px)}" patternTransform="rotate(45)"><rect class="ct-hbg" width="${r3(7 * px)}" height="${r3(7 * px)}"/><line class="ct-hln" x1="0" y1="0" x2="0" y2="${r3(7 * px)}" stroke-width="${r3(2.2 * px)}"/></pattern></defs>`;
    const on = (hot && ui.topRun === r.key) || tSel === r.key;
    s += `<polygon class="ct-solid ct-hatch nss${on ? ' on' : ''}" style="fill-opacity:${Math.min(1, (hot || on ? Math.max(0.45, topOp()) : topOp()) * 2.5)}" points="${polyPts(poly)}"/>`; }
    // The top's name only while drawing tops; otherwise its color says it is there and labels stay clear.
    if (r.len > 8 && ui.drawMold === 'top') s += `<text class="lbl ct-lbl" x="${mx}" y="${my}" font-size="${fs * 0.9}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${ang} ${mx} ${my})">${esc(r.generic ? r.name : (r.tpl && r.tpl.name) || 'Top')} · ${fmtLen(r.len, 1)}</text>`;
  });
  // 0.63.66: each base and tall cabinet's outline again over the tops, so the tint never hides where one ends.
  if (pr ? topOp() > 0 : tMode) order.filter(c => c.cat !== 'Wall' && !hot(c)).forEach(c => { const p = cabPlanPoly(c); if (p) s += `<polygon class="c-edge nss" points="${polyPts(p)}"/>`; });
  order.filter(c => c.cat === 'Wall' || hot(c)).forEach(c => { s += cabPlanSVG(c); });
  s += `<g class="cab-lbls" pointer-events="none">${planLabelsSVG(planLabelBuf)}</g>`; planLabelBuf = null;
  if (typeof floorPlanTagsSVG === 'function') s += floorPlanTagsSVG(fs);
  // 0.64.430: soffits (soffits.js), dashed over the uppers under them.
  if (typeof soffitPlanSVG === 'function') s += soffitPlanSVG(fs);
  // 0.64.437: ceiling beams (beams.js).
  if (typeof beamPlanSVG === 'function') s += beamPlanSVG(fs);
  s += shapesPlanSVG();
  if (!(pr && pr.noLights)) s += lightsPlanSVG(px);   // 0.64.603: bid sheets draw casework, not ceiling lights
  // walls. On paper they get one dark outline round all of them (drawn wide underneath, the fills cover the joints),
  // so corners read as one wall like an architect's plan instead of grey bars laid over each other.
  const pwalls = ui.printing ? [] : null; s += '%%PWALL%%';
  // 0.63.5: stone and panel details, their depth as a band on the room side (walldetail.js).
  if (typeof wdPlanSVG === 'function') s += wdPlanSVG();
  if (typeof wwaPlanSVG === 'function') s += wwaPlanSVG();
  const cabPolys = S.cabinets.map(c => cabPoly(c)).filter(Boolean);
  S.walls.forEach(w => {
    const g = wg(w), h = w.thick / 2, P = (a, b) => ({ x: w.x1 + g.u.x * a + g.n.x * b, y: w.y1 + g.u.y * a + g.n.y * b });
    const isSel = !nb && ((ui.sel && ui.sel.type === 'wall' && ui.sel.id === w.id) || (typeof inMultiW === 'function' && inMultiW(w.id)));
    if (pwalls && !w.hidden) { pwalls.push(polyPts(wallPoly(w))); capsOf(w).forEach(cp => pwalls.push(polyPts(capPoly(w, cp)))); }
    // An island line (see-through wall) shows as a dashed line.
    if (w.hidden) s += `<line class="wallhid nss${isSel ? ' sel' : ''}" data-wall="${w.id}" x1="${w.x1}" y1="${w.y1}" x2="${w.x2}" y2="${w.y2}" stroke-width="${Math.max(2 * px, w.thick)}" stroke-dasharray="${6 * px} ${4 * px}"/>`;
    else s += `<polygon class="wallpoly nss${isSel ? ' sel' : ''}" data-wall="${w.id}" points="${polyPts(wallPoly(w))}"/>`;
    capsOf(w).forEach(cp => { s += `<polygon class="wallpoly cap nss${isSel ? ' sel' : ''}" points="${polyPts(capPoly(w, cp))}"/>`; });
    const out = -elevSide(w);
    // 0.63.1: the length shown is the inside of the room, face to face between the walls at its ends (Mozaik shows it so).
    const fc = w.hidden ? { lo: 0, hi: g.L } : typeof wdRaw === 'function' ? wdRaw(() => wallFaces(w.id, elevSide(w))) : wallFaces(w.id, elevSide(w)), ok = fc.hi > fc.lo, lo = ok ? fc.lo : 0, hi = ok ? fc.hi : g.L;
    // 0.64.180: a wall's name moves to its other side when it would print over cabinets (an island line, a short stub wall).
    const tl = (wallName(w).length + fmtLen(g.L, 1).length + 3) * fs * 0.3 + 12 * px;
    const onCab = q => [-1, -0.5, 0, 0.5, 1].some(k => { const r = { x: q.x + g.u.x * k * tl, y: q.y + g.u.y * k * tl }; return cabPolys.some(pg => inPoly(r, pg)); }), m0 = P((lo + hi) / 2, out * (h + 15 * px)), m1 = P((lo + hi) / 2, -out * (h + 15 * px));
    // Covered on both sides (an island line through the island): past the end of the line, where there are no cabinets.
    const ends = [P(hi + tl, 0), P(lo - tl, 0)];
    const m = !onCab(m0) ? m0 : !onCab(m1) ? m1 : w.hidden ? ends.find(q => !onCab(q)) || m0 : m0; let ang = Math.atan2(g.u.y, g.u.x) * 180 / Math.PI; if (ang > 90 || ang <= -90) ang += 180;
    if (ui.dims.cab) {
      // Dimension line along the outside of the wall, Mozaik style.
      const o = out * (h + 6 * px), a = P(lo, o), b = P(hi, o), t = 4 * px;
      s += `<path class="dimln nss" d="M${a.x} ${a.y}L${b.x} ${b.y}M${P(lo, o - t).x} ${P(lo, o - t).y}L${P(lo, o + t).x} ${P(lo, o + t).y}M${P(hi, o - t).x} ${P(hi, o - t).y}L${P(hi, o + t).x} ${P(hi, o + t).y}"/>`;
    }
    s += `<text class="lbl dimtxt walltxt" x="${m.x}" y="${m.y}" font-size="${fs}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${ang} ${m.x} ${m.y})"><tspan font-weight="600">${wallName(w)}</tspan> · ${fmtLen(hi - lo, 1)}</text>`;
    if (isSel) [[w.x1, w.y1], [w.x2, w.y2]].forEach(([x, y]) => { s += `<circle class="handle nss" cx="${x}" cy="${y}" r="${7 * px}"/>`; });
  });
  s = s.replace('%%PWALL%%', pwalls && pwalls.length ? `<g class="pwall-o">${pwalls.map(p => `<polygon class="nss" points="${p}"/>`).join('')}</g>` : '');
  s += fixtPlanSVG();
  // molding runs, drawn along the cabinet fronts or where they were placed
  moldingRuns().forEach(r => {
    const pts = moldPlanPts(r); if (pts) s += `<polygon class="mold-outline nss" points="${polyPts(pts)}"/>`;
  });
  return s;
}
/* 0.64.525 (Ayden 2026-12-17: "moving around in the floor plan feels kinda slow"): panning and zooming only move the
   picture. Every pan step and wheel tick used to redraw the whole plan (cabinet outlines, end panel pieces, fillers, labels:
   ~80 ms a step on the Covered Bridge kitchen), though nothing in the drawing changes when only the window on it moves.
   Now the view moves by the svg's viewBox alone. A pan needs nothing else (the drawing is in room inches). A zoom changes
   how big labels, handles and dimension ticks are drawn (sized in screen pixels), so the plan redraws once, a moment after
   the zoom stops (viewSettle). Any other redraw in between draws the new size and drops that wait. */
const viewSettleT = {};
function viewSettle(k, fn) { clearTimeout(viewSettleT[k]); viewSettleT[k] = setTimeout(() => { viewSettleT[k] = 0; fn(); }, 160); }
function viewSettleClear(k) { if (viewSettleT[k]) { clearTimeout(viewSettleT[k]); viewSettleT[k] = 0; } }
function planViewMove() {
  const svg = $('#plan'), sz = planSize(); if (!svg || !sz.w || !sz.h) return;
  const v = ui.view, px0 = ui.px; v.h = v.w * sz.h / sz.w; ui.px = v.w / sz.w;
  svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
  // The wall-drawing grid covers the window it was drawn for: keep it under the new one.
  svg.querySelectorAll(':scope > rect.pgrid').forEach(r => { r.setAttribute('x', v.x); r.setAttribute('y', v.y); r.setAttribute('width', v.w); r.setAttribute('height', v.h); });
  if (Math.abs(ui.px - px0) > 1e-9 * Math.max(1, px0)) viewSettle('plan', () => renderPlan());
}
// Preview of the wall being drawn: dashed segment, live length, snap marker and alignment guides.
function wallDrawSVG(fs, px) {
  let s = '';
  // 0.63.63: while drawing walls, every attach point shows as a small ring.
  if (ui.drawWalls) attachPts(ui.drawing && ui.drawing.chain ? ui.drawing.chain.ids : []).forEach(q => { s += `<circle class="attdot nss ${attKind(q.att)}" cx="${q.x}" cy="${q.y}" r="${4 * px}"/>`; });
  // 0.64.82: cabinet, filler and panel corners show as small squares.
  if (ui.drawWalls) cabAttachPts().forEach(q => { const h = 3 * px; s += `<rect class="attdot cab nss" x="${q.x - h}" y="${q.y - h}" width="${2 * h}" height="${2 * h}"/>`; });
  if (ui.sketch && ui.sketch.length > 1) {
    s += `<polyline class="wall-sketch nss" points="${ui.sketch.map(q => `${q.x},${q.y}`).join(' ')}"/>`;
    if (ui.drawing && ui.drawing.first) s += `<circle class="snapring nss" cx="${ui.drawing.first.x}" cy="${ui.drawing.first.y}" r="${9 * px}"/>`;
  } else if (ui.drawing) {
    const e = wallPreviewEnd();
    if (e) {
      e.guides.forEach(q => { s += `<line class="guide nss" x1="${q.x}" y1="${q.y}" x2="${e.x}" y2="${e.y}"/>`; });
      const L = Math.hypot(e.x - ui.drawing.x, e.y - ui.drawing.y), mx = (ui.drawing.x + e.x) / 2, my = (ui.drawing.y + e.y) / 2;
      const band = wallPreviewBand(e) || { x1: ui.drawing.x, y1: ui.drawing.y, x2: e.x, y2: e.y, t: curRoom().wallThick ?? S.job.wallThick };
      s += `<line class="prev-wall nss" x1="${band.x1}" y1="${band.y1}" x2="${band.x2}" y2="${band.y2}" stroke-width="${Math.max(2, band.t / px)}"/>`;
      s += `<line class="prev-face nss" x1="${ui.drawing.x}" y1="${ui.drawing.y}" x2="${e.x}" y2="${e.y}"/>`;
      s += `<text class="lbl dimtxt" x="${mx}" y="${my - 12 * px}" font-size="${fs * 1.2}" font-weight="600" text-anchor="middle">${ui.typed ? esc(ui.typed) + '_' : fmtLen(L, 1)}</text>`;
      s += `<circle class="snapdot${e.at ? ' at ' + attKind(e.att) : ''}" cx="${e.x}" cy="${e.y}" r="${(e.at ? 7 : 4.5) * px}"/>`;
    }
    s += `<circle class="snapdot" cx="${ui.drawing.x}" cy="${ui.drawing.y}" r="${4.5 * px}"/>`;
    if (ui.drawing.first) s += `<circle class="snapring nss" cx="${ui.drawing.first.x}" cy="${ui.drawing.first.y}" r="${9 * px}"/>`;
  } else if (ui.mouse) {
    const sp = wallSnap(ui.mouse);
    [sp.gx, sp.gy].filter(Boolean).forEach(q => { s += `<line class="guide nss" x1="${q.x}" y1="${q.y}" x2="${sp.x}" y2="${sp.y}"/>`; });
    s += `<circle class="snapdot${sp.at ? ' at ' + attKind(sp.att) : ''}" cx="${sp.x}" cy="${sp.y}" r="${(sp.at ? 7 : 4.5) * px}"/>`;
  }
  return s;
}
// A point in a cabinet's own frame: a along its wall from the cabinet's start, b out from the wall face.
function cabPt(c, a, b) { const w = wall(c.wall), g = wg(w); return wallPt(w, g, c.side, c.off + a, w.thick / 2 + (c.outset || 0) + b); }
let planLabelBuf = null;
// A cabinet's outline in the plan. A top shape draws its own outline: x across from the cabinet's left, y out from the wall.
function cabPlanPoly(c, box) {
  box = box || cabPoly(c); if (!box) return box;
  // 0.64.244 (Ayden 2026-12-04, Covered Bridge pantry: "on the floor plan it looks totatlly wrong"): a corner filler is
  // drawn as what it is: its two 3/4" faces out at the front corner and the two sides running back to the walls, a thin L
  // round an empty corner (x from its left end, y from its front), not a solid block filling the whole corner.
  if (typeof isCornerFiller === 'function' && isCornerFiller(c) && typeof cfNotch === 'function') {
    const [nx, ny] = cfNotch(c), t = 0.75, W = c.w, D = c.d;
    if (W > nx + t && D > ny + t) return [[0, D], [0, ny], [nx, ny], [nx, 0], [W, 0], [W, t], [nx + t, t], [nx + t, ny + t], [t, ny + t], [t, D]]
      .map(([x, y]) => cabPt(c, c.side === 1 ? x : W - x, D - y));
  }
  return cabTopShape(c) ? cabOutline(c, 'top').map(q => cabPt(c, c.side === 1 ? q.x : c.w - q.x, q.y)) : box;
}
function cabPlanSVG(c) {
  const box = cabPoly(c); if (!box) return '';
  const poly = cabPlanPoly(c, box);
  const px = ui.px, isSel = (ui.sel && ui.sel.type === 'cab' && ui.sel.id === c.id) || inMulti(c.id), isDrop = ui.dropCab === c.id;
  const thin = planThin(c), cls = (c.cat === 'Wall' ? 'c-wall' : c.cat === 'Tall' ? 'c-tall' : 'c-base') + (thin ? ' c-thin' : c.cat === 'Wall' && planOverLower(c) ? ' c-over' : '');
  let s = drawnPanels(() => panelPolys(c)).map(pp => `<polygon class="apanel nss" points="${polyPts(pp)}"/>`).join('');
  s += fillerPolys(c).map(pp => `<polygon class="filler nss" points="${polyPts(pp)}"/>`).join('');
  if (isSel || isDrop) s += `<polygon class="halo nss${isDrop ? ' drop' : ''}" points="${polyPts(poly)}"/>`;
  s += `<polygon class="${cls} nss${isDrop ? ' c-drop' : isSel ? ' c-sel' : conflicts(c) ? ' c-bad' : ''}" points="${polyPts(poly)}"/>`;
  const a = box[3], b = box[2];
  if (c.cat !== 'Wall' && poly === box) s += `<line class="c-front nss" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
  s += planFrontsSVG(c);
  if (ui.open[c.id]) s += planOpenSVG(c);
  // Uppers are labeled near the wall and bases near the front, so a stacked pair never prints on top of each other.
  // 0.63.66 (Ayden 2026-11-25: "the top down view has to show some things clearer"): a piece too small for a readable
  // number (a filler, a panel) gets it just in front of the piece with a short leader, at the normal size.
  const fsMax = (ui.printing ? 9 : 13) * px, fsMin = (ui.printing ? 7 : 10) * px;
  let fs = Math.min(fsMax, c.w * 0.32, c.d * 0.3), at = cabPt(c, c.w / 2, c.cat === 'Wall' ? c.d * 0.36 : c.d * 0.62), lead = '';
  // Automatic end panel pieces keep their small name inside (they follow their cabinet and are named after it).
  if (fs < fsMin && !c.autoOf) {
    fs = fsMin; const f0 = cabPt(c, c.w / 2, c.d), f1 = cabPt(c, c.w / 2, c.d + fs * 1.6);
    at = f1; lead = `<line class="lbl-lead nss" x1="${f0.x}" y1="${f0.y}" x2="${f1.x}" y2="${f1.y}"/>`;
  }
  const showW = ui.dims.cab && c.w / px > 34 && !lead;
  const t = { x: at.x, y: at.y, fs, up: c.cat === 'Wall', lbl: LBL[c.id] || '', wtxt: showW && !thin ? fmtLen(c.w) : '', lead, auto: !!c.autoOf, thin: thin && !isSel };
  // In the room plan the labels are drawn last, so tops and uppers never cover a cabinet's number.
  if (planLabelBuf) planLabelBuf.push(t); else s += planLabelsSVG([t]);
  // 0.64.528: an item in a ghost option (ghostplans.js) is drawn faint and dashed: not part of the job.
  return c.gplan ? `<g class="gpl-ghost">${s}</g>` : s;
}
// 0.64.180 (Ayden 2026-12-02, Tracy Argyle: "top views are still really hard to read"): a cap, light rail, ceiling trim
// or floating shelf (an upper 3" tall or less) is a dashed outline with no fill. Drawn solid, the closet's 153" Top Cap
// covered every unit under it, so the talls showed blue and their numbers stacked with the cap's.
const planThin = c => c.cat === 'Wall' && +c.h <= 3;
// An upper hanging over a base or tall on its wall is see-through, so the cabinet under it still reads.
const planOverLower = c => S.cabinets.some(k => k !== c && k.cat !== 'Wall' && k.wall === c.wall && k.side === c.side && k.off < c.off + c.w - 0.5 && k.off + k.w > c.off + 0.5);
// Cabinet numbers in the plan, with any that would print over each other (a base under an upper, two pieces side by
// side, a tiny piece's label next to its neighbour's) stacked one under the other instead. 0.63.66.
function planLabelsSVG(L) {
  const box = t => { const w = Math.max(2, t.lbl.length) * t.fs * 0.62, h = t.fs * (t.wtxt ? 2.1 : 1.15); return { x0: t.x - w / 2, x1: t.x + w / 2, y0: t.y - h / 2, y1: t.y + h / 2 }; };
  const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  // Group labels whose boxes touch (through any chain of them).
  const groups = [];
  L.filter(t => t.lbl).forEach(t => {
    if (t.auto) { groups.push([t]); return; }
    const b = box(t), joined = groups.filter(g => g.some(o => hit(box(o), b)));
    const g = joined.length ? joined[0] : []; if (!joined.length) groups.push(g);
    joined.slice(1).forEach(o => { g.push(...o); groups.splice(groups.indexOf(o), 1); });
    g.push(t);
  });
  let s = '';
  groups.forEach(g => {
    // A cap or trim's number gives way to the cabinets' under it (it shows when the cap is picked).
    if (g.length > 1 && g.some(t => !t.thin)) for (let i = g.length - 1; i >= 0; i--) if (g[i].thin) g.splice(i, 1);
    if (g.length > 1) {
      // One column round the group's middle, uppers first (they are nearer the wall in most plans), each line its own size.
      g.sort((a, b) => (b.up - a.up) || a.lbl.localeCompare(b.lbl, undefined, { numeric: true }));
      const cx = g.reduce((a, t) => a + t.x, 0) / g.length, cy = g.reduce((a, t) => a + t.y, 0) / g.length, fs = Math.min(...g.map(t => t.fs));
      const H = g.length * fs * 1.2; g.forEach((t, i) => { t.x = cx; t.y = cy - H / 2 + fs * 1.2 * (i + 0.5); t.fs = fs; t.wtxt = ''; t.stack = 1; });
    }
    g.forEach(t => {
      s += t.lead;
      const y = t.stack ? t.y + t.fs * 0.35 : t.y - (t.wtxt ? t.fs * 0.15 : -t.fs * 0.35);
      s += `<text class="lbl ${t.up ? 'lbl-up' : ''}" x="${t.x}" y="${y}" font-size="${t.fs}" text-anchor="middle" font-weight="600">${t.lbl}</text>`;
      if (t.wtxt) s += `<text class="lbl-m" x="${t.x}" y="${t.y + t.fs * 0.95}" font-size="${t.fs * 0.85}" text-anchor="middle">${t.wtxt}</text>`;
    });
  });
  return s;
}
// Closed fronts in plan, like Mozaik: the door and drawer front thickness on the cabinet face, joints between them,
// a quarter swing from each door's hinge, and a short pull-out mark on drawers. Uppers draw dashed, since they sit overhead.
function planFrontsSVG(c) {
  const w = wall(c.wall); if (!w) return '';
  const g = wg(w), fr = computeFronts(c).filter(f => f.type !== 'open'); if (!fr.length) return '';
  const ft = (mat(frontStyle(c, fr[0]).ds.mat) || {}).thick || 0.75, fb = w.thick / 2 + (c.outset || 0) + c.d + frontOff(c), up = c.cat === 'Wall' ? ' up' : '', open = !!ui.open[c.id];
  const P = (x, b) => wallPt(w, g, c.side, c.side === 1 ? c.off + x : c.off + c.w - x, fb + b);
  if (fr[0].face) return cornerPlanFronts(c, fr, (x, z) => cabPt(c, c.side === 1 ? x : c.w - x, z), ft, up);
  const cols = new Map();
  fr.forEach(f => { const k = f.x0.toFixed(2) + '|' + f.x1.toFixed(2); const e = cols.get(k) || { x0: f.x0, x1: f.x1, door: null, drawer: false }; if (f.type === 'door' && !e.door) e.door = f; if (f.type === 'drawer' || f.type === 'false') e.drawer = e.drawer || f.type === 'drawer'; cols.set(k, e); });
  let s = '';
  cols.forEach(e => {
    s += `<polygon class="p-front${up} nss" points="${polyPts([P(e.x0, 0), P(e.x1, 0), P(e.x1, ft), P(e.x0, ft)])}"/>`;
    if (open) return;
    const fw = e.x1 - e.x0;
    if (e.door) {
      const R = e.door.hinge === 'R', hx = R ? e.x1 : e.x0, dir = R ? -1 : 1, r = Math.min(fw, c.d * 1.2);
      const h = P(hx, ft), e0 = P(hx + dir * r, ft), e1 = P(hx, ft + r);
      const sweep = (e0.x - h.x) * (e1.y - h.y) - (e0.y - h.y) * (e1.x - h.x) > 0 ? 1 : 0;
      s += `<path class="p-swing${up} nss" d="M${e0.x} ${e0.y}A${r} ${r} 0 0 ${sweep} ${e1.x} ${e1.y}"/><line class="p-swing leaf${up} nss" x1="${h.x}" y1="${h.y}" x2="${e1.x}" y2="${e1.y}"/>`;
    } else if (e.drawer) {
      const d = Math.min(4, c.d * 0.2), m0 = e.x0 + fw * 0.25, m1 = e.x1 - fw * 0.25;
      s += `<polyline class="p-swing${up} nss" points="${polyPts([P(m0, ft), P(m0, ft + d), P(m1, ft + d), P(m1, ft)])}"/>`;
    }
  });
  return s;
}
// Open cabinet in plan: door swings drawn from the hinge, pulled-out drawers as dashed boxes.
function planOpenSVG(c) {
  const w = wall(c.wall); if (!w) return '';
  const g = wg(w), fb = w.thick / 2 + (c.outset || 0) + c.d + 0.75 + frontOff(c), fr = computeFronts(c), seen = new Set();
  const P = (x, b) => wallPt(w, g, c.side, c.side === 1 ? c.off + x : c.off + c.w - x, fb + b);
  let s = '';
  fr.forEach(f => {
    if (f.face) return;
    const key = f.type + f.x0.toFixed(2) + f.x1.toFixed(2); if (seen.has(key)) return; seen.add(key);
    if (f.type === 'door') {
      const R = f.hinge === 'R', hx = R ? f.x1 : f.x0, fw = f.x1 - f.x0, dir = R ? -1 : 1, a = doorLimit(c, f);
      const h = P(hx, 0), e0 = P(hx + dir * fw, 0), e1 = P(hx + dir * fw * Math.cos(a), fw * Math.sin(a));
      const sweep = (e0.x - h.x) * (e1.y - h.y) - (e0.y - h.y) * (e1.x - h.x) > 0 ? 1 : 0;
      s += `<path class="p-open nss" d="M${e0.x} ${e0.y}A${fw} ${fw} 0 0 ${sweep} ${e1.x} ${e1.y}"/><line class="p-open door nss" x1="${h.x}" y1="${h.y}" x2="${e1.x}" y2="${e1.y}"/>`;
    } else if (f.type === 'drawer') {
      const tr = frontTravel(c, f);
      s += `<polygon class="p-open nss" points="${polyPts([P(f.x0, 0), P(f.x1, 0), P(f.x1, tr), P(f.x0, tr)])}"/>`;
    }
  });
  return s;
}
// End of the wall being drawn: wall ends and the room's first corner pull hardest, then angle steps, the grid, and lines through other ends.
function wallPreviewEnd() {
  if (!ui.drawing) return null;
  const st = ui.drawing, ly = lay(), m = ui.mouse || st, g = ly.grid > 0 ? ly.grid : 1;
  if (!ui.typed) {
    const sp = wallSnap(m), cabSnap = sp.att && /^cab/.test(sp.att.kind);
    // 0.64.98 (Ayden: "if i use the auto joint in the center it makes it slanted"): a cabinet corner or side only takes
    // the end when the wall stays on an angle step from where it started; otherwise the angle wins and the end stops
    // level with the corner, so the wall stays square.
    const onStep = () => { if (ui.shift) return true; const k = (ly.angleSnap || 90) * Math.PI / 180, a = Math.atan2(sp.y - st.y, sp.x - st.x), r = a / k; return Math.abs(r - Math.round(r)) * k < 0.003; };
    if (sp.at && (!cabSnap || onStep())) return { x: sp.x, y: sp.y, at: true, att: sp.att, guides: [] };
  }
  let ang = Math.atan2(m.y - st.y, m.x - st.x), L = Math.hypot(m.x - st.x, m.y - st.y);
  if (!ui.shift) { const k = (ly.angleSnap || 90) * Math.PI / 180; ang = Math.round(ang / k) * k; }
  const ux = Math.cos(ang), uy = Math.sin(ang), guides = [];
  if (ui.typed) { const t = parseLen(ui.typed); if (isFinite(t) && t > 0) return { x: st.x + ux * t, y: st.y + uy * t, guides }; }
  L = Math.round(L / g) * g;
  // Stop level with another wall end when the line passes close to it.
  const reach = 10 * ui.px; let best = reach;
  drawEnds().forEach(({ x, y }) => {
    [[Math.abs(ux) > 0.01 ? (x - st.x) / ux : null, 'x'], [Math.abs(uy) > 0.01 ? (y - st.y) / uy : null, 'y']].forEach(([t, ax]) => {
      if (t === null || t <= 0) return;
      const ex = st.x + ux * t, ey = st.y + uy * t, d = Math.abs(t - Math.hypot(m.x - st.x, m.y - st.y));
      if (d < best && Math.abs(ax === 'x' ? ex - x : ey - y) < 1e-6) { best = d; L = t; guides.length = 0; guides.push({ x, y }); }
    });
  });
  return { x: st.x + ux * L, y: st.y + uy * L, guides };
}
// Touch: the Length box's arrow buttons draw a wall of that length to the right, up, left or down.
function wallByLength(deg) {
  const box = $('#walllen'), t = parseLen(box ? box.value : ''), st = ui.drawing;
  if (!st) return;
  if (!isFinite(t) || t <= 0) { flash('Type a length first, like 96 or 8\' 2 1/2'); if (box) box.focus(); return; }
  const a = deg * Math.PI / 180, shift = ui.shift;
  ui.mouse = { x: st.x + Math.cos(a) * 10, y: st.y + Math.sin(a) * 10 }; ui.typed = box.value; ui.shift = false;
  commitWallSegment(); ui.shift = shift; ui.typed = '';
  const nb = $('#walllen'); if (nb) nb.value = '';
}
/* 0.64.665: the walls being drawn changed under the chain (undo, a wall deleted while drawing). The chain kept the ids
   of walls that were gone, so the next corner put the walls it had stretched back where they were first and then gave
   up (applyWallChain), leaving the new wall unjoined. Undo takes walls off the end of the chain: drawing goes on from
   the last wall still there. A wall gone from the middle (deleted) ends the chain; the next tap starts a new one. */
function wallChainFit() {
  const ch = ui.drawing && ui.drawing.chain; if (!ch) return;
  const k = ch.ids.findIndex(id => !wall(id)); if (k < 0) return;
  if (ch.ids.slice(k).some(id => wall(id))) { ui.drawing = null; ui.typed = ''; return; }
  ch.ids.length = k; ch.pts.length = k + 1; ch.pins.length = k + 1;
  const p = ch.pts[k]; ui.drawing = { ...ui.drawing, x: p.x, y: p.y }; ui.typed = '';
}
function commitWallSegment() {
  wallChainFit();
  const e = wallPreviewEnd(); if (!e) return;
  const st = ui.drawing; if (Math.hypot(e.x - st.x, e.y - st.y) < 1) return;
  const rm = curRoom(), first = st.first || { x: st.x, y: st.y }, ch = st.chain || { pts: [{ x: r3(st.x), y: r3(st.y) }], ids: [], pins: [null] };
  const ex = r3(e.x), ey = r3(e.y), id = uid('w');
  mutate(() => {
    if (ch.capStart && !ch.ids.length) capToWall(ch.capStart);
    if (e.at && !wallEndAt({ x: ex, y: ey }, ch.ids)) capToWall({ x: ex, y: ey });
    S.walls.push({ id, x1: r3(st.x), y1: r3(st.y), x2: ex, y2: ey, thick: ch.thick ?? rm.wallThick ?? S.job.wallThick, height: rm.wallHeight ?? S.job.wallHeight });
    ch.pts.push({ x: ex, y: ey }); ch.ids.push(id); ch.pins.push((e.at ? wallEndAt({ x: ex, y: ey }, ch.ids) : null) || (!ch.center ? cabWallPin({ x: ex, y: ey }, ch.ids) : null));
    applyWallChain(ch);
  });
  ui.elevWall = id;
  ui.typed = '';
  // Back at the first corner: the room is closed, so drawing ends.
  if (samePt(ex, ey, first)) { stopWalls(); flash('Room closed'); return; }
  ui.drawing = { x: ex, y: ey, first, chain: ch }; renderRoom();
}
/* ---------- Sketching walls (0.64.640) ----------
   Ayden 2026-12-21: "draw with the stylus or cursor, like draw walls". A freehand stroke (mouse held down, or the
   Apple Pencil; a finger still pans) becomes walls: the stroke is cut at its corners (Ramer-Douglas-Peucker), each
   straight piece turns to the angle step (Shift: any angle) and its length to the grid, pieces going the same way
   join, and every corner goes in through commitWallSegment, the same path as a click, so attach points, centre-line
   drawing, joins, snaps to other wall ends and closing on the first corner all work as when clicking. A stroke ending
   back on the first corner closes the room square (the corner before it goes where both walls meet). One undo step. */
function sketchCorners(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const a = pts[0], b = pts[pts.length - 1], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
  let best = -1, bi = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const q = pts[i], d = L < 1e-9 ? Math.hypot(q.x - a.x, q.y - a.y) : Math.abs((q.x - a.x) * dy - (q.y - a.y) * dx) / L;
    if (d > best) { best = d; bi = i; }
  }
  if (best <= tol) return [a, b];
  return sketchCorners(pts.slice(0, bi + 1), tol).concat(sketchCorners(pts.slice(bi), tol).slice(1));
}
// The stroke as straight pieces {u (unit direction), L}, snapped and joined. Exposed for the guard-free self test.
function sketchPieces(raw, px, step) {
  const cs = sketchCorners(raw, 10 * px), out = [], minL = 14 * px;
  for (let i = 1; i < cs.length; i++) {
    const vx = cs[i].x - cs[i - 1].x, vy = cs[i].y - cs[i - 1].y, len = Math.hypot(vx, vy); if (len < 1e-6) continue;
    let ang = Math.atan2(vy, vx); if (step) ang = Math.round(ang / step) * step;
    const u = { x: Math.cos(ang), y: Math.sin(ang) }, L = vx * u.x + vy * u.y;
    const last = out[out.length - 1];
    if (last && Math.abs(last.ang - ang) < 1e-6) last.L += L; else out.push({ ang, u, L });
  }
  // A short piece is the hand turning a corner: drop it, then join the pieces either side if they now go the same way.
  const keep = out.filter((s, i) => s.L >= minL || out.length === 1);
  const res = [];
  keep.forEach(s => { const last = res[res.length - 1]; if (last && Math.abs(last.ang - s.ang) < 1e-6) last.L += s.L; else res.push({ ...s }); });
  return res.filter(s => s.L > 0.5);
}
function wallSketch(raw) {
  const px = ui.px, ly = lay(), g = ly.grid > 0 ? ly.grid : 1, step = ui.shift ? 0 : (ly.angleSnap || 90) * Math.PI / 180;
  const pieces = sketchPieces(raw, px, step);
  if (!pieces.length) { renderPlan(); return; }
  const near = (a, b, r) => a && b && Math.hypot(a.x - b.x, a.y - b.y) < r * px;
  // Started away from the wall being drawn: a new run starts where the stroke does.
  if (!ui.drawing || !near(raw[0], ui.drawing, 24)) startWallChain(wallSnap(raw[0]));
  const first = ui.drawing.first, end = raw[raw.length - 1];
  const closes = pieces.length >= 2 && near(end, first, 30) && (ui.drawing.chain.ids.length + pieces.length) >= 3;
  const u0 = undoStack.length, shift = ui.shift;
  ui.shift = !step;
  for (let i = 0; i < pieces.length && ui.drawing; i++) {
    const st = ui.drawing, pc = pieces[i], lastTwo = closes && i === pieces.length - 2, last = closes && i === pieces.length - 1;
    if (last) { ui.typed = ''; ui.mouse = { x: first.x, y: first.y }; commitWallSegment(); break; }
    let L = Math.max(g, Math.round(pc.L / g) * g);
    // The corner before the close goes where this wall's line meets the last wall's line through the first corner.
    if (lastTwo) { const x = lineCross(st, pc.u, first, pieces[i + 1].u); if (x) { const t = (x.x - st.x) * pc.u.x + (x.y - st.y) * pc.u.y; if (t > 0.5) L = t; } }
    const m = { x: st.x + pc.u.x * L, y: st.y + pc.u.y * L };
    // A corner landing on another wall's attach point takes it (like a click); otherwise the length is exact.
    const sp = wallSnap(m);
    ui.mouse = sp.at ? { x: sp.x, y: sp.y } : m; ui.typed = sp.at ? '' : String(r3(L));
    commitWallSegment(); ui.typed = '';
  }
  ui.shift = shift;
  // One undo step for the whole stroke: keep only the state from before its first wall.
  if (undoStack.length > u0 + 1) undoStack.splice(u0 + 1);
  renderRoom();
}
/* ---------- Drawing walls ----------
   0.64.360: walls now draw on their center line (startWallChain); the inside-face drawing below is kept for a start
   picked on a face (corner ring, cabinet corner).
   Before:
   0.63.1 (Ayden): the line you draw is the room side of the wall and the thickness goes behind it, so the inside
   sizes are what you draw (Mozaik draws walls the same way). Walls are still saved on their centerline, so each
   wall of the chain being drawn moves back half its thickness and the corners meet where the moved lines cross.
   The outside is the side the chain turns away from; a straight run puts it away from the room's other walls,
   or above/left of the line when there are none (drawing clockwise, like Mozaik). Saved rooms are not touched.
   0.63.57 (Ayden): walls started on an existing wall's end join it on the center line: that whole chain is drawn on
   its centerline with the thickness split both sides, at the thickness of the wall it joins, so faces line up. */
// 0.63.63 (Ayden): attaching is picked by where you start. Every wall end and end cap has three attach points:
// - its center line: the new walls are drawn on their center line with the thickness split both sides, at the
// attached wall's thickness, so the join is seamless;
// - either corner: the line is a face, and the thickness goes the same way as the attached wall's (the room stays on
// the same side), so working from the inside corner keeps working from the inside. The attached wall stretches
// to meet the new one.
// A wall's side (its center line or either face) is an attach point too, for a wall that tees into it.
function startWallChain(sp) {
  const p = { x: r3(sp.x), y: r3(sp.y) }, at = sp.at ? sp.att || null : null, rec = at && at.rec, ch = { pts: [p], ids: [], pins: [null] };
  if (rec && at.kind === 'center') Object.assign(ch, { center: true, thick: rec.t, capStart: rec.cap ? p : null });
  else if (rec && at.kind === 'corner') Object.assign(ch, { sgFix: rec.sig, capStart: rec.cap ? { x: rec.c.x, y: rec.c.y } : null }, { pins: [{ corner: true, ox: rec.c.x, oy: rec.c.y, ux: rec.u.x, uy: rec.u.y, wid: rec.wid, end: rec.end }] });
  else if (at && at.kind === 'side') { const w = wall(at.wid); if (w && !at.b) Object.assign(ch, { center: true, thick: w.thick }); }
  else if (sp.at) { const pin = wallEndAt(p, []), pw = pin && wall(pin.wid); if (pw) Object.assign(ch, { center: true, thick: pw.thick }); }
  // 0.64.98: started on a cabinet corner that sits on a wall's face near that wall's open end: the walls join as a corner.
  if (!ch.center && !ch.pins[0]) { const cp = cabWallPin(p, []); if (cp) { ch.pins[0] = cp; ch.sgFix = cp.sig; } }
  // 0.64.360 (Ayden 2026-12-11, picked "Centerline, always": "every wall i draw doesnt draw from the center"): the line
  // you draw is the wall's center line, thickness split both sides, wherever you start. Only a start you pick on a face
  // (a wall end's corner ring, or a cabinet corner to hug) still draws that face, so the new wall lines up with it.
  if (!ch.center && !ch.pins[0] && !ch.sgFix) ch.center = true;
  ui.drawing = { x: p.x, y: p.y, first: { ...p }, chain: ch };
  ui.typed = '';
}
// Open ends you can attach to: each wall end and end cap tip, with c its center-line point, u pointing out of the end,
// t its thickness and sig the hand the room is on going out of the end (+1 = the n side of the travel direction).
function attachEnds(skip) {
  const out = [], hand = (u, r) => u.x * r.y - u.y * r.x < 0 ? -1 : 1;
  S.walls.forEach(w => {
    if (w.hidden || (skip || []).includes(w.id)) return;
    const g = wg(w), r = { x: g.n.x * elevSide(w), y: g.n.y * elevSide(w) };
    [[1, { x: w.x1, y: w.y1 }, { x: -g.u.x, y: -g.u.y }], [2, { x: w.x2, y: w.y2 }, g.u]].forEach(([end, c, u]) =>
      out.push({ wid: w.id, end, c, u, t: w.thick, sig: hand(u, r), joined: wallEndJoined(w, end === 1 ? 'S' : 'E') }));
  });
  capTips().forEach(k => {
    const g = wg(k.w), u = { x: g.n.x * k.cp.side, y: g.n.y * k.cp.side }, toRoom = k.cp.end === 'S' ? 1 : k.cp.end === 'E' ? -1 : k.a < g.L / 2 ? 1 : -1;
    out.push({ cap: true, c: k.tip, u, t: k.cp.t, sig: hand(u, { x: g.u.x * toRoom, y: g.u.y * toRoom }), joined: false });
  });
  return out;
}
// The attach points of those ends: the center line, and both corners of an end nothing else meets.
function attachPts(skip) {
  const out = [];
  attachEnds(skip).forEach(rec => {
    out.push({ x: rec.c.x, y: rec.c.y, att: { kind: 'center', rec } });
    if (rec.joined) return;
    const h = rec.t / 2, f = { x: rec.c.x + rec.u.x * h, y: rec.c.y + rec.u.y * h };
    // 0.64.363: the corner on the room side is the front one, the other the back (k = +1 is left of u, like sig).
    [1, -1].forEach(k => out.push({ x: f.x - rec.u.y * h * k, y: f.y + rec.u.x * h * k, att: { kind: 'corner', rec, face: k === rec.sig ? 'front' : 'back' } }));
  });
  return out;
}
// 0.64.82 (Ayden 2026-11-30: "101 is the filler i want this wall to be pressed against"): cabinets, fillers and panels
// are attach points too. Each corner of a piece's box (cabPoly) snaps, and so does any point along its left or right
// side, so a wall can start, run along or stop tight against a piece's side. A wall run along a piece's side puts its
// thickness away from the piece (cabHugSign), so its room face is pressed flat against it.
function cabAttachPolys() {
  const out = [];
  (S.cabinets || []).forEach(c => {
    if (!c.wall || c.hidden || !(c.w > 0) || !(c.d > 0)) return;
    // End panels you turned on take room beside the box, so a wall presses against the panel, not the box under it.
    let a0 = c.off, a1 = c.off + c.w;
    try { if (typeof panelSpans === 'function') panelSpans(c, true).forEach(sp => { a0 = Math.min(a0, sp.a[0]); a1 = Math.max(a1, sp.a[1]); }); } catch (_) {}
    const p = cabPoly({ ...c, off: a0, w: a1 - a0 }); if (p && p.every(q => isFinite(q.x) && isFinite(q.y))) out.push({ c, p });
  });
  return out;
}
function cabAttachPts() {
  const out = [];
  cabAttachPolys().forEach(({ c, p }) => p.forEach(q => out.push({ x: r3(q.x), y: r3(q.y), att: { kind: 'cab', id: c.id } })));
  return out;
}
// A point on a cabinet's left or right side (its box edge from back to front), nearest p within reach.
function cabAttachSide(p, reach) {
  let best = null, bd = reach;
  cabAttachPolys().forEach(({ c, p: P }) => [[P[0], P[3]], [P[1], P[2]]].forEach(([a, b]) => {
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy); if (L < 1e-6) return;
    const ux = dx / L, uy = dy / L, gr = lay().grid > 0 ? lay().grid : 1;
    const t0 = (p.x - a.x) * ux + (p.y - a.y) * uy; if (t0 < -reach || t0 > L + reach) return;
    const t = Math.min(L, Math.max(0, Math.round(t0 / gr) * gr)), d = Math.hypot(p.x - a.x - ux * Math.min(L, Math.max(0, t0)), p.y - a.y - uy * Math.min(L, Math.max(0, t0)));
    if (d < bd) { bd = d; best = { x: r3(a.x + ux * t), y: r3(a.y + uy * t), at: true, att: { kind: 'cabside', id: c.id } }; }
  }));
  return best;
}
// 0.64.98 (Ayden: "i connected it at the filler and when i extended it the wall went the wrong way"): a wall started
// or ended on a cabinet corner that sits on another wall's face, within 24" of that wall's open end, joins that wall as a
// corner: the other wall's end stretches or shortens to meet the new one (the same corner pin as a wall corner ring), so
// the two are one joined corner instead of a wall stopped against a face with the old wall running on past it.
const CAB_JOIN_REACH = 24;
function cabWallPin(p, skip) {
  if (!cabAttachPts().some(q => samePt(q.x, q.y, p))) return null;
  let best = null, bd = Infinity;
  attachEnds(skip).forEach(rec => {
    if (rec.cap || rec.joined || !rec.wid) return;
    const w = wall(rec.wid); if (!w || w.hidden) return;
    const g = wg(w), b = (p.x - w.x1) * g.n.x + (p.y - w.y1) * g.n.y;
    if (Math.abs(Math.abs(b) - w.thick / 2) > 0.05) return;
    // How far back from this end the point sits, along the wall (negative = past the end).
    const back = -((p.x - rec.c.x) * rec.u.x + (p.y - rec.c.y) * rec.u.y);
    if (back < -CAB_JOIN_REACH || back > CAB_JOIN_REACH || Math.abs(back) >= bd) return;
    bd = Math.abs(back); best = { corner: true, ox: rec.c.x, oy: rec.c.y, ux: rec.u.x, uy: rec.u.y, wid: rec.wid, end: rec.end, sig: rec.sig };
  });
  return best;
}
// +1 / -1 when a segment of the drawn chain runs along a side of a cabinet (on its line, overlapping it): the room is
// on that cabinet's side. 0 when no segment does.
function cabHugSign(pts, U, N) {
  const polys = cabAttachPolys();
  for (let i = 0; i < U.length; i++) {
    const a = pts[i], u = U[i], n = N[i], L = Math.hypot(pts[i + 1].x - a.x, pts[i + 1].y - a.y);
    for (const { p } of polys) {
      for (let k = 0; k < 4; k++) {
        const e0 = p[k], e1 = p[(k + 1) % 4], off = q => (q.x - a.x) * n.x + (q.y - a.y) * n.y, al = q => (q.x - a.x) * u.x + (q.y - a.y) * u.y;
        if (Math.abs(off(e0)) > 0.05 || Math.abs(off(e1)) > 0.05) continue;
        if (Math.min(L, Math.max(al(e0), al(e1))) - Math.max(0, Math.min(al(e0), al(e1))) < 0.5) continue;
        const cx = p.reduce((s, q) => s + q.x, 0) / 4, cy = p.reduce((s, q) => s + q.y, 0) / 4, d = (cx - a.x) * n.x + (cy - a.y) * n.y;
        if (Math.abs(d) > 0.01) return d > 0 ? 1 : -1;
      }
    }
  }
  return 0;
}
// A point on a wall's center line or either face, for a wall that tees into its side.
/* 0.64.363 (Ayden 2026-12-11: "it wants to connect to the front middle and back points, thats fine but lets have the
   center of the wall take priority and they all get different colors"): a center point is picked over a front or back
   point unless the mouse is ATT_MID_PULL screen pixels nearer that one, and each kind has its own color (attKind:
   center blue, front = room side green, back orange) on the dots and on the snap ring. */
const ATT_MID_PULL = 8;
const attKind = att => !att ? '' : att.kind === 'center' || (att.kind === 'side' && !att.b) ? 'mid' : att.face || '';
function attachSide(p, reach, skip) {
  let best = null, bd = reach;
  S.walls.forEach(w => {
    if (w.hidden || (skip || []).includes(w.id)) return;
    const g = wg(w), gr = lay().grid > 0 ? lay().grid : 1, a = Math.round(((p.x - w.x1) * g.u.x + (p.y - w.y1) * g.u.y) / gr) * gr, bp = (p.x - w.x1) * g.n.x + (p.y - w.y1) * g.n.y;
    if (a < 0 || a > g.L) return;
    // 0.64.363: the center line wins over a face unless the mouse is clearly nearer the face (ATT_MID_PULL).
    const es = elevSide(w);
    [0, w.thick / 2, -w.thick / 2].forEach(b => { const d = Math.abs(bp - b) - (b ? 0 : ATT_MID_PULL * ui.px); if (d < bd) { bd = d; best = { x: r3(w.x1 + g.u.x * a + g.n.x * b), y: r3(w.y1 + g.u.y * a + g.n.y * b), at: true, att: { kind: 'side', wid: w.id, b, face: !b ? '' : Math.sign(b) === es ? 'front' : 'back' } }; } });
  });
  return best;
}
// 0.63.63 (Ayden): walls attach to end caps too. A cap's tip (the middle of its far end) is a wall end you can snap
// to (half its thickness in from the end, so the wall it becomes ends where the cap did); drawing a wall from or to
// it turns the cap into a real wall there, joined on its center line.
function capTips() {
  const out = [];
  S.walls.forEach(w => { if (w.hidden) return; const g = wg(w); capsOf(w).forEach(cp => { const a = (cp.a0 + cp.a1) / 2; out.push({ w, cp, a, tip: wallPt(w, g, cp.side, a, w.thick / 2 + cp.len - cp.t / 2), base: wallPt(w, g, cp.side, a, 0) }); }); });
  return out;
}
const capTipAt = p => capTips().find(c => samePt(c.tip.x, c.tip.y, p)) || null;
// Turns the cap whose tip is at p into a wall from the host wall's center line out to the tip. Returns the new wall.
function capToWall(p) {
  const c = capTipAt(p); if (!c) return null;
  const { w, cp } = c, nw = { id: uid('w'), x1: r3(c.base.x), y1: r3(c.base.y), x2: r3(c.tip.x), y2: r3(c.tip.y), thick: cp.t, height: cp.height };
  if (cp.end === 'C') w.caps = (w.caps || []).filter(k => k.id !== cp.id); else w['cap' + cp.end] = { ...w['cap' + cp.end], on: false };
  S.walls.push(nw); return nw;
}
// An existing wall (not one being drawn) whose start or end sits at p, to join the new wall onto. joined: that end
// is already a corner of two walls, so it stays put and the new wall meets it there.
function wallEndAt(p, skip) {
  for (const w of S.walls) {
    if (skip.includes(w.id)) continue;
    const end = samePt(w.x1, w.y1, p) ? 1 : samePt(w.x2, w.y2, p) ? 2 : 0;
    if (end) return { wid: w.id, end, ox: p.x, oy: p.y, joined: wallEndJoined(w, end === 1 ? 'S' : 'E') };
  }
  return null;
}
// Points wall ends snap to while drawing: other walls' ends, and the drawn (inside face) corners of this chain.
function drawEnds() {
  const ch = ui.drawing && ui.drawing.chain, skip = ch ? ch.ids : [], out = [];
  attachPts(skip).forEach(q => out.push({ x: q.x, y: q.y }));
  cabAttachPts().forEach(q => out.push({ x: q.x, y: q.y }));
  if (ch) ch.pts.forEach(q => out.push({ x: q.x, y: q.y }));
  return out;
}
const lineCross = (p, u, q, v) => { const d = u.x * v.y - u.y * v.x; if (Math.abs(d) < 1e-6) return null; const k = ((q.x - p.x) * v.y - (q.y - p.y) * v.x) / d; return { x: p.x + u.x * k, y: p.y + u.y * k }; };
// Centerlines for a chain of inside-face points pts. t[i] is wall i's thickness. Returns segs and where pinned walls' ends go.
function wallChainGeom(pts, t, pins, skip, center, sgFix) {
  const n = pts.length - 1; if (n < 1) return null;
  // Joined onto an existing wall: the drawn points are the centerline.
  if (center) return { segs: pts.slice(1).map((q, i) => ({ x1: pts[i].x, y1: pts[i].y, x2: q.x, y2: q.y })), moves: [], sg: 0 };
  const closed = n >= 2 && samePt(pts[n].x, pts[n].y, pts[0]);
  let area = 0; for (let i = 0; i < n; i++) area += pts[i].x * pts[i + 1].y - pts[i + 1].x * pts[i].y;
  if (!closed) area += pts[n].x * pts[0].y - pts[0].x * pts[n].y;
  const U = [], N = [];
  for (let i = 0; i < n; i++) { const dx = pts[i + 1].x - pts[i].x, dy = pts[i + 1].y - pts[i].y, L = Math.hypot(dx, dy) || 1; U.push({ x: dx / L, y: dy / L }); N.push({ x: -dy / L, y: dx / L }); }
  // sg = 1 when the room is on the n side of each segment (screen y runs down, so a clockwise chain has area > 0).
  // 0.64.82: a wall drawn along a cabinet's side keeps that cabinet in the room, so the wall sits tight against it.
  let sg = cabHugSign(pts, U, N) || sgFix || (area > 1e-6 ? 1 : area < -1e-6 ? -1 : 0);
  if (!sg) {
    const others = S.walls.filter(w => !skip.includes(w.id));
    if (others.length) {
      const c = others.reduce((a, w) => ({ x: a.x + (w.x1 + w.x2) / 2 / others.length, y: a.y + (w.y1 + w.y2) / 2 / others.length }), { x: 0, y: 0 });
      const d = (c.x - pts[0].x) * N[0].x + (c.y - pts[0].y) * N[0].y; sg = d < -0.01 ? -1 : 1;
    } else sg = 1;
  }
  const Q = U.map((u, i) => ({ x: pts[i].x - N[i].x * sg * t[i] / 2, y: pts[i].y - N[i].y * sg * t[i] / 2 }));
  const V = [], moves = [];
  for (let i = 1; i < n; i++) V[i] = lineCross(Q[i - 1], U[i - 1], Q[i], U[i]) || Q[i];
  const pinTo = (pin, i) => {
    if (pin && pin.corner) {
      // Off a corner: the new wall meets the attached wall's line, which stretches to it (or the cap still to become a wall).
      const w = pin.wid && wall(pin.wid), o = w ? { x: w.x1, y: w.y1 } : { x: pin.ox, y: pin.oy }, v = w ? wg(w).u : { x: pin.ux, y: pin.uy };
      const p = lineCross(Q[i], U[i], o, v);
      if (!p) { const off = Math.abs((Q[i].x - o.x) * v.y - (Q[i].y - o.y) * v.x); return off < 0.01 ? { x: pin.ox, y: pin.oy } : null; }
      if (w) moves.push({ ...pin, x: p.x, y: p.y });
      return p;
    }
    const w = pin && wall(pin.wid); if (!w) return null;
    const g = wg(w), p = !pin.joined && lineCross(Q[i], U[i], { x: w.x1, y: w.y1 }, g.u); if (!p) return { x: pin.ox, y: pin.oy };
    moves.push({ ...pin, x: p.x, y: p.y }); return p;
  };
  if (closed) V[0] = V[n] = lineCross(Q[n - 1], U[n - 1], Q[0], U[0]) || Q[0];
  else {
    V[0] = pinTo(pins[0], 0) || Q[0];
    V[n] = pinTo(pins[n], n - 1) || { x: pts[n].x - N[n - 1].x * sg * t[n - 1] / 2, y: pts[n].y - N[n - 1].y * sg * t[n - 1] / 2 };
  }
  return { segs: U.map((u, i) => ({ x1: V[i].x, y1: V[i].y, x2: V[i + 1].x, y2: V[i + 1].y })), moves, sg };
}
// Puts the chain's walls on their centerlines and joins its ends onto the walls it started or ended on.
function applyWallChain(ch) {
  // Pinned walls go back where they were first, so a pin that is no longer at an end of the chain lets go.
  // A corner pin on a cap knows its wall once the cap has become one.
  ch.pins.forEach(pin => { if (pin && pin.corner && !wall(pin.wid)) { const q = { x: pin.ox, y: pin.oy }, w = S.walls.find(k => !ch.ids.includes(k.id) && (samePt(k.x1, k.y1, q) || samePt(k.x2, k.y2, q))); if (w) Object.assign(pin, { wid: w.id, end: samePt(w.x1, w.y1, q) ? 1 : 2 }); } });
  ch.pins.forEach(pin => { const w = pin && wall(pin.wid); if (!w) return; setWallEndAt(w, pin.end, { x: pin.ox, y: pin.oy }); });
  const ws = ch.ids.map(id => wall(id)); if (ws.some(w => !w)) return;
  const G = wallChainGeom(ch.pts, ws.map(w => w.thick), ch.pins, ch.ids, ch.center, ch.sgFix); if (!G) return;
  G.segs.forEach((g, i) => Object.assign(ws[i], { x1: r3(g.x1), y1: r3(g.y1), x2: r3(g.x2), y2: r3(g.y2) }));
  G.moves.forEach(m => { const w = wall(m.wid); if (w) setWallEndAt(w, m.end, { x: r3(m.x), y: r3(m.y) }); });
}
// Moves one end of a wall to p; cabinets on it keep their place when its start moves.
function setWallEndAt(w, end, p) {
  if (end === 1) { const d = { x: p.x - w.x1, y: p.y - w.y1 }; if (Math.hypot(d.x, d.y) < 1e-9) return; startMoved(w, d); w.x1 = p.x; w.y1 = p.y; }
  else { w.x2 = p.x; w.y2 = p.y; }
}
// Where the wall being drawn would sit (its centerline) with the end at e.
function wallPreviewBand(e) {
  const st = ui.drawing, ch = st.chain; if (!ch) return null;
  const t = ch.thick ?? curRoom().wallThick ?? S.job.wallThick, ts = ch.ids.map(id => (wall(id) || { thick: t }).thick).concat([t]);
  const G = wallChainGeom(ch.pts.concat([{ x: e.x, y: e.y }]), ts, ch.pins.concat([ch.center ? null : cabWallPin({ x: r3(e.x), y: r3(e.y) }, ch.ids)]), ch.ids, ch.center, ch.sgFix);
  return G ? { ...G.segs[G.segs.length - 1], t } : null;
}
function startWalls() { ui.placeLight = false; ui.drawMold = false; ui.moldFrom = null; ui.drawWalls = true; ui.placing = null; ui.ghost = null; ui.drawing = null; ui.typed = ''; if (ui.viewMode !== 'plan') setView('plan'); else renderRoom(); renderProps(); }
function stopWalls() { ui.drawWalls = false; ui.drawing = null; ui.typed = ''; renderRoom(); renderProps(); } // renderProps: the wall panel's Stop drawing (0.64.665)
// Drawing molding: click along a wall face to start, click again to end the run, and keep clicking to chain more.
// Each run follows one wall; a click on another wall starts a new run there.
// 0.64.309 (Ayden 2026-12-08: "i want the right click to stop it but not cancel the run or stop drawing molding, the
// second click sould stop it"): right-click (or Esc) ends the run being drawn and you stay in Draw molding to start the
// next one; right-click again with no run going stops drawing (moldDrawBack). Same for Draw tops.
function startMoldDraw(kind) { ui.placeLight = false; stopWalls(); ui.drawMold = kind === 'top' ? 'top' : true; ui.moldFrom = null; ui.placing = null; if (ui.tab !== 'room') goTab('room'); if (ui.viewMode !== 'plan') setView('plan'); else renderRoom(); }
function stopMoldDraw() { ui.drawMold = false; ui.moldFrom = null; renderRoom(); }
function moldDrawBack() { if (ui.moldFrom) { ui.moldFrom = null; renderRoom(); } else stopMoldDraw(); }
function moldSnap(p) {
  // 0.64.309: once a run is started its end stays on the start's wall while the mouse is over that wall's cabinets (or
  // its face). Snapping each click on its own let a corner cabinet of the next wall take the end click (it overlaps the
  // run's last upper in plan), so the run was never made. Out past them, a click on another wall starts a new run there.
  const fr = ui.moldFrom, on = fr && moldSnapOn(fr, p); if (on) return on;
  // 0.64.253 (Ayden 2026-12-07: "drawing molding doesnt work, it needs to be snapable to the wall cabinets/uppers"):
  // molding snaps to the uppers' (and talls') ends and fronts first (moldgrips.js).
  if (ui.drawMold === true && typeof moldDrawSnap === 'function') { const q = moldDrawSnap(p); if (q) return q; }
  let best = null;
  S.walls.forEach(w => {
    const g = wg(w), dx = p.x - w.x1, dy = p.y - w.y1, a = dx * g.u.x + dy * g.u.y, b = dx * g.n.x + dy * g.n.y, side = b >= 0 ? 1 : -1;
    if (a < -6 || a > g.L + 6) return;
    const d = Math.abs(Math.abs(b) - w.thick / 2); if (d > 40 || (best && d >= best.d)) return;
    const at = Math.round(Math.max(0, Math.min(g.L, a)) * 8) / 8;
    best = { wall: w.id, side, a: at, d, pt: wallPt(w, g, side, at, w.thick / 2) };
  });
  return best;
}
function moldSnapOn(fr, p) {
  const w = wall(fr.wall); if (!w) return null;
  const g = wg(w), side = fr.side, dx = p.x - w.x1, dy = p.y - w.y1, a = dx * g.u.x + dy * g.u.y, f = w.thick / 2;
  const out = (dx * g.n.x + dy * g.n.y) * side - f, frOut = ((fr.pt.x - w.x1) * g.n.x + (fr.pt.y - w.y1) * g.n.y) * side - f;
  const tol = 12 * (ui.px || 1), top = ui.drawMold === 'top';
  const deep = Math.max(frOut, ...S.cabinets.filter(c => c.wall === w.id && (c.side || 1) === side && !c.autoOf && (top ? c.cat !== 'Wall' : c.cat !== 'Base')).map(c => c.d));
  if (a < -tol || a > g.L + tol || out < -tol || out > deep + tol) return null;
  if (!top && typeof moldDrawAt === 'function') return moldDrawAt(w.id, side, a, null, null, Math.abs(out - frOut));
  const at = Math.round(Math.max(0, Math.min(g.L, a)) * 8) / 8;
  return { wall: w.id, side, a: at, d: Math.abs(out), pt: wallPt(w, g, side, at, f) };
}
function moldDefaults(w, side, a0, a1) {
  const all = S.cabinets.filter(c => c.wall === w.id && c.side === side && c.cat !== 'Base' && !c.autoOf), m = molding(roomSet('molding')) || S.moldings[0];
  // 0.64.253: from the uppers under where the run is drawn: on their tops, its back at their door faces less the 3/4
  // a placed run stands out (so it sits right on the doors like auto molding).
  const under = a0 === undefined ? [] : all.filter(c => c.off < a1 - 0.01 && c.off + c.w > a0 + 0.01), up = under.length ? under : all;
  const face = c => typeof moldFace === 'function' ? moldFace(c, false) : c.d;
  // 0.64.337: the room's tiers are stacked on drawn runs too (0.64.346: the whole list, moldStack).
  const tiers = typeof moldStack === 'function' ? moldStack().tiers.filter(t => t && molding(t.mold)) : [];
  return { mold: m ? m.id : '', ...(tiers.length ? { tiers: clone(tiers) } : {}), z: up.length ? r3(Math.max(...up.map(c => c.elev + c.h))) : Math.max(0, w.height - (m ? m.h : 3)), d: up.length ? r3(Math.max(0, Math.max(...up.map(face)) - 0.75)) : 12 };
}
// 0.63.80: from the base cabinets under where the top is drawn (a0..a1) when there are any, so a tall or a deep
// cabinet elsewhere on the wall doesn't set its depth and height.
function topDefaults(w, side, a0, a1) {
  const all = S.cabinets.filter(c => c.wall === w.id && c.side === side && c.cat !== 'Wall'), base = all.filter(c => c.cat === 'Base');
  const under = a0 === undefined ? [] : base.filter(c => c.off < a1 - 0.01 && c.off + c.w > a0 + 0.01);
  const lo = under.length ? under : base.length ? base : all;
  const oh = topOver();
  return { depth: lo.length ? r3(Math.max(...lo.map(c => c.d)) + oh) : 25.5, z: lo.length ? r3(Math.max(...lo.map(c => c.elev + c.h))) : 34.5 };
}
function moldClick(p) {
  const to = moldSnap(p); if (!to) { flash(ui.drawMold === 'top' ? 'Click along a wall to draw a top.' : 'Click along a wall to draw molding.'); return; }
  const fr = ui.moldFrom;
  if (fr && fr.wall === to.wall && fr.side === to.side && Math.abs(to.a - fr.a) > 0.25) {
    const w = wall(to.wall);
    const off = r3(Math.min(fr.a, to.a)), len = r3(Math.abs(to.a - fr.a));
    // Draw Tops makes a top placed by hand, sitting on the base cabinets of that wall when there are any.
    if (ui.drawMold === 'top') mutate(() => S.genTops.push({ id: uid('gt'), name: 'Top ' + (S.genTops.length + 1), wall: to.wall, side: to.side, off, len, ...topDefaults(w, to.side, off, off + len) }));
    else mutate(() => S.genMolds.push({ id: uid('gm'), wall: to.wall, side: to.side, off, len, ...moldDefaults(w, to.side, off, off + len), ...(typeof moldDrawReturns === 'function' ? moldDrawReturns(to.wall, to.side, off, off + len) : {}) }));
  }
  ui.moldFrom = to; renderRoom();
}
function fitView() {
  const pts = [];
  S.walls.forEach(w => pts.push({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }));
  S.cabinets.forEach(c => { const p = cabPoly(c); if (p) pts.push(...p); });
  const sz = planSize(); if (!sz.w) return;
  if (!pts.length) { ui.view = { x: -24, y: -24, w: 240, h: 0 }; renderPlan(); return; }
  let x0 = Math.min(...pts.map(p => p.x)), x1 = Math.max(...pts.map(p => p.x)), y0 = Math.min(...pts.map(p => p.y)), y1 = Math.max(...pts.map(p => p.y));
  const pad = 30; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const ar = sz.h / sz.w; let w = x1 - x0; const h = y1 - y0;
  if (h / w > ar) w = h / ar;
  ui.view = { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - (w * ar) / 2, w, h: w * ar };
  renderPlan();
}
function zoomAt(f, wx, wy) {
  const v = ui.view; if (wx === undefined) { wx = v.x + v.w / 2; wy = v.y + v.h / 2; }
  const nw = Math.max(20, Math.min(4000, v.w * f)), k = nw / v.w;
  v.x = wx - (wx - v.x) * k; v.y = wy - (wy - v.y) * k; v.w = nw; planViewMove();
}
function hitCabs(p) {
  const order = [...S.cabinets].sort((a, b) => (b.cat === 'Wall') - (a.cat === 'Wall'));
  return order.filter(c => { const poly = cabPoly(c); return poly && inPoly(p, poly); }).map(c => c.id);
}
function hitWall(p) {
  let best = null, bd = Infinity;
  S.walls.forEach(w => {
    const r = segDist(p, w); if (r.d < w.thick / 2 + 6 * ui.px && r.d < bd) { bd = r.d; best = w.id; }
    if (!best && capsOf(w).some(cp => inPoly(p, capPoly(w, cp)))) best = w.id;
  });
  return best;
}
function hitHandle(p) {
  if (!ui.sel || ui.sel.type !== 'wall') return null;
  const w = wall(ui.sel.id); if (!w) return null;
  if (Math.hypot(p.x - w.x1, p.y - w.y1) < 10 * ui.px) return { w, end: 1 };
  if (Math.hypot(p.x - w.x2, p.y - w.y2) < 10 * ui.px) return { w, end: 2 };
  return null;
}
function renderHint() {
  const h = $('#hint'); if (!h) return;
  // 0.63.85: the Measure tool shows its own hint (dimtool.js).
  if (typeof mdOn === 'function' && mdOn()) { h.hidden = true; h._html = null; return; }
  h.classList.remove('idle');
  // Phones and tablets get touch wording and a Stop button, since there is no Esc key or right-click,
  // and a Length box (which brings up the keyboard) with arrow buttons in place of typing a length.
  if ((typeof isPhone === 'function' && isPhone()) || matchMedia('(pointer: coarse)').matches) {
    h.classList.add('touchbar');
    // It sits on whichever drawing is showing: plan, elevation or 3D.
    const pane = document.getElementById(ui.viewMode === 'elev' ? 'elev-card' : ui.viewMode === '3d' ? 'room3d-card' : 'plan-card');
    if (pane && h.parentNode !== pane) pane.appendChild(h);
    const b = (act, label, cls = '', id = '') => `<button class="btn${cls}" data-act="${act}"${id ? ` data-id="${id}"` : ''}>${label}</button>`;
    const stop = b('place-stop', 'Done', ' primary'), what = ui.placing && (String(ui.placing).startsWith('shape:') ? shapeLibItem(ui.placing.slice(6)) : String(ui.placing).startsWith('fixt:') ? fixtPreset(ui.placing.slice(5)) : libItem(ui.placing));
    const arrows = [['0', '→', 'right'], ['270', '↑', 'up'], ['180', '←', 'left'], ['90', '↓', 'down']].map(([d, a, t]) => `<button class="btn wdir" data-act="wall-dir" data-id="${d}" aria-label="Wall going ${t}" title="Wall going ${t}">${a}</button>`).join('');
    const lenBox = `<span class="hintlen"><input id="walllen" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="Length" aria-label="Wall length"> ${arrows}</span>`;
    const multi = typeof multiIds === 'function' ? multiIds() : [], sel = ui.sel, c = sel && sel.type === 'cab' && cab(sel.id);
    const selName = !sel ? '' : sel.type === 'cab' ? (c ? `${LBL[c.id] || ''} ${c.name}` : '') : sel.type === 'wall' ? (wall(sel.id) ? wallName(wall(sel.id)) : '') : sel.type === 'shape' ? ((shapeById(sel.id) || {}).name || 'Shape') : sel.type === 'fixt' ? (fixtById(sel.id) ? fixtName(fixtById(sel.id)) : '') : '';
    const none = b('sel-none', '✕', ' ghost', '');
    let html = '';
    // 0.64.665 (Ayden 2026-12-22, iPad: "i want a button that says stop drawing right next to the delete wall button"):
    // drawing walls ends with Stop drawing, and a picked wall shows Delete wall beside it.
    const wSel = sel && sel.type === 'wall' && wall(sel.id);
    if (ui.drawWalls) html = `<span class="tb-msg">${ui.drawing ? 'Tap the next corner, draw with the Pencil, or type a length and tap an arrow.' : 'Tap to start a wall, or draw the walls with the Pencil.'}</span>${ui.drawing ? lenBox : ''}${wSel ? b('wall-del', `${icon('trash')}Delete wall`, ' danger', sel.id) : ''}${b('walls-stop', 'Stop drawing', ' primary')}`;
    else if (what) html = `<span class="tb-msg">Placing <b>${esc(what.name)}</b>. Tap near a wall.</span>${stop}`;
    else if (ui.topEdit && cab(ui.topEdit)) html = `<span class="tb-msg">Editing the top of <b>${esc(LBL[ui.topEdit] || '')}</b>. Drag a point, hold a point for more.</span>${stop}`;
    else if (ui.drawMold) html = `<span class="tb-msg">${ui.moldFrom ? `Tap where the ${ui.drawMold === 'top' ? 'top' : 'run'} ends.` : `Tap a wall where the ${ui.drawMold === 'top' ? 'top' : 'molding'} starts.`}</span>${stop}`;
    else if (ui.placeLight) html = `<span class="tb-msg">${ui.placeLight === 'strip' ? 'Tap each cabinet that gets an LED strip.' : 'Tap where each ceiling light goes.'}</span>${stop}`;
    else if (multi.length > 1) html = `<span class="tb-msg"><b>${multi.length} cabinets</b></span>${b('sel-del', `${icon('trash')}Delete ${multi.length}`, ' danger')}${none}`;
    else if (selName) html = `<span class="tb-msg"><b>${esc(selName)}</b></span>${c ? b('ed-open', `${icon('edit')}Edit`, '', c.id) : ''}${b('sel-del', `${icon('trash')}${wSel ? 'Delete wall' : 'Delete'}`, ' danger')}${none}`;
    // Rebuilt only when it changes, so the Length box keeps its keyboard and what is typed while the plan redraws.
    if (h._html !== html) { h.innerHTML = html; h._html = html; }
    h.hidden = !html; h.classList.toggle('idle', !html);
    return;
  }
  h.classList.remove('touchbar'); h.hidden = false;
  { const pc = document.getElementById('plan-card'); if (pc && h.parentNode !== pc) pc.appendChild(h); }
  if (ui.viewMode !== 'plan') return;
  h._html = null;
  if (ui.topEdit && cab(ui.topEdit)) { h.innerHTML = `Editing the top shape of <b>${esc(LBL[ui.topEdit] || '')}</b>. Drag a point, click a + to add one, <b>right-click</b> a point or an edge for more. <b>Esc</b> or <button class="btn sm" data-act="te-done">Done</button>`; return; }
  if (ui.placeLight === 'strip') { h.innerHTML = 'Click each cabinet that gets an LED strip; click again to take it off. <b>Right-click</b> or <b>Esc</b> to stop.'; return; }
  if (ui.placeLight) { h.innerHTML = 'Click where each ceiling light goes. <b>Right-click</b> or <b>Esc</b> to stop.'; return; }
  if (ui.drawMold) { h.innerHTML = ui.moldFrom ? `Click where the ${ui.drawMold === 'top' ? 'top' : 'run'} ends. Keep clicking to add more. <b>Right-click</b> or <b>Esc</b> ends this ${ui.drawMold === 'top' ? 'top' : 'run'}.` : `Click on a wall face where the ${ui.drawMold === 'top' ? 'top' : 'molding'} starts. <b>Right-click</b> or <b>Esc</b> to stop drawing.`; return; }
  if (ui.drawWalls) {
    if (!ui.drawing) h.innerHTML = 'Click to start a wall, or hold and sketch the walls with the mouse or Pencil (corners come out square). The line is the middle of the wall; the thickness splits both sides. To attach, start on a wall end\'s <b style="color:#2563eb">blue center dot</b> (picked first, seamless) or a corner ring, <b style="color:#16a34a">green on the room side</b>, <b style="color:#ea580c">orange on the back</b> (the line is that face), or on the side of a wall. Cabinet, filler and panel corners (small squares) and sides snap too: a wall drawn along a cabinet\'s side sits flat against it.';
    else h.innerHTML = `Type a length and press <b>Enter</b>, click, or hold and sketch the next walls. Click the first corner to close the room. <b>Shift</b> for any angle. <b>Right-click</b> or <b>Esc</b> to stop.`;
  } else if (ui.placing && String(ui.placing).startsWith('fixt:')) {
    const l = fixtPreset(ui.placing.slice(5));
    h.innerHTML = l ? `Placing <b>${esc(l.name)}</b>. Click near a wall${l.kind === 'sink' ? ' or on a base cabinet' : ''}. Hold <b>Shift</b> to place more. <b>Right-click</b> or <b>Esc</b> to stop.` : '';
  } else if (ui.placing && String(ui.placing).startsWith('shape:')) {
    const l = shapeLibItem(ui.placing.slice(6));
    h.innerHTML = l ? `Placing <b>${esc(l.name)}</b>. Click near a wall. Hold <b>Shift</b> to place more. <b>Right-click</b> or <b>Esc</b> to stop.` : '';
  } else if (ui.placing) {
    const l = libItem(ui.placing);
    h.innerHTML = l ? `Placing <b>${esc(l.name)}</b>. Move near a wall and click. Hold <b>Shift</b> to place more. <b>Right-click</b> or <b>Esc</b> to stop.` : '';
  } else if (ui.sel && ui.sel.type === 'wall') h.innerHTML = 'Drag the wall to slide it; walls joined to it follow. Drag an orange end to change the length, or <b>Shift</b>-drag it to move the corner freely.';
  else { h.innerHTML = 'Drag cabinets from the left onto a wall. Drag a cabinet to slide it. Click a wall to move or resize it. Drag empty space to pan, scroll to zoom.'; h.classList.add('idle'); }
}
// Snapshot of wall ends and cabinet offsets, so a drag can be redone from the start on every move.
/* 0.64.665 (Ayden 2026-12-22, iPad: "when deleting walls sometimes it randomly cuts other walls short or makes them way
   longer"): a tap that picks a wall also starts dragging it, and the drag went live after 4 px. A fingertip rolls more
   than that on a tap, so picking a wall slid it a grid step or more and stretched or shortened the walls joined to it
   (moveWall carries them). Under the wall it barely showed; deleting the wall then showed the walls beside it too long or
   too short. A press now has to move as far as the pointer is rough before any drag on the plan starts: a finger 14 px,
   the Pencil 8 px, a mouse 4 px as before. Covers every plan drag (walls, wall ends, cabinets, windows, shapes...). */
const DRAG_START_PX = { touch: 14, pen: 8 };
const dragStartPx = kind => DRAG_START_PX[kind] || 4;
// A drag stopped part way (a second finger came down to pinch): everything goes back to where it was at the press.
function dragCancel(d) {
  if (!d || !d.live) return;
  if (d.st) restoreWallState(d.st);
  else if (d.snap) { const keepRoom = S.roomId; jobRev++; S = attachRoom(JSON.parse(d.snap)); if (S.rooms.some(r => r.id === keepRoom)) S.roomId = keepRoom; fixSel(); }
  render();
}
function wallSnapState() { return { walls: S.walls.map(w => ({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 })), offs: S.cabinets.map(c => c.off) }; }
function restoreWallState(st) { S.walls.forEach((w, i) => Object.assign(w, st.walls[i])); S.cabinets.forEach((c, i) => { c.off = st.offs[i]; }); }
let lastDown = null;
// Second left press within 400 ms and a few pixels of the first.
function isDouble(e) {
  if (e.button !== 0) return false;
  // Fingers land less precisely than a mouse, so a double tap gets more room.
  const touch = e.pointerType === 'touch', now = performance.now(), l = lastDown;
  const hit = l && now - l.t < (touch ? 450 : 400) && Math.hypot(e.clientX - l.x, e.clientY - l.y) < (touch ? 24 : 6);
  lastDown = hit ? null : { t: now, x: e.clientX, y: e.clientY };
  return !!hit;
}
/* ---------- Resize arrows on the selected cabinet ---------- */
// Arrow size in screen pixels: bigger on touch screens so a finger can grab one.
const rzR = () => (matchMedia('(pointer: coarse)').matches ? 14 : 9);
// A round handle at (x, y) with a two-way arrow along (dx, dy); k is view units per screen pixel.
function rzHandle(key, x, y, dx, dy, k, title) {
  const r = rzR() * k, a = r * 0.55, h = r * 0.32, nx = -dy, ny = dx;
  const head = s => { const ex = x + dx * a * s, ey = y + dy * a * s; return `M${r3(ex - dx * h * s + nx * h)} ${r3(ey - dy * h * s + ny * h)}L${r3(ex)} ${r3(ey)}L${r3(ex - dx * h * s - nx * h)} ${r3(ey - dy * h * s - ny * h)}`; };
  return `<g class="rz" data-rz="${key}"><title>${title}</title><circle cx="${r3(x)}" cy="${r3(y)}" r="${r3(r)}"/><path class="nss" d="M${r3(x - dx * a)} ${r3(y - dy * a)}L${r3(x + dx * a)} ${r3(y + dy * a)}${head(1)}${head(-1)}"/></g>`;
}
const rzShow = () => ui.sel && ui.sel.type === 'cab' && !ui.drawWalls && !ui.placing && cab(ui.sel.id);
// Plan: arrows on both ends (width) and on the front (depth).
function resizeHandlesPlan() {
  const c = rzShow(); if (!c || !wall(c.wall)) return '';
  const w = wall(c.wall), g = wg(w), k = ui.px, o = rzR() * k * 1.25, n = { x: g.n.x * c.side, y: g.n.y * c.side };
  const at = (a, b) => cabPt(c, a, b);
  const pS = at(-o, c.d / 2), pE = at(c.w + o, c.d / 2), pD = at(c.w / 2, c.d + o);
  return rzHandle('S', pS.x, pS.y, -g.u.x, -g.u.y, k, 'Drag to change the width') + rzHandle('E', pE.x, pE.y, g.u.x, g.u.y, k, 'Drag to change the width') + rzHandle('D', pD.x, pD.y, n.x, n.y, k, 'Drag to change the depth');
}
// Elevation: arrows on both sides (width), on top (height) and on the bottom (0.63.87, Ayden 2026-11-26: "no button to
// scale down"): the bottom arrow moves the bottom edge and keeps the top where it is.
function resizeHandlesElev(c, ex, L) {
  const k = ui.elevPx || 1, o = rzR() * k * 1.25, by = -c.elev, side = elevSide(wall(c.wall));
  return rzHandle(side === 1 ? 'S' : 'E', ex - o, by - c.h / 2, -1, 0, k, 'Drag to change the width') + rzHandle(side === 1 ? 'E' : 'S', ex + c.w + o, by - c.h / 2, 1, 0, k, 'Drag to change the width')
    + rzHandle('H', ex + c.w / 2, by - c.h - o, 0, -1, k, 'Drag to change the height')
    + rzHandle('B', ex + c.w / 2, by + o, 0, 1, k, 'Drag to move the bottom (the top stays put)');
}
// 0.63.87 (Ayden 2026-11-26: "handels dont move correctly"): an arrow sits a little outside the edge it moves, and the
// edge used to jump to the mouse on the first move, so the arrow slid away from under the pointer. The gap between
// where the arrow was grabbed and its edge is kept for the whole drag, so the arrow stays under the mouse.
function rzGrab(c, key, t, z) {
  return { S: t - c.off, E: t - (c.off + c.w), H: z - (c.elev + c.h), B: z - c.elev, D: z - c.d }[key] || 0;
}
// Bottom drag: the bottom (height off the floor) of a cabinet beside it, the top of any cabinet on the wall, or the floor,
// when the drag is close to it.
function rzBottomSnap(c, v) {
  const tol = Math.max(0.75, 12 * (ui.elevPx || 0.1));
  let best = null;
  const take = (val, why, gap) => { const dd = Math.abs(val - v); if (val >= 0 && dd <= tol && (!best || dd < best.dd - 0.01 || (Math.abs(dd - best.dd) <= 0.01 && gap < best.gap))) best = { v: val, dd, gap, why }; };
  take(0, 'on the floor', 0);
  S.cabinets.forEach(o => {
    if (o.id === c.id || o.wall !== c.wall || o.side !== c.side) return;
    const gap = Math.max(o.off - (c.off + c.w), c.off - (o.off + o.w), 0), lbl = `${LBL[o.id] || ''} ${o.name}`.trim();
    if (o.elev > 0) take(o.elev, `bottom lined up with ${lbl}`, gap);
    take(o.elev + o.h, `sits on ${lbl}`, gap);
  });
  return best;
}
// Move the bottom edge to v (inches off the floor); the top stays. Never blocked by what is below (RULE: allow it, flag it).
function rzBottom(c, v, step) {
  const top = c.elev + c.h;
  v = Math.min(Math.max(0, Math.round(v / step) * step), top - 6);
  c.elev = r3(v); c.h = r3(top - v);
}
// Try a new size (and spot along the wall).
// 0.63.66 (Ayden 2026-11-25: "cant extend the corner cabinet to match the others even though i need to"): a size is never
// blocked by what is in the way (RULE: allow it, flag it). The drag stops for a moment where the cabinet first meets
// something (that edge snaps), and pulling on past it keeps going; any overlap then shows red and is listed before Print/CNC.
// Only the wall's own length still limits the width, so the cabinet can't leave its wall.
function rzApply(c, key, v, step) {
  const field = { S: 'w', E: 'w', D: 'd', H: 'h' }[key], end = c.off + c.w, cur = c[field], L = wg(wall(c.wall)).L;
  v = Math.max(6, Math.round(v / step) * step);
  if (key === 'S') v = Math.min(v, end); else if (key === 'E') v = Math.min(v, L - c.off);
  const fits = val => {
    const was = { off: c.off, w: c.w, d: c.d, h: c.h };
    c[field] = val; if (key === 'S') c.off = end - val;
    const off = findFree(c, c.wall, c.side, c.off, c.id), ok = off !== null && Math.abs(off - c.off) < 0.01;
    Object.assign(c, was); return ok;
  };
  const set = val => { c[field] = r3(val); if (key === 'S') c.off = r3(end - val); };
  // Shrinking, or growing into open space: as asked.
  if (v <= cur || fits(v)) { set(v); return; }
  // The size where it first touches something, stepping out from where it is.
  let stop = cur;
  for (let i = 0, x = cur + step; i < 400 && x <= v + 0.001 && fits(r3(x)); i++, x += step) stop = r3(x);
  // Pulled only a little past that edge: stay on it. Further: go where the mouse is.
  const hold = Math.max(1, 14 * (ui.px || 0.1));
  set(v - stop <= hold ? stop : v);
}
// Depth drag: the nearest depth of the cabinets beside it on the same wall (same height band), when the drag is close to it.
function rzDepthSnap(c, v) {
  const tol = Math.max(0.75, 12 * (ui.px || 0.1)), top = c.elev + c.h;
  let best = null;
  S.cabinets.forEach(o => {
    if (o.id === c.id || o.wall !== c.wall || o.side !== c.side || o.elev >= top || o.elev + o.h <= c.elev) return;
    const gap = Math.max(o.off - (c.off + c.w), c.off - (o.off + o.w), 0), dd = Math.abs(o.d - v);
    if (dd <= tol && (!best || gap < best.gap || (gap === best.gap && dd < best.dd))) best = { d: o.d, gap, dd, lbl: `${LBL[o.id] || ''} ${o.name}`.trim() };
  });
  return best;
}
// Height drag: the height of a cabinet beside it, or the top of any cabinet on the wall, when the drag is close to it.
function rzHeightSnap(c, v) {
  const tol = Math.max(0.75, 12 * (ui.elevPx || 0.1)), top = c.elev + c.h;
  let best = null;
  const take = (val, why, gap) => { const dd = Math.abs(val - v); if (val > 0 && dd <= tol && (!best || dd < best.dd - 0.01 || (Math.abs(dd - best.dd) <= 0.01 && gap < best.gap))) best = { v: val, dd, gap, why }; };
  S.cabinets.forEach(o => {
    if (o.id === c.id || o.wall !== c.wall || o.side !== c.side) return;
    const gap = Math.max(o.off - (c.off + c.w), c.off - (o.off + o.w), 0), lbl = `${LBL[o.id] || ''} ${o.name}`.trim();
    if (o.elev < top && o.elev + o.h > c.elev) take(o.h, `same as ${lbl}`, gap);
    take(o.elev + o.h - c.elev, `top lined up with ${lbl}`, gap);
  });
  return best;
}
// End of an arrow drag: typed formulas on that size give way to the dragged size, and it goes on the undo list.
function rzFinish(d) {
  if (!d.live) return;
  const f = { S: 'w', E: 'w', D: 'd', H: 'h', B: 'h' }[d.key];
  if (typeof setFormula === 'function') { setFormula('cab:' + d.id, f, null); if (d.key === 'B') setFormula('cab:' + d.id, 'elev', null); }
  undoStack.push(d.snap); redoStack = []; save(); render();
}
function initPlan() {
  const plan = $('#plan');
  plan.addEventListener('contextmenu', e => e.preventDefault());
  // Two fingers on a phone or tablet pinch to zoom and drag to pan. Mouse use is unchanged.
  const touches = new Map(); let pinch = null;
  const pinchAt = () => { const [a, b] = [...touches.values()]; return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  // When one finger of a pinch lifts, the other one carries on as a pan.
  const touchUp = e => {
    touches.delete(e.pointerId);
    if (touches.size >= 2 || !pinch) return;
    pinch = null;
    const [f] = [...touches.values()];
    if (f) { ui.downAt = { x: f.x, y: f.y }; ui.drag = { mode: 'pan', vx: ui.view.x, vy: ui.view.y }; }
  };
  plan.addEventListener('pointerdown', e => {
    if (dnd) return;
    ui.touchDown = e.pointerType === 'touch'; ui.downKind = e.pointerType;
    if (e.pointerType === 'touch') {
      // A first finger starts fresh: a finger whose lift never reached the plan must not turn one-finger drags into a pinch.
      if (e.isPrimary) { touches.clear(); pinch = null; }
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size > 1) {
        try { plan.setPointerCapture(e.pointerId); } catch (_) {}
        // 0.64.665: the first finger's drag is taken back, not kept: a pinch is a zoom, never a move.
        if (ui.drag && ui.drag.live) dragCancel(ui.drag); ui.drag = null;
        lastDown = null;
        const m = pinchAt(); pinch = { ...m, view: { ...ui.view }, world: toWorld({ clientX: m.x, clientY: m.y }) };
        return;
      }
    }
    const p = toWorld(e); ui.mouse = p; ui.shift = e.shiftKey;
    try { plan.setPointerCapture(e.pointerId); } catch (_) {}
    ui.downAt = { x: e.clientX, y: e.clientY }; ui.downW = p;
    // Right-click finishes drawing walls (or stops placing a cabinet).
    if (e.button === 2 && ui.drawWalls) { stopWalls(); return; }
    if (e.button === 2 && ui.drawMold) { moldDrawBack(); return; }
    if (ui.drawMold && e.button === 0) { moldClick(p); return; }
    if (e.button === 2 && ui.placeLight) { stopLightPlace(); return; }
    if (ui.placeLight === 'strip' && e.button === 0) { const h = hitCabs(p); if (h.length) toggleStrip(h[0]); return; }
    if (ui.placeLight && e.button === 0) { placeLightAt(p); return; }
    if (e.button === 2 && ui.placing) { placeMode(null); return; }
    const hr = e.button === 0 && !ui.placing && e.target.closest && e.target.closest('[data-hroom]');
    if (hr) { switchRoom(hr.dataset.hroom); return; }
    const cj = e.button === 0 && !ui.topEdit && e.target.closest && e.target.closest('[data-ctj]');
    if (cj) { ctjShowCtx(cj.dataset.ctj, e.clientX, e.clientY); return; }
    // 0.64.721: the picked island's move handle takes the whole island anywhere (islandmove.js).
    const ig = e.button === 0 && !ui.topEdit && typeof islPicked === 'function' && e.target.closest && e.target.closest('[data-islgrip]');
    if (ig) { const isl = islPicked(); if (isl) { ui.drag = islDragStart(isl, p); return; } }
    const teEl = ui.topEdit && e.target.closest && e.target.closest('[data-te]');
    if (teEl && topEditDown(teEl.dataset.te, e, p)) return;
    if (e.button === 1 || e.button === 2) { ui.drag = { mode: 'pan', vx: ui.view.x, vy: ui.view.y }; return; }
    // Touch: a corner goes down when the finger lifts after a tap, so dragging pans and pinching zooms without adding walls.
    if (ui.drawWalls && e.pointerType === 'touch') { ui.drag = { mode: 'walltap', vx: ui.view.x, vy: ui.view.y }; return; }
    // 0.64.640 (Ayden 2026-12-21: "draw with the stylus or cursor, like draw walls"): a mouse or Pencil press either
    // clicks a corner (lifted without moving, as before) or sketches walls freehand (wallSketch), done on the lift.
    if (ui.drawWalls) { ui.drag = { mode: 'wallpen', pts: [p], live: false }; return; }
    if (ui.placing && String(ui.placing).startsWith('fixt:')) {
      const keep = e.shiftKey ? ui.placing : null;
      if (fixtPlace(ui.placing.slice(5), p)) { ui.placing = keep; renderRoom(); }
      return;
    }
    if (ui.placing && String(ui.placing).startsWith('shape:')) {
      const keep = e.shiftKey ? ui.placing : null;
      if (placeShape(ui.placing.slice(6), p)) { ui.placing = keep; renderRoom(); }
      return;
    }
    if (ui.placing) {
      const l = libItem(ui.placing), g = l && snapToWall(p, l, null, 0, ui.px);
      // Far from every wall (the ghost isn't shown blocked there, there's just no wall): say what to do instead.
      if (!g) { flash(l && !S.walls.some(w => segDist(p, w).d < l.d + 30) ? 'Move closer to a wall' : 'There is no room for that cabinet there.'); return; }
      const keep = e.shiftKey ? ui.placing : null; placeCabinet(ui.placing, g); ui.placing = keep; ui.ghost = null; renderRoom(); return;
    }
    // 0.63.41: with the Tops tab open, a click picks the top under it (over the cabinets) and dragging moves it.
    if (e.button === 0 && typeof ctjTopsMode === 'function' && ctjTopsMode() && !ui.topEdit) {
      const td = ctjDragStart(p, 3 * ui.px);
      if (td) { ui.drag = td; renderPlan(); renderDock(); const row = document.querySelector(`#dock [data-ctrow="${CSS.escape(td.key)}"]`); if (row) row.scrollIntoView({ block: 'nearest' }); return; }
      if (ui.topRun) { ui.topRun = ''; renderDock(); }
    }
    const rz = e.target.closest && e.target.closest('[data-rz]');
    if (rz && rzShow()) {
      const c = cab(ui.sel.id), w = wall(c.wall), g = wg(w), t = segDist(p, w).t, v = ((p.x - w.x1) * g.n.x + (p.y - w.y1) * g.n.y) * c.side - w.thick / 2 - (c.outset || 0);
      ui.drag = { mode: 'resize', key: rz.dataset.rz, id: c.id, grab: rzGrab(c, rz.dataset.rz, t, v), snap: JSON.stringify(S), live: false }; return;
    }
    const hd = hitHandle(p);
    if (hd) { ui.drag = { mode: 'handle', ...hd, snap: JSON.stringify(S), st: wallSnapState(), live: false, ox: hd.end === 1 ? hd.w.x1 : hd.w.x2, oy: hd.end === 1 ? hd.w.y1 : hd.w.y2 }; return; }
    // 0.64.441: a soffit's front edge drags its depth (soffits.js); a click inside one where nothing else is picks it.
    const sfh = e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey && typeof sofHitPlan === 'function' ? sofHitPlan(p, 5 * ui.px) : null;
    if (sfh && sfh.edge) { ui.drag = { mode: 'sofd', id: sfh.s.id, d0: +sfh.s.d, live: false }; return; } // picked on release: the panel opening would move the plan under the drag
    // 0.64.553: a ceiling beam (beams.js): the picked one drags even over cabinets; another is picked where nothing else is (below).
    const bmh = e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey && typeof beamHitPlan === 'function' ? beamHitPlan(p) : null;
    if (bmh && bmh.id === ui.beamPick) { ui.drag = beamDragStart(bmh, p); return; }
    const hits = hitCabs(p), sh = hitShapes(p), fx = fixtHit(p), dbl = hits.length || sh.length ? isDouble(e) : false;
    // 0.63.80: a countertop is picked where no cabinet is under it, or once it is picked (then dragging moves it).
    if (e.button === 0 && !ui.topEdit && !e.shiftKey && !e.ctrlKey && !e.metaKey && typeof topPlanDown === 'function' && !fx.length && !sh.length && topPlanDown(p, hits)) return;
    // Appliances, doors and windows: a sink over a cabinet is picked by clicking again once the cabinet is selected.
    const fxSel = ui.sel && ui.sel.type === 'fixt' && fx.includes(ui.sel.id);
    // 0.64.280 (Ayden 2026-12-07: "hoods dont act like wall cabinets on the plan and ranges overtake them"): an upper or
    // hood picked over a range (or any floor appliance under it) keeps the press, so dragging it moves the upper, not the
    // range. A sink in a base is still picked by clicking again; a plain click on the upper picks what is under it.
    const selC = ui.sel && ui.sel.type === 'cab' && hits.includes(ui.sel.id) ? cab(ui.sel.id) : null;
    const fxBelow = selC ? fx.filter(id => { const f = fixtById(id); return f && !fixtSink(f) && !fixtHole(f) && (selC.elev || 0) >= (f.elev || 0) + f.h - 0.5; }) : [];
    if (fxBelow.length && !fxSel && !(fx.length && typeof softNear === 'function' && softNear(fixtById(fx[0]), p))) {
      const r = segDist(p, wall(selC.wall));
      ui.drag = { mode: 'cab', id: selC.id, snap: JSON.stringify(S), was: true, hits, fxBelow, delta: r.t - (selC.off + selC.w / 2), wall: selC.wall, live: false };
      return;
    }
    // 0.64.251: a curtain or blind wins over the cabinet under it; a double-click opens or closes it.
    const fxCu = fx.length && typeof softNear === 'function' && softNear(fixtById(fx[0]), p);
    if (fx.length && (!hits.length || fxSel || fxCu || (ui.sel && ui.sel.type === 'cab' && hits.includes(ui.sel.id)))) {
      const id = fxSel ? ui.sel.id : fx[0], f = fixtById(id);
      if ((f.kind === 'curtain' || (typeof winCover === 'function' && winCover(f))) && (hits.length || sh.length ? dbl : isDouble(e)) && softToggle(f)) return;
      select({ type: 'fixt', id }); ui.elevWall = f.wall; const r = segDist(p, wall(f.wall));
      ui.drag = { mode: 'fixt', id, snap: JSON.stringify(S), live: false, grab: r.t - f.off };
      return;
    }
    // A shape over cabinets (like a top) is picked by clicking again once the cabinet under it is selected.
    const shSel = ui.sel && ui.sel.type === 'shape' && sh.includes(ui.sel.id);
    if (sh.length && (!hits.length || shSel || (ui.sel && ui.sel.type === 'cab' && hits.includes(ui.sel.id)))) {
      const id = shSel ? ui.sel.id : sh[0], s = shapeById(id);
      if (dbl) { editShape(id); return; }
      select({ type: 'shape', id }); const r = segDist(p, wall(s.wall));
      ui.drag = { mode: 'shape', id, snap: JSON.stringify(S), live: false, grab: r.t - s.off, side: s.side, W: shapeBox(s.pts).w };
      return;
    }
    // The plan redraws on the first click, so the browser's dblclick never arrives: count two quick clicks here.
    // Shift or Ctrl click adds a cabinet to the selection or takes it out; Shift-drag on an empty spot draws a box.
    if (hits.length && (e.shiftKey || e.ctrlKey || e.metaKey)) { toggleMulti(hits[0]); return; }
    // 0.63.21: Shift or Ctrl click on a wall picks several walls to change together.
    if (!hits.length && (e.shiftKey || e.ctrlKey || e.metaKey)) { const wh = hitWall(p); if (wh) { toggleMultiW(wh); return; } }
    if (!hits.length && (e.shiftKey || e.ctrlKey || e.metaKey) && e.pointerType !== 'touch') { ui.drag = { mode: 'box', p0: p, add: e.ctrlKey || e.metaKey || multiIds().length > 0 }; return; }
    if (hits.length && dbl) { openQuick(ui.sel && hits.includes(ui.sel.id) ? ui.sel.id : hits[0]); return; }
    // 0.64.721: Alt-drag on a cabinet of an island moves the whole island.
    if (hits.length && e.altKey && typeof islandOfCab === 'function') { const c = cab(hits[0]), isl = islandOfCab(c); if (isl) { select({ type: 'cab', id: c.id }); ui.drag = islDragStart(isl, p); return; } }
    if (hits.length) {
      const was = ui.sel && ui.sel.type === 'cab' && hits.includes(ui.sel.id);
      const id = was ? ui.sel.id : hits[0], c = cab(id);
      const r = segDist(p, wall(c.wall));
      // 0.64.429: pressing one of several picked cabinets keeps them picked, so dragging moves the group along its wall
      // (groupmove.js); a click without dragging picks just that one, as before.
      const grp = inMulti(id) && isGroupMove(c);
      select({ type: 'cab', id }, grp);
      ui.drag = { mode: 'cab', id, snap: JSON.stringify(S), was, hits, delta: r.t - (c.off + c.w / 2), wall: c.wall, live: false, grp };
      return;
    }
    if (bmh && !fx.length && !sh.length) { ui.drag = beamDragStart(bmh, p); return; } // picked on release, like a soffit
    if (sfh && !fx.length && !sh.length) { sofPick(sfh.s.id); return; }
    const wh = hitWall(p);
    // 0.64.362: where on the wall it was clicked, so Add window/door from the wall's panel lands there.
    if (wh) { const rr = segDist(p, wall(wh)); ui.wallPickAt = { wid: wh, a: r3(Math.max(0, Math.min(rr.g.L, rr.t))) }; }
    if (wh) {
      select({ type: 'wall', id: wh }); ui.elevWall = wh; renderRoom();
      // 0.64.721: an island line drags the whole island anywhere, not only straight out from itself.
      const isl = typeof islandOf === 'function' && islandOf(wall(wh));
      ui.drag = isl ? islDragStart(isl, p) : { mode: 'wall', w: wall(wh), p0: p, snap: JSON.stringify(S), st: wallSnapState(), live: false }; return;
    }
    // 0.64.429 (Ayden 2026-12-15: "i want a lasso or select box to be on hold left click and drag so i can easily group
    // cabinets"): a mouse press on empty floor draws a pick box (a click without dragging still picks nothing). The middle
    // or right button pans, as does a finger on a touch screen.
    if (e.button === 0 && e.pointerType !== 'touch') { ui.drag = { mode: 'box', p0: p, add: false, clear: true }; return; }
    if (ui.sel) select(null);
    ui.drag = { mode: 'pan', vx: ui.view.x, vy: ui.view.y };
  });
  plan.addEventListener('pointermove', e => {
    if (dnd) return;
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch) {
      if (touches.size < 2) return;
      const m = pinchAt(), sz = planSize(), v = ui.view;
      v.w = Math.max(20, Math.min(4000, pinch.view.w * pinch.d / m.d)); v.h = v.w * sz.h / sz.w;
      v.x = pinch.world.x - (m.x - sz.left) / sz.w * v.w; v.y = pinch.world.y - (m.y - sz.top) / sz.h * v.h;
      planViewMove(); return;
    }
    /* 0.64.665: picking a wall or cabinet opens its panel, which can move or zoom the plan under the finger (on the iPad
       the side panel opens over it). A drag measured from where the press was in the old plan jumped: one tap on a wall
       slid it 55" and stretched the walls joined to it. A drag that moves things is measured from the press as the plan
       is drawn now, so it moves only as far as the pointer does. */
    let p = toWorld(e);
    if (ui.drag && ui.drag.snap && ui.downW && ui.downAt) { const q = toWorld({ clientX: ui.downAt.x, clientY: ui.downAt.y }); p = { x: p.x - (q.x - ui.downW.x), y: p.y - (q.y - ui.downW.y) }; }
    ui.mouse = p; ui.shift = e.shiftKey;
    const d = ui.drag, moved = () => Math.hypot(e.clientX - ui.downAt.x, e.clientY - ui.downAt.y) >= dragStartPx(ui.downKind);
    if (d && d.mode === 'topnode') { if (!d.live && !moved()) return; d.live = true; topEditMove(d, p, e.shiftKey); renderPlan(); return; }
    if (d && d.mode === 'resize') {
      if (!d.live && !moved()) return;
      d.live = true; const c = cab(d.id), w = c && wall(c.wall); if (!w) return;
      const r = segDist(p, w), g = r.g, step = e.shiftKey ? 0.0625 : 0.5, t = r.t - (d.grab || 0);
      if (d.key === 'E') rzApply(c, 'E', t - c.off, step);
      else if (d.key === 'S') rzApply(c, 'S', c.off + c.w - t, step);
      else {
        let v = ((p.x - w.x1) * g.n.x + (p.y - w.y1) * g.n.y) * c.side - w.thick / 2 - (c.outset || 0) - (d.grab || 0);
        const near = !e.shiftKey && rzDepthSnap(c, v); if (near) v = near.d;
        rzApply(c, 'D', v, near ? 0.0625 : step);
        if (near && Math.abs(c.d - near.d) < 0.001) { renderPlan(); renderElev(); $('#hint').textContent = `Depth ${fmtLen(c.d)}, lined up with ${near.lbl}`; return; }
      }
      renderPlan(); renderElev(); return;
    }
    if (d && d.mode === 'walltap' && moved()) d.mode = 'pan';
    if (d && d.mode === 'wallpen') {
      if (!d.live && Math.hypot(e.clientX - ui.downAt.x, e.clientY - ui.downAt.y) < 6) { renderPlan(); return; }
      d.live = true; const q = d.pts[d.pts.length - 1];
      if (Math.hypot(p.x - q.x, p.y - q.y) > 1.5 * ui.px) d.pts.push(p);
      ui.sketch = d.pts; renderPlan(); return;
    }
    if (d && d.mode === 'pan') {
      const sz = planSize(); ui.view.x = d.vx - (e.clientX - ui.downAt.x) * ui.view.w / sz.w; ui.view.y = d.vy - (e.clientY - ui.downAt.y) * ui.view.h / sz.h;
      planViewMove(); return;
    }
    if (d && d.mode === 'handle') {
      if (!d.live && !moved()) return;
      d.live = true; restoreWallState(d.st);
      const w = d.w, g = wg(w), ly = lay(), gr = ly.grid > 0 ? ly.grid : 1;
      ui.guides = null;
      if (e.shiftKey) {
        // Free corner: every wall that meets here follows the point.
        const sp = wallSnap(p, { x: d.ox, y: d.oy });
        S.walls.forEach(k => {
          if (k !== w && typeof wallsApart === 'function' && wallsApart(w, k)) return;
          if (samePt(k.x1, k.y1, { x: d.ox, y: d.oy })) { k.x1 = sp.x; k.y1 = sp.y; }
          if (samePt(k.x2, k.y2, { x: d.ox, y: d.oy })) { k.x2 = sp.x; k.y2 = sp.y; }
        });
      } else {
        // Along the wall: the length changes and walls joined at this end slide with it.
        const fx = d.end === 1 ? w.x2 : w.x1, fy = d.end === 1 ? w.y2 : w.y1, dir = d.end === 1 ? -1 : 1;
        let L = Math.max(gr, Math.round(((p.x - fx) * g.u.x + (p.y - fy) * g.u.y) * dir / gr) * gr);
        const sp = wallSnap(p, { x: d.ox, y: d.oy });
        if (sp.at) { const t = ((sp.x - fx) * g.u.x + (sp.y - fy) * g.u.y) * dir; if (t > 1) L = t; }
        const nx = fx + g.u.x * dir * L, ny = fy + g.u.y * dir * L;
        moveWallEnd(w, d.end, { x: nx - d.ox, y: ny - d.oy });
      }
      renderPlan(); renderElev(); renderProps(); return;
    }
    if (d && d.mode === 'wall') {
      if (!d.live && !moved()) return;
      d.live = true; restoreWallState(d.st);
      const w = d.w, g = wg(w), gr = lay().grid > 0 ? lay().grid : 1;
      const t = Math.round(((p.x - d.p0.x) * g.n.x + (p.y - d.p0.y) * g.n.y) / gr) * gr;
      moveWall(w, { x: g.n.x * t, y: g.n.y * t });
      renderPlan(); renderElev(); return;
    }
    if (d && d.mode === 'box') { d.p1 = p; renderPlan(); return; }
    if (d && d.mode === 'isl') {
      if (!d.live && !moved()) return;
      d.live = true; islDragTo(d, p, e.shiftKey); renderPlan(); renderElev(); return;
    }
    if (d && d.mode === 'beam') {
      if (!d.live && !moved()) return;
      d.live = true; beamDragTo(d, p); renderPlan(); renderElev(); return;
    }
    if (d && d.mode === 'sofd') {
      if (!d.live && !moved()) return;
      d.live = true; const s = sofAll().find(q => q.id === d.id); if (!s) return;
      s.d = sofDepthAt(s, p); flash(`Soffit depth ${fmtLen(s.d)}"`); renderPlan(); renderElev(); return;
    }
    if (d && d.mode === 'fixt') {
      if (!d.live && !moved()) return;
      d.live = true; const f = fixtById(d.id); if (!f) return;
      // Floor appliances can move to another wall; doors, windows and sinks slide along their own.
      if (fixtFloor(f)) { const at = fixtSpot(f, { x: p.x - 0, y: p.y }, ui.px); if (at) { const r = segDist(p, wall(at.wall)), off = fixtFree(f, at.wall, at.side, r.t - (at.wall === f.wall ? d.grab : f.w / 2), ui.px); if (off !== null) Object.assign(f, { wall: at.wall, side: at.side, off: r3(off) }); } }
      else { const w = wall(f.wall), r = segDist(p, w), gr = lay().grid > 0 ? lay().grid : 1, off = fixtFree(f, f.wall, f.side, Math.round((r.t - d.grab) / gr) * gr, ui.px); if (off !== null) f.off = r3(off); }
      ui.elevWall = f.wall; renderPlan(); renderElev(); return;
    }
    if (d && d.mode === 'ctmove') {
      if (!d.live && !moved()) return;
      d.live = true; ctjDragMove(d, p, e.shiftKey); renderPlan(); renderElev(); return;
    }
    if (d && d.mode === 'shape') {
      if (!d.live && !moved()) return;
      d.live = true; const s = shapeById(d.id), w = wall(s.wall), r = segDist(p, w), gr = lay().grid > 0 ? lay().grid : 1;
      s.off = Math.max(-d.W, Math.min(r.g.L, Math.round((r.t - d.grab) / gr) * gr));
      renderPlan(); renderElev(); return;
    }
    if (d && d.mode === 'cab' && d.grp) {
      if (!d.live && !moved()) return;
      d.live = true; const c = cab(d.id), w = c && wall(c.wall); if (!w) return;
      const gr = lay().grid > 0 ? lay().grid : 1, t = segDist(p, w).t - d.delta - c.w / 2;
      moveSetBy(c, Math.round(t / gr) * gr - c.off);
      ui.elevWall = c.wall; renderPlan(); renderElev(); return;
    }
    if (d && d.mode === 'cab') {
      if (!d.live && !moved()) return;
      d.live = true; const c = cab(d.id);
      const g = snapToWall(p, c, c.id, 0, ui.px);
      if (g) {
        const g2 = (g.wall === d.wall && snapToWall(p, c, c.id, d.delta, ui.px)) || g;
        c.wall = g2.wall; c.side = g2.side; c.off = g2.off; if (g2.cside && c.corner) c.corner = { ...c.corner, side: g2.cside }; ui.elevWall = c.wall;
      }
      renderPlan(); renderElev(); return;
    }
    if (ui.placing && String(ui.placing).startsWith('fixt:')) { const f = fixtNew(ui.placing.slice(5)), at = f && fixtSpot(f, p, ui.px); ui.fixtGhost = at ? Object.assign(f, at) : null; ui.ghostBlocked = !!f && !at && fixtFloor(f) && S.walls.some(w => segDist(p, w).d < f.d + 30); renderPlan(); return; }
    if (ui.placing) { const l = libItem(ui.placing); ui.ghost = l ? snapToWall(p, l, null, 0, ui.px) : null; ui.ghostBlocked = !!l && !ui.ghost && S.walls.some(w => segDist(p, w).d < l.d + 30); ui.ghostLib = null; renderPlan(); return; }
    if (ui.drawWalls || ui.drawMold || ui.placeLight) renderPlan();
  });
  const end = () => {
    const d = ui.drag; ui.drag = null; ui.guides = null; if (!d) return;
    if (d.mode === 'resize') { rzFinish(d); return; }
    if (d.mode === 'topnode') { if (d.live) { undoStack.push(d.snap); redoStack = []; save(); render(); } return; }
    if (d.mode === 'box') { finishBox(d); return; }
    if (d.mode === 'beam') { beamDragEnd(d); return; }
    if (d.mode === 'sofd') { const s = sofAll().find(q => q.id === d.id); if (s && d.live) { const fd = s.d; s.d = d.d0; mutate(() => { s.d = fd; }); } if (s) sofPick(s.id); return; }
    if (d.mode === 'ctmove') { if (d.live) { undoStack.push(d.snap); redoStack = []; save(); render(); } return; }
    if (d.mode === 'wallpen') {
      ui.sketch = null; if (!ui.drawWalls) { renderPlan(); return; }
      if (d.live) { d.pts.push(ui.mouse); wallSketch(d.pts); return; }
      if (!ui.drawing) { startWallChain(wallSnap(ui.mouse)); renderPlan(); } else commitWallSegment();
      return;
    }
    if (d.mode === 'walltap' && ui.drawWalls) {
      if (!ui.drawing) { startWallChain(wallSnap(ui.mouse)); renderPlan(); }
      else commitWallSegment();
      return;
    }
    if (d.mode === 'cab' && d.live) { const c = cab(d.id); if (c) moveSet(c).forEach(k => { ['L', 'R'].forEach(e => { if (k['fill' + e] === 'on') k['fill' + e] = ''; }); fillerSettle(k); }); }
    if (d.mode === 'cab' && d.grp && !d.live) { select({ type: 'cab', id: d.id }); return; }
    if ((d.mode === 'cab' || d.mode === 'handle' || d.mode === 'wall' || d.mode === 'shape' || d.mode === 'fixt' || d.mode === 'isl') && d.live) { undoStack.push(d.snap); redoStack = []; save(); render(); }
    else if (d.mode === 'cab' && d.was && d.hits.length > 1 && !(d.fxBelow && d.hits.indexOf(d.id) === d.hits.length - 1)) { const i = d.hits.indexOf(d.id); select({ type: 'cab', id: d.hits[(i + 1) % d.hits.length] }); }
    else if (d.mode === 'cab' && d.was && d.fxBelow && d.fxBelow.length) { const f = fixtById(d.fxBelow[0]); select({ type: 'fixt', id: f.id }); ui.elevWall = f.wall; renderRoom(); }
  };
  plan.addEventListener('pointerup', e => { const was = pinch; touchUp(e); if (!was) end(); });
  plan.addEventListener('pointercancel', e => { const was = pinch; touchUp(e); if (!was) end(); });
  // Every finger is off the screen: forget them all, and finish a drag whose lift was lost.
  onAllFingersUp(() => { touches.clear(); pinch = null; if (ui.drag && ui.touchDown) end(); });
  plan.addEventListener('pointerleave', () => { if (ui.placing && !dnd) { ui.ghost = null; ui.fixtGhost = null; ui.ghostBlocked = false; renderPlan(); } });
  // A double tap must not end the walls on a phone; there the Stop button does.
  plan.addEventListener('dblclick', () => { if (ui.drawWalls && !ui.touchDown) stopWalls(); });
  plan.addEventListener('wheel', e => { e.preventDefault(); const p = toWorld(e); zoomAt(e.deltaY > 0 ? 1.15 : 1 / 1.15, p.x, p.y); }, { passive: false });
}

/* ---------- Elevation ---------- */
// Side of a wall the elevation looks at: the one its cabinets are on, else the one facing into the room.
function elevSide(w) {
  if (w.viewSide) return w.viewSide;
  const c = S.cabinets.find(k => k.wall === w.id); if (c) return c.side;
  return roomSideOf(w);
}
// The room side of a wall with nothing on it: the side facing the middle of the room's walls. 0.64.248 (Ayden
// 2026-12-05: "i added two walls onto the floor plan, one works on the right, but the one on the left only appears when
// i look at it from the other direction"): when every wall is in one line (a vanity wall made longer), the middle sits
// on the wall itself, so the side came from the way the wall was drawn and a wall drawn right to left faced out. Then
// the side the room's cabinets stand on decides.
function roomSideOf(w) {
  const g = wg(w), mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2, side = (x, y) => (x - mx) * g.n.x + (y - my) * g.n.y;
  const pts = S.walls.flatMap(k => [[k.x1, k.y1], [k.x2, k.y2]]);
  if (pts.length) { const d = side(pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length); if (Math.abs(d) > 1) return d < 0 ? -1 : 1; }
  const cp = S.cabinets.flatMap(c => { const o = S.walls.find(k => k.id === c.wall); if (!o) return []; const og = wg(o); return [[(o.x1 + o.x2) / 2 + og.n.x * (c.side || 1) * 12, (o.y1 + o.y2) / 2 + og.n.y * (c.side || 1) * 12]]; });
  if (cp.length) { const d = side(cp.reduce((a, p) => a + p[0], 0) / cp.length, cp.reduce((a, p) => a + p[1], 0) / cp.length); if (Math.abs(d) > 1) return d < 0 ? -1 : 1; }
  return 1;
}
const fillFor = (m, cls) => { if (!m) return `class="${cls} nss"`; const tx = texURL(m); return tx ? `class="${cls} nss" style="fill:url(#tx-${m.id})"` : `class="${cls} nss" style="fill:${esc(m.color || '')}"`; };
// The texture patterns live once in the page (texPatterns in morph.js), so redrawing never reloads the pictures.
function texDefs(ids) {
  texPatterns([...new Set(ids)].flatMap(id => { const m = mat(id), tx = texURL(m); return tx ? [['tx-' + m.id, tx, m.texScale || 24], ['txr-' + m.id, tx, m.texScale || 24, 1]] : []; }));
  return '';
}
// 0.64.45 (Ayden 2026-11-30: "have the texture follow the door more, so like the rails and stiles have different directions of
// grain from the inside panel"): rails of a five-piece door drawn over the face with the grain running across, and the
// joints where they meet the stiles (square-cut, or 45° when the door is mitered). m = the front's material.
function frameGrainSVG(ds, lay, fw, fh, m, x, y, cls, stroke) {
  const tx = m && texURL(m), Y = z => y + fh - z;
  return framePolys(ds, lay, fw, fh).map(p => {
    const pts = p.pts.map(([a, z]) => `${r3(x + a)},${r3(Y(z))}`).join(' ');
    const across = p.kind === 'rail' || p.kind === 'midrail';
    return across && tx ? `<polygon class="${cls}" points="${pts}" style="fill:url(#txr-${m.id})${stroke ? ';' + stroke : ''}"/>` : p.kind === 'stile' && !miterFrame(ds) ? '' : `<polygon class="${cls}" points="${pts}" style="fill:none${stroke ? ';' + stroke : ''}"/>`;
  }).join('');
}
// 0.64.55: arched rails over the openings: the shoulders in the frame material (grain across) and the arch as the panel's edge.
function archSVG(ds, lay, fw, fh, m, x, y, cls, line) {
  const Y = z => y + fh - z, P = pts => pts.map(([a, z]) => `${r3(x + a)},${r3(Y(z))}`).join(' '), tx = m && texURL(m);
  // 0.64.280: the rail is one piece (framePolys draws it with the arch cut in), so only the arch's line is drawn here.
  return archGeom(ds, lay, fh).map(g => `<polygon points="${P(g.out)}" style="fill:none;${line}"/>`).join('');
}
// 0.64.75: a bevelled inside edge (Shaker bevel) in elevation: the line where the bevel meets the panel, bevelW in from the
// opening, and the corner miters of the bevel. (fx, fy) is the opening's top-left corner. '' for any other inside edge.
function bevelSVG(ds, fx, fy, fw, fh) {
  const bw = ds && ds.insideProfile === 'bevel' ? Math.min(+ds.bevelW || 0.25, fw / 4, fh / 4) : 0;
  if (!(bw > 0)) return '';
  const R = v => r3(v);
  return `<rect class="ev-raise nss" x="${R(fx + bw)}" y="${R(fy + bw)}" width="${R(fw - 2 * bw)}" height="${R(fh - 2 * bw)}" style="fill:#000;fill-opacity:.04"/>`
    + `<path class="ev-bevel nss" d="M${R(fx)} ${R(fy)}L${R(fx + bw)} ${R(fy + bw)}M${R(fx + fw)} ${R(fy)}L${R(fx + fw - bw)} ${R(fy + bw)}M${R(fx)} ${R(fy + fh)}L${R(fx + bw)} ${R(fy + fh - bw)}M${R(fx + fw)} ${R(fy + fh)}L${R(fx + fw - bw)} ${R(fy + fh - bw)}"/>`;
}
/* 0.64.280: what fills a see-through opening, drawn in 2D. P = the opening's outline in SVG points [[x, y], ...]. Glass gets a
   tint and a glint (frosted: milky, seeded: bubbles, reeded: flutes), mesh and cane a woven grid, open a dark hole. lw = line
   width. Shared by the elevation, the door designer and the job pictures. */
let inlaySvgN = 0;
function inlaySVG(pt, P, lw = 0.12) {
  const pts = P.map(([a, b]) => `${r3(a)},${r3(b)}`).join(' '), xs = P.map(q => q[0]), ys = P.map(q => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0, h = y1 - y0;
  if (pt === 'open') return `<polygon class="ev-openfield nss" points="${pts}"/>`;
  const o = INLAYS[pt] || INLAYS.glass, id = 'inl' + (++inlaySvgN), L = (a, b, c, d, col, op, wd) => `<line x1="${r3(a)}" y1="${r3(b)}" x2="${r3(c)}" y2="${r3(d)}" stroke="${col}" stroke-opacity="${op}" stroke-width="${r3(wd)}"/>`;
  // The texture is one small tile repeated (an SVG pattern), so a wall of mesh doors stays a light drawing.
  let tile = '', tw = 1;
  if (o.grid && o.metal) { tw = 0.7; tile = L(0, 0, tw, tw, '#3c3e3c', 0.6, lw) + L(tw, 0, 0, tw, '#3c3e3c', 0.6, lw); }
  else if (o.grid) { tw = 1.1; tile = L(0, 0, tw, tw, '#7a5c28', 0.5, lw) + L(tw, 0, 0, tw, '#7a5c28', 0.5, lw) + L(tw / 2, 0, tw / 2, tw, '#7a5c28', 0.4, lw) + L(0, tw / 2, tw, tw / 2, '#7a5c28', 0.4, lw); }
  else if (o.flutes) { tw = 0.75; tile = L(tw / 2, -1, tw / 2, tw + 1, '#fff', 0.75, lw * 1.4) + L(tw / 2 + 0.25, -1, tw / 2 + 0.25, tw + 1, '#000', 0.08, lw); }
  else if (o.dots) { tw = 2; tile = [[0.3, 0.4, 0.14], [1.2, 0.2, 0.09], [0.8, 1.1, 0.18], [1.7, 1.5, 0.11], [0.2, 1.6, 0.08]].map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" fill-opacity=".85" stroke="#6d8b88" stroke-opacity=".35" stroke-width="${r3(lw * 0.4)}"/>`).join(''); }
  const pat = tile ? `<pattern id="${id}" patternUnits="userSpaceOnUse" x="${r3(x0)}" y="${r3(y0)}" width="${tw}" height="${tw}">${tile}</pattern><polygon class="nss" points="${pts}" fill="url(#${id})"/>` : '';
  const glint = isGlassPt(pt) && pt !== 'frosted' ? `<path d="M${r3(x0 + w * 0.15)} ${r3(y0 + h * 0.35)}L${r3(x0 + w * 0.45)} ${r3(y0 + h * 0.1)}M${r3(x0 + w * 0.2)} ${r3(y0 + h * 0.5)}L${r3(x0 + w * 0.6)} ${r3(y0 + h * 0.17)}" stroke="#fff" stroke-opacity=".75" stroke-width="${r3(lw * 2)}" stroke-linecap="round"/>` : '';
  return `<polygon class="nss" points="${pts}" style="fill:${o.fill};fill-opacity:${o.grid ? 0.55 : 0.85}"/>${pat}${glint}<polygon class="ev-field nss" points="${pts}"/>`;
}
// An opening's outline in SVG points: its shape (fl.out) or its rectangle. (x, y) = the front's top-left, h its height.
const fieldPtsSVG = (fl, x, y, h) => (fl.out || [[fl.x0, fl.z0], [fl.x1, fl.z0], [fl.x1, fl.z1], [fl.x0, fl.z1]]).map(([a, z]) => [x + a, y + h - z]);
// Face of one front in elevation: frame joints, panels by type, and the panel design. (x, y) is the top-left corner.
function doorFaceSVG(ds, framed, x, y, w, h, fm) {
  const lay = doorLayout(ds, w, h, framed), Y = z => y + h - z;
  let s = '';
  if (framed && fivePieceLook(ds)) s += frameGrainSVG(ds, lay, w, h, fm, x, y, 'ev-frame nss');
  let arch = framed ? archSVG(ds, lay, w, h, fm, x, y, 'ev-front', 'stroke:#000;stroke-opacity:.55;stroke-width:0.12') : '';
  // 0.64.58: a dropped scoop panel shows where its scoop meets the flat, 5/8" in from the opening.
  if (framed && typeof scoopInset === 'function') { const ag = archGeom(ds, lay, h); lay.fields.filter(fl => droppedPanel(ds, fl)).forEach(fl => { const g = ag.find(a => a.fl === fl), out = g ? g.out : [[fl.x0, fl.z0], [fl.x1, fl.z0], [fl.x1, fl.z1], [fl.x0, fl.z1]];
    arch += `<polygon points="${scoopInset(out, 0.625).I.map(([a, z]) => `${r3(x + a)},${r3(Y(z))}`).join(' ')}" style="fill:#000;fill-opacity:.06;stroke:#000;stroke-opacity:.3;stroke-width:0.1"/>`; }); }
  lay.fields.forEach(fl => {
    const fx = x + fl.x0, fy = Y(fl.z1), fw = fl.x1 - fl.x0, fh = fl.z1 - fl.z0;
    if (framed) {
      const FP = fieldPtsSVG(fl, x, y, h), fpts = FP.map(q => q.map(r3).join(',')).join(' ');
      if (isInlay(fl.pt) && typeof layers3d === 'function' && layers3d().glass === false) { s += `<polygon class="ev-inner nss" points="${fpts}" stroke-dasharray="2 2"/>`; return; }
      // 0.64.280: glass of every kind, mesh, cane or open, in the opening's shape; a shaped panel is drawn in its shape.
      if (seeThruPt(fl.pt)) { s += inlaySVG(fl.pt, FP); return; }
      if (fl.out) { s += `<polygon class="ev-field nss" points="${fpts}"/>`; if (!fl.arch) return; }
      else {
      if (fm && texURL(fm) && panelAcross(ds, framed)) s += `<rect class="nss" x="${fx}" y="${fy}" width="${fw}" height="${fh}" style="fill:url(#txr-${fm.id})"/>`;
      s += `<rect class="ev-field nss" x="${fx}" y="${fy}" width="${fw}" height="${fh}"/>`;
      s += bevelSVG(ds, fx, fy, fw, fh);
      }
      const r = Math.min(ds.raiseW, fw / 2 - 0.5, fh / 2 - 0.5);
      if (fl.pt === 'raised' && r > 0.2 && !fl.out) {
        s += `<rect class="ev-raise nss" x="${fx + r}" y="${fy + r}" width="${fw - 2 * r}" height="${fh - 2 * r}"/>`;
        s += `<path class="ev-bevel nss" d="M${fx} ${fy}L${fx + r} ${fy + r}M${fx + fw} ${fy}L${fx + fw - r} ${fy + r}M${fx} ${fy + fh}L${fx + r} ${fy + fh - r}M${fx + fw} ${fy + fh}L${fx + fw - r} ${fy + fh - r}"/>`;
      }
    }
    designLines(ds, fl).forEach(l => {
      if (ds.design === 'xbrace') {
        // The brace as a board clipped to the field: its ends sit flat on the top and bottom of the opening.
        const bw = Math.min(ds.grooveW / Math.sin(Math.atan2(fh, fw)), fw / 2), d = l.x2 > l.x1 ? 1 : -1;
        s += `<polygon class="ev-xbrace nss" points="${x + l.x1},${Y(l.z1)} ${x + l.x1 + d * bw},${Y(l.z1)} ${x + l.x2},${Y(l.z2)} ${x + l.x2 - d * bw},${Y(l.z2)}"/>`;
      }
      else {
        s += `<line class="ev-groove nss" x1="${x + l.x1}" y1="${Y(l.z1)}" x2="${x + l.x2}" y2="${Y(l.z2)}"/>`;
        if (ds.design === 'beadboard') s += `<line class="ev-groove nss" x1="${x + l.x1 + 0.3}" y1="${Y(l.z1)}" x2="${x + l.x2 + 0.3}" y2="${Y(l.z2)}" stroke-opacity=".2"/>`;
      }
    });
  });
  return s + arch;
}
// Front drawing for one cabinet in elevation space; by is the cabinet bottom's y (y grows downward).
function frontsSVG(c, ex, by, opts = {}) {
  if (c.moz && typeof isMoz === 'function' && isMoz(c)) return mozFrontSVG(c, ex, by, opts);
  if (c.made && typeof madeDef === 'function' && madeDef(c)) return madeFrontSVG(c, ex, by, opts);
  const p = effParams(c), fr = computeFronts(c, p), tk = hasToe(c) ? p.toeKickHeight : 0;
  const Y = z => by - z, cm = inLook(mat(cabMatTOf(c).carcass), boxKey(c), c);
  const mats = [];
  const fo = (c.shape || {}).front ? clipPoly(cabOutline(c, 'front'), 0, c.w, tk, c.h) : null;
  let s = fo ? `<polygon ${fillFor(cm, 'ev-box')} points="${fo.map(q => `${r3(ex + q.x)},${r3(Y(q.y))}`).join(' ')}"/>` : `<rect ${fillFor(cm, 'ev-box')} x="${ex}" y="${Y(c.h)}" width="${c.w}" height="${c.h - tk}"/>`;
  mats.push(cm && cm.id);
  // 0.64.564: the skin runs on under a toe-height filler beside it (toeUnderFiller, build.js); x 0 is the drawing's left.
  if (tk && p.toeSkin !== 'off') { const eL = c.wall && typeof toeUnderFiller === 'function' ? toeUnderFiller(c, 0) : 0, eR = c.wall && typeof toeUnderFiller === 'function' ? toeUnderFiller(c, 1) : 0;
    s += `<rect class="ev-toe" x="${r3(ex + (eL ? -eL : 0.2))}" y="${Y(tk)}" width="${r3(c.w - (eL ? -eL : 0.2) - (eR ? -eR : 0.2))}" height="${tk}"/>`; }
  else if (tk && onLadder(c, p)) s += `<rect class="ev-toe" x="${ex}" y="${Y(tk)}" width="${c.w}" height="${tk}"/>`;
  else if (tk && onLegs(c, p)) { const per = Math.ceil(feetCount(c, p) / 2); for (let i = 0; i < per; i++) s += `<rect class="ev-leg" x="${ex + (per > 1 ? 3 + (c.w - 6) * i / (per - 1) : c.w / 2) - 0.8}" y="${Y(tk)}" width="1.6" height="${tk}"/>`; }
  // Interior, seen when the fronts are open or where a row has no fronts.
  const lay = interiorLayout(c, p, fr), t = lay.t, X = v => ex + v;
  s += `<rect class="ev-cavity nss" x="${X(t)}" y="${Y(lay.zIn1)}" width="${c.w - 2 * t}" height="${lay.zIn1 - lay.zIn0}"/>`;
  const spans = lay.divX !== null ? [[t, lay.divX - t / 2], [lay.divX + t / 2, c.w - t]] : [[t, c.w - t]];
  shelfHeights(lay, Math.max(0, p.shelfCount | 0)).forEach(z => spans.forEach(([a, b]) => { s += `<rect class="ev-shelf nss" x="${X(a)}" y="${Y(z + t)}" width="${b - a}" height="${t}"/>`; }));
  colShelves(lay).forEach(q => { s += `<rect class="ev-shelf nss" x="${X(q.x0)}" y="${Y(q.z + t)}" width="${q.x1 - q.x0}" height="${t}"/>`; });
  if (lay.inner && typeof inDrawParts === 'function') inDrawParts(lay).forEach(q => { s += `<rect class="ev-shelf nss" x="${X(q.x0)}" y="${Y(q.z1)}" width="${q.x1 - q.x0}" height="${q.z1 - q.z0}"/>`; });
  // 0.63.0: the partitions behind side-by-side sections and the fixed shelves over and under them.
  if (fr.some(f => f.cell !== undefined)) { const rl = caseRails(c, p, fr, t);
    rl.shelves.filter(q => q.cols).forEach(q => { s += `<rect class="ev-shelf nss" x="${X(t)}" y="${Y(q.z + t / 2)}" width="${c.w - 2 * t}" height="${t}"/>`; });
    drawerPartitions(c, p, fr, t, rl).filter(q => q.cols).forEach(q => { s += `<rect class="ev-shelf nss" x="${X(q.x)}" y="${Y(q.z1)}" width="${t}" height="${q.z1 - q.z0}"/>`; }); }
  // 0.64.703: shoe fences (shoeFences in build.js), a rail over each shelf's front.
  shoeFences(lay, Math.max(0, p.shelfCount | 0), t).forEach(q => { s += `<line class="ev-inner nss" x1="${X(q.x0 + 0.1)}" x2="${X(q.x1 - 0.1)}" y1="${Y(q.z + SHOE_FENCE_UP)}" y2="${Y(q.z + SHOE_FENCE_UP)}" stroke-width="2"/>`; });
  if (lay.divX !== null) s += `<rect class="ev-shelf nss" x="${X(lay.divX - t / 2)}" y="${Y(lay.zIn1)}" width="${t}" height="${lay.zIn1 - lay.zIn0}"/>`;
  lay.rollouts.forEach(ro => { const a = (ro.side ? ro.x0 : t + lay.spacer) + 0.5, b = (ro.side ? ro.x1 : c.w - t - lay.spacer) - 0.5; s += `<rect class="ev-dbox nss" x="${X(a)}" y="${Y(ro.z + ro.h)}" width="${b - a}" height="${ro.h}"/>`; });
  lay.trays.forEach(tr => { for (let i = 1; i <= tr.n; i++) { const xx = t + (c.w - 2 * t) * i / (tr.n + 1); s += `<line class="ev-inner nss" x1="${X(xx)}" x2="${X(xx)}" y1="${Y(tr.z1 - 0.5)}" y2="${Y(tr.z0 + 0.5)}" stroke-width="2"/>`; } });
  lay.bins.forEach(bn => { const bh = Math.min(+((c.inserts || [])[bn.ins] || {}).canH || 20, bn.z1 - bn.z0 - 2), bx0 = bn.side ? bn.x0 : t, iw = bn.side ? bn.x1 - bn.x0 : c.w - 2 * t, one = /single|\(1\)|1 can/i.test(((c.inserts || [])[bn.ins] || {}).name || ''); (one ? [0.2] : [0.06, 0.52]).forEach(k => { s += `<rect class="ev-bin nss" x="${X(bx0 + iw * k)}" y="${Y(bn.z0 + 0.5 + bh)}" width="${iw * (one ? 0.6 : 0.42)}" height="${bh}" rx="1"/>`; }); });
  (lay.pulls || []).forEach(pl => { const iw = c.w - 2 * t; s += `<rect class="ev-dbox nss" x="${X(t + iw * 0.3)}" y="${Y(pl.z1 - 1)}" width="${iw * 0.4}" height="${pl.z1 - pl.z0 - 2}" rx="0.5"/>`; for (let z = pl.z0 + 4; z < pl.z1 - 3; z += 6) s += `<line class="ev-inner nss" x1="${X(t + iw * 0.3)}" x2="${X(t + iw * 0.7)}" y1="${Y(z)}" y2="${Y(z)}"/>`; });
  lay.lazy.forEach(lz => [0.3, 0.72].forEach(k => { s += `<ellipse class="ev-dbox nss" cx="${X(c.w / 2)}" cy="${Y(lz.z0 + (lz.z1 - lz.z0) * k)}" rx="${(c.w - 2 * t) / 2 - 0.75}" ry="1.2"/>`; }));
  // A 45° or 90° corner's return leg comes out toward you, so its end panel covers that part of the box.
  // (A plain wood rectangle goes under it, in case the material's texture isn't in this drawing.)
  const solid = (x, y, w, h) => `<rect class="ev-box nss" x="${x}" y="${y}" width="${w}" height="${h}"/><rect ${fillFor(cm, 'ev-box')} x="${x}" y="${y}" width="${w}" height="${h}"/>`;
  if (angledCorner(c)) { const a = cornerLeg2(c); s += solid(X(cornerSide(c) === 'L' ? 0 : c.w - a), Y(c.h), a, c.h - tk); }
  // A blind corner's blind panel on the front, beside the doors.
  if (blindCorner(c) && !faceFrame(c)) { const q = blindPanelAt(c); s += solid(X(q.x0), Y(q.z1), q.x1 - q.x0, q.z1 - q.z0); }
  // Face frame members, in front of the box and behind the doors.
  s += ffSVG(c, ex, Y, mats);
  fr.forEach(f => {
    // A corner's fronts are drawn as seen from this wall: the angled face narrower, the return face not at all.
    const [fx0, fx1] = frontEX(f); if (fx1 - fx0 < 0.25) return;
    const x = ex + fx0, y = Y(f.z1), w = fx1 - fx0, h = f.z1 - f.z0;
    if (f.type === 'open' || opts.noFronts) {
      // Inside view (no fronts): the opening outline, and the drawer box where a drawer is.
      if (opts.noFronts && f.type === 'drawer' && h > 2.5 && w > 2) s += `<rect class="ev-dbox nss" x="${x + 0.75}" y="${y + 1}" width="${w - 1.5}" height="${h - 2}"/>`;
      s += `<rect class="ev-inner nss" x="${x}" y="${y}" width="${w}" height="${h}" stroke-dasharray="2 2"/>`; return;
    }
    const { ds, framed } = frontStyle(c, f), fm = texLook(mat(ds.mat), frontKey(f), c); mats.push(fm && fm.id);
    // 0.64.341: a front riding on another (linkFronts) opens the way that one does, from its hinge.
    const mv = opts.open ? frontMover(fr, f) : f;
    if (opts.open && mv.type === 'door') {
      // Door swung open on its hinge: seen nearly edge-on beside the hinge side.
      const [mx0, mx1] = mv === f ? [fx0, fx1] : frontEX(mv), mw = mx1 - mx0;
      const hx = ex + (mv.hinge === 'R' ? mx1 : mx0), o = (mv.hinge === 'R' ? 1 : -1) * Math.min(mw * 0.22, 4), k = Math.abs(o) * 0.3;
      s += `<polygon ${fillFor(fm, 'ev-front')} points="${hx},${y} ${hx + o},${y - k} ${hx + o},${y + h + k} ${hx},${y + h}"/>`;
      return;
    }
    if (opts.open && mv.type === 'drawer') {
      // Drawer pulled out: the box shows behind a see-through front.
      s += `<rect class="ev-dbox nss" x="${x + 0.75}" y="${y + 1}" width="${Math.max(0.1, w - 1.5)}" height="${Math.max(0.1, h - 2)}"/>`;
      s += `<rect class="ev-front ev-ghostfront nss" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
      return;
    }
    s += `<rect ${fillFor(fm, 'ev-front')} x="${x}" y="${y}" width="${w}" height="${h}"/>`;
    if (!framed && panelAcross(ds, framed) && texURL(fm)) s += `<rect class="ev-front nss" x="${x}" y="${y}" width="${w}" height="${h}" style="fill:url(#txr-${fm.id})"/>`;
    s += doorFaceSVG(ds, framed, x, y, w, h, fm);
    if (typeof vGlassInside === 'function') s += vGlassInside(c, f, ds, x, y, w, h);
    if (c.dins && typeof dinsSVG === 'function' && !f.face) s += dinsSVG(c, f, fr, ds, framed, x, y, w, h);
    if (f.type === 'door' && !opts.noSwing) {
      const hx = f.hinge === 'L' ? x : x + w, ox = f.hinge === 'L' ? x + w : x;
      // 0.64.341: the swing lines of a door with fronts riding on it run over them too (reachZ0..reachZ1).
      if (f.riders && f.hinge !== 'T') { const ry = Y(reachZ1(f)), rh = reachZ1(f) - reachZ0(f); s += `<path class="ev-swing nss" d="M${ox} ${ry} L${hx} ${ry + rh / 2} L${ox} ${ry + rh}"/>`; }
      else
      // 0.64.317: a lift-up door (hinged at the top) shows its swing lines up to the top's middle.
      s += f.hinge === 'T' ? `<path class="ev-swing nss" d="M${x} ${y + h} L${x + w / 2} ${y} L${x + w} ${y + h}"/>` : `<path class="ev-swing nss" d="M${ox} ${y} L${hx} ${y + h / 2} L${ox} ${y + h}"/>`;
    }
    const pp = pullPlacement(c, f);
    if (opts.dims) {
      // Finished front size, centered (drawers: above the pull so both stay readable).
      // A sideways pull near the middle would strike through the numbers, so they go in the bigger space beside it.
      const pyy = pp && !pp.vertical ? y + h - pp.z : null, up = pyy !== null && pyy - y >= y + h - pyy;
      const room = pyy === null ? h : up ? pyy - y : y + h - pyy;
      const t = `${fmtLen(f.x1 - f.x0)} × ${fmtLen(h)}`, fz = Math.min(opts.dims, h * 0.3, room * 0.5, w * 0.86 / (t.length * 0.6)), ty = pyy === null ? (f.type === 'drawer' && h < 12 ? y + h * 0.28 : y + h / 2) : up ? (y + pyy) / 2 : (pyy + y + h) / 2;
      if (fz > 0.5) s += `<text class="lbl dimtxt fdim" x="${x + w / 2}" y="${ty}" font-size="${fz}" text-anchor="middle" dominant-baseline="middle" pointer-events="none">${t}</text>`;
    }
    pullSpots(pp).forEach(pp => {
      const L = Math.max(pp.hw.lengthMM * MM, 1), px = x + pp.x * w / ((f.x1 - f.x0) || 1), py = y + h - pp.z, th = 0.5;
      if (pp.hw.notch) s += `<path class="ev-pull ev-notch" d="M${notchPts(pp.hw).map(([a, b]) => `${r3(px + a)} ${r3(y - b)}`).join('L')}Z" style="fill:#34302b"/>`;
      else s += pullSVG(pp.hw, px, py, pp.vertical, esc(pp.hw.finish), pp.turn);
    });
  });
  return opts.withDefs ? { svg: s, mats } : s;
}
// Cabinets not on this wall side whose plan footprint comes within 2" of its face: each drawn as a hatched block over
// the stretch of this wall it covers, from its bottom to its top. They sit behind this wall's own cabinets.
function sideCabs(w, side, L, cs) {
  const g = wg(w), f0 = w.thick / 2, own = new Set(cs.map(c => c.id)), out = [];
  S.cabinets.forEach(c => {
    if (own.has(c.id)) return;
    const poly = cabPoly(c); if (!poly) return;
    const pr = poly.map(q => { const dx = q.x - w.x1, dy = q.y - w.y1; return { a: dx * g.u.x + dy * g.u.y, d: (dx * g.n.x + dy * g.n.y) * side - f0 }; });
    const dMin = Math.min(...pr.map(q => q.d)), dMax = Math.max(...pr.map(q => q.d));
    if (dMin > 2 || dMax < 1) return;
    const a0 = Math.max(0, Math.min(...pr.map(q => q.a))), a1 = Math.min(L, Math.max(...pr.map(q => q.a)));
    if (a1 - a0 < 0.25) return;
    out.push({ c, x0: side === 1 ? a0 : L - a1, x1: side === 1 ? a1 : L - a0, z0: c.elev || 0, z1: (c.elev || 0) + c.h });
  });
  return out;
}
function sideCabsElevSVG(w, side, L, cs) {
  const list = sideCabs(w, side, L, cs); if (!list.length) return '';
  let s = `<defs><pattern id="evSideHatch" patternUnits="userSpaceOnUse" width="3" height="3" patternTransform="rotate(45)"><line class="ev-sidehln nss" x1="0" y1="0" x2="0" y2="3"/></pattern></defs>`;
  list.forEach(q => { s += `<rect class="ev-sidecab nss" x="${r3(q.x0)}" y="${r3(-q.z1)}" width="${r3(q.x1 - q.x0)}" height="${r3(q.z1 - q.z0)}" pointer-events="none"><title>${esc((LBL[q.c.id] ? LBL[q.c.id] + ' ' : '') + 'on the next wall')}</title></rect>`; });
  return s;
}
// 0.64.562 (Ayden 2026-12-18: "add sink idea like 2d view of them, yea to the sink cabs"): the printed cabinet number sat
// on the sink bowl and hid it. The lowest point (height off the floor) of the sinks set over cabinet c, so its number goes
// under them; null when no sink is over it.
function elevSinkLow(c) {
  if (typeof fixtSink !== 'function') return null;
  let lo = null;
  fixtList().forEach(f => {
    if (!fixtSink(f) || f.cooktop || f.wall !== c.wall || f.side !== c.side || f.off >= c.off + c.w - 0.5 || f.off + f.w <= c.off + 0.5) return;
    if (typeof sinkMount === 'function' && sinkMount(f) === 'vessel') return;
    const z = fixtCounter(f).top + sinkLift(f) - f.h; if (z > (c.elev || 0) && (lo == null || z < lo)) lo = z;
  });
  return lo;
}
// pr (printing, print.js): { wall, side, w, h } draws that wall side for a page of w × h pixels and returns { vb, html }.
// 0.64.603 (Ayden: "nothing but a little symbol ... above them like a straight line and a bubble to say the width,
// height, depth", then "way smaller ... dont say a name just have it be a round like teardrop shape that just has numbers
// with the first letter ... and the name is just A506"): on bid sheets each cabinet points to a small teardrop: the sheet
// its detail is on (A506), then W, H and D. Uppers and talls sit in the band over the elevation, bases in the backsplash
// (on their own face when crowded, no tip); teardrops that would touch step to the next level.
function elevTypeTags(T, fs, H, band) {
  const f = fs * 0.62, lh = f * 1.02, out = [], placed = [];
  const FR = { '1/8': '⅛', '1/4': '¼', '3/8': '⅜', '1/2': '½', '5/8': '⅝', '3/4': '¾', '7/8': '⅞' };
  const n = v => fmtLen(v).replace(/(\d+) (\d+\/\d+)$/, (m, w, q) => FR[q] ? w + FR[q] : m).replace(/^(\d+\/\d+)$/, q => FR[q] || q);
  // the same type stacked at one spot (shelves one over the other) gets one teardrop with the count
  const G = new Map(); T.forEach(t => { const k = `${t.tt.no}|${t.x.toFixed(1)}|${t.c.w.toFixed(2)}`, g = G.get(k); if (!g) G.set(k, { ...t, n: 1 }); else { g.n++; g.z0 = Math.min(g.z0, t.z0); g.z1 = Math.max(g.z1, t.z1); } });
  const drop = t => {
    const ref = String(t.tt.sheet || t.tt.no).replace('-', '') + (t.n > 1 ? ` ×${t.n}` : ''), L = [ref, 'W' + n(t.c.w), 'H' + n(t.c.h), 'D' + n(t.c.d)];
    const r = Math.max(2.15 * f, Math.max(...L.map(x => x.length * 0.5 * f)) / 2 + 0.3 * f);
    return { L, r, tip: r * 0.55, w: 2 * r };
  };
  const clear = (x0, w, y0, h) => !placed.some(o => x0 < o.x1 + f * 0.3 && x0 + w > o.x0 - f * 0.3 && y0 < o.y1 + f * 0.2 && y0 + h > o.y0 - f * 0.2);
  [...G.values()].sort((p, q) => p.x - q.x).forEach(t => {
    const d = drop(t), x0 = t.x - d.r, inBand = t.c.cat !== 'Base', hh = 2 * d.r + d.tip;
    // 0.64.620 (Ayden: "look at how far the teardrop bubble is above the cabinet"): right on top of the cabinet with a
    // short tip where there is room (under the ceiling for uppers and talls), else on the cabinet's own face near its top.
    let zb = t.z1 + f * 0.6, face = false;
    if (!((inBand ? zb + hh <= H - f * 0.3 : true) && clear(x0, d.w, -(zb + hh), hh))) {
      face = true; const hi = t.z1 - 2 * d.r - f;
      for (let j = 0; j < 4; j++) { zb = Math.max(t.z0, hi - j * (2 * d.r + f * 0.3)); if (clear(x0, d.w, -(zb + 2 * d.r), 2 * d.r)) break; }
    }
    // zb = the tip's point (the circle's bottom on a face tag); the circle's centre above it
    const cy = -(zb + (face ? 0 : d.tip) + d.r), r = d.r;
    placed.push({ x0, x1: x0 + d.w, y0: cy - r, y1: -zb });
    const k = 0.42, sw = f * 0.07;
    const shape = face ? `<circle class="nss" cx="${t.x}" cy="${cy}" r="${r}" fill="#fff" stroke="#222" stroke-width="${sw}"/>`
      : `<path class="nss" d="M${t.x} ${-zb}L${t.x - r * k} ${cy + r * 0.9}A${r} ${r} 0 1 1 ${t.x + r * k} ${cy + r * 0.9}Z" fill="#fff" stroke="#222" stroke-width="${sw}" stroke-linejoin="round"/>`;
    const lead = face ? '' : `<line class="nss" x1="${t.x}" x2="${t.x}" y1="${-t.z1}" y2="${-zb}" stroke="#222" stroke-width="${f * 0.05}"/>`;
    const y0 = cy - lh * 1.5;
    out.push(`${lead}${shape}${d.L.map((x, i) => `<text x="${t.x}" y="${y0 + i * lh}" font-size="${i ? f * 0.88 : f}" font-weight="${i ? 400 : 700}" text-anchor="middle" dominant-baseline="central">${esc(x)}</text>`).join('')}`);
  });
  return `<g class="ev-ttags" pointer-events="none">${out.join('')}</g>`;
}
function renderElev(pr) {
  const svg = pr ? null : $('#elev'), w = pr ? pr.wall : wall(ui.elevWall), note = pr ? null : $('#elevnote');
  if (!w) { if (pr) return null; setHTML(svg, ''); note.textContent = 'Draw a wall to see its elevation.'; return; }
  const g = wg(w), L = g.L, H = w.height, side = (pr && pr.side) || elevSide(w);
  const cs = S.cabinets.filter(c => c.wall === w.id && c.side === side);
  if (note) note.textContent = cs.length ? `${cs.length} cabinet${cs.length > 1 ? 's' : ''}. Drag a cabinet to move it.` : 'No cabinets on this side yet';
  const dm = pr ? true : ui.dims.cab, r = pr ? { width: pr.w, height: pr.h } : svg.getBoundingClientRect(), x0 = -12, top = -H - (dm ? 22 : 8) - ((pr && pr.tagBand) || 0), vbW = L + (dm ? 46 : 24), vbH = -top + (dm ? 40 : 22);
  if (!pr && typeof viewDrawnAt === 'object') viewDrawnAt.elev = r.width + 'x' + r.height; // 0.64.569: the size it was drawn at (relayoutView, app.js)
  let px = Math.max(vbW / (r.width || 600), vbH / (r.height || 300));
  // Zoomed in (pinch, scroll wheel or the + button): a smaller window on the same drawing.
  if (!pr) ui.elevBase = { wall: w.id, x0, top, vbW, vbH, px };
  const z = !pr && ui.elevZ && ui.elevZ.wall === w.id ? ui.elevZ : null;
  let vb = `${x0} ${top} ${vbW} ${vbH}`;
  if (z) { const zw = vbW / z.k, zh = vbH / z.k; px /= z.k; vb = `${z.cx - zw / 2} ${z.cy - zh / 2} ${zw} ${zh}`; }
  const fs = (pr ? 7.5 : 10.5) * px;
  ui.elevPx = px; ui.elevL = L;
  if (svg) svg.setAttribute('viewBox', vb);
  const zc = !pr && $('#elevzoom'); if (zc) zc.style.display = z ? '' : 'none';
  let body = `<rect class="ev-wall nss"${wallFill2d()} x="0" y="${-H}" width="${L}" height="${H}"/><line class="ev-floor nss" x1="-8" x2="${L + 8}" y1="0" y2="0" stroke-width="2"/>`;
  // 0.64.359: where a raised floor area comes up to this wall, the step at the floor line (floors.js).
  if (typeof floorElevSVG === 'function') body += floorElevSVG(w, side, L);
  // The walls that meet this one at its ends, cut through: 0 for "From left wall" is their inside face, so the room starts
  // where they stop (0.57.3; before, the drawing started at the wall's centerline end, half a wall early).
  // 0.63.4: the wall's stone or panels (walldetail.js), behind everything on it.
  if (typeof wdElevSVG === 'function') body += wdElevSVG(w, side);
  if (typeof wwaElevSVG === 'function') body += wwaElevSVG(w);
  { const f = wallFaces(w.id, side), eL = side === 1 ? f.lo : L - f.hi, eR = side === 1 ? L - f.hi : f.lo;
    if (eL > 0.01) body += `<rect class="ev-cap ev-endwall nss" x="0" y="${-H}" width="${eL}" height="${H}"><title>The wall at this end</title></rect>`;
    if (eR > 0.01) body += `<rect class="ev-cap ev-endwall nss" x="${L - eR}" y="${-H}" width="${eR}" height="${H}"><title>The wall at this end</title></rect>`; }
  const mats = [], dims = [], ttags = []; let labels = '';
  // 0.63.82: cabinets on the next wall that reach into this one's corner are seen end-on here: a hatched block over
  // the depth they take up, as Mozaik draws them, so that space doesn't read as empty wall.
  body += sideCabsElevSVG(w, side, L, cs);
  // Doors and windows sit in the wall, behind the cabinets.
  body += fixtElevSVG(w, side, L, fs, true);
  // 0.64.126 (Ayden 2026-12-01: "floating shelf still comes through the pocket doors"): a piece standing in front of
  // others (pocket doors, a panel pulled out) is drawn after them, and a piece it covers over its whole face, with
  // its front behind that piece, isn't drawn at all (as the appliances behind it, fixtCovered).
  const hidBy = c => cs.some(o => o !== c && (o.outset || 0) >= (c.outset || 0) + c.d - 1 && o.h > 12 &&
    o.off <= c.off + 0.5 && o.off + o.w >= c.off + c.w - 0.5 && (o.elev || 0) <= (c.elev || 0) + 0.5 && (o.elev || 0) + o.h >= (c.elev || 0) + c.h - 0.5);
  cs.filter(c => !hidBy(c)).sort((a, b) => (a.outset || 0) - (b.outset || 0)).forEach(c => {
    const ex = elevX(c, L), by = -c.elev, f = frontsSVG(c, ex, by, { withDefs: true, dims: ui.dims.fronts ? fs * 0.95 : 0, open: !!ui.open[c.id] });
    mats.push(...f.mats);
    body += `<g data-cab="${c.id}"${c.gplan ? ' class="gpl-ghost"' : ''}>` + f.svg;
    const ps = panelFor(c), pt = panelThick(c), pm = texLook(mat(ps.mat), 'finished', c); mats.push(pm && pm.id);
    // Each panel piece over the height it covers (one piece for a full panel; parts round a shelf or shorter neighbour).
    [['L', ex - pt], ['R', ex + c.w]].forEach(([sd, x]) => (drawnPanels(() => panelPieces(c, sd)) || []).forEach(pc => { body += `<rect ${fillFor(pm, 'apanel')} x="${x}" y="${by - pc.z1}" width="${pt}" height="${pc.z1 - pc.z0}"/>`; }));
    const fm = texLook(mat(fillerMat(c)), 'finished', c), ftk = c.cat === 'Wall' || !hasToe(c) ? 0 : effParams(c).toeKickHeight; mats.push(fm && fm.id);
    fillersMade(c).forEach(fl => { const fh = fl.h || c.h; body += `<rect ${fillFor(fm, 'ev-filler')} x="${fl.end === 'L' ? ex - fl.gap : ex + c.w}" y="${by - fh}" width="${fl.gap}" height="${fh - ftk}"/>`; });
    body += `<rect class="ev-hit" x="${ex}" y="${by - c.h}" width="${c.w}" height="${c.h}"/>`;
    if (ui.dropCab === c.id) body += `<rect class="ev-halo drop nss" x="${ex}" y="${by - c.h}" width="${c.w}" height="${c.h}"/><rect class="ev-drop nss" x="${ex}" y="${by - c.h}" width="${c.w}" height="${c.h}"/>`;
    else if ((ui.sel && ui.sel.type === 'cab' && ui.sel.id === c.id) || inMulti(c.id)) body += `<rect class="ev-halo nss" x="${ex}" y="${by - c.h}" width="${c.w}" height="${c.h}"/><rect class="ev-sel nss" x="${ex}" y="${by - c.h}" width="${c.w}" height="${c.h}"/>`;
    body += '</g>';
    // On paper the number sits in a white tag inside the cabinet's top, clear of tops and molding.
    // 0.61.3: an automatic end panel piece has no tag of its own (its cabinet's tag covers it).
    if (c.autoOf) { /* no tag */ } else if (pr && pr.typeTag) { const tt = pr.typeTag(c); if (tt) ttags.push({ c, tt, x: ex + c.w / 2, z0: -by, z1: -by + c.h }); } else if (pr) { const t = LBL[c.id] || '', tw = t.length * fs * 0.58 + fs * 0.7, th = fs * 1.35, ty0 = by - c.h + Math.min(c.h * 0.5, fs * 1.5), sb = elevSinkLow(c), ty = sb != null && ty0 - th / 2 < -sb + fs * 0.4 ? -sb + th / 2 + fs * 0.4 : ty0; labels += `<g class="ev-tag" pointer-events="none"><rect class="nss" x="${ex + c.w / 2 - tw / 2}" y="${ty - th / 2}" width="${tw}" height="${th}" rx="${th / 2}"/><text x="${ex + c.w / 2}" y="${ty}" font-size="${fs}" text-anchor="middle" dominant-baseline="central" font-weight="600">${t}</text></g>`; }
    else labels += `<text class="lbl dimtxt" x="${ex + c.w / 2}" y="${by - c.h - 2 * px}" font-size="${fs}" text-anchor="middle" font-weight="600" pointer-events="none">${LBL[c.id]}</text>`;
    if (!c.noDim) dims.push([ex, ex + c.w, c.cat === 'Wall' ? 'up' : 'down']);
    fillersOf(c).forEach(fl => { const fx = fl.end === 'L' ? ex - fl.gap : ex + c.w; dims.push([fx, fx + fl.gap, c.cat === 'Wall' ? 'up' : 'down', 'fill']); });
  });
  // Appliances on the floor get their width in the chain below.
  // 0.64.72 (Ayden 2026-11-30: "all appliances other than like fridges or ones that touch the floor shouldn't have
  // dimensions"): only appliances standing on the floor get a width dimension; countertop ones, hoods, microwaves and
  // wall ovens up off the floor get none, so they never crowd the base cabinet sizes.
  fixtList().filter(f => f.wall === w.id && f.side === side && fixtFloor(f) && (+f.elev || 0) < 1).forEach(f => { const x = side === 1 ? f.off : L - f.off - f.w; dims.push([x, x + f.w, 'down']); });
  // Open stretches of wall get a dimension too: below for the base run, above for the uppers.
  const levels = [['down', cs.filter(c => c.cat !== 'Wall')], ['up', cs.filter(c => c.cat === 'Wall')]];
  levels.forEach(([where, lv]) => {
    if (!lv.length) return;
    const z0 = Math.min(...lv.map(c => c.elev)), z1 = Math.max(...lv.map(c => c.elev + c.h));
    const spec = { d: Math.max(...lv.map(c => c.d)), outset: 0, elev: z0, h: z1 - z0 };
    const spans = obstacles(w.id, side, spec, null).map(o => [o.a0, o.a1]);
    cs.forEach(c => { if (vOverlap(c, spec)) fillersOf(c).forEach(fl => spans.push([fl.a0, fl.a1])); });
    spans.sort((a, b) => a[0] - b[0]);
    let at = 0;
    spans.forEach(([a0, a1]) => { if (a0 > at + 0.05 && a0 > 0) { const g0 = Math.max(0, at), g1 = Math.min(L, a0); if (g1 - g0 > 0.05) dims.push([side === 1 ? g0 : L - g1, side === 1 ? g1 : L - g0, where, 'gap']); } at = Math.max(at, a1); });
    if (at < L - 0.05) dims.push([side === 1 ? Math.max(0, at) : 0, side === 1 ? L : L - Math.max(0, at), where, 'gap']);
  });
  // ghost while dragging a library cabinet over the elevation
  const gl = ui.ghost && ui.ghost.wall === w.id && ui.ghost.side === side && libItem(ui.ghostLib);
  if (gl) { const gw = ui.ghost.w || gl.w, gx = elevX({ ...gl, w: gw, side, off: ui.ghost.off }, L); body += ghostDefs(ui.elevPx || 0.25) + `<rect class="ghost ghatch nss${ui.ghost.bad ? ' bad' : ''}" x="${gx}" y="${-gl.elev - gl.h}" width="${gw}" height="${gl.h}"/>`; }
  body += shapesElevSVG(w, side, L, mats);
  body += fixtElevSVG(w, side, L, fs, false);
  // 0.64.430: soffits on this wall and the ends of those on the walls beside it (soffits.js).
  if (typeof soffitElevSVG === 'function') body += soffitElevSVG(w, side, L, fs);
  if (typeof beamElevSVG === 'function') body += beamElevSVG(w, side, L);
  // The room standard gap under the ceiling: a dashed line that uppers and talls stay below.
  // 0.64.105: under a stepped ceiling the line follows the ceiling areas in front of this wall.
  const stepG = typeof ceilGrid === 'function' && ceilGap() > 0 ? ceilGrid() : null;
  if (stepG) { const g = wg(w), off = (w.thick || 4) / 2 + 12, n = Math.max(1, Math.ceil(L / 2)), segs = [];
    for (let k = 0; k < n; k++) { const a = (k + 0.5) * L / n, q = wallPt(w, g, side, a, off), cy = ceilAt(q.x, q.y) - ceilGap(), x0 = k * L / n, x1 = (k + 1) * L / n;
      const ex = side === 1 ? [x0, x1] : [L - x1, L - x0], last = segs[segs.length - 1];
      if (last && Math.abs(last.cy - cy) < 0.01 && (Math.abs(last.x1 - ex[0]) < 0.01 || Math.abs(last.x0 - ex[1]) < 0.01)) { last.x0 = Math.min(last.x0, ex[0]); last.x1 = Math.max(last.x1, ex[1]); } else segs.push({ x0: ex[0], x1: ex[1], cy }); }
    segs.filter(sg => sg.cy < w.height).forEach(sg => { body += `<line class="ev-ceilgap nss" x1="${sg.x0}" x2="${sg.x1}" y1="${-sg.cy}" y2="${-sg.cy}"><title>Cabinets stay ${fmtLen(ceilGap())} off the ceiling (Room tab below)</title></line>`; });
  } else if (typeof ceilGap === 'function' && ceilGap() > 0 && !(roomCeiling().slope && roomCeiling().slope !== 'none')) { const cy = (+roomCeiling().h > 0 ? +roomCeiling().h : (Math.max(0, ...S.walls.map(x => +x.height || 0)) || w.height || 96)) - ceilGap(); if (cy < w.height) body += `<line class="ev-ceilgap nss" x1="0" x2="${L}" y1="${-cy}" y2="${-cy}"><title>Cabinets stay ${fmtLen(ceilGap())} off the ceiling (Room tab below)</title></line>`; }
  // end caps that stick out toward the viewer
  capsOf(w).filter(cp => cp.side === side).forEach(cp => {
    const a = side === 1 ? cp.a0 : L - cp.a1;
    body += `<rect class="ev-cap nss" x="${a}" y="${-cp.height}" width="${cp.t}" height="${cp.height}"/>`;
  });
  // countertops and moldings on this wall side
  // 0.64.128 (Ayden 2026-12-01: "shelf is still here"): a top wholly behind a piece in front of it (the open base's top
  // behind pocket doors) isn't drawn either.
  const topHid = rn => { const x0 = ctX0(rn), x1 = ctX1(rn), fr = (rn.depth || rn.d || 25) - 1; return cs.some(o => (o.outset || 0) >= fr && o.h > 12 && o.off <= x0 + 0.5 && o.off + o.w >= x1 - 0.5 && (o.elev || 0) <= rn.top + 0.5 && (o.elev || 0) + o.h >= rn.top + rn.thick + (rn.bs || 0) - 0.5); };
  countertopRuns().filter(rn => rn.on && rn.wall === w.id && rn.side === side && !topHid(rn)).forEach(rn => {
    const a = side === 1 ? ctX0(rn) : L - ctX1(rn), m = typeof topLookOf === 'function' ? topLookOf(rn) : texLook(mat(rn.tpl.mat), 'tops'); mats.push(m && m.id);
    // 0.64.239: a wood top's edge shows its grain running along the top (the long way), like the 3D view.
    const topFill = cls => { const f = fillFor(m, cls); return m && texURL(m) && typeof topIsWood === 'function' && topIsWood(rn) && rn.grain !== 'short' ? f.replace('url(#tx-', 'url(#txr-') : f; };
    // 0.63.12: right-click the top (its ends or front), its backsplash, side splash or waterfall for that side's menu.
    const ce = part => ui.printing ? '' : ` data-ctedge="${esc(rn.key + '|' + part)}"`;
    body += `<rect ${topFill('ev-top')} x="${a}" y="${-(rn.top + rn.thick)}" width="${rn.len}" height="${rn.thick}"${ui.printing ? '' : ` data-cttop="${esc(rn.key)}"`}/>`;
    if (!ui.printing && typeof topSelKey === 'function' && topSelKey() === rn.key) body += `<rect class="ev-topsel nss" x="${a}" y="${-(rn.top + rn.thick)}" width="${rn.len}" height="${rn.thick}" pointer-events="none"/>`;
    if (rn.bs > 0) (rn.bsSegs || [[rn.start, rn.end]]).forEach(([s0, s1]) => { body += `<rect ${topFill('ev-top')} x="${side === 1 ? s0 : L - s1}" y="${-(rn.top + rn.thick + rn.bs)}" width="${s1 - s0}" height="${rn.bs}" opacity=".75"${ce('back')}/>`;
      if (rn.bsLedge) { const lt = Math.min(rn.thick, 1.5); body += `<rect ${topFill('ev-top')} x="${side === 1 ? s0 : L - s1}" y="${-(rn.top + rn.thick + rn.bs + lt)}" width="${s1 - s0}" height="${lt}"${ce('back')}/>`; } });
    [['S', ctX0(rn)], ['E', ctX1(rn) - 0.75]].forEach(([e, x]) => { if (rn['ss' + e]) body += `<rect ${topFill('ev-top')} x="${side === 1 ? x : L - x - 0.75}" y="${-(rn.top + rn.thick + (rn.ssH || rn.bs))}" width="0.75" height="${rn.ssH || rn.bs}"${ce(e)}/>`; });
    // Waterfall ends: the top turns down to the floor.
    [['S', ctX0(rn)], ['E', ctX1(rn) - rn.thick]].forEach(([e, x]) => { if (rn['wf' + e]) body += `<rect ${fillFor(m, 'ev-top')} x="${side === 1 ? x : L - x - rn.thick}" y="${-rn.top}" width="${rn.thick}" height="${rn.top}"${ce(e)}/>`; });
  });
  moldingRuns().filter(rn => rn.wall === w.id && rn.side === side).forEach(rn => {
    const ins = rn.inset || 0, a = side === 1 ? rn.start - rn.extS + (rn.retS ? ins : 0) : L - rn.end - rn.extE + (rn.retE ? ins : 0), m = typeof moldLook === 'function' ? moldLook(rn) : mat(rn.m.mat); mats.push(m && m.id);
    const mk = !pr && typeof moldPick === 'function' ? ` data-mg="${esc(rn.mkey || mrunKey(rn))}"` : '', on = mk && typeof mgSelKey === 'function' && mgSelKey() === (rn.mkey || mrunKey(rn));
    // 0.64.254: a 45° / 90° corner's run follows its angled faces; on the wall it covers the cabinet's width.
    const fw = rn.corner ? rn.end - rn.start : rn.front;
    body += `<rect ${fillFor(m, 'ev-mold')}${on ? ' class="mg-elsel"' : ''} x="${a}" y="${-(rn.z + rn.h)}" width="${fw}" height="${rn.h}"${mk}/>`;
    if (rn.m.profile !== 'flat') { const fy = rn.z + rn.h * (rn.m.profile === 'base' ? 0.78 : 0.45); body += `<line class="ev-inner nss" x1="${a}" x2="${a + fw}" y1="${-fy}" y2="${-fy}"/>`; }
  });
  if (dm) {
    // Width chains: base and tall below the floor, uppers above the ceiling. Heights chain on the right.
    // Fillers and open wall show in the same chain; narrow ones put their number one line further out.
    dims.forEach(([a, b, where, kind]) => {
      const up = where === 'up', dy = up ? -H - 10 : 9, narrow = b - a < fs * 2.6, ty = (up ? dy - 3 - fs * 0.3 : dy + 3 + fs) + (narrow ? (up ? -fs * 1.05 : fs * 1.05) : 0);
      body += `<path class="dimln nss" d="M${a} ${dy - 3}V${dy + 3}M${b} ${dy - 3}V${dy + 3}M${a} ${dy}H${b}"/>`;
      body += `<text class="lbl-m${kind ? ' dim-' + kind : ''}" x="${(a + b) / 2}" y="${ty}" font-size="${fs}" text-anchor="middle">${fmtLen(b - a)}</text>`;
    });
    // Overall wall length under everything.
    const ty0 = 9 + 3 + fs * 2.3, dyT = ty0 + 4;
    body += `<path class="dimln nss" d="M0 ${dyT - 3}V${dyT + 3}M${L} ${dyT - 3}V${dyT + 3}M0 ${dyT}H${L}"/><text class="lbl-m dim-total" x="${L / 2}" y="${dyT + 3 + fs}" font-size="${fs}" text-anchor="middle">${fmtLen(L)} wall</text>`;
    const zs = [...new Set([0, H, ...cs.flatMap(c => [c.elev, c.elev + c.h])].map(z => Math.round(z * 32) / 32))].sort((a, b) => a - b), dx = L + 8;
    body += `<path class="dimln nss" d="M${dx} ${-zs[zs.length - 1]}V${-zs[0]}${zs.map(z => `M${dx - 3} ${-z}H${dx + 3}`).join('')}"/>`;
    zs.slice(1).forEach((z, i) => { const m = (z + zs[i]) / 2; if (z - zs[i] > fs * 1.2) body += `<text class="lbl-m" x="${dx + 4}" y="${-m}" font-size="${fs}" dominant-baseline="middle">${fmtLen(z - zs[i])}</text>`; });
  } else body += `<text class="lbl-m" x="${L + 4}" y="${-H / 2}" font-size="${fs}" text-anchor="middle" transform="rotate(-90 ${L + 4} ${-H / 2})">${fmtLen(H, 1)} ceiling</text>`;
  const ms = ui.measure;
  if (ms && ms.wall === w.id && ms.side === side) {
    const y = -ms.z, ah = 2.2 * px, fy = y - 3 * px;
    labels += `<g class="ev-meas" pointer-events="none"><path class="nss" d="M${ms.a} ${y}H${ms.b}M${ms.a + ah * 2} ${y - ah}L${ms.a} ${y}L${ms.a + ah * 2} ${y + ah}M${ms.b - ah * 2} ${y - ah}L${ms.b} ${y}L${ms.b - ah * 2} ${y + ah}"/>
      <text x="${(ms.a + ms.b) / 2}" y="${fy}" font-size="${fs * 1.1}" text-anchor="middle" paint-order="stroke">${fmtLen(ms.b - ms.a)}</text></g>`;
  }
  const rc = rzShow(); if (rc && rc.wall === w.id && rc.side === side) labels += resizeHandlesElev(rc, elevX(rc, L), L);
  if (ttags.length) labels += elevTypeTags(ttags, fs, H, pr.tagBand || 0);
  if (typeof vChainSVG === 'function') labels += vChainSVG(w, side, fs, px);
  if (typeof mdimSVG === 'function') labels += mdimSVG('elev', px, w.id, side);
  const html = `<defs>${texDefs(mats.filter(Boolean))}</defs>` + body + labels;
  if (pr) return { vb, html };
  viewSettleClear('elev');
  setHTML(svg, html);
  if (typeof mdimAfter === 'function') mdimAfter(svg);
}
// The open span at elevation point (x, z): out to the nearest thing at that height on each side, or the wall ends.
// Spans are in elevation x, so they match what is drawn whichever side of the wall is shown.
function elevMeasure(x, z) {
  const w = wall(ui.elevWall); if (!w) return null;
  const L = wg(w).L, side = elevSide(w); if (x < 0 || x > L || z < 0 || z > w.height) return null;
  const spans = [], at = (z0, z1) => z >= z0 - 0.01 && z <= z1 + 0.01;
  S.cabinets.filter(c => c.wall === w.id && c.side === side && at(c.elev, c.elev + c.h)).forEach(c => {
    const ex = elevX(c, L), pt = panelThick(c);
    let a = ex - (hasPanel(c, 'L') ? pt : 0), b = ex + c.w + (hasPanel(c, 'R') ? pt : 0);
    fillersOf(c).forEach(fl => { if (fl.end === 'L') a = Math.min(a, ex - fl.gap); else b = Math.max(b, ex + c.w + fl.gap); });
    spans.push([a, b]);
  });
  capsOf(w).filter(cp => cp.side === side && at(0, cp.height)).forEach(cp => { const a = side === 1 ? cp.a0 : L - cp.a1; spans.push([a, a + cp.t]); });
  countertopRuns().filter(rn => rn.on && rn.wall === w.id && rn.side === side && at(rn.top, rn.top + rn.thick)).forEach(rn => { const a = side === 1 ? ctX0(rn) : L - ctX1(rn); spans.push([a, a + rn.len]); });
  if (spans.some(([a, b]) => x > a && x < b)) return null;
  const a = Math.max(0, ...spans.filter(sp => sp[1] <= x + 0.01).map(sp => sp[1])), b = Math.min(L, ...spans.filter(sp => sp[0] >= x - 0.01).map(sp => sp[0]));
  return b - a > 0.05 ? { wall: w.id, side, z, a, b } : null;
}
// 0.63.84 (Ayden 2026-11-26: "i dont have a great idea where im placing this so a nice like blue outline hatched could
// help"): where a dragged product will land shows as a blue outline with blue hatching (orange when it will overlap).
function ghostDefs(px) {
  const k = Math.max(0.5, Math.min(4, 8 * px)), ln = (id, cls) => `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${r3(k)}" height="${r3(k)}" patternTransform="rotate(45)"><line class="${cls}" x1="0" y1="0" x2="0" y2="${r3(k)}" stroke-width="${r3(Math.max(0.08, 1.6 * px))}"/></pattern>`;
  return `<defs>${ln('ghHatch', 'gh-ln')}${ln('ghHatchBad', 'gh-ln bad')}</defs>`;
}
// Where a library cabinet would land if dropped at elevation point p on the wall being shown.
function elevGhost(l, p) {
  const w = wall(ui.elevWall); if (!w || !p) return null;
  const L = wg(w).L, side = elevSide(w);
  const t = side === 1 ? p.x : L - p.x, thin = thinGapSpot(l, w.id, side, t, ui.elevPx || 1);
  if (thin) return { wall: w.id, side, off: thin.off, ...(thin.bad ? { bad: true } : {}) };
  const fit = fitOpening(l, w.id, side, t);
  if (fit) return { wall: w.id, side, off: fit.off, w: fit.w };
  const want = snapOff(l, w.id, side, t - l.w / 2, null, ui.elevPx || 1);
  const d = dropOff(l, w.id, side, want, findFree(l, w.id, side, want, null), ui.elevPx || 1);
  return d && { wall: w.id, side, ...d };
}
// Placing from the library (a product picked, then clicked onto the drawing) works in the elevation too:
// the ghost follows the pointer along the wall being shown, and a click puts it there.
function elevPlaceGhost(e) {
  const k = String(ui.placing || ''), p = elevPoint(e), g = e.target && e.target.closest && e.target.closest('[data-cab]');
  ui.ghost = null; ui.fixtGhost = null; ui.shapeGhost = null; ui.ghostLib = null;
  if (k.startsWith('fixt:')) { const f = fixtNew(k.slice(5)), at = f && fixtElevSpot(f, p, g && g.dataset.cab); ui.fixtGhost = at ? Object.assign(f, at) : null; }
  else if (k.startsWith('shape:')) ui.shapeGhost = shapeElevSpot(k.slice(6), p);
  else if (k) { const l = libItem(k); ui.ghost = l ? elevGhost(l, p) : null; ui.ghostLib = ui.ghost ? k : null; }
  return !!(ui.ghost || ui.fixtGhost || ui.shapeGhost);
}
function elevPlace(e) {
  const k = String(ui.placing), keep = e.shiftKey ? ui.placing : null;
  if (!elevPlaceGhost(e)) { renderElev(); flash('There is no room for that there.'); return; }
  if (ui.fixtGhost) { const f = ui.fixtGhost; ui.fixtGhost = null; mutate(() => { S.fixtures = S.fixtures || []; S.fixtures.push(f); }); ui.sel = { type: 'fixt', id: f.id }; ui.elevWall = f.wall; }
  else if (ui.shapeGhost) { const g = ui.shapeGhost; ui.shapeGhost = null; placeShape(k.slice(6), null, g); }
  else { const g = ui.ghost; ui.ghost = null; ui.ghostLib = null; placeCabinet(k, g); }
  ui.placing = keep; renderRoom();
}
function elevPoint(e) {
  const svg = $('#elev'), pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const m = svg.getScreenCTM(); return m ? pt.matrixTransform(m.inverse()) : { x: 0, y: 0 };
}
// Zoom the elevation to k times its fitted size, with drawing point wp under screen point m.
function elevZoomTo(k, wp, m) {
  const b = ui.elevBase, svg = $('#elev'); if (!b || !svg || b.wall !== ui.elevWall) return;
  const r = svg.getBoundingClientRect(), clamp = (v, a, z) => Math.max(a, Math.min(z, v));
  k = clamp(k, 1, 40);
  if (k <= 1.001) ui.elevZ = null;
  else {
    const upp = b.px / k;
    ui.elevZ = { wall: b.wall, k,
      cx: clamp(wp.x - (m.x - (r.left + r.width / 2)) * upp, b.x0, b.x0 + b.vbW),
      cy: clamp(wp.y - (m.y - (r.top + r.height / 2)) * upp, b.top, b.top + b.vbH) };
  }
  elevViewMove();
}
// 0.64.525: like the plan (planViewMove), panning and zooming the elevation move its viewBox; a zoom redraws once it stops.
function elevViewMove() {
  const b = ui.elevBase, svg = $('#elev'); if (!b || !svg || b.wall !== ui.elevWall) { renderElev(); return; }
  const z = ui.elevZ && ui.elevZ.wall === b.wall ? ui.elevZ : null, px0 = ui.elevPx, k = z ? z.k : 1;
  svg.setAttribute('viewBox', z ? `${z.cx - b.vbW / k / 2} ${z.cy - b.vbH / k / 2} ${b.vbW / k} ${b.vbH / k}` : `${b.x0} ${b.top} ${b.vbW} ${b.vbH}`);
  ui.elevPx = b.px / k;
  const zc = $('#elevzoom'); if (zc) zc.style.display = z ? '' : 'none';
  if (Math.abs(ui.elevPx - px0) > 1e-9 * Math.max(1, px0)) viewSettle('elev', () => renderElev());
}
// The + and - buttons zoom about the middle of the view; Fit goes back to the whole wall.
function elevZoomStep(f) {
  const b = ui.elevBase, svg = $('#elev'); if (!b || !svg) return;
  if (!f) { ui.elevZ = null; renderElev(); return; }
  const z = ui.elevZ && ui.elevZ.wall === b.wall ? ui.elevZ : null, r = svg.getBoundingClientRect();
  elevZoomTo((z ? z.k : 1) * f, z ? { x: z.cx, y: z.cy } : { x: b.x0 + b.vbW / 2, y: b.top + b.vbH / 2 }, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
}
function initElev() {
  const svg = $('#elev');
  // Two fingers pinch to zoom and drag to pan; one finger (or the mouse) on open wall pans once zoomed in.
  const touches = new Map(); let pinch = null;
  const pinchAt = () => { const [a, b] = [...touches.values()]; return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const panFrom = (x, y) => { const z = ui.elevZ && ui.elevZ.wall === ui.elevWall ? ui.elevZ : null; ui.edrag = { pan: true, x, y, z: z && { ...z }, moved: false }; };
  svg.addEventListener('pointerdown', e => {
    if (dnd) return;
    if (e.pointerType === 'touch') {
      if (e.isPrimary) { touches.clear(); pinch = null; }
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size > 1) {
        try { svg.setPointerCapture(e.pointerId); } catch (_) {}
        if (ui.edrag && !ui.edrag.pan) end(); ui.edrag = null; lastDown = null;
        const m = pinchAt(), z = ui.elevZ && ui.elevZ.wall === ui.elevWall ? ui.elevZ : null;
        pinch = { d: m.d, k: z ? z.k : 1, world: elevPoint({ clientX: m.x, clientY: m.y }) };
        return;
      }
    }
    if (ui.chainDim && typeof vChainClick === 'function') { const w = wall(ui.elevWall); if (w && vChainClick(e, w, elevSide(w))) return; }
    if (ui.placing && e.button === 2) { placeMode(null); return; }
    if (ui.placing && e.button === 0) { elevPlace(e); return; }
    const rz = e.target.closest('[data-rz]');
    if (rz && rzShow()) {
      try { svg.setPointerCapture(e.pointerId); } catch (_) {}
      const p = elevPoint(e), c = cab(ui.sel.id), w = wall(c.wall), t = elevSide(w) === 1 ? p.x : wg(w).L - p.x;
      ui.edrag = { resize: true, key: rz.dataset.rz, id: c.id, grab: rzGrab(c, rz.dataset.rz, t, -p.y), sx: p.x, sy: p.y, cx: e.clientX, cy: e.clientY, snap: JSON.stringify(S), live: false };
      return;
    }
    const gf = e.target.closest('[data-fixt]');
    if (gf && !ui.placing) {
      const f = fixtById(gf.dataset.fixt); if (!f) return;
      // 0.64.251: a double-click on a curtain or blind opens or closes it.
      if ((f.kind === 'curtain' || (typeof winCover === 'function' && winCover(f))) && isDouble(e) && softToggle(f)) return;
      select({ type: 'fixt', id: f.id });
      const p = elevPoint(e);
      try { svg.setPointerCapture(e.pointerId); } catch (_) {}
      ui.edrag = { fixt: f.id, sx: p.x, sy: p.y, cx: e.clientX, cy: e.clientY, off: f.off, elev: f.elev, snap: JSON.stringify(S), live: false };
      return;
    }
    // 0.64.441: a soffit picks itself (its wall's panel shows its boxes).
    const gso = e.target.closest('[data-sof]');
    if (gso && typeof sofPick === 'function') { sofPick(gso.dataset.sof); return; }
    const gs = e.target.closest('[data-shape]');
    if (gs) {
      const s = shapeById(gs.dataset.shape); if (!s) return;
      if (isDouble(e)) { editShape(s.id); return; }
      select({ type: 'shape', id: s.id });
      const p = elevPoint(e);
      try { svg.setPointerCapture(e.pointerId); } catch (_) {}
      ui.edrag = { shape: s.id, sx: p.x, sy: p.y, cx: e.clientX, cy: e.clientY, off: s.off, elev: s.elev, snap: JSON.stringify(S), live: false };
      return;
    }
    const g = e.target.closest('[data-cab]');
    // A click on open wall measures the opening there, wall to wall or to the nearest cabinet, end cap or top.
    // Dragging there instead pans the zoomed-in view.
    if (!g) {
      if (e.button === 0 && !ui.placing && !ui.drawWalls) { try { svg.setPointerCapture(e.pointerId); } catch (_) {} panFrom(e.clientX, e.clientY); ui.edrag.measure = elevPoint(e); }
      return;
    }
    const c = cab(g.dataset.cab); if (!c) return;
    ui.measure = null;
    if (ui.placeLight === 'strip') { toggleStrip(c.id); return; }
    if (e.shiftKey || e.ctrlKey || e.metaKey) { toggleMulti(c.id); return; }
    if (isDouble(e)) { openQuick(c.id); return; }
    select({ type: 'cab', id: c.id });
    const p = elevPoint(e);
    try { svg.setPointerCapture(e.pointerId); } catch (_) {}
    ui.edrag = { id: c.id, sx: p.x, sy: p.y, cx: e.clientX, cy: e.clientY, off: c.off, elev: c.elev, snap: JSON.stringify(S), live: false };
  });
  svg.addEventListener('pointerleave', () => { if (ui.placing && !dnd && (ui.ghost || ui.fixtGhost || ui.shapeGhost)) { ui.ghost = null; ui.ghostLib = null; ui.fixtGhost = null; ui.shapeGhost = null; renderElev(); } });
  svg.addEventListener('pointermove', e => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch) {
      if (touches.size < 2) return;
      const m = pinchAt(); elevZoomTo(pinch.k * m.d / pinch.d, pinch.world, m); return;
    }
    const d = ui.edrag;
    if (!d && ui.placing && !dnd) { elevPlaceGhost(e); renderElev(); return; }
    if (!d) return;
    // Picking a cabinet redraws the panels, which can move the drawing under the pointer: measure the drag from
    // where the press was on screen, in today's drawing, so a cabinet never jumps on the first move.
    if (d.cx !== undefined) { const p0 = elevPoint({ clientX: d.cx, clientY: d.cy }); d.sx = p0.x; d.sy = p0.y; }
    if (d.pan) {
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
      d.moved = true; if (!d.z) return;
      const b = ui.elevBase, upp = b.px / d.z.k, r = svg.getBoundingClientRect();
      elevZoomTo(d.z.k, { x: d.z.cx - (e.clientX - d.x) * upp, y: d.z.cy - (e.clientY - d.y) * upp }, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      return;
    }
    if (d.resize) {
      const p = elevPoint(e), c = cab(d.id), w = c && wall(c.wall); if (!w) return;
      if (!d.live && Math.abs(p.x - d.sx) < 1 && Math.abs(p.y - d.sy) < 1) return;
      d.live = true; const L = wg(w).L, g = d.grab || 0, t = (elevSide(w) === 1 ? p.x : L - p.x) - g, z = -p.y - g, step = e.shiftKey ? 0.0625 : 0.5;
      if (d.key === 'E') rzApply(c, 'E', t - c.off, step);
      else if (d.key === 'S') rzApply(c, 'S', c.off + c.w - t, step);
      else if (d.key === 'B') {
        const near = !e.shiftKey && rzBottomSnap(c, z);
        rzBottom(c, near ? near.v : z, near ? 0.0625 : step);
        $('#hint').textContent = `Off the floor ${fmtLen(c.elev)}, height ${fmtLen(c.h)}${near && Math.abs(c.elev - near.v) < 0.001 ? ', ' + near.why : ''}`;
      } else {
        let v = z - c.elev; const near = !e.shiftKey && rzHeightSnap(c, v); if (near) v = near.v;
        if (typeof ceilMax === 'function') v = Math.min(v, ceilMax(c) - c.elev);
        rzApply(c, 'H', v, near ? 0.0625 : step);
        if (near && Math.abs(c.h - near.v) < 0.001) { renderElev(); renderPlan(); $('#hint').textContent = `Height ${fmtLen(c.h)}, ${near.why}`; return; }
      }
      renderElev(); renderPlan(); return;
    }
    if (d.fixt) { fixtElevMove(d, elevPoint(e)); return; }
    if (d.shape) {
      const p = elevPoint(e), s = shapeById(d.shape); if (!s) return;
      const dx = p.x - d.sx, dz = -(p.y - d.sy);
      if (!d.live && Math.abs(dx) < 1 && Math.abs(dz) < 1) return;
      d.live = true;
      s.off = Math.round((d.off + (s.side === 1 ? dx : -dx)) * 4) / 4; s.elev = Math.max(0, Math.round((d.elev + dz) * 4) / 4);
      // Tops snap to sit on the cabinets below them.
      let best = Math.max(lay().snapReach, 10 * ui.elevPx);
      S.cabinets.forEach(k => { if (k.wall === s.wall) { const v = k.elev + k.h; if (Math.abs(v - (d.elev + dz)) < best) { best = Math.abs(v - (d.elev + dz)); s.elev = v; } } });
      renderElev(); renderPlan(); return;
    }
    const p = elevPoint(e), c = cab(d.id); if (!c) return;
    const dx = p.x - d.sx, dz = -(p.y - d.sy);
    if (!d.live && Math.abs(dx) < 1 && Math.abs(dz) < 1) return;
    d.live = true;
    // Uppers move up and down too, snapping to the tops and bottoms of other cabinets on the wall.
    const was = { off: c.off, elev: c.elev };
    if (c.cat === 'Wall') {
      let z = Math.max(0, Math.round((d.elev + dz) * 4) / 4), best = Math.max(lay().snapReach, 10 * ui.elevPx);
      S.cabinets.forEach(k => { if (k.id !== c.id && k.wall === c.wall) [k.elev, k.elev + k.h - c.h, k.elev + k.h].forEach(v => { if (Math.abs(v - (d.elev + dz)) < best) { best = Math.abs(v - (d.elev + dz)); z = v; } }); });
      c.elev = typeof ceilMax === 'function' ? Math.max(0, Math.min(z, r3(ceilMax(c) - c.h))) : z;
    }
    const want = snapOff(c, c.wall, c.side, d.off + (c.side === 1 ? dx : -dx), c.id, ui.elevPx);
    const off = findFree(c, c.wall, c.side, want, c.id);
    if (off === null) { c.off = was.off; c.elev = was.elev; } else c.off = Math.round(off * 1000) / 1000;
    renderElev(); renderPlan();
  });
  function end() {
    const d = ui.edrag; ui.edrag = null; if (!d) return;
    // 0.63.84 (Ayden 2026-11-26: "when clicking off the selected cabinet it doesnt stop the selection"): a click on open
    // wall or empty space lets go of what was picked, as in the plan and 3D, and still measures the opening there.
    if (d.pan) { if (!d.moved && d.measure) { if (ui.sel || (ui.multi || []).length) select(null); ui.measure = elevMeasure(d.measure.x, -d.measure.y); renderElev(); } return; }
    if (d.resize) { rzFinish(d); return; }
    if (d.live) { undoStack.push(d.snap); redoStack = []; save(); render(); }
  }
  // When one finger of a pinch lifts, the other one carries on as a pan.
  const up = e => {
    touches.delete(e.pointerId);
    if (!pinch) { end(); return; }
    if (touches.size >= 2) return;
    pinch = null; const [f] = [...touches.values()]; ui.edrag = null;
    if (f) panFrom(f.x, f.y);
  };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  onAllFingersUp(() => { touches.clear(); pinch = null; if (ui.edrag) end(); });
  svg.addEventListener('wheel', e => {
    e.preventDefault();
    const z = ui.elevZ && ui.elevZ.wall === ui.elevWall ? ui.elevZ : null;
    elevZoomTo((z ? z.k : 1) * (e.deltaY > 0 ? 1 / 1.15 : 1.15), elevPoint(e), { x: e.clientX, y: e.clientY });
  }, { passive: false });
  $('#elevwall').addEventListener('change', e => { ui.elevWall = e.target.value; renderElev(); });
}
// The touch Length box: what is typed shows on the wall being drawn; Enter draws it the way the last finger pointed.
document.addEventListener('input', e => { if (e.target.id === 'walllen' && ui.drawWalls) { ui.typed = e.target.value.trim(); renderPlan(); } });
document.addEventListener('keydown', e => {
  if (e.target.id !== 'walllen' || e.key !== 'Enter') return;
  e.preventDefault(); const t = parseLen(e.target.value);
  if (ui.drawing && isFinite(t) && t > 0) { ui.typed = e.target.value.trim(); commitWallSegment(); ui.typed = ''; const nb = $('#walllen'); if (nb) nb.value = ''; }
});
