#!/usr/bin/env python3
"""The shop's own 3D prints for Cabinet Designer's showpieces (0.64.439).

Ayden 2026-12-15: the Octopus Mantel and Tentacle Floating Shelf carry gilded PLA prints (the LARKUL medallion, smooth
tentacles, capital shells, the shelf octopus, a rope). Cabinet Designer draws each from the shop's real print file; until
one is added the piece shows an outline marked "model needed". This packs an STL the same way tools/decor-models.py packs
the decorative parts and lists it in models/printed/printed.json.

Run:  python3 tools/printed-models.py <file id> <part.stl> [--units mm|in] [--standing | --shape-studio]

<file id> is the name js/showpieces.js gives the print (PRINTED[...].file): larkul-medallion-ring, larkul-octopus, frieze-tentacle,
capital-shell, bolection-frame, rope-trim, shelf-octopus. Several STLs for one print (printed in pieces) can be given
in place of one; they are joined as they sit in their files.

The STL is taken as it lies on the printer bed (a relief printed on its back): x across, y up the part, z out from the
wall. --standing: z is up and the front faces -y (a part printed standing). --shape-studio: an STL
from a Shape Studio kit (z up, its face toward +y). Sizes in mm unless --units in. Cabinet
Designer stretches the model to the size the piece glues it on at, so only its shape matters.
"""
import json, os, struct, sys, importlib.util
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'models', 'printed')
TRIS = 40000
spec = importlib.util.spec_from_file_location('decor_models', os.path.join(HERE, 'decor-models.py'))
dm = importlib.util.module_from_spec(spec); spec.loader.exec_module(dm)

def read_stl(path):
  b = open(path, 'rb').read()
  if b[:5] == b'solid' and b'facet' in b[:400]:
    v = [list(map(float, l.split()[1:4])) for l in b.decode(errors='ignore').splitlines() if l.strip().startswith('vertex')]
    return np.array(v, dtype=np.float64).reshape(-1, 3)
  n = struct.unpack_from('<I', b, 80)[0]
  a = np.frombuffer(b, dtype=np.dtype([('n', '<3f4'), ('v', '<9f4'), ('a', '<u2')]), count=n, offset=84)
  return a['v'].reshape(-1, 3).astype(np.float64)

def main():
  args = [a for a in sys.argv[1:] if not a.startswith('--')]
  if len(args) < 2: print(__doc__); sys.exit(1)
  fid, files = args[0], args[1:]
  units = 'in' if '--units' in sys.argv and sys.argv[sys.argv.index('--units') + 1] == 'in' else 'mm'
  files = [f for f in files if f not in ('mm', 'in')]
  v = np.concatenate([read_stl(f) for f in files])
  if units == 'mm': v = v / 25.4
  if '--shape-studio' in sys.argv:
    # Shape Studio STL (its kit exports): z up, the piece's face toward +y, flat back toward -y. Turn it half round z
    # so the face looks toward -y like a standing print (a turn, not a mirror, so lettering still reads).
    v = np.stack([-v[:, 0], -v[:, 1], v[:, 2]], axis=1)
  elif '--standing' not in sys.argv:
    # Bed (x, y, z) -> Cabinet Designer model axes (x across, y depth with the flat back at max y, z up).
    v = np.stack([v[:, 0], v[:, 2].max() - v[:, 2], v[:, 1]], axis=1)
  t = np.arange(len(v)).reshape(-1, 3)
  p, t = dm.weld(v, t)
  if len(t) > TRIS:
    try:
      import fast_simplification
      p, t = fast_simplification.simplify(p.astype(np.float32), t.astype(np.int32), target_reduction=1 - TRIS / len(t))
      p = p.astype(np.float64)
    except ImportError:
      print(f'{len(t)} triangles (pip install fast_simplification to thin it to {TRIS})')
  data, box = dm.pack(p, t, fid)
  os.makedirs(OUT, exist_ok=True)
  open(os.path.join(OUT, fid + '.cdb'), 'wb').write(data)
  lp = os.path.join(OUT, 'printed.json'); j = json.load(open(lp)) if os.path.exists(lp) else {'files': []}
  if fid not in j['files']: j['files'].append(fid)
  json.dump(j, open(lp, 'w'), indent=2); open(lp, 'a').write('\n')
  print(f'{fid}: {len(t)} triangles, {box[3]-box[0]:.2f} x {box[5]-box[2]:.2f} x {box[4]-box[1]:.2f} in (w x h x d)')

if __name__ == '__main__':
  main()
