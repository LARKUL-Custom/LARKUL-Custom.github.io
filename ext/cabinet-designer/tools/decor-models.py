#!/usr/bin/env python3
"""Decorative parts from the shop's supplier catalog (0.64.381).

Ayden 2026-12-13: "lets start implenting these into the cabinet designer". The corbels, mantels, legs and other
decorative parts on larkul.com were turned into 3D models from their supplier photos (TRELLIS.2 on the shop PC, flat
mounting faces, real size; see the Picture3D README there). This packs them small for Cabinet Designer, the same way
tools/std-models.py packs the appliances, and writes the list Cabinet Designer shows (models/decor/decor.json).

Run:  python3 tools/decor-models.py <folder of <id>.glb + parts.json> [<supplier-items.mjs>]

Each .glb: one mesh, inches, x = width, y = depth with the front toward -y and the flat back at max y, z = up from 0.
parts.json: [{ id, w, h, d, flags: [...], note, name? }]. supplier-items.mjs (extensions/website-controller/site/netlify/private)
gives the name, supplier, item number, link, woods and prices.

Models over TRIS triangles are thinned (fast_simplification, pip) so a room of them stays quick.
Writes models/decor/<id>.cdb (format in tools/std-models.py, one material, no picture) and models/decor/decor.json.
"""
import json, os, re, struct, sys

TRIS = 20000          # most a model keeps
TRIS_FINE = 30000     # parts made at the finer setting (fine carving, beads, flutes)
WOOD = '#c8a77e'      # colour of the model when no finish is on it (library picture)
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'models', 'decor')
SUPPLIERS = {'ri': 'Richelieu', 'hr': 'Hardware Resources', 'md': 'Mantels Direct', 'vcu': 'Vent Covers Unlimited'}
# The website's category -> the folder in Cabinet Designer and how the part is placed (see js/decor.js DECOR_CATS).
CATS = {'corbels': 'Corbels', 'mantels': 'Mantels', 'legs': 'Legs and posts', 'feet': 'Feet', 'appliques': 'Appliques and onlays',
        'capitals': 'Capitals', 'vents': 'Vent covers', 'shelf-supports': 'Shelf supports', 'shelf supports': 'Shelf supports'}

def read_glb(path):
  """Positions (n x 3 floats) and triangles (m x 3 ints) of every triangle mesh in a .glb, in its node's place."""
  import numpy as np
  b = open(path, 'rb').read()
  if b[:4] != b'glTF': raise ValueError('not a .glb')
  jl = struct.unpack_from('<I', b, 12)[0]
  g = json.loads(b[20:20 + jl])
  bin_ = b[20 + jl + 8:] if len(b) > 20 + jl else b''
  comp = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}
  size = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
  def acc(i):
    a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]
    dt = np.dtype('<' + comp[a['componentType']]); n = size[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0); stride = bv.get('byteStride', 0) or dt.itemsize * n
    raw = np.frombuffer(bin_, dtype=np.uint8, count=stride * (a['count'] - 1) + dt.itemsize * n, offset=off)
    rows = np.lib.stride_tricks.as_strided(raw, shape=(a['count'], dt.itemsize * n), strides=(stride, 1))
    v = np.ascontiguousarray(rows).view(dt).reshape(a['count'], n).astype(np.float64)
    if a.get('normalized'):
      v /= {5120: 127, 5121: 255, 5122: 32767, 5123: 65535}.get(a['componentType'], 1)
    return v
  def mat_of(node):
    m = np.eye(4)
    if 'matrix' in node: return np.array(node['matrix']).reshape(4, 4).T
    t, r, s = node.get('translation', [0, 0, 0]), node.get('rotation', [0, 0, 0, 1]), node.get('scale', [1, 1, 1])
    x, y, z, w = r
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    m[:3, :3] = R * np.array(s); m[:3, 3] = t
    return m
  P, T = [], []
  def walk(ni, parent):
    node = g['nodes'][ni]; M = parent @ mat_of(node)
    if 'mesh' in node:
      for pr in g['meshes'][node['mesh']]['primitives']:
        if pr.get('mode', 4) != 4: continue
        p = acc(pr['attributes']['POSITION'])
        p = (np.c_[p, np.ones(len(p))] @ M.T)[:, :3]
        t = acc(pr['indices']).astype(np.int64).reshape(-1, 3) if 'indices' in pr else np.arange(len(p)).reshape(-1, 3)
        T.append(t + sum(len(q) for q in P)); P.append(p)
    for c in node.get('children', []): walk(c, M)
  for ni in g['scenes'][g.get('scene', 0)]['nodes']: walk(ni, np.eye(4))
  if not P: raise ValueError('no mesh')
  return np.vstack(P), np.vstack(T)

def weld(p, t, tol=1e-4):
  import numpy as np
  k = np.round(p / tol).astype(np.int64)
  _, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True)
  t = inv.reshape(-1)[t]
  t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
  return p[first], t

def pack(p, t, name):
  import numpy as np
  x0, y0, z0 = p.min(0); x1, y1, z1 = p.max(0)
  box = [round(float(v), 4) for v in (x0, y0, z0, x1, y1, z1)]
  sc = np.maximum(np.array([x1 - x0, y1 - y0, z1 - z0]), 1e-6)
  q = np.clip(np.round((p - [x0, y0, z0]) / sc * 65535), 0, 65535).astype('<u2')
  i32 = len(p) > 65535
  idx = t.astype('<u4' if i32 else '<u2').reshape(-1)
  hdr = {'name': name, 'box': box, 'mats': [{'c': WOOD, 'o': 1, 'n': int(len(p)), 'ni': int(len(idx)), 'p': 0, 'i': 0, 'i32': i32}]}
  def head():
    h = json.dumps(hdr, separators=(',', ':')).encode()
    return h + b' ' * (-len(h) % 4)
  h = head()
  for _ in range(3):   # offsets depend on the header's own length
    at = 8 + len(h); pb = q.tobytes(); pb += b'\0' * (-len(pb) % 4)
    hdr['mats'][0]['p'] = at; hdr['mats'][0]['i'] = at + len(pb)
    h2 = head()
    if len(h2) == len(h): break
    h = h2
  h = head()
  return b'CDB1' + struct.pack('<I', len(h)) + h + pb + idx.tobytes(), box

