# Butcher block top pictures (CD 0.64.591): edge-glued staves cut from the shop's wood scans. Saved with the grain running
# up the picture like every wood picture in the library (the app turns wood pictures on tops to run the long way),
# 48" square, seamless both ways. Run: python3 -I tools/butcher-block-textures.py extensions/cabinet-designer/textures (1536 px, 48" across).
import sys, random, numpy as np
from PIL import Image
T = sys.argv[1]
OUT = 1536; IN = 48.0; PPI = OUT / IN
# wood: (scan file, inches the scan covers, stave colors to pick from, how much tone varies)
W = {
 'Walnut':    ('Veneer/Walnut.jpg', 70.9, ['#5e412c', '#684830', '#553a27', '#71503a', '#4c3423', '#7d5a3f'], .06),
 'Maple':     ('Veneer/Maple straight.jpg', 39.4, ['#e6cfa6', '#dcc095', '#ecd8b4', '#d8b98c', '#e2c79c'], .04),
 'Cherry':    ('Veneer/Cherry.jpg', 39.4, ['#b97b51', '#a96d45', '#c58a5e', '#9c6240', '#c99568'], .05),
 'Hickory':   ('Veneer/Ash.jpg', 39.4, ['#e2c69c', '#d3b084', '#b98b5c', '#a77a4f', '#e8d2ad', '#c79e6e'], .05),
 'White Oak': ('Veneer/White Oak.jpg', 19.7, ['#c9a77d', '#bf9b70', '#d2b38b', '#b9946a', '#c6a279'], .04),
 'Red Oak':   ('Veneer/Red Oak.jpg', 39.4, ['#c4936e', '#b98663', '#cfa07b', '#b07b5a', '#c99a74'], .04),
 'Acacia':    ('Veneer/Walnut.jpg', 70.9, ['#5a3a24', '#7a5233', '#9b6a40', '#b98250', '#d1a06a', '#6a452b', '#c48d58', '#8d5d38'], .05),
 'Beech':     ('Veneer/Maple straight.jpg', 39.4, ['#d9ad84', '#d0a27a', '#e0b890', '#cc9c73'], .03),
 'Hevea':     ('Veneer/Maple straight.jpg', 39.4, ['#dec4a0', '#d6b991', '#e5ceac', '#d2b48b'], .03),
}
hx = lambda h: np.array([int(h[i:i+2], 16) for i in (1, 3, 5)], np.float32)
def build(name, src, sin, cols, jit, seed):
    rnd = random.Random(seed)
    im = Image.open(f'{T}/{src}').convert('RGB').rotate(90, expand=True)  # grain along x
    k = PPI / (im.width / sin); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    S = np.asarray(im).astype(np.float32); SH, SW = S.shape[:2]
    lum = S.mean(2, keepdims=True); mean = lum.mean()
    out = np.zeros((OUT, OUT, 3), np.float32)
    # stave widths 1 1/2" to 2" adding up to the 48"
    ws = []
    while sum(ws) < IN - 2.6: ws.append(rnd.uniform(1.5, 2.0))
    ws.append(IN - sum(ws)); rows = np.round(np.cumsum([0] + ws) * PPI).astype(int); rows[-1] = OUT
    for i in range(len(ws)):
        y0, y1 = rows[i], rows[i + 1]; h = y1 - y0
        x = rnd.uniform(0, OUT); done = 0
        while done < OUT:
            L = min(OUT - done, round(rnd.uniform(26, 70) * PPI))
            if OUT - done - L < 14 * PPI: L = OUT - done
            sy = rnd.randrange(0, SH - h); sx = rnd.randrange(0, max(1, SW - L)) if SW > L else 0
            seg = S[sy:sy + h, :, :] if SW <= L else S[sy:sy + h, sx:sx + L, :]
            if seg.shape[1] < L: seg = np.tile(seg, (1, L // seg.shape[1] + 1, 1))[:, :L]
            if rnd.random() < .5: seg = seg[::-1]
            sl = seg.mean(2, keepdims=True)
            col = hx(rnd.choice(cols)) * (1 + rnd.uniform(-jit, jit))
            # keep the scan's grain (its light and dark against its average), put it on this stave's color
            piece = col * (sl / sl.mean()) ** 1.25
            xs = (np.arange(L) + int(x) + done) % OUT
            out[y0:y1][:, xs] = piece
            # butt joint where a stave piece ends: a fine dark line
            je = xs[-1]; out[y0:y1, je] *= .82; out[y0:y1, (je + 1) % OUT] *= .93
            done += L
        out[y0] *= .88; out[(y0 + 1) % OUT] *= .95   # glue line between staves
    out = np.clip(out, 0, 255).astype(np.uint8)
    Image.fromarray(out).transpose(Image.ROTATE_90).save(f'{T}/Tops/Butcher Block/{name}.jpg', quality=85)
    c = out.reshape(-1, 3).mean(0)
    return '#%02x%02x%02x' % tuple(int(v) for v in c)
import os, json
os.makedirs(f'{T}/Tops/Butcher Block', exist_ok=True)
res = {n: build(n, *v, seed=i * 7 + 3) for i, (n, v) in enumerate(W.items())}
print(json.dumps(res))
