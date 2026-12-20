"""CC0 photo scans (Poly Haven, ambientCG) -> slot maps in build/tex.

Runs after blender/textures.py and replaces its procedural tiling maps slot by slot:

    python -I pipeline/scans.py [sources/scans.json] [build/tex] [--pin]

For every slot in sources/scans.json it downloads the scan once into build/scans/<id>/,
verifies it against the pinned md5 (Poly Haven, from their API) or sha256 (ambientCG zip),
and writes <slot>_color.png (sRGB), <slot>_orm.png (R AO, G roughness, B metalness) and
<slot>_normal.png (OpenGL) at the procedural map's resolution, so the rest of the pipeline
(Blender bake, KTX2, budgets) is unchanged. --pin writes the hashes of a first download back
into the manifest.

Per slot it can also
  - tile the scan repeat x repeat times so a puddle layer can span more than one scan,
  - match albedo: scale the scan so its mean linear luminance equals the procedural map's
    (times `match`), which keeps the night exposure the lightmap and bloom were tuned for,
  - steepen normals (`normal_gain`) for surfaces seen at grazing angles,
  - add a wet layer (`wet`): periodic puddles with roughness 0.04, darker albedo, flat normals,
  - shrink the normal map (`normal_res`) where GPU memory is tight,
  - desaturate (`saturation`), or convert to grey (`gray`) for maps that are tinted by a base colour factor (fabric).
Files in sources/ named after a slot (asphalt_color.png ...) still win; those slots are skipped.
Writes build/tex/tiling.json (metres per repeat) for blender/build.py.
"""
import hashlib
import io
import json
import os
import sys
import urllib.request
import zipfile

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
args = [a for a in sys.argv[1:] if not a.startswith("--")]
MANIFEST = args[0] if args else os.path.join(ROOT, "sources", "scans.json")
TEX = args[1] if len(args) > 1 else os.path.join(ROOT, "build", "tex")
CACHE = os.path.join(ROOT, "build", "scans")
PIN = "--pin" in sys.argv
UA = {"User-Agent": "neon-noir-asset-pipeline/1.0"}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return r.read()


def cached(path, url):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        data = get(url)
        with open(path + ".part", "wb") as f:
            f.write(data)
        os.replace(path + ".part", path)
    with open(path, "rb") as f:
        return f.read()


def check(kind, data, want, label):
    got = hashlib.new(kind, data).hexdigest()
    if want and got != want:
        sys.exit(f"{label}: {kind} mismatch (got {got}, pinned {want}); delete build/scans and recheck the source")
    return got


def polyhaven(slot, s):
    """Diffuse, ARM (AO/rough/metal = our ORM packing) and OpenGL normal from the Poly Haven files API."""
    files = json.loads(get(f"https://api.polyhaven.com/files/{s['id']}"))
    out = {}
    for key in ("Diffuse", "arm", "nor_gl"):
        f = files[key][s["res"]]["png"]
        data = cached(os.path.join(CACHE, s["id"], os.path.basename(f["url"])), f["url"])
        got = check("md5", data, s["md5"].get(key), f"{slot}/{key}")
        if got != f["md5"]:
            sys.exit(f"{slot}/{key}: download does not match Poly Haven's md5")
        s["md5"][key] = got
        out[key] = Image.open(io.BytesIO(data))
    return out["Diffuse"], out["arm"], out["nor_gl"]


def ambientcg(slot, s):
    """Color, Roughness, Metalness, AmbientOcclusion, NormalGL from the ambientCG zip."""
    name = f"{s['id']}_{s['res']}.zip"
    data = cached(os.path.join(CACHE, s["id"], name), f"https://ambientcg.com/get?file={name}")
    s["sha256"] = check("sha256", data, s.get("sha256"), slot)
    z = zipfile.ZipFile(io.BytesIO(data))

    def part(tag):
        hit = [n for n in z.namelist() if n.endswith(f"_{tag}.png") and "/" not in n]
        return Image.open(io.BytesIO(z.read(hit[0]))) if hit else None

    color, rough, metal, ao, nrm = (part(t) for t in ("Color", "Roughness", "Metalness", "AmbientOcclusion", "NormalGL"))
    n = color.size[0]
    one = lambda im, v: np.asarray(im.convert("L").resize((n, n), Image.LANCZOS)) if im else np.full((n, n), v, np.uint8)
    arm = Image.fromarray(np.stack([one(ao, 255), one(rough, 128), one(metal, 0)], -1), "RGB")
    return color, arm, nrm


