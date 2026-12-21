#!/usr/bin/env python3
"""Wood fireplace mantels built as exact solids (CD 0.64.546).

Ayden 2026-12-17, Fremont placed in a room: the legs' inner edges and the opening came out jagged (the picture AI's
shell). The Mantels Direct wood mantels are plain joinery: two legs (often on a plinth, sometimes with a capital), a
frieze across the top of the opening, a cove crown and a shelf. So each is built here from those pieces, measured off
the supplier photo and the shop PC's first model (which has the proportions right), at the Mantels Direct size (width
and shelf depth from the listing, overall height from the product specs): every piece an exact box or a profile pushed
along the front and mitred round the ends, joined into one closed solid with manifold3d (pip install manifold3d).

Axes as everywhere in decor: x = width, y = depth with the wall at max y (the back is flat on the wall), z = up from the
floor. Dimensions in inches; depths are measured out from the wall.
Ayden 2026-12-17 "i only have 3 mantels in my program": every wood mantel on the 3D page (32) is packed here, each a
closed solid, one of four ways:
  joinery  MANTELS below: hand measured pieces (Fremont, Arden).
  frame    FRAMES below: flat modern surrounds with a bevelled or stepped inside (Everly Linear, Leavitt).
  join     JOIN: the mantels drawn as real pieces in Blender (Hewitt, Hazel, Everly, Glacier ...). Their pieces overlap
           and touch, so each closed piece is made a solid and they are joined into one (open ends are capped first).
  relief   RELIEF: the picture-AI mantels. The shop PC's model is only used for its shape seen from the front: how far
           each spot stands out from the wall. That is made left/right even, the main depths are found (the leg face, the
           frieze, panels...), each depth's outline is traced as straight runs and pushed out from the wall as one flat
           slab, and the crown and shelf above `crown` are one profile (from the middle of the model) mitred round the
           ends (from how far the top reaches past the sides). Flat faces, straight edges, no AI lumps; fine flutes and
           carving are left off.
The source models are the 3D page's web copies (claude.ai artifact QUjc954Skguxt8AyYrSa3E, <id>.m2.json, glTF y-up in
meters); pass the folder they are in with --src. Every mantel ends at its Mantels Direct width, shelf depth and height
(specs) exactly, and gets its list entry from the website's supplier list (name, item number, link, finishes, price).

Run:  python3 tools/decor-mantel.py [--src <folder>] [ids ...]
"""
import json, os, re, sys, importlib.util
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.join(HERE, '..', 'models', 'decor')
_s = importlib.util.spec_from_file_location('decor_solid', os.path.join(HERE, 'decor-solid.py'))
ds = importlib.util.module_from_spec(_s); _s.loader.exec_module(ds)

# leg: inset from each end, width, depth out from the wall, top. plinth/cap: z0, z1, grow (each side and front).
# frieze: z0, z1, depth (spans leg to leg). bands: extra strips across the frieze (z0, z1, depth, grow at the ends).
# crown: z0, z1, front depth at the bottom and top, how far it reaches past the legs' outer edge at the top (a cove).
# shelf: z0 (top is the overall height), full width and depth.
MANTELS = {
  # Fremont: 78-5/8" W x 9" D shelf x 48" H. Plain square legs on a plinth with a cap block at the top, plain frieze with a trim band under the cove
  # crown, 9" deep shelf.
  'md-fremont-wood-fireplace-mantel-28': {'w': 78.625, 'd': 9.0, 'h': 48.0,
    'leg': (6.5, 11.0, 5.5, 35.0), 'plinth': (0, 6.0, 0.375), 'cap': (33.5, 35.0, 0.25),
    'frieze': (35.0, 39.0, 5.125), 'bands': [(37.75, 39.0, 5.625, 0.375)],
    'crown': (39.0, 45.0, 5.625, 8.25, 5.25), 'shelf': 45.0},
  # Arden: 71-1/2" W x 8-1/4" D shelf x 53-1/8" H. Square legs on a tall plinth with a capital strip at the top, deep
  # frieze, cove crown, 1-5/8" shelf.
  'md-arden-wood-fireplace-mantel': {'w': 71.5, 'd': 8.25, 'h': 53.125,
    'leg': (3.5, 9.0, 5.5, 41.0), 'plinth': (0, 8.0, 0.375), 'cap': (40.25, 41.5, 0.375),
    'frieze': (41.0, 48.0, 5.125), 'bands': [],
    'crown': (48.0, 51.5, 5.5, 7.75, 3.0), 'shelf': 51.5},
}


