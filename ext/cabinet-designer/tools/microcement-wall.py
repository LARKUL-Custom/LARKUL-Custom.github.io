#!/usr/bin/env python3
"""Microcement wall finish picture (0.64.508, Ayden 2026-12-17, Covered Bridge wet room ID-6.14/6.15: microcement walls).
A trowelled cement plaster: soft cloudy shading and fine trowel arcs, no joints. Grey (the finish's Color tints it).
Writes textures/walls/microcement.jpg and microcement-depth.jpg (flat: it has no joints). Run: python3 -I tools/microcement-wall.py"""
import os
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'textures', 'walls')
N = 1024; rng = np.random.default_rng(508)

def cloud(scale, octaves=5):
  """Tileable value noise: sums of blurred random grids, wrapped."""
  acc = np.zeros((N, N), np.float32); amp, tot = 1.0, 0.0
  for o in range(octaves):
    n = max(4, int(scale * 2 ** o))
    g = Image.fromarray((rng.random((n, n)) * 255).astype(np.uint8)).resize((N, N), Image.BICUBIC)
    acc += amp * (np.asarray(g, np.float32) / 255); tot += amp; amp *= 0.5
  return acc / tot

base = cloud(3)
# Trowel arcs: short curved strokes, lighter on one edge.
arcs = Image.new('L', (N, N), 128)
from PIL import ImageDraw
d = ImageDraw.Draw(arcs)
for _ in range(900):
  x, y, r = rng.uniform(0, N), rng.uniform(0, N), rng.uniform(40, 140)
  a0 = rng.uniform(0, 360); v = int(128 + rng.choice([-1, 1]) * rng.uniform(6, 16))
  for dx in (-N, 0, N):
    for dy in (-N, 0, N):
      d.arc([x - r + dx, y - r + dy, x + r + dx, y + r + dy], a0, a0 + rng.uniform(25, 70), fill=v, width=int(rng.uniform(2, 6)))
arcs = np.asarray(arcs.filter(ImageFilter.GaussianBlur(2.5)), np.float32) / 255 - 0.5
v = 0.80 + 0.14 * (base - 0.5) + 0.35 * arcs + 0.025 * (rng.random((N, N)) - 0.5)
img = np.clip(v * 255, 0, 255).astype(np.uint8)
Image.fromarray(img).convert('RGB').save(os.path.join(OUT, 'microcement.jpg'), quality=86)
dep = np.full((N, N), 200, np.uint8)   # flat: no joints, the trowel marks are in the picture only
Image.fromarray(dep).convert('RGB').resize((512, 512)).save(os.path.join(OUT, 'microcement-depth.jpg'), quality=86)
print('microcement.jpg', img.mean())
