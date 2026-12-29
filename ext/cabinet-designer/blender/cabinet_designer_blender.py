# Cabinet Designer add-on for Blender (4.2 or newer, made for 5.1).
# Adds File > Import > Cabinet Designer room (.glb), and a "Cabinet Designer" tab in the 3D view's side bar (N key)
# with Import room and Render photo buttons. The .glb comes from the Blender button in Cabinet Designer's 3D view
# (Realistic on); it lands in the job's Exports folder. Importing sets everything up for a photo: Cycles on the
# graphics card, denoised, a real sky from the room's time of day, household light strengths, the camera where you
# stood in the app and the same picture shape. As in the app, the camera sees through the back of walls and the
# ceiling, so you can look in from outside; to remove a wall completely click it and press H.
bl_info = {
    "name": "Cabinet Designer",
    "author": "LARKUL Custom",
    "version": (1, 11, 0),
    "blender": (4, 2, 0),
    "location": "File > Import > Cabinet Designer room (.glb); 3D view side bar > Cabinet Designer",
    "description": "Import Cabinet Designer rooms ready for a photo-real Cycles render",
    "category": "Import-Export",
}

import math
import os

import bpy
from bpy.props import BoolProperty, StringProperty
from bpy_extras.io_utils import ImportHelper


def _gpu_on(scn):
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
    except Exception:
        return False
    for kind in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            if any(d.type == kind for d in prefs.devices):
                for d in prefs.devices:
                    d.use = (d.type == kind)  # the card only: ticking the CPU too made renders slower and loaded the processor (CD 0.64.744)
                scn.cycles.device = 'GPU'
                return True
        except Exception:
            continue
    return False


def _see_through_backs(objs=None):
    # Single-sided surfaces (walls, ceiling): camera rays pass through their back, light does not.
    # CD 0.64.295 (Ayden: "some of the molding there is like black voids"): only the room's shell (objects tagged
    # cd_shell) gets this. Molding, cabinets and the rest show both sides: seen from behind, an open molding profile let the
    # camera look into the dark inside of it. The shell's materials are copied first when something else shares them.
    mats = None
    objs = list(objs or [])
    shell = [o for o in objs if o.type == 'MESH' and o.get('cd_shell')]
    if shell:
        others = set()
        for o in objs:
            if o.type == 'MESH' and not o.get('cd_shell'):
                others.update(s.material for s in o.material_slots if s.material)
        mats, copies = set(), {}
        for o in shell:
            for slot in o.material_slots:
                m = slot.material
                if not m:
                    continue
                if m in others:
                    if m.name not in copies:
                        copies[m.name] = m.copy()
                    slot.link = 'OBJECT'
                    slot.material = copies[m.name]
                    m = copies[m.name]
                mats.add(m)
    for m in (mats if mats is not None else bpy.data.materials):
        if not m.use_backface_culling or not m.node_tree or m.get('cd_backs'):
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
        m['cd_backs'] = 1


def _lights(objs):
    for o in objs:
        if o.type != 'LIGHT':
            continue
        kind, k = o.get('cd', ''), float(o.get('k', 1.0))
        if kind == 'sun':
            o.data.energy = 3.5 * min(1.5, max(0.05, k / 3.8))
            o.data.angle = math.radians(0.6)
        elif o.data.type == 'SPOT':
            o.data.energy = 40.0 * max(0.2, k)
            o.data.shadow_soft_size = float(o.get('r', 0)) or 0.03  # 0.64.308: the can's trim (CAN_BEAM.r in the app)
            o.data.spot_blend = float(o.get('blend', 0.6))
        elif o.data.type == 'POINT':
            o.data.energy = 8.0 * max(0.2, k)
            o.data.shadow_soft_size = 0.05


def _sky(scn, sun, hour, strength=0.35):
    el = max(2.0, math.degrees(math.asin(max(-1.0, min(1.0, sun[1])))))
    rot = math.degrees(math.atan2(sun[0], sun[2]))
    world = scn.world or bpy.data.worlds.new('Sky')
    scn.world = world
    try:
        world.use_nodes = True
    except Exception:
        pass
    nt = world.node_tree
    nt.nodes.clear()
    sky = nt.nodes.new('ShaderNodeTexSky')
    for attr, val in (('sky_type', 'NISHITA'), ('sun_disc', False), ('sun_elevation', math.radians(el)),
                      ('sun_rotation', math.radians(rot)), ('sun_intensity', 0.6)):
        try:
            setattr(sky, attr, val)
        except Exception:
            pass
    bg = nt.nodes.new('ShaderNodeBackground')
    bg.inputs['Strength'].default_value = strength
    out = nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(sky.outputs['Color'], bg.inputs['Color'])
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])


def _hex(h, d=(0.86, 0.85, 0.83)):
    try:
        h = str(h).lstrip('#')
        c = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
        return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    except Exception:
        return list(d)


def _dark_world(scn, sky_k, closed, steady, bg):
    """CD 0.64.285: the camera sees the 3D view's plain backdrop past the room (Light Path: camera rays only), not a
    sky. The sky still lights the outside of the walls; with every wall standing (the ones in front only hidden from
    the camera) it gets in only through windows, doorways and open sides."""
    nt = scn.world.node_tree
    bgn = nt.nodes.get('Background')
    out = next((n for n in nt.nodes if n.type == 'OUTPUT_WORLD'), None)
    if not bgn or not out:
        return
    bgn.inputs['Strength'].default_value = sky_k
    seen = nt.nodes.new('ShaderNodeBackground')
    seen.name = 'Backdrop'
    seen.inputs['Color'].default_value = _hex(bg) + [1.0]
    seen.inputs['Strength'].default_value = 1.0
    lp = nt.nodes.new('ShaderNodeLightPath')
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs['Fac'])
    nt.links.new(bgn.outputs['Background'], mix.inputs[1])
    nt.links.new(seen.outputs['Background'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])


