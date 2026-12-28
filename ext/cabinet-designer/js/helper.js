// Drawing helper (0.64.133, Ayden 2026-12-01: "i want a really good logic system so when i draw up cabinets it will know
// what im doing and will help where it can unless i turn it off, like look at the hood designer image you sent me, the
// inside supports go through the front, i want that gone").
// One place for the checks that watch the drawing as it is made. Each rule looks for one kind of mistake and, where the
// right answer is plain, fixes it. Every rule has its own setting:
//   Fix for me    the helper fixes it as soon as it shows up (one Undo takes the edit and the fix back together)
//   Just tell me  it is listed on the Helper tab (and before Print, CNC and the quote) with a Fix button
//   Off           not checked
// and the whole helper has one on/off switch (Helper tab, or H). Off, nothing is checked or fixed. Kept on this computer.
// The rules (HELP_RULES) reuse what the program already knows: the build check (buildcheck.js asmCab, every part placed in
// 3D and checked),  the overlap check (layout.js jobOverlaps), the ceiling line
// (mainui.js ceilMax / keepOffCeiling), each cabinet's build warnings (build.js buildParts) and Mozaik products' parts.
'use strict';

const HELP_RULES = [
  { id: 'build', label: 'Build check: does it go together', def: 'tell',
    help: 'Every cabinet in the room is built part by part in 3D: holes meet holes, hinge cups meet their plates, slides meet the drawer boxes, shelf pins line up, panels fill their openings and no two parts sit in the same space (a support through a hood front, a rib through a skin). Its own build warnings come too (front rows taller than the cabinet, a door with nothing to hinge on).' },
  { id: 'gaps', label: 'Small gaps between cabinets', def: 'fix',
    help: 'Two cabinets side by side with a gap under 1/2" between them (a typing slip, not a filler) are slid together.' },
  { id: 'ceiling', label: 'Cabinets above the ceiling', def: 'fix',
    help: 'A cabinet that goes past the ceiling line (less the room\'s gap off the ceiling) comes down under it: uppers move down, cabinets on the floor get shorter.' },
  { id: 'overlap', label: 'Cabinets running into each other', def: 'tell',
    help: 'A cabinet that runs into a wall, another cabinet or an appliance. Fix slides it to the nearest free spot on its wall.' },
  { id: 'uppers', label: 'Wall cabinets too close to the countertop', def: 'tell',
    help: 'A wall cabinet over a base cabinet that hangs less than 15" over the countertop. Fix raises it to 18" over the countertop when the ceiling leaves room.' },
  // 0.64.213 (Ayden 2026-12-04: "Built-in checks before a job loads ... overlaps, uppers hitting windows, missing fridge
  // panels and gaps in a run. Right now I check those with outside scripts"): three more, run on every room when a job opens.
  { id: 'window', label: 'Cabinets in front of a window', def: 'tell',
    help: 'A wall or tall cabinet that covers part of a window (casing included), or a countertop that sits above the window sill.' },
  { id: 'fridge', label: 'Fridge with an open side and no panel', def: 'tell',
    help: 'A fridge (or the deep cabinet over a fridge space) with no wall, tall cabinet or panel beside it. Fix puts in the full-height fridge panels.' },
  { id: 'rungap', label: 'Open gaps in a run', def: 'tell',
    help: 'Two cabinets, or a cabinet and a wall, with an open gap between them from 1/2" up to the size in Settings › Shop (6"), with no filler or appliance in it.' },
  { id: 'deadcorner', label: 'Dead corners that can be a blind corner', def: 'tell',
    help: 'An inside corner the base runs both stop short of, where the plain door or drawer base beside it plus the empty corner makes a blind corner with 12" to 24" of doors, and the other run stops 1/2" to 6" past its face. Fix puts in the blind corner (it keeps that base\'s fronts, materials and hardware), takes out a corner filler there and fills the gap on the other wall.' },
  { id: 'rangetop', label: 'Drawers under a pro rangetop', def: 'fix',
    help: 'A pro rangetop\'s burner box and knob panel hang about 8-3/4" under the countertop, so the base under it can\'t have a drawer or door up there. Its top row is left open (no front: the rangetop\'s own knob panel fills it) as deep as the rangetop hangs, and the rows under it share the rest.' },
  { id: 'cutoff', label: 'Cutouts that run off their part', def: 'fix',
    help: 'A cut through a part that runs past the part\'s edge (a hood insert cutout wider than the hood\'s bottom would cut the bottom in two). On a hood the insert cutout is made narrower to leave 1" of bottom each side.' },
];
const HELP_MODES = [['fix', 'Fix for me'], ['tell', 'Just tell me'], ['off', 'Off']];
const HELP_KEY = () => (typeof KEY !== 'undefined' ? KEY : 'cd') + '.helper';
let helpPrefs = null;
function helpLoad() {
  if (helpPrefs) return helpPrefs;
  let o = {}; try { o = JSON.parse(localStorage.getItem(HELP_KEY()) || '{}') || {}; } catch (_) { o = {}; }
  helpPrefs = { on: o.on !== false, rules: { ...(o.rules || {}) } };
  return helpPrefs;
}
function helpSave() { try { localStorage.setItem(HELP_KEY(), JSON.stringify(helpLoad())); } catch (_) {} }
const helperOn = () => helpLoad().on;
// The rule's setting: 'fix', 'tell' or 'off' (always 'off' with the helper switched off).
function helpMode(id) {
  const p = helpLoad(); if (!p.on) return 'off';
  const r = HELP_RULES.find(x => x.id === id); return p.rules[id] || (r ? r.def : 'off');
}

