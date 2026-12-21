// 0.64.253 (Ayden 2026-12-07: "definitely not an easy way for me to adjust molding runs or fix molding or even edit
// molding, there is no way for me to do that where i dont just click on cabinets"): molding runs are things you can pick
// and edit themselves, the way tops are (topgrips.js).
//  - With the Room's Molding panel open, a click on a run in the plan picks it (the runs light up so you can see them).
//    A click on molding in 3D or in the elevation picks it from anywhere and opens the Molding panel.
//  - A picked run gets a round handle on each end: drag it to make the run longer or shorter (it snaps to cabinet ends,
//    walls and other runs; Shift for no snapping). Each end has a tag ("return", "square end", "corner", "cut"): click it
//    to turn that end's return on or off.
//  - The panel shows the picked run: its molding (profile), length, both returns, Split (click where to cut it), Join
//    (put a split run back together, or two placed runs that touch), Delete (Delete key too) and Normal (take off its
//    edits). Every run in the room is listed under it, so a run can be picked from the list too.
// Automatic runs keep following their cabinets. Their edits are kept by run in the room's moldRuns (keyed like the
// Textures panel: c.<first cabinet> for crown, b.<first cabinet> for base), applied after the corners are worked out
// (moldEditsApply, called from moldingRunsAll), so moving a cabinet or Auto build molding keeps them:
//   { ovS, ovE: inches longer (+) or shorter (-) at the start / end; retS, retE: return forced on / off;
//     del: deleted; cuts: [along-wall places it is split] (on the run's own key) }
// A piece after a cut is keyed <run key>><cut>. A run's molding is set on its cabinets (c.molding / c.baseMold) and
// marked c.moldPick, so Auto build molding leaves it. Placed runs (genMolds) are edited in place.
'use strict';

const moldMode = () => !ui.printing && ui.tab === 'room' && ui.dock === 'molding' && ui.dockOpen !== false && !ui.dockMin;
const mgKey = r => r.mkey || mrunKey(r);
const mgRun = key => key ? moldingRuns().find(r => mgKey(r) === key) || null : null;
const mgGen = r => r && r.generic ? (S.genMolds || []).find(g => g.id === r.generic) || null : null;
// The room's run edits (made on first use, so older rooms need nothing).
function mgE() { const rm = curRoom(); if (!rm.moldRuns || typeof rm.moldRuns !== 'object') rm.moldRuns = {}; return rm.moldRuns; }
// 0.64.337: a tier's key is its run's key + '^' + tier; its edits (ends, returns, cuts, deleted) are the run's.
const mgEK = key => String(key || '').split('^')[0];
const mgEdit = key => { const E = mgE(), k = mgEK(key); return E[k] = E[k] || {}; };
// Left and right as you face the wall: the start is on the left on side 1.
const mgEndName = (r, e) => ((r.side || 1) === 1) === (e === 'S') ? 'Left end' : 'Right end';
const mgLeftEnd = r => (r.side || 1) === 1 ? 'S' : 'E';
const mgBusy = () => !!(ui.printing || ui.topEdit) || (typeof planToolOn === 'function' && planToolOn());

/* ---------- Applying the edits (called from moldingRunsAll) ---------- */
function moldEditsApply(runs) {
  const E = (typeof curRoom === 'function' && curRoom() && curRoom().moldRuns) || {}, out = [];
  // 0.64.346 (Ayden 2026-12-11: "i need to be able to adjust elevation of crown"): dz raises (or lowers) a run off where
  // it would sit, tiers and all (a tier's edits are its run's).
  const lift = (p, o) => { const dz = +(o && o.dz) || 0; if (!dz) return; p.z = r3(p.z + dz); p.lo += dz; p.hi += dz; p.edited = true; };
  runs.forEach(r => {
    const k0 = r.postKey || (r.base ? 'b.' : 'c.') + r.cabs[0], o0 = E[k0] || {}, sf = r.tier ? '^' + r.tier : '';
    // 0.64.254: a 45° / 90° corner's run follows its faces and meets the runs beside it; it can only be deleted.
    if (r.corner) { r.mkey = k0 + sf; r.parent = k0; if (!o0.del) { lift(r, o0); out.push(r); } return; }
    const cuts = [...new Set((o0.cuts || []).map(Number))].filter(t => t > r.start + 0.5 && t < r.end - 0.5).sort((a, b) => a - b);
    let pieces = [r];
    r.mkey = k0 + sf; r.parent = k0;
    if (cuts.length) {
      pieces = []; let s = r.start;
      [...cuts, r.end].forEach((t, i) => {
        const p = { ...r, start: s, end: t, mkey: (i ? k0 + '>' + r3(cuts[i - 1]) : k0) + sf, parent: k0 };
        // Where it is cut the pieces butt end to end: no return, nothing past the cut.
        if (i) { p.retS = false; p.extS = 0; p.backS = 0; delete p.cinS; p.cutS = true; }
        if (i < cuts.length) { p.retE = false; p.extE = 0; p.backE = 0; delete p.cinE; p.cutE = true; }
        pieces.push(p); s = t;
      });
    }
    pieces.forEach(p => {
      const o = E[mgEK(p.mkey)];
      if (o) {
        if (o.del) return;
        const ovS = +o.ovS || 0, ovE = +o.ovE || 0;
        if (ovS || ovE) { p.start = r3(p.start - ovS); p.end = r3(p.end + ovE); if (p.end - p.start < 1) p.end = p.start + 1; }
        ['S', 'E'].forEach(e => {
          if (!has(o, 'ret' + e)) return;
          if (o['ret' + e]) { if (!p['ret' + e]) { p['ret' + e] = true; p['back' + e] = 0; p['ext' + e] = p.m.d; delete p['cin' + e]; } }
          else if (p['ret' + e]) { p['ret' + e] = false; p['ext' + e] = 0; p['back' + e] = 0; }
        });
        p.edited = !!(ovS || ovE || has(o, 'retS') || has(o, 'retE'));
        lift(p, o);
      }
      out.push(p);
    });
  });
  return out;
}
// Runs deleted in this room that still have their cabinets (for Bring back).
function mgDeleted() {
  const E = (curRoom() && curRoom().moldRuns) || {};
  return Object.keys(E).filter(k => E[k] && E[k].del);
}

