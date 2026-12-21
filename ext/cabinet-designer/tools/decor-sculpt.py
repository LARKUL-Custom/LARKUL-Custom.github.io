#!/usr/bin/env python3
"""Hand-built carved decorative parts, shaped from the supplier's dimension sheet and photo (CD 0.64.543).

Ayden 2026-12-17: NCP4 and SY-CA-09-S came out wrong from the picture AI twice. Plain profile parts are cut in
tools/decor-build.py (one side profile pushed across the width). Carved parts need more than one profile, so here each
part is a short list of shapes measured off the supplier's dimension sheet (Richelieu shows front, side and top views,
to scale) and its photo, joined in a grid of small cubes: side profiles across the width, round bars, grooves, a
scooped front, and sunk side panels that leave the scroll bands, scrolls and leaf fans standing proud (see PARTS).
The cubes are then traced into one closed surface with tools/decor-solid.py's tracer (flat back and top, supplier size,
TRIS triangles or fewer) and checked: every edge shared by two triangles, one piece, the size it should be.

Axes as everywhere in decor: x = width, y = depth with the wall side at max y (y = d - p), z = up.
Run:  python3 tools/decor-sculpt.py [ids ...]
"""
import json, os, sys, importlib.util
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.join(HERE, '..', 'models', 'decor')
_s = importlib.util.spec_from_file_location('decor_solid', os.path.join(HERE, 'decor-solid.py'))
ds = importlib.util.module_from_spec(_s); _s.loader.exec_module(ds)

PARTS = {
  # Richelieu SY-CA-09-S, 5" W x 7" D x 14" H (Richelieu's dimension sheet: front, side and top views). Molded cap; the
  # side is an S-scroll band that rolls out under the cap into a big scroll and back down to a small scroll at the
  # wall, standing proud of a sunk field between it and the wall; the front is scooped between two raised edges;
  # stepped pendant at the bottom.
  'ri-sy-ca-09-s': {'w': 5.0, 'd': 7.0, 'h': 14.0, 'shapes': [
    ('prism', [(0, 14), (7, 14), (7, 13.36), (6.9, 13.36), (6.9, 12.93), (6.75, 12.8), (6.5, 12.55), (6.2, 12.25),
               (0, 12.25)], 0, 5.0),
    ('prism', [(0, 12.3), (6.2, 12.3), (6.6, 11.6), (6.78, 10.25), (6.72, 9.05), (6.34, 8.1), (5.65, 7.45), (4.7, 6.8),
               (4.64, 6.57), (4.0, 6.37), (2.9, 5.83), (2.2, 5.16), (1.93, 4.5), (2.6, 4.1), (3.06, 3.4), (3.0, 2.6),
               (2.6, 1.98), (1.65, 1.94), (0, 1.94)], 0.0, 5.0),
    ('prism', [(0, 1.98), (1.65, 1.98), (1.65, 1.68), (0, 1.68)], 0.9, 4.1),
    ('prism', [(0, 1.7), (1.3, 1.7), (1.3, 1.4), (1.0, 1.15), (0.8, 0.95), (0.75, 0.87), (0, 0.87)], 1.23, 3.77),
    ('prism', [(0, 0.9), (0.75, 0.9), (0.75, 0), (0, 0)], 1.74, 3.26),
    ('cove', 2.5, 0.9, 0.35, 3.0, 7.0, 12.2),
    ('cove', 2.5, 0.9, 0.3, 1.8, 4.6, 6.4),
    ('side', 0.0, 5.0, 0.35, {'poly': [(-0.5, 11.66), (3.03, 11.66), (3.03, 10.8), (3.2, 10.1), (3.6, 9.75), (4.13, 9.65),
                                       (3.4, 9.3), (2.48, 8.9), (2.48, 7.9), (1.6, 7.1), (0.55, 6.37), (-0.5, 5.7)]}, {}),
    ('side', 0.0, 5.0, 0.25, {'disc': (4.48, 10.8, 1.45)}, {'spirals': [(4.48, 10.8, 1.45, 2.0, 0.32)]}),
    ('side', 0.0, 5.0, 0.25, {'disc': (1.8, 3.1, 1.25)}, {'spirals': [(1.8, 3.1, 1.25, 2.0, 0.3)]}),
  ]},
  # Richelieu RICCBL-NCP4, Richelieu's dimension sheet: front 13" wide x 12" tall (base 6-3/4), side 11-3/4" out from
  # the wall over the scroll, 10-1/2" at the cap, 4-3/4" at the base. (The website listing gives W and D the other way.)
  # Like an Ionic capital turned to the wall: molded cap, a block on the wall, and a ribbed bolster across the width
  # whose ends are scrolls; the side panel of the block is sunk with a fan of leaves; stepped base.
  'ri-riccbl-ncp4': {'w': 13.0, 'd': 11.75, 'h': 12.0, 'shapes': [
    ('prism', [(0, 12), (10.5, 12), (10.5, 11.24), (0, 11.24)], 0, 13.0),
    ('prism', [(0, 11.26), (10.3, 11.26), (10.0, 11.0), (9.7, 10.7), (9.5, 10.4), (0, 10.4)], 0.95, 12.05),
    ('prism', [(0, 10.42), (9.3, 10.42), (9.3, 9.1), (0, 9.1)], 1.26, 11.74),
    ('cylx', 8.25, 5.43, 3.5, 1.35, 11.65),
    ('cuts_x', 8.25, 5.43, 3.5, 0.45, [(2.8, 3.48), (4.15, 4.83), (5.5, 6.18), (6.86, 7.54), (8.2, 8.9), (9.57, 10.3)]),
    ('prism', [(0, 9.12), (8.4, 9.12), (8.4, 1.92), (0, 1.92)], 1.35, 11.65),
    ('cylx', 8.25, 5.43, 0.55, 0.45, 12.55),
    ('prism', [(0, 1.94), (6.1, 1.94), (6.1, 1.18), (0, 1.18)], 2.26, 10.74),
    ('prism', [(0, 1.2), (5.4, 1.2), (5.0, 0.8), (4.75, 0.4), (4.75, 0), (0, 0)], 3.16, 9.84),
    ('side', 1.35, 11.65, 0.3, {'poly': [(1.03, 9.0), (8.25, 9.0), (8.25, 2.55), (1.03, 2.55)], 'not_disc': (8.25, 5.43, 3.55)},
     {'fan': (8.25, 5.43, 100, 265, 15, 0.45)}),
    ('side', 1.35, 11.65, 0.3, {'disc': (8.25, 5.43, 3.3)}, {'spirals': [(8.25, 5.43, 3.3, 2.6, 0.42)]}),
  ]},
}
# prism  side profile (p out from the wall, z up, inches) pushed across the width from x0 to x1
# cylx   a round bar across the width (axis along x): centre p/z, radius, x0..x1
# cuts_x grooves round a cylx between the given x ranges, `deep` into it
# cove   the front scooped between two raised edges: centre x, half width, deepest, only out past p, between z0 and z1
# side   both side faces at x0 and x1 sunk `deep` where the sink shape is (poly / disc, less not_disc), except the keep
#        shapes, which stay proud: spirals (centre p, z, outer radius, turns, band), bands (polyline, width) and fan
#        (centre p, z, from/to degrees, ribs, rib width as a share of each step)