/* ---------- Build check ---------- */
// Every cabinet is built part by part in 3D and checked (buildcheck.js asmCab: holes meet holes, hinge cups meet plates,
// slides meet drawer boxes, shelf pins line up, no two parts in the same space, panels fill their openings). Mozaik
// products (hoods, fillers...) bring their own parts placed in 3D, so they get the part clash check below.
// Answers are kept per cabinet until something that could change its build changes.
const helpBuildMemo = new Map();
function helpBuildSig(c) {
  try { return JSON.stringify([c, curRoom().settings || {}, curRoom().params || {}, S.job.defaults || {}, S.materials.length, S.doorStyles.length, S.hardware.length, S.matTemplates]); } catch (_) { return null; }
}
// lazy: answer only from what is kept; a cabinet not checked yet goes in the queue (checked a few at a time while the
// program is idle, then the screen is drawn again) and null comes back.
const helpQueue = new Map(); let helpQT = null;
// 0.64.569 (Ayden 2026-12-18: "it doesnt startup nice"): the answers are also kept on this computer between sessions, by
// a 64-bit hash of the same signature and this version of the program (manifest.json), so the job that opens again
// (nearly every start) has nothing left to check. A new version starts the kept answers over.
const helpDisk = { ver: null, m: null, t: null };
const helpDiskKey = () => (typeof KEY !== 'undefined' ? KEY : 'cd') + '.buildcheck';
const helpHash = s => { let a = 2166136261, b = 0x9e3779b9; for (let i = 0; i < s.length; i++) { const k = s.charCodeAt(i); a = Math.imul(a ^ k, 16777619); b = Math.imul(b ^ k, 0x85ebca6b) ^ (b >>> 13); } return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36) + '.' + s.length.toString(36); };
if (typeof fetch === 'function' && typeof localStorage === 'object') fetch('manifest.json').then(r => r.ok ? r.json() : null).then(mf => {
  if (!mf || !mf.version) return;
  let o = null; try { o = JSON.parse(localStorage.getItem(helpDiskKey()) || 'null'); } catch (_) { o = null; }
  helpDisk.ver = mf.version; helpDisk.m = o && o.ver === mf.version && o.m && typeof o.m === 'object' ? o.m : {};
}).catch(() => {});
function helpDiskGet(sig) { const v = helpDisk.m && sig ? helpDisk.m[helpHash(sig)] : null; return Array.isArray(v) ? v : null; }
function helpDiskPut(sig, v) {
  if (!helpDisk.m || !sig) return;
  helpDisk.m[helpHash(sig)] = v;
  clearTimeout(helpDisk.t);
  helpDisk.t = setTimeout(() => {
    const ks = Object.keys(helpDisk.m); if (ks.length > 4000) ks.slice(0, ks.length - 4000).forEach(k => delete helpDisk.m[k]);
    try { localStorage.setItem(helpDiskKey(), JSON.stringify({ ver: helpDisk.ver, m: helpDisk.m })); } catch (_) {}
  }, 3000);
}
function helpBuild(c, lazy) {
  const sig = helpBuildSig(c), m = sig && helpBuildMemo.get(c.id);
  if (m && m.sig === sig) return m.v;
  const kept = helpDiskGet(sig); if (kept) { helpBuildMemo.set(c.id, { sig, v: kept }); return kept; }
  if (lazy && sig) { helpQueue.set(c.id, S.roomId); helpKick(); return null; }
  let v = [], warn = null;
  try {
    if (c.moz && typeof mozRun === 'function') v = helpMozClashes(c).map(t => ({ text: t }));
    else if (typeof asmCab === 'function' && !c.noCut) {
      const r = asmCab(c); warn = r.warn || null; // 0.64.569: the build asmCab made, not a second one
      // 45° and 90° corners: the assembly doesn't place the return leg's side yet (its holes read as off the part, and its
      // shelf pins as unmatched), so those two are left out until it does.
      const ang = c.corner && (c.corner.type === 'diag' || c.corner.type === 'l');
      v = (r.problems || []).filter(t => !(ang && /\(end \(return\)\)|^Shelf pins|shelf heights have/.test(t))).map(t => ({ text: t }));
    }
    if (typeof buildParts === 'function' && !c.noCut) [...new Set(warn || buildParts(c).warn || [])].forEach(t => v.push({ text: t }));
  } catch (e) { v = [{ text: 'The build check could not build this one (' + String(e && e.message || e).slice(0, 80) + ')' }]; }
  if (helpBuildMemo.size > 5000) helpBuildMemo.clear();
  if (sig) { helpBuildMemo.set(c.id, { sig, v }); helpDiskPut(sig, v); }
  return v;
}
// 0.64.407 (Ayden 2026-12-14: the 3D stutters while a job loads): the checks ran in 40 ms bursts with 15 ms gaps, so for
// the first seconds of a job (3.6 s of checks on Argil) the 3D got a frame in only between bursts. They now run only in
// the moments the screen has nothing to draw (requestIdleCallback), one cabinet at least each time so they still finish.
// 0.64.569 (Ayden 2026-12-18: "it doesnt startup nice, or swap tabs the first time nice"): a job that opens queues every
// cabinet of every room (Covered Bridge: 88, ~5 s of checks), and the 2 s idle timeout made them run anyway while the
// program was still opening and the first clicks came in, each check 50-330 ms the click had to wait behind. They now
// wait until 1.5 s after the last click, key or wheel (and the program's first 2 s), never run when input is waiting,
// and only fall back to running regardless after 10 s with no idle moment at all.
let helpInputAt = typeof performance === 'object' ? performance.now() + 500 : 0;
if (typeof document === 'object') ['pointerdown', 'keydown', 'wheel'].forEach(t => document.addEventListener(t, () => { helpInputAt = performance.now(); }, { capture: true, passive: true }));
const helpInputWaiting = () => { try { return !!(navigator.scheduling && navigator.scheduling.isInputPending && navigator.scheduling.isInputPending()); } catch (_) { return false; } };
const helpIdle = f => typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 10000 }) : setTimeout(() => f(null), 15);
function helpKick() {
  if (helpQT) return;
  helpQT = setTimeout(() => helpIdle(function step(dl) {
    // 0.64.454 (Ayden 2026-12-16: "Walk is still super stuttery"): a walk changes nothing in the job, and one cabinet's
    // check can take 80 ms (Covered Bridge), a dropped frame every time one ran while walking. They wait for the walk to end.
    if (typeof WALK === 'object' && WALK.on) { setTimeout(() => helpIdle(step), 1000); return; }
    const quiet = performance.now() - helpInputAt;
    if (quiet < 1500 && !(dl && dl.didTimeout)) { setTimeout(() => helpIdle(step), 1500 - quiet + 50); return; }
    const t0 = performance.now(), left = () => !helpInputWaiting() && (dl && !dl.didTimeout ? dl.timeRemaining() > 4 : performance.now() - t0 < 12);
    let n = 0;
    // 0.64.631: each batch in one neighbour window (layout.js nearWindow), as on the screen: the same answers, far fewer walks.
    nearWindow(() => { for (const [id, rid] of helpQueue) {
      if (n && !left()) break;
      helpQueue.delete(id); n++;
      const r = (S.rooms || []).find(x => x.id === rid); if (!r) continue;
      withRoom(r, () => { const c = S.cabinets.find(x => x.id === id); if (c) helpBuild(c); });
    } });
    if (helpQueue.size) { helpIdle(step); return; }
    helpQT = null; helpMemoClear();
    if (typeof renderDock === 'function') renderDock();
  }), 60);
}
const helpPending = () => helpQueue.size;

