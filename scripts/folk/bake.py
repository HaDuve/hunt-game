"""Turns scanned people (extract.py's npz and their textures) into ones the game can draw: standing in the game's rest pose on the
game's 13 body bones, painted instead of photographed, with a mask that says what is skin, hair or cloth so all three can be dyed.
  python bake.py <npz dir> <avatar dir> <out dir> [name ...]      (names from people.json; all without any)

A person in people.json: `src` the scan their body and clothes come from, `head` another scan whose head they have, and tuning:
  drop    materials left out (helmets, pistols and tools always are, unless `keep` names them)
  slots   [[u0, v0, u1, v1, slot], ...]: pieces of clothing whose middle falls in this part of the picture belong to that palette slot
  dye     {slot number: [near, far]}: how far a colour may be from its piece's main one and still take the dye (Lab distance)
  of      {slot number: [r, g, b]}: the main colour of a slot, where the median picks the wrong one
  own     [[u0, v0, u1, v1], ...]: parts of the body picture that keep their own colour
  bare    where the body shows skin: hand, neck, arm, leg, foot
  erase   {material: [[u0, v0, u1, v1], ...]}: lettering to paint over; girth: how broad (1 as scanned)
  hat, hatSlot  parts of the head picture that are a hat, and its colour slot; extra {material: slot}; face the only bare part of a mask; eye where the eyeball is
  cut     [[z0, z1]]: heights (metres) between which the head is left out; bald, hat, brow, nape, skin, line, size, q: see below
"""
import base64, glob, io, json, os, sys, zlib
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
K = 15.4  # figure units in a metre (sculpt.ts)
# The game's joints (people.ts JOINT) in metres, and the eye line every hat and visor is drawn to.
HIP, KNEE, ANKLE, SHOULDER, ELBOW, HAND, EYE = 13.6 / K, 7.3 / K, 1.5 / K, 20.7 / K, 16.2 / K, 12.4 / K, 1.606
B = dict(hips=0, chest=1, head=2, armL=3, armR=4, foreL=5, foreR=6, legL=7, legR=8, shinL=9, shinR=10, footL=11, footR=12)
SLOT = dict(none=0, skin=1, hair=2, top=3, legs=4, trim=5, glow=6, boots=7)
LUM = np.array([0.21, 0.72, 0.07])
R = 1024  # texels a side while painting
LOOSE = ('helmet', 'pistol', 'shotgun', 'machinegun', 'tools', 'stetoskop')
HEADS = ('head', 'opacity', 'hat', 'glasses')


def game_weights(bones):
    """Which game bones each of the 80 source bones becomes."""
    out = np.zeros((len(bones), 13), np.float32)
    for i, b in enumerate(bones):
        n = b.replace('Bip01 ', '')
        s = 'L' if n.startswith('L ') else 'R'
        t = n[2:]
        if n == 'Pelvis': out[i, B['hips']] = 1
        elif n == 'Spine': out[i, [B['hips'], B['chest']]] = 0.5
        elif n in ('Spine1', 'Spine2') or t == 'Clavicle': out[i, B['chest']] = 1
        elif n == 'Neck': out[i, [B['chest'], B['head']]] = 0.5
        elif t == 'UpperArm': out[i, B['arm' + s]] = 1
        elif t == 'Forearm' or t == 'Hand' or t.startswith('Finger'): out[i, B['fore' + s]] = 1
        elif t == 'Thigh': out[i, B['leg' + s]] = 1
        elif t == 'Calf': out[i, B['shin' + s]] = 1
        elif t in ('Foot', 'Toe0'): out[i, B['foot' + s]] = 1
        else: out[i, B['head']] = 1
    return out


