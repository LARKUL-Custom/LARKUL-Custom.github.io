// Stairs (0.64.107, Ayden 2026-12-01: "i also want stairs i can add so i can properly map out buildings, maybe we can
// have people go up the stairs into other rooms as well").
// A stair is an appliance-like piece on a wall of the room it starts in (kind 'stair'): straight, L-shaped (a landing,
// then the second flight turns out from the wall) or U-shaped (a landing, then back the other way). It climbs from this
// room's floor to the floor of the room it Leads up to, where it comes up through an opening in the floor (kind
// 'stairhole', on a wall of that room, made for it). Like a joined doorway, the stair and its opening put the two rooms
// together: the upstairs room stands over this one with the opening right over the stair, as high up as the stair
// climbs (house.js houseOf; M.z is how high a room's floor is). Walk climbs the stairs and carries on in the room
// upstairs (walk3d.js).
// Size is worked out from the steps: the floor-to-floor height, how many risers (7 3/4" at most each unless typed), the
// tread depth and the stair's width. Never on the cut list or the price (Ayden can ask for that later).
// The stair's own frame, used everywhere here: a runs along the wall from the left end to the right as seen from the
// room facing the wall, b out from the wall's face into the room, heights up from the floor.
'use strict';
const STAIR_SHAPES = [['straight', 'Straight'], ['L', 'L-shaped (turns at a landing)'], ['U', 'U-shaped (turns back at a landing)']];
const STAIR_KEYS = ['shape', 'sw', 'run', 'n', 'turn', 'h', 'up', 'rail'];
const STAIR_GAP = 4;          // between the two flights of a U stair
const STAIR_RISE = 7.75;      // the most each step goes up when the number of steps is left to work out
const isStair = f => !!f && (f.kind === 'stair' || f.kind === 'stairhole');
const stClamp = (v, a, b) => Math.max(a, Math.min(b, v));

function stairDims(s) {
  const h = Math.max(12, +s.h || 108), run = stClamp(+s.run || 10, 6, 18), sw = stClamp(+s.sw || 36, 18, 120);
  const n = stClamp(Math.round(+s.n) || Math.ceil(h / STAIR_RISE - 1e-6), 2, 60);
  const shape = s.shape === 'L' || s.shape === 'U' ? s.shape : 'straight';
  const n1 = shape === 'straight' ? n : stClamp(Math.round(+s.turn) || Math.ceil(n / 2), 1, n - 1);
  return { h, run, sw, n, r: h / n, shape, n1, n2: n - n1, up: s.up === 'L' ? 'L' : 'R', gap: STAIR_GAP, rail: s.rail === 'none' ? 'none' : 'open' };
}

