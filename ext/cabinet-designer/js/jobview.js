// 0.64.491 (Ayden 2026-12-16: "when i swap jobs we need to reset to default views so floor plan and out of walk mode or
// anything else just generic floor plan"): every job opens on the plain floor plan.
// Root cause: the app's view state (ui in app.js, WALK, the mark tool, the room menu's Joined house pick, Just cabinets)
// lives for the whole browser session, and loadJobState (jobs.js), the one path every job open goes through (Job manager,
// Mozaik import, Bid Reader import), only swapped the job data and cleared a few picks. So the last job's Walk, 3D or
// elevation, half-drawn molding/top/soffit, measure, picks and room-menu choice carried into the next job.
// jobViewReset() is that one reset. It runs before the new job's data goes in (so Walk ends on the job it was in), and
// only touches how the app is looking at a job, never the job itself: computer-wide likes (Realistic on/off, dims, layers,
// wall see-through, folded panels, dock size, sun, Steady light) stay as they were.
// A 3D view popped out to a second screen stays out and builds the new job (pop3d.js); only the main window goes to plan.
'use strict';
// The view-state fields of ui that belong to the job on screen, with their "nothing going on" value.
const JOB_VIEW_UI = () => ({
  viewMode: 'plan', view2d: 'plan', full3d: false, elevWall: null, elevZ: null,
  // Picks
  sel: null, multi: [], multiW: [], partSel: null, partEdit: null, hsSel: null, hoodPick: null, pnPick: null, texPick: null,
  moldSel: '', moldRun: -1, moldSplit: '', moldSplitT: NaN, moldFrom: null, sofPick: null, beamPick: null, cgEdit: null, topRun: '', ctxTop: null,
  // Tools and modes
  placing: null, drawing: null, drawWalls: false, typed: '', ghost: null, ghostLib: null, fixtGhost: null, shapeGhost: null,
  ghostBlocked: false, dropCab: null, drag: null, edrag: null, drawMold: false, sofDraw: null, flrDraw: null, beamDraw: null, stDraw: null,
  placeLight: false, mdim: null, measure: null, chainDim: null, topEdit: null, quick: null, qeBig: false, lgEdit: false,
  // Open fronts, curtains and the per-job lists
  open: {}, openPart: {}, cutPick: null, cutPickOpen: false, cutRoom: 'all', setRoom: null,
  // The room menu's Joined house (0.64.487) starts off: the job opens on room 1 alone.
  house3d: false,
});
function jobViewReset() {
  // Walk ends (full screen and mouse lock with it) while the job it walked is still loaded.
  try { if (typeof WALK === 'object' && WALK.on && typeof walkStop === 'function') walkStop(); } catch (_) {}
  // The mark tool (marks.js) stops.
  try { if (typeof MK === 'object' && MK.on && typeof markStop === 'function') markStop(); } catch (_) {}
  try { if (typeof mdHot !== 'undefined') mdHot = null; if (typeof mgDrag !== 'undefined') mgDrag = null; } catch (_) {}
  Object.assign(ui, JOB_VIEW_UI());
  // Remembered on this computer by the room menu (0.64.487) and the plan's Just cabinets switch (0.64.488): back to off.
  try { localStorage.removeItem(KEY + '.house3d'); } catch (_) {}
  try { if (typeof planLeanV !== 'undefined' && planLeanV) { planLeanV = false; localStorage.setItem(KEY + '.planLean', '0'); } } catch (_) {}
  if (typeof hideCtx === 'function') try { hideCtx(); } catch (_) {}
  if (typeof roomViewer !== 'undefined' && roomViewer) roomViewer.fitted = false;
  if (typeof designerViewer !== 'undefined' && designerViewer) designerViewer.fitted = false;
  // A popped-out 3D window builds the new job when it next can.
  if (typeof POP3 === 'object') POP3.key = '';
}
