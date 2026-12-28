/* ---------- What-if options on the quote (Ayden 2026-11-19) ----------
   An option is one change to the whole job, like "Drawer boxes in 3/4 melamine": a Settings pick (drawer materials,
   cabinet materials, door template, slides...) set for every room and cabinet. The job is priced again with that one
   change, and the quote shows what the total would go to and the difference.
   The change is only tried, never kept: every pick it touches is put back exactly as it was before anything is drawn,
   so the job's own price, parts and CNC files stay the same. Saved on the job as S.job.whatIf = [{ id, name, k, v }]. */

// Which Settings picks an option can change, in the order the list shows them.
const WI_KEYS = ['drawerMatT', 'cabMatT', 'doorT', 'finish', 'slide', 'hinge', 'pull', 'countertop', 'molding', 'panelDoor', 'faceFrame'];
// 0.59.13 (Ayden 2026-11-19): drawer fronts only, doors stay. These change the door templates' drawer front styles, not a Settings pick.
// 0.64.371 (Ayden 2026-12-12: "what if current door styles specifically and doors and drawer fronts separate"): the styles listed
// are the job's own: the door library the job uses (Settings › Doors and fronts), plus every style the job already has on a front,
// the ones in use first. Doors, drawer fronts and the top drawer front each have their own option, so one can change alone.
function wiStyles() {
  const used = typeof doorUsedIds === 'function' ? doorUsedIds() : new Set(), lib = typeof jobDoorLib === 'function' ? jobDoorLib() : '';
  const inLib = lib && lib !== (typeof DOOR_MAIN_LIB !== 'undefined' ? DOOR_MAIN_LIB : '') && S.doorStyles.some(x => doorLibOf(x) === lib);
  const swapTo = new Set(Object.values(S.job.doorSwap || {}));
  const pool = inLib ? S.doorStyles.filter(x => doorLibOf(x) === lib || swapTo.has(x.id)) : typeof doorPickList === 'function' ? doorPickList(S.doorStyles, [...swapTo]) : S.doorStyles;
  const showing = x => swapTo.has(x.id) || (used.has(x.id) && !(S.job.doorSwap || {})[x.id]);
  return pool.filter(x => !/^mini-/.test(x.id)).sort((a, b) => (showing(a) ? 0 : 1) - (showing(b) ? 0 : 1) || (a.type === 'slab' ? 0 : 1) - (b.type === 'slab' ? 0 : 1) || String(a.name).localeCompare(String(b.name)))
    .map(d => ({ v: d.id, l: d.name + (showing(d) ? ' (in this job)' : '') }));
}
// The countertop styles on the job's priced tops, in every room, plus Every countertop.
function wiTopStyles() {
  const seen = new Map();
  (S.rooms || []).forEach(r => { try { withRoom(r, () => countertopRuns().filter(t => t.on && t.priced && t.tpl).forEach(t => seen.set(t.tpl.id, t.tpl.name))); } catch (_) {} });
  return [...[...seen].map(([v, l]) => ({ v, l })), { v: '*', l: 'Every countertop' }];
}
const WI_FRONTS = [
  { k: 'dtDoor', label: 'Doors (drawer fronts stay)', list: wiStyles },
  { k: 'dtAll', label: 'Doors and drawer fronts', list: wiStyles },
  { k: 'dtDrawer', label: 'Drawer fronts (doors stay)', list: wiStyles },
  { k: 'dtDrawerTop', label: 'Top drawer front only', list: wiStyles },
  // 0.64.372: take a countertop out of the price (one style, or every top). Lists the styles the job's priced tops use.
  { k: 'topOff', label: 'Remove a countertop', list: wiTopStyles },
  // 0.59.14: a different installer for the whole job (every room's own pick set aside while it is tried).
  { k: 'installer', label: 'Installer', list: () => [...INSTALLERS.map(i => ({ v: i.id, l: i.name + (+i.pct > 0 ? ` (${i.pct}% of job)` : '') })), { v: 'none', l: 'No installer' }] },
];
/* 0.64.389 (Ayden 2026-12-14: "for the what ifs i want a section to swap specific materials in a template, for example,
   swapping the bottoms of the drawer box only and not the sides"): one kind of part from a material template (drawer box
   bottoms, drawer box sides, cabinet backs, shelves, the cabinet box) cut from another material, in every template the
   job uses or in one of them. The option keeps which part (o.part, PART_MATS in core.js), which template (o.tpl, '' =
   every one) and the material (o.v). wiTry sets partTry, the top layer of cabMatTOf / cabDrawerMatT, while it prices. */
