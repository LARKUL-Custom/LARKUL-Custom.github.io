// House compass (0.64.466, Ayden 2026-12-16: "the global light, i should be able to swap the position of the sun so i can
// realistically have the sun work for this house"). One north for the whole job: drag the north arrow on the plan (or
// type it in Room › Walls › North). Every room of the house turns with it (joined rooms keep their real turn to each
// other), and the sun then rises in the real east, crosses the real south and sets in the real west, as high as it
// really gets at the job's latitude in the month picked. Realistic, Walk, walk files, Photo render and Blender all take
// it from realLight, so nothing else changes how it works. Look only: no cabinet, price or cut list follows it.
// S.job.compass = { deg, room, lat, month }: deg = which way north points on room's plan, clockwise from the top of the
// plan. A room can still keep its own pick (Room › Sun: Through the windows, or plan top faces N/E/S/W).
'use strict';
const COMPASS_LAT0 = 40.7, COMPASS_MONTH0 = 9; // Salt Lake City; September (the equinox: the middle of the year's sun)
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const degNorm = d => ((d % 360) + 360) % 360;
const m2deg = M => (M ? Math.atan2(M.s || 0, M.c === undefined ? 1 : M.c) * 180 / Math.PI : 0);
function compassOf() { const c = S && S.job && S.job.compass; return c && isFinite(+c.deg) ? c : null; }
// The sky the sun moves in (real3d.js sunAt), or null for the old fixed path (no compass set).
function sunSkyNow() {
  const c = compassOf(); if (!c) return null;
  return { lat: isFinite(+c.lat) && c.lat !== '' ? +c.lat : COMPASS_LAT0, month: +c.month >= 1 && +c.month <= 12 ? +c.month : COMPASS_MONTH0 };
}
// Which way north points on room rm's own plan (degrees clockwise from the top), or null. A room joined to the room the
// north was set in turns with it; a room on its own is taken as drawn the same way up.
function northDeg(rm) {
  const c = compassOf(); if (!c || !rm) return null;
  let d = +c.deg;
  if (c.room && c.room !== rm.id && typeof houseOf === 'function') {
    const h = houseOf(rm.id), a = h.find(x => x.r.id === c.room), b = h.find(x => x.r.id === rm.id);
    if (a && b) d += m2deg(a.M) - m2deg(b.M);
  }
  return degNorm(d);
}
// North in the 3D scene (degrees clockwise from scene -z), for sunFacing: the room the north was set in may be drawn
// in the scene already (a house), else through rm's own place.
function northScene(rm) {
  const c = compassOf(); if (!c || !rm) return null;
  const HM = typeof HOUSE3 === 'object' && HOUSE3.M ? HOUSE3.M : {};
  if (c.room && HM[c.room]) return degNorm(+c.deg + m2deg(HM[c.room]));
  const d = northDeg(rm); return d === null ? null : degNorm(d + m2deg(HM[rm.id]));
}
// Sets north to deg on the open room's plan ('' or null clears it). Light only: the 3D view relights, nothing rebuilds.
function compassSet(deg, keepUndo) {
  if (!keepUndo) snapshot();
  const c = S.job.compass || {};
  if (deg === '' || deg === null || !isFinite(+deg)) { if (c.deg !== undefined) { delete c.deg; delete c.room; } }
  else { c.deg = Math.round(degNorm(+deg) * 10) / 10; c.room = S.roomId; }
  S.job.compass = c; save(); sunRelight();
}
function compassField(k, v) {
  snapshot(); const c = (S.job.compass = S.job.compass || {});
  if (v === '' || v === null) delete c[k]; else c[k] = +v;
  save(); sunRelight();
}
// The 3D views take the new sun (same lights, same shaders: only directions and levels change), the compass redraws.
function sunRelight() {
  if (typeof viewers !== 'undefined') viewers.forEach(v => { if (v.ok && v.real) { v.fitShadow(); v.renderer.shadowMap.needsUpdate = true; v.requestRender(); } });
  // 0.64.504: the real ground round the house turns with north too (site.js).
  if (typeof siteTurnAll === 'function') siteTurnAll();
  compassDraw();
}

