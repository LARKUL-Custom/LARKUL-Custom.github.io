#!/usr/bin/env python3
"""Makes the decorative parts' models clean solids (0.64.404).

Ayden 2026-12-14 (corbel model check): "none of them are solid". The picture-to-3D models are surface shells with holes,
loose pieces, doubled surfaces on the back and rough tops. This rebuilds each packed model (models/decor/<id>.cdb) to the
shop's spec for a good model:
  1. one closed solid: no holes, no loose pieces, solid inside;
  2. no doubled or overlapping surfaces;
  3. a flat finished back (the wall side, max y) and a flat clean top (max z) for corbels, capitals and shelf supports;
  4. the same size it had (the supplier's size, set when it was packed);
  5. the same direction: x = width, y = depth with the wall side at max y, z = up;
  6. TRIS triangles or fewer.

How: the shell is drawn into a grid of small cubes (VOX cubes across its longest side), its holes sealed, the back and the
top capped inside the part's own outline there, the outside flood-filled from the corners so everything the shell
encloses is solid, thin spikes and loose bits dropped (only the biggest piece stays), and a new closed surface traced
round it (marching cubes) with the back and top snapped flat. Then it is thinned to TRIS triangles and checked: every
edge must be shared by exactly two triangles, one piece, its size the size it had.

Run:  python3 tools/decor-solid.py [ids or prefixes ...]   (no ids: every corbel, capital and shelf support)
      --check   only report what each model is now (edges, pieces, size)
Needs numpy, scipy, scikit-image, pymeshlab (pip; on Linux also libopengl0).
"""
import json, os, struct, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.join(HERE, '..', 'models', 'decor')
VOX = 300         # cubes across the longest side
TRIS = 20000      # most a model keeps
CAP_CATS = {'Corbels': 'back+top', 'Capitals': 'back+top', 'Shelf supports': 'back+top', 'Appliques and onlays': 'back', 'Mantels': 'back'}


def read_cdb(path):
  b = open(path, 'rb').read()
  if b[:4] != b'CDB1': raise ValueError('not a .cdb')
  n = struct.unpack_from('<I', b, 4)[0]; hdr = json.loads(b[8:8 + n]); m = hdr['mats'][0]
  x0, y0, z0, x1, y1, z1 = hdr['box']
  q = np.frombuffer(b, dtype='<u2', count=m['n'] * 3, offset=m['p']).reshape(-1, 3).astype(np.float64) / 65535
  p = np.array([x0, y0, z0]) + q * np.array([x1 - x0, y1 - y0, z1 - z0])
  t = np.frombuffer(b, dtype='<u4' if m.get('i32') else '<u2', count=m['ni'], offset=m['i']).astype(np.int64).reshape(-1, 3)
  return p, t, hdr


def edge_report(t):
  """(open edges, overlap edges, pieces) of a triangle list."""
  e = np.sort(np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1)
  _, cnt = np.unique(e, axis=0, return_counts=True)
  # pieces: union-find over shared vertices
  par = np.arange(t.max() + 1)
  def find(a):
    while par[a] != a: par[a] = par[par[a]]; a = par[a]
    return a
  for a, b in np.vstack([t[:, [0, 1]], t[:, [1, 2]]]):
    ra, rb = find(a), find(b)
    if ra != rb: par[ra] = rb
  pieces = len({find(v) for v in np.unique(t)})
  return int((cnt == 1).sum()), int((cnt > 2).sum()), pieces


def solidify(p, t, caps):
  from scipy import ndimage as nd
  from skimage import measure
  lo, hi = p.min(0), p.max(0); size = hi - lo
  v = size.max() / VOX; pad = 20
  dims = np.ceil(size / v).astype(int) + 1 + 2 * pad
  # 1. Draw the shell: points spread over every triangle closer than half a cube apart.
  a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]
  L = np.maximum(np.linalg.norm(b - a, axis=1), np.maximum(np.linalg.norm(c - a, axis=1), np.linalg.norm(c - b, axis=1)))
  shell = np.zeros(dims, bool)
  for k in np.unique(np.clip(np.ceil(L / (v * 0.5)).astype(int), 1, 200)):
    sel = np.where(np.clip(np.ceil(L / (v * 0.5)).astype(int), 1, 200) == k)[0]
    uu, ww = np.meshgrid(np.arange(k + 1), np.arange(k + 1)); ok = uu + ww <= k
    uu, ww = uu[ok] / k, ww[ok] / k
    pts = a[sel][:, None] + (b[sel] - a[sel])[:, None] * uu[None, :, None] + (c[sel] - a[sel])[:, None] * ww[None, :, None]
    ijk = np.floor((pts.reshape(-1, 3) - lo) / v).astype(int) + pad
    shell[ijk[:, 0], ijk[:, 1], ijk[:, 2]] = True
  raw = shell.copy()
  # 2. Seal holes in the shell (closing: bigger each try until the shell holds), then cap the back and top inside the
  # part's own outline there.
  return _fill(raw, caps, size, v, pad, lo, hi)


