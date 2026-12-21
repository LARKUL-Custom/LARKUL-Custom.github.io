#!/usr/bin/env python3
"""Hardware Resources appliques and onlays as closed solids (CD 0.64.547).

Ayden 2026-12-17: appliques next, "start with hardware resource", "the model generation rules" first (placement later),
same finish rules as corbels, price = supplier cost + markup + placement fee, and "they always stay supplier size".

An applique is a carving glued flat on a door or panel: seen from the front, every spot of it is some height off the
back, nothing hangs over. So each is built as exactly that: the shop PC's picture model (TRELLIS.2 at 1536, scaled to the
first listed size with a flat back, shape only) is only used for its front, how far each spot stands off the back on a
fine grid. That grid is cleaned (one piece, no pinholes, no hair-thin bits), lightly smoothed, and made into one closed
solid: the carved front, the flat back, and straight walls round the outline, then thinned to TRIS triangles. No grid of
cubes through the depth (a 1/4" onlay would be four cubes deep), so shallow carving keeps its relief.

One model per design. Every listing gets its own model file at its own size:
  - the design's listing (all its sizes: Cabinet Designer sizes the model to the size picked, decor.js decorSizeFor);
  - the right-hand piece of a left/right pair is the left one mirrored (APL-05/10/11/12-R, ONL-06-R);
  - the pressed rubberwood pieces (PONL/PAPL) are the carved design at the pressed size (5/16" thick).
The list entry (name, item number, link, woods, sizes, prices) comes from the website's supplier list like
tools/decor-models.py does.

Axes as in all decor: x = width, y = depth with the back on the wall at max y, z = up. Inches.
Source models: the shop PC's appliques page (claude.ai artifact Qb6NTq2XNsRvfQdQPpaGLp, applique/<id>.m2.json, glTF y-up
in meters, front toward +z).

Run:  python3 tools/decor-applique.py --src <folder of <id>.m2.json> [ids ...]
"""
import json, os, re, sys, importlib.util
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.join(HERE, '..', 'models', 'decor')
_s = importlib.util.spec_from_file_location('decor_solid', os.path.join(HERE, 'decor-solid.py'))
ds = importlib.util.module_from_spec(_s); _s.loader.exec_module(ds)
_m = importlib.util.spec_from_file_location('decor_mantel', os.path.join(HERE, 'decor-mantel.py'))
dm = importlib.util.module_from_spec(_m); _m.loader.exec_module(dm)

CAT = 'Appliques and onlays'
CELLS = 160000          # grid squares over the front (finer for small pieces, never coarser than 1/16")
# The designs the shop PC modelled (one per carved design; the left one of a pair).
DESIGNS = ['hr-onl-01', 'hr-onl-02', 'hr-onl-04', 'hr-onl-06-l', 'hr-onl-07-20', 'hr-onl-08', 'hr-onl-09', 'hr-onl-10',
           'hr-apl-02-20', 'hr-apl-04-20', 'hr-apl-05-l', 'hr-apl-06', 'hr-apl-07', 'hr-apl-08', 'hr-apl-09', 'hr-apl-10-l',
           'hr-apl-11-l', 'hr-apl-12-l', 'hr-apl-13', 'hr-apl14', 'hr-ap001']
# Right-hand pieces: the left design mirrored.
MIRROR = {'hr-onl-06-r': 'hr-onl-06-l', 'hr-apl-05-r': 'hr-apl-05-l', 'hr-apl-10-r': 'hr-apl-10-l',
          'hr-apl-11-r': 'hr-apl-11-l', 'hr-apl-12-r': 'hr-apl-12-l'}