/* ---------- Picking ---------- */
function moldPick(key, open) {
  const r = mgRun(key); if (!r) return;
  ui.moldSel = key; ui.moldSplit = ''; ui.sel = null; ui.multi = []; ui.multiW = [];
  if (r.wall) ui.elevWall = r.wall;
  if (open || !moldMode()) { ui.dock = 'molding'; ui.dockOpen = true; if (ui.dockMin) ui.dockMin = false; }
  renderRoom();
  requestAnimationFrame(() => { const row = document.querySelector(`#dock [data-mgrow="${CSS.escape(key)}"]`); if (row) row.scrollIntoView({ block: 'nearest' }); });
}
function moldUnpick() { if (!ui.moldSel && !ui.moldSplit) return; ui.moldSel = ''; ui.moldSplit = ''; renderRoom(); }
// The picked run while the Molding panel is open.
const mgSelKey = () => (moldMode() && ui.moldSel && mgRun(ui.moldSel)) ? ui.moldSel : '';
// Distance from p to a segment.
function mgSegD(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}
// The runs under plan point p (nearest first), within tol of their outline.
function mgHitAt(p, tol) {
  const hits = [];
  moldingRuns().forEach(r => {
    const q = moldPlanPts(r); if (!q) return;
    let d = inPoly(p, q) ? 0 : Infinity;
    if (d) for (let i = 0; i < q.length; i++) d = Math.min(d, mgSegD(p, q[i], q[(i + 1) % q.length]));
    if (d <= tol) hits.push({ key: mgKey(r), d, base: !!r.base });
  });
  return hits.sort((a, b) => a.d - b.d || (a.base ? 1 : 0) - (b.base ? 1 : 0));
}

/* ---------- Plan drawing ---------- */
function mgGeo(r) {
  const w = wall(r.wall), g = wg(w), f = w.thick / 2;
  return { w, g, f, at: (a, b) => wallPt(w, g, r.side, a, f + b), along: q => (q.x - w.x1) * g.u.x + (q.y - w.y1) * g.u.y, u: g.u, n: { x: g.n.x * r.side, y: g.n.y * r.side } };
}
function mgEndText(r, e) {
  if (r['ret' + e]) return r['back' + e] > 0 ? 'short return' : 'return';
  if (r['cut' + e]) return 'cut';
  if (r['cin' + e]) return 'corner';
  return 'square end';
}
function moldGripsSVG(px) {
  // 0.64.309: while drawing molding the runs show too, so each run drawn is seen the moment it is made.
  if (ui.drawMold === true && !ui.printing) return `<g class="mg">${moldingRuns().map(r => { const q = moldPlanPts(r); return q ? `<polygon class="mg-run" points="${q.map(p => `${r3(p.x)},${r3(p.y)}`).join(' ')}" pointer-events="none"/>` : ''; }).join('')}</g>`;
  if (!moldMode() || mgBusy()) return '';
  const sel = mgSelKey(), fs = 11 * px;
  let s = '<g class="mg">';
  // Every run lights up so it can be seen and clicked.
  moldingRuns().forEach(r => { const q = moldPlanPts(r); if (q) s += `<polygon class="mg-run${mgKey(r) === sel ? ' on' : ''}" points="${q.map(p => `${r3(p.x)},${r3(p.y)}`).join(' ')}" pointer-events="none"/>`; });
  const r = sel && mgRun(sel);
  if (r && wall(r.wall)) {
    const G = mgGeo(r), md = r.m.d || 0, mid = r.fz + md / 2, uS = { x: -G.u.x, y: -G.u.y };
    const box = (cls, p, dir, txt, attrs = '', gap = 5) => {
      const w = (txt.length * 0.58 + 1.4) * fs, h = 1.7 * fs, k = Math.abs(dir.x) * w / 2 + Math.abs(dir.y) * h / 2 + gap * px;
      const cx = p.x + dir.x * k, cy = p.y + dir.y * k;
      return `<g class="${cls}"${attrs} transform="translate(${r3(cx)} ${r3(cy)})"><rect x="${r3(-w / 2)}" y="${r3(-h / 2)}" width="${r3(w)}" height="${r3(h)}" rx="${r3(cls === 'tg-tag' ? h / 2 : 0.4 * fs)}"/>`
        + `<text x="0" y="0" font-size="${r3(fs)}" text-anchor="middle" dominant-baseline="central">${esc(txt)}</text></g>`;
    };
    // Name and length outside the front, tags past each end, a handle on each end.
    s += box('tg-read', G.at((r.start + r.end) / 2, r.fz + md), G.n, `${r.m.name} · ${fmtLen(r3(r.len), 1)}`, '', 8);
    ['S', 'E'].forEach(e => {
      const a = e === 'S' ? r.start - r.extS : r.end + r.extE;
      s += box('tg-tag', G.at(a, mid), e === 'S' ? uS : G.u, `${mgEndName(r, e).split(' ')[0].toLowerCase()}: ${mgEndText(r, e)}`, ` data-mgt="${esc(sel + '|' + e)}"`, 10).replace('>', `><title>${mgEndName(r, e)}: click to turn its return ${r['ret' + e] ? 'off' : 'on'}</title>`);
      const p = G.at(e === 'S' ? r.start : r.end, mid);
      s += `<circle class="tg-grip" data-mgg="${esc(sel + '|' + e)}" cx="${r3(p.x)}" cy="${r3(p.y)}" r="${r3(6.5 * px)}"><title>Drag to move the ${mgEndName(r, e).toLowerCase()}</title></circle>`;
    });
    if (ui.moldSplit === sel && isFinite(ui.moldSplitT)) {
      const a = G.at(ui.moldSplitT, r.fz - 3 * px), b = G.at(ui.moldSplitT, r.fz + md + 3 * px), L = r.side === 1 ? ui.moldSplitT - r.start : r.end - ui.moldSplitT;
      s += `<line class="tg-cut" x1="${r3(a.x)}" y1="${r3(a.y)}" x2="${r3(b.x)}" y2="${r3(b.y)}"/>`;
      s += box('tg-read', G.at(ui.moldSplitT, r.fz + md), G.n, `${fmtLen(r3(L), 1)}  |  ${fmtLen(r3(r.end - r.start - L), 1)}`, '', 34);
    }
    const dr = mgDrag;
    if (dr && dr.live && dr.key === sel && dr.read) s += box('tg-read', G.at(dr.part === 'S' ? r.start : r.end, mid), dr.part === 'S' ? uS : G.u, dr.read, '', 40);
  }
  return s + '</g>';
}