def _fill(raw, caps, size, v, pad, lo, hi):
  # A shell with holes floods inside and leaves only itself: seal gaps up to 2*k cubes, bigger k each try, until the
  # solid is clearly more than its own skin.
  solid = None
  for k in (1, 2, 3, 5, 8, 12, 18):
    s = _enclosed(raw, caps, size, v, pad, k)
    if s.sum() > 2.5 * raw.sum(): solid = s; break
  # A front-only shell (the picture AI's usual miss: no back, sides or top) can't hold a flood at all. It hangs on the
  # wall, so it is wood from its front face straight back to the wall. Used when the flood kept much less than that.
  hf = _from_front(raw, size, v, pad)
  if solid is None or solid.sum() < 0.6 * hf.sum(): solid = hf
  return _surface(solid, caps, size, v, pad, lo, hi)


def _from_front(raw, size, v, pad):
  from scipy import ndimage as nd
  yb = pad + int(round(size[1] / v))
  hit = raw[:, :yb + 1, :]
  first = np.where(hit.any(1), hit.argmax(1), yb + 1)          # frontmost shell cube in each (x, z) column
  y = np.arange(raw.shape[1])[None, :, None]
  solid = (y >= first[:, None, :]) & (y <= yb)
  solid = nd.binary_opening(solid, structure=nd.generate_binary_structure(3, 1), iterations=1)
  lab, n = nd.label(solid, structure=nd.generate_binary_structure(3, 1))
  if n > 1: solid = lab == (np.argmax(nd.sum(solid, lab, range(1, n + 1))) + 1)
  return nd.binary_fill_holes(solid)


def _enclosed(shell, caps, size, v, pad, k=1):
  from scipy import ndimage as nd
  shell = shell.copy()
  yb = pad + int(round(size[1] / v)); zt = pad + int(round(size[2] / v))
  def cap_back():
    near = shell[:, max(pad, yb - max(2, int(0.12 * size[1] / v))):yb + 1, :].any(1)
    m = nd.binary_fill_holes(nd.binary_closing(near, iterations=2))
    shell[:, yb, :] |= m; shell[:, yb + 1:, :] = False
  def cap_top():
    near = shell[:, :, max(pad, zt - max(2, int(0.04 * size[2] / v))):zt + 1].any(2)
    m = nd.binary_fill_holes(nd.binary_closing(near, iterations=2))
    shell[:, :, zt] |= m; shell[:, :, zt + 1:] = False
  if 'back' in caps: cap_back()
  if 'top' in caps: cap_top()
  # 3. Everything the shell encloses is solid: flood the outside from the grid's corner.
  # (the shell fattened by k cubes so gaps under 2k can't let the flood in, then the outside grown back by k)
  big = nd.binary_dilation(shell, iterations=k) if k > 1 else shell
  lab, _ = nd.label(~big, structure=nd.generate_binary_structure(3, 1))
  out = lab == lab[0, 0, 0]
  if k > 1: out = nd.binary_dilation(out, iterations=k) & ~shell
  solid = ~out
  # 4. Drop spikes and threads thinner than about two cubes, then keep only the biggest piece (touching faces only).
  solid = nd.binary_opening(solid, structure=nd.generate_binary_structure(3, 1), iterations=1)
  lab, n = nd.label(solid, structure=nd.generate_binary_structure(3, 1))
  if n > 1: solid = lab == (np.argmax(nd.sum(solid, lab, range(1, n + 1))) + 1)
  return nd.binary_fill_holes(solid)