# Pressed rubberwood: (carved design, mirrored?)
PRESSED = {'hr-ponl-02-20': ('hr-onl-02', False), 'hr-ponl-04-20': ('hr-onl-04', False), 'hr-ponl-08-20': ('hr-onl-08', False),
           'hr-papl-05-lrw': ('hr-apl-05-l', False), 'hr-papl-05-rrw': ('hr-apl-05-l', True), 'hr-papl-06': ('hr-apl-06', False),
           'hr-papl-07': ('hr-apl-07', False), 'hr-papl-08': ('hr-apl-08', False), 'hr-papl-09': ('hr-apl-09', False),
           'hr-papl-10-lrw': ('hr-apl-10-l', False), 'hr-papl-10-rrw': ('hr-apl-10-l', True),
           'hr-papl-11-lrw': ('hr-apl-11-l', False), 'hr-papl-11-rrw': ('hr-apl-11-l', True),
           'hr-papl-12-lrw': ('hr-apl-12-l', False), 'hr-papl-12-rrw': ('hr-apl-12-l', True), 'hr-papl-13': ('hr-apl-13', False),
           'hr-papl-14': ('hr-apl14', False)}
# What the shop PC said needs a better model (kept, flagged on the part until it is redone).
CHECK = {'wr-crv6087': 'scrolls simpler than the real carving', 'wr-crv6089': 'scrolls simpler than the real carving',
         'wr-crv5166': 'soft: the carving is faint (a turned rosette; hand-build offered)', 'wr-crv5164': 'the CRV5160 lattice model at this size (same design)',
         'hr-apl-04-20': 'remade from a sharper photo; finest lines still a little soft', 'hr-ap001': 'rail and length right, centre carving soft',
         'hr-apl-11-l': 'the picture model came out right-handed both tries; mirrored to match the left-hand photo'}


# 0.64.560: White River's carved corners for the picture-frame sets (Ayden 2026-12-18 "white river will have it", then
# "White River only"). The shop PC modelled each as the top-left piece. Plume corners are symmetric (one model, the program
# mirrors it for the other corners); the handed ones are the left piece (-l), the right (-r) is it mirrored.
# White River sells them by the card: SUPPLIER id + pieces per card, so each piece is priced as its share of the card.
WR_DESIGNS = ['wr-crv5073', 'wr-crv5074', 'wr-crv5075', 'wr-crv5079-l', 'wr-crv6082-l', 'wr-crv6084-l', 'wr-crv6116-l']
WR_MIRROR = {'wr-crv5079-r': 'wr-crv5079-l', 'wr-crv6082-r': 'wr-crv6082-l', 'wr-crv6084-r': 'wr-crv6084-l', 'wr-crv6116-r': 'wr-crv6116-l'}
WR_PACK = {'wr-crv5073': 1, 'wr-crv5074': 1, 'wr-crv5075': 2, 'wr-crv5079': 4, 'wr-crv6082': 2, 'wr-crv6084': 2, 'wr-crv6116': 2}
WR_TRADE = 0.62   # White River trade price: 38% off list (owner-costs supplierPricing)
# 0.64.571 White River centre pieces (rosettes, centres, medallions, cartouches) for the picture-frame sets: AI models made on the
# shop PC at White River's sizes. tools/wr-centres.json holds what White River's own pages say (size as w across, h up the
# panel, d off it; pieces per card; price per card per wood): the website's supplier list lacks some, and some of its sizes are
# missing or have H and D swapped. Only wood: resin and composition (plaster) pieces are left out (we sell wood decor).
WR_INFO = {x['id']: x for x in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'wr-centres.json'), encoding='utf-8'))['rows']}
WR_CENTRES = [i for i, x in WR_INFO.items() if x['material'] == 'Wood']
WR_PACK.update({i: x['pack'] for i, x in WR_INFO.items()})
DESIGNS = DESIGNS + WR_DESIGNS + WR_CENTRES
MIRROR = {**MIRROR, **WR_MIRROR}


def sup_id(mid):
  return re.sub(r'-(l|r)$', '', mid) if mid.startswith('wr-') else mid


