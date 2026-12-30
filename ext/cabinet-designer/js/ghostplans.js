/* ---------- Ghost options (ghost plans), 0.64.528 ----------
   Ayden 2026-12-17: "ghost plans, where i can show customers what if options and draw them but not have them show when i
   dont want and have them not be on main pricing just a what if option group" and "make that accessible in walk so they
   can walkthrough with options".

   A ghost option is a set of items drawn in the job (an island, a hutch, panels, a bench, appliances: any cabinet,
   product, shape or fixture) that are not part of the job as drawn. Each item of one carries its option's name
   (item.gplan). The job keeps the list of options (S.job.gpl = [{ n, hide }]), in order, with whether each one shows.

   ONE rule makes them stay out of the job: gplOnly(keep, fn) takes every ghost item not in `keep` out of its room's list
   while fn runs, and puts each back exactly where it was. Everything that IS the job runs through it with no option in:
     - priceJob (the quote, room totals, every total that comes from it), the cut list, CNC part files, exports, labels,
       the Job tab counts, the print document, and the cabinets beside a ghost (mutate's syncs in core.js: end panels,
       fillers, corner depths, island backs never follow a ghost). A ghost option never changes a cabinet of the job.
   Things that SHOW the job take the options that are shown: the plan and elevation (drawn dashed and faint), and 3D
   (gplScene3: the job as drawn, then each shown option added in a group of its own, userData.gpl = its name, built by the
   same code as every other item, view3d.js roomItems3). Walk and walk files show or hide each option (walk3d.js).
   Hidden options are not drawn anywhere, not in print, not in walk files.

   Price: each option is a What if option (whatif.js, k 'gplan') in a group of its own name, so the quote shows the job
   with the option as one difference and new total, and other options can be added to its group (an island in another
   finish). While it is tried (gplTry), its items count as the job: priced, built, and drawn in What if pictures.
   Drawing: Ghost options card (Job tab, Pricing › Quote) › Draw into it: everything added while it is on goes in that
   option (mutate tags new items, gplTagNew). Any item can be put in or taken out of one (item panel, right-click). */

// 0.64.544 (Ayden 2026-12-17, Covered Bridge: "extend the bench and connect it to the fridge panel" as a ghost): tops placed by
// hand (genTops: a bench seat deck, a counter piece) can be in an option too, so a ghost bench brings its seat.
// 0.64.590 (Ayden 2026-12-18, Covered Bridge: "make a ghost mode for the entire room having the same crown all the way
// around it"): placed molding runs (genMolds) can be in an option too.
// 0.64.623 (Ayden 2026-12-19, Covered Bridge: "i want the soffit above the fridge to popout and cover the fridge ... just for
// the fridge not the whole soffit" and "a ghost option to have the soffit popout to cover the hood as well"): soffits can be
// in an option too, or give way to one (a job piece of soffit over the fridge gives way to the deeper pop-out). Their
// crown follows them (soffits.js soffitSync copies gplan / gplOut onto the soffit's molding run).
const GPL_KEYS = ['cabinets', 'shapes', 'fixtures', 'genTops', 'genMolds', 'soffits'];
// 0.64.595 (Ayden 2026-12-19, Covered Bridge bench: "some of the shaker panels are secret drawer cabinets", "piano hinges on
// this bench so certain parts will open up"): an option can stand in for pieces of the job. A job item that gives way to
// an option carries its name (item.gplOut, one name or several split by commas): wherever that option is in (shown in the
// drawings and 3D, or tried as built on the quote) the item is out, so a drawer front takes the place of the panel it
// replaces instead of being drawn into it, and the What if prices the swap (option in, those pieces out). The job itself
// (no option in) keeps them, so the job's price, cut list and print never change.
const gplOutOf = x => (x && x.gplOut ? String(x.gplOut).split(',').map(t => t.trim()).filter(Boolean) : []);
/* 0.64.667 (Ayden 2026-12-22, Covered Bridge hood: "instead of having the ghost option change the whole hood why not just a
   portion", "lets fix it"): an option can change just some settings of a job item. item.gplChg = { option name: { setting:
   value } } (an object setting such as mozPrm takes only the keys given; null takes a setting away). Wherever that option is
   in (shown, or tried on the quote) the item stands there as itself with those settings (a stand-in made from it as it is
   now, same id), so a change to the job item (its size, finish, anything not in the option) shows in the option too, and
   one hood carries a brass option, a molding option and an oak crown option side by side. Ghost mode makes these by
   itself: a job item changed in ghost mode keeps only what was changed for the option (gplCow). */
const gplChgOf = x => (x && x.gplChg && typeof x.gplChg === 'object' ? Object.keys(x.gplChg) : []);
const gplGives = (x, set) => !!(set && set.size && x && ((x.gplOut && gplOutOf(x).some(n => set.has(n))) || gplChgOf(x).some(n => set.has(n))));
// The stand-in for job item x with the changes of the options in keep, in their order (null when none is in).
function gplChgItem(x, keep) {
  const ns = keep ? gplChgOf(x).filter(n => keep.has(n)) : []; if (!ns.length) return null;
  const v = JSON.parse(JSON.stringify(x)); delete v.gplChg; delete v.gplOut;
  const plain = o => o && typeof o === 'object' && !Array.isArray(o);
  ns.forEach(n => Object.entries(x.gplChg[n] || {}).forEach(([k, val]) => {
    if (val === null) { delete v[k]; return; }
    if (plain(val) && plain(v[k])) { const m = { ...v[k], ...val }; Object.keys(val).forEach(kk => { if (val[kk] === null) delete m[kk]; }); v[k] = m; return; }
    v[k] = JSON.parse(JSON.stringify(val));
  }));
  v.gplan = ns[0];
  Object.defineProperty(v, 'gplOf', { value: x, enumerable: false });
  return v;
}
// out: the items set aside right now ({ keep, rec: [[room, key, [[index, item]...]]] }); none: no option drawn (What if
// "as drawn" pictures, print.js).
const GPL = { out: null, none: false };
// The options being tried as built (a Set of names), by whatif.js wiTry while it prices or pictures them.
let gplTry = null;

