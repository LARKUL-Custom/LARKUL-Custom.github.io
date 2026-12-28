/* ---------- Move and turn a whole island (0.64.721) ----------
   Ayden 2026-12-28 (his dad, trying it: "make islands more movable"). An island stands on an island line: a see-through
   line (w.hidden, or w.island from Mozaik) standing free in the room. Everything on it (cabinets on both sides, their
   tops, back panels, legs, the sink and faucet, stools) is placed along the line, so it all goes where the line goes.
   Root cause: the line could only be grabbed past the cabinets' ends, and dragging it slid it straight out from itself
   (moveWall keeps a wall's direction, for walls of the room); pressing a cabinet slid that one cabinet along the line or
   pulled it off onto another wall. There was no way to take the island anywhere else, or to turn it.
   Now one island move (islMove/islTurn) is used by: the move handle drawn on the picked island in the plan (drag it
   anywhere, grid steps; Shift: free), dragging the island line, Alt-drag on any of its cabinets, the arrow keys with
   the island line picked, and the Island box on the right (space to the walls and cabinets around it on each side,
   typed to move it; center between them; turn 90° either way or 180° about its middle).
   An island is every free island line whose things touch (an L island on two lines moves as one). Ceiling lights
   hanging over it (pendants, cans) go with it. Lines joined to room walls (a room open to the next, the hidden line
   between joined rooms) are walls of the room, not islands, and move as before. */
'use strict';

// Is w an island line standing free: see-through, not the line two joined rooms meet on, no other wall at its ends?
function islFree(w) {
  if (!w || !(w.hidden || w.island) || w.meetFor) return false;
  const ends = [[w.x1, w.y1], [w.x2, w.y2]];
  return !S.walls.some(k => k !== w && [[k.x1, k.y1], [k.x2, k.y2]].some(([a, b]) => ends.some(([x, y]) => Math.hypot(a - x, b - y) < 0.5)));
}
// The plan outline points of what stands on line w: its cabinets, and the line itself.
function islPts(w) {
  const pts = [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }];
  S.cabinets.forEach(c => { if (c.wall === w.id) { const P = cabPoly(c); if (P) pts.push(...P); } });
  return pts;
}
const islBoxOf = pts => planBox(pts);
const islTouch = (a, b, gap) => a.x0 <= b.x1 + gap && b.x0 <= a.x1 + gap && a.y0 <= b.y1 + gap && b.y0 <= a.y1 + gap;
// The island w is part of: { walls, box, cx, cy } (box = plan box of everything on it), or null when w is not an island.
function islandOf(w) {
  if (!islFree(w)) return null;
  const lines = S.walls.filter(islFree), boxes = new Map(lines.map(k => [k.id, islBoxOf(islPts(k))]));
  const grp = [w];
  for (let i = 0; i < grp.length; i++) lines.forEach(k => { if (!grp.includes(k) && islTouch(boxes.get(grp[i].id), boxes.get(k.id), 1)) grp.push(k); });
  const box = islBoxOf(grp.flatMap(islPts));
  return { walls: grp, box, cx: (box.x0 + box.x1) / 2, cy: (box.y0 + box.y1) / 2 };
}
// The island a cabinet stands on, or null.
const islandOfCab = c => (c && c.wall ? islandOf(wall(c.wall)) : null);
// The island picked in the plan: the picked island line, or the island of the picked cabinet.
function islPicked() {
  const s = ui.sel; if (!s) return null;
  if (s.type === 'wall') return islandOf(wall(s.id));
  if (s.type === 'cab') return islandOfCab(cab(s.id));
  return null;
}
// Ceiling lights over the island (inside its plan box, 2" round it).
const islLights = isl => (S.lights || []).filter(l => l.kind === 'ceiling' && Number.isFinite(+l.x) && Number.isFinite(+l.y)
  && l.x >= isl.box.x0 - 2 && l.x <= isl.box.x1 + 2 && l.y >= isl.box.y0 - 2 && l.y <= isl.box.y1 + 2);
// Where the island's lines and lights are now, to put them back while dragging (each drag step starts from here).
function islHold(isl) {
  return { ids: isl.walls.map(w => w.id), walls: isl.walls.map(w => ({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 })), lights: islLights(isl).map(l => ({ id: l.id, x: l.x, y: l.y })), cx: isl.cx, cy: isl.cy };
}
// Puts the held island back, moved by d and turned by deg (counterclockwise on the plan) about its middle.
function islPlace(h, d, deg) {
  const r = (deg || 0) * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
  // Plan y grows downward, so a counterclockwise turn on screen is clockwise in plan numbers.
  const tf = (x, y) => { const dx = x - h.cx, dy = y - h.cy; return { x: r3(h.cx + dx * cs + dy * sn + d.x), y: r3(h.cy - dx * sn + dy * cs + d.y) }; };
  h.ids.forEach((id, i) => {
    const w = wall(id), o = h.walls[i]; if (!w) return;
    const a = tf(o.x1, o.y1), b = tf(o.x2, o.y2); w.x1 = a.x; w.y1 = a.y; w.x2 = b.x; w.y2 = b.y;
  });
  h.lights.forEach(o => { const l = (S.lights || []).find(q => q.id === o.id); if (!l) return; const p = tf(o.x, o.y); l.x = p.x; l.y = p.y; });
}
function islMove(isl, d) { if (isl && (d.x || d.y)) islPlace(islHold(isl), d, 0); }
function islTurn(isl, deg) { if (isl && deg) islPlace(islHold(isl), { x: 0, y: 0 }, deg); }

