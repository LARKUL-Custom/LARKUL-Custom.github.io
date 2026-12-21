/* ---------- Commercial bid print (Ayden 2026-12-19: "the most professional print layout for actual large commercial use",
   "it needs to have some visuals but mostly elevation view and a cabinet diagram ... what cabinet groups contain so like doors
   and drawer cabinets have a shelf and drawer boxes, describe the material, show shelf holes") ----------
   Print items for a general contractor's bid (preset Commercial bid, libs2.js PP_BID):
   - bidcover  Cover: the company, the project, who it is submitted to, bid date, spec sections, addenda, a 3D picture and the
               sheet index (page numbers filled in by mpNumber once the pages are cut and numbered).
   - bidsum    Bid summary, a price page: the base bid by scope (casework, millwork, countertops, installation, general
               requirements), the schedule of values by unit type (each × how many), add alternates (rooms marked Addition),
               voluntary / value engineering alternates (the job's What if options and groups), allowances, acceptance.
   - units     Unit type schedule, no prices: each unit type, how many, the cabinets and items in each, casework length.
   - quals     Inclusions, exclusions, qualifications and clarifications (the job's own lines).
   - roomsheet Room sheets (0.64.603): each room's floor plan and all its wall elevations on one sheet, to scale.
   - cabtypes  Cabinet types: every kind of cabinet in the job drawn once (front, doors off, side section with shelves, drawer
               boxes and the shelf holes) with what it is made of, from the parts it is cut into.
   Every number comes from the same place as the rest of the print: priceJob for money, buildParts for parts. The bid's own
   details are saved on the job (S.job.bid), set in Print › Pages and options. */

const BID_ITEMS = ['bidcover', 'bidsum', 'units', 'quals', 'cabtypes', 'roomsheet'];
const cbdInfo = () => (S.job && S.job.bid) || {};
const cbdLines = t => String(t || '').split('\n').map(l => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean);
// The trade the bid is for (cover and summary heading).
// 0.64.603 (Ayden: "casework and countertops"): with no trade typed, a bid that prices countertops says so.
let cbdTopsMemo = null;
const cbdHasTops = () => {
  const k = (typeof jobRev !== 'undefined' ? jobRev : 0) + '|' + (S.job && S.job.name);
  if (cbdTopsMemo && cbdTopsMemo.k === k) return cbdTopsMemo.v;
  let v = false; try { const q = priceJob(priceSheet()); v = q.rooms.some(R => (R.topsTotal || 0) > 0); } catch (_) {}
  cbdTopsMemo = { k, v }; return v;
};
const cbdTrade = () => (cbdInfo().trade || '').trim() || (cbdHasTops() ? 'Casework and countertops' : 'Architectural casework');
const cbdValid = () => { const v = Math.round(+cbdInfo().valid); return v > 0 ? v : 30; };

/* ----- Money by scope ----- */
// Every dollar of the base bid lands in one scope. Cabinets are Casework; specialty pieces (hoods, shelves, slat walls...) and
// the bid's millwork lines are Millwork; countertop lines and the countertops priced apart are Countertops; installation lines
// are Installation; the job's own lines and the bid's general lines (mock-ups, submittals) are General requirements. The
// percent charges and the markup are spread over the scopes by their price, like the rooms (spreadCents), so the scopes add
// up to the base bid to the cent.
const CBD_SCOPES = [['case', 'Casework', 'Cabinets, panels, fillers, molding and hardware'], ['mill', 'Millwork and specialty items', 'Specialty pieces and millwork lines'],
  ['vol', 'Volume discount', 'On the cabinet charges'], ['tops', 'Countertops', 'Countertops and countertop lines'],
  ['inst', 'Installation', 'Installing the work, scheduling'], ['gen', 'General requirements', 'Mock-ups, submittals, samples and job lines']];
function cbdLineScope(l) {
  if (l.inst) return 'inst';
  if (l.bid) return /countertop|top/i.test(l.bidCat || '') ? 'tops' : /millwork|casework|cabinet/i.test(l.bidCat || '') ? 'mill' : 'gen';
  if (l.grp === 'tops' || l.top) return 'tops';
  if (l.grp === 'own' || l.grp === 'wtops' || l.grp === 'decor' || l.spec) return 'mill';
  if (l.grp === 'other' || !l.grp) return 'gen';
  return 'case';
}
function cbdScopes(q) {
  const v = { case: 0, vol: 0, mill: 0, tops: 0, inst: 0, gen: 0 };
  q.rooms.forEach(R => { R.cabs.forEach(k => { v[k.spec ? 'mill' : 'case'] += k.total; }); R.lines.forEach(l => { v[cbdLineScope(l)] += l.amount; }); });
  q.jobLines.filter(l => l.xi == null).forEach(l => { v[l.vol ? 'vol' : l.inst ? 'inst' : l.grp === 'own' ? 'mill' : 'gen'] += l.amount; });
  const ids = CBD_SCOPES.map(s => s[0]), amt = spreadCents(ids.map(k => v[k]), q.sub + q.markup);
  amt[ids.indexOf('tops')] += Math.round((q.topsTotal || 0) * 100) / 100;
  // 0.64.616: the volume discount is its own scope line, saying how many cabinets and how much off.
  const vl = q.jobLines.find(l => l.vol), vw = vl ? `${vl.vol.n} cabinets, ${Math.round(vl.vol.pct * 10) / 10}% off the cabinet charges only` : '';
  return CBD_SCOPES.map(([id, name, what], i) => ({ id, name, what: id === 'vol' ? vw : what, total: amt[i] })).filter(s => Math.abs(s.total) >= 0.005);
}
// The base bid as two bid prices, casework and countertops (Ayden 2026-12-21: "it needs seperated bid prices for casework
// and countertops"): countertops are the Countertops scope, casework everything else (cabinets, millwork, installation,
// general). The two add up to the base bid to the cent. A job with no priced countertops has one price: null.
function cbdSplit(q) {
  const base = Math.round(q.total * 100) / 100, t = cbdScopes(q).find(s => s.id === 'tops'), tops = t ? t.total : 0;
  return Math.abs(tops) >= 0.005 ? { cw: Math.round((base - tops) * 100) / 100, tops } : null;
}
// A voluntary alternate's options said in short (Ayden 2026-12-21: the VE text "literally goes off the page"): the same
// product picked for several places ("Wurth JIP107-SN pull for CH-1 (Typical kitchen 104A)", "... for CH-1 (Med room)")
// is named once with the places after it (CH-1, CH-3), the rooms in brackets left out, and the line stops at about
// max letters with how many more there are. The option names themselves stay as typed (Pricing › Quote › Options).
function cbdVeShort(names, max = 150) {
  const by = new Map();
  names.forEach(n => { n = String(n || '').replace(/\s+/g, ' ').trim(); if (!n) return;
    const m = /^(.+?)\s+for\s+(.+)$/i.exec(n), k = m ? m[1] : n, w = m ? m[2].replace(/\s*\([^)]*\)\s*/g, ' ').trim() : '';
    if (!by.has(k)) by.set(k, []); if (w && !by.get(k).includes(w)) by.get(k).push(w); });
  const parts = [...by].map(([k, w]) => w.length ? `${k} (${w.join(', ')})` : k);
  let s = '', i = 0;
  for (; i < parts.length; i++) { const t = s ? s + '; ' + parts[i] : parts[i]; if (t.length > max && s) break; s = t; }
  if (s.length > max) s = s.slice(0, max - 1).trimEnd() + '…';
  return i < parts.length ? `${s}; ${parts.length - i} more` : s;
}
// Allowances: priced lines named as one ("Hardware allowance", "ALLOW-..."), in the base bid.
const cbdIsAllow = l => /\ballowance\b|^allow\b/i.test(String(l.name || ''));
function cbdAllowances(q) {
  const out = [];
  q.rooms.forEach(R => R.lines.filter(cbdIsAllow).forEach(l => out.push({ name: lineName(l.name), where: R.name, amount: l.amount })));
  q.jobLines.filter(cbdIsAllow).forEach(l => out.push({ name: lineName(l.name), where: 'Whole job', amount: l.amount }));
  return out;
}

/* ----- Unit types ----- */
// What one room holds, for the unit schedule: cabinets by kind (fillers and specialty pieces apart), casework length.
function cbdRoomCounts(room) {
  return withRoom(room, () => {
    const ps = typeof priceSheet === 'function' ? priceSheet() : null;
    const special = c => c.noCount || c.made || (ps && typeof ownRule === 'function' && ownRule(c, ps));
    const filler = c => typeof isMozFiller === 'function' && isMozFiller(c) && !c.noCount;
    const cabs = S.cabinets.filter(c => !c.autoOf && !special(c) && !filler(c));
    const n = cat => cabs.filter(c => c.cat === cat).length, lf = cat => cabs.filter(c => c.cat === cat).reduce((a, c) => a + (+c.w || 0), 0) / 12;
    const items = new Map(), add = (k, q) => { k = String(k || '').trim(); if (k) items.set(k, (items.get(k) || 0) + (q || 1)); };
    S.cabinets.filter(c => !c.autoOf && special(c)).forEach(c => add(c.name, 1));
    (room.bidItems || []).forEach(it => add(it.code || it.name, +it.qty || 1));
    return { base: n('Base'), wall: n('Wall'), tall: n('Tall'), other: cabs.filter(c => !['Base', 'Wall', 'Tall'].includes(c.cat)).length,
      fill: S.cabinets.filter(c => !c.autoOf && filler(c)).length, lfBase: lf('Base'), lfWall: lf('Wall'), lfTall: lf('Tall'), items: [...items],
      tops: countertopRuns().some(t => t.on) };
  });
}
const cbdFt = v => v > 0 ? `${ftLen(v)} ft` : '—';

