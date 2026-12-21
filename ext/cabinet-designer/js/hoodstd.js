/* ---------- Hood standard: how every hood is built, kept when its look changes ----------
   0.64.472 (Ayden 2026-12-16: "set a base standard for every hood so even when i change the look certain aspects stay",
   "more of how its built", "make one and then set it as a standard").
   Before this, picking another hood style (hoodSetStyle) or the bead groove switch threw away every Mozaik setting on the
   hood, the build ones (kerfs, dados, slop, tool sizes, top on, where the bottom sits) along with the look ones.
   Now one set of keys, HOOD_BUILD, says which Mozaik settings are how a hood is BUILT (never its size, shape or face):
   - Hood tab › Hood standard › "Make this hood the standard" saves this hood's build settings for the shop (Hub storage,
     like Product rules), with the hood's name. Settings › Product rules › Hoods lists them; any line can be taken out.
   - A new hood (newCab: over a range, from the library, from a bid) starts on the standard.
   - A style change (hoodRestyle, the one path for hoodSetStyle and the bead groove switch) keeps the hood's own build
     settings, and the standard fills in the rest. Look settings still start from the new style.
   - Only settings the style's own Mozaik formulas use are put on it (hoodUses), each as Mozaik's own number in c.mozPrm.
   - Product rules › Hoods "Hoods take the hood standard" (rule hoodStd, shop + this job) turns it off for a job; "Put the
     standard on every hood in this job" is the only thing that changes hoods already drawn (one Undo).
   Values are kept as Mozaik sees them: mm for a length, the number itself for yes/no and counts (c.mozPrm holds value/25.4,
   mozRun multiplies back). */
'use strict';
// Mozaik setting (lower case) -> [plain words, kind]. kind: len (a length), yes (on/off), n (a number/choice), pct (Mozaik
// keeps a percent x 25.4, like Kerf depth: 1524 = 60% of the skin).
const HOOD_BUILD = {
  kerfdepth: ['Kerf depth', 'pct'], kerfwidth: ['Kerf width', 'len'], kerfspacing: ['Kerf spacing', 'len'],
  hooddadod: ['Dado depth', 'len'], dadobot: ['Bottom dado', 'len'], dadobotw: ['Bottom dado width', 'len'], dadotopw: ['Top dado width', 'len'],
  hoodbotdadod: ['Bottom dado depth', 'len'], pardado: ['Partition dado', 'len'], pardadow: ['Partition dado width', 'len'], fixshdadow: ['Fixed shelf dado width', 'len'],
  bkdado: ['Back dado in from the back', 'len'], bkdadow: ['Back dado width', 'len'], bkdadotopw: ['Back dado width, top', 'len'], bkdadobotw: ['Back dado width, bottom', 'len'],
  bkrecess: ['Back set in', 'len'], bkrecessw: ['Back set in', 'len'], backs: ['Back on', 'yes'],
  dslopw: ['Dado slop, width', 'len'], dslopd: ['Dado slop, depth', 'len'], hslopw: ['Slop between parts', 'len'],
  tongued: ['Tongue depth', 'len'], tonguew: ['Tongue width', 'len'], usecps: ['Joint fasteners on', 'yes'], jointfast1: ['Joint fastener', 'n'],
  blowertooldia: ['Insert cutout tool size', 'len'], hoodblowtooldia: ['Insert cutout tool size', 'len'], hoodcuttooldia: ['Cutout tool size', 'len'], cutouttool1: ['Cutout tool size', 'len'],
  hoodpilot: ['Pilot holes', 'yes'],
  wtop: ['Top on', 'yes'], hbotrec: ['Bottom sits up inside the band', 'len'], hoodbotrec: ['Bottom sits up inside the band', 'len'], hoodbotrecess: ['Bottom sits up inside the band', 'len'],
  hoodbotelev: ['Bottom up from the hood bottom', 'len'], hidebottomskin: ['Skin under the bottom', 'yes'],
  fixedoradj: ['Adjustable shelves (not fixed)', 'yes'], stretcherw: ['Stretcher width', 'len'], wnailw: ['Nailer width', 'len'],
  toeskin: ['Toe skin', 'yes'], skinfe: ['Skinned finished ends', 'yes'], endmitreend: ['Mitred ends', 'yes'],
};
const HOOD_STD_KEY = 'hoodStandard';
let hoodStdVals = null; // { vals: { key: Mozaik value }, from: hood name, at }

