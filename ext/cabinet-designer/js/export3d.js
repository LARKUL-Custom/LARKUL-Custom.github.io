/* ---------- Blender export (0.64.171, opens Blender by itself 0.64.182) ----------
   Ayden 2026-12-02: the in-app pictures still don't look like photos; picked "Export to a pro renderer" (Blender).
   The 3D view, as the Photo render sees it (photoScene in photo.js: every surface with its picture, wood grain surface
   and shine maps, glass, glowing trims, the sun, every can and strip light, the camera where you stand), is saved as
   a .glb file (glTF, the 3D format Blender opens with materials, lights and cameras), together with a small Blender
   script that opens it and sets everything up for a photo: Cycles, a real sky with the sun from the room's time of
   day, soft light levels for the cans, the same picture size as the view, and the camera. Walls and the ceiling
   stay in the file; as in the app the camera sees through their back sides. Look only: nothing in the job changes. */
const BLEND = { busy: false };
function blenderName(s) { return String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim(); }
async function blenderExport(opts = {}) {
  const v = typeof roomViewer !== 'undefined' && roomViewer; if (!v || !v.ok || BLEND.busy) return;
  if (!v.real) { flash('Blender export works from the Realistic look: turn on Realistic first.'); return; }
  BLEND.busy = true; flash('Making the Blender file…');
  try {
    const P = await photoLoad();
    // 0.64.504: the real ground round the house is in the file (site.js), seen through the windows.
    if (typeof siteReady === 'function' && typeof landOf === 'function' && landOf() === 'site' && !SITE.data) { await siteReady(); buildRoom3D(); }
    v.draw();
    // 0.64.549: the website's render queue (queuerender.js) asks for its own picture size.
    const W = opts.w > 0 ? Math.round(opts.w) : Math.round(Math.min(3840, v.host.clientWidth * 2)), H = opts.h > 0 ? Math.round(opts.h) : Math.round(W * v.host.clientHeight / Math.max(1, v.host.clientWidth));
    const glb = await blenderGlbOf(P, v, W, H), { sunDir, skyK } = BLEND.meta;
    const job = blenderName(S.job && S.job.name) || 'Job', room = blenderName((typeof curRoom === 'function' && curRoom() || {}).name) || 'Room';
    // 0.64.199 (Covered Bridge: Blender opened empty): in a job folder the file is named by the room only (the folder
    // already carries the job's name; the two together went past Windows' 260-letter path limit).
    const inJob = typeof jobOutDir === 'function' && jobOutDir('files');
    const base = inJob ? `${room} 3D` : `${job} ${room} 3D`, gName = base + '.glb', pName = base + ' - Blender setup.py';
    // 0.64.285: the setup script carries the add-on's own code, so a room opened without the add-on is set up the same.
    // 0.64.503: the designer file carries the add-on (BLEND_ADDON, walkexport.js) instead of reading it from the app.
    const addon = typeof BLEND_ADDON === 'string' && BLEND_ADDON ? BLEND_ADDON : await fetch('blender/cabinet_designer_blender.py').then(r => r.ok ? r.text() : null).catch(() => null);
    const py = addon && /def import_room/.test(addon) ? blenderAddonScript(gName, addon) : blenderScript(gName, W, H, sunDir, typeof SUN === 'object' ? SUN.hour : 15, skyK);
    const gFile = new File([glb], gName, { type: 'model/gltf-binary' }), pFile = new File([py], pName, { type: 'text/x-python' });
    // 0.64.549: the website's render queue only needs the room file in the job folder; the hub runs Blender in the
    // background itself (server.js /queue), so nothing opens on screen.
    if (opts.queue) {
      if (!(typeof inHub === 'function' && inHub() && typeof saveToJob === 'function')) throw new Error('The render queue runs inside the hub.');
      await saveToJob(gFile, 'files');
      return { glb: null, name: gName, dir: jobOutDir('files'), render: jobOutDir('render') };
    }
    if (typeof inHub === 'function' && inHub() && typeof saveToJob === 'function') {
      const w = await saveToJob(gFile, 'files'); await saveToJob(pFile, 'files');
      // 0.64.182 (Ayden 2026-12-02: "any way for when i click blender for it to automatically do all of it?"): the hub
      // opens Blender on its PC with the room imported, renders it and saves the picture in the job's Renderings folder.
      const dir = typeof jobOutDir === 'function' && jobOutDir('files');
      let opened = null;
      if (dir && typeof Hub === 'object' && Hub.api) opened = await Hub.api('/blender/open', { method: 'POST', json: { dir, render: jobOutDir('render') || dir, name: gName } }).catch(e => ({ error: e && e.message || String(e) }));
      if (opened && opened.ok) flash(`Blender is opening with the room and rendering it; the picture goes to Renderings as “${String(opened.picture || '').split(/[\\/]/).pop()}”.`);
      else flash(`Blender files saved to ${w}.${opened && opened.error ? ' ' + opened.error : ''} In Blender: File › Import › Cabinet Designer room, pick “${gName}”, then F12.`);
    } else if (typeof window.cdViewerBlender === 'function') {
      // 0.64.500: LARKUL Viewer's Windows app (viewer-app/) saves both files and opens Blender with the room set up.
      const r = await window.cdViewerBlender({ glb: new Uint8Array(glb), py, glbName: gName, pyName: pName, job });
      flash(r && r.ok ? `Blender is opening with the room. Files saved in ${r.dir}. Press F12 in Blender for the photo.` : `Blender files saved in ${r && r.dir || 'Documents'}. ${r && r.error || ''} In Blender: Scripting tab › Open the .py › Run, then F12.`);
    } else {
      [gFile, pFile].forEach(f => { const u = URL.createObjectURL(f); const a = document.createElement('a'); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); });
      flash('Blender files downloaded. In Blender: File › Import › Cabinet Designer room, then F12 (no add-on: keep both files in one folder, Scripting tab › Open the .py › Run).');
    }
    return { glb, py, name: gName };
  } catch (e) { console.warn('Blender export', e); if (opts.queue) throw e; flash('Blender export did not work here: ' + (e && e.message || e)); return null; }
  finally { BLEND.busy = false; }
}
// The room in viewer v as a .glb for Blender, W x H pixels (0.64.535: split out of blenderExport so Print's Blender
// renders make the same file from the print viewer). Everything up to the exporter runs straight away, so the caller
// may put the job's room back as soon as this returns; the promise gives the file's bytes.
function blenderGlbOf(P, v, W, H) {
  // Everything in the room, walls you look through included (as if standing inside it).
  const { scene, camera } = photoScene(P, v, { inside: true, blender: true });
  if (camera.isPerspectiveCamera) { camera.aspect = W / H; camera.updateProjectionMatrix(); }
  camera.name = 'Cabinet Designer view'; scene.add(camera);
  // glTF lights shine down their own -Z: each light is turned to face its target, and the target goes inside it.
  const sunDir = new P.Vector3(0, 1, 0); let nLamps = 0;
  const lights = []; scene.traverse(o => { if (o.isLight) lights.push(o); });
  lights.forEach(l => {
    l.updateMatrixWorld(true);
    if (l.target) {
      l.target.updateMatrixWorld(true);
      const t = new P.Vector3().setFromMatrixPosition(l.target.matrixWorld), p = new P.Vector3().setFromMatrixPosition(l.matrixWorld);
      if (l.isDirectionalLight) { sunDir.copy(p).sub(t).normalize(); l.userData = { cd: 'sun', k: l.intensity }; l.name = 'Sun'; }
      else { l.userData = { cd: 'can', k: l.intensity, r: l.radius || 0, blend: l.penumbra }; l.name = 'Can light ' + (++nLamps); }
      if (l.target.parent) l.target.parent.remove(l.target);
      l.lookAt(t); l.add(l.target); l.target.position.set(0, 0, -1);
    } else if (l.isPointLight) { l.userData = { cd: 'strip', k: l.intensity }; l.name = 'Light ' + (++nLamps); }
  });
  // For the Cabinet Designer add-on in Blender (blender/cabinet_designer_blender.py): picture size and sun.
  // 0.64.191: the 3D view's Light pick. Lights only: a night sky (almost no light from outside). Lights off needs nothing
  // here: photoScene leaves the room's lights out and their glows are plain.
  const night = typeof noDayNow === 'function' && noDayNow(), skyK = night ? 0.004 : 0.35;
  // 0.64.285 (Ayden 2026-12-07: "blender keeps adding global light", a closed room of four walls): Blender lights the room
  // the way the 3D view does. Steady light on: its one even light (a soft panel over the ceiling and one from your side
  // of the room), no sun, no room lights. The wall the camera looks through stays in the file (hidden from the camera
  // only), so the sky gets in only through windows, doorways and open sides. A room shut on every side: no sun at all. A room with no ceiling lights drawn gets the soft
  // light from overhead the 3D view gives it. Lights off: the room's lights stay out (photoScene).
  const L = blenderLights(v);
  if (L.steady || L.closed) lights.filter(l => L.steady || l.isDirectionalLight).forEach(l => { if (l.parent) l.parent.remove(l); });
  scene.userData = { cd_room: 1, cd_w: W, cd_h: H, cd_sun: [sunDir.x, sunDir.y, sunDir.z], cd_hour: typeof SUN === 'object' ? SUN.hour : 15, cd_sky: skyK, cd_light: typeof lightMode === 'function' ? lightMode() : 'day',
    cd_steady: L.steady ? 1 : 0, cd_closed: L.closed ? 1 : 0, cd_fill: L.fill, cd_box: L.box, cd_bg: L.bg };
  // Solid colour pictures go in as JPEG (a fraction of the size); cut-out pictures (plants, trees) keep their
  // see-through edges as PNG, and surface and shine maps stay exact (PNG).
  const cut = new Set();
  scene.traverse(o => { if (!o.isMesh) return; [].concat(o.material).forEach(m => { if (m && m.map && (m.alphaTest > 0 || m.transparent)) cut.add(m.map); }); });
  scene.traverse(o => { if (!o.isMesh) return; [].concat(o.material).forEach(m => { if (m && m.map) m.map.userData.mimeType = cut.has(m.map) ? 'image/png' : 'image/jpeg'; }); });
  BLEND.meta = { sunDir, skyK };
  return new P.GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: true, maxTextureSize: 2048 });
}
// How the room is lit in the 3D view, for Blender (0.64.285). box: the room's walls and ceiling in metres (three.js axes,
// y up) for the light panels; bg: the 3D view's backdrop colour, what the camera sees past the room.
function blenderLights(v) {
  // 0.64.638: a print picture with Steady light (the bid's room pictures) is lit the same way in Blender.
  const steady = (typeof steadyNow === 'function' && steadyNow()) || !!(v && v.printSteady), off = typeof lightsOffNow === 'function' && lightsOffNow();
  const walls = (S.walls || []).filter(w => !w.hidden && !w.island);
  const holes = (typeof fixtList === 'function' ? fixtList() : S.fixtures || []).some(f => typeof fixtHole === 'function' && fixtHole(f));
  const open = typeof walkOpenSides === 'function' ? walkOpenSides(S.walls).segs.length > 0 : true;
  const closed = walls.length >= 3 && !holes && !open;
  const lamps = (typeof roomLights === 'function' && roomLights().some(l => l.kind === 'ceiling')) || (typeof AUTO_CEIL === 'object' && AUTO_CEIL.n > 0);
  // The 3D view's soft overhead light: strong with no ceiling lights, a little with them (1 = the no-lamps strength).
  const fill = steady ? 0 : !lamps ? 1 : off && closed ? 0.12 : 0;
  // The room's walls on the plan (plan x, y = 3D x, z), up to its ceiling.
  const xs = walls.flatMap(w => [w.x1, w.x2]), ys = walls.flatMap(w => [w.y1, w.y2]), ch = typeof ceilHeight === 'function' ? ceilHeight() : 96;
  const IN = 0.0254, box = walls.length ? [Math.min(...xs), 0, Math.min(...ys), Math.max(...xs), ch, Math.max(...ys)].map(x => Math.round(x * IN * 1000) / 1000) : null;
  const bg = steady ? '#e4e1db' : v.scene.background && v.scene.background.isColor ? '#' + v.scene.background.getHexString() : '#dcdad5';
  return { steady, closed, fill, box, bg };
}
// The setup script with the add-on inside (0.64.285): imports the .glb beside it exactly as the add-on does.
function blenderAddonScript(glbName, addon) {
  return `# Cabinet Designer: Blender setup for "${glbName}"
# 1. Keep this file and the .glb in the same folder.
# 2. Open Blender (4.2 or newer, free from blender.org), click the Scripting tab at the top.
# 3. Text > Open... pick this file, then click Run Script (the play button).
# 4. Press F12 for the photo. Image > Save As to keep it.
# (With the Cabinet Designer add-on installed, File > Import > Cabinet Designer room does the same.)
${addon.replace(/\nif __name__ == '__main__':\n    register\(\)\s*$/, '\n')}

GLB = ${JSON.stringify(glbName)}


def _here():
    sd = bpy.context.space_data
    if sd and sd.type == 'TEXT_EDITOR' and sd.text and sd.text.filepath:
        return os.path.dirname(bpy.path.abspath(sd.text.filepath))
    for t in bpy.data.texts:
        if t.filepath and t.filepath.endswith('.py') and 'Blender setup' in t.filepath:
            return os.path.dirname(bpy.path.abspath(t.filepath))
    return os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else os.getcwd()


_path = os.path.join(_here(), GLB)
if not os.path.exists(_path):
    raise FileNotFoundError('Put "%s" in the same folder as this script: %s' % (GLB, _path))
import_room(_path, True)
print('Cabinet Designer: room ready. Press F12 to render.')
`;
}
// The Blender script (Blender 3.6 or newer): opens the .glb that sits beside it and sets the scene up for a photo.
function blenderScript(glbName, W, H, sun, hour, skyK = 0.35) {
  const el = Math.max(2, Math.asin(Math.max(-1, Math.min(1, sun.y))) * 180 / Math.PI);
  // three.js y up / -z north into Blender z up / y north: the glTF importer turns (x, y, z) into (x, -z, y).
  const rot = Math.atan2(sun.x, sun.z) * 180 / Math.PI;
  return `# Cabinet Designer: Blender setup for "${glbName}"
# 1. Keep this file and the .glb in the same folder.
# 2. Open Blender (3.6 or newer, free from blender.org), click the Scripting tab at the top.
# 3. Text > Open... pick this file, then click Run Script (the play button).
# 4. Press F12 for the photo. Image > Save As to keep it.
# The room comes in with its materials, lights and your 3D view as the camera. As in the app, you can see in
# through the back of walls and the ceiling; to remove a wall completely, click it and press H.
import bpy, os, math

GLB = ${JSON.stringify(glbName)}
W, H = ${W}, ${H}
SUN_ELEVATION, SUN_ROTATION = ${el.toFixed(1)}, ${rot.toFixed(1)}  # degrees, sky colour for the room's time of day (${hour}:00)

def here():
    sd = bpy.context.space_data
    if sd and sd.type == 'TEXT_EDITOR' and sd.text and sd.text.filepath:
        return os.path.dirname(bpy.path.abspath(sd.text.filepath))
    for t in bpy.data.texts:
        if t.filepath and t.filepath.endswith('.py') and 'Blender setup' in t.filepath:
            return os.path.dirname(bpy.path.abspath(t.filepath))
    return os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else os.getcwd()

path = os.path.join(here(), GLB)
if not os.path.exists(path):
    raise FileNotFoundError('Put "%s" in the same folder as this script: %s' % (GLB, path))

# A clean scene, then the room.
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=path)
scn = bpy.context.scene

# The camera from the app.
cams = [o for o in scn.objects if o.type == 'CAMERA']
if cams:
    scn.camera = cams[0]
scn.render.resolution_x, scn.render.resolution_y, scn.render.resolution_percentage = W, H, 100

# Light levels: the sun as in the app (from the room's time of day); cans and strips get household strengths.
for o in scn.objects:
    if o.type != 'LIGHT':
        continue
    kind = o.get('cd', '')
    if kind == 'sun':
        o.data.energy = 3.5 * min(1.5, max(0.05, float(o.get('k', 3.8)) / 3.8))
        o.data.angle = math.radians(0.6)
    elif o.data.type == 'SPOT':
        o.data.energy = 40.0 * max(0.2, float(o.get('k', 1.0)))
        o.data.shadow_soft_size = float(o.get('r', 0)) or 0.03  # 0.64.308: the can's trim (CAN_BEAM.r)
        o.data.spot_blend = float(o.get('blend', 0.6))
    elif o.data.type == 'POINT':
        o.data.energy = 8.0 * max(0.2, float(o.get('k', 1.0)))
        o.data.shadow_soft_size = 0.05

# Like the app: the camera sees through the back of walls and the ceiling (so you can look in from outside),
# while light still bounces off both sides.
for m in bpy.data.materials:
    if not m.use_backface_culling or not m.use_nodes:
        continue
    mt = m.node_tree
    mo = next((n for n in mt.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output), None)
    if not mo or not mo.inputs['Surface'].links:
        continue
    src = mo.inputs['Surface'].links[0].from_socket
    geo = mt.nodes.new('ShaderNodeNewGeometry')
    lp = mt.nodes.new('ShaderNodeLightPath')
    both = mt.nodes.new('ShaderNodeMath')
    both.operation = 'MULTIPLY'
    clear = mt.nodes.new('ShaderNodeBsdfTransparent')
    mix = mt.nodes.new('ShaderNodeMixShader')
    mt.links.new(geo.outputs['Backfacing'], both.inputs[0])
    mt.links.new(lp.outputs['Is Camera Ray'], both.inputs[1])
    mt.links.new(both.outputs['Value'], mix.inputs['Fac'])
    mt.links.new(src, mix.inputs[1])
    mt.links.new(clear.outputs['BSDF'], mix.inputs[2])
    mt.links.new(mix.outputs['Shader'], mo.inputs['Surface'])

# A real sky for the light through the windows (its sun disc is off: the sun light above does the sunshine).
world = bpy.data.worlds.new('Sky') if not scn.world else scn.world
scn.world = world
try:
    world.use_nodes = True
except Exception:
    pass
nt = world.node_tree
nt.nodes.clear()
sky = nt.nodes.new('ShaderNodeTexSky')
try:
    sky.sky_type = 'NISHITA'
    sky.sun_disc = False
    sky.sun_elevation = math.radians(SUN_ELEVATION)
    sky.sun_rotation = math.radians(SUN_ROTATION)
    sky.sun_intensity = 0.6
except Exception:
    pass
bg = nt.nodes.new('ShaderNodeBackground')
bg.inputs['Strength'].default_value = ${skyK}  # sky light (0.35 by day; almost none with Lights only)
out = nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(sky.outputs['Color'], bg.inputs['Color'])
nt.links.new(bg.outputs['Background'], out.inputs['Surface'])

# Cycles, cleaned up, on the graphics card when there is one.
scn.render.engine = 'CYCLES'
scn.cycles.samples = 512
scn.cycles.use_adaptive_sampling = True
scn.cycles.use_denoising = True
scn.cycles.max_bounces = 8
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            if any(d.type == kind for d in prefs.devices):
                for d in prefs.devices:
                    d.use = True
                scn.cycles.device = 'GPU'
                break
        except Exception:
            continue
except Exception:
    pass
for vt in ('AgX', 'Filmic'):
    try:
        scn.view_settings.view_transform = vt
        break
    except Exception:
        continue
scn.view_settings.exposure = 0.0
print('Cabinet Designer: room ready. Press F12 to render.')
`;
}
