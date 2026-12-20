"""Neon noir street block: geometry, materials, baked lighting and GLB export.

Runs headless on Blender as a Python module (pip install bpy==5.3.1), no GUI needed:

    python blender/build.py --out build/raw --tex build/tex [--lm 2048] [--samples 128] [--quick]

Outputs (all raw, uncompressed; pipeline/optimize.mjs compresses them):
    build/raw/street_block.glb        merged static block, one primitive per material, UV2 = lightmap
    build/raw/street_block_lm.png     baked irradiance (sRGB-encoded, scaled by LM_MAX in material extras)
    build/raw/probe.hdr               baked equirect reflection probe from the street centre
    build/raw/props/<name>.glb        prop library, each with <name>_LOD0..2 nodes
    build/raw/runner.glb              hooded runner, skinned, LOD0..2, "walk" and "idle" clips
    build/raw/reference.png           Cycles path-traced reference frame (the look target)

Units are metres. Blender is Z-up; the glTF exporter writes Y-up. The street runs along X,
the road spans y in [-4, 4], sidewalks |y| in [4, 7], building fronts at |y| = 7.
"""
import argparse
import math
import json
import os
import random
import sys

import bpy  # noqa: must come before bmesh/mathutils
import bmesh
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
FONTS = os.path.join(ROOT, "node_modules", "@fontsource")
HEAD_FONT = os.path.join(FONTS, "chakra-petch", "files", "chakra-petch-latin-700-normal.woff")
CJK_FONT = os.path.join(bpy.utils.resource_path("LOCAL"), "datafiles", "fonts", "Noto Sans CJK Regular.woff2")

NEON = {"magenta": 0, "cyan": 1, "amber": 2, "violet": 3, "red": 4, "green": 5, "white": 6, "orange": 7}
NEON_HEX = ["ff2e88", "00e5ff", "ffb000", "9b5cff", "ff2b3a", "39ff88", "ffffff", "ff6a00"]
PLASTIC = {"black": 0, "darkgreen": 1, "orange": 2, "white": 3, "slate": 4, "brown": 5, "yellow": 6, "navy": 7}

# metres per texture repeat for the box-mapped tiling materials
TILE = {"asphalt": 6.0, "pavers": 4.0, "concrete": 4.0, "brick": 2.0, "metal_green": 2.0, "metal_dark": 2.0,
        "fabric": 0.25, "denim": 0.25}

R = random.Random(49)


def hexcol(h, a=1.0):
    h = h.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, a)


# ---------------------------------------------------------------- scene + materials

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.system = "METRIC"
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    w = bpy.data.worlds.new("night")
    s.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value = hexcol("0a0f1e")  # overcast night, city glow
    bg.inputs[1].default_value = 0.6
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Punchy" if "AgX - Punchy" in [i.identifier for i in s.view_settings.bl_rna.properties["look"].enum_items] else "None"


MATS = {}


def img(tex, name, colorspace):
    path = os.path.join(tex, name)
    if not os.path.exists(path):
        return None
    im = bpy.data.images.load(path, check_existing=True)
    im.colorspace_settings.name = colorspace
    return im


def material(name, tex, *, color=None, rough=0.5, metal=0.0, emissive=None, emis_strength=0.0,
             orm=True, normal=True, base_factor=None, uv_tiling=True):
    """Principled material wired the way the glTF exporter understands (base colour, ORM, normal, emissive)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    key = color or name
    c = img(tex, f"{key}_color.png", "sRGB")
    if c:
        n = nt.nodes.new("ShaderNodeTexImage"); n.image = c
        if base_factor:
            mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"
            mix.inputs["Factor"].default_value = 1.0
            nt.links.new(n.outputs[0], mix.inputs["A"]); mix.inputs["B"].default_value = hexcol(base_factor)
            nt.links.new(mix.outputs["Result"], p.inputs["Base Color"])
        else:
            nt.links.new(n.outputs[0], p.inputs["Base Color"])
    elif base_factor:
        p.inputs["Base Color"].default_value = hexcol(base_factor)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    o = img(tex, f"{key}_orm.png", "Non-Color") if orm else None
    if o:
        n = nt.nodes.new("ShaderNodeTexImage"); n.image = o
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(n.outputs[0], sep.inputs[0])
        nt.links.new(sep.outputs[1], p.inputs["Roughness"])
        nt.links.new(sep.outputs[2], p.inputs["Metallic"])
    nm = img(tex, f"{key}_normal.png", "Non-Color") if normal else None
    if nm:
        n = nt.nodes.new("ShaderNodeTexImage"); n.image = nm
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(n.outputs[0], nmap.inputs["Color"])
        nt.links.new(nmap.outputs[0], p.inputs["Normal"])
    if emissive:
        e = img(tex, f"{emissive}_emissive.png", "sRGB")
        n = nt.nodes.new("ShaderNodeTexImage"); n.image = e
        nt.links.new(n.outputs[0], p.inputs["Emission Color"])
        p.inputs["Emission Strength"].default_value = emis_strength
    m["tiling"] = TILE.get(name, 0)
    MATS[name] = m
    return m


def build_materials(tex):
    material("asphalt", tex)
    material("pavers", tex)
    material("concrete", tex)
    material("brick", tex)
    material("metal_green", tex)
    material("metal_dark", tex)
    material("windows", tex, emissive="windows", emis_strength=1.2, normal=False)
    material("signs", tex, emissive="signs", emis_strength=1.6, orm=False, normal=False, rough=0.3)
    material("shop", tex, emissive="shop", emis_strength=1.0, orm=False, normal=False, rough=0.1)
    material("neon", tex, emissive="neon", emis_strength=6.0, orm=False, normal=False, rough=0.2)
    material("plastic", tex, orm=False, normal=False, rough=0.55)
    # character
    material("hoodie", tex, color="fabric", base_factor="2b2d33")
    material("denim", tex, color="fabric", base_factor="1d2a44")
    material("skin", tex, color="none", orm=False, normal=False, base_factor="7a5544", rough=0.55)
    material("sneaker", tex, color="none", orm=False, normal=False, base_factor="d8d8d0", rough=0.6)
    material("shades", tex, color="none", orm=False, normal=False, base_factor="050507", rough=0.08, metal=0.9)


# ---------------------------------------------------------------- mesh helpers

def new_obj(name, bm, mat):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")  # every part carries UVMap so joins keep atlas UVs
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if isinstance(mat, (list, tuple)):
        for m in mat:
            me.materials.append(MATS[m])
    else:
        me.materials.append(MATS[mat])
    return ob


def box(name, size, loc, mat, rot_z=0.0, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect="EDGES")
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(rot_z, 3, "Z"), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(loc), verts=bm.verts)
    return new_obj(name, bm, mat)


def cyl(name, r, h, loc, mat, seg=12, r2=None, axis="Z"):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if axis == "X":
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"), verts=bm.verts)
    elif axis == "Y":
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(loc), verts=bm.verts)
    return new_obj(name, bm, mat)


def quad(name, corners, mat, uv):
    """A single quad with explicit UVs (u0, v0, u1, v1) in Blender UV space (v up)."""
    bm = bmesh.new()
    vs = [bm.verts.new(c) for c in corners]
    f = bm.faces.new(vs)
    lay = bm.loops.layers.uv.new("UVMap")
    u0, v0, u1, v1 = uv
    for loop, t in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
        loop[lay].uv = t
    return new_obj(name, bm, mat)


def atlas_uv(col, row, cols, rows, inset=0.004):
    """UV rect of atlas cell (col,row) counted from the image top-left."""
    u0 = col / cols + inset; u1 = (col + 1) / cols - inset
    v1 = 1 - row / rows - inset; v0 = 1 - (row + 1) / rows + inset
    return (u0, v0, u1, v1)


def palette_uv(ob, idx):
    """Point every UV of ob at the centre of palette cell idx (8 cells across, 64x8 texture)."""
    me = ob.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    u = (idx + 0.5) / 8
    for d in me.uv_layers[0].data:
        d.uv = (u, 0.5)


def box_uv(ob):
    """World-space box mapping for tiling materials; scale comes from the material's tiling (m per repeat)."""
    me = ob.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    uvl = me.uv_layers[0].data
    mw = ob.matrix_world
    for poly in me.polygons:
        mat = me.materials[poly.material_index] if me.materials else None
        t = (mat.get("tiling", 0) if mat else 0) or 0
        if not t:
            continue
        n = poly.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in poly.loop_indices:
            p = mw @ me.vertices[me.loops[li].vertex_index].co
            if ax == 2:
                uv = (p.x, p.y)
            elif ax == 1:
                uv = (p.x, p.z)
            else:
                uv = (p.y, p.z)
            uvl[li].uv = (uv[0] / t, uv[1] / t)


