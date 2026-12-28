/* ---------- Verify: does a product scale every way and stay together? ----------
   0.64.472 (Ayden 2026-12-16: "a verify option that checks and sees if the product is parametric so it can scale all ways and
   stay consistent", "some angles are hard to calculate").
   A Mozaik product (every hood, and anything else from a Mozaik library) is built from formulas. A part whose formula was
   saved as a plain number, or an angle that isn't worked out from the sizes, looks right at the library size and wrong at any
   other. Verify builds the product with its own settings at its size and at eight others (narrower/wider, shorter/taller,
   shallower/deeper, all smaller, all bigger) and compares each build with the one at its size:
   - a part that spans the product one way but doesn't grow or shrink with it (a number, not a formula),
   - parts that touch at its size and come apart at another (an angled rib leaving the skin), or run further into each other,
   - a part that pokes out of the product's box further than it does at its size,
   - a cut or hole that runs off its part, a part that folds over itself, a size that won't work out (no number).
   Angled parts are listed with the angle they get at each size, so an angle that never changes stands out.
   Bought metal (blowers, liners) and kerfed skins (saved flat, bent over the ribs when drawn) are left out.
   Nothing is changed. Hood tab and Shape tab › Verify. */
'use strict';
const VERIFY_SIZES = [
  ['Narrower', [0.8, 1, 1]], ['Wider', [1.3, 1, 1]], ['Shorter', [1, 0.8, 1]], ['Taller', [1, 1.25, 1]],
  ['Shallower', [1, 1, 0.8]], ['Deeper', [1, 1, 1.25]], ['All smaller', [0.8, 0.8, 0.8]], ['All bigger', [1.3, 1.25, 1.25]],
];
const VFY_TOUCH = 0.5, VFY_APART = 1.5, VFY_INTO = 1.5, VFY_OUT = 1.5; // mm (1/16" is shop slop, not a problem)

// One build in the product's own frame (x across W, y back through D, z up through H), mm.
function vfyBuild(c, w, h, d) {
  const v = clone(c); v.w = w; v.h = h; v.d = d;
  let r = null; try { r = mozRun(v); } catch (e) { return { err: e.message || String(e) }; }
  if (!r) return { err: 'it would not build' };
  const parts = r.parts.map((q, i) => {
    if (!(q.qty > 0) || !q.outline || q.outline.length < 3) return null;
    // Bought metal (a blower, a liner) keeps its own size; a kerfed skin is saved flat and bent over the ribs when drawn.
    if (q.group === 'metal' || (typeof mozSkin === 'function' && mozSkin(r, q, w * 25.4))) return null;
    const bad = ![q.L, q.W, q.T, q.pos.x, q.pos.y, q.pos.z].every(isFinite) || q.outline.some(p => !isFinite(p.x) || !isFinite(p.y));
    if (bad) return { i, name: q.name, bad: true };
    const R = mozRot(q.ang, q.axes), P = [q.pos.x, q.pos.y, q.pos.z], T = q.T, poly = q.outline.map(p => [p.x, p.y]);
    const toW = (x, y, z) => [0, 1, 2].map(k => R[k][0] * x + R[k][1] * y + R[k][2] * z + P[k]);
    const toL = w => [0, 1, 2].map(j => R[0][j] * (w[0] - P[0]) + R[1][j] * (w[1] - P[1]) + R[2][j] * (w[2] - P[2]));
    // Points round the outline on both faces and through the middle.
    const pts = [];
    poly.forEach((a, k) => { const b = poly[(k + 1) % poly.length]; for (let s = 0; s < 6; s++) { const t = s / 6, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; [0, T / 2, T].forEach(z => pts.push(toW(x, y, z))); } });
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; pts.forEach(p => p.forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }));
    // Which way the part faces: its angle off level and off square, in degrees (what a saw or a CNC sets).
    const n = [R[0][2], R[1][2], R[2][2]], tilt = Math.round(Math.acos(Math.min(1, Math.abs(n[2]))) * 180 / Math.PI * 10) / 10;
    const ax = [R[0][0], R[1][0], R[2][0]], turn = Math.round(Math.atan2(Math.abs(ax[1]), Math.abs(ax[0])) * 180 / Math.PI * 10) / 10;
    return { i, name: q.name, T, poly, toL, pts, lo, hi, tilt, turn, uncrossed: !!q.uncrossed };
  });
  let off = []; try { off = mozOffPart(r).map(o => o.name); } catch (_) {}
  return { W: w * 25.4, H: h * 25.4, D: d * 25.4, parts, off };
}
// How far a world point is outside a part (+), or inside it (-), mm.
function vfySd(p, w) {
  const [x, y, z] = p.toL(w), poly = p.poly;
  let inside = false, d = 1e9;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    const dx = xj - xi, dy = yj - yi, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / l2)) : 0;
    d = Math.min(d, Math.hypot(x - xi - dx * t, y - yi - dy * t));
  }
  const dz = z < 0 ? -z : z > p.T ? z - p.T : -Math.min(z, p.T - z), d2 = inside ? -d : d;
  if (d2 <= 0 && dz <= 0) return Math.max(d2, dz);
  return Math.hypot(Math.max(0, d2), Math.max(0, dz));
}
// Gap between two parts (+) or how far they run into each other (-), mm.
function vfyGap(a, b) {
  if (a.lo.some((v, k) => v > b.hi[k] + 5) || b.lo.some((v, k) => v > a.hi[k] + 5)) return 99;
  let m = 1e9; a.pts.forEach(w => { m = Math.min(m, vfySd(b, w)); }); b.pts.forEach(w => { m = Math.min(m, vfySd(a, w)); }); return m;
}
const vfyIn = mm => fmtLen(mm / 25.4, 1);