def turn(a, b):
    """The smallest rotation that takes direction a to direction b."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), a @ b
    x = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + x + x @ x / (1 + c)


def rest(co, nor, W, bones, J, cfg):
    """Linear blend skinning from the scan's pose to the game's: arms and legs straight down, joints where the game bends them."""
    at = {b.replace('Bip01 ', ''): J[i] for i, b in enumerate(bones)}
    hs, gs = cfg.get('headSize', 1.12), cfg.get('handSize', 1.05)
    s = EYE / at['LEye'][2]
    co = co * s
    at = {k: v * s for k, v in at.items()}
    down, A = np.array([0, 0, -1.0]), {}
    dh, ds = HIP - at['L Thigh'][2], SHOULDER - at['L UpperArm'][2]
    shift = lambda d: (np.eye(3), np.array([0, 0, d]))
    A['Pelvis'], A['Spine'], A['Spine1'], A['Spine2'], A['Neck'] = shift(dh), shift(dh + (ds - dh) / 3), shift(dh + (ds - dh) * 2 / 3), shift(ds), shift(ds * 0.6)
    # The head a little larger than life, its eyes on the game's eye line.
    neck = at['Neck']
    A['Head'] = (np.eye(3) * hs, np.array([0, neck[1] * (1 - hs), EYE - at['LEye'][2] * hs]))
    for S in 'LR':
        A[S + ' Clavicle'] = shift(ds)
        sh, el, wr = at[S + ' UpperArm'], at[S + ' Forearm'], at[S + ' Hand']
        R1 = turn(el - sh, down)
        k1 = np.diag([1, 1, (SHOULDER - ELBOW) / np.linalg.norm(el - sh)])
        A[S + ' UpperArm'] = (k1 @ R1, np.array([sh[0], sh[1], SHOULDER]) - k1 @ R1 @ sh)
        R2 = turn(R1 @ (wr - el), down) @ R1
        k2 = np.diag([1, 1, (ELBOW - HAND) / np.linalg.norm(wr - el)])
        A[S + ' Forearm'] = (k2 @ R2, np.array([sh[0], sh[1], ELBOW]) - k2 @ R2 @ el)
        A[S + ' Hand'] = (R2 * gs, np.array([sh[0], sh[1], HAND]) - R2 @ wr * gs)
        for b in bones:
            if b.startswith(f'Bip01 {S} Finger'): A[b[6:]] = A[S + ' Hand']
        hip, kn, an = at[S + ' Thigh'], at[S + ' Calf'], at[S + ' Foot']
        for name, top, lo, z1, z0 in ((' Thigh', hip, kn, HIP, KNEE), (' Calf', kn, an, KNEE, ANKLE)):
            k = (z1 - z0) / (top[2] - lo[2])
            A[S + name] = (np.diag([1, 1, k]), np.array([0, 0, z1 - top[2] * k]))
        A[S + ' Foot'] = A[S + ' Toe0'] = shift(ANKLE - an[2])
    P, N = np.zeros_like(co), np.zeros_like(nor)
    for i, b in enumerate(bones):
        w = W[:, i:i + 1]
        if w.max() <= 0: continue
        M, t = A.get(b[6:], A['Head'])
        P += w * (co @ M.T + t)
        N += w * (nor @ np.linalg.inv(M))
    P[:, 2] -= P[:, 2].min(); P[:, 0] *= cfg.get('girth', 1)
    return P, N / np.maximum(1e-9, np.linalg.norm(N, axis=1, keepdims=True))


def raster(tri_uv, vals, size):
    """Paint per-corner values into the texture their triangles use. Texels nothing uses stay NaN."""
    out = np.full((size, size, vals.shape[2]), np.nan, np.float32)
    uv = tri_uv * size - 0.5
    for t in range(len(uv)):
        a, b, c = uv[t]
        x0, y0 = np.floor(uv[t].min(0)).astype(int)
        x1, y1 = np.ceil(uv[t].max(0)).astype(int)
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(size - 1, x1), min(size - 1, y1)
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9 or x1 < x0 or y1 < y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        v = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d
        w = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
        ok = (v >= -0.02) & (w >= -0.02) & (v + w <= 1.02)
        out[Y[ok], X[ok]] = (1 - v - w)[ok, None] * vals[t, 0] + v[ok, None] * vals[t, 1] + w[ok, None] * vals[t, 2]
    return out


lab = lambda im: cv2.cvtColor(np.asarray(im, np.float32) / 255, cv2.COLOR_RGB2LAB)


def paint(im, line=0.45):
    """From photograph to painting: grain gone, folds kept, a soft ink line where the drawing changes."""
    x = cv2.cvtColor(im, cv2.COLOR_RGB2BGR)
    for _ in range(3): x = cv2.bilateralFilter(x, 9, 26, 6)
    x = cv2.edgePreservingFilter(x, flags=1, sigma_s=14, sigma_r=0.22)
    L = cv2.cvtColor(cv2.cvtColor(x, cv2.COLOR_BGR2RGB).astype(np.float32) / 255, cv2.COLOR_RGB2LAB)
    # Local contrast: the folds a pen would have picked out.
    l = L[..., 0]
    L[..., 0] = np.clip(l + 0.55 * (l - cv2.GaussianBlur(l, (0, 0), 14)), 0, 100)
    L[..., 1:] *= 1.12
    x = np.clip(cv2.cvtColor(L, cv2.COLOR_LAB2RGB), 0, 1)
    g = cv2.cvtColor(im, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    d = cv2.GaussianBlur(g, (0, 0), 1.3) - 0.985 * cv2.GaussianBlur(g, (0, 0), 2.6)
    ink = np.clip(-d * 26, 0, 1)
    return (x * (1 - line * ink[..., None]) * 255).clip(0, 255).astype(np.uint8)


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def islands(tv, n):
    """Pieces of the texture: which piece each triangle belongs to."""
    p = np.arange(n)
    def f(a):
        while p[a] != a: p[a] = p[p[a]]; a = p[a]
        return a
    for a, b, c in tv:
        x, y, z = f(a), f(b), f(c); p[y] = x; p[f(z)] = x
    return np.array([f(t[0]) for t in tv])


def scan(src, npz, avatars, cfg, want):
    """The materials `want` of one scan, in the game's pose: corners as vertices, triangles, pictures."""
    d = np.load(os.path.join(npz, src + '.npz'))
    meta = json.loads(str(d['meta']))
    bones, kind = meta['bones'], [m.split('_')[-1].lower() for m in meta['mats']]
    folder = glob.glob(f'{avatars}/*/{src}/Textures')[0]
    nor = np.zeros_like(d['co']); np.add.at(nor, d['lv'], d['nor'])
    P, N = rest(d['co'], nor / np.maximum(1e-9, np.linalg.norm(nor, axis=1, keepdims=True)), d['W'], bones, d['joint'], cfg)
    W = d['W'] @ game_weights(bones); W /= np.maximum(1e-6, W.sum(1, keepdims=True))
    lt, lv, uv, mt = d['lt'], d['lv'], d['uv'].copy(), d['mt']
    uv[:, 1] = 1 - uv[:, 1]
    out = []
    for m, k in enumerate(kind):
        if not want(k): continue
        t = lt[mt == m]
        if k == 'head':
            # The inside of the mouth never shows.
            c = uv[t].mean(1); t = t[~((c[:, 0] < 0.2) & (c[:, 1] > 0.6))]
            for z0, z1 in cfg.get('cut', []): zz = P[lv[t], 2].mean(1); t = t[~((zz > z0) & (zz < z1))]
        if not len(t): continue
        used = np.unique(t)
        key = np.stack([lv[used], np.round(uv[used, 0] * 8192), np.round(uv[used, 1] * 8192)], 1).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        vmap = np.full(len(lv), -1); vmap[used] = inv.ravel(); c = used[first]
        f = sorted(f for f in glob.glob(folder + '/*_color*.*') if f'_{k}_' in f)
        a = np.asarray(Image.open(f[min(cfg.get('pick', {}).get(k, 0), len(f) - 1)]).convert('RGBA').resize((R, R), Image.BOX))
        for u0, v0, u1, v1 in cfg.get('erase', {}).get(k, []):
            hole = np.zeros((R, R), np.uint8); hole[int(v0 * R):int(v1 * R), int(u0 * R):int(u1 * R)] = 1
            a = np.dstack([cv2.inpaint(a[..., :3].copy(), hole, 5, cv2.INPAINT_TELEA), a[..., 3]])
        q = uv[c]
        out.append(dict(kind=k, pos=P[lv[c]], nrm=N[lv[c]], wt=W[lv[c]], uv=q - np.floor(q.mean(0)), tri=vmap[t], tex=a))
    return out