WI_FRONTS.push({ k: 'partMat', label: 'Part material', list: () => wiPartMats() });
const wiPartOf = o => PART_MATS.find(x => x.of + '.' + x.k === o.part) || PART_MATS.find(x => x.k === 'bottom');
// The templates the job builds with for that kind of part (cabinet or drawer box), in every room, minis left out.
function wiPartTpls(of) {
  const ids = new Set(), key = of === 'dbx' ? 'drawerMatT' : 'cabMatT';
  (S.rooms || []).forEach(r => { try { withRoom(r, () => { ids.add(roomSet(key, r)); (S.cabinets || []).forEach(c => { if (!/^mini-/.test(c.libId || '')) ids.add(cabSet(c, key)); }); }); } catch (_) {} });
  const list = of === 'dbx' ? S.matTemplates.drawer : S.matTemplates.cabinet;
  return list.filter(t => ids.has(t.id) && !/^mini-/.test(t.id));
}
// What that part is cut from now: the first template's (with Bottom matches the box) for the list's "(now)" mark.
function wiPartNow(o) {
  const P = wiPartOf(o), ts = wiPartTpls(P.of).filter(t => !o.tpl || t.id === o.tpl), was = partTry;
  try { partTry = null; return new Set(ts.map(t => (P.of === 'dbx' ? (t.botFit && P.k === 'bottom' ? dbxBotFit(S, mat(t.sides), t.bottom, true) : t[P.k]) : t[P.k]))); } finally { partTry = was; }
}
// Sheet goods and solid stock a part can be cut from (no countertops, no bought door stock), thinner first.
function wiPartMats(o) {
  const now = o ? wiPartNow(o) : new Set();
  return (S.materials || []).filter(m => (m.kind || 'sheet') !== 'top' && !m.doorBuy && (m.kind || 'sheet') !== 'edge')
    .sort((a, b) => (+a.thick || 0) - (+b.thick || 0) || String(a.name).localeCompare(String(b.name)))
    .map(m => ({ v: m.id, l: m.name + (now.has(m.id) ? ' (now)' : '') }));
}
// A new part option starts on drawer box bottoms in the first material that isn't what they are now, at the same thickness.
function wiPartStart(part) {
  const o = { part: part || 'dbx.bottom', tpl: '' }, now = wiPartNow(o), cur = mat([...now][0]);
  const pool = wiPartMats().map(x => mat(x.v)).filter(m => m && !now.has(m.id));
  const pick = (cur && pool.find(m => Math.abs((+m.thick || 0) - (+cur.thick || 0)) < 0.04)) || pool[0];
  return { ...o, v: pick ? pick.id : '' };
}
// 0.64.528: a ghost option (ghostplans.js): the items drawn in it priced as part of the job.
WI_FRONTS.push({ k: 'gplan', label: 'Ghost option (drawn)', list: () => (typeof gplNames === 'function' ? gplNames() : []).map(n => ({ v: n, l: n })) });
WI_KEYS.splice(3, 0, 'dtDoor', 'dtDrawer', 'dtDrawerTop', 'dtAll');
WI_KEYS.push('partMat', 'topOff', 'installer', 'gplan');
/* 0.64.542 (Ayden 2026-12-17: "make some what if options ... removing the bench from the job just incase we dont do it,
   remove all the ceiling beams, and finally remove the tongue and groove just incase the contractor is installing that"):
   Leave out. Any item of the job (cabinet, product, shape, fixture, ceiling beam, countertop placed by hand) can carry a
   Leave out option's name (item.wiOut); a cabinet's picked back (c.backMat, e.g. the T&G panel) can carry one of its own
   (c.wiOutBack: by others, the back stays drawn but costs nothing). While the option is tried (wiTry) its items are taken
   out of their room lists in place, with the end panels that belong to them, and put back exactly after (wiOutOnly);
   those backs price at $0 (wiOutTry, partMatPx in pricing.js). The quote shows the job without them as one difference and
   new total, like Remove a countertop. The job itself never changes. */