// Mozaik product parts as solids in the product's frame (mm: x right, y back from the front, z up). A kerfed skin is bent
// over the ribs it covers, so only flat parts are checked.
function helpSolids(r, Wmm) {
  const out = [];
  r.parts.forEach((q, i) => {
    if (!(q.qty > 0) || q.group === 'metal' || !q.outline || q.outline.length < 3 || q.virt) return;
    if (typeof mozSkin === 'function' && mozSkin(r, q, Wmm)) return;
    // 0.64.713 (hoods.md C6): a part Mozaik lists but never places (21RHDXB4230's door panels at 0,0,0) isn't assembled.
    if (typeof mozLoose === 'function' && mozLoose(r, i)) return;
    if (!(q.L > 0.5 && q.W > 0.5)) return; // works out to no size: not cut (mozBuildParts), howBuilt says so
    const T = r.mats && r.mats[i] ? r.mats[i].thick * 25.4 : q.T;
    // Holes cut through the part (an inset door's window) are open: nothing there for a part to run into. Their outlines
    // are the bit's centre line, so the hole is that much bigger all round (tool: its radius, mm).
    const look = typeof mozLook === 'function' ? mozLook(r, q) : null;
    out.push({ q, i, R: mozRot(q.ang, q.axes), P: q.pos, poly: q.outline, T, holes: look ? look.holes.map(o => ({ pts: o.pts, rad: hpToolRad(o) })) : [] });
  });
  return out;
}
const hpIn = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
const hpEdge = (p, P) => { let d = Infinity; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)); d = Math.min(d, Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)); } return d; };
const hpW = (s, x, y, z) => ({ x: s.R[0][0] * x + s.R[0][1] * y + s.R[0][2] * z + s.P.x, y: s.R[1][0] * x + s.R[1][1] * y + s.R[1][2] * z + s.P.y, z: s.R[2][0] * x + s.R[2][1] * y + s.R[2][2] * z + s.P.z });
const hpL = (s, p) => { const d = { x: p.x - s.P.x, y: p.y - s.P.y, z: p.z - s.P.z }; return { x: s.R[0][0] * d.x + s.R[1][0] * d.y + s.R[2][0] * d.z, y: s.R[0][1] * d.x + s.R[1][1] * d.y + s.R[2][1] * d.z, z: s.R[0][2] * d.x + s.R[1][2] * d.y + s.R[2][2] * d.z }; };
// The radius of the bit that cuts a Mozaik path (its outline is the bit's centre line), mm.
function hpToolRad(o) {
  try { const t = typeof mozToolFor === 'function' ? mozToolFor(o, typeof peTools === 'function' ? peTools() : []) : null, d = t && typeof peToolDia === 'function' ? +peToolDia(t) : 0; if (d > 0) return d * 25.4 / 2; } catch (_) { /* default below */ }
  return 0.375 * 25.4 / 2;
}
// Inside a hole cut through the part: inside its centre line, or within the bit's radius of it.
const hpInHole = (l, h) => hpIn(l, h.pts) || hpEdge(l, h.pts) < h.rad;
// Points spread over a part's middle layer, each with how far in from the part's edge it is. Points in the part's own
// holes (an inside panel's window) are left out: there is no material there to run into anything (hoods.md C4).
function hpSamples(s) {
  const xs = s.poly.map(p => p.x), ys = s.poly.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const st = Math.max(4, Math.min(10, Math.sqrt((x1 - x0) * (y1 - y0) / 1200))), pts = [];
  for (let x = x0 + st / 2; x < x1; x += st) for (let y = y0 + st / 2; y < y1; y += st) {
    const l = { x, y }; if (!hpIn(l, s.poly) || (s.holes || []).some(h => hpInHole(l, h))) continue;
    pts.push({ inset: hpEdge(l, s.poly), end: x1 - x0 >= y1 - y0 ? Math.min(x - x0, x1 - x) : Math.min(y - y0, y1 - y), w: hpW(s, x, y, s.T / 2) });
  }
  return pts;
}
// Pairs of parts that share space past a joint: material of one sits inside the other, further in from its own edge than
// the other part is thick (a dado, rabbet or mitred corner only goes that far). { 'A|B': mm deepest overlap }
// A part too narrow to have points that far in (a 1" rail, a nosing, a cleat) is tested on its middle instead, away from its
// ends: it can only sit in a dado by its edge or end (or mitre at its end), so its middle inside the other part is a clash
// (hoods.md C4c, Charlie 2-tone's Top Frame). name(i): what to call part i (default its name).
function helpPartClashes(r, Wmm, name) {
  const so = helpSolids(r, Wmm), out = {};
  so.forEach(a => {
    const smp = hpSamples(a), mid = smp.length ? Math.max(...smp.map(p => p.inset)) : 0;
    so.forEach(b => {
      if (b === a) return;
      const need = Math.min(b.T + 3, mid - 1), narrow = need < b.T + 3;
      if (!(need > 2)) return;
      // A narrow part square to the other one at its edge is a corner Mozaik draws overlapped (a 1" filler door on its end).
      const sq = narrow && Math.abs(a.R[0][2] * b.R[0][2] + a.R[1][2] * b.R[1][2] + a.R[2][2] * b.R[2][2]) < 0.7;
      let n = 0, deep = 0;
      smp.forEach(pt => {
        if (pt.inset < need || (narrow && pt.end < b.T + 3)) return;
        const l = hpL(b, pt.w); if (l.z < 1 || l.z > b.T - 1 || !hpIn(l, b.poly) || b.holes.some(h => hpInHole(l, h))) return;
        const d = hpEdge(l, b.poly); if (d < 1 || (sq && d < a.T + 3)) return;
        n++; deep = Math.max(deep, narrow ? pt.inset : pt.inset - b.T);
      });
      if (n >= 3) { const k = [name ? name(a.i) : a.q.name, name ? name(b.i) : b.q.name].sort().join('|'); out[k] = Math.max(out[k] || 0, deep); }
    });
  });
  return out;
}
// A Mozaik product's clashes that its library version doesn't have (Mozaik's own drawings take some liberties, so a clash
// the product has at its library size and settings is how it is drawn, not something this drawing broke).
const helpMozBase = new Map();
function helpMozClashes(c) {
  const r = mozRun(c); if (!r || (typeof mozFolded === 'function' && mozFolded(r))) return [];
  const now = helpPartClashes(r, c.w * 25.4); if (!Object.keys(now).length) return [];
  const l = c.libId && typeof libItem === 'function' && libItem(c.libId), base = {};
  const bk = [c.moz, l ? [l.w, l.h, l.d].join('x') : ''].join('|');
  let b0 = helpMozBase.get(bk);
  if (!b0) {
    b0 = {};
    [{ ...c, mozPrm: {} }, l ? { ...c, w: l.w, h: l.h, d: l.d, mozPrm: {} } : null].filter(Boolean).forEach(x => { const rb = mozRun(x); if (rb) Object.assign(b0, helpPartClashes(rb, x.w * 25.4)); });
    helpMozBase.set(bk, b0);
  }
  Object.assign(base, b0);
  // Ayden wants to know even when Mozaik drew it that way (a hood's supports through its front), so those are listed too,
  // saying the product itself needs fixing.
  return Object.entries(now).map(([k, d]) => { const [a, b] = k.split('|'); return `${a} and ${b} share ${fmtLen(r3(d / 25.4))}" of the same space${k in base ? ' (the product in the library does this too: fix it there)' : ''}`; });
}