def tube_curve(name, pts, radius, mat_idx, closed=False, res=6):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = 1
    cu.resolution_u = res
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    sp.use_cyclic_u = closed
    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)
    return to_mesh(ob, "neon", mat_idx)


def to_mesh(ob, mat, palette_idx=None):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.view_layer.objects.active
    ob.data.materials.clear()
    ob.data.materials.append(MATS[mat])
    if palette_idx is not None:
        palette_uv(ob, palette_idx)
    return ob


def neon_text(name, text, loc, size, color, rot=(math.pi / 2, 0, 0), font=HEAD_FONT, radius=0.018):
    """Text as glowing tubes: the glyph outline is bevelled into a round tube, like bent glass neon."""
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = text
    try:
        cu.font = bpy.data.fonts.load(font, check_existing=True)
    except RuntimeError:
        pass
    cu.size = size
    cu.align_x = "CENTER"; cu.align_y = "CENTER"
    cu.fill_mode = "NONE"
    cu.bevel_depth = radius
    cu.bevel_resolution = 1
    cu.resolution_u = 3
    ob = bpy.data.objects.new(name, cu)
    ob.location = loc
    ob.rotation_euler = rot
    bpy.context.scene.collection.objects.link(ob)
    ob = to_mesh(ob, "neon", NEON[color])
    return ob


def join(objs, name):
    objs = [o for o in objs if o]
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    return ob


def apply_all(ob):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


BAKE_LIGHTS = []


def bake_light(kind, loc, color, power, radius=0.1, rot=None, spot=None):
    """A light that only exists for the bake and the reference render; it is not exported."""
    ld = bpy.data.lights.new(f"L{len(BAKE_LIGHTS)}", kind)
    ld.color = hexcol(color)[:3]
    ld.energy = power
    if kind in ("POINT", "SPOT"):
        ld.shadow_soft_size = radius
    if kind == "SPOT" and spot:
        ld.spot_size = spot
        ld.spot_blend = 0.6
    if kind == "AREA":
        ld.size = radius
    ob = bpy.data.objects.new(ld.name, ld)
    ob.location = loc
    if rot:
        ob.rotation_euler = rot
    bpy.context.scene.collection.objects.link(ob)
    BAKE_LIGHTS.append(ob)
    return ob


# ---------------------------------------------------------------- props (also exported as a library)

def prop_street_lamp():
    parts = [cyl("pole", 0.07, 6.0, (0, 0, 3.0), "metal_dark", seg=10, r2=0.05),
             cyl("base", 0.14, 0.5, (0, 0, 0.25), "metal_dark", seg=10),
             box("arm", (0.08, 1.6, 0.08), (0, -0.8, 5.95), "metal_dark"),
             box("head", (0.35, 0.7, 0.12), (0, -1.55, 5.9), "metal_dark", bevel=0.02)]
    lens = box("lens", (0.28, 0.6, 0.02), (0, -1.55, 5.83), "neon")
    palette_uv(lens, NEON["white"])
    parts.append(lens)
    return parts


def prop_dumpster():
    body = box("body", (1.8, 1.0, 1.1), (0, 0, 0.65), "metal_green", bevel=0.03)
    lid = box("lid", (1.84, 1.08, 0.06), (0, 0.04, 1.25), "plastic", rot_z=0)
    lid.rotation_euler = (math.radians(-6), 0, 0)
    palette_uv(lid, PLASTIC["black"])
    rim = box("rim", (1.9, 0.08, 0.1), (0, -0.52, 1.1), "metal_green")
    wheels = [cyl(f"w{i}", 0.08, 0.06, (x, y, 0.08), "plastic", seg=8, axis="X") for i, (x, y) in
              enumerate([(-0.75, -0.4), (0.75, -0.4), (-0.75, 0.4), (0.75, 0.4)])]
    for w in wheels:
        palette_uv(w, PLASTIC["black"])
    return [body, lid, rim, *wheels]


