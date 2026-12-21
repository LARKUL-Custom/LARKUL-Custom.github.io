#!/usr/bin/env python3
"""Handmade zellige wall tile for Cabinet Designer wall finishes (0.64.505, Ayden 2026-12-16, Covered Bridge concept
board ID-1.2: T1 Zia Tile Casablanca 4x4 zellige, white glazed clay, stacked grid, "minimize grout lines", grout Mapei
Alabaster #5001).

No scan of it is free to use, so it is drawn: 6 x 6 tiles of 4 in (a 24 in square picture, 1024 px, seamless both ways),
each tile its own shade of white (zellige glaze pools thicker or thinner, so some lean cream and a few grey), the glaze
waving over the face (hand-cut clay is not flat), a slightly uneven edge on every side, the glaze thinning toward the
edges, and a thin 1/16 in light cream grout between. The depth picture is the tile face raised over the grout with the
face's waves, which the app turns into real relief and shine (walldetail.js wdField).

  python3 -I tools/zellige-tile.py textures/walls

Writes zellige.jpg and zellige-depth.jpg.
"""
import sys, os
import numpy as np
from PIL import Image

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(1216)
N, SIZE, T = 1024, 24.0, 6           # px, inches the picture covers, tiles each way
PX = N / SIZE                         # px per inch
TP = N // T                           # px per tile pitch
GROUT = 1 / 16 * PX                   # grout width in px

def noise(n, cells, seed):
    """Smooth wrapping value noise: random grid of cells x cells, bicubic-ish upsample by FFT low-pass."""
    r = np.random.default_rng(seed).standard_normal((n, n))
    f = np.fft.fft2(r); ky = np.fft.fftfreq(n)[:, None]; kx = np.fft.fftfreq(n)[None, :]
    f *= np.exp(-((kx ** 2 + ky ** 2) * (n / cells) ** 2) * 2.0)
    a = np.real(np.fft.ifft2(f)); return (a - a.mean()) / (a.std() + 1e-9)

yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
wave = noise(N, 40, 1) * 0.6 + noise(N, 120, 2) * 0.25      # glaze waves over the faces
grain = noise(N, 400, 3) * 0.5                              # fine glaze texture
col = np.zeros((N, N, 3), np.float32)
dep = np.zeros((N, N), np.float32)
grout_rgb = np.array([233, 226, 212], np.float32)          # Mapei Alabaster, a light warm cream

for ty in range(T):
    for tx in range(T):
        x0, y0 = tx * TP, ty * TP
        # Each edge a little off straight: a gentle wobble along it plus its own offset.
        lx = x0 + GROUT / 2 + rng.uniform(-0.5, 1.2); rx = x0 + TP - GROUT / 2 - rng.uniform(-0.5, 1.2)
        ty0 = y0 + GROUT / 2 + rng.uniform(-0.5, 1.2); by = y0 + TP - GROUT / 2 - rng.uniform(-0.5, 1.2)
        sl = slice(y0, y0 + TP); sc = slice(x0, x0 + TP)
        X = xx[sl, sc]; Y = yy[sl, sc]
        wob = lambda a, f, s: np.sin(a / TP * np.pi * f + s) * 0.8
        dl = X - (lx + wob(Y, 2, rng.uniform(0, 6))); dr = (rx + wob(Y, 3, rng.uniform(0, 6))) - X
        dt = Y - (ty0 + wob(X, 2, rng.uniform(0, 6))); db = (by + wob(X, 3, rng.uniform(0, 6))) - Y
        d = np.minimum(np.minimum(dl, dr), np.minimum(dt, db))   # px inside the tile (negative = grout)
        inside = np.clip(d / 1.5, 0, 1)
        # Tile shade: mostly warm whites, some creamier, now and then a greyer one.
        k = rng.random()
        base = np.array([241, 238, 230]) if k < 0.55 else np.array([236, 230, 216]) if k < 0.85 else np.array([226, 225, 220])
        base = base + rng.uniform(-5, 4)
        edge = np.clip(1 - d / (0.45 * PX), 0, 1) ** 2            # glaze thinner at the edge: a touch darker, warmer
        w = wave[sl, sc]; g = grain[sl, sc]
        shade = base[None, None, :] * (1 + 0.025 * w[..., None] + 0.012 * g[..., None]) - edge[..., None] * np.array([22, 26, 34])
        col[sl, sc] = shade * inside[..., None] + grout_rgb * (1 - inside[..., None])
        # Depth: grout 0, face 0.8 up to 1 with the waves, rounded over at the edge.
        face = 0.82 + 0.09 * (w * 0.5 + 0.5) + 0.02 * g
        rnd = np.clip(d / (0.18 * PX), 0, 1); rnd = rnd * rnd * (3 - 2 * rnd)
        dep[sl, sc] = face * rnd

col += np.random.default_rng(4).normal(0, 1.2, col.shape)       # a little grain so it isn't flat digital white
Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).save(os.path.join(out, 'zellige.jpg'), quality=90)
dimg = np.clip(dep * 255, 0, 255).astype(np.uint8)
Image.fromarray(np.stack([dimg] * 3, -1)).save(os.path.join(out, 'zellige-depth.jpg'), quality=92)
print('wrote', out)
