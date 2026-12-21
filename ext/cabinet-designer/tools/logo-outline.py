#!/usr/bin/env python3
"""Trace the LARKUL octopus logo (build/logo-source.png) into outlines for the 3D medallion.

Writes js/larkul-logo.js (const LARKUL_LOGO = {"aspect": h/w, "shapes": [{"outer": [[x,y],...], "holes": [[[x,y],...],...]}]}
x across 0..1, y up 0..aspect (the logo's own proportions; scale only, never redraw). js/showpieces.js extrudes these
with THREE.Shape, so the medallion in Cabinet Designer is the real logo, not a picture of it.

  python3 tools/logo-outline.py            (run from extensions/cabinet-designer)
Needs opencv-python-headless and Pillow.
"""
import json, os, sys
import numpy as np
import cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
CD = os.path.dirname(HERE)
SRC = os.path.join(CD, '..', '..', 'build', 'logo-source.png')
OUT = os.path.join(CD, 'js', 'larkul-logo.js')


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else SRC
    im = Image.open(src).convert('RGBA')
    a = np.array(im)[:, :, 3]
    ys, xs = np.nonzero(a > 127)
    a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]          # crop to the logo
    mask = (a > 127).astype(np.uint8) * 255
    h, w = mask.shape
    cs, hier = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    eps = max(w, h) * 0.0012                                       # ~1.5 px on the 1287 px source
    norm = lambda c: [[round(float(p[0][0]) / w, 5), round(float(h - p[0][1]) / w, 5)] for p in cv2.approxPolyDP(c, eps, True)]
    shapes = []
    for i, c in enumerate(cs):
        if hier[0][i][3] != -1 or cv2.contourArea(c) < (w * h) * 2e-5:
            continue                                               # holes are read under their outer
        holes, j = [], hier[0][i][2]
        while j != -1:
            if cv2.contourArea(cs[j]) >= (w * h) * 1e-5:
                holes.append(norm(cs[j]))
            j = hier[0][j][0]
        shapes.append({'outer': norm(c), 'holes': holes})
    data = {'note': 'Traced from build/logo-source.png by tools/logo-outline.py. Do not edit by hand.',
            'aspect': round(h / w, 5), 'shapes': shapes}
    with open(OUT, 'w') as f:
        f.write('/* The LARKUL octopus logo as outlines (x across 0..1, y up 0..aspect), traced from build/logo-source.png by\n'
                '   tools/logo-outline.py. Do not edit by hand: run the tool again. Used by js/showpieces.js (medallion). */\n')
        f.write('const LARKUL_LOGO = ' + json.dumps(data, separators=(',', ':')) + ';\n')
    pts = sum(len(s['outer']) + sum(len(x) for x in s['holes']) for s in shapes)
    print(f'{len(shapes)} shapes, {sum(len(s["holes"]) for s in shapes)} holes, {pts} points -> {OUT}')


if __name__ == '__main__':
    main()