/* ---------- The north arrow on the plan ---------- */
// Bottom left of the plan: N points the way north is; the small sun shows where the sun is at the time picked.
function compassDraw() {
  const card = document.getElementById('plan-card'); if (!card) return;
  let el = document.getElementById('compass');
  if (!el) {
    el = document.createElement('div'); el.id = 'compass'; el.className = 'compass';
    el.setAttribute('role', 'slider'); el.setAttribute('aria-label', 'North on the plan'); el.tabIndex = 0;
    card.appendChild(el);
  }
  const rm = typeof curRoom === 'function' ? curRoom() : null, d = northDeg(rm), set = d !== null;
  el.hidden = !(typeof ui === 'object' && ui.tab === 'room' && ui.viewMode === 'plan') || !rm;
  el.classList.toggle('unset', !set);
  const a = (set ? d : 0) * Math.PI / 180, R = 26, px = (r, t) => `${(32 + Math.sin(t) * r).toFixed(1)} ${(32 - Math.cos(t) * r).toFixed(1)}`;
  // Where the sun is in the sky now, on this plan (its compass direction turned by north).
  let sun = '';
  const sky = sunSkyNow();
  if (set && sky && typeof sunAt === 'function' && typeof SUN === 'object') {
    const s = sunAt(SUN.hour), e = s.dir.x, nn = -s.dir.z, az = Math.atan2(e, nn); // compass bearing of the sun
    const up = s.day > 0.02, r = up ? 20 : 12;
    sun = `<g class="cmp-sun${up ? '' : ' down'}"><circle cx="${px(r, a + az).split(' ')[0]}" cy="${px(r, a + az).split(' ')[1]}" r="4.2"/></g>`;
  }
  el.setAttribute('aria-valuenow', set ? String(Math.round(d)) : '');
  el.setAttribute('aria-valuetext', set ? `North ${Math.round(d)} degrees from the top of the plan` : 'North not set');
  el.title = set
    ? `North: ${Math.round(d)}° from the top of the plan (${northWord(d)}). Drag the arrow to turn it (hold Alt for single degrees); the sun follows in Realistic, Walk, walk files, Photo render and Blender. ${MONTHS[sky.month - 1]}, latitude ${sky.lat}° (Room › Walls). Double-click clears it.`
    : 'North not set: the sun comes in through the windows. Drag the arrow to where north really is on this plan (from the plans\' north arrow), and the sun rises and sets on the right sides of the house.';
  el.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true"><circle class="cmp-ring" cx="32" cy="32" r="${R + 4}"/>`
    + [0, 90, 180, 270].map(t => { const r0 = t ? R - 1 : R + 1; return `<text x="${px(r0 - 4, a + t * Math.PI / 180).split(' ')[0]}" y="${px(r0 - 4, a + t * Math.PI / 180).split(' ')[1]}" class="cmp-l${t ? '' : ' n'}" dominant-baseline="central" text-anchor="middle">${'NESW'[t / 90]}</text>`; }).join('')
    + `<path class="cmp-tail" d="M${px(16, a + Math.PI)} L${px(3.5, a + Math.PI / 2)} L${px(3.5, a - Math.PI / 2)} Z"/><path class="cmp-arrow" d="M${px(17, a)} L${px(3.5, a + Math.PI / 2)} L${px(3.5, a - Math.PI / 2)} Z"/>${sun}</svg>${set ? '' : '<span class="cmp-set">Set north</span>'}`;
}
const northWord = d => { const w = ['up', 'up and right', 'right', 'down and right', 'down', 'down and left', 'left', 'up and left'][Math.round(degNorm(d) / 45) % 8]; return `north is ${w} on this plan`; };
// Dragging the arrow turns north; the 3D view follows as it turns. One undo step for the whole drag.
(() => {
  let drag = null;
  const angAt = (el, e) => { const b = el.getBoundingClientRect(); return degNorm(Math.atan2(e.clientX - (b.left + b.width / 2), -(e.clientY - (b.top + b.height / 2))) * 180 / Math.PI); };
  // The arrow follows the pointer: north on this room's plan is where it points, turned back to the room it's stored for.
  const put = (e, el) => {
    let d = angAt(el, e); d = e.altKey ? Math.round(d) : Math.round(d / 5) * 5;
    compassSet(d, true);
  };
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest && e.target.closest('#compass'); if (!el || e.button !== 0) return;
    e.preventDefault(); e.stopPropagation(); snapshot(); drag = { el, id: e.pointerId }; try { el.setPointerCapture(e.pointerId); } catch (_) {}
    put(e, el);
  }, true);
  document.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) { e.preventDefault(); put(e, drag.el); } }, true);
  const end = e => { if (!drag || e.pointerId !== drag.id) return; drag = null; if (typeof renderDock === 'function') renderDock(); else if (typeof render === 'function') render(); };
  document.addEventListener('pointerup', end, true); document.addEventListener('pointercancel', end, true);
  document.addEventListener('dblclick', e => { if (e.target.closest && e.target.closest('#compass') && compassOf()) { compassSet(null); flash('North cleared: the sun comes in through the windows again. Undo puts it back.'); } }, true);
  document.addEventListener('keydown', e => {
    if (!(e.target && e.target.id === 'compass')) return;
    const st = e.altKey ? 1 : 5, d = northDeg(curRoom()) || 0;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); compassSet(d - st); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); compassSet(d + st); }
  });
})();
// Room › Walls: north, month and latitude (job-wide), beside the room's own Sun pick.
function compassFields() {
  const rm = curRoom(), d = northDeg(rm), sky = sunSkyNow() || { lat: COMPASS_LAT0, month: COMPASS_MONTH0 }, c = S.job.compass || {};
  return `<label class="f"><span>North</span><input type="text" inputmode="decimal" data-compass="deg" value="${d === null ? '' : Math.round(d * 10) / 10}" placeholder="Not set" aria-label="North, degrees clockwise from the top of the plan" title="Which way north points on this room's plan, in degrees clockwise from the top of the plan (0 = up, 90 = right). Whole house: rooms joined at doorways turn with it. Or drag the north arrow on the plan. Empty = not set (the sun comes in through the windows)."></label>`
    + `<label class="f"><span>Time of year</span><select data-compass="month" aria-label="Time of year" title="How high the sun gets and how long the day is (the 21st of the month)."${d === null ? ' disabled' : ''}>${MONTHS.map((m, i) => `<option value="${i + 1}"${i + 1 === sky.month ? ' selected' : ''}>${m}</option>`).join('')}</select></label>`
    + `<label class="f"><span>Latitude</span><input type="text" inputmode="decimal" data-compass="lat" value="${isFinite(+c.lat) && c.lat !== undefined ? c.lat : ''}" placeholder="${COMPASS_LAT0}" aria-label="Latitude" title="How far north the house is (degrees). Empty = ${COMPASS_LAT0} (Salt Lake City)."${d === null ? ' disabled' : ''}></label>`;
}
document.addEventListener('change', e => {
  const k = e.target && e.target.dataset && e.target.dataset.compass; if (!k) return;
  const v = e.target.value.trim();
  if (k === 'deg') { if (v !== '' && !isFinite(+v)) { flash('North is a number of degrees (0 = the top of the plan, 90 = right).'); return; } compassSet(v === '' ? null : +v); if (typeof renderDock === 'function') renderDock(); return; }
  if (k === 'lat' && v !== '' && !(isFinite(+v) && Math.abs(+v) <= 66)) { flash('Latitude is in degrees, between -66 and 66.'); return; }
  compassField(k, v === '' ? '' : +v);
});
