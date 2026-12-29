/* ---------- Shop settings: the shop's own defaults, in one place ----------
   0.64.213 (Ayden 2026-12-04: "Shop settings page in CD. One place for your defaults (heights, toe, reveals, 3" off the
   ceiling, slab drawer, LED drop), so the rules live in the program instead of text files").
   Kept for the shop, outside any job (Hub storage, like the shop library), so every job and every bid uses them:
   - Heights and depths: what a bid row with no size comes in as, and what a new cabinet in the Designer starts at.
   - Toe kick and front reveals: a new job (drawn or from a bid) starts with them. A job keeps its own afterwards
     (Settings › Construction); "Put these in the open job" copies them in.
   - Off the ceiling: every room that has no gap of its own (Room tab › Ceiling), and uppers from a bid with no height.
   - Slab top drawer (build.js slabTopDrawer) and the LED drop on upper end panels (layout.js panelZ0) for every job.
   - The job checks' limits (helper.js): the countertop-to-upper clearance and the widest gap in a run that is flagged.
   The price book (pricebook.js) carries them as "shop", and Bid Reader puts them in front of the reader, so a bid is read
   with the same numbers. */
'use strict';
const SHOP_SET_KEY = 'shopSettings';
const RULE_ONOFF = [{ v: 'on', l: 'On' }, { v: 'off', l: 'Off' }];
/* 0.64.380 (Ayden 2026-12-13: "we need rules for categorys of products, like we can make wall cabinet rules and hood rules and
   base cabinet rules and floating shelf rules and all of this to remove some of the hidden rules"): this page is the
   Product rules, one card per kind of product. A row with rule: true is a switch the shop sets and any job can change
   (S.job.rules, ruleOn below); a row with lay: the job's own switch (S.job.layout); panelFit: the job's end panel fit. */