def _well_composed(solid):
  """No two cubes that touch only along an edge or at a corner (filled where they do): that is what makes the
  surface round them pinch into edges shared by four faces. Fills, never removes, until none are left."""
  s = solid.copy()
  for _ in range(20):
    n = 0
    for ax in ((0, 1), (0, 2), (1, 2)):
      sl = lambda a, b: tuple(slice(1 if (i == ax[0] and a) or (i == ax[1] and b) else 0,
                                    None if (i == ax[0] and a) or (i == ax[1] and b) else -1) if i in ax else slice(None)
                              for i in range(3))
      A, B, C, D = s[sl(0, 0)], s[sl(1, 0)], s[sl(0, 1)], s[sl(1, 1)]
      bad = (A & D & ~B & ~C) | (B & C & ~A & ~D)
      if bad.any():
        n += int(bad.sum())
        for q in ((0, 0), (1, 0), (0, 1), (1, 1)): s[sl(*q)] |= bad
    c = {(i, j, k): s[i:s.shape[0] - 1 + i, j:s.shape[1] - 1 + j, k:s.shape[2] - 1 + k]
         for i in (0, 1) for j in (0, 1) for k in (0, 1)}
    cnt = sum(x.astype(np.uint8) for x in c.values())
    for i, j, k in ((0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1)):
      a, b = c[(i, j, k)], c[(1 - i, 1 - j, 1 - k)]
      bad = (a & b & (cnt == 2)) | (~a & ~b & (cnt == 6))
      if bad.any():
        n += int(bad.sum())
        for x in c.values(): x |= bad
    if not n: break
  return s


def _surface(solid, caps, size, v, pad, lo, hi):
  from skimage import measure
  # 5. A closed surface round the cubes (smoothed afterwards, in thin()), back and top snapped flat.
  f = _well_composed(solid).astype(np.float32)
  vs, fs, _, _ = measure.marching_cubes(f, 0.5)
  P = (vs - pad) * v + lo
  if 'back' in caps: P[P[:, 1] > hi[1] - 1.2 * v, 1] = hi[1]
  if 'top' in caps: P[P[:, 2] > hi[2] - 1.2 * v, 2] = hi[2]
  # back to the size it had
  plo, phi = P.min(0), P.max(0)
  P = lo + (P - plo) / np.maximum(phi - plo, 1e-9) * size
  return P, fs[:, ::-1].astype(np.int64)   # outward-facing


def finish(P, p0, caps):
  """Flat back and top (snapped to the plane, inside a cube and a half of it), then exactly the size it had."""
  lo, hi = p0.min(0), p0.max(0); size = hi - lo; v = size.max() / VOX
  plo, phi = P.min(0), P.max(0); P = lo + (P - plo) / np.maximum(phi - plo, 1e-9) * size
  if 'back' in caps: P[P[:, 1] > hi[1] - 1.5 * v, 1] = hi[1]
  if 'top' in caps: P[P[:, 2] > hi[2] - 1.5 * v, 2] = hi[2]
  return P


def weld(p, t, tol=1e-5):
  k = np.round(p / tol).astype(np.int64)
  _, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True)
  t = inv.reshape(-1)[t]
  t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
  return p[first], t


def mlab(p, t):
  import pymeshlab
  ms = pymeshlab.MeshSet(); ms.add_mesh(pymeshlab.Mesh(p, t.astype(np.int32))); return ms


def mesh_of(ms):
  m = ms.current_mesh(); return np.asarray(m.vertex_matrix(), np.float64), np.asarray(m.face_matrix(), np.int64)