def _panel(name, loc, rot, sx, sy, watts, color=(1.0, 0.96, 0.91)):
    ld = bpy.data.lights.new(name, 'AREA')
    ld.shape = 'RECTANGLE'
    ld.size, ld.size_y = max(0.1, sx), max(0.1, sy)
    ld.energy = watts
    ld.color = color
    try:
        ld.spread = math.radians(180)
    except Exception:
        pass
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    ob.rotation_euler = rot
    try:
        ob.visible_camera = False
        ob.visible_glossy = False
    except Exception:
        pass
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _room_light(scn, box, fill, steady, cam):
    """CD 0.64.285: the 3D view's own soft light. fill: the overhead light it gives a room with no ceiling lights drawn
    (1 = full). Steady light: an even panel over the whole ceiling and a soft one from the camera's side of the room."""
    if not box or (not fill and not steady):
        return
    # three.js (x, y up, z) into Blender (x, -z, y).
    x0, y0, z0, x1, y1, z1 = [float(v) for v in box]
    bx0, bx1, by0, by1, bz0, bz1 = x0, x1, -z1, -z0, y0, y1
    cx, cy, w, d, hi = (bx0 + bx1) / 2, (by0 + by1) / 2, bx1 - bx0, by1 - by0, bz1 - bz0
    area = max(0.5, w * d)
    if steady or fill:
        k = 6.5 if steady else 9.0 * float(fill)
        _panel('Cabinet Designer room light', (cx, cy, bz1 - 0.03), (0, 0, 0), w * 0.92, d * 0.92, k * area)
    if steady and cam:
        # From the camera's side of the room, a little above eye height, facing the middle of the room.
        import mathutils
        p = cam.matrix_world.translation
        dx, dy = p.x - cx, p.y - cy
        L = math.hypot(dx, dy) or 1.0
        dx, dy = dx / L, dy / L
        # Stop just inside the walls on the camera's side.
        t = min((w / 2 - 0.25) / abs(dx) if abs(dx) > 1e-3 else 1e9, (d / 2 - 0.25) / abs(dy) if abs(dy) > 1e-3 else 1e9)
        loc = mathutils.Vector((cx + dx * t, cy + dy * t, bz0 + hi * 0.62))
        aim = mathutils.Vector((cx, cy, bz0 + hi * 0.4)) - loc
        rot = aim.to_track_quat('-Z', 'Y').to_euler()
        _panel('Cabinet Designer steady key light', loc, rot, min(3.0, max(w, d) * 0.6), hi * 0.5, 45.0 * max(1.0, area / 12.0))


def _outside_through_windows(objs):
    """CD 0.64.293 (Ayden: the outside landscape only through the windows): the yard, trees and ground are hidden from
    the camera itself, so past the room there is nothing. A view through window glass is a transmission ray in Cycles,
    not a camera ray, so they still show through the windows, and they still throw shadows and bounce light in."""
    n = 0
    for o in objs:
        if o.get('cd_land'):
            try:
                o.visible_camera = False
                n += 1
            except Exception:
                pass
    return n


def _hide_front_walls(objs):
    """CD 0.64.285: walls the app hides because the camera looks through them stand in the file (so no light gets in
    where they are) but the camera sees past them."""
    n = 0
    for o in objs:
        if o.get('cd_hide'):
            try:
                o.visible_camera = False
                o.visible_glossy = False
                n += 1
            except Exception:
                pass
    return n


def _principled(m):
    nt = m.node_tree if m and m.node_tree else None
    return nt, (next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None) if nt else None)


def _inp(p, *names):
    for n in names:
        if n in p.inputs:
            return p.inputs[n]
    return None


def _kind(m, objs):
    """What a material is, for the photo finish (CD 0.64.411). The app tags wood and stone tops (cd_kind, from its
    surface maps) and the floor and wall stone pieces (object tags); the rest goes by how it looks."""
    if any(o.get('cd_floor') for o in objs):
        return 'floor'
    if any(o.name.startswith('Wall stone') for o in objs):
        return 'stone'
    return str(m.get('cd_kind') or '')


def _finish(m, kind):
    """CD 0.64.411 (Ayden 2026-12-14: the Blender render "doesnt feel as good as it should"): real finishes, one rule per
    kind of surface, on top of what the app sends (picture, grain surface map, shine map):
    wood (doors, boxes, panels): a thin satin lacquer coat over the grain, so the fronts pick up soft reflections;
    tops (quartz, stone): polished, the shine map made glossier; floor: a finished floor's clear coat, so cans and
    windows reflect in it; wall stone (its picture comes unshaded from the app, the joints are real grooves in the
    shape): nothing darker than dark stone, a deeper surface, matte."""
    nt, p = _principled(m)
    if not p or m.get('cd_finish'):
        return
    coat, coat_r = _inp(p, 'Coat Weight', 'Clearcoat'), _inp(p, 'Coat Roughness', 'Clearcoat Roughness')
    rough = _inp(p, 'Roughness')
    def scale_rough(k, lo=0.03):
        if rough.links:
            src = rough.links[0].from_socket
            mm = nt.nodes.new('ShaderNodeMath')
            mm.operation = 'MULTIPLY'
            mm.use_clamp = True
            mm.inputs[1].default_value = k
            nt.links.new(src, mm.inputs[0])
            nt.links.new(mm.outputs['Value'], rough)
        else:
            rough.default_value = max(lo, rough.default_value * k)
    def normal_k(k):
        nm = next((n for n in nt.nodes if n.type == 'NORMAL_MAP'), None)
        if nm:
            nm.inputs['Strength'].default_value = k
    if kind == 'wood':
        if coat and coat_r:
            coat.default_value, coat_r.default_value = 0.18, 0.32
        normal_k(1.6)
    elif kind == 'top':
        scale_rough(0.45)
        if coat and coat_r:
            coat.default_value, coat_r.default_value = 0.3, 0.06
    elif kind == 'floor':
        if coat and coat_r:
            coat.default_value, coat_r.default_value = 0.35, 0.16
        normal_k(1.4)
    elif kind == 'stone':
        base = _inp(p, 'Base Color')
        if base and base.links:
            src = base.links[0].from_socket
            mx = nt.nodes.new('ShaderNodeMix')
            mx.data_type = 'RGBA'
            mx.blend_type = 'LIGHTEN'
            mx.inputs['Factor'].default_value = 1.0
            nt.links.new(src, mx.inputs['A'])
            mx.inputs['B'].default_value = (0.03, 0.026, 0.022, 1.0)
            nt.links.new(mx.outputs['Result'], base)
        scale_rough(1.15)
        normal_k(2.0)
    elif kind in GLOW:
        _glow(nt, p, GLOW[kind])
    elif kind == 'wall':
        # CD 0.64.510: a painted wall. Plaster gets its own surface, worked out at every point of the room (no picture that
        # repeats); Orange peel and Knockdown keep the app's finish picture.
        if str(m.get('cd_wall') or '') == 'plaster':
            _plaster(m, nt, p)
    else:
        return
    m['cd_finish'] = kind


# CD 0.64.516 (Ayden 2026-12-17: "not enough glow from the lighbulb inside the shade", "dont know its on"): a lit bulb
# and a lamp shade or frosted diffuser with the bulb on inside look as bright as they do in a photo. The app sends their
# glow at the room's light Strength and color (0 with the light off: then nothing changes); the camera and reflections
# see it brighter, by GLOW (outside face, inside face). The light they throw on the room stays the lamp's own (the bulbs
# are left out of shadows so they never block it), so the room's light balance is unchanged.
# CD 0.64.519 (Ayden 2026-12-17, island pendants blown out to flat white: "are these supposed to be so bright"): a shade
# is soft on the outside and bright inside where the bulb shines on it (the face seen from its back), and the glow fades
# where the surface turns away from the camera, so pleats and the shade's shape still read. Bulbs stay white-hot.
GLOW = {'bulb': (30.0, 30.0), 'shade': (1.3, 3.0), 'diffuser': (2.0, 3.5)}
GLOW_EDGE = 0.7  # how much the glow fades where a shade's surface turns edge-on to the camera


