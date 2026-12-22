// Digital tape measures (0.64.643, Ayden 2026-12-21: "a Reekon T1M utility digital tape measure that automatically stores
// measurements, is there any way we can make our program and that work together").
// The T1M (and the T1 Tomahawk) have a keyboard mode: paired over Bluetooth they type each reading, in the tape's units, then
// the end key picked on the tape (Enter, Tab, ;). That works the same on the shop PC, the iPad and a phone, with no Reekon app
// and no Web Bluetooth (which iPad Safari does not have). So the tape is read the way a person types:
//  - Every size box already takes it: parseLen (core.js) reads the tape's formats (36 1/16", 3' 0-1/16", 91,5 cm, ½...).
//  - With no box picked, a reading would set off the keyboard shortcuts (3 = 3D view, F = full screen). tapeCatch below tells
//    the tape's fast burst of keys from a person's typing and takes it as one reading instead: drawing walls, it is the
//    length of the wall being drawn; with Site measure open, it fills the box it is on.
//  - Site measure: one box per thing to measure in the room (ceiling, each wall, each window, door and doorway), in order.
//    Each reading fills the box it is on and moves to the next, through the same size boxes as the wall and window panels.
'use strict';

/* ---------- The tape's keys when no box is picked ---------- */
// A tape types a reading in a burst, each key a few milliseconds after the last. A person seldom types two keys this close.
const TAPE_GAP = 40, TAPE_WAIT = 70;
const TAPE = { keys: [], last: 0, timer: 0 };
const tapeReplayed = new WeakSet();
function tapeFree(e) {
  const t = e.target, tag = (t && t.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable)) return false;
  if (e.ctrlKey || e.metaKey || e.altKey || ui.tab !== 'room' || ui.quick) return false;
  if (typeof jobs !== 'undefined' && jobs.shown) return false;
  if (typeof WALK !== 'undefined' && WALK.on) return false;
  return true;
}
// The keys held back were a person typing after all: hand them on to the shortcuts, in order.
function tapeReplay(keys) {
  keys.forEach(k => { const ev = new KeyboardEvent('keydown', { key: k.key, code: k.code, shiftKey: k.shift, bubbles: true, cancelable: true }); tapeReplayed.add(ev); (k.target && k.target.isConnected ? k.target : document.body).dispatchEvent(ev); });
}
function tapeEnd(endKey) {
  clearTimeout(TAPE.timer);
  const keys = TAPE.keys; TAPE.keys = [];
  if (!keys.length) return;
  const text = keys.map(k => k.key).join(''), v = parseLen(text);
  // One key alone is a person. Two or more in a burst ended by the tape's end key, or three or more, are the tape.
  if (isFinite(v) && v > 0 && (keys.length >= 3 || (endKey && keys.length >= 2))) { tapeReading(v, text); return; }
  tapeReplay(endKey ? [...keys, endKey] : keys);
}
window.addEventListener('keydown', e => {
  if (tapeReplayed.has(e) || !tapeFree(e)) return;
  const now = performance.now(), k = e.key;
  if (TAPE.keys.length && now - TAPE.last > TAPE_GAP) tapeEnd(null);
  if (k === 'Shift') { if (TAPE.keys.length) TAPE.last = now; return; }
  if (!TAPE.keys.length && !/^[0-9]$/.test(k)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const rec = { key: k, code: e.code, shift: e.shiftKey, target: e.target };
  if (k === 'Enter' || k === 'Tab' || k === ';') { tapeEnd(rec); return; }
  if (k.length !== 1) { TAPE.keys.push(rec); tapeEnd(null); return; }
  TAPE.keys.push(rec); TAPE.last = now;
  clearTimeout(TAPE.timer); TAPE.timer = setTimeout(() => tapeEnd(null), TAPE_WAIT);
}, true);
// One reading from the tape with no box picked.
function tapeReading(v, text) {
  ui.tapeLast = v;
  if (ui.smOn) { smFill(v); return; }
  if (ui.drawWalls && ui.drawing && typeof commitWallSegment === 'function') { ui.typed = String(v); commitWallSegment(); ui.typed = ''; flash(`Tape: wall ${fmtLen(v, 1)}`); return; }
  flash(`Tape: ${fmtLen(v, 1)}. Click a size box first, or open Site measure on the Room panel.`);
}

/* ---------- Site measure ---------- */
// The things to measure in this room, in order: ceiling, then each wall and the openings in it, start to end.
function smSteps() {
  const out = [], ws = S.walls.filter(w => !w.hidden && !w.island);
  if (!ws.length) return out;
  out.push({ key: 'ceil', group: 'Room', label: 'Ceiling height', val: ws[0].height, sel: null });
  ws.forEach(w => {
    const g = wallName(w), sel = { type: 'wall', id: w.id };
    out.push({ key: 'wall:' + w.id + ':len', group: g, label: 'Inside length', ref: 'wall:' + w.id, field: 'len', val: insideLen(w), sel, wall: w.id });
    (S.fixtures || []).filter(f => f.wall === w.id && typeof fixtHole === 'function' && fixtHole(f) && !(typeof isStair === 'function' && isStair(f))).sort((a, b) => a.off - b.off).forEach(f => {
      const R = 'fixt:' + f.id, n = fixtName(f), fs = { type: 'fixt', id: f.id }, cas = f.bare ? '' : ' (with casing)';
      out.push({ key: R + ':w', group: g, sub: n, label: 'Width' + cas, ref: R, field: 'w', val: f.w, sel: fs, wall: w.id });
      out.push({ key: R + ':h', group: g, sub: n, label: 'Height' + cas, ref: R, field: 'h', val: f.h, sel: fs, wall: w.id });
      out.push({ key: R + ':off', group: g, sub: n, label: 'From the wall start', ref: R, field: 'off', val: f.off, sel: fs, wall: w.id });
      if (f.kind === 'window') out.push({ key: R + ':elev', group: g, sub: n, label: 'Bottom of casing', ref: R, field: 'elev', val: f.elev, sel: fs, wall: w.id });
    });
  });
  return out;
}
function smOpen(on) {
  ui.smOn = on !== false; ui.smKey = null;
  if (ui.smOn) { const s = smSteps(); if (!s.length) { ui.smOn = false; flash('Draw the walls of this room first, then measure them.'); return; } ui.smKey = s[0].key; ui.smFocus = true; }
  renderRoom();
}
function smAct(a) {
  if (a === 'sm-open') { smOpen(true); return true; }
  if (a === 'sm-close') { smOpen(false); return true; }
  if (a === 'sm-back' || a === 'sm-skip') { smMove(a === 'sm-back' ? -1 : 1); return true; }
  return false;
}
function smMove(d) {
  const s = smSteps(), i = Math.max(0, s.findIndex(x => x.key === ui.smKey));
  const j = i + d; if (j >= s.length) { ui.smKey = null; flash('Site measure: that was the last one in this room.'); renderRoom(); return; }
  ui.smKey = s[Math.max(0, j)].key; ui.smFocus = true; smShow(s[Math.max(0, j)]);
}
// Shows what is being measured: picks the wall or opening, on its wall in elevation.
function smShow(st) {
  if (st && st.wall) ui.elevWall = st.wall;
  if (st && st.sel && !(ui.sel && ui.sel.type === st.sel.type && ui.sel.id === st.sel.id)) select(st.sel); else renderRoom();
}
// A reading goes in the box Site measure is on, through the same change as typing in it, then on to the next box.
function smFill(v) {
  const el = document.querySelector(`#sitemeasure input[data-sm="${CSS.escape(ui.smKey || '')}"]`);
  if (!el) { flash(`Tape: ${fmtLen(v, 1)}. Pick a box in Site measure.`); return; }
  el.value = fmtLen(v); smCommit(el);
}
function smCommit(el) {
  const key = el.dataset.sm, s = smSteps(), i = s.findIndex(x => x.key === key), st = s[i];
  const v = parseLen(el.value);
  if (!st || !isFinite(v) || v <= 0) { flash('Type a size, like 96 or 120 1/2, or pull the tape.'); return; }
  ui.smKey = i + 1 < s.length ? s[i + 1].key : null; ui.smFocus = !!ui.smKey;
  ui.smDone = ui.smDone || {}; ui.smDone[key] = true;
  if (Math.abs(v - st.val) > 1e-6) {
    if (st.key === 'ceil') mutate(() => { S.walls.forEach(w => { if (!w.hidden && !w.island) w.height = v; }); });
    else { el.dataset.obj = st.ref; el.dataset.field = st.field; el.dataset.type = 'len'; el.dispatchEvent(new Event('change', { bubbles: true })); }
  }
  if (!ui.smKey) flash('Site measure: every size in this room is in.');
  smShow(ui.smKey ? s[i + 1] : null);
}
function smRender() {
  let b = document.getElementById('sitemeasure');
  if (!ui.smOn || ui.tab !== 'room') { if (b) b.hidden = true; return; }
  const host = $('#views'); if (!host) return;
  if (!b) { b = document.createElement('div'); b.id = 'sitemeasure'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'Site measure'); }
  if (b.parentNode !== document.body) document.body.appendChild(b);
  b.hidden = false;
  // Over the top right of the plan, elevation or 3D, clear of the view bar.
  { const r = host.getBoundingClientRect(), bar = host.querySelector('.viewbar'), top = r.top + (bar ? bar.getBoundingClientRect().height + 14 : 50); b.style.top = Math.round(top) + 'px'; b.style.left = Math.round(Math.max(r.left + 8, r.right - 8 - Math.min(320, r.width - 16))) + 'px'; b.style.maxHeight = Math.max(200, Math.round(r.bottom - top - 12)) + 'px'; }
  const s = smSteps(), done = ui.smDone || {};
  let g = '', sub = '';
  const rows = s.map(st => {
    let h = '';
    if (st.group !== g) { g = st.group; sub = ''; h += `<div class="sm-g">${esc(g)}${st.wall ? ` <span>${fmtLen(insideLen(wall(st.wall)), 1)}</span>` : ''}</div>`; }
    if (st.sub && st.sub !== sub) { sub = st.sub; h += `<div class="sm-sub">${esc(sub)}</div>`; }
    const cur = st.key === ui.smKey;
    return h + `<label class="sm-row${cur ? ' on' : ''}${done[st.key] ? ' done' : ''}"><span>${done[st.key] ? icon('check') : ''}${esc(st.label)}</span><input type="text" inputmode="decimal" class="num" data-sm="${esc(st.key)}" value="${esc(fmtLen(st.val))}" aria-label="${esc((st.sub ? st.sub + ' ' : '') + st.label)}"></label>`;
  }).join('');
  setHTML(b, `<div class="sm-head">${icon('ruler')}<b>Site measure</b><button class="btn sm" data-act="sm-close" title="Close Site measure">Done</button></div>
    <div class="sm-note">Pull the tape and send the reading: it fills the blue box and moves on. Click any box to measure it again. Works with a Reekon T1 or T1M in keyboard mode, or type the size and press Enter.</div>
    <div class="sm-list">${rows}</div>
    <div class="sm-foot"><button class="btn sm" data-act="sm-back">Back</button><button class="btn sm" data-act="sm-skip">Skip</button>${ui.tapeLast ? `<span>Last reading ${fmtLen(ui.tapeLast, 1)}</span>` : ''}</div>`);
  const el = ui.smKey && b.querySelector(`input[data-sm="${CSS.escape(ui.smKey)}"]`);
  if (el) { el.scrollIntoView({ block: 'nearest' }); if (ui.smFocus) { ui.smFocus = false; el.focus({ preventScroll: true }); el.select(); } }
}
// In a Site measure box the tape's end key (or Enter, Tab, ;) takes the size and moves on; clicking a box measures that one.
document.addEventListener('keydown', e => {
  const el = e.target; if (!el || !el.dataset || el.dataset.sm === undefined) return;
  if (e.key === 'Enter' || e.key === 'Tab' || e.key === ';') { e.preventDefault(); e.stopPropagation(); const v = parseLen(el.value); if (isFinite(v) && v > 0) ui.tapeLast = v; smCommit(el); }
  else if (e.key === 'Escape') { e.preventDefault(); smOpen(false); }
}, true);
document.addEventListener('focusin', e => {
  const el = e.target; if (!el || !el.dataset || el.dataset.sm === undefined || el.dataset.sm === ui.smKey) return;
  ui.smKey = el.dataset.sm; el.select();
  b: { const r = el.closest('.sm-row'); if (!r) break b; document.querySelectorAll('#sitemeasure .sm-row.on').forEach(x => x.classList.remove('on')); r.classList.add('on'); }
});
// A Site measure box changed by hand and left without Enter (clicked away) still counts, without moving on.
document.addEventListener('change', e => {
  const el = e.target; if (!el || !el.dataset || el.dataset.sm === undefined || el.dataset.obj) return;
  e.stopPropagation();
  const st = smSteps().find(x => x.key === el.dataset.sm), v = parseLen(el.value);
  if (!st || !isFinite(v) || v <= 0 || Math.abs(v - st.val) < 1e-6) return;
  if (st.key === 'ceil') mutate(() => { S.walls.forEach(w => { if (!w.hidden && !w.island) w.height = v; }); });
  else { el.dataset.obj = st.ref; el.dataset.field = st.field; el.dataset.type = 'len'; el.dispatchEvent(new Event('change', { bubbles: true })); }
}, true);