/* ---------- Snapping ---------- */
function mgSnaps(r) {
  const out = [];
  S.cabinets.forEach(c => { if (c.wall === r.wall && c.side === r.side) { out.push(c.off, c.off + c.w); (typeof fillersOf === 'function' ? fillersOf(c) : []).forEach(x => out.push(x.a0, x.a1)); } });
  if (typeof wallFaces === 'function') { const { lo, hi } = wallFaces(r.wall, r.side); out.push(lo, hi); }
  moldingRuns().forEach(q => { if (mgKey(q) !== mgKey(r) && q.wall === r.wall && q.side === r.side) out.push(q.start, q.end, q.start - q.extS, q.end + q.extE); });
  return out.filter(isFinite);
}
function mgSnap(v, list, tol, fine) {
  if (!fine) { let best = null; list.forEach(c => { const d = Math.abs(c - v); if (d < tol && (!best || d < best.d)) best = { c, d }; }); if (best) return r3(best.c); }
  const st = fine ? 16 : 8; return Math.round(v * st) / st;
}

/* ---------- Editing ---------- */
// Moves end e of a run to along-wall t. No undo step here.
function mgSetEnd(d, t) {
  const r = mgRun(d.key); if (!r) return;
  const g = mgGen(r);
  if (g) {
    const s0 = d.g0.off, e0 = d.g0.off + d.g0.len;
    if (d.part === 'S') { const ns = Math.min(e0 - 1, t); g.off = r3(ns); g.len = r3(e0 - ns); } else g.len = r3(Math.max(1, t - s0));
    return;
  }
  const o = mgEdit(d.key);
  if (d.part === 'S') o.ovS = r3(Math.min(d.base.end - 1, Math.max(-1e4, d.base.start - Math.min(t, d.cur.end - 1)))) ; else o.ovE = r3(Math.max(t, d.cur.start + 1) - d.base.end);
  if (!o.ovS) delete o.ovS; if (!o.ovE) delete o.ovE;
}
// The run's own ends before its moved-end edits.
function mgBase(key, r) { const o = (mgE()[mgEK(key)]) || {}; return { start: r.start + (+o.ovS || 0), end: r.end - (+o.ovE || 0) }; }
function mgSetLen(key, L) {
  const r = mgRun(key); if (!r || !(L >= 1)) return;
  // The left end stays where it is.
  const left = mgLeftEnd(r), part = left === 'S' ? 'E' : 'S', t = part === 'E' ? r.start + L : r.end - L;
  const g = mgGen(r);
  mutate(() => mgSetEnd({ key, part, g0: g ? { off: +g.off || 0, len: +g.len || 0 } : null, base: mgBase(key, r), cur: { start: r.start, end: r.end } }, t));
}
function mgToggleRet(key, e) {
  const r = mgRun(key); if (!r) return;
  const on = !r['ret' + e], g = mgGen(r);
  mutate(() => { if (g) g['ret' + e] = on; else mgEdit(key)['ret' + e] = on; });
  flash(`${mgEndName(r, e)}: return ${on ? 'on' : 'off'}.`);
}
function mgSetMold(key, id) {
  const r = mgRun(key), m = molding(id); if (!r || !m) return;
  const g = mgGen(r);
  mutate(() => {
    if (r.tier) { mgTiersEach(r, T => { if (T[r.tier - 2]) T[r.tier - 2].mold = id; }); return; }
    if (g) { g.mold = id; return; }
    const f = r.base ? 'baseMold' : r.rail ? 'railMold' : 'molding';
    if (r.post === 'shape') { const s = (S.shapes || []).find(x => x.id === r.postOf); if (s) s.baseMold = id; return; }
    r.cabs.forEach(cid => { const c = cab(cid); if (!c) return; const t = c.autoOf ? cab(c.autoOf) || c : c; t[f] = id; t.moldPick = true; });
  });
  flash(`${m.name} on this run${r.cut || (r.parent && (mgE()[r.parent] || {}).cuts) ? ' (all of its split pieces)' : ''}.`);
}
function mgDelete(key) {
  const r = mgRun(key); if (!r) return;
  if (r.tier) { mgTsDel('run:' + mgKey(r).split('^')[0], r.tier); return; }
  const g = mgGen(r);
  mutate(() => { if (g) S.genMolds = S.genMolds.filter(x => x.id !== g.id); else mgEdit(key).del = true; });
  ui.moldSel = ''; ui.moldSplit = '';
  flash(g ? 'Molding run deleted. Ctrl+Z puts it back.' : 'Molding run deleted. It stays off through Auto build molding; Bring back in the Molding panel puts it back.');
}
/* ---------- Tiers (0.64.337) ---------- */
// The tier list a run stands on: a placed run's g.tiers, or the tiers of the cabinet carrying the run's molding (its own,
// else its room's, else the job's: moldTiersOf).
function mgTierList(r) {
  if (!r) return [];
  if (r.generic) { const g = mgGen(r); return (g && g.tiers) || []; }
  const c = r.cabs.map(id => cab(id)).find(Boolean); return c && typeof moldTiersOf === 'function' ? moldTiersOf(c) : [];
}
// Change the tier list on everything the run comes from (no undo step here: call inside mutate). A cabinet that was
// following its room's tiers gets its own copy first, then the change.
function mgTiersEach(r, fn) {
  if (r.generic) { const g = mgGen(r); if (!g) return; g.tiers = g.tiers || []; fn(g.tiers); if (!g.tiers.length) delete g.tiers; return; }
  const own = new Set(); r.cabs.forEach(id => { const c = cab(id), t = c && moldSrc(c, 'molding'); if (t) own.add(t); });
  own.forEach(c => { c.moldTiers = clone(moldTiersOf(c)); fn(c.moldTiers); c.moldPick = true; });
}
// The run at the bottom of a tier's stack.
const mgTierBase = r => r && r.tier ? moldingRuns().find(q => mgKey(q) === mgKey(r).split('^')[0]) || r : r;