const WIOUT_KEYS = ['cabinets', 'shapes', 'fixtures', 'beams', 'genTops'];
let wiOutTry = null;
function wiOutNames() {
  const n = [];
  const add = v => { if (v && !n.includes(v)) n.push(v); };
  (S.rooms || []).forEach(r => WIOUT_KEYS.forEach(k => (Array.isArray(r[k]) ? r[k] : []).forEach(x => { if (x) { add(x.wiOut); add(x.wiOutBack); } })));
  return n;
}
function wiOutOnly(names, fn) {
  if (!names || !names.size) return fn();
  const rec = [];
  (S.rooms || []).forEach(r => {
    const gone = new Set((r.cabinets || []).filter(c => c && names.has(c.wiOut)).map(c => c.id));
    WIOUT_KEYS.forEach(k => {
      const a = r[k]; if (!Array.isArray(a)) return;
      const out = []; a.forEach((x, i) => { if (x && (names.has(x.wiOut) || (x.autoOf && gone.has(x.autoOf)))) out.push([i, x]); });
      for (let j = out.length - 1; j >= 0; j--) a.splice(out[j][0], 1);
      if (out.length) rec.push([a, out]);
    });
  });
  const was = wiOutTry; wiOutTry = new Set([...(was || []), ...names]);
  try { return fn(); }
  finally { wiOutTry = was; rec.forEach(([a, out]) => out.forEach(([i, x]) => { if (!a.includes(x)) a.splice(Math.min(i, a.length), 0, x); })); }
}
WI_FRONTS.push({ k: 'leaveOut', label: 'Leave out', list: () => wiOutNames().map(n => ({ v: n, l: n })) });
WI_KEYS.push('leaveOut');
const wiSetting = k => WI_FRONTS.find(s => s.k === k) || (typeof SETTINGS !== 'undefined' ? SETTINGS : []).find(s => s.k === k);
// The slab the job's own door template uses for false fronts, else the first slab style.
function wiSlab() { const dt = doorTpl(roomSet('doorT', S.rooms[0])), ff = dt && S.doorStyles.find(d => d.id === dt.falseFront && d.type === 'slab'); return (ff || S.doorStyles.find(d => d.type === 'slab') || {}).id; }
const wiList = () => (Array.isArray(S.job.whatIf) ? S.job.whatIf : []);
const wiValName = (k, v) => { if (k === 'partMat') { const m = mat(v); return m ? m.name : 'None'; } const s = wiSetting(k); const o = s && s.list().find(x => x.v === v); return o ? o.l.replace(/ \(in this job\)$/, '') : (v ? v : (s && s.blank) || 'None'); };
const wiDefaultName = (k, v, o) => {
  if (k === 'partMat' && o) { const P = wiPartOf(o), t = o.tpl && (P.of === 'dbx' ? S.matTemplates.drawer : S.matTemplates.cabinet).find(x => x.id === o.tpl); return `${P.label}${t ? ` (${t.name})` : ''} in ${wiValName(k, v)}`; }
  const rm = wiRoomOf(o);
  return `${(wiSetting(k) || { label: k }).label}: ${wiValName(k, v)}${rm ? ` in ${rm.name || 'the room'}` : ''}`;
};
const wiName = o => o.name || wiDefaultName(o.k, o.v, o);

