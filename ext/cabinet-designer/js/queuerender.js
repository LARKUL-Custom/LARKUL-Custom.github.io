/* ---------- The website's render queue (0.64.549) ----------
   Ayden 2026-12-17: customers' "Render my kitchen" on larkul.com is made in Blender on the shop PC instead of by AI.
   The hub opens this page in a hidden window (server.js /queue/render) with ?queueRender=<id>. It reads the design
   the website turned into a takeoff (the same native takeoff Bid Reader sends), imports it as a real job in
   Jobs › Website designs (so it can be quoted), builds the Realistic 3D and saves the room's .glb into the job folder.
   The hub then renders it with Blender in the background. Nothing here shows on screen, and nothing of the job that
   is open in the visible Cabinet Designer changes: the open job, and the settings this browser remembers, stay put. */
'use strict';
(function queueRender() {
  const id = new URLSearchParams(location.search).get('queueRender');
  if (!id || !/^[\w-]{6,80}$/.test(id)) return;
  window.CD_QUEUE = id;
  // The visible Cabinet Designer keeps its open job and its own view settings.
  try { hubJobs.setCurrent = async () => {}; } catch (_) {}
  try { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (this !== localStorage) return set.call(this, k, v); }; } catch (_) {}
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const frames = n => new Promise(r => { const f = () => (n-- <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  const done = body => Hub.api('/queue/ready/' + encodeURIComponent(id), { method: 'POST', json: body }).catch(() => {});
  async function until(test, ms, what) {
    const end = Date.now() + ms;
    while (Date.now() < end) { try { if (test()) return; } catch (_) {} await sleep(150); }
    throw new Error('Timed out waiting for ' + what);
  }
  async function run() {
    await until(() => typeof S === 'object' && S && S.rooms && typeof importMozaik === 'function' && typeof blenderExport === 'function', 60000, 'Cabinet Designer to start');
    await sleep(500);
    const input = await Hub.api('/queue/input/' + encodeURIComponent(id));
    if (!input || !input.takeoff) throw new Error('The design for this render was not found.');
    const file = new File([JSON.stringify(input.takeoff)], 'takeoff.json', { type: 'application/json' });
    const path = await importMozaik([file], { from: 'larkul.com', folder: input.folder || 'Website designs' });
    if (!path) throw new Error('The design did not import (no walls or cabinets).');
    // The Realistic 3D, as the Blender button needs it.
    ui.tab = 'room'; ui.render3d = true; ui.hidden3d = false; ui.full3d = false;
    if (typeof goTab === 'function') goTab('room');
    setView('3d');
    await until(() => roomViewer && roomViewer.ok && roomViewer.root && roomViewer.root.children.length > 0, 60000, 'the 3D room');
    await frames(4);
    if (roomViewer.real !== true && typeof buildRoom3D === 'function') { buildRoom3D(); await frames(4); }
    // Wood grain and the other pictures load as the room is built; give them a moment to arrive.
    await sleep(2500); roomViewer.draw && roomViewer.draw(); await frames(2);
    const r = await blenderExport({ queue: true, w: +input.w || 2560, h: +input.h || 1440 });
    if (!r || !r.dir) throw new Error('The Blender file was not made.');
    await done({ ok: true, job: path, dir: r.dir, render: r.render, name: r.name });
  }
  const go = () => run().catch(e => { console.warn('Render queue', e); done({ ok: false, error: String(e && e.message || e) }); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