function verifyProduct(c) {
  const base = vfyBuild(c, c.w, c.h, c.d), out = { sizes: [], problems: [], angles: [], ok: 0, at: Date.now() };
  if (base.err) { out.problems.push(`It doesn't build at its own size: ${base.err}.`); return out; }
  const live = base.parts.filter(p => p && !p.bad);
  // Pairs that touch (or sit in each other's dados) at its own size.
  const pairs = [];
  for (let a = 0; a < live.length; a++) for (let b = a + 1; b < live.length; b++) { const g = vfyGap(live[a], live[b]); if (g < VFY_TOUCH) pairs.push([live[a].i, live[b].i, g]); }
  const say = new Map(); // problem text -> sizes
  const flag = (txt, size) => { say.set(txt, [...(say.get(txt) || []), size]); };
  const dims = ['W', 'D', 'H'], dimWord = ['width', 'depth', 'height'], f3 = s => [s[0], s[2], s[1]]; // VERIFY_SIZES give [w,h,d]; frame is [W,D,H]
  base.parts.forEach(p => { if (p && p.bad) flag(`${p.name} has no size at its own size`, 'its own size'); });
  const ang = new Map(); live.forEach(p => { if ((p.tilt % 90) > 0.5 && (p.tilt % 90) < 89.5 || (p.turn % 90) > 0.5 && (p.turn % 90) < 89.5) ang.set(p.i, { name: p.name, at: [`${p.tilt}°/${p.turn}°`] }); });
  VERIFY_SIZES.forEach(([label, f]) => {
    const w = Math.round(c.w * f[0] * 8) / 8, h = Math.round(c.h * f[1] * 8) / 8, d = Math.round(c.d * f[2] * 8) / 8;
    const sz = `${label} (${fmtLen(w, 1)} × ${fmtLen(h, 1)} × ${fmtLen(d, 1)})`; out.sizes.push(sz);
    const r = vfyBuild(c, w, h, d);
    if (r.err) { flag(`It doesn't build: ${r.err}`, sz); return; }
    // Parts pair up by their place in the product. A laminate fold (mozLamBox) makes a different number of pieces at another
    // size; then they pair up by name, so a piece that drops out isn't read as the next one changing (other.md).
    let byI = new Map(r.parts.filter(Boolean).map(p => [p.i, p]));
    if (r.parts.length !== base.parts.length) {
      const pool = r.parts.filter(Boolean); byI = new Map();
      base.parts.filter(Boolean).forEach(p0 => { const k = pool.findIndex(p => p.name === p0.name); if (k >= 0) byI.set(p0.i, pool.splice(k, 1)[0]); });
    }
    r.parts.forEach(p => { if (p && p.bad) flag(`${p.name} works out to no size (a formula gives no number)`, sz); });
    const box = [r.W, r.D, r.H], box0 = [base.W, base.D, base.H], fr = f3(f);
    live.forEach(p0 => {
      const p = byI.get(p0.i); if (!p || p.bad) { if (!p) flag(`${p0.name} drops out`, sz); return; }
      for (let k = 0; k < 3; k++) {
        const dB = box[k] - box0[k]; if (Math.abs(dB) < 25) continue;
        // A part that spans most of the product this way has to grow or shrink with it.
        const e0 = p0.hi[k] - p0.lo[k], e1 = p.hi[k] - p.lo[k];
        if (e0 >= 0.6 * box0[k] && Math.abs(e1 - e0) < 0.25 * Math.abs(dB)) flag(`${p0.name} stays ${vfyIn(e0)} when the ${dimWord[k]} changes (a number, not a formula)`, sz);
        // Poking out of the box further than at its size.
        const out0 = Math.max(0, -p0.lo[k], p0.hi[k] - box0[k]), out1 = Math.max(0, -p.lo[k], p.hi[k] - box[k]);
        if (out1 > out0 + VFY_OUT) flag(`${p0.name} pokes ${vfyIn(out1 - out0)} out of the ${['side', 'back', 'top or bottom'][k]}`, sz);
      }
      if (p.uncrossed && !p0.uncrossed) flag(`${p0.name} folds over itself (trimmed)`, sz);
      const a = ang.get(p0.i); if (a) a.at.push(`${p.tilt}°/${p.turn}°`);
    });
    pairs.forEach(([ia, ib, g0]) => {
      const a = byI.get(ia), b = byI.get(ib); if (!a || !b || a.bad || b.bad) return;
      const g = vfyGap(a, b), A = base.parts[ia].name, B = base.parts[ib].name;
      if (g > Math.max(0, g0) + VFY_APART) flag(`${A} and ${B} come apart (${vfyIn(g)} gap)`, sz);
      else if (g < Math.min(0, g0) - VFY_INTO) flag(`${A} runs ${vfyIn(-(g - Math.min(0, g0)))} further into ${B}`, sz);
    });
    r.off.filter(n => !base.off.includes(n)).forEach(n => flag(`A through cut runs off the ${n} (the CNC would cut it in two)`, sz));
  });
  say.forEach((s, t) => out.problems.push({ t, s }));
  out.angles = [...ang.values()].map(a => ({ name: a.name, at: a.at, fixed: new Set(a.at).size === 1 }));
  out.parts = live.length; out.pairs = pairs.length;
  return out;
}