// Try the change, price the job, put every pick back. Mini cabinets keep their own picks, like a Settings page pick.
// 0.64.615: while an option is tried, a locked job's hold amount is the one worked out without it (pricing.js lockHoldAdj).
function wiTry(o, fn) { WI_DEPTH++; try { return wiTry0(o, fn); } finally { WI_DEPTH--; } }
function wiTry0(o, fn) {
  const fx = WI_FRONTS.find(x => x.k === o.k);
  if (o.k === 'installer') {
    const j = S.job, keep = [['installer', 'installer' in j, j.installer], ['noInstall', 'noInstall' in j, j.noInstall]], rk = S.rooms.map(r => [r, 'installer' in r, r.installer]);
    try { delete j.noInstall; j.installer = o.v; S.rooms.forEach(r => { delete r.installer; }); return fn(); }
    finally { keep.forEach(([f, own, v]) => { if (own) j[f] = v; else delete j[f]; }); rk.forEach(([r, own, v]) => { if (own) r.installer = v; else delete r.installer; }); }
  }
  if (o.k === 'partMat') {
    const was = partTry, P = wiPartOf(o);
    try { partTry = o.v ? [...(was || []), { part: P.of + '.' + P.k, mat: o.v, tpl: o.tpl || '' }] : was; if (typeof clearDoorLimits === 'function') clearDoorLimits(); return fn(); }
    finally { partTry = was; if (typeof clearDoorLimits === 'function') clearDoorLimits(); }
  }
  // 0.64.528: the option's items count as the job while it is tried (gplTry, ghostplans.js gplOnly).
  if (o.k === 'gplan') { const was = gplTry; try { gplTry = o.v ? new Set([...(was || []), o.v]) : was; return fn(); } finally { gplTry = was; } }
  if (o.k === 'leaveOut') return wiOutOnly(o.v ? new Set([o.v]) : null, fn);
  if (o.k === 'topOff') { const was = topTry; try { topTry = o.v ? { off: o.v } : was; return fn(); } finally { topTry = was; } }
  if (fx) {
    // 0.64.353: the option's style goes on every drawer front over everything else (frontTry in build.js), so the job's
    // Door style pick and fronts' own styles (Mozaik imports) can't put it back. Only while this one pricing runs.
    const was = frontTry;
    const at = { dtDoor: { door: o.v }, dtAll: { door: o.v, drawer: o.v }, dtDrawerTop: { drawerTop: o.v } }[fx.k] || { drawer: o.v };
    try { frontTry = o.v ? { ...(was || {}), ...at } : was; if (typeof clearDoorLimits === 'function') clearDoorLimits(); return fn(); }
    finally { frontTry = was; if (typeof clearDoorLimits === 'function') clearDoorLimits(); }
  }
  const k = o.k, d = S.job.defaults, rm = wiRoomOf(o), had = Object.prototype.hasOwnProperty.call(d, k), was = d[k], back = [], own = (x, f) => Object.prototype.hasOwnProperty.call(x, f);
  // 0.64.371: a Door template option is that template's own styles; the job's Door style pick (S.job.doorSwap) is set aside
  // while it is tried, or it would map the template's styles straight back to the job's pick.
  if (k === 'doorT' && S.job.doorSwap) back.push([S.job, 'doorSwap', true, S.job.doorSwap]), delete S.job.doorSwap;
  const field = typeof SETTING_FIELDS !== 'undefined' && SETTING_FIELDS.includes(k);
  try {
    // 0.64.393: an option on one room (o.room) is that room's own pick, like picking it on Settings with the room chosen:
    // the room's cabinets lose their own picks, the job and the other rooms stay as they are.
    // Room settings are swapped for a copy and the room's own object put back after, so nothing in it moves, not even its order.
    if (rm) { back.push([rm, 'settings', own(rm, 'settings'), rm.settings]); rm.settings = { ...(rm.settings || {}), [k]: o.v }; }
    else d[k] = o.v;
    (rm ? [rm] : S.rooms).forEach(r => {
      if (!rm && r.settings && own(r.settings, k)) { back.push([r, 'settings', true, r.settings]); r.settings = { ...r.settings }; delete r.settings[k]; }
      if (field) (r.cabinets || []).forEach(c => { if (c[k] && !/^mini-/.test(c.libId || '')) { back.push([c, k, true, c[k]]); c[k] = ''; } });
    });
    // 0.64.393: a finish option moves the wood boxes and veneer tops to the finish's wood, as the Settings pick does
    // (setFollowDown -> finBoxFollow); before, the option changed the fronts and left the box on the old wood.
    if (k === 'finish') wiFinBoxFollow(rm, back);
    if (typeof clearDoorLimits === 'function') clearDoorLimits();
    return fn();
  } finally {
    for (let i = back.length - 1; i >= 0; i--) { const [obj, key, ow, v] = back[i]; if (key === '.length') obj.length = v; else if (ow) obj[key] = v; else delete obj[key]; }
    if (had) d[k] = was; else delete d[k];
    if (typeof clearDoorLimits === 'function') clearDoorLimits();
  }
}
// finBoxFollow (core.js) for a What if: every pick it can change, and the templates, tops and materials it can add, go on
// back first, so wiTry puts the job back exactly.
function wiFinBoxFollow(room, back) {
  if (typeof finBoxFollow !== 'function') return;
  const d = S.job.defaults, own = (x, f) => Object.prototype.hasOwnProperty.call(x, f), keep = (x, f) => back.push([x, f, own(x, f), x[f]]);
  [S.matTemplates && S.matTemplates.cabinet, S.countertops, S.materials].forEach(a => { if (Array.isArray(a)) back.push([a, '.length', true, a.length]); });
  keep(d, 'cabMatT'); keep(d, 'countertop');
  S.rooms.forEach(r => {
    keep(r, 'settings');
    (r.cabinets || []).forEach(c => keep(c, 'cabMatT'));
    (r.genTops || []).forEach(g => { if (g) keep(g, 'top'); });
    Object.values(r.ctRuns || {}).forEach(x => { if (x) keep(x, 'top'); });
  });
  finBoxFollow(S, room || null, false);
}
// The room an option is tried on ('' or a room no longer in the job = the whole job). Door template options are whole job.
const wiRoomOf = o => (o && o.room && wiRoomKey(o.k) && S.rooms.find(r => r.id === o.room)) || null;
const wiRoomKey = k => typeof SETTINGS !== 'undefined' && SETTINGS.some(s => s.k === k) && k !== 'doorT';
// 0.64.558: each option's priced job is kept until the job changes (jobRev), for the same price sheet and the same job
// total as drawn (so with the same ghost options in or out): Print priced every option twice while it opened (the price
// page and the What if pages), each a whole job priced again (Covered Bridge: 10 of its 12 job prices, ~7 s).
const WI_MEMO = new WeakMap();
function wiMemo(ps, base, key, fn) {
  // 0.64.718: and the same prices: an edit in Libraries › Prices or an installer changes the very same sheet object in place
  // and bumps only DATA_STAMP, so an option priced only by what was edited kept its old price.
  let m = WI_MEMO.get(ps); const rev = typeof jobRev === 'number' ? jobRev : NaN, st = typeof DATA_STAMP !== 'undefined' ? DATA_STAMP : 0;
  if (!m || m.rev !== rev || m.st !== st || m.total !== base.total) { m = { rev, st, total: base.total, map: new Map() }; WI_MEMO.set(ps, m); }
  if (Number.isNaN(rev)) return fn();
  if (!m.map.has(key)) { let q = null, err = ''; try { q = fn(); } catch (e) { err = String(e && e.message || e); } m.map.set(key, { q, err }); }
  const r = m.map.get(key); if (r.err) throw new Error(r.err); return r.q;
}
// Each option's priced job, from the same price sheet as the quote.
function wiPrices(ps, base = priceJob(ps)) {
  return wiList().map(o => {
    let q = null, err = '';
    try { q = wiMemo(ps, base, JSON.stringify(o), () => wiTry(o, () => priceJob(ps))); } catch (e) { err = String(e && e.message || e); }
    const rm = wiRoomOf(o), field = typeof SETTING_FIELDS !== 'undefined' && SETTING_FIELDS.includes(o.k);
    const same = o.k === 'partMat' ? (() => { const n = wiPartNow(o); return n.size === 1 && n.has(o.v); })()
      : rm ? roomSet(o.k, rm) === o.v && !(field && (rm.cabinets || []).some(c => c[o.k] && c[o.k] !== o.v && !/^mini-/.test(c.libId || '')))
      : !WI_FRONTS.some(x => x.k === o.k) && o.v === (S.job.defaults || {})[o.k] && !S.rooms.some(r => (r.settings || {})[o.k]);
    return { o, name: wiName(o), q, err, same, total: q ? q.total : base.total, diff: q ? q.total - base.total : 0 };
  });
}
/* 0.64.371 (Ayden 2026-12-12: "make a new total where i can add whatifs to a category so i can adjust prices a lot with
   multiple what ifs"): an option can be put in a group (o.grp, a name typed on its row). Each group prices the job once with
   every option in it tried together (one inside the other, so they act on each other the way they would for real, not
   separate differences added up), and shows one difference and one new total, on the card and wherever options print. */