function gplAnyItem() {
  if (GPL.out) return true;
  for (const r of (S && S.rooms) || []) for (const k of GPL_KEYS) { const a = r[k]; if (Array.isArray(a)) for (const x of a) if (x && (x.gplan || x.gplOut)) return true; }
  return false;
}
// swap: the options whose stand-in pieces go out too (gplOut); keep unless told otherwise (gplScene3 builds the room with the
// shown options' pieces out but only the tried options in).
function gplTakeOut(keep, swap = keep) {
  const rec = [];
  ((S && S.rooms) || []).forEach(r => { const gone = new Set((r.cabinets || []).filter(c => c && gplGives(c, swap) && !(keep && gplChgOf(c).some(n => keep.has(n)))).map(c => c.id)); GPL_KEYS.forEach(k => {
    const a = r[k]; if (!Array.isArray(a)) return;
    const out = [], stand = [];
    // A job piece goes with the cabinet it belongs to (an automatic end panel piece follows its cabinet).
    // 0.64.667: a job item an option in keep changes stays where it is as its stand-in (gplChgItem).
    a.forEach((x, i) => {
      const v = x && x.gplChg && gplChgItem(x, keep);
      if (v) { a[i] = v; stand.push([v, x]); return; }
      if (x && ((x.gplan && !(keep && keep.has(x.gplan))) || gplGives(x, swap) || (x.autoOf && gone.has(x.autoOf)))) out.push([i, x]);
    });
    if (!out.length && !stand.length) return;
    // In place, so a list someone is holding stays the same list.
    for (let j = out.length - 1; j >= 0; j--) a.splice(out[j][0], 1);
    rec.push([r, k, out, stand]);
  }); });
  GPL.out = { keep, swap, rec };
}
function gplPutBack() {
  const o = GPL.out; GPL.out = null; if (!o) return;
  o.rec.forEach(([r, k, out, stand]) => {
    const a = Array.isArray(r[k]) ? r[k] : (r[k] = []);
    out.forEach(([i, x]) => { if (!a.includes(x)) a.splice(Math.min(i, a.length), 0, x); });
    (stand || []).forEach(([v, x]) => { const i = a.indexOf(v); if (i >= 0) a[i] = x; else if (!a.includes(x)) a.push(x); });
  });
}
// Run fn with only the ghost options in `keep` (a Set of names, or null for none) in the job; everything back after.
function gplOnly(keep, fn, swap) {
  if (!gplAnyItem()) return fn();
  const prev = GPL.out; if (prev) gplPutBack();
  const k = keep && keep.size ? keep : null;
  gplTakeOut(k, swap === undefined ? k : swap && swap.size ? swap : null);
  try { return fn(); } finally { gplPutBack(); if (prev) gplTakeOut(prev.keep, prev.swap); }
}
// Run fn with every ghost item in (a change to the job, its undo step, the options list).
function gplFull(fn) {
  const prev = GPL.out; if (!prev) return fn();
  gplPutBack();
  try { return fn(); } finally { gplTakeOut(prev.keep, prev.swap); }
}
const gplTrySet = () => (gplTry && gplTry.size ? new Set(gplTry) : null);
// The job as it is being priced or built: no option in, unless one is being tried.
const gplAsJob = fn => gplOnly(gplTrySet(), fn);
// What the drawings show: the options on (gplLiveSets: of two that clash only one), and any being tried.
const gplAsShown = fn => gplOnly(new Set([...gplLiveSets(), ...(gplTry || [])]), fn);
// 0.64.606: what doors and drawers open into (build.js openSolve): the options on, or in Walk the ones switched on there.
const gplAsOpen = fn => gplOnly(new Set([...(typeof WALK === 'object' && WALK.on ? gplShownSets().filter(n => !(WALK.gplOff && WALK.gplOff[n])) : gplLiveSets()), ...(gplTry || [])]), fn);

/* ---------- The options ---------- */
const gplReg = () => (S && S.job && Array.isArray(S.job.gpl) ? S.job.gpl : []);
// Every option's name: the job's list first, then any an item names that the list doesn't have yet.
function gplNames() {
  const names = gplReg().map(g => g.n).filter(Boolean);
  gplFull(() => ((S && S.rooms) || []).forEach(r => GPL_KEYS.forEach(k => (r[k] || []).forEach(x => { if (x && x.gplan && !names.includes(x.gplan)) names.push(x.gplan); gplChgOf(x).forEach(n => { if (!names.includes(n)) names.push(n); }); }))));
  return names;
}
// The job's pieces an option stands in for (gplOut), every room or one room.
function gplOutItems(n, room) {
  const out = [];
  gplFull(() => (room ? [room] : (S.rooms || [])).forEach(r => GPL_KEYS.forEach(k => (r[k] || []).forEach(x => { if (x && !x.autoOf && gplOutOf(x).includes(n)) out.push({ r, k, x }); }))));
  return out;
}
const gplShown = n => !(gplReg().find(g => g.n === n) || {}).hide;
// 0.64.559 (Ayden 2026-12-18: "ghost mode appearnce should not show up in prints unless its the before and after pic"):
// paper shows the job. While Print draws (printQuiet sets ui.printing: plan, elevations, 3D, photo and Blender pictures)
// no option is shown; an option shows on paper only where it is tried, on its Before and after page (gplTry).
const gplShownSets = () => (typeof ui === 'object' && ui && ui.printing ? [] : gplNames().filter(gplShown));
/* ---------- One at a time (0.64.746) ----------
   Ayden 2026-12-29 (Covered Bridge hood: brass trim and molding strips both change the hood): "we should have a system
   that turns off other ghost when that one is on so things dont overlap". Two options CLASH when they can't stand in the
   room together:
     - they change or stand in for the same piece of the job (gplChg / gplOut on one item: two looks of one hood, two
       ways to redo one bench), found from the job itself, nothing to set;
     - the 3D finds their own new pieces in the same space (gplScene3: two islands in one spot), in 3D, Walk and walk files;
     - Ayden put them in the same "One at a time" group on the Ghost options card (S.job.gpl[i].one), for any other reason.
   Of shown options that clash only one is ON at a time: the drawings, 3D and the start of a walk show that one, and the
   others are kept as choices (S.job.gpl[i].wait: shown, but off while a clashing one is on). Turning one on (Room tab,
   Job tab card, a Walk button) turns the ones that clash with it off. Options that don't clash (brass on the hood and a
   bench in another corner) stay on together. The job, its price and every What if price are not changed by any of it. */
const gplReg1 = n => gplReg().find(g => g.n === n) || {};
const gplOneOf = n => String(gplReg1(n).one || '').trim();
function gplClashMap() {
  const m = {}, add = (a, b) => { if (!a || !b || a === b) return; (m[a] = m[a] || new Set()).add(b); (m[b] = m[b] || new Set()).add(a); };
  gplFull(() => ((S && S.rooms) || []).forEach(r => GPL_KEYS.forEach(k => (r[k] || []).forEach(x => {
    if (!x || !(x.gplChg || x.gplOut)) return;
    const ns = [...new Set([...gplChgOf(x), ...gplOutOf(x)])]; ns.forEach(a => ns.forEach(b => add(a, b)));
  }))));
  const reg = gplReg(); reg.forEach(a => reg.forEach(b => { const o = String(a.one || '').trim(); if (o && o === String(b.one || '').trim()) add(a.n, b.n); }));
  return m;
}
// Of these options (in the job's order), the ones on: the ones not waiting first, then each that clashes with none taken.
function gplLive(names, m = gplClashMap()) {
  const on = [], ord = [...names.filter(n => !gplReg1(n).wait), ...names.filter(n => gplReg1(n).wait)];
  ord.forEach(n => { if (!on.some(o => m[n] && m[n].has(o))) on.push(n); });
  return names.filter(n => on.includes(n));
}
const gplLiveSets = () => gplLive(gplShownSets());
// The items of an option (every room, or one room), found with every item in.
function gplItems(n, room) {
  const out = [];
  gplFull(() => (room ? [room] : (S.rooms || [])).forEach(r => GPL_KEYS.forEach(k => (r[k] || []).forEach(x => { if (x && (x.gplan === n || gplChgOf(x).includes(n))) out.push({ r, k, x }); }))));
  return out;
}
// 0.64.667: the job items an option changes a portion of (gplChg).
function gplChgItems(n, room) {
  const out = [];
  gplFull(() => (room ? [room] : (S.rooms || [])).forEach(r => GPL_KEYS.forEach(k => (r[k] || []).forEach(x => { if (x && gplChgOf(x).includes(n)) out.push({ r, k, x }); }))));
  return out;
}
const gplCount = n => gplItems(n).filter(o => !o.x.autoOf).length;
// A name not used yet: Option 1, Option 2...
function gplFreeName(base = 'Option') { const have = new Set(gplNames()); let i = 1; while (have.has(`${base} ${i}`)) i++; return `${base} ${i}`; }
// The option is on the job's list, and on the quote as a What if option in a group of its own name.
function gplEnsure(n) {
  if (!n) return;
  if (!gplReg().some(g => g.n === n)) S.job.gpl = [...gplReg(), { n }];
  const wl = Array.isArray(S.job.whatIf) ? S.job.whatIf : [];
  if (!wl.some(o => o.k === 'gplan' && o.v === n)) S.job.whatIf = [...wl, { id: uid('wi'), name: '', k: 'gplan', v: n, grp: n }];
}

