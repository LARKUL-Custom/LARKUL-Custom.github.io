/* ---------- Estimated profit (Ayden 2026-11-20: "a separate part in pricing that tells me my estimated profit that doesnt get printed") ----------
   On Pricing › Quote only. The printed quote, Print pages and the quote CSV never include it.
   Price = what the customer pays before tax. Costs = what the shop pays out:
   - sheet goods and edge banding for every part (cabinet, drawer boxes, shelves, panels, fillers), at the material prices
   - shop-made fronts: their material; bought fronts (Bywater...): what the door maker charges
   - hardware at the price sheet's hardware prices, inserts at their library prices
   - laminate for laminated bottoms, installation (paid to the installer)
   - countertops: a % of what we charge (bought in); molding: its own % (mostly made in the shop, 0.64.144); percent charges (fuel and delivery, marketing, commission)
   - shop labor and overhead: a % of the price, if filled in.
   Everything else (labor in the cabinet prices, paint, markup) is what is left: the estimated profit. */
// 0.59.37 (Ayden 2026-11-20: "its not taking into account labor, i get its hard to calculate but we need to try"): shop hours
// counted from the drawing, at the shop rate. Every number is a starting guess, editable on the tab (saved on the price sheet).
// 0.64.147 (Ayden 2026-12-01: "we need to figure out a way to calculate time better", "i dont believe this large job will take
// 1405 hours"): shop time follows the work that is drawn. CNC by the sheet, edge banding by the foot of edge, assembly by the
// box, doors and drawer fronts hung and fitted (and made, only when the shop makes them), drawer boxes built, finishing by the
// painted sq ft. Repeats go faster: the same box built again (same name and size, anywhere in the job, and every copy of a
// room drawn once for n rooms) takes Repeats % of the time each time the count doubles, down to half. Actual hours typed on
// finished jobs tune the whole estimate (calibration). Hours each live in profit.h2 (the old profit.h is not read).
// Starting times tuned 2026-12-01 to Tyler Hardy (Ayden: one person cut it in a bit under an 8-hour day, one person built it in
// about a day, and a third person stained it alongside the assembly, about a day): 14 cabinets, 11 sheets, 153 sq ft
// finished come to about 23 hours.
const LAB_ITEMS = [
  ['cnc', 'CNC, per sheet (load, cut, unload)', 0.45], ['sort', 'Sort and stack, per part', 0.01], ['eb', 'Edge banding, per foot of edge', 0.005],
  ['Base', 'Assemble, per base cabinet', 0.25], ['Wall', 'Assemble, per wall cabinet', 0.2], ['Tall', 'Assemble, per tall cabinet', 0.5],
  ['hang', 'Hang and adjust, per door', 0.1], ['fit', 'Fit slides and front, per drawer', 0.1], ['mfront', 'Make a door or drawer front in the shop, each', 0.3],
  ['box', 'Build a drawer box, each', 0.15], ['panel', 'Fit, per applied panel or filler', 0.1], ['paint', 'Finishing, per painted sq ft', 0.05], ['own', 'Own-price products (floating shelves...), each', 0.5],
];
const LAB_RATE = 55, LAB_REP = 85, LAB_FLOOR = 0.5;
const labH = (P, k) => numOr(((P.h2 || {})[k]), LAB_ITEMS.find(x => x[0] === k)[2]);
// One cabinet's counts (all its copies), for the labor estimate.
function cabLab(k) {
  const L = (k.cost && k.cost.lab) || {}, n = { sort: L.parts || 0, eb: L.ebFt || 0, hang: L.doors || 0, fit: L.drawers || 0, mfront: L.madeFronts || 0, box: L.boxes || 0, panel: (L.panels || 0) + (L.fillers || 0), paint: (k.sq && k.sq.total) || 0, Base: 0, Wall: 0, Tall: 0 };
  if (n[k.c.cat] != null && !k.c.noCount && !(typeof isMozFiller === 'function' && isMozFiller(k.c)) && k.c.cat in { Base: 1, Wall: 1, Tall: 1 }) n[k.c.cat] = k.n || 1;
  return n;
}
// What one room has, for the labor estimate (counts as drawn, before repeats).
function labCounts(R, ps) {
  const n = Object.fromEntries(LAB_ITEMS.map(([k]) => [k, 0])), area = {};
  R.cabs.forEach(k => { const L = k.cost && k.cost.lab; if (!L) return; const c = cabLab(k); Object.keys(c).forEach(x => { n[x] += c[x]; });
    Object.entries(L.area).forEach(([id, a]) => { area[id] = (area[id] || 0) + a; }); });
  const waste = 1 + (+((ps.materials || {}).waste) || 0) / 100;
  // 0.64.335: area kept by sheet (id@i for a material's other sheet sizes), each over its own sheet.
  n.cnc = Object.entries(area).reduce((a, [id, sq]) => { const { m, s } = sheetOfKey(id); return a + sq * waste / (s && s.i ? s.w * s.l : ((m && m.sheetW) || 49) * ((m && m.sheetL) || 97)); }, 0);
  n.own = R.lines.filter(l => l.own).length * (R.n || 1);
  return n;
}
// Hours for every room: as drawn, what repeats save, then the calibration from finished jobs.
// The learning curve: the i-th copy of a box takes i^b of the first one's time (b = log2(Repeats %)), never under half.
function labHours(P, q, ps) {
  const rep = Math.min(100, Math.max(50, numOr(P.rep, LAB_REP))) / 100, b = Math.log2(rep), seen = new Map(), sc = labScale(P);
  const f = i => Math.max(LAB_FLOOR, Math.pow(i, b));
  return q.rooms.map(R => {
    const n = labCounts(R, ps), raw = LAB_ITEMS.reduce((a, [k]) => a + n[k] * labH(P, k), 0);
    // Box work only (not CNC, which is by the sheet, nor own-price products): each copy at its place on the curve.
    let save = 0;
    R.cabs.forEach(k => { const c = cabLab(k), m = Math.max(1, Math.round(k.n || 1)), per = Object.keys(c).reduce((a, x) => a + c[x] * labH(P, x), 0) / m; if (!per) return;
      const key = [k.c.name, k.c.w, k.c.h, k.c.d].join('|'), i0 = seen.get(key) || 0; seen.set(key, i0 + m);
      let mult = 0; for (let i = i0 + 1; i <= i0 + m; i++) mult += f(i); save += per * (m - mult); });
    return { n, raw, save, hours: (raw - save) * sc };
  });
}
// Calibration: actual shop hours typed on finished jobs over what this estimate said for them (P.cal, kept on the price sheet).
function labScale(P) { const c = Object.values(P.cal || {}).filter(x => +x.est > 0 && +x.act > 0); if (!c.length) return 1; return c.reduce((a, x) => a + +x.act, 0) / c.reduce((a, x) => a + +x.est, 0); }
function profitOf(ps, q) {
  // 0.64.144 (Ayden 2026-12-01: "countertops and moulding cost should be seperate", "cause we make most of our molding"): molding has its
  // own cost %, starting at 35% (wood and shop time for molding made here); countertops keep theirs.
  const P = ps.profit || {}, topsPct = numOr(P.topsPct, 80), moldPct = numOr(P.moldPct, 35), overPct = numOr(P.overPct, 0), rate = numOr(P.rate, LAB_RATE);
  const jl = q.jobLines.reduce((a, l) => a + (+l.amount || 0), 0), f = q.sub > 0 ? (q.sub + q.markup) / q.sub : 1;
  const sum = (ls, fn) => ls.reduce((a, l) => a + (fn ? fn(l) : +l.amount || 0), 0);
  const LH = labHours(P, q, ps);
  const rooms = q.rooms.map((R, ri) => {
    const c = { mat: 0, doors: 0, hw: 0, ins: 0 };
    R.cabs.forEach(k => { if (k.cost) Object.keys(c).forEach(x => { c[x] += +k.cost[x] || 0; }); });
    const inst = sum(R.lines.filter(l => l.inst)), topsC = sum((R.tops || []).filter(l => !l.inst)) * topsPct / 100, moldC = sum(R.lines.filter(l => /^Molding\b/.test(l.name) || l.grp === 'wtops')) * moldPct / 100, bought = topsC + moldC, topInst = sum((R.tops || []).filter(l => l.inst)), lam = sum(R.lines, l => +l.cost || 0);
    const { n, raw, save, hours } = LH[ri];
    const price = R.total * f + (R.topsTotal || 0), labor = hours * rate, over = R.total * f * overPct / 100; // 0.64.145 (Ayden 2026-12-01: "no overhead on tops since we just pay the countertop guy")
    const cost = c.mat + c.doors + c.hw + c.ins + inst + topInst + bought + lam + labor + over;
    return { R, price, c, inst: inst + topInst, bought, topsC, moldC, lam, n, raw, save, hours, labor, over, cost, profit: price - cost };
  });
  // Job lines: installation and percent charges are paid out; other job lines (window sills, per-job extras) are price.
  const jobInst = sum(q.jobLines.filter(l => l.inst)), pct = sum(q.jobLines.filter(l => l.xi != null)), jobOther = jl - jobInst - pct;
  const price = q.sub + q.markup + (q.topsTotal || 0), tot = k => rooms.reduce((a, r) => a + (typeof k === 'function' ? k(r) : r[k]), 0);
  // 0.64.148 (Ayden 2026-12-01: "lets add on some extra time like an extra 50 hours"): the job's own extra shop hours, on top
  // of the estimate, at the shop rate (Profit tab, kept on the job).
  const extraH = Math.max(0, +S.job.extraHours || 0), extraC = extraH * rate;
  const cost = tot('cost') + jobInst + pct + extraC;
  const hours = tot('hours') + extraH;
  return { rooms, topsPct, moldPct, overPct, rate, hours, raw: tot('raw'), save: tot('save'), extraH, scale: labScale(P), rep: numOr(P.rep, LAB_REP), P, jobInst, pct, jobOther, jobPrice: jl * f, price, cost, profit: price - cost,
    lines: [['Sheet goods and edge banding', tot(r => r.c.mat)], ['Doors and fronts (material, or the door maker\'s price)', tot(r => r.c.doors)], ['Hardware', tot(r => r.c.hw)], ['Inserts', tot(r => r.c.ins)],
      ['Laminate (laminated bottoms)', tot('lam')], ['Installation (paid to the installer)', tot('inst') + jobInst], [`Countertops (${topsPct}% of what we charge)`, tot('topsC')], [`Molding and wood tops (${moldPct}% of what we charge)`, tot('moldC')],
      [`Shop labor (${Math.round(hours * 10) / 10} hours × ${money(rate)}/hour${extraH ? `, ${NF0.format(extraH)} of them extra` : ''})`, tot('labor') + extraC], ['Percent charges (fuel and delivery, marketing, commission)', pct], [`Overhead (${overPct}% of the price, not countertops)`, tot('over')]] };
}
const pctOf = (a, b) => b ? `${Math.round(a / b * 1000) / 10}%` : '–';
function profitCard(ps, q) {
  // 0.59.37 (Ayden 2026-11-20): its own tab next to Quote, Edit prices and Order, not a card on the Quote.
  const head = `<div class="sechead teal"><span>Estimated profit</span><span class="prx-n">not printed</span></div>`;
  const P = profitOf(ps, q), ref = `pshp:${ps.id}:profit`;
  const inp = (f, v, l) => `<span class="prx-pct">${ctl(ref, f, v, 'num', { label: l })}%</span>`;
  return `<div class="psec box prx-profit">${head}
    <div class="prx-pfgrid"><div><table class="t prx-pft"><tbody>
      <tr><td><b>Price before tax</b></td><td class="n"><b>${money(P.price)}</b></td></tr>
      ${P.lines.filter(([, v]) => Math.abs(v) > 0.005).map(([l, v]) => `<tr><td>${esc(l)}</td><td class="n">−${money(v)}</td></tr>`).join('')}
      <tr class="grand"><td>Estimated profit</td><td class="n">${money(P.profit)} <span class="prx-pfm">${pctOf(P.profit, P.price)}</span></td></tr></tbody></table>
      <div class="prx-pfin"><label>Countertops cost ${inp('topsPct', P.topsPct, 'Countertops cost percent of what we charge')} of what we charge</label>
        <label>Molding and wood tops cost ${inp('moldPct', P.moldPct, 'Molding cost percent of what we charge')} of what we charge</label>
        <label>Shop rate <span class="prx-pct">$${ctl(ref, 'rate', P.rate ?? LAB_RATE, 'num', { label: 'Shop labor dollars per hour' })}</span> per hour</label>
        <label>Extra shop hours for this job <span class="prx-pct">${ctl('job', 'extraHours', S.job.extraHours ?? '', 'num', { label: 'Extra shop hours for this job', blank: true, ph: '0' })}</span> h</label>
        <label>Overhead (rent, power, tools) ${inp('overPct', P.overPct, 'Overhead percent of the price, not countertops')} of the price, not countertops</label></div>
      <div class="note">Only on this screen: the printed quote, Print pages and the quote CSV leave it out. Shop labor is estimated from the drawing; tune the hours below.</div></div>
    <div class="tscroll"><table class="t prx-pfr"><thead><tr><th>Room</th><th class="r">Price</th><th class="r">Labor h</th><th class="r">Costs</th><th class="r">Profit</th><th class="r">Margin</th></tr></thead><tbody>
      ${P.rooms.map(r => `<tr><td>${esc(r.R.name)}</td><td class="n">${money(r.price)}</td><td class="n">${Math.round(r.hours * 10) / 10}</td><td class="n">${money(r.cost)}</td><td class="n">${money(r.profit)}</td><td class="n">${pctOf(r.profit, r.price)}</td></tr>`).join('')}
      ${P.jobInst || P.pct || P.jobOther ? `<tr><td>Job charges</td><td class="n">${money(P.jobPrice)}</td><td></td><td class="n">${money(P.jobInst + P.pct)}</td><td class="n">${money(P.jobPrice - P.jobInst - P.pct)}</td><td></td></tr>` : ''}</tbody>
      <tfoot><tr><td>Job</td><td class="n">${money(P.price)}</td><td class="n">${Math.round(P.hours * 10) / 10}</td><td class="n">${money(P.cost)}</td><td class="n">${money(P.profit)}</td><td class="n">${pctOf(P.profit, P.price)}</td></tr></tfoot></table>
      <h4 class="prx-pflh">Labor hours: how they're counted</h4><table class="t prx-pflab"><thead><tr><th>Work</th><th class="r">Count</th><th class="r">Hours each</th><th class="r">Hours</th></tr></thead><tbody>
        ${LAB_ITEMS.map(([k, l]) => { const cnt = P.rooms.reduce((a, r) => a + r.n[k], 0); return `<tr><td>${esc(l)}</td><td class="n">${k === 'cnc' ? Math.round(cnt * 10) / 10 : k === 'paint' ? sqft(cnt) : k === 'eb' ? NF0.format(Math.round(cnt)) + ' ft' : Math.round(cnt * 10) / 10}</td><td class="n" style="width:90px">${ctl(ref + '.h2', k, labH(P.P, k), 'num', { label: l + ' hours' })}</td><td class="n">${Math.round(cnt * labH(P.P, k) * 10) / 10}</td></tr>`; }).join('')}
        <tr class="sub"><td colspan="3">As drawn</td><td class="n">${Math.round(P.raw * 10) / 10}</td></tr>
        <tr><td colspan="2">Repeats go faster: the same box again takes</td><td class="n" style="width:90px">${ctl(ref, 'rep', P.rep, 'num', { label: 'Repeats percent' })}</td><td class="n">−${Math.round(P.save * 10) / 10}</td></tr>
        <tr><td colspan="2">Extra hours for this job (a cushion on top of the estimate)</td><td class="n"></td><td class="n">${P.extraH ? '+' + NF0.format(P.extraH) : '–'}</td></tr>
        ${Math.abs(P.scale - 1) > 0.005 ? `<tr><td colspan="3">Tuned from your finished jobs (× ${Math.round(P.scale * 100) / 100})</td><td class="n">${P.scale > 1 ? '+' : '−'}${Math.round(Math.abs(P.hours - (P.raw - P.save)) * 10) / 10}</td></tr>` : ''}</tbody>
        <tfoot><tr><td colspan="3">Shop labor</td><td class="n">${Math.round(P.hours * 10) / 10} h</td></tr></tfoot></table>
      <div class="note">Starting guesses: change the hours each to match your shop. Sheets are the cut sheet area (with waste) over the sheet size. Edge banding counts every banded edge. Doors and fronts you buy are only hung; ones the shop makes also get Make a front. Repeats: each time the count of one box (same name and size) doubles, each one takes this % of the time, down to half; rooms drawn once for several count every copy.</div>
      <h4 class="prx-pflh">Real hours: teach the estimate</h4>
      <div class="prx-pfin"><label>This job's actual shop hours <span class="prx-pct">${ctl('job', 'shopHours', S.job.shopHours ?? '', 'num', { label: 'Actual shop hours for this job', blank: true, ph: String(Math.round(P.raw - P.save)) })}</span> h</label>
        <button class="btn sm" data-act="ps-pfcal" title="Save this job's actual hours against the estimate, so every job's estimate is tuned by your real hours"${+S.job.shopHours > 0 ? '' : ' disabled'}>${icon('check')}Use this job to tune the estimate</button></div>
      ${Object.keys(P.P.cal || {}).length ? `<table class="t prx-pfcal"><thead><tr><th>Finished job</th><th class="r">Estimate</th><th class="r">Actual</th><th></th></tr></thead><tbody>${Object.entries(P.P.cal).map(([id, x]) => `<tr><td>${esc(x.name || id)}</td><td class="n">${Math.round(+x.est)} h</td><td class="n">${Math.round(+x.act)} h</td><td><button class="btn sm" data-act="ps-pfcal-del" data-id="${esc(id)}" title="Stop using this job to tune the estimate">${icon('trash')}</button></td></tr>`).join('')}</tbody><tfoot><tr><td colspan="4">Every estimate is multiplied by ${Math.round(P.scale * 100) / 100} (actual over estimate, all jobs above)</td></tr></tfoot></table>` : '<div class="note">When a job is done, type how many shop hours it really took and click the button. The estimate on every job is then scaled to match your real hours, and gets closer with each finished job you add.</div>'}</div></div></div>`;
}