def wr_entry(mid, sup):
  """A White River corner as one piece: Left/Right name, list and trade cost per piece (the card split)."""
  sid = sup_id(mid); x = dm.entry(sid, sup); x['id'] = mid; n = WR_PACK.get(sid, 1)
  nm = re.sub(r'\s*\((sold|comes)[^)]*\)', '', x.get('name', mid), flags=re.I).strip()
  nm = re.sub(r'Corners$', 'Corner', nm)
  hand = {'l': 'Left ', 'r': 'Right '}.get(mid[-1], '') if mid != sid else ''
  x['name'] = hand + nm
  for v in x.get('v', []):
    lst = float(v[1] or 0); cost = v[3] if v[3] is not None else lst * WR_TRADE
    v[1] = round(lst / n, 2); v[3] = round(cost / n, 2)
  if n > 1: x['pack'] = n
  return x


def wr_title(r):
  """White River's page title less its size and card notes: 'Medium Petal Rosette'."""
  t = re.sub(r'\s+Pair$', '', re.split(r',\s*[\d(]|\s*\(', r['title'])[0].strip())   # a pair is sold as two pieces
  if r['id'].endswith('r') and r['sku'].upper().endswith('R'): t = re.sub(r'\bLeft\b', 'Right', t)
  return t


def wr_sup(sup):
  """White River's own page data over the website list for the centre pieces: its name, and its sizes and prices where the
  website has none (the website's list price and dealer cost win where it has the piece)."""
  for mid in WR_CENTRES:
    r = WR_INFO[mid]; it = sup.get(mid)
    if not it or not it.get('v'):
      it = {'id': mid, 'sku': r['sku'], 'url': r['url'], 'opts': [['Wood', [p[0] for p in r['prices']]]],
            'v': [[k, p[1], p[2]] for k, p in enumerate(r['prices'])], 'material': r['prices'][0][0]}
      sup[mid] = it
    it['name'] = wr_title(r); it['size'] = f'{r["w"]}" W x {r["d"]}" D x {r["h"]}" H'


def corner_meta(P, T):
  """0.64.561 (Ayden 2026-12-18 "they look kinda odd, figure out why"): where a corner piece's arms end, so the panel moulding
  runs into them. Seen from the front on a 1/16" grid: fit = the top corner it fits as made ('tl' or 'tr': HR's APL-12-L is a
  top-RIGHT piece, its -R twin the top-left one); then, for the piece turned to fit top left, vx = the middle of its down arm's
  end across the piece (share of its width), vw its width; hz = the middle of its side arm's end down from the top (share of
  its height), hw its height."""
  from scipy import ndimage as nd
  res = 1 / 16; W, H = P[:, 0].max(), P[:, 2].max(); nx, nz = int(W / res) + 1, int(H / res) + 1
  pts = np.r_[P[:, [0, 2]], P[T].mean(1)[:, [0, 2]]]; M = np.zeros((nz, nx), bool)
  M[np.clip((pts[:, 1] / res).astype(int), 0, nz - 1), np.clip((pts[:, 0] / res).astype(int), 0, nx - 1)] = True
  M = nd.binary_closing(M, iterations=1); b = max(1, int(0.25 / res))
  # its down arm hangs on the left for a top-left piece, on the right for a top-right one (seen from the front)
  low = np.where(M[:b].any(0))[0]; fit = 'tr' if len(low) and (low.min() + low.max() + 1) / 2 * res > W / 2 else 'tl'
  if fit == 'tr': M = M[:, ::-1]
  bot = np.where(M[:b].any(0))[0]; side = np.where(M[:, -b:].any(1))[0]
  if not len(bot) or not len(side): return None
  vx0, vx1 = bot.min() * res, (bot.max() + 1) * res; hz0, hz1 = H - (side.max() + 1) * res, H - side.min() * res
  r4 = lambda v: round(float(v), 4)
  return {'fit': fit, 'vx': r4((vx0 + vx1) / 2 / W), 'vw': r4((vx1 - vx0) / W), 'hz': r4((hz0 + hz1) / 2 / H), 'hw': r4((hz1 - hz0) / H)}