// Everything about a stair's shape, in its own frame (a, b): W x D (its footprint), the flights (each tread and riser
// comes from them), the landing, the opening in the floor above (hole), where that opening needs a guard rail upstairs
// (guards) and the walking line for the plan arrow (path).
function stairGeo(s) {
  const d = stairDims(s), { run, sw, n, r, n1, n2, gap } = d;
  const fl = [], lands = [];
  let W, D, hole, guards, path;
  if (d.shape === 'straight') {
    W = (n - 1) * run; D = sw;
    fl.push({ p: [0, 0], dir: [1, 0], perp: [0, 1], k: n - 1, z0: 0, open: [sw] });
    hole = [[0, 0], [W, 0], [W, D], [0, D]];
    guards = [[[0, sw], [W, sw]], [[0, 0], [0, sw]]];
    path = [[0, sw / 2], [W, sw / 2]];
  } else if (d.shape === 'L') {
    const L1 = (n1 - 1) * run; W = L1 + sw; D = sw + (n2 - 1) * run;
    fl.push({ p: [0, 0], dir: [1, 0], perp: [0, 1], k: n1 - 1, z0: 0, open: [sw] });
    lands.push({ a0: L1, a1: W, b0: 0, b1: sw, top: n1 * r, rails: [[[W, 0], [W, sw]]] });
    fl.push({ p: [L1, sw], dir: [0, 1], perp: [1, 0], k: n2 - 1, z0: n1 * r, open: [0, sw] });
    if (n2 > 1) {
      hole = [[0, 0], [W, 0], [W, D], [L1, D], [L1, sw], [0, sw]];
      guards = [[[W, 0], [W, D]], [[L1, sw], [L1, D]], [[0, sw], [L1, sw]], [[0, 0], [0, sw]]];
    } else {
      hole = [[0, 0], [W, 0], [W, D], [0, D]];
      guards = [[[W, 0], [W, D]], [[0, sw], [L1, sw]], [[0, 0], [0, sw]]];
    }
    path = [[0, sw / 2], [L1 + sw / 2, sw / 2], [L1 + sw / 2, D]];
  } else {
    const L1 = (n1 - 1) * run, sh = Math.max(0, (n2 - 1) * run - L1), b2 = sw + gap;
    W = sh + L1 + sw; D = 2 * sw + gap;
    const ax = sh + L1 - (n2 - 1) * run;
    fl.push({ p: [sh, 0], dir: [1, 0], perp: [0, 1], k: n1 - 1, z0: 0, open: [sw] });
    lands.push({ a0: sh + L1, a1: W, b0: 0, b1: D, top: n1 * r, rails: [[[W, 0], [W, D]]] });
    fl.push({ p: [sh + L1, b2], dir: [-1, 0], perp: [0, 1], k: n2 - 1, z0: n1 * r, open: [0, sw] });
    if (ax > 0.5) {
      hole = [[0, 0], [W, 0], [W, D], [ax, D], [ax, b2], [0, b2]];
      guards = [[[W, 0], [W, D]], [[ax, D], [W, D]], [[0, b2], [ax, b2]], [[0, 0], [0, b2]]];
    } else {
      hole = [[0, 0], [W, 0], [W, D], [0, D]];
      guards = [[[W, 0], [W, D]], [[0, D], [W, D]], [[0, 0], [0, b2]]];
    }
    path = [[sh, sw / 2], [sh + L1 + sw / 2, sw / 2], [sh + L1 + sw / 2, b2 + sw / 2], [ax, b2 + sw / 2]];
  }
  // Going up to the left: everything mirrored end for end.
  const mx = d.up === 'L' ? a => W - a : a => a, mp = q => [mx(q[0]), q[1]];
  fl.forEach(f => { f.p = mp(f.p); if (d.up === 'L') f.dir = [-f.dir[0], f.dir[1]]; if (d.up === 'L') f.perp = [-f.perp[0], f.perp[1]]; });
  lands.forEach(l => { if (d.up === 'L') [l.a0, l.a1] = [W - l.a1, W - l.a0]; l.rails = l.rails.map(sg => sg.map(mp)); });
  return { d, W, D, flights: fl, lands, hole: hole.map(mp), guards: guards.map(sg => sg.map(mp)), path: path.map(mp) };
}
// A point of a flight: s along it from its first riser, t across it (0 to its width).
const stFlPt = (f, s, t) => [f.p[0] + f.dir[0] * s + f.perp[0] * t, f.p[1] + f.dir[1] * s + f.perp[1] * t];
// The treads of a stair as boxes in its frame: { a0, a1, b0, b1, top, land }.
function stairTreads(G) {
  const { run, sw, r } = G.d, out = [];
  G.flights.forEach(f => {
    for (let i = 1; i <= f.k; i++) {
      const p = stFlPt(f, (i - 1) * run, 0), q = stFlPt(f, i * run, sw);
      out.push({ a0: Math.min(p[0], q[0]), a1: Math.max(p[0], q[0]), b0: Math.min(p[1], q[1]), b1: Math.max(p[1], q[1]), top: f.z0 + i * r });
    }
  });
  G.lands.forEach(l => out.push({ a0: l.a0, a1: l.a1, b0: l.b0, b1: l.b1, top: l.top, land: true }));
  return out;
}

/* ---------- Where it is ---------- */
// The stair's frame in its room's plan: plan point of (a, b), and the frame's origin and directions.
function stairFrame(f, w) {
  w = w || wall(f.wall); if (!w) return null;
  const g = wg(w), h = (w.thick || 4) / 2, s = f.side === 1 ? 1 : -1;
  const pt = (a, b) => wallPt(w, g, s, s === 1 ? f.off + a : f.off + f.w - a, h + b);
  return { pt, o: pt(0, 0), u: s === 1 ? g.u : { x: -g.u.x, y: -g.u.y }, n: { x: g.n.x * s, y: g.n.y * s } };
}
// The same for a stair in room r (any room, not just the open one).
function stairFrameIn(r, f) { const w = (r.walls || []).find(x => x.id === f.wall); return w ? stairFrame(f, w) : null; }
// Where room B goes so that its stair piece g is right over (or under) piece f of room A: B's place in A's plan, with
// the height of its floor (z) over A's.
function stairJoinM(rA, f, rB, g) {
  const a = stairFrameIn(rA, f), b = stairFrameIn(rB, g); if (!a || !b) return null;
  const t = Math.atan2(a.u.y, a.u.x) - Math.atan2(b.u.y, b.u.x);
  const sq = v => Math.abs(v) < 1e-9 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-9 ? Math.sign(v) : v;
  const M = { c: sq(Math.cos(t)), s: sq(Math.sin(t)), x: 0, y: 0 }, p = m2pt(M, b.o.x, b.o.y);
  M.x = a.o.x - p.x; M.y = a.o.y - p.y;
  const st = f.kind === 'stair' ? f : g;
  M.z = (f.kind === 'stair' ? 1 : -1) * stairDims(st).h;
  return M;
}
// A stair and its opening upstairs only count as one where they really are one over the other in the scene.
function stairLiveAt(rA, f, MA, p, MB) {
  if (!MA || !MB) return false;
  const a = stairFrameIn(rA, f), b = stairFrameIn(p.r, p.g); if (!a || !b) return false;
  const qa = m2pt(MA, a.o.x, a.o.y), qb = m2pt(MB, b.o.x, b.o.y), st = f.kind === 'stair' ? f : p.g;
  return Math.hypot(qa.x - qb.x, qa.y - qb.y) < 2 && Math.abs(((MB.z || 0) - (MA.z || 0)) - (f.kind === 'stair' ? 1 : -1) * stairDims(st).h) < 1;
}

