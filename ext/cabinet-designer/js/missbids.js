// Mark a miss and Bid results (0.64.214, Ayden 2026-12-04).
//
// Mark a miss: "When you fix something in a job I drew, one click would log what changed and why. Those fixes would feed
// the misses log on their own." Every job keeps a picture of its rooms as they were (S.job.missBase): taken when the job
// is imported from Bid Reader or first opened, and again after each mark. The Mark a miss button (top bar) lists what
// changed since then (cabinets, panels, fillers, appliances, windows and doors added, removed, resized, moved or swapped,
// rooms and walls), asks why, and writes it to Files › Cabinet Designer › For Bid Reader › misses.json. Bid Reader reads
// that file before every read, so the next bid is checked against it (Bid Reader 0.54.0).
//
// Bid results: "Logging the final price and whether you got the job would let me tune pricing to what actually wins."
// Pricing › Quote has a Bid result card: sent, won, lost or no bid, the price sent (the app total unless typed), the price
// that won when you lost, and a note. Each job's result goes to For Bid Reader › bid-results.json with its price level,
// markup and cabinet feet, and the card adds them up across every job: win rate and cabinet $ per foot won vs lost, by
// price level, and how far over the winner the lost ones were. Bid Reader shows the same on the bid and its Ballpark.
'use strict';
const LEARN_DIR = 'For Bid Reader', MISS_FILE = 'misses.json', RESULT_FILE = 'bid-results.json';
const MISS_EPS = 1 / 16;
const MISS_REASONS = [['size', 'Wrong size'], ['missed', 'Missed an item'], ['extra', 'Extra item'], ['product', 'Wrong product'],
  ['spot', 'Window or appliance spot'], ['layout', 'Wrong wall or layout'], ['rule', 'Shop rule not followed'], ['other', 'Other']];
const RESULTS = [['', 'Not sent yet'], ['sent', 'Sent, waiting'], ['won', 'Won'], ['lost', 'Lost'], ['nobid', 'No bid']];

/* ---------- The rooms as they are, small ---------- */
// Automatic pieces (end panels that follow a cabinet) are left out: they come and go with the cabinet.
function missSnap(st = S) {
  const rooms = {};
  (st && st.rooms || []).forEach(r => {
    const walls = r.walls || [];
    const wn = id => { const i = walls.findIndex(w => w.id === id); return i < 0 ? '' : `${walls[i].island ? 'island' : 'wall'} ${i + 1}`; };
    const items = [];
    (r.cabinets || []).filter(c => !c.autoOf).forEach(c => items.push({ id: c.id, t: 'cab', name: c.name || c.cat || 'Cabinet', cat: c.cat || '', lib: c.libId || '',
      wall: wn(c.wall), off: r3(+c.off || 0), w: r3(+c.w || 0), h: r3(+c.h || 0), d: r3(+c.d || 0), elev: r3(+c.elev || 0) }));
    (r.fixtures || []).forEach(f => items.push({ id: f.id, t: 'fx', name: (typeof fixtName === 'function' ? fixtName(f) : f.name) || f.kind || 'Fixture', cat: f.kind || '',
      lib: f.lib || '', wall: wn(f.wall), off: r3(+f.off || 0), w: r3(+f.w || 0), h: r3(+f.h || 0), d: r3(+f.d || 0), elev: r3(+f.elev || 0) }));
    rooms[r.id] = { name: r.name || 'Room', walls: walls.map((w, i) => ({ id: w.id, n: i + 1, island: !!w.island, len: r3(Math.hypot((w.x2 || 0) - (w.x1 || 0), (w.y2 || 0) - (w.y1 || 0))) })), items };
  });
  return { at: new Date().toISOString(), rooms };
}
function missEnsureBase(why) {
  if (typeof markBadge === 'function') markBadge();
  if (!S || !S.job || S.job.missBase) return;
  S.job.missBase = { ...missSnap(), from: why || (S.job.bidDraw ? 'bid' : 'open') };
  try { save(); } catch (_) {}
}