async function hoodStdLoad() {
  let v = null;
  try { v = typeof inHub === 'function' && inHub() ? await Hub.storage.get(HOOD_STD_KEY) : JSON.parse(localStorage.getItem(KEY + '.' + HOOD_STD_KEY) || 'null'); } catch (_) {}
  if (v && v.value !== undefined && !v.vals) v = v.value;
  hoodStdVals = v && v.vals && typeof v.vals === 'object' ? { ...v, vals: Object.fromEntries(Object.entries(v.vals).filter(([k, x]) => HOOD_BUILD[k] && isFinite(+x)).map(([k, x]) => [k, +x])) } : null;
}
function hoodStdSave() {
  const v = hoodStdVals || { vals: {} };
  try { localStorage.setItem(KEY + '.' + HOOD_STD_KEY, JSON.stringify(v)); } catch (_) {}
  if (typeof inHub === 'function' && inHub()) return Hub.storage.set(HOOD_STD_KEY, v).catch(() => flash('Could not save the hood standard.'));
  return Promise.resolve();
}
// The standard's settings ({} when there is none).
const hoodStd = () => (hoodStdVals && hoodStdVals.vals) || {};
const hoodStdHas = () => Object.keys(hoodStd()).length > 0;
// Does the open job take the standard (Product rules › Hoods, shop + this job)?
const hoodStdOn = () => hoodStdHas() && (typeof ruleOn !== 'function' || ruleOn('hoodStd'));

// The Mozaik keys a hood style's formulas use, by lower-case name, with the spelling to keep them under.
const hoodUseMemo = new Map();
function hoodUses(def) {
  if (!def) return new Map();
  let m = hoodUseMemo.get(def.key); if (m) return m;
  // Only the formulas (part names, types like TOESKIN and notes are words, and X.th is a part type's thickness).
  const fs = []; const walk = (o, key) => { if (typeof o === 'string') { if (!['n', 't', 'note', 'r'].includes(key)) fs.push(o); } else if (o && typeof o === 'object') Object.entries(o).forEach(([k, v]) => walk(v, Array.isArray(o) ? key : k)); };
  walk(def.parts || [], '');
  m = new Map(); const txt = fs.join('\n'), lib = (typeof MOZ_LIB !== 'undefined' && MOZ_LIB.libs[def.lib]) || {};
  Object.keys(HOOD_BUILD).forEach(k => {
    const own = Object.keys(def.prm || {}).find(x => x.toLowerCase() === k);
    if (own) { m.set(k, own); return; }
    if (new RegExp('\\b' + k + '\\b(?!\\.th)', 'i').test(txt)) m.set(k, Object.keys(lib).find(x => x.toLowerCase() === k) || k);
  });
  hoodUseMemo.set(def.key, m); return m;
}
// The style's own value for a key (what Mozaik uses when the hood doesn't set it).
function hoodBuildDef(def, k) {
  const own = Object.entries(def.prm || {}).find(([x]) => x.toLowerCase() === k); if (own) return +own[1] || 0;
  const lib = (typeof MOZ_LIB !== 'undefined' && MOZ_LIB.libs[def.lib]) || {}, g = Object.entries(lib).find(([x]) => x.toLowerCase() === k);
  return g ? +g[1] || 0 : 0;
}
// A hood's own value for a key (set on it), or undefined.
function hoodBuildOwnVal(c, k) {
  const e = Object.entries(c.mozPrm || {}).find(([x]) => x.toLowerCase() === k); return e ? +e[1] * 25.4 : undefined;
}
// The value the hood is built with now.
function hoodBuildVal(c, k) { const o = hoodBuildOwnVal(c, k); return o !== undefined ? o : hoodBuildDef(mozDef(c.moz), k); }
// Puts one build setting on a hood (Mozaik value); the style's own value leaves the hood unset.
function hoodBuildPut(c, k, v) {
  const d = mozDef(c.moz), name = hoodUses(d).get(k); if (!name) return false;
  const p = {}; Object.entries(c.mozPrm || {}).forEach(([x, y]) => { if (x.toLowerCase() !== k) p[x] = y; });
  if (Math.abs(+v - hoodBuildDef(d, k)) > 1e-4) p[name] = +v / 25.4;
  const was = hoodBuildOwnVal(c, k), now = p[name] !== undefined ? p[name] * 25.4 : undefined;
  if (Object.keys(p).length) c.mozPrm = p; else delete c.mozPrm;
  return !(was === now || (was !== undefined && now !== undefined && Math.abs(was - now) < 1e-4));
}
// This hood's build settings that it sets on itself.
function hoodBuildOwn(c) {
  const o = {}; Object.keys(c.mozPrm || {}).forEach(x => { const k = x.toLowerCase(); if (HOOD_BUILD[k]) o[k] = +c.mozPrm[x] * 25.4; }); return o;
}
// The standard on one hood: every standard setting its style uses, except those in keep. Returns how many changed.
function hoodStdApply(c, keep) {
  if (!c || !c.moz || !hoodStdOn()) return 0;
  let n = 0; Object.entries(hoodStd()).forEach(([k, v]) => { if (!(keep && k in keep) && hoodBuildPut(c, k, v)) n++; }); return n;
}
// A hood takes another Mozaik style (hoodSetStyle, the bead groove switch): fn changes c.moz and clears the old settings;
// the hood's own build settings go back on (where the new style uses them) and the standard fills in the rest.
function hoodRestyle(c, fn) {
  const keep = hoodBuildOwn(c);
  fn();
  Object.entries(keep).forEach(([k, v]) => hoodBuildPut(c, k, v));
  hoodStdApply(c, keep);
}
// Is this a Mozaik hood? (newCab runs before the cabinet is in the job, so by its product.)
const hoodStdFor = (c, lib) => !!(c && c.moz && ((lib && lib.group === 'hood') || (typeof hoodKind === 'function' && hoodKind(c) === 'moz')));