/* ---------- Size, links and the side panel ---------- */
// Sets its width and depth from its steps, and makes its other half (the opening upstairs, or the stair down) the same.
function stairFit(f) {
  if (!isStair(f)) return;
  const G = stairGeo(f); f.w = r3(G.W); f.d = r3(G.D); f.h = r3(G.d.h); f.elev = 0;
  const w = wall(f.wall); if (w) { const L = wg(w).L; f.off = r3(stClamp(f.off || 0, 0, Math.max(0, L - f.w))); }
  const p = doorPartner(f); if (!p) return;
  STAIR_KEYS.forEach(k => { if (f[k] === undefined) delete p.g[k]; else p.g[k] = f[k]; });
  p.g.w = f.w; p.g.d = f.d; p.g.elev = 0;
}
// A new opening for stair f in room r: on wall wid, else the wall with the same place in r's list as the stair's wall
// here (rooms drawn one over the other usually are), else r's longest wall. On the side facing into r.
function stairNewHole(f, r, wid) {
  const ws = (r.walls || []).filter(w => !w.hidden), i = S.walls.findIndex(w => w.id === f.wall);
  let w = wid ? ws.find(x => x.id === wid) : (r.walls || [])[i];
  if (!w || w.hidden || wg(w).L < f.w - 0.01) w = ws.slice().sort((a, b) => wg(b).L - wg(a).L)[0];
  if (!w) return null;
  const g = wg(w), L = g.L, m = roomMid(r), side = m && ((m.x - w.x1) * g.n.x + (m.y - w.y1) * g.n.y) < 0 ? -1 : 1;
  const o = { id: uid('fx'), kind: 'stairhole', lib: 'st-hole', wall: w.id, side, off: r3(stClamp(f.off || 0, 0, Math.max(0, L - f.w))), w: f.w, d: f.d, h: f.h, elev: 0 };
  STAIR_KEYS.forEach(k => { if (f[k] !== undefined) o[k] = f[k]; });
  (r.fixtures = r.fixtures || []).push(o);
  return o;
}
// Leads up to (a stair) or Comes up from (an opening): links the other room's half back, or makes the opening upstairs.
function stairLink(f, roomId) {
  const here = S.roomId, old = roomById(f.leadsTo);
  if (old) (old.fixtures || []).forEach(g => { if (g.leadsDoor === f.id) { delete g.leadsTo; delete g.leadsDoor; } });
  // An opening upstairs left with no stairs is taken out (a hole in the floor with nothing coming up through it).
  if (old && f.kind === 'stair') stairDropHoles(old);
  delete f.leadsTo; delete f.leadsDoor;
  const r = roomById(roomId); if (!r || roomId === here) return;
  f.leadsTo = roomId;
  const want = f.kind === 'stair' ? 'stairhole' : 'stair', list = (r.fixtures || []).filter(g => g.kind === want);
  let g = list.find(x => x.leadsDoor === f.id) || list.find(x => !roomById(x.leadsTo));
  if (!g && f.kind === 'stair') g = stairNewHole(f, r);
  if (!g) return;
  g.leadsTo = here; g.leadsDoor = f.id; f.leadsDoor = g.id;
  if (f.kind === 'stair') stairFit(f); else withRoom(r, () => stairFit(g));
}
// Which opening upstairs the stair comes up through: any opening of that room, or a new one on one of its walls.
function stairMeetOpts(f) {
  const r = roomById(f.leadsTo); if (!r) return [];
  const want = f.kind === 'stair' ? 'stairhole' : 'stair', wn = w => 'Wall ' + ((r.walls || []).indexOf(w) + 1);
  const opts = (r.fixtures || []).filter(g => g.kind === want).map(g => {
    const w = (r.walls || []).find(x => x.id === g.wall), to = g.id !== f.leadsDoor && g.leadsDoor && roomById(g.leadsTo);
    return { v: g.id, l: `${want === 'stair' ? 'Stairs' : 'Opening'} on ${w ? wn(w) : 'no wall'}${to ? ` (now goes to ${to.name})` : ''}` };
  });
  if (f.kind === 'stair') (r.walls || []).filter(w => !w.hidden && wg(w).L >= f.w - 0.01).forEach(w => opts.push({ v: 'new:' + w.id, l: `New opening on ${wn(w)}` }));
  return f.leadsDoor && opts.some(o => o.v === f.leadsDoor) ? opts : [{ v: '', l: 'Pick where in ' + r.name }, ...opts];
}
function stairMeet(f, v) {
  const here = S.roomId, r = roomById(f.leadsTo); if (!r || r.id === here) return;
  const old = (r.fixtures || []).find(x => x.id === f.leadsDoor);
  if (old && old.leadsDoor === f.id) { delete old.leadsTo; delete old.leadsDoor; }
  delete f.leadsDoor;
  if (f.kind === 'stair') stairDropHoles(r, v);
  if (!v) return;
  const g = v.startsWith('new:') ? (f.kind === 'stair' ? stairNewHole(f, r, v.slice(4)) : null) : (r.fixtures || []).find(x => x.id === v);
  if (!g) return;
  const was = roomById(g.leadsTo), wd = was && (was.fixtures || []).find(x => x.id === g.leadsDoor);
  if (wd && wd.leadsDoor === g.id && wd !== f) delete wd.leadsDoor;
  g.leadsTo = here; g.leadsDoor = f.id; f.leadsDoor = g.id;
  if (f.kind === 'stair') stairFit(f); else withRoom(r, () => stairFit(g));
}
// Takes out the openings in room r that no stairs come up through any more (keep: one about to be picked).
function stairDropHoles(r, keep) {
  r.fixtures = (r.fixtures || []).filter(g => g.kind !== 'stairhole' || g.id === keep || (roomById(g.leadsTo) && (roomById(g.leadsTo).fixtures || []).some(x => x.id === g.leadsDoor && x.leadsDoor === g.id)));
}
// A stair field typed in the side panel or the item bar (forms.js). True when it was a stair field.
function stairSet(o, field, v) {
  if (!isStair(o)) return false;
  if (field === 'leadsTo') { stairLink(o, v); return true; }
  if (field === 'leadsDoor') { stairMeet(o, v); return true; }
  if (field === 'n' || field === 'turn') { if (+v > 0) o[field] = Math.round(+v); else delete o[field]; }
  else if (field === 'h' || field === 'sw' || field === 'run') { if (!(+v > 0)) return true; o[field] = +v; if (field === 'h' && o.n && !(v / o.n <= 9)) delete o.n; }
  else if (field === 'shape' || field === 'up' || field === 'rail') { o[field] = v; if (field === 'shape') delete o.turn; }
  else return false;
  stairFit(o);
  return true;
}
// The other half (and the room it's in) of a stair or an opening.
function stairOther(f) { const p = doorPartner(f); return p && isStair(p.g) ? p : null; }
// The rooms a stair can lead up to (any other room), or an opening can come up from.
function stairRoomOpts(f) { return [{ v: '', l: 'Nowhere yet' }, ...S.rooms.filter(r => r.id !== S.roomId).map(r => ({ v: r.id, l: r.name }))]; }
function stairSays(f) {
  const d = stairDims(f), G = stairGeo(f), treads = d.n - (d.shape === 'straight' ? 1 : 2);
  return `${d.n} steps up of ${fmtLen(r3(d.r))}, ${treads} treads ${fmtLen(d.run)} deep${d.shape !== 'straight' ? ' and a landing' : ''}. Takes ${fmtLen(r3(G.W))} along the wall and ${fmtLen(r3(G.D))} out from it.`;
}
// The side panel's stair part (fixtProps in fixtures.js shows it in place of the usual sizes).
function stairProps(f) {
  const R = 'fixt:' + f.id, d = stairDims(f), up = f.kind === 'stair', other = stairOther(f);
  const to = roomById(f.leadsTo), flr = up ? 'Floor to floor (how high it climbs)' : 'Floor to floor (from the floor below)';
  const meet = to && `<div title="${up ? `Where in ${esc(to.name)} the stairs come up: the two rooms are put one over the other there. Pick a new one to make an opening on that wall (slide it to the right spot in that room).` : `Which stairs in ${esc(to.name)} come up here.`}">${fld(up ? 'Comes up at' : 'Stairs', R, 'leadsDoor', other ? f.leadsDoor : '', 'select', { options: stairMeetOpts(f), wide: true })}</div>`;
  return `<div class="psec box">${secHead('ruler', up ? 'Stairs' : 'Opening for stairs', 'teal')}
    <div class="grid2">${fld('Shape', R, 'shape', d.shape, 'select', { options: STAIR_SHAPES.map(([v, l]) => ({ v, l })), wide: true })}
    ${fld('Stair width', R, 'sw', d.sw, 'len')}${fld(flr, R, 'h', d.h, 'len')}
    ${fld('Steps up (risers)', R, 'n', d.n, 'int')}${fld('Tread depth', R, 'run', d.run, 'len')}
    ${d.shape !== 'straight' ? fld('Landing after step', R, 'turn', d.n1, 'int') : ''}
    ${fld('Goes up toward', R, 'up', d.up, 'select', { options: [{ v: 'R', l: 'The right' }, { v: 'L', l: 'The left' }] })}
    ${fld('Railing', R, 'rail', d.rail, 'select', { options: [{ v: 'open', l: 'On the open sides' }, { v: 'none', l: 'None' }] })}
    ${fld('From the wall start', R, 'off', f.off, 'len')}</div>
    <div class="note">${esc(stairSays(f))} Left and right as seen from the room, facing the wall.</div>
    ${S.rooms.length > 1 ? fld(up ? 'Leads up to' : 'Comes up from', R, 'leadsTo', to ? f.leadsTo : '', 'select', { options: stairRoomOpts(f), wide: true }) : `<div class="note">Add the room upstairs (Rooms), then pick it here: the stairs lead up into it and Walk climbs them.</div>`}
    ${meet || ''}
    ${other ? `<div class="note">${up ? `${esc(other.r.name)} sits ${fmtLen(d.h)} up, over this room, with its opening over these stairs.` : `${esc(other.r.name)} is ${fmtLen(d.h)} down; its stairs come up through this opening.`} Walk goes ${up ? 'up' : 'down'} them into it.</div>
      <div class="row-actions"><button class="btn sm" data-act="room-open" data-id="${esc(other.r.id)}">${icon(up ? 'up' : 'down')}Open ${esc(other.r.name)}</button></div>` : ''}</div>`;
}
// The item bar's stair boxes.
function stairBar(o, R) {
  const d = stairDims(o), sel = (label, f, val, options) => `<label class="ib-f${f === 'shape' || f === 'leadsTo' ? ' ib-wide' : ''}"><span>${label}</span>${ctl(R, f, val, 'select', { options, label })}</label>`;
  const box = (label, f, val, t = 'len') => `<label class="ib-f"><span>${label}</span>${ctl(R, f, val, t, { label })}</label>`;
  return `${sel('Shape', 'shape', d.shape, STAIR_SHAPES.map(([v, l]) => ({ v, l: l.replace(/ \(.*/, '') })))}${box('Width', 'sw', d.sw)}${box('Floor to floor', 'h', d.h)}${box('Steps', 'n', d.n, 'int')}${sel('Goes up to', 'up', d.up, [{ v: 'R', l: 'Right' }, { v: 'L', l: 'Left' }])}${S.rooms.length > 1 ? sel(o.kind === 'stair' ? 'Leads up to' : 'Comes up from', 'leadsTo', roomById(o.leadsTo) ? o.leadsTo : '', stairRoomOpts(o)) : ''}`;
}
// Deleting one half takes the other's link off; deleting the stairs takes their opening upstairs with them.
function stairDel(f) {
  const p = stairOther(f); if (!p) return;
  if (f.kind === 'stair') p.r.fixtures = (p.r.fixtures || []).filter(x => x !== p.g);
  else { delete p.g.leadsTo; delete p.g.leadsDoor; }
}