def build(m):
  import manifold3d as mf
  W, D, H = m['w'], m['d'], m['h']
  def box(x0, x1, p0, p1, z0, z1):   # p = out from the wall
    return mf.Manifold.cube([x1 - x0, p1 - p0, z1 - z0]).translate([x0, D - p1, z0])
  parts = []
  li, lw, ld, lt = m['leg']
  for x0 in (li, W - li - lw):
    parts.append(box(x0, x0 + lw, 0, ld, 0, lt))
    for key in ('plinth', 'cap'):
      q = m.get(key)
      if q: parts.append(box(x0 - q[2], x0 + lw + q[2], 0, ld + q[2], q[0], q[1]))
  f0, f1, fd = m['frieze']
  parts.append(box(li, W - li, 0, fd, f0, f1))
  for z0, z1, bd, g in m.get('bands', []):
    parts.append(box(li - g, W - li + g, 0, bd, z0, z1))
  # cove crown: front depth d(z) grows on a quarter circle from c_d0 to c_d1; the ends follow, reaching `reach` past the
  # legs' outer edge at the top, so front and ends meet in a mitre.
  c0, c1, cd0, cd1, reach = m['crown']
  n = 16; zs = np.linspace(c0, c1, n + 1); u = (zs - c0) / (c1 - c0)
  grow = 1 - np.sqrt(np.maximum(0, 1 - u * u))          # concave cove
  dz = cd0 + (cd1 - cd0) * grow; ex = (li - 0.0) - reach * grow   # x of the left end at each height
  front = [(0.0, c0)] + [(float(d), float(z)) for d, z in zip(dz, zs)] + [(0.0, c1)]
  # profile in (p, z) pushed along x: Manifold extrudes along +z, so draw in (p, z) and turn it
  prof = mf.CrossSection([[(p, z) for p, z in front]]).extrude(W)          # x->p, y->z, z->along width
  prof = prof.transform(np.array([[0, 0, 1, 0], [-1, 0, 0, D], [0, 1, 0, 0]], float))   # (p,z,s) -> (s, D-p, z)
  endp = [(float(x), float(z)) for x, z in zip(ex, zs)]
  side = [(W - x, z) for x, z in reversed(endp)]
  ends = mf.CrossSection([list(reversed([(endp[0][0], c0)] + endp[1:] + side[:-1] + [(W - endp[0][0], c0)]))]).extrude(D)
  ends = ends.transform(np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0]], float))     # (x,z,y) -> (x, y, z)
  parts.append(prof ^ ends)
  parts.append(box(0, W, 0, D, m['shelf'], H))
  solid = mf.Manifold.batch_boolean(parts, mf.OpType.Add)
  mesh = solid.to_mesh()
  P = np.asarray(mesh.vert_properties)[:, :3].astype(np.float64); T = np.asarray(mesh.tri_verts).astype(np.int64)
  return P, T


