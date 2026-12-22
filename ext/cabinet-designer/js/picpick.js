// A picture picker screen, like Mozaik's library views for hardware (0.64.663, Ayden 2026-12-22: "instead of making it a
// dropdown having it open a seperate screen with pictures would help a lot"). Any pick that is a list of things with a
// look can use it in place of a dropdown:
//   openPicPick({
//     title: 'Appliqués',                       the screen's name
//     tabs: [{ key, label }],                   one tab per pick (Corners, Moulding...); one tab = no tab row
//     tab: key,                                 the tab it opens on
//     items: key => [{ id, name, sub, img }],   the tiles of a tab (img = a picture's address; none = the name alone)
//     none: key => 'No corners' | null,         a first tile that picks nothing ('none'), or null for none
//     cur: key => id,                           what is picked now ('none' for the None tile)
//     onPick: (key, id) => {},                  a tile was clicked (the screen stays open and shows the new pick)
//     preview: () => html,                      optional: a picture of what the picks add up to, beside the tiles
//     foot: () => html,                         optional: words at the bottom
//   })
// It stays open so several picks can be made in one go; Done, Escape or a click outside closes it.
'use strict';

let PICPICK = null;
function picPickHost() {
  let el = document.getElementById('picpick');
  if (!el) { el = document.createElement('div'); el.id = 'picpick'; el.className = 'qe-back'; el.hidden = true; document.body.appendChild(el); }
  return el;
}
function openPicPick(cfg) {
  PICPICK = { ...cfg, tab: cfg.tab || (cfg.tabs[0] || {}).key, q: '' };
  renderPicPick();
}
function closePicPick() { PICPICK = null; renderPicPick(); }
function renderPicPick() {
  const el = picPickHost(), P = PICPICK;
  if (!P) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  const q = P.q.toLowerCase(), cur = String(P.cur(P.tab) || ''), none = P.none ? P.none(P.tab) : null;
  const all = P.items(P.tab), hits = q ? all.filter(x => (x.name + ' ' + (x.sub || '')).toLowerCase().includes(q)) : all;
  const tile = (id, name, sub, img) => `<button class="pp-tile${cur === id ? ' on' : ''}" data-pp="pick" data-id="${esc(id)}" title="${esc(name)}${sub ? ' · ' + esc(sub) : ''}" aria-pressed="${cur === id}">
      <span class="pp-img">${img ? `<img loading="lazy" decoding="async" alt="" src="${esc(img)}" onerror="this.remove()">` : ''}${id === 'none' ? '<span class="pp-none" aria-hidden="true"></span>' : ''}</span>
      <span class="pp-name">${esc(name)}</span>${sub ? `<span class="pp-sub">${esc(sub)}</span>` : ''}</button>`;
  const tiles = (none && !q ? tile('none', none, '', '') : '') + hits.map(x => tile(String(x.id), x.name, x.sub, x.img)).join('');
  const keep = el.querySelector('.pp-grid'), top = keep ? keep.scrollTop : 0, focusQ = document.activeElement && document.activeElement.id === 'ppq';
  const pv = P.preview ? P.preview() : '';
  el.innerHTML = `<div class="qe picpick" role="dialog" aria-modal="true" aria-labelledby="pp-title">
    <div class="qe-head"><b id="pp-title">${esc(P.title)}</b><button class="btn sm qe-x" data-pp="close" aria-label="Close">${icon('close')}</button></div>
    <div class="pp-bar">
      ${P.tabs.length > 1 ? `<div class="seg" role="tablist">${P.tabs.map(t => `<button role="tab" data-pp="tab" data-id="${esc(t.key)}" aria-selected="${P.tab === t.key}" aria-pressed="${P.tab === t.key}">${esc(t.label)}</button>`).join('')}</div>` : ''}
      <input id="ppq" type="search" placeholder="Find" value="${esc(P.q)}" aria-label="Find">
    </div>
    <div class="pp-body${pv ? ' has-pv' : ''}">
      <div class="pp-grid">${tiles || '<div class="pp-empty muted">Nothing matches.</div>'}</div>
      ${pv ? `<div class="pp-pv">${pv}</div>` : ''}
    </div>
    <div class="qe-foot"><span class="note">${P.foot ? P.foot() : ''}</span><button class="btn primary" data-pp="close">Done</button></div></div>`;
  const g = el.querySelector('.pp-grid'); if (g) g.scrollTop = top;
  if (focusQ) { const i = document.getElementById('ppq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}
document.addEventListener('click', e => {
  if (!PICPICK) return;
  if (e.target.id === 'picpick') { closePicPick(); return; }
  const b = e.target.closest('[data-pp]'); if (!b || !b.closest('#picpick')) return;
  const a = b.dataset.pp, id = b.dataset.id;
  if (a === 'close') closePicPick();
  else if (a === 'tab') { PICPICK.tab = id; PICPICK.q = ''; renderPicPick(); }
  else if (a === 'pick') { const P = PICPICK; P.onPick(P.tab, id); if (PICPICK === P) renderPicPick(); }
});
document.addEventListener('input', e => { if (e.target.id === 'ppq' && PICPICK) { PICPICK.q = e.target.value.trim(); renderPicPick(); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && PICPICK) { e.stopImmediatePropagation(); closePicPick(); } }, true);