/* ---------- Plan ---------- */
function stairPlanSVG(f, cls, id) {
  const F = stairFrame(f); if (!F) return '';
  const G = stairGeo(f), up = f.kind === 'stair', P = q => F.pt(q[0], q[1]), pts = a => polyPts(a.map(P));
  const ln = (p, q, c) => { const a = P(p), b = P(q); return `<line class="${c} nss" x1="${r3(a.x)}" y1="${r3(a.y)}" x2="${r3(b.x)}" y2="${r3(b.y)}"/>`; };
  let s = '';
  if (up) {
    s += `<polygon class="${cls} fx-stair nss" points="${pts(G.hole)}"${id}/>`;
    stairTreads(G).forEach(t => { s += `<polygon class="fx-tread${t.land ? ' land' : ''} nss" points="${pts([[t.a0, t.b0], [t.a1, t.b0], [t.a1, t.b1], [t.a0, t.b1]])}" pointer-events="none"/>`; });
  } else {
    s += `<polygon class="${cls} fx-stairhole nss" points="${pts(G.hole)}"${id}/>`;
    G.guards.forEach(([p, q]) => { s += ln(p, q, 'fx-guard'); });
  }
  // The walking line, with its arrow at the top end (going up here, down from the opening upstairs).
  const path = up ? G.path : G.path.slice().reverse(), pp = path.map(P);
  s += `<polyline class="fx-walkln nss" points="${polyPts(pp)}" pointer-events="none"/>`;
  const e = pp[pp.length - 1], e0 = pp[pp.length - 2], L = Math.hypot(e.x - e0.x, e.y - e0.y) || 1, ux = (e.x - e0.x) / L, uy = (e.y - e0.y) / L, k = Math.min(6, G.d.sw / 5);
  s += `<polygon class="fx-arrow nss" points="${polyPts([e, { x: e.x - ux * k * 1.6 - uy * k * 0.7, y: e.y - uy * k * 1.6 + ux * k * 0.7 }, { x: e.x - ux * k * 1.6 + uy * k * 0.7, y: e.y - uy * k * 1.6 - ux * k * 0.7 }])}" pointer-events="none"/>`;
  const st = pp[0], fs = Math.min(13 * (ui.px || 0.1), G.d.sw * 0.3);
  const a = Math.atan2(pp[1].y - st.y, pp[1].x - st.x) * 180 / Math.PI, ang = a > 90 || a <= -90 ? a + 180 : a;
  const lx = st.x + ux * 0 + (pp[1].x - st.x) / (Math.hypot(pp[1].x - st.x, pp[1].y - st.y) || 1) * Math.min(14, G.d.run * 1.4), ly = st.y + (pp[1].y - st.y) / (Math.hypot(pp[1].x - st.x, pp[1].y - st.y) || 1) * Math.min(14, G.d.run * 1.4);
  s += `<text class="lbl fx-lbl" x="${r3(lx)}" y="${r3(ly)}" font-size="${r3(fs)}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${r3(ang)} ${r3(lx)} ${r3(ly)})" pointer-events="none">${up ? 'UP' : 'DN'}</text>`;
  return s;
}