def _glow(nt, p, k):
    st = _inp(p, 'Emission Strength')
    if not st or st.links or st.default_value <= 0:
        return
    N, L = nt.nodes, nt.links
    s0, (ko, ki) = st.default_value, k
    def math(op, a, b, c=None):
        n = N.new('ShaderNodeMath'); n.operation = op
        for i, v in enumerate((a, b, c)[:3 if c is not None else 2]):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                L.new(v, n.inputs[i])
        return n.outputs['Value']
    lp = N.new('ShaderNodeLightPath')
    seen = math('MAXIMUM', lp.outputs['Is Camera Ray'], lp.outputs['Is Glossy Ray'])
    kk = ko
    if ki != ko or GLOW_EDGE and ko < 10:
        geo = N.new('ShaderNodeNewGeometry')
        kk = math('MULTIPLY_ADD', geo.outputs['Backfacing'], ki - ko, ko)
        lw = N.new('ShaderNodeLayerWeight')
        fade = math('MULTIPLY_ADD', lw.outputs['Facing'], -GLOW_EDGE, 1.0)
        kk = math('MULTIPLY', kk, fade)
    # strength = s0 * (1 + seen * (k - 1))
    km1 = math('SUBTRACT', kk, 1.0) if not isinstance(kk, float) else kk - 1.0
    boost = math('MULTIPLY_ADD', seen, km1, 1.0)
    L.new(math('MULTIPLY', boost, s0), st)


# CD 0.64.510 (Ayden 2026-12-17: "plaster walls, you know how its not perfect and you can kind of see the texture"): how
# deep the plaster's unevenness is, in metres (swells over a foot or two, the trowel passes, the lip where passes lap,
# the sand grain). Real hand-troweled walls are a millimetre or two out; the low sun and the cans grazing the wall show it.
PLASTER = {'swell': 0.004, 'pass': 0.003, 'lap': 0.0001, 'grain': 0.00007, 'cell': 5.5, 'shine': 0.17, 'tone': 0.035}