/* ---------- What changed ---------- */
const mLen = v => typeof fmtLen === 'function' ? fmtLen(v) : `${v}"`;
const mSize = x => `${mLen(x.w)} x ${mLen(x.h)} x ${mLen(x.d)}`;
const mWhat = x => x.t === 'fx' ? (x.cat === 'window' ? 'window' : x.cat === 'door' || x.cat === 'opening' ? 'doorway' : 'appliance') : (/panel/i.test(x.name) ? 'panel' : /filler/i.test(x.name) ? 'filler' : 'cabinet');
function missDiff(base, now) {
  const out = [], B = (base && base.rooms) || {}, N = (now && now.rooms) || {};
  const push = (room, kind, x, text, before, after) => out.push({ key: `${room}|${kind}|${x ? x.id : ''}`, room, kind, what: x ? mWhat(x) : kind === 'wall' ? 'wall' : 'room', text, ...(before ? { before } : {}), ...(after ? { after } : {}) });
  for (const [rid, nr] of Object.entries(N)) {
    const br = B[rid];
    if (!br) { push(nr.name, 'room added', null, `Room added: ${nr.name} (${nr.items.length} items)`); continue; }
    const bm = new Map(br.items.map(x => [x.id, x]));
    br.walls.forEach(bw => { const nw = nr.walls.find(w => w.id === bw.id);
      if (!nw) push(nr.name, 'wall', null, `${bw.island ? 'Island' : 'Wall'} ${bw.n} removed (was ${mLen(bw.len)})`);
      else if (Math.abs(nw.len - bw.len) > MISS_EPS) push(nr.name, 'wall', null, `${bw.island ? 'Island' : 'Wall'} ${nw.n} length ${mLen(bw.len)} to ${mLen(nw.len)}`, { len: bw.len }, { len: nw.len }); });
    nr.walls.filter(w => !br.walls.some(b => b.id === w.id)).forEach(w => push(nr.name, 'wall', null, `${w.island ? 'Island' : 'Wall'} ${w.n} added (${mLen(w.len)})`, null, { len: w.len }));
    for (const x of nr.items) {
      const b = bm.get(x.id);
      if (!b) { push(nr.name, 'added', x, `Added ${x.name} ${mSize(x)}${x.wall ? ` on ${x.wall} at ${mLen(x.off)}` : ''}`, null, x); continue; }
      bm.delete(x.id);
      const bits = [];
      if (b.lib !== x.lib || b.name !== x.name) bits.push(`changed to ${x.name}`);
      const dims = [['w', 'wide'], ['h', 'tall'], ['d', 'deep']].filter(([k]) => Math.abs(b[k] - x[k]) > MISS_EPS);
      if (dims.length) bits.push(dims.map(([k, l]) => `${mLen(b[k])} to ${mLen(x[k])} ${l}`).join(', '));
      if (b.wall !== x.wall) bits.push(`moved from ${b.wall || 'no wall'} to ${x.wall || 'no wall'}`);
      else if (Math.abs(b.off - x.off) > MISS_EPS) bits.push(`moved along ${x.wall || 'the wall'} from ${mLen(b.off)} to ${mLen(x.off)}`);
      if (Math.abs(b.elev - x.elev) > MISS_EPS) bits.push(`${x.elev > b.elev ? 'raised' : 'lowered'} ${mLen(b.elev)} to ${mLen(x.elev)} off the floor`);
      if (!bits.length) continue;
      const kind = b.lib !== x.lib || b.name !== x.name ? 'product' : dims.length ? 'size' : 'moved';
      push(nr.name, kind, x, `${b.name}${b.wall ? ` (${b.wall})` : ''}: ${bits.join('; ')}`, b, x);
    }
    for (const b of bm.values()) push(nr.name, 'removed', b, `Removed ${b.name} ${mSize(b)}${b.wall ? ` from ${b.wall} at ${mLen(b.off)}` : ''}`, b, null);
  }
  for (const [rid, br] of Object.entries(B)) if (!N[rid]) push(br.name, 'room removed', null, `Room removed: ${br.name} (${br.items.length} items)`);
  return out;
}
// The reason a change most likely is, to start the pick on.
function missGuessReason(list) {
  const k = {}; list.forEach(c => { const r = c.what === 'window' || c.what === 'appliance' || c.what === 'doorway' ? 'spot' : c.kind === 'added' ? 'missed' : c.kind === 'removed' ? 'extra' : c.kind === 'product' ? 'product' : c.kind === 'size' ? 'size' : 'layout'; k[r] = (k[r] || 0) + 1; });
  return Object.entries(k).sort((a, b) => b[1] - a[1])[0]?.[0] || 'other';
}

/* ---------- Shop files (Files › Cabinet Designer › For Bid Reader) ---------- */
async function learnRead(name) {
  if (!inHub()) return [];
  try { const t = await cdFiles.read(`${LEARN_DIR}/${name}`); const v = JSON.parse(t); return Array.isArray(v) ? v : []; } catch (_) { return []; }
}
async function learnWrite(name, list) {
  if (!inHub()) return false;
  await cdFiles.mkdir(LEARN_DIR).catch(() => {});
  await hubSaveOver(new File([JSON.stringify(list, null, 1)], name, { type: 'application/json' }), LEARN_DIR, cdFiles);
  return true;
}

