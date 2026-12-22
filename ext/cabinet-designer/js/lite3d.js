/* ---------- Light 3D mode (0.64.668) ----------
   Ayden 2026-12-22: "any performance fixes we can implement into the drawing app ... i would prefer to make it just run
   better in general for my employees who have worse hardware"; asked whether he wanted a light mode: "yes".
   What a frame of the Realistic 3D view costs on a small graphics chip: every surface works out every shadow the view
   can have, and the Realistic look keeps a full set ready (the sun, 4 can and 4 lamp shadows, lightRig3) so a room
   change builds no looks again. Each lamp shadow is several looks into its shadow picture for every pixel, and a lamp
   shining all round (a pendant, a sconce) six. Measured on Covered Bridge's kitchen drawn without a graphics card (the
   nearest to a weak chip we can test): 455 ms a frame with the full shadow set, under 20 ms with only the sun's.
   Light 3D mode draws the room's 3D view and Walk in the app:
   - with the sun's shadow only: the cans and lamps still light the room exactly as before (every light, its colour, its
     switch, Lights off, the time of day), they just cast no shadow of their own; the soft corner shade (and its
     4-second bake, realbake.js) still darkens under the uppers and in the corners.
   - within a pixel budget, stepping the shade and then the size down while the view turns and back to full the moment it
     stops (the same check phones and tablets have had since 0.64.639, touchRes3 in real3d.js).
   Never used for anything that is kept or sent: a direct draw (Save image, marks, Blender, Photo render, the render
   queue, the job's picture) draws the full look (Viewer3D.draw marks it v.pic), Print has its own 3D view, and walk files
   carry none of this (they have their own phone and Best performance modes). Nothing that builds cabinets reads it.
   One switch, Settings › Look and feel › Light 3D mode (kept on this computer): Automatic (on by itself on a phone or
   tablet, a computer drawing 3D without its graphics card, a small built-in graphics chip, or a computer with 4 or fewer
   cores or 4 GB or less), On, Off. */
'use strict';
const LITE3 = { auto: null, why: '' };
// What Automatic picks for this computer (worked out once), and why.
function lite3Auto() {
  if (LITE3.auto !== null) return LITE3.auto;
  let why = '';
  try {
    // Automated runs (the cabinet guard) draw without a graphics card: they keep the full look unless a test asks.
    if (typeof navigator === 'object' && navigator.webdriver && window.cdLiteTest !== true) { LITE3.auto = false; LITE3.why = ''; return false; }
    let gpu = '';
    try {
      const cv = document.createElement('canvas'), gl = cv.getContext('webgl2') || cv.getContext('webgl');
      if (gl) { const x = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || ''); const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); }
    } catch (_) {}
    const cores = +navigator.hardwareConcurrency || 0, mem = +navigator.deviceMemory || 0;
    if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) why = 'this browser draws 3D without the graphics card';
    else if (typeof aoCoarse === 'function' && aoCoarse()) why = 'a phone or tablet';
    else if (/intel.*\b(hd|uhd)\b.*graphics/i.test(gpu) && !/iris|arc/i.test(gpu)) why = 'a small built-in graphics chip';
    else if (/mali|adreno|powervr/i.test(gpu)) why = 'a small graphics chip';
    else if (cores && cores <= 4) why = cores + ' processor cores';
    else if (mem && mem <= 4) why = mem + ' GB of memory';
  } catch (_) {}
  LITE3.why = why; LITE3.auto = !!why;
  return LITE3.auto;
}
// The pick (Settings › Look and feel): 'auto', 'on' or 'off'.
function lite3Pick() { const p = typeof look === 'object' && look && look.lite3; return p === 'on' || p === 'off' ? p : 'auto'; }
function lite3On() { const p = lite3Pick(); return p === 'on' ? true : p === 'off' ? false : lite3Auto(); }
// Does Light 3D mode apply to this draw of viewer v? Only the room's 3D view (and the stand-ins that get other rooms
// ready for it, preload.js), only frames on screen: never a picture (v.pic, a direct draw).
function liteFor3(v) { return !!(v && v.liteOk && !v.pic && lite3On()); }
// The notes under the switch: what it is now (always shown) and what it does (with the help text).
function lite3Note() {
  const p = lite3Pick(), a = lite3Auto();
  return p === 'auto' ? (a ? `Automatic: on for this computer (${LITE3.why}).` : 'Automatic: off for this computer.') : p === 'on' ? 'On.' : 'Off.';
}
const LITE3_MORE = 'Makes the Realistic 3D and Walk much easier on slower computers, phones and tablets: only the sun casts shadows (every light still lights the room the same, with its switches, Lights off and the time of day), and the picture is a little softer while you turn it. Saved images, print, Photo render, Blender and walk files always get the full look. Automatic turns it on for phones, tablets and slower computers.';
// The first time Automatic turns it on for a computer, the 3D view says so once (and where to change it).
function lite3Told() {
  if (LITE3.told || lite3Pick() !== 'auto') return; LITE3.told = true;
  try { if (localStorage.getItem('cdLite3Told')) return; localStorage.setItem('cdLite3Told', '1'); } catch (_) { return; }
  setTimeout(() => { if (typeof flash === 'function') flash(`Light 3D mode is on for this computer (${LITE3.why}), so the 3D runs smoother: only the sun casts shadows. Saved images, print and walk files get the full look. Settings › Look and feel to change it.`); }, 0);
}
