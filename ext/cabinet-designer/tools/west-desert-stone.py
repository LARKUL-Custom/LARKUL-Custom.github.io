#!/usr/bin/env python3
"""West Desert stone wall for Cabinet Designer wall finishes (Ayden 2026-12-23, Tracy Argyle: the client picked
"West Desert" for the kitchen, pantry and half bath walls and sent a photo of the sample pillar).

No scan of it is free to use, so the wall is laid with the stones of her photo (0.64.682). Earlier tries (drawn
layouts: "doesnt look right", "way too straight"; pieces of the photo stitched together: stones cut, fused or in shards
up close) are gone. Now:
  1. every whole stone on the pillar's front face is cut out once along its own edge (the mortar is the light, grey-white
     joint; stones cut off by the photo's edge, or two stones run together, are left out), its light evened out;
  2. the stones are set one by one on a wrapping square 96 in across (so no repeat shows along a kitchen wall), each turned
     end for end or flipped and scaled 0.85 to 1.7 times (Ayden: "not enough variation in size"), where it touches the most
     stones already laid;
  3. each stone then grows into the mortar round it until it is one even joint (about 5/8 in, as on her pillar) from its
     neighbours, and is redrawn, the whole stone stretched a little to fill its own shape, never two stones in one;
  4. the mortar is her warm cream with a fine sand texture;
  5. the depth picture is the same shapes, each stone raised with a rounded edge, so the relief follows the stones.

  python3 -I tools/west-desert-stone.py <sample photo> textures/walls

CROP is the pillar's front face in the 654 px picture she sent; PILLAR its width in inches (a guess: 30 in). Needs numpy,
Pillow and SciPy. Writes westdesert.jpg and westdesert-depth.jpg (1536 px, 96 in square, seamless both ways).
"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(1223)
N, SIZE = 1536, 96.0
PX = N / SIZE                          # px per inch
CROP = (178, 84, 556, 518)
PILLAR = 30.0
JOINT = 0.6                            # in, the mortar joint between two stones
SCALE = (0.85, 1.7)

# ---- 1. The sample's whole stones ----
face = np.asarray(Image.open(src).convert('RGB').crop(CROP)).astype(np.float32)
L = face.mean(2)
face = np.clip(face * (L.mean() / ndimage.gaussian_filter(L, face.shape[1] / 7, mode='reflect'))[..., None], 0, 255)
lum = ndimage.gaussian_filter(face.mean(2), 1); sat = ndimage.gaussian_filter(face.max(2) - face.min(2), 1)
mortar = (lum > 0.88 * np.percentile(lum, 97)) & (sat < 34)
lab, k = ndimage.label(ndimage.binary_opening(~mortar, iterations=2))
mortar_col = np.median(face[mortar & ndimage.binary_erosion(mortar, iterations=2)], axis=0)
sc = PX * PILLAR / face.shape[1]
stones = []
for i, sl in enumerate(ndimage.find_objects(lab), 1):
    if sl[0].start <= 1 or sl[1].start <= 1 or sl[0].stop >= face.shape[0] - 1 or sl[1].stop >= face.shape[1] - 1:
        continue                                         # cut off by the photo's edge
    m = ndimage.binary_fill_holes(lab[sl] == i)
    if m.sum() < 300: continue
    hull = ndimage.binary_fill_holes(ndimage.binary_closing(m, structure=np.ones((9, 9)), iterations=2))
    if m.sum() / max(hull.sum(), 1) < 0.9: continue      # deep notch: two stones run together
    ys, xs = np.nonzero(m)
    p = face[sl][ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy()
    m = m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    inner = ndimage.binary_erosion(m, iterations=1)
    avg = p[inner].mean(0)
    # outside the stone's own edge, its own colour carried out (the shape it fills is a little bigger than it is)
    idx = ndimage.distance_transform_edt(~inner, return_distances=False, return_indices=True)
    p = p[idx[0], idx[1]]
    stones.append((p, m))
print(f'{len(stones)} whole stones cut from the sample, mortar {mortar_col.round()}')

# ---- 2. Set them on a wrapping square ----
NP = N // 4                                              # placing is done at quarter size
def circ(a, kern):
    K = np.zeros((NP, NP), np.float32); K[:kern.shape[0], :kern.shape[1]] = kern
    return np.fft.irfft2(np.fft.rfft2(a) * np.conj(np.fft.rfft2(K)), s=(NP, NP))
def disk(r):
    y, x = np.ogrid[-r:r + 1, -r:r + 1]; return x * x + y * y <= r * r
gp = max(1, round(JOINT * PX / 4))
occ = np.zeros((NP, NP), np.float32)
laid = []                                                # (stone, scale, flipx, flipy, y, x) in full px
fails, order = 0, []
while fails < 150:
    if not order: order = list(rng.permutation(len(stones)))
    si = order.pop()
    p, m = stones[si]
    s = sc * rng.uniform(*SCALE); fx, fy = rng.random() < 0.5, rng.random() < 0.5
    h, w = max(2, round(m.shape[0] * s / 4)), max(2, round(m.shape[1] * s / 4))
    if h > NP // 3 or w > NP // 3: fails += 1; continue
    mq = np.asarray(Image.fromarray(m.astype(np.uint8) * 255).resize((w, h), Image.BILINEAR)) > 127
    if fx: mq = mq[:, ::-1]
    if fy: mq = mq[::-1]
    keep = ndimage.binary_dilation(np.pad(mq, gp), disk(gp))
    ring = ndimage.binary_dilation(np.pad(mq, gp + 2), disk(gp + 2)) & ~np.pad(keep, 2)
    free = circ(occ, keep.astype(np.float32)) < 0.5
    if not free.any(): fails += 1; continue
    touch = np.where(free, circ(occ, ring.astype(np.float32)) + rng.uniform(0, 0.5, (NP, NP)), -1)
    if laid and touch.max() < 3: fails += 1; continue
    y, x = np.unravel_index(np.argmax(touch), touch.shape)
    ys, xs = (np.arange(h) + y + gp) % NP, (np.arange(w) + x + gp) % NP
    occ[np.ix_(ys, xs)] = np.maximum(occ[np.ix_(ys, xs)], mq)
    laid.append((si, s, fx, fy, 4 * (y + gp), 4 * (x + gp))); fails = 0
print(len(laid), 'stones laid')

# ---- 3. Each stone grows to one even joint from its neighbours, then is drawn whole in its shape ----
seed = np.zeros((N, N), np.int32)                        # the stones as laid (full size), id + 1
for li, (si, s, fx, fy, y, x) in enumerate(laid):
    p, m = stones[si]
    h, w = max(2, round(m.shape[0] * s)), max(2, round(m.shape[1] * s))
    mm = np.asarray(Image.fromarray(m.astype(np.uint8) * 255).resize((w, h), Image.BILINEAR)) > 127
    if fx: mm = mm[:, ::-1]
    if fy: mm = mm[::-1]
    yy, xx = np.nonzero(mm)
    seed[(yy + y) % N, (xx + x) % N] = li + 1
# nearest stone for every pixel (on a wrapping square: worked on 3 x 3 copies, middle kept)
M3 = N // 2                                              # margin of the copies, enough for any gap
big = np.pad(seed, M3, mode='wrap')
dist, (iy, ix) = ndimage.distance_transform_edt(big == 0, return_indices=True)
own = big[iy, ix][M3:M3 + N, M3:M3 + N]
dist = dist[M3:M3 + N, M3:M3 + N] / PX
# the joint: pixels within half a joint of where two stones' regions meet; and no stone grows more than 2 in
o3 = np.pad(own, 1, mode='wrap')
edge = np.zeros((N, N), bool)
for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
    edge |= o3[1 + dy:1 + dy + N, 1 + dx:1 + dx + N] != own
e3 = np.pad(edge, 64, mode='wrap')
dj = ndimage.distance_transform_edt(~e3)[64:64 + N, 64:64 + N] / PX
jw = JOINT / 2 * (1 + 0.25 * ndimage.gaussian_filter(rng.standard_normal((N, N)), 20, mode='wrap') / 0.0141)
on = (dj > np.clip(jw, 0.18, 0.5)) & (dist < 2.0)
# smooth every shape's outline (no stair steps) and drop slivers
sm = ndimage.gaussian_filter(on.astype(np.float32), 2.0, mode='wrap') > 0.5
shape = np.where(sm, own, 0)

col = np.empty((N, N, 3), np.float32)
def noise(sigma, seed_):
    r = np.random.default_rng(seed_).standard_normal((N, N)); r = ndimage.gaussian_filter(r, sigma, mode='wrap'); return r / r.std()
# her warm cream mortar, a fine sand in it, a little darker right against a stone
MORTAR = mortar_col * np.array([1.02, 1.0, 0.96])
col[:] = MORTAR * (1 + 0.025 * noise(4, 5)[..., None] + 0.02 * noise(0.8, 6)[..., None])
flat = shape.ravel(); order_ = np.argsort(flat, kind='stable'); cuts = np.searchsorted(flat[order_], np.arange(len(laid) + 2))
filled = np.zeros((N, N), bool)
for li in range(1, len(laid) + 1):
    pix = order_[cuts[li]:cuts[li + 1]]
    if len(pix) < 16: continue
    ty, tx = pix // N, pix % N
    si, s, fx, fy, y, x = laid[li - 1]
    # unwrapped round where the stone was laid (a shape is never more than a third of the square across)
    gy = y + (ty - y + N // 2) % N - N // 2; gx = x + (tx - x + N // 2) % N - N // 2
    p, m = stones[si]
    if fx: p = p[:, ::-1]
    if fy: p = p[::-1]
    y0, x0 = gy.min(), gx.min(); hh, ww = gy.max() - y0 + 1, gx.max() - x0 + 1
    # the whole stone, as laid, stretched to its shape's own box
    P = np.asarray(Image.fromarray(np.clip(p, 0, 255).astype(np.uint8)).resize((ww, hh), Image.LANCZOS)).astype(np.float32)
    col[ty, tx] = P[gy - y0, gx - x0] * rng.uniform(0.96, 1.04)
    filled[ty, tx] = True
on = filled

# ---- 4. Stone contrast, depth ----
# the fine grain of a cleft face, which the small photo could not carry when a stone is drawn bigger than it
col[on] *= (1 + 0.02 * noise(0.8, 11)[on] + 0.02 * noise(2.5, 12)[on])[:, None]
lu = col.mean(2, keepdims=True); sl_ = lu[on].mean()
col = np.where(on[..., None], (sl_ + (lu - sl_) * 1.15) + (col - lu) * 0.95, col)
t3 = np.pad(on, 64, mode='wrap')
din = ndimage.distance_transform_edt(t3)[64:64 + N, 64:64 + N] / PX
dout = ndimage.distance_transform_edt(~t3)[64:64 + N, 64:64 + N] / PX
col[~on] *= (0.92 + 0.08 * np.clip(dout[~on] / 0.25, 0, 1))[:, None]
ease = np.clip(din / 0.45, 0, 1) ** 0.55
grain = ndimage.gaussian_filter(col.mean(2), 1.5, mode='wrap') / 255
height = np.where(on, 0.55 + 0.3 * ease + 0.08 * (grain - grain[on].mean()), 0.1 + 0.02 * noise(3, 9))
height = ndimage.gaussian_filter(height, 1.0, mode='wrap')

Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).save(os.path.join(out, 'westdesert.jpg'), quality=90)
Image.fromarray(np.clip(height * 255, 0, 255).astype(np.uint8)).save(os.path.join(out, 'westdesert-depth.jpg'), quality=90)
print(f'wrote westdesert.jpg + westdesert-depth.jpg: mortar {(~on).mean():.0%}, stone {col[on].mean(0).round()}, mortar {col[~on].mean(0).round()}')