def person(job):
    name, cfg, npz, avatars, out_dir = job
    drop = [k for k in (*LOOSE, *cfg.get('drop', [])) if k not in cfg.get('keep', [])]
    body = scan(cfg['src'], npz, avatars, cfg, lambda k: k not in drop and (k not in HEADS or not cfg.get('head')))
    if cfg.get('head'): body += scan(cfg['head'], npz, avatars, {**cfg, **cfg.get('headCfg', {})}, lambda k: k not in drop and k in HEADS)
    order = {k: i for i, k in enumerate(['head', 'opacity', 'body'])}
    parts = sorted(body, key=lambda p: order.get(p['kind'], 9))
    stats, gain, table, refs = {}, {}, [], None
    def note(s, lin, w):
        if w.sum() > 20: c, n = stats.get(s, (0, 0)); stats[s] = (c + (lin * w[..., None]).sum((0, 1)), n + w.sum())
    for p in parts:
        k, Q, tv, pos, wt, tex = p['kind'], p['uv'], p['tri'], p['pos'], p['wt'], p['tex']
        part = wt.argmax(1); isl = islands(tv, len(Q)); vi = np.zeros(len(Q), int); vi[tv.ravel()] = np.repeat(isl, 3)
        # Which of the wearer's colours each piece takes: by the bones most of it hangs on.
        slot = np.zeros(len(Q), int)
        for i in np.unique(isl):
            v = vi == i; g = wt[v].sum(0); c = Q[v].mean(0)
            tops, leg, foot = g[[1, 3, 4, 5, 6]].sum(), g[[0, 7, 8, 9, 10]].sum(), g[[11, 12]].sum()
            s = 'none' if k != 'body' else 'top' if tops >= max(leg, foot) else 'boots' if foot > leg else 'legs'
            for x0, y0, x1, y1, to in cfg.get('slots', []) if k == 'body' else []:
                if x0 <= c[0] <= x1 and y0 <= c[1] <= y1: s = to
            if k in cfg.get('extra', {}): s = cfg['extra'][k]
            slot[v] = SLOT[s]; table.append((k, s, int(v.sum()), [round(float(q), 2) for q in (*Q[v].min(0), *Q[v].max(0))]))
        # Read the picture as a map of the body: what is where.
        maps = raster(Q[tv], np.concatenate([pos[tv], np.eye(13)[part[tv]], slot[tv][..., None]], 2), R)
        live = ~np.isnan(maps[..., 0]); x, y, z = maps[..., 0], maps[..., 1], maps[..., 2]
        rgb = tex[..., :3]; L = lab(rgb); soft = cv2.GaussianBlur(L, (0, 0), 1.6)
        U, V = np.meshgrid((np.arange(R) + 0.5) / R, (np.arange(R) + 0.5) / R)
        if k == 'head':
            cheek = live & (np.abs(x) > 0.018) & (np.abs(x) < 0.05) & (z > EYE - 0.06) & (z < EYE - 0.025) & (y < -0.06)
            if not cheek.any(): cheek = live
            refs = np.median(soft[cheek], 0)
        elif refs is None: refs = np.array([62.0, 16, 20])
        ref = refs
        if k == 'body' and cfg.get('head'):
            # The body has its own skin: read it off the backs of its hands, and paint it over to match the face later.
            h = live & (maps[..., 3 + B['foreL']] + maps[..., 3 + B['foreR']] > 0.5) & (z < HAND - 0.02)
            if h.any(): ref = np.median(soft[h], 0)
        dab = np.hypot(soft[..., 1] - ref[1], soft[..., 2] - ref[2]); dl = soft[..., 0] - ref[0]
        tol = cfg.get('skin', 13)
        skin = (1 - smooth(dab, tol, tol * 1.7)) * smooth(dl, -34, -20 if ref[0] > 45 else -14) * (1 - smooth(dl, 20, 32))
        hair = np.zeros_like(skin); cloth = np.zeros_like(skin); iris = np.zeros_like(live); sl = np.nan_to_num(maps[..., -1]).round().astype(int)
        # Hair by its colour: whatever is not skin, but skin in shadow is still skin.
        tuft = 1 - (1 - smooth(dab, 7, 15)) * smooth(dl, -26, -9)
        if k == 'head':
            e = cfg.get('eye', [0.18, 0.82, 0.37, 1]); iris = (U > e[0]) & (U < e[2]) & (V >= e[1]) & (V < e[3]) & (~live | (np.abs(z - EYE) < 0.03))
            face = (y < -0.02) & (z < EYE + cfg.get('brow', 0.035))
            # On the scalp and behind the ears. Brows and stubble stay with the face and shade it.
            zone = live & ~face & (z > EYE - cfg.get('nape', 0.16)) & (not cfg.get('bald'))
            hair = np.where(zone, tuft, 0); skin = np.where(zone, 1 - hair, np.where(live & (z > EYE - 0.32), 1, skin))
            over = np.zeros_like(live)
            for u0, v0, u1, v1 in cfg.get('hat', []): over |= live & (U >= u0) & (U <= u1) & (V >= v0) & (V <= v1)
            hair, skin, cloth = np.where(over | iris, 0, hair), np.where(over | iris, 0, skin), np.where(over, 1.0, 0)
            if cfg.get('face'): u0, v0, u1, v1 = cfg['face']; over |= live & ~((U >= u0) & (U <= u1) & (V >= v0) & (V <= v1) & (dab < 22) & (dl > -30)); hair, skin, cloth = hair * 0, np.where(over | iris, 0, 1.0), np.where(over & ~iris, 1.0, 0)
            if over.any(): sl = np.where(over, SLOT[cfg.get('hatSlot', 'top')], sl)
        elif k == 'opacity': hair = np.where(live, 1.0 if cfg.get('tufts', True) else 0.0, 0); skin = skin * 0
        elif k == 'body':
            hands = maps[..., 3 + B['foreL']] + maps[..., 3 + B['foreR']]; bare = set(cfg.get('bare', ['hand', 'neck'])); where = np.zeros_like(live)
            if 'hand' in bare: where |= (hands > 0.5) & (z < HAND + 0.035)
            if 'arm' in bare: where |= hands + maps[..., 3 + B['armL']] + maps[..., 3 + B['armR']] > 0.5
            if 'neck' in bare: where |= (z > 1.12) & (np.abs(x) < 0.13) & (y < 0.08)
            if 'leg' in bare: where |= (z < 0.8) & (z > 0.1)
            if 'foot' in bare: where |= z < 0.16
            skin = skin * where
            if 'hand' in bare: h = (hands > 0.5) & (z < HAND - 0.01); skin = np.where(h, np.maximum(skin, 1 - smooth(dab, tol * 1.4, tol * 2.2)), skin)
            cloth = np.where(live, 1 - skin, 0)
        else: cloth = np.where(live & (sl > 0), 1.0, 0); skin = skin * 0
        if cloth.any():
            for u0, v0, u1, v1 in cfg.get('own', []) if k == 'body' else []: cloth = np.where((U >= u0) & (U <= u1) & (V >= v0) & (V <= v1), 0, cloth)
            for s in np.unique(sl[live]):
                a = live & (sl == s) & (skin < 0.3) & (hair < 0.3)
                if a.sum() < 50: continue
                # What a piece is mostly made of takes the dye; a shirt under a jacket, buttons and badges keep their own colour.
                mid = np.median(soft[a], 0) if (k != 'body' or str(s) not in cfg.get('of', {})) else lab(np.array([[cfg['of'][str(s)]]], np.uint8))[0, 0]
                far = np.sqrt(((soft[..., 0] - mid[0]) * 0.55) ** 2 + (soft[..., 1] - mid[1]) ** 2 + (soft[..., 2] - mid[2]) ** 2)
                cloth = np.where(a, cloth * (1 - smooth(far, *cfg.get('dye', {}).get(str(s), [16, 28]))), cloth)
        art = paint(rgb, cfg.get('line', 0.45))
        # Eyes keep their own drawing, a little brighter.
        if k == 'head': art = np.where(iris[..., None], np.clip(rgb.astype(np.float32) * 1.15 + 6, 0, 255), art).astype(np.uint8)
        # Spread colours and masks past the edges of each piece, so far-off copies of the picture don't pull in the background.
        ix = ndimage.distance_transform_edt(~live & ~iris, return_distances=False, return_indices=True)
        art = art[ix[0], ix[1]]; M = np.nan_to_num(np.stack([skin, hair, cloth], -1))[ix[0], ix[1]]; sl = sl[ix[0], ix[1]]
        # As coarse as the mask will be stored, so what is brightened below is exactly what the game darkens again.
        s = (512 if k in ('body', 'head') else 256) * cfg.get('size', 512) // 1024; M = cv2.resize(np.round(cv2.resize(M.astype(np.float32), (s, s), interpolation=cv2.INTER_AREA) * 15) / 15, (R, R), interpolation=cv2.INTER_LINEAR)
        alpha = tex[..., 3].astype(np.float32) / 255 if k == 'opacity' else np.ones((R, R), np.float32)
        lin, on = (art / 255.0) ** 2.2, live & ~iris & (alpha > 0.5)
        if k == 'body' and cfg.get('head') and 'skin' in stats:
            w = M[..., 0] * on
            if w.sum() > 20:
                t = (stats['skin'][0] / stats['skin'][1]) / np.maximum(1e-3, (lin * w[..., None]).sum((0, 1)) / w.sum()); lin = lin * (1 + (t - 1) * M[..., :1])
        note('skin', lin, M[..., 0] * on); note('hair', lin, M[..., 1] * on)
        for s in np.unique(sl[live]):
            if s: note(str(s), lin, M[..., 2] * on * (sl == s))
        # Dark cloth and hair are stored brighter, so there is something left to dye: `gain` says by how much.
        for s in ['hair', *(str(v) for v in np.unique(sl[live]) if v)]:
            if s not in stats: continue
            c, n = stats[s]; g = gain.setdefault(s, float(np.clip(0.16 / (LUM @ (c / n)), 1, 14)))
            w = M[..., 1] if s == 'hair' else M[..., 2] * (sl == int(s)); lin = lin * (1 + (g - 1) * w[..., None])
        # A soft shoulder, so highlights keep their shape.
        lin = np.where(lin > 0.6, 0.6 + 0.4 * (1 - np.exp(-(np.maximum(lin, 0.6) - 0.6) / 0.4)), lin)
        if k == 'opacity': M = np.stack([M[..., 1], alpha, 0 * alpha], -1)
        p.update(art=(lin ** (1 / 2.2) * 255).clip(0, 255).astype(np.uint8), mask=M, slot=slot, sl=sl)
    # The picture: body, head, then loose hair and small things in a column on the right.
    S = cfg.get('size', 512); H = S // 2; small = [p for p in parts if p['kind'] not in ('body', 'head')]
    if len(small) > 2: H = S // 4 if len(small) > 4 else S // 2
    tile = {'body': (0, 0, S), 'head': (S, 0, S)}; col = -(-len(small) * H // S)
    for i, p in enumerate(small): tile[p['kind']] = (2 * S + (i * H // S) * H, i * H % S, H)
    aw, ah = 2 * S + col * H, S
    art, mask = np.zeros((ah, aw, 3), np.uint8), np.zeros((ah, aw, 3), np.float32)
    for p in parts:
        x0, y0, s = tile[p['kind']]
        art[y0:y0 + s, x0:x0 + s] = cv2.resize(p['art'], (s, s), interpolation=cv2.INTER_AREA); mask[y0:y0 + s, x0:x0 + s] = cv2.resize(p['mask'].astype(np.float32), (s, s), interpolation=cv2.INTER_AREA)
        p['uv'] = (np.array([x0, y0]) + np.clip(p['uv'], 0, 1) * s) / [aw, ah]
    buf = io.BytesIO(); Image.fromarray(art).save(buf, 'WEBP', quality=cfg.get('q', 78), method=6); art_b = buf.getvalue()
    m8 = np.asarray(Image.fromarray((np.round(mask * 15) * 17).clip(0, 255).astype(np.uint8)).resize((aw // 2, ah // 2), Image.BOX)); m8 = (np.round(m8 / 17.0) * 17).astype(np.uint8)
    buf = io.BytesIO(); Image.fromarray(m8).save(buf, 'WEBP', lossless=True, method=6, exact=True); mask_b = buf.getvalue()
    # What each corner is made of, for the passes that draw without the picture: 1-7 the slot, 8 bare skin on a piece of clothing, 16 loose strands.
    for p in parts:
        at = np.clip(p['uv'] * [aw // 2, ah // 2], 0, [aw // 2 - 1, ah // 2 - 1]).astype(int); of = m8[at[:, 1], at[:, 0]]; k = p['kind']
        if k == 'opacity': p['slot'][:] = SLOT['hair'] | 16
        elif k == 'head': p['slot'] = np.where(of[:, 1] > 127, SLOT['hair'], np.where(of[:, 2] > 127, SLOT[cfg.get('hatSlot', 'top')], SLOT['skin']))
        else: p['slot'] = np.where(of[:, 0] > 127, p['slot'] | 8, p['slot'])
    off = np.cumsum([0, *(len(p['uv']) for p in parts)]); cat = lambda k: np.concatenate([p[k] for p in parts])
    pos, nrm, wt, uv, tag = (cat(k) for k in ('pos', 'nrm', 'wt', 'uv', 'slot')); T = np.concatenate([p['tri'] + o for p, o in zip(parts, off)])
    # Vertices in the order the triangles meet them, everything stored as differences and deflated.
    flat = T.ravel(); _, fi = np.unique(flat, return_index=True); ordr = flat[np.sort(fi)]; back = np.empty(len(pos), int); back[ordr] = np.arange(len(ordr)); T = back[T]; pos, nrm, wt, uv, tag = (a[ordr] for a in (pos, nrm, wt, uv, tag))
    # In figure units and the game's axes: x forward, y up, z to their right.
    G = np.stack([-pos[:, 1], pos[:, 2], -pos[:, 0]], 1) * K; GN = np.stack([-nrm[:, 1], nrm[:, 2], -nrm[:, 0]], 1)
    o = np.argsort(-wt, 1); b0, b1 = o[:, 0], o[:, 1]; w0, w1 = wt[np.arange(len(wt)), b0], wt[np.arange(len(wt)), b1]
    w1 = np.round(w1 / (w0 + w1) * 31).astype(int); b1 = np.where(w1 == 0, 0, b1)
    l1 = np.abs(GN).sum(1, keepdims=True); oc = GN[:, :2] / np.maximum(l1, 1e-9); fold = GN[:, 2] < 0; oc[fold] = ((1 - np.abs(oc[:, ::-1])) * np.where(oc >= 0, 1, -1))[fold]
    def planes(v, bits):
        """Differences, sign folded into the lowest bit, low bytes then high bytes."""
        d = np.diff(v.astype(np.int64), prepend=0); u = np.where(d < 0, -2 * d - 1, 2 * d); return (u & 255).astype(np.uint8).tobytes() + ((u >> 8).astype(np.uint8).tobytes() if bits > 7 else b'')
    raw = b''.join([*(planes(np.round((G[:, i] + 32) * 64), 12) for i in range(3)), *(planes(np.round(oc[:, i] * 63) + 64, 7) for i in range(2)), *(planes(np.round(uv[:, i] * 4095), 12) for i in range(2)), (b0 | b1 << 4).astype(np.uint8).tobytes(), w1.astype(np.uint8).tobytes(), tag.astype(np.uint8).tobytes()])
    # Triangles: how far each corner is behind the newest vertex so far.
    f = T.ravel().astype(np.int64); top = np.maximum.accumulate(np.concatenate([[-1], f]))[:-1] + 1; behind = top - f; raw += (behind & 255).astype(np.uint8).tobytes() + (behind >> 8).astype(np.uint8).tobytes()
    mesh = zlib.compress(raw, 9)
    mean = {k: [round(float(c), 4) for c in v[0] / v[1]] + [round(gain.get(k, 1.0), 2)] for k, v in stats.items()}
    b64 = lambda b: base64.b64encode(b).decode(); who = cfg['src'] + (f'" and "{cfg["head"]}' if cfg.get('head') else '')
    js = f"// Baked by scripts/folk/bake.py from Microsoft Rocketbox \"{who}\" (MIT licence: ../LICENSE-Rocketbox.md). Do not edit.\n"
    js += f"export default {{ v: {len(pos)}, t: {len(T)}, w: {aw}, h: {ah}, mean: {json.dumps(mean)},\n  mesh: '{b64(mesh)}',\n  art: '{b64(art_b)}',\n  mask: '{b64(mask_b)}' }};\n"
    open(os.path.join(out_dir, name + '.ts'), 'w').write(js)
    dbg = os.environ.get('FOLK_DEBUG')
    if dbg: Image.fromarray(art).save(f'{dbg}/{name}-art.png'); Image.fromarray(m8).save(f'{dbg}/{name}-mask.png'); open(f'{dbg}/{name}.txt', 'w').write('\n'.join(map(str, table)))
    return f'{name}: {len(pos)} v {len(T)} t, mesh {len(mesh) / 1024:.0f} + art {len(art_b) / 1024:.0f} + mask {len(mask_b) / 1024:.0f} KB  {mean}'


if __name__ == '__main__':
    npz, avatars, out_dir, names = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
    cfg = json.load(open(os.environ.get('FOLK_PEOPLE') or os.path.join(HERE, 'people.json')))
    os.makedirs(out_dir, exist_ok=True)
    with ProcessPoolExecutor(4) as ex:
        for line in ex.map(person, [(n, c, npz, avatars, out_dir) for n, c in cfg.items() if not names or n in names]): print(line)
    have = sorted(f[:-3] for f in os.listdir(out_dir) if f.endswith('.ts') and f != 'index.ts')
    open(os.path.join(out_dir, 'index.ts'), 'w').write(
        '// Everyone who has been scanned in (written by scripts/folk/bake.py; licence: ../LICENSE-Rocketbox.md). A dynamic import each: the web build\n// fetches a person when they are first needed.\n'
        "import type { Baked } from '../folk';\ntype Load = () => Promise<{ default: Baked }>;\nexport const FOLK = {\n" + ''.join(f"  {n}: () => import('./{n}'),\n" for n in have) + "} satisfies Record<string, Load>;\nexport type FolkKey = keyof typeof FOLK;\n")
