# Neon noir asset pipeline (PoC thread 3)

Issue: #67 · Art direction: #49 (neon noir, option C) · Engine: Three.js (`docs/poc/engine-pick.md`, #65)

One night street block, built from code end to end: CC0 photo scans (Poly Haven, ambientCG) plus procedural emissive maps → Blender (as a Python module, headless) for geometry, rig, LODs and **baked lighting** → glTF Transform for **meshopt + KTX2** → a Three.js viewer that loads it the way the game will and checks the budgets.

![Three.js, high tier](report/screenshots/threejs-street.png)

| Three.js viewer (high tier, 1280×720) | Cycles reference (the look target) |
|---|---|
| ![hero](report/screenshots/threejs-hero.png) | ![cycles](report/screenshots/cycles-reference.jpg) |
| ![wide](report/screenshots/threejs-wide.png) | ![hud](report/screenshots/threejs-street-hud.png) |

Scan swap (#79), before (procedural) vs after (CC0 scans), same bake setup and camera: [`report/screenshots/before-after.jpg`](report/screenshots/before-after.jpg). Maps per slot (row 1 procedural, rows 2-4 scan colour / ORM / normal): [`report/screenshots/scan-sheet.jpg`](report/screenshots/scan-sheet.jpg).

## Budget result

`npm run check` (headless Chromium, desktop 1280×720 and a mid-range phone viewport 412×915 at DPR 2.625; exits 1 on a failed budget, so CI can gate on it). Full output: [`report/budget.md`](report/budget.md), [`report/budget.json`](report/budget.json).

| Budget | Slice | Result |
|---|---|---|
| Draw calls < 150 | 32 (mid/high), 19 (low, no bloom), 26 on the phone viewport | PASS |
| GPU memory < 50 MB | 48.7 MB worst case (phone, high tier): textures 18.4 MB (KTX2 stays compressed: ASTC/BC/ETC2), geometry 0.9 MB, render targets 27.9 MB, PMREM 1.5 MB. Procedural build was 48.9 MB; the scans' metal normal maps are 256² to stay under it | PASS, tight |
| First load < 10 MB | 4.17 MB, including the three.js runtime, addons and viewer (gzip) | PASS |
| 60 fps / < 16 ms | Not measured here: headless Chromium renders in software. The perf-harness thread measures devices | n/a |

Render scale is a pixel budget per tier (0.5 / 0.8 / 1.0 megapixels of drawing buffer for low / mid / high), not a DPR cap, so a 3× phone screen cannot blow the GPU budget through render targets. Render targets are the largest item: the composer's half-float ping-pong buffers and bloom mips. If the rendering thread needs more headroom, the cheapest wins are RGBA8 composer targets and a smaller bloom chain, not textures.

## What is in `dist/`

| File | Content | Size |
|---|---|---|
| `street_block.glb` | 44 m street, 2 sidewalks, 10 buildings + 2 vista masses, 2 rooftop billboards, 7 lightbox signs, 5 blade signs, 4 neon tube words (incl. 生存), cables, 18 placed props plus facade AC units. ~20k tris, **11 materials = 11 draws** | 2.3 MB |
| `street_block_lm.ktx2` | 2048² baked irradiance (Cycles, 128 spp, direct + indirect), ETC1S sRGB | 0.5 MB |
| `probe.hdr` | 512×256 equirect reflection probe (RGBE keeps neon > 1.0 for wet reflections) | 0.4 MB |
| `runner.glb` | Hooded runner: hoodie, shades, cyan earpiece (spec #49 user story 20), glowing soles; 16-bone rig, `walk` + `idle`, LOD0/1/2 (100 % / 40 % / 12 % of the triangles) | 0.2 MB |
| `props/*.glb` | Library for instancing in the game, LOD0/1/2 each: street lamp, dumpster, vending machine, bollard, trash bags, cone, AC unit, hydrant, crates | 9-282 KB |

## Pipeline

```
blender/textures.py  ── seeded FFT noise (tileable) ──▶ build/tex/*.png   (31 maps; sources/ overrides slot by slot)
pipeline/scans.py    ── Poly Haven / ambientCG CC0 scans, hash-checked ──▶ replaces the 7 tiling slots in build/tex
blender/build.py     ── bpy 5.3 headless ──▶ build/raw/*.glb + lightmap + probe + Cycles reference
pipeline/optimize.mjs ── dedup, prune, weld, resample, resize, KTX2, meshopt ──▶ dist/
pipeline/check.mjs   ── Playwright + viewer ──▶ report/budget.{json,md} + screenshots, exit 1 on fail
```

| Step | Decision | Why |
|---|---|---|
| Scans | 7 tiling slots from Poly Haven / ambientCG (`sources/scans.json`), 1k PNG, hashes pinned; albedo rescaled to the procedural map's mean luminance; prop-metal normals 256²; puddle layer (roughness 0.04, flat normal) on asphalt and pavers; tiling = real scan size | Photo-real surfaces without re-tuning the night bake; wet neon reflections stay; procedural maps remain the offline fallback |
| Materials | glTF PBR metal-rough: base colour, ORM, normal, emissive (+`KHR_materials_emissive_strength`) | What `GLTFLoader` maps 1:1 to `MeshStandardMaterial` |
| Tiling surfaces | World-space box mapping, metres per repeat stored on the material (`tiling`) | Consistent texel density, no per-object UV work |
| Emissive atlases | Windows 4×4, shops 2×2, signs/billboards one 1024² atlas; all neon tubes share an 8-colour palette texture | All neon is **one** draw; all signs are **one** draw |
| Baked lighting | One 2048² lightmap on UV2 for diffuse-lit surfaces only; emissive faces collapse to one texel; islands averaged to equal density then packed | Night lighting from 25 bake-only lights plus every emissive surface for the cost of one texture fetch |
| Lightmap encoding | `value / lightmapScale`, gamma 2.2, ETC1S sRGB; scale stored in material extras; viewer sets `lightMapIntensity = scale·π` | 8-bit LDR with HDR range, fits the transcoder path |
| Reflections | Baked equirect probe → PMREM; wet asphalt roughness map has puddles at 0.04 | Cheap wet look on every tier; screen-space reflections are the rendering thread's high-tier option |
| Textures | ETC1S for colour/ORM/emissive, UASTC + zstd for normals; normals and ORM at half resolution | Normals were 4.5 of 6.9 MB before halving; GPU memory counts every texel at 1 B (ASTC 4×4) |
| Geometry | `EXT_meshopt_compression` + `KHR_mesh_quantization` | 22.1 MB raw block → 2.3 MB with textures |
| LODs | Blender Decimate (collapse) at 45 % / 15 % (runner 40 % / 12 %), nodes `<name>_LOD0..2` | Same materials and skin as LOD0, so LOD swaps cost no extra draws |
| Rig | 16 bones, deterministic nearest-segment weights (bone heat fails on the hood shell) | Reproducible headless; good enough at street distance |

## Run it

```bash
cd poc/assets
npm install
npm run setup:blender          # venv with bpy 5.3.1 (Blender as a module, ~400 MB), numpy, pillow
npm run build                  # textures (20 s) + scans (download once, 25 s) + Blender incl. bake (~6 min on 4 cores) + optimize (1 min)
npm run check                  # budgets, exit 1 on fail;  npm run shots  also writes screenshots
npm run viewer                 # http://localhost:5180/viewer/index.html?shot=street&q=high
```

Viewer params: `shot=street|hero|wide`, `q=low|mid|high`, `clean` (hide HUD), `still` (freeze rain and animation). Stats are on `window.__stats` for the perf harness.

Coordinates: 1 unit = 1 m. Blender Z-up (street along X, road |y| < 4, sidewalks 4-7, fronts at |y| = 7) exports Y-up, so Blender `(x, y, z)` is three `(x, z, -y)`.

## Characters: hackers, hunters, citizens

`blender/characters.py` builds the cast from the owner's concept sheets ([`concept/`](concept/README.md), which also maps each figure to its game role) in the neon noir look, not the sheets' cartoon style.

![crowd](report/screenshots/cast-crowd.png)

| Hackers | Hunters |
|---|---|
| ![hackers](report/screenshots/cast-hackers.png) | ![hunters](report/screenshots/cast-hunters.png) |
| **Citizens** | **Close-up** |
| ![citizens](report/screenshots/cast-citizens.png) | ![hero](report/screenshots/cast-hero.png) |

| What | Detail |
|---|---|
| Cast | 7 hackers, 8 hunters, 12 citizens, 2 companions (K-9, spider drone): `dist/characters/<id>.glb` |
| Rig | The runner's 16 bones (same names) for all 27 humans; clips `idle`, `walk`, `run` with each figure's carry pose (rifle, deck, laptop, shield, guitar ...) baked in |
| Materials | Five shared materials (`ch_cloth`, `ch_leather`, `ch_armor`, `ch_skin`, `ch_glow`) with neutral PBR detail maps; the hue is vertex colour. Character GLBs ship **without** textures; `materials.glb` (108 KB: colour 256², ORM and normals 128²; they are tiling detail maps) holds them once and the viewer swaps materials by name, so the whole cast costs one texture set on the GPU |
| LODs | Cast: LOD0 ~11k tris, 5 draws; LOD1 32 %; LOD2 12 %, 2 draws (cloth + glow). Citizens (crowd): LOD0 ~4-6k tris, LOD1 28 % with 2 draws, LOD2 10 % with **1 draw** (glow folded into vertex colour) |
| Size | 40-320 KB per character (meshopt, 8-bit normals, crowd LOD2 without UVs), 6.8 MB for all 30 files |
| Viewer | `viewer/cast.html?shot=hackers|hunters|citizens|hero|crowd&q=low|mid|high&clip=idle|walk|run` |

**Budgets in the perf harness** (`perf`, `node runners/chrome.mjs --scene cast-crowd`): the shipping renderer (`poc/render` NeonRenderer, its tiers and memory plan) with 30 actors on its street block, compared with the same scene without characters (`--query chars=0`):

| Profile / tier | Draw calls (< 150) | GPU MB (< 50) | Without characters | First load (< 10 MB) |
|---|---|---|---|---|
| phone low / mid / high / auto | 45 / 47 / 48 / 99 | 16.5 / 23.2 / **28.3** / 21.2 | 11.2 / 17.9 / 23.0 / 17.9 | 3.05 MB |
| desktop low / mid / high / auto | 88 / 90 / 91 / 122 | 20.2 / 24.9 / 28.6 / 24.3 | - / 17.9 / 21.7 / 17.9 | 3.05 MB |

All pass. Characters add ~4.5 MB GPU and ~30-60 draws; they are kept out of the static reflection probe (layer 1), which otherwise re-draws them six times when the auto-scaler rebuilds it.

![harness desktop high](report/screenshots/harness-cast-desktop-high.jpg)

The asset viewer check (`npm run check:cast`, [`report/characters.md`](report/characters.md)) gates draw calls and first load; GPU memory is gated only in the perf harness above, because the viewer still uses the block viewer's older post stack (its GPU column is for reference).

Rebuild: `npm run characters` (Blender ~15 s + optimise ~10 s), then `npm run shots:cast`.

Known limits: figures are built from primitives on a skin-modifier body, so faces and hands are simple (fine at street distance, not for close cut-scenes; a sculpted head is #53); weights are nearest-bone, so long coats stretch a little in `run`; skinned meshes are not instanced, so a crowd costs 1-2 draws per citizen (a baked vertex-animation crowd is the next step past ~60 NPCs on screen).

## Sources and licences

Everything in `dist/` is generated by this repo's scripts and released as CC0-1.0. Fonts (Chakra Petch, IBM Plex Mono, Noto Sans CJK; OFL 1.1) are only rasterised into textures or turned into meshes. Full log: [`LICENSES.md`](LICENSES.md).

Asphalt, pavers, concrete, brick, both painted metals and fabric are CC0 scans from Poly Haven and ambientCG (authors and URLs in `LICENSES.md`). To swap one, change its entry in `sources/scans.json`, run `npm run scans -- --pin` to pin the new hashes, update `LICENSES.md`, rebuild. A PNG named after a slot in `sources/` still overrides everything.

## Known limits and next steps

| Limit | Next step | Owner |
|---|---|---|
| The runner is a skin-modifier figure, not a sculpted character | Detailed head (shades, earpiece, hair, beard) per #53; sculpt or CC0 base mesh | figures |
| The probe also adds diffuse on top of the lightmap (slight double count) | Use the probe for specular only (custom chunk or `envMap` on specular materials only) | rendering thread |
| Neon does not flicker yet (all tubes share one material) | Per-colour flicker via a palette-row uniform; still one draw | rendering thread |
| Lightmap is static; the day/night cycle needs a day bake too | Bake `day` and `night` lightmaps and blend by time of day (2 × 0.5 MB) | rendering thread |
| GPU memory is an estimate from texture, buffer and render-target sizes | Confirm on devices (e.g. Android GPU inspector, Xcode GPU report) in the perf harness | perf thread |
| `blender/build.py` is ~1k lines | Split into `props.py`, `block.py`, `runner.py`, `bake.py` before thread 6 adds to it | this pipeline |
| Shop-window atlas reads as a grey checker | First candidate for a CC0 scan or a better procedural interior | this pipeline |