/* ----- Space round it: to the nearest wall or floor cabinet on each side, the way a designer sets the aisles ----- */
const ISL_DIRS = { L: { x: -1, y: 0, l: 'Left' }, R: { x: 1, y: 0, l: 'Right' }, U: { x: 0, y: -1, l: 'Up the plan' }, D: { x: 0, y: 1, l: 'Down the plan' } };
// What the island can run into: shown walls, and base and tall cabinets not on it (uppers hang over the floor).
function islBlockers(isl) {
  const own = new Set(isl.walls.map(w => w.id)), out = [];
  S.walls.forEach(w => { if (!w.hidden && !w.island && !own.has(w.id)) out.push(wallPoly(w)); });
  S.cabinets.forEach(c => { if (c.wall && !own.has(c.wall) && c.cat !== 'Wall' && !(c.elev > 30)) { const P = cabPoly(c); if (P) out.push(P); } });
  return out;
}
// Free space from the island's plan box to the nearest blocker that way (rays across the box's side), or null.
function islSpace(isl, k, blk) {
  const D = ISL_DIRS[k], b = isl.box, along = D.x ? [b.y0, b.y1] : [b.x0, b.x1], N = 9;
  let best = Infinity;
  (blk || islBlockers(isl)).forEach(P => {
    for (let i = 0; i < N; i++) {
      const t = along[0] + (along[1] - along[0]) * (i + 0.5) / N, o = D.x ? { x: D.x > 0 ? b.x1 : b.x0, y: t } : { x: t, y: D.y > 0 ? b.y1 : b.y0 };
      for (let j = 0; j < P.length; j++) {
        const p = P[j], q = P[(j + 1) % P.length], ex = q.x - p.x, ey = q.y - p.y, den = D.x * ey - D.y * ex;
        if (Math.abs(den) < 1e-9) continue;
        const s = ((p.x - o.x) * ey - (p.y - o.y) * ex) / den, u = ((p.x - o.x) * D.y - (p.y - o.y) * D.x) / den;
        if (s >= -0.01 && u >= -1e-6 && u <= 1 + 1e-6 && s < best) best = s;
      }
    }
  });
  return Number.isFinite(best) ? r3(Math.max(0, best)) : null;
}
// Sets the space on side k to v by moving the island toward or away from what is there. '' or a message.
function islSetSpace(isl, k, v) {
  const now = islSpace(isl, k); if (now === null) return `Nothing stands ${ISL_DIRS[k].l.toLowerCase()} of the island to measure from.`;
  // What is nearest can change as it moves (a cabinet that only stood in front of part of it): measure again, a few times.
  const D = ISL_DIRS[k]; let m = now - v, at = isl;
  for (let i = 0; i < 4 && Math.abs(m) > 0.005; i++) {
    islMove(at, { x: D.x * m, y: D.y * m }); at = islandOf(wall(at.walls[0].id));
    const n = at && islSpace(at, k); if (n === null || !at) break; m = n - v;
  }
  return '';
}
// Centers the island between what is on its two sides across ('x') or up and down the plan ('y').
function islCenter(isl, ax) {
  const a = islSpace(isl, ax === 'x' ? 'L' : 'U'), b = islSpace(isl, ax === 'x' ? 'R' : 'D');
  if (a === null || b === null) return 'There is not something on both sides to center between.';
  if (Math.abs(b - a) < 0.02) return 'It is already centered.';
  let at = isl;
  for (let i = 0; i < 4 && at; i++) {
    const p = islSpace(at, ax === 'x' ? 'L' : 'U'), q = islSpace(at, ax === 'x' ? 'R' : 'D'); if (p === null || q === null) break;
    const m = (q - p) / 2; if (Math.abs(m) < 0.005) break;
    islMove(at, ax === 'x' ? { x: m, y: 0 } : { x: 0, y: m }); at = islandOf(wall(at.walls[0].id));
  }
  return '';
}

