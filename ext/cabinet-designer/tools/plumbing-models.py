#!/usr/bin/env python3
"""Built-in tub, toilet and shower trim models (0.64.505, Ayden 2026-12-16, Covered Bridge master bath ID-1.5 / ID-3.4 /
ID-6.16: freestanding oval tub, Rohl Lombardia floor mounted tub filler with hand shower, ceiling-arm shower heads and
hand showers on the wet room walls).

Two kinds of model, both packed with tools/std-models.py pack() into models/<slug>.cdb like every built-in model:
- Mozaik's own tubs, toilets and bidet from his Plumbing & Fixtures library (his SketchUp export, "CD Models" folder).
- Shower and tub trim Mozaik has none of, made here from simple turned and bent tube shapes: a floor mounted tub filler
  (riser, gooseneck spout, two levers, hand shower in a cradle), a shower head on a wall arm, a hand shower on a slide bar
  and a shower valve trim. Their metal is a plain grey so a Metal finish tints it (models.js modelTint).
js/models.js STD_PLUMB_MODELS and js/fixtures.js (FIXT_LIB, STD_OF) use them.

Axes (SketchUp, inches): x across, y back to front (y max is the wall side, y min faces the room), z up.
Run:  python3 -I tools/plumbing-models.py "<path to CD Models>"
"""
import importlib.util, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('stdmodels', os.path.join(HERE, 'std-models.py'))
std = importlib.util.module_from_spec(spec); spec.loader.exec_module(std)

# Keep in step with STD_PLUMB_MODELS in js/models.js.
MOZAIK = ['Freestanding Tub Oval', 'Freestanding Tub', 'Tubs_Freestanding 1', 'Freestanding Claw Foot Tub', 'Standard Tub', 'Tub w Deck',
          'Toilet_1', 'Toilet_2', 'Toilet_3', 'Toilet_5', 'Bidet']
METAL = '#9a9a9a'   # plain grey: a Metal finish tints it
DARK = '#3a3a3a'

class Mesh:
  def __init__(self): self.mats = {}
  def mat(self, c):
    return self.mats.setdefault(c, {'c': c, 'o': 1, 'p': [], 'i': []})
  def tri(self, c, a, b, d):
    m = self.mat(c); n = len(m['p']) // 3
    for v in (a, b, d): m['p'] += [round(v[0], 4), round(v[1], 4), round(v[2], 4)]
    m['i'] += [n, n + 1, n + 2]
  def quad(self, c, a, b, d, e): self.tri(c, a, b, d); self.tri(c, a, d, e)
  def done(self, name):
    ps = [v for m in self.mats.values() for v in m['p']]
    xs, ys, zs = ps[0::3], ps[1::3], ps[2::3]
    return {'name': name, 'box': [min(xs), min(ys), min(zs), max(xs), max(ys), max(zs)], 'mats': list(self.mats.values())}

def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def add(a, b): return (a[0] + b[0], a[1] + b[1], a[2] + b[2])
def mul(a, k): return (a[0] * k, a[1] * k, a[2] * k)
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def norm(a):
  l = math.sqrt(a[0] ** 2 + a[1] ** 2 + a[2] ** 2) or 1; return (a[0] / l, a[1] / l, a[2] / l)

def tube(M, c, path, r, seg=14, caps=True):
  """A round tube of radius r (a number or one per point) along path, with flat caps."""
  rs = r if isinstance(r, (list, tuple)) else [r] * len(path)
  rings, prev_n = [], None
  for k, p in enumerate(path):
    t = norm(sub(path[min(k + 1, len(path) - 1)], path[max(k - 1, 0)]))
    if prev_n is None:
      up = (0, 0, 1) if abs(t[2]) < 0.9 else (1, 0, 0)
      prev_n = norm(cross(t, up))
    n = norm(cross(cross(t, prev_n), t)); prev_n = n; b = cross(t, n)
    rings.append([add(p, add(mul(n, rs[k] * math.cos(2 * math.pi * s / seg)), mul(b, rs[k] * math.sin(2 * math.pi * s / seg)))) for s in range(seg)])
  for k in range(len(rings) - 1):
    A, B = rings[k], rings[k + 1]
    for s in range(seg): M.quad(c, A[s], A[(s + 1) % seg], B[(s + 1) % seg], B[s])
  if caps:
    for ring, p, flip in ((rings[0], path[0], True), (rings[-1], path[-1], False)):
      for s in range(seg):
        a, b = ring[s], ring[(s + 1) % seg]
        if flip: M.tri(c, p, b, a)
        else: M.tri(c, p, a, b)

