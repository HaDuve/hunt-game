"""Marks bare arms as skin on people that are already baked, so their arms take the wearer's skin tone like the hands do.
bake.py does it for anyone with "arm" in `bare` (people.json). This is for when the avatars are not at hand to bake them again.

  python arms.py <folk dir>              how much of everybody's arms is bare skin that isn't marked yet
  python arms.py <folk dir> <name ...>   marks it for these people and writes their files
"""
import base64, io, os, re, sys, zlib

import numpy as np
from PIL import Image, ImageDraw

ARMS = (3, 4, 5, 6)  # armL, armR, foreL, foreR (people.ts B)


def lab(c):
    """sRGB 0..255 to CIE Lab."""
    c = c / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    x = c @ np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]]).T / [0.9505, 1, 1.089]
    f = np.where(x > 0.008856, np.cbrt(x), 7.787 * x + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def arms(path, write):
    js = open(path).read()
    v, t, w, h = (int(re.search(rf'\b{k}: (\d+)', js)[1]) for k in 'vtwh')
    part = {k: base64.b64decode(re.search(rf"{k}: '([^']+)'", js)[1]) for k in ('mesh', 'art', 'mask')}
    raw = np.frombuffer(zlib.decompress(part['mesh']), np.uint8).copy()
    # bake.py `planes`: three positions (two bytes), two normals (one), u and v (two), bones, their share, what it is made of; then the triangles.
    undo = lambda u: np.cumsum(np.where(u & 1, -((u + 1) >> 1), u >> 1))
    wide = lambda o: undo(raw[o:o + v].astype(np.int64) | raw[o + v:o + 2 * v].astype(np.int64) << 8)
    uv = np.stack([wide(8 * v), wide(10 * v)], 1) / 4095
    o = 12 * v; bone, tags = raw[o:o + v] & 15, o + 2 * v; o += 3 * v; m = 3 * t
    behind = raw[o:o + m].astype(int) | raw[o + m:o + 2 * m].astype(int) << 8
    idx, top = np.empty(m, int), 0
    for i, b in enumerate(behind):
        idx[i] = top - b
        top += b == 0
    # The arms' part of the picture, at the size of the mask.
    zone, W, H = Image.new('L', (w // 2, h // 2)), w // 2, h // 2
    d = ImageDraw.Draw(zone)
    for a in idx.reshape(-1, 3):
        if np.isin(bone[a], ARMS).all(): d.polygon([tuple(uv[i] * [W, H] - 0.5) for i in a], fill=255, outline=255)
    mask = np.asarray(Image.open(io.BytesIO(part['mask'])).convert('RGB')).astype(np.float32) / 255
    art = lab(np.asarray(Image.open(io.BytesIO(part['art'])).convert('RGB').resize((W, H), Image.BOX)).astype(np.float64))
    zone = np.asarray(zone) > 0
    hand = zone & (mask[..., 0] > 0.9)
    if hand.sum() < 50: return f'{os.path.basename(path)}: no bare hands'
    ref = np.median(art[hand], 0); far, dl = np.hypot(art[..., 1] - ref[1], art[..., 2] - ref[2]), art[..., 0] - ref[0]
    skin = (1 - smooth(far, 13, 22)) * smooth(dl, -34, -20) * (1 - smooth(dl, 20, 32)) * zone
    new = np.maximum(mask[..., 0], skin); share = ((new > 0.5) & (mask[..., 0] <= 0.5)).sum() / zone.sum()
    dyed = (mask[..., 2] * (new - mask[..., 0]))[zone].sum() / max(1, (new - mask[..., 0])[zone].sum())
    if os.environ.get('FOLK_DEBUG'): Image.fromarray((np.stack([new, mask[..., 1], np.minimum(mask[..., 2], 1 - new)], -1) * 255).astype(np.uint8)).save(f"{os.environ['FOLK_DEBUG']}/{os.path.basename(path)[:-3]}.png")
    if write:
        mask[..., 2] = np.minimum(mask[..., 2], 1 - (new - mask[..., 0])); mask[..., 0] = new
        m8 = (np.round(mask * 15) * 17).astype(np.uint8); buf = io.BytesIO(); Image.fromarray(m8).save(buf, 'WEBP', lossless=True, method=6, exact=True)
        # Corners on bare skin say so, for the passes that draw without the picture.
        tag = raw[tags:tags + v]; at = np.clip(uv * [W, H], 0, [W - 1, H - 1]).astype(int)
        raw[tags:tags + v] = np.where(np.isin(bone, ARMS) & (tag & 16 == 0) & (m8[at[:, 1], at[:, 0], 0] > 127), tag | 8, tag)
        for k, b in (('mesh', zlib.compress(raw.tobytes(), 9)), ('mask', buf.getvalue())): js = re.sub(rf"{k}: '[^']+'", f"{k}: '{base64.b64encode(b).decode()}'", js)
        open(path, 'w').write(js)
    return f'{os.path.basename(path)[:-3]}: {share:.0%} of the arms is unmarked skin (cloth dye there now {dyed:.2f})'


if __name__ == '__main__':
    folk, names = sys.argv[1], sys.argv[2:]
    for n in names or sorted(f[:-3] for f in os.listdir(folk) if f.endswith('.ts') and f != 'index.ts'): print(arms(os.path.join(folk, n + '.ts'), bool(names)))