/* 0.64.346: ONE tier list control, three places it can stand: a run's editor (scope 'run:<key>'), Settings › Tops and
   molding for the whole job ('job') or a room ('room:<id>'). The same rows, the same data (c.moldTiers / room.settings /
   S.job.defaults .moldTiers), the same handlers (mg-ts-*). Changing the job's list makes every room and cabinet follow it;
   a room's, every cabinet in it. */
function mgTsCommon(rooms, k) {
  const n = {}; rooms.forEach(rm => rm.cabinets.forEach(c => { if (!molding(c.molding)) return; const v = k === 'base' ? c.molding : Array.isArray(c.moldTiers) ? JSON.stringify(c.moldTiers) : ''; if (v) n[v] = (n[v] || 0) + 1; }));
  const best = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
  return k === 'base' ? best || '' : best ? JSON.parse(best) : null;
}
function mgTs(sc) {
  sc = String(sc || '');
  if (sc.startsWith('run:')) {
    const r = mgTierBase(mgRun(sc.slice(4))); if (!r || r.base || r.m.bottom) return null;
    return { sc, run: r, base: r.m, list: mgTierList(r), edit: fn => mgTiersEach(r, fn) };
  }
  const d = S.job.defaults, rm = sc.startsWith('room:') ? roomById(sc.slice(5)) : null;
  if (sc !== 'job' && !rm) return null;
  const rooms = rm ? [rm] : S.rooms;
  const list = (rm && moldTiersOwn(rm.settings)) || moldTiersOwn(d) || mgTsCommon(rooms, 'tiers') || [];
  const base = molding(rm ? roomSet('molding', rm) : d.molding), common = base || molding(mgTsCommon(rooms, 'base'));
  const st = moldStack(rm || { settings: {} });
  return { sc, room: rm, base, common, list, up: st.up, own: rm ? st.own : !!moldTiersOwn(d),
    edit: fn => {
      const L = clone(list); fn(L);
      const o = rm ? (rm.settings = rm.settings || {}) : d; o.moldTiers = L; delete o.moldTier;
      // Everything under it follows it now (like Make cabinets follow the room).
      rooms.forEach(x => { if (!rm && x.settings) { delete x.settings.moldTiers; delete x.settings.moldTier; } x.cabinets.forEach(c => delete c.moldTiers); });
    },
    setUp: v => { const o = rm ? (rm.settings = rm.settings || {}) : d; if (v) o.moldUp = v; else if (rm && has(d, 'moldUp') && +d.moldUp) o.moldUp = 0; else delete o.moldUp; if (!rm) S.rooms.forEach(x => { if (x.settings) delete x.settings.moldUp; }); } };
}
const mgTsWhere = T => T.run ? '' : T.room ? ` in ${T.room.name}` : ' in every room';
function mgTsAdd(sc) {
  const T = mgTs(sc); if (!T) return;
  const top = T.list.length ? molding(T.list[T.list.length - 1].mold) : T.base || T.common;
  // A crown on a flat band, a flat band on anything else.
  const pick = (top && top.profile === 'flat' ? S.moldings.find(m => !m.base && m.profile === 'crown') : S.moldings.find(m => !m.base && m.profile === 'flat' && !m.fill && !m.bottom)) || S.moldings.find(m => !m.base && !m.bottom);
  if (!pick) { flash('Add a molding to the Molding library first.'); return; }
  mutate(() => T.edit(L => L.push({ mold: pick.id, up: top ? top.h : 0 })));
  if (T.run) ui.moldSel = mgKey(T.run) + '^' + (T.list.length + 2);
  flash(`${pick.name} stacked on top${mgTsWhere(T)}. Pick its molding and how high up from the bottom of the one below it starts.`);
}
function mgTsDel(sc, n) {
  const T = mgTs(sc); if (!T || !T.list[n - 2]) return;
  mutate(() => T.edit(L => L.splice(n - 2, 1)));
  if (T.run) { ui.moldSel = mgKey(T.run); ui.moldSplit = ''; }
  flash(`Tier ${n} taken off${mgTsWhere(T)}. Ctrl+Z puts it back.`);
}
function mgTsMold(sc, n, id) {
  const T = mgTs(sc); if (!T || !molding(id)) return;
  mutate(() => T.edit(L => { if (L[n - 2]) L[n - 2].mold = id; }), true);
}
// How high the tier's bottom stands up from the bottom of the molding under it.
function mgTsUp(sc, n, v) {
  const T = mgTs(sc); if (!T) return;
  mutate(() => T.edit(L => { if (L[n - 2]) { L[n - 2].up = r3(Math.max(0, v)); delete L[n - 2].lap; } }), true);
}
// The bottom molding: a run's own elevation from the floor (dz on its edits), or for the job / a room how far up off the
// cabinet tops it starts.
function mgTsElev(sc, v) {
  const T = mgTs(sc); if (!T) return;
  if (T.run) {
    const r = T.run; if (r.generic) { const g = mgGen(r); if (g) mutate(() => { g.z = r3(v); }, true); return; }
    mutate(() => { const k = mgEK(mgKey(r)), E = mgE(), o = E[k] = E[k] || {}, dz = r3((+o.dz || 0) + v - r.z); if (Math.abs(dz) > 0.001) o.dz = dz; else delete o.dz; if (!Object.keys(o).length) delete E[k]; }, true);
    return;
  }
  mutate(() => T.setUp(r3(v)), true);
}
// The rows: tier 1 (the molding on the cabinets) and every tier stacked on it, bottom to top.
function mgTsHTML(sc, opt = {}) {
  const T = mgTs(sc); if (!T) return '';
  const list = S.moldings.filter(m => !m.base), on = opt.tier || 1, ds = `data-ts="${esc(T.sc)}"`;
  const row = (n, name, inner) => `<tr${on === n ? ' class="on"' : ''}><td class="n">${n}</td><td>${name}</td>${inner}</tr>`;
  const k0 = T.run ? mgKey(T.run) : '';
  const name1 = T.run ? `<span class="click" data-act="mg-pick" data-id="${esc(k0)}">${esc(T.base.name)}</span>` : T.base ? esc(T.base.name) : '<span class="muted">The molding on the cabinets</span>';
  const elev = T.run ? `<label class="mg-tin"><input type="text" class="num mg-ts-elev" ${ds} value="${esc(fmtLen(r3(T.run.z)))}" aria-label="Bottom molding height from the floor" title="Where its bottom sits, from the floor"><span class="muted">from the floor</span></label>`
    : `<label class="mg-tin"><input type="text" class="num mg-ts-elev" ${ds} value="${esc(fmtLen(r3(T.up || 0)))}" aria-label="Bottom molding up off the cabinet tops" title="0 = on the cabinet tops (a flat band sits down on the doors)"><span class="muted">up off the cabinet tops</span></label>`;
  let lowH = T.run ? T.run.h : T.common ? T.common.h : 0;
  const rows = T.list.map((t, i) => {
    const n = i + 2, m = molding(t.mold), up = moldTierUp(lowH, t); lowH = m ? m.h : 0;
    return row(n, `<select class="mg-ts-mold" ${ds} data-t="${n}" aria-label="Tier ${n} molding">${list.map(x => `<option value="${esc(x.id)}"${x.id === t.mold ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`,
      `<td><label class="mg-tin"><input type="text" class="num mg-ts-up" ${ds} data-t="${n}" value="${esc(fmtLen(r3(up)))}" aria-label="Tier ${n} starts up from the bottom of tier ${n - 1}" title="From the bottom of the molding under it to the bottom of this one. The full height of the one under = standing on its top; less = lapping down over its face."><span class="muted">up from the bottom of ${n - 1}</span></label></td>
      <td>${T.run ? `<button class="btn sm" data-act="mg-pick" data-id="${esc(k0 + '^' + n)}" aria-label="Pick tier ${n}">Pick</button>` : ''}<button class="btn sm danger" data-act="mg-ts-del" data-id="${esc(T.sc + '|' + n)}" aria-label="Take tier ${n} off">${icon('trash')}</button></td>`);
  }).join('');
  return `<table class="t mg-tlist"><thead><tr><th class="r">#</th><th>Molding</th><th>Where its bottom sits</th><th></th></tr></thead><tbody>
    ${row(1, name1, `<td>${elev}</td><td></td>`)}${rows}</tbody></table>
    <div class="row-actions"><button class="btn sm" data-act="mg-ts-add" data-id="${esc(T.sc)}">${icon('plus')}Add a tier on top</button></div>`;
}
function mgTiersHTML(r, sel) {
  if (r.base || r.m.bottom) return '';
  const b0 = mgTierBase(r);
  return `<div class="mg-tiers"><div class="mg-th"><b>Tiers</b> <span class="muted">stacked one on the other, bottom to top</span></div>${mgTsHTML('run:' + mgKey(b0), { tier: r.tier || 1 })}</div>`;
}
function mgReset(key) {
  const r = mgRun(key); if (!r || r.generic) return;
  mutate(() => { const k = mgEK(key), o = mgE()[k]; if (o) { ['ovS', 'ovE', 'retS', 'retE', 'dz'].forEach(x => delete o[x]); if (!Object.keys(o).length) delete mgE()[k]; } });
}
function mgBringBack() {
  const n = mgDeleted().length; if (!n) return;
  mutate(() => { const E = mgE(); Object.keys(E).forEach(k => { if (E[k] && E[k].del) { delete E[k].del; if (!Object.keys(E[k]).length) delete E[k]; } }); });
  flash(`${n} molding run${n === 1 ? '' : 's'} put back.`);
}
// Where a split at plan point p cuts: snapped to the joints between the cabinets along the run.
function mgSplitT(r, p, fine) {
  const lo = r.start + 1, hi = r.end - 1, t = Math.max(lo, Math.min(hi, mgGeo(r).along(p)));
  const joints = [];
  S.cabinets.forEach(c => { if (c.wall === r.wall && c.side === r.side) joints.push(c.off, c.off + c.w); });
  return Math.max(lo, Math.min(hi, mgSnap(t, joints.filter(v => v >= lo && v <= hi), 12 * ui.px, fine)));
}
function mgCut(key, t) {
  const r = mgRun(key); if (!r) return;
  if (!(t > r.start + 0.5 && t < r.end - 0.5)) { flash('Cut inside the run.'); return; }
  const g = mgGen(r); let nk = key;
  mutate(() => {
    if (g) {
      const s = +g.off || 0, g2 = { ...clone(g), id: uid('gm'), off: r3(t), len: r3(s + (+g.len || 0) - t), retS: false };
      g.len = r3(t - s); g.retE = false; S.genMolds.push(g2);
      return;
    }
    const E = mgE(), par = r.parent || key, P = E[par] = E[par] || {}, cut = r3(t);
    P.cuts = [...new Set([...(P.cuts || []), cut])].sort((a, b) => a - b);
    // This piece's right-hand end edits go with the new piece past the cut.
    const mine = E[mgEK(key)], nkey = par + '>' + cut;
    if (mine) { const nw = {}; ['ovE', 'retE'].forEach(k => { if (has(mine, k)) { nw[k] = mine[k]; delete mine[k]; } }); if (Object.keys(nw).length) E[nkey] = nw; }
    nk = key;
  });
  ui.moldSplit = ''; ui.moldSplitT = NaN; ui.moldSel = nk;
  flash('Run cut in two. Ctrl+Z puts it back; Join puts the pieces together again.');
  renderRoom();
}
// The run this one joins to end to end: a piece of the same split run, or a placed run touching it. { r, mine }.
function mgJoinable(r) {
  if (!r) return null;
  for (const q of moldingRuns()) {
    if (q === r || mgKey(q) === mgKey(r) || q.wall !== r.wall || q.side !== r.side) continue;
    const sameRun = !r.generic && !q.generic && r.parent && q.parent === r.parent && (q.tier || 0) === (r.tier || 0);
    const placed = r.generic && q.generic && Math.abs(q.z - r.z) < 0.5;
    if (!sameRun && !placed) continue;
    if (Math.abs(q.start - r.end) < 0.6 || (sameRun && r.cutE && q.cutS && q.start >= r.end - 0.6 && q.start - r.end < 24)) return { r: q, mine: 'E' };
    if (Math.abs(q.end - r.start) < 0.6 || (sameRun && r.cutS && q.cutE && r.start >= q.end - 0.6 && r.start - q.end < 24)) return { r: q, mine: 'S' };
  }
  return null;
}
function mgJoin(key) {
  const r = mgRun(key), n = mgJoinable(r);
  if (!n) { flash(r && !r.generic ? 'Only a run that was split can be joined back (two automatic runs sit at different depths or moldings).' : 'No placed run touches this one end to end.'); return; }
  const [L, R] = n.mine === 'E' ? [r, n.r] : [n.r, r];
  let keep = mgKey(L);
  mutate(() => {
    if (r.generic) {
      const a = mgGen(L), b = mgGen(R), s = Math.min(+a.off || 0, +b.off || 0), e = Math.max((+a.off || 0) + (+a.len || 0), (+b.off || 0) + (+b.len || 0));
      a.off = r3(s); a.len = r3(e - s); a.retE = !!b.retE; S.genMolds = S.genMolds.filter(x => x.id !== b.id); keep = 'g.' + a.id;
      return;
    }
    const E = mgE(), P = E[L.parent] || {}, rk = mgEK(mgKey(R)), cut = rk.split('>')[1];
    P.cuts = (P.cuts || []).filter(t => String(r3(t)) !== cut && Math.abs(t - +cut) > 0.01);
    if (!P.cuts.length) delete P.cuts;
    const ro = E[rk] || {}, lk = mgEK(mgKey(L)), lo = E[lk] = E[lk] || {};
    ['ovE', 'retE'].forEach(k => { if (has(ro, k)) lo[k] = ro[k]; else delete lo[k]; });
    delete E[rk];
    Object.keys(E).forEach(k => { if (E[k] && !Object.keys(E[k]).length) delete E[k]; });
  });
  ui.moldSel = keep; flash('Joined into one run. Ctrl+Z splits it again.'); renderRoom();
}
function mgSplitStart(key) {
  if (!mgRun(key)) return;
  if (typeof setView === 'function' && ui.viewMode !== 'plan' && ui.viewMode !== 'split') setView('plan');
  ui.moldSplit = key; ui.moldSplitT = NaN; renderPlan();
  flash('Click on the run where it should be cut. It snaps to the joints between cabinets (Shift for anywhere). Esc cancels.');
}

/* ---------- The panel ---------- */
function moldRunsCard() {
  const runs = moldingRuns(), sel = mgSelKey(), r = sel && mgRun(sel), rm = curRoom(), gone = mgDeleted().length;
  const b = (act, id, txt, cls = '', title = '', pressed) => `<button class="btn sm${cls}" data-act="${act}" data-id="${esc(id)}"${title ? ` title="${esc(title)}"` : ''}${pressed !== undefined ? ` aria-pressed="${!!pressed}"` : ''}>${txt}</button>`;
  let ed = '';
  if (r) {
    const le = mgLeftEnd(r), re = le === 'S' ? 'E' : 'S', list = S.moldings.slice().sort((a, c) => (c.base ? 1 : 0) - (a.base ? 1 : 0) === 0 ? 0 : r.base ? (c.base ? 1 : 0) - (a.base ? 1 : 0) : (a.base ? 1 : 0) - (c.base ? 1 : 0));
    ed = `<div class="mg-ed"><div class="mg-title"><b>${esc(mrunName(r))}</b> <span class="muted">${r.base ? 'base' : r.tier ? 'tier ' + r.tier : 'crown'} · ${fmtLen(r3(r.len), 1)} of molding (${fmtLen(r3(r.front), 1)} front${r.returns ? ` + ${fmtLen(r3(r.returns), 1)} returns` : ''})</span></div>
      <div class="mg-row"><label class="f"><span>Molding</span><select class="mg-prof" data-id="${esc(sel)}">${list.map(m => `<option value="${esc(m.id)}"${m.id === r.m.id ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
      <label class="f"><span>Length along the wall</span><input type="text" class="num mg-len" data-id="${esc(sel)}" value="${esc(fmtLen(r3(r.end - r.start)))}"></label></div>
      <div class="row-actions mg-acts">${b('mg-ret', sel + '|' + le, 'Left return', '', 'Turn the return on the left end on or off', r['ret' + le])}${b('mg-ret', sel + '|' + re, 'Right return', '', 'Turn the return on the right end on or off', r['ret' + re])}
      ${b('mg-split', sel, `${icon('vsplit')}Split`, '', 'Cut this run in two where you click on it in the plan')}${mgJoinable(r) ? b('mg-join', sel, `${icon('join')}Join`, '', 'Put it back together with the piece touching its end') : ''}
      ${r.edited ? b('mg-reset', sel, `${icon('undo')}Normal`, '', 'Take off this run\'s moved ends and return changes') : ''}${b('mg-del', sel, `${icon('trash')}Delete`, ' danger', 'Delete this run (Delete key)')}${b('mg-done', '', 'Done')}</div>
      ${mgTiersHTML(r, sel)}
      <div class="note">Drag the round handles on the plan to move an end (Shift: no snapping). Click an end's tag to turn its return on or off.${r.generic ? '' : ' This run follows its cabinets; your changes stay on through Auto build molding.'}</div></div>`;
  }
  const rows = runs.map(q => { const k = mgKey(q); return `<tr class="click${k === sel ? ' on' : ''}" data-act="mg-pick" data-id="${esc(k)}" data-mgrow="${esc(k)}"><td>${esc(mrunName(q))}${q.tier ? ` <span class="badge">tier ${q.tier}</span>` : ''}${q.edited ? ' <span class="badge">edited</span>' : ''}${q.cutS || q.cutE ? ' <span class="badge">split</span>' : ''}</td><td>${esc(q.m.name)}</td><td class="n">${fmtLen(r3(q.len), 1)}</td><td class="muted">${['S', 'E'].filter(e => q['ret' + e]).length} of 2</td></tr>`; }).join('');
  return `<div class="card cardbody mg-card"><div class="mg-head"><b>Molding runs in ${esc(rm.name)}</b> <span class="muted">Click a run here, on the plan or in 3D to change it.</span></div>${ed}
    ${runs.length ? `<div class="tscroll"><table class="t mg-list"><thead><tr><th>Run</th><th>Molding</th><th class="r">Length</th><th>Returns</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="note">No molding runs in ${esc(rm.name)} yet. Auto build molding below, or Draw molding runs.</div>`}
    ${gone ? `<div class="row-actions"><span class="muted">${gone} run${gone === 1 ? '' : 's'} deleted.</span>${b('mg-back', '', 'Bring back')}</div>` : ''}</div>`;
}
function moldGripAct(a, id, el) {
  const [key, e] = String(id || '').split('|');
  switch (a) {
    case 'mg-pick': if (ui.moldSel === key) moldUnpick(); else moldPick(key); return true;
    case 'mg-done': moldUnpick(); return true;
    case 'mg-ret': mgToggleRet(key, e); return true;
    case 'mg-split': mgSplitStart(key); return true;
    case 'mg-join': mgJoin(key); return true;
    case 'mg-reset': mgReset(key); return true;
    case 'mg-del': mgDelete(key); return true;
    case 'mg-back': mgBringBack(); return true;
    case 'mg-ts-add': mgTsAdd(id); return true;
    case 'mg-ts-del': { const i = String(id).lastIndexOf('|'); mgTsDel(String(id).slice(0, i), +String(id).slice(i + 1)); return true; }
  }
  void el; return false;
}
document.addEventListener('change', e => {
  const t = e.target; if (!t || !t.classList) return;
  if (t.classList.contains('mg-prof')) { mgSetMold(t.dataset.id, t.value); return; }
  if (t.classList.contains('mg-ts-mold')) { mgTsMold(t.dataset.ts, +t.dataset.t, t.value); return; }
  if (t.classList.contains('mg-ts-up')) { const v = parseLen(t.value); if (!(v >= 0)) { flash('Enter how high up from the bottom of the one below, like 4 or 5.'); return; } mgTsUp(t.dataset.ts, +t.dataset.t, v); return; }
  if (t.classList.contains('mg-ts-elev')) { const v = parseLen(t.value); if (!isFinite(v)) { flash('Enter a height, like 96 or 1/2.'); return; } mgTsElev(t.dataset.ts, v); return; }
  if (t.classList.contains('mg-len')) { const v = parseLen(t.value); if (!(v >= 1)) { flash('Enter a length, like 96 or 48 1/2.'); return; } mgSetLen(t.dataset.id, v); }
});

/* ---------- Mouse on the plan ---------- */
let mgDrag = null;
document.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !e.target.closest || !e.target.closest('#plan') || mgBusy() || !moldMode()) return;
  const gEl = e.target.closest('[data-mgg]'), tEl = e.target.closest('[data-mgt]');
  if (tEl) {
    e.stopPropagation(); e.preventDefault();
    const [key, end] = tEl.dataset.mgt.split('|'); ui.suppressClick = true; setTimeout(() => { ui.suppressClick = false; }, 0);
    mgToggleRet(key, end); return;
  }
  if (gEl) {
    const [key, part] = gEl.dataset.mgg.split('|'), r = mgRun(key); if (!r) return;
    e.stopPropagation(); e.preventDefault();
    const g = mgGen(r);
    mgDrag = { key, part, x: e.clientX, y: e.clientY, live: false, snap: JSON.stringify(S), g0: g ? { off: +g.off || 0, len: +g.len || 0 } : null, base: mgBase(key, r), cur: { start: r.start, end: r.end }, ends: mgSnaps(r) };
    return;
  }
  const p = toWorld(e);
  // 0.64.553: a press on the picked ceiling beam drags the beam (views2d.js), even where a run lies under it.
  if (!ui.moldSplit && ui.beamPick && typeof beamHitPlan === 'function' && (beamHitPlan(p) || {}).id === ui.beamPick) return;
  // Split mode: a click on the run cuts it; anywhere else cancels.
  if (ui.moldSplit) {
    e.stopPropagation(); e.preventDefault();
    const r = mgRun(ui.moldSplit), hit = r && mgHitAt(p, 10 * ui.px).find(h => h.key === ui.moldSplit);
    if (!hit) { ui.moldSplit = ''; ui.moldSplitT = NaN; renderPlan(); flash('Split cancelled.'); return; }
    mgCut(ui.moldSplit, mgSplitT(r, p, e.shiftKey)); return;
  }
  const hits = mgHitAt(p, 5 * ui.px);
  if (!hits.length) { if (ui.moldSel) { ui.moldSel = ''; renderPlan(); renderDock(); } return; }
  e.stopPropagation(); e.preventDefault();
  // Clicking again where two runs lie over each other picks the next one.
  const i = hits.findIndex(h => h.key === ui.moldSel), h = hits[i >= 0 ? (i + 1) % hits.length : 0];
  ui.suppressClick = true; setTimeout(() => { ui.suppressClick = false; }, 0);
  moldPick(h.key);
}, true);
document.addEventListener('pointermove', e => {
  const d = mgDrag;
  if (d) {
    if (!d.live && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) return;
    d.live = true;
    const r = mgRun(d.key); if (!r) return;
    const t = mgSnap(mgGeo(r).along(toWorld(e)), d.ends, 8 * ui.px, e.shiftKey);
    mgSetEnd(d, t);
    const r2 = mgRun(d.key); d.read = r2 ? `${fmtLen(r3(r2.end - r2.start), 1)} long` : '';
    renderPlan(); if (typeof renderElev === 'function' && ui.viewMode !== 'plan') renderElev();
    return;
  }
  if (ui.moldSplit && e.target.closest && e.target.closest('#plan')) {
    const r = mgRun(ui.moldSplit); if (!r) return;
    const t = mgSplitT(r, toWorld(e), e.shiftKey);
    if (t !== ui.moldSplitT) { ui.moldSplitT = t; renderPlan(); }
  }
});
document.addEventListener('pointerup', () => {
  const d = mgDrag; mgDrag = null; if (!d) return;
  if (d.live) { undoStack.push(d.snap); redoStack = []; save(); ui.suppressClick = true; render(); setTimeout(() => { ui.suppressClick = false; }, 0); }
});
document.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape' && (ui.moldSplit || mgSelKey())) {
    e.stopImmediatePropagation();
    if (ui.moldSplit) { ui.moldSplit = ''; ui.moldSplitT = NaN; renderPlan(); flash('Split cancelled.'); } else moldUnpick();
    return;
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && mgSelKey() && !ui.sel && $('#ctxmenu').hidden) { e.preventDefault(); e.stopImmediatePropagation(); mgDelete(ui.moldSel); }
}, true);
// The elevation: a click on a molding run picks it.
document.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !e.target.closest || mgBusy()) return;
  const el = e.target.closest('#elev [data-mg]'); if (!el) return;
  e.stopPropagation(); e.preventDefault(); ui.suppressClick = true; setTimeout(() => { ui.suppressClick = false; }, 0);
  moldPick(el.dataset.mg, true);
}, true);