def lathe(M, c, prof, at=(0, 0, 0), seg=24, axis='z'):
  """Turned shape: prof = [(radius, height)] bottom to top, about an upright axis (or 'y', out of the wall)."""
  def P(r, h, s):
    a = 2 * math.pi * s / seg
    if axis == 'z': return (at[0] + r * math.cos(a), at[1] + r * math.sin(a), at[2] + h)
    return (at[0] + r * math.cos(a), at[1] - h, at[2] + r * math.sin(a))
  for k in range(len(prof) - 1):
    (r0, h0), (r1, h1) = prof[k], prof[k + 1]
    for s in range(seg): M.quad(c, P(r0, h0, s), P(r0, h0, s + 1), P(r1, h1, s + 1), P(r1, h1, s))

def arc(c0, r, a0, a1, n, plane):
  """Points on an arc: plane 'yz' (in y-z about c0) or 'xz'."""
  out = []
  for k in range(n + 1):
    a = a0 + (a1 - a0) * k / n
    if plane == 'yz': out.append((c0[0], c0[1] + r * math.cos(a), c0[2] + r * math.sin(a)))
    else: out.append((c0[0] + r * math.cos(a), c0[1], c0[2] + r * math.sin(a)))
  return out

def handshower(M, base, length=9.5, tilt=0.0):
  """A hand shower: a slim handle flaring to a round head, standing up from base (tilt leans it toward the room)."""
  top = add(base, (0, -math.sin(tilt) * length, math.cos(tilt) * length))
  tube(M, METAL, [base, add(base, mul(sub(top, base), 0.7)), top], [0.45, 0.55, 1.0], 16)
  lathe(M, METAL, [(1.0, 0), (1.45, 0.4), (1.45, 0.9), (0, 1.0)], at=top, seg=20)

def tub_filler():
  """Rohl Lombardia floor mounted tub filler (A1210): 42.56" tall, 10.31" spout reach, two levers, hand shower in a cradle."""
  M = Mesh()
  lathe(M, METAL, [(0, 0), (2.4, 0), (2.4, 0.35), (1.7, 0.6), (1.1, 1.6), (0.75, 2.4), (0.75, 3)], seg=28)  # floor flange
  tube(M, METAL, [(0, 0, 2.8), (0, 0, 30)], 0.75, 20, caps=False)                                          # riser
  lathe(M, METAL, [(0.75, 0), (1.25, 0.3), (1.25, 4.2), (0.75, 4.5)], at=(0, 0, 30), seg=24)              # valve body
  tube(M, METAL, [(0, 0, 34.4), (0, 0, 36)], 0.62, 16, caps=False)
  # Gooseneck spout: up, over and down toward the tub (room side, -y), 10.3" reach.
  pts = arc((0, -5.15, 36), 5.15, 0, math.pi, 18, 'yz')
  pts = [(x, y, z) for (x, y, z) in pts]
  tube(M, METAL, pts + [(0, -10.3, 33.5)], 0.55, 16)
  lathe(M, METAL, [(0.55, 0), (0.7, -0.6), (0.6, -1.0)], at=(0, -10.3, 33.5), seg=16)
  # Two lever handles out each side of the valve body.
  for sx in (-1, 1):
    tube(M, METAL, [(sx * 1.2, 0, 32.2), (sx * 2.2, 0, 32.2)], 0.4, 12)
    tube(M, METAL, [(sx * 2.2, 0, 32.2), (sx * 2.6, -0.6, 33.2), (sx * 3.0, -1.2, 34.4)], [0.28, 0.24, 0.2], 10)
    lathe(M, METAL, [(0, 0), (0.35, 0.05), (0.3, 0.55), (0, 0.6)], at=(sx * 3.05, -1.25, 34.4), seg=12)
  # Hand shower in a cradle on the wall side of the riser, hose looping down into the riser.
  tube(M, METAL, [(0, 0.7, 26.5), (0, 1.6, 26.5)], 0.35, 10)
  tube(M, METAL, [(-0.9, 1.9, 26.5), (0.9, 1.9, 26.5)], 0.45, 12)
  handshower(M, (0, 1.9, 24.5), 9.0, -0.12)
  tube(M, DARK, [(0, 1.9, 24.2), (0, 2.6, 20), (0, 2.2, 14), (0, 1.0, 10)], 0.25, 8)
  return M.done('Tub Filler Floor')