/* ---------- The checks ---------- */
// What each rule finds in the open room (or every room with all). Each: { rule, c, room, text, fix?: () => void }.
const HELP_GAP = 0.5, HELP_UPPER_WANT = 18, HELP_RT_DROP = 8.75;
// 0.64.213: from Settings › Shop.
const helpShop = (k, d) => typeof shopVal === 'function' ? +shopVal(k) : d;
const helpUpperMin = () => helpShop('upperMin', 15);
const helpName = c => `${c.name || 'Cabinet'} ${typeof cabTag === 'function' && !c._sel ? cabTag(c) : ''}`.trim();
const helpSame = (a, b) => a.wall === b.wall && a.side === b.side;
const helpCtTop = c => c.h + (c.elev || 0) + (typeof ctThick === 'function' ? ctThick(c) : 1.5);
// 0.64.213: wall and tall cabinets in front of a window (the window's size takes in its casing), and countertops above
// its sill. A window is in the wall, so cabinets on either face count.
function helpWindowFinds(cabs) {
  const out = [], wins = (typeof fixtList === 'function' ? fixtList() : S.fixtures || []).filter(f => f.kind === 'window' && f.wall && wall(f.wall) && +f.w > 0 && +f.h > 0);
  wins.forEach(f => {
    const a0 = +f.off, a1 = a0 + +f.w, z0 = +f.elev || 0, z1 = z0 + +f.h, nm = f.name || 'window';
    cabs.forEach(c => {
      if (c.wall !== f.wall || c.made === 'pocketdoors') return;
      const along = Math.min(a1, c.off + c.w) - Math.max(a0, c.off); if (!(along > 0.5)) return;
      if (c.cat === 'Base' && !c.noTop) {
        const ct = helpCtTop(c), over = ct - z0;
        if (over > 0.25 && (c.elev || 0) < z0) out.push({ c, what: `its countertop sits ${fmtLen(r3(over))}" above the sill of the ${nm}` });
        return;
      }
      const up = Math.min(z1, (c.elev || 0) + c.h) - Math.max(z0, c.elev || 0); if (!(up > 0.5)) return;
      out.push({ c, what: `covers ${fmtLen(r3(along))}" × ${fmtLen(r3(up))}" of the ${nm}` });
    });
  });
  return out;
}
// 0.64.213: a fridge (or the deep upper over a fridge space on a bid job) with a side nothing covers: no wall, tall cabinet,
// panel or tall filler within 1". Fix puts in the fridge panels (madeprod.js addFridgePanels), as Layout › Fridge panels does.
function helpFridgeFinds() {
  // Fridge panels turned off (Layout › Fridge panels, or a bid drawn Exactly): none are missing.
  if (typeof fridgeOpenings !== 'function' || (typeof lay === 'function' && !lay().fridgePanels)) return [];
  const out = [], ops = fridgeOpenings(), ups = new Set(ops.flatMap(o => o.up.map(k => k.id)));
  ops.forEach(o => {
    const top = Math.max(84, o.fx ? +o.fx.h || 0 : 0, ...o.up.map(k => k.elev + k.h)), spec = { d: 24, outset: 0, elev: 0, h: top };
    const near = obstacles(o.wall, o.side, spec, null).filter(b => !(o.fx && b.id === o.fx.id) && !o.up.some(k => k.id === b.id));
    const open = [-1, 1].filter(dir => {
      const edge = dir < 0 ? o.a0 : o.a1;
      return !near.some(b => { const gap = dir < 0 ? edge - b.a1 : b.a0 - edge; if (gap < -0.01 || gap > 1.01) return false;
        if (b.kind === 'wall') return true; if (b.kind !== 'cab') return false; if (ups.has(b.id)) return true;
        const k = cab(b.id); return !!k && (k.made === 'panel' || k.made === 'privacy' || (k.h >= 70 && (k.elev || 0) < 1)); });
    });
    if (!open.length) return;
    const c = o.up[0] || (o.fx ? { id: o.fx.id, name: o.fx.name || 'Fridge', _sel: 'fixt' } : null); if (!c) return;
    const sides = (o.side === 1) === (open.length === 1 && open[0] < 0) ? 'left' : 'right', fx = o.fx;
    out.push({ c, what: `${o.fx ? 'the fridge' : 'the fridge space under it'} has ${open.length > 1 ? 'both sides' : 'its ' + sides + ' side'} open with no panel`,
      fix: () => { const r = curRoom(); if (r && typeof addFridgePanels === 'function') addFridgePanels(r, fx || undefined); } });
  });
  return out;
}
// 0.64.213: open gaps in a run from 1/2" up to Settings › Shop › Gaps in a run (6"): between two cabinets at the same
// height, or between a cabinet and a wall with no filler there. Each gap is found once (from the cabinet on its low side).
// Gaps under 1/2" are the Small gaps rule; an appliance in the gap is what stands next, so it isn't a gap.
function helpRunGaps(cabs) {
  const out = [], mx = helpShop('runGapMax', 6); if (!(mx > HELP_GAP)) return out;
  cabs.forEach(c => {
    // Cabinets only: shop-made pieces (shelves, panels, legs) and Mozaik products (fillers, hoods, shelves) stand where drawn.
    if (c.made || c.moz) return;
    [-1, 1].forEach(dir => {
      const n = typeof nearestAt === 'function' && nearestAt(c, dir); if (!n || !(n.gap >= HELP_GAP - 0.01 && n.gap <= mx + 0.01)) return;
      const end = (dir < 0) === (c.side === 1) ? 'L' : 'R';
      if (n.kind === 'wall') {
        if (fillersOf(c).some(f => f.end === end) || hasPanel(c, end)) return;
        out.push({ c, what: `${fmtLen(r3(n.gap))}" open to the wall on its ${end === 'L' ? 'left' : 'right'} (no filler)` });
        return;
      }
      if (n.kind !== 'cab' || dir < 0) return;
      const o = S.cabinets.find(x => x.id === n.id); if (!o || o.autoOf || !helpSame(c, o) || (typeof isFloatShelf === 'function' && isFloatShelf(o)) || (o.made && o.made !== 'panel')) return;
      if (fillersOf(c).some(f => f.end === end) || fillersOf(o).some(f => f.end !== end)) return;
      out.push({ c, what: `${fmtLen(r3(n.gap))}" open gap to the next cabinet (${(typeof cabTag === 'function' && cabTag(o)) || o.name})`, key: `${fmtLen(r3(n.gap))}" open gap to the next cabinet` });
    });
  });
  return out;
}
function helpRoomFinds(room, lazy, noBuild) {
  const out = [], add = (rule, c, what, fix) => { if (helpMode(rule) !== 'off' && !(noBuild && rule === 'build')) out.push({ rule, c, room, what, text: `${helpName(c)}: ${what}`, fix }); };
  const cabs = S.cabinets.filter(c => c.wall && wall(c.wall) && c.made !== 'pocketdoors' && !c.autoOf);
  if (helpMode('gaps') !== 'off') cabs.forEach(c => {
    // Only the gap on the cabinet's far end, so each gap is found once; something on the other side is a cabinet too.
    const n = typeof nearestAt === 'function' && nearestAt(c, 1); if (!n || n.kind !== 'cab' || !(n.gap > 0.01 && n.gap < HELP_GAP)) return;
    const o = S.cabinets.find(x => x.id === n.id); if (!o || o.autoOf === c.id || c.autoOf === o.id || !helpSame(c, o)) return;
    if (Math.abs((o.outset || 0) - (c.outset || 0)) > 0.01) return;
    add('gaps', c, `${fmtLen(r3(n.gap))}" gap to ${helpName(o)}`, () => { o.off = r3(o.off - n.gap); });
  });
  if (helpMode('ceiling') !== 'off' && typeof ceilMax === 'function') cabs.forEach(c => {
    const m = ceilMax(c); if (!isFinite(m) || !(c.elev + c.h > m + 0.01)) return;
    add('ceiling', c, `goes ${fmtLen(r3(c.elev + c.h - m))}" past the ceiling line`, () => keepOffCeiling(c));
  });
  if (helpMode('overlap') !== 'off' && typeof conflicts === 'function') cabs.forEach(c => {
    if (!conflicts(c)) return;
    add('overlap', c, `runs into a wall, a cabinet or an appliance`, () => { if (typeof settle === 'function') settle(c); });
  });
  if (helpMode('uppers') !== 'off') cabs.filter(c => cabKind(c) === 'Wall' && !hoodKind(c) && !c.made).forEach(u => {
    const under = cabs.filter(b => b.cat === 'Base' && helpSame(b, u) && Math.min(b.off + b.w, u.off + u.w) - Math.max(b.off, u.off) > 1 && !b.made);
    if (!under.length) return;
    const top = Math.max(...under.map(helpCtTop)), gap = u.elev - top;
    // 0.64.202: one standing on the top (a hutch, open shelving on the counter) is meant to.
    if (!(gap > 0.25 && gap < helpUpperMin() - 0.01)) return;
    add('uppers', u, `${fmtLen(r3(gap))}" over the countertop`, () => {
      const want = r3(top + Math.max(HELP_UPPER_WANT, helpUpperMin())), m = typeof ceilMax === 'function' ? ceilMax(u) : Infinity;
      u.elev = r3(Math.min(want, isFinite(m) ? m - u.h : want));
    });
  });
  if (helpMode('window') !== 'off') helpWindowFinds(cabs).forEach(x => add('window', x.c, x.what));
  if (helpMode('fridge') !== 'off') helpFridgeFinds().forEach(x => add('fridge', x.c, x.what, x.fix));
  if (helpMode('rungap') !== 'off') helpRunGaps(cabs).forEach(x => { add('rungap', x.c, x.what); if (x.key && out.length && out[out.length - 1].c === x.c) out[out.length - 1].key = x.key; });
  if (helpMode('deadcorner') !== 'off' && typeof deadCorners === 'function') deadCorners().forEach(d => {
    if (!d.plan) return;
    const p = d.plan;
    add('deadcorner', p.nb, `with the dead corner beside it, can be a ${dcLen(p.W)} blind corner (${dcLen(p.open)} of doors)`, () => { const q = deadCorners().find(x => x.plan && x.plan.nb.id === p.nb.id); if (q) dcApply(q.plan); });
  });
  // 0.64.202 (Ayden 2026-12-03, Covered Bridge range wall: "all the gas burners are coming through the top drawer ...
  // like the knobs"): the rangetop model hangs HELP_RT_DROP under the top's surface (fixtures.js puts it 1-1/4" above).
  if (helpMode('rangetop') !== 'off') (S.fixtures || []).filter(f => f.cooktop && f.mount === 'apron' && f.wall).forEach(f => {
    const mid = f.off + f.w / 2, c = cabs.find(b => b.cat === 'Base' && b.wall === f.wall && b.side === f.side && mid >= b.off && mid <= b.off + b.w && Array.isArray(b.rows) && b.rows.length && !b.made);
    if (!c) return;
    const need = Math.ceil((HELP_RT_DROP - (typeof ctThick === 'function' ? ctThick(c) : 1.5)) * 4) / 4, t = c.rows[0];
    if (t.type === 'open' && (+t.h || 0) >= need - 0.01) return;
    add('rangetop', c, `its top ${t.type === 'door' ? 'door' : t.type === 'drawer' ? 'drawer' : 'front'} is behind the rangetop's knob panel and burner box (they hang ${fmtLen(need)}" into the cabinet)`, () => {
      const fl = { type: 'open', h: need, count: 1 };
      if (t.type !== 'open' && +t.h > 0 && (t.count || 1) === 1 && c.rows.length > 1 && +t.h <= need + 4) c.rows[0] = fl; else if (t.type === 'open') c.rows[0] = fl; else c.rows.unshift(fl);
    });
  });
  if (helpMode('cutoff') !== 'off' && typeof mozOffPart === 'function') S.cabinets.filter(c => c.moz).forEach(c => {
    const o = mozOffPart(mozRun(c)); if (!o.length) return;
    const hood = typeof hoodFitCut === 'function' && typeof isHood === 'function' && isHood(c) && typeof hoodCutKey === 'function' && hoodCutKey(c);
    add('cutoff', c, `a cut runs ${fmtLen(r3(Math.max(...o.map(x => x.over)) / 25.4))}" past the edge of the ${o[0].name}`, hood ? () => hoodFitCut(c) : null);
  });
  if (helpMode('build') !== 'off' && !noBuild) S.cabinets.forEach(c => (helpBuild(c, lazy) || []).forEach(x => add('build', c, x.text)));
  return out;
}
// Kept while nothing changes (the tab, its count and the print box all ask on every redraw).
// 0.64.585: one kept answer for this room and one for every room. The Helper tab asks for both on each redraw, so a
// single kept answer was always the other one and both were worked out again every time (Covered Bridge 30 ms a redraw);
// and while cabinets still wait for their build check (all through a walk) nothing was kept at all. The number still
// waiting is part of the key now, so each answer is worked out again as the checks come in.
let helpMemo = { room: { k: '', v: null }, all: { k: '', v: null } };
function helpMemoClear() { helpMemo = { room: { k: '', v: null }, all: { k: '', v: null } }; }
function helpFinds(all) {
  if (!helperOn()) return [];
  let k = '';
  try { k = [all ? 'all' : S.roomId, helpPending(), JSON.stringify(helpLoad().rules), all ? JSON.stringify(S.rooms) : JSON.stringify([S.cabinets, S.walls, S.fixtures || [], curRoom().settings || {}])].join('|'); } catch (_) { k = ''; }
  const m = all ? helpMemo.all : helpMemo.room;
  if (k && m.k === k) return m.v;
  const v = helpFindsNow(all); if (k) { m.k = k; m.v = v; } return v;
}
function helpFindsNow(all) {
  const rooms = all ? (S.rooms || []) : [typeof curRoom === 'function' ? curRoom() : null].filter(Boolean);
  if (!rooms.length) return [];
  const out = [];
  rooms.forEach(r => (typeof withRoom === 'function' ? withRoom(r, () => out.push(...helpRoomFinds(r, true))) : out.push(...helpRoomFinds(r, true))));
  return out;
}