// 0.64.394 (Ayden 2026-12-14: "i need to be able to assign multiple groups to the same what if"): an option can be in several
// groups, names typed with commas between ("Door styles, Budget"). o.grp stays one string, so jobs saved with one name read the same.
const wiGrpsOf = o => [...new Set(String((o && o.grp) || '').split(',').map(x => x.trim()).filter(Boolean))];
const wiGroups = () => [...new Set(wiList().flatMap(wiGrpsOf))];
function wiTryAll(list, fn) { return list.length ? wiTry(list[0], () => wiTryAll(list.slice(1), fn)) : fn(); }
function wiGroupPrices(ps, base = priceJob(ps)) {
  return wiGroups().map(g => {
    const os = wiList().filter(o => wiGrpsOf(o).includes(g));
    let q = null, err = '';
    try { q = wiMemo(ps, base, 'g:' + JSON.stringify(os), () => wiTryAll(os, () => priceJob(ps))); } catch (e) { err = String(e && e.message || e); }
    return { g, os, name: g, q, err, total: q ? q.total : base.total, diff: q ? q.total - base.total : 0 };
  });
}
/* 0.64.568 (Ayden 2026-12-18, Covered Bridge: "can you add a total if all what ifs are removed?"): the job priced with every
   Leave out option tried at once (bench, ceiling beams, T&G by the contractor...), one inside the other like a group, so
   things two options both take out are only taken out once. Shown under the options wherever they show (Pricing › Quote card,
   Print price page, customer quote, Scope of work estimate), only when the job has two or more Leave out options (with one,
   that option's own new total already is it). Options that swap a setting (door style, drawer boxes...) are not in it:
   they change the job, they don't take anything out of it, and two of them can't both be tried on the same setting. */
const wiOutList = () => wiList().filter(o => o.k === 'leaveOut' && o.v);
function wiAllOut(ps, base = priceJob(ps)) {
  const os = wiOutList(); if (os.length < 2) return null;
  let q = null, err = '';
  try { q = wiMemo(ps, base, 'all:' + JSON.stringify(os), () => wiTryAll(os, () => priceJob(ps))); } catch (e) { err = String(e && e.message || e); }
  return { os, name: 'Every option left out', q, err, total: q ? q.total : base.total, diff: q ? q.total - base.total : 0 };
}
// 0.64.563 (Ayden 2026-12-18: "print still freezes when starting it"): every option's (and group's) priced job worked out
// one at a time with the page free in between (wiMemo keeps them until the job changes), before Print makes its pages:
// those pages (price page options, What if pages) then find them made instead of pricing the whole job once per option
// in one go.
async function wiWarm(ps) {
  const nap = () => new Promise(r => setTimeout(r, 0));
  if (!ps || typeof priceJob !== 'function' || !wiList().length) return;
  let base; try { base = priceJob(ps); } catch (_) { return; }
  for (const o of wiList()) { await nap(); try { wiMemo(ps, base, JSON.stringify(o), () => wiTry(o, () => priceJob(ps))); } catch (_) {} }
  for (const g of wiGroups()) { await nap(); const os = wiList().filter(o => wiGrpsOf(o).includes(g)); try { wiMemo(ps, base, 'g:' + JSON.stringify(os), () => wiTryAll(os, () => priceJob(ps))); } catch (_) {} }
  await nap(); try { wiAllOut(ps, base); } catch (_) {}
}
// Materials an option would cut from that have no sheet price yet, so its difference would be too low.
function wiFreeMats(o) {
  if (o.k === 'drawerMatT' && typeof drawerMatT === 'function') { const t = drawerMatT(o.v); return [t.sides, t.bottom].map(mat).filter(m => m && !+matCost(m)).map(m => m.name); }
  if (o.k === 'cabMatT' && typeof cabMatT === 'function') { const t = cabMatT(o.v); return [...new Set(Object.values(t).filter(v => typeof v === 'string'))].map(mat).filter(m => m && m.kind === 'sheet' && !+matCost(m)).map(m => m.name); }
  return [];
}
const wiSigned = v => `${v < 0 ? '−' : '+'}${money(Math.abs(v))}`;

