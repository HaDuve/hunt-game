"""Procedural, tileable PBR textures for the neon noir street block.

Everything here is generated from a seed, so the output is ours (CC0, see LICENSES.md)
and the pipeline runs offline. Run with the Blender venv python (numpy + Pillow):

    python blender/textures.py build/tex

Each material writes <name>_color.png (sRGB), <name>_orm.png (R occlusion, G roughness,
B metalness, linear), <name>_normal.png (OpenGL +Y tangent space), and for emissive
atlases <name>_emissive.png. Tileable textures use FFT noise, which is periodic by
construction, so they repeat without seams.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "..", "node_modules", "@fontsource")
HEAD_FONT = os.path.join(FONTS, "chakra-petch", "files", "chakra-petch-latin-700-normal.woff")
MONO_FONT = os.path.join(FONTS, "ibm-plex-mono", "files", "ibm-plex-mono-latin-600-normal.woff")

rng = np.random.default_rng(49)


# ---------- noise helpers (all periodic) ----------

def fbm(n, beta=2.0, seed=None, lo=None):
    """Tileable fractal noise in [0,1] via spectral synthesis; beta sets roughness."""
    r = np.random.default_rng(seed) if seed is not None else rng
    white = r.standard_normal((n, n))
    fx = np.fft.fftfreq(n)[:, None]
    fy = np.fft.fftfreq(n)[None, :]
    f = np.sqrt(fx * fx + fy * fy)
    f[0, 0] = 1.0
    amp = f ** (-beta / 2.0)
    if lo is not None:
        amp[f < lo] = 0
    out = np.real(np.fft.ifft2(np.fft.fft2(white) * amp))
    out -= out.min()
    return out / max(out.max(), 1e-8)


def blur_wrap(a, k):
    """Periodic box blur (k pixels)."""
    if k <= 1:
        return a
    out = np.zeros_like(a)
    for dx in range(-k // 2, k // 2 + 1):
        out += np.roll(a, dx, axis=0)
    a = out / (k + (1 - k % 2))
    out = np.zeros_like(a)
    for dy in range(-k // 2, k // 2 + 1):
        out += np.roll(a, dy, axis=1)
    return out / (k + (1 - k % 2))


def normal_from_height(h, strength):
    """Periodic central differences -> OpenGL tangent-space normal map (uint8)."""
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * strength
    nz = np.ones_like(h)
    n = np.stack([-dx, dy, nz], axis=-1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return ((n * 0.5 + 0.5) * 255).astype(np.uint8)


def to8(a):
    return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)


def save_rgb(path, rgb):
    Image.fromarray(to8(rgb), "RGB").save(path, optimize=True)


def save_orm(path, ao, rough, metal):
    save_rgb(path, np.stack([ao, rough, metal], axis=-1))


def tint(gray, c0, c1):
    c0, c1 = np.array(c0)[None, None], np.array(c1)[None, None]
    return c0 + (c1 - c0) * gray[..., None]


def srgb(c):
    """Linear helper: hex string -> sRGB float triple."""
    c = c.lstrip("#")
    return [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]


# ---------- tiling surfaces ----------

def asphalt(out, n=1024):
    """Wet asphalt, 6 m per tile: aggregate, cracks, tar seams and puddles (low roughness)."""
    grain = fbm(n, 0.3, seed=1)
    mid = fbm(n, 2.2, seed=2)
    big = fbm(n, 3.2, seed=3)
    # aggregate speckles
    speck = (fbm(n, 0.0, seed=4) > 0.78).astype(float)
    # cracks: thin ridges of a noise field
    c = fbm(n, 2.6, seed=5)
    crack = np.clip(1 - np.abs(c - 0.5) * 90, 0, 1) * (big > 0.45)
    # puddles: low places of the large-scale field
    puddle = np.clip((big - 0.58) * 9, 0, 1)
    puddle = blur_wrap(puddle, 5)
    height = 0.55 * mid + 0.25 * grain + 0.2 * speck - 0.6 * crack - 0.5 * puddle
    g = 0.11 + 0.06 * mid + 0.05 * speck - 0.06 * crack
    g = g * (1 - 0.35 * puddle)  # wet darkening
    color = tint(g / 0.3, srgb("050608"), srgb("4a4c52"))
    rough = np.clip(0.62 + 0.18 * grain - 0.25 * mid - 0.55 * puddle, 0.04, 1)
    ao = np.clip(1 - 0.6 * crack - 0.15 * (1 - grain), 0, 1)
    save_rgb(f"{out}/asphalt_color.png", color)
    save_orm(f"{out}/asphalt_orm.png", ao, rough, np.zeros_like(ao))
    Image.fromarray(normal_from_height(height * (1 - puddle), 6)).save(f"{out}/asphalt_normal.png")


def pavers(out, n=1024):
    """Concrete sidewalk pavers, 4 m per tile, 0.5 m slabs with grout and wear."""
    tiles = 8
    u = (np.arange(n) / n * tiles)
    fu = u - np.floor(u)
    gx = np.minimum(fu, 1 - fu)[None, :]
    gy = np.minimum(fu, 1 - fu)[:, None]
    grout = np.clip(1 - np.minimum(gx, gy) / 0.025, 0, 1)
    # per-slab tone
    ix = np.floor(u).astype(int)
    slab = rng.uniform(0.85, 1.12, (tiles, tiles))[ix[:, None], ix[None, :]]
    dirt = fbm(n, 2.0, seed=11)
    fine = fbm(n, 0.4, seed=12)
    wet = np.clip((fbm(n, 3.0, seed=13) - 0.5) * 4, 0, 1)
    g = (0.3 * slab + 0.08 * fine - 0.1 * dirt) * (1 - 0.6 * grout) * (1 - 0.3 * wet)
    color = tint(np.clip(g / 0.45, 0, 1), srgb("15161a"), srgb("75767a"))
    rough = np.clip(0.7 + 0.15 * fine - 0.45 * wet + 0.1 * grout, 0.08, 1)
    ao = 1 - 0.55 * grout
    height = 0.6 * (1 - grout) + 0.1 * fine
    save_rgb(f"{out}/pavers_color.png", color)
    save_orm(f"{out}/pavers_orm.png", ao, rough, np.zeros_like(ao))
    Image.fromarray(normal_from_height(height, 4)).save(f"{out}/pavers_normal.png")


def concrete(out, n=1024):
    """Facade concrete, 4 m per tile: 2 m panels, form-tie holes and rain streaks."""
    v = np.arange(n) / n
    pu = (v * 2) % 1
    seam = np.clip(1 - np.minimum(np.minimum(pu, 1 - pu)[None, :], np.minimum(pu, 1 - pu)[:, None]) / 0.006, 0, 1)
    tone = fbm(n, 2.4, seed=21)
    fine = fbm(n, 0.6, seed=22)
    # vertical streaks: noise stretched along Y (rows), drips run down
    s = fbm(n, 1.4, seed=23)
    streak = blur_wrap(np.repeat(s[:1, :], n, axis=0) * 0 + s, 1)
    streak = np.cumsum(np.clip(s - 0.55, 0, 1), axis=0)
    streak = (streak - streak.min()) / max(np.ptp(streak), 1e-6)
    streak = np.clip(np.sin(streak * np.pi * 6) * 0.5 + 0.5, 0, 1) * np.clip((s - 0.4) * 3, 0, 1)
    ties = np.zeros((n, n))
    for i in range(8):
        for j in range(8):
            cy, cx = int((i + 0.5) / 8 * n), int((j + 0.5) / 8 * n)
            ties[cy - 3:cy + 3, cx - 3:cx + 3] = 1
    g = 0.42 + 0.12 * tone + 0.06 * fine - 0.2 * streak - 0.25 * seam - 0.2 * ties
    color = tint(np.clip(g, 0, 1), srgb("0c0d10"), srgb("8a8c92"))
    rough = np.clip(0.85 - 0.25 * streak + 0.1 * fine, 0.2, 1)
    ao = np.clip(1 - 0.5 * seam - 0.6 * ties, 0, 1)
    height = 0.5 * fine + 0.3 * tone - 0.8 * seam - ties
    save_rgb(f"{out}/concrete_color.png", color)
    save_orm(f"{out}/concrete_orm.png", ao, rough, np.zeros_like(ao))
    Image.fromarray(normal_from_height(height, 3)).save(f"{out}/concrete_normal.png")


def brick(out, n=1024):
    """Dark soot-stained brick, 2 m per tile (32 courses)."""
    rows, cols = 32, 8
    y = np.arange(n) / n * rows
    x = np.arange(n) / n * cols
    ry = np.floor(y).astype(int)
    xs = x[None, :] + 0.5 * (ry[:, None] % 2)
    fx = xs - np.floor(xs)
    fy = (y - np.floor(y))[:, None]
    mortar = np.clip(1 - np.minimum(np.minimum(fx, 1 - fx) / 0.05, np.minimum(fy, 1 - fy) / 0.12), 0, 1)
    bid = (np.floor(xs).astype(int) % cols) + ry[:, None] * cols
    tone = rng.uniform(0.6, 1.2, rows * cols)[bid]
    soot = fbm(n, 2.6, seed=31)
    fine = fbm(n, 0.5, seed=32)
    base = np.stack([0.32 * tone, 0.13 * tone, 0.1 * tone], -1)
    base = base * (0.75 + 0.4 * fine[..., None]) * (1 - 0.6 * soot[..., None])
    mort = np.array(srgb("2a2a2c"))[None, None] * (0.8 + 0.3 * fine[..., None])
    color = base * (1 - mortar[..., None]) + mort * mortar[..., None]
    rough = np.clip(0.8 + 0.1 * fine - 0.3 * soot * 0.5, 0, 1)
    ao = 1 - 0.6 * mortar
    height = (1 - mortar) * 0.7 + 0.2 * fine
    save_rgb(f"{out}/brick_color.png", color)
    save_orm(f"{out}/brick_orm.png", ao, rough, np.zeros_like(ao))
    Image.fromarray(normal_from_height(height, 5)).save(f"{out}/brick_normal.png")


def metal(out, name, base_hex, n=512, metalness=0.0, rough0=0.45):
    """Painted metal with scratches (dumpsters, lamp posts, AC units), 2 m per tile."""
    fine = fbm(n, 0.4, seed=41)
    rust = np.clip((fbm(n, 2.4, seed=42) - 0.62) * 4, 0, 1)
    sc = fbm(n, 1.0, seed=43)
    scratch = np.clip(1 - np.abs(sc - 0.5) * 120, 0, 1) * (fine > 0.4)
    c = np.array(srgb(base_hex))[None, None] * (0.85 + 0.2 * fine[..., None])
    rustc = np.array(srgb("3a1d10"))[None, None]
    bare = np.array(srgb("8a8a8a"))[None, None]
    color = c * (1 - rust[..., None]) + rustc * rust[..., None]
    color = color * (1 - scratch[..., None]) + bare * scratch[..., None]
    rough = np.clip(rough0 + 0.15 * fine + 0.4 * rust - 0.2 * scratch, 0.05, 1)
    met = np.clip(metalness + scratch, 0, 1) * (1 - rust)
    save_rgb(f"{out}/{name}_color.png", color)
    save_orm(f"{out}/{name}_orm.png", np.ones_like(fine), rough, met)
    Image.fromarray(normal_from_height(0.3 * fine - 0.6 * scratch + 0.4 * rust, 3)).save(f"{out}/{name}_normal.png")


def fabric(out, n=256):
    """Hoodie knit + denim weave for the character (0.25 m per tile)."""
    y, x = np.mgrid[0:n, 0:n] / n
    knit = (np.sin(x * np.pi * 2 * 48) * np.sin(y * np.pi * 2 * 64)) * 0.5 + 0.5
    fine = fbm(n, 0.8, seed=51)
    save_rgb(f"{out}/fabric_color.png", np.stack([0.85 + 0.15 * fine] * 3, -1))
    save_orm(f"{out}/fabric_orm.png", 1 - 0.3 * (1 - knit), 0.85 + 0.1 * fine, np.zeros_like(fine))
    Image.fromarray(normal_from_height(0.6 * knit + 0.3 * fine, 1.5)).save(f"{out}/fabric_normal.png")


# ---------- atlases (emissive) ----------

def windows(out, n=512):
    """4x4 window atlas: warm and cool lit rooms, blinds, TV glow and dark glass."""
    cells = 4
    cs = n // cells
    color = np.zeros((n, n, 3))
    emis = np.zeros((n, n, 3))
    orm = np.zeros((n, n, 3))
    kinds = ["dark", "dark", "warm", "cool", "blinds", "dark", "tv", "warm",
             "dark", "magenta", "dark", "cool", "blinds", "dark", "warm", "dark"]
    for k, kind in enumerate(kinds):
        i, j = divmod(k, cells)
        sl = (slice(i * cs, (i + 1) * cs), slice(j * cs, (j + 1) * cs))
        f = fbm(cs, 2.0, seed=60 + k)
        y = np.linspace(0, 1, cs)[:, None] * np.ones((1, cs))
        frame = np.zeros((cs, cs))
        b = 6
        frame[:b], frame[-b:], frame[:, :b], frame[:, -b:] = 1, 1, 1, 1
        frame[:, cs // 2 - 2:cs // 2 + 2] = 1  # mullion
        glass = np.array(srgb("0b0e14")) + 0.05 * f[..., None]
        light = {
            "warm": srgb("ffb36b"), "cool": srgb("a9d8ff"), "tv": srgb("4fa0ff"),
            "magenta": srgb("ff3fb0"), "blinds": srgb("ffd59a"),
        }.get(kind)
        e = np.zeros((cs, cs, 3))
        if light is not None:
            room = 0.35 + 0.65 * (1 - y) * (0.6 + 0.4 * f)
            if kind == "blinds":
                room *= (np.sin(y * np.pi * 2 * 14) > 0.2) * 0.9 + 0.1
            if kind == "tv":
                room *= 0.4 + 0.6 * (fbm(cs, 0.2, seed=70 + k) > 0.5)
            # silhouettes of furniture at the bottom third
            room *= 1 - 0.85 * (y > 0.72) * (f > 0.45)
            e = np.array(light)[None, None] * room[..., None]
        e *= (1 - frame[..., None])
        color[sl] = glass * (1 - frame[..., None]) + np.array(srgb("1b1c20")) * frame[..., None]
        emis[sl] = e
        orm[sl] = np.stack([np.ones((cs, cs)), 0.08 + 0.7 * frame, 0.6 * frame], -1)
    save_rgb(f"{out}/windows_color.png", color)
    save_rgb(f"{out}/windows_emissive.png", emis)
    save_rgb(f"{out}/windows_orm.png", orm)


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.truetype("DejaVuSans-Bold.ttf", size)


def glow_text(img, xy, text, f, col, anchor="mm", blur=6):
    layer = Image.new("RGB", img.size, (0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.text(xy, text, font=f, fill=col, anchor=anchor)
    halo = layer.filter(ImageFilter.GaussianBlur(blur))
    core = Image.new("RGB", img.size, (0, 0, 0))
    ImageDraw.Draw(core).text(xy, text, font=f, fill=tuple(min(255, int(c * 0.5 + 140)) for c in col), anchor=anchor)
    out = np.asarray(img, float) + np.asarray(halo, float) * 0.9 + np.asarray(core, float)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def signs(out, n=1024):
    """Signage atlas (emissive lightboxes + billboards). Fictional brands only.

    Layout (u, v from top-left, in 1/4 units):
      row 0      : billboard A (4x1)
      row 1      : billboard B (4x1)
      row 2      : 4 square lightboxes
      row 3      : 2 vertical blade-sign faces split as 8 narrow strips + shop fascias
    """
    img = Image.new("RGB", (n, n), (0, 0, 0))
    q = n // 4
    d = ImageDraw.Draw(img)
    H = lambda s: font(HEAD_FONT, s)
    M = lambda s: font(MONO_FONT, s)
    # billboard A: gradient sky ad
    g = np.linspace(0, 1, n)[None, :, None]
    ba = (np.array(srgb("2a0b4a")) * (1 - g) + np.array(srgb("ff2e88")) * g) * np.ones((q, 1, 3)) * 255 * 0.75
    img.paste(Image.fromarray(ba.astype(np.uint8)), (0, 0))
    img = glow_text(img, (n * 0.36, q * 0.45), "KAGE SYNTH", H(int(q * 0.42)), (255, 230, 250))
    img = glow_text(img, (n * 0.36, q * 0.82), "FEEL NOTHING. FASTER.", M(int(q * 0.14)), (120, 255, 255), blur=3)
    d = ImageDraw.Draw(img)
    d.ellipse([n * 0.74, q * 0.1, n * 0.74 + q * 0.8, q * 0.9], fill=(255, 210, 90))
    d.ellipse([n * 0.77, q * 0.18, n * 0.77 + q * 0.64, q * 0.82], fill=(255, 120, 60))
    # billboard B: cyan corp ad
    bb = (np.array(srgb("021a24")) * (1 - g) + np.array(srgb("00b7c9")) * g * 0.6) * np.ones((q, 1, 3)) * 255
    img.paste(Image.fromarray(bb.astype(np.uint8)), (0, q))
    img = glow_text(img, (n * 0.5, q * 1.42), "OMNIVEIL", H(int(q * 0.5)), (180, 255, 255))
    img = glow_text(img, (n * 0.5, q * 1.82), "WE SEE YOU SAFELY  //  DISTRICT 7", M(int(q * 0.11)), (255, 190, 80), blur=3)
    # 4 lightboxes
    boxes = [("24H", (255, 60, 150), (30, 0, 18)), ("RAMEN", (255, 180, 60), (30, 12, 0)),
             ("PHARMA", (60, 255, 170), (0, 25, 14)), ("HOTEL", (120, 160, 255), (5, 8, 32))]
    for i, (t, c, bg) in enumerate(boxes):
        x0, y0 = i * q, 2 * q
        ImageDraw.Draw(img).rectangle([x0 + 4, y0 + 4, x0 + q - 4, y0 + q - 4], fill=bg, outline=c, width=6)
        img = glow_text(img, (x0 + q / 2, y0 + q / 2), t, H(int(q * (0.42 if len(t) < 4 else 0.24))), c)
    # row 3: vertical blade signs (each a q/2 x q strip), text stacked
    blades = [("BAR", (255, 70, 200)), ("NOIR", (0, 230, 255)), ("CAFE", (255, 170, 40)), ("LIVE", (180, 90, 255)),
              ("ARC", (60, 255, 140)), ("VAPE", (255, 60, 80)), ("TATT", (0, 200, 255)), ("SOBA", (255, 230, 120))]
    for i, (t, c) in enumerate(blades):
        x0, y0 = i * q // 2, 3 * q
        ImageDraw.Draw(img).rectangle([x0 + 3, y0 + 3, x0 + q // 2 - 3, y0 + q - 3], fill=(8, 6, 14), outline=c, width=4)
        fs = H(int(q * 0.2))
        for k, ch in enumerate(t):
            img = glow_text(img, (x0 + q / 4, y0 + q * (0.16 + 0.225 * k)), ch, fs, c, blur=4)
    img.save(f"{out}/signs_emissive.png", optimize=True)
    # base colour of the sign faces: the same, darkened (unlit look by day)
    dim = (np.asarray(img, float) * 0.35).astype(np.uint8)
    Image.fromarray(dim).save(f"{out}/signs_color.png", optimize=True)


def shopfronts(out, n=512):
    """2x2 shop interior atlas seen through glass: shelves, counters, light."""
    img = np.zeros((n, n, 3))
    cs = n // 2
    tones = [srgb("fff2d0"), srgb("bff6ff"), srgb("ffc2e8"), srgb("d8ffcf")]
    for k in range(4):
        i, j = divmod(k, 2)
        f = fbm(cs, 1.4, seed=80 + k)
        y = np.linspace(0, 1, cs)[:, None] * np.ones((1, cs))
        x = np.linspace(0, 1, cs)[None, :] * np.ones((cs, 1))
        shelves = ((np.sin(y * np.pi * 2 * 5) > 0.75) * 0.5 + (np.sin(x * np.pi * 2 * 12) > 0.2) * (f > 0.5) * 0.4)
        lightfall = 0.35 + 0.65 * np.exp(-((y - 0.05) ** 2) * 3)
        tile = np.array(tones[k])[None, None] * (lightfall * (0.6 + 0.4 * shelves) * (0.7 + 0.3 * f))[..., None]
        tile[int(cs * 0.78):] *= 0.35  # counter
        tile[:, :5] = tile[:, -5:] = tile[:5] = tile[-5:] = 0.02
        img[i * cs:(i + 1) * cs, j * cs:(j + 1) * cs] = tile
    save_rgb(f"{out}/shop_emissive.png", img)
    save_rgb(f"{out}/shop_color.png", img * 0.15)


def neon_palette(out):
    """8 neon colours as 8x8 cells; tubes point their UVs at one cell (one draw for all neon)."""
    cols = ["ff2e88", "00e5ff", "ffb000", "9b5cff", "ff2b3a", "39ff88", "ffffff", "ff6a00"]
    a = np.zeros((8, 64, 3))
    for i, c in enumerate(cols):
        a[:, i * 8:(i + 1) * 8] = srgb(c)
    save_rgb(f"{out}/neon_emissive.png", a)
    save_rgb(f"{out}/neon_color.png", a * 0.4)
    return cols


def props_palette(out):
    """Flat colours for small props (trash bags, cones, crates): 8 cells, 64x8."""
    cols = ["101114", "1c2a1f", "ff5a1f", "e8e4da", "2b3140", "4a3a28", "c9a227", "151a30"]
    a = np.zeros((8, 64, 3))
    for i, c in enumerate(cols):
        a[:, i * 8:(i + 1) * 8] = srgb(c)
    save_rgb(f"{out}/plastic_color.png", a)
    return cols


# ---------- characters (neutral greys: each character tints them with vertex colour) ----------

def leather(out, n=256):
    """Coat / boot / glove leather: grain + creases, light grey so COLOR_0 sets the hue (0.3 m per tile)."""
    grain = fbm(n, 0.2, seed=61)
    crease = np.clip(1 - np.abs(fbm(n, 1.6, seed=62) - 0.5) * 18, 0, 1)
    tone = 0.78 + 0.12 * fbm(n, 2.2, seed=63) - 0.1 * crease
    save_rgb(f"{out}/leather_color.png", np.stack([tone] * 3, -1))
    save_orm(f"{out}/leather_orm.png", 1 - 0.25 * crease, np.clip(0.38 + 0.18 * grain + 0.2 * crease, 0, 1), np.zeros_like(grain))
    Image.fromarray(normal_from_height(0.5 * grain - 0.8 * crease, 2.0)).save(f"{out}/leather_normal.png")


def armor(out, n=512):
    """Hard-surface plates: panel seams, bolts, edge wear and a carbon weave in the recesses (0.5 m per tile)."""
    y, x = np.mgrid[0:n, 0:n] / n
    cell = 8
    gx, gy = (x * cell) % 1, (y * cell / 2) % 1
    seam = ((gx < 0.02) | (gy < 0.02)).astype(float)
    bolt = (((gx - 0.08) ** 2 + (gy - 0.08) ** 2) < 0.0012).astype(float)
    weave = ((np.sin(x * np.pi * 2 * 96) * np.sin(y * np.pi * 2 * 96)) > 0).astype(float)
    wear = np.clip((fbm(n, 1.2, seed=71) - 0.6) * 5, 0, 1)
    fine = fbm(n, 0.3, seed=72)
    tone = 0.82 + 0.08 * fine - 0.35 * seam + 0.1 * wear
    save_rgb(f"{out}/armor_color.png", np.stack([np.clip(tone, 0, 1)] * 3, -1))
    save_orm(f"{out}/armor_orm.png", 1 - 0.5 * seam, np.clip(0.32 + 0.12 * fine + 0.25 * seam - 0.12 * wear + 0.05 * weave, 0.08, 1),
             np.clip(0.35 + 0.5 * wear + 0.4 * bolt, 0, 1))
    Image.fromarray(normal_from_height(-1.2 * seam + 0.8 * bolt + 0.15 * fine + 0.05 * weave, 3)).save(f"{out}/armor_normal.png")


def skin(out, n=256):
    """Skin micro detail: pores and blotches; tone comes from vertex colour (0.12 m per tile)."""
    pores = fbm(n, 0.1, seed=81)
    blotch = fbm(n, 2.4, seed=82)
    tone = 0.86 + 0.08 * blotch + 0.03 * pores
    save_rgb(f"{out}/skin_color.png", np.stack([tone, tone * 0.97, tone * 0.95], -1))
    save_orm(f"{out}/skin_orm.png", np.ones_like(pores), np.clip(0.5 + 0.12 * pores - 0.05 * blotch, 0, 1), np.zeros_like(pores))
    Image.fromarray(normal_from_height(0.3 * pores + 0.05 * blotch, 1.0)).save(f"{out}/skin_normal.png")


def main(out):
    os.makedirs(out, exist_ok=True)
    asphalt(out); pavers(out); concrete(out); brick(out)
    metal(out, "metal_green", "1f3b33", rough0=0.5)
    metal(out, "metal_dark", "2a2c30", metalness=0.6, rough0=0.35)
    fabric(out); windows(out); signs(out); shopfronts(out)
    neon_palette(out); props_palette(out)
    leather(out); armor(out); skin(out)
    # CC0 scans (Poly Haven, ambientCG) override procedural maps slot by slot; log them in LICENSES.md
    src = os.path.join(HERE, "..", "sources")
    if os.path.isdir(src):
        for f in sorted(os.listdir(src)):
            if f.endswith(".png"):
                Image.open(os.path.join(src, f)).convert("RGB").save(os.path.join(out, f))
                print("override from sources/:", f)
    print("textures ->", out, len(os.listdir(out)), "files")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "build/tex")