const SHOP_SET_FIELDS = [
  { g: 'Base cabinets', note: 'A bid row that gives no size comes in at these, and a new cabinet starts at them. New jobs take the toe kick; a job keeps its own (Settings › Construction).' },
  { k: 'baseH', label: 'Height (box, no top)', type: 'len', def: 34.5 },
  { k: 'baseD', label: 'Depth', type: 'len', def: 24 },
  { k: 'toeKickHeight', label: 'Toe kick height', type: 'len', def: 4, job: true },
  { k: 'toeKickSetback', label: 'Toe kick setback', type: 'len', def: 3, job: true },
  { k: 'toeSkin', label: 'Toe skin', type: 'select', def: 'on', job: true, options: [{ v: 'on', l: 'Add automatically (3/4, finish material)' }, { v: 'off', l: 'Leave off' }] },
  { g: 'Wall cabinets' },
  { k: 'wallH', label: 'Height', type: 'len', def: 30 },
  { k: 'wallD', label: 'Depth', type: 'len', def: 12 },
  { k: 'wallElev', label: 'Bottom, up from the floor', type: 'len', def: 54 },
  { k: 'upperMin', label: 'At least this far over the countertop (job check)', type: 'len', def: 15 },
  { k: 'ledDrop', label: 'End panels drop below the box when the job has LED strips (0 = never)', type: 'len', def: 1 },
  { g: 'Tall cabinets' },
  { k: 'tallH', label: 'Height', type: 'len', def: 84 },
  { k: 'tallD', label: 'Depth', type: 'len', def: 24 },
  { g: 'Islands' },
  { k: 'islBackOver', label: 'End panels run back over the island\'s back panel', type: 'select', def: 'on', rule: true, options: RULE_ONOFF },
  { g: 'Hoods' },
  // 0.64.472 (hoodstd.js): one hood made the standard; new hoods start on it, a style change keeps the build.
  { k: 'hoodStd', label: 'New hoods and style changes take the hood standard (how a hood is built)', type: 'select', def: 'on', rule: true, options: RULE_ONOFF },
  { hoodStd: true },
  { k: 'hoodBottom', label: 'Hood bottom cut from the finish and finished', type: 'select', def: 'on', rule: true, options: RULE_ONOFF },
  { g: 'End panels' },
  { lay: 'autoPanels', label: 'Automatic end panels on ends that show (this job)' },
  { panelFit: 'frontOverhang', label: 'Stand out past the cabinet (depth plus this, to line up with the doors)' },
  { g: 'Fillers' },
  { lay: 'autoFillers', label: 'Automatic fillers (this job)' },
  { k: 'fillerFlush', label: 'Fillers placed beside a cabinet come out flush with its doors', type: 'select', def: 'on', rule: true, options: RULE_ONOFF },
  // 0.64.431 (Ayden 2026-12-15: "always have like 1.5\" overhang ... unless it runs into a wall"): one overhang for every
  // top, automatic or placed (build.js topOver), in place of each top style's own front and end overhang.
  { g: 'Countertops', note: 'Past the cabinet box at the front, and past the end (or its end panel) at an open end. Ends against a wall, a tall cabinet or an appliance get none. A top you set by hand keeps what you set.' },
  { k: 'topOver', label: 'Overhang past the cabinets, front and open ends', type: 'len', def: 1.5, jobLen: true },
  // 0.64.484 (Ayden 2026-12-16: "crown needs cmold"): every crown run stands on Cmold, built as an L like a filler (build.js).
  { g: 'Molding', note: 'Cmold is built like a filler: an L, the face board flush with the doors and a 3" return lying on the cabinet top.' },
  { k: 'crownCmold', label: 'Crown stands on Cmold (the job\'s Cmold goes under every crown run, cabinet or drawn)', type: 'select', def: 'on', rule: true, options: RULE_ONOFF },
  { k: 'crownUp', label: 'Crown bottom, up from the bottom of the Cmold', type: 'len', def: 0.5, jobLen: true },
  { g: 'Floating shelves', note: 'No rules yet.' },
  // 0.64.555 (Ayden 2026-12-18: walk-through doors "need to be slightly off the floor to not scratch or drag probably 1""):
  // roomdoors.js cabLeafSpan.
  { g: 'Walk-through doors', note: 'Cabinet doors on a doorway (Door style Cabinet doors). Hung out in front of the wall, they top out with the fronts of the cabinet beside them and its crown runs across.' },
  { k: 'wtFloor', label: 'Off the floor (so they do not drag)', type: 'len', def: 1, jobLen: true },
  { g: 'Doors and drawer fronts', note: 'New jobs start with these too.' },
  { k: 'frontGap', label: 'Gap between fronts', type: 'len', def: 0.125, job: true },
  { k: 'frontSideReveal', label: 'Front side reveal', type: 'len', def: 0.0625, job: true },
  { k: 'frontTopReveal', label: 'Front top reveal', type: 'len', def: 0.125, job: true },
  { k: 'frontBottomReveal', label: 'Front bottom reveal', type: 'len', def: 0.125, job: true },
  { k: 'doorOff', label: 'Gap behind fronts (door off the cabinet)', type: 'len', def: 0.125, job: true },
  // 0.64.483 (Ayden 2026-12-16: top drawer fronts that are not slab keep the regular drawer front's stiles but get smaller
  // rails, about 1 1/2"): build.js topDrawerRail / frontKind 'drawer-bank'.
  { k: 'topDrwRail', label: 'Top drawer front (framed styles): top and bottom rails. Stiles stay the style\'s (0 = the style\'s rails)', type: 'len', def: 1.5, jobLen: true },
  // Ayden 2026-12-16: "the top drawers on dwr banks get reduced shaker, the only thing that wont is cabinets where its not the
  // top dwr front or on single or double dwr cabs".
  { k: 'topDrwBank', label: 'Top drawer front rails: on drawers over doors, and on drawer banks of at least this many drawers stacked', type: 'num', def: 3, jobLen: true },
  // 0.64.280: glass and other inserts in door openings, bought per sq ft of the opening (Panel swap / door style Panel).
  { g: 'Glass and inserts', note: 'What goes in a see-through door opening, your cost per sq ft of the opening, and the border left round a slab you cut through. These starting numbers are guesses: put in what you pay.' },
  ...Object.entries(INLAYS).map(([k, o]) => ({ k: 'inlay_' + k, label: o.l + ', per sq ft', type: 'num', def: o.rate })),
  { k: 'cutShapeEach', label: 'Each shaped opening (arch, circle, your own shape), cutting charge', type: 'num', def: 15 },
  { k: 'cutBorder', label: 'Slab cut through for glass: border width left round the opening', type: 'len', def: 2.5 },
  { g: 'Rooms' },
  { k: 'ceilGap', label: 'Cabinets off the ceiling (rooms with no gap of their own, Room tab › Ceiling)', type: 'len', def: 3 },
  { g: 'Job checks', note: 'What the checks when a job opens (and the Helper tab) look for.' },
  { k: 'runGapMax', label: 'Gaps in a run: flag open gaps from 1/2" up to', type: 'len', def: 6 },
];
const SHOP_SET_DEF = Object.fromEntries(SHOP_SET_FIELDS.filter(f => f.k).map(f => [f.k, f.def]));
let shopSetVals = null;
// The shop's settings, defaults filled in.
function shopSet() { return { ...SHOP_SET_DEF, ...(shopSetVals || {}) }; }
// A product rule switch: the job's own pick (S.job.rules, Settings › Product rules) or else the shop's. st: a job being opened.
function ruleOn(k, st) { const j = (((st || S || {}).job || {}).rules || {})[k]; return (j === 'on' || j === 'off' ? j : shopVal(k)) !== 'off'; }
function shopVal(k) { const v = (shopSetVals || {})[k]; return v === undefined || v === '' || v === null ? SHOP_SET_DEF[k] : v; }
async function shopSetLoad() {
  let v = null;
  try { v = typeof inHub === 'function' && inHub() ? await Hub.storage.get(SHOP_SET_KEY) : JSON.parse(localStorage.getItem(KEY + '.' + SHOP_SET_KEY) || 'null'); } catch (_) {}
  if (v && v.value !== undefined && !v.vals) v = v.value;
  if (!(v && typeof v === 'object') && typeof inHub === 'function' && inHub()) { try { v = JSON.parse(localStorage.getItem(KEY + '.' + SHOP_SET_KEY) || 'null'); } catch (_) {} }
  shopSetVals = v && v.vals && typeof v.vals === 'object' ? clean(v.vals) : {};
  function clean(o) { const r = {}; Object.keys(SHOP_SET_DEF).forEach(k => { if (o[k] !== undefined && o[k] !== '') r[k] = o[k]; }); return r; }
}
function shopSetSave() {
  const v = { vals: shopSetVals || {}, at: new Date().toISOString() };
  try { localStorage.setItem(KEY + '.' + SHOP_SET_KEY, JSON.stringify(v)); } catch (_) {}
  if (typeof inHub === 'function' && inHub()) return Hub.storage.set(SHOP_SET_KEY, v).catch(() => flash('Could not save the shop settings.'));
  return Promise.resolve();
}
// A box on the page changed (forms.js sends 'shopset' fields here: they are the shop's, not the job's, so no undo).
function shopSetField(k, v) {
  if (!(k in SHOP_SET_DEF)) return;
  shopSetVals = shopSetVals || {};
  const f = SHOP_SET_FIELDS.find(x => x.k === k);
  if (v === '' || v === null || v === undefined || ((f.type === 'len' || f.type === 'num') && !(+v >= 0))) delete shopSetVals[k];
  else shopSetVals[k] = f.type === 'len' || f.type === 'num' ? +v : v;
  // One gap between fronts: half of it at each cabinet edge (like the job's gap box).
  if (k === 'frontGap' && +v >= 0) shopSetVals.frontSideReveal = +v / 2;
  shopSetSave();
  if (typeof shopSetAfter === 'function') shopSetAfter(k);
}
// What changes right away in the open job: the ceiling line, the slab top drawer and the LED drop are drawn from here.
function shopSetAfter(k) {
  if (['ceilGap', 'ledDrop', 'upperMin', 'runGapMax', 'islBackOver', 'hoodBottom', 'fillerFlush', 'topOver', 'crownCmold', 'crownUp', 'topDrwRail', 'topDrwBank', 'wtFloor'].includes(k)) {
    if (typeof helpMemoClear === 'function') helpMemoClear();
    if (typeof mutate === 'function') { mutate(() => {}); return; }
  }
  render();
}
// The construction values a new job starts with.
function shopJobParams() {
  const o = {}; SHOP_SET_FIELDS.filter(f => f.job).forEach(f => { o[f.k] = shopVal(f.k); }); return o;
}
// The shop's values put in the open job (one Undo takes it back): construction values, and rooms with their own ceiling gap
// come back to the shop's.
function shopSetToJob() {
  const P = shopJobParams(), diff = Object.keys(P).filter(k => S.job.params[k] !== P[k]);
  const rooms = (S.rooms || []).filter(r => r.ceiling && r.ceiling.gap !== undefined && r.ceiling.gap !== '' && +r.ceiling.gap !== +shopVal('ceilGap'));
  if (!diff.length && !rooms.length) { flash('This job already uses the shop settings.'); return; }
  mutate(() => { diff.forEach(k => { S.job.params[k] = P[k]; }); rooms.forEach(r => { delete r.ceiling.gap; }); });
  flash(`Shop settings put in ${S.job.name || 'this job'}: ${[...diff.map(k => SHOP_SET_FIELDS.find(f => f.k === k).label.toLowerCase()), ...(rooms.length ? [`ceiling gap in ${rooms.length} room${rooms.length > 1 ? 's' : ''}`] : [])].join(', ')}. Undo takes it back.`);
}
function shopSetReset() { shopSetVals = {}; shopSetSave(); if (typeof helpMemoClear === 'function') helpMemoClear(); mutate(() => {}); flash('Shop settings back to the defaults the program came with.'); }

