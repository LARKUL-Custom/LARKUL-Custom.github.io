/* ---------- Blender renders for Print (0.64.535) ----------
   Ayden 2026-12-17: "is there a way to queue for blender for the print pages and just use those renders for prints?",
   "it wont do it for every elevation but for the room overalls".
   With "Blender renders for the room 3D views" ticked in Pages and options:
   - each room's 3D view pages (and the cover picture) use the room's saved views, or its best shots (bestshots.js) when
     it has none;
   - Render in Blender (N) in Print's bar sends every one of those pictures to Blender on this PC as one list: each
     picture's scene as Print took it (export3d.js blenderGlbOf, same camera and size), rendered with no window, one after
     the other, while you keep working; the bar counts them;
   - each finished render goes into the job's Renderings › Print renders folder, named with the fingerprint of the scene
     it shows (the same one Photo render uses, printSceneSig), and goes straight into its page. Opening Print again finds
     them there; a picture whose room changed shows the app's own picture until it is rendered again.
   The app's picture (or its Photo render) stays wherever there is no Blender render: no Blender on the PC, a room that
   changed, a job outside the hub. "Use regular render" on a page keeps the app's picture there. */
'use strict';

const PB = { keys: new Set(), done: new Map(), files: null, busy: false, poll: 0, total: 0, n: 0 };
const PB_VER = 'b1';
const PBL_DIR = 'Print renders';
function printBlenderWanted() { try { return typeof mpPreset === 'function' && (mpPreset().items || []).includes('blender'); } catch (_) { return false; } }
// The pictures Blender may render: the room 3D views and the cover (print3DPages, printlayout.js plPic).
function printBlenderKey(k) { PB.keys.add(k); }
function printBlenderClear() { PB.done.clear(); PB.files = null; }
const pbDir = () => { const d = typeof jobOutDir === 'function' && jobOutDir('render'); return d ? d + '/' + PBL_DIR : null; };
const pbTag = k => { const s = typeof printPhotoSig === 'function' && printPhotoSig(k); return s && !printScenePending[k] ? PB_VER + '-' + String(s).split(':').pop() : null; };
const pbName = (k, tag) => {
  const [rid, vid] = k.split('|'), room = (S.rooms || []).find(r => r.id === rid) || (S.rooms || []).find(r => k.includes('|' + r.id + '|'));
  const vw = room && (room.views || []).find(v => v.id === vid);
  const nm = [room && room.name, k.startsWith('cover|') ? 'Cover' : vw ? vw.name : '3D view'].filter(Boolean).join(' ');
  return String(nm).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) + ` - Blender ${tag}.jpg`;
};
// The Blender renders already in the job's folder, by their tag.
async function pbFiles(again) {
  if (PB.files && !again) return PB.files;
  const d = pbDir(); PB.files = new Map(); if (!d || typeof cdFiles !== 'object') return PB.files;
  try { ((await cdFiles.list(d)) || []).forEach(f => { const m = / - Blender (b\d+-\w+)\.jpg$/i.exec(f.name); if (m && f.type !== 'folder') PB.files.set(m[1], f.path); }); } catch (_) {}
  return PB.files;
}
const pbOnPage = () => [...new Set([...document.querySelectorAll('#multiprint img[data-pic]')].map(i => i.dataset.pic))].filter(k => PB.keys.has(k));
// Puts the Blender renders there are into their pages (after the app's pictures and kept photos are in).
async function printBlenderKept(again) {
  if (!printBlenderWanted() || typeof cdFiles !== 'object') return 0;
  const files = await pbFiles(again); let n = 0;
  for (const k of pbOnPage()) {
    if (printPhotoSkip.has(k)) continue;
    const tag = pbTag(k), p = tag && files.get(tag); if (!p) continue;
    const url = cdFiles.url(p); if (!url) continue;
    PB.done.set(k, url); printPics[k] = url; printLateDone[k] = true;
    document.querySelectorAll(`img[data-pic="${CSS.escape(k)}"]`).forEach(i => { if (i.getAttribute('src') !== url) i.src = url; });
    n++;
  }
  printBarNote(); return n;
}
// The pictures still to send to Blender.
const printBlenderTodo = () => !printBlenderWanted() ? [] : pbOnPage().filter(k => !PB.done.has(k) && !printPhotoSkip.has(k) && printShots[k] && printLateDone[k] && pbTag(k));
function printBlenderBtn() {
  if (!printBlenderWanted() || !(typeof inHub === 'function' && inHub())) return '';
  if (PB.busy) return `<span class="muted">Blender: ${PB.n} of ${PB.total} rendered…</span><button class="btn sm" data-act="mp-blenderstop" title="Stop Blender. The pictures already rendered are kept.">${icon('close')}Stop Blender</button>`;
  const todo = printBlenderTodo().length;
  return todo && !printQueueRun ? `<button class="btn sm" data-act="mp-blender" title="Render the room 3D pictures in Blender on this PC, one after the other, and use them in Print. They go into the job's Renderings › ${PBL_DIR} folder.">${icon('camera')}Render in Blender (${todo})</button>` : '';
}
async function printBlenderRun() {
  if (PB.busy || !printBlenderWanted()) return;
  const out = pbDir();
  if (!out || !(typeof Hub === 'object' && Hub.api)) { flash('Blender renders need a job saved in the hub: they go into its Renderings folder.'); return; }
  await printPicsReady(); await printBlenderKept(true);
  const todo = printBlenderTodo(); if (!todo.length) { flash('Every room 3D picture already has its Blender render.'); return; }
  let P; try { P = await photoLoad(); } catch (e) { flash('Blender files could not be made here: ' + e.message); return; }
  PB.busy = true; PB.total = todo.length; PB.n = 0; printBarNote();
  try {
    // 0.64.638: why a picture's file was not made is kept and said (was only "could not be made", with no reason).
    const items = [], why = [];
    for (const [i, k] of todo.entries()) {
      flash(`Making the Blender files: ${i + 1} of ${todo.length}…`);
      let glb = null; try { glb = await printShots[k]({ blender: true, P }); } catch (e) { console.warn('Blender file', k, e); why.push('making it: ' + (e && e.message || e)); }
      const tag = pbTag(k); if (!glb || !tag) { if (glb && !tag) why.push('the picture was not ready'); continue; }
      const name = tag + '.glb';
      const sent = await fetch(`/api/ext/cabinet-designer/blender/print-room?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: new Blob([glb]) })
        .then(async r => r.ok ? null : (await r.json().catch(() => ({}))).error || 'the hub answered ' + r.status).catch(e => 'the hub did not answer (' + (e && e.message || e) + ')');
      if (!sent) items.push({ glb: name, pic: pbName(k, tag) }); else why.push('sending it: ' + sent);
      await new Promise(r => setTimeout(r, 0));
    }
    if (!items.length) { flash('The Blender files could not be made' + (why.length ? ', ' + why[0] : '.')); return; }
    if (why.length) console.warn(`Blender files: ${why.length} of ${todo.length} not made`, why);
    const r = await Hub.api('/blender/print-batch', { method: 'POST', json: { out, items } }).catch(e => ({ error: e && e.message || String(e) }));
    if (!r || !r.ok) { flash('Blender did not start: ' + (r && r.error || 'no answer from the hub')); return; }
    PB.total = items.length;
    flash(`Blender is rendering ${items.length} picture${items.length === 1 ? '' : 's'} in the background; each goes into its page when done${why.length ? `. ${why.length} could not be made (${why[0]})` : ''}.`);
    await pbWatch();
  } finally { PB.busy = false; printBarNote(); }
}
// Follows Blender's list until it is done, putting each render in as it lands.
async function pbWatch() {
  const nap = ms => new Promise(r => setTimeout(r, ms));
  let seen = -1;
  for (;;) {
    await nap(3000);
    const st = await Hub.api('/blender/print-batch').catch(() => null); if (!st) continue;
    PB.n = (st.done || []).length + (st.failed || []).length;
    if ((st.done || []).length !== seen) { seen = (st.done || []).length; if (printOpen()) await printBlenderKept(true); }
    printBarNote();
    if (!st.running) {
      const bad = (st.failed || []).length;
      flash(`Blender renders: ${(st.done || []).length} of ${st.total} done${bad ? `, ${bad} did not render (${st.failed[0].why})` : ''}${st.error ? '. ' + st.error : ''}`);
      return;
    }
  }
}
function printBlenderStop() { if (typeof Hub === 'object' && Hub.api) Hub.api('/blender/print-batch/stop', { method: 'POST', json: {} }).catch(() => {}); }