/* ---------- Putting items in and out ---------- */
// Items of the open room by id (cabinets, shapes, fixtures), with their automatic end panel pieces.
function gplPick(ids) {
  const r = curRoom(), want = new Set(ids), out = [];
  GPL_KEYS.forEach(k => (r[k] || []).forEach(x => { if (x && (want.has(x.id) || (x.autoOf && want.has(x.autoOf)))) out.push(x); }));
  return out;
}
// Put items in an option (n), or back in the job (n = ''). A panel piece follows its cabinet, never on its own.
function gplSet(ids, n) {
  let k = 0;
  gplHold(() => gplFull(() => mutate(() => {
    gplPick(ids).forEach(x => { if (n) { x.gplan = n; } else delete x.gplan; k++; });
    if (n) gplEnsure(n);
  })));
  const one = gplPick(ids).filter(x => !x.autoOf).length;
  flash(n ? `${one === 1 ? 'Put' : one + ' put'} in ghost option ${n}: priced only as its What if, not in the job` : `${one === 1 ? 'Back' : one + ' back'} in the job`);
  return k;
}
// mutate (core.js): while an option is being drawn into (ui.gplDraw), what is new after the change goes in it.
function gplNewIds() {
  if (!ui.gplDraw) return null;
  const ids = new Set(); ((S && S.rooms) || []).forEach(r => GPL_KEYS.forEach(k => (r[k] || []).forEach(x => { if (x && x.id) ids.add(x.id); })));
  return ids;
}
function gplTagNew(pre) {
  const n = ui.gplDraw; if (!n) return;
  let k = 0;
  ((S && S.rooms) || []).forEach(r => GPL_KEYS.forEach(kk => (r[kk] || []).forEach(x => { if (x && x.id && !pre.has(x.id) && !x.gplan) { x.gplan = n; k++; } })));
  if (k) gplEnsure(n);
}