// Quick picks for the common asks. Only the ones the job could take and doesn't already have.
function wiPresets() {
  const out = [], d = S.job.defaults || {};
  const mel = (S.matTemplates.drawer || []).find(t => t.id === 'dt-mel34') || (S.matTemplates.drawer || []).find(t => t.box === 'full');
  if (mel && d.drawerMatT !== mel.id) out.push({ name: 'Drawer boxes in 3/4 melamine', k: 'drawerMatT', v: mel.id });
  // 0.64.389: drawer box bottoms only, in the 1/4 white melamine, when the job's boxes have other bottoms.
  const mb = mat('m-mel14') || (S.materials || []).find(m => /white/i.test(m.name || '') && /melamine/i.test(m.name || '') && Math.abs(+m.thick - 0.25) < 0.04);
  if (mb && wiPartTpls('dbx').length && !(wiPartNow({ part: 'dbx.bottom' }).size === 1 && wiPartNow({ part: 'dbx.bottom' }).has(mb.id))) out.push({ name: 'Drawer box bottoms in 1/4 melamine', k: 'partMat', part: 'dbx.bottom', tpl: '', v: mb.id });
  const slab = wiSlab();
  if (slab) { out.push({ name: 'Slab drawer fronts', k: 'dtDrawer', v: slab }, { name: 'Slab top drawer fronts only', k: 'dtDrawerTop', v: slab }); }
  return out.filter(p => !wiList().some(o => o.k === p.k && o.v === p.v && (o.part || '') === (p.part || '')));
}

