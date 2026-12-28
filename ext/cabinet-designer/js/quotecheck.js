/* ---------- Quote check: the shop's rules checked on the whole job before a quote goes out (0.64.376) ----------
   Ayden 2026-12-12 (Argil (2): the job's Door style pick reached the doors but not the panels set "Same as the doors"; "how
   many bugs are going to keep popping up"): fixing each miss when it is found doesn't get ahead of them. This goes through
   every front, panel, leg, hood front and price on the job, through the same code that draws, cuts and prices them
   (frontStyle, panelDoor, hoodFaces, shapePost, priceFront, priceCab), and lists what doesn't follow the rules, room by room,
   with what each one is worth. Nothing is changed. It shows at the top of Pricing › Quote; guard/cabinets/quotecheck.js runs
   it on the real jobs so a new miss shows on a PR too.

   Rules (each one written down by Ayden; the date is when):
   - follow   A panel, leg or hood front set "Same as the doors" shows the style the cabinet's doors show (whatever made it:
              the door template, the job's Door style pick, a What if). (2026-11-19, 2026-12-08, 2026-12-12)
   - maker    Who makes a front is its door style's Paint grade maker / Hardwood maker pick (2026-12-13, replaces the
              2026-12-12 hidden rules). Flagged: a front bought from Bywater or Lewis whose list has no price for its wood.
   - zero     Nothing drawn and priced comes to $0 by accident: a front with no price, hardware with no cost, a sheet with no
              cost or a cost the program guessed. (2026-12-01 "I'll type each price myself")
   - level    The job is priced on a level that exists (Insurance, Retail, High-end), picked for it. (2026-12-03)
   - typed    Whole prices typed on a cabinet stay as typed when prices change: listed so they are seen. (2026-12-10)
*/
const QC_RULES = [
  { id: 'level', label: 'Price level' },
  { id: 'follow', label: 'Not in the style the doors show' },
  { id: 'maker', label: 'Bought with no maker price' },
  { id: 'zero', label: 'Priced at $0' },
  { id: 'typed', label: 'Typed whole prices' },
];
// What one cabinet dollar comes to on the quote: the bid's percent charges, then the markup (priceJob).
function qcFactor(ps) {
  ps = jobSheet(ps);
  const pct = (ps.extras || []).filter(x => x.per === 'pct' && +x.amount).reduce((a, x) => a + +x.amount, 0) / 100;
  // 0.64.571: the Markup goes on a door dollar only where Doors and fronts takes it, and not on the charges (markOn).
  const mk = (+ps.markup || 0) / 100;
  return typeof markAll !== 'function' || markAll(ps) ? (1 + pct) * (1 + mk) : 1 + pct + (markOn(ps, 'doors') ? mk : 0);
}
// The style a cabinet's doors show, before size rules: its door fronts' own (most of them), else what a door would get.
function qcDoorStyleId(c, fr) {
  const n = {};
  fr.filter(f => (f.was || f.type) === 'door').forEach(f => { const id = frontBaseStyle(c, f).id; n[id] = (n[id] || 0) + 1; });
  const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : (frontBaseStyle(c, { type: 'door' }) || {}).id;
}
const qcName = id => (S.doorStyles.find(d => d.id === id) || {}).name || id || '';
// A hardwood front or panel: its material is a wood a door maker lists (not MDF, HDM, melamine or laminate).
const qcWood = ds => typeof doorWoodKey === 'function' ? doorWoodKey(mat(ds.mat)) : '';
// One front or panel against its door style's maker pick (Paint grade maker / Hardwood maker, 0.64.380). The pick is the
// rule, so the only thing to flag is a front bought from Bywater or Lewis whose list has no price for its wood: it is then
// priced from the style's own numbers, which may be nothing like the maker's. Returns a finding's text and $0, or null.
function qcMaker(c, ds, w, h, ps, what) {
  if (!(w > 0 && h > 0) || !ps.doors.on || ds.bought || typeof makerFor !== 'function') return null;
  const mk = makerFor(ds); if (mk.kind === 'shop' || !mk.list) return null;
  const b = applyMaker(ds), sq = w * h / 144, pf = priceFront(b, sq, ps, w, h); if (pf.wood || b.woodCost === 'off') return null;
  const wood = qcWood(b) || (mat(b.mat) || {}).name || 'paint grade';
  return { key: `${what} in ${wood} ${qcName(ds.id)} bought from ${mk.name}, but ${mk.name}'s list has no ${wood} price (priced from the style's own price)`, d: 0 };
}
// Every piece shown in a door style that should follow the doors (a panel, leg or hood front set "Same as the doors"),
// with the style it is built in and the style the cabinet's doors show. Doors and drawer fronts themselves are in it too
// (follows 'door' / 'drawer'), so the guard can check that a setting reaches every piece (guard/cabinets/reach.js).
// rooms: only these (the Quote check worked out a room at a time, quoteCheckWarm); every room when left out.
function qcStyleItems(rooms) {
  const out = [];
  (rooms || S.rooms || []).forEach(rm => withRoom(rm, () => {
    const L = typeof labels === 'function' ? labels() : {};
    S.cabinets.forEach(c => {
      if (/^mini-/.test(c.libId || '')) return;
      const tag = L[c.id] || c.name;
      let fr = []; try { fr = computeFronts(c); } catch (_) { return; }
      const doorId = qcDoorStyleId(c, fr), dwrId = (frontBaseStyle(c, { type: 'drawer' }) || {}).id;
      fr.forEach(f => { if (f.type === 'open') return; const ty = f.was || f.type, dw = ty === 'drawer' || drawerLike(f); out.push({ rm, c, tag, what: dw ? 'drawer front' : ty === 'door' ? 'door' : 'false front', follows: dw ? 'drawer' : ty === 'door' ? 'door' : 'false', id: frontStyle(c, f).ds.id }); });
      let b = null; try { b = buildParts(c); } catch (_) { }
      if (b) { const pick = cabSet(c, 'panelDoor'), pds = panelDoor(c);
        panelPartsOf(b, c).forEach(pt => { const ds = pt.ds || pt.pds || pds; out.push({ rm, c, tag, what: 'end panel', follows: pick === 'same' ? 'doors' : pick ? 'own' : 'slab', id: ds.id, want: doorId, ds, pt }); }); }
      if (c.hoodDoor && typeof hoodFaces === 'function' && typeof isHood === 'function' && isHood(c)) {
        let pcs = []; try { pcs = hoodFaces(c); } catch (_) { }
        pcs.forEach(p => { const own = !!(p.own && p.own.ds) || !!((hsPath(c, p.key) || []).slice(-1)[0] || {}).ds; out.push({ rm, c, tag, what: `hood front${p.letter ? ' ' + p.letter : ''}`, follows: c.hoodDoor === 'same' && !own ? (p.t === 'dwr' ? 'drawer' : 'doors') : 'own', id: p.ds.id, want: p.t === 'dwr' ? dwrId : doorId }); });
      }
    });
    // Legs and posts drawn in the room take the room's door template (shapePost).
    const dt = doorTpl(roomSet('doorT')), legWant = frontTry && frontTry.door && S.doorStyles.some(d => d.id === frontTry.door) ? frontTry.door : doorSwapId(dt.door);
    (S.shapes || []).forEach(s => { if (typeof shapePost !== 'function') return; const P = shapePost(s); if (!P) return;
      out.push({ rm, c: null, tag: s.name || 'Leg', what: 'leg', follows: s.postDoor === 'same' ? 'doors' : 'own', id: P.ds.id, want: legWant }); });
  }));
  return out;
}
function quoteCheckNow(ps) {
  const R = qcRun(ps);
  R.rooms.forEach(rm => R.follow(rm));
  R.rooms.forEach(rm => R.cabs(rm));
  return R.finish();
}
// The Quote check in steps (swarm 2026-12-27): follow(rm) and cabs(rm) for each room, then finish() for the list, the same
// list in the same order whichever way the steps are run (each room's finds are kept apart and put together in room order).
// quoteCheckNow runs them all at once, the way it always has; quoteCheckWarm runs a room at a time in quiet moments, so a big
// job (7th & Main, 28 rooms) doesn't stop the page for a second and a half.
function qcRun(ps) {
  ps = ps || priceSheet();
  const head = [], fol = new Map(), cab = new Map(), f = qcFactor(ps), ep = jobSheet(ps);
  let out = head;
  const add = (rule, room, c, text, d, show) => out.push({ rule, room, c, text, d: d || 0, show });
  const nOf = rm => typeof roomN === 'function' ? roomN(rm) : 1;
  const rooms = (S.rooms || []).slice();
  if (!priceLock() && !PRICES.some(p => p.id === S.job.priceSheet))
    add('level', null, null, S.job.priceSheet ? `The job's price level was deleted, so it is priced on ${ps.name}` : `No price level picked, so it is priced on ${ps.name}`, 0);
  const zeroMats = new Map(), zeroHw = new Map();
  // Same as the doors: every panel, leg and hood front against the style its cabinet's doors show.
  const follow = room => { out = []; fol.set(room, out); qcStyleItems([room]).forEach(x => {
    if (x.follows === 'doors' && x.want && x.id !== x.want) add('follow', x.rm, x.c, `${x.tag}: ${x.what} is ${qcName(x.id)}, the doors are ${qcName(x.want)}`, 0, `${x.what[0].toUpperCase() + x.what.slice(1).replace(/ [A-Z]\d*$/, '')}s set Same as the doors in ${qcName(x.id)} (doors ${qcName(x.want)})`);
    if (x.what === 'end panel' && (x.pt.ds || x.ds.type !== 'slab')) withRoom(x.rm, () => { const m = qcMaker(x.c, x.ds, x.pt.W, x.pt.L, ps, 'End panel'); if (m) add('maker', x.rm, x.c, `${x.tag}: end panel ${fmtLen(x.pt.W)}" x ${fmtLen(x.pt.L)}"${(x.pt.qty || 1) > 1 ? ` (${x.pt.qty})` : ''}`, m.d * (x.pt.qty || 1) * nOf(x.rm) * f, m.key); });
  }); };
  const cabs = rm => { out = []; cab.set(rm, out); withRoom(rm, () => {
    const L = typeof labels === 'function' ? labels() : {}, n = nOf(rm);
    S.cabinets.forEach(c => {
      if (/^mini-/.test(c.libId || '') || c.noPrice) return;
      const tag = L[c.id] || c.name;
      let fr = []; try { fr = computeFronts(c); } catch (_) { return; }
      let k = null; try { k = priceCab(c, ps); } catch (_) { }
      // Fronts: made or bought, $0.
      if (!(k && k.own)) fr.forEach(fx => {
        if (fx.type === 'open') return;
        const { ds } = frontStyle(c, fx), w = fx.x1 - fx.x0, h = fx.z1 - fx.z0, kind = { door: 'Door', drawer: 'Drawer front', false: 'False front' }[fx.type] || 'Front';
        const m = qcMaker(c, ds, w, h, ps, kind); if (m) add('maker', rm, c, `${tag}: ${kind.toLowerCase()} ${fmtLen(w)}" x ${fmtLen(h)}"`, m.d * n * f, m.key);
        if (ps.doors.on && !(priceFront(ds, w * h / 144, ps, w, h).total > 0)) add('zero', rm, c, `${tag}: ${kind.toLowerCase()} in ${qcName(ds.id)} comes to $0`, 0, `${kind}s in ${qcName(ds.id)} at $0`);
      });
      // Sheets with no cost (or a cost the program guessed), and hardware with no cost. A piece priced on its own (floating
      // shelves, vanity tops...) has its whole price; its hardware list is for ordering. Bought panels are priced as panels.
      let b = null; try { b = buildParts(c); } catch (_) { }
      if (b && !(k && k.own)) {
        if (ep.materials.on) b.parts.forEach(pt => { const m = mat(pt.mat); if (m && (m.kind || 'sheet') === 'sheet' && (!(+matCost(m) > 0) || m.costGuess) && !(ep.doors.on && (FRONT_KINDS.includes(pt.kind) || pt.kind === 'applied'))) zeroMats.set(m.name, { m, n: ((zeroMats.get(m.name) || {}).n || 0) + (pt.qty || 1) * n }); });
        // 0.64.723: a door grill's hole cut / edge work paid by the grill's install each (dinsWorkPaid) is not hardware.
        // 0.64.395: an insert's own line (a waste bin, an accessory) is priced as the insert, and a finger notch is cut, not bought.
        const insPriced = new Set((c.inserts || []).filter(it => it && it.name && insertPrice(it) > 0).map(it => it.name));
        if (ep.hardware.on) Object.entries(b.bom || {}).forEach(([key, q]) => {
          const h = (S.hardware || []).find(x => x.name === key);
          if (q > 0 && !(hwItemCost(ep, key) > 0) && !(typeof hwOwned === 'function' && hwOwned(key)) && !(h && (h.kind === 'joint' || h.notch)) && !insPriced.has(key) && !(typeof dinsWorkPaid === 'function' && dinsWorkPaid(key)) && !/\(buyout\)$/.test(key) && !isApplianceName(key) && !(typeof intByName === 'function' && +((intByName(key) || {}).price) > 0)) { const z = zeroHw.get(key) || { q: 0, cabs: [] }; z.q += q * n; z.cabs.push(`${rm.name} ${tag}`); zeroHw.set(key, z); }
        });
      }
      // Typed whole prices.
      const typed = priceTyped(c.pxTotal) ? 'whole price' : priceTyped(c.pxEach) ? 'price each' : c.pxSet && Object.values(c.pxSet).some(priceTyped) ? 'amounts' : '';
      if (typed) add('typed', rm, c, `${tag} ${c.name}: ${typed} typed${k ? ` (${money(k.total)}${k.calcTotal != null ? `, works out to ${money(k.calcTotal)}` : ''})` : ''}`, 0, 'Typed whole prices');
    });
  }); };
  const finish = () => {
  out = [...head, ...rooms.flatMap(rm => fol.get(rm) || []), ...rooms.flatMap(rm => cab.get(rm) || [])];
  zeroMats.forEach(({ m, n }, key) => add('zero', null, null, `${key}: ${n} part${n === 1 ? '' : 's'} cut from it, ${m.costGuess && +matCost(m) > 0 ? `its ${money(+matCost(m))} a sheet was guessed by the program` : 'no sheet cost'}`, 0, 'Sheets with no cost or a guessed cost'));
  zeroHw.forEach((z, key) => add('zero', null, null, `${key}: ${z.q} on the job with no cost (${[...new Set(z.cabs)].slice(0, 6).join(', ')}${z.cabs.length > 6 ? '...' : ''})`, 0, 'Hardware with no cost'));
  return out;
  };
  return { rooms, follow, cabs, finish };
}
// The same list grouped: one line per rule and kind of miss, with how many and what they come to on the quote.
function quoteCheck(ps) { return qcGroups(quoteCheckNow(ps)); }
function qcGroups(list) {
  const groups = new Map();
  list.forEach(x => { const k = x.rule + '|' + (x.show || x.text); const g = groups.get(k) || { rule: x.rule, text: x.show || x.text, n: 0, d: 0, list: [] }; g.n++; g.d += x.d; g.list.push(x); groups.set(k, g); });
  const gs = [...groups.values()].sort((a, b) => QC_RULES.findIndex(r => r.id === a.rule) - QC_RULES.findIndex(r => r.id === b.rule) || Math.abs(b.d) - Math.abs(a.d));
  return { list, groups: gs, n: gs.filter(g => g.rule !== 'typed').length, d: list.reduce((a, x) => a + x.d, 0) };
}
// Pricing › Quote, at the top: what doesn't follow the rules, with what fixing it would do to the quote. Kept while nothing changes.
let qcMemo = { k: '', v: null };
// 2026-12-27: DATA_STAMP in it too: a price sheet edited (a $0 hardware cost typed in) showed the old Quote check.
function qcKey(ps) { try { return JSON.stringify([S.job, S.rooms, ps.id, frontTry, typeof DATA_STAMP !== 'undefined' ? DATA_STAMP : 0]); } catch (_) { return ''; } }
function quoteCheckMemo(ps) {
  const k = qcKey(ps);
  let r = k && qcMemo.k === k ? qcMemo.v : null;
  if (!r) { try { r = nearWindow(() => quoteCheck(ps)); /* 0.64.631: one neighbour window, as on the screen */ } catch (e) { return null; } if (k) qcMemo = { k, v: r }; }
  return r;
}
// 0.64.569 (Ayden 2026-12-18: "or swap tabs the first time nice"): the first visit to Pricing after a job opens worked out
// the Quote check there and then (0.4 s of the 0.7 s on Covered Bridge). It is worked out once in a quiet moment after the
// job opens instead (2 s after the last click or key, the build checks done, no walk), so Pricing opens on the kept answer.
let qcWarmT = null;
function quoteCheckWarm() {
  clearTimeout(qcWarmT);
  qcWarmT = setTimeout(function go() {
    const quiet = typeof helpInputAt === 'number' ? performance.now() - helpInputAt : 1e9;
    if (quiet < 2000 || (typeof helpPending === 'function' && helpPending()) || (typeof WALK === 'object' && WALK.on)) { qcWarmT = setTimeout(go, 1500); return; }
    const run = () => { qcWarmT = null; try { if (S && S.rooms && typeof priceSheet === 'function' && typeof jobSheet === 'function') qcWarmRooms(jobSheet(priceSheet())); } catch (_) {} };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 5000 }); else run();
  }, 3000);
}
// 2026-12-27 (swarm): worked out a room at a time, one room per idle moment, so the page never stops for the whole job
// (7th & Main: ~1.5 s in one go). Kept under the key it started from, like quoteCheckMemo. A change to the job, the price
// sheets or the job open between two rooms drops what was done and starts over a quiet moment later; a visit to Pricing
// before it is done works the check out there, as before.
let qcWarmRun = 0;
function qcWarmRooms(ps) {
  const k = qcKey(ps); if (!k || qcMemo.k === k) return;
  const me = ++qcWarmRun, R = qcRun(ps), todo = R.rooms.slice(), s0 = S;
  let mark = null;
  const same = () => S === s0 && mark && mark[0] === jobRev && mark[1] === DATA_STAMP && qcMemo.k !== k;
  const step = () => {
    if (me !== qcWarmRun) return;
    if (mark && !same()) { if (qcMemo.k !== k && S) quoteCheckWarm(); return; }
    try {
      const rm = todo.shift();
      if (rm) nearWindow(() => { R.follow(rm); R.cabs(rm); });
      if (!todo.length) { if (S === s0) qcMemo = { k, v: qcGroups(R.finish()) }; return; }
    } catch (_) { return; }
    mark = [jobRev, DATA_STAMP];
    if (typeof requestIdleCallback === 'function') requestIdleCallback(step, { timeout: 5000 }); else setTimeout(step, 0);
  };
  step();
}
// 0.64.545: how many things the Quote check found, for the chip under the job total on Pricing.
function quoteCheckCount(ps) { const r = quoteCheckMemo(ps); return r ? r.n : 0; }
function quoteCheckCard(ps) {
  const r = quoteCheckMemo(ps); if (!r) return '';
  const rule = id => (QC_RULES.find(x => x.id === id) || {}).label || id;
  const sign = v => Math.abs(v) < 0.5 ? '' : ` <b class="qc-d">${v < 0 ? '−' : '+'}${money(Math.abs(v))}</b>`;
  const open = ui.qcOpen;
  if (!r.groups.length) return `<div class="psec box prx-qc ok">${secHead('check', 'Quote check', 'teal')}<div class="note">Every front, panel, leg and price follows the shop's rules.</div></div>`;
  return `<div class="psec box prx-qc">${secHead('hint', `Quote check: ${r.n} thing${r.n === 1 ? '' : 's'} not following the rules`, 'red')}
    <div class="note">Checked on every room, the way the job is drawn, cut and priced. The amount is what fixing it would change the quote by. Nothing is changed for you.</div>
    ${r.groups.map((g, i) => `<div class="qc-g"><div class="row-actions"><span><span class="muted">${esc(rule(g.rule))}:</span> ${esc(g.text)} <span class="muted">(${g.n})</span>${sign(g.d)}</span>${g.list.length ? `<button class="btn sm" data-act="qc-open" data-id="${i}">${open === i ? 'Hide' : 'Which'}</button>` : ''}</div>
      ${open === i ? `<div class="qc-list">${g.list.slice(0, 60).map(x => `<div class="hlp-item"><span>${x.room ? `<span class="muted">${esc(x.room.name)}</span> ` : ''}${esc(x.text)}${sign(x.d)}</span>${x.c && x.room ? `<span class="hlp-btns"><button class="btn sm" data-act="help-show" data-id="cab:${x.room.id}:${x.c.id}">Show</button></span>` : ''}</div>`).join('')}${g.list.length > 60 ? `<div class="note">and ${g.list.length - 60} more</div>` : ''}</div>` : ''}</div>`).join('')}
  </div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act="qc-open"]'); if (!b) return;
  const i = +b.dataset.id; ui.qcOpen = ui.qcOpen === i ? null : i; if (typeof render === 'function') render();
});