# Flat surrounds: outer frame, a bevel falling from `face` depth to `low` toward the opening (sides, top: how wide), then a
# flat strip at `strip` depth round the opening. Opening: width centred, height from the floor. Measured off the shop PC
# model, which has these right.
FRAMES = {
  # Everly Linear: 94" W x 8" D x 50" H. 2-1/2" flat border, an 8" (sides) / 4" (top) bevel down to 5-13/16, a 2-1/4" strip
  # at 5-3/8 round a 56-1/4" x 39-1/8" opening.
  'md-everly-linear-wood-fireplace-mantel-5': {'w': 94.0, 'd': 8.0, 'h': 50.0, 'open': (56.25, 39.125), 'border': (2.5, 3.0),
    'bevel': (8.0, 4.0), 'low': 5.8125, 'strip': (2.25, 1.875, 5.375)},
  # Leavitt: 72" W x 8" D x 54" H. Flat 8" deep frame, a 3" (sides) / 2-3/4" (top) band stepped back 1-1/2" round a
  # 43" x 41-3/4" opening.
  'md-leavitt-48x42-wood-mantel-leavitt-4845': {'w': 72.0, 'd': 8.0, 'h': 54.0, 'open': (43.0, 41.75), 'border': None,
    'bevel': None, 'low': 8.0, 'strip': (3.0, 2.75, 6.5)},
}

# Blender built (real pieces): joined as they are.
JOIN = ['md-everly-48x42-wood-mantel-4', 'md-glacier-wood-fireplace-mantel-111', 'md-havenbrook-wood-fireplace-mantel-23',
        'md-hawthorne-wood-fireplace-mantel', 'md-hazel-48x42-wood-mantel-4', 'md-hewitt-48x42-wood-mantel-2',
        'md-lenora-wood-fireplace-mantel-1', 'md-lenwood-fireplace-mantel-1', 'md-napier-wood-fireplace-mantel',
        'md-rustic-ridge-wood-fireplace-mantel-17', 'md-sabelle-wood-fireplace-mantel', 'md-sabine-wood-fireplace-mantel',
        'md-selby-wood-fireplace-mantel', 'md-serena-wood-fireplace-mantel-4', 'md-sheridan-wood-fireplace-mantel',
        'md-willow-bend-wood-fireplace-mantel-7']

# Picture-AI models traced from the front: the height where the crown starts (the top of the frieze, from the middle).
RELIEF = {'md-blue-ridge-wood-fireplace-mantel-123': 49.0, 'md-eastfield-wood-fireplace-mantel': 50.375,
          'md-fairfield-wood-fireplace-mantel': 45.25, 'md-grant-wood-fireplace-mantel-1': 55.0,
          'md-klamath-wood-fireplace-mantel': 49.875, 'md-lakeport-wood-fireplace-mantel': 52.875,
          'md-luna-wood-fireplace-mantel-10': 51.625, 'md-monarch-wood-fireplace-mantel-4': 49.25,
          'md-montpelier-wood-fireplace-mantel': 46.875, 'md-noble-wood-fireplace-mantel-21': 50.125,
          'md-riversdale-wood-fireplace-mantel-7': 49.625,
          # Blender built but its pieces don't close (crossing faces): traced the same way.
          'md-yosemite-wood-fireplace-mantel': 50.0}

RES = 0.125          # relief: grid of the front view (inches)
XZ = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0]], float)   # (x, z, out) -> (x, out, z)


def _mesh(solid, D):
  """Manifold (y = out from the wall) -> points, triangles with the wall at max y."""
  pieces = sorted(solid.decompose(), key=lambda m: -m.volume())
  tiny = [m.volume() for m in pieces[1:]]
  if tiny and max(tiny) > 1.0: raise ValueError(f'loose piece of {max(tiny):.1f} cu in')
  me = pieces[0].to_mesh(); P = np.asarray(me.vert_properties)[:, :3].astype(np.float64); T = np.asarray(me.tri_verts).astype(np.int64)
  P[:, 1] = D - P[:, 1]; return P, T[:, ::-1].copy()