// "Make this hood the standard": every build setting its style uses, at the value it is built with now.
function hoodStdFrom(c) {
  const d = mozDef(c.moz); if (!d) return;
  const vals = {}; hoodUses(d).forEach((_, k) => { vals[k] = Math.round(hoodBuildVal(c, k) * 1e4) / 1e4; });
  // Settings this style doesn't use stay as the standard had them (another style's kerfs, say).
  const old = hoodStd(); Object.keys(old).forEach(k => { if (!(k in vals)) vals[k] = old[k]; });
  hoodStdVals = { vals, from: c.name || d.n || 'a hood', at: new Date().toISOString() };
  hoodStdSave(); render();
  flash(`${c.name || 'This hood'} is the hood standard now: ${Object.keys(vals).length} build settings. New hoods start on it and hoods keep their build when their style changes.`);
}
function hoodStdDrop(k) {
  if (!hoodStdVals || !(k in hoodStd())) return;
  delete hoodStdVals.vals[k]; hoodStdSave(); render();
}
function hoodStdClear() { hoodStdVals = null; hoodStdSave(); render(); flash('Hood standard cleared. Hoods start from their own style again.'); }
// Hoods in the job (every room) and how many settings each would change.
function hoodStdJobHoods() {
  return allCabs().filter(c => hoodStdFor(c)).map(c => ({ c, diff: hoodStdDiff(c).length }));
}
// The standard's settings this hood uses but is built otherwise.
function hoodStdDiff(c) {
  const u = hoodUses(mozDef(c.moz)); return Object.entries(hoodStd()).filter(([k, v]) => u.has(k) && Math.abs(hoodBuildVal(c, k) - v) > 1e-3).map(([k]) => k);
}
function hoodStdToJob() {
  if (!hoodStdHas()) return;
  let hoods = 0, sets = 0;
  mutate(() => allCabs().forEach(c => {
    if (!hoodStdFor(c)) return; let n = 0; Object.entries(hoodStd()).forEach(([k, v]) => { if (hoodBuildPut(c, k, v)) n++; });
    if (n) { hoods++; sets += n; if (typeof cabLog === 'function') cabLog(c, `Hood standard: ${n} build setting${n > 1 ? 's' : ''}`); }
  }));
  flash(hoods ? `Hood standard put on ${hoods} hood${hoods > 1 ? 's' : ''} (${sets} setting${sets > 1 ? 's' : ''}). Undo takes it back.` : 'Every hood in this job is already built to the standard.');
}
function hoodStdToHood(c) {
  let n = 0; mutate(() => { Object.entries(hoodStd()).forEach(([k, v]) => { if (hoodBuildPut(c, k, v)) n++; }); if (n && typeof cabLog === 'function') cabLog(c, `Hood standard: ${n} build setting${n > 1 ? 's' : ''}`); });
  flash(n ? `Hood standard put on this hood (${n} setting${n > 1 ? 's' : ''}). Undo takes it back.` : 'This hood is already built to the standard.');
}
const hoodStdSay = (k, v) => { const kind = (HOOD_BUILD[k] || [])[1]; return kind === 'len' ? fmtLen(v / 25.4, 1) : kind === 'yes' ? (v > 0 ? 'Yes' : 'No') : kind === 'pct' ? Math.round(v / 25.4 * 10) / 10 + '%' : String(Math.round(v * 1000) / 1000); };
// One line per setting (labels said once: two Mozaik names for one thing show together).
function hoodStdRows(vals, extra) {
  return Object.keys(vals).sort((a, b) => HOOD_BUILD[a][0].localeCompare(HOOD_BUILD[b][0])).map(k => extra(k, HOOD_BUILD[k][0], hoodStdSay(k, vals[k]))).join('');
}

