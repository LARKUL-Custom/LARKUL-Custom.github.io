/* ---------- Foot rails and bar rails (0.64.315) ---------- */
// Ayden 2026-12-09 (Covered Bridge island: "brass footrail"; H5 Lyfe Hardware brass footrail, 2" round, 8' long, on
// brackets 6" in from the ends and 3'-10" apart): a bought rail on brackets that runs along the seating side of an
// island, peninsula or bar. A fixture like a curtain: { kind: 'rail', wall, side, off, w (length), elev (bottom of the
// tube), h = d = tube diameter, out (tube centre from the wall face), mount (the face its brackets fix to, from the wall
// face), brk (bracket count, 0 = auto), color, rate ($/ft), brkRate ($ each) }.
// Drawn in plan, elevation and 3D; priced as bought hardware (Hardware on Pricing › Quote) and on the hardware counts.
'use strict';
const RAIL_PROJ = 3.5;   // tube centre in front of the face its brackets fix to
const RAIL_RATE = 40, RAIL_BRK_RATE = 35;   // GUESS starting prices (Ayden to set): $ per foot of tube, $ per bracket
// Brackets: 6" in from each end, then no more than 48" apart (the drawing's 3'-10" spacing on an 8' rail gives 3).
function railBrackets(f) {
  const L = +f.w || 0, n = +f.brk > 0 ? Math.round(+f.brk) : Math.max(2, Math.ceil(Math.max(0, L - 12) / 48) + 1), a = Math.min(6, L / 4);
  return n < 2 ? [L / 2] : Array.from({ length: n }, (_, i) => a + (L - 2 * a) * i / (n - 1));
}
const railDia = f => Math.max(0.5, +f.h || 2);
// Where the rail goes off the wall line: in front of the face of what stands on that side of the line where it runs. A
// run with room behind it on that side (an island's seating side faces the wall line; the cabinets start 6"+ out from it)
// takes its brackets on that back face and the rail hangs toward the line; otherwise the rail is in front of the fronts.
// Set by hand (f.outSet) it stays.
function railFit(f) {
  if (!f || f.kind !== 'rail' || f.outSet) return false;
  const sd = k => +k.side || 1, near = (S.cabinets || []).filter(k => !k.autoOf && k.wall === f.wall && sd(k) === sd(f) && k.off < f.off + f.w - 0.5 && f.off < k.off + k.w - 0.5 && (+k.elev || 0) < (+f.elev || 0) + railDia(f));
  if (!near.length) return false;
  const back = Math.min(...near.map(k => +k.outset || 0)), front = Math.max(...near.map(k => (+k.outset || 0) + (+k.d || 0) + (k.cat === 'Base' || k.cat === 'Tall' ? 0.875 : 0)));
  const [mount, out] = back >= RAIL_PROJ + 2 ? [back, back - RAIL_PROJ] : [front, front + RAIL_PROJ];
  if (Math.abs((+f.mount || 0) - mount) < 0.01 && Math.abs((+f.out || 0) - out) < 0.01) return false;
  f.mount = r3(mount); f.out = r3(out); return true;
}
function railFitAll() { let n = 0; (S.fixtures || []).forEach(f => { if (railFit(f)) n++; }); return n; }
// Plan: the tube and its brackets back to the face they fix to.
function railPlanSVG(f, P, h, cls, id) {
  const n3 = v => Math.round(v * 1000) / 1000, o = +f.out || 0, m = has(f, 'mount') ? +f.mount : o - RAIL_PROJ, r = railDia(f) / 2, pt = q => n3(q.x) + ',' + n3(q.y);
  const box = (a0, a1, b0, b1) => [P(f.off + a0, h + b0), P(f.off + a1, h + b0), P(f.off + a1, h + b1), P(f.off + a0, h + b1)].map(pt).join(' ');
  let s = `<polygon class="${cls}" points="${box(0, f.w, o - r, o + r)}" style="fill:${esc(f.color || '#a08452')}"${id}/>`;
  railBrackets(f).forEach(x => { s += `<polygon class="fx-line nss" points="${box(x - 0.4, x + 0.4, Math.min(o, m), Math.max(o, m))}"${id}/>`; });
  if (fixtSel(f.id)) s += `<polygon class="fixt sel nss" points="${polyPts(fixtPoly(f))}" style="fill:none"/>`;
  return s + `<polygon class="fx-hit" points="${polyPts(fixtPoly(f))}"${id}/>`;
}
// Elevation: the tube with its end caps and the bracket feet behind it.
function railElevArt(f, x, y, R, P, side) {
  const d = railDia(f), w = +f.w || 0, n3 = v => Math.round(v * 1000) / 1000, c = esc(f.color || '#a08452');
  const shape = `<rect class="CLS" x="${n3(x)}" y="${n3(y)}" width="${n3(w)}" height="${n3(d)}" rx="${n3(d / 2)}" style="fill:${c}"/>`;
  let art = '';
  railBrackets(f).map(a => side === -1 ? w - a : a).forEach(a => { art += R(x + a - 0.75, y + d / 2 - 0.75, 1.5, 1.5, 'fx-hdl', 0.75); });
  return { shape, art };
}
// 3D: a round tube with end caps, each bracket an arm from the face it fixes to round under the tube.
function rail3(f, grp, hot) {
  const d = railDia(f), r = d / 2, w = +f.w || 0, z = +f.out || 0, m = has(f, 'mount') ? +f.mount : z - RAIL_PROJ, y = (+f.elev || 0) + r;
  if (w < 1) return;
  const R = typeof R3 !== 'undefined' && R3, mat = hot || (R && typeof metal3 === 'function' ? metal3(f.color || '#a08452') : flat3(f.color || '#a08452'));
  const tube = bar3(w, r, mat); tube.position.set(w / 2, y, z); grp.add(tube);
  [0, w].forEach(x => { const cap = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 16, 10), mat); cap.position.set(x, y, z); grp.add(cap); });
  const len = Math.abs(m - z), arm = Math.max(0.3, d * 0.28);
  railBrackets(f).forEach(x => {
    if (len > 0.1) { const g = new THREE.CylinderGeometry(arm, arm, len, 12); g.rotateX(Math.PI / 2); const a = new THREE.Mesh(g, mat); a.position.set(x, y - r * 0.6, (m + z) / 2); grp.add(a); }
    const rose = new THREE.CylinderGeometry(arm * 2.2, arm * 2.2, 0.35, 16); rose.rotateX(Math.PI / 2); const ro = new THREE.Mesh(rose, mat); ro.position.set(x, y - r * 0.6, m + (m > z ? -0.17 : 0.17)); grp.add(ro);
  });
}
function railProps(f, R) {
  const n = railBrackets(f).length, ft = (+f.w || 0) / 12;
  return `<div class="grid2">${fld('Tube size', R, 'h', railDia(f), 'len')}${fld('Brackets', R, 'brk', +f.brk > 0 ? +f.brk : 0, 'num', { ph: String(n) })}
    ${fld('Out from the wall (tube centre)', R, 'out', +f.out || 0, 'len')}${fld('Brackets fix to (from the wall)', R, 'mount', has(f, 'mount') ? +f.mount : r3((+f.out || 0) - RAIL_PROJ), 'len')}
    <label class="checkrow">${ctl(R, 'ownerFurnished', !!f.ownerFurnished, 'bool', { label: 'Owner supplies the rail' })} Owner supplies the rail and brackets (no cost on the job; installing it is still ours)</label>
    ${fld('Finish', R, 'color', f.color || '#a08452', 'color')}${fld('Price per foot', R, 'rate', has(f, 'rate') ? f.rate : RAIL_RATE, 'num')}${fld('Each bracket', R, 'brkRate', has(f, 'brkRate') ? f.brkRate : RAIL_BRK_RATE, 'num')}</div>
    <div class="note">Bought hardware: ${fmtLen(+f.w || 0)} of tube (${money(ft * railRate(f))}) and ${n} bracket${n === 1 ? '' : 's'} (${money(n * railBrkRate(f))}) go on Pricing › Quote under Hardware. Brackets sit 6" in from the ends and no more than 48" apart unless you set how many. Out from the wall follows the cabinets it runs along until you change it.</div>`;
}
const railRate = f => has(f, 'rate') && f.rate !== '' ? +f.rate || 0 : RAIL_RATE;
const railBrkRate = f => has(f, 'brkRate') && f.brkRate !== '' ? +f.brkRate || 0 : RAIL_BRK_RATE;
// The room's rails as hardware: { lines (priced, Hardware group), hw (counts for the hardware list) }.
function railPrices() {
  const lines = [], hw = {};
  (S.fixtures || []).filter(f => f.kind === 'rail' && +f.w > 0).forEach(f => {
    // 0.64.492: a rail the owner supplies is listed (counts) but costs nothing, like owner-supplied hardware.
    const ft = (+f.w || 0) / 12, n = railBrackets(f).length, nm = fixtName(f), amt = f.ownerFurnished ? 0 : ft * railRate(f) + n * railBrkRate(f);
    hw[`${nm} (feet of tube)`] = r3((hw[`${nm} (feet of tube)`] || 0) + ft); hw[`${nm} brackets`] = (hw[`${nm} brackets`] || 0) + n;
    if (amt > 0) lines.push({ name: `${nm} (${ftLen(ft)} ft × ${money(railRate(f))}, ${n} brackets × ${money(railBrkRate(f))})`, amount: amt, grp: 'hw', rail: true });
  });
  return { lines, hw };
}