/* ---------- Ghost mode: change anything, the job keeps it (0.64.623) ---------- */
// Ayden 2026-12-19: "I need a better way to make ghost modes". Before, an option that CHANGES the job (a cabinet moved or
// made wider, a panel that becomes a drawer, a piece taken away) had to be built by hand: copy the piece, put the copy in
// the option, change it, then type the option's name in the job piece's "Gives way to option". Now, while an option is
// drawn into (ui.gplDraw: New ghost option, Draw into it, right-click Change in a ghost option), every change is the
// option's. ONE step does it for every way the job is changed (mutate in core.js right after the change, and save() for
// the drags that keep their own undo step: plan, elevation, top and molding grips):
//   - a piece of the job that was changed (moved, resized, door style, any setting of it) is put back as it was, and the
//     changed piece goes in the option as a copy of its own (new id, item.gplan), with its automatic end panel pieces;
//     the job piece gives way to the option (gplOut), so wherever the option is shown or tried the copy stands in its
//     place, and the job (price, cut list, print) keeps the piece as it was;
//   - a piece of the job that was deleted stays in the job and gives way to the option (the option takes it out);
//   - anything new goes in the option (as before, gplTagNew).
// Pieces already in an option, and putting a piece in or out of one by hand, are changed as they are. The undo step is
// the change's own, so Undo takes the whole thing back. Room and job settings (not pieces) still change the job.
const GPLW = { len: 0, hold: 0 };
const gplSig = x => { if (!x) return ''; const { num, gplOut, ...o } = x; return JSON.stringify(o); };
// Run fn as a change to the options themselves (put in, take out, rename, add to job, delete): not a ghost change.
function gplHold(fn) { GPLW.hold++; try { return fn(); } finally { GPLW.hold--; } }
// The undo step just made is the job before the change: compare, once per step. mutate (step: true) always made one; a
// drag that keeps its own undo step pushes it and saves, so save() looks for an undo list longer than when last seen.
function gplCowStep(step) {
  if (typeof undoStack === 'undefined') return 0;
  const len = undoStack.length, isNew = step || len > GPLW.len; GPLW.len = len;
  if (!isNew || typeof ui !== 'object' || !ui || !ui.gplDraw || GPLW.hold) return 0;
  const top = undoStack[len - 1]; if (!top) return 0;
  let before; try { before = JSON.parse(top); } catch (_) { return 0; }
  return gplFull(() => gplCow(before, ui.gplDraw));
}
// Mark the job as it is now as seen (undo, redo, drawing into an option starts): nothing to compare.
function gplCowSeen() { GPLW.len = typeof undoStack !== 'undefined' ? undoStack.length : 0; }
function gplCow(before, n) {
  if (!n || !before || !Array.isArray(before.rooms)) return 0;
  const B = new Map(before.rooms.map(r => [r && r.id, r])), remap = {};
  let changed = 0, gone = 0;
  ((S && S.rooms) || []).forEach(r => { const rb = B.get(r.id); if (!rb) return; GPL_KEYS.forEach(k => {
    const a = r[k], ab = rb[k]; if (!Array.isArray(a) || !Array.isArray(ab)) return;
    const now = new Map(a.filter(x => x && x.id).map(x => [x.id, x])), was = new Map(ab.filter(x => x && x.id).map(x => [x.id, x]));
    // A piece of the job and its automatic end panel pieces are one family: a change to either is a change to both.
    const isJob = x => !!x && !x.gplan && !gplOutOf(x).includes(n);
    const roots = new Map(); // root id -> { b: root before, bp: pieces before }
    ab.forEach(x => {
      if (!x || !x.id) return;
      const rid = x.autoOf && was.has(x.autoOf) ? x.autoOf : x.id, rb0 = was.get(rid);
      if (!isJob(rb0)) return;
      const nx = now.get(x.id);
      if (nx && (nx.gplan || (rid === x.id && gplOutOf(nx).includes(n)))) return; // put in an option, or given way, by hand
      if (gplSig(nx) === gplSig(x)) return;
      roots.set(rid, true);
    });
    if (!roots.size) return;
    const fam = rid => ({ b: was.get(rid), bp: ab.filter(x => x && x.autoOf === rid), c: now.get(rid), cp: a.filter(x => x && x.autoOf === rid) });
    const swap = new Map(), tail = [];
    roots.forEach((_, rid) => {
      const f = fam(rid), orig = f.b;
      // 0.64.667 (Ayden 2026-12-22: "why not just a portion"): changed, with its automatic pieces as they were: the option
      // keeps only the settings that changed (orig.gplChg[n], on top of what it changed before) and the job item is put
      // back as it was. A change that moves its automatic pieces (end panels follow a resize) still makes a copy.
      const same = (A, B) => A.length === B.length && A.every(p => { const q = B.find(x => x.id === p.id); return q && gplSig(q) === gplSig(p); });
      if (f.c && !gplOutOf(orig).includes(n) && same(f.bp, f.cp)) {
        const chg = { ...((orig.gplChg || {})[n] || {}) }, skip = new Set(['id', 'num', 'gplan', 'gplOut', 'gplChg']);
        new Set([...Object.keys(orig), ...Object.keys(f.c)]).forEach(k => {
          if (skip.has(k)) return;
          const a0 = JSON.stringify(orig[k]), a1 = JSON.stringify(f.c[k]); if (a0 === a1) return;
          chg[k] = f.c[k] === undefined ? null : JSON.parse(a1);
        });
        orig.gplChg = { ...(orig.gplChg || {}), [n]: chg };
        swap.set(f.c, [orig]); changed++; return;
      }
      orig.gplOut = [...gplOutOf(orig), n].join(', ');
      if (!f.c) {
        // Deleted: the job keeps it (and its pieces), the option takes it out.
        tail.push(orig, ...f.bp.filter(p => !now.has(p.id))); gone++; return;
      }
      // Changed: the change is the option's copy; the job gets the piece back as it was.
      const nid = uid(String(rid).split('-')[0] || 'g'), copy = f.c;
      remap[rid] = nid;
      copy.id = nid; copy.gplan = n; delete copy.gplOut;
      const pm = {};
      f.cp.forEach(p => { const pid = uid(String(p.id).split('-')[0] || 'g'); pm[p.id] = pid; remap[p.id] = pid; p.id = pid; p.autoOf = nid; p.gplan = n; delete p.gplOut; });
      if (copy.pItems) Object.keys(copy.pItems).forEach(e => { if (pm[copy.pItems[e]]) copy.pItems[e] = pm[copy.pItems[e]]; else delete copy.pItems[e]; });
      if (copy.pItems && !Object.keys(copy.pItems).length) delete copy.pItems;
      swap.set(copy, [orig, copy]);
      const bpById = new Map(f.bp.map(p => [p.id, p]));
      f.cp.forEach(p => { const o = Object.keys(pm).find(id => pm[id] === p.id); const bo = o && bpById.get(o); swap.set(p, bo ? [bo, p] : [p]); if (bo) bpById.delete(o); });
      bpById.forEach(p => tail.push(p)); // a panel piece deleted with the change: the job keeps it
      changed++;
    });
    const res = []; a.forEach(x => { const s = swap.get(x); if (s) res.push(...s); else res.push(x); });
    a.splice(0, a.length, ...res, ...tail);
  }); });
  // Anything new is the option's (a drag that made a piece: a split molding run, a top piece).
  ((S && S.rooms) || []).forEach(r => { const rb = B.get(r.id); if (!rb) return; GPL_KEYS.forEach(k => {
    const ids = new Set((rb[k] || []).map(x => x && x.id)); (r[k] || []).forEach(x => { if (x && x.id && !ids.has(x.id) && !x.gplan && !x.autoOf) { x.gplan = n; changed++; } });
  }); });
  if (!changed && !gone) return 0;
  gplEnsure(n);
  if (ui.sel && remap[ui.sel.id]) ui.sel = { ...ui.sel, id: remap[ui.sel.id] };
  if (Array.isArray(ui.multi)) ui.multi = ui.multi.map(id => remap[id] || id);
  if (typeof attachRoom === 'function') attachRoom(S);
  return changed + gone;
}