def load_cdb(f):
  import struct
  b = open(f, 'rb').read(); n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); m = h['mats'][0]
  q = np.frombuffer(b, '<u2', count=m['n'] * 3, offset=m['p']).reshape(-1, 3).astype(float) / 65535
  bx = np.array(h['box']); P = bx[:3] + q * (bx[3:] - bx[:3])
  T = np.frombuffer(b, '<u4' if m['i32'] else '<u2', count=m['ni'], offset=m['i']).reshape(-1, 3).astype(np.int64)
  return P, T


def meta_only():
  """--meta: the corner arms of every corner piece already packed (no rebuild)."""
  lib = json.load(open(os.path.join(DIR, 'decor.json'), encoding='utf-8'))
  for x in lib['items']:
    if x.get('cat') != CAT or not re.search(r'corner', x.get('name', ''), re.I): continue
    f = os.path.join(DIR, x['id'] + '.cdb')
    if not os.path.exists(f): continue
    x['corner'] = corner_meta(*load_cdb(f)); print(x['id'], x['corner'])
  json.dump(lib, open(os.path.join(DIR, 'decor.json'), 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)


DEEPEN = 0.8   # how much deeper the hollows are cut than the picture model has them


def frac(t):
  """'10-3/8"' / '3/4"' / '20"' -> inches."""
  t = t.strip().rstrip('"').strip(); m = re.match(r'^(\d+)-(\d+)/(\d+)$', t)
  if m: return int(m.group(1)) + int(m.group(2)) / int(m.group(3))
  m = re.match(r'^(\d+)/(\d+)$', t)
  if m: return int(m.group(1)) / int(m.group(2))
  return float(t)


def size3(s):
  m = re.match(r'\s*([\d\-/.]+)"\s*W\s*x\s*([\d\-/.]+)"\s*D\s*x\s*([\d\-/.]+)"\s*H', s or '')
  return (frac(m.group(1)), frac(m.group(2)), frac(m.group(3))) if m else None


def first_size(it):
  for k, (name, vals) in enumerate(it.get('opts') or []):
    if re.search(r'size', name, re.I) and vals: return size3(vals[0])
  return size3(it.get('size'))


def relief(P, t):
  """Front height off the back on a grid -> one closed solid (points, triangles), back at max y."""
  from scipy import ndimage as nd
  W, D, H = P.max(0); res = max(np.sqrt(W * H / CELLS), 0.004); res = min(res, 1 / 16)
  nx, nz = int(np.ceil(W / res)), int(np.ceil(H / res)); rx, rz = W / nx, H / nz
  # only faces that look out to the front: the picture models carry stray inward faces (a cap left inside, the far side of
  # a fold) that would read as a flat front
  tri = P[t]; cr = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); ar = np.linalg.norm(cr, axis=1) / 2
  ar = np.where(cr[:, 1] < -0.05 * np.linalg.norm(cr, axis=1), ar, 0)
  rng = np.random.default_rng(0); n = max(3000000, nx * nz * 12); k = rng.choice(len(t), n, p=ar / ar.sum()); u = rng.random((n, 2))
  m = u.sum(1) > 1; u[m] = 1 - u[m]
  pts = tri[k, 0] + u[:, :1] * (tri[k, 1] - tri[k, 0]) + u[:, 1:] * (tri[k, 2] - tri[k, 0])
  d = np.zeros((nz, nx))
  np.maximum.at(d, (np.clip((pts[:, 2] / rz).astype(int), 0, nz - 1), np.clip((pts[:, 0] / rx).astype(int), 0, nx - 1)), D - pts[:, 1])
  d = nd.grey_closing(d, size=(3, 3))
  # the outline: where it stands off the back, one piece, no pinholes, nothing a cell or two wide
  mask = d > min(0.02, 0.08 * D)
  mask = nd.binary_closing(np.pad(mask, 2), iterations=1)[2:-2, 2:-2]; mask = nd.binary_opening(mask, iterations=1)
  holes = nd.binary_fill_holes(mask) & ~mask; lab, nh = nd.label(holes)
  if nh:
    sz = nd.sum(holes, lab, range(1, nh + 1)); small = np.isin(lab, 1 + np.where(sz * rx * rz < 0.01)[0]); mask |= small
  lab, nl = nd.label(mask)
  if nl > 1: mask = lab == (1 + int(np.argmax(nd.sum(mask, lab, range(1, nl + 1)))))
  mask = _well_composed(mask)
  # the carved front, lightly smoothed, never thinner than 1/32" at the edge
  sg = max(1.0, 0.025 / rx)   # about 1/40\" of smoothing: takes off the picture model's grain, keeps the carving
  w = nd.gaussian_filter(mask.astype(float), sg); dd = nd.gaussian_filter(np.where(mask, d, 0), sg) / np.maximum(w, 1e-6)
  # the depth: picture models squeeze the carving into the top third of the thickness (Ayden 2026-12-18 "they just dont
  # have enough depth"). The carving is stretched to run from a thin ground (30% of the thickness) up to the full face,
  # then the hollows between leaves and scrolls are cut deeper (heights pushed away from their 1/4\" neighbourhood).
  hv = dd[mask]; lo, hi = np.percentile(hv, 2), np.percentile(hv, 99.5); g = 0.3 * D
  if hi - lo > 1e-6:
    dd = np.where(mask, g + np.clip((dd - lo) / (hi - lo), 0, 1) * (D - g), 0)
    sl = max(1.0, 0.25 / rx); wl = nd.gaussian_filter(mask.astype(float), sl)
    near = nd.gaussian_filter(dd, sl) / np.maximum(wl, 1e-6)
    fine = nd.gaussian_filter(dd, 1.5) / np.maximum(nd.gaussian_filter(mask.astype(float), 1.5), 1e-6)  # no grain pushed up
    dd = np.where(mask, np.clip(dd + DEEPEN * (fine - near), 0.6 * g, D), 0)
  # carved edges rounded over, not cut square: the height eases down over the last ~1/16" to the outline
  dist = nd.distance_transform_edt(mask) * rx; r = min(1 / 16, 0.4 * D)
  ease = np.clip(dist / r, 0, 1); ease = 0.45 + 0.55 * np.sqrt(ease * (2 - ease))
  dd = np.where(mask, np.clip(dd * ease, min(1 / 32, 0.3 * D), D), 0)
  return _mesh(mask, dd, rx, rz, D)


