// 0.64.488 (Ayden 2026-12-16: "when looking at the floor plan have an option to remove features that i dont really need
// since cabinets are what im after, like remove the lights and the curtains and all extras really"): Just cabinets.
// A view setting for this computer (not saved in the job, nothing deleted): the floor plan on screen leaves out lights,
// curtains and blinds, furniture, wall lights, mirrors, decor, loose 3D models, foot rails, ceiling drops, soffits, beams,
// raised floor areas and Wave Wall art. Walls, doors, windows, openings, stairs, appliances, sinks, cabinets, tops and
// molding stay. 3D, Walk, elevations and print are not changed. What is hidden can't be clicked on the plan either.
// Placing lights or a fixture still shows what you are placing; the item you have picked (e.g. in 3D) still shows.
const PLAN_EXTRA_KINDS = new Set(['curtain', 'walllight', 'mirror', 'decor', 'furniture', 'model', 'rail', 'trim']);
let planLeanV = null;
function planLeanSet() { if (planLeanV === null) { try { planLeanV = localStorage.getItem(KEY + '.planLean') === '1'; } catch (_) { planLeanV = false; } } return planLeanV; }
// On for the screen plan only: print (ui.printing) keeps everything.
const planLean = () => planLeanSet() && !ui.printing;
const planExtra = f => !!f && PLAN_EXTRA_KINDS.has(f.kind);
function planLeanToggle() {
  planLeanV = !planLeanSet();
  try { localStorage.setItem(KEY + '.planLean', planLeanV ? '1' : '0'); } catch (_) {}
  const s = ui.sel;
  if (planLeanV && s && s.type === 'fixt' && planExtra(fixtById(s.id))) select(null);
  if (ui.viewMode === 'plan') renderPlan();
  renderDock();
  flash(planLeanV ? 'Floor plan shows just cabinets: lights, curtains, furniture and other extras are hidden.' : 'Floor plan shows everything again.');
}
function planLeanBox() {
  const on = planLeanSet();
  return `<div class="psec box">${secHead('eye', 'Floor plan', 'teal')}
    <div class="row-actions"><button class="btn${on ? ' on' : ''}" data-act="v-plan-lean" aria-pressed="${on}" title="Hide lights, curtains, furniture and other extras on the floor plan">${icon(on ? 'eyeoff' : 'eye')}Just cabinets: ${on ? 'on' : 'off'}</button></div>
    <div class="note show">${on ? 'Lights, curtains and blinds, furniture, wall lights, mirrors, decor, soffits, beams and floor areas are hidden on the floor plan.' : 'Hide lights, curtains, furniture and other extras on the floor plan.'} Walls, doors, windows and appliances stay. Only the plan on this computer; 3D, Walk and print are not changed.</div></div>`;
}
// The plan's drawing pieces (views2d.js renderPlan) and clicks (fixtHit, sofHitPlan) ask here.
function planLeanWrap(name) {
  const f = window[name]; if (typeof f !== 'function') return;
  // Placing lights shows the lights.
  window[name] = function (...a) { return planLean() && !(name === 'lightsPlanSVG' && ui.placeLight) ? (name === 'sofHitPlan' ? null : '') : f.apply(this, a); };
}
['lightsPlanSVG', 'ceilDropsSVG', 'floorPlanSVG', 'floorPlanTagsSVG', 'soffitPlanSVG', 'beamPlanSVG', 'wwaPlanSVG', 'sofHitPlan'].forEach(planLeanWrap);
if (typeof vAct === 'function') {
  const vActLean = vAct;
  vAct = function (a, id) {
    if (a === 'v-plan-lean') { planLeanToggle(); return true; }
    return vActLean(a, id);
  };
}