/* ---------- Mark a miss ----------
   0.64.486: the button now boxes what is wrong on the drawing and takes a comment (js/marks.js). What changed since the
   job came in (missDiff) is offered with each mark, ticked for what is in the box. */

/* ---------- Bid result (Pricing › Quote) ---------- */
const bresKey = () => { if (!S.job.uid) S.job.uid = uid('job'); return S.job.uid; };
// The numbers a result is judged by: price, cabinets' feet and $ per foot (tops left out, they are priced apart).
function bresFacts(ps, q) {
  const r = S.job.bidResult || {}, price = +r.price > 0 ? +r.price : q.total;
  const ft = (q.perFt || []).reduce((a, t) => a + (t.ft || 0), 0), cabs = (q.perFt || []).reduce((a, t) => a + (t.n || 0), 0);
  const noTops = Math.max(0, price - (q.topsTotal || 0));
  return { price, appTotal: q.total, tops: q.topsTotal || 0, ft: Math.round(ft * 100) / 100, cabs, perFt: ft ? noTops / ft : 0, level: ps && ps.name || '', markup: +(ps && ps.markup) || 0 };
}
let bresAll = null, bresAt = 0, bresBusy = false;
async function bresLoad(force) {
  if (bresBusy || (!force && bresAll && Date.now() - bresAt < 60000)) return;
  bresBusy = true;
  try { bresAll = await learnRead(RESULT_FILE); bresAt = Date.now(); } finally { bresBusy = false; }
  if (ui.tab === 'pricing' && typeof render === 'function') render();
}
let bresTimer = null;
function bresSaveSoon(ps, q) {
  const job = S.job, r = job.bidResult || {}, key = bresKey(), f = bresFacts(ps, q);
  const entry = r.result ? { key, job: job.name || '', customer: job.customer || '', ...(job.bidId ? { bidId: job.bidId, bidName: job.bidName || '' } : {}), result: r.result,
    price: Math.round(f.price * 100) / 100, typed: +r.price > 0, appTotal: Math.round(f.appTotal * 100) / 100, tops: Math.round(f.tops * 100) / 100,
    winner: +r.winner > 0 ? +r.winner : null, lostTo: r.lostTo || '', note: r.note || '', level: f.level, markup: f.markup, ft: f.ft, cabs: f.cabs,
    perFt: Math.round(f.perFt * 100) / 100, rooms: (S.rooms || []).length, at: r.at || new Date().toISOString(), updated: new Date().toISOString() } : null;
  if (bresAll) { bresAll = bresAll.filter(x => x.key !== key); if (entry) bresAll.push(entry); }
  clearTimeout(bresTimer);
  bresTimer = setTimeout(async () => {
    if (!inHub()) return;
    try { const all = (await learnRead(RESULT_FILE)).filter(x => x.key !== key); if (entry) all.push(entry); await learnWrite(RESULT_FILE, all); bresAll = all; bresAt = Date.now(); }
    catch (e) { flash('Could not save the bid result to Files: ' + (e.message || e)); }
  }, 600);
}
// Win rate and $ per foot, won vs lost, overall and by price level.
function bresStats(list) {
  const done = (list || []).filter(x => x.result === 'won' || x.result === 'lost');
  const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
  const one = arr => { const won = arr.filter(x => x.result === 'won'), lost = arr.filter(x => x.result === 'lost'), over = lost.filter(x => +x.winner > 0 && x.price > 0);
    return { n: arr.length, won: won.length, lost: lost.length, rate: arr.length ? won.length / arr.length : 0,
      wonFt: avg(won.filter(x => x.perFt > 0).map(x => x.perFt)), lostFt: avg(lost.filter(x => x.perFt > 0).map(x => x.perFt)),
      over: over.length ? avg(over.map(x => (x.price - x.winner) / x.winner)) : null, overN: over.length }; };
  const levels = [...new Set(done.map(x => x.level || 'No level'))].sort();
  return { all: one(done), levels: levels.map(l => ({ level: l, ...one(done.filter(x => (x.level || 'No level') === l)) })), sent: (list || []).filter(x => x.result === 'sent').length };
}
function bidResultCard(ps, q) {
  bresLoad();
  const r = S.job.bidResult || {}, f = bresFacts(ps, q), st = bresStats(bresAll || []);
  const pct = v => `${Math.round(v * 100)}%`, ftm = v => v ? `${money(v)}/ft` : '–';
  const res = RESULTS.map(([k, l]) => `<button aria-pressed="${(r.result || '') === k}" data-act="bres-set" data-id="${k}">${l}</button>`).join('');
  const fld = (k, label, ph, type = 'number') => `<label class="br-fld"><span>${label}</span><input type="${type}" data-bres="${k}" value="${esc(r[k] ?? '')}" placeholder="${esc(ph)}"${type === 'number' ? ' min="0" step="0.01"' : ''}></label>`;
  const row = (s, name) => `<tr><td>${esc(name)}</td><td class="n">${s.n}</td><td class="n">${s.won}</td><td class="n">${s.n ? pct(s.rate) : '–'}</td><td class="n">${ftm(s.wonFt)}</td><td class="n">${ftm(s.lostFt)}</td><td class="n">${s.over == null ? '–' : `${s.over >= 0 ? '+' : ''}${pct(s.over)} (${s.overN})`}</td></tr>`;
  const hint = st.all.won && f.perFt ? `<div class="note">This job is ${money(f.perFt)}/ft of cabinets. Won bids averaged ${money(st.all.wonFt)}/ft${st.all.lostFt ? `, lost ones ${money(st.all.lostFt)}/ft` : ''}.${st.all.over != null ? ` Lost bids were ${pct(Math.abs(st.all.over))} ${st.all.over >= 0 ? 'over' : 'under'} the price that won, on average.` : ''}</div>` : '';
  return `<div class="psec box bres" id="bres-card">${secHead('tag', 'Bid result', 'teal')}
    <div class="note">Log what you sent and whether you got it. Every job's result adds up below, so you can see which prices win.</div>
    <div class="seg bres-seg">${res}</div>
    ${r.result ? `<div class="bres-f">${fld('price', 'Price sent', `${money(q.total)} (app total)`)}${r.result === 'lost' ? fld('winner', 'Price that won (if you know it)', 'Their price') + fld('lostTo', 'Lost to', 'Who got it', 'text') : ''}${fld('note', 'Note', 'Why it went that way', 'text')}</div>
      <div class="note">${money(f.price)} sent${+r.price > 0 && Math.abs(+r.price - q.total) >= 0.5 ? ` (app total ${money(q.total)}, ${+r.price > q.total ? '+' : ''}${money(+r.price - q.total)})` : ''} · ${esc(f.level || 'no price level')}${f.markup ? `, ${f.markup}% markup` : ''} · ${f.cabs} cabinets, ${Math.round(f.ft * 10) / 10} ft · ${f.perFt ? `${money(f.perFt)}/ft of cabinets` : ''}${f.tops ? ` (countertops ${money(f.tops)} left out)` : ''}</div>` : ''}
    ${st.all.n ? `<div class="bres-what"><b>What wins</b> <span class="muted">${st.all.n} bid${st.all.n === 1 ? '' : 's'} decided${st.sent ? `, ${st.sent} waiting` : ''}</span>
      <div class="tscroll"><table class="t bres-t"><thead><tr><th>Price level</th><th class="r">Decided</th><th class="r">Won</th><th class="r">Win rate</th><th class="r">Won, cabinets $/ft</th><th class="r">Lost, cabinets $/ft</th><th class="r">Lost: over the winner</th></tr></thead>
      <tbody>${st.levels.map(s => row(s, s.level)).join('')}</tbody>${st.levels.length > 1 ? `<tfoot>${row(st.all, 'All')}</tfoot>` : ''}</table></div>${hint}</div>`
    : `<div class="note">${bresAll ? 'No won or lost bids logged yet. Results from every job add up here.' : inHub() ? 'Reading the results…' : 'Results add up across jobs in the Extension Hub.'}</div>`}</div>`;
}
function bresUpdate(patch) {
  const ps = priceSheet(), q = priceJob(ps);
  const r = { ...(S.job.bidResult || {}), ...patch };
  if (patch.result !== undefined && patch.result !== (S.job.bidResult || {}).result) r.at = new Date().toISOString();
  if (!r.result) delete S.job.bidResult; else S.job.bidResult = r;
  save(); bresSaveSoon(ps, q);
  if (patch.result !== undefined) render();
}

/* ---------- Wiring ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-act="bres-set"]');
  if (b) { bresUpdate({ result: b.dataset.id }); e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset && t.dataset.bres) { const k = t.dataset.bres; e.stopImmediatePropagation(); bresUpdate({ [k]: t.type === 'number' ? (t.value === '' ? '' : +t.value) : t.value.trim() }); }
}, true);
document.addEventListener('input', e => {
  if (e.target.dataset && e.target.dataset.bres) e.stopImmediatePropagation();
}, true);