/* ---------- Job check when a job opens ---------- */
// 0.64.213 (Ayden 2026-12-04: "Built-in checks before a job loads"): every room of a job that opens (drawn, from a bid or
// from Mozaik) is checked for overlaps, cabinets in front of windows, fridges with no panels, open gaps in runs and the rest
// of the helper's rules (the part-by-part build check keeps running in the background as before). What it finds is listed
// by room at the top of the Helper tab, which opens; nothing is changed.
let helpJobChk = null;
function helpJobCheckNow() {
  const rooms = S.rooms || [], by = [];
  rooms.forEach(r => { const f = withRoom(r, () => helpRoomFinds(r, true, true)); if (f.length) by.push({ room: r, groups: helpGroups(f) }); });
  const n = by.reduce((t, x) => t + x.groups.length, 0);
  helpJobChk = { job: S.job && S.job.name, path: typeof jobs !== 'undefined' ? jobs.path : '', at: Date.now(), by, n, rooms: rooms.length };
  return helpJobChk;
}
function helpOnOpen() {
  helpJobChk = null;
  if (typeof quoteCheckWarm === 'function') quoteCheckWarm(); // 0.64.569: Pricing's Quote check worked out in a quiet moment
  if (!helperOn()) return;
  setTimeout(() => {
    let r; try { r = helpJobCheckNow(); } catch (e) { return; }
    if (r.n) {
      ui.dock = 'helper'; ui.dockOpen = true; ui.dockWas = undefined;
      if (typeof renderDock === 'function') renderDock();
      if (typeof relayoutView === 'function') requestAnimationFrame(relayoutView);
      flash(`Job check: ${r.n} thing${r.n === 1 ? '' : 's'} to look at in ${r.by.length} room${r.by.length === 1 ? '' : 's'}. See the Helper tab.`);
    } else flash(`Job check: no overlaps, cabinets over windows, open fridge sides or gaps in ${r.rooms === 1 ? 'the room' : `${r.rooms} rooms`}.`);
  }, 400);
}
function helpJobChkHtml() {
  const J = helpJobChk; if (!J || !J.n || (typeof jobs !== 'undefined' && J.path !== jobs.path)) return '';
  const rule = id => (HELP_RULES.find(r => r.id === id) || {}).label || '';
  return `<div class="hlp-jobchk"><div class="row-actions"><b>Job check when it opened: ${J.n} thing${J.n === 1 ? '' : 's'} to look at</b><button class="btn sm" data-act="help-jobchk">Check again</button><button class="btn sm" data-act="help-jobchk-x">Hide</button></div>
    ${J.by.map(x => `<div class="hlp-room"><b>${esc(x.room.name)}</b>${x.room.id === S.roomId ? ' <span class="chip cab">Open</span>' : ''}</div>
      ${x.groups.slice(0, 12).map(g => `<div class="hlp-item"><span>${icon('hint')}<span class="muted">${esc(rule(g.rule))}:</span> ${esc(g.text)}</span><span class="hlp-btns"><button class="btn sm" data-act="help-show" data-id="${g.list[0].c._sel || 'cab'}:${x.room.id}:${g.list[0].c.id}">Show</button></span></div>`).join('')}
      ${x.groups.length > 12 ? `<div class="note">and ${x.groups.length - 12} more in ${esc(x.room.name)}</div>` : ''}`).join('')}</div>`;
}

