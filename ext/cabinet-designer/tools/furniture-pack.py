#!/usr/bin/env python3
"""Furniture pack (0.64.478): the optional furniture and staging models, in ONE file a team member imports.

Ayden 2026-12-16: "we can keep the models as a optional download file for team members if they want to add it to their
library". The models are NOT shipped in the extension (models/ stays appliances, sinks, doors, windows, lights): this
tool writes one .cdfurn file that Room tab > Furniture > "Add the furniture models" (js/furniture.js) reads into the
browser's own model store, where it shows as the "Furniture" library in Products.

What goes in: every product of Ayden's Mozaik "Appliances and Graphics" library under Graphics/Furniture (tables and
chairs, stools, sofas, beds), area rugs, plants, flowers, decor, televisions and lamps, under its Mozaik name and
folder, with the SketchUp model its .moz names (exported to "CD Models" by tools/sketchup). Heavy models (over
MAX_TRIS triangles) are left out so Walk and walk files stay smooth; "Rotated" beds are left out (Turn does that).

Run:  python3 tools/furniture-pack.py "<Appliances and Graphics folder>" "<CD Models folder>" "<out .cdfurn>"

File:  b'CDF1', uint32 header length, header JSON (padded to 4 bytes with spaces), then the models, each a .cdb exactly
as tools/std-models.py packs it (b'CDB1' ..., offsets inside it counted from its own start), each padded to 4 bytes.
  header = { name, v: 1, models: [{ key, at, len }], items: [{ name, folder, model, w, d, h }] }
  at = byte offset of the model from the start of the file; w, d, h = the model's own size in inches.
"""
import html, importlib.util, json, os, re, struct, sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('std_models', os.path.join(HERE, 'std-models.py'))
std = importlib.util.module_from_spec(spec); spec.loader.exec_module(std)

MAX_TRIS = 20000
KEEP = re.compile(r'^(Graphics/(Furniture|Decorative/(Area Rugs|Plants|Flowers|Decor)|Electronics/Televisions)|Architectural/Lighting/Lamps)(/|$)')

def ndx_folders(text):
  nodes = {}
  for m in re.finditer(r'<Node\b[^>]*>', text):
    s = m.group(0)
    a = lambda k: html.unescape((re.search(r'\s' + k + r'="([^"]*)"', s) or [None, ''])[1])
    nodes[a('ID')] = (a('Name').strip(), a('ParentID'), a('IsFolder') == 'True')
  def path(i):
    p, n, k = [], nodes.get(i), 0
    while n and k < 50: p.insert(0, n[0]); n = nodes.get(n[1]); k += 1
    return '/'.join(p)
  out = {}
  for n, par, f in nodes.values():
    if f: continue
    p = path(par)
    if n not in out or out[n].startswith('Quick'): out[n] = p
  return out

# Seats face the room: a chair, stool, sofa or bed has its back (the tall part) at the back (+y in the export, -z in
# CD after the model's own turn, so a piece placed against a wall faces away from it like every appliance). Mozaik's
# Stools+Chairs models (dining chairs, counter and bar stools) were drawn the other way round, so they came in 180°
# backwards (Ayden 2026-12-16: "the chairs are also all going the wrong direction exactly 180"). A seat whose top part
# sits more than 1 1/2" toward the front is turned 180° here, about its own centre, before it is packed.
SEAT = re.compile(r'chair|stool|sofa|bed|bench|loveseat|sectional', re.I)
def seat_back(j):
  x0, y0, z0, x1, y1, z1 = j['box']; zc = z0 + 0.7 * (z1 - z0); hi = lo = 0.0; nh = nl = 0
  for m in j['mats']:
    p = m['p']
    for k in range(0, len(p), 3):
      if p[k + 2] > zc: hi += p[k + 1]; nh += 1
      else: lo += p[k + 1]; nl += 1
  return hi / nh - lo / nl if nh and nl else 0.0
def turn180(j):
  x0, y0, z0, x1, y1, z1 = j['box']
  def t(p):
    p = list(p)
    for k in range(0, len(p), 3): p[k] = x0 + x1 - p[k]; p[k + 1] = y0 + y1 - p[k + 1]
    return p
  for m in j['mats']: m['p'] = t(m['p'])
  if j.get('e'): j['e'] = t(j['e'])
  return j

def main():
  ag, cdm, out = sys.argv[1], sys.argv[2], sys.argv[3]
  folders = ndx_folders(open(os.path.join(ag, 'Library.ndx'), encoding='utf-8', errors='ignore').read())
  models = {f[:-9].lower(): f[:-9] for f in os.listdir(cdm) if f.endswith('.cdm.json')}
  items, packed, skipped, turned = [], {}, [], []
  for f in sorted(os.listdir(os.path.join(ag, 'Products'))):
    if not f.lower().endswith('.moz'): continue
    name = f[:-4].strip(); folder = folders.get(name, '')
    if not KEEP.match(folder) or 'Rotated' in name: continue
    s = open(os.path.join(ag, 'Products', f), encoding='utf-8', errors='ignore').read()
    m = re.search(r'<Product\b[^>]*>', s); tag = m.group(0) if m else ''
    g = lambda k: html.unescape((re.search(r'\s' + k + r'="([^"]*)"', tag) or [None, ''])[1])
    if g('UseSUModel') == '0': continue
    skp = re.sub(r'\.skp$', '', g('SketchUpFile'), flags=re.I).strip()
    mname = models.get(skp.lower())
    if not mname: skipped.append(name + ' (no exported model)'); continue
    j = json.load(open(os.path.join(cdm, mname + '.cdm.json')))
    tris = sum(len(m['i']) // 3 for m in j['mats'])
    if tris > MAX_TRIS: skipped.append('%s (%d triangles)' % (name, tris)); continue
    key = 'furn:' + mname
    if key not in packed:
      if SEAT.search(name + ' ' + folder) and seat_back(j) < -1.5: j = turn180(j); turned.append(mname)
      packed[key] = std.pack(cdm, mname, j)
    b = j['box']
    items.append({ 'name': name, 'folder': re.sub(r'^Graphics/', '', folder), 'model': key,
      'w': round(b[3] - b[0], 3), 'd': round(b[4] - b[1], 3), 'h': round(b[5] - b[2], 3) })
  keys = sorted(packed)
  head = { 'name': 'Larkul furniture', 'v': 1, 'models': [{ 'key': k, 'at': 0, 'len': len(packed[k]) } for k in keys], 'items': items }
  for _ in range(3):  # the offsets change the header's length; settle them
    hb = std.pad4(json.dumps(head, separators=(',', ':')).encode(), b' ')
    at = 8 + len(hb)
    for m in head['models']: m['at'] = at; at += len(std.pad4(packed[m['key']]))
  hb = std.pad4(json.dumps(head, separators=(',', ':')).encode(), b' ')
  assert 8 + len(hb) == head['models'][0]['at']
  with open(out, 'wb') as fh:
    fh.write(b'CDF1' + struct.pack('<I', len(hb)) + hb)
    for k in keys: fh.write(std.pad4(packed[k]))
  print('%d products, %d models, %.1f MB -> %s' % (len(items), len(keys), os.path.getsize(out) / 1048576, out))
  for s in skipped: print('  left out:', s)
  for s in turned: print('  turned 180 (seat drawn backwards):', s)

if __name__ == '__main__':
  main()