/* ---------- Job changes ---------- */
function gplRename(from, to) {
  to = String(to || '').trim(); if (!to || to === from) return;
  if (gplNames().includes(to)) { flash(`There is already an option called ${to}`); return; }
  gplHold(() => mutate(() => {
    gplItems(from).forEach(o => {
      if (o.x.gplan === from) o.x.gplan = to;
      if (o.x.gplChg && o.x.gplChg[from]) o.x.gplChg = Object.fromEntries(Object.entries(o.x.gplChg).map(([k, val]) => [k === from ? to : k, val]));
    });
    gplOutItems(from).forEach(o => { o.x.gplOut = gplOutOf(o.x).map(x => (x === from ? to : x)).join(', '); });
    S.job.gpl = gplReg().map(g => (g.n === from ? { ...g, n: to } : g));
    (S.job.whatIf || []).forEach(o => {
      if (o.k === 'gplan' && o.v === from) o.v = to;
      if (o.grp) o.grp = String(o.grp).split(',').map(x => x.trim()).map(x => (x === from ? to : x)).join(', ');
    });
    if (S.job.wiPicOff) S.job.wiPicOff = S.job.wiPicOff.map(x => (x === 'g:' + from ? 'g:' + to : x));
    if (S.job.gplPicOff) S.job.gplPicOff = S.job.gplPicOff.map(x => (x === 'g:' + from ? 'g:' + to : x));
    if (ui.gplDraw === from) ui.gplDraw = to;
  }));
}
// 0.64.746: on = shown and on; the shown options that clash with it wait (stay choices in Walk, off in the drawings).
function gplShowSet(n, on) {
  mutate(() => {
    gplEnsure(n); const m = on ? gplClashMap()[n] : null;
    S.job.gpl = gplReg().map(g => {
      if (g.n === n) { const { hide, wait, ...o } = g; return on ? o : { ...o, hide: true }; }
      return m && m.has(g.n) && !g.hide ? { ...g, wait: true } : g;
    });
  });
}
function gplShowAll(on) { mutate(() => { gplNames().forEach(gplEnsure); S.job.gpl = gplReg().map(g => (on ? (({ hide, ...o }) => o)(g) : (({ wait, ...o }) => ({ ...o, hide: true }))(g))); }); }
function gplOneSet(n, v) {
  v = String(v || '').replace(/,/g, ' ').trim();
  mutate(() => { gplEnsure(n); S.job.gpl = gplReg().map(g => (g.n !== n ? g : v ? { ...g, one: v } : (({ one, ...o }) => o)(g))); });
}
// The words on an option's show button: shown and on, shown but off while another is on, or hidden.
function gplState(n, live = gplLiveSets()) {
  if (!gplShown(n)) return { on: false, word: 'hidden', tip: 'Hidden everywhere. Click to show it.' };
  if (live.includes(n)) return { on: true, word: 'shown', tip: 'Shown in the drawings, 3D and walk files (print shows it only on its Before and after pages). Click to hide it.' };
  const by = (gplClashMap()[n] ? [...gplClashMap()[n]] : []).filter(x => live.includes(x));
  return { on: false, wait: true, word: `off while ${by.join(', ') || 'another'} is on`, tip: `A choice in Walk and walk files, off in the drawings while ${by.join(', ') || 'another option'} is on (they would stand in the same place). Click to show this one instead.` };
}
// Make the option's items part of the job (it is sold), or delete the option with everything in it. Undo brings either back.
function gplDrop(n, keepItems) {
  const N = gplCount(n);
  gplHold(() => mutate(() => {
    // Sold: its items join the job and the pieces it stood in for leave it. Deleted: those pieces simply stay in the job.
    const outs = gplOutItems(n), gone = new Set(keepItems ? outs.filter(o => gplOutOf(o.x).length === 1).map(o => o.x) : []);
    outs.forEach(o => { if (gone.has(o.x)) return; const l = gplOutOf(o.x).filter(x => x !== n); if (l.length) o.x.gplOut = l.join(', '); else delete o.x.gplOut; });
    if (gone.size) { const ids = new Set([...gone].map(x => x.id)); (S.rooms || []).forEach(r => GPL_KEYS.forEach(k => { if (Array.isArray(r[k])) r[k] = r[k].filter(x => !(x && (gone.has(x) || (x.autoOf && ids.has(x.autoOf))))); })); }
    // 0.64.667: a portion change joins the job (the item takes those settings), or simply goes.
    gplChgItems(n).forEach(o => {
      if (keepItems) { const v = gplChgItem(o.x, new Set([n])), keepChg = o.x.gplChg, idx = o.r[o.k].indexOf(o.x); delete v.gplan; const rest = { ...keepChg }; delete rest[n]; if (Object.keys(rest).length) v.gplChg = rest; if (o.x.gplOut) v.gplOut = o.x.gplOut; if (idx >= 0) o.r[o.k][idx] = v; }
      else { delete o.x.gplChg[n]; if (!Object.keys(o.x.gplChg).length) delete o.x.gplChg; }
    });
    if (keepItems) gplItems(n).forEach(o => { if (o.x.gplan === n) delete o.x.gplan; });
    else (S.rooms || []).forEach(r => GPL_KEYS.forEach(k => { if (Array.isArray(r[k]) && r[k].some(x => x && x.gplan === n)) r[k] = r[k].filter(x => !(x && x.gplan === n)); }));
    S.job.gpl = gplReg().filter(g => g.n !== n); if (!S.job.gpl.length) delete S.job.gpl;
    if (S.job.whatIf) { S.job.whatIf = S.job.whatIf.filter(o => !(o.k === 'gplan' && o.v === n)); if (!S.job.whatIf.length) delete S.job.whatIf; }
    if (ui.gplDraw === n) ui.gplDraw = null;
  }));
  if (ui.sel && !cab(ui.sel.id) && ui.sel.type === 'cab') ui.sel = null;
  flash(keepItems ? `${n}: ${N} item${N === 1 ? '' : 's'} now in the job and its price` : `${n} deleted with its ${N} item${N === 1 ? '' : 's'}. Undo brings it back.`);
}
function gplDrawInto(n) {
  if (n && !gplNames().includes(n)) gplHold(() => mutate(() => gplEnsure(n)));
  ui.gplDraw = n || null; gplCowSeen();
  if (n && !gplShown(n)) gplShowSet(n, true);
  render();
  flash(n ? `Ghost mode ${n}: what you add or change now goes in this option, the job stays as it is` : 'Drawing the job again');
}