def prop_vending():
    body = box("body", (0.95, 0.8, 1.9), (0, 0, 0.95), "metal_dark", bevel=0.02)
    face = quad("face", [(-0.4, -0.405, 0.35), (0.4, -0.405, 0.35), (0.4, -0.405, 1.8), (-0.4, -0.405, 1.8)],
                "shop", atlas_uv(1, 0, 2, 2))
    slot = box("slot", (0.6, 0.05, 0.18), (0, -0.41, 0.22), "plastic")
    palette_uv(slot, PLASTIC["black"])
    strip = box("strip", (0.9, 0.02, 0.03), (0, -0.415, 1.86), "neon")
    palette_uv(strip, NEON["cyan"])
    return [body, face, slot, strip]


def prop_bollard():
    b = cyl("b", 0.1, 0.95, (0, 0, 0.475), "metal_dark", seg=10)
    cap = cyl("cap", 0.105, 0.06, (0, 0, 0.8), "plastic", seg=10)
    palette_uv(cap, PLASTIC["yellow"])
    return [b, cap]


def prop_trash_bags():
    out = []
    for i in range(4):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.3)
        for v in bm.verts:
            v.co.z *= 0.75
            v.co *= 1 + 0.12 * math.sin(v.co.x * 17 + i) * math.cos(v.co.y * 13 + i * 2)
        ang = i * 1.7
        bmesh.ops.translate(bm, vec=Vector((math.cos(ang) * 0.35 * (i > 0), math.sin(ang) * 0.35 * (i > 0), 0.22 + 0.25 * (i == 3))), verts=bm.verts)
        ob = new_obj(f"bag{i}", bm, "plastic")
        palette_uv(ob, PLASTIC["black"] if i % 2 == 0 else PLASTIC["slate"])
        out.append(ob)
    return out


def prop_cone():
    c = cyl("cone", 0.16, 0.7, (0, 0, 0.38), "plastic", seg=12, r2=0.025)
    palette_uv(c, PLASTIC["orange"])
    band = cyl("band", 0.11, 0.1, (0, 0, 0.45), "plastic", seg=12, r2=0.09)
    palette_uv(band, PLASTIC["white"])
    base = box("base", (0.42, 0.42, 0.04), (0, 0, 0.02), "plastic")
    palette_uv(base, PLASTIC["black"])
    return [c, band, base]


def prop_ac_unit():
    b = box("ac", (0.8, 0.45, 0.55), (0, 0, 0), "metal_dark", bevel=0.015)
    fan = cyl("fan", 0.18, 0.02, (0.12, -0.23, 0), "plastic", seg=12, axis="Y")
    palette_uv(fan, PLASTIC["black"])
    return [b, fan]


def prop_hydrant():
    body = cyl("h", 0.12, 0.6, (0, 0, 0.3), "plastic", seg=10)
    top = cyl("t", 0.13, 0.12, (0, 0, 0.66), "plastic", seg=10, r2=0.05)
    nozzle = cyl("n", 0.05, 0.36, (0, 0, 0.42), "plastic", seg=8, axis="X")
    for o in (body, top, nozzle):
        palette_uv(o, PLASTIC["yellow"])
    return [body, top, nozzle]


def prop_crates():
    out = []
    for i, (x, y, z, r) in enumerate([(0, 0, 0.2, 0.1), (0.5, 0.05, 0.2, -0.2), (0.2, 0.0, 0.6, 0.35)]):
        c = box(f"crate{i}", (0.45, 0.45, 0.4), (x, y, z), "plastic", rot_z=r, bevel=0.02)
        palette_uv(c, [PLASTIC["navy"], PLASTIC["darkgreen"], PLASTIC["navy"]][i])
        out.append(c)
    return out


PROPS = {"street_lamp": prop_street_lamp, "dumpster": prop_dumpster, "vending_machine": prop_vending,
         "bollard": prop_bollard, "trash_bags": prop_trash_bags, "traffic_cone": prop_cone,
         "ac_unit": prop_ac_unit, "hydrant": prop_hydrant, "crates": prop_crates}


def place(name, loc, rot=0.0):
    parts = PROPS[name]()
    ob = join(parts, f"{name}@{loc[0]:.1f},{loc[1]:.1f}")
    ob.rotation_euler = (0, 0, rot)
    ob.location = loc
    apply_all(ob)
    box_uv(ob)
    return ob


# ---------------------------------------------------------------- the block