def shower_head():
  """A round 8" shower head on a wall arm (wall side y max), drop at the end."""
  M = Mesh()
  lathe(M, METAL, [(1.4, 0), (1.4, 0.35), (0.5, 0.6)], at=(0, 12, 0), seg=20, axis='y')             # wall flange
  tube(M, METAL, [(0, 11.5, 0), (0, 4, 0), (0, 2.6, -0.3), (0, 1.2, -1.5), (0, 0.9, -2.4)], 0.42, 14)    # arm and drop
  lathe(M, METAL, [(0, 0.2), (0.9, 0.2), (3.9, -0.3), (4.0, -0.7), (3.5, -0.9), (0, -0.9)], at=(0, -2.6, -2.2), seg=36)
  return M.done('Shower Head Arm')

def hand_slide():
  """A hand shower on a 24" slide bar, its hose elbow at the bottom (wall side y max)."""
  M = Mesh()
  for z in (0, 24):
    lathe(M, METAL, [(0.9, 0), (0.9, 0.3), (0.5, 0.6), (0.45, 1.6)], at=(0, 4, z), seg=16, axis='y')
  tube(M, METAL, [(0, 2.6, 0), (0, 2.6, 24)], 0.45, 14)                                                 # bar
  tube(M, METAL, [(-0.8, 2.0, 16), (0.8, 2.0, 16)], 0.55, 12)                                           # holder
  handshower(M, (0, 1.4, 12.5), 9.5, -0.18)
  lathe(M, METAL, [(1.1, 0), (1.1, 0.3), (0.5, 0.7), (0.4, 1.4)], at=(0, 4, -4), seg=16, axis='y')        # elbow
  tube(M, DARK, [(0, 2.8, -4), (0, 0.8, -6), (0, 0.4, 2), (0, 1.0, 12.3)], 0.25, 8)                      # hose
  return M.done('Hand Shower Slide Bar')

def valve_trim():
  """A round shower valve trim plate with a lever (wall side y max)."""
  M = Mesh()
  lathe(M, METAL, [(3.6, 0), (3.6, 0.25), (3.3, 0.45), (1.3, 0.6), (1.0, 1.6)], at=(0, 2.6, 0), seg=36, axis='y')
  tube(M, METAL, [(0, 1.0, 0), (0, 0.4, 0)], 0.9, 16)
  tube(M, METAL, [(0, 0.5, 0), (2.2, 0.2, 0.4), (3.8, 0.0, 1.0)], [0.35, 0.3, 0.25], 10)
  return M.done('Shower Valve Trim')

def bridge_faucet():
  """A two handle bridge kitchen faucet (0.64.505, Covered Bridge scullery ID-6.8): two deck shanks 8" apart with lever
  handles, a bridge tube between them and a gooseneck spout from its middle. Deck at z 0, shanks at y 0 (the back), spout
  to the room (-y), 9" reach."""
  return bridge_faucet_parts().done('Faucet_Bridge 1')