/* ----- The Island box (right panel, for a picked island cabinet or line) ----- */
function islandBox(isl) {
  if (!isl) return '';
  const blk = islBlockers(isl), W = r3(isl.box.x1 - isl.box.x0), H = r3(isl.box.y1 - isl.box.y0);
  const sp = k => { const v = islSpace(isl, k, blk); return `<label class="f"><span>${ISL_DIRS[k].l}</span>${v === null ? '<input type="text" disabled value="open" aria-label="' + ISL_DIRS[k].l + '">' : `<input type="text" class="num" data-islspace="${k}" value="${esc(fmtLen(v, 1))}" aria-label="Space ${ISL_DIRS[k].l.toLowerCase()} of the island">`}</label>`; };
  const b = (act, id, ic, l, t) => `<button class="btn sm" data-act="${act}" data-id="${id}" title="${t}">${icon(ic)}${l}</button>`;
  return `<div class="psec box islbox">${secHead('move', 'Island', 'teal')}
    <div class="note">${fmtLen(W, 1)} × ${fmtLen(H, 1)} on the plan. Moves as one: the cabinets on both sides, tops, back panels, legs, the sink and the lights over it.</div>
    <div class="eyebrow">Space to the nearest wall or cabinet</div>
    <div class="grid2">${sp('L')}${sp('R')}${sp('U')}${sp('D')}</div>
    <div class="row-actions">${b('isl-center', 'x', 'ends', 'Center left-right', 'Center the island between what is on its left and right')}${b('isl-center', 'y', 'ends', 'Center up-down', 'Center the island between what is above and below it on the plan')}</div>
    <div class="row-actions">${b('isl-turn', '90', 'undo', 'Turn 90° left', 'Turn the whole island a quarter turn counterclockwise about its middle')}${b('isl-turn', '-90', 'redo', 'Turn 90° right', 'Turn the whole island a quarter turn clockwise about its middle')}${b('isl-turn', '180', 'flip', 'Turn 180°', 'Turn the whole island end for end about its middle')}</div>
    <div class="note">Or drag the ✥ handle on the plan to put it anywhere (Shift: off the grid), Alt-drag any of its cabinets, or pick the island line and use the arrow keys.</div></div>`;
}
document.addEventListener('change', e => {
  const el = e.target; if (!el.matches || !el.matches('input[data-islspace]')) return;
  const isl = islPicked(), v = parseLen(el.value); if (!isl || !(v >= 0)) { render(); return; }
  let msg = ''; mutate(() => { msg = islSetSpace(isl, el.dataset.islspace, v); }); if (msg) flash(msg);
}, true);
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-act^="isl-"]'); if (!b || b.disabled) return;
  const isl = islPicked(); if (!isl) return;
  e.stopPropagation();
  let msg = '';
  if (b.dataset.act === 'isl-center') mutate(() => { msg = islCenter(isl, b.dataset.id); });
  else if (b.dataset.act === 'isl-turn') mutate(() => islTurn(isl, +b.dataset.id));
  if (msg) flash(msg);
}, true);

/* ----- On the plan: the move handle, dragging, arrow keys ----- */
// The ✥ handle in the middle of the picked island.
function islGripSVG(px) {
  if (ui.drawWalls || ui.placing || ui.printing || ui.viewMode !== 'plan') return '';
  const isl = islPicked(); if (!isl) return '';
  const r = 11 * px, x = isl.cx, y = isl.cy, a = 6 * px, h = 3 * px;
  const arrow = (dx, dy) => { const tx = x + dx * a, ty = y + dy * a, bx = x + dx * (a - h), by = y + dy * (a - h); return `M${x} ${y}L${tx} ${ty}M${bx - dy * h} ${by - dx * h}L${tx} ${ty}L${bx + dy * h} ${by + dx * h}`; };
  return `<g class="islgrip" data-islgrip="1"><title>Drag to move the whole island (Shift: off the grid)</title><circle class="handle" cx="${x}" cy="${y}" r="${r}" stroke-width="${1.5 * px}"/><path d="${[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => arrow(dx, dy)).join('')}" fill="none" stroke="currentColor" stroke-width="${1.6 * px}" stroke-linecap="round"/></g>`;
}
// A drag of the whole island, started at plan point p.
function islDragStart(isl, p) { return { mode: 'isl', hold: islHold(isl), p0: p, snap: JSON.stringify(S), live: false }; }
function islDragTo(d, p, free) {
  const gr = free ? 0 : (lay().grid > 0 ? lay().grid : 1), q = v => gr ? Math.round(v / gr) * gr : v;
  islPlace(d.hold, { x: q(p.x - d.p0.x), y: q(p.y - d.p0.y) }, 0);
}
// Arrow keys with the island line picked: 1/2" a press, Shift 1/16".
function islNudgeKey(e) {
  if (ui.viewMode !== 'plan' || !ui.sel || ui.sel.type !== 'wall') return false;
  const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!v) return false;
  const isl = islandOf(wall(ui.sel.id)); if (!isl) return false;
  e.preventDefault();
  const s = e.shiftKey ? 1 / 16 : 0.5; mutate(() => islMove(isl, { x: v[0] * s, y: v[1] * s }));
  return true;
}