// The sizes a problem shows at, each once (two parts with one name flag the same line at the same size).
const vfySizes = s => { const u = [...new Set(s)]; return u.length >= VERIFY_SIZES.length ? 'every other size' : esc(u.map(x => x.replace(/ \(.*/, '').toLowerCase()).join(', ')); };
// The card (Hood tab, Shape tab): a button and the last result for this product at these settings.
const vfyKey = c => [c.moz, c.w, c.h, c.d, JSON.stringify(c.mozPrm || {}), JSON.stringify(c.shape || null)].join('|');
function verifyCard(c) {
  if (!(c && c.moz && typeof mozRun === 'function')) return '';
  const v = (ui.verify || {})[c.id], cur = v && v.key === vfyKey(c) ? v.res : null;
  let body = '<div class="note">Builds this product at 8 other sizes (narrower, wider, shorter, taller, shallower, deeper, all smaller, all bigger) with its settings, and checks every part follows: sizes, angles, joints staying closed, nothing poking out, cuts staying on their parts. Nothing is changed.</div>';
  if (v && !cur) body += '<div class="note">Changed since the last check: verify again.</div>';
  if (cur) {
    const n = cur.problems.length;
    body += n
      ? `<div class="note warn"><b>${n} thing${n > 1 ? 's' : ''} don't scale</b> (${cur.parts} parts, ${cur.pairs} joints checked):</div><ul class="vfy-list">${cur.problems.map(p => typeof p === 'string' ? `<li>${esc(p)}</li>` : `<li>${esc(p.t)}: <span class="note">${vfySizes(p.s)}</span></li>`).join('')}</ul>`
      : `<div class="note ok"><b>It scales every way.</b> All ${cur.parts} parts follow at all 8 sizes and its ${cur.pairs} joints stay closed.</div>`;
    if (cur.angles.length) body += `<details class="vfy-ang"><summary>Angled parts (${cur.angles.length}): tilt/turn at its size, then each other size</summary><ul class="vfy-list">${cur.angles.map(a => `<li>${esc(a.name)}: ${esc(a.at.join(', '))}${a.fixed ? ' <span class="note">(same at every size)</span>' : ''}</li>`).join('')}</ul></details>`;
  }
  return `<div class="psec box">${secHead('check', 'Verify it scales', 'blue')}${body}<div class="row-actions"><button class="btn sm${cur ? '' : ' primary'}" data-act="verify-run" data-id="${c.id}">${icon('check')}${cur ? 'Verify again' : 'Verify'}</button></div></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act="verify-run"]'); if (!b) return;
  e.stopPropagation(); const c = cab(b.dataset.id); if (!c) return;
  b.disabled = true; b.textContent = 'Checking…';
  setTimeout(() => {
    let res; try { res = verifyProduct(c); } catch (err) { res = { problems: ['The check failed: ' + (err.message || err)], angles: [], parts: 0, pairs: 0 }; }
    ui.verify = { ...(ui.verify || {}), [c.id]: { key: vfyKey(c), res } };
    render();
  }, 30);
}, true);
