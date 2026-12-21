#!/usr/bin/env python3
"""Hand-built decor parts: a side profile read off the supplier's drawing or photo, cut out of a board of the part's
width. The result is one closed solid by construction (two flat sides + the edge round the profile), back flat on the
wall, top flat, at the supplier size, a few hundred triangles.

Used for the plain-profile corbels and brackets the picture AI got wrong (Ayden 2026-12-14: "all the corbels are
wrong", flat geometric parts are hand-built, the AI only does carved ones).

  python3 tools/decor-build.py            builds every part in PARTS into models/decor/<id>.cdb, sizes into decor.json

Profiles: u = inches out from the wall, v = inches up from the bottom, listed from the wall's bottom corner, round the
front, to the top front corner (the wall edge and the top are added). Curves are points the spline runs through.
Axes in the .cdb (as tools/decor-models.py): x = width, y = depth with the wall at max y, z = up.
"""
import importlib.util, json, os, sys
import numpy as np

DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'models', 'decor')
_spec = importlib.util.spec_from_file_location('decor_solid', os.path.join(os.path.dirname(__file__), 'decor-solid.py'))
ds = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(ds)

# Shaker bracket (RICBRK-FB2 / FB4 photos), as fractions of depth and height.
SHAKER_BRACKET = [
  ('pt', 0.0, 0.0), ('pt', 0.10, 0.0),
  ('cv', [(0.10, 0.0), (0.15, 0.03), (0.20, 0.07), (0.23, 0.11), (0.24, 0.15)]),
  ('pt', 0.225, 0.165),
  ('cv', [(0.225, 0.165), (0.216, 0.29), (0.25, 0.44), (0.34, 0.59), (0.45, 0.70), (0.59, 0.76), (0.716, 0.78)]),
  ('pt', 0.83, 0.78), ('pt', 0.83, 0.885),
  ('cv', [(0.83, 0.885), (0.89, 0.90), (0.95, 0.93), (0.985, 0.965), (1.0, 1.0)]),
]

PARTS = {
  # SY-CA-145 drawing: 18" out x 12" tall, 3-1/2" thick
  'ri-sy-ca-145': dict(w=3.5, d=18.0, h=12.0, prof=[
    ('pt', 0.0, 0.0),
    ('cv', [(0.0, 0.0), (2.0, 0.3), (4.6, 1.0), (7.2, 2.5), (8.0, 3.6), (8.4, 4.7), (9.2, 5.6), (11.1, 6.1), (14.4, 7.2),
            (16.3, 8.6), (17.5, 9.9), (18.0, 12.0)]),
  ]),
  # SY-CA-144 drawing: 12" out x 18" tall, 3-1/2" thick (2" x 1" foot at the bottom, 2" x 1" step under the top)
  'ri-sy-ca-144': dict(w=3.5, d=12.0, h=18.0, prof=[
    ('pt', 0.0, 0.0),
    ('cv', [(0.0, 0.0), (1.2, 0.15), (1.8, 0.8), (2.0, 2.0)]),
    ('pt', 2.0, 2.0), ('pt', 2.6, 2.2),
    ('cv', [(2.6, 2.2), (3.4, 5.2), (4.9, 9.2), (6.9, 12.5), (9.0, 14.6), (10.6, 15.5)]),
    ('pt', 10.6, 16.0),
    ('cv', [(10.6, 16.0), (11.4, 16.3), (11.85, 17.0), (12.0, 18.0)]),
  ]),
  'ri-ricbrk-fb4': dict(w=1.75, d=11.0, h=14.375, prof=SHAKER_BRACKET, frac=True),
  'ri-ricbrk-fb2': dict(w=1.75, d=7.75, h=10.0, prof=SHAKER_BRACKET, frac=True),
  # SY-CA-8 photo: 13" post, 3" deep at the cap, curved front narrowing down, small foot
  'ri-sy-ca-8': dict(w=2.875, d=3.0, h=13.0, prof=[
    ('pt', 0.0, 0.0), ('pt', 1.45, 0.0), ('pt', 1.45, 0.7), ('pt', 1.7, 0.85),
    ('cv', [(1.7, 0.85), (1.75, 3.0), (1.85, 6.0), (2.0, 8.5), (2.2, 10.5), (2.4, 11.8)]),
    ('cv', [(2.4, 11.8), (2.55, 12.0), (2.65, 12.25), (2.7, 12.4)]),
    ('pt', 2.85, 12.4),
    ('cv', [(2.85, 12.4), (2.97, 12.55), (3.0, 12.7), (2.97, 12.85), (2.9, 13.0)]),
  ]),
}

