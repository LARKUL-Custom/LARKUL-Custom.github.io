// 0.64.469 (Ayden 2026-12-16: "allow me to seperate the 3d viewer into a different scrren so i can edit the elevation
// view or the floor plan and watch it get built in the 3d viewer"): the room's 3D view in a window of its own, to drag to
// the second screen.
// It is the same 3D view, not a copy: its drawing moves into the new window (Viewer3D.moveTo), so the room is built once,
// its looks (shaders) stay the ones already made, and turning it, picking in it and its Realistic look all work as before.
// While it is out, the main window shows the plan or elevation, and the 3D builds again only when something it shows has
// changed (the job, the room, the pick, the 3D's looks: pop3Key), at most once a frame and never more often than every
// two build times, so a big room can't hold up the plan while you work. Anything that needs the 3D back in the main
// window (the 3D button, Walk, Full screen, walk and AR files) brings it back; closing the window does too.
'use strict';
const POP3 = { w: null, ready: false, key: '', q: false, ms: 0, last: 0, poll: 0 };
function pop3On() { return !!(POP3.w && POP3.ready && !POP3.w.closed); }
// Everything the built 3D room depends on besides the job itself (DATA_STAMP counts every change to it, core.js save()).
function pop3Key() {
  const s = ui.sel ? ui.sel.type + ':' + ui.sel.id : '';
  return [DATA_STAMP, S.roomId, s, (ui.multi || []).join(','), JSON.stringify(ui.dims || {}), !!ui.render3d, !!ui.hidden3d,
    JSON.stringify(ui.layers || {}), ui.wallOp, !!ui.cutaway, ui.dropCab || ''].join('|');
}
// buildRoom3D (view3d.js) marks what it built, so a build asked for elsewhere is not done again here.
function pop3Built() { POP3.key = pop3Key(); }
// Something changed: the 3D window builds again, once, when it next can.
function pop3Soon() {
  if (!pop3On() || POP3.q) return;
  POP3.q = true;
  const go = () => {
    if (!pop3On() || !roomViewer || (typeof jobs === 'object' && jobs.shown)) { POP3.q = false; return; }
    if (pop3Key() === POP3.key) { POP3.q = false; return; }
    const wait = POP3.last + POP3.ms * 2 - performance.now();
    if (wait > 4) { setTimeout(() => requestAnimationFrame(go), wait); return; }
    POP3.q = false;
    const t0 = performance.now(); buildRoom3D(); POP3.last = performance.now(); POP3.ms = POP3.last - t0;
    pop3Bar();
  };
  requestAnimationFrame(go);
}
function pop3Open() {
  if (pop3On()) { try { POP3.w.focus(); } catch (_) {} return; }
  if (typeof WALK === 'object' && WALK.on && typeof walkStop === 'function') walkStop();
  ensureRoomViewer(); if (!roomViewer.ok) { flash('3D is not available in this browser'); return; }
  const w = window.open('pop3d.html', 'cd-3d-window', 'popup,width=1100,height=760');
  if (!w) { flash('The new window was blocked. Allow pop-ups for this page, then try again.'); return; }
  POP3.w = w; POP3.ready = false;
  clearInterval(POP3.poll); POP3.poll = setInterval(() => { if (POP3.w && POP3.w.closed) pop3Back(); }, 700);
}
// pop3d.html calls this once its page is up.
function pop3Ready(w) {
  if (w !== POP3.w || !roomViewer) return;
  const d = w.document, host = d.getElementById('room3d'); if (!host) return;
  const was3d = ui.viewMode === '3d', same = was3d && pop3Key() === POP3.key;
  POP3.ready = true;
  roomViewer.moveTo(host);
  d.addEventListener('click', pop3Click);
  d.addEventListener('keydown', pop3Key0);
  if (was3d) {
    // The main window goes back to the plan; the 3D it had is the one in the new window (no build when nothing changed).
    if (!same) POP3.key = '';
    setView(ui.view2d || 'plan');
  } else { POP3.key = ''; renderRoom(); }
  pop3Soon(); pop3Bar();
}
// The window closed (its own pagehide) or was closed by the app: the drawing comes home.
function pop3Gone(w) { if (w === POP3.w) pop3Back(true); }
function pop3Back(closing, quiet) {
  const w = POP3.w; if (!w) return false;
  POP3.w = null; POP3.ready = false; clearInterval(POP3.poll);
  if (roomViewer) roomViewer.moveTo($('#room3d'));
  if (!closing && !w.closed) { try { w.close(); } catch (_) {} }
  if (!quiet && ui.tab === 'room' && ui.viewMode !== '3d') renderRoom();
  return true;
}
// The new window's bar: a few of the 3D view's own buttons (they run the main window's actions), and a way back.
function pop3Bar() {
  if (!pop3On()) return;
  const d = POP3.w.document, bar = d.getElementById('pop3bar'); if (!bar) return;
  const r = curRoom(), real = !!ui.render3d && !ui.hidden3d, selC = ui.sel && ui.sel.type === 'cab';
  d.title = `3D · ${S.job.name || 'Job'}${r ? ' · ' + r.name : ''}`;
  const b = (act, id, label, on, t, dis) => `<button class="btn sm" data-act="${act}"${id ? ` data-id="${id}"` : ''}${on !== null ? ` aria-pressed="${!!on}"` : ''}${dis ? ' disabled' : ''} title="${esc(t)}">${label}</button>`;
  const html = `<span class="p3name">${vic('3D')}<b>${esc(r ? r.name : '')}</b></span>
    ${b('v3', 'fit', `${icon('expand')}Fit`, null, 'Show the whole room')}
    ${b('v3', 'sel', 'Zoom to selected', null, 'Turn to the cabinet picked in the plan or elevation', !selC)}
    ${b('render3d', '', `${icon('sun')}Realistic`, real, 'Realistic look: wood grain, soft shadows and reflections')}
    ${b('hidden3d', '', `${icon('cube')}Hidden line`, !!ui.hidden3d, 'Hidden line: just the outlines of every part')}
    ${b('snap3d', '', `${icon('camera')}Save image`, null, 'Save a picture of this view')}
    <span class="p3gap"></span>
    ${b('pop3d-back', '', `${icon('close')}Back in main window`, null, 'Put the 3D back in the main window (or just close this window)')}`;
  if (bar.dataset.html !== html) { bar.innerHTML = html; bar.dataset.html = html; }
}
// Clicks in the new window run the same action as that button in the main window.
function pop3Click(e) {
  const el = e.target.closest && e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const a = el.dataset.act;
  if (a === 'pop3d-back') { setView('3d'); return; }
  const t = document.createElement('button'); t.dataset.act = a; if (el.dataset.id) t.dataset.id = el.dataset.id; t.hidden = true;
  document.body.appendChild(t); try { t.click(); } finally { t.remove(); }
  pop3Bar();
}
// Keys pressed in the new window that work on the pick: undo/redo, Delete, Open (O), Enter (editor), arrows, Esc.
function pop3Key0(e) {
  const k = e.key, mod = e.ctrlKey || e.metaKey;
  const pass = (mod && /^[zy]$/i.test(k)) || (!mod && !e.altKey && /^(Delete|Backspace|Escape|Enter|o|O|ArrowLeft|ArrowRight|ArrowUp|ArrowDown)$/.test(k));
  if (!pass) return;
  const ev = new KeyboardEvent('keydown', { key: k, code: e.code, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, altKey: e.altKey, bubbles: true, cancelable: true });
  document.body.dispatchEvent(ev);
  if (ev.defaultPrevented) e.preventDefault();
}
// Leaving the page (closing the job's tab, reloading) closes the 3D window with it.
window.addEventListener('pagehide', () => { if (POP3.w && !POP3.w.closed) { try { POP3.w.close(); } catch (_) {} } });
