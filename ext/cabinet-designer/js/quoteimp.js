/* ---------- Open a saved quote: put a job's prices back to what a quote CSV says (0.64.391) ----------
   Ayden 2026-12-14 (Argil (2): "i wanted that whole copy paste i sent earlier as a downloadable file, that way i can import
   the price"; Pricing › Open sheet file said the CSV "is not valid JSON"): a quote saved or copied from Pricing (Copy quote
   CSV / Save quote, quoteCSV) can be opened again on the job. Every row is matched to the job the way the quote wrote it:
   a cabinet by its room and number, a line under a room (molding, installation, tops, scribing...) by its room and name
   without its sizes (lineKeyName, the same key a typed line price uses). Each row shows the quote's price, today's price and
   the difference; nothing changes until "Set these prices". Then each picked cabinet gets the quote's whole price typed
   (c.pxTotal, 0.64.325) and each picked line its price typed (S.job.priceOver.line, 0.64.345): the same typed prices as
   typing them by hand on Pricing › Quote, so they show as "typed, was ...", Quote check lists them, and clearing a box
   goes back to the worked-out price. Job lines (closet rods, corbels...) and percent charges are not set: the charges
   follow the rest. A row the job no longer has is listed, not set.
*/
// One CSV text to rows of cells (quoted cells, "" inside quotes, a byte order mark, \r\n).
function csvRows(t) {
  t = String(t || '').replace(/^﻿/, '');
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
// A quote CSV is one whose first row is the Quote's own header (quoteCSV).
const isQuoteCsv = t => { const h = csvRows(String(t || '').slice(0, 400))[0] || []; return h[0] === 'Room' && h[1] === 'Cabinet' && h[2] === 'Name'; };
// The quote's rows against today's job: [{ room, label, name, file, now, d, kind: 'cab'|'line'|'job'|'gone', set(), on }].
function quoteImpRows(text, ps) {
  ps = jobSheet(ps);
  const rows = csvRows(text), head = rows[0] || [], tc = head.lastIndexOf('Total'), q = priceJob(ps), out = [];
  const num = v => { const s = String(v == null ? '' : v).replace(/[$,\s]/g, ''); return s === '' || !isFinite(+s) ? null : +s; };
  const rooms = [...q.rooms, ...q.adds.map(A => ({ ...A, name: `${A.name} (addition)` }))];   // quoteCSV writes additions so
  const byRoom = n => rooms.find(R => R.name === n);
  const seen = {}; let fileTotal = null;
  rows.slice(1).forEach(r => {
    if (!r.length || r.every(x => x === '')) return;
    const [room, label, name] = r, v = num(r[tc]);
    if (!room) { if (/^(Total|Bid total)$/.test(name || '')) fileTotal = v; return; }   // Subtotal, payments, per foot
    if (v == null || /\(addition\)$/.test(room) && name === 'Charges and markup') return;
    if (room === 'Job') { const l = q.jobLines.find(x => x.name === name) || q.jobLines.find(x => lineKeyName(x.name) === lineKeyName(name)); out.push({ kind: 'job', room, label: '', name, file: v, now: l ? l.amount : null }); return; }
    const R = byRoom(room);
    if (label) {
      const k = R && R.cabs.find(x => x.label === label);
      if (!k) { out.push({ kind: 'gone', room, label, name, file: v, now: null }); return; }
      const n = k.n || 1, c = k.c;
      out.push({ kind: 'cab', room, label, name: c.name, was: name !== c.name ? name : '', file: v, now: k.total, set: () => { c.pxTotal = Math.round(v / n * 100) / 100; } });
      return;
    }
    // A line under the room, or one of its countertops (after the subtotal in the CSV): the same name, in the same order.
    const key = room + '|' + lineKeyName(name), i = seen[key] = (seen[key] || 0) + 1;
    const pool = R ? [...R.lines, ...(R.tops || [])].filter(l => lineKeyName(l.name) === lineKeyName(name)) : [], l = pool[i - 1];
    if (!l) { out.push({ kind: 'gone', room, label: '', name, file: v, now: null }); return; }
    const n = l.n || 1, cab = l.cid && S.rooms.flatMap(x => x.cabinets || []).find(c => c.id === l.cid);
    const set = cab ? () => { cab.pxTotal = Math.round(v / n * 100) / 100; } : l.key ? () => { const po = S.job.priceOver = S.job.priceOver || {}; (po.line = po.line || {})[l.key] = Math.round(v / n * 100) / 100; } : null;
    out.push({ kind: set ? 'line' : 'job', room, label: '', name, file: v, now: l.amount, set });
  });
  out.forEach(x => { x.d = x.now == null ? null : Math.round((x.file - x.now) * 100) / 100; x.on = !!x.set && x.d != null && Math.abs(x.d) >= 0.01; });
  return { rows: out, fileTotal, nowTotal: q.total };
}
// Opens the file (from Open sheet file or Open a saved quote): a quote CSV shows the compare card on Pricing › Quote.
function openQuoteFile(file) {
  return file.text().then(t => {
    if (!isQuoteCsv(t)) throw new Error('not a quote saved from Pricing (its first row should start Room, Cabinet, Name)');
    const r = quoteImpRows(t, priceSheet());
    ui.qImp = { name: file.name, text: t, ...r }; ui.priceView = 'quote'; renderPricing();
    const n = r.rows.filter(x => x.on).length;
    flash(n ? `${n} price${n === 1 ? '' : 's'} differ from ${file.name}: pick which to set` : `Every price matches ${file.name}`);
  }).catch(e => flash('Could not open that file: ' + e.message));
}
function quoteImpCard() {
  const I = ui.qImp; if (!I) return '';
  const diff = I.rows.filter(x => x.d == null || Math.abs(x.d) >= 0.01), same = I.rows.length - diff.length, on = I.rows.filter(x => x.on);
  const sum = on.reduce((a, x) => a + x.d, 0), sg = v => `${v < 0 ? '−' : '+'}${money(Math.abs(v))}`;
  const what = x => x.kind === 'cab' ? `${esc(x.label)} ${esc(x.name)}${x.was ? ` <span class="muted">(was ${esc(x.was)})</span>` : ''}` : esc(x.name);
  const why = x => x.kind === 'gone' ? 'Not on the job now' : x.kind === 'job' ? 'Job line or charge: follows the rest' : '';
  const row = x => { const i = I.rows.indexOf(x);
    return `<tr class="${x.on ? 'on' : ''}"><td>${x.set ? `<input type="checkbox" data-act="qimp-tog" data-id="${i}"${x.on ? ' checked' : ''} aria-label="Set this price">` : ''}</td><td class="muted">${esc(x.room)}</td><td>${what(x)}</td><td class="n">${money(x.file)}</td><td class="n">${x.now == null ? '' : money(x.now)}</td><td class="n">${x.d == null ? `<span class="muted">${why(x)}</span>` : `${sg(x.d)}${x.set ? '' : `<div class="prx-pct">${why(x)}</div>`}`}</td></tr>`; };
  const tot = I.fileTotal != null ? ` The quote's total was <b>${money(I.fileTotal)}</b>, today it is <b>${money(I.nowTotal)}</b>.` : '';
  return `<div class="psec box prx-qimp">${secHead('upload', `Saved quote: ${esc(I.name)}`, 'teal')}
    <div class="note">${diff.length ? `${diff.length} row${diff.length === 1 ? '' : 's'} differ from today's prices${same ? `, ${same} match` : ''}.` : 'Every row matches today\'s prices.'}${tot} Picked rows get the quote's price typed on this job (cabinet whole price, line price), the same as typing it in its box; clear the box to go back.</div>
    ${diff.length ? `<div class="prx-scroll"><table class="prx-t prx-qimp-t"><thead><tr><th></th><th>Room</th><th>Item</th><th class="n">In the quote</th><th class="n">Today</th><th class="n">Quote − today</th></tr></thead><tbody>${diff.map(row).join('')}</tbody></table></div>` : ''}
    <div class="row-actions">${on.length ? `<button class="btn primary" data-act="qimp-set">${icon('check')}Set ${on.length} price${on.length === 1 ? '' : 's'} (${sg(sum)} before charges)</button>` : ''}${diff.some(x => x.set) ? `<button class="btn sm" data-act="qimp-all">Pick all</button><button class="btn sm" data-act="qimp-none">Pick none</button>` : ''}<button class="btn sm" data-act="qimp-close">${icon('x')}Close</button></div></div>`;
}
function quoteImpAction(a, id) {
  const I = ui.qImp; if (!I) return;
  if (a === 'qimp-tog') { const x = I.rows[+id]; if (x && x.set) x.on = !x.on; }
  else if (a === 'qimp-all' || a === 'qimp-none') I.rows.forEach(x => { if (x.set && x.d != null && Math.abs(x.d) >= 0.01) x.on = a === 'qimp-all'; });
  else if (a === 'qimp-close') ui.qImp = null;
  else if (a === 'qimp-set') {
    const on = I.rows.filter(x => x.on && x.set); if (!on.length) return;
    mutate(() => { on.forEach(x => x.set()); });
    // Matched again on the job as it is now, so the card shows what is left.
    ui.qImp = { ...I, ...quoteImpRows(I.text, priceSheet()) };
    flash(`Set ${on.length} price${on.length === 1 ? '' : 's'} from ${I.name}. Total now ${money(ui.qImp.nowTotal)}`);
  }
  renderPricing();
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act^="qimp-"]'); if (!el) return;
  e.stopPropagation(); quoteImpAction(el.dataset.act, el.dataset.id);
}, true);
document.addEventListener('change', e => {
  const inp = e.target.closest('input[data-quote-open]'); if (!inp || !inp.files[0]) return;
  openQuoteFile(inp.files[0]); inp.value = '';
});