/* ---------- Running after each edit ---------- */
// Called by mutate() after the program's own syncs: the rules set to Fix for me fix what they find. The fix is part of
// the same edit, so one Undo takes both back. What it did is said once, after the drawing is redrawn.
let helpBusy = false, helpSaid = '';
function helperSync() {
  if (helpBusy || !helperOn()) return;
  helpBusy = true;
  try {
    const done = [];
    // The open room: an edit there can't break another room (each room is fixed as it is opened and edited).
    const r = typeof curRoom === 'function' && curRoom();
    // Two passes: closing one gap can line up the next.
    if (r) for (let k = 0; k < 2; k++) {
      const f = helpRoomFinds(r, true).filter(x => x.fix && helpMode(x.rule) === 'fix' && x.rule !== 'build');
      if (!f.length) break;
      f.forEach(x => { try { x.fix(); done.push(x); } catch (_) {} });
    }
    if (done.length) {
      const by = {}; done.forEach(x => { by[x.rule] = (by[x.rule] || 0) + 1; });
      const say = { gaps: 'closed a small gap', ceiling: 'brought a cabinet under the ceiling', overlap: 'slid a cabinet clear', uppers: 'raised a wall cabinet', deadcorner: 'made a dead corner a blind corner', rangetop: 'left the top of the cabinet under a rangetop open for it', cutoff: 'fitted a hood insert cutout' };
      helpSaid = 'Helper ' + Object.entries(by).map(([k, n]) => (say[k] || 'fixed something') + (n > 1 ? ` (${n})` : '')).join(', ') + '. Undo to keep it as you had it, or turn this off on the Helper tab.';
      setTimeout(() => { if (helpSaid) { flash(helpSaid); helpSaid = ''; } }, 0);
    }
  } finally { helpBusy = false; }
}
function helpSetMode(id, m) {
  const p = helpLoad(); p.rules[id] = m; helpSave();
  if (m === 'fix') mutate(() => {}); else render();
}
function helpSetOn(on) {
  const p = helpLoad(); p.on = !!on; helpSave();
  if (on) mutate(() => {}); else render();
  flash(on ? 'Drawing helper on' : 'Drawing helper off: nothing is checked or fixed for you');
}

