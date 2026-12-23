# Knotty alder veneer (CD 0.64.684, Ayden 2026-12-23, Tracy Argyle stairs: "i wish the texture of the wood was better").
# Cut from real photos (Pexels, free to use, see textures/Veneer/SOURCES.txt): a soft-grained light board (pexels 82256,
# alder-like) turned so its grain runs up, with real knots cut from a knotty board (pexels 129733) set into it, made to
# tile (a half-shifted copy blended over the seams), plus normal and rough maps from the picture's own grain.
# Run: python3 tools/knotty-alder.py <pexels-82256.jpg> <pexels-129733.jpg>
import sys, os
import numpy as np
from PIL import Image, ImageFilter
D = os.path.join(os.path.dirname(__file__), '..', 'textures', 'Veneer')
base = Image.open(sys.argv[1]).convert('RGB').rotate(90, expand=True)          # grain up
N = min(base.size); base = base.crop((0, (base.size[1] - N) // 2, N, (base.size[1] - N) // 2 + N)).resize((2048, 2048), Image.LANCZOS)
a = np.asarray(base).astype(np.float32)
# Even out the light across the photo (big blur divided out), keep the grain.
lum = a.mean(2); bl = np.asarray(Image.fromarray(lum.astype(np.uint8)).filter(ImageFilter.GaussianBlur(160))).astype(np.float32)
a *= (lum.mean() / np.maximum(bl, 1))[..., None]
# Grain contrast up a little (stain soaks the soft grain), toward the alder reference color.
g = a.mean(2, keepdims=True); a = g + (a - g) * 0.6; a = (a - a.mean()) * 1.7 + a.mean()
ref = np.array([201, 154, 112], np.float32); a = a / a.reshape(-1, 3).mean(0) * ref
# Real knots from the knotty board, toned to the base, set in with a soft round mask.
kn = Image.open(sys.argv[2]).convert('RGB'); kw, kh = kn.size
k = np.asarray(kn.rotate(0)).astype(np.float32)
src = [(int(kw * 0.19), int(kh * 0.42), int(kw * 0.075)), (int(kw * 0.78), int(kh * 0.935), int(kw * 0.035)), (int(kw * 0.575), int(kh * 0.895), int(kw * 0.03))]
spots = [(560, 430), (1500, 1250), (900, 1720), (1700, 300)]
yy, xx = np.mgrid[0:2048, 0:2048].astype(np.float32)
for n, (px, py) in enumerate(spots):
    sx, sy, r = src[n % len(src)]; r = int(r * (0.8 if n == 3 else 1)); R = r * 2
    patch = k[max(sy - R, 0):sy + R, max(sx - R, 0):sx + R]; ph, pw = patch.shape[:2]
    patch = patch / patch.reshape(-1, 3).mean(0) * a[py - ph // 2:py + ph - ph // 2, px - pw // 2:px + pw - pw // 2].reshape(-1, 3).mean(0)
    pyy, pxx = np.mgrid[0:ph, 0:pw].astype(np.float32); d = np.hypot((pxx - pw / 2) / (pw / 2), (pyy - ph / 2) / (ph / 2))
    m = np.clip((1 - d) / 0.45, 0, 1)[..., None] ** 1.5
    reg = a[py - ph // 2:py + ph - ph // 2, px - pw // 2:px + pw - pw // 2]; reg[:] = reg * (1 - m) + patch * m
# Tile: blend a half-shifted copy over the edges.
s = np.roll(np.roll(a, 1024, 0), 1024, 1)
w1 = np.minimum(np.minimum(xx, 2047 - xx), np.minimum(yy, 2047 - yy)); w = np.clip(w1 / 220, 0, 1)[..., None]
a = a * w + s * (1 - w)
out = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); out.save(os.path.join(D, 'Knotty Alder.jpg'), quality=92)
# Normal map from the grain (dark grain = slightly sunk), rough map: satin, the dark grain a touch rougher.
L = np.asarray(out.convert('L')).astype(np.float32) / 255
gx = (np.roll(L, -1, 1) - np.roll(L, 1, 1)) * 2.0; gy = (np.roll(L, -1, 0) - np.roll(L, 1, 0)) * 2.0
nz = np.ones_like(L); nn = np.sqrt(gx * gx + gy * gy + nz * nz)
nm = np.stack([(-gx / nn) * 0.5 + 0.5, (gy / nn) * 0.5 + 0.5, nz / nn], 2) * 255
Image.fromarray(nm.astype(np.uint8)).save(os.path.join(D, 'Knotty Alder normal.jpg'), quality=92)
rough = np.clip(0.42 + (0.55 - L) * 0.35, 0.3, 0.6) * 255
Image.fromarray(rough.astype(np.uint8)).save(os.path.join(D, 'Knotty Alder rough.jpg'), quality=92)
print('ok')
