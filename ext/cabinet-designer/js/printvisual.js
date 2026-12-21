// Visual print (Ayden 2026-12-17: "a new print layout called like visual, it needs to just mainly have photos and renders
// i can import, it needs to be larger landscape since its like a builders drawings, and after the visuals you get
// elevations and specs and price at the very end").
//
// Two parts, both plain Print pieces so every preset can use them:
//  - Pictures you add ('gallery' in Pages and options): every picture in the job's Renderings folder (where Blender
//    renders land) comes in by itself, and Add pictures copies any other picture (a render from another program, a photo
//    of a sample) into that folder. Each one prints as a big page of its own. The list on the job (S.job.visuals) keeps
//    their order, caption, room and whether each is printed; outside the hub the picture is kept on the job itself.
//  - Page order "Pictures first" (pr.order = 'visual'): cover, then the pictures (yours, the realistic 3D views and the
//    realistic wall renders), then the drawings (elevations, plan...), then the room settings, then the price last.
//    The pages are the same ones the other presets print (print.js, libs2.js mpPages); only their order changes.
'use strict';

const VIS_IMG = /\.(png|jpe?g|webp)$/i;
const visList = () => (S && S.job && Array.isArray(S.job.visuals) ? S.job.visuals : []).filter(v => v && (v.path || v.url));
const visUrl = v => v.url || (typeof cdFiles === 'object' && typeof Hub !== 'undefined' && Hub.files ? cdFiles.url(v.path) : '');
const visName = f => String(f || '').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim().slice(0, 80) || 'Picture';
function visSave(list) { if (list.length) S.job.visuals = list; else delete S.job.visuals; save(); }

// The pages: one picture to a page, as big as the page allows. Only the pictures of the rooms being printed (a picture
// with no room goes with every print).
function printVisualPages(pr, rooms, head) {
  const names = new Set(rooms.map(r => r.name)), all = rooms.length === S.rooms.length;
  return visList().filter(v => !v.off && (!v.room || all || names.has(v.room))).map(v => {
    const url = visUrl(v); if (!url) return '';
    const room = v.room && S.rooms.find(r => r.name === v.room);
    return `<section class="mp-page land mp-draw mp-vis">${head(room ? roomLabel(room) : rooms.length === 1 ? roomLabel(rooms[0]) : 'All rooms', v.label || 'Picture', 'Picture|' + (v.path || v.k))}<div class="mp-pic"><img src="${esc(url)}" alt="${esc(v.label || 'Picture')}"></div></section>`;
  }).filter(Boolean);
}

