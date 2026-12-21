#!/usr/bin/env python3
"""Light models built here, not from SketchUp (0.64.502, Ayden 2026-12-16, Covered Bridge lighting schedule).

The schedule's L6 (pantry: a scalloped drum, cream fluted shade, brass canopy, stem and finial, frosted diffuser) and L3
(island: a long oval brass canopy, two rods to one bar, two wide pleated linen cones) had no model in his library, so
they are drawn from parts here and packed like every other built-in model (tools/std-models.py pack(), .cdb in models/).

Parts are the same few for every light: metal (plain grey, so the light's Metal finish tints it, models.js modelTint),
shades and diffusers (mats with g: 1 shade, 2 diffuser: lights.js modelShades3 makes them glow from the bulb inside
like fabric or frosted glass when the light is on) and bulbs (Mozaik's bulb color, lights.js modelBulbs3). A new light
of this kind is a new entry in SHAPES built from pleat_shade/cyl/ball/stadium. Run:  python3 tools/light-shapes.py
Each model must also be listed in STD_LIGHT_MODELS (js/models.js).
"""
import importlib.util, json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('stdmodels', os.path.join(HERE, 'std-models.py'))
std = importlib.util.module_from_spec(spec); spec.loader.exec_module(std)

METAL, SHADE, GLASS, BULB = '#8c8c8c', '#eadfc6', '#f3efe4', '#fcffca'

class Model:
  """Triangles by material, in inches, SketchUp axes (x right, y back, z up)."""
  def __init__(s): s.mats, s.e = {}, []
  def mat(s, c, g=0):
    k = (c, g)
    if k not in s.mats: s.mats[k] = {'c': c, 'o': 1, 'p': [], 'i': [], **({'g': g} if g else {})}
    return s.mats[k]
  def grid(s, m, P, nu, nv, wrap_u=False):
    """A surface P(u, v) for u in 0..nu, v in 0..nv (u wraps round when wrap_u)."""
    base = len(m['p']) // 3; cols = nu if wrap_u else nu + 1
    for v in range(nv + 1):
      for u in range(cols): m['p'] += list(P(u, v))
    at = lambda u, v: base + v * cols + (u % cols if wrap_u else u)
    for v in range(nv):
      for u in range(nu):
        a, b, c, d = at(u, v), at(u + 1, v), at(u + 1, v + 1), at(u, v + 1)
        m['i'] += [a, b, c, a, c, d]
  def line(s, pts, closed=False):
    for k in range(len(pts) - (0 if closed else 1)):
      s.e += list(pts[k]) + list(pts[(k + 1) % len(pts)])
  def json(s):
    P = [m['p'][k:k + 3] for m in s.mats.values() for k in range(0, len(m['p']), 3)]
    box = [min(p[0] for p in P), min(p[1] for p in P), min(p[2] for p in P), max(p[0] for p in P), max(p[1] for p in P), max(p[2] for p in P)]
    return {'box': [round(v, 4) for v in box], 'mats': list(s.mats.values()), 'e': s.e}

def lathe(M, c, prof, cx=0, cy=0, n=48, g=0, ax='z'):
  """Turned part: prof = [(r, z)] top to bottom (or along x when ax is 'x': [(r, x)] with z = cy)."""
  m = M.mat(c, g)
  def P(u, v):
    a = 2 * math.pi * u / n; r, h = prof[v]
    if ax == 'x': return (h, cx + r * math.cos(a), cy + r * math.sin(a))
    return (cx + r * math.cos(a), cy + r * math.sin(a), h)
  M.grid(m, P, n, len(prof) - 1, wrap_u=True)

def cyl(M, c, r, z0, z1, cx=0, cy=0, n=32, caps=True):
  prof = ([(0, z1)] if caps else []) + [(r, z1), (r, z0)] + ([(0, z0)] if caps else [])
  lathe(M, c, prof, cx, cy, n)

def ball(M, c, r, cx, cy, cz, n=24, squash=1.0, g=0):
  prof = [(r * math.sin(math.pi * k / 12), cz + r * squash * math.cos(math.pi * k / 12)) for k in range(13)]
  lathe(M, c, prof, cx, cy, n, g)