def load_page(src, mid):
  """A 3D page web copy (<id>.m2.json: glTF, one mesh, buffer as base64, meters, y up) -> inches, x = width,
  y = depth with the wall at max y, z = up, from 0."""
  import base64
  g = json.load(open(os.path.join(src, mid + '.m2.json'), encoding='utf-8'))
  bufs = [base64.b64decode(b['uri'].split(',', 1)[1]) for b in g['buffers']]
  comp = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}; k = {'SCALAR': 1, 'VEC3': 3}
  def acc(i):
    a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]; dt = np.dtype('<' + comp[a['componentType']]); n = k[a['type']]
    st = bv.get('byteStride', dt.itemsize * n); off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    raw = np.frombuffer(bufs[bv['buffer']], np.uint8, count=st * (a['count'] - 1) + dt.itemsize * n, offset=off)
    out = np.lib.stride_tricks.as_strided(np.frombuffer(raw.tobytes(), dt), shape=(a['count'], n), strides=(st, dt.itemsize)).astype(np.float64)
    if a.get('normalized'): out /= {'i1': 127, 'u1': 255, 'i2': 32767, 'u2': 65535}[comp[a['componentType']]]
    return out
  nd_ = g['nodes'][0]; pr = g['meshes'][nd_['mesh']]['primitives'][0]
  p = acc(pr['attributes']['POSITION']) * np.array(nd_.get('scale', [1, 1, 1])) + np.array(nd_.get('translation', [0, 0, 0]))
  t = acc(pr['indices']).astype(np.int64).reshape(-1, 3)
  P = np.column_stack([p[:, 0], -p[:, 2], p[:, 1]]) / 0.0254
  P, t = ds.weld(P, t); P = P - P[np.unique(t)].min(0)
  return P, t


def _shells(t):
  """Split triangles into closed pieces: faces joined only across edges that exactly two faces share (two Blender
  boxes touching along an edge stay two pieces)."""
  from scipy.sparse import coo_matrix
  from scipy.sparse.csgraph import connected_components
  e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1); f = np.tile(np.arange(len(t)), 3)
  _, inv, cnt = np.unique(e, axis=0, return_inverse=True, return_counts=True); inv = inv.reshape(-1)
  o = np.argsort(inv, kind='stable'); sf = f[o]; start = np.r_[0, np.cumsum(cnt)[:-1]]; two = np.where(cnt == 2)[0]
  g = coo_matrix((np.ones(len(two)), (sf[start[two]], sf[start[two] + 1])), shape=(len(t), len(t)))
  k, lab = connected_components(g, directed=False)
  return [t[lab == c] for c in range(k)]


def _solid(P, T):
  import manifold3d as mf
  try:
    m = mf.Manifold(mf.Mesh(vert_properties=P.astype(np.float32), tri_verts=T.astype(np.uint32)))
    return m if str(m.status()) == 'No error' and not m.is_empty() else None
  except Exception:
    return None


def build_join(P, t):
  import manifold3d as mf, pymeshlab
  parts, lost = [], 0
  for T in _shells(t):
    m = _solid(P, T)
    if m is None:   # a piece with an open end: cap it
      ms = pymeshlab.MeshSet(); ms.add_mesh(pymeshlab.Mesh(P, T.astype(np.int32))); ms.meshing_remove_unreferenced_vertices()
      ms.meshing_close_holes(maxholesize=100); c = ms.current_mesh()
      m = _solid(c.vertex_matrix(), c.face_matrix().astype(np.int64))
    if m is None or m.volume() < 1e-3: lost += 1; continue   # flat leftovers (doubled faces, open strips): no volume
    parts.append(m)
  sol = mf.Manifold.batch_boolean(parts, mf.OpType.Add)
  D = P[np.unique(t)][:, 1].max()
  sol = sol.transform(np.array([[1, 0, 0, 0], [0, -1, 0, D], [0, 0, 1, 0]], float))   # to y = out from the wall
  return sol, lost