/* ---------- Elevation: the stair seen from the room, facing its wall ---------- */
function stairElevSVG(f, x, cls) {
  if (f.kind !== 'stair') return '';
  const G = stairGeo(f), n3 = v => Math.round(v * 1000) / 1000;
  let s = '';
  // Each tread and the landing filled down to the floor (nearest last, so it shows over the flight behind it), its
  // edge on top, and the stepped outline of each flight that runs along the wall.
  const T = stairTreads(G).sort((p, q) => p.b1 - q.b1);
  T.forEach(t => { s += `<rect class="fx-stairel nss" x="${n3(x + t.a0)}" y="${n3(-t.top)}" width="${n3(t.a1 - t.a0)}" height="${n3(t.top)}"/><rect class="fx-line nss" x="${n3(x + t.a0)}" y="${n3(-t.top)}" width="${n3(t.a1 - t.a0)}" height="1"/>`; });
  G.flights.forEach(fl => {
    if (Math.abs(fl.dir[0]) < 0.5) return;
    const a0 = stFlPt(fl, 0, 0)[0], ds = fl.dir[0] * G.d.run;
    let d = `M${n3(x + a0)} ${n3(-fl.z0)}`;
    for (let i = 1; i <= fl.k; i++) d += `V${n3(-(fl.z0 + i * G.d.r))}H${n3(x + a0 + ds * i)}`;
    s += `<path class="fx-line nss" d="${d}V${n3(-(fl.z0 + (fl.k + 1) * G.d.r))}"/>`;
  });
  // The handrail over each flight along the wall.
  if (G.d.rail !== 'none') G.flights.forEach(fl => {
    if (fl.k < 1 || Math.abs(fl.dir[0]) < 0.5) return;
    const a0 = stFlPt(fl, 0, 0)[0], a1 = stFlPt(fl, fl.k * G.d.run, 0)[0];
    s += `<path class="fx-line nss" d="M${n3(x + a0)} ${n3(-(fl.z0 + G.d.r + 34))}L${n3(x + a1)} ${n3(-(fl.z0 + (fl.k + 1) * G.d.r + 34))}"/>`;
  });
  return s + `<rect class="ev-hit" x="${n3(x)}" y="${n3(-G.d.h)}" width="${n3(G.W)}" height="${n3(G.d.h)}"/>`;
}