// The list under "Pictures you add" in Pages and options: each picture small, with its caption, its room, in or out,
// and up/down to set the order.
function visOptsHTML() {
  const L = visList(), inHubJob = typeof jobOutDir === 'function' && !!jobOutDir('render');
  const rooms = S.rooms.map(r => r.name);
  return `<div class="mp-vislist">${L.map((v, i) => `<div class="mp-visrow${v.off ? ' off' : ''}"><img src="${esc(visUrl(v))}" alt="" loading="lazy">
      <label class="checkrow" title="Print this picture"><input type="checkbox" class="mp-vison" data-i="${i}"${v.off ? '' : ' checked'}></label>
      <input type="text" class="mp-vislbl" data-i="${i}" value="${esc(v.label || '')}" aria-label="Caption" placeholder="Caption">
      <select class="mp-visroom" data-i="${i}" aria-label="Room"><option value="">Every print</option>${rooms.map(n => `<option${n === v.room ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <button class="btn sm" data-act="mp-vismv" data-id="${i}:-1" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button class="btn sm" data-act="mp-vismv" data-id="${i}:1" aria-label="Move down"${i < L.length - 1 ? '' : ' disabled'}>↓</button>
      ${v.url ? `<button class="btn sm ghost" data-act="mp-visdel" data-id="${i}" aria-label="Take this picture off the job">×</button>` : ''}</div>`).join('')}
    <div class="row-actions"><label class="btn sm" title="Pick pictures from this computer (renders from Blender or any other program, photos). ${inHubJob ? 'They are copied into the job\'s Renderings folder.' : 'They are kept with the job.'}">${icon('plus')}Add pictures<input type="file" class="mp-visadd" accept="image/png,image/jpeg,image/webp" multiple hidden></label>
      <span class="note">${inHubJob ? 'Every picture in the job\'s Renderings folder comes in by itself (Blender renders go there).' : L.length ? '' : 'No pictures yet.'}</span></div></div>`;
}

// Looks in the job's Renderings folder once each time Print opens: new pictures go at the end of the list, pictures
// deleted from the folder come off it. The pages are drawn again only when the list changed.
let visScanned = '';
async function visScan() {
  const dir = typeof jobOutDir === 'function' ? jobOutDir('render') : null; if (!dir || visScanned === dir) return;
  visScanned = dir;
  let files; try { files = (await cdFiles.list(dir)) || []; } catch (_) { return; }
  const imgs = files.filter(f => f.type !== 'folder' && VIS_IMG.test(f.name)).sort((a, b) => String(a.modified || '').localeCompare(String(b.modified || '')) || a.name.localeCompare(b.name));
  // A picture whose folder moved (the job was renamed) is found again by its file name, keeping its caption and place.
  const byPath = new Map(imgs.map(f => [f.path, f])), byName = new Map(imgs.map(f => [f.name, f])), L = visList();
  let moved = false;
  const keep = L.filter(v => v.url || byPath.has(v.path) || byName.has(v.path.split('/').pop())).map(v => {
    if (v.url || byPath.has(v.path)) return v;
    moved = true; return { ...v, path: byName.get(v.path.split('/').pop()).path };
  });
  const known = new Set(keep.map(v => v.path)), add = imgs.filter(f => !known.has(f.path)).map(f => ({ path: f.path, label: visName(f.name) }));
  if (keep.length === L.length && !add.length && !moved) return;
  visSave([...keep, ...add]);
  if (typeof showMultiPrint === 'function' && $('#multiprint') && !$('#multiprint').hidden) showMultiPrint();
}
const visScanAgain = () => { visScanned = ''; };

// Add pictures: into the job's Renderings folder in the hub (whole size, as they are), or kept on the job as a JPEG no
// wider than 2400 px elsewhere.
async function visAdd(files) {
  const dir = typeof jobOutDir === 'function' ? jobOutDir('render') : null, list = visList().slice(); let n = 0;
  for (const f of files) {
    if (!/^image\//.test(f.type)) continue;
    if (dir) {
      const name = safeName(visName(f.name)) + (f.name.match(/\.[^.]+$/) || ['.jpg'])[0].toLowerCase();
      try { await saveToJob(new File([f], name, { type: f.type }), 'render'); } catch (e) { flash('Could not save ' + f.name + ': ' + e.message); continue; }
      const path = dir + '/' + name; if (!list.some(v => v.path === path)) list.push({ path, label: visName(f.name) });
    } else {
      const bmp = await createImageBitmap(f).catch(() => null); if (!bmp) continue;
      const sc = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
      const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(bmp, 0, 0, cv.width, cv.height);
      list.push({ k: uid('vis'), url: cv.toDataURL('image/jpeg', 0.85), label: visName(f.name) });
    }
    n++;
  }
  if (!n) return flash('Pick pictures (PNG, JPEG or WebP)');
  visSave(list); visScanned = dir || '';
  const pr = mpPreset(); if (!pr.items.includes('gallery')) { pr.items.push('gallery'); mpSave(); }
  showMultiPrint(); flash(`Added ${n} picture${n === 1 ? '' : 's'}${dir ? ' to the job\'s Renderings folder' : ''}`);
}

document.addEventListener('change', e => {
  const t = e.target; if (!t.classList || !t.closest || !t.closest('#multiprint')) return;
  if (t.classList.contains('mp-visadd')) { const fs = [...(t.files || [])]; t.value = ''; if (fs.length) visAdd(fs); return; }
  const L = visList(), v = L[+t.dataset.i]; if (!v) return;
  if (t.classList.contains('mp-vison')) { if (t.checked) delete v.off; else v.off = true; }
  else if (t.classList.contains('mp-vislbl')) v.label = t.value.trim() || visName((v.path || '').split('/').pop());
  else if (t.classList.contains('mp-visroom')) { if (t.value) v.room = t.value; else delete v.room; }
  else return;
  visSave(L); showMultiPrint();
});
function visAct(a, id) {
  const L = visList();
  if (a === 'mp-vismv') { const [i, d] = String(id).split(':').map(Number), j = i + d; if (L[i] && L[j]) { [L[i], L[j]] = [L[j], L[i]]; visSave(L); showMultiPrint(); } return true; }
  if (a === 'mp-visdel') { L.splice(+id, 1); visSave(L); showMultiPrint(); return true; }
  return false;
}

/* 0.64.558 Your own picture in place of any 3D picture (Ayden 2026-12-18: "let me have an option to upload my own renders
   and put them there"). Every 3D picture on a Print page (3D views, wall renders, the cover, What if pictures) has a
   "Your picture" button: the picture you pick is shown and printed there instead, kept with the job (S.job.printEdits
   .own, by the picture's key without its paper shape, so it stays on another paper size), copied into the job's
   Renderings › Print pictures folder in the hub (kept out of "Pictures you add"), or kept on the job as a JPEG elsewhere.
   "Back to 3D" puts the drawn picture back. */
const ownKey = k => String(k || '').replace(/\|\d+\.\d\d(?=\||$)/g, '');
const ownMap = () => (S.job.printEdits && S.job.printEdits.own) || {};
const ownUrl = o => o && (o.url || (o.path && typeof cdFiles === 'object' && typeof Hub !== 'undefined' && Hub.files ? cdFiles.url(o.path) : ''));
// After the pages are made: your pictures go in, and every other 3D picture gets the button.
function printOwnPics(root) {
  const M = ownMap();
  // 0.64.563 (Ayden 2026-12-18: "how can i swap it i dont see any options", the cover): the cover's picture (a layout
  // element, printlayout.js, placed in inches on its page) gets the buttons too, over its own bottom right corner.
  root.querySelectorAll('.mp-pic img[data-pic], .mp-pic img[data-own], img.pl-cover[data-pic], img.pl-cover[data-own]').forEach(img => {
    const cover = img.classList.contains('pl-cover'), box = cover ? img.parentElement : img.closest('.mp-pic');
    if (!box || (cover ? box.querySelector('.mp-owncv') : box.querySelector('.mp-own'))) return;
    const k = img.dataset.pic || img.dataset.own, o = M[ownKey(k)], url = ownUrl(o);
    // An own picture: the img stops being a 3D picture (nothing drawn later lands on it), and keeps its key.
    if (url) { img.dataset.own = k; img.removeAttribute('data-pic'); img.src = url; img.classList.add('mp-ownimg'); }
    if (!cover) box.style.position = 'relative';
    const at = cover ? ` mp-owncv" style="left:${img.style.left};top:${img.style.top};width:${img.style.width};height:${img.style.height}` : '';
    box.insertAdjacentHTML('beforeend', `<span class="mp-own${at}">${url ? `<button type="button" class="btn sm mp-ownoff" data-id="${esc(k)}" title="Take your picture off and show the drawn 3D picture again">Back to 3D</button>` : ''}<label class="btn sm" title="Use a picture from this computer here instead (a render from Blender or another program, a photo)">${icon('camera')}${url ? 'Other picture' : 'Your picture'}<input type="file" class="mp-ownadd" data-id="${esc(k)}" accept="image/png,image/jpeg,image/webp" hidden></label></span>`);
  });
}
async function printOwnAdd(k, f) {
  if (!f || !/^image\//.test(f.type)) return flash('Pick a picture (PNG, JPEG or WebP)');
  const dir = typeof jobOutDir === 'function' ? jobOutDir('render') : null; let o;
  if (dir) {
    const name = safeName(visName(f.name)) + (f.name.match(/\.[^.]+$/) || ['.jpg'])[0].toLowerCase(), folder = dir + '/Print pictures';
    try { await hubSaveOver(new File([f], name, { type: f.type }), folder, cdFiles); } catch (e) { return flash('Could not save ' + f.name + ': ' + e.message); }
    o = { path: folder + '/' + name };
  } else {
    const bmp = await createImageBitmap(f).catch(() => null); if (!bmp) return flash('Could not read ' + f.name);
    const sc = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(bmp, 0, 0, cv.width, cv.height);
    o = { url: cv.toDataURL('image/jpeg', 0.85) };
  }
  const E = mpEdits(); E.own = { ...(E.own || {}), [ownKey(k)]: o }; mpEditsSave();
  showMultiPrint(); flash('Your picture is on the page' + (dir ? ' (copied into the job\'s Renderings › Print pictures folder)' : ''));
}
function printOwnOff(k) {
  const E = mpEdits(); if (E.own) { delete E.own[ownKey(k)]; if (!Object.keys(E.own).length) delete E.own; }
  mpEditsSave(); showMultiPrint();
}
document.addEventListener('change', e => {
  const t = e.target; if (!t.classList || !t.classList.contains('mp-ownadd')) return;
  const f = (t.files || [])[0]; t.value = ''; if (f) printOwnAdd(t.dataset.id, f);
});
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('#multiprint .mp-ownoff'); if (!b) return;
  e.preventDefault(); e.stopPropagation(); printOwnOff(b.dataset.id);
});