def depth_map(P, t):
  """How far out from the wall the front is at each RES square, made left/right even."""
  from scipy import ndimage as nd
  W, D, H = P.max(0); tri = P[t]; ar = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1) / 2
  rng = np.random.default_rng(0); n = 4000000; k = rng.choice(len(t), n, p=ar / ar.sum()); u = rng.random((n, 2))
  m = u.sum(1) > 1; u[m] = 1 - u[m]
  pts = tri[k, 0] + u[:, :1] * (tri[k, 1] - tri[k, 0]) + u[:, 1:] * (tri[k, 2] - tri[k, 0])
  nx, nz = int(round(W / RES)), int(round(H / RES)); d = np.zeros((nz, nx))
  np.maximum.at(d, (np.clip((pts[:, 2] / RES).astype(int), 0, nz - 1), np.clip((pts[:, 0] / RES).astype(int), 0, nx - 1)), D - pts[:, 1])
  d = nd.grey_closing(d, size=(3, 3))
  return (d + d[:, ::-1]) / 2, (W, D, H)


def build_relief(d, W, D, H, zc, minarea=20.0, sep=0.3, most=4, it=4, tol=0.4):
  import manifold3d as mf
  from scipy import ndimage as nd
  from skimage import measure
  c0 = int(zc / RES); low = d.copy(); low[c0:] = 0; up = c0 + 3   # the slabs run 3/8" up into the crown so they join it
  # the main depths below the crown: the most common ones, each over minarea sq in, at least sep apart
  v = np.round(low[low > 0.3] * 16) / 16; u, c = np.unique(v, return_counts=True); lv = []
  for val, a in sorted(zip(u, c * RES * RES), key=lambda x: -x[1]):
    if a < minarea: break
    if all(abs(val - o) > sep for o in lv) and len(lv) < most: lv.append(float(val))
  lv.sort(); parts = []
  for j, L in enumerate(lv):
    m = nd.binary_fill_holes(nd.binary_opening(low > 0.5, iterations=2)) if j == 0 else low >= L - 0.12   # no holes through
    pd = it + 2; m = np.pad(m, pd, mode='edge'); m = nd.binary_closing(m, iterations=it); m = nd.binary_opening(m, iterations=it)
    m = m[pd:-pd, pd:-pd]; m[c0:up] = m[c0 - 1]; m[up:] = False; m = m | m[:, ::-1]
    for cn in measure.find_contours(np.pad(m, 1).astype(float), 0.5):
      cn = measure.approximate_polygon(cn, tolerance=tol / RES)
      pts = []
      for z, x in cn[:-1]:
        x, z = round((x - 1) * RES * 8) / 8, round((z - 1) * RES * 8) / 8
        pts.append((0.0 if x < 0.3 else (W if x > W - 0.3 else x), 0.0 if z < 0.3 else z))
      if len(pts) < 3: continue
      cs = mf.CrossSection([pts])
      if cs.area() >= 0.5: parts.append(cs.extrude(L).transform(XZ))
  # crown + shelf: front profile from the middle, never shrinking going up; the ends from how far the top reaches out
  nz, nx = d.shape; mid = np.median(d[:, nx // 2 - 8:nx // 2 + 8], axis=1)
  zs, ps, xs = [], [], []
  for k in range(c0, nz):
    zs.append(k * RES); ps.append(mid[k]); idx = np.where(d[k] > 0.5)[0]; xs.append(idx[0] * RES if len(idx) else W / 2)
  zs.append(H); ps.append(ps[-1]); xs.append(xs[-1])
  zs = np.array(zs); ps = np.round(np.maximum.accumulate(ps) * 16) / 16; xs = np.round(np.minimum.accumulate(xs) * 16) / 16
  ps[-2:] = D
  pr = [(0.0, zs[0])] + [(float(p), float(z)) for p, z in zip(ps, zs)] + [(0.0, zs[-1])]
  pr = [pr[0]] + [q for i, q in enumerate(pr[1:-1], 1) if not (abs(q[0] - pr[i - 1][0]) < 1e-9 and abs(q[0] - pr[i + 1][0]) < 1e-9)] + [pr[-1]]
  prof = mf.CrossSection([pr]).extrude(W).transform(np.array([[0, 0, 1, 0], [1, 0, 0, 0], [0, 1, 0, 0]], float))
  endp = [(float(x), float(z)) for x, z in zip(xs, zs)]
  ends = mf.CrossSection([endp[::-1] + [(W - x, z) for x, z in endp]]).extrude(D).transform(XZ)
  parts.append(prof ^ ends)
  return mf.Manifold.batch_boolean(parts, mf.OpType.Add), lv


def build_frame(m):
  import manifold3d as mf
  W, D, H = m['w'], m['d'], m['h']; ow, oh = m['open']; ox = (W - ow) / 2
  sw, st, sd = m['strip']
  body = mf.Manifold.cube([W, D, H])
  if m.get('bevel'):   # cut the bevel: a pocket from the inner edge (at `low`) widening to the border (at the face)
    (bw, bt), (bs, btop) = m['border'], m['bevel']
    lo = [(x, m['low'], z) for x in (bw + bs, W - bw - bs) for z in (-1.0, H - bt - btop)]
    hi = [(x, y, z) for x in (bw, W - bw) for y in (D, D + 1) for z in (-1.0, H - bt)]
    body = body - mf.Manifold.hull_points(lo + hi)
  body = body - mf.Manifold.cube([ow + 2 * sw, D + 1, oh + st + 1]).translate([ox - sw, sd, -1])   # the strip round the opening
  body = body - mf.Manifold.cube([ow, D + 2, oh + 1]).translate([ox, -1, -1])                   # the opening
  body = body ^ mf.Manifold.cube([W, D, H])
  return body


def entry(mid, sup):
  """decor.json entry from the website's supplier list, as tools/decor-models.py writes it."""
  it = sup.get(mid, {}); opts = it.get('opts') or []; n = len(opts); v = []
  for x in it.get('v', []):
    pick = [opts[k][1][x[k]] if isinstance(x[k], int) and x[k] < len(opts[k][1]) else str(x[k]) for k in range(n)]
    size = next((pick[k] for k in range(n) if re.search(r'size|dimension', opts[k][0], re.I)), '')
    v.append([', '.join(pick), x[n] if len(x) > n else 0, x[n + 1] if len(x) > n + 1 else '', x[n + 2] if len(x) > n + 2 else None, size])
  return {k: val for k, val in {'id': mid, 'name': it.get('name') or mid, 'cat': 'Mantels', 'src': 'Mantels Direct',
    'sku': it.get('sku') or '', 'url': it.get('url') or '', 'size': it.get('size') or '', 'v': v,
    'mat': it.get('material') or '', 'fins': it.get('finishes') or []}.items() if val not in ('', [], None)}


def load_sup():
  f = os.path.join(HERE, '..', '..', 'website-controller', 'site', 'netlify', 'private', 'supplier-items.mjs')
  def rd(f):
    t = open(f, encoding='utf-8').read(); return json.loads(t[t.index('export default') + len('export default'):].strip().rstrip(';'))
  items = {x['id']: x for x in rd(f)['items']}
  cf = os.path.join(os.path.dirname(f), 'owner-costs.mjs'); costs = rd(cf).get('supplierCosts', {}) if os.path.exists(cf) else {}
  for x in items.values():   # dealer cost as the 4th variant field, as decor-models.py does
    n = len(x.get('opts') or [])
    for v in x.get('v', []):
      c = costs.get(x['id'], {}).get(str(v[n + 1]) if len(v) > n + 1 else '')
      if c is not None and len(v) == n + 2: v.append(c)
  return items


def size_of(it):
  """Mantels Direct width x shelf depth from the listing ('71.5" W x 8.25" D')."""
  m = re.match(r'\s*([\d.]+)"\s*W\s*x\s*([\d.]+)"\s*D', it.get('size') or '')
  return (float(m.group(1)), float(m.group(2))) if m else None


def main():
  args = sys.argv[1:]; src = None
  if '--src' in args: i = args.index('--src'); src = args[i + 1]; del args[i:i + 2]
  only = args
  lib = json.load(open(os.path.join(DIR, 'decor.json'), encoding='utf-8'))
  by = {x['id']: x for x in lib['items']}; sup = load_sup()
  todo = [(k, 'joinery') for k in MANTELS] + [(k, 'frame') for k in FRAMES]
  if src: todo += [(k, 'join') for k in JOIN] + [(k, 'relief') for k in RELIEF]
  hdr0 = {'name': '', 'mats': [{'c': '#c8a77e', 'o': 1}]}
  for mid, how in todo:
    if only and mid not in only: continue
    note = ''
    try:
      if how == 'joinery':
        m = MANTELS[mid]; P, T = build(m); P, T = ds.weld(P, T); W, D, H = m['w'], m['d'], m['h']
        note = 'Built as exact joinery (legs, frieze, cove crown, shelf) at the Mantels Direct size; height from the product specs'
      elif how == 'frame':
        m = FRAMES[mid]; W, D, H = m['w'], m['d'], m['h']; P, T = _mesh(build_frame(m), D)
        note = 'Built as an exact frame (bevel and step round the opening) at the Mantels Direct size; height from the product specs'
      else:
        P0, t0 = load_page(src, mid); W, D, H = P0[np.unique(t0)].max(0)
        wd = size_of(sup.get(mid, {}))
        if how == 'join':
          sol, lost = build_join(P0, t0)
          note = 'Built in Blender from real pieces, joined into one solid'
        else:
          d, _ = depth_map(P0, t0); sol, lv = build_relief(d, W, D, H, RELIEF[mid])
          note = 'Traced from the front of its picture model as flat faces and straight edges (main depths ' + \
                 ', '.join(f'{x:g}' for x in lv) + '"), crown and shelf one profile mitred round the ends; fine flutes and carving left off'
        P, T = _mesh(sol, D)
        if wd: W, D = wd   # exactly the Mantels Direct width and shelf depth (height is the specs' height the page model has)
    except Exception as e:
      print(json.dumps({'id': mid, 'error': str(e)})); continue
    P = P - P.min(0); s = P.max(0)
    P = P * (np.array([W, D, H]) / s)                # exact supplier box (moves edges by < 1/16")
    rep = ds.edge_report(T); size = P.max(0) - P.min(0)
    ok = rep == (0, 0, 1) and len(T) <= ds.TRIS
    print(json.dumps({'id': mid, 'how': how, 'edges': rep, 'tris': int(len(T)), 'size': [round(float(v), 3) for v in size],
                      'stretch': [round(float(v), 4) for v in np.array([W, D, H]) / s], 'ok': bool(ok)}))
    if not ok: continue
    f = os.path.join(DIR, mid + '.cdb'); hdr = ds.read_cdb(f)[2] if os.path.exists(f) else dict(hdr0, name=sup.get(mid, {}).get('name', mid))
    open(f, 'wb').write(ds.pack(P, T, hdr))
    x = by.get(mid)
    if x is None:
      x = entry(mid, sup); lib['items'].append(x); by[mid] = x
    x.update(w=round(float(W), 3), d=round(float(D), 3), h=round(float(H), 3), tris=int(len(T)), solid=True, built=True, note=note)
    x['flags'] = [k for k in x.get('flags', []) if k not in ('filled', 'check it')]
    if not x['flags']: x.pop('flags')
  lib['items'].sort(key=lambda x: (x['cat'], x.get('src', ''), x['name'].lower())); lib['count'] = len(lib['items'])
  json.dump(lib, open(os.path.join(DIR, 'decor.json'), 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)


if __name__ == '__main__':
  main()