/* ----- Cover ----- */
// 0.64.602 (Ayden 2026-12-19: "for commercial bids do the room with the highest quantity or total value"): the cover
// shows the room the bid is most made of, its price all in (with its tops) times how many there are; with no price sheet,
// its cabinets times how many. Shot as the room's own saved view, else its best close view, never the far-off corner view.
function cbdCoverRoom(rooms) {
  const list = (rooms || []).filter(r => !r.add && (r.cabinets || []).length); if (!list.length) return null;
  let val = new Map();
  try {
    const ps = typeof priceSheet === 'function' ? priceSheet() : null, q = ps && priceJob(ps);
    if (q) { const ai = typeof roomsAllIn === 'function' ? new Map(roomsAllIn(q).map(x => [x.R, x.price])) : new Map();
      q.rooms.forEach(R => val.set(R.r.id, (ai.get(R) ?? R.total) + (R.topsTotal || 0))); }
  } catch (_) { val = new Map(); }
  const score = r => val.has(r.id) ? val.get(r.id) : r.cabinets.filter(c => !c.autoOf).length * roomN(r);
  return list.slice().sort((a, b) => score(b) - score(a))[0];
}
function cbdCoverPic(rooms, aspect) {
  const room = cbdCoverRoom(rooms); if (!room || typeof printPic !== 'function' || typeof print3DShot !== 'function') return null;
  let vw = (room.views || [])[0];
  if (!vw && typeof bestShots === 'function') { try { const b = bestShots(room, aspect)[0]; if (b) vw = { id: 'best0', ...b }; } catch (_) {} }
  vw = vw || { id: 'iso' };
  const key = `cover|${room.id}|${vw.id}|${aspect.toFixed(2)}|bid`;
  if (typeof printBlenderKey === 'function') printBlenderKey(key);
  const url = printPic(key, x => print3DShot(room, vw, { real: true, aspect, fit: true, ...x }), true);
  return url ? { url, key } : null;
}
// The cover's project data (0.64.620, Ayden: "dont like this and it doesnt say enough"): a set's cover data block, in
// boxes, filled from the bid details where typed and from the job itself where not: who it is for, the date, the trade,
// the scope (each room and how many), the casework counted, the base bid and alternates, and the documents it is based on.
function cbdCoverData(rooms, pr) {
  const B = cbdInfo(), R = rooms.filter(r => !r.add), A = rooms.filter(r => r.add);
  let q = null; try { const ps = priceSheet(); q = ps ? priceJob(ps) : null; } catch (_) {}
  let cab = 0, lf = 0; R.forEach(r => { const n = roomN(r), k = cbdRoomCounts(r); cab += (k.base + k.wall + k.tall + k.other) * n; lf += (k.lfBase + k.lfWall + k.lfTall) * n; });
  const tops = R.some(r => cbdRoomCounts(r).tops), sp = q ? cbdSplit(q) : null;
  let ves = 0; try { if (q && typeof whatIfPrintRows === 'function' && !(typeof mpOptsEnd === 'function' && mpOptsEnd(pr))) { const W = whatIfPrintRows(priceSheet(), q); ves = [...W.grp, ...W.one].filter(v => Math.abs(v.diff) >= 0.005).length; } } catch (_) {}
  const date = B.bidDate || new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  const scope = R.map(r => { const n = roomN(r); return String(r.name || '').replace(/\s*\(.*?\)\s*/g, ' ').trim() + (n > 1 ? ` (×${n})` : ''); });
  // boxes in pairs (a lone box takes the whole row), so the block has no holes
  const cells = [['Submitted to', [B.to || S.job.customer, B.attn ? 'Attn: ' + B.attn : ''].filter(Boolean).join(' · '), 1], ['Bid date', date], ['Bid valid', `${cbdValid()} days`],
    ['Trade', cbdTrade()], ['Prepared by', (COMPANY || {}).name], ['Project number', B.projNo],
    ['Scope of work', scope.join(', ') + (A.length ? `; add alternates: ${A.map(r => r.name).join(', ')}` : ''), 1],
    ['Casework', cab ? `${cab} cabinets · ${ftLen(lf)} lin. ft` : ''], ['Countertops', tops ? 'Included' : 'By others'],
    ['Base bid', q ? money(Math.round(q.total * 100) / 100) : '', 1, 'big'], ...(sp ? [['Casework bid', money(sp.cw)], ['Countertops bid', money(sp.tops)]] : []), ['Voluntary alternates', ves ? `${ves} listed in the bid summary` : ''],
    ['Addenda acknowledged', B.addenda], ['Owner', B.owner], ['Architect', B.architect], ['Drawings', B.plans, 1], ['Specification sections', B.specs, 1]].filter(c => c[1]);
  let html = '', half = null;
  const box = (k, v, w2, cls) => `<div class="bc-d${w2 ? ' w2' : ''}${cls ? ' ' + cls : ''}"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
  cells.forEach(([k, v, w, cls]) => { if (w) html += box(k, v, 1, cls); else if (half) { html += box(...half) + box(k, v); half = null; } else half = [k, v]; });
  if (half) html += box(half[0], half[1], 1);
  return `<div class="bc-data">${html}</div>`;
}
function printBidCover(pr, rooms) {
  const B = cbdInfo(), title = fillVars(pr.title || '{JOB}', {});
  const pic = cbdCoverPic(rooms, 8.4 / 5.6);
  const row = (k, v) => v ? `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>` : '';
  const co = COMPANY || {};
  return `<section class="mp-page mp-draw mp-bidcv"><i class="mp-pk" hidden data-k="job|Bid cover"></i>${bidPagesOn(pr) ? '<i class="mp-sn" hidden data-n="All rooms" data-w="Cover" data-no="G-001" data-t="Cover sheet and sheet index"></i>' : ''}
    <div class="bc-top">${co.logo ? `<img class="bc-logo" src="${esc(co.logo)}" alt="Logo">` : ''}<div class="bc-co"><b>${esc(co.name || '')}</b><span>${esc(String(co.address || '').replace(/\n/g, ' · '))}</span><span>${esc([co.phone, co.email, co.web].filter(Boolean).join(' · '))}</span></div>
      <div class="bc-kind"><span>${esc(cbdTrade())}</span><b>Bid proposal</b></div></div>
    <div class="bc-main"><div class="bc-left"><h1 class="bc-proj">${esc(title)}</h1>${S.job.address ? `<div class="bc-loc">${esc(S.job.address)}</div>` : ''}
      ${cbdCoverData(rooms, pr)}</div>
      ${pic ? `<div class="bc-pic"><img src="${pic.url}" data-pic="${esc(pic.key)}" alt="3D view"></div>` : ''}</div>
    <div class="bc-idxw"><div class="bc-h">Sheet index</div><div class="bc-idx mp-sidx"></div></div></section>`;
}

/* ----- Bid summary (a price page) ----- */
function printBidSummary(pr, rooms, head) {
  const ps = typeof priceSheet === 'function' ? priceSheet() : null; if (!ps || typeof priceJob !== 'function') return '';
  let q; try { q = priceJob(ps); } catch (_) { return ''; }
  const B = cbdInfo(), est = pr.estimate, ai = typeof roomsAllIn === 'function' ? new Map(roomsAllIn(q).map(x => [x.R, x.price])) : new Map();
  const sc = cbdScopes(q), base = Math.round(q.total * 100) / 100;
  const scT = `<table class="t mp-t mp-price cbd-t"><thead><tr><th>Base bid by scope</th><th class="r">Amount</th></tr></thead><tbody>${sc.map(s => `<tr><td><b>${esc(s.name)}</b><div class="bd-what">${esc(s.what)}</div></td><td class="r">${money(s.total)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td><b>${est ? 'Estimated base bid' : 'Base bid'}</b></td><td class="r"><b>${money(base)}</b></td></tr></tfoot></table>`;
  // Schedule of values by unit type: each room's all-in price with its countertops, per unit and extended.
  const sov = q.rooms.map(R => { const ext = (ai.get(R) ?? R.total) + (R.topsTotal || 0), n = R.n || 1; return { name: R.r.name, n, each: ext / n, ext }; });
  const sovT = `<table class="t mp-t mp-price cbd-t cbd-sov"><thead><tr><th>Schedule of values by unit type</th><th class="r">Qty</th><th class="r">Price for one</th><th class="r">Qty × one</th></tr></thead><tbody>${sov.map(x => `<tr><td>${esc(x.name)}</td><td class="r">${x.n}</td><td class="r">${money(x.each)}</td><td class="r">${money(x.ext)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="3"><b>Total</b></td><td class="r"><b>${money(base)}</b></td></tr></tfoot></table>`;
  // Add alternates: rooms (or items) marked Addition, each with its own price, not in the base bid.
  const adds = (q.adds || []).map((A, i) => { const what = [...new Set([...(A.r.bidItems || []).map(it => it.code || it.name), ...A.cabs.map(k => k.c.name)].filter(Boolean))];
    return `<tr><td><b>Add alternate ${i + 1}</b> ${esc(A.name)}${what.length ? `<div class="bd-what">${esc(what.slice(0, 10).join(', '))}${what.length > 10 ? `, ${what.length - 10} more` : ''}</div>` : ''}</td><td class="r">+${money(A.grand)}</td><td class="r">${money(base + A.grand)}</td></tr>`; });
  // Voluntary alternates and value engineering: the job's What if options and groups, each the whole job priced again.
  let W = { one: [], grp: [] }; try { if (typeof whatIfPrintRows === 'function') W = whatIfPrintRows(ps, q); } catch (_) {}
  // An option that changes nothing on this job's price is not an alternate.
  const ves = [...W.grp.map(G => ({ name: G.g, what: cbdVeShort(G.os.map(o => wiName(o))), diff: G.diff, total: G.total })), ...W.one.map(R => ({ name: R.name, what: '', diff: R.diff, total: R.total }))].filter(v => Math.abs(v.diff) >= 0.005);
  const veRows = ves.map((v, i) => `<tr><td><b>Voluntary alternate ${String.fromCharCode(65 + (i % 26))}${i >= 26 ? Math.floor(i / 26) : ''}</b> ${esc(v.name)}${v.what ? `<div class="bd-what">${esc(v.what)}</div>` : ''}</td><td class="r">${wiSigned(v.diff)}</td><td class="r">${money(v.total)}</td></tr>`);
  const altT = (h, rows) => rows.length ? `<table class="t mp-t mp-price cbd-t"><thead><tr><th>${h}</th><th class="r">Change</th><th class="r">Bid becomes</th></tr></thead><tbody>${rows.join('')}</tbody></table>` : '';
  const al = cbdAllowances(q), alT = al.length ? `<table class="t mp-t mp-price cbd-t"><thead><tr><th>Allowances (included in the base bid)</th><th class="r">Amount</th></tr></thead><tbody>${al.map(a => `<tr><td>${esc(a.name)}<div class="bd-what">${esc(a.where)}</div></td><td class="r">${money(a.amount)}</td></tr>`).join('')}</tbody></table>` : '';
  const sign = `<div class="cbd-sign"><div><span>Submitted by</span><b>${esc((COMPANY || {}).name || '')}</b><i></i><small>Name and title</small><i></i><small>Date</small></div>
    <div><span>Accepted by</span><b>${esc(B.to || 'Contractor')}</b><i></i><small>Name and title</small><i></i><small>Date</small></div></div>`;
  const sp = cbdSplit(q), spT = sp ? `<div class="cbd-split"><div><span>Casework bid</span><b>${money(sp.cw)}</b></div><div><span>Countertops bid</span><b>${money(sp.tops)}</b></div></div>` : '';
  // What the bid is priced from (0.64.603, Ayden: "huge empty space ... bottom left"): the documents, under the scope.
  const docs = [['Drawings', B.plans], ['Specification sections', B.specs], ['Addenda acknowledged', B.addenda], ['Owner', B.owner], ['Architect', B.architect]].filter(r => r[1]);
  const docT = docs.length ? `<table class="t mp-t cbd-t cbd-docs"><thead><tr><th colspan="2">Bid based on</th></tr></thead><tbody>${docs.map(([k, v]) => `<tr><td>${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join('')}</tbody></table>` : '';
  // One sheet: the base bid by scope and the alternates on the left; the base bid, the schedule of values and the signatures
  // on the right. (A contractor's bid has no payment schedule: billing follows the contract.)
  const who = [S.job.address, B.to ? 'Submitted to ' + B.to : '', B.bidDate].filter(Boolean).join(' · ');
  return `<section class="mp-page land mp-draw mp-pricep cbd-sum">${head(rooms.length > 1 ? 'All rooms' : (rooms[0] || {}).name || '', 'Bid summary', 'Bid summary')}
    <h3 class="mp-nh">${esc(cbdTrade())}: bid summary${who ? ` <span class="cbd-who">${esc(who)}</span>` : ''}</h3>
    <div class="cbd-cols mp-fitbox"><div class="cbd-l">${scT}${docT}${altT('Add alternates (not in the base bid)', adds)}${altT('Voluntary alternates and value engineering', veRows)}${alT}
        <div class="cbd-lend"><div class="cbd-valid">This bid is good for ${cbdValid()} days from ${esc(B.bidDate || 'the bid date')}. Inclusions, exclusions and qualifications are part of this bid.</div>${sign}</div></div>
      <div class="cbd-r"><div class="mp-final cbd-final"><span>${est ? 'Estimated base bid' : 'Base bid'}</span><b>${money(base)}</b></div>${spT}<div class="cbd-sovw">${sovT}</div></div></div>
    ${est && typeof printEstSec === 'function' ? printEstSec() : ''}</section>`;
}

/* ----- Unit type schedule (no prices) ----- */
function printUnitSchedule(pr, rooms, head) {
  const R = [...rooms.filter(r => !r.add), ...rooms.filter(r => r.add)].map(r => ({ r, n: roomN(r), k: cbdRoomCounts(r) })).filter(x => x.k.base + x.k.wall + x.k.tall + x.k.other + x.k.fill + x.k.items.length || x.k.tops);
  if (!R.length) return '';
  const sum = f => R.filter(x => !x.r.add).reduce((a, x) => a + f(x) * x.n, 0), num = v => v ? String(v) : '—';
  const rows = R.map(({ r, n, k }) => `<tr${r.add ? ' class="mp-scadd"' : ''}><td><b>${esc(r.name)}</b>${r.add ? '<div class="bd-what">Add alternate, not in the base bid</div>' : ''}</td><td class="r"><b>${n}</b></td>
    <td class="r">${num(k.base)}</td><td class="r">${num(k.wall)}</td><td class="r">${num(k.tall + k.other)}</td><td class="r">${num(k.fill)}</td>
    <td>${esc(k.items.map(([nm, qn]) => qn > 1 ? `${nm} × ${+qn.toFixed(2)}` : nm).join(', '))}${k.tops ? `${k.items.length ? '<br>' : ''}<span class="muted">Countertops</span>` : ''}${k.items.length || k.tops ? '' : '—'}</td>
    <td class="r">${cbdFt(k.lfBase + k.lfTall)}</td><td class="r">${cbdFt(k.lfWall)}</td><td class="r"><b>${cbdFt((k.lfBase + k.lfTall + k.lfWall) * n)}</b></td></tr>`).join('');
  const foot = `<tr><td><b>Base bid total</b></td><td class="r"><b>${sum(() => 1)}</b></td><td class="r"><b>${sum(x => x.k.base)}</b></td><td class="r"><b>${sum(x => x.k.wall)}</b></td><td class="r"><b>${sum(x => x.k.tall + x.k.other)}</b></td><td class="r"><b>${sum(x => x.k.fill)}</b></td><td></td>
    <td class="r"><b>${cbdFt(sum(x => x.k.lfBase + x.k.lfTall))}</b></td><td class="r"><b>${cbdFt(sum(x => x.k.lfWall))}</b></td><td class="r"><b>${cbdFt(sum(x => x.k.lfBase + x.k.lfTall + x.k.lfWall))}</b></td></tr>`;
  return `<section class="mp-page mp-flow mp-draw cbd-units">${head('All rooms', 'Unit type schedule', 'Unit types')}<h3 class="mp-nh">Unit type schedule</h3>
    <table class="t mp-t cbd-t cbd-ut"><thead><tr><th>Unit type</th><th class="r">Qty</th><th class="r">Base</th><th class="r">Wall</th><th class="r">Tall</th><th class="r">Fillers</th><th>Other items in each</th><th class="r">Base + tall each</th><th class="r">Wall each</th><th class="r">Casework, all units</th></tr></thead>
    <tbody>${rows}</tbody><tfoot>${foot}</tfoot></table>
    <div class="cbd-note">Cabinet counts are for one unit; casework lengths are cabinet widths. Each unit type is built the same in every unit listed under it.</div></section>`;
}

/* ----- Inclusions, exclusions, qualifications ----- */
// A starting list (Print › Pages and options › Fill in the usual lines): only written into the job when asked, never printed
// on its own, so nothing goes to a contractor that was not read first.
const CBD_STD = {
  incl: ['Shop drawings, product data and samples as listed in the specifications', 'Casework built and finished in our shop to the drawings and specifications listed', 'Hardware as listed: hinges, drawer slides, pulls, shelf pins and locks where shown',
    'Delivery to the job site', 'Installation of the work listed, set level, plumb and scribed', 'Countertops where listed in the bid summary'],
  excl: ['Wall blocking and backing', 'Plumbing, electrical and appliance connections', 'Appliances and owner-furnished items', 'Countertops not listed in the bid summary', 'Field painting and painted touch-up',
    'Bonds, permits and fees unless listed', 'Demolition and removal of existing work', 'Final cleaning', 'Overtime and after-hours work', 'Temporary heat, power and storage'],
  quals: ['Bid is based on the drawings, specifications and addenda listed on the cover', 'Areas must be dry, enclosed and heated before casework is delivered', 'Walls and floors flat and plumb within 1/4" in 10 feet',
    'One mobilization per phase; access and staging by the general contractor', 'Allowances are included in the base bid; unused amounts are credited by change order', 'Material prices confirmed at award']
};
function printQualsPage(pr, rooms, head) {
  const B = cbdInfo(), cols = [['Inclusions', cbdLines(B.incl)], ['Exclusions', cbdLines(B.excl)], ['Qualifications and clarifications', cbdLines(B.quals)]].filter(([, l]) => l.length);
  if (!cols.length) return '';
  return `<section class="mp-page mp-flow mp-draw cbd-quals">${head('All rooms', 'Inclusions, exclusions and qualifications', 'Qualifications')}<h3 class="mp-nh">Inclusions, exclusions and qualifications</h3>
    <div class="cbd-qcols">${cols.map(([h, l]) => `<div><h4>${esc(h)}</h4><ol>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>`).join('')}</div>
    <div class="cbd-valid">This bid is good for ${cbdValid()} days${B.bidDate ? ` from ${esc(B.bidDate)}` : ' from the bid date'}.</div></section>`;
}

/* ----- Cabinet types ----- */
// Every kind of cabinet in the job (same kind and name), with how many there are in all the units and the sizes it comes in.
function cbdCabTypes(rooms) {
  const m = new Map();
  rooms.forEach(room => withRoom(room, () => {
    const n = roomN(room);
    S.cabinets.forEach(c => {
      // 0.64.603 (Ayden 2026-12-19: "one of every type of cabinet in this bid"): made pieces (panels, privacy panels, slat
      // walls, tops) get their sheet too; only automatic pieces and fillers don't.
      if (c.autoOf || c.noCount) return;
      if (!['Base', 'Wall', 'Tall'].includes(c.cat) || (typeof isMozFiller === 'function' && isMozFiller(c))) return;
      // 0.64.620 (Ayden: "all end panels are the same really, we dont need multiple panels"): every end or side panel
      // (a thin panel standing on its own) is one type, whatever it is called and wherever it stands.
      const panel = (+c.w || 0) <= 1.5 && /panel/i.test(String(c.name || ''));
      const key = panel ? 'Panel|End panel' : c.cat + '|' + String(c.name || '').trim();
      const t = m.get(key) || { key, cat: panel ? 'Panel' : c.cat, name: panel ? 'End panel' : c.name || c.cat, n: 0, all: [] };
      t.n += n; t.all.push({ c, room }); m.set(key, t);
    });
  }));
  const ord = { Base: 0, Tall: 1, Wall: 2, Panel: 3 };
  return [...m.values()].sort((a, b) => ord[a.cat] - ord[b.cat] || b.n - a.n || String(a.name).localeCompare(String(b.name)));
}
// The cabinet drawn for a type: the width the type comes in most.
// Each cabinet's type number and the sheet its detail is drawn on (A-501 on, 4 to a sheet), the same numbers
// printCabTypes gives; set while the bid pages are made (bpTypeTag reads it for the elevation tags).
let bpTypeMap = null;
function cbdTypeMap(T) {
  const m = new Map(), seq = {};
  T.forEach((t, i) => { const no = `${t.cat[0]}${seq[t.cat] = (seq[t.cat] || 0) + 1}`, sheet = `A-${501 + Math.floor(i / 4)}`; t.all.forEach(x => m.set(x.c.id, { no, sheet })); });
  return m;
}
const bpTypeTag = c => (bpTypeMap && bpTypeMap.get(c.id)) || null;
function cbdRep(t) {
  const by = new Map(); t.all.forEach(x => { const k = Math.round(x.c.w * 8); by.set(k, (by.get(k) || 0) + 1); });
  const w = [...by].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
  return t.all.find(x => Math.round(x.c.w * 8) === w) || t.all[0];
}
const cbdRange = vs => { const a = Math.min(...vs), b = Math.max(...vs); return Math.abs(a - b) < 1e-3 ? fmtLen(a, 1) : `${fmtLen(a, 1)} to ${fmtLen(b, 1)}`; };
/* Cabinet types as detail sheets (0.64.603, Ayden 2026-12-19: "one of every type of cabinet in this bid to have the like
   building plans of it", "look at the plans i sent"): drawn like the set's millwork details (Refuge A551): the front, and a
   section through the cabinet with the shelves, the shelf holes, the drawer boxes and the back, the wall and the floor,
   dimensioned in feet and inches, every part named on a leader in capitals with what it is made of. Four to a sheet, each
   at the biggest architect's scale its square holds. */
const cbdUp = s => String(s || '').replace(/\s*\(\$[^)]*\)/g, '').replace(/\s*\([^()]*bywater[^()]*\)/ig, '').trim().toUpperCase();
// Hardware by its make and kind, the way a drawing names it: part numbers and "(pair)" left off (Ayden: "random lines").
const cbdHw = n => cbdUp(n).replace(/\((PAIR|EA|EACH|SET)\)/g, '').split(/\s+/).filter(w => !(/\d/.test(w) && /[A-Z]/.test(w) && w.replace(/[^A-Z0-9]/g, '').length >= 5) && !/^\d+(\.\d+)?"$/.test(w) && !/^\d+[A-Z]$/.test(w)).join(' ').replace(/\s+\+\s*$/, '').trim();
// Words to lines of about n characters.
const cbdWrap = (t, n) => { const out = []; let l = ''; String(t).split(/\s+/).forEach(w => { if (l && (l + ' ' + w).length > n) { out.push(l); l = w; } else l = l ? l + ' ' + w : w; }); if (l) out.push(l); return out; };
// The callouts: what each part is made of (the parts the cabinet is cut into, grouped like printMatUse) and its hardware.
function cbdCallouts(c, parts, bom) {
  const p = effParams(c), fr = computeFronts(c, p), lay = interiorLayout(c, p, fr), t = lay.t, D = c.d, H = c.h;
  const tk = typeof hasToe === 'function' && hasToe(c) ? p.toeKickHeight : 0, ts = tk ? p.toeKickSetback : 0, by = D - p.backInset - 0.25;
  const g = {}; parts.forEach(q => { const m = mat(q.mat); if (!m) return; const nm = String(q.report || q.name || ''), k = (MAT_USE.find(([, re]) => re.test(nm)) || ['Cabinet box'])[0]; (g[k] = g[k] || []).includes(m.name) || g[k].push(m.name); });
  const m1 = k => g[k] ? cbdUp(g[k][0]) : '';
  const hw = {}; Object.keys(bom || {}).forEach(nm => { const k = typeof hwKindOf === 'function' ? hwKindOf(nm) : ''; if (k && !hw[k]) hw[k] = cbdHw(nm); });
  const dt = doorTpl(cabSet(c, 'doorT')), style = dt && dt.name ? cbdUp(dt.name) : '';
  // Each callout: key (the same part on every type), what (this type's own: how many doors, drawers, shelves) and spec (its
  // material or hardware). 0.64.603 (Ayden: "you just need what makes that cabinet not everything about every cabinet"): a
  // spec the most types share prints once in the sheet notes (printCabTypes), so a detail names only what sets it apart.
  const out = [], add = (key, x, z, what, spec) => { if (what || spec) out.push({ key, x, z, what: what || '', spec: spec || '' }); };
  const pl = (n, one, many) => `${n} ${n > 1 ? many : one}`;
  // a shelf or board (no fronts, a few inches high): what it is made of
  if (!c.made && !fr.length && H < 6) { add('board', D * 0.5, H / 2, cbdUp(c.name) || 'SHELF', m1('Shelves') || m1('Cabinet box')); return out; }
  if (c.made) { Object.keys(g).forEach((k, i, a) => add('made|' + k, c.w * 0.75, H * (0.8 - 0.6 * i / Math.max(1, a.length)), k.toUpperCase(), m1(k))); return out; }
  const door = fr.find(f => f.type === 'door'), drw = fr.filter(f => f.type === 'drawer'), nd = fr.filter(f => f.type === 'door').length;
  // 0.64.609 (Ayden: "not all are shaker"): each front's own style (an opening, a slab top drawer, a false front can differ
  // from the door template's door), through the one resolver the build uses (frontBaseStyle).
  const fronts = m1('Doors and drawer fronts'), stOf = f => { let d = null; try { d = f && typeof frontBaseStyle === 'function' ? frontBaseStyle(c, f) : null; if (d && typeof sizeRuleStyle === 'function') d = sizeRuleStyle(d, f.x1 - f.x0, f.z1 - f.z0) || d; } catch (_) {}
    // the style's own name less its notes in brackets (who it is bought from, which set room it is for); its material prints apart
    const nm = d && d.name ? String(d.name).replace(/\s*\([^)]*\)/g, '').trim() : ''; return nm ? cbdUp(nm) : style; };
  const specOf = f => { const a = stOf(f); return a && fronts && a.includes(fronts) ? a : [a, fronts].filter(Boolean).join(', '); }, fspec = specOf(door || drw[0] || fr[0]);
  if (door) add('door', -0.4, (door.z0 + door.z1) / 2, pl(nd, 'DOOR', 'DOORS'), [fspec, hw.hinge ? `${hw.hinge} HINGES` : ''].filter(Boolean).join(' W/ '));
  if (drw.length) { const f = drw[0], spec = [m1('Drawer boxes') || m1('Cabinet box'), hw.slide ? `ON ${hw.slide} SLIDES` : ''].filter(Boolean).join(' ');
    add('drawer', by - 3, Math.min(f.z1 - 1.8, f.z0 + 0.75 + Math.max(1, f.z1 - f.z0 - 2.5)), pl(drw.length, 'DRAWER', 'DRAWERS'), spec && `BOX${drw.length > 1 ? 'ES' : ''} ${spec}`); }
  // false fronts (a sink's tip-out-less front, an apron): named apart, they are part of what sets a type apart (Ayden 0.64.603)
  const ff = fr.filter(f => f.type === 'false');
  if (ff.length) add('false', -0.4, (ff[0].z0 + ff[0].z1) / 2, `${pl(ff.length, 'FALSE FRONT', 'FALSE FRONTS')}${ff.some(f => f.sink) || /sink/i.test(c.name || '') ? ' AT SINK' : ''}`, specOf(ff[0]));
  if (drw.length && !door) add('door', -0.4, (drw[0].z0 + drw[0].z1) / 2, '', fspec);
  // drawer fronts in another style than the doors (a slab top drawer over shaker doors): their own callout
  if (drw.length && door && stOf(drw[0]) !== stOf(door)) add('dfront', -0.4, (drw[0].z0 + drw[0].z1) / 2, '', `DRAWER FRONT${drw.length > 1 ? 'S' : ''}: ${specOf(drw[0])}`);
  if (hw.pull) { const f = fr.find(x => x.type === 'door' || x.type === 'drawer'); if (f) add('pull', -0.75, c.cat === 'Wall' ? f.z0 + 2.5 : f.z1 - 2.5, '', `PULLS: ${hw.pull}`); }
  const sh = shelfHeights(lay, Math.max(0, p.shelfCount | 0)), adj = parts.filter(q => q.kind === 'shelf' && q.adj).reduce((a, q) => a + (q.qty || 1), 0);
  if (sh.length) add('shelf', by - 3, sh[0] + t / 2, adj ? pl(adj, 'ADJUSTABLE SHELF', 'ADJUSTABLE SHELVES') : pl(sh.length, 'FIXED SHELF', 'FIXED SHELVES'), m1('Shelves') || m1('Cabinet box'));
  const side = parts.find(q => (q.ops || []).some(o => o.why === 'shelf pin' && o.face === 'inside')), pin = typeof shelfPin === 'function' ? shelfPin() : null;
  if (side && pin) { const hs0 = side.ops.filter(o => o.why === 'shelf pin' && o.face === 'inside'), o = hs0.reduce((a, b) => b.y > a.y + 0.01 || (Math.abs(b.y - a.y) <= 0.01 && b.x < a.x) ? b : a), z0 = Math.max(0, H - (+side.L || H));
    add('holes', o.y, o.x + z0, '', `${+pin.pinDiaMM} MM SHELF PIN HOLES @ ${+pin.pitchMM} MM O.C.${p.shelfDrill === 'line' ? ', FULL HEIGHT' : ''}`); }
  add('box', D - 3, lay.zIn0 - t / 2, '', `BOX: ${m1('Cabinet box')}`);
  if (m1('Backs')) add('back', by + 0.12, (lay.zIn0 + lay.zIn1) / 2, '', `BACK: ${m1('Backs')}`);
  if (m1('Finished ends, panels and fillers')) add('ends', D * 0.85, H * 0.62, '', `FINISHED ENDS: ${m1('Finished ends, panels and fillers')}`);
  if (tk) { const legs = typeof onFeet === 'function' && onFeet(c, p); add('toe', legs ? D - 3 : ts + t / 2, tk / 2, '', legs ? 'ADJUSTABLE LEGS' : `${bpFI(tk)} TOE KICK${m1('Toe skin') ? ', ' + m1('Toe skin') : ''}`); }
  return out;
}
// One type drawn at scale s (paper inches a foot): { svg, w, h } in paper inches.
function cbdDetail(c, parts, bom, s, typ) {
  const k = 12 / s, fs = 0.115 * k, lh = fs * 1.2, D = c.d, H = c.h, made = !!c.made, txW = 2.1 * k;
  const inner = svg => String(svg || '').replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<line class="ev-floor[^>]*\/>/g, '');
  const front = inner(frontPreviewSVG(c, 100, 0));
  const ox = made ? 0 : c.w + 0.75 + 0.55 * k, wallX = ox + D, tx = made ? c.w + 0.45 * k : wallX + 0.12 * k + 0.4 * k;
  const sec = made ? '' : inner(sideSectionSVG(c, 100));
  const top = H + (c.cat === 'Base' && H < 40 && !made ? 1.5 : 0) + 0.32 * k;
  let s1 = `<g>${front}</g>`;
  if (!made) {
    // the shelf holes, where buildParts drills them up the side (from the side's own bottom edge: legs lift it off the floor)
    const side = parts.find(q => (q.ops || []).some(o => o.why === 'shelf pin' && o.face === 'inside')), holes = side ? side.ops.filter(o => o.why === 'shelf pin' && o.face === 'inside') : [];
    const hr = Math.max(0.1, (holes[0] && holes[0].dia / 2) || 0.1), z0 = side ? Math.max(0, H - (+side.L || H)) : 0;
    const dots = holes.map(o => `<circle class="cbd-hole" cx="${r3(o.y)}" cy="${r3(-(o.x + z0))}" r="${r3(hr)}"/>`).join('');
    s1 += `<g transform="translate(${r3(ox)} 0)">${sec}${dots}</g>`;
    if (c.cat === 'Base' && H < 40) s1 += `<rect class="cbd-ct nss" x="${r3(ox - 2.25)}" y="${r3(-H - 1.5)}" width="${r3(D + 2.25)}" height="1.5"/>`;
    // the wall behind, hatched, and the floor under both views
    const wt = 0.12 * k, z1 = H + (c.cat === 'Wall' ? 4 : 6);
    s1 += `<line class="cbd-w nss" x1="${r3(wallX)}" y1="${r3(c.cat === 'Wall' ? 4 : 0)}" x2="${r3(wallX)}" y2="${r3(-z1)}"/>`;
    for (let z = (c.cat === 'Wall' ? -4 : 0) + 3; z < z1; z += 3) s1 += `<line class="cbd-hat nss" x1="${r3(wallX)}" y1="${r3(-z + 3)}" x2="${r3(wallX + Math.min(wt, 3))}" y2="${r3(-z + 3 - Math.min(wt, 3))}"/>`;
  }
  if (c.cat !== 'Wall') s1 += `<line class="cbd-fl nss" x1="${r3(-0.1 * k)}" y1="0" x2="${r3(made ? c.w + 0.1 * k : wallX + 0.12 * k)}" y2="0"/>`;
  // dimensions: the depth over the section, the height (and toe kick) beside it, feet and inches with tick marks
  const tick = (x, y) => `<line class="cbd-dim nss" x1="${r3(x - 0.035 * k)}" y1="${r3(y + 0.035 * k)}" x2="${r3(x + 0.035 * k)}" y2="${r3(y - 0.035 * k)}"/>`;
  const hdim = (x0, x1, y, txt) => `<line class="cbd-dim nss" x1="${r3(x0 - 0.05 * k)}" y1="${r3(y)}" x2="${r3(x1 + 0.05 * k)}" y2="${r3(y)}"/>${tick(x0, y)}${tick(x1, y)}<text class="cbd-tx" x="${r3((x0 + x1) / 2)}" y="${r3(y - fs * 0.35)}" font-size="${r3(fs)}" text-anchor="middle">${txt}</text>`;
  const vdim = (x, z0, z1, txt) => `<line class="cbd-dim nss" x1="${r3(x)}" y1="${r3(-z0 + 0.05 * k)}" x2="${r3(x)}" y2="${r3(-z1 - 0.05 * k)}"/>${tick(x, -z0)}${tick(x, -z1)}<text class="cbd-tx" transform="translate(${r3(x - fs * 0.35)} ${r3(-(z0 + z1) / 2)}) rotate(-90)" font-size="${r3(fs)}" text-anchor="middle">${txt}</text>`;
  const p = effParams(c), tk = !made && typeof hasToe === 'function' && hasToe(c) ? p.toeKickHeight : 0;
  if (!made) {
    const yd = -(top - 0.12 * k);
    s1 += hdim(ox, ox + D, yd, bpFI(D)) + `<line class="cbd-ext nss" x1="${r3(ox)}" y1="${r3(-H)}" x2="${r3(ox)}" y2="${r3(yd - 0.04 * k)}"/><line class="cbd-ext nss" x1="${r3(ox + D)}" y1="${r3(-H)}" x2="${r3(ox + D)}" y2="${r3(yd - 0.04 * k)}"/>`;
    const xd = ox - 0.75 - 0.22 * k;
    if (tk) s1 += vdim(xd, 0, tk, bpFI(tk)) + vdim(xd, tk, H, bpFI(H - tk)) + vdim(xd - 0.2 * k, 0, H, bpFI(H));
    else s1 += vdim(xd, 0, H, bpFI(H));
  } else {
    s1 += hdim(0, c.w, -(H + 0.15 * k), bpFI(c.w)) + vdim(-0.15 * k, 0, H, bpFI(H));
  }
  // captions under the views
  const cap = (x, t) => `<text class="cbd-cap" x="${r3(x)}" y="${r3(0.22 * k)}" font-size="${r3(fs)}" text-anchor="middle">${t}</text>`;
  s1 += cap(c.w / 2, 'ELEVATION') + (made ? '' : cap(ox + D / 2, 'SECTION'));
  // callouts: stacked down the right, each on a leader to its part
  const cs = cbdCallouts(c, parts, bom).map(o => { const own = o.spec && (!typ || typ[o.key] !== o.spec); return { ...o, text: [o.what, own ? o.spec : ''].filter(Boolean).join(', ') }; })
    .filter(o => o.text).map(o => ({ ...o, x: o.x + ox, lines: cbdWrap(o.text, 30) })).sort((a, b) => b.z - a.z);
  // Each note as close to level with its part as the notes above and below let it be (0.64.603, Ayden on A-501: "random
  // lines"): every block starts centred on its part, then overlapping runs are pushed apart round their middle, so the
  // leaders run nearly flat instead of slanting down across the drawing.
  const gap = lh * 0.4, bottom = 0.3 * k;
  cs.forEach(o => { o.hgt = o.lines.length * lh; o.y = -o.z - o.hgt / 2 + lh * 0.3; });
  for (let it = 0; it < 200; it++) {
    let moved = false;
    for (let i = 1; i < cs.length; i++) { const a = cs[i - 1], b = cs[i], ov = a.y + a.hgt + gap - b.y; if (ov > 1e-6) { a.y -= ov / 2; b.y += ov / 2; moved = true; } }
    const last = cs[cs.length - 1]; if (last && last.y + last.hgt > bottom) { last.y = bottom - last.hgt; moved = true; }
    if (!moved) break;
  }
  for (let i = cs.length - 2; i >= 0; i--) cs[i].y = Math.min(cs[i].y, cs[i + 1].y - cs[i].hgt - gap);
  let ymin = -top; cs.forEach(o => { ymin = Math.min(ymin, o.y - lh); });
  cs.forEach(o => {
    const ly = o.y + lh * 0.6 - fs * 0.35;
    s1 += `<circle class="cbd-dot" cx="${r3(o.x)}" cy="${r3(-o.z)}" r="${r3(0.018 * k)}"/><polyline class="cbd-lead nss" points="${r3(o.x)},${r3(-o.z)} ${r3(tx - 0.15 * k)},${r3(ly)} ${r3(tx - 0.04 * k)},${r3(ly)}"/>`;
    s1 += `<text class="cbd-tx" x="${r3(tx)}" y="${r3(o.y + lh * 0.6)}" font-size="${r3(fs)}">${o.lines.map((l, i) => `<tspan x="${r3(tx)}" dy="${i ? r3(lh) : 0}">${esc(l)}</tspan>`).join('')}</text>`;
  });
  const x0 = made ? -0.35 * k : Math.min(-0.1 * k, ox - 0.75 - 0.55 * k), x1 = tx + txW, y0 = ymin - 0.05 * k, y1 = 0.3 * k;
  const w = (x1 - x0) / k, h = (y1 - y0) / k;
  return { svg: `<svg class="bp-svg cbd-det" viewBox="${r3(x0)} ${r3(y0)} ${r3(x1 - x0)} ${r3(y1 - y0)}" style="width:${w.toFixed(3)}in;height:${h.toFixed(3)}in">${s1}</svg>`, w, h };
}
function printCabTypes(pr, rooms) {
  const T = cbdCabTypes(rooms.filter(r => !r.add)); if (!T.length || typeof sideSectionSVG !== 'function' || typeof frontPreviewSVG !== 'function') return [];
  const { W, H } = bpArea(pr), cols = 2, rows = 2, cw = (W - 2 * BP_EDGE) / cols, ch = H / rows, seq = {};
  // Built once per type; the spec most types share for each part is "typical" and goes in the sheet notes.
  const built = T.map(t => { const { c, room } = cbdRep(t); return withRoom(room, () => {
    let B = { parts: [], bom: {} }; try { B = buildParts(c); } catch (_) {}
    const parts = (B.parts || []).filter(q => q.cabId === c.id); let cs = []; try { cs = cbdCallouts(c, parts, B.bom); } catch (_) {}
    return { t, c, room, parts, bom: B.bom, cs }; }); });
  const tally = {}; built.forEach(b => b.cs.forEach(o => { if (o.spec) { const m = tally[o.key] = tally[o.key] || new Map(); m.set(o.spec, (m.get(o.spec) || 0) + 1); } }));
  const typ = {}; Object.entries(tally).forEach(([k, m]) => { const [v, n] = [...m].sort((a, b) => b[1] - a[1])[0]; if (n >= 2) typ[k] = v; });
  const TYP_LBL = { door: 'Doors and drawer fronts', drawer: 'Drawers', dfront: '', false: 'False fronts', pull: '', shelf: 'Shelves', holes: '', box: '', back: '', ends: '', toe: '', board: 'Shelves and boards' };
  const typNotes = Object.keys(TYP_LBL).filter(k => typ[k]).map(k => (TYP_LBL[k] ? TYP_LBL[k] + ': ' : '') + typ[k]);
  const cells = built.map(({ t, c, room, parts, bom }) => {
    const no = `${t.cat[0]}${seq[t.cat] = (seq[t.cat] || 0) + 1}`;
    return withRoom(room, () => {
      let d = null;
      for (const s of [1.5, 1, 0.75, 0.5, 0.375, 0.25, 0.1875]) { try { d = cbdDetail(c, parts, bom, s, typ); } catch (e) { d = null; break; } d.s = s; if (d.w <= cw - 0.9 && d.h <= ch - BP_LBL - 0.6) break; }
      const ws = t.all.map(x => x.c.w), hs = t.all.map(x => x.c.h), ds = t.all.map(x => x.c.d);
      const what = `${t.n} in all units · ${cbdRange(ws)} W × ${cbdRange(hs)} H × ${cbdRange(ds)} D${ws.length > 1 && Math.min(...ws) !== Math.max(...ws) ? `, ${fmtLen(c.w, 1)} shown` : ''}`;
      return { no, name: t.name, d, what };
    });
  });
  const out = [], per = cols * rows;
  for (let i = 0; i < cells.length; i += per) {
    const set = cells.slice(i, i + per), sno = `A-${501 + i / per}`;
    const body = set.map((x, j) => {
      // 0.64.603 (Ayden: "center everything in the white square ... away from the edge"): each detail and its tag sit in the
      // middle of their quarter of the sheet, with clear space all round.
      const cx = BP_EDGE + (j % cols) * cw, cy = Math.floor(j / cols) * ch, d = x.d || { svg: '', w: 0, h: 0, s: 0 };
      const bw = Math.min(cw - 0.5, Math.max(d.w, 4.6)), left = cx + (cw - bw) / 2, top = cy + Math.max(0.15, (ch - d.h - BP_LBL) / 2);
      return `<div class="bp-d cbd-cell" style="left:${left.toFixed(3)}in;top:${top.toFixed(3)}in;width:${bw.toFixed(3)}in">${d.svg}<b class="cbd-type-no" hidden>Type ${x.no}</b>${bpLabel(bpRef(left, top + d.h + BP_LBL / 2, W, H), `Type ${x.no} - ${x.name}`, d.s, bw, sno, x.what)}</div>`;
    }).join('');
    const sub = 'Types ' + set.map(x => x.no).join(', ');
    out.push(bpSheet(pr, { room: 'All rooms', what: 'Cabinet type details', key: 'Cabinet types|' + i / per, no: sno, sub, body: `<div class="bp-draw">${body}</div>`, extra: 'cbd-types',
      notes: { sheet: [...(typNotes.length ? ['Typical unless noted: ' + typNotes.join('; ') + '.'] : []), 'Drawn at the width used most; the tag gives the count and every size.'] } }));
  }
  return out;
}

/* ----- The bid pages, in order, right after the cover ----- */
// Scope of work goes with them (after the unit schedule) when it is ticked too; done says it was printed here.
function printBidPages(pr, sc, head) {
  const want = k => pr.items.includes(k), out = [], R = sc.rooms, nh = () => '';
  // 0.64.603: drawn as a bid drawing set (bpSheet): general sheets G-002 on (the cover is G-001), a sheet per room
  // A-101 on, the cabinet types A-501 on.
  let g = 1;
  const G = (html, what, key) => { if (html) out.push(bpWrap(pr, html, { room: 'All rooms', what, key: key || what, no: `G-${String(++g).padStart(3, '0')}` })); };
  if (want('bidsum')) G(printBidSummary(pr, R, nh), 'Bid summary');
  if (want('units')) G(printUnitSchedule(pr, R, nh), 'Unit type schedule', 'Unit types');
  if (want('scope') && typeof printScopePage === 'function') G(printScopePage(pr, R, nh), 'Scope of work');
  if (want('quals')) G(printQualsPage(pr, R, nh), 'Inclusions, exclusions and qualifications', 'Qualifications');
  bpTypeMap = want('cabtypes') ? cbdTypeMap(cbdCabTypes(R.filter(r => !r.add))) : null;
  if (want('roomsheet')) R.forEach((room, i) => out.push(...bpRoomSheets(pr, room, `A-${101 + i}`)));
  if (want('cabtypes')) out.push(...printCabTypes(pr, R));
  return out.filter(Boolean);
}
const bidPagesOn = pr => pr.items.some(k => BID_ITEMS.includes(k) && k !== 'bidcover');

// The sheet index on the bid cover, filled in once the pages are cut and numbered (mpNumber): each run of pages of the same
// room and sheet kind is one line with its page numbers.
function cbdIndex(root, pages) {
  const box = root.querySelector('.mp-sidx'); if (!box) return;
  // 0.64.603: a drawing set lists its sheets by number (bpSheet's data-no), one line a sheet.
  const ms = pages.map(p => p.querySelector('.mp-sn')).filter(Boolean);
  if (ms.some(m => m.dataset.no)) {
    box.innerHTML = ms.filter(m => m.dataset.no).map(m => `<div><b>${esc(m.dataset.no)}</b><span>${esc(m.dataset.t || m.dataset.w)}${m.dataset.n && m.dataset.n !== 'All rooms' ? ` <i>${esc(m.dataset.n)}</i>` : m.dataset.s ? ` <i>${esc(m.dataset.s)}</i>` : ''}</span></div>`).join('');
    box.classList.add('bp-idx'); return;
  }
  const runs = [];
  pages.forEach((p, i) => { const m = p.querySelector('.mp-sn'); if (!m) return; const k = m.dataset.n + '|' + m.dataset.w, last = runs[runs.length - 1];
    if (last && last.k === k && last.b === i) last.b = i + 1; else runs.push({ k, room: m.dataset.n, what: m.dataset.w, a: i + 1, b: i + 1 }); });
  box.innerHTML = runs.map(r => `<div><span>${esc(r.what)}${r.room && r.room !== 'All rooms' ? ` <i>${esc(r.room)}</i>` : ''}</span><b>${r.a}${r.b > r.a ? '–' + r.b : ''}</b></div>`).join('');
}

/* ----- Pages and options: the bid's details (saved with the job) ----- */
function cbdOptsHTML(pr) {
  if (!pr.items.some(k => BID_ITEMS.includes(k))) return '';
  const B = cbdInfo(), f = (k, l, ph) => `<label class="f"><span>${l}</span><input type="text" class="mp-bidf" data-k="${k}" value="${esc(B[k] || '')}" placeholder="${esc(ph || '')}" aria-label="${l}"></label>`;
  const ta = (k, l, ph) => `<label class="f mp-scopef"><span>${l} (one a line)</span><textarea class="mp-bidf" data-k="${k}" rows="4" placeholder="${esc(ph)}">${esc(B[k] || '')}</textarea></label>`;
  return `<div class="mp-bidbox"><b>Bid details (saved with the job)</b><div class="mp-barrow">${f('to', 'Submitted to', 'General contractor')}${f('attn', 'Attention', 'Estimator')}${f('bidDate', 'Bid date', 'December 18, 2026')}${f('projNo', 'Project number', '')}
    ${f('owner', 'Owner', '')}${f('architect', 'Architect', '')}${f('specs', 'Specification sections', '06 4100, 12 3530')}${f('plans', 'Drawings', 'Bid set dated …')}${f('addenda', 'Addenda acknowledged', 'Addendum 1')}${f('trade', 'Trade', 'Architectural casework')}${f('valid', 'Bid good for (days)', '30')}</div>
    <div class="mp-barrow">${ta('incl', 'Inclusions', 'Shop drawings and samples…')}${ta('excl', 'Exclusions', 'Wall blocking…')}${ta('quals', 'Qualifications and clarifications', 'Bid is based on…')}</div>
    <button class="btn sm" data-act="mp-bidstd" title="Puts a usual list into the empty boxes above, to read and change before it prints">${icon('plus')}Fill in the usual lines</button>
    <span class="note">Allowances: any priced line named "… allowance" prints under Allowances. Add alternates: rooms marked Addition. Value engineering: the job's What if options.</span></div>`;
}
document.addEventListener('change', e => {
  const t = e.target; if (!t.classList || !t.classList.contains('mp-bidf')) return;
  const k = t.dataset.k, v = t.value.trim();
  mutate(() => { const B = S.job.bid = { ...(S.job.bid || {}) }; if (v) B[k] = v; else delete B[k]; if (!Object.keys(B).length) delete S.job.bid; });
  showMultiPrint();
}, true);
function cbdFillStd() {
  mutate(() => { const B = S.job.bid = { ...(S.job.bid || {}) }; ['incl', 'excl', 'quals'].forEach(k => { if (!String(B[k] || '').trim()) B[k] = CBD_STD[k].join('\n'); }); });
  showMultiPrint();
}

/* ----- 0.64.603 Bid blueprint set (Ayden 2026-12-19: "like an actual bidding blueprint", "room plans where there are
   multiple room angles on the same sheet and then the next room has a different room and its elevations") -----
   In the Commercial bid every sheet is drawn like a drawing set: the title block runs down the right edge (company, project,
   submitted to, issue, sheet title and a sheet number), sheets are numbered by series (G general, A-1xx rooms, A-5xx cabinet
   types), and each room is ONE sheet: its floor plan and every wall elevation, each drawing numbered with its title and its
   scale. A room with more walls than one sheet holds goes on to the next sheet (A-101.1). */
const BP_TB = 2.05;                 // title block strip, inches
const BP_GX = 0.22, BP_GY = 0.2, BP_PAD = 0.1;   // 0.64.603: grid strip down the left and across the top, and the inside margin
const BP_STD = [1.5, 1, 0.75, 0.5, 0.375, 0.25, 0.1875, 0.125, 0.09375, 0.0625];   // the scales architects print at (paper inches a foot)
const bpScaleTxt = s => { const n = Math.round(s * 32), w = Math.floor(n / 32), r = n % 32, g = (a, b) => b ? g(b, a % b) : a, d = g(r, 32); return `${w ? w : ''}${w && r ? ' ' : ''}${r ? `${r / d}/${32 / d}` : ''}" = 1'-0"`; };
const bpStd = s => BP_STD.find(x => x <= s + 1e-6) || BP_STD[BP_STD.length - 1];
// Feet and inches the way drawings print them: 3'-2 1/4", 11 1/2".
const bpFI = v => { v = Math.round(Math.abs(+v || 0) * 16) / 16; const f = Math.floor((v + 1e-6) / 12), i = v - f * 12; return f ? `${f}'-${fmtLen(i)}"` : `${fmtLen(i)}"`; };
// The markers a sheet carries (page key, sheet index entry) and the estimate tag.
function bpMarks(pr, room, what, key, no, sub) {
  const id = (S.rooms.find(r => r.name === room) || {}).id || room;
  return `<i class="mp-pk" hidden data-k="${esc(id + '|' + (key || what))}"></i><i class="mp-sn" hidden data-n="${esc(room)}" data-w="${esc(String(key || what).split('|')[0])}" data-no="${esc(no || '')}" data-t="${esc(what)}" data-s="${esc(sub || '')}"></i>` + (pr.estimate ? '<div class="mp-esttag">Estimate only · price can change</div>' : '');
}
// The title block down the right edge, laid out like the architect's (Refuge A251/A551, Ayden 2026-12-19: "like an actual
// bidding blueprint", "look at the plans i sent"): issue table, sheet notes, general notes, the shop, the project, what the
// sheet is and its number.
function bpTitleBlock(pr, what, sub, no, notes) {
  const B = cbdInfo(), co = COMPANY || {}, title = fillVars(pr.title || '{JOB}', {}), date = B.bidDate || new Date().toLocaleDateString();
  const d0 = new Date(date), sd = isNaN(d0) ? date : `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}-${String(d0.getDate()).padStart(2, '0')}`;   // the set's date form
  const rev = [['—', 'Issued for bid', sd], ...cbdLines(B.addenda).map((a, i) => [String(i + 1), a, ''])];
  while (rev.length < 3) rev.push(['', '', '']);
  const nl = (h, ls, mark) => ls && ls.length ? `<div class="bp-notes"><h5>${h}</h5><ol>${ls.map((l, i) => `<li><span>${mark(i)}</span><p>${esc(l)}</p></li>`).join('')}</ol></div>` : '';
  const gen = notes && notes.general !== false ? cbdLines(B.quals).slice(0, 6) : [];
  return `<aside class="bp-tb"><table class="bp-rev"><tr><th>Mark</th><th>Revision</th><th>Date</th></tr>${rev.slice(0, 4).map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}</table>
    ${nl('Sheet notes', notes && notes.sheet, i => (i + 1) + '.')}<div class="bp-grow"></div>${nl('General notes', gen, i => String.fromCharCode(65 + i) + '.')}
    <div class="bp-co">${co.logo ? `<img src="${esc(co.logo)}" alt="Logo">` : ''}<div><b>${esc(co.name || '')}</b><span>${esc(String(co.address || '').replace(/\n/g, ', '))}</span><span>${esc([co.phone, co.email].filter(Boolean).join(' · '))}</span></div></div>
    <table class="bp-kv"><tr><th>Date</th><td>${esc(date)}</td></tr>${B.projNo ? `<tr><th>Project #</th><td>${esc(B.projNo)}</td></tr>` : ''}<tr><th>Trade</th><td>${esc(cbdTrade())}</td></tr>${B.to ? `<tr><th>To</th><td>${esc(B.to)}</td></tr>` : ''}</table>
    <div class="bp-proj"><span>Project:</span><b>${esc(title)}</b>${S.job.address ? `<em>${esc(S.job.address)}</em>` : ''}${B.architect ? `<em>Architect: ${esc(B.architect)}</em>` : ''}</div>
    <div class="bp-foot"><div class="bp-what"><span>Sheet description:</span><b>${esc(what)}</b>${sub ? `<em>${esc(sub)}</em>` : ''}</div><div class="bp-no"><span>Sheet:</span><b${String(no).length > 5 ? ' class="bp-long"' : ''}>${esc(no)}</b><em>%%PG%%</em></div></div></aside>`;
}
// A sheet: the markers, the drawing area in its grid frame (1-6 across, A-E down, like the set) and the title block.
// extra: more classes on the page. notes: { sheet: [...], general: false }.
function bpSheet(pr, { room, what, key, no, sub, body, extra, notes }) {
  const gx = [1, 2, 3, 4, 5, 6].map(n => `<span>${n}</span>`).join(''), gy = 'ABCDE'.split('').map(n => `<span>${n}</span>`).join('');
  return `<section class="mp-page land mp-draw mp-bp${extra ? ' ' + extra : ''}">${bpMarks(pr, room, what, key, no, sub)}<div class="bp-body"><div class="bp-gx">${gx}</div><div class="bp-gy">${gy}</div><div class="bp-in">${body}</div></div>${bpTitleBlock(pr, what, sub, no, notes || { general: false })}</section>`;
}
// One of the bid's own pages (printBidSummary...) put into the sheet: its heading strip left out, its content kept.
function bpWrap(pr, html, a) {
  const m = /^\s*<section class="([^"]*)">([\s\S]*)<\/section>\s*$/.exec(html || ''); if (!m) return html;
  const cls = m[1].split(/\s+/).filter(c => c && !['mp-page', 'land', 'mp-flow', 'mp-draw'].includes(c)).join(' ');
  return bpSheet(pr, { ...a, body: m[2], extra: cls });
}
// Drawing size on paper (inches) for the paper the preset prints on, less the title block and the grid frame.
function bpArea(pr) { const pg = mpPaper(pr); return { W: pg.iw - BP_TB - 0.15 - BP_GX - 2 * BP_PAD - 0.04, H: pg.ih - BP_GY - 2 * BP_PAD - 0.04 }; }
// The grid square a drawing's tag sits in (C1 ...), as on the set.
const bpRef = (x, y, W, H) => 'ABCDE'[Math.max(0, Math.min(4, Math.floor(y / H * 5)))] + (Math.max(0, Math.min(5, Math.floor(x / W * 6))) + 1);

// Room for each drawing's title under it, and the least space between drawings.
const BP_LBL = 0.5, BP_GAP = 0.32, BP_EDGE = 0.3;

// The room's plan bounds (inches, plan coordinates), like the plan page.
function bpPlanBox(room) {
  return withRoom(room, () => {
    // 0.64.603: an enlarged plan, like the set's: the casework and what stands with it, 2'-6" round; the room's walls
    // only frame it (a whole great room drawn in made the cabinets small). A room with no casework shows its walls.
    const pts = []; S.cabinets.forEach(c => { const p = cabPoly(c); if (p) pts.push(...p); });
    if (!pts.length) S.walls.forEach(w => pts.push({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }));
    // appliances, sinks and the like on the walls too (a laundry's washer and dryer stand out past its shelf)
    if (typeof fixtPoly === 'function') (S.fixtures || []).forEach(f => { try { const p = fixtPoly(f); if (p) pts.push(...p); } catch (_) {} });
    if (!pts.length) return null;
    const pad = 30, x0 = Math.min(...pts.map(p => p.x)) - pad, x1 = Math.max(...pts.map(p => p.x)) + pad, y0 = Math.min(...pts.map(p => p.y)) - pad, y1 = Math.max(...pts.map(p => p.y)) + pad;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  });
}
// Text on the sheets prints a bit bigger than on screen-sized pages (renderPlan/renderElev size their text by the box given).
const BP_TXT = 1.55, BP_TXT_PLAN = 1.3;
function bpDrawPlan(room, box, s) {
  const w = box.w / 12 * s, h = box.h / 12 * s;
  return withRoom(room, () => printQuiet(() => { const d = renderPlan({ view: { ...box }, w: w * 96 / BP_TXT_PLAN, h: h * 96 / BP_TXT_PLAN, noLights: true }); return d ? `<svg class="bp-svg bp-plan" viewBox="${d.vb}" style="width:${w}in;height:${h}in" preserveAspectRatio="xMidYMid meet">${d.html}</svg>` : ''; }));
}
function bpElevSize(room, ws) { return withRoom(room, () => { const L = wg(ws.w).L, H = ws.w.height; return { vw: L + 46, vh: H + 62 + (bpTypeMap ? BP_TAGBAND : 0) }; }); }
// 0.64.603: room over each elevation for its uppers' and talls' type tags (two rows)
const BP_TAGBAND = 0;
function bpDrawElev(room, ws, s) {
  const z = bpElevSize(room, ws), w = z.vw / 12 * s, h = z.vh / 12 * s;
  return withRoom(room, () => printQuiet(() => { const d = renderElev({ wall: ws.w, side: ws.side, typeTag: bpTypeTag, tagBand: bpTypeMap ? BP_TAGBAND : 0, w: w * 96 / BP_TXT, h: h * 96 / BP_TXT }); return d ? `<svg class="bp-svg" viewBox="${d.vb}" style="width:${w}in;height:${h}in" preserveAspectRatio="xMidYMid meet">${d.html}</svg>` : ''; }));
}
// A drawing's tag, as on the set: the grid square in a bubble, the title in capitals over a rule, the sheet and the scale.
const bpLabel = (ref, t, s, w, no, more) => `<div class="bp-dt" style="width:${w}in"><i>${esc(ref)}</i><div><b>${esc(t)}</b><span>${esc(no || '')}<u></u>SCALE: ${s ? bpScaleTxt(s) : 'NTS'}${more ? `<u></u>${esc(more)}` : ''}</span></div></div>`;

// Drawings in rows, in order, at ONE scale (like a drawing set: plan and walls read against each other), the rows that
// let them be biggest in a box W x H. ez: [{vw, vh (real inches), lw (paper inches its title needs)}].
// Returns { s (paper inches a foot), rows: [[i...]] }.
function bpRows(ez, W, H) {
  const n = ez.length; if (!n) return { s: 99, rows: [] };
  let best = null;
  const rowW = (r, s) => r.reduce((a, i) => a + Math.max(ez[i].lw, ez[i].vw / 12 * s), 0) + BP_GAP * (r.length - 1);
  const tryRows = rows => {
    let s = Infinity;
    rows.forEach(r => { const sw = r.reduce((a, i) => a + ez[i].vw, 0); s = Math.min(s, 12 * (W - BP_GAP * (r.length - 1)) / sw); });
    const sh = rows.reduce((a, r) => a + Math.max(...r.map(i => ez[i].vh)), 0);
    s = Math.min(s, 12 * (H - rows.length * BP_LBL - BP_GAP * (rows.length - 1)) / sh);
    // a title wider than its drawing takes its room too
    for (let k = 0; k < 60 && s > 0 && !rows.every(r => rowW(r, s) <= W + 1e-6); k++) s *= 0.97;
    if (s > 0 && rows.every(r => rowW(r, s) <= W + 1e-6) && (!best || s > best.s)) best = { s, rows };
  };
  if (n <= 13) for (let m = 0; m < 1 << (n - 1); m++) { const rows = [[0]]; for (let i = 1; i < n; i++) { if (m & (1 << (i - 1))) rows.push([i]); else rows[rows.length - 1].push(i); } tryRows(rows); }
  else for (let r = 1; r <= n; r++) { const per = Math.ceil(n / r), rows = []; for (let i = 0; i < n; i += per) rows.push([...Array(Math.min(per, n - i)).keys()].map(k => i + k)); tryRows(rows); }
  return best || { s: 0.0625, rows: [[...Array(n).keys()]] };
}
// The paper a drawing title needs: the bubble, then the title in capitals.
const bpTitleW = t => 0.6 + String(t).length * 0.105;
// The room's picture on its sheet (like the set's perspectives), the same picture system as the cover.
function bpRoomPic(room, wIn, hIn) {
  if (typeof printPic !== 'function' || typeof print3DShot !== 'function') return '';
  const aspect = wIn / hIn;
  let vw = (room.views || [])[0];
  if (!vw && typeof bestShots === 'function') { try { const b = bestShots(room, aspect)[0]; if (b) vw = { id: 'best0', ...b }; } catch (_) {} }
  vw = vw || { id: 'iso' };
  const key = `bpsheet|${room.id}|${vw.id}|${aspect.toFixed(2)}|steady|focus`;
  if (typeof printBlenderKey === 'function') printBlenderKey(key);
  const url = printPic(key, x => print3DShot(room, vw, { real: true, steady: true, aspect, fit: true, focus: true, ...x }), true);
  return url ? `<img class="bp-pic" src="${esc(url)}" data-pic="${esc(key)}" alt="" style="width:${wIn.toFixed(3)}in;height:${hIn.toFixed(3)}in">` : '';
}
// What the room sheet's notes say: how many units it is, then the room's materials (printMatUse), like a finish legend.
function bpRoomNotes(room) {
  const out = [], n = roomN(room);
  if (n > 1) out.push(`Drawn once; built ${n} times (${roomLabel(room)}).`);
  try { (typeof printMatUse === 'function' ? printMatUse(room) : []).slice(0, 7).forEach(([m, g]) => out.push(`${String(m).replace(/\s*\(\$[^)]*\)/g, '')}: ${String(g).replace(/<[^>]*>/g, '').toLowerCase()}.`)); } catch (_) {}
  out.push('Cabinet sizes shown; verify walls in the field before building.');
  return out;
}

// A room's sheets (0.64.603, Ayden 2026-12-19: "it doesnt fill the sheet", "like an actual bidding blueprint", "look at the
// plans i sent"): the floor plan, every wall and a picture of the room, in rows, all at one architect's scale (1/4", 3/8"...),
// each tagged with its grid square, title, sheet and scale. The picture takes what is left of its row. Walls too many to
// read at 1/4" or more (Ayden: "keep the 1/4 - 12\" conversion") go on to more sheets (A-101.1 ...), split in wall order.
function bpRoomSheets(pr, room, no) {
  // 0.64.603 (Ayden: "pull the views slightly closer together to get the edge ones away from the wall"): BP_EDGE clear of
  // the border each side, and the drawings in a row no more than 0.9" apart, the row centred.
  const A0 = bpArea(pr), W = A0.W - 2 * BP_EDGE, H0 = A0.H, H = H0 - 0.22, box = bpPlanBox(room), sides = (typeof printWallSides === 'function' ? printWallSides(room) : [])
    // only faces with cabinets of their own (Ayden: "you cant even tell its that": an island's back was drawn as an empty box)
    .filter(ws => (room.cabinets || []).some(c => !c.autoOf && c.wall === ws.w.id && c.side === ws.side));
  if (!box && !sides.length) return [];
  const name = roomLabel(room), up = s => String(s).toUpperCase();
  const T = sides.map(ws => up('Elevation - ' + ws.name)), ez = sides.map((ws, i) => ({ ...bpElevSize(room, ws), lw: bpTitleW(T[i]) })), n = ez.length;
  const hMax = Math.max(60, ...ez.map(e => e.vh));
  const planIt = box ? { vw: box.w, vh: box.h, lw: bpTitleW('FLOOR PLAN'), plan: true } : null;
  const picIt = { vw: hMax * 1.35, vh: hMax, lw: bpTitleW('PERSPECTIVE'), pic: true };
  const itemsOf = (g, first) => [...(first && planIt ? [planIt] : []), ...g.map(i => ({ ...ez[i], i }))];
  // Two ways to lay a sheet out: everything in rows, or (sheet with the plan) the plan in a column down the left and the
  // walls in rows beside it (a tall plan no longer takes a whole row's height). The one that draws biggest wins.
  const colLay = it => {
    const P = it[0], rest = it.slice(1); if (!P || !P.plan || !rest.length) return null;
    const ok = s => { const pw = Math.max(P.lw, P.vw / 12 * s); return P.vh / 12 * s + BP_LBL <= H && bpRows(rest, W - pw - BP_GAP, H).s >= s; };
    let lo = 0, hi = 1.5; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
    if (lo <= 0.01) return null;
    const pw = Math.max(P.lw, P.vw / 12 * lo); return { s: lo, col: true, pw, R2: bpRows(rest, W - pw - BP_GAP, H) };
  };
  const layOf = it => { const R = bpRows(it, W, H), C = colLay(it); return C && bpStd(C.s) > bpStd(R.s) ? C : R; };
  // As many walls on each sheet as still draw at 1/4" or more, in wall order; the rest go on to the next sheet.
  const groups = [[]], fits = (g, first) => layOf(itemsOf(g, first)).s >= 0.25;
  for (let i = 0; i < n; i++) { const g = groups[groups.length - 1], gi = groups.length - 1; if (!g.length || fits([...g, i], gi === 0)) g.push(i); else groups.push([i]); }
  const lays = groups.map((g, gi) => { const it = itemsOf(g, gi === 0); return { it, R: layOf(it) }; });
  const es = bpStd(Math.min(Math.min(...lays.map(l => l.R.s)), 1)), out = [];
  let picDone = false;
  lays.forEach(({ it, R }, sheet) => {
    const sno = sheet ? `${no}.${sheet}` : no;
    let body = '';
    const place = (d, x, top, w, h, y) => {
      const draw = d.pic ? bpRoomPic(room, w, h) : d.plan ? bpDrawPlan(room, box, es) : bpDrawElev(room, sides[d.i], es);
      const t = d.pic ? 'PERSPECTIVE' : d.plan ? 'FLOOR PLAN' : T[d.i];
      if (d.pic && !draw) return;
      body += `<div class="bp-d" style="left:${x.toFixed(3)}in;top:${top.toFixed(3)}in;width:${w.toFixed(3)}in">${draw}${bpLabel(bpRef(x, y, A0.W, H), t, d.pic ? 0 : es, w, sno)}</div>`;
    };
    // Rows of drawings in the box X0..X0+Wa, bottoms lined up in each row; the room's picture where they leave room.
    const rowsIn = (items, rows0, X0, Wa, withPic) => {
      const rows = rows0.map(r => r.slice()), hs = rows.map(r => Math.max(...r.map(j => items[j].vh / 12 * es)) + BP_LBL);
      // The room's picture (first sheet) goes where the drawings leave room: at the end of the last row when that leaves
      // 2 1/2" or more, else in a row of its own under them when there is 2" of height; else it is left off.
      // (only for a room with a few cabinets: a lone shelf's picture is a close-up of the wall)
      if (withPic && rows.length) {
        const lr = rows.length - 1, used = rows[lr].reduce((a, j) => a + Math.max(items[j].lw, items[j].vw / 12 * es), 0) + BP_GAP * rows[lr].length;
        const leftH = H - hs.reduce((a, h) => a + h, 0) - BP_GAP * rows.length;
        if (leftH >= 2.5 || (leftH >= 2 && Wa - used < 2.5)) { items.push({ ...picIt, maxW: Math.min(Wa, (leftH - BP_LBL) * 2.2) }); rows.push([items.length - 1]); hs.push(leftH); picDone = true; }
        else if (Wa - used >= 2.5) { items.push(picIt); rows[lr].push(items.length - 1); if (leftH > 0) hs[lr] += leftH; picDone = true; }
      }
      const vgap = rows.length > 1 ? Math.min(1.2, Math.max(BP_GAP, (H - hs.reduce((a, h) => a + h, 0)) / (rows.length - 1))) : 0;
      let y = 0.17;
      rows.forEach((r, ri) => {
        const ws = r.map(j => Math.max(items[j].lw, items[j].vw / 12 * es));
        const pj = r.findIndex(j => items[j].pic); if (pj >= 0) ws[pj] = Math.min(items[r[pj]].maxW || Wa, Math.max(ws[pj], Wa - ws.reduce((a, w, k) => k === pj ? a : a + w, 0) - BP_GAP * (r.length - 1)));
        const sumW = ws.reduce((a, w) => a + w, 0), hgap = r.length > 1 ? Math.min(Math.max(BP_GAP, 0.9), Math.max(BP_GAP, (Wa - sumW) / (r.length - 1))) : 0;
        let x = X0 + Math.max(0, (Wa - sumW - hgap * (r.length - 1)) / 2);
        r.forEach((j, k) => { const d = items[j], dh = d.pic ? hs[ri] - BP_LBL : d.vh / 12 * es; place(d, x, y + (hs[ri] - BP_LBL - dh), ws[k], dh, y + hs[ri] - BP_LBL / 2); x += ws[k] + hgap; });
        y += hs[ri] + vgap;
      });
    };
    // one picture per room (Ayden: "one blender render of the rooms"): on the first of its sheets with room for it
    const picOk = !picDone && (room.cabinets || []).filter(c => !c.autoOf).length >= 3;
    if (R.col) {
      // the plan down the left, top of the sheet; the walls (and picture) in rows to its right
      const P = it[0], pw = Math.max(P.lw, P.vw / 12 * es), ph = P.vh / 12 * es;
      const X0 = BP_EDGE + pw + 0.6, rest = it.slice(1), rws = bpRows(rest, W - pw - 0.6, H).rows;
      // the room's picture over the plan when the column has 2" spare and the walls leave it no room of their own
      const picH = H - ph - 2 * BP_LBL - 0.35, picTop = picOk && picH >= 2;
      if (picTop) { const pwi = Math.min(pw, picH * 1.6), phi = Math.min(picH, pwi / 1.25); place({ ...picIt }, BP_EDGE + (pw - pwi) / 2, 0.17, pwi, phi, 0.17 + phi + BP_LBL / 2); picDone = true; }
      const py = picTop ? H - ph - BP_LBL + 0.17 : 0.17 + Math.max(0, (H - ph - BP_LBL) / 2);   // centred down its column (Ayden: "center the left side one")
      place(P, BP_EDGE, py, pw, ph, py + ph + BP_LBL / 2);
      rowsIn(rest, rws, X0, W - pw - 0.6, picOk && !picTop);
    } else rowsIn(it, R.rows, BP_EDGE, W, picOk);
    out.push(bpSheet(pr, { room: name, what: 'Plan and elevations', key: 'Room sheet|' + sheet, no: sno, sub: name + (sheet ? ' (continued)' : ''), body: `<div class="bp-draw">${body}</div>`, notes: { sheet: bpRoomNotes(room) } }));
  });
  // still no picture (every sheet full): the room's render on a sheet of its own
  if (!picDone && (room.cabinets || []).filter(c => !c.autoOf).length >= 3) {
    const sno = `${no}.${lays.length}`, pwi = Math.min(W, (H - BP_LBL - 0.4) * 1.7), phi = pwi / 1.7, x = BP_EDGE + (W - pwi) / 2;
    const draw = bpRoomPic(room, pwi, phi);
    if (draw) out.push(bpSheet(pr, { room: name, what: 'Perspective', key: 'Room sheet|pic', no: sno, sub: name, notes: { sheet: bpRoomNotes(room) },
      body: `<div class="bp-draw"><div class="bp-d" style="left:${x.toFixed(3)}in;top:0.17in;width:${pwi.toFixed(3)}in">${draw}${bpLabel(bpRef(x, 0.17 + phi + BP_LBL / 2, A0.W, H), 'PERSPECTIVE', 0, pwi, sno)}</div></div>` }));
  }
  return out;
}
