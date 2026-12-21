#!/usr/bin/env python3
"""Wood plank floor pictures for Cabinet Designer floors (0.64.465, Ayden 2026-12-16 Covered Bridge: the painted hickory
floor had wavy made-up grain, short blotchy boards and an orange cast; F1 is Shaw Argonne Forest wire-brushed hickory,
7.48 in boards, long random lengths).

Source: textures/Veneer/Rustic White Oak.jpg (Poly Haven oak_wood_planks, CC0; 47.2 in, grain up), real plain-sawn
boards about 3.6 in wide. Each board of it is cut out on its own (no joint inside a floor board), widened to 7.48 in and
drawn 1.3x longer along the grain (wide hickory boards show broad grain), and laid as floor boards:

  python3 -I tools/floor-planks.py textures/Veneer/Rustic\\ White\\ Oak.jpg textures/Floors

Writes Hickory planks.jpg: 16 rows of 7.48 in boards running across the picture (119.68 in square, 2048 px, seamless
both ways), each board a random length (24-84 in), from another spot of the scan (flipped at random), toned in linear
light between hickory's cream sapwood and brown heartwood (hickory boards differ a lot), a fine dark joint round each.
The app sets the size from the floor's rep (FLOORS in js/landscape.js).

0.64.499 (Ayden 2026-12-16, the designer's reference photo for the Covered Bridge kitchen/pantry/dining floor: "yours are
off by quite a bit"): the reference is a warm light-to-mid brown, even from board to board, soft low-contrast grain and a
matte finish. Boards now toned in a narrow warm band (TONE_LIGHT..TONE_DARK, beta 2,2) instead of cream to brown, the scan's
grain flattened (GRAIN power, was 1.25) and the joints lighter. Ayden then: "still feels like there is too much
variation", "no grain is fine just color": each scan board's own brightness is taken out (only its grain kept) and the
board tones sit in a band of a few points, so boards read as one color. F1 = Shaw Argonne Forest Hickory SA420, color Highlands
02062, 7 1/2" boards, random length, gloss 10. Reference (sRGB, boards only): mean 177/139/107, brightness spread (std)
10.7. The picture itself is a little lighter (about 199/157/122, std 11; printed at the end) because the Realistic view's
light darkens and warms it: Covered Bridge kitchen at 3 PM reads 162/126/94, std 11 (Steady light 208/177/145).
"""
import sys, os
import numpy as np
from PIL import Image

src, out = sys.argv[1:3]
os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(2026)
SCAN_IN = 47.2
PW, ROWS, N = 7.48, 16, 2048
RP = PW * ROWS; IN = N / RP; BW = N // ROWS  # 128 px a board

def lin(a): a = a / 255.0; return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def srgb(a): a = np.clip(a, 0, 1); return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055) * 255

im = Image.open(src).convert('RGB'); S0 = im.size[0]
# Scan at the floor's scale (px per inch), then the wide boards (scan px, found by the column tone steps), edges trimmed.
scale = IN * SCAN_IN / S0
sc = np.asarray(im.resize((round(S0 * scale), round(S0 * scale)), Image.LANCZOS), dtype=np.float64)
L = lin(sc).mean(2); ref = L.mean()
E = [0, 165, 320, 475, 628, 792, 952, 1128, 1293, 1432, 1567, 1728, 1890, 2048]  # the scan's board joints (px of 2048)
boards = [(E[i] * S0 // 2048, E[i + 1] * S0 // 2048) for i in range(len(E) - 1)]
src_boards = []
for a, b in boards:
  a, b = round((a + 6) * scale), round((b - 6) * scale)
  strip = L[:, a:b]  # rows = along the grain
  strip = np.asarray(Image.fromarray(strip.astype(np.float32), 'F').resize((BW, round(strip.shape[0] * 1.3)), Image.BICUBIC))
  src_boards.append(strip / strip.mean())  # 0.64.499: each board's own light/dark taken out, only its grain kept
LEN = src_boards[0].shape[0]

TONE_LIGHT, TONE_DARK, GRAIN = [202, 160, 125.0], [196, 154, 119.0], 0.72
light, dark = lin(np.array(TONE_LIGHT)), lin(np.array(TONE_DARK))
img = np.zeros((N, N, 3))
for r in range(ROWS):
  y0 = r * BW
  at = rng.uniform(0, 84 * IN); cuts = []
  while at < N + 84 * IN: cuts.append(at % N); at += rng.uniform(24, 84) * IN
  cuts = sorted(int(c) for c in cuts)
  segs = list(zip(cuts, cuts[1:] + [cuts[0] + N]))
  for a, b in segs:
    s = src_boards[rng.integers(len(src_boards))]
    if rng.random() < 0.5: s = s[:, ::-1]
    if rng.random() < 0.5: s = s[::-1]
    off = rng.integers(LEN)
    xs = np.arange(a, b)
    g = s[(off + (xs - a)) % LEN].T  # BW x len, grain along x
    t = np.clip(rng.beta(2, 2), 0, 1)
    col = light * (1 - t) + dark * t
    px = col[None, None, :] * (g[:, :, None] ** GRAIN)
    px[:, :2] *= 0.72; px[:, -1:] *= 0.72  # board ends
    img[y0:y0 + BW, xs % N] = px
  img[y0:y0 + 1] *= 0.65; img[y0 + BW - 1:y0 + BW] *= 0.8  # long joints
o = srgb(img).astype(np.uint8)
Image.fromarray(o).save(os.path.join(out, 'Hickory planks.jpg'), quality=88)
print('ok', RP, 'mean', o.reshape(-1, 3).mean(0).round(1), 'std', o.mean(2).std().round(1))