/* ---------- 3D ---------- */
const stairMats = () => stairMats.m || (stairMats.m = {
  tread: new THREE.MeshStandardMaterial({ color: 0xa8744a, roughness: 0.55 }),
  riser: new THREE.MeshStandardMaterial({ color: 0xf1efe9, roughness: 0.85 }),
  rail: new THREE.MeshStandardMaterial({ color: 0x5a3a24, roughness: 0.5 }),
  post: new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 0.7 }),
});
// A box from point p to point q (in the group's x, y, z), w across and h up (as level as it can be).
function stairBeam3(p, q, w, h, m) {
  const P = new THREE.Vector3(...p), Q = new THREE.Vector3(...q), L = P.distanceTo(Q); if (L < 0.01) return null;
  const X = Q.clone().sub(P).normalize(), up = Math.abs(X.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Vector3().crossVectors(X, up).normalize(), Y = new THREE.Vector3().crossVectors(Z, X).normalize();
  const me = new THREE.Mesh(new THREE.BoxGeometry(L, h, w), m);
  me.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  me.position.copy(P).add(Q).multiplyScalar(0.5);
  return me;
}
// A railing along a line (a, b points of the frame) whose top runs from height z0 to z1: posts at both ends,
// balusters in between standing on base(t) (t 0 to 1 along the line), and the handrail on top.
function stairRail3(grp, p, q, z0, z1, base, m, every = 4.5) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 1) return;
  const hr = stairBeam3([p[0], z0, p[1]], [q[0], z1, q[1]], 2.5, 2.25, m.rail); if (hr) grp.add(hr);
  const n = Math.max(1, Math.round(L / every));
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = p[0] + (q[0] - p[0]) * t, b = p[1] + (q[1] - p[1]) * t, top = z0 + (z1 - z0) * t - 1.1, bot = base(t);
    const post = i === 0 || i === n, wd = post ? 3.5 : 1.25, ht = post ? top - bot + 4 : top - bot;
    if (ht > 0.5) grp.add(box3(wd, ht, wd, post ? m.rail : m.post, a, bot + ht / 2, b, false));
  }
}
// The stairs (in their room) or the opening upstairs (its guard rails and, below the floor, nothing: the room below
// draws the stairs). In the wall group of the stair (x = a, z = b).
function stair3(v, f, w, hot) {
  const G = stairGeo(f), { run, sw, r } = G.d, m = hot ? { tread: hot, riser: hot, rail: hot, post: hot } : stairMats(), grp = wallGroup(w, f.side, f.side === 1 ? f.off : f.off + f.w);
  const walkOn = o => { o.userData.walkOn = 1; return o; };
  if (f.kind === 'stairhole') {
    if (G.d.rail !== 'none') G.guards.forEach(([p, q]) => stairRail3(grp, p, q, 36, 36, () => 0, m));
    v.root.add(grp); return grp;
  }
  // Treads (1" thick, the walking surface) and the landing on a block down to the floor.
  stairTreads(G).forEach(t => {
    grp.add(walkOn(box3(t.a1 - t.a0, 1, t.b1 - t.b0, m.tread, (t.a0 + t.a1) / 2, t.top - 0.5, (t.b0 + t.b1) / 2, false)));
    if (t.land) grp.add(walkOn(box3(t.a1 - t.a0 - 0.02, t.top - 1, t.b1 - t.b0 - 0.02, m.riser, (t.a0 + t.a1) / 2, (t.top - 1) / 2, (t.b0 + t.b1) / 2, false)));
  });
  G.flights.forEach(fl => {
    // Risers: one at the front of each tread, and the last one up to the landing or the floor above.
    for (let i = 1; i <= fl.k + 1; i++) {
      const s0 = i === 1 ? 0 : (i - 1) * run - 0.75, s1 = s0 + 0.75, zb = fl.z0 + (i - 1) * r, zt = fl.z0 + i * r - 1;
      if (zt - zb < 0.1) continue;
      const p = stFlPt(fl, s0, 0), q = stFlPt(fl, s1, sw);
      grp.add(walkOn(box3(Math.abs(q[0] - p[0]), zt - zb, Math.abs(q[1] - p[1]), m.riser, (p[0] + q[0]) / 2, (zb + zt) / 2, (p[1] + q[1]) / 2, false)));
    }
    if (fl.k < 1) return;
    // Stringers along both sides and the sloped ceiling under the flight.
    const S0 = 0, S1 = fl.k * run, n0 = fl.z0 + r, n1 = fl.z0 + (fl.k + 1) * r;
    [0.75, sw - 0.75].forEach(t => {
      const p = stFlPt(fl, S0, t), q = stFlPt(fl, S1, t), o = stairBeam3([p[0], n0 - 4.5, p[1]], [q[0], n1 - 4.5, q[1]], 1.5, 11, m.riser);
      if (o) grp.add(o);
    });
    const pm = stFlPt(fl, S0, sw / 2), qm = stFlPt(fl, S1, sw / 2), so = stairBeam3([pm[0], n0 - 10.5, pm[1]], [qm[0], n1 - 10.5, qm[1]], sw, 1, m.riser);
    if (so) grp.add(so);
    // Handrails on the open sides.
    if (G.d.rail !== 'none') fl.open.forEach(t => {
      const tt = t < sw / 2 ? 1.5 : sw - 1.5, p = stFlPt(fl, S0 + run * 0.5, tt), q = stFlPt(fl, S1 - 0.5, tt);
      const zs = s => fl.z0 + r + s * r / run, sA = run * 0.5, sB = S1 - 0.5;
      // Each baluster stands on the tread under it.
      const base = t => fl.z0 + (Math.min(fl.k - 1, Math.floor((sA + (sB - sA) * t) / run)) + 1) * r;
      stairRail3(grp, p, q, zs(sA) + 34, zs(sB) + 34, base, m, run / 2);
    });
  });
  if (G.d.rail !== 'none') G.lands.forEach(l => l.rails.forEach(([p, q]) => stairRail3(grp, p, q, l.top + 36, l.top + 36, () => l.top, m)));
  // Where the floor above is higher than this room's ceiling: the sides of the opening between the two.
  const ch = Math.max(...S.walls.map(x => x.height || 96));
  if (G.d.h > ch + 0.5) G.hole.forEach((p, i) => {
    const q = G.hole[(i + 1) % G.hole.length], o = stairBeam3([p[0], (ch + G.d.h) / 2, p[1]], [q[0], (ch + G.d.h) / 2, q[1]], 0.5, G.d.h - ch, m.riser);
    if (o) { o.userData.noBounds = true; grp.add(o); }
  });
  v.root.add(grp); return grp;
}
// The openings of this room's stairs in its own plan (for the ceiling here and the floor upstairs).
function stairHoles(kind) {
  return (S.fixtures || []).filter(f => f.kind === kind).map(f => { const F = stairFrame(f); return F ? stairGeo(f).hole.map(q => F.pt(q[0], q[1])) : null; }).filter(Boolean);
}
// A floor with the stairs' openings cut out (outline pts in plan, holes in plan), top at y: a room upstairs. thick > 0:
// a slab that deep (its edges in the walls' look), so the floor between two storeys shows from outside.
function stairFloor3(pts, holes, y, look, thick = 0, edge = null) {
  const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, -p.y)));
  holes.forEach(h => sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p.x, -p.y)))));
  const g = thick > 0 ? new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false, curveSegments: 1 }) : new THREE.ShapeGeometry(sh), uv = g.attributes.uv;
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys), W = Math.max(...xs) - x0 || 1, H = Math.max(...ys) - y0 || 1;
  if (thick > 0) g.translate(0, 0, -thick);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - x0) / W, (uv.getY(i) + y0 + H) / H);
  const m = look(g, W, H), me = new THREE.Mesh(g, thick > 0 && edge ? [m, edge] : m);
  me.rotation.x = -Math.PI / 2; me.position.y = y; me.userData.noBounds = true; me.receiveShadow = true;
  return me;
}
// The floor of a room that stands on another (upstairs in a house): its own floor at its level, the stairs' openings cut
// out, as deep as the floor between (up to 12"). Walk stands on it (walkOn).
function stairRoomFloor3(v, deep = 0) {
  const ws = S.walls.filter(w => !w.hidden); if (!ws.length) return;
  const loop = typeof roomLoop === 'function' ? roomLoop() : null, t = Math.max(4, ...ws.map(w => +w.thick || 4)) / 2;
  const xs = ws.flatMap(w => [w.x1, w.x2]), ys = ws.flatMap(w => [w.y1, w.y2]);
  let pts = loop && loop.length > 2 ? loop.map(([x, y]) => ({ x, y })) : [{ x: Math.min(...xs) - t, y: Math.min(...ys) - t }, { x: Math.max(...xs) + t, y: Math.min(...ys) - t }, { x: Math.max(...xs) + t, y: Math.max(...ys) + t }, { x: Math.min(...xs) - t, y: Math.max(...ys) + t }];
  // A closed room's floor reaches the outside faces of its walls.
  if (loop && loop.length > 2 && typeof ClipperLib !== 'undefined') {
    const SC = 1000, o = new ClipperLib.ClipperOffset(2, 0.25), res = new ClipperLib.Paths();
    o.AddPath(pts.map(p => ({ X: Math.round(p.x * SC), Y: Math.round(p.y * SC) })), ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon); o.Execute(res, t * SC);
    if (res.length === 1) pts = res[0].map(p => ({ x: p.X / SC, y: p.Y / SC }));
  }
  const wm = R3 ? realWall3(1) : flat3(cssVar('--wall3d'));
  const me = stairFloor3(pts, stairHoles('stairhole'), 0.01, stairFloorLook, Math.max(0, Math.min(12, deep)), wm);
  me.userData.walkOn = 1; me.userData.layer = 'floor';
  v.root.add(me);
}
function stairFloorLook(g, W, H) {
  const fpk = typeof texPickOf === 'function' && texPickOf('floor');
  if (R3 && !fpk) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W / 96, uv.getY(i) * H / 96); }
  return floorLook3(R3 ? realFloor3() : flat3(cssVar('--floor3d')), g, W, H);
}
// The usual floor round a room (well past its walls) with the openings for stairs from below cut out: a room upstairs
// on its own in the 3D view.
function stairPadFloor3(v, pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const pad = Math.max(120, 0.6 * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)));
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
  v.root.add(stairFloor3([{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], stairHoles('stairhole'), -0.02, stairFloorLook));
}