def _inside(pts, P, Z):
  from skimage.measure import points_in_poly
  return points_in_poly(np.column_stack([P.ravel(), Z.ravel()]), np.array(pts, float)).reshape(P.shape)


def _seg_dist(P, Z, line):
  d = np.full(P.shape, np.inf)
  for (a0, b0), (a1, b1) in zip(line[:-1], line[1:]):
    vx, vz = a1 - a0, b1 - b0; L = vx * vx + vz * vz or 1e-9
    t = np.clip(((P - a0) * vx + (Z - b0) * vz) / L, 0, 1)
    d = np.minimum(d, np.hypot(P - a0 - t * vx, Z - b0 - t * vz))
  return d


def _spiral(P, Z, pc, zc, R, turns, band):
  """A raised scroll band winding in from radius R to an eye in the middle."""
  dp, dz = P - pc, Z - zc; rho = np.hypot(dp, dz); phi = np.mod(np.arctan2(dz, dp), 2 * np.pi)
  a = R / (2 * np.pi * turns); hit = rho < band * 0.9   # the eye
  for k in range(int(np.ceil(turns)) + 1):
    r = R - a * (phi + 2 * np.pi * k)
    hit |= (r > 0) & (np.abs(rho - r) < band / 2)
  return hit


def build(part):
  W, D, H = part['w'], part['d'], part['h']
  v = max(W, D, H) / ds.VOX; pad = 4
  xs = (np.arange(int(np.ceil(W / v)) + 2 * pad) - pad + 0.5) * v
  ps = (np.arange(int(np.ceil(D / v)) + 2 * pad) - pad + 0.5) * v      # out from the wall
  zs = (np.arange(int(np.ceil(H / v)) + 2 * pad) - pad + 0.5) * v
  Pz_p, Pz_z = np.meshgrid(ps, zs, indexing='ij')                         # one side profile grid (p, z)
  solid = np.zeros((len(xs), len(ps), len(zs)), bool)
  X2, Z2 = np.meshgrid(xs, zs, indexing='ij')                             # the end of a bar across the width (x, z)
  for sh in part['shapes']:
    kind = sh[0]
    if kind == 'prism':
      pts, x0, x1 = sh[1], sh[2], sh[3]
      m = _inside(pts, Pz_p, Pz_z); xm = (xs >= x0) & (xs <= x1)
      solid[xm] |= m[None]
    elif kind == 'cylx':
      _, pc, zc, r, x0, x1 = sh
      disc = np.hypot(Pz_p - pc, Pz_z - zc) <= r; xm = (xs >= x0) & (xs <= x1)
      solid[xm] |= disc[None]
    elif kind == 'cuts_x':
      _, pc, zc, r, deep, ranges = sh
      rr = np.hypot(Pz_p - pc, Pz_z - zc); ring = (rr > r - deep) & (rr <= r + v)
      for xa, xb in ranges:
        xm = (xs >= xa) & (xs <= xb); solid[xm] &= ~ring[None]
    elif kind == 'cove':
      _, xc, half, deep, pmin, z0, z1 = sh
      from scipy import ndimage as nd
      for i, x in enumerate(xs):
        u = (x - xc) / half
        if abs(u) >= 1: continue
        sl = solid[i]
        depth_in = nd.distance_transform_edt(sl) * v
        front = sl & (Pz_p > pmin) & (Pz_z > z0) & (Pz_z < z1)
        solid[i] &= ~(front & (depth_in < deep * np.sqrt(1 - u * u)))
    elif kind == 'side':
      _, x0, x1, deep, sink_in, keep_in = sh
      if 'poly' in sink_in: sink = _inside(sink_in['poly'], Pz_p, Pz_z)
      else: pc, zc, r = sink_in['disc']; sink = np.hypot(Pz_p - pc, Pz_z - zc) <= r
      if 'not_disc' in sink_in: pc, zc, r = sink_in['not_disc']; sink &= np.hypot(Pz_p - pc, Pz_z - zc) > r
      keep = np.zeros_like(sink)
      for sp in keep_in.get('spirals', []): keep |= _spiral(Pz_p, Pz_z, *sp)
      for line, band in keep_in.get('bands', []): keep |= _seg_dist(Pz_p, Pz_z, line) < band / 2
      if 'fan' in keep_in:
        pc, zc, a0, a1, n, share = keep_in['fan']
        ang = np.degrees(np.arctan2(Pz_z - zc, Pz_p - pc)) % 360
        step = (a1 - a0) / n; u = (ang - a0) / step
        keep |= (ang >= a0) & (ang <= a1) & (np.abs(u - np.round(u)) < share / 2)
      sink &= ~keep
      for xa, xb in ((x0, x0 + deep), (x1 - deep, x1)):
        xm = (xs >= xa) & (xs <= xb); solid[xm] &= ~sink[None]
  # p (out from the wall) -> y (wall at max y): flip the depth axis
  solid = solid[:, ::-1, :]
  lo = np.array([xs[0], D - ps[-1], zs[0]]) - v / 2
  return solid, v, lo