def _well_composed(m):
  """No two cells touching only at a corner (that corner would be shared by four walls)."""
  for _ in range(20):
    a, b, c, e = m[:-1, :-1], m[:-1, 1:], m[1:, :-1], m[1:, 1:]
    bad = (a & e & ~b & ~c) | (b & c & ~a & ~e)
    if not bad.any(): return m
    zz, xx = np.where(bad); m = m.copy(); m[zz, xx] = True; m[zz, xx + 1] = True; m[zz + 1, xx] = True; m[zz + 1, xx + 1] = True
  return m


def _mesh(mask, d, rx, rz, D):
  nz, nx = mask.shape
  # corner heights: mean of the inside cells round each corner
  pad = np.pad(np.where(mask, d, 0), 1); pm = np.pad(mask, 1).astype(float)
  s = pad[:-1, :-1] + pad[:-1, 1:] + pad[1:, :-1] + pad[1:, 1:]; c = pm[:-1, :-1] + pm[:-1, 1:] + pm[1:, :-1] + pm[1:, 1:]
  hc = s / np.maximum(c, 1)                                     # (nz+1, nx+1)
  used = c > 0; idx = -np.ones(used.shape, np.int64); nv = int(used.sum()); idx[used] = np.arange(nv)
  zz, xx = np.where(used)
  front = np.column_stack([xx * rx, D - hc[zz, xx], zz * rz]); back = np.column_stack([xx * rx, np.full(nv, D), zz * rz])
  P = np.vstack([front, back]); T = []
  cz, cx = np.where(mask)
  a, b, cc, e = idx[cz, cx], idx[cz, cx + 1], idx[cz + 1, cx], idx[cz + 1, cx + 1]
  # all faces wound outward: the front faces -y, the back +y, the walls out from the outline
  T += [np.column_stack([a, b, e]), np.column_stack([a, e, cc])]
  T += [np.column_stack([a + nv, e + nv, b + nv]), np.column_stack([a + nv, cc + nv, e + nv])]
  mp = np.pad(mask, 1)
  for dz, dx in ((0, -1), (0, 1), (-1, 0), (1, 0)):
    out = ~mp[1 + cz + dz, 1 + cx + dx]; z0, x0 = cz[out], cx[out]
    if dx == -1: p, q = idx[z0, x0], idx[z0 + 1, x0]            # left wall, bottom->top
    elif dx == 1: p, q = idx[z0 + 1, x0 + 1], idx[z0, x0 + 1]   # right wall, top->bottom
    elif dz == -1: p, q = idx[z0, x0 + 1], idx[z0, x0]          # bottom wall, right->left
    else: p, q = idx[z0 + 1, x0], idx[z0 + 1, x0 + 1]           # top wall, left->right
    T += [np.column_stack([p, q, q + nv]), np.column_stack([p, q + nv, p + nv])]
  T = np.vstack(T)
  # the outline drawn smooth instead of in grid steps: the corners round it (front and back alike) slide along it,
  # Taubin steps (shrink, then grow back) so it keeps its size
  F = T[:2 * len(cz)]; e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])        # edges of the front faces
  e = np.sort(e, 1); u, c = np.unique(e, axis=0, return_counts=True); b = u[c == 1]           # front edges on the outline
  if len(b):
    nb = np.zeros(nv); acc = np.zeros((nv, 2))
    xz = P[:nv][:, [0, 2]].copy()
    on = np.zeros(nv, bool); on[b.ravel()] = True
    for k in range(40):
      lam = 0.5 if k % 2 == 0 else -0.53
      acc[:] = 0; nb[:] = 0
      np.add.at(acc, b[:, 0], xz[b[:, 1]]); np.add.at(acc, b[:, 1], xz[b[:, 0]]); np.add.at(nb, b[:, 0], 1); np.add.at(nb, b[:, 1], 1)
      m = on & (nb > 0); xz[m] += lam * (acc[m] / nb[m, None] - xz[m])
    P[:nv, 0], P[:nv, 2] = xz[:, 0], xz[:, 1]; P[nv:, 0], P[nv:, 2] = xz[:, 0], xz[:, 1]
  return P, T