def _srgb_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _plaster(m, nt, p):
    """Hand-troweled plaster on wall material m: soft swells, overlapping trowel passes (each a slightly tilted flat that
    blends into the next, a faint lip where one laps the other), a fine sand grain, a little shine where the trowel
    pressed and a slight tone drift, all from the point's place in the room so a long wall never repeats."""
    N, L = nt.nodes, nt.links
    def node(kind, **kw):
        n = N.new(kind)
        for k, v in kw.items():
            setattr(n, k, v)
        return n
    def math(op, a, b, clamp=False):
        n = node('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, x in enumerate((a, b)):
            if isinstance(x, (int, float)):
                n.inputs[i].default_value = x
            else:
                L.new(x, n.inputs[i])
        return n.outputs['Value']
    def noise(vec, scale, detail, rough=0.5):
        n = node('ShaderNodeTexNoise')
        if 'noise_dimensions' in dir(n):
            n.noise_dimensions = '3D'
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value, n.inputs['Roughness'].default_value = scale, detail, rough
        L.new(vec, n.inputs['Vector'])
        return n
    pos = node('ShaderNodeNewGeometry').outputs['Position']
    # The passes are swept arcs: the point is pushed about by a soft noise first.
    warp = noise(pos, 1.4, 2.0)
    wv = node('ShaderNodeVectorMath', operation='SUBTRACT')
    L.new(warp.outputs['Color'], wv.inputs[0]); wv.inputs[1].default_value = (0.5, 0.5, 0.5)
    ws = node('ShaderNodeVectorMath', operation='SCALE'); L.new(wv.outputs['Vector'], ws.inputs[0]); ws.inputs['Scale'].default_value = 0.16
    pw = node('ShaderNodeVectorMath', operation='ADD'); L.new(pos, pw.inputs[0]); L.new(ws.outputs['Vector'], pw.inputs[1])
    pwv = pw.outputs['Vector']
    cell = PLASTER['cell']
    # Each pass: a flat tilted its own way (random per cell), blended smoothly into its neighbours.
    vs = node('ShaderNodeTexVoronoi', feature='SMOOTH_F1')
    vs.inputs['Scale'].default_value, vs.inputs['Smoothness'].default_value, vs.inputs['Randomness'].default_value = cell, 1.0, 1.0
    L.new(pwv, vs.inputs['Vector'])
    tilt = node('ShaderNodeVectorMath', operation='SUBTRACT'); L.new(vs.outputs['Color'], tilt.inputs[0]); tilt.inputs[1].default_value = (0.5, 0.5, 0.5)
    off = node('ShaderNodeVectorMath', operation='SUBTRACT'); L.new(pwv, off.inputs[0]); L.new(vs.outputs['Position'], off.inputs[1])
    dot = node('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L.new(tilt.outputs['Vector'], dot.inputs[0]); L.new(off.outputs['Vector'], dot.inputs[1])
    pas = math('MULTIPLY', dot.outputs['Value'], cell * 2.0 * PLASTER['pass'])
    # The lip where one pass laps the next.
    ve = node('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE')
    ve.inputs['Scale'].default_value, ve.inputs['Randomness'].default_value = cell, 1.0
    L.new(pwv, ve.inputs['Vector'])
    lr = node('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
    L.new(ve.outputs['Distance'], lr.inputs['Value'])
    lr.inputs['From Min'].default_value, lr.inputs['From Max'].default_value = 0.0, 0.14
    lr.inputs['To Min'].default_value, lr.inputs['To Max'].default_value = PLASTER['lap'], 0.0
    swell = noise(pos, 1.1, 2.0, 0.45)
    sw = math('MULTIPLY', math('SUBTRACT', swell.outputs['Fac'], 0.5), 2.0 * PLASTER['swell'])
    grain = noise(pos, 900.0, 1.0, 0.5)
    gr = math('MULTIPLY', math('SUBTRACT', grain.outputs['Fac'], 0.5), 2.0 * PLASTER['grain'])
    height = math('ADD', math('ADD', sw, pas), math('ADD', lr.outputs['Result'], gr))
    bump = node('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 1.0
    if 'Distance' in bump.inputs:
        bump.inputs['Distance'].default_value = 1.0
    L.new(height, bump.inputs['Height'])
    nin = _inp(p, 'Normal')
    if nin:
        for lk in list(nin.links):
            L.remove(lk)
        L.new(bump.outputs['Normal'], nin)
    # A little shine where the trowel pressed: smoother deep in a pass, flatter paint at the laps and in the swells.
    rough = _inp(p, 'Roughness')
    if rough:
        for lk in list(rough.links):
            L.remove(lk)
        sh = noise(pos, 3.0, 2.0)
        r0 = math('MULTIPLY', math('MULTIPLY', ve.outputs['Distance'], 4.0, True), sh.outputs['Fac'])
        L.new(math('SUBTRACT', 0.95, math('MULTIPLY', r0, PLASTER['shine'] * 2.0)), rough)
    # The paint, with a slight tone drift (no picture: the app's tone picture would repeat).
    base = _inp(p, 'Base Color')
    hexc = str(m.get('cd_paint') or '').lstrip('#')
    if base and len(hexc) == 6:
        rgb = [_srgb_lin(int(hexc[i:i + 2], 16) / 255.0) for i in (0, 2, 4)]
        for lk in list(base.links):
            L.remove(lk)
        tn = noise(pos, 0.9, 2.0)
        k = math('ADD', 1.0 - PLASTER['tone'], math('MULTIPLY', tn.outputs['Fac'], PLASTER['tone'] * 1.6))
        mul = node('ShaderNodeVectorMath', operation='SCALE')
        mul.inputs[0].default_value = rgb
        L.new(k, mul.inputs['Scale'])
        L.new(mul.outputs['Vector'], base)


def _finishes(objs):
    users = {}
    for o in objs:
        if o.type == 'MESH':
            for s in o.material_slots:
                if s.material:
                    users.setdefault(s.material, []).append(o)
    n = 0
    for m, os_ in users.items():
        k = _kind(m, os_)
        if k:
            _finish(m, k)
            if k == 'bulb':
                for o in os_:
                    o.visible_shadow = False
            n += 1
    return n



# CD 0.64.511 (Ayden 2026-12-17, picked "soft rounded edges" for realism; "my doors are as square as possible"): in the
# picture only, every cabinet, door, panel, top and molding edge is eased by EASE metres (about 1/40"), the softening
# sanding and paint give even a crisp machined edge. It catches the thin line of light a real photo shows; a perfectly
# sharp edge reads as plastic. Nothing in the drawing, cut list or CNC changes. Walls, ceiling, floor, the yard, glass
# and lights are left as they are.
EASE = 0.0006


def _ease_edges(objs):
    skip = set()
    for o in objs:
        if o.type == 'MESH' and (o.get('cd_shell') or o.get('cd_floor') or o.get('cd_land') or o.get('cd_hide')):
            skip.update(s.material for s in o.material_slots if s.material)
    mats = set()
    for o in objs:
        if o.type == 'MESH' and not (o.get('cd_shell') or o.get('cd_floor') or o.get('cd_land')):
            mats.update(s.material for s in o.material_slots if s.material)
    n = 0
    for m in mats - skip:
        nt, p = _principled(m)
        if not p or m.get('cd_ease') or m.get('cd_kind') == 'wall':
            continue
        tr = _inp(p, 'Transmission Weight', 'Transmission')
        em = _inp(p, 'Emission Strength')
        if (tr and not tr.links and tr.default_value > 0.5) or (em and em.default_value > 0.5 and _lit(p)):
            continue
        nin = _inp(p, 'Normal')
        if not nin:
            continue
        bv = nt.nodes.new('ShaderNodeBevel')
        bv.samples = 6
        bv.inputs['Radius'].default_value = EASE
        if nin.links:
            src = nin.links[0].from_socket
            nt.links.new(src, bv.inputs['Normal'])
        nt.links.new(bv.outputs['Normal'], nin)
        m['cd_ease'] = 1
        n += 1
    return n


def _lit(p):
    c = _inp(p, 'Emission Color', 'Emission')
    if not c:
        return False
    if c.links:
        return True
    v = c.default_value
    return (v[0] + v[1] + v[2]) > 0.05


# CD 0.64.511 (Ayden 2026-12-17, picked "real camera framing"): the photo framed like an interior photographer's. With
# the camera tipped up or down less than STRAIGHT_MAX degrees, it is levelled and the picture shifted (a shift lens) so
# the same spot stays in the middle and walls, cabinet sides and door edges stand straight up instead of leaning in.
# Steeper views (looking down into a room from above) are left as they are. A depth of field (off unless switched on in
# the side bar, 0.64.515) focuses on what the
# middle of the picture looks at. Both can be turned off in the Cabinet Designer side bar.
STRAIGHT_MAX = 30.0
FSTOP = 8.0


def _cam_straight(cam, on=True):
    if not cam or cam.type != 'CAMERA':
        return False
    import mathutils
    if 'cd_rot0' not in cam:
        cam['cd_rot0'] = list(cam.rotation_euler) if cam.rotation_mode == 'XYZ' else list(cam.matrix_world.to_euler('XYZ'))
        cam['cd_shift0'] = cam.data.shift_y
    if not on:
        cam.rotation_mode = 'XYZ'
        cam.rotation_euler = mathutils.Euler(cam['cd_rot0'], 'XYZ')
        cam.data.shift_y = cam['cd_shift0']
        cam['cd_straight'] = 0
        return False
    cam.rotation_mode = 'XYZ'
    cam.rotation_euler = mathutils.Euler(cam['cd_rot0'], 'XYZ')
    bpy.context.view_layer.update()
    mw = cam.matrix_world.copy()
    fwd = (mw.to_3x3() @ mathutils.Vector((0, 0, -1))).normalized()
    tilt = math.degrees(math.asin(max(-1.0, min(1.0, fwd.z))))
    if abs(tilt) < 0.2 or abs(tilt) > STRAIGHT_MAX or cam.parent:
        cam['cd_straight'] = 0
        return False
    yaw = math.atan2(fwd.y, fwd.x) - math.pi / 2
    cam.rotation_euler = mathutils.Euler((math.pi / 2, 0.0, yaw), 'XYZ')
    # The old middle of the picture is put back in the middle by shifting the picture (Blender's shift units depend on
    # the sensor fit and picture shape, so it is measured: the spot moves in a straight line with the shift).
    d = cam.data
    if d.type == 'PERSP':
        from bpy_extras.object_utils import world_to_camera_view
        scn = bpy.context.scene
        tgt = mw.translation + fwd * 10.0
        def at(sh):
            d.shift_y = sh
            bpy.context.view_layer.update()
            return world_to_camera_view(scn, cam, tgt).y
        s0 = cam['cd_shift0']
        v0, v1 = at(s0), at(s0 + 0.1)
        d.shift_y = s0 + 0.1 * (0.5 - v0) / (v1 - v0) if abs(v1 - v0) > 1e-6 else s0
    cam['cd_straight'] = 1
    return True


def _cam_focus(scn, cam, on=True):
    if not cam or cam.type != 'CAMERA':
        return
    d = cam.data
    d.dof.use_dof = bool(on)
    import mathutils
    bpy.context.view_layer.update()
    mw = cam.matrix_world
    o = mw.translation
    fwd = (mw.to_3x3() @ mathutils.Vector((0, 0, -1))).normalized()
    # Through the middle of the picture (the shift moves it off the camera's axis).
    up = (mw.to_3x3() @ mathutils.Vector((0, 1, 0))).normalized()
    rx, ry = scn.render.resolution_x, scn.render.resolution_y
    sensor = d.sensor_width if (d.sensor_fit == 'HORIZONTAL' or (d.sensor_fit == 'AUTO' and rx >= ry)) else d.sensor_height
    ray = (fwd + up * (d.shift_y * sensor / max(d.lens, 1.0))).normalized() if d.type == 'PERSP' else fwd
    dist = 3.0
    try:
        hit, loc, _n, _i, ob, _m = scn.ray_cast(bpy.context.view_layer.depsgraph, o, ray)
        if hit:
            dist = max(0.3, (loc - o).length)
    except Exception:
        pass
    d.dof.focus_distance = dist
    d.dof.aperture_fstop = FSTOP


def _set_straight(self, context):
    _cam_straight(context.scene.camera, bool(self.cd_straight))
    _cam_focus(context.scene, context.scene.camera, bool(context.scene.camera and context.scene.camera.data.dof.use_dof))


PHOTO_EV = 0.6
# CD 0.64.573: the light level at which a cabinet shows its own colour is kept in this range (a white cabinet can't
# reach paper white through AgX without burning out the room), and the exposure in MATCH_EV.
MATCH_K = (0.6, 1.6)
MATCH_EV = (-6.0, 6.0)
# CD 0.64.582 (Ayden 2026-12-18: the vanity "not dark enough"): the cabinets matched at their middle light level came out a
# touch light where it shows (the fronts facing the camera are lit above the middle; toe kicks and sides pull it down).
# The light level matched is now the one 60% of the cabinet pixels are under: the lit fronts show the texture.
MATCH_AT = 0.6
# CD 0.64.634 (Ayden 2026-12-21, Refuge family kitchen: "look at how bright this blender render is"): exposing for the
# cabinets never burns the room out. Under ceiling cans the cabinet fronts stand in the shade of the uppers and the
# counter, and the tops, floor and walls take about 4 times their light: the light painted fronts matched at their own
# colour set the exposure to +3.3 (10x) and every top, wall and the floor went flat white. A photographer exposing for the
# cabinets still keeps the brightest parts of the room from burning out: the light that 97% of what the camera sees of the
# room's surfaces (not the sky, glass, metal or glowing bulbs) is under may come out no brighter than MATCH_HI, which AgX
# shows as a bright white with its shading still in it (about 233 of 255). Refuge: +3.3 -> +2.1. A room whose cabinets
# get light like the rest of it (Covered Bridge master bath +0.57) is not changed. The app's Photo render does the same
# (photo.js PHOTO_MATCH.hi3).
MATCH_HI = 3.0
MATCH_HI_AT = 0.97


def _exr_read(path):
    """The channels of an uncompressed scanline OpenEXR file (what _cabinet_exposure writes; one part or Blender's
    multi-part multilayer file), as numpy arrays (h, w), top row first. Blender's Python can't read a multilayer
    file's passes itself."""
    import struct
    import numpy as np
    with open(path, 'rb') as f:
        data = f.read()
    if data[:4] != b'\x76\x2f\x31\x01':
        raise ValueError('not an OpenEXR file')
    multi = bool(data[5] & 0x10)
    pos, parts = 8, []
    def cstr(p):
        e = data.index(b'\0', p)
        return data[p:e].decode('latin-1'), e + 1
    while True:
        chans, win, h = [], None, {}
        while True:
            name, pos = cstr(pos)
            if not name:
                break
            _typ, pos = cstr(pos)
            size = struct.unpack_from('<i', data, pos)[0]
            pos += 4
            val = data[pos:pos + size]
            pos += size
            if name == 'channels':
                q = 0
                while val[q:q + 1] != b'\0':
                    e = val.index(b'\0', q)
                    chans.append((val[q:e].decode('latin-1'), struct.unpack_from('<i', val, e + 1)[0]))
                    q = e + 1 + 16
            elif name == 'dataWindow':
                win = struct.unpack_from('<4i', val, 0)
            elif name == 'compression' and val[0] != 0:
                raise ValueError('compressed OpenEXR')
            elif name == 'type' and b'tiled' in val:
                raise ValueError('tiled OpenEXR')
        if chans:
            parts.append((sorted(chans), win))
        if not multi or data[pos:pos + 1] == b'\0':
            pos += 1 if multi else 0
            break
    dt = {1: np.float16, 2: np.float32, 0: np.uint32}
    out, made = {}, []
    for chans, (x0, y0, x1, y1) in parts:
        w, hh = x1 - x0 + 1, y1 - y0 + 1
        made.append((chans, w, y0, {c: out.setdefault(c, np.zeros((hh, w), np.float32)) for c, _ in chans}))
        pos += 8 * hh  # this part's line offsets
    while pos + 8 <= len(data):
        pn = 0
        if multi:
            pn = struct.unpack_from('<i', data, pos)[0]
            pos += 4
        y, n = struct.unpack_from('<ii', data, pos)
        pos += 8
        chans, w, y0, arrs = made[pn]
        q = pos
        for c, pt in chans:
            t = dt[pt]
            arrs[c][y - y0] = np.frombuffer(data, t, w, q).astype(np.float32)
            q += np.dtype(t).itemsize * w
        pos += n
    return out


def _view_k(scn, a):
    """The light level k at which a surface of linear colour a comes out of the scene's view transform (exposure 0) as
    bright as its own picture: a strip of a*k is put through the view transform (save_render) and read back."""
    import numpy as np
    import tempfile
    lin = np.asarray(a, np.float64)
    enc = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(np.maximum(lin, 0), 1 / 2.4) - 0.055)
    Y = np.array([0.2126, 0.7152, 0.0722])
    want = float(enc @ Y)
    ks = np.exp(np.linspace(np.log(MATCH_K[0]), np.log(MATCH_K[1]), 81))
    im = bpy.data.images.new('cd_match_strip', len(ks), 1, float_buffer=True)
    path = os.path.join(tempfile.gettempdir(), 'cd_match_strip.png')
    vs, isf = scn.view_settings, scn.render.image_settings
    keep = (vs.exposure, isf.file_format, isf.color_mode, isf.color_depth)
    try:
        for cs in ('Linear Rec.709', 'Linear'):
            try:
                im.colorspace_settings.name = cs
                break
            except Exception:
                continue
        px = np.ones((len(ks), 4), np.float32)
        px[:, :3] = np.outer(ks, lin)
        im.pixels.foreach_set(px.ravel())
        vs.exposure = 0.0
        isf.file_format, isf.color_mode, isf.color_depth = 'PNG', 'RGB', '16'
        im.save_render(path, scene=scn)
        got = bpy.data.images.load(path)
        try:
            got.colorspace_settings.name = 'Non-Color'  # the picture's own (display) values, not turned back to light
            out = np.array(got.pixels[:], np.float64).reshape(-1, len(ks), got.channels)[0, :, :3] @ Y
        finally:
            bpy.data.images.remove(got)
    finally:
        bpy.data.images.remove(im)
        vs.exposure = keep[0]
        isf.file_format, isf.color_mode, isf.color_depth = keep[1], keep[2], keep[3]
        try:
            os.remove(path)
        except Exception:
            pass
    if out[0] >= want:
        return float(ks[0])
    if out[-1] <= want:
        return float(ks[-1])
    return float(np.interp(want, out, ks))


def _cabinet_exposure(scn, report=None):
    """CD 0.64.573 (Ayden 2026-12-18: the Covered Bridge W2 walnut vanity rendered about 60% lighter and more orange than
    its texture, "we need it to match our texture"). A photographer shooting cabinets exposes for the cabinets: a quick
    small render reads how lit the cabinets in view look (what the camera sees over their colour pass, on the objects the
    app tags cd_cab: fronts, boxes, panels, not pulls, glass or tops), and the exposure is set so that, at their middle light
    level, they come out at their own texture's colour through the view transform. The rest of the room falls where it
    falls. The app's Photo render does the same (photo.js photoMatch). Returns the exposure, or None (no cabinet in view;
    PHOTO_EV stays)."""
    import numpy as np
    import tempfile
    cabs = [o for o in scn.objects if o.type == 'MESH' and o.get('cd_cab') and o.visible_get()]
    if not cabs or not scn.camera:
        return None
    r, cy, vl = scn.render, scn.cycles, bpy.context.view_layer
    isf = r.image_settings
    keep = dict(pct=r.resolution_percentage, samples=cy.samples, adapt=cy.use_adaptive_sampling, den=cy.use_denoising,
                fp=r.filepath, fmt=(isf.file_format, isf.color_depth, isf.exr_codec, isf.color_mode),
                media=getattr(isf, 'media_type', None),
                passes=(vl.use_pass_diffuse_direct, vl.use_pass_diffuse_indirect, vl.use_pass_diffuse_color, vl.use_pass_object_index),
                idx={o.name: o.pass_index for o in scn.objects})
    path = os.path.join(tempfile.gettempdir(), 'cd_cabinet_probe.exr')
    try:
        on = set(cabs)
        for o in scn.objects:
            o.pass_index = 1 if o in on else 0
        r.resolution_percentage = max(1, min(100, round(100 * 360 / max(1, r.resolution_x))))
        cy.samples, cy.use_adaptive_sampling, cy.use_denoising = 32, False, False
        vl.use_pass_diffuse_color = vl.use_pass_object_index = True
        try:
            isf.file_format = 'OPEN_EXR_MULTILAYER'
        except Exception:
            isf.media_type = 'MULTI_LAYER_IMAGE'  # Blender 5: picked by media type first
            isf.file_format = 'OPEN_EXR_MULTILAYER'
        isf.color_depth = '32'
        isf.exr_codec = 'NONE'
        r.filepath = path
        bpy.ops.render.render(write_still=True)
        ch = _exr_read(path)
    finally:
        r.resolution_percentage, cy.samples, cy.use_adaptive_sampling, cy.use_denoising = keep['pct'], keep['samples'], keep['adapt'], keep['den']
        r.filepath = keep['fp']
        if keep['media'] is not None:
            try:
                isf.media_type = keep['media']
            except Exception:
                pass
        isf.file_format = keep['fmt'][0]
        try:
            isf.color_depth, isf.exr_codec, isf.color_mode = keep['fmt'][1], keep['fmt'][2], keep['fmt'][3]
        except Exception:
            pass
        vl.use_pass_diffuse_direct, vl.use_pass_diffuse_indirect, vl.use_pass_diffuse_color, vl.use_pass_object_index = keep['passes']
        for o in scn.objects:
            if o.name in keep['idx']:
                o.pass_index = keep['idx'][o.name]
        try:
            os.remove(path)
        except Exception:
            pass
    full = {'Combined': 'Combined', 'IndexOB': 'Object Index', 'DiffDir': 'Diffuse Direct', 'DiffInd': 'Diffuse Indirect', 'DiffCol': 'Diffuse Color'}
    def get(p, c):
        ends = ['.' + p + '.' + c, '.' + full[p] + '.' + c]
        k = next((n for n in ch if any(n.endswith(e) or n == e[1:] for e in ends)), None)
        return ch[k] if k else None
    idx = get('IndexOB', 'X')
    col = [get('DiffCol', c) for c in 'RGB']
    seen = [get('Combined', c) for c in 'RGB']
    if idx is None or any(c is None for c in col + seen):
        return None
    Y = (0.2126, 0.7152, 0.0722)
    alb = sum(k * c for k, c in zip(Y, col))
    # What the camera sees of the surface (its sheen too) over its colour: the light level as it shows.
    lum = sum(k * c for k, c in zip(Y, seen)) / np.maximum(alb, 1e-6)
    m = (np.abs(idx - 1) < 0.5) & (alb > 0.004) & np.isfinite(lum)
    if int(m.sum()) < 40:
        return None
    lvl = float(np.percentile(lum[m], MATCH_AT * 100))
    if not lvl > 1e-6:
        return None
    a = [float(c[m].mean()) for c in col]
    k = _view_k(scn, a)
    ev = float(np.log2(k / lvl))
    # The room's bright parts kept from burning out (MATCH_HI): what the camera sees of every surface with a colour.
    room = sum(k_ * c for k_, c in zip(Y, seen))
    rm = (alb > 0.004) & np.isfinite(room)
    hi = float(np.percentile(room[rm], MATCH_HI_AT * 100)) if int(rm.sum()) >= 40 else 0.0
    cap = float(np.log2(MATCH_HI / hi)) if hi > 1e-6 else None
    if cap is not None and cap < ev:
        ev = cap
    ev = max(MATCH_EV[0], min(MATCH_EV[1], ev))
    msg = 'Cabinet Designer: exposure %.2f for the cabinets (%d pixels, light %.3f, colour %.3f %.3f %.3f, k %.2f, room bright %.3f)' % (ev, int(m.sum()), lvl, a[0], a[1], a[2], k, hi)
    print(msg)
    if report:
        report(msg)
    return ev


def _render_settings(scn, w, h):
    scn.render.engine = 'CYCLES'
    scn.cycles.samples = 512
    scn.cycles.use_adaptive_sampling = True
    scn.cycles.use_denoising = True
    scn.cycles.max_bounces = 8
    if w and h:
        scn.render.resolution_x, scn.render.resolution_y = int(w), int(h)
    scn.render.resolution_percentage = 100
    for vt in ('AgX', 'Filmic'):
        try:
            scn.view_settings.view_transform = vt
            break
        except Exception:
            continue
    # CD 0.64.573 (Ayden 2026-12-18: the Covered Bridge walnut vanity came out lighter and more orange than its texture,
    # "we need it to match our texture"): plain AgX. The Medium High Contrast look (0.64.411) pushed dark stained wood
    # toward orange (walnut 86,53,30 came out 73,37,7 at its own light level).
    try:
        scn.view_settings.look = 'None'
    except Exception:
        pass
    # CD 0.64.411 (Ayden 2026-12-14: "blender is still just a tiny bit too dark"): a photographer's exposure for a
    # lit interior, a little over the camera's plain 0. The app's Realistic view is set to look like this.
    scn.view_settings.exposure = PHOTO_EV
    return _gpu_on(scn)


def import_room(filepath, replace=True):
    scn = bpy.context.scene
    if replace:
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=filepath)
    scn = bpy.context.scene
    new = [o for o in bpy.data.objects if o not in before]
    # The app's painted sky dome and far backdrop go: Blender's own sky (below) is the real thing. Ground and trees stay.
    for o in list(new):
        if o.get('cd_land') in ('sky', 'far'):
            new.remove(o)
            bpy.data.objects.remove(o, do_unlink=True)
    cams = [o for o in new if o.type == 'CAMERA']
    if cams:
        scn.camera = cams[0]
    w, h = scn.get('cd_w'), scn.get('cd_h')
    if not (w and h) and cams:
        w, h = 1920, round(1920 / max(0.1, cams[0].data.sensor_width / max(1.0, cams[0].data.sensor_height)))
    sun = scn.get('cd_sun') or (0.4, 0.6, 0.7)
    _lights(new)
    _see_through_backs(new)
    _finishes(new)
    _sky(scn, [float(x) for x in sun], scn.get('cd_hour', 15), float(scn.get('cd_sky', 0.35)))  # cd_sky: almost 0 with Lights only (CD 0.64.191)
    # CD 0.64.285: the room lit like the app's 3D view (Steady light, closed rooms, the soft overhead light).
    closed, steady = bool(scn.get('cd_closed', 0)), bool(scn.get('cd_steady', 0))
    _hide_front_walls(new)
    _outside_through_windows(new)
    _dark_world(scn, float(scn.get('cd_sky', 0.35)), closed, steady, scn.get('cd_bg', '#dcdad5'))
    box = scn.get('cd_box')
    _room_light(scn, list(box) if box else None, float(scn.get('cd_fill', 0) or 0), steady, scn.camera)
    gpu = _render_settings(scn, w, h)
    # CD 0.64.511: eased edges and a photographer's framing (after the picture size is set: the shift depends on it).
    _ease_edges(new)
    straight = bool(getattr(scn, 'cd_straight', True))
    _cam_straight(scn.camera, straight)
    # CD 0.64.515 (Ayden 2026-12-17: "depth of field is bad, theres no way we can consistently make renders"): off. The
    # focus is still set, so the side bar's Depth of field switch works for a picture that wants it.
    _cam_focus(scn, scn.camera, False)
    # CD 0.64.573: exposed for the cabinets, so they show their own texture colours.
    try:
        ev = _cabinet_exposure(scn)
        if ev is not None:
            scn.view_settings.exposure = ev
    except Exception as e:
        print('Cabinet Designer: cabinet exposure skipped:', e)
    # Look through the camera in the 3D view so what you see is what F12 renders.
    for area in bpy.context.screen.areas if bpy.context.screen else []:
        if area.type == 'VIEW_3D':
            area.spaces[0].region_3d.view_perspective = 'CAMERA'
    return len(new), gpu


def _in_window(fn):
    wm = bpy.context.window_manager
    win = wm.windows[0] if wm and wm.windows else None
    if not win:
        return fn()
    kw = {'window': win, 'screen': win.screen}
    area = next((a for a in win.screen.areas if a.type == 'VIEW_3D'), None)
    if area:
        kw['area'] = area
        reg = next((r for r in area.regions if r.type == 'WINDOW'), None)
        if reg:
            kw['region'] = reg
    with bpy.context.temp_override(**kw):
        return fn()


def auto_photo(filepath, picture=None, render=True, errfile=None):
    """One click from Cabinet Designer: import the room set up for a photo, render it and save the picture.
    In a Blender window the render shows as it goes and Blender stays open; with -b it renders and quits."""
    def save(*_a):
        if picture:
            try:
                bpy.data.images['Render Result'].save_render(picture)
                print('Cabinet Designer: picture saved to', picture)
            except Exception as e:
                print('Cabinet Designer: could not save the picture:', e)
        if save in bpy.app.handlers.render_complete:
            bpy.app.handlers.render_complete.remove(save)

    if bpy.app.background:
        import_room(filepath, True)
        if render:
            if picture:
                bpy.context.scene.render.filepath = picture
            bpy.ops.render.render(write_still=bool(picture))
        return

    def fail(msg):
        print('Cabinet Designer:', msg)
        if errfile:
            try:
                with open(errfile, 'w', encoding='utf-8') as f:
                    f.write(msg)
            except Exception:
                pass
        def draw(self, _c):
            for line in msg.strip().splitlines()[-8:]:
                self.layout.label(text=line[:160])
        try:
            _in_window(lambda: bpy.context.window_manager.popup_menu(draw, title='Cabinet Designer: the room did not load', icon='ERROR'))
        except Exception:
            pass

    def go():
        try:
            return _go()
        except Exception:
            import traceback
            fail('Could not load %s\n%s' % (filepath, traceback.format_exc()))
        return None

    def _go():
        if not os.path.exists(filepath):
            raise FileNotFoundError('The room file is not there: %s' % filepath)
        n, gpu = _in_window(lambda: import_room(filepath, True))
        print('Cabinet Designer: %s ready (%d pieces, %s)' % (os.path.basename(filepath), n, 'graphics card' if gpu else 'processor'))
        if render:
            if picture:
                bpy.context.scene.render.filepath = picture
                bpy.app.handlers.render_complete.append(save)
            _in_window(lambda: bpy.ops.render.render('INVOKE_DEFAULT'))
        return None
    bpy.app.timers.register(go, first_interval=0.5)


def batch_render(list_file):
    """CD 0.64.535 (Ayden 2026-12-17: "queue for blender for the print pages and just use those renders for prints"):
    Print's Render in Blender button. Blender runs without a window (-b) and renders a list of rooms, one after the
    other, each from the camera the print picture was taken from. list_file is a JSON list of [room .glb, picture .jpg];
    after each one a line "CDB <n> ok" (or "CDB <n> err <why>") tells the hub how far it got. One room that fails
    does not stop the rest."""
    import json
    import sys
    import traceback
    with open(list_file, encoding='utf-8') as f:
        items = json.load(f)
    for i, (glb, pic) in enumerate(items):
        try:
            import_room(glb, True)
            scn = bpy.context.scene
            scn.render.image_settings.file_format = 'JPEG'
            scn.render.image_settings.quality = 92
            scn.render.filepath = pic
            bpy.ops.render.render(write_still=True)
            print('CDB %d ok' % i)
        except Exception:
            why = traceback.format_exc().strip().splitlines()[-1][:300]
            print('CDB %d err %s' % (i, why))
        sys.stdout.flush()
        # The last room's meshes, materials and pictures go before the next comes in (memory stays flat).
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        try:
            bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
        except Exception:
            pass


def queue_photo(filepath, hq, web, device='GPU', threads=0, samples=128, web_w=1920, errfile=None):
    """The website's render queue (Cabinet Designer 0.64.549): run by the hub with blender -b, nothing on screen.
    device 'GPU' renders on the graphics card when it is free; 'CPU' leaves the card alone and uses `threads` of the
    processor (the hub also runs Blender at the lowest priority). 128 samples and the denoiser look like a long render.
    Saves a high quality JPEG (hq) and a smaller one for the web and email (web, web_w wide)."""
    try:
        import_room(filepath, True)
        scn = bpy.context.scene
        scn.cycles.samples = int(samples) or 128
        scn.cycles.adaptive_threshold = 0.02
        scn.cycles.use_denoising = True
        try:
            scn.cycles.denoiser = 'OPENIMAGEDENOISE'
        except Exception:
            pass
        if device == 'CPU':
            scn.cycles.device = 'CPU'
            scn.render.threads_mode = 'FIXED' if threads else 'AUTO'
            if threads:
                scn.render.threads = int(threads)
        else:
            _gpu_on(scn)
            # Smaller pieces of work, so the card answers the screen between them.
            try:
                scn.cycles.use_auto_tile = True
                scn.cycles.tile_size = 512
            except Exception:
                pass
        im = scn.render.image_settings
        im.file_format = 'JPEG'
        im.quality = 92
        scn.render.filepath = hq
        bpy.ops.render.render(write_still=True)
        pic = bpy.data.images.load(hq)
        w, h = pic.size
        if web and w > web_w:
            pic.scale(int(web_w), max(1, round(h * web_w / w)))
        if web:
            pic.filepath_raw = web
            pic.file_format = 'JPEG'
            scn.render.image_settings.quality = 85
            pic.save_render(web, scene=scn)
        print('Cabinet Designer queue: saved', hq, web, 'on', scn.cycles.device)
    except Exception:
        import traceback
        t = traceback.format_exc()
        print(t)
        if errfile:
            with open(errfile, 'w', encoding='utf-8') as f:
                f.write(t)
        raise


class CD_OT_import_room(bpy.types.Operator, ImportHelper):
    """Import a room saved by Cabinet Designer's Blender button, set up for a photo-real render"""
    bl_idname = 'import_scene.cabinet_designer'
    bl_label = 'Import Cabinet Designer room'
    bl_options = {'REGISTER', 'UNDO'}
    filename_ext = '.glb'
    filter_glob: StringProperty(default='*.glb;*.gltf', options={'HIDDEN'})
    replace: BoolProperty(name='Replace what is open', default=True,
                          description='Clear the scene first so only this room is in it')

    def execute(self, context):
        n, gpu = import_room(self.filepath, self.replace)
        self.report({'INFO'}, 'Cabinet Designer: %s ready (%d pieces, %s). Press F12 to render.' % (
            os.path.basename(self.filepath), n, 'graphics card' if gpu else 'processor'))
        return {'FINISHED'}


class CD_OT_render(bpy.types.Operator):
    """Render the photo (same as F12)"""
    bl_idname = 'cabinet_designer.render'
    bl_label = 'Render photo'

    def execute(self, context):
        bpy.ops.render.render('INVOKE_DEFAULT')
        return {'FINISHED'}


class CD_OT_match(bpy.types.Operator):
    """Set the brightness so the cabinets in view show their own texture colours (after moving the camera)"""
    bl_idname = 'cabinet_designer.match'
    bl_label = 'Match cabinet colours'

    def execute(self, context):
        ev = _cabinet_exposure(context.scene)
        if ev is None:
            self.report({'WARNING'}, 'Cabinet Designer: no cabinet in view')
            return {'CANCELLED'}
        context.scene.view_settings.exposure = ev
        self.report({'INFO'}, 'Cabinet Designer: brightness %.2f' % ev)
        return {'FINISHED'}


class CD_PT_panel(bpy.types.Panel):
    bl_label = 'Cabinet Designer'
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'Cabinet Designer'

    def draw(self, context):
        col = self.layout.column(align=True)
        col.operator(CD_OT_import_room.bl_idname, text='Import room', icon='IMPORT')
        col.operator(CD_OT_render.bl_idname, text='Render photo', icon='RENDER_STILL')
        scn = context.scene
        col.separator()
        col.prop(scn.cycles, 'samples', text='Quality (samples)')
        col.prop(scn.view_settings, 'exposure', text='Brightness')
        col.operator(CD_OT_match.bl_idname, text='Match cabinet colours', icon='COLOR')
        if hasattr(scn, 'cd_straight'):
            col.prop(scn, 'cd_straight', text='Straight walls (level camera)')
        if scn.camera and scn.camera.type == 'CAMERA':
            col.prop(scn.camera.data.dof, 'use_dof', text='Depth of field')
        if scn.world and scn.world.node_tree and 'Background' in scn.world.node_tree.nodes:
            col.prop(scn.world.node_tree.nodes['Background'].inputs['Strength'], 'default_value', text='Sky light')


def _menu(self, context):
    self.layout.operator(CD_OT_import_room.bl_idname, text='Cabinet Designer room (.glb)')


_classes = (CD_OT_import_room, CD_OT_render, CD_OT_match, CD_PT_panel)


def register():
    for c in _classes:
        bpy.utils.register_class(c)
    bpy.types.Scene.cd_straight = BoolProperty(name='Straight walls', default=True, update=_set_straight,
                                               description='Level the camera and shift the picture so walls and cabinet sides stand straight up')
    bpy.types.TOPBAR_MT_file_import.append(_menu)


def unregister():
    bpy.types.TOPBAR_MT_file_import.remove(_menu)
    try:
        del bpy.types.Scene.cd_straight
    except Exception:
        pass
    for c in reversed(_classes):
        bpy.utils.unregister_class(c)


if __name__ == '__main__':
    register()