# Hardware Resources stepped corbels (COR43-G fleur-de-lis, COR45-G stepped bevel): three steps under the top, long sweep down.
HR_STEPPED = [
  ('pt', 0.0, 0.0), ('pt', 0.26, 0.0),
  ('cv', [(0.26, 0.0), (0.33, 0.10), (0.45, 0.27), (0.60, 0.47), (0.72, 0.63), (0.80, 0.73)]),
  ('pt', 0.855, 0.73), ('pt', 0.855, 0.82), ('pt', 0.93, 0.82), ('pt', 0.93, 0.92), ('pt', 1.0, 0.92),
]
PARTS.update({
  # COR47-G bullnose base: square top block, cove under it, round roll at the foot
  'hr-cor47-g': dict(w=3.43, d=5.933, h=8.0, frac=True, prof=[
    ('pt', 0.0, 0.0), ('pt', 0.47, 0.0),
    ('cv', [(0.47, 0.0), (0.52, 0.02), (0.545, 0.07), (0.52, 0.12), (0.46, 0.14)]),
    ('cv', [(0.46, 0.14), (0.47, 0.33), (0.54, 0.52), (0.68, 0.66), (0.86, 0.72), (1.0, 0.73)]),
  ]),
  'hr-cor43-g': dict(w=3.624, d=4.77, h=8.0, frac=True, prof=HR_STEPPED),
  'hr-cor45-g': dict(w=3.632, d=5.117, h=8.0, frac=True, prof=HR_STEPPED),
  # RICBRK-3000 mission bracket: small foot, long cove up to a thin ledge with an ogee nose
  'ri-ricbrk-3000': dict(w=2.999, d=15.0, h=16.0, frac=True, prof=[
    ('pt', 0.0, 0.0), ('pt', 0.13, 0.0),
    ('cv', [(0.13, 0.0), (0.19, 0.22), (0.36, 0.50), (0.60, 0.73), (0.86, 0.85)]),
    ('pt', 0.86, 0.865),
    ('cv', [(0.86, 0.865), (0.93, 0.88), (0.98, 0.93), (1.0, 1.0)]),
  ]),
  # RICCBL-BAT3 mission corbel (photo: taller than deep; built 12-1/4 tall x 8 deep until Ayden confirms)
  'ri-riccbl-bat3': dict(w=4.5, d=8.0, h=12.25, frac=True, prof=[
    ('pt', 0.0, 0.0), ('pt', 0.50, 0.0),
    ('cv', [(0.50, 0.0), (0.53, 0.25), (0.60, 0.48), (0.72, 0.68), (0.86, 0.80)]),
    ('pt', 0.86, 0.82), ('pt', 1.0, 0.82),
  ]),
})


def spline(pts, n=12):
  """Catmull-Rom through the points, n steps per span."""
  P = np.array(pts, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
  for i in range(1, len(P) - 2):
    p0, p1, p2, p3 = P[i - 1:i + 3]
    for t in np.linspace(0, 1, n, endpoint=False):
      t2, t3 = t * t, t * t * t
      out.append(0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
  out.append(P[-2]); return out


def outline(part):
  d, h = part['d'], part['h']; sc = np.array([d, h]) if part.get('frac') else np.array([1.0, 1.0]); pts = []
  for seg in part['prof']:
    new = [np.array(seg[1:]) * sc] if seg[0] == 'pt' else [np.array(q) * sc for q in spline(seg[1])]
    for q in new:
      if not pts or np.hypot(*(q - pts[-1])) > 1e-4: pts.append(q)
  if abs(pts[-1][1] - h) > 1e-4: pts.append(np.array([pts[-1][0], h]))
  pts.append(np.array([0.0, h]))
  if np.hypot(*(pts[-1] - pts[0])) < 1e-4: pts.pop()
  P = np.array(pts); P[:, 0] = np.clip(P[:, 0], 0, d); P[:, 1] = np.clip(P[:, 1], 0, h)
  a = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
  return P if a > 0 else P[::-1]


def earcut(P):
  """Ear clipping of a simple counter-clockwise polygon."""
  idx = list(range(len(P))); tris = []
  cross = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  guard = 0
  while len(idx) > 3 and guard < 100000:
    guard += 1; n = len(idx); cut = False
    for k in range(n):
      i0, i1, i2 = idx[k - 1], idx[k], idx[(k + 1) % n]
      a, b, c = P[i0], P[i1], P[i2]
      if cross(a, b, c) <= 1e-12: continue
      if any(cross(a, b, P[j]) >= 0 and cross(b, c, P[j]) >= 0 and cross(c, a, P[j]) >= 0
             for j in idx if j not in (i0, i1, i2)): continue
      tris.append((i0, i1, i2)); idx.pop(k); cut = True; break
    if not cut: raise ValueError('profile is not a simple polygon')
  tris.append(tuple(idx)); return np.array(tris)


def extrude(P, w, d):
  """The profile cut out of a w-thick board: x = 0..w, y = d - u (wall at max y), z = v."""
  n = len(P); t2 = earcut(P)
  yz = np.column_stack([d - P[:, 0], P[:, 1]])
  V = np.vstack([np.column_stack([np.zeros(n), yz]), np.column_stack([np.full(n, w), yz])])
  # y = d - u mirrors the profile, so the CCW profile faces -x on the x = 0 side as listed.
  T = [t2, t2[:, ::-1] + n]
  for i in range(n):
    j = (i + 1) % n; T.append([[i, n + i, j], [j, n + i, n + j]])
  T = np.vstack(T)
  # outward check: positive volume
  a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
  if np.einsum('ij,ij->i', a, np.cross(b, c)).sum() < 0: T = T[:, ::-1]
  return V, T


def main():
  only = sys.argv[1:]
  lib = json.load(open(os.path.join(DIR, 'decor.json'), encoding='utf-8'))
  by = {x['id']: x for x in lib['items']}
  for pid, part in PARTS.items():
    if only and pid not in only: continue
    f = os.path.join(DIR, pid + '.cdb'); _, _, hdr = ds.read_cdb(f)
    V, T = extrude(outline(part), part['w'], part['d'])
    rep = ds.edge_report(T); size = V.max(0) - V.min(0)
    ok = rep == (0, 0, 1) and np.allclose(size, [part['w'], part['d'], part['h']], atol=1e-3)
    print(json.dumps({'id': pid, 'edges': rep, 'tris': int(len(T)), 'size': [round(float(s), 3) for s in size], 'ok': bool(ok)}))
    if not ok: continue
    open(f, 'wb').write(ds.pack(V, T, hdr))
    x = by[pid]; x.update(w=part['w'], d=part['d'], h=part['h'], tris=int(len(T)), solid=True, built=True)
  json.dump(lib, open(os.path.join(DIR, 'decor.json'), 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)


if __name__ == '__main__':
  main()