def bridge_faucet_parts():
  M = Mesh()
  for sx in (-4, 4):
    lathe(M, METAL, [(0, 0), (1.15, 0), (1.15, 0.25), (0.75, 0.5), (0.62, 0.9), (0.62, 4.4), (0.72, 4.6), (0.72, 5.6), (0, 5.7)], at=(sx, 0, 0), seg=24)
    # Lever pointing out to the side, tipped up a little at the end.
    tube(M, METAL, [(sx, 0, 6.0), (sx, 0, 5.6)], 0.32, 10)
    tube(M, METAL, [(sx, 0, 6.0), (sx + math.copysign(1.6, sx), -0.3, 6.25), (sx + math.copysign(3.2, sx), -0.6, 6.8)], [0.3, 0.24, 0.2], 10)
    lathe(M, METAL, [(0, 0), (0.32, 0.05), (0.28, 0.6), (0, 0.65)], at=(sx + math.copysign(3.25, sx), -0.62, 6.75), seg=12)
  tube(M, METAL, [(-4, 0, 3.4), (4, 0, 3.4)], 0.5, 16)                                                    # bridge
  lathe(M, METAL, [(0.75, 2.6), (0.75, 4.4), (0.6, 4.8), (0.55, 9.5)], at=(0, 0, 0), seg=20)              # centre post
  pts = arc((0, -4.5, 9.5), 4.5, 0, math.pi, 20, 'yz')                                                     # gooseneck
  tube(M, METAL, pts + [(0, -9.0, 7.6)], 0.48, 16)
  lathe(M, METAL, [(0.48, 0), (0.6, -0.5), (0.55, -0.9)], at=(0, -9.0, 7.6), seg=16)
  return M

def bridge_faucet_spray():
  """The bridge faucet with a side spray (0.64.508, Covered Bridge kitchen sink ID-6.1/6.2: "bridge faucet with side
  spray"): bridge_faucet plus a deck mounted side spray (base, hose sleeve, lever head) 4" past the right shank."""
  M = bridge_faucet_parts()
  sx = 12.0
  lathe(M, METAL, [(0, 0), (0.95, 0), (0.95, 0.2), (0.7, 0.45), (0.62, 0.9), (0, 0.95)], at=(sx, 0, 0), seg=20)     # deck base
  lathe(M, METAL, [(0.62, 0.9), (0.58, 1.6), (0.72, 2.2), (0.78, 4.6), (0.62, 5.2), (0, 5.3)], at=(sx, 0, 0), seg=20)  # spray head
  tube(M, METAL, [(sx + 0.55, -0.1, 3.4), (sx + 0.95, -0.5, 3.0)], 0.16, 8)                                     # trigger
  j = M.done('Faucet_Bridge 2'); j['baseX'] = round(0 - j['box'][0], 4)   # stands on the spout, not between it and the spray
  return j

MADE = [tub_filler, shower_head, hand_slide, valve_trim, bridge_faucet, bridge_faucet_spray]

def main():
  src = sys.argv[1] if len(sys.argv) > 1 else 'CD Models'
  out = os.path.join(HERE, '..', 'models'); total = 0
  for n in MOZAIK:
    b = std.pack(src, n); open(os.path.join(out, std.slug(n) + '.cdb'), 'wb').write(b); total += len(b)
    print('%-32s %6d KB' % (n, len(b) // 1024))
  for fn in MADE:
    j = fn(); b = std.pack(src, j['name'], j); open(os.path.join(out, std.slug(j['name']) + '.cdb'), 'wb').write(b); total += len(b)
    bx = j['box']; print('%-32s %6d KB  %.2f x %.2f x %.2f' % (j['name'], len(b) // 1024, bx[3] - bx[0], bx[4] - bx[1], bx[5] - bx[2]))
  print('total %.1f MB' % (total / 1048576))

if __name__ == '__main__':
  main()