/* ---------- Drawing molding by hand (Draw › Molding) ---------- */
// 0.64.253 (Ayden 2026-12-07: "drawing molding doesnt work, it needs to be snapable to the wall cabinets/uppers"): a
// click near an upper (or tall) cabinet goes on that cabinet's wall, at its door face, and snaps to its ends, the ends of
// the cabinets beside it and the walls. It used to take the nearest wall face, which near a corner was the side wall, so
// the two clicks landed on different walls and nothing was drawn.
function moldDrawSnap(p) {
  const tol = 12 * (ui.px || 1), ups = S.cabinets.filter(c => !c.autoOf && c.cat !== 'Base' && wall(c.wall));
  let best = null;
  ups.forEach(c => {
    const poly = cabPoly(c); if (!poly) return;
    let d = inPoly(p, poly) ? 0 : Infinity;
    if (d) for (let i = 0; i < poly.length; i++) d = Math.min(d, mgSegD(p, poly[i], poly[(i + 1) % poly.length]));
    if (d > tol) return;
    // Uppers first, then talls; nearer the front wins a tie.
    const rank = d + (c.cat === 'Wall' ? 0 : 0.5);
    if (!best || rank < best.rank) best = { c, rank };
  });
  if (!best) return null;
  return moldDrawAt(best.c.wall, best.c.side || 1, null, p, best.c, best.rank);
}
// 0.64.309: the point on one wall's uppers a drawn run starts or ends at: along-wall place a (or the mouse p's place),
// snapped to the uppers' and talls' ends, their fillers, the wall faces and the other placed runs, out at the door face
// of the uppers there. Both ends of a run come from here, so they always land on the same wall (moldSnap).
function moldDrawAt(wallId, side, a, p, c0, d) {
  const w = wall(wallId); if (!w) return null;
  const tol = 12 * (ui.px || 1), g = wg(w), f = w.thick / 2;
  const ups = S.cabinets.filter(k => !k.autoOf && k.cat !== 'Base' && k.wall === wallId && (k.side || 1) === side);
  if (a === null) a = (p.x - w.x1) * g.u.x + (p.y - w.y1) * g.u.y;
  const snaps = [];
  ups.forEach(k => { snaps.push(k.off, k.off + k.w); (typeof fillersOf === 'function' ? fillersOf(k) : []).forEach(x => snaps.push(x.a0, x.a1)); });
  if (typeof wallFaces === 'function') { const F = wallFaces(wallId, side); snaps.push(F.lo, F.hi); }
  (S.genMolds || []).forEach(q => { if (q.wall === wallId && (+q.side || 1) === side) snaps.push(+q.off || 0, (+q.off || 0) + (+q.len || 0)); });
  a = Math.max(0, Math.min(g.L, mgSnap(a, snaps.filter(isFinite), tol * 1.5, !!ui.shift)));
  // Out at the door face of the uppers there; past their ends, the nearest one's.
  const under = ups.filter(k => a >= k.off - 0.5 && a <= k.off + k.w + 0.5);
  const near = under.length ? under : c0 ? [c0] : ups.length ? [ups.reduce((b, k) => Math.min(Math.abs(a - k.off), Math.abs(a - k.off - k.w)) < Math.min(Math.abs(a - b.off), Math.abs(a - b.off - b.w)) ? k : b)] : [];
  const face = near.length ? Math.max(...near.map(k => moldFace(k, false))) : 0;
  return { wall: wallId, side, a, d: d || 0, pt: wallPt(w, g, side, a, f + face), cab: near.length ? near[0].id : null };
}
// Returns for a drawn run: on at an end where the uppers stop with nothing beside them (no wall, no other upper).
function moldDrawReturns(wallId, side, a0, a1) {
  const ups = S.cabinets.filter(c => !c.autoOf && c.cat !== 'Base' && c.wall === wallId && (c.side || 1) === side);
  const F = typeof wallFaces === 'function' ? wallFaces(wallId, side) : { lo: -1e9, hi: 1e9 };
  const open = (at, dir) => {
    if (dir < 0 ? at <= F.lo + 0.5 : at >= F.hi - 0.5) return false;
    const atEnd = ups.some(c => Math.abs((dir < 0 ? c.off : c.off + c.w) - at) < 0.5);
    const beside = ups.some(c => Math.abs((dir < 0 ? c.off + c.w : c.off) - at) < 0.5);
    return atEnd && !beside;
  };
  return { retS: open(a0, -1), retE: open(a1, 1) };
}