# ---------- image ops (float arrays in [0,1]) ----------

def arr(im, n):
    return np.asarray(im.convert("RGB").resize((n, n), Image.LANCZOS), dtype=np.float64) / 255.0


def lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def enc(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def luma(c_lin):
    return float((c_lin @ np.array([0.2126, 0.7152, 0.0722])).mean())


def fbm(n, beta, seed):
    """Same periodic spectral noise as blender/textures.py."""
    r = np.random.default_rng(seed)
    fx = np.fft.fftfreq(n)[:, None]
    fy = np.fft.fftfreq(n)[None, :]
    f = np.sqrt(fx * fx + fy * fy)
    f[0, 0] = 1.0
    out = np.real(np.fft.ifft2(np.fft.fft2(r.standard_normal((n, n))) * f ** (-beta / 2.0)))
    out -= out.min()
    return out / max(out.max(), 1e-8)


def puddles(n, seed):
    big = fbm(n, 3.2, seed)
    p = np.clip((big - 0.58) * 9, 0, 1)
    # soft periodic edge
    k = max(n // 200, 1)
    for ax in (0, 1):
        p = sum(np.roll(p, d, axis=ax) for d in range(-k, k + 1)) / (2 * k + 1)
    return p


def save(path, a):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), "RGB").save(path, optimize=True)


def build(slot, s):
    color, arm, nrm = (polyhaven if s["library"] == "polyhaven" else ambientcg)(slot, s)
    proc = os.path.join(TEX, f"{slot}_color.png")
    n_out = Image.open(proc).size[0] if os.path.exists(proc) else 1024
    rep = int(s.get("repeat", 1))
    n = max(n_out // rep, 1)
    c, o, m = (np.tile(arr(im, n), (rep, rep, 1)) for im in (color, arm, nrm))
    n = n * rep

    c = lin(c)
    sat = 0.0 if s.get("gray") else s.get("saturation", 1.0)
    if sat != 1.0:  # 0 = grey (maps tinted by a base colour factor), <1 = cooler, neutral night surfaces
        y = (c @ np.array([0.2126, 0.7152, 0.0722]))[..., None]
        c = y + (c - y) * sat
    if s.get("match") and os.path.exists(proc):
        target = luma(lin(arr(Image.open(proc), n))) * s["match"]
        c = c * (target / max(luma(c), 1e-6))

    g = s.get("normal_gain", 1.0)
    if g != 1.0:  # steeper relief for surfaces seen at grazing angles (street); renormalised
        v = m * 2 - 1
        v[..., :2] *= g
        v /= np.linalg.norm(v, axis=-1, keepdims=True)
        m = v * 0.5 + 0.5

    w = s.get("wet", 0)
    if w:
        p = puddles(n, seed=3) * w
        damp = 0.12 * w  # the whole surface is rain-damp, not only the puddles
        c = c * (1 - 0.35 * p[..., None]) * (1 - 0.15 * damp)
        o[..., 1] = np.clip(o[..., 1] * (1 - damp) - 0.9 * p, 0.04, 1)
        flat = np.array([0.5, 0.5, 1.0])
        m = m * (1 - p[..., None]) + flat * p[..., None]

    save(os.path.join(TEX, f"{slot}_color.png"), enc(c))
    save(os.path.join(TEX, f"{slot}_orm.png"), o)
    nr = s.get("normal_res")  # small props: a smaller normal map buys back GPU memory on the phone tier
    if nr and nr < n:
        m = np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((nr, nr), Image.LANCZOS)) / 255.0
    save(os.path.join(TEX, f"{slot}_normal.png"), m)
    return s["scan_m"] * rep


def main():
    man = json.load(open(MANIFEST))
    manual = set(os.listdir(os.path.join(ROOT, "sources")))
    tiling = {}
    for slot, s in man["slots"].items():
        if f"{slot}_color.png" in manual:
            print(f"{slot:12s} sources/ override wins, scan skipped")
            continue
        tiling[slot] = build(slot, s)
        print(f"{slot:12s} {s['library']}:{s['id']} {s['res']}, {tiling[slot]:g} m per repeat")
    with open(os.path.join(TEX, "tiling.json"), "w") as f:
        json.dump(tiling, f, indent=2)
    if PIN:
        with open(MANIFEST, "w") as f:
            f.write(json.dumps(man, indent=2) + "\n")
        print("pinned hashes ->", MANIFEST)


if __name__ == "__main__":
    main()