/* ---------- Screens ---------- */
const gplPrice = () => {
  try {
    const ps = typeof priceSheet === 'function' ? priceSheet() : null; if (!ps || typeof wiGroupPrices !== 'function') return {};
    const q = priceJob(ps), out = {};
    wiGroupPrices(ps, q).forEach(G => { if (G.q) out[G.g] = G; });
    return out;
  } catch (_) { return {}; }
};
// Ghost options card: Job tab and Pricing › Quote.
// 0.64.558 (Ayden 2026-12-18: "I dont want all these options here, those a lot of them were job specific not print
// template"): whether a ghost option gets Before and after pages in Print is the job's, so its tick is here with the
// option (S.job.gplPicOff, unchanged), not in Print's preset settings.
const gplPicTick = n => `<label class="checkrow gpl-pic" title="Print's Ghost options before and after pages show this option"><input type="checkbox" class="gpl-pick" data-id="${esc('g:' + n)}"${(S.job.gplPicOff || []).includes('g:' + n) ? '' : ' checked'}> Print pictures</label>`;
document.addEventListener('change', e => {
  const t = e.target; if (!t.classList || !t.classList.contains('gpl-pick')) return;
  mutate(() => { const off = new Set(S.job.gplPicOff || []); if (t.checked) off.delete(t.dataset.id); else off.add(t.dataset.id); if (off.size) S.job.gplPicOff = [...off]; else delete S.job.gplPicOff; });
});
function gplCard() {
  const names = gplNames(), P = names.length ? gplPrice() : {}, live = gplLiveSets(), ones = [...new Set(names.map(gplOneOf).filter(Boolean))];
  const rows = names.map(n => {
    const st = gplState(n, live), N = gplCount(n), G = P[n], drawing = ui.gplDraw === n;
    return `<tr data-gpl="${esc(n)}"${drawing ? ' class="gpl-drawing"' : ''}>
      <td><button class="btn sm${st.on ? ' on' : ''}" data-act="gpl-show" data-id="${esc(n)}" aria-pressed="${st.on}" title="${esc(st.tip)}">${icon(st.on || st.wait ? 'eye' : 'eyeoff')}${st.on ? 'Shown' : st.wait ? 'Off' : 'Hidden'}</button></td>
      <td><input class="gpl-name" data-gpl-f="name" value="${esc(n)}" aria-label="Option name"></td>
      <td><input class="gpl-one" data-gpl-f="one" value="${esc(gplOneOf(n))}" list="gpl-ones" placeholder="" aria-label="One at a time group" title="Options with the same word here are one at a time: turning one on turns the others off. Options that change the same piece already are."></td>
      <td class="n">${N}</td>
      <td class="n">${G ? `<b>${wiSigned(G.diff)}</b>` : ''}</td><td class="n">${G ? money(G.total) : ''}</td>
      <td class="row-actions"><button class="btn sm${drawing ? ' primary' : ''}" data-act="gpl-draw" data-id="${drawing ? '' : esc(n)}" aria-pressed="${drawing}" title="${drawing ? 'Stop: what you add or change goes in the job again' : 'Ghost mode: what you add, move, change or delete from now on goes in this option, the job stays as it is'}">${icon(drawing ? 'check' : 'plus')}${drawing ? 'Done' : 'Ghost mode'}</button>
        ${gplPicTick(n)}<button class="btn sm" data-act="gpl-real" data-id="${esc(n)}" title="The customer took it: its items become part of the job and its price">${icon('check')}Add to job</button>
        <button class="btn sm danger" data-act="gpl-del" data-id="${esc(n)}" title="Delete this option and everything drawn in it">${icon('trash')}</button></td></tr>`;
  }).join('');
  return `<div class="psec box gpl-card"><div class="sechead teal">${icon('eye')}<span>Ghost options</span></div>
    <div class="note">Draw what the customer could add (an island, a hutch, panels) without it being in the job. A ghost option is left out of the price, cut list and CNC files, and priced only as its own What if group. Shown options are drawn in the plan, elevations and 3D, and can be turned on and off in Walk and walk files; hidden ones show nowhere. Options that would stand in the same place are one at a time: turning one on turns the others off. Print leaves every option out except on its Before and after pages.</div>
    ${names.length ? `<table class="t gpl-t"><thead><tr><th></th><th>Option</th><th title="Options with the same word are one at a time">One at a time</th><th class="r">Items</th><th class="r">Difference</th><th class="r">With it</th><th></th></tr></thead><tbody>${rows}</tbody></table><datalist id="gpl-ones">${ones.map(o => `<option value="${esc(o)}">`).join('')}</datalist>` : ''}
    <div class="row-actions"><button class="btn" data-act="gpl-new">${icon('plus')}New ghost option</button>${names.length > 1 ? `<button class="btn" data-act="gpl-all" data-id="1">${icon('eye')}Show all</button><button class="btn" data-act="gpl-all" data-id="0">${icon('eyeoff')}Hide all</button>` : ''}</div></div>`;
}
// 0.64.554: Room tab, next to Furniture (Ayden 2026-12-18: "it needs to be in room, like right next to the furniture turn offs"): each
// option shown or hidden with one click (the same switch as the Job tab card: S.job.gpl, every room), how many of its
// items are in this room, and drawing into one. Prices, Add to job and Delete stay on the Job tab card.
function gplRoomBox() {
  const names = gplNames(), r = curRoom(), live = gplLiveSets();
  const rows = names.map(n => {
    const st = gplState(n, live), here = r ? gplItems(n, r).filter(o => !o.x.autoOf).length : 0, drawing = ui.gplDraw === n;
    return `<div class="row-actions gpl-room"><button class="btn${st.on ? ' on' : ''}" data-act="gpl-show" data-id="${esc(n)}" aria-pressed="${st.on}" title="${esc(st.tip)}">${icon(st.on || st.wait ? 'eye' : 'eyeoff')}${esc(n)}: ${esc(st.word)}</button><span class="muted">${here ? `${here} here` : 'none in this room'}</span>${gplPicTick(n)}<button class="btn sm${drawing ? ' primary' : ''}" data-act="gpl-draw" data-id="${drawing ? '' : esc(n)}" aria-pressed="${drawing}">${icon(drawing ? 'check' : 'plus')}${drawing ? 'Done' : 'Ghost mode'}</button></div>`;
  }).join('');
  const anyOn = names.some(gplShown), anyOff = names.some(n => !gplShown(n));
  return `<div class="psec box">${secHead('eye', 'Ghost options', 'teal')}${rows}
    <div class="row-actions">${names.length > 1 && anyOn ? `<button class="btn sm" data-act="gpl-all" data-id="0">${icon('eyeoff')}Hide all</button>` : ''}${names.length > 1 && anyOff ? `<button class="btn sm" data-act="gpl-all" data-id="1">${icon('eye')}Show all</button>` : ''}<button class="btn sm" data-act="gpl-new">${icon('plus')}New ghost option</button></div>
    <div class="note show">${names.length ? 'Shown or hidden in every room: plan, elevations, 3D and walk files (print only on its Before and after pages). Never in the job price; each is its own What if (prices, Add to job and Delete on the Job tab).' : 'What the customer could add or change (an island, a hutch, a wider range wall), drawn but kept out of the job and its price.'} New ghost option starts ghost mode: add, move, change or delete anything and it goes in the option, the job stays as it is.</div></div>`;
}
// Item panel (quick.js): which option the item is in.
function gplItemField(c) {
  if (!c || c.autoOf) return '';
  const names = gplNames();
  // 0.64.667: the options that change a portion of this job item, and which settings.
  const chg = gplChgOf(c).map(n => `<div class="note">Ghost option ${esc(n)} changes ${esc(Object.keys(c.gplChg[n] || {}).join(', ') || 'nothing')} here; the rest follows this item.${gplShown(n) ? '' : ' Hidden.'}</div>`).join('');
  return chg + `<label class="f wide gpl-item"><span>Ghost option</span><input data-gpl-item="${esc(c.id)}" list="gpl-names" value="${esc(c.gplan || '')}" placeholder="None: part of the job" aria-label="Ghost option"><datalist id="gpl-names">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist></label>
    ${c.gplan ? `<div class="note">In ghost option ${esc(c.gplan)}: not in the job's price, cut list or CNC files.${gplShown(c.gplan) ? '' : ' Hidden.'}</div>` : `<label class="f wide gpl-item"><span>Gives way to option</span><input data-gpl-out="${esc(c.id)}" list="gpl-names" value="${esc(c.gplOut || '')}" placeholder="None" aria-label="Ghost option this piece gives way to" title="A ghost option that stands in for this piece: while that option is shown (or tried on the quote) this piece is left out, so the option's pieces take its place. The job keeps it."></label>`}`;
}
// Right-click menu items for these items (one or several).
function gplCtxItems(ids) {
  const xs = gplPick(ids).filter(x => !x.autoOf); if (!xs.length) return '';
  const it = (act, d, l) => `<button role="menuitem" data-act="${act}" data-id="${esc(d)}">${l}</button>`, all = xs.length > 1 ? ` all ${xs.length}` : '';
  if (xs.every(x => x.gplan)) return it('gpl-out', ids.join(' '), `Put${all} back in the job`);
  const to = ui.gplDraw || gplNames()[0];
  // 0.64.623: ghost mode from the piece itself: change it (move, resize, restyle, delete) and the job keeps it as it is.
  const mode = ui.gplDraw ? '' : it('gpl-new', '', `Change${xs.length > 1 ? ' these' : ' this'} in a new ghost option`);
  return mode + (to ? it('gpl-in', to + '\n' + ids.join(' '), `Put${all} in ghost option ${esc(to)}`) : '') + it('gpl-in', '\n' + ids.join(' '), `Put${all} in a new ghost option`);
}
// The bar over the drawing while an option is drawn into.
function gplBar() {
  let b = document.getElementById('gplbar');
  if (!ui.gplDraw || ui.tab !== 'room') { if (b) b.hidden = true; return; }
  if (!b) { b = document.createElement('div'); b.id = 'gplbar'; document.body.appendChild(b); }
  b.hidden = false;
  setHTML(b, `${icon('eye')}<span>Ghost mode: <b>${esc(ui.gplDraw)}</b>. Add, move, change or delete anything: it goes in this option and the job stays as it is.</span><button class="btn sm primary" data-act="gpl-draw" data-id="">Done</button>`);
}