def thin(P, T, keep):
  """Fewer triangles, still closed: quadric edge collapse keeping topology, flat back kept flat (no smoothing)."""
  D = P[:, 1].max(); ms = ds.mlab(P, T)
  ms.meshing_decimation_quadric_edge_collapse(targetfacenum=int(keep * 0.97), preservetopology=True, preserveboundary=True,
    preservenormal=True, planarquadric=True, qualitythr=0.5, optimalplacement=False)
  ms.meshing_remove_unreferenced_vertices(); P, T = ds.mesh_of(ms)
  P[P[:, 1] > D - 1e-4, 1] = D
  return P, T


def orient(P, T):
  """Outward faces (positive volume)."""
  v = np.einsum('ij,ij->i', P[T[:, 0]], np.cross(P[T[:, 1]], P[T[:, 2]])).sum() / 6
  return T if v > 0 else T[:, ::-1].copy()


def place(P, T, size, mirror=False):
  P = P - P.min(0); s = P.max(0); P = P * (np.array(size) / s)
  if mirror: P[:, 0] = size[0] - P[:, 0]; T = T[:, ::-1].copy()
  return P, T


def main():
  args = sys.argv[1:]; src = None
  if '--meta' in args: return meta_only()
  if '--src' in args: i = args.index('--src'); src = args[i + 1]; del args[i:i + 2]
  if not src: sys.exit(__doc__)
  only = args
  lib = json.load(open(os.path.join(DIR, 'decor.json'), encoding='utf-8'))
  by = {x['id']: x for x in lib['items']}; sup = dm.load_sup()
  wr_sup(sup)
  hdr0 = {'name': '', 'mats': [{'c': '#c8a77e', 'o': 1}]}
  built = {}
  need = set(DESIGNS) | set(MIRROR.values()) | {v[0] for v in PRESSED.values()}
  for mid in DESIGNS:
    if only and mid not in only and not any(o in MIRROR and MIRROR[o] == mid or o in PRESSED and PRESSED[o][0] == mid for o in only): continue
    if mid in WR_INFO and not os.path.exists(os.path.join(src, mid + '.m2.json')): print(json.dumps({'id': mid, 'error': 'no model yet'})); continue
    P0, t0 = dm.load_page(src, mid)
    P, T = relief(P0, t0); P, T = ds.weld(P, T); T = orient(P, T)
    if len(T) > ds.TRIS: P, T = thin(P, T, ds.TRIS); T = orient(P, T)
    built[mid] = (P, T)
  todo = [(m, m, False) for m in DESIGNS] + [(r, l, True) for r, l in MIRROR.items()] + [(p, c, mr) for p, (c, mr) in PRESSED.items()]
  for mid, base, mirror in todo:
    if only and mid not in only: continue
    if base not in built: continue
    it = sup.get(sup_id(mid), {}); size = first_size(it)
    if mid in WR_INFO: r = WR_INFO[mid]; size = (r['w'], r['d'], r['h'])
    if not size: print(json.dumps({'id': mid, 'error': 'no size on the supplier list'})); continue
    P, T = place(*built[base], size, mirror)
    rep = ds.edge_report(T)
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); flip = int((np.unique(e, axis=0, return_counts=True)[1] > 1).sum())
    ok = rep == (0, 0, 1) and not flip and len(T) <= ds.TRIS
    print(json.dumps({'id': mid, 'from': base, 'mirror': mirror, 'edges': rep, 'flipped': flip, 'tris': int(len(T)), 'size': [round(float(v), 4) for v in size], 'ok': ok}))
    if not ok: continue
    f = os.path.join(DIR, mid + '.cdb'); open(f, 'wb').write(ds.pack(P, T, dict(hdr0, name=it.get('name', mid))))
    wr = mid.startswith('wr-')
    x = wr_entry(mid, sup) if wr else dm.entry(mid, sup); x.update(cat=CAT, src='White River' if wr else 'Hardware Resources')
    x.update(w=round(size[0], 4), d=round(size[1], 4), h=round(size[2], 4), tris=int(len(T)), solid=True)
    note = 'Front traced off the picture model as heights off a flat back, one closed solid'
    if mirror and base != mid and mid not in PRESSED: note += f'; the {base[3:].upper()} piece mirrored'
    if wr and x.get('pack'): note += f'; sold {x["pack"]} per card, priced per piece'
    if mid in PRESSED: note += f'; the carved {base[3:].upper()} design at the pressed size' + (', mirrored' if mirror else '')
    if base in CHECK: note += '. Check: ' + CHECK[base]; x['flags'] = ['check it']
    x['note'] = note
    if re.search(r'corner', x.get('name', ''), re.I): x['corner'] = corner_meta(P, T)
    if mid in by: lib['items'].remove(by[mid])
    lib['items'].append(x); by[mid] = x
  lib['items'].sort(key=lambda x: (x['cat'], x.get('src', ''), x['name'].lower())); lib['count'] = len(lib['items'])
  json.dump(lib, open(os.path.join(DIR, 'decor.json'), 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)


if __name__ == '__main__':
  main()