def fmt_in(v):
  return round(float(v), 3)

def main():
  if len(sys.argv) < 2: sys.exit(__doc__)
  import numpy as np
  src = sys.argv[1]
  sup = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '..', '..', 'website-controller', 'site', 'netlify', 'private', 'supplier-items.mjs')
  def load_sup(f):   # the website's private supplier list (a .mjs: a comment, 'export default {...};') or a plain .json
    t = open(f, encoding='utf-8').read()
    if f.endswith('.mjs'): t = t[t.index('export default') + len('export default'):].strip().rstrip(';')
    return json.loads(t)
  items = {x['id']: x for x in load_sup(sup)['items']} if os.path.exists(sup) else {}
  costs_f = os.path.join(os.path.dirname(sup), 'owner-costs.mjs')   # dealer costs (private), put back as the 4th variant field
  costs = load_sup(costs_f).get('supplierCosts', {}) if os.path.exists(costs_f) else {}
  for x in items.values():
    n = len(x.get('opts') or [])
    for v in x.get('v', []):
      c = costs.get(x['id'], {}).get(str(v[n + 1]) if len(v) > n + 1 else '')
      if c is not None and len(v) == n + 2: v.append(c)
  parts = json.load(open(os.path.join(src, 'parts.json'), encoding='utf-8'))
  if isinstance(parts, dict): parts = parts.get('parts') or parts.get('items') or list(parts.values())
  os.makedirs(OUT, exist_ok=True)
  out, total = [], 0
  for pt in parts:
    pid = pt['id']; f = os.path.join(src, pid + '.glb')
    if not os.path.exists(f): f = os.path.join(src, 'models', pid + '.glb')
    if not os.path.exists(f): print('missing', pid); continue
    p, t = weld(*read_glb(f))
    fine = any(re.search(r'1536|fine|bead|flute|reed', str(x), re.I) for x in (pt.get('flags') or []) + [pt.get('note', '')])
    keep = TRIS_FINE if fine else TRIS
    if len(t) > keep:
      import fast_simplification
      p2, t2 = fast_simplification.simplify(p.astype(np.float32), t.astype(np.int32), target_reduction=1 - keep / len(t))
      p, t = weld(np.asarray(p2, dtype=np.float64), np.asarray(t2, dtype=np.int64))
    it = items.get(pid, {})
    # RULE (Ayden 2026-12-14: "we do not offer stone mantels, only wood"): stone parts are never packed.
    if re.search(r'stone', str(it.get('material') or '') + ' ' + str(it.get('name') or pt.get('name') or ''), re.I): print('skip stone', pid); continue
    data, box = pack(p, t, it.get('name') or pt.get('name') or pid)
    open(os.path.join(OUT, pid + '.cdb'), 'wb').write(data); total += len(data)
    cat = CATS.get(str(it.get('cat') or pt.get('cat') or ('mantels' if pid.startswith('md-') else 'corbels')).lower(), 'Other')
    # Each variant on the website is [option index..., list price, item number, cost]; here [label, list, item number,
    # cost, size] with the label the options' names ("Mission, White Oak") and size the Size option's text when it has one.
    opts = it.get('opts') or []; n = len(opts); v = []
    for x in it.get('v', []):
      pick = [opts[k][1][x[k]] if isinstance(x[k], int) and x[k] < len(opts[k][1]) else str(x[k]) for k in range(n)]
      size = next((pick[k] for k in range(n) if re.search(r'size|dimension', opts[k][0], re.I)), '')
      list_ = x[n] if len(x) > n else 0
      v.append([', '.join(pick), list_, x[n + 1] if len(x) > n + 1 else '', x[n + 2] if len(x) > n + 2 else None, size])
    flags = [str(x) for x in (pt.get('flags') or [])]
    out.append({k: val for k, val in {
      'id': pid, 'name': it.get('name') or pt.get('name') or pid, 'cat': cat, 'src': SUPPLIERS.get(it.get('src') or pid.split('-')[0], it.get('src') or ''),
      'sku': it.get('sku') or pt.get('sku') or '', 'url': it.get('url') or pt.get('url') or '', 'size': it.get('size') or '',
      'w': fmt_in(box[3] - box[0]), 'd': fmt_in(box[4] - box[1]), 'h': fmt_in(box[5] - box[2]), 'tris': int(len(t)),
      'v': v, 'flags': flags, 'note': pt.get('note') or '',
      # What it is made of (Wood, Stone) and the finishes the supplier sells it in (mantels): it shows in its own material.
      'mat': it.get('material') or '', 'fins': it.get('finishes') or [],
    }.items() if val not in ('', [], None)})
    print(f'{pid}: {len(t)} triangles, {len(data) // 1024} KB, {out[-1]["w"]} x {out[-1]["h"]} x {out[-1]["d"]} in')
  out.sort(key=lambda x: (x['cat'], x.get('src', ''), x['name'].lower()))
  json.dump({'updated': __import__('datetime').date.today().isoformat(), 'count': len(out), 'items': out}, open(os.path.join(OUT, 'decor.json'), 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
  print(f'{len(out)} parts, {total / 1048576:.1f} MB')

if __name__ == '__main__':
  main()