def rod_x(M, c, r, x0, x1, y, z, n=20):
  lathe(M, c, [(0, x0), (r, x0), (r, x1), (0, x1)], y, z, n, ax='x')

def stadium(M, c, L, W, z0, z1, n=16):
  """An oval (rounded-end) plate L long (x), W wide (y), z0..z1 thick, rounded top edge."""
  R, h = W / 2, (L - W) / 2
  ring = []
  for k in range(n + 1): a = -math.pi / 2 + math.pi * k / n; ring.append((h + R * math.cos(a), R * math.sin(a)))
  for k in range(n + 1): a = math.pi / 2 + math.pi * k / n; ring.append((-h + R * math.cos(a), R * math.sin(a)))
  N = len(ring)
  # Rows from the middle of the top out over the rounded edge and down the side to the bottom middle (scale of the ring, z).
  e = min(0.35, (z1 - z0) / 2)
  rows = [(0.0, z1), (1 - e / R, z1), (1 - e / R * 0.3, z1 - e * 0.1), (1, z1 - e), (1, z0), (0.0, z0)]
  M.grid(M.mat(c), lambda u, v: (ring[u][0] * rows[v][0], ring[u][1] * rows[v][0], rows[v][1]), N, len(rows) - 1, wrap_u=True)
  M.line([(x, y, z1) for x, y in ring], True)

def pleat_shade(M, cx, cy, z0, z1, r0, r1, pleats, depth, kind, rows=10, n_per=8, bulge=0.0):
  """A pleated (knife pleats, kind 'knife') or fluted (rounded flutes, kind 'flute') shade: z0 bottom radius r0,
  z1 top radius r1; depth = how far each pleat stands out at the bottom (top: depth * r1 / r0 for knife pleats)."""
  m = M.mat(SHADE, 1); nu = pleats * n_per
  def rad(u, v):
    t = v / rows; z = z0 + (z1 - z0) * t
    r = r0 + (r1 - r0) * t + bulge * math.sin(math.pi * t)
    ph = (u % n_per) / n_per
    if kind == 'knife': d = depth * (1 - t * (1 - r1 / r0)) * (1 - abs(2 * ph - 1))     # zigzag
    else:
      d = depth * math.sqrt(max(0.0, math.sin(math.pi * ph)))                             # rounded flute, sharp crease
      if t > 0.94: d *= max(0.0, math.cos(min(1.0, (t - 0.94) / 0.06) * math.pi / 2)) ** 0.5                # flutes round over at the top
    return r + d - depth, z
  def P(u, v):
    r, z = rad(u, v); a = 2 * math.pi * u / nu
    return (cx + r * math.cos(a), cy + r * math.sin(a), z)
  M.grid(m, P, nu, rows, wrap_u=True)
  M.line([P(u, 0) for u in range(nu)], True); M.line([P(u, rows) for u in range(nu)], True)
  for k in range(pleats): M.line([P(k * n_per, v) for v in range(rows + 1)])

def scalloped_drum():
  # L6 (Covered Bridge pantry, ID-1.4): semi-flush drum, schedule 26.875 across x 12.125 high.
  M, D, H = Model(), 26.875, 12.125
  R = D / 2
  lathe(M, METAL, [(0, H), (3.1, H), (3.25, H - 0.25), (3.0, H - 0.8), (0.6, H - 0.95), (0, H - 0.95)])       # canopy
  cyl(M, METAL, 0.32, 9.95, H - 0.9, caps=False)                                                              # stem
  lathe(M, METAL, [(0, 10.3), (1.25, 10.1), (1.35, 9.8), (1.2, 9.55), (0, 9.55)])                             # fitter on top of the shade
  pleat_shade(M, 0, 0, 1.25, 9.7, R, R - 0.7, 26, 0.9, 'flute', rows=12)
  lathe(M, SHADE, [(0, 9.66), (R - 0.75, 9.66)], g=1, n=26 * 8)                                               # shade top
  lathe(M, GLASS, [(R - 0.95, 1.55), (R * 0.6, 1.2), (0, 1.0)], g=2, n=96)                                    # frosted diffuser
  lathe(M, METAL, [(0, 1.05), (0.55, 1.0), (0.42, 0.6), (0.3, 0.35), (0.12, 0.0), (0, 0.0)])                   # finial
  ball(M, BULB, 1.1, 0, 0, 5.0)
  return M