def trace(solid, v, lo, part, caps='back+top'):
  W, D, H = part['w'], part['d'], part['h']
  box = np.array([[0, 0, 0], [W, D, H]], float)
  # the grid itself is the padding: hand _surface the cube size and where cube 0 sits
  P, T = ds._surface(solid, caps, box[1] - box[0], v, 0, lo + v / 2, box[1])
  P, T = ds.weld(P, T); P, T = ds.thin(P, T, ds.TRIS)
  for _ in range(3):
    if ds.edge_report(T) == (0, 0, 1): break
    ms = ds.mlab(P, T)
    try: ms.meshing_close_holes(maxholesize=100000, newfaceselected=False)
    except Exception: pass
    ds.tidy(ms); P, T = ds.mesh_of(ms)
  P = ds.finish(P, box, caps)
  return P, T


def main():
  only = sys.argv[1:]
  lib = json.load(open(os.path.join(DIR, 'decor.json'), encoding='utf-8'))
  by = {x['id']: x for x in lib['items']}
  for pid, part in PARTS.items():
    if only and pid not in only: continue
    f = os.path.join(DIR, pid + '.cdb'); _, _, hdr = ds.read_cdb(f)
    solid, v, lo = build(part)
    P, T = trace(solid, v, lo, part)
    rep = ds.edge_report(T); size = P.max(0) - P.min(0)
    ok = rep == (0, 0, 1) and np.allclose(size, [part['w'], part['d'], part['h']], atol=0.01) and len(T) <= ds.TRIS
    print(json.dumps({'id': pid, 'edges': rep, 'tris': int(len(T)), 'size': [round(float(s), 3) for s in size], 'ok': bool(ok)}))
    if not ok: continue
    open(f, 'wb').write(ds.pack(P, T, hdr))
    by[pid].update(w=part['w'], d=part['d'], h=part['h'], tris=int(len(T)), solid=True, built=True)
    by[pid]['flags'] = [k for k in by[pid].get('flags', []) if k not in ('filled', 'check it')]
  json.dump(lib, open(os.path.join(DIR, 'decor.json'), 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)


if __name__ == '__main__':
  main()
