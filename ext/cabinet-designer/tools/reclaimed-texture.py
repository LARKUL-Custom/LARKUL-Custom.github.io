#!/usr/bin/env python3
"""Reclaimed wood pictures for Cabinet Designer (0.64.339).

Source: Poly Haven "rough_wood" (CC0, https://polyhaven.com/a/rough_wood), one weathered board face, 0.5 m (19.7 in),
grain running up the picture. Give the 2K color, 1K normal (GL) and 1K roughness JPGs:

  python3 -I tools/reclaimed-texture.py rough_wood_diff_2k.jpg rough_wood_nor_gl_1k.jpg rough_wood_rough_1k.jpg textures/Veneer

Writes, toned warm grey-brown like weathered barnwood under a clear matte coat:
  Reclaimed Beam.jpg (+ normal, rough)    the board face alone, seamless, 19.7 in (beam legs, posts)
  Reclaimed Planks.jpg (+ normal, rough)  8 planks side by side, grain up, each from another spot of the board with its own
                                          tone, eased edges and a dark seam between; seamless both ways. 8 plank widths
                                          wide (the app sets the size from the material's plank width, 5 in = 40 in).
"""
import sys, os
import numpy as np
from PIL import Image

src_d, src_n, src_r, out = sys.argv[1:5]
os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(2638)
N = 2048  # planks picture size (px)
P = 8     # planks across

def lin(a): a = a / 255.0; return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def srgb(a): a = np.clip(a, 0, 1); return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055) * 255

# Color: per channel in linear light to the barnwood tone (the customer's photo reads about #9a8574 lit; the board
# itself a little deeper), grain contrast kept.
D = np.asarray(Image.open(src_d).convert('RGB'), dtype=np.float64)
want = lin(np.array([128, 106, 88], dtype=np.float64))
L = lin(D); ref = L.reshape(-1, 3).mean(0)
D = srgb(want * (L / ref) ** 1.1)
Nn = np.asarray(Image.open(src_n).convert('RGB').resize((2048, 2048), Image.BICUBIC), dtype=np.float64)
Rr = np.asarray(Image.open(src_r).convert('L').resize((2048, 2048), Image.BICUBIC), dtype=np.float64)

def save(a, name, size=None, mode='RGB', q=88):
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), mode)
    if size: im = im.resize((size, size), Image.LANCZOS)
    im.save(os.path.join(out, name), quality=q)

# Beam: the board face itself (2048 color, 1024 normal, 512 rough), rough a touch higher for a matte coat.
save(D, 'Reclaimed Beam.jpg')
save(Nn, 'Reclaimed Beam normal.jpg', 1024)
save(np.clip(Rr * 1.05 + 10, 0, 255), 'Reclaimed Beam rough.jpg', 512, 'L')

# Planks: the board stretched 2x along its grain (one repeat fills the picture's height, so a board's knots and checks
# come once in 40", like long barn boards) and squeezed across so each plank is 1/8 of the width.
S = N // 2
def half(a, mode):
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), mode).resize((S, N), Image.LANCZOS)
    return np.asarray(im, dtype=np.float64)
Dh, Nh, Rh = half(D, 'RGB'), half(Nn, 'RGB'), half(Rr, 'L')
W = N // P
# The scan has a few checks running across the board; across 8 boards they read as butt joints, which these boards (full
# length) don't have. Each plank is cut where the fewest run across: strength of the change down the grain, per column.
g = np.abs(np.diff(Dh.mean(2), axis=0, append=Dh.mean(2)[:1]))
gx = np.convolve((g > 28).sum(0).astype(np.float64), np.ones(W), 'valid')  # cross checks under a plank starting at x
cd = np.zeros((N, N, 3)); cn = np.zeros((N, N, 3)); cr = np.zeros((N, N))
xs = np.arange(W)
# Eased edge: a 1/8" round over (about 6 px), the seam itself 2 px of shadow.
ease = 6
edge = np.minimum(xs, W - 1 - xs).astype(np.float64)
shade = np.clip(edge / ease, 0, 1) ** 0.6           # 0 at the seam, 1 in the field
tilt = np.where(xs < W / 2, -1.0, 1.0) * (1 - np.clip(edge / ease, 0, 1))  # normal leans out at the eased edges
for i in range(P):
    ok = np.argsort(gx)[:max(8, len(gx) // 6)]; x0 = int(ok[rng.integers(0, len(ok))]); y0 = int(rng.integers(0, N))
    rows = (np.arange(N) + y0) % N
    pd = Dh[rows][:, x0:x0 + W]; pn = Nh[rows][:, x0:x0 + W].copy(); pr = Rh[rows][:, x0:x0 + W]
    if rng.random() < 0.5: pd = pd[::-1]; pn = pn[::-1]; pn[..., 1] = 255 - pn[..., 1]; pr = pr[::-1]  # turned end for end
    # Each board its own tone: lighter/darker, a little greyer or warmer.
    k = 1 + rng.uniform(-0.13, 0.11); warm = rng.uniform(-0.05, 0.05)
    tone = np.array([k * (1 + warm), k, k * (1 - warm)])
    pd = srgb(lin(pd) * tone)
    sh = (0.35 + 0.65 * shade)[None, :, None]
    cd[:, i * W:(i + 1) * W] = pd * sh
    n = pn.copy(); n[..., 0] = np.clip(n[..., 0] + tilt[None, :] * 90, 0, 255); n[..., 2] = np.clip(n[..., 2] - np.abs(tilt)[None, :] * 40, 0, 255)
    cn[:, i * W:(i + 1) * W] = n
    cr[:, i * W:(i + 1) * W] = np.clip(pr * 1.05 + 10 + (1 - shade)[None, :] * 60, 0, 255)
save(cd, 'Reclaimed Planks.jpg')
save(cn, 'Reclaimed Planks normal.jpg', 1024)
save(cr, 'Reclaimed Planks rough.jpg', 512, 'L')
print('ok')