def tidy(ms):
  """One clean closed piece: duplicate and non-manifold bits off, small pieces off, holes left by that closed."""
  for _ in range(3):
    ms.meshing_remove_duplicate_vertices(); ms.meshing_remove_duplicate_faces(); ms.meshing_remove_null_faces()
    ms.meshing_repair_non_manifold_edges(method=0); ms.meshing_repair_non_manifold_vertices()
    ms.meshing_remove_unreferenced_vertices()
    n = ms.current_mesh().face_number()
    ms.meshing_remove_connected_component_by_face_number(mincomponentsize=max(10, n // 50))
    try: ms.meshing_close_holes(maxholesize=2000, newfaceselected=False)
    except Exception: pass


def thin(p, t, keep):
  """Fewer triangles without opening it: MeshLab's quadric edge collapse that keeps the topology, then tidied."""
  ms = mlab(p, t); tidy(ms)
  # the cube steps smoothed away (Taubin: no shrinking), then flat back and top again in solidify's caller
  ms.apply_coord_taubin_smoothing(stepsmoothnum=12)
  if ms.current_mesh().face_number() > keep:
    ms.meshing_decimation_quadric_edge_collapse(targetfacenum=int(keep * 0.97), preservetopology=True, preserveboundary=True,
      preservenormal=True, planarquadric=True, qualitythr=0.4, optimalplacement=True)
  tidy(ms); ms.meshing_remove_unreferenced_vertices()
  return mesh_of(ms)


def pack(p, t, hdr):
  x0, y0, z0 = p.min(0); x1, y1, z1 = p.max(0)
  box = [round(float(q), 4) for q in (x0, y0, z0, x1, y1, z1)]
  sc = np.maximum(np.array([x1 - x0, y1 - y0, z1 - z0]), 1e-6)
  q = np.clip(np.round((p - [x0, y0, z0]) / sc * 65535), 0, 65535).astype('<u2')
  i32 = len(p) > 65535; idx = t.astype('<u4' if i32 else '<u2').reshape(-1)
  m = dict(hdr['mats'][0]); m.update({'n': int(len(p)), 'ni': int(len(idx)), 'i32': i32})
  h = {'name': hdr.get('name', ''), 'box': box, 'mats': [m]}
  def head():
    s = json.dumps(h, separators=(',', ':')).encode(); return s + b' ' * (-len(s) % 4)
  pb = q.tobytes(); pb += b'\0' * (-len(pb) % 4)
  for _ in range(4):
    s = head(); m['p'] = 8 + len(s); m['i'] = m['p'] + len(pb)
    if len(head()) == len(s): break
  s = head()
  return b'CDB1' + struct.pack('<I', len(s)) + s + pb + idx.tobytes()


def main():
  args = [a for a in sys.argv[1:] if not a.startswith('--')]; check = '--check' in sys.argv
  lib = json.load(open(os.path.join(DIR, 'decor.json'), encoding='utf-8'))
  items = [x for x in lib['items'] if (any(x['id'].startswith(a) for a in args) if args else x['cat'] in ('Corbels', 'Capitals', 'Shelf supports'))]
  report = []
  for x in items:
    if x.get('built'): continue   # hand-built in tools/decor-build.py: already exact solids
    f = os.path.join(DIR, x['id'] + '.cdb')
    if not os.path.exists(f): print('missing', x['id']); continue
    p, t, hdr = read_cdb(f); p, t = weld(p, t)
    before = edge_report(t)
    if check:
      report.append({'id': x['id'], 'open': before[0], 'overlap': before[1], 'pieces': before[2]}); print(x['id'], before); continue
    caps = CAP_CATS.get(x['cat'], 'back')
    global VOX
    size0 = np.array(hdr['box'][3:]) - np.array(hdr['box'][:3])
    for VOX in (300, 260, 340, 220, 280, 320, 240):   # a few grid sizes: one of them traces it closed
      try: P, T = solidify(p, t, caps)
      except ValueError: after, ok, fill, T, size1 = (-1, -1, -1), False, 0.0, t, size0; continue
      P, T = weld(P, T); P, T = thin(P, T, TRIS)
      for _ in range(3):
        if edge_report(T) == (0, 0, 1): break
        ms = mlab(P, T)
        try: ms.meshing_close_holes(maxholesize=100000, newfaceselected=False)
        except Exception: pass
        tidy(ms); P, T = mesh_of(ms)
      P = finish(P, p, caps); after = edge_report(T); size1 = P.max(0) - P.min(0)
      a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
      fill = float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6 / np.prod(size1))   # share of its box that is wood
      ok = after == (0, 0, 1) and np.allclose(size0, size1, atol=0.01) and len(T) <= TRIS and fill > 0.12
      if ok: break
    VOX = 300
    r = {'id': x['id'], 'before': before, 'after': after, 'tris': int(len(T)), 'size': [round(float(s), 3) for s in size1], 'fill': round(fill, 2), 'ok': bool(ok)}
    report.append(r); print(json.dumps(r))
    if ok:
      open(f, 'wb').write(pack(P, T, hdr))
      x['tris'] = int(len(T)); x['solid'] = True
  if not check:
    json.dump(lib, open(os.path.join(DIR, 'decor.json'), 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    bad = [r['id'] for r in report if not r['ok']]
    print(f"{len(report) - len(bad)} of {len(report)} now closed solids" + (f"; not changed: {', '.join(bad)}" if bad else ''))


if __name__ == '__main__':
  main()