// Hood tab card.
function hoodStdCard(c) {
  const id = c.id, has = hoodStdHas(), std = hoodStd(), u = hoodUses(mozDef(c.moz)), diff = has ? hoodStdDiff(c) : [];
  const on = typeof ruleOn !== 'function' || ruleOn('hoodStd');
  const mine = [...u.keys()].length;
  const body = has
    ? `<div class="note">Built to the standard from <b>${esc(hoodStdVals.from || 'a hood')}</b>${on ? '' : ' (this job has it off: Settings › Product rules › Hoods)'}. ${diff.length ? `<b>This hood differs in ${diff.length}:</b> ${diff.map(k => `${esc(HOOD_BUILD[k][0])} ${hoodStdSay(k, hoodBuildVal(c, k))} (standard ${hoodStdSay(k, std[k])})`).join('; ')}.` : 'This hood matches it.'}</div>`
    : `<div class="note">No hood standard yet. Set this hood up the way you build them (Details and All settings), then make it the standard: new hoods start on it, and a hood keeps its build when you change its style.</div>`;
  return `<div class="psec box">${secHead('check', 'Hood standard', 'green')}${body}
    <div class="row-actions"><button class="btn sm${has ? '' : ' primary'}" data-act="hood-std-set" data-id="${id}"${mine ? '' : ' disabled'} title="Save this hood's ${mine} build settings (not its size, shape or look) as the standard for every hood">${icon('check')}Make this hood the standard</button>
    ${has && diff.length ? `<button class="btn sm" data-act="hood-std-put" data-id="${id}">Put the standard on this hood</button>` : ''}</div></div>`;
}
// Settings › Product rules › Hoods: what the standard holds.
function hoodStdRulesRow() {
  const has = hoodStdHas(), hoods = has ? hoodStdJobHoods() : [], off = hoods.filter(h => h.diff);
  if (!has) return `<tr><td>Hood standard</td><td colspan="2" class="note">None yet. Open a hood (Hood tab), set it up the way you build them and press Make this hood the standard.</td></tr>`;
  const rows = hoodStdRows(hoodStd(), (k, l, v) => `<span class="hstd-row" title="Mozaik: ${esc(k)}">${esc(l)}: <b>${esc(v)}</b> <button class="lnk" data-act="hood-std-drop" data-id="${esc(k)}" title="Take this out of the standard (hoods keep their own)">remove</button></span>`);
  return `<tr><td>Hood standard<div class="note">From ${esc(hoodStdVals.from || 'a hood')}. Only a hood's build, never its size, shape or look.</div></td><td colspan="2"><div class="hstd-list">${rows}</div>
    <div class="row-actions"><button class="btn sm primary" data-act="hood-std-job"${off.length ? '' : ' disabled'}>${off.length ? `Put it on every hood in this job (${off.length} differ${off.length === 1 ? 's' : ''})` : hoods.length ? 'Every hood in this job matches' : 'No hoods in this job'}</button>
    <button class="btn sm" data-act="hood-std-clear">Clear the standard</button></div></td></tr>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act="hood-std-job"],[data-act="hood-std-clear"],[data-act="hood-std-drop"]'); if (!b) return;
  e.stopPropagation();
  if (b.dataset.act === 'hood-std-job') hoodStdToJob(); else if (b.dataset.act === 'hood-std-clear') hoodStdClear(); else hoodStdDrop(b.dataset.id);
}, true);