// Does the job have LED strips anywhere (the LED drop on upper end panels follows it)?
function jobHasLed(st) {
  const s = st || S; return !!(s && Array.isArray(s.rooms) && s.rooms.some(r => (r.lights || []).some(l => l && l.kind === 'strip')));
}
// 0.64.734 (Ayden 2026-12-28, Covered Bridge kitchen upper #123: "the left panel is taller", "and no led strips"): the
// drop was the job's, so every upper of a job with one LED strip anywhere (Covered Bridge: two pantry uppers) had its end
// panels hang 1" below the box. It is the cabinet's own now: an upper drops its end panels only when it has an LED strip
// under it (Lights tab, where Under). ONE place both the panels and, later, the doors read it from.
function cabHasLedUnder(c) {
  if (!c || !c.id || !S || !Array.isArray(S.rooms)) return false;
  return S.rooms.some(r => (r.lights || []).some(l => l && l.kind === 'strip' && l.cab === c.id && (l.where || 'under') === 'under'));
}
// How far this upper's end panels and doors drop below its box: the shop's LED drop when it has an LED strip under it,
// else 0. 0.64.739: never down into a cabinet standing right under it (its top closer than the drop, and its front out
// at the box's front, where the doors hang): only to its top. A back panel on the wall under it (Covered Bridge pantry
// #507, counter to uppers) is behind the doors and doesn't count.
function upperPanelDrop(c) {
  const d = +shopVal('ledDrop') || 0; if (!(d > 0) || !c || c.cat !== 'Wall' || !cabHasLedUnder(c)) return 0;
  const e = +c.elev || 0, sd = k => +k.side || 1, front = (+c.outset || 0) + c.d;
  const under = (S.cabinets || []).filter(k => k !== c && !k.autoOf && k.wall === c.wall && sd(k) === sd(c) && k.off < c.off + c.w - 0.05 && c.off < k.off + k.w - 0.05 && (+k.outset || 0) + k.d > front - 0.5)
    .map(k => (+k.elev || 0) + k.h).filter(t => t <= e + 0.01 && t > e - d);
  return under.length ? Math.max(0, r3(e - Math.max(...under))) : d;
}