function gplAct(a, id) {
  switch (a) {
    case 'gpl-new': gplDrawInto(gplFreeName()); return true;
    case 'gpl-draw': gplDrawInto(id || null); return true;
    // 0.64.746: an option waiting behind one it clashes with comes on (and that one waits).
    case 'gpl-show': gplShowSet(id, !gplShown(id) || !gplLiveSets().includes(id)); return true;
    case 'gpl-all': gplShowAll(id === '1'); return true;
    case 'gpl-real': gplDrop(id, true); return true;
    case 'gpl-del': gplDrop(id, false); return true;
    case 'gpl-in': { const [n, list] = String(id).split('\n'); gplSet(list.split(' ').filter(Boolean), n || gplFreeName()); return true; }
    case 'gpl-out': gplSet(String(id).split(' ').filter(Boolean), ''); return true;
  }
  return false;
}
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset && el.dataset.gplItem !== undefined) { gplSet([el.dataset.gplItem], el.value.trim()); return; }
  if (el.dataset && el.dataset.gplOut !== undefined) { const v = el.value.trim(), id = el.dataset.gplOut; gplFull(() => mutate(() => { gplPick([id]).filter(x => !x.autoOf).forEach(x => { if (v) x.gplOut = v; else delete x.gplOut; }); gplOutOf({ gplOut: v }).forEach(gplEnsure); })); return; }
  const f = el.closest && el.closest('[data-gpl-f]'), tr = f && f.closest('[data-gpl]');
  if (tr && f.dataset.gplF === 'name') gplRename(tr.dataset.gpl, f.value);
  if (tr && f.dataset.gplF === 'one') gplOneSet(tr.dataset.gpl, f.value);
});

/* ---------- 3D ---------- */
// The room as drawn, then each shown option standing in it, in a group of its own (view3d.js roomScene3).
function gplScene3(v, o) {
  const keep = gplTrySet();
  const names = GPL.none || typeof roomItems3 !== 'function' ? [] : gplShownSets().filter(n => !(keep && keep.has(n)) && (gplItems(n, curRoom()).length || gplOutItems(n, curRoom()).length));
  const swap = new Set([...(keep || []), ...names]);
  // 0.64.606 (Ayden 2026-12-19, Covered Bridge banquette: the fridge bench seat ran over the job seat's cushion "instead
  // of ... exactly in the corner"): a job top that meets a shown option's top takes another shape with it in (mitered into
  // it). Such tops are drawn with the option, and as the job has them in the hidden group shown when it is off.
  const touched = gplTopsTouched(keep, names, swap);
  GPL.skipTop = touched.all.size ? touched.all : null;
  // The room as drawn with the pieces the shown options stand in for left out (gplOut)...
  try { gplOnly(keep, () => roomSceneBase3(v, o), swap); } finally { GPL.skipTop = null; }
  if (!names.length) return;
  const L = layers3d(), pts = []; S.walls.forEach(w => pts.push([w.x1, w.y1], [w.x2, w.y2]));
  // 0.64.595 (Ayden 2026-12-19: "when i turn on ghost mode i want to see it without it having a clear look", "full
  // opacity"): a shown option is drawn solid, like the job, in every 3D view (was see-through in plain 3D, 0.64.528).
  // 0.64.606: with every shown option in, so two shown options meet as they do on the plan (one seat mitered into the other).
  // 0.64.746: each option is drawn with its own changes only (two options that change one hood are two hoods, one at a
  // time: gplClashMap), and in two batches, its own new pieces first so the space they take can be measured.
  const M = gplClashMap(), own = {}, subOf = new Map(), groups = {};
  names.forEach(n => {
    const keepN = new Set([...swap].filter(x => x === n || !(M[n] && M[n].has(x))));
    gplOnly(keepN, () => {
      const mine = gplItems(n, curRoom()), ids = new Set(mine.filter(q => q.x.gplan === n).map(q => q.x.id)), chg = new Set(mine.filter(q => q.x.gplan !== n).map(q => q.x.id)), n0 = v.root.children.length;
      S.cabinets.forEach(c => { if (c.autoOf && ids.has(c.autoOf)) ids.add(c.id); if (c.autoOf && chg.has(c.autoOf)) chg.add(c.id); });
      (touched.by[n] || []).forEach(k => ids.add('top:' + k));
      if (ids.size) { roomItems3(v, L, pts, ids); gplSoffits3(v, ids); }
      const n1 = v.root.children.length;
      if (chg.size) { roomItems3(v, L, pts, chg); gplSoffits3(v, chg); }
      const add = v.root.children.slice(n0); if (!add.length) return;
      own[n] = gplBoxes3(v.root.children.slice(n0, n1));
      const g = new THREE.Group(); g.userData.gpl = n; add.forEach(x => g.add(x)); v.root.add(g); groups[n] = g;
    }, swap);
    // The job's pieces it stands in for, each once for every option it gives way to (below).
    gplOnly(keep, () => [...gplOutItems(n, curRoom()), ...gplChgItems(n, curRoom())].forEach(q => { const l = subOf.get(q.x.id) || []; if (!l.includes(n)) l.push(n); subOf.set(q.x.id, l); }));
    // ...and the job tops it reshapes, as the job has them (in the same kind of hidden group).
    if ((touched.by[n] || []).length) gplOnly(keep, () => {
      const n0 = v.root.children.length; roomItems3(v, L, pts, new Set(touched.by[n].map(k => 'top:' + k)));
      const add = v.root.children.slice(n0); if (!add.length) return;
      const g = new THREE.Group(); g.userData.gplSub = n; g.visible = false; add.forEach(x => g.add(x)); v.root.add(g);
    }, swap);
  });
  // The job's pieces the shown options stand in for, in a hidden group for each set of options they give way to, so Walk
  // and walk files put them back when every one of those options is switched off there (walk3d.js gplGroupVis).
  const byKey = new Map(); subOf.forEach((l, id) => { const k = l.join(','); if (!byKey.has(k)) byKey.set(k, new Set()); byKey.get(k).add(id); });
  byKey.forEach((ids, k) => gplOnly(keep, () => {
    S.cabinets.forEach(c => { if (c.autoOf && ids.has(c.autoOf)) ids.add(c.id); });
    const n0 = v.root.children.length; roomItems3(v, L, pts, ids); gplSoffits3(v, ids);
    const add = v.root.children.slice(n0); if (!add.length) return;
    const g = new THREE.Group(); g.userData.gplSub = k.split(',')[0]; g.userData.gplSubOf = k; g.visible = false; add.forEach(x => g.add(x)); v.root.add(g);
  }));
  // What clashes: from the job (M), and the options whose own new pieces take the same space.
  const C = {}; names.forEach(n => { C[n] = new Set(M[n] || []); });
  names.forEach((a, i) => names.slice(i + 1).forEach(b => { if (own[a] && own[b] && gplBoxesMeet(own[a], own[b])) { C[a].add(b); C[b].add(a); } }));
  // On: as the drawings have them (gplLive), and of two that only meet in space, the first.
  const on = [], live = gplLiveSets();
  [...names.filter(n => live.includes(n)), ...names.filter(n => !live.includes(n))].forEach(n => { if (live.includes(n) && !on.some(o => C[n].has(o))) on.push(n); });
  names.forEach(n => { const g = groups[n]; if (!g) return; if (C[n].size) g.userData.gplClash = [...C[n]].join(','); if (!on.includes(n)) g.userData.gplWait = true; });
  if (typeof gplGroupVis === 'function') gplGroupVis(v.root, n => !on.includes(n));
}
// 0.64.746: the boxes of the meshes just drawn (world, inches), and whether two options' pieces take the same space: a
// piece of one inside a piece of the other by a third of the smaller (a box grown 1/8" all round, so flat strips count).
function gplBoxes3(objs) {
  const out = []; if (typeof THREE === 'undefined') return out;
  objs.forEach(o => { o.updateMatrixWorld(true); o.traverse(m => { if (!m.isMesh || !m.geometry || out.length > 400) return; const b = new THREE.Box3().setFromObject(m); if (!b.isEmpty()) out.push(b.expandByScalar(0.125)); }); });
  return out;
}
function gplBoxesMeet(A, B) {
  const vol = b => Math.max(0, b.max.x - b.min.x) * Math.max(0, b.max.y - b.min.y) * Math.max(0, b.max.z - b.min.z);
  return A.some(a => B.some(b => { if (!a.intersectsBox(b)) return false; const i = a.clone().intersect(b); return vol(i) > Math.min(vol(a), vol(b)) / 3; }));
}
// 0.64.623: an option's soffits (or the job's soffits it stands in for), drawn like the room's own (view3d.js
// roomSceneBase3 keeps how it drew them in v.sof3: the walls' look, edges, cutaway).
function gplSoffits3(v, ids) {
  if (!v.sof3 || typeof soffits3 !== 'function' || !(S.soffits || []).some(s => s && ids.has(s.id))) return;
  soffits3(v, v.sof3.wallMat, v.sof3.edges, v.sof3.cutaway, ids);
}
// The job's tops (not an option's) that take another shape when shown option n is in: by option, and all of them.
function gplTopsTouched(keep, names, swap) {
  const out = { by: {}, all: new Set() }; if (!names.length || typeof countertopRuns !== 'function') return out;
  const sig = r => JSON.stringify([r.wall, r.side, r.start, r.end, r.ovS, r.ovE, r.depth, r.back, r.poly || null, r.ssS, r.ssE, r.wfS, r.wfE, r.bsSegs || null]);
  const base = new Map(gplOnly(keep, () => countertopRuns().filter(r => r.on), swap).map(r => [r.key, sig(r)]));
  names.forEach(n => {
    const mineN = new Set(gplItems(n, curRoom()).map(q => q.x.id)), ks = [];
    gplOnly(new Set([...(keep || []), n]), () => countertopRuns().filter(r => r.on), swap).forEach(r => {
      if ((r.generic && mineN.has(r.generic)) || (r.cabs && r.cabs.length && r.cabs.every(id => mineN.has(id)))) return;
      if (base.has(r.key) && !out.all.has(r.key) && base.get(r.key) !== sig(r)) { ks.push(r.key); out.all.add(r.key); }
    });
    if (ks.length) out.by[n] = ks;
  });
  return out;
}

