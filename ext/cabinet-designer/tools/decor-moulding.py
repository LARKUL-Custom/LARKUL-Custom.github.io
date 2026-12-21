#!/usr/bin/env python3
"""Hardware Resources panel mouldings into models/decor/decor.json (CD 0.64.553).

Ayden 2026-12-18: doors with picture-frame moulding and corner appliques ("four corner appliques and rails"). The thin
strips are panel moulding, sold by the linear foot in 8 ft sticks. This keeps the small ones that frame a door or panel:
half-round rope (RMH, up to 7/16" x 1"), tight-twist rope (RMHT), beaded rope (RMHB 3/8" x 3/4"), bead frame moulding
(BFM1) and the small beauty mouldings (BM2, BM3). Each is one decor item, cat 'Panel moulding', perFt: its variants are
[label, list price per foot, item number, dealer cost per foot (list less the Hardware Resources discount), size text
'D x H'] with D = how far it stands off the panel and H = its face width. No model file: decor.js draws the profile to any
length (mould: { profile, pitch }).

  python3 tools/decor-moulding.py --src hr_mouldings.json   (the shop PC's read of hardwareresources.com/.../moulding/)
White River's panel moulds come from the website's supplier list (wr_items).
"""
import json, os, re, sys

DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'models', 'decor')
HR_DISCOUNT = 0.49   # website owner-costs supplierPricing.sources.hr.discountPct
KEEP = {  # sku -> (profile, pitch as a share of the face width, biggest face width kept)
  'RMH': ('rope', 1.6, 1.0), 'RMHT': ('rope', 0.9, 1.0), 'RMHB': ('beadrope', 1.6, 0.75),
  'BFM1': ('bead', 0, 1.0), 'BM2': ('beauty', 0, 1.0), 'BM3': ('beauty', 0, 1.0)}
NAMES = {'RMH': 'Half Round Rope Moulding', 'RMHT': 'Tight Twist Rope Moulding', 'RMHB': 'Beaded Rope Moulding',
         'BFM1': 'Bead Frame Moulding', 'BM2': 'Beauty Moulding', 'BM3': 'Beauty Moulding'}


def frac(x):
  from fractions import Fraction
  f = Fraction(round(x * 32), 32); w, r = divmod(f.numerator, f.denominator)
  return (f'{w}-{r}/{f.denominator}' if w and r else f'{r}/{f.denominator}' if r else f'{w}') + '"'


# White River (website supplier list, src wr): panel moulds that frame a door panel, sold as one 8 ft piece (price per piece).
WR_DISCOUNT = 0.38   # owner-costs supplierPricing.sources.wr.discountPct
WR_KEEP = {'MLD5876': 'rope', 'MLD5874': 'rope', 'MLD5870': 'rope', 'MLD5804': 'rope', 'MLD6030': 'bead', 'MLD6028': 'bead',
           'MLD6026': 'bead', 'MLD5616': 'reeded', 'MLD5814': 'reeded', 'MLD5824': 'bead'}


def wr_items(sup):
  out = []
  for x in sup:
    prof = WR_KEEP.get(x.get('sku'))
    if x.get('src') != 'wr' or not prof: continue
    m = re.match(r'\s*([\d\s/.-]+)"\s*W\s*x\s*([\d\s/.-]+)"\s*D', x.get('size') or '')
    if not m: continue
    num = lambda t: sum(float(eval(q)) for q in t.replace('-', ' ').split())
    W, D = num(m.group(1)), num(m.group(2)); sz = f'{frac(D)} D x {frac(W)} H'
    woods = (x.get('opts') or [[None, []]])[0][1]; vs = []
    for v in x['v']:
      lp = v[1] / 8; wood = woods[v[0]] if woods else ''
      vs.append([f'{sz}, {wood}' if wood else sz, round(lp, 2), v[2], round(lp * (1 - WR_DISCOUNT), 2), sz])
    out.append({'id': 'wr-mould-' + x['sku'].lower(), 'name': x['name'], 'cat': 'Panel moulding', 'src': 'White River', 'sku': x['sku'],
                'url': x.get('url', ''), 'v': vs, 'w': 96.0, 'd': D, 'h': W, 'perFt': True,
                'mould': {'profile': prof, 'pitch': 1.6 if prof == 'rope' else 0}, 'solid': True,
                'note': 'Sold as one 8 ft piece, priced here per foot; drawn to any length from its profile'})
  return out


def main():
  a = sys.argv[1:]
  if '--src' not in a: sys.exit(__doc__)
  src = json.load(open(a[a.index('--src') + 1], encoding='utf-8'))
  out = []
  for p in src['products']:
    k = KEEP.get(p['sku'])
    if not k: continue
    prof, pitch, hmax = k; vs = []
    for v in p['variants']:
      D, H, lp = v.get('D_in'), v.get('H_in'), v.get('price')
      if not (D and H and lp) or H > hmax + 1e-6: continue
      if v.get('priced_by') not in (None, 'linear foot'): continue
      wood = (v.get('opts') or {}).get('Species') or ''
      sz = f'{frac(D)} D x {frac(H)} H'
      vs.append([f'{sz}, {wood}' if wood else sz, round(lp, 2), v['sku'], round(lp * (1 - HR_DISCOUNT), 2), sz])
    if not vs: continue
    vs.sort(key=lambda v: (float(re.findall(r'[\d/.-]+', v[4])[0].count('/')), v[1]))
    D0 = min(x.get('D_in') or 9 for x in p['variants'] if x.get('H_in') and x['H_in'] <= hmax + 1e-6)
    H0 = min(x.get('H_in') or 9 for x in p['variants'] if x.get('H_in') and x['H_in'] <= hmax + 1e-6)
    out.append({'id': 'hr-mould-' + p['sku'].lower(), 'name': NAMES.get(p['sku'], p['name']), 'cat': 'Panel moulding',
                'src': 'Hardware Resources', 'sku': p['sku'], 'url': p['url'], 'v': vs, 'w': 96.0, 'd': D0, 'h': H0,
                'perFt': True, 'mould': {'profile': prof, 'pitch': pitch}, 'solid': True,
                'note': 'Sold by the linear foot in 8 ft sticks; drawn to any length from its profile'})
  wf = os.path.join(DIR, '..', '..', '..', 'website-controller', 'site', 'netlify', 'private', 'supplier-items.mjs')
  if os.path.exists(wf):
    t = open(wf, encoding='utf-8').read(); out += wr_items(json.loads(t[t.index('export default') + 14:].strip().rstrip(';'))['items'])
  f = os.path.join(DIR, 'decor.json'); lib = json.load(open(f, encoding='utf-8'))
  lib['items'] = [x for x in lib['items'] if x.get('cat') != 'Panel moulding'] + out; lib['count'] = len(lib['items'])
  json.dump(lib, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
  for x in out: print(x['id'], len(x['v']), 'sizes', sorted(set(v[4] for v in x['v'])))


if __name__ == '__main__':
  main()