def building(x0, width, height, side, kind, idx):
    """One building on the north (side=-1, fronts at y=-7) or south (side=+1, y=+7) of the street."""
    fy = 7.0 * side          # front plane
    depth = 8.0
    cx = x0 + width / 2
    out = []
    wall = "brick" if kind == "brick" else "concrete"
    out.append(box(f"b{idx}", (width, depth, height), (cx, fy + side * depth / 2, height / 2), wall))
    # parapet
    out.append(box(f"par{idx}", (width + 0.2, 0.3, 0.8), (cx, fy + side * 0.1, height + 0.4), "concrete"))
    sgn = -side  # direction from facade towards the street
    # ground floor: fascia + recessed shopfront + frame
    out.append(box(f"fascia{idx}", (width, 0.35, 0.9), (cx, fy + sgn * 0.17, 4.05), "metal_dark"))
    shop_y = fy + sgn * 0.02
    gl = quad(f"shopglass{idx}",
              [(x0 + 0.4, shop_y, 0.15), (x0 + width - 0.4, shop_y, 0.15),
               (x0 + width - 0.4, shop_y, 3.5), (x0 + 0.4, shop_y, 3.5)], "shop",
              atlas_uv(idx % 2, (idx // 2) % 2, 2, 2))
    if side > 0:  # face the street (normal towards -y)
        gl.data.flip_normals() if hasattr(gl.data, "flip_normals") else None
    out.append(gl)
    for xx in (x0 + 0.2, x0 + width - 0.2, cx):
        out.append(box(f"mull{idx}", (0.12, 0.2, 3.6), (xx, fy + sgn * 0.08, 1.8), "metal_dark"))
    # fascia lightbox sign (signs atlas row 2) or neon text
    if idx % 3 != 1:
        cell = idx % 4
        u = atlas_uv(cell, 2, 4, 4)
        yy = fy + sgn * 0.36
        w2 = min(width * 0.35, 1.6)
        out.append(quad(f"fsign{idx}", [(cx - w2, yy, 3.65), (cx + w2, yy, 3.65), (cx + w2, yy, 4.45), (cx - w2, yy, 4.45)],
                        "signs", u if side > 0 else (u[2], u[1], u[0], u[3])))
    else:
        word = ["NOIR", "TOKYO", "SOBA", "ARCADE"][idx % 4]
        col = ["cyan", "magenta", "amber", "violet"][idx % 4]
        out.append(neon_text(f"ntext{idx}", word, (cx, fy + sgn * 0.4, 4.05), 0.75, col,
                             rot=(math.pi / 2, 0, math.pi if side < 0 else 0)))
    # neon strip under fascia
    s = box(f"strip{idx}", (width - 0.4, 0.04, 0.04), (cx, fy + sgn * 0.36, 3.6), "neon")
    palette_uv(s, NEON[["magenta", "cyan", "amber", "violet", "red"][idx % 5]])
    out.append(s)
    # upper floors
    floors = int((height - 4.6) // 3.2)
    ncol = max(2, int(width // 2.2))
    span = width / ncol
    for f in range(floors):
        z = 4.6 + f * 3.2
        out.append(box(f"ledge{idx}_{f}", (width + 0.1, 0.22, 0.14), (cx, fy + sgn * 0.11, z), "concrete"))
        for c in range(ncol):
            wx = x0 + span * (c + 0.5)
            cell = R.randrange(16)
            u = atlas_uv(cell % 4, cell // 4, 4, 4, inset=0.002)
            wy = fy + sgn * 0.015
            out.append(quad(f"win{idx}_{f}_{c}",
                            [(wx - 0.65, wy, z + 0.7), (wx + 0.65, wy, z + 0.7), (wx + 0.65, wy, z + 2.5), (wx - 0.65, wy, z + 2.5)],
                            "windows", u if side > 0 else (u[2], u[1], u[0], u[3])))
            out.append(box(f"sill{idx}_{f}_{c}", (1.5, 0.18, 0.08), (wx, fy + sgn * 0.09, z + 0.66), "concrete"))
            if R.random() < 0.18:
                ac = place("ac_unit", (wx + 0.2, fy + sgn * 0.3, z + 0.35), 0 if side < 0 else math.pi)
                out.append(ac)
    # vertical blade sign with neon outline on every other building
    if idx % 2 == 0:
        bx = x0 + 0.9
        top, bot = min(height - 1.5, 11.0), 5.0
        by = fy + sgn * 0.85
        blade = box(f"blade{idx}", (0.18, 1.4, top - bot), (bx, by, (top + bot) / 2), "metal_dark")
        out.append(blade)
        cell = idx % 8
        u = atlas_uv(cell, 6, 8, 8)  # row 3 of 4 == rows 6-7 of 8; each blade is 1/8 wide, 1/4 tall
        u = (cell / 8 + 0.004, 0.004, (cell + 1) / 8 - 0.004, 0.25 - 0.004)
        for sx in (-0.095, 0.095):
            xx = bx + sx
            face = quad(f"bface{idx}{sx}", [(xx, by + 0.65 * (1 if sx < 0 else -1), bot + 0.1),
                                            (xx, by - 0.65 * (1 if sx < 0 else -1), bot + 0.1),
                                            (xx, by - 0.65 * (1 if sx < 0 else -1), top - 0.1),
                                            (xx, by + 0.65 * (1 if sx < 0 else -1), top - 0.1)], "signs", u)
            out.append(face)
        col = ["magenta", "cyan", "amber", "violet", "green", "red", "cyan", "amber"][cell]
        out.append(tube_curve(f"bout{idx}", [(bx, by - 0.72, bot - 0.05), (bx, by + 0.72, bot - 0.05),
                                             (bx, by + 0.72, top + 0.05), (bx, by - 0.72, top + 0.05)], 0.03,
                              NEON[col], closed=True, res=1))
        out.append(box(f"bracket{idx}", (0.08, 0.9, 0.08), (bx, fy + sgn * 0.45, top - 0.4), "metal_dark"))
        out.append(box(f"bracket2{idx}", (0.08, 0.9, 0.08), (bx, fy + sgn * 0.45, bot + 0.4), "metal_dark"))
        bake_light("POINT", (bx, by + sgn * 1.2, (top + bot) / 2), NEON_HEX[NEON[col]], 900, radius=0.5)
    # fire escape on brick buildings
    if kind == "brick":
        for f in range(1, floors):
            z = 4.6 + f * 3.2
            ex0 = cx - width * 0.25
            out.append(box(f"fe{idx}_{f}", (width * 0.45, 1.1, 0.05), (ex0, fy + sgn * 0.6, z), "metal_dark"))
            out.append(box(f"fer{idx}_{f}", (width * 0.45, 0.03, 0.9), (ex0, fy + sgn * 1.14, z + 0.45), "metal_dark"))
            out.append(box(f"fel{idx}_{f}", (0.05, 0.4, 3.4), (ex0 + width * 0.2, fy + sgn * 0.8, z - 1.6), "metal_dark",
                           rot_z=0.0))
    # shop light spill + warm interior bounce for the bake
    bake_light("AREA", (cx, fy + sgn * 0.6, 2.0), ["ffe2b0", "bff6ff", "ffc2e8", "d8ffcf"][idx % 4], 260,
               radius=width * 0.6, rot=(math.radians(90 * side), 0, 0))
    return out


def street(lm_static):
    objs = []
    L = 44.0
    road = box("road", (L, 8.0, 0.1), (0, 0, -0.05), "asphalt")
    objs.append(road)
    for s in (-1, 1):
        objs.append(box(f"curb{s}", (L, 0.25, 0.17), (0, s * 4.12, 0.085), "concrete"))
        objs.append(box(f"walk{s}", (L, 2.75, 0.15), (0, s * 5.62, 0.075), "pavers"))
    # dashed centre line and a crosswalk (worn white plastic paint)
    for i in range(-10, 11):
        d = box(f"dash{i}", (1.6, 0.12, 0.005), (i * 3.0, 0, 0.003), "plastic")
        palette_uv(d, PLASTIC["white"]); objs.append(d)
    for i in range(7):
        c = box(f"zebra{i}", (2.8, 0.5, 0.005), (-17.5, -3.3 + i * 1.1, 0.003), "plastic")
        palette_uv(c, PLASTIC["white"]); objs.append(c)
    objs.append(cyl("manhole", 0.4, 0.01, (6.0, 1.6, 0.005), "metal_dark", seg=16))
    # buildings: x spans per side, heights, wall kinds
    north = [(-22, 7, 18, "concrete"), (-15, 9, 24, "brick"), (-6, 8, 14, "concrete"), (2, 10, 21, "brick"), (12, 10, 16, "concrete")]
    south = [(-22, 9, 15, "brick"), (-13, 8, 22, "concrete"), (-5, 9, 12, "brick"), (4, 7, 19, "concrete"), (11, 11, 26, "concrete")]
    k = 0
    for side, row in ((-1, north), (1, south)):
        for x0, w, h, kind in row:
            objs += building(x0, w, h, side, kind, k)
            k += 1
    # distant masses closing the vista at both street ends, with a few windows
    for ex in (-30.0, 30.0):
        objs.append(box(f"far{ex}", (4.0, 30.0, 30.0), (ex + math.copysign(2.0, ex), 0, 15.0), "concrete"))
        face_x = ex
        for row in range(8):
            for col in range(9):
                if R.random() < 0.55:
                    continue
                y = -12 + col * 3
                z = 3 + row * 3.4
                cell = R.randrange(16)
                u = atlas_uv(cell % 4, cell // 4, 4, 4)
                pts = [(face_x - 0.02 * math.copysign(1, ex), y - 0.6, z), (face_x - 0.02 * math.copysign(1, ex), y + 0.6, z),
                       (face_x - 0.02 * math.copysign(1, ex), y + 0.6, z + 1.8), (face_x - 0.02 * math.copysign(1, ex), y - 0.6, z + 1.8)]
                if ex > 0:
                    pts = [pts[1], pts[0], pts[3], pts[2]]
                objs.append(quad(f"farwin{ex}{row}{col}", pts, "windows", u))
    # rooftop billboards (signs atlas rows 0 and 1)
    for (bx, by, bz, row, rz) in ((-10.5, -9.0, 24.0, 0, 0.0), (15.0, 9.5, 26.0, 1, math.pi)):
        w, h = 12.0, 3.0
        objs.append(box(f"bbframe{row}", (w + 0.4, 0.3, h + 0.4), (bx, by + (0.2 if rz == 0 else -0.2), bz + h / 2 + 1.2), "metal_dark"))
        for lx in (-w / 3, w / 3):
            objs.append(box(f"bbleg{row}{lx}", (0.2, 0.2, 1.4), (bx + lx, by, bz + 0.6), "metal_dark"))
        yy = by - 0.02 if rz == 0 else by + 0.02
        u = atlas_uv(0, row, 1, 4)
        corners = [(bx - w / 2, yy, bz + 1.2), (bx + w / 2, yy, bz + 1.2), (bx + w / 2, yy, bz + 1.2 + h), (bx - w / 2, yy, bz + 1.2 + h)]
        if not rz:  # north side billboard is read from +y: mirror the quad
            corners = [corners[1], corners[0], corners[3], corners[2]]
        objs.append(quad(f"bb{row}", corners, "signs", u))
        bake_light("AREA", (bx, yy + (-2.5 if rz == 0 else 2.5), bz + 2.7), "ff4fa8" if row == 0 else "34e6ff", 2500,
                   radius=10.0, rot=(math.radians(90 if rz == 0 else -90), 0, 0))
    # kanji neon over the crosswalk end (Noto Sans CJK from Blender's own data files)
    objs.append(neon_text("kanji", "生存", (-21.6, -7.4 + 0.3, 9.5), 2.2, "red", rot=(math.pi / 2, 0, math.pi), font=CJK_FONT, radius=0.03))
    bake_light("POINT", (-21.6, -5.5, 9.5), NEON_HEX[NEON["red"]], 1600, radius=1.0)
    # overhead cables with sag
    for i, (xa, za, xb, zb) in enumerate([(-18, 9, -12, 8.5), (-4, 10, 1, 7.5), (6, 8, 10, 9.5), (14, 11, 17, 7)]):
        pts = []
        for t in np.linspace(0, 1, 7):
            x = xa + (xb - xa) * t
            y = -7 + 14 * t
            z = za + (zb - za) * t - 1.3 * math.sin(math.pi * t)
            pts.append((x, y, z))
        c = tube_curve(f"cable{i}", pts, 0.015, 0, res=3)
        c.data.materials.clear(); c.data.materials.append(MATS["plastic"]); palette_uv(c, PLASTIC["black"])
        objs.append(c)
    # a neon "lantern" string on one cable
    pts = [(-3 + 0.5 * t, -6 + 12 * t, 9 - 1.1 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 9)]
    objs.append(tube_curve("lanternline", pts, 0.025, NEON["amber"], res=3))
    # props on the sidewalks
    lamps = [(-14, -4.6, 0), (2, -4.6, 0), (16, -4.6, 0), (-8, 4.6, math.pi), (8, 4.6, math.pi)]
    for x, y, r in lamps:
        objs.append(place("street_lamp", (x, y, 0.15), r))
        bake_light("SPOT", (x, y + (1.55 if y < 0 else -1.55), 5.7), "cfe8ff", 1800, radius=0.25, spot=math.radians(110))
    for p, loc, r in [("dumpster", (-9.5, -6.3, 0.15), 0.0), ("dumpster", (13.5, 6.3, 0.15), math.pi),
                      ("vending_machine", (6.5, -6.55, 0.15), 0.0), ("vending_machine", (-2.5, 6.55, 0.15), math.pi),
                      ("trash_bags", (-7.8, -6.3, 0.15), 0.0), ("trash_bags", (12.0, 6.2, 0.15), 1.0),
                      ("hydrant", (-1.0, -4.6, 0.15), 0.0), ("traffic_cone", (4.8, -3.6, 0.0), 0.3),
                      ("traffic_cone", (5.6, -3.4, 0.0), 1.2), ("crates", (-18.0, 6.2, 0.15), 0.4)]:
        objs.append(place(p, loc, r))
    for x in (-19, -16, -13):
        objs.append(place("bollard", (x, 4.5, 0.15)))
    # vending machine glow
    bake_light("AREA", (6.5, -6.0, 1.2), "8ff3ff", 140, radius=0.9, rot=(math.radians(-90), 0, 0))
    bake_light("AREA", (-2.5, 6.0, 1.2), "8ff3ff", 140, radius=0.9, rot=(math.radians(90), 0, 0))
    block = join(objs, "street_block")
    apply_all(block)
    box_uv(block)
    return block


def fix_normals(ob):
    """Recalculate normals outward so single quads face the street; quads get two-sided via doubleSided later."""
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")


# ---------------------------------------------------------------- lightmap bake

LIGHTMAPPED = {"asphalt", "pavers", "concrete", "brick", "metal_green", "metal_dark", "plastic"}


def lightmap_uv(ob):
    me = ob.data
    lm = me.uv_layers.new(name="LM")
    me.uv_layers.active = lm
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    # only diffuse-lit surfaces get lightmap texels; emissive faces (windows, signs, shop glass, neon)
    # are self-lit and collapse to one corner texel, which frees most of the atlas
    lit = {i for i, m in enumerate(me.materials) if m.name in LIGHTMAPPED}
    for p in me.polygons:
        p.select = p.material_index in lit
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()   # equal texel density in world units
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=0.003)
    bpy.ops.object.mode_set(mode="OBJECT")
    uvl = me.uv_layers["LM"].data  # re-fetch: layer pointers go stale across edit mode
    for p in me.polygons:
        if p.material_index not in lit:
            for li in p.loop_indices:
                uvl[li].uv = (0.0005, 0.0005)
    me.uv_layers.active = me.uv_layers[0]
    me.uv_layers[0].active_render = True
    return me.uv_layers["LM"]


def bake_lightmap(ob, size, samples, out_png):
    s = bpy.context.scene
    s.cycles.samples = samples
    s.cycles.use_denoising = False
    s.render.bake.margin = 6
    s.render.bake.use_pass_direct = True
    s.render.bake.use_pass_indirect = True
    s.render.bake.use_pass_color = False
    im = bpy.data.images.new("LM", size, size, float_buffer=True)
    me = ob.data
    me.uv_layers.active = me.uv_layers["LM"]
    nodes = []
    for m in me.materials:
        n = m.node_tree.nodes.new("ShaderNodeTexImage")
        n.image = im
        m.node_tree.nodes.active = n
        nodes.append((m, n))
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, use_clear=True, margin=6)
    for m, n in nodes:
        m.node_tree.nodes.remove(n)
    me.uv_layers.active = me.uv_layers[0]
    px = np.array(im.pixels[:], dtype=np.float32).reshape(size, size, 4)[::-1, :, :3]
    # light denoise: 3x3 median-ish via mean of neighbours, keeps edges reasonably (margin keeps islands apart)
    k = (px + np.roll(px, 1, 0) + np.roll(px, -1, 0) + np.roll(px, 1, 1) + np.roll(px, -1, 1)) / 5
    lm_max = float(np.percentile(k, 99.7)) or 1.0
    enc = np.clip(k / lm_max, 0, 1) ** (1 / 2.2)
    from PIL import Image
    Image.fromarray((enc * 255 + 0.5).astype(np.uint8), "RGB").save(out_png, optimize=True)
    return lm_max


# ---------------------------------------------------------------- the runner (hooded figure)

BONES = [  # name, head, tail, parent
    ("hips", (0, 0, 0.95), (0, 0, 1.15), None),
    ("spine", (0, 0, 1.15), (0, 0, 1.42), "hips"),
    ("neck", (0, 0, 1.42), (0, 0, 1.6), "spine"),
    ("head", (0, 0, 1.6), (0, 0, 1.85), "neck"),
    ("thigh.L", (0.1, 0, 0.93), (0.11, 0.01, 0.5), "hips"),
    ("shin.L", (0.11, 0.01, 0.5), (0.11, 0.03, 0.09), "thigh.L"),
    ("foot.L", (0.11, 0.03, 0.09), (0.11, -0.13, 0.03), "shin.L"),
    ("thigh.R", (-0.1, 0, 0.93), (-0.11, 0.01, 0.5), "hips"),
    ("shin.R", (-0.11, 0.01, 0.5), (-0.11, 0.03, 0.09), "thigh.R"),
    ("foot.R", (-0.11, 0.03, 0.09), (-0.11, -0.13, 0.03), "shin.R"),
    ("arm.L", (0.19, 0, 1.43), (0.29, 0.02, 1.17), "spine"),
    ("forearm.L", (0.29, 0.02, 1.17), (0.35, -0.02, 0.93), "arm.L"),
    ("hand.L", (0.35, -0.02, 0.93), (0.37, -0.03, 0.83), "forearm.L"),
    ("arm.R", (-0.19, 0, 1.43), (-0.29, 0.02, 1.17), "spine"),
    ("forearm.R", (-0.29, 0.02, 1.17), (-0.35, -0.02, 0.93), "arm.R"),
    ("hand.R", (-0.35, -0.02, 0.93), (-0.37, -0.03, 0.83), "forearm.R"),
]
RADII = {"hips": 0.15, "spine": 0.17, "neck": 0.06, "head": 0.1, "thigh": 0.085, "shin": 0.06, "foot": 0.05,
         "arm": 0.06, "forearm": 0.05, "hand": 0.04}


def runner():
    """A hooded runner: skin-modifier body, hood shell, shades and a cyan earpiece; rigged + walk/idle."""
    bm = bmesh.new()
    vmap = {}
    def V(p):
        key = tuple(round(c, 4) for c in p)
        if key not in vmap:
            vmap[key] = bm.verts.new(p)
        return vmap[key]
    for name, h, t, _ in BONES:
        bm.edges.new((V(h), V(t)))
    # bridge the limbs to the trunk so the skin modifier makes one connected body
    for a, b in (((0, 0, 0.95), (0.1, 0, 0.93)), ((0, 0, 0.95), (-0.1, 0, 0.93)),
                 ((0, 0, 1.42), (0.19, 0, 1.43)), ((0, 0, 1.42), (-0.19, 0, 1.43))):
        bm.edges.new((V(a), V(b)))
    me = bpy.data.meshes.new("runner")
    bm.to_mesh(me); bm.free()
    body = bpy.data.objects.new("runner_body", me)
    bpy.context.scene.collection.objects.link(body)
    sk = body.modifiers.new("skin", "SKIN")
    sub = body.modifiers.new("sub", "SUBSURF"); sub.levels = 2
    # radii per vertex from the bone whose head it is
    sv = me.skin_vertices[0].data
    for i, v in enumerate(me.vertices):
        r = 0.05
        for name, h, t, _ in BONES:
            base = name.split(".")[0]
            if (Vector(h) - v.co).length < 1e-3 or (Vector(t) - v.co).length < 1e-3:
                r = max(r, RADII[base]) if base in ("hips", "spine", "head") else RADII[base]
        if v.co.z > 1.8:
            r = 0.09
        if abs(v.co.z - 1.42) < 1e-3 and abs(v.co.x) < 1e-3:
            r = 0.19   # chest/shoulders under the hoodie
        sv[i].radius = (r * 1.15, r)
    sv[0].use_root = True
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    for m in list(body.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    for p in body.data.polygons:
        p.use_smooth = True
    # materials by region
    me = body.data
    for n in ("hoodie", "denim", "skin", "sneaker"):
        me.materials.append(MATS[n])
    for p in me.polygons:
        c = p.center
        if c.z < 0.13:
            p.material_index = 3
        elif c.z < 0.9 and abs(c.x) < 0.2:
            p.material_index = 1
        elif c.z > 1.63 or (abs(c.x) > 0.33 and c.z < 0.95):
            p.material_index = 2
        else:
            p.material_index = 0
    # hood shell
    bmh = bmesh.new()
    bmesh.ops.create_uvsphere(bmh, u_segments=20, v_segments=12, radius=1.0)
    for v in bmh.verts:
        v.co = Vector((v.co.x * 0.165, v.co.y * 0.185 + 0.03, v.co.z * 0.185 + 1.74))
    gone = [f for f in bmh.faces if f.calc_center_median().y < -0.1 and 1.6 < f.calc_center_median().z < 1.86]
    gone += [f for f in bmh.faces if f.calc_center_median().z < 1.58]
    bmesh.ops.delete(bmh, geom=list(set(gone)), context="FACES")
    hood = new_obj("hood", bmh, "hoodie")
    sol = hood.modifiers.new("sol", "SOLIDIFY"); sol.thickness = 0.02
    bpy.context.view_layer.objects.active = hood
    bpy.ops.object.modifier_apply(modifier="sol")
    shades = box("shades", (0.17, 0.03, 0.04), (0, -0.095, 1.73), "shades", bevel=0.008)
    ear = cyl("earpiece", 0.017, 0.02, (0.1, -0.02, 1.7), "neon", seg=8, axis="X")
    palette_uv(ear, NEON["cyan"])
    stripes = [box(f"sole{s}", (0.1, 0.2, 0.01), (s * 0.11, -0.06, 0.012), "neon") for s in (-1, 1)]
    for st in stripes:
        palette_uv(st, NEON["magenta"])
    fig = join([body, hood, shades, ear, *stripes], "runner")
    box_uv(fig)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    # armature
    arm = bpy.data.armatures.new("rig")
    rig = bpy.data.objects.new("runner_rig", arm)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name, h, t, parent in BONES:
        b = arm.edit_bones.new(name)
        b.head, b.tail = h, t
        if parent:
            b.parent = arm.edit_bones[parent]
            b.use_connect = (Vector(arm.edit_bones[parent].tail) - Vector(h)).length < 1e-3
    bpy.ops.object.mode_set(mode="OBJECT")
    skin_weights(fig, rig)
    # clips
    rig.animation_data_create()
    def clip(name, frames, fn):
        act = bpy.data.actions.new(name)
        rig.animation_data.action = act
        for f in range(frames + 1):
            ph = f / frames * 2 * math.pi
            for bname, rot in fn(ph).items():
                pb = rig.pose.bones[bname]
                pb.rotation_mode = "XYZ"
                pb.rotation_euler = rot
                pb.keyframe_insert("rotation_euler", frame=f + 1)
            hl = fn(ph).get("_lift", 0)
        act.use_fake_user = True
        track = rig.animation_data.nla_tracks.new(); track.name = name
        track.strips.new(name, 1, act)
        rig.animation_data.action = None
    def walk(ph):
        s = math.sin(ph)
        return {"thigh.L": (0.5 * s, 0, 0), "thigh.R": (-0.5 * s, 0, 0),
                "shin.L": (-0.6 * max(0, -math.cos(ph)), 0, 0), "shin.R": (-0.6 * max(0, math.cos(ph)), 0, 0),
                "arm.L": (-0.45 * s, 0, 0), "arm.R": (0.45 * s, 0, 0),
                "forearm.L": (-0.4, 0, 0), "forearm.R": (-0.4, 0, 0), "spine": (0.08, 0, 0.06 * s)}
    def idle(ph):
        s = math.sin(ph)
        return {"spine": (0.02 * s, 0, 0), "head": (0.03 * s, 0.04 * math.sin(ph * 0.5), 0),
                "arm.L": (0, 0, 0.02 * s), "arm.R": (0, 0, -0.02 * s)}
    clip("walk", 24, walk)
    clip("idle", 72, idle)
    return rig, fig


def skin_weights(fig, rig):
    """Deterministic weights: each vertex goes to its two nearest bone segments (inverse-distance blend).

    Bone-heat auto weights fail on the closed hood shell, and nearest-segment weights are good enough
    for a 16-bone runner seen from a street camera.
    """
    segs = [(n, Vector(h), Vector(t)) for n, h, t, _ in BONES]
    for n, _, _ in segs:
        fig.vertex_groups.new(name=n)
    def dist(p, a, b):
        ab = b - a
        t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
        return (a + ab * t - p).length
    for v in fig.data.vertices:
        p = v.co
        ds = sorted(((dist(p, a, b), i) for i, (_, a, b) in enumerate(segs)))[:2]
        w0, w1 = 1 / (ds[0][0] + 1e-3) ** 2, 1 / (ds[1][0] + 1e-3) ** 2
        # only blend across neighbours that are close in distance, else rigid
        if ds[1][0] > ds[0][0] * 1.8:
            w0, w1 = 1.0, 0.0
        tot = w0 + w1
        fig.vertex_groups[ds[0][1]].add([v.index], w0 / tot, "REPLACE")
        if w1:
            fig.vertex_groups[ds[1][1]].add([v.index], w1 / tot, "REPLACE")
    fig.parent = rig
    mod = fig.modifiers.new("rig", "ARMATURE"); mod.object = rig


def lods(ob, ratios=(0.45, 0.15)):
    """LOD0 is the object; LOD1/2 are decimated copies (collapse), same materials and skin."""
    ob.name = ob.name + "_LOD0"
    out = [ob]
    for i, r in enumerate(ratios, start=1):
        c = ob.copy(); c.data = ob.data.copy()
        c.name = ob.name.replace("_LOD0", f"_LOD{i}")
        bpy.context.scene.collection.objects.link(c)
        d = c.modifiers.new("dec", "DECIMATE"); d.ratio = r; d.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = c
        # keep the armature modifier last
        while c.modifiers[0].name != "dec":
            bpy.ops.object.modifier_move_up(modifier="dec")
        bpy.ops.object.modifier_apply(modifier="dec")
        out.append(c)
    return out


# ---------------------------------------------------------------- export + renders

def export(path, objs, anims=False):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True,
                              export_texcoords=True, export_normals=True, export_tangents=False,
                              export_extras=True, export_yup=True, export_lights=False, export_cameras=False,
                              export_image_format="AUTO", export_animations=anims, export_skins=anims,
                              export_animation_mode="NLA_TRACKS" if anims else "ACTIONS",
                              export_vertex_color="NONE", export_copyright="CC0-1.0, Survive the City PoC")


def render_probe(path, size):
    s = bpy.context.scene
    cam = bpy.data.cameras.new("probe"); cam.type = "PANO"
    try:
        cam.panorama_type = "EQUIRECTANGULAR"
    except AttributeError:
        cam.cycles.panorama_type = "EQUIRECTANGULAR"
    co = bpy.data.objects.new("probe", cam); co.location = (0, 0, 1.6); co.rotation_euler = (math.pi / 2, 0, -math.pi / 2)
    s.collection.objects.link(co); s.camera = co
    s.render.resolution_x, s.render.resolution_y = size * 2, size
    s.cycles.samples = 64; s.cycles.use_denoising = True
    s.render.image_settings.file_format = "HDR"
    s.render.filepath = path
    vt = s.view_settings.view_transform
    s.view_settings.view_transform = "Standard"
    bpy.ops.render.render(write_still=True)
    s.view_settings.view_transform = vt


def render_reference(path, w, h, samples):
    s = bpy.context.scene
    cam = bpy.data.cameras.new("ref"); cam.lens = 24
    co = bpy.data.objects.new("ref", cam)
    co.location = (-12.0, 1.8, 1.25)
    co.rotation_euler = (math.radians(88), 0, math.radians(-104))
    s.collection.objects.link(co); s.camera = co
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.resolution_percentage = 100
    s.cycles.samples = samples; s.cycles.use_denoising = True
    s.render.image_settings.file_format = "PNG"
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="build/raw")
    ap.add_argument("--tex", default="build/tex")
    ap.add_argument("--lm", type=int, default=2048)
    ap.add_argument("--samples", type=int, default=128)
    ap.add_argument("--quick", action="store_true", help="no bake/probe/reference, for iterating on geometry")
    ap.add_argument("--preview", action="store_true", help="fast low-sample reference render, no bake")
    ap.add_argument("--only", default="", help="props,runner,block (comma list)")
    a = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])
    out = os.path.abspath(a.out); tex = os.path.abspath(a.tex)
    only = set(a.only.split(",")) if a.only else {"props", "runner", "block"}
    # CC0 scans (pipeline/scans.py) carry their own physical size: metres per repeat override TILE
    tj = os.path.join(tex, "tiling.json")
    if os.path.exists(tj):
        with open(tj) as f:
            TILE.update(json.load(f))
    reset(); build_materials(tex)
    if "props" in only:
        for name in PROPS:
            ob = join(PROPS[name](), name)
            box_uv(ob)
            export(f"{out}/props/{name}.glb", lods(ob))
            for o in list(bpy.context.scene.objects):
                bpy.data.objects.remove(o)
    if "runner" in only:
        rig, fig = runner()
        parts = lods(fig, ratios=(0.4, 0.12))
        for p in parts[1:]:
            p.parent = rig
        export(f"{out}/runner.glb", [rig, *parts], anims=True)
        for o in list(bpy.context.scene.objects):
            bpy.data.objects.remove(o)
    if "block" in only:
        R.seed(49); BAKE_LIGHTS.clear()
        block = street(True)
        tris = sum(len(p.vertices) - 2 for p in block.data.polygons)
        print(f"block: {len(block.data.polygons)} faces, ~{tris} tris, {len(block.data.materials)} materials")
        if not a.quick:
            lightmap_uv(block)
            lm_max = bake_lightmap(block, a.lm, a.samples, f"{out}/street_block_lm.png")
            for m in block.data.materials:
                if m.name not in LIGHTMAPPED:
                    continue
                m["lightmap"] = "street_block_lm.ktx2"
                m["lightmapScale"] = lm_max
            print("lightmap max", lm_max)
        export(f"{out}/street_block.glb", [block])
        if a.preview:
            rig, fig = runner(); rig.location = (-6.5, 3.2, 0.0); rig.rotation_euler = (0, 0, math.radians(200))
            render_reference(f"{out}/preview.png", 960, 540, 12)
        if not a.quick:
            render_probe(f"{out}/probe.hdr", 256)
            # the runner standing on the sidewalk for the reference shot
            rig, fig = runner()
            rig.location = (-6.5, 3.2, 0.0)
            rig.rotation_euler = (0, 0, math.radians(200))
            render_reference(f"{out}/reference.png", 1280, 720, max(32, a.samples // 2))


if __name__ == "__main__":
    main()