/* ----- The page (Settings › Shop) ----- */
function shopSetHtml() {
  const v = shopSet(), changed = Object.keys(shopSetVals || {}).length;
  const groups = []; let cur = null;
  SHOP_SET_FIELDS.forEach(f => { if (f.g) { cur = { ...f, rows: [] }; groups.push(cur); } else cur.rows.push(f); });
  const jp = S.job.params || {}, P = shopJobParams(), off = Object.keys(P).filter(k => jp[k] !== P[k]);
  const pf = typeof panelStyle === 'function' ? panelStyle((S.job.defaults || {}).panelStyle) : null;
  const row = f => {
    if (f.hoodStd) return typeof hoodStdRulesRow === 'function' ? hoodStdRulesRow() : '';
    if (f.lay) return `<tr><td>${esc(f.label)}</td><td>${ctl('layout', f.lay, !!lay()[f.lay], 'bool', { label: f.label })}</td><td class="note">Saved in this job</td></tr>`;
    if (f.panelFit) return pf ? `<tr><td>${esc(f.label)}</td><td>${ctl('panel:' + pf.id, f.panelFit, pf[f.panelFit], 'len', { label: f.label })}</td><td class="note">The job's panel fit, ${esc(pf.name)} (Libraries › Applied panels)</td></tr>` : '';
    // A number the shop sets and a job can set its own (blank = the shop's).
    if (f.jobLen) { const jv = (S.job.rules || {})[f.k];
      return `<tr><td>${esc(f.label)}</td><td>${ctl('shopset', f.k, v[f.k], f.type, { label: f.label + ', shop' })}</td>
      <td>${ctl('jrules', f.k, jv === undefined || jv === '' ? '' : jv, f.type, { label: f.label + ', this job', blank: true, ph: 'This job: same as the shop' })}</td></tr>`; }
    if (f.rule) { const jv = ((S.job.rules || {})[f.k]) || '', sv = v[f.k];
      return `<tr><td>${esc(f.label)}</td><td>${ctl('shopset', f.k, sv, 'select', { options: f.options, label: f.label + ', shop' })}</td>
      <td>${ctl('jrules', f.k, jv, 'select', { options: [{ v: '', l: `This job: same as the shop` }, { v: 'on', l: 'This job: on' }, { v: 'off', l: 'This job: off' }], label: f.label + ', this job' })}</td></tr>`; }
    const isDef = (shopSetVals || {})[f.k] === undefined, dv = f.type === 'len' ? fmtLen(f.def) : ((f.options || []).find(o => o.v === f.def) || {}).l || f.def;
    const jobV = f.job && jp[f.k] !== undefined && jp[f.k] !== v[f.k] ? `<span class="note ss-job">This job: ${esc(f.type === 'len' ? fmtLen(jp[f.k]) : ((f.options || []).find(o => o.v === jp[f.k]) || {}).l || jp[f.k])}</span>` : '';
    return `<tr><td>${esc(f.label)}</td><td>${f.type === 'select' ? ctl('shopset', f.k, v[f.k], 'select', { options: f.options, label: f.label }) : ctl('shopset', f.k, v[f.k], f.type, { label: f.label })}</td>
      <td class="note">${isDef ? '' : 'Default ' + esc(dv)}${jobV}</td></tr>`;
  };
  return `<div class="card shopset"><div class="cardhead"><h3>${icon('sliders')}Product rules</h3><span class="note">What each kind of product does, by default for every job and bid (Bid Reader reads them too). Rules with a This job box can be changed for the open job.</span></div>
    <div class="cardbody">
    <table class="t ss-t"><tbody>${groups.map(g => `<tr class="ss-gr"><td colspan="3"><b>${esc(g.g)}</b>${g.note ? `<span class="note">${esc(g.note)}</span>` : ''}</td></tr>${g.rows.map(row).join('')}`).join('')}</tbody></table>
    <div class="row-actions"><button class="btn sm primary" data-act="shopset-job"${off.length ? '' : ' disabled'} title="Copy the toe kick and front values into the open job (Undo takes it back)">${off.length ? `Put these in the open job (${off.length} differ${off.length === 1 ? 's' : ''})` : 'The open job uses these'}</button>
      ${changed ? '<button class="btn sm" data-act="shopset-reset">Back to the program\'s defaults</button>' : ''}</div></div></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act="shopset-job"],[data-act="shopset-reset"]'); if (!b) return;
  e.stopPropagation();
  if (b.dataset.act === 'shopset-job') shopSetToJob(); else shopSetReset();
}, true);