// 0.64.558 (Ayden 2026-12-18: "I dont want all these options here, those a lot of them were job specific not print
// template"): whether an option or group gets What if pictures in Print is the job's, so its tick is here with the option
// (S.job.wiPicOff, unchanged), not in Print's preset settings.
const wiPicTick = k => `<input type="checkbox" class="wi-pic" data-id="${esc(k)}"${(S.job.wiPicOff || []).includes(k) ? '' : ' checked'} aria-label="Pictures in Print" title="Print's What if pages show this with pictures (the job as drawn beside the job with it)">`;
// Pricing › Quote card: one row per option with what it changes, the difference and the new total.
function whatIfCard(ps, q) {
  const rows = wiPrices(ps, q), presets = wiPresets(), groups = wiGroupPrices(ps, q), allOut = wiAllOut(ps, q);
  const keys = WI_KEYS.filter(wiSetting);
  const row = (R, i) => { const o = R.o, s = wiSetting(o.k), list = o.k === 'partMat' ? wiPartMats(o) : s ? s.list() : [], free = ps.materials && ps.materials.on ? wiFreeMats(o) : [];
    const flat = R.q && !R.same && Math.abs(R.diff) < 0.005 && o.k === 'drawerMatT';
    return `<tr data-wi="${esc(o.id)}"><td><input class="wi-name" data-wi-f="name" value="${esc(o.name || '')}" placeholder="${esc(wiDefaultName(o.k, o.v, o))}" aria-label="Option name"></td>
      <td><select data-wi-f="k" aria-label="What changes">${keys.map(k => `<option value="${k}"${k === o.k ? ' selected' : ''}>${esc(wiSetting(k).label)}</option>`).join('')}</select></td>
      <td>${o.k === 'partMat' ? wiPartPicks(o) : ''}${wiRoomKey(o.k) ? wiRoomPick(o) : ''}<select data-wi-f="v" aria-label="Change it to">${s && s.blank ? `<option value=""${!o.v ? ' selected' : ''}>${esc(s.blank)}</option>` : ''}${list.map(x => `<option value="${esc(x.v)}"${x.v === o.v ? ' selected' : ''}>${esc(x.l)}</option>`).join('')}</select>
        ${R.same ? '<div class="note">The job already uses this</div>' : ''}${free.length ? `<div class="note warn">${esc(free.join(', '))} has no sheet price, so this difference is low. Set it in Libraries › Materials.</div>` : ''}${flat ? `<div class="note warn">These drawer boxes cost the same on this price sheet. <button class="btn sm" data-act="price-view" data-id="edit">Set each box's price in Edit prices › Shelves, drawers and parts</button></div>` : ''}${R.err ? `<div class="note warn">Could not price this: ${esc(R.err)}</div>` : ''}</td>
      <td class="n"><b>${R.q ? wiSigned(R.diff) : ''}</b></td><td class="n">${R.q ? money(R.total) : ''}</td>
      <td><input class="wi-grp" data-wi-f="grp" list="wi-grps" value="${esc(o.grp || '')}" placeholder="None" aria-label="Groups" title="Options with the same group name are priced together as one new total. Put an option in more than one group with commas: Door styles, Budget"></td>
      <td class="c">${o.k === 'gplan' ? '' : wiPicTick(o.id)}</td>
      <td><button class="btn sm danger" data-act="wi-del" data-id="${esc(o.id)}" title="Remove this option">${icon('trash')}</button></td></tr>`; };
  return `<div class="psec box prx-wi"><div class="sechead teal"><span>Options (what if)</span></div>
    <div class="note">Each option prices the whole job again with one change. Type the same Group name on several options to price them together as one new total; commas put an option in more than one group. The quote and Scope of work print the difference and the new total. The job itself is not changed.</div>
    ${rows.length ? `<table class="t prx-wit"><thead><tr><th>Option</th><th>What changes</th><th>Change it to</th><th class="r">Difference</th><th class="r">New total</th><th>Group</th><th title="What if pictures in Print">Print pictures</th><th></th></tr></thead>
      <tbody>${rows.map(row).join('')}</tbody><tfoot><tr><td colspan="4">Job as drawn</td><td class="n">${money(q.total)}</td><td colspan="3"></td></tr></tfoot></table>
      <datalist id="wi-grps">${wiGroups().map(g => `<option value="${esc(g)}">`).join('')}</datalist>` : ''}
    ${groups.length ? `<div class="sechead"><span>Groups (options together)</span></div><table class="t prx-wit prx-wig"><thead><tr><th>Group</th><th>Options in it</th><th class="r">Difference</th><th class="r">New total</th><th title="What if pictures in Print">Print pictures</th></tr></thead>
      <tbody>${groups.map(G => `<tr><td><b>${esc(G.g)}</b></td><td>${G.os.map(o => esc(wiName(o))).join('<br>')}${G.err ? `<div class="note warn">Could not price this: ${esc(G.err)}</div>` : ''}</td><td class="n"><b>${G.q ? wiSigned(G.diff) : ''}</b></td><td class="n">${G.q ? money(G.total) : ''}</td><td class="c">${wiPicTick('g:' + G.g)}</td></tr>`).join('')}</tbody></table>` : ''}
    ${allOut ? `<div class="sechead"><span>Every option left out</span></div><table class="t prx-wit prx-wig prx-wiall"><thead><tr><th>Left out</th><th class="r">Difference</th><th class="r">New total</th></tr></thead>
      <tbody><tr><td>${allOut.os.map(o => esc(wiName(o))).join('<br>')}${allOut.err ? `<div class="note warn">Could not price this: ${esc(allOut.err)}</div>` : ''}</td><td class="n"><b>${allOut.q ? wiSigned(allOut.diff) : ''}</b></td><td class="n"><b>${allOut.q ? money(allOut.total) : ''}</b></td></tr></tbody></table>` : ''}
    <div class="row-actions">${presets.map((p, i) => `<button class="btn" data-act="wi-preset" data-id="${i}">${icon('plus')}${esc(p.name)}</button>`).join('')}<button class="btn" data-act="wi-add">${icon('plus')}Add option</button></div></div>`;
}

// The part and template picks of a part material option, above its material.
function wiPartPicks(o) {
  const P = wiPartOf(o), ts = wiPartTpls(P.of);
  return `<div class="wi-part"><select data-wi-f="part" aria-label="Which part">${PART_MATS.map(x => `<option value="${x.of}.${x.k}"${x === P ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select>
    <select data-wi-f="tpl" aria-label="In which template"><option value=""${!o.tpl ? ' selected' : ''}>${ts.length === 1 ? esc(ts[0].name) : `Every ${P.of === 'dbx' ? 'drawer box' : 'cabinet'} template in this job`}</option>${ts.length > 1 ? ts.map(t => `<option value="${esc(t.id)}"${t.id === o.tpl ? ' selected' : ''}>Only ${esc(t.name)}</option>`).join('') : ''}${o.tpl && !ts.some(t => t.id === o.tpl) ? `<option value="${esc(o.tpl)}" selected>${esc(o.tpl)} (not in this job)</option>` : ''}</select>
    <span class="note">made from</span></div>`;
}
// 0.64.393 (Ayden 2026-12-14: "i want to be able to what if a whole rooms material, like swapping the cabinets to a different
// material or swapping the finish"): a Settings pick option can be tried on the whole job or on one room.
function wiRoomPick(o) {
  const rm = wiRoomOf(o);
  return `<div class="wi-part"><select data-wi-f="room" aria-label="Where"><option value=""${!rm ? ' selected' : ''}>Whole job</option>${S.rooms.map(r => `<option value="${esc(r.id)}"${rm === r ? ' selected' : ''}>Only ${esc(r.name || 'Room')}</option>`).join('')}</select></div>`;
}
// Printed options, for the Print price page, the customer quote and the Scope of work estimate: ONE place for all three.
// 0.64.419 (Ayden 2026-12-15: "the group options should feel bigger and more separated from the individual pricing what
// ifs"): group options are their own table first, full width, each group's name and new total big with the options in it
// underneath; the single options follow in their own smaller table. cls = the classes of the page's own option tables.
// 0.64.528: a ghost option prints only while it is shown (Ghost options card), and only as its group, where its price is.
const wiHiddenGhost = os => os.some(o => o.k === 'gplan' && typeof gplShown === 'function' && !gplShown(o.v));
function whatIfPrintRows(ps, base) {
  const all = wiAllOut(ps, base);
  return { one: wiPrices(ps, base).filter(R => R.q && !R.same && R.o.k !== 'gplan'), grp: wiGroupPrices(ps, base).filter(G => G.q && !wiHiddenGhost(G.os)), all: all && all.q ? all : null };
}
function whatIfPrintTables(ps, base, cls, newLbl = 'New total') {
  const { one, grp, all } = whatIfPrintRows(ps, base);
  const g = grp.length ? `<table class="${cls} wi-pgrp"><thead><tr><th>Group options</th><th class="r">Difference</th><th class="r">${esc(newLbl)}</th></tr></thead><tbody>${grp.map(G => `<tr><td><b class="wi-pgn">${esc(G.g)}</b><div class="wi-pgs">${G.os.map(o => esc(wiName(o))).join(' + ')}</div></td><td class="r">${wiSigned(G.diff)}</td><td class="r"><b class="wi-pgt">${money(G.total)}</b></td></tr>`).join('')}</tbody></table>` : '';
  const o = one.length ? `<table class="${cls} wi-pone"><thead><tr><th>${grp.length ? 'Single options' : 'Options'}</th><th class="r">Difference</th><th class="r">${esc(newLbl)}</th></tr></thead><tbody>${one.map(R => `<tr><td>${esc(R.name)}</td><td class="r">${wiSigned(R.diff)}</td><td class="r"><b>${money(R.total)}</b></td></tr>`).join('')}</tbody></table>` : '';
  const a = all ? `<table class="${cls} wi-pgrp wi-pall"><thead><tr><th>Every option left out</th><th class="r">Difference</th><th class="r">${esc(newLbl)}</th></tr></thead><tbody><tr><td><b class="wi-pgn">${all.os.length === 2 ? 'Both' : `All ${all.os.length}`} options taken out</b><div class="wi-pgs">${all.os.map(o => esc(wiName(o))).join(' + ')}</div></td><td class="r">${wiSigned(all.diff)}</td><td class="r"><b class="wi-pgt">${money(all.total)}</b></td></tr></tbody></table>` : '';
  return g + o + a;
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act^="wi-"]'); if (!b) return;
  const a = b.dataset.act, id = b.dataset.id;
  if (a === 'wi-add') { const k = 'drawerMatT', s = wiSetting(k), v = (s.list()[0] || {}).v || ''; mutate(() => { S.job.whatIf = [...wiList(), { id: uid('wi'), name: '', k, v }]; }); }
  else if (a === 'wi-preset') { const p = wiPresets()[+id]; if (p) mutate(() => { S.job.whatIf = [...wiList(), { id: uid('wi'), ...p }]; }); }
  else if (a === 'wi-del') mutate(() => { S.job.whatIf = wiList().filter(o => o.id !== id); if (!S.job.whatIf.length) delete S.job.whatIf; });
});
document.addEventListener('change', e => {
  if (e.target.classList && e.target.classList.contains('wi-pic')) { const t = e.target; mutate(() => { const off = new Set(S.job.wiPicOff || []); if (t.checked) off.delete(t.dataset.id); else off.add(t.dataset.id); if (off.size) S.job.wiPicOff = [...off]; else delete S.job.wiPicOff; }); return; }
  const el = e.target.closest('[data-wi-f]'); if (!el) return;
  const tr = el.closest('[data-wi]'), o = tr && wiList().find(x => x.id === tr.dataset.wi); if (!o) return;
  const f = el.dataset.wiF, v = el.value;
  mutate(() => {
    const t = wiList().find(x => x.id === o.id);
    if (f === 'name') t.name = v.trim();
    else if (f === 'grp') { const g = wiGrpsOf({ grp: v }); if (g.length) t.grp = g.join(', '); else delete t.grp; }
    else if (f === 'k') { const s = wiSetting(v); delete t.part; delete t.tpl; if (!wiRoomKey(v)) delete t.room; t.k = v; if (v === 'partMat') Object.assign(t, wiPartStart()); else t.v = (s && s.list()[0] || {}).v || ''; }
    else if (f === 'part') Object.assign(t, wiPartStart(v));
    else if (f === 'tpl') { if (v) t.tpl = v; else delete t.tpl; }
    else if (f === 'room') { if (v) t.room = v; else delete t.room; }
    else t.v = v;
  });
});
