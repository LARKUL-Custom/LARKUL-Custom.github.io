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
function helpBuild(c, lazy) {
  const sig = helpBuildSig(c), m = sig && helpBuildMemo.get(c.id);
  if (m && m.sig === sig) return m.v;
  if (lazy && sig) { helpQueue.set(c.id, S.roomId); helpKick(); return null; }
  let v = [];
  try {
    if (c.moz && typeof mozRun === 'function') v = helpMozClashes(c).map(t => ({ text: t }));
    else if (typeof asmCab === 'function' && !c.noCut) {
      const r = asmCab(c);
      // 45° and 90° corners: the assembly doesn't place the return leg's side yet (its holes read as off the part, and its
      // shelf pins as unmatched), so those two are left out until it does.
      const ang = c.corner && (c.corner.type === 'diag' || c.corner.type === 'l');
      v = (r.problems || []).filter(t => !(ang && /\(end \(return\)\)|^Shelf pins|shelf heights have/.test(t))).map(t => ({ text: t }));
    }
    if (typeof buildParts === 'function' && !c.noCut) [...new Set(buildParts(c).warn || [])].forEach(t => v.push({ text: t }));
  } catch (e) { v = [{ text: 'The build check could not build this one (' + String(e && e.message || e).slice(0, 80) + ')' }]; }
  if (helpBuildMemo.size > 5000) helpBuildMemo.clear();
  if (sig) helpBuildMemo.set(c.id, { sig, v });
  return v;
}
function helpKick() {
  if (helpQT) return;
  helpQT = setTimeout(function step() {
    const t0 = performance.now();
    for (const [id, rid] of helpQueue) {
      helpQueue.delete(id);
      const r = (S.rooms || []).find(x => x.id === rid); if (!r) continue;
      withRoom(r, () => { const c = S.cabinets.find(x => x.id === id); if (c) helpBuild(c); });
      if (performance.now() - t0 > 40) break;
    }
    if (helpQueue.size) { helpQT = setTimeout(step, 15); return; }
    helpQT = null; helpMemo = { k: '', v: null };
    if (typeof renderDock === 'function') renderDock();
  }, 60);
}
const helpPending = () => helpQueue.size;