def linear_two_shade():
  # L3 (Covered Bridge island, ID-4.4): long oval canopy, two rods, one bar, two wide pleated linen cones. 54 long
  # (shade edge to shade edge) x 36 drop (the schedule's), 22 deep.
  M, W, H = Model(), 54.0, 36.0
  rs, xs = 11.0, 16.0                    # shade bottom radius, shade centres at +-xs
  stadium(M, METAL, 24.0, 4.5, H - 1.0, H)                                                                    # canopy
  for x in (-9.5, 9.5):
    cyl(M, METAL, 0.18, 10.3, H - 1.0, cx=x, n=12, caps=False)                                                # rods
    lathe(M, METAL, [(0, H - 0.95), (0.35, H - 1.0), (0.35, H - 1.3), (0, H - 1.3)], cx=x, n=16)
  rod_x(M, METAL, 0.28, -25.0, 25.0, 0, 10.0)                                                                 # bar
  for x in (-25.2, 25.2): ball(M, METAL, 0.5, x, 0, 10.0, n=16)                                               # bar end knobs
  for x in (-xs, xs):
    lathe(M, METAL, [(0, 10.4), (0.45, 10.3), (0.45, 9.7), (0, 9.7)], cx=x, n=16)                             # bar clamp
    cyl(M, METAL, 0.2, 7.6, 9.8, cx=x, n=12, caps=False)                                                      # hanger
    lathe(M, METAL, [(0, 7.9), (0.9, 7.7), (1.05, 7.2), (0.9, 6.95), (0, 6.95)], cx=x, n=24)                  # fitter
    pleat_shade(M, x, 0, 0.0, 7.1, rs, 1.0, 44, 0.32, 'knife', rows=10, n_per=2, bulge=0.25)
    ball(M, BULB, 0.9, x, 0, 4.4, n=16, squash=1.2)
  return M

def schoolhouse_chain():
  # L7 (Covered Bridge scullery, ID-1.3 board): a milk glass schoolhouse shade on a brass chain from a round canopy.
  # 10" shade, 35.5 top to bottom (the light's drop); the chain takes up what the shade and canopy don't.
  M, H = Model(), 35.5
  lathe(M, METAL, [(0, H), (2.6, H), (2.75, H - 0.25), (2.5, H - 0.9), (0.35, H - 1.05), (0, H - 1.05)])      # canopy
  z, k = H - 1.15, 0
  while z > 12.4:                                                                                              # chain links
    if k % 2 == 0: lathe(M, METAL, [(0, z), (0.22, z - 0.1), (0.3, z - 0.45), (0.22, z - 0.8), (0, z - 0.9)], n=10)
    else: ball(M, METAL, 0.3, 0, 0, z - 0.45, n=10, squash=1.5)
    z -= 0.8; k += 1
  lathe(M, METAL, [(0, 12.6), (0.6, 12.5), (0.75, 12.1), (2.3, 11.6), (2.4, 10.9), (0, 10.9)])                  # fitter
  # Schoolhouse shade: a narrow neck into the fitter, round shoulders, widest low, open at the bottom.
  lathe(M, GLASS, [(2.15, 11.0), (2.2, 10.4), (3.3, 9.6), (4.5, 8.0), (5.0, 5.5), (4.85, 2.5), (4.2, 0.6), (3.95, 0.0)], g=2, n=64)
  ball(M, BULB, 1.3, 0, 0, 7.2, n=16, squash=1.2)
  return M

SHAPES = {'Scalloped Drum': scalloped_drum, 'Linear Two Shade': linear_two_shade, 'Schoolhouse Chain': schoolhouse_chain}

def main():
  out = os.path.join(HERE, '..', 'models')
  for n, f in SHAPES.items():
    j = f().json(); b = std.pack(HERE, n, j)
    open(os.path.join(out, std.slug(n) + '.cdb'), 'wb').write(b)
    bx = j['box']; print('%-20s %5d KB  %.3f x %.3f x %.3f' % (n, len(b) // 1024, bx[3] - bx[0], bx[4] - bx[1], bx[5] - bx[2]))

if __name__ == '__main__':
  main()