/* ---------- What the job is, and what the drawings show ---------- */
// The job (no option in): its price, parts, files and print. The drawings (plan, elevation): the options shown.
['priceJob', 'allParts', 'exportData', 'renderCutlist', 'renderExport', 'cncPartFile', 'showLabels', 'dashCSV', 'scheduleSummary', 'renderJob', 'mpPages'].forEach(k => {
  const f = typeof window[k] === 'function' ? window[k] : null; if (!f) return;
  // 0.64.631 (Ayden 2026-12-21: "pricing still loads very slow", "most of the tabs load very slow"): the job as it is priced,
  // cut or printed is worked out in one neighbour window (layout.js nearWindow), as the screen already was. Outside a screen
  // draw every cabinet walked its whole room again for each end, panel, filler and front (the same answers, 5 to 7 times
  // slower): the Quote check worked out after a job opens, What if prices, Print and the cut files all ran that way.
  window[k] = function () { const a = arguments; return gplAsJob(() => nearWindow(() => f.apply(this, a))); };
});
// 0.64.631 (Ayden 2026-12-21: "pricing still loads very slow", "most of the tabs load very slow"): the job's price is kept
// while nothing it is priced from changes. Pricing, the Job tab, Print, What if and the Quote check each priced the whole
// job again on every visit (Refuge 0.6 s each time, the same answer). Kept by everything the price is worked out from (the
// job, the price levels, installers, shop settings and libraries, every save of them: DATA_STAMP, jobRev) and by the very
// same room and cabinet objects (an undo or a reopened job is a new job). Never kept while an option or part is being tried.
const PJ_MEMO = { k: null, refs: null, q: null };
function pjRefs() { const o = [S]; (S.rooms || []).forEach(r => { o.push(r, r.cabinets); (r.cabinets || []).forEach(c => o.push(c)); }); return o; }
function pjKey(ps) {
  try {
    return JSON.stringify([ps, S, (typeof PRICES !== 'undefined' ? PRICES : null), (typeof INSTALLERS !== 'undefined' ? INSTALLERS : null), (typeof shopSetVals !== 'undefined' ? shopSetVals : null), (typeof hoodStdVals !== 'undefined' ? hoodStdVals : null), (typeof METHODS !== 'undefined' ? METHODS : null), (typeof PARAM_LIB !== 'undefined' ? PARAM_LIB : null), (typeof RULES !== 'undefined' ? RULES : null), (typeof DECOR_LIB !== 'undefined' ? DECOR_LIB : null), (typeof CNC_LIB !== 'undefined' ? CNC_LIB : null), (typeof OP_TEMPLATES !== 'undefined' ? OP_TEMPLATES : null), (typeof DATA_STAMP !== 'undefined' ? DATA_STAMP : null), (typeof jobRev !== 'undefined' ? jobRev : null)]);
  } catch (_) { return null; }
}
const pjTrying = () => !!(gplTry || (typeof WI_DEPTH === 'number' && WI_DEPTH > 0) || (typeof frontTry !== 'undefined' && frontTry) || (typeof partTry !== 'undefined' && partTry)
  || (typeof topTry !== 'undefined' && topTry) || (typeof wiOutTry !== 'undefined' && wiOutTry));
if (typeof window.priceJob === 'function') {
  const f = window.priceJob;
  window.priceJob = function (ps) {
    if (arguments.length !== 1 || pjTrying()) return f.apply(this, arguments);
    const k = pjKey(ps), refs = pjRefs();
    if (k && PJ_MEMO.k === k && PJ_MEMO.refs.length === refs.length && PJ_MEMO.refs.every((x, i) => x === refs[i])) return PJ_MEMO.q;
    // Kept by the inputs as they are after pricing: the first price of a job fills in defaults it was missing (door style
    // rates, price level lines), so the inputs before it never come again.
    const q = f.call(this, ps), k2 = k && pjKey(ps);
    if (k2) { PJ_MEMO.k = k2; PJ_MEMO.refs = refs; PJ_MEMO.q = q; }
    return q;
  };
}
['renderPlan', 'renderElev', 'hitCabs'].forEach(k => {
  const f = typeof window[k] === 'function' ? window[k] : null; if (!f) return;
  window[k] = function () { return gplAsShown(() => f.apply(this, arguments)); };
});