// Mozaik product parts as solids in the product's frame (mm: x right, y back from the front, z up). A kerfed skin is bent
// over the ribs it covers, so only flat parts are checked.
function helpSolids(r, Wmm) {
  const out = [];
  r.parts.forEach((q, i) => {
    if (!(q.qty > 0) || q.group === 'metal' || !q.outline || q.outline.length < 3 || q.virt) return;
    if (typeof mozSkin === 'function' && mozSkin(r, q, Wmm)) return;
    const T = r.mats && r.mats[i] ? r.mats[i].thick * 25.4 : q.T;
    // Holes cut through the part (an inset door's window) are open: nothing there for a part to run into.
    const look = typeof mozLook === 'function' ? mozLook(r, q) : null;
    out.push({ q, i, R: mozRot(q.ang, q.axes), P: q.pos, poly: q.outline, T, holes: look ? look.holes.map(o => o.pts) : [] });
  });
  return out;
}
const hpIn = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
const hpEdge = (p, P) => { let d = Infinity; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)); d = Math.min(d, Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)); } return d; };
const hpW = (s, x, y, z) => ({ x: s.R[0][0] * x + s.R[0][1] * y + s.R[0][2] * z + s.P.x, y: s.R[1][0] * x + s.R[1][1] * y + s.R[1][2] * z + s.P.y, z: s.R[2][0] * x + s.R[2][1] * y + s.R[2][2] * z + s.P.z });
const hpL = (s, p) => { const d = { x: p.x - s.P.x, y: p.y - s.P.y, z: p.z - s.P.z }; return { x: s.R[0][0] * d.x + s.R[1][0] * d.y + s.R[2][0] * d.z, y: s.R[0][1] * d.x + s.R[1][1] * d.y + s.R[2][1] * d.z, z: s.R[0][2] * d.x + s.R[1][2] * d.y + s.R[2][2] * d.z }; };
// Points spread over a part's middle layer, each with how far in from the part's edge it is.
function hpSamples(s) {
  const xs = s.poly.map(p => p.x), ys = s.poly.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const st = Math.max(4, Math.min(10, Math.sqrt((x1 - x0) * (y1 - y0) / 1200))), pts = [];
  for (let x = x0 + st / 2; x < x1; x += st) for (let y = y0 + st / 2; y < y1; y += st) {
    const l = { x, y }; if (!hpIn(l, s.poly)) continue;
    pts.push({ inset: hpEdge(l, s.poly), w: hpW(s, x, y, s.T / 2) });
  }
  return pts;
}
// Pairs of parts that share space past a joint: material of one sits inside the other, further in from its own edge than
// the other part is thick (a dado, rabbet or mitred corner only goes that far). { 'A|B': mm deepest overlap }
function helpPartClashes(r, Wmm) {
  const so = helpSolids(r, Wmm), out = {};
  so.forEach(a => {
    const smp = hpSamples(a);
    so.forEach(b => {
      if (b === a) return;
      let n = 0, deep = 0;
      smp.forEach(pt => {
        if (pt.inset < b.T + 3) return;
        const l = hpL(b, pt.w); if (l.z < 1 || l.z > b.T - 1 || !hpIn(l, b.poly) || b.holes.some(h => hpIn(l, h))) return;
        const d = hpEdge(l, b.poly); if (d < 1) return;
        n++; deep = Math.max(deep, pt.inset - b.T);
      });
      if (n >= 3) { const k = [a.q.name, b.q.name].sort().join('|'); out[k] = Math.max(out[k] || 0, deep); }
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
const HELP_GAP = 0.5, HELP_UPPER_MIN = 15, HELP_UPPER_WANT = 18;
const helpName = c => `${c.name || 'Cabinet'} ${typeof cabTag === 'function' ? cabTag(c) : ''}`.trim();
const helpSame = (a, b) => a.wall === b.wall && a.side === b.side;
const helpCtTop = c => c.h + (c.elev || 0) + (typeof ctThick === 'function' ? ctThick(c) : 1.5);
function helpRoomFinds(room, lazy) {
  const out = [], add = (rule, c, what, fix) => { if (helpMode(rule) !== 'off') out.push({ rule, c, room, what, text: `${helpName(c)}: ${what}`, fix }); };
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
  if (helpMode('uppers') !== 'off') cabs.filter(c => c.cat === 'Wall' && !(typeof isHood === 'function' && isHood(c)) && !c.made).forEach(u => {
    const under = cabs.filter(b => b.cat === 'Base' && helpSame(b, u) && Math.min(b.off + b.w, u.off + u.w) - Math.max(b.off, u.off) > 1 && !b.made);
    if (!under.length) return;
    const top = Math.max(...under.map(helpCtTop)), gap = u.elev - top;
    if (!(gap > -0.01 && gap < HELP_UPPER_MIN)) return;
    add('uppers', u, `${fmtLen(r3(gap))}" over the countertop`, () => {
      const want = r3(top + HELP_UPPER_WANT), m = typeof ceilMax === 'function' ? ceilMax(u) : Infinity;
      u.elev = r3(Math.min(want, isFinite(m) ? m - u.h : want));
    });
  });
  if (helpMode('cutoff') !== 'off' && typeof mozOffPart === 'function') S.cabinets.filter(c => c.moz).forEach(c => {
    const o = mozOffPart(mozRun(c)); if (!o.length) return;
    const hood = typeof hoodFitCut === 'function' && typeof isHood === 'function' && isHood(c) && typeof hoodCutKey === 'function' && hoodCutKey(c);
    add('cutoff', c, `a cut runs ${fmtLen(r3(Math.max(...o.map(x => x.over)) / 25.4))}" past the edge of the ${o[0].name}`, hood ? () => hoodFitCut(c) : null);
  });
  if (helpMode('build') !== 'off') S.cabinets.forEach(c => (helpBuild(c, lazy) || []).forEach(x => add('build', c, x.text)));
  return out;
}
// Kept while nothing changes (the tab, its count and the print box all ask on every redraw).
let helpMemo = { k: '', v: null };
function helpFinds(all) {
  if (!helperOn()) return [];
  let k = '';
  try { k = [all ? 'all' : S.roomId, JSON.stringify(helpLoad().rules), all ? JSON.stringify(S.rooms) : JSON.stringify([S.cabinets, S.walls, S.fixtures || [], curRoom().settings || {}])].join('|'); } catch (_) { k = ''; }
  if (k && helpMemo.k === k) return helpMemo.v;
  const v = helpFindsNow(all); if (k && !helpPending()) helpMemo = { k, v }; return v;
}
function helpFindsNow(all) {
  const rooms = all ? (S.rooms || []) : [typeof curRoom === 'function' ? curRoom() : null].filter(Boolean);
  if (!rooms.length) return [];
  const out = [];
  rooms.forEach(r => (typeof withRoom === 'function' ? withRoom(r, () => out.push(...helpRoomFinds(r, true))) : out.push(...helpRoomFinds(r, true))));
  return out;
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
      const say = { gaps: 'closed a small gap', ceiling: 'brought a cabinet under the ceiling', overlap: 'slid a cabinet clear', uppers: 'raised a wall cabinet', cutoff: 'fitted a hood insert cutout' };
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
  finds.forEach(x => { const k = x.rule + '|' + (x.rule === 'build' ? x.what : x.text); if (!g.has(k)) g.set(k, { rule: x.rule, what: x.what, list: [] }); g.get(k).list.push(x); });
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
    ? `<div class="hlp-list">${G.slice(0, 30).map((x, i) => `<div class="hlp-item"><span>${icon('hint')}${esc(x.text)}</span><span class="hlp-btns"><button class="btn sm" data-act="help-show" data-id="${x.list[0].c.id}">Show</button>${x.fix ? `<button class="btn sm primary" data-act="help-fix" data-id="${i}">Fix${x.list.length > 1 ? ' all ' + x.list.length : ''}</button>` : ''}</span></div>`).join('')}</div>
      ${G.filter(x => x.fix).length > 1 ? `<div class="row-actions"><button class="btn sm" data-act="help-fixall">Fix everything that can be fixed</button></div>` : ''}`
    : pend ? '' : `<div class="note hlp-ok">${icon('check')}Nothing to fix in this room. Every cabinet built and went together.</div>`)
    + (p.on && pend ? `<div class="note">Building and checking ${pend} cabinet${pend === 1 ? '' : 's'}…</div>` : '');
  return `<div class="hlp"><div class="hlp-head"><label class="checkrow"><input type="checkbox" data-act="help-on" ${p.on ? 'checked' : ''}> <b>Drawing helper ${p.on ? 'on' : 'off'}</b></label>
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
  if (a === 'help-on') { helpSetOn(el ? el.checked : !helperOn()); return true; }
  if (a === 'help-mode') { const [r, m] = String(id).split(':'); helpSetMode(r, m); return true; }
  if (a === 'help-show') { ui.sel = { type: 'cab', id }; render(); return true; }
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
  if (e.key !== 'h' && e.key !== 'H' || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (typeof ui === 'undefined' || ui.tab !== 'room' || ui.quick || ui.walk) return;
  helpSetOn(!helperOn());
});