/* ---------- Helper tab ---------- */
// The same thing found on many cabinets is one line with the cabinets named (225 drawers with the same slide warning).
function helpGroups(finds) {
  const g = new Map();
  // 0.64.213: the same gap between many cabinets (a row of 22 vanities) is one line too.
  finds.forEach(x => { const k = x.rule + '|' + (x.rule === 'build' ? x.what : x.key || x.text); if (!g.has(k)) g.set(k, { rule: x.rule, what: x.key || x.what, list: [] }); g.get(k).list.push(x); });
  return [...g.values()].map(G => {
    const L = G.list, names = L.map(x => (typeof cabTag === 'function' && cabTag(x.c)) || x.c.name);
    G.text = L.length > 1 ? `${G.what} (${L.length} cabinets: ${names.slice(0, 8).join(', ')}${L.length > 8 ? '…' : ''})` : L[0].text;
    G.fix = L.some(x => x.fix); return G;
  });
}
let helpShown = [];
function helperDock() {
  const p = helpLoad(), finds = p.on ? helpFinds(false) : [], many = (S.rooms || []).length > 1, other = p.on && many && !helpPending() ? helpFinds(true).length - finds.length : 0;
  const rows = HELP_RULES.map(r => {
    const n = finds.filter(x => x.rule === r.id).length;
    return `<div class="hlp-rule${p.on ? '' : ' off'}"><div class="hlp-rl"><b>${esc(r.label)}</b>${n ? ` <span class="hlp-n">${n}</span>` : ''}<div class="note">${esc(r.help)}</div></div>
      <div class="seg hlp-seg">${HELP_MODES.map(([k, l]) => `<button aria-pressed="${(p.rules[r.id] || r.def) === k}" data-act="help-mode" data-id="${r.id}:${k}"${p.on ? '' : ' disabled'}>${l}</button>`).join('')}</div></div>`;
  }).join('');
  const G = helpShown = helpGroups(finds), pend = helpPending();
  const list = !p.on ? '<div class="note">The helper is off. Nothing is checked or fixed for you.</div>' : (G.length
    ? `<div class="hlp-list">${G.slice(0, 30).map((x, i) => `<div class="hlp-item"><span>${icon('hint')}${esc(x.text)}</span><span class="hlp-btns"><button class="btn sm" data-act="help-show" data-id="${x.list[0].c._sel || 'cab'}:${x.list[0].c.id}">Show</button>${x.fix ? `<button class="btn sm primary" data-act="help-fix" data-id="${i}">Fix${x.list.length > 1 ? ' all ' + x.list.length : ''}</button>` : ''}</span></div>`).join('')}</div>
      ${G.filter(x => x.fix).length > 1 ? `<div class="row-actions"><button class="btn sm" data-act="help-fixall">Fix everything that can be fixed</button></div>` : ''}`
    : pend ? '' : `<div class="note hlp-ok">${icon('check')}Nothing to fix in this room. Every cabinet built and went together.</div>`)
    + (p.on && pend ? `<div class="note">Building and checking ${pend} cabinet${pend === 1 ? '' : 's'}…</div>` : '');
  return `<div class="hlp">${p.on ? helpJobChkHtml() : ''}<div class="hlp-head"><label class="checkrow"><input type="checkbox" data-act="help-on" ${p.on ? 'checked' : ''}> <b>Drawing helper ${p.on ? 'on' : 'off'}</b></label>
    <span class="note">Builds every cabinet as you draw, checks it goes together, and fixes or flags mistakes. Kept on this computer. H turns it on and off.</span></div>
    ${list}${other > 0 ? `<div class="note">${other} more in other rooms.</div>` : ''}
    <details class="hlp-rules"><summary>What it watches for</summary>${rows}</details>${p.on ? helpLibHtml() : ''}</div>`;
}
// The number on the Helper tab: lines listed in the open room.
function helperCount() { try { return helperOn() ? helpGroups(helpFinds(false)).length : 0; } catch (_) { return 0; } }
function helperTabLabel() { if (!helperOn()) return 'Helper (off)'; const n = helperCount(); return n ? `Helper (${n})` : 'Helper'; }
// One line for the before-it-goes-out box (Print, CNC, quote), next to the overlaps.
function helperNote() {
  if (!helperOn()) return '';
  const L = helpGroups(helpFinds(true).filter(x => x.rule !== 'overlap')), pend = helpPending();
  if (!L.length && !pend) return '';
  const n = L.reduce((a, g) => a + g.list.length, 0);
  return `<div class="warnbox ovl-note"><b>Drawing helper${L.length ? `: ${n} thing${n === 1 ? '' : 's'} to check` : ''}:</b> ${L.slice(0, 5).map(x => esc(x.text)).join('; ')}${L.length > 5 ? `; and ${L.length - 5} more` : ''}${pend ? `${L.length ? '. ' : ''}Still checking ${pend} cabinet${pend === 1 ? '' : 's'}` : ''}. See the Helper tab.</div>`;
}
// Library check: every product in the library built at its own size and checked the same way, a few at a time.
let helpLib = null;
function helpLibCheck() {
  const libs = (S.library || []).filter(l => l.w > 0 && l.h > 0 && l.d > 0);
  helpLib = { total: libs.length, done: 0, rows: [] };
  const run = () => {
    const t0 = performance.now();
    while (helpLib.done < libs.length && performance.now() - t0 < 60) {
      const l = libs[helpLib.done++];
      let c; try { c = newCab(S, l, null, 1, 0); c.id = 'libchk-' + l.id; } catch (_) { continue; }
      S.cabinets.push(c);
      try { const v = helpBuild(c); if (v.length) helpLib.rows.push({ name: l.name, list: v.map(x => x.text.replace(' (the product in the library does this too: fix it there)', '')) }); } catch (_) {}
      finally { S.cabinets.splice(S.cabinets.indexOf(c), 1); helpBuildMemo.delete(c.id); }
    }
    renderDock();
    if (helpLib.done < libs.length) setTimeout(run, 10);
  };
  run();
}
function helpLibHtml() {
  if (!helpLib) return `<div class="row-actions"><button class="btn sm" data-act="help-lib">Check every product in my library</button><span class="note">Builds each one at its library size and checks it goes together.</span></div>`;
  const L = helpLib, busy = L.done < L.total;
  return `<div class="hlp-lib"><div class="row-actions"><b>Library check</b><span class="note">${busy ? `Checking ${L.done} of ${L.total}…` : `${L.total} products checked, ${L.rows.length} with something to fix.`}</span>${busy ? '' : '<button class="btn sm" data-act="help-lib">Check again</button>'}</div>
    ${L.rows.map(r => `<div class="hlp-item"><span>${icon('hint')}<b>${esc(r.name)}</b>: ${esc(r.list.slice(0, 4).join('; '))}${r.list.length > 4 ? `; and ${r.list.length - 4} more` : ''}</span></div>`).join('')}</div>`;
}
function helpAct(a, id, el) {
  if (a === 'help-lib') { helpLibCheck(); return true; }
  if (a === 'help-jobchk') { const r = helpJobCheckNow(); renderDock(); if (!r.n) flash('Job check: nothing to look at now.'); return true; }
  if (a === 'help-jobchk-x') { helpJobChk = null; renderDock(); return true; }
  if (a === 'help-on') { helpSetOn(el ? el.checked : !helperOn()); return true; }
  if (a === 'help-mode') { const [r, m] = String(id).split(':'); helpSetMode(r, m); return true; }
  if (a === 'help-show') { const [t, ...rest] = String(id).split(':'), rid = rest.length > 1 ? rest.shift() : null, cid = rest.join(':');
    if (rid && rid !== S.roomId && typeof switchRoom === 'function') { switchRoom(rid); goTab('room'); }
    ui.sel = { type: t === 'fixt' ? 'fixt' : 'cab', id: cid }; render(); return true; }
  if (a === 'help-fix' || a === 'help-fixall') {
    const pick = (a === 'help-fix' ? [helpShown[+id]].filter(Boolean) : helpShown).flatMap(g => g.list).filter(x => x.fix);
    if (!pick.length) return true;
    mutate(() => pick.forEach(x => { try { x.fix && x.fix(); } catch (_) {} }));
    flash(pick.length > 1 ? `Fixed ${pick.length}` : 'Fixed');
    return true;
  }
  return false;
}
document.addEventListener('keydown', e => {
  // A picked hinged cabinet takes H for Rehinge (mainui.js runs first and calls preventDefault).
  if (e.key !== 'h' && e.key !== 'H' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
  const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (typeof ui === 'undefined' || ui.tab !== 'room' || ui.quick || ui.walk) return;
  helpSetOn(!helperOn());
});
