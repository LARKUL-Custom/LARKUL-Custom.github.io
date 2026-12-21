// Libraries › Materials › Sizes available (0.64.335).
// Ayden 2026-12-11: "allow me to have an option ... to list the size of materials available so the cabinets can autoselect
// what they need"; "like melamine 3/4 melamine 1/4 would be part of the same material but i can say it has both".
// One table on the material lists every sheet it comes in: its own sheet, other sheet sizes in the same thickness
// (m.sizes, each with its cost) and other thicknesses (materials joined with sizeOf). How parts pick from them lives in
// core.js (sheetFor, sheetMaxLen, famThick); this file is the table and what Add / Remove do.
'use strict';
const MSZ_THICK = [0.25, 0.5, 0.625, 0.75];
// "3/4 Melamine" in 1/4 is "1/4 Melamine"; a name with no thickness in it gets the thickness after it.
function thickName(name, t) {
  const n = String(name || '').trim(), tw = fmtLen(t), re = /(^|\s)(\d+\s*\/\s*\d+|\d*\.\d+)(?="|\s|$|\))/;
  return re.test(n) ? n.replace(re, (all, sp) => sp + tw) : `${n} ${tw}`;
}
// Joins child to root's sizes. A cabinet material template whose back (or a drawer template whose bottom) was the one
// picked for it automatically moves to the 1/4 now listed; a back picked by hand stays. Returns how many templates moved.
function matLinkSize(root, child) {
  if (!root || !child || root === child) return 0;
  const cabT = (S.matTemplates && S.matTemplates.cabinet) || [], drT = (S.matTemplates && S.matTemplates.drawer) || [];
  const before = cabT.map(t => [t, typeof backFit === 'function' ? backFit(S, mat(t.carcass), t.back, true) : t.back]);
  const beforeD = drT.map(t => [t, typeof dbxBotFit === 'function' ? dbxBotFit(S, mat(t.sides), t.bottom, true) : t.bottom]);
  S.materials.forEach(x => { if (x.sizeOf === child.id) x.sizeOf = root.id; });
  child.sizeOf = root.id; delete root.sizeOf;
  let n = 0;
  before.forEach(([t, b]) => {
    if (!t.carcass || !(!t.back || t.back === b || t.back === 'm-back')) return;
    const nb = backFit(S, mat(t.carcass), t.back, true); if (nb && nb !== t.back) { t.back = nb; n++; }
  });
  beforeD.forEach(([t, b]) => {
    if (t.botFit || !t.sides || t.bottom !== b) return;
    const nb = dbxBotFit(S, mat(t.sides), t.bottom, true); if (nb && nb !== t.bottom) { t.bottom = nb; n++; }
  });
  return n;
}
// Add a thickness: "new:<inches>" makes that sheet (the look, grain and sheet size of this one; cost to be typed),
// a material id joins that sheet.
function matAddThick(m, v) {
  const root = matFamily(m)[0]; if (!root || !v) return;
  let child = null;
  if (String(v).startsWith('new:')) {
    const t = +String(v).slice(4); if (!(t > 0)) return;
    const c0 = +root.cost || 0, cost = Math.round(Math.abs(t - 0.25) < 0.04 && +root.thick > 0.5 ? c0 * QTR_SHARE : c0 * t / (+root.thick || 0.75));
    child = { ...clone(root), id: uid('m'), name: thickName(root.name, t), thick: t, cost, costGuess: 1, sizes: [] };
    delete child.sizeOf; delete child.dynamic;
    S.materials.splice(S.materials.indexOf(root) + 1 + matFamily(root).length - 1, 0, child);
  } else child = mat(v);
  if (!child) return;
  const n = matLinkSize(root, child);
  ui.matSel = m.id;
  flash(`${child.name} is now a size of ${root.name}${n ? `. ${n} template${n === 1 ? '' : 's'} now use${n === 1 ? 's' : ''} it` : ''}`);
}
// Form refs: msz:<material id>:<n> is one of its other sheet sizes; msadd:<material id> is the Add a thickness pick.
function mszRef(id) { const j = id.lastIndexOf(':'), m = mat(id.slice(0, j)); return (m && Array.isArray(m.sizes) && m.sizes[+id.slice(j + 1)]) || null; }
function msAddRef(id) { return { get pick() { return ''; }, set pick(v) { const m = mat(id); if (m) matAddThick(m, v); } }; }
function matSizeAdd(m) {
  if (!m) return;
  const all = matSheets(m), big = all[all.length - 1], l = Math.max(...all.map(s => s.l)) + 24;
  m.sizes = Array.isArray(m.sizes) ? m.sizes : [];
  // The next size people buy: the same width, 2 ft longer (49 x 97 -> 49 x 121), at the same price a square foot.
  m.sizes.push({ w: big.w, l, cost: Math.round((+m.cost || 0) / ((+m.sheetW || 49) * (+m.sheetL || 97)) * big.w * l) });
}
// The Size card's list: each thickness of the material, then the sheets it comes in.
function matSizesHTML(m) {
  if ((m.kind || 'sheet') !== 'sheet') return '';
  const fam = matFamily(m), root = fam[0], money = v => '$' + (Math.round((+v || 0) * 100) / 100).toLocaleString();
  const groups = fam.slice().sort((a, b) => (+b.thick || 0) - (+a.thick || 0)).map(x => {
    const own = x === m, off = x !== root && (m === root || own) ? `<button class="btn sm danger" data-act="mat-thick-off" data-id="${x.id}" title="${esc(x.name)} is no longer a size of ${esc(root.name)} (the material stays)">×</button>` : '';
    const head = `<div class="msz-th"><b>${esc(fmtThick(x.thick))}"</b>${own ? `<span>${esc(x.name)}</span>` : `<button class="btn sm msz-open" data-act="mat-sel" data-id="${x.id}" title="Open it">${esc(x.name)}</button>`}${off}</div>`;
    const lines = matSheets(x).map(s => {
      if (!(own && s.i)) return `<div class="msz-row"><span>${esc(sheetName(s))}</span><span class="n">${money(sheetCost(x, s))}</span>${own ? '<span class="muted">its own sheet</span>' : ''}</div>`;
      const R = `msz:${m.id}:${s.i - 1}`;
      return `<div class="msz-row">${ctl(R, 'w', s.w, 'len', { label: 'Sheet width' })}<span>×</span>${ctl(R, 'l', s.l, 'len', { label: 'Sheet length' })}<span>$</span>${ctl(R, 'cost', s.cost, 'num', { label: 'Cost per sheet' })}<button class="btn sm danger" data-act="mat-size-del" data-id="${m.id}:${s.i - 1}" title="Take this sheet size off">×</button></div>`;
    }).join('');
    return `<div class="msz-g${own ? ' on' : ''}">${head}${lines}</div>`;
  }).join('');
  const have = fam.map(x => +x.thick || 0), near = t => have.some(h => Math.abs(h - t) < 0.04);
  const pick = [{ v: '', l: 'Add a thickness…' }, ...MSZ_THICK.filter(t => !near(t)).map(t => ({ v: 'new:' + t, l: `New ${fmtLen(t)}" sheet`, g: 'New sheet' })),
    ...S.materials.filter(x => (x.kind || 'sheet') === 'sheet' && !x.doorBuy && !fam.includes(x) && !near(+x.thick || 0)).map(x => ({ v: x.id, l: `${x.name} (${fmtThick(x.thick)}")`, g: 'A sheet you have' }))];
  return `<div class="msz"><div class="msz-h"><b>Sizes available</b><span class="note">Each part is cut from the smallest sheet it fits, so a panel past 96" goes on a longer sheet. Backs and drawer bottoms use the 1/4 listed here.</span></div>
    ${groups}<div class="msz-add"><button class="btn sm" data-act="mat-size-add" data-id="${m.id}">${icon('plus')}Add a sheet size</button>${ctl('msadd:' + m.id, 'pick', '', 'select', { label: 'Add a thickness', options: pick })}</div></div>`;
}
